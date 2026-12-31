/**
 * 《404 午夜动物园 · 守则怪谈漫游》
 * Native 1280×720 Koi-Density Pixel Art Renderer & Unified 72×96 Cast Engine
 *
 * Logical world coordinates: 640×360 (caller scales ctx by 2× onto 1280×720 canvas).
 * Scenic architecture, skies, reefs, whale aquarium, marble fountains, and archive
 * interiors render at true 1:1 native 1280×720 via `beginHiRes` (`ctx.scale(0.5, 0.5)`).
 * Pure crisp integer pixel art with Bayer 4×4 ordered dithering, beveled
 * masonry/timber, and layered translucent pixel glows (zero blur filters).
 */

import type { CharacterConfig } from './character';
import {
  bevelRect,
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
  drawCachedBotanicalHedge,
  drawCachedCypressTree,
  drawCachedFoliageCanopy,
  drawGnarledBranch,
} from './pixelFoliageEngine';
import type { StoryActorPose, StoryEmoteId } from './storyTheaterTypes';
import type { ZooActorSpecies, ZooStageCue, ZooZoneId } from './midnightZooScript';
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
import { drawHdInstanceBackdrop, type HdSceneId } from './hdSceneBackdrop';

const ZOO_HD_SCENE_IDS: Record<ZooZoneId, HdSceneId> = {
  gate_plaza: 'inst_zoo_gate_plaza',
  rabbit_deer_lane: 'inst_zoo_rabbit_deer_lane',
  whale_aquarium: 'inst_zoo_whale_aquarium',
  lion_statue_square: 'inst_zoo_lion_statue_square',
  staff_archive: 'inst_zoo_staff_archive',
};

export const ZOO_W = 640;
export const ZOO_H = 360;
export const ZOO_FLOOR_Y = 278;

/**
 * Pixel-verified ground floor baseline Y (logical 640×360) for each 1280×720 HD Zoo backdrop.
 * Shifts actors & player squarely onto the walkable stone plaza / wooden floor instead of fences, benches, or desks.
 */
const ZOO_HD_FLOOR_Y: Record<ZooZoneId, number> = {
  gate_plaza: 308,
  rabbit_deer_lane: 306,
  whale_aquarium: 312,
  lion_statue_square: 306,
  staff_archive: 316,
};

export function getZooFloorY(zoneId: ZooZoneId): number {
  return ZOO_HD_FLOOR_Y[zoneId] ?? ZOO_FLOOR_Y;
}

const HIRES_W = 1280;
const HIRES_H = 720;
const OUTLINE = '#120b1e';

export interface ZooRenderActor {
  id: string;
  name: string;
  title: string;
  species: ZooActorSpecies;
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

export interface ZooRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Exact 1:1 rendered logical (640×360) bounding boxes of every painted clue prop
 * and physical mechanism in `midnightZooRenderer.ts`.
 * Shared by both hint-bracket rendering AND 2D canvas click hit-testing.
 */
export const ZOO_PROP_RECTS: Record<string, ZooRect> = {
  hs_visitor_rules_board: { x: 234, y: 214, w: 54, h: 68 },
  hs_altered_zoo_map: { x: 170, y: 214, w: 60, h: 68 },
  hs_pinecone_badge: { x: 416, y: 232, w: 98, h: 48 },
  hs_aquarium_log: { x: 222, y: 234, w: 54, h: 66 },
  hs_lion_pedestal_note: { x: 198, y: 170, w: 58, h: 58 },
  hs_midnight_projector_reel: { x: 254, y: 228, w: 130, h: 64 },
};

export const ZOO_MECHANISM_RECTS = {
  sonar_breaker: { x: 420, y: 192, w: 34, h: 66 } as ZooRect,
  lion_paw_switch_closed: { x: 196, y: 228, w: 66, h: 48 } as ZooRect,
  lion_paw_switch_open: { x: 196, y: 228, w: 88, h: 48 } as ZooRect,
} as const;

/** Exact 1:1 logical (640×360) bounding boxes of the 2 playable 16+ Taboo Jumpscare Traps. */
export const ZOO_TABOO_TRAP_RECTS = {
  /** Whale Aquarium pulsing crimson emergency pressure valve on left tank pillar (center ~191, 215) */
  whale_pressure_valve: { x: 176, y: 194, w: 30, h: 42 } as ZooRect,
  /** Lion Statue Square chained dark-iron forbidden employee stone arch doorway */
  black_cloak_door: { x: 58, y: 148, w: 54, h: 126 } as ZooRect,
} as const;

export function getZooActorHitRect(actorX: number, actorY: number): ZooRect {
  return {
    x: Math.round(actorX - 24),
    y: Math.round(actorY - 76),
    w: 48,
    h: 76,
  };
}

export interface ZooRenderHotspot {
  id: string;
  kind: 'clue' | 'staff';
  x: number;
  y: number;
  w: number;
  h: number;
  emoji: string;
  label: string;
  completed: boolean;
}

export interface ZooGateIndicator {
  side: 'left' | 'right';
  label: string;
  highlight?: boolean;
  locked?: boolean;
}

export interface ZooRenderState {
  zoneId: ZooZoneId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  character: CharacterConfig;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  actors: ZooRenderActor[];
  /** Empty during cutscenes so floating speech bubbles stay 100% unobstructed */
  hotspots: ZooRenderHotspot[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  gates: ZooGateIndicator[];
  staffRoomUnlocked: boolean;
  projectorLit: boolean;
  stageCue: ZooStageCue;
  dawnProgress: number; // 0..1
  /** Optional cinematic close-up zoom, tremor shake & letterbox caption state */
  cinematicCam?: CinematicCameraState;
  /** 0..1 interactive Bronze Sonar Master Breaker lever & holographic star-whale curtains */
  sonarBreakerPulled?: number;
  /** 0..1 interactive White Lion Statue #2 Stone Paw Switch & sliding marble pedestal drawer */
  lionPedestalSlide?: number;
  /** 0..1 spiked wrought-iron 0404 archive portcullis gate lift (0..56 logical px) */
  archiveGateLift?: number;
  /** Whether whale sonar calibration minigame is already completed (neutralizes Taboo Trap ①) */
  whaleSonarSolved?: boolean;
  /** Toggleable hint brackets & floating clue/mechanism labels (default false for pure exploration) */
  showHints?: boolean;
  /** 0..1 progressive horror & blood/decay intensity (0 = clean normal zoo in Act 1, ramps up with clues & explodes to 1 in Otherworld!) */
  horrorIntensity?: number;
  /** Optional explicit flag for Otherworld / blood-abyss mode (also inferred automatically when horrorIntensity >= 0.62) */
  otherworldActive?: boolean;
}

const ZOO_SPECIES_TO_SPRITE: Record<ZooActorSpecies, MysteryCastSpriteId> = {
  sloth_clerk: 'sloth_clerk',
  sika_deer: 'sika_deer',
  dolphin_keeper: 'dolphin_keeper',
  white_lion: 'white_lion',
  owl_director: 'owl_director',
};

// Cached offscreen moonlight mask canvas (640x360, zero per-frame allocation)
let cachedZooMask: HTMLCanvasElement | null = null;
function getZooMaskCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedZooMask || cachedZooMask.width <= 0 || cachedZooMask.height <= 0) {
    cachedZooMask = document.createElement('canvas');
    cachedZooMask.width = ZOO_W;
    cachedZooMask.height = ZOO_H;
  }
  return cachedZooMask.width > 0 && cachedZooMask.height > 0 ? cachedZooMask : null;
}

/** Release cached offscreen moonlight mask canvas to reclaim VRAM on unmount. */
export function disposeMidnightZooRendererCaches(): void {
  if (cachedZooMask) {
    cachedZooMask.width = 0;
    cachedZooMask.height = 0;
    cachedZooMask = null;
  }
  disposeFoliageCache();
  disposeMysteryCastSpriteCache();
}

// ============================================================================
// 1. Native 1280×720 Koi-Density Pixel Primitives (Crisp Integer Pixel Art)
// ============================================================================

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function beginHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;
}

function endHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.restore();
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function rgbStr(c: readonly [number, number, number]): string {
  return `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
}

function lerpRgbTuple(
  c1: readonly [number, number, number],
  c2: readonly [number, number, number],
  t: number
): [number, number, number] {
  const k = clamp01(t);
  return [
    Math.round(lerpNum(c1[0], c2[0], k)),
    Math.round(lerpNum(c1[1], c2[1], k)),
    Math.round(lerpNum(c1[2], c2[2], k)),
  ];
}

function lerpRgb(
  c1: readonly [number, number, number],
  c2: readonly [number, number, number],
  t: number
): string {
  return rgbStr(lerpRgbTuple(c1, c2, t));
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
  outline = '#140e1c',
  border = 2
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const hi = shadeHex(base, 0.22);
  const sh = shadeHex(base, -0.24);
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

function drawPixelArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  a0: number,
  a1: number,
  color: string,
  thickness = 2,
  steps = 36
): void {
  const half = Math.floor(thickness / 2);
  ctx.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.sin(a) * ry);
    ctx.fillRect(x - half, y - half, thickness, thickness);
  }
}

function drawLayeredPixelGlow(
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
    const alpha = (maxAlpha / steps) * (1.25 - frac * 0.55);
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
    ctx.fillStyle = `rgba(${r},${g},${b},${l.alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(Math.round(topX - tw), Math.round(topY));
    ctx.lineTo(Math.round(topX + tw), Math.round(topY));
    ctx.lineTo(Math.round(topX + slantX + bw), Math.round(topY + height));
    ctx.lineTo(Math.round(topX + slantX - bw), Math.round(topY + height));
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

/**
 * Bayer 4×4 ordered-dithered vertical color gradient for crisp 1280×720 skies & water.
 */
function drawBayerGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  stops: readonly [number, number, number][],
  cell = 4
): void {
  const count = stops.length;
  if (count < 2) return;
  const bandH = h / (count - 1);

  for (let i = 0; i < count - 1; i++) {
    const y0 = Math.round(y + i * bandH);
    const y1 = Math.round(y + (i + 1) * bandH);
    const colA = rgbStr(stops[i]);
    const colB = rgbStr(stops[i + 1]);
    ctx.fillStyle = colA;
    ctx.fillRect(x, y0, w, Math.max(1, y1 - y0 + 1));

    // Ordered Bayer 4×4 transition strip across lower 48% of each band
    const ditherH = Math.max(cell * 4, Math.round((y1 - y0) * 0.48));
    const dStart = y1 - ditherH;
    ctx.fillStyle = colB;
    for (let py = dStart; py < y1; py += cell) {
      const frac = (py - dStart) / Math.max(1, ditherH);
      const threshold = Math.floor(frac * 16);
      const by = Math.floor((py - y) / cell) & 3;
      const row = BAYER4[by];
      for (let px0 = x; px0 < x + w; px0 += cell) {
        const bx = Math.floor((px0 - x) / cell) & 3;
        if (row[bx] < threshold) {
          ctx.fillRect(px0, py, Math.min(cell, x + w - px0), Math.min(cell, y1 - py));
        }
      }
    }
  }
}

function drawMoonlitSkyHiRes(
  ctx: CanvasRenderingContext2D,
  time: number,
  dawn: number,
  moonX: number,
  moonY: number,
  skyH = 420
): void {
  const nightStops: [number, number, number][] = [
    [6, 10, 28],
    [10, 17, 44],
    [15, 25, 62],
    [22, 36, 82],
    [32, 49, 98],
  ];
  const dawnStops: [number, number, number][] = [
    [64, 58, 126],
    [118, 86, 152],
    [186, 118, 154],
    [238, 162, 138],
    [255, 206, 148],
  ];
  const blended = nightStops.map((n, i) => lerpRgbTuple(n, dawnStops[i], dawn));
  drawBayerGradient(ctx, 0, 0, HIRES_W, skyH, blended, 4);

  // Twinkling cross & pinpoint pixel stars
  if (dawn < 0.86) {
    const fade = 1 - dawn * 0.92;
    for (let i = 0; i < 64; i++) {
      const sx = Math.floor(hash2d(i * 17, 11) * (HIRES_W - 24)) + 12;
      const sy = Math.floor(hash2d(i * 31, 47) * (skyH - 72)) + 12;
      const tw = 0.35 + 0.65 * Math.sin(time * (2.0 + (i % 5) * 0.55) + i * 2.1);
      const a = (tw * 0.9 * fade).toFixed(2);
      ctx.fillStyle = i % 7 === 0 ? `rgba(254,240,138,${a})` : `rgba(224,242,254,${a})`;
      if (i % 9 === 0 && tw > 0.65) {
        ctx.fillRect(sx - 2, sy, 5, 1);
        ctx.fillRect(sx, sy - 2, 1, 5);
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.fillRect(sx, sy, 1, 1);
      } else {
        const sz = i % 4 === 0 ? 2 : 1;
        ctx.fillRect(sx, sy, sz, sz);
      }
    }
  }

  // Drifting sculpted pixel night clouds
  const cloudMain = lerpRgb([24, 38, 72], [228, 164, 158], dawn);
  const cloudRim = lerpRgb([64, 96, 148], [254, 226, 184], dawn);
  const cloudShade = lerpRgb([14, 24, 48], [166, 108, 138], dawn);
  for (let c = 0; c < 5; c++) {
    const speed = 5 + (c % 3) * 3;
    const cx = ((c * 290 + time * speed) % (HIRES_W + 260)) - 130;
    const cy = 62 + (c % 3) * 58;
    const cw = 72 + (c % 2) * 32;
    fillPixelEllipse(ctx, cx, cy + 4, cw, 16, cloudShade);
    fillPixelEllipse(ctx, cx - cw * 0.38, cy, cw * 0.48, 15, cloudMain);
    fillPixelEllipse(ctx, cx + cw * 0.32, cy + 2, cw * 0.52, 14, cloudMain);
    fillPixelEllipse(ctx, cx, cy - 4, cw * 0.62, 18, cloudMain);
    // Moonlight silver top rim
    fillPixelEllipse(ctx, cx, cy - 11, cw * 0.44, 6, cloudRim);
    fillPixelEllipse(ctx, cx - cw * 0.34, cy - 7, cw * 0.28, 4, cloudRim);
  }

  // Sculpted Luminous Cratered Full Moon
  const moonPulse = 0.92 + 0.08 * Math.sin(time * 1.6);
  drawLayeredPixelGlow(
    ctx,
    moonX,
    moonY,
    Math.round(92 * moonPulse),
    Math.round(92 * moonPulse),
    186,
    230,
    253,
    0.26 * (1 - dawn * 0.45),
    5
  );
  fillPixelEllipse(ctx, moonX, moonY, 34, 34, dawn > 0.5 ? '#fde68a' : '#bae6fd');
  fillPixelEllipse(ctx, moonX - 2, moonY - 2, 31, 31, dawn > 0.5 ? '#fef9c3' : '#e0f2fe');
  fillPixelEllipse(ctx, moonX - 6, moonY - 6, 22, 22, '#ffffff');
  // Subtle pixel lunar maria craters
  const crater = dawn > 0.5 ? '#fcd34d' : '#93c5fd';
  fillPixelEllipse(ctx, moonX - 12, moonY - 8, 8, 6, crater);
  fillPixelEllipse(ctx, moonX + 10, moonY + 4, 10, 8, crater);
  fillPixelEllipse(ctx, moonX - 4, moonY + 14, 7, 5, crater);
  fillPixelEllipse(ctx, moonX + 6, moonY - 14, 5, 4, crater);
}

function drawWoodPlanksHiRes(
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
      rect(ctx, px0, ry + 2, 1, rh - 4, shadeHex(pCol, 0.14));
      if (pw > 3) rect(ctx, px0 + pw - 1, ry + 2, 1, rh - 4, seamCol);
      for (let g = 0; g < 3; g++) {
        const gy = ry + 6 + Math.floor(hash2d(idx * 7 + g, seed + 11) * Math.max(4, rh - 18));
        const gl = 8 + Math.floor(hash2d(idx * 3 + g, seed + 23) * 18);
        const gx = px0 + 2 + Math.floor(hash2d(idx + g, seed + 37) * Math.max(1, pw - 4));
        rect(ctx, gx, gy, 1, Math.min(gl, ry + rh - 4 - gy), grainCol);
      }
      px(ctx, px0 + Math.floor(pw / 2), ry + 6, seamCol);
      px(ctx, px0 + Math.floor(pw / 2), ry + rh - 7, seamCol);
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
      if (ph > 3) rect(ctx, rx + 2, py0 + ph - 2, rw - 4, 2, seamCol);
      for (let g = 0; g < 5; g++) {
        const gx = rx + 8 + Math.floor(hash2d(g * 13 + idx, seed + 17) * Math.max(6, rw - 32));
        const gl = 12 + Math.floor(hash2d(g * 5 + idx, seed + 41) * 26);
        const gy = py0 + 2 + Math.floor(hash2d(g + idx, seed + 53) * Math.max(1, ph - 4));
        rect(ctx, gx, gy, Math.min(gl, rx + rw - 4 - gx), 1, grainCol);
      }
    }
  }
}

function drawStoneMasonryHiRes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  bw = 32,
  bh = 16,
  seed = 7,
  mossy = false
): void {
  const mortar = shadeHex(base, -0.4);
  const hi = shadeHex(base, 0.16);
  const sh = shadeHex(base, -0.18);
  rect(ctx, x, y, w, h, mortar);
  let row = 0;
  for (let py = y; py < y + h; py += bh) {
    const offset = (row % 2) * Math.floor(bw / 2);
    for (let px0 = x - offset; px0 < x + w; px0 += bw) {
      const bx = Math.max(x, px0 + 2);
      const bxEnd = Math.min(x + w, px0 + bw - 1);
      const by = py + 2;
      const byEnd = Math.min(y + h, py + bh - 1);
      const rw = bxEnd - bx;
      const rh = byEnd - by;
      if (rw <= 2 || rh <= 2) continue;
      const v = hash2d(px0 + seed * 19, py * 3 + seed);
      const col = v > 0.68 ? hi : v < 0.26 ? sh : base;
      rect(ctx, bx, by, rw, rh, col);
      rect(ctx, bx, by, rw, 2, shadeHex(col, 0.16));
      rect(ctx, bx, by, 2, rh - 2, shadeHex(col, 0.08));
      rect(ctx, bx, by + rh - 2, rw, 2, shadeHex(col, -0.18));
      // Subtle weathered cracks & moss tufts
      if (mossy && v > 0.78 && rw > 12) {
        rect(ctx, bx + 2, by - 2, Math.min(10, rw - 4), 2, '#1f6e52');
        rect(ctx, bx + 4, by - 1, Math.min(6, rw - 8), 2, '#34d399');
      } else if (v < 0.14 && rw > 14) {
        rect(ctx, bx + 5, by + 4, 2, Math.min(6, rh - 5), mortar);
        rect(ctx, bx + 7, by + 7, 4, 2, mortar);
      }
    }
    row += 1;
  }
}

function drawTopiaryHedgeHiRes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  seed: number
): void {
  drawCachedBotanicalHedge(ctx, x, y, w, h, base, seed);
}

function drawSculptedTreeHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  trunkW: number,
  trunkH: number,
  canopyR: number,
  leafBase: string,
  barkBase: string,
  seed: number,
  time: number
): void {
  const barkDark = shadeHex(barkBase, -0.34);
  const barkHi = shadeHex(barkBase, 0.22);
  const tx = Math.round(cx - trunkW / 2);
  const topY = Math.round(baseY - trunkH);

  // Flared exposed tree roots
  fillPixelEllipse(ctx, cx, baseY - 2, trunkW * 0.95, 7, barkDark);
  // Textured bark trunk
  rect(ctx, tx - 2, topY, trunkW + 4, trunkH, '#120a08');
  rect(ctx, tx, topY, trunkW, trunkH, barkBase);
  rect(ctx, tx + 2, topY, Math.max(3, Math.floor(trunkW * 0.26)), trunkH, barkHi);
  rect(ctx, tx + trunkW - Math.max(4, Math.floor(trunkW * 0.28)), topY, Math.max(4, Math.floor(trunkW * 0.28)), trunkH, barkDark);
  for (let b = 0; b < 7; b++) {
    const by = topY + 14 + Math.floor(hash2d(b * 13, seed) * Math.max(10, trunkH - 28));
    const bx = tx + 4 + Math.floor(hash2d(b * 7, seed + 3) * Math.max(2, trunkW - 10));
    rect(ctx, bx, by, 2, 12, barkDark);
    rect(ctx, bx + 2, by + 2, 2, 8, barkHi);
  }
  // Forked gnarled upper limbs reaching into the scalloped moonlit foliage
  const bTh = Math.max(3, Math.round(trunkW * 0.32));
  drawGnarledBranch(ctx, cx - Math.round(trunkW * 0.18), topY + 10, cx - Math.round(canopyR * 0.62), topY - Math.round(canopyR * 0.14), bTh, 2, barkBase, '#120a08', seed + 11, -7);
  drawGnarledBranch(ctx, cx + Math.round(trunkW * 0.18), topY + 8, cx + Math.round(canopyR * 0.6), topY - Math.round(canopyR * 0.12), bTh, 2, barkBase, '#120a08', seed + 17, -6);

  // Unified cached offscreen multi-tier scalloped pixel-art botanical canopy (ZERO smooth ovals!)
  const sway = Math.round(Math.sin(time * 1.1 + seed) * 2);
  const cDeep = shadeHex(leafBase, -0.5);
  const cDark = shadeHex(leafBase, -0.26);
  const cMid = leafBase;
  const cHi = shadeHex(leafBase, 0.24);
  const cRim = shadeHex(leafBase, 0.44);
  const cy = topY + 6;
  const lobes = [
    { ox: Math.round(-canopyR * 0.62), oy: 12, rx: Math.round(canopyR * 0.6), ry: Math.round(canopyR * 0.48), seedOffset: 1 },
    { ox: Math.round(canopyR * 0.62), oy: 14, rx: Math.round(canopyR * 0.58), ry: Math.round(canopyR * 0.46), seedOffset: 2 },
    { ox: Math.round(-canopyR * 0.34), oy: Math.round(-canopyR * 0.24), rx: Math.round(canopyR * 0.62), ry: Math.round(canopyR * 0.52), seedOffset: 3 },
    { ox: Math.round(canopyR * 0.34), oy: Math.round(-canopyR * 0.2), rx: Math.round(canopyR * 0.6), ry: Math.round(canopyR * 0.5), seedOffset: 4 },
    { ox: 0, oy: Math.round(-canopyR * 0.42), rx: Math.round(canopyR * 0.66), ry: Math.round(canopyR * 0.54), seedOffset: 5 },
  ];

  drawCachedFoliageCanopy(ctx, {
    cx,
    cy,
    rx: Math.round(canopyR * 1.1),
    ry: Math.round(canopyR * 0.85),
    style: 'oak',
    palette: {
      deep: cDeep,
      shadow: cDark,
      mid: cMid,
      light: cHi,
      spec: cRim,
      outline: '#09141b',
    },
    seed,
    lobes,
    showBranches: true,
    branchOrigin: { ox: 0, oy: 18 },
    barkColor: barkBase,
    skyPeepholes: true,
    edgeLeaves: true,
    swayX: sway,
  });
}

function drawWroughtIronLampHiRes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  tint: 'warm' | 'cyan' = 'warm'
): void {
  // Fluted cast-iron base pedestal & pole
  drawBevelPanel(ctx, x - 12, y + 132, 24, 14, '#1e293b', '#090d16', 2);
  drawBevelPanel(ctx, x - 8, y + 116, 16, 18, '#293548', '#090d16', 2);
  rect(ctx, x - 5, y + 18, 10, 100, '#090d16');
  rect(ctx, x - 3, y + 18, 6, 100, '#334155');
  rect(ctx, x - 2, y + 18, 2, 100, '#64748b');

  // Curved iron scroll brackets beneath lantern
  drawPixelArc(ctx, x - 10, y + 36, 9, 9, -Math.PI * 0.5, Math.PI * 0.6, '#475569', 2, 16);
  drawPixelArc(ctx, x + 10, y + 36, 9, 9, Math.PI * 0.4, Math.PI * 1.5, '#475569', 2, 16);

  // Hexagonal lantern head with finial spire
  rect(ctx, x - 2, y - 10, 4, 10, '#64748b');
  drawBevelPanel(ctx, x - 16, y - 2, 32, 8, '#1e293b', '#090d16', 2);
  drawBevelPanel(ctx, x - 13, y + 4, 26, 22, '#0f172a', '#090d16', 2);
  drawBevelPanel(ctx, x - 11, y + 24, 22, 6, '#1e293b', '#090d16', 2);

  const fl = 0.88 + 0.12 * Math.sin(time * 6.2 + x * 0.05);
  const paneOuter = tint === 'cyan' ? '#38bdf8' : '#f59e0b';
  const paneMid = tint === 'cyan' ? '#bae6fd' : '#fef08a';
  rect(ctx, x - 9, y + 7, 18, 16, paneOuter);
  rect(ctx, x - 7, y + 9, 14, 12, paneMid);
  rect(ctx, x - 3, y + 11, 6, 8, '#ffffff');
  // Iron lantern mullions
  rect(ctx, x - 1, y + 6, 2, 18, '#1e293b');
  rect(ctx, x - 10, y + 14, 20, 2, '#1e293b');

  if (tint === 'cyan') {
    drawLayeredPixelGlow(ctx, x, y + 14, Math.round(74 * fl), Math.round(62 * fl), 56, 189, 248, 0.26 * fl, 4);
    drawLightCone(ctx, x, y + 28, 32, 168, 196, 125, 211, 252, 0.12 * fl);
  } else {
    drawLayeredPixelGlow(ctx, x, y + 14, Math.round(74 * fl), Math.round(62 * fl), 251, 191, 36, 0.28 * fl, 4);
    drawLightCone(ctx, x, y + 28, 32, 168, 196, 253, 224, 128, 0.13 * fl);
  }

  // Tiny animated fluttering lantern moths orbiting the warm glow
  for (let m = 0; m < 2; m++) {
    const ang = time * (2.6 + m * 1.1) + x * 0.03 + m * 3.1;
    const mx = Math.round(x + Math.cos(ang) * (20 + m * 10));
    const my = Math.round(y + 14 + Math.sin(ang * 1.4) * 12);
    const wing = Math.floor(time * 16 + m) % 2 === 0 ? 2 : 0;
    rect(ctx, mx - 2, my - wing, 2, 2, '#fef9c3');
    rect(ctx, mx + 1, my - wing, 2, 2, '#fef9c3');
  }
}

function drawFirefliesHiRes(
  ctx: CanvasRenderingContext2D,
  time: number,
  count: number,
  seed: number,
  yMin: number,
  yMax: number,
  palette: readonly string[]
): void {
  for (let f = 0; f < count; f++) {
    const fx =
      48 +
      (((f * 97 + seed * 31 + Math.sin(time * (0.7 + (f % 3) * 0.25) + f * 1.7) * 44) %
        (HIRES_W - 96)) +
        (HIRES_W - 96)) %
        (HIRES_W - 96);
    const fy =
      yMin +
      (((f * 53 + Math.cos(time * (0.95 + (f % 4) * 0.2) + f * 2.1) * 32) % (yMax - yMin)) +
        (yMax - yMin)) %
        (yMax - yMin);
    const pulse = 0.35 + 0.65 * Math.sin(time * 4.2 + f * 2.3);
    if (pulse < 0.25) continue;
    const col = palette[f % palette.length];
    ctx.save();
    try {
      ctx.globalAlpha = pulse * 0.36;
      fillPixelEllipse(ctx, fx, fy, 7, 7, col);
      ctx.globalAlpha = pulse * 0.95;
      rect(ctx, Math.round(fx) - 1, Math.round(fy) - 1, 3, 3, col);
      rect(ctx, Math.round(fx), Math.round(fy), 1, 1, '#ffffff');
    } finally {
      ctx.restore();
    }
  }
}

// ============================================================================
// 2. Room 1: gate_plaza (一区 · 午夜售票大门) — Native 1280×720
// ============================================================================

function drawGatePlazaZone(ctx: CanvasRenderingContext2D, state: ZooRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  beginHiRes(ctx);
  try {

    // 1. Moonlit Bayer 4×4 dithered sky + clouds + stars + moon
    drawMoonlitSkyHiRes(ctx, t, dawn, 236, 110, 420);

    // 2. Distant park woodland silhouettes & sculpted topiary hedges
    const hillBack = lerpRgb([12, 22, 44], [48, 56, 84], dawn);
    for (let hx = -20; hx < HIRES_W + 60; hx += 96) {
      const hr = 48 + Math.floor(hash2d(hx, 13) * 30);
      fillPixelEllipse(ctx, hx + 40, 396 - hr * 0.4, hr + 16, hr, hillBack);
    }
    drawTopiaryHedgeHiRes(ctx, 0, 368, 286, 148, lerpRgb([18, 48, 56], [42, 86, 72], dawn), 11);
    drawTopiaryHedgeHiRes(ctx, 760, 372, 160, 144, lerpRgb([18, 48, 56], [42, 86, 72], dawn), 23);
    drawTopiaryHedgeHiRes(ctx, 1110, 368, 170, 148, lerpRgb([18, 48, 56], [42, 86, 72], dawn), 37);

    // 3. Ornate Wrought-Iron Zoo Perimeter Fence & Low Stone Dwarf Wall
    drawStoneMasonryHiRes(ctx, 0, 444, HIRES_W, 72, '#2a3449', 36, 18, 3, true);
    drawBevelPanel(ctx, 0, 434, HIRES_W, 12, '#475569', '#0f172a', 2);
    for (let fx = 16; fx < HIRES_W; fx += 24) {
      // Skip archway opening & ticket booth front
      if (fx > 304 && fx < 732) continue;
      if (fx > 904 && fx < 1118) continue;
      rect(ctx, fx - 1, 294, 4, 142, '#090d16');
      rect(ctx, fx, 294, 2, 142, '#334155');
      // Spear finial tip
      rect(ctx, fx - 3, 286, 8, 6, '#475569');
      rect(ctx, fx - 1, 280, 4, 6, '#94a3b8');
      px(ctx, fx, 278, '#e2e8f0');
    }
    // Horizontal iron rails + decorative scroll rings
    rect(ctx, 0, 314, 304, 5, '#1e293b');
    rect(ctx, 0, 315, 304, 2, '#64748b');
    rect(ctx, 732, 314, 172, 5, '#1e293b');
    rect(ctx, 732, 315, 172, 2, '#64748b');
    rect(ctx, 1118, 314, 162, 5, '#1e293b');
    rect(ctx, 1118, 315, 162, 2, '#64748b');
    for (let sx = 28; sx < 292; sx += 48) {
      drawPixelArc(ctx, sx, 330, 8, 8, 0, Math.PI * 2, '#475569', 2, 20);
    }
    for (let sx = 756; sx < 892; sx += 48) {
      drawPixelArc(ctx, sx, 330, 8, 8, 0, Math.PI * 2, '#475569', 2, 20);
    }

    // 4. Grand Ornate Wrought-Iron Zoo Arch & Glowing Brass "404 午夜动物园" Marquee (x = 264..776)
    // Left & right beveled stone masonry pillars with lanterns
    drawStoneMasonryHiRes(ctx, 280, 188, 52, 328, '#384661', 26, 20, 14, true);
    drawBevelPanel(ctx, 272, 176, 68, 16, '#64748b', '#0f172a', 2);
    drawBevelPanel(ctx, 272, 488, 68, 28, '#475569', '#0f172a', 2);
    drawStoneMasonryHiRes(ctx, 704, 188, 52, 328, '#384661', 26, 20, 19, true);
    drawBevelPanel(ctx, 696, 176, 68, 16, '#64748b', '#0f172a', 2);
    drawBevelPanel(ctx, 696, 488, 68, 28, '#475569', '#0f172a', 2);

    // Curved wrought-iron arch filigree crest above marquee
    drawPixelArc(ctx, 518, 152, 214, 62, Math.PI, Math.PI * 2, '#0b1120', 8, 64);
    drawPixelArc(ctx, 518, 152, 214, 62, Math.PI, Math.PI * 2, '#475569', 4, 64);
    drawPixelArc(ctx, 518, 152, 194, 48, Math.PI, Math.PI * 2, '#b88d42', 2, 56);
    // Decorative pixel scroll filigree flourishes along arch spandrels
    for (let fi = -3; fi <= 3; fi++) {
      const fx = 518 + fi * 58;
      const fy = 110 + Math.abs(fi) * 9;
      drawPixelArc(ctx, fx, fy, 12, 12, 0, Math.PI * 2, '#64748b', 2, 20);
      drawPixelArc(ctx, fx, fy, 6, 6, 0, Math.PI * 1.5, '#d4a654', 2, 14);
    }
    // Crown finial atop arch
    rect(ctx, 514, 72, 8, 20, '#d4a654');
    fillPixelEllipse(ctx, 518, 70, 7, 7, '#fde047');

    // Brass-framed Marquee Signboard (x = 266..770, y = 122..196)
    drawBevelPanel(ctx, 266, 122, 504, 74, '#9a6e2c', '#120b05', 3);
    drawBevelPanel(ctx, 274, 130, 488, 58, '#0b1428', '#3d280c', 3);
    // Corner brass rivets
    for (const [rx, ry] of [
      [282, 138],
      [750, 138],
      [282, 176],
      [750, 176],
    ]) {
      rect(ctx, rx, ry, 5, 5, '#fbbf24');
      rect(ctx, rx + 1, ry + 1, 2, 2, '#fef9c3');
    }

    // Flickering Neon-Cyan & Glowing Brass "404 午夜动物园" Marquee Text
    const neonJitter = Math.sin(t * 23) * Math.sin(t * 7.3) > 0.78 ? 0.52 : 1.0;
    const cueBoost = state.stageCue === 'neon_flicker' ? 1.18 : 1.0;
    drawLayeredPixelGlow(ctx, 518, 159, 224, 48, 56, 189, 248, 0.26 * neonJitter * cueBoost, 4);
    drawLayeredPixelGlow(ctx, 518, 159, 148, 32, 251, 191, 36, 0.14 * neonJitter, 3);
    ctx.save();
    try {
      ctx.font = '900 28px "Microsoft YaHei", "PingFang SC", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#082f49';
      ctx.fillText('✦ 404 午夜动物园', 520, 162);
      ctx.fillStyle = neonJitter > 0.7 ? '#38bdf8' : '#0284c7';
      ctx.fillText('✦ 404 午夜动物园', 518, 160);
      ctx.fillStyle = neonJitter > 0.7 ? '#e0f2fe' : '#7dd3fc';
      ctx.fillText('✦ 404 午夜动物园', 518, 158);
    } finally {
      ctx.restore();
    }

    // Hanging Warm Festoon Bulbs draped under the arch
    drawPixelArc(ctx, 518, 190, 180, 26, 0.08, Math.PI - 0.08, '#1e293b', 2, 48);
    for (let i = 0; i < 9; i++) {
      const frac = i / 8;
      const bx = Math.round(344 + frac * 348);
      const by = Math.round(196 + Math.sin(frac * Math.PI) * 20);
      const glow = 0.78 + 0.22 * Math.sin(t * 4.2 + i * 0.9);
      rect(ctx, bx - 2, by, 4, 3, '#475569');
      rect(ctx, bx - 3, by + 3, 6, 7, '#f59e0b');
      rect(ctx, bx - 2, by + 4, 4, 5, '#fef08a');
      rect(ctx, bx - 1, by + 5, 2, 2, '#ffffff');
      drawLayeredPixelGlow(ctx, bx, by + 7, 20, 16, 251, 191, 36, 0.24 * glow, 3);
    }

    // 5. Wooden Noticeboard 《游客守则告示牌》 (Hotspot center: logical 276,196 -> HiRes 552,392)
    // Timber posts + shingled mini roof overhang
    drawWoodPlanksHiRes(ctx, 496, 412, 16, 104, '#5a3822', '#180c06', true, 6, 41);
    drawWoodPlanksHiRes(ctx, 592, 412, 16, 104, '#5a3822', '#180c06', true, 6, 43);
    // Shingled roof cap over noticeboard
    for (let r = 0; r < 4; r++) {
      const rw = 186 - r * 14;
      const rx = 552 - Math.floor(rw / 2);
      const ry = 286 - r * 5;
      drawBevelPanel(ctx, rx, ry, rw, 7, r % 2 === 0 ? '#31445c' : '#243449', '#0c121e', 2);
    }
    // Main cork & dark-oak noticeboard frame
    drawBevelPanel(ctx, 472, 294, 160, 134, '#6b4226', '#1a0e07', 4);
    rect(ctx, 482, 304, 140, 114, '#3d2415');
    // Subtle cork texture dots
    for (let cd = 0; cd < 24; cd++) {
      const dx = 486 + Math.floor(hash2d(cd * 11, 7) * 130);
      const dy = 308 + Math.floor(hash2d(cd * 23, 13) * 104);
      rect(ctx, dx, dy, 2, 2, '#52321e');
    }
    // Pinned Cream Parchment 《游客守则》 sheet with wax seal
    drawBevelPanel(ctx, 492, 314, 62, 82, '#fef3c7', '#78350f', 2);
    rect(ctx, 520, 316, 6, 6, '#dc2626'); // red pushpin
    rect(ctx, 500, 328, 44, 4, '#92400e');
    for (let ln = 0; ln < 6; ln++) {
      rect(ctx, 500, 338 + ln * 8, 30 + ((ln * 7) % 14), 2, '#78350f');
    }
    rect(ctx, 534, 380, 10, 10, '#dc2626'); // red wax seal
    rect(ctx, 536, 382, 6, 6, '#f87171');
    // Blue Pinecone Addendum Note
    drawBevelPanel(ctx, 560, 324, 52, 66, '#e0f2fe', '#0369a1', 2);
    rect(ctx, 583, 326, 6, 6, '#38bdf8');
    rect(ctx, 568, 338, 34, 4, '#0284c7');
    // Mini pixel pinecone emblem on the note
    fillPixelEllipse(ctx, 586, 362, 10, 13, '#0284c7');
    fillPixelEllipse(ctx, 586, 360, 7, 9, '#38bdf8');
    rect(ctx, 584, 355, 4, 4, '#e0f2fe');
    // Overhead warm brass board lantern
    drawBevelPanel(ctx, 536, 276, 32, 14, '#c89b4b', '#2e1d08', 2);
    rect(ctx, 542, 286, 20, 5, '#fef08a');
    drawLayeredPixelGlow(ctx, 552, 344, 86, 70, 254, 240, 138, 0.22, 4);

    // 6. Beveled Stone Masonry Ticket Booth with Pagoda Roof & Warm Glass Window (x = 910..1116)
    // Stone masonry base
    drawStoneMasonryHiRes(ctx, 916, 396, 190, 120, '#3b4a66', 32, 20, 52, true);
    drawBevelPanel(ctx, 910, 386, 202, 14, '#64748b', '#0f172a', 2);
    // Upper midnight-navy timber booth walls
    drawWoodPlanksHiRes(ctx, 918, 274, 186, 114, '#1e3a5f', '#0a1426', true, 14, 61);
    // Warm glowing multi-pane glass ticket window
    drawBevelPanel(ctx, 938, 294, 146, 90, '#b88d42', '#170f06', 3);
    rect(ctx, 944, 300, 134, 78, '#fde68a');
    rect(ctx, 944, 300, 134, 22, '#fef08a');
    // Ticket booth interior: warm wooden desk, ticket rolls, vintage brass speaker grille
    drawWoodPlanksHiRes(ctx, 944, 354, 134, 24, '#78350f', '#2e1405', false, 10, 67);
    drawBevelPanel(ctx, 956, 342, 24, 14, '#38bdf8', '#0c4a6e', 2); // blue ticket stack
    drawBevelPanel(ctx, 1042, 336, 24, 20, '#c89b4b', '#3d2508', 2); // vintage brass register
    fillPixelEllipse(ctx, 1011, 340, 12, 12, '#92400e');
    fillPixelEllipse(ctx, 1011, 340, 8, 8, '#fbbf24');
    // Window mullions & specular reflection
    rect(ctx, 984, 300, 3, 78, '#291c0d');
    rect(ctx, 1036, 300, 3, 78, '#291c0d');
    rect(ctx, 944, 322, 134, 3, '#291c0d');
    drawLayeredPixelGlow(ctx, 1011, 342, 114, 86, 251, 191, 36, 0.25, 4);

    // Tiered Tiled Pagoda Roof atop Ticket Booth
    for (let tier = 0; tier < 2; tier++) {
      const ty = 266 - tier * 30;
      const tw = 236 - tier * 58;
      const tx = 1011 - Math.floor(tw / 2);
      for (let row = 0; row < 5; row++) {
        const rw = tw - row * 12;
        const rx = 1011 - Math.floor(rw / 2);
        const ry = ty - row * 5;
        drawBevelPanel(ctx, rx, ry, rw, 7, row % 2 === 0 ? '#1b3b5c' : '#264f78', '#08111f', 2);
        // Individual scalloped shingle notches
        for (let sh = rx + 6; sh < rx + rw - 8; sh += 14) {
          rect(ctx, sh, ry + 5, 10, 2, '#38bdf8');
        }
      }
      // Upturned brass pagoda eaves
      rect(ctx, tx - 6, ty - 2, 10, 5, '#d4a654');
      rect(ctx, tx + tw - 4, ty - 2, 10, 5, '#d4a654');
    }
    // Pagoda crown finial
    rect(ctx, 1007, 196, 8, 22, '#c89b4b');
    fillPixelEllipse(ctx, 1011, 194, 7, 7, '#fde047');

    // Brass Turnstile beside ticket booth
    drawBevelPanel(ctx, 792, 428, 26, 88, '#475569', '#0f172a', 2);
    drawBevelPanel(ctx, 774, 446, 62, 8, '#eab308', '#422006', 2);
    rect(ctx, 800, 442, 10, 16, '#fbbf24');

    // 7. Ornate Wrought-Iron Park Lamps & Curbed Cobblestone Plaza
    drawWroughtIronLampHiRes(ctx, 184, 282, t, 'warm');
    drawWroughtIronLampHiRes(ctx, 1156, 282, t, 'cyan');

    // Stone plaza curb + textured cobblestone pavement with subtle moss cracks
    drawBevelPanel(ctx, 0, 512, HIRES_W, 12, '#4b5a75', '#0f172a', 2);
    drawStoneMasonryHiRes(ctx, 0, 524, HIRES_W, 112, '#273248', 52, 26, 71, true);

    // Subtle moonlight sheen on plaza
    drawLayeredPixelGlow(ctx, 518, 558, 240, 34, 125, 211, 252, 0.1, 3);

    // Animated fireflies
    drawFirefliesHiRes(ctx, t, 14, 13, 210, 490, ['#fef08a', '#7dd3fc', '#a7f3d0']);

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// 3. Room 2: rabbit_deer_lane (二区 · 绒兔梅花鹿草坪) — Native 1280×720
// ============================================================================

function drawRabbitDeerLaneZone(ctx: CanvasRenderingContext2D, state: ZooRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  beginHiRes(ctx);
  try {

    // 1. Bayer-dithered indigo night sky
    drawMoonlitSkyHiRes(ctx, t, dawn, 976, 104, 384);

    // 2. Organic Asymmetric Wooded Ridges & Silhouetted Pines in 2 Depth Planes
    const hillFar = lerpRgb([11, 28, 44], [38, 66, 74], dawn);
    const hillFarRim = lerpRgb([22, 50, 72], [58, 96, 98], dawn);
    const hillNear = lerpRgb([15, 42, 48], [46, 84, 68], dawn);
    const hillNearRim = lerpRgb([28, 68, 70], [68, 114, 90], dawn);
    const pineFar = lerpRgb([9, 23, 38], [30, 54, 62], dawn);
    const pineNear = lerpRgb([11, 33, 39], [36, 68, 56], dawn);

    // Far asymmetric ridge profile (stepped 4px integer pixel columns)
    for (let x = 0; x < HIRES_W; x += 4) {
      const ridgeY =
        344 -
        Math.round(
          Math.sin(x * 0.0044 + 0.4) * 38 +
            Math.sin(x * 0.0117 + 1.9) * 18 +
            Math.cos(x * 0.023 + 0.7) * 8
        );
      rect(ctx, x, ridgeY, 4, 430 - ridgeY, hillFar);
      rect(ctx, x, ridgeY, 4, 3, hillFarRim);
    }
    // Distant silhouetted pines along far wooded ridge
    const farPines: readonly [number, number][] = [
      [68, 34], [114, 42], [248, 38], [292, 30], [420, 44], [466, 34],
      [672, 40], [724, 48], [768, 32], [886, 42], [948, 36], [1168, 46], [1222, 34],
    ];
    for (const [px0, ph] of farPines) {
      const baseRidgeY =
        346 -
        Math.round(
          Math.sin(px0 * 0.0044 + 0.4) * 38 +
            Math.sin(px0 * 0.0117 + 1.9) * 18 +
            Math.cos(px0 * 0.023 + 0.7) * 8
        );
      const tiers = 4;
      for (let tier = 0; tier < tiers; tier++) {
        const ty = baseRidgeY - ph + Math.round((tier * ph) / tiers);
        const tw = 6 + tier * 6;
        const th = Math.round(ph / tiers) + 4;
        rect(ctx, px0 - Math.round(tw / 2), ty, tw, th, pineFar);
      }
      rect(ctx, px0 - 1, baseRidgeY - ph - 4, 2, 5, hillFarRim);
    }

    // Near asymmetric wooded ridge profile
    for (let x = 0; x < HIRES_W; x += 4) {
      const nearY =
        374 -
        Math.round(
          Math.sin(x * 0.0062 + 2.3) * 26 +
            Math.cos(x * 0.0155 + 0.5) * 14 +
            Math.sin(x * 0.031) * 5
        );
      rect(ctx, x, nearY, 4, 440 - nearY, hillNear);
      rect(ctx, x, nearY, 4, 2, hillNearRim);
    }
    // Closer silhouetted pines framing the meadow treeline
    const nearPines: readonly [number, number][] = [
      [42, 44], [218, 38], [358, 48], [402, 36], [492, 40],
      [642, 46], [824, 42], [912, 34], [992, 46], [1198, 40],
    ];
    for (const [px0, ph] of nearPines) {
      const baseNearY =
        376 -
        Math.round(
          Math.sin(px0 * 0.0062 + 2.3) * 26 +
            Math.cos(px0 * 0.0155 + 0.5) * 14 +
            Math.sin(px0 * 0.031) * 5
        );
      for (let tier = 0; tier < 5; tier++) {
        const ty = baseNearY - ph + Math.round((tier * ph) / 5);
        const tw = 6 + tier * 7;
        const th = Math.round(ph / 5) + 4;
        rect(ctx, px0 - Math.round(tw / 2), ty, tw, th, pineNear);
        rect(ctx, px0 - Math.round(tw / 2), ty, 2, 3, hillNearRim);
      }
      rect(ctx, px0 - 2, baseNearY - 2, 4, 12, '#0a1d24');
    }

    // 3. Sculpted Botanical Trees framing the lane
    drawSculptedTreeHiRes(
      ctx,
      148,
      402,
      36,
      248,
      102,
      lerpRgb([20, 66, 62], [44, 106, 76], dawn),
      '#4a2f22',
      17,
      t
    );
    drawSculptedTreeHiRes(
      ctx,
      576,
      396,
      40,
      264,
      114,
      lerpRgb([18, 60, 58], [40, 98, 72], dawn),
      '#42291e',
      29,
      t
    );
    drawSculptedTreeHiRes(
      ctx,
      1088,
      404,
      38,
      252,
      108,
      lerpRgb([22, 70, 64], [46, 112, 78], dawn),
      '#4a2f22',
      43,
      t
    );

    // 4. Beveled Wooden Park Fence + Warm Mushroom Lanterns along back meadow edge
    const fenceY = 374;
    drawWoodPlanksHiRes(ctx, 0, fenceY + 10, HIRES_W, 10, '#6b452a', '#1e1008', false, 10, 81);
    drawWoodPlanksHiRes(ctx, 0, fenceY + 34, HIRES_W, 10, '#5a3922', '#1e1008', false, 10, 83);
    for (let px0 = 24; px0 < HIRES_W; px0 += 64) {
      drawBevelPanel(ctx, px0, fenceY, 14, 58, '#784e30', '#1e1008', 2);
      drawBevelPanel(ctx, px0 - 2, fenceY - 4, 18, 6, '#92623f', '#1e1008', 2);
    }

    // 5. Rolling Dewy Clover Meadow (y = 398..516)
    drawBayerGradient(
      ctx,
      0,
      398,
      HIRES_W,
      118,
      [
        lerpRgbTuple([16, 54, 52], [42, 92, 68], dawn),
        lerpRgbTuple([20, 68, 60], [52, 112, 78], dawn),
        lerpRgbTuple([24, 82, 66], [62, 128, 84], dawn),
      ],
      4
    );

    // Warm Glowing Mushroom Lanterns tucked along the fence edge
    for (const mx of [296, 636, 982]) {
      const pulse = 0.84 + 0.16 * Math.sin(t * 3.4 + mx * 0.02);
      rect(ctx, mx - 5, 412, 10, 18, '#fef3c7');
      rect(ctx, mx - 3, 412, 4, 18, '#ffffff');
      fillPixelEllipse(ctx, mx, 410, 16, 10, '#b45309');
      fillPixelEllipse(ctx, mx, 408, 14, 8, '#f59e0b');
      fillPixelEllipse(ctx, mx - 3, 405, 6, 4, '#fef08a');
      rect(ctx, mx - 8, 406, 3, 3, '#fef9c3');
      rect(ctx, mx + 5, 408, 3, 3, '#fef9c3');
      drawLayeredPixelGlow(ctx, mx, 412, Math.round(38 * pulse), Math.round(28 * pulse), 251, 191, 36, 0.28 * pulse, 3);
    }

    // Cozy Timber Rabbit Hutch on Far Left (x = 34..186) & Glowing Clover Feed Stand on Far Right (x = 1084..1198)
    // Rabbit Hutch
    drawWoodPlanksHiRes(ctx, 48, 404, 122, 78, '#7c4d2c', '#1c0e06', false, 14, 91);
    // Hutch wire-mesh door & straw bed
    drawBevelPanel(ctx, 64, 420, 56, 48, '#2d1c10', '#120a05', 2);
    rect(ctx, 68, 456, 48, 10, '#eab308');
    rect(ctx, 72, 454, 38, 6, '#fde047');
    for (let gx = 74; gx < 118; gx += 10) rect(ctx, gx, 422, 2, 44, '#64748b');
    for (let gy = 432; gy < 464; gy += 10) rect(ctx, 66, gy, 52, 2, '#64748b');
    // Mini hutch warm lantern
    rect(ctx, 134, 426, 12, 14, '#fef08a');
    drawLayeredPixelGlow(ctx, 140, 434, 32, 26, 251, 191, 36, 0.26, 3);
    // Pitched shingled hutch roof
    for (let r = 0; r < 6; r++) {
      const rw = 152 - r * 14;
      const rx = 109 - Math.floor(rw / 2);
      drawBevelPanel(ctx, rx, 398 - r * 6, rw, 8, r % 2 === 0 ? '#5b3423' : '#73422c', '#180c06', 2);
    }

    // Glowing Clover Feed Stand on Far Right
    drawWoodPlanksHiRes(ctx, 1106, 422, 74, 58, '#6e4427', '#1a0e07', true, 12, 97);
    drawBevelPanel(ctx, 1098, 412, 90, 12, '#8b5732', '#1a0e07', 2);
    // Mound of luminous clover & fresh carrots in feed trough
    fillPixelEllipse(ctx, 1143, 408, 34, 12, '#10b981');
    fillPixelEllipse(ctx, 1143, 405, 26, 9, '#6ee7b7');
    rect(ctx, 1126, 402, 12, 5, '#f97316');
    rect(ctx, 1150, 404, 12, 5, '#fb923c');
    drawLayeredPixelGlow(ctx, 1143, 406, 44, 24, 52, 211, 153, 0.22, 3);

    // Dewy Grass Tufts & Glowing Moon-Clover Flowers across the lawn
    for (let i = 0; i < 64; i++) {
      const gx = 24 + ((i * 61) % (HIRES_W - 48));
      const gy = 412 + ((i * 29) % 92);
      const sway = Math.round(Math.sin(t * 2.4 + i * 0.8) * 2);
      rect(ctx, gx + sway, gy, 3, 7, '#10b981');
      rect(ctx, gx + 4 + sway, gy + 2, 3, 5, '#34d399');
      if (i % 2 === 0) {
        // 3-leaf moon-clover cluster
        rect(ctx, gx - 2 + sway, gy - 2, 4, 4, '#6ee7b7');
        rect(ctx, gx + 3 + sway, gy - 2, 4, 4, '#34d399');
        rect(ctx, gx + 1 + sway, gy - 5, 4, 4, '#a7f3d0');
      }
      if (i % 7 === 0) {
        // Tiny glowing moon-clover blossom
        rect(ctx, gx + 1 + sway, gy - 7, 4, 4, '#e0f2fe');
        px(ctx, gx + 2 + sway, gy - 6, '#ffffff');
      }
    }

    // Cute Animated Hopping Pixel Rabbits in the Meadow!
    const drawPixelRabbit = (rx: number, baseY: number, phase: number, fur: string, facingRight: boolean) => {
      const hopVal = Math.max(0, Math.sin(t * 3.1 + phase));
      const hop = Math.round(hopVal * 12);
      const by = baseY - hop;
      const dir = facingRight ? 1 : -1;
      // Contact shadow
      fillPixelEllipse(ctx, rx, baseY + 4, 12 - Math.round(hop * 0.25), 4, 'rgba(8,20,24,0.42)');
      // Cotton tail
      fillPixelEllipse(ctx, rx - dir * 11, by - 4, 4, 4, '#ffffff');
      // Plump rabbit body
      fillPixelEllipse(ctx, rx, by - 5, 11, 8, '#1e293b');
      fillPixelEllipse(ctx, rx, by - 5, 9, 6, fur);
      fillPixelEllipse(ctx, rx - dir * 2, by - 7, 5, 3, '#ffffff');
      // Sculpted head
      fillPixelEllipse(ctx, rx + dir * 8, by - 12, 7, 6, '#1e293b');
      fillPixelEllipse(ctx, rx + dir * 8, by - 12, 6, 5, fur);
      // Tall twitching rabbit ears
      const earTwitch = Math.sin(t * 6 + phase) > 0.7 ? 2 : 0;
      rect(ctx, rx + dir * 5 - 2, by - 27 + earTwitch, 4, 13, '#1e293b');
      rect(ctx, rx + dir * 5 - 1, by - 26 + earTwitch, 2, 11, fur);
      rect(ctx, rx + dir * 9 - 2, by - 25, 4, 12, '#1e293b');
      rect(ctx, rx + dir * 9 - 1, by - 24, 2, 10, '#fbcfe8');
      // Eye & pink nose
      rect(ctx, rx + dir * 11, by - 13, 2, 2, '#0f172a');
      px(ctx, rx + dir * 13, by - 11, '#f472b6');
    };
    drawPixelRabbit(248, 466, 0.4, '#f8fafc', true);
    drawPixelRabbit(812, 456, 2.2, '#fef3c7', false);
    drawPixelRabbit(1024, 470, 4.1, '#f1f5f9', false);

    // 6. Detailed Wooden Zoo Map Signpost (Hotspot hs_altered_zoo_map center: logical 204,196 -> HiRes 408,392)
    drawWoodPlanksHiRes(ctx, 400, 404, 16, 112, '#5a3822', '#180c06', true, 6, 101);
    // Shingled signpost roof cap
    for (let r = 0; r < 4; r++) {
      const rw = 148 - r * 14;
      drawBevelPanel(ctx, 408 - Math.floor(rw / 2), 298 - r * 5, rw, 7, '#3b2416', '#140b05', 2);
    }
    drawBevelPanel(ctx, 344, 304, 128, 108, '#6b4226', '#1a0e07', 4);
    drawBevelPanel(ctx, 354, 314, 108, 88, '#fef3c7', '#78350f', 2);
    // Illustrated parchment zoo map routes
    rect(ctx, 364, 336, 86, 4, '#94a3b8');
    rect(ctx, 396, 322, 4, 62, '#94a3b8');
    rect(ctx, 368, 324, 18, 10, '#34d399'); // rabbit zone
    rect(ctx, 368, 356, 20, 14, '#fbbf24'); // lion plaza
    // Tiny Blue Whale Aquarium icon crossed out with bold crimson ink X!
    fillPixelEllipse(ctx, 430, 358, 16, 9, '#38bdf8');
    rect(ctx, 444, 354, 6, 8, '#0284c7');
    drawPixelLine(ctx, 408, 342, 452, 374, '#dc2626', 4);
    drawPixelLine(ctx, 452, 342, 408, 374, '#dc2626', 4);
    // Taped parchment denial slip at bottom of map
    drawBevelPanel(ctx, 366, 376, 84, 18, '#fffbeb', '#b45309', 2);
    rect(ctx, 374, 383, 66, 3, '#991b1b');

    // 7. Sparkling Dropped Silver-Blue Pinecone Brooch (Hotspot hs_pinecone_badge center: logical 344,244 -> HiRes 688,488)
    const glint = 0.68 + 0.32 * Math.sin(t * 5.6);
    drawLayeredPixelGlow(ctx, 688, 492, Math.round(38 * glint), Math.round(24 * glint), 56, 189, 248, 0.4 * glint, 4);
    fillPixelEllipse(ctx, 688, 494, 14, 12, '#0c4a6e');
    fillPixelEllipse(ctx, 688, 493, 12, 10, '#cbd5e1');
    fillPixelEllipse(ctx, 688, 493, 8, 7, '#38bdf8');
    rect(ctx, 684, 489, 4, 4, '#ffffff');
    // Animated 4-point star sparkle
    if (glint > 0.78) {
      rect(ctx, 688 - 8, 484, 17, 2, '#e0f2fe');
      rect(ctx, 688, 484 - 8, 2, 17, '#e0f2fe');
    }

    // 8. Ornate Park Lamps & Textured Cobblestone Footpath
    drawWroughtIronLampHiRes(ctx, 240, 282, t, 'cyan');
    drawWroughtIronLampHiRes(ctx, 868, 282, t, 'warm');

    drawBevelPanel(ctx, 0, 512, HIRES_W, 12, '#475c6e', '#0f172a', 2);
    drawStoneMasonryHiRes(ctx, 0, 524, HIRES_W, 112, '#293746', 48, 26, 113, true);

    // Drifting emerald & aqua fireflies
    drawFirefliesHiRes(ctx, t, 22, 31, 216, 496, ['#a7f3d0', '#7dd3fc', '#fef08a']);

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// 4. Room 3: whale_aquarium (三区 · 蓝鲸深海玻璃馆 — FLAGSHIP SHOWPIECE!)
// ============================================================================

function drawSculptedBlueWhaleHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  time: number,
  cueGlow: number
): void {
  const tailBeat = Math.sin(time * 2.4) * 20;
  const finBeat = Math.sin(time * 2.4 - 0.85) * 6;
  const bodyLen = 330; // total horizontal span from fluke notch (-185) to rostrum tip (+145)

  // 1. Subtle Underwater Bioluminescent Backlight Halo
  drawLayeredPixelGlow(
    ctx,
    cx + 16,
    cy,
    Math.round(210 * Math.min(1.2, cueGlow)),
    Math.round(82 * Math.min(1.2, cueGlow)),
    56,
    189,
    248,
    0.22 * Math.min(1.3, cueGlow),
    4
  );

  // 2. Sculpted Sweeping Forked Crescent Fluke Tail (x = cx - 228 .. cx - 165)
  const peduncleEndX = cx - 178;
  const flukeY = cy + Math.round(tailBeat);
  const drawFlukeBlade = (sign: -1 | 1) => {
    for (let i = 0; i < 56; i += 2) {
      const f = i / 56;
      // Graceful S-curved swept-back cetacean fluke edge
      const sweepBack = i * 0.85 + Math.sin(f * Math.PI) * 18;
      const fx = Math.round(peduncleEndX + 12 - sweepBack);
      const fy = Math.round(flukeY + sign * i * 0.96);
      const chordW = Math.max(4, Math.round((1 - f * 0.78) * 30 * (0.75 + 0.25 * Math.sin(f * Math.PI))));
      rect(ctx, fx - chordW - 2, fy - 2, chordW + 6, 5, '#051933');
      rect(ctx, fx - chordW, fy - 1, chordW + 2, 3, sign < 0 ? '#1b64ab' : '#0f4782');
      if (f < 0.82) {
        rect(ctx, fx - chordW + 4, fy - 1, Math.max(2, Math.round(chordW * 0.42)), 2, '#60c5f8');
      }
      // White trailing scalloped edge barnacle highlights near fluke tip
      if (f > 0.65 && i % 6 === 0) {
        rect(ctx, fx - chordW, fy, 3, 2, '#e0f2fe');
      }
    }
  };
  drawFlukeBlade(-1);
  drawFlukeBlade(1);

  // 3. Far-Side Pectoral Fin (subtle dark silhouette behind belly)
  for (let i = 0; i < 28; i += 2) {
    const f = i / 28;
    const fx = Math.round(cx + 58 - i * 0.85);
    const fy = Math.round(cy + 26 + i * 0.72 - finBeat * 0.5 * f);
    const fw = Math.max(4, Math.round((1 - f * 0.6) * 20));
    rect(ctx, fx, fy, fw, 3, '#072245');
  }

  // 4. TRUE ANATOMICAL COLUMN-SCANLINE SCULPTED BLUE WHALE BODY (ZERO stacked ellipses!)
  //    Iterates 2px vertical anatomical slices from tail peduncle (u=0) to pointed rostrum snout (u=1)
  //    with real dorsal arch, blowhole ridge, curved jaw bulge, pleated baleen throat, mottled scars
  //    and 16-bit checkerboard dithering!
  const startX = cx - 180;
  for (let dx = 0; dx <= bodyLen; dx += 2) {
    const u = dx / bodyLen; // 0 = fluke base, 0.28 = dorsal fin, 0.72 = brow/eye, 1.0 = snout tip
    const sx = Math.round(startX + dx);

    // Organic undulation traveling down the rear half of the spine
    const wave = u < 0.55 ? Math.pow((0.55 - u) / 0.55, 1.8) * tailBeat : 0;

    // Anatomical dorsal profile (sleek slender peduncle -> arched muscular back -> flat sloped rostrum)
    let topH: number;
    if (u < 0.35) {
      topH = 6 + Math.pow(u / 0.35, 1.15) * 34;
    } else if (u < 0.76) {
      const mid = (u - 0.35) / 0.41;
      topH = 40 + Math.sin(mid * Math.PI * 0.85) * 10;
    } else {
      const nose = (u - 0.76) / 0.24;
      topH = Math.max(3, 45 * Math.pow(1 - nose, 0.78));
    }

    // Small falcate (hooked) dorsal fin rising cleanly around u = 0.25..0.33
    if (u >= 0.24 && u <= 0.33) {
      const df = (u - 0.24) / 0.09;
      const finRise = df < 0.65 ? (df / 0.65) * 18 : Math.max(0, (1 - (df - 0.65) / 0.35) * 18);
      topH += finRise;
    }

    // Anatomical ventral profile (narrow tail keel -> deep pleated blue-whale throat pouch -> curved lower jaw!)
    let botH: number;
    if (u < 0.38) {
      botH = 5 + Math.pow(u / 0.38, 1.3) * 24;
    } else if (u < 0.82) {
      const belly = (u - 0.38) / 0.44;
      botH = 29 + Math.sin(belly * Math.PI * 0.92) * 19;
    } else {
      const jaw = (u - 0.82) / 0.18;
      botH = Math.max(2, 34 * Math.pow(1 - jaw, 0.68));
    }

    const topY = Math.round(cy + wave - topH);
    const botY = Math.round(cy + wave + botH);
    const colH = Math.max(4, botY - topY);

    // Crisp dark ocean pixel outline (top & bottom 2px border)
    rect(ctx, sx, topY - 2, 2, colH + 4, '#051933');

    // Layered multi-tone sapphire skin with authentic 16-bit checkerboard dithering
    const dither = ((dx >> 1) & 1) === 1;
    const ridgeH = Math.max(3, Math.round(colH * 0.16));
    const upperH = Math.max(4, Math.round(colH * 0.36));
    const midH = Math.max(4, Math.round(colH * 0.26));

    // Top moonlight specular dorsal ridge
    rect(ctx, sx, topY, 2, ridgeH, dither ? '#7dd3fc' : '#38bdf8');
    // Mottled steel-cerulean upper flank (classic Balaenoptera musculus pale blotches!)
    rect(ctx, sx, topY + ridgeH, 2, upperH, '#1a5fa8');
    if (((dx * 7) % 29) < 8 && u > 0.18 && u < 0.84) {
      rect(ctx, sx, topY + ridgeH + ((dx * 3) % Math.max(4, upperH - 4)), 2, 4, '#4ea9e3');
    }
    // Deep ocean slate lower flank
    rect(ctx, sx, topY + ridgeH + upperH, 2, midH, dither ? '#10447d' : '#0c3766');

    // Ventral pleated throat pouch (pale ice-white/silver-blue on forward half u = 0.44..0.96!)
    const bellyTop = topY + ridgeH + upperH + midH;
    const bellyH = Math.max(2, botY - bellyTop);
    if (u > 0.44 && u < 0.97) {
      rect(ctx, sx, bellyTop, 2, bellyH, dither ? '#cbd5e1' : '#e0f2fe');
      // Crisp horizontal pleated baleen ventral grooves!
      for (let g = 2; g < bellyH - 2; g += 5) {
        rect(ctx, sx, bellyTop + g, 2, 1, '#3b82b6');
      }
    } else {
      rect(ctx, sx, bellyTop, 2, bellyH, '#08274d');
    }
  }

  // 5. Distinct Curved Whale Mouthline + Baleen Plates + Chin Barnacle Clusters!
  drawPixelLine(ctx, cx + 146, cy + 4, cx + 82, cy + 16, '#041429', 3);
  drawPixelLine(ctx, cx + 144, cy + 2, cx + 86, cy + 13, '#bae6fd', 1);
  // Subtle dark baleen comb ticks along upper lip
  for (let bx = cx + 92; bx < cx + 140; bx += 6) {
    rect(ctx, bx, cy + 6 + Math.round((cx + 140 - bx) * 0.16), 1, 4, '#0c2d54');
  }
  // White sea-barnacle clusters clinging to lower jaw & brow scars!
  for (const [bx, by] of [
    [cx + 128, cy + 14],
    [cx + 134, cy + 11],
    [cx + 116, cy + 22],
    [cx + 104, cy - 28],
    [cx + 42, cy - 26],
  ]) {
    rect(ctx, bx - 1, by - 1, 4, 3, '#94a3b8');
    rect(ctx, bx, by, 2, 2, '#f8fafc');
  }

  // 6. Long Graceful Scalloped Pectoral Flipper (with knuckle bumps & barnacles!)
  for (let i = 0; i < 58; i += 2) {
    const f = i / 58;
    const fx = Math.round(cx + 38 - i * 1.18);
    const fy = Math.round(cy + 16 + i * 0.92 + finBeat * f);
    const fw = Math.max(5, Math.round((1 - f * 0.68) * 34));
    const scallop = i % 10 === 0 ? 3 : 0;
    rect(ctx, fx - 2, fy - 1, fw + 4 + scallop, 4, '#051933');
    rect(ctx, fx, fy, fw + scallop, 3, '#175da6');
    rect(ctx, fx + 2, fy, Math.max(3, Math.round(fw * 0.48)), 2, '#7dd3fc');
    if (scallop > 0) {
      rect(ctx, fx + fw, fy, 3, 2, '#e0f2fe'); // white barnacle knuckle on leading edge!
    }
  }

  // 7. Expressive Soulful Lidded Whale Eye + Dark Cheek Crease
  const eyeX = Math.round(cx + 88);
  const eyeY = Math.round(cy + 2);
  rect(ctx, eyeX - 6, eyeY - 4, 12, 9, '#041429');
  rect(ctx, eyeX - 4, eyeY - 2, 8, 5, '#0f3666');
  rect(ctx, eyeX - 2, eyeY - 1, 5, 4, '#38bdf8');
  rect(ctx, eyeX - 1, eyeY - 1, 3, 3, '#020617');
  rect(ctx, eyeX, eyeY - 1, 2, 2, '#ffffff');
  // Subtle eyelid brow highlight
  rect(ctx, eyeX - 5, eyeY - 5, 10, 1, '#7dd3fc');

  // 8. Rising Blowhole Bubble Stream & Bioluminescent Starlight Constellation Motes!
  for (let b = 0; b < 8; b++) {
    const bt = (time * 0.7 + b * 0.14) % 1;
    const bx = Math.round(cx + 76 - bt * 48 + Math.sin(time * 3 + b) * 5);
    const by = Math.round(cy - 44 - bt * 58);
    const br = b % 3 === 0 ? 4 : 2;
    rect(ctx, bx, by, br, br, `rgba(224, 242, 254, ${((1 - bt) * 0.75).toFixed(2)})`);
  }
  const stars = [
    [-96, -12],
    [-64, -22],
    [-32, -14],
    [-2, -26],
    [28, -16],
    [56, -24],
    [82, -16],
    [108, -18],
  ];
  for (let i = 0; i < stars.length; i++) {
    const [dx, dy] = stars[i];
    const sx = Math.round(cx + dx);
    const sy = Math.round(cy + dy);
    const tw = 0.45 + 0.55 * Math.sin(time * 4.8 + i * 1.3);
    if (i > 0) {
      const [px0, py0] = stars[i - 1];
      ctx.save();
      try {
        ctx.globalAlpha = 0.22 * cueGlow;
        drawPixelLine(ctx, cx + px0, cy + py0, sx, sy, '#bae6fd', 1);
      } finally {
        ctx.restore();
      }
    }
    ctx.fillStyle = `rgba(255,255,255,${(tw * 0.92).toFixed(2)})`;
    if (i % 3 === 0) {
      ctx.fillRect(sx - 3, sy, 7, 1);
      ctx.fillRect(sx, sy - 3, 1, 7);
    } else {
      ctx.fillRect(sx - 1, sy - 1, 3, 3);
    }
  }
}

function drawWhaleAquariumZone(ctx: CanvasRenderingContext2D, state: ZooRenderState): void {
  const t = state.time;
  const breakerP = clamp01(state.sonarBreakerPulled ?? 0);

  beginHiRes(ctx);
  try {

    // 1. Museum-Grade Vaulted Deep-Sea Hall Ceiling & Ribbed Steel Beams (y = 0..76)
    rect(ctx, 0, 0, HIRES_W, 76, '#050c1b');
    rect(ctx, 0, 62, HIRES_W, 14, '#0c1c36');
    for (let bx = 0; bx < HIRES_W; bx += 160) {
      // Vaulted ribbed steel ceiling arch beam
      drawBevelPanel(ctx, bx + 20, 0, 26, 72, '#172d4f', '#040914', 2);
      // Steel truss rivets
      for (let ry = 10; ry < 60; ry += 14) {
        rect(ctx, bx + 26, ry, 3, 3, '#475569');
        rect(ctx, bx + 36, ry, 3, 3, '#475569');
      }
      // Recessed gallery ceiling spotlight
      drawBevelPanel(ctx, bx + 84, 8, 44, 12, '#0f2544', '#040914', 2);
      rect(ctx, bx + 92, 16, 28, 4, '#38bdf8');
      drawLayeredPixelGlow(ctx, bx + 106, 22, 46, 18, 56, 189, 248, 0.16, 3);
    }
    // Dark marine gallery side walls flanking the panoramic tank
    drawBevelPanel(ctx, 0, 70, 76, 392, '#0b182e', '#030812', 3);
    drawBevelPanel(ctx, HIRES_W - 76, 70, 76, 392, '#0b182e', '#030812', 3);

    // 2. MASSIVE Multi-Panel Panoramic Deep-Ocean Glass Tank (x = 76..1204, y = 66..458)
    drawBevelPanel(ctx, 72, 62, 1136, 400, '#1e3a5f', '#030814', 4);
    // Perimeter bolts along heavy dark-steel tank frame
    for (let rx = 86; rx < 1196; rx += 36) {
      rect(ctx, rx, 66, 4, 4, '#64748b');
      rect(ctx, rx, 454, 4, 4, '#64748b');
    }

    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(84, 74, 1112, 376);
      ctx.clip();

      // 2a. Bayer 4×4 Dithered Deep-Indigo-to-Abyssal-Teal Ocean Gradient
      drawBayerGradient(
        ctx,
        84,
        74,
        1112,
        376,
        [
          [14, 92, 152],
          [10, 68, 126],
          [8, 48, 98],
          [6, 34, 74],
          [5, 22, 52],
        ],
        4
      );

      // Shimmering animated water surface ripples along top of tank
      for (let wx = 84; wx < 1196; wx += 12) {
        const waveY = 78 + Math.round(Math.sin(t * 2.8 + wx * 0.03) * 3);
        rect(ctx, wx, waveY, 10, 3, 'rgba(186,230,253,0.42)');
        rect(ctx, wx + 2, waveY + 4, 6, 2, 'rgba(56,189,248,0.28)');
      }

      // 2b. Animated Volumetric Underwater Caustic Light Shafts
      for (let r = 0; r < 7; r++) {
        const sway = Math.sin(t * 1.05 + r * 1.35) * 34;
        const rx = 148 + r * 164 + sway;
        const alpha = 0.13 + 0.05 * Math.sin(t * 2.1 + r);
        drawLightCone(ctx, rx, 74, 48, 162, 376, 125, 211, 252, alpha, 32);
      }

      // 2c. Distant Background Fish School (behind the whale)
      for (let f = 0; f < 14; f++) {
        const fx = 1180 - ((t * (32 + (f % 4) * 10) + f * 84) % 1140);
        const fy = 114 + ((f * 27) % 210) + Math.sin(t * 2.6 + f) * 6;
        const rx = Math.round(fx);
        const ry = Math.round(fy);
        rect(ctx, rx, ry, 8, 3, 'rgba(125,211,252,0.48)');
        rect(ctx, rx + 8, ry - 1, 3, 5, 'rgba(125,211,252,0.48)');
      }

      // 2d. BREATHTAKING SCULPTED PIXEL BLUE WHALE (with holographic star-whale aura!)
      const whaleX = ((t * 42 + 480) % 1480) - 180 + 84;
      const whaleY = 232 + Math.sin(t * 1.25) * 20;
      const cueGlow = (state.stageCue === 'whale_pulse' ? 1.45 : 1.0) + breakerP * 0.55;
      drawSculptedBlueWhaleHiRes(ctx, whaleX, whaleY, t, cueGlow);

      // 2d-bis. Unfurling Cyan-Gold Holographic Star-Whale Data Curtains & Vertical Sonar Scan Beams!
      if (breakerP > 0.02) {
        const curtainH = Math.round(breakerP * 364);
        const panels: readonly [number, number][] = [
          [94, 348],
          [472, 344],
          [846, 340],
        ];
        for (let pi = 0; pi < panels.length; pi++) {
          const [px0, pw] = panels[pi];
          // Translucent cyan-gold holographic data curtain drape unfurling top-down
          ctx.fillStyle = `rgba(14, 116, 174, ${(0.18 * breakerP).toFixed(3)})`;
          ctx.fillRect(px0, 74, pw, curtainH);

          // Vertical holographic telemetry threads & shimmering gold-cyan data columns
          for (let gx = px0 + 12; gx < px0 + pw - 8; gx += 22) {
            const colPulse = 0.45 + 0.55 * Math.sin(t * 4.4 + gx * 0.04 + pi * 1.7);
            const colH = Math.max(12, Math.round(curtainH * (0.76 + 0.24 * Math.sin(gx * 0.13 + pi))));
            ctx.fillStyle =
              (gx / 22) % 3 === 0
                ? `rgba(253, 224, 71, ${(0.28 * breakerP * colPulse).toFixed(3)})`
                : `rgba(125, 211, 252, ${(0.34 * breakerP * colPulse).toFixed(3)})`;
            ctx.fillRect(gx, 74, 2, colH);
            // Falling holographic glyph packets along each vertical thread
            const pktY = 78 + Math.round(((t * (48 + (gx % 29)) + gx * 7) % Math.max(24, colH - 12)));
            if (pktY + 8 < 74 + curtainH) {
              ctx.fillStyle =
                (gx + pi) % 2 === 0
                  ? `rgba(254, 240, 138, ${(0.82 * breakerP).toFixed(2)})`
                  : `rgba(224, 242, 254, ${(0.82 * breakerP).toFixed(2)})`;
              ctx.fillRect(gx - 1, pktY, 4, 6);
            }
          }

          // Horizontal holographic sonar waveform ribbon across each glass panel
          const waveBaseY = 74 + Math.round(curtainH * 0.54);
          if (curtainH > 54) {
            for (let wx = px0 + 8; wx < px0 + pw - 8; wx += 6) {
              const amp = (10 + 14 * Math.sin(t * 2.6 + pi)) * breakerP;
              const wy = Math.round(waveBaseY + Math.sin(wx * 0.055 - t * 5.2 + pi) * amp);
              rect(ctx, wx, wy, 4, 2, '#fde047');
              rect(ctx, wx, wy + 4, 4, 2, 'rgba(56, 189, 248, 0.72)');
            }
          }

          // Crisp shimmering gold-cyan lower curtain hem bar as it unfurls
          const hemY = 74 + curtainH - 4;
          rect(ctx, px0, hemY, pw, 3, `rgba(125, 211, 252, ${(0.85 * breakerP).toFixed(2)})`);
          rect(ctx, px0 + 8, hemY + 3, pw - 16, 2, `rgba(253, 224, 71, ${(0.72 * breakerP).toFixed(2)})`);
        }

        // Sweeping Vertical Sonar Scan Beams traversing the 3-panel deep-ocean glass tank
        for (let sb = 0; sb < 2; sb++) {
          const sweepPos = ((t * (0.28 + sb * 0.09) + sb * 0.5) % 1) * 1080 + 96;
          const sx = Math.round(sweepPos);
          drawLightCone(ctx, sx, 74, 28, 86, curtainH, 56, 189, 248, 0.24 * breakerP, 0);
          rect(ctx, sx - 2, 74, 4, curtainH, `rgba(186, 230, 253, ${(0.72 * breakerP).toFixed(2)})`);
          rect(ctx, sx, 74, 2, curtainH, `rgba(254, 249, 195, ${(0.9 * breakerP).toFixed(2)})`);
        }

        // Holographic Star-Whale Black-Box Telemetry Rings radiating from the whale
        const pingPhase = (t * 0.9) % 1;
        const pingRx = Math.round(34 + pingPhase * 156);
        const pingRy = Math.round(16 + pingPhase * 74);
        const pingAlpha = (1 - pingPhase) * 0.75 * breakerP;
        if (pingAlpha > 0.04) {
          drawPixelArc(
            ctx,
            whaleX + 20,
            whaleY,
            pingRx,
            pingRy,
            0,
            Math.PI * 2,
            `rgba(253, 224, 71, ${pingAlpha.toFixed(2)})`,
            2,
            40
          );
          drawPixelArc(
            ctx,
            whaleX + 20,
            whaleY,
            Math.max(8, pingRx - 12),
            Math.max(6, pingRy - 6),
            0,
            Math.PI * 2,
            `rgba(125, 211, 252, ${(pingAlpha * 0.9).toFixed(2)})`,
            2,
            36
          );
        }
      }

      // 2e. Sculpted Pixel Coral Reef Ledges & Seafloor Silhouettes (y = 368..450)
      // Back reef ridge
      for (let rx = 84; rx < 1200; rx += 76) {
        const rh = 34 + Math.floor(hash2d(rx, 5) * 34);
        fillPixelEllipse(ctx, rx + 36, 448, 56, rh, '#072442');
        fillPixelEllipse(ctx, rx + 30, 444 - rh * 0.25, 38, rh * 0.65, '#0c365c');
      }
      // Swaying Pixel Kelp Fronds rooted in the coral ledges
      const kelpX = [122, 148, 294, 316, 488, 764, 948, 976, 1118, 1146];
      for (let k = 0; k < kelpX.length; k++) {
        const baseX = kelpX[k];
        const segs = 12 + (k % 5) * 3;
        for (let s = 0; s < segs; s++) {
          const sway = Math.round(Math.sin(t * 2.1 + k * 1.3 + s * 0.42) * (s * 0.9));
          const kx = baseX + sway;
          const ky = 446 - s * 10;
          rect(ctx, kx, ky, 4, 10, '#0f766e');
          rect(ctx, kx + 1, ky, 2, 10, '#2dd4bf');
          if (s % 2 === 0 && s > 1) {
            const dir = s % 4 === 0 ? 1 : -1;
            rect(ctx, kx + dir * 4, ky + 2, 8, 4, '#14b8a6');
            rect(ctx, kx + dir * 6, ky + 1, 5, 2, '#5eead4');
          }
        }
      }
      // Foreground sculpted rocky reef ledges + colorful pixel corals
      for (let rx = 96; rx < 1180; rx += 136) {
        const h = 24 + Math.floor(hash2d(rx, 29) * 24);
        fillPixelEllipse(ctx, rx + 42, 452, 68, h, '#0b2d4a');
        fillPixelEllipse(ctx, rx + 38, 448 - h * 0.35, 52, Math.max(8, h * 0.45), '#164e63');
        // Sculpted pixel coral clusters (brain corals, staghorn branches, glowing anemones)
        const kind = Math.floor(hash2d(rx, 41) * 3);
        if (kind === 0) {
          // Staghorn coral
          const cx = rx + 26;
          const cy = 446 - h;
          drawPixelLine(ctx, cx, cy + 16, cx - 12, cy - 10, '#fb7185', 4);
          drawPixelLine(ctx, cx, cy + 16, cx + 10, cy - 14, '#f43f5e', 4);
          drawPixelLine(ctx, cx + 4, cy + 4, cx + 20, cy - 6, '#fda4af', 3);
          rect(ctx, cx - 14, cy - 12, 4, 4, '#ffe4e6');
          rect(ctx, cx + 9, cy - 16, 4, 4, '#ffe4e6');
        } else if (kind === 1) {
          // Brain coral dome + bioluminescent dots
          const cx = rx + 48;
          const cy = 444 - h * 0.7;
          fillPixelEllipse(ctx, cx, cy, 18, 12, '#7c3aed');
          fillPixelEllipse(ctx, cx - 2, cy - 3, 14, 8, '#a78bfa');
          rect(ctx, cx - 8, cy - 4, 6, 2, '#ede9fe');
          rect(ctx, cx + 2, cy - 1, 6, 2, '#ede9fe');
        } else {
          // Glowing turquoise & amber sea anemone
          const cx = rx + 34;
          const cy = 444 - h * 0.8;
          for (let a = -3; a <= 3; a++) {
            const sw = Math.round(Math.sin(t * 3.2 + a + rx) * 2);
            drawPixelLine(ctx, cx + a * 3, cy + 8, cx + a * 5 + sw, cy - 10, '#2dd4bf', 2);
            rect(ctx, cx + a * 5 + sw - 1, cy - 12, 4, 4, '#fef08a');
          }
        }
      }

      // 2f. Foreground Shimmering Silver Pixel Fish School
      for (let f = 0; f < 16; f++) {
        const fx = 1190 - ((t * (54 + (f % 3) * 18) + f * 78) % 1160);
        const fy = 148 + ((f * 31) % 214) + Math.sin(t * 3.4 + f) * 7;
        const rx = Math.round(fx);
        const ry = Math.round(fy);
        rect(ctx, rx, ry, 12, 5, '#7dd3fc');
        rect(ctx, rx + 2, ry + 1, 8, 2, '#f0f9ff');
        rect(ctx, rx + 12, ry - 2, 4, 9, '#38bdf8');
        px(ctx, rx + 2, ry + 2, '#082f49');
      }

      // 2g. Rising Luminous Pixel Bubble Streams
      for (let b = 0; b < 36; b++) {
        const bx = 114 + ((b * 69) % 1052) + Math.sin(t * 2.2 + b) * 7;
        const by = 448 - ((t * (38 + (b % 5) * 12) + b * 41) % 372);
        const r = b % 5 === 0 ? 5 : b % 2 === 0 ? 3 : 2;
        const ibx = Math.round(bx);
        const iby = Math.round(by);
        fillPixelEllipse(ctx, ibx, iby, r, r, 'rgba(186,230,253,0.42)');
        if (r >= 3) {
          fillPixelEllipse(ctx, ibx, iby, r - 1, r - 1, 'rgba(14,72,130,0.45)');
          rect(ctx, ibx - Math.floor(r / 2), iby - Math.floor(r / 2), 2, 2, '#ffffff');
        } else {
          rect(ctx, ibx, iby, 2, 2, '#e0f2fe');
        }
      }

      // 2h. Specular Glass Sheen Streaks, Cracked Glass Fissures & Riveted Dark-Steel Mullions
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(268, 74, 18, 376);
      ctx.fillRect(294, 74, 6, 376);
      ctx.fillRect(646, 74, 16, 376);
      ctx.fillRect(988, 74, 22, 376);
      for (const mx of [345, 450, 824]) {
        drawBevelPanel(ctx, mx, 74, 14, 376, '#142947', '#040a16', 2);
        for (let ry = 92; ry < 440; ry += 32) {
          rect(ctx, mx + 5, ry, 4, 4, '#475569');
          px(ctx, mx + 5, ry, '#94a3b8');
        }
      }

      // Spiderweb glass pressure cracks radiating from the left tank mullion around the emergency valve (HiRes 352, 412)
      const crackAlpha = state.whaleSonarSolved ? 0.42 : 0.85;
      ctx.save();
      try {
        ctx.globalAlpha = crackAlpha;
        drawPixelLine(ctx, 352, 414, 308, 366, '#e0f2fe', 2);
        drawPixelLine(ctx, 308, 366, 276, 344, '#7dd3fc', 2);
        drawPixelLine(ctx, 352, 414, 398, 372, '#e0f2fe', 2);
        drawPixelLine(ctx, 398, 372, 434, 352, '#7dd3fc', 1);
        drawPixelLine(ctx, 352, 414, 326, 444, '#bae6fd', 2);
        drawPixelLine(ctx, 352, 414, 386, 438, '#bae6fd', 2);
        drawPixelLine(ctx, 326, 386, 304, 408, '#93c5fd', 1);
        drawPixelLine(ctx, 378, 388, 410, 402, '#93c5fd', 1);
        // Subtle crimson-rust pressure seepage trickling inside the cracked seal (only after horror ramps up!)
        if (!state.whaleSonarSolved && (state.horrorIntensity ?? 0) > 0.25) {
          rect(ctx, 349, 418, 3, 28, '#7f1d1d');
          rect(ctx, 353, 424, 2, 22, '#991b1b');
        }
      } finally {
        ctx.restore();
      }

    } finally {
      ctx.restore();
    }

    // 2i. TABOO TRAP ①: Pulsing Crimson Emergency Pressure Valve on Left Tank Mullion (Logical x≈176, y≈212 -> HiRes 352, 424)
    {
      const vx = 352;
      const vy = 424;
      const trapArmed = !state.whaleSonarSolved;
      const vHover = state.hoveredHotspotId === 'taboo_whale_valve';
      const alarmPulse = 0.55 + 0.45 * Math.sin(t * 7.2);

      // Armored steel valve pipe housing & yellow-black caution mount plate
      drawBevelPanel(ctx, vx - 20, vy - 26, 40, 56, '#1e293b', '#050914', 2);
      for (let st = 0; st < 5; st++) {
        rect(ctx, vx - 16 + st * 7, vy - 22, 4, 5, st % 2 === 0 ? '#eab308' : '#111827');
        rect(ctx, vx - 16 + st * 7, vy + 21, 4, 5, st % 2 === 0 ? '#eab308' : '#111827');
      }
      // Pulsing crimson dread glow halo when armed
      if (trapArmed) {
        drawLayeredPixelGlow(
          ctx,
          vx,
          vy,
          Math.round((vHover ? 44 : 34) * (0.88 + 0.14 * alarmPulse)),
          Math.round((vHover ? 44 : 34) * (0.88 + 0.14 * alarmPulse)),
          239,
          68,
          68,
          (vHover ? 0.46 : 0.3) * alarmPulse,
          4
        );
      }
      // Heavy crimson iron valve wheel (outer ring + 4 spokes + center hex nut)
      const rimCol = trapArmed ? (vHover ? '#f87171' : '#dc2626') : '#475569';
      const innerCol = trapArmed ? '#991b1b' : '#334155';
      const hiCol = trapArmed ? '#fecaca' : '#94a3b8';
      drawPixelArc(ctx, vx, vy, 16, 16, 0, Math.PI * 2, '#1f0507', 6, 28);
      drawPixelArc(ctx, vx, vy, 15, 15, 0, Math.PI * 2, rimCol, 4, 28);
      drawPixelArc(ctx, vx, vy - 1, 14, 14, Math.PI * 1.1, Math.PI * 1.9, hiCol, 2, 16);
      drawPixelLine(ctx, vx - 13, vy, vx + 13, vy, innerCol, 4);
      drawPixelLine(ctx, vx, vy - 13, vx, vy + 13, innerCol, 4);
      drawPixelLine(ctx, vx - 10, vy - 10, vx + 10, vy + 10, rimCol, 2);
      drawPixelLine(ctx, vx + 10, vy - 10, vx - 10, vy + 10, rimCol, 2);
      fillPixelEllipse(ctx, vx, vy, 6, 6, '#1f0507');
      fillPixelEllipse(ctx, vx, vy, 4, 4, trapArmed ? '#ef4444' : '#64748b');
      rect(ctx, vx - 1, vy - 1, 2, 2, hiCol);
      // Tiny blinking red warning LED on top of valve box
      const ledOn = trapArmed && alarmPulse > 0.52;
      rect(ctx, vx - 4, vy - 32, 8, 6, '#090d16');
      rect(ctx, vx - 3, vy - 31, 6, 4, trapArmed ? (ledOn ? '#ef4444' : '#7f1d1d') : '#10b981');
      if (ledOn) rect(ctx, vx - 1, vy - 30, 2, 2, '#fef2f2');
    }

    // 3. Viewing Hall Foreground: Railing, Brass Plaques, Viewing Bench & Maintenance Console
    rect(ctx, 0, 462, HIRES_W, 54, '#091529');
    // Observation steel railing with gleaming brass handrail
    for (let rx = 56; rx < HIRES_W - 40; rx += 92) {
      drawBevelPanel(ctx, rx, 444, 8, 72, '#334155', '#060c18', 2);
    }
    drawBevelPanel(ctx, 42, 442, HIRES_W - 84, 8, '#c89b4b', '#2b1b06', 2);
    rect(ctx, 46, 444, HIRES_W - 92, 2, '#fde047');

    // Museum Brass Plaque Stands (left & right)
    for (const px0 of [162, 1054]) {
      rect(ctx, px0 + 18, 456, 8, 60, '#475569');
      drawBevelPanel(ctx, px0, 428, 44, 30, '#b88d42', '#261705', 2);
      rect(ctx, px0 + 6, 434, 32, 18, '#0c2340');
      rect(ctx, px0 + 10, 438, 24, 3, '#7dd3fc');
      rect(ctx, px0 + 10, 444, 18, 2, '#bae6fd');
      rect(ctx, px0 + 10, 448, 22, 2, '#38bdf8');
    }

    // Sleek Teak-and-Brass Aquarium Viewing Bench on Left (x = 248..412)
    drawBevelPanel(ctx, 260, 488, 12, 28, '#475569', '#090d16', 2);
    drawBevelPanel(ctx, 386, 488, 12, 28, '#475569', '#090d16', 2);
    drawWoodPlanksHiRes(ctx, 248, 474, 162, 18, '#6e4226', '#180c06', false, 8, 131);
    rect(ctx, 252, 476, 154, 2, '#b88d42');

    // Illuminated 《水族馆检修日志》 Console (Hotspot hs_aquarium_log center: logical 288,212 -> HiRes 576,424)
    drawBevelPanel(ctx, 506, 408, 140, 108, '#1e2c44', '#060c18', 3);
    drawBevelPanel(ctx, 514, 416, 124, 90, '#132035', '#060c18', 2);
    // Slanted brass-trimmed top deck
    drawBevelPanel(ctx, 498, 392, 156, 26, '#0c4a6e', '#041928', 3);
    drawBevelPanel(ctx, 504, 396, 144, 18, '#0284c7', '#082f49', 2);
    // Open waterproof logbook pages + glowing cyan sonar waveform screen
    drawBevelPanel(ctx, 514, 398, 58, 14, '#f0f9ff', '#0369a1', 2);
    rect(ctx, 542, 400, 2, 10, '#64748b');
    rect(ctx, 520, 403, 18, 2, '#0284c7');
    rect(ctx, 548, 403, 18, 2, '#0284c7');
    rect(ctx, 582, 399, 54, 12, '#082f49');
    for (let bar = 0; bar < 8; bar++) {
      const bh = 3 + Math.round((0.5 + 0.5 * Math.sin(t * 5 + bar * 0.9)) * 7);
      rect(ctx, 586 + bar * 6, 410 - bh, 4, bh, '#38bdf8');
    }
    drawLayeredPixelGlow(ctx, 576, 406, 86, 52, 56, 189, 248, 0.3 + breakerP * 0.16, 4);

    // Armored copper-bronze power conduit linking Console -> Bronze Sonar Master Breaker Lever
    drawBevelPanel(ctx, 646, 480, 86, 12, '#8c6223', '#1c1104', 2);
    rect(ctx, 650, 484, 78, 3, breakerP > 0.5 ? '#38bdf8' : '#d4a654');
    for (let cx = 664; cx <= 716; cx += 24) {
      drawBevelPanel(ctx, cx, 476, 10, 20, '#b88d42', '#261705', 2);
    }
    // Buzzing electric conduit arcs crackling along the armored cable once pulled DOWN!
    if (breakerP > 0.35) {
      const arcAlpha = Math.min(1, (breakerP - 0.35) / 0.65);
      const arcTick = Math.floor(t * 24);
      for (let seg = 0; seg < 4; seg++) {
        const ax0 = 652 + seg * 18;
        const ax1 = ax0 + 18;
        const j0 = ((arcTick * 7 + seg * 13) % 9) - 4;
        const j1 = ((arcTick * 11 + (seg + 1) * 17) % 9) - 4;
        drawPixelLine(
          ctx,
          ax0,
          485 + j0,
          ax1,
          485 + j1,
          seg % 2 === 0 ? `rgba(56, 189, 248, ${(0.9 * arcAlpha).toFixed(2)})` : `rgba(110, 231, 183, ${(0.88 * arcAlpha).toFixed(2)})`,
          2
        );
        if ((arcTick + seg) % 3 === 0) {
          rect(ctx, ax0 + 8, 481 + j0, 3, 3, '#f0f9ff');
        }
      }
      drawLayeredPixelGlow(ctx, 688, 485, 42, 14, 56, 189, 248, 0.28 * arcAlpha, 3);
    }

    // Interactive 青铜声呐总闸拉杆 (Bronze Sonar Master Breaker Lever — HiRes center 760, 456 / Logical 380, 228)
    const bx = 728;
    const by = 400;
    // Heavy riveted bronze-and-steel switchboard housing
    drawBevelPanel(ctx, bx, by, 64, 114, '#5a3d1e', '#140c04', 3);
    drawBevelPanel(ctx, bx + 6, by + 8, 52, 98, '#293548', '#090d16', 2);
    // Corner brass bolts
    for (const [rx, ry] of [
      [bx + 8, by + 10],
      [bx + 52, by + 10],
      [bx + 8, by + 100],
      [bx + 52, by + 100],
    ]) {
      rect(ctx, rx, ry, 4, 4, '#d4a654');
    }
    // Top Indicator Lamps: Pulsing RED fault lamp when UP (0) -> Glowing CYAN/GREEN live lamp when locked DOWN (1)!
    const faultPulse = 0.55 + 0.45 * Math.sin(t * 8.0);
    const isLive = breakerP >= 0.5;
    drawBevelPanel(ctx, bx + 12, by + 11, 40, 12, '#0f172a', '#060a12', 2);
    // Left lamp = Red Fault Lamp (pulsing bright red when UP, dark when DOWN)
    rect(ctx, bx + 16, by + 14, 13, 6, isLive ? '#3f1014' : faultPulse > 0.55 ? '#ef4444' : '#991b1b');
    if (!isLive) {
      if (faultPulse > 0.55) {
        rect(ctx, bx + 18, by + 15, 9, 4, '#fecaca');
      }
      drawLayeredPixelGlow(ctx, bx + 22, by + 17, 26, 16, 239, 68, 68, 0.42 * faultPulse, 3);
    }
    // Right lamp = Cyan/Emerald Live Lamp (dark when UP, glowing bright cyan/green when locked DOWN)
    rect(ctx, bx + 35, by + 14, 13, 6, isLive ? '#10b981' : '#132329');
    if (isLive) {
      rect(ctx, bx + 37, by + 15, 9, 4, '#a7f3d0');
      rect(ctx, bx + 39, by + 15, 5, 2, '#ecfeff');
      drawLayeredPixelGlow(ctx, bx + 41, by + 17, 30, 18, 52, 211, 153, 0.42 * breakerP, 3);
      drawLayeredPixelGlow(ctx, bx + 41, by + 17, 20, 12, 56, 189, 248, 0.34 * breakerP, 2);
    }

    // Recessed vertical mechanical guide channel with glowing engaged rails
    drawBevelPanel(ctx, bx + 24, by + 26, 16, 74, '#0b1220', '#03060c', 2);
    rect(ctx, bx + 29, by + 30, 6, 66, '#040812');
    if (breakerP > 0.08) {
      const trailH = Math.round(breakerP * 58);
      rect(ctx, bx + 30, by + 32, 4, trailH, 'rgba(56, 189, 248, 0.42)');
    }

    // Physically pivoting bronze lever arm swinging dramatically from UP (-52°) to locked DOWN (+52°)!
    const pivotX = bx + 32;
    const pivotY = by + 63;
    const swingRad = (-0.5 + breakerP) * (Math.PI * 0.62); // sweeps from top UP down to locked DOWN
    const armLen = 30;
    const handleX = Math.round(pivotX + Math.cos(swingRad) * 8);
    const handleY = Math.round(pivotY + Math.sin(swingRad) * armLen);
    drawPixelLine(ctx, pivotX, pivotY, handleX, handleY, '#1c1104', 10);
    drawPixelLine(ctx, pivotX, pivotY, handleX, handleY, '#b88d42', 6);
    drawPixelLine(ctx, pivotX - 1, pivotY, handleX - 1, handleY, '#fde047', 2);
    // Central brass fulcrum collar
    fillPixelEllipse(ctx, pivotX, pivotY, 9, 9, '#1c1104');
    fillPixelEllipse(ctx, pivotX, pivotY, 7, 7, '#c89b4b');
    rect(ctx, pivotX - 2, pivotY - 2, 4, 4, '#fef08a');
    // Chunky insulated T-bar handle (crimson fault grip UP -> glowing cyan/emerald locked grip DOWN!)
    drawBevelPanel(
      ctx,
      handleX - 21,
      handleY - 6,
      42,
      13,
      isLive ? '#0284c7' : '#b91c1c',
      '#090d16',
      2
    );
    rect(ctx, handleX - 17, handleY - 3, 34, 3, isLive ? '#a7f3d0' : '#fca5a5');
    rect(ctx, handleX - 6, handleY - 5, 12, 11, '#c89b4b');
    rect(ctx, handleX - 4, handleY - 3, 8, 7, '#fde047');

    // Electric cyan-emerald crackle sparks & buzzing arcs around energized breaker terminals
    if (breakerP > 0.08) {
      const glowR = breakerP > 0.85 ? 48 : 60;
      drawLayeredPixelGlow(ctx, handleX, handleY, glowR, 32, 56, 189, 248, 0.32 * breakerP, 3);
      const sparkCount = breakerP < 0.96 ? 6 : 3;
      for (let sp = 0; sp < sparkCount; sp++) {
        const ang = t * 18 + sp * 1.4;
        const rad = breakerP < 0.96 ? 14 + sp * 4 : 18 + (sp % 2) * 8;
        const sx = Math.round(handleX + Math.cos(ang) * rad);
        const sy = Math.round(handleY + Math.sin(ang * 1.3) * 14);
        rect(ctx, sx, sy, 3, 3, sp % 2 === 0 ? '#6ee7b7' : '#e0f2fe');
      }
    }

    // 4. Dark Slate-Tiled Gallery Floor with Wet Blue-Teal Reflections & Brass Floor Drains
    drawBevelPanel(ctx, 0, 512, HIRES_W, 10, '#2a4160', '#060c18', 2);
    drawStoneMasonryHiRes(ctx, 0, 522, HIRES_W, 114, '#112038', 64, 28, 149, false);

    // Shimmering wet cyan-teal caustic reflections on the slate tiles
    for (let rf = 0; rf < 5; rf++) {
      const rfx = 220 + rf * 210 + Math.round(Math.sin(t * 1.4 + rf) * 24);
      drawLayeredPixelGlow(
        ctx,
        rfx,
        562,
        108,
        20,
        56,
        189,
        248,
        0.14 + breakerP * 0.14,
        3
      );
    }
    // Inset Brass Floor Drains
    for (const dx of [224, 640, 1036]) {
      drawBevelPanel(ctx, dx - 18, 582, 36, 16, '#9a6e2c', '#1a1004', 2);
      for (let sl = dx - 12; sl <= dx + 10; sl += 6) {
        rect(ctx, sl, 586, 3, 8, '#0b1426');
      }
    }

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// 5. Room 4: lion_statue_square (四区 · 白狮喷泉月光广场) — Native 1280×720
// ============================================================================

function drawCypressTreeHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number,
  seed: number
): void {
  drawCachedCypressTree(ctx, cx, baseY, w, h, seed);
}

function drawWhiteLionStatueHiRes(
  ctx: CanvasRenderingContext2D,
  sx: number,
  facingRight: boolean,
  hasBlueTicket: boolean,
  time: number,
  pedestalSlide = 0
): void {
  const dir = facingRight ? 1 : -1;
  const slide = clamp01(pedestalSlide);

  // Ornate Beveled Marble Pedestal
  drawBevelPanel(ctx, sx - 44, 428, 88, 88, '#8fa0b5', '#182234', 3);
  drawBevelPanel(ctx, sx - 52, 418, 104, 14, '#cbd5e1', '#182234', 2);
  drawBevelPanel(ctx, sx - 50, 502, 100, 14, '#64748b', '#182234', 2);

  // Hidden Stone Drawer Cavity & Physically Sliding UV Evidence Drawer (on Statue #2!)
  if (hasBlueTicket && slide > 0.01) {
    const slidePx = Math.round(slide * 46);
    // Dark recessed secret stone vault inside pedestal base
    drawBevelPanel(ctx, sx - 30, 444, 60, 46, '#081326', '#040914', 2);
    // Cyan UV director evidence aura flooding out of the stone compartment
    const uvPulse = 0.85 + 0.15 * Math.sin(time * 5.2);
    drawLayeredPixelGlow(
      ctx,
      sx + Math.round(slidePx * 0.6),
      468,
      Math.round(48 * slide * uvPulse + 14),
      Math.round(30 * slide * uvPulse + 10),
      56,
      189,
      248,
      0.46 * slide,
      4
    );
    drawLayeredPixelGlow(
      ctx,
      sx + Math.round(slidePx * 0.4),
      466,
      Math.round(30 * slide + 8),
      Math.round(18 * slide + 6),
      167,
      139,
      250,
      0.28 * slide,
      3
    );

    // Sliding Carved Stone Drawer Body + Tray sliding physically outward
    const dx = sx - 28 + slidePx;
    drawBevelPanel(ctx, dx, 452, 56, 36, '#475569', '#0f172a', 2);
    rect(ctx, dx + 4, 456, 48, 18, '#0c2340');
    // Glowing Cyan UV Director Evidence Dossier & Fluorescent "0404" Seal inside tray!
    drawBevelPanel(ctx, dx + 8, 458, 38, 14, '#0369a1', '#38bdf8', 2);
    rect(ctx, dx + 12, 461, 18, 2, '#e0f2fe');
    rect(ctx, dx + 12, 465, 24, 2, '#7dd3fc');
    rect(ctx, dx + 34, 460, 8, 8, '#a78bfa');
    rect(ctx, dx + 36, 462, 4, 4, '#f0f9ff');
    // Front marble face & recessed brass ring handle on sliding drawer
    drawBevelPanel(ctx, dx + 44, 448, 16, 42, '#94a3b8', '#182234', 2);
    rect(ctx, dx + 50, 464, 5, 10, '#fbbf24');

    // Drifting cyan UV dust motes rising from the open secret stone drawer
    for (let m = 0; m < 6; m++) {
      const mp = (time * 0.9 + m * 0.19) % 1;
      const mx = Math.round(dx + 12 + ((m * 11) % 34) + Math.sin(time * 4 + m) * 4);
      const my = Math.round(460 - mp * 34);
      ctx.fillStyle =
        m % 2 === 0
          ? `rgba(125, 211, 252, ${((1 - mp) * 0.9 * slide).toFixed(2)})`
          : `rgba(196, 181, 253, ${((1 - mp) * 0.85 * slide).toFixed(2)})`;
      ctx.fillRect(mx, my, 3, 3);
    }

    // Stone-grinding dust puffs while sliding
    if (slide < 0.96) {
      for (let g = 0; g < 4; g++) {
        const gx = Math.round(sx + 28 + Math.sin(time * 24 + g * 2) * 10);
        const gy = Math.round(492 - Math.abs(Math.cos(time * 18 + g)) * 8);
        rect(ctx, gx, gy, 4, 3, 'rgba(203, 213, 225, 0.72)');
      }
    }
  } else {
    // Carved recessed brass-studded pedestal plaque (closed stone face)
    drawBevelPanel(ctx, sx - 30, 444, 60, 44, '#64748b', '#334155', 2);
    rect(ctx, sx - 24, 450, 48, 32, '#94a3b8');
    rect(ctx, sx - 18, 460, 36, 4, '#cbd5e1');
    rect(ctx, sx - 12, 468, 24, 3, '#cbd5e1');
    if (hasBlueTicket) {
      // Subtle cyan hairline seam hinting at hidden drawer behind Statue #2's plaque
      rect(ctx, sx + 28, 448, 2, 36, 'rgba(56, 189, 248, 0.5)');
    }
  }

  // Sculpted White-Marble Sitting Lion!
  // Curled marble tail behind haunch
  drawPixelArc(ctx, sx - dir * 24, 404, 10, 14, 0, Math.PI * 1.4, '#cbd5e1', 4, 18);
  // Seated haunches & chest
  fillPixelEllipse(ctx, sx - dir * 8, 402, 24, 20, '#334155');
  fillPixelEllipse(ctx, sx - dir * 8, 402, 21, 18, '#e2e8f0');
  fillPixelEllipse(ctx, sx - dir * 10, 396, 14, 11, '#ffffff');
  // Upright chest & forelegs
  fillRoundedPixelRect(ctx, sx - 16, 368, 32, 48, 8, '#334155');
  fillRoundedPixelRect(ctx, sx - 14, 370, 28, 44, 7, '#f1f5f9');
  fillRoundedPixelRect(ctx, sx - 10, 372, 12, 36, 4, '#ffffff');

  // Scalloped Carved Stone Mane
  fillPixelEllipse(ctx, sx + dir * 7, 362, 25, 25, '#334155');
  fillPixelEllipse(ctx, sx + dir * 7, 362, 23, 23, '#cbd5e1');
  fillPixelEllipse(ctx, sx + dir * 5, 358, 19, 19, '#e2e8f0');
  // Rounded stone ears
  fillPixelEllipse(ctx, sx + dir * 7 - 14, 342, 6, 6, '#e2e8f0');
  fillPixelEllipse(ctx, sx + dir * 7 + 14, 342, 6, 6, '#e2e8f0');
  // Noble carved white-marble lion face
  fillRoundedPixelRect(ctx, sx + dir * 8 - 14, 346, 28, 26, 7, '#475569');
  fillRoundedPixelRect(ctx, sx + dir * 8 - 12, 348, 24, 22, 6, '#f8fafc');
  rect(ctx, sx + dir * 8 - 8, 354, 16, 3, '#94a3b8'); // stone brow ridge
  rect(ctx, sx + dir * 12 - 2, 358, 4, 4, '#475569'); // carved eye
  rect(ctx, sx + dir * 14 - 2, 364, 6, 3, '#64748b'); // stone nose

  // Resting Marble Front Paws (Statue #2's raised marble paw button visibly depresses inward & rotates 90°!)
  const pawShiftX = hasBlueTicket ? Math.round(slide * 3) : 0;
  const pawDepressY = hasBlueTicket ? Math.round(slide * 6) : 0;
  if (hasBlueTicket) {
    const pawCx = sx + dir * 16;
    const pawCy = 415;
    // Recessed carved stone rune socket & glowing cyan energy groove down to the sliding marble drawer!
    fillPixelEllipse(ctx, pawCx, 419, 17, 7, '#0f172a');
    fillPixelEllipse(ctx, pawCx, 418, 15, 6, slide > 0.12 ? '#0284c7' : '#475569');
    if (slide > 0.12) {
      // Glowing carved cyan rune channel racing from paw socket down into the drawer seam
      rect(ctx, pawCx - 1, 422, 3, Math.round(28 * slide), '#38bdf8');
      rect(ctx, pawCx, 422, 1, Math.round(28 * slide), '#e0f2fe');
      drawPixelArc(ctx, pawCx, 418, 13, 5, 0, Math.PI * 2, '#7dd3fc', 2, 20);
      drawLayeredPixelGlow(ctx, pawCx, 418, 28, 15, 56, 189, 248, 0.42 * slide, 3);
    }
    // Raised shadow gap under the unpressed button (shrinks as button depresses inward!)
    const liftGap = Math.max(0, 6 - pawDepressY);
    if (liftGap > 0) {
      rect(ctx, pawCx - 10, 413, 20, liftGap, '#1e293b');
    }
    // Rotating 90° carved marble paw switch cap
    ctx.save();
    try {
      ctx.translate(Math.round(pawCx + pawShiftX), Math.round(pawCy - liftGap + 1));
      ctx.rotate(slide * Math.PI * 0.5);
      drawBevelPanel(
        ctx,
        -12,
        -8,
        24,
        16,
        slide > 0.25 ? '#bae6fd' : '#f8fafc',
        slide > 0.25 ? '#0284c7' : '#334155',
        2
      );
      // Carved cyan rune groove etched right into the marble paw button face!
      rect(ctx, -6, -2, 12, 4, slide > 0.15 ? '#38bdf8' : '#94a3b8');
      rect(ctx, -2, -5, 4, 10, slide > 0.15 ? '#e0f2fe' : '#94a3b8');
    } finally {
      ctx.restore();
    }
  } else {
    drawBevelPanel(
      ctx,
      sx + dir * 14 - 10,
      404,
      22,
      14,
      '#f8fafc',
      '#334155',
      2
    );
  }

  // Clue #5: Crisp Folded Blue Ticket tucked under the lion's marble paw!
  if (hasBlueTicket) {
    const flutter = Math.sin(time * 4.5) > 0.35 ? 2 : 0;
    const tx = sx + dir * 14 - 4 + pawShiftX;
    const ty = 406 - flutter + pawDepressY;
    drawLayeredPixelGlow(ctx, tx + 10, ty + 6, 34, 24, 56, 189, 248, 0.42, 4);
    drawBevelPanel(ctx, tx, ty, 22, 13, '#38bdf8', '#0c4a6e', 2);
    rect(ctx, tx + 4, ty + 4, 12, 2, '#e0f2fe');
    rect(ctx, tx + 4, ty + 8, 8, 2, '#bae6fd');
  }
}

function drawParkBenchHiRes(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  // Grounded pixel contact shadow beneath legs & bench seat
  fillPixelEllipse(ctx, x + Math.round(w / 2), y + 40, Math.round(w / 2) + 8, 6, 'rgba(6, 10, 20, 0.46)');
  rect(ctx, x + 4, y + 38, w - 8, 3, 'rgba(6, 10, 20, 0.34)');

  // Cast-iron rear backrest supports & lower crossbar
  rect(ctx, x + 12, y - 10, 4, 48, '#0f172a');
  rect(ctx, x + 13, y - 9, 2, 46, '#334155');
  rect(ctx, x + w - 16, y - 10, 4, 48, '#0f172a');
  rect(ctx, x + w - 15, y - 9, 2, 46, '#334155');
  rect(ctx, x + 10, y + 28, w - 20, 3, '#1e293b');
  rect(ctx, x + 10, y + 28, w - 20, 1, '#475569');

  // Slatted warm oak backrest (3 distinct slats with gaps, highlights & carriage bolts)
  const slatW = w - 10;
  const backSlatYs = [y - 10, y - 3, y + 4];
  for (let i = 0; i < backSlatYs.length; i++) {
    const sy = backSlatYs[i]!;
    drawWoodPlanksHiRes(ctx, x + 5, sy, slatW, 5, i === 0 ? '#8b5732' : '#7c4d2c', '#1c0e06', false, 5, 161 + i * 3);
    rect(ctx, x + 6, sy, slatW - 2, 1, '#b47b4e');
    // Carriage bolt heads anchored onto iron backrest straps
    rect(ctx, x + 13, sy + 2, 2, 2, '#cbd5e1');
    rect(ctx, x + w - 15, sy + 2, 2, 2, '#cbd5e1');
  }

  // Contoured slatted oak seat (2 slats + beveled front bullnose rail)
  drawWoodPlanksHiRes(ctx, x + 2, y + 12, w - 4, 6, '#8b5732', '#1c0e06', false, 6, 167);
  rect(ctx, x + 3, y + 12, w - 6, 1, '#c48a5a');
  drawWoodPlanksHiRes(ctx, x, y + 19, w, 6, '#7a4b2a', '#1c0e06', false, 6, 171);
  rect(ctx, x + 2, y + 19, w - 4, 1, '#b0774a');
  rect(ctx, x + 1, y + 24, w - 2, 2, '#3a1f0f');
  // Seat carriage bolt heads
  rect(ctx, x + 11, y + 14, 2, 2, '#e2e8f0');
  rect(ctx, x + w - 13, y + 14, 2, 2, '#e2e8f0');
  rect(ctx, x + 10, y + 21, 2, 2, '#cbd5e1');
  rect(ctx, x + w - 12, y + 21, 2, 2, '#cbd5e1');

  // Sculpted cast-iron front legs, flared feet & curved armrests with scrollwork
  // Left cast-iron leg & scroll armrest
  rect(ctx, x + 6, y + 12, 6, 28, '#0f172a');
  rect(ctx, x + 7, y + 13, 3, 25, '#334155');
  rect(ctx, x + 4, y + 37, 10, 3, '#1e293b');
  rect(ctx, x + 5, y + 37, 8, 1, '#64748b');
  drawPixelArc(ctx, x + 7, y + 10, 9, 9, Math.PI * 0.55, Math.PI * 1.65, '#0f172a', 4, 16);
  drawPixelArc(ctx, x + 7, y + 10, 8, 8, Math.PI * 0.6, Math.PI * 1.6, '#64748b', 2, 16);
  rect(ctx, x + 4, y + 2, 8, 3, '#475569');
  rect(ctx, x + 5, y + 2, 6, 1, '#94a3b8');

  // Right cast-iron leg & scroll armrest
  rect(ctx, x + w - 12, y + 12, 6, 28, '#0f172a');
  rect(ctx, x + w - 10, y + 13, 3, 25, '#334155');
  rect(ctx, x + w - 14, y + 37, 10, 3, '#1e293b');
  rect(ctx, x + w - 13, y + 37, 8, 1, '#64748b');
  drawPixelArc(ctx, x + w - 7, y + 10, 9, 9, -Math.PI * 0.65, Math.PI * 0.45, '#0f172a', 4, 16);
  drawPixelArc(ctx, x + w - 7, y + 10, 8, 8, -Math.PI * 0.6, Math.PI * 0.4, '#64748b', 2, 16);
  rect(ctx, x + w - 12, y + 2, 8, 3, '#475569');
  rect(ctx, x + w - 11, y + 2, 6, 1, '#94a3b8');
}

function drawLionStatueSquareZone(ctx: CanvasRenderingContext2D, state: ZooRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  beginHiRes(ctx);
  try {

    // 1. Moonlit Bayer-dithered sky + bright full moon directly overhead
    drawMoonlitSkyHiRes(ctx, t, dawn, 640, 94, 388);

    // Diagonal shimmering moonlight rays descending across the plaza
    for (let r = 0; r < 3; r++) {
      const rx = 380 + r * 260 + Math.sin(t * 0.7 + r) * 14;
      drawLightCone(ctx, rx, 80, 56, 196, 440, 186, 230, 253, 0.08 * (1 - dawn * 0.6), 44);
    }

    // 2. Manicured Sculpted Cypress Trees rising behind the marble balustrade
    drawCypressTreeHiRes(ctx, 78, 368, 54, 196, 11);
    drawCypressTreeHiRes(ctx, 184, 368, 46, 164, 17);
    drawCypressTreeHiRes(ctx, 464, 368, 50, 176, 23);
    drawCypressTreeHiRes(ctx, 816, 368, 50, 176, 29);
    drawCypressTreeHiRes(ctx, 1024, 368, 48, 168, 37);

    // 3. Grand Beveled Marble Balustrade Wall (y = 352..516)
    drawStoneMasonryHiRes(ctx, 0, 366, HIRES_W, 150, '#2b364d', 44, 22, 173, false);
    drawBevelPanel(ctx, 0, 350, HIRES_W, 16, '#64748b', '#0f172a', 2);
    for (let bx = 24; bx < HIRES_W - 140; bx += 32) {
      drawBevelPanel(ctx, bx, 368, 12, 34, '#475569', '#141c2c', 2);
    }
    drawBevelPanel(ctx, 0, 400, HIRES_W, 10, '#475569', '#0f172a', 2);

    // 4. Grand Tiered Carved White-Stone Lion Fountain (center-back, x = 570..710)
    // Upper stone chalice & lion-head spout pedestal
    drawBevelPanel(ctx, 622, 348, 36, 74, '#cbd5e1', '#1e293b', 2);
    fillPixelEllipse(ctx, 640, 352, 38, 10, '#94a3b8');
    fillPixelEllipse(ctx, 640, 348, 34, 8, '#e2e8f0');
    fillPixelEllipse(ctx, 640, 347, 26, 5, '#7dd3fc');
    // Carved finial lion-head spout
    fillPixelEllipse(ctx, 640, 332, 12, 12, '#e2e8f0');
    fillPixelEllipse(ctx, 640, 330, 8, 8, '#ffffff');
    // Wide octagonal white-stone fountain basin
    drawBevelPanel(ctx, 576, 420, 128, 94, '#94a3b8', '#1e293b', 3);
    drawBevelPanel(ctx, 568, 412, 144, 14, '#e2e8f0', '#1e293b', 2);
    // Shimmering moonlit water pool & concentric pixel ripples
    rect(ctx, 584, 424, 112, 18, '#0284c7');
    rect(ctx, 588, 426, 104, 12, '#38bdf8');
    const rip = Math.round((t * 18) % 28);
    drawPixelArc(ctx, 640, 432, 12 + rip, 4 + Math.round(rip * 0.14), 0, Math.PI * 2, '#e0f2fe', 1, 24);
    drawLayeredPixelGlow(ctx, 640, 422, 86, 44, 125, 211, 252, 0.2, 4);

    // Shimmering Animated Pixel Water Arcs & Splash Droplets!
    for (let side of [-1, 1]) {
      for (let d = 0; d < 9; d++) {
        const p = (t * 1.9 + d * 0.11) % 1;
        const wx = Math.round(640 + side * (8 + p * 44));
        const wy = Math.round(332 - Math.sin(p * Math.PI) * 32 + p * p * 96);
        rect(ctx, wx, wy, 4, 4, p < 0.5 ? '#ffffff' : '#bae6fd');
      }
    }
    for (let s = 0; s < 6; s++) {
      const p = (t * 2.4 + s * 0.17) % 1;
      const sx = Math.round(640 + Math.sin(s * 2.1) * p * 22);
      const sy = Math.round(326 - Math.sin(p * Math.PI) * 34);
      rect(ctx, sx, sy, 3, 3, '#e0f2fe');
    }

    // 5. Iron-and-Oak Park Benches & Wrought-Iron Streetlamps
    drawParkBenchHiRes(ctx, 344, 474, 96);
    drawParkBenchHiRes(ctx, 840, 474, 96);
    drawWroughtIronLampHiRes(ctx, 388, 282, t, 'warm');
    drawWroughtIronLampHiRes(ctx, 884, 282, t, 'cyan');

    // 5b. TABOO TRAP ②: Chained Dark-Iron Forbidden Employee Door on Left Edge (Logical x≈86, y≈196 -> HiRes 172, 392)
    {
      const dx = 128;
      const dy = 298;
      const dw = 88;
      const dh = 194;
      const trapArmed = !state.staffRoomUnlocked;
      const dHover = state.hoveredHotspotId === 'taboo_black_cloak_door';
      const dreadPulse = 0.55 + 0.45 * Math.sin(t * 5.8);

      // Heavy stone-and-iron doorway surround
      drawBevelPanel(ctx, dx - 6, dy - 6, dw + 12, dh + 6, '#1e2430', '#06080f', 3);
      drawBevelPanel(ctx, dx, dy, dw, dh, '#161820', '#040509', 3);
      // Riveted dark-iron slab & slightly ajar pitch-black gap on right edge
      rect(ctx, dx + 6, dy + 6, dw - 16, dh - 12, '#1f232e');
      rect(ctx, dx + dw - 10, dy + 6, 6, dh - 12, '#020205');
      for (let ry = dy + 16; ry < dy + dh - 14; ry += 26) {
        rect(ctx, dx + 10, ry, 4, 4, '#475569');
        rect(ctx, dx + dw - 18, ry, 4, 4, '#475569');
      }
      // Eerie pale-red eyes occasionally peering out through the narrow door slit when armed!
      if (trapArmed && (t % 6.5) > 2.2 && (t % 6.5) < 4.6) {
        rect(ctx, dx + dw - 9, dy + 74, 2, 2, '#f8fafc');
        rect(ctx, dx + dw - 9, dy + 82, 2, 2, '#ef4444');
      }
      // Heavy criss-crossing rusted iron chains & dark padlock
      drawPixelLine(ctx, dx + 4, dy + 56, dx + dw - 4, dy + 132, '#090d16', 6);
      drawPixelLine(ctx, dx + 4, dy + 56, dx + dw - 4, dy + 132, '#52525b', 3);
      drawPixelLine(ctx, dx + dw - 4, dy + 60, dx + 4, dy + 136, '#090d16', 6);
      drawPixelLine(ctx, dx + dw - 4, dy + 60, dx + 4, dy + 136, '#71717a', 3);
      // Chain link glints & heavy central padlock
      drawBevelPanel(ctx, dx + 34, dy + 86, 20, 22, '#3f3f46', '#09090b', 2);
      rect(ctx, dx + 42, dy + 94, 4, 8, '#09090b');

      // Bold Crimson Warning Sign: "黑衣员工专用 · 严禁推开"
      const signBg = trapArmed ? (dHover ? '#991b1b' : '#7f1d1d') : '#1e293b';
      const signBorder = trapArmed ? '#ef4444' : '#475569';
      drawBevelPanel(ctx, dx - 6, dy + 18, dw + 12, 32, signBg, signBorder, 2);
      if (trapArmed) {
        drawLayeredPixelGlow(
          ctx,
          dx + dw / 2,
          dy + 34,
          Math.round((dHover ? 64 : 50) * (0.9 + 0.12 * dreadPulse)),
          26,
          239,
          68,
          68,
          (dHover ? 0.36 : 0.22) * dreadPulse,
          3
        );
      }
      ctx.save();
      try {
        ctx.font = 'bold 11px "Microsoft YaHei", "PingFang SC", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = trapArmed ? '#fef2f2' : '#94a3b8';
        ctx.fillText('黑衣员工专用', dx + dw / 2, dy + 28);
        ctx.font = 'bold 10px "Microsoft YaHei", "PingFang SC", monospace';
        ctx.fillStyle = trapArmed ? '#fca5a5' : '#64748b';
        ctx.fillText('严禁推开', dx + dw / 2, dy + 42);
      } finally {
        ctx.restore();
      }
    }

    // 6. All 4 Sculpted Carved White-Marble Lion Statues! (Statue #2 holds Clue #5 blue ticket + Stone Paw Switch!)
    const lionSlide = clamp01(state.lionPedestalSlide ?? 0);
    const gateLift = clamp01(state.archiveGateLift ?? (state.staffRoomUnlocked ? 1 : 0));
    drawWhiteLionStatueHiRes(ctx, 272, true, false, t);
    drawWhiteLionStatueHiRes(ctx, 548, true, true, t, lionSlide); // Logical x=274 -> aligns 100% with hs_lion_pedestal_note!
    drawWhiteLionStatueHiRes(ctx, 768, false, false, t);
    drawWhiteLionStatueHiRes(ctx, 984, false, false, t);

    // 7. Far-Right 0404 Archive Archway & Heavy Spiked Wrought-Iron Portcullis Gate (grinds UPWARD 0 -> 56 logical px!)
    drawStoneMasonryHiRes(ctx, 1078, 282, 132, 234, '#3b4a66', 24, 18, 191, false);
    // Heavy carved stone lintel & keystone cap
    drawBevelPanel(ctx, 1072, 276, 144, 16, '#64748b', '#0f172a', 2);
    drawBevelPanel(ctx, 1130, 272, 28, 24, '#94a3b8', '#0f172a', 2);

    // Archway interior recess (clipped to portal x=1096..1192, y=304..512)
    const archX = 1096;
    const archY = 304;
    const archW = 96;
    const archH = 208;
    drawBevelPanel(ctx, archX - 4, archY - 4, archW + 8, archH + 4, '#1e293b', '#090d16', 3);

    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(archX, archY, archW, archH);
      ctx.clip();

      // Warm illuminated oak archive chamber revealed behind the rising iron portcullis!
      const warmBg = lerpRgb([14, 22, 38], [98, 56, 24], gateLift);
      rect(ctx, archX, archY, archW, archH, warmBg);
      if (gateLift > 0.03) {
        const pulse = 0.86 + 0.14 * Math.sin(t * 4.2);
        // Warm timber wainscoting & golden archive bookshelves inside the doorway
        drawWoodPlanksHiRes(ctx, archX + 6, archY + 12, archW - 12, archH - 12, '#6b3e1f', '#261408', true, 16, 207);
        // Warm golden hanging archive lantern glowing inside the chamber
        rect(ctx, 1142, archY + 4, 4, 24, '#29170a');
        drawBevelPanel(ctx, 1130, archY + 26, 28, 26, '#f59e0b', '#3d2412', 2);
        rect(ctx, 1135, archY + 31, 18, 16, '#fef08a');
        rect(ctx, 1139, archY + 34, 10, 10, '#ffffff');
        // Warm floor light pool inside threshold
        rect(
          ctx,
          archX,
          archY + archH - 36,
          archW,
          36,
          `rgba(251, 191, 36, ${(0.34 * gateLift * pulse).toFixed(3)})`
        );
        drawLayeredPixelGlow(
          ctx,
          1144,
          archY + 112,
          Math.round(68 * pulse),
          Math.round(98 * pulse),
          251,
          191,
          36,
          0.46 * gateLift * pulse,
          4
        );
      }

      // Heavy Spiked Wrought-Iron Portcullis Gate (grinds all the way UP 0 -> 156 HiRes px!)
      const liftHiRes = Math.round(gateLift * 156);
      const gateTopY = archY - liftHiRes;
      const gateBotY = archY + archH - 12 - liftHiRes;

      // Side counterweight hoist chains along left & right stone tracks
      for (const chainX of [archX + 3, archX + archW - 7]) {
        for (let cy = archY + (liftHiRes % 12); cy < archY + archH; cy += 12) {
          rect(ctx, chainX, cy, 4, 8, '#475569');
          rect(ctx, chainX + 1, cy + 2, 2, 4, '#94a3b8');
        }
      }

      // Forged-iron horizontal crossbeams (top, upper-mid, lower-mid, spiked bottom beam)
      for (const hy of [gateTopY + 8, gateTopY + 62, gateTopY + 118, gateBotY - 8]) {
        drawBevelPanel(ctx, archX + 2, hy, archW - 4, 10, '#273449', '#070b14', 2);
        rect(ctx, archX + 4, hy + 2, archW - 8, 2, '#64748b');
      }

      // 6 Vertical heavy wrought-iron bars with sharp forged downward portcullis spikes!
      for (let i = 0; i < 6; i++) {
        const bx = archX + 10 + i * 15;
        rect(ctx, bx - 1, gateTopY, 8, gateBotY - gateTopY, '#070b14');
        rect(ctx, bx, gateTopY, 6, gateBotY - gateTopY, '#334155');
        rect(ctx, bx + 1, gateTopY, 2, gateBotY - gateTopY, '#64748b');
        // Riveted iron collars at crossbars
        for (const ry of [gateTopY + 64, gateTopY + 120, gateBotY - 6]) {
          rect(ctx, bx + 1, ry, 4, 4, '#94a3b8');
        }
        // Sharp forged-iron downward spike spearhead at bottom edge of portcullis
        rect(ctx, bx, gateBotY, 6, 4, '#475569');
        rect(ctx, bx + 1, gateBotY + 4, 4, 4, '#64748b');
        rect(ctx, bx + 2, gateBotY + 8, 2, 4, '#cbd5e1');
      }

      // Central Bronze 0404 Lock Plate mounted on the portcullis (lifts smoothly with the iron gate!)
      const lockY = gateTopY + 82;
      const isKeypadUnlocked = state.staffRoomUnlocked || gateLift > 0.15;
      if (isKeypadUnlocked) {
        drawBevelPanel(ctx, 1116, lockY, 56, 30, '#065f46', '#10b981', 2);
        rect(ctx, 1122, lockY + 5, 44, 20, '#064e3b');
        rect(ctx, 1124, lockY + 7, 5, 5, '#34d399');
        rect(ctx, 1125, lockY + 8, 3, 3, '#ecfdf5');
        ctx.save();
        try {
          ctx.fillStyle = '#6ee7b7';
          ctx.font = 'bold 13px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('0404', 1147, lockY + 15);
        } finally {
          ctx.restore();
        }
        drawLayeredPixelGlow(ctx, 1144, lockY + 15, 42, 26, 16, 185, 129, 0.34, 3);
      } else {
        const redPulse = 0.55 + 0.45 * Math.sin(t * 6.4);
        drawBevelPanel(ctx, 1116, lockY, 56, 30, '#1c0b12', '#ef4444', 2);
        rect(ctx, 1122, lockY + 6, 6, 6, redPulse > 0.52 ? '#ef4444' : '#7f1d1d');
        if (redPulse > 0.52) rect(ctx, 1124, lockY + 8, 2, 2, '#fecaca');
        ctx.save();
        try {
          ctx.fillStyle = '#fca5a5';
          ctx.font = 'bold 13px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('----', 1147, lockY + 15);
        } finally {
          ctx.restore();
        }
        drawLayeredPixelGlow(ctx, 1144, lockY + 15, 38, 24, 239, 68, 68, 0.32 * redPulse, 3);
      }

    } finally {
      ctx.restore();
    }

    // Wall-Mounted Archive 0404 Keypad beside the Archway (RED locked LED -> bright EMERALD GREEN LED!)
    {
      const kx = 1076;
      const ky = 384;
      const unlockedLed = state.staffRoomUnlocked || gateLift > 0.15;
      const ledPulse = 0.55 + 0.45 * Math.sin(t * 6.8);
      drawBevelPanel(ctx, kx, ky, 20, 34, '#1e293b', '#070b14', 2);
      // Keypad LED status dome
      rect(ctx, kx + 5, ky + 4, 10, 6, unlockedLed ? '#10b981' : ledPulse > 0.5 ? '#ef4444' : '#7f1d1d');
      rect(ctx, kx + 7, ky + 5, 6, 3, unlockedLed ? '#d1fae5' : ledPulse > 0.5 ? '#fecaca' : '#991b1b');
      // 3×3 miniature keypad buttons
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          rect(ctx, kx + 4 + c * 4, ky + 14 + r * 5, 3, 3, unlockedLed ? '#6ee7b7' : '#94a3b8');
        }
      }
      if (unlockedLed) {
        drawLayeredPixelGlow(ctx, kx + 10, ky + 7, 26, 20, 16, 185, 129, 0.46, 3);
      } else {
        drawLayeredPixelGlow(ctx, kx + 10, ky + 7, 22, 16, 239, 68, 68, 0.38 * ledPulse, 3);
      }
    }

    // Iron-grinding dust puffs along the portcullis tracks while lifting (0.02..0.98)
    if (gateLift > 0.02 && gateLift < 0.98) {
      for (let d = 0; d < 6; d++) {
        const side = d % 2 === 0 ? archX + 4 : archX + archW - 8;
        const dx = Math.round(side + Math.sin(t * 26 + d * 1.9) * 8);
        const dy = Math.round(archY + archH - 16 - ((t * 60 + d * 28) % 64));
        rect(ctx, dx, dy, 5, 4, d % 2 === 0 ? 'rgba(254, 240, 138, 0.72)' : 'rgba(203, 213, 225, 0.68)');
      }
    }

    // 8. Grand Circular Beveled Marble-Brick Plaza Floor (y = 512..636)
    drawBevelPanel(ctx, 0, 512, HIRES_W, 12, '#64748b', '#0f172a', 2);
    drawStoneMasonryHiRes(ctx, 0, 524, HIRES_W, 112, '#2d3950', 56, 26, 199, false);
    // Decorative inlaid circular marble plaza ring centered under the fountain!
    drawPixelArc(ctx, 640, 582, 360, 44, 0, Math.PI * 2, '#64748b', 6, 72);
    drawPixelArc(ctx, 640, 582, 354, 41, 0, Math.PI * 2, '#94a3b8', 2, 72);
    drawPixelArc(ctx, 640, 582, 180, 24, 0, Math.PI * 2, '#475569', 4, 48);

    // Warm Golden Archive Lamplight & Drifting Dust flooding across the marble plaza as portcullis lifts!
    if (gateLift > 0.04) {
      const lampPulse = 0.88 + 0.12 * Math.sin(t * 3.8);
      // Angled golden light shafts pouring out of the open archive doorway onto the marble tiles
      drawLightCone(ctx, 1144, 396, 62, 248, 214, 251, 191, 36, 0.24 * gateLift * lampPulse, -108);
      drawLayeredPixelGlow(
        ctx,
        1068,
        542,
        Math.round(142 * gateLift * lampPulse),
        Math.round(36 * gateLift),
        253,
        224,
        71,
        0.32 * gateLift * lampPulse,
        4
      );
      drawLayeredPixelGlow(
        ctx,
        1144,
        462,
        Math.round(88 * lampPulse),
        Math.round(76 * lampPulse),
        251,
        191,
        36,
        0.28 * gateLift * lampPulse,
        4
      );
      // Drifting warm golden dust motes floating in the spilled archive lamplight!
      for (let dm = 0; dm < 16; dm++) {
        const mp = (t * (0.28 + (dm % 4) * 0.07) + dm * 0.13) % 1;
        const mx = Math.round(1158 - mp * (110 + (dm % 5) * 38) + Math.sin(t * 2.4 + dm) * 10);
        const my = Math.round(548 - mp * 116 + Math.cos(t * 1.9 + dm * 1.4) * 8);
        const ma = Math.sin(mp * Math.PI) * 0.85 * gateLift;
        ctx.fillStyle =
          dm % 3 === 0
            ? `rgba(255, 251, 235, ${ma.toFixed(2)})`
            : `rgba(253, 224, 71, ${ma.toFixed(2)})`;
        const sz = dm % 4 === 0 ? 4 : 3;
        ctx.fillRect(mx, my, sz, sz);
      }
    }

    // Floating golden stardust motes
    drawFirefliesHiRes(ctx, t, 18, 53, 180, 480, ['#fde047', '#fef9c3', '#bae6fd']);

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// 6. Room 5: staff_archive (五区 · 园长木屋档案室) — Native 1280×720
// ============================================================================

function drawStaffArchiveZone(ctx: CanvasRenderingContext2D, state: ZooRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  beginHiRes(ctx);
  try {

    // 1. Warm Dark-Oak Wood-Paneled Archive Room & Coffered Timber Ceiling
    rect(ctx, 0, 0, HIRES_W, 84, '#1b110d');
    for (let bx = 0; bx < HIRES_W; bx += 128) {
      drawBevelPanel(ctx, bx, 0, 24, 84, '#2d1c14', '#0e0805', 2);
    }
    drawBevelPanel(ctx, 0, 76, HIRES_W, 14, '#543322', '#120a06', 2);

    // Dark-oak vertical wainscoted paneling across back wall
    drawWoodPlanksHiRes(ctx, 0, 90, HIRES_W, 426, '#3d251a', '#160c07', true, 36, 211);
    // Carved chair rail & brass trim molding
    drawBevelPanel(ctx, 0, 352, HIRES_W, 10, '#6e4328', '#160c07', 2);
    rect(ctx, 0, 356, HIRES_W, 3, '#c89b4b');
    // Recessed wainscoting rectangles below chair rail
    for (let wx = 20; wx < HIRES_W - 20; wx += 96) {
      drawBevelPanel(ctx, wx, 374, 76, 126, '#311d14', '#1d100a', 2);
    }

    // 2. Wide Mullioned Arched Observatory Window overlooking the moonlit zoo! (x = 344..936, y = 92..282)
    drawBevelPanel(ctx, 338, 86, 604, 200, '#5a3824', '#140b06', 4);
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(350, 98, 580, 176);
      ctx.clip();

      // Bayer-dithered sky transitioning smoothly from midnight stars to golden-rose sunrise!
      const winNight: [number, number, number][] = [
        [8, 16, 40],
        [16, 28, 62],
        [28, 46, 88],
      ];
      const winDawn: [number, number, number][] = [
        [92, 82, 154],
        [206, 134, 152],
        [255, 206, 140],
      ];
      drawBayerGradient(
        ctx,
        350,
        98,
        580,
        176,
        winNight.map((c, i) => lerpRgbTuple(c, winDawn[i], dawn)),
        4
      );

      // Rising golden sunrise sun during finale OR twinkling stars + moon at midnight
      if (dawn > 0.14) {
        const sunY = Math.round(284 - dawn * 86);
        drawLayeredPixelGlow(ctx, 640, sunY, Math.round(164 * dawn), Math.round(108 * dawn), 253, 224, 71, 0.38 * dawn, 5);
        fillPixelEllipse(ctx, 640, sunY, 38, 38, '#fef08a');
        fillPixelEllipse(ctx, 640, sunY - 4, 28, 28, '#ffffff');
      } else {
        for (let s = 0; s < 28; s++) {
          const sx = 364 + ((s * 67) % 552);
          const sy = 108 + ((s * 31) % 108);
          const tw = 0.4 + 0.6 * Math.sin(t * 3.2 + s);
          ctx.fillStyle = `rgba(224,242,254,${tw.toFixed(2)})`;
          ctx.fillRect(sx, sy, s % 4 === 0 ? 3 : 2, s % 4 === 0 ? 3 : 2);
        }
        fillPixelEllipse(ctx, 846, 144, 18, 18, '#e0f2fe');
      }

      // Distant moonlit zoo silhouette visible through the archive window!
      const silCol = lerpRgb([11, 20, 42], [72, 56, 78], dawn);
      for (let tx = 350; tx < 940; tx += 52) {
        fillPixelEllipse(ctx, tx + 24, 268, 38, 28 + (tx % 14), silCol);
      }
      // Tiny distant 404 zoo arch glow outside
      rect(ctx, 594, 232, 92, 42, silCol);
      rect(ctx, 608, 238, 64, 10, dawn > 0.5 ? '#fde047' : '#38bdf8');

      // Heavy arched mahogany window mullions
      rect(ctx, 540, 98, 8, 176, '#2d1b12');
      rect(ctx, 732, 98, 8, 176, '#2d1b12');
      rect(ctx, 350, 178, 580, 6, '#2d1b12');
      drawPixelArc(ctx, 445, 178, 95, 76, Math.PI, Math.PI * 2, '#3d251a', 6, 36);
      drawPixelArc(ctx, 640, 178, 96, 76, Math.PI, Math.PI * 2, '#3d251a', 6, 36);
      drawPixelArc(ctx, 835, 178, 95, 76, Math.PI, Math.PI * 2, '#3d251a', 6, 36);
    } finally {
      ctx.restore();
    }

    // 3. Antique Brass-Trimmed Wall Clock with Swinging Pendulum (far left, x = 44..116, y = 128..288)
    drawBevelPanel(ctx, 48, 130, 66, 154, '#54311e', '#140a05', 3);
    drawBevelPanel(ctx, 42, 122, 78, 12, '#6e4126', '#140a05', 2);
    // Clock face
    fillPixelEllipse(ctx, 81, 168, 23, 23, '#b88d42');
    fillPixelEllipse(ctx, 81, 168, 19, 19, '#fef9c3');
    // Clock hour ticks & hands (00:04 -> dawn!)
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      rect(ctx, Math.round(81 + Math.cos(a) * 15), Math.round(168 + Math.sin(a) * 15), 2, 2, '#29170a');
    }
    const hourAng = -Math.PI / 2 + dawn * (Math.PI * 0.85);
    const minAng = -Math.PI / 2 + 0.42 + dawn * Math.PI * 1.2;
    drawPixelLine(ctx, 81, 168, 81 + Math.cos(hourAng) * 10, 168 + Math.sin(hourAng) * 10, '#1e120a', 2);
    drawPixelLine(ctx, 81, 168, 81 + Math.cos(minAng) * 14, 168 + Math.sin(minAng) * 14, '#7c2d12', 2);
    // Pendulum glass window + animated swinging brass pendulum!
    drawBevelPanel(ctx, 60, 200, 42, 74, '#1b110c', '#8c6223', 2);
    const pendAng = Math.sin(t * 3.1) * 0.34;
    const pxEnd = Math.round(81 + Math.sin(pendAng) * 44);
    const pyEnd = Math.round(206 + Math.cos(pendAng) * 44);
    drawPixelLine(ctx, 81, 206, pxEnd, pyEnd, '#d4a654', 2);
    fillPixelEllipse(ctx, pxEnd, pyEnd, 7, 7, '#fbbf24');
    rect(ctx, pxEnd - 2, pyEnd - 2, 3, 3, '#fef9c3');

    // 4. Framed Antique Zoo Map & Rehearsal Corkboard (x = 132..318, y = 130..274)
    drawBevelPanel(ctx, 132, 130, 186, 142, '#6b4024', '#180c06', 4);
    rect(ctx, 142, 140, 166, 122, '#9a5e32');
    // Framed antique zoo map parchment on left half
    drawBevelPanel(ctx, 150, 148, 82, 66, '#fef3c7', '#78350f', 2);
    rect(ctx, 158, 164, 66, 3, '#92400e');
    rect(ctx, 186, 154, 3, 52, '#92400e');
    fillPixelEllipse(ctx, 208, 186, 11, 6, '#38bdf8'); // blue whale zone on master map!
    // Pinned cyan & gold rehearsal schedule cards
    drawBevelPanel(ctx, 240, 150, 60, 52, '#e0f2fe', '#0284c7', 2);
    rect(ctx, 248, 160, 44, 4, '#0369a1');
    rect(ctx, 248, 170, 36, 3, '#0284c7');
    rect(ctx, 248, 178, 40, 3, '#0284c7');
    drawBevelPanel(ctx, 168, 222, 118, 32, '#fde68a', '#92400e', 2);
    rect(ctx, 178, 234, 96, 4, '#92400e');
    // Brass pushpins
    for (const [tx, ty] of [
      [190, 150],
      [270, 152],
      [226, 224],
    ]) {
      rect(ctx, tx, ty, 5, 5, '#fbbf24');
    }

    // Brass Coat Rack with 3 Neat Matte-Black Stagehand Cloaks (key visual punchline!)
    drawBevelPanel(ctx, 148, 322, 156, 10, '#c89b4b', '#2b1b06', 2);
    for (const cx of [166, 214, 262]) {
      rect(ctx, cx + 14, 330, 4, 8, '#fbbf24');
      // Sculpted hanging matte-black cloak
      fillRoundedPixelRect(ctx, cx, 336, 34, 96, 6, '#05070c');
      fillRoundedPixelRect(ctx, cx + 2, 338, 30, 92, 5, '#111827');
      rect(ctx, cx + 10, 344, 3, 82, '#1f2937'); // cloth fold highlight
      rect(ctx, cx + 22, 344, 2, 82, '#090d16'); // cloth fold crease
      // Tiny ice-blue backstage crew badge pinned on lapel
      drawBevelPanel(ctx, cx + 11, 346, 12, 10, '#38bdf8', '#082f49', 2);
    }

    // 5. Towering Mahogany Bookshelves packed with Leather Spines & Archive Boxes (x = 964..1176)
    drawBevelPanel(ctx, 964, 120, 212, 394, '#4c2c1b', '#140a05', 4);
    drawBevelPanel(ctx, 956, 112, 228, 14, '#663b23', '#140a05', 2);
    const spineCols = ['#991b1b', '#1e3a8a', '#14532d', '#854d0e', '#581c87', '#0f766e', '#9a3412'];
    for (let row = 0; row < 5; row++) {
      const sy = 136 + row * 72;
      rect(ctx, 974, sy, 192, 60, '#24130b'); // dark shelf interior
      drawBevelPanel(ctx, 972, sy + 58, 196, 10, '#633922', '#140a05', 2);
      if (row === 1 || row === 3) {
        // Labeled Archive Boxes + Books
        for (let b = 0; b < 3; b++) {
          const bx = 980 + b * 60;
          drawBevelPanel(ctx, bx, sy + 14, 52, 44, '#d6c3a5', '#3d2817', 2);
          rect(ctx, bx + 10, sy + 24, 32, 12, '#fef9c3');
          rect(ctx, bx + 14, sy + 29, 24, 2, '#78350f');
          rect(ctx, bx + 18, sy + 44, 16, 4, '#54311e'); // finger pull slot
        }
      } else {
        // Packed multi-colored beveled leather book spines with gold bands
        let bx = 978;
        let idx = row * 11;
        while (bx < 1152) {
          const bw = 12 + (idx % 3) * 4;
          const bh = 42 + ((idx * 7) % 14);
          const col = spineCols[idx % spineCols.length];
          drawBevelPanel(ctx, bx, sy + 58 - bh, bw, bh, col, '#120805', 1);
          rect(ctx, bx + 2, sy + 58 - bh + 8, bw - 4, 2, '#fbbf24');
          rect(ctx, bx + 2, sy + 58 - 10, bw - 4, 2, '#fbbf24');
          bx += bw + 1;
          idx += 1;
        }
      }
    }

    // 6. Cluttered Oak Archive Desk + Brass Banker's Lamp + Hologram Film Projector
    // Aligned with Hotspot hs_midnight_projector_reel (logical 316,204 -> HiRes 632,408)
    drawWoodPlanksHiRes(ctx, 524, 420, 232, 94, '#593420', '#160b05', true, 18, 223);
    drawBevelPanel(ctx, 514, 406, 252, 16, '#754429', '#160b05', 3);
    // Desk front drawer panels & gleaming brass handles
    drawBevelPanel(ctx, 536, 434, 66, 30, '#4a2a19', '#1f1008', 2);
    rect(ctx, 560, 446, 18, 5, '#fbbf24');
    drawBevelPanel(ctx, 678, 434, 66, 30, '#4a2a19', '#1f1008', 2);
    rect(ctx, 702, 446, 18, 5, '#fbbf24');

    // Classic Emerald-Glass Brass Banker's Lamp on left of desk
    drawBevelPanel(ctx, 536, 396, 26, 10, '#b88d42', '#261705', 2);
    rect(ctx, 547, 362, 5, 36, '#d4a654');
    drawBevelPanel(ctx, 528, 348, 44, 18, '#059669', '#064e3b', 2);
    rect(ctx, 534, 352, 32, 5, '#34d399');
    rect(ctx, 534, 364, 32, 5, '#fef08a');
    drawLayeredPixelGlow(ctx, 550, 384, 98, 76, 251, 191, 36, 0.3, 4);

    // Open Archive Logbook, Brass Keys & Magnifying Glass on desk top
    drawBevelPanel(ctx, 578, 394, 40, 12, '#fef3c7', '#78350f', 2);
    rect(ctx, 597, 396, 2, 8, '#92400e');
    // Magnifying glass glinting
    fillPixelEllipse(ctx, 728, 398, 7, 6, '#38bdf8');
    fillPixelEllipse(ctx, 728, 398, 4, 3, '#e0f2fe');
    drawPixelLine(ctx, 734, 402, 744, 406, '#b88d42', 3);
    // Brass key ring
    drawPixelArc(ctx, 712, 400, 4, 4, 0, Math.PI * 2, '#fbbf24', 2, 12);

    // Antique Brass Hologram Film Projector + Animated Spinning Spoked Reels!
    drawBevelPanel(ctx, 628, 374, 56, 34, '#b88d42', '#241605', 3);
    rect(ctx, 636, 382, 32, 16, '#855f23');
    for (let v = 0; v < 4; v++) rect(ctx, 640 + v * 7, 385, 3, 10, '#241605');
    // Glowing cyan projector lens barrel
    drawBevelPanel(ctx, 682, 378, 18, 18, '#334155', '#090d16', 2);
    rect(ctx, 694, 381, 8, 12, '#38bdf8');
    rect(ctx, 696, 383, 4, 8, '#e0f2fe');

    const reelAngle = t * (state.projectorLit ? 5.6 : 1.3);
    for (const rcx of [638, 672]) {
      fillPixelEllipse(ctx, rcx, 358, 16, 16, '#241605');
      fillPixelEllipse(ctx, rcx, 358, 14, 14, '#d97706');
      fillPixelEllipse(ctx, rcx, 358, 9, 9, '#1e293b');
      for (let sp = 0; sp < 3; sp++) {
        const a = reelAngle + (sp * Math.PI * 2) / 3;
        drawPixelLine(ctx, rcx, 358, rcx + Math.cos(a) * 11, 358 + Math.sin(a) * 11, '#fde047', 2);
      }
      fillPixelEllipse(ctx, rcx, 358, 3, 3, '#fef9c3');
    }

    // Shimmering Starlight Whale Hologram Beam when active or in finale!
    if (state.projectorLit || state.stageCue === 'projector_beam' || state.stageCue === 'dawn_opening') {
      const pulse = 0.86 + 0.14 * Math.sin(t * 4.8);
      drawLightCone(ctx, 700, 386, 18, 224, 204, 125, 211, 252, 0.24 * pulse, 164);
      const hx = 828 + Math.round(Math.sin(t * 2) * 12);
      const hy = 308 + Math.round(Math.cos(t * 2.4) * 8);
      drawLayeredPixelGlow(ctx, hx, hy, 72, 34, 56, 189, 248, 0.32 * pulse, 4);
      fillPixelEllipse(ctx, hx, hy, 40, 14, 'rgba(186,230,253,0.78)');
      fillPixelEllipse(ctx, hx + 12, hy + 4, 24, 8, 'rgba(240,249,255,0.84)');
      // Mini hologram tail fluke
      rect(ctx, hx - 52, hy - 10, 14, 20, 'rgba(125,211,252,0.75)');
      rect(ctx, hx + 26, hy - 2, 4, 4, '#ffffff');
    }

    // 7. Beveled Hardwood Floorboards & Ornate Woven Burgundy-and-Gold Pixel Carpet!
    drawBevelPanel(ctx, 0, 512, HIRES_W, 10, '#4c2c1b', '#140a05', 2);
    drawWoodPlanksHiRes(ctx, 0, 522, HIRES_W, 114, '#472a1c', '#180c06', false, 18, 241);

    // Woven Burgundy-and-Gold Archive Carpet (x = 248..1032, y = 532..608)
    // Gold fringes on left & right edges
    for (let fy = 536; fy <= 602; fy += 6) {
      rect(ctx, 236, fy, 12, 3, '#eab308');
      rect(ctx, 1032, fy, 12, 3, '#eab308');
    }
    drawBevelPanel(ctx, 248, 532, 784, 76, '#6b1224', '#2b0710', 3);
    rect(ctx, 258, 540, 764, 60, '#881337');
    // Woven antique-gold border lines
    rect(ctx, 264, 544, 752, 4, '#eab308');
    rect(ctx, 264, 592, 752, 4, '#eab308');
    rect(ctx, 264, 544, 4, 52, '#eab308');
    rect(ctx, 1012, 544, 4, 52, '#eab308');
    // Geometric diamond gold medallions across carpet center
    for (let mx = 324; mx <= 956; mx += 78) {
      fillPixelEllipse(ctx, mx, 570, 18, 12, '#be123c');
      fillPixelEllipse(ctx, mx, 570, 10, 6, '#fbbf24');
      fillPixelEllipse(ctx, mx, 570, 4, 3, '#fef08a');
    }

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// 7. Unified Town-Grade 72×96 NPC Renderer, Crisp Emotes & Non-Overlapping Tags
// ============================================================================

function drawZooActorSprite(
  ctx: CanvasRenderingContext2D,
  actor: ZooRenderActor,
  state: ZooRenderState,
  timeMs: number,
  floorDeltaY = 0
): void {
  const spriteId = ZOO_SPECIES_TO_SPRITE[actor.species];
  const seed = actor.id.length * 1.7 + actor.name.charCodeAt(0) * 0.03;
  const vx = actor.vx ?? 0;
  const isWalking = actor.walking || Math.abs(vx) > 12;
  const walkBob = isWalking ? Math.abs(Math.sin(state.time * 12 + seed)) * 3.0 : 0;
  const drawY = Math.round(actor.y + floorDeltaY - actor.hopOffset - walkBob);

  const staffHsId = `hs_talk_${actor.id}`;
  const highlight =
    state.hoveredHotspotId === staffHsId ||
    (Boolean(state.showHints) && state.nearbyHotspotId === staffHsId);

  drawMysteryCastSprite(ctx, spriteId, actor.x, drawY, {
    timeMs,
    facing: actor.facing,
    speaking: Boolean(actor.isSpeaking),
    highlight,
    scale: 1.5,
    bobPhase: seed,
  });
}

function drawZooEmoteBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  emote: StoryEmoteId,
  time: number
): void {
  if (!emote || emote === 'none') return;
  const bob = Math.round(Math.sin(time * 5.2 + cx * 0.04) * 2);
  const bx = Math.round(cx - 9);
  const by = Math.max(40, Math.round(topY + bob));

  drawSteppedPill(ctx, bx, by, 18, 15, 'rgba(12, 18, 38, 0.94)', '#38bdf8', 'rgba(186, 230, 253, 0.7)');
  // Tiny downward speech tail
  rect(ctx, Math.round(cx - 1), by + 15, 3, 2, '#38bdf8');
  rect(ctx, Math.round(cx), by + 17, 1, 1, '#38bdf8');

  if (emote === 'sparkle') {
    rect(ctx, bx + 8, by + 3, 2, 9, '#fde047');
    rect(ctx, bx + 5, by + 6, 8, 2, '#fde047');
    rect(ctx, bx + 8, by + 6, 2, 2, '#ffffff');
  } else if (emote === 'music') {
    rect(ctx, bx + 7, by + 4, 2, 7, '#7dd3fc');
    rect(ctx, bx + 11, by + 3, 2, 7, '#7dd3fc');
    rect(ctx, bx + 7, by + 3, 6, 2, '#bae6fd');
    rect(ctx, bx + 5, by + 10, 3, 2, '#38bdf8');
    rect(ctx, bx + 9, by + 9, 3, 2, '#38bdf8');
  } else if (emote === 'sweat') {
    rect(ctx, bx + 8, by + 3, 2, 3, '#7dd3fc');
    rect(ctx, bx + 7, by + 6, 4, 4, '#38bdf8');
    rect(ctx, bx + 8, by + 10, 2, 2, '#0284c7');
    px(ctx, bx + 8, by + 7, '#ffffff');
  } else if (emote === 'idea') {
    rect(ctx, bx + 7, by + 3, 4, 5, '#fef08a');
    rect(ctx, bx + 6, by + 4, 6, 3, '#fde047');
    rect(ctx, bx + 8, by + 9, 2, 2, '#94a3b8');
  } else if (emote === 'shock') {
    rect(ctx, bx + 8, by + 3, 2, 6, '#fb7185');
    rect(ctx, bx + 8, by + 10, 2, 2, '#fda4af');
  } else if (emote === 'anger') {
    rect(ctx, bx + 6, by + 4, 2, 2, '#f43f5e');
    rect(ctx, bx + 10, by + 4, 2, 2, '#f43f5e');
    rect(ctx, bx + 8, by + 6, 2, 2, '#fb7185');
    rect(ctx, bx + 6, by + 8, 2, 2, '#f43f5e');
    rect(ctx, bx + 10, by + 8, 2, 2, '#f43f5e');
  } else {
    rect(ctx, bx + 7, by + 5, 4, 4, '#fb7185');
  }
}

function drawZooActorOverlays(
  ctx: CanvasRenderingContext2D,
  state: ZooRenderState,
  floorDeltaY = 0
): void {
  if (!state.actors.length) return;

  ctx.save();
  try {
    ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';

    // Compute compact non-overlapping nameplate positions sorted left-to-right
    const items = state.actors
      .map((actor) => {
        const tw = Math.ceil(ctx.measureText(actor.name).width);
        const pillW = Math.max(30, tw + (actor.isSpeaking ? 16 : 12));
        const idealX = Math.max(6, Math.min(ZOO_W - pillW - 6, Math.round(actor.x - pillW / 2)));
        return { actor, pillW, x: idealX };
      })
      .sort((a, b) => a.x - b.x);

    // Gently resolve any horizontal collisions between adjacent nameplates (e.g. 5-cast finale)
    for (let i = 1; i < items.length; i++) {
      const prev = items[i - 1];
      const cur = items[i];
      const minX = prev.x + prev.pillW + 4;
      if (cur.x < minX) {
        cur.x = Math.min(ZOO_W - cur.pillW - 6, minX);
      }
    }

    for (const item of items) {
      const { actor, pillW, x: pillX } = item;
      const speaking = Boolean(actor.isSpeaking);
      const pillH = 13;
      const ay = actor.y + floorDeltaY;
      const pillY = Math.min(ZOO_H - 18, Math.round(ay) + 6);

      // 1. Crisp Emote Bubble cleanly above HD-256 sprite crown
      if (actor.emote && actor.emote !== 'none') {
        const emoteTopY = Math.max(16, Math.round(ay - 98 - actor.hopOffset));
        const ex = actor.x + (speaking ? 18 : 0);
        drawZooEmoteBubble(ctx, ex, emoteTopY, actor.emote, state.time);
      }

      // 2. Compact Stepped Nameplate Pill below feet
      drawSteppedPill(
        ctx,
        pillX,
        pillY,
        pillW,
        pillH,
        speaking ? 'rgba(20, 28, 56, 0.95)' : 'rgba(10, 16, 34, 0.88)',
        speaking ? '#fbbf24' : '#38bdf8',
        speaking ? 'rgba(254, 240, 138, 0.78)' : 'rgba(125, 211, 252, 0.5)'
      );
      if (speaking) {
        const pip = Math.sin(state.time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
        rect(ctx, pillX + 3, pillY + 6, 2, 2, pip);
        rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, pip);
      }
      ctx.fillStyle = speaking ? '#fef08a' : '#e0f2fe';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(actor.name, pillX + Math.floor(pillW / 2), pillY + 7);
    }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 8. Gate Indicators, Hotspots, Walk Ripple, Atmosphere & Dawn Rays
// ============================================================================

function drawZoneGates(
  ctx: CanvasRenderingContext2D,
  state: ZooRenderState,
  isHd = false
): void {
  const t = state.time;
  for (const gate of state.gates) {
    const isLeft = gate.side === 'left';
    const gx = isLeft ? 8 : ZOO_W - 44;
    const gy = 152;
    const gw = 36;
    const gh = 116;

    if (!isHd) {
      bevelRect(ctx, gx - 2, gy - 4, gw + 4, gh + 4, '#24344d', '#090f1d');
      bevelRect(ctx, gx, gy, gw, gh, gate.locked ? '#1e293b' : '#132238', '#070b14');
      for (let bx = gx + 7; bx < gx + gw - 4; bx += 7) {
        rect(ctx, bx, gy + 8, 2, gh - 16, gate.highlight ? '#34d399' : '#475569');
      }
    }

    const pulse = 0.72 + 0.28 * Math.sin(t * 3.8 + (isLeft ? 0 : 1.7));
    drawLayeredGlow(
      ctx,
      gx + gw / 2,
      gy + 34,
      24,
      36,
      gate.locked ? 148 : gate.highlight ? 52 : 56,
      gate.locked ? 163 : gate.highlight ? 211 : 189,
      gate.locked ? 184 : gate.highlight ? 153 : 248,
      (gate.highlight ? 0.3 : 0.16) * pulse,
      3
    );

    const arrow = gate.locked
      ? `[锁] ${gate.label}`
      : isLeft
        ? `← ${gate.label}`
        : `${gate.label} →`;
    ctx.save();
    try {
      ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(arrow).width);
      const pw = Math.max(58, Math.min(124, tw + 12));
      const ph = 15;
      const px0 = isLeft ? 8 : ZOO_W - pw - 8;
      const py0 = gy - 24;
      drawSteppedPill(
        ctx,
        px0,
        py0,
        pw,
        ph,
        'rgba(10, 18, 36, 0.90)',
        gate.locked ? '#64748b' : gate.highlight ? '#34d399' : '#38bdf8',
        gate.highlight ? 'rgba(167, 243, 208, 0.65)' : 'rgba(186, 230, 253, 0.5)'
      );
      ctx.fillStyle = gate.locked ? '#94a3b8' : gate.highlight ? '#a7f3d0' : '#e0f2fe';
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
  floorY = ZOO_FLOOR_Y
): void {
  const pulse = (((time * 1.8) % 1) + 1) % 1;
  const rx = Math.max(1, Math.round(7 + pulse * 14));
  const ry = Math.max(1, Math.round(3 + pulse * 5));
  const alpha = (1 - pulse) * 0.72;
  ctx.save();
  try {
    ctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(Math.round(targetX), floorY + 1, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    rect(ctx, Math.round(targetX) - 2, floorY, 4, 2, '#e0f2fe');
  } finally {
    ctx.restore();
  }
}

function drawSteppedCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  arm = 7,
  pad = 2
): void {
  const x1 = Math.round(x - pad);
  const y1 = Math.round(y - pad);
  const x2 = Math.round(x + w + pad);
  const y2 = Math.round(y + h + pad);
  const a = Math.min(arm, Math.max(4, Math.floor(Math.min(w, h) * 0.4)));
  ctx.fillStyle = color;
  // Top-left stepped pixel corner
  ctx.fillRect(x1, y1, a, 2);
  ctx.fillRect(x1, y1, 2, a);
  ctx.fillRect(x1 + 2, y1 + 2, 1, 1);
  // Top-right stepped pixel corner
  ctx.fillRect(x2 - a, y1, a, 2);
  ctx.fillRect(x2 - 2, y1, 2, a);
  ctx.fillRect(x2 - 3, y1 + 2, 1, 1);
  // Bottom-left stepped pixel corner
  ctx.fillRect(x1, y2 - 2, a, 2);
  ctx.fillRect(x1, y2 - a, 2, a);
  ctx.fillRect(x1 + 2, y2 - 3, 1, 1);
  // Bottom-right stepped pixel corner
  ctx.fillRect(x2 - a, y2 - 2, a, 2);
  ctx.fillRect(x2 - 2, y2 - a, 2, a);
  ctx.fillRect(x2 - 3, y2 - 3, 1, 1);
}

function drawHotspotsAndBeacons(ctx: CanvasRenderingContext2D, state: ZooRenderState): void {
  // Default-hidden hint boxes: pure uncluttered 1280×720 pixel art unless 提示框 is toggled ON!
  if (!state.showHints || !state.hotspots.length) return;
  const t = state.time;

  // Track placed hint pill boxes so ZERO hotspot/mechanism/taboo pills can ever collide horizontally or vertically
  const placedPills: { x: number; y: number; w: number; h: number }[] = [];
  const placeNonOverlappingPill = (
    rawX: number,
    rawY: number,
    pw: number,
    ph: number,
    preferBelow = false
  ): { x: number; y: number } => {
    const x = Math.max(8, Math.min(ZOO_W - pw - 8, Math.round(rawX)));
    let y = Math.max(34, Math.min(ZOO_H - 36, Math.round(rawY)));
    const hasCollision = (cx0: number, cy0: number) =>
      placedPills.some(
        (p) =>
          cx0 < p.x + p.w + 4 &&
          cx0 + pw + 4 > p.x &&
          cy0 < p.y + p.h + 4 &&
          cy0 + ph + 4 > p.y
      );
    if (hasCollision(x, y)) {
      const step = ph + 4;
      const offsets = preferBelow
        ? [step, -step, step * 2, -step * 2, -step * 3]
        : [-step, step, -step * 2, step * 2, -step * 3];
      for (const dy of offsets) {
        const candY = Math.max(30, Math.min(ZOO_H - 34, y + dy));
        if (!hasCollision(x, candY)) {
          y = candY;
          break;
        }
      }
    }
    placedPills.push({ x, y, w: pw, h: ph });
    return { x, y };
  };

  ctx.save();
  try {
    for (const hs of state.hotspots) {
      const isNearby = state.nearbyHotspotId === hs.id;
      const isHovered = state.hoveredHotspotId === hs.id;
      const active = isNearby || isHovered;
      const cx = Math.round(hs.x + hs.w / 2);
      const pulse = 0.68 + 0.32 * Math.sin(t * 4.4 + hs.x * 0.05);
      const isStaff = hs.kind === 'staff';

      // Subtle interior tint + crisp stepped corner brackets tightly framing exact sprite rect
      if (!hs.completed) {
        ctx.fillStyle = isStaff
          ? active
            ? 'rgba(56, 189, 248, 0.14)'
            : 'rgba(56, 189, 248, 0.05)'
          : active
            ? 'rgba(251, 191, 36, 0.16)'
            : 'rgba(251, 191, 36, 0.06)';
        ctx.fillRect(Math.round(hs.x), Math.round(hs.y), Math.round(hs.w), Math.round(hs.h));

        const cornerCol = isStaff
          ? active
            ? '#bae6fd'
            : `rgba(56, 189, 248, ${(0.82 * pulse).toFixed(2)})`
          : active
            ? '#fef08a'
            : `rgba(251, 191, 36, ${(0.85 * pulse).toFixed(2)})`;
        drawSteppedCornerBrackets(ctx, hs.x, hs.y, hs.w, hs.h, cornerCol, active ? 8 : 6, active ? 3 : 2);

        const labelText = `${hs.emoji} ${hs.label}`;
        ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
        const tw = Math.ceil(ctx.measureText(labelText).width);
        const pw = Math.max(54, Math.min(172, tw + 14));
        const ph = 16;
        const { x: pillX, y: pillY } = placeNonOverlappingPill(
          Math.round(cx - pw / 2),
          Math.round(hs.y - ph - 6),
          pw,
          ph,
          false
        );
        drawSteppedPill(
          ctx,
          pillX,
          pillY,
          pw,
          ph,
          active ? 'rgba(15, 24, 52, 0.95)' : 'rgba(10, 16, 34, 0.88)',
          isStaff ? (active ? '#7dd3fc' : '#0284c7') : active ? '#fde047' : '#d97706',
          isStaff ? 'rgba(186, 230, 253, 0.65)' : 'rgba(254, 240, 138, 0.65)'
        );
        ctx.fillStyle = isStaff ? '#e0f2fe' : '#fef9c3';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, pillX + Math.floor(pw / 2), pillY + 8);
      } else {
        drawSteppedCornerBrackets(
          ctx,
          hs.x,
          hs.y,
          hs.w,
          hs.h,
          active ? '#6ee7b7' : 'rgba(52, 211, 153, 0.65)',
          5,
          2
        );
        const labelText = `✓ ${hs.label}`;
        ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
        const tw = Math.ceil(ctx.measureText(labelText).width);
        const pw = Math.max(54, Math.min(172, tw + 14));
        const ph = 16;
        const { x: pillX, y: pillY } = placeNonOverlappingPill(
          Math.round(cx - pw / 2),
          Math.round(hs.y - ph - 6),
          pw,
          ph,
          false
        );
        drawSteppedPill(
          ctx,
          pillX,
          pillY,
          pw,
          ph,
          'rgba(8, 32, 26, 0.90)',
          '#34d399',
          'rgba(167, 243, 208, 0.55)'
        );
        ctx.fillStyle = '#a7f3d0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, pillX + Math.floor(pw / 2), pillY + 8);
      }
    }

    // Interactive Physical Mechanism & Taboo Trap Hint Brackets (only when 提示框 is ON!)
    const mechList: {
      id: string;
      rect: ZooRect;
      label: string;
      engaged: boolean;
      danger?: boolean;
      labelBelow?: boolean;
      labelOffsetX?: number;
      labelOffsetY?: number;
    }[] = [];
    if (state.zoneId === 'whale_aquarium') {
      const engaged = (state.sonarBreakerPulled ?? 0) > 0.5;
      mechList.push({
        id: 'mech_sonar_breaker',
        rect: ZOO_MECHANISM_RECTS.sonar_breaker,
        label: engaged ? '✓ 声呐总闸已合' : '◆ 拉下声呐总闸',
        engaged,
        // Place cleanly below the bronze breaker box so it NEVER overlaps 询问 · 蔚蓝 or 深海声呐黑匣子!
        labelBelow: true,
        labelOffsetX: -4,
      });
      if (!state.whaleSonarSolved) {
        mechList.push({
          id: 'taboo_whale_valve',
          rect: ZOO_TABOO_TRAP_RECTS.whale_pressure_valve,
          label: '▲ 紧急泄压阀(禁忌)',
          engaged: false,
          danger: true,
          // Stagger slightly up-left so it never crowds 深海声呐黑匣子
          labelOffsetX: -14,
          labelOffsetY: -22,
        });
      }
    } else if (state.zoneId === 'lion_statue_square') {
      const engaged = (state.lionPedestalSlide ?? 0) > 0.35;
      mechList.push({
        id: 'mech_lion_paw_switch',
        rect: engaged
          ? ZOO_MECHANISM_RECTS.lion_paw_switch_open
          : ZOO_MECHANISM_RECTS.lion_paw_switch_closed,
        label: engaged ? '✓ 石座暗屉已开' : '◆ 转动石爪暗钮',
        engaged,
        labelBelow: true,
      });
      if (!state.staffRoomUnlocked) {
        mechList.push({
          id: 'taboo_black_cloak_door',
          rect: ZOO_TABOO_TRAP_RECTS.black_cloak_door,
          label: '▲ 黑衣员工铁门(禁忌)',
          engaged: false,
          danger: true,
        });
      }
    }

    for (const mech of mechList) {
      const mHovered = state.hoveredHotspotId === mech.id;
      const mPulse = 0.72 + 0.28 * Math.sin(t * 4.8);
      ctx.fillStyle = mech.danger
        ? mHovered
          ? 'rgba(239, 68, 68, 0.22)'
          : 'rgba(239, 68, 68, 0.09)'
        : mech.engaged
          ? 'rgba(52, 211, 153, 0.10)'
          : mHovered
            ? 'rgba(56, 189, 248, 0.18)'
            : 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(mech.rect.x, mech.rect.y, mech.rect.w, mech.rect.h);
      drawSteppedCornerBrackets(
        ctx,
        mech.rect.x,
        mech.rect.y,
        mech.rect.w,
        mech.rect.h,
        mech.danger
          ? mHovered
            ? '#fecaca'
            : `rgba(239, 68, 68, ${(0.92 * mPulse).toFixed(2)})`
          : mech.engaged
            ? '#6ee7b7'
            : mHovered
              ? '#fef08a'
              : `rgba(125, 211, 252, ${(0.88 * mPulse).toFixed(2)})`,
        mHovered ? 7 : 6,
        mHovered ? 3 : 2
      );
      ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(mech.label).width);
      const pw = Math.max(58, Math.min(168, tw + 14));
      const ph = 16;
      const mcx = Math.round(mech.rect.x + mech.rect.w / 2) + (mech.labelOffsetX ?? 0);
      const baseY =
        (mech.labelBelow
          ? Math.min(ZOO_H - 36, mech.rect.y + mech.rect.h + 5)
          : Math.max(40, mech.rect.y - ph - 6)) + (mech.labelOffsetY ?? 0);
      const { x: pillX, y: pillY } = placeNonOverlappingPill(
        Math.round(mcx - pw / 2),
        baseY,
        pw,
        ph,
        Boolean(mech.labelBelow)
      );
      drawSteppedPill(
        ctx,
        pillX,
        pillY,
        pw,
        ph,
        mech.danger
          ? 'rgba(42, 8, 14, 0.94)'
          : mech.engaged
            ? 'rgba(8, 32, 26, 0.92)'
            : 'rgba(8, 22, 44, 0.92)',
        mech.danger
          ? mHovered
            ? '#fca5a5'
            : '#ef4444'
          : mech.engaged
            ? '#34d399'
            : mHovered
              ? '#fde047'
              : '#38bdf8',
        mech.danger
          ? 'rgba(254, 202, 202, 0.65)'
          : mech.engaged
            ? 'rgba(167, 243, 208, 0.6)'
            : 'rgba(186, 230, 253, 0.65)'
      );
      ctx.fillStyle = mech.danger ? '#fecaca' : mech.engaged ? '#a7f3d0' : '#e0f2fe';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(mech.label, pillX + Math.floor(pw / 2), pillY + 8);
    }

  } finally {
    ctx.restore();
  }
}

function drawPlayerNameplate(
  ctx: CanvasRenderingContext2D,
  state: ZooRenderState,
  floorY = ZOO_FLOOR_Y
): void {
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
    const pillX = Math.max(6, Math.min(ZOO_W - pillW - 6, Math.round(cx - pillW / 2)));
    // Keep player nameplate clear of bottom ~44px touch-control safe band; flip cleanly above head when floor is low
    const safeBottomY = 316;
    const overlapsNpc = state.actors.some((a) => Math.abs(a.x - state.playerX) < pillW * 0.68);
    const belowFeetY = overlapsNpc ? floorY + 21 : floorY + 6;
    const pillY =
      floorY >= 304 || belowFeetY + pillH > safeBottomY
        ? Math.max(16, Math.round(floorY - state.playerHopY - 80 - pillH))
        : Math.min(ZOO_H - 16, belowFeetY);

    drawSteppedPill(
      ctx,
      pillX,
      pillY,
      pillW,
      pillH,
      speaking ? 'rgba(18, 26, 52, 0.94)' : 'rgba(12, 16, 34, 0.85)',
      speaking ? '#fbbf24' : '#38bdf8',
      speaking ? 'rgba(254, 240, 138, 0.75)' : 'rgba(125, 211, 252, 0.45)'
    );
    if (speaking) {
      const pip = Math.sin(state.time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
      rect(ctx, pillX + 3, pillY + 6, 2, 2, pip);
      rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, pip);
    }
    ctx.fillStyle = speaking ? '#fef08a' : '#e0f2fe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + Math.floor(pillW / 2), pillY + 7);
  } finally {
    ctx.restore();
  }
}

function drawZooAtmosphere(
  ctx: CanvasRenderingContext2D,
  state: ZooRenderState,
  floorY = ZOO_FLOOR_Y
): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);
  const floorDeltaY = floorY - ZOO_FLOOR_Y;

  const horrorAmt = clamp01(state.horrorIntensity ?? 0);
  let darkAlpha =
    state.zoneId === 'staff_archive'
      ? 0.06 + 0.04 * horrorAmt
      : state.zoneId === 'whale_aquarium'
        ? 0.09 + 0.08 * horrorAmt
        : 0.09 + 0.12 * horrorAmt;
  if (state.stageCue === 'dawn_opening') darkAlpha *= 0.12;
  darkAlpha *= 1 - dawn * 0.92;

  const maskCanvas = getZooMaskCanvas();
  if (maskCanvas && darkAlpha > 0.03) {
    const mCtx = maskCanvas.getContext('2d');
    if (mCtx) {
      mCtx.clearRect(0, 0, ZOO_W, ZOO_H);
      mCtx.globalCompositeOperation = 'source-over';
      mCtx.fillStyle = `rgba(6, 12, 28, ${darkAlpha.toFixed(3)})`;
      mCtx.fillRect(0, 0, ZOO_W, ZOO_H);

      mCtx.globalCompositeOperation = 'destination-out';
      const py = floorY - 26 - state.playerHopY;
      drawLayeredGlow(mCtx, state.playerX, py, 96, 80, 0, 0, 0, 0.92, 4);
      for (const actor of state.actors) {
        drawLayeredGlow(
          mCtx,
          actor.x,
          actor.y + floorDeltaY - 28,
          actor.isSpeaking ? 76 : 56,
          actor.isSpeaking ? 64 : 48,
          0,
          0,
          0,
          actor.isSpeaking ? 0.9 : 0.68,
          3
        );
      }
      if (state.zoneId === 'whale_aquarium') {
        drawLayeredGlow(mCtx, 320, 140, 276, 114, 0, 0, 0, 0.8, 3);
      } else if (state.zoneId === 'gate_plaza') {
        drawLayeredGlow(mCtx, 268, 128, 148, 92, 0, 0, 0, 0.8, 3);
      } else if (state.zoneId === 'lion_statue_square') {
        if ((state.lionPedestalSlide ?? 0) > 0.05) {
          drawLayeredGlow(mCtx, 286, 232, 74, 52, 0, 0, 0, 0.85 * clamp01(state.lionPedestalSlide ?? 0), 3);
        }
        const lift = clamp01(state.archiveGateLift ?? (state.staffRoomUnlocked ? 1 : 0));
        if (lift > 0.05) {
          drawLayeredGlow(mCtx, 558, 224, 134, 96, 0, 0, 0, 0.92 * lift, 4);
        }
      }
      mCtx.globalCompositeOperation = 'source-over';
      if (maskCanvas.width > 0 && maskCanvas.height > 0) {
        ctx.drawImage(maskCanvas, 0, 0);
      }
    }
  }

  // Stage cues (zero blur!)
  if (state.stageCue === 'clover_breeze') {
    for (let i = 0; i < 16; i++) {
      const lx = ((i * 47 + t * 52) % (ZOO_W + 40)) - 20;
      const ly = 108 + Math.sin(t * 2.5 + i) * 58 + (i % 4) * 18;
      ctx.fillStyle = 'rgba(110, 231, 183, 0.62)';
      ctx.fillRect(Math.round(lx), Math.round(ly), 4, 2);
      ctx.fillStyle = 'rgba(167, 243, 208, 0.8)';
      ctx.fillRect(Math.round(lx + 1), Math.round(ly - 1), 2, 2);
    }
  } else if (state.stageCue === 'moon_chime') {
    const ring = (((t * 1.4) % 1) + 1) % 1;
    ctx.strokeStyle = `rgba(125, 211, 252, ${((1 - ring) * 0.58).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(320, 188, Math.max(1, 22 + ring * 68), 0, Math.PI * 2);
    ctx.stroke();
  }

  // 16+ Atmospheric Horror Grading Overlay (ZERO at peaceful Act 1 start; ramps with clues & explodes in Otherworld; fades to 0 at sunrise!)
  if (horrorAmt > 0.01) {
    renderHorrorAtmosphereOverlay(ctx, state.time, {
      dreadLevel: (1 - dawn) * 0.62 * horrorAmt,
      tint: 'abyss',
      enableFlicker: horrorAmt > 0.35,
    });
  }

  // Golden-Rose Sunrise Opening Rays (Finale!)
  const effectiveDawn = Math.max(dawn, state.stageCue === 'dawn_opening' ? 0.7 : 0);
  if (effectiveDawn > 0.02) {
    for (let ray = 0; ray < 5; ray++) {
      const shimmer = 0.82 + 0.18 * Math.sin(t * 2.1 + ray * 1.3);
      const rx = 86 + ray * 118;
      ctx.fillStyle = `rgba(255, 224, 152, ${(effectiveDawn * 0.18 * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(rx, 42);
      ctx.lineTo(rx + 64, 42);
      ctx.lineTo(rx - 28, 316);
      ctx.lineTo(rx - 98, 316);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = `rgba(255, 206, 148, ${(effectiveDawn * 0.12).toFixed(3)})`;
    ctx.fillRect(0, 0, ZOO_W, ZOO_H);

    for (let m = 0; m < 24; m++) {
      const mx = ((m * 47 + t * (9 + (m % 3) * 3)) % (ZOO_W - 40)) + 20;
      const my = (((m * 31 - t * 7) % 230) + 230) % 230 + 46;
      const tw = 0.45 + 0.55 * Math.sin(t * 3.6 + m * 2.2);
      ctx.fillStyle = `rgba(254, 240, 138, ${(effectiveDawn * 0.85 * tw).toFixed(2)})`;
      ctx.fillRect(Math.round(mx), Math.round(my), m % 4 === 0 ? 2 : 1, m % 4 === 0 ? 2 : 1);
    }
  }
}

function drawZooHorrorDetails(ctx: CanvasRenderingContext2D, state: ZooRenderState): void {
  const horrorAmt = clamp01(state.horrorIntensity ?? 0);
  const intensity = clamp01((1 - clamp01(state.dawnProgress)) * horrorAmt);
  if (intensity <= 0.02) return;
  const t = state.time;

  switch (state.zoneId) {
    case 'gate_plaza':
      renderHorrorSceneDetails(ctx, t, {
        intensity,
        bloodstains: [
          { x: 404, y: 256, scale: 1.15, drip: true },
          { x: 462, y: 252, scale: 1.0, drip: true },
        ],
        scratches: [
          { x: 468, y: 204, count: 4, len: 18 },
          { x: 526, y: 198, count: 3, len: 14 },
        ],
        shadowEyes: { x: 86, y: 204, color: '#ef4444' },
      });
      // Second staggered pair of eerie blinking white eyes peering out of the right dark topiary hedge
      renderHorrorSceneDetails(ctx, t + 4.3, {
        intensity,
        shadowEyes: { x: 416, y: 202, color: '#f8fafc' },
      });
      break;

    case 'rabbit_deer_lane':
      renderHorrorSceneDetails(ctx, t, {
        intensity,
        bloodstains: [{ x: 84, y: 246, scale: 1.05, drip: true }],
        scratches: [
          { x: 218, y: 170, count: 4, len: 16 },
          { x: 52, y: 214, count: 3, len: 14 },
        ],
        shadowEyes: { x: 576, y: 184, color: '#f8fafc' },
      });
      // Staggered red eyes peering from the dark woodland behind the left fence
      renderHorrorSceneDetails(ctx, t + 4.7, {
        intensity,
        shadowEyes: { x: 118, y: 182, color: '#ef4444' },
      });
      break;

    case 'whale_aquarium':
      renderHorrorSceneDetails(ctx, t, {
        intensity,
        bloodstains: [
          { x: 176, y: 234, scale: 1.4, drip: true },
          { x: 194, y: 248, scale: 1.15, drip: true },
          { x: 416, y: 236, scale: 1.05, drip: true },
        ],
        scratches: [
          { x: 158, y: 186, count: 4, len: 18 },
          { x: 418, y: 184, count: 3, len: 16 },
        ],
        shadowEyes: { x: 122, y: 148, color: '#ef4444' },
      });
      break;

    case 'lion_statue_square':
      renderHorrorSceneDetails(ctx, t, {
        intensity,
        bloodstains: [
          { x: 542, y: 248, scale: 1.35, drip: true },
          { x: 598, y: 252, scale: 1.15, drip: true },
          { x: 88, y: 246, scale: 1.3, drip: true },
        ],
        scratches: [
          { x: 540, y: 176, count: 4, len: 20 },
          { x: 600, y: 186, count: 3, len: 16 },
          { x: 112, y: 188, count: 4, len: 18 },
        ],
        shadowEyes: { x: 46, y: 174, color: '#ef4444' },
      });
      break;

    case 'staff_archive':
      renderHorrorSceneDetails(ctx, t, {
        intensity,
        bloodstains: [{ x: 118, y: 248, scale: 1.15, drip: true }],
        scratches: [
          { x: 64, y: 196, count: 4, len: 18 },
          { x: 464, y: 188, count: 3, len: 16 },
        ],
        cobwebs: [
          { corner: 'tl', size: 36 },
          { corner: 'tr', size: 38 },
        ],
        shadowEyes: { x: 422, y: 108, color: '#f8fafc' },
      });
      break;
  }
}

function buildZooPixelcorePreset(state: ZooRenderState): PixelcoreLightingPreset {
  const dawn = clamp01(state.dawnProgress);
  const nightScale = 1 - dawn * 0.85;
  const horrorAmt = clamp01(state.horrorIntensity ?? 0);
  const isOtherworld = Boolean(state.otherworldActive) || horrorAmt >= 0.62;

  const ambientRgb = isOtherworld ? '24, 8, 26' : '12, 16, 40';
  const ambientBase = isOtherworld ? 0.2 : state.zoneId === 'staff_archive' ? 0.12 : 0.14;
  const edgeVignetteRgb = isOtherworld ? '22, 6, 16' : '10, 9, 22';
  const edgeVignetteAlpha = isOtherworld ? 0.16 : 0.11;
  const framingColor = isOtherworld ? '#160814' : '#0d0b18';

  const lampWarmRgb = isOtherworld ? '248, 92, 74' : '255, 188, 96';
  const lampCoolRgb = isOtherworld ? '236, 72, 114' : '92, 214, 255';
  const lampFlicker = isOtherworld ? 0.2 : 0.08;
  const moonShaftRgb = isOtherworld
    ? '216, 74, 118'
    : dawn > 0.35
      ? '255, 222, 148'
      : '148, 206, 255';

  const crevices = [{ y: 256, thickness: 3, alpha: isOtherworld ? 0.4 : 0.34, rgb: '13, 11, 24' }];
  const gradeRgb = isOtherworld ? '126, 20, 44' : undefined;
  const gradeAlpha = isOtherworld ? 0.045 * nightScale : undefined;

  switch (state.zoneId) {
    case 'gate_plaza': {
      const pools: PixelcoreLightPool[] = [
        // Left & right wrought-iron gate lamps
        { x: 92, y: 141, radius: 74, rgb: lampWarmRgb, intensity: 0.23, aspect: 0.8, flicker: lampFlicker, seed: 1.1 },
        { x: 578, y: 141, radius: 72, rgb: lampCoolRgb, intensity: 0.21, aspect: 0.8, flicker: lampFlicker, seed: 1.7 },
        // Visitor rules board overhead brass lantern
        { x: 276, y: 132, radius: 68, rgb: lampWarmRgb, intensity: 0.2, aspect: 0.72, flicker: lampFlicker, seed: 2.3 },
        // Ticket booth glowing multi-pane window
        { x: 505, y: 195, radius: 66, rgb: isOtherworld ? '255, 118, 72' : '255, 196, 106', intensity: 0.22, aspect: 0.76, flicker: lampFlicker, seed: 2.9 },
      ];
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 124, y: 36, width: 66, slantX: 36, height: 242, rgb: moonShaftRgb, alpha: 0.09, floorLanding: true, motes: 6, seed: 1.4 },
        { x: 374, y: 36, width: 72, slantX: 30, height: 242, rgb: moonShaftRgb, alpha: 0.09, floorLanding: true, motes: 6, seed: 2.1 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 92, y: 278, width: 58, height: 12, rgb: lampWarmRgb, alpha: 0.15, seed: 1.2 },
        { x: 276, y: 276, width: 64, height: 12, rgb: lampWarmRgb, alpha: 0.14, seed: 1.8 },
        { x: 505, y: 278, width: 62, height: 12, rgb: lampWarmRgb, alpha: 0.15, seed: 2.5 },
        { x: 578, y: 278, width: 56, height: 12, rgb: lampCoolRgb, alpha: 0.15, seed: 3.1 },
      ];
      return {
        ambientRgb,
        ambientAlpha: ambientBase * nightScale,
        edgeVignetteRgb,
        edgeVignetteAlpha,
        pools,
        shafts,
        crevices,
        speculars,
        framing: 'gothic_iron',
        framingColor,
        gradeRgb,
        gradeAlpha,
      };
    }

    case 'rabbit_deer_lane': {
      const pools: PixelcoreLightPool[] = [
        // Park footpath wrought-iron lamps
        { x: 120, y: 141, radius: 74, rgb: lampCoolRgb, intensity: 0.21, aspect: 0.82, flicker: lampFlicker, seed: 4.1 },
        { x: 434, y: 141, radius: 76, rgb: lampWarmRgb, intensity: 0.23, aspect: 0.82, flicker: lampFlicker, seed: 4.5 },
        // Warm mushroom lanterns tucked along meadow fence
        { x: 148, y: 206, radius: 44, rgb: lampWarmRgb, intensity: 0.17, aspect: 0.72, flicker: lampFlicker, seed: 4.9 },
        { x: 318, y: 206, radius: 44, rgb: lampWarmRgb, intensity: 0.17, aspect: 0.72, flicker: lampFlicker, seed: 5.3 },
        { x: 491, y: 206, radius: 44, rgb: lampWarmRgb, intensity: 0.17, aspect: 0.72, flicker: lampFlicker, seed: 5.7 },
      ];
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 162, y: 34, width: 64, slantX: 34, height: 244, rgb: moonShaftRgb, alpha: 0.09, floorLanding: true, motes: 6, seed: 4.2 },
        { x: 446, y: 34, width: 64, slantX: 26, height: 244, rgb: moonShaftRgb, alpha: 0.09, floorLanding: true, motes: 6, seed: 4.8 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 120, y: 278, width: 58, height: 12, rgb: lampCoolRgb, alpha: 0.15, seed: 4.3 },
        { x: 344, y: 276, width: 54, height: 12, rgb: isOtherworld ? '248, 92, 74' : '110, 231, 183', alpha: 0.14, seed: 4.7 },
        { x: 434, y: 278, width: 64, height: 12, rgb: lampWarmRgb, alpha: 0.15, seed: 5.1 },
      ];
      return {
        ambientRgb,
        ambientAlpha: ambientBase * nightScale,
        edgeVignetteRgb,
        edgeVignetteAlpha,
        pools,
        shafts,
        crevices,
        speculars,
        framing: 'gothic_iron',
        framingColor,
        gradeRgb,
        gradeAlpha,
      };
    }

    case 'whale_aquarium': {
      const breakerP = clamp01(state.sonarBreakerPulled ?? 0);
      const aquaRgb = '56, 232, 255';
      const shaftRgb = isOtherworld ? '104, 212, 255' : aquaRgb;
      const pools: PixelcoreLightPool[] = [
        // Panoramic bioluminescent deep-sea glass tank bounce pools
        { x: 180, y: 138, radius: 108, rgb: aquaRgb, intensity: 0.17 + breakerP * 0.06, aspect: 0.68, flicker: isOtherworld ? 0.14 : 0.04, seed: 6.1 },
        { x: 320, y: 132, radius: 124, rgb: aquaRgb, intensity: 0.19 + breakerP * 0.07, aspect: 0.64, flicker: isOtherworld ? 0.14 : 0.04, seed: 6.5 },
        { x: 468, y: 138, radius: 108, rgb: aquaRgb, intensity: 0.17 + breakerP * 0.06, aspect: 0.68, flicker: isOtherworld ? 0.14 : 0.04, seed: 6.9 },
        // Illuminated aquarium maintenance log console
        { x: 288, y: 204, radius: 60, rgb: aquaRgb, intensity: 0.21, aspect: 0.72, flicker: 0.06, seed: 7.2 },
        // Bronze sonar breaker status pool (crimson alert -> cyan-emerald live)
        {
          x: 380,
          y: 226,
          radius: 46,
          rgb: breakerP >= 0.5 ? '56, 232, 255' : '248, 86, 76',
          intensity: 0.18,
          aspect: 0.78,
          flicker: breakerP >= 0.5 ? 0.06 : 0.2,
          seed: 7.6,
        },
      ];
      if (isOtherworld || !state.whaleSonarSolved) {
        // Eerie crimson emergency pressure valve glow on left tank mullion
        pools.push({
          x: 176,
          y: 212,
          radius: isOtherworld ? 64 : 44,
          rgb: '248, 72, 72',
          intensity: isOtherworld ? 0.24 : 0.15,
          aspect: 0.82,
          flicker: 0.22,
          seed: 7.9,
        });
      }
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 106, y: 38, width: 64, slantX: 26, height: 242, rgb: shaftRgb, alpha: 0.13 + breakerP * 0.04, floorLanding: true, motes: 8, seed: 6.2 },
        { x: 284, y: 38, width: 74, slantX: 20, height: 242, rgb: shaftRgb, alpha: 0.14 + breakerP * 0.05, floorLanding: true, motes: 8, seed: 6.6 },
        { x: 460, y: 38, width: 64, slantX: 16, height: 242, rgb: shaftRgb, alpha: 0.13 + breakerP * 0.04, floorLanding: true, motes: 8, seed: 7.1 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 118, y: 274, width: 74, height: 16, rgb: aquaRgb, alpha: 0.2 + breakerP * 0.06, seed: 6.3 },
        { x: 232, y: 280, width: 84, height: 16, rgb: aquaRgb, alpha: 0.21 + breakerP * 0.06, seed: 6.7 },
        { x: 348, y: 276, width: 88, height: 16, rgb: aquaRgb, alpha: 0.22 + breakerP * 0.06, seed: 7.3 },
        { x: 462, y: 280, width: 78, height: 16, rgb: aquaRgb, alpha: 0.2 + breakerP * 0.06, seed: 7.7 },
        { x: 556, y: 274, width: 64, height: 14, rgb: isOtherworld ? '248, 88, 92' : aquaRgb, alpha: 0.18, seed: 8.1 },
      ];
      return {
        ambientRgb,
        ambientAlpha: ambientBase * nightScale,
        edgeVignetteRgb,
        edgeVignetteAlpha,
        pools,
        shafts,
        crevices: [
          { y: 256, thickness: 3, alpha: 0.36, rgb: '13, 11, 24' },
          { y: 36, thickness: 2, alpha: 0.24, rgb: '13, 11, 24' },
        ],
        speculars,
        framing: 'gothic_iron',
        framingColor,
        gradeRgb,
        gradeAlpha,
      };
    }

    case 'lion_statue_square': {
      const gateLift = clamp01(state.archiveGateLift ?? (state.staffRoomUnlocked ? 1 : 0));
      const pools: PixelcoreLightPool[] = [
        // Flanking wrought-iron plaza lamps
        { x: 194, y: 141, radius: 74, rgb: lampWarmRgb, intensity: 0.23, aspect: 0.8, flicker: lampFlicker, seed: 9.1 },
        { x: 442, y: 141, radius: 72, rgb: lampCoolRgb, intensity: 0.21, aspect: 0.8, flicker: lampFlicker, seed: 9.5 },
        // Moonlit white-lion fountain basin shimmer
        { x: 320, y: 211, radius: 78, rgb: isOtherworld ? '236, 78, 108' : '118, 214, 255', intensity: 0.19, aspect: 0.52, flicker: isOtherworld ? 0.16 : 0.05, seed: 9.9 },
      ];
      if (!state.staffRoomUnlocked || isOtherworld) {
        pools.push({
          x: 86,
          y: 196,
          radius: 54,
          rgb: '248, 76, 72',
          intensity: isOtherworld ? 0.24 : 0.14,
          aspect: 0.82,
          flicker: 0.2,
          seed: 10.3,
        });
      }
      if (gateLift > 0.05) {
        pools.push({
          x: 572,
          y: 210,
          radius: 76,
          rgb: '255, 192, 96',
          intensity: 0.24 * gateLift,
          aspect: 0.78,
          flicker: 0.08,
          seed: 10.7,
        });
      }
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 196, y: 36, width: 66, slantX: 28, height: 244, rgb: moonShaftRgb, alpha: 0.09, floorLanding: true, motes: 6, seed: 9.2 },
        { x: 318, y: 36, width: 72, slantX: 18, height: 244, rgb: moonShaftRgb, alpha: 0.1, floorLanding: true, motes: 6, seed: 9.6 },
        { x: 442, y: 36, width: 62, slantX: 24, height: 244, rgb: moonShaftRgb, alpha: 0.09, floorLanding: true, motes: 6, seed: 10.1 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 194, y: 278, width: 62, height: 12, rgb: lampWarmRgb, alpha: 0.15, seed: 9.3 },
        { x: 320, y: 276, width: 74, height: 14, rgb: isOtherworld ? '236, 86, 114' : '124, 218, 255', alpha: 0.17, seed: 9.7 },
        { x: 442, y: 278, width: 62, height: 12, rgb: lampCoolRgb, alpha: 0.15, seed: 10.2 },
      ];
      return {
        ambientRgb,
        ambientAlpha: ambientBase * nightScale,
        edgeVignetteRgb,
        edgeVignetteAlpha,
        pools,
        shafts,
        crevices,
        speculars,
        framing: 'gothic_iron',
        framingColor,
        gradeRgb,
        gradeAlpha,
      };
    }

    case 'staff_archive': {
      const pools: PixelcoreLightPool[] = [
        // Emerald-glass brass banker's lamp on oak archive desk
        { x: 275, y: 192, radius: 78, rgb: isOtherworld ? '255, 118, 72' : '255, 194, 98', intensity: 0.24, aspect: 0.74, flicker: isOtherworld ? 0.18 : 0.06, seed: 11.1 },
        { x: 318, y: 214, radius: 64, rgb: isOtherworld ? '248, 86, 82' : '255, 186, 92', intensity: 0.15, aspect: 0.56, flicker: lampFlicker, seed: 11.5 },
      ];
      if (state.projectorLit || state.stageCue === 'projector_beam' || state.stageCue === 'dawn_opening') {
        pools.push({
          x: 414,
          y: 154,
          radius: 86,
          rgb: '56, 232, 255',
          intensity: 0.24,
          aspect: 0.62,
          flicker: 0.08,
          seed: 11.9,
        });
      }
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 204, y: 50, width: 84, slantX: 28, height: 228, rgb: moonShaftRgb, alpha: dawn > 0.3 ? 0.14 : 0.1, floorLanding: true, motes: 6, seed: 11.2 },
        { x: 354, y: 50, width: 84, slantX: 24, height: 228, rgb: moonShaftRgb, alpha: dawn > 0.3 ? 0.14 : 0.1, floorLanding: true, motes: 6, seed: 11.6 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 102, y: 278, width: 54, height: 12, rgb: lampWarmRgb, alpha: 0.13, seed: 11.3 },
        { x: 275, y: 278, width: 68, height: 12, rgb: lampWarmRgb, alpha: 0.15, seed: 11.7 },
        { x: 536, y: 278, width: 54, height: 12, rgb: moonShaftRgb, alpha: 0.14, seed: 12.1 },
      ];
      return {
        ambientRgb,
        ambientAlpha: ambientBase * nightScale,
        edgeVignetteRgb,
        edgeVignetteAlpha,
        pools,
        shafts,
        crevices: [
          { y: 256, thickness: 3, alpha: 0.36, rgb: '13, 11, 24' },
          { y: 42, thickness: 2, alpha: 0.22, rgb: '13, 11, 24' },
        ],
        speculars,
        framing: 'gothic_iron',
        framingColor,
        gradeRgb,
        gradeAlpha,
      };
    }
  }
}

function drawForegroundCurb(ctx: CanvasRenderingContext2D, isHd = false): void {
  beginHiRes(ctx);
  try {
    if (isHd) {
      rect(ctx, 0, HIRES_H - 8, HIRES_W, 8, 'rgba(7, 11, 20, 0.72)');
      rect(ctx, 0, HIRES_H - 10, HIRES_W, 2, 'rgba(56, 189, 248, 0.28)');
      return;
    }
    rect(ctx, 0, 636, HIRES_W, 84, '#070b14');
    drawBevelPanel(ctx, 0, 634, HIRES_W, 10, '#1e293b', '#04070d', 2);
    rect(ctx, 0, 644, HIRES_W, 2, '#38bdf8');
    for (let cx = 24; cx < HIRES_W; cx += 64) {
      rect(ctx, cx, 636, 2, 6, '#334155');
    }
  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Independent Stateful Interactive Mechanisms Layer (Over HD Instance Backdrop)
// ============================================================================

function drawZooHdLiveMechanisms(
  ctx: CanvasRenderingContext2D,
  state: ZooRenderState
): void {
  const t = state.time;
  beginHiRes(ctx);
  try {

    switch (state.zoneId) {
      case 'gate_plaza': {
        // Warm & cool gate lamp flickers + ticket booth & rules board soft glow
        const pulse = 0.86 + 0.14 * Math.sin(t * 4.2);
        drawLayeredPixelGlow(ctx, 184, 282, 54 * pulse, 44 * pulse, 251, 191, 36, 0.24, 3);
        drawLayeredPixelGlow(ctx, 1156, 282, 52 * pulse, 44 * pulse, 56, 189, 248, 0.24, 3);
        drawLayeredPixelGlow(ctx, 552, 276, 48 * pulse, 34 * pulse, 253, 224, 128, 0.18, 3);
        break;
      }

      case 'rabbit_deer_lane': {
        // Park lamps, painted tampered zoo map signpost inside hs_altered_zoo_map (hi-res 348..452, 434..554), and glinting pinecone badge on right wooden bench (hi-res 930, 500)
        const pulse = 0.84 + 0.16 * Math.sin(t * 4.5);
        for (const mx of [126, 488, 840]) {
          drawLayeredPixelGlow(ctx, mx, 434, 34 * pulse, 26 * pulse, 251, 191, 36, 0.22, 3);
        }
        // Wooden park map signpost anchored into grass (exact 1:1 match to ZOO_PROP_RECTS.hs_altered_zoo_map)
        drawBevelPanel(ctx, 392, 514, 16, 48, '#5c3a21', '#140b05', 2);
        drawBevelPanel(ctx, 350, 436, 100, 82, '#6b4226', '#140b05', 3);
        rect(ctx, 360, 446, 80, 62, '#e2d4b7');
        rect(ctx, 368, 454, 24, 16, '#4d7c0f');
        rect(ctx, 404, 456, 26, 14, '#0369a1');
        rect(ctx, 396, 476, 36, 22, '#1e293b'); // blacked-out Zone 3 area!
        rect(ctx, 402, 482, 24, 10, '#ef4444');
        drawLayeredPixelGlow(ctx, 400, 476, 46 * pulse, 36 * pulse, 251, 191, 36, 0.22, 3);
        drawLayeredPixelGlow(ctx, 930, 500, 26 * pulse, 18 * pulse, 56, 189, 248, 0.34 * pulse, 3);
        break;
      }

      case 'whale_aquarium': {
        const breakerP = clamp01(state.sonarBreakerPulled ?? 0);
        const isLive = breakerP >= 0.5;
        // Rising bioluminescent bubbles inside glass tank
        for (let b = 0; b < 14; b++) {
          const bx = 96 + ((b * 83) % 1080) + Math.round(Math.sin(t * 2.1 + b) * 6);
          const by = 430 - Math.round((t * (28 + (b % 4) * 9) + b * 37) % 340);
          drawPixelArc(ctx, bx, by, b % 3 === 0 ? 5 : 3, b % 3 === 0 ? 5 : 3, 0, Math.PI * 2, 'rgba(186, 230, 253, 0.6)', 1, 12);
        }

        // Taboo Trap ①: Pulsing Crimson Emergency Pressure Valve on left tank pillar (hi-res 382, 430)
        {
          const vx = 382;
          const vy = 430;
          const trapArmed = !state.whaleSonarSolved;
          const vHover = state.hoveredHotspotId === 'taboo_whale_valve';
          const alarmPulse = 0.55 + 0.45 * Math.sin(t * 7.2);
          if (trapArmed) {
            drawLayeredPixelGlow(
              ctx,
              vx,
              vy,
              Math.round((vHover ? 44 : 34) * (0.88 + 0.14 * alarmPulse)),
              Math.round((vHover ? 44 : 34) * (0.88 + 0.14 * alarmPulse)),
              239,
              68,
              68,
              (vHover ? 0.46 : 0.3) * alarmPulse,
              4
            );
          }
          const rimCol = trapArmed ? (vHover ? '#f87171' : '#dc2626') : '#475569';
          drawPixelArc(ctx, vx, vy, 15, 15, 0, Math.PI * 2, rimCol, 4, 24);
          drawPixelLine(ctx, vx - 13, vy, vx + 13, vy, trapArmed ? '#991b1b' : '#334155', 4);
          drawPixelLine(ctx, vx, vy - 13, vx, vy + 13, trapArmed ? '#991b1b' : '#334155', 4);
          rect(ctx, vx - 3, vy - 31, 6, 4, trapArmed ? (alarmPulse > 0.52 ? '#ef4444' : '#7f1d1d') : '#10b981');
        }

        // Live Sonar Waveform Console strip fitted onto the real wooden lectern podium (hi-res 474..524, 492..504)
        rect(ctx, 474, 492, 50, 12, '#082f49');
        for (let bar = 0; bar < 7; bar++) {
          const bh = 3 + Math.round((0.5 + 0.5 * Math.sin(t * 5 + bar * 0.9)) * 7);
          rect(ctx, 478 + bar * 6, 503 - bh, 4, bh, '#38bdf8');
        }

        // Interactive Bronze Sonar Master Breaker Lever mounted on right tank pillar (hi-res bx=842, by=386)
        const bx = 842;
        const by = 386;
        const faultPulse = 0.55 + 0.45 * Math.sin(t * 8.0);
        drawBevelPanel(ctx, bx, by, 64, 114, '#5a3d1e', '#140c04', 3);
        drawBevelPanel(ctx, bx + 6, by + 8, 52, 98, '#293548', '#090d16', 2);
        // Fault / Live LED lamps
        rect(ctx, bx + 16, by + 14, 13, 6, isLive ? '#3f1014' : faultPulse > 0.55 ? '#ef4444' : '#991b1b');
        rect(ctx, bx + 35, by + 14, 13, 6, isLive ? '#10b981' : '#132329');
        if (isLive) {
          drawLayeredPixelGlow(ctx, bx + 41, by + 17, 28, 16, 52, 211, 153, 0.42 * breakerP, 3);
        } else {
          drawLayeredPixelGlow(ctx, bx + 22, by + 17, 24, 14, 239, 68, 68, 0.4 * faultPulse, 3);
        }
        // Pivoting Bronze Lever Arm (UP -52° -> DOWN +52°)
        const pivotX = bx + 32;
        const pivotY = by + 63;
        const swingRad = (-0.5 + breakerP) * (Math.PI * 0.62);
        const handleX = Math.round(pivotX + Math.cos(swingRad) * 8);
        const handleY = Math.round(pivotY + Math.sin(swingRad) * 30);
        drawPixelLine(ctx, pivotX, pivotY, handleX, handleY, '#b88d42', 6);
        drawBevelPanel(ctx, handleX - 21, handleY - 6, 42, 13, isLive ? '#0284c7' : '#b91c1c', '#090d16', 2);
        rect(ctx, handleX - 17, handleY - 3, 34, 3, isLive ? '#a7f3d0' : '#fca5a5');
        if (breakerP > 0.08) {
          drawLayeredPixelGlow(ctx, handleX, handleY, 48, 30, 56, 189, 248, 0.32 * breakerP, 3);
        }
        break;
      }

      case 'lion_statue_square': {
        // Taboo Trap ②: Chained Forbidden Employee Stone Arch Doorway warning pulse & slit eyes (hi-res 120..220, 300..540)
        const trapArmed = !state.staffRoomUnlocked;
        const dHover = state.hoveredHotspotId === 'taboo_black_cloak_door';
        const dreadPulse = 0.55 + 0.45 * Math.sin(t * 5.8);
        if (trapArmed) {
          drawLayeredPixelGlow(ctx, 170, 386, Math.round((dHover ? 64 : 48) * (0.9 + 0.12 * dreadPulse)), 32, 239, 68, 68, (dHover ? 0.38 : 0.22) * dreadPulse, 3);
          if (t % 6.5 > 2.2 && t % 6.5 < 4.6) {
            rect(ctx, 162, 378, 3, 3, '#f8fafc');
            rect(ctx, 176, 378, 3, 3, '#ef4444');
          }
        }

        // White Lion Statue #1 Interactive Sliding Marble Pedestal Drawer (aligned 1:1 to real HD stone base hi-res x=416..498, y=476..534)
        const lionSlide = clamp01(state.lionPedestalSlide ?? 0);
        if (lionSlide > 0.01) {
          const slidePx = Math.round(lionSlide * 36);
          drawBevelPanel(ctx, 424 + slidePx, 486, 64, 34, '#cbd5e1', '#1e293b', 2);
          rect(ctx, 434 + slidePx, 496, 44, 14, '#0f172a');
          drawLayeredPixelGlow(ctx, 456 + slidePx, 503, 32, 18, 52, 211, 153, 0.45 * lionSlide, 3);
          rect(ctx, 446 + slidePx, 500, 20, 6, '#34d399');
        }

        // Far-Right 0404 Archive Keypad & glowing status emblem (clear of right white lion statue, hi-res x=1174..1254)
        const gateLift = clamp01(state.archiveGateLift ?? (state.staffRoomUnlocked ? 1 : 0));
        const unlocked = state.staffRoomUnlocked || gateLift > 0.15;
        if (gateLift > 0.03) {
          drawLayeredPixelGlow(ctx, 1220, 420, 62, 92, 251, 191, 36, 0.42 * gateLift, 4);
        }
        drawBevelPanel(ctx, 1184, 392, 58, 30, unlocked ? '#065f46' : '#1c0b12', unlocked ? '#10b981' : '#ef4444', 2);
        ctx.fillStyle = unlocked ? '#6ee7b7' : '#fca5a5';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(unlocked ? '0404' : '----', 1213, 407);
        const ledPulse = 0.55 + 0.45 * Math.sin(t * 6.8);
        rect(ctx, 1208, 382, 10, 6, unlocked ? '#10b981' : ledPulse > 0.5 ? '#ef4444' : '#7f1d1d');
        drawLayeredPixelGlow(
          ctx,
          1213,
          385,
          unlocked ? 26 : 22,
          unlocked ? 20 : 16,
          unlocked ? 16 : 239,
          unlocked ? 185 : 68,
          unlocked ? 129 : 68,
          unlocked ? 0.44 : 0.36 * ledPulse,
          3
        );
        break;
      }

      case 'staff_archive': {
        // Emerald banker's lamp glow right on the real desk lamp (hi-res 560, 488)
        drawLayeredPixelGlow(ctx, 560, 488, 86, 66, 251, 191, 36, 0.28, 4);
        // Spinning projector film reels resting on the right edge of the wooden desk (hi-res 694, 496 & 726, 496)
        const reelAngle = t * (state.projectorLit ? 5.6 : 1.3);
        for (const rcx of [694, 726]) {
          fillPixelEllipse(ctx, rcx, 496, 12, 12, '#d97706');
          fillPixelEllipse(ctx, rcx, 496, 8, 8, '#1e293b');
          for (let sp = 0; sp < 3; sp++) {
            const a = reelAngle + (sp * Math.PI * 2) / 3;
            drawPixelLine(ctx, rcx, 496, rcx + Math.cos(a) * 9, 496 + Math.sin(a) * 9, '#fde047', 2);
          }
          fillPixelEllipse(ctx, rcx, 496, 3, 3, '#fef9c3');
        }
        // Starlight Whale Hologram projected cleanly onto the actual right-side blank projection screen (hi-res x=824..1136, y=236..472)
        if (state.projectorLit || state.stageCue === 'projector_beam' || state.stageCue === 'dawn_opening') {
          const pulse = 0.86 + 0.14 * Math.sin(t * 4.8);
          drawLightCone(ctx, 738, 492, 18, 240, 210, 125, 211, 252, 0.2 * pulse, 150);
          const hx = 980 + Math.round(Math.sin(t * 2) * 14);
          const hy = 354 + Math.round(Math.cos(t * 2.4) * 10);
          drawLayeredPixelGlow(ctx, hx, hy, 82, 38, 56, 189, 248, 0.34 * pulse, 4);
          fillPixelEllipse(ctx, hx, hy, 44, 15, 'rgba(186,230,253,0.82)');
          fillPixelEllipse(ctx, hx + 14, hy + 4, 26, 9, 'rgba(240,249,255,0.88)');
          rect(ctx, hx - 56, hy - 11, 15, 22, 'rgba(125,211,252,0.78)');
        }
        break;
      }
    }

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// 9. Main Exported Renderer Entrypoint (640×360 Logical, 1280×720 Native Art)
// ============================================================================

export function renderMidnightZooZone(
  ctx: CanvasRenderingContext2D,
  rawState: ZooRenderState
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
  const safePlayerX = Number.isFinite(rawState.playerX) ? rawState.playerX : ZOO_W / 2;
  const safePlayerHopY = Number.isFinite(rawState.playerHopY) ? rawState.playerHopY : 0;
  const safeWalkTargetX =
    rawState.walkTargetX !== null && Number.isFinite(rawState.walkTargetX)
      ? rawState.walkTargetX
      : null;
  const safeActors = rawState.actors
    .filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y))
    .map((a) => (Number.isFinite(a.hopOffset) ? a : { ...a, hopOffset: 0 }));
  const state: ZooRenderState = {
    ...rawState,
    time: safeTime,
    playerX: safePlayerX,
    playerHopY: safePlayerHopY,
    walkTargetX: safeWalkTargetX,
    actors: safeActors,
    dawnProgress: clamp01(rawState.dawnProgress),
    sonarBreakerPulled:
      rawState.sonarBreakerPulled !== undefined ? clamp01(rawState.sonarBreakerPulled) : undefined,
    lionPedestalSlide:
      rawState.lionPedestalSlide !== undefined ? clamp01(rawState.lionPedestalSlide) : undefined,
    archiveGateLift:
      rawState.archiveGateLift !== undefined ? clamp01(rawState.archiveGateLift) : undefined,
    horrorIntensity:
      rawState.horrorIntensity !== undefined ? clamp01(rawState.horrorIntensity) : undefined,
  };

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    let camApplied = false;
    let renderCompleted = false;
    try {
      camApplied = beginCinematicCameraTransform(ctx, state.cinematicCam, ZOO_W, ZOO_H);

      // 1. HD Instance Room Backdrop (+ Independent Live Mechanisms) OR Hand-crafted Native 1280×720 Procedural Fallback
      const hdSceneId = ZOO_HD_SCENE_IDS[state.zoneId];
      const dawn = clamp01(state.dawnProgress);
      const horrorAmt = clamp01(state.horrorIntensity ?? 0);
      const hdOtherworldAlpha =
        Boolean(state.otherworldActive) || horrorAmt >= 0.62
          ? clamp01(Math.max(horrorAmt, 0.65) * (1 - dawn))
          : 0;

      const drewHdZoo = drawHdInstanceBackdrop(ctx, hdSceneId, ZOO_W, ZOO_H, {
        dawnProgress: dawn,
        otherworldAlpha: hdOtherworldAlpha,
      });
      if (drewHdZoo) {
        drawZooHdLiveMechanisms(ctx, state);
      } else {
        switch (state.zoneId) {
          case 'gate_plaza':
            drawGatePlazaZone(ctx, state);
            break;
          case 'rabbit_deer_lane':
            drawRabbitDeerLaneZone(ctx, state);
            break;
          case 'whale_aquarium':
            drawWhaleAquariumZone(ctx, state);
            break;
          case 'lion_statue_square':
            drawLionStatueSquareZone(ctx, state);
            break;
          case 'staff_archive':
            drawStaffArchiveZone(ctx, state);
            break;
        }
      }

      // 1b. Gritty 16+ Environmental Horror Details (crimson seepage, claw gouges, cobwebs, hedge eyes)
      drawZooHorrorDetails(ctx, state);

      // 2. Interconnected Zoo Gates (hidden cleanly during cutscenes)
      drawZoneGates(ctx, state, drewHdZoo);

      // 3. Click-to-walk floor ripple (always use getZooFloorY so fallback sprites align with MidnightZooGame hitboxes)
      const floorY = getZooFloorY(state.zoneId);
      const floorDeltaY = floorY - ZOO_FLOOR_Y;
      if (state.walkTargetX !== null) {
        drawWalkTargetBeacon(ctx, state.walkTargetX, state.time, floorY);
      }

      // 4. Glowing Rule Clue & Staff Beacons (empty during cutscenes!)
      drawHotspotsAndBeacons(ctx, state);

      // 5. Y-Sorted Cast (Unified 72×96 Town-Grade Sprites) + Player Layer
      const timeMs = Math.max(0, Math.round(state.time * 1000));
      type DepthEnt =
        | { kind: 'actor'; y: number; order: number; actor: ZooRenderActor }
        | { kind: 'player'; y: number; order: number };

      const entities: DepthEnt[] = state.actors.map((actor, idx) => ({
        kind: 'actor',
        y: actor.y + floorDeltaY,
        order: idx,
        actor,
      }));
      entities.push({ kind: 'player', y: floorY, order: 10000 });
      entities.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.order - b.order));

      for (const ent of entities) {
        if (ent.kind === 'actor') {
          drawZooActorSprite(ctx, ent.actor, state, timeMs, floorDeltaY);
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
            ctx.save();
            try {
              ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.ellipse(
                Math.round(state.playerX),
                floorY + 1,
                Math.max(1, Math.round(17 * pulse)),
                Math.max(1, Math.round(5.4 * pulse)),
                0,
                0,
                Math.PI * 2
              );
              ctx.stroke();
            } finally {
              ctx.restore();
            }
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

          // Cute blue-pinecone moonlit guide lantern held in night zones!
          if (state.zoneId !== 'staff_archive') {
            const dir = state.facing === 'right' ? 1 : -1;
            const lx = Math.round(state.playerX + dir * Math.round(9 * playerScale));
            const ly = Math.round(floorY - state.playerHopY - Math.round(22 * playerScale));
            bevelRect(ctx, lx - 3, ly - 3, 6, 8, '#0284c7', '#082f49');
            rect(ctx, lx - 1, ly - 1, 3, 4, '#e0f2fe');
            drawLayeredGlow(ctx, lx, ly + 1, 24, 20, 56, 189, 248, 0.26, 3);
          }
        }
      }

      // 6. Moonlight Atmosphere & Sunrise Finale Rays
      drawZooAtmosphere(ctx, state, floorY);

      // 6B. Pixelcore 2D Scene Lighting, Bioluminescent Aquarium Shafts, Crevice Occlusion & Gothic Iron Framing
      applyPixelcoreSceneLighting(ctx, ZOO_W, ZOO_H, state.time, buildZooPixelcorePreset(state));

      // 7. Foreground Architectural Curb
      drawForegroundCurb(ctx, drewHdZoo);

      // 8. Unobstructed Emote Bubbles & Crisp Non-Overlapping Nameplates
      drawZooActorOverlays(ctx, state, floorDeltaY);
      drawPlayerNameplate(ctx, state, floorY);

      renderCompleted = true;
    } finally {
      if (renderCompleted) {
        endCinematicCameraTransform(ctx, state.cinematicCam, camApplied, ZOO_W, ZOO_H);
      } else if (camApplied) {
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }
}
