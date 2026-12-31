/**
 * 《赤枫百鬼夜行 · 红灯笼守则录》 Native 1280×720 Koi-Density Pixel Art Renderer
 *
 * Logical stage: 640×360 (caller applies 2× scale on 1280×720 physical canvas).
 * Scene environments, architecture, foliage, umbrellas, lanterns, fox shrines, and
 * mountaintop altar are rendered in true native 1280×720 integer pixel space via
 * `ctx.scale(0.5, 0.5)`, while all 5 Folklore NPCs render via the unified town-grade
 * 72×96 Koi-Density sprite engine (`mysteryCastSprites.ts`).
 *
 * Strictly zero canvas blur filters and zero vector box outlines — pure integer
 * pixel craft, Bayer 4×4 dithered night skies, curved Kawara roofs, stepped bevels,
 * concentric pixel halos, and cached offscreen dusk lighting.
 */

import type { CharacterConfig } from './character';
import {
  drawWorldCharacter,
  hash2d,
  px,
  rect,
  shadeHex,
} from './pixelRenderer';
import {
  disposeMysteryCastSpriteCache,
  drawMysteryCastSprite,
  type MysteryCastSpriteId,
} from './mysteryCastSprites';
import {
  disposeFoliageCache,
  drawCachedFoliageCanopy,
  drawCrispBambooLeafFan,
  drawGnarledBranch,
  drawShojiMapleLeafSilhouette,
} from './pixelFoliageEngine';
import type { StoryActorPose, StoryEmoteId } from './storyTheaterTypes';
import type {
  FolkloreSpeciesId,
  MapleSceneId,
  MapleStageCue,
} from './mapleParadeScript';
import {
  beginCinematicCameraTransform,
  endCinematicCameraTransform,
  type CinematicCameraState,
} from './cinematicCamera';
import {
  renderHorrorAtmosphereOverlay,
  renderHorrorSceneDetails,
  type HorrorSceneGrimeConfig,
} from './horrorTheaterEngine';
import {
  applyPixelcoreSceneLighting,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';
import { drawHdInstanceBackdrop, isHdSceneReady, type HdSceneId } from './hdSceneBackdrop';

const MAPLE_HD_SCENE_IDS: Record<MapleSceneId, HdSceneId> = {
  torii_steps: 'inst_maple_torii_steps',
  maple_teahouse: 'inst_maple_teahouse',
  umbrella_workshop: 'inst_maple_umbrella_workshop',
  bamboo_fox_shrine: 'inst_maple_bamboo_fox_shrine',
  moonlit_altar: 'inst_maple_moonlit_altar',
};

export const MAPLE_W = 640;
export const MAPLE_H = 360;
export const MAPLE_FLOOR_Y = 278;

/** Pixel-verified unobstructed floor baselines for all 5 1280×720 HD Maple Night Parade scenes */
const MAPLE_HD_FLOOR_Y: Record<MapleSceneId, number> = {
  torii_steps: 310,
  maple_teahouse: 312,
  umbrella_workshop: 312,
  bamboo_fox_shrine: 310,
  moonlit_altar: 306,
};

export function getMapleFloorY(sceneId: MapleSceneId): number {
  return isHdSceneReady(MAPLE_HD_SCENE_IDS[sceneId]) ? MAPLE_HD_FLOOR_Y[sceneId] : MAPLE_FLOOR_Y;
}

const HIRES_W = 1280;
const HIRES_H = 720;
const OUTLINE = '#160b18';

const SPECIES_TO_SPRITE: Record<FolkloreSpeciesId, MysteryCastSpriteId> = {
  red_fox_miko: 'fox_miko',
  tanuki_teller: 'tanuki_teller',
  black_cat_artisan: 'blackcat_craft',
  white_crane_flutist: 'crane_flutist',
  nine_tail_elder: 'ninetails_elder',
};

export interface MapleRenderActor {
  id: string;
  name: string;
  title: string;
  species: FolkloreSpeciesId;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose: StoryActorPose;
  emote: StoryEmoteId;
  walking: boolean;
  hopOffset: number;
  isSpeaking?: boolean;
  vx?: number;
  squashY?: number;
}

export interface MapleSpriteRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Exact 1:1 logical 640×360 bounding boxes matching every painted prop in the 1280×720 artwork.
 * Shared between `◆ 提示框` fitted corner brackets and 2D click hit-testing.
 */
export const MAPLE_PROP_RECTS: Readonly<Record<string, MapleSpriteRect>> = {
  // Scene 1: Hanging copper wind-chime under main crimson Torii crossbeam
  hs_wind_chime: { x: 146, y: 150, w: 72, h: 52 },
  // Scene 2: Left half of wooden teahouse counter & warm hojicha tea service
  hs_amber_tea: { x: 374, y: 214, w: 74, h: 66 },
  // Scene 2: Center of wooden teahouse counter & lantern tally ledger
  hs_lantern_count: { x: 454, y: 214, w: 76, h: 66 },
  // Scene 3: Central standing wooden easel & hero crimson-gold wagasa
  hs_red_umbrella: { x: 256, y: 180, w: 68, h: 98 },
  // Scene 4: Vermilion bamboo fox shrine veranda & emerald bamboo flute
  hs_flute_guide: { x: 164, y: 186, w: 92, h: 72 },
  // Scene 5: Central bronze spirit lantern cage atop granite pedestal
  hs_heart_lantern: { x: 288, y: 148, w: 64, h: 112 },
};

/** Exact 1:1 logical 640×360 bounding boxes for interactive environmental mechanisms & portals (HD calibrated). */
export const MAPLE_MECHANISM_RECTS = {
  // Scene 1: Taboo Trap ① — Eerie pale-cyan 100th shadowless ghost lantern hanging low on far-left Torii post
  taboo100thLantern: { x: 102, y: 184, w: 28, h: 42 } as MapleSpriteRect,
  // Scene 1: Bonus Folklore Puzzle — Four-Element Talisman Stone Pedestal on right shrine pillar
  talismanSealStone: { x: 514, y: 196, w: 40, h: 62 } as MapleSpriteRect,
  // Scene 2: Taboo Trap ② — Isolated shadowless white porcelain teacup on far-right end of wooden tea counter
  tabooShadowlessCup: { x: 534, y: 214, w: 38, h: 44 } as MapleSpriteRect,
  // Scene 4: Real HD stone fox komainu statue & bronze-bell switch on right courtyard
  leftFoxSwitch: { x: 444, y: 184, w: 54, h: 102 } as MapleSpriteRect,
  // Scene 4: Rising golden moon-cloud stone steps & portal on far right (clear of stone fox statue!)
  moonStepsPortal: { x: 522, y: 164, w: 108, h: 124 } as MapleSpriteRect,
  // Left & Right carved shrine archway portals
  leftDoor: { x: 5, y: 137, w: 42, h: 123 } as MapleSpriteRect,
  rightDoor: { x: 593, y: 137, w: 42, h: 123 } as MapleSpriteRect,
} as const;

/** Exact 1:1 logical 640×360 bounding box for a unified 72×96 NPC sprite rendered at scale 1.5. */
export function getMapleActorSpriteRect(actorX: number, actorY: number): MapleSpriteRect {
  return {
    x: Math.round(actorX - 24),
    y: Math.round(actorY - 74),
    w: 48,
    h: 74,
  };
}

export interface MapleRenderHotspot {
  id: string;
  kind: 'rule' | 'folk' | 'mech' | 'taboo';
  x: number;
  y: number;
  w: number;
  h: number;
  emoji: string;
  label: string;
  completed: boolean;
}

export interface MapleDoorIndicator {
  side: 'left' | 'right';
  label: string;
  highlight?: boolean;
  locked?: boolean;
}

export interface MapleRenderState {
  sceneId: MapleSceneId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  character: CharacterConfig;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  hasRedUmbrella: boolean;
  actors: MapleRenderActor[];
  /** Empty during cutscenes so floating speech bubbles remain 100% unobstructed */
  hotspots: MapleRenderHotspot[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  doors: MapleDoorIndicator[];
  altarUnlocked: boolean;
  mainLanternLit: boolean;
  stageCue: MapleStageCue;
  paradeProgress: number; // 0..1
  cinematicCam?: CinematicCameraState;
  /** 0..1 interactive stone fox bronze-bell mechanism in bamboo_fox_shrine */
  foxStatueTurned?: number;
  /** 0..1 step-by-step rising golden moon-cloud steps in bamboo_fox_shrine */
  moonStepsRise?: number;
  /** 0..1 expanding crimson-gold spirit flame aura & sky-lantern surge on moonlit_altar */
  lanternBloom?: number;
  /** 0..1 animated unfurl & glowing inspection state of the Teahouse lantern tally scroll */
  scrollUnfurled?: number;
  /** 0..1 animated flip/reveal into inspected glowing state of the Umbrella Workshop hero wagasa */
  wagasaInspected?: number;
  /** Toggleable hint overlay (default false): when false, no glowing beacons/brackets over clues & mechanisms */
  showHints?: boolean;
  /** Number of clues/rules discovered so far (0 at start = peaceful warm autumn lantern festival!) */
  cluesFound?: number;
  /** 0..1 live Oumagatoki (逢魔里世界) shift level from otherworldShiftEngine */
  otherworldLevel?: number;
  /** Optional explicit Oumagatoki (里世界) flag synced with otherworldLevel */
  otherworldActive?: boolean;
  /** Whether the Scene 1 Four-Element Talisman Seal bonus puzzle (`maple_talisman_seal`) is solved */
  talismanSealSolved?: boolean;
}

// ============================================================================
// Cached Offscreen Canvases (Zero Per-Frame Allocation)
// ============================================================================

let cachedMapleMask: HTMLCanvasElement | null = null;
function getMapleMaskCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedMapleMask || cachedMapleMask.width <= 0 || cachedMapleMask.height <= 0) {
    cachedMapleMask = document.createElement('canvas');
    cachedMapleMask.width = MAPLE_W;
    cachedMapleMask.height = MAPLE_H;
  }
  return cachedMapleMask.width > 0 && cachedMapleMask.height > 0 ? cachedMapleMask : null;
}

const cachedSkyMap = new Map<string, HTMLCanvasElement>();
const CACHED_SKY_MAP_MAX = 4;

function releaseCachedSkyMap(): void {
  if (cachedSkyMap.size === 0) return;
  for (const canvas of cachedSkyMap.values()) {
    canvas.width = 0;
    canvas.height = 0;
  }
  cachedSkyMap.clear();
}

/** Release cached offscreen lighting mask and Bayer sky canvases to reclaim VRAM on unmount. */
export function disposeMapleParadeRendererCaches(): void {
  if (cachedMapleMask) {
    cachedMapleMask.width = 0;
    cachedMapleMask.height = 0;
    cachedMapleMask = null;
  }
  releaseCachedSkyMap();
  disposeFoliageCache();
  disposeMysteryCastSpriteCache();
}

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function getCachedBayerSky(
  key: string,
  w: number,
  h: number,
  stops: readonly string[]
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  const hit = cachedSkyMap.get(key);
  if (hit && hit.width > 0 && hit.height > 0) return hit;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const sctx = canvas.getContext('2d');
  if (!sctx) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  sctx.imageSmoothingEnabled = false;

  const segCount = Math.max(1, stops.length - 1);
  const segH = h / segCount;

  // Crisp 2×2 physical pixel Bayer 4×4 dithered sky bands
  for (let y = 0; y < h; y += 2) {
    const segIdx = Math.min(segCount - 1, Math.floor(y / segH));
    const localU = (y - segIdx * segH) / segH;
    const colA = stops[segIdx]!;
    const colB = stops[segIdx + 1]!;

    if (localU <= 0.08) {
      sctx.fillStyle = colA;
      sctx.fillRect(0, y, w, 2);
      continue;
    }
    if (localU >= 0.92) {
      sctx.fillStyle = colB;
      sctx.fillRect(0, y, w, 2);
      continue;
    }

    const ratio = (localU - 0.08) / 0.84;
    const bRow = BAYER4[(y >> 1) & 3]!;
    // Fill base color across the scanline first, then overlay dithered pixels
    sctx.fillStyle = colA;
    sctx.fillRect(0, y, w, 2);
    sctx.fillStyle = colB;
    for (let x = 0; x < w; x += 2) {
      const thresh = (bRow[(x >> 1) & 3]! + 0.5) / 16;
      if (ratio > thresh) {
        sctx.fillRect(x, y, 2, 2);
      }
    }
  }

  if (cachedSkyMap.size >= CACHED_SKY_MAP_MAX) {
    const oldestKey = cachedSkyMap.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = cachedSkyMap.get(oldestKey);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
      cachedSkyMap.delete(oldestKey);
    }
  }
  cachedSkyMap.set(key, canvas);
  return canvas.width > 0 && canvas.height > 0 ? canvas : null;
}

// ============================================================================
// Native 1280×720 Koi-Density Integer Pixel Art Primitives
// ============================================================================

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 100;
}

function hline(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  color: string
): void {
  const ix1 = Math.round(Math.min(x1, x2));
  const ix2 = Math.round(Math.max(x1, x2));
  ctx.fillStyle = color;
  ctx.fillRect(ix1, Math.round(y), ix2 - ix1 + 1, 1);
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
  const ry2 = iry * iry + 0.3;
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
  color: string,
  thickness = 1
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.max(2, Math.round(rx));
  const iry = Math.max(2, Math.round(ry));
  const steps = Math.max(24, Math.round((irx + iry) * 2.4));
  ctx.fillStyle = color;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const px0 = Math.round(icx + Math.cos(a) * irx);
    const py0 = Math.round(icy + Math.sin(a) * iry);
    ctx.fillRect(px0, py0, thickness, thickness);
  }
}

function fillRoundedPixelRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const rr = Math.max(0, Math.min(Math.round(r), Math.floor(Math.min(rw, rh) / 2)));
  ctx.fillStyle = color;
  if (rr <= 0) {
    ctx.fillRect(rx, ry, rw, rh);
    return;
  }
  ctx.fillRect(rx + rr, ry, rw - rr * 2, rh);
  ctx.fillRect(rx, ry + rr, rw, rh - rr * 2);
  for (let dy = 0; dy < rr; dy++) {
    const dx = Math.ceil(rr - Math.sqrt(rr * rr - (rr - dy - 0.5) * (rr - dy - 0.5)));
    ctx.fillRect(rx + dx, ry + dy, rw - dx * 2, 1);
    ctx.fillRect(rx + dx, ry + rh - 1 - dy, rw - dx * 2, 1);
  }
}

function drawBevelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = '#1c1014',
  border = 2
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const hi = shadeHex(base, 0.22);
  const sh = shadeHex(base, -0.25);
  ctx.fillStyle = outline;
  ctx.fillRect(rx, ry, rw, rh);
  if (rw > border * 2 && rh > border * 2) {
    ctx.fillStyle = base;
    ctx.fillRect(rx + border, ry + border, rw - border * 2, rh - border * 2);
    ctx.fillStyle = hi;
    ctx.fillRect(rx + border, ry + border, rw - border * 2, Math.min(2, border));
    ctx.fillRect(rx + border, ry + border, Math.min(2, border), rh - border * 2 - 2);
    ctx.fillStyle = sh;
    ctx.fillRect(
      rx + border,
      ry + rh - border - Math.min(2, border),
      rw - border * 2,
      Math.min(2, border)
    );
    ctx.fillRect(
      rx + rw - border - Math.min(2, border),
      ry + border + 2,
      Math.min(2, border),
      rh - border * 2 - 2
    );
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

function drawPixelGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  hexColor: string,
  maxAlpha = 0.28,
  rings = 4
): void {
  ctx.save();
  try {
    for (let i = rings; i >= 1; i--) {
      const frac = i / rings;
      ctx.globalAlpha = clamp01(maxAlpha * (1 - frac * 0.62) * (1.85 / rings));
      fillPixelEllipse(ctx, cx, cy, Math.max(2, Math.round(rx * frac)), Math.max(2, Math.round(ry * frac)), hexColor);
    }
  } finally {
    ctx.restore();
  }
}

function drawLayeredMaskHole(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  maxAlpha: number,
  steps = 4
): void {
  for (let i = steps; i >= 1; i--) {
    const frac = i / steps;
    const alpha = clamp01((maxAlpha / steps) * (1.3 - frac * 0.52));
    fillPixelEllipse(
      ctx,
      cx,
      cy,
      Math.max(2, Math.round(rx * frac)),
      Math.max(2, Math.round(ry * frac)),
      `rgba(0,0,0,${alpha.toFixed(3)})`
    );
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

function roundedPixelRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = OUTLINE,
  highlight?: string,
  shade?: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = outline;
  ctx.fillRect(rx, ry - 1, rw, rh + 2);
  ctx.fillRect(rx - 1, ry, rw + 2, rh);
  ctx.fillStyle = fill;
  ctx.fillRect(rx, ry, rw, rh);
  if (highlight && rw >= 4 && rh >= 4) {
    ctx.fillStyle = highlight;
    ctx.fillRect(rx + 1, ry, rw - 2, 1);
  }
  if (shade && rw >= 4 && rh >= 5) {
    ctx.fillStyle = shade;
    ctx.fillRect(rx + 1, ry + rh - 2, rw - 2, 2);
  }
}

// ============================================================================
// Native 1280×720 Architectural & Nature Craft Modules
// ============================================================================

function drawHiResWoodPlanks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline: string,
  vertical: boolean,
  plankSize: number,
  seed: number
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const seamCol = shadeHex(base, -0.36);
  const hiCol = shadeHex(base, 0.16);
  const grainCol = shadeHex(base, -0.14);

  rect(ctx, rx, ry, rw, rh, outline);
  if (vertical) {
    for (let px0 = rx + 2; px0 < rx + rw - 2; px0 += plankSize) {
      const pw = Math.min(plankSize, rx + rw - 2 - px0);
      if (pw <= 1) break;
      const idx = Math.floor((px0 - rx) / plankSize);
      const toneShift = (hash2d(idx, seed) - 0.5) * 0.16;
      const pCol = shadeHex(base, toneShift);
      rect(ctx, px0, ry + 2, pw, rh - 4, pCol);
      rect(ctx, px0, ry + 2, 2, rh - 4, shadeHex(pCol, 0.13));
      if (pw > 3) rect(ctx, px0 + pw - 2, ry + 2, 2, rh - 4, seamCol);
      for (let g = 0; g < 3; g++) {
        const gy = ry + 8 + Math.floor(hash2d(idx * 7 + g, seed + 11) * Math.max(6, rh - 24));
        const gl = 10 + Math.floor(hash2d(idx * 3 + g, seed + 23) * 20);
        const gx = px0 + 3 + Math.floor(hash2d(idx + g, seed + 37) * Math.max(1, pw - 6));
        rect(ctx, gx, gy, 1, Math.min(gl, ry + rh - 4 - gy), grainCol);
      }
      px(ctx, px0 + Math.floor(pw / 2), ry + 7, seamCol);
      px(ctx, px0 + Math.floor(pw / 2), ry + rh - 8, seamCol);
    }
  } else {
    for (let py0 = ry + 2; py0 < ry + rh - 2; py0 += plankSize) {
      const ph = Math.min(plankSize, ry + rh - 2 - py0);
      if (ph <= 1) break;
      const idx = Math.floor((py0 - ry) / plankSize);
      const toneShift = (hash2d(seed, idx) - 0.5) * 0.16;
      const pCol = shadeHex(base, toneShift);
      rect(ctx, rx + 2, py0, rw - 4, ph, pCol);
      rect(ctx, rx + 2, py0, rw - 4, 2, hiCol);
      if (ph > 4) rect(ctx, rx + 2, py0 + ph - 2, rw - 4, 2, seamCol);
      for (let g = 0; g < 6; g++) {
        const gx = rx + 10 + Math.floor(hash2d(g * 13 + idx, seed + 17) * Math.max(12, rw - 40));
        const gl = 14 + Math.floor(hash2d(g * 5 + idx, seed + 41) * 32);
        const gy = py0 + 3 + Math.floor(hash2d(g + idx, seed + 53) * Math.max(1, ph - 6));
        rect(ctx, gx, gy, Math.min(gl, rx + rw - 4 - gx), 1, grainCol);
      }
      // Plank butt joint + nail pips
      const jointX = rx + 24 + ((idx * 157 + seed * 31) % Math.max(40, rw - 48));
      rect(ctx, jointX, py0 + 2, 2, Math.max(1, ph - 4), seamCol);
      px(ctx, jointX - 3, py0 + Math.floor(ph * 0.45), seamCol);
      px(ctx, jointX + 4, py0 + Math.floor(ph * 0.45), seamCol);
    }
  }
}

function drawHiResStoneFlagstones(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  mortar: string,
  stoneW: number,
  stoneH: number,
  seed: number,
  addMoss = true
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  rect(ctx, rx, ry, rw, rh, mortar);

  let row = 0;
  for (let sy = ry + 2; sy < ry + rh - 2; sy += stoneH) {
    const sh = Math.min(stoneH - 2, ry + rh - 2 - sy);
    if (sh <= 2) break;
    const offset = row % 2 === 0 ? 0 : Math.floor(stoneW * 0.5);
    let sx = rx + 2 - offset;
    let col = 0;
    while (sx < rx + rw - 2) {
      const jitterW = Math.round((hash2d(col + seed, row * 3) - 0.5) * 14);
      const cw = Math.max(16, stoneW + jitterW);
      const drawX = Math.max(rx + 2, sx);
      const drawRight = Math.min(rx + rw - 2, sx + cw - 2);
      const drawW = drawRight - drawX;
      if (drawW > 5) {
        const n = hash2d(col * 11 + seed, row * 17 + 3);
        const sCol = shadeHex(base, (n - 0.5) * 0.22);
        const hi = shadeHex(sCol, 0.2);
        const shCol = shadeHex(sCol, -0.24);
        rect(ctx, drawX, sy, drawW, sh, sCol);
        rect(ctx, drawX + 2, sy, Math.max(1, drawW - 4), 2, hi);
        rect(ctx, drawX, sy + 2, 2, Math.max(1, sh - 4), hi);
        rect(ctx, drawX + 2, sy + sh - 2, Math.max(1, drawW - 4), 2, shCol);
        rect(ctx, drawX + drawW - 2, sy + 2, 2, Math.max(1, sh - 4), shCol);
        // Subtle weathered stone speckles
        if (n > 0.55) {
          rect(ctx, drawX + 6, sy + Math.floor(sh * 0.5), 4, 2, shCol);
        }
        if (addMoss && n > 0.72) {
          rect(ctx, drawX + 2, sy + sh - 2, Math.min(12, drawW - 4), 3, '#3f6d37');
          rect(ctx, drawX + 4, sy + sh - 3, Math.min(6, drawW - 6), 2, '#65a34e');
        }
      }
      sx += cw;
      col++;
    }
    row++;
  }
}

function drawHiResKawaraRoof(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  bottomY: number,
  topHalfW: number,
  botHalfW: number,
  tileColA: string,
  tileColB: string,
  outline: string,
  ridgeCol: string,
  seed: number,
  eaveFlare = 14
): void {
  const totalH = Math.max(10, Math.round(bottomY - topY));
  const rowH = 9;
  const rows = Math.max(2, Math.ceil(totalH / rowH));

  // Sweeping outer dark silhouette
  for (let dy = 0; dy <= totalH + 2; dy++) {
    const u = dy / Math.max(1, totalH);
    const curve = u * u * eaveFlare;
    const hw = Math.round(topHalfW + (botHalfW - topHalfW) * u + curve);
    rect(ctx, Math.round(cx - hw - 3), Math.round(topY + dy - 1), hw * 2 + 6, 2, outline);
  }

  // Individual overlapped curved clay kawara tiles row by row
  for (let r = 0; r < rows; r++) {
    const ry = Math.round(topY + r * rowH);
    const rh = Math.min(rowH, Math.round(bottomY - ry));
    if (rh <= 1) break;
    const u = (ry - topY + rh * 0.5) / Math.max(1, totalH);
    const curve = u * u * eaveFlare;
    const hw = Math.round(topHalfW + (botHalfW - topHalfW) * u + curve);
    const xLeft = Math.round(cx - hw);
    const xRight = Math.round(cx + hw);
    const tileW = 12;
    const isBottomRow = r === rows - 1;

    for (let tx = xLeft; tx < xRight; tx += tileW) {
      const tw = Math.min(tileW - 1, xRight - tx);
      if (tw <= 2) continue;
      const hVal = hash2d(tx + seed, r * 13 + 7);
      const base = (r + Math.floor((tx - xLeft) / tileW)) % 2 === 0 ? tileColA : tileColB;
      const tCol = shadeHex(base, (hVal - 0.5) * 0.14);
      const hi = shadeHex(tCol, 0.26);
      const sh = shadeHex(tCol, -0.32);

      rect(ctx, tx, ry, tw, rh, tCol);
      rect(ctx, tx + 1, ry, Math.max(2, Math.floor(tw * 0.36)), rh - 1, hi);
      rect(ctx, tx + tw - 1, ry, 1, rh, sh);
      rect(ctx, tx, ry + rh - 2, tw, 2, sh);
      if (isBottomRow && tw >= 5) {
        fillPixelEllipse(ctx, tx + Math.floor(tw / 2), ry + rh, 3, 2, outline);
        fillPixelEllipse(ctx, tx + Math.floor(tw / 2), ry + rh - 1, 2, 2, shadeHex(tCol, 0.2));
        px(ctx, tx + Math.floor(tw / 2), ry + rh - 1, ridgeCol);
      }
    }
  }

  // Upturned wing tips at both eaves corners
  for (const side of [-1, 1]) {
    const ex = Math.round(cx + side * (botHalfW + eaveFlare));
    const ey = Math.round(bottomY - 3);
    rect(ctx, ex + (side < 0 ? -9 : 0), ey - 5, 9, 6, outline);
    rect(ctx, ex + (side < 0 ? -7 : 1), ey - 4, 6, 4, shadeHex(tileColA, 0.22));
    rect(ctx, ex + (side < 0 ? -7 : 5), ey - 5, 2, 2, ridgeCol);
  }

  // Ornate top ridge beam (mune) & golden end finials (onigawara)
  const rx = Math.round(cx - topHalfW - 4);
  const rw = Math.round(topHalfW * 2 + 8);
  drawBevelPanel(ctx, rx, Math.round(topY - 6), rw, 9, shadeHex(tileColA, -0.14), outline, 2);
  rect(ctx, rx + 4, Math.round(topY - 4), rw - 8, 2, ridgeCol);
  drawBevelPanel(ctx, rx - 5, Math.round(topY - 11), 10, 14, shadeHex(tileColA, 0.08), outline, 2);
  rect(ctx, rx - 3, Math.round(topY - 9), 6, 4, ridgeCol);
  drawBevelPanel(ctx, rx + rw - 5, Math.round(topY - 11), 10, 14, shadeHex(tileColA, 0.08), outline, 2);
  rect(ctx, rx + rw - 3, Math.round(topY - 9), 6, 4, ridgeCol);
}

function drawHiResMapleLeaf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  hiColor: string,
  size = 2,
  tilt = 0
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const s = Math.max(1, Math.round(size));
  const dx = tilt > 0.25 ? 1 : tilt < -0.25 ? -1 : 0;
  // Crisp 5-lobe pixel maple leaf
  rect(ctx, x - 2 * s, y, 5 * s, s, color);
  rect(ctx, x - s + dx, y - 2 * s, 3 * s, 4 * s, color);
  rect(ctx, x + dx, y - 3 * s, s, 5 * s, color);
  rect(ctx, x - s, y - s, 2 * s, s, hiColor);
  px(ctx, x + dx, y - 2 * s, hiColor);
  rect(ctx, x - dx, y + 2 * s, Math.max(1, Math.floor(s * 0.6)), s, '#451a03');
}

function drawHiResMapleCanopy(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  cDeep: string,
  cShadow: string,
  cMid: string,
  cLight: string,
  cSpec: string,
  seed: number,
  outline = '#24070a',
  branchOrigin?: { ox: number; oy: number }
): void {
  drawCachedFoliageCanopy(ctx, {
    cx,
    cy,
    rx,
    ry,
    style: 'maple',
    palette: {
      deep: cDeep,
      shadow: cShadow,
      mid: cMid,
      light: cLight,
      spec: cSpec,
      outline,
    },
    seed,
    showBranches: true,
    branchOrigin,
    barkColor: '#4a2119',
    skyPeepholes: rx >= 54,
    edgeLeaves: true,
  });
}

function drawHiResChochinLantern(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  w: number,
  h: number,
  t: number,
  opts: {
    bodyCol?: string;
    coreCol?: string;
    haloHex?: string;
    cordLen?: number;
    swayAmp?: number;
    glow?: boolean;
    tassel?: boolean;
  } = {}
): void {
  const bodyCol = opts.bodyCol ?? '#dc2626';
  const coreCol = opts.coreCol ?? '#fb923c';
  const haloHex = opts.haloHex ?? '#ef4444';
  const cordLen = opts.cordLen ?? 18;
  const swayAmp = opts.swayAmp ?? 3.6;
  const glow = opts.glow ?? true;
  const tassel = opts.tassel ?? true;

  const sway = Math.round(Math.sin(t * 2.3 + cx * 0.045) * swayAmp);
  const x = Math.round(cx + sway);
  const y = Math.round(topY);
  const hw = Math.round(w / 2);

  if (cordLen > 0) {
    drawPixelLine(ctx, Math.round(cx), y - cordLen, x, y, '#1c121e', 2);
  }

  if (glow) {
    const fl = 0.88 + 0.12 * Math.sin(t * 6.2 + cx * 0.08);
    drawPixelGlow(ctx, x, y + h * 0.5, w * 2.8 * fl, h * 2.0 * fl, haloHex, 0.34 * fl, 4);
    drawPixelGlow(ctx, x, y + h * 0.5, w * 1.45 * fl, h * 1.15 * fl, '#fef08a', 0.28 * fl, 3);
  }

  // Top & bottom black lacquer collar caps
  drawBevelPanel(ctx, x - Math.max(4, hw - 2), y - 3, Math.max(8, w - 4), 5, '#271e2c', '#0e0810', 1);
  drawBevelPanel(ctx, x - Math.max(4, hw - 2), y + h - 2, Math.max(8, w - 4), 5, '#271e2c', '#0e0810', 1);

  // Sculpted ribbed paper body
  fillRoundedPixelRect(ctx, x - hw - 2, y + 1, w + 4, h - 2, Math.min(6, hw), '#24080c');
  fillRoundedPixelRect(ctx, x - hw, y + 3, w, h - 6, Math.min(5, hw - 1), bodyCol);
  // Warm paper shoulder sheen
  rect(ctx, x - hw + 2, y + 4, Math.max(2, w - 4), 2, shadeHex(bodyCol, 0.32));

  // Incandescent candlelit paper core
  fillRoundedPixelRect(
    ctx,
    x - Math.max(3, hw - 4),
    y + 6,
    Math.max(6, w - 8),
    Math.max(6, h - 12),
    3,
    coreCol
  );
  fillRoundedPixelRect(
    ctx,
    x - Math.max(2, hw - 6),
    y + Math.floor(h * 0.32),
    Math.max(4, w - 12),
    Math.max(4, Math.floor(h * 0.36)),
    2,
    '#fef08a'
  );
  rect(ctx, x - 1, y + Math.floor(h * 0.4), 2, Math.max(2, Math.floor(h * 0.2)), '#ffffff');

  // Horizontal bamboo paper ribs
  const ribCol = shadeHex(bodyCol, -0.36);
  for (let ry = y + 8; ry < y + h - 6; ry += 5) {
    hline(ctx, x - hw + 1, x + hw - 1, ry, ribCol);
  }

  // Golden silk tassel
  if (tassel) {
    rect(ctx, x - 1, y + h + 3, 2, Math.max(7, Math.round(h * 0.32)), '#f59e0b');
    rect(ctx, x - 2, y + h + 5, 4, 2, '#dc2626');
    rect(ctx, x - 1, y + h + Math.max(8, Math.round(h * 0.34)), 2, 3, '#fde047');
  }
}

function drawHiResStoneToro(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  scale: number,
  t: number,
  seed: number
): void {
  const x = Math.round(cx);
  const y = Math.round(groundY);
  const s = scale;
  const flicker = 0.88 + 0.12 * Math.sin(t * 4.6 + seed);
  const stBase = '#5b5668';
  const stHi = shadeHex(stBase, 0.28);
  const stSh = shadeHex(stBase, -0.28);
  const out = '#18141e';

  // Ground contact shadow + warm amber stone light pool
  ctx.save();
  try {
    ctx.globalAlpha = 0.34;
    fillPixelEllipse(ctx, x + 2, y + 3, Math.round(24 * s), Math.round(6 * s), '#0e0812');
  } finally {
    ctx.restore();
  }
  drawPixelGlow(ctx, x, y + 4, Math.round(52 * s), Math.round(14 * s), '#f59e0b', 0.2 * flicker, 3);

  // Stepped carved granite plinth (kiso)
  drawBevelPanel(
    ctx,
    x - Math.round(17 * s),
    y - Math.round(11 * s),
    Math.round(34 * s),
    Math.round(12 * s),
    stBase,
    out,
    2
  );
  rect(ctx, x - Math.round(14 * s), y - Math.round(4 * s), Math.round(9 * s), 3, '#3f6d37');
  rect(ctx, x + Math.round(6 * s), y - Math.round(11 * s), Math.round(7 * s), 2, '#65a34e');

  // Cylindrical stone column (sao)
  const postW = Math.round(15 * s);
  const postH = Math.round(36 * s);
  drawBevelPanel(
    ctx,
    x - Math.floor(postW / 2),
    y - Math.round(11 * s) - postH,
    postW,
    postH + 2,
    stBase,
    out,
    2
  );
  rect(ctx, x - Math.floor(postW / 2) + 3, y - Math.round(8 * s) - postH, 3, postH - 6, stHi);

  // Flared carved lotus platform (chudai)
  const midY = y - Math.round(11 * s) - postH;
  drawBevelPanel(
    ctx,
    x - Math.round(18 * s),
    midY - Math.round(9 * s),
    Math.round(36 * s),
    Math.round(10 * s),
    stBase,
    out,
    2
  );

  // Firebox chamber (hibukuro) with glowing paper-lattice window
  const boxH = Math.round(22 * s);
  const boxW = Math.round(24 * s);
  const boxY = midY - Math.round(9 * s) - boxH;
  rect(ctx, x - Math.floor(boxW / 2) - 2, boxY, boxW + 4, boxH, out);
  rect(ctx, x - Math.floor(boxW / 2), boxY + 2, boxW, boxH - 4, '#f97316');
  rect(
    ctx,
    x - Math.floor(boxW / 2) + 3,
    boxY + 4,
    boxW - 6,
    boxH - 8,
    flicker > 0.92 ? '#fffbeb' : '#fef08a'
  );
  // Carved stone mullions & center lattice bar
  rect(ctx, x - Math.floor(boxW / 2), boxY, 4, boxH, stBase);
  rect(ctx, x + Math.floor(boxW / 2) - 4, boxY, 4, boxH, stSh);
  rect(ctx, x - 1, boxY + 3, 2, boxH - 6, stSh);
  rect(ctx, x - Math.floor(boxW / 2) + 3, boxY + Math.floor(boxH / 2), boxW - 6, 2, stSh);

  // Upturned stone pagoda roof cap (kasa) & lotus bud finial (hoju)
  const capH = Math.round(13 * s);
  const capY = boxY - capH + 1;
  for (let dy = 0; dy < capH; dy++) {
    const frac = dy / Math.max(1, capH - 1);
    const hw = Math.round((8 + frac * 17) * s);
    rect(ctx, x - hw - 2, capY + dy, hw * 2 + 4, 1, out);
    rect(ctx, x - hw, capY + dy, hw * 2, 1, dy < 4 ? stHi : dy > capH - 4 ? stSh : stBase);
  }
  // Moss & fallen red maple leaf perched on lantern roof
  rect(ctx, x - Math.round(15 * s), capY + Math.round(7 * s), Math.round(8 * s), 3, '#65a34e');
  drawHiResMapleLeaf(ctx, x + Math.round(11 * s), capY + Math.round(6 * s), '#ef4444', '#fca5a5', 1);

  // Hoju jewel finial
  drawBevelPanel(ctx, x - 5, capY - 7, 10, 8, stHi, out, 1);
  rect(ctx, x - 2, capY - 10, 4, 4, out);
  rect(ctx, x - 1, capY - 9, 2, 2, '#cbd5e1');

  // Warm concentric pixel firefly halo around firebox
  drawPixelGlow(ctx, x, boxY + boxH * 0.5, Math.round(54 * s * flicker), Math.round(44 * s * flicker), '#fb923c', 0.34 * flicker, 4);
  drawPixelGlow(ctx, x, boxY + boxH * 0.5, Math.round(28 * s * flicker), Math.round(24 * s * flicker), '#fef08a', 0.28 * flicker, 3);
}

function drawHiResStoneFoxKomainu(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  facing: 'left' | 'right',
  scale = 1,
  opts?: { glow?: number; time?: number; hasBellSwitch?: boolean }
): void {
  const glow = clamp01(opts?.glow ?? 0);
  const t = opts?.time ?? 0;
  const hasBellSwitch = Boolean(opts?.hasBellSwitch);
  const dir = facing === 'right' ? 1 : -1;
  // Subtle physical stone turn shift when the bronze-bell mechanism engages
  const turnShift = hasBellSwitch ? Math.round(glow * 3 * dir) : 0;
  const x = Math.round(cx + turnShift);
  const y = Math.round(groundY);
  const s = scale;
  const st = '#635f73';
  const hi = '#8c879e';
  const sh = '#3e3a4c';
  const out = '#16131f';

  // Mossy stepped stone pedestal (stays anchored at cx while fox statue turns atop it)
  const pxBase = Math.round(cx);
  drawBevelPanel(
    ctx,
    pxBase - Math.round(20 * s),
    y - Math.round(16 * s),
    Math.round(40 * s),
    Math.round(16 * s),
    '#4d495b',
    out,
    2
  );
  rect(ctx, pxBase - Math.round(17 * s), y - Math.round(14 * s), Math.round(34 * s), 2, '#7d788f');
  rect(ctx, pxBase - Math.round(16 * s), y - Math.round(4 * s), Math.round(10 * s), 3, '#4d7c3f');

  // Carved bronze rotating pedestal ring & visibly depressed stone push-button
  if (hasBellSwitch || glow > 0.02) {
    const ringW = Math.round(34 * s);
    const ringX = pxBase - Math.floor(ringW / 2);
    const ringY = y - Math.round(16 * s);
    const seamCol = glow > 0.05 ? '#fbbf24' : '#92400e';
    // Rotating bronze collar track around top of pedestal
    rect(ctx, ringX, ringY - 1, ringW, 4, '#291206');
    rect(ctx, ringX + 1, ringY, ringW - 2, 2, seamCol);
    // Moving carved bronze notches showing physical pedestal ring rotation (0 -> 1 + gentle active turn)
    const rotTravel = glow * 26 + (glow > 0.05 ? Math.sin(t * 2.2) * 3 : 0);
    for (let k = 0; k < 4; k++) {
      const notchRel = ((k * 8 + Math.round(rotTravel)) % Math.max(8, ringW - 4));
      rect(ctx, ringX + 2 + notchRel, ringY - 1, 3, 4, glow > 0.05 ? '#fef08a' : '#d97706');
    }
    if (glow > 0.05) {
      rect(ctx, pxBase - Math.round(12 * s), y - Math.round(15 * s), Math.round(24 * s), 2, '#fef08a');
      drawPixelGlow(
        ctx,
        pxBase,
        y - Math.round(14 * s),
        Math.round(34 * s),
        Math.round(12 * s),
        '#fbbf24',
        0.38 * glow,
        3
      );
    }
    if (hasBellSwitch) {
      // Recessed stone-button socket + physically depressing stone/bronze push-button on front of plinth
      const socketX = pxBase - 8;
      const socketY = y - Math.round(11 * s);
      rect(ctx, socketX, socketY, 16, 10, '#120b14');
      rect(ctx, socketX + 1, socketY + 1, 14, 8, '#291206');
      // Button physically depresses inward & downward as glow transitions 0 -> 1
      const depressPx = Math.round(glow * 3);
      const btnH = Math.max(4, 7 - depressPx);
      const btnY = socketY + 1 + depressPx;
      if (glow > 0.05) {
        // Molten-gold rune light seeping from the depressed stone button seam
        rect(ctx, socketX + 1, socketY + 1, 14, 2, '#fde047');
      }
      rect(ctx, socketX + 2, btnY, 12, btnH, glow > 0.05 ? '#f59e0b' : '#94a3b8');
      rect(ctx, socketX + 3, btnY, 10, Math.max(1, btnH - 2), glow > 0.05 ? '#fef08a' : '#cbd5e1');
      if (glow <= 0.05) {
        // Protruding unpressed lower shadow lip
        rect(ctx, socketX + 2, btnY + btnH, 12, 2, '#0f172a');
      }
    }
  }

  const by = y - Math.round(16 * s);

  // Upright sculpted stone fox tail behind body
  const tx = x - dir * Math.round(12 * s);
  fillPixelEllipse(ctx, tx, by - Math.round(20 * s), Math.round(9 * s), Math.round(19 * s), out);
  fillPixelEllipse(ctx, tx, by - Math.round(20 * s), Math.round(7 * s), Math.round(17 * s), st);
  fillPixelEllipse(ctx, tx - dir * 2, by - Math.round(24 * s), Math.round(4 * s), Math.round(11 * s), hi);

  // Seated stone fox haunches & chest
  fillPixelEllipse(ctx, x, by - Math.round(16 * s), Math.round(13 * s), Math.round(16 * s), out);
  fillPixelEllipse(ctx, x, by - Math.round(16 * s), Math.round(11 * s), Math.round(14 * s), st);
  fillPixelEllipse(ctx, x + dir * Math.round(2 * s), by - Math.round(18 * s), Math.round(7 * s), Math.round(10 * s), hi);
  // Front paws seated neatly on plinth
  drawBevelPanel(
    ctx,
    x + dir * Math.round(3 * s) - Math.round(4 * s),
    by - Math.round(10 * s),
    Math.round(8 * s),
    Math.round(10 * s),
    hi,
    out,
    1
  );

  // Iconic Vermilion Shrine Cloth Bib (Yodarekake)!
  const bibY = by - Math.round(25 * s);
  rect(ctx, x - Math.round(9 * s), bibY - 1, Math.round(18 * s), Math.round(4 * s), '#450a0a');
  rect(ctx, x - Math.round(8 * s), bibY, Math.round(16 * s), Math.round(3 * s), '#dc2626');
  // Triangular bib apron
  for (let r = 0; r < Math.round(10 * s); r++) {
    const hw = Math.max(2, Math.round((8 - r * 0.65) * s));
    rect(ctx, x + dir * Math.round(2 * s) - hw - 1, bibY + 2 + r, hw * 2 + 2, 1, '#450a0a');
    rect(ctx, x + dir * Math.round(2 * s) - hw, bibY + 2 + r, hw * 2, 1, r < 3 ? '#ef4444' : '#b91c1c');
  }
  rect(ctx, x + dir * Math.round(2 * s) - 2, bibY + Math.round(5 * s), 4, 2, '#fde047'); // gold trim knot

  // Hanging interactive brass chime bell (石狐铜铃暗钮) on left fox's collar
  if (hasBellSwitch) {
    const swayAmp = 1.2 + glow * 4.8;
    const bellSway = Math.round(Math.sin(t * (2.6 + glow * 9.8)) * swayAmp);
    const bellAnchorX = x + dir * Math.round(5 * s);
    const bellAnchorY = bibY + Math.round(5 * s);
    const bellX = bellAnchorX + bellSway;
    const bellY = bibY + Math.round(11 * s) - Math.round(Math.abs(bellSway) * 0.25);
    const bellPulse = 0.65 + 0.35 * Math.sin(t * 4.5);
    drawPixelLine(ctx, bellAnchorX, bellAnchorY, bellX, bellY - 4, '#f59e0b', 2);
    drawPixelGlow(
      ctx,
      bellX,
      bellY,
      glow > 0.05 ? 28 : 13,
      glow > 0.05 ? 28 : 13,
      '#fbbf24',
      glow > 0.05 ? 0.52 * glow : 0.22 * bellPulse,
      3
    );
    fillPixelEllipse(ctx, bellX, bellY, 6, 6, '#3b1506');
    fillPixelEllipse(ctx, bellX, bellY, 4, 4, glow > 0.05 ? '#facc15' : '#d97706');
    rect(ctx, bellX - 2, bellY - 2, 2, 2, '#fef9c3');
    rect(ctx, bellX - 3, bellY + 1, 6, 1, '#451a03');
    if (glow > 0.05) {
      const wave = (t * 2.1) % 1;
      drawPixelEllipseRing(
        ctx,
        bellX,
        bellY,
        Math.round(8 + wave * 18),
        Math.round(8 + wave * 18),
        `rgba(254, 240, 138, ${((1 - wave) * 0.72 * glow).toFixed(2)})`,
        1
      );
    }
  }

  // Sculpted Fox Head & Pointed Ears
  const hy = by - Math.round(37 * s);
  // Tall pointed stone ears
  for (let e = 0; e < Math.round(13 * s); e++) {
    const ew = Math.max(1, Math.round((5 - e * 0.34) * s));
    rect(ctx, x - Math.round(8 * s) - Math.floor(ew / 2) - 1, hy - Math.round(6 * s) - e, ew + 2, 2, out);
    rect(ctx, x - Math.round(8 * s) - Math.floor(ew / 2), hy - Math.round(6 * s) - e, ew, 1, e < 6 ? hi : st);
    rect(ctx, x + Math.round(5 * s) - Math.floor(ew / 2) - 1, hy - Math.round(6 * s) - e, ew + 2, 2, out);
    rect(ctx, x + Math.round(5 * s) - Math.floor(ew / 2), hy - Math.round(6 * s) - e, ew, 1, e < 6 ? hi : st);
  }
  // Head & slender fox snout
  fillPixelEllipse(ctx, x, hy, Math.round(10 * s), Math.round(9 * s), out);
  fillPixelEllipse(ctx, x, hy, Math.round(8 * s), Math.round(7 * s), st);
  fillPixelEllipse(ctx, x - dir * 2, hy - 2, Math.round(5 * s), Math.round(4 * s), hi);
  // Protruding carved muzzle
  fillPixelEllipse(ctx, x + dir * Math.round(9 * s), hy + Math.round(2 * s), Math.round(7 * s), Math.round(4 * s), out);
  fillPixelEllipse(ctx, x + dir * Math.round(9 * s), hy + Math.round(2 * s), Math.round(5 * s), Math.round(3 * s), hi);

  // Carved eye slit (ignites brilliant molten gold + drifting golden flame wisps when foxStatueTurned > 0!)
  const eyeX = x + dir * Math.round(4 * s);
  const eyeY = hy - 1;
  if (glow > 0.04) {
    const eyeFl = 0.85 + 0.15 * Math.sin(t * 7.8);
    drawPixelGlow(
      ctx,
      eyeX + Math.round(1.5 * s),
      eyeY + 1,
      Math.round(22 * s * glow * eyeFl),
      Math.round(16 * s * glow * eyeFl),
      '#f59e0b',
      0.64 * glow,
      4
    );
    drawPixelGlow(
      ctx,
      eyeX + Math.round(1.5 * s),
      eyeY + 1,
      Math.round(11 * s * glow * eyeFl),
      Math.round(9 * s * glow * eyeFl),
      '#fef08a',
      0.55 * glow,
      3
    );
    rect(ctx, eyeX - 1, eyeY - 1, Math.round(4 * s) + 2, 4, '#ea580c');
    rect(ctx, eyeX, eyeY, Math.round(3 * s) + 1, 2, '#fde047');
    px(ctx, eyeX + (dir > 0 ? 1 : 0), eyeY, '#ffffff');
    // Molten gold spirit flame wisp trailing upward from ignited fox eye
    const wispLift = Math.round(((t * 14) % 9) * glow);
    const wispDx = Math.round(Math.sin(t * 9 + cx) * 2);
    rect(ctx, eyeX + 1 + wispDx, eyeY - 3 - wispLift, 2, 3, '#fbbf24');
    px(ctx, eyeX + 1 + wispDx, eyeY - 4 - wispLift, '#fef9c3');
  } else {
    rect(ctx, eyeX, eyeY, Math.round(3 * s), 2, sh);
  }
  rect(ctx, x + dir * Math.round(13 * s), hy + 1, 2, 2, out);

  // Floating golden rune rings & chime sparks orbiting the awakened stone fox!
  if (glow > 0.05) {
    const haloY = hy - Math.round(20 * s) + Math.round(Math.sin(t * 3.6 + cx * 0.03) * 3);
    const rxOuter = Math.round((20 + glow * 8) * s);
    const ryOuter = Math.round((7 + glow * 3) * s);
    drawPixelEllipseRing(
      ctx,
      x,
      haloY,
      rxOuter,
      ryOuter,
      `rgba(251, 191, 36, ${(0.88 * glow).toFixed(2)})`,
      2
    );
    drawPixelEllipseRing(
      ctx,
      x,
      haloY,
      Math.round(rxOuter * 0.68),
      Math.round(ryOuter * 0.65),
      `rgba(254, 240, 138, ${(0.72 * glow).toFixed(2)})`,
      1
    );
    // 4 orbiting golden rune beads around the floating ring
    for (let r = 0; r < 4; r++) {
      const ang = t * 2.8 + (r * Math.PI) / 2 + (dir > 0 ? 0 : 0.8);
      const bx = Math.round(x + Math.cos(ang) * rxOuter);
      const by0 = Math.round(haloY + Math.sin(ang) * ryOuter);
      rect(ctx, bx - 1, by0 - 1, 3, 3, r % 2 === 0 ? '#fef08a' : '#f59e0b');
    }
    // Lower pedestal golden chime ripple ring
    const ripple = (t * 1.35 + (dir > 0 ? 0 : 0.5)) % 1;
    drawPixelEllipseRing(
      ctx,
      pxBase,
      y - Math.round(14 * s),
      Math.round((16 + ripple * 26) * s),
      Math.round((5 + ripple * 9) * s),
      `rgba(253, 224, 71, ${((1 - ripple) * 0.68 * glow).toFixed(2)})`,
      1
    );
  }
}

function drawHiResWagasaSide(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  mainCol: string,
  accentCol: string,
  trimCol: string,
  sway = 0
): void {
  const x = Math.round(cx + sway);
  const y = Math.round(cy);
  const r = Math.round(radius);
  const domeH = Math.round(r * 0.56);

  // Lacquered bamboo center shaft
  rect(ctx, x - 3, y - domeH - 6, 6, Math.round(r * 1.45), '#2b1408');
  rect(ctx, x - 1, y - domeH - 5, 3, Math.round(r * 1.4), '#b45309');
  rect(ctx, x - 1, y - domeH - 5, 1, Math.round(r * 1.4), '#fde68a');

  // Sculpted scalloped oil-paper canopy dome (row-by-row crisp pixel silhouette)
  const hiCol = shadeHex(mainCol, 0.24);
  const shCol = shadeHex(mainCol, -0.26);
  for (let dy = 0; dy <= domeH; dy++) {
    const u = dy / Math.max(1, domeH);
    const hw = Math.round(Math.pow(u, 0.72) * r);
    const py0 = y - domeH + dy;
    rect(ctx, x - hw - 2, py0, hw * 2 + 4, 2, '#1f0c10');
    rect(ctx, x - hw, py0, hw * 2, 1, dy < domeH * 0.38 ? hiCol : mainCol);
    // Right-side cylindrical shading
    if (hw > 8) {
      rect(ctx, x + Math.floor(hw * 0.42), py0, Math.floor(hw * 0.58), 1, shCol);
    }
  }

  // Painted decorative accent band + gold floral rim trim along canopy bottom!
  rect(ctx, x - r + 2, y - 5, (r - 2) * 2, 4, accentCol);
  rect(ctx, x - r + 1, y - 1, (r - 1) * 2, 3, trimCol);
  rect(ctx, x - r - 1, y + 2, (r + 1) * 2, 2, '#1f0c10');

  // Scalloped bamboo rib notches & gold-leaf ribs radiating from peak
  const ribs = 7;
  for (let i = -ribs; i <= ribs; i++) {
    const rx = x + Math.round((i / ribs) * (r - 3));
    drawPixelLine(ctx, x, y - domeH + 2, rx, y, 'rgba(254, 243, 199, 0.42)', 1);
    rect(ctx, rx - 1, y + 1, 2, 2, trimCol);
  }

  // Painted tiny golden maple emblem on canopy front
  if (r >= 44) {
    drawHiResMapleLeaf(ctx, x - Math.round(r * 0.34), y - Math.round(domeH * 0.42), '#fde047', '#fffbeb', 2);
    drawHiResMapleLeaf(ctx, x + Math.round(r * 0.28), y - Math.round(domeH * 0.36), '#fde047', '#fffbeb', 1);
  }

  // Dark lacquered wooden umbrella peak cap (atama)
  drawBevelPanel(ctx, x - 5, y - domeH - 7, 10, 7, '#271e2c', '#0e0810', 1);
  rect(ctx, x - 2, y - domeH - 9, 4, 3, '#f59e0b');
}

function drawHiResWagasaFront(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  baseCol: string,
  accentCol: string,
  rimCol: string,
  rotAngle: number
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const r = Math.round(radius);

  // Diagonal oiled-bamboo handle extending behind
  drawPixelLine(ctx, x, y, x + Math.round(r * 0.65), y + Math.round(r * 1.1), '#2b1208', 6);
  drawPixelLine(ctx, x, y, x + Math.round(r * 0.65), y + Math.round(r * 1.1), '#a16207', 3);

  // Outer outline & multi-tone paper disc
  fillPixelEllipse(ctx, x, y, r + 3, r + 3, '#1f0b10');
  fillPixelEllipse(ctx, x, y, r, r, baseCol);
  fillPixelEllipse(ctx, x - 2, y - 2, Math.round(r * 0.86), Math.round(r * 0.86), shadeHex(baseCol, 0.14));

  // Decorative alternating painted wedges & 12 crisp radial bamboo spokes
  const spokes = 12;
  for (let i = 0; i < spokes; i++) {
    const a = rotAngle + (i / spokes) * Math.PI * 2;
    const nx = x + Math.round(Math.cos(a) * (r - 1));
    const ny = y + Math.round(Math.sin(a) * (r - 1));
    if (i % 2 === 0) {
      const mx = x + Math.round(Math.cos(a + 0.25) * (r * 0.6));
      const my = y + Math.round(Math.sin(a + 0.25) * (r * 0.6));
      fillPixelEllipse(
        ctx,
        mx,
        my,
        Math.max(4, Math.round(r * 0.22)),
        Math.max(4, Math.round(r * 0.22)),
        accentCol
      );
    }
    drawPixelLine(ctx, x, y, nx, ny, rimCol, 1);
  }

  // Painted floral dots around perimeter
  for (let i = 0; i < spokes; i++) {
    const a = rotAngle + ((i + 0.5) / spokes) * Math.PI * 2;
    const dx = x + Math.round(Math.cos(a) * (r - 4));
    const dy = y + Math.round(Math.sin(a) * (r - 4));
    rect(ctx, dx - 1, dy - 1, 3, 3, '#fffbeb');
  }

  // Center oiled-wood hub cap (rokuro)
  fillPixelEllipse(ctx, x, y, 7, 7, '#1f0b10');
  fillPixelEllipse(ctx, x, y, 5, 5, '#fef3c7');
  fillPixelEllipse(ctx, x, y, 3, 3, '#78350f');
}

function drawHiResFoxMask(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale = 1,
  variant: 'crimson' | 'gold' | 'indigo' = 'crimson'
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const s = scale;
  const accent = variant === 'gold' ? '#d97706' : variant === 'indigo' ? '#2563eb' : '#dc2626';
  const out = '#1b0f1c';

  // Pointed Kitsune mask ears
  for (let e = 0; e < Math.round(16 * s); e++) {
    const ew = Math.max(2, Math.round((10 - e * 0.55) * s));
    const lx = x - Math.round(13 * s) + Math.round(e * 0.15 * s);
    const rx0 = x + Math.round(13 * s) - Math.round(e * 0.15 * s);
    const ey = y - Math.round(10 * s) - e;
    rect(ctx, lx - Math.floor(ew / 2) - 2, ey, ew + 4, 2, out);
    rect(ctx, lx - Math.floor(ew / 2), ey, ew, 1, '#fffdf7');
    rect(ctx, rx0 - Math.floor(ew / 2) - 2, ey, ew + 4, 2, out);
    rect(ctx, rx0 - Math.floor(ew / 2), ey, ew, 1, '#fffdf7');
    if (e >= 2 && e <= Math.round(10 * s) && ew >= 4) {
      rect(ctx, lx - Math.floor(ew / 4), ey, Math.max(2, Math.floor(ew / 2)), 1, accent);
      rect(ctx, rx0 - Math.floor(ew / 4), ey, Math.max(2, Math.floor(ew / 2)), 1, accent);
    }
  }

  // Tapered sculptural kitsune mask face
  for (let dy = -Math.round(12 * s); dy <= Math.round(16 * s); dy++) {
    const u = (dy + 12 * s) / (28 * s);
    const hw = Math.max(
      Math.round(4 * s),
      Math.round((u < 0.45 ? 14 + u * 10 : 18.5 - (u - 0.45) * 24) * s)
    );
    rect(ctx, x - hw - 2, y + dy, hw * 2 + 4, 2, out);
    rect(ctx, x - hw, y + dy, hw * 2, 1, dy > Math.round(9 * s) ? '#e2e8f0' : '#fffbeb');
  }
  // White forehead specular shine
  fillPixelEllipse(ctx, x - Math.round(4 * s), y - Math.round(6 * s), Math.round(6 * s), Math.round(3 * s), '#ffffff');

  // Forehead sacred diamond/flame emblem
  rect(ctx, x - Math.round(2 * s), y - Math.round(8 * s), Math.round(4 * s), Math.round(5 * s), accent);
  rect(ctx, x - Math.round(1 * s), y - Math.round(9 * s), Math.round(2 * s), Math.round(7 * s), accent);

  // Curved smiling calligraphy fox eyes
  drawPixelLine(ctx, x - Math.round(11 * s), y + Math.round(1 * s), x - Math.round(4 * s), y - Math.round(1 * s), '#1e1b4b', Math.max(2, Math.round(2 * s)));
  drawPixelLine(ctx, x + Math.round(4 * s), y - Math.round(1 * s), x + Math.round(11 * s), y + Math.round(1 * s), '#1e1b4b', Math.max(2, Math.round(2 * s)));

  // Crimson-painted cheek markings & tiny smiling snout
  drawPixelLine(ctx, x - Math.round(12 * s), y + Math.round(5 * s), x - Math.round(7 * s), y + Math.round(7 * s), accent, Math.max(2, Math.round(2 * s)));
  drawPixelLine(ctx, x + Math.round(7 * s), y + Math.round(7 * s), x + Math.round(12 * s), y + Math.round(5 * s), accent, Math.max(2, Math.round(2 * s)));
  rect(ctx, x - Math.round(2 * s), y + Math.round(10 * s), Math.round(4 * s), Math.round(2 * s), '#1e1b4b');
  rect(ctx, x - Math.round(4 * s), y + Math.round(12 * s), Math.round(8 * s), Math.max(1, Math.round(1.5 * s)), accent);
}

function drawHiResDriftingLeaves(
  ctx: CanvasRenderingContext2D,
  t: number,
  count: number,
  speedScale = 1,
  maxY = 556
): void {
  const palette: readonly [string, string][] = [
    ['#ef4444', '#fca5a5'],
    ['#dc2626', '#f87171'],
    ['#f97316', '#fed7aa'],
    ['#f59e0b', '#fef08a'],
    ['#fb7185', '#ffe4e6'],
  ];
  for (let i = 0; i < count; i++) {
    const spdX = (42 + (i % 4) * 20) * speedScale;
    const spdY = (26 + (i % 3) * 15) * speedScale;
    const lx =
      ((((i * 107 - Math.floor(t * spdX)) % (HIRES_W + 60)) + (HIRES_W + 60)) % (HIRES_W + 60)) - 30;
    const ly =
      ((i * 63 + Math.floor(t * spdY) + Math.round(Math.sin(t * 2.4 + i) * 18)) % (maxY - 24)) + 20;
    const [col, hi] = palette[i % palette.length]!;
    const tilt = Math.sin(t * 3.2 + i * 1.3);
    drawHiResMapleLeaf(ctx, lx, ly, col, hi, i % 3 === 0 ? 2 : 1, tilt);
  }
}

function drawHiResSkyAndMoon(
  ctx: CanvasRenderingContext2D,
  key: string,
  topH: number,
  stops: readonly string[],
  t: number,
  moon: { x: number; y: number; r: number; golden: boolean }
): void {
  const sky = getCachedBayerSky(key, HIRES_W, topH, stops);
  if (sky && sky.width > 0 && sky.height > 0) {
    ctx.drawImage(sky, 0, 0);
  } else {
    rect(ctx, 0, 0, HIRES_W, topH, stops[0] ?? '#120b24');
  }

  // Crisp twinkling pixel stars (some 4-point cross sparkles)
  for (let s = 0; s < 54; s++) {
    const sx = Math.floor(hash2d(s * 17, 3) * (HIRES_W - 24)) + 12;
    const sy = Math.floor(hash2d(7, s * 29) * (topH - 56)) + 12;
    const tw = 0.35 + 0.65 * Math.sin(t * 2.6 + s * 1.9);
    ctx.fillStyle = `rgba(254, 243, 199, ${(tw * 0.85).toFixed(2)})`;
    if (s % 7 === 0) {
      ctx.fillRect(sx - 2, sy, 5, 1);
      ctx.fillRect(sx, sy - 2, 1, 5);
      ctx.fillRect(sx, sy, 2, 2);
    } else if (s % 3 === 0) {
      ctx.fillRect(sx, sy, 2, 2);
    } else {
      ctx.fillRect(sx, sy, 2, 1);
    }
  }

  // Luminous Harvest / Silver Moon with concentric crisp pixel halos
  const { x, y, r, golden } = moon;
  drawPixelGlow(
    ctx,
    x,
    y,
    r * 2.55,
    r * 2.35,
    golden ? '#f59e0b' : '#bae6fd',
    golden ? 0.34 : 0.24,
    5
  );
  drawPixelGlow(
    ctx,
    x,
    y,
    r * 1.55,
    r * 1.48,
    golden ? '#fef08a' : '#f0f9ff',
    golden ? 0.28 : 0.22,
    3
  );
  fillPixelEllipse(ctx, x, y, r + 2, r + 2, golden ? '#fbbf24' : '#cbd5e1');
  fillPixelEllipse(ctx, x, y, r, r, golden ? '#fde047' : '#fef9c3');
  fillPixelEllipse(
    ctx,
    x - Math.round(r * 0.14),
    y - Math.round(r * 0.14),
    Math.round(r * 0.82),
    Math.round(r * 0.82),
    golden ? '#fef9c3' : '#ffffff'
  );
  // Subtle harvest-moon maria / crater silhouettes (crisp pixel blobs)
  ctx.save();
  try {
    ctx.globalAlpha = golden ? 0.2 : 0.14;
    const mariaCol = golden ? '#b45309' : '#64748b';
    fillPixelEllipse(ctx, x + Math.round(r * 0.22), y + Math.round(r * 0.16), Math.round(r * 0.26), Math.round(r * 0.2), mariaCol);
    fillPixelEllipse(ctx, x - Math.round(r * 0.24), y + Math.round(r * 0.28), Math.round(r * 0.18), Math.round(r * 0.14), mariaCol);
    fillPixelEllipse(ctx, x + Math.round(r * 0.34), y - Math.round(r * 0.24), Math.round(r * 0.15), Math.round(r * 0.13), mariaCol);
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Scene 1: torii_steps (一境 · 朱红鸟居石阶) — Native 1280×720
// ============================================================================

function drawToriiStepsSceneHiRes(ctx: CanvasRenderingContext2D, state: MapleRenderState): void {
  const t = state.time;

  // 1. Bayer 4×4 Dithered Twilight-Crimson-to-Indigo Sky + Harvest Moon
  drawHiResSkyAndMoon(
    ctx,
    'torii_twilight_v1',
    384,
    ['#0c0b22', '#1d1336', '#3d1935', '#6f2232', '#9b3828'],
    t,
    { x: 992, y: 132, r: 48, golden: true }
  );

  // 2. Layered Silhouette Autumn Mountain Ridges
  // Far twilight-violet mountain range
  for (let x = 0; x < HIRES_W; x += 4) {
    const ridgeY =
      276 -
      Math.round(
        Math.sin(x * 0.0052 + 0.6) * 58 +
          Math.sin(x * 0.013 + 2.1) * 26 +
          Math.cos(x * 0.027) * 10
      );
    rect(ctx, x, ridgeY, 4, 386 - ridgeY, '#22122b');
    rect(ctx, x, ridgeY, 4, 3, '#4c1d3d');
  }
  // Distant 3-tiered mountaintop pagoda silhouette with upturned curved kawara eaves & warm glowing shoji windows
  {
    const px = 221;
    // Stone foundation terrace
    rect(ctx, px - 22, 206, 44, 10, '#160b1f');
    rect(ctx, px - 24, 212, 48, 8, '#12081a');
    rect(ctx, px - 20, 206, 40, 2, '#3b1933');

    // Tier 1 (lowest story) + upturned curved kawara roof
    rect(ctx, px - 14, 188, 28, 18, '#1b0e26');
    rect(ctx, px - 14, 188, 2, 18, '#361630');
    rect(ctx, px + 12, 188, 2, 18, '#0f0717');
    // Warm shoji windows on Tier 1
    rect(ctx, px - 9, 193, 5, 7, '#f97316');
    rect(ctx, px - 8, 194, 3, 5, '#fef08a');
    rect(ctx, px + 4, 193, 5, 7, '#f97316');
    rect(ctx, px + 5, 194, 3, 5, '#fef08a');
    drawPixelGlow(ctx, px, 196, 36, 18, '#fb923c', 0.2, 3);
    // Tier 1 curved kawara eaves (stepped upward tips)
    rect(ctx, px - 20, 184, 40, 5, '#190c22');
    rect(ctx, px - 16, 181, 32, 3, '#261233');
    rect(ctx, px - 25, 183, 6, 3, '#190c22');
    rect(ctx, px - 28, 181, 4, 2, '#4c1d3d');
    rect(ctx, px + 19, 183, 6, 3, '#190c22');
    rect(ctx, px + 24, 181, 4, 2, '#4c1d3d');
    rect(ctx, px - 18, 181, 36, 1, '#581c45');

    // Tier 2 (middle story) + upturned curved kawara roof
    rect(ctx, px - 11, 169, 22, 13, '#1b0e26');
    rect(ctx, px - 11, 169, 2, 13, '#361630');
    rect(ctx, px - 3, 173, 6, 6, '#fb923c');
    rect(ctx, px - 2, 174, 4, 4, '#fde68a');
    drawPixelGlow(ctx, px, 176, 26, 14, '#fb923c', 0.18, 2);
    // Tier 2 curved kawara eaves
    rect(ctx, px - 16, 165, 32, 4, '#190c22');
    rect(ctx, px - 13, 162, 26, 3, '#261233');
    rect(ctx, px - 21, 164, 6, 3, '#190c22');
    rect(ctx, px - 23, 162, 3, 2, '#4c1d3d');
    rect(ctx, px + 15, 164, 6, 3, '#190c22');
    rect(ctx, px + 20, 162, 3, 2, '#4c1d3d');
    rect(ctx, px - 14, 162, 28, 1, '#581c45');

    // Tier 3 (top story) + steeped curved pyramidal roof + sorin spire
    rect(ctx, px - 8, 152, 16, 11, '#1b0e26');
    rect(ctx, px - 2, 155, 4, 5, '#fb923c');
    rect(ctx, px - 1, 156, 2, 3, '#fef08a');
    rect(ctx, px - 13, 148, 26, 4, '#190c22');
    rect(ctx, px - 9, 145, 18, 3, '#261233');
    rect(ctx, px - 5, 142, 10, 3, '#2e163d');
    rect(ctx, px - 17, 147, 5, 2, '#190c22');
    rect(ctx, px - 19, 145, 3, 2, '#4c1d3d');
    rect(ctx, px + 12, 147, 5, 2, '#190c22');
    rect(ctx, px + 16, 145, 3, 2, '#4c1d3d');
    // Ringed bronze Sorin finial spire
    rect(ctx, px - 1, 128, 2, 15, '#581c45');
    rect(ctx, px - 3, 134, 6, 2, '#702454');
    rect(ctx, px - 2, 130, 4, 2, '#9d3464');
  }

  // Midground dark maple woodland ridge
  for (let x = 0; x < HIRES_W; x += 4) {
    const midY =
      324 -
      Math.round(Math.sin(x * 0.0075 + 2.4) * 30 + Math.cos(x * 0.021) * 12);
    rect(ctx, x, midY, 4, 518 - midY, '#2e101c');
    rect(ctx, x, midY, 4, 3, '#5c1824');
  }

  // Distant smaller red secondary Torii gate further up the mountain stairway
  drawBevelPanel(ctx, 548, 272, 10, 74, '#88171c', '#24070a', 1);
  drawBevelPanel(ctx, 628, 272, 10, 74, '#88171c', '#24070a', 1);
  drawBevelPanel(ctx, 532, 264, 122, 10, '#991b1b', '#24070a', 1);
  drawBevelPanel(ctx, 540, 282, 106, 7, '#7f1d1d', '#24070a', 1);
  drawPixelGlow(ctx, 592, 320, 96, 62, '#fb923c', 0.24, 3);

  // Midground autumn maple canopy masses behind the Torii
  drawHiResMapleCanopy(ctx, 130, 324, 150, 78, '#450a0a', '#7f1d1d', '#b91c1c', '#ea580c', '#fbbf24', 11);
  drawHiResMapleCanopy(ctx, 310, 356, 118, 66, '#450a0a', '#7f1d1d', '#dc2626', '#f97316', '#fde047', 17);
  drawHiResMapleCanopy(ctx, 924, 344, 134, 72, '#450a0a', '#7f1d1d', '#b91c1c', '#ea580c', '#fbbf24', 23);
  drawHiResMapleCanopy(ctx, 1138, 318, 156, 82, '#450a0a', '#7f1d1d', '#dc2626', '#f97316', '#fde047', 29);

  // 3. Weathered Mossy Stone Staircase with Carved Stone Flanking Retaining Walls & Balustrades
  for (let step = 0; step < 10; step++) {
    const sy = 314 + step * 20;
    const sw = 200 + step * 26;
    const sx = Math.round(592 - sw / 2);
    const stepCol = step % 2 === 0 ? '#545166' : '#4a475c';

    // Flanking carved stone retaining walls / stepped cheek balustrades (Left & Right)
    const wallW = 18 + Math.floor(step * 0.8);
    const lx = sx - wallW;
    const rx = sx + sw;
    // Left stepped retaining wall & beveled capstone rail
    drawBevelPanel(ctx, lx, sy - 10, wallW + 2, 30, '#3e3b4d', '#14111c', 2);
    drawBevelPanel(ctx, lx - 2, sy - 14, wallW + 6, 7, '#646078', '#181524', 1);
    rect(ctx, lx, sy - 13, wallW + 2, 2, '#8b86a3');
    // Right stepped retaining wall & beveled capstone rail
    drawBevelPanel(ctx, rx - 2, sy - 10, wallW + 2, 30, '#3e3b4d', '#14111c', 2);
    drawBevelPanel(ctx, rx - 4, sy - 14, wallW + 6, 7, '#646078', '#181524', 1);
    rect(ctx, rx - 2, sy - 13, wallW + 2, 2, '#8b86a3');

    // Carved stone balustrade pillar posts every 3rd step
    if (step === 1 || step === 4 || step === 7) {
      drawBevelPanel(ctx, lx - 2, sy - 26, 14, 20, '#5a566e', '#161321', 2);
      rect(ctx, lx, sy - 28, 10, 4, '#7b7791');
      rect(ctx, lx + 2, sy - 12, 8, 3, '#3f6d37');
      drawBevelPanel(ctx, rx + wallW - 12, sy - 26, 14, 20, '#5a566e', '#161321', 2);
      rect(ctx, rx + wallW - 10, sy - 28, 10, 4, '#7b7791');
      rect(ctx, rx + wallW - 10, sy - 12, 8, 3, '#3f6d37');
    }

    // Main stone stair tread & riser
    drawBevelPanel(ctx, sx, sy, sw, 20, stepCol, '#1a1724', 2);
    // Stone top tread highlight & weathered vertical mortar joints with creeping moss seams
    rect(ctx, sx + 4, sy + 2, sw - 8, 3, '#7b7791');
    rect(ctx, sx + 2, sy + 17, sw - 4, 2, '#262333');
    for (let j = 1; j <= 3; j++) {
      const jx = sx + Math.round((sw * j) / 4) + ((step * 17) % 14) - 7;
      rect(ctx, jx, sy + 3, 2, 14, '#2f2c3d');
      // Moss seam bleeding along stone joint cracks
      if ((step + j) % 2 === 0) {
        rect(ctx, jx - 1, sy + 12, 5, 4, '#365e30');
        rect(ctx, jx, sy + 11, 3, 2, '#5c9646');
      }
    }
    // Horizontal moss seam creeping along inner wall-to-step crease
    rect(ctx, sx + 2, sy + 14, 18, 4, '#365e30');
    rect(ctx, sx + 5, sy + 13, 9, 2, '#65a34e');
    rect(ctx, sx + sw - 20, sy + 14, 18, 4, '#365e30');
    rect(ctx, sx + sw - 16, sy + 13, 9, 2, '#65a34e');
    // Moss accents clinging to outer retaining wall seams
    if (step % 2 === 0) {
      rect(ctx, lx + 2, sy - 6, 10, 3, '#3f6d37');
      rect(ctx, lx + 4, sy - 7, 5, 2, '#65a34e');
    } else {
      rect(ctx, rx + 4, sy - 6, 10, 3, '#3f6d37');
      rect(ctx, rx + 6, sy - 7, 5, 2, '#65a34e');
    }
    // Scattered fallen crimson leaf on steps
    if (step % 3 === 1) {
      drawHiResMapleLeaf(ctx, sx + 34 + step * 22, sy + 9, '#ef4444', '#fca5a5', 1);
    }
  }

  // 4. MONUMENTAL HAND-PIXELED VERMILION TORII GATE (cx = 592)
  const gx = 592;
  // Heavy chamfered dark-granite Nemaki pillar bases
  drawBevelPanel(ctx, gx - 186, 466, 60, 50, '#2a2632', '#0b090f', 2);
  drawBevelPanel(ctx, gx + 126, 466, 60, 50, '#2a2632', '#0b090f', 2);
  rect(ctx, gx - 180, 470, 12, 42, '#524e61');
  rect(ctx, gx + 132, 470, 12, 42, '#524e61');
  rect(ctx, gx - 182, 508, 16, 5, '#3f6d37');
  rect(ctx, gx + 166, 508, 16, 5, '#3f6d37');

  // Towering twin beveled vermilion lacquer pillars (hashira)
  drawBevelPanel(ctx, gx - 178, 178, 42, 294, '#dc2626', '#2b080a', 3);
  drawBevelPanel(ctx, gx + 136, 178, 42, 294, '#dc2626', '#2b080a', 3);
  // Cylindrical lacquer sheen highlights & deep shadow rims
  rect(ctx, gx - 170, 184, 8, 282, '#f87171');
  rect(ctx, gx - 170, 184, 3, 282, '#fca5a5');
  rect(ctx, gx - 144, 184, 5, 282, '#991b1b');
  rect(ctx, gx + 144, 184, 8, 282, '#f87171');
  rect(ctx, gx + 144, 184, 3, 282, '#fca5a5');
  rect(ctx, gx + 170, 184, 5, 282, '#991b1b');
  // Black lacquered top collar rings (daiwa)
  drawBevelPanel(ctx, gx - 182, 182, 50, 14, '#1e1926', '#09070d', 2);
  drawBevelPanel(ctx, gx + 132, 182, 50, 14, '#1e1926', '#09070d', 2);

  // Lower horizontal Nuki tie-beam with protruding wedges (kusabi)
  drawBevelPanel(ctx, gx - 230, 228, 460, 28, '#dc2626', '#2b080a', 3);
  rect(ctx, gx - 224, 232, 448, 5, '#fca5a5');
  rect(ctx, gx - 224, 249, 448, 4, '#991b1b');
  drawBevelPanel(ctx, gx - 238, 233, 14, 18, '#1e1926', '#09070d', 2);
  drawBevelPanel(ctx, gx + 224, 233, 14, 18, '#1e1926', '#09070d', 2);

  // Ornate central gold-trimmed Shrine Tablet (Gakuzuka)
  drawBevelPanel(ctx, gx - 32, 186, 64, 68, '#1c1724', '#09070d', 2);
  rect(ctx, gx - 27, 191, 54, 58, '#d97706');
  rect(ctx, gx - 23, 195, 46, 50, '#1e1522');
  // Crisp golden calligraphy strokes ("赤枫")
  rect(ctx, gx - 10, 202, 20, 4, '#fde047');
  rect(ctx, gx - 2, 198, 4, 16, '#facc15');
  rect(ctx, gx - 14, 212, 28, 4, '#fde047');
  rect(ctx, gx - 8, 218, 4, 18, '#facc15');
  rect(ctx, gx + 4, 218, 4, 18, '#facc15');
  rect(ctx, gx - 14, 226, 6, 4, '#fbbf24');
  rect(ctx, gx + 8, 226, 6, 4, '#fbbf24');

  // Sweeping Curved Upturned Kasagi Roof Cap with Dark Shingled Ribs!
  const kHalfW = 264;
  for (let dx = -kHalfW; dx <= kHalfW; dx += 2) {
    const u = Math.abs(dx) / kHalfW;
    const lift = Math.round(u * u * 30);
    const topY = 158 - lift;
    // Shingled dark slate kasagi roof cap
    rect(ctx, gx + dx, topY - 4, 2, 22, '#1a1524');
    rect(ctx, gx + dx, topY - 2, 2, 10, '#362d47');
    if ((dx & 15) === 0) {
      rect(ctx, gx + dx, topY - 2, 2, 14, '#524566'); // clay shingle rib
    }
    if (u > 0.8) {
      rect(ctx, gx + dx, topY - 2, 2, 4, '#eab308'); // golden upturned wing-tip trim!
    }
    // Lower vermilion shimaki crossbeam following exact curve
    const redH = u < 0.94 ? 22 : 16;
    rect(ctx, gx + dx, topY + 17, 2, redH, '#2b080a');
    rect(ctx, gx + dx, topY + 19, 2, redH - 4, '#dc2626');
    rect(ctx, gx + dx, topY + 19, 2, 4, '#f87171');
  }

  // Braided Golden-Straw Shimenawa Sacred Rope + 4 Fluttering White Shide Zigzags
  const ropeSpan = 136;
  for (let dx = -ropeSpan; dx <= ropeSpan; dx += 3) {
    const u = dx / ropeSpan;
    const sag = Math.round((1 - u * u) * 28);
    const thick = Math.max(6, Math.round(14 - Math.abs(u) * 6));
    const ry = 256 + sag;
    rect(ctx, gx + dx, ry - 2, 4, thick + 4, '#361a07');
    rect(ctx, gx + dx, ry, 4, thick, '#b45309');
    const twist = (Math.floor((dx + ropeSpan) / 3) % 2) * 3;
    rect(ctx, gx + dx, ry + twist, 3, 3, '#facc15');
    px(ctx, gx + dx + 1, ry + twist, '#fef9c3');
  }
  // 4 White Shide paper zigzags fluttering gently
  const shideOffsets = [-92, -46, 46, 92];
  for (let s = 0; s < shideOffsets.length; s++) {
    const sx = gx + shideOffsets[s]!;
    const sy = 276 + (s === 1 || s === 2 ? 10 : 0);
    const sw = Math.round(Math.sin(t * 3.8 + s * 1.1) * 3.5);
    rect(ctx, sx - 2 + Math.round(sw * 0.3), sy, 12, 11, '#475569');
    rect(ctx, sx + Math.round(sw * 0.3), sy + 1, 8, 9, '#ffffff');
    rect(ctx, sx + 3 + Math.round(sw * 0.7), sy + 10, 12, 11, '#475569');
    rect(ctx, sx + 5 + Math.round(sw * 0.7), sy + 11, 8, 9, '#f8fafc');
    rect(ctx, sx - 1 + sw, sy + 20, 12, 11, '#475569');
    rect(ctx, sx + 1 + sw, sy + 21, 8, 9, '#e2e8f0');
  }

  // 5. RULE ① HERO PROP: Hanging Copper Maple Wind-Chime (cx = 584, cy = 320..404)
  const chimeAnchorX = 584;
  const chimeSway = Math.round(Math.sin(t * 3.4) * 7);
  const chimeX = chimeAnchorX + chimeSway;
  drawPixelLine(ctx, chimeAnchorX, 282, chimeX, 316, '#f59e0b', 3);
  drawPixelGlow(ctx, chimeX, 338, 62, 58, '#fbbf24', 0.32, 4);
  // Sculpted copper bell dome
  fillPixelEllipse(ctx, chimeX, 330, 18, 16, '#3b1506');
  fillPixelEllipse(ctx, chimeX, 330, 15, 13, '#d97706');
  fillPixelEllipse(ctx, chimeX - 4, 326, 8, 7, '#fde047');
  rect(ctx, chimeX - 17, 336, 34, 6, '#3b1506');
  rect(ctx, chimeX - 15, 337, 30, 4, '#f59e0b');
  rect(ctx, chimeX - 13, 337, 14, 2, '#fef08a');
  // Brass clapper bead
  fillPixelEllipse(ctx, chimeX, 345, 5, 4, '#92400e');
  fillPixelEllipse(ctx, chimeX - 1, 344, 2, 2, '#fef08a');
  // Fluttering crimson-bordered tanzaku poem slip
  const slipSway = Math.round(Math.sin(t * 5.0) * 6);
  drawPixelLine(ctx, chimeX, 348, chimeX + slipSway, 356, '#dc2626', 2);
  drawBevelPanel(ctx, chimeX - 9 + slipSway, 356, 18, 48, '#fef3c7', '#991b1b', 2);
  rect(ctx, chimeX - 3 + slipSway, 364, 6, 6, '#dc2626');
  rect(ctx, chimeX - 1 + slipSway, 374, 2, 22, '#7f1d1d');
  drawHiResMapleLeaf(ctx, chimeX + slipSway, 396, '#ef4444', '#fca5a5', 1);

  // 6. Twin Stone Fox Komainu Statues & Carved Stone Toro Lanterns
  drawHiResStoneFoxKomainu(ctx, 362, 518, 'right', 1.05);
  drawHiResStoneFoxKomainu(ctx, 822, 518, 'left', 1.05);

  drawHiResStoneToro(ctx, 148, 518, 1.08, t, 19);
  drawHiResStoneToro(ctx, 972, 518, 1.15, t, 41);

  // BONUS FOLKLORE PUZZLE (`maple_talisman_seal`): Carved Four-Element Talisman Stone Pedestal (hi-res cx=1068, y=394..518)
  {
    const tx = 1068;
    const baseY = 518;
    const solved = Boolean(state.talismanSealSolved);
    const pulse = 0.72 + 0.28 * Math.sin(t * 3.8);

    // Subtle shrine blessing aura behind the stone seal tablet
    drawPixelGlow(
      ctx,
      tx,
      baseY - 72,
      solved ? 54 : 42,
      solved ? 54 : 42,
      solved ? '#34d399' : '#f59e0b',
      (solved ? 0.34 : 0.24) * pulse,
      4
    );

    // Mossy stepped stone pedestal base
    drawBevelPanel(ctx, tx - 34, baseY - 18, 68, 18, '#525266', '#181822', 2);
    drawBevelPanel(ctx, tx - 26, baseY - 34, 52, 18, '#64647a', '#181822', 2);
    rect(ctx, tx - 30, baseY - 18, 14, 4, '#3f6d37');
    rect(ctx, tx - 28, baseY - 19, 8, 2, '#65a34e');

    // Carved upright vermilion-trimmed talisman tablet
    drawBevelPanel(ctx, tx - 28, baseY - 114, 56, 82, '#3b242c', '#160b14', 2);
    drawBevelPanel(ctx, tx - 22, baseY - 108, 44, 70, '#543540', '#23121a', 2);
    // Upturned miniature shrine cap
    drawBevelPanel(ctx, tx - 34, baseY - 124, 68, 12, '#7f1d1d', '#21070a', 2);
    rect(ctx, tx - 30, baseY - 122, 60, 3, '#ef4444');
    rect(ctx, tx - 10, baseY - 129, 20, 6, '#eab308');

    // Central Bagua Seal Eye (gold/emerald when aligned, warm cinnabar when awaiting alignment)
    const eyeY = baseY - 73;
    drawPixelEllipseRing(ctx, tx, eyeY, 13, 13, solved ? '#6ee7b7' : '#fde047', 2);
    fillPixelEllipse(ctx, tx, eyeY, 9, 9, solved ? '#065f46' : '#7f1d1d');
    fillPixelEllipse(ctx, tx, eyeY, 4, 4, solved ? '#a7f3d0' : '#fef08a');

    // Four cardinal elemental talisman stones (N: Moon-Earth, E: Fox-Wind, S: Maple-Fire, W: Autumn-Water)
    const stonePts: readonly [number, number, string][] = [
      [tx, eyeY - 22, solved ? '#a7f3d0' : '#fef08a'],
      [tx + 17, eyeY, solved ? '#6ee7b7' : '#fb923c'],
      [tx, eyeY + 22, solved ? '#34d399' : '#f87171'],
      [tx - 17, eyeY, solved ? '#5eead4' : '#38bdf8'],
    ];
    for (const [sx, sy, col] of stonePts) {
      rect(ctx, sx - 4, sy - 4, 8, 8, '#180c14');
      rect(ctx, sx - 3, sy - 3, 6, 6, col);
      px(ctx, sx - 1, sy - 1, '#ffffff');
    }
  }

  // TABOO TRAP ① (`maple_100th_lantern`): Eerie flickering pale-cyan 100th shadowless ghost-flame lantern
  // hanging low on the far-left weathered vermilion Torii side-post (hi-res cx=232, cy=408 -> logical x=116, y=204)!
  {
    const gPostX = 204;
    const gLanternX = 232;
    const gLanternTopY = 386;
    const gFlicker =
      0.62 +
      0.24 * Math.sin(t * 11.4) +
      (Math.sin(t * 27.3) > 0.78 ? -0.35 : 0.14);
    const gSway = Math.round(Math.sin(t * 2.1 + 0.9) * 3);
    const lx = gLanternX + gSway;

    // Far-left weathered dark-vermilion auxiliary Torii hanger post + crooked iron bracket
    drawBevelPanel(ctx, gPostX - 8, 342, 16, 176, '#6b141a', '#1b0609', 2);
    rect(ctx, gPostX - 5, 348, 3, 164, '#991b1b');
    drawBevelPanel(ctx, gPostX - 11, 338, 22, 9, '#1c1724', '#08060c', 2);
    // Iron hook arm extending out to hold the forbidden 100th white ghost lantern
    drawBevelPanel(ctx, gPostX + 6, 356, 32, 6, '#27272a', '#09090b', 1);
    drawPixelLine(ctx, gLanternX, 362, lx, gLanternTopY, '#0f172a', 2);

    // Cold spectral pale-cyan ghost halo (explicitly NO warm ground shadow beneath!)
    drawPixelGlow(ctx, lx, gLanternTopY + 20, 56 * Math.max(0.4, gFlicker), 48 * Math.max(0.4, gFlicker), '#06b6d4', 0.36 * Math.max(0.3, gFlicker), 4);
    drawPixelGlow(ctx, lx, gLanternTopY + 20, 28 * Math.max(0.4, gFlicker), 26 * Math.max(0.4, gFlicker), '#a5f3fc', 0.38 * Math.max(0.3, gFlicker), 3);

    // Black lacquered top/bottom lantern collars
    drawBevelPanel(ctx, lx - 10, gLanternTopY - 3, 20, 5, '#0f172a', '#020617', 1);
    drawBevelPanel(ctx, lx - 10, gLanternTopY + 34, 20, 5, '#0f172a', '#020617', 1);
    // Pale bleached bone-white & cyan ribbed ghost-paper lantern body
    fillRoundedPixelRect(ctx, lx - 14, gLanternTopY + 1, 28, 34, 6, '#082f49');
    fillRoundedPixelRect(ctx, lx - 12, gLanternTopY + 3, 24, 30, 5, '#cffafe');
    fillRoundedPixelRect(ctx, lx - 8, gLanternTopY + 7, 16, 22, 3, '#67e8f9');
    fillRoundedPixelRect(ctx, lx - 4, gLanternTopY + 11, 8, 13, 2, '#ffffff');
    // Subtle dark ribs + jagged black taboo fissure across the white paper
    for (let ry = gLanternTopY + 9; ry < gLanternTopY + 30; ry += 6) {
      hline(ctx, lx - 11, lx + 11, ry, 'rgba(14, 116, 144, 0.45)');
    }
    drawPixelLine(ctx, lx - 3, gLanternTopY + 7, lx + 2, gLanternTopY + 17, '#0f172a', 2);
    drawPixelLine(ctx, lx + 2, gLanternTopY + 17, lx - 2, gLanternTopY + 27, '#0f172a', 2);
    // Frayed pale silk tassel & rising spectral cyan wisps
    rect(ctx, lx - 1, gLanternTopY + 39, 2, 11, '#67e8f9');
    rect(ctx, lx - 2, gLanternTopY + 41, 4, 2, '#0e7490');
    for (let w = 0; w < 3; w++) {
      const wp = (t * 0.9 + w * 0.34) % 1;
      const wx = lx - 6 + w * 6 + Math.round(Math.sin(t * 5 + w) * 3);
      const wy = Math.round(gLanternTopY - 4 - wp * 26);
      ctx.fillStyle = `rgba(165, 243, 252, ${((1 - wp) * 0.78).toFixed(2)})`;
      ctx.fillRect(wx, wy, 3, 4);
    }
  }

  // Swaying vermilion chochin lanterns flanking the Torii gate
  drawHiResChochinLantern(ctx, 368, 274, 24, 34, t, { cordLen: 22, swayAmp: 3.4 });
  drawHiResChochinLantern(ctx, 816, 274, 24, 34, t, { cordLen: 22, swayAmp: 3.4 });

  // 7. Sculpted Ancient Autumn Maple Trees Framing Both Sides (Gnarled Bark + Cascading 5-Lobe Leaf Sprays!)
  // Left gnarled curved maple trunk with grooved bark & mossy roots
  for (let ty = 104; ty <= 518; ty += 2) {
    const frac = (ty - 104) / 414;
    const twist = Math.round(Math.sin(frac * 3.4) * 5);
    const trunkW = Math.round(34 + frac * 14 + (frac > 0.82 ? (frac - 0.82) * 76 : 0));
    rect(ctx, 0, ty, trunkW + twist + 2, 2, '#140808');
    rect(ctx, 0, ty, trunkW + twist, 2, '#3a1c16');
    rect(ctx, Math.max(2, trunkW + twist - 10), ty, 7, 2, '#5e3024');
    if (hash2d(ty, 31) > 0.68) {
      rect(ctx, 8 + (ty % 16), ty, 4, 2, '#240f0c');
    }
  }
  rect(ctx, 18, 496, 18, 6, '#3f6d37');
  rect(ctx, 22, 494, 10, 3, '#65a34e');
  // Reaching gnarled left boughs & forked twigs
  drawGnarledBranch(ctx, 26, 158, 252, 54, 18, 4, '#45221c', '#140808', 31, -14);
  drawGnarledBranch(ctx, 118, 102, 274, 92, 9, 2, '#45221c', '#140808', 33, -6);
  drawGnarledBranch(ctx, 32, 114, 186, 26, 12, 3, '#45221c', '#140808', 35, -10);

  // Right gnarled curved maple trunk with grooved bark & mossy roots
  for (let ty = 98; ty <= 518; ty += 2) {
    const frac = (ty - 98) / 420;
    const twist = Math.round(Math.sin(frac * 3.2 + 1.4) * 5);
    const trunkW = Math.round(34 + frac * 14 + (frac > 0.82 ? (frac - 0.82) * 76 : 0));
    const rx0 = HIRES_W - trunkW - twist;
    rect(ctx, rx0 - 2, ty, trunkW + twist + 2, 2, '#140808');
    rect(ctx, rx0, ty, trunkW + twist, 2, '#3a1c16');
    rect(ctx, rx0 + 3, ty, 7, 2, '#5e3024');
    if (hash2d(ty, 43) > 0.68) {
      rect(ctx, rx0 + 12 + (ty % 14), ty, 4, 2, '#240f0c');
    }
  }
  rect(ctx, HIRES_W - 38, 498, 18, 6, '#3f6d37');
  rect(ctx, HIRES_W - 34, 496, 10, 3, '#65a34e');
  // Reaching gnarled right boughs & forked twigs
  drawGnarledBranch(ctx, 1254, 150, 1010, 50, 18, 4, '#45221c', '#140808', 43, -14);
  drawGnarledBranch(ctx, 1152, 96, 998, 86, 9, 2, '#45221c', '#140808', 45, -6);
  drawGnarledBranch(ctx, 1246, 108, 1086, 22, 12, 3, '#45221c', '#140808', 47, -10);

  // Multi-tone 5-layer cascading 5-lobe maple leaf-spray canopies (ZERO smooth ellipses!)
  drawHiResMapleCanopy(ctx, 94, 56, 146, 74, '#3b0a14', '#881722', '#dc2626', '#f97316', '#fde047', 31, '#21070a', { ox: -70, oy: 48 });
  drawHiResMapleCanopy(ctx, 242, 46, 104, 54, '#3b0a14', '#7f1d1d', '#ef4444', '#fb923c', '#fef08a', 37, '#21070a', { ox: -54, oy: 26 });
  drawHiResMapleCanopy(ctx, 1186, 56, 148, 74, '#3b0a14', '#881722', '#dc2626', '#f97316', '#fde047', 43, '#21070a', { ox: 70, oy: 48 });
  drawHiResMapleCanopy(ctx, 1036, 44, 106, 54, '#3b0a14', '#7f1d1d', '#ef4444', '#fb923c', '#fef08a', 47, '#21070a', { ox: 54, oy: 26 });

  // 8. Moss-Edged Flagstone Courtyard & Fallen Maple Leaves
  drawHiResStoneFlagstones(ctx, 0, 516, HIRES_W, 120, '#49465c', '#1c1826', 68, 30, 53, true);
  // Warm amber lantern light reflection across flagstones
  drawPixelGlow(ctx, 592, 548, 220, 38, '#fb923c', 0.14, 3);
  for (let i = 0; i < 34; i++) {
    const lx = 48 + ((i * 73) % (HIRES_W - 96));
    const ly = 524 + ((i * 31) % 94);
    drawHiResMapleLeaf(
      ctx,
      lx,
      ly,
      i % 3 === 0 ? '#f97316' : i % 2 === 0 ? '#dc2626' : '#f59e0b',
      '#fde68a',
      1
    );
  }

  // Drifting 5-lobe autumn maple leaves
  drawHiResDriftingLeaves(ctx, t, 28, state.stageCue === 'maple_flurry' ? 1.85 : 1, 564);
}

// ============================================================================
// Scene 2: maple_teahouse (二境 · 枫影纸窗茶馆) — Native 1280×720
// ============================================================================

function drawMapleTeahouseSceneHiRes(ctx: CanvasRenderingContext2D, state: MapleRenderState): void {
  const t = state.time;

  // 1. Warm Traditional Coffered Cedar Ceiling & Timber Walls
  rect(ctx, 0, 0, HIRES_W, 92, '#1b100e');
  // Coffered timber rafters & cross-beams
  for (let bx = 36; bx < HIRES_W; bx += 164) {
    drawBevelPanel(ctx, bx, 0, 24, 92, '#422417', '#120907', 2);
    rect(ctx, bx + 4, 4, 4, 84, '#6b3b24');
  }
  drawBevelPanel(ctx, 0, 74, HIRES_W, 18, '#4e2b1b', '#140a07', 2);
  rect(ctx, 0, 77, HIRES_W, 3, '#7c482d');

  // Warm cedar plank & plaster interior back wall
  drawHiResWoodPlanks(ctx, 0, 92, HIRES_W, 424, '#3d2217', '#160b07', false, 26, 61);

  // Structural vertical hinoki timber posts dividing panels
  for (const px0 of [126, 466, 804, 1142]) {
    drawBevelPanel(ctx, px0, 90, 22, 426, '#4d2a1a', '#160b07', 2);
    rect(ctx, px0 + 4, 94, 4, 418, '#73422a');
  }

  // 2. Glowing Translucent Shoji Lattice Screens Silhouetted with Swaying Maple Branches!
  const drawHiResShojiPanel = (sx: number, sy: number, sw: number, sh: number, seed: number) => {
    // Outer dark cedar sliding track frame
    drawBevelPanel(ctx, sx - 6, sy - 6, sw + 12, sh + 12, '#4d2b1b', '#160a06', 2);
    // Lower solid cedar koshi-ita kick panel
    const paperH = Math.round(sh * 0.78);
    drawHiResWoodPlanks(ctx, sx, sy + paperH, sw, sh - paperH, '#593320', '#1c0e08', true, 24, seed + 5);

    // Glowing backlit cream-amber washi paper gradient
    rect(ctx, sx, sy, sw, paperH, '#f6dfb2');
    rect(ctx, sx, sy, sw, Math.round(paperH * 0.45), '#f2cb8a');
    rect(ctx, sx, sy, sw, Math.round(paperH * 0.18), '#e6b26a');
    // Subtle translucent handmade paper fiber lines
    for (let fy = sy + 10; fy < sy + paperH; fy += 18) {
      hline(ctx, sx + 4, sx + sw - 4, fy, 'rgba(255, 251, 235, 0.35)');
    }
    drawPixelGlow(ctx, sx + sw / 2, sy + paperH / 2, sw * 0.54, paperH * 0.5, '#fb923c', 0.24, 3);

    // Swaying exterior maple branch & crisp layered 5-lobe leaf silhouette behind paper!
    const sway = Math.round(Math.sin(t * 1.85 + seed) * 6);
    ctx.save();
    try {
      ctx.globalAlpha = 0.36;
      drawPixelLine(ctx, sx + 8, sy + 52, sx + sw - 26, sy + 24 + Math.round(sway * 0.4), '#4c1816', 6);
      drawPixelLine(ctx, sx + 74, sy + 42, sx + 146 + sway, sy + 92, '#4c1816', 4);
      const leafSpots: readonly [number, number, number][] = [
        [42, 34, 18],
        [96, 26, 22],
        [158, 42, 20],
        [212, 28, 18],
        [118, 78, 22],
        [172, 92, 18],
        [68, 86, 16],
      ];
      for (let li = 0; li < leafSpots.length; li++) {
        const [ox, oy, rad] = leafSpots[li]!;
        if (ox + rad < sw - 8) {
          drawShojiMapleLeafSilhouette(ctx, sx + ox + sway, sy + oy, rad, '#6b1c18', '#99281d', seed * 17 + li * 7);
        }
      }
    } finally {
      ctx.restore();
    }

    // Crisp kumiko shoji wooden grid mullions
    for (let gx = sx + 38; gx < sx + sw - 4; gx += 38) {
      rect(ctx, gx, sy, 4, paperH, '#4a291a');
      rect(ctx, gx + 1, sy, 1, paperH, '#78442a');
    }
    for (let gy = sy + 38; gy < sy + paperH - 4; gy += 38) {
      rect(ctx, sx, gy, sw, 4, '#4a291a');
      rect(ctx, sx, gy + 1, sw, 1, '#78442a');
    }
    rect(ctx, sx, sy + paperH - 2, sw, 5, '#3b1f13');
  };

  drawHiResShojiPanel(158, 114, 298, 288, 1);
  drawHiResShojiPanel(498, 114, 296, 288, 2);

  // 3. Tokonoma Alcove with Hanging Sumi-e Ink Scroll & Maple Ikebana (x = 836..1132)
  drawBevelPanel(ctx, 836, 108, 296, 398, '#362118', '#140a07', 3);
  // Warm ochre juraku-kabe clay alcove plaster wall
  rect(ctx, 846, 118, 276, 332, '#5c4230');
  for (let py0 = 122; py0 < 448; py0 += 8) {
    const shade = (hash2d(py0, 77) - 0.5) * 0.08;
    rect(ctx, 846, py0, 276, 4, shadeHex('#5c4230', shade));
  }
  // Raised polished dark-keyaki tokonoma dais
  drawBevelPanel(ctx, 840, 444, 288, 62, '#4a2315', '#140805', 2);
  rect(ctx, 844, 448, 280, 6, '#7c3f24');

  // Hanging Sumi-e Ink Scroll (Kakejiku) centered in Tokonoma
  const scX = 944;
  drawPixelLine(ctx, scX + 46, 122, scX + 22, 138, '#d6b26e', 2);
  drawPixelLine(ctx, scX + 46, 122, scX + 70, 138, '#d6b26e', 2);
  // Gold brocade silk mount
  drawBevelPanel(ctx, scX, 138, 92, 198, '#8a6d43', '#291c0f', 2);
  rect(ctx, scX - 6, 136, 104, 6, '#3b2012'); // top wooden dowel
  rect(ctx, scX - 8, 334, 108, 8, '#3b2012'); // bottom weighted roller
  rect(ctx, scX - 8, 335, 6, 6, '#eab308');
  rect(ctx, scX + 94, 335, 6, 6, '#eab308');
  // Ivory rice-paper painting panel
  rect(ctx, scX + 10, 158, 72, 154, '#f7eed9');
  // Sumi-e ink painting: harvest moon, misty peaks & red maple sprig!
  fillPixelEllipse(ctx, scX + 60, 184, 11, 11, '#fde68a');
  // Ink mountain wash
  for (let mx = 0; mx < 68; mx += 2) {
    const mh = 22 + Math.round(Math.sin(mx * 0.09) * 16 + Math.cos(mx * 0.17) * 8);
    rect(ctx, scX + 12 + mx, 308 - mh, 2, mh, mx < 36 ? '#334155' : '#475569');
  }
  drawPixelLine(ctx, scX + 14, 218, scX + 54, 200, '#1e293b', 3);
  drawHiResMapleLeaf(ctx, scX + 36, 200, '#dc2626', '#f87171', 2);
  drawHiResMapleLeaf(ctx, scX + 52, 206, '#ea580c', '#fdba74', 1);
  // Crimson artist hankou seal stamp
  rect(ctx, scX + 18, 286, 7, 7, '#dc2626');
  px(ctx, scX + 20, 288, '#fef3c7');
  px(ctx, scX + 22, 290, '#fef3c7');

  // Celadon ceramic ikebana vase + autumn maple sprig on Tokonoma dais
  fillPixelEllipse(ctx, 886, 424, 15, 20, '#163632');
  fillPixelEllipse(ctx, 886, 424, 13, 18, '#2d7a6e');
  fillPixelEllipse(ctx, 882, 418, 5, 9, '#5eead4');
  drawBevelPanel(ctx, 878, 398, 16, 10, '#2d7a6e', '#163632', 1);
  drawPixelLine(ctx, 886, 398, 868, 360, '#3b1d12', 3);
  drawPixelLine(ctx, 886, 398, 906, 366, '#3b1d12', 3);
  drawHiResMapleLeaf(ctx, 866, 358, '#ef4444', '#fca5a5', 2);
  drawHiResMapleLeaf(ctx, 884, 370, '#f97316', '#fed7aa', 2);
  drawHiResMapleLeaf(ctx, 908, 362, '#dc2626', '#f87171', 2);

  // 4. Swaying Red Paper Chochin Lanterns Beneath Timber Rafters
  drawHiResChochinLantern(ctx, 306, 108, 24, 34, t, { cordLen: 18, swayAmp: 3.0 });
  drawHiResChochinLantern(ctx, 646, 104, 28, 38, t, { cordLen: 14, swayAmp: 2.6 });
  drawHiResChochinLantern(ctx, 988, 108, 24, 34, t, { cordLen: 18, swayAmp: 3.0 });

  // 5. RULE ② HERO PROP: Low Lacquered Chabudai Tea Table + Steaming Tetsubin + Amber Tea + Wagashi + Shadowless White Cup
  // Matches `hs_amber_tea` centered at logical (224, 206) -> hi-res (448, 412)
  drawBevelPanel(ctx, 344, 428, 220, 22, '#7f1d1d', '#240709', 2);
  rect(ctx, 348, 431, 212, 5, '#b91c1c');
  rect(ctx, 348, 431, 212, 2, '#f87171'); // lacquered sheen
  // Curved carved legs with gold clasps
  drawBevelPanel(ctx, 362, 448, 20, 68, '#5c1418', '#1c0507', 2);
  drawBevelPanel(ctx, 526, 448, 20, 68, '#5c1418', '#1c0507', 2);
  rect(ctx, 362, 450, 20, 4, '#eab308');
  rect(ctx, 526, 450, 20, 4, '#eab308');
  // Ground table shadow
  ctx.save();
  try {
    ctx.globalAlpha = 0.34;
    fillPixelEllipse(ctx, 454, 516, 108, 10, '#12080a');
  } finally {
    ctx.restore();
  }

  // Cast-iron Tetsubin Teapot with dimpled arare texture & arched handle
  fillPixelEllipse(ctx, 404, 428, 26, 5, 'rgba(18, 8, 10, 0.55)');
  fillRoundedPixelRect(ctx, 380, 392, 46, 36, 9, '#09090b');
  fillRoundedPixelRect(ctx, 383, 395, 40, 30, 7, '#27272a');
  rect(ctx, 387, 398, 14, 6, '#52525b');
  // Iron dimple dots
  for (let dx = 388; dx <= 416; dx += 6) {
    px(ctx, dx, 408, '#52525b');
    px(ctx, dx + 2, 414, '#3f3f46');
  }
  // Spout & arched iron handle
  drawBevelPanel(ctx, 422, 402, 16, 8, '#27272a', '#09090b', 1);
  drawPixelLine(ctx, 388, 394, 394, 378, '#18181b', 4);
  drawPixelLine(ctx, 394, 378, 412, 378, '#18181b', 4);
  drawPixelLine(ctx, 412, 378, 418, 394, '#18181b', 4);
  rect(ctx, 398, 387, 10, 6, '#52525b'); // lid knob

  // Animated rising white tea steam ribbons
  const steamBoost = state.stageCue === 'tea_steam' ? 1.5 : 1;
  for (let s = 0; s < 6; s++) {
    const p = (t * 0.65 * steamBoost + s * 0.17) % 1;
    const sx = 414 + (s % 3) * 18 + Math.round(Math.sin(p * 6.5 + s) * 6);
    const sy = Math.round(388 - p * 74);
    const alpha = Math.sin(p * Math.PI) * 0.72;
    ctx.fillStyle = `rgba(254, 243, 199, ${alpha.toFixed(2)})`;
    ctx.fillRect(sx, sy, 4, 7);
    ctx.fillRect(sx + 2, sy - 4, 3, 5);
  }

  // Glowing Warm Amber Hojicha Cup (WITH crisp dark cast shadow underneath!)
  fillPixelEllipse(ctx, 464, 428, 16, 4, 'rgba(18, 8, 10, 0.62)');
  drawBevelPanel(ctx, 450, 408, 26, 20, '#78350f', '#240f04', 2);
  rect(ctx, 454, 410, 18, 5, '#f59e0b');
  rect(ctx, 457, 411, 10, 2, '#fef08a');
  drawPixelGlow(ctx, 463, 414, 34, 24, '#f59e0b', 0.32, 3);

  // Lacquered Wagashi Plate with Matcha & Maple Sweets!
  drawBevelPanel(ctx, 480, 421, 28, 7, '#1e1b26', '#09080f', 1);
  fillPixelEllipse(ctx, 489, 417, 6, 5, '#fb7185'); // sakura-maple wagashi
  px(ctx, 489, 415, '#fef08a');
  fillPixelEllipse(ctx, 500, 418, 6, 5, '#22c55e'); // matcha wagashi
  px(ctx, 499, 416, '#bbf7d0');

  // TABOO TRAP ② (`maple_shadowless_cup`): Isolated pale shadowless white porcelain teacup perched ominously
  // on the far-right corner lip of the low teahouse table (hi-res cx=526, cy=446 -> logical x≈263, y≈223, hitbox x≈262, y≈226)!
  {
    const cupX = 513;
    const cupY = 434;
    const cupPulse = 0.72 + 0.28 * Math.sin(t * 4.6);
    // Dark lacquered right-edge corner tray extension isolating the taboo teacup from safe amber tea
    drawBevelPanel(ctx, 505, 444, 46, 14, '#3b0b12', '#120306', 2);
    rect(ctx, 508, 446, 40, 3, '#7f1d1d');
    // Subtle dark crimson wax/tea ring stain on the right table edge (NO normal cast shadow beneath cup!)
    rect(ctx, cupX - 3, cupY + 17, 32, 4, '#450a0a');
    rect(ctx, cupX + 22, cupY + 20, 3, 9, '#7f1d1d');
    // Stark pale white porcelain cup with chilling ghost-cyan glow & hairline crimson crack
    drawPixelGlow(ctx, cupX + 13, cupY + 8, 30 * cupPulse, 24 * cupPulse, '#a5f3fc', 0.32 * cupPulse, 3);
    drawBevelPanel(ctx, cupX, cupY, 26, 20, '#f8fafc', '#475569', 2);
    rect(ctx, cupX + 4, cupY + 2, 18, 5, '#cffafe');
    rect(ctx, cupX + 7, cupY + 3, 10, 2, '#ffffff');
    // Jagged dark-crimson porcelain hairline crack down front of teacup
    drawPixelLine(ctx, cupX + 14, cupY + 4, cupX + 11, cupY + 12, '#991b1b', 2);
    drawPixelLine(ctx, cupX + 11, cupY + 12, cupX + 16, cupY + 18, '#450a0a', 1);
    // Unnatural cold ghostly vapor curling eerily off the shadowless tea
    for (let v = 0; v < 3; v++) {
      const vp = (t * 0.75 + v * 0.33) % 1;
      const vx = cupX + 7 + v * 5 + Math.round(Math.sin(t * 4.2 + v * 1.9) * 3);
      const vy = Math.round(cupY - 2 - vp * 26);
      ctx.fillStyle = `rgba(186, 230, 253, ${((1 - vp) * 0.62).toFixed(2)})`;
      ctx.fillRect(vx, vy, 3, 5);
    }
  }

  // 6. RULE ③ HERO PROP: Storyteller's Lectern + Animated Unfurling Lantern Tally Scroll + Clappers
  // Matches `hs_lantern_count` centered at logical (348, 196) -> hi-res (696, 392)
  drawBevelPanel(ctx, 642, 410, 116, 106, '#4e2918', '#170b06', 3);
  // Indigo & gold brocade lectern runner drape
  drawBevelPanel(ctx, 668, 414, 64, 88, '#1e3a5f', '#0f172a', 2);
  rect(ctx, 672, 418, 4, 80, '#eab308');
  rect(ctx, 724, 418, 4, 80, '#eab308');
  drawHiResMapleLeaf(ctx, 700, 456, '#ef4444', '#fde047', 2);
  // Beveled cedar lectern desktop
  drawBevelPanel(ctx, 628, 396, 144, 18, '#6e3b22', '#170b06', 2);
  rect(ctx, 632, 399, 136, 4, '#9a5a36');

  // Animated Lantern-Tally Parchment Scroll (`scrollUnfurled`: 0 = rolled compact -> 1 = unfurled glowing inspected state!)
  {
    const unfurl = clamp01(state.scrollUnfurled ?? 0);
    const scW = Math.round(62 + unfurl * 42); // 62 -> 104
    const scH = Math.round(24 + unfurl * 32); // 24 -> 56 (drapes visibly down over lectern lip!)
    const scX = Math.round(690 - scW / 2);
    const scY = Math.round(372 - unfurl * 6);
    if (unfurl > 0.04) {
      const glowPulse = 0.8 + 0.2 * Math.sin(t * 5.2);
      drawPixelGlow(ctx, 690, scY + scH * 0.5, 72 * unfurl * glowPulse, 44 * unfurl * glowPulse, '#fbbf24', 0.34 * unfurl, 4);
      drawPixelGlow(ctx, 690, scY + scH * 0.5, 42 * unfurl, 28 * unfurl, '#fef08a', 0.28 * unfurl, 3);
    } else {
      drawPixelGlow(ctx, 690, 383, 40, 20, '#fb923c', 0.16, 2);
    }
    drawBevelPanel(ctx, scX, scY, scW, scH, unfurl > 0.2 ? '#fef9c3' : '#f3e2b3', '#78350f', 2);
    // Left & right sliding lacquered wooden scroll rollers
    rect(ctx, scX - 6, scY - 2, 7, scH + 4, '#451a03');
    rect(ctx, scX + scW - 1, scY - 2, 7, scH + 4, '#451a03');
    rect(ctx, scX - 5, scY, 3, scH, '#b45309');
    rect(ctx, scX + scW, scY, 3, scH, '#b45309');
    // Top row of crimson lantern tally icons
    const iconCount = unfurl > 0.45 ? 5 : 3;
    const iconStart = scX + 10;
    const iconStep = Math.max(14, Math.floor((scW - 22) / Math.max(1, iconCount)));
    for (let i = 0; i < iconCount; i++) {
      const lx = iconStart + i * iconStep;
      const is100th = unfurl > 0.5 && i === iconCount - 1;
      rect(ctx, lx, scY + 7, 8, 11, is100th ? '#06b6d4' : '#dc2626');
      rect(ctx, lx + 2, scY + 9, 4, 6, is100th ? '#ecfeff' : '#fef08a');
      rect(ctx, lx + 1, scY + 5, 6, 2, '#1e1b26');
      rect(ctx, lx + 1, scY + 18, 6, 2, '#1e1b26');
    }
    // Revealed lower century-old red-ink tally notes & glowing vermilion seal once unfurled!
    if (unfurl > 0.35) {
      const revealAlpha = clamp01((unfurl - 0.35) / 0.65);
      ctx.save();
      try {
        ctx.globalAlpha = revealAlpha;
        rect(ctx, scX + 10, scY + 25, scW - 34, 3, '#991b1b');
        rect(ctx, scX + 10, scY + 32, scW - 44, 3, '#b91c1c');
        rect(ctx, scX + 10, scY + 39, scW - 28, 3, '#7f1d1d');
        // Glowing crimson-gold shrine hankou seal stamp
        rect(ctx, scX + scW - 20, scY + scH - 18, 12, 12, '#dc2626');
        rect(ctx, scX + scW - 18, scY + scH - 16, 8, 8, '#fef08a');
        rect(ctx, scX + scW - 16, scY + scH - 14, 4, 4, '#dc2626');
      } finally {
        ctx.restore();
      }
    }
  }
  // Hardwood storyteller clapper (惊堂木)
  drawBevelPanel(ctx, 748, 386, 20, 11, '#92400e', '#260e04', 2);
  rect(ctx, 751, 388, 14, 2, '#f59e0b');

  // 7. Woven Tatami Mats with Dark Indigo-Gold Brocade Borders (y = 516..636)
  rect(ctx, 0, 516, HIRES_W, 120, '#9a8e56');
  for (let tx = 0; tx < HIRES_W; tx += 256) {
    // Upper tatami row
    rect(ctx, tx, 516, 256, 56, '#a69a60');
    // Lower staggered tatami row
    rect(ctx, tx, 572, 256, 64, '#948850');
    // Fine woven rush-straw pixel lines
    for (let ry = 518; ry < 634; ry += 4) {
      hline(ctx, tx + 8, tx + 248, ry, ry < 572 ? 'rgba(116, 102, 54, 0.28)' : 'rgba(92, 82, 42, 0.3)');
    }
    // Dark indigo-brocade heri borders with tiny gold diamond weave
    rect(ctx, tx, 516, 8, 120, '#231e36');
    rect(ctx, tx, 570, 256, 7, '#231e36');
    for (let gy = 522; gy < 632; gy += 12) {
      rect(ctx, tx + 3, gy, 2, 2, '#ca8a04');
    }
    for (let gx = tx + 12; gx < tx + 250; gx += 16) {
      rect(ctx, gx, 573, 3, 2, '#ca8a04');
    }
  }
  // Plush Crimson Silk Zabuton Seating Cushions with Gold Corner Tassels
  const drawZabuton = (zx: number, zy: number, zw: number, zh: number) => {
    drawBevelPanel(ctx, zx, zy, zw, zh, '#991b1b', '#33080a', 2);
    rect(ctx, zx + 4, zy + 4, zw - 8, zh - 8, '#b91c1c');
    rect(ctx, zx + 6, zy + 5, zw - 12, 3, '#ef4444');
    rect(ctx, zx + Math.floor(zw / 2) - 2, zy + Math.floor(zh / 2) - 1, 4, 3, '#7f1d1d');
    // Corner gold silk tassels
    rect(ctx, zx - 2, zy + zh - 4, 4, 4, '#f59e0b');
    rect(ctx, zx + zw - 2, zy + zh - 4, 4, 4, '#f59e0b');
  };
  drawZabuton(258, 534, 72, 28);
  drawZabuton(888, 534, 76, 28);
}

// ============================================================================
// Scene 3: umbrella_workshop (三境 · 油纸伞工坊) — Native 1280×720
// ============================================================================

function drawUmbrellaWorkshopSceneHiRes(ctx: CanvasRenderingContext2D, state: MapleRenderState): void {
  const t = state.time;

  // 1. Timber Beamed Rafters & Artisanal Craft Workshop Walls
  rect(ctx, 0, 0, HIRES_W, 88, '#1a1116');
  // Exposed diagonal & vertical ceiling trusses + horizontal bamboo drying poles
  for (let bx = 48; bx < HIRES_W; bx += 180) {
    drawBevelPanel(ctx, bx, 0, 22, 88, '#3b2118', '#120807', 2);
  }
  drawBevelPanel(ctx, 0, 66, HIRES_W, 14, '#854d0e', '#241206', 2); // upper bamboo drying rail
  rect(ctx, 0, 69, HIRES_W, 3, '#ca8a04');

  // Warm planked workshop back walls
  drawHiResWoodPlanks(ctx, 0, 88, HIRES_W, 428, '#33201e', '#140a0a', false, 28, 83);

  // 2. Lattice Workshop Window Overlooking Misty Autumn Maple Night (x = 816..1136, y = 104..294)
  drawBevelPanel(ctx, 816, 104, 320, 190, '#4d2b1c', '#140a07', 3);
  rect(ctx, 824, 112, 304, 174, '#181833');
  rect(ctx, 824, 194, 304, 92, '#241b3c');
  // Glowing autumn moon peeking through window corner
  fillPixelEllipse(ctx, 1072, 148, 18, 18, '#fde047');
  fillPixelEllipse(ctx, 1068, 145, 13, 13, '#fef9c3');
  // Exterior gnarled maple branch & scalloped 5-lobe foliage framed through lattice window
  drawGnarledBranch(ctx, 824, 174, 944, 134, 9, 3, '#45221c', '#140808', 71, -8);
  drawHiResMapleCanopy(ctx, 888, 152, 74, 42, '#3b0a14', '#7f1d1d', '#dc2626', '#f97316', '#fde047', 71, '#21070a', { ox: -48, oy: 18 });
  // Rolling autumn night mist outside lattice window
  for (let m = 0; m < 5; m++) {
    const mx = 828 + ((m * 64 + Math.floor(t * 24)) % 240);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
    ctx.fillRect(mx, 224 + (m % 2) * 20, 64, 14);
  }
  // Crisp lattice mullions
  for (let gx = 860; gx < 1124; gx += 38) {
    rect(ctx, gx, 112, 4, 174, '#4d2b1c');
    rect(ctx, gx + 1, 112, 1, 174, '#7c472d');
  }
  rect(ctx, 824, 196, 304, 6, '#4d2b1c');
  rect(ctx, 824, 197, 304, 2, '#7c472d');

  // 3. Dozens of Richly Patterned Crimson, Gold & Indigo Wagasa Drying from Bamboo Racks!
  // Back row: tilted front-facing rosette wagasa showing full 12-spoke painted art!
  const backRosetteWagasa: readonly {
    x: number;
    y: number;
    r: number;
    c: string;
    a: string;
    rim: string;
    spd: number;
  }[] = [
    { x: 118, y: 186, r: 44, c: '#1d4ed8', a: '#93c5fd', rim: '#eff6ff', spd: 0.25 },
    { x: 288, y: 174, r: 48, c: '#d97706', a: '#fde047', rim: '#fffbeb', spd: -0.22 },
    { x: 470, y: 162, r: 46, c: '#991b1b', a: '#fca5a5', rim: '#fef3c7', spd: 0.2 },
    { x: 650, y: 176, r: 44, c: '#2563eb', a: '#bfdbfe', rim: '#ffffff', spd: -0.24 },
    { x: 1186, y: 182, r: 42, c: '#b91c1c', a: '#fde047', rim: '#fffbeb', spd: 0.28 },
  ];
  for (const u of backRosetteWagasa) {
    rect(ctx, u.x - 1, 78, 2, u.y - u.r - 74, '#78350f');
    drawHiResWagasaFront(ctx, u.x, u.y, u.r, u.c, u.a, u.rim, t * u.spd + u.x * 0.01);
  }

  // Front row: richly shaded domed side-view wagasa hanging & swaying gently
  const hangingSideWagasa: readonly {
    x: number;
    y: number;
    r: number;
    c: string;
    a: string;
    tr: string;
  }[] = [
    { x: 202, y: 170, r: 68, c: '#b91c1c', a: '#7f1d1d', tr: '#fbbf24' },
    { x: 374, y: 152, r: 74, c: '#dc2626', a: '#991b1b', tr: '#fde047' },
    { x: 560, y: 142, r: 70, c: '#ea580c', a: '#9a3412', tr: '#fef08a' },
    { x: 734, y: 164, r: 66, c: '#1e40af', a: '#1e3a8a', tr: '#fde047' },
    { x: 1054, y: 160, r: 64, c: '#dc2626', a: '#7f1d1d', tr: '#fbbf24' },
  ];
  for (const u of hangingSideWagasa) {
    const sw = Math.sin(t * 1.7 + u.x * 0.015) * 4.5;
    drawPixelLine(ctx, u.x, 78, u.x + sw, u.y - Math.round(u.r * 0.56) - 6, '#78350f', 2);
    drawHiResWagasaSide(ctx, u.x, u.y, u.r, u.c, u.a, u.tr, sw);
  }

  // 4. Lacquered Wall Shelf of Painted Fox Masks + Drying Mini Lanterns (x = 122..362, y = 264..516)
  drawBevelPanel(ctx, 122, 262, 240, 254, '#472519', '#140906', 3);
  rect(ctx, 128, 268, 228, 242, '#2a140e');
  // 3 horizontal red-lacquered shelf boards
  for (const sy of [332, 404, 466]) {
    drawBevelPanel(ctx, 126, sy, 232, 10, '#7f1d1d', '#1f0708', 2);
    rect(ctx, 130, sy + 2, 224, 2, '#ef4444');
  }
  // Top shelf: 4 Hand-Painted Kitsune Fox Masks!
  drawHiResFoxMask(ctx, 162, 304, 0.72, 'crimson');
  drawHiResFoxMask(ctx, 214, 304, 0.72, 'gold');
  drawHiResFoxMask(ctx, 266, 304, 0.72, 'indigo');
  drawHiResFoxMask(ctx, 318, 304, 0.72, 'crimson');
  // Middle shelf: 3 Glowing Finished Red Paper Chochin Lanterns!
  drawHiResChochinLantern(ctx, 172, 352, 20, 28, t, { cordLen: 0, swayAmp: 0, tassel: false });
  drawHiResChochinLantern(ctx, 242, 352, 20, 28, t, { cordLen: 0, swayAmp: 0, tassel: false });
  drawHiResChochinLantern(ctx, 312, 352, 20, 28, t, { cordLen: 0, swayAmp: 0, tassel: false });
  // Lower shelf: Pigment jars, paste pots & folded cream washi stacks
  const shelfJars: readonly [number, string, string][] = [
    [146, '#dc2626', '#fca5a5'],
    [180, '#f59e0b', '#fef08a'],
    [214, '#2563eb', '#93c5fd'],
  ];
  for (const [jx, col, hi] of shelfJars) {
    drawBevelPanel(ctx, jx, 434, 24, 32, '#5c331c', '#1c0e07', 2);
    rect(ctx, jx + 3, 436, 18, 12, col);
    rect(ctx, jx + 5, 437, 8, 4, hi);
  }
  // Stacked translucent cream washi sheets
  drawBevelPanel(ctx, 256, 438, 86, 28, '#fef3c7', '#451a03', 2);
  for (let wy = 444; wy < 462; wy += 5) {
    hline(ctx, 260, 338, wy, '#d6c5a0');
  }

  // Barrel of bundled bamboo umbrella ribs on right of workbench
  drawBevelPanel(ctx, 718, 434, 48, 82, '#5c351e', '#1c0e07', 2);
  rect(ctx, 718, 452, 48, 6, '#334155');
  rect(ctx, 718, 488, 48, 6, '#334155');
  for (let b = 0; b < 7; b++) {
    drawPixelLine(ctx, 728 + b * 5, 434, 716 + b * 8, 384 - (b % 3) * 10, '#ca8a04', 3);
    px(ctx, 716 + b * 8, 384 - (b % 3) * 10, '#fef08a');
  }

  // 5. RULE ④ HERO PROP: Beveled Craft Workbench + Newly Painted Crimson-Gold Maple Wagasa!
  // Matches `hs_red_umbrella` centered at logical (276, 198) -> hi-res (552, 396)
  drawBevelPanel(ctx, 436, 424, 244, 92, '#4c2c1b', '#170c06', 3);
  rect(ctx, 456, 450, 204, 58, '#2b160c'); // open lower craft shelf
  // Bundled bamboo ribs resting on lower shelf
  for (let r = 0; r < 5; r++) {
    rect(ctx, 472, 486 + r * 4, 168, 2, r % 2 === 0 ? '#ca8a04' : '#a16207');
  }
  // Thick beveled oak worktop
  drawBevelPanel(ctx, 422, 412, 272, 18, '#6e4026', '#170c06', 2);
  rect(ctx, 426, 415, 264, 4, '#9a5f3b');

  // Standing Hero Crimson-Gold Maple Wagasa displayed prominently above workbench!
  // Visually flips & unfurls from closed side-view into gleaming inspected hollow-core rosette once examined (`wagasaInspected: 0 -> 1`)!
  {
    const inspected = clamp01(state.wagasaInspected ?? (state.hasRedUmbrella ? 1 : 0));
    const liftY = Math.round(inspected * 12);
    if (inspected < 0.45) {
      const sway = Math.sin(t * 2.1) * 2.5 + inspected * 12;
      drawPixelGlow(ctx, 552, 368 - liftY, 108, 76, '#ef4444', 0.3, 4);
      drawPixelGlow(ctx, 552, 368 - liftY, 64, 46, '#fde047', 0.22, 3);
      drawHiResWagasaSide(ctx, 552, 376 - liftY, 80, '#dc2626', '#991b1b', '#fde047', sway);
    } else {
      const rev = clamp01((inspected - 0.45) / 0.55);
      const pulse = 0.86 + 0.14 * Math.sin(t * 5.0);
      const rad = Math.round(52 + rev * 14);
      const cy = 358 - Math.round(rev * 6);
      // Warm crimson-gold + eerie revealed pale-cyan hollow core aura
      drawPixelGlow(ctx, 552, cy, 124 * pulse, 98 * pulse, '#ef4444', 0.34 * pulse, 4);
      drawPixelGlow(ctx, 552, cy, 84 * pulse, 72 * pulse, '#fde047', 0.28 * pulse, 3);
      // Flipped-open full 12-spoke crimson-gold rosette wagasa spinning gently!
      drawHiResWagasaFront(ctx, 552, cy, rad, '#dc2626', '#991b1b', '#fde047', t * 0.65);
      // Exposed hollow white-flame spirit core inside the umbrella hub!
      drawPixelGlow(ctx, 552, cy, 34 * pulse, 34 * pulse, '#67e8f9', 0.46 * rev, 3);
      drawPixelEllipseRing(ctx, 552, cy, 16, 16, '#fef08a', 2);
      fillPixelEllipse(ctx, 552, cy, 9, 9, '#083344');
      fillPixelEllipse(ctx, 552, cy, 6, 6, '#67e8f9');
      fillPixelEllipse(ctx, 552, cy, 3, 3, '#ffffff');
      // Orbiting golden inspection shimmer motes
      for (let m = 0; m < 6; m++) {
        const ang = t * 2.4 + (m * Math.PI) / 3;
        const mx = Math.round(552 + Math.cos(ang) * (rad + 14));
        const my = Math.round(cy + Math.sin(ang) * (rad * 0.72));
        rect(ctx, mx - 2, my - 2, 4, 4, m % 2 === 0 ? '#fef08a' : '#67e8f9');
      }
    }
  }

  // Workbench pigment bowls, brushes, bamboo ribs & paste jar
  // Cinnabar red pigment bowl + gold leaf saucer + indigo inkstone
  drawBevelPanel(ctx, 436, 396, 34, 16, '#1e293b', '#09090b', 2);
  rect(ctx, 442, 399, 22, 6, '#dc2626');
  rect(ctx, 445, 400, 10, 2, '#fca5a5');
  drawBevelPanel(ctx, 476, 400, 24, 12, '#78350f', '#240f04', 2);
  rect(ctx, 480, 402, 16, 5, '#f59e0b');
  rect(ctx, 483, 403, 8, 2, '#fef08a');
  // Bamboo calligraphy brushes dipped in vermilion & gold
  drawPixelLine(ctx, 608, 404, 656, 398, '#a16207', 4);
  rect(ctx, 654, 394, 12, 7, '#ef4444');
  drawPixelLine(ctx, 616, 410, 668, 408, '#78350f', 3);
  rect(ctx, 666, 406, 10, 5, '#fde047');
  // Ceramic persimmon-oil paste jar
  drawBevelPanel(ctx, 584, 392, 20, 20, '#d6c5a0', '#3b2414', 2);
  rect(ctx, 588, 395, 12, 4, '#b45309');

  // Warm hanging craftsman lantern above right side of workbench
  drawHiResChochinLantern(ctx, 784, 272, 24, 34, t, { cordLen: 84, swayAmp: 2.8 });

  // 6. Aged Hardwood Studio Floor + Crimson/Gold Paint Flecks + Drifting Dust/Ember Motes
  drawHiResWoodPlanks(ctx, 0, 516, HIRES_W, 120, '#362018', '#140a07', false, 20, 91);
  // Subtle paint flecks near workbench
  for (let p = 0; p < 16; p++) {
    const fx = 420 + ((p * 37) % 280);
    const fy = 526 + ((p * 23) % 72);
    rect(ctx, fx, fy, 4, 2, p % 2 === 0 ? '#dc2626' : '#eab308');
  }

  // Drifting autumn floor mist curls
  for (let m = 0; m < 7; m++) {
    const mx = ((m * 212 + Math.floor(t * 28)) % (HIRES_W + 180)) - 90;
    ctx.fillStyle =
      state.stageCue === 'mist_umbrella'
        ? 'rgba(226, 232, 240, 0.22)'
        : 'rgba(226, 232, 240, 0.09)';
    ctx.fillRect(mx, 496 + (m % 2) * 24, 136, 18);
  }

  // Floating warm lantern dust & golden ember motes
  for (let e = 0; e < 24; e++) {
    const ex = 80 + ((e * 93 + Math.floor(t * (10 + (e % 3) * 6))) % (HIRES_W - 160));
    const ey = 120 + ((e * 53 - Math.floor(t * 14) + 380) % 380);
    const tw = 0.35 + 0.65 * Math.sin(t * 3.4 + e * 1.7);
    ctx.fillStyle =
      e % 3 === 0
        ? `rgba(251, 146, 60, ${(tw * 0.78).toFixed(2)})`
        : `rgba(254, 240, 138, ${(tw * 0.72).toFixed(2)})`;
    ctx.fillRect(ex, ey, e % 4 === 0 ? 3 : 2, e % 4 === 0 ? 3 : 2);
  }
}

// ============================================================================
// Scene 4: bamboo_fox_shrine (四境 · 月下竹林狐社) — Native 1280×720
// ============================================================================

function drawBambooFoxShrineSceneHiRes(ctx: CanvasRenderingContext2D, state: MapleRenderState): void {
  const t = state.time;

  // 1. Ethereal Bayer 4×4 Dithered Moonlit Night Sky
  drawHiResSkyAndMoon(
    ctx,
    'bamboo_moonlit_v1',
    396,
    ['#07101c', '#0c1e2c', '#13303a', '#1b4448'],
    t,
    { x: 320, y: 122, r: 44, golden: false }
  );

  // Silver-jade bamboo forest misty depth backdrop
  rect(ctx, 0, 304, HIRES_W, 214, '#0c2026');

  // 2. Towering Layered Segmented Jade Bamboo Stalks & Swaying Leafy Canopies
  // Far misty silhouette bamboo layer
  for (let x = 24; x < HIRES_W; x += 48) {
    if (x > 410 && x < 720) continue; // leave central shrine clearing
    const sway = Math.round(Math.sin(t * 1.1 + x * 0.02) * 3);
    rect(ctx, x + sway, 0, 8, 516, '#0f2d30');
    for (let ny = 48; ny < 500; ny += 66) {
      rect(ctx, x + sway - 1, ny, 10, 3, '#071a1e');
    }
  }

  // Slanted Silver Moonlight Beams Piercing the Grove
  for (let ray = 0; ray < 3; ray++) {
    const rx = 244 + ray * 268;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.08)';
    ctx.beginPath();
    ctx.moveTo(rx, 0);
    ctx.lineTo(rx + 88, 0);
    ctx.lineTo(rx + 252, 520);
    ctx.lineTo(rx + 132, 520);
    ctx.closePath();
    ctx.fill();
  }

  // Mid & Foreground Thick Sculpted Segmented Jade Bamboo Stalks
  const stalks: readonly { x: number; w: number; col: string; hi: string; node: string }[] = [
    { x: 36, w: 16, col: '#114b2d', hi: '#4ade80', node: '#052e16' },
    { x: 78, w: 20, col: '#145a32', hi: '#86efac', node: '#052e16' },
    { x: 132, w: 14, col: '#15803d', hi: '#bbf7d0', node: '#064e3b' },
    { x: 184, w: 18, col: '#114b2d', hi: '#4ade80', node: '#052e16' },
    { x: 248, w: 15, col: '#166534', hi: '#86efac', node: '#052e16' },
    { x: 318, w: 16, col: '#114b2d', hi: '#4ade80', node: '#052e16' },
    { x: 794, w: 15, col: '#114b2d', hi: '#4ade80', node: '#052e16' },
    { x: 856, w: 20, col: '#166534', hi: '#86efac', node: '#052e16' },
    { x: 928, w: 14, col: '#15803d', hi: '#bbf7d0', node: '#064e3b' },
    { x: 992, w: 18, col: '#114b2d', hi: '#4ade80', node: '#052e16' },
    { x: 1126, w: 20, col: '#166534', hi: '#86efac', node: '#052e16' },
    { x: 1196, w: 16, col: '#114b2d', hi: '#4ade80', node: '#052e16' },
  ];
  for (const st of stalks) {
    const sway = Math.round(Math.sin(t * 1.65 + st.x * 0.025) * 4);
    const sx = st.x + sway;
    rect(ctx, sx - 2, 0, st.w + 4, 518, '#051c12');
    rect(ctx, sx, 0, st.w, 518, st.col);
    rect(ctx, sx + 2, 0, Math.max(3, Math.floor(st.w * 0.25)), 518, st.hi); // silver-jade moon rim
    rect(ctx, sx + st.w - 3, 0, 3, 518, st.node);
    // Segmented bamboo nodes + delicate leaf shoots
    for (let ny = 42; ny < 500; ny += 68) {
      rect(ctx, sx - 2, ny, st.w + 4, 4, st.node);
      rect(ctx, sx, ny + 4, st.w, 2, st.hi);
      if ((ny + st.x) % 3 === 0 && ny < 310) {
        const lDir: 1 | -1 = ny % 2 === 0 ? -1 : 1;
        const lSway = Math.round(Math.sin(t * 2.8 + ny * 0.05) * 3);
        drawCrispBambooLeafFan(ctx, sx + (lDir > 0 ? st.w : 0), ny + 2, lDir, lSway, st.x + ny, 0.92);
      }
    }
  }

  // Lush Layered Tapered Bamboo Leaf Fan Canopies Framing Top Corners
  const drawBambooLeafCluster = (lx: number, ly: number, seed: number) => {
    const sw = Math.round(Math.sin(t * 2.0 + seed) * 4);
    for (let i = 0; i < 8; i++) {
      const ox = Math.round((hash2d(i, seed) - 0.5) * 118);
      const oy = Math.round((hash2d(seed, i) - 0.5) * 52);
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      drawCrispBambooLeafFan(ctx, lx + ox, ly + oy, dir, sw, seed * 13 + i * 7, 1.05);
    }
  };
  drawBambooLeafCluster(112, 56, 11);
  drawBambooLeafCluster(268, 44, 19);
  drawBambooLeafCluster(920, 48, 29);
  drawBambooLeafCluster(1134, 62, 37);

  // 3. RULE ⑤ HERO PROP: Carved Vermilion Fox-Mask Shrine Pavilion (狐面祠, cx = 560)
  // Matches `hs_flute_guide` centered at logical (280, 198) -> hi-res (560, 396)
  const scx = 560;
  // Cedar sanctuary back wall & vermilion columns
  drawHiResWoodPlanks(ctx, scx - 128, 256, 256, 260, '#3e2319', '#140b08', true, 24, 113);
  drawBevelPanel(ctx, scx - 134, 256, 24, 260, '#b91c1c', '#2b080a', 2);
  drawBevelPanel(ctx, scx + 110, 256, 24, 260, '#b91c1c', '#2b080a', 2);
  rect(ctx, scx - 128, 262, 5, 248, '#f87171');
  rect(ctx, scx + 116, 262, 5, 248, '#f87171');

  // Authentic curved dark-slate Kawara tiled shrine pavilion roof!
  drawHiResKawaraRoof(
    ctx,
    scx,
    182,
    260,
    114,
    176,
    '#342b3d',
    '#272030',
    '#120d17',
    '#eab308',
    121,
    18
  );

  // Wooden Fox-Mask Display Rack with 3 Exquisite Smiling Kitsune Masks!
  drawBevelPanel(ctx, scx - 102, 314, 204, 10, '#78350f', '#240f04', 2);
  drawHiResFoxMask(ctx, scx - 58, 344, 0.88, 'crimson');
  drawHiResFoxMask(ctx, scx, 340, 0.96, 'gold');
  drawHiResFoxMask(ctx, scx + 58, 344, 0.88, 'crimson');

  // Mossy Carved Stone Altar Bench holding the Glowing Jade-Tasseled Bamboo Flute (引路竹笛)!
  drawBevelPanel(ctx, scx - 78, 434, 156, 82, '#4b5563', '#181e29', 2);
  drawBevelPanel(ctx, scx - 90, 422, 180, 16, '#64748b', '#181e29', 2);
  rect(ctx, scx - 84, 425, 168, 3, '#94a3b8');
  rect(ctx, scx - 84, 434, 20, 4, '#4d7c3f');
  rect(ctx, scx + 62, 434, 18, 4, '#4d7c3f');

  // Glowing Emerald Bamboo Flute + Vermilion Silk Tassel resting on stone altar
  drawPixelGlow(ctx, scx, 414, 74, 34, '#34d399', 0.34, 4);
  drawBevelPanel(ctx, scx - 54, 408, 108, 12, '#10b981', '#064e3b', 2);
  rect(ctx, scx - 50, 410, 100, 3, '#a7f3d0');
  for (let hole = scx - 32; hole <= scx + 28; hole += 14) {
    rect(ctx, hole, 412, 4, 4, '#022c22');
  }
  // Crimson silk knot & swaying tassel hanging off flute end
  const tSway = Math.round(Math.sin(t * 3.4) * 3);
  rect(ctx, scx + 50, 414, 7, 7, '#ef4444');
  drawPixelLine(ctx, scx + 53, 420, scx + 53 + tSway, 444, '#dc2626', 4);
  rect(ctx, scx + 51 + tSway, 442, 5, 4, '#fde047');

  // Interactive Stone Fox Bronze-Bell Mechanism (`foxStatueTurned` 0..1)
  const foxTurn = clamp01(state.foxStatueTurned ?? 0);
  if (foxTurn > 0.02) {
    const runePulse = 0.8 + 0.2 * Math.sin(t * 4.8);
    // Golden shrine sanctuary resonance halo & concentric rune rings behind altar
    drawPixelGlow(ctx, scx, 366, 152 * foxTurn * runePulse, 88 * foxTurn, '#fbbf24', 0.28 * foxTurn, 4);
    drawPixelEllipseRing(
      ctx,
      scx,
      344,
      Math.round(96 * foxTurn),
      Math.round(32 * foxTurn),
      `rgba(251, 191, 36, ${(0.68 * foxTurn).toFixed(2)})`,
      2
    );
    drawPixelEllipseRing(
      ctx,
      scx,
      344,
      Math.round(122 * foxTurn),
      Math.round(42 * foxTurn),
      `rgba(254, 240, 138, ${(0.46 * foxTurn).toFixed(2)})`,
      1
    );
    // Orbiting golden rune glyphs encircling the fox-mask rack
    for (let g = 0; g < 8; g++) {
      const a = t * 1.9 + (g * Math.PI) / 4;
      const gx = Math.round(scx + Math.cos(a) * 116 * foxTurn);
      const gy = Math.round(344 + Math.sin(a) * 38 * foxTurn);
      rect(ctx, gx - 2, gy - 2, 4, 4, g % 2 === 0 ? '#fef08a' : '#f59e0b');
      px(ctx, gx, gy, '#ffffff');
    }
    // Illuminated golden rune channel linking left & right stone fox plinths
    const barW = Math.round(292 * foxTurn);
    rect(ctx, scx - Math.floor(barW / 2), 512, barW, 3, '#f59e0b');
    rect(ctx, scx - Math.floor(barW / 2) + 8, 513, Math.max(0, barW - 16), 1, '#fef08a');
  }

  // Miniature Carved Fox Shrine Statues with Red Bibs, Interactive Left Bronze Bell & Offering Bowls flanking altar!
  drawHiResStoneFoxKomainu(ctx, scx - 146, 518, 'right', 0.85, {
    glow: foxTurn,
    time: t,
    hasBellSwitch: true,
  });
  drawHiResStoneFoxKomainu(ctx, scx + 146, 518, 'left', 0.85, {
    glow: foxTurn,
    time: t,
  });
  // White ceramic offering bowls & stacked mochi beside altar
  drawBevelPanel(ctx, scx - 114, 502, 22, 14, '#f8fafc', '#334155', 1);
  fillPixelEllipse(ctx, scx - 103, 499, 7, 4, '#ffffff');
  fillPixelEllipse(ctx, scx - 103, 495, 5, 3, '#fffbeb');
  drawBevelPanel(ctx, scx + 92, 502, 22, 14, '#f8fafc', '#334155', 1);
  rect(ctx, scx + 97, 496, 12, 6, '#ef4444');

  // Shrine eaves swaying red chochin lanterns
  drawHiResChochinLantern(ctx, scx - 122, 272, 22, 30, t, { cordLen: 14, swayAmp: 2.5 });
  drawHiResChochinLantern(ctx, scx + 122, 272, 22, 30, t, { cordLen: 14, swayAmp: 2.5 });

  // 4. Right-Side Physical Rising Golden Moon-Cloud Stone Steps & Portal (`moonStepsRise` 0..1)
  const stepsProg = clamp01(state.moonStepsRise ?? (state.altarUnlocked ? 1 : 0));
  if (stepsProg > 0.005) {
    const pulse = 0.78 + 0.22 * Math.sin(t * 4.2);

    ctx.save();
    try {
      // Clip cleanly along mossy flagstone horizon so steps & portal physically emerge out of the mist!
      ctx.beginPath();
      ctx.rect(956, 232, 316, 288);
      ctx.clip();

      // Moon-Cloud Archway & Golden Portal rising from bamboo mist (delayed behind lower steps)
      const archP = clamp01((stepsProg - 0.3) / 0.7);
      if (archP > 0.01) {
        const archEase = 1 - Math.pow(1 - archP, 3);
        const archOffY = Math.round((1 - archEase) * 188);
        const portalY = 344 + archOffY;
        drawBevelPanel(ctx, 1052, portalY, 120, 174, '#7f1d1d', '#24070a', 3);
        // Curved shrine archway lintel cap + golden moon crest
        drawBevelPanel(ctx, 1038, portalY - 14, 148, 16, '#991b1b', '#24070a', 2);
        rect(ctx, 1044, portalY - 10, 136, 3, '#fbbf24');
        fillPixelEllipse(ctx, 1112, portalY - 18, 12, 10, '#24070a');
        fillPixelEllipse(ctx, 1112, portalY - 18, 9, 8, '#fde047');
        fillPixelEllipse(ctx, 1110, portalY - 20, 5, 4, '#fffbeb');
        // Luminous golden moon-cloud gateway interior
        rect(ctx, 1066, portalY + 14, 92, 156, '#fde047');
        rect(ctx, 1078, portalY + 26, 68, 136, '#fffbeb');
        drawPixelGlow(
          ctx,
          1112,
          portalY + 90,
          96 * pulse * archEase,
          108 * pulse * archEase,
          '#fbbf24',
          0.4 * pulse * archEase,
          4
        );
      }

      // 6 Tiered Moon-Cloud Stone Steps physically rising one-by-one from the bamboo mist!
      const stepCount = 6;
      for (let i = 0; i < stepCount; i++) {
        const localP = clamp01((stepsProg - i * 0.1) / 0.36);
        if (localP <= 0.01) continue;
        const eased = 1 - Math.pow(1 - localP, 3);
        const sx = 988 + i * 14;
        const targetY = 502 - i * 19;
        const sw = 122 - i * 6;
        const sh = 14;
        const curY = Math.round(targetY + (1 - eased) * 70);

        // Golden spirit lift aura beneath each rising stone step
        drawPixelGlow(
          ctx,
          sx + sw * 0.5,
          curY + sh,
          sw * 0.56,
          14,
          '#fbbf24',
          (0.24 + (1 - eased) * 0.28) * pulse,
          2
        );
        // Carved mossy-granite stone step with golden inlaid moon-cloud front edge
        drawBevelPanel(ctx, sx, curY, sw, sh, '#4d5d63', '#141c24', 2);
        rect(ctx, sx + 3, curY + 2, sw - 6, 3, '#fde047');
        rect(ctx, sx + 5, curY + 2, sw - 10, 1, '#fffbeb');
        rect(ctx, sx + 6, curY + 7, Math.max(8, sw - 12), 2, '#f59e0b');

        // Clinging silver-gold mist puffs drifting beneath ascending steps
        if (localP < 0.96) {
          const mistAlpha = (1 - localP) * 0.55;
          fillPixelEllipse(
            ctx,
            sx + Math.round(sw * 0.35),
            curY + sh + 2,
            26,
            7,
            `rgba(254, 243, 199, ${mistAlpha.toFixed(2)})`
          );
          fillPixelEllipse(
            ctx,
            sx + Math.round(sw * 0.72),
            curY + sh + 3,
            22,
            6,
            `rgba(186, 230, 253, ${(mistAlpha * 0.85).toFixed(2)})`
          );
        }
      }

      // Churning golden-silver mist cushion at base of rising stairway
      const mistBoost = stepsProg < 0.98 ? 0.36 : 0.16;
      for (let m = 0; m < 5; m++) {
        const mx = 984 + m * 42 + Math.round(Math.sin(t * 2.4 + m) * 8);
        fillPixelEllipse(ctx, mx, 514, 38, 10, `rgba(254, 243, 199, ${mistBoost.toFixed(2)})`);
        fillPixelEllipse(ctx, mx + 10, 506, 24, 7, `rgba(253, 224, 71, ${(mistBoost * 0.7).toFixed(2)})`);
      }

      // Cascading golden spirit petals & sparkles fluttering off the rising stone steps!
      const petalCount = stepsProg < 0.98 ? 20 : 12;
      for (let p = 0; p < petalCount; p++) {
        const phase = (t * (0.55 + (p % 4) * 0.12) + p * 0.19) % 1;
        const px0 = 986 + ((p * 37) % 192) + Math.round(Math.sin(t * 3.1 + p) * 14);
        const py0 = 336 + Math.round(phase * 182);
        const tilt = Math.sin(t * 4.2 + p);
        if (p % 3 === 0) {
          rect(ctx, px0, py0, 3, 3, '#fef08a');
          px(ctx, px0 + 1, py0 + 1, '#ffffff');
        } else {
          drawHiResMapleLeaf(
            ctx,
            px0,
            py0,
            p % 2 === 0 ? '#fbbf24' : '#f59e0b',
            '#fef9c3',
            1,
            tilt
          );
        }
      }

    } finally {
      ctx.restore();
    }
  }

  // 5. Drifting Silver-Jade Mist Bands & Swirling Luminescent Spirit Fireflies
  for (let m = 0; m < 6; m++) {
    const mx = ((m * 240 + Math.floor(t * 20)) % (HIRES_W + 220)) - 110;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.11)';
    ctx.fillRect(mx, 444 + (m % 3) * 20, 180, 16);
    ctx.fillRect(mx + 26, 436 + (m % 3) * 20, 120, 10);
  }

  for (let i = 0; i < 26; i++) {
    const fx = 68 + ((i * 89 + Math.floor(t * (18 + (i % 3) * 8))) % (HIRES_W - 136));
    const fy = 120 + ((i * 57 + Math.round(Math.sin(t * 2.2 + i) * 32)) % 340);
    const tw = 0.35 + 0.65 * Math.sin(t * 3.8 + i * 2.1);
    const col = i % 2 === 0 ? '#6ee7b7' : '#fef08a';
    drawPixelGlow(ctx, fx, fy, 12, 12, col, 0.36 * tw, 2);
    ctx.fillStyle = col;
    ctx.fillRect(fx - 1, fy - 1, 3, 3);
  }

  // 6. Mossy Flagstone Winding Path Lined with Glowing Path Paper Lanterns (y = 516..636)
  drawHiResStoneFlagstones(ctx, 0, 516, HIRES_W, 120, '#2e413e', '#101d1c', 62, 30, 131, true);
  // Scattered emerald bamboo leaves on mossy flagstones
  for (let i = 0; i < 24; i++) {
    const bx = 42 + ((i * 77) % (HIRES_W - 84));
    const by = 528 + ((i * 37) % 82);
    drawPixelLine(ctx, bx, by, bx + 12, by + 3, '#16a34a', 2);
  }
  // Low wooden path paper lanterns (Andon) lining the bamboo walkway
  for (const ax of [196, 356, 774, 962]) {
    drawBevelPanel(ctx, ax - 11, 488, 22, 30, '#3b2014', '#140906', 2);
    rect(ctx, ax - 7, 494, 14, 18, '#f59e0b');
    rect(ctx, ax - 5, 496, 10, 14, '#fef08a');
    rect(ctx, ax - 1, 494, 2, 18, '#451a03');
    drawBevelPanel(ctx, ax - 14, 482, 28, 7, '#271e2c', '#0e0810', 1);
    drawPixelGlow(ctx, ax, 502, 42, 28, '#fb923c', 0.24, 3);
  }
}

// ============================================================================
// Scene 5: moonlit_altar (五境 · 山顶红月神坛 / 山顶月见祭坛) — Native 1280×720
// ============================================================================

function drawMoonlitAltarSceneHiRes(ctx: CanvasRenderingContext2D, state: MapleRenderState): void {
  const t = state.time;
  const parade = clamp01(state.paradeProgress);
  const bloom = clamp01(state.lanternBloom ?? (state.mainLanternLit ? 1 : 0));
  const lit = state.mainLanternLit || parade > 0.05 || bloom > 0.05;

  // 1. Vast Mountaintop Bayer 4×4 Dithered Sky + HUGE Luminous Golden Harvest Moon!
  drawHiResSkyAndMoon(
    ctx,
    'summit_harvest_v1',
    420,
    ['#0b0920', '#1a1134', '#381536', '#661d30', '#8f2c2a'],
    t,
    { x: 640, y: 204, r: 112, golden: true }
  );

  // 2. Distant Misty Valley, Mountain Peaks & Winding Spirit Lantern Procession Lights Below Summit!
  for (let x = 0; x < HIRES_W; x += 6) {
    const valY =
      382 -
      Math.round(Math.sin(x * 0.0046 + 1.2) * 34 + Math.cos(x * 0.011) * 16);
    rect(ctx, x, valY, 6, 438 - valY, '#221026');
  }
  // Winding distant trail of tiny golden-crimson procession lanterns ascending the valley!
  for (let p = 0; p < 18; p++) {
    const px0 = 84 + p * 64 + Math.round(Math.sin(p * 0.7) * 14);
    const py0 = 376 + Math.round(Math.sin(p * 0.55) * 16);
    const tw = 0.65 + 0.35 * Math.sin(t * 4.2 + p * 1.1);
    drawPixelGlow(ctx, px0, py0, 12, 8, '#ef4444', (lit ? 0.34 : 0.18) * tw, 2);
    rect(ctx, px0 - 2, py0 - 2, 4, 4, '#fef08a');
  }

  // Drifting sea of moonlit mountain clouds below balustrade
  for (let c = 0; c < 11; c++) {
    const cx = ((c * 168 + Math.floor(t * 11)) % (HIRES_W + 200)) - 100;
    const cy = 354 + (c % 3) * 18;
    ctx.fillStyle = 'rgba(254, 243, 199, 0.15)';
    fillPixelEllipse(ctx, cx, cy, 74, 14, 'rgba(254, 243, 199, 0.13)');
    fillPixelEllipse(ctx, cx + 24, cy - 8, 48, 11, 'rgba(254, 243, 199, 0.11)');
  }

  // Distant crimson autumn maple cliffside canopies with gnarled boughs
  drawGnarledBranch(ctx, 12, 434, 148, 378, 12, 3, '#45221c', '#140808', 81, -10);
  drawGnarledBranch(ctx, 1268, 434, 1132, 378, 12, 3, '#45221c', '#140808', 97, -10);
  drawHiResMapleCanopy(ctx, 112, 392, 152, 68, '#3b0a14', '#7f1d1d', '#b91c1c', '#ea580c', '#fbbf24', 81, '#21070a', { ox: -68, oy: 36 });
  drawHiResMapleCanopy(ctx, 1168, 392, 152, 68, '#3b0a14', '#7f1d1d', '#b91c1c', '#ea580c', '#fbbf24', 97, '#21070a', { ox: 68, oy: 36 });

  // 3. Carved Mountaintop Stone Balustrade Overlooking Valley (y = 414..516)
  drawBevelPanel(ctx, 0, 424, HIRES_W, 18, '#555269', '#1b1829', 2);
  rect(ctx, 0, 427, HIRES_W, 3, '#8883a3');
  drawBevelPanel(ctx, 0, 468, HIRES_W, 48, '#3f3c50', '#1b1829', 2);
  for (let bx = 52; bx < HIRES_W; bx += 128) {
    drawBevelPanel(ctx, bx, 412, 24, 104, '#66627d', '#1b1829', 2);
    rect(ctx, bx + 4, 416, 4, 96, '#8e8aa8');
    // Vermilion & gold giboshi finial cap atop each stone pillar
    drawBevelPanel(ctx, bx + 2, 400, 20, 12, '#dc2626', '#2b080a', 2);
    rect(ctx, bx + 7, 394, 10, 7, '#eab308');
    rect(ctx, bx + 9, 392, 6, 3, '#fef08a');
  }

  // 4. Ornate Tiled Mountaintop Shrine Pavilion Frame, Golden Ridge Finials & Ceremonial Bell!
  // Twin monumental vermilion pavilion columns
  drawBevelPanel(ctx, 260, 104, 38, 412, '#b91c1c', '#2b080a', 3);
  drawBevelPanel(ctx, 982, 104, 38, 412, '#b91c1c', '#2b080a', 3);
  rect(ctx, 268, 110, 7, 400, '#f87171');
  rect(ctx, 990, 110, 7, 400, '#f87171');
  // Carved dark stone pillar plinths
  drawBevelPanel(ctx, 252, 484, 54, 32, '#2c2938', '#0d0b14', 2);
  drawBevelPanel(ctx, 974, 484, 54, 32, '#2c2938', '#0d0b14', 2);
  // Upper shrine tie-beam spanning pavilion
  drawBevelPanel(ctx, 210, 96, 860, 24, '#991b1b', '#2b080a', 3);
  rect(ctx, 216, 100, 848, 4, '#f87171');
  // Ornate flanking curved Kawara tiled pavilion roofs with golden ridge finials!
  drawHiResKawaraRoof(ctx, 279, 28, 102, 72, 118, '#362c42', '#261f30', '#110c17', '#facc15', 143, 18);
  drawHiResKawaraRoof(ctx, 1001, 28, 102, 72, 118, '#362c42', '#261f30', '#110c17', '#facc15', 149, 18);

  // Ceremonial Brass Shrine Bell (Suzu) & Thick Braided Red-White Suzuo Rope!
  const bellSway = Math.round(Math.sin(t * (2.0 + bloom * 4.2)) * (3 + bloom * 4));
  drawBevelPanel(ctx, 616, 118, 48, 12, '#78350f', '#240f04', 2);
  fillPixelEllipse(ctx, 640 + bellSway, 144, 22, 18, '#451a03');
  fillPixelEllipse(ctx, 640 + bellSway, 144, 19, 15, '#d97706');
  fillPixelEllipse(ctx, 634 + bellSway, 138, 9, 7, '#fef08a');
  rect(ctx, 626 + bellSway, 148, 28, 4, '#451a03'); // bell chime slit
  // Thick braided red-and-white suzuo rope hanging down toward altar
  for (let ry = 160; ry < 268; ry += 10) {
    const rSway = Math.round(bellSway * ((ry - 140) / 120));
    const isRed = ((ry - 160) / 10) % 2 === 0;
    fillPixelEllipse(ctx, 640 + rSway, ry, 10, 7, '#2b080a');
    fillPixelEllipse(ctx, 640 + rSway, ry, 8, 5, isRed ? '#dc2626' : '#f8fafc');
    rect(ctx, 636 + rSway, ry - 2, 4, 2, isRed ? '#fca5a5' : '#ffffff');
  }

  // Festive Red Lantern Garland arching across the pavilion
  for (let i = 0; i < 7; i++) {
    if (i === 3) continue; // leave center clear for the brass bell & suzuo rope
    const lx = 340 + i * 100;
    const archY = 128 + Math.round(Math.sin((i / 6) * Math.PI) * 34);
    drawHiResChochinLantern(ctx, lx, archY, 18, 26, t, {
      cordLen: 14,
      swayAmp: 2.5,
      glow: lit || i % 2 === 0,
    });
  }

  // 5. Grand Moonlit Hundred-Lantern Parade Sky Lanterns (surging densely across the harvest moon!)
  const surgeFactor = Math.max(bloom, parade);
  const skyLanternCount = lit ? Math.round(16 + surgeFactor * 28) : 6;
  for (let i = 0; i < skyLanternCount; i++) {
    const spd = 24 + (i % 5) * 11 + bloom * 18;
    const sx =
      64 + ((i * 117 + Math.round(Math.sin(t * 1.35 + i) * 26)) % (HIRES_W - 128));
    const sy =
      (((468 - ((t * spd + i * 59) % 512)) + 512) % 512) - 24;
    const sz = i % 3 === 0 ? 1.15 : 0.82;
    const lw = Math.round(16 * sz);
    const lh = Math.round(20 * sz);
    drawPixelGlow(ctx, sx + lw / 2, sy + lh / 2, 26 * sz, 26 * sz, '#fb923c', lit ? 0.3 : 0.16, 2);
    fillRoundedPixelRect(ctx, sx - 1, sy - 1, lw + 2, lh + 2, 3, '#450a0a');
    fillRoundedPixelRect(ctx, sx, sy, lw, lh, 2, '#dc2626');
    fillRoundedPixelRect(ctx, sx + 3, sy + 4, Math.max(4, lw - 6), Math.max(6, lh - 8), 2, '#fef08a');
    rect(ctx, sx + Math.floor(lw / 2) - 1, sy + lh - 4, 2, 3, '#ffffff');
  }

  // Dense Surging Central Plume of Glowing Sky-Lanterns launched from the Main Return Lantern across the Harvest Moon!
  if (bloom > 0.02) {
    const plumeCount = Math.max(4, Math.round(bloom * 30));
    for (let i = 0; i < plumeCount; i++) {
      const cycle = (t * (0.28 + (i % 4) * 0.07) + i / plumeCount) % 1;
      const spreadX = (hash2d(i * 13, 29) - 0.5) * (96 + cycle * 420);
      const swayX = Math.sin(t * 2.4 + i * 1.7) * (10 + cycle * 18);
      const sx = Math.round(640 + spreadX + swayX);
      const sy = Math.round(402 - cycle * 430);
      const sz = 0.72 + (1 - cycle * 0.35) * (i % 3 === 0 ? 0.56 : 0.34);
      const lw = Math.max(8, Math.round(15 * sz));
      const lh = Math.max(10, Math.round(19 * sz));
      const fadeAlpha = Math.min(1, cycle * 4.5) * Math.min(1, (1 - cycle) * 4.0) * bloom;
      if (fadeAlpha <= 0.04) continue;

      ctx.save();
      try {
        ctx.globalAlpha = fadeAlpha;
        drawPixelGlow(ctx, sx + lw / 2, sy + lh / 2, 28 * sz, 28 * sz, '#f97316', 0.36, 3);
        fillRoundedPixelRect(ctx, sx - 1, sy - 1, lw + 2, lh + 2, 3, '#450a0a');
        fillRoundedPixelRect(ctx, sx, sy, lw, lh, 2, i % 3 === 0 ? '#ea580c' : '#dc2626');
        fillRoundedPixelRect(ctx, sx + 2, sy + 3, Math.max(4, lw - 4), Math.max(5, lh - 7), 2, '#fde047');
        rect(ctx, sx + Math.floor(lw / 2) - 1, sy + lh - 4, 2, 3, '#ffffff');
        // Trailing golden flame spark below rising sky-lantern
        rect(ctx, sx + Math.floor(lw / 2), sy + lh + 3 + (i % 4), 2, 2, '#fef08a');
      } finally {
        ctx.restore();
      }
    }
  }

  // 6. RULE ⑥ HERO PROP: Ancient Bronze Shrine Brazier & Giant Main Return Lantern (归途主灯, cx = 640)
  // Matches `hs_heart_lantern` centered at logical (320, 196) -> hi-res (640, 392)
  drawBevelPanel(ctx, 566, 472, 148, 44, '#4b5563', '#161b26', 3);
  rect(ctx, 574, 476, 132, 4, '#94a3b8');
  drawBevelPanel(ctx, 594, 428, 92, 46, '#78350f', '#240f04', 3);
  // Embossed golden cloud motif on bronze pedestal
  rect(ctx, 616, 444, 48, 4, '#f59e0b');
  rect(ctx, 626, 452, 28, 4, '#d97706');
  // Ornate bronze lantern cradle
  drawBevelPanel(ctx, 582, 408, 116, 24, '#b45309', '#3b1506', 3);
  rect(ctx, 588, 412, 104, 4, '#fde047');

  // Giant Main Return Paper Lantern resting atop bronze cradle
  drawBevelPanel(ctx, 598, 304, 84, 106, lit ? '#dc2626' : '#57282b', '#1c090e', 3);
  drawBevelPanel(ctx, 610, 294, 60, 12, '#1e1926', '#09070d', 2);
  drawBevelPanel(ctx, 610, 404, 60, 10, '#1e1926', '#09070d', 2);
  // Golden corner finial ears atop main lantern
  rect(ctx, 634, 284, 12, 11, '#eab308');
  rect(ctx, 638, 280, 4, 5, '#fef08a');

  if (lit) {
    const fl = 0.9 + 0.1 * Math.sin(t * 8.2);
    rect(ctx, 610, 316, 60, 82, '#f97316');
    rect(ctx, 620, 326, 40, 62, '#fef08a');
    rect(ctx, 630, 336, 20, 42, '#ffffff');
    // Subtle dark-red lantern frame ribs
    for (let ry = 330; ry <= 386; ry += 18) {
      hline(ctx, 604, 676, ry, 'rgba(153, 27, 27, 0.45)');
    }
    const auraScale = 1 + bloom * 0.42;
    drawPixelGlow(ctx, 640, 356, 186 * fl * auraScale, 152 * fl * auraScale, '#ef4444', (0.34 + bloom * 0.16) * fl, 5);
    drawPixelGlow(ctx, 640, 356, 128 * fl * auraScale, 108 * fl * auraScale, '#fb923c', (0.36 + bloom * 0.14) * fl, 4);
    drawPixelGlow(ctx, 640, 356, 86 * fl * auraScale, 74 * fl * auraScale, '#fef08a', (0.32 + bloom * 0.16) * fl, 3);

    // Expanding Crimson-Gold Spirit Flame Aura & Rising Fox-Fire Pillar (`lanternBloom` 0..1)
    if (bloom > 0.02) {
      // 3 expanding concentric spirit-flame aura rings pulsing outward from lantern core
      for (let r = 0; r < 3; r++) {
        const wave = (t * 0.85 + r * 0.33) % 1;
        const rx = Math.round((46 + wave * 188) * bloom);
        const ry = Math.round((38 + wave * 144) * bloom);
        const a = (1 - wave) * 0.78 * bloom;
        drawPixelEllipseRing(
          ctx,
          640,
          352,
          rx,
          ry,
          r % 2 === 0
            ? `rgba(249, 115, 22, ${a.toFixed(2)})`
            : `rgba(253, 224, 71, ${a.toFixed(2)})`,
          r === 0 ? 3 : 2
        );
      }

      // Soaring Crimson-Gold Fox-Fire Flame Pillar shooting skyward from the Main Return Lantern finial!
      const flameH = Math.round(156 * bloom);
      const flameBaseY = 286;
      for (let fy = 0; fy < flameH; fy += 4) {
        const u = fy / Math.max(1, flameH);
        const taper = Math.pow(1 - u, 0.78);
        const flutter = Math.round(Math.sin(t * 11.5 - u * 7.5) * (4 + u * 9));
        const hwOuter = Math.max(3, Math.round(34 * taper));
        const hwMid = Math.max(2, Math.round(23 * taper));
        const hwCore = Math.max(1, Math.round(12 * taper));
        const drawY = flameBaseY - fy;
        rect(ctx, 640 + flutter - hwOuter, drawY, hwOuter * 2, 5, '#dc2626');
        rect(ctx, 640 + flutter - hwMid, drawY, hwMid * 2, 5, '#f97316');
        if (u < 0.78) {
          rect(ctx, 640 + Math.round(flutter * 0.7) - hwCore, drawY, hwCore * 2, 4, '#fde047');
        }
        if (u < 0.45) {
          rect(ctx, 640 + Math.round(flutter * 0.4) - Math.max(1, Math.floor(hwCore * 0.5)), drawY, Math.max(2, hwCore), 4, '#ffffff');
        }
      }

      // Orbiting golden seal sparks & surging ember shower around the ignited brazier
      for (let e = 0; e < 14; e++) {
        const ang = t * 2.6 + (e * Math.PI * 2) / 14;
        const radX = (74 + (e % 3) * 28) * bloom;
        const radY = (30 + (e % 2) * 18) * bloom;
        const ex = Math.round(640 + Math.cos(ang) * radX);
        const ey = Math.round(342 + Math.sin(ang) * radY - ((t * 48 + e * 17) % 120) * bloom);
        const sz = e % 3 === 0 ? 4 : 3;
        rect(ctx, ex, ey, sz, sz, e % 2 === 0 ? '#fef08a' : '#f97316');
      }
    }
  } else {
    const pulse = 0.65 + 0.35 * Math.sin(t * 3.4);
    rect(ctx, 626, 344, 28, 30, '#7c2d12');
    rect(ctx, 633, 352, 14, 14, '#f59e0b');
    rect(ctx, 637, 356, 6, 6, '#fef08a');
    drawPixelGlow(ctx, 640, 358, 66 * pulse, 56 * pulse, '#fbbf24', 0.28 * pulse, 3);
  }

  // 7. Sacred Flagstone Summit Floor with Ceremonial Crimson-Gold Brocade Carpet (y = 516..636)
  drawHiResStoneFlagstones(ctx, 0, 516, HIRES_W, 120, '#464159', '#191624', 66, 30, 157, true);
  drawBevelPanel(ctx, 332, 532, 616, 68, '#7f1d1d', '#2b080a', 3);
  rect(ctx, 344, 540, 592, 52, '#991b1b');
  // Gold embroidered border strips & fretwork pips
  rect(ctx, 350, 544, 580, 4, '#eab308');
  rect(ctx, 350, 584, 580, 4, '#eab308');
  for (let gx = 362; gx < 922; gx += 24) {
    rect(ctx, gx, 552, 6, 4, '#ca8a04');
    rect(ctx, gx, 576, 6, 4, '#ca8a04');
  }

  // Swirling golden-crimson maple petals across the summit!
  drawHiResDriftingLeaves(ctx, t, lit ? 34 : 18, lit ? 1.35 : 0.9, 580);
}

// ============================================================================
// Interconnected Autumn Shrine Gateways (Hi-Res Arches + Crisp Logical Labels)
// ============================================================================

function drawScenePortalsHiRes(ctx: CanvasRenderingContext2D, state: MapleRenderState): void {
  const t = state.time;
  for (const door of state.doors) {
    const isLeft = door.side === 'left';
    const dx = isLeft ? 16 : HIRES_W - 88;
    const dy = 296;
    const dw = 72;
    const dh = 224;

    // Vermilion & dark cedar carved shrine archway portal
    drawBevelPanel(
      ctx,
      dx - 6,
      dy - 12,
      dw + 12,
      dh + 12,
      door.locked ? '#334155' : '#991b1b',
      '#14080a',
      3
    );
    drawBevelPanel(
      ctx,
      dx,
      dy,
      dw,
      dh,
      door.locked ? '#1e293b' : '#261018',
      '#0c050a',
      2
    );
    // Upturned mini dark-tiled lintel cap
    drawBevelPanel(ctx, dx - 12, dy - 22, dw + 24, 14, '#241d2e', '#0c0812', 2);
    rect(ctx, dx - 8, dy - 19, dw + 16, 3, '#524566');

    if (!door.locked) {
      drawHiResChochinLantern(ctx, dx + Math.floor(dw / 2), dy + 34, 18, 26, t, {
        cordLen: 16,
        swayAmp: 2.2,
      });
    } else {
      // Crisp pixel lock emblem
      drawBevelPanel(ctx, dx + 24, dy + 88, 24, 24, '#64748b', '#1e293b', 2);
      rect(ctx, dx + 28, dy + 74, 16, 14, '#94a3b8');
      rect(ctx, dx + 32, dy + 78, 8, 10, '#1e293b');
      rect(ctx, dx + 34, dy + 96, 4, 8, '#1e293b');
    }

    const pulse = 0.72 + 0.28 * Math.sin(t * 3.6 + (isLeft ? 0 : 1.7));
    if (door.highlight && !door.locked) {
      drawPixelGlow(ctx, dx + dw / 2, dy + 94, 52, 86, '#fbbf24', 0.34 * pulse, 3);
    }
  }
}

function drawScenePortalLabels(ctx: CanvasRenderingContext2D, state: MapleRenderState): void {
  for (const door of state.doors) {
    const isLeft = door.side === 'left';
    const dy = 148;
    const arrow = door.locked
      ? `[锁] ${door.label}`
      : isLeft
        ? `← ${door.label}`
        : `${door.label} →`;
    ctx.save();
    try {
      ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(arrow).width);
      const pw = Math.max(58, Math.min(126, tw + 12));
      const ph = 15;
      const px0 = isLeft ? 8 : MAPLE_W - pw - 8;
      const py0 = dy - 28;
      drawSteppedPill(
        ctx,
        px0,
        py0,
        pw,
        ph,
        'rgba(22, 12, 24, 0.90)',
        door.locked ? '#64748b' : door.highlight ? '#fde047' : '#ef4444',
        door.locked
          ? 'rgba(148, 163, 184, 0.35)'
          : door.highlight
            ? 'rgba(254, 240, 138, 0.75)'
            : 'rgba(252, 165, 165, 0.55)'
      );
      ctx.fillStyle = door.locked ? '#94a3b8' : door.highlight ? '#fef08a' : '#ffe4e6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arrow, px0 + Math.floor(pw / 2), py0 + 8);
    } finally {
      ctx.restore();
    }
  }
}

// ============================================================================
// Emote Bubbles & Compact Non-Overlapping Nameplate Pills
// ============================================================================

function drawFolkloreEmoteBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  emote: StoryEmoteId,
  time: number
): void {
  const bob = Math.sin(time * 6.2) * 2;
  const bx = Math.round(cx);
  const by = Math.round(cy + bob);

  roundedPixelRect(ctx, bx - 11, by - 10, 22, 17, '#fffdf7', OUTLINE, '#ffffff', '#f1e7d5');
  rect(ctx, bx - 2, by + 7, 4, 3, OUTLINE);
  rect(ctx, bx - 1, by + 7, 2, 2, '#fffdf7');

  if (emote === 'music') {
    const m1 = Math.sin(time * 8) * 1.8;
    const m2 = Math.cos(time * 8) * 1.8;
    rect(ctx, bx - 5, by - 5 + m1, 2, 7, '#0f766e');
    rect(ctx, bx - 7, by + m1, 4, 3, '#0f766e');
    rect(ctx, bx + 3, by - 6 + m2, 2, 7, '#dc2626');
    rect(ctx, bx + 1, by - 1 + m2, 4, 3, '#dc2626');
    rect(ctx, bx - 4, by - 5 + m1, 8, 2, '#0f766e');
  } else if (emote === 'idea') {
    roundedPixelRect(ctx, bx - 4, by - 6, 8, 7, '#fde047', '#b45309', '#ffffff');
    rect(ctx, bx - 2, by + 2, 4, 2, '#64748b');
  } else {
    const rot = Math.floor(time * 6) % 2;
    const drawStar = (sx: number, sy: number, r: number, col: string) => {
      rect(ctx, sx - r, sy, r * 2 + 1, 1, col);
      rect(ctx, sx, sy - r, 1, r * 2 + 1, col);
    };
    drawStar(bx - 3, by - 2, 3 + rot, '#f59e0b');
    drawStar(bx + 4, by - 4, 2, '#ef4444');
    drawStar(bx + 4, by + 2, 2, '#fbbf24');
  }
}

interface NameplateEntry {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  speaking: boolean;
  isPlayer: boolean;
}

function drawCastAndPlayerNameplates(
  ctx: CanvasRenderingContext2D,
  state: MapleRenderState
): void {
  ctx.save();
  try {
    ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';

    const entries: NameplateEntry[] = [];
    const mpFloorY = getMapleFloorY(state.sceneId);
    const mpDelta = mpFloorY - MAPLE_FLOOR_Y;
    for (const actor of state.actors) {
      const tw = Math.ceil(ctx.measureText(actor.name).width);
      const pillW = Math.max(36, Math.min(82, tw + (actor.isSpeaking ? 16 : 12)));
      entries.push({
        x: Math.round(actor.x - pillW / 2),
        y: Math.round(actor.y + mpDelta + 7),
        w: pillW,
        h: 13,
        label: actor.name,
        speaking: Boolean(actor.isSpeaking),
        isPlayer: false,
      });
    }

    const safeBottomY = 316;
    if (state.playerName) {
      const tw = Math.ceil(ctx.measureText(state.playerName).width);
      const pillW = Math.max(36, Math.min(86, tw + (state.playerSpeaking ? 16 : 12)));
      const pillH = 13;
      const pBelowY = mpFloorY + 7;
      const pY =
        mpFloorY >= 304 || pBelowY + pillH > safeBottomY
          ? Math.max(16, Math.round(mpFloorY - state.playerHopY - 80 - pillH))
          : pBelowY;
      entries.push({
        x: Math.round(state.playerX - pillW / 2),
        y: pY,
        w: pillW,
        h: pillH,
        label: state.playerName,
        speaking: state.playerSpeaking,
        isPlayer: true,
      });
    }

    // Sort left-to-right and gently separate any overlapping compact nameplates per vertical band
    const gap = 4;
    for (const band of [entries.filter((e) => e.y < 260), entries.filter((e) => e.y >= 260)]) {
      band.sort((a, b) => a.x - b.x);
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < band.length; i++) {
          const e = band[i]!;
          e.x = Math.max(6, Math.min(MAPLE_W - e.w - 6, e.x));
          if (i > 0) {
            const prev = band[i - 1]!;
            const minX = prev.x + prev.w + gap;
            if (e.x < minX) {
              const overlap = minX - e.x;
              const shiftLeft = Math.floor(overlap / 2);
              prev.x = Math.max(6, prev.x - shiftLeft);
              e.x = Math.min(MAPLE_W - e.w - 6, prev.x + prev.w + gap);
            }
          }
        }
      }
    }

    for (const e of entries) {
      const bg = e.speaking ? 'rgba(42, 14, 24, 0.94)' : 'rgba(18, 10, 22, 0.88)';
      const border = e.speaking ? '#fde047' : e.isPlayer ? '#f97316' : '#b91c1c';
      const topHi = e.speaking
        ? 'rgba(254, 240, 138, 0.78)'
        : e.isPlayer
          ? 'rgba(253, 186, 116, 0.5)'
          : 'rgba(252, 165, 165, 0.42)';
      drawSteppedPill(ctx, e.x, e.y, e.w, e.h, bg, border, topHi);
      if (e.speaking) {
        const pip = Math.sin(state.time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
        rect(ctx, e.x + 3, e.y + 6, 2, 2, pip);
        rect(ctx, e.x + e.w - 5, e.y + 6, 2, 2, pip);
      }
      ctx.fillStyle = e.speaking ? '#fef08a' : e.isPlayer ? '#ffedd5' : '#ffe4e6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(e.label, e.x + Math.floor(e.w / 2), e.y + 7);
    }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Walk Target Beacon, Glowing Rule Hotspots & Atmosphere
// ============================================================================

function drawWalkTargetBeacon(
  ctx: CanvasRenderingContext2D,
  targetX: number,
  time: number,
  floorY = MAPLE_FLOOR_Y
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
    `rgba(252, 165, 165, ${alpha.toFixed(2)})`,
    1
  );
  rect(ctx, Math.round(targetX) - 2, floorY, 4, 2, '#fef08a');
}

function drawHotspotsAndBeacons(ctx: CanvasRenderingContext2D, state: MapleRenderState): void {
  // Default-hidden hint boxes: draw NOTHING over clues/mechanisms unless player toggles `◆ 提示框` ON!
  if (!state.showHints || !state.hotspots.length) return;
  const t = state.time;

  ctx.save();
  try {
    for (const hs of state.hotspots) {
      const isNearby = state.nearbyHotspotId === hs.id;
      const isHovered = state.hoveredHotspotId === hs.id;
      const active = isNearby || isHovered;
      const rx = Math.round(hs.x);
      const ry = Math.round(hs.y);
      const rw = Math.round(hs.w);
      const rh = Math.round(hs.h);
      const cx = Math.round(rx + rw / 2);
      const pulse = 0.72 + 0.28 * Math.sin(t * 4.4 + rx * 0.05);
      const isFolk = hs.kind === 'folk';
      const isMech = hs.kind === 'mech';
      const isTaboo = hs.kind === 'taboo';

      // Crisp fitted stepped-pixel corner brackets tightly hugging the prop's exact rendered sprite box (pure fillRect)
      const pad = active ? 3 : 1;
      const x1 = rx - pad;
      const y1 = ry - pad;
      const x2 = rx + rw + pad;
      const y2 = ry + rh + pad;
      const arm = Math.max(5, Math.min(9, Math.floor(Math.min(rw, rh) * 0.35)));

      const fillAlpha = hs.completed ? (active ? 0.14 : 0.05) : active ? 0.16 : 0.07;
      ctx.fillStyle = isTaboo
        ? `rgba(225, 29, 72, ${(active ? 0.24 : 0.12).toFixed(2)})`
        : hs.completed
          ? `rgba(16, 185, 129, ${fillAlpha.toFixed(2)})`
          : isMech
            ? `rgba(251, 191, 36, ${fillAlpha.toFixed(2)})`
            : isFolk
              ? `rgba(251, 146, 60, ${fillAlpha.toFixed(2)})`
              : `rgba(239, 68, 68, ${fillAlpha.toFixed(2)})`;
      ctx.fillRect(rx, ry, rw, rh);

      const bracketCol = isTaboo
        ? active
          ? '#fda4af'
          : `rgba(244, 63, 94, ${(0.92 * pulse).toFixed(2)})`
        : hs.completed
          ? active
            ? '#6ee7b7'
            : 'rgba(52, 211, 153, 0.78)'
          : isMech
            ? active
              ? '#fef08a'
              : `rgba(251, 191, 36, ${(0.88 * pulse).toFixed(2)})`
            : isFolk
              ? active
                ? '#fed7aa'
                : `rgba(251, 146, 60, ${(0.82 * pulse).toFixed(2)})`
              : active
                ? '#fef08a'
                : `rgba(248, 113, 113, ${(0.88 * pulse).toFixed(2)})`;

      // Dark 1px crisp outer shadow behind stepped corners for legibility against bright flames/snow/lanterns
      const drawCorner = (cx0: number, cy0: number, dx: 1 | -1, dy: 1 | -1) => {
        const hx = dx > 0 ? cx0 : cx0 - arm;
        const vy = dy > 0 ? cy0 : cy0 - arm;
        const vx = dx > 0 ? cx0 : cx0 - 2;
        const hy = dy > 0 ? cy0 : cy0 - 2;
        ctx.fillStyle = 'rgba(12, 7, 18, 0.85)';
        ctx.fillRect(hx - 1, hy - 1, arm + 2, 4);
        ctx.fillRect(vx - 1, vy - 1, 4, arm + 2);
        ctx.fillStyle = bracketCol;
        ctx.fillRect(hx, hy, arm, 2);
        ctx.fillRect(vx, vy, 2, arm);
      };
      drawCorner(x1, y1, 1, 1);
      drawCorner(x2, y1, -1, 1);
      drawCorner(x1, y2, 1, -1);
      drawCorner(x2, y2, -1, -1);

      // Compact fitted label pill tightly positioned directly above the sprite's top edge
      const labelText = hs.completed ? `[完] ${hs.label}` : `${hs.emoji} ${hs.label}`;
      ctx.font = '700 9.5px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(labelText).width);
      const pw = Math.max(48, Math.min(168, tw + 12));
      const ph = 15;
      const pillX = Math.max(8, Math.min(MAPLE_W - pw - 8, Math.round(cx - pw / 2)));
      const pillY = Math.max(28, y1 - ph - 4);
      const pillBg = isTaboo
        ? 'rgba(46, 8, 18, 0.96)'
        : hs.completed
          ? 'rgba(8, 32, 26, 0.92)'
          : active
            ? 'rgba(42, 14, 24, 0.95)'
            : 'rgba(18, 10, 22, 0.90)';
      const pillBorder = isTaboo
        ? '#f43f5e'
        : hs.completed
          ? '#34d399'
          : isMech
            ? '#fbbf24'
            : isFolk
              ? active
                ? '#fdba74'
                : '#ea580c'
              : active
                ? '#fde047'
                : '#ef4444';
      const pillTopHi = isTaboo
        ? 'rgba(253, 164, 175, 0.78)'
        : hs.completed
          ? 'rgba(167, 243, 208, 0.55)'
          : isMech
            ? 'rgba(254, 240, 138, 0.78)'
            : isFolk
              ? 'rgba(254, 215, 170, 0.65)'
              : 'rgba(254, 240, 138, 0.7)';

      drawSteppedPill(ctx, pillX, pillY, pw, ph, pillBg, pillBorder, pillTopHi);
      ctx.fillStyle = isTaboo
        ? '#fecdd3'
        : hs.completed
          ? '#a7f3d0'
          : isMech
            ? '#fef08a'
            : isFolk
              ? '#ffedd5'
              : '#fef9c3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, pillX + Math.floor(pw / 2), pillY + 8);
    }
  } finally {
    ctx.restore();
  }
}

function drawMapleAtmosphere(ctx: CanvasRenderingContext2D, state: MapleRenderState): void {
  const t = state.time;
  const parade = clamp01(state.paradeProgress);

  // Subtle autumn lantern night shading mask (kept light so Pixelcore 2D lighting carries the mood cleanly)
  let darkAlpha =
    state.sceneId === 'bamboo_fox_shrine'
      ? 0.12
      : state.sceneId === 'umbrella_workshop'
        ? 0.08
        : state.sceneId === 'torii_steps'
          ? 0.09
          : 0.07;
  if (state.stageCue === 'moon_parade' || state.mainLanternLit) {
    darkAlpha *= 0.24;
  }
  darkAlpha *= 1 - parade * 0.85;

  const maskCanvas = getMapleMaskCanvas();
  if (maskCanvas && darkAlpha > 0.03) {
    const mCtx = maskCanvas.getContext('2d');
    if (mCtx) {
      mCtx.clearRect(0, 0, MAPLE_W, MAPLE_H);
      mCtx.globalCompositeOperation = 'source-over';
      mCtx.fillStyle = `rgba(14, 8, 22, ${darkAlpha.toFixed(3)})`;
      mCtx.fillRect(0, 0, MAPLE_W, MAPLE_H);

      mCtx.globalCompositeOperation = 'destination-out';
      const floorY = getMapleFloorY(state.sceneId);
      const floorDelta = floorY - MAPLE_FLOOR_Y;
      const py = floorY - 28 - state.playerHopY;
      drawLayeredMaskHole(mCtx, state.playerX, py, 96, 80, 0.92, 4);
      for (const actor of state.actors) {
        drawLayeredMaskHole(
          mCtx,
          actor.x,
          actor.y + floorDelta - 30,
          actor.isSpeaking ? 76 : 56,
          actor.isSpeaking ? 64 : 50,
          actor.isSpeaking ? 0.9 : 0.68,
          3
        );
      }
      if (state.sceneId === 'torii_steps') {
        drawLayeredMaskHole(mCtx, 296, 174, 122, 88, 0.86, 3);
      } else if (state.sceneId === 'bamboo_fox_shrine') {
        drawLayeredMaskHole(mCtx, 280, 186, 112, 86, 0.88, 3);
      } else if (state.sceneId === 'moonlit_altar') {
        drawLayeredMaskHole(mCtx, 320, 152, 158, 120, 0.94, 4);
      }

      mCtx.globalCompositeOperation = 'source-over';
      if (maskCanvas.width > 0 && maskCanvas.height > 0) {
        ctx.drawImage(maskCanvas, 0, 0);
      }
    }
  }

  // Expressive Stage Cues (pure crisp integer pixel art!)
  if (state.stageCue === 'chime_rings') {
    for (let r = 0; r < 3; r++) {
      const ring = (t * 1.15 + r * 0.33) % 1;
      const rad = Math.round(14 + ring * 68);
      drawPixelEllipseRing(
        ctx,
        292,
        166,
        rad,
        rad,
        `rgba(253, 224, 71, ${((1 - ring) * 0.56).toFixed(2)})`,
        1
      );
    }
  } else if (state.stageCue === 'flute_melody') {
    for (let i = 0; i < 10; i++) {
      const fx = 140 + ((i * 44 + t * 34) % 360);
      const fy = 142 + Math.sin(t * 3.1 + i * 0.9) * 26;
      ctx.fillStyle = 'rgba(110, 231, 183, 0.62)';
      ctx.fillRect(Math.round(fx), Math.round(fy), 6, 2);
      ctx.fillRect(Math.round(fx + 3), Math.round(fy - 2), 2, 6);
    }
  } else if (state.stageCue === 'mist_umbrella') {
    for (let i = 0; i < 10; i++) {
      const mx = ((i * 78 + t * 28) % (MAPLE_W + 80)) - 40;
      const my = 128 + (i % 4) * 36;
      ctx.fillStyle = 'rgba(255, 228, 230, 0.16)';
      ctx.fillRect(Math.round(mx), my, 52, 6);
    }
  }

  // Grand Golden Moonlight & Lantern Parade Celebration Beams
  const glowIntensity = Math.max(
    parade,
    state.stageCue === 'moon_parade' ? 0.68 : state.mainLanternLit ? 0.36 : 0
  );
  if (glowIntensity > 0.02) {
    for (let ray = 0; ray < 5; ray++) {
      const shimmer = 0.82 + 0.18 * Math.sin(t * 2.2 + ray * 1.4);
      const rx = 92 + ray * 116;
      ctx.fillStyle = `rgba(255, 224, 146, ${(glowIntensity * 0.17 * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 60, 0);
      ctx.lineTo(rx - 26, 316);
      ctx.lineTo(rx - 94, 316);
      ctx.closePath();
      ctx.fill();
    }
    for (let m = 0; m < 26; m++) {
      const mx = ((m * 47 + t * (9 + (m % 3) * 3)) % (MAPLE_W - 40)) + 20;
      const my = ((((m * 31 - t * 10) % 240) + 240) % 240) + 36;
      const tw = 0.45 + 0.55 * Math.sin(t * 3.8 + m * 2.1);
      ctx.fillStyle =
        m % 2 === 0
          ? `rgba(254, 240, 138, ${(glowIntensity * 0.88 * tw).toFixed(2)})`
          : `rgba(251, 113, 133, ${(glowIntensity * 0.82 * tw).toFixed(2)})`;
      ctx.fillRect(Math.round(mx), Math.round(my), m % 4 === 0 ? 2 : 1, m % 4 === 0 ? 2 : 1);
    }
  }
}

function drawForegroundSillHiRes(ctx: CanvasRenderingContext2D, isHd = false): void {
  if (isHd) {
    // Sleek 8px vermilion-gold trim so full 1280×720 HD cobblestone & wooden floor stays 100% unobstructed!
    rect(ctx, 0, HIRES_H - 8, HIRES_W, 8, '#0d0712');
    rect(ctx, 0, HIRES_H - 10, HIRES_W, 2, '#b91c1c');
    return;
  }
  rect(ctx, 0, 636, HIRES_W, 84, '#0d0712');
  rect(ctx, 0, 636, HIRES_W, 6, '#4c1d24');
  rect(ctx, 0, 642, HIRES_W, 2, '#b91c1c');
  rect(ctx, 0, 646, HIRES_W, 2, '#24101a');
  // Subtle golden lacquered stud pins along sill rail
  for (let gx = 40; gx < HIRES_W; gx += 80) {
    rect(ctx, gx, 638, 4, 2, '#eab308');
  }
}

// ============================================================================
// Main Exported Renderer Entrypoint (640×360 Logical, Native 1280×720 Craft)
// ============================================================================

function getMapleHorrorSceneGrime(
  sceneId: MapleSceneId,
  intensity: number
): HorrorSceneGrimeConfig {
  switch (sceneId) {
    case 'torii_steps':
      return {
        intensity,
        bloodstains: [
          { x: 266, y: 262, scale: 1.15, drip: true },
          { x: 326, y: 268, scale: 0.95 },
          { x: 118, y: 264, scale: 0.92, drip: true },
        ],
        scratches: [{ x: 214, y: 196, count: 4, len: 15 }],
        shadowEyes: { x: 64, y: 174, color: '#ef4444' },
      };
    case 'maple_teahouse':
      return {
        intensity,
        bloodstains: [
          { x: 264, y: 234, scale: 0.9, drip: true },
          { x: 256, y: 264, scale: 1.12 },
          { x: 146, y: 274, scale: 0.85 },
        ],
        scratches: [{ x: 68, y: 162, count: 4, len: 16 }],
        cobwebs: [
          { corner: 'tl', size: 32 },
          { corner: 'tr', size: 30 },
        ],
        shadowEyes: { x: 544, y: 122, color: '#ef4444' },
      };
    case 'umbrella_workshop':
      return {
        intensity,
        bloodstains: [
          { x: 282, y: 266, scale: 1.05, drip: true },
          { x: 196, y: 272, scale: 0.85 },
        ],
        scratches: [
          { x: 204, y: 52, count: 4, len: 22 },
          { x: 384, y: 66, count: 5, len: 20 },
          { x: 472, y: 168, count: 4, len: 18 },
        ],
        cobwebs: [
          { corner: 'tl', size: 34 },
          { corner: 'tr', size: 34 },
        ],
        shadowEyes: { x: 498, y: 118, color: '#ef4444' },
      };
    case 'bamboo_fox_shrine':
      return {
        intensity,
        bloodstains: [
          { x: 206, y: 264, scale: 0.92 },
          { x: 354, y: 266, scale: 0.85 },
        ],
        scratches: [{ x: 218, y: 170, count: 4, len: 16 }],
        shadowEyes: { x: 96, y: 170, color: '#ef4444' },
      };
    case 'moonlit_altar':
    default:
      return {
        intensity,
        bloodstains: [
          { x: 278, y: 268, scale: 1.0, drip: true },
          { x: 364, y: 266, scale: 0.9 },
        ],
        scratches: [{ x: 138, y: 168, count: 4, len: 18 }],
        shadowEyes: { x: 546, y: 186, color: '#ef4444' },
      };
  }
}

function buildMaplePixelcorePreset(
  state: MapleRenderState,
  owLevel: number
): PixelcoreLightingPreset {
  const parade = clamp01(state.paradeProgress);
  const bloom = clamp01(state.lanternBloom ?? (state.mainLanternLit ? 1 : 0));
  const owBlend = state.otherworldActive ? 1 : clamp01(owLevel);
  const otherworld = owBlend >= 0.25;

  // Normal: deep plum-indigo twilight (0.14); Otherworld: crimson-violet eclipse (0.20)
  const ambientRgb = otherworld ? '28, 8, 22' : '18, 12, 34';
  const baseAmbient = 0.14 + owBlend * 0.06;
  const ambientAlpha = Math.max(0.1, Math.min(0.2, baseAmbient - parade * 0.035));

  const vermilionRgb = otherworld ? '255, 76, 62' : '255, 118, 68';
  const amberRgb = otherworld ? '240, 102, 74' : '255, 202, 110';
  const moonShaftRgb = otherworld ? '224, 148, 178' : '196, 220, 255';
  const cobbleSpecRgb = otherworld ? '255, 118, 102' : '255, 198, 134';
  const lanternFlicker = otherworld ? 0.12 : 0.09;

  // Player's hand-held red festival paper lantern follows player cleanly
  const dir = state.facing === 'right' ? 1 : -1;
  const playerLanternPool = {
    x: Math.round(state.playerX + dir * 15),
    y: Math.round(MAPLE_FLOOR_Y - 34 - state.playerHopY),
    radius: 54,
    rgb: vermilionRgb,
    intensity: 0.16,
    aspect: 0.8,
    flicker: lanternFlicker,
    seed: 99.1,
  };

  switch (state.sceneId) {
    case 'torii_steps':
      return {
        ambientRgb,
        ambientAlpha,
        edgeVignetteAlpha: otherworld ? 0.16 : 0.13,
        edgeVignetteRgb: otherworld ? '20, 6, 16' : '12, 8, 24',
        crevices: [{ y: 258, thickness: 4, alpha: 0.34 }],
        shafts: [
          // Silver moonlight slicing through autumn maple canopies & monumental Torii gate
          {
            x: 110,
            y: 24,
            width: 34,
            slantX: 56,
            height: 244,
            rgb: moonShaftRgb,
            alpha: 0.09,
            floorLanding: true,
            motes: 5,
            seed: 11,
          },
          {
            x: 274,
            y: 120,
            width: 46,
            slantX: 44,
            height: 152,
            rgb: moonShaftRgb,
            alpha: 0.1,
            floorLanding: true,
            motes: 6,
            seed: 22,
          },
          {
            x: 454,
            y: 28,
            width: 38,
            slantX: -48,
            height: 240,
            rgb: moonShaftRgb,
            alpha: 0.09,
            floorLanding: true,
            motes: 5,
            seed: 33,
          },
        ],
        pools: [
          // Flanking vermilion chochin lanterns on Torii
          { x: 184, y: 152, radius: 68, rgb: vermilionRgb, intensity: 0.22, aspect: 0.78, flicker: lanternFlicker, seed: 1.2 },
          { x: 408, y: 152, radius: 68, rgb: vermilionRgb, intensity: 0.22, aspect: 0.78, flicker: lanternFlicker, seed: 2.5 },
          // Carved stone Toro lantern warm amber pools
          { x: 74, y: 218, radius: 62, rgb: amberRgb, intensity: 0.2, aspect: 0.76, flicker: lanternFlicker, seed: 3.8 },
          { x: 486, y: 218, radius: 66, rgb: amberRgb, intensity: 0.2, aspect: 0.76, flicker: lanternFlicker, seed: 4.4 },
          // Wind-chime & flagstone bounce (HD-aligned to MAPLE_PROP_RECTS.hs_wind_chime center 182, 176)
          {
            x: isHdSceneReady('inst_maple_torii_steps') ? 182 : 292,
            y: isHdSceneReady('inst_maple_torii_steps') ? 176 : 174,
            radius: 58,
            rgb: amberRgb,
            intensity: 0.16,
            aspect: 0.8,
            flicker: 0.07,
            seed: 5.1,
          },
          { x: 296, y: 274, radius: 110, rgb: vermilionRgb, intensity: 0.14, aspect: 0.3, flicker: 0.07, seed: 6.3 },
          playerLanternPool,
        ],
        speculars: [
          { x: 146, y: 274, width: 74, height: 14, rgb: cobbleSpecRgb, alpha: 0.15, seed: 1 },
          { x: 296, y: 280, width: 96, height: 14, rgb: moonShaftRgb, alpha: 0.13, seed: 2 },
          { x: 462, y: 274, width: 76, height: 14, rgb: cobbleSpecRgb, alpha: 0.15, seed: 3 },
        ],
        framing: 'maple_twigs',
        framingColor: otherworld ? '#160612' : '#0d0b18',
      };

    case 'maple_teahouse':
      return {
        ambientRgb,
        ambientAlpha: Math.max(0.1, ambientAlpha - 0.01),
        edgeVignetteAlpha: otherworld ? 0.16 : 0.13,
        edgeVignetteRgb: otherworld ? '20, 6, 16' : '14, 9, 24',
        crevices: [
          { y: 258, thickness: 4, alpha: 0.32 },
          { y: 46, thickness: 3, alpha: 0.22 },
        ],
        shafts: [
          // Soft backlit shoji window moonlight shafts across tatami mats
          {
            x: 96,
            y: 62,
            width: 48,
            slantX: 48,
            height: 208,
            rgb: otherworld ? moonShaftRgb : '255, 224, 168',
            alpha: 0.09,
            floorLanding: true,
            motes: 5,
            seed: 41,
          },
          {
            x: 270,
            y: 62,
            width: 48,
            slantX: 44,
            height: 208,
            rgb: otherworld ? moonShaftRgb : '255, 224, 168',
            alpha: 0.09,
            floorLanding: true,
            motes: 5,
            seed: 52,
          },
        ],
        pools: [
          // Three swaying red paper chochin lanterns under cedar rafters
          { x: 153, y: 74, radius: 66, rgb: vermilionRgb, intensity: 0.22, aspect: 0.76, flicker: lanternFlicker, seed: 7.1 },
          { x: 323, y: 72, radius: 74, rgb: vermilionRgb, intensity: 0.23, aspect: 0.76, flicker: lanternFlicker, seed: 8.3 },
          { x: 494, y: 74, radius: 66, rgb: vermilionRgb, intensity: 0.21, aspect: 0.76, flicker: lanternFlicker, seed: 9.2 },
          // Chabudai tea table & lectern scroll warm amber pools
          { x: 224, y: 214, radius: 78, rgb: amberRgb, intensity: 0.2, aspect: 0.56, flicker: 0.08, seed: 10.1 },
          { x: 348, y: 204, radius: 72, rgb: amberRgb, intensity: 0.18, aspect: 0.58, flicker: 0.08, seed: 11.4 },
          playerLanternPool,
        ],
        speculars: [
          { x: 218, y: 274, width: 82, height: 12, rgb: cobbleSpecRgb, alpha: 0.13, seed: 4 },
          { x: 356, y: 280, width: 88, height: 12, rgb: cobbleSpecRgb, alpha: 0.12, seed: 5 },
          { x: 488, y: 274, width: 68, height: 12, rgb: cobbleSpecRgb, alpha: 0.12, seed: 6 },
        ],
        framing: 'maple_twigs',
        framingColor: otherworld ? '#160612' : '#0d0b18',
      };

    case 'umbrella_workshop':
      return {
        ambientRgb,
        ambientAlpha,
        edgeVignetteAlpha: otherworld ? 0.17 : 0.14,
        edgeVignetteRgb: otherworld ? '20, 6, 16' : '12, 8, 22',
        crevices: [
          { y: 258, thickness: 4, alpha: 0.34 },
          { y: 42, thickness: 3, alpha: 0.22 },
        ],
        shafts: [
          // Silver moonlight slicing diagonally through right autumn lattice window
          {
            x: 446,
            y: 56,
            width: 56,
            slantX: -66,
            height: 214,
            rgb: moonShaftRgb,
            alpha: 0.11,
            floorLanding: true,
            motes: 6,
            seed: 63,
          },
          {
            x: 504,
            y: 56,
            width: 34,
            slantX: -54,
            height: 214,
            rgb: moonShaftRgb,
            alpha: 0.08,
            floorLanding: true,
            motes: 4,
            seed: 74,
          },
        ],
        pools: [
          // Shelf drying lanterns
          { x: 122, y: 184, radius: 68, rgb: vermilionRgb, intensity: 0.22, aspect: 0.78, flicker: lanternFlicker, seed: 12.2 },
          // Center crimson-gold maple wagasa hero workbench pool
          { x: 276, y: 184, radius: 84, rgb: vermilionRgb, intensity: 0.22, aspect: 0.72, flicker: 0.08, seed: 13.5 },
          { x: 276, y: 274, radius: 96, rgb: amberRgb, intensity: 0.14, aspect: 0.32, flicker: 0.07, seed: 14.3 },
          // Hanging craftsman amber lantern
          { x: 392, y: 154, radius: 70, rgb: amberRgb, intensity: 0.22, aspect: 0.78, flicker: lanternFlicker, seed: 15.1 },
          playerLanternPool,
        ],
        speculars: [
          { x: 154, y: 276, width: 68, height: 14, rgb: cobbleSpecRgb, alpha: 0.14, seed: 7 },
          { x: 282, y: 280, width: 84, height: 14, rgb: cobbleSpecRgb, alpha: 0.14, seed: 8 },
          { x: 422, y: 274, width: 78, height: 14, rgb: moonShaftRgb, alpha: 0.14, seed: 9 },
        ],
        framing: 'maple_twigs',
        framingColor: otherworld ? '#160612' : '#0d0b18',
      };

    case 'bamboo_fox_shrine':
      return {
        ambientRgb,
        ambientAlpha: Math.min(0.2, ambientAlpha + 0.01),
        edgeVignetteAlpha: otherworld ? 0.17 : 0.14,
        edgeVignetteRgb: otherworld ? '20, 6, 16' : '10, 14, 24',
        crevices: [{ y: 258, thickness: 4, alpha: 0.34 }],
        shafts: [
          // Silver moonlight shafts slicing through tall segmented jade bamboo canopy
          {
            x: 120,
            y: 0,
            width: 38,
            slantX: 64,
            height: 270,
            rgb: moonShaftRgb,
            alpha: 0.1,
            floorLanding: true,
            motes: 6,
            seed: 81,
          },
          {
            x: 262,
            y: 0,
            width: 44,
            slantX: 60,
            height: 270,
            rgb: moonShaftRgb,
            alpha: 0.11,
            floorLanding: true,
            motes: 6,
            seed: 92,
          },
          {
            x: 424,
            y: 0,
            width: 38,
            slantX: 56,
            height: 270,
            rgb: moonShaftRgb,
            alpha: 0.09,
            floorLanding: true,
            motes: 5,
            seed: 103,
          },
        ],
        pools: [
          // Fox-shrine eaves swaying chochin lanterns
          { x: 219, y: 150, radius: 60, rgb: vermilionRgb, intensity: 0.21, aspect: 0.78, flicker: lanternFlicker, seed: 16.2 },
          { x: 341, y: 150, radius: 60, rgb: vermilionRgb, intensity: 0.21, aspect: 0.78, flicker: lanternFlicker, seed: 17.4 },
          // Path paper Andon lanterns lining wet mossy cobblestones
          { x: 98, y: 252, radius: 52, rgb: amberRgb, intensity: 0.18, aspect: 0.44, flicker: lanternFlicker, seed: 18.1 },
          { x: 178, y: 252, radius: 52, rgb: amberRgb, intensity: 0.18, aspect: 0.44, flicker: lanternFlicker, seed: 19.3 },
          { x: 387, y: 252, radius: 52, rgb: amberRgb, intensity: 0.18, aspect: 0.44, flicker: lanternFlicker, seed: 20.5 },
          { x: 481, y: 252, radius: 52, rgb: amberRgb, intensity: 0.18, aspect: 0.44, flicker: lanternFlicker, seed: 21.7 },
          // Emerald bamboo flute shrine glow
          {
            x: 280,
            y: 208,
            radius: 62,
            rgb: otherworld ? vermilionRgb : '116, 238, 196',
            intensity: 0.16,
            aspect: 0.7,
            flicker: 0.07,
            seed: 22.9,
          },
          playerLanternPool,
        ],
        speculars: [
          { x: 148, y: 276, width: 76, height: 14, rgb: moonShaftRgb, alpha: 0.14, seed: 10 },
          { x: 284, y: 282, width: 88, height: 14, rgb: cobbleSpecRgb, alpha: 0.15, seed: 11 },
          { x: 446, y: 276, width: 78, height: 14, rgb: moonShaftRgb, alpha: 0.14, seed: 12 },
        ],
        framing: 'maple_twigs',
        framingColor: otherworld ? '#160612' : '#0d0b18',
      };

    case 'moonlit_altar':
    default: {
      const lit = state.mainLanternLit || parade > 0.05 || bloom > 0.05;
      return {
        ambientRgb,
        ambientAlpha: Math.max(0.1, ambientAlpha - bloom * 0.03),
        edgeVignetteAlpha: otherworld ? 0.16 : 0.13,
        edgeVignetteRgb: otherworld ? '20, 6, 16' : '12, 8, 24',
        crevices: [{ y: 258, thickness: 4, alpha: 0.32 }],
        shafts: [
          // Twin harvest-moon volumetric shafts framing the mountaintop pavilion
          {
            x: 184,
            y: 34,
            width: 52,
            slantX: 46,
            height: 236,
            rgb: lit && !otherworld ? '255, 226, 154' : moonShaftRgb,
            alpha: lit ? 0.12 : 0.09,
            floorLanding: true,
            motes: 6,
            seed: 111,
          },
          {
            x: 404,
            y: 34,
            width: 52,
            slantX: -46,
            height: 236,
            rgb: lit && !otherworld ? '255, 226, 154' : moonShaftRgb,
            alpha: lit ? 0.12 : 0.09,
            floorLanding: true,
            motes: 6,
            seed: 122,
          },
        ],
        pools: [
          // Giant Main Return Lantern & bronze brazier hearth
          {
            x: 320,
            y: 178,
            radius: lit ? 116 : 78,
            rgb: lit && !otherworld ? amberRgb : vermilionRgb,
            intensity: lit ? 0.28 : 0.18,
            aspect: 0.8,
            flicker: lanternFlicker,
            seed: 23.1,
          },
          {
            x: 320,
            y: 272,
            radius: lit ? 132 : 96,
            rgb: vermilionRgb,
            intensity: lit ? 0.18 : 0.13,
            aspect: 0.3,
            flicker: lanternFlicker,
            seed: 24.4,
          },
          // Arching pavilion lantern garlands
          { x: 174, y: 84, radius: 64, rgb: vermilionRgb, intensity: 0.2, aspect: 0.74, flicker: lanternFlicker, seed: 25.2 },
          { x: 466, y: 84, radius: 64, rgb: vermilionRgb, intensity: 0.2, aspect: 0.74, flicker: lanternFlicker, seed: 26.8 },
          playerLanternPool,
        ],
        speculars: [
          { x: 192, y: 276, width: 76, height: 14, rgb: cobbleSpecRgb, alpha: 0.15, seed: 13 },
          { x: 320, y: 282, width: 108, height: 16, rgb: lit && !otherworld ? '255, 222, 138' : cobbleSpecRgb, alpha: 0.18, seed: 14 },
          { x: 448, y: 276, width: 76, height: 14, rgb: cobbleSpecRgb, alpha: 0.15, seed: 15 },
        ],
        framing: 'maple_twigs',
        framingColor: otherworld ? '#160612' : '#0d0b18',
      };
    }
  }
}

// ============================================================================
// Independent Stateful Interactive Mechanisms Layer (Over HD Instance Backdrop)
// ============================================================================

function drawMapleHdLiveMechanismsHiRes(
  ctx: CanvasRenderingContext2D,
  state: MapleRenderState
): void {
  const t = state.time;

  switch (state.sceneId) {
    case 'torii_steps': {
      // Wind-chime tanzaku sway glint (hi-res cx=364, y=346..374 matching MAPLE_PROP_RECTS.hs_wind_chime center 182, 176)
      const chSway = Math.round(Math.sin(t * 3.1) * 4);
      rect(ctx, 361 + chSway, 346, 8, 28, '#fef3c7');
      drawPixelGlow(ctx, 364 + chSway, 356, 26, 22, '#fbbf24', 0.22, 3);

      // Four-Element Talisman Stone Pedestal seal state (hi-res cx=1068, y=392..516)
      const solved = Boolean(state.talismanSealSolved);
      const sPulse = 0.78 + 0.22 * Math.sin(t * 4.4);
      drawPixelGlow(
        ctx,
        1068,
        444,
        (solved ? 54 : 36) * sPulse,
        (solved ? 54 : 36) * sPulse,
        solved ? '#fbbf24' : '#38bdf8',
        solved ? 0.36 : 0.2,
        3
      );
      if (solved) {
        drawPixelEllipseRing(ctx, 1068, 444, 34, 34, 'rgba(254, 240, 138, 0.72)', 2);
      }

      // Taboo Trap ①: Eerie Pale-Cyan 100th Shadowless Ghost Lantern (hi-res cx=232, cy=408)
      const gPulse = 0.65 + 0.35 * Math.sin(t * 5.2);
      const lSway = Math.round(Math.sin(t * 2.6) * 3);
      drawPixelGlow(ctx, 232 + lSway, 408, 42 * gPulse, 48 * gPulse, '#67e8f9', 0.32 * gPulse, 4);
      drawBevelPanel(ctx, 218 + lSway, 386, 28, 42, '#e0f2fe', '#083344', 2);
      rect(ctx, 224 + lSway, 394, 16, 26, '#a5f3fc');
      break;
    }

    case 'maple_teahouse': {
      // Rising amber hojicha tea steam aligned onto left half of real HD wooden tea counter (hi-res 822, 434)
      for (let s = 0; s < 4; s++) {
        const p = (t * 0.72 + s * 0.25) % 1;
        const sx = 822 + Math.round(Math.sin(p * 6 + s) * 6);
        const sy = Math.round(434 - p * 42);
        ctx.fillStyle = `rgba(254, 243, 199, ${(Math.sin(p * Math.PI) * 0.65).toFixed(2)})`;
        ctx.fillRect(sx, sy, 4, 5);
      }

      // Taboo Trap ②: Shadowless White Porcelain Teacup resting on far-right end of real HD tea counter (hi-res cx=1106, cy=454)
      const cPulse = 0.65 + 0.35 * Math.sin(t * 4.8);
      drawPixelGlow(ctx, 1106, 454, 30 * cPulse, 26 * cPulse, '#bae6fd', 0.3 * cPulse, 3);
      drawBevelPanel(ctx, 1094, 444, 24, 18, '#f8fafc', '#0f172a', 2);
      rect(ctx, 1098, 448, 16, 4, '#38bdf8');

      // Animated Lantern-Tally Parchment Scroll centered on tea counter (`scrollUnfurled` 0..1, hi-res x=930..994, y=428..496)
      const unfurl = clamp01(state.scrollUnfurled ?? 0);
      if (unfurl > 0.04) {
        const sh = Math.round(24 + unfurl * 68);
        drawBevelPanel(ctx, 932, 428, 62, sh, '#fef3c7', '#78350f', 2);
        drawPixelGlow(ctx, 963, 428 + sh / 2, 54 * unfurl, 46 * unfurl, '#fbbf24', 0.32 * unfurl, 3);
      }
      break;
    }

    case 'umbrella_workshop': {
      // Hero Crimson-Gold Maple Wagasa inspection state aligned to central wooden easel (hi-res cx=580, cy=454)
      const inspected = clamp01(state.wagasaInspected ?? (state.hasRedUmbrella ? 1 : 0));
      const uPulse = 0.78 + 0.22 * Math.sin(t * 4.2);
      drawPixelGlow(
        ctx,
        580,
        454,
        (68 + inspected * 32) * uPulse,
        (56 + inspected * 24) * uPulse,
        inspected > 0.4 ? '#fbbf24' : '#ef4444',
        0.24 + inspected * 0.16,
        4
      );
      if (inspected > 0.35) {
        drawPixelEllipseRing(ctx, 580, 454, Math.round(52 * inspected), Math.round(52 * inspected), 'rgba(254, 240, 138, 0.72)', 2);
      }
      break;
    }

    case 'bamboo_fox_shrine': {
      const foxTurn = clamp01(state.foxStatueTurned ?? 0);
      // Glowing emerald bamboo flute on real HD shrine veranda steps (hi-res cx=420, y=456 -> logical 210, 228)
      drawPixelGlow(ctx, 420, 456, 54, 28, '#34d399', 0.24 + 0.08 * Math.sin(t * 3.6), 3);

      // Interactive Stone Fox Bronze-Bell Mechanism aura aligned directly onto the real HD stone fox statue (hi-res cx=942, cy=476 -> logical x=444..498, y=184..286)
      const foxCx = 942;
      const foxCy = 476;
      const bellPulse = 0.75 + 0.25 * Math.sin(t * 4.4);
      drawPixelGlow(ctx, foxCx, foxCy - 18, (32 + foxTurn * 62) * bellPulse, (34 + foxTurn * 56) * bellPulse, '#fbbf24', 0.18 + 0.26 * foxTurn, 4);
      if (foxTurn > 0.02) {
        drawPixelEllipseRing(ctx, foxCx, foxCy - 24, Math.round(72 * foxTurn), Math.round(28 * foxTurn), `rgba(251, 191, 36, ${(0.72 * foxTurn).toFixed(2)})`, 2);
        for (let g = 0; g < 8; g++) {
          const a = t * 1.9 + (g * Math.PI) / 4;
          const gx = Math.round(foxCx + Math.cos(a) * 86 * foxTurn);
          const gy = Math.round(foxCy - 24 + Math.sin(a) * 32 * foxTurn);
          rect(ctx, gx - 2, gy - 2, 4, 4, g % 2 === 0 ? '#fef08a' : '#f59e0b');
        }
      }

      // Far-Right Physical Rising Golden Moon-Cloud Stone Steps & Portal (`moonStepsRise` 0..1, hi-res x=1044..1260, clear of stone fox!)
      const stepsProg = clamp01(state.moonStepsRise ?? (state.altarUnlocked ? 1 : 0));
      if (stepsProg > 0.005) {
        const pulse = 0.78 + 0.22 * Math.sin(t * 4.2);
        ctx.save();
        try {
          ctx.beginPath();
          ctx.rect(1036, 232, 240, 340);
          ctx.clip();
          const archP = clamp01((stepsProg - 0.3) / 0.7);
          if (archP > 0.01) {
            const archEase = 1 - Math.pow(1 - archP, 3);
            const portalY = 344 + Math.round((1 - archEase) * 200);
            drawBevelPanel(ctx, 1110, portalY, 120, 174, '#7f1d1d', '#24070a', 3);
            rect(ctx, 1124, portalY + 14, 92, 156, '#fde047');
            rect(ctx, 1136, portalY + 26, 68, 136, '#fffbeb');
            drawPixelGlow(ctx, 1170, portalY + 90, 92 * pulse * archEase, 104 * pulse * archEase, '#fbbf24', 0.4 * pulse * archEase, 4);
          }
          for (let i = 0; i < 6; i++) {
            const localP = clamp01((stepsProg - i * 0.1) / 0.36);
            if (localP <= 0.01) continue;
            const eased = 1 - Math.pow(1 - localP, 3);
            const sx = 1046 + i * 14;
            const sw = 122 - i * 6;
            const curY = Math.round(542 - i * 19 + (1 - eased) * 70);
            drawBevelPanel(ctx, sx, curY, sw, 14, '#4d5d63', '#141c24', 2);
            rect(ctx, sx + 3, curY + 2, sw - 6, 3, '#fde047');
          }
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'moonlit_altar': {
      // Main Return Lantern & Bronze Brazier Spirit Flame Bloom (`lanternBloom` / `mainLanternLit`)
      const bloom = clamp01(state.lanternBloom ?? (state.mainLanternLit ? 1 : 0));
      const lit = state.mainLanternLit || state.paradeProgress > 0.05 || bloom > 0.05;
      if (lit) {
        const p = 0.84 + 0.16 * Math.sin(t * 4.8);
        const strength = Math.max(0.45, bloom, state.paradeProgress);
        drawPixelGlow(ctx, 640, 356, (124 + strength * 72) * p, (112 + strength * 64) * p, '#fbbf24', 0.38 * strength, 4);
        drawPixelGlow(ctx, 640, 356, 72 * p, 64 * p, '#ef4444', 0.24 * strength, 3);
        for (let f = 0; f < 10; f++) {
          const life = (t * 0.72 + f * 0.11) % 1;
          const fx = 640 + Math.round(Math.sin(life * 6 + f * 1.4) * (28 + life * 44));
          const fy = Math.round(420 - life * 210);
          rect(ctx, fx, fy, 4, 4, f % 2 === 0 ? '#fef08a' : '#fb923c');
        }
      }
      break;
    }
  }
}

export function renderMapleParadeScene(
  ctx: CanvasRenderingContext2D,
  rawState: MapleRenderState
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
  const safePlayerX = Number.isFinite(rawState.playerX) ? rawState.playerX : MAPLE_W / 2;
  const safePlayerHopY = Number.isFinite(rawState.playerHopY) ? rawState.playerHopY : 0;
  const safeWalkTargetX =
    rawState.walkTargetX !== null && Number.isFinite(rawState.walkTargetX)
      ? rawState.walkTargetX
      : null;
  const safeActors = rawState.actors
    .filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y))
    .map((a) => (Number.isFinite(a.hopOffset) ? a : { ...a, hopOffset: 0 }));
  const state: MapleRenderState = {
    ...rawState,
    time: safeTime,
    playerX: safePlayerX,
    playerHopY: safePlayerHopY,
    walkTargetX: safeWalkTargetX,
    actors: safeActors,
    paradeProgress: clamp01(rawState.paradeProgress),
    foxStatueTurned:
      rawState.foxStatueTurned !== undefined ? clamp01(rawState.foxStatueTurned) : undefined,
    moonStepsRise:
      rawState.moonStepsRise !== undefined ? clamp01(rawState.moonStepsRise) : undefined,
    lanternBloom:
      rawState.lanternBloom !== undefined ? clamp01(rawState.lanternBloom) : undefined,
    scrollUnfurled:
      rawState.scrollUnfurled !== undefined ? clamp01(rawState.scrollUnfurled) : undefined,
    wagasaInspected:
      rawState.wagasaInspected !== undefined ? clamp01(rawState.wagasaInspected) : undefined,
    otherworldLevel:
      rawState.otherworldLevel !== undefined ? clamp01(rawState.otherworldLevel) : undefined,
  };

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    const lanternSeaProgress = clamp01(
      Math.max(
        state.paradeProgress,
        state.lanternBloom ?? (state.mainLanternLit ? 1 : 0)
      )
    );
    const horrorFade = 1 - lanternSeaProgress;
    const cluesFound = state.cluesFound ?? 0;
    const owLevel = clamp01(state.otherworldLevel ?? 0);
    // Peaceful Autumn Festival Start -> Sudden Oumagatoki Shift:
    // In Act 1 (cluesFound === 0 and before Otherworld triggers), ZERO bloodstains, grime, or dread vignette!
    // Only when Otherworld (逢魔时刻) erupts do crimson bloodstains & eerie decay overtake the lantern street!
    const grimeIntensity = owLevel > 0.01 ? horrorFade * owLevel * 0.92 : 0;
    const dreadIntensity =
      cluesFound === 0 && owLevel <= 0.01
        ? 0
        : horrorFade * (owLevel > 0.01 ? owLevel * 0.58 : Math.min(0.14, cluesFound * 0.04));

    let camApplied = false;
    let renderCompleted = false;
    try {
      camApplied = beginCinematicCameraTransform(
        ctx,
        state.cinematicCam,
        MAPLE_W,
        MAPLE_H
      );

      // 1. HD Instance Room Backdrop (+ Independent Live Mechanisms) OR Native 1280×720 Procedural Fallback
      const hdSceneId = MAPLE_HD_SCENE_IDS[state.sceneId];
      const drewHd = drawHdInstanceBackdrop(ctx, hdSceneId, MAPLE_W, MAPLE_H, {
        otherworldAlpha: owLevel * horrorFade,
        dawnProgress: lanternSeaProgress * 0.5,
      });

      ctx.save();
      try {
        ctx.scale(0.5, 0.5);
        ctx.imageSmoothingEnabled = false;
        if (drewHd) {
          releaseCachedSkyMap();
          drawMapleHdLiveMechanismsHiRes(ctx, state);
        } else {
          switch (state.sceneId) {
            case 'torii_steps':
              drawToriiStepsSceneHiRes(ctx, state);
              break;
            case 'maple_teahouse':
              drawMapleTeahouseSceneHiRes(ctx, state);
              break;
            case 'umbrella_workshop':
              drawUmbrellaWorkshopSceneHiRes(ctx, state);
              break;
            case 'bamboo_fox_shrine':
              drawBambooFoxShrineSceneHiRes(ctx, state);
              break;
            case 'moonlit_altar':
              drawMoonlitAltarSceneHiRes(ctx, state);
              break;
          }
        }
        if (!drewHd) {
          drawScenePortalsHiRes(ctx, state);
        }
      } finally {
        ctx.restore();
      }

      // 1b. Oumagatoki Spirit-Realm Environmental Grime (ZERO in peaceful Act 1 / Normal World; erupts on Otherworld shift!)
      if (grimeIntensity > 0.004) {
        renderHorrorSceneDetails(
          ctx,
          state.time,
          getMapleHorrorSceneGrime(state.sceneId, grimeIntensity)
        );
      }

      // 2. Crisp Logical-Space Portal Pill Labels
      drawScenePortalLabels(ctx, state);

      // 3. Click-to-Walk Target Floor Ripple (aligned per-scene to HD unobstructed floorY)
      const floorY = getMapleFloorY(state.sceneId);
      const floorDelta = floorY - MAPLE_FLOOR_Y;
      if (state.walkTargetX !== null) {
        drawWalkTargetBeacon(ctx, state.walkTargetX, state.time, floorY);
      }

      // 4. Folklore Rule & Cast Beacons (empty during cutscenes)
      drawHotspotsAndBeacons(ctx, state);

      // 5. Y-Sorted Unified Town-Grade 72×96 NPCs + Player Layer
      const timeMs = Math.max(0, state.time * 1000);
      type DepthEnt =
        | { kind: 'actor'; y: number; order: number; actor: MapleRenderActor }
        | { kind: 'player'; y: number; order: number };

      const entities: DepthEnt[] = state.actors.map((actor, idx) => ({
        kind: 'actor',
        y: actor.y + floorDelta,
        order: idx,
        actor: { ...actor, y: actor.y + floorDelta },
      }));
      entities.push({ kind: 'player', y: floorY, order: 10000 });
      entities.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.order - b.order));

      for (const ent of entities) {
        if (ent.kind === 'actor') {
          const actor = ent.actor;
          const spriteId = SPECIES_TO_SPRITE[actor.species];
          const folkHsId = `hs_talk_${actor.id}`;
          const highlight =
            state.hoveredHotspotId === folkHsId ||
            Boolean(state.showHints && state.nearbyHotspotId === folkHsId);

          drawMysteryCastSprite(
            ctx,
            spriteId,
            Math.round(actor.x),
            Math.round(actor.y - actor.hopOffset),
            {
              timeMs,
              facing: actor.facing,
              speaking: Boolean(actor.isSpeaking),
              highlight,
              scale: 1.5,
              bobPhase: hashSeed(actor.id),
            }
          );
        } else {
          if (state.playerSpeaking) {
            const pulse = 0.88 + 0.12 * Math.sin(state.time * 5.2);
            drawPixelGlow(
              ctx,
              state.playerX,
              floorY + 1,
              23 * pulse,
              7.5 * pulse,
              '#fbbf24',
              0.38,
              3
            );
            drawPixelEllipseRing(
              ctx,
              Math.round(state.playerX),
              floorY + 1,
              Math.round(17 * pulse),
              Math.round(5.4 * pulse),
              'rgba(254, 240, 138, 0.8)',
              1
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

          // Player's crisp native 1280×720 hand-held Red Festival Paper Lantern & Crimson Wagasa!
          const dir = state.facing === 'right' ? 1 : -1;
          const lx = Math.round((state.playerX + dir * Math.round(10 * playerScale)) * 2);
          const ly = Math.round((floorY - state.playerHopY - Math.round(23 * playerScale)) * 2);

          ctx.save();
          try {
            ctx.scale(0.5, 0.5);
            ctx.imageSmoothingEnabled = false;
            drawHiResChochinLantern(ctx, lx, ly, 16, 22, state.time, {
              cordLen: 10,
              swayAmp: state.walking ? 4.8 : 1.8,
              glow: true,
              tassel: true,
            });

            if (
              state.hasRedUmbrella &&
              (state.sceneId === 'umbrella_workshop' ||
                state.sceneId === 'bamboo_fox_shrine' ||
                state.stageCue === 'mist_umbrella')
            ) {
              drawHiResWagasaSide(
                ctx,
                (state.playerX - dir * 5) * 2,
                (floorY - state.playerHopY - 62) * 2,
                44,
                '#dc2626',
                '#991b1b',
                '#fde047',
                state.walking ? Math.sin(state.time * 9) * 3.0 : 0
              );
            }
          } finally {
            ctx.restore();
          }
        }
      }

      // 6. Autumn Lantern Atmospheric Lighting & Stage Cues
      drawMapleAtmosphere(ctx, state);

      // 6b. Pixelcore 2D Scene Lighting (plum-indigo twilight / crimson-violet eclipse, lantern pools, moonlight shafts & wet cobble sheen)
      applyPixelcoreSceneLighting(
        ctx,
        MAPLE_W,
        MAPLE_H,
        state.time,
        buildMaplePixelcorePreset(state, owLevel)
      );

      // 7. Native 1280×720 Foreground Architectural Sill
      ctx.save();
      try {
        ctx.scale(0.5, 0.5);
        ctx.imageSmoothingEnabled = false;
        drawForegroundSillHiRes(ctx, drewHd);
      } finally {
        ctx.restore();
      }

      // 7b. Oumagatoki Crimson Vignette & Floor Mist (ZERO in peaceful Act 1 start; full dread once Otherworld shifts!)
      if (dreadIntensity > 0.004) {
        renderHorrorAtmosphereOverlay(ctx, state.time, {
          dreadLevel: dreadIntensity,
          tint: 'crimson',
          enableFlicker: owLevel > 0.15,
        });
      }

      // 8. Top Unobstructed Emote Bubbles & Compact Non-Overlapping Nameplates
      for (const actor of state.actors) {
        if (actor.emote && actor.emote !== 'none') {
          const headTopY = Math.max(16, Math.round(actor.y + floorDelta - actor.hopOffset) - 94);
          const ex = Math.round(actor.x + (actor.isSpeaking ? 18 : 0));
          drawFolkloreEmoteBubble(ctx, ex, headTopY, actor.emote, state.time);
        }
      }
      drawCastAndPlayerNameplates(ctx, state);

      renderCompleted = true;
    } finally {
      if (renderCompleted) {
        endCinematicCameraTransform(
          ctx,
          state.cinematicCam,
          camApplied,
          MAPLE_W,
          MAPLE_H
        );
      } else if (camApplied) {
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }
}
