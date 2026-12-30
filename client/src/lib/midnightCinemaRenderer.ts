/**
 * 《午夜加映：胶片第 13 排》 640×360 Crisp Pixel-Art Canvas 2D Renderer
 *
 * Canvas 2D Fortress Guarantees:
 *  - Zero blur filters or canvas shadow effects anywhere.
 *  - Zero stroke-rect calls (all outlines use 4 integer-snapped fillRect edges).
 *  - Every drawImage guarded against 0x0 dimensions.
 *  - Every ctx.save() / ctx.restore() strictly paired inside try / finally.
 *  - Respects `isPixelcoreReducedMotion()` for flicker, dust motes & animations.
 *  - Exports `disposeMidnightCinemaRendererCaches()` for deterministic cleanup on unmount.
 */

import type { CharacterConfig } from './character';
import { drawWorldCharacter } from './pixelRenderer';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';
import {
  drawHdInstanceBackdrop,
  preloadHdScenes,
  type HdSceneId,
} from './hdSceneBackdrop';
import type {
  CinemaCastDef,
  CinemaFilterId,
  CinemaRoomId,
} from './midnightCinemaScript';

export const CINEMA_W = 640;
export const CINEMA_H = 360;
export const CINEMA_FLOOR_Y = 278;

const CINEMA_HD_SCENE_IDS: Record<CinemaRoomId, HdSceneId> = {
  velvet_lobby: 'inst_cinema_velvet_lobby',
  auditorium_13: 'inst_cinema_auditorium_13',
  projection_booth: 'inst_cinema_projection_booth',
  darkroom_splice: 'inst_cinema_darkroom_splice',
  silver_backstage: 'inst_cinema_silver_backstage',
};

let cinemaPreloaded = false;

export interface CinemaHitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CinemaRenderActor {
  id: string;
  name: string;
  roleTitle: string;
  spriteRole: CinemaCastDef['spriteRole'];
  x: number;
  y: number;
  facing: 'left' | 'right';
  visible: boolean;
  speaking: boolean;
  hopOffset: number;
  emote?: string;
}

export interface CinemaRenderHotspot {
  id: string;
  kind: 'clue' | 'suspect' | 'taboo';
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  requiredFilter?: CinemaFilterId;
  completed: boolean;
}

export interface CinemaDoorIndicator {
  side: 'left' | 'right';
  label: string;
  locked?: boolean;
  highlight?: boolean;
}

export interface CinemaRenderState {
  roomId: CinemaRoomId;
  filterId: CinemaFilterId;
  timeSec: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  character: CharacterConfig;
  actors: CinemaRenderActor[];
  hotspots: CinemaRenderHotspot[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  doors: CinemaDoorIndicator[];
  reelSpliceDone: boolean;
  prismSyncDone: boolean;
  backstageUnlocked: boolean;
  finaleProgress: number; // 0..1 golden curtain finale animation
  showHints: boolean;
  recommendedDoorSide: 'left' | 'right' | null;
  recommendedHotspotId: string | null;
  filterFlashAlpha: number; // Brief 0..1 transition shutter pulse when switching filters
}

// ============================================================================
// Offscreen Sprite Cache + Deterministic Disposal
// ============================================================================

const castSpriteCache = new Map<string, HTMLCanvasElement>();

export function disposeMidnightCinemaRendererCaches(): void {
  castSpriteCache.forEach((canvas) => {
    canvas.width = 0;
    canvas.height = 0;
  });
  castSpriteCache.clear();
}

// ============================================================================
// Geometry & Hit-Testing Helpers
// ============================================================================

export function hitTestCinemaRect(
  pt: { x: number; y: number },
  r: CinemaHitRect,
  pad = 8
): boolean {
  return (
    pt.x >= r.x - pad &&
    pt.x <= r.x + r.w + pad &&
    pt.y >= r.y - pad &&
    pt.y <= r.y + r.h + pad
  );
}

export function getCinemaDoorRect(side: 'left' | 'right'): CinemaHitRect {
  return side === 'left'
    ? { x: 10, y: 128, w: 62, h: 162 }
    : { x: CINEMA_W - 72, y: 128, w: 62, h: 162 };
}

// ============================================================================
// Primitive Pixel Helpers (Integer-Snapped, ZERO stroke-rect, ZERO blur)
// ============================================================================

function fillBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) {
    return;
  }
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), rw, rh);
}

function drawPixelBorder(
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

function fillPixelEllipse(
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
    !Number.isFinite(ry)
  ) {
    return;
  }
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

function safeDrawImage(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement | null | undefined,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  if (
    !src ||
    src.width <= 0 ||
    src.height <= 0 ||
    !Number.isFinite(dx) ||
    !Number.isFinite(dy) ||
    !Number.isFinite(dw) ||
    !Number.isFinite(dh) ||
    dw <= 0 ||
    dh <= 0
  ) {
    return;
  }
  ctx.drawImage(src, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
}

// ============================================================================
// Filter Palette Themes (Instant Visual Transformation Across All 3 Filters!)
// ============================================================================

interface FilterPalette {
  wallDark: string;
  wallMid: string;
  wallStripe: string;
  wainscot: string;
  wainscotHi: string;
  floorDark: string;
  floorMid: string;
  floorAccent: string;
  curtainDark: string;
  curtainMid: string;
  curtainHi: string;
  brass: string;
  brassHi: string;
  lampGlow: string;
  accent: string;
  ink: string;
}

const FILTER_PALETTES: Readonly<Record<CinemaFilterId, FilterPalette>> = {
  silent_bw: {
    wallDark: '#16171a',
    wallMid: '#24262b',
    wallStripe: '#2e3138',
    wainscot: '#1c1e22',
    wainscotHi: '#4a4e57',
    floorDark: '#141518',
    floorMid: '#222429',
    floorAccent: '#3f434c',
    curtainDark: '#1a1c20',
    curtainMid: '#31343b',
    curtainHi: '#5a5f6b',
    brass: '#9ca3af',
    brassHi: '#e5e7eb',
    lampGlow: 'rgba(241, 245, 249, 0.24)',
    accent: '#f8fafc',
    ink: '#09090b',
  },
  retro_arcade: {
    wallDark: '#0e0722',
    wallMid: '#1a0e3b',
    wallStripe: '#271454',
    wainscot: '#130b2e',
    wainscotHi: '#06b6d4',
    floorDark: '#090518',
    floorMid: '#140b2e',
    floorAccent: '#ec4899',
    curtainDark: '#2a0938',
    curtainMid: '#6b126d',
    curtainHi: '#e879f9',
    brass: '#22d3ee',
    brassHi: '#a5f3fc',
    lampGlow: 'rgba(56, 189, 248, 0.22)',
    accent: '#38bdf8',
    ink: '#070312',
  },
  storybook: {
    wallDark: '#2e161b',
    wallMid: '#4c1d24',
    wallStripe: '#63252f',
    wainscot: '#3a1f16',
    wainscotHi: '#d99a4e',
    floorDark: '#2a1514',
    floorMid: '#43211d',
    floorAccent: '#d97706',
    curtainDark: '#5b1322',
    curtainMid: '#8f1d32',
    curtainHi: '#d94c57',
    brass: '#eab308',
    brassHi: '#fef08a',
    lampGlow: 'rgba(251, 191, 36, 0.24)',
    accent: '#fbbf24',
    ink: '#1e0c0d',
  },
};

// ============================================================================
// Bespoke Cinema Cast Pixel Sprites (36×48 Native -> Drawn Crisp at 1.5x)
// ============================================================================

function buildCastSprite(
  role: CinemaCastDef['spriteRole'],
  frame: 0 | 1
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${role}_${frame}`;
  const cached = castSpriteCache.get(key);
  if (cached && cached.width > 0 && cached.height > 0) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 36;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  const bob = frame === 1 ? -1 : 0;

  const p = (x: number, y: number, w: number, h: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y + bob, w, h);
  };

  if (role === 'xiaoxia_shiba') {
    // 爆米花柴犬·小夏: warm golden shiba + red/white striped cinema concession apron + popcorn box
    // Tail
    p(6, 30, 5, 4, '#d97706');
    p(5, 28, 4, 3, '#fbbf24');
    // Ears
    p(10, 6, 4, 6, '#b45309');
    p(11, 8, 2, 3, '#fef3c7');
    p(22, 6, 4, 6, '#b45309');
    p(23, 8, 2, 3, '#fef3c7');
    // Head
    p(10, 10, 16, 12, '#f59e0b');
    p(9, 13, 18, 8, '#f59e0b');
    // Cream cheeks & muzzle
    p(10, 16, 16, 6, '#fef3c7');
    p(13, 15, 10, 6, '#fffbeb');
    // Eyes & smile
    p(13, 14, 2, 2, '#1c1917');
    p(21, 14, 2, 2, '#1c1917');
    p(13, 14, 1, 1, '#ffffff');
    p(21, 14, 1, 1, '#ffffff');
    p(17, 17, 2, 1, '#1c1917');
    p(16, 19, 4, 1, '#9f1239');
    // Torso & red-white striped concession apron
    p(11, 22, 14, 15, '#ffffff');
    p(13, 22, 2, 15, '#dc2626');
    p(17, 22, 2, 15, '#dc2626');
    p(21, 22, 2, 15, '#dc2626');
    p(11, 22, 14, 2, '#991b1b'); // collar band
    // Popcorn bucket held on right
    p(25, 25, 6, 7, '#dc2626');
    p(27, 25, 2, 7, '#ffffff');
    p(25, 23, 6, 2, '#fef08a');
    p(26, 22, 4, 2, '#fde047');
    // Legs
    p(12, 37, 4, 8, '#d97706');
    p(20, 37, 4, 8, '#d97706');
    p(11, 44, 5, 2, '#78350f');
    p(20, 44, 5, 2, '#78350f');
  } else if (role === 'mozhu_panda') {
    // 领座员·墨竹 (Blue Panda Usher — velvet usher cap + gold-braided uniform + brass flashlight)
    // Round blue-slate panda ears
    p(9, 7, 5, 5, '#1d4ed8');
    p(22, 7, 5, 5, '#1d4ed8');
    // Crimson velvet usher cap with gold trim
    p(12, 4, 12, 5, '#991b1b');
    p(11, 8, 14, 2, '#facc15');
    // Ivory panda head with iconic blue eye patches
    p(10, 10, 16, 12, '#f1f5f9');
    p(9, 12, 18, 9, '#e2e8f0');
    p(11, 13, 5, 4, '#1e3a8a');
    p(20, 13, 5, 4, '#1e3a8a');
    p(13, 14, 2, 2, '#0f172a');
    p(21, 14, 2, 2, '#0f172a');
    p(13, 14, 1, 1, '#93c5fd');
    p(21, 14, 1, 1, '#93c5fd');
    p(17, 17, 2, 1, '#1e3a8a');
    // Velvet crimson usher jacket with gold buttons
    p(10, 22, 16, 15, '#7f1d1d');
    p(10, 22, 3, 12, '#1d4ed8'); // blue panda shoulders
    p(23, 22, 3, 12, '#1d4ed8');
    p(17, 23, 2, 13, '#facc15'); // gold brass placket
    p(13, 26, 2, 1, '#fde047');
    p(21, 26, 2, 1, '#fde047');
    // Brass usher flashlight in hand
    p(26, 27, 5, 3, '#eab308');
    p(30, 26, 2, 5, '#fef08a');
    // Legs
    p(12, 37, 4, 8, '#1e3a8a');
    p(20, 37, 4, 8, '#1e3a8a');
    p(11, 44, 5, 2, '#0f172a');
    p(20, 44, 5, 2, '#0f172a');
  } else if (role === 'ali_fox') {
    // 胶片剪辑狐·阿狸: russet-snow artisan fox + jeweler loupe + 35mm film strip scarf
    // Fluffy tail
    p(4, 29, 7, 6, '#ea580c');
    p(3, 28, 4, 4, '#fff7ed');
    // Tall fox ears
    p(10, 4, 4, 7, '#c2410c');
    p(11, 6, 2, 4, '#fed7aa');
    p(22, 4, 4, 7, '#c2410c');
    p(23, 6, 2, 4, '#fed7aa');
    // Head
    p(10, 10, 16, 12, '#ea580c');
    p(9, 13, 18, 8, '#f97316');
    p(10, 16, 16, 6, '#fff7ed');
    // Editing loupe headband on forehead
    p(10, 11, 16, 2, '#334155');
    p(19, 10, 4, 4, '#94a3b8');
    p(20, 11, 2, 2, '#38bdf8');
    // Eyes
    p(13, 15, 2, 2, '#1c1917');
    p(21, 15, 2, 2, '#1c1917');
    p(13, 15, 1, 1, '#ffffff');
    p(21, 15, 1, 1, '#ffffff');
    p(17, 18, 2, 1, '#1c1917');
    // Darkroom charcoal smock + draped 35mm film strip scarf
    p(11, 22, 14, 15, '#1e293b');
    p(12, 22, 12, 3, '#0f172a');
    p(13, 23, 2, 1, '#fbbf24');
    p(17, 23, 2, 1, '#38bdf8');
    p(21, 23, 2, 1, '#f472b6');
    p(20, 25, 4, 11, '#0f172a');
    p(21, 26, 2, 2, '#fde047');
    p(21, 30, 2, 2, '#38bdf8');
    p(21, 34, 2, 2, '#fb7185');
    // Legs
    p(12, 37, 4, 8, '#334155');
    p(20, 37, 4, 8, '#334155');
    p(11, 44, 5, 2, '#0f172a');
    p(20, 44, 5, 2, '#0f172a');
  } else {
    // 默片先生 (老黑猫放映员): sleek elder black cat + brass monocle + crimson bow-tie + film reel
    // Curled black cat tail
    p(5, 31, 6, 3, '#18181b');
    p(4, 27, 3, 5, '#18181b');
    // Pointed black cat ears
    p(10, 5, 4, 6, '#18181b');
    p(11, 7, 2, 3, '#52525b');
    p(22, 5, 4, 6, '#18181b');
    p(23, 7, 2, 3, '#52525b');
    // Head
    p(10, 10, 16, 12, '#18181b');
    p(9, 12, 18, 9, '#27272a');
    // Silver elder whiskers
    p(7, 17, 3, 1, '#d4d4d8');
    p(26, 17, 3, 1, '#d4d4d8');
    // Golden eyes + brass monocle on right eye
    p(13, 14, 2, 2, '#fde047');
    p(20, 13, 5, 5, '#eab308');
    p(21, 14, 3, 3, '#fef9c3');
    p(22, 15, 1, 1, '#18181b');
    // Projectionist vest, white collar & crimson bow-tie
    p(11, 22, 14, 15, '#27272a');
    p(14, 22, 8, 5, '#f8fafc');
    p(15, 23, 6, 2, '#dc2626');
    p(17, 23, 2, 2, '#fbbf24');
    // Miniature silver film reel in paw
    p(25, 26, 7, 7, '#94a3b8');
    p(27, 28, 3, 3, '#18181b');
    p(28, 29, 1, 1, '#fde047');
    // Legs
    p(12, 37, 4, 8, '#18181b');
    p(20, 37, 4, 8, '#18181b');
    p(11, 44, 5, 2, '#3f3f46');
    p(20, 44, 5, 2, '#3f3f46');
  }

  // Crisp 1px dark outline post-pass
  const out = document.createElement('canvas');
  out.width = 36;
  out.height = 48;
  const oCtx = out.getContext('2d');
  if (!oCtx) {
    out.width = 0;
    out.height = 0;
    castSpriteCache.set(key, canvas);
    return canvas;
  }
  try {
    const srcData = ctx.getImageData(0, 0, 36, 48).data;
    const dst = oCtx.createImageData(36, 48);
    const d = dst.data;
    const opaque = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < 36 && y < 48 && (srcData[(y * 36 + x) * 4 + 3] ?? 0) > 128;
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 36; x++) {
        const i = (y * 36 + x) * 4;
        if (opaque(x, y)) {
          d[i] = srcData[i]!;
          d[i + 1] = srcData[i + 1]!;
          d[i + 2] = srcData[i + 2]!;
          d[i + 3] = srcData[i + 3]!;
        } else if (
          opaque(x - 1, y) ||
          opaque(x + 1, y) ||
          opaque(x, y - 1) ||
          opaque(x, y + 1)
        ) {
          d[i] = 20;
          d[i + 1] = 12;
          d[i + 2] = 16;
          d[i + 3] = 255;
        }
      }
    }
    oCtx.putImageData(dst, 0, 0);
    canvas.width = 0;
    canvas.height = 0;
    castSpriteCache.set(key, out);
    return out;
  } catch {
    out.width = 0;
    out.height = 0;
    castSpriteCache.set(key, canvas);
    return canvas;
  }
}

// ============================================================================
// Shared Architectural Shell & Doors
// ============================================================================

function drawBaseCinemaShell(
  ctx: CanvasRenderingContext2D,
  pal: FilterPalette,
  filterId: CinemaFilterId
): void {
  // Ceiling cornice
  fillBox(ctx, 0, 0, CINEMA_W, 24, pal.ink);
  fillBox(ctx, 0, 22, CINEMA_W, 6, pal.brass);
  fillBox(ctx, 0, 22, CINEMA_W, 2, pal.brassHi);

  // Striped velvet / wallpaper upper walls
  fillBox(ctx, 0, 28, CINEMA_W, 186, pal.wallDark);
  for (let x = 0; x < CINEMA_W; x += 24) {
    fillBox(ctx, x, 28, 12, 186, pal.wallMid);
    fillBox(ctx, x + 4, 28, 4, 186, pal.wallStripe);
  }

  // Wainscoting chair rail
  fillBox(ctx, 0, 214, CINEMA_W, 44, pal.wainscot);
  fillBox(ctx, 0, 214, CINEMA_W, 3, pal.wainscotHi);
  fillBox(ctx, 0, 255, CINEMA_W, 4, pal.ink);

  // Floor carpet / tiles
  fillBox(ctx, 0, 258, CINEMA_W, CINEMA_H - 258, pal.floorDark);
  if (filterId === 'retro_arcade') {
    // Glowing synthwave perspective floor grid!
    for (let y = 264; y < CINEMA_H; y += 16) {
      fillBox(ctx, 0, y, CINEMA_W, 2, 'rgba(236, 72, 153, 0.32)');
    }
    for (let i = -6; i <= 6; i++) {
      const topX = CINEMA_W / 2 + i * 44;
      const botX = CINEMA_W / 2 + i * 96;
      const steps = 16;
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const px = Math.round(topX + (botX - topX) * t);
        const py = Math.round(258 + (CINEMA_H - 258) * t);
        fillBox(ctx, px, py, 2, 7, 'rgba(34, 211, 238, 0.28)');
      }
    }
  } else {
    // Retro diamond carpet runner
    for (let y = 262; y < CINEMA_H; y += 20) {
      for (let x = ((y / 20) % 2) * 24; x < CINEMA_W; x += 48) {
        fillBox(ctx, x, y, 22, 12, pal.floorMid);
        fillBox(ctx, x + 7, y + 4, 8, 4, pal.floorAccent);
      }
    }
  }
  // Wall-floor grounding occlusion seam
  fillBox(ctx, 0, 258, CINEMA_W, 4, 'rgba(8, 6, 14, 0.55)');
}

function drawCinemaDoors(
  ctx: CanvasRenderingContext2D,
  doors: CinemaDoorIndicator[],
  pal: FilterPalette,
  timeSec: number,
  reducedMotion: boolean,
  recommendedSide: 'left' | 'right' | null
): void {
  const pulse = reducedMotion ? 0.65 : 0.45 + 0.55 * Math.sin(timeSec * 4.5);
  for (const door of doors) {
    const r = getCinemaDoorRect(door.side);
    // Archway surround
    fillBox(ctx, r.x - 4, r.y - 6, r.w + 8, r.h + 6, pal.ink);
    fillBox(ctx, r.x - 2, r.y - 4, r.w + 4, r.h + 4, pal.brass);
    fillBox(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 2, door.locked ? '#1e1b24' : pal.curtainDark);
    // Velvet drapery folds
    if (!door.locked) {
      fillBox(ctx, r.x + 6, r.y + 4, 12, r.h - 6, pal.curtainMid);
      fillBox(ctx, r.x + r.w - 18, r.y + 4, 12, r.h - 6, pal.curtainMid);
      fillBox(ctx, r.x + 10, r.y + 4, 4, r.h - 6, pal.curtainHi);
    } else {
      // Brass padlock seal
      fillBox(ctx, r.x + 22, r.y + 72, 18, 16, '#eab308');
      drawPixelBorder(ctx, r.x + 25, r.y + 62, 12, 12, '#fde047', 2);
      fillBox(ctx, r.x + 29, r.y + 78, 4, 6, '#18181b');
    }

    // Highlight glow for recommended exit or newly unlocked backstage
    if ((door.highlight || recommendedSide === door.side) && !door.locked) {
      const borderCol = pulse > 0.55 ? '#fde047' : '#f59e0b';
      drawPixelBorder(ctx, r.x - 3, r.y - 5, r.w + 6, r.h + 5, borderCol, 2);
    }

    // Overhead exit plaque
    const plaqueW = Math.min(118, Math.max(76, door.label.length * 10 + 18));
    const plaqueX = door.side === 'left' ? 8 : CINEMA_W - plaqueW - 8;
    const plaqueY = r.y - 26;
    fillBox(ctx, plaqueX, plaqueY, plaqueW, 18, '#140c14');
    drawPixelBorder(
      ctx,
      plaqueX,
      plaqueY,
      plaqueW,
      18,
      door.locked ? '#64748b' : recommendedSide === door.side ? '#fde047' : pal.brass,
      2
    );
    ctx.fillStyle = door.locked ? '#94a3b8' : '#fef3c7';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const prefix = door.side === 'left' ? '← ' : '';
    const suffix = door.side === 'right' ? ' →' : '';
    ctx.fillText(
      door.locked ? '🔒 银幕后台' : `${prefix}${door.label}${suffix}`,
      Math.round(plaqueX + plaqueW / 2),
      plaqueY + 9
    );
  }
}

// ============================================================================
// 5 Distinct Handcrafted Cinema Rooms
// ============================================================================

function drawVelvetLobbyRoom(
  ctx: CanvasRenderingContext2D,
  pal: FilterPalette,
  state: CinemaRenderState,
  reducedMotion: boolean
): void {
  const { filterId, timeSec } = state;

  // Overhead Art Deco Cinema Marquee ("MIDNIGHT 13-13")
  fillBox(ctx, 148, 36, 344, 48, pal.ink);
  fillBox(ctx, 154, 42, 332, 36, filterId === 'retro_arcade' ? '#1e103d' : '#fffbeb');
  drawPixelBorder(ctx, 150, 38, 340, 44, pal.brass, 2);

  // Chasing marquee bulbs
  const phase = reducedMotion ? 0 : Math.floor(timeSec * 4) % 2;
  for (let bx = 158; bx <= 478; bx += 16) {
    const lit = (Math.floor(bx / 16) + phase) % 2 === 0;
    const col =
      filterId === 'retro_arcade'
        ? lit
          ? '#f472b6'
          : '#22d3ee'
        : lit
          ? '#fde047'
          : '#a16207';
    fillBox(ctx, bx, 38, 4, 4, col);
    fillBox(ctx, bx, 78, 4, 4, col);
  }
  ctx.fillStyle = filterId === 'retro_arcade' ? '#67e8f9' : '#2a0c12';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ MIDNIGHT CINEMA · ROW 13 ★', 320, 60);

  // Left Movie Poster Frame (1928 Silent Film)
  fillBox(ctx, 114, 108, 66, 92, pal.ink);
  fillBox(ctx, 118, 112, 58, 84, filterId === 'silent_bw' ? '#e2e8f0' : '#334155');
  drawPixelBorder(ctx, 116, 110, 62, 88, pal.brass, 2);
  fillPixelEllipse(ctx, 147, 144, 16, 16, '#0f172a');
  fillBox(ctx, 133, 166, 28, 16, '#1e293b');

  // Center Brass Ticket Booth Kiosk (Clue 1: hs_torn_ticket at 288, 212)
  fillBox(ctx, 224, 116, 134, 144, pal.ink);
  fillBox(ctx, 228, 120, 126, 138, pal.curtainDark);
  drawPixelBorder(ctx, 226, 118, 130, 140, pal.brass, 2);
  // Glass window
  fillBox(ctx, 240, 136, 102, 74, filterId === 'silent_bw' ? '#cbd5e1' : '#1e293b');
  drawPixelBorder(ctx, 240, 136, 102, 74, pal.brassHi, 2);
  // Vertical brass window bars
  for (let gx = 256; gx <= 326; gx += 14) {
    fillBox(ctx, gx, 138, 2, 70, pal.brass);
  }
  // Marble counter ledge
  fillBox(ctx, 220, 210, 142, 10, pal.brassHi);
  fillBox(ctx, 220, 218, 142, 4, pal.brass);

  // Filter-specific Secret Reveal on Ticket Window!
  if (filterId === 'silent_bw') {
    // Crisp silver-gelatin torn ticket & 00:13 intertitle stamp!
    fillBox(ctx, 258, 152, 66, 42, '#09090b');
    drawPixelBorder(ctx, 260, 154, 62, 38, '#f8fafc', 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('13-13', 291, 168);
    ctx.font = 'bold 9px monospace';
    ctx.fillText('00:13', 291, 182);
  } else {
    // Faint shimmer ghost hinting silent_bw filter
    fillBox(ctx, 272, 164, 38, 18, 'rgba(226, 232, 240, 0.18)');
  }

  // Right Popcorn Concession Stand (near 小夏)
  fillBox(ctx, 412, 158, 92, 102, pal.ink);
  fillBox(ctx, 416, 162, 84, 52, '#fef9c3');
  drawPixelBorder(ctx, 416, 162, 84, 52, pal.brass, 2);
  // Golden popcorn mound inside glass
  for (let px = 424; px < 490; px += 8) {
    fillBox(ctx, px, 198, 6, 12, '#facc15');
    fillBox(ctx, px + 2, 194, 4, 6, '#fef08a');
  }
  // Striped red/cream stand base
  for (let sx = 416; sx < 500; sx += 12) {
    fillBox(ctx, sx, 214, 6, 44, '#dc2626');
    fillBox(ctx, sx + 6, 214, 6, 44, '#fef3c7');
  }
  drawPixelBorder(ctx, 414, 214, 88, 46, pal.brass, 2);
}

function drawAuditorium13Room(
  ctx: CanvasRenderingContext2D,
  pal: FilterPalette,
  state: CinemaRenderState,
  reducedMotion: boolean
): void {
  const { filterId, timeSec } = state;

  // Giant Silver Screen Frame on upper wall
  fillBox(ctx, 134, 38, 372, 156, pal.ink);
  drawPixelBorder(ctx, 136, 40, 368, 152, pal.brass, 3);

  // Side Velvet Stage Curtains framing the silver screen
  for (let cx = 140; cx < 184; cx += 11) {
    fillBox(ctx, cx, 44, 9, 144, pal.curtainMid);
    fillBox(ctx, cx + 2, 44, 3, 144, pal.curtainHi);
  }
  for (let cx = 456; cx < 500; cx += 11) {
    fillBox(ctx, cx, 44, 9, 144, pal.curtainMid);
    fillBox(ctx, cx + 2, 44, 3, 144, pal.curtainHi);
  }

  // Screen Content — Transforms LIVE with Active Filter!
  const sx = 186;
  const sy = 48;
  const sw = 268;
  const sh = 136;
  if (filterId === 'silent_bw') {
    fillBox(ctx, sx, sy, sw, sh, '#e2e8f0');
    fillBox(ctx, sx + 8, sy + 8, sw - 16, sh - 16, '#18181b');
    drawPixelBorder(ctx, sx + 14, sy + 14, sw - 28, sh - 28, '#f8fafc', 2);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('— ACT XIII · SILENT REEL —', 320, 96);
    ctx.font = 'bold 10px monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('"THREE FILMS SPLICED AS ONE"', 320, 122);
    // Black cat silhouette echo
    fillPixelEllipse(ctx, 320, 154, 14, 12, '#e2e8f0');
  } else if (filterId === 'retro_arcade') {
    fillBox(ctx, sx, sy, sw, sh, '#09031a');
    // Synthwave sunset & grid on screen
    fillPixelEllipse(ctx, 320, 108, 36, 32, '#f43f5e');
    fillBox(ctx, 282, 108, 76, 4, '#09031a');
    fillBox(ctx, 282, 118, 76, 5, '#09031a');
    fillBox(ctx, 282, 128, 76, 6, '#09031a');
    fillBox(ctx, sx, 134, sw, 50, '#1e103d');
    for (let gy = 140; gy < 182; gy += 10) {
      fillBox(ctx, sx, gy, sw, 2, '#22d3ee');
    }
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('INSERT COIN · SYNC 60Hz', 320, 68);
  } else {
    // Storybook watercolor twilight castle on screen!
    fillBox(ctx, sx, sy, sw, sh, '#fde68a');
    fillBox(ctx, sx, sy, sw, 76, '#7c2d12');
    fillBox(ctx, sx, sy + 52, sw, 36, '#ea580c');
    fillBox(ctx, sx, sy + 88, sw, 48, '#451a03');
    // Painted storybook spire silhouette
    fillBox(ctx, 304, 86, 32, 54, '#291518');
    fillBox(ctx, 312, 68, 16, 20, '#291518');
    fillBox(ctx, 317, 104, 6, 12, '#fef08a');
    fillPixelEllipse(ctx, 244, 78, 14, 14, '#fef3c7');
    // Blooming golden vines along screen base (Clue 3: hs_storybook_script!)
    for (let vx = 268; vx < 394; vx += 14) {
      fillBox(ctx, vx, 174, 10, 6, '#22c55e');
      fillBox(ctx, vx + 4, 170, 5, 5, '#fde047');
    }
    fillBox(ctx, 312, 162, 58, 22, '#fffbeb');
    drawPixelBorder(ctx, 312, 162, 58, 22, '#b45309', 2);
    fillBox(ctx, 318, 168, 44, 2, '#92400e');
    fillBox(ctx, 318, 174, 34, 2, '#92400e');
  }

  // Volumetric Diagonal Projector Cone from top-left window onto screen
  ctx.save();
  try {
    ctx.fillStyle =
      filterId === 'retro_arcade'
        ? 'rgba(56, 189, 248, 0.08)'
        : filterId === 'storybook'
          ? 'rgba(253, 224, 71, 0.09)'
          : 'rgba(248, 250, 252, 0.09)';
    ctx.beginPath();
    ctx.moveTo(96, 28);
    ctx.lineTo(132, 28);
    ctx.lineTo(440, 186);
    ctx.lineTo(190, 186);
    ctx.closePath();
    ctx.fill();
  } finally {
    ctx.restore();
  }

  // Row 13 Plush Velvet Seats across back row
  const seatPositions = [118, 166, 256, 304, 352, 404];
  for (let i = 0; i < seatPositions.length; i++) {
    const x = seatPositions[i]!;
    const isTaboo13 = x === 404;
    const seatCol = isTaboo13 ? '#be123c' : pal.curtainMid;
    const seatHi = isTaboo13 ? '#fb7185' : pal.curtainHi;
    fillBox(ctx, x - 16, 220, 32, 34, pal.ink);
    fillBox(ctx, x - 14, 222, 28, 24, seatCol);
    fillBox(ctx, x - 12, 224, 24, 6, seatHi);
    fillBox(ctx, x - 16, 236, 4, 18, pal.brass);
    fillBox(ctx, x + 12, 236, 4, 18, pal.brass);

    if (isTaboo13) {
      // Eerie pulsing border on cursed Seat 13-13
      const warnPulse = reducedMotion ? 0.7 : 0.4 + 0.6 * Math.abs(Math.sin(timeSec * 3.4));
      drawPixelBorder(
        ctx,
        x - 18,
        216,
        36,
        42,
        warnPulse > 0.55 ? '#fb7185' : '#9f1239',
        2
      );
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('13-13', x, 212);
    }
  }

  // Clue 2 Reveal (retro_arcade): Neon Pixel Matrix on left aisle carpet (x=212, y=244)
  if (filterId === 'retro_arcade') {
    fillBox(ctx, 174, 224, 76, 40, 'rgba(14, 116, 144, 0.35)');
    drawPixelBorder(ctx, 174, 224, 76, 40, '#22d3ee', 2);
    for (let i = 0; i < 5; i++) {
      fillBox(ctx, 182 + i * 13, 234, 9, 14, i % 2 === 0 ? '#f472b6' : '#38bdf8');
      fillBox(ctx, 184 + i * 13, 250, 5, 4, '#fde047');
    }
  } else {
    // Dropped popcorn bucket resting on carpet
    fillBox(ctx, 200, 236, 22, 20, '#dc2626');
    fillBox(ctx, 208, 236, 6, 20, '#fef3c7');
    fillBox(ctx, 202, 232, 18, 5, '#fde047');
  }
}

function drawProjectionBoothRoom(
  ctx: CanvasRenderingContext2D,
  pal: FilterPalette,
  state: CinemaRenderState,
  reducedMotion: boolean
): void {
  const { filterId, timeSec, prismSyncDone } = state;

  // Riveted metal acoustic panels on back wall
  for (let px = 88; px < 540; px += 64) {
    fillBox(ctx, px, 44, 56, 148, pal.wallMid);
    drawPixelBorder(ctx, px, 44, 56, 148, pal.ink, 2);
    fillBox(ctx, px + 4, 48, 3, 3, pal.brass);
    fillBox(ctx, px + 49, 48, 3, 3, pal.brass);
  }

  // Projection Glass Viewing Window overlooking auditorium
  fillBox(ctx, 108, 66, 126, 78, pal.ink);
  fillBox(ctx, 114, 72, 114, 66, filterId === 'retro_arcade' ? '#1e103d' : '#1f2937');
  drawPixelBorder(ctx, 112, 70, 118, 70, pal.brass, 2);
  // Subtle glow through glass
  fillBox(ctx, 124, 84, 94, 42, pal.lampGlow);

  // Massive Dual-Reel 35mm Carbon-Arc Projector + Tri-Color Prism Bench (center x=326, y=204)
  // Cast-iron pedestal
  fillBox(ctx, 274, 198, 104, 64, '#18181b');
  drawPixelBorder(ctx, 274, 198, 104, 64, pal.brass, 2);
  // Upper & Lower Spinning 35mm Reels
  const spin = reducedMotion ? 0 : Math.floor(timeSec * 8) % 4;
  const drawReel = (cx: number, cy: number, r: number) => {
    fillPixelEllipse(ctx, cx, cy, r, r, '#475569');
    fillPixelEllipse(ctx, cx, cy, r - 4, r - 4, '#0f172a');
    fillPixelEllipse(ctx, cx, cy, 6, 6, pal.brassHi);
    const spokeOff = spin % 2 === 0 ? 0 : 4;
    fillBox(ctx, cx - r + 5, cy - 1 + spokeOff - 2, (r - 5) * 2, 2, '#94a3b8');
    fillBox(ctx, cx - 1, cy - r + 5, 2, (r - 5) * 2, '#94a3b8');
  };
  drawReel(296, 146, 26);
  drawReel(366, 146, 26);

  // Projector housing & brass optical lens barrel
  fillBox(ctx, 286, 168, 86, 36, '#334155');
  drawPixelBorder(ctx, 286, 168, 86, 36, pal.brassHi, 2);
  fillBox(ctx, 258, 178, 28, 16, pal.brass);
  fillBox(ctx, 252, 175, 8, 22, '#38bdf8');

  // Tri-Color Optical Prism Beams!
  const beamGlow = prismSyncDone || filterId === 'retro_arcade';
  if (beamGlow) {
    const wave = reducedMotion ? 0 : Math.round(Math.sin(timeSec * 5) * 3);
    fillBox(ctx, 186, 176 + (prismSyncDone ? 0 : wave), 66, 4, '#f8fafc');
    fillBox(ctx, 186, 184, 66, 4, prismSyncDone ? '#fde047' : '#22d3ee');
    fillBox(ctx, 186, 192 - (prismSyncDone ? 0 : wave), 66, 4, '#fbbf24');
    // Prism triangle crystal
    fillBox(ctx, 240, 172, 12, 28, prismSyncDone ? '#fef08a' : '#a855f7');
    drawPixelBorder(ctx, 240, 172, 12, 28, '#ffffff', 2);
  }

  // Stacked Vintage Aluminum Film Canisters on right shelf
  fillBox(ctx, 444, 142, 92, 118, pal.ink);
  fillBox(ctx, 448, 146, 84, 110, '#1e293b');
  drawPixelBorder(ctx, 446, 144, 88, 114, pal.brass, 2);
  for (let row = 0; row < 3; row++) {
    const cy = 162 + row * 32;
    fillBox(ctx, 456, cy, 68, 16, row === 0 ? '#94a3b8' : row === 1 ? '#38bdf8' : '#f59e0b');
    drawPixelBorder(ctx, 456, cy, 68, 16, '#0f172a', 2);
  }
}

function drawDarkroomSpliceRoom(
  ctx: CanvasRenderingContext2D,
  pal: FilterPalette,
  state: CinemaRenderState,
  reducedMotion: boolean
): void {
  const { filterId, timeSec, reelSpliceDone } = state;

  // Overhead Ruby Safelight Lamps
  for (const lx of [170, 320, 470]) {
    fillBox(ctx, lx - 2, 26, 4, 20, pal.ink);
    fillBox(ctx, lx - 14, 46, 28, 14, '#7f1d1d');
    fillBox(ctx, lx - 10, 56, 20, 6, filterId === 'silent_bw' ? '#e2e8f0' : '#ef4444');
    fillPixelEllipse(
      ctx,
      lx,
      78,
      36,
      16,
      filterId === 'silent_bw' ? 'rgba(226, 232, 240, 0.14)' : 'rgba(239, 68, 68, 0.16)'
    );
  }

  // Hanging 35mm Drying Film Strips across upper wall
  fillBox(ctx, 96, 88, 448, 2, pal.brass);
  for (let fx = 118; fx <= 496; fx += 54) {
    const sway = reducedMotion ? 0 : Math.round(Math.sin(timeSec * 2 + fx) * 1.5);
    fillBox(ctx, fx + sway, 90, 22, 68, '#0f172a');
    for (let fy = 94; fy < 152; fy += 14) {
      fillBox(ctx, fx + 4 + sway, fy, 14, 10, filterId === 'retro_arcade' ? '#38bdf8' : '#cbd5e1');
      fillBox(ctx, fx + 1 + sway, fy + 2, 2, 4, '#475569');
      fillBox(ctx, fx + 19 + sway, fy + 2, 2, 4, '#475569');
    }
  }

  // Central Cold-Light 35mm Film Splicing Table (x=278, y=212)
  fillBox(ctx, 212, 188, 134, 72, pal.ink);
  fillBox(ctx, 216, 192, 126, 66, '#334155');
  drawPixelBorder(ctx, 214, 190, 130, 68, pal.brass, 2);
  // Illuminated Cold-Light Strip Panel
  const tableGlow = filterId === 'silent_bw' || reelSpliceDone ? '#f8fafc' : '#64748b';
  fillBox(ctx, 228, 200, 102, 24, tableGlow);
  drawPixelBorder(ctx, 228, 200, 102, 24, '#0f172a', 2);
  // 5 miniature film frames resting on the light table
  for (let i = 0; i < 5; i++) {
    fillBox(
      ctx,
      234 + i * 19,
      204,
      15,
      16,
      reelSpliceDone ? '#10b981' : filterId === 'silent_bw' ? '#18181b' : '#475569'
    );
    fillBox(ctx, 237 + i * 19, 207, 9, 10, reelSpliceDone ? '#fef08a' : '#e2e8f0');
  }

  // Right-Side Overheated Nitrate Carbon-Arc Lightbox (Taboo Trap #2: x=416, y=214)
  fillBox(ctx, 388, 182, 56, 76, '#1c1917');
  drawPixelBorder(ctx, 388, 182, 56, 76, '#f97316', 2);
  // Hazard yellow-black stripes
  for (let hx = 392; hx < 440; hx += 10) {
    fillBox(ctx, hx, 244, 6, 10, '#facc15');
  }
  // Overheating orange-red slit glow + rising sparks
  const hotPulse = reducedMotion ? 0.8 : 0.55 + 0.45 * Math.abs(Math.sin(timeSec * 6));
  fillBox(ctx, 396, 194, 40, 32, hotPulse > 0.72 ? '#fb923c' : '#dc2626');
  fillBox(ctx, 402, 200, 28, 18, '#fef08a');
  if (!reducedMotion) {
    for (let s = 0; s < 3; s++) {
      const sy = 176 - ((Math.floor(timeSec * 24 + s * 14) % 28));
      const sx = 406 + s * 10 + Math.round(Math.sin(timeSec * 5 + s) * 3);
      fillBox(ctx, sx, sy, 3, 3, s === 1 ? '#fef08a' : '#fb923c');
    }
  }
}

function drawSilverBackstageRoom(
  ctx: CanvasRenderingContext2D,
  pal: FilterPalette,
  state: CinemaRenderState,
  reducedMotion: boolean
): void {
  const { filterId, timeSec, finaleProgress } = state;

  // Theatrical Catwalk Truss & Rigged Spotlights
  fillBox(ctx, 0, 32, CINEMA_W, 10, '#18181b');
  for (let tx = 20; tx < CINEMA_W; tx += 36) {
    fillBox(ctx, tx, 32, 4, 16, '#3f3f46');
  }
  // 3 Overhead Tri-Color Spotlights
  const spotColors = ['#f8fafc', '#22d3ee', '#fbbf24'];
  const spotXs = [170, 320, 470];
  for (let i = 0; i < 3; i++) {
    const sx = spotXs[i]!;
    fillBox(ctx, sx - 10, 44, 20, 14, '#27272a');
    fillBox(ctx, sx - 6, 56, 12, 5, spotColors[i]!);
    ctx.save();
    try {
      ctx.fillStyle =
        finaleProgress > 0.1
          ? `rgba(253, 224, 71, ${(0.12 + finaleProgress * 0.16).toFixed(2)})`
          : i === 0
            ? 'rgba(248, 250, 252, 0.08)'
            : i === 1
              ? 'rgba(34, 211, 238, 0.08)'
              : 'rgba(251, 191, 36, 0.10)';
      ctx.beginPath();
      ctx.moveTo(sx - 6, 61);
      ctx.lineTo(sx + 6, 61);
      ctx.lineTo(sx + 68, 260);
      ctx.lineTo(sx - 68, 260);
      ctx.closePath();
      ctx.fill();
    } finally {
      ctx.restore();
    }
  }

  // Three Surreal Film-World Archways across Backstage Wall
  // Arch 1: Silent B&W Moon Gate
  fillBox(ctx, 118, 108, 92, 148, '#09090b');
  drawPixelBorder(ctx, 118, 108, 92, 148, '#e2e8f0', 2);
  fillPixelEllipse(ctx, 164, 148, 22, 22, '#f8fafc');
  // Arch 2: Golden Curtain Center Stage + Pull Rope (hs_silver_curtain at x=306, y=196)
  fillBox(ctx, 252, 92, 136, 168, pal.ink);
  drawPixelBorder(ctx, 252, 92, 136, 168, '#fbbf24', 3);
  const openGap = Math.round(finaleProgress * 44);
  fillBox(ctx, 256, 96, 64 - openGap, 160, '#9f1239');
  fillBox(ctx, 320 + openGap, 96, 64 - openGap, 160, '#9f1239');
  // Golden glow behind parting curtain
  if (finaleProgress > 0.02 || filterId === 'storybook') {
    fillBox(
      ctx,
      320 - Math.max(12, openGap),
      96,
      Math.max(24, openGap * 2),
      160,
      finaleProgress > 0.2 ? '#fef08a' : 'rgba(253, 224, 71, 0.42)'
    );
  }
  // Golden Tassel Curtain Pull-Rope
  const sway = reducedMotion ? 0 : Math.round(Math.sin(timeSec * 2.4) * 2);
  fillBox(ctx, 304 + sway, 96, 4, 118, '#facc15');
  fillBox(ctx, 299 + sway, 212, 14, 16, '#eab308');
  drawPixelBorder(ctx, 299 + sway, 212, 14, 16, '#fef08a', 2);

  // Arch 3: Arcade / Storybook Portal
  fillBox(ctx, 430, 108, 92, 148, '#140b2e');
  drawPixelBorder(ctx, 430, 108, 92, 148, filterId === 'storybook' ? '#fbbf24' : '#22d3ee', 2);
  for (let gy = 124; gy < 246; gy += 18) {
    fillBox(ctx, 434, gy, 84, 2, filterId === 'storybook' ? '#f59e0b' : '#ec4899');
  }

  // Shimmering Golden Credits Starlight Motes when Finale Plays
  if (finaleProgress > 0.05) {
    for (let i = 0; i < 18; i++) {
      const mx = ((i * 73 + Math.floor(timeSec * 28)) % (CINEMA_W - 40)) + 20;
      const my = ((i * 47 + Math.floor(timeSec * 36)) % 240) + 36;
      fillBox(ctx, mx, my, 4, 4, i % 2 === 0 ? '#fef08a' : '#ffffff');
    }
  }
}

// ============================================================================
// Hotspots, Characters & Filter-Reality Post-Passes
// ============================================================================

function drawHotspotMarkers(
  ctx: CanvasRenderingContext2D,
  state: CinemaRenderState,
  reducedMotion: boolean
): void {
  const pulse = reducedMotion ? 0.65 : 0.45 + 0.55 * Math.sin(state.timeSec * 5.2);

  for (const hs of state.hotspots) {
    if (
      !Number.isFinite(hs.x) ||
      !Number.isFinite(hs.y) ||
      !Number.isFinite(hs.w) ||
      !Number.isFinite(hs.h)
    ) {
      continue;
    }
    const rx = Math.round(hs.x - hs.w / 2);
    const ry = Math.round(hs.y - hs.h / 2);
    const isHovered = state.hoveredHotspotId === hs.id;
    const isNearby = state.nearbyHotspotId === hs.id;
    const isRec = state.recommendedHotspotId === hs.id;
    const filterMismatch = Boolean(hs.requiredFilter && hs.requiredFilter !== state.filterId);

    if (hs.kind === 'taboo') {
      if (isHovered || isNearby || state.showHints) {
        drawPixelBorder(ctx, rx, ry, hs.w, hs.h, '#fb7185', 2);
      }
      if (isHovered || isNearby) {
        const tagW = Math.max(96, hs.label.length * 10 + 18);
        const tagX = Math.max(12, Math.min(CINEMA_W - tagW - 12, Math.round(hs.x - tagW / 2)));
        const tagY = Math.max(36, ry - 22);
        fillBox(ctx, tagX, tagY, tagW, 18, '#2a0812');
        drawPixelBorder(ctx, tagX, tagY, tagW, 18, '#fb7185', 2);
        ctx.fillStyle = '#fecdd3';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`⚠ ${hs.label}`, Math.round(tagX + tagW / 2), tagY + 9);
      }
      continue;
    }

    if (filterMismatch && !hs.completed) {
      // Shimmering cross-reality echo letting player know which filter reveals it!
      const reqTag =
        hs.requiredFilter === 'silent_bw'
          ? '切[1]默片显影'
          : hs.requiredFilter === 'retro_arcade'
            ? '切[2]霓虹显影'
            : '切[3]绘本显影';
      if (isHovered || isNearby || isRec || state.showHints) {
        drawPixelBorder(ctx, rx, ry, hs.w, hs.h, 'rgba(148, 163, 184, 0.72)', 2);
        const tagW = 94;
        const tagX = Math.max(12, Math.min(CINEMA_W - tagW - 12, Math.round(hs.x - tagW / 2)));
        const tagY = Math.max(36, ry - 22);
        fillBox(ctx, tagX, tagY, tagW, 18, '#0f172a');
        drawPixelBorder(ctx, tagX, tagY, tagW, 18, '#94a3b8', 2);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(reqTag, Math.round(tagX + tagW / 2), tagY + 9);
      } else {
        // Subtle floating diamond glimmer
        const gy = ry + Math.round(hs.h / 2) + (reducedMotion ? 0 : Math.round(Math.sin(state.timeSec * 3) * 3));
        fillBox(ctx, hs.x - 3, gy - 3, 6, 6, 'rgba(226, 232, 240, 0.45)');
      }
      continue;
    }

    // Active/Materialized Clue or NPC Hotspot
    const accent = hs.completed
      ? '#34d399'
      : hs.kind === 'suspect'
        ? '#38bdf8'
        : pulse > 0.5
          ? '#fde047'
          : '#f59e0b';

    if (isHovered || isNearby || state.showHints || (!hs.completed && isRec)) {
      drawPixelBorder(ctx, rx, ry, hs.w, hs.h, accent, 2);
    }

    // Floating bobbing indicator diamond above uncollected clues
    if (!hs.completed && hs.kind === 'clue') {
      const bob = reducedMotion ? 0 : Math.round(Math.sin(state.timeSec * 4.5 + hs.x) * 3);
      const dy = ry - 12 + bob;
      fillBox(ctx, hs.x - 4, dy, 8, 8, '#18181b');
      fillBox(ctx, hs.x - 3, dy + 1, 6, 6, accent);
      fillBox(ctx, hs.x - 1, dy + 2, 2, 2, '#ffffff');
    }

    if (isHovered || isNearby) {
      const tagW = Math.max(92, hs.label.length * 10 + 18);
      const tagX = Math.max(12, Math.min(CINEMA_W - tagW - 12, Math.round(hs.x - tagW / 2)));
      const tagY = Math.max(36, ry - 26);
      fillBox(ctx, tagX, tagY, tagW, 18, '#140c14');
      drawPixelBorder(ctx, tagX, tagY, tagW, 18, accent, 2);
      ctx.fillStyle = hs.completed ? '#a7f3d0' : '#fef3c7';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        hs.completed ? `✓ ${hs.label}` : hs.label,
        Math.round(tagX + tagW / 2),
        tagY + 9
      );
    }
  }
}

function drawCastAndPlayer(
  ctx: CanvasRenderingContext2D,
  state: CinemaRenderState,
  reducedMotion: boolean
): void {
  const timeMs = Math.round(state.timeSec * 1000);
  const frame: 0 | 1 = reducedMotion ? 0 : Math.floor(state.timeSec * 2.2) % 2 === 0 ? 0 : 1;

  // Draw cast NPCs
  for (const actor of state.actors) {
    if (!actor.visible || !Number.isFinite(actor.x) || !Number.isFinite(actor.y)) continue;
    const drawX = Math.round(actor.x);
    const drawY = Math.round(actor.y);
    const hop = Number.isFinite(actor.hopOffset) ? Math.round(actor.hopOffset) : 0;
    const speakBounce =
      actor.speaking && !reducedMotion
        ? -Math.round(Math.abs(Math.sin(state.timeSec * 7.5)) * 2.5)
        : 0;

    // Ground contact shadow
    fillPixelEllipse(ctx, drawX, drawY - 1, 18, 4, 'rgba(10, 6, 12, 0.42)');
    if (actor.speaking) {
      fillPixelEllipse(ctx, drawX, drawY - 1, 23, 6, 'rgba(253, 224, 71, 0.28)');
    }

    const sprite = buildCastSprite(actor.spriteRole, frame);
    if (sprite && sprite.width > 0 && sprite.height > 0) {
      const drawW = 54;
      const drawH = 72;
      const topY = drawY - drawH + 4 - hop + speakBounce;
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        if (actor.facing === 'left') {
          ctx.translate(drawX + Math.round(drawW / 2), topY);
          ctx.scale(-1, 1);
          safeDrawImage(ctx, sprite, 0, 0, drawW, drawH);
        } else {
          safeDrawImage(ctx, sprite, drawX - Math.round(drawW / 2), topY, drawW, drawH);
        }
      } finally {
        ctx.restore();
      }
    }

    // Celluloid light cage around 默片先生 in silver_backstage before finale completes
    if (
      state.roomId === 'silver_backstage' &&
      actor.id === 'mozhua' &&
      state.finaleProgress < 0.6
    ) {
      const cageAlpha = (0.35 * (1 - state.finaleProgress)).toFixed(2);
      fillBox(ctx, drawX - 24, drawY - 76, 48, 76, `rgba(226, 232, 240, ${cageAlpha})`);
      drawPixelBorder(ctx, drawX - 24, drawY - 76, 48, 76, '#fef08a', 2);
    }

    // Crisp name tag beneath feet
    const nw = Math.max(46, actor.name.length * 11 + 12);
    fillBox(ctx, drawX - Math.round(nw / 2), drawY + 4, nw, 14, 'rgba(12, 8, 16, 0.82)');
    drawPixelBorder(ctx, drawX - Math.round(nw / 2), drawY + 4, nw, 14, '#78350f', 1);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(actor.name, drawX, drawY + 11);
  }

  // Walk target floor chevron
  if (state.walkTargetX !== null) {
    const tx = Math.round(state.walkTargetX);
    fillPixelEllipse(ctx, tx, CINEMA_FLOOR_Y + 2, 10, 3, 'rgba(253, 224, 71, 0.45)');
  }

  // Draw player character using unified pixelRenderer drawWorldCharacter at 1.5x scale!
  const px = Math.round(state.playerX);
  const py = Math.round(CINEMA_FLOOR_Y - state.playerHopY);
  if (state.playerSpeaking) {
    fillPixelEllipse(ctx, px, CINEMA_FLOOR_Y - 1, 22, 6, 'rgba(253, 224, 71, 0.3)');
  }
  ctx.save();
  try {
    ctx.translate(px, py);
    ctx.scale(1.5, 1.5);
    ctx.imageSmoothingEnabled = false;
    drawWorldCharacter(ctx, 0, 0, state.character, state.facing, state.walking, timeMs, false);
  } finally {
    ctx.restore();
  }
}

function applyFilmFilterPostPass(
  ctx: CanvasRenderingContext2D,
  state: CinemaRenderState,
  reducedMotion: boolean
): void {
  const { filterId, timeSec } = state;

  if (filterId === 'silent_bw') {
    // 1. Monochrome silver-gelatin desaturation pass (using crisp offscreen canvas luminance if needed, or clean slate tint + contrast bars)
    // Apply clean desaturated film wash & sprocket borders on left/right edges!
    fillBox(ctx, 0, 0, 14, CINEMA_H, '#09090b');
    fillBox(ctx, CINEMA_W - 14, 0, 14, CINEMA_H, '#09090b');
    const scroll = reducedMotion ? 0 : Math.floor(timeSec * 42) % 24;
    for (let sy = -24 + scroll; sy < CINEMA_H + 24; sy += 24) {
      fillBox(ctx, 3, sy, 8, 12, '#e2e8f0');
      fillBox(ctx, CINEMA_W - 11, sy, 8, 12, '#e2e8f0');
    }
    // Art Deco double border frame
    drawPixelBorder(ctx, 16, 4, CINEMA_W - 32, CINEMA_H - 8, 'rgba(241, 245, 249, 0.45)', 2);
    // Film scratches & dust flecks
    if (!reducedMotion) {
      const scratchX = 92 + ((Math.floor(timeSec * 19) * 137) % 456);
      fillBox(ctx, scratchX, 0, 1, CINEMA_H, 'rgba(255, 255, 255, 0.22)');
      const speckX = 48 + ((Math.floor(timeSec * 23) * 97) % 540);
      const speckY = 40 + ((Math.floor(timeSec * 17) * 61) % 280);
      fillBox(ctx, speckX, speckY, 3, 2, 'rgba(255, 255, 255, 0.34)');
      // Subtle 18fps projector gate flicker
      if (Math.floor(timeSec * 18) % 5 === 0) {
        fillBox(ctx, 14, 0, CINEMA_W - 28, CINEMA_H, 'rgba(255, 255, 255, 0.04)');
      }
    }
    // Bottom-right silent reel stamp (clears top HUD buttons)
    fillBox(ctx, CINEMA_W - 118, CINEMA_H - 24, 96, 16, 'rgba(9, 9, 11, 0.86)');
    drawPixelBorder(ctx, CINEMA_W - 118, CINEMA_H - 24, 96, 16, '#e2e8f0', 1);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎞 1928 · 18FPS', CINEMA_W - 70, CINEMA_H - 16);
  } else if (filterId === 'retro_arcade') {
    // 2. Crisp 2px CRT Scanlines + Neon Magenta/Cyan Edge Bars
    ctx.fillStyle = 'rgba(8, 4, 24, 0.24)';
    for (let y = 0; y < CINEMA_H; y += 4) {
      ctx.fillRect(0, y, CINEMA_W, 1);
    }
    // Neon outer bezel
    drawPixelBorder(ctx, 2, 2, CINEMA_W - 4, CINEMA_H - 4, '#22d3ee', 2);
    drawPixelBorder(ctx, 5, 5, CINEMA_W - 10, CINEMA_H - 10, 'rgba(236, 72, 153, 0.55)', 1);
    // Moving CRT refresh bar
    if (!reducedMotion) {
      const scanY = Math.floor((timeSec * 52) % CINEMA_H);
      fillBox(ctx, 0, scanY, CINEMA_W, 12, 'rgba(56, 189, 248, 0.07)');
    }
    // Bottom-right Arcade REC HUD badge (clears top HUD buttons)
    fillBox(ctx, CINEMA_W - 120, CINEMA_H - 24, 108, 16, 'rgba(14, 7, 34, 0.88)');
    drawPixelBorder(ctx, CINEMA_W - 120, CINEMA_H - 24, 108, 16, '#22d3ee', 1);
    const blinkDot = reducedMotion || Math.floor(timeSec * 2) % 2 === 0;
    if (blinkDot) {
      fillBox(ctx, CINEMA_W - 114, CINEMA_H - 19, 6, 6, '#f43f5e');
    }
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('REC 60Hz · CH13', CINEMA_W - 60, CINEMA_H - 16);
  } else {
    // 3. Storybook Pastel Warm Wash + Corner Botanical Ivy Vines
    fillBox(ctx, 0, 0, CINEMA_W, CINEMA_H, 'rgba(251, 191, 36, 0.06)');
    drawPixelBorder(ctx, 3, 3, CINEMA_W - 6, CINEMA_H - 6, '#eab308', 2);
    // Handcrafted pixel ivy vines framing top corners
    const leafCols = ['#15803d', '#22c55e', '#4ade80'];
    for (let i = 0; i < 6; i++) {
      const lx = 10 + i * 14;
      const ly = 10 + (i % 2) * 8;
      fillBox(ctx, lx, ly, 8, 6, leafCols[i % 3]!);
      fillBox(ctx, CINEMA_W - lx - 8, ly, 8, 6, leafCols[(i + 1) % 3]!);
      if (i % 2 === 0) {
        fillBox(ctx, lx + 2, ly + 1, 3, 3, '#fef08a');
        fillBox(ctx, CINEMA_W - lx - 6, ly + 1, 3, 3, '#fda4af');
      }
    }
    // Floating warm storybook sparkle motes
    if (!reducedMotion) {
      for (let m = 0; m < 8; m++) {
        const mx = 40 + ((m * 83 + Math.floor(timeSec * 12)) % (CINEMA_W - 80));
        const my = 48 + ((m * 39 + Math.round(Math.sin(timeSec * 1.8 + m) * 14)) % 220);
        fillBox(ctx, mx, my, 3, 3, m % 2 === 0 ? '#fef08a' : '#fed7aa');
      }
    }
    // Bottom-right Storybook badge (clears top HUD buttons)
    fillBox(ctx, CINEMA_W - 118, CINEMA_H - 24, 106, 16, 'rgba(46, 22, 27, 0.88)');
    drawPixelBorder(ctx, CINEMA_W - 118, CINEMA_H - 24, 106, 16, '#fbbf24', 1);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('📖 STORY · 24FPS', CINEMA_W - 65, CINEMA_H - 16);
  }

  // Brief shutter-transition flash when switching film reality filters
  if (state.filterFlashAlpha > 0.01 && !reducedMotion) {
    fillBox(
      ctx,
      0,
      0,
      CINEMA_W,
      CINEMA_H,
      `rgba(255, 252, 235, ${Math.min(0.42, state.filterFlashAlpha * 0.42).toFixed(2)})`
    );
  }
}

// ============================================================================
// Crisp Live Overlays & 3-Filter Reveals atop HD Cinema Backdrops
// ============================================================================

function drawCinemaHdLiveOverlays(
  ctx: CanvasRenderingContext2D,
  state: CinemaRenderState,
  reducedMotion: boolean
): void {
  const { roomId, filterId, timeSec, reelSpliceDone, prismSyncDone, finaleProgress } = state;

  if (roomId === 'velvet_lobby') {
    // Chasing Art Deco marquee bulbs along the HD ticket kiosk canopy
    const phase = reducedMotion ? 0 : Math.floor(timeSec * 4) % 2;
    for (let i = 0; i < 12; i++) {
      const bx = 250 + i * 12;
      const lit = (i + phase) % 2 === 0;
      const col =
        filterId === 'retro_arcade'
          ? lit
            ? '#f472b6'
            : '#22d3ee'
          : filterId === 'silent_bw'
            ? lit
              ? '#ffffff'
              : '#94a3b8'
            : lit
              ? '#fef08a'
              : '#b45309';
      fillBox(ctx, bx, 139, 4, 4, col);
      if (lit) {
        fillBox(ctx, bx - 1, 138, 6, 6, 'rgba(254, 240, 138, 0.22)');
      }
    }

    // Subtle warm sconce glimmer pulses flanking the velvet lobby
    const sconceAlpha = reducedMotion ? 0.16 : 0.12 + 0.08 * Math.sin(timeSec * 3.2);
    const sconceRgb =
      filterId === 'retro_arcade'
        ? '34, 211, 238'
        : filterId === 'silent_bw'
          ? '226, 232, 240'
          : '253, 224, 71';
    fillPixelEllipse(ctx, 110, 152, 16, 18, `rgba(${sconceRgb}, ${sconceAlpha.toFixed(2)})`);
    fillPixelEllipse(ctx, 530, 152, 16, 18, `rgba(${sconceRgb}, ${sconceAlpha.toFixed(2)})`);

    // Ticket booth window secret reveal (silent_bw silver-salt 13-13 ticket shimmer)
    if (filterId === 'silent_bw') {
      const pulse = reducedMotion ? 0.85 : 0.72 + 0.28 * Math.sin(timeSec * 4.2);
      fillBox(ctx, 286, 178, 68, 42, 'rgba(9, 9, 11, 0.88)');
      drawPixelBorder(
        ctx,
        288,
        180,
        64,
        38,
        `rgba(248, 250, 252, ${pulse.toFixed(2)})`,
        2
      );
      const scanY = reducedMotion ? 196 : 184 + (Math.floor(timeSec * 18) % 30);
      fillBox(ctx, 290, scanY, 60, 2, 'rgba(248, 250, 252, 0.28)');
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('13-13', 320, 193);
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('00:13', 320, 207);
    } else {
      // Faint cross-reality silver shimmer hinting silent_bw reveal
      const shimmer = reducedMotion ? 0.16 : 0.1 + 0.1 * Math.sin(timeSec * 3.5);
      fillBox(ctx, 296, 188, 48, 22, `rgba(226, 232, 240, ${shimmer.toFixed(2)})`);
      fillBox(ctx, 316, 195, 8, 8, `rgba(255, 255, 255, ${(shimmer * 1.4).toFixed(2)})`);
    }
    return;
  }

  if (roomId === 'auditorium_13') {
    // 1. Dynamic diagonal projector light cone from top-left window to right silver screen
    ctx.save();
    try {
      ctx.fillStyle =
        filterId === 'retro_arcade'
          ? 'rgba(56, 189, 248, 0.11)'
          : filterId === 'storybook'
            ? 'rgba(253, 224, 71, 0.11)'
            : 'rgba(248, 250, 252, 0.12)';
      ctx.beginPath();
      ctx.moveTo(4, 80);
      ctx.lineTo(14, 80);
      ctx.lineTo(516, 108);
      ctx.lineTo(516, 230);
      ctx.lineTo(4, 104);
      ctx.closePath();
      ctx.fill();
    } finally {
      ctx.restore();
    }

    // Floating dust motes drifting inside projector light cone
    if (!reducedMotion) {
      const moteCol =
        filterId === 'retro_arcade'
          ? 'rgba(103, 232, 249, 0.55)'
          : filterId === 'storybook'
            ? 'rgba(254, 240, 138, 0.55)'
            : 'rgba(248, 250, 252, 0.52)';
      for (let i = 0; i < 10; i++) {
        const u = ((timeSec * 0.12 + i * 0.11) % 1);
        const mx = Math.round(32 + u * 456);
        const my = Math.round(88 + u * 96 + Math.sin(timeSec * 2.2 + i * 1.7) * 14);
        fillBox(ctx, mx, my, 2, 2, moteCol);
      }
    }

    // 2. Live 3-filter screen tint & motifs mapped onto the HD silver screen
    ctx.save();
    try {
      ctx.beginPath();
      ctx.moveTo(514, 114);
      ctx.lineTo(608, 98);
      ctx.lineTo(614, 244);
      ctx.lineTo(514, 224);
      ctx.closePath();
      ctx.clip();

      if (filterId === 'silent_bw') {
        fillBox(ctx, 512, 96, 104, 152, 'rgba(15, 23, 42, 0.34)');
        drawPixelBorder(ctx, 522, 120, 82, 98, 'rgba(248, 250, 252, 0.72)', 2);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ACT XIII', 563, 156);
        ctx.font = 'bold 8px monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText('1928 REEL', 563, 174);
      } else if (filterId === 'retro_arcade') {
        fillBox(ctx, 512, 96, 104, 152, 'rgba(14, 6, 40, 0.48)');
        fillPixelEllipse(ctx, 564, 152, 20, 18, 'rgba(244, 63, 94, 0.75)');
        for (let gy = 174; gy < 236; gy += 10) {
          fillBox(ctx, 514, gy, 100, 2, 'rgba(34, 211, 238, 0.78)');
        }
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SYNC 60Hz', 564, 128);
      } else {
        fillBox(ctx, 512, 96, 104, 152, 'rgba(245, 158, 11, 0.28)');
        fillPixelEllipse(ctx, 550, 138, 12, 12, 'rgba(254, 249, 195, 0.65)');
        for (let vx = 520; vx < 606; vx += 14) {
          fillBox(ctx, vx, 210, 10, 6, 'rgba(34, 197, 94, 0.8)');
          fillBox(ctx, vx + 3, 206, 4, 4, '#fef08a');
        }
      }
    } finally {
      ctx.restore();
    }

    // 3. Seat 13-13 eerie glow pulse (aligned with taboo hotspot x=416, y=242)
    const warnPulse = reducedMotion ? 0.72 : 0.42 + 0.58 * Math.abs(Math.sin(timeSec * 3.4));
    fillPixelEllipse(
      ctx,
      416,
      244,
      24,
      14,
      `rgba(251, 113, 133, ${(0.18 + warnPulse * 0.2).toFixed(2)})`
    );
    drawPixelBorder(
      ctx,
      394,
      220,
      44,
      44,
      warnPulse > 0.55 ? '#fb7185' : '#9f1239',
      2
    );
    fillBox(ctx, 398, 206, 36, 13, 'rgba(24, 6, 14, 0.88)');
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('13-13', 416, 212);

    // 4. Retro-arcade neon aisle dot-matrix clue shimmer (hs_popcorn_reel at x=212, y=244)
    if (filterId === 'retro_arcade') {
      const mPulse = reducedMotion ? 0.8 : 0.55 + 0.45 * Math.sin(timeSec * 5.2);
      fillBox(ctx, 174, 222, 76, 40, 'rgba(14, 116, 144, 0.36)');
      drawPixelBorder(ctx, 174, 222, 76, 40, '#22d3ee', 2);
      for (let i = 0; i < 5; i++) {
        const col = i % 2 === 0 ? '#f472b6' : '#38bdf8';
        fillBox(ctx, 182 + i * 13, 232, 9, 14, col);
        if (mPulse > 0.5 || i % 2 === 0) {
          fillBox(ctx, 184 + i * 13, 248, 5, 4, '#fde047');
        }
      }
    }

    // 5. Storybook golden vine & script shimmer (hs_storybook_script at x=342, y=176 + stage lip)
    if (filterId === 'storybook') {
      const glow = reducedMotion ? 0.78 : 0.55 + 0.45 * Math.sin(timeSec * 3.8);
      fillPixelEllipse(
        ctx,
        342,
        178,
        46,
        22,
        `rgba(253, 224, 71, ${(0.16 + glow * 0.14).toFixed(2)})`
      );
      for (let vx = 296; vx < 388; vx += 14) {
        const lift = reducedMotion ? 0 : Math.round(Math.sin(timeSec * 3 + vx) * 2);
        fillBox(ctx, vx, 192 + lift, 10, 5, '#22c55e');
        fillBox(ctx, vx + 3, 187 + lift, 4, 4, '#fde047');
      }
      fillBox(ctx, 314, 166, 56, 22, 'rgba(255, 251, 235, 0.92)');
      drawPixelBorder(ctx, 314, 166, 56, 22, '#b45309', 2);
      fillBox(ctx, 320, 172, 42, 2, '#92400e');
      fillBox(ctx, 320, 178, 32, 2, '#92400e');
      // Sparkling golden vines hugging the right stage lip
      for (let sx = 474; sx < 604; sx += 18) {
        fillBox(ctx, sx, 238, 8, 4, '#22c55e');
        fillBox(ctx, sx + 2, 234, 4, 4, '#fef08a');
      }
    }
    return;
  }

  if (roomId === 'projection_booth') {
    // 1. Spinning metallic/gold reel highlights on the 4 HD projector reels
    const spin = reducedMotion ? 0 : Math.floor(timeSec * 8) % 4;
    const reelCenters: readonly [number, number][] = [
      [184, 126],
      [188, 234],
      [524, 126],
      [528, 234],
    ];
    for (const [cx, cy] of reelCenters) {
      const dx = spin === 0 ? 14 : spin === 1 ? 10 : spin === 2 ? -10 : -14;
      const dy = spin === 0 ? -4 : spin === 1 ? 10 : spin === 2 ? 10 : -4;
      fillBox(ctx, cx + dx - 3, cy + dy - 3, 6, 6, 'rgba(254, 240, 138, 0.55)');
      fillBox(ctx, cx - dx - 2, cy - dy - 2, 4, 4, 'rgba(226, 232, 240, 0.45)');
      fillPixelEllipse(ctx, cx, cy, 4, 4, 'rgba(251, 191, 36, 0.55)');
    }

    // 2. Tri-color RGB prism laser beams across the central prism bench (hs_prism_sync x=326, y=204)
    if (prismSyncDone || filterId === 'retro_arcade') {
      const wave = reducedMotion || prismSyncDone ? 0 : Math.round(Math.sin(timeSec * 5.4) * 5);
      // Left-to-center RGB beams
      fillBox(ctx, 224, 192 + wave, 96, 3, prismSyncDone ? '#fef08a' : '#f43f5e');
      fillBox(ctx, 224, 202, 96, 3, prismSyncDone ? '#fde047' : '#22d3ee');
      fillBox(ctx, 224, 212 - wave, 96, 3, prismSyncDone ? '#fffbeb' : '#a855f7');
      // Right-to-center RGB beams
      fillBox(ctx, 332, 192 - wave, 114, 3, prismSyncDone ? '#fef08a' : '#f8fafc');
      fillBox(ctx, 332, 202, 114, 3, prismSyncDone ? '#fde047' : '#22d3ee');
      fillBox(ctx, 332, 212 + wave, 114, 3, prismSyncDone ? '#fffbeb' : '#fbbf24');
      // Central glowing optical prism crystal
      fillPixelEllipse(
        ctx,
        326,
        202,
        18,
        18,
        prismSyncDone ? 'rgba(254, 240, 138, 0.34)' : 'rgba(56, 189, 248, 0.28)'
      );
      fillBox(ctx, 320, 188, 12, 28, prismSyncDone ? '#fef08a' : '#a855f7');
      drawPixelBorder(ctx, 320, 188, 12, 28, '#ffffff', 2);
    }
    return;
  }

  if (roomId === 'darkroom_splice') {
    // 1. Backlit amber / cold-light splicing table frame shimmer (aligned with HD lightbox x=198..288, y=210..226)
    const tablePulse = reducedMotion ? 0.78 : 0.58 + 0.42 * Math.sin(timeSec * 4.2);
    const frameCol = reelSpliceDone
      ? `rgba(52, 211, 153, ${(0.32 + tablePulse * 0.26).toFixed(2)})`
      : filterId === 'silent_bw'
        ? `rgba(248, 250, 252, ${(0.35 + tablePulse * 0.28).toFixed(2)})`
        : `rgba(251, 191, 36, ${(0.22 + tablePulse * 0.22).toFixed(2)})`;
    fillBox(ctx, 198, 210, 90, 16, frameCol);
    // Illuminated 35mm film frame divisions along the lightbox
    for (let i = 0; i < 5; i++) {
      const fx = 203 + i * 17;
      drawPixelBorder(
        ctx,
        fx,
        212,
        13,
        12,
        reelSpliceDone ? '#a7f3d0' : filterId === 'silent_bw' ? '#ffffff' : '#fef08a',
        1
      );
    }

    // Overhead safelight subtle glow pulse
    const lampAlpha = reducedMotion ? 0.14 : 0.1 + 0.06 * Math.sin(timeSec * 2.8);
    fillPixelEllipse(ctx, 122, 86, 28, 18, `rgba(251, 191, 36, ${lampAlpha.toFixed(2)})`);
    fillPixelEllipse(ctx, 320, 86, 28, 18, `rgba(251, 191, 36, ${lampAlpha.toFixed(2)})`);
    fillPixelEllipse(
      ctx,
      516,
      86,
      30,
      20,
      filterId === 'silent_bw'
        ? `rgba(226, 232, 240, ${lampAlpha.toFixed(2)})`
        : `rgba(239, 68, 68, ${(lampAlpha + 0.06).toFixed(2)})`
    );

    // 2. Subtle carbon-arc sparks & overheating ember pulse at taboo hotspot (x=416, y=214)
    const hotPulse = reducedMotion ? 0.72 : 0.45 + 0.55 * Math.abs(Math.sin(timeSec * 6.2));
    fillPixelEllipse(
      ctx,
      416,
      214,
      22,
      14,
      `rgba(249, 115, 22, ${(0.14 + hotPulse * 0.18).toFixed(2)})`
    );
    if (!reducedMotion) {
      for (let s = 0; s < 5; s++) {
        const sy = 212 - ((Math.floor(timeSec * 26 + s * 11) % 38));
        const sx = 400 + s * 8 + Math.round(Math.sin(timeSec * 5.5 + s * 1.3) * 4);
        fillBox(ctx, sx, sy, 3, 3, s % 2 === 0 ? '#fef08a' : '#fb923c');
      }
    }
    return;
  }

  if (roomId === 'silver_backstage') {
    // 1. Golden stage floor spotlight cones & warm dust motes
    const spotAlpha = 0.09 + finaleProgress * 0.16;
    ctx.save();
    try {
      ctx.fillStyle = `rgba(253, 224, 71, ${spotAlpha.toFixed(2)})`;
      // Left floor spotlight fanning up-right
      ctx.beginPath();
      ctx.moveTo(148, 222);
      ctx.lineTo(156, 214);
      ctx.lineTo(380, 108);
      ctx.lineTo(340, 268);
      ctx.closePath();
      ctx.fill();
      // Right floor spotlight fanning up-left
      ctx.beginPath();
      ctx.moveTo(576, 218);
      ctx.lineTo(568, 210);
      ctx.lineTo(280, 108);
      ctx.lineTo(332, 268);
      ctx.closePath();
      ctx.fill();
    } finally {
      ctx.restore();
    }

    // Golden spotlight dust motes drifting across backstage
    if (!reducedMotion) {
      for (let i = 0; i < 12; i++) {
        const mx = 110 + ((i * 53 + Math.floor(timeSec * 14)) % 430);
        const my = 76 + ((i * 31 + Math.round(Math.sin(timeSec * 1.8 + i) * 14)) % 184);
        fillBox(
          ctx,
          mx,
          my,
          i % 3 === 0 ? 3 : 2,
          i % 3 === 0 ? 3 : 2,
          i % 2 === 0 ? 'rgba(254, 240, 138, 0.72)' : 'rgba(255, 255, 255, 0.52)'
        );
      }
    }

    // 2. Rising finale curtain radiance & golden credits starlight motes
    if (finaleProgress > 0.02) {
      const glowAlpha = Math.min(0.42, 0.1 + finaleProgress * 0.32);
      fillPixelEllipse(ctx, 320, 192, Math.round(90 + finaleProgress * 160), Math.round(70 + finaleProgress * 90), `rgba(253, 224, 71, ${glowAlpha.toFixed(2)})`);
      // Radiant shimmer along left velvet curtain edge
      fillBox(ctx, 0, 0, Math.round(96 * (1 - finaleProgress * 0.35)), CINEMA_H, `rgba(254, 240, 138, ${(finaleProgress * 0.16).toFixed(2)})`);
      for (let i = 0; i < 20; i++) {
        const mx = 24 + ((i * 73 + Math.floor((reducedMotion ? 0 : timeSec) * 28)) % (CINEMA_W - 48));
        const my = 260 - ((i * 47 + Math.floor((reducedMotion ? 0 : timeSec) * 40)) % 228);
        fillBox(ctx, mx, my, 4, 4, i % 2 === 0 ? '#fef08a' : '#ffffff');
      }
    }
  }
}

// ============================================================================
// Main Stage Entry Point (Renders at 640×360 Logical Coords)
// ============================================================================

export function renderMidnightCinemaRoom(
  ctx: CanvasRenderingContext2D,
  rawState: CinemaRenderState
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
  if (!cinemaPreloaded) {
    cinemaPreloaded = true;
    preloadHdScenes(Object.values(CINEMA_HD_SCENE_IDS));
  }
  const safeTimeSec = Number.isFinite(rawState.timeSec) ? rawState.timeSec : 0;
  const safePlayerX = Number.isFinite(rawState.playerX) ? rawState.playerX : CINEMA_W / 2;
  const safePlayerHopY = Number.isFinite(rawState.playerHopY) ? rawState.playerHopY : 0;
  const safeWalkTargetX =
    rawState.walkTargetX !== null && Number.isFinite(rawState.walkTargetX)
      ? rawState.walkTargetX
      : null;
  const safeFinaleProgress = Number.isFinite(rawState.finaleProgress)
    ? Math.max(0, Math.min(1, rawState.finaleProgress))
    : 0;
  const safeFilterFlashAlpha = Number.isFinite(rawState.filterFlashAlpha)
    ? Math.max(0, Math.min(1, rawState.filterFlashAlpha))
    : 0;
  const state: CinemaRenderState = {
    ...rawState,
    timeSec: safeTimeSec,
    playerX: safePlayerX,
    playerHopY: safePlayerHopY,
    walkTargetX: safeWalkTargetX,
    finaleProgress: safeFinaleProgress,
    filterFlashAlpha: safeFilterFlashAlpha,
  };
  const reducedMotion = isPixelcoreReducedMotion();
  const pal = FILTER_PALETTES[state.filterId];

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    const drewHd = drawHdInstanceBackdrop(
      ctx,
      CINEMA_HD_SCENE_IDS[state.roomId],
      CINEMA_W,
      CINEMA_H,
      {
        otherworldAlpha: state.filterId === 'retro_arcade' ? 0.35 : 0,
        darkenAlpha: state.filterId === 'silent_bw' ? 0.18 : 0,
        dawnProgress: state.finaleProgress,
      }
    );

    if (!drewHd) {
      // 1. Base architectural room shell (procedural fallback while HD loads)
      drawBaseCinemaShell(ctx, pal, state.filterId);

      // 2. Room-specific handcrafted pixel set
      switch (state.roomId) {
        case 'velvet_lobby':
          drawVelvetLobbyRoom(ctx, pal, state, reducedMotion);
          break;
        case 'auditorium_13':
          drawAuditorium13Room(ctx, pal, state, reducedMotion);
          break;
        case 'projection_booth':
          drawProjectionBoothRoom(ctx, pal, state, reducedMotion);
          break;
        case 'darkroom_splice':
          drawDarkroomSpliceRoom(ctx, pal, state, reducedMotion);
          break;
        case 'silver_backstage':
          drawSilverBackstageRoom(ctx, pal, state, reducedMotion);
          break;
      }
    } else {
      // 2b. Crisp live animated overlays & 3-filter clues atop HD artwork
      drawCinemaHdLiveOverlays(ctx, state, reducedMotion);
    }

    // 3. Left / Right Cinema Archway Doors
    drawCinemaDoors(
      ctx,
      state.doors,
      pal,
      state.timeSec,
      reducedMotion,
      state.recommendedDoorSide
    );

    // 4. Cast NPCs & Player Character
    drawCastAndPlayer(ctx, state, reducedMotion);

    // 5. Interactive Clue / Suspect / Taboo Markers (hidden during cutscenes)
    if (state.hotspots.length > 0) {
      drawHotspotMarkers(ctx, state, reducedMotion);
    }

    // 6. Signature Live Film-Filter Visual Pass (Silent B&W / Retro Arcade / Storybook)
    applyFilmFilterPostPass(ctx, state, reducedMotion);
  } finally {
    ctx.restore();
  }
}
