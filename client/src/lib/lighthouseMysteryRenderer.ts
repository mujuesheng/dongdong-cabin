/**
 * 《雾海灯塔 · 守夜人回声》 Native 1280×720 Koi-Density Pixel Canvas Renderer
 *
 * Craftsmanship rules:
 * - Logical 640×360 coordinate space rendered at native 1280×720 (2× crisp integer pixel art
 *   via `beginHiRes` / `ctx.scale(0.5, 0.5)` on the caller's 2× DPR canvas).
 * - Strictly zero blur filters and zero stroked rectangle outlines: all volumetric glows,
 *   Fresnel starlight beams, hearth warmth, sea mist, and halos use crisp layered translucent
 *   polygons, Bayer 4×4 ordered dithering, and scanline pixel ellipses.
 * - 4 distinct vertical lighthouse floors with handcrafted maritime architecture & offscreen
 *   1280×720 static backdrop caching for locked 60fps performance.
 * - Unified town-grade 72×96 Koi-Density marine cast sprites from `mysteryCastSprites.ts`:
 *   老海鸥船长「白帆」(seagull_captain), 小海獭邮差「潮汐」(otter_postman),
 *   白鲸气象官「霜鲸」(beluga_officer).
 */

import type { CharacterConfig } from './character';
import {
  beginCinematicCameraTransform,
  endCinematicCameraTransform,
  type CinematicCameraState,
} from './cinematicCamera';
import { drawWorldCharacter, hash2d, rect, shadeHex } from './pixelRenderer';
import {
  disposeMysteryCastSpriteCache,
  drawMysteryCastSprite,
  type MysteryCastSpriteId,
} from './mysteryCastSprites';
import {
  renderHorrorAtmosphereOverlay,
  renderHorrorSceneDetails,
} from './horrorTheaterEngine';
import {
  applyPixelcoreSceneLighting,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';
import { drawHdInstanceBackdrop, isHdSceneReady, type HdSceneId } from './hdSceneBackdrop';

const LIGHTHOUSE_HD_SCENE_IDS: Record<LighthouseFloorId, HdSceneId> = {
  watchroom: 'inst_lighthouse_watchroom',
  logroom: 'inst_lighthouse_logroom',
  clockwork: 'inst_lighthouse_clockwork',
  lantern_deck: 'inst_lighthouse_lantern_deck',
};
import type {
  LighthouseActorPose,
  LighthouseEmoteId,
  LighthouseFloorId,
  LighthouseSpecies,
  LighthouseStageCue,
} from './lighthouseStoryScript';

export const LIGHTHOUSE_W = 640;
export const LIGHTHOUSE_H = 360;
export const LIGHTHOUSE_FLOOR_Y = 278;

const lighthouseGradientCache = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();

function getCachedLighthouseGradient(
  ctx: CanvasRenderingContext2D,
  key: string,
  build: (c: CanvasRenderingContext2D) => CanvasGradient
): CanvasGradient {
  let map = lighthouseGradientCache.get(ctx);
  if (!map) {
    map = new Map<string, CanvasGradient>();
    lighthouseGradientCache.set(ctx, map);
  }
  let grad = map.get(key);
  if (!grad) {
    grad = build(ctx);
    if (map.size >= 24) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
    map.set(key, grad);
  }
  return grad;
}

/** Pixel-verified unobstructed floor baselines for all 4 1280×720 HD Foggy Lighthouse floors */
const LIGHTHOUSE_HD_FLOOR_Y: Record<LighthouseFloorId, number> = {
  watchroom: 308,
  logroom: 312,
  clockwork: 300,
  lantern_deck: 294,
};

export function getLighthouseFloorY(floorId: LighthouseFloorId): number {
  return isHdSceneReady(LIGHTHOUSE_HD_SCENE_IDS[floorId])
    ? LIGHTHOUSE_HD_FLOOR_Y[floorId]
    : LIGHTHOUSE_FLOOR_Y;
}

export const STAIRS_DOWN_X = 68;
export const STAIRS_UP_X = 572;
export const STAIRS_PORTAL_Y = 204;

export interface LighthouseSpriteHitbox {
  x: number; // left in logical 640x360 space
  y: number; // top in logical 640x360 space
  w: number;
  h: number;
}

/** Exact 1:1 logical 640x360 sprite bounding boxes aligned to painted spiral stair archways (HD 1280×720 calibrated). */
export const LIGHTHOUSE_STAIR_HITBOXES: Readonly<
  Record<'down' | 'up', LighthouseSpriteHitbox>
> = {
  down: { x: 4, y: 96, w: 46, h: 176 },
  up: { x: 526, y: 96, w: 104, h: 194 },
};

/** Exact 1:1 logical 640x360 sprite bounding boxes aligned to every interactive prop & physical lever (HD 1280×720 calibrated). */
export const LIGHTHOUSE_PROP_HITBOXES: Readonly<
  Record<string, LighthouseSpriteHitbox>
> = {
  // 1F watchroom: wooden crates & open 1998 logbook beside rope coil (real HD crates x=326..420, y=218..294)
  bell_log_book: { x: 326, y: 218, w: 94, h: 74 },
  // 1F watchroom: taboo trap ① — heavy iron-strapped exterior sea storm door on left granite wall (x=54..140, y=152..292)
  lighthouse_sea_hatch: { x: 58, y: 156, w: 80, h: 132 },
  // 2F logroom: central oak chart table with glowing brass lamp & open 1998 logbook (x=244..398, y=196..294)
  mist_tide_1998: { x: 244, y: 196, w: 154, h: 96 },
  // 2F logroom: tall glass-fronted mahogany sea-glass bottle cabinet (x=406..508, y=120..294)
  sea_glass_bottle: { x: 406, y: 120, w: 102, h: 174 },
  // 3F clockwork: suspended iron chains & cylindrical counterweights (x=230..344, y=118..216)
  counterweight_pin: { x: 230, y: 118, w: 114, h: 98 },
  // 3F clockwork: interactive bronze clutch lever mounted on right copper pipe junction (x=422..482, y=186..258)
  gear_clutch_lever: { x: 422, y: 186, w: 60, h: 72 },
  // 3F clockwork: taboo trap ② — sparking interlocking giant bronze gear teeth gap (x=298..370, y=214..280)
  lighthouse_gear_crush: { x: 298, y: 214, w: 72, h: 66 },
  // 3F clockwork: harmonic brass tuning fork rack & wooden workbench on far left (x=54..150, y=204..290)
  harmonic_tuning_fork: { x: 54, y: 204, w: 96, h: 86 },
  // 4F lantern_deck: giant central Fresnel crystal prism lens assembly & brass column (x=266..374, y=72..286)
  starlight_prism_lens: { x: 266, y: 72, w: 108, h: 214 },
  // 4F lantern_deck: interactive Fresnel brass shutter pull lever beside right pedestal rail (x=384..438, y=208..276)
  fresnel_shutter_lever: { x: 384, y: 208, w: 54, h: 68 },
};

export const LIGHTHOUSE_CLICK_PAD = 7;

export function hitTestLighthouseBox(
  px: number,
  py: number,
  box: LighthouseSpriteHitbox,
  pad = LIGHTHOUSE_CLICK_PAD
): boolean {
  return (
    px >= box.x - pad &&
    px <= box.x + box.w + pad &&
    py >= box.y - pad &&
    py <= box.y + box.h + pad
  );
}

const HIRES_W = 1280;
const HIRES_H = 720;
const OUTLINE = '#130c1c';
const WARM_OUTLINE = '#21130d';

export interface LighthouseRenderActor {
  id: string;
  name: string;
  roleTitle: string;
  species: LighthouseSpecies;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose: LighthouseActorPose;
  emote: LighthouseEmoteId;
  walking: boolean;
  hopOffset: number;
  isSpeaking?: boolean;
  squashY?: number;
}

export interface LighthouseRenderClue {
  id: string;
  x: number; // left
  y: number; // top
  w: number;
  h: number;
  emoji: string;
  label: string;
  inspected: boolean;
  isFinaleTrigger?: boolean;
  finaleReady?: boolean;
  isMechanismLever?: boolean;
  isTabooTrap?: boolean;
}

export interface LighthouseRenderState {
  floorId: LighthouseFloorId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  character: CharacterConfig;
  actors: LighthouseRenderActor[];
  clues: LighthouseRenderClue[];
  showInteractiveMarkers: boolean;
  /** Default false: when true, draws fitted pixel corner frames & labels on clues/levers */
  showHints?: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  hasStairsDown: boolean;
  hasStairsUp: boolean;
  stairsDownLabel?: string;
  stairsUpLabel?: string;
  /** Optional wayfinder highlight for the recommended spiral stair direction ('up' | 'down') */
  recommendedStairDir?: 'up' | 'down' | null;
  counterweightFixed: boolean;
  tuningForkFound: boolean;
  allCluesCollected: boolean;
  symphonyProgress: number; // 0..1 during finale crescendo
  stageCue: LighthouseStageCue;
  cinematicCam?: CinematicCameraState;
  /** 0..1: 3F bronze clutch lever throw, counterweight hoist, sparks & smuggler ring reveal */
  gearClutchProgress?: number;
  /** 0..1: 4F Fresnel shutter lever pull, brass lens shutters open & sweeping beam surge */
  beaconIgniteProgress?: number;
  /** 0..1: Progressive supernatural escalation (0 = peaceful misty blood-free Act 1, ramps 0 -> 0.25 -> 0.55 -> 0.88) */
  horrorIntensity?: number;
}

// ============================================================================
// Native 1280×720 Koi-Density Pixel Primitives & Ordered Dithering
// ============================================================================

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const floorBackdropCache = new Map<LighthouseFloorId, HTMLCanvasElement>();

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function beginHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;
}

function endHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.restore();
}

function pFill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  const iw = Math.round(w);
  const ih = Math.round(h);
  if (iw <= 0 || ih <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), iw, ih);
}

function drawBevelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = WARM_OUTLINE,
  border = 2
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  const hi = shadeHex(base, 0.22);
  const hi2 = shadeHex(base, 0.34);
  const sh = shadeHex(base, -0.24);
  ctx.fillStyle = outline;
  ctx.fillRect(rx, ry, rw, rh);
  if (rw > border * 2 && rh > border * 2) {
    const ix = rx + border;
    const iy = ry + border;
    const iw = rw - border * 2;
    const ih = rh - border * 2;
    ctx.fillStyle = base;
    ctx.fillRect(ix, iy, iw, ih);
    ctx.fillStyle = hi;
    ctx.fillRect(ix, iy, iw, 2);
    ctx.fillRect(ix, iy, 2, Math.max(1, ih - 2));
    if (iw > 6 && ih > 6) {
      ctx.fillStyle = hi2;
      ctx.fillRect(ix, iy, 4, 2);
    }
    ctx.fillStyle = sh;
    ctx.fillRect(ix, iy + ih - 2, iw, 2);
    ctx.fillRect(ix + iw - 2, iy + 2, 2, Math.max(1, ih - 2));
  }
}

function drawFramedOutlineRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  thickness: number,
  color: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const t = Math.max(1, Math.round(thickness));
  ctx.fillStyle = color;
  ctx.fillRect(rx, ry, rw, t);
  ctx.fillRect(rx, ry + rh - t, rw, t);
  ctx.fillRect(rx, ry, t, rh);
  ctx.fillRect(rx + rw - t, ry, t, rh);
}

function fillPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  const irx = Math.round(rx);
  const iry = Math.round(ry);
  if (irx <= 0 || iry <= 0) return;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const ry2 = iry * iry + 0.35;
  ctx.fillStyle = color;
  for (let dy = -iry; dy <= iry; dy++) {
    const t = 1 - (dy * dy) / ry2;
    if (t <= 0) continue;
    const span = Math.round(irx * Math.sqrt(t));
    if (span > 0) {
      ctx.fillRect(icx - span, icy + dy, span * 2, 1);
    }
  }
}

function drawPixelEllipseRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  thickness: number,
  color: string
): void {
  const irx = Math.round(rx);
  const iry = Math.round(ry);
  const t = Math.max(1, Math.round(thickness));
  if (irx <= t || iry <= t) {
    fillPixelEllipse(ctx, cx, cy, irx, iry, color);
    return;
  }
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const inRx = irx - t;
  const inRy = iry - t;
  const outRy2 = iry * iry + 0.35;
  const inRy2 = inRy * inRy + 0.35;
  ctx.fillStyle = color;
  for (let dy = -iry; dy <= iry; dy++) {
    const ot = 1 - (dy * dy) / outRy2;
    if (ot <= 0) continue;
    const outerSpan = Math.round(irx * Math.sqrt(ot));
    const it = 1 - (dy * dy) / inRy2;
    const innerSpan = it > 0 ? Math.round(inRx * Math.sqrt(it)) : 0;
    if (innerSpan <= 0) {
      ctx.fillRect(icx - outerSpan, icy + dy, outerSpan * 2, 1);
    } else if (outerSpan > innerSpan) {
      const segW = outerSpan - innerSpan;
      ctx.fillRect(icx - outerSpan, icy + dy, segW, 1);
      ctx.fillRect(icx + innerSpan, icy + dy, segW, 1);
    }
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 2
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  const half = Math.floor(thickness / 2);
  ctx.fillStyle = color;
  for (let steps = 0; steps < 2400; steps++) {
    ctx.fillRect(ix0 - half, iy0 - half, thickness, thickness);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function drawBayerSkyGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: readonly string[],
  cell = 2
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const bands = palette.length - 1;
  if (bands <= 0) {
    pFill(ctx, rx, ry, rw, rh, palette[0] ?? '#0b172a');
    return;
  }
  const bandH = rh / bands;
  // Base horizontal bands first
  for (let i = 0; i < bands; i++) {
    const by = Math.floor(ry + i * bandH);
    const nextY = i === bands - 1 ? ry + rh : Math.floor(ry + (i + 1) * bandH);
    pFill(ctx, rx, by, rw, nextY - by, palette[i]);
  }
  // Bayer 4×4 ordered dither transition seams between each band
  for (let i = 0; i < bands; i++) {
    const seamY = Math.floor(ry + (i + 1) * bandH);
    const ditherSpan = Math.max(8, Math.floor(bandH * 0.42));
    const startY = Math.max(ry, seamY - Math.floor(ditherSpan / 2));
    const endY = Math.min(ry + rh, seamY + Math.floor(ditherSpan / 2));
    ctx.fillStyle = palette[i + 1];
    for (let py = startY; py < endY; py += cell) {
      const frac = (py - startY) / Math.max(1, endY - startY);
      const bRow = BAYER4[((py / cell) | 0) & 3];
      for (let px0 = rx; px0 < rx + rw; px0 += cell) {
        const thresh = (bRow[((px0 / cell) | 0) & 3] + 0.5) / 16;
        if (frac > thresh) {
          ctx.fillRect(px0, py, cell, cell);
        }
      }
    }
  }
}

function drawLayeredGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  r: number,
  g: number,
  b: number,
  maxAlpha: number,
  steps = 4
): void {
  for (let i = steps; i >= 1; i--) {
    const frac = i / steps;
    const alpha = (maxAlpha / steps) * (1.28 - frac * 0.54);
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      Math.round(cx),
      Math.round(cy),
      Math.max(1, Math.round(rx * frac)),
      Math.max(1, Math.round(ry * frac)),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

function drawLightCone(
  ctx: CanvasRenderingContext2D,
  topX: number,
  topY: number,
  topW: number,
  botW: number,
  height: number,
  r: number,
  g: number,
  b: number,
  maxAlpha: number
): void {
  const layers = [
    { scale: 1.0, alpha: maxAlpha * 0.24 },
    { scale: 0.78, alpha: maxAlpha * 0.34 },
    { scale: 0.54, alpha: maxAlpha * 0.46 },
    { scale: 0.3, alpha: maxAlpha * 0.58 },
  ];
  for (const l of layers) {
    const tw = (topW * l.scale) / 2;
    const bw = (botW * l.scale) / 2;
    ctx.fillStyle = `rgba(${r},${g},${b},${l.alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(Math.round(topX - tw), Math.round(topY));
    ctx.lineTo(Math.round(topX + tw), Math.round(topY));
    ctx.lineTo(Math.round(topX + bw), Math.round(topY + height));
    ctx.lineTo(Math.round(topX - bw), Math.round(topY + height));
    ctx.closePath();
    ctx.fill();
  }
}

function drawSteppedPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bgFill: string,
  borderCol: string,
  topHighlight: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = borderCol;
  ctx.fillRect(rx, ry - 1, rw, rh + 2);
  ctx.fillRect(rx - 1, ry, rw + 2, rh);
  ctx.fillStyle = bgFill;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.fillStyle = topHighlight;
  ctx.fillRect(rx + 1, ry, rw - 2, 1);
}

function drawRivetStripHiRes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  count: number,
  dx: number,
  dy: number,
  hi = '#cbd5e1',
  mid = '#64748b',
  sh = '#0f172a'
): void {
  for (let i = 0; i < count; i++) {
    const rx = Math.round(x + i * dx);
    const ry = Math.round(y + i * dy);
    pFill(ctx, rx, ry, 4, 4, sh);
    pFill(ctx, rx, ry, 3, 3, mid);
    pFill(ctx, rx, ry, 2, 2, hi);
  }
}

// ============================================================================
// Handcrafted Hi-Res 1280×720 Maritime Architectural Materials
// ============================================================================

function drawCurvedAshlarGraniteWall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseHex: string,
  brickH = 26,
  brickW = 58
): void {
  const mortar = shadeHex(baseHex, -0.44);
  const mortarLite = shadeHex(baseHex, -0.28);
  pFill(ctx, x, y, w, h, mortar);

  const rows = Math.ceil(h / brickH);
  for (let row = 0; row < rows; row++) {
    const by = y + row * brickH;
    const bh = Math.min(brickH, y + h - by);
    if (bh <= 3) continue;
    const offset = (row % 2) * Math.floor(brickW * 0.5) + ((row * 11) % 14);
    for (let bx = x - offset; bx < x + w; bx += brickW) {
      const varW = brickW + (((Math.floor(hash2d(bx, row * 7) * 5) - 2) * 4) | 0);
      const rx = Math.max(x, bx);
      const rw = Math.min(x + w, bx + varW) - rx;
      if (rw <= 6) continue;

      // Cylindrical lighthouse wall curvature shading (deeper vignette toward left/right edges)
      const cxNorm = Math.abs((rx + rw / 2 - HIRES_W / 2) / (HIRES_W / 2));
      const curveShade = -(cxNorm * cxNorm) * 0.32 - cxNorm * 0.08;
      const jitter = (hash2d(Math.floor(bx * 0.5), row * 17) - 0.5) * 0.14;
      const col = shadeHex(baseHex, curveShade + jitter);
      const hi = shadeHex(col, 0.18);
      const sh = shadeHex(col, -0.18);

      // Block body with beveled edges inside mortar channel
      pFill(ctx, rx + 2, by + 2, rw - 4, bh - 4, col);
      // Warm-lit top & left bevel
      pFill(ctx, rx + 2, by + 2, rw - 4, 2, hi);
      pFill(ctx, rx + 2, by + 2, 2, bh - 6, hi);
      // Shaded bottom & right bevel
      pFill(ctx, rx + 2, by + bh - 4, rw - 4, 2, sh);
      pFill(ctx, rx + rw - 4, by + 4, 2, bh - 6, sh);
      // Subtle weathered granite grain & chisel stipples
      const h1 = hash2d(rx + 3, by + 5);
      if (h1 > 0.35 && rw > 20 && bh > 12) {
        const sx = rx + 6 + Math.floor(h1 * (rw - 16));
        const sy = by + 6 + Math.floor(hash2d(rx, by) * (bh - 12));
        pFill(ctx, sx, sy, 6, 2, shadeHex(col, -0.12));
        pFill(ctx, sx + 2, sy - 2, 4, 2, shadeHex(col, 0.1));
      }
      // Occasional fine stone hairline crack
      if (h1 > 0.84 && rw > 28 && bh > 14) {
        const cx0 = rx + Math.floor(rw * 0.55);
        pFill(ctx, cx0, by + 4, 2, 6, mortarLite);
        pFill(ctx, cx0 + 2, by + 10, 2, 5, mortarLite);
      }
    }
  }
}

function drawWeatheredTimberPlanks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseHex: string,
  plankH = 18
): void {
  pFill(ctx, x, y, w, h, baseHex);
  const rows = Math.ceil(h / plankH);
  for (let r = 0; r < rows; r++) {
    const py = y + r * plankH;
    const ph = Math.min(plankH, y + h - py);
    if (ph <= 2) continue;
    const boardTone = (hash2d(r * 19, y) - 0.5) * 0.12;
    const col = shadeHex(baseHex, boardTone);
    const hi = shadeHex(col, 0.15);
    const sh = shadeHex(col, -0.26);
    const grain = shadeHex(col, -0.11);
    const grainHi = shadeHex(col, 0.08);

    pFill(ctx, x, py, w, ph, col);
    pFill(ctx, x, py, w, 2, hi);
    if (ph >= 4) pFill(ctx, x, py + ph - 2, w, 2, sh);

    // Rich micro-pixel wood grain lines & knots
    for (let gx = x + 8; gx < x + w - 16; gx += 34) {
      const hVal = hash2d(gx, r * 29);
      if (hVal > 0.36) {
        const len = 12 + Math.floor(hVal * 26);
        const oy = 4 + Math.floor((hVal * 100) % Math.max(2, ph - 8));
        pFill(ctx, gx, py + oy, Math.min(len, x + w - gx), 2, grain);
        if (hVal > 0.72 && oy + 2 < ph - 3) {
          pFill(ctx, gx + 4, py + oy + 2, Math.min(len - 6, x + w - gx - 4), 1, grainHi);
        }
      }
      // Occasional oval timber knot
      if (hVal > 0.9 && ph >= 12) {
        pFill(ctx, gx + 6, py + Math.floor(ph / 2) - 2, 6, 4, sh);
        pFill(ctx, gx + 8, py + Math.floor(ph / 2) - 1, 2, 2, grain);
      }
    }

    // Staggered vertical plank end-joints with twin nailheads
    for (let j = 0; j < 4; j++) {
      const jointX = x + (((r * 173 + j * 318 + 64) % Math.max(40, w - 32)) + 16);
      if (jointX < x + w - 8) {
        pFill(ctx, jointX, py + 2, 2, Math.max(1, ph - 4), sh);
        pFill(ctx, jointX + 2, py + 2, 1, Math.max(1, ph - 4), hi);
        // Recessed brass/iron nailheads on either side of seam
        if (ph >= 10) {
          pFill(ctx, jointX - 5, py + 4, 2, 2, '#1e140e');
          pFill(ctx, jointX - 5, py + ph - 6, 2, 2, '#1e140e');
          pFill(ctx, jointX + 5, py + 4, 2, 2, '#1e140e');
          pFill(ctx, jointX + 5, py + ph - 6, 2, 2, '#1e140e');
        }
      }
    }
  }
}

function drawWalnutWainscot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseHex: string,
  trimHex = '#c89b4b'
): void {
  const dark = shadeHex(baseHex, -0.32);
  const hi = shadeHex(baseHex, 0.16);
  const inner = shadeHex(baseHex, -0.1);
  pFill(ctx, x, y, w, h, baseHex);

  // Molded top chair rail & brass fillet
  pFill(ctx, x, y - 6, w, 6, shadeHex(baseHex, 0.2));
  pFill(ctx, x, y - 6, w, 2, shadeHex(trimHex, 0.25));
  pFill(ctx, x, y - 4, w, 4, trimHex);
  pFill(ctx, x, y, w, 3, dark);

  // Recessed raised panels along wall
  const panelW = 74;
  const count = Math.floor((w - 16) / panelW);
  const startX = x + Math.floor((w - count * panelW) / 2);
  for (let i = 0; i < count; i++) {
    const px0 = startX + i * panelW + 6;
    const py0 = y + 12;
    const pw = panelW - 12;
    const ph = h - 28;
    if (ph < 16) continue;
    pFill(ctx, px0, py0, pw, ph, dark);
    pFill(ctx, px0 + 3, py0 + 3, pw - 6, ph - 6, inner);
    pFill(ctx, px0 + 3, py0 + 3, pw - 6, 2, shadeHex(inner, -0.2));
    pFill(ctx, px0 + 3, py0 + ph - 5, pw - 6, 2, hi);
    // Inner raised diamond/bevel tablet
    pFill(ctx, px0 + 8, py0 + 8, pw - 16, ph - 16, baseHex);
    pFill(ctx, px0 + 8, py0 + 8, pw - 16, 2, hi);
    pFill(ctx, px0 + 8, py0 + ph - 10, pw - 16, 2, dark);
  }

  // Deep skirting baseboard
  pFill(ctx, x, y + h - 12, w, 12, dark);
  pFill(ctx, x, y + h - 12, w, 2, hi);
}

function drawRivetedIronFloor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  pFill(ctx, x, y, w, h, '#1b2430');
  // Top brass threshold bar
  pFill(ctx, x, y, w, 6, '#b88d42');
  pFill(ctx, x, y, w, 2, '#fef08a');
  pFill(ctx, x, y + 6, w, 3, '#0b1018');

  // Bolted deck plates with diamond tread pixel pattern
  const plateW = 128;
  const plateH = 40;
  for (let py = y + 10; py < y + h; py += plateH) {
    const ph = Math.min(plateH, y + h - py);
    for (let px0 = x; px0 < x + w; px0 += plateW) {
      const pw = Math.min(plateW, x + w - px0);
      const tone = (hash2d(px0, py) - 0.5) * 0.08;
      const col = shadeHex('#243040', tone);
      pFill(ctx, px0 + 2, py + 2, pw - 4, ph - 4, col);
      pFill(ctx, px0 + 2, py + 2, pw - 4, 2, '#3a4b61');
      pFill(ctx, px0 + 2, py + ph - 4, pw - 4, 2, '#101720');
      // Corner rivets
      pFill(ctx, px0 + 8, py + 6, 3, 3, '#94a3b8');
      pFill(ctx, px0 + pw - 11, py + 6, 3, 3, '#94a3b8');
      if (ph > 20) {
        pFill(ctx, px0 + 8, py + ph - 10, 3, 3, '#64748b');
        pFill(ctx, px0 + pw - 11, py + ph - 10, 3, 3, '#64748b');
      }
      // Subtle diamond tread ticks
      for (let tx = px0 + 22; tx < px0 + pw - 18; tx += 22) {
        for (let ty = py + 12; ty < py + ph - 10; ty += 14) {
          pFill(ctx, tx, ty, 6, 2, '#334155');
          pFill(ctx, tx + 2, ty + 2, 4, 2, '#131c27');
        }
      }
    }
  }
}

// ============================================================================
// Animated Brass Porthole & Arched Sea-View Windows (Native 1280×720)
// ============================================================================

function drawBrassPortholeHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  time: number,
  stormy = true
): void {
  // Deep wall socket shadow
  fillPixelEllipse(ctx, cx + 3, cy + 5, r + 15, r + 15, 'rgba(8, 12, 20, 0.55)');
  // Outer dark iron/outline ring
  fillPixelEllipse(ctx, cx, cy, r + 14, r + 14, OUTLINE);
  // Cast-brass outer flange
  fillPixelEllipse(ctx, cx, cy, r + 11, r + 11, '#8c6222');
  fillPixelEllipse(ctx, cx - 2, cy - 2, r + 9, r + 9, '#cfa24e');
  fillPixelEllipse(ctx, cx - 2, cy - 2, r + 5, r + 5, '#e8c776');
  // Recessed inner bronze lip
  fillPixelEllipse(ctx, cx, cy, r + 3, r + 3, '#4a3110');

  // Clipped stormy oceanic vista inside glass
  ctx.save();
  try {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Layered night sky with Bayer dithering
    drawBayerSkyGradient(
      ctx,
      cx - r,
      cy - r,
      r * 2,
      r + 10,
      ['#071120', '#0e223d', '#163554'],
      2
    );

    // Twinkling maritime stars
    for (let i = 0; i < 12; i++) {
      const sx = cx - r + 10 + Math.floor(hash2d(i * 19, cx) * (r * 2 - 20));
      const sy = cy - r + 8 + Math.floor(hash2d(i * 27, cy) * (r - 12));
      const tw = 0.4 + 0.6 * Math.sin(time * 2.4 + i * 1.9);
      ctx.fillStyle =
        i % 4 === 0
          ? `rgba(254, 240, 138, ${tw.toFixed(2)})`
          : `rgba(224, 242, 254, ${tw.toFixed(2)})`;
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Soft distant moonlit cloud bank
    const cloudX = cx - r + (((time * 7 + cx) % (r * 2 + 40)) - 20);
    fillPixelEllipse(ctx, cloudX, cy - 18, 28, 8, 'rgba(148, 197, 233, 0.16)');
    fillPixelEllipse(ctx, cloudX + 18, cy - 22, 20, 6, 'rgba(186, 230, 253, 0.14)');

    // Rolling multi-layer stormy ocean waves
    pFill(ctx, cx - r, cy + 4, r * 2, r, '#0b2238');
    for (let layer = 0; layer < 4; layer++) {
      const baseY = cy + 8 + layer * 10;
      const speed = stormy ? 26 + layer * 10 : 12 + layer * 5;
      const amp = stormy ? 3.5 + layer * 0.8 : 1.8;
      const col = layer % 2 === 0 ? '#0e324d' : '#134263';
      for (let wx = cx - r; wx < cx + r; wx += 4) {
        const wy = Math.round(
          baseY + Math.sin(wx * 0.08 + time * (speed * 0.1) + layer * 2.1) * amp
        );
        pFill(ctx, wx, wy, 4, r, col);
        // Crisp foamy whitecap crest pixels
        if (Math.sin(wx * 0.11 + time * (speed * 0.12) + layer) > 0.62) {
          pFill(ctx, wx, wy, 4, 2, layer < 2 ? '#7dd3fc' : '#bae6fd');
        }
      }
    }

    // Drifting translucent sea mist ribbon across glass
    const fogShift = Math.sin(time * 0.85 + cx * 0.02) * 14;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
    ctx.fillRect(Math.round(cx - r + fogShift), cy - 4, r * 2, 12);
    ctx.fillStyle = 'rgba(224, 242, 254, 0.14)';
    ctx.fillRect(Math.round(cx - r - fogShift * 0.6), cy + 2, r * 2, 8);

    // Diagonal beveled glass specular glare + condensation droplets
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(cx - r + 14, cy - r);
    ctx.lineTo(cx - r + 30, cy - r);
    ctx.lineTo(cx - r + 8, cy + r);
    ctx.lineTo(cx - r - 6, cy + r);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.fillRect(cx - r + 34, cy - r + 8, 5, r - 6);
  } finally {
    ctx.restore();
  }

  // 8 cast-brass porthole bolts & two heavy dog-latches
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const bx = Math.round(cx + Math.cos(ang) * (r + 7));
    const by = Math.round(cy + Math.sin(ang) * (r + 7));
    pFill(ctx, bx - 2, by - 2, 5, 5, '#42280c');
    pFill(ctx, bx - 1, by - 1, 3, 3, '#fef08a');
  }
  // Left hinge & right wing-nut dog clamp
  drawBevelPanel(ctx, cx - r - 16, cy - 8, 9, 16, '#b88d42', OUTLINE, 2);
  drawBevelPanel(ctx, cx + r + 8, cy - 6, 10, 12, '#cfa24e', OUTLINE, 2);
}

function drawArchedSeaWindowHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  w: number,
  h: number,
  time: number
): void {
  const r = Math.floor(w / 2);
  const archCy = topY + r;
  const botY = topY + h;

  // Outer carved oak arch surround
  fillPixelEllipse(ctx, cx, archCy, r + 12, r + 12, OUTLINE);
  pFill(ctx, cx - r - 12, archCy, (r + 12) * 2, botY - archCy + 10, OUTLINE);
  fillPixelEllipse(ctx, cx, archCy, r + 8, r + 8, '#6b4226');
  pFill(ctx, cx - r - 8, archCy, (r + 8) * 2, botY - archCy + 6, '#6b4226');
  fillPixelEllipse(ctx, cx, archCy, r + 4, r + 4, '#b88d42');
  pFill(ctx, cx - r - 4, archCy, (r + 4) * 2, botY - archCy + 2, '#b88d42');

  // Clipped moonlit ocean horizon inside arched window
  ctx.save();
  try {
    ctx.beginPath();
    ctx.arc(cx, archCy, r, Math.PI, 0, false);
    ctx.lineTo(cx + r, botY);
    ctx.lineTo(cx - r, botY);
    ctx.closePath();
    ctx.clip();

    drawBayerSkyGradient(
      ctx,
      cx - r,
      topY,
      w,
      Math.floor(h * 0.62),
      ['#091428', '#122a4a', '#1b4166'],
      2
    );
    // Soft pale moon & stars
    fillPixelEllipse(ctx, cx + 16, topY + 26, 10, 10, '#f0f9ff');
    fillPixelEllipse(ctx, cx + 20, topY + 23, 8, 8, '#122a4a');
    for (let i = 0; i < 9; i++) {
      const sx = cx - r + 8 + Math.floor(hash2d(i * 17, cx) * (w - 16));
      const sy = topY + 8 + Math.floor(hash2d(i * 23, topY) * (h * 0.45));
      const tw = 0.4 + 0.6 * Math.sin(time * 2.1 + i * 1.6);
      ctx.fillStyle = `rgba(224, 242, 254, ${tw.toFixed(2)})`;
      ctx.fillRect(sx, sy, 2, 2);
    }
    // Moonlit sea horizon
    const horizonY = topY + Math.floor(h * 0.58);
    pFill(ctx, cx - r, horizonY, w, botY - horizonY, '#0b253c');
    pFill(ctx, cx - r, horizonY, w, 6, '#143c5e');
    // Shimmering moon ripples
    for (let rw = 0; rw < 6; rw++) {
      const rx =
        cx - r + (((rw * 23 + Math.floor(time * 14)) % (w + 18)) - 9);
      const ry = horizonY + 8 + rw * 8;
      pFill(ctx, rx, ry, 18, 2, rw % 2 === 0 ? '#7dd3fc' : '#fef08a');
    }
    // Drifting mist veil
    const mistDx = Math.sin(time * 0.75 + cx) * 10;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.2)';
    ctx.fillRect(Math.round(cx - r + mistDx), horizonY - 8, w, 14);
    // Specular pane streak
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(cx - r + 10, topY + 6, 8, h - 12);
  } finally {
    ctx.restore();
  }

  // Mullion brass crossbars & deep beveled sill
  pFill(ctx, cx - 2, topY + 2, 4, h, '#5c3a1c');
  pFill(ctx, cx - 1, topY + 2, 2, h, '#c89b4b');
  pFill(ctx, cx - r, archCy + 8, w, 4, '#5c3a1c');
  pFill(ctx, cx - r, archCy + 9, w, 2, '#c89b4b');
  drawBevelPanel(ctx, cx - r - 16, botY, w + 32, 12, '#7c4d2b', OUTLINE, 2);
}

// ============================================================================
// Spiral Cast-Iron Stairway Portals (Native 1280×720)
// ============================================================================

function drawSpiralStairwayHiRes(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  direction: 'up' | 'down',
  time: number,
  hovered: boolean
): void {
  const x = side === 'left' ? 56 : 1094;
  const w = 130;
  const topY = 248;
  const botY = 528;
  const h = botY - topY;
  const cx = x + Math.floor(w / 2);

  // 1. Heavy carved granite archway surround with alternating ashlar jamb blocks
  drawBevelPanel(ctx, x - 8, topY - 10, w + 16, h + 10, '#364152', OUTLINE, 2);
  for (let jy = topY + 26; jy < botY - 8; jy += 34) {
    const jh = Math.min(30, botY - jy - 2);
    drawBevelPanel(ctx, x - 8, jy, 14, jh, jy % 68 === 0 ? '#475569' : '#3d4a5c', OUTLINE, 1);
    drawBevelPanel(ctx, x + w - 6, jy, 14, jh, jy % 68 === 0 ? '#3d4a5c' : '#475569', OUTLINE, 1);
  }
  // Beveled stone archway voussoirs fanning across the upper arch + central keystone
  const archSpan = w + 8;
  const voussoirCount = 7;
  const vw = Math.floor(archSpan / voussoirCount);
  for (let i = 0; i < voussoirCount; i++) {
    const distFromCenter = Math.abs(i - 3);
    const vx = x - 4 + i * vw;
    const vy = topY - 12 + distFromCenter * distFromCenter * 3;
    const vh = 20 + (distFromCenter === 0 ? 4 : 0);
    const vCol = distFromCenter === 0 ? '#64748b' : i % 2 === 0 ? '#4b596d' : '#3f4d61';
    drawBevelPanel(ctx, vx, vy, vw - 1, vh, vCol, OUTLINE, 2);
    pFill(ctx, vx + 3, vy + 3, vw - 7, 2, distFromCenter === 0 ? '#cbd5e1' : '#94a3b8');
  }
  // Carved granite keystone crown accent
  drawBevelPanel(ctx, cx - 14, topY - 16, 28, 22, '#5c6c82', OUTLINE, 2);
  pFill(ctx, cx - 9, topY - 12, 18, 3, '#cbd5e1');
  pFill(ctx, cx - 4, topY - 5, 8, 6, '#334155');

  // 2. Deep curved cylindrical spiral shaft interior
  pFill(ctx, x + 6, topY + 12, w - 12, h - 12, '#070b12');
  pFill(ctx, x + 10, topY + 16, w - 20, h - 16, '#0d1524');
  // Cylindrical wall curvature bands & curved mortar seams
  pFill(ctx, x + 10, topY + 16, 14, h - 16, '#09101c');
  pFill(ctx, x + w - 24, topY + 16, 14, h - 16, '#09101c');
  pFill(ctx, x + 28, topY + 16, w - 56, h - 16, '#131f33');
  for (let sy = topY + 28; sy < botY - 8; sy += 22) {
    pFill(ctx, x + 10, sy, w - 20, 2, '#1c2b40');
    pFill(ctx, x + 10, sy + 2, w - 20, 1, '#090e18');
  }
  // Upper arch shadow recess inside shaft
  pFill(ctx, x + 6, topY + 12, w - 12, 14, 'rgba(4, 7, 13, 0.72)');

  // 3. Solid central stone & wrought-iron spiral newel column
  const poleW = 20;
  const poleX = side === 'left' ? x + 20 : x + w - 40;
  // Column drop shadow on shaft wall
  pFill(ctx, side === 'left' ? poleX + poleW : poleX - 8, topY + 14, 8, h - 14, 'rgba(3, 6, 11, 0.65)');
  // Stone-and-iron core shaft
  drawBevelPanel(ctx, poleX, topY + 12, poleW, h - 12, '#475569', OUTLINE, 2);
  pFill(ctx, poleX + 3, topY + 14, 5, h - 16, '#64748b');
  pFill(ctx, poleX + 5, topY + 14, 2, h - 16, '#cbd5e1');
  pFill(ctx, poleX + poleW - 6, topY + 14, 4, h - 16, '#1e293b');
  // Forged iron collar rings around the central column
  for (let cy = topY + 40; cy < botY - 20; cy += 56) {
    drawBevelPanel(ctx, poleX - 2, cy, poleW + 4, 8, '#334155', OUTLINE, 1);
    pFill(ctx, poleX + 2, cy + 2, poleW - 4, 2, '#94a3b8');
  }
  // Solid chamfered granite base plinth
  drawBevelPanel(ctx, poleX - 6, botY - 18, poleW + 12, 18, '#526278', OUTLINE, 2);
  pFill(ctx, poleX - 3, botY - 15, poleW + 6, 2, '#cbd5e1');

  // 4. Stepped cast-iron spiral treads with dark risers, underside shadows & turned balusters
  const railPts: Array<{ x: number; y: number }> = [];
  for (let s = 0; s < 9; s++) {
    const sy = topY + 34 + s * 27;
    const curveFactor = Math.sin((s / 8) * Math.PI * 0.92 + 0.15);
    const stepW = Math.round(46 + curveFactor * 30);
    const sx = side === 'left' ? poleX + poleW - 2 : poleX - stepW + 2;

    // Deep underside shadow cast beneath each tread onto the step below
    pFill(ctx, sx + 2, sy + 14, stepW - 2, 10, 'rgba(4, 7, 13, 0.78)');
    // Dark cast-iron step riser directly below tread lip
    drawBevelPanel(ctx, sx + 1, sy + 9, stepW - 2, 11, '#1d2838', '#080c14', 1);
    pFill(ctx, sx + 4, sy + 13, stepW - 8, 2, '#111827');
    // Top beveled cast-iron tread plate with bright nosing lip
    drawBevelPanel(ctx, sx, sy, stepW, 11, '#475569', '#090e17', 2);
    pFill(ctx, sx + 3, sy + 2, stepW - 6, 2, '#cbd5e1');
    // Decorative perforated iron lattice slots across tread face
    for (let lx = sx + 8; lx < sx + stepW - 10; lx += 12) {
      pFill(ctx, lx, sy + 5, 5, 3, '#0f172a');
      pFill(ctx, lx + 1, sy + 8, 3, 1, '#64748b');
    }

    // Turned wrought-iron baluster post with brass collar rising from outer tread edge
    const postX = side === 'left' ? sx + stepW - 7 : sx + 3;
    const postTopY = sy - 26;
    pFill(ctx, postX - 1, postTopY, 6, 28, '#0c111d');
    pFill(ctx, postX, postTopY, 4, 27, '#475569');
    pFill(ctx, postX + 1, postTopY + 1, 1, 25, '#94a3b8');
    pFill(ctx, postX - 1, postTopY + 12, 6, 3, '#b88d42');
    railPts.push({ x: postX + 2, y: postTopY });
  }

  // 5. Continuous curving oak-and-brass handrail connecting all baluster posts (pure integer pixel segments!)
  for (let i = 0; i < railPts.length - 1; i++) {
    const p0 = railPts[i];
    const p1 = railPts[i + 1];
    const segSteps = Math.max(Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y), 1);
    for (let k = 0; k <= segSteps; k += 2) {
      const frac = k / segSteps;
      const rx = Math.round(p0.x + (p1.x - p0.x) * frac);
      const ry = Math.round(p0.y + (p1.y - p0.y) * frac);
      pFill(ctx, rx - 4, ry - 4, 8, 9, '#1a0e07'); // crisp dark outline
      pFill(ctx, rx - 3, ry - 3, 6, 7, '#7c4d2b'); // warm carved oak core
      pFill(ctx, rx - 3, ry - 3, 6, 2, '#d4a64a'); // polished brass top trim
      pFill(ctx, rx - 2, ry - 3, 3, 1, '#fef08a'); // specular highlight
    }
  }
  // Brass handrail finial caps at top and bottom of spiral rail
  for (const cap of [railPts[0], railPts[railPts.length - 1]]) {
    if (!cap) continue;
    drawBevelPanel(ctx, cap.x - 5, cap.y - 6, 10, 10, '#c89b4b', '#1c1008', 1);
    pFill(ctx, cap.x - 2, cap.y - 4, 3, 3, '#fef08a');
  }

  // 6. Hover highlight rim around archway
  if (hovered) {
    const rimCol = direction === 'up' ? '#7dd3fc' : '#fde047';
    drawFramedOutlineRect(ctx, x - 6, topY - 8, w + 12, h + 8, 3, rimCol);
  }

  // 7. Brass maritime bulkhead sconce beside stairwell
  const lampX = side === 'left' ? x + w - 14 : x + 14;
  const lampY = topY + 46;
  drawBevelPanel(ctx, lampX - 7, lampY - 2, 14, 18, '#b88d42', OUTLINE, 2);
  pFill(ctx, lampX - 4, lampY - 12, 8, 12, '#fef08a');
  pFill(ctx, lampX - 2, lampY - 10, 4, 8, '#ffffff');
  drawLayeredGlow(
    ctx,
    lampX,
    lampY - 4,
    hovered ? 56 : 36,
    hovered ? 48 : 30,
    direction === 'up' ? 56 : 251,
    direction === 'up' ? 189 : 191,
    direction === 'up' ? 248 : 36,
    hovered ? 0.4 : 0.24 + 0.05 * Math.sin(time * 3.1),
    4
  );
}

// ============================================================================
// Floor 1: Watchroom (一楼 · 守夜人起居室) — Native 1280×720
// ============================================================================

function paintWatchroomStatic(ctx: CanvasRenderingContext2D): void {
  // 1. Curved beveled ashlar granite lighthouse walls + warm oak wainscoting
  drawCurvedAshlarGraniteWall(ctx, 44, 76, 1192, 322, '#534d45', 26, 62);
  drawWalnutWainscot(ctx, 44, 398, 1192, 114, '#5a3b26', '#d4a64a');

  // Heavy exposed timber ceiling rafters & wall brackets
  pFill(ctx, 0, 0, HIRES_W, 80, '#241710');
  drawWeatheredTimberPlanks(ctx, 0, 0, HIRES_W, 68, '#332116', 18);
  pFill(ctx, 0, 68, HIRES_W, 12, '#1a100a');
  pFill(ctx, 0, 76, HIRES_W, 4, '#5c3a21');
  for (let bx = 76; bx < HIRES_W; bx += 168) {
    drawBevelPanel(ctx, bx, 6, 30, 74, '#4d301e', OUTLINE, 2);
    // Iron tie-strap around beam end
    pFill(ctx, bx + 2, 58, 26, 8, '#2b3440');
    pFill(ctx, bx + 6, 60, 4, 4, '#94a3b8');
    pFill(ctx, bx + 20, 60, 4, 4, '#94a3b8');
  }

  // 2. Weathered timber plank floor + richly braided oval nautical rug
  drawWeatheredTimberPlanks(ctx, 0, 512, HIRES_W, 128, '#4a2f1f', 20);
  // Subtle floor shadow under walls
  pFill(ctx, 0, 512, HIRES_W, 8, 'rgba(15, 9, 6, 0.45)');
  // Multi-ring braided ocean-navy, cream, brass & rust nautical rug (cx=640, cy=568)
  fillPixelEllipse(ctx, 640, 570, 356, 40, 'rgba(12, 8, 6, 0.42)');
  fillPixelEllipse(ctx, 640, 568, 350, 36, '#142640');
  drawPixelEllipseRing(ctx, 640, 568, 344, 34, 4, '#c89b4b');
  drawPixelEllipseRing(ctx, 640, 568, 330, 30, 5, '#1e3a5f');
  drawPixelEllipseRing(ctx, 640, 568, 310, 26, 3, '#e2d4b7');
  drawPixelEllipseRing(ctx, 640, 568, 294, 22, 4, '#9a3412');
  drawPixelEllipseRing(ctx, 640, 568, 272, 18, 3, '#38bdf8');
  // Braided stitch texture dots around rug bands
  for (let a = 0; a < 36; a++) {
    const ang = (a / 36) * Math.PI * 2;
    const rx = Math.round(640 + Math.cos(ang) * 336);
    const ry = Math.round(568 + Math.sin(ang) * 32);
    pFill(ctx, rx, ry, 3, 2, '#fef08a');
  }

  // 3. Left Cast-Iron Potbelly Stove, Brick Hearth Pad, Firewood Basket & Copper Kettle (shifted left to x = 78..210 to give clear wall room for the 1F storm hatch at x≈252)
  // Stone hearth pad on floor
  drawBevelPanel(ctx, 64, 502, 152, 26, '#3b414c', OUTLINE, 2);
  for (let hx = 74; hx < 208; hx += 24) {
    pFill(ctx, hx, 506, 2, 18, '#1e242c');
  }
  // Stacked firewood logs beside stove (x = 46..84)
  drawBevelPanel(ctx, 46, 468, 38, 42, '#5c3a21', OUTLINE, 2);
  for (const [lx, ly] of [
    [56, 474],
    [70, 474],
    [63, 464],
    [56, 486],
    [70, 486],
  ]) {
    fillPixelEllipse(ctx, lx, ly, 7, 5, '#3d2412');
    fillPixelEllipse(ctx, lx, ly, 5, 3, '#d6b286');
    pFill(ctx, lx - 1, ly - 1, 2, 2, '#78492a');
  }
  // Cast-iron stovepipe with damper collars up to ceiling
  drawBevelPanel(ctx, 132, 78, 28, 268, '#262f3b', OUTLINE, 2);
  pFill(ctx, 138, 80, 6, 264, '#475569');
  pFill(ctx, 150, 80, 4, 264, '#151b24');
  for (const cy of [146, 226, 304]) {
    drawBevelPanel(ctx, 128, cy, 36, 10, '#3e4a59', OUTLINE, 2);
  }
  // Potbelly stove legs, ash tray, ribbed cast-iron belly & top burner plate
  drawBevelPanel(ctx, 94, 492, 16, 20, '#1c222b', OUTLINE, 2);
  drawBevelPanel(ctx, 182, 492, 16, 20, '#1c222b', OUTLINE, 2);
  drawBevelPanel(ctx, 84, 352, 124, 146, '#232a35', OUTLINE, 2);
  pFill(ctx, 92, 360, 12, 130, '#3a4554'); // metallic left sheen
  // Ribbed cast-iron belly bands & brass trim rail
  drawBevelPanel(ctx, 76, 344, 140, 14, '#394352', OUTLINE, 2);
  drawBevelPanel(ctx, 78, 390, 136, 10, '#343e4d', OUTLINE, 2);
  drawBevelPanel(ctx, 78, 478, 136, 14, '#343e4d', OUTLINE, 2);
  pFill(ctx, 86, 394, 120, 2, '#b88d42');
  // Recessed firebox frame (flames drawn dynamically!)
  drawBevelPanel(ctx, 110, 412, 72, 54, '#14171d', OUTLINE, 2);

  // Polished Copper Tea Kettle resting on stove top
  drawBevelPanel(ctx, 120, 310, 48, 34, '#c27130', OUTLINE, 2);
  pFill(ctx, 126, 316, 10, 22, '#f0b265'); // bright copper highlight
  pFill(ctx, 152, 316, 10, 22, '#8c4819');
  drawBevelPanel(ctx, 128, 302, 32, 10, '#d9893e', OUTLINE, 2);
  pFill(ctx, 140, 296, 8, 6, '#3b2416'); // wooden lid knob
  // Kettle curved brass handle & pouring spout
  drawPixelLine(ctx, 128, 308, 128, 292, '#4a3110', 4);
  drawPixelLine(ctx, 128, 292, 160, 292, '#4a3110', 4);
  drawPixelLine(ctx, 160, 292, 160, 308, '#4a3110', 4);
  drawPixelLine(ctx, 166, 328, 182, 312, '#c27130', 6);
  drawPixelLine(ctx, 167, 326, 181, 312, '#f0b265', 2);

  // 4. Oak Coat Rack, Hanging Yellow Rain Slicker, Sou'wester Hat & Wall Lifebuoy Ring (x = 300..404)
  // Red-and-white maritime lifebuoy ring hung on granite wall at (334, 290)
  fillPixelEllipse(ctx, 334, 290, 32, 32, OUTLINE);
  fillPixelEllipse(ctx, 334, 290, 29, 29, '#f1f5f9');
  // Four crimson quadrant bands
  pFill(ctx, 326, 261, 16, 14, '#dc2626');
  pFill(ctx, 326, 305, 16, 14, '#dc2626');
  pFill(ctx, 305, 282, 14, 16, '#dc2626');
  pFill(ctx, 349, 282, 14, 16, '#dc2626');
  fillPixelEllipse(ctx, 334, 290, 15, 15, OUTLINE);
  fillPixelEllipse(ctx, 334, 290, 13, 13, '#4e4841'); // wall showing through hole
  // Hemp grab-rope loops around lifebuoy
  drawPixelEllipseRing(ctx, 334, 290, 31, 31, 2, '#d6b286');

  // Turned oak coat rack stand
  drawBevelPanel(ctx, 328, 304, 12, 206, '#5e3b22', OUTLINE, 2);
  drawBevelPanel(ctx, 308, 502, 52, 12, '#3d2415', OUTLINE, 2);
  drawBevelPanel(ctx, 304, 322, 60, 8, '#7c4e2d', OUTLINE, 2);
  // Yellow Sou'wester Mariner Hat on top peg
  drawBevelPanel(ctx, 312, 284, 44, 26, '#eab308', OUTLINE, 2);
  pFill(ctx, 318, 288, 12, 16, '#fef08a');
  drawBevelPanel(ctx, 302, 304, 64, 10, '#ca8a04', OUTLINE, 2);
  // Hanging Yellow Rain Slicker with lapel, pockets & toggle buttons
  drawBevelPanel(ctx, 306, 330, 56, 118, '#facc15', OUTLINE, 2);
  pFill(ctx, 312, 336, 10, 104, '#fef08a');
  pFill(ctx, 348, 336, 10, 104, '#ca8a04');
  pFill(ctx, 332, 334, 5, 110, '#a16207'); // storm placket
  drawBevelPanel(ctx, 314, 396, 15, 22, '#eab308', '#854d0e', 2); // left pocket
  drawBevelPanel(ctx, 339, 396, 15, 22, '#eab308', '#854d0e', 2); // right pocket
  for (let by = 348; by <= 416; by += 20) {
    pFill(ctx, 328, by, 7, 5, '#1e293b');
    pFill(ctx, 329, by + 1, 3, 2, '#94a3b8');
  }

  // 5. Framed Lighthouse Blueprint / Vintage Anchor Plaque between portholes (x = 486..654)
  drawBevelPanel(ctx, 508, 188, 134, 96, '#5c3a21', OUTLINE, 2);
  pFill(ctx, 516, 196, 118, 80, '#1b365d');
  // Crisp cyan architectural lighthouse sketch lines
  drawFramedOutlineRect(ctx, 522, 202, 106, 68, 2, '#60a5fa');
  pFill(ctx, 568, 212, 14, 48, '#93c5fd');
  pFill(ctx, 562, 252, 26, 10, '#93c5fd');
  pFill(ctx, 564, 210, 22, 6, '#fef08a');
  drawPixelLine(ctx, 532, 232, 558, 232, '#60a5fa', 2);
  drawPixelLine(ctx, 592, 226, 618, 226, '#60a5fa', 2);
  drawPixelLine(ctx, 592, 240, 614, 240, '#60a5fa', 2);

  // 6. Right-Center Beveled Oak Watch Desk, Brass Ship Bell & Old Duty Logbook (Clue #1 at logical x=418 -> 836)
  // Wall-mounted polished brass ship bell above desk
  drawBevelPanel(ctx, 816, 294, 40, 10, '#5c3a21', OUTLINE, 2);
  drawBevelPanel(ctx, 822, 304, 28, 8, '#b88d42', OUTLINE, 2);
  drawBevelPanel(ctx, 818, 312, 36, 30, '#d97706', OUTLINE, 2);
  pFill(ctx, 824, 316, 10, 22, '#fde047');
  drawBevelPanel(ctx, 812, 336, 48, 10, '#f59e0b', OUTLINE, 2);
  pFill(ctx, 834, 346, 4, 22, '#d6b286'); // braided bell lanyard
  pFill(ctx, 832, 364, 8, 8, '#b45309'); // monkey-fist knot

  // Beveled oak watch desk with recessed drawer & brass pulls (x = 724..964)
  drawBevelPanel(ctx, 738, 438, 18, 76, '#4a2e1a', OUTLINE, 2);
  drawBevelPanel(ctx, 932, 438, 18, 76, '#4a2e1a', OUTLINE, 2);
  // Under-desk drawer apron
  drawBevelPanel(ctx, 756, 440, 176, 30, '#5e3b22', OUTLINE, 2);
  drawBevelPanel(ctx, 768, 446, 70, 18, '#6e4527', '#3b2414', 2);
  drawBevelPanel(ctx, 850, 446, 70, 18, '#6e4527', '#3b2414', 2);
  pFill(ctx, 798, 453, 10, 4, '#fbbf24');
  pFill(ctx, 880, 453, 10, 4, '#fbbf24');
  // Thick beveled desktop slab
  drawBevelPanel(ctx, 724, 420, 240, 20, '#7e5231', OUTLINE, 2);
  pFill(ctx, 730, 424, 228, 3, '#a8744a');

  // Open Leather-Bound Old Bell-Log Book on Desk (centered at x = 836)
  drawBevelPanel(ctx, 790, 396, 92, 26, '#713212', OUTLINE, 2);
  pFill(ctx, 796, 399, 38, 19, '#fef3c7'); // left cream page
  pFill(ctx, 838, 399, 38, 19, '#fde68a'); // right parchment page
  pFill(ctx, 834, 399, 4, 20, '#92400e'); // center binding crease
  // Ink text lines & red bookmark ribbon
  for (let ly = 403; ly <= 413; ly += 4) {
    pFill(ctx, 801, ly, 28, 2, '#78350f');
    pFill(ctx, 843, ly, 26, 2, ly === 407 ? '#b91c1c' : '#78350f');
  }
  pFill(ctx, 834, 419, 4, 10, '#dc2626'); // dangling ribbon

  // Blue-striped maritime ceramic tea mug (left of book)
  drawBevelPanel(ctx, 752, 396, 22, 24, '#e2e8f0', OUTLINE, 2);
  pFill(ctx, 756, 402, 14, 4, '#0284c7');
  pFill(ctx, 756, 410, 14, 3, '#0284c7');
  drawBevelPanel(ctx, 772, 402, 8, 12, '#cbd5e1', OUTLINE, 2);

  // Brass Desk Oil Lamp base (right of book, flame animated dynamically!)
  drawBevelPanel(ctx, 902, 404, 30, 16, '#b88d42', OUTLINE, 2);
  drawBevelPanel(ctx, 908, 392, 18, 14, '#d4a64a', OUTLINE, 2);
  drawBevelPanel(ctx, 908, 368, 18, 24, '#bae6fd', OUTLINE, 2); // glass chimney
  pFill(ctx, 912, 372, 4, 16, '#ffffff');
}

function drawWatchroomFloorHiRes(
  ctx: CanvasRenderingContext2D,
  state: LighthouseRenderState,
  isHd = false
): void {
  const t = state.time;

  if (!isHd) {
    // 1. Two thick brass portholes with animated stormy rolling sea waves & sea mist
    drawBrassPortholeHiRes(ctx, 368, 236, 48, t, true);
    drawBrassPortholeHiRes(ctx, 912, 236, 48, t, true);

    // 2. Hanging Driftwood Ceiling Lantern (gentle nautical sway)
    const sway = Math.round(Math.sin(t * 1.4) * 3);
    const lx = 574 + sway;
    pFill(ctx, 574, 76, 4, 46, '#94a3b8');
    drawBevelPanel(ctx, lx - 44, 118, 88, 14, '#7c5333', OUTLINE, 2);
    drawBevelPanel(ctx, lx - 18, 132, 36, 42, '#334155', OUTLINE, 2);
    const flicker = 0.9 + 0.1 * Math.sin(t * 6.8);
    pFill(ctx, lx - 12, 138, 24, 28, '#fef08a');
    pFill(ctx, lx - 6, 142, 12, 18, '#ffffff');
    drawLightCone(ctx, lx, 174, 44, 400, 344, 253, 210, 118, 0.2 * flicker);
    drawLayeredGlow(ctx, lx, 154, 74, 56, 251, 191, 36, 0.34 * flicker, 4);

    // 3. Dancing Potbelly Stove Embers & Rising Sparks
    const hearthPulse = 0.84 + 0.16 * Math.sin(t * 7.8);
    const f1 = Math.round(Math.sin(t * 12) * 3);
    const f2 = Math.round(Math.cos(t * 15) * 3);
    pFill(ctx, 118, 424, 56, 34, '#7c2d12');
    pFill(ctx, 122, 430 + f1, 48, 26 - f1, '#ea580c');
    pFill(ctx, 130, 436 + f2, 32, 18 - f2, '#facc15');
    pFill(ctx, 138, 442, 16, 10, '#fef9c3');
    // Cast-iron firebox grate bars over embers
    for (let gx = 124; gx <= 166; gx += 12) {
      pFill(ctx, gx, 418, 4, 44, '#1c222b');
    }
    // Tiny rising ember sparks
    for (let sp = 0; sp < 4; sp++) {
      const life = (t * 1.1 + sp * 0.25) % 1;
      const sx = 130 + sp * 10 + Math.round(Math.sin(life * 8 + sp) * 4);
      const sy = Math.round(452 - life * 32);
      ctx.fillStyle = `rgba(254, 240, 138, ${(Math.sin(life * Math.PI) * 0.9).toFixed(2)})`;
      ctx.fillRect(sx, sy, 3, 3);
    }
    drawLayeredGlow(ctx, 146, 442, 108, 76, 249, 115, 22, 0.34 * hearthPulse, 4);

    // 4. Rising Curling Steam Puffs from Copper Tea Kettle Spout
    for (let p = 0; p < 5; p++) {
      const life = (t * 0.65 + p * 0.2) % 1;
      const sx = Math.round(182 + Math.sin(life * 6 + p * 1.4) * 10);
      const sy = Math.round(308 - life * 76);
      const alpha = Math.sin(life * Math.PI) * 0.56;
      ctx.fillStyle = `rgba(241, 245, 249, ${alpha.toFixed(2)})`;
      const sz = Math.round(6 + life * 8);
      ctx.fillRect(sx, sy, sz, Math.max(4, Math.round(sz * 0.7)));
      ctx.fillRect(sx + 4, sy - 4, Math.max(4, sz - 2), Math.max(3, Math.round(sz * 0.6)));
    }
  } else {
    // Subtle flickering embers & warm glow aligned to HD Watchroom right-side cast-iron stove (hi-res cx=978, y=506)
    const hearthPulse = 0.84 + 0.16 * Math.sin(t * 7.8);
    drawLayeredGlow(ctx, 978, 506, 84, 58, 249, 115, 22, 0.28 * hearthPulse, 3);
    for (let sp = 0; sp < 4; sp++) {
      const life = (t * 1.1 + sp * 0.25) % 1;
      const sx = 964 + sp * 9 + Math.round(Math.sin(life * 8 + sp) * 4);
      const sy = Math.round(510 - life * 32);
      ctx.fillStyle = `rgba(254, 240, 138, ${(Math.sin(life * Math.PI) * 0.85).toFixed(2)})`;
      ctx.fillRect(sx, sy, 3, 3);
    }

    // Open 1998 watch logbook resting cleanly on the real HD wooden crates (hi-res x=700..772, y=452..478)
    const logPulse = 0.78 + 0.22 * Math.sin(t * 4.1);
    drawLayeredGlow(ctx, 736, 466, 46 * logPulse, 26 * logPulse, 253, 224, 71, 0.26, 3);
    drawBevelPanel(ctx, 704, 454, 32, 20, '#fef3c7', OUTLINE, 2);
    drawBevelPanel(ctx, 736, 454, 32, 20, '#fde68a', OUTLINE, 2);
    pFill(ctx, 735, 456, 2, 16, '#92400e');
    pFill(ctx, 710, 460, 20, 2, '#92400e');
    pFill(ctx, 742, 460, 20, 2, '#991b1b');

    // Taboo Trap ① (`lighthouse_sea_hatch`): Eerie weeping abyssal sea-fog seeping from the real HD left storm door (hi-res x=116..276, y=312..576)
    const hatchArmed = state.symphonyProgress < 0.5;
    const fogStrength = clamp01(1 - state.symphonyProgress * 1.6);
    const hx = 196;
    const hy = 446;
    if (hatchArmed && fogStrength > 0.05) {
      const seamPulse = 0.55 + 0.45 * Math.sin(t * 3.8);
      drawLayeredGlow(ctx, hx, hy + 18, 66, 92, 16, 185, 129, 0.16 * seamPulse * fogStrength, 3);
      for (let f = 0; f < 5; f++) {
        const life = (t * 0.48 + f * 0.2) % 1;
        const fx = Math.round(hx - 44 + f * 22 + Math.sin(life * 5 + f) * 7);
        const fy = Math.round(542 + life * 36);
        const fa = Math.sin(life * Math.PI) * 0.46 * fogStrength;
        ctx.fillStyle =
          f % 2 === 0
            ? `rgba(6, 78, 59, ${fa.toFixed(2)})`
            : `rgba(16, 185, 129, ${(fa * 0.65).toFixed(2)})`;
        const fw = Math.round(16 + life * 18);
        ctx.fillRect(fx - Math.floor(fw / 2), fy, fw, 6);
      }
      const tremble = Math.sin(t * 9.5) > 0.72 ? Math.round(Math.sin(t * 42) * 1.5) : 0;
      drawPixelEllipseRing(ctx, hx + tremble, hy, 14, 14, 3, '#64748b');
      drawPixelLine(ctx, hx - 12 + tremble, hy, hx + 12 + tremble, hy, '#94a3b8', 3);
      drawPixelLine(ctx, hx + tremble, hy - 12, hx + tremble, hy + 12, '#94a3b8', 3);
    }
    return;
  }

  // 4b. Taboo Trap ① (`lighthouse_sea_hatch` — 一楼锈蚀迎海泄水铁门) at logical (126, 196) -> hi-res (252, 392)
  {
    const hx = 252;
    const hy = 392;
    const hr = 36;
    const hatchArmed = state.symphonyProgress < 0.5;
    const fogStrength = clamp01(1 - state.symphonyProgress * 1.6);

    // Damp granite shadow ring & iron bulkhead flange
    fillPixelEllipse(ctx, hx + 2, hy + 4, hr + 9, hr + 9, 'rgba(6, 12, 16, 0.62)');
    fillPixelEllipse(ctx, hx, hy, hr + 7, hr + 7, OUTLINE);
    fillPixelEllipse(ctx, hx, hy, hr + 4, hr + 4, '#27313d');
    drawPixelEllipseRing(ctx, hx, hy, hr + 3, hr + 3, 3, '#475569');

    // Heavy rusted cast-iron circular storm hatch door face
    fillPixelEllipse(ctx, hx, hy, hr - 2, hr - 2, '#1c2530');
    fillPixelEllipse(ctx, hx - 2, hy - 2, hr - 5, hr - 5, '#2b3644');
    // Corroded salt-rust & dark barnacle patches around perimeter
    pFill(ctx, hx - 22, hy + 10, 14, 10, '#7c2d12');
    pFill(ctx, hx + 8, hy - 22, 12, 8, '#9a3412');
    pFill(ctx, hx - 14, hy - 18, 10, 6, '#5c2410');
    pFill(ctx, hx + 12, hy + 12, 11, 9, '#451a03');
    // Recessed cross ribs & rusted dog-clamp latches
    pFill(ctx, hx - hr + 6, hy - 2, (hr - 6) * 2, 4, '#141b24');
    pFill(ctx, hx - 2, hy - hr + 6, 4, (hr - 6) * 2, '#141b24');
    drawBevelPanel(ctx, hx - hr - 8, hy - 8, 10, 16, '#5c2d16', OUTLINE, 2);
    drawBevelPanel(ctx, hx + hr - 2, hy - 7, 10, 14, '#7c2d12', OUTLINE, 2);

    // 8 corroded perimeter iron bolts
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const bx = Math.round(hx + Math.cos(ang) * (hr + 1));
      const by = Math.round(hy + Math.sin(ang) * (hr + 1));
      pFill(ctx, bx - 2, by - 2, 5, 5, '#0f172a');
      pFill(ctx, bx - 1, by - 1, 3, 3, i % 3 === 0 ? '#b45309' : '#94a3b8');
    }

    // Central spoked iron dog-wheel (trembles subtly while abyssal tide pushes outside!)
    const tremble = hatchArmed && Math.sin(t * 9.5) > 0.72 ? Math.round(Math.sin(t * 42) * 1.5) : 0;
    const wx = hx + tremble;
    const wy = hy;
    drawPixelEllipseRing(ctx, wx, wy, 15, 15, 4, OUTLINE);
    drawPixelEllipseRing(ctx, wx, wy, 14, 14, 3, '#64748b');
    drawPixelLine(ctx, wx - 13, wy, wx + 13, wy, '#94a3b8', 3);
    drawPixelLine(ctx, wx, wy - 13, wx, wy + 13, '#94a3b8', 3);
    fillPixelEllipse(ctx, wx, wy, 5, 5, '#475569');
    pFill(ctx, wx - 2, wy - 2, 3, 3, '#cbd5e1');

    // Eerie weeping dark sea-fog & abyssal teal seam glow while lantern is out
    if (hatchArmed && fogStrength > 0.05) {
      const seamPulse = 0.55 + 0.45 * Math.sin(t * 3.8);
      drawPixelEllipseRing(
        ctx,
        hx,
        hy,
        hr - 1,
        hr - 1,
        2,
        `rgba(16, 185, 129, ${(0.34 * seamPulse * fogStrength).toFixed(2)})`
      );
      drawLayeredGlow(
        ctx,
        hx,
        hy + 8,
        46,
        36,
        16,
        185,
        129,
        0.16 * seamPulse * fogStrength,
        3
      );
      // Curling dark sea-fog tendrils weeping out of bottom iron seam
      for (let f = 0; f < 5; f++) {
        const life = (t * 0.48 + f * 0.2) % 1;
        const fx = Math.round(hx - 24 + f * 12 + Math.sin(life * 5 + f) * 7);
        const fy = Math.round(hy + hr - 2 + life * 44);
        const fa = Math.sin(life * Math.PI) * 0.46 * fogStrength;
        ctx.fillStyle =
          f % 2 === 0
            ? `rgba(6, 78, 59, ${fa.toFixed(2)})`
            : `rgba(16, 185, 129, ${(fa * 0.65).toFixed(2)})`;
        const fw = Math.round(14 + life * 16);
        ctx.fillRect(fx - Math.floor(fw / 2), fy, fw, 6);
        ctx.fillRect(fx - Math.floor(fw / 3), fy + 4, Math.floor((fw * 2) / 3), 4);
      }
      // Dripping black seawater droplets falling down wall below hatch
      const dropY = hy + hr + 6 + Math.round(((t * 38) % 68));
      pFill(ctx, hx - 10, dropY, 3, 6, 'rgba(15, 118, 110, 0.72)');
      pFill(ctx, hx + 14, hy + hr + 6 + Math.round(((t * 32 + 28) % 68)), 2, 5, 'rgba(15, 23, 42, 0.78)');
    }
  }

  // 5. Watch Desk Brass Oil Lamp Warm Glow (skip procedural stair cage when HD backdrop already paints spiral stairs!)
  if (!isHd) {
    const deskFlicker = 0.9 + 0.1 * Math.sin(t * 8.4 + 1.1);
    pFill(ctx, 914, 378, 6, 10, '#fef08a');
    pFill(ctx, 916, 380, 2, 6, '#ffffff');
    drawLayeredGlow(ctx, 917, 382, 54, 44, 251, 191, 36, 0.28 * deskFlicker, 4);

    // 6. Right Spiral Stairway Up to 2F
    drawSpiralStairwayHiRes(ctx, 'right', 'up', t, state.hoveredHotspotId === 'stairs_up');
  }
}

// ============================================================================
// Floor 2: Logroom / Chart Archive (二楼 · 航海日志室) — Native 1280×720
// ============================================================================

function paintLogroomStatic(ctx: CanvasRenderingContext2D): void {
  // 1. Deep slate-granite masonry upper wall + rich walnut & navy wainscoting + pilasters
  drawCurvedAshlarGraniteWall(ctx, 44, 76, 1192, 316, '#364659', 26, 62);
  drawWalnutWainscot(ctx, 44, 392, 1192, 120, '#3e271a', '#cfa24e');

  // Walnut vertical architectural pilasters framing the chart wall
  for (const px0 of [200, 412, 868, 1066]) {
    drawBevelPanel(ctx, px0, 78, 20, 314, '#4e3120', OUTLINE, 2);
    pFill(ctx, px0 + 4, 82, 4, 306, '#6e4730');
    drawBevelPanel(ctx, px0 - 4, 78, 28, 12, '#c89b4b', OUTLINE, 2);
    drawBevelPanel(ctx, px0 - 4, 378, 28, 14, '#c89b4b', OUTLINE, 2);
  }

  // Coffered dark-walnut ceiling & cornice
  pFill(ctx, 0, 0, HIRES_W, 80, '#18212e');
  drawWeatheredTimberPlanks(ctx, 0, 0, HIRES_W, 68, '#2b1c14', 18);
  pFill(ctx, 0, 68, HIRES_W, 8, '#130c09');
  pFill(ctx, 0, 74, HIRES_W, 4, '#c89b4b');

  // 2. Polished dark-oak plank floor + nautical archive runner rug
  drawWeatheredTimberPlanks(ctx, 0, 512, HIRES_W, 128, '#38251a', 18);
  pFill(ctx, 0, 512, HIRES_W, 8, 'rgba(10, 12, 18, 0.45)');
  // Rectangular maritime runner carpet centered along walking deck
  drawBevelPanel(ctx, 210, 540, 860, 56, '#1e3a5f', '#0f172a', 2);
  drawFramedOutlineRect(ctx, 218, 546, 844, 44, 3, '#c89b4b');
  drawFramedOutlineRect(ctx, 226, 552, 828, 32, 2, '#38bdf8');
  for (let rx = 256; rx < 1030; rx += 64) {
    pFill(ctx, rx, 564, 12, 8, '#d4a64a');
    pFill(ctx, rx + 4, 566, 4, 4, '#fef08a');
  }

  // 3. Framed Giant Vintage Parchment Nautical Chart (x = 524..768, y = 138..296)
  drawBevelPanel(ctx, 524, 138, 244, 158, '#5c3820', OUTLINE, 2);
  drawBevelPanel(ctx, 534, 148, 224, 138, '#e8d8b9', '#3d2414', 2);
  // Hand-drawn archipelago landmass & azure tidal sea on chart
  pFill(ctx, 540, 154, 212, 126, '#c7d9e0');
  pFill(ctx, 544, 160, 72, 96, '#c9b382');
  pFill(ctx, 616, 184, 30, 50, '#c9b382');
  pFill(ctx, 548, 166, 62, 82, '#dac698');
  // Compass rose in upper-right sea quadrant
  const crx = 716;
  const cry = 186;
  drawPixelEllipseRing(ctx, crx, cry, 16, 16, 2, '#78350f');
  drawPixelLine(ctx, crx, cry - 20, crx, cry + 20, '#92400e', 2);
  drawPixelLine(ctx, crx - 20, cry, crx + 20, cry, '#92400e', 2);
  pFill(ctx, crx - 3, cry - 3, 6, 6, '#dc2626');
  // Bathymetric sea wave lines & red-dotted 1998 mist-tide shipping lane
  for (let wy = 178; wy <= 258; wy += 24) {
    pFill(ctx, 650, wy, 48, 2, '#6495b5');
  }
  for (let d = 0; d < 8; d++) {
    pFill(ctx, 620 + d * 15, 260 - d * 10, 7, 4, '#dc2626');
  }
  // Tiny lighthouse pin marker on coastline
  pFill(ctx, 610, 220, 6, 10, '#b91c1c');
  pFill(ctx, 610, 216, 6, 4, '#fef08a');

  // 4. Vintage Brass Wall Barometer (left of map, cx = 468, cy = 216; needle animated!)
  fillPixelEllipse(ctx, 468, 216, 36, 36, OUTLINE);
  fillPixelEllipse(ctx, 468, 216, 32, 32, '#b88d42');
  fillPixelEllipse(ctx, 466, 214, 28, 28, '#e6c26e');
  fillPixelEllipse(ctx, 468, 216, 23, 23, '#fefce8');
  // Tick marks around barometer dial
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    pFill(
      ctx,
      Math.round(468 + Math.cos(a) * 18) - 1,
      Math.round(216 + Math.sin(a) * 18) - 1,
      2,
      2,
      '#334155'
    );
  }

  // 5. Carved Mahogany Ship-Wheel Wall Ornament (right of map, cx = 816, cy = 216)
  drawPixelEllipseRing(ctx, 816, 216, 28, 28, 6, '#5c3317');
  drawPixelEllipseRing(ctx, 816, 216, 26, 26, 2, '#9c5a2c');
  for (let sp = 0; sp < 8; sp++) {
    const a = (sp * Math.PI) / 4;
    const x1 = 816 + Math.cos(a) * 38;
    const y1 = 216 + Math.sin(a) * 38;
    drawPixelLine(ctx, 816, 216, x1, y1, '#6e3f1d', 4);
    pFill(ctx, Math.round(x1) - 2, Math.round(y1) - 2, 5, 5, '#c89b4b');
  }
  fillPixelEllipse(ctx, 816, 216, 9, 9, '#b88d42');
  fillPixelEllipse(ctx, 816, 216, 4, 4, '#fef08a');

  // 6. Wide Beveled Oak Chart Table (Clue #2 `mist_tide_1998` at logical x=204 -> 408)
  // Turned legs & cross-stretcher bar
  drawBevelPanel(ctx, 290, 434, 18, 82, '#452815', OUTLINE, 2);
  drawBevelPanel(ctx, 514, 434, 18, 82, '#452815', OUTLINE, 2);
  drawBevelPanel(ctx, 308, 490, 206, 10, '#3b2111', OUTLINE, 2);
  // Wide tabletop slab (x = 272..548)
  drawBevelPanel(ctx, 272, 412, 276, 24, '#6e4527', OUTLINE, 2);
  pFill(ctx, 278, 416, 264, 3, '#9a6840');
  // Spread parchment nautical chart sheet overhanging slightly
  drawBevelPanel(ctx, 294, 404, 216, 12, '#efe3c6', '#6b4c2a', 2);
  // Rolled map tubes tied with crimson ribbons on left end
  drawBevelPanel(ctx, 286, 386, 56, 18, '#e8d8b9', OUTLINE, 2);
  pFill(ctx, 310, 388, 6, 14, '#b91c1c');
  drawBevelPanel(ctx, 292, 372, 46, 14, '#dfd0ae', OUTLINE, 2);
  pFill(ctx, 312, 374, 6, 10, '#1d4ed8');
  // Open 1998 Deep-Blue Mist-Tide Logbook centered at x = 408
  drawBevelPanel(ctx, 362, 384, 96, 28, '#1e3a8a', OUTLINE, 2);
  pFill(ctx, 368, 388, 40, 20, '#fef3c7');
  pFill(ctx, 412, 388, 40, 20, '#fef9c3');
  pFill(ctx, 408, 388, 4, 22, '#1e293b');
  for (let ly = 392; ly <= 402; ly += 4) {
    pFill(ctx, 373, ly, 30, 2, '#1e3a8a');
    pFill(ctx, 417, ly, 28, 2, ly === 396 ? '#dc2626' : '#475569');
  }
  // Brass compass dividers & optical magnifier on right end of table
  drawPixelLine(ctx, 474, 390, 466, 408, '#d4a64a', 3);
  drawPixelLine(ctx, 474, 390, 484, 408, '#d4a64a', 3);
  pFill(ctx, 472, 387, 5, 5, '#fef08a');
  drawBevelPanel(ctx, 496, 394, 28, 16, '#fbbf24', OUTLINE, 2);
  pFill(ctx, 500, 398, 20, 8, '#bae6fd');
  pFill(ctx, 502, 399, 6, 3, '#ffffff');

  // 7. Tall Glass-Fronted Mahogany Specimen & Sea-Glass Mail Bottle Cabinet (Clue #3 at logical x=454 -> 908)
  drawBevelPanel(ctx, 818, 294, 180, 220, '#5c341d', OUTLINE, 2);
  // Ornate crown pediment atop cabinet
  drawBevelPanel(ctx, 810, 280, 196, 16, '#6e3f23', OUTLINE, 2);
  pFill(ctx, 818, 284, 180, 3, '#c89b4b');
  // Recessed cabinet interior backing
  pFill(ctx, 830, 308, 156, 188, '#29170d');
  // Stacked leather archival logbooks on top of cabinet
  drawBevelPanel(ctx, 832, 260, 46, 20, '#7f1d1d', OUTLINE, 2);
  drawBevelPanel(ctx, 882, 264, 52, 16, '#1e3a5f', OUTLINE, 2);
  pFill(ctx, 838, 268, 34, 3, '#fbbf24');
  pFill(ctx, 888, 270, 40, 3, '#e2e8f0');

  // 3 Interior shelves with 12 glowing sea-glass mail bottles + corked scrolls
  const bottleColors = ['#22d3ee', '#34d399', '#38bdf8', '#2dd4bf', '#67e8f9', '#a5f3fc'];
  for (let row = 0; row < 3; row++) {
    const shelfY = 362 + row * 58;
    drawBevelPanel(ctx, 828, shelfY, 160, 10, '#4e2c18', OUTLINE, 2);
    for (let col = 0; col < 4; col++) {
      const bx = 844 + col * 34;
      const by = shelfY - 40;
      const bCol = bottleColors[(row * 4 + col) % bottleColors.length];
      // Cork stopper & narrow glass neck
      pFill(ctx, bx + 6, by, 8, 8, '#92400e');
      pFill(ctx, bx + 8, by + 1, 3, 5, '#d97706');
      drawBevelPanel(ctx, bx + 4, by + 7, 12, 8, bCol, OUTLINE, 2);
      // Rounded bottle body
      drawBevelPanel(ctx, bx, by + 14, 20, 26, bCol, OUTLINE, 2);
      // Rolled letter & crimson wax dot inside bottle
      pFill(ctx, bx + 6, by + 19, 7, 15, '#fef9c3');
      pFill(ctx, bx + 8, by + 24, 3, 3, '#dc2626');
      // Crisp specular glass shine
      pFill(ctx, bx + 3, by + 17, 2, 16, '#ffffff');
    }
  }
  // Glass-front cabinet door mullions & subtle diagonal glass sheen
  pFill(ctx, 906, 308, 4, 188, '#6e3f23');
  pFill(ctx, 898, 404, 5, 12, '#fbbf24'); // brass cabinet pull
  pFill(ctx, 913, 404, 5, 12, '#fbbf24');
  ctx.fillStyle = 'rgba(224, 242, 254, 0.08)';
  ctx.beginPath();
  ctx.moveTo(834, 310);
  ctx.lineTo(862, 310);
  ctx.lineTo(834, 420);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(914, 310);
  ctx.lineTo(944, 310);
  ctx.lineTo(914, 430);
  ctx.closePath();
  ctx.fill();
}

function drawLogroomFloorHiRes(
  ctx: CanvasRenderingContext2D,
  state: LighthouseRenderState,
  isHd = false
): void {
  const t = state.time;

  if (!isHd) {
    // 1. Two Arched Sea-View Windows with moonlit waves & sea mist
    drawArchedSeaWindowHiRes(ctx, 296, 152, 88, 124, t);
    drawArchedSeaWindowHiRes(ctx, 984, 152, 88, 124, t);

    // 2. Twin Brass Pendant Lamps & Warm Maritime Wall Sconces
    const flicker = 0.92 + 0.08 * Math.sin(t * 5.6);
    for (const lx of [420, 868]) {
      pFill(ctx, lx - 2, 76, 4, 36, '#b88d42');
      drawBevelPanel(ctx, lx - 24, 110, 48, 18, '#1e3a5f', OUTLINE, 2);
      pFill(ctx, lx - 20, 114, 40, 3, '#c89b4b');
      pFill(ctx, lx - 14, 128, 28, 8, '#fef08a');
      drawLightCone(ctx, lx, 136, 36, 320, 372, 253, 224, 142, 0.17 * flicker);
      drawLayeredGlow(ctx, lx, 132, 54, 36, 251, 191, 36, 0.25 * flicker, 3);
    }
    // Wall sconces flanking framed chart
    for (const sx of [422, 878]) {
      drawBevelPanel(ctx, sx - 6, 240, 12, 20, '#b88d42', OUTLINE, 2);
      pFill(ctx, sx - 4, 226, 8, 14, '#fef08a');
      drawLayeredGlow(ctx, sx, 232, 34, 28, 251, 191, 36, 0.22 * flicker, 3);
    }
  }

  // 3. Animated Brass Barometer Needle (HD left wall barometer cx=52, cy=332; fallback cx=468, cy=216)
  const baroX = isHd ? 52 : 468;
  const baroY = isHd ? 332 : 216;
  const needleAng = -0.65 + Math.sin(t * 1.45) * 0.28;
  drawPixelLine(
    ctx,
    baroX,
    baroY,
    baroX + Math.cos(needleAng) * (isHd ? 12 : 18),
    baroY + Math.sin(needleAng) * (isHd ? 12 : 18),
    '#991b1b',
    3
  );
  fillPixelEllipse(ctx, baroX, baroY, 3, 3, '#b88d42');

  // 4. Shimmering Sea-Glass Bottle Aura inside Mahogany Cabinet (hi-res x=836..988) + Warm Lamp Glow on Central Desk (cx=548, cy=442)
  const bottlePulse = 0.24 + 0.1 * Math.sin(t * 3.4);
  drawLayeredGlow(ctx, 912, 408, 66, 68, 56, 189, 248, bottlePulse, 4);
  if (isHd) {
    const deskFlicker = 0.88 + 0.12 * Math.sin(t * 6.4);
    drawLayeredGlow(ctx, 548, 434, 62 * deskFlicker, 46 * deskFlicker, 251, 191, 36, 0.24, 3);
  }
  // Tiny floating aqua glints inside cabinet
  for (let g = 0; g < 3; g++) {
    const gx = 860 + g * 44;
    const gy = 342 + g * 54 + Math.round(Math.sin(t * 3.2 + g) * 4);
    const ga = 0.4 + 0.6 * Math.sin(t * 4.5 + g * 2.1);
    ctx.fillStyle = `rgba(165, 243, 252, ${ga.toFixed(2)})`;
    ctx.fillRect(gx, gy, 3, 3);
  }

  // 5. Spiral Staircases Down (left) & Up (right)
  if (!isHd) {
    drawSpiralStairwayHiRes(ctx, 'left', 'down', t, state.hoveredHotspotId === 'stairs_down');
    drawSpiralStairwayHiRes(ctx, 'right', 'up', t, state.hoveredHotspotId === 'stairs_up');
  }
}

// ============================================================================
// Floor 3: Clockwork Machinery Layer (三楼 · 铜轮机械层) — Native 1280×720
// ============================================================================

function drawHandPixeledGearHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  teeth: number,
  angle: number,
  brassCol: string,
  hiCol: string,
  spokeCount = 5
): void {
  ctx.save();
  try {
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.rotate(angle);

    const shCol = shadeHex(brassCol, -0.32);

    // Sculpted trapezoidal gear teeth
    const toothW = Math.max(10, Math.round((outerR * 2 * Math.PI) / (teeth * 2.4)));
    const toothH = Math.max(10, Math.round(outerR * 0.18));
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      ctx.save();
      try {
        ctx.rotate(a);
        drawBevelPanel(
          ctx,
          -Math.floor(toothW / 2),
          -outerR - toothH + 4,
          toothW,
          toothH + 4,
          brassCol,
          OUTLINE,
          2
        );
        pFill(
          ctx,
          -Math.floor(toothW / 2) + 3,
          -outerR - toothH + 7,
          Math.max(2, toothW - 6),
          2,
          hiCol
        );
      } finally {
        ctx.restore();
      }
    }

    // Outer rim ring with beveled inner lip
    fillPixelEllipse(ctx, 0, 0, outerR + 3, outerR + 3, OUTLINE);
    fillPixelEllipse(ctx, 0, 0, outerR, outerR, brassCol);
    drawPixelEllipseRing(ctx, 0, 0, outerR - 3, outerR - 3, 4, hiCol);
    drawPixelEllipseRing(ctx, 0, 0, outerR - 9, outerR - 9, 3, shCol);

    // Dark cutout interior
    const innerR = Math.max(16, Math.round(outerR * 0.68));
    fillPixelEllipse(ctx, 0, 0, innerR + 2, innerR + 2, OUTLINE);
    fillPixelEllipse(ctx, 0, 0, innerR, innerR, '#141c28');

    // Structural spokes with metallic ribs
    for (let s = 0; s < spokeCount; s++) {
      ctx.save();
      try {
        ctx.rotate((s / spokeCount) * Math.PI * 2);
        drawBevelPanel(ctx, -6, -innerR - 1, 12, innerR + 4, brassCol, OUTLINE, 2);
        pFill(ctx, -2, -innerR + 4, 3, innerR - 8, hiCol);
      } finally {
        ctx.restore();
      }
    }

    // Rivets around outer brass rim
    for (let r = 0; r < spokeCount * 2; r++) {
      const a = (r / (spokeCount * 2)) * Math.PI * 2;
      const rx = Math.round(Math.cos(a) * (outerR - 7));
      const ry = Math.round(Math.sin(a) * (outerR - 7));
      pFill(ctx, rx - 2, ry - 2, 4, 4, '#3b240c');
      pFill(ctx, rx - 1, ry - 1, 2, 2, '#fef08a');
    }

    // Heavy central axle hub with keyway bolt
    const hubR = Math.max(12, Math.round(outerR * 0.24));
    fillPixelEllipse(ctx, 0, 0, hubR + 3, hubR + 3, OUTLINE);
    fillPixelEllipse(ctx, 0, 0, hubR, hubR, hiCol);
    fillPixelEllipse(ctx, 0, 0, Math.max(6, hubR - 5), Math.max(6, hubR - 5), '#334155');
    pFill(ctx, -3, -3, 6, 6, '#94a3b8');

  } finally {
    ctx.restore();
  }
}

function paintClockworkStatic(ctx: CanvasRenderingContext2D): void {
  // 1. Atmospheric indigo-granite mechanical tower wall + riveted cast-iron vertical I-beam ribs
  drawCurvedAshlarGraniteWall(ctx, 44, 76, 1192, 438, '#283240', 26, 60);
  // Subtle deep indigo shadow band near ceiling & corners
  pFill(ctx, 44, 76, 1192, 28, 'rgba(9, 14, 24, 0.42)');
  for (let rx = 216; rx <= 1048; rx += 208) {
    drawBevelPanel(ctx, rx, 76, 22, 436, '#394759', OUTLINE, 2);
    pFill(ctx, rx + 5, 80, 4, 428, '#5a6d85');
    drawRivetStripHiRes(ctx, rx + 9, 94, 14, 0, 30, '#cbd5e1', '#64748b', '#0f172a');
  }
  // Horizontal iron girder cross-brace across mid-wall
  drawBevelPanel(ctx, 184, 304, 912, 16, '#2d3947', OUTLINE, 2);
  drawRivetStripHiRes(ctx, 200, 310, 24, 38, 0, '#94a3b8', '#475569', '#0f172a');

  // Heavy ceiling steel girder
  pFill(ctx, 0, 0, HIRES_W, 80, '#131922');
  drawBevelPanel(ctx, 0, 56, HIRES_W, 24, '#24303e', OUTLINE, 2);
  drawRivetStripHiRes(ctx, 24, 66, 32, 40, 0, '#94a3b8', '#475569', '#090d14');

  // 2. Riveted iron walkway plates & diamond tread floor
  drawRivetedIronFloor(ctx, 0, 512, HIRES_W, 128);

  // 3. Twin Wall-Mounted Brass Pressure Gauges & Copper Feed Pipes (x = 640..730)
  drawPixelLine(ctx, 646, 232, 646, 306, '#b45309', 6);
  drawPixelLine(ctx, 714, 232, 714, 306, '#b45309', 6);
  drawPixelLine(ctx, 646, 276, 824, 276, '#b45309', 6);
  drawPixelLine(ctx, 646, 274, 824, 274, '#f59e0b', 2);
  for (const gx of [646, 714]) {
    fillPixelEllipse(ctx, gx, 224, 24, 24, OUTLINE);
    fillPixelEllipse(ctx, gx, 224, 21, 21, '#c89b4b');
    fillPixelEllipse(ctx, gx, 224, 16, 16, '#fefce8');
    pFill(ctx, gx - 10, 214, 6, 3, '#dc2626');
    pFill(ctx, gx + 4, 214, 6, 3, '#0284c7');
  }

  // 4. Engineer's Tool Workbench with Oil Cans, Wrenches & Spare Gears (lowered slightly so x=712, y=392 dark-iron gear gap is unobstructed above)
  drawBevelPanel(ctx, 632, 460, 16, 52, '#3f2818', OUTLINE, 2);
  drawBevelPanel(ctx, 758, 460, 16, 52, '#3f2818', OUTLINE, 2);
  drawBevelPanel(ctx, 632, 494, 142, 10, '#2e1d11', OUTLINE, 2);
  drawBevelPanel(ctx, 620, 444, 166, 18, '#6b4326', OUTLINE, 2);
  pFill(ctx, 626, 448, 154, 3, '#9a6840');
  // Brass long-spout oil can on left corner of bench
  drawBevelPanel(ctx, 630, 422, 22, 22, '#d97706', OUTLINE, 2);
  pFill(ctx, 634, 426, 5, 12, '#fef08a');
  drawPixelLine(ctx, 642, 422, 654, 408, '#fbbf24', 3);
  // Steel spanner wrench lying flat on bench
  drawBevelPanel(ctx, 676, 436, 40, 8, '#94a3b8', OUTLINE, 2);
  drawBevelPanel(ctx, 670, 432, 12, 14, '#64748b', OUTLINE, 2);
  // Spare copper cog resting upright on right corner of bench
  fillPixelEllipse(ctx, 762, 430, 12, 12, OUTLINE);
  fillPixelEllipse(ctx, 762, 430, 9, 9, '#b45309');
  fillPixelEllipse(ctx, 762, 430, 4, 4, '#1e293b');

  // 5. Right Bank of 4 Giant Maritime Foghorn Acoustic Pipes (x = 824..1034)
  const pipes = [
    { x: 830, top: 122, w: 36, col: '#0f766e' },
    { x: 878, top: 96, w: 44, col: '#0e7490' },
    { x: 934, top: 112, w: 40, col: '#0f766e' },
    { x: 986, top: 144, w: 34, col: '#115e59' },
  ];
  for (const p of pipes) {
    const h = 408 - p.top;
    drawBevelPanel(ctx, p.x, p.top, p.w, h, p.col, OUTLINE, 2);
    // Cylindrical teal-verdigris vertical highlight & deep right shadow
    pFill(ctx, p.x + 6, p.top + 6, 6, h - 12, '#5eead4');
    pFill(ctx, p.x + 14, p.top + 6, 3, h - 12, '#2dd4bf');
    pFill(ctx, p.x + p.w - 9, p.top + 6, 5, h - 12, '#063d3a');
    // Brass acoustic binding straps
    drawBevelPanel(ctx, p.x - 2, p.top + 68, p.w + 4, 8, '#b88d42', OUTLINE, 2);
    drawBevelPanel(ctx, p.x - 2, 326, p.w + 4, 8, '#b88d42', OUTLINE, 2);
    // Flared polished brass bell crown at pipe top
    drawBevelPanel(ctx, p.x - 6, p.top - 14, p.w + 12, 18, '#c89b4b', OUTLINE, 2);
    pFill(ctx, p.x - 2, p.top - 10, p.w + 4, 4, '#fef08a');
  }
  // Heavy brass acoustic manifold chamber connecting all pipes
  drawBevelPanel(ctx, 818, 394, 214, 26, '#b88d42', OUTLINE, 2);
  pFill(ctx, 824, 398, 202, 4, '#fef08a');
  drawRivetStripHiRes(ctx, 834, 406, 9, 22, 0, '#fef08a', '#92400e', '#451a03');

  // 6. Harmonic Tuning Fork Carved Oak Pedestal (Clue #5 at logical x=454 -> 908)
  drawBevelPanel(ctx, 882, 420, 56, 92, '#4d321d', OUTLINE, 2);
  drawBevelPanel(ctx, 874, 418, 72, 12, '#6e4527', OUTLINE, 2);
  drawBevelPanel(ctx, 874, 500, 72, 12, '#3b2414', OUTLINE, 2);
  drawBevelPanel(ctx, 894, 438, 32, 52, '#3b2414', '#21130d', 2);
  pFill(ctx, 906, 456, 8, 8, '#fbbf24'); // brass emblem on stand
}

function drawClockworkFloorHiRes(
  ctx: CanvasRenderingContext2D,
  state: LighthouseRenderState,
  isHd = false
): void {
  const t = state.time;
  const clutch = clamp01(
    state.gearClutchProgress ?? (state.counterweightFixed ? 1 : 0)
  );
  const fixed = state.counterweightFixed || clutch >= 0.55;
  const clutchTransition = Math.sin(clutch * Math.PI); // peaks during active 0->1 engagement

  if (isHd) {
    // Clean Layer-1 Interactive Overlays aligned 1:1 to 1280×720 HD Clockwork Machinery Layer!
    // A. Counterweight pin glow & status badge on real HD suspended counterweights (hi-res cx=574, cy=336)
    const pinPulse = 0.78 + 0.22 * Math.sin(t * 5.2);
    drawLayeredGlow(
      ctx,
      574,
      336,
      56 * pinPulse,
      44 * pinPulse,
      fixed ? 52 : 251,
      fixed ? 211 : 191,
      fixed ? 153 : 36,
      fixed ? 0.28 : 0.26,
      3
    );

    // B. Interactive Bronze Clutch Lever mounted on right steel/copper frame (hi-res leverHubX=904, leverHubY=474 -> logical x=422..482, y=186..258)
    const leverHubX = 904;
    const leverHubY = 474;
    drawBevelPanel(ctx, leverHubX - 28, leverHubY - 12, 56, 46, '#2b3646', OUTLINE, 2);
    drawPixelEllipseRing(ctx, leverHubX, leverHubY, 26, 26, 5, '#784a18');
    drawPixelEllipseRing(ctx, leverHubX, leverHubY, 24, 24, 2, '#e2b95b');
    const lampHex = fixed ? '#34d399' : Math.sin(t * 6.2) > 0 ? '#ef4444' : '#b91c1c';
    pFill(ctx, leverHubX - 7, leverHubY + 12, 14, 10, OUTLINE);
    pFill(ctx, leverHubX - 5, leverHubY + 14, 10, 6, lampHex);
    drawLayeredGlow(
      ctx,
      leverHubX,
      leverHubY + 17,
      24,
      20,
      fixed ? 16 : 239,
      fixed ? 185 : 68,
      fixed ? 129 : 68,
      fixed ? 0.42 : 0.28,
      2
    );
    const leverAng = lerpNum(-0.78, 1.55, clutch);
    const leverLen = 62;
    const gripX = Math.round(leverHubX + Math.sin(leverAng) * leverLen);
    const gripY = Math.round(leverHubY - Math.cos(leverAng) * leverLen);
    drawPixelLine(ctx, leverHubX, leverHubY, gripX, gripY, OUTLINE, 11);
    drawPixelLine(ctx, leverHubX, leverHubY, gripX, gripY, '#b88630', 7);
    fillPixelEllipse(ctx, gripX, gripY, 11, 11, OUTLINE);
    fillPixelEllipse(ctx, gripX, gripY, 8, 8, fixed ? '#047857' : '#991b1b');
    fillPixelEllipse(ctx, gripX - 2, gripY - 2, 4, 4, fixed ? '#34d399' : '#ef4444');
    fillPixelEllipse(ctx, leverHubX, leverHubY, 9, 9, OUTLINE);
    fillPixelEllipse(ctx, leverHubX, leverHubY, 6, 6, '#d4a64a');

    // C. Taboo Trap ② (`lighthouse_gear_crush`): Live sparking pinch hazard right at the real HD interlocking bronze gears (hi-res gx=668, gy=494)
    const gx = 668;
    const gy = 494;
    if (!fixed) {
      const pinchPulse = 0.5 + 0.5 * Math.sin(t * 14);
      drawLayeredGlow(ctx, gx, gy, 44, 34, 245, 158, 11, 0.28 + 0.2 * pinchPulse, 3);
      for (let sp = 0; sp < 10; sp++) {
        const life = (t * (2.8 + (sp % 3) * 0.8) + sp * 0.31) % 1;
        const ang = -Math.PI * 0.9 + hash2d(sp * 23, 67) * Math.PI * 1.8;
        const dist = 6 + life * 48;
        const sx = Math.round(gx + Math.cos(ang) * dist);
        const sy = Math.round(gy + Math.sin(ang) * dist + life * life * 24);
        const alpha = (1 - life) * 0.92;
        if (alpha <= 0.08) continue;
        ctx.fillStyle =
          sp % 3 === 0
            ? `rgba(255, 255, 255, ${alpha.toFixed(2)})`
            : sp % 2 === 0
              ? `rgba(251, 191, 36, ${alpha.toFixed(2)})`
              : `rgba(239, 68, 68, ${alpha.toFixed(2)})`;
        ctx.fillRect(sx, sy, 3, 3);
      }
    } else if (clutchTransition > 0.08) {
      drawLayeredGlow(ctx, gx, gy, 88 * clutchTransition, 88 * clutchTransition, 251, 191, 36, 0.32 * clutchTransition, 3);
    }

    // D. Harmonic Brass Tuning Fork acoustic shimmer right on the real HD left workbench rack (hi-res cx=156, cy=460)
    const vibrating = state.tuningForkFound || state.stageCue === 'harmonic_wave';
    drawLayeredGlow(ctx, 156, 460, 42, 42, 103, 232, 249, vibrating ? 0.34 : 0.16, 3);
    if (vibrating) {
      for (let ring = 0; ring < 2; ring++) {
        const waveR = 22 + ((t * 54 + ring * 30) % 62);
        const waveA = Math.max(0, 0.65 - waveR / 98);
        drawPixelEllipseRing(ctx, 156, 460, waveR, waveR, 3, `rgba(103, 232, 249, ${waveA.toFixed(2)})`);
      }
    }
    return;
  }

  // 1. Industrial Brass Cage Ceiling Lamps & Warm Amber Cones against deep indigo
  const lampPulse = 0.92 + 0.08 * Math.sin(t * 5.1) + clutchTransition * 0.14;
  for (const lx of [400, 880]) {
    drawBevelPanel(ctx, lx - 20, 76, 40, 24, '#475569', OUTLINE, 2);
    pFill(ctx, lx - 12, 96, 24, 12, '#fde68a');
    pFill(ctx, lx - 6, 98, 12, 8, '#ffffff');
    // Wire cage guard bars
    pFill(ctx, lx - 10, 96, 2, 14, '#1e293b');
    pFill(ctx, lx, 96, 2, 14, '#1e293b');
    pFill(ctx, lx + 8, 96, 2, 14, '#1e293b');
    drawLightCone(ctx, lx, 108, 36, 316, 404, 251, 191, 36, 0.14 * lampPulse);
    drawLayeredGlow(ctx, lx, 102, 54, 34, 251, 191, 36, 0.24 * lampPulse, 3);
  }

  // 2. Heavy Hanging Brass Pendulum swinging smoothly behind the clockwork gear train!
  const pendPivotX = 572;
  const pendPivotY = 112;
  const pendSpeed = lerpNum(1.35, 2.25, clutch);
  const pendAmp = lerpNum(0.22, 0.36, clutch);
  const pendAng = Math.sin(t * pendSpeed) * pendAmp;
  const pendLen = 310;
  const bobX = Math.round(pendPivotX + Math.sin(pendAng) * pendLen);
  const bobY = Math.round(pendPivotY + Math.cos(pendAng) * pendLen);
  drawPixelLine(ctx, pendPivotX, pendPivotY, bobX, bobY, '#784a18', 8);
  drawPixelLine(ctx, pendPivotX - 1, pendPivotY, bobX - 1, bobY, '#e2b95b', 3);
  // Heavy sculpted brass pendulum bob disc
  fillPixelEllipse(ctx, bobX, bobY, 26, 26, OUTLINE);
  fillPixelEllipse(ctx, bobX, bobY, 23, 23, '#b88d42');
  fillPixelEllipse(ctx, bobX - 3, bobY - 3, 17, 17, '#facc15');
  fillPixelEllipse(ctx, bobX - 6, bobY - 6, 7, 7, '#fef9c3');

  // 3. MASSIVE Interlocking Brass & Copper Clockwork Gears rotating in counter-sync!
  const jammedTick = Math.floor(t * 1.6) * 0.34 + Math.sin(t * 10.2) * 0.035;
  const smoothTick = t * 0.92 + clutch * 2.4;
  const gearTick = lerpNum(jammedTick, smoothTick, clamp01(clutch * 1.35));

  // Auxiliary lower-left copper escapement gear
  drawHandPixeledGearHiRes(ctx, 326, 336, 42, 10, -gearTick * 1.45, '#b45309', '#fbbf24', 4);
  // Giant primary brass drive wheel
  drawHandPixeledGearHiRes(ctx, 428, 264, 90, 16, gearTick, '#b88630', '#fde047', 6);
  // Meshed medium copper transfer wheel
  drawHandPixeledGearHiRes(ctx, 572, 336, 58, 12, -gearTick * 1.33 + 0.18, '#a16220', '#facc15', 5);
  // Upper Fresnel-shaft bevel pinion
  drawHandPixeledGearHiRes(ctx, 428, 126, 40, 10, -gearTick * 1.6, '#c89b4b', '#fef08a', 4);

  // Golden sparks flying off interlocking gear teeth as clutch engages & locks!
  if (clutch > 0.05) {
    const sparkPower = clutch < 0.96 ? 0.55 + clutchTransition * 0.65 : 0.32;
    const meshPoints = [
      { x: 376, y: 306 },
      { x: 512, y: 302 },
      { x: 428, y: 174 },
    ];
    if (clutchTransition > 0.08) {
      drawLayeredGlow(ctx, 428, 264, 118 * clutchTransition, 118 * clutchTransition, 251, 191, 36, 0.32 * clutchTransition, 3);
      const ringR = Math.round(48 + clutch * 136);
      drawPixelEllipseRing(
        ctx,
        428,
        264,
        ringR,
        ringR,
        3,
        `rgba(254, 240, 138, ${(0.58 * clutchTransition).toFixed(2)})`
      );
    }
    const sparkCount = clutch < 0.96 ? 24 : 8;
    for (let sp = 0; sp < sparkCount; sp++) {
      const mp = meshPoints[sp % meshPoints.length];
      const life = ((t * (2.6 + (sp % 3) * 0.7) + sp * 0.37) % 1);
      const ang = -Math.PI * 0.85 + hash2d(sp * 17, 41) * Math.PI * 1.7;
      const dist = 10 + life * (clutch < 0.96 ? 98 : 42);
      const sx = Math.round(mp.x + Math.cos(ang) * dist);
      const sy = Math.round(mp.y + Math.sin(ang) * dist + life * life * 34);
      const alpha = (1 - life) * sparkPower;
      if (alpha <= 0.05) continue;
      ctx.fillStyle =
        sp % 3 === 0
          ? `rgba(255, 255, 255, ${alpha.toFixed(2)})`
          : sp % 2 === 0
            ? `rgba(254, 240, 138, ${alpha.toFixed(2)})`
            : `rgba(251, 146, 60, ${alpha.toFixed(2)})`;
      const sz = sp % 3 === 0 ? 4 : 3;
      ctx.fillRect(sx, sy, sz, sz);
      // Crisp 2px trailing ember tail
      ctx.fillRect(
        Math.round(sx - Math.cos(ang) * 4),
        Math.round(sy - Math.sin(ang) * 4),
        2,
        2
      );
    }
  }

  // 4. Central Vertical Brass Drive Shaft rising up to Floor 4 Fresnel Lens
  drawBevelPanel(ctx, 416, 76, 24, 436, '#a67b34', OUTLINE, 2);
  pFill(ctx, 422, 80, 6, 428, '#fef08a');
  // Animated rotating helical sheen ticks along drive shaft
  const shaftScroll = Math.floor((t * lerpNum(16, 56, clutch)) % 36);
  for (let sy = 88 + shaftScroll; sy < 490; sy += 36) {
    pFill(ctx, 420, sy, 16, 3, '#784a18');
    pFill(ctx, 422, sy + 3, 10, 2, '#fef9c3');
  }

  // 5. Counterweight Pulley, Brass Hoist Chain & Suspended Bronze Counterweight (x = 332)
  // Upper rotating brass pulley wheel
  fillPixelEllipse(ctx, 332, 98, 20, 20, OUTLINE);
  fillPixelEllipse(ctx, 332, 98, 17, 17, '#92400e');
  drawPixelEllipseRing(ctx, 332, 98, 14, 14, 2, '#f59e0b');
  const pulleyAng = clutch * 9.5 + t * (fixed ? 1.8 : 0.35);
  for (let spk = 0; spk < 4; spk++) {
    const a = pulleyAng + (spk * Math.PI) / 2;
    drawPixelLine(
      ctx,
      332,
      98,
      Math.round(332 + Math.cos(a) * 13),
      Math.round(98 + Math.sin(a) * 13),
      '#fde047',
      2
    );
  }
  fillPixelEllipse(ctx, 332, 98, 6, 6, '#fef08a');

  // Counterweight physically hoists UP along its brass chain as gearClutchProgress sweeps 0 -> 1!
  const hoistLift = Math.round(clutch * 140);
  const weightSway = Math.round(
    Math.sin(t * (fixed ? 1.45 : 0.72)) * (fixed ? 12 : 7)
  );
  const weightY = 368 - hoistLift + weightSway;
  for (let cy = 112; cy < weightY; cy += 12) {
    const isAlt = Math.floor(cy / 12) % 2 === 0;
    drawBevelPanel(
      ctx,
      isAlt ? 327 : 329,
      cy,
      isAlt ? 10 : 6,
      10,
      clutch > 0.05 ? '#c89b4b' : '#64748b',
      OUTLINE,
      2
    );
    pFill(ctx, 330, cy + 2, 3, 4, clutch > 0.05 ? '#fef08a' : '#cbd5e1');
  }
  // Heavy banded bronze cylinder weight
  drawBevelPanel(ctx, 304, weightY, 56, 84, '#92400e', OUTLINE, 2);
  pFill(ctx, 310, weightY + 4, 10, 76, '#d97706');
  pFill(ctx, 314, weightY + 6, 4, 72, '#fde68a');
  drawBevelPanel(ctx, 308, weightY + 12, 48, 10, '#fbbf24', '#451a03', 2);
  drawBevelPanel(ctx, 308, weightY + 54, 48, 10, '#fbbf24', '#451a03', 2);
  if (clutch > 0.1) {
    drawLayeredGlow(ctx, 332, weightY + 42, 46, 54, 251, 191, 36, 0.16 * clutch, 3);
  }

  // 6. Bronze Counterweight Pin Housing (Clue #4 at logical x=204 -> 408)
  const pinWobble = fixed ? 0 : Math.round(Math.sin(t * 11.5) * 4);
  const pinSlide = Math.round(clutch * 10);
  drawBevelPanel(ctx, 384, 394, 88, 44, '#475569', OUTLINE, 2);
  drawRivetStripHiRes(ctx, 392, 400, 4, 22, 0, '#cbd5e1', '#64748b', '#0f172a');
  drawBevelPanel(
    ctx,
    396 + pinWobble - pinSlide,
    408,
    64,
    20,
    fixed ? '#10b981' : '#f59e0b',
    OUTLINE,
    2
  );
  pFill(ctx, 404 + pinWobble - pinSlide, 414, 48, 6, fixed ? '#ecfdf5' : '#fef08a');
  drawLayeredGlow(
    ctx,
    428 + pinWobble,
    418,
    52,
    32,
    fixed ? 52 : 251,
    fixed ? 211 : 191,
    fixed ? 153 : 36,
    fixed ? 0.24 : 0.28 + 0.1 * Math.sin(t * 6),
    3
  );

  // 6b. Interactive Bronze Clutch Lever (青铜离合闸杆) beside Counterweight & Pin Housing (hi-res x=524, y=468)
  const leverHubX = 524;
  const leverHubY = 468;
  // Horizontal brass linkage rod connecting clutch hub into counterweight pin housing
  drawPixelLine(
    ctx,
    464 - pinSlide,
    420,
    leverHubX - 4,
    leverHubY - 12,
    OUTLINE,
    8
  );
  drawPixelLine(
    ctx,
    464 - pinSlide,
    420,
    leverHubX - 4,
    leverHubY - 12,
    '#c89b4b',
    4
  );
  drawPixelLine(
    ctx,
    464 - pinSlide,
    419,
    leverHubX - 4,
    leverHubY - 13,
    '#fef08a',
    1
  );

  // Cast-iron bolted pedestal & notched bronze quadrant plate
  drawBevelPanel(ctx, 496, 456, 56, 56, '#2b3646', OUTLINE, 2);
  drawBevelPanel(ctx, 488, 500, 72, 14, '#1e293b', OUTLINE, 2);
  drawRivetStripHiRes(ctx, 494, 505, 4, 18, 0, '#94a3b8', '#475569', '#0f172a');
  // Notched brass quadrant guide arc
  drawPixelEllipseRing(ctx, leverHubX, leverHubY, 34, 34, 6, '#784a18');
  drawPixelEllipseRing(ctx, leverHubX, leverHubY, 32, 32, 3, '#e2b95b');
  pFill(ctx, 488, 468, 72, 44, '#2b3646');
  drawBevelPanel(ctx, 496, 468, 56, 36, '#334155', OUTLINE, 2);
  // Indicator jewel on clutch box: pulsing RED warning jewel (clutch = 0) -> glowing EMERALD locked jewel (clutch = 1)!
  const lampHex = fixed
    ? '#34d399'
    : Math.sin(t * 6.2) > 0
      ? '#ef4444'
      : '#b91c1c';
  pFill(ctx, 517, 481, 14, 12, OUTLINE);
  pFill(ctx, 519, 483, 10, 8, lampHex);
  pFill(ctx, 521, 484, 4, 3, fixed ? '#ecfdf5' : '#fecaca');
  drawLayeredGlow(
    ctx,
    524,
    487,
    fixed ? 26 : 22,
    fixed ? 22 : 18,
    fixed ? 16 : 239,
    fixed ? 185 : 68,
    fixed ? 129 : 68,
    fixed ? 0.42 : 0.24 + 0.12 * Math.sin(t * 6.2),
    2
  );

  // Locking detent pawl clicks into place when thrown all the way down-right
  if (clutch > 0.75) {
    drawBevelPanel(ctx, 542, 476, 14, 8, '#34d399', OUTLINE, 2);
    pFill(ctx, 545, 478, 8, 2, '#ecfdf5');
  }

  // Physically pivoting Bronze Clutch Lever Arm: visibly throws ALL THE WAY from UP-LEFT (-0.78 rad) down to locked DOWN-RIGHT (+1.96 rad)!
  const leverAng = lerpNum(-0.78, 1.96, clutch);
  const leverLen = 66;
  const gripX = Math.round(leverHubX + Math.sin(leverAng) * leverLen);
  const gripY = Math.round(leverHubY - Math.cos(leverAng) * leverLen);
  drawPixelLine(ctx, leverHubX, leverHubY, gripX, gripY, OUTLINE, 11);
  drawPixelLine(ctx, leverHubX, leverHubY, gripX, gripY, '#b88630', 7);
  drawPixelLine(ctx, leverHubX - 1, leverHubY - 1, gripX - 1, gripY - 1, '#fef08a', 2);
  // Heavy crimson-mahogany & brass lever grip pommel
  fillPixelEllipse(ctx, gripX, gripY, 12, 12, OUTLINE);
  fillPixelEllipse(ctx, gripX, gripY, 9, 9, fixed ? '#047857' : '#991b1b');
  fillPixelEllipse(ctx, gripX - 2, gripY - 2, 5, 5, fixed ? '#34d399' : '#ef4444');
  pFill(ctx, gripX - 4, gripY - 4, 3, 3, fixed ? '#ecfdf5' : '#fecaca');
  // Lever axle boss cap
  fillPixelEllipse(ctx, leverHubX, leverHubY, 11, 11, OUTLINE);
  fillPixelEllipse(ctx, leverHubX, leverHubY, 8, 8, '#d4a64a');
  fillPixelEllipse(ctx, leverHubX - 1, leverHubY - 1, 3, 3, '#fef9c3');

  // 6d. Taboo Trap ② (`lighthouse_gear_crush` — 三楼高速卡死暗齿槽) at logical (356, 196) -> hi-res (712, 392)
  {
    const gx = 712;
    const gy = 392;
    const trapArmed = !fixed;
    const jitter = trapArmed ? Math.round(Math.sin(t * 34) * 1.5) : 0;

    // Iron drive linkage casing connecting meshed copper wheel to exposed dark-iron gear slot
    drawPixelLine(ctx, 618, 360, gx - 34, gy - 6, OUTLINE, 12);
    drawPixelLine(ctx, 618, 360, gx - 34, gy - 6, '#334155', 8);
    drawPixelLine(ctx, 618, 358, gx - 34, gy - 8, '#64748b', 2);

    // Heavy dark-iron bolted gear housing box (84×74 hi-res, centered at 712, 392)
    drawBevelPanel(ctx, gx - 42, gy - 37, 84, 74, '#1b2430', OUTLINE, 2);
    drawRivetStripHiRes(ctx, gx - 36, gy - 31, 4, 22, 0, '#94a3b8', '#475569', '#090d14');
    drawRivetStripHiRes(ctx, gx - 36, gy + 29, 4, 22, 0, '#94a3b8', '#475569', '#090d14');
    // Top hazard caution stripe bar (yellow/black industrial warning)
    for (let st = 0; st < 7; st++) {
      pFill(ctx, gx - 36 + st * 10, gy - 25, 6, 6, st % 2 === 0 ? '#d97706' : '#0f172a');
    }

    // Recessed pitch-black exposed gear slot interior
    pFill(ctx, gx - 32, gy - 15, 64, 40, '#05080f');
    drawFramedOutlineRect(ctx, gx - 32, gy - 15, 64, 40, 2, '#0f172a');

    if (trapArmed) {
      // Exposed counter-grinding razor dark-iron teeth jamming violently under load!
      const toothShift = Math.round(Math.sin(t * 24) * 3);
      for (let i = 0; i < 6; i++) {
        const tx = gx - 28 + i * 10 + jitter;
        // Upper dark-iron teeth pointing down
        pFill(ctx, tx, gy - 14, 7, 13 + (i % 2) * 3, '#334155');
        pFill(ctx, tx + 1, gy - 13, 3, 10, '#94a3b8');
        // Lower dark-iron teeth pointing up
        pFill(ctx, tx + 3 - toothShift, gy + 9 - (i % 2) * 3, 7, 14, '#1e293b');
        pFill(ctx, tx + 4 - toothShift, gy + 11, 3, 10, '#64748b');
      }
      // Red-hot jammed friction pinch point & warning ember glow deep in tooth gap
      const pinchPulse = 0.5 + 0.5 * Math.sin(t * 14);
      pFill(ctx, gx - 8 + jitter, gy + 1, 16, 6, '#991b1b');
      pFill(ctx, gx - 4 + jitter, gy + 2, 8, 4, '#fbbf24');
      pFill(ctx, gx - 2 + jitter, gy + 3, 4, 2, '#ffffff');
      drawLayeredGlow(
        ctx,
        gx + jitter,
        gy + 4,
        34,
        24,
        245,
        158,
        11,
        0.24 + 0.18 * pinchPulse,
        3
      );

      // Sharp violent sparks erupting out of the jammed dark-iron gear gap!
      for (let sp = 0; sp < 10; sp++) {
        const life = (t * (2.8 + (sp % 3) * 0.8) + sp * 0.31) % 1;
        const ang = -Math.PI * 0.9 + hash2d(sp * 23, 67) * Math.PI * 1.8;
        const dist = 6 + life * 48;
        const sx = Math.round(gx + Math.cos(ang) * dist);
        const sy = Math.round(gy + 4 + Math.sin(ang) * dist + life * life * 24);
        const alpha = (1 - life) * 0.92;
        if (alpha <= 0.08) continue;
        ctx.fillStyle =
          sp % 3 === 0
            ? `rgba(255, 255, 255, ${alpha.toFixed(2)})`
            : sp % 2 === 0
              ? `rgba(251, 191, 36, ${alpha.toFixed(2)})`
              : `rgba(239, 68, 68, ${alpha.toFixed(2)})`;
        ctx.fillRect(sx, sy, 3, 3);
      }
    } else {
      // Safe locked iron safety plate slid cleanly shut over gear teeth after Bronze Safety Clutch engaged
      drawBevelPanel(ctx, gx - 30, gy - 13, 60, 36, '#334155', OUTLINE, 2);
      pFill(ctx, gx - 24, gy - 3, 48, 3, '#1e293b');
      pFill(ctx, gx - 24, gy + 6, 48, 3, '#1e293b');
      // Emerald safe indicator pip
      pFill(ctx, gx - 5, gy - 6, 10, 10, OUTLINE);
      pFill(ctx, gx - 3, gy - 4, 6, 6, '#34d399');
    }
  }

  // 6c. Recessed Iron Grating Below & Gleaming Smuggler's Brass Signet Ring (震落印戒!)
  // Slotted iron floor grating under the gear train (hi-res x=422..516, y=516..546)
  drawBevelPanel(ctx, 420, 516, 98, 30, '#101824', OUTLINE, 2);
  for (let gx = 428; gx <= 508; gx += 10) {
    pFill(ctx, gx, 520, 4, 22, '#283648');
    pFill(ctx, gx, 520, 1, 22, '#475569');
  }
  pFill(ctx, 424, 530, 90, 3, '#1e293b');

  if (clutch > 0.22) {
    const dropT = clamp01((clutch - 0.22) / 0.56);
    const bounce = Math.abs(Math.sin(dropT * Math.PI * 2.5)) * (1 - dropT) * 34;
    const ringX = Math.round(lerpNum(446, 468, dropT));
    const ringY = Math.round(lerpNum(348, 529, dropT * dropT) - bounce);
    const glintPulse = 0.55 + 0.45 * Math.sin(t * 7.4);

    // Warm golden halo on grating beneath smuggler's brass ring
    drawLayeredGlow(
      ctx,
      ringX,
      ringY,
      26 * (0.7 + 0.3 * glintPulse),
      16 * (0.7 + 0.3 * glintPulse),
      253,
      224,
      71,
      0.34 * dropT,
      3
    );
    // Gleaming brass signet ring body + black-tide crimson crest bezel
    fillPixelEllipse(ctx, ringX, ringY + 2, 11, 6, 'rgba(6, 10, 18, 0.65)');
    drawPixelEllipseRing(ctx, ringX, ringY, 10, 6, 3, OUTLINE);
    drawPixelEllipseRing(ctx, ringX, ringY, 9, 5, 2, '#facc15');
    pFill(ctx, ringX - 6, ringY - 4, 5, 2, '#fef9c3');
    // Signet crest tablet on top of ring
    pFill(ctx, ringX - 4, ringY - 7, 8, 5, OUTLINE);
    pFill(ctx, ringX - 3, ringY - 6, 6, 3, '#b91c1c');
    pFill(ctx, ringX - 1, ringY - 6, 2, 2, '#fde047');

    // Crisp 4-point white-gold specular glint flashing on the brass ring!
    if (glintPulse > 0.45) {
      const spLen = Math.round(4 + glintPulse * 7);
      pFill(ctx, ringX + 5 - spLen, ringY - 5, spLen * 2 + 1, 2, '#fef9c3');
      pFill(ctx, ringX + 5, ringY - 5 - spLen, 2, spLen * 2 + 1, '#fef9c3');
      pFill(ctx, ringX + 4, ringY - 6, 4, 4, '#ffffff');
    }
  }

  // 7. Animated Pressure Gauge Needles
  for (let idx = 0; idx < 2; idx++) {
    const gx = idx === 0 ? 646 : 714;
    const ang = -1.2 + Math.sin(t * (fixed ? 2.4 : 4.2) + idx * 1.9) * (fixed ? 0.35 : 0.65);
    drawPixelLine(ctx, gx, 224, gx + Math.cos(ang) * 12, 224 + Math.sin(ang) * 12, '#b91c1c', 2);
    pFill(ctx, gx - 2, 222, 4, 4, '#451a03');
  }

  // 8. Harmonic Brass Tuning Fork & Acoustic Pixel Rings (Clue #5 at logical x=454 -> 908)
  const vibrating = state.tuningForkFound || state.stageCue === 'harmonic_wave';
  const forkVib = vibrating ? Math.round(Math.sin(t * 32) * 2) : 0;
  // Stem & curved U-base
  drawBevelPanel(ctx, 906, 392, 8, 28, '#d97706', OUTLINE, 2);
  drawBevelPanel(ctx, 894, 386, 32, 10, '#f59e0b', OUTLINE, 2);
  // Twin shimmering golden prongs
  drawBevelPanel(ctx, 894 - forkVib, 348, 9, 44, '#fde047', OUTLINE, 2);
  drawBevelPanel(ctx, 917 + forkVib, 348, 9, 44, '#fde047', OUTLINE, 2);
  pFill(ctx, 897 - forkVib, 352, 3, 34, '#ffffff');
  pFill(ctx, 920 + forkVib, 352, 3, 34, '#ffffff');
  if (vibrating) {
    drawLayeredGlow(ctx, 910, 372, 42, 42, 103, 232, 249, 0.3, 3);
    for (let ring = 0; ring < 2; ring++) {
      const waveR = 26 + ((t * 56 + ring * 34) % 68);
      const waveA = Math.max(0, 0.65 - waveR / 108);
      drawPixelEllipseRing(
        ctx,
        910,
        372,
        waveR,
        waveR,
        3,
        `rgba(103, 232, 249, ${waveA.toFixed(2)})`
      );
    }
  }

  // 9. Spiral Staircases Down (left) & Up (right)
  if (!isHd) {
    drawSpiralStairwayHiRes(ctx, 'left', 'down', t, state.hoveredHotspotId === 'stairs_down');
    drawSpiralStairwayHiRes(ctx, 'right', 'up', t, state.hoveredHotspotId === 'stairs_up');
  }
}

// ============================================================================
// Floor 4: Starlight Fresnel Lantern Deck (四楼 · 星穹菲涅尔灯台) — Native 1280×720
// ============================================================================

function paintLanternDeckStatic(ctx: CanvasRenderingContext2D): void {
  // 1. Bayer 4×4 Ordered-Dithered Starry Night Sky Panorama (y = 0..324)
  drawBayerSkyGradient(
    ctx,
    0,
    0,
    HIRES_W,
    324,
    ['#050c1d', '#091731', '#0f2547', '#16355c', '#1e466e'],
    2
  );

  // Subtle milky-way diagonal nebula shimmer in Bayer pixel stipples
  ctx.fillStyle = 'rgba(125, 211, 252, 0.08)';
  for (let i = 0; i < 64; i++) {
    const nx = 140 + i * 16 + Math.round(hash2d(i, 91) * 24);
    const ny = 48 + Math.round(i * 2.4 + Math.sin(i * 0.3) * 18);
    ctx.fillRect(nx, ny, 14, 6);
  }

  // 2. Distant Misty Coastal Cliffs & Headland Silhouettes framing left & right horizons
  // Left rocky cape
  ctx.fillStyle = '#0c1f35';
  ctx.beginPath();
  ctx.moveTo(0, 326);
  ctx.lineTo(0, 260);
  ctx.lineTo(54, 248);
  ctx.lineTo(122, 274);
  ctx.lineTo(188, 286);
  ctx.lineTo(256, 312);
  ctx.lineTo(318, 326);
  ctx.closePath();
  ctx.fill();
  // Crisp moonlit ridge rim on left cliff
  drawPixelLine(ctx, 2, 260, 54, 248, '#28527a', 2);
  drawPixelLine(ctx, 54, 248, 122, 274, '#28527a', 2);

  // Right distant sea stacks & headland
  ctx.fillStyle = '#0c1f35';
  ctx.beginPath();
  ctx.moveTo(960, 326);
  ctx.lineTo(1038, 304);
  ctx.lineTo(1118, 278);
  ctx.lineTo(1190, 254);
  ctx.lineTo(1280, 246);
  ctx.lineTo(1280, 326);
  ctx.closePath();
  ctx.fill();
  drawPixelLine(ctx, 1118, 278, 1190, 254, '#28527a', 2);
  drawPixelLine(ctx, 1190, 254, 1278, 246, '#28527a', 2);

  // 3. Deep Night Ocean Surface (y = 316..488) with Bayer horizon bands
  drawBayerSkyGradient(
    ctx,
    0,
    316,
    HIRES_W,
    172,
    ['#133a5c', '#0e2d4a', '#092038', '#061629'],
    2
  );

  // 4. Exterior Iron Gallery Balustrade & Stone Parapet (y = 414..512)
  pFill(ctx, 0, 414, HIRES_W, 6, '#15202e');
  pFill(ctx, 0, 414, HIRES_W, 2, '#475569');
  for (let bx = 24; bx < HIRES_W; bx += 32) {
    pFill(ctx, bx, 420, 4, 52, '#172334');
    pFill(ctx, bx + 1, 420, 1, 52, '#3b4e68');
  }
  // Curved parapet dado wall beneath panoramic glass
  drawBevelPanel(ctx, 0, 470, HIRES_W, 42, '#243345', OUTLINE, 2);
  pFill(ctx, 0, 470, HIRES_W, 6, '#c89b4b');
  pFill(ctx, 0, 470, HIRES_W, 2, '#fef08a');
  drawRivetStripHiRes(ctx, 20, 488, 32, 40, 0, '#94a3b8', '#475569', '#0f172a');

  // 5. Starlight Lantern Deck Brass-Inlaid Circular Floor (y = 512..640)
  pFill(ctx, 0, 512, HIRES_W, 128, '#1a2738');
  // Radial deck planking / brass seam inlays converging gently toward lens center
  for (let i = -8; i <= 8; i++) {
    const topX = 640 + i * 76;
    const botX = 640 + i * 96;
    drawPixelLine(ctx, topX, 516, botX, 638, '#283c54', 2);
  }
  pFill(ctx, 0, 512, HIRES_W, 6, '#d4a64a');
  pFill(ctx, 0, 512, HIRES_W, 2, '#fef08a');
  // Etched celestial brass ring inlaid in deck floor
  drawPixelEllipseRing(ctx, 640, 568, 420, 32, 3, 'rgba(212, 166, 74, 0.36)');
  drawPixelEllipseRing(ctx, 640, 568, 320, 22, 2, 'rgba(103, 232, 249, 0.28)');
}

function drawLanternDeckFloorHiRes(
  ctx: CanvasRenderingContext2D,
  state: LighthouseRenderState,
  isHd = false
): void {
  const t = state.time;
  const sym = clamp01(state.symphonyProgress);
  const ignite = clamp01(state.beaconIgniteProgress ?? sym);
  const brightBoost = Math.max(
    state.stageCue === 'starlight_symphony' ? Math.max(sym, 0.85) : sym,
    ignite
  );
  const shutterOpen = ignite; // 0 = twin brass storm shutters partly closed, 1 = wide open!
  const igniteSurge = Math.sin(ignite * Math.PI);

  if (isHd) {
    // Clean Layer-1 Live Sweeping Fresnel Starlight Beams + Shutter Pull Lever over 1280×720 HD Lantern Deck!
    const lensCx = 640;
    const lensCy = 278;
    const beamAngle = Math.sin(t * (0.55 + brightBoost * 0.45)) * (0.22 + ignite * 0.1);
    const beamAlpha = (state.allCluesCollected ? 0.2 : 0.12) + brightBoost * 0.36 + igniteSurge * 0.14;
    const beamSpreadScale = 0.72 + shutterOpen * 0.46;
    ctx.save();
    try {
      ctx.translate(lensCx, lensCy);
      for (const side of [-1, 1]) {
        ctx.save();
        try {
          ctx.rotate(side * (0.04 + beamAngle * 0.46));
          ctx.fillStyle = `rgba(56, 189, 248, ${(beamAlpha * 0.46).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(0, -Math.round(28 * beamSpreadScale));
          ctx.lineTo(side * 760, -Math.round(200 * beamSpreadScale));
          ctx.lineTo(side * 760, Math.round(126 * beamSpreadScale));
          ctx.lineTo(0, Math.round(28 * beamSpreadScale));
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = `rgba(253, 224, 71, ${(beamAlpha * 0.68).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(0, -Math.round(12 * beamSpreadScale));
          ctx.lineTo(side * 760, -Math.round(68 * beamSpreadScale));
          ctx.lineTo(side * 760, Math.round(42 * beamSpreadScale));
          ctx.lineTo(0, Math.round(12 * beamSpreadScale));
          ctx.closePath();
          ctx.fill();
        } finally {
          ctx.restore();
        }
      }
    } finally {
      ctx.restore();
    }

    // Radiant Core Glow on real HD Fresnel lens (cx=640, cy=278)
    const prismGlow = state.allCluesCollected || brightBoost > 0.2;
    const prismPulse = 0.84 + 0.16 * Math.sin(t * (state.allCluesCollected ? 4.8 : 2.3));
    const glowScale = (prismGlow ? 1.05 : 0.72) + shutterOpen * 0.42 + igniteSurge * 0.25;
    drawLayeredGlow(
      ctx,
      lensCx,
      lensCy,
      128 * glowScale * prismPulse,
      116 * glowScale * prismPulse,
      253,
      224,
      71,
      Math.min(0.68, (prismGlow ? 0.34 : 0.18) + brightBoost * 0.32),
      4
    );

    // Interactive Fresnel Optical-Shutter Pull Lever mounted cleanly right of lens base (hi-res fLeverX=822, fLeverY=496 -> logical x=384..438, y=208..276)
    const fLeverX = 822;
    const fLeverY = 496;
    drawBevelPanel(ctx, fLeverX - 24, fLeverY - 12, 48, 62, '#1e293b', OUTLINE, 2);
    drawBevelPanel(ctx, fLeverX - 30, fLeverY + 42, 60, 12, '#664319', OUTLINE, 2);
    drawPixelEllipseRing(ctx, fLeverX, fLeverY, 24, 24, 5, '#b88d42');
    const beaconJewelCol =
      shutterOpen >= 0.5 ? '#67e8f9' : Math.sin(t * 5.2) > 0 ? '#f59e0b' : '#dc2626';
    pFill(ctx, fLeverX - 6, fLeverY + 14, 12, 12, OUTLINE);
    pFill(ctx, fLeverX - 4, fLeverY + 16, 8, 8, beaconJewelCol);
    drawLayeredGlow(
      ctx,
      fLeverX,
      fLeverY + 20,
      24,
      20,
      shutterOpen >= 0.5 ? 56 : 245,
      shutterOpen >= 0.5 ? 189 : 158,
      shutterOpen >= 0.5 ? 248 : 11,
      shutterOpen >= 0.5 ? 0.48 : 0.26,
      2
    );
    const fAng = lerpNum(-0.14, 1.15, shutterOpen);
    const fGripX = Math.round(fLeverX + Math.sin(fAng) * 58);
    const fGripY = Math.round(fLeverY - Math.cos(fAng) * 58);
    drawPixelLine(ctx, fLeverX, fLeverY, fGripX, fGripY, OUTLINE, 10);
    drawPixelLine(ctx, fLeverX, fLeverY, fGripX, fGripY, '#d4a64a', 6);
    fillPixelEllipse(ctx, fGripX, fGripY, 10, 10, OUTLINE);
    fillPixelEllipse(ctx, fGripX, fGripY, 8, 8, shutterOpen >= 0.5 ? '#0284c7' : '#b45309');
    fillPixelEllipse(ctx, fLeverX, fLeverY, 8, 8, OUTLINE);
    fillPixelEllipse(ctx, fLeverX, fLeverY, 5, 5, '#fbbf24');
    return;
  }

  // 1. Dynamic Starlight Sky Brightening during Finale Symphony
  if (brightBoost > 0.02) {
    ctx.fillStyle = `rgba(36, 118, 168, ${(brightBoost * 0.28).toFixed(3)})`;
    ctx.fillRect(0, 0, HIRES_W, 324);
  }

  // 2. Twinkling Starry Constellations & 4-Point Cross-Sparkle Stars
  for (let s = 0; s < 86; s++) {
    const sx = Math.floor(hash2d(s * 13, 101) * (HIRES_W - 40)) + 20;
    const sy = Math.floor(hash2d(s * 29, 207) * 246) + 46;
    const twinkle = 0.38 + 0.62 * Math.sin(t * 2.3 + s * 1.7);
    const isGold = s % 5 === 0;
    ctx.fillStyle = isGold
      ? `rgba(254, 240, 138, ${twinkle.toFixed(2)})`
      : `rgba(224, 242, 254, ${twinkle.toFixed(2)})`;
    if (s % 11 === 0) {
      // Crisp 4-point pixel sparkle star
      ctx.fillRect(sx - 1, sy - 4, 2, 8);
      ctx.fillRect(sx - 4, sy - 1, 8, 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${twinkle.toFixed(2)})`;
      ctx.fillRect(sx - 1, sy - 1, 2, 2);
    } else if (s % 4 === 0) {
      ctx.fillRect(sx, sy, 3, 3);
    } else {
      ctx.fillRect(sx, sy, 2, 2);
    }
  }

  // 3. Luminous Crescent Moon & Soft Layered Halo (upper right)
  drawLayeredGlow(ctx, 1028, 124, 72, 72, 186, 230, 253, 0.24, 4);
  fillPixelEllipse(ctx, 1028, 124, 22, 22, '#f0f9ff');
  fillPixelEllipse(ctx, 1025, 121, 18, 18, '#ffffff');
  fillPixelEllipse(ctx, 1038, 118, 18, 18, '#0c1c36');

  // 4. Shimmering Sea Wave Ripples & Moon-Path Reflections
  for (let w = 0; w < 38; w++) {
    const wx =
      ((w * 67 + Math.floor(t * (18 + (w % 4) * 6))) % (HIRES_W + 80)) - 40;
    const wy = 328 + (w % 10) * 14;
    const ww = 20 + (w % 5) * 12;
    ctx.fillStyle =
      w % 3 === 0
        ? `rgba(103, 232, 249, ${(0.22 + brightBoost * 0.28).toFixed(2)})`
        : `rgba(253, 224, 71, ${(0.14 + brightBoost * 0.28).toFixed(2)})`;
    ctx.fillRect(wx, wy, ww, 3);
  }

  // 5. Distant Midnight Mail Ship 「星潮号」 Silhouette (sails closer & lights up brightly in finale!)
  const shipX = Math.round(lerpNum(1056, 868, brightBoost));
  const shipY = Math.round(332 + Math.sin(t * 2.1) * 3);
  const shipAlpha = 0.3 + brightBoost * 0.7;
  ctx.save();
  try {
    ctx.globalAlpha = shipAlpha;
    // Wake ripples behind stern
    pFill(ctx, shipX + 46, shipY + 18, 38, 3, 'rgba(186, 230, 253, 0.55)');
    pFill(ctx, shipX + 62, shipY + 23, 24, 2, 'rgba(186, 230, 253, 0.35)');
    // Hull & dark keel
    drawBevelPanel(ctx, shipX - 48, shipY, 96, 18, '#1e293b', OUTLINE, 2);
    pFill(ctx, shipX - 42, shipY + 16, 84, 6, '#0f172a');
    pFill(ctx, shipX - 46, shipY + 4, 92, 2, '#f59e0b'); // gold sheer stripe
    // Cabin deckhouse & crimson-banded steam funnel
    drawBevelPanel(ctx, shipX - 24, shipY - 16, 46, 16, '#334155', OUTLINE, 2);
    drawBevelPanel(ctx, shipX + 4, shipY - 30, 12, 16, '#9f1239', OUTLINE, 2);
    pFill(ctx, shipX + 4, shipY - 30, 12, 5, '#0f172a');
    // Mast, crow's nest & rigging
    pFill(ctx, shipX - 14, shipY - 46, 4, 32, '#cbd5e1');
    drawPixelLine(ctx, shipX - 12, shipY - 42, shipX - 42, shipY, '#64748b', 1);
    drawPixelLine(ctx, shipX - 12, shipY - 42, shipX + 26, shipY - 8, '#64748b', 1);
    // Warm golden cabin portholes & masthead star lantern
    for (const px0 of [-18, -4, 10]) {
      pFill(ctx, shipX + px0, shipY - 10, 6, 6, '#fef08a');
    }
    pFill(ctx, shipX - 15, shipY - 48, 6, 6, '#fef9c3');
    if (brightBoost > 0.2) {
      drawLayeredGlow(ctx, shipX, shipY - 12, 72, 38, 253, 224, 71, 0.36 * brightBoost, 3);
    }
  } finally {
    ctx.restore();
  }

  // 6. Drifting Silver Sea Fog Banks (physically part outward away from the blazing Fresnel beam!)
  const fogDensity = Math.max(0.14, 1 - brightBoost * 0.8);
  const mistPart = Math.round(brightBoost * 240);
  for (let f = 0; f < 8; f++) {
    const rawFx = ((f * 204 + t * (16 + (f % 3) * 8)) % (HIRES_W + 320)) - 160;
    const sideDir = f % 2 === 0 ? -1 : 1;
    const fx = rawFx + sideDir * mistPart;
    const fy = 304 + (f % 3) * 34;
    drawLayeredGlow(ctx, fx, fy, 156, 30, 186, 230, 253, 0.18 * fogDensity, 3);
  }

  // 7. Sweeping Volumetric Golden-Cyan Fresnel Starlight Beams (ZERO blur — pure layered polygons!)
  const beamAngle = Math.sin(t * (0.55 + brightBoost * 0.45)) * (0.24 + ignite * 0.1);
  const beamAlpha =
    (state.allCluesCollected ? 0.2 : 0.12) +
    brightBoost * 0.36 +
    igniteSurge * 0.14;
  const beamSpreadScale = 0.72 + shutterOpen * 0.46;
  const lensCx = 640;
  const lensCy = 304;
  ctx.save();
  try {
    ctx.translate(lensCx, lensCy);
    for (const side of [-1, 1]) {
      ctx.save();
      try {
        ctx.rotate(side * (0.04 + beamAngle * 0.46));
        // Layer 1: Wide outer cyan starlight atmosphere wing
        ctx.fillStyle = `rgba(56, 189, 248, ${(beamAlpha * 0.56).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, -Math.round(30 * beamSpreadScale));
        ctx.lineTo(side * 760, -Math.round(216 * beamSpreadScale));
        ctx.lineTo(side * 760, Math.round(134 * beamSpreadScale));
        ctx.lineTo(0, Math.round(30 * beamSpreadScale));
        ctx.closePath();
        ctx.fill();
        // Layer 2: Mid warm amber-gold volumetric beam
        ctx.fillStyle = `rgba(251, 191, 36, ${(beamAlpha * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, -Math.round(18 * beamSpreadScale));
        ctx.lineTo(side * 760, -Math.round(126 * beamSpreadScale));
        ctx.lineTo(side * 760, Math.round(74 * beamSpreadScale));
        ctx.lineTo(0, Math.round(18 * beamSpreadScale));
        ctx.closePath();
        ctx.fill();
        // Layer 3: Bright golden core ray
        ctx.fillStyle = `rgba(253, 224, 71, ${(beamAlpha * 0.86).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, -Math.round(10 * beamSpreadScale));
        ctx.lineTo(side * 760, -Math.round(64 * beamSpreadScale));
        ctx.lineTo(side * 760, Math.round(36 * beamSpreadScale));
        ctx.lineTo(0, Math.round(10 * beamSpreadScale));
        ctx.closePath();
        ctx.fill();
        // Layer 4: Crisp white-gold inner focal filament
        ctx.fillStyle = `rgba(254, 249, 195, ${(beamAlpha * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.lineTo(side * 760, -Math.round(24 * beamSpreadScale));
        ctx.lineTo(side * 760, Math.round(14 * beamSpreadScale));
        ctx.lineTo(0, 4);
        ctx.closePath();
        ctx.fill();
        // Extra cyan prism focus spear when Fresnel shutters open wide
        if (shutterOpen > 0.15) {
          ctx.fillStyle = `rgba(103, 232, 249, ${(0.34 * shutterOpen).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(0, -6);
          ctx.lineTo(side * 760, -38);
          ctx.lineTo(side * 760, 22);
          ctx.lineTo(0, 6);
          ctx.closePath();
          ctx.fill();
        }
        // Pixel sparkles dancing inside beam rays
        const raySparkCount = shutterOpen > 0.25 ? 12 : 7;
        for (let sp = 0; sp < raySparkCount; sp++) {
          const dist = 80 + ((sp * 72 + t * (55 + shutterOpen * 45)) % 560);
          const spread = Math.sin(t * 2.8 + sp * 2.3) * (dist * 0.08);
          const a = 0.4 + 0.6 * Math.sin(t * 5 + sp);
          ctx.fillStyle =
            sp % 2 === 0
              ? `rgba(254, 249, 195, ${(a * (0.5 + brightBoost * 0.5)).toFixed(2)})`
              : `rgba(165, 243, 252, ${(a * (0.5 + brightBoost * 0.5)).toFixed(2)})`;
          ctx.fillRect(Math.round(side * dist), Math.round(spread), sp % 3 === 0 ? 4 : 3, 3);
        }
      } finally {
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }

  // 8. Panoramic Wrought-Iron & Curved Glass Cupola Dome Mullions
  // Curved cupola cornice header
  pFill(ctx, 0, 0, HIRES_W, 44, '#0f172a');
  pFill(ctx, 0, 44, HIRES_W, 8, '#b88d42');
  pFill(ctx, 0, 44, HIRES_W, 2, '#fef08a');
  // Curved wrought-iron dome ribs curving slightly inward toward top
  for (let i = 0; i < 8; i++) {
    const botX = 104 + i * 152;
    const topX = Math.round(640 + (botX - 640) * 0.88);
    drawPixelLine(ctx, topX, 48, botX, 472, '#1a2536', 8);
    drawPixelLine(ctx, topX - 1, 48, botX - 1, 472, '#475569', 2);
    // Brass rib rosette bolts at cornice & sill
    pFill(ctx, topX - 4, 52, 8, 8, '#c89b4b');
    pFill(ctx, botX - 4, 464, 8, 8, '#c89b4b');
  }
  // Curved transom arch bar across upper cupola glass
  for (let tx = 0; tx < HIRES_W; tx += 8) {
    const norm = (tx - 640) / 640;
    const ty = Math.round(92 + norm * norm * 24);
    pFill(ctx, tx, ty, 8, 4, '#1e293b');
    pFill(ctx, tx, ty, 8, 1, '#64748b');
  }

  // 9. CENTERPIECE GIANT SCULPTED BRASS & CRYSTAL FRESNEL LENS ASSEMBLY (cx = 640, cy = 304)
  // Ornate octagonal brass pedestal base (x = 568..712, y = 402..514)
  drawBevelPanel(ctx, 560, 496, 160, 18, '#664319', OUTLINE, 2);
  drawBevelPanel(ctx, 572, 404, 136, 96, '#825723', OUTLINE, 2);
  drawBevelPanel(ctx, 588, 418, 104, 70, '#a87832', OUTLINE, 2);
  drawBevelPanel(ctx, 608, 430, 64, 46, '#1e293b', OUTLINE, 2);
  // Spoked brass control handwheel on pedestal front
  drawPixelEllipseRing(ctx, 640, 453, 16, 16, 3, '#fbbf24');
  drawPixelLine(ctx, 626, 453, 654, 453, '#f59e0b', 2);
  drawPixelLine(ctx, 640, 439, 640, 467, '#f59e0b', 2);
  fillPixelEllipse(ctx, 640, 453, 4, 4, '#fef08a');
  // Brass rotation ring track beneath lens cage
  drawBevelPanel(ctx, 566, 392, 148, 14, '#c89b4b', OUTLINE, 2);
  pFill(ctx, 574, 396, 132, 3, '#fef08a');

  // Giant Multi-Tiered Sculpted Crystal Fresnel Prism Drum (x = 576..704, y = 224..394)
  const prismGlow = state.allCluesCollected || brightBoost > 0.2;
  const prismPulse = 0.8 + 0.2 * Math.sin(t * (state.allCluesCollected ? 4.8 : 2.3));
  drawBevelPanel(ctx, 576, 224, 128, 170, '#172233', OUTLINE, 2);

  // Concentric stepped catadioptric crystal prism tiers
  for (let tier = 0; tier < 6; tier++) {
    const ty = 234 + tier * 25;
    const inset = Math.abs(tier - 2.5) > 1.8 ? 10 : 4;
    const tw = 116 - inset * 2;
    const tx = 582 + inset;
    pFill(ctx, tx, ty, tw, 20, prismGlow ? '#22d3ee' : '#0ea5e9');
    pFill(ctx, tx + 6, ty + 3, tw - 12, 13, prismGlow ? '#67e8f9' : '#7dd3fc');
    pFill(ctx, tx + 16, ty + 5, tw - 32, 8, prismGlow ? '#fef08a' : '#e0f2fe');
    pFill(ctx, tx + 28, ty + 7, Math.max(8, tw - 56), 4, '#ffffff');
    // Subtle dark prism facet bevel separator
    pFill(ctx, tx, ty + 20, tw, 2, '#0f172a');
  }

  // Central Bullseye Fresnel Dioptric Jewel (pulsing radiant eye!)
  const bullR = 26;
  drawPixelEllipseRing(ctx, 640, 308, bullR + 4, bullR + 4, 4, '#d4a64a');
  fillPixelEllipse(ctx, 640, 308, bullR, bullR, prismGlow ? '#fef08a' : '#bae6fd');
  fillPixelEllipse(ctx, 640, 308, 17, 17, '#ffffff');

  // Smoothly Rotating Brass Prism Ribs & Parabolic Reflector Mirrors
  const rotPhase = t * (state.counterweightFixed ? 1.8 : 0.72);
  for (let rib = 0; rib < 3; rib++) {
    const a = rotPhase + (rib * Math.PI) / 3;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const rx = Math.round(640 + sinA * 54);
    const front = cosA >= 0;
    pFill(ctx, rx - 3, 224, 7, 170, front ? '#d4a64a' : '#784a18');
    if (front) {
      pFill(ctx, rx - 1, 226, 2, 166, '#fef08a');
    }
  }
  // Rotating side parabolic reflector discs flanking the lens drum
  const mirrorShift = Math.round(Math.cos(rotPhase) * 8);
  drawBevelPanel(ctx, 560 - mirrorShift, 274, 14, 68, '#cfa24e', OUTLINE, 2);
  pFill(ctx, 564 - mirrorShift, 280, 4, 56, '#e0f2fe');
  drawBevelPanel(ctx, 706 + mirrorShift, 274, 14, 68, '#cfa24e', OUTLINE, 2);
  pFill(ctx, 712 + mirrorShift, 280, 4, 56, '#e0f2fe');

  // 9b. Twin Articulated Brass Lens Shutters (菲涅耳青铜光闸挡板) sliding wide open as beaconIgniteProgress 0 -> 1!
  // Top & bottom brass shutter slide tracks flanking the lens cage
  drawBevelPanel(ctx, 520, 220, 240, 8, '#784a18', OUTLINE, 2);
  pFill(ctx, 524, 222, 232, 2, '#fef08a');
  drawBevelPanel(ctx, 520, 388, 240, 8, '#784a18', OUTLINE, 2);
  pFill(ctx, 524, 390, 232, 2, '#fef08a');

  const shutterTravel = Math.round(shutterOpen * 62);
  const shutterW = Math.round(lerpNum(58, 18, shutterOpen));
  const leftShutX = 582 - shutterTravel;
  const rightShutX = 698 - shutterW + shutterTravel;

  for (const sx of [leftShutX, rightShutX]) {
    drawBevelPanel(ctx, sx, 226, shutterW, 164, '#926424', OUTLINE, 2);
    // Horizontal brass louver ribs across each storm shutter door
    for (let ly = 236; ly < 380; ly += 18) {
      pFill(ctx, sx + 4, ly, Math.max(4, shutterW - 8), 5, '#c89b4b');
      pFill(ctx, sx + 4, ly, Math.max(4, shutterW - 8), 2, '#fef08a');
      pFill(ctx, sx + 4, ly + 6, Math.max(4, shutterW - 8), 2, '#451a03');
    }
    // Bright brass leading edge trim catching crystal light
    const edgeX = sx === leftShutX ? sx + shutterW - 4 : sx + 2;
    pFill(ctx, edgeX, 228, 3, 160, '#fde047');
  }
  // Center interlocking brass seam bar when shutters are closed (shutterOpen < 0.08)
  if (shutterOpen < 0.08) {
    pFill(ctx, 638, 226, 4, 164, '#21130d');
    pFill(ctx, 639, 228, 2, 160, '#b88d42');
  }

  // 9c. Interactive Fresnel Optical-Shutter Pull Lever (菲涅耳光闸拉杆) beside Lens Pedestal (hi-res x=748, y=458)
  const fLeverX = 748;
  const fLeverY = 458;
  // Vertical brass linkage rod rising from shutter lever quadrant up to right shutter track
  const rodShift = Math.round(shutterOpen * 16);
  drawPixelLine(ctx, fLeverX - 10, 392, fLeverX - 10, fLeverY - 8 - rodShift, OUTLINE, 8);
  drawPixelLine(ctx, fLeverX - 10, 392, fLeverX - 10, fLeverY - 8 - rodShift, '#c89b4b', 4);
  drawPixelLine(ctx, fLeverX - 11, 392, fLeverX - 11, fLeverY - 8 - rodShift, '#fef08a', 1);
  // Nautical brass throttle housing on pedestal deck
  drawBevelPanel(ctx, 724, 444, 48, 68, '#1e293b', OUTLINE, 2);
  drawBevelPanel(ctx, 718, 498, 60, 14, '#664319', OUTLINE, 2);
  drawPixelEllipseRing(ctx, fLeverX, fLeverY, 26, 26, 5, '#b88d42');
  drawPixelEllipseRing(ctx, fLeverX, fLeverY, 24, 24, 2, '#fef08a');
  // Crystal beacon status indicator jewel on lever pedestal (red-amber closed -> blazing cyan-gold open)
  const beaconJewelCol =
    shutterOpen >= 0.5
      ? '#67e8f9'
      : Math.sin(t * 5.2) > 0
        ? '#f59e0b'
        : '#dc2626';
  pFill(ctx, 742, 474, 12, 12, OUTLINE);
  pFill(ctx, 744, 476, 8, 8, beaconJewelCol);
  pFill(ctx, 745, 477, 3, 3, '#ffffff');
  drawLayeredGlow(
    ctx,
    748,
    480,
    shutterOpen >= 0.5 ? 28 : 22,
    shutterOpen >= 0.5 ? 24 : 18,
    shutterOpen >= 0.5 ? 56 : 245,
    shutterOpen >= 0.5 ? 189 : 158,
    shutterOpen >= 0.5 ? 248 : 11,
    shutterOpen >= 0.5 ? 0.48 : 0.24,
    2
  );
  // Pivoting Brass Fresnel Shutter Throttle Arm: pulls from UPRIGHT CLOSED (-0.14 rad) to ENGAGED TILTED-FORWARD (+1.15 rad)!
  const fAng = lerpNum(-0.14, 1.15, shutterOpen);
  const fGripX = Math.round(fLeverX + Math.sin(fAng) * 60);
  const fGripY = Math.round(fLeverY - Math.cos(fAng) * 60);
  drawPixelLine(ctx, fLeverX, fLeverY, fGripX, fGripY, OUTLINE, 10);
  drawPixelLine(ctx, fLeverX, fLeverY, fGripX, fGripY, '#d4a64a', 6);
  drawPixelLine(ctx, fLeverX - 1, fLeverY - 1, fGripX - 1, fGripY - 1, '#fef9c3', 2);
  fillPixelEllipse(ctx, fGripX, fGripY, 10, 10, OUTLINE);
  fillPixelEllipse(ctx, fGripX, fGripY, 8, 8, shutterOpen >= 0.5 ? '#0284c7' : '#b45309');
  fillPixelEllipse(ctx, fGripX - 2, fGripY - 2, 4, 4, shutterOpen >= 0.5 ? '#bae6fd' : '#fef08a');
  fillPixelEllipse(ctx, fLeverX, fLeverY, 9, 9, OUTLINE);
  fillPixelEllipse(ctx, fLeverX, fLeverY, 6, 6, '#fbbf24');

  // Ornate Brass Crown Cap, Ventilator Dome & Spire Finial atop Lens
  drawBevelPanel(ctx, 588, 202, 104, 24, '#b88d42', OUTLINE, 2);
  pFill(ctx, 594, 206, 92, 4, '#fef08a');
  drawBevelPanel(ctx, 610, 182, 60, 22, '#cfa24e', OUTLINE, 2);
  fillPixelEllipse(ctx, 640, 182, 24, 12, '#d4a64a');
  pFill(ctx, 636, 152, 8, 28, '#fef08a');
  fillPixelEllipse(ctx, 640, 150, 7, 7, '#fde047');

  // Radiant Core Layered Glow around Fresnel Prism (surges dramatically when shutters open!)
  const glowScale = (prismGlow ? 1.05 : 0.72) + shutterOpen * 0.42 + igniteSurge * 0.25;
  drawLayeredGlow(
    ctx,
    640,
    308,
    132 * glowScale * prismPulse,
    118 * glowScale * prismPulse,
    253,
    224,
    71,
    Math.min(0.75, (prismGlow ? 0.36 : 0.18) + brightBoost * 0.34),
    4
  );
  drawLayeredGlow(
    ctx,
    640,
    308,
    76 * glowScale * prismPulse,
    72 * glowScale * prismPulse,
    103,
    232,
    249,
    Math.min(0.65, (prismGlow ? 0.28 : 0.14) + shutterOpen * 0.32),
    3
  );
  // Crisp radial starlight flare ring erupting as shutters part
  if (igniteSurge > 0.08) {
    const burstR = Math.round(44 + shutterOpen * 165);
    drawPixelEllipseRing(
      ctx,
      640,
      308,
      burstR,
      Math.round(burstR * 0.85),
      3,
      `rgba(103, 232, 249, ${(0.62 * igniteSurge).toFixed(2)})`
    );
    drawPixelEllipseRing(
      ctx,
      640,
      308,
      Math.round(burstR * 0.68),
      Math.round(burstR * 0.58),
      2,
      `rgba(254, 240, 138, ${(0.58 * igniteSurge).toFixed(2)})`
    );
  }

  // 10. Left Spiral Stairway Hatch Down to 3F
  if (!isHd) {
    drawSpiralStairwayHiRes(ctx, 'left', 'down', t, state.hoveredHotspotId === 'stairs_down');
  }
}

// ============================================================================
// Offscreen 1280×720 Static Floor Backdrop Cache
// ============================================================================

/** Release cached offscreen floor backdrop canvases to reclaim VRAM on unmount. */
export function disposeLighthouseMysteryRendererCaches(): void {
  for (const c of floorBackdropCache.values()) {
    c.width = 0;
    c.height = 0;
  }
  floorBackdropCache.clear();
  disposeMysteryCastSpriteCache();
}

function getCachedFloorBackdrop(floorId: LighthouseFloorId): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = floorBackdropCache.get(floorId);
  if (cached && cached.width > 0 && cached.height > 0) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = HIRES_W;
  canvas.height = HIRES_H;
  const c = canvas.getContext('2d');
  if (!c) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;

  pFill(c, 0, 0, HIRES_W, HIRES_H, '#090e17');
  switch (floorId) {
    case 'watchroom':
      paintWatchroomStatic(c);
      break;
    case 'logroom':
      paintLogroomStatic(c);
      break;
    case 'clockwork':
      paintClockworkStatic(c);
      break;
    case 'lantern_deck':
    default:
      paintLanternDeckStatic(c);
      break;
  }
  floorBackdropCache.set(floorId, canvas);
  return canvas.width > 0 && canvas.height > 0 ? canvas : null;
}

function drawFloorSceneHiRes(
  ctx: CanvasRenderingContext2D,
  state: LighthouseRenderState
): void {
  // Layer 0: HD Instance Room Backdrop (replaces ONLY static walls/floors; ALL live portholes, gears, levers, Fresnel shutters & stairways render cleanly on top!)
  const hdSceneId = LIGHTHOUSE_HD_SCENE_IDS[state.floorId];
  const drewHd = drawHdInstanceBackdrop(ctx, hdSceneId, LIGHTHOUSE_W, LIGHTHOUSE_H, {
    dawnProgress: clamp01(state.symphonyProgress),
  });

  if (drewHd && floorBackdropCache.size > 0) {
    for (const [cachedFloorId, cachedCanvas] of floorBackdropCache.entries()) {
      if (
        cachedFloorId === state.floorId ||
        isHdSceneReady(LIGHTHOUSE_HD_SCENE_IDS[cachedFloorId])
      ) {
        cachedCanvas.width = 0;
        cachedCanvas.height = 0;
        floorBackdropCache.delete(cachedFloorId);
      }
    }
  }

  beginHiRes(ctx);
  try {
    if (!drewHd) {
      const cached = getCachedFloorBackdrop(state.floorId);
      if (cached && cached.width > 0 && cached.height > 0) {
        ctx.drawImage(cached, 0, 0);
      } else {
        // Non-DOM fallback
        pFill(ctx, 0, 0, HIRES_W, HIRES_H, '#090e17');
        switch (state.floorId) {
          case 'watchroom':
            paintWatchroomStatic(ctx);
            break;
          case 'logroom':
            paintLogroomStatic(ctx);
            break;
          case 'clockwork':
            paintClockworkStatic(ctx);
            break;
          case 'lantern_deck':
          default:
            paintLanternDeckStatic(ctx);
            break;
        }
      }
    }

    switch (state.floorId) {
      case 'watchroom':
        drawWatchroomFloorHiRes(ctx, state, drewHd);
        break;
      case 'logroom':
        drawLogroomFloorHiRes(ctx, state, drewHd);
        break;
      case 'clockwork':
        drawClockworkFloorHiRes(ctx, state, drewHd);
        break;
      case 'lantern_deck':
      default:
        drawLanternDeckFloorHiRes(ctx, state, drewHd);
        break;
    }
  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Unified Town-Grade 72×96 Marine Cast Mapping & Compact Overlays
// ============================================================================

function speciesToMysterySpriteId(species: LighthouseSpecies): MysteryCastSpriteId {
  switch (species) {
    case 'seagull_captain':
      return 'seagull_captain';
    case 'sea_otter_postman':
      return 'otter_postman';
    case 'beluga_meteorologist':
    default:
      return 'beluga_officer';
  }
}

function drawUnifiedMarineActor(
  ctx: CanvasRenderingContext2D,
  actor: LighthouseRenderActor,
  state: LighthouseRenderState,
  timeMs: number
): void {
  const spriteId = speciesToMysterySpriteId(actor.species);
  const walkBob = actor.walking ? Math.abs(Math.sin(state.time * 12)) * 2.5 : 0;
  const lift = Math.round(actor.hopOffset + walkBob);
  const highlight =
    state.hoveredHotspotId === actor.id || state.nearbyHotspotId === actor.id;

  ctx.save();
  try {
    if (lift > 0) {
      ctx.translate(0, -lift);
    }
    drawMysteryCastSprite(ctx, spriteId, actor.x, actor.y, {
      timeMs,
      facing: actor.facing,
      speaking: Boolean(actor.isSpeaking),
      highlight,
      scale: 1.5,
      bobPhase: actor.x * 0.03,
    });
  } finally {
    ctx.restore();
  }
}

function drawMarineActorEmote(
  ctx: CanvasRenderingContext2D,
  actor: LighthouseRenderActor,
  time: number
): void {
  if (!actor.emote || actor.emote === 'none') return;
  const cx = Math.round(actor.x + (actor.isSpeaking ? 18 : 0));
  const cy = Math.round(actor.y);
  const bob = Math.round(Math.sin(time * 5.2 + actor.x) * 2.5);
  const ey = Math.max(18, cy - 94 - Math.round(actor.hopOffset) + bob);
  const emoteColMap: Record<Exclude<LighthouseEmoteId, 'none'>, string> = {
    idea: '#fde047',
    sparkle: '#fef08a',
    music: '#67e8f9',
    sweat: '#93c5fd',
    shock: '#fca5a5',
    heart: '#fde047',
  };
  const col = emoteColMap[actor.emote];
  drawSteppedPill(
    ctx,
    cx - 10,
    ey - 8,
    20,
    16,
    'rgba(15, 23, 42, 0.92)',
    col,
    'rgba(255,255,255,0.45)'
  );
  // Crisp integer-pixel emote icons (zero blurry OS emoji on canvas)
  ctx.save();
  try {
    switch (actor.emote) {
      case 'idea':
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 3, ey - 5, 6, 5);
        ctx.fillRect(cx - 2, ey - 6, 4, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 2, ey - 4, 2, 2);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cx - 2, ey, 4, 3);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(cx - 6, ey - 3, 2, 1);
        ctx.fillRect(cx + 4, ey - 3, 2, 1);
        break;
      case 'sparkle':
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(cx - 4, ey - 1, 9, 1);
        ctx.fillRect(cx, ey - 5, 1, 9);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 1, ey - 2, 3, 3);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx + 4, ey - 4, 2, 2);
        ctx.fillRect(cx - 5, ey + 2, 2, 2);
        break;
      case 'music':
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(cx - 3, ey - 5, 2, 7);
        ctx.fillRect(cx - 5, ey + 1, 4, 3);
        ctx.fillRect(cx + 3, ey - 4, 2, 7);
        ctx.fillRect(cx + 1, ey + 2, 4, 3);
        ctx.fillRect(cx - 2, ey - 5, 7, 2);
        break;
      case 'sweat':
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx - 1, ey - 5, 2, 2);
        ctx.fillRect(cx - 2, ey - 3, 4, 4);
        ctx.fillRect(cx - 3, ey - 1, 6, 4);
        ctx.fillRect(cx - 2, ey + 3, 4, 1);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(cx - 2, ey - 1, 1, 3);
        break;
      case 'shock':
        ctx.fillStyle = '#f87171';
        ctx.fillRect(cx - 1, ey - 5, 3, 6);
        ctx.fillRect(cx - 1, ey + 3, 3, 2);
        ctx.fillStyle = '#fecaca';
        ctx.fillRect(cx - 1, ey - 5, 1, 3);
        break;
      case 'heart':
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx - 4, ey - 4, 3, 3);
        ctx.fillRect(cx + 1, ey - 4, 3, 3);
        ctx.fillRect(cx - 5, ey - 3, 10, 3);
        ctx.fillRect(cx - 4, ey, 8, 2);
        ctx.fillRect(cx - 2, ey + 2, 4, 2);
        ctx.fillRect(cx - 1, ey + 4, 2, 1);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(cx - 4, ey - 3, 2, 1);
        break;
    }
  } finally {
    ctx.restore();
  }
}

interface NameTagBox {
  label: string;
  cx: number;
  y: number;
  speaking: boolean;
  isPlayer: boolean;
  pillW: number;
  pillX: number;
}

function drawAllNameplatesNonOverlapping(
  ctx: CanvasRenderingContext2D,
  state: LighthouseRenderState
): void {
  ctx.save();
  try {
    ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';

    const lhFloorY = getLighthouseFloorY(state.floorId);
    const lhDelta = lhFloorY - LIGHTHOUSE_FLOOR_Y;
    const tags: NameTagBox[] = state.actors.map((actor) => {
      const label = actor.name;
      const tw = Math.ceil(ctx.measureText(label).width);
      const pillW = Math.max(34, tw + (actor.isSpeaking ? 16 : 12));
      const pillX = Math.max(
        6,
        Math.min(LIGHTHOUSE_W - pillW - 6, Math.round(actor.x - pillW / 2))
      );
      return {
        label,
        cx: Math.round(actor.x),
        y: Math.round(actor.y + lhDelta) + 6,
        speaking: Boolean(actor.isSpeaking),
        isPlayer: false,
        pillW,
        pillX,
      };
    });

    const pillH = 13;
    const safeBottomY = 316;
    const pLabel = state.playerName || '旅人';
    const pTw = Math.ceil(ctx.measureText(pLabel).width);
    const pPillW = Math.max(34, pTw + (state.playerSpeaking ? 16 : 12));
    const pBelowY = lhFloorY + 6;
    const pTagY =
      lhFloorY >= 304 || pBelowY + pillH > safeBottomY
        ? Math.max(16, Math.round(lhFloorY - state.playerHopY - 80 - pillH))
        : pBelowY;
    tags.push({
      label: pLabel,
      cx: Math.round(state.playerX),
      y: pTagY,
      speaking: state.playerSpeaking,
      isPlayer: true,
      pillW: pPillW,
      pillX: Math.max(
        6,
        Math.min(LIGHTHOUSE_W - pPillW - 6, Math.round(state.playerX - pPillW / 2))
      ),
    });

    // Gently resolve horizontal collisions per vertical band so compact name tags never overlap
    const gap = 4;
    for (const band of [tags.filter((t) => t.y < 260), tags.filter((t) => t.y >= 260)]) {
      band.sort((a, b) => a.pillX - b.pillX);
      for (let i = 1; i < band.length; i++) {
        const prev = band[i - 1];
        const cur = band[i];
        if (cur.pillX < prev.pillX + prev.pillW + gap) {
          cur.pillX = Math.min(LIGHTHOUSE_W - cur.pillW - 6, prev.pillX + prev.pillW + gap);
        }
      }
      for (let i = band.length - 2; i >= 0; i--) {
        const next = band[i + 1];
        const cur = band[i];
        if (cur.pillX + cur.pillW + gap > next.pillX) {
          cur.pillX = Math.max(6, next.pillX - cur.pillW - gap);
        }
      }
    }

    for (const tag of tags) {
      const borderCol = tag.speaking
        ? '#fbbf24'
        : tag.isPlayer
          ? '#38bdf8'
          : '#64748b';
      const topHi = tag.speaking
        ? 'rgba(254, 240, 138, 0.78)'
        : tag.isPlayer
          ? 'rgba(125, 211, 252, 0.5)'
          : 'rgba(148, 163, 184, 0.45)';
      drawSteppedPill(
        ctx,
        tag.pillX,
        tag.y,
        tag.pillW,
        pillH,
        tag.speaking ? 'rgba(28, 22, 46, 0.94)' : 'rgba(15, 23, 42, 0.88)',
        borderCol,
        topHi
      );
      if (tag.speaking) {
        const pip = Math.sin(state.time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
        rect(ctx, tag.pillX + 3, tag.y + 6, 2, 2, pip);
        rect(ctx, tag.pillX + tag.pillW - 5, tag.y + 6, 2, 2, pip);
      }
      ctx.fillStyle = tag.speaking
        ? '#fef08a'
        : tag.isPlayer
          ? '#e0f2fe'
          : '#f1f5f9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag.label, tag.pillX + Math.floor(tag.pillW / 2), tag.y + 7);
    }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Interactive Clue Beacons, Walk Target Ripple & Stairway Signposts
// ============================================================================

function drawWalkTargetBeacon(
  ctx: CanvasRenderingContext2D,
  x: number,
  time: number,
  floorY = LIGHTHOUSE_FLOOR_Y
): void {
  const pulse = (time * 2.4) % 1;
  const rx = Math.round(8 + pulse * 14);
  const ry = Math.round(3 + pulse * 5);
  const alpha = (1 - pulse) * 0.75;
  drawPixelEllipseRing(
    ctx,
    Math.round(x),
    floorY + 2,
    rx,
    ry,
    1,
    `rgba(125, 211, 252, ${alpha.toFixed(2)})`
  );
}

function drawCluesAndStairBeacons(
  ctx: CanvasRenderingContext2D,
  state: LighthouseRenderState
): void {
  if (!state.showInteractiveMarkers) return;
  const t = state.time;

  // 1. Clue, Mechanism Lever & Prism Lens Frames (always show hovered item cleanly; show all when state.showHints === true)
  for (const clue of state.clues) {
    const isHovered = state.hoveredHotspotId === clue.id;
    if (!state.showHints && !isHovered) continue;
    const cx = Math.round(clue.x + clue.w / 2);
    const active = isHovered || state.nearbyHotspotId === clue.id;
      const pulse = 0.65 + 0.35 * Math.sin(t * 4.4 + clue.x * 0.04);
      const x1 = Math.round(clue.x);
      const y1 = Math.round(clue.y);
      const rw = Math.round(clue.w);
      const rh = Math.round(clue.h);
      const x2 = x1 + rw;
      const y2 = y1 + rh;
      const arm = Math.min(10, Math.max(6, Math.floor(Math.min(rw, rh) * 0.25)));

      const isTabooTrap = Boolean(clue.isTabooTrap);
      const isCyanHighlight = Boolean(
        !isTabooTrap &&
          ((clue.isFinaleTrigger && clue.finaleReady) || clue.isMechanismLever)
      );
      const isDoneClue = Boolean(
        !isTabooTrap &&
          clue.inspected &&
          !clue.isFinaleTrigger &&
          !clue.isMechanismLever
      );

      const borderCol = isTabooTrap
        ? active
          ? '#fda4af'
          : '#ef4444'
        : isDoneClue
          ? active
            ? '#6ee7b7'
            : '#34d399'
          : isCyanHighlight
            ? active
              ? '#a5f3fc'
              : '#38bdf8'
            : active
              ? '#fde047'
              : '#f59e0b';

      // Subtle translucent tint + stepped pixel corner brackets (ZERO strokeRect!)
      ctx.fillStyle = isTabooTrap
        ? `rgba(220, 38, 38, ${(0.12 + 0.08 * pulse).toFixed(2)})`
        : isDoneClue
          ? active
            ? 'rgba(52, 211, 153, 0.14)'
            : 'rgba(16, 185, 129, 0.07)'
          : isCyanHighlight
            ? `rgba(56, 189, 248, ${(0.1 + 0.07 * pulse).toFixed(2)})`
            : active
              ? 'rgba(253, 224, 71, 0.15)'
              : 'rgba(251, 191, 36, 0.08)';
      ctx.fillRect(x1, y1, rw, rh);

      // 4 crisp stepped pixel corner brackets fitted 1:1 to sprite bounds
      ctx.fillStyle = borderCol;
      ctx.fillRect(x1, y1, arm, 2);
      ctx.fillRect(x1, y1, 2, arm);
      ctx.fillRect(x2 - arm, y1, arm, 2);
      ctx.fillRect(x2 - 2, y1, 2, arm);
      ctx.fillRect(x1, y2 - 2, arm, 2);
      ctx.fillRect(x1, y2 - arm, 2, arm);
      ctx.fillRect(x2 - arm, y2 - 2, arm, 2);
      ctx.fillRect(x2 - 2, y2 - arm, 2, arm);
      // Tiny inner corner step pixels for handcrafted frame crispness
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x1, y1, 2, 2);
      ctx.fillRect(x2 - 2, y1, 2, 2);
      ctx.fillRect(x1, y2 - 2, 2, 2);
      ctx.fillRect(x2 - 2, y2 - 2, 2, 2);

      // Clean fitted clue / lever label pill right above bounding box
      const labelText = isDoneClue
        ? `✓ ${clue.label}`
        : `${clue.emoji} ${clue.label}`;
      ctx.save();
      try {
        ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
        const textW = Math.ceil(ctx.measureText(labelText).width);
        const pillW = Math.max(52, Math.min(186, textW + 14));
        const pillH = 16;
        const pillX = Math.max(
          8,
          Math.min(LIGHTHOUSE_W - pillW - 8, Math.round(cx - pillW / 2))
        );
        const pillY = Math.max(36, y1 - 20);

        drawSteppedPill(
          ctx,
          pillX,
          pillY,
          pillW,
          pillH,
          isTabooTrap
            ? 'rgba(42, 8, 16, 0.94)'
            : isDoneClue
              ? 'rgba(8, 32, 26, 0.92)'
              : isCyanHighlight
                ? 'rgba(8, 34, 52, 0.94)'
                : active
                  ? 'rgba(34, 24, 50, 0.94)'
                  : 'rgba(15, 23, 42, 0.9)',
          borderCol,
          isTabooTrap
            ? 'rgba(254, 202, 202, 0.72)'
            : isDoneClue
              ? 'rgba(167, 243, 208, 0.65)'
              : isCyanHighlight
                ? 'rgba(165, 243, 252, 0.8)'
                : 'rgba(254, 249, 195, 0.7)'
        );
        ctx.fillStyle = isTabooTrap
          ? '#fecaca'
          : isDoneClue
            ? '#a7f3d0'
            : isCyanHighlight
              ? '#ecfeff'
              : active
                ? '#fef9c3'
                : '#fde68a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, pillX + Math.floor(pillW / 2), pillY + 8);
      } finally {
        ctx.restore();
      }
  }

  // 2. Stairway Down / Up Floating Signposts
  const drawStairBadge = (
    x: number,
    text: string,
    accentHex: string,
    hovered: boolean,
    recommended: boolean,
    box: LighthouseSpriteHitbox
  ) => {
    const bob = Math.round(Math.sin(t * (recommended ? 5.2 : 3.4)) * (recommended ? 3 : 2));
    const pulse = 0.65 + 0.35 * Math.sin(t * 6.0);

    // When wayfinder recommends this spiral staircase, frame the archway with crisp pulsing pixel corners (zero strokeRect / shadowBlur!)
    if (recommended) {
      const x1 = Math.round(box.x);
      const y1 = Math.round(box.y);
      const x2 = x1 + Math.round(box.w);
      const y2 = y1 + Math.round(box.h);
      const arm = 10;
      ctx.fillStyle = `rgba(251, 191, 36, ${(0.08 + 0.08 * pulse).toFixed(2)})`;
      ctx.fillRect(x1, y1, Math.round(box.w), Math.round(box.h));
      ctx.fillStyle = `rgba(253, 224, 71, ${(0.7 + 0.3 * pulse).toFixed(2)})`;
      ctx.fillRect(x1, y1, arm, 2);
      ctx.fillRect(x1, y1, 2, arm);
      ctx.fillRect(x2 - arm, y1, arm, 2);
      ctx.fillRect(x2 - 2, y1, 2, arm);
      ctx.fillRect(x1, y2 - 2, arm, 2);
      ctx.fillRect(x1, y2 - arm, 2, arm);
      ctx.fillRect(x2 - arm, y2 - 2, arm, 2);
      ctx.fillRect(x2 - 2, y2 - arm, 2, arm);
    }

    ctx.save();
    try {
      ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(text).width);
      const pw = Math.max(58, tw + 14);
      const ph = 17;
      const px0 = Math.max(
        6,
        Math.min(LIGHTHOUSE_W - pw - 6, Math.round(x - pw / 2))
      );
      const py0 = 104 + bob;
      drawSteppedPill(
        ctx,
        px0,
        py0,
        pw,
        ph,
        recommended
          ? 'rgba(42, 24, 6, 0.96)'
          : hovered
            ? 'rgba(14, 34, 54, 0.96)'
            : 'rgba(15, 23, 42, 0.88)',
        recommended || hovered ? '#fde047' : accentHex,
        recommended ? 'rgba(254, 240, 138, 0.9)' : 'rgba(224, 242, 254, 0.6)'
      );
      ctx.fillStyle = recommended || hovered ? '#fef08a' : '#e0f2fe';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, px0 + Math.floor(pw / 2), py0 + 8.5);
    } finally {
      ctx.restore();
    }
  };

  if (state.hasStairsDown && state.stairsDownLabel) {
    drawStairBadge(
      STAIRS_DOWN_X,
      `↓ ${state.stairsDownLabel}`,
      '#f59e0b',
      state.hoveredHotspotId === 'stairs_down',
      state.recommendedStairDir === 'down',
      LIGHTHOUSE_STAIR_HITBOXES.down
    );
  }
  if (state.hasStairsUp && state.stairsUpLabel) {
    drawStairBadge(
      STAIRS_UP_X,
      `↑ ${state.stairsUpLabel}`,
      '#38bdf8',
      state.hoveredHotspotId === 'stairs_up',
      state.recommendedStairDir === 'up',
      LIGHTHOUSE_STAIR_HITBOXES.up
    );
  }
}

// ============================================================================
// Stage Cue Atmospheric Overlays & Foreground Diorama Sill (Native 1280×720)
// ============================================================================

function drawStageCueOverlayHiRes(
  ctx: CanvasRenderingContext2D,
  state: LighthouseRenderState
): void {
  const cue = state.stageCue;
  const t = state.time;

  beginHiRes(ctx);
  try {
    if (cue === 'warm_hearth') {
      const p = 0.85 + 0.15 * Math.sin(t * 5.2);
      drawLayeredGlow(ctx, 260, 448, 224, 152, 251, 146, 60, 0.16 * p, 4);
    } else if (cue === 'mist_swirl') {
      for (let i = 0; i < 6; i++) {
        const fx =
          (((i * 236 - t * (32 + (i % 3) * 12)) % (HIRES_W + 240)) +
            (HIRES_W + 240)) %
            (HIRES_W + 240) -
          120;
        const fy = 532 + (i % 3) * 24;
        drawLayeredGlow(ctx, fx, fy, 128, 28, 148, 220, 242, 0.15, 3);
      }
    } else if (cue === 'clockwork_chime') {
      const cx = 428;
      const cy = 264;
      for (let k = 0; k < 2; k++) {
        const r = 40 + ((t * 96 + k * 72) % 180);
        const a = Math.max(0, 0.36 - r / 520);
        drawPixelEllipseRing(
          ctx,
          cx,
          cy,
          r,
          r,
          3,
          `rgba(253, 224, 71, ${a.toFixed(2)})`
        );
      }
    } else if (cue === 'harmonic_wave') {
      const cx = state.floorId === 'lantern_deck' ? 640 : 910;
      const cy = state.floorId === 'lantern_deck' ? 308 : 374;
      for (let k = 0; k < 3; k++) {
        const r = 48 + ((t * 108 + k * 84) % 260);
        const a = Math.max(0, 0.42 - r / 640);
        drawPixelEllipseRing(
          ctx,
          cx,
          cy,
          r,
          r,
          3,
          `rgba(103, 232, 249, ${a.toFixed(2)})`
        );
      }
    } else if (cue === 'starlight_symphony' || state.symphonyProgress > 0.05) {
      const strength = Math.max(
        state.symphonyProgress,
        cue === 'starlight_symphony' ? 0.85 : 0
      );
      // Shimmering golden-cyan stardust motes floating upward across the glass dome
      for (let m = 0; m < 44; m++) {
        const mx =
          ((m * 61 + t * (20 + (m % 4) * 6)) % (HIRES_W - 48)) + 24;
        const my =
          (((m * 53 - t * (28 + (m % 3) * 10)) % 520) + 520) % 520 + 56;
        const tw = 0.45 + 0.55 * Math.sin(t * 4.2 + m * 1.9);
        ctx.fillStyle =
          m % 2 === 0
            ? `rgba(254, 240, 138, ${(0.85 * tw * strength).toFixed(2)})`
            : `rgba(103, 232, 249, ${(0.85 * tw * strength).toFixed(2)})`;
        const sz = m % 4 === 0 ? 4 : 2;
        ctx.fillRect(Math.round(mx), Math.round(my), sz, sz);
      }
    }
  } finally {
    endHiRes(ctx);
  }
}

function drawForegroundSillHiRes(ctx: CanvasRenderingContext2D, isHd = false): void {
  beginHiRes(ctx);
  try {
    if (isHd) {
      // Sleek 8px maritime trim so full 1280×720 HD lighthouse floor stays 100% unobstructed!
      pFill(ctx, 0, HIRES_H - 8, HIRES_W, 8, '#090e17');
      pFill(ctx, 0, HIRES_H - 10, HIRES_W, 2, '#c89b4b');
      return;
    }
    pFill(ctx, 0, 640, HIRES_W, 80, '#090e17');
    pFill(ctx, 0, 640, HIRES_W, 6, '#1e293b');
    pFill(ctx, 0, 646, HIRES_W, 3, '#c89b4b');
    pFill(ctx, 0, 649, HIRES_W, 2, '#5c3a14');
    // Riveted cast-iron diorama trim band
    drawRivetStripHiRes(ctx, 28, 658, 22, 58, 0, '#94a3b8', '#475569', '#05080f');
  } finally {
    endHiRes(ctx);
  }
}

function drawFloorHorrorDetails(
  ctx: CanvasRenderingContext2D,
  state: LighthouseRenderState
): void {
  const baseIntensity =
    state.horrorIntensity !== undefined
      ? clamp01(state.horrorIntensity)
      : clamp01(1 - state.symphonyProgress);
  const intensity = clamp01(baseIntensity * (1 - clamp01(state.symphonyProgress) * 0.92));
  if (intensity <= 0.02) return;

  // Keep early subtle escalation (0..0.38) clean of heavy dripping bloodstains; ramp grime & dread smoothly
  const allowBlood = intensity >= 0.4;

  switch (state.floorId) {
    case 'watchroom':
      renderHorrorSceneDetails(ctx, state.time, {
        intensity,
        bloodstains: allowBlood
          ? [
              { x: 126, y: 266, scale: 1.05 },
              { x: 138, y: 214, scale: 0.85, drip: intensity >= 0.55 },
              { x: 254, y: 274, scale: 0.9 },
            ]
          : [],
        scratches: [
          { x: 109, y: 186, count: 4, len: 18 },
          { x: 141, y: 192, count: 3, len: 14 },
        ],
        shadowEyes: intensity >= 0.45 ? { x: 184, y: 120, color: '#10b981' } : undefined,
      });
      break;
    case 'logroom':
      renderHorrorSceneDetails(ctx, state.time, {
        intensity,
        bloodstains: allowBlood
          ? [
              { x: 196, y: 264, scale: 0.92 },
              { x: 454, y: 262, scale: 0.82 },
            ]
          : [],
        scratches: [
          { x: 152, y: 208, count: 4, len: 14 },
          { x: 238, y: 208, count: 4, len: 13 },
          { x: 266, y: 220, count: 3, len: 16 },
        ],
        cobwebs: [
          { corner: 'tl', size: 32 },
          { corner: 'tr', size: 30 },
        ],
      });
      break;
    case 'clockwork':
      renderHorrorSceneDetails(ctx, state.time, {
        intensity,
        bloodstains: allowBlood
          ? [
              { x: 214, y: 196, scale: 1.15, drip: intensity >= 0.55 },
              { x: 244, y: 222, scale: 0.95, drip: intensity >= 0.55 },
              { x: 356, y: 215, scale: 1.1, drip: intensity >= 0.55 },
              { x: 226, y: 268, scale: 1.18 },
            ]
          : [],
        scratches: [
          { x: 188, y: 194, count: 4, len: 18 },
          { x: 334, y: 184, count: 4, len: 16 },
        ],
        cobwebs: [
          { corner: 'tl', size: 34 },
          { corner: 'tr', size: 34 },
        ],
      });
      break;
    case 'lantern_deck':
    default:
      renderHorrorSceneDetails(ctx, state.time, {
        intensity: intensity * 0.85,
        bloodstains: allowBlood ? [{ x: 294, y: 266, scale: 0.85 }] : [],
        scratches: [{ x: 356, y: 168, count: 3, len: 12 }],
        shadowEyes: intensity >= 0.65 ? { x: 520, y: 88, color: '#38bdf8' } : undefined,
      });
      break;
  }
}

function buildLighthousePixelcorePreset(
  state: LighthouseRenderState,
  activeHorror: number
): PixelcoreLightingPreset {
  const t = state.time;
  const sym = clamp01(state.symphonyProgress);
  const ignite = clamp01(state.beaconIgniteProgress ?? sym);
  const brightBoost = Math.max(
    state.stageCue === 'starlight_symphony' ? Math.max(sym, 0.85) : sym,
    ignite
  );
  // Keep ambient shade balanced (0.10–0.18) so characters & props always read crisply
  const horrorShift = activeHorror * 0.035;

  switch (state.floorId) {
    case 'watchroom':
      return {
        ambientRgb: '12, 16, 36',
        ambientAlpha: Math.max(0.1, Math.min(0.18, 0.13 + horrorShift - sym * 0.03)),
        edgeVignetteAlpha: 0.13,
        edgeVignetteRgb: '10, 12, 26',
        crevices: [
          { y: 256, thickness: 4, alpha: 0.34 },
          { y: 38, thickness: 3, alpha: 0.24 },
        ],
        shafts: [
          // Left & right brass porthole cold sea-fog shafts
          {
            x: 164,
            y: 102,
            width: 40,
            slantX: 36,
            height: 166,
            rgb: '142, 208, 245',
            alpha: 0.11,
            floorLanding: true,
            motes: 5,
            seed: 11,
          },
          {
            x: 436,
            y: 102,
            width: 40,
            slantX: -28,
            height: 166,
            rgb: '142, 208, 245',
            alpha: 0.1,
            floorLanding: true,
            motes: 5,
            seed: 23,
          },
        ],
        pools: [
          // Potbelly stove hearth embers + warm floor splash
          { x: 74, y: 221, radius: 74, rgb: '255, 184, 92', intensity: 0.24, aspect: 0.78, flicker: 0.08, seed: 1.4 },
          { x: 96, y: 268, radius: 88, rgb: '255, 184, 92', intensity: 0.17, aspect: 0.34, flicker: 0.08, seed: 2.1 },
          // Hanging driftwood ceiling lantern + floor landing pool
          { x: 287, y: 78, radius: 68, rgb: '255, 184, 92', intensity: 0.2, aspect: 0.74, flicker: 0.08, seed: 3.7 },
          { x: 287, y: 268, radius: 98, rgb: '255, 184, 92', intensity: 0.16, aspect: 0.32, flicker: 0.08, seed: 4.5 },
          // Watch desk brass oil lamp
          { x: 458, y: 191, radius: 64, rgb: '255, 184, 92', intensity: 0.22, aspect: 0.8, flicker: 0.08, seed: 5.9 },
        ],
        speculars: [
          { x: 110, y: 274, width: 72, height: 14, rgb: '255, 196, 118', alpha: 0.16, seed: 1 },
          { x: 204, y: 278, width: 54, height: 12, rgb: '142, 208, 245', alpha: 0.12, seed: 2 },
          { x: 294, y: 276, width: 84, height: 14, rgb: '255, 208, 134', alpha: 0.14, seed: 3 },
          { x: 448, y: 274, width: 68, height: 12, rgb: '255, 196, 118', alpha: 0.14, seed: 4 },
        ],
        framing: 'timber_eaves',
        framingColor: '#0d0b18',
      };

    case 'logroom':
      return {
        ambientRgb: '12, 16, 36',
        ambientAlpha: Math.max(0.1, Math.min(0.18, 0.14 + horrorShift - sym * 0.03)),
        edgeVignetteAlpha: 0.14,
        edgeVignetteRgb: '10, 11, 24',
        crevices: [
          { y: 256, thickness: 4, alpha: 0.34 },
          { y: 196, x0: 22, x1: 618, thickness: 2, alpha: 0.18 },
          { y: 38, thickness: 3, alpha: 0.24 },
        ],
        shafts: [
          // Twin arched sea-view window cold sea-fog shafts
          {
            x: 148,
            y: 76,
            width: 44,
            slantX: 40,
            height: 192,
            rgb: '142, 208, 245',
            alpha: 0.11,
            floorLanding: true,
            motes: 5,
            seed: 31,
          },
          {
            x: 492,
            y: 76,
            width: 44,
            slantX: -40,
            height: 192,
            rgb: '142, 208, 245',
            alpha: 0.11,
            floorLanding: true,
            motes: 5,
            seed: 43,
          },
        ],
        pools: [
          // Twin brass pendant lamps + chart table warm reading pool
          { x: 210, y: 68, radius: 66, rgb: '255, 184, 92', intensity: 0.2, aspect: 0.72, flicker: 0.08, seed: 6.1 },
          { x: 434, y: 68, radius: 66, rgb: '255, 184, 92', intensity: 0.2, aspect: 0.72, flicker: 0.08, seed: 7.4 },
          { x: 204, y: 212, radius: 84, rgb: '255, 184, 92', intensity: 0.18, aspect: 0.56, flicker: 0.08, seed: 8.2 },
          { x: 320, y: 274, radius: 112, rgb: '255, 184, 92', intensity: 0.14, aspect: 0.3, flicker: 0.06, seed: 9.0 },
          // Sea-glass mail bottle cabinet aqua luminescence
          { x: 454, y: 206, radius: 66, rgb: '142, 208, 245', intensity: 0.15, aspect: 0.82, flicker: 0.05, seed: 10.3 },
        ],
        speculars: [
          { x: 186, y: 274, width: 76, height: 14, rgb: '142, 208, 245', alpha: 0.13, seed: 5 },
          { x: 320, y: 280, width: 92, height: 14, rgb: '255, 202, 122', alpha: 0.14, seed: 6 },
          { x: 468, y: 274, width: 72, height: 14, rgb: '142, 208, 245', alpha: 0.13, seed: 7 },
        ],
        framing: 'timber_eaves',
        framingColor: '#0d0b18',
      };

    case 'clockwork': {
      const clockworkHd = isHdSceneReady('inst_lighthouse_clockwork');
      return {
        ambientRgb: '11, 14, 34',
        ambientAlpha: Math.max(0.11, Math.min(0.19, 0.15 + horrorShift - sym * 0.03)),
        edgeVignetteAlpha: 0.15,
        edgeVignetteRgb: '9, 10, 22',
        crevices: [
          { y: 256, thickness: 4, alpha: 0.38 },
          { y: 40, thickness: 3, alpha: 0.28 },
        ],
        shafts: [
          // Cold maritime draft shaft entering from upper tower hatch
          {
            x: 56,
            y: 40,
            width: 34,
            slantX: 52,
            height: 224,
            rgb: '142, 208, 245',
            alpha: 0.09,
            floorLanding: true,
            motes: 5,
            seed: 53,
          },
          // Upper bronze gear-well amber shaft
          {
            x: 202,
            y: 44,
            width: 36,
            slantX: 24,
            height: 218,
            rgb: '255, 198, 110',
            alpha: 0.08,
            floorLanding: true,
            motes: 6,
            seed: 61,
          },
        ],
        pools: [
          // Industrial brass cage ceiling lamps + iron walkway pools
          { x: 200, y: 52, radius: 66, rgb: '255, 184, 92', intensity: 0.22, aspect: 0.72, flicker: 0.08, seed: 11.2 },
          { x: 440, y: 52, radius: 66, rgb: '255, 184, 92', intensity: 0.22, aspect: 0.72, flicker: 0.08, seed: 12.6 },
          { x: 216, y: 266, radius: 96, rgb: '255, 184, 92', intensity: 0.16, aspect: 0.32, flicker: 0.08, seed: 13.4 },
          { x: 454, y: 266, radius: 90, rgb: '255, 184, 92', intensity: 0.15, aspect: 0.32, flicker: 0.08, seed: 14.1 },
          // Acoustic foghorn & tuning fork harmonic aqua highlight
          {
            x: clockworkHd ? 102 : 454,
            y: clockworkHd ? 236 : 206,
            radius: 56,
            rgb: '142, 208, 245',
            intensity: state.tuningForkFound ? 0.18 : 0.11,
            aspect: 0.85,
            flicker: 0.06,
            seed: 15.8,
          },
        ],
        speculars: [
          { x: 144, y: 274, width: 62, height: 14, rgb: '142, 208, 245', alpha: 0.12, seed: 8 },
          { x: 264, y: 280, width: 88, height: 14, rgb: '255, 196, 114', alpha: 0.15, seed: 9 },
          { x: 452, y: 274, width: 78, height: 14, rgb: '255, 196, 114', alpha: 0.14, seed: 10 },
        ],
        framing: 'gothic_iron',
        framingColor: '#0d0b18',
      };
    }

    case 'lantern_deck':
    default: {
      const sweepShift = Math.round(Math.sin(t * (0.65 + brightBoost * 0.45)) * 136);
      const beaconAlpha = 0.13 + brightBoost * 0.07;
      return {
        ambientRgb: '10, 15, 34',
        ambientAlpha: Math.max(0.1, Math.min(0.18, 0.15 + horrorShift - brightBoost * 0.05)),
        edgeVignetteAlpha: 0.14,
        edgeVignetteRgb: '8, 12, 26',
        crevices: [
          { y: 256, thickness: 4, alpha: 0.34 },
          { y: 24, thickness: 3, alpha: 0.24 },
        ],
        shafts: [
          // Rotating golden Fresnel beacon volumetric shaft sweeping across the gallery floor
          {
            x: 298,
            y: 124,
            width: 44,
            slantX: sweepShift,
            height: 148,
            rgb: '255, 228, 132',
            alpha: beaconAlpha,
            floorLanding: true,
            motes: 7,
            seed: 71,
          },
          // Cold sea-fog moonlight shaft slicing through upper cupola glass
          {
            x: 486,
            y: 26,
            width: 44,
            slantX: -68,
            height: 242,
            rgb: '142, 208, 245',
            alpha: 0.1,
            floorLanding: true,
            motes: 5,
            seed: 83,
          },
          {
            x: 112,
            y: 26,
            width: 38,
            slantX: 54,
            height: 242,
            rgb: '142, 208, 245',
            alpha: 0.08,
            floorLanding: true,
            motes: 4,
            seed: 97,
          },
        ],
        pools: [
          // Giant Fresnel crystal lens core + golden floor bounce
          {
            x: 320,
            y: 152,
            radius: Math.round(92 + brightBoost * 28),
            rgb: '255, 228, 132',
            intensity: Math.min(0.36, 0.22 + brightBoost * 0.12),
            aspect: 0.84,
            flicker: 0.06,
            seed: 16.5,
          },
          {
            x: 320,
            y: 268,
            radius: 118,
            rgb: '255, 228, 132',
            intensity: Math.min(0.24, 0.15 + brightBoost * 0.08),
            aspect: 0.32,
            flicker: 0.06,
            seed: 17.3,
          },
          // Warm brass gallery walkway lanterns flanking the cupola
          { x: 112, y: 226, radius: 62, rgb: '255, 184, 92', intensity: 0.18, aspect: 0.72, flicker: 0.08, seed: 18.2 },
          { x: 528, y: 226, radius: 62, rgb: '255, 184, 92', intensity: 0.18, aspect: 0.72, flicker: 0.08, seed: 19.7 },
        ],
        speculars: [
          { x: 172, y: 274, width: 72, height: 14, rgb: '142, 208, 245', alpha: 0.14, seed: 11 },
          { x: 320, y: 280, width: 104, height: 16, rgb: '255, 228, 132', alpha: 0.18, seed: 12 },
          { x: 468, y: 274, width: 72, height: 14, rgb: '142, 208, 245', alpha: 0.14, seed: 13 },
        ],
        framing: 'gothic_iron',
        framingColor: '#0d0b18',
      };
    }
  }
}

// ============================================================================
// Main Exported Renderer Entrypoint
// ============================================================================

export function renderLighthouseFloor(
  ctx: CanvasRenderingContext2D,
  rawState: LighthouseRenderState
): void {
  if (
    ctx.canvas &&
    (!Number.isFinite(ctx.canvas.width) ||
      !Number.isFinite(ctx.canvas.height) ||
      ctx.canvas.width <= 0 ||
      ctx.canvas.height <= 0)
  ) {
    return;
  }

  const safeTime = Number.isFinite(rawState.time) ? Math.max(0, rawState.time) : 0;
  const safePlayerX = Number.isFinite(rawState.playerX) ? rawState.playerX : LIGHTHOUSE_W / 2;
  const safePlayerHopY = Number.isFinite(rawState.playerHopY) ? rawState.playerHopY : 0;
  const safeWalkTargetX =
    rawState.walkTargetX !== null && Number.isFinite(rawState.walkTargetX)
      ? rawState.walkTargetX
      : null;
  const safeActors = rawState.actors
    .filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y))
    .map((a) => (Number.isFinite(a.hopOffset) ? a : { ...a, hopOffset: 0 }));
  const state: LighthouseRenderState = {
    ...rawState,
    time: safeTime,
    playerX: safePlayerX,
    playerHopY: safePlayerHopY,
    walkTargetX: safeWalkTargetX,
    actors: safeActors,
    symphonyProgress: clamp01(rawState.symphonyProgress),
    gearClutchProgress:
      rawState.gearClutchProgress !== undefined ? clamp01(rawState.gearClutchProgress) : undefined,
    beaconIgniteProgress:
      rawState.beaconIgniteProgress !== undefined
        ? clamp01(rawState.beaconIgniteProgress)
        : undefined,
    horrorIntensity:
      rawState.horrorIntensity !== undefined ? clamp01(rawState.horrorIntensity) : undefined,
  };

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    let camApplied = false;
    let renderCompleted = false;
    try {
      camApplied = beginCinematicCameraTransform(
        ctx,
        state.cinematicCam,
        LIGHTHOUSE_W,
        LIGHTHOUSE_H
      );

      // 1. Native 1280×720 Koi-Density architectural backdrop & animated maritime details
      drawFloorSceneHiRes(ctx, state);

      // 1b. Gritty 16+ horror environmental grime (dried stains, scratch marks, cobwebs & porthole eyes)
      drawFloorHorrorDetails(ctx, state);

      // 2. Click-to-walk destination ripple (aligned per-floor to HD floorY)
      const floorY = getLighthouseFloorY(state.floorId);
      const floorDelta = floorY - LIGHTHOUSE_FLOOR_Y;
      const drewHdFloor = isHdSceneReady(LIGHTHOUSE_HD_SCENE_IDS[state.floorId]);
      if (state.walkTargetX !== null && state.showInteractiveMarkers) {
        drawWalkTargetBeacon(ctx, state.walkTargetX, state.time, floorY);
      }

      // 3. Clue & Stairway Beacons (cleanly hidden during cutscenes!)
      drawCluesAndStairBeacons(ctx, state);

      // 4. Y-Sorted Unified 72×96 Marine Cast + Player (1.5x / 1.52x Scale matching town stature!)
      const timeMs = Math.max(0, state.time * 1000);
      type DepthItem =
        | { kind: 'actor'; y: number; order: number; actor: LighthouseRenderActor }
        | { kind: 'player'; y: number; order: number };

      const items: DepthItem[] = state.actors.map((actor, idx) => ({
        kind: 'actor',
        y: actor.y + floorDelta,
        order: idx,
        actor: { ...actor, y: actor.y + floorDelta },
      }));
      items.push({ kind: 'player', y: floorY, order: 1000 });
      items.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.order - b.order));

      for (const item of items) {
        if (item.kind === 'actor') {
          drawUnifiedMarineActor(ctx, item.actor, state, timeMs);
        } else {
          // Subtle golden ring underfoot when player speaks
          if (state.playerSpeaking) {
            const pulse = 0.88 + 0.12 * Math.sin(state.time * 5.2);
            drawLayeredGlow(
              ctx,
              state.playerX,
              floorY + 1,
              22 * pulse,
              7.5 * pulse,
              251,
              191,
              36,
              0.36,
              3
            );
            drawPixelEllipseRing(
              ctx,
              Math.round(state.playerX),
              floorY + 1,
              Math.round(17 * pulse),
              Math.round(5.4 * pulse),
              1,
              'rgba(254, 240, 138, 0.82)'
            );
          }

          // Player rendered at 1.52x scale matching Koi-Density NPC stature
          const playerScale = 1.52;
          ctx.save();
          try {
            ctx.translate(
              Math.round(state.playerX),
              Math.round(floorY - state.playerHopY)
            );
            ctx.scale(playerScale, playerScale);
            drawWorldCharacter(
              ctx,
              0,
              0,
              state.character,
              state.facing,
              state.walking,
              timeMs,
              false
            );
          } finally {
            ctx.restore();
          }
        }
      }

      // 5. Atmospheric stage cue overlays + Pixelcore 2D Scene Lighting + foreground diorama sill
      drawStageCueOverlayHiRes(ctx, state);

      // Compute progressive storm-horror intensity before lighting & storm overlays
      const baseHorror =
        state.horrorIntensity !== undefined
          ? clamp01(state.horrorIntensity)
          : clamp01(1 - clamp01(state.symphonyProgress));
      const activeHorror = clamp01(baseHorror * (1 - clamp01(state.symphonyProgress) * 0.92));

      applyPixelcoreSceneLighting(
        ctx,
        LIGHTHOUSE_W,
        LIGHTHOUSE_H,
        state.time,
        buildLighthousePixelcorePreset(state, activeHorror)
      );

      drawForegroundSillHiRes(ctx, drewHdFloor);

      // 5b. Progressive Storm Sky Darkening & Supernatural Beacon Escalation (0 = peaceful misty start -> 0.88 peak 404° phantom storm, fades to 0 on dawn!)

      if (activeHorror > 0.02) {
        // Darkened storm-sky pressure creeping across upper vault (cached unit-alpha gradient — zero shadowBlur!)
        const stormH = Math.round(LIGHTHOUSE_H * 0.58);
        const stormSky = getCachedLighthouseGradient(ctx, `stormSky:${stormH}`, (c) => {
          const g = c.createLinearGradient(0, 0, 0, stormH);
          g.addColorStop(0, 'rgba(6, 10, 26, 0.56)');
          g.addColorStop(0.55, 'rgba(14, 24, 48, 0.28)');
          g.addColorStop(1, 'rgba(6, 10, 26, 0)');
          return g;
        });
        const prevStormAlpha = ctx.globalAlpha;
        ctx.globalAlpha = prevStormAlpha * activeHorror;
        ctx.fillStyle = stormSky;
        ctx.fillRect(0, 0, LIGHTHOUSE_W, stormH);
        ctx.globalAlpha = prevStormAlpha;

        // At 404° reversed-beacon escalation (>= 0.5), drifting ghostly sea-lantern motes rise through the mist
        if (activeHorror >= 0.5) {
          const moteStrength = clamp01((activeHorror - 0.5) / 0.38);
          for (let i = 0; i < 14; i++) {
            const mx = Math.round(
              ((i * 49 + 23 + Math.sin(state.time * 1.1 + i * 1.7) * 18) % (LIGHTHOUSE_W - 24)) + 12
            );
            const my = Math.round(
              LIGHTHOUSE_H - (((state.time * (14 + (i % 4) * 5) + i * 37) % (LIGHTHOUSE_H - 32)) + 16)
            );
            ctx.fillStyle =
              i % 3 === 0
                ? `rgba(103, 232, 249, ${(0.55 * moteStrength).toFixed(3)})`
                : `rgba(167, 243, 208, ${(0.38 * moteStrength).toFixed(3)})`;
            ctx.fillRect(mx, my, i % 4 === 0 ? 3 : 2, i % 4 === 0 ? 3 : 2);
          }
        }

        renderHorrorAtmosphereOverlay(ctx, state.time, {
          dreadLevel: activeHorror * 0.62,
          tint: 'abyss',
          enableFlicker: activeHorror >= 0.45,
        });
      }

      // 6. Crisp unobstructed Actor emotes & non-overlapping Actor + Player nameplates on top
      for (const actor of state.actors) {
        drawMarineActorEmote(ctx, { ...actor, y: actor.y + floorDelta }, state.time);
      }
      drawAllNameplatesNonOverlapping(ctx, state);

      renderCompleted = true;
    } finally {
      if (renderCompleted) {
        endCinematicCameraTransform(
          ctx,
          state.cinematicCam,
          camApplied,
          LIGHTHOUSE_W,
          LIGHTHOUSE_H
        );
      } else if (camApplied) {
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }
}
