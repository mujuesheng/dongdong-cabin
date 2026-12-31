/**
 * 《暴风雪山庄 · 雪松古堡密室录》 Native 1280×720 Koi-Density Pixel Canvas Renderer
 *
 * Visual Craftsmanship Standard (matching Dongdong Town):
 *  - True native 1280×720 pixel art rendered via `ctx.scale(0.5, 0.5)` inside the
 *    2×-scaled 640×360 logical stage (logical coord × 2 = exact native pixel).
 *  - Unified town-grade 72×96 Furry NPC sprites from `mysteryCastSprites.ts`.
 *  - Pure integer pixel fills, stepped bevels, multi-tone hue-shifted ramps,
 *    and layered translucent light polygons for silky 60fps.
 */

import type { CharacterConfig } from './character';
import { drawWorldCharacter, hash2d, px, rect, shadeHex } from './pixelRenderer';
import {
  disposeMysteryCastSpriteCache,
  drawMysteryCastSprite,
  type MysteryCastSpriteId,
} from './mysteryCastSprites';
import type { StoryEmoteId, StoryRenderActor } from './storyTheaterTypes';
import type { ManorRoomId, ManorStageCue } from './snowstormManorScript';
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

const MANOR_HD_SCENE_IDS: Record<ManorRoomId, HdSceneId> = {
  hall: 'inst_manor_hall',
  corridor: 'inst_manor_corridor',
  study: 'inst_manor_study',
  dining: 'inst_manor_dining',
  attic: 'inst_manor_attic',
  cellar: 'inst_manor_cellar',
};

export const MANOR_W = 640;
export const MANOR_H = 360;
export const MANOR_FLOOR_Y = 278;

/** Pixel-verified unobstructed floor baselines for all 6 1280×720 HD Snowstorm Manor rooms */
const MANOR_HD_FLOOR_Y: Record<ManorRoomId, number> = {
  hall: 308,
  corridor: 304,
  study: 316,
  dining: 312,
  attic: 308,
  cellar: 306,
};

export function getManorFloorY(roomId: ManorRoomId): number {
  return isHdSceneReady(MANOR_HD_SCENE_IDS[roomId]) ? MANOR_HD_FLOOR_Y[roomId] : MANOR_FLOOR_Y;
}

const HR_W = MANOR_W * 2; // 1280
const HR_H = MANOR_H * 2; // 720
const HR_FLOOR_TOP = 516; // logical 258
const HR_SILL_Y = 636; // logical 318

export interface ManorRenderHotspot {
  id: string;
  kind: 'clue' | 'suspect';
  x: number;
  y: number;
  w: number;
  h: number;
  emoji: string;
  label: string;
  completed: boolean;
}

export interface ManorDoorIndicator {
  side: 'left' | 'right';
  label: string;
  highlight?: boolean;
}

export interface ManorHitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Strict 2D bounding-box hit test with comfy pixel padding (default +7 logical px). */
export function hitTestManorRect(
  pt: { x: number; y: number },
  r: ManorHitRect,
  pad = 7
): boolean {
  return (
    pt.x >= r.x - pad &&
    pt.x <= r.x + r.w + pad &&
    pt.y >= r.y - pad &&
    pt.y <= r.y + r.h + pad
  );
}

/**
 * 1:1 sprite-fitted logical 640×360 bounding boxes matching the exact rendered props
 * in `drawHallRoom`, `drawDiningRoom`, `drawCorridorRoom`, `drawStudyRoom`,
 * `drawAtticRoom`, and `drawCellarRoom`.
 */
export const MANOR_PROP_RECTS: Record<string, ManorHitRect> = {
  // Hall: carved granite fireplace mantel + firebox (calibrated to HD inst_manor_hall)
  hs_hearth_flue: { x: 256, y: 186, w: 120, h: 96 },
  // Dining: silver teacup + blackberry wine goblet directly ON the HD white-linen dining table
  hs_warm_teacup: { x: 274, y: 242, w: 108, h: 44 },
  // Corridor: floor-standing mahogany grandfather clock cabinet on right solid wall panel (clear of both gothic snow windows!)
  hs_frozen_clock: { x: 468, y: 68, w: 60, h: 224 },
  // Study: illuminated study desk with green banker's lamp & parchment draft
  hs_study_draft: { x: 326, y: 210, w: 120, h: 74 },
  // Attic: shortwave telegraph radio / snipped wire resting on attic floor below rose window
  hs_snipped_wire: { x: 244, y: 236, w: 96, h: 52 },
};

/** Study secondary icy-draft bookshelf alcove / trap on left ladder side (cleanly separated from right studyLever!) */
export const STUDY_FIREBOX_RECT: ManorHitRect = { x: 146, y: 174, w: 54, h: 74 };

/** Dining Hall right-end gleaming poisoned blackberry wine chalice (Taboo Trap #1) */
export const DINING_POISON_WINE_RECT: ManorHitRect = { x: 404, y: 244, w: 32, h: 32 };

/** Hall glowing lower firebox hearth mouth — cleanly below upper mantel flue clue once discovered! */
export const HALL_FIREPLACE_HAUNT_RECT: ManorHitRect = { x: 280, y: 206, w: 66, h: 48 };

export function getManorHotspotRect(
  hsId: string,
  kind: 'clue' | 'suspect',
  fallback: ManorHitRect,
  actors: StoryRenderActor[],
  caskSlide = 0,
  roomId?: ManorRoomId
): ManorHitRect {
  if (kind === 'suspect' && hsId.startsWith('hs_talk_')) {
    const actorId = hsId.slice('hs_talk_'.length);
    const actor = actors.find((a) => a.id === actorId);
    if (actor) {
      const floorDeltaY = roomId ? getManorFloorY(roomId) - MANOR_FLOOR_Y : 0;
      return {
        x: Math.round(actor.x - 22),
        y: Math.round(actor.y + floorDeltaY - 70),
        w: 44,
        h: 70,
      };
    }
  }
  if (hsId === 'hs_hollow_cask') {
    const clamped = Math.max(0, Math.min(1, caskSlide));
    return {
      x: 380 + Math.round(clamped * 44),
      y: 202,
      w: 68,
      h: 92,
    };
  }
  return MANOR_PROP_RECTS[hsId] ?? fallback;
}

export function getManorMechanismRects(
  roomId: ManorRoomId,
  opts: { cellarUnlocked: boolean; caskSlide?: number }
): {
  studyLever?: ManorHitRect;
  cellarHatch?: ManorHitRect;
  caskSpigot?: ManorHitRect;
} {
  if (roomId === 'study') {
    // Brass Lion-Head Candle Sconce Lever mounted on right oak pilaster beside bookshelf (hi-res cx=896, cy=314)
    return { studyLever: { x: 432, y: 136, w: 32, h: 42 } };
  }
  if (roomId === 'hall' && opts.cellarUnlocked) {
    // Heavy iron-bound twin-door cellar hatch bulkhead on right hall alcove (hi-res 1004..1140, 372..556)
    return { cellarHatch: { x: 498, y: 184, w: 72, h: 96 } };
  }
  if (roomId === 'cellar') {
    const clamped = Math.max(0, Math.min(1, opts.caskSlide ?? 0));
    // Brass spigot valve plate & pivoting lever on right side of real HD right oak cask
    return {
      caskSpigot: {
        x: 448 + Math.round(clamped * 44),
        y: 226,
        w: 24,
        h: 28,
      },
    };
  }
  return {};
}

export function getManorDoorRect(side: 'left' | 'right'): ManorHitRect {
  return side === 'left'
    ? { x: 8, y: 132, w: 66, h: 158 }
    : { x: MANOR_W - 74, y: 132, w: 66, h: 158 };
}

export interface ManorRenderState {
  roomId: ManorRoomId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  character: CharacterConfig;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  storyActors: StoryRenderActor[];
  /** Empty during cutscenes so floating speech bubbles stay 100% unobstructed */
  storyClues: ManorRenderHotspot[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  doors: ManorDoorIndicator[];
  cellarUnlocked: boolean;
  hollowCaskOpened: boolean;
  stageCue: ManorStageCue;
  dawnProgress: number; // 0..1
  /** Default false: hides glowing clue/mechanism hint boxes until player toggles `提示框` */
  showHints?: boolean;
  /** Optional cinematic close-up camera & rumble shake state */
  cinematicCam?: CinematicCameraState;
  /** 0..1 — right-side mahogany bookshelf slide progress in `study` */
  bookshelfSlide?: number;
  /** 0..1 — twin iron-bound cellar hatch door opening progress in `hall` */
  cellarHatchOpen?: number;
  /** 0..1 — giant `1896` oak wine cask sideways roll progress in `cellar` */
  caskSlide?: number;
  /** True once Attic 104.2MHz shortwave radio has been rewired & solved */
  radioFixed?: boolean;
  /** True once Corridor 23:17 grandfather clock hairpin has been removed & solved */
  clockFixed?: boolean;
  /** 0..1 progressive horror escalation (0 = warm, refined & 100% blood-free start; ramps 0 -> 0.25 -> 0.55 -> 0.85 -> 1.0) */
  horrorIntensity?: number;
}

// Cached offscreen darkness mask canvas (640×360 logical, zero per-frame allocation)
let cachedManorMask: HTMLCanvasElement | null = null;
function getManorMaskCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedManorMask || cachedManorMask.width <= 0 || cachedManorMask.height <= 0) {
    cachedManorMask = document.createElement('canvas');
    cachedManorMask.width = MANOR_W;
    cachedManorMask.height = MANOR_H;
  }
  return cachedManorMask.width > 0 && cachedManorMask.height > 0 ? cachedManorMask : null;
}

/** Release cached offscreen darkness mask canvas to reclaim VRAM on unmount. */
export function disposeSnowstormManorRendererCaches(): void {
  if (cachedManorMask) {
    cachedManorMask.width = 0;
    cachedManorMask.height = 0;
    cachedManorMask = null;
  }
  disposeMysteryCastSpriteCache();
}

// ============================================================================
// Unified Town-Grade 72×96 NPC Sprite Mapping
// ============================================================================

const MANOR_CAST_SPRITE_MAP: Record<string, MysteryCastSpriteId> = {
  graylord: 'wolf_butler',
  wolf_butler: 'wolf_butler',
  baiyu: 'owl_doctor',
  owl_doctor: 'owl_doctor',
  mofei: 'cat_heiress',
  cat_heiress: 'cat_heiress',
  hupo: 'bear_dealer',
  bear_dealer: 'bear_dealer',
  xueyin: 'silverfox_pianist',
  silverfox_pianist: 'silverfox_pianist',
  lord_cedar: 'shiba_lord',
  shiba_lord: 'shiba_lord',
};

function resolveManorSpriteId(actor: StoryRenderActor): MysteryCastSpriteId {
  const mapped = MANOR_CAST_SPRITE_MAP[actor.id];
  if (mapped) return mapped;
  switch (actor.species) {
    case 'wolf_officer':
      return 'wolf_butler';
    case 'owl_teacher':
      return 'owl_doctor';
    case 'black_panther':
      return 'cat_heiress';
    case 'golden_lion':
      return 'bear_dealer';
    case 'snow_fox':
      return 'silverfox_pianist';
    case 'elder_shiba':
    default:
      return 'shiba_lord';
  }
}

// ============================================================================
// Math & Color Helpers
// ============================================================================

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number
): string {
  const k = clamp01(t);
  return `rgb(${Math.round(lerpNum(c1[0], c2[0], k))},${Math.round(
    lerpNum(c1[1], c2[1], k)
  )},${Math.round(lerpNum(c1[2], c2[2], k))})`;
}

// ============================================================================
// Native 1280×720 Koi-Density Pixel Primitives
// ============================================================================

function beginHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;
}

function endHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.restore();
}

function hrRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function hrPx(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function hrBevel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = '#160d0a',
  border = 2
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  const hi = shadeHex(base, 0.22);
  const sh = shadeHex(base, -0.25);
  ctx.fillStyle = outline;
  ctx.fillRect(rx, ry, rw, rh);
  if (rw > border * 2 && rh > border * 2) {
    ctx.fillStyle = base;
    ctx.fillRect(rx + border, ry + border, rw - border * 2, rh - border * 2);
    ctx.fillStyle = hi;
    ctx.fillRect(rx + border, ry + border, rw - border * 2, 2);
    ctx.fillRect(rx + border, ry + border, 2, rh - border * 2 - 2);
    ctx.fillStyle = sh;
    ctx.fillRect(rx + border, ry + rh - border - 2, rw - border * 2, 2);
    ctx.fillRect(rx + rw - border - 2, ry + border + 2, 2, rh - border * 2 - 2);
  }
}

function hrEllipse(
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
  const ry2 = iry * iry;
  for (let dy = -iry; dy <= iry; dy++) {
    const t = 1 - (dy * dy) / (ry2 + 0.25);
    if (t <= 0) continue;
    const span = Math.round(irx * Math.sqrt(t));
    if (span > 0) {
      ctx.fillRect(icx - span, icy + dy, span * 2, 1);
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
    const alpha = (maxAlpha / steps) * (1.28 - frac * 0.56);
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
    { scale: 1.0, alpha: maxAlpha * 0.22 },
    { scale: 0.74, alpha: maxAlpha * 0.34 },
    { scale: 0.46, alpha: maxAlpha * 0.48 },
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

// ============================================================================
// Native 1280×720 Architectural Surface Generators
// ============================================================================

function hrAshlarWall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  bw = 52,
  bh = 28
): void {
  const mortar = shadeHex(base, -0.4);
  const hi1 = shadeHex(base, 0.16);
  const hi2 = shadeHex(base, 0.08);
  const sh1 = shadeHex(base, -0.14);
  const sh2 = shadeHex(base, -0.25);
  hrRect(ctx, x, y, w, h, mortar);

  let row = 0;
  for (let py = y; py < y + h; py += bh) {
    const offset = (row % 2) * Math.floor(bw / 2);
    for (let px0 = x - offset; px0 < x + w; px0 += bw) {
      const bx = Math.max(x, px0 + 2);
      const bxEnd = Math.min(x + w, px0 + bw - 1);
      const byEnd = Math.min(y + h, py + bh - 2);
      const rw = bxEnd - bx;
      const rh = byEnd - (py + 1);
      if (rw <= 2 || rh <= 2) continue;

      const v = hash2d(px0 * 3 + 17, py * 5 + 41);
      const col = v > 0.72 ? hi2 : v < 0.24 ? sh1 : v < 0.12 ? sh2 : base;
      hrRect(ctx, bx, py + 1, rw, rh, col);
      // Beveled stone face top/left highlight & bottom/right shadow
      hrRect(ctx, bx, py + 1, rw, 2, shadeHex(col, 0.16));
      hrRect(ctx, bx, py + 1, 2, rh - 2, shadeHex(col, 0.09));
      hrRect(ctx, bx, py + rh - 1, rw, 2, shadeHex(col, -0.22));
      hrRect(ctx, bx + rw - 2, py + 3, 2, rh - 2, shadeHex(col, -0.18));

      // Micro stone pitting & chiselled texture
      if (rw > 14 && rh > 10) {
        const s1 = hash2d(bx + 7, py + 13);
        const s2 = hash2d(bx + 29, py + 5);
        if (s1 > 0.45) {
          hrRect(ctx, bx + 6 + Math.floor(s1 * (rw - 14)), py + 6 + Math.floor(s2 * (rh - 10)), 4, 2, sh2);
          hrRect(ctx, bx + 6 + Math.floor(s1 * (rw - 14)), py + 8 + Math.floor(s2 * (rh - 10)), 3, 1, hi1);
        }
        if (s2 > 0.76) {
          // Delicate aged masonry hairline crack
          const cx = bx + Math.floor(rw * 0.55);
          hrRect(ctx, cx, py + 4, 1, 5, mortar);
          hrRect(ctx, cx + 1, py + 8, 1, 5, mortar);
        }
      }
    }
    row += 1;
  }
}

function hrOakWainscot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  panelW = 76
): void {
  const rail = shadeHex(base, 0.18);
  const dark = shadeHex(base, -0.34);
  const recess = shadeHex(base, -0.16);
  const grain = shadeHex(base, -0.09);

  hrRect(ctx, x, y, w, h, base);
  // Top chair rail & gilded brass bead
  hrRect(ctx, x, y, w, 6, rail);
  hrRect(ctx, x, y, w, 2, shadeHex(base, 0.34));
  hrRect(ctx, x, y + 6, w, 3, '#c89b4b');
  hrRect(ctx, x, y + 9, w, 2, '#6b4416');
  hrRect(ctx, x, y + 11, w, 2, dark);

  // Recessed carved gothic wainscot panels
  const panelTop = y + 20;
  const panelH = Math.max(24, h - 38);
  for (let px0 = x + 10; px0 < x + w - 24; px0 += panelW) {
    const pw = Math.min(panelW - 14, x + w - px0 - 10);
    if (pw < 18) break;
    // Outer frame bevel
    hrRect(ctx, px0, panelTop, pw, panelH, dark);
    hrRect(ctx, px0 + 2, panelTop + 2, pw - 4, panelH - 4, recess);
    // Inner raised fielded panel
    if (pw > 26 && panelH > 32) {
      hrBevel(ctx, px0 + 8, panelTop + 8, pw - 16, panelH - 16, base, dark, 2);
      // Subtle vertical wood grain
      for (let gx = px0 + 14; gx < px0 + pw - 14; gx += 10) {
        const hv = hash2d(gx, panelTop);
        if (hv > 0.35) {
          hrRect(ctx, gx, panelTop + 14, 1, Math.floor((panelH - 28) * (0.4 + hv * 0.5)), grain);
        }
      }
      // Corner rosette brass studs
      hrRect(ctx, px0 + 11, panelTop + 11, 2, 2, '#a87d35');
      hrRect(ctx, px0 + pw - 13, panelTop + 11, 2, 2, '#a87d35');
    }
  }

  // Baseboard plinth
  hrRect(ctx, x, y + h - 14, w, 3, rail);
  hrRect(ctx, x, y + h - 11, w, 9, shadeHex(base, -0.22));
  hrRect(ctx, x, y + h - 2, w, 2, dark);
}

function hrOakFloor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  plankH = 16
): void {
  const hi = shadeHex(base, 0.16);
  const sh = shadeHex(base, -0.28);
  const grain = shadeHex(base, -0.11);
  const knot = shadeHex(base, -0.35);

  hrRect(ctx, x, y, w, h, base);
  let row = 0;
  for (let py = y; py < y + h; py += plankH) {
    const rh = Math.min(plankH, y + h - py);
    const toneShift = (row % 3 === 0 ? 0.05 : row % 3 === 1 ? -0.05 : 0);
    const rowCol = toneShift === 0 ? base : shadeHex(base, toneShift);
    hrRect(ctx, x, py, w, rh, rowCol);
    hrRect(ctx, x, py, w, 2, hi);
    if (rh > 3) {
      hrRect(ctx, x, py + rh - 2, w, 2, sh);
    }

    // Fine wood grain streaks & nails
    for (let gx = x + 6; gx < x + w - 12; gx += 32) {
      const hv = hash2d(gx, row * 23 + 7);
      if (hv > 0.36) {
        const len = 12 + Math.floor(hv * 26);
        const oy = 4 + Math.floor((hv * 100) % Math.max(1, rh - 7));
        hrRect(ctx, gx, py + oy, Math.min(len, x + w - gx), 1, grain);
      }
      if (hv > 0.87 && rh >= 12) {
        hrRect(ctx, gx + 4, py + 6, 4, 2, knot);
      }
    }

    // Staggered plank seams with nail dots
    const seamStride = 156;
    const seamOff = (row * 67 + 42) % seamStride;
    for (let sx = x + seamOff; sx < x + w - 8; sx += seamStride) {
      hrRect(ctx, sx, py + 2, 2, Math.max(1, rh - 4), sh);
      hrPx(ctx, sx - 3, py + 4, knot);
      hrPx(ctx, sx + 4, py + 4, knot);
      if (rh > 10) {
        hrPx(ctx, sx - 3, py + rh - 5, knot);
        hrPx(ctx, sx + 4, py + rh - 5, knot);
      }
    }
    row += 1;
  }
}

function hrHeirloomCarpet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  mainCol: string,
  innerCol: string,
  goldCol = '#d4a64a'
): void {
  const darkEdge = shadeHex(mainCol, -0.45);
  // Subtle drop shadow onto floor
  ctx.fillStyle = 'rgba(10, 6, 8, 0.35)';
  ctx.fillRect(Math.round(x - 4), Math.round(y + h), Math.round(w + 8), 4);

  // Knotted ivory/gold fringes along left & right edges
  for (let fy = y + 3; fy < y + h - 2; fy += 5) {
    hrRect(ctx, x - 9, fy, 9, 2, '#e2d5b5');
    hrRect(ctx, x - 7, fy + 2, 7, 1, '#a8946e');
    hrRect(ctx, x + w, fy, 9, 2, '#e2d5b5');
    hrRect(ctx, x + w, fy + 2, 7, 1, '#a8946e');
  }

  // Carpet body & double gilded border
  hrRect(ctx, x, y, w, h, darkEdge);
  hrRect(ctx, x + 2, y + 2, w - 4, h - 4, mainCol);
  hrRect(ctx, x + 8, y + 6, w - 16, h - 12, goldCol);
  hrRect(ctx, x + 12, y + 9, w - 24, h - 18, innerCol);

  // Repeating geometric woven diamond medallions
  const step = 36;
  const cy = y + Math.floor(h / 2);
  for (let mx = x + 32; mx < x + w - 28; mx += step) {
    hrRect(ctx, mx - 8, cy - 1, 16, 2, goldCol);
    hrRect(ctx, mx - 5, cy - 4, 10, 8, shadeHex(mainCol, 0.14));
    hrRect(ctx, mx - 3, cy - 2, 6, 4, goldCol);
    hrRect(ctx, mx - 1, cy - 1, 2, 2, '#fef3c7');
  }
  // Inner Greek-key border ticks
  for (let bx = x + 16; bx < x + w - 16; bx += 12) {
    hrRect(ctx, bx, y + 12, 6, 2, shadeHex(goldCol, -0.18));
    hrRect(ctx, bx, y + h - 14, 6, 2, shadeHex(goldCol, -0.18));
  }
}

// ============================================================================
// Native 1280×720 Gothic Blizzard Window, Velvet Drapes, Sconces, Portraits
// ============================================================================

function hrGothicBlizzardWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number,
  dawn: number,
  opts: {
    arched?: boolean;
    frost?: number;
    snowSpeed?: number;
    drapes?: boolean;
    drapeColor?: string;
    moonlightFloor?: boolean;
    cobwebs?: boolean;
  } = {}
): void {
  const arched = opts.arched ?? true;
  const frost = opts.frost ?? 0.36;
  const snowSpeed = opts.snowSpeed ?? 1;
  const archH = arched ? Math.min(44, Math.floor(w * 0.28)) : 0;

  // Outer carved stone surround
  hrBevel(ctx, x - 10, y - (arched ? 10 : 8), w + 20, h + (arched ? 18 : 16), '#3d3947', '#131018', 2);
  if (arched) {
    // Pointed stone arch hood molding
    for (let dy = 0; dy < 16; dy++) {
      const inset = Math.round(dy * 2.1);
      hrRect(ctx, x - 6 + inset, y - 10 - dy, w + 12 - inset * 2, 2, dy % 3 === 0 ? '#555064' : '#443f50');
    }
    // Keystone at apex
    hrBevel(ctx, x + Math.floor(w / 2) - 8, y - 28, 16, 18, '#625c72', '#17131e', 2);
  }

  // Inner oak window casing
  hrBevel(ctx, x - 4, y - 4, w + 8, h + 8, '#3d281b', '#120a07', 2);

  // Clip to window pane interior (arched or rectangular)
  const midX = x + Math.floor(w / 2);
  ctx.save();
  try {
    ctx.beginPath();
    if (arched) {
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + archH);
      ctx.quadraticCurveTo(x, y, x + w / 2, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + archH);
      ctx.lineTo(x + w, y + h);
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.closePath();
    ctx.clip();

    // Banded alpine blizzard sky -> golden rose alpine sunrise
    const bands = 14;
    const bandH = Math.ceil(h / bands);
    for (let i = 0; i < bands; i++) {
      const f = i / (bands - 1);
      const nightCol: [number, number, number] = [
        lerpNum(8, 28, f),
        lerpNum(15, 48, f),
        lerpNum(36, 82, f),
      ];
      const dawnCol: [number, number, number] = [
        lerpNum(78, 255, f),
        lerpNum(66, 198, f),
        lerpNum(132, 134, f),
      ];
      ctx.fillStyle = lerpRgb(nightCol, dawnCol, dawn);
      ctx.fillRect(x, y + i * bandH, w, bandH + 1);
    }

    // Pale winter moon / rising alpine sun glow
    const orbX = Math.round(x + w * 0.72);
    const orbY = Math.round(y + h * (0.26 + dawn * 0.22));
    if (dawn < 0.6) {
      drawLayeredGlow(ctx, orbX, orbY, 34, 34, 186, 230, 253, 0.24 * (1 - dawn), 3);
      hrEllipse(ctx, orbX, orbY, 11, 11, '#e0f2fe');
      hrEllipse(ctx, orbX - 3, orbY - 2, 6, 6, '#ffffff');
    } else {
      drawLayeredGlow(ctx, orbX, orbY, 54, 42, 253, 224, 120, 0.44 * dawn, 4);
      hrEllipse(ctx, orbX, orbY, 14, 14, '#fef08a');
    }

    // Distant layered snowy alpine mountain ridges
    const farPeak = lerpRgb([18, 30, 52], [116, 88, 122], dawn);
    const nearPeak = lerpRgb([26, 40, 66], [148, 108, 132], dawn);
    const snowCap = lerpRgb([164, 198, 232], [255, 238, 208], dawn);

    ctx.fillStyle = farPeak;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w * 0.2, y + h * 0.44);
    ctx.lineTo(x + w * 0.48, y + h * 0.68);
    ctx.lineTo(x + w * 0.78, y + h * 0.36);
    ctx.lineTo(x + w, y + h * 0.62);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();

    // Snow cap ridges
    ctx.fillStyle = snowCap;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.2, y + h * 0.44);
    ctx.lineTo(x + w * 0.26, y + h * 0.52);
    ctx.lineTo(x + w * 0.21, y + h * 0.5);
    ctx.lineTo(x + w * 0.14, y + h * 0.53);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.78, y + h * 0.36);
    ctx.lineTo(x + w * 0.86, y + h * 0.47);
    ctx.lineTo(x + w * 0.79, y + h * 0.44);
    ctx.lineTo(x + w * 0.71, y + h * 0.46);
    ctx.closePath();
    ctx.fill();

    // Midground dark ridge
    ctx.fillStyle = nearPeak;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w * 0.34, y + h * 0.64);
    ctx.lineTo(x + w * 0.66, y + h * 0.76);
    ctx.lineTo(x + w, y + h * 0.58);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();

    // Wind-whipped snow-laden cedar pines
    const swayAmp = 4 * (1 - dawn * 0.72);
    const pineDark = lerpRgb([11, 21, 34], [42, 48, 66], dawn);
    const pineMid = lerpRgb([19, 35, 52], [58, 66, 86], dawn);
    for (let tx = x + 10; tx < x + w - 8; tx += 26) {
      const hv = hash2d(tx, y);
      const th = 42 + Math.floor(hv * 28);
      const wind = Math.round(Math.sin(time * 3.3 + hv * 5) * swayAmp);
      hrRect(ctx, tx + 8, y + h - th, 4, th, pineDark);
      for (let tier = 0; tier < 5; tier++) {
        const tw = 8 + tier * 6;
        const tSway = Math.round(wind * (1 - tier * 0.18));
        const ty = y + h - th + tier * 9;
        hrRect(ctx, tx + 10 - Math.floor(tw / 2) + tSway, ty, tw, 8, tier % 2 === 0 ? pineDark : pineMid);
        hrRect(ctx, tx + 10 - Math.floor(tw / 2) + tSway, ty, tw, 2, snowCap);
      }
    }

    // Animated diagonal howling blizzard snow streaks + fine swirling flakes
    const flakeCount = dawn > 0.72 ? 18 : 54;
    for (let i = 0; i < flakeCount; i++) {
      const depth = (i % 3) + 1; // 1..3
      const spdX = (dawn > 0.65 ? 28 : 118) * snowSpeed * (0.6 + depth * 0.26);
      const spdY = (dawn > 0.65 ? 22 : 76) * snowSpeed * (0.65 + (i % 4) * 0.18);
      const sx = x + ((((i * 61 - Math.floor(time * spdX)) % (w + 32)) + (w + 32)) % (w + 32)) - 16;
      const sy = y + ((i * 39 + Math.floor(time * spdY)) % (h + 16)) - 8;
      const isStreak = dawn < 0.62 && i % 2 === 0;
      ctx.fillStyle =
        dawn > 0.58
          ? 'rgba(255, 246, 214, 0.78)'
          : depth === 3
            ? 'rgba(240, 249, 255, 0.9)'
            : depth === 2
              ? 'rgba(186, 230, 253, 0.7)'
              : 'rgba(147, 197, 253, 0.45)';
      if (isStreak) {
        ctx.fillRect(Math.round(sx), Math.round(sy), 6, 2);
        ctx.fillRect(Math.round(sx) - 4, Math.round(sy) + 2, 5, 2);
      } else {
        const sz = depth === 3 ? 3 : 2;
        ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
      }
    }

    // Crystalline frosted pane corners & piled snowdrift along bottom sill
    if (frost > 0) {
      const fa = (frost * 0.48 * (1 - dawn * 0.45)).toFixed(2);
      ctx.fillStyle = `rgba(219, 238, 254, ${fa})`;
      ctx.fillRect(x, y, w, 7);
      ctx.fillRect(x, y, 7, h);
      ctx.fillRect(x + w - 7, y, 7, h);
      // Corner frost crystals
      for (let c = 0; c < 4; c++) {
        const sz = 16 - c * 3;
        ctx.fillStyle = `rgba(224, 242, 254, ${(frost * 0.36).toFixed(2)})`;
        ctx.fillRect(x + 6, y + h - 10 - sz, sz, 2);
        ctx.fillRect(x + w - 6 - sz, y + h - 10 - sz, sz, 2);
      }
      // Snowdrifts banked at bottom pane
      ctx.fillStyle = `rgba(241, 245, 249, ${(0.84 - dawn * 0.25).toFixed(2)})`;
      ctx.fillRect(x, y + h - 10, w, 10);
      ctx.fillRect(x + 4, y + h - 14, Math.floor(w * 0.38), 4);
      ctx.fillRect(x + Math.floor(w * 0.58), y + h - 15, Math.floor(w * 0.36), 5);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
      ctx.fillRect(x, y + h - 4, w, 4);
    }

    // Leaded Gothic mullions & arch tracery
    const bar1Y = y + Math.floor(h * 0.42);
    const bar2Y = y + Math.floor(h * 0.72);
    hrRect(ctx, midX - 2, y, 5, h, '#241813');
    hrRect(ctx, midX - 1, y, 1, h, '#4a352a');
    if (w > 220) {
      const q1 = x + Math.floor(w * 0.25);
      const q3 = x + Math.floor(w * 0.75);
      hrRect(ctx, q1 - 2, y, 4, h, '#241813');
      hrRect(ctx, q3 - 2, y, 4, h, '#241813');
    }
    hrRect(ctx, x, bar1Y - 2, w, 5, '#241813');
    hrRect(ctx, x, bar1Y - 1, w, 1, '#4a352a');
    hrRect(ctx, x, bar2Y - 1, w, 4, '#241813');

    // Subtle diagonal glass specular reflection
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(x + 12, y + 10, 4, h - 24);
    ctx.fillRect(x + 20, y + 18, 2, h - 40);

    // Optional attic cobwebs in upper corners
    if (opts.cobwebs) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.36)';
      for (let k = 0; k < 5; k++) {
        ctx.fillRect(x + 2, y + 4 + k * 7, 26 - k * 4, 1);
        ctx.fillRect(x + w - 28 + k * 4, y + 4 + k * 7, 26 - k * 4, 1);
      }
      for (let d = 0; d < 24; d += 2) {
        ctx.fillRect(x + 2 + d, y + 2 + d, 2, 1);
        ctx.fillRect(x + w - 4 - d, y + 2 + d, 2, 1);
      }
    }

  } finally {
    ctx.restore();
  }

  // Carved projecting stone/oak sill
  hrBevel(ctx, x - 12, y + h + 2, w + 24, 11, '#583d2b', '#170e0a', 2);
  hrRect(ctx, x - 10, y + h + 4, w + 20, 2, '#825c42');

  // Optional cool blue moonlight bars cast diagonally onto floor!
  if (opts.moonlightFloor) {
    const moonR = Math.round(lerpNum(125, 253, dawn));
    const moonG = Math.round(lerpNum(211, 224, dawn));
    const moonB = Math.round(lerpNum(252, 148, dawn));
    const baseA = 0.14 + dawn * 0.08;
    ctx.fillStyle = `rgba(${moonR},${moonG},${moonB},${baseA.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x + 8, HR_FLOOR_TOP + 6);
    ctx.lineTo(x + w - 8, HR_FLOOR_TOP + 6);
    ctx.lineTo(x + w - 58, HR_SILL_Y - 6);
    ctx.lineTo(x - 42, HR_SILL_Y - 6);
    ctx.closePath();
    ctx.fill();
    // Mullion shadow split inside the moonlight bar
    ctx.fillStyle = 'rgba(12, 18, 34, 0.18)';
    ctx.beginPath();
    ctx.moveTo(midX - 5, HR_FLOOR_TOP + 6);
    ctx.lineTo(midX + 5, HR_FLOOR_TOP + 6);
    ctx.lineTo(midX - 45, HR_SILL_Y - 6);
    ctx.lineTo(midX - 55, HR_SILL_Y - 6);
    ctx.closePath();
    ctx.fill();
  }

  // Optional pleated crimson velvet drapes with golden tiebacks & tassels!
  if (opts.drapes) {
    const dc = opts.drapeColor ?? '#7f1d28';
    const dcHi = shadeHex(dc, 0.24);
    const dcSh = shadeHex(dc, -0.34);
    const dcDark = shadeHex(dc, -0.55);
    const rodY = y - (arched ? 20 : 12);

    // Brass curtain rod with finial orbs
    hrRect(ctx, x - 28, rodY, w + 56, 5, '#c89b4b');
    hrRect(ctx, x - 28, rodY, w + 56, 2, '#fef08a');
    hrEllipse(ctx, x - 30, rodY + 2, 5, 5, '#eab308');
    hrEllipse(ctx, x + w + 30, rodY + 2, 5, 5, '#eab308');

    // Left & right draped velvet panels
    const drawSideDrape = (side: -1 | 1) => {
      const dx = side === -1 ? x - 24 : x + w - 4;
      const dw = 28;
      const dh = h + 28;
      hrRect(ctx, dx, rodY + 5, dw, dh, dcDark);
      hrRect(ctx, dx + 2, rodY + 5, dw - 4, dh - 2, dc);
      // Vertical velvet pleat folds
      for (let p = 0; p < 3; p++) {
        const px0 = dx + 4 + p * 8;
        hrRect(ctx, px0, rodY + 7, 3, dh - 6, dcHi);
        hrRect(ctx, px0 + 4, rodY + 7, 3, dh - 6, dcSh);
      }
      // Gold embroidered bottom hem
      hrRect(ctx, dx + 2, rodY + dh - 6, dw - 4, 4, '#d4a64a');
      // Golden tieback cord & tassel at 62% height
      const tieY = rodY + Math.floor(dh * 0.6);
      hrRect(ctx, dx - 1, tieY, dw + 2, 5, '#d4a64a');
      hrRect(ctx, dx, tieY, dw, 2, '#fef08a');
      const tasselX = side === -1 ? dx + dw - 4 : dx + 1;
      hrRect(ctx, tasselX, tieY + 5, 4, 14, '#eab308');
      hrRect(ctx, tasselX - 1, tieY + 14, 6, 8, '#f59e0b');
      hrRect(ctx, tasselX, tieY + 15, 2, 6, '#fef08a');
    };
    drawSideDrape(-1);
    drawSideDrape(1);
  }
}

function hrWallSconce(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  flickerScale = 1
): void {
  const fl = 0.87 + 0.13 * Math.sin(time * 9.5 + x * 0.07) * flickerScale;
  // Wrought-iron backplate & curved bracket
  hrBevel(ctx, x - 6, y, 12, 26, '#333947', '#11131a', 2);
  hrRect(ctx, x - 2, y + 6, 4, 14, '#c89b4b');
  // Brass candle bobeche (drip dish)
  hrBevel(ctx, x - 9, y - 3, 18, 6, '#c89b4b', '#2b1b0a', 1);
  // Wax candle with drip pixel
  hrRect(ctx, x - 3, y - 16, 6, 13, '#fef3c7');
  hrRect(ctx, x - 3, y - 16, 2, 13, '#ffffff');
  hrRect(ctx, x + 2, y - 12, 2, 5, '#fde68a');
  // Animated multi-tone pixel flame
  const sway = Math.round(Math.sin(time * 13 + x) * 1.2);
  const fy = y - 24 - (Math.sin(time * 15 + x) > 0.25 ? 2 : 0);
  hrRect(ctx, x - 4 + sway, fy + 2, 8, 7, '#ea580c');
  hrRect(ctx, x - 3 + sway, fy, 6, 7, '#f59e0b');
  hrRect(ctx, x - 2 + sway, fy + 1, 4, 5, '#fef08a');
  hrRect(ctx, x - 1 + sway, fy + 2, 2, 3, '#ffffff');
  drawLayeredGlow(ctx, x, y - 18, 52 * fl, 44 * fl, 251, 191, 36, 0.26 * fl, 4);
}

function hrChandelier(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  width: number,
  time: number,
  ornate = false
): void {
  // Suspension chain links
  for (let cy = topY; cy < topY + 62; cy += 8) {
    hrRect(ctx, cx - 2, cy, 4, 6, '#64748b');
    hrRect(ctx, cx - 1, cy + 1, 2, 3, '#cbd5e1');
  }
  const ringY = topY + 62;
  const halfW = Math.floor(width / 2);
  // Central gilded finial boss
  hrBevel(ctx, cx - 10, ringY - 8, 20, 26, ornate ? '#d4a64a' : '#475569', '#15100c', 2);
  hrRect(ctx, cx - 4, ringY + 18, 8, 8, '#c89b4b');
  // Horizontal iron/brass wheel & scrolled arms
  hrBevel(ctx, cx - halfW, ringY, width, 10, ornate ? '#b88b3d' : '#3f4b5e', '#11141c', 2);
  hrRect(ctx, cx - halfW + 4, ringY + 2, width - 8, 2, ornate ? '#fef08a' : '#94a3b8');

  // Crystal teardrop prisms when ornate
  if (ornate) {
    for (let px0 = cx - halfW + 16; px0 <= cx + halfW - 16; px0 += 24) {
      hrRect(ctx, px0, ringY + 10, 2, 6, '#bae6fd');
      hrRect(ctx, px0 - 1, ringY + 14, 4, 5, '#e0f2fe');
      hrPx(ctx, px0, ringY + 15, '#ffffff');
    }
  }

  // Candles & warm layered pixel halos
  const candleOffsets = ornate
    ? [-halfW + 8, -Math.floor(halfW * 0.56), -Math.floor(halfW * 0.22), Math.floor(halfW * 0.22), Math.floor(halfW * 0.56), halfW - 8]
    : [-halfW + 10, -Math.floor(halfW * 0.36), Math.floor(halfW * 0.36), halfW - 10];

  for (const ox of candleOffsets) {
    const x = cx + ox;
    hrRect(ctx, x - 5, ringY - 3, 10, 4, '#c89b4b');
    hrRect(ctx, x - 2, ringY - 17, 4, 14, '#fef3c7');
    const fy = ringY - 24 - (Math.sin(time * 14 + x * 0.1) > 0.2 ? 2 : 0);
    hrRect(ctx, x - 3, fy + 1, 6, 6, '#f59e0b');
    hrRect(ctx, x - 2, fy, 4, 4, '#fef08a');
    hrRect(ctx, x - 1, fy + 1, 2, 2, '#ffffff');
    drawLayeredGlow(ctx, x, ringY - 20, 42, 34, 253, 210, 88, 0.22, 3);
  }

  drawLightCone(ctx, cx, ringY + 10, width, width * 2.7, 440, 253, 210, 128, ornate ? 0.16 : 0.13);
}

function hrCandelabra(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  time: number,
  metal: 'silver' | 'brass' = 'silver'
): void {
  const mBase = metal === 'silver' ? '#cbd5e1' : '#d4a64a';
  const mHi = metal === 'silver' ? '#f8fafc' : '#fef08a';
  const mSh = metal === 'silver' ? '#64748b' : '#78480e';

  // Sculpted base & stem
  hrBevel(ctx, cx - 12, baseY - 6, 24, 6, mBase, '#1e1b24', 1);
  hrRect(ctx, cx - 3, baseY - 46, 6, 40, mBase);
  hrRect(ctx, cx - 2, baseY - 46, 2, 40, mHi);
  hrRect(ctx, cx + 2, baseY - 46, 1, 40, mSh);
  // Curved side arms
  hrRect(ctx, cx - 22, baseY - 32, 44, 4, mBase);
  hrRect(ctx, cx - 22, baseY - 32, 44, 1, mHi);
  hrRect(ctx, cx - 22, baseY - 42, 4, 12, mBase);
  hrRect(ctx, cx + 18, baseY - 42, 4, 12, mBase);

  for (const [ox, oy] of [
    [-20, -44],
    [0, -48],
    [20, -44],
  ] as const) {
    const x = cx + ox;
    const y = baseY + oy;
    hrRect(ctx, x - 5, y, 10, 3, mBase);
    hrRect(ctx, x - 2, y - 16, 4, 16, '#fffbeb');
    hrRect(ctx, x - 2, y - 16, 1, 16, '#ffffff');
    const fy = y - 23 - (Math.sin(time * 13 + x) > 0.25 ? 2 : 0);
    hrRect(ctx, x - 3, fy + 1, 6, 6, '#f59e0b');
    hrRect(ctx, x - 2, fy, 4, 4, '#fef08a');
    hrRect(ctx, x - 1, fy + 1, 2, 2, '#ffffff');
    drawLayeredGlow(ctx, x, y - 19, 36, 30, 251, 191, 36, 0.22, 3);
  }
}

function hrOilPortrait(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  furCol: string,
  coatCol: string,
  earKind: 'wolf' | 'shiba' | 'owl'
): void {
  // Ornate carved gilt frame
  hrBevel(ctx, x, y, w, h, '#c89b4b', '#261708', 2);
  hrRect(ctx, x + 4, y + 4, w - 8, h - 8, '#78480e');
  hrRect(ctx, x + 7, y + 7, w - 14, h - 14, '#1a1826');
  // Subtle dark canvas vignette
  hrRect(ctx, x + 10, y + 10, w - 20, h - 20, '#232033');
  // Corner gold rosettes
  hrRect(ctx, x + 2, y + 2, 4, 4, '#fef08a');
  hrRect(ctx, x + w - 6, y + 2, 4, 4, '#fef08a');
  hrRect(ctx, x + 2, y + h - 6, 4, 4, '#fef08a');
  hrRect(ctx, x + w - 6, y + h - 6, 4, 4, '#fef08a');

  const cx = x + Math.floor(w / 2);
  const headY = y + Math.floor(h * 0.38);
  // Aristocratic velvet shoulders & crisp ivory cravat
  hrRect(ctx, cx - 18, headY + 14, 36, h - (headY + 14 - y) - 8, coatCol);
  hrRect(ctx, cx - 16, headY + 14, 32, 4, shadeHex(coatCol, 0.22));
  hrRect(ctx, cx - 5, headY + 14, 10, 14, '#fef3c7');
  hrRect(ctx, cx - 2, headY + 20, 4, 4, '#eab308'); // cravat brooch
  // Furry ancestor head & ears
  hrEllipse(ctx, cx, headY, 12, 12, furCol);
  hrEllipse(ctx, cx, headY + 3, 7, 5, shadeHex(furCol, 0.25));
  if (earKind === 'wolf' || earKind === 'shiba') {
    hrRect(ctx, cx - 11, headY - 17, 6, 9, furCol);
    hrRect(ctx, cx + 5, headY - 17, 6, 9, furCol);
    hrRect(ctx, cx - 9, headY - 15, 3, 5, '#fca5a5');
    hrRect(ctx, cx + 6, headY - 15, 3, 5, '#fca5a5');
  } else {
    hrRect(ctx, cx - 12, headY - 13, 5, 5, shadeHex(furCol, -0.15));
    hrRect(ctx, cx + 7, headY - 13, 5, 5, shadeHex(furCol, -0.15));
  }
  // Dignified pixel eyes
  hrRect(ctx, cx - 5, headY - 2, 3, 3, '#0f172a');
  hrRect(ctx, cx + 2, headY - 2, 3, 3, '#0f172a');
  hrPx(ctx, cx - 4, headY - 2, '#ffffff');
  hrPx(ctx, cx + 3, headY - 2, '#ffffff');
}

// ============================================================================
// Room 1: hall (一楼 · 壁炉暖厅) — Native 1280×720
// ============================================================================

function drawHallRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  beginHiRes(ctx);
  try {

    // 1. Vaulted dark oak coffered castle ceiling
    hrRect(ctx, 0, 0, HR_W, 88, '#1a1212');
    hrRect(ctx, 0, 74, HR_W, 14, '#2b1b14');
    hrRect(ctx, 0, 84, HR_W, 4, '#c89b4b');
    for (let bx = 46; bx < HR_W; bx += 168) {
      hrBevel(ctx, bx, 0, 26, 86, '#3b2418', '#110a08', 2);
      // Carved corbel bracket
      hrBevel(ctx, bx - 4, 72, 34, 16, '#4c3020', '#140b07', 2);
    }

    // 2. Beveled Ashlar Stone Upper Wall + Carved Oak Wainscoting
    hrAshlarWall(ctx, 0, 88, HR_W, 270, '#3a3949', 54, 28);
    hrOakWainscot(ctx, 0, 358, HR_W, 158, '#4a2b1c', 78);

    // 3. Two Towering Gothic Arched Blizzard Windows with Crimson Velvet Drapes
    hrGothicBlizzardWindow(ctx, 148, 112, 172, 224, t, dawn, {
      arched: true,
      frost: 0.36,
      drapes: true,
      drapeColor: '#7f1d28',
    });
    hrGothicBlizzardWindow(ctx, 960, 112, 172, 224, t, dawn, {
      arched: true,
      frost: 0.36,
      drapes: true,
      drapeColor: '#7f1d28',
    });

    // 4. Sweeping Perspective-Tapered Grand Manor Staircase on Left-Back (x = 334..496)
    // Recessed dark timber stairwell backing
    hrBevel(ctx, 354, 186, 122, 330, '#2a180f', '#120a06', 2);
    // Perspective-tapered grand steps widening as they descend toward foreground + crimson runner & brass rods
    const stairSteps = 10;
    const leftRailPts: Array<{ x: number; y: number }> = [];
    const rightRailPts: Array<{ x: number; y: number }> = [];
    for (let step = 0; step < stairSteps; step++) {
      const frac = step / (stairSteps - 1);
      const sy = 212 + step * 30;
      const stepW = Math.round(112 + frac * 44);
      const sx = Math.round(415 - stepW / 2);
      // Underside step cast shadow & dark walnut riser
      hrRect(ctx, sx + 2, sy + 14, stepW - 4, 16, '#23130b');
      hrRect(ctx, sx + 2, sy + 14, stepW - 4, 4, 'rgba(8, 4, 3, 0.72)');
      // Beveled oak tread nosing
      hrBevel(ctx, sx, sy, stepW, 14, '#633923', '#1a0e08', 1);
      hrRect(ctx, sx + 3, sy + 2, stepW - 6, 2, '#915838');
      // Plush crimson stair carpet runner tapering with perspective + gold woven borders
      const runnerW = Math.round(stepW * 0.62);
      const rx = Math.round(415 - runnerW / 2);
      hrRect(ctx, rx, sy + 1, runnerW, 29, '#7a1624');
      hrRect(ctx, rx, sy + 1, runnerW, 13, '#941c2c');
      hrRect(ctx, rx + 4, sy + 1, 4, 29, '#d4a64a');
      hrRect(ctx, rx + runnerW - 8, sy + 1, 4, 29, '#d4a64a');
      hrRect(ctx, rx + 9, sy + 2, runnerW - 18, 2, '#b92638');
      // Gleaming cylindrical brass stair rod & end finials nestled in riser crease
      hrRect(ctx, rx - 6, sy + 13, runnerW + 12, 4, '#241608');
      hrRect(ctx, rx - 5, sy + 14, runnerW + 10, 2, '#c89b4b');
      hrRect(ctx, rx - 4, sy + 14, runnerW + 8, 1, '#fef08a');
      hrRect(ctx, rx - 8, sy + 13, 3, 4, '#eab308');
      hrRect(ctx, rx + runnerW + 5, sy + 13, 3, 4, '#eab308');

      // Turned vertical mahogany balusters anchored to left & right tread edges
      const lx = sx + 6;
      const rxBal = sx + stepW - 10;
      const railY = sy - 38;
      for (const bx of [lx, rxBal]) {
        hrRect(ctx, bx - 1, railY, 7, 40, '#140a06');
        hrRect(ctx, bx, railY + 1, 5, 38, '#5a331e');
        hrRect(ctx, bx + 1, railY + 2, 2, 36, '#875133');
        // Turned baluster bulge mid-collar
        hrRect(ctx, bx - 1, railY + 16, 7, 6, '#6e3f25');
        hrRect(ctx, bx, railY + 17, 3, 4, '#a66843');
      }
      leftRailPts.push({ x: lx + 2, y: railY });
      rightRailPts.push({ x: rxBal + 2, y: railY });
    }
    // Upper landing gallery rail across top of stairs
    hrBevel(ctx, 350, 174, 130, 12, '#6b3e24', '#160b06', 2);
    hrRect(ctx, 354, 176, 122, 3, '#a46741');
    // Diagonal mitered mahogany banisters sloping cleanly along both tapered stair flanks
    for (const pts of [leftRailPts, rightRailPts]) {
      const p0 = pts[0];
      const p1 = pts[pts.length - 1];
      const steps = Math.max(Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y), 1);
      for (let k = 0; k <= steps; k += 2) {
        const f = k / steps;
        const mx = Math.round(p0.x + (p1.x - p0.x) * f);
        const my = Math.round(p0.y + (p1.y - p0.y) * f);
        hrRect(ctx, mx - 5, my - 5, 10, 11, '#160b06');
        hrRect(ctx, mx - 4, my - 4, 8, 9, '#6e3e24');
        hrRect(ctx, mx - 4, my - 4, 8, 3, '#a46741');
        hrRect(ctx, mx - 3, my - 4, 4, 1, '#d9a473');
      }
    }
    // Carved square mahogany newel posts at top & bottom corners with gleaming brass orb finials
    for (const [nx, ny] of [
      [352, 170],
      [470, 170],
      [336, 446],
      [486, 446],
    ]) {
      hrBevel(ctx, nx - 7, ny, 14, 44, '#5a331e', '#140a06', 2);
      hrRect(ctx, nx - 4, ny + 4, 4, 36, '#875133');
      hrEllipse(ctx, nx, ny - 6, 8, 8, '#c89b4b');
      hrEllipse(ctx, nx - 2, ny - 8, 3, 3, '#fef08a');
    }

    // 5. Gilded Ancestral Oil Portraits on Right-Back (x = 792..940)
    hrOilPortrait(ctx, 796, 166, 66, 82, '#cbd5e1', '#3b1520', 'wolf');
    hrOilPortrait(ctx, 874, 180, 62, 76, '#d97706', '#1e293b', 'shiba');

    // 6. Towering Carved Granite Fireplace (Center x = 510..734, under hs_hearth_flue)
    hrAshlarWall(ctx, 512, 102, 220, 414, '#4e4f61', 44, 26);
    // Decorative granite corbel pillars flanking the firebox
    hrBevel(ctx, 510, 340, 34, 176, '#5c5d70', '#181720', 2);
    hrBevel(ctx, 700, 340, 34, 176, '#5c5d70', '#181720', 2);
    // Carved cedar mantelpiece with stepped molding
    hrBevel(ctx, 490, 330, 264, 22, '#5c3520', '#180d07', 2);
    hrRect(ctx, 496, 334, 252, 4, '#9a623c');
    hrRect(ctx, 496, 346, 252, 3, '#2d170d');

    // Manor Pine Coat of Arms above Mantel
    hrBevel(ctx, 594, 218, 56, 66, '#c89b4b', '#261708', 2);
    hrRect(ctx, 602, 226, 40, 50, '#182438');
    // Cedar tree emblem in silver-blue
    hrRect(ctx, 620, 234, 4, 34, '#38bdf8');
    hrRect(ctx, 614, 240, 16, 5, '#7dd3fc');
    hrRect(ctx, 610, 248, 24, 6, '#38bdf8');
    hrRect(ctx, 608, 257, 28, 6, '#0284c7');

    // Ornate Brass Mantel Clock & Flanking Candlesticks on Mantelpiece
    hrBevel(ctx, 606, 298, 32, 32, '#784421', '#1a0e07', 2);
    hrEllipse(ctx, 622, 314, 10, 10, '#fefce8');
    hrRect(ctx, 621, 307, 2, 7, '#0f172a');
    hrRect(ctx, 622, 313, 6, 2, '#991b1b');
    hrWallSconce(ctx, 528, 302, t);
    hrWallSconce(ctx, 716, 302, t);

    // Firebox interior + stone hearth apron
    hrBevel(ctx, 546, 368, 152, 148, '#171216', '#09070a', 3);
    // Subtle firebrick interior pattern
    for (let by = 376; by < 504; by += 16) {
      for (let bx = 554 + ((by / 16) % 2) * 12; bx < 688; bx += 24) {
        hrRect(ctx, bx, by, 20, 12, '#24171a');
      }
    }
    // Raised granite hearth fender slab
    hrBevel(ctx, 514, 504, 216, 14, '#5a5c6e', '#1a1922', 2);

    // Wrought-iron fire-dogs (andirons) & oak log stack
    hrRect(ctx, 566, 474, 8, 30, '#334155');
    hrEllipse(ctx, 570, 472, 6, 6, '#c89b4b');
    hrRect(ctx, 670, 474, 8, 30, '#334155');
    hrEllipse(ctx, 674, 472, 6, 6, '#c89b4b');
    hrRect(ctx, 568, 488, 108, 16, '#3d1c14');
    hrRect(ctx, 578, 480, 88, 12, '#692412');
    hrRect(ctx, 588, 488, 68, 7, '#ea580c');
    hrRect(ctx, 600, 490, 44, 4, '#fbbf24');

    // Roaring Multi-Tone 7-Tongue Pixel Hearth Flames!
    for (let f = 0; f < 7; f++) {
      const fx = 576 + f * 15;
      const fh = 26 + Math.round(Math.sin(t * 10.8 + f * 1.7) * 11 + Math.cos(t * 7.2 + f * 1.1) * 6);
      const sway = Math.round(Math.sin(t * 8.8 + f * 2.1) * 4);
      hrRect(ctx, fx + sway - 6, 486 - fh, 14, fh, '#dc2626');
      hrRect(ctx, fx + sway - 5, 486 - Math.floor(fh * 0.86), 12, Math.floor(fh * 0.86), '#ea580c');
      hrRect(ctx, fx + sway - 3, 486 - Math.floor(fh * 0.65), 8, Math.floor(fh * 0.65), '#f59e0b');
      hrRect(ctx, fx + sway - 2, 486 - Math.floor(fh * 0.4), 5, Math.floor(fh * 0.4), '#fef08a');
      if (fh > 30) {
        hrRect(ctx, fx + sway - 1, 486 - Math.floor(fh * 0.2), 2, Math.floor(fh * 0.2), '#ffffff');
      }
    }
    // Rising pixel embers inside chimney
    for (let e = 0; e < 12; e++) {
      const life = (t * 0.82 + e * 0.14) % 1;
      const ex = 574 + ((e * 29) % 94) + Math.round(Math.sin(life * 9 + e) * 7);
      const ey = Math.round(472 - life * 96);
      hrRect(ctx, ex, ey, life < 0.4 ? 3 : 2, life < 0.4 ? 3 : 2, life < 0.5 ? '#fef08a' : '#fb923c');
    }
    // Warm flickering firelight wash
    const firePulse = 0.88 + 0.12 * Math.sin(t * 8.4);
    drawLayeredGlow(ctx, 622, 464, 196 * firePulse, 114 * firePulse, 251, 146, 60, 0.29 * firePulse, 4);

    // 7. Hanging Grand Wrought-Iron Chandelier
    hrChandelier(ctx, 622, 0, 168, t, false);

    // 8. Polished Oak Floorboards + Woven Burgundy Heirloom Carpet
    hrOakFloor(ctx, 0, HR_FLOOR_TOP, HR_W, HR_SILL_Y - HR_FLOOR_TOP, '#3d2417', 16);
    hrHeirloomCarpet(ctx, 396, 534, 452, 74, '#6e1924', '#8b1f2e', '#d4a64a');

    // 9. Heavy Iron-Bound Twin-Door Secret Cellar Hatch on Far Right (smoothly slides open left & right!)
    const hatchOpen = clamp01(state.cellarHatchOpen ?? (state.cellarUnlocked ? 1 : 0));
    const hatchX = 1024;
    const hatchY = 374;
    const hatchW = 132;
    const hatchH = 142;

    // Heavy granite & riveted iron bulkhead architrave
    hrBevel(ctx, hatchX - 10, hatchY - 10, hatchW + 20, hatchH + 16, '#394152', '#0b0e16', 3);
    hrRect(ctx, hatchX - 6, hatchY - 6, hatchW + 12, 4, '#64748b');
    for (let ry = hatchY + 6; ry < hatchY + hatchH; ry += 26) {
      hrRect(ctx, hatchX - 7, ry, 4, 4, '#94a3b8');
      hrRect(ctx, hatchX + hatchW + 3, ry, 4, 4, '#94a3b8');
    }
    // Iron threshold sill projecting onto oak floorboards
    hrBevel(ctx, hatchX - 14, HR_FLOOR_TOP - 2, hatchW + 28, 16, '#475569', '#0f172a', 2);
    hrRect(ctx, hatchX - 10, HR_FLOOR_TOP, hatchW + 20, 2, '#94a3b8');

    // Recessed descending stone stairwell behind the twin doors
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(hatchX, hatchY, hatchW, hatchH);
      ctx.clip();

      hrRect(ctx, hatchX, hatchY, hatchW, hatchH, '#071412');
      hrAshlarWall(ctx, hatchX + 4, hatchY + 4, hatchW - 8, hatchH - 8, '#142a26', 28, 18);
      // Descending glowing emerald-gold granite steps
      for (let st = 0; st < 6; st++) {
        const stepInset = st * 6;
        const sy = hatchY + 34 + st * 18;
        const sw = Math.max(24, hatchW - 12 - stepInset * 2);
        const sx = hatchX + Math.floor((hatchW - sw) / 2);
        const stepCol = st % 2 === 0 ? '#1c4038' : '#15332d';
        hrBevel(ctx, sx, sy, sw, 14, stepCol, '#061411', 1);
        hrRect(ctx, sx + 2, sy + 1, sw - 4, 2, hatchOpen > 0.1 ? '#34d399' : '#2d5a4e');
      }
      if (hatchOpen > 0.04) {
        const pulse = 0.78 + 0.22 * Math.sin(t * 4.5);
        drawLightCone(
          ctx,
          hatchX + hatchW / 2,
          hatchY + 12,
          hatchW * 0.45 * hatchOpen,
          hatchW * 1.15 * hatchOpen,
          hatchH + 10,
          52,
          211,
          153,
          0.34 * hatchOpen * pulse
        );
        drawLayeredGlow(
          ctx,
          hatchX + hatchW / 2,
          hatchY + hatchH - 28,
          74 * hatchOpen,
          64 * hatchOpen,
          251,
          191,
          36,
          0.32 * hatchOpen * pulse,
          4
        );
        // Glowing emerald downward chevron sign at apex once open
        if (hatchOpen > 0.45) {
          const ca = clamp01((hatchOpen - 0.45) / 0.4);
          ctx.globalAlpha = ca;
          hrRect(ctx, hatchX + 58, hatchY + 14, 16, 4, '#6ee7b7');
          hrRect(ctx, hatchX + 61, hatchY + 18, 10, 4, '#a7f3d0');
          hrRect(ctx, hatchX + 64, hatchY + 22, 4, 4, '#fef08a');
          ctx.globalAlpha = 1;
        }
        // Rising emerald-gold dust rays drifting up from the cellar steps
        for (let m = 0; m < 10; m++) {
          const life = (t * 0.7 + m * 0.13) % 1;
          const mx = hatchX + 18 + ((m * 23) % (hatchW - 36)) + Math.round(Math.sin(life * 7 + m) * 6);
          const my = Math.round(hatchY + hatchH - 8 - life * (hatchH - 16));
          ctx.fillStyle =
            m % 2 === 0
              ? `rgba(110, 231, 183, ${(Math.sin(life * Math.PI) * 0.8 * hatchOpen).toFixed(2)})`
              : `rgba(254, 240, 138, ${(Math.sin(life * Math.PI) * 0.72 * hatchOpen).toFixed(2)})`;
          ctx.fillRect(mx, my, m % 3 === 0 ? 3 : 2, m % 3 === 0 ? 3 : 2);
        }
      }
    } finally {
      ctx.restore();
    }

    // Twin Sliding Oak & Iron Doors (clipped cleanly before the right doorway at x=1184)
    const leafW = Math.floor(hatchW / 2);
    const doorSlide = Math.round(hatchOpen * (leafW - 6));
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(hatchX - 64, hatchY - 4, hatchW + 94, hatchH + 12);
      ctx.clip();

      const drawHatchLeaf = (lx: number, isLeft: boolean) => {
        hrBevel(ctx, lx, hatchY, leafW, hatchH, '#3b2417', '#120a06', 2);
        // Vertical oak tongue-and-groove planks
        for (let px0 = lx + 12; px0 < lx + leafW - 6; px0 += 14) {
          hrRect(ctx, px0, hatchY + 4, 2, hatchH - 8, '#26150d');
          hrRect(ctx, px0 + 2, hatchY + 4, 1, hatchH - 8, '#543422');
        }
        // Heavy riveted iron horizontal bands
        for (const bandY of [hatchY + 18, hatchY + hatchH - 28]) {
          hrRect(ctx, lx + 2, bandY, leafW - 4, 10, '#334155');
          hrRect(ctx, lx + 2, bandY + 1, leafW - 4, 2, '#94a3b8');
          hrRect(ctx, lx + 2, bandY + 8, leafW - 4, 2, '#0f172a');
          for (let rx = lx + 10; rx < lx + leafW - 8; rx += 16) {
            hrRect(ctx, rx, bandY + 4, 3, 3, '#cbd5e1');
          }
        }
        // Iron pull ring near center seam
        const ringX = isLeft ? lx + leafW - 14 : lx + 10;
        hrBevel(ctx, ringX, hatchY + 62, 10, 16, '#c89b4b', '#261708', 1);
        hrRect(ctx, ringX + 2, hatchY + 66, 6, 8, '#3b2417');
        // Half of the brass emerald lock seal along the seam
        const sealX = isLeft ? lx + leafW - 8 : lx;
        hrRect(ctx, sealX, hatchY + 52, 8, 28, state.cellarUnlocked ? '#34d399' : '#94a3b8');
        hrRect(ctx, sealX + (isLeft ? 2 : 1), hatchY + 56, 5, 20, state.cellarUnlocked ? '#065f46' : '#334155');
      };

      drawHatchLeaf(hatchX - doorSlide, true);
      drawHatchLeaf(hatchX + leafW + doorSlide, false);
    } finally {
      ctx.restore();
    }

    // Iron padlock across closed seam before unlocked
    if (hatchOpen < 0.04) {
      hrBevel(ctx, hatchX + leafW - 10, hatchY + 58, 20, 22, '#64748b', '#0f172a', 2);
      hrRect(ctx, hatchX + leafW - 3, hatchY + 66, 6, 8, '#0f172a');
    }

    // Rising emerald-gold floor spillover & sliding track dust bursts
    if (hatchOpen > 0.05) {
      const pulse = 0.76 + 0.24 * Math.sin(t * 4.5);
      drawLayeredGlow(
        ctx,
        hatchX + hatchW / 2,
        HR_FLOOR_TOP + 18,
        78 * hatchOpen * pulse,
        26 * hatchOpen,
        52,
        211,
        153,
        0.34 * hatchOpen * pulse,
        4
      );
      if (hatchOpen < 0.98) {
        for (let sp = 0; sp < 8; sp++) {
          const sx = hatchX - 8 + ((sp * 27 + Math.floor(t * 90)) % (hatchW + 16));
          const sy = sp % 2 === 0 ? hatchY + 2 : HR_FLOOR_TOP - 2;
          hrRect(ctx, sx, sy - ((sp * 5) % 8), 3, 3, sp % 3 === 0 ? '#fef08a' : '#6ee7b7');
        }
      }
    }

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Room 2: corridor (二楼 · 钟塔回廊) — Native 1280×720
// ============================================================================

function drawCorridorRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  beginHiRes(ctx);
  try {

    // 1. Dramatic Vaulted Stone Gallery Ceiling & Rib Arches
    hrRect(ctx, 0, 0, HR_W, 84, '#161522');
    hrAshlarWall(ctx, 0, 84, HR_W, 274, '#252d44', 52, 28);
    // Carved gothic stone pilasters & vault ribs
    for (const px0 of [118, 388, 608, 880, 1162]) {
      hrBevel(ctx, px0 - 14, 0, 28, 84, '#373e57', '#11131e', 2);
      hrBevel(ctx, px0 - 18, 76, 36, 14, '#47506e', '#11131e', 2);
      hrBevel(ctx, px0 - 10, 90, 20, 270, '#31384f', '#121521', 2);
    }
    hrOakWainscot(ctx, 0, 358, HR_W, 158, '#3f261b', 74);

    // 2. Three Tall Gothic Arched Blizzard Windows casting cool blue moonlight bars!
    hrGothicBlizzardWindow(ctx, 168, 114, 188, 222, t, dawn, {
      arched: true,
      frost: 0.45,
      snowSpeed: 1.2,
      moonlightFloor: false,
    });
    hrGothicBlizzardWindow(ctx, 652, 114, 188, 222, t, dawn, {
      arched: true,
      frost: 0.54,
      snowSpeed: 1.35,
      drapes: true,
      drapeColor: '#5e1624',
      moonlightFloor: false,
    });
    hrGothicBlizzardWindow(ctx, 952, 114, 188, 222, t, dawn, {
      arched: true,
      frost: 0.4,
      snowSpeed: 1.15,
      moonlightFloor: false,
    });

    // 3. Hanging Ancestral Shields & Portrait between Gallery Arches
    const drawShield = (sx: number, sy: number, colA: string, colB: string) => {
      // Crossed ceremonial swords behind shield
      for (let i = -24; i <= 24; i += 2) {
        hrRect(ctx, sx + i, sy + i, 3, 3, '#94a3b8');
        hrRect(ctx, sx + i, sy - i, 3, 3, '#94a3b8');
      }
      hrBevel(ctx, sx - 18, sy - 20, 36, 32, '#c89b4b', '#1c1208', 2);
      hrRect(ctx, sx - 14, sy - 16, 14, 12, colA);
      hrRect(ctx, sx, sy - 16, 14, 12, colB);
      hrRect(ctx, sx - 14, sy - 4, 14, 12, colB);
      hrRect(ctx, sx, sy - 4, 14, 12, colA);
      hrRect(ctx, sx - 12, sy + 12, 24, 8, '#c89b4b');
      hrRect(ctx, sx - 6, sy + 20, 12, 6, '#a16207');
    };
    drawShield(608, 210, '#7f1d1d', '#1e3a5f');
    drawShield(898, 210, '#14532d', '#78350f');

    // Wall brass sconces
    hrWallSconce(ctx, 396, 248, t);
    hrWallSconce(ctx, 904, 248, t);

    // 4. Velvet-Draped Console Tables with Silver Candelabras
    const drawConsoleTable = (tx: number) => {
      hrBevel(ctx, tx, 424, 84, 92, '#472819', '#140b06', 2);
      // Velvet table scarf drape
      hrRect(ctx, tx + 10, 426, 64, 34, '#6b1624');
      hrRect(ctx, tx + 10, 456, 64, 4, '#d4a64a');
      hrCandelabra(ctx, tx + 42, 424, t, 'silver');
    };
    drawConsoleTable(564);
    drawConsoleTable(862);

    // 5. Towering Mahogany Grandfather Clock (Frozen at 23:17 -> Live ticking past 00:00 once solved!)
    const clockFixed = Boolean(state.clockFixed);
    hrBevel(ctx, 434, 134, 114, 382, '#4d2b1a', '#160b06', 3);
    // Swan-neck pediment crown + gilded finial spires
    hrBevel(ctx, 422, 118, 138, 24, '#633822', '#160b06', 2);
    hrRect(ctx, 434, 100, 10, 18, '#c89b4b');
    hrRect(ctx, 538, 100, 10, 18, '#c89b4b');
    hrRect(ctx, 485, 86, 12, 32, '#c89b4b');
    hrRect(ctx, 489, 78, 4, 8, '#fef08a');

    // Ivory Clock Face with Brass Spandrels
    hrBevel(ctx, 450, 152, 82, 82, '#c89b4b', '#261708', 2);
    hrEllipse(ctx, 491, 193, 35, 35, '#f8fafc');
    hrEllipse(ctx, 491, 193, 31, 31, clockFixed ? '#ecfdf5' : '#fffbeb');
    // 12 crisp hour markers
    for (let h = 0; h < 12; h++) {
      const ang = (h / 12) * Math.PI * 2;
      const tx = Math.round(491 + Math.cos(ang) * 26);
      const ty = Math.round(193 + Math.sin(ang) * 26);
      hrRect(ctx, tx - 1, ty - 1, 3, 3, '#1e293b');
    }

    if (clockFixed) {
      // Live ticking past 00:00 (00:01.. advancing each second with crisp ticking second hand!)
      const elapsedSec = Math.floor(t) % 3540;
      const liveMin = 1 + Math.floor(elapsedSec / 60);
      const liveSec = elapsedSec % 60;
      const hourAng = -Math.PI / 2 + ((liveMin / 60) * Math.PI * 2) / 12;
      const minAng = -Math.PI / 2 + ((liveMin + liveSec / 60) / 60) * Math.PI * 2;
      const secAng = -Math.PI / 2 + (liveSec / 60) * Math.PI * 2;

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(491, 193);
      ctx.lineTo(Math.round(491 + Math.cos(hourAng) * 18), Math.round(193 + Math.sin(hourAng) * 18));
      ctx.stroke();

      ctx.strokeStyle = '#047857';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(491, 193);
      ctx.lineTo(Math.round(491 + Math.cos(minAng) * 25), Math.round(193 + Math.sin(minAng) * 25));
      ctx.stroke();

      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(491, 193);
      ctx.lineTo(Math.round(491 + Math.cos(secAng) * 27), Math.round(193 + Math.sin(secAng) * 27));
      ctx.stroke();
      hrEllipse(ctx, 491, 193, 4, 4, '#10b981');

      // Crisp brass plaque ticking live past 00:00
      const colon = Math.floor(t * 2) % 2 === 0 ? ':' : ' ';
      const dispTime = `00${colon}${String(liveMin).padStart(2, '0')}`;
      hrBevel(ctx, 456, 240, 70, 24, '#08221c', '#34d399', 2);
      ctx.fillStyle = '#6ee7b7';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(dispTime, 491, 253);
    } else {
      // Frozen at 23:17! Hour hand (~11:17) & Minute hand (17 min)
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(491, 193);
      ctx.lineTo(481, 173);
      ctx.stroke();
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(491, 193);
      ctx.lineTo(517, 199);
      ctx.stroke();
      hrEllipse(ctx, 491, 193, 4, 4, '#b45309');

      // Crisp brass plaque reading "23:17"
      hrBevel(ctx, 456, 240, 70, 24, '#1b1824', '#c89b4b', 2);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('23:17', 491, 253);
    }

    // Glass Pendulum Case with Visible Interlocking Brass Gears & (conditional) Stuck Golden Hairpin!
    hrBevel(ctx, 456, 272, 70, 210, '#16131c', clockFixed ? '#34d399' : '#7c4d2b', 2);
    if (clockFixed) {
      const cPulse = 0.78 + 0.22 * Math.sin(t * 3.14);
      drawLayeredGlow(ctx, 491, 380, 44, 86, 16, 185, 129, 0.2 * cPulse, 3);
    }
    // Visible brass clockwork gears at top of glass case (rotate smoothly once solved!)
    const drawGear = (gx: number, gy: number, r: number, col: string, spin = 0) => {
      ctx.save();
      try {
        ctx.translate(gx, gy);
        if (spin !== 0) ctx.rotate(spin);
        hrEllipse(ctx, 0, 0, r, r, col);
        hrEllipse(ctx, 0, 0, Math.max(2, r - 4), Math.max(2, r - 4), '#16131c');
        hrRect(ctx, -r - 2, -1, (r + 2) * 2, 2, col);
        hrRect(ctx, -1, -r - 2, 2, (r + 2) * 2, col);
      } finally {
        ctx.restore();
      }
    };
    drawGear(478, 294, 11, '#c89b4b', clockFixed ? t * 1.4 : 0);
    drawGear(502, 304, 9, '#eab308', clockFixed ? -t * 1.8 : 0);

    // Brass pendulum rod & disc (frozen motionless until solved -> smooth rhythmic swing!)
    ctx.save();
    try {
      ctx.translate(491, 286);
      if (clockFixed) {
        ctx.rotate(Math.sin(t * Math.PI) * 0.16);
      }
      hrRect(ctx, -2, 0, 4, 134, '#c89b4b');
      hrEllipse(ctx, 0, 148, 18, 18, '#b45309');
      hrEllipse(ctx, 0, 148, 15, 15, '#eab308');
      hrEllipse(ctx, -4, 144, 6, 6, '#fef08a');
    } finally {
      ctx.restore();
    }

    // Glinting brass hairpin wedging the pendulum rod — visibly REMOVED once solved!
    if (!clockFixed) {
      hrRect(ctx, 493, 354, 24, 4, '#facc15');
      hrRect(ctx, 510, 352, 6, 3, '#ffffff');
    }
    // Subtle glass reflection diagonal
    ctx.fillStyle = 'rgba(224, 242, 254, 0.08)';
    ctx.fillRect(462, 278, 6, 196);

    // 6. Checkered Marble-and-Slate Gallery Floor Tiles (y = 516..636)
    const tileH = 20;
    const tileW = 48;
    for (let row = 0; row < 6; row++) {
      const ty = HR_FLOOR_TOP + row * tileH;
      const perspOff = row * 12;
      for (let tx = -tileW * 2; tx < HR_W + tileW * 2; tx += tileW) {
        const idx = Math.floor((tx + tileW * 2) / tileW) + row;
        const isLight = idx % 2 === 0;
        const drawX = tx - (perspOff % (tileW * 2));
        const baseTile = isLight ? '#c8d2de' : '#283044';
        hrRect(ctx, drawX, ty, tileW, tileH, baseTile);
        hrRect(ctx, drawX, ty, tileW, 2, isLight ? '#e2e8f0' : '#36415c');
        hrRect(ctx, drawX, ty + tileH - 1, tileW, 1, '#141824');
        hrRect(ctx, drawX, ty, 1, tileH, '#141824');
        // Subtle marble vein on light tiles
        if (isLight && hash2d(tx, row * 13) > 0.5) {
          hrRect(ctx, drawX + 10, ty + 7, 14, 1, '#94a3b8');
          hrRect(ctx, drawX + 20, ty + 8, 8, 1, '#94a3b8');
        }
      }
    }

    // Cool Blue Moonlight Bars falling from all 3 arched windows across the checkered floor!
    for (const wx of [168, 652, 952]) {
      const moonR = Math.round(lerpNum(125, 253, dawn));
      const moonG = Math.round(lerpNum(211, 224, dawn));
      const moonB = Math.round(lerpNum(252, 148, dawn));
      ctx.fillStyle = `rgba(${moonR},${moonG},${moonB},${(0.16 + dawn * 0.08).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(wx + 10, HR_FLOOR_TOP + 2);
      ctx.lineTo(wx + 178, HR_FLOOR_TOP + 2);
      ctx.lineTo(wx + 122, HR_SILL_Y - 2);
      ctx.lineTo(wx - 46, HR_SILL_Y - 2);
      ctx.closePath();
      ctx.fill();
    }

    // Royal Navy & Gold Runner Strip along corridor center
    hrHeirloomCarpet(ctx, 92, 540, 1096, 56, '#1a2744', '#23365e', '#c89b4b');

    // Glistening Melting Snow Bootprints leading toward the frosty window latch!
    const prints = [
      { x: 592, y: 558 },
      { x: 636, y: 546 },
      { x: 684, y: 556 },
      { x: 728, y: 542 },
      { x: 764, y: 534 },
    ];
    for (const fp of prints) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.58)';
      ctx.fillRect(fp.x, fp.y, 20, 10);
      ctx.fillRect(fp.x + 16, fp.y + 2, 6, 6);
      ctx.fillStyle = 'rgba(240, 249, 255, 0.85)';
      ctx.fillRect(fp.x + 4, fp.y + 2, 8, 4);
    }

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Room 3: study (二楼 · 典藏密室书房) — Native 1280×720
// ============================================================================

function drawStudyRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  beginHiRes(ctx);
  try {

    // 1. Coffered Walnut Ceiling & Rich Walnut-Paneled Library Walls
    hrRect(ctx, 0, 0, HR_W, 84, '#1c1211');
    hrRect(ctx, 0, 74, HR_W, 10, '#3b2116');
    hrRect(ctx, 0, 82, HR_W, 3, '#c89b4b');
    hrOakWainscot(ctx, 0, 84, HR_W, 432, '#3c2117', 96);

    // 2. Floor-to-Ceiling Mahogany Bookshelves Packed with Leather Volumes (Left & Right)
    const drawBookshelf = (bx: number, bw: number) => {
      hrBevel(ctx, bx, 90, bw, 426, '#4c2818', '#150a05', 3);
      // Decorative cornice crown
      hrBevel(ctx, bx - 6, 84, bw + 12, 16, '#5e331f', '#150a05', 2);
      hrRect(ctx, bx - 2, 96, bw + 4, 2, '#c89b4b');

      const bookColors = [
        '#7f1d1d',
        '#1e3a5f',
        '#14532d',
        '#78350f',
        '#4c1d95',
        '#92400e',
        '#334155',
        '#831843',
      ];
      for (let sy = 112; sy < 476; sy += 66) {
        // Shelf plank
        hrBevel(ctx, bx + 6, sy + 48, bw - 12, 10, '#361b10', '#120805', 1);
        // Dark recess behind books
        hrRect(ctx, bx + 8, sy, bw - 16, 48, '#1a0e09');
        let cx = bx + 12;
        let idx = 0;
        while (cx < bx + bw - 22) {
          const hv = hash2d(cx, sy * 3);
          const w = 10 + Math.floor(hv * 10);
          const h = 30 + Math.floor(hash2d(sy, cx) * 16);
          const col = bookColors[(idx + Math.floor(sy / 17)) % bookColors.length];
          hrRect(ctx, cx, sy + 48 - h, w, h, col);
          hrRect(ctx, cx, sy + 48 - h, 2, h, shadeHex(col, 0.2));
          hrRect(ctx, cx + w - 2, sy + 48 - h, 2, h, shadeHex(col, -0.3));
          // Gold embossed spine bands
          hrRect(ctx, cx + 2, sy + 48 - h + 6, w - 4, 2, '#eab308');
          if (h > 36) {
            hrRect(ctx, cx + 2, sy + 48 - 10, w - 4, 2, '#d4a64a');
          }
          cx += w + 2;
          idx += 1;
        }
      }
    };
    drawBookshelf(108, 266);

    // 2B. Hidden Icy-Blue Secret Chamber behind Right Mahogany Bookshelf (revealed when bookshelfSlide 0..1!)
    const bsSlide = clamp01(state.bookshelfSlide ?? 0);
    const bsShift = Math.round(bsSlide * 88); // +88 hi-res px (+44 logical px)

    // Grooved brass floor rail beneath right bookshelf
    hrRect(ctx, 902, HR_FLOOR_TOP - 4, 282, 4, '#24140d');
    hrRect(ctx, 904, HR_FLOOR_TOP - 3, 278, 2, '#92672d');

    // Recessed secret stone chamber (x = 906..1012, y = 104..516)
    if (bsSlide > 0.005) {
      const chX = 906;
      const chY = 104;
      const chW = 104;
      const chH = 412;
      hrBevel(ctx, chX - 4, chY - 4, chW + 8, chH + 4, '#263447', '#0a0f1a', 3);
      hrAshlarWall(ctx, chX, chY, chW, chH, '#1b2c42', 32, 22);
      // Arch iron rivets along inner stone vault
      for (let ry = chY + 14; ry < chY + chH - 12; ry += 32) {
        hrRect(ctx, chX + 4, ry, 4, 4, '#64748b');
        hrRect(ctx, chX + chW - 8, ry, 4, 4, '#64748b');
      }

      // Hidden Chimney-Flue Rope Pulley Wheel & Hanging Brass Counterweight!
      const pulX = chX + 46;
      const pulY = chY + 62;
      hrRect(ctx, pulX - 3, chY + 6, 6, 56, '#475569');
      hrEllipse(ctx, pulX, pulY, 18, 18, '#64748b');
      hrEllipse(ctx, pulX, pulY, 13, 13, '#1e293b');
      hrRect(ctx, pulX - 15, pulY - 1, 30, 3, '#94a3b8');
      hrRect(ctx, pulX - 1, pulY - 15, 3, 30, '#94a3b8');
      hrEllipse(ctx, pulX, pulY, 5, 5, '#eab308');
      // Braided copper-hemp chimney flue ropes + weighted brass plumb bob
      const bobY = Math.round(chY + 154 - bsSlide * 26 + Math.sin(t * 2.4) * 2);
      hrRect(ctx, pulX - 13, pulY, 3, 198, '#d97706');
      hrRect(ctx, pulX + 10, pulY, 3, bobY - pulY, '#f59e0b');
      hrBevel(ctx, pulX + 4, bobY, 15, 32, '#c89b4b', '#2b1b0a', 2);
      hrRect(ctx, pulX + 7, bobY + 4, 3, 24, '#fef08a');

      // Stone Niche Shelf holding the Dusty 1896 Patent Ledger & Wax-Sealed Blueprint!
      hrBevel(ctx, chX + 8, chY + 236, chW - 16, 12, '#334155', '#0f172a', 2);
      // Dusty crimson-and-gold patent ledger
      hrBevel(ctx, chX + 14, chY + 214, 50, 22, '#7f1d1d', '#1c0808', 2);
      hrRect(ctx, chX + 18, chY + 218, 42, 3, '#eab308');
      hrRect(ctx, chX + 18, chY + 225, 34, 2, '#fde68a');
      hrEllipse(ctx, chX + 54, chY + 228, 4, 4, '#dc2626'); // red wax seal
      // Rolled patent blueprint beside ledger
      hrBevel(ctx, chX + 66, chY + 220, 24, 14, '#1d4ed8', '#0f172a', 1);
      hrRect(ctx, chX + 70, chY + 224, 16, 2, '#bae6fd');

      // Cold stone steps descending into the secret chimney passage
      for (let st = 0; st < 4; st++) {
        hrBevel(ctx, chX + 10 + st * 4, chY + 340 + st * 18, chW - 20 - st * 8, 14, '#24374f', '#0a121e', 1);
        hrRect(ctx, chX + 12 + st * 4, chY + 342 + st * 18, chW - 24 - st * 8, 2, '#38bdf8');
      }

      // Glowing icy-blue chill aura + animated frosty draft wisps
      const icyPulse = 0.78 + 0.22 * Math.sin(t * 3.8);
      drawLayeredGlow(ctx, chX + 46, chY + 220, 74 * bsSlide * icyPulse, 138 * bsSlide, 56, 189, 248, 0.34 * bsSlide * icyPulse, 4);
      for (let d = 0; d < 7; d++) {
        const p = (t * 0.72 + d * 0.16) % 1;
        const dx = chX + 14 + Math.round(Math.sin(p * 6 + d) * 18 + (d * 11) % 52);
        const dy = Math.round(chY + chH - 24 - p * 270);
        ctx.fillStyle = `rgba(186, 230, 253, ${(Math.sin(p * Math.PI) * 0.72 * bsSlide).toFixed(2)})`;
        ctx.fillRect(dx, dy, 12, 2);
        ctx.fillRect(dx + 4, dy - 2, 6, 2);
      }
    }

    // Sliding Right Mahogany Bookshelf (clips cleanly before the right attic doorway at x = 1188!)
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(898, 76, 290, 444);
      ctx.clip();
      drawBookshelf(906 + bsShift, 248);
    } finally {
      ctx.restore();
    }

    // Mechanical dust puffs along the rail & cornice while the bookshelf is sliding
    if (bsSlide > 0.02 && bsSlide < 0.98) {
      for (let m = 0; m < 10; m++) {
        const mx = 908 + bsShift + ((m * 19) % 44) - 22;
        const my = m % 2 === 0 ? HR_FLOOR_TOP - 6 - ((m * 7) % 16) : 96 + ((m * 9) % 24);
        ctx.fillStyle = m % 3 === 0 ? 'rgba(186, 230, 253, 0.85)' : 'rgba(253, 224, 71, 0.75)';
        ctx.fillRect(mx, my, 3, 3);
      }
    }

    // 2C. Interactive Brass Lion-Head Candle Sconce Lever (黄铜狮头烛台机关扳手) beside Right Bookshelf!
    // Visibly rotates from angled UP-RIGHT (bsSlide = 0, dim amber jewel) down to locked DOWN-LEFT (bsSlide = 1, glowing emerald jewel)!
    const lvX = 886;
    const lvY = 316;
    const leverLockedDown = bsSlide >= 0.5;
    // Optional hint halo only when showHints is enabled
    if (state.showHints && bsSlide < 0.1) {
      const invPulse = 0.7 + 0.3 * Math.sin(t * 4.4);
      drawLayeredGlow(ctx, lvX, lvY, 34 * invPulse, 34 * invPulse, 56, 189, 248, 0.28 * invPulse, 3);
    }
    // Ornate brass lion-head medallion backplate
    hrEllipse(ctx, lvX, lvY, 15, 15, '#78480e');
    hrEllipse(ctx, lvX, lvY, 13, 13, '#c89b4b');
    // Lion mane notched crown pixels
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      hrRect(ctx, Math.round(lvX + Math.cos(ang) * 12) - 2, Math.round(lvY + Math.sin(ang) * 12) - 2, 4, 4, '#eab308');
    }
    hrEllipse(ctx, lvX, lvY, 9, 9, '#facc15');
    hrRect(ctx, lvX - 5, lvY - 4, 3, 2, '#451a03'); // lion eyes
    hrRect(ctx, lvX + 2, lvY - 4, 3, 2, '#451a03');

    // Central medallion jewel: dim amber (unpulled) -> glowing emerald (locked DOWN-LEFT)!
    if (leverLockedDown) {
      const gemPulse = 0.78 + 0.22 * Math.sin(t * 5.2);
      hrEllipse(ctx, lvX, lvY + 2, 5, 5, '#065f46');
      hrEllipse(ctx, lvX, lvY + 2, 3, 3, '#10b981');
      hrRect(ctx, lvX - 1, lvY + 1, 2, 2, '#ecfdf5');
      drawLayeredGlow(ctx, lvX, lvY + 2, 26 * gemPulse, 26 * gemPulse, 16, 185, 129, 0.36 * gemPulse, 3);
    } else {
      hrEllipse(ctx, lvX, lvY + 2, 5, 5, '#451a03');
      hrEllipse(ctx, lvX, lvY + 2, 3, 3, '#b45309');
      hrRect(ctx, lvX - 1, lvY + 1, 1, 1, '#fde68a');
    }

    // Pivoting brass candle sconce lever arm: sweeps unmistakably from UP-RIGHT (-0.72 rad) down to locked DOWN-LEFT (+2.36 rad)!
    const leverAngle = lerpNum(-0.72, 2.36, bsSlide);
    ctx.save();
    try {
      ctx.translate(lvX, lvY + 3);
      ctx.rotate(leverAngle);
      // Brass lever shaft & grip ring
      hrBevel(ctx, -3, -3, 36, 7, '#c89b4b', '#2b1b0a', 1);
      hrRect(ctx, 2, -1, 28, 2, '#fef08a');
      hrEllipse(ctx, 32, 0, 5, 5, leverLockedDown ? '#34d399' : '#d97706');
    } finally {
      ctx.restore();
    }

    // Upright brass candle bobeche & flickering candle mounted at lever tip!
    const tipX = Math.round(lvX + Math.cos(leverAngle) * 30);
    const tipY = Math.round(lvY + 3 + Math.sin(leverAngle) * 30);
    hrBevel(ctx, tipX - 7, tipY - 3, 14, 5, '#eab308', '#2b1b0a', 1);
    hrRect(ctx, tipX - 3, tipY - 16, 6, 13, '#fef3c7');
    hrRect(ctx, tipX - 3, tipY - 16, 2, 13, '#ffffff');
    const flY = tipY - 23 - (Math.sin(t * 14) > 0.2 ? 2 : 0);
    hrRect(ctx, tipX - 3, flY + 1, 6, 6, leverLockedDown ? '#10b981' : '#f97316');
    hrRect(ctx, tipX - 2, flY, 4, 5, leverLockedDown ? '#a7f3d0' : '#fef08a');
    hrRect(ctx, tipX - 1, flY + 1, 2, 3, '#ffffff');
    drawLayeredGlow(
      ctx,
      tipX,
      tipY - 16,
      38,
      32,
      leverLockedDown ? 52 : 251,
      leverLockedDown ? 211 : 191,
      leverLockedDown ? 153 : 36,
      0.28,
      3
    );

    // 3. Rolling Brass Library Ladder on Left Bookshelf
    hrRect(ctx, 104, 104, 274, 5, '#c89b4b');
    hrRect(ctx, 104, 104, 274, 2, '#fef08a');
    hrBevel(ctx, 294, 102, 8, 414, '#a16207', '#261405', 1);
    hrBevel(ctx, 340, 102, 8, 414, '#a16207', '#261405', 1);
    for (let ly = 140; ly < 498; ly += 38) {
      hrBevel(ctx, 298, ly, 46, 6, '#ca8a04', '#261405', 1);
    }
    // Brass roller hooks at top
    hrEllipse(ctx, 298, 106, 6, 6, '#eab308');
    hrEllipse(ctx, 344, 106, 6, 6, '#eab308');

    // 4. Blizzard-Frosted Mullioned Bay Window (Upper Center-Left)
    hrGothicBlizzardWindow(ctx, 408, 106, 146, 174, t, dawn, {
      arched: false,
      frost: 0.38,
      drapes: true,
      drapeColor: '#144336',
    });

    // 5. Warm Study Stone Fireplace with Secret Rotating Flue Draft (Center-Right x = 632..860)
    hrAshlarWall(ctx, 634, 122, 224, 394, '#4e4858', 40, 26);
    hrBevel(ctx, 616, 330, 260, 22, '#5c331e', '#180c06', 2);
    hrRect(ctx, 622, 334, 248, 3, '#9a623c');
    // Oil landscape above study hearth
    hrBevel(ctx, 690, 176, 112, 84, '#c89b4b', '#261708', 2);
    hrRect(ctx, 698, 184, 96, 68, '#1e293b');
    hrRect(ctx, 698, 222, 96, 30, '#334155');
    hrEllipse(ctx, 766, 202, 9, 9, '#fef08a');
    hrWallSconce(ctx, 650, 286, t);
    hrWallSconce(ctx, 842, 286, t);

    // Firebox with banked embers, menacing un-disarmed chimney blade glint & curling secret-draft ribbons!
    hrBevel(ctx, 672, 368, 148, 146, '#171115', '#090608', 3);
    if (bsSlide < 0.5) {
      // Armed dark-steel hidden chimney blade teeth lurking inside upper soot recess!
      const bladeGlint = 0.55 + 0.45 * Math.sin(t * 5.5);
      for (let bx = 686; bx <= 796; bx += 22) {
        hrRect(ctx, bx, 372, 10, 12, '#334155');
        hrRect(ctx, bx + 2, 384, 6, 8, '#94a3b8');
        hrRect(ctx, bx + 4, 392, 2, 4, bladeGlint > 0.72 ? '#f8fafc' : '#cbd5e1');
      }
      if (state.showHints) {
        drawLayeredGlow(ctx, 746, 408, 66 * bladeGlint, 38, 225, 29, 72, 0.22 * bladeGlint, 3);
      }
    }
    hrRect(ctx, 692, 484, 108, 20, '#431407');
    hrRect(ctx, 708, 480, 76, 12, '#c2410c');
    hrRect(ctx, 722, 484, 48, 6, '#f97316');
    drawLayeredGlow(ctx, 746, 476, 92, 58, 251, 146, 60, 0.24, 3);
    // Subtle icy-blue secret-draft air ribbons emerging from behind the stone backplate!
    for (let d = 0; d < 8; d++) {
      const prog = (t * 0.65 + d * 0.14) % 1;
      const dx = 744 + Math.sin(prog * 6.5 + d) * 34;
      const dy = 464 - prog * 108;
      ctx.fillStyle = `rgba(186, 230, 253, ${(Math.sin(prog * Math.PI) * 0.6).toFixed(2)})`;
      ctx.fillRect(Math.round(dx), Math.round(dy), 16, 3);
      ctx.fillRect(Math.round(dx + 8), Math.round(dy - 3), 10, 2);
    }

    // 6. Green-Felt Mahogany Writing Desk with Glowing Emerald Banker's Lamp, Wax Seal & Ledger (x = 342..458)
    hrBevel(ctx, 344, 422, 114, 94, '#522e1b', '#170b06', 2);
    hrRect(ctx, 354, 424, 94, 12, '#14532d'); // emerald baize writing felt
    hrRect(ctx, 356, 426, 90, 8, '#166534');
    // Brass-handled desk drawers
    hrBevel(ctx, 354, 444, 44, 24, '#422314', '#140905', 1);
    hrBevel(ctx, 404, 444, 44, 24, '#422314', '#140905', 1);
    hrRect(ctx, 372, 454, 8, 4, '#eab308');
    hrRect(ctx, 422, 454, 8, 4, '#eab308');
    // Locked leather ledger + red wax-seal stamp + fountain pen
    hrBevel(ctx, 356, 412, 34, 12, '#7f1d1d', '#1c0808', 1);
    hrRect(ctx, 386, 416, 4, 4, '#eab308'); // brass lock clasp
    hrRect(ctx, 396, 414, 8, 10, '#dc2626'); // red wax seal stamp handle
    hrRect(ctx, 395, 422, 10, 3, '#c89b4b');
    hrRect(ctx, 410, 418, 18, 3, '#0f172a'); // fountain pen
    hrRect(ctx, 426, 418, 4, 2, '#fef08a'); // gold nib
    // Glowing Emerald Banker's Lamp
    hrRect(ctx, 422, 392, 6, 30, '#c89b4b');
    hrBevel(ctx, 414, 418, 22, 6, '#a16207', '#241405', 1);
    hrBevel(ctx, 408, 376, 34, 18, '#15803d', '#052e16', 2);
    hrRect(ctx, 412, 380, 26, 5, '#4ade80');
    drawLayeredGlow(ctx, 425, 404, 72, 54, 74, 222, 128, 0.24, 3);

    // 7. Velvet Display Pedestal with Shattered Glass Case (x = 468..556, under hs_study_draft!)
    hrBevel(ctx, 468, 398, 88, 118, '#4a2819', '#140a06', 2);
    hrBevel(ctx, 476, 416, 72, 86, '#3a1f13', '#140a06', 1);
    hrRect(ctx, 476, 404, 72, 16, '#881b28'); // crimson velvet cushion
    hrRect(ctx, 498, 408, 28, 8, '#450a0a'); // empty pocket-watch cradle indent
    // Jagged broken glass display case walls
    ctx.fillStyle = 'rgba(207, 250, 254, 0.5)';
    ctx.fillRect(472, 348, 4, 52);
    ctx.fillRect(548, 364, 4, 36);
    ctx.fillRect(472, 348, 28, 4);
    ctx.fillRect(524, 364, 28, 4);
    // Sparkling inward-fallen glass shards
    for (let s = 0; s < 16; s++) {
      const sx = 476 + ((s * 17) % 72);
      const sy = 402 + ((s * 11) % 20);
      const glint = Math.sin(t * 5.2 + s * 2.1) > 0.35 ? '#ffffff' : '#bae6fd';
      hrRect(ctx, sx, sy, 3, 2, glint);
      hrRect(ctx, sx + 2, sy + 2, 2, 2, '#7dd3fc');
    }

    // Torn Wax-Sealed Parchment Note peeking beside the fireplace!
    hrBevel(ctx, 586, 474, 44, 24, '#fef3c7', '#78350f', 2);
    hrRect(ctx, 594, 482, 22, 2, '#92400e');
    hrRect(ctx, 594, 488, 26, 2, '#92400e');
    hrEllipse(ctx, 620, 486, 5, 5, '#dc2626');
    hrPx(ctx, 619, 484, '#fca5a5');

    // 8. Walnut Parquet Floor + Emerald Persian Library Carpet
    hrOakFloor(ctx, 0, HR_FLOOR_TOP, HR_W, HR_SILL_Y - HR_FLOOR_TOP, '#382016', 16);
    hrHeirloomCarpet(ctx, 284, 534, 712, 74, '#113c31', '#185445', '#d4a64a');

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Room 4: dining (一楼 · 烛光宴会厅) — Native 1280×720
// ============================================================================

function drawDiningRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  beginHiRes(ctx);
  try {

    // 1. Dark Timber Ceiling Beams + Rich Crimson Damask Wallpaper + Mahogany Wainscot
    hrRect(ctx, 0, 0, HR_W, 84, '#1e0f15');
    for (let bx = 52; bx < HR_W; bx += 164) {
      hrBevel(ctx, bx, 0, 24, 84, '#361d17', '#110809', 2);
    }
    hrRect(ctx, 0, 84, HR_W, 274, '#4d1421');
    // Subtle repeating pixel damask fleur-de-lis pattern
    for (let dx = 20; dx < HR_W; dx += 36) {
      for (let dy = 96; dy < 350; dy += 36) {
        hrRect(ctx, dx + 2, dy, 4, 10, '#5f1929');
        hrRect(ctx, dx, dy + 3, 8, 4, '#5f1929');
        hrRect(ctx, dx + 3, dy + 4, 2, 2, '#7a2235');
      }
    }
    hrOakWainscot(ctx, 0, 358, HR_W, 158, '#3b2116', 78);

    // 2. Two Tall Arched Frost Windows with Crimson Velvet Drapes
    hrGothicBlizzardWindow(ctx, 180, 108, 194, 228, t, dawn, {
      arched: true,
      frost: 0.36,
      drapes: true,
      drapeColor: '#6b1422',
    });
    hrGothicBlizzardWindow(ctx, 892, 108, 194, 228, t, dawn, {
      arched: true,
      frost: 0.36,
      drapes: true,
      drapeColor: '#6b1422',
    });

    // 3. Antique Silverware Sideboard Cabinet & Framed Winter Oil Landscape (Center Back)
    hrBevel(ctx, 446, 304, 376, 212, '#472517', '#140a06', 3);
    hrBevel(ctx, 462, 322, 160, 78, '#341a10', '#120805', 2);
    hrBevel(ctx, 646, 322, 160, 78, '#341a10', '#120805', 2);
    // Gleaming silver pitchers & plates on sideboard top
    hrBevel(ctx, 480, 278, 22, 26, '#cbd5e1', '#334155', 1);
    hrRect(ctx, 484, 282, 4, 18, '#ffffff');
    hrEllipse(ctx, 760, 290, 16, 14, '#e2e8f0');
    hrEllipse(ctx, 760, 290, 10, 9, '#94a3b8');

    // Grand Alpine Landscape Painting above Sideboard (stepped pixel snowy peaks & pine silhouette!)
    hrBevel(ctx, 542, 138, 184, 128, '#c89b4b', '#2b1b0a', 3);
    hrBevel(ctx, 550, 146, 168, 112, '#8c6222', '#1f1307', 2);
    // Winter twilight sky bands + pale alpine moon & stars
    hrRect(ctx, 556, 152, 156, 100, '#132036');
    hrRect(ctx, 556, 176, 156, 34, '#1e3352');
    hrRect(ctx, 556, 206, 156, 46, '#243b59');
    hrEllipse(ctx, 686, 170, 8, 8, '#fef9c3');
    hrPx(ctx, 578, 164, '#e2e8f0');
    hrPx(ctx, 610, 158, '#bae6fd');
    hrPx(ctx, 654, 162, '#e2e8f0');
    // Distant misty alpine ridge (stepped integer pixel slices)
    const drawSteppedPeak = (
      peakX: number,
      peakY: number,
      baseY: number,
      halfW: number,
      litCol: string,
      shadowCol: string
    ) => {
      const height = Math.max(1, baseY - peakY);
      for (let dy = 0; dy < height; dy += 2) {
        const frac = dy / height;
        const span = Math.max(2, Math.round(halfW * frac));
        const litSpan = Math.max(1, Math.round(span * 0.95));
        hrRect(ctx, peakX - span, peakY + dy, litSpan, 2, litCol);
        hrRect(ctx, peakX, peakY + dy, span, 2, shadowCol);
      }
    };
    drawSteppedPeak(592, 184, 224, 36, '#64748b', '#334155');
    drawSteppedPeak(668, 178, 224, 42, '#94a3b8', '#475569');
    // Grand central snow-capped Alpine peak with sunlit left face & icy-blue shadowed right face
    drawSteppedPeak(632, 162, 226, 54, '#f1f5f9', '#94a3b8');
    drawSteppedPeak(632, 188, 226, 54, '#cbd5e1', '#475569');
    // Frozen mountain valley lake reflection
    hrRect(ctx, 556, 224, 156, 28, '#1b2f47');
    hrRect(ctx, 588, 228, 76, 3, '#94a3b8');
    hrRect(ctx, 604, 234, 48, 2, '#64748b');
    // Stepped pixel evergreen pine forest silhouette framing the painting foreground
    const pineXs = [564, 576, 590, 604, 668, 682, 696, 706];
    for (let i = 0; i < pineXs.length; i++) {
      const ptx = pineXs[i];
      const ph = 18 + (i % 3) * 6;
      const basePy = 252;
      for (let tier = 0; tier < 4; tier++) {
        const tw = 4 + tier * 4;
        const ty = basePy - ph + tier * Math.floor(ph / 4);
        hrRect(ctx, ptx - Math.floor(tw / 2), ty, tw, Math.ceil(ph / 4) + 1, '#0c1a1c');
        hrRect(ctx, ptx - Math.floor(tw / 2), ty, Math.max(2, Math.floor(tw / 2)), 2, '#1e3a3a');
      }
    }
    hrWallSconce(ctx, 464, 224, t);
    hrWallSconce(ctx, 808, 224, t);

    // 4. Sculpted High-Back Carved Mahogany & Velvet Banquet Chairs behind the Table
    for (const chx of [444, 548, 654, 760, 840]) {
      // Turned outer mahogany stiles & carved arch crest rail
      hrBevel(ctx, chx - 22, 344, 44, 62, '#4a2616', '#140905', 2);
      hrBevel(ctx, chx - 16, 336, 32, 12, '#5c311d', '#140905', 2);
      // Gilded carved crest crown & corner finials
      hrRect(ctx, chx - 6, 332, 12, 6, '#c89b4b');
      hrRect(ctx, chx - 3, 330, 6, 3, '#fef08a');
      hrEllipse(ctx, chx - 20, 342, 4, 4, '#c89b4b');
      hrEllipse(ctx, chx + 20, 342, 4, 4, '#c89b4b');
      // Tufted crimson velvet backrest medallion + brass nailhead border studs
      hrBevel(ctx, chx - 14, 350, 28, 48, '#7a1624', '#26080c', 2);
      hrRect(ctx, chx - 10, 354, 20, 40, '#991b2b');
      hrRect(ctx, chx - 7, 357, 6, 30, '#b92638'); // velvet sheen
      hrPx(ctx, chx, 366, '#450a0a'); // deep tuft button
      hrPx(ctx, chx, 380, '#450a0a');
      for (let ny = 354; ny <= 392; ny += 10) {
        hrPx(ctx, chx - 12, ny, '#eab308');
        hrPx(ctx, chx + 11, ny, '#eab308');
      }
    }

    // 5. Long Crimson-Cloth Oak Banquet Table with Draped Brocade Table Runner (x = 368..914, under hs_warm_teacup!)
    hrBevel(ctx, 392, 464, 22, 56, '#2b160d', '#0f0704', 2);
    hrBevel(ctx, 868, 464, 22, 56, '#2b160d', '#0f0704', 2);
    hrBevel(ctx, 370, 402, 544, 72, '#7f1d1d', '#2b080a', 3);
    // Subtle pleated crimson tablecloth shadow folds along front skirt
    for (let fx = 396; fx < 890; fx += 46) {
      hrRect(ctx, fx, 434, 4, 34, '#5c1115');
      hrRect(ctx, fx + 4, 434, 3, 34, '#991b2b');
    }
    // Crisp ivory tabletop cloth + gold brocade edge trim
    hrRect(ctx, 380, 406, 524, 22, '#f8fafc');
    hrRect(ctx, 380, 426, 524, 3, '#e2e8f0');
    hrRect(ctx, 380, 429, 524, 4, '#d4a64a');
    hrRect(ctx, 380, 464, 524, 4, '#c89b4b');
    // Draped central ivory-and-gold damask table runner cascading down front of banquet table
    hrBevel(ctx, 564, 406, 156, 74, '#f1ece1', '#593b1a', 2);
    hrRect(ctx, 572, 408, 6, 68, '#d4a64a');
    hrRect(ctx, 706, 408, 6, 68, '#d4a64a');
    hrRect(ctx, 568, 428, 148, 3, '#cbd5e1'); // crisp table edge fold crease
    hrRect(ctx, 568, 431, 148, 4, 'rgba(30, 18, 12, 0.16)'); // soft overhang shadow
    // Embroidered damask diamond motif & gold fringe tassels along bottom hem
    for (let dx = 594; dx <= 686; dx += 24) {
      hrRect(ctx, dx - 3, 448, 6, 6, '#d4a64a');
      hrRect(ctx, dx - 1, 450, 2, 2, '#991b2b');
    }
    for (let tx = 570; tx <= 712; tx += 10) {
      hrRect(ctx, tx, 478, 4, 8, '#eab308');
      hrRect(ctx, tx + 1, 480, 2, 5, '#fef08a');
    }

    // Porcelain plates & crystal goblets along the banquet table
    for (const px0 of [432, 536, 792, 854]) {
      hrEllipse(ctx, px0, 412, 18, 5, '#e2e8f0');
      hrEllipse(ctx, px0, 412, 12, 3, '#ffffff');
      // Crystal goblet
      hrRect(ctx, px0 + 22, 396, 8, 10, '#bae6fd');
      hrRect(ctx, px0 + 24, 406, 4, 6, '#e0f2fe');
      hrRect(ctx, px0 + 21, 412, 10, 2, '#cbd5e1');
    }

    // Steaming Silver Soup Tureen (Left-Center)
    hrBevel(ctx, 480, 388, 38, 20, '#cbd5e1', '#334155', 2);
    hrEllipse(ctx, 499, 388, 17, 7, '#e2e8f0');
    hrEllipse(ctx, 499, 380, 4, 4, '#f8fafc');
    for (let s = 0; s < 3; s++) {
      const p = (t * 0.65 + s * 0.33) % 1;
      ctx.fillStyle = `rgba(241, 245, 249, ${(Math.sin(p * Math.PI) * 0.55).toFixed(2)})`;
      ctx.fillRect(Math.round(496 + Math.sin(p * 5 + s) * 6), Math.round(376 - p * 34), 4, 6);
    }

    // Twin Gleaming 3-Branch Silver Candelabras
    hrCandelabra(ctx, 496, 406, t, 'silver');
    hrCandelabra(ctx, 784, 406, t, 'silver');

    // Still-Warm Silver Teacup with Delicate Rising Chamomile Steam! (x = 588..620)
    hrBevel(ctx, 588, 388, 28, 20, '#e2e8f0', '#475569', 2);
    hrRect(ctx, 616, 392, 8, 10, '#cbd5e1');
    hrRect(ctx, 582, 408, 40, 4, '#94a3b8');
    for (let s = 0; s < 4; s++) {
      const p = (t * 0.78 + s * 0.25) % 1;
      const sx = 598 + Math.round(Math.sin(p * 6.2 + s) * 6);
      const sy = Math.round(384 - p * 46);
      ctx.fillStyle = `rgba(241, 245, 249, ${(Math.sin(p * Math.PI) * 0.78).toFixed(2)})`;
      ctx.fillRect(sx, sy, 4, 6);
    }

    // Spilled Blackberry Wine Goblet + Deep Purple Stain + Brass Filings Napkin + Seating Card!
    hrEllipse(ctx, 696, 414, 28, 8, '#581c87');
    hrEllipse(ctx, 700, 412, 18, 5, '#7e22ce');
    hrBevel(ctx, 650, 392, 26, 12, '#cbd5e1', '#475569', 2); // tipped silver goblet
    hrRect(ctx, 692, 410, 3, 2, '#facc15'); // tiny brass scissor filing glint!
    hrRect(ctx, 706, 414, 2, 2, '#fde047');
    hrBevel(ctx, 728, 392, 28, 16, '#fef3c7', '#78350f', 2); // gilded seating card
    hrRect(ctx, 734, 398, 16, 2, '#b45309');

    // TABOO TRAP #1: Gleaming Un-tested Deep-Purple Blackberry Poison Wine Chalice on Right End of Table (logical x≈445, y≈202)
    const chalX = 890;
    const chalBaseY = 412;
    const winePulse = 0.72 + 0.28 * Math.sin(t * 4.6);
    // Subtle eerie crimson-violet sheen around chalice (brighter crimson glint when showHints ON)
    drawLayeredGlow(
      ctx,
      chalX,
      chalBaseY - 18,
      state.showHints ? 34 * winePulse : 22 * winePulse,
      state.showHints ? 32 * winePulse : 20 * winePulse,
      225,
      29,
      72,
      (state.showHints ? 0.34 : 0.16) * winePulse,
      3
    );
    // Ornate silver-gilt chalice foot & slender stem
    hrRect(ctx, chalX - 10, chalBaseY - 3, 20, 4, '#cbd5e1');
    hrRect(ctx, chalX - 8, chalBaseY - 4, 16, 2, '#fef08a');
    hrRect(ctx, chalX - 2, chalBaseY - 17, 4, 14, '#e2e8f0');
    hrRect(ctx, chalX - 4, chalBaseY - 12, 8, 3, '#c89b4b');
    // Deep silver-rimmed chalice cup brimming with poisoned deep-purple blackberry wine!
    hrBevel(ctx, chalX - 11, chalBaseY - 34, 22, 18, '#4c1d95', '#1e1b24', 2);
    hrRect(ctx, chalX - 9, chalBaseY - 31, 18, 12, '#581c87');
    hrRect(ctx, chalX - 8, chalBaseY - 30, 16, 5, '#881337');
    hrRect(ctx, chalX - 7, chalBaseY - 31, 14, 2, '#be123c'); // crimson poison meniscus
    hrRect(ctx, chalX - 6, chalBaseY - 29, 3, 6, '#f43f5e'); // sinister glint
    hrPx(ctx, chalX - 5, chalBaseY - 30, '#ffe4e6');
    // Faint bitter-almond purple-crimson vapor wisps curling up from the chalice
    for (let w = 0; w < 3; w++) {
      const wp = (t * 0.62 + w * 0.33) % 1;
      const wx = chalX - 2 + Math.round(Math.sin(wp * 6 + w) * 5);
      const wy = Math.round(chalBaseY - 36 - wp * 26);
      ctx.fillStyle = `rgba(244, 63, 94, ${(Math.sin(wp * Math.PI) * 0.45).toFixed(2)})`;
      ctx.fillRect(wx, wy, 3, 4);
    }

    // 6. Ornate Multi-Tier Brass Chandelier Overhead
    hrChandelier(ctx, 640, 0, 224, t, true);

    // 7. Parquet Banquet Floor & Wine-Red Runner
    hrOakFloor(ctx, 0, HR_FLOOR_TOP, HR_W, HR_SILL_Y - HR_FLOOR_TOP, '#3b2418', 16);
    hrHeirloomCarpet(ctx, 260, 538, 760, 56, '#5c1422', '#7a1c2d', '#c89b4b');

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Room 5: attic (三楼 · 电报观星阁楼) — Native 1280×720
// ============================================================================

function drawAtticRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  beginHiRes(ctx);
  try {

    // 1. Cedar Plank Attic Walls + Sloped Snow-Laden Roof Beams & Trusses
    hrOakFloor(ctx, 0, 0, HR_W, HR_FLOOR_TOP, '#2d1e18', 24);

    // Sloped attic roof eaves (left & right triangles)
    ctx.fillStyle = '#1b110e';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(264, 0);
    ctx.lineTo(0, 244);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(HR_W, 0);
    ctx.lineTo(HR_W - 264, 0);
    ctx.lineTo(HR_W, 244);
    ctx.closePath();
    ctx.fill();
    // Heavy diagonal rafter beams outlining the roof slope
    ctx.strokeStyle = '#3f261b';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(260, 0);
    ctx.lineTo(0, 240);
    ctx.moveTo(HR_W - 260, 0);
    ctx.lineTo(HR_W, 240);
    ctx.stroke();

    // Vertical timber posts & ridge tie-beam with wooden peg joinery
    for (let rx = 148; rx < HR_W - 110; rx += 232) {
      hrBevel(ctx, rx, 0, 24, HR_FLOOR_TOP, '#3c251a', '#140c08', 2);
      hrRect(ctx, rx + 8, 62, 6, 6, '#1a0f0a'); // wooden peg
    }
    hrBevel(ctx, 0, 54, HR_W, 20, '#3e271b', '#140c08', 2);

    // 2. Large Cobwebbed Stargazing Gable Skylight Window (x = 388..892)
    hrGothicBlizzardWindow(ctx, 388, 92, 504, 184, t, dawn, {
      arched: false,
      frost: 0.44,
      snowSpeed: 1.4,
      cobwebs: true,
    });

    // 3. Stacked Vintage Leather Travel Trunks & Scattered Blueprints (Left x = 112..236)
    hrBevel(ctx, 112, 444, 108, 72, '#5c331e', '#170b06', 2);
    hrRect(ctx, 114, 464, 104, 6, '#3b1f12');
    hrRect(ctx, 134, 446, 8, 68, '#784421'); // leather straps
    hrRect(ctx, 190, 446, 8, 68, '#784421');
    hrRect(ctx, 114, 446, 8, 8, '#eab308'); // brass corners
    hrRect(ctx, 210, 446, 8, 8, '#eab308');
    hrRect(ctx, 160, 462, 12, 10, '#eab308'); // trunk clasp
    // Smaller vintage valise stacked atop
    hrBevel(ctx, 126, 396, 80, 48, '#7c2d12', '#170b06', 2);
    hrRect(ctx, 152, 412, 28, 14, '#fef3c7'); // alpine railway luggage sticker!
    hrRect(ctx, 156, 416, 20, 4, '#dc2626');
    // Scattered snowstorm manor blueprints beside trunks
    hrBevel(ctx, 174, 496, 56, 20, '#1e3a8a', '#0f172a', 1);
    hrRect(ctx, 180, 502, 44, 2, '#93c5fd');
    hrRect(ctx, 180, 508, 30, 2, '#bfdbfe');

    // 4. Tapered Brass Stargazing Telescope on Splayed Mahogany Tripod (Left-Mid x = 224..336)
    // Splayed 3-legged mahogany tripod with brass locking collars & central spreader ring (pure integer pixel legs!)
    const hubX = 278;
    const hubY = 434;
    const drawTripodLeg = (x1: number, y1: number, x2: number, y2: number, baseCol: string, hiCol: string) => {
      const legSteps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
      for (let k = 0; k <= legSteps; k += 2) {
        const f = k / legSteps;
        const lx = Math.round(x1 + (x2 - x1) * f);
        const ly = Math.round(y1 + (y2 - y1) * f);
        hrRect(ctx, lx - 4, ly - 1, 8, 4, '#180c07');
        hrRect(ctx, lx - 3, ly, 6, 3, baseCol);
        hrRect(ctx, lx - 2, ly, 2, 2, hiCol);
      }
      // Pointed brass tripod foot tip
      hrRect(ctx, x2 - 3, y2 - 4, 6, 5, '#c89b4b');
      hrRect(ctx, x2 - 1, y2 - 3, 2, 3, '#fef08a');
    };
    drawTripodLeg(hubX, hubY + 4, 276, 514, '#452716', '#6b4226'); // rear center leg
    drawTripodLeg(hubX - 4, hubY + 2, 238, 516, '#5e361f', '#8c5533'); // splayed left leg
    drawTripodLeg(hubX + 4, hubY + 2, 318, 516, '#5e361f', '#8c5533'); // splayed right leg
    // Brass tripod spreader bar & central mount crown
    hrRect(ctx, 256, 476, 44, 4, '#92400e');
    hrRect(ctx, 258, 477, 40, 2, '#d4a64a');
    hrBevel(ctx, hubX - 10, hubY - 6, 20, 14, '#b88d42', '#261708', 2);
    hrRect(ctx, hubX - 3, hubY - 14, 6, 10, '#c89b4b');
    // Tapered tilted brass refractor optical tube (narrow eyepiece left -> wide objective lens right!)
    const tubeSteps = 22;
    for (let i = 0; i <= tubeSteps; i++) {
      const f = i / tubeSteps;
      const tx = Math.round(228 + f * 96);
      const ty = Math.round(426 - f * 30);
      const rad = Math.round(5 + f * 7);
      hrRect(ctx, tx - 2, ty - rad - 2, 7, rad * 2 + 4, '#241508');
      hrRect(ctx, tx - 1, ty - rad, 5, rad * 2, i % 7 === 0 ? '#92400e' : '#c89b4b');
      hrRect(ctx, tx - 1, ty - rad + 2, 5, Math.max(2, Math.floor(rad * 0.45)), '#fef08a');
      hrRect(ctx, tx - 1, ty + Math.floor(rad * 0.45), 5, Math.max(2, Math.floor(rad * 0.5)), '#78350f');
    }
    // Eyepiece cup (left) & flared objective lens hood with sapphire glass glint (right)
    hrBevel(ctx, 220, 422, 10, 10, '#334155', '#0f172a', 1);
    hrBevel(ctx, 320, 382, 14, 28, '#92400e', '#241508', 2);
    hrRect(ctx, 328, 386, 4, 20, '#38bdf8');
    hrRect(ctx, 329, 389, 2, 8, '#e0f2fe');
    // Mini brass finder scope mounted atop main barrel
    hrRect(ctx, 266, 396, 32, 4, '#b88d42');
    hrRect(ctx, 268, 397, 28, 1, '#fef08a');

    // 5. Antique Brass & Bakelite Shortwave Telegraph Radio Console (Center x = 472..670, under hs_snipped_wire!)
    const radioFixed = Boolean(state.radioFixed);
    hrBevel(ctx, 478, 408, 178, 108, '#4e2f1d', '#180e08', 2);
    hrBevel(ctx, 470, 396, 194, 16, '#663d26', '#180e08', 2);
    // Shortwave radio & telegraph bakelite housing
    hrBevel(ctx, 504, 348, 96, 48, '#291c18', '#0f0908', 2);
    // Illuminated round analog frequency dial + needle (dim dead dial -> glowing emerald 104.2MHz dial!)
    hrEllipse(ctx, 532, 372, 16, 16, radioFixed ? '#a7f3d0' : '#475569');
    hrEllipse(ctx, 532, 372, 13, 13, radioFixed ? '#ecfdf5' : '#1e293b');
    if (radioFixed) {
      // Tuned needle locked to 104.2MHz + green lock LED
      hrRect(ctx, 532, 361, 2, 12, '#059669');
      hrRect(ctx, 534, 366, 8, 2, '#10b981');
      hrRect(ctx, 508, 353, 5, 5, '#34d399');
      drawLayeredGlow(ctx, 532, 372, 24, 24, 16, 185, 129, 0.28, 3);
    } else {
      hrRect(ctx, 524, 371, 9, 2, '#991b1b'); // slumped dead dial needle
      hrRect(ctx, 508, 353, 5, 5, '#450a0a'); // dark dead power lamp
    }
    // 3 Vacuum Tubes atop radio console: DEAD DARK (!radioFixed) -> CONNECTED GLOWING EMERALD (radioFixed)!
    for (let v = 0; v < 3; v++) {
      const vx = 558 + v * 14;
      hrBevel(ctx, vx, 356, 10, 22, radioFixed ? '#065f46' : '#1e293b', '#0f172a', 1);
      if (radioFixed) {
        const glowA = 0.72 + 0.28 * Math.sin(t * 7.5 + v * 1.9);
        hrRect(ctx, vx + 3, 361, 4, 12, '#10b981');
        hrRect(ctx, vx + 4, 363, 2, 8, '#a7f3d0');
        hrPx(ctx, vx + 4, 365, '#ffffff');
        drawLayeredGlow(ctx, vx + 5, 366, 18, 18, 16, 185, 129, 0.34 * glowA, 3);
      } else {
        // Unlit cold dark glass vacuum tube
        hrRect(ctx, vx + 3, 362, 4, 10, '#0f172a');
        hrRect(ctx, vx + 2, 360, 1, 12, '#475569');
      }
    }
    // Brass tuning knobs
    hrEllipse(ctx, 566, 386, 4, 4, '#c89b4b');
    hrEllipse(ctx, 582, 386, 4, 4, '#c89b4b');
    // Brass Morse Telegraph Key right beside radio
    hrBevel(ctx, 606, 382, 36, 14, '#c89b4b', '#2e1d0a', 2);
    hrRect(ctx, 628, 376, 10, 8, '#1e293b');
    hrRect(ctx, 630, 374, 6, 3, radioFixed ? '#6ee7b7' : '#fef08a');

    // Copper Wire: Sparking Broken Wire (!radioFixed) -> Cleanly Reconnected Spliced Wire (radioFixed)!
    ctx.strokeStyle = radioFixed ? '#10b981' : '#d97706';
    ctx.lineWidth = 4;
    if (radioFixed) {
      ctx.beginPath();
      ctx.moveTo(600, 380);
      ctx.lineTo(632, 384);
      ctx.lineTo(648, 372);
      ctx.lineTo(680, 290);
      ctx.stroke();
      // Clean emerald insulated splice joint
      hrBevel(ctx, 628, 377, 16, 8, '#059669', '#022c22', 1);
      hrRect(ctx, 632, 380, 8, 2, '#a7f3d0');
    } else {
      ctx.beginPath();
      ctx.moveTo(600, 380);
      ctx.lineTo(626, 388);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(648, 372);
      ctx.lineTo(680, 290);
      ctx.stroke();
    }
    // Ceramic wall insulator
    hrBevel(ctx, 672, 282, 16, 14, '#e2e8f0', '#334155', 1);
    if (!radioFixed && Math.sin(t * 9.2) > 0.45) {
      hrRect(ctx, 626, 378, 14, 4, '#7dd3fc');
      hrRect(ctx, 631, 372, 4, 15, '#ffffff');
      hrRect(ctx, 638, 376, 8, 3, '#38bdf8');
      drawLayeredGlow(ctx, 634, 380, 30, 24, 56, 189, 248, 0.44, 3);
    }
    // Telltale purple blackberry wine droplet stain on desk corner!
    hrEllipse(ctx, 616, 402, 7, 4, '#7e22ce');
    hrPx(ctx, 614, 401, '#d8b4fe');

    // 6. Grand Upright Ebony Piano in Right Corner (x = 980..1170) with Authentic 2-3 Octave Keys!
    hrBevel(ctx, 984, 304, 178, 212, '#1f1724', '#09060b', 3);
    hrBevel(ctx, 994, 316, 158, 84, '#2d2136', '#0d0912', 2);
    // Subtle crimson felt strip & fallboard overhang shadow above keyboard
    hrRect(ctx, 980, 404, 186, 4, '#7f1d1d');
    // Ivory & ebony keyboard strip with crisp white-key dividers & authentic 2-3 black-key octave grouping
    hrBevel(ctx, 978, 408, 190, 28, '#f8fafc', '#18181b', 2);
    const whiteKeyW = 10;
    const whiteKeyCount = 18; // ~2.5 octaves (C-D-E-F-G-A-B repeating)
    const keyStartX = 983;
    for (let wi = 0; wi < whiteKeyCount; wi++) {
      const wx = keyStartX + wi * whiteKeyW;
      hrRect(ctx, wx, 410, whiteKeyW - 1, 24, '#f8fafc');
      hrRect(ctx, wx, 431, whiteKeyW - 1, 3, '#cbd5e1');
      if (wi > 0) {
        hrRect(ctx, wx - 1, 410, 1, 24, '#94a3b8');
      }
    }
    // Authentic 2-3 black key grouping: sharps after C(0), D(1), [skip E(2)], F(3), G(4), A(5), [skip B(6)]
    const hasBlackKeyAfter = [true, true, false, true, true, true, false];
    for (let wi = 0; wi < whiteKeyCount - 1; wi++) {
      if (!hasBlackKeyAfter[wi % 7]) continue;
      const bx = keyStartX + (wi + 1) * whiteKeyW - 3;
      hrRect(ctx, bx - 1, 410, 7, 16, '#090d16');
      hrRect(ctx, bx, 410, 5, 14, '#1e293b');
      hrRect(ctx, bx + 1, 411, 2, 10, '#475569');
    }
    // Brass foot pedals
    hrRect(ctx, 1060, 502, 6, 10, '#eab308');
    hrRect(ctx, 1074, 502, 6, 10, '#eab308');
    // Sheet music on stand
    hrBevel(ctx, 1036, 348, 68, 44, '#fef3c7', '#475569', 2);
    for (let my = 358; my <= 380; my += 7) {
      hrRect(ctx, 1044, my, 52, 2, '#334155');
    }

    // 7. Swaying Brass Storm Lantern hanging from ridge beam!
    const swayAngle = Math.sin(t * 2.4) * 0.14;
    const lanternX = Math.round(640 + Math.sin(swayAngle) * 116);
    const lanternY = Math.round(74 + Math.cos(swayAngle) * 116);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(640, 74);
    ctx.lineTo(lanternX, lanternY);
    ctx.stroke();
    hrBevel(ctx, lanternX - 14, lanternY, 28, 36, '#b88d42', '#1e140a', 2);
    hrRect(ctx, lanternX - 8, lanternY + 8, 16, 20, '#fef08a');
    hrRect(ctx, lanternX - 4, lanternY + 12, 8, 12, '#ffffff');
    drawLayeredGlow(ctx, lanternX, lanternY + 18, 92, 80, 251, 191, 36, 0.32, 4);
    drawLightCone(
      ctx,
      lanternX,
      lanternY + 32,
      46,
      374,
      350,
      253,
      224,
      128,
      0.16,
      Math.sin(swayAngle) * 92
    );

    // 8. Aged Attic Plank Floor
    hrOakFloor(ctx, 0, HR_FLOOR_TOP, HR_W, HR_SILL_Y - HR_FLOOR_TOP, '#2c1c14', 18);

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Room 6: cellar (地下 · 橡木酒窖密道) — Native 1280×720
// ============================================================================

function drawCellarRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  beginHiRes(ctx);
  try {

    // 1. Vaulted Subterranean Cobblestone & Brick Cellar Masonry
    hrAshlarWall(ctx, 0, 0, HR_W, HR_FLOOR_TOP, '#2d313f', 50, 28);
    // Subtle aged red-brick recessed arch bays
    for (const bayX of [136, 496, 864]) {
      hrAshlarWall(ctx, bayX, 76, 212, 440, '#442828', 32, 16);
    }
    // Massive Vaulted Stone Arch Ribs & Keystones
    for (const ax of [120, 480, 840, 1160]) {
      hrBevel(ctx, ax - 24, 0, 48, 76, '#434a5e', '#141722', 2);
      hrBevel(ctx, ax - 16, 76, 32, 440, '#363c4d', '#141722', 2);
    }
    // High horizontal arch lintel stone course
    hrBevel(ctx, 0, 56, HR_W, 24, '#3e4457', '#131620', 2);

    // 2. High Narrow Cellar Dawn Slit Window (Streams golden sunrise light in finale!)
    hrGothicBlizzardWindow(ctx, 1004, 108, 144, 84, t, dawn, {
      arched: false,
      frost: 0.24,
    });

    // 3. Hanging Cellar Wrought-Iron Lantern Sconces
    hrWallSconce(ctx, 120, 250, t);
    hrWallSconce(ctx, 480, 250, t);
    hrWallSconce(ctx, 840, 250, t);
    hrWallSconce(ctx, 1160, 250, t);

    // Helper: Sculpted Coopered Iron-Hooped Aged Oak Wine Cask on Notched Timber Cradle
    const drawOakCask = (
      bx: number,
      by: number,
      bw: number,
      bh: number,
      plaque?: string,
      staveShift = 0
    ) => {
      // Ground drop shadow under cask & cradle
      ctx.fillStyle = 'rgba(8, 5, 4, 0.48)';
      ctx.fillRect(Math.round(bx + 4), Math.round(by + bh + 1), Math.round(bw - 8), 8);

      // Notched heavy timber cradle chocks gripping the curved cask belly
      hrBevel(ctx, bx + 6, by + bh - 12, 22, 18, '#3b2416', '#140b06', 2);
      hrBevel(ctx, bx + bw - 28, by + bh - 12, 22, 18, '#3b2416', '#140b06', 2);
      hrRect(ctx, bx + 10, by + bh - 10, 14, 3, '#5c3721');
      hrRect(ctx, bx + bw - 24, by + bh - 10, 14, 3, '#5c3721');
      hrBevel(ctx, bx + 18, by + bh - 4, bw - 36, 8, '#2d1a0f', '#120905', 1); // cradle tie-beam

      // Sculpted curved barrel stave bulge silhouette (coopered cask curves inward at left/right rims!)
      const sliceW = 4;
      const modShift = ((Math.round(staveShift) % 14) + 14) % 14;
      for (let dx = 0; dx < bw; dx += sliceW) {
        const segW = Math.min(sliceW, bw - dx);
        const u = (dx + segW * 0.5) / Math.max(1, bw) * 2 - 1; // -1..+1 across width
        const bulgeInset = Math.round(u * u * 10);
        const sy = by + bulgeInset;
        const sh = Math.max(12, bh - bulgeInset * 2);
        const isEdge = dx < 4 || dx + segW >= bw - 4;

        // Crisp dark barrel outline top/bottom + vertical side edges
        hrRect(ctx, bx + dx, sy, segW, sh, '#180d07');
        if (!isEdge) {
          // Cylindrical horizontal + vertical lighting along coopered oak staves
          const warmTone = Math.abs(u) < 0.35 ? '#7c4a2b' : Math.abs(u) < 0.7 ? '#6b3e22' : '#522e18';
          hrRect(ctx, bx + dx, sy + 2, segW, sh - 4, warmTone);
          // Upper warm lantern highlight band & lower dark belly curve shading
          hrRect(ctx, bx + dx, sy + 4, segW, Math.max(4, Math.floor(sh * 0.22)), Math.abs(u) < 0.5 ? '#965d38' : '#7a4829');
          hrRect(ctx, bx + dx, sy + Math.floor(sh * 0.72), segW, Math.max(4, Math.floor(sh * 0.24)), '#422312');
          hrRect(ctx, bx + dx, sy + sh - 5, segW, 3, '#2b160b');
          // Rolling vertical stave seam joints
          const staveIdx = (dx + modShift) % 14;
          if (staveIdx < sliceW) {
            hrRect(ctx, bx + dx, sy + 3, 2, sh - 6, '#331c0f');
            if (dx + 2 < bw - 4) {
              hrRect(ctx, bx + dx + 2, sy + 3, 1, sh - 6, '#8f5936');
            }
          }
        }
      }

      // 4 Forged Iron Barrel Hoops curving cleanly across the barrel bulge with raised steel rivets!
      const hoopFracs = [0.12, 0.26, 0.74, 0.88];
      for (const hf of hoopFracs) {
        const hy = Math.round(by + hf * bh);
        const isOuter = hf < 0.2 || hf > 0.8;
        const hoopH = isOuter ? 8 : 7;
        for (let dx = 2; dx < bw - 2; dx += 4) {
          const segW = Math.min(4, bw - 2 - dx);
          const u = (dx + segW * 0.5) / Math.max(1, bw) * 2 - 1;
          const curveOff = Math.round(u * u * (hf < 0.5 ? 7 : -7));
          const ry = hy + curveOff - Math.floor(hoopH / 2);
          hrRect(ctx, bx + dx, ry, segW, hoopH, '#1e293b');
          hrRect(ctx, bx + dx, ry + 1, segW, 2, Math.abs(u) < 0.45 ? '#94a3b8' : '#64748b');
          hrRect(ctx, bx + dx, ry + hoopH - 2, segW, 2, '#090d14');
        }
        // Raised forged steel rivets along each iron hoop
        for (let rx = bx + 14; rx < bx + bw - 12; rx += 22) {
          const u = (rx - bx) / Math.max(1, bw) * 2 - 1;
          const curveOff = Math.round(u * u * (hf < 0.5 ? 7 : -7));
          hrRect(ctx, rx, hy + curveOff - 1, 3, 3, '#cbd5e1');
          hrPx(ctx, rx + 2, hy + curveOff + 1, '#0f172a');
        }
      }

      // Sculpted wooden & brass bung spigot tap with T-valve handle & faint wine-stain drip
      const tapX = bx + Math.floor(bw / 2);
      const tapY = by + bh - 34;
      hrEllipse(ctx, tapX, tapY + 4, 8, 8, '#3b2112');
      hrBevel(ctx, tapX - 5, tapY, 10, 11, '#8c5533', '#1c0f08', 1);
      hrBevel(ctx, tapX - 3, tapY + 2, 6, 12, '#c89b4b', '#2b1a08', 1);
      hrRect(ctx, tapX - 7, tapY - 2, 14, 3, '#eab308'); // brass valve cross-bar
      hrRect(ctx, tapX - 5, tapY - 2, 6, 1, '#fef08a');
      hrRect(ctx, tapX - 2, tapY + 14, 4, 6, '#581c2c'); // aged dark wine drip stain

      if (plaque) {
        const pw = 76;
        const ph = 30;
        const px0 = bx + Math.floor(bw / 2) - Math.floor(pw / 2);
        const py0 = by + Math.floor(bh / 2) - Math.floor(ph / 2) - 4;
        hrBevel(ctx, px0, py0, pw, ph, '#c89b4b', '#2b1b0a', 2);
        hrPx(ctx, px0 + 4, py0 + 4, '#2b1b0a');
        hrPx(ctx, px0 + pw - 5, py0 + 4, '#2b1b0a');
        hrPx(ctx, px0 + 4, py0 + ph - 5, '#2b1b0a');
        hrPx(ctx, px0 + pw - 5, py0 + ph - 5, '#2b1b0a');
        ctx.fillStyle = '#1c1208';
        ctx.font = 'bold 16px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(plaque, px0 + Math.floor(pw / 2), py0 + Math.floor(ph / 2) + 1);
      }
    };

    // Helper: Honeycomb Wine Bottle Rack glinting in lantern light
    const drawBottleRack = (rx: number, ry: number, cols: number, rows: number) => {
      const cell = 18;
      const rw = cols * cell + 8;
      const rh = rows * cell + 8;
      hrBevel(ctx, rx, ry, rw, rh, '#3b2416', '#140b06', 2);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = rx + 4 + c * cell;
          const cy = ry + 4 + r * cell;
          hrRect(ctx, cx + 1, cy + 1, cell - 2, cell - 2, '#1a110d');
          const hv = hash2d(cx, cy);
          if (hv > 0.16) {
            const glass = hv > 0.55 ? '#15803d' : '#7f1d1d';
            hrEllipse(ctx, cx + 9, cy + 9, 5, 5, glass);
            hrRect(ctx, cx + 7, cy + 6, 2, 2, '#fef08a'); // lantern glint!
          }
        }
      }
    };

    // 4. Left & Right Oak Cask Racks + Honeycomb Bottle Racks
    drawBottleRack(144, 152, 6, 4);
    hrBevel(ctx, 134, 396, 334, 16, '#3b2416', '#140b06', 2);
    drawOakCask(148, 286, 94, 110);
    drawOakCask(256, 286, 94, 110);
    drawOakCask(364, 286, 94, 110);
    drawOakCask(166, 412, 110, 102);
    drawOakCask(300, 412, 110, 102);

    drawBottleRack(886, 152, 6, 4);
    hrBevel(ctx, 870, 396, 276, 16, '#3b2416', '#140b06', 2);
    drawOakCask(888, 288, 96, 108);
    drawOakCask(1004, 288, 96, 108);
    drawOakCask(904, 412, 110, 102);
    drawOakCask(1036, 412, 110, 102);

    // 5. Heavy Riveted Iron Secret Passage Framing & Hollow "1896" Cask Alcove (x = 568..820)
    hrBevel(ctx, 568, 236, 240, 280, '#2c3340', '#0e1118', 3);
    // Rivets around secret iron door architrave
    for (let ry = 250; ry < 504; ry += 28) {
      hrRect(ctx, 574, ry, 5, 5, '#64748b');
      hrRect(ctx, 797, ry, 5, 5, '#64748b');
    }
    // Subtle frost-seepage cracks glowing pale icy-blue along outer cellar stonework
    ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
    ctx.fillRect(558, 290, 4, 26);
    ctx.fillRect(562, 312, 6, 4);
    ctx.fillRect(812, 336, 4, 30);
    ctx.fillRect(808, 362, 6, 4);

    // Warm Hidden Candlelit Golden Sanctuary Interior behind the Hollow "1896" Cask!
    const caskSlide = clamp01(state.caskSlide ?? (state.hollowCaskOpened ? 1 : 0));
    hrRect(ctx, 588, 254, 200, 258, '#462c20');
    hrAshlarWall(ctx, 588, 254, 200, 258, '#4e3326', 36, 22);
    // Crimson heritage wall tapestry inside sanctuary
    hrBevel(ctx, 616, 276, 62, 76, '#7f1d28', '#2b080a', 2);
    hrRect(ctx, 624, 284, 46, 4, '#d4a64a');
    hrRect(ctx, 644, 294, 6, 36, '#eab308');
    hrRect(ctx, 634, 308, 26, 6, '#eab308');
    // Cozy velvet armchair, cedar writing table, 1896 patent strongbox & warm brass candelabra!
    hrBevel(ctx, 694, 410, 72, 96, '#7f1d1d', '#2b080a', 2);
    hrRect(ctx, 704, 420, 52, 42, '#991b1b');
    hrBevel(ctx, 608, 444, 72, 64, '#5c3622', '#1c0f08', 2);
    // Brass 1896 patent coffer + warm glowing brass candelabra on sanctuary table
    hrBevel(ctx, 614, 428, 26, 16, '#b8862b', '#2b1b0a', 1);
    hrRect(ctx, 624, 434, 6, 5, '#fef08a');
    hrCandelabra(ctx, 654, 444, t, 'brass');
    const sancPulse = 0.85 + 0.15 * Math.sin(t * 4.2);
    drawLayeredGlow(
      ctx,
      668,
      392,
      (128 + caskSlide * 56) * sancPulse,
      (106 + caskSlide * 34) * sancPulse,
      251,
      191,
      36,
      (0.32 + caskSlide * 0.24) * sancPulse,
      4
    );
    if (caskSlide > 0.08) {
      drawLightCone(
        ctx,
        646,
        300,
        78 * caskSlide,
        196 * caskSlide,
        244,
        253,
        210,
        108,
        0.24 * caskSlide * sancPulse
      );
    }

    // Heavy grooved iron rolling track beneath the 1896 cask
    hrRect(ctx, 594, 510, 276, 6, '#1e293b');
    hrRect(ctx, 596, 511, 272, 2, '#64748b');

    // Giant Hollow "1896" Cask Door — physically rolls/slides sideways +96 hi-res px (+48 logical px)!
    const caskOffset = Math.round(caskSlide * 96);
    const caskX = 604 + caskOffset;
    drawOakCask(caskX, 314, 168, 198, '1896', caskSlide * 42);

    // Interactive Brass Spigot Lever mounted on right side of the 1896 Cask!
    // Visibly rotates a full 90° downward (0 -> Math.PI / 2) with a glowing seal indicator!
    const spX = caskX + 168;
    const spY = 414;
    const spigotUnlocked = caskSlide >= 0.5;
    if (state.showHints && caskSlide < 0.1) {
      const spPulse = 0.72 + 0.28 * Math.sin(t * 4.2);
      drawLayeredGlow(ctx, spX + 8, spY, 34 * spPulse, 34 * spPulse, 251, 191, 36, 0.34 * spPulse, 3);
    }
    hrBevel(ctx, spX - 5, spY - 16, 16, 32, '#c89b4b', '#2b1b0a', 2);
    hrRect(ctx, spX - 1, spY - 12, 4, 24, '#fef08a');
    // Glowing seal indicator above spigot pivot (locked crimson-amber -> unlocked emerald-gold glow!)
    const sealPulse = 0.75 + 0.25 * Math.sin(t * 5.4);
    if (spigotUnlocked) {
      hrEllipse(ctx, spX + 3, spY - 10, 4, 4, '#065f46');
      hrRect(ctx, spX + 1, spY - 12, 4, 4, '#34d399');
      hrPx(ctx, spX + 2, spY - 11, '#ffffff');
      drawLayeredGlow(ctx, spX + 3, spY - 10, 24 * sealPulse, 24 * sealPulse, 52, 211, 153, 0.38 * sealPulse, 3);
    } else {
      hrEllipse(ctx, spX + 3, spY - 10, 4, 4, '#7f1d1d');
      hrRect(ctx, spX + 1, spY - 12, 4, 4, '#f59e0b');
      drawLayeredGlow(ctx, spX + 3, spY - 10, 14 * sealPulse, 14 * sealPulse, 245, 158, 11, 0.22 * sealPulse, 2);
    }
    const spigotAngle = lerpNum(0, Math.PI / 2, caskSlide);
    ctx.save();
    try {
      ctx.translate(spX + 3, spY + 2);
      ctx.rotate(spigotAngle);
      hrBevel(ctx, 0, -3, 30, 7, '#eab308', '#2b1b0a', 1);
      hrRect(ctx, 2, -1, 24, 2, '#fef9c3');
      hrEllipse(ctx, 30, 0, 6, 6, spigotUnlocked ? '#34d399' : '#f59e0b');
      hrEllipse(ctx, 29, -1, 2, 2, '#ffffff');
    } finally {
      ctx.restore();
    }

    if (caskSlide < 0.85) {
      // Golden lantern seam light spilling around the hollow cask edges!
      const pulse = 0.72 + 0.28 * Math.sin(t * 3.6);
      const seamAlpha = clamp01(1 - caskSlide * 0.8);
      ctx.globalAlpha = seamAlpha;
      hrRect(ctx, 598, 322, 6, 186, '#fde047');
      hrRect(ctx, caskX + 166, 322, 5, 186, '#fde047');
      drawLayeredGlow(ctx, caskX + 168, 412, 48, 106, 251, 191, 36, 0.32 * pulse, 3);
      ctx.globalAlpha = 1;
    }

    // Rolling cask floor dust puffs & iron wheel sparks while actively sliding
    if (caskSlide > 0.02 && caskSlide < 0.98) {
      for (let sp = 0; sp < 10; sp++) {
        const mx = caskX + 12 + ((sp * 29 + Math.floor(t * 80)) % 144);
        const my = 508 - ((sp * 7) % 16);
        hrRect(ctx, mx, my, 3, 3, sp % 3 === 0 ? '#fef08a' : '#fbbf24');
      }
    }

    // Floating golden lantern dust motes across the cellar passage
    for (let m = 0; m < 24; m++) {
      const mx = 440 + ((m * 47 + Math.floor(t * 14)) % 440);
      const my = 248 + ((m * 31 + Math.round(Math.sin(t * 1.4 + m) * 26)) % 240);
      const tw = 0.4 + 0.6 * Math.sin(t * 3.2 + m * 1.7);
      ctx.fillStyle = `rgba(254, 240, 138, ${(0.75 * tw).toFixed(2)})`;
      const sz = m % 3 === 0 ? 3 : 2;
      ctx.fillRect(Math.round(mx), Math.round(my), sz, sz);
    }

    // 6. Damp Flagstone Cellar Floor with Subtle Puddle Reflections
    hrAshlarWall(ctx, 0, HR_FLOOR_TOP, HR_W, HR_SILL_Y - HR_FLOOR_TOP, '#2c303e', 64, 28);
    // Subtle damp reflections under lanterns & sanctuary
    for (const [rx, ry, rw] of [
      [120, 560, 74],
      [480, 574, 88],
      [690, 558, 134],
      [840, 570, 82],
      [1156, 562, 70],
    ] as const) {
      const shim = 0.75 + 0.25 * Math.sin(t * 2.8 + rx * 0.02);
      ctx.fillStyle = `rgba(251, 191, 36, ${(0.11 * shim).toFixed(3)})`;
      ctx.fillRect(rx - Math.floor(rw / 2), ry, rw, 5);
      ctx.fillRect(rx - Math.floor(rw * 0.35), ry + 7, Math.floor(rw * 0.7), 3);
    }

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Interconnected Manor Doorways (Native 1280×720 Architecture + Logical Plaque)
// ============================================================================

function drawDoorways(
  ctx: CanvasRenderingContext2D,
  state: ManorRenderState,
  isHd = false
): void {
  const t = state.time;

  // Native 1280×720 arched gothic oak doorways (skip opaque procedural slabs when HD backdrop already paints ornate arches)
  beginHiRes(ctx);
  try {
    for (const door of state.doors) {
      const isLeft = door.side === 'left';
      const dx = isLeft ? 16 : HR_W - 88;
      const dy = 296;
      const dw = 72;
      const dh = 244;

      if (!isHd) {
        // Carved stone & oak gothic architrave
        hrBevel(ctx, dx - 6, dy - 12, dw + 12, dh + 12, '#3d2618', '#110a08', 3);
        hrBevel(ctx, dx, dy, dw, dh, '#271710', '#0e0806', 2);
        // Inset gothic oak door panels
        hrBevel(ctx, dx + 10, dy + 18, dw - 20, 88, '#362116', '#150c08', 2);
        hrBevel(ctx, dx + 10, dy + 122, dw - 20, 94, '#362116', '#150c08', 2);
        // Wrought-iron strap hinges
        const hingeX = isLeft ? dx + 4 : dx + dw - 22;
        hrRect(ctx, hingeX, dy + 44, 18, 6, '#1e293b');
        hrRect(ctx, hingeX, dy + 178, 18, 6, '#1e293b');
        // Gleaming brass handle & keyhole
        const knobX = isLeft ? dx + dw - 18 : dx + 10;
        hrEllipse(ctx, knobX + 4, dy + 126, 5, 5, '#eab308');
        hrRect(ctx, knobX + 3, dy + 124, 2, 2, '#fef9c3');
      }

      const pulse = 0.72 + 0.28 * Math.sin(t * 3.8 + (isLeft ? 0 : 1.7));
      drawLayeredGlow(
        ctx,
        dx + dw / 2,
        dy + (isHd ? 110 : 68),
        isHd ? 42 : 48,
        isHd ? 98 : 82,
        door.highlight ? 52 : 251,
        door.highlight ? 211 : 191,
        door.highlight ? 153 : 80,
        (door.highlight ? (isHd ? 0.22 : 0.3) : isHd ? 0.08 : 0.15) * pulse,
        3
      );
    }
  } finally {
    endHiRes(ctx);
  }

  // Crisp logical-space direction plaque above doorway
  for (const door of state.doors) {
    const isLeft = door.side === 'left';
    const dy = 148;
    const arrow = isLeft ? `← ${door.label}` : `${door.label} →`;
    ctx.save();
    try {
      ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(arrow).width);
      const pw = Math.max(54, Math.min(118, tw + 12));
      const ph = 15;
      const px0 = isLeft ? 8 : MANOR_W - pw - 8;
      const py0 = dy - 26;
      drawSteppedPill(
        ctx,
        px0,
        py0,
        pw,
        ph,
        'rgba(18, 14, 28, 0.88)',
        door.highlight ? '#34d399' : '#c0843d',
        door.highlight ? 'rgba(167, 243, 208, 0.65)' : 'rgba(253, 224, 71, 0.45)'
      );
      ctx.fillStyle = door.highlight ? '#a7f3d0' : '#fef3c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arrow, px0 + Math.floor(pw / 2), py0 + 8);
    } finally {
      ctx.restore();
    }
  }
}

// ============================================================================
// Crisp Emote Bubbles & Compact Anti-Overlap Nameplates
// ============================================================================

function drawActorEmoteBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  emote: StoryEmoteId,
  time: number
): void {
  if (!emote || emote === 'none') return;
  const bob = Math.round(Math.sin(time * 5.8 + cx * 0.05) * 1.5);
  const bx = Math.round(cx);
  const by = Math.max(24, Math.round(topY + bob));

  // Stepped rounded speech/emote pill
  drawSteppedPill(ctx, bx - 10, by - 9, 20, 17, '#fffbeb', '#160d1e', '#ffffff');
  // Pointer tail
  rect(ctx, bx - 2, by + 8, 4, 2, '#fffbeb');
  rect(ctx, bx - 1, by + 10, 2, 1, '#160d1e');

  switch (emote) {
    case 'shock':
      rect(ctx, bx - 1, by - 6, 3, 6, '#dc2626');
      rect(ctx, bx - 1, by + 2, 3, 2, '#dc2626');
      break;
    case 'sweat':
      rect(ctx, bx - 1, by - 5, 2, 3, '#38bdf8');
      rect(ctx, bx - 3, by - 2, 6, 5, '#0284c7');
      rect(ctx, bx - 2, by - 1, 2, 2, '#e0f2fe');
      break;
    case 'anger':
      rect(ctx, bx - 4, by - 4, 3, 2, '#ef4444');
      rect(ctx, bx + 1, by - 4, 3, 2, '#ef4444');
      rect(ctx, bx - 4, by + 1, 3, 2, '#ef4444');
      rect(ctx, bx + 1, by + 1, 3, 2, '#ef4444');
      break;
    case 'idea':
      rect(ctx, bx - 3, by - 5, 6, 6, '#facc15');
      rect(ctx, bx - 2, by - 4, 4, 3, '#fef9c3');
      rect(ctx, bx - 2, by + 1, 4, 3, '#64748b');
      break;
    case 'heartbreak':
      rect(ctx, bx - 5, by - 4, 4, 4, '#ec4899');
      rect(ctx, bx + 1, by - 4, 4, 4, '#ec4899');
      rect(ctx, bx - 3, by, 6, 3, '#ec4899');
      rect(ctx, bx, by - 4, 1, 7, '#1e1b4b');
      break;
    case 'sparkle': {
      const r = Math.floor(time * 6) % 2 === 0 ? 4 : 3;
      rect(ctx, bx - r, by - 1, r * 2 + 1, 2, '#f59e0b');
      rect(ctx, bx - 1, by - r, 2, r * 2 + 1, '#f59e0b');
      rect(ctx, bx - 1, by - 1, 2, 2, '#fef08a');
      break;
    }
    case 'music':
      rect(ctx, bx - 4, by - 4, 2, 7, '#7c3aed');
      rect(ctx, bx - 6, by + 1, 4, 3, '#7c3aed');
      rect(ctx, bx + 2, by - 5, 2, 7, '#ec4899');
      rect(ctx, bx, by, 4, 3, '#ec4899');
      rect(ctx, bx - 4, by - 5, 8, 2, '#7c3aed');
      break;
    case 'pact':
      rect(ctx, bx - 3, by - 4, 6, 6, '#e879f9');
      rect(ctx, bx - 1, by - 2, 2, 2, '#ffffff');
      break;
    default:
      break;
  }
}

interface CompactNameTag {
  id: string;
  label: string;
  cx: number;
  baseY: number;
  speaking: boolean;
  isPlayer: boolean;
}

function drawCompactNameTags(ctx: CanvasRenderingContext2D, state: ManorRenderState): void {
  const floorY = getManorFloorY(state.roomId);
  const floorDelta = floorY - MANOR_FLOOR_Y;
  const tags: CompactNameTag[] = state.storyActors.map((actor) => ({
    id: actor.id,
    label: actor.name,
    cx: Math.round(actor.x),
    baseY: Math.round(actor.y + floorDelta + 6),
    speaking: Boolean(actor.isSpeaking),
    isPlayer: false,
  }));

  const safeBottomY = 316;
  const playerPillH = 12;
  if (state.playerName) {
    const pBelowY = floorY + 6;
    const pBaseY =
      floorY >= 304 || pBelowY + playerPillH > safeBottomY
        ? Math.max(16, Math.round(floorY - state.playerHopY - 80 - playerPillH))
        : pBelowY;
    tags.push({
      id: '__player__',
      label: state.playerName,
      cx: Math.round(state.playerX),
      baseY: pBaseY,
      speaking: state.playerSpeaking,
      isPlayer: true,
    });
  }

  if (tags.length === 0) return;

  ctx.save();
  try {
    ctx.font = '700 8.5px "Microsoft YaHei", "PingFang SC", monospace';

    // Measure and clamp horizontally, then stagger Y if any two pills overlap
    const placed: Array<{
      tag: CompactNameTag;
      x: number;
      y: number;
      w: number;
      h: number;
    }> = [];

    const sorted = [...tags].sort((a, b) => a.cx - b.cx);
    for (const tag of sorted) {
      const tw = Math.ceil(ctx.measureText(tag.label).width);
      const w = Math.max(32, Math.min(76, tw + (tag.speaking ? 14 : 10)));
      const h = 12;
      const x = Math.max(6, Math.min(MANOR_W - w - 6, Math.round(tag.cx - w / 2)));
      let y = tag.baseY;

      // Anti-overlap check against already placed pills
      for (const prev of placed) {
        const horizOverlap = x < prev.x + prev.w + 3 && x + w + 3 > prev.x;
        const vertOverlap = Math.abs(y - prev.y) < h + 2;
        if (horizOverlap && vertOverlap) {
          y = prev.y + h + 3;
        }
      }
      // Keep strictly inside canvas bottom (and player nameplate above bottom touch safe band)
      if (tag.isPlayer && y + h > safeBottomY) {
        y = Math.max(16, Math.round(floorY - state.playerHopY - 80 - h));
      } else {
        y = Math.min(MANOR_H - h - 4, y);
      }
      placed.push({ tag, x, y, w, h });
    }

    for (const item of placed) {
      const { tag, x, y, w, h } = item;
      const borderCol = tag.speaking
        ? '#fbbf24'
        : tag.isPlayer
          ? '#38bdf8'
          : '#64748b';
      const topHi = tag.speaking
        ? 'rgba(254, 240, 138, 0.72)'
        : tag.isPlayer
          ? 'rgba(125, 211, 252, 0.45)'
          : 'rgba(148, 163, 184, 0.28)';
      const bgCol = tag.speaking ? 'rgba(28, 18, 44, 0.92)' : 'rgba(13, 10, 24, 0.84)';

      drawSteppedPill(ctx, x, y, w, h, bgCol, borderCol, topHi);
      if (tag.speaking) {
        const pip = Math.sin(state.time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
        rect(ctx, x + 3, y + 5, 2, 2, pip);
        rect(ctx, x + w - 5, y + 5, 2, 2, pip);
      }
      ctx.fillStyle = tag.speaking ? '#fef08a' : tag.isPlayer ? '#e0f2fe' : '#f1f5f9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag.label, x + Math.floor(w / 2), y + 6.5);
    }

  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Story Clues, Walk Target Ripple, Atmosphere & Stage Cues
// ============================================================================

function drawWalkTargetBeacon(
  ctx: CanvasRenderingContext2D,
  targetX: number,
  time: number,
  floorY = MANOR_FLOOR_Y
): void {
  const pulse = (((time * 1.8) % 1) + 1) % 1;
  const rx = Math.max(1, Math.round(7 + pulse * 14));
  const ry = Math.max(1, Math.round(3 + pulse * 5));
  const alpha = (1 - pulse) * 0.72;
  ctx.save();
  try {
    ctx.strokeStyle = `rgba(253, 224, 71, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(Math.round(targetX), floorY + 1, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    rect(ctx, Math.round(targetX) - 2, floorY, 4, 2, '#fef08a');
  } finally {
    ctx.restore();
  }
}

function drawFittedHintBox(
  ctx: CanvasRenderingContext2D,
  box: ManorHitRect,
  label: string,
  opts: {
    active: boolean;
    completed?: boolean;
    tone: 'clue' | 'suspect' | 'mechanism' | 'danger';
    time: number;
    /** Extra vertical lift (logical px) so suspect pills clear floating NPC emote bubbles cleanly */
    pillOffsetY?: number;
  }
): void {
  const { active, completed = false, tone, time, pillOffsetY = 0 } = opts;
  const x = Math.round(box.x);
  const y = Math.round(box.y);
  const w = Math.round(box.w);
  const h = Math.round(box.h);
  const cx = Math.round(x + w / 2);
  const pulse = 0.68 + 0.32 * Math.sin(time * 4.4 + x * 0.05);

  if (completed) {
    // Compact completed emerald corner brackets + label when hovered/nearby
    const arm = active ? 7 : 4;
    ctx.fillStyle = active ? '#6ee7b7' : 'rgba(52, 211, 153, 0.55)';
    ctx.fillRect(x, y, arm, 2);
    ctx.fillRect(x, y, 2, arm);
    ctx.fillRect(x + w - arm, y, arm, 2);
    ctx.fillRect(x + w - 2, y, 2, arm);
    ctx.fillRect(x, y + h - 2, arm, 2);
    ctx.fillRect(x, y + h - arm, 2, arm);
    ctx.fillRect(x + w - arm, y + h - 2, arm, 2);
    ctx.fillRect(x + w - 2, y + h - arm, 2, arm);

    const badgeY = Math.max(36, y - 6 - pillOffsetY);
    const bx = cx - 6;
    const by = badgeY - 6;
    drawSteppedPill(
      ctx,
      bx,
      by,
      13,
      13,
      '#065f46',
      active ? '#6ee7b7' : '#34d399',
      'rgba(167, 243, 208, 0.55)'
    );
    rect(ctx, bx + 3, by + 6, 2, 2, '#ecfdf5');
    rect(ctx, bx + 4, by + 7, 2, 2, '#ecfdf5');
    rect(ctx, bx + 6, by + 6, 2, 2, '#ecfdf5');
    rect(ctx, bx + 7, by + 5, 2, 2, '#ecfdf5');
    rect(ctx, bx + 8, by + 4, 2, 2, '#a7f3d0');

    if (active) {
      const doneText = `✓ ${label}`;
      ctx.font = '700 9.5px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(doneText).width);
      const pw = Math.max(52, Math.min(168, tw + 12));
      const ph = 15;
      const pillX = Math.max(8, Math.min(MANOR_W - pw - 8, Math.round(cx - pw / 2)));
      const pillY = Math.max(18, by - 18);
      drawSteppedPill(
        ctx,
        pillX,
        pillY,
        pw,
        ph,
        'rgba(8, 32, 26, 0.92)',
        '#34d399',
        'rgba(167, 243, 208, 0.55)'
      );
      ctx.fillStyle = '#a7f3d0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(doneText, pillX + Math.floor(pw / 2), pillY + 8);
    }
    return;
  }

  // Subtle fill wash inside the fitted sprite box
  const fillTint =
    tone === 'danger'
      ? active
        ? 'rgba(225, 29, 72, 0.24)'
        : 'rgba(225, 29, 72, 0.10)'
      : tone === 'mechanism'
        ? active
          ? 'rgba(56, 189, 248, 0.18)'
          : 'rgba(56, 189, 248, 0.08)'
        : tone === 'suspect'
          ? active
            ? 'rgba(56, 189, 248, 0.14)'
            : 'rgba(56, 189, 248, 0.05)'
          : active
            ? 'rgba(251, 191, 36, 0.16)'
            : 'rgba(251, 191, 36, 0.06)';
  ctx.fillStyle = fillTint;
  ctx.fillRect(x, y, w, h);

  // Crisp stepped pixel corner brackets tightly framing the exact sprite box (ZERO strokeRect!)
  const pad = active ? 2 : 1;
  const x1 = x - pad;
  const y1 = y - pad;
  const x2 = x + w + pad;
  const y2 = y + h + pad;
  const arm = Math.min(active ? 9 : 6, Math.max(4, Math.floor(Math.min(w, h) * 0.35)));
  const cornerCol =
    tone === 'danger'
      ? active
        ? '#fda4af'
        : `rgba(244, 63, 94, ${(0.88 * pulse).toFixed(2)})`
      : tone === 'mechanism'
        ? active
          ? '#bae6fd'
          : `rgba(56, 189, 248, ${(0.85 * pulse).toFixed(2)})`
        : tone === 'suspect'
          ? active
            ? '#7dd3fc'
            : `rgba(56, 189, 248, ${(0.72 * pulse).toFixed(2)})`
          : active
            ? '#fef08a'
            : `rgba(251, 191, 36, ${(0.78 * pulse).toFixed(2)})`;

  ctx.fillStyle = cornerCol;
  // Top-left stepped corner
  ctx.fillRect(x1, y1, arm, 2);
  ctx.fillRect(x1, y1, 2, arm);
  ctx.fillRect(x1 + 2, y1 + 2, 2, 2);
  // Top-right stepped corner
  ctx.fillRect(x2 - arm, y1, arm, 2);
  ctx.fillRect(x2 - 2, y1, 2, arm);
  ctx.fillRect(x2 - 4, y1 + 2, 2, 2);
  // Bottom-left stepped corner
  ctx.fillRect(x1, y2 - 2, arm, 2);
  ctx.fillRect(x1, y2 - arm, 2, arm);
  ctx.fillRect(x1 + 2, y2 - 4, 2, 2);
  // Bottom-right stepped corner
  ctx.fillRect(x2 - arm, y2 - 2, arm, 2);
  ctx.fillRect(x2 - 2, y2 - arm, 2, arm);
  ctx.fillRect(x2 - 4, y2 - 4, 2, 2);

  // Crisp fitted label pill above the sprite box
  ctx.font = '700 9.5px "Microsoft YaHei", "PingFang SC", monospace';
  const tw = Math.ceil(ctx.measureText(label).width);
  const pw = Math.max(52, Math.min(168, tw + 12));
  const ph = 15;
  const pillX = Math.max(8, Math.min(MANOR_W - pw - 8, Math.round(cx - pw / 2)));
  const pillY = Math.max(18, y1 - ph - 4 - pillOffsetY);
  const borderCol =
    tone === 'danger'
      ? active
        ? '#fda4af'
        : '#e11d48'
      : tone === 'mechanism'
        ? active
          ? '#bae6fd'
          : '#38bdf8'
        : tone === 'suspect'
          ? active
            ? '#7dd3fc'
            : '#0284c7'
          : active
            ? '#fde047'
            : '#d97706';
  const topHi =
    tone === 'danger'
      ? 'rgba(253, 164, 175, 0.65)'
      : tone === 'clue'
        ? 'rgba(254, 240, 138, 0.65)'
        : 'rgba(186, 230, 253, 0.65)';
  drawSteppedPill(
    ctx,
    pillX,
    pillY,
    pw,
    ph,
    tone === 'danger'
      ? active
        ? 'rgba(56, 9, 22, 0.96)'
        : 'rgba(34, 6, 15, 0.90)'
      : active
        ? 'rgba(24, 18, 42, 0.94)'
        : 'rgba(12, 16, 30, 0.88)',
    borderCol,
    topHi
  );
  ctx.fillStyle = tone === 'danger' ? '#ffe4e6' : tone === 'clue' ? '#fef9c3' : '#e0f2fe';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, pillX + Math.floor(pw / 2), pillY + 8);
}

function drawHotspotsAndBeacons(ctx: CanvasRenderingContext2D, state: ManorRenderState): void {
  const t = state.time;
  const caskSlide = clamp01(state.caskSlide ?? (state.hollowCaskOpened ? 1 : 0));
  const showAll = Boolean(state.showHints && state.storyClues.length);
  const hoveredId = state.hoveredHotspotId;

  // When showHints is OFF, still draw crisp hover feedback for hovered interactive props/haunts!
  if (!showAll && !hoveredId) return;

  ctx.save();
  try {
    for (const hs of state.storyClues) {
      const isHovered = hoveredId === hs.id;
      if (!showAll && !isHovered) continue;
      const fitted =
        state.roomId === 'hall' && hs.id === 'hs_hearth_flue' && hs.completed
          ? { x: 255, y: 152, w: 112, h: 46 }
          : getManorHotspotRect(
              hs.id,
              hs.kind,
              { x: hs.x, y: hs.y, w: hs.w, h: hs.h },
              state.storyActors,
              caskSlide,
              state.roomId
            );
      const active = state.nearbyHotspotId === hs.id || isHovered;
      let pillOffsetY = 0;
      if (hs.kind === 'suspect') {
        const actorId = hs.id.startsWith('hs_talk_') ? hs.id.slice('hs_talk_'.length) : '';
        const actor = state.storyActors.find((a) => a.id === actorId);
        const hasEmote = Boolean(actor && actor.emote && actor.emote !== 'none');
        // Emote bubble floats around actor.y - 78 (top edge ~box.y - 19); lift pill cleanly above it
        pillOffsetY = hasEmote ? 28 : 8;
      }
      drawFittedHintBox(ctx, fitted, `${hs.emoji} ${hs.label}`, {
        active,
        completed: hs.completed,
        tone: hs.kind === 'suspect' ? 'suspect' : 'clue',
        time: t,
        pillOffsetY,
      });
    }

    // Also draw fitted mechanism hint boxes tightly framing exact interactive levers & hatches!
    const mechs = getManorMechanismRects(state.roomId, {
      cellarUnlocked: state.cellarUnlocked,
      caskSlide,
    });
    if (mechs.studyLever && (showAll || hoveredId === '__mech_study_lever__')) {
      drawFittedHintBox(ctx, mechs.studyLever, '◆ 铜狮烛台机关', {
        active: hoveredId === '__mech_study_lever__',
        completed: (state.bookshelfSlide ?? 0) > 0.85,
        tone: 'mechanism',
        time: t,
      });
    }
    if (mechs.cellarHatch && (showAll || hoveredId === '__mech_cellar_hatch__')) {
      drawFittedHintBox(ctx, mechs.cellarHatch, '◈ 地下酒窖暗门', {
        active: hoveredId === '__mech_cellar_hatch__',
        completed: false,
        tone: 'mechanism',
        time: t,
      });
    }
    if (mechs.caskSpigot && (showAll || hoveredId === '__mech_cask_spigot__')) {
      drawFittedHintBox(ctx, mechs.caskSpigot, '◆ 1896 酒桶铜栓', {
        active: hoveredId === '__mech_cask_spigot__',
        completed: caskSlide > 0.85,
        tone: 'mechanism',
        time: t,
      });
    }

    // Subtle crimson taboo warning boxes & haunted hall fireplace hover feedback
    if (state.roomId === 'dining' && (showAll || hoveredId === '__trap_poison_wine__')) {
      drawFittedHintBox(ctx, DINING_POISON_WINE_RECT, '[!] 未验毒黑莓酒杯', {
        active: hoveredId === '__trap_poison_wine__',
        completed: false,
        tone: 'danger',
        time: t,
      });
    }
    if (
      state.roomId === 'study' &&
      (state.bookshelfSlide ?? 0) < 0.5 &&
      (showAll || hoveredId === '__trap_chimney_blade__')
    ) {
      drawFittedHintBox(ctx, STUDY_FIREBOX_RECT, '[!] 未解除烟道暗口', {
        active: hoveredId === '__trap_chimney_blade__',
        completed: false,
        tone: 'danger',
        time: t,
      });
    }
    if (state.roomId === 'hall' && hoveredId === '__haunt_fireplace__') {
      drawFittedHintBox(ctx, HALL_FIREPLACE_HAUNT_RECT, '[!] 窥探壁炉暗火', {
        active: true,
        completed: false,
        tone: 'danger',
        time: t,
      });
    }

  } finally {
    ctx.restore();
  }
}

function drawManorAtmosphere(ctx: CanvasRenderingContext2D, state: ManorRenderState): void {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);
  const horror = clamp01(state.horrorIntensity ?? 0);

  // Peaceful refined start (horror = 0) stays warm & bright; storm darkness deepens progressively with each nursery-rhyme stage
  let darkAlpha =
    state.roomId === 'cellar'
      ? 0.14 + horror * 0.22
      : state.roomId === 'attic' || state.roomId === 'corridor'
        ? 0.08 + horror * 0.2
        : 0.03 + horror * 0.17;
  if (state.stageCue === 'dawn_burst') {
    darkAlpha *= 0.15;
  }
  darkAlpha *= 1 - dawn * 0.9;

  const maskCanvas = getManorMaskCanvas();
  if (maskCanvas && darkAlpha > 0.03) {
    const mCtx = maskCanvas.getContext('2d');
    if (mCtx) {
      mCtx.clearRect(0, 0, MANOR_W, MANOR_H);
      mCtx.globalCompositeOperation = 'source-over';
      mCtx.fillStyle = `rgba(9, 12, 24, ${darkAlpha.toFixed(3)})`;
      mCtx.fillRect(0, 0, MANOR_W, MANOR_H);

      mCtx.globalCompositeOperation = 'destination-out';
      const floorY = getManorFloorY(state.roomId);
      const floorDelta = floorY - MANOR_FLOOR_Y;
      const py = floorY - 26 - state.playerHopY;
      drawLayeredGlow(mCtx, state.playerX, py, 88, 76, 0, 0, 0, 0.9, 4);
      for (const actor of state.storyActors) {
        drawLayeredGlow(
          mCtx,
          actor.x,
          actor.y + floorDelta - 26,
          actor.isSpeaking ? 70 : 50,
          actor.isSpeaking ? 60 : 46,
          0,
          0,
          0,
          actor.isSpeaking ? 0.86 : 0.64,
          3
        );
      }
      if (state.roomId === 'hall') {
        drawLayeredGlow(mCtx, 311, 224, 114, 76, 0, 0, 0, 0.86, 3);
        if ((state.cellarHatchOpen ?? 0) > 0.05) {
          drawLayeredGlow(mCtx, 542, 232, 86, 78, 0, 0, 0, 0.92, 3);
        }
      } else if (state.roomId === 'study') {
        if ((state.bookshelfSlide ?? 0) > 0.05) {
          drawLayeredGlow(mCtx, 486, 186, 94, 88, 0, 0, 0, 0.92, 3);
        }
      } else if (state.roomId === 'attic') {
        drawLayeredGlow(mCtx, 320, 120, 114, 94, 0, 0, 0, 0.84, 3);
      } else if (state.roomId === 'cellar') {
        drawLayeredGlow(mCtx, 344, 198, 98, 84, 0, 0, 0, 0.88, 3);
        if ((state.caskSlide ?? 0) > 0.05) {
          drawLayeredGlow(mCtx, 376, 204, 118, 96, 0, 0, 0, 0.94, 3);
        }
      }

      mCtx.globalCompositeOperation = 'source-over';
      if (maskCanvas.width > 0 && maskCanvas.height > 0) {
        ctx.drawImage(maskCanvas, 0, 0);
      }
    }
  }

  // Stage Cues (crisp pixel animation)
  if (state.stageCue === 'snow_gust') {
    for (let i = 0; i < 18; i++) {
      const gx =
        ((((i * 41 - t * 140) % (MANOR_W + 40)) + (MANOR_W + 40)) % (MANOR_W + 40)) - 20;
      const gy = 52 + ((i * 29 + Math.floor(t * 28)) % 190);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.28)';
      ctx.fillRect(Math.round(gx), gy, 10, 1);
      ctx.fillRect(Math.round(gx) - 4, gy + 1, 6, 1);
    }
  } else if (state.stageCue === 'secret_draft') {
    for (let i = 0; i < 12; i++) {
      const dx = 180 + ((i * 34 + t * 38) % 280);
      const dy = 140 + Math.sin(t * 2.5 + i) * 44;
      ctx.fillStyle = 'rgba(165, 243, 252, 0.28)';
      ctx.fillRect(Math.round(dx), Math.round(dy), 12, 2);
    }
  } else if (state.stageCue === 'clock_chime') {
    const ring = (((t * 1.4) % 1) + 1) % 1;
    ctx.strokeStyle = `rgba(253, 224, 71, ${((1 - ring) * 0.5).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(246, 98, Math.max(1, 18 + ring * 54), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Golden Alpine Dawn Rays (Finale & dawn_burst cue)
  const effectiveDawn = Math.max(dawn, state.stageCue === 'dawn_burst' ? 0.65 : 0);
  if (effectiveDawn > 0.02) {
    for (let ray = 0; ray < 5; ray++) {
      const shimmer = 0.82 + 0.18 * Math.sin(t * 2.1 + ray * 1.3);
      const rx = 86 + ray * 118;
      ctx.fillStyle = `rgba(255, 226, 148, ${(effectiveDawn * 0.18 * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(rx, 42);
      ctx.lineTo(rx + 64, 42);
      ctx.lineTo(rx - 28, 316);
      ctx.lineTo(rx - 98, 316);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = `rgba(255, 212, 134, ${(effectiveDawn * 0.13).toFixed(3)})`;
    ctx.fillRect(0, 0, MANOR_W, MANOR_H);

    for (let m = 0; m < 22; m++) {
      const mx = ((m * 47 + t * (8 + (m % 3) * 3)) % (MANOR_W - 40)) + 20;
      const my = ((((m * 31 - t * 6) % 230) + 230) % 230) + 50;
      const tw = 0.45 + 0.55 * Math.sin(t * 3.6 + m * 2.2);
      ctx.fillStyle = `rgba(254, 240, 138, ${(effectiveDawn * 0.85 * tw).toFixed(2)})`;
      ctx.fillRect(Math.round(mx), Math.round(my), m % 4 === 0 ? 2 : 1, m % 4 === 0 ? 2 : 1);
    }
  }
}

function drawManorHorrorDetails(ctx: CanvasRenderingContext2D, state: ManorRenderState): void {
  const dawn = clamp01(state.dawnProgress);
  const horror = clamp01(state.horrorIntensity ?? 0);
  const intensity = clamp01((1 - dawn) * horror);
  if (intensity <= 0.02) return;

  const showHeavyStains = horror >= 0.5;
  const showScratches = horror >= 0.45;
  const showShadowEyes = horror >= 0.75;

  switch (state.roomId) {
    case 'hall':
      renderHorrorSceneDetails(ctx, state.time, {
        bloodstains: showHeavyStains
          ? [
              { x: 504, y: 266, scale: 1.15, drip: true },
              { x: 548, y: 274, scale: 0.9 },
              { x: 288, y: 264, scale: 1.05 },
              { x: 344, y: 256, scale: 0.85, drip: true },
            ]
          : [{ x: 288, y: 264, scale: 0.85 }],
        scratches: showScratches
          ? [
              { x: 498, y: 208, count: 4, len: 18 },
              { x: 580, y: 218, count: 3, len: 14 },
            ]
          : undefined,
        intensity: intensity * 0.9,
      });
      break;
    case 'dining':
      renderHorrorSceneDetails(ctx, state.time, {
        bloodstains: showHeavyStains
          ? [
              { x: 348, y: 256, scale: 1.25, drip: true },
              { x: 332, y: 270, scale: 0.9 },
              { x: 446, y: 260, scale: 0.85 },
            ]
          : [{ x: 348, y: 256, scale: 0.95 }],
        intensity: intensity * 0.88,
      });
      break;
    case 'corridor':
      renderHorrorSceneDetails(ctx, state.time, {
        scratches: showScratches ? [{ x: 204, y: 168, count: 3, len: 14 }] : undefined,
        cobwebs: showHeavyStains ? [{ corner: 'tl', size: 26 }] : undefined,
        intensity: intensity * 0.82,
      });
      break;
    case 'study':
      renderHorrorSceneDetails(ctx, state.time, {
        bloodstains: showHeavyStains
          ? [
              { x: 326, y: 262, scale: 1.1, drip: true },
              { x: 392, y: 258, scale: 0.9 },
            ]
          : [{ x: 326, y: 262, scale: 0.9 }],
        scratches: showScratches
          ? [
              { x: 46, y: 186, count: 4, len: 20 },
              { x: 590, y: 192, count: 3, len: 16 },
            ]
          : undefined,
        cobwebs: showHeavyStains
          ? [
              { corner: 'tl', size: 32 },
              { corner: 'tr', size: 28 },
            ]
          : undefined,
        shadowEyes:
          showShadowEyes && (state.bookshelfSlide ?? 0) < 0.5
            ? { x: 373, y: 206, color: '#ef4444' }
            : undefined,
        intensity: intensity * 0.92,
      });
      break;
    case 'attic':
      renderHorrorSceneDetails(ctx, state.time, {
        bloodstains: [{ x: 310, y: 262, scale: 0.85 }],
        cobwebs: showHeavyStains
          ? [
              { corner: 'tl', size: 38 },
              { corner: 'tr', size: 38 },
            ]
          : undefined,
        shadowEyes: showShadowEyes ? { x: 96, y: 74, color: '#ef4444' } : undefined,
        intensity: intensity * 0.94,
      });
      break;
    case 'cellar':
      renderHorrorSceneDetails(ctx, state.time, {
        bloodstains: showHeavyStains
          ? [
              { x: 294, y: 268, scale: 1.15, drip: true },
              { x: 422, y: 272, scale: 0.9 },
            ]
          : [{ x: 294, y: 268, scale: 0.95 }],
        scratches: showScratches ? [{ x: 274, y: 188, count: 4, len: 18 }] : undefined,
        cobwebs: showHeavyStains
          ? [
              { corner: 'tl', size: 36 },
              { corner: 'tr', size: 34 },
            ]
          : undefined,
        intensity: intensity * 0.94,
      });
      break;
  }
}

function buildManorPixelcorePreset(state: ManorRenderState): PixelcoreLightingPreset {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);
  const nightScale = 1 - dawn * 0.85;
  const shaftRgb = dawn > 0.35 ? '255, 220, 148' : '148, 206, 255';
  const shaftAlphaBase = dawn > 0.35 ? 0.13 : 0.11;

  const crevices = [
    { y: 258, thickness: 3, alpha: 0.34, rgb: '13, 11, 24' },
    { y: 44, thickness: 2, alpha: 0.2, rgb: '13, 11, 24' },
  ];

  // Player brass detective lantern pool in darker rooms (corridor / attic / cellar)
  const dir = state.facing === 'right' ? 1 : -1;
  const playerLanternPool: PixelcoreLightPool = {
    x: state.playerX + dir * 14,
    y: MANOR_FLOOR_Y - state.playerHopY - 33,
    radius: 58,
    rgb: '255, 186, 94',
    intensity: 0.16 * (1 - dawn * 0.65),
    aspect: 0.82,
    flicker: 0.09,
    seed: 9.3,
  };

  switch (state.roomId) {
    case 'hall': {
      const hatchOpen = clamp01(state.cellarHatchOpen ?? (state.cellarUnlocked ? 1 : 0));
      const pools: PixelcoreLightPool[] = [
        // Roaring granite fireplace hearth glow + warm floor wash
        { x: 311, y: 230, radius: 110, rgb: '255, 178, 86', intensity: 0.27, aspect: 0.64, flicker: 0.11, seed: 1.1 },
        { x: 311, y: 274, radius: 122, rgb: '255, 174, 82', intensity: 0.17, aspect: 0.28, flicker: 0.1, seed: 1.7 },
        // Mantel flanking candle sconces
        { x: 264, y: 151, radius: 50, rgb: '255, 182, 90', intensity: 0.19, aspect: 0.86, flicker: 0.1, seed: 2.3 },
        { x: 358, y: 151, radius: 50, rgb: '255, 182, 90', intensity: 0.19, aspect: 0.86, flicker: 0.1, seed: 2.9 },
        // Grand overhead wrought-iron chandelier
        { x: 311, y: 84, radius: 98, rgb: '255, 186, 98', intensity: 0.18, aspect: 0.56, flicker: 0.06, seed: 3.5 },
      ];
      if (hatchOpen > 0.05) {
        pools.push({
          x: 545,
          y: 232,
          radius: 58,
          rgb: '255, 178, 86',
          intensity: 0.16 * hatchOpen,
          aspect: 0.78,
          flicker: 0.08,
          seed: 4.1,
        });
      }
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 76, y: 58, width: 78, slantX: 34, height: 220, rgb: shaftRgb, alpha: shaftAlphaBase, floorLanding: true, motes: 6, seed: 1.2 },
        { x: 484, y: 58, width: 78, slantX: -32, height: 220, rgb: shaftRgb, alpha: shaftAlphaBase, floorLanding: true, motes: 6, seed: 2.4 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 138, y: 274, width: 58, height: 12, rgb: shaftRgb, alpha: 0.15, seed: 1.1 },
        { x: 212, y: 280, width: 64, height: 14, rgb: '255, 186, 98', alpha: 0.16, seed: 2.2 },
        { x: 422, y: 280, width: 64, height: 14, rgb: '255, 186, 98', alpha: 0.16, seed: 3.3 },
        { x: 492, y: 274, width: 58, height: 12, rgb: shaftRgb, alpha: 0.15, seed: 4.4 },
      ];
      return {
        ambientRgb: '14, 18, 38',
        ambientAlpha: 0.12 * nightScale,
        edgeVignetteAlpha: 0.1,
        pools,
        shafts,
        crevices,
        speculars,
        framing: 'timber_eaves',
        framingColor: '#0d0b18',
      };
    }

    case 'corridor': {
      const pools: PixelcoreLightPool[] = [
        { x: 198, y: 124, radius: 66, rgb: '255, 178, 86', intensity: 0.22, aspect: 0.82, flicker: 0.1, seed: 5.1 },
        { x: 452, y: 124, radius: 66, rgb: '255, 178, 86', intensity: 0.22, aspect: 0.82, flicker: 0.1, seed: 5.7 },
        playerLanternPool,
      ];
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 88, y: 58, width: 84, slantX: 28, height: 220, rgb: shaftRgb, alpha: shaftAlphaBase + 0.01, floorLanding: true, motes: 6, seed: 5.2 },
        { x: 330, y: 58, width: 84, slantX: 26, height: 220, rgb: shaftRgb, alpha: shaftAlphaBase + 0.01, floorLanding: true, motes: 6, seed: 5.6 },
        { x: 478, y: 58, width: 84, slantX: 24, height: 220, rgb: shaftRgb, alpha: shaftAlphaBase, floorLanding: true, motes: 6, seed: 5.9 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 148, y: 276, width: 62, height: 14, rgb: shaftRgb, alpha: 0.17, seed: 5.3 },
        { x: 392, y: 276, width: 64, height: 14, rgb: shaftRgb, alpha: 0.17, seed: 5.8 },
        { x: 534, y: 278, width: 58, height: 12, rgb: shaftRgb, alpha: 0.15, seed: 6.1 },
      ];
      return {
        ambientRgb: '12, 16, 38',
        ambientAlpha: 0.15 * nightScale,
        edgeVignetteAlpha: 0.12,
        pools,
        shafts,
        crevices: [{ y: 258, thickness: 3, alpha: 0.36, rgb: '13, 11, 24' }],
        speculars,
        framing: 'timber_eaves',
        framingColor: '#0d0b18',
      };
    }

    case 'study': {
      const shelfSlide = clamp01(state.bookshelfSlide ?? 0);
      const pools: PixelcoreLightPool[] = [
        // Study stone fireplace + mantel sconces
        { x: 373, y: 224, radius: 96, rgb: '255, 178, 86', intensity: 0.24, aspect: 0.68, flicker: 0.1, seed: 7.1 },
        { x: 325, y: 143, radius: 52, rgb: '255, 182, 90', intensity: 0.18, aspect: 0.85, flicker: 0.1, seed: 7.4 },
        { x: 421, y: 143, radius: 52, rgb: '255, 182, 90', intensity: 0.18, aspect: 0.85, flicker: 0.1, seed: 7.8 },
        // Brass lion-head candle sconce lever beside right bookshelf
        { x: 449, y: 158, radius: 44, rgb: '255, 178, 86', intensity: 0.17, aspect: 0.88, flicker: 0.11, seed: 8.2 },
      ];
      if (shelfSlide > 0.05) {
        pools.push({
          x: 492,
          y: 196,
          radius: 76,
          rgb: '255, 198, 108',
          intensity: 0.2 * shelfSlide,
          aspect: 0.76,
          flicker: 0.08,
          seed: 8.7,
        });
      }
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 206, y: 54, width: 70, slantX: -24, height: 224, rgb: shaftRgb, alpha: shaftAlphaBase, floorLanding: true, motes: 6, seed: 7.5 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 214, y: 276, width: 58, height: 12, rgb: shaftRgb, alpha: 0.15, seed: 7.2 },
        { x: 373, y: 278, width: 74, height: 14, rgb: '255, 182, 92', alpha: 0.17, seed: 7.9 },
      ];
      return {
        ambientRgb: '14, 16, 36',
        ambientAlpha: 0.13 * nightScale,
        edgeVignetteAlpha: 0.11,
        pools,
        shafts,
        crevices,
        speculars,
        framing: 'timber_eaves',
        framingColor: '#0d0b18',
      };
    }

    case 'dining': {
      const pools: PixelcoreLightPool[] = [
        // Ornate multi-tier brass chandelier overhead
        { x: 320, y: 76, radius: 118, rgb: '255, 186, 96', intensity: 0.23, aspect: 0.56, flicker: 0.07, seed: 10.1 },
        // Wall sconces
        { x: 232, y: 112, radius: 58, rgb: '255, 178, 86', intensity: 0.19, aspect: 0.84, flicker: 0.1, seed: 10.5 },
        { x: 404, y: 112, radius: 58, rgb: '255, 178, 86', intensity: 0.19, aspect: 0.84, flicker: 0.1, seed: 10.9 },
        // Warm banquet table candlelight wash
        { x: 320, y: 204, radius: 98, rgb: '255, 178, 86', intensity: 0.16, aspect: 0.42, flicker: 0.1, seed: 11.3 },
      ];
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 92, y: 56, width: 92, slantX: 28, height: 222, rgb: shaftRgb, alpha: shaftAlphaBase, floorLanding: true, motes: 6, seed: 10.2 },
        { x: 448, y: 56, width: 92, slantX: -28, height: 222, rgb: shaftRgb, alpha: shaftAlphaBase, floorLanding: true, motes: 6, seed: 10.8 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 156, y: 276, width: 62, height: 12, rgb: shaftRgb, alpha: 0.15, seed: 10.3 },
        { x: 320, y: 280, width: 84, height: 14, rgb: '255, 188, 98', alpha: 0.16, seed: 10.6 },
        { x: 482, y: 276, width: 62, height: 12, rgb: shaftRgb, alpha: 0.15, seed: 11.1 },
      ];
      return {
        ambientRgb: '14, 16, 36',
        ambientAlpha: 0.11 * nightScale,
        edgeVignetteAlpha: 0.1,
        pools,
        shafts,
        crevices,
        speculars,
        framing: 'timber_eaves',
        framingColor: '#0d0b18',
      };
    }

    case 'attic': {
      const swayAngle = Math.sin(t * 2.4) * 0.14;
      const lanternX = 320 + Math.sin(swayAngle) * 58;
      const lanternY = 37 + Math.cos(swayAngle) * 58 + 9;
      const pools: PixelcoreLightPool[] = [
        // Swaying overhead brass storm lantern
        { x: lanternX, y: lanternY, radius: 92, rgb: '255, 178, 86', intensity: 0.25, aspect: 0.78, flicker: 0.1, seed: 12.1 },
        { x: lanternX + Math.sin(swayAngle) * 26, y: 274, radius: 88, rgb: '255, 184, 96', intensity: 0.14, aspect: 0.28, flicker: 0.08, seed: 12.4 },
        // Shortwave radio console glow (emerald once tuned, intermittent cyan spark when snipped)
        state.radioFixed
          ? { x: 278, y: 186, radius: 52, rgb: '52, 211, 153', intensity: 0.2, aspect: 0.74, flicker: 0.06, seed: 12.8 }
          : { x: 317, y: 190, radius: 38, rgb: '104, 212, 255', intensity: Math.sin(t * 9.2) > 0.45 ? 0.22 : 0.05, aspect: 0.75, flicker: 0.18, seed: 12.9 },
        playerLanternPool,
      ];
      const shafts: PixelcoreVolumetricShaft[] = [
        { x: 206, y: 48, width: 96, slantX: -26, height: 230, rgb: shaftRgb, alpha: shaftAlphaBase + 0.01, floorLanding: true, motes: 7, seed: 12.2 },
        { x: 336, y: 48, width: 96, slantX: 22, height: 230, rgb: shaftRgb, alpha: shaftAlphaBase + 0.01, floorLanding: true, motes: 7, seed: 12.6 },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 224, y: 278, width: 64, height: 12, rgb: shaftRgb, alpha: 0.15, seed: 12.3 },
        { x: 320, y: 282, width: 68, height: 12, rgb: '255, 184, 94', alpha: 0.14, seed: 12.5 },
        { x: 414, y: 278, width: 64, height: 12, rgb: shaftRgb, alpha: 0.15, seed: 12.7 },
      ];
      return {
        ambientRgb: '12, 14, 34',
        ambientAlpha: 0.16 * nightScale,
        edgeVignetteAlpha: 0.13,
        pools,
        shafts,
        crevices: [{ y: 258, thickness: 3, alpha: 0.38, rgb: '13, 11, 24' }],
        speculars,
        framing: 'timber_eaves',
        framingColor: '#0d0b18',
      };
    }

    case 'cellar': {
      const caskSlide = clamp01(state.caskSlide ?? (state.hollowCaskOpened ? 1 : 0));
      const pools: PixelcoreLightPool[] = [
        // 4 wrought-iron cellar wall sconces on masonry arch piers
        { x: 60, y: 125, radius: 58, rgb: '255, 174, 82', intensity: 0.21, aspect: 0.84, flicker: 0.11, seed: 14.1 },
        { x: 240, y: 125, radius: 60, rgb: '255, 174, 82', intensity: 0.21, aspect: 0.84, flicker: 0.11, seed: 14.5 },
        { x: 420, y: 125, radius: 60, rgb: '255, 174, 82', intensity: 0.21, aspect: 0.84, flicker: 0.11, seed: 14.9 },
        { x: 580, y: 125, radius: 58, rgb: '255, 174, 82', intensity: 0.21, aspect: 0.84, flicker: 0.11, seed: 15.3 },
        // Hidden candlelit golden sanctuary behind the 1896 oak cask
        {
          x: 334,
          y: 198,
          radius: 72 + caskSlide * 38,
          rgb: '255, 186, 92',
          intensity: 0.13 + caskSlide * 0.16,
          aspect: 0.72,
          flicker: 0.1,
          seed: 15.8,
        },
        playerLanternPool,
      ];
      const shafts: PixelcoreVolumetricShaft[] = [
        {
          x: 504,
          y: 56,
          width: 68,
          slantX: -48,
          height: 222,
          rgb: dawn > 0.25 ? '255, 218, 140' : '148, 206, 255',
          alpha: dawn > 0.25 ? 0.15 : 0.1,
          floorLanding: true,
          motes: 6,
          seed: 14.4,
        },
      ];
      const speculars: PixelcoreSpecularStreak[] = [
        { x: 240, y: 280, width: 62, height: 12, rgb: '255, 178, 86', alpha: 0.14, seed: 14.2 },
        { x: 420, y: 280, width: 62, height: 12, rgb: '255, 178, 86', alpha: 0.14, seed: 14.6 },
        { x: 492, y: 276, width: 58, height: 12, rgb: shaftRgb, alpha: 0.14, seed: 15.1 },
      ];
      return {
        ambientRgb: '11, 13, 30',
        ambientAlpha: 0.18 * nightScale,
        edgeVignetteAlpha: 0.14,
        pools,
        shafts,
        crevices: [{ y: 258, thickness: 4, alpha: 0.4, rgb: '13, 11, 24' }],
        speculars,
        framing: 'timber_eaves',
        framingColor: '#0d0b18',
      };
    }
  }
}

function drawForegroundSill(ctx: CanvasRenderingContext2D, isHd = false): void {
  beginHiRes(ctx);
  try {
    if (isHd) {
      // Sleek 8px oak sill trim at the very bottom so the full 1280×720 HD floor stays 100% unobstructed!
      hrRect(ctx, 0, HR_H - 8, HR_W, 8, '#0b0a10');
      hrRect(ctx, 0, HR_H - 10, HR_W, 2, '#694731');
      return;
    }
    hrRect(ctx, 0, HR_SILL_Y, HR_W, HR_H - HR_SILL_Y, '#0b0a10');
    hrRect(ctx, 0, HR_SILL_Y, HR_W, 6, '#2d211a');
    hrRect(ctx, 0, HR_SILL_Y + 6, HR_W, 2, '#694731');
    hrRect(ctx, 0, HR_SILL_Y + 8, HR_W, 2, '#17100c');
  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Independent Stateful Interactive Mechanisms & Live Flames (Over HD Backdrop)
// ============================================================================

function drawManorHdLiveMechanisms(
  ctx: CanvasRenderingContext2D,
  state: ManorRenderState
): void {
  const t = state.time;
  beginHiRes(ctx);
  try {

    switch (state.roomId) {
      case 'hall': {
        // Organic dancing ember flames & rising sparks nested cleanly inside the HD hearth opening (hi-res cx=634, y=496..534)
        const fPulse = 0.84 + 0.16 * Math.sin(t * 7.8);
        for (let tongue = 0; tongue < 5; tongue++) {
          const tx = 608 + tongue * 13 + Math.round(Math.sin(t * 9.5 + tongue * 1.4) * 3);
          const th = 14 + Math.round((Math.sin(t * 12 + tongue * 1.9) * 0.5 + 0.5) * 14);
          const tw = tongue === 2 ? 12 : 8;
          ctx.fillStyle = 'rgba(234, 88, 12, 0.72)';
          ctx.fillRect(tx - Math.floor(tw / 2), 524 - th, tw, th);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.78)';
          ctx.fillRect(tx - Math.floor(tw / 3), 526 - Math.round(th * 0.65), Math.max(4, Math.floor((tw * 2) / 3)), Math.round(th * 0.65));
        }
        for (let sp = 0; sp < 6; sp++) {
          const life = (t * 0.9 + sp * 0.17) % 1;
          const sx = 610 + sp * 9 + Math.round(Math.sin(life * 7 + sp) * 6);
          const sy = Math.round(520 - life * 58);
          ctx.fillStyle = `rgba(254, 240, 138, ${(Math.sin(life * Math.PI) * 0.88).toFixed(2)})`;
          ctx.fillRect(sx, sy, 3, 3);
        }
        drawLayeredGlow(ctx, 634, 502, 118 * fPulse, 76 * fPulse, 251, 146, 60, 0.28, 4);

        // Mantel & chandelier candle flame flickers
        for (const [cx, cy] of [
          [528, 302],
          [716, 302],
          [634, 168],
        ] as const) {
          const fl = Math.sin(t * 14 + cx) > 0.2 ? 2 : 0;
          hrRect(ctx, cx - 2, cy - 7 - fl, 4, 7 + fl, '#f97316');
          hrRect(ctx, cx - 1, cy - 5 - fl, 2, 5, '#fef08a');
          drawLayeredGlow(ctx, cx, cy - 4, 30, 24, 251, 191, 36, 0.18, 3);
        }

        // Interactive Twin Iron-Bound Cellar Hatch Bulkhead (logical x:498, y:184, w:72, h:96 -> hi-res 1004..1140, 372..556)
        if (state.cellarUnlocked || (state.cellarHatchOpen ?? 0) > 0.01) {
          const hatchOpen = clamp01(state.cellarHatchOpen ?? (state.cellarUnlocked ? 1 : 0));
          const hatchX = 1004;
          const hatchY = 372;
          const hatchW = 136;
          const hatchH = 184;
          const leafW = Math.floor(hatchW / 2);
          const doorSlide = Math.round(hatchOpen * (leafW - 14));

          if (hatchOpen > 0.02) {
            hrRect(ctx, hatchX, hatchY, hatchW, hatchH, '#071a16');
            const pulse = 0.78 + 0.22 * Math.sin(t * 4.5);
            drawLayeredGlow(ctx, hatchX + hatchW / 2, hatchY + hatchH / 2, 68 * hatchOpen * pulse, 72 * hatchOpen, 52, 211, 153, 0.42 * hatchOpen, 4);
          }
          ctx.save();
          try {
            ctx.beginPath();
            ctx.rect(hatchX - 4, hatchY - 4, hatchW + 8, hatchH + 8);
            ctx.clip();
            for (const [lx, isLeft] of [
              [hatchX - doorSlide, true],
              [hatchX + leafW + doorSlide, false],
            ] as const) {
              hrBevel(ctx, lx, hatchY, leafW, hatchH, '#3b2417', '#120a06', 2);
              hrRect(ctx, lx + 2, hatchY + 18, leafW - 4, 10, '#334155');
              hrRect(ctx, lx + 2, hatchY + hatchH - 28, leafW - 4, 10, '#334155');
              const sealX = isLeft ? lx + leafW - 8 : lx;
              hrRect(ctx, sealX, hatchY + 52, 8, 28, state.cellarUnlocked ? '#34d399' : '#94a3b8');
            }
          } finally {
            ctx.restore();
          }
          if (hatchOpen < 0.04) {
            hrBevel(ctx, hatchX + leafW - 10, hatchY + 58, 20, 22, '#64748b', '#0f172a', 2);
          }
        }
        break;
      }

      case 'corridor': {
        // Complete Floor-Standing Mahogany Gothic Grandfather Clock Cabinet on right solid burgundy wall panel (hi-res x:938..1052, cx=995, y:122..594 -> logical x=468..528, y=68..292, ZERO window overlap!)
        const clockFixed = Boolean(state.clockFixed);
        const clockShiftX = 504;
        ctx.save();
        try {
          ctx.translate(clockShiftX, 0);
          ctx.fillStyle = 'rgba(8, 6, 16, 0.55)';
          ctx.fillRect(426, 588, 130, 10);
          hrBevel(ctx, 434, 136, 114, 18, '#3f2214', '#120906', 2);
          hrBevel(ctx, 452, 122, 78, 16, '#4b2a19', '#120906', 2);
          hrRect(ctx, 486, 110, 10, 14, '#c89b4b');
          hrBevel(ctx, 442, 152, 98, 92, '#3a2013', '#120906', 2);
          hrRect(ctx, 448, 158, 86, 80, '#2a160d');
          hrBevel(ctx, 446, 240, 90, 294, '#361e12', '#120906', 2);
          hrBevel(ctx, 436, 530, 110, 62, '#2d180e', '#120906', 2);
          hrBevel(ctx, 446, 542, 90, 38, '#3e2315', '#1a0d08', 2);
          // Brass dial ring bezel
          hrEllipse(ctx, 491, 193, 35, 35, '#8c6223');
          hrEllipse(ctx, 491, 193, 33, 33, '#d4a64a');
          hrEllipse(ctx, 491, 193, 30, 30, clockFixed ? '#ecfdf5' : '#fffbeb');
          if (clockFixed) {
            const elapsedSec = Math.floor(t) % 3540;
            const liveMin = 1 + Math.floor(elapsedSec / 60);
            const liveSec = elapsedSec % 60;
            const hourAng = -Math.PI / 2 + ((liveMin / 60) * Math.PI * 2) / 12;
            const minAng = -Math.PI / 2 + ((liveMin + liveSec / 60) / 60) * Math.PI * 2;
            const secAng = -Math.PI / 2 + (liveSec / 60) * Math.PI * 2;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(491, 193);
            ctx.lineTo(Math.round(491 + Math.cos(hourAng) * 18), Math.round(193 + Math.sin(hourAng) * 18));
            ctx.stroke();
            ctx.strokeStyle = '#047857';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(491, 193);
            ctx.lineTo(Math.round(491 + Math.cos(minAng) * 25), Math.round(193 + Math.sin(minAng) * 25));
            ctx.stroke();
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(491, 193);
            ctx.lineTo(Math.round(491 + Math.cos(secAng) * 27), Math.round(193 + Math.sin(secAng) * 27));
            ctx.stroke();
            hrEllipse(ctx, 491, 193, 4, 4, '#10b981');
            const colon = Math.floor(t * 2) % 2 === 0 ? ':' : ' ';
            const dispTime = `00${colon}${String(liveMin).padStart(2, '0')}`;
            hrBevel(ctx, 456, 240, 70, 24, '#08221c', '#34d399', 2);
            ctx.fillStyle = '#6ee7b7';
            ctx.font = 'bold 16px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(dispTime, 491, 253);
          } else {
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(491, 193);
            ctx.lineTo(481, 173);
            ctx.stroke();
            ctx.strokeStyle = '#991b1b';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(491, 193);
            ctx.lineTo(517, 199);
            ctx.stroke();
            hrEllipse(ctx, 491, 193, 4, 4, '#b45309');
            hrBevel(ctx, 456, 240, 70, 24, '#1b1824', '#c89b4b', 2);
            ctx.fillStyle = '#fde68a';
            ctx.font = 'bold 16px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('23:17', 491, 253);
          }
          // Glass pendulum window with swinging brass bob & removable golden hairpin
          hrBevel(ctx, 456, 272, 70, 210, '#16131c', clockFixed ? '#34d399' : '#7c4d2b', 2);
          if (clockFixed) {
            drawLayeredGlow(ctx, 491, 380, 44, 86, 16, 185, 129, 0.22, 3);
          }
          ctx.save();
          try {
            ctx.translate(491, 286);
            if (clockFixed) {
              ctx.rotate(Math.sin(t * Math.PI) * 0.16);
            }
            hrRect(ctx, -2, 0, 4, 134, '#c89b4b');
            hrEllipse(ctx, 0, 148, 17, 17, '#b45309');
            hrEllipse(ctx, 0, 148, 14, 14, '#eab308');
            hrEllipse(ctx, -4, 144, 5, 5, '#fef08a');
          } finally {
            ctx.restore();
          }
          if (!clockFixed) {
            hrRect(ctx, 493, 354, 24, 4, '#facc15');
            hrRect(ctx, 510, 352, 6, 3, '#ffffff');
          }
        } finally {
          ctx.restore();
        }
        // Sconce flickers
        for (const sx of [396, 904]) {
          const fl = Math.sin(t * 13 + sx) > 0.2 ? 2 : 0;
          hrRect(ctx, sx - 2, 236 - fl, 4, 7 + fl, '#fef08a');
          drawLayeredGlow(ctx, sx, 240, 34, 28, 251, 191, 36, 0.22, 3);
        }
        break;
      }

      case 'study': {
        const bsSlide = clamp01(state.bookshelfSlide ?? 0);
        const leverLockedDown = bsSlide >= 0.5;
        // Secret icy-blue chimney passage revealed behind right bookshelf when sliding open!
        if (bsSlide > 0.02) {
          const chX = 906;
          const chY = 104;
          const chW = Math.round(104 * bsSlide);
          const chH = 412;
          hrBevel(ctx, chX - 2, chY - 2, chW + 4, chH + 2, '#1b2c42', '#0a0f1a', 2);
          const icyPulse = 0.78 + 0.22 * Math.sin(t * 3.8);
          drawLayeredGlow(ctx, chX + chW / 2, chY + 220, 72 * bsSlide * icyPulse, 134 * bsSlide, 56, 189, 248, 0.36 * bsSlide, 4);
        }

        // Interactive Brass Lion-Head Candle Sconce Lever (logical x:432, y:136 -> hi-res 896, 314)
        const lvX = 896;
        const lvY = 314;
        hrEllipse(ctx, lvX, lvY, 13, 13, '#c89b4b');
        hrEllipse(ctx, lvX, lvY + 2, 4, 4, leverLockedDown ? '#10b981' : '#b45309');
        const leverAngle = lerpNum(-0.72, 2.36, bsSlide);
        ctx.save();
        try {
          ctx.translate(lvX, lvY + 3);
          ctx.rotate(leverAngle);
          hrBevel(ctx, -3, -3, 36, 7, '#c89b4b', '#2b1b0a', 1);
          hrRect(ctx, 2, -1, 28, 2, '#fef08a');
          hrEllipse(ctx, 32, 0, 5, 5, leverLockedDown ? '#34d399' : '#d97706');
        } finally {
          ctx.restore();
        }
        const tipX = Math.round(lvX + Math.cos(leverAngle) * 30);
        const tipY = Math.round(lvY + 3 + Math.sin(leverAngle) * 30);
        const flY = tipY - 20 - (Math.sin(t * 14) > 0.2 ? 2 : 0);
        hrRect(ctx, tipX - 3, flY + 1, 6, 6, leverLockedDown ? '#10b981' : '#f97316');
        hrRect(ctx, tipX - 2, flY, 4, 5, leverLockedDown ? '#a7f3d0' : '#fef08a');
        drawLayeredGlow(
          ctx,
          tipX,
          tipY - 14,
          36,
          30,
          leverLockedDown ? 52 : 251,
          leverLockedDown ? 211 : 191,
          leverLockedDown ? 153 : 36,
          0.28,
          3
        );

        // Study icy-draft bookshelf trap glint & curling chill ribbons aligned to STUDY_FIREBOX_RECT on left ladder alcove (hi-res cx=346, cy=424)
        if (bsSlide < 0.5) {
          const bladeGlint = 0.55 + 0.45 * Math.sin(t * 5.5);
          for (let bx = 304; bx <= 388; bx += 20) {
            hrRect(ctx, bx + 2, 366, 6, 8, '#94a3b8');
            hrRect(ctx, bx + 4, 374, 2, 4, bladeGlint > 0.72 ? '#f8fafc' : '#cbd5e1');
          }
        }
        for (let d = 0; d < 6; d++) {
          const prog = (t * 0.65 + d * 0.16) % 1;
          const dx = 342 + Math.sin(prog * 6.5 + d) * 26;
          const dy = 480 - prog * 102;
          ctx.fillStyle = `rgba(186, 230, 253, ${(Math.sin(prog * Math.PI) * 0.56).toFixed(2)})`;
          ctx.fillRect(Math.round(dx), Math.round(dy), 14, 3);
        }
        // Emerald banker's lamp glow aligned directly onto the real green lamp shade on HD study desk (hi-res 844, 426)
        drawLayeredGlow(ctx, 844, 426, 66, 48, 74, 222, 128, 0.24, 3);
        break;
      }

      case 'dining': {
        // Candelabra & chandelier candle flickers
        for (const [cx, cy] of [
          [496, 368],
          [784, 368],
          [640, 152],
        ] as const) {
          const fl = Math.sin(t * 14 + cx) > 0.2 ? 2 : 0;
          hrRect(ctx, cx - 3, cy - 8 - fl, 6, 8 + fl, '#f97316');
          hrRect(ctx, cx - 2, cy - 6 - fl, 4, 5, '#fef08a');
          drawLayeredGlow(ctx, cx, cy - 4, 42, 30, 251, 191, 36, 0.22, 3);
        }
        // Warm teacup rising chamomile steam aligned to hs_warm_teacup on banquet table (hi-res 650, 496)
        for (let s = 0; s < 4; s++) {
          const p = (t * 0.78 + s * 0.25) % 1;
          const sx = 650 + Math.round(Math.sin(p * 6.2 + s) * 6);
          const sy = Math.round(496 - p * 44);
          ctx.fillStyle = `rgba(241, 245, 249, ${(Math.sin(p * Math.PI) * 0.76).toFixed(2)})`;
          ctx.fillRect(sx, sy, 4, 6);
        }
        // Taboo Trap #1: Poisoned Blackberry Wine Chalice glint & vapor wisps (DINING_POISON_WINE_RECT: hi-res 840, 518)
        const chalX = 840;
        const chalBaseY = 518;
        const winePulse = 0.72 + 0.28 * Math.sin(t * 4.6);
        drawLayeredGlow(
          ctx,
          chalX,
          chalBaseY - 18,
          state.showHints ? 34 * winePulse : 22 * winePulse,
          state.showHints ? 32 * winePulse : 20 * winePulse,
          225,
          29,
          72,
          (state.showHints ? 0.34 : 0.18) * winePulse,
          3
        );
        for (let w = 0; w < 3; w++) {
          const wp = (t * 0.62 + w * 0.33) % 1;
          const wx = chalX - 2 + Math.round(Math.sin(wp * 6 + w) * 5);
          const wy = Math.round(chalBaseY - 36 - wp * 26);
          ctx.fillStyle = `rgba(244, 63, 94, ${(Math.sin(wp * Math.PI) * 0.48).toFixed(2)})`;
          ctx.fillRect(wx, wy, 3, 4);
        }
        break;
      }

      case 'attic': {
        // Swaying overhead brass storm lantern
        const swayAngle = Math.sin(t * 2.4) * 0.14;
        const lanternX = Math.round(640 + Math.sin(swayAngle) * 116);
        const lanternY = Math.round(74 + Math.cos(swayAngle) * 116);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(640, 74);
        ctx.lineTo(lanternX, lanternY);
        ctx.stroke();
        hrBevel(ctx, lanternX - 14, lanternY, 28, 36, '#b88d42', '#1e140a', 2);
        hrRect(ctx, lanternX - 8, lanternY + 8, 16, 20, '#fef08a');
        drawLayeredGlow(ctx, lanternX, lanternY + 18, 86, 74, 251, 191, 36, 0.3, 4);

        // Shortwave telegraph radio console resting solidly on attic floor inside hs_snipped_wire (hi-res 510..654, 492..546)
        const radioFixed = Boolean(state.radioFixed);
        hrBevel(ctx, 514, 504, 134, 48, '#2b2019', '#0e0907', 2);
        hrRect(ctx, 524, 514, 54, 24, '#0f172a');
        for (let v = 0; v < 3; v++) {
          const vx = 532 + v * 14;
          if (radioFixed) {
            const glowA = 0.72 + 0.28 * Math.sin(t * 7.5 + v * 1.9);
            hrRect(ctx, vx + 3, 520, 4, 12, '#10b981');
            hrRect(ctx, vx + 4, 522, 2, 8, '#a7f3d0');
            drawLayeredGlow(ctx, vx + 5, 525, 18, 18, 16, 185, 129, 0.34 * glowA, 3);
          } else {
            hrRect(ctx, vx + 3, 521, 4, 10, '#1e293b');
          }
        }
        if (radioFixed) {
          hrBevel(ctx, 622, 526, 16, 8, '#059669', '#022c22', 1);
          hrRect(ctx, 626, 529, 8, 2, '#a7f3d0');
          drawLayeredGlow(ctx, 558, 526, 28, 24, 16, 185, 129, 0.28, 3);
        } else if (Math.sin(t * 9.2) > 0.45) {
          hrRect(ctx, 620, 526, 14, 4, '#7dd3fc');
          hrRect(ctx, 625, 520, 4, 15, '#ffffff');
          drawLayeredGlow(ctx, 628, 528, 30, 24, 56, 189, 248, 0.44, 3);
        }
        break;
      }

      case 'cellar': {
        // 4 Wrought-iron cellar wall sconce flames
        for (const sx of [120, 480, 840, 1160]) {
          const fl = Math.sin(t * 13 + sx) > 0.2 ? 2 : 0;
          hrRect(ctx, sx - 3, 242 - fl, 6, 8 + fl, '#f97316');
          hrRect(ctx, sx - 2, 244 - fl, 4, 5, '#fef08a');
          drawLayeredGlow(ctx, sx, 246, 36, 30, 251, 174, 82, 0.22, 3);
        }

        // Giant Hollow "1896" Cask Rolling Mechanism & Sanctuary Glow aligned to real HD right oak barrel (hi-res x=760..896, y=404..588)
        const caskSlide = clamp01(state.caskSlide ?? (state.hollowCaskOpened ? 1 : 0));
        const caskX = 760 + Math.round(caskSlide * 88);
        const sancPulse = 0.85 + 0.15 * Math.sin(t * 4.2);
        if (caskSlide > 0.04) {
          hrBevel(ctx, 756, 384, Math.min(148, Math.round(32 + caskSlide * 116)), 204, '#462c20', '#180d07', 2);
          drawLayeredGlow(ctx, 818, 488, (108 + caskSlide * 48) * sancPulse, 94 * sancPulse, 251, 191, 36, 0.34 * caskSlide, 4);
          drawLightCone(ctx, 814, 396, 68 * caskSlide, 174 * caskSlide, 206, 253, 210, 108, 0.24 * caskSlide * sancPulse);
        }
        // Interactive Brass Spigot Valve Lever mounted right on right rim of HD oak barrel (spX = caskX + 144, spY = 478 -> logical x=448+slide, y=226..254)
        const spX = caskX + 144;
        const spY = 478;
        const spigotUnlocked = caskSlide >= 0.5;
        hrBevel(ctx, spX - 5, spY - 16, 16, 32, '#c89b4b', '#2b1b0a', 2);
        const sealPulse = 0.75 + 0.25 * Math.sin(t * 5.4);
        hrRect(ctx, spX + 1, spY - 12, 4, 4, spigotUnlocked ? '#34d399' : '#f59e0b');
        drawLayeredGlow(
          ctx,
          spX + 3,
          spY - 10,
          spigotUnlocked ? 24 * sealPulse : 14 * sealPulse,
          spigotUnlocked ? 24 * sealPulse : 14 * sealPulse,
          spigotUnlocked ? 52 : 245,
          spigotUnlocked ? 211 : 158,
          spigotUnlocked ? 153 : 11,
          spigotUnlocked ? 0.38 * sealPulse : 0.24 * sealPulse,
          3
        );
        const spigotAngle = lerpNum(0, Math.PI / 2, caskSlide);
        ctx.save();
        try {
          ctx.translate(spX + 3, spY + 2);
          ctx.rotate(spigotAngle);
          hrBevel(ctx, 0, -3, 30, 7, '#eab308', '#2b1b0a', 1);
          hrEllipse(ctx, 30, 0, 6, 6, spigotUnlocked ? '#34d399' : '#f59e0b');
        } finally {
          ctx.restore();
        }

        // Golden seam light around real oak barrel edges when closed + floating cellar dust motes
        if (caskSlide < 0.85) {
          const seamAlpha = clamp01(1 - caskSlide * 0.8);
          ctx.globalAlpha = seamAlpha;
          hrRect(ctx, 760, 412, 4, 170, '#fde047');
          hrRect(ctx, caskX + 136, 412, 4, 170, '#fde047');
          ctx.globalAlpha = 1;
        }
        for (let m = 0; m < 16; m++) {
          const mx = 440 + ((m * 47 + Math.floor(t * 14)) % 440);
          const my = 248 + ((m * 31 + Math.round(Math.sin(t * 1.4 + m) * 26)) % 240);
          const tw = 0.4 + 0.6 * Math.sin(t * 3.2 + m * 1.7);
          ctx.fillStyle = `rgba(254, 240, 138, ${(0.72 * tw).toFixed(2)})`;
          ctx.fillRect(Math.round(mx), Math.round(my), 2, 2);
        }
        break;
      }
    }

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// Main Exported Renderer Entrypoint (640×360 Logical, Native 1280×720 Detail)
// ============================================================================

export function renderSnowstormManorRoom(
  ctx: CanvasRenderingContext2D,
  rawState: ManorRenderState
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
  const safePlayerX = Number.isFinite(rawState.playerX) ? rawState.playerX : MANOR_W / 2;
  const safePlayerHopY = Number.isFinite(rawState.playerHopY) ? rawState.playerHopY : 0;
  const safeWalkTargetX =
    rawState.walkTargetX !== null && Number.isFinite(rawState.walkTargetX)
      ? rawState.walkTargetX
      : null;
  const safeStoryActors = rawState.storyActors
    .filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y))
    .map((a) => (Number.isFinite(a.hopOffset) ? a : { ...a, hopOffset: 0 }));
  const state: ManorRenderState = {
    ...rawState,
    time: safeTime,
    playerX: safePlayerX,
    playerHopY: safePlayerHopY,
    walkTargetX: safeWalkTargetX,
    storyActors: safeStoryActors,
    dawnProgress: clamp01(rawState.dawnProgress),
    bookshelfSlide:
      rawState.bookshelfSlide !== undefined ? clamp01(rawState.bookshelfSlide) : undefined,
    cellarHatchOpen:
      rawState.cellarHatchOpen !== undefined ? clamp01(rawState.cellarHatchOpen) : undefined,
    caskSlide: rawState.caskSlide !== undefined ? clamp01(rawState.caskSlide) : undefined,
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
        MANOR_W,
        MANOR_H
      );

      // 1. HD Instance Room Backdrop (+ Independent Live Mechanisms) OR Native 1280×720 Procedural Fallback
      const hdSceneId = MANOR_HD_SCENE_IDS[state.roomId];
      const drewHdBackdrop = drawHdInstanceBackdrop(ctx, hdSceneId, MANOR_W, MANOR_H, {
        dawnProgress: clamp01(state.dawnProgress),
      });
      if (drewHdBackdrop) {
        drawManorHdLiveMechanisms(ctx, state);
      } else {
        switch (state.roomId) {
          case 'hall':
            drawHallRoom(ctx, state);
            break;
          case 'corridor':
            drawCorridorRoom(ctx, state);
            break;
          case 'study':
            drawStudyRoom(ctx, state);
            break;
          case 'dining':
            drawDiningRoom(ctx, state);
            break;
          case 'attic':
            drawAtticRoom(ctx, state);
            break;
          case 'cellar':
            drawCellarRoom(ctx, state);
            break;
        }
      }

      // 2. Interconnected Manor Doorways
      drawDoorways(ctx, state, drewHdBackdrop);

      // 2B. Gritty 16+ Horror Scene Details (Dried Crimson Stains, Scratches, Cobwebs, Blinking Shadow Eyes — fades by 1 - dawnProgress)
      drawManorHorrorDetails(ctx, state);

      // 3. Click-to-walk target floor ripple (hidden during cinematic close-ups)
      const floorY = getManorFloorY(state.roomId);
      const floorDelta = floorY - MANOR_FLOOR_Y;
      const isCamActive = Boolean(state.cinematicCam?.active);
      if (!isCamActive && state.walkTargetX !== null) {
        drawWalkTargetBeacon(ctx, state.walkTargetX, state.time, floorY);
      }

      // 4. Fitted Clue & Mechanism Hint Boxes (only drawn when `showHints === true` and not in cutscene/close-up)
      if (!isCamActive && state.showHints) {
        drawHotspotsAndBeacons(ctx, state);
      }

      // 5. Y-Sorted Unified Town-Grade 72×96 Cast + Player Layer (aligned per-room to HD unobstructed floorY)
      const timeMs = Math.max(0, state.time * 1000);
      type DepthEnt =
        | { kind: 'actor'; y: number; order: number; actor: StoryRenderActor }
        | { kind: 'player'; y: number; order: number };

      const entities: DepthEnt[] = state.storyActors.map((actor, idx) => ({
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
          const spriteId = resolveManorSpriteId(actor);
          const suspectHotspotId = `hs_talk_${actor.id}`;
          const isHighlight =
            state.hoveredHotspotId === suspectHotspotId ||
            state.nearbyHotspotId === suspectHotspotId;
          const poseOffsetY = actor.pose === 'kneel_defeat' ? 4 : 0;

          drawMysteryCastSprite(
            ctx,
            spriteId,
            actor.x,
            actor.y - actor.hopOffset + poseOffsetY,
            {
              facing: actor.facing,
              scale: 1.5,
              timeMs,
              speaking: Boolean(actor.isSpeaking),
              highlight: isHighlight,
              bobPhase: ent.order * 1.13,
            }
          );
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

          // Warm brass detective lantern in darker rooms (attic / corridor / cellar)
          if (state.roomId === 'attic' || state.roomId === 'cellar' || state.roomId === 'corridor') {
            const dir = state.facing === 'right' ? 1 : -1;
            const lx = Math.round(state.playerX + dir * Math.round(9 * playerScale));
            const ly = Math.round(floorY - state.playerHopY - Math.round(22 * playerScale));
            rect(ctx, lx - 3, ly - 3, 6, 8, '#1c1208');
            rect(ctx, lx - 2, ly - 2, 4, 6, '#b88d42');
            rect(ctx, lx - 1, ly - 1, 2, 4, '#fef08a');
            px(ctx, lx, ly, '#ffffff');
            drawLayeredGlow(ctx, lx, ly + 1, 24, 20, 251, 191, 36, 0.24, 3);
          }
        }
      }

      // 6. Atmospheric Lighting, Blizzard Gusts & Dawn Alpenglow
      drawManorAtmosphere(ctx, state);

      // 6B. Progressive Horror Atmospheric Vignette, Crimson Mist & Micro-Flicker
      // Strictly 0 at peaceful Act 1 start (horrorIntensity = 0); ramps smoothly 0 -> 1 as nursery-rhyme dread escalates, then clears at dawn
      const dawn = clamp01(state.dawnProgress);
      const horror = clamp01(state.horrorIntensity ?? 0);
      const dreadLevel = (1 - dawn) * horror * 0.68;
      if (dreadLevel > 0.02) {
        renderHorrorAtmosphereOverlay(ctx, state.time, {
          dreadLevel,
          tint: 'crimson',
          enableFlicker: horror >= 0.5,
        });
      }

      // 6C. Pixelcore 2D Scene Lighting, Volumetric Window Shafts, Crevice Occlusion & Timber Framing
      applyPixelcoreSceneLighting(ctx, MANOR_W, MANOR_H, state.time, buildManorPixelcorePreset(state));

      // 7. Foreground Architectural Sill
      drawForegroundSill(ctx, drewHdBackdrop);

      // 8. Top Unobstructed Emote Bubbles & Compact Anti-Overlap Nameplates
      for (const actor of state.storyActors) {
        if (actor.emote && actor.emote !== 'none') {
          const ex = actor.x + (actor.isSpeaking ? 18 : 0);
          drawActorEmoteBubble(ctx, ex, Math.max(16, actor.y + floorDelta - actor.hopOffset - 96), actor.emote, state.time);
        }
      }
      drawCompactNameTags(ctx, state);

      renderCompleted = true;
    } finally {
      if (renderCompleted) {
        endCinematicCameraTransform(
          ctx,
          state.cinematicCam,
          camApplied,
          MANOR_W,
          MANOR_H
        );
      } else if (camApplied) {
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }
}
