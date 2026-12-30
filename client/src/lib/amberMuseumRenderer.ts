/**
 * 《第 0 号展厅：琥珀回声》 (`amber_museum`)
 * Native 640×360 (2× crisp HiDPI 1280×720) Pixel Canvas Renderer
 *
 * Canvas 2D Fortress Guarantees:
 * - Strictly pure integer fillRect geometry (zero canvas blur filters or stroked boxes)
 * - Every `drawImage` guarded against `0×0` dimensions
 * - Every `ctx.save()` paired with `try { ... } finally { ctx.restore(); }`
 * - Respects `isPixelcoreReducedMotion()`
 * - Exports `disposeAmberMuseumRendererCaches()` for deterministic unmount cleanup
 */

import type { CharacterConfig } from './character';
import { drawWorldCharacter, hash2d, px, rect } from './pixelRenderer';
import {
  disposeMysteryCastSpriteCache,
  drawMysteryCastSprite,
  type MysteryCastSpriteId,
} from './mysteryCastSprites';
import { drawHdInstanceBackdrop, preloadHdScenes, type HdSceneId } from './hdSceneBackdrop';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';
import type { StoryEmoteId, StoryRenderActor } from './storyTheaterTypes';
import type {
  FlashlightMode,
  MuseumRoomId,
  MuseumStageCue,
} from './amberMuseumScript';

export const MUSEUM_W = 640;
export const MUSEUM_H = 360;
export const MUSEUM_FLOOR_Y = 282;

const AMBER_HD_SCENE_IDS: Record<MuseumRoomId, HdSceneId> = {
  sub_platform: 'inst_amber_sub_platform',
  crystal_foyer: 'inst_amber_crystal_foyer',
  amber_gallery: 'inst_amber_amber_gallery',
  echo_archive: 'inst_amber_echo_archive',
  vault_zero: 'inst_amber_vault_zero',
};

let amberPreloaded = false;

export interface MuseumHitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MuseumRenderHotspot {
  id: string;
  kind: 'clue' | 'npc' | 'minigame';
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  completed: boolean;
  uvEnhanced?: boolean;
}

export interface MuseumRenderTrap {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export interface MuseumDoorIndicator {
  side: 'left' | 'right';
  label: string;
  locked?: boolean;
  highlight?: boolean;
}

export interface AmberMuseumRenderState {
  roomId: MuseumRoomId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  character: CharacterConfig;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  flashlightMode: FlashlightMode;
  aimX: number | null;
  aimY: number | null;
  storyActors: StoryRenderActor[];
  hotspots: MuseumRenderHotspot[];
  traps: MuseumRenderTrap[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  doors: MuseumDoorIndicator[];
  sonarSolved: boolean;
  auditSolved: boolean;
  vaultUnlocked: boolean;
  stageCue: MuseumStageCue;
  purifyProgress: number; // 0..1
  showHints: boolean;
}

// ============================================================================
// Offscreen Caches & Deterministic Teardown
// ============================================================================

let cachedDarknessMask: HTMLCanvasElement | null = null;
const cachedPenguinSprites = new Map<string, HTMLCanvasElement>();

function getDarknessMaskCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedDarknessMask) {
    const c = document.createElement('canvas');
    c.width = MUSEUM_W;
    c.height = MUSEUM_H;
    cachedDarknessMask = c;
  }
  return cachedDarknessMask;
}

export function disposeAmberMuseumRendererCaches(): void {
  if (cachedDarknessMask) {
    cachedDarknessMask.width = 0;
    cachedDarknessMask.height = 0;
    cachedDarknessMask = null;
  }
  for (const canvas of cachedPenguinSprites.values()) {
    canvas.width = 0;
    canvas.height = 0;
  }
  cachedPenguinSprites.clear();
  disposeMysteryCastSpriteCache();
}

// ============================================================================
// Hit-Testing & Geometry Helpers
// ============================================================================

export function hitTestMuseumRect(
  pt: { x: number; y: number },
  r: MuseumHitRect,
  pad = 7
): boolean {
  return (
    pt.x >= r.x - pad &&
    pt.x <= r.x + r.w + pad &&
    pt.y >= r.y - pad &&
    pt.y <= r.y + r.h + pad
  );
}

export function getMuseumDoorRect(side: 'left' | 'right'): MuseumHitRect {
  return side === 'left'
    ? { x: 8, y: 128, w: 62, h: 162 }
    : { x: MUSEUM_W - 70, y: 128, w: 62, h: 162 };
}

export function getMuseumHotspotRect(hs: {
  x: number;
  y: number;
  w: number;
  h: number;
}): MuseumHitRect {
  return {
    x: Math.round(hs.x - hs.w / 2),
    y: Math.round(hs.y - hs.h / 2),
    w: Math.round(hs.w),
    h: Math.round(hs.h),
  };
}

export function getMuseumTrapRect(trap: {
  x: number;
  y: number;
  w: number;
  h: number;
}): MuseumHitRect {
  return {
    x: Math.round(trap.x - trap.w / 2),
    y: Math.round(trap.y - trap.h / 2),
    w: Math.round(trap.w),
    h: Math.round(trap.h),
  };
}

// ============================================================================
// Pure Pixel-Art Primitives (integer fillRect only, zero canvas blur filters)
// ============================================================================

function drawPixelFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  thickness: number,
  color: string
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
  ctx.fillRect(rx, ry + t, t, Math.max(0, rh - t * 2));
  ctx.fillRect(rx + rw - t, ry + t, t, Math.max(0, rh - t * 2));
}

function drawSteppedGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rgb: string,
  peakAlpha: number,
  rings = 3
): void {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(rx) ||
    !Number.isFinite(ry) ||
    !Number.isFinite(peakAlpha) ||
    rx <= 0 ||
    ry <= 0
  ) {
    return;
  }
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  for (let i = rings; i >= 1; i--) {
    const frac = i / rings;
    const w = Math.max(2, Math.round(rx * frac * 2));
    const h = Math.max(2, Math.round(ry * frac * 2));
    const alpha = (peakAlpha / rings) * (1.28 - frac * 0.55);
    ctx.fillStyle = `rgba(${rgb}, ${Math.max(0.01, Math.min(0.9, alpha)).toFixed(3)})`;
    ctx.fillRect(icx - Math.round(w / 2), icy - Math.round(h / 2), w, h);
    if (w > 6 && h > 6) {
      ctx.fillRect(
        icx - Math.round(w / 2) + 2,
        icy - Math.round(h / 2) - 1,
        w - 4,
        h + 2
      );
    }
  }
}

function drawCrystalSpire(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  width: number,
  height: number,
  tiltX: number,
  palette: { dark: string; mid: string; bright: string; edge: string }
): void {
  if (
    !Number.isFinite(baseX) ||
    !Number.isFinite(baseY) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(tiltX)
  ) {
    return;
  }
  const bx = Math.round(baseX);
  const by = Math.round(baseY);
  const w = Math.max(6, Math.round(width));
  const h = Math.max(12, Math.round(height));
  const tipX = Math.round(bx + tiltX);
  const tipY = by - h;

  ctx.save();
  try {
    // Left lit facet
    ctx.fillStyle = palette.mid;
    ctx.beginPath();
    ctx.moveTo(bx - Math.round(w * 0.5), by);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(Math.round(bx + tiltX * 0.35), by);
    ctx.closePath();
    ctx.fill();

    // Right shaded facet
    ctx.fillStyle = palette.dark;
    ctx.beginPath();
    ctx.moveTo(Math.round(bx + tiltX * 0.35), by);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(bx + Math.round(w * 0.5), by);
    ctx.closePath();
    ctx.fill();

    // Bright facet highlight stripe
    ctx.fillStyle = palette.bright;
    ctx.beginPath();
    ctx.moveTo(bx - Math.round(w * 0.28), by - 2);
    ctx.lineTo(tipX, tipY + 2);
    ctx.lineTo(bx - Math.round(w * 0.08), by - 2);
    ctx.closePath();
    ctx.fill();

    // Tip sparkle pixel
    rect(ctx, tipX - 1, tipY, 2, 3, palette.edge);
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Bespoke Cached 72×96 Pixel Penguin Paleontologist Sprite (`penguin`)
// ============================================================================

function getCachedPenguinSprite(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `penguin_${frame}_${blink ? 1 : 0}`;
  const existing = cachedPenguinSprites.get(key);
  if (existing && existing.width > 0 && existing.height > 0) return existing;

  const W = 72;
  const H = 96;
  const raw = document.createElement('canvas');
  raw.width = W;
  raw.height = H;
  const c = raw.getContext('2d');
  if (!c) {
    raw.width = 0;
    raw.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;

  const cx = 36;
  const bob = frame === 1 ? -1 : 0;

  // Feet (orange webbed penguin feet)
  rect(c, cx - 10, 83, 8, 5, '#ea580c');
  rect(c, cx - 9, 83, 5, 2, '#fb923c');
  rect(c, cx + 2, 83, 9, 5, '#ea580c');
  rect(c, cx + 3, 83, 6, 2, '#fb923c');

  // Plump navy-slate penguin body + warm lab coat
  rect(c, cx - 14, 48 + bob, 28, 34, '#1e293b');
  rect(c, cx - 16, 52 + bob, 32, 26, '#1e293b');
  // Researcher coat lapel (teal-navy)
  rect(c, cx - 15, 50 + bob, 9, 30, '#1d4ed8');
  rect(c, cx - 14, 51 + bob, 4, 27, '#3b82f6');
  rect(c, cx + 6, 50 + bob, 9, 30, '#1e40af');
  // Snow-cream penguin belly
  rect(c, cx - 8, 51 + bob, 16, 30, '#f8fafc');
  rect(c, cx - 6, 52 + bob, 12, 26, '#ffffff');
  // Brass scarf / lanyard badge
  rect(c, cx - 10, 47 + bob, 20, 4, '#d97706');
  rect(c, cx - 8, 47 + bob, 16, 2, '#fbbf24');
  rect(c, cx - 2, 54 + bob, 5, 6, '#38bdf8');
  rect(c, cx - 1, 55 + bob, 3, 3, '#e0f2fe');

  // Flippers (left holding acoustic clipboard!)
  rect(c, cx - 21, 53 + bob, 6, 17, '#0f172a');
  rect(c, cx - 20, 54 + bob, 3, 14, '#334155');
  rect(c, cx + 15, 52 + bob, 6, 16, '#0f172a');
  rect(c, cx + 16, 53 + bob, 3, 13, '#334155');
  // Acoustic clipboard in right flipper
  const clipY = frame === 1 ? 57 : 59;
  rect(c, cx + 17, clipY + bob, 9, 12, '#92400e');
  rect(c, cx + 18, clipY + 1 + bob, 7, 10, '#fef3c7');
  rect(c, cx + 19, clipY + 3 + bob, 5, 1, '#0284c7');
  rect(c, cx + 19, clipY + 5 + bob, 4, 1, '#0284c7');
  rect(c, cx + 19, clipY + 7 + bob, 5, 1, '#d97706');

  // Rounded Penguin Head
  rect(c, cx - 13, 21 + bob, 26, 27, '#0f172a');
  rect(c, cx - 15, 25 + bob, 30, 20, '#0f172a');
  rect(c, cx - 11, 19 + bob, 22, 4, '#1e293b');
  // Cute white cheek patches
  rect(c, cx - 11, 29 + bob, 22, 16, '#f8fafc');
  rect(c, cx - 9, 27 + bob, 18, 17, '#ffffff');
  // Forehead dark widow's peak
  rect(c, cx - 4, 26 + bob, 8, 5, '#0f172a');
  rect(c, cx - 2, 31 + bob, 4, 2, '#0f172a');

  // Brass Paleontologist Goggles resting on forehead!
  rect(c, cx - 13, 21 + bob, 26, 3, '#78350f');
  rect(c, cx - 10, 18 + bob, 8, 7, '#d97706');
  rect(c, cx - 9, 19 + bob, 6, 5, '#38bdf8');
  rect(c, cx - 8, 20 + bob, 2, 2, '#e0f2fe');
  rect(c, cx + 2, 18 + bob, 8, 7, '#d97706');
  rect(c, cx + 3, 19 + bob, 6, 5, '#38bdf8');
  rect(c, cx + 4, 20 + bob, 2, 2, '#e0f2fe');

  // Eyes
  const eyeY = 33 + bob;
  if (blink) {
    rect(c, cx - 8, eyeY + 2, 4, 1, '#0f172a');
    rect(c, cx + 5, eyeY + 2, 4, 1, '#0f172a');
  } else {
    rect(c, cx - 8, eyeY, 4, 5, '#0f172a');
    rect(c, cx - 7, eyeY + 2, 2, 2, '#0284c7');
    rect(c, cx - 8, eyeY, 2, 2, '#ffffff');
    rect(c, cx + 5, eyeY, 4, 5, '#0f172a');
    rect(c, cx + 6, eyeY + 2, 2, 2, '#0284c7');
    rect(c, cx + 5, eyeY, 2, 2, '#ffffff');
  }
  // Rosy cheeks
  rect(c, cx - 11, eyeY + 5, 3, 2, '#fda4af');
  rect(c, cx + 8, eyeY + 5, 3, 2, '#fda4af');

  // Crisp orange beak
  rect(c, cx - 3, eyeY + 4, 8, 4, '#f97316');
  rect(c, cx - 2, eyeY + 4, 6, 2, '#fdba74');
  rect(c, cx - 1, eyeY + 7, 5, 2, '#c2410c');

  // 1px dark outline post-process
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const oCtx = out.getContext('2d');
  if (!oCtx) {
    raw.width = 0;
    raw.height = 0;
    out.width = 0;
    out.height = 0;
    return null;
  }
  try {
    const srcData = c.getImageData(0, 0, W, H).data;
    const dstImg = oCtx.createImageData(W, H);
    const dst = dstImg.data;
    const opaque = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      return (srcData[(y * W + x) * 4 + 3] ?? 0) > 128;
    };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (opaque(x, y)) {
          dst[i] = srcData[i]!;
          dst[i + 1] = srcData[i + 1]!;
          dst[i + 2] = srcData[i + 2]!;
          dst[i + 3] = srcData[i + 3]!;
        } else if (
          opaque(x - 1, y) ||
          opaque(x + 1, y) ||
          opaque(x, y - 1) ||
          opaque(x, y + 1)
        ) {
          dst[i] = 33;
          dst[i + 1] = 19;
          dst[i + 2] = 13;
          dst[i + 3] = 255;
        }
      }
    }
    oCtx.putImageData(dstImg, 0, 0);
  } catch {
    oCtx.drawImage(raw, 0, 0);
  }
  raw.width = 0;
  raw.height = 0;
  cachedPenguinSprites.set(key, out);
  return out;
}

function drawPenguinCastSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: 'left' | 'right',
  timeMs: number,
  speaking: boolean,
  highlight: boolean
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeTimeMs = Number.isFinite(timeMs) ? timeMs : 0;
  const drawX = Math.round(x);
  const drawY = Math.round(y);
  const scale = 1.5;
  const shadowHalfW = Math.round(11 * scale);

  if (speaking) {
    const pulse = Math.sin(safeTimeMs / 180) * 0.5 + 0.5;
    const outerW = shadowHalfW + 6 + Math.round(pulse * 2);
    ctx.fillStyle = `rgba(253, 224, 71, ${(0.18 + pulse * 0.1).toFixed(2)})`;
    ctx.fillRect(drawX - outerW, drawY - 4, outerW * 2, 8);
  }

  ctx.fillStyle = 'rgba(10, 14, 24, 0.42)';
  ctx.fillRect(drawX - shadowHalfW, drawY - 2, shadowHalfW * 2, 4);
  ctx.fillRect(drawX - shadowHalfW + 3, drawY - 3, (shadowHalfW - 3) * 2, 6);

  if (highlight) {
    const blinkCol = Math.floor(safeTimeMs / 240) % 2 === 0 ? '#fde047' : '#38bdf8';
    ctx.fillStyle = blinkCol;
    const rx = shadowHalfW + 4;
    ctx.fillRect(drawX - rx, drawY - 4, 5, 1);
    ctx.fillRect(drawX + rx - 5, drawY - 4, 5, 1);
    ctx.fillRect(drawX - rx, drawY + 3, 5, 1);
    ctx.fillRect(drawX + rx - 5, drawY + 3, 5, 1);
  }

  const frame: 0 | 1 = Math.floor(safeTimeMs / (speaking ? 320 : 680)) % 2 === 0 ? 0 : 1;
  const blink = !speaking && safeTimeMs % 3900 > 3740;
  const sprite = getCachedPenguinSprite(frame, blink);
  if (!sprite || sprite.width <= 0 || sprite.height <= 0) return;

  const drawW = Math.round(36 * scale);
  const drawH = Math.round(48 * scale);
  const speakBounce = speaking ? -Math.round(Math.abs(Math.sin(safeTimeMs / 135)) * 2.2) : 0;
  const topY = Math.round(drawY - drawH + Math.round(3 * scale) + speakBounce);

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    if (facing === 'left') {
      ctx.translate(Math.round(drawX + drawW / 2), topY);
      ctx.scale(-1, 1);
      ctx.drawImage(sprite, 0, 0, drawW, drawH);
    } else {
      ctx.drawImage(sprite, Math.round(drawX - drawW / 2), topY, drawW, drawH);
    }
  } finally {
    ctx.restore();
  }
}

function resolveCastSpriteId(actorId: string): MysteryCastSpriteId | 'custom_penguin' {
  switch (actorId) {
    case 'chen_ge':
      return 'wolf_butler';
    case 'deer':
      return 'sika_deer';
    case 'penguin':
      return 'custom_penguin';
    case 'cat':
    default:
      return 'blackcat_craft';
  }
}

// ============================================================================
// 5 Distinct Underground Crystal & Fossil Museum Rooms
// ============================================================================

function drawBaseWallAndFloor(
  ctx: CanvasRenderingContext2D,
  wallTop: string,
  wallBot: string,
  floorTop: string,
  floorBot: string,
  tileAccent: string
): void {
  // Wall gradient bands (pure integer stepped strips)
  rect(ctx, 0, 0, MUSEUM_W, 92, wallTop);
  rect(ctx, 0, 92, MUSEUM_W, 96, wallBot);
  rect(ctx, 0, 188, MUSEUM_W, 74, '#0c1322');

  // Ceiling structural ribs
  rect(ctx, 0, 0, MUSEUM_W, 18, '#080c17');
  rect(ctx, 0, 18, MUSEUM_W, 3, '#1e293b');
  for (let x = 24; x < MUSEUM_W; x += 96) {
    rect(ctx, x, 0, 12, 262, '#0d1526');
    rect(ctx, x + 1, 0, 2, 262, '#1f2e47');
    rect(ctx, x + 10, 0, 2, 262, '#060a14');
  }

  // Floor plane (Y = 262..360)
  rect(ctx, 0, 262, MUSEUM_W, 4, '#070a12');
  rect(ctx, 0, 266, MUSEUM_W, 44, floorTop);
  rect(ctx, 0, 310, MUSEUM_W, 50, floorBot);

  // Perspective slate tile seams
  for (let row = 0; row < 4; row++) {
    const ry = 274 + row * 22;
    rect(ctx, 0, ry, MUSEUM_W, 1, tileAccent);
  }
  for (let col = 0; col <= 12; col++) {
    const bx = col * 58;
    rect(ctx, bx, 266, 1, 94, tileAccent);
  }
}

function drawSubPlatformRoom(
  ctx: CanvasRenderingContext2D,
  time: number,
  reducedMotion: boolean
): void {
  drawBaseWallAndFloor(ctx, '#0c1a24', '#102430', '#162230', '#0e1722', 'rgba(56, 189, 248, 0.08)');

  // Glazed underground subway brick tiles across back wall
  for (let y = 34; y < 252; y += 16) {
    const offset = ((y / 16) % 2) * 18;
    rect(ctx, 0, y, MUSEUM_W, 1, 'rgba(15, 23, 42, 0.55)');
    for (let x = offset; x < MUSEUM_W; x += 36) {
      rect(ctx, x, y, 1, 16, 'rgba(15, 23, 42, 0.45)');
      if (hash2d(x, y) > 0.72) {
        rect(ctx, x + 2, y + 2, 32, 12, 'rgba(56, 189, 248, 0.04)');
      }
    }
  }

  // Yellow & black hazard curb stripe along floor edge
  for (let x = 0; x < MUSEUM_W; x += 24) {
    rect(ctx, x, 266, 12, 4, '#ca8a04');
    rect(ctx, x + 12, 266, 12, 4, '#111827');
  }

  // Left sealed blast shutter door (locked behind player)
  rect(ctx, 16, 108, 72, 154, '#1e293b');
  drawPixelFrame(ctx, 16, 108, 72, 154, 3, '#0f172a');
  for (let sy = 118; sy < 254; sy += 12) {
    rect(ctx, 21, sy, 62, 3, '#334155');
    rect(ctx, 21, sy + 3, 62, 2, '#0f172a');
  }
  // Red lock beacon above blast gate
  const blink = reducedMotion ? 1 : Math.sin(time * 3.5) > 0 ? 1 : 0.35;
  rect(ctx, 44, 96, 16, 8, '#450a0a');
  rect(ctx, 48, 98, 8, 4, blink > 0.5 ? '#ef4444' : '#991b1b');
  drawSteppedGlow(ctx, 52, 100, 18, 12, '239, 68, 68', 0.24 * blink, 2);

  // Enameled station plaque "SUB-0 · 第 0 号展厅"
  rect(ctx, 118, 42, 194, 30, '#0f172a');
  drawPixelFrame(ctx, 118, 42, 194, 30, 2, '#38bdf8');
  rect(ctx, 124, 48, 42, 18, '#0284c7');
  ctx.save();
  try {
    ctx.fillStyle = '#f0f9ff';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('SUB-0', 129, 61);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('第 0 号展厅 · 晶洞站台', 174, 61);
  } finally {
    ctx.restore();
  }

  // Overhead flickering fluorescent tubes
  for (const fx of [186, 426]) {
    const flk =
      !reducedMotion && fx === 186 && time % 6.2 > 5.85 && time % 6.2 < 5.96 ? 0.28 : 1;
    rect(ctx, fx - 44, 22, 88, 6, '#334155');
    rect(ctx, fx - 38, 26, 76, 3, flk > 0.5 ? '#bae6fd' : '#475569');
    drawSteppedGlow(ctx, fx, 34, 62, 26, '125, 211, 252', 0.16 * flk, 3);
  }

  // Central Night Curator Rule Board (`hs_curator_rules` at x=274, y=174)
  rect(ctx, 232, 126, 84, 96, '#291c12');
  drawPixelFrame(ctx, 232, 126, 84, 96, 3, '#78350f');
  rect(ctx, 240, 134, 68, 80, '#fef3c7');
  rect(ctx, 248, 140, 52, 6, '#991b1b'); // Red rule title bar
  for (let row = 0; row < 5; row++) {
    const ly = 152 + row * 11;
    rect(ctx, 246, ly, 12, 3, '#b45309');
    rect(ctx, 262, ly, 40 - (row % 2) * 8, 2, '#451a03');
    rect(ctx, 262, ly + 4, 34, 2, '#78350f');
  }
  // Brass corner pins
  rect(ctx, 236, 130, 3, 3, '#facc15');
  rect(ctx, 309, 130, 3, 3, '#facc15');
  rect(ctx, 236, 215, 3, 3, '#facc15');
  rect(ctx, 309, 215, 3, 3, '#facc15');

  // Emerging cyan crystal cluster on floor right-front
  drawCrystalSpire(ctx, 514, 272, 18, 42, -4, {
    dark: '#0369a1',
    mid: '#0ea5e9',
    bright: '#7dd3fc',
    edge: '#e0f2fe',
  });
  drawCrystalSpire(ctx, 530, 274, 14, 30, 5, {
    dark: '#0e7490',
    mid: '#22d3ee',
    bright: '#a5f3fc',
    edge: '#ffffff',
  });
  drawSteppedGlow(ctx, 522, 256, 32, 22, '56, 189, 248', 0.24, 3);
}

function drawCrystalFoyerRoom(
  ctx: CanvasRenderingContext2D,
  time: number,
  reducedMotion: boolean
): void {
  drawBaseWallAndFloor(ctx, '#0d1026', '#161b38', '#151930', '#0c1022', 'rgba(167, 139, 250, 0.1)');

  // Subterranean basalt stone arches
  for (const ax of [120, 320, 520]) {
    rect(ctx, ax - 54, 42, 108, 220, '#0f142b');
    drawPixelFrame(ctx, ax - 54, 42, 108, 220, 3, '#272f54');
    rect(ctx, ax - 44, 52, 88, 200, '#090d1e');
  }

  // Towering cyan & amethyst crystal formations
  const pulse = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 2.2);
  drawCrystalSpire(ctx, 110, 266, 26, 112, -8, {
    dark: '#4c1d95',
    mid: '#7c3aed',
    bright: '#c4b5fd',
    edge: '#f5f3ff',
  });
  drawCrystalSpire(ctx, 136, 268, 20, 74, 6, {
    dark: '#0369a1',
    mid: '#0ea5e9',
    bright: '#7dd3fc',
    edge: '#e0f2fe',
  });
  drawSteppedGlow(ctx, 120, 206, 52, 56, '139, 92, 246', 0.22 * pulse, 3);

  drawCrystalSpire(ctx, 518, 266, 24, 104, 7, {
    dark: '#0e7490',
    mid: '#06b6d4',
    bright: '#67e8f9',
    edge: '#ecfeff',
  });
  drawCrystalSpire(ctx, 494, 268, 18, 68, -6, {
    dark: '#5b21b6',
    mid: '#8b5cf6',
    bright: '#ddd6fe',
    edge: '#ffffff',
  });
  drawSteppedGlow(ctx, 510, 208, 48, 52, '34, 211, 238', 0.2 * pulse, 3);

  // Central Cracked Crystal Core Pedestal (`hs_crystal_fracture` at x=312, y=204)
  rect(ctx, 272, 218, 80, 48, '#1e243d');
  drawPixelFrame(ctx, 272, 218, 80, 48, 2, '#475569');
  rect(ctx, 280, 224, 64, 10, '#0f172a');
  // Brass seismometer dial showing "68Hz"
  rect(ctx, 288, 240, 48, 16, '#090d1a');
  drawPixelFrame(ctx, 288, 240, 48, 16, 1, '#f59e0b');
  ctx.save();
  try {
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('68.0Hz', 295, 251);
  } finally {
    ctx.restore();
  }
  // Fractured central crystal cluster
  drawCrystalSpire(ctx, 312, 218, 30, 86, 2, {
    dark: '#5b21b6',
    mid: '#9333ea',
    bright: '#d8b4fe',
    edge: '#ffffff',
  });
  drawCrystalSpire(ctx, 294, 218, 16, 48, -9, {
    dark: '#0369a1',
    mid: '#38bdf8',
    bright: '#bae6fd',
    edge: '#ffffff',
  });
  drawCrystalSpire(ctx, 330, 218, 16, 52, 8, {
    dark: '#0369a1',
    mid: '#38bdf8',
    bright: '#bae6fd',
    edge: '#ffffff',
  });
  // Fracture line across crystal
  rect(ctx, 307, 178, 2, 16, '#1e1b4b');
  rect(ctx, 309, 192, 4, 2, '#1e1b4b');
  rect(ctx, 312, 194, 2, 14, '#1e1b4b');
  drawSteppedGlow(ctx, 312, 184, 54, 46, '168, 85, 247', 0.25 * pulse, 3);

  // Specular wet-floor crystal bounce streaks
  rect(ctx, 284, 294, 56, 3, 'rgba(192, 132, 252, 0.22)');
  rect(ctx, 102, 298, 42, 3, 'rgba(56, 189, 248, 0.2)');
  rect(ctx, 486, 296, 44, 3, 'rgba(34, 211, 238, 0.2)');
}

function drawAmberGalleryRoom(
  ctx: CanvasRenderingContext2D,
  time: number,
  auditSolved: boolean,
  reducedMotion: boolean
): void {
  drawBaseWallAndFloor(ctx, '#14111c', '#1c1726', '#21181c', '#140f14', 'rgba(251, 191, 36, 0.08)');

  // Warm wood wainscoting across lower wall
  rect(ctx, 0, 196, MUSEUM_W, 66, '#2a1a12');
  rect(ctx, 0, 196, MUSEUM_W, 3, '#78350f');
  for (let x = 18; x < MUSEUM_W; x += 64) {
    drawPixelFrame(ctx, x, 206, 52, 48, 2, '#3d2518');
  }

  // 4 Tall Brass-Framed Amber Fossil Vitrines (A-02, A-04, A-06, A-07)
  const vitrines = [
    { x: 112, code: 'A-02', amberCol: '#f59e0b', fake: false },
    { x: 222, code: 'A-04', amberCol: '#d97706', fake: true },
    { x: 332, code: 'A-06', amberCol: '#fbbf24', fake: false },
    { x: 472, code: 'A-07', amberCol: '#b45309', fake: true },
  ];

  const glowPulse = reducedMotion ? 1 : 0.88 + 0.12 * Math.sin(time * 2.8);

  for (const v of vitrines) {
    const vx = v.x - 28;
    const vy = 104;
    // Cabinet frame & pedestal
    rect(ctx, vx, vy, 56, 158, '#17121e');
    drawPixelFrame(ctx, vx, vy, 56, 158, 3, '#92400e');
    rect(ctx, vx + 4, vy + 4, 48, 100, '#101828');
    // Brass crown lamp
    rect(ctx, vx + 12, vy + 4, 32, 4, '#fbbf24');
    // Amber resin block suspended inside vitrine
    rect(ctx, vx + 15, vy + 26, 26, 46, v.amberCol);
    rect(ctx, vx + 18, vy + 30, 12, 34, '#fde68a');
    rect(ctx, vx + 22, vy + 36, 12, 22, '#78350f'); // Ancient insect silhouette inside amber
    rect(ctx, vx + 19, vy + 42, 18, 4, '#451a03'); // Fossil wings
    // Glass sheen diagonal
    rect(ctx, vx + 8, vy + 12, 4, 40, 'rgba(255,255,255,0.14)');
    rect(ctx, vx + 14, vy + 16, 2, 26, 'rgba(255,255,255,0.09)');
    // Brass plaque on pedestal
    rect(ctx, vx + 12, vy + 118, 32, 14, '#78350f');
    drawPixelFrame(ctx, vx + 12, vy + 118, 32, 14, 1, '#fbbf24');
    ctx.save();
    try {
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(v.code, vx + 16, vy + 128);
    } finally {
      ctx.restore();
    }

    // Blue crystal containment seal if audit is solved on fake vitrines!
    if (auditSolved && v.fake) {
      rect(ctx, vx + 5, vy + 44, 46, 12, '#0284c7');
      drawPixelFrame(ctx, vx + 5, vy + 44, 46, 12, 1, '#bae6fd');
      ctx.save();
      try {
        ctx.fillStyle = '#f0f9ff';
        ctx.font = 'bold 8px sans-serif';
        ctx.fillText('已封存', vx + 15, vy + 53);
      } finally {
        ctx.restore();
      }
    }

    // Subtle crack on right trap vitrine A-07
    if (v.code === 'A-07' && !auditSolved) {
      rect(ctx, vx + 34, vy + 24, 2, 22, '#fca5a5');
      rect(ctx, vx + 30, vy + 44, 6, 2, '#fca5a5');
      rect(ctx, vx + 28, vy + 46, 2, 18, '#fca5a5');
      drawSteppedGlow(ctx, v.x, vy + 52, 32, 38, '239, 68, 68', 0.16 * glowPulse, 2);
    } else {
      drawSteppedGlow(ctx, v.x, vy + 52, 30, 36, '251, 191, 36', 0.2 * glowPulse, 2);
    }
  }

  // Curator Forgery Audit Desk (`hs_forgery_audit` at x=374, y=228)
  rect(ctx, 336, 224, 76, 40, '#3b2416');
  drawPixelFrame(ctx, 336, 224, 76, 40, 2, '#b45309');
  rect(ctx, 342, 220, 64, 6, '#78350f');
  // Violet UV inspection lamp on desk
  rect(ctx, 346, 202, 4, 18, '#cbd5e1');
  rect(ctx, 344, 198, 16, 6, '#7c3aed');
  drawSteppedGlow(ctx, 356, 212, 24, 16, '168, 85, 247', 0.26, 2);
  // Specimen dossier cards & blue stamp on table
  rect(ctx, 364, 216, 16, 6, '#fef3c7');
  rect(ctx, 384, 215, 14, 7, '#0ea5e9');
}

function drawEchoArchiveRoom(
  ctx: CanvasRenderingContext2D,
  time: number,
  sonarSolved: boolean,
  reducedMotion: boolean
): void {
  drawBaseWallAndFloor(ctx, '#0a1420', '#101f30', '#121c29', '#0a111a', 'rgba(56, 189, 248, 0.08)');

  // Tall magnetic reel-to-reel tape racks along left & center wall
  for (const rx of [96, 366]) {
    rect(ctx, rx, 66, 72, 196, '#142033');
    drawPixelFrame(ctx, rx, 66, 72, 196, 2, '#334155');
    for (let sy = 80; sy < 246; sy += 34) {
      rect(ctx, rx + 6, sy, 60, 24, '#090f1a');
      // Twin tape reels
      rect(ctx, rx + 12, sy + 4, 16, 16, '#475569');
      rect(ctx, rx + 16, sy + 8, 8, 8, '#0f172a');
      rect(ctx, rx + 42, sy + 4, 16, 16, '#475569');
      rect(ctx, rx + 46, sy + 8, 8, 8, '#0f172a');
      // Status LED
      rect(ctx, rx + 34, sy + 10, 3, 3, sonarSolved ? '#34d399' : '#f59e0b');
    }
  }

  // Central Sonar Harmonic Console (`hs_sonar_console` at x=248, y=212)
  rect(ctx, 192, 174, 112, 88, '#1e293b');
  drawPixelFrame(ctx, 192, 174, 112, 88, 3, '#475569');
  // Dual CRT Oscilloscope screen
  rect(ctx, 202, 184, 92, 42, '#04121c');
  drawPixelFrame(ctx, 202, 184, 92, 42, 2, sonarSolved ? '#34d399' : '#0ea5e9');
  // Live animated pixel sine waveform inside CRT!
  const phase = reducedMotion ? 0 : time * 3.4;
  for (let i = 0; i < 84; i += 2) {
    const wyTarget = Math.round(205 + Math.sin(i * 0.19 + phase) * 11);
    rect(ctx, 206 + i, wyTarget, 2, 2, '#fbbf24');
    const wyProbe = sonarSolved
      ? wyTarget
      : Math.round(205 + Math.sin(i * 0.11 + phase * 0.7 + 1.4) * 11);
    rect(ctx, 206 + i, wyProbe, 2, 2, sonarSolved ? '#34d399' : '#38bdf8');
  }
  drawSteppedGlow(
    ctx,
    248,
    205,
    58,
    30,
    sonarSolved ? '52, 211, 153' : '56, 189, 248',
    0.22,
    3
  );
  // Brass tuning dials on console lower panel
  for (const dx of [212, 238, 264, 286]) {
    rect(ctx, dx - 5, 236, 10, 10, '#78350f');
    rect(ctx, dx - 3, 238, 6, 6, '#fbbf24');
  }

  // Right-side Drainage Grate Trap (`amber_echo_lure` at x=494, y=254)
  rect(ctx, 458, 244, 72, 26, '#05080f');
  drawPixelFrame(ctx, 458, 244, 72, 26, 2, '#334155');
  for (let gx = 466; gx < 524; gx += 8) {
    rect(ctx, gx, 246, 3, 22, '#1e293b');
  }
  const ripple = reducedMotion ? 0.5 : (time * 0.7) % 1;
  const rAlpha = (1 - ripple) * 0.34;
  drawPixelFrame(
    ctx,
    494 - Math.round(14 + ripple * 22),
    257 - Math.round(6 + ripple * 9),
    Math.round(28 + ripple * 44),
    Math.round(12 + ripple * 18),
    1,
    `rgba(168, 85, 247, ${rAlpha.toFixed(2)})`
  );
}

function drawVaultZeroRoom(
  ctx: CanvasRenderingContext2D,
  time: number,
  purifyProgress: number,
  reducedMotion: boolean
): void {
  const p = Math.max(0, Math.min(1, purifyProgress));
  drawBaseWallAndFloor(
    ctx,
    p > 0.5 ? '#18142b' : '#0f0c20',
    p > 0.5 ? '#261e3d' : '#181330',
    '#1b172c',
    '#100d1c',
    'rgba(251, 191, 36, 0.12)'
  );

  // Resonant circular sanctum arches
  for (let r = 0; r < 3; r++) {
    const rw = 220 + r * 92;
    const rh = 190 + r * 28;
    drawPixelFrame(
      ctx,
      Math.round(MUSEUM_W / 2 - rw / 2),
      Math.round(264 - rh),
      rw,
      rh,
      2,
      p > 0.4 ? 'rgba(251, 191, 36, 0.25)' : 'rgba(139, 92, 246, 0.22)'
    );
  }

  // Flanking Brass Acoustic Pylons
  const pulse = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 3.1);
  for (const pxPos of [178, 462]) {
    rect(ctx, pxPos - 14, 114, 28, 152, '#271e16');
    drawPixelFrame(ctx, pxPos - 14, 114, 28, 152, 2, '#b45309');
    rect(ctx, pxPos - 6, 126, 12, 120, '#0f172a');
    const col = p > 0.35 ? '#fde047' : '#38bdf8';
    for (let ry = 136; ry < 236; ry += 18) {
      rect(ctx, pxPos - 4, ry, 8, 6, col);
    }
    drawSteppedGlow(
      ctx,
      pxPos,
      180,
      28,
      64,
      p > 0.35 ? '251, 191, 36' : '56, 189, 248',
      0.22 * pulse,
      3
    );
  }

  // Giant Central Golden Amber Monolith (`hs_vault_monolith` at x=320, y=174)
  rect(ctx, 260, 244, 120, 24, '#3b2416');
  drawPixelFrame(ctx, 260, 244, 120, 24, 2, '#f59e0b');
  // Monumental faceted amber crystal
  drawCrystalSpire(ctx, 320, 244, 96, 178, 0, {
    dark: '#b45309',
    mid: '#f59e0b',
    bright: '#fde68a',
    edge: '#fffbeb',
  });
  drawCrystalSpire(ctx, 284, 244, 34, 96, -12, {
    dark: '#92400e',
    mid: '#d97706',
    bright: '#fcd34d',
    edge: '#fef3c7',
  });
  drawCrystalSpire(ctx, 356, 244, 34, 102, 12, {
    dark: '#92400e',
    mid: '#d97706',
    bright: '#fcd34d',
    edge: '#fef3c7',
  });

  // Suspended Golden Resonance Tuning Fork inside the monolith core!
  const forkBob = reducedMotion ? 0 : Math.round(Math.sin(time * 2.4) * 3);
  rect(ctx, 314, 146 + forkBob, 3, 28, '#fffbeb');
  rect(ctx, 323, 146 + forkBob, 3, 28, '#fffbeb');
  rect(ctx, 314, 172 + forkBob, 12, 4, '#fef08a');
  rect(ctx, 318, 176 + forkBob, 4, 18, '#fde047');

  // Expanding harmonic resonance wave rings around monolith
  drawSteppedGlow(
    ctx,
    320,
    172,
    88 + p * 46,
    84 + p * 36,
    '251, 191, 36',
    (0.28 + p * 0.24) * pulse,
    4
  );

  // Serene golden-cyan purify sky veil during finale
  if (p > 0.02) {
    ctx.fillStyle = `rgba(254, 243, 199, ${(p * 0.2).toFixed(3)})`;
    ctx.fillRect(0, 0, MUSEUM_W, MUSEUM_H);
  }
}

// ============================================================================
// Live Flashlight Beam + UV Hidden-Clue Reveal Layer
// ============================================================================

interface FlashlightGeometry {
  ox: number;
  oy: number;
  angle: number;
  length: number;
  spread: number;
  tipX: number;
  tipY: number;
  leftX: number;
  leftY: number;
  rightX: number;
  rightY: number;
}

function computeFlashlightGeometry(state: AmberMuseumRenderState): FlashlightGeometry {
  const dir = state.facing === 'right' ? 1 : -1;
  const safePlayerX = Number.isFinite(state.playerX) ? state.playerX : MUSEUM_W / 2;
  const safePlayerHopY = Number.isFinite(state.playerHopY) ? state.playerHopY : 0;
  const ox = Math.round(safePlayerX + dir * 13);
  const oy = Math.round(MUSEUM_FLOOR_Y - safePlayerHopY - 30);

  let targetX = ox + dir * 170;
  let targetY = oy - 12;
  if (
    state.aimX !== null &&
    state.aimY !== null &&
    Number.isFinite(state.aimX) &&
    Number.isFinite(state.aimY)
  ) {
    targetX = state.aimX;
    targetY = state.aimY;
  }

  const dx = targetX - ox;
  const dy = targetY - oy;
  const rawAngle = Math.atan2(dy, dx);
  const angle = Number.isFinite(rawAngle) ? rawAngle : dir > 0 ? 0 : Math.PI;
  const length = state.flashlightMode === 'uv' ? 235 : 255;
  const spread = state.flashlightMode === 'uv' ? 0.34 : 0.42;

  return {
    ox,
    oy,
    angle,
    length,
    spread,
    tipX: ox + Math.cos(angle) * length,
    tipY: oy + Math.sin(angle) * length,
    leftX: ox + Math.cos(angle - spread) * length,
    leftY: oy + Math.sin(angle - spread) * length,
    rightX: ox + Math.cos(angle + spread) * length,
    rightY: oy + Math.sin(angle + spread) * length,
  };
}

/**
 * Hidden UV markings revealed ONLY inside the live Violet UV flashlight cone!
 */
function renderUvHiddenSecrets(
  ctx: CanvasRenderingContext2D,
  state: AmberMuseumRenderState,
  beam: FlashlightGeometry,
  reducedMotion: boolean
): void {
  if (state.flashlightMode !== 'uv') return;
  if (
    !Number.isFinite(beam.ox) ||
    !Number.isFinite(beam.oy) ||
    !Number.isFinite(beam.leftX) ||
    !Number.isFinite(beam.leftY) ||
    !Number.isFinite(beam.rightX) ||
    !Number.isFinite(beam.rightY)
  ) {
    return;
  }

  ctx.save();
  try {
    // Clip strictly to the active UV beam cone!
    ctx.beginPath();
    ctx.moveTo(beam.ox, beam.oy);
    ctx.lineTo(beam.leftX, beam.leftY);
    ctx.lineTo(beam.rightX, beam.rightY);
    ctx.closePath();
    ctx.clip();

    const safeTime = Number.isFinite(state.time) ? state.time : 0;
    const shimmer = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(safeTime * 6);
    ctx.fillStyle = `rgba(192, 132, 252, ${(0.92 * shimmer).toFixed(2)})`;
    ctx.font = 'bold 10px monospace';

    if (state.roomId === 'sub_platform') {
      // Hidden blue-violet UV annotations on the Night Curator Rule Board!
      drawPixelFrame(ctx, 236, 130, 76, 88, 2, '#c084fc');
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('伪品=2件', 248, 152);
      ctx.fillText('7齿/冷绿', 246, 174);
      ctx.fillText('反折/血丝', 244, 196);
      // Glowing cyan footprint trail toward Crystal Foyer
      for (let fx = 340; fx <= 560; fx += 34) {
        rect(ctx, fx, 286 + ((fx / 34) % 2) * 8, 10, 5, 'rgba(103, 232, 249, 0.72)');
      }
    } else if (state.roomId === 'crystal_foyer') {
      // Cold-green resin splatter trail & hidden 68Hz resonance equation
      for (let i = 0; i < 9; i++) {
        rect(ctx, 260 + i * 32, 276 + (i % 3) * 8, 8, 4, 'rgba(74, 222, 128, 0.82)');
      }
      ctx.fillStyle = '#67e8f9';
      ctx.fillText('共振峰: 68Hz / 120°', 266, 144);
      drawPixelFrame(ctx, 286, 152, 52, 56, 2, '#4ade80');
    } else if (state.roomId === 'amber_gallery') {
      // Reveal counterfeit stamps & eerie glow on A-04 and A-07!
      // A-04: Cold green fluorescence + 7-tooth warning
      rect(ctx, 198, 112, 48, 92, 'rgba(74, 222, 128, 0.28)');
      drawPixelFrame(ctx, 194, 104, 56, 158, 2, '#4ade80');
      ctx.fillStyle = '#86efac';
      ctx.fillText('伪·7齿!', 201, 134);
      ctx.fillText('冷绿光', 203, 198);

      // A-07: Crimson blood-vein cracks + asymmetric wing mark
      rect(ctx, 448, 112, 48, 92, 'rgba(244, 63, 94, 0.3)');
      drawPixelFrame(ctx, 444, 104, 56, 158, 2, '#fb7185');
      ctx.fillStyle = '#fda4af';
      ctx.fillText('伪·血丝!', 450, 134);
      ctx.fillText('勿贴面!', 452, 198);

      // Safe marks on A-02 and A-06
      ctx.fillStyle = '#fde047';
      ctx.fillText('真·暖金', 94, 134);
      ctx.fillText('真·暖金', 314, 134);
    } else if (state.roomId === 'echo_archive') {
      // Calibration chalk note above Sonar Console + danger warning over drainage grate
      ctx.fillStyle = '#67e8f9';
      ctx.fillText('校准目标: 68Hz · 120°', 194, 166);
      drawPixelFrame(ctx, 456, 242, 76, 30, 2, '#f43f5e');
      ctx.fillStyle = '#fda4af';
      ctx.fillText('守则05·勿俯听', 456, 236);
    } else if (state.roomId === 'vault_zero') {
      // Ancient golden guardian runes etched into the monolith
      drawPixelFrame(ctx, 276, 114, 88, 112, 2, '#fde047');
      ctx.fillStyle = '#fef08a';
      ctx.fillText('初代预警音叉', 284, 132);
      ctx.fillText('68Hz · 守护印', 282, 214);
    }
  } finally {
    ctx.restore();
  }
}

function renderDarknessAndFlashlight(
  ctx: CanvasRenderingContext2D,
  state: AmberMuseumRenderState,
  beam: FlashlightGeometry,
  reducedMotion: boolean
): void {
  const maskCanvas = getDarknessMaskCanvas();
  const safePurify = Number.isFinite(state.purifyProgress)
    ? Math.max(0, Math.min(1, state.purifyProgress))
    : 0;
  const safePlayerX = Number.isFinite(state.playerX) ? state.playerX : MUSEUM_W / 2;
  const safeTime = Number.isFinite(state.time) ? state.time : 0;
  const beamValid =
    Number.isFinite(beam.ox) &&
    Number.isFinite(beam.oy) &&
    Number.isFinite(beam.angle) &&
    Number.isFinite(beam.length) &&
    beam.length > 8 &&
    Number.isFinite(beam.spread) &&
    Number.isFinite(beam.leftX) &&
    Number.isFinite(beam.leftY) &&
    Number.isFinite(beam.rightX) &&
    Number.isFinite(beam.rightY);
  const darknessAlpha = Math.max(0.08, 0.56 * (1 - safePurify * 0.82));

  if (maskCanvas && maskCanvas.width > 0 && maskCanvas.height > 0) {
    const mCtx = maskCanvas.getContext('2d');
    if (mCtx) {
      mCtx.save();
      try {
        mCtx.globalCompositeOperation = 'source-over';
        mCtx.clearRect(0, 0, MUSEUM_W, MUSEUM_H);
        mCtx.fillStyle =
          state.flashlightMode === 'uv'
            ? `rgba(10, 6, 26, ${(darknessAlpha + 0.08).toFixed(3)})`
            : `rgba(5, 10, 22, ${darknessAlpha.toFixed(3)})`;
        mCtx.fillRect(0, 0, MUSEUM_W, MUSEUM_H);

        // Punch out light cone + personal player glow via destination-out
        mCtx.globalCompositeOperation = 'destination-out';

        // Player close aura
        const playerAuraY = MUSEUM_FLOOR_Y - 34;
        if (Number.isFinite(safePlayerX) && Number.isFinite(playerAuraY)) {
          const playerGrad = mCtx.createRadialGradient(
            safePlayerX,
            playerAuraY,
            12,
            safePlayerX,
            playerAuraY,
            72
          );
          playerGrad.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
          playerGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          mCtx.fillStyle = playerGrad;
          mCtx.fillRect(safePlayerX - 74, MUSEUM_FLOOR_Y - 108, 148, 148);
        }

        // Directional Flashlight Cone Cutout
        if (beamValid) {
          const coneGrad = mCtx.createRadialGradient(
            beam.ox,
            beam.oy,
            8,
            beam.ox,
            beam.oy,
            beam.length
          );
          coneGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
          coneGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0.85)');
          coneGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          mCtx.fillStyle = coneGrad;
          mCtx.beginPath();
          mCtx.moveTo(beam.ox, beam.oy);
          mCtx.lineTo(beam.leftX, beam.leftY);
          mCtx.lineTo(beam.rightX, beam.rightY);
          mCtx.closePath();
          mCtx.fill();
        }

        // Subtle cutout around focal room prop so stage stays legible
        const focalX = state.roomId === 'vault_zero' ? 320 : state.roomId === 'echo_archive' ? 248 : 312;
        if (Number.isFinite(focalX)) {
          const focalGrad = mCtx.createRadialGradient(focalX, 190, 14, focalX, 190, 110);
          focalGrad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
          focalGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          mCtx.fillStyle = focalGrad;
          mCtx.fillRect(focalX - 112, 78, 224, 224);
        }
      } finally {
        mCtx.restore();
      }

      ctx.save();
      try {
        ctx.drawImage(maskCanvas, 0, 0, MUSEUM_W, MUSEUM_H);
      } finally {
        ctx.restore();
      }
    }
  }

  if (!beamValid) return;

  // Visible volumetric flashlight beam glaze on top
  ctx.save();
  try {
    const isUv = state.flashlightMode === 'uv';
    const flicker = reducedMotion ? 1 : 0.94 + 0.06 * Math.sin(safeTime * 11);

    ctx.beginPath();
    ctx.moveTo(beam.ox, beam.oy);
    ctx.lineTo(beam.leftX, beam.leftY);
    ctx.lineTo(beam.rightX, beam.rightY);
    ctx.closePath();
    ctx.fillStyle = isUv
      ? `rgba(168, 85, 247, ${(0.18 * flicker).toFixed(3)})`
      : `rgba(255, 232, 168, ${(0.15 * flicker).toFixed(3)})`;
    ctx.fill();

    // Inner bright core beam
    const coreSpread = beam.spread * 0.45;
    const coreLen = beam.length * 0.82;
    ctx.beginPath();
    ctx.moveTo(beam.ox, beam.oy);
    ctx.lineTo(
      beam.ox + Math.cos(beam.angle - coreSpread) * coreLen,
      beam.oy + Math.sin(beam.angle - coreSpread) * coreLen
    );
    ctx.lineTo(
      beam.ox + Math.cos(beam.angle + coreSpread) * coreLen,
      beam.oy + Math.sin(beam.angle + coreSpread) * coreLen
    );
    ctx.closePath();
    ctx.fillStyle = isUv
      ? `rgba(103, 232, 249, ${(0.14 * flicker).toFixed(3)})`
      : `rgba(254, 249, 195, ${(0.16 * flicker).toFixed(3)})`;
    ctx.fill();

    // Drifting luminous dust / crystal motes inside beam
    const moteCount = reducedMotion ? 4 : 8;
    const moteSpan = Math.max(1, beam.length - 48);
    for (let i = 0; i < moteCount; i++) {
      const dist = 34 + ((i * 27 + (reducedMotion ? 0 : safeTime * 18)) % moteSpan);
      const angOff = Math.sin(i * 2.1 + (reducedMotion ? 0 : safeTime * 1.4)) * beam.spread * 0.65;
      const mx = Math.round(beam.ox + Math.cos(beam.angle + angOff) * dist);
      const my = Math.round(beam.oy + Math.sin(beam.angle + angOff) * dist);
      rect(ctx, mx, my, 2, 2, isUv ? '#e9d5ff' : '#fef08a');
    }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Doors, Hotspot Markers, Emotes & Nameplates
// ============================================================================

function drawDoorIndicators(
  ctx: CanvasRenderingContext2D,
  doors: MuseumDoorIndicator[],
  time: number,
  reducedMotion: boolean
): void {
  const pulse = reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(time * 4);
  for (const d of doors) {
    const r = getMuseumDoorRect(d.side);
    const frameCol = d.locked
      ? '#991b1b'
      : d.highlight
        ? `rgba(250, 204, 21, ${pulse.toFixed(2)})`
        : '#38bdf8';

    // Recessed architectural portal frame
    rect(ctx, r.x + 4, r.y + 8, r.w - 8, r.h - 14, 'rgba(6, 10, 22, 0.72)');
    drawPixelFrame(ctx, r.x + 4, r.y + 8, r.w - 8, r.h - 14, 2, frameCol);

    // Direction pill tag
    const pillY = r.y + 22;
    const pillW = 54;
    const pillX = d.side === 'left' ? r.x + 4 : r.x + r.w - pillW - 4;
    rect(ctx, pillX, pillY, pillW, 18, d.locked ? '#450a0a' : '#0f172a');
    drawPixelFrame(ctx, pillX, pillY, pillW, 18, 1, frameCol);

    ctx.save();
    try {
      ctx.fillStyle = d.locked ? '#fca5a5' : d.highlight ? '#fef08a' : '#e0f2fe';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      const arrow = d.side === 'left' ? '←' : '→';
      ctx.fillText(d.locked ? '🔒 秘库' : `${arrow} ${d.label.slice(0, 4)}`, pillX + pillW / 2, pillY + 12);
    } finally {
      ctx.restore();
    }
  }
}

function drawHotspotAndTrapIndicators(
  ctx: CanvasRenderingContext2D,
  state: AmberMuseumRenderState,
  reducedMotion: boolean
): void {
  const pulse = reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(state.time * 4.5);

  for (const hs of state.hotspots) {
    if (
      !Number.isFinite(hs.x) ||
      !Number.isFinite(hs.y) ||
      !Number.isFinite(hs.w) ||
      !Number.isFinite(hs.h)
    ) {
      continue;
    }
    const r = getMuseumHotspotRect(hs);
    const isFocused = state.hoveredHotspotId === hs.id || state.nearbyHotspotId === hs.id;
    const shouldShowBox = state.showHints || isFocused || (!hs.completed && hs.kind !== 'npc');

    if (shouldShowBox) {
      const col = hs.completed
        ? 'rgba(52, 211, 153, 0.75)'
        : hs.uvEnhanced && state.flashlightMode === 'uv'
          ? `rgba(192, 132, 252, ${pulse.toFixed(2)})`
          : `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
      if (state.showHints || isFocused) {
        drawPixelFrame(ctx, r.x, r.y, r.w, r.h, isFocused ? 2 : 1, col);
      }

      // Crisp floating diamond indicator above uncompleted clue/minigame
      if (!hs.completed || isFocused) {
        const bob = reducedMotion ? 0 : Math.round(Math.sin(state.time * 4 + hs.x) * 2);
        const mx = Math.round(hs.x);
        const my = Math.max(24, r.y - 12 + bob);
        rect(ctx, mx - 4, my - 4, 8, 8, '#090d1a');
        rect(ctx, mx - 3, my - 3, 6, 6, hs.completed ? '#34d399' : hs.kind === 'minigame' ? '#38bdf8' : '#fbbf24');
        px(ctx, mx - 1, my - 1, '#ffffff');
      }
    }

    if (isFocused) {
      ctx.save();
      try {
        ctx.font = 'bold 10px sans-serif';
        const tw = Math.min(180, Math.max(64, Math.round(ctx.measureText(hs.label).width + 16)));
        const lx = Math.max(8, Math.min(MUSEUM_W - tw - 8, Math.round(hs.x - tw / 2)));
        const ly = Math.max(26, r.y - 28);
        rect(ctx, lx, ly, tw, 18, 'rgba(9, 13, 26, 0.92)');
        drawPixelFrame(ctx, lx, ly, tw, 18, 1, hs.completed ? '#34d399' : '#fbbf24');
        ctx.fillStyle = hs.completed ? '#a7f3d0' : '#fef08a';
        ctx.textAlign = 'center';
        ctx.fillText(hs.label, lx + tw / 2, ly + 12);
      } finally {
        ctx.restore();
      }
    }
  }

  // Subtle crimson hazard hover label on taboo traps
  for (const trap of state.traps) {
    if (
      !Number.isFinite(trap.x) ||
      !Number.isFinite(trap.y) ||
      !Number.isFinite(trap.w) ||
      !Number.isFinite(trap.h)
    ) {
      continue;
    }
    const r = getMuseumTrapRect(trap);
    const isFocused = state.hoveredHotspotId === `__trap_${trap.id}__`;
    if (isFocused || state.showHints) {
      drawPixelFrame(
        ctx,
        r.x,
        r.y,
        r.w,
        r.h,
        isFocused ? 2 : 1,
        `rgba(244, 63, 94, ${pulse.toFixed(2)})`
      );
      if (isFocused) {
        ctx.save();
        try {
          ctx.font = 'bold 10px sans-serif';
          const text = `⚠ ${trap.label}`;
          const tw = Math.max(76, Math.round(ctx.measureText(text).width + 14));
          const lx = Math.max(8, Math.min(MUSEUM_W - tw - 8, Math.round(trap.x - tw / 2)));
          const ly = Math.max(26, r.y - 22);
          rect(ctx, lx, ly, tw, 18, 'rgba(40, 6, 14, 0.94)');
          drawPixelFrame(ctx, lx, ly, tw, 18, 1, '#fb7185');
          ctx.fillStyle = '#fecdd3';
          ctx.textAlign = 'center';
          ctx.fillText(text, lx + tw / 2, ly + 12);
        } finally {
          ctx.restore();
        }
      }
    }
  }
}

function drawEmoteBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  emote: StoryEmoteId,
  time: number,
  reducedMotion: boolean
): void {
  if (emote === 'none' || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeTime = Number.isFinite(time) ? time : 0;
  const bob = reducedMotion ? 0 : Math.round(Math.sin(safeTime * 5) * 2);
  const bx = Math.round(x - 10);
  const by = Math.round(y + bob);
  rect(ctx, bx, by, 20, 16, '#fffbeb');
  drawPixelFrame(ctx, bx, by, 20, 16, 1, '#29170a');
  const glyph =
    emote === 'shock'
      ? '!'
      : emote === 'idea'
        ? '?'
        : emote === 'sparkle'
          ? '✦'
          : emote === 'sweat'
            ? '💧'
            : '•';
  ctx.save();
  try {
    ctx.fillStyle = emote === 'shock' ? '#dc2626' : emote === 'idea' ? '#0284c7' : '#d97706';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(glyph, bx + 10, by + 12);
  } finally {
    ctx.restore();
  }
}

function drawNameplates(ctx: CanvasRenderingContext2D, state: AmberMuseumRenderState): void {
  const tags: Array<{ x: number; y: number; text: string; active: boolean }> = [
    {
      x: state.playerX,
      y: MUSEUM_FLOOR_Y + 12,
      text: state.playerName,
      active: state.playerSpeaking,
    },
  ];
  for (const actor of state.storyActors) {
    tags.push({
      x: actor.x,
      y: actor.y + 12,
      text: actor.name,
      active: Boolean(actor.isSpeaking),
    });
  }

  ctx.save();
  try {
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    for (const tag of tags) {
      if (!Number.isFinite(tag.x) || !Number.isFinite(tag.y)) continue;
      const tw = Math.max(36, Math.round(ctx.measureText(tag.text).width + 12));
      const tx = Math.max(6, Math.min(MUSEUM_W - tw - 6, Math.round(tag.x - tw / 2)));
      const ty = Math.round(tag.y);
      rect(ctx, tx, ty, tw, 14, tag.active ? '#451a03' : 'rgba(9, 13, 26, 0.82)');
      drawPixelFrame(ctx, tx, ty, tw, 14, 1, tag.active ? '#fbbf24' : '#475569');
      ctx.fillStyle = tag.active ? '#fef08a' : '#e2e8f0';
      ctx.fillText(tag.text, tx + tw / 2, ty + 10);
    }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// HD Backdrop Live State Cue Overlay (crisp mechanical & atmospheric cues)
// ============================================================================

function drawAmberHdLiveProps(
  ctx: CanvasRenderingContext2D,
  state: AmberMuseumRenderState,
  reducedMotion: boolean
): void {
  const animT = reducedMotion ? 0 : state.time;

  if (state.roomId === 'sub_platform') {
    // Subtle blinking blast-gate indicator lamp (x=52, y=100)
    const blink = reducedMotion ? 1 : Math.sin(state.time * 3.5) > 0 ? 1 : 0.32;
    rect(ctx, 46, 97, 12, 6, '#450a0a');
    rect(ctx, 48, 98, 8, 4, blink > 0.5 ? '#ef4444' : '#991b1b');
    drawSteppedGlow(ctx, 52, 100, 18, 12, '239, 68, 68', 0.28 * blink, 2);
    // Subtle cyan crystal glint near right-front spire
    const glint = reducedMotion ? 0.22 : 0.16 + 0.1 * Math.sin(state.time * 2.6);
    drawSteppedGlow(ctx, 522, 256, 28, 20, '56, 189, 248', glint, 2);
    return;
  }

  if (state.roomId === 'crystal_foyer') {
    // Subtle amethyst & cyan crystal shimmer motes + core resonance pulse
    const pulse = reducedMotion ? 0.22 : 0.15 + 0.1 * Math.sin(state.time * 2.4);
    drawSteppedGlow(ctx, 312, 184, 48, 42, '168, 85, 247', pulse, 3);
    drawSteppedGlow(ctx, 120, 206, 36, 40, '139, 92, 246', pulse * 0.85, 2);
    drawSteppedGlow(ctx, 510, 208, 36, 40, '34, 211, 238', pulse * 0.85, 2);

    const anchors = [118, 312, 510];
    for (let i = 0; i < 9; i++) {
      const anchorX = anchors[i % anchors.length]!;
      const driftY = ((i * 23 + animT * 14) % 92);
      const mx = Math.round(anchorX + Math.sin(animT * 1.6 + i * 1.9) * 24);
      const my = Math.round(248 - driftY);
      const alpha = reducedMotion ? 0.65 : 0.4 + 0.45 * Math.sin(state.time * 3.2 + i);
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(216, 180, 254, ${alpha.toFixed(2)})`
          : `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
      ctx.fillRect(mx, my, 2, 2);
    }
    return;
  }

  if (state.roomId === 'amber_gallery') {
    // Live '已封存' seal badge markers on counterfeit vitrines (A-04 & A-07)
    if (state.auditSolved) {
      for (const vxCenter of [222, 472]) {
        const bx = vxCenter - 23;
        const by = 148;
        rect(ctx, bx, by, 46, 12, 'rgba(2, 132, 199, 0.92)');
        drawPixelFrame(ctx, bx, by, 46, 12, 1, '#bae6fd');
        ctx.save();
        try {
          ctx.fillStyle = '#f0f9ff';
          ctx.font = 'bold 8px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('已封存', vxCenter, by + 9);
        } finally {
          ctx.restore();
        }
        drawSteppedGlow(ctx, vxCenter, by + 6, 28, 16, '56, 189, 248', 0.22, 2);
      }
    } else {
      // Subtle crimson mimic A-07 heartbeat pulse (x=472, y=156)
      const beat = reducedMotion
        ? 0.22
        : 0.12 + 0.18 * Math.pow(Math.max(0, Math.sin(state.time * 3.4)), 4);
      drawSteppedGlow(ctx, 472, 156, 34, 42, '239, 68, 68', beat, 3);
      rect(ctx, 478, 128, 2, 18, 'rgba(252, 165, 165, 0.72)');
      rect(ctx, 474, 146, 6, 2, 'rgba(252, 165, 165, 0.72)');
    }
    // Subtle violet UV lamp shimmer on audit desk
    drawSteppedGlow(ctx, 356, 212, 22, 14, '168, 85, 247', 0.22, 2);
    return;
  }

  if (state.roomId === 'echo_archive') {
    // Subtle live dual-sine emerald/cyan oscilloscope wave shimmer (x=206..290, y=205)
    const phase = reducedMotion ? 0 : state.time * 3.4;
    rect(ctx, 204, 186, 88, 38, 'rgba(4, 18, 28, 0.68)');
    drawPixelFrame(ctx, 204, 186, 88, 38, 1, state.sonarSolved ? '#34d399' : '#0ea5e9');
    for (let i = 0; i < 82; i += 2) {
      const wyTarget = Math.round(205 + Math.sin(i * 0.19 + phase) * 10);
      rect(ctx, 207 + i, wyTarget, 2, 2, '#fbbf24');
      const wyProbe = state.sonarSolved
        ? wyTarget
        : Math.round(205 + Math.sin(i * 0.11 + phase * 0.7 + 1.4) * 10);
      rect(ctx, 207 + i, wyProbe, 2, 2, state.sonarSolved ? '#34d399' : '#38bdf8');
    }
    drawSteppedGlow(
      ctx,
      248,
      205,
      54,
      28,
      state.sonarSolved ? '52, 211, 153' : '56, 189, 248',
      0.22,
      3
    );

    // Subtle expanding acoustic ripple over drainage grate trap (x=494, y=257)
    const ripple = reducedMotion ? 0.5 : (state.time * 0.7) % 1;
    const rAlpha = (1 - ripple) * 0.36;
    drawPixelFrame(
      ctx,
      494 - Math.round(14 + ripple * 22),
      257 - Math.round(6 + ripple * 9),
      Math.round(28 + ripple * 44),
      Math.round(12 + ripple * 18),
      1,
      `rgba(168, 85, 247, ${rAlpha.toFixed(2)})`
    );
    return;
  }

  if (state.roomId === 'vault_zero') {
    const p = Math.max(0, Math.min(1, state.purifyProgress));
    const pulse = reducedMotion ? 0.92 : 0.8 + 0.2 * Math.sin(state.time * 3.1);

    // Golden mother-amber heartbeat aura & purification radiance
    drawSteppedGlow(
      ctx,
      320,
      172,
      82 + p * 48,
      78 + p * 36,
      '251, 191, 36',
      (0.24 + p * 0.26) * pulse,
      4
    );

    // Flanking pylon harmonic pulse
    for (const pxPos of [178, 462]) {
      drawSteppedGlow(
        ctx,
        pxPos,
        180,
        24,
        54,
        p > 0.35 ? '251, 191, 36' : '56, 189, 248',
        0.18 * pulse,
        2
      );
    }

    // Floating golden amber dust motes rising around the monolith
    for (let i = 0; i < 8; i++) {
      const mx = Math.round(268 + hash2d(i * 17, 5) * 104 + Math.sin(animT * 1.5 + i) * 6);
      const my = Math.round(236 - ((i * 21 + animT * (14 + p * 16)) % 136));
      rect(ctx, mx, my, 2, 2, p > 0.4 ? '#fef9c3' : '#fde047');
    }

    if (p > 0.02) {
      ctx.fillStyle = `rgba(254, 243, 199, ${(p * 0.18).toFixed(3)})`;
      ctx.fillRect(0, 0, MUSEUM_W, MUSEUM_H);
    }
  }
}

// ============================================================================
// Main Room Render Entrypoint
// ============================================================================

export function renderAmberMuseumRoom(
  ctx: CanvasRenderingContext2D,
  rawState: AmberMuseumRenderState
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
  if (!amberPreloaded) {
    amberPreloaded = true;
    preloadHdScenes(Object.values(AMBER_HD_SCENE_IDS));
  }
  const safeTime = Number.isFinite(rawState.time) ? rawState.time : 0;
  const safePlayerX = Number.isFinite(rawState.playerX) ? rawState.playerX : MUSEUM_W / 2;
  const safePlayerHopY = Number.isFinite(rawState.playerHopY) ? rawState.playerHopY : 0;
  const safePurifyProgress = Number.isFinite(rawState.purifyProgress)
    ? Math.max(0, Math.min(1, rawState.purifyProgress))
    : 0;
  const safeWalkTargetX =
    rawState.walkTargetX !== null && Number.isFinite(rawState.walkTargetX)
      ? rawState.walkTargetX
      : null;
  const safeAimX =
    rawState.aimX !== null && Number.isFinite(rawState.aimX) ? rawState.aimX : null;
  const safeAimY =
    rawState.aimY !== null && Number.isFinite(rawState.aimY) ? rawState.aimY : null;
  const safeActors = rawState.storyActors
    .filter((actor) => Number.isFinite(actor.x) && Number.isFinite(actor.y))
    .map((actor) =>
      Number.isFinite(actor.hopOffset) ? actor : { ...actor, hopOffset: 0 }
    );
  const state: AmberMuseumRenderState = {
    ...rawState,
    time: safeTime,
    playerX: safePlayerX,
    playerHopY: safePlayerHopY,
    purifyProgress: safePurifyProgress,
    walkTargetX: safeWalkTargetX,
    aimX: safeAimX,
    aimY: safeAimY,
    storyActors: safeActors,
  };
  const reducedMotion = isPixelcoreReducedMotion();
  const timeMs = Math.round(state.time * 1000);

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    // Render into logical 640×360 space (canvas backing store is 1280×720 -> crisp 2× pixel art)
    if (ctx.canvas) {
      const scaleX = ctx.canvas.width / MUSEUM_W;
      const scaleY = ctx.canvas.height / MUSEUM_H;
      if (Number.isFinite(scaleX) && Number.isFinite(scaleY) && scaleX > 0 && scaleY > 0) {
        ctx.scale(scaleX, scaleY);
      }
    }

    // 1. Paint current room environment (HD 1280×720 backdrop + live state cues, procedural fallback while loading)
    const drewHd = drawHdInstanceBackdrop(ctx, AMBER_HD_SCENE_IDS[state.roomId], MUSEUM_W, MUSEUM_H, {
      darkenAlpha: 0.14,
      dawnProgress: state.roomId === 'vault_zero' ? state.purifyProgress : 0,
    });
    if (drewHd) {
      drawAmberHdLiveProps(ctx, state, reducedMotion);
    } else {
      switch (state.roomId) {
        case 'sub_platform':
          drawSubPlatformRoom(ctx, state.time, reducedMotion);
          break;
        case 'crystal_foyer':
          drawCrystalFoyerRoom(ctx, state.time, reducedMotion);
          break;
        case 'amber_gallery':
          drawAmberGalleryRoom(ctx, state.time, state.auditSolved, reducedMotion);
          break;
        case 'echo_archive':
          drawEchoArchiveRoom(ctx, state.time, state.sonarSolved, reducedMotion);
          break;
        case 'vault_zero':
          drawVaultZeroRoom(ctx, state.time, state.purifyProgress, reducedMotion);
          break;
      }
    }

    // 2. Left/Right Door Portals
    drawDoorIndicators(ctx, state.doors, state.time, reducedMotion);

    // 3. Walk-target floor chevron when player clicks floor
    if (state.walkTargetX !== null) {
      const wx = Math.round(state.walkTargetX);
      const wy = MUSEUM_FLOOR_Y + 2;
      const pulse = reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(state.time * 8);
      drawPixelFrame(
        ctx,
        wx - 8,
        wy - 3,
        16,
        6,
        1,
        `rgba(56, 189, 248, ${pulse.toFixed(2)})`
      );
    }

    // 4. Depth-sorted Cast & Player sprites
    const entities: Array<
      | { kind: 'actor'; y: number; order: number; actor: StoryRenderActor }
      | { kind: 'player'; y: number; order: number }
    > = state.storyActors.map((actor, idx) => ({
      kind: 'actor',
      y: actor.y,
      order: idx,
      actor,
    }));
    entities.push({ kind: 'player', y: MUSEUM_FLOOR_Y, order: 100 });
    entities.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.order - b.order));

    for (const ent of entities) {
      if (ent.kind === 'actor') {
        const actor = ent.actor;
        const spriteKey = resolveCastSpriteId(actor.id);
        const hsId = `hs_talk_${actor.id}`;
        const highlight =
          state.hoveredHotspotId === hsId || state.nearbyHotspotId === hsId;
        if (spriteKey === 'custom_penguin') {
          drawPenguinCastSprite(
            ctx,
            actor.x,
            actor.y - actor.hopOffset,
            actor.facing,
            timeMs,
            Boolean(actor.isSpeaking),
            highlight
          );
        } else {
          drawMysteryCastSprite(ctx, spriteKey, actor.x, actor.y - actor.hopOffset, {
            facing: actor.facing,
            scale: 1.5,
            timeMs,
            speaking: Boolean(actor.isSpeaking),
            highlight,
            bobPhase: ent.order * 1.17,
          });
        }
      } else {
        if (state.playerSpeaking) {
          drawSteppedGlow(
            ctx,
            state.playerX,
            MUSEUM_FLOOR_Y + 1,
            22,
            7,
            '251, 191, 36',
            0.36,
            3
          );
        }
        ctx.save();
        try {
          ctx.translate(
            Math.round(state.playerX),
            Math.round(MUSEUM_FLOOR_Y - state.playerHopY)
          );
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

        // Held dual-mode flashlight prop in player hand
        const dir = state.facing === 'right' ? 1 : -1;
        const fx = Math.round(state.playerX + dir * 11);
        const fy = Math.round(MUSEUM_FLOOR_Y - state.playerHopY - 31);
        rect(ctx, fx - 3, fy - 2, 7, 4, '#334155');
        rect(
          ctx,
          dir > 0 ? fx + 3 : fx - 4,
          fy - 2,
          2,
          4,
          state.flashlightMode === 'uv' ? '#c084fc' : '#fef08a'
        );
      }
    }

    // 5. Live Interactive Flashlight Beam + UV Hidden Secrets
    const beam = computeFlashlightGeometry(state);
    renderUvHiddenSecrets(ctx, state, beam, reducedMotion);
    renderDarknessAndFlashlight(ctx, state, beam, reducedMotion);

    // 6. Stage Cue Rim Tint (UV reveal pulse / echo dread / vault unseal)
    if (state.stageCue === 'echo_dread') {
      drawPixelFrame(ctx, 0, 0, MUSEUM_W, MUSEUM_H, 6, 'rgba(225, 29, 72, 0.28)');
    } else if (state.stageCue === 'vault_unseal' || state.stageCue === 'resonance_clear') {
      drawPixelFrame(ctx, 0, 0, MUSEUM_W, MUSEUM_H, 4, 'rgba(251, 191, 36, 0.34)');
    }

    // 7. Interactive Hotspot & Trap Highlights
    drawHotspotAndTrapIndicators(ctx, state, reducedMotion);

    // 8. Emote Bubbles & Compact Nameplates
    for (const actor of state.storyActors) {
      if (actor.emote && actor.emote !== 'none') {
        drawEmoteBubble(
          ctx,
          actor.x,
          Math.max(18, actor.y - actor.hopOffset - 88),
          actor.emote,
          state.time,
          reducedMotion
        );
      }
    }
    drawNameplates(ctx, state);
  } finally {
    ctx.restore();
  }
}
