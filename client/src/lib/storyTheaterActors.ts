// ============================================================================
// Unified 72x96 Hi-Res Story Theater & K404 Cast Renderer for 《东东的小屋》
// 640x360 logical resolution rendered at 2x native 1280x720
//
// Art Unification Standards:
//  - 100% 1:1 visual parity with hiResCharacterSprites.ts (protagonist engine):
//    identical 72x96 sprite grid, 5-tone hue-shifted shading ramps, sculpted
//    organic head silhouettes, glossy multi-tone anime-pixel eyes, crisp 1px
//    #21130d outer pixel outline, and matched 1.52x stage scale.
//  - All 14 mammal species leverage getHiResCharacterSpriteCanvas directly,
//    composited with species/gender-specific 72x96 pixel craft overlays and
//    re-outlined cleanly in a single 1px #21130d pass.
//  - All 3 avian species (owl_teacher, courier_owl, peacock_fiance) use bespoke
//    72x96 sculpted avian sprites with feathered crests/tufts, beaks, folded
//    wing-sleeves, and feathered tails (zero mammal ears).
//  - Pure integer pixel fillRect primitives (zero canvas blur filters or raw outline strokes).
// ============================================================================

import type { CharacterConfig, CharacterSpecies } from './character';
import { drawNb3Sprite } from './nb3SpriteEngine';
import {
  getHiResCharacterSpriteCanvas,
  HIRES_CHAR_H,
  HIRES_CHAR_W,
  SPECIES_PROFILES,
} from './hiResCharacterSprites';
import type {
  StoryActorSpecies,
  StoryEmoteId,
  StoryRenderActor,
} from './storyTheaterTypes';

const OUTLINE = '#21130d';
const STAGE_SCALE = 1.52; // Matches drawWorldCharacter's 1.52x scale in K404 & Story Theater!
const DRAW_W = 36 * STAGE_SCALE; // 54.72 logical px (72px native @ 2x)
const DRAW_H = 48 * STAGE_SCALE; // 72.96 logical px (96px native @ 2x)
const FOOT_OFFSET_Y = 3 * STAGE_SCALE; // Exact +3px foot grounding match with drawWorldCharacter

type ExprState = 'normal' | 'blink' | 'talk' | 'sleep' | 'shock' | 'defeat';

interface ColorRamp {
  hi2: string;
  hi: string;
  base: string;
  sh: string;
  sh2: string;
}

interface ActorMeta {
  gender: 'female' | 'male';
  isAvian: boolean;
  baseSpecies?: CharacterSpecies;
  defaultOutfit: string;
  pantsColor: string;
  /** Eye anchor in 72x96 sprite coordinates (at bobY = 0) */
  headTop: number;
  eyeY: number;
  eyeSep: number;
  mouthY: number;
  /** Extra emote clearance above head in logical px */
  emoteClearance: number;
  /** Shadow half-width in logical px */
  shadowHalfW: number;
  /** Subtle stature scale multiplier around 1.52x */
  scaleMul?: number;
  isZombie?: boolean;
  /** Optional custom face skin/fur color used to cover eyes cleanly during blink/sleep */
  faceFill: string;
  lipColor?: string;
}

const ACTOR_META: Record<StoryActorSpecies, ActorMeta> = {
  // ======================= FEMALE CAST (7 SPECIES) =======================
  snow_fox: {
    gender: 'female',
    isAvian: false,
    baseSpecies: 'fox',
    defaultOutfit: '#1e3a8a',
    pantsColor: '#172554',
    headTop: 28,
    eyeY: 39,
    eyeSep: 6,
    mouthY: 46,
    emoteClearance: 6,
    shadowHalfW: 13.5,
    faceFill: '#f1f5f9',
    lipColor: '#fb7185',
  },
  fox_mom: {
    gender: 'female',
    isAvian: false,
    baseSpecies: 'fox',
    defaultOutfit: '#881337',
    pantsColor: '#6b0f2b',
    headTop: 28,
    eyeY: 39,
    eyeSep: 6,
    mouthY: 46,
    emoteClearance: 6,
    shadowHalfW: 13.5,
    scaleMul: 1.02,
    faceFill: '#f8fafc',
    lipColor: '#e11d48',
  },
  black_panther: {
    gender: 'female',
    isAvian: false,
    baseSpecies: 'cat',
    defaultOutfit: '#312e81',
    pantsColor: '#1e1b4b',
    headTop: 31,
    eyeY: 41,
    eyeSep: 6,
    mouthY: 47,
    emoteClearance: 4,
    shadowHalfW: 13.5,
    scaleMul: 1.03,
    faceFill: '#232042',
    lipColor: '#e11d48',
  },
  fold_cat: {
    gender: 'female',
    isAvian: false,
    baseSpecies: 'cat',
    defaultOutfit: '#f472b6',
    pantsColor: '#be185d',
    headTop: 31,
    eyeY: 41,
    eyeSep: 6,
    mouthY: 47,
    emoteClearance: 3,
    shadowHalfW: 13,
    scaleMul: 0.98,
    faceFill: '#fff7ed',
    lipColor: '#f43f5e',
  },
  persian_cat: {
    gender: 'female',
    isAvian: false,
    baseSpecies: 'cat',
    defaultOutfit: '#6b21a8',
    pantsColor: '#4c1d95',
    headTop: 31,
    eyeY: 41,
    eyeSep: 6,
    mouthY: 47,
    emoteClearance: 5,
    shadowHalfW: 13.5,
    scaleMul: 1.02,
    faceFill: '#fef3c7',
    lipColor: '#e11d48',
  },
  angora_bunny: {
    gender: 'female',
    isAvian: false,
    baseSpecies: 'bunny',
    defaultOutfit: '#a855f7',
    pantsColor: '#7e22ce',
    headTop: 36,
    eyeY: 46,
    eyeSep: 5.5,
    mouthY: 52,
    emoteClearance: 10,
    shadowHalfW: 12.5,
    scaleMul: 0.99,
    faceFill: '#fdf4ff',
    lipColor: '#f472b6',
  },
  shiba_friend: {
    gender: 'female',
    isAvian: false,
    baseSpecies: 'fox',
    defaultOutfit: '#e11d48',
    pantsColor: '#1e3a5f',
    headTop: 28,
    eyeY: 39,
    eyeSep: 6,
    mouthY: 46,
    emoteClearance: 5,
    shadowHalfW: 13.5,
    scaleMul: 0.98,
    faceFill: '#f59e0b',
    lipColor: '#fb7185',
  },

  // ======================== MALE CAST (10 SPECIES) =======================
  leopard_boss: {
    gender: 'male',
    isAvian: false,
    baseSpecies: 'wolf',
    defaultOutfit: '#1e293b',
    pantsColor: '#0f172a',
    headTop: 20,
    eyeY: 31,
    eyeSep: 6.5,
    mouthY: 40,
    emoteClearance: 7,
    shadowHalfW: 15,
    scaleMul: 1.03,
    faceFill: '#d97706',
  },
  wolf_officer: {
    gender: 'male',
    isAvian: false,
    baseSpecies: 'wolf',
    defaultOutfit: '#1e293b',
    pantsColor: '#0f172a',
    headTop: 20,
    eyeY: 31,
    eyeSep: 6.5,
    mouthY: 40,
    emoteClearance: 8,
    shadowHalfW: 15,
    scaleMul: 1.02,
    faceFill: '#64748b',
  },
  golden_lion: {
    gender: 'male',
    isAvian: false,
    baseSpecies: 'bear',
    defaultOutfit: '#7f1d1d',
    pantsColor: '#1e293b',
    headTop: 23,
    eyeY: 34,
    eyeSep: 7.5,
    mouthY: 44,
    emoteClearance: 8,
    shadowHalfW: 16,
    scaleMul: 1.03,
    faceFill: '#f59e0b',
  },
  shiba_hero: {
    gender: 'male',
    isAvian: false,
    baseSpecies: 'wolf',
    defaultOutfit: '#0f766e',
    pantsColor: '#1e293b',
    headTop: 20,
    eyeY: 31,
    eyeSep: 6.5,
    mouthY: 40,
    emoteClearance: 7,
    shadowHalfW: 14.5,
    faceFill: '#ea580c',
  },
  elder_shiba: {
    gender: 'male',
    isAvian: false,
    baseSpecies: 'bear',
    defaultOutfit: '#7c2d12',
    pantsColor: '#334155',
    headTop: 23,
    eyeY: 34,
    eyeSep: 7.5,
    mouthY: 44,
    emoteClearance: 6,
    shadowHalfW: 15.5,
    scaleMul: 0.99,
    faceFill: '#cbd5e1',
  },
  hyena_raider: {
    gender: 'male',
    isAvian: false,
    baseSpecies: 'wolf',
    defaultOutfit: '#374151',
    pantsColor: '#1f2937',
    headTop: 20,
    eyeY: 31,
    eyeSep: 6.5,
    mouthY: 40,
    emoteClearance: 8,
    shadowHalfW: 15,
    faceFill: '#b48a54',
  },
  zombie_hound: {
    gender: 'male',
    isAvian: false,
    baseSpecies: 'wolf',
    defaultOutfit: '#334155',
    pantsColor: '#1e293b',
    headTop: 20,
    eyeY: 31,
    eyeSep: 6.5,
    mouthY: 40,
    emoteClearance: 7,
    shadowHalfW: 15,
    isZombie: true,
    faceFill: '#78b8ad',
  },

  // ======================== AVIAN CAST (3 SPECIES) =======================
  owl_teacher: {
    gender: 'male',
    isAvian: true,
    defaultOutfit: '#475569',
    pantsColor: '#1e293b',
    headTop: 22,
    eyeY: 34,
    eyeSep: 6,
    mouthY: 41,
    emoteClearance: 7,
    shadowHalfW: 15,
    scaleMul: 1.01,
    faceFill: '#fef3c7',
  },
  courier_owl: {
    gender: 'male',
    isAvian: true,
    defaultOutfit: '#0284c7',
    pantsColor: '#1e293b',
    headTop: 25,
    eyeY: 36,
    eyeSep: 6,
    mouthY: 42,
    emoteClearance: 7,
    shadowHalfW: 14,
    faceFill: '#fef3c7',
  },
  peacock_fiance: {
    gender: 'male',
    isAvian: true,
    defaultOutfit: '#1e1b4b',
    pantsColor: '#0f172a',
    headTop: 21,
    eyeY: 33,
    eyeSep: 5.5,
    mouthY: 40,
    emoteClearance: 10,
    shadowHalfW: 14,
    scaleMul: 1.02,
    faceFill: '#0284c7',
  },
};

// ============================================================================
// Pure-Pixel & 5-Tone Color Ramp Primitives (Exact match to hiResCharacterSprites)
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 100;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full || '888888', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${cl(r).toString(16).padStart(2, '0')}${cl(g).toString(16).padStart(2, '0')}${cl(b)
    .toString(16)
    .padStart(2, '0')}`;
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
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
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

function fillEllipse(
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
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 1);
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string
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
  const off = Math.floor(thickness / 2);
  ctx.fillStyle = color;
  for (let i = 0; i < 120; i++) {
    ctx.fillRect(ix0 - off, iy0 - off, thickness, thickness);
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

function fillSculptedShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yTop: number,
  yBot: number,
  halfWidthFn: (t: number) => number,
  ramp: ColorRamp,
  options?: { highlightRows?: number; shadowRows?: number; rimLeftHi?: boolean }
): void {
  const h = Math.max(1, yBot - yTop);
  const hiRows = options?.highlightRows ?? 3;
  const shRows = options?.shadowRows ?? 3;
  const rimLeftHi = options?.rimLeftHi ?? true;

  for (let y = yTop; y <= yBot; y++) {
    const t = (y - yTop) / h;
    const hw = Math.round(halfWidthFn(t));
    if (hw <= 0) continue;
    const lx = cx - hw;
    const rx = cx + hw - 1;
    hline(ctx, lx, rx, y, ramp.base);
    if (y - yTop < hiRows && hw >= 3) {
      const inset = y === yTop ? 1 : 2;
      hline(ctx, lx + inset, rx - inset - 1, y, y === yTop ? ramp.hi2 : ramp.hi);
    }
    if (rimLeftHi && hw >= 4 && t > 0.12 && t < 0.78) {
      px(ctx, lx + 1, y, ramp.hi);
    }
    if (hw >= 4 && t > 0.14) {
      px(ctx, rx, y, ramp.sh);
      if (hw >= 7 && t > 0.28) px(ctx, rx - 1, y, ramp.sh);
    }
    if (yBot - y < shRows && hw >= 2) {
      const col = y === yBot ? ramp.sh2 : ramp.sh;
      hline(ctx, lx + 1, rx - 1, y, col);
    }
  }
}

/**
 * Strips the outer 1px #21130d outline from a hiResCharacterSprites canvas so
 * character-specific silhouette additions can be composited seamlessly and
 * outlined in a single crisp 1px #21130d pass (zero double-thick outlines).
 */
function stripOuterOutline(src: HTMLCanvasElement): HTMLCanvasElement {
  const cached = cleanStoryBases.get(src);
  if (cached) {
    cleanStoryBases.delete(src);
    cleanStoryBases.set(src, cached);
    return cached;
  }
  const w = src.width;
  const h = src.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  const sCtx = src.getContext('2d');
  if (!oCtx || !sCtx || w <= 0 || h <= 0) {
    out.width = 0;
    out.height = 0;
    return src;
  }
  let img: ImageData;
  try {
    img = sCtx.getImageData(0, 0, w, h);
  } catch {
    out.width = 0;
    out.height = 0;
    return src;
  }
  const d = img.data;
  const [or, og, ob] = hexToRgb(OUTLINE);

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 128 && d[i] === or && d[i + 1] === og && d[i + 2] === ob) {
      d[i + 3] = 0;
    }
  }
  oCtx.putImageData(img, 0, 0);
  if (cleanStoryBases.size >= MAX_CLEAN_STORY_BASES) {
    const oldestKey = cleanStoryBases.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = cleanStoryBases.get(oldestKey);
      cleanStoryBases.delete(oldestKey);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
    }
  }
  cleanStoryBases.set(src, out);
  return out;
}

/**
 * Single crisp 1px #21130d outer pixel outline (identical algorithm to hiResCharacterSprites.ts).
 */
function applyHiResOutline(src: HTMLCanvasElement, outlineHex = OUTLINE): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  const sCtx = src.getContext('2d');
  if (!oCtx || !sCtx || w <= 0 || h <= 0) {
    out.width = 0;
    out.height = 0;
    return src;
  }
  let sData: Uint8ClampedArray;
  try {
    sData = sCtx.getImageData(0, 0, w, h).data;
  } catch {
    out.width = 0;
    out.height = 0;
    return src;
  }
  const [or, og, ob] = hexToRgb(outlineHex);
  const dImg = oCtx.createImageData(w, h);
  const dData = dImg.data;

  const isOpaque = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return sData[(y * w + x) * 4 + 3] > 128;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (isOpaque(x, y)) {
        dData[i] = sData[i];
        dData[i + 1] = sData[i + 1];
        dData[i + 2] = sData[i + 2];
        dData[i + 3] = sData[i + 3];
      } else if (
        isOpaque(x - 1, y) ||
        isOpaque(x + 1, y) ||
        isOpaque(x, y - 1) ||
        isOpaque(x, y + 1)
      ) {
        dData[i] = or;
        dData[i + 1] = og;
        dData[i + 2] = ob;
        dData[i + 3] = 255;
      }
    }
  }
  oCtx.putImageData(dImg, 0, 0);
  return out;
}

/**
 * Recolors matching pixels inside a bounding box of a 72x96 offscreen canvas
 * (used e.g. to tint snow-fox ear tips from red-fox charcoal to icy silver-slate).
 */
function recolorPixelsInRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  targetHex: string,
  replacementHex: string,
  tolerance = 18
): void {
  const ix = Math.max(0, Math.round(x));
  const iy = Math.max(0, Math.round(y));
  const iw = Math.min(HIRES_CHAR_W - ix, Math.round(w));
  const ih = Math.min(HIRES_CHAR_H - iy, Math.round(h));
  if (iw <= 0 || ih <= 0) return;
  try {
    const img = c.getImageData(ix, iy, iw, ih);
    const d = img.data;
    const [tr, tg, tb] = hexToRgb(targetHex);
    const [nr, ng, nb] = hexToRgb(replacementHex);
    for (let i = 0; i < d.length; i += 4) {
      if (
        d[i + 3] > 128 &&
        Math.abs(d[i] - tr) <= tolerance &&
        Math.abs(d[i + 1] - tg) <= tolerance &&
        Math.abs(d[i + 2] - tb) <= tolerance
      ) {
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
      }
    }
    c.putImageData(img, ix, iy);
  } catch {
    return;
  }
}

// Logical-canvas helper primitives for stage props, emotes & nameplates
function outlinedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = OUTLINE,
  highlight?: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = outline;
  ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
  ctx.fillStyle = fill;
  ctx.fillRect(rx, ry, rw, rh);
  if (highlight && rh >= 3 && rw >= 3) {
    ctx.fillStyle = highlight;
    ctx.fillRect(rx, ry, rw, 1);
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

function drawLayeredHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  r: number,
  g: number,
  b: number,
  maxAlpha: number,
  layers = 3
): void {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(rx) ||
    !Number.isFinite(ry) ||
    rx <= 0 ||
    ry <= 0 ||
    !Number.isFinite(maxAlpha) ||
    maxAlpha <= 0
  ) {
    return;
  }
  const safeLayers = Number.isFinite(layers) ? Math.max(1, Math.round(layers)) : 3;
  for (let i = safeLayers; i >= 1; i--) {
    const frac = i / safeLayers;
    const alpha = (maxAlpha / safeLayers) * (1.28 - frac * 0.55);
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      Math.round(cx),
      Math.round(cy),
      Math.max(1, rx * frac),
      Math.max(1, ry * frac),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

function drawPixelTextOutlined(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size = 10,
  align: CanvasTextAlign = 'center',
  outlineColor = OUTLINE
): void {
  ctx.save();
  try {
    ctx.font = `bold ${size}px "Microsoft YaHei", "PingFang SC", monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = outlineColor;
    const rx = Math.round(x);
    const ry = Math.round(y);
    ctx.fillText(text, rx - 1, ry);
    ctx.fillText(text, rx + 1, ry);
    ctx.fillText(text, rx, ry - 1);
    ctx.fillText(text, rx, ry + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, rx, ry);
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Mammal CharacterConfig Mapping (14 Mammal Species -> hiResCharacterSprites)
// ============================================================================

function buildMammalCharacterConfig(
  species: StoryActorSpecies,
  outfitOverride?: string
): CharacterConfig {
  const meta = ACTOR_META[species] ?? ACTOR_META.snow_fox;
  const outfitColor = outfitOverride || meta.defaultOutfit;

  switch (species) {
    case 'snow_fox':
      return {
        nickname: 'snow_fox',
        mode: 'procedural',
        species: 'fox',
        hairStyle: 'short',
        hairColor: '#f1f5f9',
        skinColor: '#e0f2fe',
        outfitStyle: 'sweater',
        outfitColor,
        pantsColor: '#172554',
        accessory: 'none',
      };
    case 'fox_mom':
      return {
        nickname: 'fox_mom',
        mode: 'procedural',
        species: 'fox',
        hairStyle: 'short',
        hairColor: '#f8fafc',
        skinColor: '#fbcfe8',
        outfitStyle: 'cloak',
        outfitColor,
        pantsColor: '#6b0f2b',
        accessory: 'none',
      };
    case 'black_panther':
      return {
        nickname: 'black_panther',
        mode: 'procedural',
        species: 'cat',
        hairStyle: 'short',
        hairColor: '#232042',
        skinColor: '#3b3556',
        outfitStyle: 'cloak',
        outfitColor,
        pantsColor: '#1e1b4b',
        accessory: 'none',
      };
    case 'fold_cat':
      return {
        nickname: 'fold_cat',
        mode: 'procedural',
        species: 'cat',
        hairStyle: 'curly',
        hairColor: '#fff7ed',
        skinColor: '#ffedd5',
        outfitStyle: 'sweater',
        outfitColor,
        pantsColor: '#be185d',
        accessory: 'none',
      };
    case 'persian_cat':
      return {
        nickname: 'persian_cat',
        mode: 'procedural',
        species: 'cat',
        hairStyle: 'short',
        hairColor: '#fef3c7',
        skinColor: '#fffbeb',
        outfitStyle: 'cloak',
        outfitColor,
        pantsColor: '#4c1d95',
        accessory: 'none',
      };
    case 'angora_bunny':
      return {
        nickname: 'angora_bunny',
        mode: 'procedural',
        species: 'bunny',
        hairStyle: 'curly',
        hairColor: '#fdf4ff',
        skinColor: '#fbcfe8',
        outfitStyle: 'cloak',
        outfitColor,
        pantsColor: '#7e22ce',
        accessory: 'none',
      };
    case 'shiba_friend':
      return {
        nickname: 'shiba_friend',
        mode: 'procedural',
        species: 'fox',
        hairStyle: 'bob',
        hairColor: '#f59e0b',
        skinColor: '#fef3c7',
        outfitStyle: 'hoodie',
        outfitColor,
        pantsColor: '#1e3a5f',
        accessory: 'none',
      };
    case 'leopard_boss':
      return {
        nickname: 'leopard_boss',
        mode: 'procedural',
        species: 'wolf',
        hairStyle: 'short',
        hairColor: '#d97706',
        skinColor: '#fef3c7',
        outfitStyle: 'sweater',
        outfitColor,
        pantsColor: '#0f172a',
        accessory: 'none',
      };
    case 'wolf_officer':
      return {
        nickname: 'wolf_officer',
        mode: 'procedural',
        species: 'wolf',
        hairStyle: 'short',
        hairColor: '#64748b',
        skinColor: '#e2e8f0',
        outfitStyle: 'sweater',
        outfitColor,
        pantsColor: '#0f172a',
        accessory: 'none',
      };
    case 'golden_lion':
      return {
        nickname: 'golden_lion',
        mode: 'procedural',
        species: 'bear',
        hairStyle: 'short',
        hairColor: '#f59e0b',
        skinColor: '#fef3c7',
        outfitStyle: 'cloak',
        outfitColor,
        pantsColor: '#1e293b',
        accessory: 'none',
      };
    case 'shiba_hero':
      return {
        nickname: 'shiba_hero',
        mode: 'procedural',
        species: 'wolf',
        hairStyle: 'short',
        hairColor: '#ea580c',
        skinColor: '#ffedd5',
        outfitStyle: 'hoodie',
        outfitColor,
        pantsColor: '#1e293b',
        accessory: 'scarf',
      };
    case 'elder_shiba':
      return {
        nickname: 'elder_shiba',
        mode: 'procedural',
        species: 'bear',
        hairStyle: 'short',
        hairColor: '#cbd5e1',
        skinColor: '#f8fafc',
        outfitStyle: 'plaid',
        outfitColor,
        pantsColor: '#334155',
        accessory: 'none',
      };
    case 'hyena_raider':
      return {
        nickname: 'hyena_raider',
        mode: 'procedural',
        species: 'wolf',
        hairStyle: 'short',
        hairColor: '#b48a54',
        skinColor: '#e6cfa8',
        outfitStyle: 'hoodie',
        outfitColor,
        pantsColor: '#1f2937',
        accessory: 'none',
      };
    case 'zombie_hound':
    default:
      return {
        nickname: 'zombie_hound',
        mode: 'procedural',
        species: 'wolf',
        hairStyle: 'short',
        hairColor: '#78b8ad',
        skinColor: '#cbd5e1',
        outfitStyle: 'hoodie',
        outfitColor,
        pantsColor: '#1e293b',
        accessory: 'none',
      };
  }
}

// ============================================================================
// 72x96 Expressive Eye & Mouth Craft Helpers (Matches hiResCharacterSprites)
// ============================================================================

function drawGlossyAnimeEye72(
  c: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  dir: -1 | 1,
  irisMain: string,
  irisLight: string,
  options: {
    femaleLash?: boolean;
    felineSlit?: boolean;
    browColor?: string;
    sternBrow?: boolean;
    bigOwl?: boolean;
  } = {}
): void {
  const { femaleLash, felineSlit, browColor, sternBrow, bigOwl } = options;

  if (browColor) {
    if (sternBrow) {
      hline(c, ex - 3, ex + 3, ey - 4, browColor);
      px(c, ex - dir * 2, ey - 3, browColor);
    } else if (femaleLash) {
      hline(c, ex - 2, ex + 2, ey - 4, browColor);
    } else {
      hline(c, ex - 3, ex + 2, ey - 4, browColor);
    }
  }

  if (bigOwl) {
    // Soulful 6x6 glossy owl iris with warm amber depth & dual catchlights
    rect(c, ex - 3, ey - 3, 6, 6, '#181425');
    rect(c, ex - 2, ey - 2, 4, 4, irisMain);
    rect(c, ex - 2, ey + 1, 4, 1, irisLight);
    rect(c, ex - 1, ey - 1, 2, 2, '#181425');
    rect(c, ex - 2, ey - 2, 2, 2, '#ffffff');
    px(c, ex + 1, ey + 1, '#fef9c3');
    return;
  }

  // Upper lash line
  hline(c, ex - 3, ex + 2, ey - 3, '#181425');
  if (femaleLash) {
    // Graceful winged feminine eyelash flick
    px(c, dir === -1 ? ex - 3 : ex + 3, ey - 4, '#181425');
    px(c, dir === -1 ? ex - 4 : ex + 3, ey - 3, '#181425');
  }

  // Main glossy eye body
  rect(c, ex - 2, ey - 2, 5, 5, '#181425');
  rect(c, ex - 2, ey, 5, 3, irisMain);
  rect(c, ex - 1, ey + 2, 3, 1, irisLight);

  if (felineSlit) {
    rect(c, ex - 2, ey - 1, 5, 3, irisMain);
    rect(c, ex - 2, ey + 1, 5, 2, irisLight);
    rect(c, ex, ey - 2, 1, 5, '#090714');
  } else {
    rect(c, ex - 1, ey - 1, 2, 2, '#181425');
  }

  // Twin crisp catchlights
  rect(c, ex - 2, ey - 2, 2, 2, '#ffffff');
  px(c, ex + 2, ey + 2, '#fef9c3');
}

function drawBackHair72(
  c: CanvasRenderingContext2D,
  species: StoryActorSpecies,
  cx: number,
  headY: number,
  walkPhase: number
): void {
  const sway = walkPhase === 1 ? 1 : walkPhase === 3 ? -1 : 0;

  if (species === 'snow_fox') {
    const hair = makeRamp('#e2e8f0');
    // Flowing icy-silver long hair cascading gracefully behind shoulders
    for (const dir of [-1, 1] as const) {
      const tx = dir === -1 ? cx - 18 + sway : cx + 12 + sway;
      rect(c, tx, headY + 12, 6, 26, hair.base);
      rect(c, tx + (dir === -1 ? 1 : 2), headY + 14, 2, 20, hair.hi2);
      rect(c, tx + (dir === -1 ? 0 : 4), headY + 18, 2, 19, hair.sh);
      rect(c, tx + 1, headY + 37, 4, 3, hair.sh2);
    }
    rect(c, cx - 13 + sway, headY + 14, 26, 20, hair.sh);
  } else if (species === 'fox_mom') {
    const hair = makeRamp('#e2e8f0');
    // Elegant crown chignon / updo bun behind head
    fillEllipse(c, cx + 6, headY + 2, 7, 6, hair.base);
    fillEllipse(c, cx + 5, headY, 5, 3, hair.hi2);
    fillEllipse(c, cx + 7, headY + 5, 5, 2, hair.sh);
  } else if (species === 'black_panther') {
    const hair = makeRamp('#16132b');
    // Glamorous long wavy obsidian-indigo hair with glossy indigo sheen!
    rect(c, cx - 15 + sway, headY + 12, 30, 26, hair.base);
    for (const dir of [-1, 1] as const) {
      const tx = dir === -1 ? cx - 19 + sway : cx + 13 + sway;
      fillEllipse(c, tx + 3, headY + 22, 4, 11, hair.base);
      fillEllipse(c, tx + 3, headY + 33, 5, 6, hair.sh);
      rect(c, tx + (dir === -1 ? 2 : 3), headY + 17, 2, 14, '#4f46e5');
      px(c, tx + 3, headY + 19, '#818cf8');
    }
  } else if (species === 'fold_cat') {
    const hair = makeRamp('#ffedd5');
    for (const dir of [-1, 1] as const) {
      const tx = dir === -1 ? cx - 17 + sway : cx + 11 + sway;
      fillEllipse(c, tx + 3, headY + 18, 5, 7, hair.base);
      fillEllipse(c, tx + 3, headY + 26, 5, 5, hair.sh);
      fillEllipse(c, tx + 3, headY + 17, 3, 3, hair.hi2);
    }
  } else if (species === 'persian_cat') {
    const hair = makeRamp('#fef9c3');
    // Plush aristocratic Persian coiffure & extra cheek-fluff halo
    fillEllipse(c, cx, headY + 17, 17, 11, hair.base);
    fillEllipse(c, cx - 14, headY + 18, 4, 6, hair.hi2);
    fillEllipse(c, cx + 14, headY + 18, 4, 6, hair.sh);
  } else if (species === 'angora_bunny') {
    const hair = makeRamp('#fae8ff');
    for (const dir of [-1, 1] as const) {
      const tx = dir === -1 ? cx - 17 + sway : cx + 11 + sway;
      fillEllipse(c, tx + 3, headY + 17, 5, 6, hair.base);
      fillEllipse(c, tx + 3, headY + 25, 5, 5, hair.sh);
      fillEllipse(c, tx + 3, headY + 16, 3, 3, '#ffffff');
    }
  } else if (species === 'shiba_friend') {
    const hair = makeRamp('#fbbf24');
    for (const dir of [-1, 1] as const) {
      const tx = dir === -1 ? cx - 17 : cx + 12;
      rect(c, tx, headY + 11, 5, 16, hair.base);
      rect(c, tx + 1, headY + 13, 2, 10, hair.hi);
      rect(c, tx, headY + 24, 5, 3, hair.sh);
    }
  } else if (species === 'golden_lion') {
    // Lush, sculpted multi-tone scalloped LION MANE framing head & shoulders!
    const maneDeep = '#78350f';
    const maneMid = '#b45309';
    const maneWarm = '#d97706';
    const maneHi = '#f59e0b';
    const my = headY + 13;
    // Outer scalloped mane halo (organic rounded crown tufts — zero boxy rects!)
    fillEllipse(c, cx, my, 21, 19, maneDeep);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const tx = cx + Math.round(Math.cos(ang) * 18);
      const ty = my + Math.round(Math.sin(ang) * 16);
      fillEllipse(c, tx, ty, 5, 5, i < 5 ? maneDeep : maneMid);
    }
    fillEllipse(c, cx, my - 1, 19, 17, maneMid);
    fillEllipse(c, cx - 2, my - 3, 16, 14, maneWarm);
    // Sunlit crown mane highlights
    fillEllipse(c, cx - 5, headY - 2, 6, 4, maneHi);
    fillEllipse(c, cx + 4, headY - 2, 6, 4, maneHi);
    fillEllipse(c, cx, headY - 4, 7, 3, '#fbbf24');
    // Chest mane cascade overlapping collar
    fillEllipse(c, cx, headY + 27, 13, 6, maneMid);
    fillEllipse(c, cx, headY + 26, 9, 4, maneWarm);
  }
}

/**
 * Applies character-specific 72x96 front pixel craft on top of the un-outlined
 * hiResCharacterSprites base so every single story cast member has unmistakable
 * identity, gender craft, species markings & outfit accents!
 */
function applyMammalFrontCraft72(
  c: CanvasRenderingContext2D,
  species: StoryActorSpecies,
  outfitHex: string,
  walkPhase: number
): void {
  const meta = ACTOR_META[species] ?? ACTOR_META.snow_fox;
  if (!meta) return;
  const baseSp = meta.baseSpecies ?? 'fox';
  const profile = SPECIES_PROFILES[baseSp] ?? SPECIES_PROFILES.fox;
  if (!profile) return;
  const cx = 36;
  const bobY = walkPhase === 1 || walkPhase === 3 ? -2 : 0;
  const headY = profile.headTop + bobY;
  const eyeY = headY + (profile.eyeY - profile.headTop);
  const sep = Math.round(profile.eyeSep);
  const torsoTop = profile.torsoTop + bobY;
  const torsoBot = torsoTop + profile.torsoH;
  const out = makeRamp(outfitHex);

  const drawFemaleSkirtFlare = (skirtHex: string, hemAccent?: string) => {
    const sk = makeRamp(skirtHex);
    const skTop = torsoBot - 3;
    const skBot = torsoBot + 7;
    fillSculptedShape(
      c,
      cx,
      skTop,
      skBot,
      (t) => Math.round(profile.waistHalfW + 1 + t * 4),
      sk,
      { highlightRows: 1, shadowRows: 2, rimLeftHi: true }
    );
    // Subtle vertical skirt pleats
    for (const ox of [-6, -2, 2, 6]) {
      rect(c, cx + ox, skTop + 2, 1, 6, sk.sh2);
    }
    if (hemAccent) {
      hline(c, cx - profile.waistHalfW - 3, cx + profile.waistHalfW + 2, skBot - 1, hemAccent);
    }
  };

  switch (species) {
    case 'snow_fox': {
      // Recolor red-fox dark ear tips -> icy silver-slate Arctic Snow Fox tips!
      recolorPixelsInRect(c, cx - 22, headY - 13, 44, 7, '#1e293b', '#94a3b8', 24);
      // Soft silver bangs & cheek-framing side-locks
      const hair = makeRamp('#e2e8f0');
      rect(c, cx - 10, headY + 1, 20, 4, hair.base);
      rect(c, cx - 7, headY + 4, 4, 3, hair.base);
      rect(c, cx + 3, headY + 4, 4, 3, hair.base);
      hline(c, cx - 8, cx + 7, headY + 1, '#ffffff');
      for (const dir of [-1, 1] as const) {
        const sx = dir === -1 ? cx - 14 : cx + 11;
        rect(c, sx, headY + 7, 3, 15, hair.base);
        rect(c, sx + 1, headY + 8, 1, 10, '#ffffff');
      }
      // Cute ruby side hair-ribbon at right ear base
      rect(c, cx + 6, headY - 1, 6, 4, '#e11d48');
      rect(c, cx + 7, headY, 4, 2, '#fb7185');
      px(c, cx + 8, headY, '#ffffff');
      // Sapphire anime eyes with curved winged female eyelashes
      drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#2563eb', '#60a5fa', {
        femaleLash: true,
        browColor: '#94a3b8',
      });
      drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#2563eb', '#60a5fa', {
        femaleLash: true,
        browColor: '#94a3b8',
      });
      // Soft rosy lip tint
      hline(c, cx - 2, cx + 1, headY + (profile.mouthY - profile.headTop), '#fb7185');
      // Pleated navy academy skirt with golden hem stripe
      drawFemaleSkirtFlare('#172554', '#fbbf24');
      break;
    }

    case 'fox_mom': {
      recolorPixelsInRect(c, cx - 22, headY - 13, 44, 7, '#1e293b', '#cbd5e1', 24);
      // Graceful parted silver bangs + golden pearl & ruby hairpin
      rect(c, cx - 10, headY + 1, 20, 3, '#f1f5f9');
      rect(c, cx - 12, headY + 4, 4, 9, '#e2e8f0');
      rect(c, cx + 8, headY + 4, 4, 9, '#e2e8f0');
      rect(c, cx + 5, headY - 2, 7, 4, '#fbbf24');
      rect(c, cx + 7, headY - 1, 3, 2, '#e11d48');
      px(c, cx + 6, headY - 2, '#ffffff');
      // Warm violet-amethyst eyes with elegant lashes
      drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#7c3aed', '#c084fc', {
        femaleLash: true,
        browColor: '#94a3b8',
      });
      drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#7c3aed', '#c084fc', {
        femaleLash: true,
        browColor: '#94a3b8',
      });
      hline(c, cx - 2, cx + 1, headY + (profile.mouthY - profile.headTop), '#e11d48');
      // Luminous pearl necklace across collarbone
      for (const ox of [-5, -3, -1, 1, 3, 5]) {
        rect(c, cx + ox, torsoTop + 2 + (Math.abs(ox) <= 1 ? 1 : 0), 2, 2, '#f8fafc');
      }
      drawFemaleSkirtFlare('#6b0f2b', '#fef08a');
      break;
    }

    case 'black_panther': {
      // Sleek obsidian side-swept bangs & glamorous cheek-framing side-locks
      const hair = makeRamp('#16132b');
      rect(c, cx - 11, headY + 1, 22, 4, hair.base);
      rect(c, cx - 9, headY + 4, 7, 3, hair.base);
      rect(c, cx + 2, headY + 4, 9, 3, hair.base);
      hline(c, cx - 7, cx + 6, headY + 2, '#4f46e5');
      for (const dir of [-1, 1] as const) {
        const sx = dir === -1 ? cx - 14 : cx + 11;
        rect(c, sx, headY + 7, 3, 15, hair.base);
        rect(c, sx + 1, headY + 9, 1, 9, '#4f46e5');
      }
      // Shimmering gold ear-cuff on left ear!
      rect(c, cx - 14, headY - 4, 3, 4, '#fbbf24');
      px(c, cx - 14, headY - 4, '#fef9c3');
      // Piercing golden-amber feline slit eyes + sharp winged eyeliner!
      drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#f59e0b', '#fef08a', {
        femaleLash: true,
        felineSlit: true,
        browColor: '#090714',
      });
      drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#f59e0b', '#fef08a', {
        femaleLash: true,
        felineSlit: true,
        browColor: '#090714',
      });
      // Tasteful crimson lip accent
      hline(c, cx - 2, cx + 1, headY + (profile.mouthY - profile.headTop), '#e11d48');
      drawFemaleSkirtFlare('#1e1b4b', '#f59e0b');
      break;
    }

    case 'fold_cat': {
      // Erase tall upright cat ear tips cleanly & sculpt adorable folded Scottish Fold ears!
      c.clearRect(cx - 18, headY - 11, 36, 11);
      const fur = makeRamp('#fff7ed');
      for (const dir of [-1, 1] as const) {
        const ex = dir === -1 ? cx - 14 : cx + 8;
        fillEllipse(c, ex + 3, headY + 3, 5, 4, fur.base);
        fillEllipse(c, ex + 3, headY + 2, 4, 2, '#ffffff');
        rect(c, ex + (dir === -1 ? 2 : 1), headY + 4, 3, 2, '#fbcfe8');
      }
      // Sweet curly bangs & pink ribbon hairbow
      rect(c, cx - 10, headY + 1, 20, 4, '#ffedd5');
      hline(c, cx - 8, cx + 7, headY + 2, '#ffffff');
      rect(c, cx + 4, headY - 2, 7, 4, '#f43f5e');
      rect(c, cx + 5, headY - 1, 5, 2, '#fda4af');
      px(c, cx + 7, headY - 1, '#ffffff');
      // Rose-magenta glossy eyes with winged lashes
      drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#db2777', '#f9a8d4', {
        femaleLash: true,
        browColor: '#fdba74',
      });
      drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#db2777', '#f9a8d4', {
        femaleLash: true,
        browColor: '#fdba74',
      });
      drawFemaleSkirtFlare('#ec4899', '#fff1f2');
      break;
    }

    case 'persian_cat': {
      // Aristocratic cream coiffure + pearl-gold hair ornament
      rect(c, cx - 10, headY + 1, 20, 3, '#fef9c3');
      hline(c, cx - 8, cx + 7, headY + 1, '#ffffff');
      // Mini pearl tiara accent between ears
      rect(c, cx - 5, headY - 3, 10, 3, '#facc15');
      rect(c, cx - 2, headY - 5, 4, 3, '#fef08a');
      rect(c, cx - 1, headY - 4, 2, 2, '#ffffff');
      // Emerald-jade luminous eyes with winged lashes
      drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#059669', '#6ee7b7', {
        femaleLash: true,
        browColor: '#eab308',
      });
      drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#059669', '#6ee7b7', {
        femaleLash: true,
        browColor: '#eab308',
      });
      hline(c, cx - 2, cx + 1, headY + (profile.mouthY - profile.headTop), '#e11d48');
      // Pearl necklace
      for (const ox of [-5, -3, -1, 1, 3, 5]) {
        rect(c, cx + ox, torsoTop + 2 + (Math.abs(ox) <= 1 ? 1 : 0), 2, 2, '#ffffff');
      }
      drawFemaleSkirtFlare('#4c1d95', '#fef08a');
      break;
    }

    case 'angora_bunny': {
      // Twin cute pink silk bows tied right at tall rabbit ear bases!
      for (const dir of [-1, 1] as const) {
        const bx = dir === -1 ? cx - 12 : cx + 6;
        rect(c, bx, headY - 3, 6, 4, '#ec4899');
        rect(c, bx + 1, headY - 2, 4, 2, '#f9a8d4');
        px(c, bx + 2, headY - 2, '#ffffff');
      }
      // Pastel bangs & cheek locks
      rect(c, cx - 9, headY + 1, 18, 3, '#fae8ff');
      hline(c, cx - 7, cx + 6, headY + 1, '#ffffff');
      // Glossy berry-pink eyes with winged lashes
      drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#ec4899', '#fbcfe8', {
        femaleLash: true,
        browColor: '#e879f9',
      });
      drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#ec4899', '#fbcfe8', {
        femaleLash: true,
        browColor: '#e879f9',
      });
      drawFemaleSkirtFlare('#7e22ce', '#fbcfe8');
      break;
    }

    case 'shiba_friend': {
      // Recolor red-fox black ear tips -> warm amber Shiba ear tips!
      recolorPixelsInRect(c, cx - 22, headY - 13, 44, 7, '#1e293b', '#d97706', 24);
      // Iconic Shiba cream brow dots + sporty bob hair + sky-blue hairclip!
      rect(c, cx - sep - 1, eyeY - 6, 3, 2, '#fffbeb');
      rect(c, cx + sep - 1, eyeY - 6, 3, 2, '#fffbeb');
      rect(c, cx + 5, headY + 1, 5, 2, '#38bdf8');
      px(c, cx + 6, headY + 1, '#e0f2fe');
      // Warm amber cheerful female eyes
      drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#92400e', '#f59e0b', {
        femaleLash: true,
      });
      drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#92400e', '#f59e0b', {
        femaleLash: true,
      });
      drawFemaleSkirtFlare('#1e3a5f', '#fde047');
      break;
    }

    case 'leopard_boss': {
      // Soften tall pointed wolf ear tips into sleek rounded leopard ears!
      c.clearRect(cx - 22, headY - 14, 44, 11);
      const fur = makeRamp('#d97706');
      for (const dir of [-1, 1] as const) {
        const ecx = cx + dir * 11;
        fillEllipse(c, ecx, headY - 1, 5, 5, fur.base);
        fillEllipse(c, ecx - dir, headY - 3, 3, 2, fur.hi);
        fillEllipse(c, ecx, headY, 3, 3, '#fef3c7');
      }
      // Slicked-back executive amber crown hair
      rect(c, cx - 10, headY, 20, 3, '#92400e');
      hline(c, cx - 7, cx + 6, headY + 1, '#f59e0b');
      // Crisp dark-chocolate leopard rosette spots on forehead & cheeks!
      const spot = '#451a03';
      rect(c, cx - 10, headY + 5, 3, 2, spot);
      rect(c, cx - 3, headY + 4, 3, 2, spot);
      rect(c, cx + 6, headY + 5, 3, 2, spot);
      rect(c, cx - 12, headY + 12, 2, 2, spot);
      rect(c, cx + 10, headY + 12, 2, 2, spot);
      // Fierce golden-amber feline slit eyes with commanding executive brows
      drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#d97706', '#fde047', {
        felineSlit: true,
        browColor: '#451a03',
        sternBrow: true,
      });
      drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#d97706', '#fde047', {
        felineSlit: true,
        browColor: '#451a03',
        sternBrow: true,
      });
      // Replace wolf collar fluff with sharp CEO double-breasted suit lapels + golden necktie!
      rect(c, cx - 11, torsoTop - 1, 22, 13, out.base);
      rect(c, cx - 6, torsoTop, 12, 7, '#f8fafc'); // Crisp white dress shirt V
      // Suit lapels
      rect(c, cx - 9, torsoTop, 4, 11, out.sh2);
      rect(c, cx + 5, torsoTop, 4, 11, out.sh2);
      // Golden silk necktie + gold tie-bar + white pocket square
      rect(c, cx - 2, torsoTop + 1, 4, 3, '#f59e0b');
      rect(c, cx - 1, torsoTop + 4, 2, 9, '#fbbf24');
      hline(c, cx - 2, cx + 1, torsoTop + 8, '#fef9c3');
      rect(c, cx + 5, torsoTop + 5, 4, 2, '#f8fafc');
      // Brass suit buttons
      rect(c, cx - 4, torsoTop + 11, 2, 2, '#fbbf24');
      rect(c, cx + 3, torsoTop + 11, 2, 2, '#fbbf24');
      break;
    }

    case 'wolf_officer': {
      // Crisp golden shoulder epaulets & brass inspector chest badge!
      rect(c, cx - 13, torsoTop, 5, 3, '#fbbf24');
      hline(c, cx - 12, cx - 9, torsoTop, '#fef08a');
      rect(c, cx + 8, torsoTop, 5, 3, '#fbbf24');
      hline(c, cx + 9, cx + 12, torsoTop, '#fef08a');
      // Officer brass shield badge on right chest
      rect(c, cx + 4, torsoTop + 6, 5, 5, '#d97706');
      rect(c, cx + 5, torsoTop + 7, 3, 3, '#fef08a');
      // Neat crimson-gold inspector tie
      rect(c, cx - 1, torsoTop + 4, 2, 9, '#f59e0b');
      break;
    }

    case 'golden_lion': {
      // Sculpted warm lion mane crown tufts & cheek locks framing the bear-base face!
      rect(c, cx - 8, headY - 2, 16, 4, '#b45309');
      rect(c, cx - 5, headY - 3, 10, 3, '#d97706');
      rect(c, cx - 2, headY - 1, 4, 3, '#f59e0b');
      // Proud amber-gold lion eyes + noble brows
      drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#b45309', '#fcd34d', {
        browColor: '#78350f',
        sternBrow: true,
      });
      drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#b45309', '#fcd34d', {
        browColor: '#78350f',
        sternBrow: true,
      });
      // Royal golden epaulets & brass medallion on chest
      rect(c, cx - 14, torsoTop, 6, 3, '#fbbf24');
      rect(c, cx + 8, torsoTop, 6, 3, '#fbbf24');
      rect(c, cx - 2, torsoTop + 5, 4, 4, '#fbbf24');
      rect(c, cx - 1, torsoTop + 6, 2, 2, '#fef9c3');
      break;
    }

    case 'shiba_hero': {
      // Recolor silver wolf ear tips -> warm rust-amber Shiba tips!
      recolorPixelsInRect(c, cx - 22, headY - 14, 44, 8, '#f1f5f9', '#c2410c', 36);
      recolorPixelsInRect(c, cx - 22, headY - 14, 44, 8, '#cbd5e1', '#ea580c', 36);
      // Iconic Shiba cream eyebrow dots + spiky rust forelock
      rect(c, cx - sep - 1, eyeY - 5, 3, 2, '#fffbeb');
      rect(c, cx + sep - 1, eyeY - 5, 3, 2, '#fffbeb');
      rect(c, cx - 4, headY - 2, 8, 3, '#ea580c');
      rect(c, cx - 2, headY - 3, 4, 2, '#fdba74');
      // Determined warm dark-amber hero eyes
      drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#78350f', '#f59e0b', {
        browColor: '#9a3412',
      });
      drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#78350f', '#f59e0b', {
        browColor: '#9a3412',
      });
      break;
    }

    case 'elder_shiba': {
      // Replace rounded bear ears with perky silver-ivory Shiba elder ears!
      c.clearRect(cx - 20, headY - 6, 12, 11);
      c.clearRect(cx + 8, headY - 6, 12, 11);
      const fur = makeRamp('#cbd5e1');
      for (const dir of [-1, 1] as const) {
        for (let row = 0; row < 11; row++) {
          const y = headY - 8 + row;
          const w = Math.max(2, Math.round(2 + (row / 10) * 8));
          const ox = 5 + Math.round((1 - row / 10) * 4);
          const x = dir === -1 ? cx - ox - w : cx + ox;
          rect(c, x, y, w, 1, row < 3 ? '#ffffff' : fur.base);
          if (row >= 4 && w >= 5) {
            rect(c, x + 2, y, w - 4, 1, '#f1f5f9');
          }
        }
      }
      // Fluffy white grandfather eyebrows + gentle crinkled smiling eyes!
      rect(c, cx - sep - 3, eyeY - 5, 7, 3, '#ffffff');
      hline(c, cx - sep - 2, cx - sep + 2, eyeY - 2, '#94a3b8');
      rect(c, cx + sep - 3, eyeY - 5, 7, 3, '#ffffff');
      hline(c, cx + sep - 2, cx + sep + 2, eyeY - 2, '#94a3b8');
      // Warm kindly crinkled smile eyes
      rect(c, cx - sep - 3, eyeY - 2, 6, 5, '#cbd5e1');
      rect(c, cx + sep - 3, eyeY - 2, 6, 5, '#cbd5e1');
      hline(c, cx - sep - 2, cx - sep + 2, eyeY, '#1e293b');
      hline(c, cx - sep - 1, cx - sep + 1, eyeY - 1, '#1e293b');
      hline(c, cx + sep - 2, cx + sep + 2, eyeY, '#1e293b');
      hline(c, cx + sep - 1, cx + sep + 1, eyeY - 1, '#1e293b');
      // Soft silver elder chin beard & cozy amber neckerchief
      fillEllipse(c, cx, headY + 24, 6, 3, '#f8fafc');
      fillEllipse(c, cx, headY + 23, 4, 2, '#ffffff');
      rect(c, cx - 10, torsoTop - 1, 20, 4, '#f59e0b');
      hline(c, cx - 9, cx + 8, torsoTop - 1, '#fde047');
      rect(c, cx + 2, torsoTop + 3, 4, 6, '#d97706');
      break;
    }

    case 'hyena_raider': {
      // Replace tall wolf ears with rounded spotted hyena ears + scruffy charcoal mohawk!
      c.clearRect(cx - 22, headY - 14, 44, 11);
      const fur = makeRamp('#b48a54');
      for (const dir of [-1, 1] as const) {
        const ecx = cx + dir * 12;
        fillEllipse(c, ecx, headY - 1, 5, 5, fur.base);
        fillEllipse(c, ecx, headY, 3, 3, '#374151');
      }
      // Spiked charcoal mohawk crest
      rect(c, cx - 5, headY - 7, 10, 8, '#1f2937');
      rect(c, cx - 4, headY - 10, 3, 4, '#1f2937');
      rect(c, cx + 1, headY - 11, 3, 5, '#374151');
      // Charcoal hyena spots on forehead & cheeks
      rect(c, cx - 10, headY + 5, 3, 2, '#1f2937');
      rect(c, cx + 7, headY + 5, 3, 2, '#1f2937');
      rect(c, cx - 11, headY + 13, 2, 2, '#1f2937');
      rect(c, cx + 9, headY + 13, 2, 2, '#1f2937');
      // Mischievous amber eyes & toothy grin
      drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#f59e0b', '#fde047', {
        browColor: '#1f2937',
        sternBrow: true,
      });
      drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#f59e0b', '#fde047', {
        browColor: '#1f2937',
        sternBrow: true,
      });
      // Rugged stitched jacket patches over chest
      rect(c, cx - 10, torsoTop + 7, 6, 5, '#b45309');
      hline(c, cx - 9, cx - 5, torsoTop + 7, '#d97706');
      rect(c, cx + 4, torsoTop + 10, 5, 5, '#78350f');
      break;
    }

    case 'zombie_hound': {
      // Jagged tattered notch on right ear tip
      c.clearRect(cx + 12, headY - 9, 6, 4);
      // Pale icy frost fracture lines on left cheek
      rect(c, cx - 11, headY + 13, 4, 1, '#e0f2fe');
      rect(c, cx - 9, headY + 14, 2, 3, '#67e8f9');
      // Eerie glowing crimson-amber pixel eyes!
      for (const dir of [-1, 1] as const) {
        const ex = cx + dir * sep;
        rect(c, ex - 3, eyeY - 2, 6, 5, '#181425');
        rect(c, ex - 2, eyeY - 1, 4, 3, '#ef4444');
        rect(c, ex - 1, eyeY, 2, 2, '#fbbf24');
        px(c, ex - 2, eyeY - 1, '#fef9c3');
      }
      // Torn crimson collar & broken steel tag on chest
      rect(c, cx - 11, torsoTop - 1, 22, 4, '#7f1d1d');
      hline(c, cx - 10, cx + 9, torsoTop - 1, '#ef4444');
      rect(c, cx - 2, torsoTop + 3, 4, 4, '#94a3b8');
      rect(c, cx - 1, torsoTop + 7, 2, 3, '#cbd5e1');
      break;
    }

    default:
      break;
  }
}

// ============================================================================
// Bespoke 72x96 Avian Sprites (owl_teacher, courier_owl, peacock_fiance)
// Exact same 5-tone ramps, sculpted silhouettes, glossy eyes & 1px outline!
// ============================================================================

function drawAvianBase72x96(
  c: CanvasRenderingContext2D,
  species: 'owl_teacher' | 'courier_owl' | 'peacock_fiance',
  outfitHex: string,
  walkPhase: number
): void {
  const cx = 36;
  const bobY = walkPhase === 1 || walkPhase === 3 ? -2 : 0;
  const leftLegY = walkPhase === 1 ? -2 : walkPhase === 3 ? 1 : 0;
  const rightLegY = walkPhase === 3 ? -2 : walkPhase === 1 ? 1 : 0;
  const armSwing = walkPhase === 1 ? 1 : walkPhase === 3 ? -1 : 0;

  if (species === 'peacock_fiance') {
    const feather = makeRamp('#0284c7');
    const teal = makeRamp('#0f766e');
    const out = makeRamp(outfitHex);
    const pants = makeRamp('#0f172a');
    const headY = 21 + bobY;
    const headH = 23;
    const headBot = headY + headH;
    const torsoTop = 44 + bobY;
    const torsoH = 24;
    const torsoBot = torsoTop + torsoH;
    const legTop = 68;
    const legH = 21;

    // 1. Lush Iridescent Peacock Tail Fan behind body (animated gentle shimmer with walkPhase)
    const fanOffsets: [number, number, number][] = [
      [-23, -10, -1],
      [-15, -20, 0],
      [0, -24, 0],
      [15, -20, 0],
      [23, -10, 1],
    ];
    const fanShift = walkPhase === 1 ? 1 : walkPhase === 3 ? -1 : 0;
    for (let i = 0; i < fanOffsets.length; i++) {
      const [ox, oy] = fanOffsets[i];
      const fx = cx + ox + fanShift;
      const fy = torsoBot - 6 + oy;
      drawPixelLine(c, cx, torsoBot - 4, fx, fy, 3, i % 2 === 0 ? teal.base : feather.sh);
      // Radiant golden-emerald eyespot medallion
      fillEllipse(c, fx, fy, 5, 5, '#0d9488');
      fillEllipse(c, fx, fy, 3, 3, '#fbbf24');
      rect(c, fx - 1, fy - 1, 2, 2, '#1d4ed8');
      px(c, fx - 1, fy - 1, '#fef9c3');
    }

    // 2. Slender aristocratic legs & polished oxfords (feet ground at y = 89)
    for (const side of [-1, 1] as const) {
      const dy = side === -1 ? leftLegY : rightLegY;
      const lx = side === -1 ? cx - 7 : cx + 2;
      rect(c, lx, legTop + dy, 5, legH - 4, pants.base);
      rect(c, lx + 1, legTop + dy, 2, legH - 5, pants.hi);
      // Polished black dress oxford
      const fy = legTop + legH - 5 + dy;
      const fx = side === -1 ? lx - 1 : lx;
      rect(c, fx, fy, 7, 5, '#0f172a');
      rect(c, fx + 1, fy + 1, 4, 1, '#475569');
      hline(c, fx, fx + 6, fy + 4, '#020617');
    }

    // 3. Tailored aristocratic midnight-indigo tuxedo torso
    rect(c, cx - 3, torsoTop - 2, 6, 4, feather.base);
    fillSculptedShape(
      c,
      cx,
      torsoTop,
      torsoBot,
      (t) => Math.max(8, 11 * (1 - t * 0.18)),
      out,
      { highlightRows: 2, shadowRows: 3, rimLeftHi: true }
    );
    // Peaked satin lapels & burgundy silk cravat with emerald-gold brooch!
    rect(c, cx - 6, torsoTop, 3, 12, '#312e81');
    rect(c, cx + 3, torsoTop, 3, 12, '#312e81');
    rect(c, cx - 3, torsoTop + 1, 6, 9, '#9f1239');
    rect(c, cx - 2, torsoTop + 2, 4, 6, '#e11d48');
    rect(c, cx - 1, torsoTop + 4, 2, 2, '#fbbf24');
    px(c, cx, torsoTop + 4, '#34d399');
    rect(c, cx + 4, torsoTop + 5, 3, 2, '#f43f5e'); // crimson pocket square
    // Gold tuxedo clasp & belt
    hline(c, cx - 9, cx + 8, torsoBot - 3, '#0f172a');
    rect(c, cx - 2, torsoBot - 3, 4, 2, '#fbbf24');

    // 4. Folded azure-tipped wing-sleeves
    for (const side of [-1, 1] as const) {
      const sw = side === -1 ? armSwing : -armSwing;
      const ax = side === -1 ? cx - 14 : cx + 10;
      const ay = torsoTop + 2 + sw;
      rect(c, ax, ay, 4, 12, out.base);
      rect(c, ax + (side === -1 ? 1 : 0), ay, 2, 10, out.hi);
      // Graceful feathered wing-tip cuff
      rect(c, ax, ay + 11, 4, 5, feather.base);
      rect(c, ax + 1, ay + 12, 2, 3, '#38bdf8');
      px(c, ax + (side === -1 ? 0 : 3), ay + 15, '#10b981');
    }

    // 5. Ornate 3-stem Golden Peacock Crown Crest (strictly avian — ZERO mammal ears!)
    const stems: [number, number][] = [
      [-6, 10],
      [0, 13],
      [6, 10],
    ];
    for (const [dx, sh] of stems) {
      drawPixelLine(c, cx + dx * 0.4, headY + 1, cx + dx, headY - sh, 1, '#0f766e');
      fillEllipse(c, cx + dx, headY - sh - 2, 3, 3, '#fbbf24');
      rect(c, cx + dx - 1, headY - sh - 3, 2, 2, '#10b981');
      px(c, cx + dx - 1, headY - sh - 3, '#fef9c3');
    }

    // 6. Sculpted Royal Sapphire Avian Head
    fillSculptedShape(
      c,
      cx,
      headY,
      headBot,
      (t) => {
        if (t < 0.3) return 12 * (0.64 + (t / 0.3) * 0.36);
        const u = (t - 0.3) / 0.7;
        return 12 * (1.0 - u * 0.38);
      },
      feather,
      { highlightRows: 3, shadowRows: 3, rimLeftHi: true }
    );
    // Snowy white peacock facial lore patches framing eyes
    fillEllipse(c, cx - 6, headY + 13, 4, 3, '#f8fafc');
    fillEllipse(c, cx + 6, headY + 13, 4, 3, '#f8fafc');
    // Swept noble sapphire bangs
    rect(c, cx - 8, headY + 1, 16, 4, '#0369a1');
    hline(c, cx - 5, cx + 4, headY + 2, '#67e8f9');

    // 7. Aristocratic Golden-Amber Eyes & Sculpted Golden Beak
    const eyeY = headY + 12;
    drawGlossyAnimeEye72(c, cx - 6, eyeY, -1, '#d97706', '#fef08a', {
      browColor: '#134e4a',
      sternBrow: true,
    });
    drawGlossyAnimeEye72(c, cx + 6, eyeY, 1, '#d97706', '#fef08a', {
      browColor: '#134e4a',
      sternBrow: true,
    });
    // Sculpted diamond golden beak
    rect(c, cx - 3, headY + 16, 6, 3, '#f59e0b');
    rect(c, cx - 2, headY + 15, 4, 2, '#fef08a');
    rect(c, cx - 2, headY + 19, 4, 2, '#b45309');
    rect(c, cx - 1, headY + 21, 2, 1, '#92400e');
    return;
  }

  // ==================== OWL_TEACHER (伯恩!) & COURIER_OWL (阿邮!) ====================
  const isTeacher = species === 'owl_teacher';
  const plumage = makeRamp(isTeacher ? '#a3521c' : '#92400e');
  const disc = makeRamp('#fef3c7');
  const out = makeRamp(outfitHex);
  const pants = makeRamp('#1e293b');

  const headY = (isTeacher ? 22 : 25) + bobY;
  const headH = isTeacher ? 25 : 23;
  const headBot = headY + headH;
  const headHW = isTeacher ? 15 : 14;
  const torsoTop = (isTeacher ? 47 : 48) + bobY;
  const torsoH = isTeacher ? 24 : 22;
  const torsoBot = torsoTop + torsoH;
  const shHW = isTeacher ? 12 : 10;
  const legTop = isTeacher ? 71 : 70;
  const legH = isTeacher ? 18 : 19;

  // 1. Short Layered Feathered Owl Tail peeking behind hip
  const tailSway = walkPhase === 1 ? 1 : walkPhase === 3 ? -1 : 0;
  fillEllipse(c, cx - shHW - 2 + tailSway, torsoBot - 2, 6, 4, plumage.sh);
  rect(c, cx - shHW - 7 + tailSway, torsoBot - 3, 5, 2, plumage.base);
  rect(c, cx - shHW - 6 + tailSway, torsoBot - 1, 5, 2, plumage.sh2);

  // 2. Legs & Polished Traveler Boots / Courier Sneakers (feet ground at y = 89)
  for (const side of [-1, 1] as const) {
    const dy = side === -1 ? leftLegY : rightLegY;
    const legW = isTeacher ? 7 : 6;
    const lx = side === -1 ? cx - legW - 1 : cx + 1;
    rect(c, lx, legTop + dy, legW, legH - 5, pants.base);
    rect(c, lx + 1, legTop + dy, 2, legH - 6, pants.hi);
    // Footwear
    const fy = legTop + legH - 6 + dy;
    const fw = legW + 2;
    const fx = side === -1 ? lx - 1 : lx;
    if (isTeacher) {
      // Warm mahogany traveler oxfords with brass buckle gleam
      rect(c, fx, fy, fw, 6, '#451a03');
      rect(c, fx + 1, fy + 1, fw - 2, 2, '#78350f');
      rect(c, fx + 2, fy + 1, 2, 1, '#b45309');
      hline(c, fx, fx + fw - 1, fy + 5, '#23140e');
    } else {
      // Crisp sky-blue & white courier sneakers
      rect(c, fx, fy, fw, 6, '#0369a1');
      rect(c, fx + 1, fy + 1, fw - 2, 2, '#38bdf8');
      hline(c, fx, fx + fw - 1, fy + 4, '#f8fafc');
      hline(c, fx, fx + fw - 1, fy + 5, '#94a3b8');
    }
  }

  // 3. Sculpted Cozy Owl Torso & Tailored Coat / Courier Jacket
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => {
      const w = shHW + Math.sin(t * Math.PI) * (isTeacher ? 1.8 : 1.0);
      return Math.max(8, w);
    },
    out,
    { highlightRows: 2, shadowRows: 3, rimLeftHi: true }
  );

  if (isTeacher) {
    // Distinguished railway scholar/traveler tweed coat (perfect for 伯恩!)
    // Warm cream collared shirt + chestnut knit vest + striped gold-burgundy tie
    rect(c, cx - 6, torsoTop, 12, torsoH - 4, '#78350f');
    rect(c, cx - 5, torsoTop + 1, 10, torsoH - 6, '#92400e');
    // Crisp white shirt collar
    rect(c, cx - 5, torsoTop, 10, 4, '#fef3c7');
    // Striped scholar tie
    rect(c, cx - 2, torsoTop + 1, 4, 3, '#b91c1c');
    rect(c, cx - 1, torsoTop + 4, 2, 9, '#991b1b');
    hline(c, cx - 1, cx, torsoTop + 6, '#fbbf24');
    hline(c, cx - 1, cx, torsoTop + 10, '#fbbf24');
    // Coat lapels framing vest
    rect(c, cx - 8, torsoTop + 1, 3, 14, out.hi);
    rect(c, cx + 5, torsoTop + 1, 3, 14, out.hi);
    // Gleaming brass pocketwatch chain draped across vest (伯恩's 老怀表!)
    hline(c, cx - 4, cx + 4, torsoTop + 14, '#fbbf24');
    px(c, cx - 5, torsoTop + 13, '#fef08a');
    px(c, cx + 5, torsoTop + 13, '#fef08a');
    px(c, cx, torsoTop + 15, '#f59e0b');
    // Tiny crimson grading pen / train ticket peeking from breast pocket
    rect(c, cx + 6, torsoTop + 4, 2, 4, '#ef4444');
    px(c, cx + 6, torsoTop + 4, '#fef08a');
    // Leather coat belt
    hline(c, cx - shHW + 1, cx + shHW - 2, torsoBot - 3, '#3b2010');
    rect(c, cx - 2, torsoBot - 3, 4, 2, '#fbbf24');
  } else {
    // Courier Owl sky-blue zippered postal jacket + leather crossbody mailbag!
    rect(c, cx - 1, torsoTop + 1, 2, torsoH - 3, '#e0f2fe'); // center zipper
    rect(c, cx - 5, torsoTop, 10, 3, '#0369a1'); // jacket collar
    // Diagonal chestnut leather mailbag strap
    drawPixelLine(c, cx - 8, torsoTop + 1, cx + 8, torsoBot - 5, 2, '#78350f');
    drawPixelLine(c, cx - 8, torsoTop, cx + 7, torsoBot - 6, 1, '#b45309');
    // Stitched leather satchel bag on right hip
    rect(c, cx + 4, torsoBot - 9, 9, 9, '#92400e');
    rect(c, cx + 5, torsoBot - 8, 7, 3, '#b45309');
    rect(c, cx + 7, torsoBot - 5, 3, 2, '#fde047'); // brass clasp
  }

  // 4. Folded Feathered Owl Wing-Sleeves (layered scalloped plumage along sides!)
  for (const side of [-1, 1] as const) {
    const sw = side === -1 ? armSwing : -armSwing;
    const armW = isTeacher ? 5 : 4;
    const ax = side === -1 ? cx - shHW - armW + 1 : cx + shHW - 1;
    const ay = torsoTop + 2 + sw;
    // Coat sleeve upper
    rect(c, ax, ay, armW, 11, out.base);
    rect(c, ax, ay, armW, 2, out.hi);
    rect(c, ax + (side === -1 ? 0 : armW - 1), ay + 1, 1, 10, out.sh);
    // Scalloped feathered owl wing-tips emerging cleanly from sleeve cuff!
    rect(c, ax, ay + 10, armW, 6, plumage.base);
    rect(c, ax + 1, ay + 11, armW - 2, 3, plumage.hi);
    px(c, ax, ay + 15, plumage.sh2);
    px(c, ax + armW - 1, ay + 15, plumage.sh2);
    // Subtle dark feather barring
    hline(c, ax, ax + armW - 1, ay + 13, plumage.sh);
  }

  // 5. Swept Feathered Owl Ear-Tufts (Plumicorns — strictly avian feathers, ZERO mammal ears!)
  for (const dir of [-1, 1] as const) {
    const baseX = cx + dir * (headHW - 5);
    drawPixelLine(c, baseX, headY + 2, baseX + dir * 7, headY - 6, 4, plumage.sh);
    drawPixelLine(c, baseX, headY + 1, baseX + dir * 6, headY - 6, 2, plumage.base);
    drawPixelLine(c, baseX + dir, headY, baseX + dir * 5, headY - 5, 1, plumage.hi);
    // Feathered tip flecks
    px(c, baseX + dir * 7, headY - 7, plumage.sh2);
  }

  // 6. Sculpted Rounded Avian Owl Head Dome
  fillSculptedShape(
    c,
    cx,
    headY,
    headBot,
    (t) => {
      const dome = Math.sin(Math.pow(t, 0.88) * Math.PI);
      return headHW * (0.54 + dome * 0.48);
    },
    plumage,
    { highlightRows: 3, shadowRows: 3, rimLeftHi: true }
  );

  // Delicate dappled owl crown plumage flecks
  px(c, cx - 6, headY + 3, plumage.hi2);
  px(c, cx - 1, headY + 2, plumage.hi2);
  px(c, cx + 5, headY + 3, plumage.hi2);

  // 7. Heart-Shaped Cream Owl Facial Disc (signature organic owl mask!)
  const eyeY = headY + (isTeacher ? 12 : 11);
  fillEllipse(c, cx - 6, eyeY + 1, 6, 6, disc.base);
  fillEllipse(c, cx + 6, eyeY + 1, 6, 6, disc.base);
  fillEllipse(c, cx, eyeY + 4, 8, 5, disc.base);
  fillEllipse(c, cx - 5, eyeY - 1, 4, 3, disc.hi2);
  fillEllipse(c, cx + 5, eyeY - 1, 4, 3, disc.hi2);
  // Warm feathered V-brow ridge dipping between the facial discs
  rect(c, cx - 2, headY + 5, 4, 4, plumage.base);
  rect(c, cx - 1, headY + 8, 2, 2, plumage.sh);
  // Feathered facial disc outer scallop shadow
  hline(c, cx - 7, cx + 6, eyeY + 9, disc.sh);

  // 8. Big Soulful Glossy Owl Eyes!
  const sep = 6;
  if (isTeacher) {
    drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#d97706', '#fef08a', { bigOwl: true });
    drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#d97706', '#fef08a', { bigOwl: true });
    // Crisp Round Golden Spectacles (pure pixel hline/rect frames)
    const lw = 8;
    const lh = 8;
    for (const dir of [-1, 1] as const) {
      const gx = Math.round(cx + dir * sep - lw / 2);
      const gy = eyeY - 4;
      // Subtle top-left spectacle lens glint
      px(c, gx + 1, gy + 1, '#e0f2fe');
      // Rounded golden spectacle rim
      hline(c, gx + 1, gx + lw - 2, gy, '#fbbf24');
      hline(c, gx + 1, gx + lw - 2, gy + lh - 1, '#ca8a04');
      rect(c, gx, gy + 1, 1, lh - 2, '#f59e0b');
      rect(c, gx + lw - 1, gy + 1, 1, lh - 2, '#f59e0b');
    }
    // Golden spectacle bridge
    hline(c, cx - sep + 4, cx + sep - 4, eyeY - 1, '#fbbf24');
  } else {
    drawGlossyAnimeEye72(c, cx - sep, eyeY, -1, '#334155', '#94a3b8', { bigOwl: true });
    drawGlossyAnimeEye72(c, cx + sep, eyeY, 1, '#334155', '#94a3b8', { bigOwl: true });
  }

  // 9. Rosy warm cheek accents & Sculpted Curved Golden Owl Beak!
  rect(c, cx - 11, eyeY + 4, 3, 2, '#fca5a5');
  rect(c, cx + 8, eyeY + 4, 3, 2, '#fca5a5');
  // Diamond curved beak nestled right between the two facial discs
  const beakY = eyeY + 3;
  rect(c, cx - 3, beakY, 6, 3, '#f59e0b');
  rect(c, cx - 2, beakY - 1, 4, 2, '#fef08a');
  rect(c, cx - 2, beakY + 3, 4, 2, '#d97706');
  rect(c, cx - 1, beakY + 4, 2, 2, '#b45309');

  // 10. Jaunty Sky-Blue Postal Courier Cap for courier_owl (阿邮!)
  if (!isTeacher) {
    const cap = makeRamp('#0284c7');
    fillSculptedShape(
      c,
      cx,
      headY - 5,
      headY + 3,
      (t) => Math.round(9 + Math.sin(t * Math.PI * 0.85) * 6),
      cap,
      { highlightRows: 2, shadowRows: 1, rimLeftHi: true }
    );
    // Express winged golden emblem on cap front
    rect(c, cx - 3, headY - 2, 6, 2, '#fef08a');
    rect(c, cx - 1, headY - 3, 2, 4, '#fbbf24');
    // Facing-right curved visor brim!
    rect(c, cx - 6, headY + 2, 22, 3, '#0369a1');
    hline(c, cx - 5, cx + 14, headY + 2, '#38bdf8');
    hline(c, cx - 4, cx + 15, headY + 4, '#0c4a6e');
  }
}

// ============================================================================
// Live 72x96 Expression Overlay (Blink / Talk / Sleep / Shock / Defeat)
// ============================================================================

function applyExpressionOverlay72(
  c: CanvasRenderingContext2D,
  species: StoryActorSpecies,
  walkPhase: number,
  expr: ExprState
): void {
  if (expr === 'normal') return;
  const meta = ACTOR_META[species] ?? ACTOR_META.snow_fox;
  const cx = 36;
  const bobY = walkPhase === 1 || walkPhase === 3 ? -2 : 0;
  const eyeY = meta.eyeY + bobY;
  const mouthY = meta.mouthY + bobY;
  const sep = Math.round(meta.eyeSep);
  const lx = cx - sep;
  const rx = cx + sep;

  if (expr === 'talk') {
    // Crisp open animated talking mouth / beak at native 72x96 pixel precision!
    if (meta.isAvian) {
      rect(c, cx - 2, mouthY - 1, 4, 3, '#7c2d12');
      rect(c, cx - 1, mouthY, 2, 1, '#f97316');
    } else {
      rect(c, cx - 2, mouthY - 1, 4, 3, '#2d1609');
      rect(c, cx - 1, mouthY, 2, 2, meta.lipColor || '#e11d48');
      px(c, cx - 1, mouthY, '#fecdd3');
    }
    return;
  }

  // Cover existing eye area cleanly with species' face color before drawing closed/shock/defeat eyes
  const coverEye = (ex: number) => {
    rect(c, ex - 3, eyeY - 3, 6, 6, meta.faceFill);
  };

  if (expr === 'blink' || expr === 'sleep') {
    coverEye(lx);
    coverEye(rx);
    for (const dir of [-1, 1] as const) {
      const ex = dir === -1 ? lx : rx;
      hline(c, ex - 2, ex + 2, eyeY + 1, '#181425');
      px(c, ex - 3, eyeY, '#181425');
      px(c, ex + 3, eyeY, '#181425');
      if (meta.gender === 'female') {
        px(c, dir === -1 ? ex - 4 : ex + 3, eyeY - 1, '#181425');
      }
    }
    return;
  }

  if (expr === 'shock') {
    coverEye(lx);
    coverEye(rx);
    for (const ex of [lx, rx]) {
      rect(c, ex - 3, eyeY - 3, 6, 6, '#181425');
      rect(c, ex - 2, eyeY - 2, 4, 4, '#ffffff');
      rect(c, ex - 1, eyeY - 1, 2, 2, '#181425');
    }
    // Startled O-mouth
    if (!meta.isAvian) {
      rect(c, cx - 2, mouthY - 1, 4, 4, '#181425');
      rect(c, cx - 1, mouthY, 2, 2, '#e11d48');
    } else {
      rect(c, cx - 2, mouthY, 4, 3, '#7c2d12');
    }
    return;
  }

  if (expr === 'defeat') {
    coverEye(lx);
    coverEye(rx);
    // Comedic squished > < eyes
    rect(c, lx - 2, eyeY - 1, 3, 2, '#181425');
    rect(c, lx - 1, eyeY + 1, 3, 1, '#181425');
    rect(c, rx - 1, eyeY - 1, 3, 2, '#181425');
    rect(c, rx - 2, eyeY + 1, 3, 1, '#181425');
    // Subtle vertical gloom lines on forehead
    const gy = eyeY - 8;
    rect(c, cx - 8, gy, 1, 4, '#475569');
    rect(c, cx - 5, gy, 1, 3, '#475569');
    rect(c, cx - 2, gy, 1, 4, '#475569');
  }
}

// ============================================================================
// Offscreen 72x96 Sprite Cache (All 17 Species x WalkPhases x Expressions)
// ============================================================================

const MAX_STORY_ACTOR_SPRITE_CACHE = 360;
const MAX_CLEAN_STORY_BASES = 64;
const cleanStoryBases = new Map<HTMLCanvasElement, HTMLCanvasElement>();
const storyActorSpriteCache = new Map<string, HTMLCanvasElement>();
let emptyStorySpriteSentinel: HTMLCanvasElement | null = null;

/** Release all cached 72x96 story actor sprite canvases to reclaim VRAM on unmount. */
export function disposeStoryActorSpriteCache(): void {
  if (storyActorSpriteCache.size > 0) {
    for (const canvas of storyActorSpriteCache.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    storyActorSpriteCache.clear();
  }
  if (cleanStoryBases.size > 0) {
    for (const canvas of cleanStoryBases.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    cleanStoryBases.clear();
  }
}

function getEmptyStorySpriteSentinel(): HTMLCanvasElement {
  if (!emptyStorySpriteSentinel) {
    emptyStorySpriteSentinel = document.createElement('canvas');
    emptyStorySpriteSentinel.width = 0;
    emptyStorySpriteSentinel.height = 0;
  }
  return emptyStorySpriteSentinel;
}

function getStoryActorSprite72x96(
  species: StoryActorSpecies,
  outfitOverride: string | undefined,
  walkPhase: number,
  expr: ExprState
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const meta = ACTOR_META[species] ?? ACTOR_META.snow_fox;
  const outfitHex = outfitOverride || meta.defaultOutfit;
  const key = `${species}|${outfitHex}|${walkPhase}|${expr}`;
  const cached = storyActorSpriteCache.get(key);
  if (cached) {
    storyActorSpriteCache.delete(key);
    storyActorSpriteCache.set(key, cached);
    return cached;
  }

  const raw = document.createElement('canvas');
  raw.width = HIRES_CHAR_W;
  raw.height = HIRES_CHAR_H;
  // These four sprites read back both the ear tint and the final outline.
  const recolorsEars = species === 'snow_fox' || species === 'fox_mom' ||
    species === 'shiba_friend' || species === 'shiba_hero';
  let outlined: HTMLCanvasElement;
  try {
    const c = raw.getContext('2d', { willReadFrequently: recolorsEars });
    if (!c) {
      return getEmptyStorySpriteSentinel();
    }
    c.imageSmoothingEnabled = false;

    if (meta.isAvian) {
      drawAvianBase72x96(
        c,
        species as 'owl_teacher' | 'courier_owl' | 'peacock_fiance',
        outfitHex,
        walkPhase
      );
    } else {
      const cx = 36;
      const bobY = walkPhase === 1 || walkPhase === 3 ? -2 : 0;
      const baseSp = meta.baseSpecies ?? 'fox';
      const profile = SPECIES_PROFILES[baseSp] ?? SPECIES_PROFILES.fox;
      if (!profile) return null;
      const headY = profile.headTop + bobY;

      // 1. Back hair / lion mane behind the protagonist-engine base body
      drawBackHair72(c, species, cx, headY, walkPhase);

      // 2. Un-outlined hiResCharacterSprites base body (100% 1:1 protagonist anatomy & shading!)
      const cfg = buildMammalCharacterConfig(species, outfitHex);
      const baseOutlined = getHiResCharacterSpriteCanvas(cfg, walkPhase, false);
      const baseClean = stripOuterOutline(baseOutlined);
      if (baseClean.width > 0 && baseClean.height > 0) {
        c.drawImage(baseClean, 0, 0);
      }

      // 3. Species & gender front craft overlays (lashes, spots, ears, outfits, jewelry)
      applyMammalFrontCraft72(c, species, outfitHex, walkPhase);
    }

    // 4. Live expression pass (blink, talk, sleep, shock, defeat) at native 72x96 pixel grid
    applyExpressionOverlay72(c, species, walkPhase, expr);

    // 5. Single crisp 1px #21130d outer pixel outline!
    outlined = applyHiResOutline(raw, OUTLINE);
  } finally {
    raw.width = 0;
    raw.height = 0;
  }

  if (outlined === raw) {
    return getEmptyStorySpriteSentinel();
  }

  if (storyActorSpriteCache.size >= MAX_STORY_ACTOR_SPRITE_CACHE) {
    const oldestKey = storyActorSpriteCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = storyActorSpriteCache.get(oldestKey);
      storyActorSpriteCache.delete(oldestKey);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
    }
  }
  storyActorSpriteCache.set(key, outlined);
  return outlined;
}

// ============================================================================
// Shared Actor Kinematics (Synchronizes Body & Layer 5 Overlay to the Pixel)
// ============================================================================

interface ActorKinematics {
  x: number;
  y: number;
  dir: -1 | 1;
  speed: number;
  isWalking: boolean;
  walkPhase: number;
  totalLift: number;
  headTopOffset: number; // Logical px offset from foot (y) to top of head
  sx: number;
  sy: number;
  lean: number;
  seed: number;
  scaleMul: number;
}

function computeActorKinematics(actor: StoryRenderActor, time: number): ActorKinematics {
  const safeTime = Number.isFinite(time) ? time : 0;
  const safeX = Number.isFinite(actor.x) ? actor.x : 0;
  const safeY = Number.isFinite(actor.y) ? actor.y : 0;
  const safeHopOffset = Number.isFinite(actor.hopOffset) ? actor.hopOffset : 0;
  const meta = ACTOR_META[actor.species] ?? ACTOR_META.snow_fox;
  const seed = hashSeed(actor.id || actor.name || actor.species);
  const dir: -1 | 1 = actor.facing === 'right' ? 1 : -1;
  const vx = Number.isFinite(actor.vx) ? (actor.vx as number) : 0;
  const vy = Number.isFinite(actor.vy) ? (actor.vy as number) : 0;
  const speed = Math.hypot(vx, vy);
  const isWalking = actor.walking || actor.pose === 'walk' || speed > 12;

  // Exact same 130ms 4-frame walk cadence as drawWorldCharacter!
  const walkPhase = isWalking ? (((Math.floor((safeTime * 1000) / 130) % 4) + 4) % 4) : 0;

  const idleBreath = isWalking ? 0 : Math.sin(safeTime * 2.8 + seed) * 0.75;
  const waveHop = actor.pose === 'wave' ? Math.abs(Math.sin(safeTime * 6.5 + seed)) * 2.2 : 0;
  const shockLift = actor.pose === 'shock_jump' ? 8 + Math.abs(Math.sin(safeTime * 18)) * 5 : 0;
  const kneelDrop = actor.pose === 'kneel_defeat' ? 5.5 : 0;
  const sleepDrop = actor.pose === 'sleep_desk' ? 4.5 : 0;
  const totalLift = safeHopOffset + idleBreath + waveHop + shockLift - kneelDrop - sleepDrop;

  let sy = Number.isFinite(actor.squashY) ? (actor.squashY as number) : 1;
  let sx = 1 / Math.sqrt(Math.max(0.75, Math.min(1.25, sy)));
  if (actor.pose === 'kneel_defeat') {
    sy *= 0.86;
    sx *= 1.08;
  } else if (actor.pose === 'shock_jump') {
    sy *= 1.05;
    sx *= 0.96;
  }

  let lean = clamp(vx * 0.00055, -0.075, 0.075);
  if (actor.pose === 'sleep_desk') {
    lean += dir * 0.1;
  } else if (actor.pose === 'shock_jump') {
    lean += Math.sin(safeTime * 38) * 0.04;
  }

  const scaleMul = meta.scaleMul ?? 1.0;
  // Account for taller HD-256 NB3 sprites so emotes/Zzz always float cleanly above ear tips!
  const drawH = DRAW_H * scaleMul;
  const footOff = FOOT_OFFSET_Y * scaleMul;
  const legacyHeadTop = -(drawH - footOff - (meta.headTop / HIRES_CHAR_H) * drawH);
  const headTopOffset = Math.min(legacyHeadTop, -76 * scaleMul);

  return {
    x: Math.round(safeX),
    y: Math.round(safeY),
    dir,
    speed,
    isWalking,
    walkPhase,
    totalLift,
    headTopOffset,
    sx,
    sy,
    lean,
    seed,
    scaleMul,
  };
}

// ============================================================================
// Walking Footstep Dust & Facing-Aware Held Props (Pure Pixel Layers)
// ============================================================================

function drawFootstepDust(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: -1 | 1,
  time: number,
  seed: number
): void {
  const trailDir = -dir;
  for (let i = 0; i < 3; i++) {
    const phase = (time * 3.8 + i * 0.33 + seed) % 1;
    const dx = trailDir * (7 + phase * 15) + Math.sin(phase * 6 + i) * 1.5;
    const dy = 1 - phase * 6;
    const alpha = (1 - phase) * 0.58;
    const size = phase < 0.45 ? 4 : phase < 0.78 ? 3 : 2;
    ctx.fillStyle = `rgba(241, 232, 214, ${alpha.toFixed(2)})`;
    ctx.fillRect(Math.round(x + dx - size / 2), Math.round(y + dy - size / 2), size, size);
    if (size >= 3) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.75).toFixed(2)})`;
      ctx.fillRect(Math.round(x + dx - 1), Math.round(y + dy - 1), 1, 1);
    }
  }
}

function drawHeldPoseProp(
  ctx: CanvasRenderingContext2D,
  actor: StoryRenderActor,
  dir: -1 | 1,
  time: number
): void {
  const handX = dir * 15;
  const handY = -23;

  if (actor.pose === 'hold_tray') {
    outlinedRect(ctx, handX - 10, handY - 2, 20, 4, '#e2e8f0', OUTLINE, '#ffffff');
    outlinedRect(ctx, handX - 7, handY - 7, 6, 5, '#22c55e', OUTLINE, '#86efac');
    outlinedRect(ctx, handX - 1, handY - 8, 6, 6, '#a855f7', OUTLINE, '#d8b4fe');
    outlinedRect(ctx, handX + 4, handY - 6, 5, 4, '#ef4444', OUTLINE, '#fca5a5');
  } else if (actor.pose === 'hold_tablet') {
    // Crisp glowing intel/ledger tablet gripped cleanly at front side
    drawLayeredHalo(ctx, handX, handY - 3, 12, 10, 56, 189, 248, 0.24, 2);
    outlinedRect(ctx, handX - 6, handY - 8, 12, 10, '#1e293b', OUTLINE, '#64748b');
    rect(ctx, handX - 5, handY - 7, 10, 8, '#0284c7');
    rect(ctx, handX - 4, handY - 6, 5, 2, '#34d399');
    rect(ctx, handX - 4, handY - 3, 7, 1, '#fde047');
    rect(ctx, handX - 4, handY - 1, 5, 1, '#e0f2fe');
  } else if (actor.pose === 'hold_mic') {
    outlinedRect(ctx, handX - 2, handY - 9, 4, 10, '#334155', OUTLINE, '#64748b');
    outlinedRect(ctx, handX - 4, handY - 14, 8, 6, '#cbd5e1', OUTLINE, '#ffffff');
    rect(ctx, handX - 3, handY - 12, 6, 1, '#64748b');
    rect(ctx, handX - 3, handY - 10, 6, 1, '#64748b');
  } else if (actor.pose === 'hold_envelope') {
    drawLayeredHalo(ctx, handX, handY - 2, 12, 9, 251, 191, 36, 0.28, 2);
    outlinedRect(ctx, handX - 7, handY - 7, 14, 10, '#fef9c3', OUTLINE, '#ffffff');
    rect(ctx, handX - 5, handY - 5, 10, 1, '#fde68a');
    rect(ctx, handX - 2, handY - 3, 4, 4, '#dc2626');
    rect(ctx, handX - 1, handY - 2, 2, 2, '#f87171');
  } else if (actor.pose === 'wave') {
    // Cheerful animated greeting sparkles near front hand!
    const bob = Math.round(Math.sin(time * 9.5) * 1.6);
    const sx = dir * 18;
    const sy = -33 + bob;
    rect(ctx, sx - 1, sy, 3, 1, '#fef08a');
    rect(ctx, sx, sy - 1, 1, 3, '#fef08a');
    rect(ctx, sx + dir * 4, sy + 5, 2, 2, '#fde047');
  } else if (actor.pose === 'shock_jump') {
    // Crisp radial comic shock lines around head
    const sy = -54;
    rect(ctx, -18, sy, 4, 2, '#fef08a');
    rect(ctx, 14, sy, 4, 2, '#fef08a');
    rect(ctx, -14, sy - 7, 3, 2, '#f97316');
    rect(ctx, 11, sy - 7, 3, 2, '#f97316');
  }
}

// ============================================================================
// EXPORT 1: drawKoiActorBody
// ============================================================================

export function drawKoiActorBody(
  ctx: CanvasRenderingContext2D,
  actor: StoryRenderActor,
  time: number
): void {
  if (!Number.isFinite(actor.x) || !Number.isFinite(actor.y)) return;
  const safeTime = Number.isFinite(time) ? time : 0;
  const meta = ACTOR_META[actor.species] ?? ACTOR_META.snow_fox;
  const kin = computeActorKinematics(actor, safeTime);

  // 1. Ground Contact Shadow (matches drawWorldCharacter's soft grounded presence)
  const liftScale = clamp(1 - Math.max(0, kin.totalLift) * 0.016, 0.68, 1.05);
  const shadowRx = (actor.pose === 'kneel_defeat' ? meta.shadowHalfW + 3 : meta.shadowHalfW) * liftScale;
  ctx.fillStyle = 'rgba(20, 12, 8, 0.38)';
  ctx.beginPath();
  ctx.ellipse(kin.x, kin.y + 1, shadowRx, 4.6 * liftScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Active Speaker Golden Ground Aura (concentric translucent halos, zero blur)
  if (actor.isSpeaking) {
    const pulse = 0.88 + 0.12 * Math.sin(safeTime * 5.2);
    drawLayeredHalo(ctx, kin.x, kin.y + 1, 22 * pulse, 7.8 * pulse, 251, 191, 36, 0.38, 3);
    ctx.save();
    try {
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.76)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(kin.x, kin.y + 1, Math.round(17 * pulse), Math.round(5.5 * pulse), 0, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }

  // 3. Zombie Hound Icy Paw Mist (layered frost halo + rising frost vapor pixels)
  if (meta.isZombie) {
    drawLayeredHalo(ctx, kin.x, kin.y + 1, 20, 7, 103, 232, 249, 0.25, 3);
    for (let i = 0; i < 6; i++) {
      const mx = kin.x - 14 + ((i * 6 + Math.sin(safeTime * 2.4 + i) * 5) % 28);
      const my = kin.y + 2 - ((safeTime * 10 + i * 5) % 14);
      rect(
        ctx,
        mx,
        my,
        2,
        2,
        i % 2 === 0 ? 'rgba(165,243,252,0.8)' : 'rgba(204,251,241,0.68)'
      );
    }
  }

  // 4. Walking Footstep Dust Puffs
  if (actor.walking || kin.speed > 12) {
    drawFootstepDust(ctx, kin.x, kin.y + 1, kin.dir, safeTime, kin.seed);
  }

  // 5. Composite NB3 Studio Sprite (or lazily bake 72x96 fallback) + Held Props at exact 1:1 Protagonist Scale!
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;
  ctx.translate(kin.x, Math.round(kin.y - kin.totalLift));
  if (kin.lean !== 0) {
    ctx.rotate(kin.lean);
  }
  if (kin.sx !== 1 || kin.sy !== 1) {
    ctx.scale(kin.sx, kin.sy);
  }

  const drewNb3 = drawNb3Sprite(ctx, `story_${actor.species}`, 0, 0, {
    facing: actor.facing,
    moving: Boolean(actor.walking || kin.speed > 12),
    timeMs: safeTime * 1000,
    scale: STAGE_SCALE * kin.scaleMul,
    drawShadow: false,
    speaking: actor.isSpeaking,
    entityKey: actor.id || `story_${actor.species}`,
  });

  if (!drewNb3) {
    // Lazily select native 72x96 expression state & bake fallback canvas only when NB3 sprite is unavailable
    let expr: ExprState = 'normal';
    if (actor.pose === 'sleep_desk') {
      expr = 'sleep';
    } else if (actor.pose === 'shock_jump') {
      expr = 'shock';
    } else if (actor.pose === 'kneel_defeat') {
      expr = 'defeat';
    } else if (Math.sin(safeTime * 0.95 + kin.seed * 3.1) > 0.972) {
      expr = 'blink';
    } else if (actor.isSpeaking && Math.floor(safeTime * 9.5) % 2 === 0) {
      expr = 'talk';
    }
    const sprite = getStoryActorSprite72x96(actor.species, actor.outfitColor, kin.walkPhase, expr);
    const drawW = DRAW_W * kin.scaleMul;
    const drawH = DRAW_H * kin.scaleMul;
    const footOff = FOOT_OFFSET_Y * kin.scaleMul;

    ctx.save();
    try {
      if (actor.facing === 'left') {
        ctx.scale(-1, 1);
      }
      if (sprite && sprite.width > 0 && sprite.height > 0) {
        ctx.drawImage(sprite, Math.round(-drawW / 2), Math.round(-drawH + footOff), drawW, drawH);
      }
    } finally {
      ctx.restore();
    }
  }

  // Subtle cheek sweatdrop when emote === 'sweat'
  if (actor.emote === 'sweat') {
    const dropY = Math.round((safeTime * 8) % 3);
    outlinedRect(ctx, -kin.dir * 11, kin.headTopOffset + 9 + dropY, 2, 4, '#38bdf8', '#0284c7');
  }

  // Facing-aware held props & pose accents
  drawHeldPoseProp(ctx, actor, kin.dir, safeTime);
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Animated Emote Bubble (Zero Blur, Crisp Stepped Rounded Pixel Craft)
// ============================================================================

function drawEmoteBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  emote: StoryEmoteId,
  time: number
): void {
  const bob = Math.sin(time * 6.5) * 2.1;
  const bx = Math.round(cx);
  const by = Math.round(cy + bob);

  const isPact = emote === 'pact';
  const bg = isPact ? '#2e1065' : '#fffdf7';
  const border = isPact ? '#e879f9' : OUTLINE;
  const topHi = isPact ? '#7e22ce' : '#ffffff';
  const botSh = isPact ? '#1e0b42' : '#f1e7d5';

  // Crisp compact 0px pixel emote box (20x16) so it never overwhelms character faces
  rect(ctx, bx - 9, by - 8, 20, 16, 'rgba(18, 11, 30, 0.45)');
  outlinedRect(ctx, bx - 10, by - 9, 20, 16, bg, border, topHi);
  rect(ctx, bx - 9, by + 5, 18, 1, botSh);
  rect(ctx, bx - 2, by + 7, 4, 2, border);
  rect(ctx, bx - 1, by + 7, 2, 1, bg);

  switch (emote) {
    case 'shock': {
      const pop = Math.abs(Math.sin(time * 13)) * 2.2;
      rect(ctx, bx - 2, by - 8 - pop * 0.5, 4, 9, '#ef4444');
      rect(ctx, bx - 2, by + 3, 4, 3, '#ef4444');
      rect(ctx, bx - 1, by - 7 - pop * 0.4, 1, 4, '#fecaca');
      if (pop > 1.1) {
        rect(ctx, bx - 8, by - 5, 2, 1, '#f97316');
        rect(ctx, bx + 6, by - 5, 2, 1, '#f97316');
      }
      break;
    }
    case 'sweat': {
      const drop = (time * 14) % 7;
      outlinedRect(ctx, bx - 6, by - 7 + drop * 0.5, 4, 6, '#38bdf8', '#0284c7');
      rect(ctx, bx - 5, by - 6 + drop * 0.5, 1, 2, '#e0f2fe');
      outlinedRect(ctx, bx + 2, by - 5 + ((drop + 3) % 7) * 0.5, 4, 6, '#38bdf8', '#0284c7');
      rect(ctx, bx + 3, by - 4 + ((drop + 3) % 7) * 0.5, 1, 2, '#e0f2fe');
      break;
    }
    case 'anger': {
      const pulse = Math.sin(time * 11) > 0 ? 1 : 0;
      const c = '#dc2626';
      rect(ctx, bx - 6 - pulse, by - 3, 12 + pulse * 2, 2, c);
      rect(ctx, bx - 6 - pulse, by + 1, 12 + pulse * 2, 2, c);
      rect(ctx, bx - 3, by - 7 - pulse, 2, 12 + pulse * 2, c);
      rect(ctx, bx + 1, by - 7 - pulse, 2, 12 + pulse * 2, c);
      break;
    }
    case 'idea': {
      const glow = 0.85 + 0.15 * Math.sin(time * 9);
      drawLayeredHalo(ctx, bx, by - 2, 12 * glow, 12 * glow, 251, 191, 36, 0.38, 2);
      roundedPixelRect(ctx, bx - 4, by - 7, 8, 8, '#fde047', '#b45309', '#ffffff');
      rect(ctx, bx - 2, by + 2, 4, 3, '#64748b');
      const rOff = Math.floor(time * 6) % 2;
      rect(ctx, bx, by - 10 - rOff, 1, 2, '#f59e0b');
      rect(ctx, bx - 8 - rOff, by - 4, 2, 1, '#f59e0b');
      rect(ctx, bx + 6 + rOff, by - 4, 2, 1, '#f59e0b');
      break;
    }
    case 'heartbreak': {
      const split = Math.sin(time * 6.5) * 1.3;
      rect(ctx, bx - 7 - split, by - 6, 5, 5, '#ec4899');
      rect(ctx, bx - 5 - split, by - 1, 4, 4, '#ec4899');
      rect(ctx, bx + 2 + split, by - 6, 5, 5, '#ec4899');
      rect(ctx, bx + 1 + split, by - 1, 4, 4, '#ec4899');
      rect(ctx, bx - 1, by - 5, 2, 9, '#1e1b4b');
      break;
    }
    case 'sparkle': {
      const rot = Math.floor(time * 6.5) % 2;
      const drawStar = (sx: number, sy: number, r: number, col: string) => {
        rect(ctx, sx - r, sy, r * 2 + 1, 1, col);
        rect(ctx, sx, sy - r, 1, r * 2 + 1, col);
      };
      drawStar(bx - 3, by - 2, 3 + rot, '#f59e0b');
      drawStar(bx + 5, by - 5, 2 - rot * 0.5, '#fbbf24');
      drawStar(bx + 4, by + 3, 2, '#38bdf8');
      break;
    }
    case 'music': {
      const m1 = Math.sin(time * 8) * 2;
      const m2 = Math.cos(time * 8) * 2;
      rect(ctx, bx - 6, by - 6 + m1, 2, 8, '#7c3aed');
      rect(ctx, bx - 8, by + m1, 4, 3, '#7c3aed');
      rect(ctx, bx + 3, by - 7 + m2, 2, 8, '#ec4899');
      rect(ctx, bx + 1, by - 1 + m2, 4, 3, '#ec4899');
      rect(ctx, bx - 5, by - 6 + m1, 9, 2, '#7c3aed');
      break;
    }
    case 'pact': {
      const jit = Math.sin(time * 32) > 0 ? 1 : -1;
      rect(ctx, bx - 1 + jit, by - 8, 4, 4, '#f43f5e');
      rect(ctx, bx - 4 - jit, by - 4, 7, 3, '#e879f9');
      rect(ctx, bx - 1 + jit, by - 1, 5, 3, '#f43f5e');
      rect(ctx, bx - 3, by + 2, 4, 4, '#c084fc');
      break;
    }
    default:
      break;
  }
}

// ============================================================================
// EXPORT 2: drawKoiActorOverlay (Layer 5 — Strictly On Top of Props & Weather)
// ============================================================================

export function drawKoiActorOverlay(
  ctx: CanvasRenderingContext2D,
  actor: StoryRenderActor,
  time: number
): void {
  if (!Number.isFinite(actor.x) || !Number.isFinite(actor.y)) return;
  const safeTime = Number.isFinite(time) ? time : 0;
  const meta = ACTOR_META[actor.species] ?? ACTOR_META.snow_fox;
  const kin = computeActorKinematics(actor, safeTime);
  const headWorldY = Math.round(kin.y - kin.totalLift + kin.headTopOffset);

  // 1. Floating Zzz for sleep_desk pose
  if (actor.pose === 'sleep_desk') {
    for (let i = 0; i < 3; i++) {
      const p = (safeTime * 0.65 + i * 0.33) % 1;
      const zx = kin.x + 12 + p * 12 + Math.sin(safeTime * 3 + i) * 3;
      const zy = headWorldY - 4 - p * 26;
      drawPixelTextOutlined(
        ctx,
        i === 2 ? 'Z' : 'z',
        zx,
        zy,
        '#bae6fd',
        8 + i * 2,
        'center',
        OUTLINE
      );
    }
  }

  // 2. Animated Emote Bubble (clears tall HD-256 ears & never collides with speaker speech bubble!)
  if (actor.emote && actor.emote !== 'none') {
    const emoteX = actor.isSpeaking ? kin.x + 19 : kin.x;
    const bubbleY = actor.isSpeaking
      ? Math.max(14, headWorldY - 4)
      : Math.max(14, headWorldY - 14 - meta.emoteClearance);
    drawEmoteBubble(ctx, emoteX, bubbleY, actor.emote, safeTime);
  }

  // 3. Crisp Stepped Rounded Nameplate Pill below feet
  const label = actor.name;
  ctx.save();
  try {
    ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
    const tw = Math.ceil(ctx.measureText(label).width);
    const pillW = Math.max(36, tw + (actor.isSpeaking ? 16 : 12));
    const pillH = 13;
    const pillX = Math.round(kin.x - pillW / 2);
    const pillY = Math.round(kin.y + 6);

    const borderCol = actor.isSpeaking
      ? '#fbbf24'
      : actor.isPlayer
      ? '#38bdf8'
      : '#475569';
    const topHighlight = actor.isSpeaking
      ? 'rgba(254, 240, 138, 0.7)'
      : actor.isPlayer
      ? 'rgba(125, 211, 252, 0.4)'
      : 'rgba(148, 163, 184, 0.25)';

    ctx.fillStyle = borderCol;
    ctx.fillRect(pillX, pillY - 1, pillW, pillH + 2);
    ctx.fillRect(pillX - 1, pillY, pillW + 2, pillH);
    ctx.fillStyle = actor.isSpeaking ? 'rgba(28, 18, 44, 0.92)' : 'rgba(15, 10, 28, 0.84)';
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.fillStyle = topHighlight;
    ctx.fillRect(pillX + 1, pillY, pillW - 2, 1);

    if (actor.isSpeaking) {
      const blinkPip = Math.sin(safeTime * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
      rect(ctx, pillX + 3, pillY + 6, 2, 2, blinkPip);
      rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, blinkPip);
    }

    ctx.fillStyle = actor.isSpeaking ? '#fef08a' : actor.isPlayer ? '#e0f2fe' : '#f1f5f9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, kin.x, pillY + 7);
  } finally {
    ctx.restore();
  }
}
