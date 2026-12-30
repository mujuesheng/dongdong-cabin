/**
 * 《百年蜜酵失窃案 · 风车蜜坊谷》 (`honey_mill`) 640×360 Sunlit Pixel Canvas Renderer
 *
 * Craftsmanship & Fortress Invariants:
 *  - Crisp integer-snapped pixel art across 5 sunlit Windmill Honey Valley rooms
 *  - Signature `蜜香寻迹` (Aroma Trail Mode) rendering golden pollen wood-clog
 *    footprints, sticky pawprints, swirling amber aroma ribbons & clue halos
 *  - STRICTLY ZERO blur filters and ZERO strokeRect calls
 *  - Every `ctx.save()` / `ctx.restore()` wrapped in `try/finally`
 *  - Every `drawImage()` guarded against 0×0 dimensions
 *  - Respects `isPixelcoreReducedMotion()` and exports `disposeHoneyMillRendererCaches()`
 */

import type { CharacterConfig } from './character';
import { drawWorldCharacter, hash2d, rect, shadeHex } from './pixelRenderer';
import {
  applyPixelcoreSceneLighting,
  isPixelcoreReducedMotion,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';
import {
  drawHdInstanceBackdrop,
  preloadHdScenes,
  type HdSceneId,
} from './hdSceneBackdrop';
import {
  disposeMysteryCastSpriteCache,
  drawMysteryCastSprite,
} from './mysteryCastSprites';
import { drawNb3Sprite, preloadNb3Sprites } from './nb3SpriteEngine';
import type { StoryEmoteId, StoryRenderActor } from './storyTheaterTypes';
import type {
  HoneyMillCastDef,
  HoneyMillRoomId,
  HoneyMillStageCue,
} from './honeyMillScript';

export const HONEY_W = 640;
export const HONEY_H = 360;
export const HONEY_FLOOR_Y = 282;

const HONEY_HD_SCENE_IDS: Record<HoneyMillRoomId, HdSceneId> = {
  windmill_plaza: 'inst_honey_windmill_plaza',
  brew_house: 'inst_honey_brew_house',
  oak_cellar: 'inst_honey_oak_cellar',
  ledger_loft: 'inst_honey_ledger_loft',
  creek_pavilion: 'inst_honey_creek_pavilion',
};

let honeyPreloaded = false;

export interface HoneyHitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HoneyRenderHotspot {
  id: string;
  kind: 'clue' | 'suspect' | 'minigame';
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  completed: boolean;
  aromaGlow?: boolean;
}

export interface HoneyDoorIndicator {
  side: 'left' | 'right';
  label: string;
  highlight?: boolean;
}

export interface HoneyRenderActor extends StoryRenderActor {
  castMeta?: HoneyMillCastDef;
}

export interface HoneyMillRenderState {
  roomId: HoneyMillRoomId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  character: CharacterConfig;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  actors: HoneyRenderActor[];
  hotspots: HoneyRenderHotspot[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  doors: HoneyDoorIndicator[];
  aromaMode: boolean;
  brewSolved: boolean;
  courtSolved: boolean;
  showHints: boolean;
  stageCue: HoneyMillStageCue;
  harvestProgress: number; // 0..1 celebratory sunlit petals during finale
}

// ============================================================================
// Offscreen Static Room Backdrop Cache (Disposed on Unmount!)
// ============================================================================

const roomBackdropCache = new Map<HoneyMillRoomId, HTMLCanvasElement>();

export function disposeHoneyMillRendererCaches(): void {
  for (const canvas of roomBackdropCache.values()) {
    canvas.width = 0;
    canvas.height = 0;
  }
  roomBackdropCache.clear();
  disposeMysteryCastSpriteCache();
}

function getOrBuildStaticBackdrop(
  roomId: HoneyMillRoomId,
  builder: (c: CanvasRenderingContext2D) => void
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = roomBackdropCache.get(roomId);
  if (cached && cached.width > 0 && cached.height > 0) return cached;
  const off = document.createElement('canvas');
  off.width = HONEY_W;
  off.height = HONEY_H;
  const c = off.getContext('2d');
  if (!c) {
    off.width = 0;
    off.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;
  builder(c);
  roomBackdropCache.set(roomId, off);
  return off;
}

// ============================================================================
// Hit Testing & Sprite-Fitted Bounding Boxes
// ============================================================================

export function hitTestHoneyRect(
  pt: { x: number; y: number },
  r: HoneyHitRect,
  pad = 3
): boolean {
  return (
    pt.x >= r.x - pad &&
    pt.x <= r.x + r.w + pad &&
    pt.y >= r.y - pad &&
    pt.y <= r.y + r.h + pad
  );
}

export function getHoneyDoorRect(side: 'left' | 'right'): HoneyHitRect {
  return side === 'left'
    ? { x: 8, y: 180, w: 64, h: 36 }
    : { x: HONEY_W - 72, y: 180, w: 64, h: 36 };
}

export function getHoneyHotspotRect(
  hs: { id: string; kind: 'clue' | 'suspect' | 'minigame'; x: number; y: number; w: number; h: number },
  actors: HoneyRenderActor[]
): HoneyHitRect {
  if (hs.kind === 'suspect' && hs.id.startsWith('hs_talk_')) {
    const actorId = hs.id.slice('hs_talk_'.length);
    const actor = actors.find((a) => a.id === actorId);
    if (actor) {
      return {
        x: Math.round(actor.x - 19),
        y: Math.round(actor.y - 66),
        w: 38,
        h: 66,
      };
    }
  }
  return {
    x: Math.round(hs.x - hs.w / 2),
    y: Math.round(hs.y - hs.h / 2),
    w: Math.round(hs.w),
    h: Math.round(hs.h),
  };
}

// ============================================================================
// Crisp Zero-StrokeRect Pixel Primitives
// ============================================================================

function fillPixelBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  thickness = 2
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
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const t = Math.max(1, Math.round(thickness));
  if (rw <= 0 || rh <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(rx, ry, rw, t);
  ctx.fillRect(rx, ry + rh - t, rw, t);
  ctx.fillRect(rx, ry, t, rh);
  ctx.fillRect(rx + rw - t, ry, t, rh);
}

function drawBevelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = '#2a170b'
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) {
    return;
  }
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  rect(ctx, rx, ry, rw, rh, outline);
  if (rw > 4 && rh > 4) {
    rect(ctx, rx + 2, ry + 2, rw - 4, rh - 4, base);
    rect(ctx, rx + 2, ry + 2, rw - 4, 2, shadeHex(base, 0.24));
    rect(ctx, rx + 2, ry + 2, 2, rh - 6, shadeHex(base, 0.16));
    rect(ctx, rx + 2, ry + rh - 4, rw - 4, 2, shadeHex(base, -0.24));
    rect(ctx, rx + rw - 4, ry + 4, 2, rh - 6, shadeHex(base, -0.2));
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
  topHi?: string
): void {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    w <= 0 ||
    h <= 0
  ) {
    return;
  }
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = border;
  ctx.fillRect(rx, ry - 1, rw, rh + 2);
  ctx.fillRect(rx - 1, ry, rw + 2, rh);
  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, rw, rh);
  if (topHi && rw > 2) {
    ctx.fillStyle = topHi;
    ctx.fillRect(rx + 1, ry, rw - 2, 1);
  }
}

function drawPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(rx) ||
    !Number.isFinite(ry) ||
    rx <= 0 ||
    ry <= 0
  ) {
    return;
  }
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
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 1);
  }
}

function drawFlowerCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  petalColor: string,
  centerColor = '#fde047'
): void {
  rect(ctx, cx, cy + 2, 2, 4, '#2d7a3e');
  rect(ctx, cx - 2, cy, 2, 2, petalColor);
  rect(ctx, cx + 2, cy, 2, 2, petalColor);
  rect(ctx, cx, cy - 2, 2, 2, petalColor);
  rect(ctx, cx, cy + 2, 2, 2, petalColor);
  rect(ctx, cx, cy, 2, 2, centerColor);
}

function drawHoneyJarProp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  nectarColor: string,
  lidColor = '#92400e'
): void {
  // Jar outline
  rect(ctx, x + 2, y, w - 4, 4, '#2a170b');
  rect(ctx, x + 3, y + 1, w - 6, 2, lidColor);
  rect(ctx, x, y + 4, w, h - 4, '#2a170b');
  rect(ctx, x + 2, y + 5, w - 4, h - 7, nectarColor);
  rect(ctx, x + 3, y + 6, Math.max(2, Math.floor((w - 6) * 0.45)), 3, '#fffbeb');
  rect(ctx, x + 2, y + h - 5, w - 4, 3, shadeHex(nectarColor, -0.25));
}

// ============================================================================
// Static Backdrops for All 5 Sunlit Windmill Honey Valley Rooms
// ============================================================================

function buildWindmillPlazaBackdrop(ctx: CanvasRenderingContext2D): void {
  // 1. Crisp banded morning sunlit sky
  const skyBands: readonly [number, number, string][] = [
    [0, 42, '#5cb8f5'],
    [42, 38, '#81cdfa'],
    [80, 38, '#b2e3fd'],
    [118, 36, '#fef3c7'],
    [154, 24, '#fde68a'],
  ];
  for (const [sy, sh, col] of skyBands) {
    rect(ctx, 0, sy, HONEY_W, sh, col);
  }

  // Sun disc in upper-left sky
  drawPixelEllipse(ctx, 84, 52, 24, 24, 'rgba(254, 240, 138, 0.35)');
  drawPixelEllipse(ctx, 84, 52, 15, 15, '#fef08a');
  drawPixelEllipse(ctx, 84, 52, 10, 10, '#fffbeb');

  // Stepped pixel clouds
  const clouds: readonly [number, number, number][] = [
    [168, 38, 52],
    [438, 46, 62],
    [548, 28, 44],
  ];
  for (const [cx, cy, cw] of clouds) {
    rect(ctx, cx, cy, cw, 12, '#ffffff');
    rect(ctx, cx + 8, cy - 6, cw - 16, 8, '#ffffff');
    rect(ctx, cx + 4, cy + 10, cw - 8, 4, '#dbeafe');
  }

  // 2. Rolling sunlit emerald & golden wildflower hills
  for (let x = 0; x < HONEY_W; x += 2) {
    const h1 = Math.round(166 + Math.sin(x * 0.011) * 16 + Math.cos(x * 0.025) * 6);
    rect(ctx, x, h1, 2, 210 - h1, '#65a30d');
    rect(ctx, x, h1, 2, 4, '#84cc16');
    const h2 = Math.round(192 + Math.sin(x * 0.016 + 1.4) * 12);
    rect(ctx, x, h2, 2, 244 - h2, '#4d7c0f');
    rect(ctx, x, h2, 2, 3, '#65a30d');
  }

  // Distant acacia trees & warm village cottages
  for (const tx of [48, 122, 492, 566]) {
    rect(ctx, tx - 3, 186, 6, 36, '#78350f');
    drawPixelEllipse(ctx, tx, 178, 22, 16, '#3f6212');
    drawPixelEllipse(ctx, tx - 4, 172, 18, 12, '#65a30d');
    // White acacia blossoms
    rect(ctx, tx - 10, 172, 4, 3, '#fffbeb');
    rect(ctx, tx + 4, 168, 5, 3, '#fef9c3');
    rect(ctx, tx - 2, 180, 4, 3, '#fffbeb');
  }

  // 3. Iconic Wooden Windmill Tower (center-back)
  const wx = 318;
  // Tapered timber & cream plaster windmill body
  for (let row = 0; row < 124; row++) {
    const y = 104 + row;
    const hw = Math.round(28 + (row / 124) * 18);
    rect(ctx, wx - hw - 2, y, hw * 2 + 4, 1, '#2a170b');
    rect(ctx, wx - hw, y, hw * 2, 1, row % 18 < 2 ? '#c28b52' : '#f5e1be');
    rect(ctx, wx - hw, y, 6, 1, '#fff7e6');
    rect(ctx, wx + hw - 7, y, 7, 1, '#d6b485');
  }
  // Steep shingled honey-red roof cap
  for (let row = 0; row < 34; row++) {
    const y = 70 + row;
    const hw = Math.round(4 + (row / 34) * 32);
    rect(ctx, wx - hw - 2, y, hw * 2 + 4, 1, '#2a170b');
    rect(ctx, wx - hw, y, hw * 2, 1, row % 6 < 3 ? '#b45309' : '#92400e');
    rect(ctx, wx - hw + 2, y, 5, 1, '#d97706');
  }
  // Arched windmill wooden door & honey crest window
  drawBevelPanel(ctx, wx - 14, 182, 28, 44, '#78350f');
  rect(ctx, wx - 4, 198, 8, 8, '#fde047');
  drawBevelPanel(ctx, wx - 10, 134, 20, 22, '#38bdf8');
  rect(ctx, wx - 1, 136, 2, 18, '#78350f');
  rect(ctx, wx - 8, 144, 16, 2, '#78350f');

  // 4. Right-side Brew House timber porch facade
  drawBevelPanel(ctx, 526, 142, 114, 112, '#e9d3aa');
  rect(ctx, 520, 124, 120, 22, '#92400e');
  rect(ctx, 520, 124, 120, 4, '#d97706');
  fillPixelBorder(ctx, 520, 124, 120, 22, '#2a170b', 2);
  // Warm archway door into Brew House
  drawBevelPanel(ctx, 562, 174, 52, 80, '#6b3d1e');
  rect(ctx, 570, 182, 36, 68, '#451a03');
  rect(ctx, 576, 188, 24, 20, '#fbbf24');

  // 5. Cobblestone Meadow Square & Flowerbeds
  rect(ctx, 0, 242, HONEY_W, 118, '#d6b788');
  rect(ctx, 0, 242, HONEY_W, 4, '#8c6239');
  for (let row = 0; row < 8; row++) {
    const py = 248 + row * 14;
    for (let col = 0; col < 22; col++) {
      const px = col * 30 + (row % 2 === 0 ? 0 : 15) - 6;
      const n = hash2d(col + 3, row + 11);
      const stone = n > 0.65 ? '#e6cba0' : n > 0.3 ? '#d8b784' : '#caa36d';
      rect(ctx, px, py, 27, 11, stone);
      rect(ctx, px, py, 27, 1, '#f3dfc0');
      rect(ctx, px, py + 11, 28, 2, '#9b7448');
    }
  }

  // Sunlit wildflower border along foreground & plaza edge
  rect(ctx, 0, 232, 526, 12, '#65a30d');
  rect(ctx, 0, 230, 526, 3, '#84cc16');
  const flowerColors = ['#fffbeb', '#fde047', '#f9a8d4', '#fb923c'];
  for (let i = 0; i < 18; i++) {
    const fx = 22 + i * 28 + Math.round(hash2d(i, 7) * 8);
    const fy = 232 + Math.round(hash2d(i, 13) * 5);
    drawFlowerCluster(ctx, fx, fy, flowerColors[i % flowerColors.length]);
  }

  // 6. Left-side Carved Wooden Windmill Court Podium (for `honey_court_objection`!)
  drawBevelPanel(ctx, 96, 206, 72, 54, '#8c4f20');
  drawBevelPanel(ctx, 90, 200, 84, 12, '#b87333');
  // Golden honey emblem on podium front
  rect(ctx, 124, 222, 16, 18, '#2a170b');
  rect(ctx, 126, 224, 12, 14, '#fbbf24');
  rect(ctx, 128, 226, 4, 4, '#fffbeb');
  // Wooden judge gavel resting on top
  rect(ctx, 118, 194, 24, 4, '#5c2d0c');
  rect(ctx, 136, 188, 12, 10, '#d97706');
  fillPixelBorder(ctx, 136, 188, 12, 10, '#2a170b', 1);
}

function buildBrewHouseBackdrop(ctx: CanvasRenderingContext2D): void {
  // 1. Warm timber-framed plaster walls
  rect(ctx, 0, 0, HONEY_W, 248, '#e8cfa6');
  // Horizontal oak rafters & roof ceiling
  rect(ctx, 0, 0, HONEY_W, 34, '#5c3115');
  rect(ctx, 0, 32, HONEY_W, 4, '#2a170b');
  for (let bx = 36; bx < HONEY_W; bx += 112) {
    drawBevelPanel(ctx, bx, 0, 18, 248, '#783f1c');
  }
  // Wainscoting lower timber wall
  rect(ctx, 0, 176, HONEY_W, 72, '#9c5a27');
  rect(ctx, 0, 174, HONEY_W, 4, '#2a170b');
  for (let x = 0; x < HONEY_W; x += 24) {
    rect(ctx, x, 178, 2, 70, '#783f1c');
  }

  // 2. Two Sunlit Arched Windows letting golden valley daylight in
  for (const wx of [104, 424]) {
    drawBevelPanel(ctx, wx, 56, 76, 84, '#6b3d1e');
    rect(ctx, wx + 6, 62, 64, 72, '#bae6fd');
    rect(ctx, wx + 6, 106, 64, 28, '#84cc16');
    rect(ctx, wx + 36, 62, 4, 72, '#6b3d1e');
    rect(ctx, wx + 6, 96, 64, 4, '#6b3d1e');
    rect(ctx, wx + 10, 66, 12, 10, '#fffbeb');
  }

  // 3. Honey shelf on back wall with colorful glass honey pots
  drawBevelPanel(ctx, 212, 76, 190, 12, '#783f1c');
  drawHoneyJarProp(ctx, 224, 52, 22, 24, '#fef08a'); // Acacia
  drawHoneyJarProp(ctx, 256, 52, 22, 24, '#f9a8d4'); // Sakura
  drawHoneyJarProp(ctx, 288, 52, 22, 24, '#fb923c'); // Tangerine
  drawHoneyJarProp(ctx, 326, 48, 28, 28, '#f59e0b'); // Aged gold
  drawHoneyJarProp(ctx, 364, 52, 22, 24, '#fde047');

  // 4. Giant Hammered-Copper Main Honey Vat (Left-Center: x=178..288)
  // Brick hearth stove base
  drawBevelPanel(ctx, 184, 228, 100, 36, '#9a3412');
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      rect(ctx, 190 + col * 18 + (row % 2) * 4, 232 + row * 10, 14, 7, '#b45309');
    }
  }
  // Glowing hearth grate
  rect(ctx, 216, 242, 36, 16, '#2a170b');
  rect(ctx, 220, 246, 28, 10, '#f97316');
  rect(ctx, 226, 248, 16, 6, '#fde047');
  // Copper kettle belly
  drawBevelPanel(ctx, 190, 164, 88, 66, '#d97706');
  rect(ctx, 196, 170, 14, 52, '#fbbf24');
  rect(ctx, 200, 174, 5, 42, '#fef3c7');
  rect(ctx, 260, 170, 12, 52, '#92400e');
  // Copper dome rim & brass thermometer dial (showing 42°C red zone!)
  drawBevelPanel(ctx, 184, 156, 100, 12, '#b45309');
  drawBevelPanel(ctx, 262, 182, 24, 26, '#fef3c7');
  rect(ctx, 272, 186, 4, 16, '#ef4444'); // Red 42°C mercury bar!
  rect(ctx, 270, 198, 8, 6, '#dc2626');
  // Urgent note stuck on rim
  rect(ctx, 218, 168, 22, 16, '#fef9c3');
  fillPixelBorder(ctx, 218, 168, 22, 16, '#78350f', 1);
  rect(ctx, 222, 172, 14, 2, '#b45309');
  rect(ctx, 222, 176, 10, 2, '#dc2626');

  // 5. Right-Center: `百年蜜酵配比还原台` (3-Nectar Workbench: x=316..412)
  drawBevelPanel(ctx, 316, 208, 96, 54, '#8c4f20');
  drawBevelPanel(ctx, 312, 202, 104, 12, '#c98242');
  drawHoneyJarProp(ctx, 324, 178, 22, 24, '#fef08a'); // 槐花蜜
  drawHoneyJarProp(ctx, 353, 178, 22, 24, '#f9a8d4'); // 樱花蜜
  drawHoneyJarProp(ctx, 382, 178, 22, 24, '#fb923c'); // 橘子蜜
  // Mini brass balance & dial on bench front
  rect(ctx, 344, 222, 40, 24, '#3b210e');
  rect(ctx, 348, 226, 32, 16, '#fbbf24');
  rect(ctx, 362, 228, 4, 12, '#78350f');

  // 6. Warm honey-oak plank floorboards
  rect(ctx, 0, 248, HONEY_W, 112, '#b97a45');
  rect(ctx, 0, 248, HONEY_W, 4, '#5c3115');
  for (let py = 256; py < HONEY_H; py += 16) {
    rect(ctx, 0, py, HONEY_W, 2, '#8c5327');
    for (let px = ((py / 16) % 2) * 44; px < HONEY_W; px += 88) {
      rect(ctx, px, py - 14, 2, 14, '#9a5e30');
    }
  }
  // Flour dusting near 林越 on right floor
  drawPixelEllipse(ctx, 474, 286, 26, 7, 'rgba(255, 251, 235, 0.72)');
  drawPixelEllipse(ctx, 494, 290, 14, 4, 'rgba(255, 251, 235, 0.65)');
}

function buildOakCellarBackdrop(ctx: CanvasRenderingContext2D): void {
  // 1. Warm honey-sandstone arched cellar walls (cozy golden cellar, zero gloom!)
  rect(ctx, 0, 0, HONEY_W, 250, '#5a3d2b');
  for (let row = 0; row < 12; row++) {
    const sy = row * 21;
    for (let col = 0; col < 15; col++) {
      const sx = col * 46 + (row % 2) * 23 - 10;
      const shade = hash2d(col + 9, row + 3) > 0.5 ? '#6d4c37' : '#5f412e';
      rect(ctx, sx, sy, 43, 18, shade);
      rect(ctx, sx, sy, 43, 2, '#7d5940');
    }
  }

  // Arched wooden ceiling ribs
  for (const ax of [84, 236, 396, 548]) {
    drawBevelPanel(ctx, ax, 0, 22, 250, '#4a2915');
  }
  rect(ctx, 0, 0, HONEY_W, 22, '#3b1f0f');

  // 2. Stacked Giant Amber Oak Honey Casks on Left & Back Right
  const drawOakBarrel = (bx: number, by: number, bw: number, bh: number) => {
    drawBevelPanel(ctx, bx, by, bw, bh, '#9a5828');
    // Iron/brass bands
    rect(ctx, bx + 2, by + 10, bw - 4, 5, '#b45309');
    rect(ctx, bx + 2, by + 10, bw - 4, 2, '#fde047');
    rect(ctx, bx + 2, by + bh - 16, bw - 4, 5, '#b45309');
    rect(ctx, bx + 2, by + bh - 16, bw - 4, 2, '#fde047');
    // Vertical stave lines
    for (let sx = bx + 12; sx < bx + bw - 8; sx += 11) {
      rect(ctx, sx, by + 4, 2, bh - 8, '#6e3a16');
    }
    // Golden honeycomb wax seal
    rect(ctx, bx + Math.floor(bw / 2) - 8, by + Math.floor(bh / 2) - 7, 16, 14, '#f59e0b');
    fillPixelBorder(ctx, bx + Math.floor(bw / 2) - 8, by + Math.floor(bh / 2) - 7, 16, 14, '#2a170b', 1);
    rect(ctx, bx + Math.floor(bw / 2) - 4, by + Math.floor(bh / 2) - 3, 4, 4, '#fffbeb');
  };
  drawOakBarrel(86, 164, 62, 84);
  drawOakBarrel(154, 174, 58, 74);
  drawOakBarrel(498, 168, 62, 80);

  // 3. Center Cool Spring Water Stone Trough (`hs_cellar_cold_jar`: x=218..330)
  drawBevelPanel(ctx, 218, 206, 114, 52, '#64748b');
  rect(ctx, 226, 212, 98, 24, '#38bdf8');
  rect(ctx, 230, 214, 90, 6, '#bae6fd');
  // Circular wet ring imprint where the large ceramic jar sat!
  drawPixelEllipse(ctx, 274, 224, 16, 7, '#0284c7');
  drawPixelEllipse(ctx, 274, 224, 12, 5, '#7dd3fc');
  // Gleaming Gold Taster Spoon (阿橘's clue!)
  rect(ctx, 306, 204, 16, 3, '#facc15');
  drawPixelEllipse(ctx, 323, 205, 5, 3, '#fde047');
  // Blue-and-white apron fluff tuft on trough corner
  rect(ctx, 232, 203, 7, 4, '#38bdf8');
  rect(ctx, 236, 202, 5, 3, '#ffffff');

  // Hanging Brass Lanterns (warm cozy glow anchors)
  for (const lx of [156, 320, 484]) {
    rect(ctx, lx - 1, 22, 2, 42, '#2a170b');
    drawBevelPanel(ctx, lx - 10, 64, 20, 26, '#b45309');
    rect(ctx, lx - 6, 70, 12, 14, '#fef08a');
    rect(ctx, lx - 3, 73, 6, 8, '#ffffff');
  }

  // 4. Flagstone Cellar Floor
  rect(ctx, 0, 250, HONEY_W, 110, '#7c6758');
  rect(ctx, 0, 250, HONEY_W, 4, '#2a170b');
  for (let row = 0; row < 7; row++) {
    const py = 256 + row * 15;
    for (let col = 0; col < 14; col++) {
      const px = col * 48 + (row % 2) * 24 - 8;
      const colHex = hash2d(col, row + 19) > 0.5 ? '#8e7868' : '#7a6556';
      rect(ctx, px, py, 44, 12, colHex);
      rect(ctx, px, py, 44, 2, '#9f8978');
    }
  }
}

function buildLedgerLoftBackdrop(ctx: CanvasRenderingContext2D): void {
  // 1. Sloped Sunlit Attic Wood Walls
  rect(ctx, 0, 0, HONEY_W, 250, '#d8b482');
  // Diagonal gable roof timbers
  rect(ctx, 0, 0, HONEY_W, 28, '#5c3115');
  for (let i = 0; i < 6; i++) {
    rect(ctx, 0, 28 + i * 10, 120 - i * 18, 10, '#6b3a19');
    rect(ctx, HONEY_W - (120 - i * 18), 28 + i * 10, 120 - i * 18, 10, '#6b3a19');
  }
  // Vertical cedar planks
  for (let x = 0; x < HONEY_W; x += 28) {
    rect(ctx, x, 28, 2, 222, '#bc925e');
  }

  // 2. Large Round Sunlit Dormer Window (Center Back)
  drawPixelEllipse(ctx, 326, 98, 52, 48, '#5c3115');
  drawPixelEllipse(ctx, 326, 98, 44, 40, '#93c5fd');
  drawPixelEllipse(ctx, 326, 114, 38, 20, '#fef08a');
  rect(ctx, 324, 56, 4, 84, '#5c3115');
  rect(ctx, 282, 96, 88, 4, '#5c3115');

  // 3. Archive Bookshelves on Left & Right
  for (const sx of [92, 456]) {
    drawBevelPanel(ctx, sx, 94, 96, 152, '#6b3d1e');
    for (let shelf = 0; shelf < 4; shelf++) {
      const sy = 104 + shelf * 34;
      rect(ctx, sx + 6, sy + 24, 84, 6, '#8c5327');
      const bookCols = ['#b45309', '#0f766e', '#991b1b', '#1d4ed8', '#a16207', '#7c2d12'];
      for (let b = 0; b < 7; b++) {
        const bh = 16 + Math.round(hash2d(b + shelf * 7, sx) * 6);
        rect(ctx, sx + 10 + b * 11, sy + 24 - bh, 9, bh, bookCols[(b + shelf) % bookCols.length]);
        rect(ctx, sx + 12 + b * 11, sy + 24 - bh + 3, 5, 2, '#fde047');
      }
    }
  }

  // 4. Center Century Ledger Desk (`hs_century_ledger`: x=260..392)
  drawBevelPanel(ctx, 256, 200, 140, 56, '#7c4218');
  drawBevelPanel(ctx, 248, 192, 156, 14, '#a6622b');
  // Open illuminated 《百年蜜罐币手账》 parchment ledger
  rect(ctx, 288, 178, 76, 20, '#2a170b');
  rect(ctx, 290, 180, 35, 16, '#fffbeb');
  rect(ctx, 327, 180, 35, 16, '#fef3c7');
  rect(ctx, 294, 184, 26, 2, '#b45309');
  rect(ctx, 294, 189, 22, 2, '#d97706');
  rect(ctx, 331, 184, 24, 2, '#dc2626');
  rect(ctx, 331, 189, 20, 2, '#b45309');
  // Golden Honey-Coin Mold & Brass Balance Scale
  rect(ctx, 262, 180, 18, 12, '#f59e0b');
  fillPixelBorder(ctx, 262, 180, 18, 12, '#2a170b', 1);
  rect(ctx, 268, 183, 6, 6, '#fef08a');
  // Brass candlestick on right edge
  rect(ctx, 376, 176, 6, 16, '#d97706');
  rect(ctx, 374, 188, 10, 4, '#facc15');
  rect(ctx, 377, 168, 4, 8, '#fffbeb');

  // 5. Warm Attic Plank Floor + Woven Rug
  rect(ctx, 0, 250, HONEY_W, 110, '#a86b3a');
  rect(ctx, 0, 250, HONEY_W, 4, '#4a260f');
  for (let py = 258; py < HONEY_H; py += 16) {
    rect(ctx, 0, py, HONEY_W, 2, '#844e25');
  }
  // Cozy woven sunflower rug under desk
  drawBevelPanel(ctx, 212, 264, 226, 44, '#b45309');
  rect(ctx, 220, 270, 210, 32, '#f59e0b');
  rect(ctx, 228, 276, 194, 20, '#fef3c7');
}

function buildCreekPavilionBackdrop(ctx: CanvasRenderingContext2D): void {
  // 1. Bright Golden Valley Sky
  const skyBands: readonly [number, number, string][] = [
    [0, 46, '#38bdf8'],
    [46, 42, '#7dd3fc'],
    [88, 40, '#bae6fd'],
    [128, 36, '#fef3c7'],
  ];
  for (const [sy, sh, col] of skyBands) {
    rect(ctx, 0, sy, HONEY_W, sh, col);
  }
  // Fluffy clouds
  rect(ctx, 96, 34, 58, 12, '#ffffff');
  rect(ctx, 106, 28, 36, 8, '#ffffff');
  rect(ctx, 488, 40, 64, 12, '#ffffff');
  rect(ctx, 502, 34, 38, 8, '#ffffff');

  // 2. Green Meadow Bank & Blooming Cherry/Acacia Trees
  for (let x = 0; x < HONEY_W; x += 2) {
    const hill = Math.round(154 + Math.sin(x * 0.013 + 0.6) * 12);
    rect(ctx, x, hill, 2, 214 - hill, '#4d7c0f');
    rect(ctx, x, hill, 2, 4, '#84cc16');
  }
  // Left pink sakura tree & right golden tangerine tree
  rect(ctx, 84, 140, 12, 74, '#6b3d1e');
  drawPixelEllipse(ctx, 90, 124, 44, 28, '#f472b6');
  drawPixelEllipse(ctx, 82, 116, 34, 20, '#fbcfe8');
  rect(ctx, 548, 140, 12, 74, '#6b3d1e');
  drawPixelEllipse(ctx, 554, 124, 42, 28, '#3f6212');
  drawPixelEllipse(ctx, 548, 118, 34, 20, '#65a30d');
  // Bright oranges on tangerine tree!
  for (const [ox, oy] of [
    [536, 118],
    [556, 110],
    [568, 124],
    [544, 130],
  ]) {
    rect(ctx, ox, oy, 6, 6, '#f97316');
    rect(ctx, ox + 1, oy + 1, 2, 2, '#fde047');
  }

  // 3. Wooden Creek Gazebo Pavilion (Right-Center)
  // Pitched warm honey-shingle roof
  for (let r = 0; r < 34; r++) {
    const y = 78 + r;
    const hw = Math.round(18 + (r / 34) * 126);
    rect(ctx, 434 - hw, y, hw * 2, 1, r % 6 < 3 ? '#b45309' : '#92400e');
    rect(ctx, 434 - hw, y, 4, 1, '#2a170b');
    rect(ctx, 434 + hw - 4, y, 4, 1, '#2a170b');
  }
  rect(ctx, 306, 112, 256, 6, '#2a170b');
  // Gazebo pillars & railing
  drawBevelPanel(ctx, 326, 118, 14, 132, '#783f1c');
  drawBevelPanel(ctx, 526, 118, 14, 132, '#783f1c');
  drawBevelPanel(ctx, 340, 204, 186, 10, '#9c5a27');
  // Warm paper lanterns hanging under eaves
  for (const lx of [362, 504]) {
    rect(ctx, lx - 1, 118, 2, 10, '#2a170b');
    drawBevelPanel(ctx, lx - 9, 128, 18, 20, '#ef4444');
    rect(ctx, lx - 5, 133, 10, 10, '#fef08a');
  }

  // 4. Sparkling Blue Mountain Creek (Lower-Left & Center)
  rect(ctx, 0, 214, HONEY_W, 44, '#0284c7');
  rect(ctx, 0, 214, HONEY_W, 6, '#7dd3fc');
  rect(ctx, 0, 224, HONEY_W, 18, '#38bdf8');

  // 5. Timber Footbridge & Waterside Deck (Walkable Floor!)
  rect(ctx, 0, 252, HONEY_W, 108, '#b97a45');
  rect(ctx, 0, 252, HONEY_W, 4, '#4a260f');
  for (let x = 0; x < HONEY_W; x += 26) {
    rect(ctx, x, 256, 2, 104, '#8c5327');
  }
  // Creek cutout notch in deck where the cooling basket sits (`hs_creek_cooling_pot`: x=228..330)
  rect(ctx, 224, 240, 108, 36, '#0ea5e9');
  fillPixelBorder(ctx, 222, 238, 112, 40, '#5c3115', 3);
  // Bamboo cooling basket & Citrus-Wax Sealed Ceramic Jar!
  drawBevelPanel(ctx, 248, 234, 58, 34, '#d97706');
  // Ceramic jar protruding from basket
  drawBevelPanel(ctx, 260, 216, 34, 34, '#e7d5b8');
  // Bright citrus-orange wax seal cap!
  drawBevelPanel(ctx, 258, 210, 38, 10, '#f97316');
  rect(ctx, 264, 212, 12, 3, '#fef08a');
  // Paper label tag
  rect(ctx, 269, 228, 16, 12, '#fffbeb');
  fillPixelBorder(ctx, 269, 228, 16, 12, '#78350f', 1);
  rect(ctx, 272, 232, 10, 2, '#0284c7');
  rect(ctx, 272, 236, 8, 2, '#dc2626');
}

// ============================================================================
// Dynamic Animated Room Props (Windmill Sails, Bubbles, Water, Petals)
// ============================================================================

function drawAnimatedRoomDetails(
  ctx: CanvasRenderingContext2D,
  roomId: HoneyMillRoomId,
  t: number,
  reducedMotion: boolean,
  brewSolved: boolean,
  drewHd: boolean
): void {
  const animT = reducedMotion ? 0 : t;

  if (roomId === 'windmill_plaza') {
    if (!drewHd) {
      // Rotating 4-blade Wooden Windmill Sails (procedural fallback only — avoids double-windmill clash on HD art!)
      const hubX = 318;
      const hubY = 112;
      const angle = reducedMotion ? 0.35 : animT * 0.52;
      ctx.save();
      try {
        ctx.translate(hubX, hubY);
        ctx.rotate(angle);
        for (let i = 0; i < 4; i++) {
          ctx.save();
          try {
            ctx.rotate((i * Math.PI) / 2);
            // Timber spar
            rect(ctx, -3, -72, 6, 72, '#5c3115');
            // Sunlit cream canvas sail lattice
            rect(ctx, 3, -68, 20, 52, '#fffbeb');
            fillPixelBorder(ctx, 3, -68, 20, 52, '#92400e', 2);
            rect(ctx, 3, -52, 20, 2, '#d97706');
            rect(ctx, 3, -36, 20, 2, '#d97706');
            rect(ctx, 12, -68, 2, 52, '#d97706');
          } finally {
            ctx.restore();
          }
        }
        // Hub cap
        drawPixelEllipse(ctx, 0, 0, 8, 8, '#2a170b');
        drawPixelEllipse(ctx, 0, 0, 5, 5, '#f59e0b');
      } finally {
        ctx.restore();
      }
    } else {
      // Gentle sunlit breeze ribbons drifting past the HD windmill valley
      for (let b = 0; b < 3; b++) {
        const bx = Math.round(((b * 214 + animT * (26 + b * 6)) % (HONEY_W + 90)) - 60);
        const by = 64 + b * 36 + Math.round(Math.sin(animT * 1.8 + b * 2) * 5);
        ctx.fillStyle = b === 1 ? 'rgba(254, 240, 138, 0.28)' : 'rgba(255, 251, 235, 0.30)';
        ctx.fillRect(bx, by, 34, 2);
        ctx.fillRect(bx + 18, by - 2, 18, 2);
      }
    }

    // Drifting golden dandelion / wildflower pollen motes
    for (let i = 0; i < 14; i++) {
      const mx = Math.round(((i * 53 + animT * (14 + (i % 4) * 4)) % (HONEY_W + 20)) - 10);
      const my = Math.round(54 + ((i * 37) % 176) + Math.sin(animT * 2 + i) * 6);
      rect(ctx, mx, my, 2, 2, i % 3 === 0 ? '#fffbeb' : '#fde047');
    }
  } else if (roomId === 'brew_house') {
    // Rising warm steam / golden honey bubbles from copper vat
    const steamBaseX = drewHd ? 186 : 212;
    const steamBaseY = drewHd ? 186 : 154;
    for (let i = 0; i < 6; i++) {
      const p = (animT * 0.55 + i * 0.17) % 1;
      const bx = Math.round(steamBaseX + (i % 4) * (drewHd ? 26 : 14) + Math.sin(animT * 3 + i) * 3);
      const by = Math.round(steamBaseY - p * 44);
      const alpha = Math.sin(p * Math.PI) * 0.72;
      ctx.fillStyle = brewSolved
        ? `rgba(253, 224, 71, ${alpha.toFixed(2)})`
        : `rgba(255, 247, 237, ${alpha.toFixed(2)})`;
      ctx.fillRect(bx, by, 4, 4);
    }
    // Gentle hearth ember shimmer inside the HD brick fireplace
    if (drewHd) {
      const hearthGlow = reducedMotion ? 0.24 : 0.16 + 0.12 * Math.sin(animT * 6.5);
      drawPixelEllipse(ctx, 514, 232, 18, 9, `rgba(251, 146, 60, ${hearthGlow.toFixed(2)})`);
    }
    // Glowing golden sparkle above recipe bench once restored!
    if (brewSolved) {
      const bob = Math.round(Math.sin(animT * 4) * 2);
      rect(ctx, 360, 162 + bob, 8, 2, '#fde047');
      rect(ctx, 363, 159 + bob, 2, 8, '#fde047');
      rect(ctx, 363, 162 + bob, 2, 2, '#ffffff');
    }
  } else if (roomId === 'oak_cellar') {
    if (!drewHd) {
      // Cool spring water shimmer inside procedural stone trough
      for (let i = 0; i < 4; i++) {
        const rx = Math.round(236 + ((i * 22 + animT * 12) % 74));
        const ry = 216 + (i % 2) * 8;
        rect(ctx, rx, ry, 10, 2, '#e0f2fe');
      }
      // Gleaming glint on 阿橘's gold spoon
      if (Math.sin(animT * 5) > 0.2) {
        rect(ctx, 322, 202, 2, 6, '#ffffff');
        rect(ctx, 320, 204, 6, 2, '#ffffff');
      }
    } else {
      // Cool spring water shimmer & spout glint on the HD right-side stone spring trough
      for (let i = 0; i < 5; i++) {
        const rx = Math.round(472 + ((i * 19 + animT * 14) % 86));
        const ry = 236 + (i % 2) * 6;
        rect(ctx, rx, ry, 10, 2, '#e0f2fe');
      }
      const dropY = 214 + (Math.floor(animT * 24) % 24);
      rect(ctx, 546, dropY, 2, 5, '#e0f2fe');
      // Warm hanging cellar lantern halo pulses
      const lAlpha = reducedMotion ? 0.14 : 0.1 + 0.06 * Math.sin(animT * 4.4);
      for (const lx of [126, 320, 512]) {
        drawPixelEllipse(ctx, lx, 112, 18, 16, `rgba(253, 224, 71, ${lAlpha.toFixed(2)})`);
      }
    }
  } else if (roomId === 'ledger_loft') {
    if (!drewHd) {
      // Gentle candle flame flicker on procedural desk
      const flick = reducedMotion ? 0 : Math.round(Math.sin(animT * 12));
      rect(ctx, 377, 162 + flick, 4, 6, '#fb923c');
      rect(ctx, 378, 164 + flick, 2, 3, '#fef08a');
    } else {
      // Sunlit golden dust motes floating through the HD round windmill window beams
      for (let i = 0; i < 10; i++) {
        const mx = Math.round(236 + ((i * 37 + animT * 9) % 168));
        const my = Math.round(132 + ((i * 23) % 112) + Math.sin(animT * 1.9 + i) * 5);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(254, 240, 138, 0.72)' : 'rgba(255, 251, 235, 0.58)';
        ctx.fillRect(mx, my, 2, 2);
      }
    }
  } else if (roomId === 'creek_pavilion') {
    if (!drewHd) {
      // Sparkling animated creek water ripples
      for (let i = 0; i < 12; i++) {
        const wx = Math.round((i * 58 + animT * 28) % HONEY_W);
        const wy = 220 + (i % 3) * 8;
        rect(ctx, wx, wy, 14, 2, i % 2 === 0 ? '#e0f2fe' : '#bae6fd');
      }
      // Gentle swirling waterwheel on far-left creek bank (procedural fallback only)
      const wheelX = 166;
      const wheelY = 218;
      const wAng = reducedMotion ? 0.2 : animT * 1.1;
      ctx.save();
      try {
        ctx.translate(wheelX, wheelY);
        ctx.rotate(wAng);
        for (let i = 0; i < 6; i++) {
          ctx.save();
          try {
            ctx.rotate((i * Math.PI) / 3);
            rect(ctx, -2, -24, 4, 48, '#78350f');
            rect(ctx, -5, -24, 10, 5, '#b45309');
          } finally {
            ctx.restore();
          }
        }
        drawPixelEllipse(ctx, 0, 0, 5, 5, '#fde047');
      } finally {
        ctx.restore();
      }
    } else {
      // Sparkling ripples on the HD right-side mountain creek & under the wooden bridge
      for (let i = 0; i < 9; i++) {
        const wx = Math.round(406 + ((i * 29 + animT * 22) % 212));
        const wy = 218 + (i % 4) * 11;
        rect(ctx, wx, wy, 12, 2, i % 2 === 0 ? '#e0f2fe' : '#bae6fd');
      }
      for (let i = 0; i < 7; i++) {
        const bx = Math.round(118 + ((i * 74 + animT * 20) % 492));
        const by = 336 + (i % 2) * 10;
        rect(ctx, bx, by, 14, 2, 'rgba(224, 242, 254, 0.72)');
      }
      // Warm gentle paper-lantern shimmer under pavilion eaves
      const lanAlpha = reducedMotion ? 0.14 : 0.1 + 0.06 * Math.sin(animT * 3.8);
      for (const [lx, ly] of [
        [40, 146],
        [88, 162],
        [262, 162],
        [400, 146],
      ] as const) {
        drawPixelEllipse(ctx, lx, ly, 12, 14, `rgba(254, 240, 138, ${lanAlpha.toFixed(2)})`);
      }
    }
    // Drifting sakura petals
    for (let i = 0; i < 10; i++) {
      const px = Math.round((i * 68 + animT * 22) % HONEY_W);
      const py = Math.round(92 + ((i * 29 + animT * 14) % 132));
      rect(ctx, px, py, 3, 2, i % 2 === 0 ? '#fbcfe8' : '#fef08a');
    }
  }
}

// ============================================================================
// Signature Mechanic: 蜜香寻迹 (Cozy Golden Aroma Trail Mode!)
// ============================================================================

function drawClogFootprint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  alpha: number
): void {
  // Distinctive double-bar wooden clog (木屐) honey print!
  ctx.fillStyle = `rgba(251, 191, 36, ${(alpha * 0.55).toFixed(2)})`;
  ctx.fillRect(Math.round(x - 6), Math.round(y - 3), 12, 6);
  ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(2)})`;
  ctx.fillRect(Math.round(x - 4), Math.round(y - 2), 3, 4);
  ctx.fillRect(Math.round(x + 2), Math.round(y - 2), 3, 4);
}

function drawStickyPawprint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  alpha: number
): void {
  ctx.fillStyle = `rgba(253, 224, 71, ${alpha.toFixed(2)})`;
  ctx.fillRect(Math.round(x - 3), Math.round(y), 6, 4);
  ctx.fillRect(Math.round(x - 4), Math.round(y - 3), 2, 2);
  ctx.fillRect(Math.round(x - 1), Math.round(y - 4), 2, 2);
  ctx.fillRect(Math.round(x + 2), Math.round(y - 3), 2, 2);
}

function drawAromaRibbon(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  t: number,
  reducedMotion: boolean
): void {
  const steps = 18;
  const phase = reducedMotion ? 0 : t * 3.2;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = Math.round(startX + (endX - startX) * u);
    const wave = Math.sin(u * Math.PI * 3 - phase) * 8;
    const y = Math.round(startY + (endY - startY) * u + wave);
    const alpha = Math.sin(u * Math.PI) * 0.78;
    if (alpha <= 0.08) continue;
    ctx.fillStyle = `rgba(253, 224, 71, ${alpha.toFixed(2)})`;
    ctx.fillRect(x, y, 4, 3);
    if (i % 3 === 0) {
      ctx.fillStyle = `rgba(255, 251, 235, ${Math.min(0.95, alpha + 0.18).toFixed(2)})`;
      ctx.fillRect(x + 1, y - 2, 2, 2);
    }
  }
}

function renderAromaTrailOverlay(
  ctx: CanvasRenderingContext2D,
  state: HoneyMillRenderState,
  reducedMotion: boolean
): void {
  if (!state.aromaMode) return;
  const t = reducedMotion ? 0 : state.time;
  const pulse = reducedMotion ? 0.85 : 0.7 + 0.3 * Math.sin(t * 4.5);

  ctx.save();
  try {
    // 1. Warm honey-amber vision tint & stepped golden frame border
    ctx.fillStyle = 'rgba(245, 158, 11, 0.10)';
    ctx.fillRect(0, 0, HONEY_W, HONEY_H);
    fillPixelBorder(ctx, 2, 2, HONEY_W - 4, HONEY_H - 4, 'rgba(253, 224, 71, 0.55)', 2);

    // 2. Room-specific golden pollen footprints, sticky pawprints & curling aroma ribbons
    if (state.roomId === 'windmill_plaza') {
      const prints: readonly [number, number][] = [
        [246, 266],
        [278, 272],
        [314, 268],
        [352, 274],
        [394, 270],
        [446, 274],
        [502, 268],
        [554, 266],
      ];
      prints.forEach(([px, py], idx) => {
        drawClogFootprint(ctx, px, py, pulse * (0.68 + (idx % 2) * 0.25));
      });
      drawAromaRibbon(ctx, 278, 256, 580, 214, t, reducedMotion);
    } else if (state.roomId === 'brew_house') {
      // Sticky cat/dog pawprints & golden heat ribbon from copper vat to east door
      drawStickyPawprint(ctx, 256, 270, pulse);
      drawStickyPawprint(ctx, 294, 276, pulse * 0.9);
      drawStickyPawprint(ctx, 344, 272, pulse * 0.85);
      drawClogFootprint(ctx, 412, 274, pulse);
      drawClogFootprint(ctx, 514, 270, pulse * 0.95);
      drawAromaRibbon(ctx, 234, 178, 596, 218, t, reducedMotion);
      drawAromaRibbon(ctx, 364, 186, 364, 126, t + 1.2, reducedMotion);
    } else if (state.roomId === 'oak_cellar') {
      // Calibrated to HD `hs_cellar_cold_jar` stone trough (x: 502, y: 230)
      drawStickyPawprint(ctx, 356, 268, pulse);
      drawClogFootprint(ctx, 412, 274, pulse);
      drawClogFootprint(ctx, 458, 270, pulse * 0.92);
      drawClogFootprint(ctx, 548, 272, pulse);
      drawAromaRibbon(ctx, 502, 230, 502, 146, t, reducedMotion);
      drawAromaRibbon(ctx, 502, 230, 594, 208, t + 0.6, reducedMotion);
    } else if (state.roomId === 'ledger_loft') {
      // Flour pawprints toward desk & golden ribbon off the open Century Ledger
      drawStickyPawprint(ctx, 212, 278, pulse * 0.9);
      drawStickyPawprint(ctx, 264, 276, pulse);
      drawStickyPawprint(ctx, 326, 274, pulse);
      drawAromaRibbon(ctx, 326, 182, 326, 114, t, reducedMotion);
      drawAromaRibbon(ctx, 362, 196, 596, 214, t + 0.7, reducedMotion);
    } else if (state.roomId === 'creek_pavilion') {
      // Strongest golden aroma plume rising straight from the calibrated HD submerged cooling jar (`hs_creek_cooling_pot` @ 460, 248)!
      drawClogFootprint(ctx, 276, 276, pulse * 0.85);
      drawClogFootprint(ctx, 326, 272, pulse * 0.92);
      drawClogFootprint(ctx, 384, 276, pulse);
      drawClogFootprint(ctx, 430, 270, pulse);
      drawAromaRibbon(ctx, 460, 248, 460, 136, t, reducedMotion);
      drawAromaRibbon(ctx, 460, 248, 372, 168, t + 1.1, reducedMotion);
    }

    // 3. Highlight unexamined aroma hotspots with clean stepped golden L-brackets
    for (const hs of state.hotspots) {
      if (!hs.aromaGlow || hs.completed) continue;
      const r = getHoneyHotspotRect(hs, state.actors);
      if (
        !Number.isFinite(r.x) ||
        !Number.isFinite(r.y) ||
        !Number.isFinite(r.w) ||
        !Number.isFinite(r.h)
      ) {
        continue;
      }
      const col = `rgba(253, 224, 71, ${pulse.toFixed(2)})`;
      ctx.fillStyle = col;
      // 4 crisp corner brackets
      ctx.fillRect(r.x - 2, r.y - 2, 10, 2);
      ctx.fillRect(r.x - 2, r.y - 2, 2, 10);
      ctx.fillRect(r.x + r.w - 8, r.y - 2, 10, 2);
      ctx.fillRect(r.x + r.w, r.y - 2, 2, 10);
      ctx.fillRect(r.x - 2, r.y + r.h, 10, 2);
      ctx.fillRect(r.x - 2, r.y + r.h - 8, 2, 10);
      ctx.fillRect(r.x + r.w - 8, r.y + r.h, 10, 2);
      ctx.fillRect(r.x + r.w, r.y + r.h - 8, 2, 10);
    }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Cast NPC & Emote Rendering
// ============================================================================

function buildCastCharacterConfig(actor: HoneyRenderActor): CharacterConfig {
  const m = actor.castMeta;
  return {
    nickname: actor.name,
    mode: 'procedural',
    species: m?.spriteSpecies ?? 'shiba',
    hairStyle: 'short',
    hairColor: m?.furColor ?? '#d98a3c',
    skinColor: m?.skinColor ?? '#fff3d6',
    outfitStyle: m?.spriteSpecies === 'ramian' ? 'hoodie' : 'overalls',
    outfitColor: m?.outfitColor ?? '#b45309',
    pantsColor: m?.pantsColor ?? '#451a03',
    accessory: m?.spriteSpecies === 'cat' ? 'bow' : 'none',
  };
}

function drawPixelEmoteBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  emote: StoryEmoteId,
  t: number
): void {
  if (emote === 'none' || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeT = Number.isFinite(t) ? t : 0;
  const bob = Math.round(Math.sin(safeT * 5.5) * 2);
  const bx = Math.round(x - 10);
  const by = Math.round(y - 78 + bob);
  drawSteppedPill(ctx, bx, by, 20, 14, '#fffbeb', '#2a170b', '#ffffff');
  ctx.font = 'bold 10px "Microsoft YaHei", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let glyph = '✦';
  let color = '#d97706';
  if (emote === 'shock') {
    glyph = '!';
    color = '#dc2626';
  } else if (emote === 'idea') {
    glyph = '★';
    color = '#ea580c';
  } else if (emote === 'sweat') {
    glyph = '…';
    color = '#0284c7';
  } else if (emote === 'music') {
    glyph = '♪';
    color = '#059669';
  } else if (emote === 'sparkle') {
    glyph = '✦';
    color = '#d97706';
  }
  ctx.fillStyle = color;
  ctx.fillText(glyph, bx + 10, by + 7.5);
}

function drawNameTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  accent: boolean
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  ctx.font = 'bold 9px "Microsoft YaHei", monospace';
  const tw = Math.ceil(ctx.measureText(label).width);
  const pw = tw + 10;
  const ph = 14;
  const px = Math.max(6, Math.min(HONEY_W - pw - 6, Math.round(x - pw / 2)));
  const py = Math.round(y);
  drawSteppedPill(
    ctx,
    px,
    py,
    pw,
    ph,
    accent ? '#451a03' : 'rgba(42, 23, 11, 0.85)',
    accent ? '#fbbf24' : '#c98242'
  );
  ctx.fillStyle = accent ? '#fef08a' : '#fff7ed';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px + pw / 2, py + ph / 2 + 0.5);
}

// ============================================================================
// Lighting Presets per Sunlit Room (Pixelcore Zero-Blur Post Pass)
// ============================================================================

function getRoomLightingPreset(roomId: HoneyMillRoomId): PixelcoreLightingPreset {
  switch (roomId) {
    case 'windmill_plaza':
      return {
        ambientAlpha: 0,
        edgeVignetteAlpha: 0.06,
        edgeVignetteRgb: '68, 38, 12',
        shafts: [
          {
            x: 68,
            y: 44,
            width: 84,
            slantX: 110,
            height: 230,
            rgb: '255, 240, 178',
            alpha: 0.09,
            floorLanding: true,
            motes: 6,
            seed: 11,
          },
        ],
        gradeRgb: '255, 224, 150',
        gradeAlpha: 0.04,
      };
    case 'brew_house':
      return {
        ambientRgb: '48, 28, 12',
        ambientAlpha: 0.07,
        edgeVignetteAlpha: 0.12,
        edgeVignetteRgb: '34, 18, 8',
        shafts: [
          {
            x: 114,
            y: 64,
            width: 56,
            slantX: 46,
            height: 196,
            rgb: '255, 232, 164',
            alpha: 0.12,
            floorLanding: true,
            motes: 5,
            seed: 21,
          },
          {
            x: 434,
            y: 64,
            width: 56,
            slantX: 40,
            height: 196,
            rgb: '255, 232, 164',
            alpha: 0.11,
            floorLanding: true,
            motes: 5,
            seed: 29,
          },
        ],
        pools: [
          {
            x: 234,
            y: 248,
            radius: 74,
            rgb: '255, 168, 64',
            intensity: 0.24,
            aspect: 0.45,
            flicker: 0.09,
            seed: 3,
          },
        ],
        framing: 'timber_eaves',
        framingColor: '#2a170b',
      };
    case 'oak_cellar':
      return {
        ambientRgb: '32, 20, 14',
        ambientAlpha: 0.16,
        edgeVignetteAlpha: 0.16,
        edgeVignetteRgb: '22, 12, 8',
        pools: [
          {
            x: 156,
            y: 86,
            radius: 86,
            rgb: '255, 204, 108',
            intensity: 0.26,
            aspect: 0.85,
            flicker: 0.06,
            seed: 7,
          },
          {
            x: 320,
            y: 86,
            radius: 92,
            rgb: '255, 204, 108',
            intensity: 0.28,
            aspect: 0.85,
            flicker: 0.06,
            seed: 13,
          },
          {
            x: 484,
            y: 86,
            radius: 86,
            rgb: '255, 204, 108',
            intensity: 0.26,
            aspect: 0.85,
            flicker: 0.06,
            seed: 19,
          },
        ],
        speculars: [
          { x: 502, y: 230, width: 78, height: 14, rgb: '186, 230, 253', alpha: 0.22, seed: 5 },
        ],
        framing: 'timber_eaves',
        framingColor: '#24120a',
      };
    case 'ledger_loft':
      return {
        ambientRgb: '44, 28, 14',
        ambientAlpha: 0.06,
        edgeVignetteAlpha: 0.11,
        edgeVignetteRgb: '32, 18, 8',
        shafts: [
          {
            x: 292,
            y: 66,
            width: 68,
            slantX: 38,
            height: 202,
            rgb: '255, 236, 174',
            alpha: 0.15,
            floorLanding: true,
            motes: 8,
            seed: 31,
          },
        ],
        pools: [
          {
            x: 378,
            y: 168,
            radius: 56,
            rgb: '255, 196, 98',
            intensity: 0.22,
            aspect: 0.8,
            flicker: 0.08,
            seed: 9,
          },
        ],
        framing: 'timber_eaves',
        framingColor: '#2a170b',
      };
    case 'creek_pavilion':
    default:
      return {
        ambientAlpha: 0,
        edgeVignetteAlpha: 0.06,
        edgeVignetteRgb: '26, 46, 24',
        shafts: [
          {
            x: 196,
            y: 36,
            width: 78,
            slantX: 86,
            height: 220,
            rgb: '255, 244, 196',
            alpha: 0.1,
            floorLanding: true,
            motes: 6,
            seed: 41,
          },
        ],
        speculars: [
          { x: 164, y: 222, width: 120, height: 18, rgb: '224, 242, 254', alpha: 0.28, seed: 15 },
          { x: 468, y: 222, width: 120, height: 18, rgb: '224, 242, 254', alpha: 0.25, seed: 23 },
        ],
        framing: 'foliage_boughs',
        framingColor: '#274418',
      };
  }
}

// ============================================================================
// Main 640×360 Render Entry Point
// ============================================================================

export function renderHoneyMillRoom(
  ctx: CanvasRenderingContext2D,
  rawState: HoneyMillRenderState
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
  if (!honeyPreloaded) {
    honeyPreloaded = true;
    preloadHdScenes(Object.values(HONEY_HD_SCENE_IDS));
    preloadNb3Sprites([
      'mystery_linyue_honey',
      'town_bear_scrub_master',
      'town_calico_gardener',
      'town_ramian_bluepanda',
    ]);
  }
  const safeTime = Number.isFinite(rawState.time) ? rawState.time : 0;
  const safePlayerX = Number.isFinite(rawState.playerX) ? rawState.playerX : HONEY_W / 2;
  const safePlayerHopY = Number.isFinite(rawState.playerHopY) ? rawState.playerHopY : 0;
  const safeWalkTargetX =
    rawState.walkTargetX !== null && Number.isFinite(rawState.walkTargetX)
      ? rawState.walkTargetX
      : null;
  const safeHarvestProgress = Number.isFinite(rawState.harvestProgress)
    ? Math.max(0, Math.min(1, rawState.harvestProgress))
    : 0;
  const safeActors = rawState.actors
    .filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y))
    .map((a) => (Number.isFinite(a.hopOffset) ? a : { ...a, hopOffset: 0 }));
  const state: HoneyMillRenderState = {
    ...rawState,
    time: safeTime,
    playerX: safePlayerX,
    playerHopY: safePlayerHopY,
    walkTargetX: safeWalkTargetX,
    harvestProgress: safeHarvestProgress,
    actors: safeActors,
  };
  const reducedMotion = isPixelcoreReducedMotion();
  const timeMs = Math.max(0, state.time * 1000);

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 1. HD 1280×720 pixel-art backdrop (falls back seamlessly to cached procedural art while loading)
    const drewHd = drawHdInstanceBackdrop(
      ctx,
      HONEY_HD_SCENE_IDS[state.roomId],
      HONEY_W,
      HONEY_H
    );

    if (!drewHd) {
      const builderMap: Record<HoneyMillRoomId, (c: CanvasRenderingContext2D) => void> = {
        windmill_plaza: buildWindmillPlazaBackdrop,
        brew_house: buildBrewHouseBackdrop,
        oak_cellar: buildOakCellarBackdrop,
        ledger_loft: buildLedgerLoftBackdrop,
        creek_pavilion: buildCreekPavilionBackdrop,
      };
      const backdrop = getOrBuildStaticBackdrop(state.roomId, builderMap[state.roomId]);
      if (backdrop && backdrop.width > 0 && backdrop.height > 0) {
        ctx.drawImage(backdrop, 0, 0, HONEY_W, HONEY_H);
      } else {
        builderMap[state.roomId](ctx);
      }
    }

    // 2. Dynamic room props (sunlit pollen/breeze ribbons, vat steam, creek ripples, petals)
    drawAnimatedRoomDetails(ctx, state.roomId, state.time, reducedMotion, state.brewSolved, drewHd);

    // 3. Door exit wooden plaques on left/right stage edges
    for (const door of state.doors) {
      const dr = getHoneyDoorRect(door.side);
      const isHighlight = Boolean(door.highlight);
      const arrow = door.side === 'left' ? `←${door.label}` : `${door.label}→`;
      const py = dr.y + 8;
      const pw = Math.max(58, arrow.length * 10 + 12);
      const ph = 20;
      const px = door.side === 'left' ? 8 : HONEY_W - pw - 8;
      drawSteppedPill(
        ctx,
        px,
        py,
        pw,
        ph,
        isHighlight ? '#78350f' : 'rgba(58, 32, 14, 0.88)',
        isHighlight ? '#fde047' : '#d97706',
        isHighlight ? '#fef08a' : undefined
      );
      ctx.font = 'bold 9px "Microsoft YaHei", monospace';
      ctx.fillStyle = isHighlight ? '#fef08a' : '#fffbeb';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arrow, px + pw / 2, py + ph / 2 + 0.5);
    }

    // 4. Optional subtle hotspot hint brackets (hovered, nearby, or showHints)
    for (const hs of state.hotspots) {
      const isHovered = state.hoveredHotspotId === hs.id;
      const isNearby = state.nearbyHotspotId === hs.id;
      if (!isHovered && !isNearby && !state.showHints) continue;
      const r = getHoneyHotspotRect(hs, state.actors);
      if (
        !Number.isFinite(r.x) ||
        !Number.isFinite(r.y) ||
        !Number.isFinite(r.w) ||
        !Number.isFinite(r.h)
      ) {
        continue;
      }
      const borderCol = hs.completed
        ? 'rgba(52, 211, 153, 0.72)'
        : isHovered || isNearby
          ? '#fde047'
          : 'rgba(251, 191, 36, 0.55)';
      fillPixelBorder(ctx, r.x, r.y, r.w, r.h, borderCol, isHovered || isNearby ? 2 : 1);
      if (isHovered || isNearby) {
        drawNameTag(ctx, r.x + r.w / 2, Math.max(18, r.y - 18), hs.label, !hs.completed);
      }
    }

    // 5. Walk destination floor reticle
    if (state.walkTargetX !== null) {
      const tx = Math.round(state.walkTargetX);
      const ty = HONEY_FLOOR_Y + 2;
      drawPixelEllipse(ctx, tx, ty, 8, 3, 'rgba(253, 224, 71, 0.65)');
      drawPixelEllipse(ctx, tx, ty, 4, 2, '#fffbeb');
    }

    // 6. Cast NPCs & Player Character (depth-sorted along Y, unified 1.48× HD NB3 scale)
    const renderList: Array<{ y: number; draw: () => void }> = [];

    for (const actor of state.actors) {
      const ay = Math.round(actor.y - actor.hopOffset);
      const talkHsId = `hs_talk_${actor.id}`;
      const isHighlighted =
        state.hoveredHotspotId === talkHsId || state.nearbyHotspotId === talkHsId;
      renderList.push({
        y: actor.y,
        draw: () => {
          const ax = Math.round(actor.x);
          let drew = false;
          if (actor.id === 'lin_yue') {
            drawMysteryCastSprite(ctx, 'linyue_honey', ax, ay, {
              facing: actor.facing,
              scale: 1.48,
              timeMs,
              speaking: Boolean(actor.isSpeaking),
              highlight: isHighlighted,
              bobPhase: actor.x * 0.02,
              entityKey: 'honey_lin_yue',
            });
            drew = true;
          } else if (actor.id === 'daxiong') {
            drew = drawNb3Sprite(ctx, 'town_bear_scrub_master', ax, ay, {
              facing: actor.facing,
              moving: actor.walking,
              timeMs,
              scale: 1.48,
              drawShadow: true,
              speaking: Boolean(actor.isSpeaking),
              entityKey: 'honey_daxiong',
            });
          } else if (actor.id === 'aju') {
            drew = drawNb3Sprite(ctx, 'town_calico_gardener', ax, ay, {
              facing: actor.facing,
              moving: actor.walking,
              timeMs,
              scale: 1.48,
              drawShadow: true,
              speaking: Boolean(actor.isSpeaking),
              entityKey: 'honey_aju',
            });
          } else if (actor.id === 'ramian') {
            drew = drawNb3Sprite(ctx, 'town_ramian_bluepanda', ax, ay, {
              facing: actor.facing,
              moving: actor.walking,
              timeMs,
              scale: 1.48,
              drawShadow: true,
              speaking: Boolean(actor.isSpeaking),
              entityKey: 'honey_ramian',
            });
          }

          if (!drew) {
            const cfg = buildCastCharacterConfig(actor);
            ctx.save();
            try {
              ctx.translate(ax, ay);
              ctx.scale(1.48, 1.48);
              drawWorldCharacter(ctx, 0, 0, cfg, actor.facing, actor.walking, timeMs, false);
            } finally {
              ctx.restore();
            }
          }
          drawPixelEmoteBubble(ctx, actor.x, ay, actor.emote, reducedMotion ? 0 : state.time);
          drawNameTag(ctx, actor.x, ay + 6, actor.name, Boolean(actor.isSpeaking));
        },
      });
    }

    const py = Math.round(HONEY_FLOOR_Y - state.playerHopY);
    renderList.push({
      y: HONEY_FLOOR_Y + 1,
      draw: () => {
        ctx.save();
        try {
          ctx.translate(Math.round(state.playerX), py);
          ctx.scale(1.48, 1.48);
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
        drawNameTag(ctx, state.playerX, py + 6, state.playerName, state.playerSpeaking);
      },
    });

    renderList.sort((a, b) => a.y - b.y);
    for (const item of renderList) {
      item.draw();
    }

    // 7. Pixelcore Sunlit Volumetric Shafts & Cozy Practical Light Pools
    applyPixelcoreSceneLighting(ctx, HONEY_W, HONEY_H, state.time, getRoomLightingPreset(state.roomId));

    // 8. Signature 蜜香寻迹 Aroma Trail Overlay (if active)
    renderAromaTrailOverlay(ctx, state, reducedMotion);

    // 9. Celebratory Golden Petals & Sunburst during Harvest Toast Finale
    if (state.stageCue === 'harvest_toast' || state.harvestProgress > 0.02) {
      const animT = reducedMotion ? 0 : state.time;
      const colors = ['#fde047', '#fbbf24', '#fbcfe8', '#fffbeb', '#fb923c'];
      for (let i = 0; i < 26; i++) {
        const cx = Math.round((i * 29 + animT * (32 + (i % 4) * 8)) % HONEY_W);
        const cy = Math.round(((i * 41 + animT * (28 + (i % 3) * 10)) % (HONEY_H - 20)) + 10);
        rect(ctx, cx, cy, 4, 3, colors[i % colors.length]);
      }
    }

    // 10. Crisp Ace-Attorney Golden Flash Banner when Courtroom Objection triggers
    if (state.stageCue === 'objection_flash') {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
      ctx.fillRect(0, 0, HONEY_W, HONEY_H);
    }
  } finally {
    ctx.restore();
  }
}
