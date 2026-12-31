/**
 * 《星潮幽灵船 · 珍珠罗盘航海录》 Native 1280×720 Koi-Density Pixel Canvas Renderer
 *
 * Logical resolution: 640×360 (rendered at 2× native 1280×720 crisp integer pixel art
 * via `beginHiRes(ctx)` -> `ctx.scale(0.5, 0.5)` matching Dongdong Town).
 * - Authentic Bayer 4×4 dithered skies & abyssal underwater gradients
 * - Sculpted 5-tone hue-shifted pixel props, timber planks, brass astrolabes & coral gardens
 * - Unified town-grade 72×96 Furry NPC sprites via `drawMysteryCastSprite`
 * - Strictly crisp integer pixel fills (zero blur filters, zero hollow rect strokes)
 */

import type { CharacterConfig } from './character';
import {
  drawWorldCharacter,
  hash2d,
  hexToRgb,
  shadeHex,
} from './pixelRenderer';
import {
  disposeMysteryCastSpriteCache,
  drawMysteryCastSprite,
  type MysteryCastSpriteId,
} from './mysteryCastSprites';
import type { StoryActorPose, StoryEmoteId } from './storyTheaterTypes';
import type {
  GhostShipActorSpecies,
  GhostShipDeckId,
  GhostShipStageCue,
} from './ghostShipScript';
import {
  beginCinematicCameraTransform,
  endCinematicCameraTransform,
  type CinematicCameraState,
} from './cinematicCamera';
import {
  renderHorrorAtmosphereOverlay,
  renderHorrorSceneDetails,
} from './horrorTheaterEngine';
import {
  applyPixelcoreSceneLighting,
  type PixelcoreLightingPreset,
  type PixelcoreLightPool,
  type PixelcoreSpecularStreak,
  type PixelcoreVolumetricShaft,
} from './pixelcoreLighting2D';
import { drawHdInstanceBackdrop, isHdSceneReady, type HdSceneId } from './hdSceneBackdrop';

const GHOST_SHIP_HD_SCENE_IDS: Record<GhostShipDeckId, HdSceneId> = {
  quarterdeck: 'inst_ship_quarterdeck',
  captain_cabin: 'inst_ship_captain_cabin',
  chart_room: 'inst_ship_chart_room',
  cargo_hold: 'inst_ship_cargo_hold',
  compass_vault: 'inst_ship_compass_vault',
};

export const SHIP_W = 640;
export const SHIP_H = 360;
export const SHIP_FLOOR_Y = 278;

/** Pixel-verified unobstructed floor baselines for all 5 1280×720 HD Star-Tide Ghost Ship decks */
const SHIP_HD_FLOOR_Y: Record<GhostShipDeckId, number> = {
  quarterdeck: 308,
  captain_cabin: 310,
  chart_room: 306,
  cargo_hold: 312,
  compass_vault: 296,
};

export function getShipFloorY(deckId: GhostShipDeckId): number {
  return isHdSceneReady(GHOST_SHIP_HD_SCENE_IDS[deckId]) ? SHIP_HD_FLOOR_Y[deckId] : SHIP_FLOOR_Y;
}

const HIRES_W = 1280;
const HIRES_H = 720;
const OUTLINE = '#0e0c1d';

export interface GhostShipRenderActor {
  id: string;
  name: string;
  title: string;
  species: GhostShipActorSpecies;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose: StoryActorPose;
  emote: StoryEmoteId;
  outfitColor?: string;
  walking: boolean;
  hopOffset: number;
  isSpeaking?: boolean;
  vx?: number;
  squashY?: number;
}

export interface GhostShipRenderHotspot {
  id: string;
  kind: 'clue' | 'crew' | 'taboo';
  x: number;
  y: number;
  w: number;
  h: number;
  emoji: string;
  label: string;
  completed: boolean;
}

export interface GhostShipHatchIndicator {
  side: 'left' | 'right';
  label: string;
  highlight?: boolean;
  locked?: boolean;
  hideLabel?: boolean;
}

export interface GhostShipRenderState {
  deckId: GhostShipDeckId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  character: CharacterConfig;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  actors: GhostShipRenderActor[];
  /** Empty during cutscenes so floating speech bubbles stay 100% unobstructed */
  hotspots: GhostShipRenderHotspot[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  hatches: GhostShipHatchIndicator[];
  vaultUnlocked: boolean;
  compassLit: boolean;
  stageCue: GhostShipStageCue;
  dawnProgress: number; // 0..1
  /** Optional cinematic close-up zoom, tremor & letterbox camera state */
  cinematicCam?: CinematicCameraState;
  /** 0..1 — quarterdeck helm wheel spins faster & sails billow wider, shifting cyan -> radiant gold */
  sailGoldenUnfurl?: number;
  /** 0..1 — cargo_hold bronze ship bell pull-cord swings bell with concentric brass sound-rings */
  bellPulled?: number;
  /** 0..1 — cargo_hold twin watertight iron hatch doors physically slide apart (±28 logical / ±56 hi-res px) */
  vaultHatchSlide?: number;
  /** True once captain_cabin wax-sealed ship logbook is inspected & opened */
  logbookSolved?: boolean;
  /** True once quarterdeck helm wheel is calibrated (neutralizes cursed Envoy chest) */
  helmCalibrated?: boolean;
  /** True once chart_room brass astrolabe rings are aligned (neutralizes bilge valve & glows golden) */
  astrolabeAligned?: boolean;
  /** When false (default), hide floating clue/mechanism hint boxes & beacons for pure exploration */
  showHints?: boolean;
  /** Progressive maritime horror escalation (0 on Act 1 clean moonlit start -> 0.25 -> 0.55 -> 0.88) */
  horrorIntensity?: number;
}

const SPECIES_TO_CAST_SPRITE: Record<GhostShipActorSpecies, MysteryCastSpriteId> = {
  orca_captain: 'orca_captain',
  red_fox_mate: 'redfox_mate',
  snowy_owl_navigator: 'snowowl_nav',
  brown_bear_bosun: 'bear_bosun',
  silver_seal_spirit: 'seal_spirit',
};

// ============================================================================
// Offscreen Caches (Moonlight Mask + Bayer 4×4 Dither Pattern Tiles)
// ============================================================================

let cachedShipMask: HTMLCanvasElement | null = null;
function getShipMaskCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedShipMask || cachedShipMask.width <= 0 || cachedShipMask.height <= 0) {
    cachedShipMask = document.createElement('canvas');
    cachedShipMask.width = SHIP_W;
    cachedShipMask.height = SHIP_H;
  }
  return cachedShipMask.width > 0 && cachedShipMask.height > 0 ? cachedShipMask : null;
}

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const bayerPatternCache = new Map<
  string,
  { pat: CanvasPattern | null; tile: HTMLCanvasElement }
>();

function getBayerPattern(
  ctx: CanvasRenderingContext2D,
  color: string,
  level: number // 1..15
): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  const lv = Math.max(1, Math.min(15, Math.round(level)));
  const key = `${color}_${lv}`;
  const cached = bayerPatternCache.get(key);
  if (cached && cached.tile.width > 0 && cached.tile.height > 0) return cached.pat;

  // 8×8 native pixel tile (2×2 super-crisp Koi-density dither grain in 1280×720)
  const tile = document.createElement('canvas');
  tile.width = 8;
  tile.height = 8;
  const tCtx = tile.getContext('2d');
  if (!tCtx) {
    tile.width = 0;
    tile.height = 0;
    return null;
  }
  tCtx.fillStyle = color;
  for (let by = 0; by < 4; by++) {
    for (let bx = 0; bx < 4; bx++) {
      if (BAYER4[by]![bx]! < lv) {
        tCtx.fillRect(bx * 2, by * 2, 2, 2);
      }
    }
  }
  const pat = ctx.createPattern(tile, 'repeat');
  if (bayerPatternCache.size >= 240) {
    for (const entry of bayerPatternCache.values()) {
      entry.tile.width = 0;
      entry.tile.height = 0;
    }
    bayerPatternCache.clear();
  }
  bayerPatternCache.set(key, { pat, tile });
  return pat;
}

/** Release cached offscreen moonlight mask and Bayer dither tiles to reclaim VRAM on unmount. */
export function disposeGhostShipRendererCaches(): void {
  if (cachedShipMask) {
    cachedShipMask.width = 0;
    cachedShipMask.height = 0;
    cachedShipMask = null;
  }
  if (bayerPatternCache.size > 0) {
    for (const entry of bayerPatternCache.values()) {
      entry.tile.width = 0;
      entry.tile.height = 0;
    }
    bayerPatternCache.clear();
  }
  disposeMysteryCastSpriteCache();
}

// ============================================================================
// Native 1280×720 Koi-Density Pixel Primitives & 5-Tone Color Ramps
// ============================================================================

interface ColorRamp {
  hi2: string;
  hi: string;
  base: string;
  sh: string;
  sh2: string;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function rgbToHex(r: number, g: number, b: number): string {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${cl(r).toString(16).padStart(2, '0')}${cl(g).toString(16).padStart(2, '0')}${cl(b).toString(16).padStart(2, '0')}`;
}

function lerpHexRgb(
  c1: readonly [number, number, number],
  c2: readonly [number, number, number],
  t: number
): string {
  const k = clamp01(t);
  return rgbToHex(
    lerpNum(c1[0], c2[0], k),
    lerpNum(c1[1], c2[1], k),
    lerpNum(c1[2], c2[2], k)
  );
}

function makeRamp(hex: string): ColorRamp {
  const [r, g, b] = hexToRgb(hex);
  const lift = (f: number, warm: number) =>
    rgbToHex(
      r + (255 - r) * f + warm,
      g + (255 - g) * f + warm * 0.4,
      b + (255 - b) * (f * 0.88)
    );
  const drop = (f: number, cool: number) =>
    rgbToHex(
      r * (1 - f) - cool * 0.5,
      g * (1 - f) - cool * 0.2,
      b * (1 - f) + cool * 0.7
    );
  return {
    hi2: lift(0.42, 6),
    hi: lift(0.22, 4),
    base: hex,
    sh: drop(0.22, 7),
    sh2: drop(0.42, 11),
  };
}

function beginHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;
}

function endHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.restore();
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), rw, rh);
}

function fillPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.round(rx);
  const iry = Math.round(ry);
  const ry2 = iry * iry + 0.35;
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
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.round(rx);
  const iry = Math.round(ry);
  const innerRx = Math.max(0, irx - thickness);
  const innerRy = Math.max(0, iry - thickness);
  for (let dy = -iry; dy <= iry; dy++) {
    const outerT = 1 - (dy * dy) / (iry * iry + 0.35);
    if (outerT <= 0) continue;
    const oSpan = Math.round(irx * Math.sqrt(outerT));
    if (oSpan <= 0) continue;
    const innerT = innerRy > 0 ? 1 - (dy * dy) / (innerRy * innerRy + 0.35) : -1;
    if (innerT <= 0 || innerRx <= 0) {
      ctx.fillRect(icx - oSpan, icy + dy, oSpan * 2, 1);
    } else {
      const iSpan = Math.round(innerRx * Math.sqrt(innerT));
      const sideW = Math.max(1, oSpan - iSpan);
      ctx.fillRect(icx - oSpan, icy + dy, sideW, 1);
      ctx.fillRect(icx + iSpan, icy + dy, sideW, 1);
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

function drawPixelQuadCurve(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 2,
  steps = 16
): void {
  let px0 = x0;
  let py0 = y0;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const inv = 1 - u;
    const nx = inv * inv * x0 + 2 * inv * u * cx + u * u * x1;
    const ny = inv * inv * y0 + 2 * inv * u * cy + u * u * y1;
    drawPixelLine(ctx, px0, py0, nx, ny, color, thickness);
    px0 = nx;
    py0 = ny;
  }
}

function fillPixelPolygon(
  ctx: CanvasRenderingContext2D,
  pts: readonly (readonly [number, number])[],
  color: string
): void {
  if (pts.length < 3) return;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of pts) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const yStart = Math.floor(minY);
  const yEnd = Math.ceil(maxY);
  ctx.fillStyle = color;
  const xs: number[] = [];
  for (let y = yStart; y <= yEnd; y++) {
    xs.length = 0;
    const sy = y + 0.5;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i]!;
      const [x2, y2] = pts[(i + 1) % pts.length]!;
      if ((y1 <= sy && y2 > sy) || (y2 <= sy && y1 > sy)) {
        xs.push(x1 + ((sy - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const lx = Math.round(xs[i]!);
      const rx = Math.round(xs[i + 1]!);
      if (rx > lx) {
        ctx.fillRect(lx, y, rx - lx, 1);
      }
    }
  }
}

function drawBevelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = '#150c08',
  border = 2
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const hi = shadeHex(base, 0.22);
  const sh = shadeHex(base, -0.26);
  ctx.fillStyle = outline;
  ctx.fillRect(rx, ry, rw, rh);
  if (rw > border * 2 && rh > border * 2) {
    ctx.fillStyle = base;
    ctx.fillRect(rx + border, ry + border, rw - border * 2, rh - border * 2);
    ctx.fillStyle = hi;
    ctx.fillRect(rx + border, ry + border, rw - border * 2, 2);
    ctx.fillRect(rx + border, ry + border, 2, Math.max(1, rh - border * 2 - 2));
    ctx.fillStyle = sh;
    ctx.fillRect(rx + border, ry + rh - border - 2, rw - border * 2, 2);
    ctx.fillRect(rx + rw - border - 2, ry + border + 2, 2, Math.max(1, rh - border * 2 - 2));
  }
}

function drawSteppedPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bg: string,
  border: string,
  topHighlight?: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = border;
  ctx.fillRect(rx, ry - 1, rw, rh + 2);
  ctx.fillRect(rx - 1, ry, rw + 2, rh);
  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, rw, rh);
  if (topHighlight && rw > 2) {
    ctx.fillStyle = topHighlight;
    ctx.fillRect(rx + 1, ry, rw - 2, 1);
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
    const alpha = (maxAlpha / steps) * (1.28 - frac * 0.56);
    fillPixelEllipse(
      ctx,
      cx,
      cy,
      Math.max(2, Math.round(rx * frac)),
      Math.max(2, Math.round(ry * frac)),
      `rgba(${r},${g},${b},${alpha.toFixed(3)})`
    );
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
  maxAlpha: number,
  slantX = 0
): void {
  const layers = [
    { scale: 1.0, alpha: maxAlpha * 0.24 },
    { scale: 0.72, alpha: maxAlpha * 0.34 },
    { scale: 0.44, alpha: maxAlpha * 0.46 },
  ];
  for (const l of layers) {
    const tw = (topW * l.scale) / 2;
    const bw = (botW * l.scale) / 2;
    fillPixelPolygon(
      ctx,
      [
        [topX - tw, topY],
        [topX + tw, topY],
        [topX + slantX + bw, topY + height],
        [topX + slantX - bw, topY + height],
      ],
      `rgba(${r},${g},${b},${l.alpha.toFixed(3)})`
    );
  }
}

function drawPixelSparkleHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const ir = Math.max(2, Math.round(r));
  rect(ctx, x - ir, y - 1, ir * 2 + 1, 2, color);
  rect(ctx, x - 1, y - ir, 2, ir * 2 + 1, color);
  rect(ctx, x - 1, y - 1, 2, 2, '#ffffff');
}

/**
 * Authentic Bayer 4×4 Dithered Vertical Gradient Band (1280×720 Native Pixel Art)
 */
function drawBayerGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  stops: readonly string[]
): void {
  if (stops.length === 0) return;
  if (stops.length === 1) {
    rect(ctx, x, y, w, h, stops[0]!);
    return;
  }
  const segCount = stops.length - 1;
  const segH = h / segCount;
  for (let i = 0; i < segCount; i++) {
    const y0 = Math.round(y + i * segH);
    const y1 = Math.round(y + (i + 1) * segH);
    const sh = Math.max(1, y1 - y0);
    const cTop = stops[i]!;
    const cBot = stops[i + 1]!;
    rect(ctx, x, y0, w, sh, cTop);

    // 3-step Bayer 4×4 dither seam across lower 48% of each band
    const ditherZone = Math.min(sh, Math.max(8, Math.round(sh * 0.54)));
    const s1 = Math.max(2, Math.round(ditherZone / 3));
    const syStart = y1 - ditherZone;
    const levels = [4, 8, 12];
    for (let k = 0; k < 3; k++) {
      const py = syStart + k * s1;
      const ph = k === 2 ? y1 - py : s1;
      if (ph <= 0) continue;
      const pat = getBayerPattern(ctx, cBot, levels[k]!);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(Math.round(x), py, Math.round(w), ph);
      }
    }
  }
}

/**
 * Native 1280×720 Weathered Oak Deck Planks with Caulk Seams, Grain & Brass Nails
 */
function drawOakDeckPlanksHiRes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  plankW = 96,
  plankH = 24,
  seed = 19
): void {
  const ramp = makeRamp(base);
  const seam = '#120b07';
  const grainDark = shadeHex(base, -0.18);
  const grainLight = shadeHex(base, 0.14);
  rect(ctx, x, y, w, h, seam);

  let row = 0;
  for (let py = y; py < y + h; py += plankH) {
    const offset = (row % 2) * Math.floor(plankW / 2) + ((row * 17) % 24);
    for (let px0 = x - offset; px0 < x + w; px0 += plankW) {
      const bx = Math.max(x, px0 + 2);
      const bxEnd = Math.min(x + w, px0 + plankW - 2);
      const byEnd = Math.min(y + h, py + plankH - 2);
      const rw = bxEnd - bx;
      const rh = byEnd - (py + 2);
      if (rw <= 2 || rh <= 2) continue;

      const v = hash2d(px0 + seed * 13, py * 7 + row);
      const col = v > 0.72 ? ramp.hi : v < 0.26 ? ramp.sh : ramp.base;
      rect(ctx, bx, py + 2, rw, rh, col);
      // Crisp top sunlit/moonlit bevel & bottom depth lip
      rect(ctx, bx, py + 2, rw, 2, shadeHex(col, 0.16));
      rect(ctx, bx, byEnd - 2, rw, 2, shadeHex(col, -0.18));

      // Horizontal wood grain streaks
      if (rh >= 10) {
        for (let g = 0; g < 3; g++) {
          const gx = bx + 6 + Math.floor(hash2d(px0 + g * 29, py + g * 11) * Math.max(4, rw - 24));
          const gl = 12 + Math.floor(hash2d(px0 + g * 7, py + g * 19) * Math.min(28, Math.max(6, rw - 16)));
          const gy = py + 5 + g * Math.max(3, Math.floor((rh - 7) / 3));
          if (gy < byEnd - 2) {
            rect(ctx, gx, gy, Math.min(gl, bxEnd - 3 - gx), 1, g === 1 ? grainLight : grainDark);
          }
        }
      }

      // Twin brass caulked deck pegs on both butt ends
      if (rw > 20 && rh > 8) {
        rect(ctx, bx + 4, py + 6, 3, 3, seam);
        px(ctx, bx + 5, py + 7, '#a16207');
        rect(ctx, bx + 4, byEnd - 7, 3, 3, seam);
        px(ctx, bx + 5, byEnd - 6, '#a16207');
        rect(ctx, bxEnd - 7, py + 6, 3, 3, seam);
        px(ctx, bxEnd - 6, py + 7, '#a16207');
        rect(ctx, bxEnd - 7, byEnd - 7, 3, 3, seam);
        px(ctx, bxEnd - 6, byEnd - 6, '#a16207');
      }
    }
    row += 1;
  }
}

function drawBrassShipLanternHiRes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  tint: 'warm' | 'cyan' = 'warm',
  chainLen = 18,
  sway = 0
): void {
  const lx = Math.round(x + sway);
  const ly = Math.round(y);
  const fl = 0.88 + 0.12 * Math.sin(time * 5.8 + x * 0.07);
  const brass = makeRamp('#b88d42');

  // Suspension chain / bracket
  if (chainLen > 0) {
    drawPixelLine(ctx, x, ly - chainLen, lx, ly - 4, '#475569', 3);
    for (let cy = ly - chainLen + 3; cy < ly - 4; cy += 6) {
      const frac = (cy - (ly - chainLen)) / Math.max(1, chainLen);
      rect(ctx, Math.round(x + sway * frac) - 2, cy, 4, 2, '#94a3b8');
    }
  }

  // Lantern finial cap & dome
  rect(ctx, lx - 4, ly - 6, 8, 4, '#1a0f08');
  rect(ctx, lx - 2, ly - 5, 4, 3, brass.hi);
  drawBevelPanel(ctx, lx - 14, ly - 2, 28, 6, brass.base, '#1a0f08', 2);
  // Glass cage body
  drawBevelPanel(ctx, lx - 11, ly + 4, 22, 22, '#2a1a0d', '#120a05', 2);
  const coreCol = tint === 'cyan' ? '#67e8f9' : '#fef08a';
  const midCol = tint === 'cyan' ? '#22d3ee' : '#fbbf24';
  rect(ctx, lx - 8, ly + 7, 16, 16, midCol);
  rect(ctx, lx - 6, ly + 9, 12, 12, coreCol);
  rect(ctx, lx - 3, ly + 11, 6, 7, '#ffffff');
  // Brass cage mullion bars
  rect(ctx, lx - 1, ly + 6, 2, 18, brass.sh2);
  rect(ctx, lx - 9, ly + 14, 18, 2, brass.sh2);
  // Bottom brass base & finial
  drawBevelPanel(ctx, lx - 13, ly + 26, 26, 6, brass.sh, '#1a0f08', 2);
  rect(ctx, lx - 4, ly + 32, 8, 4, brass.sh2);

  // Layered crisp glow & downward cone
  if (tint === 'cyan') {
    drawLayeredGlow(ctx, lx, ly + 15, 64 * fl, 52 * fl, 34, 211, 238, 0.25 * fl, 4);
    drawLightCone(ctx, lx, ly + 32, 28, 152, 176, 103, 232, 249, 0.11 * fl, sway * 1.4);
  } else {
    drawLayeredGlow(ctx, lx, ly + 15, 68 * fl, 56 * fl, 251, 191, 36, 0.27 * fl, 4);
    drawLightCone(ctx, lx, ly + 32, 28, 160, 176, 253, 224, 128, 0.13 * fl, sway * 1.4);
  }
}

function drawCoiledRopeHiRes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const rope = makeRamp('#b58952');
  const rows = Math.max(3, Math.floor(h / 7));
  for (let i = 0; i < rows; i++) {
    const ry = y + h - 7 - i * 6;
    const inset = i * 3;
    const rw = Math.max(18, w - inset * 2);
    const rx = x + inset;
    rect(ctx, rx - 2, ry - 1, rw + 4, 8, '#23150b');
    rect(ctx, rx, ry, rw, 6, rope.base);
    rect(ctx, rx + 2, ry, rw - 4, 2, rope.hi);
    rect(ctx, rx, ry + 4, rw, 2, rope.sh);
    // Twisted hemp strand ticks
    for (let tx = rx + 6; tx < rx + rw - 6; tx += 8) {
      drawPixelLine(ctx, tx, ry + 1, tx + 3, ry + 5, rope.sh2, 1);
    }
  }
}

// ============================================================================
// Bayer-Dithered Starry Night Sky + Horizon Aurora & Sea Moon (1280×720)
// ============================================================================

function drawStarTideSkyHiRes(
  ctx: CanvasRenderingContext2D,
  time: number,
  dawn: number,
  moonX: number,
  moonY: number,
  skyH = 368
): void {
  const nightStops: readonly (readonly [number, number, number])[] = [
    [5, 11, 28],
    [8, 20, 46],
    [12, 34, 68],
    [15, 52, 92],
    [20, 74, 114],
  ];
  const dawnStops: readonly (readonly [number, number, number])[] = [
    [54, 62, 118],
    [118, 92, 148],
    [194, 126, 134],
    [244, 168, 126],
    [254, 214, 152],
  ];
  const qDawn = Math.round(dawn * 16) / 16;
  const stops = nightStops.map((c, idx) => lerpHexRgb(c, dawnStops[idx]!, qDawn));
  drawBayerGradient(ctx, 0, 0, HIRES_W, skyH, stops);

  // Glowing Cyan Bioluminescent Horizon Aurora Ribbons!
  if (dawn < 0.78) {
    const auroraFade = (1 - dawn * 1.15);
    for (let band = 0; band < 2; band++) {
      const baseY = 144 + band * 52;
      const colMain = band === 0 ? `rgba(34, 211, 238, ${(0.18 * auroraFade).toFixed(3)})` : `rgba(52, 211, 153, ${(0.14 * auroraFade).toFixed(3)})`;
      const colHi = band === 0 ? `rgba(165, 243, 252, ${(0.24 * auroraFade).toFixed(3)})` : `rgba(167, 243, 208, ${(0.18 * auroraFade).toFixed(3)})`;
      for (let ax = 0; ax < HIRES_W; ax += 16) {
        const wave = Math.sin(ax * 0.0085 + time * (0.75 + band * 0.25) + band * 2.1) * 26;
        const hCol = 28 + Math.round(Math.cos(ax * 0.013 - time * 0.6 + band) * 14);
        const ay = Math.round(baseY + wave);
        rect(ctx, ax, ay, 16, hCol, colMain);
        rect(ctx, ax, ay + hCol - 8, 16, 8, colHi);
      }
    }
  }

  // Crisp Nautical Starfield (1px, 2px & sparkling 4-point stars)
  if (dawn < 0.85) {
    const starFade = 1 - dawn * 0.92;
    for (let i = 0; i < 92; i++) {
      const sx = Math.floor(hash2d(i * 17, 11) * (HIRES_W - 24)) + 12;
      const sy = Math.floor(hash2d(i * 23, 37) * (skyH - 72)) + 12;
      const tw = 0.35 + 0.65 * Math.sin(time * (2.0 + (i % 5) * 0.45) + i * 1.9);
      const a = tw * 0.92 * starFade;
      if (i % 13 === 0) {
        drawPixelSparkleHiRes(ctx, sx, sy, 4 + (tw > 0.78 ? 2 : 0), `rgba(186, 230, 253, ${a.toFixed(2)})`);
      } else {
        const sz = i % 4 === 0 ? 3 : 2;
        ctx.fillStyle = i % 7 === 0
          ? `rgba(254, 240, 138, ${a.toFixed(2)})`
          : `rgba(186, 230, 253, ${a.toFixed(2)})`;
        ctx.fillRect(sx, sy, sz, sz);
      }
    }
  }

  // Luminous Sculpted Pixel Sea Moon with Craters & Concentric Halo
  const moonPulse = 0.94 + 0.06 * Math.sin(time * 1.6);
  drawLayeredGlow(
    ctx,
    moonX,
    moonY,
    98 * moonPulse,
    98 * moonPulse,
    dawn > 0.45 ? 253 : 125,
    dawn > 0.45 ? 224 : 211,
    dawn > 0.45 ? 128 : 252,
    0.26 * (1 - dawn * 0.35),
    5
  );
  fillPixelEllipse(ctx, moonX, moonY, 34, 34, dawn > 0.5 ? '#fef3c7' : '#e0f2fe');
  fillPixelEllipse(ctx, moonX - 4, moonY - 4, 28, 28, '#ffffff');
  // Subtle lunar maria craters
  fillPixelEllipse(ctx, moonX - 10, moonY - 8, 8, 6, dawn > 0.5 ? '#fde68a' : '#bae6fd');
  fillPixelEllipse(ctx, moonX + 10, moonY + 6, 10, 7, dawn > 0.5 ? '#fde68a' : '#bae6fd');
  fillPixelEllipse(ctx, moonX + 4, moonY - 12, 5, 4, dawn > 0.5 ? '#fcd34d' : '#7dd3fc');
}

// ============================================================================
// Room 1: quarterdeck (甲板一 · 星潮主甲板 · 舵楼) — 1280×720 Koi-Density
// ============================================================================

function drawQuarterdeck(ctx: CanvasRenderingContext2D, state: GhostShipRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);
  const qDawn = Math.round(dawn * 16) / 16;

  beginHiRes(ctx);
  try {

    // 1. Bayer 4×4 Dithered Starry Ocean Sky + Cyan Aurora + Moon
    drawStarTideSkyHiRes(ctx, t, dawn, 228, 104, 368);

    // 2. Glowing Horizon Sea & Gently Bobbing Bioluminescent Star-Sea Waves (y = 348..424)
    drawBayerGradient(ctx, 0, 348, HIRES_W, 92, [
      lerpHexRgb([10, 38, 72], [44, 96, 134], qDawn),
      lerpHexRgb([8, 26, 56], [26, 68, 108], qDawn),
      lerpHexRgb([5, 16, 38], [18, 46, 82], qDawn),
    ]);
    // Horizon bioluminescent teal glow line
    rect(ctx, 0, 348, HIRES_W, 4, dawn > 0.4 ? 'rgba(254, 215, 170, 0.55)' : 'rgba(103, 232, 249, 0.42)');
    // Moon reflection shimmer column on waves
    for (let ry = 354; ry < 414; ry += 6) {
      const spread = 24 + (ry - 354) * 0.9;
      const wave = Math.sin(t * 2.4 + ry * 0.16) * 8;
      rect(ctx, Math.round(228 - spread / 2 + wave), ry, Math.round(spread), 3, 'rgba(186, 230, 253, 0.36)');
    }
    // Bobbing bioluminescent cyan wavelets
    for (let w = 0; w < 32; w++) {
      const wx = ((w * 64 + t * (20 + (w % 3) * 8)) % (HIRES_W + 64)) - 32;
      const wy = 358 + (w % 5) * 12 + Math.round(Math.sin(t * 2.2 + w) * 2);
      const ww = 28 + (w % 4) * 12;
      rect(ctx, wx, wy, ww, 3, 'rgba(34, 211, 238, 0.36)');
      rect(ctx, wx + 4, wy - 2, Math.max(8, ww - 10), 2, 'rgba(207, 250, 254, 0.48)');
    }

    // 3. Distant Coral Pearl Island Silhouette, Curved Pixel Palms & Coastal Lighthouse (Left Horizon)
    fillPixelEllipse(ctx, 188, 352, 114, 28, '#0b1933');
    fillPixelEllipse(ctx, 146, 350, 62, 18, '#102446');
    rect(ctx, 112, 344, 72, 4, '#18335c');

    // Curved pixel palm silhouette with arching fronds on distant island (pure integer pixel art)
    {
      // Segmented curving palm trunk (base x=138,y=342 curving gracefully to crown x=126,y=312)
      const trunkSegs: readonly [number, number, number][] = [
        [136, 338, 5],
        [135, 333, 5],
        [133, 328, 4],
        [131, 323, 4],
        [129, 318, 4],
        [127, 313, 3],
      ];
      for (const [tx, ty, tw] of trunkSegs) {
        rect(ctx, tx, ty, tw, 5, '#091529');
        rect(ctx, tx, ty, 1, 4, '#1e3a5f');
      }
      // Palm crown core & coconuts
      rect(ctx, 125, 310, 6, 4, '#0c1f38');
      // 5 arching stepped pixel fronds fanning from crown (128, 311)
      // Far-left drooping frond
      rect(ctx, 118, 309, 9, 3, '#0d2340');
      rect(ctx, 112, 311, 7, 3, '#0d2340');
      rect(ctx, 108, 314, 5, 3, '#091529');
      rect(ctx, 115, 309, 8, 1, '#264f78');
      // Upper-left arching frond
      rect(ctx, 121, 306, 7, 3, '#102a4a');
      rect(ctx, 115, 304, 7, 3, '#102a4a');
      rect(ctx, 111, 306, 5, 2, '#091529');
      rect(ctx, 117, 304, 7, 1, '#31628f');
      // Top-right wind-swept frond
      rect(ctx, 128, 305, 8, 3, '#102a4a');
      rect(ctx, 134, 303, 7, 3, '#102a4a');
      rect(ctx, 139, 305, 5, 2, '#091529');
      rect(ctx, 130, 303, 8, 1, '#31628f');
      // Mid-right arching frond
      rect(ctx, 130, 309, 9, 3, '#0d2340');
      rect(ctx, 137, 311, 7, 3, '#0d2340');
      rect(ctx, 142, 314, 5, 3, '#091529');
      rect(ctx, 133, 309, 7, 1, '#264f78');
      // Lower-right trailing frond
      rect(ctx, 129, 313, 7, 2, '#091529');
      rect(ctx, 134, 315, 6, 3, '#091529');
      rect(ctx, 138, 318, 4, 2, '#071020');

      // Smaller secondary palm leaning right near x=106
      rect(ctx, 102, 336, 3, 7, '#091529');
      rect(ctx, 100, 330, 3, 6, '#091529');
      rect(ctx, 98, 325, 3, 5, '#091529');
      rect(ctx, 90, 324, 9, 2, '#0d2340');
      rect(ctx, 88, 326, 4, 2, '#091529');
      rect(ctx, 99, 323, 8, 2, '#102a4a');
      rect(ctx, 105, 325, 4, 2, '#091529');
    }

    // Detailed Tapered Coastal Lighthouse (Red-White Striped Masonry, Gallery Balcony & Warm Glowing Beacon)
    {
      const lhx = 184;
      // Rocky stone foundation plinth
      rect(ctx, lhx - 16, 338, 32, 7, '#1e293b');
      rect(ctx, lhx - 14, 336, 28, 3, '#475569');
      // Tapered masonry tower bands (bottom y=336 tapering up to y=292)
      const bands: readonly { y: number; h: number; halfW: number; base: string; hi: string; sh: string }[] = [
        { y: 328, h: 9, halfW: 12, base: '#e2e8f0', hi: '#f8fafc', sh: '#94a3b8' },
        { y: 319, h: 9, halfW: 11, base: '#b91c1c', hi: '#ef4444', sh: '#7f1d1d' },
        { y: 310, h: 9, halfW: 10, base: '#e2e8f0', hi: '#f8fafc', sh: '#94a3b8' },
        { y: 301, h: 9, halfW: 9, base: '#b91c1c', hi: '#ef4444', sh: '#7f1d1d' },
        { y: 293, h: 8, halfW: 8, base: '#e2e8f0', hi: '#f8fafc', sh: '#94a3b8' },
      ];
      for (const b of bands) {
        // Crisp 1px dark masonry outline
        rect(ctx, lhx - b.halfW - 1, b.y, b.halfW * 2 + 2, b.h, '#0b1324');
        // Main striped masonry fill
        rect(ctx, lhx - b.halfW, b.y, b.halfW * 2, b.h, b.base);
        // Left moonlit highlight rim & right cylindrical shadow edge
        rect(ctx, lhx - b.halfW, b.y, 4, b.h, b.hi);
        rect(ctx, lhx + b.halfW - 4, b.y, 4, b.h, b.sh);
        // Subtle horizontal mortar seam
        rect(ctx, lhx - b.halfW, b.y + b.h - 1, b.halfW * 2, 1, 'rgba(15, 23, 42, 0.28)');
      }
      // Tiny dark arched lighthouse doorway & slit window
      rect(ctx, lhx - 2, 330, 4, 6, '#0f172a');
      rect(ctx, lhx - 1, 313, 3, 4, '#fbbf24');

      // Protruding Dark-Iron Gallery Balcony & Railing Balusters (y = 287..293)
      rect(ctx, lhx - 14, 291, 28, 3, '#1e293b');
      rect(ctx, lhx - 13, 291, 26, 1, '#64748b');
      rect(ctx, lhx - 13, 286, 26, 1, '#475569');
      for (let bx = lhx - 12; bx <= lhx + 12; bx += 4) {
        rect(ctx, bx, 287, 1, 4, '#334155');
      }

      // Glass Lantern Room, Warm Glowing Beacon & Sweeping Beam
      const lhPulse = 0.7 + 0.3 * Math.sin(t * 2.8);
      rect(ctx, lhx - 7, 277, 14, 10, '#0f172a');
      rect(ctx, lhx - 6, 278, 12, 8, '#f59e0b');
      rect(ctx, lhx - 4, 279, 8, 6, '#fef08a');
      rect(ctx, lhx - 2, 280, 4, 4, '#ffffff');
      // Vertical lantern-room window mullions
      rect(ctx, lhx - 3, 278, 1, 8, '#1e293b');
      rect(ctx, lhx + 2, 278, 1, 8, '#1e293b');
      // Domed Crimson-Copper Cupola Roof & Lightning Spire
      rect(ctx, lhx - 9, 275, 18, 3, '#7f1d1d');
      rect(ctx, lhx - 7, 272, 14, 3, '#b91c1c');
      rect(ctx, lhx - 4, 270, 8, 2, '#ef4444');
      rect(ctx, lhx - 1, 265, 2, 5, '#cbd5e1');

      // Warm golden beacon halo & gentle sweeping coastal light ray
      drawLayeredGlow(ctx, lhx, 282, 58 * lhPulse, 34 * lhPulse, 254, 240, 138, 0.36 * lhPulse, 4);
      const sweepLen = Math.round(64 + 28 * lhPulse);
      for (let s = 0; s < 3; s++) {
        const sy = 278 - s * 2;
        const sh = 6 + s * 4;
        ctx.fillStyle = `rgba(254, 240, 138, ${((0.12 - s * 0.03) * lhPulse).toFixed(3)})`;
        ctx.fillRect(lhx + 6, sy, sweepLen + s * 14, sh);
      }
    }

    // 4. Ratline Rope Ladders & Standing Rigging Shrouds (Behind Sail & Mast)
    const mastX = 442;
    const drawRatlineLadder = (topX: number, topY: number, botL: number, botR: number, botY: number) => {
      const cols = 4;
      for (let c = 0; c <= cols; c++) {
        const f = c / cols;
        drawPixelLine(ctx, topX + (c - 2) * 3, topY, lerpNum(botL, botR, f), botY, '#334155', 2);
      }
      const rungs = 13;
      for (let r = 1; r < rungs; r++) {
        const f = r / rungs;
        const ry = Math.round(lerpNum(topY, botY, f));
        const lx = lerpNum(topX - 6, botL, f);
        const rx = lerpNum(topX + 6, botR, f);
        drawPixelLine(ctx, lx, ry, rx, ry, '#64748b', 2);
      }
    };
    drawRatlineLadder(mastX - 10, 48, 72, 168, 404);
    drawRatlineLadder(mastX + 10, 48, 738, 834, 404);

    // 5. Towering Timber Mainmast, Crow's Nest & Tapered Yardarms
    const mastRamp = makeRamp('#52321e');
    drawBevelPanel(ctx, mastX - 16, 12, 32, 504, mastRamp.base, '#140b06', 3);
    // Vertical wood grain & iron mast hoops
    rect(ctx, mastX - 10, 16, 4, 496, mastRamp.hi);
    rect(ctx, mastX + 6, 16, 4, 496, mastRamp.sh2);
    for (let hy = 68; hy < 480; hy += 64) {
      drawBevelPanel(ctx, mastX - 18, hy, 36, 10, '#334155', '#0f172a', 2);
      px(ctx, mastX - 12, hy + 4, '#94a3b8');
      px(ctx, mastX + 10, hy + 4, '#94a3b8');
    }
    // Crow's nest platform near masthead
    drawBevelPanel(ctx, mastX - 42, 36, 84, 22, '#4a2e1b', '#140b06', 2);
    for (let cx = mastX - 36; cx <= mastX + 34; cx += 12) {
      rect(ctx, cx, 38, 4, 16, '#2b180e');
    }
    // Upper & main yardarms with rope parrel lashings
    drawBevelPanel(ctx, 224, 72, 438, 14, '#3f2515', '#120a05', 2);
    drawBevelPanel(ctx, 178, 220, 530, 16, '#3f2515', '#120a05', 2);
    // Rope lashings at yardarm centers
    for (let k = -12; k <= 12; k += 6) {
      drawPixelLine(ctx, mastX + k, 70, mastX + k + 4, 88, '#c29b62', 2);
      drawPixelLine(ctx, mastX + k, 218, mastX + k + 4, 238, '#c29b62', 2);
    }

    // 6. Billowing Moonlit Translucent Canvas Sails (Animated Wind Curve + Golden Starlight Unfurl!)
    const sailGold = clamp01(state.sailGoldenUnfurl ?? 0);
    const goldMix = clamp01(Math.max(dawn, sailGold));
    const billow =
      Math.sin(t * (2.0 + sailGold * 1.9)) * (16 + sailGold * 11) +
      (state.stageCue === 'starlight_sail' ? 12 : 0) +
      sailGold * 34;

    const sailGlowR = Math.round(lerpNum(34, 251, sailGold));
    const sailGlowG = Math.round(lerpNum(211, 191, sailGold));
    const sailGlowB = Math.round(lerpNum(238, 36, sailGold));
    drawLayeredGlow(
      ctx,
      mastX + 4 + sailGold * 14,
      196,
      256 + sailGold * 58,
      134 + sailGold * 28,
      sailGlowR,
      sailGlowG,
      sailGlowB,
      0.22 + sailGold * 0.16,
      4
    );

    const drawBillowingSail = (
      topL: number,
      topR: number,
      topY: number,
      botL: number,
      botR: number,
      botY: number,
      bAmp: number
    ) => {
      const pts: [number, number][] = [];
      const steps = 10;
      const expandW = sailGold * 18;
      const tL = topL - expandW * 0.45;
      const tR = topR + expandW * 0.65;
      const bL = botL - expandW * 0.55;
      const bR = botR + expandW * 0.85;
      // Top edge
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        pts.push([lerpNum(tL, tR, f), topY + Math.sin(f * Math.PI) * (14 + sailGold * 5)]);
      }
      // Right curved billowing edge
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        pts.push([
          lerpNum(tR, bR, f) + Math.sin(f * Math.PI) * bAmp,
          lerpNum(topY, botY, f),
        ]);
      }
      // Bottom arched foot of sail
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        pts.push([
          lerpNum(bR, bL, f) + Math.sin(f * Math.PI) * (bAmp * 0.28),
          botY + Math.sin(f * Math.PI) * (20 + sailGold * 8),
        ]);
      }
      // Left curved billowing edge
      for (let i = 1; i < steps; i++) {
        const f = i / steps;
        pts.push([
          lerpNum(bL, tL, f) + Math.sin(f * Math.PI) * bAmp * 0.78,
          lerpNum(botY, topY, f),
        ]);
      }

      const fillR = Math.round(lerpNum(165, 254, goldMix));
      const fillG = Math.round(lerpNum(243, 234, goldMix));
      const fillB = Math.round(lerpNum(252, 162, goldMix));
      const sailFill = `rgba(${fillR}, ${fillG}, ${fillB}, ${(0.32 + goldMix * 0.16).toFixed(2)})`;
      const seamR = Math.round(lerpNum(186, 251, goldMix));
      const seamG = Math.round(lerpNum(230, 191, goldMix));
      const seamB = Math.round(lerpNum(253, 36, goldMix));
      const sailSeam = `rgba(${seamR}, ${seamG}, ${seamB}, ${(0.34 + goldMix * 0.28).toFixed(2)})`;
      const hiR = Math.round(lerpNum(224, 253, goldMix));
      const hiG = Math.round(lerpNum(242, 224, goldMix));
      const hiB = Math.round(lerpNum(254, 71, goldMix));
      const sailHi = `rgba(${hiR}, ${hiG}, ${hiB}, ${(0.54 + goldMix * 0.38).toFixed(2)})`;

      fillPixelPolygon(ctx, pts, sailFill);

      // Vertical stitched canvas cloth seams following the billow!
      for (let panel = 1; panel <= 6; panel++) {
        const u = panel / 7;
        const sxTop = lerpNum(tL, tR, u);
        const sxBot = lerpNum(bL, bR, u);
        const sxMid = (sxTop + sxBot) / 2 + bAmp * 0.85;
        drawPixelQuadCurve(ctx, sxTop, topY + 6, sxMid, (topY + botY) / 2, sxBot, botY + 12, sailSeam, 2, 10);
      }

      // Crisp luminous sail perimeter rope border (shifts to thick gold trim on unfurl!)
      for (let i = 0; i < pts.length; i++) {
        const p1 = pts[i]!;
        const p2 = pts[(i + 1) % pts.length]!;
        drawPixelLine(ctx, p1[0], p1[1], p2[0], p2[1], sailHi, sailGold > 0.35 ? 4 : 3);
      }
      if (sailGold > 0.12) {
        const trimCol = `rgba(251, 191, 36, ${(sailGold * 0.72).toFixed(2)})`;
        for (let i = 0; i < pts.length; i += 2) {
          const p1 = pts[i]!;
          const p2 = pts[(i + 1) % pts.length]!;
          drawPixelLine(ctx, p1[0] + 2, p1[1] + 2, p2[0] + 2, p2[1] + 2, trimCol, 2);
        }
      }
    };

    // Main topsail + lower course sail
    drawBillowingSail(236, 650, 84, 206, 682, 214, billow);
    drawBillowingSail(198, 690, 232, 168, 720, 326, billow * 1.15);

    // Twinkling woven star-tide constellation sparkles embedded in sails
    for (let s = 0; s < 18; s++) {
      const sx = 246 + ((s * 61) % 394) + Math.round(billow * 0.35);
      const sy = 104 + ((s * 33) % 192);
      const tw = 0.4 + 0.6 * Math.sin(t * (4.2 + sailGold * 2.4) + s * 1.3);
      const spCol =
        sailGold > 0.3
          ? `rgba(254, 240, 138, ${tw.toFixed(2)})`
          : `rgba(255, 255, 255, ${tw.toFixed(2)})`;
      if (s % 4 === 0) {
        drawPixelSparkleHiRes(ctx, sx, sy, 4 + Math.round(sailGold * 2), spCol);
      } else {
        ctx.fillStyle =
          sailGold > 0.3
            ? `rgba(253, 224, 71, ${tw.toFixed(2)})`
            : `rgba(224, 242, 254, ${tw.toFixed(2)})`;
        ctx.fillRect(sx, sy, 3, 3);
      }
    }

    // Streaming golden wind-sparks whipping across the radiant unfurled sails!
    if (sailGold > 0.04) {
      for (let g = 0; g < 22; g++) {
        const speed = 135 + (g % 5) * 34;
        const gx = 166 + Math.round((t * speed + g * 83) % 620);
        const gy = 86 + ((g * 47) % 256) + Math.round(Math.sin(t * 4.6 + g) * 10);
        const trail = 8 + (g % 4) * 5;
        const alpha = sailGold * (0.52 + 0.42 * Math.sin(t * 6.5 + g * 1.4));
        rect(ctx, gx - trail, gy, trail, 2, `rgba(251, 191, 36, ${(alpha * 0.65).toFixed(2)})`);
        rect(ctx, gx - 2, gy - 1, 4, 4, `rgba(254, 249, 195, ${alpha.toFixed(2)})`);
        if (g % 5 === 0) {
          drawPixelSparkleHiRes(ctx, gx, gy, 5, `rgba(254, 240, 138, ${alpha.toFixed(2)})`);
        }
      }
    }

    // 7. Ornate Carved Quarterdeck Taffrail & Turned Balustrade (y = 394..516)
    // Lower solid bulwark planking
    drawBevelPanel(ctx, 0, 488, HIRES_W, 28, '#3b2415', '#120a05', 2);
    // Turned oak balusters with brass collar rings
    for (let rx = 28; rx < 1020; rx += 40) {
      drawBevelPanel(ctx, rx, 412, 14, 78, '#4f311d', '#140b06', 2);
      rect(ctx, rx + 2, 434, 10, 8, '#6b4226');
      rect(ctx, rx + 2, 460, 10, 6, '#b88d42');
      rect(ctx, rx + 4, 414, 2, 72, '#7c4d2d');
    }
    // Heavy beveled upper oak taffrail with brass handrail studs
    drawBevelPanel(ctx, 0, 394, 1032, 20, '#633c22', '#140b06', 3);
    rect(ctx, 4, 398, 1024, 3, '#8f5a36');
    for (let bx = 32; bx < 1010; bx += 80) {
      rect(ctx, bx, 401, 6, 6, '#fbbf24');
      px(ctx, bx + 1, 402, '#fef9c3');
    }

    // 8. Stern Cabin Entrance Bulkhead on Far Right (x = 1028..1280)
    drawBevelPanel(ctx, 1028, 266, 252, 250, '#3e2516', '#120a05', 3);
    // Decorative carved timber pilasters & brass frieze
    for (let px0 = 1040; px0 < 1270; px0 += 72) {
      drawBevelPanel(ctx, px0, 272, 14, 240, '#4f301c', '#140b06', 2);
    }
    rect(ctx, 1030, 282, 248, 6, '#b88d42');
    // Warm leaded stern window glowing amber
    drawBevelPanel(ctx, 1054, 298, 86, 70, '#784824', '#140b06', 3);
    rect(ctx, 1060, 304, 74, 58, '#fde047');
    rect(ctx, 1064, 308, 66, 48, '#fef9c3');
    rect(ctx, 1094, 304, 6, 58, '#3b2415');
    rect(ctx, 1060, 330, 74, 6, '#3b2415');
    drawLayeredGlow(ctx, 1097, 333, 74, 52, 251, 191, 36, 0.25, 4);

    // 9. Coiled Hawser Ropes, Mainmast Halyard Pulley & Brass Cleat (Interactive 「拉起主桅扬帆索 / 解锁舵销」)
    drawCoiledRopeHiRes(ctx, 98, 482, 62, 34);
    drawCoiledRopeHiRes(ctx, 334, 488, 52, 28);

    // Interactive Mainmast Halyard Rope & Brass Pulley Cleat (HiRes x = 412, y = 386..516)
    // Unmistakable state transition (sailGoldenUnfurl: 0 -> 1):
    //  - Rope visibly tightens upward from slack curve into taut golden-sheen line
    //  - Brass locking lever flips from angled-down (unlocked) to upright-locked
    //  - Winch indicator lantern ignites from dim warning amber to vivid emerald glow!
    const halyardX = 412;
    const halyardLiftY = Math.round(sailGold * 22);
    const ropeSlackBow = (1 - sailGold) * 16;
    const ropeCol = sailGold > 0.35 ? '#fbbf24' : '#d4a36a';
    const hitchY = 426 - halyardLiftY;

    // Taut / slack halyard running from main yardarm down through brass block pulley to deck cleat
    if (ropeSlackBow > 1.5) {
      drawPixelQuadCurve(ctx, 412, 234, halyardX - ropeSlackBow, 326, halyardX, 392, '#23150b', 6, 12);
      drawPixelQuadCurve(ctx, 412, 234, halyardX - ropeSlackBow, 326, halyardX, 392, ropeCol, 3, 12);
    } else {
      drawPixelLine(ctx, 412, 234, halyardX, 392, '#23150b', 6);
      drawPixelLine(ctx, 412, 234, halyardX, 392, ropeCol, 3);
      // Golden tension glints along tightened halyard
      for (let gy = 264; gy < 382; gy += 36) {
        drawPixelSparkleHiRes(ctx, halyardX, gy + Math.round(Math.sin(t * 6 + gy) * 2), 3, '#fef08a');
      }
    }
    drawPixelLine(ctx, halyardX, 392, halyardX, hitchY, '#23150b', 6);
    drawPixelLine(ctx, halyardX, 392, halyardX, hitchY, ropeCol, 3);

    // Brass pulley sheave block mounted beside mast
    drawBevelPanel(ctx, halyardX - 12, 382, 24, 28, '#b88d42', '#1a0f08', 2);
    fillPixelEllipse(ctx, halyardX, 396, 7, 7, '#78350f');
    fillPixelEllipse(ctx, halyardX, 396, 3, 3, sailGold > 0.4 ? '#6ee7b7' : '#fde047');

    // Carved oak winch post & brass cleat housing
    drawBevelPanel(ctx, halyardX - 16, 434, 32, 82, '#4e301c', '#140b06', 2);
    drawBevelPanel(ctx, halyardX - 20, 444, 40, 12, '#b88d42', '#1a0f08', 2);

    // Rising brass pull-ring & taut hitch knot moving UPWARD as rope tightens
    drawPixelEllipseRing(
      ctx,
      halyardX,
      hitchY,
      11,
      11,
      3,
      sailGold > 0.35 ? '#fef08a' : '#fbbf24'
    );
    rect(ctx, halyardX - 4, hitchY - 12, 8, 6, ropeCol);

    // Flipped brass locking lever on right side of winch post (downward +0.82 rad -> upright -0.88 rad!)
    const leverPivotX = halyardX + 14;
    const leverPivotY = 468;
    const leverAng = lerpNum(0.82, -0.88, sailGold);
    const leverTipX = Math.round(leverPivotX + Math.cos(leverAng) * 26);
    const leverTipY = Math.round(leverPivotY + Math.sin(leverAng) * 26);
    drawPixelLine(ctx, leverPivotX, leverPivotY, leverTipX, leverTipY, '#140b06', 7);
    drawPixelLine(
      ctx,
      leverPivotX,
      leverPivotY,
      leverTipX,
      leverTipY,
      sailGold > 0.45 ? '#fbbf24' : '#94a3b8',
      3
    );
    fillPixelEllipse(ctx, leverPivotX, leverPivotY, 6, 6, '#78350f');
    fillPixelEllipse(ctx, leverTipX, leverTipY, 6, 6, '#140b06');
    fillPixelEllipse(ctx, leverTipX, leverTipY, 4, 4, sailGold > 0.45 ? '#34d399' : '#dc2626');

    // Winch Status Lantern: dim amber when slack -> radiant EMERALD lantern glow when locked!
    const emLanternX = halyardX;
    const emLanternY = 478;
    drawBevelPanel(ctx, emLanternX - 9, emLanternY - 9, 18, 20, '#334155', '#0f172a', 2);
    if (sailGold > 0.15) {
      const emPulse = 0.82 + 0.18 * Math.sin(t * 5.4);
      rect(ctx, emLanternX - 5, emLanternY - 5, 10, 12, '#10b981');
      rect(ctx, emLanternX - 3, emLanternY - 3, 6, 8, '#6ee7b7');
      rect(ctx, emLanternX - 1, emLanternY - 2, 2, 4, '#ffffff');
      drawLayeredGlow(
        ctx,
        emLanternX,
        emLanternY + 1,
        44 * sailGold * emPulse,
        38 * sailGold * emPulse,
        16,
        185,
        129,
        0.38 * sailGold,
        4
      );
      drawLayeredGlow(ctx, halyardX, hitchY, 30, 26, 52, 211, 153, 0.24 * sailGold, 3);
    } else {
      rect(ctx, emLanternX - 5, emLanternY - 5, 10, 12, '#451a03');
      rect(ctx, emLanternX - 3, emLanternY - 2, 6, 6, '#b45309');
    }

    // 10. Ornate Carved Wooden Helm Wheel & Brass Binnacle Compass (Clue #1: wheel_notch_clue, HiRes x = 572, y = 408)
    const wheelCx = 572;
    const wheelCy = 384;
    // Carved oak binnacle pedestal with brass trim
    drawBevelPanel(ctx, 526, 412, 92, 104, '#4e301c', '#140b06', 3);
    drawBevelPanel(ctx, 536, 424, 72, 32, '#0f172a', '#b88d42', 3);
    // Glowing compass dial inside binnacle (shifts from locked cyan to golden S 24° bearing!)
    rect(ctx, 546, 432, 52, 16, sailGold > 0.45 ? '#451a03' : '#083344');
    rect(ctx, 550, 435, 44, 10, sailGold > 0.45 ? '#fde047' : '#67e8f9');
    const needleX = Math.round(lerpNum(568, 578 + Math.sin(t * 4) * 2, sailGold));
    rect(ctx, needleX, 435, 4, 10, '#f43f5e');
    // Brass pedestal base moldings
    drawBevelPanel(ctx, 518, 498, 108, 18, '#6b4226', '#140b06', 2);
    rect(ctx, 532, 466, 80, 4, '#b88d42');
    rect(ctx, 558, 474, 28, 16, '#2b180e');
    rect(ctx, 564, 478, 16, 8, '#fbbf24');

    // Glowing starlight aura around the helm wheel (shifts cyan -> radiant gold as wheel spins faster!)
    drawLayeredGlow(
      ctx,
      wheelCx,
      wheelCy,
      76 + sailGold * 28,
      76 + sailGold * 28,
      Math.round(lerpNum(56, 251, sailGold)),
      Math.round(lerpNum(189, 191, sailGold)),
      Math.round(lerpNum(248, 36, sailGold)),
      0.26 + sailGold * 0.16,
      4
    );

    // 8 Carved wooden spokes + brass hand-grips — physically spin faster as sailGoldenUnfurl rises!
    const wheelSpin =
      0.18 +
      sailGold * (t * 3.4) +
      (1 - sailGold) * Math.sin(t * 1.15) * 0.045;
    for (let sp = 0; sp < 8; sp++) {
      const ang = (sp * Math.PI) / 4 + wheelSpin;
      const x2 = Math.round(wheelCx + Math.cos(ang) * 62);
      const y2 = Math.round(wheelCy + Math.sin(ang) * 62);
      const isNotchSpoke = sp === 2;
      drawPixelLine(ctx, wheelCx, wheelCy, x2, y2, '#140b06', 9);
      drawPixelLine(
        ctx,
        wheelCx,
        wheelCy,
        x2,
        y2,
        isNotchSpoke ? (sailGold > 0.45 ? '#fde047' : '#22d3ee') : '#92400e',
        5
      );
      drawPixelLine(
        ctx,
        wheelCx,
        wheelCy,
        x2,
        y2,
        isNotchSpoke ? '#ffffff' : '#f59e0b',
        2
      );
      // Turned wooden grip knob at spoke tip
      fillPixelEllipse(ctx, x2, y2, 6, 6, '#140b06');
      fillPixelEllipse(ctx, x2, y2, 4, 4, isNotchSpoke ? (sailGold > 0.45 ? '#fef08a' : '#67e8f9') : '#fbbf24');
      px(ctx, x2 - 1, y2 - 1, '#ffffff');
    }
    // Carved oak & polished brass outer wheel rim
    drawPixelEllipseRing(ctx, wheelCx, wheelCy, 48, 48, 10, '#140b06');
    drawPixelEllipseRing(ctx, wheelCx, wheelCy, 46, 46, 7, '#78350f');
    drawPixelEllipseRing(ctx, wheelCx, wheelCy, 44, 44, 3, sailGold > 0.45 ? '#fef08a' : '#fbbf24');
    // Central brass boss hub
    fillPixelEllipse(ctx, wheelCx, wheelCy, 14, 14, '#140b06');
    fillPixelEllipse(ctx, wheelCx, wheelCy, 11, 11, '#d97706');
    fillPixelEllipse(ctx, wheelCx, wheelCy, 7, 7, '#fde047');
    fillPixelEllipse(ctx, wheelCx - 2, wheelCy - 2, 3, 3, '#ffffff');

    // Iron helm locking pin (舵销) that snaps apart when sailGoldenUnfurl engages!
    const pinSplit = Math.round(sailGold * 24);
    if (sailGold < 0.85) {
      drawBevelPanel(ctx, wheelCx - 16 - pinSplit, wheelCy + 42, 14, 12, '#64748b', '#0f172a', 2);
      drawBevelPanel(ctx, wheelCx + 2 + pinSplit, wheelCy + 42, 14, 12, '#64748b', '#0f172a', 2);
    }
    if (sailGold > 0.08 && sailGold < 0.92) {
      drawPixelSparkleHiRes(ctx, wheelCx - 8 - pinSplit, wheelCy + 46, 6, '#fef08a');
      drawPixelSparkleHiRes(ctx, wheelCx + 8 + pinSplit, wheelCy + 46, 6, '#fbbf24');
    }

    // 11. Port & Starboard Brass Stanchion Deck Lanterns
    drawBevelPanel(ctx, 188, 356, 8, 44, '#334155', '#0f172a', 2);
    drawBevelPanel(ctx, 952, 356, 8, 44, '#334155', '#0f172a', 2);
    drawBrassShipLanternHiRes(ctx, 192, 330, t, 'cyan', 0, 0);
    drawBrassShipLanternHiRes(ctx, 956, 330, t, 'warm', 0, 0);

    // 12. Richly Planked Weathered Oak Quarterdeck Floor (y = 516..636)
    drawOakDeckPlanksHiRes(ctx, 0, 516, HIRES_W, 120, '#553826', 100, 24, 11);
    // Soft cyan moon-glint & lantern reflection strips along deck
    rect(ctx, 116, 526, 152, 4, 'rgba(103, 232, 249, 0.14)');
    rect(ctx, 882, 526, 156, 4, 'rgba(253, 224, 128, 0.16)');

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Room 2: captain_cabin (甲板二 · 船长油灯密室) — 1280×720 Koi-Density
// ============================================================================

function drawCaptainCabin(ctx: CanvasRenderingContext2D, state: GhostShipRenderState): void {
  const t = state.time;

  beginHiRes(ctx);
  try {

    // 1. Coffered Antique Oak Ceiling Beams & Paneled Stern Bulkhead
    drawBayerGradient(ctx, 0, 0, HIRES_W, 516, ['#190e09', '#2c1910', '#3a2216', '#2b180f']);
    // Heavy coffered ceiling beam header
    drawBevelPanel(ctx, 0, 0, HIRES_W, 74, '#24140c', '#0e0704', 3);
    for (let bx = 48; bx < HIRES_W; bx += 160) {
      drawBevelPanel(ctx, bx, 0, 34, 86, '#3c2315', '#0e0704', 2);
      rect(ctx, bx + 6, 76, 22, 6, '#b88d42'); // brass beam cap
    }

    // Carved recessed oak wainscoting wall panels across bulkhead
    for (let wx = 20; wx < HIRES_W; wx += 96) {
      drawBevelPanel(ctx, wx, 84, 88, 256, '#361f14', '#180d08', 2);
      drawBevelPanel(ctx, wx + 10, 96, 68, 232, '#412618', '#22120b', 2);
      // Lower wainscoting coffer below brass chair rail
      drawBevelPanel(ctx, wx + 8, 360, 72, 148, '#301b11', '#160c07', 2);
    }
    // Ornate brass wainscoting chair rail (y = 344)
    drawBevelPanel(ctx, 0, 342, HIRES_W, 12, '#b88d42', '#1a0f08', 2);
    rect(ctx, 4, 345, HIRES_W - 8, 2, '#fef08a');

    // Left Wall Framed Antique Sea Chart & Brass Ship Barometer (x = 120..290)
    drawBevelPanel(ctx, 130, 126, 136, 102, '#6b4226', '#140b06', 3);
    rect(ctx, 138, 134, 120, 86, '#f5e6c8');
    rect(ctx, 144, 140, 108, 74, '#e7d2a8');
    // Drawn miniature islands & dashed voyage route on framed map
    fillPixelEllipse(ctx, 174, 168, 18, 12, '#86a377');
    fillPixelEllipse(ctx, 224, 188, 16, 10, '#86a377');
    drawPixelQuadCurve(ctx, 178, 172, 200, 152, 222, 186, '#991b1b', 2, 10);
    // Brass barometer clock below map
    fillPixelEllipse(ctx, 198, 280, 26, 26, '#140b06');
    fillPixelEllipse(ctx, 198, 280, 22, 22, '#b88d42');
    fillPixelEllipse(ctx, 198, 280, 16, 16, '#fef3c7');
    drawPixelLine(ctx, 198, 280, 208, 272, '#0f172a', 2);

    // 2. Grand Multi-Pane Leaded Stern Gallery Windows Overlooking Bioluminescent Sea! (x = 328..952, y = 92..288)
    drawBevelPanel(ctx, 326, 90, 628, 202, '#54321e', '#120a05', 4);
    drawBevelPanel(ctx, 336, 100, 608, 182, '#3b2415', '#120a05', 3);

    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(342, 106, 596, 170);
      ctx.clip();
      // Bayer-dithered night sky & glowing cyan sea outside stern glass!
      drawBayerGradient(ctx, 342, 106, 596, 114, ['#061028', '#0c224a', '#123a6c', '#185484']);
      drawBayerGradient(ctx, 342, 220, 596, 56, ['#0e496e', '#082c4e', '#051a34']);
      // Glowing cyan sea horizon shimmer & bobbing bioluminescent wave crests
      rect(ctx, 342, 220, 596, 3, 'rgba(103, 232, 249, 0.55)');
      for (let w = 0; w < 18; w++) {
        const wx = 348 + ((w * 54 + Math.round(t * 18)) % 580);
        const wy = 228 + (w % 4) * 11;
        rect(ctx, wx, wy, 28, 3, 'rgba(34, 211, 238, 0.45)');
      }
      // Luminous sea moon & stars through stern panes
      drawLayeredGlow(ctx, 784, 158, 52, 52, 125, 211, 252, 0.28, 4);
      fillPixelEllipse(ctx, 784, 158, 22, 22, '#e0f2fe');
      fillPixelEllipse(ctx, 779, 154, 16, 16, '#ffffff');
      for (let s = 0; s < 26; s++) {
        const sx = 358 + ((s * 47) % 560);
        const sy = 114 + ((s * 23) % 92);
        const tw = 0.45 + 0.55 * Math.sin(t * 3.4 + s);
        ctx.fillStyle = `rgba(186, 230, 253, ${tw.toFixed(2)})`;
        ctx.fillRect(sx, sy, s % 4 === 0 ? 3 : 2, s % 4 === 0 ? 3 : 2);
      }
      // Heavy leaded stern mullions & transoms + subtle glass specular sheen
      for (const mx of [490, 638, 786]) {
        drawBevelPanel(ctx, mx - 5, 106, 10, 170, '#3b2415', '#140b06', 2);
      }
      for (const lmx of [416, 564, 712, 860]) {
        rect(ctx, lmx, 106, 3, 170, '#1f120b');
      }
      drawBevelPanel(ctx, 342, 184, 596, 10, '#3b2415', '#140b06', 2);
      rect(ctx, 342, 146, 596, 3, '#1f120b');
      rect(ctx, 342, 232, 596, 3, '#1f120b');
      // Diagonal glass reflection streaks
      for (let g = 0; g < 4; g++) {
        const gx = 370 + g * 148;
        drawPixelLine(ctx, gx, 114, gx - 22, 168, 'rgba(224, 242, 254, 0.14)', 4);
      }
    } finally {
      ctx.restore();
    }
    // Carved window sill ledge
    drawBevelPanel(ctx, 318, 286, 644, 14, '#6b4226', '#140b06', 2);

    // 3. Ship-in-a-Bottle Display Shelves & Nautical Library (Right Wall x = 1002..1186)
    drawBevelPanel(ctx, 1002, 128, 182, 388, '#422515', '#120a05', 3);
    for (let row = 0; row < 5; row++) {
      const sy = 194 + row * 68;
      drawBevelPanel(ctx, 1008, sy, 170, 10, '#5c351e', '#140b06', 2);
      if (row === 0 || row === 2) {
        // Detailed Pixel Ship-in-a-Bottle on wooden cradle!
        const bx = 1044;
        const by = sy - 38;
        // Wooden cradle stand
        rect(ctx, bx + 16, sy - 6, 64, 6, '#2b180e');
        // Bottle silhouette
        drawBevelPanel(ctx, bx, by + 6, 86, 28, '#0c4a6e', '#082f49', 2);
        rect(ctx, bx + 4, by + 10, 78, 20, 'rgba(186, 230, 253, 0.34)');
        // Bottle neck & cork
        drawBevelPanel(ctx, bx + 86, by + 13, 18, 14, '#0c4a6e', '#082f49', 2);
        rect(ctx, bx + 102, by + 15, 8, 10, '#b45309');
        // Miniature sailing galleon inside bottle!
        rect(ctx, bx + 20, by + 23, 44, 5, '#78350f');
        rect(ctx, bx + 32, by + 11, 2, 13, '#fef3c7');
        rect(ctx, bx + 48, by + 12, 2, 12, '#fef3c7');
        rect(ctx, bx + 26, by + 13, 12, 8, '#f8fafc');
        rect(ctx, bx + 42, by + 14, 12, 7, '#e0f2fe');
        // Glass specular glint
        rect(ctx, bx + 8, by + 12, 40, 2, '#ffffff');
      } else {
        // Leather-bound antique maritime ledgers & brass spyglass
        const spineColors = ['#7f1d1d', '#1e3a8a', '#065f46', '#92400e', '#312e81', '#581c87'];
        for (let b = 0; b < 8; b++) {
          const bx = 1016 + b * 19;
          const bh = 36 + ((b * 7 + row * 5) % 12);
          const col = spineColors[(b + row * 2) % spineColors.length]!;
          drawBevelPanel(ctx, bx, sy - bh, 16, bh, col, '#120a05', 2);
          rect(ctx, bx + 3, sy - bh + 6, 10, 2, '#fbbf24');
          rect(ctx, bx + 3, sy - 10, 10, 2, '#fbbf24');
        }
      }
    }

    // 4. Swaying Brass Gimbaled Oil Lamps (Center + Side Sconces!)
    const swayAmp = state.stageCue === 'lantern_sway' ? 24 : 12;
    const swayX = Math.sin(t * 2.1) * swayAmp;
    const lampX = Math.round(640 + swayX);
    const lampY = 186;
    // Brass ceiling chain & gimbal rings
    drawPixelLine(ctx, 640, 74, lampX, lampY, '#926728', 4);
    drawPixelEllipseRing(ctx, lampX, lampY + 20, 26, 26, 4, '#fbbf24');
    drawPixelEllipseRing(ctx, lampX, lampY + 20, 22, 12, 3, '#d97706');
    drawBrassShipLanternHiRes(ctx, 640, lampY + 4, t, 'warm', 0, swayX);
    // Extra wide warm cabin light cone
    drawLightCone(ctx, lampX, lampY + 36, 40, 320, 310, 253, 224, 128, 0.14, swayX * 1.6);

    // Flanking cabin wall gimbal oil lamps
    drawBrassShipLanternHiRes(ctx, 290, 212, t + 1.2, 'warm', 16, swayX * 0.45);
    drawBrassShipLanternHiRes(ctx, 976, 212, t + 2.4, 'warm', 16, swayX * 0.45);

    // 5. Carved Walnut Captain's Desk with Wax-Sealed Logbook, Brass Telescope & Pearl Globe (Clue #2, HiRes x = 412)
    drawBevelPanel(ctx, 312, 410, 204, 106, '#4f2d1b', '#140b06', 3);
    // Left & right carved drawer pedestals + central kneehole recess
    rect(ctx, 386, 424, 56, 90, '#24130b');
    for (const dx of [320, 448]) {
      for (let d = 0; d < 3; d++) {
        drawBevelPanel(ctx, dx, 424 + d * 28, 60, 24, '#5e3621', '#180d07', 2);
        rect(ctx, dx + 24, 434 + d * 28, 12, 4, '#fbbf24'); // brass drawer pull
      }
    }
    // Ornate beveled walnut desktop with emerald leather blotter inlay
    drawBevelPanel(ctx, 300, 396, 228, 18, '#6e4026', '#140b06', 3);
    rect(ctx, 344, 399, 138, 6, '#065f46');

    // Glowing Pearl Nautical Globe on Desk Left (x = 328)
    drawLayeredGlow(ctx, 330, 372, 26, 24, 103, 232, 249, 0.24, 3);
    rect(ctx, 322, 390, 16, 6, '#b88d42');
    rect(ctx, 328, 382, 4, 8, '#d97706');
    drawPixelEllipseRing(ctx, 330, 370, 15, 15, 2, '#fbbf24');
    fillPixelEllipse(ctx, 330, 370, 12, 12, '#0369a1');
    fillPixelEllipse(ctx, 327, 367, 6, 5, '#67e8f9');
    rect(ctx, 332, 371, 6, 4, '#34d399');
    px(ctx, 325, 365, '#ffffff');

    // Ship Logbook State Transition:
    //  - Unsolved: Closed dark crimson leather tome bound with cross-ribbon & blood-red wax seal
    //  - Solved: Wide-open ivory parchment with torn page, broken seal shards & radiant golden glow!
    const logOpen = Boolean(state.logbookSolved);
    if (logOpen) {
      const gPulse = 0.84 + 0.16 * Math.sin(t * 4.2);
      drawLayeredGlow(ctx, 404, 384, 78 * gPulse, 46 * gPulse, 251, 191, 36, 0.38, 4);
      drawBevelPanel(ctx, 362, 372, 46, 30, '#fef3c7', '#78350f', 2);
      drawBevelPanel(ctx, 408, 372, 34, 26, '#fde68a', '#78350f', 2);
      // Spine crease & golden margin highlight
      rect(ctx, 406, 374, 3, 24, '#b45309');
      // Jagged torn page corner cutout
      rect(ctx, 432, 388, 10, 10, '#6e4026');
      // Golden illuminated ink lines across open pages
      for (let ly = 379; ly <= 393; ly += 4) {
        rect(ctx, 369, ly, 32, 2, '#92400e');
      }
      rect(ctx, 413, 379, 20, 2, '#b45309');
      rect(ctx, 413, 385, 16, 2, '#d97706');
      // Broken red wax seal halves resting off to the side
      fillPixelEllipse(ctx, 356, 398, 4, 4, '#991b1b');
      fillPixelEllipse(ctx, 444, 398, 3, 3, '#b91c1c');
      // Rising golden motes above open logbook
      for (let m = 0; m < 4; m++) {
        const mx = 376 + m * 18 + Math.round(Math.sin(t * 3 + m) * 3);
        const my = 366 - Math.round((t * 14 + m * 9) % 18);
        drawPixelSparkleHiRes(ctx, mx, my, 3, '#fef08a');
      }
    } else {
      // Closed dark crimson-leather wax-sealed ledger
      drawBevelPanel(ctx, 372, 378, 62, 24, '#5c141d', '#1c0609', 2);
      rect(ctx, 376, 382, 54, 16, '#7f1d1d');
      // Brass corner brackets & cross-tied crimson ribbon
      rect(ctx, 374, 380, 6, 6, '#b88d42');
      rect(ctx, 426, 380, 6, 6, '#b88d42');
      rect(ctx, 374, 394, 6, 6, '#b88d42');
      rect(ctx, 426, 394, 6, 6, '#b88d42');
      rect(ctx, 374, 388, 58, 4, '#991b1b');
      rect(ctx, 401, 380, 4, 20, '#991b1b');
      // Prominent intact crimson wax seal right in center
      fillPixelEllipse(ctx, 403, 390, 8, 8, '#450a0a');
      fillPixelEllipse(ctx, 403, 390, 6, 6, '#dc2626');
      fillPixelEllipse(ctx, 401, 388, 2, 2, '#fca5a5');
      drawLayeredGlow(ctx, 403, 390, 38, 22, 220, 38, 38, 0.2, 3);
    }
    // Quill feather & brass inkwell
    drawBevelPanel(ctx, 452, 384, 14, 14, '#1e293b', '#090d16', 2);
    rect(ctx, 456, 386, 6, 4, '#b88d42');
    drawPixelLine(ctx, 459, 386, 470, 358, '#f8fafc', 3);
    drawPixelLine(ctx, 464, 372, 472, 364, '#e2e8f0', 4);
    // Brass Spyglass Telescope resting on desk right
    drawPixelLine(ctx, 480, 392, 514, 384, '#140b06', 9);
    drawPixelLine(ctx, 480, 392, 514, 384, '#d97706', 5);
    drawPixelLine(ctx, 482, 390, 512, 382, '#fef08a', 2);

    // 6. Iron-Bound Antique Sea Chest with Glowing Coral Glass Bottle Message (Clue #3, HiRes x = 688)
    drawBevelPanel(ctx, 622, 428, 134, 88, '#5c341d', '#140b06', 3);
    //Slightly open domed chest lid revealing glowing interior
    drawBevelPanel(ctx, 618, 410, 142, 22, '#784426', '#140b06', 3);
    rect(ctx, 624, 428, 130, 5, '#083344'); // glowing shadow crack inside chest
    // Riveted brass chest straps & lockplate
    for (const sx of [644, 724]) {
      drawBevelPanel(ctx, sx, 412, 10, 102, '#b88d42', '#1a0f08', 2);
      rect(ctx, sx + 3, 444, 4, 4, '#fef08a');
      rect(ctx, sx + 3, 484, 4, 4, '#fef08a');
    }
    drawBevelPanel(ctx, 678, 426, 22, 20, '#d97706', '#1a0f08', 2);
    rect(ctx, 687, 434, 4, 7, '#140b06'); // keyhole

    // Glowing Coral-Stoppered Glass Bottle peeking out!
    const bGlow = 0.72 + 0.28 * Math.sin(t * 4.5);
    drawLayeredGlow(ctx, 690, 410, 48 * bGlow, 38 * bGlow, 56, 189, 248, 0.36 * bGlow, 4);
    drawBevelPanel(ctx, 676, 390, 26, 34, '#38bdf8', '#082f49', 2);
    rect(ctx, 680, 394, 18, 26, '#7dd3fc');
    rect(ctx, 682, 400, 12, 16, '#fef3c7'); // rolled thank-you letter inside
    rect(ctx, 684, 404, 8, 2, '#92400e');
    rect(ctx, 684, 409, 8, 2, '#92400e');
    rect(ctx, 682, 395, 4, 18, '#e0f2fe'); // glass specular glint
    // Pink coral cork stopper!
    drawBevelPanel(ctx, 682, 380, 14, 12, '#fb7185', '#4c0519', 2);
    rect(ctx, 685, 382, 6, 4, '#fda4af');

    // 6b. TABOO TRAP ① (`ship_cursed_chest` — 船长室血封红漆木箱, logical x≈466, y≈226 -> HiRes x=882..982, y=408..506)
    // Dark iron-bound red-lacquered Envoy sea chest dripping dried crimson wax seals!
    const chestX = 882;
    const chestY = 414;
    const chestW = 100;
    const chestH = 92;
    const chestCursed = !state.helmCalibrated && clamp01(state.dawnProgress) < 0.7;
    const chestPulse = 0.65 + 0.35 * Math.sin(t * 3.6);
    if (chestCursed) {
      drawLayeredGlow(ctx, chestX + 50, chestY + 46, 64 * chestPulse, 48 * chestPulse, 153, 27, 27, 0.24, 3);
      drawLayeredGlow(ctx, chestX + 50, chestY + 32, 34 * chestPulse, 20 * chestPulse, 20, 184, 166, 0.16, 3);
    }
    // Heavy iron-bound crimson-lacquer chest body & arched lid
    drawBevelPanel(ctx, chestX + 4, chestY + 24, chestW - 8, chestH - 24, '#4c0d16', '#140507', 3);
    drawBevelPanel(ctx, chestX, chestY, chestW, 28, '#6b121f', '#140507', 3);
    rect(ctx, chestX + 6, chestY + 6, chestW - 12, 5, '#991b1b');
    // Dark eerie shadow crack beneath lid with spectral teal glints when still cursed!
    rect(ctx, chestX + 6, chestY + 26, chestW - 12, 6, '#05060a');
    if (chestCursed && Math.sin(t * 2.1) > -0.35) {
      rect(ctx, chestX + 34, chestY + 28, 6, 3, '#2dd4bf');
      rect(ctx, chestX + 60, chestY + 28, 6, 3, '#2dd4bf');
      px(ctx, chestX + 36, chestY + 29, '#f0fdfa');
      px(ctx, chestX + 62, chestY + 29, '#f0fdfa');
    }
    // Heavy riveted black-iron reinforcing straps & corner brackets
    for (const sx of [chestX + 14, chestX + chestW - 24]) {
      drawBevelPanel(ctx, sx, chestY + 2, 10, chestH - 4, '#27303f', '#090d14', 2);
      rect(ctx, sx + 3, chestY + 12, 4, 4, '#64748b');
      rect(ctx, sx + 3, chestY + 46, 4, 4, '#64748b');
      rect(ctx, sx + 3, chestY + 74, 4, 4, '#64748b');
    }
    // Heavy rusted iron padlock hasp in center
    drawBevelPanel(ctx, chestX + 40, chestY + 20, 20, 26, '#334155', '#090d14', 2);
    rect(ctx, chestX + 48, chestY + 30, 4, 9, '#090d14');
    // Dripping dried crimson wax seals across lid seam & front face!
    const waxSeals: readonly [number, number, number][] = [
      [chestX + 50, chestY + 44, 24],
      [chestX + 30, chestY + 30, 16],
      [chestX + 72, chestY + 32, 18],
    ];
    for (const [wx, wy, dripLen] of waxSeals) {
      fillPixelEllipse(ctx, wx, wy, 7, 7, '#450a0a');
      fillPixelEllipse(ctx, wx, wy, 5, 5, '#b91c1c');
      rect(ctx, wx - 2, wy - 2, 2, 2, '#f87171');
      // Dried crimson wax drip trail running downward
      rect(ctx, wx - 2, wy + 5, 4, dripLen, '#450a0a');
      rect(ctx, wx - 1, wy + 5, 2, Math.max(4, dripLen - 3), '#991b1b');
      rect(ctx, wx - 2, wy + 5 + dripLen, 4, 3, '#7f1d1d');
    }
    // Subtle golden protective ward cross if helm is calibrated (curse neutralized)
    if (state.helmCalibrated) {
      drawPixelSparkleHiRes(ctx, chestX + 50, chestY + 34, 8, '#fde047');
    }

    // 7. Polished Mahogany Floor + Ornate Crimson-Gold Turkish Deck Rug (y = 516..636)
    drawOakDeckPlanksHiRes(ctx, 0, 516, HIRES_W, 120, '#442a1b', 88, 24, 23);
    // Crimson-gold Turkish rug with tasseled fringe & stepped geometric border
    const rugX = 272;
    const rugY = 530;
    const rugW = 736;
    const rugH = 74;
    // Golden fringe tassels along left & right edges
    for (let fy = rugY + 4; fy < rugY + rugH - 2; fy += 6) {
      rect(ctx, rugX - 10, fy, 10, 3, '#fde68a');
      rect(ctx, rugX + rugW, fy, 10, 3, '#fde68a');
    }
    drawBevelPanel(ctx, rugX, rugY, rugW, rugH, '#7f1d1d', '#290707', 3);
    rect(ctx, rugX + 10, rugY + 8, rugW - 20, rugH - 16, '#991b1b');
    // Inner gold double border
    rect(ctx, rugX + 16, rugY + 12, rugW - 32, 4, '#fbbf24');
    rect(ctx, rugX + 16, rugY + rugH - 16, rugW - 32, 4, '#fbbf24');
    rect(ctx, rugX + 16, rugY + 12, 4, rugH - 24, '#fbbf24');
    rect(ctx, rugX + rugW - 20, rugY + 12, 4, rugH - 24, '#fbbf24');
    // Woven diamond medallions across rug center
    for (let dx = rugX + 64; dx < rugX + rugW - 56; dx += 88) {
      fillPixelPolygon(
        ctx,
        [
          [dx, rugY + 22],
          [dx + 22, rugY + 37],
          [dx, rugY + 52],
          [dx - 22, rugY + 37],
        ],
        '#b45309'
      );
      fillPixelPolygon(
        ctx,
        [
          [dx, rugY + 27],
          [dx + 14, rugY + 37],
          [dx, rugY + 47],
          [dx - 14, rugY + 37],
        ],
        '#fde047'
      );
      fillPixelPolygon(
        ctx,
        [
          [dx, rugY + 32],
          [dx + 6, rugY + 37],
          [dx, rugY + 42],
          [dx - 6, rugY + 37],
        ],
        '#0e7490'
      );
    }

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Room 3: chart_room (甲板三 · 星象海图室 / 星图导航观测舱) — 1280×720 Koi-Density
// ============================================================================

function drawChartRoom(ctx: CanvasRenderingContext2D, state: GhostShipRenderState): void {
  const t = state.time;

  beginHiRes(ctx);
  try {

    // 1. Deep Celestial Dome Star Map Painted Across Upper Bulkhead (y = 0..320)
    drawBayerGradient(ctx, 0, 0, HIRES_W, 330, ['#050c20', '#0a1838', '#0f2552', '#143366']);

    // Vaulted dome arch painted sky disc
    fillPixelEllipse(ctx, 640, 296, 650, 272, '#0b1b3e');
    drawPixelEllipseRing(ctx, 640, 296, 648, 270, 6, '#b88d42');
    // Golden celestial meridian & latitude arcs painted on the dome
    for (const [rx, ry] of [
      [220, 124],
      [360, 194],
      [500, 244],
    ] as const) {
      drawPixelEllipseRing(ctx, 640, 304, rx, ry, 3, 'rgba(251, 191, 36, 0.28)');
    }
    // Vertical dome zodiac longitude ribs
    for (let ang = -3; ang <= 3; ang++) {
      drawPixelQuadCurve(
        ctx,
        640,
        26,
        640 + ang * 116,
        160,
        640 + ang * 195,
        308,
        'rgba(251, 191, 36, 0.20)',
        2,
        14
      );
    }

    // Painted Constellation Lines & Sparkling Gold/Cyan Stars
    const domeStars: readonly (readonly [number, number])[] = [
      [210, 146], [286, 108], [362, 152], [446, 94], [534, 82],
      [640, 64], [744, 102], [838, 86], [944, 142], [1048, 114],
      [624, 182], [672, 154], [492, 166], [790, 178],
    ];
    for (let i = 0; i < domeStars.length - 1; i++) {
      const [x1, y1] = domeStars[i]!;
      const [x2, y2] = domeStars[i + 1]!;
      if (Math.abs(x1 - x2) < 220) {
        drawPixelLine(ctx, x1, y1, x2, y2, 'rgba(125, 211, 252, 0.34)', 2);
      }
    }
    for (let i = 0; i < domeStars.length; i++) {
      const [sx, sy] = domeStars[i]!;
      const tw = 0.55 + 0.45 * Math.sin(t * 3.6 + i * 1.4);
      drawPixelSparkleHiRes(
        ctx,
        sx,
        sy,
        i % 3 === 0 ? 6 : 4,
        `rgba(254, 240, 138, ${tw.toFixed(2)})`
      );
    }

    // 2. Wood-and-Brass Lower Bulkhead Wall & Hanging Constellation Banners (y = 304..516)
    drawBevelPanel(ctx, 0, 304, HIRES_W, 212, '#1d263b', '#0a0f1c', 2);
    for (let px0 = 24; px0 < HIRES_W; px0 += 92) {
      drawBevelPanel(ctx, px0, 318, 82, 188, '#26324d', '#111827', 2);
    }
    // Brass dome cornice rail
    drawBevelPanel(ctx, 0, 298, HIRES_W, 14, '#b88d42', '#1a0f08', 2);
    rect(ctx, 4, 301, HIRES_W - 8, 2, '#fef08a');

    // Hanging Deep-Sapphire & Gold Constellation Banners!
    const drawConstellationBanner = (bx: number, by: number, phase: number) => {
      const sway = Math.round(Math.sin(t * 1.6 + phase) * 3);
      // Brass crossbar rod
      drawBevelPanel(ctx, bx - 30, by, 60, 8, '#b88d42', '#1a0f08', 2);
      fillPixelEllipse(ctx, bx - 32, by + 4, 5, 5, '#fbbf24');
      fillPixelEllipse(ctx, bx + 32, by + 4, 5, 5, '#fbbf24');
      // Swallowtail navy-velvet banner cloth
      fillPixelPolygon(
        ctx,
        [
          [bx - 24, by + 8],
          [bx + 24, by + 8],
          [bx + 24 + sway, by + 114],
          [bx + sway, by + 96],
          [bx - 24 + sway, by + 114],
        ],
        '#172554'
      );
      drawPixelLine(ctx, bx - 22, by + 10, bx - 22 + sway, by + 110, '#fbbf24', 2);
      drawPixelLine(ctx, bx + 22, by + 10, bx + 22 + sway, by + 110, '#fbbf24', 2);
      // Embroidered golden crescent moon & star sigil
      fillPixelEllipse(ctx, bx + Math.round(sway * 0.5), by + 46, 11, 11, '#fde047');
      fillPixelEllipse(ctx, bx + 5 + Math.round(sway * 0.5), by + 43, 9, 9, '#172554');
      drawPixelSparkleHiRes(ctx, bx + Math.round(sway * 0.6), by + 74, 5, '#67e8f9');
    };
    drawConstellationBanner(340, 310, 0.4);
    drawConstellationBanner(814, 310, 1.9);

    // 3. Left & Right Mahogany Spyglass, Scroll & Bioluminescent Lantern Jar Cabinets
    for (const [sx, side] of [
      [128, 0],
      [986, 1],
    ] as const) {
      drawBevelPanel(ctx, sx, 316, 156, 200, '#3a2215', '#120a05', 3);
      for (let row = 0; row < 3; row++) {
        const ry = 368 + row * 56;
        drawBevelPanel(ctx, sx + 8, ry, 140, 8, '#54321e', '#140b06', 2);
        // Rolled parchment star charts with ribbon ties
        drawBevelPanel(ctx, sx + 16, ry - 20, 48, 16, '#fef3c7', '#78350f', 2);
        rect(ctx, sx + 38, ry - 20, 4, 16, '#991b1b');
        // Brass spyglass on stand
        drawPixelLine(ctx, sx + 74, ry - 8, sx + 126, ry - 18, '#b45309', 7);
        drawPixelLine(ctx, sx + 76, ry - 10, sx + 124, ry - 20, '#fde047', 2);
      }
      // Glowing Bioluminescent Specimen Lantern Jar atop each cabinet!
      const jarX = sx + 78;
      const jarY = 286;
      const jPulse = 0.78 + 0.22 * Math.sin(t * 3.8 + side * 2.1);
      drawLayeredGlow(ctx, jarX, jarY + 14, 44 * jPulse, 36 * jPulse, 34, 211, 238, 0.32 * jPulse, 4);
      drawBevelPanel(ctx, jarX - 14, jarY, 28, 30, '#0c4a6e', '#082f49', 2);
      rect(ctx, jarX - 10, jarY + 4, 20, 22, '#22d3ee');
      rect(ctx, jarX - 6, jarY + 8, 12, 14, '#cffafe');
      drawBevelPanel(ctx, jarX - 11, jarY - 6, 22, 8, '#b88d42', '#1a0f08', 2);
      // Floating glowing motes inside jar
      px(ctx, jarX - 3, jarY + 11 + Math.round(Math.sin(t * 5 + side) * 2), '#ffffff');
      px(ctx, jarX + 4, jarY + 16 - Math.round(Math.cos(t * 4 + side) * 2), '#ffffff');
    }

    // 4. Giant Polished Brass Armillary Astrolabe (Unaligned Cool Cyan Wobble -> Aligned Radiant Golden Glow!)
    const astroX = 576;
    const astroY = 246;
    const astroSolved = Boolean(state.astrolabeAligned);
    const spinSpeed = state.stageCue === 'astrolabe_spin' ? 2.6 : astroSolved ? 1.15 : 0.48;
    const rot = t * spinSpeed;

    // Suspension brass column from dome apex
    drawBevelPanel(ctx, astroX - 6, 0, 12, 154, '#b88d42', '#1a0f08', 2);
    rect(ctx, astroX - 2, 0, 3, 152, '#fef08a');
    drawLayeredGlow(
      ctx,
      astroX,
      astroY,
      astroSolved ? 156 : 122,
      astroSolved ? 132 : 102,
      astroSolved ? 251 : 56,
      astroSolved ? 191 : 189,
      astroSolved ? 36 : 248,
      astroSolved ? 0.38 : 0.2,
      4
    );

    // Golden zenith alignment beam shining down onto the star chart & silver pin once aligned!
    if (astroSolved) {
      const beamPulse = 0.85 + 0.15 * Math.sin(t * 4.4);
      drawLightCone(ctx, astroX, astroY + 12, 28, 124, 154, 253, 224, 71, 0.24 * beamPulse, 0);
    }

    // Outer graduated brass zodiac ring (double-beveled pixel ring!)
    drawPixelEllipseRing(ctx, astroX, astroY, 92, 92, 10, '#1a0f08');
    drawPixelEllipseRing(ctx, astroX, astroY, 90, 90, 7, astroSolved ? '#d97706' : '#78350f');
    drawPixelEllipseRing(ctx, astroX, astroY, 88, 88, 3, astroSolved ? '#fef08a' : '#b45309');
    // 12 zodiac tick studs around outer ring
    for (let z = 0; z < 12; z++) {
      const za = (z * Math.PI) / 6;
      const zx = Math.round(astroX + Math.cos(za) * 87);
      const zy = Math.round(astroY + Math.sin(za) * 87);
      rect(ctx, zx - 2, zy - 2, 4, 4, astroSolved ? '#ffffff' : '#fde68a');
    }

    // Inner orbital rings: discordant wobble when unaligned -> harmonious radiant gold zenith alignment when solved!
    const r1y = astroSolved
      ? 68
      : Math.max(16, Math.round(Math.abs(Math.sin(rot * 1.1 + 0.4)) * 74));
    drawPixelEllipseRing(ctx, astroX, astroY, 82, r1y, 5, astroSolved ? '#fde047' : '#b45309');
    drawPixelEllipseRing(ctx, astroX, astroY, 80, Math.max(12, r1y - 2), 2, astroSolved ? '#ffffff' : '#fbbf24');

    const r2x = astroSolved
      ? 68
      : Math.max(16, Math.round(Math.abs(Math.cos(rot * 0.72 - 0.6)) * 78));
    drawPixelEllipseRing(ctx, astroX, astroY, r2x, 78, 4, astroSolved ? '#fbbf24' : '#38bdf8');
    drawPixelEllipseRing(ctx, astroX, astroY, Math.max(12, r2x - 2), 76, 2, astroSolved ? '#fef9c3' : '#bae6fd');

    // Rotating brass equatorial axis rod & orbiting tiny planets (locks upright vertical zenith when aligned!)
    const axisAng = astroSolved ? Math.PI * 0.5 : rot * 0.55 + Math.sin(t * 2.1) * 0.25;
    const axX = Math.round(Math.cos(axisAng) * 66);
    const axY = Math.round(Math.sin(axisAng) * 66);
    drawPixelLine(ctx, astroX - axX, astroY - axY, astroX + axX, astroY + axY, astroSolved ? '#fef08a' : '#d97706', 3);
    fillPixelEllipse(ctx, astroX + axX, astroY + axY, 6, 6, '#fde047');
    fillPixelEllipse(ctx, astroX - axX, astroY - axY, 5, 5, astroSolved ? '#fef9c3' : '#67e8f9');

    // Star core at astrolabe center (cool unaligned blue -> dazzling radiant sun-gold when solved!)
    fillPixelEllipse(ctx, astroX, astroY, 16, 16, astroSolved ? '#d97706' : '#0284c7');
    fillPixelEllipse(ctx, astroX, astroY, 12, 12, astroSolved ? '#fde047' : '#bae6fd');
    fillPixelEllipse(ctx, astroX - 2, astroY - 2, 6, 6, '#ffffff');
    drawPixelSparkleHiRes(
      ctx,
      astroX,
      astroY,
      astroSolved ? 28 : 18,
      astroSolved ? '#fef9c3' : 'rgba(224, 242, 254, 0.72)'
    );
    if (astroSolved) {
      const hRing = (t * 0.9) % 1;
      drawPixelEllipseRing(
        ctx,
        astroX,
        astroY,
        Math.round(32 + hRing * 62),
        Math.round(32 + hRing * 62),
        2,
        `rgba(254, 240, 138, ${((1 - hRing) * 0.75).toFixed(2)})`
      );
    }

    // 5. Wide Mahogany Drafting Table with Star Charts, Sextant, Compass Rose & Silver Pin (Clue #4, HiRes x = 576)
    // Carved trestle legs & lower chart-scroll shelf
    drawBevelPanel(ctx, 434, 412, 286, 104, '#472918', '#140b06', 3);
    rect(ctx, 464, 428, 226, 86, '#23130b');
    // Under-table rolled star-chart tubes
    for (let c = 0; c < 4; c++) {
      drawBevelPanel(ctx, 476 + c * 52, 478, 44, 16, '#f5e6c8', '#78350f', 2);
    }
    // Wide mahogany drafting tabletop
    drawBevelPanel(ctx, 418, 396, 318, 20, '#6b3e24', '#140b06', 3);
    rect(ctx, 424, 400, 306, 3, '#9a5b36');
    // Brass table corner plates
    rect(ctx, 418, 396, 14, 10, '#fbbf24');
    rect(ctx, 722, 396, 14, 10, '#fbbf24');

    // Spread Star Chart Parchment + Drawn Compass Rose + Brass Sextant!
    drawBevelPanel(ctx, 452, 378, 248, 28, '#0c2748', '#b88d42', 3);
    // Subtle drawn star grid & golden compass rose on left of chart
    for (let gx = 468; gx < 690; gx += 28) {
      rect(ctx, gx, 382, 1, 20, 'rgba(125, 211, 252, 0.28)');
    }
    drawPixelSparkleHiRes(ctx, 492, 392, 9, '#fbbf24');
    // Brass Sextant resting on right side of drafting table
    drawPixelLine(ctx, 646, 382, 668, 398, '#fbbf24', 3);
    drawPixelLine(ctx, 646, 382, 634, 398, '#fbbf24', 3);
    drawPixelQuadCurve(ctx, 632, 398, 650, 404, 670, 398, '#fde047', 3, 8);

    // Glowing Southern Cross Silver Star Pin (shifts from unaligned cyan to aligned radiant gold!)
    const pinPulse = 0.7 + 0.3 * Math.sin(t * 5.2);
    drawLayeredGlow(
      ctx,
      576,
      386,
      (astroSolved ? 56 : 44) * pinPulse,
      (astroSolved ? 38 : 30) * pinPulse,
      astroSolved ? 253 : 125,
      astroSolved ? 224 : 211,
      astroSolved ? 71 : 252,
      (astroSolved ? 0.54 : 0.44) * pinPulse,
      4
    );
    rect(ctx, 573, 368, 6, 24, '#e2e8f0');
    rect(ctx, 575, 368, 2, 24, '#ffffff');
    drawBevelPanel(
      ctx,
      566,
      360,
      20,
      14,
      astroSolved ? '#fbbf24' : '#22d3ee',
      astroSolved ? '#78350f' : '#083344',
      2
    );
    drawPixelSparkleHiRes(ctx, 576, 367, astroSolved ? 11 : 7, astroSolved ? '#fef9c3' : '#ffffff');

    // Flanking Cyan Star-Light Ship Lanterns
    drawBrassShipLanternHiRes(ctx, 326, 294, t, 'cyan', 26, Math.sin(t * 1.8) * 3);
    drawBrassShipLanternHiRes(ctx, 830, 294, t + 1.5, 'cyan', 26, Math.sin(t * 1.8 + 1) * 3);

    // 6. Dark Indigo-Stained Oak Observatory Floor with Inlaid Brass Star Border (y = 516..636)
    drawOakDeckPlanksHiRes(ctx, 0, 516, HIRES_W, 120, '#2a2d44', 88, 24, 37);
    rect(ctx, 240, 536, 800, 4, 'rgba(251, 191, 36, 0.42)');
    rect(ctx, 240, 610, 800, 4, 'rgba(251, 191, 36, 0.42)');

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Room 4: cargo_hold (甲板四 · 荧光底舱 / 底层橡木货舱) — 1280×720 Koi-Density
// ============================================================================

function drawCargoHold(ctx: CanvasRenderingContext2D, state: GhostShipRenderState): void {
  const t = state.time;

  beginHiRes(ctx);
  try {

    // 1. Deep Curved Oak Hull Planking & Heavy Timber Ribs (y = 0..516)
    drawBayerGradient(ctx, 0, 0, HIRES_W, 516, ['#120b07', '#1e130c', '#291a11', '#1a110b']);
    // Horizontal interior hull strakes with caulk seams
    for (let hy = 64; hy < 516; hy += 36) {
      rect(ctx, 0, hy, HIRES_W, 3, '#0d0704');
      rect(ctx, 0, hy + 3, HIRES_W, 2, 'rgba(138, 90, 52, 0.16)');
    }
    // Curved Ribbed Heavy Oak Hull Frames & Iron-Bolted Stanchions
    for (let rx = 56; rx < HIRES_W; rx += 152) {
      // Slightly curved vertical hull rib using stepped bevel blocks
      drawBevelPanel(ctx, rx, 0, 32, 160, '#3e2516', '#100804', 3);
      drawBevelPanel(ctx, rx + 4, 160, 30, 200, '#3a2214', '#100804', 3);
      drawBevelPanel(ctx, rx + 10, 360, 28, 156, '#331e12', '#100804', 3);
      // Iron bolt strap plates across each rib
      for (const by of [118, 256, 404]) {
        drawBevelPanel(ctx, rx + 2, by, 34, 12, '#334155', '#0f172a', 2);
        rect(ctx, rx + 8, by + 4, 4, 4, '#94a3b8');
        rect(ctx, rx + 26, by + 4, 4, 4, '#94a3b8');
      }
    }
    // Massive Overhead Deck Beam with Notched Knees
    drawBevelPanel(ctx, 0, 56, HIRES_W, 28, '#4a2e1b', '#120a05', 3);
    rect(ctx, 4, 60, HIRES_W - 8, 3, '#73482b');

    // 2. Stacked Oak Spice Barrels, Rope-Bound Expedition Crates & Vintage Sea Chests
    const drawOakBarrelHiRes = (bx: number, by: number) => {
      const bRamp = makeRamp('#734527');
      drawBevelPanel(ctx, bx + 4, by, 56, 76, bRamp.base, '#140b06', 3);
      // Rounded barrel stave bulge sides
      rect(ctx, bx, by + 12, 6, 52, bRamp.sh2);
      rect(ctx, bx + 58, by + 12, 6, 52, bRamp.sh2);
      // Vertical barrel staves
      for (let sx = bx + 14; sx < bx + 54; sx += 12) {
        rect(ctx, sx, by + 4, 2, 68, bRamp.sh);
      }
      rect(ctx, bx + 16, by + 4, 4, 68, bRamp.hi);
      // Heavy riveted dark-iron hoops
      drawBevelPanel(ctx, bx, by + 12, 64, 9, '#334155', '#0f172a', 2);
      drawBevelPanel(ctx, bx, by + 54, 64, 9, '#334155', '#0f172a', 2);
      // Cinnamon-gold spice guild stencil emblem
      drawBevelPanel(ctx, bx + 20, by + 29, 24, 18, '#b45309', '#2b1406', 2);
      rect(ctx, bx + 26, by + 35, 12, 6, '#fde047');
    };

    // Left pyramid of cinnamon-tea spice barrels
    drawOakBarrelHiRes(154, 440);
    drawOakBarrelHiRes(224, 440);
    drawOakBarrelHiRes(188, 366);
    drawOakBarrelHiRes(296, 440);

    // Rope-Bound Expedition Crate & Coiled Anchor Rope
    const drawExpeditionCrateHiRes = (cx: number, cy: number, cw: number, ch: number) => {
      drawBevelPanel(ctx, cx, cy, cw, ch, '#6b4226', '#160c07', 3);
      drawBevelPanel(ctx, cx + 8, cy + 8, cw - 16, ch - 16, '#57351e', '#1e1109', 2);
      // Diagonal wooden cross-brace
      drawPixelLine(ctx, cx + 10, cy + 10, cx + cw - 10, cy + ch - 10, '#7c4d2d', 6);
      drawPixelLine(ctx, cx + cw - 10, cy + 10, cx + 10, cy + ch - 10, '#7c4d2d', 6);
      // Rope lashings tied around crate
      rect(ctx, cx + Math.floor(cw / 2) - 4, cy + 2, 8, ch - 4, '#c29b62');
      rect(ctx, cx + 2, cy + Math.floor(ch / 2) - 3, cw - 4, 6, '#c29b62');
      rect(ctx, cx + Math.floor(cw / 2) - 1, cy + 2, 2, ch - 4, '#785024');
    };
    drawExpeditionCrateHiRes(378, 442, 74, 74);
    drawCoiledRopeHiRes(ctx, 388, 412, 54, 30);

    // Right-side vintage expedition crate & sea chest (behind Bosun Bear, clear of sliding watertight hatch!)
    drawExpeditionCrateHiRes(902, 446, 68, 70);
    drawBevelPanel(ctx, 818, 464, 78, 52, '#5c341d', '#140b06', 3);
    rect(ctx, 834, 466, 6, 48, '#b88d42');
    rect(ctx, 876, 466, 6, 48, '#b88d42');

    // 3. Clusters of Luminous Cyan-Violet Starlight Barnacles & Sea Crystals Clinging to Hull Planks!
    const bellPull = clamp01(state.bellPulled ?? 0);
    const hatchSlide = clamp01(state.vaultHatchSlide ?? (state.vaultUnlocked ? 1 : 0));
    const barnacleClusters: readonly (readonly [number, number, boolean])[] = [
      [122, 266, false],
      [276, 232, true],
      [430, 300, false],
      [704, 252, true],
      [772, 468, false],
      [926, 288, true],
      [1024, 246, false],
      [140, 488, true],
    ];
    const chimeBoost = Math.max(
      state.stageCue === 'barnacle_chime' ? 1.48 : 1.0,
      1.0 + bellPull * 0.9
    );
    for (let i = 0; i < barnacleClusters.length; i++) {
      const [bx, by, isViolet] = barnacleClusters[i]!;
      const pulse = (0.66 + 0.34 * Math.sin(t * 3.4 + i * 1.5)) * chimeBoost;
      drawLayeredGlow(
        ctx,
        bx,
        by,
        (40 + bellPull * 28) * pulse,
        (30 + bellPull * 22) * pulse,
        bellPull > 0.1 ? 34 : isViolet ? 167 : 34,
        bellPull > 0.1 ? 211 : isViolet ? 139 : 211,
        bellPull > 0.1 ? 238 : isViolet ? 250 : 238,
        0.32 * Math.min(1.8, pulse),
        3
      );
      // Sculpted crystalline barnacle cones & glowing sea crystal shards
      const mainCol = bellPull > 0.15 ? '#06b6d4' : isViolet ? '#7c3aed' : '#0891b2';
      const hiCol = bellPull > 0.15 ? '#cffafe' : isViolet ? '#ddd6fe' : '#a5f3fc';
      const darkCol = isViolet ? '#2e1065' : '#083344';
      fillPixelPolygon(
        ctx,
        [
          [bx - 16, by + 10],
          [bx - 8, by - 12],
          [bx + 4, by - 10],
          [bx + 12, by + 10],
        ],
        darkCol
      );
      fillPixelPolygon(
        ctx,
        [
          [bx - 12, by + 8],
          [bx - 6, by - 9],
          [bx + 2, by - 7],
          [bx + 8, by + 8],
        ],
        mainCol
      );
      rect(ctx, bx - 5, by - 7, 5, 5, hiCol);
      // Secondary crystal spire beside barnacle
      fillPixelPolygon(
        ctx,
        [
          [bx + 6, by + 12],
          [bx + 14, by - 4],
          [bx + 22, by + 12],
        ],
        bellPull > 0.15 ? '#67e8f9' : isViolet ? '#a78bfa' : '#22d3ee'
      );
      px(ctx, bx + 14, by - 2, '#ffffff');
      // Cyan acoustic resonance flare sparks erupting from every barnacle when bronze bell rings!
      if (bellPull > 0.08) {
        drawPixelSparkleHiRes(
          ctx,
          bx + Math.round(Math.sin(t * 9 + i) * 6),
          by - 10 - Math.round(bellPull * 8),
          Math.round(5 + bellPull * 6),
          '#67e8f9'
        );
      }
    }

    // 4. Suspended Pearl-Crested Bronze Ship's Bell on Oak Gantry (Clue #5: pearl_ship_bell, HiRes x = 548)
    drawBevelPanel(ctx, 490, 286, 18, 230, '#4a2e1b', '#140b06', 3);
    drawBevelPanel(ctx, 592, 286, 18, 230, '#4a2e1b', '#140b06', 3);
    drawBevelPanel(ctx, 480, 274, 140, 22, '#633c22', '#140b06', 3);
    // Diagonal corner knee braces on gantry
    drawPixelLine(ctx, 506, 324, 534, 294, '#3b2415', 7);
    drawPixelLine(ctx, 594, 324, 566, 294, '#3b2415', 7);

    const baseBellSwing =
      state.stageCue === 'barnacle_chime' ? Math.sin(t * 14) * 10 : Math.sin(t * 1.8) * 2.4;
    const pullBellSwing = bellPull > 0.01 ? Math.sin(t * 16.0) * 30 * bellPull : 0;
    const bellSwing = baseBellSwing + pullBellSwing;
    const bellX = Math.round(548 + bellSwing);
    const bellY = 356;

    // Concentric brass & pearl sound-rings when the interactive 铜钟暗索拉绳 is pulled!
    if (bellPull > 0.03) {
      for (let ringIdx = 0; ringIdx < 3; ringIdx++) {
        const rp = (t * 2.15 + ringIdx / 3) % 1;
        const rx = Math.round(34 + rp * 156);
        const ry = Math.round(28 + rp * 132);
        const alpha = (1 - rp) * bellPull * 0.82;
        if (alpha > 0.03) {
          drawPixelEllipseRing(
            ctx,
            bellX,
            bellY + 4,
            rx,
            ry,
            ringIdx === 0 ? 4 : 3,
            ringIdx === 2
              ? `rgba(103, 232, 249, ${alpha.toFixed(2)})`
              : `rgba(253, 224, 71, ${alpha.toFixed(2)})`
          );
        }
      }
    }

    drawLayeredGlow(
      ctx,
      bellX,
      bellY + 12,
      62 + bellPull * 38,
      54 + bellPull * 30,
      251,
      191,
      36,
      0.30 * Math.min(1.6, chimeBoost),
      4
    );
    // Brass yoke & mount
    drawPixelLine(ctx, 548, 296, bellX, bellY - 26, '#b88d42', 6);
    // Sculpted bronze ship's bell silhouette
    fillPixelPolygon(
      ctx,
      [
        [bellX - 18, bellY - 24],
        [bellX + 18, bellY - 24],
        [bellX + 26, bellY + 10],
        [bellX + 34, bellY + 20],
        [bellX - 34, bellY + 20],
        [bellX - 26, bellY + 10],
      ],
      '#241406'
    );
    fillPixelPolygon(
      ctx,
      [
        [bellX - 15, bellY - 21],
        [bellX + 15, bellY - 21],
        [bellX + 22, bellY + 9],
        [bellX + 29, bellY + 17],
        [bellX - 29, bellY + 17],
        [bellX - 22, bellY + 9],
      ],
      '#d97706'
    );
    // Golden rim highlights & left specular stripe
    rect(ctx, bellX - 14, bellY - 18, 6, 32, '#fde047');
    rect(ctx, bellX - 26, bellY + 12, 52, 4, '#fbbf24');
    // Embossed Glowing Pearl Crest on Bell Face!
    fillPixelEllipse(ctx, bellX, bellY - 2, 9, 9, '#0284c7');
    fillPixelEllipse(ctx, bellX, bellY - 2, 7, 7, '#e0f2fe');
    fillPixelEllipse(ctx, bellX - 2, bellY - 4, 3, 3, '#ffffff');
    // Bronze clapper & braided center bell rope
    const clapperX = Math.round(bellX + bellSwing * 0.28);
    fillPixelEllipse(ctx, clapperX, bellY + 24, 6, 6, '#78350f');
    drawPixelQuadCurve(
      ctx,
      clapperX,
      bellY + 28,
      bellX + bellSwing * 0.55,
      bellY + 60,
      bellX - 4,
      bellY + 92,
      '#c29b62',
      3,
      8
    );

    // Interactive 铜钟暗索拉绳 (Brass Pulley on Left Gantry Post + Visibly Dropping Brass Pull-Ring at HiRes x = 446)
    const cordPullOffset = Math.round(bellPull * 30);
    // Subtle vertical brass guide rail showing unmistakable downward pull travel
    rect(ctx, 443, 368, 6, 86, '#1c120a');
    rect(ctx, 445, 370, 2, 82, '#78501e');
    rect(ctx, 439, 416, 14, 3, '#b88d42'); // rest position notch
    drawPixelLine(ctx, clapperX, bellY + 22, 492, 356, bellPull > 0.1 ? '#fde047' : '#c29b62', 3);
    drawPixelLine(ctx, 492, 356, 446, 366, bellPull > 0.1 ? '#fde047' : '#c29b62', 3);
    drawPixelLine(ctx, 446, 366, 446, 412 + cordPullOffset, '#23150b', 5);
    drawPixelLine(ctx, 446, 366, 446, 412 + cordPullOffset, bellPull > 0.1 ? '#fef08a' : '#d4a36a', 3);
    // Brass pulley eyelet on left gantry beam
    fillPixelEllipse(ctx, 492, 356, 6, 6, '#1a0f08');
    fillPixelEllipse(ctx, 492, 356, 4, 4, '#fbbf24');
    // Glowing brass pull-ring handle visibly dropping downward on pull!
    drawPixelEllipseRing(
      ctx,
      446,
      420 + cordPullOffset,
      11,
      11,
      3,
      bellPull > 0.1 ? '#fef08a' : '#fbbf24'
    );
    if (bellPull > 0.05) {
      drawLayeredGlow(ctx, 446, 420 + cordPullOffset, 34, 34, 253, 224, 71, 0.42 * bellPull, 3);
      drawPixelSparkleHiRes(ctx, 446, 420 + cordPullOffset, 7, '#67e8f9');
    }

    // 5. Far-Right Twin Sliding Riveted Watertight Underwater Pearl Vault Hatch Doors!
    //    Inner opening x = 1058..1170 (center 1114, width 112 -> each door leaf = 56 hi-res px).
    //    vaultHatchSlide (0..1) physically parts both heavy iron doors ±56 hi-res px (±28 logical px)!
    const hatchCx = 1114;
    const doorInnerL = 1058;
    const doorInnerR = 1170;
    const doorTopY = 296;
    const doorH = 216;
    const doorHalfW = 56;
    const slideHiRes = Math.round(hatchSlide * 56);

    // Heavy overhead & floor steel slide guide tracks spanning full parted width (x = 996..1232)
    drawBevelPanel(ctx, 994, 280, 240, 16, '#334155', '#090e18', 2);
    drawBevelPanel(ctx, 994, 508, 240, 10, '#334155', '#090e18', 2);
    // Outer riveted bulkhead doorway surround
    drawBevelPanel(ctx, doorInnerL - 14, doorTopY - 6, 140, doorH + 12, '#334155', '#0a101d', 3);
    rect(ctx, doorInnerL, doorTopY, 112, doorH, '#061322');

    // Revealed Dazzling Underwater Pearl Chamber Backdrop inside the parted hatch opening!
    if (hatchSlide > 0.01) {
      ctx.save();
      try {
        ctx.beginPath();
        ctx.rect(doorInnerL, doorTopY, 112, doorH);
        ctx.clip();
        drawBayerGradient(ctx, doorInnerL, doorTopY, 112, doorH, [
          '#083344',
          '#0e7490',
          '#06b6d4',
          '#67e8f9',
        ]);
        // Glowing miniature underwater pearl altar arch visible through parted doorway
        const vaultPulse = 0.8 + 0.2 * Math.sin(t * 4.4);
        drawLayeredGlow(
          ctx,
          hatchCx,
          doorTopY + 114,
          62 * vaultPulse,
          82 * vaultPulse,
          103,
          232,
          249,
          0.56 * hatchSlide,
          4
        );
        fillPixelEllipse(ctx, hatchCx, doorTopY + 118, 24, 24, '#e0f2fe');
        fillPixelEllipse(ctx, hatchCx - 4, doorTopY + 114, 10, 10, '#ffffff');
        // Miniature distant reef silhouettes along bottom of vault doorway
        fillPixelEllipse(ctx, doorInnerL + 22, doorTopY + doorH - 4, 24, 18, '#0c4a6e');
        fillPixelEllipse(ctx, doorInnerR - 20, doorTopY + doorH - 4, 26, 20, '#0c4a6e');
        // Rising iridescent underwater bubbles inside the glowing portal
        for (let vb = 0; vb < 10; vb++) {
          const bx = doorInnerL + 14 + ((vb * 23) % 84) + Math.round(Math.sin(t * 2.5 + vb) * 4);
          const by = doorTopY + doorH - Math.round((t * (38 + (vb % 3) * 14) + vb * 31) % doorH);
          drawPixelEllipseRing(ctx, bx, by, vb % 3 === 0 ? 4 : 3, vb % 3 === 0 ? 4 : 3, 1, '#e0f2fe');
        }
      } finally {
        ctx.restore();
      }
    }

    // Twin Heavy Riveted Watertight Iron Door Leaves sliding APART left & right (±56 hi-res px)
    const leftDoorX = doorInnerL - slideHiRes;
    const rightDoorX = hatchCx + slideHiRes;

    const drawWatertightLeaf = (lx: number, isLeft: boolean) => {
      drawBevelPanel(ctx, lx, doorTopY, doorHalfW, doorH, '#334155', '#080d16', 3);
      drawBevelPanel(ctx, lx + 6, doorTopY + 10, doorHalfW - 12, 88, '#1e293b', '#0a101d', 2);
      drawBevelPanel(ctx, lx + 6, doorTopY + 112, doorHalfW - 12, 92, '#1e293b', '#0a101d', 2);
      // Horizontal steel reinforcement straps & brass rivets
      drawBevelPanel(ctx, lx + 2, doorTopY + 98, doorHalfW - 4, 12, '#475569', '#0f172a', 2);
      for (let ry = doorTopY + 18; ry < doorTopY + doorH - 12; ry += 32) {
        rect(ctx, lx + 4, ry, 4, 4, '#94a3b8');
        rect(ctx, lx + doorHalfW - 8, ry, 4, 4, '#94a3b8');
      }
      // Split brass locking wheel & glowing cyan seal half along inner meeting edge
      const seamEdgeX = isLeft ? lx + doorHalfW - 4 : lx;
      rect(
        ctx,
        seamEdgeX,
        doorTopY + 4,
        4,
        doorH - 8,
        state.vaultUnlocked ? '#22d3ee' : '#64748b'
      );
      // Half brass dogging wheel on each door leaf
      const wheelDrawX = isLeft ? lx + doorHalfW - 10 : lx + 2;
      drawBevelPanel(
        ctx,
        wheelDrawX,
        doorTopY + 86,
        8,
        36,
        state.vaultUnlocked ? '#fbbf24' : '#94a3b8',
        '#1a0f08',
        2
      );
    };
    drawWatertightLeaf(leftDoorX, true);
    drawWatertightLeaf(rightDoorX, false);

    // Closed central lock badge when doors are shut
    if (hatchSlide < 0.08 && !state.vaultUnlocked) {
      drawPixelEllipseRing(ctx, hatchCx, doorTopY + 62, 22, 22, 4, '#64748b');
      drawBevelPanel(ctx, hatchCx - 29, doorTopY + 92, 58, 32, '#0f172a', '#38bdf8', 2);
      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('5/5', hatchCx, doorTopY + 108);
    }

    // Dazzling Turquoise Underwater Pearl Light Shafts & Floating Bubbles Spilling Into Dark Hold!
    if (hatchSlide > 0.04) {
      const beamPulse = 0.84 + 0.16 * Math.sin(t * 3.8);
      const beamAlpha = hatchSlide * beamPulse;
      // Angled crisp turquoise pearl shafts spilling leftward & upward into the timber hold
      fillPixelPolygon(
        ctx,
        [
          [doorInnerL + 8, doorTopY + 14],
          [doorInnerR - 8, doorTopY + 14],
          [doorInnerL - 220 * hatchSlide, 540],
          [doorInnerL - 320 * hatchSlide, 410],
        ],
        `rgba(34, 211, 238, ${(0.20 * beamAlpha).toFixed(3)})`
      );
      fillPixelPolygon(
        ctx,
        [
          [doorInnerL + 22, doorTopY + 42],
          [doorInnerR - 22, doorTopY + 42],
          [doorInnerL - 165 * hatchSlide, 558],
          [doorInnerL - 255 * hatchSlide, 456],
        ],
        `rgba(165, 243, 252, ${(0.18 * beamAlpha).toFixed(3)})`
      );
      drawLightCone(
        ctx,
        hatchCx,
        doorTopY + 8,
        90 * hatchSlide,
        270 * hatchSlide,
        250,
        34,
        211,
        238,
        0.22 * beamAlpha,
        -96 * hatchSlide
      );
      // Floating iridescent underwater bubbles escaping out into the dark cargo hold!
      const bubbleCount = Math.max(4, Math.round(18 * hatchSlide));
      for (let b = 0; b < bubbleCount; b++) {
        const progress = (t * (0.35 + (b % 4) * 0.12) + b * 0.19) % 1;
        const bx = Math.round(
          hatchCx - progress * (260 * hatchSlide) + Math.sin(t * 3.2 + b * 1.4) * 14
        );
        const by = Math.round(
          doorTopY + 180 - progress * 240 + Math.cos(t * 2.4 + b) * 8
        );
        const br = b % 4 === 0 ? 6 : 4;
        drawPixelEllipseRing(
          ctx,
          bx,
          by,
          br,
          br,
          1,
          `rgba(165, 243, 252, ${((1 - progress * 0.7) * hatchSlide * 0.88).toFixed(2)})`
        );
        px(ctx, bx - 1, by - 1, '#ffffff');
      }
    }

    // 6. Swinging Chain Lanterns
    const chainSway = Math.sin(t * 1.9) * 8;
    drawBrassShipLanternHiRes(ctx, 376, 152, t, 'warm', 68, chainSway);
    drawBrassShipLanternHiRes(ctx, 868, 152, t + 1.4, 'cyan', 68, -chainSway * 0.85);

    // 7. Heavy Oak Hold Floor with Subtle Bilge Puddles Reflecting Lantern Glow (y = 516..636)
    drawOakDeckPlanksHiRes(ctx, 0, 516, HIRES_W, 120, '#3a2416', 104, 24, 41);
    // Subtle deck puddles reflecting amber & cyan light
    const drawDeckPuddle = (px0: number, py0: number, rx: number, ry: number, refl: string) => {
      fillPixelEllipse(ctx, px0, py0, rx, ry, 'rgba(12, 28, 46, 0.56)');
      fillPixelEllipse(ctx, px0 - 6, py0 - 2, Math.round(rx * 0.55), Math.max(2, Math.round(ry * 0.45)), refl);
      rect(ctx, px0 - Math.round(rx * 0.4), py0 + 1, Math.round(rx * 0.5), 2, 'rgba(255, 255, 255, 0.22)');
    };
    drawDeckPuddle(376, 568, 52, 11, 'rgba(253, 224, 128, 0.32)');
    drawDeckPuddle(858, 582, 58, 12, 'rgba(103, 232, 249, 0.34)');
    drawDeckPuddle(632, 554, 34, 8, 'rgba(196, 181, 253, 0.24)');

    // 7b. TABOO TRAP ② (`ship_abyssal_chains` — 底舱锈蚀漏水暗阀, logical x≈118, y≈236 -> HiRes cx=236, cy=472)
    // Red-rusted deck bilge wheel valve oozing black seawater on the left floor of cargo_hold!
    const valveCx = 236;
    const valveCy = 468;
    const valveDanger = !state.astrolabeAligned && clamp01(state.dawnProgress) < 0.7;
    const vPulse = 0.65 + 0.35 * Math.sin(t * 4.2);

    // Oozing black seawater puddle spreading out over the oak hold planks!
    fillPixelEllipse(ctx, valveCx, 514, 58, 16, 'rgba(2, 6, 16, 0.88)');
    fillPixelEllipse(ctx, valveCx + 4, 515, 44, 11, 'rgba(8, 38, 56, 0.72)');
    fillPixelEllipse(ctx, valveCx - 8, 512, 24, 6, 'rgba(14, 116, 144, 0.42)');
    if (valveDanger) {
      drawLayeredGlow(ctx, valveCx, valveCy + 10, 48 * vPulse, 40 * vPulse, 185, 28, 28, 0.2, 3);
      drawLayeredGlow(ctx, valveCx, 506, 44 * vPulse, 18 * vPulse, 6, 182, 212, 0.18, 3);
    }
    // Heavy bolted iron floor flange & dark leaking bilge pipe collar
    drawBevelPanel(ctx, valveCx - 28, 492, 56, 20, '#1e293b', '#070b14', 2);
    drawBevelPanel(ctx, valveCx - 16, 476, 32, 20, '#334155', '#090d16', 2);
    rect(ctx, valveCx - 22, 498, 4, 4, '#991b1b');
    rect(ctx, valveCx + 18, 498, 4, 4, '#991b1b');
    // Black seawater streams oozing down from collar seam
    for (let d = -1; d <= 1; d++) {
      const dripY = 492 + ((Math.round(t * 24) + (d + 2) * 7) % 18);
      rect(ctx, valveCx + d * 12 - 1, 488, 3, dripY - 488, '#020617');
      rect(ctx, valveCx + d * 12, dripY, 2, 3, '#0e7490');
    }
    // Vertical rusted valve shaft
    drawBevelPanel(ctx, valveCx - 5, valveCy - 2, 10, 22, '#7f1d1d', '#240707', 2);
    // Red-rusted iron bilge wheel (4 spokes + riveted rusted outer ring)
    const wheelWobble = valveDanger ? Math.sin(t * 8.5) * 0.06 : 0;
    for (let sp = 0; sp < 4; sp++) {
      const ang = (sp * Math.PI) / 2 + 0.35 + wheelWobble;
      const x1 = Math.round(valveCx - Math.cos(ang) * 24);
      const y1 = Math.round(valveCy - Math.sin(ang) * 20);
      const x2 = Math.round(valveCx + Math.cos(ang) * 24);
      const y2 = Math.round(valveCy + Math.sin(ang) * 20);
      drawPixelLine(ctx, x1, y1, x2, y2, '#240707', 7);
      drawPixelLine(ctx, x1, y1, x2, y2, '#b91c1c', 3);
    }
    drawPixelEllipseRing(ctx, valveCx, valveCy, 26, 22, 7, '#240707');
    drawPixelEllipseRing(ctx, valveCx, valveCy, 25, 21, 4, '#991b1b');
    drawPixelEllipseRing(ctx, valveCx, valveCy, 24, 20, 2, '#dc2626');
    // Center rusted nut hub
    fillPixelEllipse(ctx, valveCx, valveCy, 7, 6, '#450a0a');
    fillPixelEllipse(ctx, valveCx, valveCy, 4, 4, '#ef4444');
    // Bubbling abyssal seepage froth around flange
    if (valveDanger) {
      for (let b = 0; b < 4; b++) {
        const bx = valveCx - 24 + b * 16 + Math.round(Math.sin(t * 4 + b) * 3);
        const by = 512 - Math.round((t * 16 + b * 9) % 16);
        drawPixelEllipseRing(ctx, bx, by, 3, 3, 1, 'rgba(34, 211, 238, 0.72)');
      }
    } else {
      drawPixelSparkleHiRes(ctx, valveCx, valveCy, 7, '#fde047');
    }

    // 8. Floating Bioluminescent Spore Motes Drifting Gently Through Hold
    for (let sp = 0; sp < 20; sp++) {
      const sx = 90 + ((sp * 67 + Math.round(t * (12 + (sp % 3) * 5))) % 1100);
      const sy = 140 + ((sp * 43 + Math.round(Math.sin(t * 1.6 + sp) * 26)) % 350);
      const tw = 0.4 + 0.6 * Math.sin(t * 3.8 + sp * 1.7);
      ctx.fillStyle = sp % 3 === 0
        ? `rgba(196, 181, 253, ${(tw * 0.8).toFixed(2)})`
        : `rgba(103, 232, 249, ${(tw * 0.8).toFixed(2)})`;
      ctx.fillRect(sx, sy, sp % 4 === 0 ? 4 : 3, sp % 4 === 0 ? 4 : 3);
    }

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Room 5: compass_vault (甲板五 · 船底珍珠罗盘祭台 — UNDERWATER SHOWPIECE!)
// ============================================================================

function drawCompassVault(ctx: CanvasRenderingContext2D, state: GhostShipRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  beginHiRes(ctx);
  try {

    // 1. Vaulted Brass-and-Oak Submarine Hull Surround (y = 0..516)
    drawBayerGradient(ctx, 0, 0, HIRES_W, 516, ['#071324', '#0c1f3a', '#0a1930']);
    // Heavy riveted brass-and-oak hull arch header
    drawBevelPanel(ctx, 0, 0, HIRES_W, 84, '#1b263b', '#080e1a', 3);
    for (let rx = 52; rx < HIRES_W; rx += 176) {
      drawBevelPanel(ctx, rx, 0, 26, 84, '#b88d42', '#1a0f08', 3);
      rect(ctx, rx + 10, 14, 6, 6, '#fef08a');
      rect(ctx, rx + 10, 56, 6, 6, '#fef08a');
    }

    // 2. Magical Arched Crystal-Glass Panoramic Observation Hull Beneath the Waterline!
    // Outer thick oak & riveted brass bezel
    drawBevelPanel(ctx, 64, 68, 1152, 404, '#54321e', '#080e1a', 4);
    drawBevelPanel(ctx, 74, 78, 1132, 384, '#b88d42', '#1a0f08', 4);

    // Clip panoramic crystal observation glass (x = 86..1194, y = 90..452)
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(86, 90, 1108, 362);
      ctx.clip();

      // Bayer 4×4 Dithered Abyssal Turquoise Sea -> Radiant Golden-Aqua Dawn Ocean!
      const waterNight: readonly (readonly [number, number, number])[] = [
        [14, 96, 148],
        [10, 74, 124],
        [8, 52, 98],
        [6, 36, 74],
        [5, 22, 52],
      ];
      const waterDawn: readonly (readonly [number, number, number])[] = [
        [88, 198, 206],
        [52, 168, 188],
        [32, 134, 166],
        [22, 96, 138],
        [16, 64, 108],
      ];
      const qDawn = Math.round(dawn * 16) / 16;
      const waterStops = waterNight.map((c, i) => lerpHexRgb(c, waterDawn[i]!, qDawn));
      drawBayerGradient(ctx, 86, 90, 1108, 362, waterStops);

      // Shimmering Underwater Caustic Light Shafts (Strictly Crisp Pixel Cones, Zero Blur!)
      for (let r = 0; r < 7; r++) {
        const sway = Math.sin(t * 1.15 + r * 1.25) * 32;
        const rx = 160 + r * 168 + sway;
        if (dawn > 0.28) {
          drawLightCone(ctx, rx, 90, 48, 162, 362, 253, 224, 128, 0.15 + dawn * 0.11, 28);
        } else {
          drawLightCone(ctx, rx, 90, 44, 144, 362, 103, 232, 249, 0.14, 24);
        }
      }

      // Distant layered abyssal reef silhouettes for lush depth
      for (let hill = 0; hill < 6; hill++) {
        const hx = 148 + hill * 204;
        const hr = 110 + (hill % 3) * 34;
        fillPixelEllipse(ctx, hx, 466, hr, 68 + (hill % 2) * 22, 'rgba(6, 38, 66, 0.72)');
      }

      // Drifting Translucent Bioluminescent Jellyfish! (4 graceful jellies)
      const jellies: readonly [number, number, number, string, string][] = [
        [234, 174, 0.0, '#f472b6', '#fbcfe8'],
        [474, 146, 1.7, '#38bdf8', '#e0f2fe'],
        [864, 164, 3.1, '#c084fc', '#f3e8ff'],
        [1066, 198, 4.4, '#22d3ee', '#cffafe'],
      ];
      for (let j = 0; j < jellies.length; j++) {
        const [baseX, baseY, ph, col, hi] = jellies[j]!;
        const jx = Math.round(baseX + Math.sin(t * 0.75 + ph) * 26);
        const jy = Math.round(baseY + Math.cos(t * 1.35 + ph) * 18);
        const bellPulse = Math.round(Math.sin(t * 2.8 + ph) * 3);
        drawLayeredGlow(ctx, jx, jy, 34, 28, j % 2 === 0 ? 244 : 56, j % 2 === 0 ? 114 : 189, j % 2 === 0 ? 182 : 248, 0.24, 3);
        // Translucent sculpted jellyfish dome
        fillPixelEllipse(ctx, jx, jy, 20 + bellPulse, 13 - Math.round(bellPulse * 0.4), col);
        rect(ctx, jx - 20 - bellPulse, jy + 2, (20 + bellPulse) * 2, 12, 'rgba(8, 47, 73, 0.0)');
        fillPixelEllipse(ctx, jx - 4, jy - 4, 10, 5, hi);
        rect(ctx, jx - 16 - bellPulse, jy + 3, (16 + bellPulse) * 2, 4, hi);
        // Undulating trailing tentacles
        for (let tent = -2; tent <= 2; tent++) {
          const tx0 = jx + tent * 6;
          const tLen = 28 + (Math.abs(tent) === 1 ? 10 : 0);
          const tWave = Math.sin(t * 3.6 + ph + tent * 0.9) * 7;
          drawPixelQuadCurve(ctx, tx0, jy + 7, tx0 + tWave, jy + 7 + tLen * 0.5, tx0 - tWave * 0.6, jy + 7 + tLen, hi, 2, 8);
        }
      }

      // Schools of Luminous Tropical Reef Fish!
      for (let f = 0; f < 16; f++) {
        const dir = f % 3 === 0 ? 1 : -1;
        const spd = 34 + (f % 4) * 14;
        const span = 1160;
        const raw = (t * spd + f * 94) % span;
        const fx = Math.round(dir > 0 ? 64 + raw : 1216 - raw);
        const fy = Math.round(142 + ((f * 37) % 210) + Math.sin(t * 2.8 + f * 1.1) * 7);
        const bodyCol = ['#fde047', '#fb7185', '#38bdf8', '#fb923c'][f % 4]!;
        const stripeCol = f % 2 === 0 ? '#ffffff' : '#fef08a';
        // Crisp sculpted pixel fish silhouette + flicking tail
        fillPixelEllipse(ctx, fx, fy, 9, 5, bodyCol);
        rect(ctx, fx - 2, fy - 4, 3, 8, stripeCol);
        const tailX = dir > 0 ? fx - 10 : fx + 10;
        const tailFlick = Math.round(Math.sin(t * 10 + f) * 2);
        fillPixelPolygon(
          ctx,
          [
            [fx - dir * 6, fy],
            [tailX - dir * 5, fy - 5 + tailFlick],
            [tailX - dir * 5, fy + 5 + tailFlick],
          ],
          shadeHex(bodyCol, -0.18)
        );
        px(ctx, fx + dir * 5, fy - 1, '#0f172a');
      }

      // Sculpted Glowing Pink / Gold / Aqua Coral Gardens Along Panoramic Reef Floor!
      const coralPalette = [
        { base: '#ec4899', hi: '#fbcfe8', tip: '#fef08a' },
        { base: '#f59e0b', hi: '#fde68a', tip: '#ffffff' },
        { base: '#fb7185', hi: '#fecdd3', tip: '#fef9c3' },
        { base: '#22d3ee', hi: '#a5f3fc', tip: '#ffffff' },
        { base: '#a855f7', hi: '#e9d5ff', tip: '#fef08a' },
        { base: '#34d399', hi: '#a7f3d0', tip: '#fef9c3' },
      ];

      // Sandy glowing coral seabed lip
      rect(ctx, 86, 434, 1108, 18, '#0c3b5c');
      rect(ctx, 86, 434, 1108, 4, '#22d3ee');

      for (let c = 0; c < 22; c++) {
        const cx = 114 + c * 50;
        const ch = 46 + Math.floor(hash2d(c * 13, 7) * 58);
        const pal = coralPalette[c % coralPalette.length]!;
        const sway = Math.round(Math.sin(t * 1.9 + c * 0.8) * 3);
        const kind = c % 3;

        if (kind === 0) {
          // Branching Staghorn Coral Tree
          drawPixelLine(ctx, cx, 444, cx + sway, 444 - ch, pal.base, 8);
          drawPixelLine(ctx, cx, 444 - Math.round(ch * 0.45), cx - 18 + sway, 444 - Math.round(ch * 0.85), pal.base, 6);
          drawPixelLine(ctx, cx, 444 - Math.round(ch * 0.35), cx + 18 + sway, 444 - Math.round(ch * 0.78), pal.base, 6);
          // Glowing coral branch tips
          fillPixelEllipse(ctx, cx + sway, 444 - ch, 6, 5, pal.hi);
          fillPixelEllipse(ctx, cx - 18 + sway, 444 - Math.round(ch * 0.85), 5, 4, pal.tip);
          fillPixelEllipse(ctx, cx + 18 + sway, 444 - Math.round(ch * 0.78), 5, 4, pal.tip);
        } else if (kind === 1) {
          // Sculpted Glowing Sea-Fan Coral
          fillPixelEllipse(ctx, cx + sway, 444 - Math.round(ch * 0.6), 22, Math.round(ch * 0.55), pal.base);
          fillPixelEllipse(ctx, cx + sway, 444 - Math.round(ch * 0.66), 15, Math.round(ch * 0.38), pal.hi);
          // Organic lacy cutouts
          rect(ctx, cx - 8 + sway, 444 - Math.round(ch * 0.7), 4, 10, '#083344');
          rect(ctx, cx + 4 + sway, 444 - Math.round(ch * 0.55), 4, 10, '#083344');
          rect(ctx, cx - 3 + sway, 444 - ch + 2, 6, 4, pal.tip);
        } else {
          // Glowing Organ-Pipe Tube Corals & Sea Anemone Crown
          for (let pipe = -1; pipe <= 1; pipe++) {
            const ph = Math.round(ch * (pipe === 0 ? 1 : 0.72));
            drawBevelPanel(ctx, cx + pipe * 12 - 5 + sway, 446 - ph, 10, ph, pal.base, '#082f49', 2);
            rect(ctx, cx + pipe * 12 - 3 + sway, 444 - ph, 6, 4, pal.tip);
          }
        }
      }

      // Rising Iridescent Pearl Bubbles Across Observation Hull!
      for (let b = 0; b < 36; b++) {
        const bx = 114 + ((b * 69) % 1052) + Math.round(Math.sin(t * 2.1 + b) * 7);
        const by = 446 - Math.round((t * (30 + (b % 4) * 12) + b * 41) % 356);
        const br = b % 5 === 0 ? 5 : 3;
        drawPixelEllipseRing(ctx, bx, by, br, br, 1, 'rgba(224, 242, 254, 0.76)');
        px(ctx, bx - 1, by - 1, '#ffffff');
      }

      // Thick Curved Riveted Brass-and-Oak Observation Arch Ribs Inside Glass Frame!
      for (const ribX of [416, 856]) {
        drawBevelPanel(ctx, ribX, 86, 20, 368, '#78501e', '#1a0f08', 3);
        rect(ctx, ribX + 4, 90, 4, 360, '#fbbf24');
        for (let ry = 112; ry < 440; ry += 44) {
          rect(ctx, ribX + 7, ry, 6, 6, '#fde047');
        }
      }
      // Curved arched corner spandrels across top of all 3 observation bays!
      const bayStarts = [86, 436, 876];
      const bayWidths = [330, 420, 318];
      for (let b = 0; b < 3; b++) {
        const bx = bayStarts[b]!;
        const bw = bayWidths[b]!;
        // Left & right stepped arch spandrels
        fillPixelPolygon(
          ctx,
          [
            [bx, 90],
            [bx + 68, 90],
            [bx + 32, 104],
            [bx + 12, 128],
            [bx, 162],
          ],
          '#4a2e1b'
        );
        fillPixelPolygon(
          ctx,
          [
            [bx + bw, 90],
            [bx + bw - 68, 90],
            [bx + bw - 32, 104],
            [bx + bw - 12, 128],
            [bx + bw, 162],
          ],
          '#4a2e1b'
        );
        drawPixelQuadCurve(ctx, bx, 162, bx + 14, 102, bx + 68, 90, '#fbbf24', 4, 10);
        drawPixelQuadCurve(ctx, bx + bw, 162, bx + bw - 14, 102, bx + bw - 68, 90, '#fbbf24', 4, 10);
      }
      // Subtle diagonal crystal-glass reflection glints
      for (const gx of [190, 560, 1020]) {
        drawPixelLine(ctx, gx, 118, gx - 42, 224, 'rgba(224, 242, 254, 0.14)', 6);
        drawPixelLine(ctx, gx + 18, 124, gx - 16, 206, 'rgba(255, 255, 255, 0.12)', 3);
      }
    } finally {
      ctx.restore();
    }

    // Rivet studs along the outer brass observation frame
    for (let rx = 96; rx < 1190; rx += 56) {
      rect(ctx, rx, 81, 4, 4, '#fef08a');
      rect(ctx, rx, 455, 4, 4, '#fef08a');
    }

    // 3. Inlaid Mosaic Dais & Giant Iridescent Pearl Clam Altar! (Clue #6: pearl_compass_core, HiRes x = 636)
    const altarX = 636;
    // Lower inlaid pearl-and-lapis mosaic step plinth
    drawBevelPanel(ctx, altarX - 134, 466, 268, 50, '#cbd5e1', '#1e293b', 3);
    drawBevelPanel(ctx, altarX - 118, 444, 236, 26, '#e2e8f0', '#1e293b', 3);
    // Lapis-and-gold mosaic tile frieze across altar front
    for (let mx = altarX - 116; mx < altarX + 108; mx += 24) {
      drawBevelPanel(ctx, mx, 476, 18, 28, '#0369a1', '#b88d42', 2);
      rect(ctx, mx + 6, 484, 6, 12, '#67e8f9');
    }
    // Brass pedestal collar
    drawBevelPanel(ctx, altarX - 80, 424, 160, 24, '#b88d42', '#261808', 3);
    rect(ctx, altarX - 74, 428, 148, 3, '#fef08a');

    // Giant Sculpted Iridescent Fluted Pearl Clam Shell cradling the Pearl Core!
    // Upper scalloped iridescent shell valve (opened behind the pearl!)
    fillPixelEllipse(ctx, altarX, 392, 64, 38, '#4c1d95');
    fillPixelEllipse(ctx, altarX, 392, 60, 34, '#e0e7ff');
    fillPixelEllipse(ctx, altarX, 394, 52, 26, '#fbcfe8');
    fillPixelEllipse(ctx, altarX, 398, 40, 18, '#cffafe');
    // Radiating shell flutes
    for (let fl = -3; fl <= 3; fl++) {
      drawPixelLine(ctx, altarX, 418, altarX + fl * 17, 364 + Math.abs(fl) * 5, '#c4b5fd', 2);
    }
    // Lower sculpted clam lip resting on brass altar
    fillPixelEllipse(ctx, altarX, 420, 66, 14, '#312e81');
    fillPixelEllipse(ctx, altarX, 418, 62, 11, '#f8fafc');
    rect(ctx, altarX - 50, 416, 100, 4, '#bae6fd');

    // Floating Luminous Pearl Star-Core & Rotating Ornate Brass Compass Rose!
    const lit =
      state.compassLit ||
      state.stageCue === 'compass_reunite' ||
      state.stageCue === 'dawn_departure';
    const pearlY = Math.round(358 + Math.sin(t * 3.0) * 6);
    const glowScale = lit ? 1.55 : 1.05;

    drawLayeredGlow(
      ctx,
      altarX,
      pearlY,
      72 * glowScale,
      58 * glowScale,
      lit ? 253 : 103,
      lit ? 224 : 232,
      lit ? 128 : 249,
      lit ? 0.44 : 0.32,
      4
    );

    // Rotating 8-Point Brass & Starlight Compass Rose Halo
    const ang = t * (lit ? 2.4 : 0.45);
    drawPixelEllipseRing(ctx, altarX, pearlY, 38, 38, 4, lit ? '#fde047' : '#67e8f9');
    drawPixelEllipseRing(ctx, altarX, pearlY, 30, 30, 2, lit ? '#fef9c3' : '#bae6fd');
    for (let p = 0; p < 8; p++) {
      const a = ang + (p * Math.PI) / 4;
      const len = p % 2 === 0 ? 52 : 34;
      drawPixelLine(
        ctx,
        altarX,
        pearlY,
        Math.round(altarX + Math.cos(a) * len),
        Math.round(pearlY + Math.sin(a) * len),
        lit ? '#fde047' : '#67e8f9',
        p % 2 === 0 ? 4 : 2
      );
    }

    // Radiant Giant Iridescent Sea Pearl Core!
    fillPixelEllipse(ctx, altarX, pearlY, 22, 22, '#0284c7');
    fillPixelEllipse(ctx, altarX, pearlY, 19, 19, '#e0f2fe');
    fillPixelEllipse(ctx, altarX - 3, pearlY - 3, 13, 13, '#f8fafc');
    fillPixelEllipse(ctx, altarX - 6, pearlY - 6, 6, 6, '#ffffff');
    if (lit) {
      drawPixelSparkleHiRes(ctx, altarX, pearlY, 26, '#fef9c3');
      // Upward Starlight Resonance Beam when Pearl Core is Reunited!
      const pulse = 0.86 + 0.14 * Math.sin(t * 4.5);
      drawLightCone(ctx, altarX, 86, 92, 340, 340, 254, 240, 138, 0.22 * pulse, 0);
    }

    // 4. Polished Hull Deck Floor with Glowing Inlaid Mosaic Compass Runner (y = 516..636)
    drawOakDeckPlanksHiRes(ctx, 0, 516, HIRES_W, 120, '#1f314c', 84, 24, 53);
    drawBevelPanel(ctx, 264, 530, 752, 74, '#0c2748', '#061426', 3);
    rect(ctx, 276, 538, 728, 58, '#0369a1');
    rect(ctx, 284, 544, 712, 4, '#fbbf24');
    rect(ctx, 284, 586, 712, 4, '#fbbf24');
    // Inlaid luminous turquoise & gold compass diamonds along floor runner
    for (let mx = 336; mx < 960; mx += 96) {
      fillPixelPolygon(
        ctx,
        [
          [mx, 552],
          [mx + 22, 567],
          [mx, 582],
          [mx - 22, 567],
        ],
        '#38bdf8'
      );
      fillPixelPolygon(
        ctx,
        [
          [mx, 558],
          [mx + 12, 567],
          [mx, 576],
          [mx - 12, 567],
        ],
        '#fef08a'
      );
    }

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Unified Town-Grade 72×96 NPC Renderer, Crisp Emote Bubbles & Compact Nameplates
// ============================================================================

function computeActorLift(actor: GhostShipRenderActor, time: number): number {
  const seed = actor.id.length * 1.9 + actor.name.charCodeAt(0) * 0.04;
  const vx = actor.vx ?? 0;
  const isWalking = actor.walking || Math.abs(vx) > 12;
  const walkBob = isWalking ? Math.abs(Math.sin(time * 12 + seed)) * 2.6 : 0;
  const spiritFloat =
    actor.species === 'silver_seal_spirit'
      ? Math.sin(time * 2.4 + seed) * 2.2 + 2.0
      : 0;
  return Math.round(actor.hopOffset + walkBob + spiritFloat);
}

function drawGhostShipNpc(
  ctx: CanvasRenderingContext2D,
  actor: GhostShipRenderActor,
  state: GhostShipRenderState
): void {
  const spriteId = SPECIES_TO_CAST_SPRITE[actor.species];
  const seed = actor.id.length * 1.9 + actor.name.charCodeAt(0) * 0.04;
  const lift = computeActorLift(actor, state.time);
  const hotspotId = `hs_talk_${actor.id}`;
  const highlight =
    state.hoveredHotspotId === hotspotId ||
    (Boolean(state.showHints) && state.nearbyHotspotId === hotspotId);

  // Ethereal cyan moonlit aura behind Silver Seal Spirit 「汐月」
  if (actor.species === 'silver_seal_spirit') {
    const pulse = 0.85 + 0.15 * Math.sin(state.time * 3.2);
    drawLayeredGlow(
      ctx,
      actor.x,
      actor.y - 32 - lift,
      26 * pulse,
      32 * pulse,
      103,
      232,
      249,
      0.22 * pulse,
      3
    );
  }

  const sy = actor.squashY ?? 1;
  const sx = sy !== 1 ? 1 / Math.sqrt(Math.max(0.8, Math.min(1.25, sy))) : 1;

  if (sx !== 1 || sy !== 1) {
    ctx.save();
    try {
      ctx.translate(Math.round(actor.x), Math.round(actor.y - lift));
      ctx.scale(sx, sy);
      drawMysteryCastSprite(ctx, spriteId, 0, 0, {
        timeMs: Math.max(0, state.time * 1000),
        facing: actor.facing,
        speaking: Boolean(actor.isSpeaking),
        highlight,
        scale: 1.5,
        bobPhase: seed,
      });
    } finally {
      ctx.restore();
    }
  } else {
    drawMysteryCastSprite(ctx, spriteId, actor.x, actor.y - lift, {
      timeMs: Math.max(0, state.time * 1000),
      facing: actor.facing,
      speaking: Boolean(actor.isSpeaking),
      highlight,
      scale: 1.5,
      bobPhase: seed,
    });
  }
}

function drawPixelEmoteBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  emote: StoryEmoteId,
  time: number
): void {
  if (!emote || emote === 'none') return;
  const bob = Math.round(Math.sin(time * 5.2) * 1.6);
  const bx = Math.round(cx);
  const by = Math.max(16, Math.round(cy + bob));

  // Crisp stepped pixel speech-bubble cloud
  drawSteppedPill(ctx, bx - 10, by - 9, 20, 17, '#ffffff', '#1e293b', '#f8fafc');
  rect(ctx, bx - 2, by + 8, 4, 2, '#1e293b');
  rect(ctx, bx - 1, by + 8, 2, 1, '#ffffff');

  switch (emote) {
    case 'sparkle': {
      const pulse = Math.sin(time * 8) > 0 ? 1 : 0;
      rect(ctx, bx - 1, by - 5 - pulse, 2, 9 + pulse * 2, '#f59e0b');
      rect(ctx, bx - 4 - pulse, by - 1, 8 + pulse * 2, 2, '#f59e0b');
      rect(ctx, bx - 1, by - 2, 2, 3, '#fef08a');
      px(ctx, bx + 4, by - 5, '#38bdf8');
      px(ctx, bx - 5, by + 3, '#38bdf8');
      break;
    }
    case 'music': {
      const m1 = Math.round(Math.sin(time * 7) * 1.5);
      const m2 = Math.round(Math.cos(time * 7) * 1.5);
      rect(ctx, bx - 4, by - 4 + m1, 2, 7, '#7c3aed');
      rect(ctx, bx - 6, by + 1 + m1, 4, 3, '#7c3aed');
      rect(ctx, bx + 3, by - 5 + m2, 2, 7, '#0284c7');
      rect(ctx, bx + 1, by + m2, 4, 3, '#0284c7');
      rect(ctx, bx - 3, by - 4 + m1, 8, 2, '#7c3aed');
      break;
    }
    case 'sweat': {
      const drop = Math.round((time * 6) % 3);
      rect(ctx, bx - 1, by - 5 + drop, 2, 2, '#38bdf8');
      rect(ctx, bx - 2, by - 3 + drop, 4, 4, '#0284c7');
      px(ctx, bx - 1, by - 2 + drop, '#e0f2fe');
      break;
    }
    case 'heartbreak': {
      rect(ctx, bx - 4, by - 4, 3, 3, '#f43f5e');
      rect(ctx, bx + 1, by - 4, 3, 3, '#f43f5e');
      rect(ctx, bx - 5, by - 2, 4, 3, '#f43f5e');
      rect(ctx, bx + 1, by - 2, 4, 3, '#f43f5e');
      rect(ctx, bx - 3, by + 1, 2, 2, '#f43f5e');
      rect(ctx, bx + 1, by + 1, 2, 2, '#f43f5e');
      px(ctx, bx, by - 1, '#1e293b');
      break;
    }
    case 'idea': {
      rect(ctx, bx - 3, by - 6, 6, 6, '#fde047');
      rect(ctx, bx - 2, by - 5, 4, 4, '#ffffff');
      rect(ctx, bx - 2, by, 4, 2, '#f59e0b');
      rect(ctx, bx - 1, by + 2, 2, 2, '#64748b');
      break;
    }
    case 'anger': {
      rect(ctx, bx - 4, by - 4, 3, 2, '#ef4444');
      rect(ctx, bx + 1, by - 4, 3, 2, '#ef4444');
      rect(ctx, bx - 2, by - 2, 4, 4, '#ef4444');
      rect(ctx, bx - 4, by + 2, 3, 2, '#ef4444');
      rect(ctx, bx + 1, by + 2, 3, 2, '#ef4444');
      break;
    }
    case 'pact': {
      const jit = Math.sin(time * 24) > 0 ? 1 : -1;
      rect(ctx, bx - 1 + jit, by - 6, 3, 3, '#f43f5e');
      rect(ctx, bx - 3 - jit, by - 3, 6, 3, '#e879f9');
      rect(ctx, bx - 1 + jit, by, 4, 3, '#c084fc');
      break;
    }
    case 'shock':
    default: {
      // Crisp exclamation accent
      rect(ctx, bx - 1, by - 6, 2, 7, '#e11d48');
      rect(ctx, bx - 1, by + 3, 2, 2, '#e11d48');
      break;
    }
  }
}

function drawGhostShipActorOverlay(
  ctx: CanvasRenderingContext2D,
  actor: GhostShipRenderActor,
  time: number
): void {
  const lift = computeActorLift(actor, time);

  // 1. Crisp Emote Bubble positioned cleanly above the HD-256 sprite's head/hat
  if (actor.emote && actor.emote !== 'none') {
    const headClear = actor.species === 'orca_captain' ? 96 : 92;
    const ex = actor.isSpeaking ? actor.x + 18 : actor.x;
    drawPixelEmoteBubble(ctx, ex, Math.max(16, actor.y - lift - headClear), actor.emote, time);
  }

  // 2. Compact Stepped-Pill Nameplate positioned neatly under feet (clamped inside canvas)
  const label = actor.name;
  ctx.save();
  try {
    ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
    const tw = Math.ceil(ctx.measureText(label).width);
    const speaking = Boolean(actor.isSpeaking);
    const pillW = Math.max(32, tw + (speaking ? 14 : 10));
    const pillH = 13;
    const pillX = Math.max(6, Math.min(SHIP_W - pillW - 6, Math.round(actor.x - pillW / 2)));
    const pillY = Math.round(actor.y + 6);

    drawSteppedPill(
      ctx,
      pillX,
      pillY,
      pillW,
      pillH,
      speaking ? 'rgba(22, 16, 44, 0.94)' : 'rgba(10, 18, 36, 0.86)',
      speaking ? '#fbbf24' : '#38bdf8',
      speaking ? 'rgba(254, 240, 138, 0.72)' : 'rgba(186, 230, 253, 0.42)'
    );
    if (speaking) {
      const pip = Math.sin(time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
      rect(ctx, pillX + 3, pillY + 6, 2, 2, pip);
      rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, pip);
    }
    ctx.fillStyle = speaking ? '#fef08a' : '#f1f5f9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + Math.floor(pillW / 2), pillY + 7);
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Cabin Hatches, Hotspots, Walk Ripple, Atmosphere & Dawn Rays
// ============================================================================

function drawDeckHatches(
  ctx: CanvasRenderingContext2D,
  state: GhostShipRenderState,
  isHd = false
): void {
  const t = state.time;
  for (const hatch of state.hatches) {
    const isLeft = hatch.side === 'left';
    const gx = isLeft ? 8 : SHIP_W - 44;
    const gy = 152;
    const gw = 36;
    const gh = 116;

    // Crisp HiRes carved hatch frame & riveted porthole (skip opaque procedural slab over HD backdrop)
    if (!isHd) {
      beginHiRes(ctx);
      try {
        const hx = gx * 2;
        const hy = gy * 2;
        const hw = gw * 2;
        const hh = gh * 2;
        drawBevelPanel(ctx, hx - 4, hy - 8, hw + 8, hh + 8, '#5c3a21', '#140b06', 3);
        drawBevelPanel(ctx, hx, hy, hw, hh, hatch.locked ? '#1e293b' : '#2c190e', '#09070a', 3);
        // Brass cabin porthole inside hatch door
        const pcx = hx + Math.floor(hw / 2);
        const pcy = hy + 72;
        fillPixelEllipse(ctx, pcx, pcy, 20, 20, '#1a0f08');
        fillPixelEllipse(ctx, pcx, pcy, 18, 18, '#d97706');
        fillPixelEllipse(
          ctx,
          pcx,
          pcy,
          14,
          14,
          hatch.locked ? '#334155' : hatch.highlight ? '#67e8f9' : '#38bdf8'
        );
        fillPixelEllipse(ctx, pcx - 4, pcy - 4, 4, 4, '#ffffff');
        // Brass latch handle
        drawBevelPanel(ctx, isLeft ? hx + hw - 18 : hx + 8, hy + 132, 10, 22, '#fbbf24', '#1a0f08', 2);
      } finally {
        endHiRes(ctx);
      }
    }

    const pulse = 0.72 + 0.28 * Math.sin(t * 3.8 + (isLeft ? 0 : 1.7));
    drawLayeredGlow(
      ctx,
      gx + gw / 2,
      gy + 36,
      24,
      36,
      hatch.locked ? 148 : hatch.highlight ? 34 : 56,
      hatch.locked ? 163 : hatch.highlight ? 211 : 189,
      hatch.locked ? 184 : hatch.highlight ? 238 : 248,
      (hatch.highlight ? 0.34 : 0.16) * pulse,
      3
    );

    if (hatch.hideLabel) continue;

    const arrow = hatch.locked
      ? `[锁] ${hatch.label}`
      : isLeft
        ? `← ${hatch.label}`
        : `${hatch.label} →`;
    ctx.save();
    try {
      ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(arrow).width);
      const pw = Math.max(58, Math.min(130, tw + 12));
      const ph = 15;
      const px0 = isLeft ? 8 : SHIP_W - pw - 8;
      const py0 = gy - 24;
      drawSteppedPill(
        ctx,
        px0,
        py0,
        pw,
        ph,
        'rgba(10, 18, 36, 0.90)',
        hatch.locked ? '#64748b' : hatch.highlight ? '#22d3ee' : '#38bdf8',
        hatch.highlight ? 'rgba(165, 243, 252, 0.7)' : 'rgba(186, 230, 253, 0.5)'
      );
      ctx.fillStyle = hatch.locked ? '#94a3b8' : hatch.highlight ? '#a5f3fc' : '#e0f2fe';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arrow, px0 + Math.floor(pw / 2), py0 + 8);
    } finally {
      ctx.restore();
    }
  }
}

function drawWalkTargetBeacon(
  ctx: CanvasRenderingContext2D,
  targetX: number,
  time: number,
  floorY = SHIP_FLOOR_Y
): void {
  const pulse = (time * 1.8) % 1;
  const rx = Math.round(7 + pulse * 14);
  const ry = Math.round(3 + pulse * 5);
  const alpha = (1 - pulse) * 0.72;
  drawPixelEllipseRing(
    ctx,
    Math.round(targetX),
    floorY + 1,
    rx,
    ry,
    1,
    `rgba(103, 232, 249, ${alpha.toFixed(2)})`
  );
  rect(ctx, Math.round(targetX) - 2, floorY, 4, 2, '#e0f2fe');
}

function drawHotspotsAndBeacons(ctx: CanvasRenderingContext2D, state: GhostShipRenderState): void {
  if (!state.showHints || !state.hotspots.length) return;
  const t = state.time;

  const placedPills: Array<{ x: number; y: number; w: number; h: number }> = [];
  const resolveNonOverlappingPillY = (
    pillX: number,
    initialY: number,
    pw: number,
    ph: number
  ): number => {
    let py = Math.max(20, Math.min(SHIP_H - ph - 12, initialY));
    const overlapsAny = (testY: number) =>
      placedPills.some(
        (p) =>
          pillX < p.x + p.w + 4 &&
          pillX + pw + 4 > p.x &&
          testY < p.y + p.h + 3 &&
          testY + ph + 3 > p.y
      );

    let tries = 0;
    while (overlapsAny(py) && tries < 6) {
      const lifted = py - (ph + 4);
      if (lifted >= 18) {
        py = lifted;
      } else {
        py = Math.min(SHIP_H - ph - 12, initialY + (tries + 1) * (ph + 4));
      }
      tries += 1;
    }
    placedPills.push({ x: pillX, y: py, w: pw, h: ph });
    return py;
  };

  ctx.save();
  try {
    for (const hs of state.hotspots) {
      const isNearby = state.nearbyHotspotId === hs.id;
      const isHovered = state.hoveredHotspotId === hs.id;
      const active = isNearby || isHovered;
      const cx = Math.round(hs.x + hs.w / 2);
      const pulse = 0.65 + 0.35 * Math.sin(t * 4.4 + hs.x * 0.05);
      const bob = Math.round(Math.sin(t * 4.2 + hs.x * 0.07) * 2.0);
      const isCrew = hs.kind === 'crew';
      const isTaboo = hs.kind === 'taboo';

      const x1 = Math.round(hs.x - (active ? 2 : 1));
      const y1 = Math.round(hs.y - (active ? 2 : 1));
      const x2 = Math.round(hs.x + hs.w + (active ? 2 : 1));
      const y2 = Math.round(hs.y + hs.h + (active ? 2 : 1));
      const arm = Math.min(active ? 9 : 7, Math.max(4, Math.floor(Math.min(hs.w, hs.h) / 3)));

      // Stagger Captain's Cabin pills (`追问 · 赤尾` vs `禁忌 · 血封红漆木箱` & `珊瑚瓶`) and clear crew emotes
      let pillLiftY = 0;
      let pillShiftX = 0;
      if (isCrew) {
        const actorId = hs.id.startsWith('hs_talk_') ? hs.id.slice('hs_talk_'.length) : '';
        const actor = state.actors.find((a) => a.id === actorId);
        const hasEmote = Boolean(actor && actor.emote && actor.emote !== 'none');
        pillLiftY = hasEmote ? 24 : 8;
        if (state.deckId === 'captain_cabin' && hs.id === 'hs_talk_chiwei') {
          // Lift Red Fox Mate's pill cleanly above both the coral bottle and the blood-sealed Envoy chest
          pillLiftY = 38;
          pillShiftX = -10;
        }
      } else if (state.deckId === 'captain_cabin' && hs.id === 'trap_ship_cursed_chest') {
        // Shift blood-sealed chest pill slightly right and keep lower tier for zero overlap with `追问 · 赤尾`
        pillLiftY = -2;
        pillShiftX = 16;
      }

      if (!hs.completed) {
        ctx.fillStyle = isTaboo
          ? active
            ? 'rgba(239, 68, 68, 0.20)'
            : 'rgba(185, 28, 28, 0.08)'
          : isCrew
            ? active
              ? 'rgba(34, 211, 238, 0.14)'
              : 'rgba(34, 211, 238, 0.05)'
            : active
              ? 'rgba(251, 191, 36, 0.16)'
              : 'rgba(251, 191, 36, 0.06)';
        ctx.fillRect(Math.round(hs.x), Math.round(hs.y), Math.round(hs.w), Math.round(hs.h));

        // Crisp stepped pixel corner brackets tightly framing the exact sprite box (ZERO hollow strokes)
        const cornerCol = isTaboo
          ? active
            ? '#fda4af'
            : `rgba(239, 68, 68, ${(0.82 * pulse).toFixed(2)})`
          : isCrew
            ? active
              ? '#67e8f9'
              : `rgba(34, 211, 238, ${(0.76 * pulse).toFixed(2)})`
            : active
              ? '#fef08a'
              : `rgba(251, 191, 36, ${(0.78 * pulse).toFixed(2)})`;
        ctx.fillStyle = OUTLINE;
        ctx.fillRect(x1 - 1, y1 - 1, arm + 2, 4);
        ctx.fillRect(x1 - 1, y1 - 1, 4, arm + 2);
        ctx.fillRect(x2 - arm - 1, y1 - 1, arm + 2, 4);
        ctx.fillRect(x2 - 3, y1 - 1, 4, arm + 2);
        ctx.fillRect(x1 - 1, y2 - 3, arm + 2, 4);
        ctx.fillRect(x1 - 1, y2 - arm - 1, 4, arm + 2);
        ctx.fillRect(x2 - arm - 1, y2 - 3, arm + 2, 4);
        ctx.fillRect(x2 - 3, y2 - arm - 1, 4, arm + 2);

        ctx.fillStyle = cornerCol;
        ctx.fillRect(x1, y1, arm, 2);
        ctx.fillRect(x1, y1, 2, arm);
        ctx.fillRect(x2 - arm, y1, arm, 2);
        ctx.fillRect(x2 - 2, y1, 2, arm);
        ctx.fillRect(x1, y2 - 2, arm, 2);
        ctx.fillRect(x1, y2 - arm, 2, arm);
        ctx.fillRect(x2 - arm, y2 - 2, arm, 2);
        ctx.fillRect(x2 - 2, y2 - arm, 2, arm);

        const labelText = `${hs.emoji} ${hs.label}`;
        ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
        const tw = Math.ceil(ctx.measureText(labelText).width);
        const pw = Math.max(54, Math.min(182, tw + 14));
        const ph = 16;
        const pillX = Math.max(8, Math.min(SHIP_W - pw - 8, Math.round(cx + pillShiftX - pw / 2)));
        const rawPillY = Math.round(hs.y) - 21 - pillLiftY + bob;
        const pillY = resolveNonOverlappingPillY(pillX, rawPillY, pw, ph);

        // Subtle vertical stem connecting any staggered/lifted pill back to its sprite top
        if (y1 - (pillY + ph) > 8) {
          ctx.fillStyle = isTaboo
            ? 'rgba(239, 68, 68, 0.55)'
            : isCrew
              ? 'rgba(34, 211, 238, 0.55)'
              : 'rgba(251, 191, 36, 0.55)';
          ctx.fillRect(cx, pillY + ph + 1, 1, Math.max(2, y1 - (pillY + ph) - 3));
        }

        drawSteppedPill(
          ctx,
          pillX,
          pillY,
          pw,
          ph,
          isTaboo
            ? 'rgba(42, 7, 15, 0.95)'
            : active
              ? 'rgba(12, 26, 52, 0.95)'
              : 'rgba(8, 16, 34, 0.90)',
          isTaboo
            ? active
              ? '#fda4af'
              : '#ef4444'
            : isCrew
              ? active
                ? '#67e8f9'
                : '#0891b2'
              : active
                ? '#fde047'
                : '#d97706',
          isTaboo
            ? 'rgba(254, 202, 202, 0.65)'
            : isCrew
              ? 'rgba(165, 243, 252, 0.65)'
              : 'rgba(254, 240, 138, 0.65)'
        );
        ctx.fillStyle = isTaboo ? '#fecdd3' : isCrew ? '#ecfeff' : '#fef9c3';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, pillX + Math.floor(pw / 2), pillY + 8);
      } else {
        // Completed prop: subtle emerald stepped corners + compact checkmark & label
        ctx.fillStyle = active ? '#6ee7b7' : 'rgba(52, 211, 153, 0.65)';
        ctx.fillRect(x1, y1, arm, 2);
        ctx.fillRect(x1, y1, 2, arm);
        ctx.fillRect(x2 - arm, y1, arm, 2);
        ctx.fillRect(x2 - 2, y1, 2, arm);
        ctx.fillRect(x1, y2 - 2, arm, 2);
        ctx.fillRect(x1, y2 - arm, 2, arm);
        ctx.fillRect(x2 - arm, y2 - 2, arm, 2);
        ctx.fillRect(x2 - 2, y2 - arm, 2, arm);

        const labelText = `✓ ${hs.label}`;
        ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
        const tw = Math.ceil(ctx.measureText(labelText).width);
        const pw = Math.max(50, Math.min(176, tw + 12));
        const ph = 15;
        const pillX = Math.max(8, Math.min(SHIP_W - pw - 8, Math.round(cx + pillShiftX - pw / 2)));
        const rawPillY = Math.round(hs.y) - 19 - pillLiftY;
        const pillY = resolveNonOverlappingPillY(pillX, rawPillY, pw, ph);
        if (y1 - (pillY + ph) > 8) {
          ctx.fillStyle = 'rgba(52, 211, 153, 0.45)';
          ctx.fillRect(cx, pillY + ph + 1, 1, Math.max(2, y1 - (pillY + ph) - 3));
        }
        drawSteppedPill(
          ctx,
          pillX,
          pillY,
          pw,
          ph,
          'rgba(8, 32, 26, 0.90)',
          active ? '#6ee7b7' : '#34d399',
          'rgba(167, 243, 208, 0.55)'
        );
        ctx.fillStyle = '#a7f3d0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, pillX + Math.floor(pw / 2), pillY + 8);
      }
    }
  } finally {
    ctx.restore();
  }
}

function drawPlayerNameplate(ctx: CanvasRenderingContext2D, state: GhostShipRenderState): void {
  if (!state.playerName) return;
  const label = state.playerName;
  const speaking = state.playerSpeaking;
  const cx = Math.round(state.playerX);

  ctx.save();
  try {
    ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
    const tw = Math.ceil(ctx.measureText(label).width);
    const pillW = Math.max(36, tw + (speaking ? 16 : 12));
    const pillH = 13;
    const pillX = Math.max(6, Math.min(SHIP_W - pillW - 6, Math.round(cx - pillW / 2)));
    const floorY = getShipFloorY(state.deckId);
    const safeBottomY = 316;
    const belowFeetY = floorY + 6;
    const pillY =
      floorY >= 304 || belowFeetY + pillH > safeBottomY
        ? Math.max(16, Math.round(floorY - state.playerHopY - 80 - pillH))
        : belowFeetY;

    drawSteppedPill(
      ctx,
      pillX,
      pillY,
      pillW,
      pillH,
      speaking ? 'rgba(18, 26, 52, 0.94)' : 'rgba(10, 18, 36, 0.85)',
      speaking ? '#fbbf24' : '#22d3ee',
      speaking ? 'rgba(254, 240, 138, 0.75)' : 'rgba(165, 243, 252, 0.45)'
    );
    if (speaking) {
      const pip = Math.sin(state.time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
      rect(ctx, pillX + 3, pillY + 6, 2, 2, pip);
      rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, pip);
    }
    ctx.fillStyle = speaking ? '#fef08a' : '#ecfeff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + Math.floor(pillW / 2), pillY + 7);
  } finally {
    ctx.restore();
  }
}

function drawShipAtmosphere(ctx: CanvasRenderingContext2D, state: GhostShipRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  let darkAlpha =
    state.deckId === 'compass_vault'
      ? 0.08
      : state.deckId === 'cargo_hold'
        ? 0.22
        : 0.18;
  if (state.stageCue === 'dawn_departure') darkAlpha *= 0.1;
  darkAlpha *= 1 - dawn * 0.92;

  const maskCanvas = getShipMaskCanvas();
  if (maskCanvas && darkAlpha > 0.03) {
    const mCtx = maskCanvas.getContext('2d');
    if (mCtx) {
      mCtx.clearRect(0, 0, SHIP_W, SHIP_H);
      mCtx.globalCompositeOperation = 'source-over';
      mCtx.fillStyle = `rgba(4, 12, 28, ${darkAlpha.toFixed(3)})`;
      mCtx.fillRect(0, 0, SHIP_W, SHIP_H);

      mCtx.globalCompositeOperation = 'destination-out';
      const floorY = getShipFloorY(state.deckId);
      const floorDelta = floorY - SHIP_FLOOR_Y;
      const py = floorY - 26 - state.playerHopY;
      drawLayeredGlow(mCtx, state.playerX, py, 94, 78, 0, 0, 0, 0.9, 4);
      for (const actor of state.actors) {
        drawLayeredGlow(
          mCtx,
          actor.x,
          actor.y + floorDelta - 30,
          actor.isSpeaking ? 76 : 56,
          actor.isSpeaking ? 64 : 50,
          0,
          0,
          0,
          actor.isSpeaking ? 0.88 : 0.66,
          3
        );
      }
      if (state.deckId === 'compass_vault') {
        drawLayeredGlow(mCtx, 318, 154, 240, 108, 0, 0, 0, 0.82, 3);
      } else if (state.deckId === 'quarterdeck') {
        drawLayeredGlow(mCtx, 254, 126, 158, 96, 0, 0, 0, 0.78, 3);
      }
      mCtx.globalCompositeOperation = 'source-over';
      if (maskCanvas.width > 0 && maskCanvas.height > 0) {
        ctx.drawImage(maskCanvas, 0, 0);
      }
    }
  }

  // Drifting Cyan Star-Tide Sea Sparkle Motes (HiRes 1280×720)
  beginHiRes(ctx);
  try {
    for (let m = 0; m < 22; m++) {
      const mx = ((m * 98 + t * (18 + (m % 3) * 8)) % (HIRES_W - 80)) + 40;
      const my = 128 + ((m * 56 + Math.sin(t * 1.4 + m) * 38) % 368);
      const tw = 0.4 + 0.6 * Math.sin(t * 4.2 + m * 1.8);
      if (m % 6 === 0) {
        drawPixelSparkleHiRes(ctx, mx, my, 4, `rgba(165, 243, 252, ${(tw * 0.76).toFixed(2)})`);
      } else {
        ctx.fillStyle = `rgba(165, 243, 252, ${(tw * 0.72).toFixed(2)})`;
        ctx.fillRect(Math.round(mx), Math.round(my), m % 3 === 0 ? 3 : 2, m % 3 === 0 ? 3 : 2);
      }
    }

    // Stage Cue Resonance Rings (Crisp Pixel Rings!)
    if (state.stageCue === 'barnacle_chime' || state.stageCue === 'compass_reunite') {
      const ring = (t * 1.4) % 1;
      const rr = Math.round(48 + ring * 150);
      drawPixelEllipseRing(
        ctx,
        636,
        368,
        rr,
        rr,
        3,
        `rgba(103, 232, 249, ${((1 - ring) * 0.65).toFixed(2)})`
      );
    }

    // Radiant Golden Sunrise Star-Tide Departure Rays (Finale!)
    const effectiveDawn = Math.max(dawn, state.stageCue === 'dawn_departure' ? 0.72 : 0);
    if (effectiveDawn > 0.02) {
      for (let ray = 0; ray < 5; ray++) {
        const shimmer = 0.82 + 0.18 * Math.sin(t * 2.2 + ray * 1.3);
        const rx = 172 + ray * 236;
        fillPixelPolygon(
          ctx,
          [
            [rx, 80],
            [rx + 128, 80],
            [rx - 56, 632],
            [rx - 196, 632],
          ],
          `rgba(255, 224, 152, ${(effectiveDawn * 0.18 * shimmer).toFixed(3)})`
        );
      }
      rect(ctx, 0, 0, HIRES_W, HIRES_H, `rgba(255, 212, 148, ${(effectiveDawn * 0.11).toFixed(3)})`);

      for (let m = 0; m < 32; m++) {
        const mx = ((m * 88 + t * (18 + (m % 3) * 6)) % (HIRES_W - 80)) + 40;
        const my = (((m * 62 - t * 16) % 460) + 460) % 460 + 92;
        const tw = 0.45 + 0.55 * Math.sin(t * 3.8 + m * 2.2);
        ctx.fillStyle = `rgba(254, 240, 138, ${(effectiveDawn * 0.88 * tw).toFixed(2)})`;
        ctx.fillRect(Math.round(mx), Math.round(my), m % 4 === 0 ? 4 : 2, m % 4 === 0 ? 4 : 2);
      }
    }
  } finally {
    endHiRes(ctx);
  }
}

function buildGhostShipPixelcorePreset(state: GhostShipRenderState): PixelcoreLightingPreset {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);
  const nightScale = 1 - dawn * 0.85;
  const mistRgb = dawn > 0.38 ? '255, 224, 148' : '146, 214, 255';
  const oilRgb = '255, 192, 102';
  const wallDeckCrevice = { y: 258, thickness: 3, alpha: 0.36, rgb: '13, 11, 24' };

  switch (state.deckId) {
    case 'quarterdeck': {
      const sailGold = clamp01(state.sailGoldenUnfurl ?? 0);
      const swayL = Math.sin(t * 1.7) * 2.5;
      const swayR = Math.sin(t * 1.9 + 1.1) * 2.5;
      const pools: PixelcoreLightPool[] = [
        // Port cyan stanchion lantern & starboard swaying warm oil lantern
        { x: 96 + swayL, y: 165, radius: 66, rgb: '118, 224, 255', intensity: 0.2, aspect: 0.82, flicker: 0.08, seed: 1.1 },
        { x: 478 + swayR, y: 165, radius: 74, rgb: oilRgb, intensity: 0.24, aspect: 0.82, flicker: 0.09, seed: 1.7 },
        // Warm leaded stern cabin window glowing amber
        { x: 548, y: 166, radius: 68, rgb: oilRgb, intensity: 0.21, aspect: 0.78, flicker: 0.07, seed: 2.3 },
        // Helm binnacle & wheel aura (shifts cyan -> golden starlight on unfurl)
        {
          x: 286,
          y: 192,
          radius: 76 + sailGold * 16,
          rgb: sailGold > 0.45 ? '255, 212, 108' : '108, 222, 255',
          intensity: 0.18 + sailGold * 0.08,
          aspect: 0.78,
          flicker: 0.06,
          seed: 2.9,
        },
      ];
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 104, y: 34, width: 68, slantX: 54, height: 246, rgb: mistRgb, alpha: 0.11, floorLanding: true, motes: 7, seed: 1.3 },
        { x: 298, y: 34, width: 72, slantX: 48, height: 246, rgb: mistRgb, alpha: 0.1, floorLanding: true, motes: 6, seed: 2.1 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 136, y: 276, width: 70, height: 14, rgb: mistRgb, alpha: 0.18, seed: 1.2 },
        { x: 334, y: 280, width: 74, height: 14, rgb: mistRgb, alpha: 0.17, seed: 1.9 },
        { x: 478, y: 278, width: 66, height: 14, rgb: oilRgb, alpha: 0.18, seed: 2.4 },
        { x: 556, y: 282, width: 54, height: 12, rgb: oilRgb, alpha: 0.16, seed: 2.8 },
      ];
      return {
        ambientRgb: '10, 18, 38',
        ambientAlpha: 0.13 * nightScale,
        edgeVignetteAlpha: 0.11,
        pools,
        shafts,
        crevices: [wallDeckCrevice],
        speculars,
        framing: 'ship_rigging',
        framingColor: '#0c0d1b',
      };
    }

    case 'captain_cabin': {
      const swayAmp = state.stageCue === 'lantern_sway' ? 12 : 6;
      const swayX = Math.sin(t * 2.1) * swayAmp;
      const pools: PixelcoreLightPool[] = [
        // Center swaying brass gimbaled oil lamp + warm floor wash
        { x: 320 + swayX, y: 102, radius: 106, rgb: oilRgb, intensity: 0.25, aspect: 0.72, flicker: 0.1, seed: 3.1 },
        { x: 320 + swayX * 1.4, y: 272, radius: 104, rgb: oilRgb, intensity: 0.14, aspect: 0.28, flicker: 0.08, seed: 3.4 },
        // Flanking cabin wall gimbal oil lamps
        { x: 145 + swayX * 0.45, y: 114, radius: 66, rgb: oilRgb, intensity: 0.21, aspect: 0.84, flicker: 0.09, seed: 3.8 },
        { x: 488 + swayX * 0.45, y: 114, radius: 66, rgb: oilRgb, intensity: 0.21, aspect: 0.84, flicker: 0.09, seed: 4.2 },
        // Coral message bottle subtle cyan glint
        { x: 345, y: 205, radius: 46, rgb: '92, 222, 255', intensity: 0.16, aspect: 0.78, flicker: 0.06, seed: 4.6 },
      ];
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 214, y: 56, width: 68, slantX: -30, height: 224, rgb: mistRgb, alpha: 0.11, floorLanding: true, motes: 6, seed: 3.2 },
        { x: 364, y: 56, width: 68, slantX: -24, height: 224, rgb: mistRgb, alpha: 0.11, floorLanding: true, motes: 6, seed: 3.9 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 104, y: 278, width: 58, height: 12, rgb: oilRgb, alpha: 0.16, seed: 3.3 },
        { x: 222, y: 276, width: 64, height: 12, rgb: mistRgb, alpha: 0.16, seed: 3.7 },
        { x: 530, y: 278, width: 60, height: 12, rgb: oilRgb, alpha: 0.16, seed: 4.3 },
      ];
      return {
        ambientRgb: '14, 15, 34',
        ambientAlpha: 0.13 * nightScale,
        edgeVignetteAlpha: 0.12,
        pools,
        shafts,
        crevices: [
          wallDeckCrevice,
          { y: 38, thickness: 2, alpha: 0.24, rgb: '13, 11, 24' },
        ],
        speculars,
        framing: 'ship_rigging',
        framingColor: '#0c0d1b',
      };
    }

    case 'chart_room': {
      const astroSolved = Boolean(state.astrolabeAligned);
      const sway = Math.sin(t * 1.8) * 2;
      const pools: PixelcoreLightPool[] = [
        // Central brass armillary astrolabe
        {
          x: 288,
          y: 123,
          radius: astroSolved ? 108 : 92,
          rgb: astroSolved ? '255, 206, 98' : '110, 218, 255',
          intensity: astroSolved ? 0.25 : 0.2,
          aspect: 0.78,
          flicker: 0.06,
          seed: 5.1,
        },
        // Flanking ship lanterns
        { x: 163 + sway, y: 158, radius: 62, rgb: '116, 226, 255', intensity: 0.19, aspect: 0.84, flicker: 0.08, seed: 5.5 },
        { x: 415 - sway, y: 158, radius: 62, rgb: '116, 226, 255', intensity: 0.19, aspect: 0.84, flicker: 0.08, seed: 5.9 },
        // Specimen cabinet brass-capped lantern jars
        { x: 103, y: 150, radius: 48, rgb: oilRgb, intensity: 0.15, aspect: 0.84, flicker: 0.08, seed: 6.3 },
        { x: 532, y: 150, radius: 48, rgb: oilRgb, intensity: 0.15, aspect: 0.84, flicker: 0.08, seed: 6.7 },
      ];
      const shafts: PixelcoreVolumetricShaft[] = [
        {
          x: 226,
          y: 38,
          width: 68,
          slantX: 28,
          height: 242,
          rgb: astroSolved ? '255, 218, 128' : mistRgb,
          alpha: 0.11,
          floorLanding: true,
          motes: 7,
          seed: 5.2,
        },
        { x: 356, y: 38, width: 60, slantX: -24, height: 242, rgb: mistRgb, alpha: 0.1, floorLanding: true, motes: 6, seed: 5.8 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 164, y: 278, width: 60, height: 12, rgb: mistRgb, alpha: 0.16, seed: 5.3 },
        { x: 288, y: 280, width: 78, height: 14, rgb: astroSolved ? '255, 214, 118' : mistRgb, alpha: 0.18, seed: 5.7 },
        { x: 418, y: 278, width: 60, height: 12, rgb: mistRgb, alpha: 0.16, seed: 6.1 },
      ];
      return {
        ambientRgb: '10, 16, 40',
        ambientAlpha: 0.14 * nightScale,
        edgeVignetteAlpha: 0.12,
        pools,
        shafts,
        crevices: [wallDeckCrevice],
        speculars,
        framing: 'ship_rigging',
        framingColor: '#0c0d1b',
      };
    }

    case 'cargo_hold': {
      const bellPull = clamp01(state.bellPulled ?? 0);
      const hatchSlide = clamp01(state.vaultHatchSlide ?? (state.vaultUnlocked ? 1 : 0));
      const chainSway = Math.sin(t * 1.9) * 4;
      const pools: PixelcoreLightPool[] = [
        // Left swaying warm oil chain lantern & right cyan chain lantern
        { x: 188 + chainSway, y: 110, radius: 86, rgb: oilRgb, intensity: 0.25, aspect: 0.8, flicker: 0.11, seed: 7.1 },
        { x: 434 - chainSway * 0.85, y: 110, radius: 78, rgb: '110, 226, 255', intensity: 0.21, aspect: 0.8, flicker: 0.08, seed: 7.5 },
        // Suspended bronze ship's bell golden glow
        { x: 274, y: 178, radius: 64 + bellPull * 18, rgb: oilRgb, intensity: 0.16 + bellPull * 0.1, aspect: 0.78, flicker: 0.09, seed: 7.9 },
      ];
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 248, y: 30, width: 58, slantX: 34, height: 248, rgb: mistRgb, alpha: 0.11, floorLanding: true, motes: 7, seed: 7.2 },
      ];
      if (hatchSlide > 0.04) {
        shafts.push({
          x: 526,
          y: 150,
          width: Math.max(14, Math.round(48 * hatchSlide)),
          slantX: -84,
          height: 128,
          rgb: '56, 232, 255',
          alpha: 0.16 * hatchSlide,
          floorLanding: true,
          motes: 7,
          seed: 8.3,
        });
      }
      // Bilge puddle specular water bounce streaks matching drawn puddles on wet hold planks
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 188, y: 278, width: 64, height: 14, rgb: oilRgb, alpha: 0.19, seed: 7.3 },
        { x: 316, y: 274, width: 56, height: 12, rgb: mistRgb, alpha: 0.17, seed: 7.7 },
        { x: 429, y: 282, width: 70, height: 14, rgb: '104, 226, 255', alpha: 0.19, seed: 8.1 },
      ];
      return {
        ambientRgb: '10, 14, 32',
        ambientAlpha: 0.15 * nightScale,
        edgeVignetteAlpha: 0.13,
        pools,
        shafts,
        crevices: [
          { y: 258, thickness: 4, alpha: 0.4, rgb: '13, 11, 24' },
          { y: 42, thickness: 2, alpha: 0.26, rgb: '13, 11, 24' },
        ],
        speculars,
        framing: 'ship_rigging',
        framingColor: '#0c0d1b',
      };
    }

    case 'compass_vault': {
      const lit =
        state.compassLit ||
        state.stageCue === 'compass_reunite' ||
        state.stageCue === 'dawn_departure';
      const vaultShaftRgb = dawn > 0.28 ? '255, 224, 142' : mistRgb;
      const pools: PixelcoreLightPool[] = [
        // Luminous pearl compass altar core
        {
          x: 318,
          y: 179,
          radius: lit ? 118 : 102,
          rgb: lit ? '255, 216, 118' : '108, 230, 255',
          intensity: lit ? 0.27 : 0.21,
          aspect: 0.72,
          flicker: 0.06,
          seed: 9.1,
        },
        // Subtle warm brass hull-arch sconce accents flanking observation window
        { x: 62, y: 132, radius: 52, rgb: oilRgb, intensity: 0.14, aspect: 0.84, flicker: 0.08, seed: 9.5 },
        { x: 578, y: 132, radius: 52, rgb: oilRgb, intensity: 0.14, aspect: 0.84, flicker: 0.08, seed: 9.9 },
      ];
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 106, y: 46, width: 60, slantX: 24, height: 234, rgb: vaultShaftRgb, alpha: 0.11, floorLanding: true, motes: 7, seed: 9.2 },
        { x: 286, y: 46, width: 68, slantX: 16, height: 234, rgb: lit ? '255, 226, 138' : vaultShaftRgb, alpha: 0.12, floorLanding: true, motes: 8, seed: 9.6 },
        { x: 462, y: 46, width: 60, slantX: 20, height: 234, rgb: vaultShaftRgb, alpha: 0.11, floorLanding: true, motes: 7, seed: 10.1 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 132, y: 278, width: 68, height: 14, rgb: vaultShaftRgb, alpha: 0.18, seed: 9.3 },
        { x: 318, y: 276, width: 84, height: 14, rgb: lit ? '255, 220, 128' : '116, 232, 255', alpha: 0.2, seed: 9.7 },
        { x: 498, y: 278, width: 68, height: 14, rgb: vaultShaftRgb, alpha: 0.18, seed: 10.2 },
      ];
      return {
        ambientRgb: '8, 18, 40',
        ambientAlpha: 0.11 * nightScale,
        edgeVignetteAlpha: 0.1,
        pools,
        shafts,
        crevices: [{ y: 258, thickness: 3, alpha: 0.32, rgb: '13, 11, 24' }],
        speculars,
        framing: 'ship_rigging',
        framingColor: '#0c0d1b',
      };
    }
  }
}

function drawForegroundHullRail(ctx: CanvasRenderingContext2D, isHd = false): void {
  beginHiRes(ctx);
  try {
    if (isHd) {
      // Sleek 8px nautical gunwale trim so the full 1280×720 HD deck stays 100% unobstructed!
      rect(ctx, 0, HIRES_H - 8, HIRES_W, 8, '#070b14');
      rect(ctx, 0, HIRES_H - 10, HIRES_W, 2, '#22d3ee');
      return;
    }
    rect(ctx, 0, 636, HIRES_W, 84, '#070b14');
    drawBevelPanel(ctx, 0, 636, HIRES_W, 12, '#3b2415', '#120a05', 2);
    rect(ctx, 0, 648, HIRES_W, 3, '#22d3ee');
    // Subtle brass hull rivets along lower curb
    for (let rx = 32; rx < HIRES_W; rx += 96) {
      rect(ctx, rx, 640, 4, 4, '#b88d42');
    }
  } finally {
    endHiRes(ctx);
  }
}

function drawShipHorrorSceneDetails(ctx: CanvasRenderingContext2D, state: GhostShipRenderState): void {
  const dawn = clamp01(state.dawnProgress);
  const horror = clamp01((state.horrorIntensity ?? 0) * (1 - dawn));
  // Act 1 (horrorIntensity === 0): strictly ZERO initial bloodstains, scratches, or horror grime!
  if (horror <= 0.02) return;

  const showBlood = horror >= 0.22;

  switch (state.deckId) {
    case 'quarterdeck':
      // Distant Phantom Armada silhouettes & pale ghost-lantern dots creeping along horizon once horror >= 0.45
      if (horror >= 0.45) {
        const fleetAlpha = clamp01((horror - 0.4) / 0.45) * 0.72;
        ctx.save();
        try {
          for (const [fx, fy, scale] of [
            [74, 146, 0.85],
            [148, 140, 0.7],
            [508, 144, 0.8],
            [572, 148, 0.9],
          ] as const) {
            const drift = Math.round(Math.sin(state.time * 0.6 + fx) * 2);
            const sw = Math.round(28 * scale);
            const sh = Math.round(7 * scale);
            ctx.fillStyle = `rgba(9, 14, 28, ${fleetAlpha.toFixed(3)})`;
            ctx.fillRect(fx + drift, fy, sw, sh);
            ctx.fillRect(fx + drift + Math.round(sw * 0.45), fy - Math.round(16 * scale), 2, Math.round(16 * scale));
            ctx.fillStyle = `rgba(30, 58, 95, ${(fleetAlpha * 0.75).toFixed(3)})`;
            ctx.fillRect(fx + drift + Math.round(sw * 0.22), fy - Math.round(13 * scale), Math.round(sw * 0.55), Math.round(9 * scale));
            // Pale spectral dead-lantern pinprick on phantom hull
            const flicker = 0.55 + 0.45 * Math.sin(state.time * 3.1 + fx);
            ctx.fillStyle = `rgba(103, 232, 249, ${(fleetAlpha * flicker).toFixed(3)})`;
            ctx.fillRect(fx + drift + Math.round(sw * 0.45), fy + 1, 2, 2);
          }
        } finally {
          ctx.restore();
        }
      }
      renderHorrorSceneDetails(ctx, state.time, {
        intensity: horror * 0.92,
        shadowEyes: horror >= 0.45 ? { x: 438, y: 185, color: '#2dd4bf' } : undefined,
        scratches: [{ x: 528, y: 196, count: 3, len: 14 }],
        bloodstains: showBlood && horror >= 0.45 ? [{ x: 478, y: 274, scale: 0.85 }] : undefined,
      });
      break;
    case 'captain_cabin':
      renderHorrorSceneDetails(ctx, state.time, {
        intensity: horror * 0.94,
        bloodstains: showBlood
          ? [
              { x: 466, y: 260, scale: 1.25, drip: horror >= 0.45 },
              ...(horror >= 0.5
                ? [
                    { x: 444, y: 266, scale: 0.85 },
                    { x: 488, y: 264, scale: 0.8 },
                  ]
                : []),
            ]
          : undefined,
        scratches: [
          { x: 168, y: 212, count: 4, len: 18 },
          { x: 232, y: 216, count: 3, len: 15 },
        ],
        cobwebs: [{ corner: 'tl', size: 28 }],
      });
      break;
    case 'chart_room':
      renderHorrorSceneDetails(ctx, state.time, {
        intensity: horror * 0.9,
        cobwebs: [
          { corner: 'tl', size: 36 },
          { corner: 'tr', size: 36 },
        ],
        scratches: [{ x: 222, y: 216, count: 3, len: 14 }],
        bloodstains: showBlood && horror >= 0.45 ? [{ x: 326, y: 266, scale: 0.85 }] : undefined,
      });
      break;
    case 'cargo_hold': {
      const hatchSlide = clamp01(state.vaultHatchSlide ?? (state.vaultUnlocked ? 1 : 0));
      const scratches =
        hatchSlide < 0.35
          ? [
              { x: 536, y: 178, count: 4, len: 22 },
              { x: 562, y: 204, count: 4, len: 18 },
              { x: 514, y: 168, count: 3, len: 16 },
            ]
          : [{ x: 514, y: 168, count: 3, len: 16 }];
      renderHorrorSceneDetails(ctx, state.time, {
        intensity: horror * 0.95,
        bloodstains: showBlood
          ? [
              { x: 528, y: 266, scale: 1.35, drip: true },
              { x: 562, y: 274, scale: 1.1 },
              { x: 118, y: 264, scale: 1.15, drip: true },
            ]
          : undefined,
        scratches,
        cobwebs: [
          { corner: 'tl', size: 38 },
          { corner: 'tr', size: 38 },
        ],
      });
      break;
    }
    case 'compass_vault':
      renderHorrorSceneDetails(ctx, state.time, {
        intensity: horror * 0.45,
        cobwebs: [{ corner: 'tl', size: 24 }],
      });
      break;
  }
}

// ============================================================================
// Independent Stateful Interactive Mechanisms Layer (Over HD Instance Backdrop)
// ============================================================================

function drawGhostShipHdLiveMechanisms(
  ctx: CanvasRenderingContext2D,
  state: GhostShipRenderState
): void {
  const t = state.time;
  beginHiRes(ctx);
  try {

    switch (state.deckId) {
      case 'quarterdeck': {
        const sailGold = clamp01(state.sailGoldenUnfurl ?? 0);
        // Streaming golden wind-sparks across sails when unfurled
        if (sailGold > 0.04) {
          for (let g = 0; g < 18; g++) {
            const speed = 135 + (g % 5) * 34;
            const gx = 166 + Math.round((t * speed + g * 83) % 620);
            const gy = 86 + ((g * 47) % 256) + Math.round(Math.sin(t * 4.6 + g) * 10);
            const alpha = sailGold * (0.52 + 0.42 * Math.sin(t * 6.5 + g * 1.4));
            rect(ctx, gx - 8, gy, 8, 2, `rgba(251, 191, 36, ${(alpha * 0.65).toFixed(2)})`);
            rect(ctx, gx - 2, gy - 1, 4, 4, `rgba(254, 249, 195, ${alpha.toFixed(2)})`);
          }
        }
        // Interactive Mainmast Halyard Pulley & Winch Lever anchored right beside the real HD mainmast (hi-res halyardX=656, y=408..600 -> logical x=310..346, y=200..298)
        const halyardX = 656;
        const hitchY = 426 - Math.round(sailGold * 22);
        ctx.fillStyle = 'rgba(8, 12, 24, 0.52)';
        ctx.fillRect(halyardX - 24, 594, 48, 8);
        drawBevelPanel(ctx, halyardX - 18, 578, 36, 20, '#3b2416', '#140b06', 2);
        drawBevelPanel(ctx, halyardX - 12, 434, 24, 148, '#4e311d', '#140b06', 2);
        drawBevelPanel(ctx, halyardX - 16, 456, 32, 18, '#334155', '#0f172a', 2);
        drawPixelEllipseRing(ctx, halyardX, hitchY, 11, 11, 3, sailGold > 0.35 ? '#fef08a' : '#fbbf24');
        const leverPivotX = halyardX + 14;
        const leverPivotY = 468;
        const leverAng = lerpNum(0.82, -0.88, sailGold);
        const leverTipX = Math.round(leverPivotX + Math.cos(leverAng) * 26);
        const leverTipY = Math.round(leverPivotY + Math.sin(leverAng) * 26);
        drawPixelLine(ctx, leverPivotX, leverPivotY, leverTipX, leverTipY, '#140b06', 7);
        drawPixelLine(ctx, leverPivotX, leverPivotY, leverTipX, leverTipY, sailGold > 0.45 ? '#fbbf24' : '#94a3b8', 3);
        fillPixelEllipse(ctx, leverTipX, leverTipY, 4, 4, sailGold > 0.45 ? '#34d399' : '#dc2626');
        if (sailGold > 0.15) {
          drawLayeredGlow(ctx, halyardX, 479, 42 * sailGold, 36 * sailGold, 16, 185, 129, 0.38 * sailGold, 3);
        }

        // Spinning Wooden Helm Wheel mounted on a solid dark-oak binnacle pedestal anchored to HD deck floorboards (hi-res cx=468, y=384..602 -> logical x=200..270, y=158..298)
        const wheelCx = 468;
        const wheelCy = 384;
        ctx.fillStyle = 'rgba(8, 12, 24, 0.56)';
        ctx.fillRect(wheelCx - 42, 596, 84, 10);
        drawBevelPanel(ctx, wheelCx - 36, 578, 72, 22, '#362014', '#120a06', 2);
        drawBevelPanel(ctx, wheelCx - 24, 422, 48, 160, '#4a2c1a', '#140b06', 2);
        drawBevelPanel(ctx, wheelCx - 16, 434, 32, 134, '#3b2214', '#1a0f08', 2);
        drawBevelPanel(ctx, wheelCx - 18, 376, 36, 52, '#5c3720', '#140b06', 2);
        rect(ctx, wheelCx - 20, 420, 40, 5, '#b45309');
        drawLayeredGlow(
          ctx,
          wheelCx,
          wheelCy,
          74 + sailGold * 26,
          74 + sailGold * 26,
          Math.round(lerpNum(56, 251, sailGold)),
          Math.round(lerpNum(189, 191, sailGold)),
          Math.round(lerpNum(248, 36, sailGold)),
          0.24 + sailGold * 0.16,
          4
        );
        const wheelSpin = 0.18 + sailGold * (t * 3.4) + (1 - sailGold) * Math.sin(t * 1.15) * 0.045;
        for (let sp = 0; sp < 8; sp++) {
          const ang = (sp * Math.PI) / 4 + wheelSpin;
          const x2 = Math.round(wheelCx + Math.cos(ang) * 60);
          const y2 = Math.round(wheelCy + Math.sin(ang) * 60);
          const isNotch = sp === 2;
          drawPixelLine(ctx, wheelCx, wheelCy, x2, y2, isNotch ? (sailGold > 0.45 ? '#fde047' : '#22d3ee') : '#92400e', 5);
          fillPixelEllipse(ctx, x2, y2, 4, 4, isNotch ? (sailGold > 0.45 ? '#fef08a' : '#67e8f9') : '#fbbf24');
        }
        drawPixelEllipseRing(ctx, wheelCx, wheelCy, 46, 46, 7, '#78350f');
        drawPixelEllipseRing(ctx, wheelCx, wheelCy, 44, 44, 3, sailGold > 0.45 ? '#fef08a' : '#fbbf24');
        fillPixelEllipse(ctx, wheelCx, wheelCy, 11, 11, '#d97706');
        const pinSplit = Math.round(sailGold * 24);
        if (sailGold < 0.85) {
          drawBevelPanel(ctx, wheelCx - 16 - pinSplit, wheelCy + 42, 14, 12, '#64748b', '#0f172a', 2);
          drawBevelPanel(ctx, wheelCx + 2 + pinSplit, wheelCy + 42, 14, 12, '#64748b', '#0f172a', 2);
        }
        break;
      }

      case 'captain_cabin': {
        // Swaying gimbaled overhead oil lamp glow
        const swayAmp = state.stageCue === 'lantern_sway' ? 24 : 12;
        const swayX = Math.sin(t * 2.1) * swayAmp;
        drawLightCone(ctx, Math.round(640 + swayX), 222, 40, 310, 300, 253, 224, 128, 0.14, swayX * 1.6);

        // Ship Logbook State resting cleanly on the left half of the real HD walnut captain's desk (hi-res x=520..608, y=432..462 -> logical x=244..328, y=214..296)
        const logOpen = Boolean(state.logbookSolved);
        if (logOpen) {
          const gPulse = 0.84 + 0.16 * Math.sin(t * 4.2);
          drawLayeredGlow(ctx, 564, 446, 72 * gPulse, 40 * gPulse, 251, 191, 36, 0.38, 4);
          drawBevelPanel(ctx, 524, 434, 42, 26, '#fef3c7', '#78350f', 2);
          drawBevelPanel(ctx, 566, 434, 34, 24, '#fde68a', '#78350f', 2);
          rect(ctx, 565, 436, 3, 20, '#b45309');
          for (let m = 0; m < 4; m++) {
            const mx = 536 + m * 16 + Math.round(Math.sin(t * 3 + m) * 3);
            const my = 428 - Math.round((t * 14 + m * 9) % 18);
            drawPixelSparkleHiRes(ctx, mx, my, 3, '#fef08a');
          }
        } else {
          drawBevelPanel(ctx, 532, 438, 60, 22, '#5c141d', '#1c0609', 2);
          fillPixelEllipse(ctx, 562, 449, 6, 6, '#dc2626');
          drawLayeredGlow(ctx, 562, 449, 36, 22, 220, 38, 38, 0.22, 3);
        }

        // Glowing Coral Glass Bottle Message resting on the right half of the real HD captain's desk (hi-res cx=728, cy=444 -> logical x=332..398, y=214..296)
        const bGlow = 0.72 + 0.28 * Math.sin(t * 4.5);
        drawLayeredGlow(ctx, 728, 444, 42 * bGlow, 34 * bGlow, 56, 189, 248, 0.34 * bGlow, 3);
        drawBevelPanel(ctx, 718, 426, 20, 30, '#0e7490', '#082f49', 2);
        rect(ctx, 724, 418, 8, 10, '#67e8f9');
        rect(ctx, 722, 434, 12, 14, '#fef3c7');

        // Taboo Trap ①: Cursed Red-Lacquered Envoy Sea Chest resting on right cabin floorboards (hi-res x=896..1004, y=456..568 -> logical x=446..504, y=220..286)
        const chestX = 896;
        const chestY = 468;
        ctx.fillStyle = 'rgba(8, 10, 18, 0.54)';
        ctx.fillRect(chestX - 6, chestY + 96, 120, 8);
        drawBevelPanel(ctx, chestX, chestY + 24, 108, 76, '#5c121b', '#1a0508', 3);
        drawBevelPanel(ctx, chestX - 4, chestY, 116, 30, '#7f1d1d', '#1a0508', 3);
        rect(ctx, chestX + 14, chestY + 2, 10, 96, '#334155');
        rect(ctx, chestX + 84, chestY + 2, 10, 96, '#334155');
        drawBevelPanel(ctx, chestX + 46, chestY + 20, 16, 20, '#b45309', '#1a0508', 2);
        const chestCursed = !state.helmCalibrated && clamp01(state.dawnProgress) < 0.7;
        if (chestCursed) {
          const chestPulse = 0.65 + 0.35 * Math.sin(t * 3.6);
          drawLayeredGlow(ctx, chestX + 54, chestY + 48, 66 * chestPulse, 48 * chestPulse, 153, 27, 27, 0.28, 3);
          if (Math.sin(t * 2.1) > -0.35) {
            rect(ctx, chestX + 34, chestY + 28, 6, 3, '#2dd4bf');
            rect(ctx, chestX + 68, chestY + 28, 6, 3, '#2dd4bf');
            px(ctx, chestX + 36, chestY + 29, '#f0fdfa');
            px(ctx, chestX + 70, chestY + 29, '#f0fdfa');
          }
        } else if (state.helmCalibrated) {
          drawPixelSparkleHiRes(ctx, chestX + 54, chestY + 34, 8, '#fde047');
        }
        break;
      }

      case 'chart_room': {
        // Subtle Rotating Brass Armillary Aura aligned directly onto the real HD brass armillary sphere on left of chart table (hi-res 484, 444 -> logical 242, 222)
        const astroX = 484;
        const astroY = 444;
        const astroSolved = Boolean(state.astrolabeAligned);
        const spinSpeed = state.stageCue === 'astrolabe_spin' ? 2.6 : astroSolved ? 1.15 : 0.48;
        const rot = t * spinSpeed;
        drawLayeredGlow(
          ctx,
          astroX,
          astroY,
          astroSolved ? 74 : 52,
          astroSolved ? 64 : 46,
          astroSolved ? 251 : 56,
          astroSolved ? 191 : 189,
          astroSolved ? 36 : 248,
          astroSolved ? 0.38 : 0.22,
          4
        );
        if (astroSolved) {
          const beamPulse = 0.85 + 0.15 * Math.sin(t * 4.4);
          drawLightCone(ctx, 612, 290, 28, 124, 154, 253, 224, 71, 0.24 * beamPulse, 0);
        }
        const innerRx = Math.max(10, Math.round(Math.abs(Math.cos(rot)) * 34));
        drawPixelEllipseRing(ctx, astroX, astroY, innerRx, 34, 3, astroSolved ? '#fef08a' : '#38bdf8');
        fillPixelEllipse(ctx, astroX, astroY, 6, 6, astroSolved ? '#fef08a' : '#22d3ee');
        break;
      }

      case 'cargo_hold': {
        const bellPull = clamp01(state.bellPulled ?? 0);
        const hatchSlide = clamp01(state.vaultHatchSlide ?? (state.vaultUnlocked ? 1 : 0));

        // Real HD Suspended Bronze Ship Bell Sound Rings & Hanging Braided Pull Rope (hi-res cx=728, bell cy=240, cord y=288..532)
        const cordPullY = Math.round(bellPull * 24);
        drawPixelLine(ctx, 728, 288, 728, 504 + cordPullY, '#140b06', 8);
        drawPixelLine(ctx, 728, 288, 728, 504 + cordPullY, '#c89b4b', 4);
        drawPixelEllipseRing(ctx, 728, 514 + cordPullY, 12, 12, 3, bellPull > 0.35 ? '#fef08a' : '#fbbf24');
        if (bellPull > 0.04) {
          const ringR = Math.round(32 + ((t * 140) % 90));
          const ringA = Math.max(0, (1 - (ringR - 32) / 90) * 0.72 * bellPull);
          drawPixelEllipseRing(ctx, 728, 240, ringR, ringR, 3, `rgba(253, 224, 71, ${ringA.toFixed(2)})`);
          drawLayeredGlow(ctx, 728, 240, 62, 62, 253, 224, 71, 0.34 * bellPull, 3);
        }

        // Twin Sliding Watertight Iron Pearl Vault Hatch Doors fitted 1:1 into real HD arched cargo bulkhead doorway (hi-res x=950..1106, y=348..584)
        const hatchCx = 1028;
        const doorInnerL = 950;
        const doorInnerR = 1106;
        const doorTopY = 348;
        const doorH = 236;
        const doorHalfW = 78;
        const slideHiRes = Math.round(hatchSlide * 74);
        ctx.save();
        try {
          ctx.beginPath();
          ctx.rect(doorInnerL - 4, doorTopY - 4, doorInnerR - doorInnerL + 8, doorH + 8);
          ctx.clip();
          if (hatchSlide > 0.01) {
            rect(ctx, doorInnerL, doorTopY, doorInnerR - doorInnerL, doorH, '#0e7490');
            const vaultPulse = 0.8 + 0.2 * Math.sin(t * 4.4);
            drawLayeredGlow(ctx, hatchCx, doorTopY + 118, 66 * vaultPulse, 88 * vaultPulse, 103, 232, 249, 0.56 * hatchSlide, 4);
            fillPixelEllipse(ctx, hatchCx, doorTopY + 122, 24, 24, '#e0f2fe');
          }
          for (const [lx, isLeft] of [
            [doorInnerL - slideHiRes, true],
            [hatchCx + slideHiRes, false],
          ] as const) {
            drawBevelPanel(ctx, lx, doorTopY, doorHalfW, doorH, '#334155', '#080d16', 3);
            const seamEdgeX = isLeft ? lx + doorHalfW - 4 : lx;
            rect(ctx, seamEdgeX, doorTopY + 4, 4, doorH - 8, state.vaultUnlocked ? '#22d3ee' : '#64748b');
          }
        } finally {
          ctx.restore();
        }
        if (hatchSlide > 0.04) {
          const beamAlpha = hatchSlide * (0.84 + 0.16 * Math.sin(t * 3.8));
          fillPixelPolygon(
            ctx,
            [
              [doorInnerL + 8, doorTopY + 14],
              [doorInnerR - 8, doorTopY + 14],
              [doorInnerL - 220 * hatchSlide, 584],
              [doorInnerL - 320 * hatchSlide, 440],
            ],
            `rgba(34, 211, 238, ${(0.20 * beamAlpha).toFixed(3)})`
          );
        }

        // Taboo Trap ②: Red-Rusted Leaking Bilge Wheel Valve anchored onto real HD left coiled chains & wet deck (hi-res cx=396, cy=534 -> logical x=162..234, y=238..296)
        const valveCx = 396;
        const valveCy = 534;
        drawPixelEllipseRing(ctx, valveCx, valveCy, 20, 20, 4, '#7f1d1d');
        drawPixelLine(ctx, valveCx - 16, valveCy, valveCx + 16, valveCy, '#991b1b', 4);
        drawPixelLine(ctx, valveCx, valveCy - 16, valveCx, valveCy + 16, '#991b1b', 4);
        const valveDanger = !state.astrolabeAligned && clamp01(state.dawnProgress) < 0.7;
        if (valveDanger) {
          const vPulse = 0.65 + 0.35 * Math.sin(t * 4.2);
          drawLayeredGlow(ctx, valveCx, valveCy + 6, 48 * vPulse, 38 * vPulse, 185, 28, 28, 0.26, 3);
          for (let b = 0; b < 4; b++) {
            const bx = valveCx - 24 + b * 16 + Math.round(Math.sin(t * 4 + b) * 3);
            const by = 574 - Math.round((t * 16 + b * 9) % 18);
            drawPixelEllipseRing(ctx, bx, by, 3, 3, 1, 'rgba(34, 211, 238, 0.72)');
          }
        } else {
          drawPixelSparkleHiRes(ctx, valveCx, valveCy, 7, '#fde047');
        }
        break;
      }

      case 'compass_vault': {
        const lit =
          state.compassLit ||
          state.stageCue === 'compass_reunite' ||
          state.stageCue === 'dawn_departure';
        const pulse = 0.82 + 0.18 * Math.sin(t * 3.8);
        // Luminous Pearl Compass Altar Core floating directly above real HD stone altar (hi-res cx=640, cy=388)
        drawLayeredGlow(
          ctx,
          640,
          388,
          (lit ? 136 : 92) * pulse,
          (lit ? 114 : 82) * pulse,
          lit ? 253 : 103,
          lit ? 224 : 232,
          lit ? 112 : 249,
          lit ? 0.44 : 0.26,
          4
        );
        drawPixelEllipseRing(ctx, 640, 388, 34, 34, 3, lit ? '#fef08a' : '#67e8f9');
        for (let i = 0; i < 10; i++) {
          const ang = t * (lit ? 1.8 : 0.9) + (i * Math.PI * 2) / 10;
          const mx = Math.round(640 + Math.cos(ang) * (lit ? 96 : 64));
          const my = Math.round(388 + Math.sin(ang) * (lit ? 52 : 34));
          drawPixelSparkleHiRes(ctx, mx, my, i % 2 === 0 ? 4 : 3, lit ? '#fef08a' : '#a5f3fc');
        }
        break;
      }
    }

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Main Exported Renderer Entrypoint (640×360 Logical, Native 1280×720 Pixel Art)
// ============================================================================

export function renderGhostShipDeck(
  ctx: CanvasRenderingContext2D,
  rawState: GhostShipRenderState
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
  const safePlayerX = Number.isFinite(rawState.playerX) ? rawState.playerX : SHIP_W / 2;
  const safePlayerHopY = Number.isFinite(rawState.playerHopY) ? rawState.playerHopY : 0;
  const safeWalkTargetX =
    rawState.walkTargetX !== null && Number.isFinite(rawState.walkTargetX)
      ? rawState.walkTargetX
      : null;
  const safeActors = rawState.actors
    .filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y))
    .map((a) => (Number.isFinite(a.hopOffset) ? a : { ...a, hopOffset: 0 }));
  const state: GhostShipRenderState = {
    ...rawState,
    time: safeTime,
    playerX: safePlayerX,
    playerHopY: safePlayerHopY,
    walkTargetX: safeWalkTargetX,
    actors: safeActors,
    dawnProgress: clamp01(rawState.dawnProgress),
    sailGoldenUnfurl:
      rawState.sailGoldenUnfurl !== undefined ? clamp01(rawState.sailGoldenUnfurl) : undefined,
    bellPulled: rawState.bellPulled !== undefined ? clamp01(rawState.bellPulled) : undefined,
    vaultHatchSlide:
      rawState.vaultHatchSlide !== undefined ? clamp01(rawState.vaultHatchSlide) : undefined,
    horrorIntensity:
      rawState.horrorIntensity !== undefined ? clamp01(rawState.horrorIntensity) : undefined,
  };

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    let camApplied = false;
    let renderCompleted = false;
    try {
      camApplied = beginCinematicCameraTransform(ctx, state.cinematicCam, SHIP_W, SHIP_H);

      // 1. HD Instance Room Backdrop (+ Independent Live Mechanisms) OR Native 1280×720 Procedural Fallback
      const hdSceneId = GHOST_SHIP_HD_SCENE_IDS[state.deckId];
      const drewHdShip = drawHdInstanceBackdrop(ctx, hdSceneId, SHIP_W, SHIP_H, {
        dawnProgress: clamp01(state.dawnProgress),
      });
      if (drewHdShip) {
        drawGhostShipHdLiveMechanisms(ctx, state);
      } else {
        switch (state.deckId) {
          case 'quarterdeck':
            drawQuarterdeck(ctx, state);
            break;
          case 'captain_cabin':
            drawCaptainCabin(ctx, state);
            break;
          case 'chart_room':
            drawChartRoom(ctx, state);
            break;
          case 'cargo_hold':
            drawCargoHold(ctx, state);
            break;
          case 'compass_vault':
            drawCompassVault(ctx, state);
            break;
        }
      }

      // 1b. 16+ Gritty Horror Environmental Details (fades cleanly with 1 - dawnProgress)
      drawShipHorrorSceneDetails(ctx, state);

      // 2. Interconnected Deck Hatches (hidden cleanly during cutscenes)
      drawDeckHatches(ctx, state, drewHdShip);

      // 3. Click-to-walk floor ripple (aligned per-deck to HD unobstructed floorY)
      const floorY = getShipFloorY(state.deckId);
      const floorDelta = floorY - SHIP_FLOOR_Y;
      if (state.walkTargetX !== null) {
        drawWalkTargetBeacon(ctx, state.walkTargetX, state.time, floorY);
      }

      // 4. Glowing Nautical Clue & Crew Beacons (empty during cutscenes!)
      drawHotspotsAndBeacons(ctx, state);

      // 5. Y-Sorted Unified Town-Grade 72×96 Crew + Player Layer
      const timeMs = Math.max(0, state.time * 1000);
      type DepthEnt =
        | { kind: 'actor'; y: number; order: number; actor: GhostShipRenderActor }
        | { kind: 'player'; y: number; order: number };

      const shiftedActors = state.actors.map((actor) => ({
        ...actor,
        y: actor.y + floorDelta,
      }));
      const entities: DepthEnt[] = shiftedActors.map((actor, idx) => ({
        kind: 'actor',
        y: actor.y,
        order: idx,
        actor,
      }));
      entities.push({ kind: 'player', y: floorY, order: 10000 });
      entities.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.order - b.order));

      for (const ent of entities) {
        if (ent.kind === 'actor') {
          drawGhostShipNpc(ctx, ent.actor, state);
        } else {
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
              'rgba(254, 240, 138, 0.78)'
            );
          }

          const playerScale = 1.52;
          ctx.save();
          try {
            ctx.translate(Math.round(state.playerX), Math.round(floorY - state.playerHopY));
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

          // Cute glowing brass pearl sea-lantern held in night decks!
          if (state.deckId !== 'compass_vault') {
            const dir = state.facing === 'right' ? 1 : -1;
            const lx = Math.round(state.playerX + dir * Math.round(9 * playerScale));
            const ly = Math.round(floorY - state.playerHopY - Math.round(22 * playerScale));
            drawBevelPanel(ctx, lx - 3, ly - 3, 6, 8, '#b88d42', '#261808', 1);
            rect(ctx, lx - 1, ly - 1, 3, 4, '#a5f3fc');
            drawLayeredGlow(ctx, lx, ly + 1, 24, 20, 34, 211, 238, 0.26, 3);
          }
        }
      }

      // 6. Star-Tide Atmosphere & Sunrise Departure Rays
      drawShipAtmosphere(ctx, state);

      // 6B. Pixelcore 2D Scene Lighting, Swaying Oil Lanterns, Moonlit Mist Shafts & Ship Rigging Framing
      applyPixelcoreSceneLighting(ctx, SHIP_W, SHIP_H, state.time, buildGhostShipPixelcorePreset(state));

      // 7. Foreground Architectural Hull Curb
      drawForegroundHullRail(ctx, drewHdShip);

      // 7b. Progressive Abyssal Maritime Horror Atmospheric Grading Overlay (0 on Act 1 -> ramps to 0.88 -> fades to 0 on dawn)
      const dawn = clamp01(state.dawnProgress);
      const progressiveHorror = clamp01((state.horrorIntensity ?? 0) * (1 - dawn));
      if (progressiveHorror > 0.01) {
        renderHorrorAtmosphereOverlay(ctx, state.time, {
          dreadLevel: progressiveHorror * 0.68,
          tint: 'abyss',
          enableFlicker: progressiveHorror > 0.35,
        });
      }

      // 8. Unobstructed Emote Bubbles & Compact Crisp Nameplates
      for (const actor of shiftedActors) {
        drawGhostShipActorOverlay(ctx, actor, state.time);
      }
      drawPlayerNameplate(ctx, state);

      renderCompleted = true;
    } finally {
      if (renderCompleted) {
        endCinematicCameraTransform(ctx, state.cinematicCam, camApplied, SHIP_W, SHIP_H);
      } else if (camApplied) {
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }
}
