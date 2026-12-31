/**
 * Unified Town-Grade 72×96 Koi-Density Furry NPC Sprite Engine
 * for all 5 Mystery Instances (24 unique cast characters).
 *
 * Matches the exact sculpted pixel-art style of `townNpcs.ts` &
 * `hiResCharacterSprites.ts`:
 *  - Crisp 72×96 offscreen canvas (`imageSmoothingEnabled = false`)
 *  - 5-tone hue-shifted color ramps (`hi2`, `hi`, `base`, `sh`, `sh2`)
 *  - Sculpted organic silhouettes (`fillSculptedShape`, `fillEllipse`, `drawPixelLine`)
 *  - Expressive iris eyes with pure-white catchlights & rosy pixel blush
 *  - Clean 1px `#21130d` post-process pixel outline
 *  - Strict biological accuracy for Avian, Marine, and Mammal cast
 *  - Strictly zero blur filters; cached in a Map for silky 60fps
 */

import { drawNb3Sprite } from './nb3SpriteEngine';

export type MysteryCastSpriteId =
  // 404 Midnight Zoo (5)
  | 'sloth_clerk'
  | 'sika_deer'
  | 'dolphin_keeper'
  | 'white_lion'
  | 'owl_director'
  // Lighthouse Mystery (3)
  | 'seagull_captain'
  | 'otter_postman'
  | 'beluga_officer'
  // Maple Night Parade (5)
  | 'fox_miko'
  | 'tanuki_teller'
  | 'blackcat_craft'
  | 'crane_flutist'
  | 'ninetails_elder'
  // Ghost Ship Mystery (5)
  | 'orca_captain'
  | 'redfox_mate'
  | 'snowowl_nav'
  | 'bear_bosun'
  | 'seal_spirit'
  // Snowstorm Manor (6)
  | 'wolf_butler'
  | 'owl_doctor'
  | 'cat_heiress'
  | 'bear_dealer'
  | 'silverfox_pianist'
  | 'shiba_lord'
  // Expansion 4 Mystery Instances (12 bespoke NB3 HD-256 cast)
  | 'xiaoxia_cinema'
  | 'mozhu_cinema'
  | 'ali_cinema'
  | 'mozhua_cinema'
  | 'chenge_museum'
  | 'linlu_museum'
  | 'baiqi_museum'
  | 'laoju_museum'
  | 'yunduo_obs'
  | 'allen_obs'
  | 'baiyu_obs'
  | 'linyue_honey';

export interface MysteryCastDrawOpts {
  facing?: 'left' | 'right';
  scale?: number;
  timeMs?: number;
  speaking?: boolean;
  highlight?: boolean;
  bobPhase?: number;
  entityKey?: string;
}

const SPRITE_W = 72;
const SPRITE_H = 96;
const WORLD_BASE_W = 36;
const WORLD_BASE_H = 48;
const OUTLINE_HEX = '#21130d';

const MAX_CAST_SPRITE_CACHE = 96;
const castSpriteCache = new Map<string, HTMLCanvasElement>();

/** Release all cached 72x96 mystery cast sprite canvases to reclaim VRAM on unmount. */
export function disposeMysteryCastSpriteCache(): void {
  if (castSpriteCache.size > 0) {
    for (const canvas of castSpriteCache.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    castSpriteCache.clear();
  }
}

interface ColorRamp {
  hi2: string;
  hi: string;
  base: string;
  sh: string;
  sh2: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const n = parseInt(full || '21130d', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${cl(r).toString(16).padStart(2, '0')}${cl(g).toString(16).padStart(2, '0')}${cl(b).toString(16).padStart(2, '0')}`;
}

/**
 * 5-tone hue-shifted pixel-art color ramp: warm sunlit highlights, cool deep shadows.
 */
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
  for (let i = 0; i < 140; i++) {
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

function applyPixelOutline(src: HTMLCanvasElement, outlineHex = OUTLINE_HEX): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    src.width = 0;
    src.height = 0;
    return null;
  }
  const w = src.width;
  const h = src.height;
  if (w <= 0 || h <= 0) {
    src.width = 0;
    src.height = 0;
    return null;
  }
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  const sCtx = src.getContext('2d');
  if (!oCtx || !sCtx) {
    out.width = 0;
    out.height = 0;
    src.width = 0;
    src.height = 0;
    return null;
  }
  let sData: Uint8ClampedArray;
  try {
    sData = sCtx.getImageData(0, 0, w, h).data;
  } catch {
    out.width = 0;
    out.height = 0;
    src.width = 0;
    src.height = 0;
    return null;
  }
  const [or, og, ob] = hexToRgb(outlineHex);
  const dImg = oCtx.createImageData(w, h);
  const dData = dImg.data;

  const isOpaque = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return (sData[(y * w + x) * 4 + 3] ?? 0) > 128;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (isOpaque(x, y)) {
        dData[i] = sData[i]!;
        dData[i + 1] = sData[i + 1]!;
        dData[i + 2] = sData[i + 2]!;
        dData[i + 3] = sData[i + 3]!;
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
  // Release temporary raw canvas backing store immediately after outlining
  src.width = 0;
  src.height = 0;
  return out;
}

function createRawSpriteCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const raw = document.createElement('canvas');
  raw.width = SPRITE_W;
  raw.height = SPRITE_H;
  const c = raw.getContext('2d');
  if (!c) {
    raw.width = 0;
    raw.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;
  return [raw, c];
}

// =========================================================================
// SHARED TOWN-GRADE ANATOMY & DETAIL HELPERS
// =========================================================================

type EyeVariant = 'round' | 'feline' | 'doe' | 'sharp' | 'sleepy' | 'wise';

interface EyeStyle {
  iris: string;
  irisHi: string;
  irisDeep?: string;
  brow?: string;
  blush?: string;
  sleepy?: boolean;
  variant?: EyeVariant;
  glasses?: 'gold' | 'silver';
}

/**
 * Organic rounded chibi-furry head width profile matching `hiResCharacterSprites.ts`:
 * softly curved crown, appealing plush cheek fullness around t ≈ 0.62, and gentle rounded chin
 * (never flat-topped or boxy).
 */
function makeChibiHeadProfile(
  maxHW: number,
  opts?: {
    crownRatio?: number;
    cheekBoost?: number;
    cheekCenter?: number;
    chinRatio?: number;
    domePower?: number;
  }
): (t: number) => number {
  const crown = opts?.crownRatio ?? 0.34;
  const chin = opts?.chinRatio ?? 0.4;
  const cheekBoost = opts?.cheekBoost ?? 0.15;
  const cheekCenter = opts?.cheekCenter ?? 0.62;
  const domePow = opts?.domePower ?? 0.92;
  return (t: number) => {
    const clamped = Math.max(0, Math.min(1, t));
    const endBlend = crown * (1 - clamped) + chin * clamped;
    const dome = Math.sin(Math.pow(clamped, domePow) * Math.PI);
    const cheek = Math.exp(-Math.pow((clamped - cheekCenter) / 0.21, 2)) * cheekBoost;
    return maxHW * (endBlend + dome * (0.9 - endBlend) + cheek);
  };
}

function drawExpressiveEyes(
  c: CanvasRenderingContext2D,
  headCx: number,
  eyeY: number,
  blink: boolean,
  style: EyeStyle
): void {
  const variant: EyeVariant = style.sleepy ? 'sleepy' : (style.variant ?? 'round');
  const lashCol = '#1c120e';
  const pupilCol = '#160f1a';
  const irisRamp = makeRamp(style.iris);
  const irisDeep = style.irisDeep ?? irisRamp.sh2;
  const blushCol = style.blush ?? '#fda4af';
  const blushHi = blushCol === '#fb7185' ? '#fda4af' : '#fecdd3';

  if (blink) {
    // Gentle smiling-arc closed blink matching protagonist warmth
    hline(c, headCx - 6, headCx - 2, eyeY + 2, lashCol);
    px(c, headCx - 7, eyeY + 1, lashCol);
    px(c, headCx - 1, eyeY + 1, lashCol);

    hline(c, headCx + 5, headCx + 8, eyeY + 2, lashCol);
    px(c, headCx + 4, eyeY + 1, lashCol);
    px(c, headCx + 9, eyeY + 1, lashCol);
  } else if (variant === 'sleepy') {
    // Cozy half-lidded glossy anime-pixel eyes (e.g. sloth clerk): relaxed heavy upper lid + rich 3-tone iris + crisp catchlights!
    // Left (near-side) 5×4 glossy half-lidded eye
    hline(c, headCx - 7, headCx - 1, eyeY, lashCol);
    px(c, headCx - 7, eyeY + 1, lashCol);
    rect(c, headCx - 6, eyeY + 1, 5, 4, irisDeep);
    rect(c, headCx - 6, eyeY + 2, 5, 3, style.iris);
    rect(c, headCx - 4, eyeY + 1, 2, 2, pupilCol);
    rect(c, headCx - 5, eyeY + 3, 3, 2, style.irisHi);
    rect(c, headCx - 6, eyeY + 1, 2, 2, '#ffffff');
    px(c, headCx - 2, eyeY + 4, '#ffffff');

    // Right (far-side) 4×4 glossy half-lidded eye
    hline(c, headCx + 4, headCx + 9, eyeY, lashCol);
    px(c, headCx + 9, eyeY + 1, lashCol);
    rect(c, headCx + 5, eyeY + 1, 4, 4, irisDeep);
    rect(c, headCx + 5, eyeY + 2, 4, 3, style.iris);
    rect(c, headCx + 6, eyeY + 1, 2, 2, pupilCol);
    rect(c, headCx + 6, eyeY + 3, 2, 2, style.irisHi);
    rect(c, headCx + 5, eyeY + 1, 2, 2, '#ffffff');
    px(c, headCx + 8, eyeY + 4, '#ffffff');
  } else if (variant === 'feline') {
    // Luminous upturned feline anime-pixel eyes with crisp vertical slit pupil & twin catchlights!
    // Left (near-side) 5×6 feline eye
    hline(c, headCx - 6, headCx - 2, eyeY - 2, lashCol);
    px(c, headCx - 7, eyeY - 2, lashCol);
    px(c, headCx - 7, eyeY - 1, lashCol);
    rect(c, headCx - 6, eyeY - 1, 5, 6, irisDeep);
    rect(c, headCx - 6, eyeY, 5, 5, style.iris);
    rect(c, headCx - 6, eyeY + 3, 5, 2, style.irisHi);
    rect(c, headCx - 4, eyeY - 1, 1, 5, pupilCol); // Crisp vertical feline slit
    rect(c, headCx - 6, eyeY - 1, 2, 2, '#ffffff'); // 2×2 upper-left catchlight
    px(c, headCx - 2, eyeY + 3, '#ffffff'); // Lower-right secondary glint

    // Right (far-side) 4×6 feline eye
    hline(c, headCx + 5, headCx + 8, eyeY - 2, lashCol);
    px(c, headCx + 9, eyeY - 2, lashCol);
    px(c, headCx + 9, eyeY - 1, lashCol);
    rect(c, headCx + 5, eyeY - 1, 4, 6, irisDeep);
    rect(c, headCx + 5, eyeY, 4, 5, style.iris);
    rect(c, headCx + 5, eyeY + 3, 4, 2, style.irisHi);
    rect(c, headCx + 7, eyeY - 1, 1, 5, pupilCol);
    rect(c, headCx + 5, eyeY - 1, 2, 2, '#ffffff');
    px(c, headCx + 8, eyeY + 3, '#ffffff');
  } else if (variant === 'sharp') {
    // Focused confident glossy 5×5 / 4×5 anime-pixel eyes (wolf, orca, redfox mate)
    // Left (near-side)
    hline(c, headCx - 7, headCx - 2, eyeY - 1, lashCol);
    px(c, headCx - 7, eyeY, lashCol);
    rect(c, headCx - 6, eyeY, 5, 5, irisDeep);
    rect(c, headCx - 6, eyeY, 5, 2, pupilCol);
    rect(c, headCx - 6, eyeY + 2, 5, 3, style.iris);
    rect(c, headCx - 4, eyeY + 1, 2, 2, pupilCol);
    rect(c, headCx - 5, eyeY + 3, 3, 2, style.irisHi);
    rect(c, headCx - 6, eyeY, 2, 2, '#ffffff');
    px(c, headCx - 2, eyeY + 3, '#ffffff');

    // Right (far-side)
    hline(c, headCx + 5, headCx + 9, eyeY - 1, lashCol);
    px(c, headCx + 9, eyeY, lashCol);
    rect(c, headCx + 5, eyeY, 4, 5, irisDeep);
    rect(c, headCx + 5, eyeY, 4, 2, pupilCol);
    rect(c, headCx + 5, eyeY + 2, 4, 3, style.iris);
    rect(c, headCx + 6, eyeY + 1, 2, 2, pupilCol);
    rect(c, headCx + 6, eyeY + 3, 2, 2, style.irisHi);
    rect(c, headCx + 5, eyeY, 2, 2, '#ffffff');
    px(c, headCx + 8, eyeY + 3, '#ffffff');
  } else {
    // Rich 5×6 (near) & 4×6 (far) glossy anime-pixel eyes matching `hiResCharacterSprites.ts`!
    // Left (near-side) upper lash arch
    hline(c, headCx - 6, headCx - 2, eyeY - 2, lashCol);
    px(c, headCx - 7, eyeY - 1, lashCol);
    if (variant === 'doe') {
      px(c, headCx - 7, eyeY - 2, lashCol);
      px(c, headCx - 7, eyeY, lashCol);
    }
    // Deep upper tone -> 3-tone colored iris -> dark pupil core -> luminous lower crescent
    rect(c, headCx - 6, eyeY - 1, 5, 6, irisDeep);
    rect(c, headCx - 6, eyeY - 1, 5, 2, pupilCol);
    rect(c, headCx - 6, eyeY + 2, 5, 3, style.iris);
    rect(c, headCx - 4, eyeY + 1, 2, 2, pupilCol);
    rect(c, headCx - 5, eyeY + 3, 3, 2, style.irisHi);
    // Crisp 2×2 upper-left bright white specular catchlight + subtle lower-right secondary glint
    rect(c, headCx - 6, eyeY - 1, 2, 2, '#ffffff');
    px(c, headCx - 2, eyeY + 3, '#ffffff');
    px(c, headCx - 3, eyeY + 4, '#fef9c3');

    // Right (far-side 3/4 view) upper lash arch
    hline(c, headCx + 5, headCx + 8, eyeY - 2, lashCol);
    px(c, headCx + 9, eyeY - 1, lashCol);
    if (variant === 'doe') {
      px(c, headCx + 9, eyeY - 2, lashCol);
      px(c, headCx + 9, eyeY, lashCol);
    }
    rect(c, headCx + 5, eyeY - 1, 4, 6, irisDeep);
    rect(c, headCx + 5, eyeY - 1, 4, 2, pupilCol);
    rect(c, headCx + 5, eyeY + 2, 4, 3, style.iris);
    rect(c, headCx + 6, eyeY + 1, 2, 2, pupilCol);
    rect(c, headCx + 6, eyeY + 3, 2, 2, style.irisHi);
    rect(c, headCx + 5, eyeY - 1, 2, 2, '#ffffff');
    px(c, headCx + 8, eyeY + 3, '#ffffff');
  }

  if (style.brow) {
    const browY = variant === 'sharp' ? eyeY - 3 : eyeY - 4;
    hline(c, headCx - 6, headCx - 2, browY, style.brow);
    hline(c, headCx + 5, headCx + 8, browY, style.brow);
  }

  // Soft warm rosy pixel cheek blush below outer eyes (matching protagonist!)
  rect(c, headCx - 9, eyeY + 5, 4, 2, blushCol);
  rect(c, headCx - 8, eyeY + 5, 2, 1, blushHi);
  rect(c, headCx + 7, eyeY + 5, 3, 2, blushCol);
  px(c, headCx + 8, eyeY + 5, blushHi);

  // Optional round spectacles cleanly framing the larger 5×6 / 4×6 eyes (owl_director, owl_doctor)
  if (style.glasses) {
    const rim = style.glasses === 'gold' ? '#eab308' : '#cbd5e1';
    const rimHi = style.glasses === 'gold' ? '#fef08a' : '#ffffff';
    // Left lens ring
    hline(c, headCx - 6, headCx - 2, eyeY - 2, rim);
    hline(c, headCx - 6, headCx - 2, eyeY + 5, rim);
    rect(c, headCx - 7, eyeY - 1, 1, 6, rim);
    rect(c, headCx - 1, eyeY - 1, 1, 6, rim);
    px(c, headCx - 6, eyeY - 2, rimHi);
    // Bridge
    hline(c, headCx, headCx + 3, eyeY + 1, rim);
    // Right lens ring
    hline(c, headCx + 5, headCx + 8, eyeY - 2, rim);
    hline(c, headCx + 5, headCx + 8, eyeY + 5, rim);
    rect(c, headCx + 4, eyeY - 1, 1, 6, rim);
    rect(c, headCx + 9, eyeY - 1, 1, 6, rim);
    px(c, headCx + 5, eyeY - 2, rimHi);
  }
}

function drawBootsAndTrousers(
  c: CanvasRenderingContext2D,
  cx: number,
  pants: ColorRamp,
  boot: ColorRamp,
  options?: { buckleColor?: string; trimColor?: string; legTopY?: number }
): void {
  const legTop = options?.legTopY ?? 70;
  const bootTop = 81;
  const drawOne = (lx: number, isFront: boolean) => {
    rect(c, lx, legTop, 6, bootTop - legTop + 1, isFront ? pants.base : pants.sh);
    rect(c, lx + 1, legTop, 2, bootTop - legTop, isFront ? pants.hi : pants.base);
    rect(c, lx + 5, legTop, 1, bootTop - legTop, pants.sh2);
    const bx = lx - 1;
    rect(c, bx, bootTop, 8, 8, boot.base);
    rect(c, bx + 7, bootTop + 3, 3, 5, boot.base);
    hline(c, bx + 1, bx + 6, bootTop, options?.trimColor ?? boot.hi);
    rect(c, bx + 2, bootTop + 2, 4, 2, boot.hi);
    if (options?.buckleColor) {
      rect(c, bx + 1, bootTop + 2, 2, 2, options.buckleColor);
    }
    rect(c, bx, bootTop + 7, 10, 2, '#21130d');
  };
  drawOne(cx - 7, false);
  drawOne(cx + 1, true);
}

function drawZoriOrGetaFeet(
  c: CanvasRenderingContext2D,
  cx: number,
  sockHex: string,
  strapHex: string,
  soleHex: string
): void {
  for (const lx of [cx - 7, cx + 1]) {
    rect(c, lx + 1, 80, 5, 6, sockHex);
    rect(c, lx + 1, 80, 2, 5, '#ffffff');
    rect(c, lx, 85, 8, 3, soleHex);
    hline(c, lx + 1, lx + 6, 85, '#fef3c7');
    rect(c, lx + 3, 84, 3, 2, strapHex);
    rect(c, lx + 1, 88, 2, 2, '#5c3317');
    rect(c, lx + 5, 88, 2, 2, '#5c3317');
  }
}

function drawFoxPlumeTail(
  c: CanvasRenderingContext2D,
  cx: number,
  bobY: number,
  sway: number,
  fur: ColorRamp,
  tip: ColorRamp
): void {
  const ty = 64 + bobY + sway;
  fillEllipse(c, cx - 9, 68 + bobY, 6, 5, fur.sh);
  fillEllipse(c, cx - 16, 67 + bobY + Math.round(sway * 0.5), 11, 7, fur.base);
  fillEllipse(c, cx - 21, ty - 2, 10, 8, fur.base);
  fillEllipse(c, cx - 19, ty - 6, 8, 4, fur.hi);
  rect(c, cx - 22, ty - 8, 6, 2, fur.hi2);
  fillEllipse(c, cx - 17, 71 + bobY + Math.round(sway * 0.5), 9, 3, fur.sh);
  fillEllipse(c, cx - 27, ty - 6, 5, 6, tip.base);
  fillEllipse(c, cx - 28, ty - 9, 3, 3, tip.hi2);
  rect(c, cx - 30, ty - 11, 3, 3, tip.hi2);
}

function drawFoxEars(
  c: CanvasRenderingContext2D,
  headCx: number,
  headTop: number,
  fur: ColorRamp,
  inner: ColorRamp,
  tipHex: string
): void {
  // Left ear
  for (let row = 0; row < 16; row++) {
    const y = headTop - 14 + row;
    const w = Math.max(2, Math.round(2 + (row / 15) * 10));
    const x = headCx - 14 + Math.round((row / 15) * 3) - Math.floor(w * 0.15);
    const col = row < 4 ? tipHex : row < 6 ? fur.sh2 : fur.base;
    rect(c, x, y, w, 1, col);
    if (row >= 5 && row < 14) px(c, x, y, fur.hi);
    if (row >= 6 && w >= 5) {
      rect(c, x + 3, y, Math.max(2, w - 4), 1, row > 10 ? inner.hi2 : inner.base);
    }
  }
  // Right ear
  for (let row = 0; row < 15; row++) {
    const y = headTop - 13 + row;
    const w = Math.max(2, Math.round(2 + (row / 14) * 9));
    const x = headCx + 3 + Math.round((1 - row / 14) * 4);
    const col = row < 4 ? tipHex : row < 6 ? fur.sh2 : fur.base;
    rect(c, x, y, w, 1, col);
    if (row >= 5 && row < 13) px(c, x + w - 1, y, fur.sh);
    if (row >= 6 && w >= 5) {
      rect(c, x + 1, y, Math.max(2, w - 4), 1, row > 10 ? inner.hi2 : inner.base);
    }
  }
}

function drawFoxHeadAndSnout(
  c: CanvasRenderingContext2D,
  headCx: number,
  headTop: number,
  headBot: number,
  fur: ColorRamp,
  cream: ColorRamp,
  noseHex = '#1c1917'
): void {
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.28) return 13.5 * (0.42 + Math.sin((t / 0.28) * (Math.PI / 2)) * 0.48);
      if (t < 0.62) return 13.5 * (0.9 + ((t - 0.28) / 0.34) * 0.14);
      const u = (t - 0.62) / 0.38;
      return 13.5 * (1.04 * (1 - u * 0.62));
    },
    fur,
    { highlightRows: 3, shadowRows: 2, rimLeftHi: true }
  );
  // Forelock fluff tuft
  rect(c, headCx - 4, headTop - 2, 7, 3, fur.hi);
  rect(c, headCx - 2, headTop - 3, 3, 2, fur.hi2);
  // Cheek ruffs
  rect(c, headCx - 16, headTop + 10, 6, 3, fur.base);
  rect(c, headCx - 18, headTop + 11, 4, 2, fur.hi);
  rect(c, headCx - 17, headTop + 13, 10, 4, cream.base);
  rect(c, headCx - 19, headTop + 14, 5, 2, cream.hi2);
  rect(c, headCx - 15, headTop + 17, 9, 3, cream.base);
  // Lower cream muzzle
  fillSculptedShape(
    c,
    headCx + 1,
    headTop + 14,
    headBot,
    (t) => Math.max(3, 12.5 * (1 - t * 0.65)),
    cream,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );
  const snoutY = headTop + 12;
  rect(c, headCx + 7, snoutY, 9, 3, fur.base);
  hline(c, headCx + 8, headCx + 14, snoutY, fur.hi);
  rect(c, headCx + 6, snoutY + 3, 12, 4, cream.base);
  hline(c, headCx + 8, headCx + 16, snoutY + 3, cream.hi2);
  rect(c, headCx + 15, snoutY + 1, 4, 3, noseHex);
  rect(c, headCx + 16, snoutY + 4, 2, 1, noseHex);
  px(c, headCx + 16, snoutY + 1, '#94a3b8');
  hline(c, headCx + 9, headCx + 14, snoutY + 6, '#5c2d16');
  px(c, headCx + 15, snoutY + 5, '#5c2d16');
}

function drawAvianWingSleeve(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  feather: ColorRamp,
  tipHex: string,
  side: 'left' | 'right',
  raised = false
): void {
  if (raised && side === 'right') {
    drawPixelLine(c, x, y + 3, x + 7, y - 4, 5, feather.base);
    drawPixelLine(c, x + 1, y + 2, x + 7, y - 5, 2, feather.hi);
    rect(c, x + 7, y - 6, 4, 4, tipHex);
    px(c, x + 9, y - 7, feather.hi2);
  } else {
    const dx = side === 'left' ? -1 : 1;
    fillEllipse(c, x + dx * 2, y + 7, 4, 8, feather.base);
    rect(c, x + (side === 'left' ? -4 : 1), y + 2, 2, 9, feather.hi);
    rect(c, x + (side === 'left' ? -5 : 2), y + 11, 4, 4, tipHex);
    px(c, x + (side === 'left' ? -3 : 3), y + 15, feather.sh2);
  }
}

function drawCetaceanTailFluke(
  c: CanvasRenderingContext2D,
  cx: number,
  yBase: number,
  sway: number,
  body: ColorRamp,
  belly: ColorRamp
): void {
  const ty = yBase + sway;
  drawPixelLine(c, cx - 7, yBase + 4, cx - 19, ty - 2, 5, body.sh);
  drawPixelLine(c, cx - 8, yBase + 2, cx - 18, ty - 3, 3, body.base);
  // Upper fluke blade
  fillEllipse(c, cx - 23, ty - 8, 6, 4, body.base);
  rect(c, cx - 26, ty - 11, 5, 2, body.hi);
  px(c, cx - 28, ty - 12, body.hi2);
  // Lower fluke blade
  fillEllipse(c, cx - 24, ty + 2, 6, 3, body.sh);
  hline(c, cx - 26, cx - 20, ty + 3, belly.base);
  px(c, cx - 29, ty + 3, body.sh2);
}

// =========================================================================
// 1..5: 404 MIDNIGHT ZOO CAST
// =========================================================================

function buildSlothClerk(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;

  const fur = makeRamp('#a68a6d');
  const face = makeRamp('#f5eadc');
  const mask = makeRamp('#5c4033');
  const vest = makeRamp('#1e3a5f');
  const shirt = makeRamp('#fef3c7');
  const pants = makeRamp('#334155');
  const boot = makeRamp('#451a03');

  // 1. Legs & inspector loafers
  drawBootsAndTrousers(c, cx, pants, boot, { buckleColor: '#facc15' });

  // 2. Torso: cream shirt + midnight-navy ticket inspector vest + burgundy bowtie
  const torsoTop = 48 + bobY;
  const torsoBot = 71 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 10.2 + Math.sin(t * Math.PI) * 1.1, vest, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Cream V-collar shirt & burgundy bowtie
  rect(c, cx - 4, torsoTop, 8, 7, shirt.base);
  rect(c, cx - 3, torsoTop, 6, 3, shirt.hi2);
  rect(c, cx - 4, torsoTop + 2, 3, 3, '#b91c1c');
  rect(c, cx + 1, torsoTop + 2, 3, 3, '#b91c1c');
  rect(c, cx - 1, torsoTop + 3, 2, 2, '#f87171');
  // Brass inspector buttons & pocket watch chain
  px(c, cx, torsoTop + 9, '#facc15');
  px(c, cx, torsoTop + 13, '#facc15');
  px(c, cx, torsoTop + 17, '#facc15');
  drawPixelLine(c, cx + 1, torsoTop + 14, cx + 7, torsoTop + 16, 1, '#fbbf24');
  // 404 Brass Nameplate
  rect(c, cx - 7, torsoTop + 8, 5, 3, '#b45309');
  rect(c, cx - 6, torsoTop + 8, 3, 2, '#fde047');

  // 3. Long gentle sloth arms with curved ivory claws
  rect(c, cx - 14, torsoTop + 2, 5, 13, shirt.base);
  rect(c, cx - 14, torsoTop + 2, 2, 11, shirt.hi);
  rect(c, cx - 14, torsoTop + 14, 5, 4, fur.base);
  // Three signature curved sloth claws
  px(c, cx - 14, torsoTop + 18, '#fef3c7');
  px(c, cx - 12, torsoTop + 19, '#fef3c7');
  px(c, cx - 10, torsoTop + 18, '#fef3c7');

  if (frame === 1) {
    // Raises brass ticket puncher & blue 404 ticket!
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop - 1, 5, shirt.base);
    fillEllipse(c, cx + 16, torsoTop - 3, 3, 3, fur.base);
    rect(c, cx + 17, torsoTop - 9, 7, 5, '#38bdf8');
    hline(c, cx + 17, cx + 23, torsoTop - 9, '#bae6fd');
    rect(c, cx + 19, torsoTop - 7, 3, 1, '#0f172a');
    rect(c, cx + 15, torsoTop - 4, 4, 3, '#eab308');
  } else {
    rect(c, cx + 9, torsoTop + 2, 5, 13, shirt.base);
    rect(c, cx + 9, torsoTop + 2, 2, 11, shirt.hi);
    rect(c, cx + 9, torsoTop + 14, 5, 4, fur.base);
    px(c, cx + 10, torsoTop + 18, '#fef3c7');
    px(c, cx + 12, torsoTop + 19, '#fef3c7');
    px(c, cx + 14, torsoTop + 18, '#fef3c7');
  }

  // 4. Sculpted round shaggy sloth head (no tall ears — only subtle shaggy side tufts!)
  const headTop = 23 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(14.4, { crownRatio: 0.36, cheekBoost: 0.16, cheekCenter: 0.62, chinRatio: 0.44 }),
    fur,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Shaggy sloth cheek fur tufts
  rect(c, headCx - 15, headTop + 12, 3, 5, fur.base);
  rect(c, headCx + 12, headTop + 12, 3, 4, fur.sh);
  // Soft cream heart-shaped sloth face disc
  fillEllipse(c, headCx + 1, headTop + 14, 11, 9, face.base);
  fillEllipse(c, headCx + 1, headTop + 10, 9, 5, face.hi2);
  // Iconic cocoa teardrop sloth eye-mask stripes framing the glossy sleepy eyes!
  fillEllipse(c, headCx - 4, headTop + 12, 5, 5, mask.base);
  rect(c, headCx - 9, headTop + 14, 3, 3, mask.sh);
  fillEllipse(c, headCx + 7, headTop + 12, 4, 5, mask.base);
  rect(c, headCx + 9, headTop + 14, 3, 3, mask.sh);

  // Cute glossy sloth button nose & gentle cozy smile
  const snoutY = headTop + 15;
  fillEllipse(c, headCx + 1, snoutY, 3, 2, '#3b241a');
  px(c, headCx, snoutY - 1, '#9ca3af');
  hline(c, headCx - 2, headCx + 4, snoutY + 4, '#5c3a21');
  px(c, headCx - 3, snoutY + 3, '#5c3a21');
  px(c, headCx + 5, snoutY + 3, '#5c3a21');

  // Cozy glossy half-lidded warm amber eyes
  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#b45309',
    irisHi: '#fcd34d',
    sleepy: true,
    blush: '#fda4af',
  });

  // 5. Midnight Zoo Ticket Inspector Peaked Cap + Tiny Brass Whistle on Brim!
  const capY = headTop - 5;
  rect(c, headCx - 11, capY + 2, 22, 6, vest.base);
  hline(c, headCx - 10, headCx + 9, capY + 2, vest.hi);
  rect(c, headCx - 12, capY + 7, 25, 2, '#0f172a');
  hline(c, headCx - 10, headCx + 10, capY + 6, '#eab308');
  rect(c, headCx - 2, capY + 3, 5, 3, '#facc15'); // Cap badge
  // Tiny brass whistle pinned to brim
  rect(c, headCx + 9, capY + 5, 5, 2, '#fbbf24');
  px(c, headCx + 13, capY + 4, '#fef08a');

  return applyPixelOutline(raw);
}

function buildSikaDeer(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;

  const fur = makeRamp('#c2783a');
  const cream = makeRamp('#fff7ed');
  const cape = makeRamp('#0284c7');
  const tunic = makeRamp('#f0f9ff');
  const skirt = makeRamp('#1e3a5f');
  const hoof = makeRamp('#3b2314');
  const antler = makeRamp('#e7d3b0');

  // 1. Stubby white-tufted deer tail
  fillEllipse(c, cx - 10, 68 + bobY, 4, 4, cream.base);
  rect(c, cx - 12, 66 + bobY, 3, 2, '#ffffff');
  px(c, cx - 9, 67 + bobY, fur.base);

  // 2. Slender deer legs & polished dark cloven hoof-boots
  drawBootsAndTrousers(c, cx, skirt, hoof, { trimColor: '#38bdf8' });

  // 3. Cream tunic + flowing sky-blue guide capelet + iconic blue-silver pinecone badge!
  const torsoTop = 48 + bobY;
  const torsoBot = 71 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 8.8 + t * 2.2, tunic, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Navy guide skirt hem
  fillSculptedShape(c, cx, torsoTop + 14, torsoBot + 2, (t) => 9.2 + t * 2.4, skirt, {
    highlightRows: 1,
    shadowRows: 2,
  });
  hline(c, cx - 10, cx + 10, torsoBot + 1, '#38bdf8');
  // Flowing sky-blue guide capelet over shoulders
  const capeFlutter = frame === 1 ? -1 : 0;
  fillSculptedShape(
    c,
    cx,
    torsoTop - 1,
    torsoTop + 14,
    (t) => 8.5 + t * 5.2 + (t > 0.6 ? capeFlutter : 0),
    cape,
    { highlightRows: 2, shadowRows: 2 }
  );
  hline(c, cx - 12, cx + 12, torsoTop + 13, '#fde047'); // Gold cape border
  // Iconic blue-silver pinecone badge on chest!
  rect(c, cx - 2, torsoTop + 5, 5, 6, '#e2e8f0');
  rect(c, cx - 1, torsoTop + 6, 3, 4, '#38bdf8');
  px(c, cx, torsoTop + 6, '#ffffff');
  px(c, cx, torsoTop + 4, '#94a3b8');

  // 4. Arms & guide lantern in frame 1
  rect(c, cx - 13, torsoTop + 4, 4, 11, cape.sh);
  fillEllipse(c, cx - 11, torsoTop + 16, 2, 2, fur.base);
  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 5, cx + 16, torsoTop + 1, 4, cape.base);
    fillEllipse(c, cx + 17, torsoTop + 1, 2, 2, fur.base);
    // Warm blue-gold night-guide lantern
    rect(c, cx + 16, torsoTop + 3, 6, 8, '#0f172a');
    rect(c, cx + 17, torsoTop + 4, 4, 6, '#7dd3fc');
    rect(c, cx + 18, torsoTop + 5, 2, 3, '#ffffff');
    hline(c, cx + 16, cx + 21, torsoTop + 3, '#facc15');
  } else {
    rect(c, cx + 9, torsoTop + 4, 4, 11, cape.base);
    fillEllipse(c, cx + 11, torsoTop + 16, 2, 2, fur.base);
  }

  // 5. Branching Sika Antlers & Sideways Leaf-Shaped Deer Ears
  const headTop = 23 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;

  // Left & Right delicate branching sika antlers
  drawPixelLine(c, headCx - 6, headTop + 1, headCx - 12, headTop - 13, 2, antler.base);
  drawPixelLine(c, headCx - 9, headTop - 6, headCx - 15, headTop - 9, 2, antler.hi);
  drawPixelLine(c, headCx - 10, headTop - 9, headCx - 8, headTop - 15, 1, antler.hi2);
  drawPixelLine(c, headCx + 5, headTop + 1, headCx + 11, headTop - 13, 2, antler.base);
  drawPixelLine(c, headCx + 8, headTop - 6, headCx + 14, headTop - 9, 2, antler.hi);
  drawPixelLine(c, headCx + 9, headTop - 9, headCx + 7, headTop - 15, 1, antler.hi2);
  // Dewdrop sparkle on antler tip
  px(c, headCx + 11, headTop - 14, '#7dd3fc');

  // Sideways pointed deer ears with soft cream inner
  fillEllipse(c, headCx - 14, headTop + 4, 6, 3, fur.base);
  hline(c, headCx - 18, headCx - 11, headTop + 3, fur.hi);
  hline(c, headCx - 16, headCx - 11, headTop + 5, cream.base);
  fillEllipse(c, headCx + 13, headTop + 4, 5, 3, fur.sh);
  hline(c, headCx + 10, headCx + 15, headTop + 5, cream.base);

  // 6. Delicate warm cervine face + adorable fawn spots!
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.3) return 12.8 * (0.42 + Math.sin((t / 0.3) * (Math.PI / 2)) * 0.56);
      const u = (t - 0.3) / 0.7;
      return 12.8 * (0.98 * (1 - u * 0.48));
    },
    fur,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Creamy fawn spots on forehead & temples
  rect(c, headCx - 6, headTop + 3, 2, 2, '#fff7ed');
  rect(c, headCx - 3, headTop + 2, 2, 1, '#fff7ed');
  rect(c, headCx + 4, headTop + 3, 2, 2, '#fff7ed');
  px(c, headCx - 8, headTop + 13, '#fff7ed');
  // Delicate cream snout + oval dark nose
  const snoutY = headTop + 16;
  fillEllipse(c, headCx + 4, snoutY + 1, 6, 4, cream.base);
  fillEllipse(c, headCx + 4, snoutY - 1, 4, 2, '#ffffff');
  rect(c, headCx + 5, snoutY - 1, 4, 2, '#2d1a12');
  px(c, headCx + 6, snoutY - 1, '#78716c');
  hline(c, headCx + 4, headCx + 8, snoutY + 3, '#5c3317');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#0284c7',
    irisHi: '#bae6fd',
    brow: fur.sh2,
    variant: 'doe',
    blush: '#fda4af',
  });

  return applyPixelOutline(raw);
}

function buildDolphinKeeper(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  // MARINE CETACEAN — STRICTLY ZERO MAMMAL EARS!
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -2 : 0;

  const skin = makeRamp('#3b82f6');
  const belly = makeRamp('#f0f9ff');
  const overall = makeRamp('#1d4ed8');
  const shirt = makeRamp('#0f172a');
  const boot = makeRamp('#0369a1');

  // 1. Horizontal dolphin tail fluke curving gracefully behind!
  drawCetaceanTailFluke(c, cx, 67 + bobY, sway, skin, belly);

  // 2. Curved ocean-blue dorsal fin peeking cleanly behind shoulders!
  drawPixelLine(c, cx - 7, 47 + bobY, cx - 15, 37 + bobY, 4, skin.base);
  drawPixelLine(c, cx - 9, 44 + bobY, cx - 14, 38 + bobY, 2, skin.hi);
  rect(c, cx - 13, 42 + bobY, 6, 6, skin.sh);

  // 3. Waterproof deck boots & overall legs
  drawBootsAndTrousers(c, cx, overall, boot, { trimColor: '#22d3ee' });

  // 4. Deep-sea aquarium waterproof overalls + luminous aqua trim + lanyard
  const torsoTop = 48 + bobY;
  const torsoBot = 71 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 9.8 + Math.sin(t * Math.PI) * 0.8, shirt, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Overall bib & straps
  rect(c, cx - 6, torsoTop, 2, 7, overall.hi);
  rect(c, cx + 5, torsoTop, 2, 7, overall.hi);
  rect(c, cx - 7, torsoTop + 6, 15, 16, overall.base);
  hline(c, cx - 7, cx + 7, torsoTop + 6, '#22d3ee');
  px(c, cx - 5, torsoTop + 7, '#facc15');
  px(c, cx + 5, torsoTop + 7, '#facc15');
  // Wave emblem pocket
  rect(c, cx - 4, torsoTop + 11, 9, 6, overall.sh);
  hline(c, cx - 3, cx + 3, torsoTop + 13, '#38bdf8');
  hline(c, cx - 2, cx + 2, torsoTop + 15, '#bae6fd');
  // Yellow waterproof whistle lanyard
  drawPixelLine(c, cx - 3, torsoTop + 1, cx + 1, torsoTop + 8, 1, '#facc15');
  rect(c, cx, torsoTop + 8, 3, 2, '#fef08a');

  // 5. Sleek rounded blue dolphin flippers!
  drawPixelLine(c, cx - 10, torsoTop + 4, cx - 14, torsoTop + 14, 4, skin.base);
  drawPixelLine(c, cx - 10, torsoTop + 4, cx - 13, torsoTop + 12, 2, skin.hi);
  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 16, torsoTop - 3, 4, skin.base);
    drawPixelLine(c, cx + 10, torsoTop + 3, cx + 16, torsoTop - 4, 2, skin.hi);
    // Glowing aqua star-projector remote / light wand!
    rect(c, cx + 16, torsoTop - 10, 4, 8, '#0f172a');
    rect(c, cx + 16, torsoTop - 12, 4, 3, '#22d3ee');
    px(c, cx + 17, torsoTop - 11, '#ffffff');
  } else {
    drawPixelLine(c, cx + 10, torsoTop + 4, cx + 14, torsoTop + 14, 4, skin.base);
    drawPixelLine(c, cx + 10, torsoTop + 4, cx + 13, torsoTop + 12, 2, skin.hi);
  }

  // 6. Smooth hydrodynamic rounded cetacean dolphin head (ZERO MAMMAL EARS!)
  const headTop = 22 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(13.8, { crownRatio: 0.34, cheekBoost: 0.14, cheekCenter: 0.6, chinRatio: 0.42, domePower: 0.88 }),
    skin,
    { highlightRows: 3, shadowRows: 2 }
  );
  // Smooth white dolphin lower jaw & cheek contour
  fillEllipse(c, headCx + 2, headTop + 19, 10, 5, belly.base);
  hline(c, headCx - 5, headCx + 9, headTop + 17, '#ffffff');

  // Glossy aquatic highlight on rounded forehead melon
  rect(c, headCx - 3, headTop + 2, 5, 2, skin.hi2);
  px(c, headCx + 2, headTop + 3, '#ffffff');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#0284c7',
    irisHi: '#bae6fd',
    variant: 'round',
    blush: '#fda4af',
  });

  // Iconic sculpted projecting dolphin rostrum / happy curved beak smile (drawn cleanly in front!)
  const rosY = headTop + 15;
  rect(c, headCx + 10, rosY, 9, 3, skin.base);
  hline(c, headCx + 11, headCx + 17, rosY, skin.hi);
  rect(c, headCx + 18, rosY + 1, 3, 2, skin.base);
  rect(c, headCx + 10, rosY + 3, 10, 3, belly.base);
  hline(c, headCx + 11, headCx + 19, rosY + 3, '#ffffff');
  // Upward joyful dolphin grin line
  hline(c, headCx + 10, headCx + 18, rosY + 4, '#1e3a8a');
  px(c, headCx + 9, rosY + 3, '#1e3a8a');

  return applyPixelOutline(raw);
}

function buildWhiteLion(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;

  const fur = makeRamp('#f8fafc');
  const mane = makeRamp('#eab308');
  const coat = makeRamp('#1e293b');
  const sash = makeRamp('#dc2626');
  const pants = makeRamp('#0f172a');
  const boot = makeRamp('#3b2314');

  // 1. Slender white lion tail with fluffy pale-golden tuft!
  const sway = frame === 1 ? -2 : 0;
  drawPixelLine(c, cx - 8, 69 + bobY, cx - 22, 65 + bobY + sway, 3, fur.base);
  drawPixelLine(c, cx - 22, 65 + bobY + sway, cx - 26, 57 + bobY + sway, 2, fur.hi);
  fillEllipse(c, cx - 27, 54 + bobY + sway, 4, 5, mane.base);
  fillEllipse(c, cx - 27, 52 + bobY + sway, 2, 3, mane.hi2);

  // 2. Guard boots & dark patrol trousers
  drawBootsAndTrousers(c, cx, pants, boot, { buckleColor: '#facc15' });

  // 3. Broad-shouldered indigo night-patrol coat with gold epaulets & crimson sash
  const torsoTop = 47 + bobY;
  const torsoBot = 72 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 10.8 + Math.sin(t * Math.PI) * 0.9, coat, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Gold shoulder epaulets
  rect(c, cx - 12, torsoTop, 5, 3, '#facc15');
  rect(c, cx + 8, torsoTop, 5, 3, '#facc15');
  // Crimson diagonal patrol sash
  drawPixelLine(c, cx - 8, torsoTop + 2, cx + 8, torsoTop + 18, 2, sash.base);
  drawPixelLine(c, cx - 8, torsoTop + 1, cx + 7, torsoTop + 16, 1, sash.hi);
  // Double-breasted brass buttons
  for (const by of [torsoTop + 8, torsoTop + 13, torsoTop + 18]) {
    px(c, cx - 3, by, '#fde047');
    px(c, cx + 3, by, '#fde047');
  }
  hline(c, cx - 10, cx + 10, torsoBot - 1, '#facc15');

  // 4. Arms & warm brass patrol lantern in frame 1
  rect(c, cx - 14, torsoTop + 3, 4, 13, coat.base);
  rect(c, cx - 14, torsoTop + 15, 4, 3, fur.base);
  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 16, torsoTop, 4, coat.base);
    fillEllipse(c, cx + 17, torsoTop, 3, 2, fur.base);
    // Warm golden brass guard lantern
    rect(c, cx + 16, torsoTop + 2, 7, 9, '#78350f');
    rect(c, cx + 17, torsoTop + 3, 5, 6, '#fde047');
    rect(c, cx + 18, torsoTop + 4, 3, 3, '#ffffff');
    hline(c, cx + 16, cx + 22, torsoTop + 2, '#facc15');
  } else {
    rect(c, cx + 10, torsoTop + 3, 4, 13, coat.base);
    rect(c, cx + 10, torsoTop + 15, 4, 3, fur.base);
  }

  // 5. Lush radiating pale-golden mane behind & framing face!
  const headTop = 21 + bobY;
  const headBot = 45 + bobY;
  const headCx = cx + 1;
  fillEllipse(c, headCx, headTop + 13, 18, 17, mane.base);
  fillEllipse(c, headCx - 1, headTop + 9, 15, 11, mane.hi);
  fillEllipse(c, headCx, headTop + 22, 14, 9, mane.sh);
  // Mane crown spikes & chest plume
  rect(c, headCx - 6, headTop - 5, 12, 4, mane.hi);
  rect(c, headCx - 3, headTop - 7, 6, 3, mane.hi2);
  rect(c, headCx - 19, headTop + 10, 4, 7, mane.base);
  rect(c, headCx + 15, headTop + 10, 4, 7, mane.sh);
  // Chest mane bib overlapping collar
  fillEllipse(c, headCx, headBot + 3, 8, 5, mane.hi);
  fillEllipse(c, headCx, headBot + 5, 5, 4, mane.base);

  // Rounded snowy-white lion ears peeking cleanly out of golden mane!
  fillEllipse(c, headCx - 11, headTop + 1, 4, 4, fur.base);
  fillEllipse(c, headCx - 11, headTop + 2, 2, 2, '#fecdd3');
  fillEllipse(c, headCx + 10, headTop + 1, 4, 4, fur.base);
  fillEllipse(c, headCx + 10, headTop + 2, 2, 2, '#fecdd3');

  // 6. Noble snowy-white lion face & broad feline muzzle
  fillSculptedShape(
    c,
    headCx,
    headTop + 1,
    headBot,
    makeChibiHeadProfile(13.0, { crownRatio: 0.36, cheekBoost: 0.14, cheekCenter: 0.6, chinRatio: 0.44 }),
    fur,
    { highlightRows: 2, shadowRows: 2 }
  );
  const snoutY = headTop + 16;
  fillEllipse(c, headCx + 3, snoutY + 1, 6, 4, '#ffffff');
  // Broad feline lion nose
  rect(c, headCx + 3, snoutY - 1, 5, 3, '#be8c7d');
  rect(c, headCx + 4, snoutY + 2, 3, 1, '#9f6b5c');
  px(c, headCx + 4, snoutY - 1, '#fecdd3');
  hline(c, headCx + 2, headCx + 8, snoutY + 4, '#4a2b1d');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#d97706',
    irisHi: '#fef08a',
    brow: mane.sh2,
    variant: 'feline',
    blush: '#fda4af',
  });

  return applyPixelOutline(raw);
}

function buildOwlDirector(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  // AVIAN OWL — STRICTLY ZERO MAMMAL EARS!
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;

  const feather = makeRamp('#785134');
  const disc = makeRamp('#fef3c7');
  const coat = makeRamp('#7f1d1d');
  const vest = makeRamp('#f5e6c8');
  const pants = makeRamp('#292524');
  const talon = makeRamp('#d97706');

  // 1. Feathered avian tail fan peeking below velvet coat
  fillEllipse(c, cx - 10, 74 + bobY, 6, 4, feather.sh);
  rect(c, cx - 15, 75 + bobY, 7, 3, feather.sh2);
  hline(c, cx - 14, cx - 9, 74 + bobY, feather.hi);

  // 2. Avian legs & golden talons
  for (const lx of [cx - 6, cx + 2]) {
    rect(c, lx, 72, 5, 11, pants.base);
    rect(c, lx + 1, 82, 3, 5, talon.base);
    hline(c, lx - 1, lx + 5, 87, talon.base);
    hline(c, lx, lx + 4, 88, talon.sh2);
    px(c, lx - 1, 88, '#fef08a');
    px(c, lx + 5, 88, '#fef08a');
  }

  // 3. Burgundy velvet director coat + cream waistcoat + golden watch chain
  const torsoTop = 48 + bobY;
  const torsoBot = 73 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 10.6 + Math.sin(t * Math.PI) * 1.4, coat, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Cream waistcoat center panel
  rect(c, cx - 4, torsoTop + 2, 9, 17, vest.base);
  rect(c, cx - 3, torsoTop + 3, 4, 14, vest.hi);
  // Gold buttons & pocket watch chain
  px(c, cx, torsoTop + 6, '#eab308');
  px(c, cx, torsoTop + 10, '#eab308');
  px(c, cx, torsoTop + 14, '#eab308');
  drawPixelLine(c, cx + 1, torsoTop + 12, cx + 6, torsoTop + 14, 1, '#facc15');
  // Velvet lapel trim
  drawPixelLine(c, cx - 5, torsoTop + 1, cx - 5, torsoTop + 16, 1, '#facc15');
  drawPixelLine(c, cx + 5, torsoTop + 1, cx + 5, torsoTop + 16, 1, '#facc15');

  // 4. Folded feathered brown wing-sleeves & brass film reel in frame 1
  drawAvianWingSleeve(c, cx - 11, torsoTop + 2, feather, '#451a03', 'left', false);
  drawAvianWingSleeve(c, cx + 9, torsoTop + 2, feather, '#451a03', 'right', frame === 1);
  if (frame === 1) {
    // Gleaming antique brass film reel!
    fillEllipse(c, cx + 20, torsoTop - 6, 5, 5, '#b45309');
    fillEllipse(c, cx + 20, torsoTop - 6, 3, 3, '#facc15');
    px(c, cx + 20, torsoTop - 6, '#0f172a');
    px(c, cx + 18, torsoTop - 8, '#fef9c3');
  }

  // 5. Sculpted feathered owl head with feathery plumicorn brow-tufts (ZERO mammal ears!)
  const headTop = 22 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(14.2, { crownRatio: 0.38, cheekBoost: 0.16, cheekCenter: 0.6, chinRatio: 0.44 }),
    feather,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Feathered owl plumicorn brow tufts (swept outward feathers!)
  drawPixelLine(c, headCx - 8, headTop + 2, headCx - 15, headTop - 4, 2, feather.base);
  px(c, headCx - 16, headTop - 5, feather.hi);
  drawPixelLine(c, headCx + 7, headTop + 2, headCx + 14, headTop - 4, 2, feather.sh);
  px(c, headCx + 15, headTop - 5, feather.base);
  // Heart-shaped pale owl facial disc framing the glossy eyes & spectacles
  fillEllipse(c, headCx - 4, headTop + 12, 7, 7, disc.base);
  fillEllipse(c, headCx + 6, headTop + 12, 6, 7, disc.base);
  fillEllipse(c, headCx + 1, headTop + 16, 8, 5, disc.hi2);
  // Subtle feather barring on crown
  px(c, headCx - 4, headTop + 3, feather.sh2);
  px(c, headCx + 2, headTop + 3, feather.sh2);
  px(c, headCx - 1, headTop + 5, feather.sh2);

  // Expressive wise owl eyes + GOLD-RIMMED ROUND SPECTACLES!
  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#d97706',
    irisHi: '#fef08a',
    variant: 'wise',
    glasses: 'gold',
    blush: '#fda4af',
  });

  // Sculpted hooked golden-amber owl beak (drawn OVER lower bridge)
  const beakY = headTop + 13;
  rect(c, headCx, beakY, 4, 3, '#f59e0b');
  rect(c, headCx + 1, beakY + 3, 2, 2, '#b45309');
  px(c, headCx + 1, beakY, '#fef08a');

  // Dapper tiny burgundy director top-hat perched neatly between feathered tufts
  rect(c, headCx - 7, headTop - 7, 14, 6, coat.base);
  hline(c, headCx - 6, headCx + 5, headTop - 7, coat.hi);
  hline(c, headCx - 7, headCx + 6, headTop - 2, '#facc15');
  hline(c, headCx - 10, headCx + 9, headTop - 1, coat.sh2);

  return applyPixelOutline(raw);
}

// =========================================================================
// 6..8: LIGHTHOUSE MYSTERY CAST
// =========================================================================

function buildSeagullCaptain(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  // AVIAN SEAGULL — STRICTLY ZERO MAMMAL EARS!
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;

  const white = makeRamp('#f8fafc');
  const wingGrey = makeRamp('#64748b');
  const slicker = makeRamp('#eab308');
  const scarf = makeRamp('#0f766e');
  const pants = makeRamp('#1e3a5f');
  const webFoot = makeRamp('#f97316');

  // 1. Crisp white gull tail feathers peeking behind slicker
  fillEllipse(c, cx - 11, 73 + bobY, 6, 3, white.base);
  rect(c, cx - 16, 73 + bobY, 4, 2, '#334155');

  // 2. Navy trousers & orange webbed seagull feet!
  for (const lx of [cx - 6, cx + 2]) {
    rect(c, lx, 71, 5, 11, pants.base);
    rect(c, lx + 1, 82, 3, 4, webFoot.base);
    // Webbed orange gull foot!
    rect(c, lx - 1, 86, 8, 3, webFoot.base);
    hline(c, lx, lx + 6, 86, webFoot.hi);
    hline(c, lx - 1, lx + 6, 88, webFoot.sh2);
  }

  // 3. Weathered yellow oiled rain slicker + teal coastal scarf
  const torsoTop = 48 + bobY;
  const torsoBot = 74 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 9.8 + t * 2.4, slicker, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Slicker placket & toggle clasps
  rect(c, cx, torsoTop + 4, 2, 20, slicker.sh);
  for (const by of [torsoTop + 8, torsoTop + 14, torsoTop + 20]) {
    rect(c, cx - 2, by, 5, 2, '#451a03');
    px(c, cx + 1, by, '#fde047');
  }
  // Sea-green scarf around neck
  rect(c, cx - 8, torsoTop - 1, 16, 4, scarf.base);
  hline(c, cx - 7, cx + 6, torsoTop - 1, scarf.hi);
  rect(c, cx + 2, torsoTop + 3, 4, 6, scarf.base);

  // 4. Slate-grey feathered gull wings & steaming ginger-tea mug in frame 1!
  drawAvianWingSleeve(c, cx - 11, torsoTop + 3, wingGrey, '#1e293b', 'left', false);
  drawAvianWingSleeve(c, cx + 9, torsoTop + 3, wingGrey, '#1e293b', 'right', frame === 1);
  if (frame === 1) {
    // Steaming copper ginger-tea mug!
    rect(c, cx + 17, torsoTop - 8, 6, 6, '#b45309');
    rect(c, cx + 18, torsoTop - 7, 3, 4, '#f59e0b');
    rect(c, cx + 23, torsoTop - 7, 2, 4, '#b45309');
    px(c, cx + 19, torsoTop - 10, '#e2e8f0');
    px(c, cx + 21, torsoTop - 12, '#ffffff');
  }

  // 5. Smooth snowy-white rounded feathered seagull head (ZERO MAMMAL EARS!)
  const headTop = 23 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(13.8, { crownRatio: 0.36, cheekBoost: 0.15, cheekCenter: 0.62, chinRatio: 0.42 }),
    white,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Subtle feather cheek tuft
  rect(c, headCx - 14, headTop + 13, 3, 3, white.sh);

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#0284c7',
    irisHi: '#bae6fd',
    brow: '#94a3b8',
    variant: 'round',
    blush: '#fda4af',
  });

  // Sculpted golden-yellow seagull beak with iconic crimson gonys spot (drawn cleanly in front!)
  const beakY = headTop + 14;
  rect(c, headCx + 9, beakY, 12, 3, '#facc15');
  hline(c, headCx + 10, headCx + 19, beakY, '#fef08a');
  rect(c, headCx + 20, beakY + 1, 2, 3, '#eab308'); // Hooked gull beak tip
  rect(c, headCx + 9, beakY + 3, 11, 2, '#d97706');
  rect(c, headCx + 16, beakY + 3, 3, 2, '#dc2626'); // Signature red gull beak spot!
  hline(c, headCx + 9, headCx + 19, beakY + 2, '#92400e');

  // 6. Navy Captain's Peaked Cap with Gold Anchor Insignia!
  const capY = headTop - 5;
  rect(c, headCx - 11, capY + 1, 22, 6, '#1e3a5f');
  hline(c, headCx - 10, headCx + 9, capY + 1, '#3b82f6');
  rect(c, headCx - 10, capY + 6, 23, 2, '#0f172a');
  hline(c, headCx - 10, headCx + 9, capY + 5, '#facc15');
  // Tiny gold anchor emblem
  rect(c, headCx, capY + 2, 2, 3, '#fde047');
  hline(c, headCx - 1, headCx + 2, capY + 4, '#fde047');

  return applyPixelOutline(raw);
}

function buildOtterPostman(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -2 : 0;

  const fur = makeRamp('#8b5a2b');
  const muzzle = makeRamp('#f5e6d3');
  const jacket = makeRamp('#0369a1');
  const satchel = makeRamp('#92400e');
  const pants = makeRamp('#1e293b');
  const paw = makeRamp('#5c3a21');

  // 1. Thick tapered muscular sea-otter tail curving behind!
  drawPixelLine(c, cx - 7, 70 + bobY, cx - 23, 66 + bobY + sway, 6, fur.sh);
  drawPixelLine(c, cx - 8, 69 + bobY, cx - 22, 65 + bobY + sway, 4, fur.base);
  drawPixelLine(c, cx - 10, 68 + bobY, cx - 20, 64 + bobY + sway, 2, fur.hi);
  rect(c, cx - 27, 64 + bobY + sway, 4, 3, fur.sh2);

  // 2. Legs & webbed dark-brown otter paws
  drawBootsAndTrousers(c, cx, pants, paw, { trimColor: '#38bdf8' });

  // 3. Coastal postman uniform jacket + sea-salt leather mail satchel with drift-letter!
  const torsoTop = 48 + bobY;
  const torsoBot = 71 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 9.8 + Math.sin(t * Math.PI) * 1.0, jacket, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Cream sailor-postman collar & gold buttons
  rect(c, cx - 6, torsoTop, 12, 4, '#f8fafc');
  rect(c, cx - 2, torsoTop + 3, 4, 3, '#ef4444');
  px(c, cx, torsoTop + 9, '#facc15');
  px(c, cx, torsoTop + 14, '#facc15');

  // Crossbody leather mail satchel + corked drift letter!
  drawPixelLine(c, cx - 8, torsoTop + 1, cx + 6, torsoTop + 16, 2, satchel.base);
  rect(c, cx - 9, torsoTop + 14, 11, 8, satchel.sh);
  rect(c, cx - 8, torsoTop + 15, 9, 6, satchel.base);
  hline(c, cx - 9, cx + 1, torsoTop + 14, satchel.hi);
  rect(c, cx - 5, torsoTop + 17, 3, 2, '#facc15');
  // White letter peeking out of mail pouch
  rect(c, cx - 7, torsoTop + 10, 6, 4, '#ffffff');
  px(c, cx - 4, torsoTop + 12, '#dc2626');

  // 4. Arms & drift-bottle letter in frame 1!
  rect(c, cx - 13, torsoTop + 3, 4, 11, jacket.base);
  fillEllipse(c, cx - 11, torsoTop + 15, 3, 2, paw.base);
  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop - 1, 4, jacket.base);
    fillEllipse(c, cx + 16, torsoTop - 2, 3, 2, paw.base);
    // Sea-glass drift bottle with rolled parchment!
    rect(c, cx + 17, torsoTop - 10, 5, 7, '#67e8f9');
    rect(c, cx + 18, torsoTop - 9, 3, 5, '#fef3c7');
    rect(c, cx + 18, torsoTop - 12, 3, 2, '#b45309');
    px(c, cx + 17, torsoTop - 9, '#ffffff');
  } else {
    rect(c, cx + 9, torsoTop + 3, 4, 11, jacket.base);
    fillEllipse(c, cx + 11, torsoTop + 15, 3, 2, paw.base);
  }

  // 5. Plush round sea-otter head + tiny low-set rounded otter ears!
  const headTop = 23 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillEllipse(c, headCx - 12, headTop + 5, 3, 3, fur.base);
  px(c, headCx - 12, headTop + 5, muzzle.base);
  fillEllipse(c, headCx + 11, headTop + 5, 3, 3, fur.sh);

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(14.2, { crownRatio: 0.35, cheekBoost: 0.17, cheekCenter: 0.64, chinRatio: 0.44 }),
    fur,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Creamy-tan otter cheek/muzzle pads
  const snoutY = headTop + 15;
  fillEllipse(c, headCx + 3, snoutY + 1, 8, 5, muzzle.base);
  fillEllipse(c, headCx + 3, snoutY - 1, 6, 3, '#ffffff');
  // Broad diamond dark otter nose + cute smile + white whiskers!
  rect(c, headCx + 4, snoutY - 1, 5, 3, '#1e1b18');
  rect(c, headCx + 5, snoutY + 2, 3, 1, '#1e1b18');
  px(c, headCx + 5, snoutY - 1, '#9ca3af');
  hline(c, headCx + 3, headCx + 8, snoutY + 4, '#5c3a21');
  drawPixelLine(c, headCx - 4, snoutY + 1, headCx - 10, snoutY, 1, '#ffffff');
  drawPixelLine(c, headCx - 4, snoutY + 3, headCx - 10, snoutY + 4, 1, '#ffffff');
  drawPixelLine(c, headCx + 10, snoutY + 1, headCx + 16, snoutY, 1, '#ffffff');
  drawPixelLine(c, headCx + 10, snoutY + 3, headCx + 16, snoutY + 4, 1, '#ffffff');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#92400e',
    irisHi: '#fcd34d',
    brow: fur.sh2,
    variant: 'round',
    blush: '#fda4af',
  });

  // 6. Jaunty coastal postman cap!
  rect(c, headCx - 9, headTop - 4, 18, 5, jacket.base);
  hline(c, headCx - 8, headCx + 7, headTop - 4, jacket.hi);
  rect(c, headCx - 8, headTop, 20, 2, '#0f172a');
  rect(c, headCx, headTop - 3, 4, 2, '#fde047');

  return applyPixelOutline(raw);
}

function buildBelugaOfficer(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  // MARINE CETACEAN — STRICTLY ZERO MAMMAL EARS!
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -2 : 0;

  const pearl = makeRamp('#f1f5f9');
  const ice = makeRamp('#e0f2fe');
  const coat = makeRamp('#0f4c5c');
  const scarf = makeRamp('#f8fafc');
  const pants = makeRamp('#164e63');
  const boot = makeRamp('#0f172a');

  // 1. Broad pearly-white horizontal beluga tail fluke curving gracefully behind!
  drawCetaceanTailFluke(c, cx, 68 + bobY, sway, pearl, ice);

  // 2. Officer trousers & boots
  drawBootsAndTrousers(c, cx, pants, boot, { trimColor: '#7dd3fc' });

  // 3. Naval meteorologist coat + white officer scarf + brass barometer dial!
  const torsoTop = 48 + bobY;
  const torsoBot = 72 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 10.6 + Math.sin(t * Math.PI) * 1.0, coat, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Crisp white officer scarf
  rect(c, cx - 8, torsoTop - 1, 16, 4, scarf.base);
  hline(c, cx - 7, cx + 6, torsoTop - 1, '#ffffff');
  rect(c, cx - 2, torsoTop + 3, 5, 7, scarf.base);
  // Brass barometer dial slung across chest!
  drawPixelLine(c, cx - 7, torsoTop + 2, cx + 5, torsoTop + 12, 1, '#b45309');
  fillEllipse(c, cx + 4, torsoTop + 13, 4, 4, '#eab308');
  fillEllipse(c, cx + 4, torsoTop + 13, 2, 2, '#f0f9ff');
  px(c, cx + 4, torsoTop + 12, '#dc2626'); // Barometer needle!
  // Silver coat buttons
  px(c, cx - 4, torsoTop + 10, '#e2e8f0');
  px(c, cx - 4, torsoTop + 15, '#e2e8f0');
  hline(c, cx - 10, cx + 10, torsoBot - 1, '#7dd3fc');

  // 4. Smooth pearly-white whale flippers & brass acoustic tuning fork in frame 1!
  drawPixelLine(c, cx - 10, torsoTop + 4, cx - 14, torsoTop + 14, 4, pearl.base);
  drawPixelLine(c, cx - 10, torsoTop + 4, cx - 13, torsoTop + 12, 2, '#ffffff');
  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 16, torsoTop - 2, 4, pearl.base);
    // Gleaming brass tuning fork!
    rect(c, cx + 18, torsoTop - 5, 2, 5, '#eab308');
    hline(c, cx + 16, cx + 21, torsoTop - 6, '#facc15');
    rect(c, cx + 16, torsoTop - 12, 2, 6, '#fde047');
    rect(c, cx + 20, torsoTop - 12, 2, 6, '#fde047');
    px(c, cx + 14, torsoTop - 10, '#7dd3fc'); // Sound wave gleam
    px(c, cx + 23, torsoTop - 10, '#7dd3fc');
  } else {
    drawPixelLine(c, cx + 10, torsoTop + 4, cx + 14, torsoTop + 14, 4, pearl.base);
    drawPixelLine(c, cx + 10, torsoTop + 4, cx + 13, torsoTop + 12, 2, '#ffffff');
  }

  // 5. Iconic luminous pearly-white Beluga head with smooth rounded MELON forehead (ZERO MAMMAL EARS!)
  const headTop = 19 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(14.2, { crownRatio: 0.4, cheekBoost: 0.15, cheekCenter: 0.58, chinRatio: 0.42, domePower: 0.8 }),
    pearl,
    { highlightRows: 4, shadowRows: 2 }
  );
  // Extra glossy rounded beluga melon sheen on upper brow
  fillEllipse(c, headCx + 2, headTop + 5, 7, 4, '#ffffff');
  // Gentle upturned short beluga rostrum smile!
  const rosY = headTop + 17;
  fillEllipse(c, headCx + 11, rosY + 2, 5, 3, pearl.base);
  hline(c, headCx + 10, headCx + 15, rosY, '#ffffff');
  hline(c, headCx + 7, headCx + 15, rosY + 3, '#475569');
  px(c, headCx + 6, rosY + 2, '#475569');

  drawExpressiveEyes(c, headCx, headTop + 12, blink, {
    iris: '#0284c7',
    irisHi: '#bae6fd',
    variant: 'round',
    blush: '#fda4af',
  });

  // Tiny tilted weather-officer badge cap perched back on crown
  rect(c, headCx - 8, headTop - 3, 12, 4, coat.base);
  hline(c, headCx - 7, headCx + 2, headTop - 3, coat.hi);
  hline(c, headCx - 8, headCx + 3, headTop, '#facc15');

  return applyPixelOutline(raw);
}

// =========================================================================
// 9..13: MAPLE NIGHT PARADE CAST
// =========================================================================

function buildFoxMiko(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -2 : 0;

  const fur = makeRamp('#ea580c');
  const cream = makeRamp('#fff7ed');
  const whiteRobe = makeRamp('#f8fafc');
  const hakama = makeRamp('#dc2626');

  // 1. Lush vermilion-orange fox tail with snowy tip
  drawFoxPlumeTail(c, cx, bobY, sway, fur, cream);

  // 2. White tabi socks & crimson-strap zori sandals
  drawZoriOrGetaFeet(c, cx, '#f8fafc', '#dc2626', '#d6b280');

  // 3. Miko white kimono top & pleated vermilion hakama skirt!
  const torsoTop = 48 + bobY;
  const torsoBot = 82 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoTop + 13, (t) => 9.0 + t * 1.2, whiteRobe, {
    highlightRows: 2,
    shadowRows: 1,
  });
  // Red kimono collar cross
  drawPixelLine(c, cx - 5, torsoTop, cx + 1, torsoTop + 7, 2, '#dc2626');
  drawPixelLine(c, cx + 5, torsoTop, cx - 1, torsoTop + 7, 2, '#ef4444');
  // Flowing pleated vermilion hakama skirt
  fillSculptedShape(c, cx, torsoTop + 11, torsoBot, (t) => 9.5 + t * 3.8, hakama, {
    highlightRows: 1,
    shadowRows: 2,
  });
  // Crisp hakama pleats & waist ribbon
  rect(c, cx - 4, torsoTop + 14, 1, 18, hakama.sh2);
  rect(c, cx + 1, torsoTop + 14, 1, 18, hakama.sh2);
  rect(c, cx + 5, torsoTop + 14, 1, 17, hakama.sh2);
  rect(c, cx - 9, torsoTop + 11, 18, 3, hakama.hi);
  rect(c, cx - 2, torsoTop + 11, 5, 3, '#fde047'); // Gold waist cord knot

  // 4. Wide draping white miko sleeves & gohei bell-wand in frame 1!
  rect(c, cx - 15, torsoTop + 2, 6, 15, whiteRobe.base);
  rect(c, cx - 15, torsoTop + 2, 2, 14, '#ffffff');
  hline(c, cx - 15, cx - 10, torsoTop + 16, '#dc2626');
  fillEllipse(c, cx - 12, torsoTop + 17, 2, 2, fur.base);

  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop - 1, 5, whiteRobe.base);
    fillEllipse(c, cx + 16, torsoTop - 2, 2, 2, fur.base);
    // Shrine gohei wand with golden bell & white paper shide streamers!
    drawPixelLine(c, cx + 17, torsoTop + 3, cx + 19, torsoTop - 13, 2, '#92400e');
    fillEllipse(c, cx + 19, torsoTop - 13, 3, 3, '#facc15');
    px(c, cx + 18, torsoTop - 14, '#fef9c3');
    rect(c, cx + 14, torsoTop - 11, 3, 5, '#ffffff');
    rect(c, cx + 21, torsoTop - 11, 3, 5, '#ffffff');
    rect(c, cx + 22, torsoTop - 7, 3, 4, '#f1f5f9');
  } else {
    rect(c, cx + 9, torsoTop + 2, 6, 15, whiteRobe.base);
    rect(c, cx + 9, torsoTop + 2, 2, 14, '#ffffff');
    hline(c, cx + 9, cx + 14, torsoTop + 16, '#dc2626');
    fillEllipse(c, cx + 12, torsoTop + 17, 2, 2, fur.base);
  }

  // 5. Tall fox ears + crimson ribbon hair-tie with maple leaf!
  const headTop = 22 + bobY;
  const headBot = 45 + bobY;
  const headCx = cx + 1;
  drawFoxEars(c, headCx, headTop, fur, cream, '#1e293b');
  drawFoxHeadAndSnout(c, headCx, headTop, headBot, fur, cream);
  // Crimson shrine ribbon bow beside left ear
  rect(c, headCx - 12, headTop + 1, 5, 3, '#dc2626');
  rect(c, headCx - 11, headTop + 4, 2, 4, '#ef4444');
  px(c, headCx - 10, headTop + 2, '#fde047');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#d97706',
    irisHi: '#fef08a',
    brow: fur.sh2,
    variant: 'doe',
    blush: '#fda4af',
  });

  return applyPixelOutline(raw);
}

function buildTanukiTeller(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -2 : 0;

  const fur = makeRamp('#92400e');
  const cream = makeRamp('#fef3c7');
  const mask = makeRamp('#292524');
  const robe = makeRamp('#b45309');
  const obi = makeRamp('#1e3a5f');

  // 1. Plush striped bushy tanuki tail!
  const ty = 66 + bobY + sway;
  fillEllipse(c, cx - 16, ty, 10, 7, fur.base);
  fillEllipse(c, cx - 22, ty - 2, 8, 6, fur.base);
  rect(c, cx - 18, ty - 6, 3, 12, mask.base);
  rect(c, cx - 25, ty - 6, 3, 10, mask.base);
  fillEllipse(c, cx - 28, ty - 3, 4, 4, mask.sh2);

  // 2. Wooden geta sandals
  drawZoriOrGetaFeet(c, cx, '#f5e6d3', '#b91c1c', '#92400e');

  // 3. Cozy amber storytelling kimono + indigo obi sash & gourd flask!
  const torsoTop = 48 + bobY;
  const torsoBot = 81 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 10.8 + Math.sin(t * Math.PI) * 2.0, robe, {
    highlightRows: 2,
    shadowRows: 2,
  });
  drawPixelLine(c, cx - 5, torsoTop, cx + 2, torsoTop + 8, 2, '#fef3c7');
  drawPixelLine(c, cx + 5, torsoTop, cx - 1, torsoTop + 8, 2, '#f5e6c8');
  // Indigo obi waist sash + lucky gourd flask
  rect(c, cx - 11, torsoTop + 13, 22, 5, obi.base);
  hline(c, cx - 10, cx + 9, torsoTop + 13, obi.hi);
  rect(c, cx - 2, torsoTop + 14, 5, 3, '#facc15');
  fillEllipse(c, cx - 8, torsoTop + 19, 3, 3, '#f59e0b');
  fillEllipse(c, cx - 8, torsoTop + 16, 2, 2, '#fbbf24');

  // 4. Arms & storytelling folding fan (折扇) in frame 1!
  rect(c, cx - 15, torsoTop + 3, 5, 12, robe.base);
  fillEllipse(c, cx - 12, torsoTop + 16, 3, 2, mask.base);
  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 5, cx + 15, torsoTop, 5, robe.base);
    fillEllipse(c, cx + 16, torsoTop - 1, 3, 2, mask.base);
    // Open crimson-and-gold folding fan!
    fillEllipse(c, cx + 20, torsoTop - 7, 6, 5, '#fef3c7');
    hline(c, cx + 15, cx + 25, torsoTop - 10, '#dc2626');
    hline(c, cx + 16, cx + 24, torsoTop - 9, '#facc15');
    drawPixelLine(c, cx + 17, torsoTop - 2, cx + 20, torsoTop - 11, 1, '#92400e');
    drawPixelLine(c, cx + 17, torsoTop - 2, cx + 24, torsoTop - 9, 1, '#92400e');
  } else {
    rect(c, cx + 10, torsoTop + 3, 5, 12, robe.base);
    fillEllipse(c, cx + 12, torsoTop + 16, 3, 2, mask.base);
  }

  // 5. Round tanuki ears, chubby head, iconic dark eye mask & RED MAPLE LEAF ON CROWN!
  const headTop = 23 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillEllipse(c, headCx - 11, headTop + 1, 4, 4, fur.base);
  rect(c, headCx - 13, headTop - 2, 4, 2, mask.base);
  fillEllipse(c, headCx - 11, headTop + 2, 2, 2, cream.base);
  fillEllipse(c, headCx + 10, headTop + 1, 4, 4, fur.base);
  rect(c, headCx + 9, headTop - 2, 4, 2, mask.base);

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(14.2, { crownRatio: 0.35, cheekBoost: 0.17, cheekCenter: 0.62, chinRatio: 0.44 }),
    fur,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Iconic dark tanuki eye mask patches framing the glossy eyes!
  fillEllipse(c, headCx - 4, headTop + 11, 6, 4, mask.base);
  fillEllipse(c, headCx + 6, headTop + 11, 5, 4, mask.base);
  // Cream tanuki muzzle
  const snoutY = headTop + 15;
  fillEllipse(c, headCx + 3, snoutY + 1, 7, 4, cream.base);
  rect(c, headCx + 4, snoutY - 1, 4, 2, '#1c1917');
  hline(c, headCx + 3, headCx + 9, snoutY + 3, '#5c3317');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#d97706',
    irisHi: '#fde047',
    variant: 'round',
    blush: '#fda4af',
  });

  // Signature bright crimson autumn maple leaf perched atop crown!
  const ly = headTop - 5;
  rect(c, headCx - 4, ly + 1, 8, 4, '#dc2626');
  rect(c, headCx - 2, ly - 1, 4, 5, '#ef4444');
  px(c, headCx - 5, ly + 2, '#f97316');
  px(c, headCx + 4, ly + 2, '#f97316');
  px(c, headCx, ly - 2, '#fb923c');
  rect(c, headCx, ly + 4, 1, 2, '#78350f');

  return applyPixelOutline(raw);
}

function buildBlackcatCraft(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -2 : 0;

  const fur = makeRamp('#27272a');
  const happi = makeRamp('#312e81');
  const apron = makeRamp('#1e293b');
  const trim = makeRamp('#dc2626');

  // 1. Sleek curved S-shaped black cat tail!
  drawPixelLine(c, cx - 8, 69 + bobY, cx - 19, 64 + bobY + sway, 4, fur.base);
  drawPixelLine(c, cx - 19, 64 + bobY + sway, cx - 24, 52 + bobY + sway, 3, fur.base);
  drawPixelLine(c, cx - 24, 52 + bobY + sway, cx - 21, 46 + bobY + sway, 3, fur.hi);

  // 2. Dark indigo tabi & artisan sandals
  drawZoriOrGetaFeet(c, cx, '#1e293b', '#dc2626', '#78350f');

  // 3. Charcoal-indigo artisan happi coat + gold/vermilion craft apron
  const torsoTop = 48 + bobY;
  const torsoBot = 74 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 9.6 + Math.sin(t * Math.PI) * 1.0, happi, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Crimson collar band
  drawPixelLine(c, cx - 5, torsoTop, cx + 1, torsoTop + 7, 2, trim.base);
  drawPixelLine(c, cx + 5, torsoTop, cx - 1, torsoTop + 7, 2, trim.hi);
  // Craftsman front apron with tiny gold-leaf & vermilion flecks
  rect(c, cx - 7, torsoTop + 11, 14, 15, apron.base);
  hline(c, cx - 8, cx + 8, torsoTop + 11, '#facc15');
  px(c, cx - 4, torsoTop + 16, '#fde047'); // Gold powder fleck
  px(c, cx + 3, torsoTop + 18, '#ef4444'); // Vermilion lacquer fleck
  px(c, cx - 1, torsoTop + 21, '#facc15');

  // 4. Artisan sleeves & glowing red paper lantern in frame 1!
  rect(c, cx - 13, torsoTop + 3, 4, 11, happi.base);
  fillEllipse(c, cx - 11, torsoTop + 15, 2, 2, fur.base);
  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop, 4, happi.base);
    fillEllipse(c, cx + 16, torsoTop, 2, 2, fur.base);
    // Glowing vermilion craft lantern!
    drawPixelLine(c, cx + 16, torsoTop, cx + 19, torsoTop - 3, 1, '#78350f');
    fillEllipse(c, cx + 19, torsoTop + 3, 4, 5, '#dc2626');
    fillEllipse(c, cx + 19, torsoTop + 3, 2, 3, '#fde047');
    hline(c, cx + 17, cx + 21, torsoTop - 2, '#1c1917');
    hline(c, cx + 17, cx + 21, torsoTop + 8, '#1c1917');
  } else {
    rect(c, cx + 9, torsoTop + 3, 4, 11, happi.base);
    fillEllipse(c, cx + 11, torsoTop + 15, 2, 2, fur.base);
  }

  // 5. Pointed black cat ears + sleek feline head + luminous AMBER eyes + whiskers!
  const headTop = 23 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  // Pointed cat ears
  for (let row = 0; row < 12; row++) {
    const w = Math.max(2, Math.round(2 + (row / 11) * 7));
    rect(c, headCx - 12 + Math.floor(row * 0.15), headTop - 10 + row, w, 1, fur.base);
    if (row > 4 && w > 4) rect(c, headCx - 10 + Math.floor(row * 0.15), headTop - 10 + row, w - 4, 1, '#7f5a60');
    rect(c, headCx + 4 + Math.floor((11 - row) * 0.25), headTop - 10 + row, w, 1, fur.sh);
    if (row > 4 && w > 4) rect(c, headCx + 5 + Math.floor((11 - row) * 0.25), headTop - 10 + row, w - 4, 1, '#6b4950');
  }

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      const oval = Math.sin(Math.pow(t, 0.85) * Math.PI);
      const cheek = Math.exp(-Math.pow((t - 0.62) / 0.22, 2)) * 0.16;
      return 13.0 * Math.min(1.04, 0.36 + oval * 0.64 + cheek);
    },
    fur,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Crimson artisan forehead tie peeking at crown
  hline(c, headCx - 8, headCx + 8, headTop + 1, '#dc2626');
  // Dainty cat nose, `:3` smile & crisp pale whiskers!
  const snoutY = headTop + 15;
  rect(c, headCx + 3, snoutY - 1, 3, 2, '#fda4af');
  px(c, headCx + 4, snoutY + 1, '#e11d48');
  px(c, headCx + 2, snoutY + 3, '#cbd5e1');
  px(c, headCx + 4, snoutY + 2, '#cbd5e1');
  px(c, headCx + 6, snoutY + 3, '#cbd5e1');
  drawPixelLine(c, headCx - 6, snoutY, headCx - 13, snoutY - 1, 1, '#94a3b8');
  drawPixelLine(c, headCx - 6, snoutY + 2, headCx - 13, snoutY + 3, 1, '#94a3b8');
  drawPixelLine(c, headCx + 10, snoutY, headCx + 16, snoutY - 1, 1, '#94a3b8');
  drawPixelLine(c, headCx + 10, snoutY + 2, headCx + 16, snoutY + 3, 1, '#94a3b8');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#f59e0b',
    irisHi: '#fef08a',
    variant: 'feline',
    blush: '#fb7185',
  });

  return applyPixelOutline(raw);
}

function buildCraneFlutist(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  // AVIAN RED-CROWNED CRANE — STRICTLY ZERO MAMMAL EARS!
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;

  const white = makeRamp('#f8fafc');
  const jet = makeRamp('#1e293b');
  const celadon = makeRamp('#0d9488');
  const paleAqua = makeRamp('#ccfbf1');

  // 1. White & jet-black plumed crane tail bustle!
  fillEllipse(c, cx - 12, 74 + bobY, 8, 5, white.base);
  fillEllipse(c, cx - 15, 76 + bobY, 6, 4, jet.base);
  hline(c, cx - 16, cx - 10, 72 + bobY, '#ffffff');

  // 2. Slender dark crane legs & graceful sandals
  for (const lx of [cx - 5, cx + 2]) {
    rect(c, lx + 1, 78, 3, 9, jet.base);
    hline(c, lx - 1, lx + 4, 87, jet.sh2);
  }

  // 3. Flowing moonlit-celadon wide-sleeved scholar robes + golden cloud sash!
  const torsoTop = 47 + bobY;
  const torsoBot = 82 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 8.8 + t * 4.2, celadon, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Pale moonlit inner collar & front panel
  drawPixelLine(c, cx - 5, torsoTop, cx + 1, torsoTop + 8, 2, paleAqua.base);
  drawPixelLine(c, cx + 5, torsoTop, cx - 1, torsoTop + 8, 2, '#ffffff');
  rect(c, cx - 2, torsoTop + 16, 4, 18, paleAqua.base);
  // Gold waist sash with floating ribbon tails
  rect(c, cx - 10, torsoTop + 12, 20, 3, '#eab308');
  hline(c, cx - 9, cx + 9, torsoTop + 12, '#fef08a');
  rect(c, cx - 4, torsoTop + 15, 2, 10, '#f59e0b');
  rect(c, cx + 2, torsoTop + 15, 2, 9, '#f59e0b');

  // 4. Layered white-and-black crane wing sleeves + emerald bamboo flute!
  drawAvianWingSleeve(c, cx - 12, torsoTop + 2, white, '#1e293b', 'left', false);
  drawAvianWingSleeve(c, cx + 9, torsoTop + 2, white, '#1e293b', 'right', frame === 1);
  if (frame === 1) {
    // Emerald bamboo transverse flute with crimson silk tassel!
    drawPixelLine(c, cx + 6, torsoTop - 3, cx + 24, torsoTop - 7, 2, '#10b981');
    px(c, cx + 11, torsoTop - 4, '#ecfdf5');
    px(c, cx + 15, torsoTop - 5, '#ecfdf5');
    px(c, cx + 19, torsoTop - 6, '#ecfdf5');
    drawPixelLine(c, cx + 23, torsoTop - 5, cx + 24, torsoTop + 1, 1, '#dc2626');
  }

  // 5. Graceful slender white crane neck with jet-black plumage stripe
  rect(c, cx - 2, 41 + bobY, 5, 7, white.base);
  rect(c, cx - 2, 42 + bobY, 2, 6, jet.base);

  // 6. Sleek snow-white rounded crane head + iconic RED CROWN + long slender beak (ZERO MAMMAL EARS!)
  const headTop = 21 + bobY;
  const headBot = 43 + bobY;
  const headCx = cx + 1;
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(12.6, { crownRatio: 0.34, cheekBoost: 0.12, cheekCenter: 0.6, chinRatio: 0.4 }),
    white,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Iconic crimson red-crowned crane cap!
  fillEllipse(c, headCx, headTop + 1, 6, 3, '#dc2626');
  hline(c, headCx - 4, headCx + 3, headTop, '#f87171');
  // Sleek jet-black cheek-to-neck crane plumage band!
  rect(c, headCx - 12, headTop + 10, 5, 8, jet.base);
  rect(c, headCx - 10, headTop + 15, 6, 5, jet.base);

  drawExpressiveEyes(c, headCx, headTop + 8, blink, {
    iris: '#0d9488',
    irisHi: '#99f6e4',
    variant: 'doe',
    blush: '#fda4af',
  });

  // Long slender sculpted olive-gold crane beak (drawn cleanly in front!)
  const beakY = headTop + 13;
  rect(c, headCx + 9, beakY, 14, 2, '#eab308');
  hline(c, headCx + 10, headCx + 21, beakY, '#fef08a');
  rect(c, headCx + 9, beakY + 2, 12, 2, '#a16207');
  px(c, headCx + 23, beakY + 1, '#ca8a04');

  return applyPixelOutline(raw);
}

function buildNinetailsElder(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -1 : 0;

  const fur = makeRamp('#f8fafc');
  const crimson = makeRamp('#dc2626');
  const robe = makeRamp('#fefce8');
  const gold = makeRamp('#eab308');

  // 1. Majestic billowing fan of snowy-white tails with VERMILION tips behind elder!
  const tailOffsets: [number, number][] = [
    [-25, 42],
    [-27, 54],
    [-24, 65],
    [-16, 36],
    [22, 44],
    [24, 57],
    [18, 67],
  ];
  for (const [ox, oy] of tailOffsets) {
    const tx = cx + ox;
    const ty = oy + bobY + (ox < 0 ? sway : -sway);
    drawPixelLine(c, cx, 64 + bobY, tx, ty, 5, fur.base);
    fillEllipse(c, tx, ty, 5, 5, fur.hi2);
    fillEllipse(c, tx + (ox < 0 ? -2 : 2), ty - 2, 3, 3, crimson.base);
    px(c, tx + (ox < 0 ? -3 : 3), ty - 3, '#f87171');
  }

  // 2. Ceremonial zori sandals
  drawZoriOrGetaFeet(c, cx, '#ffffff', '#dc2626', '#eab308');

  // 3. Ivory-and-gold elder ceremonial robes + crimson stole + jade-gold prayer beads
  const torsoTop = 48 + bobY;
  const torsoBot = 82 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 9.5 + t * 4.0, robe, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Crimson ceremonial collar stole & golden embroidery
  drawPixelLine(c, cx - 6, torsoTop, cx + 1, torsoTop + 9, 3, crimson.base);
  drawPixelLine(c, cx + 6, torsoTop, cx - 1, torsoTop + 9, 3, crimson.hi);
  rect(c, cx - 11, torsoTop + 13, 22, 4, gold.base);
  hline(c, cx - 10, cx + 9, torsoTop + 13, gold.hi2);
  // Jade-and-gold chest beads
  for (let i = -3; i <= 3; i++) {
    px(c, cx + i * 2, torsoTop + 7 + Math.abs(i === 0 ? 2 : 1), i % 2 === 0 ? '#10b981' : '#facc15');
  }
  hline(c, cx - 12, cx + 12, torsoBot - 1, crimson.base);

  // 4. Wide ceremonial sleeves & spirit lantern in frame 1!
  rect(c, cx - 15, torsoTop + 2, 6, 15, robe.base);
  hline(c, cx - 15, cx - 10, torsoTop + 15, gold.base);
  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop, 5, robe.base);
    // Floating golden-vermilion heart-flame spirit lantern!
    fillEllipse(c, cx + 19, torsoTop - 6, 4, 5, '#fef08a');
    fillEllipse(c, cx + 19, torsoTop - 6, 2, 3, '#ffffff');
    px(c, cx + 19, torsoTop - 11, '#ef4444');
    px(c, cx + 15, torsoTop - 9, '#facc15');
  } else {
    rect(c, cx + 9, torsoTop + 2, 6, 15, robe.base);
    hline(c, cx + 9, cx + 14, torsoTop + 15, gold.base);
  }

  // 5. Tall snowy fox ears with vermilion tips + serene elder fox head + golden moon crown!
  const headTop = 22 + bobY;
  const headBot = 45 + bobY;
  const headCx = cx + 1;
  drawFoxEars(c, headCx, headTop, fur, makeRamp('#fee2e2'), '#dc2626');
  drawFoxHeadAndSnout(c, headCx, headTop, headBot, fur, makeRamp('#ffffff'));
  // Delicate vermilion forehead shrine mark
  rect(c, headCx - 1, headTop + 3, 2, 3, '#dc2626');
  px(c, headCx, headTop + 2, '#f87171');
  // Golden crescent moon hairpin crown
  hline(c, headCx - 4, headCx + 4, headTop - 2, '#facc15');
  px(c, headCx - 4, headTop - 3, '#fef08a');
  px(c, headCx + 4, headTop - 3, '#fef08a');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#d97706',
    irisHi: '#fef08a',
    brow: '#cbd5e1',
    variant: 'doe',
    blush: '#fda4af',
  });

  return applyPixelOutline(raw);
}

// =========================================================================
// 14..18: GHOST SHIP MYSTERY CAST
// =========================================================================

function buildOrcaCaptain(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  // MARINE CETACEAN ORCA — STRICTLY ZERO MAMMAL EARS!
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -2 : 0;

  const jet = makeRamp('#18181b');
  const white = makeRamp('#f8fafc');
  const coat = makeRamp('#1e3a5f');
  const pants = makeRamp('#0f172a');
  const boot = makeRamp('#292524');

  // 1. Broad black-and-white horizontal orca tail fluke!
  drawCetaceanTailFluke(c, cx, 68 + bobY, sway, jet, white);

  // 2. Tall sleek jet-black dorsal fin behind shoulders!
  drawPixelLine(c, cx - 7, 48 + bobY, cx - 16, 35 + bobY, 5, jet.base);
  drawPixelLine(c, cx - 9, 44 + bobY, cx - 15, 36 + bobY, 2, jet.hi);

  // 3. Tall sea captain boots & navy trousers
  drawBootsAndTrousers(c, cx, pants, boot, { buckleColor: '#facc15', trimColor: '#eab308' });

  // 4. Grand dark-navy captain's greatcoat with gold braid & starlight cravat!
  const torsoTop = 47 + bobY;
  const torsoBot = 74 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 11.2 + Math.sin(t * Math.PI) * 1.2, coat, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Gold epaulets & coat trim
  rect(c, cx - 13, torsoTop, 5, 3, '#facc15');
  rect(c, cx + 9, torsoTop, 5, 3, '#facc15');
  // White frilled sea-star cravat
  rect(c, cx - 3, torsoTop + 1, 7, 8, white.base);
  rect(c, cx - 1, torsoTop + 4, 3, 2, '#38bdf8'); // Star-tide brooch
  // Double-breasted brass buttons & wide belt
  for (const by of [torsoTop + 9, torsoTop + 14]) {
    px(c, cx - 4, by, '#fde047');
    px(c, cx + 4, by, '#fde047');
  }
  rect(c, cx - 11, torsoTop + 17, 22, 3, '#451a03');
  rect(c, cx - 2, torsoTop + 17, 5, 3, '#facc15');
  hline(c, cx - 11, cx + 11, torsoBot - 1, '#eab308');

  // 5. Sleek black pectoral orca flippers & brass spyglass in frame 1!
  drawPixelLine(c, cx - 11, torsoTop + 4, cx - 15, torsoTop + 15, 4, jet.base);
  if (frame === 1) {
    drawPixelLine(c, cx + 10, torsoTop + 4, cx + 17, torsoTop - 2, 4, jet.base);
    // Gleaming brass nautical spyglass!
    drawPixelLine(c, cx + 16, torsoTop - 3, cx + 25, torsoTop - 7, 3, '#b45309');
    drawPixelLine(c, cx + 18, torsoTop - 4, cx + 24, torsoTop - 7, 1, '#fef08a');
    px(c, cx + 25, torsoTop - 7, '#7dd3fc');
  } else {
    drawPixelLine(c, cx + 11, torsoTop + 4, cx + 15, torsoTop + 15, 4, jet.base);
  }

  // 6. Bold sculpted jet-black orca head + ICONIC WHITE EYE PATCHES & CHIN (ZERO MAMMAL EARS!)
  const headTop = 22 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(14.2, { crownRatio: 0.38, cheekBoost: 0.15, cheekCenter: 0.58, chinRatio: 0.44 }),
    jet,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Stark iconic oval white orca eye-patch behind/above near eye!
  fillEllipse(c, headCx - 8, headTop + 9, 4, 3, '#ffffff');
  // Smooth white lower jaw & chin!
  fillEllipse(c, headCx + 4, headTop + 19, 9, 5, '#ffffff');
  fillEllipse(c, headCx + 11, headTop + 16, 5, 3, jet.base);
  hline(c, headCx + 8, headCx + 15, headTop + 18, '#ffffff');
  hline(c, headCx + 6, headCx + 15, headTop + 17, '#334155'); // Dignified captain grin

  drawExpressiveEyes(c, headCx, headTop + 10, blink, {
    iris: '#0ea5e9',
    irisHi: '#e0f2fe',
    variant: 'sharp',
    blush: '#fb7185',
  });

  // 7. Classic Black-and-Gold Captain's Tricorne Hat!
  const hatY = headTop - 7;
  rect(c, headCx - 14, hatY + 4, 28, 4, '#0f172a');
  rect(c, headCx - 10, hatY + 1, 20, 4, '#1e293b');
  rect(c, headCx - 5, hatY - 1, 10, 3, '#1e293b');
  hline(c, headCx - 14, headCx + 13, hatY + 4, '#facc15');
  rect(c, headCx - 1, hatY + 1, 3, 3, '#38bdf8'); // Star-tide hat jewel

  return applyPixelOutline(raw);
}

function buildRedfoxMate(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -2 : 0;

  const fur = makeRamp('#dc2626');
  const cream = makeRamp('#fff7ed');
  const vest = makeRamp('#991b1b');
  const shirt = makeRamp('#fef3c7');
  const scarf = makeRamp('#0284c7');
  const pants = makeRamp('#1e293b');
  const boot = makeRamp('#5c3317');

  // 1. Big fluffy white-tipped crimson fox tail
  drawFoxPlumeTail(c, cx, bobY, sway, fur, cream);

  // 2. Tall cuffed pirate sea-boots & dark trousers
  drawBootsAndTrousers(c, cx, pants, boot, { buckleColor: '#facc15', trimColor: '#b45309' });

  // 3. Billowy cream sailor shirt + crimson first-mate vest + sea-blue neckerchief
  const torsoTop = 48 + bobY;
  const torsoBot = 71 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 9.6 - t * 0.6, shirt, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Open crimson vest panels
  rect(c, cx - 9, torsoTop + 1, 6, 17, vest.base);
  rect(c, cx + 4, torsoTop + 1, 6, 17, vest.base);
  hline(c, cx - 9, cx - 4, torsoTop + 1, '#facc15');
  hline(c, cx + 4, cx + 9, torsoTop + 1, '#facc15');
  // Sea-blue neckerchief
  rect(c, cx - 7, torsoTop - 1, 14, 4, scarf.base);
  hline(c, cx - 6, cx + 5, torsoTop - 1, scarf.hi);
  rect(c, cx + 1, torsoTop + 3, 3, 5, scarf.base);
  // Wide leather sea-belt with brass buckle & rolled sea chart
  rect(c, cx - 9, torsoTop + 16, 18, 3, '#451a03');
  rect(c, cx - 1, torsoTop + 16, 4, 3, '#facc15');

  // 4. Arms & rolled parchment logbook in frame 1!
  rect(c, cx - 13, torsoTop + 2, 4, 12, shirt.base);
  fillEllipse(c, cx - 11, torsoTop + 15, 2, 2, '#1e293b');
  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop - 1, 4, shirt.base);
    fillEllipse(c, cx + 16, torsoTop - 2, 2, 2, '#1e293b');
    // Rolled parchment sea-log tied with crimson ribbon!
    drawPixelLine(c, cx + 15, torsoTop - 3, cx + 22, torsoTop - 10, 4, '#fef3c7');
    drawPixelLine(c, cx + 16, torsoTop - 4, cx + 21, torsoTop - 9, 2, '#ffffff');
    rect(c, cx + 18, torsoTop - 7, 3, 2, '#dc2626');
  } else {
    rect(c, cx + 9, torsoTop + 2, 4, 12, shirt.base);
    fillEllipse(c, cx + 11, torsoTop + 15, 2, 2, '#1e293b');
  }

  // 5. Fox ears, sharp V-shaped red fox head & dashing headband
  const headTop = 22 + bobY;
  const headBot = 45 + bobY;
  const headCx = cx + 1;
  drawFoxEars(c, headCx, headTop, fur, cream, '#1c1917');
  drawFoxHeadAndSnout(c, headCx, headTop, headBot, fur, cream);
  // Nautical navy bandana stripe across forehead
  hline(c, headCx - 9, headCx + 8, headTop + 2, '#0284c7');
  hline(c, headCx - 8, headCx + 7, headTop + 3, '#38bdf8');
  rect(c, headCx - 13, headTop + 3, 4, 3, '#0284c7');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#10b981',
    irisHi: '#a7f3d0',
    brow: fur.sh2,
    variant: 'sharp',
    blush: '#fda4af',
  });

  return applyPixelOutline(raw);
}

function buildSnowowlNav(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  // AVIAN SNOWY OWL — STRICTLY ZERO MAMMAL EARS!
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;

  const snow = makeRamp('#f8fafc');
  const spot = '#475569';
  const cloak = makeRamp('#312e81');
  const inner = makeRamp('#1e1b4b');
  const talon = makeRamp('#475569');

  // 1. Snowy-white barred owl tail feathers
  fillEllipse(c, cx - 11, 74 + bobY, 6, 4, snow.base);
  px(c, cx - 13, 74 + bobY, spot);
  px(c, cx - 10, 75 + bobY, spot);

  // 2. Feathered white owl legs & dark talons
  for (const lx of [cx - 6, cx + 2]) {
    rect(c, lx, 74, 5, 10, snow.sh);
    hline(c, lx - 1, lx + 5, 86, talon.base);
    hline(c, lx, lx + 4, 87, talon.sh2);
  }

  // 3. Starry-indigo navigator cloak embroidered with golden stars + brass astrolabe!
  const torsoTop = 47 + bobY;
  const torsoBot = 77 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 10.2 + t * 3.0, cloak, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Inner deep-midnight panel & golden star embroidery
  rect(c, cx - 4, torsoTop + 5, 8, 22, inner.base);
  px(c, cx - 8, torsoTop + 10, '#fde047');
  px(c, cx + 7, torsoTop + 14, '#fde047');
  px(c, cx - 7, torsoTop + 21, '#7dd3fc');
  px(c, cx + 8, torsoTop + 23, '#fde047');
  hline(c, cx - 12, cx + 12, torsoBot - 1, '#eab308');
  // Cream cravat & gold astrolabe clasp
  rect(c, cx - 4, torsoTop, 8, 5, '#ffffff');
  fillEllipse(c, cx, torsoTop + 6, 3, 3, '#facc15');
  px(c, cx, torsoTop + 6, '#38bdf8');

  // 4. Snow-white star-speckled wings & brass astrolabe in frame 1!
  drawAvianWingSleeve(c, cx - 12, torsoTop + 3, snow, '#64748b', 'left', false);
  px(c, cx - 13, torsoTop + 7, spot);
  drawAvianWingSleeve(c, cx + 9, torsoTop + 3, snow, '#64748b', 'right', frame === 1);
  if (frame === 1) {
    // Gleaming brass celestial astrolabe!
    fillEllipse(c, cx + 20, torsoTop - 6, 5, 5, '#eab308');
    fillEllipse(c, cx + 20, torsoTop - 6, 3, 3, '#1e1b4b');
    hline(c, cx + 16, cx + 24, torsoTop - 6, '#fde047');
    rect(c, cx + 20, torsoTop - 10, 1, 9, '#fde047');
    px(c, cx + 20, torsoTop - 6, '#7dd3fc');
  }

  // 5. Smooth rounded snowy-owl head with charcoal star-barring flecks (ZERO MAMMAL EARS!)
  const headTop = 22 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(14.2, { crownRatio: 0.38, cheekBoost: 0.16, cheekCenter: 0.6, chinRatio: 0.44 }),
    snow,
    { highlightRows: 3, shadowRows: 2 }
  );
  // Subtle snowy-owl feather barring spots on crown & cheeks
  rect(c, headCx - 6, headTop + 2, 2, 1, spot);
  rect(c, headCx + 2, headTop + 3, 2, 1, spot);
  px(c, headCx - 10, headTop + 7, spot);
  px(c, headCx + 9, headTop + 7, spot);
  px(c, headCx - 10, headTop + 16, spot);

  // Expressive luminous golden snowy-owl eyes!
  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#f59e0b',
    irisHi: '#fef08a',
    variant: 'wise',
    blush: '#fda4af',
  });

  // Sculpted dark-slate hooked snowy-owl beak
  const beakY = headTop + 13;
  rect(c, headCx, beakY, 4, 3, '#334155');
  rect(c, headCx + 1, beakY + 3, 2, 2, '#0f172a');
  px(c, headCx + 1, beakY, '#94a3b8');

  return applyPixelOutline(raw);
}

function buildBearBosun(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;

  const fur = makeRamp('#8b5a2b');
  const snout = makeRamp('#f5d0a9');
  const sweater = makeRamp('#f8fafc');
  const stripe = '#1e3a8a';
  const pants = makeRamp('#334155');
  const boot = makeRamp('#3b2314');

  // 1. Cute round brown bear stub-tail
  fillEllipse(c, cx - 11, 69 + bobY, 4, 4, fur.base);
  rect(c, cx - 13, 67 + bobY, 2, 2, fur.hi);

  // 2. Heavy deck boots & sailor trousers
  drawBootsAndTrousers(c, cx, pants, boot);

  // 3. Sturdy broad bear torso in NAVY-AND-WHITE BRETON SAILOR STRIPED SWEATER!
  const torsoTop = 47 + bobY;
  const torsoBot = 72 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 11.8 + Math.sin(t * Math.PI) * 1.4, sweater, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Crisp horizontal Breton navy stripes!
  for (let sy = torsoTop + 3; sy < torsoBot - 2; sy += 4) {
    hline(c, cx - 11, cx + 11, sy, stripe);
    hline(c, cx - 11, cx + 11, sy + 1, '#1e40af');
  }
  // Rugged brown canvas suspenders & brass anchor belt!
  rect(c, cx - 7, torsoTop + 1, 3, 18, '#78350f');
  rect(c, cx + 5, torsoTop + 1, 3, 18, '#78350f');
  rect(c, cx - 12, torsoTop + 18, 24, 3, '#451a03');
  rect(c, cx - 2, torsoTop + 18, 5, 3, '#facc15');

  // 4. Broad bear arms & brass pearl ship-bell in frame 1!
  rect(c, cx - 16, torsoTop + 2, 5, 13, sweater.base);
  hline(c, cx - 16, cx - 12, torsoTop + 6, stripe);
  hline(c, cx - 16, cx - 12, torsoTop + 10, stripe);
  fillEllipse(c, cx - 14, torsoTop + 16, 3, 3, fur.base);

  if (frame === 1) {
    drawPixelLine(c, cx + 10, torsoTop + 4, cx + 16, torsoTop - 1, 5, sweater.base);
    fillEllipse(c, cx + 17, torsoTop - 2, 3, 3, fur.base);
    // Gleaming brass Pearl Ship-Bell!
    rect(c, cx + 17, torsoTop - 10, 6, 6, '#eab308');
    rect(c, cx + 16, torsoTop - 5, 8, 2, '#facc15');
    px(c, cx + 19, torsoTop - 11, '#fde047');
    px(c, cx + 19, torsoTop - 3, '#ffffff'); // Pearl clapper!
  } else {
    rect(c, cx + 11, torsoTop + 2, 5, 13, sweater.base);
    hline(c, cx + 11, cx + 15, torsoTop + 6, stripe);
    hline(c, cx + 11, cx + 15, torsoTop + 10, stripe);
    fillEllipse(c, cx + 14, torsoTop + 16, 3, 3, fur.base);
  }

  // 5. Big plush rounded brown bear head, round bear ears & knitted sailor beanie!
  const headTop = 22 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillEllipse(c, headCx - 12, headTop + 1, 4, 4, fur.base);
  fillEllipse(c, headCx - 12, headTop + 2, 2, 2, snout.base);
  fillEllipse(c, headCx + 11, headTop + 1, 4, 4, fur.base);
  fillEllipse(c, headCx + 11, headTop + 2, 2, 2, snout.base);

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(14.6, { crownRatio: 0.38, cheekBoost: 0.16, cheekCenter: 0.62, chinRatio: 0.46 }),
    fur,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Broad prominent tan oval bear snout + glossy dark-chocolate nose!
  const snoutY = headTop + 16;
  fillEllipse(c, headCx + 3, snoutY + 1, 8, 5, snout.base);
  fillEllipse(c, headCx + 3, snoutY - 1, 6, 3, snout.hi2);
  fillEllipse(c, headCx + 4, snoutY - 1, 4, 2, '#3b1f14');
  rect(c, headCx + 3, snoutY - 2, 2, 1, '#92400e');
  rect(c, headCx + 4, snoutY + 1, 1, 3, '#3b1f14');
  hline(c, headCx + 1, headCx + 7, snoutY + 4, '#3b1f14');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#92400e',
    irisHi: '#fbbf24',
    brow: fur.sh2,
    variant: 'round',
    blush: '#fda4af',
  });

  // Cozy ribbed navy sailor beanie!
  fillEllipse(c, headCx, headTop - 1, 10, 5, '#1e3a8a');
  rect(c, headCx - 11, headTop + 1, 22, 3, '#1d4ed8');
  hline(c, headCx - 10, headCx + 9, headTop + 1, '#60a5fa');
  fillEllipse(c, headCx, headTop - 6, 3, 2, '#f8fafc');

  return applyPixelOutline(raw);
}

function buildSealSpirit(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  // MARINE PINNIPED SEAL SPIRIT — STRICTLY ZERO MAMMAL EARS!
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -2 : 0; // Gentle ethereal spirit float!
  const sway = frame === 1 ? -2 : 0;

  const silver = makeRamp('#cbd5e1');
  const pearl = makeRamp('#f1f5f9');
  const aura = makeRamp('#38bdf8');
  const shawl = makeRamp('#0284c7');

  // 1. Graceful curling twin seal hind-flippers floating softly below!
  drawPixelLine(c, cx - 2, 74 + bobY, cx - 14, 83 + bobY + sway, 6, silver.base);
  drawPixelLine(c, cx - 14, 83 + bobY + sway, cx - 22, 78 + bobY + sway, 4, pearl.base);
  fillEllipse(c, cx - 23, 76 + bobY + sway, 4, 5, aura.hi);
  fillEllipse(c, cx + 3, 84 + bobY, 6, 4, silver.sh);
  fillEllipse(c, cx + 8, 86 + bobY, 5, 3, aura.base);
  hline(c, cx + 5, cx + 11, 85 + bobY, '#bae6fd');

  // 2. Sleek teardrop silvery-pearl seal body draped in moonlit-aqua spirit mantle!
  const torsoTop = 47 + bobY;
  const torsoBot = 81 + bobY;
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 10.6 * (0.78 + Math.sin(t * Math.PI) * 0.32),
    silver,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Luminous pearl belly
  fillEllipse(c, cx + 2, torsoTop + 16, 6, 11, pearl.hi2);
  // Translucent moonlit-aqua spirit scarf/mantle + PEARL COMPASS PENDANT!
  fillSculptedShape(c, cx, torsoTop - 1, torsoTop + 11, (t) => 9.5 + t * 3.8, shawl, {
    highlightRows: 2,
    shadowRows: 1,
  });
  hline(c, cx - 12, cx + 12, torsoTop + 10, '#bae6fd');
  // Floating scarf ribbon tails
  rect(c, cx - 14, torsoTop + 10 + sway, 4, 10, aura.base);
  rect(c, cx - 13, torsoTop + 12 + sway, 2, 7, '#e0f2fe');
  // Glowing Pearl Compass Pendant at chest!
  fillEllipse(c, cx + 1, torsoTop + 7, 3, 3, '#facc15');
  fillEllipse(c, cx + 1, torsoTop + 7, 2, 2, '#ffffff');
  px(c, cx + 1, torsoTop + 7, '#7dd3fc');

  // 3. Smooth silvery pectoral seal flippers & gleaming pearl star-core orb in frame 1!
  drawPixelLine(c, cx - 10, torsoTop + 5, cx - 14, torsoTop + 15, 4, silver.base);
  drawPixelLine(c, cx - 10, torsoTop + 5, cx - 13, torsoTop + 13, 2, '#ffffff');
  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 5, cx + 16, torsoTop - 1, 4, silver.base);
    // Floating luminous Pearl Star-Core Orb!
    fillEllipse(c, cx + 19, torsoTop - 7, 5, 5, '#bae6fd');
    fillEllipse(c, cx + 19, torsoTop - 7, 3, 3, '#ffffff');
    px(c, cx + 19, torsoTop - 13, '#fef08a');
    px(c, cx + 25, torsoTop - 7, '#fef08a');
  } else {
    drawPixelLine(c, cx + 10, torsoTop + 5, cx + 14, torsoTop + 15, 4, silver.base);
    drawPixelLine(c, cx + 10, torsoTop + 5, cx + 13, torsoTop + 13, 2, '#ffffff');
  }

  // 4. Smooth rounded silvery-pearl seal head (ZERO MAMMAL EARS!) + plump whiskered muzzle!
  const headTop = 22 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(14.0, { crownRatio: 0.34, cheekBoost: 0.17, cheekCenter: 0.64, chinRatio: 0.44 }),
    pearl,
    { highlightRows: 3, shadowRows: 2 }
  );
  // Subtle moonlit aqua forehead crescent gleam
  rect(c, headCx - 1, headTop + 3, 3, 2, '#7dd3fc');
  px(c, headCx, headTop + 2, '#ffffff');
  // Plump adorable twin white seal whisker pads + dark heart nose!
  const snoutY = headTop + 15;
  fillEllipse(c, headCx + 1, snoutY + 2, 4, 3, '#ffffff');
  fillEllipse(c, headCx + 6, snoutY + 2, 4, 3, '#ffffff');
  rect(c, headCx + 3, snoutY - 1, 3, 2, '#334155');
  px(c, headCx + 4, snoutY + 1, '#1e293b');
  px(c, headCx + 2, snoutY + 3, '#64748b');
  px(c, headCx + 4, snoutY + 2, '#64748b');
  px(c, headCx + 6, snoutY + 3, '#64748b');
  // Delicate silver seal whiskers!
  drawPixelLine(c, headCx - 3, snoutY + 1, headCx - 10, snoutY, 1, '#7dd3fc');
  drawPixelLine(c, headCx - 3, snoutY + 3, headCx - 10, snoutY + 4, 1, '#7dd3fc');
  drawPixelLine(c, headCx + 9, snoutY + 1, headCx + 16, snoutY, 1, '#7dd3fc');
  drawPixelLine(c, headCx + 9, snoutY + 3, headCx + 16, snoutY + 4, 1, '#7dd3fc');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#0284c7',
    irisHi: '#e0f2fe',
    variant: 'doe',
    blush: '#fda4af',
  });

  return applyPixelOutline(raw);
}

// =========================================================================
// 19..24: SNOWSTORM MANOR CAST
// =========================================================================

function buildWolfButler(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -2 : 0;

  const fur = makeRamp('#94a3b8');
  const white = makeRamp('#f8fafc');
  const coat = makeRamp('#18181b');
  const vest = makeRamp('#475569');
  const boot = makeRamp('#0f172a');

  // 1. Sleek silver-grey bushy wolf tail
  drawFoxPlumeTail(c, cx, bobY, sway, fur, makeRamp('#e2e8f0'));

  // 2. Formal black trousers & polished dress shoes
  drawBootsAndTrousers(c, cx, coat, boot);

  // 3. Impeccable black butler tailcoat + pinstripe waistcoat + snowy ascot cravat!
  const torsoTop = 47 + bobY;
  const torsoBot = 74 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 10.2 + Math.sin(t * Math.PI) * 0.8, coat, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Grey waistcoat V-front + silver pocket chain
  rect(c, cx - 4, torsoTop + 4, 9, 15, vest.base);
  rect(c, cx - 3, torsoTop + 5, 3, 12, vest.hi);
  drawPixelLine(c, cx + 1, torsoTop + 12, cx + 5, torsoTop + 14, 1, '#e2e8f0');
  // Crisp snow-white ascot cravat & silver pin
  rect(c, cx - 4, torsoTop, 9, 6, '#ffffff');
  rect(c, cx - 1, torsoTop + 3, 3, 5, '#f1f5f9');
  px(c, cx, torsoTop + 3, '#38bdf8');
  // Tailcoat swallowtail split hem
  rect(c, cx - 1, torsoBot - 5, 3, 6, '#0f172a');

  // 4. White-gloved butler arms & silver tea tray/candlestick in frame 1!
  rect(c, cx - 13, torsoTop + 2, 4, 12, coat.base);
  rect(c, cx - 13, torsoTop + 13, 4, 3, '#ffffff'); // White butler glove
  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop + 1, 4, coat.base);
    rect(c, cx + 15, torsoTop, 4, 3, '#ffffff');
    // Silver butler tray with glowing brass candlestick!
    hline(c, cx + 13, cx + 25, torsoTop - 1, '#e2e8f0');
    hline(c, cx + 14, cx + 24, torsoTop, '#94a3b8');
    rect(c, cx + 18, torsoTop - 8, 3, 7, '#f8fafc');
    rect(c, cx + 17, torsoTop - 2, 5, 1, '#eab308');
    rect(c, cx + 19, torsoTop - 11, 2, 3, '#fde047');
    px(c, cx + 19, torsoTop - 12, '#ffffff');
  } else {
    rect(c, cx + 9, torsoTop + 2, 4, 12, coat.base);
    rect(c, cx + 9, torsoTop + 13, 4, 3, '#ffffff');
  }

  // 5. Tall sharp silver wolf ears + chiseled lupine head + distinguished elder brows!
  const headTop = 21 + bobY;
  const headBot = 45 + bobY;
  const headCx = cx + 1;
  drawFoxEars(c, headCx, headTop, fur, white, '#334155');
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.24) return 13.4 * (0.46 + Math.sin((t / 0.24) * (Math.PI / 2)) * 0.44);
      if (t < 0.58) return 13.4 * (0.9 + ((t - 0.24) / 0.34) * 0.12);
      const u = (t - 0.58) / 0.42;
      return 13.4 * (1.02 - u * 0.5);
    },
    fur,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Swept silver lupine cheek ruffs
  rect(c, headCx - 16, headTop + 11, 5, 5, fur.base);
  rect(c, headCx - 17, headTop + 13, 5, 3, '#ffffff');
  // Broad tapered snowy wolf snout
  const snoutY = headTop + 14;
  rect(c, headCx + 6, snoutY, 10, 3, fur.base);
  rect(c, headCx + 5, snoutY + 3, 12, 4, white.base);
  hline(c, headCx + 7, headCx + 15, snoutY + 3, '#ffffff');
  rect(c, headCx + 14, snoutY, 4, 3, '#1e293b');
  px(c, headCx + 15, snoutY, '#64748b');
  hline(c, headCx + 8, headCx + 14, snoutY + 6, '#334155');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#2563eb',
    irisHi: '#bfdbfe',
    brow: '#ffffff', // Distinguished silver-white elder brows!
    variant: 'sharp',
    blush: '#fda4af',
  });

  return applyPixelOutline(raw);
}

function buildOwlDoctor(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  // AVIAN SNOW/BARN OWL DOCTOR — STRICTLY ZERO MAMMAL EARS!
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;

  const feather = makeRamp('#cbd5e1');
  const whiteCoat = makeRamp('#f8fafc');
  const vest = makeRamp('#0f766e');
  const pants = makeRamp('#334155');
  const shoe = makeRamp('#1e293b');

  // 1. Soft dove-grey owl tail feathers peeking behind coat
  fillEllipse(c, cx - 10, 75 + bobY, 5, 3, feather.sh);

  // 2. Neat dress trousers & shoes
  drawBootsAndTrousers(c, cx, pants, shoe);

  // 3. Crisp snow-white physician coat + teal vest + burgundy bowtie + silver stethoscope!
  const torsoTop = 48 + bobY;
  const torsoBot = 75 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 10.4 + t * 1.6, whiteCoat, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Forest-teal inner vest & burgundy bowtie
  rect(c, cx - 4, torsoTop + 2, 9, 17, vest.base);
  rect(c, cx - 3, torsoTop + 3, 3, 14, vest.hi);
  rect(c, cx - 3, torsoTop + 2, 7, 3, '#9f1239');
  px(c, cx, torsoTop + 3, '#fb7185');
  // Silver stethoscope draped neatly around neck!
  drawPixelLine(c, cx - 5, torsoTop + 1, cx - 6, torsoTop + 11, 1, '#334155');
  drawPixelLine(c, cx + 5, torsoTop + 1, cx + 6, torsoTop + 11, 1, '#334155');
  fillEllipse(c, cx + 6, torsoTop + 12, 2, 2, '#cbd5e1');
  px(c, cx + 6, torsoTop + 12, '#ffffff');

  // 4. Folded pearl-grey wing sleeves & herbal tea vial in frame 1!
  drawAvianWingSleeve(c, cx - 11, torsoTop + 2, feather, '#64748b', 'left', false);
  drawAvianWingSleeve(c, cx + 9, torsoTop + 2, feather, '#64748b', 'right', frame === 1);
  if (frame === 1) {
    // Cozy emerald chamomile herb vial!
    rect(c, cx + 18, torsoTop - 9, 5, 6, '#10b981');
    rect(c, cx + 19, torsoTop - 8, 2, 4, '#a7f3d0');
    rect(c, cx + 19, torsoTop - 11, 3, 2, '#b45309');
  }

  // 5. Smooth pearl-grey & snowy-heart-disc feathered owl head (ZERO MAMMAL EARS!)
  const headTop = 22 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(14.2, { crownRatio: 0.38, cheekBoost: 0.16, cheekCenter: 0.6, chinRatio: 0.44 }),
    feather,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Crisp snowy heart-shaped barn-owl facial disc framing the glossy eyes & spectacles!
  fillEllipse(c, headCx - 4, headTop + 12, 7, 7, '#ffffff');
  fillEllipse(c, headCx + 6, headTop + 12, 6, 7, '#ffffff');
  fillEllipse(c, headCx + 1, headTop + 16, 8, 5, '#ffffff');

  // Wise calm teal-emerald eyes + SILVER ROUND DOCTOR SPECTACLES!
  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#0d9488',
    irisHi: '#99f6e4',
    variant: 'wise',
    glasses: 'silver',
    blush: '#fda4af',
  });

  // Sculpted warm-amber hooked owl beak
  const beakY = headTop + 13;
  rect(c, headCx, beakY, 4, 3, '#f59e0b');
  rect(c, headCx + 1, beakY + 3, 2, 2, '#b45309');
  px(c, headCx + 1, beakY, '#fef08a');

  return applyPixelOutline(raw);
}

function buildCatHeiress(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -2 : 0;

  const fur = makeRamp('#1f2937');
  const gown = makeRamp('#881337');
  const shawl = makeRamp('#f8fafc');

  // 1. Graceful slender curling black cat tail!
  drawPixelLine(c, cx - 8, 70 + bobY, cx - 20, 64 + bobY + sway, 3, fur.base);
  drawPixelLine(c, cx - 20, 64 + bobY + sway, cx - 24, 51 + bobY + sway, 3, fur.base);
  drawPixelLine(c, cx - 24, 51 + bobY + sway, cx - 20, 46 + bobY + sway, 2, fur.hi);

  // 2. Refined dark velvet heels peeking beneath gown
  rect(c, cx - 6, 84, 5, 5, '#4c0519');
  rect(c, cx + 2, 84, 5, 5, '#4c0519');
  hline(c, cx - 6, cx - 2, 88, '#21130d');
  hline(c, cx + 2, cx + 6, 88, '#21130d');

  // 3. Luxurious wine-crimson velvet evening gown + snowy winter fur shawl!
  const torsoTop = 48 + bobY;
  const torsoBot = 84 + bobY;
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => (t < 0.35 ? 8.8 - t * 2.0 : 8.1 + (t - 0.35) * 9.5),
    gown,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Gown velvet folds & gold hem trim
  rect(c, cx - 4, torsoTop + 16, 1, 18, gown.sh2);
  rect(c, cx + 3, torsoTop + 16, 1, 18, gown.sh2);
  hline(c, cx - 13, cx + 13, torsoBot - 1, '#facc15');
  // Snowy white fur-trimmed winter shawl collar + golden brooch!
  fillSculptedShape(c, cx, torsoTop - 1, torsoTop + 7, (t) => 10.6 + t * 2.2, shawl, {
    highlightRows: 2,
    shadowRows: 1,
  });
  fillEllipse(c, cx + 1, torsoTop + 6, 2, 2, '#facc15');
  px(c, cx + 1, torsoTop + 6, '#f43f5e');

  // 4. Elegant sleeves & brass hairpin / solstice card in frame 1!
  rect(c, cx - 13, torsoTop + 4, 4, 11, gown.base);
  hline(c, cx - 13, cx - 10, torsoTop + 14, '#ffffff');
  fillEllipse(c, cx - 11, torsoTop + 16, 2, 2, fur.base);

  if (frame === 1) {
    drawPixelLine(c, cx + 8, torsoTop + 5, cx + 15, torsoTop + 1, 4, gown.base);
    fillEllipse(c, cx + 16, torsoTop, 2, 2, fur.base);
    // Winter solstice gold-sealed greeting card!
    rect(c, cx + 16, torsoTop - 8, 7, 6, '#fffbeb');
    hline(c, cx + 16, cx + 22, torsoTop - 8, '#facc15');
    px(c, cx + 19, torsoTop - 5, '#dc2626');
  } else {
    rect(c, cx + 9, torsoTop + 4, 4, 11, gown.base);
    hline(c, cx + 9, cx + 12, torsoTop + 14, '#ffffff');
    fillEllipse(c, cx + 11, torsoTop + 16, 2, 2, fur.base);
  }

  // 5. Sleek pointed black cat ears + golden brass hairpin + refined feline face!
  const headTop = 23 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  for (let row = 0; row < 12; row++) {
    const w = Math.max(2, Math.round(2 + (row / 11) * 7));
    rect(c, headCx - 12 + Math.floor(row * 0.15), headTop - 10 + row, w, 1, fur.base);
    if (row > 4 && w > 4) rect(c, headCx - 10 + Math.floor(row * 0.15), headTop - 10 + row, w - 4, 1, '#9f1239');
    rect(c, headCx + 4 + Math.floor((11 - row) * 0.25), headTop - 10 + row, w, 1, fur.sh);
    if (row > 4 && w > 4) rect(c, headCx + 5 + Math.floor((11 - row) * 0.25), headTop - 10 + row, w - 4, 1, '#881337');
  }

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      const oval = Math.sin(Math.pow(t, 0.85) * Math.PI);
      const cheek = Math.exp(-Math.pow((t - 0.6) / 0.22, 2)) * 0.15;
      return 13.0 * Math.min(1.04, 0.36 + oval * 0.64 + cheek);
    },
    fur,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Signature brass hairpin clipped near left ear!
  drawPixelLine(c, headCx - 9, headTop + 1, headCx - 5, headTop + 4, 2, '#facc15');
  px(c, headCx - 9, headTop + 1, '#fef9c3');

  // Dainty rose cat nose + refined whiskers
  const snoutY = headTop + 15;
  rect(c, headCx + 3, snoutY - 1, 3, 2, '#fda4af');
  px(c, headCx + 4, snoutY + 1, '#e11d48');
  hline(c, headCx + 2, headCx + 6, snoutY + 3, '#94a3b8');
  drawPixelLine(c, headCx - 6, snoutY + 1, headCx - 12, snoutY, 1, '#94a3b8');
  drawPixelLine(c, headCx + 10, snoutY + 1, headCx + 15, snoutY, 1, '#94a3b8');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#e11d48',
    irisHi: '#fecdd3',
    variant: 'feline',
    blush: '#fb7185',
  });

  return applyPixelOutline(raw);
}

function buildBearDealer(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;

  const fur = makeRamp('#b45309');
  const maneRuff = makeRamp('#eab308');
  const snout = makeRamp('#fef3c7');
  const vest = makeRamp('#78350f');
  const shirt = makeRamp('#fffbeb');
  const pants = makeRamp('#44403c');
  const shoe = makeRamp('#451a03');

  // 1. Sturdy round honey-bear stub-tail
  fillEllipse(c, cx - 12, 69 + bobY, 4, 4, fur.base);

  // 2. Tweed trousers & brown leather brogues
  drawBootsAndTrousers(c, cx, pants, shoe, { buckleColor: '#facc15' });

  // 3. Broad-shouldered chestnut tweed waistcoat + cream shirt + wine tie + gold watch chain!
  const torsoTop = 47 + bobY;
  const torsoBot = 72 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 11.6 + Math.sin(t * Math.PI) * 1.5, vest, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Subtle tweed weave speckles
  px(c, cx - 6, torsoTop + 8, vest.hi);
  px(c, cx + 6, torsoTop + 12, vest.hi);
  px(c, cx - 4, torsoTop + 16, vest.sh2);
  // Cream dress shirt V & wine-red tie
  rect(c, cx - 4, torsoTop, 8, 7, shirt.base);
  rect(c, cx - 1, torsoTop + 2, 3, 9, '#7f1d1d');
  px(c, cx, torsoTop + 2, '#ef4444');
  // Subtle blackberry-wine droplet clue on shirt cuff/hem!
  px(c, cx - 3, torsoTop + 6, '#7e22ce');
  // Gold antique pocket-watch chain
  drawPixelLine(c, cx - 1, torsoTop + 14, cx + 7, torsoTop + 16, 1, '#facc15');
  drawPixelLine(c, cx - 7, torsoTop + 16, cx - 1, torsoTop + 14, 1, '#facc15');

  // 4. Broad shirt-sleeved arms & brass antique magnifying glass in frame 1!
  rect(c, cx - 16, torsoTop + 2, 5, 13, shirt.base);
  rect(c, cx - 16, torsoTop + 2, 2, 11, '#ffffff');
  fillEllipse(c, cx - 14, torsoTop + 16, 3, 3, fur.base);

  if (frame === 1) {
    drawPixelLine(c, cx + 10, torsoTop + 4, cx + 16, torsoTop - 1, 5, shirt.base);
    fillEllipse(c, cx + 17, torsoTop - 2, 3, 3, fur.base);
    // Gleaming brass antique magnifying glass!
    drawPixelLine(c, cx + 17, torsoTop - 3, cx + 20, torsoTop - 6, 2, '#92400e');
    fillEllipse(c, cx + 22, torsoTop - 10, 4, 4, '#eab308');
    fillEllipse(c, cx + 22, torsoTop - 10, 2, 2, '#bae6fd');
    px(c, cx + 21, torsoTop - 11, '#ffffff');
  } else {
    rect(c, cx + 11, torsoTop + 2, 5, 13, shirt.base);
    rect(c, cx + 11, torsoTop + 2, 2, 11, '#ffffff');
    fillEllipse(c, cx + 14, torsoTop + 16, 3, 3, fur.base);
  }

  // 5. Golden-amber ruffed bear head with round bear ears & hearty antique-dealer smile!
  const headTop = 21 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  // Fluffy golden cheek/collar ruff ("金鬃") framing broad bear head
  fillEllipse(c, headCx, headTop + 15, 16, 13, maneRuff.base);
  fillEllipse(c, headCx, headTop + 11, 14, 9, maneRuff.hi);
  // Round bear ears
  fillEllipse(c, headCx - 12, headTop + 1, 4, 4, fur.base);
  fillEllipse(c, headCx - 12, headTop + 2, 2, 2, snout.base);
  fillEllipse(c, headCx + 11, headTop + 1, 4, 4, fur.base);
  fillEllipse(c, headCx + 11, headTop + 2, 2, 2, snout.base);

  fillSculptedShape(
    c,
    headCx,
    headTop + 1,
    headBot,
    makeChibiHeadProfile(14.2, { crownRatio: 0.38, cheekBoost: 0.16, cheekCenter: 0.62, chinRatio: 0.46 }),
    fur,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Broad tan bear snout & glossy chocolate nose
  const snoutY = headTop + 16;
  fillEllipse(c, headCx + 3, snoutY + 1, 8, 5, snout.base);
  fillEllipse(c, headCx + 3, snoutY - 1, 6, 3, '#ffffff');
  fillEllipse(c, headCx + 4, snoutY - 1, 4, 2, '#3b1f14');
  px(c, headCx + 3, snoutY - 2, '#92400e');
  hline(c, headCx + 1, headCx + 8, snoutY + 4, '#3b1f14');
  px(c, headCx + 8, snoutY + 3, '#3b1f14'); // Sly confident grin!

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#d97706',
    irisHi: '#fde047',
    brow: fur.sh2,
    variant: 'round',
    blush: '#fda4af',
  });

  return applyPixelOutline(raw);
}

function buildSilverfoxPianist(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -2 : 0;

  const fur = makeRamp('#e2e8f0');
  const white = makeRamp('#ffffff');
  const dress = makeRamp('#1e3a8a');
  const shawl = makeRamp('#60a5fa');

  // 1. Flowing fluffy arctic silver-white fox tail!
  drawFoxPlumeTail(c, cx, bobY, sway, fur, makeRamp('#f8fafc'));

  // 2. Delicate silver-blue concert shoes peeking beneath gown
  rect(c, cx - 6, 84, 5, 5, '#1e293b');
  rect(c, cx + 2, 84, 5, 5, '#1e293b');
  hline(c, cx - 6, cx - 2, 88, '#0f172a');
  hline(c, cx + 2, cx + 6, 88, '#0f172a');

  // 3. Midnight-blue concert evening gown + icy-blue shawl + silver musical sash!
  const torsoTop = 48 + bobY;
  const torsoBot = 84 + bobY;
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => (t < 0.34 ? 8.6 - t * 1.8 : 8.0 + (t - 0.34) * 9.8),
    dress,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Icy-blue silk shoulder shawl wrap
  fillSculptedShape(c, cx, torsoTop, torsoTop + 8, (t) => 10.2 + t * 2.0, shawl, {
    highlightRows: 2,
    shadowRows: 1,
  });
  // Silver waist sash & musical sparkle accents on skirt
  rect(c, cx - 8, torsoTop + 12, 16, 2, '#e2e8f0');
  px(c, cx, torsoTop + 12, '#ffffff');
  px(c, cx - 6, torsoTop + 23, '#93c5fd');
  px(c, cx + 5, torsoTop + 26, '#e0f2fe');
  hline(c, cx - 13, cx + 13, torsoBot - 1, '#93c5fd');

  // 4. Graceful sleeves & musical sheet scroll in frame 1!
  rect(c, cx - 13, torsoTop + 4, 4, 11, dress.base);
  fillEllipse(c, cx - 11, torsoTop + 16, 2, 2, white.base);
  if (frame === 1) {
    drawPixelLine(c, cx + 8, torsoTop + 5, cx + 15, torsoTop + 1, 4, dress.base);
    fillEllipse(c, cx + 16, torsoTop, 2, 2, white.base);
    // Sheet music page + tiny glowing sky-blue musical note!
    rect(c, cx + 16, torsoTop - 9, 7, 8, '#ffffff');
    hline(c, cx + 17, cx + 21, torsoTop - 7, '#64748b');
    hline(c, cx + 17, cx + 21, torsoTop - 5, '#64748b');
    px(c, cx + 20, torsoTop - 12, '#38bdf8');
    rect(c, cx + 21, torsoTop - 14, 1, 3, '#38bdf8');
    px(c, cx + 22, torsoTop - 14, '#7dd3fc');
  } else {
    rect(c, cx + 9, torsoTop + 4, 4, 11, dress.base);
    fillEllipse(c, cx + 11, torsoTop + 16, 2, 2, white.base);
  }

  // 5. Tall snowy arctic fox ears + delicate V-shaped silver fox head + pearl hairclip!
  const headTop = 22 + bobY;
  const headBot = 45 + bobY;
  const headCx = cx + 1;
  drawFoxEars(c, headCx, headTop, fur, makeRamp('#e0f2fe'), '#94a3b8');
  drawFoxHeadAndSnout(c, headCx, headTop, headBot, fur, white);
  // Pearl-and-sapphire concert hairclip
  rect(c, headCx - 9, headTop + 2, 4, 2, '#ffffff');
  px(c, headCx - 8, headTop + 2, '#38bdf8');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#2563eb',
    irisHi: '#bfdbfe',
    brow: '#94a3b8',
    variant: 'doe',
    blush: '#fda4af',
  });

  return applyPixelOutline(raw);
}

function buildShibaLord(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const sway = frame === 1 ? -1 : 0;

  const fur = makeRamp('#d97706');
  const cream = makeRamp('#fffbeb');
  const jacket = makeRamp('#451a03');
  const brocade = makeRamp('#991b1b');
  const pants = makeRamp('#292524');
  const boot = makeRamp('#1c1917');

  // 1. Iconic tightly curled fluffy Shiba Inu tail!
  const ty = 63 + bobY + sway;
  fillEllipse(c, cx - 15, ty, 7, 7, fur.base);
  fillEllipse(c, cx - 16, ty - 2, 5, 4, fur.hi);
  fillEllipse(c, cx - 14, ty + 2, 4, 3, cream.base);
  rect(c, cx - 15, ty - 1, 3, 2, fur.sh2); // Curl center spiral!

  // 2. Aristocratic trousers & fine dress boots
  drawBootsAndTrousers(c, cx, pants, boot, { buckleColor: '#facc15' });

  // 3. Cedar-espresso velvet smoking jacket + crimson-gold brocade waistcoat + AURORA POCKET WATCH!
  const torsoTop = 47 + bobY;
  const torsoBot = 73 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 11.2 + Math.sin(t * Math.PI) * 1.4, jacket, {
    highlightRows: 2,
    shadowRows: 2,
  });
  // Crimson-and-gold brocade waistcoat front
  rect(c, cx - 5, torsoTop + 4, 10, 17, brocade.base);
  rect(c, cx - 4, torsoTop + 5, 4, 14, brocade.hi);
  // Plush golden velvet lapels
  drawPixelLine(c, cx - 6, torsoTop + 1, cx - 5, torsoTop + 16, 2, '#eab308');
  drawPixelLine(c, cx + 5, torsoTop + 1, cx + 5, torsoTop + 16, 2, '#eab308');
  // Cream aristocrat cravat
  rect(c, cx - 3, torsoTop, 7, 5, '#ffffff');
  px(c, cx, torsoTop + 2, '#38bdf8');
  // Gold Aurora Pocket Watch chain across belly!
  drawPixelLine(c, cx - 2, torsoTop + 14, cx + 6, torsoTop + 16, 1, '#fde047');
  fillEllipse(c, cx + 6, torsoTop + 16, 2, 2, '#facc15');
  px(c, cx + 6, torsoTop + 16, '#7dd3fc');

  // 4. Velvet sleeves & raised gleaming Aurora Star-Crystal Pocket Watch in frame 1!
  rect(c, cx - 15, torsoTop + 3, 4, 12, jacket.base);
  hline(c, cx - 15, cx - 12, torsoTop + 13, '#eab308');
  fillEllipse(c, cx - 13, torsoTop + 16, 2, 2, cream.base);

  if (frame === 1) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 16, torsoTop - 1, 4, jacket.base);
    fillEllipse(c, cx + 17, torsoTop - 2, 2, 2, cream.base);
    // Gleaming Aurora Star-Crystal Pocket Watch dangling on gold chain!
    drawPixelLine(c, cx + 17, torsoTop - 2, cx + 20, torsoTop - 7, 1, '#fde047');
    fillEllipse(c, cx + 20, torsoTop - 10, 4, 4, '#eab308');
    fillEllipse(c, cx + 20, torsoTop - 10, 2, 2, '#38bdf8');
    px(c, cx + 20, torsoTop - 10, '#ffffff');
    px(c, cx + 20, torsoTop - 15, '#fef08a');
  } else {
    rect(c, cx + 11, torsoTop + 3, 4, 12, jacket.base);
    hline(c, cx + 11, cx + 14, torsoTop + 13, '#eab308');
    fillEllipse(c, cx + 13, torsoTop + 16, 2, 2, cream.base);
  }

  // 5. Erect triangular Shiba ears + noble warm Shiba head with white urajiro & elder mustache!
  const headTop = 22 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  // Crisp triangular Shiba ears
  for (let row = 0; row < 11; row++) {
    const w = Math.max(2, Math.round(2 + (row / 10) * 8));
    rect(c, headCx - 12 + Math.floor(row * 0.12), headTop - 9 + row, w, 1, fur.base);
    if (row > 4 && w > 4) rect(c, headCx - 10 + Math.floor(row * 0.12), headTop - 9 + row, w - 4, 1, cream.base);
    rect(c, headCx + 4 + Math.floor((10 - row) * 0.2), headTop - 9 + row, w, 1, fur.sh);
    if (row > 4 && w > 4) rect(c, headCx + 5 + Math.floor((10 - row) * 0.2), headTop - 9 + row, w - 4, 1, cream.base);
  }

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    makeChibiHeadProfile(14.2, { crownRatio: 0.35, cheekBoost: 0.17, cheekCenter: 0.64, chinRatio: 0.44 }),
    fur,
    { highlightRows: 2, shadowRows: 2 }
  );
  // Iconic Shiba cream urajiro lower cheeks & fluffy white eyebrow dots!
  fillEllipse(c, headCx + 2, headTop + 18, 11, 6, cream.base);
  fillEllipse(c, headCx + 4, headTop + 16, 7, 4, '#ffffff');
  rect(c, headCx - 5, headTop + 5, 3, 2, '#ffffff'); // Classic Shiba eyebrow dot!
  rect(c, headCx + 5, headTop + 5, 3, 2, '#ffffff');
  // Glossy black Shiba nose + noble fluffy white elder mustache!
  const snoutY = headTop + 15;
  rect(c, headCx + 4, snoutY - 1, 4, 3, '#1c1917');
  px(c, headCx + 5, snoutY - 1, '#9ca3af');
  // Distinguished curled white elder mustache!
  rect(c, headCx, snoutY + 2, 5, 2, '#ffffff');
  rect(c, headCx + 7, snoutY + 2, 5, 2, '#ffffff');
  px(c, headCx - 1, snoutY + 1, '#f1f5f9');
  px(c, headCx + 12, snoutY + 1, '#f1f5f9');

  drawExpressiveEyes(c, headCx, headTop + 9, blink, {
    iris: '#92400e',
    irisHi: '#fcd34d',
    variant: 'round',
    blush: '#fda4af',
  });
  // Gleaming golden monocle cleanly framing right eye!
  hline(c, headCx + 5, headCx + 8, headTop + 7, '#facc15');
  hline(c, headCx + 5, headCx + 8, headTop + 14, '#facc15');
  rect(c, headCx + 4, headTop + 8, 1, 6, '#facc15');
  rect(c, headCx + 9, headTop + 8, 1, 6, '#facc15');
  px(c, headCx + 5, headTop + 7, '#fef9c3');
  drawPixelLine(c, headCx + 9, headTop + 13, headCx + 11, headTop + 19, 1, '#fde047');

  return applyPixelOutline(raw);
}

// =========================================================================
// SPRITE DISPATCH & CACHE
// =========================================================================

function buildCastSprite(id: MysteryCastSpriteId, frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  switch (id) {
    // 404 Midnight Zoo
    case 'sloth_clerk':
      return buildSlothClerk(frame, blink);
    case 'sika_deer':
      return buildSikaDeer(frame, blink);
    case 'dolphin_keeper':
      return buildDolphinKeeper(frame, blink);
    case 'white_lion':
      return buildWhiteLion(frame, blink);
    case 'owl_director':
      return buildOwlDirector(frame, blink);
    // Lighthouse Mystery
    case 'seagull_captain':
      return buildSeagullCaptain(frame, blink);
    case 'otter_postman':
      return buildOtterPostman(frame, blink);
    case 'beluga_officer':
      return buildBelugaOfficer(frame, blink);
    // Maple Night Parade
    case 'fox_miko':
      return buildFoxMiko(frame, blink);
    case 'tanuki_teller':
      return buildTanukiTeller(frame, blink);
    case 'blackcat_craft':
      return buildBlackcatCraft(frame, blink);
    case 'crane_flutist':
      return buildCraneFlutist(frame, blink);
    case 'ninetails_elder':
      return buildNinetailsElder(frame, blink);
    // Ghost Ship Mystery
    case 'orca_captain':
      return buildOrcaCaptain(frame, blink);
    case 'redfox_mate':
      return buildRedfoxMate(frame, blink);
    case 'snowowl_nav':
      return buildSnowowlNav(frame, blink);
    case 'bear_bosun':
      return buildBearBosun(frame, blink);
    case 'seal_spirit':
      return buildSealSpirit(frame, blink);
    // Snowstorm Manor
    case 'wolf_butler':
      return buildWolfButler(frame, blink);
    case 'owl_doctor':
      return buildOwlDoctor(frame, blink);
    case 'cat_heiress':
      return buildCatHeiress(frame, blink);
    case 'bear_dealer':
      return buildBearDealer(frame, blink);
    case 'silverfox_pianist':
      return buildSilverfoxPianist(frame, blink);
    case 'shiba_lord':
      return buildShibaLord(frame, blink);
    // Expansion 4 fallback procedural silhouettes while HD-256 NB3 WebP loads on frame 1
    case 'xiaoxia_cinema':
    case 'linyue_honey':
      return buildShibaLord(frame, blink);
    case 'mozhu_cinema':
      return buildBearDealer(frame, blink);
    case 'ali_cinema':
      return buildRedfoxMate(frame, blink);
    case 'mozhua_cinema':
      return buildBlackcatCraft(frame, blink);
    case 'chenge_museum':
      return buildWolfButler(frame, blink);
    case 'linlu_museum':
      return buildSikaDeer(frame, blink);
    case 'baiqi_museum':
      return buildSeagullCaptain(frame, blink);
    case 'laoju_museum':
      return buildCatHeiress(frame, blink);
    case 'yunduo_obs':
      return buildSikaDeer(frame, blink);
    case 'allen_obs':
      return buildSnowowlNav(frame, blink);
    case 'baiyu_obs':
      return buildOwlDirector(frame, blink);
    default:
      return null;
  }
}

function getCachedMysteryCastSprite(
  id: MysteryCastSpriteId,
  frame: 0 | 1,
  blink: boolean
): HTMLCanvasElement | null {
  if (typeof id !== 'string' || !id) return null;
  const key = `${id}_${frame}_${blink ? 'b' : 'o'}`;
  const cached = castSpriteCache.get(key);
  if (cached) {
    castSpriteCache.delete(key);
    castSpriteCache.set(key, cached);
    return cached;
  }
  const built = buildCastSprite(id, frame, blink);
  if (!built) return null;
  if (castSpriteCache.size >= MAX_CAST_SPRITE_CACHE) {
    const oldestKey = castSpriteCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = castSpriteCache.get(oldestKey);
      castSpriteCache.delete(oldestKey);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
    }
  }
  castSpriteCache.set(key, built);
  return built;
}

function hashIdOffset(id: MysteryCastSpriteId): number {
  if (typeof id !== 'string') return 0;
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) % 4096;
  }
  return h;
}

/**
 * Draws a town-grade 72×96 Koi-Density Furry NPC sprite anchored at bottom-center (x, y)
 * on a 640×360 logical canvas (at default scale=1.52 -> 55×73 logical px = 110×146 HiDPI px,
 * matching the player character rendered at 1.52× scale!).
 */
export function drawMysteryCastSprite(
  ctx: CanvasRenderingContext2D,
  id: MysteryCastSpriteId,
  x: number,
  y: number,
  opts?: MysteryCastDrawOpts
): void {
  if (!ctx || typeof id !== 'string' || !id) return;
  const facing = opts?.facing ?? 'right';
  const scale = opts?.scale ?? 1.52;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(scale) || scale <= 0) return;
  const rawTimeMs = opts?.timeMs ?? 0;
  const timeMs = Number.isFinite(rawTimeMs) ? rawTimeMs : 0;
  const speaking = opts?.speaking ?? false;
  const highlight = opts?.highlight ?? false;
  const rawBobPhase = opts?.bobPhase ?? 0;
  const bobPhase = Number.isFinite(rawBobPhase) ? rawBobPhase : 0;

  const drawX = Math.round(x);
  const drawY = Math.round(y);
  const shadowHalfW = Math.round(11 * scale);

  // 1. Warm layered alpha speaking halo under feet when speaking === true (strictly crisp pixel layers!)
  if (speaking) {
    const pulse = Math.sin(timeMs / 180 + bobPhase) * 0.5 + 0.5;
    const outerW = shadowHalfW + 6 + Math.round(pulse * 2);
    const midW = shadowHalfW + 3;
    ctx.fillStyle = `rgba(253, 224, 71, ${(0.16 + pulse * 0.1).toFixed(2)})`;
    ctx.fillRect(drawX - outerW, drawY - 4, outerW * 2, 8);
    ctx.fillRect(drawX - outerW + 3, drawY - 5, (outerW - 3) * 2, 10);
    ctx.fillStyle = `rgba(254, 240, 138, ${(0.28 + pulse * 0.12).toFixed(2)})`;
    ctx.fillRect(drawX - midW, drawY - 3, midW * 2, 6);
    ctx.fillRect(drawX - midW + 2, drawY - 4, (midW - 2) * 2, 8);
  }

  // 2. Crisp pixel ground contact shadow
  ctx.fillStyle = 'rgba(20, 12, 8, 0.32)';
  ctx.fillRect(drawX - shadowHalfW, drawY - 2, shadowHalfW * 2, 4);
  ctx.fillRect(drawX - shadowHalfW + 3, drawY - 3, (shadowHalfW - 3) * 2, 6);

  // 3. Crisp golden selection brackets under feet when highlighted
  if (highlight) {
    const blinkCol = Math.floor(timeMs / 240) % 2 === 0 ? '#fde047' : '#f59e0b';
    ctx.fillStyle = blinkCol;
    const rx = shadowHalfW + 4;
    ctx.fillRect(drawX - rx, drawY - 4, 5, 1);
    ctx.fillRect(drawX + rx - 5, drawY - 4, 5, 1);
    ctx.fillRect(drawX - rx, drawY + 3, 5, 1);
    ctx.fillRect(drawX + rx - 5, drawY + 3, 5, 1);
    ctx.fillRect(drawX - rx - 1, drawY - 3, 1, 6);
    ctx.fillRect(drawX + rx, drawY - 3, 1, 6);
  }

  // 4. Lively speaking bounce
  const speakBounce = speaking ? -Math.round(Math.abs(Math.sin(timeMs / 135 + bobPhase)) * 2.4) : 0;

  // 5. Prefer NB3 studio_64 true-pixel sprite when registered & loaded; fallback cleanly to procedural 72×96 sprite
  const drewNb3 = drawNb3Sprite(ctx, `mystery_${id}`, drawX, drawY, {
    facing,
    moving: false,
    timeMs,
    scale,
    drawShadow: false,
    speaking,
    offsetY: speakBounce,
    entityKey: opts?.entityKey ?? `mystery_${id}`,
  });

  if (!drewNb3) {
    const idSeed = hashIdOffset(id);
    const phaseMs = timeMs + Math.round(bobPhase * 320) + idSeed;

    // 2-frame breathing & signature prop gesture animation (faster lively rhythm when speaking)
    const framePeriod = speaking ? 340 : 680;
    const frame: 0 | 1 = Math.floor(phaseMs / framePeriod) % 2 === 0 ? 0 : 1;

    // Natural staggered eye blink (~every 3.7s for 150ms, never synchronized across cast)
    const blinkCycle = 3500 + (idSeed % 700);
    const blink = !speaking && phaseMs % blinkCycle > blinkCycle - 150;

    const sprite = getCachedMysteryCastSprite(id, frame, blink);
    if (!sprite || sprite.width <= 0 || sprite.height <= 0) return;
    const drawW = Math.round(WORLD_BASE_W * scale);
    const drawH = Math.round(WORLD_BASE_H * scale);
    const footPad = Math.round(3 * scale);
    const idleBounce = !speaking && frame === 1 ? -1 : 0;
    const topY = Math.round(drawY - drawH + footPad + speakBounce + idleBounce);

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
}
