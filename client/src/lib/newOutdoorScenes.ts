/**
 * Museum-grade native 1280×720 hi-res pixel-art outdoor scene renderers
 * for 《东东的小屋》 (Stardew Valley / Eastward / Sea of Stars density):
 *   1. `drawHotSpringScene`   — 樱花温泉山谷 (Sakura Onsen, Observatory Deck & Campfire)
 *   2. `drawNightMarketScene` — 福瑞夜市一条街 (Fox Ramen & Boba, Gachapon Boutique & RF's Starstring Magic Shop)
 *
 * Called while `ctx` is scaled 2× for 640×360 world coordinates; each renderer wraps its
 * work in `ctx.save(); ctx.scale(0.5, 0.5);` to paint natively at full 1280×720 pixel crispness
 * (4× pixel density). Pure integer `fillRect` pixel art — strictly zero blur filters.
 */

import { bevelRect, hash2d, px, rect, shadeHex } from './pixelRenderer';
import { drawNb3Sprite } from './nb3SpriteEngine';
import { drawModularSpriteBottom } from './modularHdSprites';
import { getLivingWorldSnapshot } from './livingNpcSchedule';
import type { TownSeason } from './townSeason';
import {
  drawCachedFoliageCanopy,
  drawDistantNotchedTreeCrown,
  drawGnarledBranch,
  type CanopyLobeSpec,
  type FoliageStyle,
} from './pixelFoliageEngine';

export const NEW_SCENE_W = 640;
export const NEW_SCENE_H = 360;

const W = 1280;
const H = 720;

export type SceneSkyMode = 'day' | 'sunset' | 'night';

export interface HotSpringSceneOptions {
  skyMode: SceneSkyMode;
  soaking: boolean;
  marshmallowState: 'idle' | 'roasting' | 'golden';
  timeMs: number;
  season?: TownSeason;
}

export interface NightMarketSceneOptions {
  skyMode: SceneSkyMode;
  gachaSpinning: boolean;
  timeMs: number;
  season?: TownSeason;
}

// ---------------------------------------------------------------------------
// Static Offscreen Layer Cache (blazing 60fps with ultra-dense 1280×720 detail)
// ---------------------------------------------------------------------------

const staticLayerCache = new Map<string, HTMLCanvasElement>();

function drawCachedStaticLayer(
  ctx: CanvasRenderingContext2D,
  key: string,
  width: number,
  height: number,
  painter: (c: CanvasRenderingContext2D) => void
): void {
  if (typeof document === 'undefined') {
    painter(ctx);
    return;
  }
  let cached = staticLayerCache.get(key);
  if (!cached) {
    cached = document.createElement('canvas');
    cached.width = width;
    cached.height = height;
    const c = cached.getContext('2d');
    if (c) {
      c.imageSmoothingEnabled = false;
      painter(c);
    }
    if (staticLayerCache.size > 48) {
      staticLayerCache.clear();
    }
    staticLayerCache.set(key, cached);
  }
  ctx.drawImage(cached, 0, 0);
}

// ---------------------------------------------------------------------------
// Shared Hi-Res Pixel-Art Primitives (1280×720 Native Integer Pixels)
// ---------------------------------------------------------------------------

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function drawDitherBand(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  height: number,
  colorA: string,
  colorB: string,
  width = W
): void {
  rect(ctx, 0, yStart, width, height, colorA);
  ctx.fillStyle = colorB;
  for (let y = 0; y < height; y += 2) {
    const ratio = y / Math.max(1, height - 2);
    const row = BAYER4[(y >> 1) & 3];
    for (let x = 0; x < width; x += 2) {
      const thresh = row[(x >> 1) & 3] / 16;
      if (ratio > thresh) {
        ctx.fillRect(x, yStart + y, 2, 2);
      }
    }
  }
}

function fillPixelEllipse(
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
    const inside = 1 - ny * ny;
    if (inside <= 0) continue;
    const halfW = Math.round(irx * Math.sqrt(inside));
    if (halfW > 0) {
      ctx.fillRect(icx - halfW, icy + dy, halfW * 2, 1);
    }
  }
}

function drawOutlinedEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  outline: string
): void {
  fillPixelEllipse(ctx, cx, cy, rx + 1, ry + 1, outline);
  fillPixelEllipse(ctx, cx, cy, rx, ry, fill);
}

/**
 * Multi-ring stepped pixel glow halo (organic elliptical rings, zero blur filter).
 */
function drawPixelGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number
): void {
  if (alpha <= 0.005) return;
  ctx.save();
  ctx.globalAlpha = alpha * 0.28;
  fillPixelEllipse(ctx, cx, cy, rx, ry, color);
  ctx.globalAlpha = alpha * 0.45;
  fillPixelEllipse(ctx, cx, cy, rx * 0.68, ry * 0.68, color);
  ctx.globalAlpha = alpha * 0.65;
  fillPixelEllipse(ctx, cx, cy, rx * 0.38, ry * 0.38, color);
  ctx.restore();
}

function drawPixelSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  arm: number,
  outerCol: string,
  coreCol: string,
  alpha = 1
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const a = Math.max(1, Math.round(arm));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = outerCol;
  ctx.fillRect(x - a, y, a * 2 + 1, 1);
  ctx.fillRect(x, y - a, 1, a * 2 + 1);
  if (a >= 3) {
    ctx.fillRect(x - 1, y - 1, 3, 3);
  }
  ctx.fillStyle = coreCol;
  ctx.fillRect(x, y, 1, 1);
  ctx.restore();
}

/**
 * Stepped concentric chamfered rectangular pixel light pool (pure integer fillRect,
 * zero shadowBlur, zero per-frame allocations) for warm evening window & streetlamp pools.
 */
function drawSteppedRectLightPool(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  color: string,
  peakAlpha: number
): void {
  if (peakAlpha <= 0.005) return;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const hw = Math.max(4, Math.round(halfW));
  const hh = Math.max(2, Math.round(halfH));
  const prevAlpha = ctx.globalAlpha;
  ctx.fillStyle = color;

  for (let band = 0; band < 3; band++) {
    const scale = band === 0 ? 1.0 : band === 1 ? 0.68 : 0.38;
    const bandAlpha = band === 0 ? 0.24 : band === 1 ? 0.38 : 0.54;
    const bw = Math.max(2, Math.round(hw * scale));
    const bh = Math.max(1, Math.round(hh * scale));
    const ch = Math.max(1, Math.min(4, Math.round(bh * 0.35)));
    ctx.globalAlpha = prevAlpha * peakAlpha * bandAlpha;
    // Chamfered 3-slice stepped integer rectangle (crisp pixel silhouette)
    ctx.fillRect(icx - bw + ch, icy - bh, Math.max(2, (bw - ch) * 2), bh * 2);
    if (bh > ch) {
      ctx.fillRect(icx - bw, icy - bh + ch, bw * 2, (bh - ch) * 2);
    }
  }
  ctx.globalAlpha = prevAlpha;
}

/**
 * Integer-snapped stepped pixel ellipse ring outline (zero anti-aliased ctx.stroke()).
 */
function drawSteppedPixelEllipseRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number
): void {
  if (alpha <= 0.005) return;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.max(2, Math.round(rx));
  const iry = Math.max(1, Math.round(ry));
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * alpha;
  ctx.fillStyle = color;
  let prevHalf = -1;
  for (let dy = -iry; dy <= iry; dy++) {
    const ny = dy / iry;
    const rem = 1 - ny * ny;
    if (rem <= 0) continue;
    const hw = Math.round(irx * Math.sqrt(rem));
    const y = icy + dy;
    if (dy === -iry || dy === iry || prevHalf < 0) {
      ctx.fillRect(icx - hw, y, Math.max(2, hw * 2), 2);
    } else {
      const span = Math.max(2, Math.abs(hw - prevHalf) + 2);
      const edgeL = Math.min(hw, prevHalf);
      ctx.fillRect(icx - edgeL - span + 2, y, span, 2);
      ctx.fillRect(icx + edgeL - 2, y, span, 2);
    }
    prevHalf = hw;
  }
  ctx.globalAlpha = prevAlpha;
}

/** Crisp pixel-art fox crest emblem (replaces raw OS emoji on Fox Ramen noren curtain). */
function drawPixelFoxCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  // Pointed fox ears
  rect(ctx, x - 9, y - 9, 4, 5, '#9a3412');
  rect(ctx, x - 8, y - 8, 2, 4, '#ea580c');
  rect(ctx, x + 5, y - 9, 4, 5, '#9a3412');
  rect(ctx, x + 6, y - 8, 2, 4, '#ea580c');
  // Face diamond
  rect(ctx, x - 8, y - 4, 16, 7, '#ea580c');
  rect(ctx, x - 6, y + 3, 12, 3, '#ea580c');
  rect(ctx, x - 3, y + 6, 6, 2, '#9a3412');
  // Fluffy white cheeks & muzzle
  rect(ctx, x - 8, y, 5, 3, '#fff7ed');
  rect(ctx, x + 3, y, 5, 3, '#fff7ed');
  rect(ctx, x - 4, y + 2, 8, 4, '#fff7ed');
  // Eyes & button nose
  rect(ctx, x - 5, y - 2, 2, 2, '#1c1917');
  rect(ctx, x + 3, y - 2, 2, 2, '#1c1917');
  rect(ctx, x - 1, y + 4, 2, 2, '#1c1917');
}

/** Crisp pixel-art foaming tavern ale mug icon (replaces raw OS emoji on Windwhisper Tavern signboard). */
function drawPixelTavernMugIcon(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  // Dark outline & amber mug body
  rect(ctx, ix - 1, iy + 2, 14, 16, '#1c0f08');
  rect(ctx, ix, iy + 3, 12, 14, '#d97706');
  rect(ctx, ix + 1, iy + 4, 4, 12, '#facc15');
  rect(ctx, ix + 8, iy + 4, 3, 12, '#b45309');
  // Mug handle on right
  rect(ctx, ix + 12, iy + 5, 4, 9, '#1c0f08');
  rect(ctx, ix + 12, iy + 6, 3, 7, '#fde047');
  rect(ctx, ix + 12, iy + 8, 1, 3, '#134e4a');
  // Frothy white beer foam crown
  rect(ctx, ix - 1, iy - 1, 13, 5, '#e2e8f0');
  rect(ctx, ix, iy - 2, 11, 4, '#ffffff');
  rect(ctx, ix + 2, iy + 3, 3, 4, '#ffffff');
}

/** Crisp pixel-art glowing crystal orb icon (replaces raw OS emoji on Starstring Magic Shop signboard). */
function drawPixelCrystalOrbIcon(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  // Pedestal base
  rect(ctx, ix - 6, iy + 5, 12, 3, '#b45309');
  rect(ctx, ix - 4, iy + 3, 8, 2, '#facc15');
  // Orb sphere
  drawOutlinedEllipse(ctx, ix, iy - 2, 6, 6, '#7c3aed', '#1e1b4b');
  fillPixelEllipse(ctx, ix - 1, iy - 3, 4, 4, '#c084fc');
  rect(ctx, ix - 3, iy - 5, 2, 2, '#ffffff');
  px(ctx, ix + 2, iy, '#67e8f9');
}

/** Crisp integer-pixel musical note glyph (replaces raw fillText ♪/♫ glyphs). */
function drawPixelMusicNote(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isDouble: boolean,
  color: string
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  // First notehead + stem
  rect(ctx, ix, iy, 4, 3, color);
  rect(ctx, ix + 3, iy - 9, 2, 10, color);
  if (isDouble) {
    // Connecting beam + second stem & notehead
    rect(ctx, ix + 3, iy - 10, 9, 2, color);
    rect(ctx, ix + 10, iy - 9, 2, 9, color);
    rect(ctx, ix + 7, iy - 1, 4, 3, color);
  } else {
    // Single note flag
    rect(ctx, ix + 5, iy - 8, 3, 2, color);
    rect(ctx, ix + 6, iy - 6, 2, 2, color);
  }
}

// Module-level static lighting tables for zero per-frame allocations
const HOT_SPRING_EVENING_POOLS: readonly (readonly [number, number, number, number, string, number, number])[] = [
  // [cx, cy, halfW, halfH, color, baseAlpha, phase]
  [276, 434, 42, 14, '#fde047', 0.22, 0.2],
  [440, 436, 48, 15, '#fef08a', 0.24, 1.4],
  [604, 434, 42, 14, '#fde047', 0.22, 2.7],
  [744, 476, 46, 30, '#fbbf24', 0.16, 1.1],
  [940, 378, 52, 14, '#fde68a', 0.14, 2.1],
  [276, 602, 46, 10, '#fbbf24', 0.14, 0.5],
  [440, 602, 52, 10, '#fde047', 0.16, 1.7],
  [604, 602, 46, 10, '#fbbf24', 0.14, 3.0],
  [1092, 594, 64, 14, '#fb923c', 0.2, 0.8],
];

const NIGHT_MARKET_STREET_POOLS: readonly (readonly [number, number, number, number, string, number, number])[] = [
  // [cx, cy, halfW, halfH, color, baseAlpha, phase] — crisp stepped warm street/window pools within 1280×610
  [96, 492, 44, 14, '#fde047', 0.22, 0.4],
  [258, 514, 118, 28, '#fbbf24', 0.22, 1.1],
  [420, 492, 44, 14, '#fde047', 0.22, 2.2],
  [456, 490, 32, 12, '#fcd34d', 0.18, 2.8],
  [542, 498, 42, 14, '#fbbf24', 0.22, 0.7],
  [628, 516, 66, 22, '#fde047', 0.24, 1.6],
  [714, 498, 42, 14, '#fbbf24', 0.22, 2.4],
  [804, 490, 32, 12, '#fcd34d', 0.18, 3.3],
  [903, 502, 48, 16, '#93c5fd', 0.2, 0.9],
  [1000, 512, 58, 20, '#fde047', 0.24, 1.9],
  [1095, 502, 48, 16, '#6ee7b7', 0.18, 3.1],
];

const NIGHT_MARKET_UPPER_LAMPS: readonly (readonly [number, number, number, number, string, number])[] = [
  // [cx, cy, halfW, halfH, color, phase] — Pagoda shoji & alley streetlamp warm stepped halos
  [447, 169, 24, 12, '#fde047', 0.6],
  [447, 209, 24, 12, '#fde047', 1.9],
  [447, 249, 24, 12, '#fde047', 3.2],
  [456, 386, 26, 20, '#fcd34d', 1.3],
  [804, 386, 26, 20, '#fcd34d', 2.7],
];

/**
 * Hot Spring golden-hour rim accents & evening warm stepped-pixel lantern/campfire pools.
 */
function drawHotSpringGoldenHourAndEveningLighting(
  ctx: CanvasRenderingContext2D,
  skyMode: SceneSkyMode,
  season: TownSeason,
  timeMs: number
): void {
  const t = timeMs * 0.001;
  ctx.save();

  // 1. Subtle Golden-Hour Rim Accents (sunset only)
  if (skyMode === 'sunset') {
    // Soft stepped golden valley horizon glow band along foothills (zero blur)
    ctx.globalAlpha = 0.08;
    rect(ctx, 0, 362, W, 14, '#fed7aa');
    ctx.globalAlpha = 0.05;
    rect(ctx, 0, 376, W, 12, '#fb923c');

    // Crisp 2px warm apricot-gold rim highlights catching the low sunset light on timber & railings
    ctx.globalAlpha = 0.42;
    rect(ctx, 186, 256, 510, 2, '#fde68a'); // Overhead lantern cross-beam rim
    rect(ctx, 186, 300, 510, 2, '#fed7aa'); // Bamboo fence top rail rim
    rect(ctx, 696, 414, 96, 2, '#fde68a'); // Hinoki cypress bathhouse deck top edge
    rect(ctx, 704, 565, 80, 2, '#fed7aa'); // Bathhouse upper step rim
    rect(ctx, 840, 344, 200, 2, '#fde68a'); // Observatory balustrade top rail rim
    rect(ctx, 842, 378, 196, 2, '#fed7aa'); // Observatory deck edge rim
    rect(ctx, 1006, 478, 86, 2, '#fde68a'); // Campfire rustic log bench top rim

    // Subtle warm sunset sky specular bars shimmering across the mineral onsen water
    for (let i = 0; i < 6; i++) {
      const rx = Math.round(236 + ((i * 74 + Math.sin(t * 1.4 + i) * 14 + 410) % 390));
      const ry = 414 + i * 24;
      const rw = 26 + (i % 3) * 14;
      ctx.globalAlpha = 0.24 + 0.1 * Math.sin(t * 2.6 + i * 1.5);
      rect(ctx, rx, ry, rw, 2, i % 2 === 0 ? '#fde68a' : '#fdba74');
    }
    ctx.globalAlpha = 1;
  }

  // 2. Crisp Evening Warm Stepped-Pixel Lantern, Deck & Campfire Pools (sunset & night)
  if (skyMode !== 'day') {
    const modeScale = skyMode === 'night' ? 1.0 : 0.62;
    const winterBoost = season === 'winter' ? 1.12 : 1.0;
    for (let i = 0; i < HOT_SPRING_EVENING_POOLS.length; i++) {
      const [cx, cy, hw, hh, col, baseA, ph] = HOT_SPRING_EVENING_POOLS[i];
      const flick = 0.9 + 0.1 * Math.sin(t * 4.6 + ph) + 0.04 * Math.sin(t * 9.1 + ph * 1.6);
      drawSteppedRectLightPool(ctx, cx, cy, hw, hh, col, baseA * modeScale * winterBoost * flick);
    }
  }

  ctx.restore();
}

/**
 * Gentle seasonal & sky-mood ambient pixel motes for Hot Spring Valley (crisp at 1280×610).
 */
function drawHotSpringAmbientMotes(
  ctx: CanvasRenderingContext2D,
  skyMode: SceneSkyMode,
  season: TownSeason,
  timeMs: number
): void {
  const t = timeMs * 0.001;
  ctx.save();

  if (skyMode !== 'day' && season !== 'summer') {
    // Evening lantern-attracted warm golden motes / moonlit frost glints (so every season glows at night!)
    const moteCount = skyMode === 'night' ? 10 : 7;
    for (let i = 0; i < moteCount; i++) {
      const anchorX = i < 6 ? 210 + i * 86 : 1015 + (i - 6) * 44;
      const anchorY = i < 6 ? 278 + (i % 3) * 58 : 448 + (i % 2) * 54;
      const mx = Math.round(anchorX + Math.sin(t * 1.15 + i * 2.1) * 20);
      const my = Math.round(anchorY + Math.cos(t * 1.35 + i * 1.7) * 14);
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.8 + i * 1.9));
      const col = season === 'winter' && i % 3 === 0 ? '#bae6fd' : '#fef08a';
      ctx.globalAlpha = pulse * (skyMode === 'night' ? 0.82 : 0.56);
      rect(ctx, mx, my, 2, 2, col);
      if (pulse > 0.78) {
        ctx.globalAlpha = pulse * 0.45;
        rect(ctx, mx - 1, my, 4, 2, col);
      }
    }
  } else if (skyMode === 'day' || skyMode === 'sunset') {
    // Subtle sunlit valley air motes drifting gently across the upper meadow & onsen steam air
    const col = skyMode === 'sunset' ? '#fef3c7' : '#ffffff';
    for (let i = 0; i < 8; i++) {
      const mx = Math.round((hash2d(i, 641) * W + t * (10 + (i % 3) * 4)) % W);
      const my = Math.round(230 + hash2d(i, 643) * 320 + Math.sin(t * 1.4 + i * 1.8) * 10);
      const pulse = 0.3 + 0.7 * Math.abs(Math.sin(t * 2.2 + i * 2.3));
      ctx.globalAlpha = pulse * (skyMode === 'sunset' ? 0.5 : 0.36);
      rect(ctx, mx, my, 2, 2, col);
    }
  }

  ctx.restore();
}

/**
 * Night Market golden-hour rim accents & crisp stepped-pixel evening streetlamp/window light pools.
 */
function drawNightMarketGoldenHourAndEveningLighting(
  ctx: CanvasRenderingContext2D,
  skyMode: SceneSkyMode,
  season: TownSeason,
  timeMs: number,
  layer: 'ground' | 'rims'
): void {
  const t = timeMs * 0.001;
  ctx.save();

  if (layer === 'ground') {
    // 1. Golden-hour curbstone rim & warm sunlit cobble bounce streaks (sunset)
    if (skyMode === 'sunset') {
      ctx.globalAlpha = 0.45;
      rect(ctx, 0, 470, W, 2, '#fde68a');
      for (let i = 0; i < 8; i++) {
        const bx = Math.round(64 + i * 154 + Math.sin(t * 0.8 + i) * 10);
        const by = 492 + (i % 4) * 26;
        const bw = 42 + (i % 3) * 18;
        ctx.globalAlpha = 0.11 + (i % 2) * 0.04;
        rect(ctx, bx, by, bw, 2, i % 2 === 0 ? '#fde68a' : '#fdba74');
      }
      ctx.globalAlpha = 1;
    }

    // 2. Stepped-pixel evening warm streetlamp & stall-window pools spilled onto cobblestones (y <= 590)
    if (skyMode !== 'day') {
      const modeScale = skyMode === 'night' ? 1.0 : 0.66;
      const winterBoost = season === 'winter' ? 1.12 : 1.0;
      for (let i = 0; i < NIGHT_MARKET_STREET_POOLS.length; i++) {
        const [cx, cy, hw, hh, col, baseA, ph] = NIGHT_MARKET_STREET_POOLS[i];
        const flick = 0.92 + 0.08 * Math.sin(t * 4.4 + ph);
        drawSteppedRectLightPool(ctx, cx, cy, hw, hh, col, baseA * modeScale * winterBoost * flick);
      }
    }
  } else {
    // Upper layer: subtle golden-hour eave rims & evening pagoda/alley lamp halos
    if (skyMode === 'sunset') {
      ctx.globalAlpha = 0.34;
      // Distant pagoda & gable sunset top-edge rims
      rect(ctx, 394, 140, 106, 2, '#fde68a');
      rect(ctx, 398, 180, 98, 2, '#fed7aa');
      rect(ctx, 18, 178, 160, 2, '#fdba74');
      rect(ctx, 514, 188, 212, 2, '#fdba74');
      rect(ctx, 992, 172, 266, 2, '#fdba74');
      ctx.globalAlpha = 1;
    }

    if (skyMode !== 'day') {
      const modeScale = skyMode === 'night' ? 1.0 : 0.62;
      for (let i = 0; i < NIGHT_MARKET_UPPER_LAMPS.length; i++) {
        const [cx, cy, hw, hh, col, ph] = NIGHT_MARKET_UPPER_LAMPS[i];
        const flick = 0.9 + 0.1 * Math.sin(t * 4.8 + ph);
        drawSteppedRectLightPool(ctx, cx, cy, hw, hh, col, 0.24 * modeScale * flick);
      }
    }
  }

  ctx.restore();
}

/**
 * Gentle ambient pixel motes for Night Market across daytime breeze & winter lantern-lit snow glints.
 */
function drawNightMarketAmbientMotes(
  ctx: CanvasRenderingContext2D,
  skyMode: SceneSkyMode,
  season: TownSeason,
  timeMs: number
): void {
  const t = timeMs * 0.001;
  ctx.save();

  if (skyMode === 'day' && season !== 'winter') {
    // Gentle sunlit breeze motes floating lazily past market eaves & cobblestone street
    for (let i = 0; i < 10; i++) {
      const mx = Math.round((hash2d(i, 661) * W + t * (12 + (i % 4) * 4)) % W);
      const my = Math.round(180 + hash2d(i, 663) * 380 + Math.sin(t * 1.5 + i * 1.6) * 8);
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.4 + i * 2.1));
      ctx.globalAlpha = pulse * 0.42;
      rect(ctx, mx, my, 2, 2, i % 3 === 0 ? '#fef9c3' : '#ffffff');
    }
  } else if (season === 'winter' && skyMode !== 'day') {
    // Subtle warm golden lantern-lit snow-glint motes shimmering beneath the chochin garlands
    for (let i = 0; i < 8; i++) {
      const mx = Math.round(96 + i * 152 + Math.sin(t * 1.3 + i * 1.9) * 18);
      const my = Math.round(230 + (i % 3) * 96 + Math.cos(t * 1.6 + i) * 14);
      const pulse = 0.4 + 0.6 * Math.abs(Math.sin(t * 3.1 + i * 1.7));
      ctx.globalAlpha = pulse * 0.68;
      rect(ctx, mx, my, 2, 2, '#fef08a');
    }
  }

  ctx.restore();
}

function drawHiResCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  alpha: number,
  topCol: string,
  midCol: string,
  shadowCol: string
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  const puffs: ReadonlyArray<readonly [number, number, number, number]> = [
    [-40, 10, 28, 12],
    [-18, 2, 34, 18],
    [12, -4, 38, 20],
    [42, 6, 30, 14],
    [0, 12, 54, 12],
  ];
  for (const [ox, oy, rx, ry] of puffs) {
    fillPixelEllipse(ctx, cx + ox * scale, cy + oy * scale + 5 * scale, rx * scale, ry * scale, shadowCol);
  }
  for (const [ox, oy, rx, ry] of puffs) {
    fillPixelEllipse(ctx, cx + ox * scale, cy + oy * scale, rx * scale, ry * scale, midCol);
  }
  for (const [ox, oy, rx, ry] of puffs) {
    fillPixelEllipse(
      ctx,
      cx + ox * scale - 2 * scale,
      cy + oy * scale - 3 * scale,
      rx * 0.72 * scale,
      ry * 0.52 * scale,
      topCol
    );
  }
  ctx.restore();
}

function getSnowPalette(skyMode: SceneSkyMode) {
  if (skyMode === 'night') {
    return {
      out: '#243652',
      sh: '#4d6b91',
      mid: '#7fa1c9',
      hi: '#bfd7f0',
      top: '#e6f1fa',
      ice: '#93c5fd',
      iceHi: '#e0f2fe',
    };
  }
  if (skyMode === 'sunset') {
    return {
      out: '#4a3d5c',
      sh: '#9587ad',
      mid: '#c4b8d6',
      hi: '#e4dced',
      top: '#fff5f7',
      ice: '#c7d2fe',
      iceHi: '#fff1f2',
    };
  }
  return {
    out: '#486581',
    sh: '#adc6de',
    mid: '#cfe2f2',
    hi: '#e6f1fa',
    top: '#ffffff',
    ice: '#7dd3fc',
    iceHi: '#ffffff',
  };
}

/**
 * Crisp scalloped pixel snowdrift cap resting cleanly on roofs, awnings, beams & railings.
 */
function drawSnowCap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  thickness: number,
  skyMode: SceneSkyMode,
  seed = 1
): void {
  const sp = getSnowPalette(skyMode);
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(6, Math.round(w));
  const th = Math.max(4, Math.round(thickness));

  // Soft snow body with scalloped lower overhang puffs
  rect(ctx, rx, ry, rw, Math.max(2, th - 2), sp.hi);
  rect(ctx, rx + 2, ry - 1, Math.max(2, rw - 4), 2, sp.top);
  rect(ctx, rx + 1, ry + Math.max(2, th - 3), Math.max(2, rw - 2), 2, sp.mid);
  rect(ctx, rx + 2, ry + Math.max(3, th - 1), Math.max(2, rw - 4), 1, sp.sh);

  // Organic scalloped snow mounds along the span
  const step = Math.max(10, Math.min(20, Math.round(rw / 6)));
  for (let sx = rx + 6; sx < rx + rw - 6; sx += step) {
    const moundR = 5 + Math.round(hash2d(sx, seed) * 4);
    const moundH = Math.max(3, Math.round(th * 0.52) + Math.round(hash2d(sx, seed + 1) * 2));
    fillPixelEllipse(ctx, sx, ry + 1, moundR, moundH, sp.hi);
    fillPixelEllipse(ctx, sx - 1, ry - 1, Math.max(2, moundR - 2), Math.max(2, moundH - 2), sp.top);
    // Tiny drooping snow tongue over the eave edge
    if (hash2d(sx, seed + 2) > 0.35) {
      const dropH = 2 + Math.round(hash2d(sx, seed + 3) * 3);
      rect(ctx, sx - 2, ry + th - 2, 5, dropH, sp.mid);
      rect(ctx, sx - 1, ry + th - 2, 3, Math.max(1, dropH - 1), sp.hi);
    }
  }
}

/**
 * Tiny glistening pixel crystal icicles hanging cleanly along winter eaves & railings.
 */
function drawIcicleRow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  spacing: number,
  skyMode: SceneSkyMode,
  seed = 1
): void {
  const sp = getSnowPalette(skyMode);
  const startX = Math.round(x);
  const baseY = Math.round(y);
  for (let ix = startX; ix < startX + w; ix += spacing) {
    const h = 4 + Math.round(hash2d(ix, seed) * 7);
    if (hash2d(ix, seed + 5) < 0.22) continue;
    rect(ctx, ix - 1, baseY, 3, 2, sp.mid);
    rect(ctx, ix, baseY + 2, 2, Math.max(2, Math.floor(h * 0.55)), sp.ice);
    rect(ctx, ix, baseY + 2, 1, Math.max(2, Math.floor(h * 0.5)), sp.iceHi);
    rect(ctx, ix, baseY + 2 + Math.floor(h * 0.55), 1, Math.max(1, Math.ceil(h * 0.45)), sp.iceHi);
  }
}

/**
 * Vibrant summer festival (夏祭) cyan-and-gold glass wind-chime (风铃) with swaying paper strip.
 */
function drawSummerWindChime(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeMs: number,
  phase: number,
  tint: 'cyan' | 'gold' | 'aqua'
): void {
  const sway = Math.round(Math.sin(timeMs / 460 + phase) * 2.4);
  const cx = Math.round(x);
  const cy = Math.round(y);
  const glassMain = tint === 'gold' ? '#facc15' : tint === 'aqua' ? '#2dd4bf' : '#38bdf8';
  const glassHi = tint === 'gold' ? '#fef9c3' : tint === 'aqua' ? '#ccfbf1' : '#e0f2fe';
  const stripCol = tint === 'gold' ? '#fef08a' : tint === 'aqua' ? '#a5f3fc' : '#bae6fd';
  const stripTrim = tint === 'gold' ? '#f59e0b' : '#0284c7';

  // Hanging thread
  rect(ctx, cx, cy, 1, 5, '#475569');
  // Delicate glass dome bell
  drawOutlinedEllipse(ctx, cx, cy + 9, 5, 5, glassMain, '#0f172a');
  fillPixelEllipse(ctx, cx - 1, cy + 8, 3, 3, glassHi);
  px(ctx, cx - 2, cy + 7, '#ffffff');
  // Rim wave line & clapper bead
  rect(ctx, cx - 4, cy + 12, 9, 2, '#0284c7');
  rect(ctx, cx - 1, cy + 14, 2, 2, '#fde047');
  // Swaying translucent tanzaku paper wish-strip
  rect(ctx, cx, cy + 16, 1, 3, '#94a3b8');
  rect(ctx, cx - 2 + sway, cy + 19, 5, 13, stripTrim);
  rect(ctx, cx - 1 + sway, cy + 20, 3, 11, stripCol);
  rect(ctx, cx + sway, cy + 22, 1, 5, '#0f172a');
}

/**
 * Lush blooming summer hydrangea bush (绣球花) in sky-blue, periwinkle & lavender clusters.
 */
function drawSummerHydrangeaBush(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  skyMode: SceneSkyMode,
  seed: number
): void {
  const leafPal =
    skyMode === 'night'
      ? {
          deep: '#031d13',
          shadow: '#063322',
          mid: '#0f4c36',
          light: '#1c6b4d',
          spec: '#349970',
          outline: '#02120b',
        }
      : skyMode === 'sunset'
      ? {
          deep: '#0b2b18',
          shadow: '#144a29',
          mid: '#1f7039',
          light: '#3da34d',
          spec: '#84cc58',
          outline: '#061a0e',
        }
      : {
          deep: '#083018',
          shadow: '#14532d',
          mid: '#15803d',
          light: '#22c55e',
          spec: '#86efac',
          outline: '#052010',
        };

  // Ground shadow beneath shrub
  ctx.save();
  ctx.globalAlpha = 0.24;
  fillPixelEllipse(ctx, cx + 1, cy + Math.round(9 * scale), Math.round(25 * scale), Math.round(6 * scale), '#051a10');
  ctx.restore();

  // Crisp serrated botanical pixel leaf foliage framing the hydrangea pom-poms (ZERO smooth ovals!)
  const lobes: CanopyLobeSpec[] = [
    { ox: Math.round(-12 * scale), oy: Math.round(3 * scale), rx: Math.max(9, Math.round(14 * scale)), ry: Math.max(7, Math.round(10 * scale)), seedOffset: 1 },
    { ox: Math.round(12 * scale), oy: Math.round(3 * scale), rx: Math.max(9, Math.round(14 * scale)), ry: Math.max(7, Math.round(10 * scale)), seedOffset: 2 },
    { ox: 0, oy: Math.round(1 * scale), rx: Math.max(11, Math.round(18 * scale)), ry: Math.max(8, Math.round(12 * scale)), seedOffset: 3 },
  ];
  drawCachedFoliageCanopy(ctx, {
    cx: Math.round(cx),
    cy: Math.round(cy + 1 * scale),
    rx: Math.max(18, Math.round(26 * scale)),
    ry: Math.max(11, Math.round(15 * scale)),
    style: 'oak',
    palette: leafPal,
    seed: 710 + seed * 17,
    lobes,
    showBranches: false,
    skyPeepholes: false,
    edgeLeaves: true,
    density: 1.1,
  });

  // 4 sculpted hydrangea floret pom-poms (crisp notched 4-petal pixel clusters in sky-blue, periwinkle & lavender)
  const heads: ReadonlyArray<readonly [number, number, number, string, string, string, string]> = [
    [-12, -5, 8, '#38bdf8', '#bae6fd', '#0284c7', '#0c4a6e'],
    [2, -9, 9, '#818cf8', '#e0e7ff', '#4f46e5', '#312e81'],
    [14, -4, 7, '#60a5fa', '#dbeafe', '#2563eb', '#1e3a8a'],
    [-2, 1, 7, '#c084fc', '#f3e8ff', '#7e22ce', '#4c1d95'],
  ];
  for (let i = 0; i < heads.length; i++) {
    const [ox, oy, r, main, hi, sh, deep] = heads[i];
    const hx = Math.round(cx + ox * scale);
    const hy = Math.round(cy + oy * scale);
    const hr = Math.max(4, Math.round(r * scale));
    // Notched scalloped floret cluster silhouette (deep base + shaded lower petals + sunlit top florets)
    const florets = 7;
    for (let k = 0; k < florets; k++) {
      const ang = (k / florets) * Math.PI * 2 + seed * 0.7 + i;
      const dist = k === 0 ? 0 : hr * 0.56;
      const fx = Math.round(hx + Math.cos(ang) * dist);
      const fy = Math.round(hy + Math.sin(ang) * dist * 0.82);
      // Dark crevice outline behind each floret
      rect(ctx, fx - 2, fy - 1, 5, 4, deep);
      rect(ctx, fx - 1, fy - 2, 3, 6, deep);
    }
    for (let k = 0; k < florets; k++) {
      const ang = (k / florets) * Math.PI * 2 + seed * 0.7 + i;
      const dist = k === 0 ? 0 : hr * 0.54;
      const fx = Math.round(hx + Math.cos(ang) * dist);
      const fy = Math.round(hy + Math.sin(ang) * dist * 0.8);
      const isUpper = fy <= hy;
      const petalCol = fy > hy + 1 ? sh : main;
      // 4-petal cross floret
      rect(ctx, fx - 2, fy, 5, 2, petalCol);
      rect(ctx, fx - 1, fy - 1, 3, 4, petalCol);
      if (isUpper) {
        rect(ctx, fx - 1, fy - 1, 2, 2, hi);
        px(ctx, fx, fy - 1, '#ffffff');
      }
      // Tiny contrasting stamen eye
      px(ctx, fx, fy + 1, isUpper ? main : deep);
    }
  }
}

function drawChochinLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bodyColor: string,
  coreColor: string,
  timeMs: number,
  phase: number,
  glowAlpha = 0.24,
  scale = 1,
  snowCap = false
): void {
  const sway = Math.round(Math.sin(timeMs / 880 + phase) * 2.8 * scale);
  const lx = Math.round(x + sway);
  const ly = Math.round(y);
  const rx = Math.round(11 * scale);
  const ry = Math.round(13 * scale);
  const cy = ly + ry + Math.round(4 * scale);

  // Stepped elliptical warm pixel halo
  drawPixelGlow(ctx, lx, cy, Math.round(30 * scale), Math.round(28 * scale), coreColor, glowAlpha);

  // Hanging cord & iron ring
  rect(ctx, lx - 1, ly - Math.round(8 * scale), 2, Math.round(10 * scale), '#23140e');
  rect(ctx, lx - Math.round(7 * scale), ly + 1, Math.round(14 * scale), Math.round(4 * scale), '#1c120d');
  rect(ctx, lx - Math.round(5 * scale), ly + 2, Math.round(10 * scale), 2, '#b45309');

  // Sculpted elliptical paper body
  drawOutlinedEllipse(ctx, lx, cy, rx, ry, shadeHex(bodyColor, -0.18), '#23140e');
  fillPixelEllipse(ctx, lx, cy, rx - 2, ry - 1, bodyColor);
  fillPixelEllipse(ctx, lx - 1, cy - 1, Math.max(3, rx - 5), Math.max(4, ry - 3), coreColor);
  fillPixelEllipse(ctx, lx - 2, cy - 2, Math.max(2, Math.round(rx * 0.34)), Math.max(3, Math.round(ry * 0.45)), '#fffbeb');

  // Optional crisp winter snow cap perched on top of lantern
  if (snowCap) {
    fillPixelEllipse(ctx, lx, ly + 4, Math.round(rx * 0.88), Math.max(3, Math.round(4 * scale)), '#cfe2f2');
    fillPixelEllipse(ctx, lx, ly + 2, Math.round(rx * 0.78), Math.max(2, Math.round(3 * scale)), '#ffffff');
  }

  // Horizontal bamboo paper ribs
  const ribCol = shadeHex(bodyColor, -0.34);
  for (const frac of [-0.48, 0, 0.48]) {
    const ryOff = Math.round(cy + ry * frac);
    const rw = Math.round(rx * Math.sqrt(Math.max(0.1, 1 - frac * frac)) * 1.9);
    rect(ctx, lx - Math.floor(rw / 2), ryOff, rw, 1, ribCol);
  }

  // Subtle kanji-like ink brush stroke in center
  ctx.save();
  ctx.globalAlpha = 0.55;
  rect(ctx, lx - 2, cy - 4, 4, 1, '#3b150e');
  rect(ctx, lx, cy - 5, 1, 9, '#3b150e');
  rect(ctx, lx - 3, cy, 6, 1, '#3b150e');
  ctx.restore();

  // Bottom lacquered cap & gently trailing gold tassel
  const botY = cy + ry;
  rect(ctx, lx - Math.round(6 * scale), botY - 1, Math.round(12 * scale), Math.round(4 * scale), '#1c120d');
  rect(ctx, lx - Math.round(4 * scale), botY, Math.round(8 * scale), 2, '#d97706');
  const tasselSway = Math.round(Math.sin(timeMs / 640 + phase + 0.7) * 1.6);
  rect(ctx, lx - 1, botY + 3, 2, Math.round(5 * scale), '#f59e0b');
  rect(ctx, lx - 2 + tasselSway, botY + Math.round(7 * scale), 4, Math.round(5 * scale), '#fbbf24');
  px(ctx, lx - 1 + tasselSway, botY + Math.round(12 * scale), '#fde047');
}

// ---------------------------------------------------------------------------
// Scene 1: 樱花温泉山谷 (drawHotSpringScene — Native 1280×720)
// ---------------------------------------------------------------------------

export function drawGraniteBoulder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  mossy: boolean,
  wetBottom = true,
  seed = 0,
  season: TownSeason = 'spring',
  skyMode: SceneSkyMode = 'day'
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.max(12, Math.round(w));
  const ih = Math.max(10, Math.round(h));

  const out = '#181412';
  const darkSh = shadeHex(base, -0.4);
  const sh = shadeHex(base, -0.2);
  const hi = shadeHex(base, 0.24);
  const spec = shadeHex(base, 0.44);
  const r = (k: number) => hash2d(seed * 17 + k, 31 + k * 7);

  // Build an 8-vertex craggy, faceted natural rock polygon (quantized to 2px steps — never a smooth oval)
  const q = (v: number) => Math.round(v / 2) * 2;
  const peakShift = (r(1) - 0.5) * 0.22;
  const verts: ReadonlyArray<readonly [number, number]> = [
    [q(iw * (0.12 + r(2) * 0.13)), q(ih * (0.12 + r(3) * 0.12))], // top-left shoulder
    [q(iw * (0.46 + peakShift)), q(ih * (0.03 + r(4) * 0.08))], // weathered crown peak
    [q(iw * (0.76 + r(5) * 0.12)), q(ih * (0.13 + r(6) * 0.14))], // top-right shoulder
    [q(iw * (0.94 + r(7) * 0.05)), q(ih * (0.44 + r(8) * 0.18))], // right crag flank
    [q(iw * (0.86 + r(9) * 0.08)), q(ih * (0.82 + r(10) * 0.1))], // bottom-right foot
    [q(iw * (0.48 + (r(11) - 0.5) * 0.16)), q(ih * (0.95 + r(12) * 0.04))], // grounded bottom
    [q(iw * (0.1 + r(13) * 0.1)), q(ih * (0.83 + r(14) * 0.1))], // bottom-left foot
    [q(iw * (0.02 + r(15) * 0.06)), q(ih * (0.44 + r(16) * 0.18))], // left crag flank
  ];

  // Scanline-rasterize the faceted polygon into per-row [minX, maxX] bounds
  const minX = new Int16Array(ih);
  const maxX = new Int16Array(ih);
  minX.fill(32767);
  maxX.fill(-32768);
  const nVerts = verts.length;
  for (let row = 0; row < ih; row++) {
    const py = row + 0.5;
    let lo = 32767;
    let hiX = -32768;
    for (let i = 0; i < nVerts; i++) {
      const [x1, y1] = verts[i];
      const [x2, y2] = verts[(i + 1) % nVerts];
      if ((y1 <= py && y2 > py) || (y2 <= py && y1 > py)) {
        const t = (py - y1) / (y2 - y1);
        const ixCross = Math.round(x1 + t * (x2 - x1));
        if (ixCross < lo) lo = ixCross;
        if (ixCross > hiX) hiX = ixCross;
      }
    }
    if (hiX >= lo) {
      // Subtle 1-2px rock-chip indentations along flanks for hand-chiseled pixel silhouette
      const chipL =
        row > ih * 0.25 && row < ih * 0.72 && hash2d(seed + Math.floor(row / 3), 61) > 0.78 ? 1 : 0;
      const chipR =
        row > ih * 0.25 && row < ih * 0.72 && hash2d(seed + Math.floor(row / 3), 67) > 0.78 ? 1 : 0;
      minX[row] = Math.max(1, lo + chipL);
      maxX[row] = Math.min(iw - 2, Math.max(minX[row] + 2, hiX - chipR));
    }
  }

  let firstRow = -1;
  let lastRow = -1;
  for (let row = 0; row < ih; row++) {
    if (maxX[row] >= minX[row]) {
      if (firstRow === -1) firstRow = row;
      lastRow = row;
    }
  }
  if (firstRow === -1) return;

  // Ground / waterline subtle drop shadow beneath rock base
  ctx.save();
  ctx.globalAlpha = wetBottom ? 0.34 : 0.26;
  ctx.fillStyle = wetBottom ? '#083344' : '#1c1917';
  const baseL = minX[lastRow];
  const baseR = maxX[lastRow];
  ctx.fillRect(ix + baseL - 1, iy + lastRow + 1, baseR - baseL + 3, 2);
  ctx.fillRect(ix + baseL + 2, iy + lastRow + 3, Math.max(2, baseR - baseL - 3), 1);
  ctx.restore();

  // Pass 1: Crisp 1px dark crevice pixel outline following exact faceted contour
  ctx.fillStyle = out;
  for (let row = firstRow; row <= lastRow; row++) {
    const l = minX[row];
    const ri = maxX[row];
    if (ri < l) continue;
    ctx.fillRect(ix + l - 1, iy + row, ri - l + 3, 1);
    if (row === firstRow) {
      ctx.fillRect(ix + l, iy + row - 1, ri - l + 1, 1);
    }
    if (row === lastRow) {
      ctx.fillRect(ix + l, iy + row + 1, ri - l + 1, 1);
    }
  }

  // Facet geometry parameters (unique chiseled planes per seed)
  const ridgeBaseY = Math.round(ih * (0.26 + r(21) * 0.12));
  const ridgeSlope = (r(22) - 0.42) * 0.22;
  const splitBaseX = Math.round(iw * (0.56 + r(23) * 0.16));
  const splitSlope = (r(24) - 0.35) * 0.38;
  const underBaseY = Math.round(ih * (0.74 + r(25) * 0.08));
  const wetRows = wetBottom ? Math.min(6, Math.max(4, Math.round(ih * 0.18))) : 0;

  // Pass 2: 4-Plane Sculpted Pixel Facets (Top sunlit plateau, Front-left lit face, Right shadow plane, Deep undercut)
  for (let row = firstRow; row <= lastRow; row++) {
    const l = minX[row];
    const ri = maxX[row];
    if (ri < l) continue;
    const isTopRim = row <= firstRow + 1;
    const splitX = Math.round(splitBaseX + (row - ridgeBaseY) * splitSlope);
    const wetStart = lastRow - wetRows;

    for (let col = l; col <= ri; col++) {
      // Quantize ridge height in 2px chunks for crisp pixel-art facets
      const stepCol = col & ~1;
      const ridgeY = Math.round(ridgeBaseY + (stepCol - iw * 0.5) * ridgeSlope);
      const underY = Math.round(underBaseY + Math.sin(stepCol * 0.22 + seed) * 1.5);
      const bayer = BAYER4[row & 3][col & 3];

      let colHex: string;
      if (row >= lastRow - 1 || col >= ri - 1) {
        colHex = darkSh;
      } else if (row < ridgeY) {
        // Weathered sunlit top plateau facet
        if (isTopRim && col < splitX + 2) {
          colHex = spec;
        } else if (col > splitX + 3) {
          colHex = bayer > 9 ? base : hi;
        } else {
          colHex = row === firstRow + 2 && col < iw * 0.6 && bayer < 6 ? spec : hi;
        }
      } else if (row === ridgeY && col < splitX + 2) {
        // Sharp specular chisel ridge separating top plateau from front face
        colHex = col < splitX - 2 ? spec : hi;
      } else if (row >= underY) {
        // Deep lower undercut crevice plane
        colHex = row === underY && col < splitX && bayer < 7 ? sh : darkSh;
      } else if (col >= splitX) {
        // Shaded right-hand angular facet plane
        if (col === splitX && bayer < 10) {
          colHex = darkSh;
        } else {
          colHex = col > ri - 4 && bayer > 7 ? darkSh : sh;
        }
      } else {
        // Main front-left weathered granite face
        if (col <= l + 1) {
          colHex = sh;
        } else if (row < ridgeY + 3 && bayer < 6) {
          colHex = hi;
        } else if (col >= splitX - 2 && bayer > 10) {
          colHex = sh;
        } else {
          colHex = base;
        }
      }

      // Darkened wet mineral saturation along the waterline (clipped strictly to rock scanlines)
      if (wetBottom && row >= wetStart) {
        const wetDepth = row - wetStart;
        if (wetDepth >= wetRows - 1) {
          colHex = '#0f766e';
        } else if (wetDepth >= wetRows - 3) {
          colHex = col >= splitX ? '#1c1917' : '#292524';
        } else if ((row + col) % 2 === 0 || col >= splitX) {
          colHex = darkSh;
        }
      }

      ctx.fillStyle = colHex;
      ctx.fillRect(ix + col, iy + row, 1, 1);
    }
  }

  // Pass 3: Carved Diagonal Hairline Fracture Cracks, Strata Ledges & Mineral Quartz/Mica Flecks
  const crackStartCol = Math.round(iw * (0.28 + r(30) * 0.34));
  const crackStartRow = Math.min(lastRow - 4, Math.max(firstRow + 3, ridgeBaseY + 1));
  const crackLen = Math.max(4, Math.min(12, Math.round(Math.min(iw, ih) * 0.28)));
  const crackDir = seed % 2 === 0 ? 1 : -1;
  for (let k = 0; k < crackLen; k++) {
    const cr = crackStartRow + Math.floor(k * 0.8);
    const cc = crackStartCol + Math.round(k * 0.65 * crackDir);
    if (cr > firstRow + 1 && cr < lastRow - (wetBottom ? 4 : 1) && cc > minX[cr] + 1 && cc < maxX[cr] - 2) {
      px(ctx, ix + cc, iy + cr, out);
      px(ctx, ix + cc + 1, iy + cr, hi);
    }
  }
  // Secondary shorter horizontal volcanic strata notch on larger boulders
  if (iw >= 42 && ih >= 28) {
    const stRow = Math.min(lastRow - (wetBottom ? 6 : 3), Math.round(ih * (0.52 + r(32) * 0.14)));
    const stStart = Math.max(minX[stRow] + 4, Math.round(iw * (0.18 + r(33) * 0.22)));
    const stLen = Math.min(14, Math.round(iw * 0.24));
    for (let k = 0; k < stLen; k++) {
      const cc = stStart + k;
      if (cc < maxX[stRow] - 3) {
        px(ctx, ix + cc, iy + stRow, darkSh);
        if (k % 2 === 0 && stRow + 1 < lastRow) {
          px(ctx, ix + cc, iy + stRow + 1, hi);
        }
      }
    }
  }
  // Feldspar/mica mineral speckles strictly clipped inside rock interior
  const speckCount = Math.max(6, Math.min(18, Math.round((iw * ih) / 110)));
  for (let i = 0; i < speckCount; i++) {
    const sr = firstRow + 2 + Math.floor(hash2d(seed + i, 41) * Math.max(1, lastRow - firstRow - 4));
    if (sr < 0 || sr >= ih || maxX[sr] - minX[sr] < 4) continue;
    const sc = minX[sr] + 2 + Math.floor(hash2d(seed + i, 42) * Math.max(1, maxX[sr] - minX[sr] - 4));
    if (wetBottom && sr >= lastRow - wetRows) continue;
    const isLight = i % 3 !== 0;
    px(ctx, ix + sc, iy + sr, isLight ? (sc < splitBaseX ? spec : hi) : darkSh);
  }

  // Crisp water-lap turquoise foam glints along wet waterline
  if (wetBottom) {
    const wlRow = Math.max(firstRow + 1, lastRow - 1);
    const wlL = minX[wlRow];
    const wlR = maxX[wlRow];
    if (wlR - wlL > 6) {
      rect(ctx, ix + wlL + 2, iy + wlRow, Math.max(4, Math.round((wlR - wlL) * 0.36)), 1, '#5eead4');
      rect(
        ctx,
        ix + wlL + Math.round((wlR - wlL) * 0.58),
        iy + wlRow,
        Math.max(3, Math.round((wlR - wlL) * 0.26)),
        1,
        '#99f6e4'
      );
      px(ctx, ix + wlL + 4, iy + wlRow, '#f0fdfa');
    }
  }

  // Pass 4: Contour-Hugging Seasonal Crown Dressing (Sculpted Snow Drapes or Creeping Pixel Moss — ZERO Ellipses!)
  if (season === 'winter') {
    const sp = getSnowPalette(skyMode);
    const capMaxRows = Math.max(5, Math.round(ih * 0.42));
    for (let col = 1; col < iw - 1; col++) {
      // Find topmost rock pixel in this column
      let topR = -1;
      for (let row = firstRow; row <= Math.min(lastRow, firstRow + capMaxRows); row++) {
        if (col >= minX[row] && col <= maxX[row]) {
          topR = row;
          break;
        }
      }
      if (topR === -1 || topR > firstRow + Math.round(ih * 0.24)) continue;
      // Sculpted wavy snow drape depth with overhanging tongues
      const wave =
        Math.sin(col * 0.24 + seed * 1.7) * 2.2 + Math.cos(col * 0.48 + seed) * 1.3;
      const depth = Math.max(2, Math.round(ih * 0.22 + wave));
      const endR = Math.min(lastRow - 3, topR + depth);
      for (let row = Math.max(0, topR - 1); row <= endR; row++) {
        if (row >= ih) break;
        if (row >= firstRow && (col < minX[row] || col > maxX[row])) continue;
        const rel = row - (topR - 1);
        const snowCol =
          rel === 0
            ? sp.top
            : rel <= 2
            ? sp.hi
            : row === endR
            ? sp.sh
            : sp.mid;
        px(ctx, ix + col, iy + row, snowCol);
      }
    }
  } else if (mossy) {
    const mPal =
      season === 'summer'
        ? { out: '#052e16', dark: '#14532d', mid: '#16a34a', hi: '#4ade80' }
        : season === 'autumn'
        ? { out: '#422006', dark: '#713f12', mid: '#a16207', hi: '#eab308' }
        : { out: '#1a2e05', dark: '#3f6212', mid: '#65a30d', hi: '#a3e635' };

    // Creeping moss blanket hugging upper contour & spilling organically into cracks
    const mossStart = Math.round(iw * (0.08 + r(50) * 0.16));
    const mossEnd = Math.round(iw * (0.58 + r(51) * 0.28));
    for (let col = mossStart; col <= mossEnd; col++) {
      let topR = -1;
      for (let row = firstRow; row <= Math.min(lastRow, firstRow + Math.round(ih * 0.35)); row++) {
        if (col >= minX[row] && col <= maxX[row]) {
          topR = row;
          break;
        }
      }
      if (topR === -1) continue;
      const edgeTaper =
        Math.min((col - mossStart) / 6, (mossEnd - col) / 6, 1);
      const tendril =
        hash2d(seed + (col >> 1), 55) > 0.78 ? 3 : 0;
      const depth = Math.max(
        2,
        Math.round((ih * 0.17 + Math.sin(col * 0.35 + seed) * 2 + tendril) * edgeTaper)
      );
      const endR = Math.min(lastRow - (wetBottom ? 6 : 2), topR + depth);
      for (let row = topR; row <= endR; row++) {
        if (col < minX[row] || col > maxX[row]) continue;
        const rel = row - topR;
        const mCol =
          rel === 0
            ? mPal.hi
            : row === endR
            ? mPal.dark
            : rel <= 2 && (col + row) % 2 === 0
            ? mPal.hi
            : mPal.mid;
        px(ctx, ix + col, iy + row, mCol);
      }
      if (endR + 1 < lastRow && col >= minX[endR + 1] && col <= maxX[endR + 1]) {
        px(ctx, ix + col, iy + endR + 1, mPal.out);
      }
    }

    // Dainty seasonal accent resting on rock shoulder (petals / blossom / maple leaf)
    const accRow = Math.min(lastRow - 4, firstRow + Math.round(ih * 0.24));
    const accCol = Math.min(maxX[accRow] - 4, Math.max(minX[accRow] + 3, Math.round(iw * (0.56 + r(58) * 0.22))));
    if (season === 'spring' && seed % 2 === 0) {
      rect(ctx, ix + accCol, iy + accRow, 4, 2, '#f9a8d4');
      px(ctx, ix + accCol + 1, iy + accRow, '#fff1f2');
    } else if (season === 'summer' && seed % 3 === 0) {
      px(ctx, ix + accCol, iy + accRow, '#fef9c3');
      px(ctx, ix + accCol + 1, iy + accRow + 1, '#ffffff');
    } else if (season === 'autumn') {
      rect(ctx, ix + accCol, iy + accRow, 5, 3, seed % 2 === 0 ? '#dc2626' : '#f97316');
      px(ctx, ix + accCol + 2, iy + accRow, '#fde047');
    }
  } else {
    // Subtle pale weathered lichen fleck or fallen leaf on non-mossy stones so none look sterile
    if (iw >= 36 && seed % 2 === 0) {
      const lr = Math.min(lastRow - (wetBottom ? 6 : 3), firstRow + Math.round(ih * 0.32));
      const lc = Math.min(maxX[lr] - 5, Math.max(minX[lr] + 4, Math.round(iw * (0.28 + r(59) * 0.36))));
      const lichenCol = season === 'autumn' ? '#a16207' : '#849678';
      px(ctx, ix + lc, iy + lr, lichenCol);
      px(ctx, ix + lc + 1, iy + lr, lichenCol);
      px(ctx, ix + lc + 2, iy + lr + 1, shadeHex(lichenCol, -0.18));
    }
    if (season === 'spring' && seed % 3 === 1) {
      const pr = firstRow + Math.round(ih * 0.22);
      const pc = Math.round(iw * 0.44);
      if (pc > minX[pr] && pc + 3 < maxX[pr]) {
        rect(ctx, ix + pc, iy + pr, 3, 2, '#fbcfe8');
        px(ctx, ix + pc + 1, iy + pr, '#fff1f2');
      }
    } else if (season === 'autumn' && seed % 3 === 0) {
      const pr = firstRow + Math.round(ih * 0.22);
      const pc = Math.round(iw * 0.46);
      if (pc > minX[pr] && pc + 4 < maxX[pr]) {
        rect(ctx, ix + pc, iy + pr, 5, 3, '#ef4444');
        px(ctx, ix + pc + 2, iy + pr, '#fde047');
      }
    }
  }
}

function drawHiResSakuraTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  height: number,
  scale: number,
  timeMs: number,
  seed: number,
  skyMode: SceneSkyMode,
  season: TownSeason = 'spring'
): void {
  const sway = Math.round(Math.sin(timeMs / 1100 + seed * 1.8) * (season === 'winter' ? 1.2 : 3.0));
  const topY = Math.round(groundY - height);

  // Soft ground shadow beneath tree
  ctx.save();
  ctx.globalAlpha = skyMode === 'night' ? 0.32 : season === 'winter' ? 0.18 : 0.22;
  fillPixelEllipse(ctx, x, groundY + 4, 62 * scale, 13 * scale, season === 'winter' ? '#334155' : '#1e1b2e');
  ctx.restore();

  if (season === 'spring') {
    const hdH = Math.round(height * 1.62);
    if (
      drawModularSpriteBottom(ctx, 'props', 'nature_sakura_tree', x + Math.round(sway * 0.35), groundY + 6, hdH, hdH, {
        flipX: seed % 2 === 0,
      })
    ) {
      return;
    }
  }

  // Seasonal ground scatter around the tree roots
  if (season === 'spring') {
    for (let i = 0; i < 14; i++) {
      const ox = Math.round((hash2d(seed * 20 + i, 5) - 0.5) * 116 * scale);
      const oy = Math.round((hash2d(seed * 20 + i, 6) - 0.3) * 20 * scale);
      rect(ctx, x + ox, groundY + oy, 3, 2, i % 3 === 0 ? '#fbcfe8' : '#f472b6');
      if (i % 4 === 0) px(ctx, x + ox + 1, groundY + oy, '#fff1f2');
    }
  } else if (season === 'summer') {
    for (let i = 0; i < 10; i++) {
      const ox = Math.round((hash2d(seed * 20 + i, 5) - 0.5) * 110 * scale);
      const oy = Math.round((hash2d(seed * 20 + i, 6) - 0.3) * 18 * scale);
      rect(ctx, x + ox, groundY + oy, 3, 2, i % 3 === 0 ? '#4ade80' : '#16a34a');
      if (i % 5 === 0) rect(ctx, x + ox + 1, groundY + oy - 1, 2, 2, '#ef4444'); // fallen ripe summer cherry
    }
  } else if (season === 'autumn') {
    const leafCols = ['#dc2626', '#ea580c', '#f59e0b', '#fde047', '#b91c1c'];
    for (let i = 0; i < 20; i++) {
      const ox = Math.round((hash2d(seed * 20 + i, 5) - 0.5) * 124 * scale);
      const oy = Math.round((hash2d(seed * 20 + i, 6) - 0.3) * 22 * scale);
      rect(ctx, x + ox, groundY + oy, 4, 2, leafCols[i % leafCols.length]);
      if (i % 3 === 0) px(ctx, x + ox + 1, groundY + oy - 1, '#fef08a');
    }
  } else {
    // Winter: crisp snowdrift cushion piled around tree base
    const sp = getSnowPalette(skyMode);
    fillPixelEllipse(ctx, x, groundY + 2, 42 * scale, 10 * scale, sp.mid);
    fillPixelEllipse(ctx, x - 4 * scale, groundY, 34 * scale, 7 * scale, sp.hi);
    fillPixelEllipse(ctx, x - 6 * scale, groundY - 2, 22 * scale, 4 * scale, sp.top);
  }

  // Gnarled tapered organic bark trunk (curved scanlines, never a plain rectangle!)
  const barkOut = '#1a0e0e';
  const barkDark = season === 'winter' ? '#24181a' : '#3a1f22';
  const barkMid = season === 'winter' ? '#3d2a2d' : '#583034';
  const barkHi = season === 'winter' ? '#63494d' : '#7a474b';
  const barkLenticel = '#2b1518';

  for (let dy = 0; dy <= height; dy++) {
    const t = dy / height; // 0 = crown base, 1 = ground
    const curve = Math.sin(t * Math.PI * 1.15 + seed) * 7 * scale;
    const flare = t > 0.78 ? Math.pow((t - 0.78) / 0.22, 2) * 14 * scale : 0;
    const halfW = Math.max(5, Math.round((8 + t * 5.5) * scale + flare));
    const cx = Math.round(x + curve);
    const y = topY + dy;

    rect(ctx, cx - halfW - 1, y, halfW * 2 + 2, 1, barkOut);
    rect(ctx, cx - halfW, y, halfW * 2, 1, barkMid);
    // Sunlit left bark bevel & shadowed right side
    rect(ctx, cx - halfW, y, Math.max(2, Math.round(halfW * 0.42)), 1, barkHi);
    rect(ctx, cx + Math.round(halfW * 0.32), y, Math.max(2, Math.round(halfW * 0.68)), 1, barkDark);
    // Horizontal sakura bark lenticels (signature cherry bark markings!)
    if (dy % 9 === 0 || dy % 13 === 2) {
      const lx = cx - Math.round(halfW * 0.4) + Math.round(hash2d(dy, seed) * halfW * 0.6);
      rect(ctx, lx, y, Math.max(4, Math.round(halfW * 0.45)), 1, barkLenticel);
    }
  }

  // Grasping flared root spurs + seasonal root dressing
  fillPixelEllipse(ctx, x - 14 * scale, groundY - 1, 10 * scale, 4 * scale, barkDark);
  fillPixelEllipse(ctx, x + 14 * scale, groundY - 1, 10 * scale, 4 * scale, barkDark);
  if (season === 'winter') {
    const sp = getSnowPalette(skyMode);
    fillPixelEllipse(ctx, x - 12 * scale, groundY - 4, 9 * scale, 4 * scale, sp.hi);
    fillPixelEllipse(ctx, x + 12 * scale, groundY - 3, 8 * scale, 3 * scale, sp.top);
  } else if (season === 'autumn') {
    fillPixelEllipse(ctx, x - 8 * scale, groundY - 3, 6 * scale, 3 * scale, '#92400e');
    fillPixelEllipse(ctx, x - 9 * scale, groundY - 4, 3 * scale, 2 * scale, '#f59e0b');
  } else {
    fillPixelEllipse(ctx, x - 8 * scale, groundY - 3, 6 * scale, 3 * scale, season === 'summer' ? '#14532d' : '#4d7c0f');
    fillPixelEllipse(ctx, x - 9 * scale, groundY - 4, 3 * scale, 2 * scale, season === 'summer' ? '#22c55e' : '#84cc16');
  }

  // WINTER SCULPTED GNARLED FORKED BRANCHES + NATURAL CLINGING SNOW RIDGES (ZERO oval snowballs!)
  if (season === 'winter') {
    const sp = getSnowPalette(skyMode);
    const winterBoughs: ReadonlyArray<readonly [number, number, number, number, number, number, number]> = [
      // [x0, y0, x1, y1, startThick, endThick, archY]
      // Main sweeping primary boughs
      [-4, 20, -58, -12, 8, 3, -9],
      [4, 22, 56, -10, 8, 3, -8],
      [-2, 14, -40, -40, 7, 2, -7],
      [3, 14, 42, -38, 7, 2, -7],
      [0, 10, -6, -58, 6, 2, -6],
      // Secondary forked winter limbs & fine outer twigs
      [-32, 0, -64, -28, 5, 2, -6],
      [-24, -14, -56, -46, 4, 1, -5],
      [-42, -2, -66, 2, 3, 1, -3],
      [30, 2, 64, -24, 5, 2, -6],
      [26, -12, 54, -44, 4, 1, -5],
      [42, 0, 64, 4, 3, 1, -3],
      [-14, -24, -32, -60, 4, 1, -5],
      [14, -22, 32, -58, 4, 1, -5],
      [-3, -34, 14, -66, 3, 1, -4],
      [-18, -42, -4, -68, 2, 1, -3],
    ];

    // Pass 1: Draw all gnarled forked winter bark limbs
    for (let bi = 0; bi < winterBoughs.length; bi++) {
      const [x0, y0, x1, y1, st, et, arch] = winterBoughs[bi];
      const bx0 = Math.round(x + x0 * scale);
      const by0 = Math.round(topY + y0 * scale);
      const bx1 = Math.round(x + x1 * scale + sway * 0.55);
      const by1 = Math.round(topY + y1 * scale);
      drawGnarledBranch(
        ctx,
        bx0,
        by0,
        bx1,
        by1,
        Math.max(2, Math.round(st * scale)),
        Math.max(1, Math.round(et * scale)),
        barkMid,
        barkOut,
        seed * 19 + bi * 7,
        Math.round(arch * scale)
      );
    }

    // Pass 2: Sculpted clinging pixel snow ridges resting along upper faces & crooks of bare boughs
    for (let bi = 0; bi < winterBoughs.length; bi++) {
      const [x0, y0, x1, y1, st, et, arch] = winterBoughs[bi];
      const bx0 = x + x0 * scale;
      const by0 = topY + y0 * scale;
      const bx1 = x + x1 * scale + sway * 0.55;
      const by1 = topY + y1 * scale;
      const bSeed = seed * 19 + bi * 7;
      const archScaled = arch * scale;
      const segs = Math.max(10, Math.round(Math.hypot(bx1 - bx0, by1 - by0) / 3));

      for (let s = 1; s < segs; s++) {
        const u = s / segs;
        // Skip small wind-swept gaps for organic broken snow crust
        if (hash2d(bSeed + s, 71) > 0.88 && s > 2 && s < segs - 2) continue;
        const knurl = Math.sin(u * Math.PI * 3.2 + bSeed) * (1.8 * (1 - u * 0.4));
        const bow = Math.sin(u * Math.PI) * archScaled;
        const px0 = Math.round(bx0 + (bx1 - bx0) * u);
        const py0 = Math.round(by0 + (by1 - by0) * u + bow + knurl);
        const branchTh = Math.max(1, Math.round((st + (et - st) * u) * scale));
        // Thicker pillowed snow crust near forks/mid-boughs, tapering cleanly toward twig tips
        const forkBoost = u > 0.18 && u < 0.72 ? 2 : 0;
        const crestH = Math.max(
          2,
          Math.round((2.4 + (1 - u * 0.55) * 3.4 + Math.sin(u * Math.PI * 5 + bSeed) * 1.2 + forkBoost) * scale)
        );
        const crestW = Math.max(3, Math.round((branchTh + 2.5) * 0.95));
        const topEdge = py0 - Math.floor(branchTh / 2) - crestH + 1;
        const leftEdge = px0 - Math.floor(crestW / 2);

        // Crisp dark outline cap + cool shadow lip + mid/hi/top snow layers
        rect(ctx, leftEdge - 1, topEdge - 1, crestW + 2, 1, sp.out);
        rect(ctx, leftEdge - 1, topEdge, 1, crestH, sp.out);
        rect(ctx, leftEdge + crestW, topEdge, 1, crestH, sp.out);
        rect(ctx, leftEdge, topEdge, crestW, crestH, sp.mid);
        rect(ctx, leftEdge, topEdge + crestH - 1, crestW, 1, sp.sh);
        rect(ctx, leftEdge, topEdge, Math.max(2, crestW - 1), Math.max(1, crestH - 2), sp.hi);
        rect(ctx, leftEdge + 1, topEdge, Math.max(1, crestW - 2), Math.max(1, Math.floor(crestH * 0.45)), sp.top);
      }

      // Cozy nestled snowdrift cushion in major primary branch forks
      if (bi < 5) {
        const fx = Math.round(bx0 + (bx1 - bx0) * 0.34);
        const fy = Math.round(by0 + (by1 - by0) * 0.34 + archScaled * 0.85) - Math.round(5 * scale);
        const cw = Math.max(8, Math.round(12 * scale));
        rect(ctx, fx - Math.floor(cw / 2) - 1, fy - 2, cw + 2, 5, sp.out);
        rect(ctx, fx - Math.floor(cw / 2), fy - 1, cw, 4, sp.mid);
        rect(ctx, fx - Math.floor(cw / 2), fy - 1, cw - 1, 2, sp.hi);
        rect(ctx, fx - Math.floor(cw / 2) + 1, fy - 2, Math.max(4, cw - 3), 2, sp.top);
      }
    }

    // Subtle animated frost crystal sparkles along bare sunlit snow ridges
    for (let gi = 0; gi < 6; gi++) {
      const gx = Math.round(x + (hash2d(seed * 31 + gi, 81) - 0.5) * 108 * scale + sway * 0.5);
      const gy = Math.round(topY - (10 + hash2d(seed * 31 + gi, 82) * 52) * scale);
      if (Math.sin(timeMs / 540 + seed + gi * 2.1) > 0.35) {
        px(ctx, gx, gy, '#ffffff');
        px(ctx, gx - 1, gy, sp.ice);
        px(ctx, gx + 1, gy, sp.ice);
      }
    }
    return;
  }

  // Spreading gnarled forked boughs reaching out into the foliage clouds (spring / summer / autumn)
  const branches: ReadonlyArray<readonly [number, number, number, number, number, number, number]> = [
    [-4, 18, -42, -8, 7, 2, -8],
    [4, 22, 44, -4, 7, 2, -7],
    [-2, 10, -28, -26, 6, 2, -6],
    [3, 12, 30, -24, 6, 2, -6],
    [0, 8, 2, -32, 5, 2, -5],
  ];
  for (let bi = 0; bi < branches.length; bi++) {
    const [x0, y0, x1, y1, st, et, arch] = branches[bi];
    drawGnarledBranch(
      ctx,
      Math.round(x + x0 * scale),
      Math.round(topY + y0 * scale),
      Math.round(x + x1 * scale + sway * 0.4),
      Math.round(topY + y1 * scale),
      Math.max(2, Math.round(st * scale)),
      Math.max(1, Math.round(et * scale)),
      barkMid,
      barkOut,
      seed * 13 + bi * 5,
      Math.round(arch * scale)
    );
  }

  // 5-Tone Sculpted Organic Foliage Canopy Palette per Season × SkyMode
  const pal =
    season === 'summer'
      ? skyMode === 'night'
        ? { out: '#022012', t1: '#063322', t2: '#0b5238', t3: '#15803d', t4: '#22c55e', t5: '#86efac' }
        : skyMode === 'sunset'
        ? { out: '#092412', t1: '#144221', t2: '#1d6931', t3: '#2f9642', t4: '#7cc447', t5: '#d9f99d' }
        : { out: '#052e16', t1: '#14532d', t2: '#15803d', t3: '#22c55e', t4: '#4ade80', t5: '#bbf7d0' }
      : season === 'autumn'
      ? skyMode === 'night'
        ? { out: '#2b0909', t1: '#591212', t2: '#8a1c14', t3: '#b83214', t4: '#d96b1f', t5: '#f59e0b' }
        : skyMode === 'sunset'
        ? { out: '#3b0808', t1: '#7f1d1d', t2: '#c22915', t3: '#ea580c', t4: '#f59e0b', t5: '#fef08a' }
        : { out: '#450a0a', t1: '#7f1d1d', t2: '#b91c1c', t3: '#ea580c', t4: '#f59e0b', t5: '#fde047' }
      : skyMode === 'night'
      ? { out: '#2d0c24', t1: '#59163c', t2: '#831843', t3: '#be185d', t4: '#e879a8', t5: '#fbcfe8' }
      : skyMode === 'sunset'
      ? { out: '#4a1230', t1: '#831843', t2: '#be185d', t3: '#f472b6', t4: '#fed7e2', t5: '#fff5f7' }
      : { out: '#521436', t1: '#831843', t2: '#be185d', t3: '#f472b6', t4: '#fbcfe8', t5: '#fff1f2' };

  // Rich asymmetrical botanical leaf-cloud lobes rendered via cached pixelFoliageEngine (ZERO smooth ovals!)
  const rawLobes: ReadonlyArray<readonly [number, number, number, number]> = [
    [-52, -4, 28, 20],
    [50, -6, 28, 20],
    [-34, -26, 32, 23],
    [34, -24, 32, 23],
    [-16, -44, 33, 24],
    [18, -42, 32, 23],
    [0, -54, 32, 22],
    [-22, -4, 33, 21],
    [22, -2, 33, 21],
    [0, -18, 40, 26],
  ];
  const lobes: CanopyLobeSpec[] = rawLobes.map(([ox, oy, rx, ry], idx) => ({
    ox: Math.round(ox * scale),
    oy: Math.round(oy * scale),
    rx: Math.max(12, Math.round(rx * scale)),
    ry: Math.max(10, Math.round(ry * scale)),
    seedOffset: idx + 1,
  }));

  const foliageStyle: FoliageStyle =
    season === 'spring' ? 'sakura' : season === 'autumn' ? 'maple' : 'oak';

  drawCachedFoliageCanopy(ctx, {
    cx: Math.round(x),
    cy: Math.round(topY),
    rx: Math.round(72 * scale),
    ry: Math.round(52 * scale),
    style: foliageStyle,
    palette: {
      deep: pal.t1,
      shadow: pal.t2,
      mid: pal.t3,
      light: pal.t4,
      spec: pal.t5,
      outline: pal.out,
    },
    seed: 840 + seed * 29,
    lobes,
    showBranches: true,
    branchOrigin: { ox: 0, oy: Math.round(14 * scale) },
    barkColor: barkMid,
    skyPeepholes: true,
    edgeLeaves: true,
    swayX: sway,
    windPhase: timeMs / 1000,
    accentDots:
      season === 'spring'
        ? { color: pal.t4, hiColor: pal.t5, count: 16 }
        : season === 'autumn'
        ? { color: pal.t5, hiColor: '#fef9c3', count: 10 }
        : undefined,
  });

  // Summer Hazakura signature: tiny glossy ruby-red summer cherries dangling inside the emerald canopy!
  if (season === 'summer') {
    for (let c = 0; c < 11; c++) {
      const idx = (c * 2) % rawLobes.length;
      const [ox, oy, rx, ry] = rawLobes[idx];
      const jx = (hash2d(seed * 60 + c, 31) - 0.5) * rx * 1.05;
      const jy = (hash2d(seed * 60 + c, 32) - 0.35) * ry * 0.85;
      const cx0 = Math.round(x + (ox + jx) * scale + sway);
      const cy0 = Math.round(topY + (oy + jy) * scale);
      // Tiny dark stem + paired ruby cherries with crisp specular catchlight
      rect(ctx, cx0 + 1, cy0 - 3, 1, 3, '#14532d');
      rect(ctx, cx0 - 1, cy0, 4, 4, '#7f1d1d');
      rect(ctx, cx0, cy0 + 1, 3, 3, '#ef4444');
      px(ctx, cx0, cy0 + 1, '#fecaca');
      if (c % 2 === 0) {
        rect(ctx, cx0 + 3, cy0 + 1, 4, 4, '#7f1d1d');
        rect(ctx, cx0 + 4, cy0 + 2, 3, 3, '#dc2626');
        px(ctx, cx0 + 4, cy0 + 2, '#fca5a5');
      }
    }
  }
}

function drawOnsenRubberDuck(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  timeMs: number
): void {
  const dx = Math.round(cx + Math.sin(timeMs / 1350) * 18);
  const dy = Math.round(cy + Math.cos(timeMs / 480) * 2);

  // Delicate floating water ripple ring & soft underwater shadow
  ctx.save();
  ctx.globalAlpha = 0.34;
  fillPixelEllipse(ctx, dx + 1, dy + 8, 17, 6, '#0d5c63');
  ctx.globalAlpha = 0.55;
  rect(ctx, dx - 16, dy + 7, 34, 1, '#99f6e4');
  rect(ctx, dx - 12, dy + 10, 26, 1, '#ccfbf1');
  ctx.restore();

  // Plump sculpted body + upturned tail feather
  drawOutlinedEllipse(ctx, dx - 1, dy + 2, 12, 8, '#eab308', '#5c2d0c');
  fillPixelEllipse(ctx, dx - 2, dy + 1, 10, 6, '#facc15');
  fillPixelEllipse(ctx, dx - 3, dy - 1, 7, 4, '#fde047');
  // Cute upturned pixel tail on left
  rect(ctx, dx - 15, dy - 3, 5, 5, '#5c2d0c');
  rect(ctx, dx - 14, dy - 2, 4, 4, '#facc15');
  rect(ctx, dx - 13, dy - 2, 2, 2, '#fef08a');

  // Sculpted tucked wing with highlight & shadow curve
  fillPixelEllipse(ctx, dx - 3, dy + 3, 6, 4, '#ca8a04');
  fillPixelEllipse(ctx, dx - 3, dy + 2, 5, 3, '#fde047');
  rect(ctx, dx - 6, dy + 1, 5, 1, '#fef9c3');

  // Round sculpted head on right
  drawOutlinedEllipse(ctx, dx + 8, dy - 6, 7, 7, '#eab308', '#5c2d0c');
  fillPixelEllipse(ctx, dx + 7, dy - 7, 6, 5, '#fde047');
  fillPixelEllipse(ctx, dx + 6, dy - 9, 4, 3, '#fef9c3');

  // Sculpted orange duck bill
  rect(ctx, dx + 13, dy - 7, 7, 5, '#7c2d12');
  rect(ctx, dx + 14, dy - 6, 5, 3, '#f97316');
  rect(ctx, dx + 14, dy - 6, 4, 1, '#fdba74');
  px(ctx, dx + 18, dy - 5, '#ea580c');

  // Glossy black eye with crisp 1px white catchlight & rosy cheek
  rect(ctx, dx + 9, dy - 8, 3, 3, '#18181b');
  px(ctx, dx + 10, dy - 8, '#ffffff');
  rect(ctx, dx + 7, dy - 4, 3, 2, '#fda4af');
}

function drawFloatingSakeTray(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeMs: number,
  season: TownSeason = 'spring'
): void {
  const bob = Math.round(Math.sin(timeMs / 540 + 0.6) * 2.5);
  const tx = Math.round(x);
  const ty = Math.round(y + bob);

  // Water ripples & dark reflection under floating cedar tray
  ctx.save();
  ctx.globalAlpha = 0.35;
  rect(ctx, tx - 2, ty + 18, 60, 6, '#0d5c63');
  ctx.globalAlpha = 0.58;
  rect(ctx, tx - 5, ty + 19, 66, 1, '#99f6e4');
  rect(ctx, tx + 2, ty + 23, 52, 1, '#ccfbf1');
  ctx.restore();

  // Beveled Hinoki cedar floating tray with raised rim lip & woodgrain
  bevelRect(ctx, tx, ty + 6, 56, 14, '#a16234', '#3b1d0c');
  rect(ctx, tx + 3, ty + 8, 50, 8, '#c68a52');
  rect(ctx, tx + 4, ty + 9, 48, 2, '#e2b07d');
  rect(ctx, tx + 4, ty + 13, 48, 1, '#8c5328');
  // Recessed inner tray floor
  rect(ctx, tx + 5, ty + 10, 46, 5, '#b87b44');

  // Ceramic Tokkuri Sake Carafe (left side of tray) with cobalt-blue glaze stripe!
  rect(ctx, tx + 11, ty - 7, 12, 19, '#1e293b'); // silhouette outline
  rect(ctx, tx + 13, ty - 11, 8, 6, '#1e293b'); // neck outline
  rect(ctx, tx + 12, ty - 6, 10, 17, '#f1f5f9'); // ceramic body
  rect(ctx, tx + 14, ty - 10, 6, 6, '#f8fafc'); // tapered neck
  rect(ctx, tx + 13, ty - 11, 8, 2, '#cbd5e1'); // flared lip
  rect(ctx, tx + 12, ty + 1, 10, 4, '#2563eb'); // cobalt glaze band
  rect(ctx, tx + 13, ty + 2, 8, 2, '#60a5fa'); // glaze highlight
  rect(ctx, tx + 13, ty - 5, 2, 13, '#ffffff'); // glossy porcelain highlight
  rect(ctx, tx + 20, ty - 5, 2, 15, '#cbd5e1'); // shaded right edge

  // Two tiny Ceramic Ochoko Sake Cups (right side of tray)
  for (const [ox, filled] of [
    [tx + 29, true],
    [tx + 41, false],
  ] as const) {
    rect(ctx, ox, ty + 4, 9, 8, '#1e293b');
    rect(ctx, ox + 1, ty + 5, 7, 6, '#f8fafc');
    rect(ctx, ox + 1, ty + 8, 7, 2, '#3b82f6'); // blue stripe
    rect(ctx, ox + 2, ty + 5, 5, 2, filled ? '#fef08a' : '#e2e8f0'); // warm sake inside
    px(ctx, ox + 2, ty + 6, '#ffffff');
  }

  // Seasonal floating accent right beside the tray
  const petalDrift = Math.round(Math.sin(timeMs / 700) * 2);
  if (season === 'spring') {
    rect(ctx, tx - 10 + petalDrift, ty + 11, 4, 3, '#f472b6');
    rect(ctx, tx - 9 + petalDrift, ty + 10, 2, 2, '#fbcfe8');
    px(ctx, tx - 9 + petalDrift, ty + 11, '#fff1f2');
  } else if (season === 'summer') {
    rect(ctx, tx - 11 + petalDrift, ty + 11, 6, 2, '#16a34a');
    rect(ctx, tx - 10 + petalDrift, ty + 10, 4, 2, '#4ade80');
  } else if (season === 'autumn') {
    rect(ctx, tx - 11 + petalDrift, ty + 11, 5, 3, '#dc2626');
    rect(ctx, tx - 10 + petalDrift, ty + 10, 3, 2, '#f97316');
    px(ctx, tx - 9 + petalDrift, ty + 11, '#fde047');
  } else {
    // Winter: iconic floating golden yuzu citrus fruit (柚子汤)!
    drawOutlinedEllipse(ctx, tx - 9 + petalDrift, ty + 12, 5, 4, '#facc15', '#854d0e');
    fillPixelEllipse(ctx, tx - 10 + petalDrift, ty + 11, 3, 2, '#fef08a');
    px(ctx, tx - 9 + petalDrift, ty + 8, '#16a34a');
  }
}

function drawHotSpringSkyStatic(
  ctx: CanvasRenderingContext2D,
  skyMode: SceneSkyMode,
  season: TownSeason = 'spring'
): void {
  const pal =
    season === 'winter'
      ? {
          day: ['#3264a8', '#689ad4', '#a8cce8', '#e2f0fa'],
          sunset: ['#1d1845', '#5a3673', '#b36b8c', '#e8b6b0'],
          night: ['#040818', '#0a1536', '#162859', '#27407a'],
        }[skyMode]
      : season === 'autumn'
      ? {
          day: ['#2862b8', '#5293db', '#9ec9ed', '#f7dfb8'],
          sunset: ['#240e38', '#7d2648', '#d95b38', '#f8b962'],
          night: ['#07091a', '#121636', '#242252', '#3d2f63'],
        }[skyMode]
      : season === 'summer'
      ? {
          day: ['#1658c7', '#2f8ae8', '#6ec3fb', '#c0eeff'],
          sunset: ['#1c1147', '#6e286b', '#d65668', '#fba862'],
          night: ['#04091c', '#0b193d', '#162d5e', '#244075'],
        }[skyMode]
      : {
          day: ['#2265c9', '#4a98ea', '#89ccf9', '#cbeeff'],
          sunset: ['#1d1145', '#6b2766', '#cc556b', '#f8a567'],
          night: ['#050919', '#0d1636', '#1b2654', '#2c366b'],
        }[skyMode];

  rect(ctx, 0, 0, W, 92, pal[0]);
  drawDitherBand(ctx, 92, 62, pal[0], pal[1]);
  rect(ctx, 0, 154, W, 62, pal[1]);
  drawDitherBand(ctx, 216, 62, pal[1], pal[2]);
  rect(ctx, 0, 278, W, 56, pal[2]);
  drawDitherBand(ctx, 334, 58, pal[2], pal[3]);
  rect(ctx, 0, 392, W, 30, pal[3]);
}

function drawHotSpringTerrainStatic(
  ctx: CanvasRenderingContext2D,
  skyMode: SceneSkyMode,
  season: TownSeason = 'spring'
): void {
  const pal =
    season === 'summer'
      ? {
          day: {
            mFarL: '#567eb5',
            mFarR: '#3e5e8f',
            mSnowL: '#f8fafc',
            mSnowR: '#cbd5e1',
            mist: '#d0f2ff',
            mMid: '#26664b',
            mMidHi: '#388561',
            pineBack: '#14532d',
            pineFront: '#0f3d21',
            g1: '#2e9944',
            g2: '#207d37',
            g3: '#165e2a',
            g4: '#0f451f',
          },
          sunset: {
            mFarL: '#6e4978',
            mFarR: '#442a57',
            mSnowL: '#ffedd5',
            mSnowR: '#f9a8d4',
            mist: '#f8b48e',
            mMid: '#374a44',
            mMidHi: '#4e6959',
            pineBack: '#1c3b31',
            pineFront: '#122923',
            g1: '#35733b',
            g2: '#25572d',
            g3: '#193f22',
            g4: '#112e19',
          },
          night: {
            mFarL: '#203261',
            mFarR: '#131d40',
            mSnowL: '#cbd5e1',
            mSnowR: '#64748b',
            mist: '#2b3b6e',
            mMid: '#122c38',
            mMidHi: '#1c404d',
            pineBack: '#0a2923',
            pineFront: '#061c18',
            g1: '#154d38',
            g2: '#0f3b2c',
            g3: '#0a2b20',
            g4: '#061f17',
          },
        }[skyMode]
      : season === 'autumn'
      ? {
          day: {
            mFarL: '#7a84b0',
            mFarR: '#59638f',
            mSnowL: '#fff7ed',
            mSnowR: '#d6d3d1',
            mist: '#fde6c4',
            mMid: '#8a5233',
            mMidHi: '#b86b35',
            pineBack: '#9a3412',
            pineFront: '#7c2d12',
            g1: '#c49138',
            g2: '#a67429',
            g3: '#82571d',
            g4: '#613f15',
          },
          sunset: {
            mFarL: '#7d4a6e',
            mFarR: '#4f2b4d',
            mSnowL: '#ffedd5',
            mSnowR: '#fca5a5',
            mist: '#f5a973',
            mMid: '#6e342d',
            mMidHi: '#964733',
            pineBack: '#7f1d1d',
            pineFront: '#591616',
            g1: '#9c632b',
            g2: '#7d4b20',
            g3: '#5e3617',
            g4: '#422510',
          },
          night: {
            mFarL: '#292e57',
            mFarR: '#1a1d3d',
            mSnowL: '#cbd5e1',
            mSnowR: '#64748b',
            mist: '#36335e',
            mMid: '#3d252b',
            mMidHi: '#543235',
            pineBack: '#4a1d1f',
            pineFront: '#331216',
            g1: '#523b26',
            g2: '#3d2b1c',
            g3: '#2b1e14',
            g4: '#1f150e',
          },
        }[skyMode]
      : season === 'winter'
      ? {
          day: {
            mFarL: '#8da9cc',
            mFarR: '#6784ab',
            mSnowL: '#ffffff',
            mSnowR: '#cfe2f2',
            mist: '#e6f1fa',
            mMid: '#7c9bb8',
            mMidHi: '#cfe2f2',
            pineBack: '#314f66',
            pineFront: '#223a4d',
            g1: '#e6f1fa',
            g2: '#cfe2f2',
            g3: '#adc6de',
            g4: '#8da9c4',
          },
          sunset: {
            mFarL: '#7d6999',
            mFarR: '#544675',
            mSnowL: '#fff1f2',
            mSnowR: '#c7b8d9',
            mist: '#e3c7d6',
            mMid: '#6c6285',
            mMidHi: '#b8aac9',
            pineBack: '#353a57',
            pineFront: '#242940',
            g1: '#ddd0e6',
            g2: '#c2b3d1',
            g3: '#9c8db3',
            g4: '#796c91',
          },
          night: {
            mFarL: '#2c416b',
            mFarR: '#1b2b4d',
            mSnowL: '#dbeafe',
            mSnowR: '#7fa1c9',
            mist: '#3a5482',
            mMid: '#243a5e',
            mMidHi: '#4f6e96',
            pineBack: '#1a2f4a',
            pineFront: '#112136',
            g1: '#7fa1c7',
            g2: '#5f80a8',
            g3: '#446187',
            g4: '#314a6b',
          },
        }[skyMode]
      : {
          day: {
            mFarL: '#6e89ba',
            mFarR: '#516a99',
            mSnowL: '#f8fafc',
            mSnowR: '#cbd5e1',
            mist: '#d6f0ff',
            mMid: '#3f687a',
            mMidHi: '#528091',
            pineBack: '#275948',
            pineFront: '#1d4438',
            g1: '#52a84a',
            g2: '#3f8c3d',
            g3: '#2e6e31',
            g4: '#235627',
          },
          sunset: {
            mFarL: '#7a4a78',
            mFarR: '#4c2c57',
            mSnowL: '#ffedd5',
            mSnowR: '#f9a8d4',
            mist: '#f8b48e',
            mMid: '#4c3457',
            mMidHi: '#6b476b',
            pineBack: '#2d3b4a',
            pineFront: '#1f2b38',
            g1: '#527d42',
            g2: '#3e6334',
            g3: '#2c4a27',
            g4: '#1f361d',
          },
          night: {
            mFarL: '#243463',
            mFarR: '#162042',
            mSnowL: '#cbd5e1',
            mSnowR: '#64748b',
            mist: '#313d70',
            mMid: '#182545',
            mMidHi: '#24355e',
            pineBack: '#132d33',
            pineFront: '#0d2026',
            g1: '#204f41',
            g2: '#173d33',
            g3: '#102c25',
            g4: '#0b201b',
          },
        }[skyMode];

  // 1. Painterly Snow-Capped Japanese Alpine Peaks (Mt. Fuji hero silhouette + flanking ridges)
  const snowScale = season === 'winter' ? 2.15 : season === 'summer' ? 0.58 : season === 'autumn' ? 0.85 : 1.0;
  const peaks = [
    { cx: 168, w: 430, h: 212, flatTop: 0, snowFrac: Math.min(0.86, 0.36 * snowScale) },
    { cx: 510, w: 540, h: 256, flatTop: 34, snowFrac: Math.min(0.88, 0.42 * snowScale) }, // Mt. Fuji hero!
    { cx: 880, w: 470, h: 226, flatTop: 0, snowFrac: Math.min(0.86, 0.36 * snowScale) },
    { cx: 1185, w: 390, h: 194, flatTop: 0, snowFrac: Math.min(0.84, 0.33 * snowScale) },
  ];

  const baseY = 388;
  for (const pk of peaks) {
    const half = pk.w * 0.5;
    for (let x = Math.max(0, Math.floor(pk.cx - half)); x <= Math.min(W - 2, Math.ceil(pk.cx + half)); x += 2) {
      const dx = Math.abs(x - pk.cx);
      const norm = dx / half;
      if (norm > 1) continue;

      // Graceful concave Mt. Fuji sweep vs sharp alpine ridge
      const rawProfile =
        pk.flatTop > 0
          ? dx < pk.flatTop * 0.5
            ? 1
            : Math.pow(1 - (dx - pk.flatTop * 0.5) / (half - pk.flatTop * 0.5), 1.38)
          : 1 - norm;
      const ridgeJitter = Math.sin(x * 0.032) * 5 + Math.sin(x * 0.095) * 2.5;
      const colH = Math.max(0, Math.round(rawProfile * pk.h + ridgeJitter * (1 - norm * 0.7)));
      const topY = baseY - colH;
      const isRight = x > pk.cx + Math.sin(topY * 0.06) * 8;

      // Base sunlit/shadowed rock slope
      rect(ctx, x, topY, 2, colH + 10, isRight ? pal.mFarR : pal.mFarL);

      // Stepped secondary ridge shadow spur
      if (!isRight && Math.sin(x * 0.045 + pk.cx) > 0.42 && colH > 40) {
        rect(ctx, x, topY + Math.round(colH * 0.32), 2, Math.round(colH * 0.5), shadeHex(pal.mFarL, -0.14));
      }

      // Faceted snow cap with irregular jagged snow tongues creeping down ravines
      const snowTongue = Math.sin(x * 0.09) * 14 + Math.cos(x * 0.19) * 8;
      const snowLineY = baseY - pk.h * (1 - pk.snowFrac) + snowTongue;
      const snowH = Math.round(snowLineY - topY);
      if (snowH > 2) {
        rect(ctx, x, topY, 2, snowH, isRight ? pal.mSnowR : pal.mSnowL);
        if (!isRight && snowH > 8) {
          rect(ctx, x, topY, 2, 4, '#ffffff');
        }
      }
    }
  }

  // 2. Soft Dithered Alpine Valley Mist Band
  ctx.save();
  ctx.globalAlpha = skyMode === 'night' ? 0.3 : 0.42;
  drawDitherBand(ctx, 326, 48, 'rgba(0,0,0,0)', pal.mist);
  ctx.restore();

  // 3. Mid-Distance Forested Foothills & Seasonal Treeline
  for (let x = 0; x < W; x += 2) {
    const hillH = 54 + Math.sin(x * 0.011 + 0.9) * 22 + Math.sin(x * 0.031) * 9;
    const hillY = Math.round(388 - hillH);
    rect(ctx, x, hillY, 2, hillH + 10, pal.mMid);
    rect(ctx, x, hillY, 2, season === 'winter' ? 8 : 4, pal.mMidHi);
  }
  // Distant valley rim treeline (snow-capped pines in winter, fiery crimson/gold foliage in autumn, deep emerald in summer)
  const sp = getSnowPalette(skyMode);
  for (let px0 = 4; px0 < W; px0 += 14) {
    const h = 24 + Math.round(hash2d(px0, 71) * 22);
    const base = 392;
    const r = hash2d(px0, 72);
    let col = r > 0.45 ? pal.pineBack : pal.pineFront;
    if (season === 'autumn') {
      col =
        r > 0.72
          ? skyMode === 'night' ? '#7f1d1d' : '#b91c1c'
          : r > 0.46
          ? skyMode === 'night' ? '#9a3412' : '#ea580c'
          : r > 0.22
          ? skyMode === 'night' ? '#854d0e' : '#d97706'
          : pal.pineFront;
    } else if (season === 'spring' && r > 0.78) {
      col = skyMode === 'night' ? '#831843' : '#f472b6'; // distant blooming mountain sakura!
    }
    for (let dy = 0; dy < h; dy += 2) {
      const half = Math.max(1, Math.round((dy / h) * 8));
      rect(ctx, px0 - half, base - h + dy, half * 2 + 1, 2, col);
      // Winter snow-frosted pine boughs
      if (season === 'winter' && (dy < 6 || dy % 8 === 0)) {
        rect(ctx, px0 - Math.max(1, half - 1), base - h + dy, Math.max(2, half * 2 - 1), 2, dy < 6 ? sp.top : sp.hi);
      }
    }
  }

  // 4. Terraced Mountain Meadow Ground (y: 384..720)
  rect(ctx, 0, 384, W, 112, pal.g1);
  drawDitherBand(ctx, 482, 26, pal.g1, pal.g2);
  rect(ctx, 0, 508, W, 148, pal.g2);
  drawDitherBand(ctx, 646, 20, pal.g2, pal.g3);
  rect(ctx, 0, 666, W, 54, pal.g3);

  // Terraced hillside plateau supporting the Observatory Deck on the right (x: 806..1280, y: 356..456)
  rect(ctx, 804, 356, 476, 98, pal.g1);
  rect(ctx, 804, 354, 476, 5, season === 'winter' ? sp.top : shadeHex(pal.g1, 0.24));
  // Dark recessed soil-crevice backing behind 2-course staggered dry-stone retaining wall
  rect(ctx, 804, 436, 476, 22, '#1c1816');
  // Ground cast shadow along base of retaining wall
  ctx.save();
  ctx.globalAlpha = 0.28;
  rect(ctx, 804, 456, 476, 5, '#14110f');
  ctx.restore();

  // 2-course staggered hand-fitted dry-stone retaining wall (top course y=437..446, bottom course y=447..456)
  const wallTones =
    season === 'winter'
      ? ['#7e8fa3', '#6c7c90', '#8fa0b3', '#617082']
      : ['#878079', '#78716c', '#948b83', '#6c655f'];
  for (let course = 0; course < 2; course++) {
    const cy0 = course === 0 ? 437 : 447;
    const ch = 9;
    let sx = course === 0 ? 806 : 816;
    let idx = 0;
    while (sx < W) {
      const h1 = hash2d(sx + course * 31, 83);
      const sw = 18 + Math.round(h1 * 12);
      const wClip = Math.min(sw, W - sx);
      const base = wallTones[(idx + course * 2) % wallTones.length];
      const hi = shadeHex(base, 0.24);
      const sh = shadeHex(base, -0.26);
      const deep = '#231e1c';

      // Chamfered dry-stone block with recessed dark crevices between neighbors
      rect(ctx, sx + 1, cy0, Math.max(2, wClip - 2), ch, deep);
      rect(ctx, sx, cy0 + 1, wClip, ch - 2, deep);
      if (wClip > 4) {
        rect(ctx, sx + 1, cy0 + 1, wClip - 2, ch - 2, base);
        rect(ctx, sx + 2, cy0 + 1, Math.max(1, wClip - 4), 2, hi);
        rect(ctx, sx + 1, cy0 + ch - 2, wClip - 2, 1, sh);
        rect(ctx, sx + wClip - 2, cy0 + 2, 1, ch - 3, sh);
        // Subtle chiseled stone fracture line on wider blocks
        if (wClip >= 22 && h1 > 0.55) {
          rect(ctx, sx + Math.round(wClip * 0.45), cy0 + 3, 1, 3, deep);
          px(ctx, sx + Math.round(wClip * 0.45) + 1, cy0 + 3, hi);
        }
      }

      // Mossy crevice tufts & overhanging meadow turf blades (or winter snow lips) along top course
      if (course === 0) {
        if (season === 'winter') {
          rect(ctx, sx + 1, cy0 - 2, Math.max(2, wClip - 2), 4, sp.hi);
          rect(ctx, sx + 2, cy0 - 2, Math.max(2, wClip - 4), 2, sp.top);
          if (h1 > 0.6) {
            rect(ctx, sx + 4, cy0 + 2, 3, 2, sp.mid);
          }
        } else {
          // Overhanging grass blades draping over the dry-stone cap
          const bladeDark = shadeHex(pal.g2, -0.22);
          const bladeLit = shadeHex(pal.g1, 0.22);
          for (let bx = sx + 2; bx < sx + wClip - 3; bx += 5) {
            const bl = 2 + Math.floor(hash2d(bx, 85) * 4);
            rect(ctx, bx, cy0 - 2, 2, bl + 1, bladeDark);
            rect(ctx, bx, cy0 - 2, 1, bl, bladeLit);
          }
          // Nestled moss pillow tucked into top joint crevice
          if (hash2d(sx, 84) > 0.52 && wClip > 10) {
            const mDark = season === 'autumn' ? '#854d0e' : season === 'summer' ? '#15803d' : '#4d7c0f';
            const mHi = season === 'autumn' ? '#eab308' : season === 'summer' ? '#4ade80' : '#a3e635';
            rect(ctx, sx + 3, cy0 + 6, 7, 3, mDark);
            rect(ctx, sx + 4, cy0 + 6, 5, 1, mHi);
          }
        }
      } else if (season !== 'winter' && hash2d(sx, 86) > 0.7) {
        // Tiny tucked fern/moss sprig at base crevice
        px(ctx, sx + 2, cy0 + ch - 2, season === 'autumn' ? '#ca8a04' : '#65a30d');
        px(ctx, sx + 3, cy0 + ch - 1, season === 'autumn' ? '#854d0e' : '#3f6212');
      }

      sx += sw + 2;
      idx++;
    }
  }

  // Rich meadow micro-details: season-tailored snowdrifts, autumn maple carpet, summer clover or spring grass & petals
  if (season === 'winter') {
    // Sculpted rolling snowdrifts & sparkling ice-blue frost glints across the snowfield (ZERO green grass!)
    for (let i = 0; i < 42; i++) {
      const dx = Math.floor(hash2d(i, 141) * (W - 40)) + 20;
      const dy = 398 + Math.floor(hash2d(i, 142) * 176);
      if (dx > 175 && dx < 712 && dy > 368 && dy < 590) continue;
      const rx = 18 + Math.round(hash2d(i, 143) * 26);
      const ry = 4 + Math.round(hash2d(i, 144) * 5);
      fillPixelEllipse(ctx, dx, dy + 2, rx, ry, pal.g3);
      fillPixelEllipse(ctx, dx - 2, dy, Math.max(8, rx - 3), Math.max(3, ry - 1), sp.top);
    }
    for (let i = 0; i < 95; i++) {
      const fx = Math.floor(hash2d(i, 145) * (W - 16)) + 8;
      const fy = 392 + Math.floor(hash2d(i, 146) * 188);
      if (fx > 180 && fx < 704 && fy > 370 && fy < 588) continue;
      rect(ctx, fx, fy, i % 3 === 0 ? 3 : 2, 2, i % 2 === 0 ? sp.top : sp.ice);
    }
  } else {
    for (let i = 0; i < 220; i++) {
      const gx = Math.floor(hash2d(i, 41) * (W - 12)) + 6;
      const gy = 392 + Math.floor(hash2d(i, 42) * 188);
      // Avoid drawing grass inside onsen pool interior
      if (gx > 180 && gx < 704 && gy > 370 && gy < 588) continue;
      const darkG = shadeHex(pal.g2, -0.24);
      const brightG = shadeHex(pal.g1, 0.24);
      // 3-blade sculpted grass tuft
      rect(ctx, gx, gy + 2, 6, 2, darkG);
      rect(ctx, gx, gy - 2, 2, 4, pal.g3);
      rect(ctx, gx + 2, gy - 4, 2, 6, brightG);
      rect(ctx, gx + 4, gy - 1, 2, 3, pal.g2);
      // Seasonal meadow accents
      if (season === 'spring' && i % 7 === 0) {
        const fCol = i % 21 === 0 ? '#fef08a' : i % 14 === 0 ? '#f8fafc' : '#f9a8d4';
        rect(ctx, gx + 1, gy - 5, 3, 3, fCol);
        px(ctx, gx + 2, gy - 4, i % 21 === 0 ? '#f59e0b' : '#fb7185');
      } else if (season === 'summer' && i % 9 === 0) {
        const fCol = i % 18 === 0 ? '#38bdf8' : '#fde047';
        rect(ctx, gx + 1, gy - 5, 3, 3, fCol);
        px(ctx, gx + 2, gy - 4, '#ffffff');
      } else if (season === 'autumn' && i % 4 === 0) {
        // Abundant red, orange & golden fallen maple leaves on the autumn meadow
        const lCol = i % 12 === 0 ? '#dc2626' : i % 8 === 0 ? '#ea580c' : '#f59e0b';
        rect(ctx, gx, gy, 5, 3, lCol);
        px(ctx, gx + 2, gy, '#fde047');
      }
    }
  }

  // 5. Stone Flagstone Footpath along bottom (core road y: 588..656, full verge y: 588..700)
  if (season === 'winter') {
    // Frost-dusted packed path with snow-edged verges
    rect(ctx, 0, 588, W, 112, '#64748b');
    rect(ctx, 0, 591, W, 106, '#94a3b8');
    rect(ctx, 0, 596, W, 94, '#b8cadb');
    rect(ctx, 0, 604, W, 56, '#cbd9e6');
  } else {
    rect(ctx, 0, 588, W, 112, '#4a2e1b');
    rect(ctx, 0, 591, W, 106, '#966d46');
    rect(ctx, 0, 596, W, 94, '#b0865c');
    rect(ctx, 0, 604, W, 56, '#c1976b');
  }

  // Packed-earth / snow-gravel micro-pebbles
  for (let i = 0; i < 180; i++) {
    const ex = Math.floor(hash2d(i, 91) * W);
    const ey = 594 + Math.floor(hash2d(i, 92) * 98);
    const ew = 2 + Math.floor(hash2d(i, 93) * 5);
    const pCol =
      season === 'winter'
        ? i % 3 === 0 ? sp.mid : sp.top
        : i % 3 === 0 ? '#855b37' : '#d4ac80';
    rect(ctx, ex, ey, ew, 2, pCol);
  }

  // Sculpted chamfered & cracked granite flagstones with tiny tucked seam pebbles (y: 596..676)
  for (let sx = 16; sx < W - 24; sx += 52) {
    const sy = 602 + Math.round((hash2d(sx, 77) - 0.5) * 26);
    const sw = 32 + Math.round(hash2d(sx, 78) * 16);
    const sh = 18 + Math.round(hash2d(sx, 79) * 8);
    const base =
      season === 'winter'
        ? hash2d(sx, 80) > 0.5 ? '#94a3b8' : '#7c8ea3'
        : hash2d(sx, 80) > 0.5 ? '#a8a29e' : '#96908c';
    const hi = shadeHex(base, 0.26);
    const shCol = shadeHex(base, -0.26);
    const deep = '#3b3532';

    // Stepped 2-stage chamfered silhouette outline + subtle soil recess shadow
    rect(ctx, sx + 3, sy + sh - 1, sw - 6, 2, '#2a221d');
    rect(ctx, sx + 4, sy, sw - 8, sh, deep);
    rect(ctx, sx + 2, sy + 1, sw - 4, sh - 2, deep);
    rect(ctx, sx, sy + 3, sw, sh - 6, deep);
    // Inner chamfered granite slab body
    rect(ctx, sx + 4, sy + 1, sw - 8, sh - 2, base);
    rect(ctx, sx + 2, sy + 2, sw - 4, sh - 4, base);
    rect(ctx, sx + 1, sy + 3, sw - 2, sh - 6, base);
    // Chiseled sunlit top-left bevel & bottom-right undercut
    rect(ctx, sx + 5, sy + 2, sw - 10, 2, hi);
    rect(ctx, sx + 2, sy + 3, 2, sh - 7, hi);
    rect(ctx, sx + 4, sy + sh - 3, sw - 8, 2, shCol);
    rect(ctx, sx + sw - 3, sy + 4, 2, sh - 8, shCol);

    // Subtle stepped diagonal hairline fracture crack with lit companion edge
    const cStart = sx + Math.round(sw * (0.34 + hash2d(sx, 82) * 0.26));
    const cDir = hash2d(sx, 83) > 0.5 ? 1 : -1;
    for (let k = 0; k < 6; k++) {
      const cx0 = cStart + Math.floor(k * 0.6) * cDir;
      const cy0 = sy + 4 + k;
      if (cy0 < sy + sh - 3 && cx0 > sx + 3 && cx0 < sx + sw - 4) {
        px(ctx, cx0, cy0, shCol);
        px(ctx, cx0 + 1, cy0, hi);
      }
    }
    // Mineral grain flecks
    px(ctx, sx + 7, sy + 7, hi);
    px(ctx, sx + sw - 9, sy + sh - 6, shCol);

    // Tiny tucked seam pebbles nestled in the soil crevices beside each flagstone
    const pebX1 = sx - 5;
    const pebY1 = sy + sh - 6;
    if (pebX1 > 2) {
      rect(ctx, pebX1, pebY1, 5, 4, deep);
      rect(ctx, pebX1 + 1, pebY1 + 1, 3, 2, shCol);
      px(ctx, pebX1 + 1, pebY1 + 1, hi);
    }
    const pebX2 = sx + sw + 2;
    const pebY2 = sy + 4;
    if (pebX2 + 5 < W) {
      rect(ctx, pebX2, pebY2, 4, 3, deep);
      rect(ctx, pebX2 + 1, pebY2 + 1, 2, 1, base);
      px(ctx, pebX2 + 1, pebY2 + 1, hi);
    }

    if (season === 'winter') {
      // Crisp snow patch clinging to top corner of flagstone
      rect(ctx, sx + 4, sy + 1, Math.round(sw * 0.52), 4, sp.hi);
      rect(ctx, sx + 6, sy + 1, Math.round(sw * 0.36), 2, sp.top);
    } else if (hash2d(sx, 81) > 0.6) {
      const m1 = season === 'autumn' ? '#a16207' : season === 'summer' ? '#15803d' : '#65a30d';
      const m2 = season === 'autumn' ? '#eab308' : season === 'summer' ? '#4ade80' : '#a3e635';
      rect(ctx, sx + 4, sy + 1, 7, 3, m1);
      rect(ctx, sx + 5, sy + 1, 4, 2, m2);
    }
  }

  // Seasonal scatter along the stone footpath (spring pink petals / autumn crimson-gold maple leaves)
  if (season === 'spring') {
    for (let i = 0; i < 36; i++) {
      const px0 = Math.floor(hash2d(i, 151) * (W - 20)) + 10;
      const py0 = 594 + Math.floor(hash2d(i, 152) * 96);
      rect(ctx, px0, py0, 4, 2, i % 2 === 0 ? '#f9a8d4' : '#fbcfe8');
      if (i % 3 === 0) px(ctx, px0 + 1, py0, '#fff1f2');
    }
  } else if (season === 'autumn') {
    const aCols = ['#dc2626', '#ea580c', '#f59e0b', '#fde047', '#b91c1c'];
    for (let i = 0; i < 48; i++) {
      const lx0 = Math.floor(hash2d(i, 153) * (W - 20)) + 10;
      const ly0 = 594 + Math.floor(hash2d(i, 154) * 96);
      rect(ctx, lx0, ly0, 5, 3, aCols[i % aCols.length]);
      px(ctx, lx0 + 2, ly0, '#fef08a');
    }
  }

  // Organic overhanging verges along top & bottom edges of footpath (snowdrifts in winter, foliage in warm seasons)
  for (let x = 0; x < W; x += 12) {
    const hTop = 4 + Math.floor(hash2d(x, 101) * 5);
    const hBot = 6 + Math.floor(hash2d(x, 102) * 8);
    if (season === 'winter') {
      rect(ctx, x, 585, 12, hTop + 3, sp.hi);
      rect(ctx, x + 2, 584, 8, 3, sp.top);
      rect(ctx, x, 700 - hBot - 2, 12, hBot + 22, pal.g2);
      rect(ctx, x + 1, 700 - hBot - 2, 10, 5, sp.top);
    } else {
      rect(ctx, x, 586, 8, hTop, pal.g3);
      rect(ctx, x + 2, 585, 4, 3, pal.g1);
      rect(ctx, x, 700 - hBot, 10, hBot + 20, pal.g4);
      rect(ctx, x + 2, 700 - hBot, 6, 4, pal.g2);
    }
  }
}

export function drawHotSpringScene(
  ctx: CanvasRenderingContext2D,
  opts: HotSpringSceneOptions
): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  const { skyMode, soaking, marshmallowState, timeMs } = opts;
  const season: TownSeason = opts.season ?? 'spring';
  const sp = getSnowPalette(skyMode);

  const waterPal = {
    day: {
      deep: '#0b7a7d',
      mid: '#14b8a6',
      inner: '#2dd4bf',
      hi: '#99f6e4',
      spec: '#f0fdfa',
      amb: '',
      ambA: 0,
    },
    sunset: {
      deep: '#105466',
      mid: '#1c8c8e',
      inner: '#2fb3ab',
      hi: '#67e8f9',
      spec: '#fef3c7',
      amb: '#fb923c',
      ambA: 0.08,
    },
    night: {
      deep: '#093c4f',
      mid: '#0f766e',
      inner: '#149e91',
      hi: '#5eead4',
      spec: '#ccfbf1',
      amb: '#0f172a',
      ambA: 0.15,
    },
  }[skyMode];

  // 1. Cached Bayer-Dithered Alpine Sky (keyed by skyMode + season!)
  drawCachedStaticLayer(ctx, `hs-sky-${skyMode}-${season}`, W, 422, (c) =>
    drawHotSpringSkyStatic(c, skyMode, season)
  );

  // 2. Twinkling Stars & Sculpted Sun / Crescent Moon
  if (skyMode !== 'day') {
    const starCount = skyMode === 'night' ? 96 : 42;
    for (let i = 0; i < starCount; i++) {
      const sx = Math.floor(hash2d(i, 101) * W);
      const sy = Math.floor(hash2d(i, 102) * 236);
      const tw = Math.sin(timeMs / 440 + i * 1.9);
      if (tw > -0.2) {
        const col = i % 5 === 0 ? '#fef08a' : i % 7 === 0 ? '#bae6fd' : '#ffffff';
        if (skyMode === 'night' && i % 9 === 0 && tw > 0.3) {
          drawPixelSparkle(ctx, sx, sy, 4, col, '#ffffff', 0.9);
        } else {
          rect(ctx, sx, sy, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1, col);
        }
      }
    }
  }

  if (skyMode === 'night') {
    // Sculpted glowing crescent moon with craters
    drawPixelGlow(ctx, 1094, 68, 56, 56, '#fef08a', 0.18);
    fillPixelEllipse(ctx, 1094, 68, 28, 28, '#fde047');
    fillPixelEllipse(ctx, 1092, 66, 25, 25, '#fef9c3');
    // Crescent cutout
    fillPixelEllipse(ctx, 1108, 60, 23, 23, '#050919');
    // Tiny subtle moon crater on lit side
    fillPixelEllipse(ctx, 1078, 74, 4, 3, '#facc15');
  } else {
    const sunY = skyMode === 'sunset' ? 216 : 72;
    drawPixelGlow(ctx, 1084, sunY, 72, 72, skyMode === 'sunset' ? '#fb923c' : '#fde047', 0.24);
    fillPixelEllipse(ctx, 1084, sunY, 32, 32, '#facc15');
    fillPixelEllipse(ctx, 1084, sunY, 26, 26, '#fde047');
    fillPixelEllipse(ctx, 1082, sunY - 2, 16, 16, '#fefce8');
  }

  // Drifting Painterly Shaded Clouds
  const cAlpha = skyMode === 'night' ? 0.16 : 0.9;
  const cTop = skyMode === 'sunset' ? '#fff7ed' : '#ffffff';
  const cMid = skyMode === 'sunset' ? '#fed7aa' : '#f1f5f9';
  const cSh = skyMode === 'sunset' ? '#c2695b' : '#cbd5e1';
  const c1 = ((timeMs * 0.014 + 130) % (W + 300)) - 150;
  const c2 = ((timeMs * 0.009 + 760) % (W + 300)) - 150;
  const c3 = ((timeMs * 0.011 + 420) % (W + 300)) - 150;
  drawHiResCloud(ctx, c1, 78, 1.35, cAlpha, cTop, cMid, cSh);
  drawHiResCloud(ctx, c2, 134, 1.05, cAlpha * 0.85, cTop, cMid, cSh);
  drawHiResCloud(ctx, c3, 104, 0.8, cAlpha * 0.72, cTop, cMid, cSh);

  // 3. Cached Alpine Peaks, Foothills, Meadow & Flagstone Footpath (keyed by skyMode + season!)
  drawCachedStaticLayer(ctx, `hs-terrain-${skyMode}-${season}`, W, H, (c) =>
    drawHotSpringTerrainStatic(c, skyMode, season)
  );

  // 4. Sculpted 4-Season Trees (Sakura Spring / Emerald Hazakura Summer / Crimson Maple Autumn / Snow-Capped Branches Winter)
  drawHiResSakuraTree(ctx, 96, 430, 134, 1.06, timeMs, 1, skyMode, season);
  drawHiResSakuraTree(ctx, 324, 376, 114, 0.92, timeMs, 2, skyMode, season);
  drawHiResSakuraTree(ctx, 648, 372, 110, 0.9, timeMs, 3, skyMode, season);
  drawHiResSakuraTree(ctx, 1192, 414, 128, 1.02, timeMs, 4, skyMode, season);

  // 5. Steaming Granite Onsen Pool & Seasonal Bamboo Fence (hitbox x: 184..696, y: 372..588)
  // 5a. Vertical Bamboo Privacy Fence (Takegaki) behind the pool (x: 188..692, y: 298..388)
  const bambooPal =
    season === 'summer'
      ? { light: '#15803d', dark: '#14532d', hi: '#4ade80', node: '#052e16', nodeHi: '#86efac', rail: '#166534', railHi: '#22c55e' }
      : season === 'autumn'
      ? { light: '#848422', dark: '#666b1a', hi: '#d9d956', node: '#3a3b0b', nodeHi: '#ca8a04', rail: '#716f1c', railHi: '#a3a635' }
      : season === 'winter'
      ? { light: '#3f6354', dark: '#2d4a3e', hi: '#7fa696', node: '#182b23', nodeHi: '#94b8a8', rail: '#314f42', railHi: '#5e8574' }
      : { light: '#65a30d', dark: '#4d7c0f', hi: '#bef264', node: '#273d0b', nodeHi: '#a3e635', rail: '#4d7c0f', railHi: '#84cc16' };

  rect(ctx, 186, 296, 510, 94, '#1b1a0e');
  for (let bx = 190; bx < 692; bx += 12) {
    const isLight = hash2d(bx, 12) > 0.45;
    const baseB = isLight ? bambooPal.light : bambooPal.dark;
    rect(ctx, bx, 300, 10, 88, baseB);
    // Cylindrical vertical shading
    rect(ctx, bx, 300, 2, 88, shadeHex(baseB, -0.28));
    rect(ctx, bx + 2, 300, 3, 88, shadeHex(baseB, 0.24));
    rect(ctx, bx + 3, 300, 1, 88, bambooPal.hi);
    rect(ctx, bx + 8, 300, 2, 88, shadeHex(baseB, -0.34));
    // Crisp dark horizontal bamboo node rings
    const nOff = bx % 24 === 0 ? 0 : 6;
    for (const ny of [324 + nOff, 354 + nOff]) {
      rect(ctx, bx, ny, 10, 2, bambooPal.node);
      rect(ctx, bx + 1, ny + 2, 8, 1, bambooPal.nodeHi);
    }
  }
  // Horizontal bamboo cross-rails + crisscross dark palm twine lashings
  for (const ry of [300, 336, 368]) {
    bevelRect(ctx, 184, ry, 514, 7, bambooPal.rail, '#1a2e05');
    rect(ctx, 186, ry + 2, 510, 2, bambooPal.railHi);
  }
  for (let kx = 224; kx < 676; kx += 90) {
    for (const ry of [335, 367]) {
      rect(ctx, kx - 1, ry, 10, 9, '#18181b');
      rect(ctx, kx + 1, ry + 2, 6, 1, '#44403c');
      rect(ctx, kx + 1, ry + 5, 6, 1, '#44403c');
      px(ctx, kx + 4, ry + 4, '#292524');
    }
  }
  // Seasonal dressing along bamboo fence top rail
  if (season === 'spring') {
    for (let px0 = 204; px0 < 680; px0 += 46) {
      rect(ctx, px0, 298, 4, 2, '#f9a8d4');
      px(ctx, px0 + 1, 298, '#fff1f2');
    }
  } else if (season === 'autumn') {
    for (let lx = 200; lx < 684; lx += 38) {
      rect(ctx, lx, 297, 5, 3, lx % 76 === 0 ? '#dc2626' : '#f59e0b');
      px(ctx, lx + 2, 297, '#fde047');
    }
  } else if (season === 'winter') {
    drawSnowCap(ctx, 182, 294, 518, 9, skyMode, 71);
    drawIcicleRow(ctx, 196, 304, 490, 26, skyMode, 72);
    // Light snow dusting along middle cross-rail
    rect(ctx, 192, 334, 498, 3, sp.hi);
    rect(ctx, 196, 333, 490, 2, sp.top);
  }

  // 5b. Onsen Pool Thermal Mineral Water (x: 196..684, y: 386..574)
  rect(ctx, 200, 390, 480, 180, waterPal.deep);
  fillPixelEllipse(ctx, 440, 480, 224, 82, waterPal.mid);
  fillPixelEllipse(ctx, 440, 480, 184, 64, waterPal.inner);

  // Soft submerged stone ledge shadow & northern boulder reflection bands
  ctx.save();
  ctx.globalAlpha = 0.28;
  rect(ctx, 202, 392, 476, 16, '#083344');
  rect(ctx, 202, 392, 20, 176, '#083344');
  rect(ctx, 660, 394, 18, 174, '#083344');
  ctx.globalAlpha = 0.16;
  rect(ctx, 212, 408, 456, 8, '#0f4c5c');
  ctx.restore();

  // Soft warm reflected lantern glow shimmering on water surface
  const waterGlowA = skyMode === 'night' ? 0.22 : skyMode === 'sunset' ? 0.16 : 0.08;
  drawPixelGlow(ctx, 276, 434, 44, 16, '#fde047', waterGlowA);
  drawPixelGlow(ctx, 440, 438, 48, 18, '#fef08a', waterGlowA);
  drawPixelGlow(ctx, 604, 434, 44, 16, '#fde047', waterGlowA);

  // Undulating thermal water shimmer ripples
  const waveShift = Math.round(Math.sin(timeMs / 640) * 16);
  for (let i = 0; i < 18; i++) {
    const rx = 232 + ((i * 87 + waveShift + 440) % 384);
    const ry = 414 + (i % 5) * 29;
    const rw = 28 + (i % 3) * 12;
    rect(ctx, rx, ry, rw, 3, waterPal.hi);
    rect(ctx, rx + 6, ry + 3, Math.round(rw * 0.55), 1, waterPal.spec);
  }

  // Seasonal floating items on the thermal mineral water
  if (season === 'spring') {
    for (let i = 0; i < 6; i++) {
      const px0 = 260 + i * 68 + Math.round(Math.sin(timeMs / 900 + i * 1.4) * 6);
      const py0 = 432 + (i % 3) * 42 + Math.round(Math.cos(timeMs / 750 + i) * 2);
      rect(ctx, px0, py0, 4, 2, '#f9a8d4');
      px(ctx, px0 + 1, py0, '#fff1f2');
    }
  } else if (season === 'summer') {
    for (let i = 0; i < 4; i++) {
      const lx0 = 276 + i * 94 + Math.round(Math.sin(timeMs / 950 + i * 1.6) * 6);
      const ly0 = 436 + (i % 2) * 58 + Math.round(Math.cos(timeMs / 820 + i) * 2);
      rect(ctx, lx0, ly0, 6, 2, '#16a34a');
      rect(ctx, lx0 + 1, ly0 - 1, 4, 2, '#4ade80');
    }
  } else if (season === 'autumn') {
    const floatLeafCols = ['#dc2626', '#ea580c', '#f59e0b', '#fde047'];
    for (let i = 0; i < 9; i++) {
      const lx0 = 248 + i * 48 + Math.round(Math.sin(timeMs / 860 + i * 1.3) * 7);
      const ly0 = 426 + (i % 3) * 46 + Math.round(Math.cos(timeMs / 720 + i) * 2);
      rect(ctx, lx0, ly0, 6, 3, floatLeafCols[i % floatLeafCols.length]);
      rect(ctx, lx0 + 1, ly0 - 1, 4, 2, floatLeafCols[(i + 1) % floatLeafCols.length]);
      px(ctx, lx0 + 2, ly0, '#fef08a');
    }
  } else {
    // Winter: iconic golden yuzu citrus fruits (冬至柚子汤) bobbing warmly in the steaming snow onsen!
    for (let i = 0; i < 4; i++) {
      const yx = 266 + i * 102 + Math.round(Math.sin(timeMs / 980 + i * 1.9) * 8);
      const yy = 438 + (i % 2) * 66 + Math.round(Math.cos(timeMs / 620 + i) * 2);
      drawOutlinedEllipse(ctx, yx, yy, 6, 5, '#facc15', '#854d0e');
      fillPixelEllipse(ctx, yx - 1, yy - 1, 4, 3, '#fef08a');
      px(ctx, yx, yy - 4, '#16a34a');
    }
  }

  // Adorable Hi-Res Floating Rubber Ducky & Hinoki Sake Tray
  drawOnsenRubberDuck(ctx, 314, 504, timeMs);
  drawFloatingSakeTray(ctx, 540, 486, timeMs, season);

  // Interactive Soaking State: expanding crisp stepped pixel water rings & rising cozy pixel hearts!
  if (soaking) {
    for (let ring = 0; ring < 2; ring++) {
      const pulse = ((timeMs / 1200 + ring * 0.5) % 1);
      const rx = Math.round(24 + pulse * 58);
      const ry = Math.round(10 + pulse * 24);
      drawSteppedPixelEllipseRing(ctx, 440, 488, rx, ry, waterPal.spec, (1 - pulse) * 0.72);
    }
    // Floating pixel hearts rising above soaking spot
    for (let h = 0; h < 2; h++) {
      const hp = ((timeMs / 1300 + h * 0.5) % 1);
      const hx = 434 + h * 18 + Math.round(Math.sin(hp * 6 + h) * 8);
      const hy = Math.round(438 - hp * 46);
      ctx.save();
      ctx.globalAlpha = Math.sin(hp * Math.PI) * 0.95;
      rect(ctx, hx + 2, hy, 4, 4, '#fda4af');
      rect(ctx, hx + 8, hy, 4, 4, '#fda4af');
      rect(ctx, hx, hy + 2, 14, 4, '#fb7185');
      rect(ctx, hx + 2, hy + 6, 10, 3, '#f43f5e');
      rect(ctx, hx + 4, hy + 9, 6, 2, '#f43f5e');
      rect(ctx, hx + 6, hy + 11, 2, 2, '#e11d48');
      px(ctx, hx + 3, hy + 1, '#fff1f2');
      ctx.restore();
    }
  }

  // 5c. Sculpted Multi-Tier Volcanic & Granite Onsen Boulder Ring (cached per skyMode+season for crisp 60fps)
  const rimOffX = 164;
  const rimOffY = 316;
  ctx.save();
  ctx.translate(rimOffX, rimOffY);
  drawCachedStaticLayer(ctx, `hs-onsen-rim-v2-${skyMode}-${season}`, 560, 290, (c) => {
    c.save();
    c.translate(-rimOffX, -rimOffY);

    // Subtle organic gravel & dark stone-bed mortar tucked directly behind the boulder ring
    const backingCobbles: ReadonlyArray<readonly [number, number, number, number, string]> = [
      [178, 396, 26, 22, '#44403c'],
      [218, 368, 30, 20, '#44403c'],
      [284, 368, 28, 20, '#57534e'],
      [342, 366, 28, 20, '#44403c'],
      [408, 368, 26, 20, '#57534e'],
      [468, 366, 28, 20, '#44403c'],
      [530, 368, 28, 20, '#57534e'],
      [590, 368, 28, 20, '#44403c'],
      [644, 372, 26, 22, '#57534e'],
      [666, 438, 22, 24, '#44403c'],
      [664, 492, 22, 24, '#57534e'],
      [176, 442, 22, 24, '#44403c'],
      [178, 490, 22, 24, '#57534e'],
    ];
    for (let i = 0; i < backingCobbles.length; i++) {
      const [cx0, cy0, cw0, ch0, col0] = backingCobbles[i];
      drawGraniteBoulder(c, cx0, cy0, cw0, ch0, col0, false, false, 300 + i, season, skyMode);
    }

    // Main staggered rotenburo boulders: varied guardian rocks, flat slabs, craggy shoulders & color variety
    const boulders: ReadonlyArray<readonly [number, number, number, number, string, boolean, boolean]> = [
      // Top rim (irregular height/depth rhythm with hero corner boulders)
      [176, 364, 68, 44, '#57534e', true, true],
      [234, 368, 56, 36, '#8a817c', false, true],
      [282, 362, 68, 42, '#6b6560', true, true],
      [342, 370, 58, 34, '#78716c', false, true],
      [392, 362, 74, 42, '#64686d', true, true],
      [458, 368, 60, 36, '#8a817c', false, true],
      [510, 364, 72, 40, '#57534e', true, true],
      [574, 370, 58, 36, '#78716c', false, true],
      [622, 364, 68, 44, '#6b6560', true, true],
      // Left bank (staggered craggy volcanic wall)
      [178, 402, 46, 44, '#6b6560', true, true],
      [182, 438, 42, 48, '#78716c', false, true],
      [176, 478, 48, 46, '#57534e', true, true],
      [180, 516, 46, 44, '#8a817c', false, true],
      [188, 548, 54, 38, '#64686d', true, false],
      // Right bank (interlocking boulders meeting the cypress bathhouse deck)
      [652, 400, 46, 44, '#78716c', false, true],
      [656, 436, 44, 46, '#57534e', true, true],
      [650, 474, 48, 48, '#8a817c', false, true],
      [654, 514, 44, 42, '#6b6560', true, true],
      [642, 546, 52, 38, '#78716c', false, false],
      // Bottom foreground rim (sculpted flat stepping slabs + shoulder boulders)
      [230, 550, 62, 38, '#78716c', false, false],
      [284, 554, 70, 34, '#6b6560', true, false],
      [346, 548, 64, 38, '#8a817c', false, false],
      [402, 556, 74, 32, '#64686d', false, false],
      [468, 550, 66, 38, '#57534e', true, false],
      [526, 554, 68, 34, '#78716c', false, false],
      [586, 548, 64, 38, '#8a817c', true, false],
    ];
    for (let i = 0; i < boulders.length; i++) {
      const [bx, by, bw, bh, col, moss, wet] = boulders[i];
      drawGraniteBoulder(c, bx, by, bw, bh, col, moss, wet, i + 10, season, skyMode);
    }

    // Half-submerged resting corner ledges & nestled accent river pebbles filling stone seams
    const accentPebbles: ReadonlyArray<readonly [number, number, number, number, string, boolean, boolean]> = [
      // Half-submerged inner corner stones jutting gently into the turquoise water
      [214, 400, 30, 20, '#57534e', true, true],
      [618, 404, 32, 22, '#64686d', false, true],
      [226, 536, 28, 18, '#6b6560', false, true],
      // Nestled seam pebbles along outer foreground & top crevices
      [222, 568, 22, 15, '#57534e', false, false],
      [338, 570, 24, 15, '#6b6560', true, false],
      [460, 572, 22, 14, '#8a817c', false, false],
      [578, 570, 24, 15, '#57534e', false, false],
      [172, 542, 22, 16, '#78716c', false, false],
      [682, 540, 20, 16, '#64686d', false, false],
      [332, 382, 24, 16, '#8a817c', false, true],
      [502, 380, 26, 16, '#6b6560', true, true],
    ];
    for (let i = 0; i < accentPebbles.length; i++) {
      const [px0, py0, pw0, ph0, pcol, pmoss, pwet] = accentPebbles[i];
      drawGraniteBoulder(c, px0, py0, pw0, ph0, pcol, pmoss, pwet, 140 + i, season, skyMode);
    }

    // Tiny organic garden grass blades / snow tufts tucked at the outer dry foot of bottom boulders
    if (season !== 'winter') {
      const tuftCol = season === 'autumn' ? '#a16207' : season === 'summer' ? '#15803d' : '#4d7c0f';
      const tuftHi = season === 'autumn' ? '#eab308' : season === 'summer' ? '#4ade80' : '#84cc16';
      for (const [tx, ty] of [
        [204, 584],
        [274, 586],
        [366, 586],
        [452, 588],
        [548, 586],
        [634, 584],
      ] as const) {
        rect(c, tx, ty - 4, 2, 5, tuftCol);
        rect(c, tx + 3, ty - 6, 2, 7, tuftHi);
        rect(c, tx + 6, ty - 3, 2, 4, tuftCol);
      }
    }

    c.restore();
  });
  ctx.restore();

  // 5d. Single Handcrafted Animated Bamboo Shishi-Odoshi Water Spout & Sparkling Cascade
  // (Unified single renderer — zero duplicate bamboo tubes!)
  drawGraniteBoulder(ctx, 198, 326, 52, 48, '#57534e', true, false, 99, season, skyMode);
  // Small wet granite knocking anvil stone beneath the bamboo lever's tail
  drawGraniteBoulder(ctx, 212, 370, 26, 18, '#6b6560', false, true, 102, season, skyMode);

  // Back weathered dark-cedar support post (contrasts crisply against the green bamboo fence)
  bevelRect(ctx, 245, 344, 10, 48, '#5c3d1e', '#1c1208');
  rect(ctx, 248, 346, 3, 44, '#8c5e31');
  rect(ctx, 245, 366, 10, 2, '#291a0c');

  // Smooth 4.0s physics cycle: fills slowly -> tilts forward to pour sparkling cascade -> rocks back & taps anvil stone
  const shishiT = timeMs * 0.001;
  const cyc = (shishiT % 4.0) / 4.0;
  let tipAngle = -0.15;
  let pouring = 0;
  if (cyc < 0.62) {
    tipAngle = -0.15 + (cyc / 0.62) * 0.13;
  } else if (cyc < 0.76) {
    const p = (cyc - 0.62) / 0.14;
    tipAngle = -0.02 + Math.sin(p * Math.PI * 0.5) * 0.4;
    pouring = Math.sin(p * Math.PI);
  } else if (cyc < 0.88) {
    const p = (cyc - 0.76) / 0.12;
    tipAngle = 0.38 * (1 - p) - 0.15 * p;
    pouring = (1 - p) * 0.52;
  }

  const pivotX = 256;
  const pivotY = 360;
  // Exact world coordinates of the carved open spout tip on the rotating bamboo tube
  const tipX = Math.round(pivotX + Math.cos(tipAngle) * 33);
  const tipY = Math.round(pivotY + Math.sin(tipAngle) * 33);

  // Rotating seasoned golden-olive hollow bamboo rocker tube (ONLY ONE bamboo spout — pops cleanly off fence!)
  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(tipAngle);
  // Crisp 2px dark silhouette outline + 3D cylindrical seasoned-bamboo shading
  rect(ctx, -34, -8, 70, 16, '#141a08');
  rect(ctx, -32, -6, 66, 12, '#8fa632');
  rect(ctx, -31, -6, 64, 4, '#c7d95b'); // sunlit golden-bamboo top ridge
  rect(ctx, -30, -5, 60, 1, '#ecfccb'); // crisp specular gleam
  rect(ctx, -31, 2, 64, 4, '#4e5f19'); // shaded cylindrical underside
  // Authentic dark bamboo node rings with pale catch-edge
  rect(ctx, -13, -6, 3, 12, '#28330b');
  rect(ctx, -10, -5, 1, 10, '#d9f99d');
  rect(ctx, 11, -6, 3, 12, '#28330b');
  rect(ctx, 14, -5, 1, 10, '#d9f99d');
  // Slanted beveled carved mouth at the pouring tip
  rect(ctx, 29, -6, 6, 12, '#0c241b');
  rect(ctx, 30, -4, 4, 9, '#115e59');
  rect(ctx, 31, 0, 4, 5, pouring > 0.08 ? '#f0fdfa' : '#5eead4');
  // Weighted closed dark tail plug on left end
  rect(ctx, -32, -6, 4, 12, '#2e2412');
  ctx.restore();

  // Front weathered dark-cedar cradle post + dark hemp-twine pivot axle binding
  bevelRect(ctx, 253, 353, 10, 42, '#6b4723', '#1c1208');
  rect(ctx, 256, 355, 3, 38, '#a1703d');
  rect(ctx, 253, 374, 10, 2, '#291a0c');
  // Dark hemp twine hub & pale wooden pivot dowel
  rect(ctx, 250, 355, 14, 10, '#1c1917');
  rect(ctx, 252, 357, 10, 2, '#78716c');
  rect(ctx, 252, 361, 10, 2, '#57534e');
  rect(ctx, 255, 358, 4, 4, '#e7e5e4');

  // Mineral waterfall stream flowing seamlessly from the exact spout mouth into the pool (y ~ 419)
  const basinY = 419;
  const streamH = Math.max(8, basinY - tipY);
  const streamOff = Math.floor(timeMs / 70) % 10;
  // Gentle continuous trickle while filling, bursting into a lush frothy cascade when tilting forward!
  const streamW = pouring > 0.05 ? Math.round(6 + pouring * 6) : 4;
  const streamX = tipX - Math.floor(streamW * 0.5) + 2;
  ctx.save();
  ctx.globalAlpha = pouring > 0.05 ? 0.92 : 0.65;
  rect(ctx, streamX, tipY + 1, streamW, streamH, '#2dd4bf');
  rect(ctx, streamX + 1, tipY + 2, Math.max(2, streamW - 2), Math.max(4, streamH - 2), '#99f6e4');
  for (let sy = tipY + 3 + streamOff; sy < basinY - 2; sy += 11) {
    rect(ctx, streamX + 1, sy, Math.max(2, streamW - 3), 5, '#ffffff');
  }
  ctx.restore();

  // Dynamic splash foam rings & airborne pixel droplets right at water impact point
  const impactX = streamX + Math.floor(streamW * 0.5);
  const spPhase = Math.floor(timeMs / 95) % 4;
  const splashScale = pouring > 0.05 ? 1 + pouring * 0.8 : 0.72;
  fillPixelEllipse(
    ctx,
    impactX,
    basinY + 1,
    Math.round((10 + spPhase * 2) * splashScale),
    Math.round((3.5 + spPhase * 0.5) * splashScale),
    '#99f6e4'
  );
  fillPixelEllipse(
    ctx,
    impactX,
    basinY,
    Math.round((6 + spPhase) * splashScale),
    Math.max(2, Math.round(2.5 * splashScale)),
    '#ffffff'
  );
  if (pouring > 0.05) {
    // 10 energetic pixel splash droplets arcing upward & outward during surge pour
    for (let d = 0; d < 10; d++) {
      const dp = (shishiT * 2.6 + d * 0.1) % 1;
      const arc = Math.sin(dp * Math.PI);
      const dir = d % 2 === 0 ? 1 : -1;
      const spread = 6 + (d % 5) * 6;
      const dx = Math.round(impactX + dir * spread * dp);
      const dy = Math.round(basinY - arc * (15 + (d % 3) * 9));
      ctx.save();
      ctx.globalAlpha = arc * pouring * 0.94;
      rect(ctx, dx, dy, d % 3 === 0 ? 3 : 2, 2, d % 2 === 0 ? '#ffffff' : '#99f6e4');
      ctx.restore();
    }
  } else {
    // Subtle mist droplets during gentle trickle
    for (let s = 0; s < 4; s++) {
      const p = (shishiT * 0.9 + s * 0.25) % 1;
      const arc = Math.sin(p * Math.PI);
      const dx = Math.round(impactX + (s - 1.5) * (4 + p * 6));
      const dy = Math.round(basinY - arc * (9 + (s % 2) * 4));
      ctx.save();
      ctx.globalAlpha = arc * 0.7;
      rect(ctx, dx, dy, 2, 2, '#ccfbf1');
      ctx.restore();
    }
  }

  // 5e. Onsen steam curls are rendered by sceneHiResDetails.ts (sinuous S-curve pixel steam) to avoid duplicate oval puffs.

  // 5f. Hinoki Cypress Wood Bathhouse Deck (hitbox x: 688..800, y: 410..588)
  {
    const dx = 694;
    const dy = 414;
    const dw = 100;
    const dh = 154;

    // Deck drop shadow & foundation posts
    rect(ctx, dx + 4, dy + dh - 2, dw - 4, 22, '#23140e');
    bevelRect(ctx, dx, dy, dw, dh, '#c48d53', '#3b1d0c');

    // Individual honey-cypress planks with woodgrain & tiny brass nail heads
    for (let py = dy + 16; py < dy + dh - 6; py += 16) {
      rect(ctx, dx + 2, py, dw - 4, 2, '#7c4d2b');
      rect(ctx, dx + 2, py + 2, dw - 4, 2, '#e3b47f');
      // Subtle woodgrain streaks
      rect(ctx, dx + 14 + ((py * 7) % 28), py + 7, 26, 1, '#a66e3d');
      rect(ctx, dx + 48 + ((py * 5) % 24), py + 11, 20, 1, '#a66e3d');
      // Brass nail heads near left & right joists
      rect(ctx, dx + 8, py + 6, 2, 2, '#451a03');
      rect(ctx, dx + dw - 10, py + 6, 2, 2, '#451a03');
    }

    // Handcrafted Hinoki front steps leading down to footpath (y: 564..590)
    // Ground cast shadow onto footpath
    ctx.save();
    ctx.globalAlpha = 0.28;
    rect(ctx, dx + 2, 588, dw - 4, 5, '#1c120b');
    ctx.restore();
    // Side cheek stringers flanking both sides of the bathhouse steps
    bevelRect(ctx, dx + 4, 564, 7, 25, '#593318', '#23140e');
    rect(ctx, dx + 6, 566, 2, 21, '#854e27');
    bevelRect(ctx, dx + dw - 11, 564, 7, 25, '#593318', '#23140e');
    rect(ctx, dx + dw - 9, 566, 2, 21, '#854e27');
    // Step 1 (upper): bright sunlit honey-cedar tread + dark recessed riser
    bevelRect(ctx, dx + 10, 565, dw - 20, 6, '#d49a5c', '#2b1608');
    rect(ctx, dx + 12, 566, dw - 24, 2, '#f0c896');
    rect(ctx, dx + 11, 571, dw - 22, 6, '#4a2815');
    rect(ctx, dx + 11, 571, dw - 22, 2, '#2b1608'); // tread overhang shadow
    // Step 2 (lower): sunlit cedar tread + grounded dark riser + brass nail heads
    bevelRect(ctx, dx + 8, 576, dw - 16, 6, '#c48a4f', '#2b1608');
    rect(ctx, dx + 10, 577, dw - 20, 2, '#e8bc86');
    rect(ctx, dx + 10, 582, dw - 20, 6, '#3d2010');
    rect(ctx, dx + 10, 582, dw - 20, 2, '#23140e');
    // Plank seam joints & tiny nail heads
    for (const sx of [dx + 34, dx + 64]) {
      rect(ctx, sx, 566, 1, 4, '#7c4d2b');
      rect(ctx, sx - 2, 577, 1, 4, '#7c4d2b');
    }
    rect(ctx, dx + 14, 568, 2, 1, '#451a03');
    rect(ctx, dx + dw - 16, 568, 2, 1, '#451a03');
    rect(ctx, dx + 13, 579, 2, 1, '#451a03');
    rect(ctx, dx + dw - 15, 579, 2, 1, '#451a03');

    // Folded White Bath Towel Stack (plump terry cloth + pink sakura stripe)
    bevelRect(ctx, dx + 18, dy + 22, 36, 20, '#e2e8f0', '#475569');
    bevelRect(ctx, dx + 20, dy + 16, 32, 16, '#f8fafc', '#64748b');
    rect(ctx, dx + 22, dy + 18, 28, 3, '#ffffff');
    rect(ctx, dx + 22, dy + 24, 28, 4, '#fbcfe8');
    rect(ctx, dx + 22, dy + 25, 28, 1, '#f472b6');

    // Miniature Cypress Wood Bath Bucket (Oke) with Copper Hoops & Bamboo Ladle!
    const ox = dx + 46;
    const oy = dy + 84;
    rect(ctx, ox + 2, oy + 26, 32, 5, '#4a2815'); // cast shadow on planks
    bevelRect(ctx, ox, oy + 4, 34, 24, '#d9a066', '#451a03');
    // Vertical cedar staves
    for (let sx = ox + 6; sx < ox + 30; sx += 6) {
      rect(ctx, sx, oy + 6, 1, 20, '#9a6338');
    }
    // Shimmering water inside open bucket rim
    fillPixelEllipse(ctx, ox + 17, oy + 5, 14, 5, '#451a03');
    fillPixelEllipse(ctx, ox + 17, oy + 5, 12, 4, '#2dd4bf');
    rect(ctx, ox + 11, oy + 4, 8, 2, '#ccfbf1');
    // Two gleaming copper hoops
    rect(ctx, ox, oy + 12, 34, 3, '#b45309');
    rect(ctx, ox + 2, oy + 12, 12, 1, '#fde047');
    rect(ctx, ox, oy + 21, 34, 3, '#b45309');
    rect(ctx, ox + 2, oy + 21, 12, 1, '#fde047');
    // Bamboo ladle (hishaku) resting diagonally across rim
    for (let k = 0; k < 24; k++) {
      rect(ctx, ox - 8 + k, oy + 2 - Math.floor(k * 0.25), 2, 3, '#65a30d');
      px(ctx, ox - 8 + k, oy + 2 - Math.floor(k * 0.25), '#bef264');
    }
    bevelRect(ctx, ox + 14, oy - 6, 11, 9, '#a3e635', '#365314');

    // Pair of Traditional Wooden Geta Sandals neatly lined up
    for (const gx of [dx + 12, dx + 27]) {
      bevelRect(ctx, gx, dy + 114, 12, 22, '#c68a52', '#3b1d0c');
      rect(ctx, gx + 2, dy + 116, 8, 18, '#e3b47f');
      // Crimson fabric hanao V-strap
      rect(ctx, gx + 5, dy + 118, 2, 4, '#dc2626');
      rect(ctx, gx + 3, dy + 121, 2, 5, '#dc2626');
      rect(ctx, gx + 7, dy + 121, 2, 5, '#dc2626');
      px(ctx, gx + 5, dy + 119, '#fef2f2');
    }
  }

  // 5g. Overhead Timber Beam & Swaying Chochin Paper Lanterns above Onsen
  bevelRect(ctx, 186, 250, 12, 138, '#5c341d', '#23140e');
  rect(ctx, 189, 254, 3, 130, '#8c5328');
  bevelRect(ctx, 682, 250, 12, 138, '#5c341d', '#23140e');
  rect(ctx, 685, 254, 3, 130, '#8c5328');
  // Small gabled cedar rain caps on posts
  bevelRect(ctx, 180, 244, 24, 8, '#3b2110', '#180e08');
  bevelRect(ctx, 676, 244, 24, 8, '#3b2110', '#180e08');
  // Overhead timber cross-beam
  bevelRect(ctx, 184, 256, 512, 8, '#4a2815', '#1c100a');

  // Winter snow caps & icicles on overhead timber beam, post rain caps & lantern roofs!
  if (season === 'winter') {
    drawSnowCap(ctx, 178, 240, 28, 7, skyMode, 81);
    drawSnowCap(ctx, 674, 240, 28, 7, skyMode, 82);
    drawSnowCap(ctx, 184, 250, 512, 8, skyMode, 83);
    drawIcicleRow(ctx, 198, 264, 484, 30, skyMode, 84);
  } else if (season === 'autumn') {
    for (let lx = 212; lx < 672; lx += 56) {
      rect(ctx, lx, 253, 5, 3, lx % 112 === 0 ? '#dc2626' : '#f59e0b');
    }
  } else if (season === 'spring') {
    for (let lx = 220; lx < 670; lx += 64) {
      rect(ctx, lx, 254, 4, 2, '#f9a8d4');
    }
  }

  const lanternGlow = skyMode === 'night' ? 0.36 : skyMode === 'sunset' ? 0.28 : 0.16;
  const winterLanternSnow = season === 'winter';
  drawChochinLantern(ctx, 276, 266, '#ef4444', '#fde047', timeMs, 0.2, lanternGlow, 1.05, winterLanternSnow);
  drawChochinLantern(ctx, 440, 270, '#f97316', '#fef08a', timeMs, 1.4, lanternGlow, 1.12, winterLanternSnow);
  drawChochinLantern(ctx, 604, 266, '#ef4444', '#fde047', timeMs, 2.7, lanternGlow, 1.05, winterLanternSnow);

  // 6. Mountain Starlight Observatory Deck & Brass Telescope (hitbox x: 836..1040, y: 284..456)
  {
    // Support stilts, stone footing plinths & diagonal timber X-bracing with iron bolt plates
    const drawTimberDiagBeam = (x0: number, y0: number, x1: number, y1: number, thick: number) => {
      const steps = Math.max(8, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const bx = Math.round(x0 + (x1 - x0) * u);
        const by = Math.round(y0 + (y1 - y0) * u);
        rect(ctx, bx - 1, by - 1, thick + 2, thick + 2, '#1c1008');
      }
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const bx = Math.round(x0 + (x1 - x0) * u);
        const by = Math.round(y0 + (y1 - y0) * u);
        rect(ctx, bx, by, thick, thick, '#5c341d');
        rect(ctx, bx, by, thick, 1, '#8c5328');
      }
    };

    // Soft under-deck cast shadow on hillside terrace
    ctx.save();
    ctx.globalAlpha = 0.28;
    rect(ctx, 844, 448, 194, 10, '#18100c');
    ctx.restore();

    // Diagonal timber X-bracing between left-mid and mid-right stilts
    drawTimberDiagBeam(864, 402, 931, 446, 5);
    drawTimberDiagBeam(931, 402, 864, 446, 5);
    drawTimberDiagBeam(944, 402, 1013, 446, 5);
    drawTimberDiagBeam(1013, 402, 944, 446, 5);

    // Mid horizontal tie beam
    bevelRect(ctx, 862, 422, 156, 7, '#4a2815', '#1c1008');
    rect(ctx, 864, 423, 152, 2, '#7c4d2b');

    // Iron gusset bolt plates at X-brace center intersections
    for (const cx0 of [895, 976]) {
      rect(ctx, cx0, 421, 9, 9, '#18181b');
      rect(ctx, cx0 + 1, 422, 7, 7, '#3f3f46');
      px(ctx, cx0 + 2, 423, '#a1a1aa');
      px(ctx, cx0 + 6, 423, '#a1a1aa');
      px(ctx, cx0 + 2, 427, '#a1a1aa');
      px(ctx, cx0 + 6, 427, '#a1a1aa');
    }

    // 3 Heavy Timber Support Stilts anchored on chiseled stone footing plinths
    for (const sx of [852, 932, 1014]) {
      // Stone footing plinth at ground base
      bevelRect(ctx, sx - 5, 446, 24, 12, '#878079', '#292524');
      rect(ctx, sx - 3, 448, 20, 3, '#b8b1a9');
      rect(ctx, sx - 3, 455, 20, 2, '#57534e');
      // Timber stilt post
      bevelRect(ctx, sx, 396, 14, 52, '#593318', '#23140e');
      rect(ctx, sx + 3, 398, 3, 48, '#7c4d2b');
      // Iron anchor strap & rivets at stilt base & top joist
      rect(ctx, sx + 1, 441, 12, 5, '#27272a');
      px(ctx, sx + 3, 443, '#a1a1aa');
      px(ctx, sx + 10, 443, '#a1a1aa');
      rect(ctx, sx + 1, 400, 12, 4, '#27272a');
      px(ctx, sx + 3, 401, '#a1a1aa');
      px(ctx, sx + 10, 401, '#a1a1aa');
    }

    // Handcrafted Timber Observatory Staircase descending cleanly on left of deck (x: 780..842, y: 344..458)
    // Ground cast shadow + flat chiseled stone landing slab at foot of stairs
    ctx.save();
    ctx.globalAlpha = 0.28;
    rect(ctx, 774, 452, 74, 8, '#18100c');
    ctx.restore();
    bevelRect(ctx, 778, 448, 58, 10, '#9a938b', '#292524');
    rect(ctx, 781, 449, 52, 3, '#c7c1b9');
    rect(ctx, 796, 451, 1, 5, '#6c655f'); // subtle flagstone seam
    rect(ctx, 818, 452, 1, 4, '#6c655f');
    if (season === 'winter') {
      rect(ctx, 780, 447, 22, 3, sp.hi);
      rect(ctx, 782, 446, 16, 2, sp.top);
    }

    // Rear recessed inner stringer beam supporting stairs
    drawTimberDiagBeam(836, 384, 786, 434, 6);

    // 5 Handcrafted descending cedar steps (distinct sunlit plank treads + dark recessed risers!)
    const stairSteps = 5;
    for (let st = 0; st < stairSteps; st++) {
      const stepX = 826 - st * 10;
      const stepY = 390 + st * 11;
      const stepW = 28;
      // Dark recessed vertical riser beneath tread
      rect(ctx, stepX + 2, stepY + 5, stepW - 3, 7, '#3b1d0c');
      rect(ctx, stepX + 2, stepY + 5, stepW - 3, 2, '#1f0e06'); // crisp tread nosing shadow
      // Sunlit protruding cedar plank tread with nose overhang
      bevelRect(ctx, stepX, stepY, stepW, 6, '#bd814a', '#23140e');
      rect(ctx, stepX + 2, stepY + 1, stepW - 4, 2, '#e3b47f');
      // Plank seam & brass nails
      px(ctx, stepX + 4, stepY + 3, '#451a03');
      px(ctx, stepX + stepW - 5, stepY + 3, '#451a03');
      if (season === 'winter') {
        rect(ctx, stepX + 2, stepY - 1, Math.round(stepW * 0.55), 3, sp.hi);
        rect(ctx, stepX + 3, stepY - 1, Math.round(stepW * 0.36), 1, sp.top);
      }
    }

    // Outer angled timber stringer beam framing the steps cleanly
    drawTimberDiagBeam(840, 396, 788, 448, 7);

    // Sloped stair balusters rising from outer stringer up to the sloped handrail
    for (let bi = 0; bi < 4; bi++) {
      const bx = 828 - bi * 11;
      const topBy = 356 + bi * 12;
      const botBy = 408 + bi * 10;
      bevelRect(ctx, bx, topBy, 5, Math.max(12, botBy - topBy), '#6e4324', '#23140e');
      rect(ctx, bx + 1, topBy + 2, 1, Math.max(8, botBy - topBy - 4), '#a66d3c');
    }

    // Sloped timber handrail connecting seamlessly to the left deck balustrade top rail (x=838, y=344 -> bottom newel x=786, y=406)
    drawTimberDiagBeam(838, 344, 786, 406, 6);
    if (season === 'winter') {
      for (let s = 0; s <= 12; s++) {
        const u = s / 12;
        const sx = Math.round(838 + (786 - 838) * u);
        const sy = Math.round(344 + (406 - 344) * u) - 2;
        rect(ctx, sx, sy, 5, 2, sp.top);
      }
    }

    // Capped bottom staircase newel post anchored firmly on the stone landing slab
    bevelRect(ctx, 782, 404, 11, 48, '#6e4324', '#23140e');
    rect(ctx, 785, 407, 3, 42, '#9a6338');
    bevelRect(ctx, 779, 399, 17, 6, '#8c5328', '#23140e');
    rect(ctx, 781, 400, 13, 2, '#d9a773');
    if (season === 'winter') {
      rect(ctx, 780, 397, 15, 3, sp.top);
    }

    // Main beveled timber balcony platform (x: 840..1040, y: 378..404)
    bevelRect(ctx, 840, 378, 200, 26, '#b07642', '#2b1608');
    rect(ctx, 842, 380, 196, 4, '#d9a773');
    for (let dx = 854; dx < 1034; dx += 18) {
      rect(ctx, dx, 382, 2, 18, '#6e4324');
    }

    // Timber balustrade railing: top rail, lower rail, turned pickets & capped corner/mid newel posts!
    bevelRect(ctx, 838, 344, 204, 8, '#8c5328', '#23140e');
    rect(ctx, 840, 346, 200, 2, '#c68a52');
    // Lower horizontal balustrade rail tying pickets together
    bevelRect(ctx, 840, 369, 198, 6, '#784624', '#23140e');
    rect(ctx, 842, 370, 194, 2, '#a66d3c');
    for (let rx = 852; rx <= 1024; rx += 18) {
      if (Math.abs(rx - 936) < 8) continue;
      bevelRect(ctx, rx, 352, 6, 20, '#6e4324', '#23140e');
      rect(ctx, rx + 2, 354, 1, 16, '#9a6338');
    }
    // Capped corner & center newel posts with pyramidal cedar finial caps
    for (const nx of [836, 934, 1031]) {
      bevelRect(ctx, nx, 342, 11, 38, '#6e4324', '#23140e');
      rect(ctx, nx + 3, 344, 3, 34, '#9a6338');
      bevelRect(ctx, nx - 2, 337, 15, 6, '#8c5328', '#23140e');
      rect(ctx, nx, 338, 11, 2, '#d9a773');
      if (season === 'winter') {
        rect(ctx, nx - 1, 335, 13, 3, sp.top);
      }
    }

    // Star-Chart Chalkboard Easel (x: 860..904, y: 316..382)
    // A-frame wooden easel legs
    rect(ctx, 868, 362, 5, 18, '#593318');
    rect(ctx, 891, 362, 5, 18, '#593318');
    bevelRect(ctx, 860, 318, 44, 46, '#7c4d2b', '#23140e');
    rect(ctx, 865, 323, 34, 34, '#0f172a');
    rect(ctx, 866, 324, 32, 32, '#172554');
    // Crisp tiny chalk constellation lines & glowing star dots!
    const stars: ReadonlyArray<readonly [number, number, string]> = [
      [871, 331, '#fde047'],
      [879, 329, '#ffffff'],
      [886, 336, '#38bdf8'],
      [893, 333, '#fde047'],
      [884, 346, '#f9a8d4'],
      [873, 348, '#bae6fd'],
    ];
    // Thin chalk connecting lines
    for (let s = 0; s < stars.length - 1; s++) {
      const [x0, y0] = stars[s];
      const [x1, y1] = stars[s + 1];
      for (let k = 0; k <= 8; k++) {
        px(ctx, x0 + ((x1 - x0) * k) / 8, y0 + ((y1 - y0) * k) / 8, '#475569');
      }
    }
    for (const [sx, sy, col] of stars) {
      rect(ctx, sx - 1, sy - 1, 2, 2, col);
      px(ctx, sx, sy, '#ffffff');
    }
    // Chalk ledge + piece of white chalk
    rect(ctx, 864, 358, 36, 3, '#593318');
    rect(ctx, 886, 356, 6, 2, '#f8fafc');

    // Masterwork Angled Brass Refractor Telescope (x: 916..1026, y: 286..382)
    // Sturdy 3-legged walnut tripod with brass ferrules & spreader tray
    for (let k = 0; k < 38; k++) {
      rect(ctx, 956 - Math.floor(k * 0.45), 342 + k, 5, 2, '#4a2815');
      px(ctx, 957 - Math.floor(k * 0.45), 342 + k, '#7c4d2b');
      rect(ctx, 966 + Math.floor(k * 0.45), 342 + k, 5, 2, '#4a2815');
      px(ctx, 967 + Math.floor(k * 0.45), 342 + k, '#7c4d2b');
    }
    rect(ctx, 960, 342, 6, 36, '#3b1d0c');
    rect(ctx, 948, 362, 30, 4, '#b45309'); // brass tripod spreader
    // Brass feet ferrules
    rect(ctx, 938, 376, 6, 4, '#f59e0b');
    rect(ctx, 982, 376, 6, 4, '#f59e0b');

    // Equatorial brass mount head & slow-motion knob
    bevelRect(ctx, 952, 330, 22, 16, '#b45309', '#23140e');
    rect(ctx, 956, 333, 14, 4, '#fbbf24');
    rect(ctx, 945, 336, 8, 4, '#475569');

    // Smoothly stepped diagonal brass optical tube aiming up-right at the stars!
    const steps = 36;
    for (let i = 0; i < steps; i++) {
      const u = i / (steps - 1);
      const tx = Math.round(926 + u * 86);
      const ty = Math.round(339 - u * 46);
      const radius = Math.round(5 + u * 5.5);
      // Dark outline + cylindrical metallic brass shading
      rect(ctx, tx - 1, ty - radius - 1, 5, radius * 2 + 2, '#23140e');
      rect(ctx, tx, ty - radius, 3, radius * 2, '#d97706');
      rect(ctx, tx, ty - radius, 3, Math.max(2, Math.round(radius * 0.55)), '#fde047'); // gleaming top sheen
      rect(ctx, tx, ty - radius + 1, 3, 2, '#fef9c3'); // razor specular line
      rect(ctx, tx, ty + Math.round(radius * 0.35), 3, Math.max(2, Math.round(radius * 0.65)), '#92400e');
      // Decorative dark bronze brass reinforcement rings
      if (i === 9 || i === 21 || i === 30) {
        rect(ctx, tx - 1, ty - radius - 1, 4, radius * 2 + 2, '#78350f');
        rect(ctx, tx, ty - radius, 2, 4, '#fef08a');
      }
    }

    // Parallel miniature brass finder scope mounted on top brackets
    rect(ctx, 956, 312, 3, 8, '#78350f');
    rect(ctx, 976, 302, 3, 8, '#78350f');
    for (let f = 0; f < 16; f++) {
      const fx = 948 + f * 2;
      const fy = Math.round(313 - f * 1.05);
      rect(ctx, fx, fy, 3, 5, '#23140e');
      rect(ctx, fx, fy + 1, 3, 3, '#f59e0b');
      px(ctx, fx, fy + 1, '#fef08a');
    }

    // Eyepiece assembly on lower-left end
    bevelRect(ctx, 914, 338, 14, 9, '#334155', '#0f172a');
    rect(ctx, 910, 340, 6, 5, '#1e293b');
    rect(ctx, 911, 341, 3, 2, '#94a3b8');

    // Gleaming cyan-blue glass objective lens on upper-right end!
    bevelRect(ctx, 1009, 284, 14, 22, '#b45309', '#23140e');
    rect(ctx, 1015, 286, 7, 18, '#0284c7');
    rect(ctx, 1017, 287, 4, 14, '#38bdf8');
    rect(ctx, 1018, 288, 2, 6, '#e0f2fe');
    px(ctx, 1019, 289, '#ffffff');

    // Live twinkling star glint off the brass objective lens
    const glint = Math.sin(timeMs / 420);
    if (glint > 0.35) {
      drawPixelSparkle(ctx, 1024, 284, 5, '#fde047', '#ffffff', (glint - 0.35) * 1.5);
    }

    // Seasonal Observatory Deck Dressing: Summer Hydrangeas vs Winter Snow Caps + Crystal Icicles!
    if (season === 'summer') {
      drawSummerHydrangeaBush(ctx, 818, 450, 1.12, skyMode, 11);
      drawSummerHydrangeaBush(ctx, 1068, 444, 1.02, skyMode, 23);
    } else if (season === 'winter') {
      // Crisp snow piled on observatory handrail, balcony ledge, easel roof & stairs + tiny crystal icicles!
      drawSnowCap(ctx, 836, 339, 208, 7, skyMode, 91);
      drawSnowCap(ctx, 858, 313, 48, 6, skyMode, 92);
      drawSnowCap(ctx, 840, 375, 200, 5, skyMode, 93);
      rect(ctx, 814, 396, 26, 3, sp.top);
      rect(ctx, 806, 410, 30, 3, sp.hi);
      rect(ctx, 798, 424, 34, 3, sp.hi);
      rect(ctx, 792, 438, 38, 3, sp.top);
      drawIcicleRow(ctx, 844, 404, 192, 18, skyMode, 94);
      drawIcicleRow(ctx, 846, 352, 188, 24, skyMode, 95);
    }
  }

  // 7. Stone-Ringed Crackling Campfire & Marshmallow Corner (hitbox x: 1000..1188, y: 472..596)
  {
    const fireFlicker = Math.sin(timeMs / 125) * 0.045;
    // Warm elliptical firelight glow pool cast over ground & stones
    drawPixelGlow(
      ctx,
      1092,
      544,
      94,
      50,
      '#fb923c',
      (skyMode === 'night' ? 0.36 : skyMode === 'sunset' ? 0.24 : 0.16) + fireFlicker
    );

    // Weathered Rustic Log Bench behind/left (x: 1004..1094, y: 478..512)
    bevelRect(ctx, 1012, 498, 12, 14, '#4a2815', '#23140e');
    bevelRect(ctx, 1072, 498, 12, 14, '#4a2815', '#23140e');
    bevelRect(ctx, 1004, 478, 90, 22, '#7c4d2b', '#23140e');
    // Detailed bark ridges & sunlit top edge
    rect(ctx, 1006, 480, 86, 4, '#b8824b');
    rect(ctx, 1008, 486, 42, 2, '#593318');
    rect(ctx, 1040, 491, 38, 2, '#593318');
    rect(ctx, 1014, 494, 28, 2, '#4a2815');
    // Cut log end showing pale concentric wood rings
    fillPixelEllipse(ctx, 1091, 489, 5, 9, '#23140e');
    fillPixelEllipse(ctx, 1091, 489, 4, 8, '#e3b47f');
    fillPixelEllipse(ctx, 1091, 489, 2, 4, '#b8824b');
    // Seasonal accent on left end of rustic log bench
    if (season === 'winter') {
      drawSnowCap(ctx, 1004, 474, 88, 6, skyMode, 96);
    } else if (season === 'autumn') {
      rect(ctx, 1008, 476, 10, 4, '#dc2626');
      rect(ctx, 1012, 476, 6, 2, '#f59e0b');
      rect(ctx, 1046, 476, 7, 3, '#ea580c');
    } else {
      rect(ctx, 1008, 477, 12, 4, season === 'summer' ? '#15803d' : '#65a30d');
      rect(ctx, 1010, 477, 6, 2, season === 'summer' ? '#4ade80' : '#a3e635');
    }

    // Carved Tree-Stump Seat on the right (x: 1152..1186, y: 518..552)
    bevelRect(ctx, 1152, 524, 34, 26, '#7c4d2b', '#23140e');
    rect(ctx, 1158, 530, 3, 18, '#593318');
    rect(ctx, 1172, 532, 3, 16, '#593318');
    fillPixelEllipse(ctx, 1169, 524, 17, 7, '#23140e');
    fillPixelEllipse(ctx, 1169, 524, 15, 6, '#e3b47f');
    fillPixelEllipse(ctx, 1169, 524, 10, 4, '#c68a52');
    fillPixelEllipse(ctx, 1169, 524, 5, 2, '#9a6338');
    if (season === 'winter') {
      fillPixelEllipse(ctx, 1171, 522, 13, 4, sp.hi);
      fillPixelEllipse(ctx, 1170, 521, 9, 3, sp.top);
    }

    // Warm melted-snow hearth earth circle right around the crackling campfire in winter
    if (season === 'winter') {
      fillPixelEllipse(ctx, 1092, 544, 54, 26, '#574c45');
      fillPixelEllipse(ctx, 1092, 544, 46, 22, '#6b5b50');
    }

    // Dark ash pit beneath logs
    fillPixelEllipse(ctx, 1092, 544, 34, 16, '#1c1917');
    fillPixelEllipse(ctx, 1092, 544, 24, 11, '#292524');

    // Back half of stone fire ring
    const backStones: ReadonlyArray<readonly [number, number, number, number]> = [
      [1050, 526, 24, 18],
      [1070, 518, 28, 18],
      [1094, 519, 28, 18],
      [1116, 528, 24, 18],
    ];
    for (let i = 0; i < backStones.length; i++) {
      const [rx, ry, rw, rh] = backStones[i];
      drawGraniteBoulder(ctx, rx, ry, rw, rh, '#78716c', false, false, 200 + i);
    }

    // Crisscrossed charred split logs with glowing ember cracks
    for (let k = 0; k < 22; k++) {
      rect(ctx, 1068 + k * 2, 532 + Math.floor(k * 0.45), 6, 8, '#29150c');
      rect(ctx, 1114 - k * 2, 532 + Math.floor(k * 0.45), 6, 8, '#3b1d0c');
    }
    // Pulsing glowing crimson-orange ember bed
    const coalPulse = Math.sin(timeMs / 160) > 0;
    fillPixelEllipse(ctx, 1092, 545, 22, 8, '#991b1b');
    fillPixelEllipse(ctx, 1092, 544, 16, 6, '#ea580c');
    rect(ctx, 1082, 542, 8, 3, coalPulse ? '#fde047' : '#fb923c');
    rect(ctx, 1095, 544, 7, 3, coalPulse ? '#fb923c' : '#fde047');

    // Layered Animated Flickering Pixel Flames
    const f1 = Math.round(Math.sin(timeMs / 105) * 4);
    const f2 = Math.round(Math.cos(timeMs / 88) * 3.5);
    const f3 = Math.round(Math.sin(timeMs / 72 + 1.1) * 3);
    // Outer deep crimson-orange flame body
    fillPixelEllipse(ctx, 1092, 532, 20, 17, '#dc2626');
    rect(ctx, 1076, 514 + f1, 32, 22 - f1, '#ea580c');
    rect(ctx, 1080, 502 + f2, 24, 20 - f2, '#f97316');
    rect(ctx, 1085 + Math.round(f3 * 0.5), 492 + f1, 14, 16, '#fb923c');
    rect(ctx, 1089 + f3, 484 + f2, 6, 10, '#fb923c');
    // Mid bright golden-yellow flame
    fillPixelEllipse(ctx, 1092, 534, 14, 13, '#f59e0b');
    rect(ctx, 1082, 514 + f2, 20, 20 - f2, '#facc15');
    rect(ctx, 1086, 504 + f1, 12, 16, '#fde047');
    rect(ctx, 1090 - Math.round(f3 * 0.5), 498 + f2, 5, 9, '#fef08a');
    // Hot white-cream inner flame core
    fillPixelEllipse(ctx, 1092, 536, 8, 9, '#fef9c3');
    rect(ctx, 1088, 524 + f1, 8, 12, '#ffffff');

    // Front half of stone fire ring (warmly lit on top by flames!)
    const frontStones: ReadonlyArray<readonly [number, number, number, number]> = [
      [1048, 542, 24, 18],
      [1066, 550, 28, 18],
      [1092, 550, 28, 18],
      [1114, 544, 24, 18],
    ];
    for (let i = 0; i < frontStones.length; i++) {
      const [rx, ry, rw, rh] = frontStones[i];
      drawGraniteBoulder(ctx, rx, ry, rw, rh, '#78716c', false, false, 210 + i);
      // Warm flickering firelight rim along inner top edge of front stones
      rect(ctx, rx + 5, ry + 2, rw - 10, 2, '#fdba74');
    }

    // Rising Glowing Pixel Sparks & Faint Smoke Wisps
    for (let e = 0; e < 9; e++) {
      const prog = ((timeMs / 1450 + e / 9) % 1);
      const ex = 1092 + Math.round(Math.sin(prog * 7.5 + e * 2.1) * 18);
      const ey = 500 - Math.round(prog * 78);
      if (prog < 0.88) {
        const col = e % 3 === 0 ? '#fef08a' : e % 2 === 0 ? '#fb923c' : '#ef4444';
        rect(ctx, ex, ey, prog < 0.45 ? 3 : 2, prog < 0.45 ? 3 : 2, col);
      }
    }

    // Interactive Roasting Marshmallow Skewer (`roasting` vs `golden`)
    if (marshmallowState !== 'idle') {
      const mBob = Math.round(Math.sin(timeMs / 240) * 2.5);
      // Diagonal peeled-wood skewer extending from right stump over the flames
      for (let k = 0; k < 46; k++) {
        const kx = 1102 + k;
        const ky = 502 + mBob + Math.floor(k * 0.44);
        rect(ctx, kx, ky, 2, 3, '#451a03');
        px(ctx, kx, ky, '#b45309');
        px(ctx, kx, ky + 1, '#d97706');
      }
      // Plump cylindrical shaded marshmallow puff at tip
      const mx = 1086;
      const my = 492 + mBob;
      if (marshmallowState === 'roasting') {
        drawOutlinedEllipse(ctx, mx + 9, my + 8, 10, 8, '#cbd5e1', '#475569');
        fillPixelEllipse(ctx, mx + 8, my + 7, 9, 7, '#f1f5f9');
        fillPixelEllipse(ctx, mx + 7, my + 5, 6, 4, '#ffffff');
        // Warm orange underside reflection from campfire!
        rect(ctx, mx + 3, my + 13, 12, 2, '#fed7aa');
      } else {
        // 'golden' perfectly toasted caramelized marshmallow + twinkling star sparkles!
        drawPixelGlow(ctx, mx + 9, my + 8, 22, 18, '#fde047', 0.28);
        drawOutlinedEllipse(ctx, mx + 9, my + 8, 10, 8, '#92400e', '#451a03');
        fillPixelEllipse(ctx, mx + 8, my + 7, 9, 7, '#d97706');
        fillPixelEllipse(ctx, mx + 8, my + 6, 7, 5, '#f59e0b');
        fillPixelEllipse(ctx, mx + 7, my + 5, 5, 3, '#fde68a');
        rect(ctx, mx + 5, my + 4, 4, 2, '#fef9c3');
        // Twinkling 4-point pixel sparkles
        const sp1 = 0.5 + 0.5 * Math.sin(timeMs / 190);
        const sp2 = 0.5 + 0.5 * Math.cos(timeMs / 210);
        drawPixelSparkle(ctx, mx - 4, my - 2, 4, '#fde047', '#ffffff', 0.5 + sp1 * 0.5);
        drawPixelSparkle(ctx, mx + 23, my + 2, 3, '#fef08a', '#ffffff', 0.5 + sp2 * 0.5);
        drawPixelSparkle(ctx, mx + 10, my - 7, 4, '#f59e0b', '#ffffff', 0.45 + sp1 * 0.55);
      }
    }
  }

  // 8. 4-Season Drifting Valley Particles (Sakura Petals / Summer Fireflies & Leaves / Autumn Maple Leaves / Winter Snowflakes)
  if (season === 'spring') {
    for (let p = 0; p < 34; p++) {
      const speedX = 28 + (p % 5) * 9;
      const speedY = 20 + (p % 4) * 7;
      const px0 = (hash2d(p, 201) * W + (timeMs / 1000) * speedX) % W;
      const py0 = (hash2d(p, 202) * H + (timeMs / 1000) * speedY) % H;
      const flutter = Math.round(Math.sin(timeMs / 350 + p * 1.3) * 6);
      const col = p % 3 === 0 ? '#fbcfe8' : p % 5 === 0 ? '#fff1f2' : '#f472b6';
      const x = Math.round(px0 + flutter);
      const y = Math.round(py0);
      if (p % 2 === 0) {
        rect(ctx, x, y, 5, 3, col);
        rect(ctx, x + 1, y - 1, 3, 2, '#fff1f2');
      } else {
        rect(ctx, x, y, 3, 2, col);
      }
    }
  } else if (season === 'summer') {
    // ZERO pink petals in summer! Warm glowing emerald-gold fireflies + tiny sunlit emerald hazakura leaves
    for (let p = 0; p < 12; p++) {
      const speedX = 22 + (p % 4) * 8;
      const speedY = 14 + (p % 3) * 6;
      const lx0 = (hash2d(p, 221) * W + (timeMs / 1000) * speedX) % W;
      const ly0 = (hash2d(p, 222) * H + (timeMs / 1000) * speedY) % H;
      const flutter = Math.round(Math.sin(timeMs / 390 + p * 1.4) * 6);
      const x = Math.round(lx0 + flutter);
      const y = Math.round(ly0);
      rect(ctx, x, y, 4, 2, p % 2 === 0 ? '#22c55e' : '#4ade80');
      px(ctx, x + 1, y, '#bbf7d0');
    }
    const ffCount = skyMode === 'day' ? 10 : 24;
    for (let f = 0; f < ffCount; f++) {
      const bx = 48 + hash2d(f, 225) * (W - 96);
      const by = 290 + hash2d(f, 226) * 330;
      const fx = Math.round(bx + Math.sin(timeMs / 900 + f * 1.7) * 26);
      const fy = Math.round(by + Math.cos(timeMs / 1050 + f * 2.1) * 16);
      const pulse = 0.35 + 0.65 * Math.sin(timeMs / 340 + f * 1.9);
      if (skyMode !== 'day') {
        drawPixelGlow(ctx, fx, fy, 10, 10, f % 2 === 0 ? '#a3e635' : '#fde047', 0.3 * pulse);
      }
      rect(ctx, fx - 1, fy - 1, 3, 3, f % 2 === 0 ? '#bef264' : '#fef08a');
      px(ctx, fx, fy, '#ffffff');
    }
  } else if (season === 'autumn') {
    // Rich tumbling crimson, scarlet, burnt-orange & golden maple leaves!
    const mapleCols = ['#dc2626', '#ea580c', '#f59e0b', '#fde047', '#b91c1c'];
    for (let p = 0; p < 34; p++) {
      const speedX = 30 + (p % 5) * 10;
      const speedY = 22 + (p % 4) * 8;
      const px0 = (hash2d(p, 231) * W + (timeMs / 1000) * speedX) % W;
      const py0 = (hash2d(p, 232) * H + (timeMs / 1000) * speedY) % H;
      const flutter = Math.round(Math.sin(timeMs / 320 + p * 1.4) * 9);
      const col = mapleCols[p % mapleCols.length];
      const x = Math.round(px0 + flutter);
      const y = Math.round(py0);
      rect(ctx, x, y, 6, 3, col);
      rect(ctx, x + 2, y - 1, 2, 5, col);
      px(ctx, x + 2, y, '#fef08a');
    }
  } else {
    // Winter: crisp multi-size falling pixel snowflakes across the snowy onsen valley!
    for (let p = 0; p < 48; p++) {
      const speedX = 14 + (p % 5) * 5;
      const speedY = 24 + (p % 4) * 9;
      const sx0 = (hash2d(p, 241) * W - (timeMs / 1000) * speedX + W * 4) % W;
      const sy0 = (hash2d(p, 242) * H + (timeMs / 1000) * speedY) % H;
      const drift = Math.round(Math.sin(timeMs / 460 + p * 1.2) * 7);
      const x = Math.round(sx0 + drift);
      const y = Math.round(sy0);
      if (p % 5 === 0) {
        // Crisp 3x3 cross snowflake
        rect(ctx, x - 1, y, 3, 1, '#e0f2fe');
        rect(ctx, x, y - 1, 1, 3, '#e0f2fe');
        px(ctx, x, y, '#ffffff');
      } else if (p % 2 === 0) {
        rect(ctx, x, y, 2, 2, '#ffffff');
      } else {
        rect(ctx, x, y, 1, 1, '#cfe2f2');
      }
    }
  }

  // 8b. Golden-Hour Rim Accents, Stepped Evening Warm Lantern/Campfire Pools & Subtle Valley Ambient Motes
  drawHotSpringGoldenHourAndEveningLighting(ctx, skyMode, season, timeMs);
  drawHotSpringAmbientMotes(ctx, skyMode, season, timeMs);

  // 9. Subtle Sky Ambient Wash (Interactive edge signposts are rendered cleanly by PixelOutdoorWorld)
  if (waterPal.ambA > 0) {
    ctx.save();
    ctx.globalAlpha = waterPal.ambA;
    rect(ctx, 0, 0, W, H, waterPal.amb);
    ctx.restore();
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Scene 2: 福瑞夜市一条街 (drawNightMarketScene — Native 1280×720)
// ---------------------------------------------------------------------------

function drawHiResFoxChef(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  timeMs: number
): void {
  const wavePhase = Math.sin(timeMs / 250);
  const pawLift = Math.round(wavePhase * 5);
  const earTwitch = Math.sin(timeMs / 1800) > 0.9 ? -1 : 0;

  // Pointed shaded orange fox ears with dark tips & fluffy cream tufts
  // Left ear
  for (let i = 0; i < 12; i++) {
    const w = Math.max(2, 11 - i);
    rect(ctx, cx - 18 + Math.floor(i * 0.3), cy - 23 - i + earTwitch, w, 1, i > 8 ? '#23140e' : '#ea580c');
    if (i > 1 && i < 8) {
      rect(ctx, cx - 15 + Math.floor(i * 0.3), cy - 23 - i + earTwitch, Math.max(2, w - 5), 1, '#fff7ed');
    }
  }
  // Right ear
  for (let i = 0; i < 12; i++) {
    const w = Math.max(2, 11 - i);
    rect(ctx, cx + 18 - w - Math.floor(i * 0.3), cy - 23 - i, w, 1, i > 8 ? '#23140e' : '#ea580c');
    if (i > 1 && i < 8) {
      rect(ctx, cx + 15 - Math.max(2, w - 5) - Math.floor(i * 0.3), cy - 23 - i, Math.max(2, w - 5), 1, '#fff7ed');
    }
  }

  // Sculpted Fox Head silhouette
  drawOutlinedEllipse(ctx, cx, cy - 12, 16, 13, '#ea580c', '#23140e');
  fillPixelEllipse(ctx, cx, cy - 13, 14, 11, '#f97316');
  fillPixelEllipse(ctx, cx - 2, cy - 17, 10, 5, '#fb923c');

  // Twisted White Chef Hachimaki Headband with crimson sun emblem & trailing knot
  rect(ctx, cx - 15, cy - 22, 30, 6, '#e2e8f0');
  rect(ctx, cx - 14, cy - 22, 28, 4, '#ffffff');
  rect(ctx, cx - 15, cy - 17, 30, 1, '#94a3b8');
  fillPixelEllipse(ctx, cx, cy - 19, 3, 2, '#ef4444'); // red dot emblem
  // Cute fluttering hachimaki tail on left side
  rect(ctx, cx - 20, cy - 20, 6, 3, '#ffffff');
  rect(ctx, cx - 23, cy - 18, 5, 3, '#e2e8f0');

  // Fluffy cream cheeks & pointed snout
  fillPixelEllipse(ctx, cx - 9, cy - 6, 7, 5, '#fff7ed');
  fillPixelEllipse(ctx, cx + 9, cy - 6, 7, 5, '#fff7ed');
  fillPixelEllipse(ctx, cx, cy - 5, 8, 5, '#fffbeb');

  // Bright expressive eyes with crisp white catchlights
  rect(ctx, cx - 10, cy - 14, 4, 5, '#181425');
  rect(ctx, cx - 9, cy - 14, 2, 2, '#ffffff');
  px(ctx, cx - 7, cy - 10, '#bae6fd');

  rect(ctx, cx + 6, cy - 14, 4, 5, '#181425');
  rect(ctx, cx + 7, cy - 14, 2, 2, '#ffffff');
  px(ctx, cx + 9, cy - 10, '#bae6fd');

  // Cute dark nose, happy smile & rosy cheek blushes
  rect(ctx, cx - 2, cy - 8, 4, 3, '#23140e');
  px(ctx, cx - 1, cy - 8, '#64748b');
  px(ctx, cx - 3, cy - 4, '#7c2d12');
  rect(ctx, cx - 2, cy - 3, 4, 1, '#7c2d12');
  px(ctx, cx + 2, cy - 4, '#7c2d12');
  rect(ctx, cx - 13, cy - 8, 4, 2, '#fda4af');
  rect(ctx, cx + 9, cy - 8, 4, 2, '#fda4af');

  // Indigo Happi Chef Coat + Cream Apron + Tiny Crimson Bowtie
  bevelRect(ctx, cx - 15, cy + 1, 30, 24, '#1e3a8a', '#0f172a');
  // White collar V-trim
  rect(ctx, cx - 7, cy + 1, 14, 4, '#f8fafc');
  // Tiny crimson bowtie
  rect(ctx, cx - 5, cy + 3, 4, 4, '#dc2626');
  rect(ctx, cx + 1, cy + 3, 4, 4, '#dc2626');
  rect(ctx, cx - 1, cy + 4, 2, 2, '#facc15');
  // Cream apron & front pocket
  bevelRect(ctx, cx - 9, cy + 8, 18, 17, '#fef3c7', '#78350f');
  rect(ctx, cx - 5, cy + 14, 10, 6, '#fde68a');
  rect(ctx, cx - 5, cy + 14, 10, 1, '#b45309');

  // Left paw resting on counter
  drawOutlinedEllipse(ctx, cx - 14, cy + 14, 5, 5, '#f97316', '#23140e');
  rect(ctx, cx - 16, cy + 15, 4, 3, '#fff7ed');

  // Animated Waving Right Paw!
  const py = cy - 1 + pawLift;
  drawOutlinedEllipse(ctx, cx + 17, py, 6, 7, '#f97316', '#23140e');
  fillPixelEllipse(ctx, cx + 17, py - 2, 4, 4, '#fff7ed');
  px(ctx, cx + 16, py - 1, '#fda4af'); // tiny pink paw pad!
}

function drawHiResRamenBowl(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  // Sculpted dark-outlined ceramic ramen bowl (crimson lacquer + gold fret stripe)
  rect(ctx, x + 7, y + 20, 16, 4, '#23140e'); // foot ring
  rect(ctx, x + 9, y + 20, 12, 3, '#991b1b');
  drawOutlinedEllipse(ctx, x + 15, y + 14, 15, 8, '#b91c1c', '#23140e');
  fillPixelEllipse(ctx, x + 14, y + 12, 13, 6, '#dc2626');
  // Golden decorative fret pattern around bowl belly
  for (let gx = x + 4; gx < x + 26; gx += 4) {
    rect(ctx, gx, y + 15, 2, 2, '#facc15');
  }
  rect(ctx, x + 3, y + 13, 24, 1, '#facc15');

  // Rich golden-cream tonkotsu broth surface
  fillPixelEllipse(ctx, x + 15, y + 10, 12, 4, '#f59e0b');
  fillPixelEllipse(ctx, x + 15, y + 9, 10, 3, '#fde68a');

  // Dark emerald toasted nori seaweed sheet tucked at upper-left rim
  rect(ctx, x + 4, y + 1, 7, 9, '#052e16');
  rect(ctx, x + 5, y + 2, 5, 7, '#14532d');
  px(ctx, x + 6, y + 3, '#22c55e');

  // Sliced chashu pork + pink-and-white swirl narutomaki fishcake
  fillPixelEllipse(ctx, x + 12, y + 8, 4, 3, '#b45309');
  fillPixelEllipse(ctx, x + 12, y + 8, 3, 2, '#fed7aa');
  // Narutomaki
  drawOutlinedEllipse(ctx, x + 18, y + 8, 4, 3, '#ffffff', '#94a3b8');
  rect(ctx, x + 17, y + 7, 3, 2, '#f472b6');
  px(ctx, x + 18, y + 8, '#ffffff');

  // Half soft-boiled ajitsuke egg (white rim + glowing amber yolk!)
  fillPixelEllipse(ctx, x + 23, y + 9, 4, 3, '#f8fafc');
  fillPixelEllipse(ctx, x + 23, y + 9, 2, 2, '#f97316');
  px(ctx, x + 22, y + 8, '#fde047');

  // Fresh chopped green scallions sprinkled on broth
  rect(ctx, x + 13, y + 10, 2, 2, '#22c55e');
  rect(ctx, x + 16, y + 11, 2, 1, '#4ade80');
  rect(ctx, x + 10, y + 9, 2, 1, '#16a34a');

  // Resting wooden chopsticks across right edge of bowl
  for (let k = 0; k < 14; k++) {
    px(ctx, x + 18 + k, y + 11 - Math.floor(k * 0.2), '#78350f');
    px(ctx, x + 18 + k, y + 13 - Math.floor(k * 0.2), '#a16207');
  }
  // Ramen steam curls are rendered by sceneHiResDetails.ts (MARKET_FOOD_STEAM_ORIGINS) for crisp S-curve wisps without duplication.
}

function drawHiResBobaCup(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  teaTopCol: string,
  teaBotCol: string,
  strawCol: string
): void {
  // Wide diagonal boba straw sticking out of dome lid
  for (let k = 0; k < 11; k++) {
    rect(ctx, x + 10 + Math.floor(k * 0.25), y - 8 + k, 4, 2, '#18181b');
    rect(ctx, x + 11 + Math.floor(k * 0.25), y - 8 + k, 2, 2, strawCol);
  }
  // Clear domed lid
  drawOutlinedEllipse(ctx, x + 10, y + 3, 9, 5, '#e0f2fe', '#334155');
  fillPixelEllipse(ctx, x + 9, y + 2, 7, 3, '#f8fafc');

  // Tapered clear cup body
  rect(ctx, x + 1, y + 4, 18, 18, '#23140e');
  rect(ctx, x + 2, y + 5, 16, 16, teaTopCol);
  // Rich lower tea swirl layer
  rect(ctx, x + 2, y + 11, 16, 10, teaBotCol);
  // Creamy cheese-foam cap
  rect(ctx, x + 2, y + 5, 16, 4, '#fffbeb');
  // Dark chewy tapioca boba pearls at bottom
  for (const [px0, py0] of [
    [4, 17],
    [8, 18],
    [12, 17],
    [15, 18],
    [6, 15],
    [11, 15],
  ]) {
    rect(ctx, x + px0, y + py0, 3, 3, '#1c1917');
    px(ctx, x + px0, y + py0, '#57534e');
  }
  // Crisp vertical glass reflection shine
  rect(ctx, x + 4, y + 6, 2, 11, '#ffffff');
  // Rim lip
  rect(ctx, x, y + 3, 20, 2, '#cbd5e1');
}

function drawNightMarketSkyStatic(
  ctx: CanvasRenderingContext2D,
  skyMode: SceneSkyMode,
  season: TownSeason = 'spring'
): void {
  const pal =
    season === 'winter'
      ? {
          day: ['#2c518f', '#5a82bd', '#9cbce0', '#d6e8f7'],
          sunset: ['#1a133d', '#4f2963', '#9e5378', '#de9f9c'],
          night: ['#040717', '#0b1438', '#172357', '#263973'],
        }[skyMode]
      : season === 'autumn'
      ? {
          day: ['#2d5094', '#6378b5', '#b594b3', '#f2ba8c'],
          sunset: ['#210c36', '#73214a', '#c94c42', '#f2994a'],
          night: ['#070717', '#161133', '#2b1947', '#452459'],
        }[skyMode]
      : season === 'summer'
      ? {
          day: ['#2354a8', '#4c79c9', '#8ea1d4', '#e8b6a2'],
          sunset: ['#181040', '#542166', '#b84268', '#f08754'],
          night: ['#04081a', '#0c153b', '#1b2054', '#2e2b70'],
        }[skyMode]
      : {
          day: ['#315299', '#6174bd', '#a78bc4', '#ebb49b'],
          sunset: ['#1b0f3e', '#5e215e', '#b54363', '#ec8352'],
          night: ['#050817', '#0f1333', '#201b4a', '#352563'],
        }[skyMode];

  rect(ctx, 0, 0, W, 80, pal[0]);
  drawDitherBand(ctx, 80, 56, pal[0], pal[1]);
  rect(ctx, 0, 136, W, 56, pal[1]);
  drawDitherBand(ctx, 192, 56, pal[1], pal[2]);
  rect(ctx, 0, 248, W, 54, pal[2]);
  drawDitherBand(ctx, 302, 58, pal[2], pal[3]);
  rect(ctx, 0, 360, W, 30, pal[3]);
}

function drawNightMarketTerrainStatic(
  ctx: CanvasRenderingContext2D,
  skyMode: SceneSkyMode,
  season: TownSeason = 'spring'
): void {
  const sp = getSnowPalette(skyMode);
  const pal = {
    day: {
      skyFar: '#393d5c',
      skyMid: '#2d2d47',
      roofNear: '#3b324e',
      cobbleBase: season === 'winter' ? '#6d7585' : '#7c6e65',
      cobbleHi: season === 'winter' ? '#95a1b5' : '#a19186',
      cobbleSh: season === 'winter' ? '#495163' : '#544841',
      mortar: season === 'winter' ? '#364152' : '#332b29',
    },
    sunset: {
      skyFar: '#2b1c45',
      skyMid: '#211538',
      roofNear: '#311f42',
      cobbleBase: season === 'winter' ? '#5e5d73' : '#63534c',
      cobbleHi: season === 'winter' ? '#8585a1' : '#857066',
      cobbleSh: season === 'winter' ? '#3e3d52' : '#423632',
      mortar: season === 'winter' ? '#2c2b3d' : '#261d1f',
    },
    night: {
      skyFar: '#141733',
      skyMid: '#101229',
      roofNear: '#1a1836',
      cobbleBase: season === 'winter' ? '#3c455c' : '#453e4d',
      cobbleHi: season === 'winter' ? '#5c6b8a' : '#62586e',
      cobbleSh: season === 'winter' ? '#252c3d' : '#2d2836',
      mortar: season === 'winter' ? '#171f30' : '#181421',
    },
  }[skyMode];

  // 1. Distant Lit City Skyline Towers (far background layer)
  const towers: ReadonlyArray<readonly [number, number, number, number]> = [
    [18, 126, 72, 246],
    [102, 152, 64, 220],
    [284, 114, 78, 258],
    [514, 134, 82, 238],
    [610, 96, 68, 276],
    [786, 122, 86, 250],
    [888, 148, 72, 224],
    [1024, 108, 76, 264],
    [1128, 136, 92, 236],
  ];
  for (let i = 0; i < towers.length; i++) {
    const [tx, ty, tw, th] = towers[i];
    rect(ctx, tx, ty, tw, th, pal.skyFar);
    rect(ctx, tx, ty, 3, th, shadeHex(pal.skyFar, 0.14)); // rim light
    // Rooftop antenna & tiny beacon
    if (i % 2 === 0) {
      rect(ctx, tx + Math.round(tw * 0.5), ty - 22, 2, 22, pal.skyFar);
      rect(ctx, tx + Math.round(tw * 0.5) - 1, ty - 24, 4, 3, '#ef4444');
    }
    // Glowing miniature skyscraper window grids
    for (let wy = ty + 14; wy < 330; wy += 14) {
      for (let wx = tx + 10; wx < tx + tw - 12; wx += 12) {
        const h = hash2d(wx, wy + i);
        if (h > 0.42) {
          const wCol = h > 0.86 ? '#38bdf8' : h > 0.65 ? '#fef08a' : '#f59e0b';
          rect(ctx, wx, wy, 6, 8, wCol);
        }
      }
    }
  }

  // 1b. Scenic 4-Season Backdrop Hillside & Trees behind the market gables & pagoda!
  const hillBaseCol =
    season === 'winter'
      ? skyMode === 'night' ? '#1c2d4a' : '#647d9e'
      : season === 'autumn'
      ? skyMode === 'night' ? '#361a1d' : '#7c341d'
      : season === 'summer'
      ? skyMode === 'night' ? '#0b2b22' : '#165334'
      : skyMode === 'night' ? '#1b2938' : '#2e5945';

  for (let x = 0; x < W; x += 2) {
    const hH = 52 + Math.sin(x * 0.0085 + 0.6) * 24 + Math.cos(x * 0.022) * 10;
    const hY = Math.round(248 - hH);
    rect(ctx, x, hY, 2, hH + 120, hillBaseCol);
    if (season === 'winter') {
      rect(ctx, x, hY, 2, 6, sp.mid);
    }
  }

  // Prominent seasonal hillside tree canopies rising behind/between roofs (clearly visible above stalls!)
  const hillTrees: ReadonlyArray<readonly [number, number, number]> = [
    [64, 198, 1.0],
    [168, 194, 0.92],
    [252, 206, 1.05],
    [348, 198, 0.96],
    [544, 196, 1.0],
    [694, 198, 0.96],
    [796, 204, 1.08],
    [914, 196, 0.94],
    [1048, 192, 1.02],
    [1188, 196, 1.06],
  ];
  for (let i = 0; i < hillTrees.length; i++) {
    const [tx, ty, sc] = hillTrees[i];
    if (season === 'winter') {
      // Jagged stepped snow-laden winter conifer tiers (ZERO flat smooth triangles!)
      const pineH = Math.round(54 * sc);
      const pineDeep = skyMode === 'night' ? '#0b1829' : '#1b3247';
      const pineCol = skyMode === 'night' ? '#142c44' : '#2a4d69';
      const tiers = 4;
      for (let t = 0; t < tiers; t++) {
        const tierFrac = t / tiers;
        const tierTop = Math.round(ty - pineH + tierFrac * (pineH * 0.72));
        const tierH = Math.round((pineH / tiers) * 1.45);
        const maxHalf = Math.max(5, Math.round((7 + t * 5.2) * sc));
        for (let dy = 0; dy < tierH; dy += 2) {
          const u = dy / Math.max(1, tierH - 1);
          const jag = ((dy >> 1) + i + t) % 2 === 0 ? 1 : -1;
          const half = Math.max(2, Math.round(maxHalf * (0.28 + u * 0.76)) + jag);
          rect(ctx, tx - half, tierTop + dy, half * 2 + 1, 2, dy > tierH - 5 ? pineDeep : pineCol);
          if (dy < tierH * 0.48) {
            const snowSpan = Math.max(3, Math.round(half * 1.65));
            rect(ctx, tx - half + 1, tierTop + dy, snowSpan, 2, dy < 4 ? sp.top : sp.hi);
          }
        }
        // Serrated drooping bough teeth along tier hem
        for (let bx = -maxHalf + 2; bx <= maxHalf - 2; bx += 5) {
          const droop = Math.abs(bx) > maxHalf * 0.5 ? 2 : 1;
          rect(ctx, tx + bx, tierTop + tierH - 1, 3, droop + 1, pineDeep);
        }
      }
      // Crisp frosty spire tip
      rect(ctx, tx - 1, ty - pineH - 4, 2, 5, sp.top);
    } else {
      // Crisp serrated distant hillside tree crowns via drawDistantNotchedTreeCrown (ZERO smooth ovals!)
      const cPal =
        season === 'spring'
          ? i % 3 === 1
            ? skyMode === 'night'
              ? ['#143d2c', '#1e5c3e', '#348a59']
              : ['#236634', '#3ca34b', '#86efac']
            : skyMode === 'night'
            ? ['#6b1846', '#a8286b', '#f472b6']
            : ['#be185d', '#f472b6', '#fbcfe8']
          : season === 'summer'
          ? skyMode === 'night'
            ? ['#062b1c', '#0e4d34', '#1d7a52']
            : ['#14532d', '#15803d', '#4ade80']
          : i % 2 === 0
          ? skyMode === 'night'
            ? ['#591212', '#991b1b', '#ea580c']
            : ['#991b1b', '#dc2626', '#f97316']
          : skyMode === 'night'
          ? ['#61260c', '#9a3412', '#d97706']
          : ['#c2410c', '#f59e0b', '#fde047'];

      // Layered multi-cluster notched hillside crown (left shoulder, right shoulder, elevated peak)
      const rMain = Math.round(15 * sc);
      const rSide = Math.round(12 * sc);
      drawDistantNotchedTreeCrown(ctx, tx - Math.round(14 * sc), ty - Math.round(28 * sc), rSide, cPal[0], cPal[1], cPal[2], 310 + i * 11);
      drawDistantNotchedTreeCrown(ctx, tx + Math.round(14 * sc), ty - Math.round(26 * sc), rSide, cPal[0], cPal[1], cPal[2], 315 + i * 11);
      drawDistantNotchedTreeCrown(ctx, tx, ty - Math.round(42 * sc), rMain, cPal[0], cPal[1], cPal[2], 320 + i * 11);
      drawDistantNotchedTreeCrown(ctx, tx - Math.round(7 * sc), ty - Math.round(35 * sc), Math.round(10 * sc), cPal[0], cPal[1], cPal[2], 325 + i * 11);
      drawDistantNotchedTreeCrown(ctx, tx + Math.round(8 * sc), ty - Math.round(34 * sc), Math.round(10 * sc), cPal[0], cPal[1], cPal[2], 330 + i * 11);
    }
  }

  // 2. Iconic Traditional Multi-Tiered Wooden Pagoda Silhouette (x: 392..502, y: 88..360)
  const pagodaHi = shadeHex(pal.skyMid, 0.22);
  const pagodaDeep = shadeHex(pal.skyMid, -0.26);
  rect(ctx, 412, 124, 70, 236, pal.skyMid);
  rect(ctx, 412, 124, 4, 236, pagodaHi); // moonlit left timber pillar rim
  rect(ctx, 478, 124, 4, 236, pagodaDeep); // shadowed right wall edge
  // Ornate tiered sorin spire finial
  rect(ctx, 444, 88, 6, 38, pal.skyMid);
  rect(ctx, 445, 88, 2, 36, pagodaHi);
  rect(ctx, 440, 96, 14, 2, '#f59e0b');
  rect(ctx, 439, 102, 16, 3, '#facc15');
  rect(ctx, 441, 108, 12, 2, '#f59e0b');
  // Top pyramidal pagoda roof cap above tier 1
  rect(ctx, 424, 124, 46, 8, pal.skyMid);
  rect(ctx, 434, 118, 26, 7, pal.skyMid);
  rect(ctx, 436, 118, 22, 2, pagodaHi);

  for (const [ey, ew] of [
    [146, 114],
    [186, 104],
    [226, 96],
  ]) {
    const ex = Math.round(447 - ew / 2);
    // Sloped curved upper roof tier + sweeping upturned eaves tips
    rect(ctx, ex + 10, ey - 6, ew - 20, 7, pal.skyMid);
    rect(ctx, ex + 12, ey - 6, ew - 24, 2, pagodaHi);
    rect(ctx, ex, ey, ew, 12, pal.skyMid);
    rect(ctx, ex, ey + 10, ew, 3, pagodaDeep); // eaves underside shadow
    // Upturned sweeping eave wing tips with crisp gilded ridge highlight
    rect(ctx, ex - 9, ey - 6, 13, 9, pal.skyMid);
    rect(ctx, ex - 11, ey - 9, 6, 5, pal.skyMid);
    rect(ctx, ex - 10, ey - 9, 7, 2, pagodaHi);
    rect(ctx, ex + ew - 4, ey - 6, 13, 9, pal.skyMid);
    rect(ctx, ex + ew + 5, ey - 9, 6, 5, pal.skyMid);
    rect(ctx, ex + ew + 3, ey - 9, 7, 2, pagodaHi);
    // Kawara tile vertical ridge ribs along pagoda eaves
    for (let rx = ex + 8; rx < ex + ew - 6; rx += 10) {
      rect(ctx, rx, ey - 4, 2, 14, pagodaDeep);
      rect(ctx, rx + 2, ey - 3, 1, 12, pagodaHi);
    }
    // Carved wooden brackets under eaves
    rect(ctx, 418, ey + 12, 6, 4, pagodaDeep);
    rect(ctx, 470, ey + 12, 6, 4, pagodaDeep);

    if (season === 'winter') {
      rect(ctx, ex - 7, ey - 5, ew + 14, 4, sp.hi);
      rect(ctx, ex + 2, ey - 7, ew - 4, 3, sp.top);
    }
    // Warm glowing pagoda shoji windows with crisp kumiko lattice mullions
    rect(ctx, 430, ey + 15, 34, 17, pagodaDeep);
    rect(ctx, 432, ey + 16, 30, 15, '#f59e0b');
    rect(ctx, 434, ey + 18, 26, 11, '#fef08a');
    // Vertical & horizontal shoji kumiko mullions
    rect(ctx, 441, ey + 16, 2, 15, pal.skyMid);
    rect(ctx, 451, ey + 16, 2, 15, pal.skyMid);
    rect(ctx, 432, ey + 23, 30, 2, pal.skyMid);
  }

  // 3. Mid-Distance Market Town Gables, Sloped Shingle Roofs & Distant Vertical Neon Signs
  const roofs: ReadonlyArray<readonly [number, number, number, number]> = [
    [0, 204, 198, 174],
    [190, 228, 210, 150],
    [496, 214, 248, 164],
    [740, 232, 236, 146],
    [972, 198, 308, 180],
  ];
  const roofRimHi = shadeHex(pal.skyMid, 0.24);
  const roofDeep = shadeHex(pal.skyMid, -0.28);
  for (let i = 0; i < roofs.length; i++) {
    const [bx, by, bw, bh] = roofs[i];
    rect(ctx, bx, by, bw, bh, pal.roofNear);
    // Subtle eaves cast shadow strip under roof overhang
    rect(ctx, bx, by + 1, bw, 7, roofDeep);
    // Multi-tier sloped tiled roof pitch with kawara shingle ribs
    rect(ctx, bx - 6, by - 9, bw + 12, 11, pal.skyMid);
    rect(ctx, bx - 6, by - 9, bw + 12, 2, roofRimHi);
    rect(ctx, bx + 8, by - 19, bw - 16, 11, pal.skyMid);
    rect(ctx, bx + 10, by - 19, bw - 20, 2, roofRimHi);
    // Peaked upper gable ridge cap & end finials
    rect(ctx, bx + 22, by - 25, bw - 44, 7, pal.skyMid);
    rect(ctx, bx + 24, by - 26, bw - 48, 2, roofRimHi);
    rect(ctx, bx + 18, by - 28, 6, 5, roofRimHi);
    rect(ctx, bx + bw - 24, by - 28, 6, 5, roofRimHi);
    // Individual kawara shingle ridge ribs along sloped eaves
    for (let sx = bx; sx < bx + bw - 4; sx += 12) {
      rect(ctx, sx, by - 8, 2, 10, roofDeep);
      rect(ctx, sx + 2, by - 7, 1, 8, roofRimHi);
      if (sx > bx + 12 && sx < bx + bw - 16) {
        rect(ctx, sx + 4, by - 18, 2, 9, roofDeep);
      }
    }
    // Traditional triangular gable dormer accent on wide town roofs
    if (bw >= 210) {
      const gx0 = bx + Math.round(bw * 0.42);
      rect(ctx, gx0 - 14, by - 14, 28, 14, pal.roofNear);
      rect(ctx, gx0 - 18, by - 17, 36, 4, roofRimHi);
      rect(ctx, gx0 - 12, by - 22, 24, 5, pal.skyMid);
      rect(ctx, gx0 - 5, by - 11, 10, 9, '#f59e0b');
      rect(ctx, gx0 - 3, by - 9, 6, 5, '#fef08a');
    }
    if (season === 'winter') {
      rect(ctx, bx - 4, by - 10, bw + 8, 4, sp.hi);
      rect(ctx, bx + 10, by - 21, bw - 20, 4, sp.top);
      rect(ctx, bx + 22, by - 27, bw - 44, 3, sp.top);
    }
    // Warm upstairs glowing town windows
    for (let wx = bx + 26; wx < bx + bw - 34; wx += 48) {
      if (hash2d(wx, by) > 0.28) {
        bevelRect(ctx, wx, by + 26, 20, 24, '#f59e0b', '#181425');
        rect(ctx, wx + 3, by + 29, 14, 18, '#fef08a');
        rect(ctx, wx + 9, by + 29, 2, 18, '#78350f');
        rect(ctx, wx + 3, by + 37, 14, 2, '#78350f');
      }
    }
    // Distant neon vertical sign accents
    if (i === 0 || i === 2 || i === 4) {
      const nx = bx + bw - 26;
      const nCol = i === 0 ? '#f472b6' : i === 2 ? '#38bdf8' : '#facc15';
      rect(ctx, nx, by + 18, 12, 42, '#0f172a');
      rect(ctx, nx + 2, by + 20, 8, 38, nCol);
      for (let sy = by + 24; sy < by + 54; sy += 8) {
        rect(ctx, nx + 4, sy, 4, 4, '#ffffff');
      }
    }
  }

  // 4. Back Market Alley Wall & Granite Curbstone (y: 368..480)
  rect(ctx, 0, 368, W, 108, '#231c2e');
  for (let wx = 0; wx < W; wx += 32) {
    rect(ctx, wx, 370, 2, 100, '#1a1424');
  }
  // Summer lush potted bamboo planters nestled cleanly in the alley gaps between stalls!
  if (season === 'summer') {
    for (const potX of [444, 792]) {
      // Tall emerald bamboo stalks with node rings & feathery leaf sprays
      for (let k = 0; k < 3; k++) {
        const sx = potX + 4 + k * 9;
        const sh = 74 + (k === 1 ? 18 : 0);
        rect(ctx, sx, 444 - sh, 5, sh, '#15803d');
        rect(ctx, sx + 1, 444 - sh, 2, sh, '#4ade80');
        for (let ny = 444 - sh + 16; ny < 440; ny += 18) {
          rect(ctx, sx, ny, 5, 2, '#052e16');
        }
        // Feathery bamboo leaves
        fillPixelEllipse(ctx, sx - 6, 444 - sh + 10, 8, 3, '#22c55e');
        fillPixelEllipse(ctx, sx + 9, 444 - sh + 6, 9, 3, '#4ade80');
        fillPixelEllipse(ctx, sx - 5, 444 - sh + 26, 7, 3, '#16a34a');
      }
      // Terracotta / lacquered planter pot
      bevelRect(ctx, potX, 440, 32, 28, '#9a3412', '#23140e');
      rect(ctx, potX - 2, 438, 36, 6, '#c2410c');
      rect(ctx, potX + 2, 440, 28, 2, '#fdba74');
    }
  }

  // Crisp beveled granite curbstone separating stalls from promenade (y: 468..480)
  rect(ctx, 0, 466, W, 4, '#18121c');
  rect(ctx, 0, 470, W, 10, '#9e9188');
  rect(ctx, 0, 470, W, 3, season === 'winter' ? sp.top : '#c7bbb0');
  for (let cx = 0; cx < W; cx += 64) {
    rect(ctx, cx, 470, 2, 10, '#574c47');
  }
  if (season === 'winter') {
    for (let cx = 10; cx < W - 40; cx += 78) {
      const sw = 32 + Math.round(hash2d(cx, 181) * 28);
      rect(ctx, cx, 467, sw, 4, sp.hi);
      rect(ctx, cx + 4, 466, Math.max(8, sw - 8), 2, sp.top);
    }
  }

  // 5. Textured Staggered Cobblestone & Brick Night-Market Street (y: 478..720)
  rect(ctx, 0, 480, W, 240, pal.mortar);
  const stoneH = 22;
  const stoneW = 44;
  let row = 0;
  for (let sy = 482; sy < 714; sy += stoneH) {
    const offset = (row % 2) * 22;
    for (let sx = -offset; sx < W; sx += stoneW) {
      const n = hash2d(sx + row * 13, sy);
      const tone =
        n > 0.72
          ? pal.cobbleHi
          : n < 0.28
          ? shadeHex(pal.cobbleBase, -0.14)
          : n > 0.5
          ? shadeHex(pal.cobbleBase, 0.08)
          : pal.cobbleBase;
      // Chamfered individual cobblestone paver
      rect(ctx, sx + 2, sy + 1, stoneW - 4, stoneH - 2, tone);
      rect(ctx, sx + 1, sy + 2, stoneW - 2, stoneH - 4, tone);
      // Sunlit/lantern top edge highlight + cool lower bevel
      rect(ctx, sx + 3, sy + 1, stoneW - 6, 2, shadeHex(tone, 0.2));
      rect(ctx, sx + 2, sy + stoneH - 3, stoneW - 4, 2, pal.cobbleSh);
      // Micro stone speckles
      if (n > 0.35 && n < 0.7) {
        px(ctx, sx + 10 + Math.floor(n * 20), sy + 8, shadeHex(tone, 0.26));
        px(ctx, sx + 18 + Math.floor(n * 14), sy + 14, pal.cobbleSh);
      }
      // Winter snow-frosted patches hugging cobblestone edges & mortar seams!
      if (season === 'winter' && (row <= 1 || row >= 8 || n > 0.8)) {
        rect(ctx, sx + 3, sy + 1, Math.round((stoneW - 8) * (0.45 + n * 0.4)), 4, sp.hi);
        rect(ctx, sx + 5, sy + 1, Math.round((stoneW - 14) * 0.5), 2, sp.top);
      }
    }
    row++;
  }

  // Seasonal scatter on the night-market cobblestones!
  if (season === 'spring') {
    for (let i = 0; i < 64; i++) {
      const px0 = 16 + Math.floor(hash2d(i, 191) * (W - 32));
      const py0 = 486 + Math.floor(hash2d(i, 192) * 218);
      rect(ctx, px0, py0, 4, 2, i % 2 === 0 ? '#f9a8d4' : '#fbcfe8');
      if (i % 3 === 0) px(ctx, px0 + 1, py0, '#fff1f2');
    }
  } else if (season === 'autumn') {
    const aCols = ['#dc2626', '#ea580c', '#f59e0b', '#fde047', '#b91c1c'];
    for (let i = 0; i < 78; i++) {
      const lx0 = 14 + Math.floor(hash2d(i, 193) * (W - 28));
      const ly0 = 486 + Math.floor(hash2d(i, 194) * 218);
      rect(ctx, lx0, ly0, 5, 3, aCols[i % aCols.length]);
      if (i % 2 === 0) px(ctx, lx0 + 2, ly0, '#fef08a');
    }
  } else if (season === 'winter') {
    // Soft snowdrifts piled along the foreground street curb & gutter
    for (let dx = 18; dx < W - 24; dx += 48) {
      const drx = 18 + Math.round(hash2d(dx, 195) * 16);
      fillPixelEllipse(ctx, dx, 708, drx, 7, sp.mid);
      fillPixelEllipse(ctx, dx - 2, 706, Math.max(8, drx - 4), 5, sp.hi);
      fillPixelEllipse(ctx, dx - 3, 704, Math.max(5, drx - 9), 3, sp.top);
    }
  }

  // Bottom foreground edge gutter trim
  rect(ctx, 0, 712, W, 8, season === 'winter' ? '#253247' : '#17131c');
  rect(ctx, 0, 712, W, 2, season === 'winter' ? sp.hi : '#3a3245');
}

export function drawNightMarketScene(
  ctx: CanvasRenderingContext2D,
  opts: NightMarketSceneOptions
): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  const { skyMode, timeMs } = opts;
  const season: TownSeason = opts.season ?? 'spring';

  const glowMult =
    (skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.88 : 0.64) *
    (season === 'winter' ? 1.15 : 1.0);
  const amb = skyMode === 'night' ? '#0f172a' : skyMode === 'sunset' ? '#f97316' : '';
  const ambA = skyMode === 'night' ? 0.1 : skyMode === 'sunset' ? 0.06 : 0;

  // 1. Cached Atmospheric Festival Sky (keyed by skyMode + season!)
  drawCachedStaticLayer(ctx, `nm-sky-${skyMode}-${season}`, W, 390, (c) =>
    drawNightMarketSkyStatic(c, skyMode, season)
  );

  // 2. Twinkling Stars & Crescent Moon
  if (skyMode !== 'day') {
    const sCount = skyMode === 'night' ? 76 : 36;
    for (let i = 0; i < sCount; i++) {
      const sx = Math.floor(hash2d(i, 301) * W);
      const sy = Math.floor(hash2d(i, 302) * 184);
      const tw = Math.sin(timeMs / 460 + i * 1.6);
      if (tw > 0) {
        const col = i % 4 === 0 ? '#fde047' : i % 7 === 0 ? '#bae6fd' : '#ffffff';
        if (skyMode === 'night' && i % 10 === 0 && tw > 0.45) {
          drawPixelSparkle(ctx, sx, sy, 3, col, '#ffffff', 0.9);
        } else {
          rect(ctx, sx, sy, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1, col);
        }
      }
    }
    // Glowing crescent moon peeking over rooftops
    drawPixelGlow(ctx, 1152, 56, 46, 46, '#fef08a', 0.16);
    fillPixelEllipse(ctx, 1152, 56, 22, 22, '#fde047');
    fillPixelEllipse(ctx, 1150, 54, 19, 19, '#fef9c3');
    fillPixelEllipse(ctx, 1164, 49, 18, 18, skyMode === 'night' ? '#050817' : '#1b0f3e');
  }

  // 3. Cached Distant City Skyline, Seasonal Hillside Trees, Pagoda & Cobblestone Promenade (keyed by skyMode + season!)
  drawCachedStaticLayer(ctx, `nm-terrain-${skyMode}-${season}`, W, H, (c) =>
    drawNightMarketTerrainStatic(c, skyMode, season)
  );

  // 4. Warm Lantern, Golden-Hour Cobble Rim & Stepped Evening Streetlamp/Window Pools spilled onto Cobblestone Street
  drawPixelGlow(
    ctx,
    258,
    524,
    168,
    44,
    season === 'autumn' || season === 'winter' ? '#f59e0b' : '#fb923c',
    (season === 'winter' ? 0.3 : 0.24) * glowMult
  );
  drawPixelGlow(
    ctx,
    628,
    524,
    146,
    42,
    season === 'autumn' ? '#fb923c' : season === 'winter' ? '#fde047' : '#f472b6',
    0.2 * glowMult
  );
  drawPixelGlow(ctx, 628, 514, 96, 26, '#fde047', (season === 'winter' ? 0.24 : 0.16) * glowMult);
  drawPixelGlow(ctx, 926, 528, 96, 42, '#22d3ee', 0.24 * glowMult);
  drawPixelGlow(ctx, 1074, 528, 96, 42, '#f472b6', 0.22 * glowMult);
  drawNightMarketGoldenHourAndEveningLighting(ctx, skyMode, season, timeMs, 'ground');

  // 5. Festive Criss-Crossing Overhead Lantern Garlands, Pennants & Fairy-Light Bulbs
  const garlandY = (x: number, sag: number) =>
    Math.round(64 + Math.sin((x / W) * Math.PI) * sag);
  for (let gx = 0; gx < W; gx += 4) {
    rect(ctx, gx, garlandY(gx, 56), 4, 3, '#1f1624');
    rect(ctx, gx, garlandY(gx, 92) + 34, 4, 2, '#2d1f36');
  }
  // Colorful festival triangular pennants + sparkling fairy-light bulbs
  const pennantCols = ['#ef4444', '#facc15', '#38bdf8', '#f472b6', '#22c55e'];
  for (let gx = 32; gx < W - 20; gx += 44) {
    const gy = garlandY(gx, 92) + 36;
    const col = pennantCols[Math.floor(gx / 44) % pennantCols.length];
    const flut = Math.round(Math.sin(timeMs / 500 + gx * 0.04) * 1.5);
    rect(ctx, gx + flut, gy, 14, 5, col);
    rect(ctx, gx + 2 + flut, gy + 5, 10, 5, col);
    rect(ctx, gx + 4 + flut, gy + 10, 6, 4, shadeHex(col, -0.15));
    rect(ctx, gx + 6 + flut, gy + 14, 2, 3, shadeHex(col, -0.25));
    // Twinkling fairy bulb between pennants
    const bx = gx + 22;
    const by = garlandY(bx, 92) + 37;
    const pulse = 0.6 + 0.4 * Math.sin(timeMs / 280 + gx * 0.08);
    drawPixelGlow(ctx, bx, by, 10, 10, '#fef08a', 0.24 * pulse * glowMult);
    rect(ctx, bx - 2, by - 2, 4, 4, '#fffbeb');
  }
  // Swaying seasonal festival chochin lanterns along upper cable (snow-capped in winter!)
  for (let i = 0; i < 11; i++) {
    const lx = 68 + i * 114;
    const ly = garlandY(lx, 56) + 3;
    const body =
      season === 'autumn'
        ? i % 3 === 1 ? '#f59e0b' : i % 3 === 2 ? '#ea580c' : '#dc2626'
        : season === 'winter'
        ? i % 2 === 0 ? '#f59e0b' : '#ef4444'
        : season === 'summer'
        ? i % 3 === 1 ? '#0ea5e9' : i % 3 === 2 ? '#f59e0b' : '#ef4444'
        : i % 3 === 1 ? '#f59e0b' : i % 3 === 2 ? '#ec4899' : '#ef4444';
    const core =
      season === 'autumn'
        ? '#fef08a'
        : season === 'winter'
        ? '#fef9c3'
        : season === 'summer'
        ? i % 3 === 1 ? '#e0f2fe' : '#fef08a'
        : i % 3 === 1 ? '#fef9c3' : i % 3 === 2 ? '#fbcfe8' : '#fde047';
    drawChochinLantern(ctx, lx, ly, body, core, timeMs, i * 0.85, 0.28 * glowMult, 1.0, season === 'winter');
  }

  // =========================================================================
  // STALL 1: 🏮 狐狸拉面与奶茶铺 (hitbox x: 88..428, y: 244..476)
  // =========================================================================
  {
    const sx = 88;
    const sw = 340;
    const hdRamenDrawn = drawModularSpriteBottom(ctx, 'buildings', 'bld_ramen_shop', sx + sw / 2, 480, 356, 272);
    if (!hdRamenDrawn) {
    // Stall interior backdrop (warm amber kitchen lighting)
    bevelRect(ctx, sx + 12, 300, sw - 24, 176, '#593318', '#23140e');
    rect(ctx, sx + 24, 312, sw - 48, 104, '#fde68a');
    rect(ctx, sx + 24, 312, sw - 48, 24, '#f59e0b');
    rect(ctx, sx + 24, 336, sw - 48, 12, '#fbbf24');
    // Warm interior wood paneling lines
    for (let px0 = sx + 44; px0 < sx + sw - 32; px0 += 24) {
      rect(ctx, px0, 314, 2, 100, '#f59e0b');
    }

    // Left wall shelf with 5 detailed colorful boba syrup jars!
    bevelRect(ctx, sx + 32, 350, 96, 7, '#78350f', '#23140e');
    const jarCols = ['#f472b6', '#22c55e', '#a855f7', '#fbbf24', '#38bdf8'];
    for (let j = 0; j < 5; j++) {
      const jx = sx + 38 + j * 18;
      rect(ctx, jx, 332, 13, 18, '#23140e');
      rect(ctx, jx + 1, 333, 11, 16, jarCols[j]);
      rect(ctx, jx + 2, 334, 3, 12, shadeHex(jarCols[j], 0.35)); // glass glint
      rect(ctx, jx + 3, 329, 7, 4, '#d97706'); // cork stopper
    }

    // Right interior wall: 4 wooden Japanese menu plaques (fuda) with pixel calligraphy
    for (let m = 0; m < 4; m++) {
      const mx = sx + 230 + m * 20;
      bevelRect(ctx, mx, 322, 16, 44, '#fef3c7', '#78350f');
      for (let cy0 = 328; cy0 < 358; cy0 += 6) {
        rect(ctx, mx + 5, cy0, 6, 3, '#451a03');
      }
      rect(ctx, mx + 6, 358, 4, 4, '#dc2626'); // tiny red hanko stamp
    }

    // Simmering broth pot peeking on back counter
    bevelRect(ctx, sx + 124, 386, 32, 20, '#64748b', '#1e293b');
    rect(ctx, sx + 128, 388, 8, 14, '#cbd5e1');

    // NB3 Studio-64 Blue Panda Owner 「拉面」 & Red Fox Chef 「阿焰」 warmly serving behind the Ramen Counter!
    // Single-location rule: hide 「拉面」 here whenever he stepped next door to Windwhisper Tavern!
    const livingNow = getLivingWorldSnapshot(skyMode);
    const ramianAtRamenShop = !livingNow.absentInteriorNpcs.has('npc_ramian');
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx + 24, 316, sw - 48, 92);
    ctx.clip();
    const drewNb3Ramian =
      ramianAtRamenShop &&
      drawNb3Sprite(ctx, 'town_ramian_bluepanda', sx + 178, 434, {
        facing: 'right',
        moving: false,
        timeMs,
        scale: 1.72,
        drawShadow: false,
        entityKey: 'night_market_ramian_stall',
      });
    const drewNb3Ayan = drawNb3Sprite(ctx, 'interior_npc_ayan', sx + 246, 436, {
      facing: 'left',
      moving: false,
      timeMs,
      scale: 1.66,
      drawShadow: false,
      entityKey: 'night_market_ayan_stall',
    });
    ctx.restore();
    if (!drewNb3Ramian && !drewNb3Ayan) {
      drawHiResFoxChef(ctx, sx + 178, 388, timeMs);
    }

    // Sturdy carved cedar structural pillars
    bevelRect(ctx, sx + 12, 300, 18, 176, '#6e3a1e', '#23140e');
    rect(ctx, sx + 16, 304, 4, 168, '#9a5a32');
    bevelRect(ctx, sx + sw - 30, 300, 18, 176, '#6e3a1e', '#23140e');
    rect(ctx, sx + sw - 26, 304, 4, 168, '#9a5a32');

    // Curved Japanese Crimson Tiled Eaves Roof (y: 244..306)
    for (let row = 0; row < 5; row++) {
      const rx = sx - 10 + row * 8;
      const rw = sw + 20 - row * 16;
      const ry = 290 - row * 11;
      rect(ctx, rx - 2, ry - 2, rw + 4, 14, '#23140e');
      rect(ctx, rx, ry, rw, 12, row % 2 === 0 ? '#b91c1c' : '#dc2626');
      rect(ctx, rx, ry, rw, 3, '#f87171');
      // Individual scalloped cylindrical kawara tiles
      for (let tx = rx + 8; tx < rx + rw - 8; tx += 16) {
        rect(ctx, tx, ry + 3, 3, 9, '#7f1d1d');
        rect(ctx, tx + 3, ry + 3, 3, 8, '#ef4444');
        if (row === 0) {
          // Circular ornate eave tile end-cap
          fillPixelEllipse(ctx, tx + 7, ry + 11, 5, 4, '#23140e');
          fillPixelEllipse(ctx, tx + 7, ry + 11, 3, 2, '#facc15');
        }
      }
      // Gracefully upturned corner eaves on lower tiers
      if (row <= 1) {
        rect(ctx, rx - 10, ry - 5, 12, 10, '#23140e');
        rect(ctx, rx - 8, ry - 3, 10, 7, '#dc2626');
        rect(ctx, rx + rw - 2, ry - 5, 12, 10, '#23140e');
        rect(ctx, rx + rw - 2, ry - 3, 10, 7, '#dc2626');
      }
    }
    // Gilded roof ridge beam & upturned gold finial tips
    bevelRect(ctx, sx + 38, 236, sw - 76, 12, '#f59e0b', '#451a03');
    rect(ctx, sx + 42, 238, sw - 84, 3, '#fef08a');
    bevelRect(ctx, sx + 28, 230, 14, 14, '#facc15', '#451a03');
    bevelRect(ctx, sx + sw - 42, 230, 14, 14, '#facc15', '#451a03');

    // Illuminated Timber Signboard (`狐狸拉面 · 奶茶铺`)
    drawPixelGlow(ctx, sx + sw / 2, 274, 122, 24, '#fde047', 0.22 * glowMult);
    bevelRect(ctx, sx + 54, 256, sw - 108, 36, '#451a03', '#1c0f08');
    bevelRect(ctx, sx + 58, 260, sw - 116, 28, '#fef3c7', '#78350f');
    // Decorative brass corner rivets
    for (const [cx0, cy0] of [
      [sx + 61, 263],
      [sx + sw - 65, 263],
      [sx + 61, 281],
      [sx + sw - 65, 281],
    ]) {
      rect(ctx, cx0, cy0, 4, 4, '#d97706');
    }
    ctx.fillStyle = '#7f1d1d';
    ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('狐狸拉面 · 奶茶铺', Math.round(sx + sw / 2), 281);

    // Crisp dark eaves cast shadow band under crimson roof overhang for 3D stall depth
    ctx.save();
    ctx.globalAlpha = 0.42;
    rect(ctx, sx + 12, 302, sw - 24, 13, '#1a0a06');
    ctx.globalAlpha = 0.22;
    rect(ctx, sx + 24, 315, sw - 48, 6, '#1a0a06');
    ctx.restore();

    // Gently Fluttering Patterned Japanese Noren Curtains (拉面 / Pixel Fox Crest / 奶茶)
    const norenPanels = [
      { ox: 34, w: 68, bg: '#dc2626', trim: '#facc15', txt: '拉面', col: '#fef9c3', ph: 0, foxCrest: false },
      { ox: 110, w: 50, bg: '#fef3c7', trim: '#ea580c', txt: '', col: '#9a3412', ph: 0.9, foxCrest: true },
      { ox: 236, w: 68, bg: '#0f766e', trim: '#5eead4', txt: '奶茶', col: '#fef9c3', ph: 1.8, foxCrest: false },
    ];
    // Horizontal wooden noren rod
    rect(ctx, sx + 26, 302, sw - 52, 4, '#3b1d0c');
    for (const np of norenPanels) {
      const fl = Math.round(Math.sin(timeMs / 650 + np.ph) * 2.2);
      const nx = sx + np.ox + fl;
      const ny = 305;
      bevelRect(ctx, nx, ny, np.w, 36, np.bg, '#23140e');
      // Subtle cloth fold shading & bottom border wave trim
      rect(ctx, nx + 6, ny + 3, 4, 30, shadeHex(np.bg, 0.14));
      rect(ctx, nx + np.w - 10, ny + 3, 4, 30, shadeHex(np.bg, -0.16));
      rect(ctx, nx + 2, ny + 31, np.w - 4, 3, np.trim);
      if (np.foxCrest) {
        drawPixelFoxCrest(ctx, nx + Math.floor(np.w / 2), ny + 17);
      } else {
        ctx.fillStyle = np.col;
        ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(np.txt, Math.round(nx + np.w / 2), ny + 24);
      }
    }

    // Warm Cedar Serving Counter with Woodgrain Slats (y: 406..476)
    bevelRect(ctx, sx + 8, 406, sw - 16, 18, '#d9a066', '#3b1d0c');
    rect(ctx, sx + 12, 409, sw - 24, 4, '#f0c492');
    bevelRect(ctx, sx + 16, 424, sw - 32, 52, '#8c5328', '#23140e');
    for (let px0 = sx + 36; px0 < sx + sw - 28; px0 += 24) {
      rect(ctx, px0, 428, 3, 44, '#5c341d');
      rect(ctx, px0 + 3, 428, 2, 44, '#a66838');
    }

    // Countertop Props: Brass Condiment Shakers, Chopstick Holder, 2 Steaming Ramen Bowls & 2 Boba Cups!
    // Brass spice shaker & soy sauce cruet (center-left)
    bevelRect(ctx, sx + 148, 394, 8, 13, '#f59e0b', '#451a03');
    rect(ctx, sx + 150, 391, 4, 3, '#cbd5e1');
    bevelRect(ctx, sx + 160, 392, 9, 15, '#1c1917', '#09090b');
    rect(ctx, sx + 162, 389, 5, 4, '#dc2626'); // classic red soy-sauce cap!
    // Chopstick holder (hashitate)
    bevelRect(ctx, sx + 196, 394, 12, 13, '#b45309', '#451a03');
    for (let c = 0; c < 4; c++) {
      rect(ctx, sx + 198 + c * 2, 385 + (c % 2), 1, 9, '#fde68a');
    }

    // 2 Museum-Grade Tonkotsu Ramen Bowls (animated S-curve steam rendered by sceneHiResDetails.ts)
    drawHiResRamenBowl(ctx, sx + 44, 384);
    drawHiResRamenBowl(ctx, sx + 94, 384);

    // 2 Museum-Grade Layered Boba Milk Tea Cups
    drawHiResBobaCup(ctx, sx + 240, 386, '#fbcfe8', '#f472b6', '#be185d');
    drawHiResBobaCup(ctx, sx + 274, 386, '#fef3c7', '#d97706', '#18181b');

    // Seasonal Stall 1 Eaves Dressing: Winter Snow Blanket + Icicles / Summer Festival Wind-Chimes!
    if (season === 'winter') {
      drawSnowCap(ctx, sx + 24, 232, sw - 48, 8, skyMode, 201);
      drawSnowCap(ctx, sx - 8, 286, sw + 16, 10, skyMode, 202);
      drawSnowCap(ctx, sx + 54, 253, sw - 108, 6, skyMode, 203);
      drawIcicleRow(ctx, sx + 4, 300, sw - 8, 20, skyMode, 204);
    } else if (season === 'summer') {
      drawSummerWindChime(ctx, sx + 26, 302, timeMs, 0.3, 'cyan');
      drawSummerWindChime(ctx, sx + 178, 302, timeMs, 1.6, 'gold');
      drawSummerWindChime(ctx, sx + sw - 26, 302, timeMs, 2.9, 'aqua');
    }

    // Two Glowing Corner Chochin Lanterns hanging from stall eaves
    drawChochinLantern(ctx, sx + 8, 304, '#ef4444', '#fde047', timeMs, 0.4, 0.3 * glowMult, 1.05, season === 'winter');
    drawChochinLantern(ctx, sx + sw - 8, 304, '#ef4444', '#fde047', timeMs, 2.2, 0.3 * glowMult, 1.05, season === 'winter');

    // 3 Rustic Wooden Counter Stools in front of counter
    for (const stoolX of [sx + 66, sx + 166, sx + 266]) {
      bevelRect(ctx, stoolX, 462, 32, 10, '#c68a52', '#23140e');
      rect(ctx, stoolX + 4, 464, 24, 3, '#e3b47f');
      rect(ctx, stoolX + 5, 472, 6, 15, '#5c341d');
      rect(ctx, stoolX + 21, 472, 6, 15, '#5c341d');
      rect(ctx, stoolX + 9, 480, 14, 3, '#7c4d2b'); // footrest crossbar
    }
    }
  }

  // =========================================================================
  // STALL 2: 🍺 风语酒馆 · Windwhisper Tavern (hitbox x: 484..772, y: 204..476)
  // Full Studio-Craft Medieval-Fantasy Wind-Dragon Tavern replacing old Gacha!
  // =========================================================================
  {
    const gx = 484;
    const gw = 288;
    const midX = gx + Math.floor(gw / 2); // 628

    const hdTavernDrawn = drawModularSpriteBottom(ctx, 'buildings', 'bld_windwhisper_tavern', midX, 480, 326, 286);
    if (!hdTavernDrawn) {
    // 1. Stone Hearth Chimney on Left Roof Slope + Warm Rising Smoke Wisps
    bevelRect(ctx, gx + 28, 198, 28, 72, '#475569', '#0f172a');
    for (let cy = 204; cy < 264; cy += 10) {
      rect(ctx, gx + 30, cy, 24, 1, '#334155');
      rect(ctx, gx + 34 + ((cy / 10) % 2) * 10, cy, 1, 10, '#334155');
    }
    bevelRect(ctx, gx + 24, 194, 36, 8, '#64748b', '#0f172a');
    for (let s = 0; s < 3; s++) {
      const sp = ((timeMs / 1600) + s * 0.33) % 1;
      const sx = Math.round(gx + 42 + Math.sin(sp * Math.PI * 2 + s) * 7 + sp * 10);
      const sy = Math.round(188 - sp * 28);
      const sr = Math.round(4 + sp * 5);
      ctx.save();
      ctx.globalAlpha = (1 - sp) * 0.36;
      fillPixelEllipse(ctx, sx, sy, sr, Math.round(sr * 0.72), '#e2e8f0');
      ctx.restore();
    }

    // 2. Half-Timbered Warm Sandstone & Aged-Oak Masonry Facade (y: 292..476)
    bevelRect(ctx, gx + 10, 292, gw - 20, 184, '#f5deb3', '#23140e');
    // Subtle plaster shading & stone base foundation
    rect(ctx, gx + 14, 296, gw - 28, 14, '#d6b47e');
    bevelRect(ctx, gx + 6, 444, gw - 12, 32, '#475569', '#0f172a');
    for (let sx = gx + 12; sx < gx + gw - 14; sx += 24) {
      rect(ctx, sx, 448, 20, 11, '#64748b');
      rect(ctx, sx + 1, 448, 18, 2, '#94a3b8');
      rect(ctx, sx + 8, 461, 18, 11, '#334155');
    }
    // Heavy carved dark-oak half-timber columns, cross-beams & diagonal braces
    const beamCols = [gx + 10, gx + 96, gx + gw - 110, gx + gw - 24];
    for (const bx of beamCols) {
      bevelRect(ctx, bx, 294, 14, 152, '#5c3317', '#1c0f08');
      rect(ctx, bx + 3, 298, 3, 144, '#854d0e');
    }
    bevelRect(ctx, gx + 10, 356, gw - 20, 12, '#5c3317', '#1c0f08');
    rect(ctx, gx + 14, 359, gw - 28, 3, '#854d0e');
    // Diagonal timber braces on upper bays
    for (let d = 0; d < 26; d += 2) {
      rect(ctx, gx + 24 + d * 2.5, 304 + d * 1.9, 6, 4, '#5c3317');
      rect(ctx, gx + gw - 30 - d * 2.5, 304 + d * 1.9, 6, 4, '#5c3317');
    }

    // 3. Steep Slate-Teal Shingled Gabled Roof + Copper Wind-Crest Finials (y: 204..298)
    for (let row = 0; row < 14; row++) {
      const ry = 208 + row * 6;
      const inset = Math.max(0, (13 - row) * 9);
      const rx = gx + inset;
      const rw = gw - inset * 2;
      const tileCol = row % 2 === 0 ? '#115e59' : '#0f766e';
      rect(ctx, rx, ry, rw, 6, tileCol);
      rect(ctx, rx, ry, rw, 1, '#14b8a6');
      for (let tx = rx + 6 + (row % 2) * 8; tx < rx + rw - 6; tx += 16) {
        rect(ctx, tx, ry + 1, 1, 5, '#042f2e');
      }
      // Golden ornate bargeboard gable edges
      rect(ctx, rx - 3, ry, 5, 7, '#b45309');
      rect(ctx, rx - 1, ry, 2, 5, '#fde047');
      rect(ctx, rx + rw - 2, ry, 5, 7, '#b45309');
      rect(ctx, rx + rw - 1, ry, 2, 5, '#fde047');
    }
    // Heavy roof eave beam + decorative cyan wind-emblem peak crest
    bevelRect(ctx, gx - 2, 290, gw + 4, 10, '#78350f', '#1c0f08');
    rect(ctx, gx + 4, 292, gw - 8, 2, '#f59e0b');
    bevelRect(ctx, midX - 24, 198, 48, 14, '#0d9488', '#042f2e');
    drawPixelSparkle(ctx, midX, 196, 6, '#38bdf8', '#fef08a', 0.92);

    // 4. Twin Glowing Leaded Stained-Glass Tavern Windows (Left & Right)
    const winPositions = [gx + 30, gx + gw - 86];
    for (const wx of winPositions) {
      drawPixelGlow(ctx, wx + 28, 396, 48, 42, '#fbbf24', 0.28 * glowMult);
      bevelRect(ctx, wx, 372, 56, 54, '#3b1e0a', '#1c0f08');
      rect(ctx, wx + 4, 376, 48, 46, '#fef08a');
      rect(ctx, wx + 4, 376, 48, 20, '#f59e0b');
      rect(ctx, wx + 6, 378, 44, 14, '#fde68a');
      // Subtle bottle & lantern silhouettes glowing inside window
      rect(ctx, wx + 10, 404, 6, 14, '#92400e');
      rect(ctx, wx + 20, 400, 6, 18, '#0f766e');
      rect(ctx, wx + 32, 406, 8, 12, '#b45309');
      // Diamond lead mullions
      rect(ctx, wx + 27, 376, 2, 46, '#3b1e0a');
      rect(ctx, wx + 4, 398, 48, 2, '#3b1e0a');
      // Flower / herb window box beneath sill
      bevelRect(ctx, wx - 2, 424, 60, 8, '#78350f', '#1c0f08');
      rect(ctx, wx + 4, 420, 10, 4, '#22c55e');
      rect(ctx, wx + 18, 419, 12, 5, '#16a34a');
      rect(ctx, wx + 36, 420, 12, 4, '#22c55e');
      rect(ctx, wx + 8, 419, 3, 3, '#38bdf8');
      rect(ctx, wx + 24, 418, 3, 3, '#fef08a');
      rect(ctx, wx + 42, 419, 3, 3, '#38bdf8');
    }

    // 5. Center Arched Heavy Oak Tavern Double-Door & Glowing Warm Welcome Spill
    drawPixelGlow(ctx, midX, 422, 52, 56, '#f59e0b', 0.25 * glowMult);
    bevelRect(ctx, midX - 34, 370, 68, 92, '#3b1e0a', '#1c0f08');
    rect(ctx, midX - 28, 376, 56, 84, '#78350f');
    // Arched transom stained-glass window above door
    rect(ctx, midX - 24, 378, 48, 16, '#fbbf24');
    rect(ctx, midX - 20, 380, 40, 12, '#fef08a');
    rect(ctx, midX - 1, 378, 2, 16, '#3b1e0a');
    rect(ctx, midX - 10, 382, 20, 8, '#38bdf8'); // cyan wind crystal in transom!
    // Plank seams, wrought-iron hinges & brass ring knockers
    rect(ctx, midX - 1, 396, 2, 64, '#23140e');
    for (let px = midX - 22; px <= midX + 20; px += 9) {
      rect(ctx, px, 396, 1, 64, '#5c3317');
    }
    rect(ctx, midX - 28, 406, 16, 4, '#1e293b');
    rect(ctx, midX - 28, 442, 16, 4, '#1e293b');
    rect(ctx, midX + 12, 406, 16, 4, '#1e293b');
    rect(ctx, midX + 12, 442, 16, 4, '#1e293b');
    rect(ctx, midX - 8, 426, 4, 5, '#fde047');
    rect(ctx, midX + 4, 426, 4, 5, '#fde047');
    // Stone entry step
    bevelRect(ctx, midX - 40, 460, 80, 16, '#94a3b8', '#1e293b');
    rect(ctx, midX - 36, 462, 72, 3, '#e2e8f0');

    // 6. Flanking Warm Wrought-Iron Carriage Lanterns + Stacked Oak Ale Barrels
    const lanternXs = [midX - 44, midX + 44];
    for (const lx of lanternXs) {
      drawPixelGlow(ctx, lx, 386, 24, 24, '#fde047', 0.34 * glowMult);
      rect(ctx, lx - 1, 370, 2, 8, '#1e293b');
      bevelRect(ctx, lx - 5, 378, 10, 14, '#fbbf24', '#1e293b');
      rect(ctx, lx - 3, 380, 6, 10, '#fef9c3');
    }
    // Stacked oak barrels on left porch & miniature outdoor bounty noticeboard on right porch
    bevelRect(ctx, gx + 16, 434, 24, 30, '#92400e', '#23140e');
    rect(ctx, gx + 16, 440, 24, 3, '#475569');
    rect(ctx, gx + 16, 454, 24, 3, '#475569');
    rect(ctx, gx + 20, 437, 4, 24, '#b45309');
    // Mini outdoor bounty noticeboard (right porch)
    bevelRect(ctx, gx + gw - 42, 430, 26, 24, '#78350f', '#1c0f08');
    rect(ctx, gx + gw - 38, 434, 8, 10, '#fef3c7');
    rect(ctx, gx + gw - 28, 436, 8, 12, '#fde68a');
    rect(ctx, gx + gw - 35, 433, 2, 2, '#ef4444');
    rect(ctx, gx + gw - 25, 435, 2, 2, '#38bdf8');
    rect(ctx, gx + gw - 38, 454, 4, 14, '#5c3317');
    rect(ctx, gx + gw - 22, 454, 4, 14, '#5c3317');

    // 7. Grand Glowing Carved Tavern Signboard (`🍺 风语酒馆`) above Entrance (y: 304..352)
    bevelRect(ctx, midX - 88, 304, 176, 44, '#0f2933', '#042f2e');
    rect(ctx, midX - 84, 308, 168, 36, '#134e4a');
    rect(ctx, midX - 84, 308, 168, 2, '#2dd4bf');
    rect(ctx, midX - 84, 342, 168, 2, '#042f2e');
    // Ornate corner gold rivets + shimmering wind-emblem aura
    rect(ctx, midX - 82, 310, 4, 4, '#fde047');
    rect(ctx, midX + 78, 310, 4, 4, '#fde047');
    rect(ctx, midX - 82, 338, 4, 4, '#fde047');
    rect(ctx, midX + 78, 338, 4, 4, '#fde047');
    drawPixelGlow(ctx, midX, 326, 110, 24, '#2dd4bf', 0.24 * glowMult);
    drawPixelTavernMugIcon(ctx, midX - 64, 318);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('风语酒馆', midX + 10, 334);

    // 8. Swaying Cyan-Gold Wind-Chimes along Tavern Eaves + Seasonal Dressing
    drawSummerWindChime(ctx, gx + 48, 298, timeMs, 0.7, 'cyan');
    drawSummerWindChime(ctx, gx + gw - 48, 298, timeMs, 2.3, 'gold');
    if (season === 'winter') {
      drawSnowCap(ctx, gx + 36, 206, gw - 72, 10, skyMode, 211);
      drawSnowCap(ctx, gx + 4, 288, gw - 8, 8, skyMode, 212);
      drawIcicleRow(ctx, gx + 14, 298, gw - 28, 18, skyMode, 213);
    }
    }
  }

  // =========================================================================
  // STALL 3: 🔮 星弦魔法杂货铺 · RF崔铭哲 (hitbox x: 832..1168, y: 204..476)
  // Full Studio-Craft Wizard-Bard Apothecary Building replacing old Arcade Booth!
  // =========================================================================
  {
    const ax = 832;
    const aw = 336;
    const midX = ax + Math.floor(aw / 2); // 1000

    const hdMagicShopDrawn = drawModularSpriteBottom(ctx, 'buildings', 'bld_magic_shop', midX, 480, 356, 304);
    if (!hdMagicShopDrawn) {
    // 1. Stone Plinth Foundation & Timber-Framed Midnight Masonry Facade (y: 294..476)
    bevelRect(ctx, ax + 10, 294, aw - 20, 182, '#1e2547', '#090b1a');
    // Subtle ashlar stone & plaster masonry courses across facade wall
    for (let by = 304; by < 464; by += 14) {
      rect(ctx, ax + 16, by, aw - 32, 1, '#151b38');
      const offset = ((by / 14) % 2) * 20;
      for (let bx = ax + 20 + offset; bx < ax + aw - 24; bx += 40) {
        rect(ctx, bx, by, 1, 14, '#151b38');
      }
    }
    // Warm carved dark-oak wainscoting & stone curb foundation along base (y: 446..476)
    bevelRect(ctx, ax + 6, 456, aw - 12, 20, '#334155', '#0f172a');
    for (let sx = ax + 14; sx < ax + aw - 16; sx += 26) {
      rect(ctx, sx, 459, 22, 14, '#475569');
      rect(ctx, sx + 1, 459, 20, 2, '#64748b');
    }
    // Dressed stone corner quoins + heavy aged-oak half-timber side columns
    bevelRect(ctx, ax + 8, 294, 18, 166, '#5c3317', '#1c0f08');
    rect(ctx, ax + 12, 298, 4, 158, '#854d0e');
    bevelRect(ctx, ax + aw - 26, 294, 18, 166, '#5c3317', '#1c0f08');
    rect(ctx, ax + aw - 22, 298, 4, 158, '#854d0e');
    // Inner structural timber posts framing doorway & bay windows
    bevelRect(ctx, ax + 116, 294, 10, 166, '#5c3317', '#1c0f08');
    rect(ctx, ax + 119, 298, 3, 158, '#92400e');
    bevelRect(ctx, ax + aw - 126, 294, 10, 166, '#5c3317', '#1c0f08');
    rect(ctx, ax + aw - 123, 298, 3, 158, '#92400e');
    // Decorative brass studs along oak timbers
    for (let py = 312; py < 452; py += 28) {
      rect(ctx, ax + 14, py, 3, 3, '#facc15');
      rect(ctx, ax + aw - 19, py, 3, 3, '#facc15');
    }

    // 2. Stepped Pointed Wizard-Turret Shingled Roof + Golden Astrological Spire!
    // Lower eaves fascia & deep under-eave cast shadow
    ctx.save();
    ctx.globalAlpha = 0.42;
    rect(ctx, ax + 12, 294, aw - 24, 13, '#020617');
    ctx.restore();
    // Tiered indigo-sapphire roof slopes (y: 226..294)
    const roofTiers: ReadonlyArray<{ inset: number; y: number; h: number; fill: string; hi: string }> = [
      { inset: -12, y: 274, h: 22, fill: '#1e1b4b', hi: '#3730a3' },
      { inset: 4,   y: 254, h: 22, fill: '#262262', hi: '#4338ca' },
      { inset: 28,  y: 236, h: 20, fill: '#1e1b4b', hi: '#4f46e5' },
      { inset: 64,  y: 220, h: 18, fill: '#312e81', hi: '#6366f1' },
    ];
    for (const rt of roofTiers) {
      const rx = ax + rt.inset;
      const rw = aw - rt.inset * 2;
      bevelRect(ctx, rx, rt.y, rw, rt.h, rt.fill, '#090b1a');
      // Crisp individual scalloped pixel roof shingles!
      for (let sx = rx + 6; sx < rx + rw - 10; sx += 14) {
        rect(ctx, sx, rt.y + 4, 10, rt.h - 9, rt.hi);
        rect(ctx, sx + 1, rt.y + 4, 8, 2, '#60a5fa');
        rect(ctx, sx, rt.y + rt.h - 6, 10, 2, '#0f172a');
      }
      // Golden brass ridge trim along tier bottom lip
      rect(ctx, rx + 2, rt.y + rt.h - 3, rw - 4, 2, '#d97706');
      rect(ctx, rx + 4, rt.y + rt.h - 4, rw - 8, 1, '#fde047');
    }
    // Central Pointed Wizard Spire & Glowing Golden Crescent-Moon Finial (x=966..1034, y=184..222)
    for (let sy = 0; sy < 24; sy += 3) {
      const half = Math.max(3, 30 - Math.floor(sy * 1.15));
      rect(ctx, midX - half, 220 - sy, half * 2, 4, sy % 6 === 0 ? '#312e81' : '#1e1b4b');
      rect(ctx, midX - half + 2, 220 - sy, Math.max(2, half - 3), 2, '#4338ca');
    }
    // Rotating/shimmering golden celestial crescent + floating star crystal at spire tip!
    const spirePulse = 0.65 + 0.35 * Math.sin(timeMs / 420);
    drawPixelGlow(ctx, midX, 186, 26, 24, '#facc15', 0.34 * glowMult * spirePulse);
    rect(ctx, midX - 2, 188, 4, 12, '#f59e0b');
    fillPixelEllipse(ctx, midX, 182, 9, 9, '#facc15');
    fillPixelEllipse(ctx, midX + 3, 180, 7, 7, '#0f172a'); // crisp crescent moon cutout
    rect(ctx, midX + 4, 179, 4, 4, '#fef08a'); // inner star spark
    px(ctx, midX + 5, 180, '#ffffff');

    // Ornate Carved Walnut & Gold Fascia Signboard (`🔮 星弦魔法杂货铺`)
    bevelRect(ctx, ax + 48, 258, aw - 96, 36, '#1e1b4b', '#facc15');
    rect(ctx, ax + 52, 262, aw - 104, 28, '#17153b');
    rect(ctx, ax + 52, 262, aw - 104, 2, '#fde047');
    // Corner golden star rivets
    for (const [rx, ry] of [
      [ax + 56, 266],
      [ax + aw - 60, 266],
      [ax + 56, 284],
      [ax + aw - 60, 284],
    ]) {
      rect(ctx, rx, ry, 4, 4, '#facc15');
      px(ctx, rx + 1, ry + 1, '#ffffff');
    }
    drawPixelGlow(ctx, midX, 276, 128, 22, '#60a5fa', 0.24 * glowMult);
    drawPixelCrystalOrbIcon(ctx, midX - 88, 276);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('星弦魔法杂货铺', midX + 10, 283);

    // Wrought-Iron Hanging Celestial Lanterns flanking both eaves!
    for (const [lx, phase, glowCol] of [
      [ax + 2, 0.4, '#38bdf8'],
      [ax + aw - 2, 2.1, '#facc15'],
    ] as const) {
      const sw = Math.round(Math.sin(timeMs / 620 + phase) * 3);
      // Curved wrought-iron bracket
      rect(ctx, lx - 6, 294, 12, 3, '#334155');
      rect(ctx, lx - 1, 296, 2, 16, '#94a3b8');
      drawPixelGlow(ctx, lx + sw, 322, 30, 32, glowCol, 0.34 * glowMult);
      bevelRect(ctx, lx - 8 + sw, 310, 16, 24, '#0f172a', '#d97706');
      rect(ctx, lx - 5 + sw, 313, 10, 18, glowCol);
      rect(ctx, lx - 3 + sw, 315, 6, 12, '#fefce8');
      rect(ctx, lx - 1 + sw, 334, 2, 8, '#facc15'); // golden tassel
    }

    // 3. LEFT BAY WINDOW: Candlelit Apothecary Potions & Pulsing Crystal Ball (x: 862..942, y: 314..424)
    const lwX = ax + 30;
    const lwY = 314;
    const lwW = 82;
    const lwH = 104;
    bevelRect(ctx, lwX - 4, lwY - 4, lwW + 8, lwH + 8, '#78350f', '#1c0f08');
    rect(ctx, lwX, lwY, lwW, lwH, '#17153b'); // warm dark interior backdrop
    drawPixelGlow(ctx, lwX + 41, lwY + 56, 44, 48, '#a78bfa', 0.28 * glowMult);
    // Two glowing interior apothecary display shelves visible through glass!
    rect(ctx, lwX + 4, lwY + 34, lwW - 8, 4, '#92400e');
    rect(ctx, lwX + 4, lwY + 68, lwW - 8, 4, '#92400e');
    const winPotions = ['#38bdf8', '#fb7185', '#34d399', '#fbbf24', '#c084fc'];
    for (let i = 0; i < 5; i++) {
      const px0 = lwX + 9 + i * 14;
      rect(ctx, px0 + 2, lwY + 18, 4, 3, '#d97706');
      rect(ctx, px0, lwY + 21, 8, 13, winPotions[i]!);
      rect(ctx, px0 + 1, lwY + 23, 2, 5, '#ffffff');
    }
    // Glowing lavender crystal orb on velvet cushion in lower bay
    rect(ctx, lwX + 24, lwY + 60, 34, 8, '#4c1d95');
    rect(ctx, lwX + 26, lwY + 60, 30, 2, '#facc15');
    const orbGlow = 0.65 + 0.35 * Math.sin(timeMs / 340);
    drawPixelGlow(ctx, lwX + 41, lwY + 52, 18, 18, '#c084fc', 0.45 * orbGlow);
    fillPixelEllipse(ctx, lwX + 41, lwY + 52, 10, 10, '#7c3aed');
    fillPixelEllipse(ctx, lwX + 40, lwY + 50, 7, 7, '#c4b5fd');
    rect(ctx, lwX + 36, lwY + 46, 4, 3, '#ffffff');
    // Stacked spellbooks below orb
    rect(ctx, lwX + 10, lwY + 84, 28, 8, '#1d4ed8');
    rect(ctx, lwX + 12, lwY + 86, 24, 2, '#facc15');
    rect(ctx, lwX + 44, lwY + 80, 26, 12, '#be123c');
    rect(ctx, lwX + 46, lwY + 84, 22, 2, '#fde047');
    // Leaded diamond mullions & glass specular sheen
    rect(ctx, lwX + 40, lwY, 3, lwH, '#451a03');
    rect(ctx, lwX, lwY + 36, lwW, 3, '#451a03');
    rect(ctx, lwX, lwY + 70, lwW, 3, '#451a03');
    ctx.save();
    ctx.globalAlpha = 0.22;
    rect(ctx, lwX + 6, lwY + 6, 14, 4, '#ffffff');
    rect(ctx, lwX + 6, lwY + 12, 8, 3, '#e0f2fe');
    ctx.restore();
    // Carved wooden window sill + moonflower planter box underneath!
    bevelRect(ctx, lwX - 8, lwY + lwH + 2, lwW + 16, 14, '#78350f', '#1c0f08');
    for (let fl = 0; fl < 4; fl++) {
      const fx = lwX + 6 + fl * 19;
      rect(ctx, fx, lwY + lwH - 6, 12, 8, '#15803d');
      rect(ctx, fx + 2, lwY + lwH - 9, 8, 5, '#22c55e');
      rect(ctx, fx + 4, lwY + lwH - 11, 4, 4, fl % 2 === 0 ? '#60a5fa' : '#fef08a');
    }

    // 4. CENTER GRAND ARCHED OAK & BRASS MAGIC SHOP ENTRANCE DOOR (x: 960..1040, y: 314..468)
    const dX = ax + 130;
    const dW = 76;
    const dY = 348;
    const dH = 114;
    // Carved stone gothic archway frame
    bevelRect(ctx, dX - 6, 314, dW + 12, 148, '#475569', '#0f172a');
    // Stained-glass Starry Fanlight Transom above door (y: 318..346)
    rect(ctx, dX, 318, dW, 28, '#1e1b4b');
    drawPixelGlow(ctx, midX, 332, 38, 16, '#fbbf24', 0.36 * glowMult);
    rect(ctx, dX + 4, 322, dW - 8, 20, '#312e81');
    rect(ctx, midX - 2, 322, 4, 20, '#facc15');
    rect(ctx, dX + 4, 330, dW - 8, 4, '#facc15');
    fillPixelEllipse(ctx, midX, 332, 7, 7, '#fef08a');
    // Heavy Studded Oak Double Doors with Brass Star Knockers
    bevelRect(ctx, dX, dY, dW, dH, '#5c2d12', '#1c0a04');
    rect(ctx, dX + 4, dY + 4, dW / 2 - 6, dH - 8, '#78350f');
    rect(ctx, dX + dW / 2 + 2, dY + 4, dW / 2 - 6, dH - 8, '#78350f');
    rect(ctx, midX - 1, dY, 2, dH, '#1c0a04'); // center door seam
    // Recessed gothic door panels + glowing brass star emblems
    bevelRect(ctx, dX + 8, dY + 12, 22, 42, '#451a03', '#1c0a04');
    bevelRect(ctx, dX + dW - 30, dY + 12, 22, 42, '#451a03', '#1c0a04');
    bevelRect(ctx, dX + 8, dY + 62, 22, 38, '#451a03', '#1c0a04');
    bevelRect(ctx, dX + dW - 30, dY + 62, 22, 38, '#451a03', '#1c0a04');
    // Brass crescent handles
    rect(ctx, midX - 7, dY + 56, 4, 12, '#facc15');
    rect(ctx, midX + 3, dY + 56, 4, 12, '#facc15');
    px(ctx, midX - 6, dY + 58, '#ffffff');
    px(ctx, midX + 4, dY + 58, '#ffffff');
    // Hanging warm "营业中" wooden door plaque
    bevelRect(ctx, midX - 20, dY + 24, 40, 16, '#1e3a8a', '#facc15');
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('营业中', midX, dY + 36);
    // Warm golden doorway welcome light spilled onto stone threshold steps!
    bevelRect(ctx, dX - 10, 462, dW + 20, 14, '#64748b', '#0f172a');
    rect(ctx, dX - 6, 464, dW + 12, 4, '#94a3b8');
    drawPixelGlow(ctx, midX, 472, 54, 14, '#facc15', 0.28 * glowMult);

    // 5. RIGHT BAY WINDOW: Bard Golden Lute, Floating Grimoire & Music Notes (x: 1054..1136, y: 314..424)
    const rwX = ax + aw - 112;
    const rwY = 314;
    bevelRect(ctx, rwX - 4, rwY - 4, lwW + 8, lwH + 8, '#78350f', '#1c0f08');
    rect(ctx, rwX, rwY, lwW, lwH, '#141b3d');
    drawPixelGlow(ctx, rwX + 41, rwY + 56, 44, 48, '#34d399', 0.24 * glowMult);
    // Warm crimson-gold velvet drape inside right window
    rect(ctx, rwX + 2, rwY + 2, 16, lwH - 4, '#312e81');
    rect(ctx, rwX + 16, rwY + 2, 2, lwH - 4, '#facc15');
    // Carved Wooden Bard Lute displayed proudly in window!
    fillPixelEllipse(ctx, rwX + 36, rwY + 66, 13, 16, '#92400e');
    fillPixelEllipse(ctx, rwX + 36, rwY + 66, 10, 13, '#d97706');
    fillPixelEllipse(ctx, rwX + 36, rwY + 64, 4, 4, '#451a03'); // rosette sound hole
    rect(ctx, rwX + 34, rwY + 26, 4, 26, '#78350f'); // neck
    rect(ctx, rwX + 32, rwY + 22, 8, 6, '#facc15'); // headstock
    rect(ctx, rwX + 35, rwY + 28, 1, 38, '#fef3c7'); // gleaming lute string
    // Floating open enchanted spellbook beside lute
    const bFloat = Math.round(Math.sin(timeMs / 440) * 4);
    drawPixelGlow(ctx, rwX + 64, rwY + 48 + bFloat, 16, 14, '#60a5fa', 0.38);
    rect(ctx, rwX + 52, rwY + 44 + bFloat, 24, 12, '#1e3a8a');
    rect(ctx, rwX + 54, rwY + 42 + bFloat, 9, 10, '#fef3c7');
    rect(ctx, rwX + 65, rwY + 42 + bFloat, 9, 10, '#fef3c7');
    // Leaded window frame & glass reflection
    rect(ctx, rwX + 40, rwY, 3, lwH, '#451a03');
    rect(ctx, rwX, rwY + 52, lwW, 3, '#451a03');
    ctx.save();
    ctx.globalAlpha = 0.22;
    rect(ctx, rwX + 6, rwY + 6, 14, 4, '#ffffff');
    ctx.restore();
    // Window sill + glowing emerald-gold music notes drifting out of the Bard Window!
    bevelRect(ctx, rwX - 8, rwY + lwH + 2, lwW + 16, 14, '#78350f', '#1c0f08');
    for (let ni = 0; ni < 3; ni++) {
      const np = ((timeMs / 1600) + ni * 0.33) % 1;
      const nx = Math.round(rwX + 20 + ni * 22 + Math.sin(timeMs / 420 + ni) * 5);
      const ny = Math.round(rwY + 34 - np * 52);
      ctx.save();
      ctx.globalAlpha = Math.sin(np * Math.PI) * 0.92;
      drawPixelMusicNote(ctx, nx, ny, ni % 2 !== 0, ni % 2 === 0 ? '#fde047' : '#34d399');
      ctx.restore();
    }

    // 6. Subtle glowing warm welcome lantern on the porch (RF崔铭哲 is strictly inside his stage OR visiting Windwhisper Tavern — zero duplicate street clone!)
    drawPixelGlow(ctx, ax + 82, 456, 28, 22, '#60a5fa', 0.22 * glowMult);

    // Subtle Wet Sapphire & Golden Lantern Reflection Sheen along curb plinth
    ctx.save();
    ctx.globalAlpha = 0.34 * glowMult;
    rect(ctx, ax + 18, 474, Math.round(aw * 0.36), 3, '#60a5fa');
    rect(ctx, ax + 140, 474, 60, 3, '#facc15');
    rect(ctx, ax + aw - 122, 474, 96, 3, '#34d399');
    ctx.restore();

    // Seasonal Stall 3 Roof Dressing: Winter Snow Blanket + Icicles / Summer Star Wind-Chimes!
    if (season === 'winter') {
      drawSnowCap(ctx, ax + 60, 217, aw - 120, 7, skyMode, 221);
      drawSnowCap(ctx, ax + 24, 233, aw - 48, 8, skyMode, 222);
      drawSnowCap(ctx, ax - 14, 271, aw + 28, 9, skyMode, 223);
      drawIcicleRow(ctx, ax - 6, 294, aw + 12, 20, skyMode, 224);
    } else if (season === 'summer') {
      drawSummerWindChime(ctx, ax + 24, 294, timeMs, 1.1, 'aqua');
      drawSummerWindChime(ctx, ax + aw - 24, 294, timeMs, 2.6, 'cyan');
    }
    }
  }

  // 6. 4-Season Market Air Particles (Spring Petals / Summer Fireflies & Sparks / Autumn Maple Leaves / Winter Snowflakes)
  if (season === 'winter') {
    for (let i = 0; i < 42; i++) {
      const speedX = 12 + (i % 5) * 5;
      const speedY = 22 + (i % 4) * 8;
      const sx0 = (hash2d(i, 311) * W - (timeMs / 1000) * speedX + W * 4) % W;
      const sy0 = (hash2d(i, 312) * H + (timeMs / 1000) * speedY) % H;
      const drift = Math.round(Math.sin(timeMs / 440 + i * 1.4) * 7);
      const x = Math.round(sx0 + drift);
      const y = Math.round(sy0);
      if (i % 5 === 0) {
        rect(ctx, x - 1, y, 3, 1, '#e0f2fe');
        rect(ctx, x, y - 1, 1, 3, '#e0f2fe');
        px(ctx, x, y, '#ffffff');
      } else if (i % 2 === 0) {
        rect(ctx, x, y, 2, 2, '#ffffff');
      } else {
        rect(ctx, x, y, 1, 1, '#cfe2f2');
      }
    }
  } else {
    if (season === 'spring') {
      for (let i = 0; i < 20; i++) {
        const px0 = (hash2d(i, 321) * W + (timeMs / 1000) * (24 + (i % 4) * 7)) % W;
        const py0 = (hash2d(i, 322) * H + (timeMs / 1000) * (16 + (i % 3) * 6)) % H;
        const fl = Math.round(Math.sin(timeMs / 360 + i * 1.3) * 6);
        rect(ctx, Math.round(px0 + fl), Math.round(py0), 4, 2, i % 2 === 0 ? '#f9a8d4' : '#fbcfe8');
        px(ctx, Math.round(px0 + fl) + 1, Math.round(py0), '#fff1f2');
      }
    } else if (season === 'autumn') {
      const aCols = ['#dc2626', '#ea580c', '#f59e0b', '#fde047'];
      for (let i = 0; i < 24; i++) {
        const lx0 = (hash2d(i, 323) * W + (timeMs / 1000) * (26 + (i % 4) * 8)) % W;
        const ly0 = (hash2d(i, 324) * H + (timeMs / 1000) * (18 + (i % 3) * 7)) % H;
        const fl = Math.round(Math.sin(timeMs / 340 + i * 1.5) * 8);
        const x = Math.round(lx0 + fl);
        const y = Math.round(ly0);
        rect(ctx, x, y, 5, 3, aCols[i % aCols.length]);
        px(ctx, x + 2, y, '#fef08a');
      }
    }

    if (skyMode !== 'day') {
      const sparkCount = season === 'summer' ? 24 : 18;
      for (let i = 0; i < sparkCount; i++) {
        const fx = Math.round(50 + i * 52 + Math.sin(timeMs / 920 + i * 1.4) * 28);
        const fy = Math.round(436 + Math.cos(timeMs / 1060 + i * 2.1) * 48);
        const pulse = 0.45 + 0.55 * Math.sin(timeMs / 340 + i * 1.7);
        const col =
          season === 'autumn'
            ? i % 2 === 0 ? '#fb923c' : '#fde047'
            : season === 'summer'
            ? i % 3 === 0 ? '#a3e635' : i % 5 === 0 ? '#38bdf8' : '#fde047'
            : i % 3 === 0 ? '#f472b6' : i % 5 === 0 ? '#38bdf8' : '#fde047';
        drawPixelGlow(ctx, fx, fy, 8, 8, col, 0.25 * pulse);
        rect(ctx, fx - 1, fy - 1, 3, 3, col);
        px(ctx, fx, fy, '#ffffff');
      }
    }
  }

  // 6b. Upper Golden-Hour Eave Rims, Evening Pagoda/Alley Lamp Pools & Subtle Ambient Motes
  drawNightMarketGoldenHourAndEveningLighting(ctx, skyMode, season, timeMs, 'rims');
  drawNightMarketAmbientMotes(ctx, skyMode, season, timeMs);

  // 7. Subtle Sky Ambient Wash (Interactive edge signposts rendered cleanly by PixelOutdoorWorld)
  if (ambA > 0) {
    ctx.save();
    ctx.globalAlpha = ambA;
    rect(ctx, 0, 0, W, H, amb);
    ctx.restore();
  }

  ctx.restore();
}
