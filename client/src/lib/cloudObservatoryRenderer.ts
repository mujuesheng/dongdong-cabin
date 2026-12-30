/**
 * 《停摆的云钟天文馆》 (`cloud_observatory`)
 * High-Craft 640×360 Logical (1280×720 2x HiDPI) Steam-Clockwork Pixel Canvas Renderer
 *
 * Canvas 2D Fortress Invariants:
 *  - STRICTLY ZERO blur filters and STRICTLY ZERO outline-rect calls (pure integer fillRect frames)
 *  - Every `drawImage` guarded against `0×0` source dimensions
 *  - Every `ctx.save()` / `ctx.restore()` wrapped in `try / finally`
 *  - Respects `isPixelcoreReducedMotion()` across all animated layers
 *  - Exports `disposeCloudObservatoryRendererCaches()` for clean unmount teardown
 */

import type { CharacterConfig } from './character';
import { drawWorldCharacter, hash2d, px, rect, shadeHex } from './pixelRenderer';
import {
  disposeMysteryCastSpriteCache,
  drawMysteryCastSprite,
} from './mysteryCastSprites';
import { drawNb3Sprite, preloadNb3Sprites } from './nb3SpriteEngine';
import { drawHdInstanceBackdrop, preloadHdScenes, type HdSceneId } from './hdSceneBackdrop';
import {
  applyPixelcoreSceneLighting,
  isPixelcoreReducedMotion,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';
import type { StoryEmoteId } from './storyTheaterTypes';
import type {
  ObservatoryCastDef,
  ObservatoryRoomId,
  ObservatorySkyMode,
  ObservatoryStageCue,
} from './cloudObservatoryScript';

export const OBS_W = 640;
export const OBS_H = 360;
export const OBS_FLOOR_Y = 282;

const OBS_HD_SCENE_IDS: Record<ObservatoryRoomId, HdSceneId> = {
  sky_bridge: 'inst_obs_sky_bridge',
  clock_hall: 'inst_obs_clock_hall',
  weather_archive: 'inst_obs_weather_archive',
  dome_chamber: 'inst_obs_dome_chamber',
  star_terrace: 'inst_obs_star_terrace',
};

let obsPreloaded = false;

export interface ObservatoryHitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ObservatoryRenderActor {
  id: string;
  def: ObservatoryCastDef;
  x: number;
  y: number;
  facing: 'left' | 'right';
  walking: boolean;
  hopOffset: number;
  isSpeaking: boolean;
  emote: StoryEmoteId;
  visible: boolean;
}

export interface ObservatoryRenderHotspot {
  id: string;
  kind: 'clue' | 'suspect' | 'mechanism';
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  completed: boolean;
  needsStarlight?: boolean;
}

export interface ObservatoryDoorIndicator {
  side: 'left' | 'right';
  label: string;
  highlight?: boolean;
}

export interface ObservatoryRenderState {
  roomId: ObservatoryRoomId;
  skyMode: ObservatorySkyMode;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  character: CharacterConfig;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  actors: ObservatoryRenderActor[];
  hotspots: ObservatoryRenderHotspot[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  doors: ObservatoryDoorIndicator[];
  stageCue: ObservatoryStageCue;
  gearSynced: boolean;
  prismAligned: boolean;
  hatchOpened: boolean;
  dawnProgress: number; // 0..1
  showHints: boolean;
}

// Taboo trap bounding rects in 640x360 logical space
export const CLOCK_ABYSS_PIT_RECT: ObservatoryHitRect = { x: 468, y: 288, w: 58, h: 48 };
export const DOME_ECLIPSE_EYEPIECE_RECT: ObservatoryHitRect = { x: 212, y: 202, w: 54, h: 54 };

export function hitTestObservatoryRect(
  pt: { x: number; y: number },
  r: ObservatoryHitRect,
  pad = 3
): boolean {
  return (
    pt.x >= r.x - pad &&
    pt.x <= r.x + r.w + pad &&
    pt.y >= r.y - pad &&
    pt.y <= r.y + r.h + pad
  );
}

export function getObservatoryDoorRect(side: 'left' | 'right'): ObservatoryHitRect {
  return side === 'left'
    ? { x: 8, y: 180, w: 62, h: 68 }
    : { x: OBS_W - 70, y: 180, w: 62, h: 68 };
}

export function getObservatoryHotspotRect(
  hsId: string,
  kind: 'clue' | 'suspect' | 'mechanism',
  fallback: ObservatoryHitRect,
  actors: ObservatoryRenderActor[]
): ObservatoryHitRect {
  if (kind === 'suspect') {
    const actor = actors.find((a) => `hs_talk_${a.id}` === hsId || (a.id === 'beaver_laomu' && hsId === 'hs_talk_laomu') || (a.id === 'bunny_cloud' && hsId === 'hs_talk_cloud') || (a.id === 'allen_owl' && hsId === 'hs_talk_allen'));
    if (actor && actor.visible) {
      return {
        x: Math.round(actor.x - 19),
        y: Math.round(actor.y - 66),
        w: 38,
        h: 66,
      };
    }
  }
  return fallback;
}

// ============================================================================
// Cached Offscreen Starfield Layer (Zero per-frame allocation + strict cleanup)
// ============================================================================

let cachedStarfieldCanvas: HTMLCanvasElement | null = null;

function getStarfieldCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedStarfieldCanvas && cachedStarfieldCanvas.width > 0 && cachedStarfieldCanvas.height > 0) {
    return cachedStarfieldCanvas;
  }
  const c = document.createElement('canvas');
  c.width = OBS_W;
  c.height = 240;
  const g = c.getContext('2d');
  if (!g) {
    c.width = 0;
    c.height = 0;
    return null;
  }
  g.imageSmoothingEnabled = false;
  for (let i = 0; i < 165; i++) {
    const sx = Math.floor(hash2d(i * 13, 7) * OBS_W);
    const sy = Math.floor(hash2d(i * 29, 19) * 212);
    const bright = hash2d(i * 41, 31);
    if (bright > 0.86) {
      rect(g, sx, sy, 2, 2, '#fef08a');
      px(g, sx - 1, sy, 'rgba(186,230,253,0.6)');
      px(g, sx + 2, sy, 'rgba(186,230,253,0.6)');
      px(g, sx, sy - 1, 'rgba(186,230,253,0.6)');
      px(g, sx, sy + 2, 'rgba(186,230,253,0.6)');
    } else if (bright > 0.52) {
      px(g, sx, sy, '#bae6fd');
    } else {
      px(g, sx, sy, 'rgba(148,163,184,0.72)');
    }
  }
  cachedStarfieldCanvas = c;
  return c;
}

export function disposeCloudObservatoryRendererCaches(): void {
  if (cachedStarfieldCanvas) {
    cachedStarfieldCanvas.width = 0;
    cachedStarfieldCanvas.height = 0;
    cachedStarfieldCanvas = null;
  }
  disposeMysteryCastSpriteCache();
}

// ============================================================================
// Pure Integer Pixel Primitives (zero blur filters & pure fillRect framing)
// ============================================================================

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function pixelFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  thickness = 1
): void {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    !Number.isFinite(thickness)
  ) {
    return;
  }
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);
  const t = Math.max(1, Math.round(thickness));
  if (iw <= 0 || ih <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(ix, iy, iw, t);
  ctx.fillRect(ix, iy + ih - t, iw, t);
  ctx.fillRect(ix, iy, t, ih);
  ctx.fillRect(ix + iw - t, iy, t, ih);
}

function bevelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  ink = '#1b120b'
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) {
    return;
  }
  rect(ctx, x, y, w, h, base);
  rect(ctx, x + 1, y + 1, Math.max(0, w - 2), 2, shadeHex(base, 26));
  rect(ctx, x + 1, y + Math.max(0, h - 3), Math.max(0, w - 2), 2, shadeHex(base, -26));
  pixelFrame(ctx, x, y, w, h, ink, 1);
}

function fillPixelCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(r) || r <= 0) return;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const ir = Math.max(1, Math.round(r));
  ctx.fillStyle = color;
  const r2 = ir * ir + 0.35;
  for (let dy = -ir; dy <= ir; dy++) {
    const span = Math.round(Math.sqrt(Math.max(0, r2 - dy * dy)));
    if (span > 0) {
      ctx.fillRect(icx - span, icy + dy, span * 2, 1);
    }
  }
}

function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  thickness: number,
  color: string
): void {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(r) ||
    !Number.isFinite(thickness) ||
    r <= 0
  ) {
    return;
  }
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const outer = Math.max(2, Math.round(r));
  const inner = Math.max(0, outer - Math.max(1, Math.round(thickness)));
  ctx.fillStyle = color;
  for (let dy = -outer; dy <= outer; dy++) {
    const outSpan = Math.round(Math.sqrt(Math.max(0, outer * outer - dy * dy)));
    const inSpan =
      Math.abs(dy) < inner
        ? Math.round(Math.sqrt(Math.max(0, inner * inner - dy * dy)))
        : 0;
    if (inSpan <= 0) {
      ctx.fillRect(icx - outSpan, icy + dy, outSpan * 2, 1);
    } else {
      const seg = Math.max(1, outSpan - inSpan);
      ctx.fillRect(icx - outSpan, icy + dy, seg, 1);
      ctx.fillRect(icx + inSpan, icy + dy, seg, 1);
    }
  }
}

function drawSteppedGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rgb: string,
  alpha: number,
  steps = 3
): void {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(rx) ||
    !Number.isFinite(ry) ||
    !Number.isFinite(alpha) ||
    rx <= 0 ||
    ry <= 0
  ) {
    return;
  }
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  for (let i = steps; i >= 1; i--) {
    const frac = i / steps;
    const w = Math.round(rx * frac);
    const h = Math.round(ry * frac);
    if (w <= 0 || h <= 0) continue;
    const stepAlpha = (alpha / steps) * (1.25 - frac * 0.45);
    ctx.fillStyle = `rgba(${rgb}, ${stepAlpha.toFixed(3)})`;
    ctx.fillRect(icx - w, icy - h, w * 2, h * 2);
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 1
): void {
  if (
    !Number.isFinite(x0) ||
    !Number.isFinite(y0) ||
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(thickness)
  ) {
    return;
  }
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
  for (let step = 0; step < 960; step++) {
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

function drawBrassGear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  teeth: number,
  angle: number,
  baseColor: string,
  darkColor: string
): void {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(radius) ||
    !Number.isFinite(teeth) ||
    !Number.isFinite(angle) ||
    radius <= 0 ||
    teeth <= 0
  ) {
    return;
  }
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  for (let i = 0; i < teeth; i++) {
    const a = angle + (i * Math.PI * 2) / teeth;
    const tx = icx + Math.round(Math.cos(a) * (radius + 3));
    const ty = icy + Math.round(Math.sin(a) * (radius + 3));
    rect(ctx, tx - 2, ty - 2, 5, 5, darkColor);
    rect(ctx, tx - 1, ty - 1, 3, 3, baseColor);
  }
  drawPixelRing(ctx, icx, icy, radius + 1, 2, darkColor);
  drawPixelRing(ctx, icx, icy, radius, 4, baseColor);
  for (let s = 0; s < 4; s++) {
    const a = angle + (s * Math.PI) / 2;
    drawPixelLine(
      ctx,
      icx,
      icy,
      icx + Math.cos(a) * (radius - 2),
      icy + Math.sin(a) * (radius - 2),
      baseColor,
      2
    );
  }
  fillPixelCircle(ctx, icx, icy, Math.max(4, Math.round(radius * 0.24)), darkColor);
  fillPixelCircle(ctx, icx, icy, Math.max(2, Math.round(radius * 0.16)), shadeHex(baseColor, 30));
}

// ============================================================================
// Shared Sky, Cloud Sea & Cloud Whales (Day vs Starlight + Dawn Burst)
// ============================================================================

function drawSkyBackdrop(
  ctx: CanvasRenderingContext2D,
  state: ObservatoryRenderState,
  horizonY: number,
  drawWhales: boolean
): void {
  const reduced = isPixelcoreReducedMotion();
  const animT = reduced ? 0 : state.time;
  const dawn = clamp01(state.dawnProgress);
  const isStar = state.skyMode === 'starlight' && dawn < 0.45;

  // Stepped pixel sky bands
  const bands = isStar
    ? ['#060a1e', '#0b1334', '#131d4a', '#1b2961', '#253573', '#2e3e82']
    : dawn > 0.2
      ? ['#2563eb', '#3b82f6', '#7dd3fc', '#fde68a', '#fdba74', '#fef3c7']
      : ['#1e3a6e', '#325a94', '#5c84b8', '#9db7d4', '#e5ba92', '#f6d8ae'];

  const bandH = Math.ceil(horizonY / bands.length);
  for (let i = 0; i < bands.length; i++) {
    rect(ctx, 0, i * bandH, OBS_W, bandH + 1, bands[i]);
  }

  // Starfield & constellations in starlight mode
  if (isStar) {
    const starCanvas = getStarfieldCanvas();
    if (starCanvas && starCanvas.width > 0 && starCanvas.height > 0) {
      ctx.drawImage(starCanvas, 0, 0);
    }
    // Delicate constellation lines
    const constPts: ReadonlyArray<[number, number]> = [
      [88, 52],
      [134, 38],
      [178, 62],
      [216, 44],
      [442, 46],
      [486, 30],
      [536, 54],
      [578, 42],
    ];
    for (let i = 0; i < 3; i++) {
      drawPixelLine(ctx, constPts[i][0], constPts[i][1], constPts[i + 1][0], constPts[i + 1][1], 'rgba(125,211,252,0.34)', 1);
      drawPixelLine(ctx, constPts[i + 4][0], constPts[i + 4][1], constPts[i + 5][0], constPts[i + 5][1], 'rgba(165,180,252,0.34)', 1);
    }
    for (const [cx, cy] of constPts) {
      const tw = reduced ? 1 : 0.72 + 0.28 * Math.sin(state.time * 2.8 + cx * 0.13);
      ctx.fillStyle = `rgba(186, 230, 253, ${tw.toFixed(2)})`;
      ctx.fillRect(cx - 1, cy - 1, 3, 3);
      px(ctx, cx, cy, '#ffffff');
    }
    // Crescent moon / eclipsed celestial ring
    fillPixelCircle(ctx, 514, 62, 18, '#e0f2fe');
    fillPixelCircle(ctx, 522, 57, 16, '#0d1538');
    drawSteppedGlow(ctx, 510, 62, 34, 28, '125, 211, 252', 0.24, 3);
  } else {
    // Warm sunlit orb / dawn sun rising
    const sunY = Math.round(dawn > 0.1 ? 140 - dawn * 58 : 112);
    const sunX = 492;
    drawSteppedGlow(ctx, sunX, sunY, 58 + dawn * 40, 44 + dawn * 28, '254, 215, 130', 0.34 + dawn * 0.2, 4);
    fillPixelCircle(ctx, sunX, sunY, 20 + Math.round(dawn * 6), '#fef9c3');
    fillPixelCircle(ctx, sunX, sunY, 15 + Math.round(dawn * 4), '#ffffff');
  }

  // Drifting Cloud Whales (frozen gently when clock stopped, gliding joyfully during dawn!)
  if (drawWhales) {
    const whaleSpeed = dawn > 0.2 ? 16 : 3.2;
    const whaleBob = reduced ? 0 : Math.sin(animT * (dawn > 0.2 ? 2.4 : 0.8)) * (dawn > 0.2 ? 5 : 1.5);
    const wx1 = ((120 + animT * whaleSpeed) % (OBS_W + 120)) - 60;
    const wy1 = Math.round(108 + whaleBob);
    drawCloudWhale(ctx, wx1, wy1, 1.0, isStar, dawn);

    const wx2 = ((410 + animT * whaleSpeed * 0.75) % (OBS_W + 140)) - 70;
    const wy2 = Math.round(146 - whaleBob * 0.8);
    drawCloudWhale(ctx, wx2, wy2, 0.72, isStar, dawn);
  }

  // Layered rolling cloud sea
  const cloudDrift = reduced ? 0 : (animT * 7) % 96;
  const backCloudCol = isStar ? '#1e2954' : dawn > 0.2 ? '#fed7aa' : '#f1d6be';
  const frontCloudCol = isStar ? '#2d3d72' : dawn > 0.2 ? '#fffbeb' : '#fff5e4';
  const cloudShadeCol = isStar ? '#162044' : '#d6b6a2';

  for (let i = -1; i < 9; i++) {
    const bx = Math.round(i * 88 - cloudDrift * 0.65);
    fillPixelCircle(ctx, bx + 28, horizonY - 12, 34, backCloudCol);
    fillPixelCircle(ctx, bx + 62, horizonY - 6, 26, backCloudCol);
  }
  rect(ctx, 0, horizonY - 8, OBS_W, 40, backCloudCol);
  for (let i = -1; i < 9; i++) {
    const fx = Math.round(i * 96 - cloudDrift);
    fillPixelCircle(ctx, fx + 20, horizonY + 8, 32, frontCloudCol);
    fillPixelCircle(ctx, fx + 58, horizonY + 12, 28, frontCloudCol);
    rect(ctx, fx, horizonY + 24, 96, 8, cloudShadeCol);
  }
}

function drawCloudWhale(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  isStar: boolean,
  dawn: number
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const s = scale;
  const body = isStar ? '#38bdf8' : dawn > 0.2 ? '#fef08a' : '#e0f2fe';
  const belly = isStar ? '#bae6fd' : '#ffffff';
  const fin = isStar ? '#818cf8' : '#93c5fd';

  if (isStar) {
    drawSteppedGlow(ctx, ix + 16 * s, iy, 32 * s, 14 * s, '56, 189, 248', 0.24, 3);
  }
  // Body silhouette
  rect(ctx, ix, iy - Math.round(7 * s), Math.round(34 * s), Math.round(13 * s), body);
  rect(ctx, ix + Math.round(4 * s), iy - Math.round(10 * s), Math.round(24 * s), Math.round(4 * s), body);
  rect(ctx, ix + Math.round(4 * s), iy + Math.round(2 * s), Math.round(26 * s), Math.round(4 * s), belly);
  // Tail fluke
  rect(ctx, ix - Math.round(9 * s), iy - Math.round(3 * s), Math.round(10 * s), Math.round(5 * s), body);
  rect(ctx, ix - Math.round(14 * s), iy - Math.round(8 * s), Math.round(7 * s), Math.round(5 * s), fin);
  rect(ctx, ix - Math.round(14 * s), iy + Math.round(2 * s), Math.round(7 * s), Math.round(5 * s), fin);
  // Eye
  rect(ctx, ix + Math.round(27 * s), iy - Math.round(3 * s), Math.max(1, Math.round(2 * s)), Math.max(1, Math.round(2 * s)), '#0f172a');
}

// ============================================================================
// Room 1: 云桥悬廊 (`sky_bridge`)
// ============================================================================

function drawSkyBridgeRoom(ctx: CanvasRenderingContext2D, state: ObservatoryRenderState): void {
  const isStar = state.skyMode === 'starlight' && state.dawnProgress < 0.45;
  drawSkyBackdrop(ctx, state, 212, true);

  // Distant observatory silhouette spires on right
  const towerCol = isStar ? '#182242' : '#5b4b5c';
  const brassTrim = isStar ? '#b48a3e' : '#d99a3c';
  rect(ctx, 518, 42, 122, 240, towerCol);
  fillPixelCircle(ctx, 580, 44, 48, isStar ? '#1e2c52' : '#6c5a6c');
  pixelFrame(ctx, 518, 42, 122, 240, '#140e1a', 2);
  // Distant glowing clock porthole
  fillPixelCircle(ctx, 566, 98, 22, '#2d1c0c');
  fillPixelCircle(ctx, 566, 98, 18, isStar ? '#38bdf8' : '#fef3c7');
  drawPixelLine(ctx, 566, 98, 576, 102, '#1e120a', 2);
  drawPixelLine(ctx, 566, 98, 566, 86, '#1e120a', 2);

  // Suspension bridge brass towers & cables
  for (const tx of [96, 396]) {
    bevelPanel(ctx, tx - 10, 86, 20, 198, '#8a622a', '#1b1108');
    rect(ctx, tx - 14, 82, 28, 8, brassTrim);
    fillPixelCircle(ctx, tx, 74, 8, isStar ? '#38bdf8' : '#fef08a');
    drawSteppedGlow(
      ctx,
      tx,
      74,
      26,
      22,
      isStar ? '56, 189, 248' : '251, 191, 36',
      isStar ? 0.34 : 0.25,
      3
    );
  }
  // Curved catenary cables
  for (let x = 0; x < OBS_W; x += 6) {
    const seg = x < 96 ? (96 - x) / 96 : x < 396 ? Math.abs(x - 246) / 150 : Math.abs(x - 518) / 122;
    const cy = Math.round(92 + (1 - seg * seg) * 58);
    rect(ctx, x, cy, 6, 2, '#5c3f18');
    if (x % 24 === 0 && cy < 224) {
      rect(ctx, x + 2, cy, 1, 226 - cy, 'rgba(92,63,24,0.65)');
    }
  }

  // Bridge railing & deck floor
  rect(ctx, 0, 226, OBS_W, 8, '#9a7032');
  rect(ctx, 0, 226, OBS_W, 2, '#eab308');
  for (let bx = 18; bx < OBS_W; bx += 22) {
    rect(ctx, bx, 234, 4, 34, '#6e4c1d');
  }
  // Walkable wooden + brass bridge planks
  rect(ctx, 0, 264, OBS_W, OBS_H - 264, '#3a2515');
  for (let px0 = 0; px0 < OBS_W; px0 += 28) {
    bevelPanel(ctx, px0, 266, 28, 34, px0 % 56 === 0 ? '#5c3b20' : '#50321a', '#24150a');
  }
  rect(ctx, 0, 298, OBS_W, 62, '#24160c');
  for (let rx = 12; rx < OBS_W; rx += 32) {
    rect(ctx, rx, 304, 14, 6, '#8a622a');
  }

  // Interactive Prop: Brass Buoy Anchor Pillar (`hs_cloud_whale_log` at x=454, y=230)
  bevelPanel(ctx, 424, 196, 60, 74, '#926729', '#1e1308');
  rect(ctx, 430, 204, 48, 28, isStar ? '#0f2744' : '#d6a44e');
  pixelFrame(ctx, 430, 204, 48, 28, '#2b1b0a', 1);
  if (isStar) {
    // Glowing cyan starlight coordinates 3-0-3 (外 3 · 中 0 · 内 3)
    drawSteppedGlow(ctx, 454, 218, 32, 18, '56, 189, 248', 0.36, 3);
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('3-0-3 ✦', 454, 221);
  } else {
    ctx.fillStyle = '#3b2009';
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('04:04', 454, 221);
  }
  // Glowing glass buoy lamp on top
  fillPixelCircle(ctx, 454, 188, 9, isStar ? '#38bdf8' : '#fde047');
  pixelFrame(ctx, 446, 180, 16, 16, '#2b1b0a', 1);
}

// ============================================================================
// Room 2: 巨钟齿轮厅 (`clock_hall`)
// ============================================================================

function drawClockHallRoom(ctx: CanvasRenderingContext2D, state: ObservatoryRenderState): void {
  const reduced = isPixelcoreReducedMotion();
  const isStar = state.skyMode === 'starlight' && state.dawnProgress < 0.45;
  const wallBg = isStar ? '#10162d' : '#261e26';
  const archCol = isStar ? '#1b264a' : '#3a2d36';

  rect(ctx, 0, 0, OBS_W, OBS_H, wallBg);

  // Tall arched skylight windows showing day or starlight sky behind gears
  for (const wx of [108, 320, 532]) {
    rect(ctx, wx - 42, 48, 84, 168, isStar ? '#0a163b' : '#7ba4d0');
    fillPixelCircle(ctx, wx, 52, 42, isStar ? '#0a163b' : '#9cc0e3');
    if (isStar) {
      for (let s = 0; s < 10; s++) {
        const sx = wx - 32 + Math.floor(hash2d(s + wx, 3) * 64);
        const sy = 36 + Math.floor(hash2d(s + wx, 11) * 140);
        px(ctx, sx, sy, '#bae6fd');
      }
    } else {
      rect(ctx, wx - 38, 134, 76, 54, '#f5d2a4');
    }
    pixelFrame(ctx, wx - 42, 48, 84, 168, '#1a1216', 2);
    rect(ctx, wx - 1, 14, 2, 202, '#1a1216');
    rect(ctx, wx - 42, 118, 84, 2, '#1a1216');
  }

  // Stone pilasters & steam pipes
  for (const px0 of [0, 194, 412, 608]) {
    bevelPanel(ctx, px0, 0, 32, 266, archCol, '#140f16');
  }
  rect(ctx, 0, 16, OBS_W, 18, '#6e4e21');
  rect(ctx, 0, 22, OBS_W, 4, '#c08b36');

  // Giant background interlocking brass gears
  const gearSpin = reduced
    ? 0
    : state.gearSynced || state.dawnProgress > 0.1
      ? state.time * 0.65
      : Math.sin(state.time * 1.4) * 0.03;
  drawBrassGear(ctx, 152, 128, 38, 12, gearSpin, '#b88635', '#3d280c');
  drawBrassGear(ctx, 214, 166, 26, 10, -gearSpin * 1.35, '#d4a147', '#422c0e');
  drawBrassGear(ctx, 486, 118, 42, 14, -gearSpin * 0.8, '#a6762c', '#36230a');

  // Monumental Center Clock Face & Giant Stopped Pendulum (x=320)
  fillPixelCircle(ctx, 320, 88, 44, '#3d2710');
  fillPixelCircle(ctx, 320, 88, 38, isStar ? '#112247' : '#fef3c7');
  drawPixelRing(ctx, 320, 88, 42, 4, '#d99b38');
  // Clock numerals & frozen 04:04 / 06:00 readout
  const timeLabel = state.dawnProgress > 0.35 ? '06:00' : '04:04';
  ctx.fillStyle = isStar ? '#67e8f9' : '#3b2109';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(timeLabel, 320, 93);
  // Pendulum swing angle: jammed tilted at 04:04 unless dawn or synced+aligned
  const swingAngle =
    state.dawnProgress > 0.1
      ? Math.sin((reduced ? 0.4 : state.time) * 2.2) * 0.36
      : -0.22;
  const bobX = Math.round(320 + Math.sin(swingAngle) * 116);
  const bobY = Math.round(112 + Math.cos(swingAngle) * 116);
  drawPixelLine(ctx, 320, 124, bobX, bobY, '#c9933b', 4);
  drawPixelLine(ctx, 320, 124, bobX, bobY, '#fef08a', 1);
  fillPixelCircle(ctx, bobX, bobY, 18, '#b47b27');
  fillPixelCircle(ctx, bobX, bobY, 13, '#eab308');
  fillPixelCircle(ctx, bobX - 3, bobY - 4, 4, '#fef9c3');
  // Silver pocket-watch wedged into escapement notch (clue 2 visual)
  fillPixelCircle(ctx, 304, 142, 7, '#e2e8f0');
  pixelFrame(ctx, 297, 135, 14, 14, '#1e293b', 1);
  if (!reduced) {
    const glint = 0.4 + 0.6 * Math.sin(state.time * 4.2);
    ctx.fillStyle = `rgba(255,255,255,${glint.toFixed(2)})`;
    ctx.fillRect(302, 138, 3, 3);
  }

  // Walkable brass-and-slate floor
  rect(ctx, 0, 266, OBS_W, OBS_H - 266, '#231d29');
  for (let fx = 0; fx < OBS_W; fx += 32) {
    bevelPanel(ctx, fx, 266, 32, 34, fx % 64 === 0 ? '#322a3a' : '#2a2232', '#14101a');
  }
  rect(ctx, 0, 300, OBS_W, 60, '#14101a');

  // Interactive Mechanism: 3-Ring Brass Gear Sync Console (`hs_clock_gear_sync`, x=422, y=236)
  bevelPanel(ctx, 386, 198, 72, 70, '#5a3d1a', '#1b1108');
  const consoleGlow = state.gearSynced ? '52, 211, 153' : '251, 191, 36';
  drawSteppedGlow(ctx, 422, 228, 30, 26, consoleGlow, 0.28, 3);
  drawPixelRing(ctx, 422, 228, 22, 3, state.gearSynced ? '#34d399' : '#f59e0b');
  drawPixelRing(ctx, 422, 228, 14, 3, '#fde047');
  drawPixelRing(ctx, 422, 228, 7, 2, '#f8fafc');
  rect(ctx, 396, 254, 52, 8, state.gearSynced ? '#065f46' : '#451a03');

  // Taboo Trap #1: Right-Side Open Counterweight Abyss Pit (`CLOCK_ABYSS_PIT_RECT`)
  const pit = CLOCK_ABYSS_PIT_RECT;
  rect(ctx, pit.x, pit.y, pit.w, pit.h, '#09060e');
  // Hazard yellow-crimson warning bar along top of shaft
  for (let sx = pit.x; sx < pit.x + pit.w; sx += 8) {
    rect(ctx, sx, pit.y, 4, 5, '#ef4444');
    rect(ctx, sx + 4, pit.y, 4, 5, '#fbbf24');
  }
  // Vertical iron grating bars + abyssal red pulse when gear not synced
  for (let gx = pit.x + 6; gx < pit.x + pit.w; gx += 10) {
    rect(ctx, gx, pit.y + 5, 2, pit.h - 6, '#3f3048');
  }
  if (!state.gearSynced) {
    const warnPulse = reduced ? 0.22 : 0.14 + 0.14 * Math.sin(state.time * 4.5);
    drawSteppedGlow(ctx, pit.x + pit.w / 2, pit.y + pit.h / 2, 28, 28, '239, 68, 68', warnPulse, 3);
  }
  pixelFrame(ctx, pit.x, pit.y, pit.w, pit.h, '#1b1118', 2);
}

// ============================================================================
// Room 3: 气象档案馆 (`weather_archive`)
// ============================================================================

function drawWeatherArchiveRoom(ctx: CanvasRenderingContext2D, state: ObservatoryRenderState): void {
  const reduced = isPixelcoreReducedMotion();
  const isStar = state.skyMode === 'starlight' && state.dawnProgress < 0.45;

  rect(ctx, 0, 0, OBS_W, OBS_H, isStar ? '#0d142c' : '#2c201b');

  // Arched tall windows on left & right showing cloud sky
  for (const wx of [124, 520]) {
    rect(ctx, wx - 36, 42, 72, 146, isStar ? '#0b1840' : '#85b3db');
    fillPixelCircle(ctx, wx, 46, 36, isStar ? '#0b1840' : '#a7cbe9');
    if (isStar) {
      for (let i = 0; i < 9; i++) {
        px(ctx, wx - 28 + Math.floor(hash2d(i + wx, 5) * 56), 34 + Math.floor(hash2d(i, 9) * 124), '#bae6fd');
      }
    } else {
      rect(ctx, wx - 34, 128, 68, 56, '#f6d8ae');
    }
    pixelFrame(ctx, wx - 36, 42, 72, 146, '#21140d', 2);
  }

  // Tall mahogany archive bookshelves packed with scrolls & cloud jars
  bevelPanel(ctx, 186, 36, 272, 166, '#472c1c', '#1c1009');
  for (let row = 0; row < 4; row++) {
    const sy = 48 + row * 38;
    rect(ctx, 194, sy + 28, 256, 5, '#2b180d');
    for (let bx = 200; bx < 442; bx += 16) {
      const h = 16 + Math.floor(hash2d(bx, row) * 10);
      const colPool = isStar
        ? ['#1e3a8a', '#312e81', '#0f766e', '#7c2d12', '#1d4ed8']
        : ['#9a3412', '#1d4ed8', '#15803d', '#b45309', '#6d28d9'];
      const col = colPool[(bx + row) % colPool.length];
      rect(ctx, bx, sy + 28 - h, 11, h, col);
      rect(ctx, bx + 2, sy + 28 - h + 3, 7, 2, '#fde047');
    }
  }

  // Hanging brass wind-vane chandelier
  drawPixelLine(ctx, 320, 0, 320, 44, '#b4822e', 2);
  rect(ctx, 294, 44, 52, 4, '#d99b38');
  fillPixelCircle(ctx, 294, 46, 6, isStar ? '#38bdf8' : '#fef08a');
  fillPixelCircle(ctx, 346, 46, 6, isStar ? '#38bdf8' : '#fef08a');

  // Warm library parquet floor
  rect(ctx, 0, 266, OBS_W, OBS_H - 266, '#3b2416');
  for (let fx = 0; fx < OBS_W; fx += 24) {
    bevelPanel(ctx, fx, 266, 24, 34, fx % 48 === 0 ? '#523320' : '#472b1a', '#24140b');
  }
  rect(ctx, 0, 300, OBS_W, 60, '#1c1009');

  // Prop 1: Barometer & Pressure Self-Recorder (`hs_barometer_spike` at x=334, y=224)
  bevelPanel(ctx, 294, 196, 80, 72, '#694122', '#1e120a');
  rect(ctx, 304, 204, 60, 34, isStar ? '#0f1f3d' : '#fffbeb');
  pixelFrame(ctx, 304, 204, 60, 34, '#2b180d', 1);
  // Dramatic red pressure cliff line at 04:00
  drawPixelLine(ctx, 308, 214, 332, 216, '#dc2626', 2);
  drawPixelLine(ctx, 332, 216, 342, 232, '#ef4444', 2);
  drawPixelLine(ctx, 342, 232, 360, 232, '#ef4444', 2);
  if (isStar) {
    // Hidden phosphor marginalia glowing in starlight!
    drawSteppedGlow(ctx, 334, 222, 34, 18, '56, 189, 248', 0.34, 3);
    rect(ctx, 312, 226, 22, 2, '#67e8f9');
    rect(ctx, 312, 231, 16, 2, '#a5f3fc');
  }

  // Prop 2: Phosphorescent Star-Chart Table (`hs_star_key_note` at x=472, y=228)
  bevelPanel(ctx, 430, 206, 84, 62, '#54341c', '#1a0f08');
  rect(ctx, 438, 212, 68, 30, isStar ? '#081b38' : '#2d2436');
  pixelFrame(ctx, 438, 212, 68, 30, '#926729', 1);
  if (isStar) {
    const pulse = reduced ? 0.42 : 0.32 + 0.14 * Math.sin(state.time * 3.4);
    drawSteppedGlow(ctx, 472, 227, 42, 24, '56, 189, 248', pulse, 4);
    drawPixelLine(ctx, 446, 220, 464, 234, '#67e8f9', 1);
    drawPixelLine(ctx, 464, 234, 486, 218, '#67e8f9', 1);
    drawPixelLine(ctx, 486, 218, 498, 232, '#fde047', 1);
    for (const [sx, sy] of [
      [446, 220],
      [464, 234],
      [486, 218],
      [498, 232],
    ]) {
      rect(ctx, sx - 1, sy - 1, 3, 3, '#ffffff');
    }
  } else {
    // Looks almost blank in daylight!
    rect(ctx, 452, 224, 38, 2, 'rgba(148,163,184,0.22)');
    rect(ctx, 460, 230, 24, 2, 'rgba(148,163,184,0.18)');
  }
}

// ============================================================================
// Room 4: 星穹圆顶大厅 (`dome_chamber`)
// ============================================================================

function drawDomeChamberRoom(ctx: CanvasRenderingContext2D, state: ObservatoryRenderState): void {
  const reduced = isPixelcoreReducedMotion();
  const isStar = state.skyMode === 'starlight' && state.dawnProgress < 0.45;

  // Sky visible behind the massive leaded glass dome
  drawSkyBackdrop(ctx, state, 218, false);

  // Curved brass & iron dome ribs
  drawPixelRing(ctx, 320, 226, 286, 12, '#2d211b');
  drawPixelRing(ctx, 320, 226, 278, 4, '#a6762c');
  for (let r = 0; r < 5; r++) {
    const a = -Math.PI + 0.35 + r * 0.62;
    drawPixelLine(
      ctx,
      320,
      20,
      320 + Math.cos(a) * 280,
      226 + Math.sin(a) * 240,
      '#4a341e',
      3
    );
  }
  // Dome perimeter wall base
  rect(ctx, 0, 206, OBS_W, 64, isStar ? '#151d38' : '#31262e');
  rect(ctx, 0, 204, OBS_W, 6, '#9a6e29');

  // Giant Brass Refractor Telescope tilted toward upper-right sky
  drawPixelLine(ctx, 250, 210, 392, 72, '#4a3014', 18);
  drawPixelLine(ctx, 250, 210, 392, 72, '#c89238', 12);
  drawPixelLine(ctx, 252, 206, 390, 70, '#fef08a', 2);
  fillPixelCircle(ctx, 392, 72, 11, isStar ? '#38bdf8' : '#e0f2fe');
  pixelFrame(ctx, 381, 61, 22, 22, '#2b1b0a', 2);

  // Polished observatory marble floor with inlaid starlight circle
  rect(ctx, 0, 266, OBS_W, OBS_H - 266, isStar ? '#111a34' : '#2a2232');
  for (let fx = 0; fx < OBS_W; fx += 32) {
    bevelPanel(
      ctx,
      fx,
      266,
      32,
      34,
      isStar ? (fx % 64 === 0 ? '#182447' : '#131d3b') : fx % 64 === 0 ? '#3a3044' : '#31283a',
      '#0e1120'
    );
  }
  rect(ctx, 0, 300, OBS_W, 60, '#0c0f1d');

  // Central 4-Mirror Star Prism Pedestal (`hs_star_prism_align` at x=326, y=222)
  bevelPanel(ctx, 286, 226, 80, 44, '#6b4a1e', '#1a1008');
  // Four mini brass mirror pylons around the crystal
  for (const [mx, my] of [
    [262, 186],
    [390, 186],
    [276, 134],
    [376, 134],
  ]) {
    rect(ctx, mx - 5, my - 5, 10, 10, '#c89238');
    rect(ctx, mx - 3, my - 3, 6, 6, state.prismAligned ? '#67e8f9' : '#94a3b8');
    pixelFrame(ctx, mx - 5, my - 5, 10, 10, '#1b1108', 1);
  }
  // Central Faceted Quartz Prism Crystal
  const crystalCol = state.prismAligned ? '#67e8f9' : isStar ? '#818cf8' : '#cbd5e1';
  rect(ctx, 318, 192, 16, 30, crystalCol);
  rect(ctx, 321, 186, 10, 6, '#e0f2fe');
  rect(ctx, 322, 196, 4, 18, '#ffffff');
  pixelFrame(ctx, 318, 192, 16, 30, '#1e293b', 1);

  if (state.prismAligned) {
    // Blazing converged starlight beam network!
    const beamAlpha = reduced ? 0.85 : 0.72 + 0.22 * Math.sin(state.time * 4.4);
    const beamCol = `rgba(103, 232, 249, ${beamAlpha.toFixed(2)})`;
    drawPixelLine(ctx, 276, 134, 376, 134, beamCol, 2);
    drawPixelLine(ctx, 276, 134, 262, 186, beamCol, 2);
    drawPixelLine(ctx, 376, 134, 390, 186, beamCol, 2);
    drawPixelLine(ctx, 262, 186, 326, 206, beamCol, 3);
    drawPixelLine(ctx, 390, 186, 326, 206, beamCol, 3);
    drawPixelLine(ctx, 326, 186, 326, 14, '#fef08a', 4);
    drawSteppedGlow(ctx, 326, 206, 48, 36, '103, 232, 249', 0.42, 4);
  } else if (isStar) {
    // Subtle cyan floor alignment hints in starlight mode
    drawSteppedGlow(ctx, 326, 206, 28, 20, '129, 140, 248', 0.24, 3);
  }

  // Taboo Trap #2: Unfiltered Eclipse Aux Eyepiece (`DOME_ECLIPSE_EYEPIECE_RECT`)
  const eye = DOME_ECLIPSE_EYEPIECE_RECT;
  bevelPanel(ctx, eye.x + 16, eye.y + 30, 24, 44, '#47311a', '#170f08');
  drawPixelLine(ctx, eye.x + 10, eye.y + 34, eye.x + 46, eye.y + 12, '#8b5e24', 10);
  fillPixelCircle(ctx, eye.x + 12, eye.y + 34, 8, state.prismAligned ? '#34d399' : '#38bdf8');
  if (!state.prismAligned) {
    const glare = reduced ? 0.34 : 0.22 + 0.18 * Math.sin(state.time * 5.2);
    drawSteppedGlow(ctx, eye.x + 12, eye.y + 34, 24, 24, '56, 189, 248', glare, 3);
    rect(ctx, eye.x + 6, eye.y + 52, 44, 12, '#450a0a');
    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('勿直视!', eye.x + 28, eye.y + 61);
  }
}

// ============================================================================
// Room 5: 星台云巅 (`star_terrace`)
// ============================================================================

function drawStarTerraceRoom(ctx: CanvasRenderingContext2D, state: ObservatoryRenderState): void {
  const reduced = isPixelcoreReducedMotion();
  const dawn = clamp01(state.dawnProgress);
  const isStar = state.skyMode === 'starlight' && dawn < 0.45;

  drawSkyBackdrop(ctx, state, 224, true);

  // Dawn burst radial sun rays across the whole terrace!
  if (dawn > 0.05) {
    const rayAlpha = (0.14 + dawn * 0.26).toFixed(3);
    ctx.fillStyle = `rgba(254, 240, 138, ${rayAlpha})`;
    for (let r = 0; r < 6; r++) {
      const rx = 120 + r * 84;
      drawPixelLine(ctx, 492, 84, rx, 270, `rgba(254, 240, 138, ${rayAlpha})`, 14);
    }
  }

  // Ornate brass astrolabe wind-chime arch on left
  drawPixelRing(ctx, 168, 124, 42, 3, '#c89238');
  drawPixelRing(ctx, 168, 124, 28, 2, '#fde047');
  drawPixelLine(ctx, 168, 166, 168, 266, '#7a5420', 4);
  fillPixelCircle(ctx, 168, 124, 7, isStar ? '#67e8f9' : '#fef08a');

  // Terrace stone & brass observation balustrade
  rect(ctx, 0, 228, OBS_W, 8, '#c89238');
  rect(ctx, 0, 228, OBS_W, 2, '#fef08a');
  for (let bx = 14; bx < OBS_W; bx += 20) {
    rect(ctx, bx, 236, 5, 30, '#785626');
  }
  rect(ctx, 0, 266, OBS_W, OBS_H - 266, isStar ? '#1a2342' : '#4a3d46');
  for (let fx = 0; fx < OBS_W; fx += 32) {
    bevelPanel(
      ctx,
      fx,
      266,
      32,
      34,
      isStar ? (fx % 64 === 0 ? '#243058' : '#1e284b') : fx % 64 === 0 ? '#5c4e57' : '#4f424b',
      '#14101d'
    );
  }
  rect(ctx, 0, 300, OBS_W, 60, '#14111e');

  // Interactive Climax Mechanism: Brass Storm Airlock Hatch (`hs_terrace_hatch`, x=456, y=214)
  const ready = state.gearSynced && state.prismAligned;
  bevelPanel(ctx, 412, 152, 92, 118, '#6e4e21', '#1a1008');
  rect(ctx, 420, 160, 76, 102, state.hatchOpened ? '#0c1528' : '#8c662e');
  pixelFrame(ctx, 420, 160, 76, 102, '#1e1308', 2);

  if (!state.hatchOpened) {
    // Circular porthole flashing Morse light (... --- ...) from Chief Baiyu inside!
    fillPixelCircle(ctx, 458, 198, 20, '#3a2610');
    const morseOn = reduced ? true : Math.sin(state.time * 6.2) > -0.15;
    fillPixelCircle(
      ctx,
      458,
      198,
      15,
      ready ? '#34d399' : morseOn ? '#fde047' : '#1e293b'
    );
    if (morseOn || ready) {
      drawSteppedGlow(
        ctx,
        458,
        198,
        34,
        28,
        ready ? '52, 211, 153' : '253, 224, 71',
        0.34,
        3
      );
    }
    // Status lamp bar above porthole
    rect(ctx, 434, 168, 48, 8, '#1a1108');
    rect(ctx, 438, 170, 18, 4, state.gearSynced ? '#34d399' : '#f59e0b');
    rect(ctx, 460, 170, 18, 4, state.prismAligned ? '#34d399' : '#f59e0b');
  } else {
    // Warm golden open airlock glow
    drawSteppedGlow(ctx, 458, 208, 48, 48, '254, 240, 138', 0.4, 4);
  }
}

// ============================================================================
// Doorways, Hotspots, Emotes, Cast & Lighting Overlays
// ============================================================================

function drawDoorways(ctx: CanvasRenderingContext2D, state: ObservatoryRenderState): void {
  const reduced = isPixelcoreReducedMotion();
  for (const door of state.doors) {
    const r = getObservatoryDoorRect(door.side);
    const pulse = reduced ? 0.8 : 0.65 + 0.35 * Math.sin(state.time * 4.0);
    const borderCol = door.highlight ? '#34d399' : '#fbbf24';

    // Subtle brass portal frame on left/right edges
    rect(ctx, r.x, r.y, r.w, r.h, 'rgba(12, 16, 32, 0.56)');
    pixelFrame(ctx, r.x, r.y, r.w, r.h, borderCol, door.highlight ? 2 : 1);

    // Direction chevron + crisp Chinese room label
    ctx.fillStyle = door.highlight ? '#a7f3d0' : '#fef08a';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    const arrow = door.side === 'left' ? '◀' : '▶';
    ctx.fillText(arrow, r.x + r.w / 2, r.y + 27);
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText(door.label.slice(0, 5), r.x + r.w / 2, r.y + 47);

    if (door.highlight) {
      drawSteppedGlow(
        ctx,
        r.x + r.w / 2,
        r.y + Math.round(r.h / 2),
        24,
        26,
        '52, 211, 153',
        0.22 * pulse,
        3
      );
    }
  }
}

function drawHotspotHints(ctx: CanvasRenderingContext2D, state: ObservatoryRenderState): void {
  const reduced = isPixelcoreReducedMotion();
  for (const h of state.hotspots) {
    const r = getObservatoryHotspotRect(
      h.id,
      h.kind,
      { x: h.x, y: h.y, w: h.w, h: h.h },
      state.actors
    );
    if (
      !Number.isFinite(r.x) ||
      !Number.isFinite(r.y) ||
      !Number.isFinite(r.w) ||
      !Number.isFinite(r.h)
    ) {
      continue;
    }
    const isHovered = state.hoveredHotspotId === h.id || state.nearbyHotspotId === h.id;
    const showBox = state.showHints || isHovered;
    if (!showBox) continue;

    const col = h.completed
      ? '#34d399'
      : h.needsStarlight && state.skyMode !== 'starlight'
        ? '#818cf8'
        : '#fbbf24';
    pixelFrame(ctx, r.x, r.y, r.w, r.h, col, isHovered ? 2 : 1);

    // Corner pixel ticks
    rect(ctx, r.x - 1, r.y - 1, 5, 2, col);
    rect(ctx, r.x + r.w - 4, r.y - 1, 5, 2, col);
    rect(ctx, r.x - 1, r.y + r.h - 1, 5, 2, col);
    rect(ctx, r.x + r.w - 4, r.y + r.h - 1, 5, 2, col);

    if (isHovered || (!h.completed && state.showHints)) {
      const bob = reduced ? 0 : Math.round(Math.sin(state.time * 4.5 + r.x * 0.05) * 2);
      const tagW = Math.min(132, Math.max(66, h.label.length * 10 + 16));
      const tagX = Math.max(8, Math.min(OBS_W - tagW - 8, Math.round(r.x + r.w / 2 - tagW / 2)));
      const tagY = Math.max(12, r.y - 20 + bob);
      rect(ctx, tagX, tagY, tagW, 15, 'rgba(9, 13, 28, 0.88)');
      pixelFrame(ctx, tagX, tagY, tagW, 15, col, 1);
      ctx.fillStyle = '#fef9c3';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(h.label, tagX + tagW / 2, tagY + 11);
    }
  }
}

function buildCastCharacterConfig(def: ObservatoryCastDef): CharacterConfig {
  return {
    nickname: def.name,
    mode: 'procedural',
    species: def.renderSpecies,
    hairStyle: 'short',
    hairColor: def.furColor ?? '#3b82f6',
    skinColor: def.skinColor ?? '#fef3c7',
    outfitStyle: def.renderSpecies === 'lingxun' ? 'hoodie' : 'overalls',
    outfitColor: def.outfitColor ?? '#1d4ed8',
    pantsColor: '#1e293b',
    accessory: def.id === 'beaver_laomu' ? 'goggles' : def.id === 'bunny_cloud' ? 'scarf' : 'none',
  };
}

function drawObservatoryActor(
  ctx: CanvasRenderingContext2D,
  actor: ObservatoryRenderActor,
  timeMs: number,
  highlight: boolean
): void {
  if (!Number.isFinite(actor.x) || !Number.isFinite(actor.y)) return;
  const safeHop = Number.isFinite(actor.hopOffset) ? actor.hopOffset : 0;
  const safeTimeMs = Number.isFinite(timeMs) ? timeMs : 0;
  const drawX = Math.round(actor.x);
  const drawY = Math.round(actor.y - safeHop);

  if (actor.def.mysterySpriteId) {
    drawMysteryCastSprite(ctx, actor.def.mysterySpriteId, drawX, drawY, {
      facing: actor.facing,
      scale: 1.48,
      timeMs: safeTimeMs,
      speaking: actor.isSpeaking,
      highlight,
      bobPhase: drawX * 0.02,
      entityKey: 'obs_' + actor.id,
    });
    return;
  }

  if (actor.isSpeaking) {
    drawSteppedGlow(ctx, drawX, drawY + 1, 20, 7, '253, 224, 71', 0.34, 3);
  } else if (highlight) {
    drawSteppedGlow(ctx, drawX, drawY + 1, 18, 6, '56, 189, 248', 0.28, 2);
  }

  if (actor.id === 'lingxun' || actor.id === 'beaver_laomu') {
    const drewNb3 = drawNb3Sprite(
      ctx,
      actor.id === 'lingxun' ? 'town_lingxun' : 'town_beaver_angler',
      drawX,
      drawY,
      {
        facing: actor.facing,
        moving: actor.walking,
        timeMs: safeTimeMs,
        scale: 1.48,
        drawShadow: true,
        speaking: actor.isSpeaking,
        entityKey: 'obs_' + actor.id,
      }
    );
    if (drewNb3) return;
  }

  ctx.save();
  try {
    ctx.translate(drawX, drawY);
    ctx.scale(1.48, 1.48);
    drawWorldCharacter(
      ctx,
      0,
      0,
      buildCastCharacterConfig(actor.def),
      actor.facing,
      actor.walking,
      safeTimeMs,
      false
    );
  } finally {
    ctx.restore();
  }
}

function drawEmoteBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  emote: StoryEmoteId,
  time: number
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeTime = Number.isFinite(time) ? time : 0;
  const reduced = isPixelcoreReducedMotion();
  const bob = reduced ? 0 : Math.round(Math.sin(safeTime * 5.2) * 2);
  const ix = Math.round(x);
  const iy = Math.round(y + bob);
  rect(ctx, ix - 9, iy - 9, 18, 16, '#fffbeb');
  pixelFrame(ctx, ix - 9, iy - 9, 18, 16, '#2b180d', 1);
  rect(ctx, ix - 2, iy + 7, 4, 3, '#fffbeb');
  const sym =
    emote === 'shock'
      ? '!'
      : emote === 'idea'
        ? '?'
        : emote === 'sparkle'
          ? '✦'
          : emote === 'anger'
            ? '#'
            : '·';
  ctx.fillStyle = emote === 'shock' || emote === 'anger' ? '#dc2626' : '#d97706';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(sym, ix, iy + 3);
}

function buildObservatoryLightingPreset(state: ObservatoryRenderState): PixelcoreLightingPreset {
  const dawn = clamp01(state.dawnProgress);
  const isStar = state.skyMode === 'starlight' && dawn < 0.45;

  if (dawn > 0.2) {
    return {
      ambientRgb: '255, 224, 150',
      ambientAlpha: 0.04,
      edgeVignetteAlpha: 0.08,
      gradeRgb: '254, 215, 130',
      gradeAlpha: 0.08 + dawn * 0.08,
      crevices: [{ y: 266, thickness: 3, alpha: 0.24 }],
      shafts: [
        {
          x: 420,
          y: 0,
          width: 72,
          slantX: -120,
          height: 278,
          rgb: '254, 240, 138',
          alpha: 0.16,
          floorLanding: true,
          motes: 8,
        },
      ],
    };
  }

  if (isStar) {
    return {
      ambientRgb: '10, 16, 42',
      ambientAlpha: 0.22,
      edgeVignetteAlpha: 0.22,
      gradeRgb: '56, 189, 248',
      gradeAlpha: 0.05,
      crevices: [{ y: 266, thickness: 3, alpha: 0.36 }],
      pools: [
        {
          x: state.playerX,
          y: OBS_FLOOR_Y - 26,
          radius: 76,
          rgb: '125, 211, 252',
          intensity: 0.22,
          ditherRim: true,
        },
      ],
      shafts: [
        {
          x: 276,
          y: 12,
          width: 84,
          slantX: 34,
          height: 256,
          rgb: '125, 211, 252',
          alpha: 0.11,
          floorLanding: true,
          motes: 9,
        },
      ],
    };
  }

  return {
    ambientRgb: '24, 16, 10',
    ambientAlpha: 0.06,
    edgeVignetteAlpha: 0.12,
    gradeRgb: '251, 191, 36',
    gradeAlpha: 0.05,
    crevices: [{ y: 266, thickness: 3, alpha: 0.28 }],
    shafts: [
      {
        x: 340,
        y: 8,
        width: 78,
        slantX: -54,
        height: 262,
        rgb: '254, 224, 152',
        alpha: 0.11,
        floorLanding: true,
        motes: 6,
      },
    ],
  };
}

// ============================================================================
// HD Backdrop Live Overlay Props (crisp state cues on top of 1280×720 HD art)
// ============================================================================

function drawObservatoryHdLiveProps(
  ctx: CanvasRenderingContext2D,
  state: ObservatoryRenderState
): void {
  const reduced = isPixelcoreReducedMotion();
  const animT = reduced ? 0 : state.time;
  const dawn = clamp01(state.dawnProgress);
  const isStar = state.skyMode === 'starlight' && dawn < 0.45;

  if (state.roomId === 'sky_bridge') {
    // Subtle drifting starlight dust / cloud wisps across sky band
    for (let i = 0; i < 12; i++) {
      const speed = isStar ? 9 : 14;
      const sx = Math.round(((hash2d(i * 19, 7) * OBS_W + animT * speed) % (OBS_W + 24)) - 12);
      const sy = Math.round(32 + hash2d(i * 31, 13) * 144);
      if (isStar) {
        const tw = reduced ? 0.72 : 0.45 + 0.45 * Math.sin(state.time * 2.8 + i * 1.4);
        ctx.fillStyle = `rgba(186, 230, 253, ${tw.toFixed(2)})`;
        ctx.fillRect(sx, sy, 2, 2);
      } else {
        ctx.fillStyle = dawn > 0.2 ? 'rgba(254, 243, 199, 0.26)' : 'rgba(255, 247, 237, 0.22)';
        ctx.fillRect(sx, sy, 14 + (i % 3) * 6, 2);
      }
    }

    // Glowing 3-0-3 starlight buoy aura aligned to calibrated HD `hs_cloud_whale_log` (x=472, y=204)
    if (isStar) {
      const pulse = reduced ? 0.34 : 0.26 + 0.12 * Math.sin(state.time * 3.4);
      drawSteppedGlow(ctx, 472, 184, 22, 18, '56, 189, 248', pulse, 3);
      drawSteppedGlow(ctx, 472, 204, 34, 18, '56, 189, 248', pulse, 3);
      rect(ctx, 450, 195, 44, 18, 'rgba(9, 22, 46, 0.82)');
      pixelFrame(ctx, 450, 195, 44, 18, '#38bdf8', 1);
      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('3-0-3 ✦', 472, 207);
    } else {
      drawSteppedGlow(ctx, 472, 184, 16, 14, '253, 224, 71', 0.2, 2);
    }
    return;
  }

  if (state.roomId === 'clock_hall') {
    // Animated pendulum glow / swing shimmer around central escapement
    const swingAngle =
      dawn > 0.1 || state.gearSynced
        ? Math.sin((reduced ? 0.4 : state.time) * (dawn > 0.1 ? 2.2 : 1.4)) * (dawn > 0.1 ? 0.32 : 0.12)
        : -0.22;
    const bobX = Math.round(320 + Math.sin(swingAngle) * 110);
    const bobY = Math.round(112 + Math.cos(swingAngle) * 110);
    const pendPulse = reduced ? 0.24 : 0.18 + 0.1 * Math.sin(state.time * 3.2);
    drawPixelLine(ctx, 320, 124, bobX, bobY, 'rgba(254, 240, 138, 0.48)', 2);
    drawSteppedGlow(
      ctx,
      bobX,
      bobY,
      20,
      20,
      dawn > 0.1 ? '254, 240, 138' : '251, 191, 36',
      pendPulse,
      3
    );
    drawPixelRing(ctx, bobX, bobY, 12, 1, 'rgba(254, 249, 195, 0.72)');

    // Gear-sync resonance halo aligned to calibrated HD `hs_clock_gear_sync` (x=388, y=240)
    const consoleRgb = state.gearSynced ? '52, 211, 153' : '251, 191, 36';
    const syncPulse = reduced ? 0.3 : 0.22 + 0.12 * Math.sin(state.time * 3.8);
    drawSteppedGlow(ctx, 388, 240, 30, 26, consoleRgb, syncPulse, 3);
    drawPixelRing(
      ctx,
      388,
      240,
      state.gearSynced ? 20 : 16,
      2,
      state.gearSynced ? 'rgba(52, 211, 153, 0.78)' : 'rgba(251, 191, 36, 0.65)'
    );

    // Subtle crimson abyss-pit warning pulse when trap is active
    if (!state.gearSynced) {
      const pit = CLOCK_ABYSS_PIT_RECT;
      const warnPulse = reduced ? 0.24 : 0.14 + 0.14 * Math.sin(state.time * 4.5);
      drawSteppedGlow(
        ctx,
        pit.x + pit.w / 2,
        pit.y + pit.h / 2,
        30,
        30,
        '239, 68, 68',
        warnPulse,
        3
      );
      pixelFrame(ctx, pit.x, pit.y, pit.w, pit.h, 'rgba(248, 113, 113, 0.58)', 1);
    }
    return;
  }

  if (state.roomId === 'weather_archive') {
    // Glowing starlight phosphor shimmer aligned to calibrated HD `hs_star_key_note` (458,210) & `hs_barometer_spike` (316,214)
    if (isStar) {
      const pulse = reduced ? 0.36 : 0.26 + 0.14 * Math.sin(state.time * 3.4);
      drawSteppedGlow(ctx, 458, 210, 44, 24, '56, 189, 248', pulse, 4);
      drawPixelLine(ctx, 432, 203, 450, 217, 'rgba(103, 232, 249, 0.85)', 1);
      drawPixelLine(ctx, 450, 217, 472, 201, 'rgba(103, 232, 249, 0.85)', 1);
      drawPixelLine(ctx, 472, 201, 484, 215, 'rgba(253, 224, 71, 0.88)', 1);
      for (const [sx, sy] of [
        [432, 203],
        [450, 217],
        [472, 201],
        [484, 215],
      ]) {
        rect(ctx, sx - 1, sy - 1, 3, 3, '#e0f2fe');
      }
      // Barometer phosphor marginalia shimmer
      drawSteppedGlow(ctx, 316, 214, 30, 16, '56, 189, 248', pulse * 0.8, 3);
    }
    return;
  }

  if (state.roomId === 'dome_chamber') {
    // Golden/cyan aligned prism starlight beams when solved
    if (state.prismAligned) {
      const beamAlpha = reduced ? 0.82 : 0.68 + 0.24 * Math.sin(state.time * 4.4);
      const beamCol = `rgba(103, 232, 249, ${beamAlpha.toFixed(2)})`;
      drawPixelLine(ctx, 276, 134, 376, 134, beamCol, 2);
      drawPixelLine(ctx, 276, 134, 262, 186, beamCol, 2);
      drawPixelLine(ctx, 376, 134, 390, 186, beamCol, 2);
      drawPixelLine(ctx, 262, 186, 326, 206, beamCol, 3);
      drawPixelLine(ctx, 390, 186, 326, 206, beamCol, 3);
      drawPixelLine(ctx, 326, 186, 326, 14, `rgba(254, 240, 138, ${beamAlpha.toFixed(2)})`, 4);
      drawSteppedGlow(ctx, 326, 206, 48, 36, '103, 232, 249', 0.36, 4);
    } else if (isStar) {
      const pulse = reduced ? 0.22 : 0.16 + 0.1 * Math.sin(state.time * 3.0);
      drawSteppedGlow(ctx, 326, 206, 28, 22, '129, 140, 248', pulse, 3);
    }

    // Subtle eclipse eyepiece glow at DOME_ECLIPSE_EYEPIECE_RECT
    const eye = DOME_ECLIPSE_EYEPIECE_RECT;
    if (!state.prismAligned) {
      const glare = reduced ? 0.3 : 0.18 + 0.16 * Math.sin(state.time * 5.2);
      drawSteppedGlow(ctx, eye.x + 14, eye.y + 34, 22, 22, '56, 189, 248', glare, 3);
      rect(ctx, eye.x + 6, eye.y + 52, 44, 12, 'rgba(69, 10, 10, 0.86)');
      pixelFrame(ctx, eye.x + 6, eye.y + 52, 44, 12, '#f87171', 1);
      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('勿直视!', eye.x + 28, eye.y + 61);
    } else {
      drawSteppedGlow(ctx, eye.x + 14, eye.y + 34, 16, 16, '52, 211, 153', 0.2, 2);
    }
    return;
  }

  if (state.roomId === 'star_terrace') {
    // Golden dawn rays as dawnProgress rises
    if (dawn > 0.05) {
      const rayAlpha = (0.1 + dawn * 0.22).toFixed(3);
      for (let r = 0; r < 6; r++) {
        const rx = 120 + r * 84;
        drawPixelLine(ctx, 492, 76, rx, 268, `rgba(254, 240, 138, ${rayAlpha})`, 12);
      }
      drawSteppedGlow(ctx, 492, 82, 54 + dawn * 34, 40 + dawn * 24, '254, 240, 138', 0.22 + dawn * 0.18, 4);
    }

    // Subtle Morse beacon pulse on storm airlock porthole (x=458, y=198)
    const ready = state.gearSynced && state.prismAligned;
    if (!state.hatchOpened) {
      const morseOn = reduced ? true : Math.sin(state.time * 6.2) > -0.15;
      if (morseOn || ready) {
        drawSteppedGlow(
          ctx,
          458,
          198,
          30,
          26,
          ready ? '52, 211, 153' : '253, 224, 71',
          ready ? 0.32 : 0.3,
          3
        );
        fillPixelCircle(ctx, 458, 198, 6, ready ? '#6ee7b7' : '#fef08a');
      }
    } else {
      drawSteppedGlow(ctx, 458, 208, 46, 46, '254, 240, 138', 0.36, 4);
    }
  }
}

// ============================================================================
// Main Exported Renderer Entrypoint
// ============================================================================

export function renderCloudObservatoryRoom(
  ctx: CanvasRenderingContext2D,
  rawState: ObservatoryRenderState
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
  if (!obsPreloaded) {
    obsPreloaded = true;
    preloadHdScenes(Object.values(OBS_HD_SCENE_IDS));
    preloadNb3Sprites([
      'town_lingxun',
      'town_beaver_angler',
      'mystery_yunduo_obs',
      'mystery_allen_obs',
      'mystery_baiyu_obs',
    ]);
  }

  const safeTime = Number.isFinite(rawState.time) ? rawState.time : 0;
  const safePlayerX = Number.isFinite(rawState.playerX) ? rawState.playerX : OBS_W / 2;
  const safePlayerHopY = Number.isFinite(rawState.playerHopY) ? rawState.playerHopY : 0;
  const safeDawnProgress = clamp01(rawState.dawnProgress);
  const safeWalkTargetX =
    rawState.walkTargetX !== null && Number.isFinite(rawState.walkTargetX)
      ? rawState.walkTargetX
      : null;
  const safeActors = rawState.actors
    .filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y))
    .map((a) => (Number.isFinite(a.hopOffset) ? a : { ...a, hopOffset: 0 }));
  const state: ObservatoryRenderState = {
    ...rawState,
    time: safeTime,
    playerX: safePlayerX,
    playerHopY: safePlayerHopY,
    dawnProgress: safeDawnProgress,
    walkTargetX: safeWalkTargetX,
    actors: safeActors,
  };

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 1. HD 1280×720 pixel-art backdrop + live reactive overlay props (procedural fallback while loading)
    const drewHd = drawHdInstanceBackdrop(ctx, OBS_HD_SCENE_IDS[state.roomId], OBS_W, OBS_H, {
      darkenAlpha: state.skyMode === 'starlight' ? 0.24 : 0,
      dawnProgress: Math.max(0, Math.min(1, state.dawnProgress)),
    });
    if (drewHd) {
      drawObservatoryHdLiveProps(ctx, state);
    } else {
      switch (state.roomId) {
        case 'sky_bridge':
          drawSkyBridgeRoom(ctx, state);
          break;
        case 'clock_hall':
          drawClockHallRoom(ctx, state);
          break;
        case 'weather_archive':
          drawWeatherArchiveRoom(ctx, state);
          break;
        case 'dome_chamber':
          drawDomeChamberRoom(ctx, state);
          break;
        case 'star_terrace':
          drawStarTerraceRoom(ctx, state);
          break;
      }
    }

    // 2. Left/right doorway indicators
    drawDoorways(ctx, state);

    // 3. Walk-target floor ripple
    if (state.walkTargetX !== null) {
      const reduced = isPixelcoreReducedMotion();
      const r = reduced ? 9 : 7 + Math.round(Math.sin(state.time * 8) * 3);
      drawPixelRing(ctx, state.walkTargetX, OBS_FLOOR_Y + 2, r, 1, '#fde047');
    }

    // 4. Hotspot interactive highlight frames
    drawHotspotHints(ctx, state);

    // 5. Y-Sorted Cast + Player Layer
    const timeMs = Math.max(0, state.time * 1000);
    type DepthEntity =
      | { kind: 'actor'; y: number; actor: ObservatoryRenderActor }
      | { kind: 'player'; y: number };

    const visibleActors = state.actors.filter((a) => a.visible);
    const entities: DepthEntity[] = visibleActors.map((actor) => ({
      kind: 'actor',
      y: actor.y,
      actor,
    }));
    entities.push({ kind: 'player', y: OBS_FLOOR_Y });
    entities.sort((a, b) => a.y - b.y);

    for (const ent of entities) {
      if (ent.kind === 'actor') {
        const hsMatch =
          state.hoveredHotspotId === `hs_talk_${ent.actor.id}` ||
          state.nearbyHotspotId === `hs_talk_${ent.actor.id}` ||
          (ent.actor.id === 'beaver_laomu' &&
            (state.hoveredHotspotId === 'hs_talk_laomu' || state.nearbyHotspotId === 'hs_talk_laomu')) ||
          (ent.actor.id === 'bunny_cloud' &&
            (state.hoveredHotspotId === 'hs_talk_cloud' || state.nearbyHotspotId === 'hs_talk_cloud')) ||
          (ent.actor.id === 'allen_owl' &&
            (state.hoveredHotspotId === 'hs_talk_allen' || state.nearbyHotspotId === 'hs_talk_allen'));
        drawObservatoryActor(ctx, ent.actor, timeMs, hsMatch);
      } else {
        if (state.playerSpeaking) {
          drawSteppedGlow(ctx, state.playerX, OBS_FLOOR_Y + 1, 20, 7, '251, 191, 36', 0.36, 3);
        }
        ctx.save();
        try {
          ctx.translate(Math.round(state.playerX), Math.round(OBS_FLOOR_Y - state.playerHopY));
          ctx.scale(1.5, 1.5);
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

    // 6. Pixelcore 2D Scene Lighting (zero-blur stepped volumetric light & cool/warm grade)
    applyPixelcoreSceneLighting(
      ctx,
      OBS_W,
      OBS_H,
      state.time,
      buildObservatoryLightingPreset(state)
    );

    // 7. Compact NPC Nameplates & Emote Bubbles
    for (const actor of visibleActors) {
      if (actor.emote && actor.emote !== 'none') {
        drawEmoteBubble(ctx, actor.x + 24, actor.y - actor.hopOffset - 62, actor.emote, state.time);
      }
      const nameW = Math.max(38, actor.def.name.length * 10 + 12);
      const nx = Math.round(actor.x - nameW / 2);
      const ny = Math.round(actor.y + 8);
      rect(ctx, nx, ny, nameW, 13, 'rgba(9, 13, 28, 0.82)');
      pixelFrame(ctx, nx, ny, nameW, 13, 'rgba(251, 191, 36, 0.72)', 1);
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(actor.def.name, actor.x, ny + 9);
    }

    // 8. Top-Center Ambient Sky Mode Watermark Pill on Canvas (clear of left/right HUD overlays)
    const modeText =
      state.dawnProgress > 0.3
        ? '破晓云海 06:00'
        : state.skyMode === 'starlight'
          ? '星夜观测 ✦ 04:04'
          : '白昼云海 ☀ 04:04';
    const wmW = 104;
    const wmX = Math.round(OBS_W / 2 - wmW / 2);
    const wmY = 6;
    rect(ctx, wmX, wmY, wmW, 16, 'rgba(9, 13, 28, 0.76)');
    pixelFrame(
      ctx,
      wmX,
      wmY,
      wmW,
      16,
      state.dawnProgress > 0.3
        ? '#fde047'
        : state.skyMode === 'starlight'
          ? '#38bdf8'
          : '#f59e0b',
      1
    );
    ctx.fillStyle = state.skyMode === 'starlight' ? '#bae6fd' : '#fef08a';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(modeText, wmX + Math.round(wmW / 2), wmY + 11);
  } finally {
    ctx.restore();
  }
}
