/**
 * Museum-Grade 16-Bit Pixel-Art Botanical Foliage Engine
 *
 * Inspired by Eastward, Owlboy, and Octopath Traveler pixel trees:
 * - ZERO smooth ellipses or concentric ovals.
 * - Pure integer pixel-buffer rasterization into cached offscreen sprites
 *   (bounded LRU Map -> < 0.5ms one-time build, < 0.05ms per-frame drawImage).
 * - Hand-pixeled botanical leaf stamps: 5-lobe Japanese maple rosettes,
 *   scalloped broadleaf oak/apple sprigs, 5-petal sakura blossom clusters,
 *   notched golden ginkgo fans, upward-sweeping cypress needle plumes, and
 *   serrated snow-laden winter spruce bough fans.
 * - Multi-tier cloud-pad architecture: deep overhang shadow crevices, peeking
 *   gnarled dark-bark branches & forks, irregular dappled sky peepholes,
 *   5-tone directional rim lighting on EVERY sub-clump, detached outer leaves,
 *   and an exact 1px notched pixel-art silhouette outline.
 * - Zero ctx.shadowBlur and zero ctx.strokeRect.
 */

import { hash2d, shadeHex } from './pixelRenderer';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

export type FoliageStyle = 'maple' | 'oak' | 'sakura' | 'ginkgo';

export interface FoliagePalette {
  deep: string;
  shadow: string;
  mid: string;
  light: string;
  spec: string;
  outline: string;
}

export interface CanopyLobeSpec {
  ox: number;
  oy: number;
  rx: number;
  ry: number;
  seedOffset?: number;
}

export interface BotanicalCanopyOptions {
  /** Center X in target canvas pixel space */
  cx: number;
  /** Center Y in target canvas pixel space */
  cy: number;
  /** Half-width envelope (when custom lobes are omitted) */
  rx: number;
  /** Half-height envelope (when custom lobes are omitted) */
  ry: number;
  style: FoliageStyle;
  palette: FoliagePalette;
  seed: number;
  /** Optional explicit multi-lobe crown layout (for full trees rendered as 1 unified sprite) */
  lobes?: readonly CanopyLobeSpec[];
  /** Draw gnarled dark-bark branches peeking through foliage gaps (default: true for medium/large) */
  showBranches?: boolean;
  /** Relative origin of branches inside the canopy */
  branchOrigin?: { ox: number; oy: number };
  /** Bark base color override */
  barkColor?: string;
  /** Leaf stamp density multiplier (default 1.0) */
  density?: number;
  /** Carve irregular dappled sky peepholes through dark tier junctions */
  skyPeepholes?: boolean;
  /** Scatter crisp tiny detached leaves outside scalloped outer rim (default: true) */
  edgeLeaves?: boolean;
  /** Horizontal sway offset applied at blit time (does NOT bust cache!) */
  swayX?: number;
  /** Optional continuous wind phase in seconds (enables multi-tier phase-lagged wind ripple!) */
  windPhase?: number;
  /** Optional blossom / accent specks embedded inside sunlit leaf pockets */
  accentDots?: { color: string; hiColor: string; count: number };
  /** Optional snow crest patches draped along upper scalloped leaf ridges */
  snowDusting?: boolean;
}

// ============================================================================
// Hand-Pixeled Botanical Leaf Stamp Library (ZERO ellipses!)
// ============================================================================

interface CompiledStamp {
  w: number;
  h: number;
  coords: Int16Array;
}

function compileBitmap(rows: readonly string[]): CompiledStamp {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  const list: number[] = [];
  for (let y = 0; y < h; y++) {
    const row = rows[y]!;
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== '.') {
        list.push(x - cx, y - cy);
      }
    }
  }
  return { w, h, coords: new Int16Array(list) };
}

// --- 5-Lobe Japanese Maple (Momiji) Leaf Clusters & Rosettes ---
const MAPLE_STAMPS_LG: readonly CompiledStamp[] = [
  compileBitmap([
    '.....X.....',
    '...X.X.X...',
    '..XXXXXXX..',
    '.X.XXXXX.X.',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    '..XXXXXXX..',
    '.XXX.X.XXX.',
    '..X..X..X..',
  ]),
  compileBitmap([
    '..X.....X..',
    '.XXX...XXX.',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    '..XXXXXXX..',
    '.XXXX.XXXX.',
    'XXX..X..XXX',
    '.X...X...X.',
  ]),
  compileBitmap([
    '....X..X...',
    '..XXXXXXX..',
    '.XXXXXXXXX.',
    'XXXX.XXXXXX',
    '.XXXXXXXXX.',
    '..XXXXXXX..',
    '.XXX...XXX.',
    '..X.....X..',
  ]),
];

const MAPLE_STAMPS_MD: readonly CompiledStamp[] = [
  compileBitmap([
    '....X....',
    '..X.X.X..',
    '.XXXXXXX.',
    'X.XXXXX.X',
    '.XXXXXXX.',
    '..XXXXX..',
    '.XX.X.XX.',
    '....X....',
  ]),
  compileBitmap([
    '..X...X..',
    '.XXX.XXX.',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XXXXX..',
    '.XXX.XXX.',
    '..X...X..',
  ]),
  compileBitmap([
    '...X..X..',
    '.XXXXXXX.',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XXXXX..',
    '.XX...XX.',
    '..X......',
  ]),
  compileBitmap([
    '..X..X...',
    '.XXXXXXX.',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XXXXX..',
    '.XX...XX.',
    '......X..',
  ]),
];

const MAPLE_STAMPS_SM: readonly CompiledStamp[] = [
  compileBitmap([
    '...X...',
    '.X.X.X.',
    '.XXXXX.',
    'XXXXXXX',
    '.XXXXX.',
    '..X.X..',
    '...X...',
  ]),
  compileBitmap([
    '..X.X..',
    '.XXXXX.',
    'XXXXXXX',
    '.XXXXX.',
    'XX...XX',
    '.X...X.',
  ]),
  compileBitmap([
    '...X...',
    '..XXX..',
    'XXXXXXX',
    '.XXXXX.',
    '.XX.XX.',
    '...X...',
  ]),
];

const MAPLE_STAMPS_XS: readonly CompiledStamp[] = [
  compileBitmap([
    '..X..',
    'X.X.X',
    'XXXXX',
    '.XXX.',
    '..X..',
  ]),
  compileBitmap([
    '.X.X.',
    'XXXXX',
    '.XXX.',
    'X...X',
  ]),
];

// --- Scalloped Broadleaf Woodland / Oak / Apple / Park Leaf Sprigs ---
const OAK_STAMPS_LG: readonly CompiledStamp[] = [
  compileBitmap([
    '..XX...XX..',
    '.XXXX.XXXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    'XXXX.XXXXXX',
    '.XXXX.XXXX.',
    '..XX...XX..',
  ]),
  compileBitmap([
    '...XX.XX...',
    '.XXXXXXXXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    '.XXX.XXXXX.',
    '..XX..XXX..',
  ]),
  compileBitmap([
    '.XX..XX....',
    'XXXXXXXXX..',
    'XXXXXXXXXX.',
    '.XXXXXXXXXX',
    '.XXXXXXXXX.',
    '..XXXX.XXX.',
    '...XX...X..',
  ]),
];

const OAK_STAMPS_MD: readonly CompiledStamp[] = [
  compileBitmap([
    '..XX.XX..',
    '.XXXXXXX.',
    'XXXXXXXXX',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XX.XX..',
    '...X.X...',
  ]),
  compileBitmap([
    '.XX...XX.',
    'XXXX.XXXX',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '.XXX.XXX.',
    '..X...X..',
  ]),
  compileBitmap([
    '..XXX....',
    '.XXXXXX..',
    'XXXXXXXXX',
    '.XXXXXXXX',
    '..XXXXXX.',
    '...XX.XX.',
  ]),
];

const OAK_STAMPS_SM: readonly CompiledStamp[] = [
  compileBitmap([
    '.XX.XX.',
    'XXXXXXX',
    'XXXXXXX',
    '.XXXXX.',
    '..X.X..',
  ]),
  compileBitmap([
    '..XXX..',
    '.XXXXX.',
    'XXXXXXX',
    '.XXXXX.',
    '.XX.XX.',
  ]),
];

const OAK_STAMPS_XS: readonly CompiledStamp[] = [
  compileBitmap([
    '.X.X.',
    'XXXXX',
    '.XXX.',
    '..X..',
  ]),
  compileBitmap([
    '.XX..',
    'XXXX.',
    '.XXXX',
    '..XX.',
  ]),
];

// --- Spring Sakura / Apple Blossom Petal Clusters ---
const SAKURA_STAMPS_LG: readonly CompiledStamp[] = [
  compileBitmap([
    '..XX...XX..',
    '.XXXX.XXXX.',
    'XXXX.XXXXXX',
    '.XXXXXXXXX.',
    'XXXXXXXXXX.',
    '.XXXX.XXXX.',
    '..XX...XX..',
  ]),
  compileBitmap([
    '...XX.XX...',
    '.XXXX.XXXX.',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    'XXXX.XXXXX.',
    '.XXX..XXXX.',
    '..X....XX..',
  ]),
];

const SAKURA_STAMPS_MD: readonly CompiledStamp[] = [
  compileBitmap([
    '..X.X..X.',
    '.XXXXXXX.',
    'XXXXXXXXX',
    '.XXXXXXX.',
    'XXX.XXXXX',
    '.XX...XX.',
  ]),
  compileBitmap([
    '..XX.XX..',
    '.XXXXXXX.',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XX.XX..',
    '.X.....X.',
  ]),
];

const SAKURA_STAMPS_SM: readonly CompiledStamp[] = [
  compileBitmap([
    '..X.X..',
    '.XXXXX.',
    'XXXXXXX',
    '.XXXXX.',
    'XX.X.XX',
    '.X...X.',
  ]),
  compileBitmap([
    '.XX.XX.',
    'XXXXXXX',
    '.XXXXX.',
    'XX...XX',
  ]),
];

const SAKURA_STAMPS_XS: readonly CompiledStamp[] = [
  compileBitmap([
    '.X.X.',
    'XXXXX',
    '.XXX.',
    'X...X',
  ]),
  compileBitmap([
    '..X..',
    '.XXX.',
    'XX.XX',
    '.X.X.',
  ]),
];

// --- Autumn Golden Ginkgo Fan-Leaf Sprays ---
const GINKGO_STAMPS_LG: readonly CompiledStamp[] = [
  compileBitmap([
    '.XX...XX...',
    'XXXX.XXXX..',
    'XXXXXXXXXX.',
    '.XXXXXXXXXX',
    '..XXXXXXXX.',
    '...XX..XX..',
    '...X....X..',
  ]),
  compileBitmap([
    '..XX...XX..',
    '.XXXX.XXXX.',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    '..XXX.XXX..',
    '...X...X...',
  ]),
];

const GINKGO_STAMPS_MD: readonly CompiledStamp[] = [
  compileBitmap([
    '.XX...XX.',
    'XXXX.XXXX',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XX.XX..',
    '...X.X...',
  ]),
  compileBitmap([
    '..XX.XX..',
    '.XXXXXXX.',
    'XXXXXXXXX',
    '..XXXXX..',
    '...XXX...',
    '....X....',
  ]),
];

const GINKGO_STAMPS_SM: readonly CompiledStamp[] = [
  compileBitmap([
    '.XX.XX.',
    'XXXXXXX',
    '.XXXXX.',
    '..XXX..',
    '...X...',
  ]),
  compileBitmap([
    'XX...XX',
    'XXXXXXX',
    '.XXXXX.',
    '..X.X..',
  ]),
];

const GINKGO_STAMPS_XS: readonly CompiledStamp[] = [
  compileBitmap([
    'X...X',
    'XXXXX',
    '.XXX.',
    '..X..',
  ]),
];

// --- Micro 3×3 Detached Leaf Tips ---
const MICRO_LEAF_STAMPS: readonly CompiledStamp[] = [
  compileBitmap(['.X.', 'XXX', '.X.']),
  compileBitmap(['X.X', '.X.', 'X..']),
  compileBitmap(['.XX', 'XX.', '.X.']),
];

// --- Feathered Evergreen Cypress & Conifer Needle Tufts ---
const CYPRESS_TUFT_UP: readonly CompiledStamp[] = [
  compileBitmap([
    '...X...',
    '..XXX..',
    '.XXXXX.',
    '.XXXXX.',
    'XXXXXXX',
    '.XXXXX.',
    '..XXX..',
  ]),
  compileBitmap([
    '..X....',
    '.XXX...',
    '.XXXX..',
    'XXXXXX.',
    '.XXXXX.',
    '..XXX..',
  ]),
  compileBitmap([
    '....X..',
    '...XXX.',
    '..XXXX.',
    '.XXXXXX',
    '.XXXXX.',
    '..XXX..',
  ]),
];

const CONIFER_FAN_STAMPS: readonly CompiledStamp[] = [
  compileBitmap([
    '...XXXXX...',
    '.XXXXXXXXX.',
    'XXXXXXXXXXX',
    'XXXX.X.XXXX',
    '.XX..X..XX.',
    '.X.......X.',
  ]),
  compileBitmap([
    '..XXXXX..',
    '.XXXXXXX.',
    'XXXXXXXXX',
    'XXX.X.XXX',
    '.X.....X.',
  ]),
  compileBitmap([
    '.XXXXX.',
    'XXXXXXX',
    'XX.X.XX',
    '.X...X.',
  ]),
];

interface StyleStampSet {
  lg: readonly CompiledStamp[];
  md: readonly CompiledStamp[];
  sm: readonly CompiledStamp[];
  xs: readonly CompiledStamp[];
}

const STAMP_SETS: Record<FoliageStyle, StyleStampSet> = {
  maple: { lg: MAPLE_STAMPS_LG, md: MAPLE_STAMPS_MD, sm: MAPLE_STAMPS_SM, xs: MAPLE_STAMPS_XS },
  oak: { lg: OAK_STAMPS_LG, md: OAK_STAMPS_MD, sm: OAK_STAMPS_SM, xs: OAK_STAMPS_XS },
  sakura: { lg: SAKURA_STAMPS_LG, md: SAKURA_STAMPS_MD, sm: SAKURA_STAMPS_SM, xs: SAKURA_STAMPS_XS },
  ginkgo: { lg: GINKGO_STAMPS_LG, md: GINKGO_STAMPS_MD, sm: GINKGO_STAMPS_SM, xs: GINKGO_STAMPS_XS },
};

// ============================================================================
// Fast Typed-Array Pixel Buffer + Bounded LRU Offscreen Sprite Cache
// ============================================================================

type RGB = readonly [number, number, number];

interface CachedSpriteEntry {
  canvas: HTMLCanvasElement;
  /** Optional 3-tier depth stack [back+branches, midBoughs, frontCrown] for parallax wind ripple */
  layers?: readonly HTMLCanvasElement[];
  originX: number;
  originY: number;
}

const MAX_FOLIAGE_CACHE = 96;
const foliageCache = new Map<string, CachedSpriteEntry>();

function getCachedEntry(key: string): CachedSpriteEntry | undefined {
  const hit = foliageCache.get(key);
  if (hit) {
    foliageCache.delete(key);
    foliageCache.set(key, hit);
  }
  return hit;
}

function releaseSpriteEntry(entry: CachedSpriteEntry | undefined): void {
  if (!entry) return;
  if (entry.layers) {
    for (let i = 0; i < entry.layers.length; i++) {
      const layerCanvas = entry.layers[i];
      if (layerCanvas) {
        layerCanvas.width = 0;
        layerCanvas.height = 0;
      }
    }
  }
  entry.canvas.width = 0;
  entry.canvas.height = 0;
}

/** Releases all cached offscreen foliage sprite canvases and clears the LRU cache. */
export function disposeFoliageCache(): void {
  for (const entry of foliageCache.values()) {
    releaseSpriteEntry(entry);
  }
  foliageCache.clear();
}

function setCachedEntry(key: string, entry: CachedSpriteEntry): void {
  const existing = foliageCache.get(key);
  if (existing && existing !== entry) {
    foliageCache.delete(key);
    releaseSpriteEntry(existing);
  }
  if (foliageCache.size >= MAX_FOLIAGE_CACHE) {
    const oldestKey = foliageCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = foliageCache.get(oldestKey);
      foliageCache.delete(oldestKey);
      releaseSpriteEntry(evicted);
    }
  }
  foliageCache.set(key, entry);
}

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0]! + clean[0]!, 16);
    const g = parseInt(clean[1]! + clean[1]!, 16);
    const b = parseInt(clean[2]! + clean[2]!, 16);
    return [Number.isNaN(r) ? 20 : r, Number.isNaN(g) ? 12 : g, Number.isNaN(b) ? 14 : b];
  }
  const n = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(n)) return [20, 12, 14];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

class PixelBuffer {
  readonly w: number;
  readonly h: number;
  readonly img: ImageData;
  readonly data: Uint8ClampedArray;

  constructor(ctx: CanvasRenderingContext2D, w: number, h: number) {
    this.w = w;
    this.h = h;
    this.img = ctx.createImageData(w, h);
    this.data = this.img.data;
  }

  fillRect(x: number, y: number, rw: number, rh: number, rgb: RGB): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x) + Math.round(rw));
    const y1 = Math.min(this.h, Math.round(y) + Math.round(rh));
    const [r, g, b] = rgb;
    const d = this.data;
    const w = this.w;
    for (let py = y0; py < y1; py++) {
      let off = (py * w + x0) * 4;
      for (let px = x0; px < x1; px++) {
        d[off] = r;
        d[off + 1] = g;
        d[off + 2] = b;
        d[off + 3] = 255;
        off += 4;
      }
    }
  }

  clearRect(x: number, y: number, rw: number, rh: number): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x) + Math.round(rw));
    const y1 = Math.min(this.h, Math.round(y) + Math.round(rh));
    const d = this.data;
    const w = this.w;
    for (let py = y0; py < y1; py++) {
      let off = (py * w + x0) * 4;
      for (let px = x0; px < x1; px++) {
        d[off + 3] = 0;
        off += 4;
      }
    }
  }

  stamp(st: CompiledStamp, cx: number, cy: number, rgb: RGB): void {
    const ix = Math.round(cx);
    const iy = Math.round(cy);
    const coords = st.coords;
    const [r, g, b] = rgb;
    const w = this.w;
    const h = this.h;
    const d = this.data;
    for (let i = 0; i < coords.length; i += 2) {
      const px = ix + coords[i]!;
      const py = iy + coords[i + 1]!;
      if (px >= 1 && px < w - 1 && py >= 1 && py < h - 1) {
        const off = (py * w + px) * 4;
        d[off] = r;
        d[off + 1] = g;
        d[off + 2] = b;
        d[off + 3] = 255;
      }
    }
  }

  drawGnarledBranch(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    startThick: number,
    endThick: number,
    barkBaseHex: string,
    outlineHex: string,
    seed: number,
    archY = -8
  ): void {
    if (
      !Number.isFinite(x0) ||
      !Number.isFinite(y0) ||
      !Number.isFinite(x1) ||
      !Number.isFinite(y1) ||
      !Number.isFinite(startThick) ||
      !Number.isFinite(endThick)
    ) {
      return;
    }
    const safeSeed = Number.isFinite(seed) ? seed : 0;
    const safeArchY = Number.isFinite(archY) ? archY : -8;
    const rawSteps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2.0);
    const steps = Math.min(512, Math.max(8, Number.isFinite(rawSteps) ? rawSteps : 8));
    const barkBase = hexToRgb(barkBaseHex);
    const barkHi = hexToRgb(shadeHex(barkBaseHex, 0.34));
    const barkSh = hexToRgb(shadeHex(barkBaseHex, -0.34));
    const barkOut = hexToRgb(outlineHex);

    const pts: { x: number; y: number; th: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const knurl = Math.sin(u * Math.PI * 3.1 + safeSeed) * (1.7 * (1 - u * 0.4));
      const bow = Math.sin(u * Math.PI) * safeArchY;
      pts.push({
        x: Math.round(x0 + (x1 - x0) * u),
        y: Math.round(y0 + (y1 - y0) * u + bow + knurl),
        th: Math.max(1, Math.round(startThick + (endThick - startThick) * u)),
      });
    }

    for (const p of pts) {
      const half = Math.floor(p.th / 2);
      this.fillRect(p.x - half - 1, p.y - half - 1, p.th + 2, p.th + 2, barkOut);
    }
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      const half = Math.floor(p.th / 2);
      this.fillRect(p.x - half, p.y - half, p.th, p.th, barkSh);
      if (p.th >= 3) {
        this.fillRect(p.x - half, p.y - half, p.th, Math.max(1, p.th - 1), barkBase);
      }
      if (p.th >= 4 && (i + Math.floor(safeSeed)) % 3 !== 0) {
        this.fillRect(p.x - half + 1, p.y - half, Math.max(1, p.th - 2), Math.max(1, Math.floor(p.th * 0.32)), barkHi);
      }
    }
  }

  /**
   * Exact 1px Pixel-Art Notched Outer Silhouette Contour Pass.
   * Wraps every transparent pixel touching a 4-connected opaque pixel in outlineRgb.
   */
  applyOutline(outlineRgb: RGB): void {
    const w = this.w;
    const h = this.h;
    const d = this.data;
    const [or, og, ob] = outlineRgb;
    const mask = new Uint8Array(w * h);

    for (let y = 1; y < h - 1; y++) {
      const rowOff = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = rowOff + x;
        if (d[idx * 4 + 3]! >= 128) continue;
        if (
          d[(idx - 1) * 4 + 3]! >= 128 ||
          d[(idx + 1) * 4 + 3]! >= 128 ||
          d[(idx - w) * 4 + 3]! >= 128 ||
          d[(idx + w) * 4 + 3]! >= 128
        ) {
          mask[idx] = 1;
        }
      }
    }

    for (let i = 0; i < mask.length; i++) {
      if (mask[i] === 1) {
        const o = i * 4;
        d[o] = or;
        d[o + 1] = og;
        d[o + 2] = ob;
        d[o + 3] = 255;
      }
    }
  }
}

function stampDirect(
  ctx: CanvasRenderingContext2D,
  st: CompiledStamp,
  cx: number,
  cy: number,
  color: string
): void {
  ctx.fillStyle = color;
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const coords = st.coords;
  for (let i = 0; i < coords.length; i += 2) {
    ctx.fillRect(ix + coords[i]!, iy + coords[i + 1]!, 1, 1);
  }
}

// ============================================================================
// Exported Gnarled Wood Branch Helper (for Framing Maple Trees & Trunks)
// ============================================================================

export function drawGnarledBranch(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  startThick: number,
  endThick: number,
  barkBase: string,
  outlineHex: string,
  seed: number,
  archY = -10
): void {
  if (
    !Number.isFinite(x0) ||
    !Number.isFinite(y0) ||
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(startThick) ||
    !Number.isFinite(endThick)
  ) {
    return;
  }
  const safeSeed = Number.isFinite(seed) ? seed : 0;
  const safeArchY = Number.isFinite(archY) ? archY : -10;
  const rawSteps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2.2);
  const steps = Math.min(512, Math.max(8, Number.isFinite(rawSteps) ? rawSteps : 8));
  const barkHi = shadeHex(barkBase, 0.34);
  const barkSh = shadeHex(barkBase, -0.32);

  const pts: { x: number; y: number; th: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const knurl = Math.sin(u * Math.PI * 3.2 + safeSeed) * (1.8 * (1 - u * 0.4));
    const bow = Math.sin(u * Math.PI) * safeArchY;
    pts.push({
      x: Math.round(x0 + (x1 - x0) * u),
      y: Math.round(y0 + (y1 - y0) * u + bow + knurl),
      th: Math.max(1, Math.round(startThick + (endThick - startThick) * u)),
    });
  }

  ctx.fillStyle = outlineHex;
  for (const p of pts) {
    const h = Math.floor(p.th / 2);
    ctx.fillRect(p.x - h - 1, p.y - h - 1, p.th + 2, p.th + 2);
  }

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const h = Math.floor(p.th / 2);
    ctx.fillStyle = barkSh;
    ctx.fillRect(p.x - h, p.y - h, p.th, p.th);
    if (p.th >= 3) {
      ctx.fillStyle = barkBase;
      ctx.fillRect(p.x - h, p.y - h, p.th, Math.max(1, p.th - 1));
    }
    if (p.th >= 4 && (i + Math.floor(safeSeed)) % 3 !== 0) {
      ctx.fillStyle = barkHi;
      ctx.fillRect(p.x - h + 1, p.y - h, Math.max(1, p.th - 2), Math.max(1, Math.floor(p.th * 0.32)));
    }
  }
}

// ============================================================================
// Core Multi-Tier Botanical Canopy Sprite Builder
// ============================================================================

interface SubPad {
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** 0 = deep back under-tier, 1 = mid tier, 2 = sunlit front/crown tier */
  tier: number;
  seed: number;
}

/**
 * Generates dense, cohesive, cascading organic bough sub-pads (capped at maxPadRx=26
 * so every sub-pad is densely packed with crisp hand-pixeled leaf rosettes —
 * ZERO sparse confetti and ZERO smooth ovals!).
 */
function generateSubPadsForEnvelope(
  rx: number,
  ry: number,
  seed: number,
  style: FoliageStyle
): SubPad[] {
  const pads: SubPad[] = [];

  // Compact shrub / single cluster (rx <= 24)
  if (rx <= 24 && ry <= 22) {
    const layout: readonly [number, number, number, number, number][] = [
      [-0.44, 0.16, 0.58, 0.56, 0],
      [0.44, 0.18, 0.56, 0.54, 0],
      [0.0, 0.24, 0.64, 0.56, 1],
      [-0.3, -0.24, 0.58, 0.54, 2],
      [0.26, -0.22, 0.56, 0.52, 2],
    ];
    for (let i = 0; i < layout.length; i++) {
      const [ox, oy, sx, sy, tier] = layout[i]!;
      const jx = (hash2d(seed + i * 11, 3) - 0.5) * 0.16;
      const jy = (hash2d(seed + i * 17, 7) - 0.5) * 0.14;
      pads.push({
        x: (ox + jx) * rx,
        y: (oy + jy) * ry,
        rx: Math.max(7, Math.min(20, rx * sx)),
        ry: Math.max(6, Math.min(16, ry * sy)),
        tier,
        seed: seed + i * 37,
      });
    }
    return pads;
  }

  // Medium to Giant Canopy Mass (e.g. overhanging Torii/Altar maple sprays rx=74..156, ry=42..82)
  // Subdivide into cascading organic bough-pad tiers with capped pad radius (<=26×20)
  // so every bough reads as a lush, crisp, multi-layered 16-bit leaf spray!
  const isMaple = style === 'maple';
  const colSpan = Math.max(3, Math.min(8, Math.round(rx / 21)));
  const rowTiers = ry >= 52 ? 4 : 3;

  for (let row = 0; row < rowTiers; row++) {
    // row 0 = bottom overhanging skirt, row (rowTiers-1) = top crown ridge
    const rf = row / Math.max(1, rowTiers - 1); // 0 = bottom, 1 = top
    const tier = rf > 0.68 ? 2 : rf > 0.28 ? 1 : 0;
    // Irregular arched width taper (wider & staggered lower tiers, asymmetric upper peaks)
    const widthFactor = rf < 0.35 ? 0.94 : rf < 0.72 ? 0.84 : 0.62;
    const count = Math.max(2, Math.round(colSpan * widthFactor) + (row % 2 === 0 ? 1 : 0));

    for (let ci = 0; ci < count; ci++) {
      const u = count === 1 ? 0 : (ci / (count - 1)) * 2 - 1; // -1..1
      const jx = (hash2d(seed + row * 41 + ci * 13, 19) - 0.5) * 0.22;
      const jy = (hash2d(seed + row * 47 + ci * 17, 29) - 0.5) * 0.24;
      const droop = isMaple ? Math.pow(Math.abs(u), 1.4) * 0.34 : Math.pow(Math.abs(u), 1.5) * 0.18;
      // Stepped uneven silhouette notch: occasionally skip or indent an edge pad slightly
      const edgePull = Math.abs(u) > 0.82 && hash2d(seed + row * 19 + ci, 53) > 0.55 ? 0.86 : 1.0;

      const px = (u * widthFactor * edgePull + jx * 0.5) * rx * 0.86;
      const py = (0.42 - rf * 0.88 + droop + jy * 0.45) * ry * 0.86;
      const padRx = Math.max(12, Math.min(26, (rx / Math.max(2, count * 0.68)) * (0.9 + hash2d(seed + row * 7 + ci, 61) * 0.24)));
      const padRy = Math.max(10, Math.min(20, (ry / Math.max(1.8, rowTiers * 0.72)) * (0.9 + hash2d(seed + row * 11 + ci, 67) * 0.22)));

      pads.push({
        x: px,
        y: py,
        rx: padRx,
        ry: padRy,
        tier,
        seed: seed + row * 97 + ci * 31 + 11,
      });
    }
  }

  // Sort back-to-front so lower/rear pads render first and upper/front sprays overhang them
  pads.sort((a, b) => a.tier - b.tier || b.y - a.y);
  return pads;
}

function generateSubPadsFromLobes(
  lobes: readonly CanopyLobeSpec[],
  seed: number
): SubPad[] {
  const pads: SubPad[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  for (const lb of lobes) {
    if (lb.oy < minY) minY = lb.oy;
    if (lb.oy > maxY) maxY = lb.oy;
  }
  const spanY = Math.max(1, maxY - minY);

  for (let li = 0; li < lobes.length; li++) {
    const lb = lobes[li]!;
    const lSeed = seed + (lb.seedOffset ?? li * 29) * 17;
    const heightFrac = 1 - (lb.oy - minY) / spanY;
    const baseTier = heightFrac > 0.62 ? 2 : heightFrac > 0.26 ? 1 : 0;

    // Split each geometric tree lobe into 3–4 tight asymmetric organic leaf-spray sub-pads
    // (capped <= 25×20 so every pad is richly packed with crisp notched pixel leaves!)
    const splits: readonly [number, number, number, number, number][] =
      lb.rx >= 32
        ? [
            [-0.42, 0.16, 0.56, 0.56, Math.max(0, baseTier - 1)],
            [0.42, 0.18, 0.56, 0.56, Math.max(0, baseTier - 1)],
            [-0.14, -0.22, 0.6, 0.58, baseTier],
            [0.2, -0.14, 0.56, 0.56, baseTier],
          ]
        : [
            [-0.36, 0.15, 0.64, 0.62, Math.max(0, baseTier - 1)],
            [0.35, 0.16, 0.62, 0.6, Math.max(0, baseTier - 1)],
            [0.0, -0.18, 0.7, 0.66, baseTier],
          ];

    for (let si = 0; si < splits.length; si++) {
      const [ox, oy, sx, sy, tier] = splits[si]!;
      const jx = (hash2d(lSeed + si * 13, 19) - 0.5) * 0.22;
      const jy = (hash2d(lSeed + si * 23, 31) - 0.5) * 0.2;
      pads.push({
        x: lb.ox + (ox + jx) * lb.rx,
        y: lb.oy + (oy + jy) * lb.ry,
        rx: Math.max(8, Math.min(25, lb.rx * sx * (0.9 + hash2d(lSeed + si, 41) * 0.2))),
        ry: Math.max(7, Math.min(20, lb.ry * sy * (0.9 + hash2d(lSeed + si, 47) * 0.2))),
        tier,
        seed: lSeed + si * 59,
      });
    }
  }

  pads.sort((a, b) => a.tier - b.tier || b.y - a.y);
  return pads;
}

interface ParsedPalette {
  deep: RGB;
  shadow: RGB;
  mid: RGB;
  light: RGB;
  spec: RGB;
  outline: RGB;
}

/**
 * Paints a single dense, sculptural 3D-lit botanical sub-dome into our PixelBuffer
 * inspired by `riverfjs/stylized-tree` (Dylearn 3-step cel-shaded flattened spheres +
 * radial botanical leaf cards) and `pixelcore` (computed 3D normal lighting & cluster bands).
 * ZERO smooth ellipses and ZERO noisy random pixel speckle!
 */
function paintBotanicalSubPad(
  buf: PixelBuffer,
  pad: SubPad,
  ox: number,
  oy: number,
  style: FoliageStyle,
  pal: ParsedPalette,
  density: number,
  crownBounds: { cx: number; cy: number; rx: number; ry: number }
): void {
  const set = STAMP_SETS[style];
  const cx = ox + pad.x;
  const cy = oy + pad.y;
  const prx = Math.max(6, pad.rx);
  const pry = Math.max(5, pad.ry);
  const area = prx * pry;
  const isLarge = prx >= 16;

  const basePool = isLarge ? set.lg : set.md;
  const midPool = isLarge ? set.md : set.sm;
  const tipPool = isLarge ? set.sm : set.xs;

  // Multi-harmonic organic scalloped silhouette (never a smooth oval!)
  const radMod = (ang: number, s: number) =>
    0.84 +
    0.13 * Math.sin(ang * 3 + s) +
    0.09 * Math.cos(ang * 5 - s * 1.6) +
    0.06 * Math.sin(ang * 7 + s * 0.9);

  // Key sunlight direction from upper-left front (matches HD-256 characters & buildings!)
  const lx = -0.52;
  const ly = -0.74;
  const lz = 0.42;

  // Ambient occlusion bias by canopy depth tier (back overhangs stay rich & dark)
  const tierBias = pad.tier === 0 ? -0.24 : pad.tier === 1 ? -0.02 : 0.16;

  // Evaluate true 3D blended dome normal (54% local sub-dome + 46% macro crown sphere)
  const evalLightBand = (px: number, py: number, jitter: number): number => {
    const ux = Math.max(-0.98, Math.min(0.98, (px - cx) / Math.max(1, prx)));
    const uy = Math.max(-0.98, Math.min(0.98, (py - cy) / Math.max(1, pry)));
    const uz = Math.sqrt(Math.max(0.04, 1 - ux * ux * 0.72 - uy * uy * 0.72));
    const nLen = Math.hypot(ux * 0.88, uy * 0.96 - 0.1, uz * 0.85);
    const lnx = (ux * 0.88) / nLen;
    const lny = (uy * 0.96 - 0.1) / nLen;
    const lnz = (uz * 0.85) / nLen;

    const gux = Math.max(-0.98, Math.min(0.98, (px - crownBounds.cx) / Math.max(1, crownBounds.rx)));
    const guy = Math.max(-0.98, Math.min(0.98, (py - crownBounds.cy) / Math.max(1, crownBounds.ry)));
    const guz = Math.sqrt(Math.max(0.04, 1 - gux * gux * 0.65 - guy * guy * 0.65));
    const gLen = Math.hypot(gux * 0.82, guy * 0.9 - 0.08, guz * 0.82);
    const gnx = (gux * 0.82) / gLen;
    const gny = (guy * 0.9 - 0.08) / gLen;
    const gnz = (guz * 0.82) / gLen;

    const nx = lnx * 0.54 + gnx * 0.46;
    const ny = lny * 0.54 + gny * 0.46;
    const nz = lnz * 0.54 + gnz * 0.46;
    return nx * lx + ny * ly + nz * lz + tierBias + jitter;
  };

  // --- Pass 1: Solid Volumetric Dome Underbelly & Overhang Crevice Foundation ---
  // Guarantees 100% cohesive sculpted dome mass with crisp notched leaf contour!
  const shellCount = Math.max(12, Math.min(38, Math.round((area / 14) * density)));
  buf.stamp(basePool[0]!, cx + 1, cy + 2, pal.deep);
  buf.stamp(basePool[1 % basePool.length]!, cx - prx * 0.34, cy + 2, pal.deep);
  buf.stamp(basePool[2 % basePool.length]!, cx + prx * 0.34, cy + 2, pal.deep);
  buf.stamp(basePool[0]!, cx, cy - pry * 0.2, pal.deep);
  buf.stamp(basePool[1 % basePool.length]!, cx, cy + pry * 0.28, pal.deep);

  for (let i = 0; i < shellCount; i++) {
    const a = (i / shellCount) * Math.PI * 2 + (hash2d(pad.seed + i, 5) - 0.5) * 0.32;
    const rFrac = (0.2 + Math.sqrt(hash2d(pad.seed + i, 11)) * 0.78) * radMod(a, pad.seed);
    const sx = cx + Math.cos(a) * prx * rFrac + 1;
    const sy = cy + Math.sin(a) * pry * rFrac + 2;
    const st = basePool[Math.floor(hash2d(pad.seed + i, 17) * basePool.length) % basePool.length]!;
    buf.stamp(st, sx, sy, pal.deep);
  }

  // --- Pass 2: 3D Normal-Lit Overlapping Leaf-Card Clusters (Sorted Bottom-to-Top!) ---
  // Placing upper sunlit clusters ON TOP of lower shaded clusters with a 2px cast under-shadow
  // produces crisp cel-shaded Dylearn/Eastward leaf-cluster pillowing!
  interface LeafCard {
    sx: number;
    sy: number;
    band: number; // 0=deep, 1=shadow, 2=mid, 3=light, 4=spec
    st: CompiledStamp;
  }
  const cards: LeafCard[] = [];
  const cardCount = Math.max(18, Math.min(54, Math.round((area / 10.5) * density)));

  // Golden-angle Vogel spiral distribution across the dome for lush, evenly packed clusters
  const golden = 2.39996323;
  for (let i = 0; i < cardCount; i++) {
    const t = (i + 0.5) / cardCount;
    const a = i * golden + pad.seed * 0.73;
    const rFrac = Math.sqrt(t) * 0.88 * radMod(a, pad.seed + 1.1);
    const sx = cx + Math.cos(a) * prx * rFrac;
    const sy = cy + Math.sin(a) * pry * rFrac - 0.5;
    const jitter = (hash2d(pad.seed + i, 41) - 0.5) * 0.14;
    const lum = evalLightBand(sx, sy, jitter);

    // 5 discrete cel-shaded lighting bands (zero muddy noise!)
    let band: number;
    if (lum < -0.18) band = 0;
    else if (lum < 0.08) band = 1;
    else if (lum < 0.34) band = 2;
    else if (lum < 0.58) band = 3;
    else band = pad.tier >= 1 ? 4 : 3;

    const pool = band >= 4 ? set.xs : band === 3 ? tipPool : band === 2 ? midPool : basePool;
    const st = pool[Math.floor(hash2d(pad.seed + i, 53) * pool.length) % pool.length]!;
    cards.push({ sx, sy, band, st });
  }

  // Sort back-to-front: darker/lower leaf cards first, upper sunlit hero clusters last!
  cards.sort((a, b) => a.band - b.band || b.sy - a.sy);

  const bandColors: readonly RGB[] = [pal.deep, pal.shadow, pal.mid, pal.light, pal.spec];
  for (const c of cards) {
    // Crisp 1-2px overhang shadow crescent tucked underneath sunlit leaf clusters
    if (c.band >= 2) {
      const shRgb = c.band >= 3 ? pal.shadow : pal.deep;
      buf.stamp(c.st, c.sx + 1, c.sy + 2, shRgb);
    }
    buf.stamp(c.st, c.sx, c.sy, bandColors[c.band]!);
  }

  // --- Pass 3: Sunlit Upper-Left Rim Crest Hero Leaf-Tufts ---
  if (pad.tier >= 1) {
    const rimTufts = Math.max(3, Math.min(9, Math.round(prx / 3.4)));
    for (let i = 0; i < rimTufts; i++) {
      const u = rimTufts === 1 ? 0.45 : i / (rimTufts - 1);
      const a = -Math.PI * (0.94 - u * 0.68) + (hash2d(pad.seed + i, 79) - 0.5) * 0.16;
      const rFrac = 0.44 + hash2d(pad.seed + i, 83) * 0.38;
      const sx = cx + Math.cos(a) * prx * rFrac - 1;
      const sy = cy + Math.sin(a) * pry * rFrac - 1.5;
      const lum = evalLightBand(sx, sy, 0.14);
      if (lum > 0.42) {
        const st = set.xs[Math.floor(hash2d(pad.seed + i, 89) * set.xs.length) % set.xs.length]!;
        buf.stamp(st, sx, sy + 1, pal.mid);
        buf.stamp(st, sx, sy, pad.tier === 2 && lum > 0.56 ? pal.spec : pal.light);
      }
    }
  }
}

function buildCanopySprite(opts: BotanicalCanopyOptions): CachedSpriteEntry | null {
  if (typeof document === 'undefined') return null;

  const density = opts.density ?? 1;
  const pads =
    opts.lobes && opts.lobes.length > 0
      ? generateSubPadsFromLobes(opts.lobes, opts.seed)
      : generateSubPadsForEnvelope(opts.rx, opts.ry, opts.seed, opts.style);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pads) {
    minX = Math.min(minX, p.x - p.rx);
    maxX = Math.max(maxX, p.x + p.rx);
    minY = Math.min(minY, p.y - p.ry);
    maxY = Math.max(maxY, p.y + p.ry);
  }

  const margin = 18;
  const w = Math.max(24, Math.ceil(maxX - minX + margin * 2));
  const h = Math.max(24, Math.ceil(maxY - minY + margin * 2));
  if (!Number.isFinite(w) || !Number.isFinite(h) || w > 1024 || h > 1024) return null;
  const ox = Math.round(-minX + margin);
  const oy = Math.round(-minY + margin);

  const makeLayer = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; buf: PixelBuffer } | null => {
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
    try {
      return { canvas, ctx: sctx, buf: new PixelBuffer(sctx, w, h) };
    } catch {
      canvas.width = 0;
      canvas.height = 0;
      return null;
    }
  };

  const backL = makeLayer();
  const midL = backL ? makeLayer() : null;
  const frontL = midL ? makeLayer() : null;
  if (!backL || !midL || !frontL) {
    if (backL) {
      backL.canvas.width = 0;
      backL.canvas.height = 0;
    }
    if (midL) {
      midL.canvas.width = 0;
      midL.canvas.height = 0;
    }
    if (frontL) {
      frontL.canvas.width = 0;
      frontL.canvas.height = 0;
    }
    return null;
  }

  const pal: ParsedPalette = {
    deep: hexToRgb(opts.palette.deep),
    shadow: hexToRgb(opts.palette.shadow),
    mid: hexToRgb(opts.palette.mid),
    light: hexToRgb(opts.palette.light),
    spec: hexToRgb(opts.palette.spec),
    outline: hexToRgb(opts.palette.outline),
  };

  const envW = Math.max(16, maxX - minX);
  const envH = Math.max(16, maxY - minY);
  const crownBounds = {
    cx: ox + (minX + maxX) * 0.5,
    cy: oy + (minY + maxY) * 0.5,
    rx: Math.max(14, envW * 0.52),
    ry: Math.max(12, envH * 0.52),
  };

  const showBranches = opts.showBranches ?? envW >= 62;
  const skyPeepholes = opts.skyPeepholes ?? envW >= 72;
  const edgeLeaves = opts.edgeLeaves ?? true;
  const barkBase = opts.barkColor ?? (opts.style === 'maple' ? '#4a2119' : '#57331d');
  const barkOut = '#1a0a07';

  const backPads = pads.filter((p) => p.tier === 0);
  const midPads = pads.filter((p) => p.tier === 1);
  const frontPads = pads.filter((p) => p.tier >= 2);

  // --- LAYER 0 (Back Foliage + Gnarled Supporting Limbs) ---
  for (const p of backPads) {
    paintBotanicalSubPad(backL.buf, p, ox, oy, opts.style, pal, density, crownBounds);
  }
  if (showBranches) {
    const bOx = ox + (opts.branchOrigin?.ox ?? 0);
    const bOy = oy + (opts.branchOrigin?.oy ?? Math.round(maxY * 0.72));
    const targets = midPads.length > 0 ? midPads : frontPads;
    const branchCount = Math.min(5, Math.max(2, targets.length));
    for (let bi = 0; bi < branchCount; bi++) {
      const tgt = targets[Math.floor((bi * targets.length) / branchCount)]!;
      const tx = ox + tgt.x * 0.86;
      const ty = oy + tgt.y + tgt.ry * 0.25;
      const startTh = Math.max(3, Math.min(7, Math.round(envW / 34)));
      backL.buf.drawGnarledBranch(
        bOx,
        bOy,
        tx,
        ty,
        startTh,
        Math.max(2, Math.floor(startTh * 0.45)),
        barkBase,
        barkOut,
        opts.seed + bi * 19,
        -6 - (bi % 2) * 4
      );
      const forkX = bOx + (tx - bOx) * 0.58;
      const forkY = bOy + (ty - bOy) * 0.58;
      const sideDir = tx >= bOx ? 1 : -1;
      backL.buf.drawGnarledBranch(
        forkX,
        forkY,
        forkX + sideDir * Math.round(14 + hash2d(opts.seed + bi, 73) * 16),
        forkY - Math.round(7 + hash2d(opts.seed + bi, 79) * 12),
        Math.max(2, Math.floor(startTh * 0.5)),
        1,
        barkBase,
        barkOut,
        opts.seed + bi * 31 + 7,
        -4
      );
    }
  }

  // --- LAYER 1 (Mid-Tier Overlapping Volumetric Bough Domes + Elbow Twigs) ---
  for (const p of midPads) {
    paintBotanicalSubPad(midL.buf, p, ox, oy, opts.style, pal, density, crownBounds);
  }
  if (showBranches && envW >= 88 && frontPads.length >= 2) {
    const bOx = ox + (opts.branchOrigin?.ox ?? 0);
    const bOy = oy + (opts.branchOrigin?.oy ?? Math.round(maxY * 0.5));
    const elbowCount = Math.min(3, frontPads.length);
    for (let i = 0; i < elbowCount; i++) {
      const fp = frontPads[Math.floor((i * frontPads.length) / elbowCount)]!;
      const startX = bOx + (ox + fp.x - bOx) * 0.32;
      const startY = bOy + (oy + fp.y - bOy) * 0.32;
      midL.buf.drawGnarledBranch(
        startX,
        startY,
        ox + fp.x * 0.78,
        oy + fp.y + fp.ry * 0.36,
        3,
        1,
        barkBase,
        barkOut,
        opts.seed + 211 + i * 17,
        -3
      );
    }
  }

  // --- LAYER 2 (Sunlit Top Crown Hero Domes + Blossoms/Snow + Outer Edge Leaves) ---
  for (const p of frontPads) {
    paintBotanicalSubPad(frontL.buf, p, ox, oy, opts.style, pal, density, crownBounds);
  }

  // Embedded blossoms / sprouts nestled inside sunlit pockets
  if (opts.accentDots && Number.isFinite(opts.accentDots.count) && opts.accentDots.count > 0) {
    const colRgb = hexToRgb(opts.accentDots.color);
    const hiRgb = hexToRgb(opts.accentDots.hiColor);
    const targetPads = frontPads.length > 0 ? frontPads : pads;
    const dotCount = Math.min(256, Math.floor(opts.accentDots.count));
    for (let i = 0; i < dotCount; i++) {
      const pad = targetPads[(i * 2) % targetPads.length]!;
      const ax = Math.round(ox + pad.x + (hash2d(opts.seed + i, 131) - 0.5) * pad.rx * 1.05);
      const ay = Math.round(oy + pad.y + (hash2d(opts.seed + i, 137) - 0.5) * pad.ry * 0.85);
      frontL.buf.fillRect(ax - 1, ay, 3, 2, colRgb);
      frontL.buf.fillRect(ax, ay - 1, 2, 3, colRgb);
      frontL.buf.fillRect(ax, ay - 1, 1, 1, hiRgb);
    }
  }

  // Optional winter snow dusting cushions along jagged upper ridges
  if (opts.snowDusting) {
    const snowSh = hexToRgb('#cbd5e1');
    const snowHi = hexToRgb('#ffffff');
    const topPads = frontPads.length > 0 ? frontPads : pads.slice(-3);
    for (const tp of topPads) {
      for (let i = 0; i < 5; i++) {
        const u = (i / 4) * 2 - 1;
        const sx = ox + tp.x + u * tp.rx * 0.65;
        const sy = oy + tp.y - tp.ry * (0.45 - Math.abs(u) * 0.22);
        frontL.buf.stamp(OAK_STAMPS_SM[i % OAK_STAMPS_SM.length]!, sx, sy + 1, snowSh);
        frontL.buf.stamp(OAK_STAMPS_XS[i % OAK_STAMPS_XS.length]!, sx, sy - 1, snowHi);
      }
    }
  }

  // Carve authentic irregular dappled sky peepholes near back/mid junctions
  if (skyPeepholes) {
    const holeCount = Math.min(8, Math.max(3, Math.floor((envW * envH) / 3600)));
    for (let i = 0; i < holeCount; i++) {
      const ang = (i / holeCount) * Math.PI * 2 + hash2d(opts.seed + i, 149) * 0.65;
      const dist = 0.28 + hash2d(opts.seed + i, 151) * 0.36;
      const hx = Math.round(ox + Math.cos(ang) * (envW * 0.4) * dist);
      const hy = Math.round(oy + (minY + maxY) * 0.5 + Math.sin(ang) * (envH * 0.34) * dist + 4);
      const hw = 3 + (i % 2);
      const hh = 2 + (i % 2);
      for (const l of [backL, midL, frontL]) {
        l.buf.clearRect(hx, hy, hw, hh);
        l.buf.clearRect(hx + 1, hy - 1, Math.max(1, hw - 2), hh + 2);
      }
    }
  }

  // Crisp scalloped outer rim leaves protruding naturally on each tier BEFORE outline
  const edgeSet = STAMP_SETS[opts.style].xs;
  if (edgeLeaves) {
    const rimCount = Math.min(28, Math.max(8, Math.round((envW + envH) / 14)));
    for (let i = 0; i < rimCount; i++) {
      const pad = pads[i % pads.length]!;
      const ang = hash2d(opts.seed + i * 7, 163) * Math.PI * 2;
      const sx = ox + pad.x + Math.cos(ang) * (pad.rx * (0.86 + hash2d(opts.seed + i, 167) * 0.2));
      const sy = oy + pad.y + Math.sin(ang) * (pad.ry * (0.86 + hash2d(opts.seed + i, 173) * 0.2));
      const upBias = -(sy - crownBounds.cy) / Math.max(1, envH * 0.5);
      const col = upBias > 0.32 ? pal.light : upBias > -0.15 ? pal.mid : pal.shadow;
      const targetBuf = pad.tier === 0 ? backL.buf : pad.tier === 1 ? midL.buf : frontL.buf;
      targetBuf.stamp(edgeSet[i % edgeSet.length]!, sx, sy, col);
    }
  }

  // Exact 1px notched pixel-art contour outline on each depth layer (crisp dark outer silhouette,
  // rich deep-shadow inner overlap separation so tiers pop in 3D when swaying!)
  backL.buf.applyOutline(pal.outline);
  midL.buf.applyOutline(pal.outline);
  frontL.buf.applyOutline(pal.outline);

  // Delicate detached 3×3 micro leaves fluttering 2–5px outside the crown silhouette
  if (edgeLeaves) {
    const floatCount = Math.min(18, Math.max(4, Math.round((envW + envH) / 22)));
    for (let i = 0; i < floatCount; i++) {
      const pad = pads[(i * 3) % pads.length]!;
      const ang = hash2d(opts.seed + i * 13, 181) * Math.PI * 2;
      const sx = ox + pad.x + Math.cos(ang) * (pad.rx + 3 + hash2d(opts.seed + i, 191) * 5);
      const sy = oy + pad.y + Math.sin(ang) * (pad.ry + 2 + hash2d(opts.seed + i, 193) * 4);
      if (sx < 2 || sx > w - 3 || sy < 2 || sy > h - 3) continue;
      const upBias = -(sy - crownBounds.cy) / Math.max(1, envH * 0.5);
      const col =
        upBias > 0.35 ? pal.spec : upBias > 0.0 ? pal.light : upBias > -0.4 ? pal.mid : pal.shadow;
      frontL.buf.stamp(MICRO_LEAF_STAMPS[i % MICRO_LEAF_STAMPS.length]!, sx, sy, col);
    }
  }

  backL.ctx.putImageData(backL.buf.img, 0, 0);
  midL.ctx.putImageData(midL.buf.img, 0, 0);
  frontL.ctx.putImageData(frontL.buf.img, 0, 0);

  return {
    canvas: frontL.canvas,
    layers: [backL.canvas, midL.canvas, frontL.canvas],
    originX: ox,
    originY: oy,
  };
}

/**
 * Draws a cached 3D-lit volumetric pixel-art botanical canopy or full tree crown
 * with differential 3-tier wind-parallax ripple!
 * Every frame after first build is just 3 O(1) ctx.drawImage calls (< 0.08ms).
 */
export function drawCachedFoliageCanopy(
  ctx: CanvasRenderingContext2D,
  opts: BotanicalCanopyOptions
): void {
  if (!Number.isFinite(opts.cx) || !Number.isFinite(opts.cy) || !Number.isFinite(opts.seed)) {
    return;
  }
  let validLobes: CanopyLobeSpec[] | undefined;
  if (opts.lobes && opts.lobes.length > 0) {
    validLobes = [];
    for (const l of opts.lobes) {
      if (
        Number.isFinite(l.ox) &&
        Number.isFinite(l.oy) &&
        Number.isFinite(l.rx) &&
        Number.isFinite(l.ry) &&
        l.rx > 0 &&
        l.ry > 0 &&
        l.rx <= 512 &&
        l.ry <= 512 &&
        Math.abs(l.ox) <= 1024 &&
        Math.abs(l.oy) <= 1024
      ) {
        validLobes.push({
          ox: l.ox,
          oy: l.oy,
          rx: l.rx,
          ry: l.ry,
          seedOffset: l.seedOffset !== undefined && Number.isFinite(l.seedOffset) ? l.seedOffset : undefined,
        });
      }
    }
    if (validLobes.length === 0) return;
  } else if (
    !Number.isFinite(opts.rx) ||
    !Number.isFinite(opts.ry) ||
    opts.rx <= 0 ||
    opts.ry <= 0 ||
    opts.rx > 512 ||
    opts.ry > 512
  ) {
    return;
  }

  const safeDensity =
    opts.density !== undefined && Number.isFinite(opts.density)
      ? Math.max(0.1, Math.min(4, opts.density))
      : 1;
  const safeBranchOrigin =
    opts.branchOrigin &&
    Number.isFinite(opts.branchOrigin.ox) &&
    Number.isFinite(opts.branchOrigin.oy)
      ? opts.branchOrigin
      : undefined;
  const buildOpts: BotanicalCanopyOptions = {
    ...opts,
    lobes: validLobes,
    density: safeDensity,
    branchOrigin: safeBranchOrigin,
  };

  const pal = opts.palette;
  const lobeSig = validLobes
    ? validLobes.map((l) => `${Math.round(l.ox)},${Math.round(l.oy)},${Math.round(l.rx)},${Math.round(l.ry)}`).join(';')
    : `${Math.round(opts.rx)}x${Math.round(opts.ry)}`;
  const branchOriginSig = safeBranchOrigin
    ? `${Math.round(safeBranchOrigin.ox)},${Math.round(safeBranchOrigin.oy)}`
    : '';
  const key = [
    'canopy3d',
    opts.style,
    lobeSig,
    pal.deep,
    pal.shadow,
    pal.mid,
    pal.light,
    pal.spec,
    pal.outline,
    Math.round(opts.seed),
    opts.showBranches === false ? '0' : '1',
    opts.barkColor ?? '',
    branchOriginSig,
    opts.skyPeepholes === false ? '0' : '1',
    opts.edgeLeaves === false ? '0' : '1',
    opts.snowDusting ? 'snow' : '',
    opts.accentDots
      ? `${opts.accentDots.color}:${opts.accentDots.hiColor}:${opts.accentDots.count}`
      : '',
    Math.round(safeDensity * 10),
  ].join('|');

  let entry = getCachedEntry(key);
  if (!entry) {
    const built = buildCanopySprite(buildOpts);
    if (!built) return;
    setCachedEntry(key, built);
    entry = built;
  }

  const baseX = opts.cx - entry.originX;
  const baseY = opts.cy - entry.originY;
  const reducedMotion = isPixelcoreReducedMotion();
  const sway =
    !reducedMotion && opts.swayX !== undefined && Number.isFinite(opts.swayX)
      ? opts.swayX
      : 0;

  if (entry.layers && entry.layers.length === 3) {
    const wp =
      !reducedMotion && opts.windPhase !== undefined && Number.isFinite(opts.windPhase)
        ? opts.windPhase
        : undefined;
    // Differential 3-tier whole-pixel wind sway (back anchors near trunk, crown ripples freely!)
    const dx0 = wp !== undefined ? Math.round(Math.sin(wp * 1.15 + opts.seed * 0.7) * 0.8) : Math.round(sway * 0.35);
    const dx1 = wp !== undefined ? Math.round(Math.sin(wp * 1.15 + opts.seed * 0.7 + 0.55) * 1.6) : Math.round(sway * 0.82);
    const dx2 = wp !== undefined ? Math.round(Math.sin(wp * 1.15 + opts.seed * 0.7 + 1.15) * 2.5) : Math.round(sway * 1.28);
    const dy2 = wp !== undefined ? Math.round(Math.cos(wp * 2.1 + opts.seed) * 0.55) : 0;

    ctx.drawImage(entry.layers[0]!, Math.round(baseX + dx0), Math.round(baseY));
    ctx.drawImage(entry.layers[1]!, Math.round(baseX + dx1), Math.round(baseY));
    ctx.drawImage(entry.layers[2]!, Math.round(baseX + dx2), Math.round(baseY + dy2));
  } else {
    ctx.drawImage(entry.canvas, Math.round(baseX + sway), Math.round(baseY));
  }
}

// ============================================================================
// Cached Feathered Moonlit Cypress Tree (Midnight Zoo Lion Plaza)
// ============================================================================

export function drawCachedCypressTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number,
  seed: number,
  swayX = 0
): void {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(baseY) ||
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    !Number.isFinite(seed) ||
    w <= 0 ||
    h <= 0
  ) {
    return;
  }
  const iw = Math.min(980, Math.max(16, Math.round(w)));
  const ih = Math.min(980, Math.max(32, Math.round(h)));
  const key = `cypress2|${iw}x${ih}|${Math.round(seed)}`;
  let entry = getCachedEntry(key);

  if (!entry && typeof document !== 'undefined') {
    const margin = 12;
    const cw = iw + margin * 2;
    const ch = ih + margin * 2 + 12;
    const ox = Math.floor(cw / 2);
    const oy = ch - 14;

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const sctx = canvas.getContext('2d');
    if (!sctx) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    sctx.imageSmoothingEnabled = false;

    let buf: PixelBuffer;
    try {
      buf = new PixelBuffer(sctx, cw, ch);
    } catch {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }

    // Gnarled cypress trunk base peeking below lowest needle skirts
    buf.fillRect(ox - 5, oy - 14, 10, 17, hexToRgb('#3d2515'));
    buf.fillRect(ox - 3, oy - 14, 3, 16, hexToRgb('#5c3822'));
    buf.fillRect(ox + 2, oy - 14, 3, 16, hexToRgb('#24140a'));

    const tiers = Math.max(18, Math.floor(ih / 6));
    const cDeep = hexToRgb('#0c2029');
    const cSh = hexToRgb('#153640');
    const cMid = hexToRgb('#1f5157');
    const cLit = hexToRgb('#2e7672');
    const cRim = hexToRgb('#4ade9c');

    // Back deep-shadow core tufts
    for (let ti = 0; ti < tiers; ti++) {
      const f = ti / Math.max(1, tiers - 1);
      const profile = Math.pow(Math.sin(Math.pow(f, 0.62) * Math.PI * 0.88), 0.9);
      const halfW = Math.max(3, Math.round(profile * (iw * 0.52)));
      const ty = Math.round(oy - ih + f * (ih - 8));
      const tuftCount = Math.max(3, Math.round(halfW / 3.4));

      for (let k = 0; k < tuftCount; k++) {
        const u = tuftCount === 1 ? 0 : (k / (tuftCount - 1)) * 2 - 1;
        const jx = (hash2d(seed + ti * 13 + k, 7) - 0.5) * 3.5;
        const jy = (hash2d(seed + ti * 19 + k, 11) - 0.5) * 3.5;
        const tx = ox + u * halfW + jx;
        const st = CYPRESS_TUFT_UP[k % CYPRESS_TUFT_UP.length]!;
        buf.stamp(st, tx + 1, ty + jy + 2, cDeep);
        buf.stamp(st, tx, ty + jy, u > 0.3 ? cSh : cMid);
      }
    }

    // Layered overlapping upward-sweeping needle plumes & moonlit left-rim crests
    for (let ti = 0; ti < tiers; ti++) {
      const f = ti / Math.max(1, tiers - 1);
      const profile = Math.pow(Math.sin(Math.pow(f, 0.62) * Math.PI * 0.88), 0.9);
      const halfW = Math.max(2, Math.round(profile * (iw * 0.48)));
      const ty = Math.round(oy - ih + f * (ih - 10));

      if (hash2d(ti, seed + 23) > 0.22) {
        buf.stamp(CYPRESS_TUFT_UP[2]!, ox + halfW - 1, ty, cSh);
      }
      const midX = ox - Math.round(halfW * 0.14) + Math.round((hash2d(ti, seed + 29) - 0.5) * halfW * 0.5);
      buf.stamp(CYPRESS_TUFT_UP[0]!, midX, ty - 1, cMid);
      buf.stamp(CYPRESS_TUFT_UP[1]!, ox - halfW + 2, ty - 1, cLit);
      if (hash2d(ti, seed + 41) > 0.38 || ti < 4) {
        buf.stamp(OAK_STAMPS_XS[ti % OAK_STAMPS_XS.length]!, ox - halfW + 2, ty - 2, cRim);
      }
      if (ti > 2 && ti < tiers - 2 && hash2d(ti, seed + 53) > 0.52) {
        buf.fillRect(ox + Math.round((hash2d(ti, seed + 59) - 0.35) * halfW), ty + 2, 3, 2, cDeep);
      }
    }

    // Sharp feathery spire tip
    buf.fillRect(ox - 1, oy - ih - 4, 2, 6, cLit);
    buf.fillRect(ox - 1, oy - ih - 5, 1, 4, cRim);

    buf.applyOutline(hexToRgb('#07111a'));
    sctx.putImageData(buf.img, 0, 0);

    entry = { canvas, originX: ox, originY: oy };
    setCachedEntry(key, entry);
  }

  if (entry) {
    const safeSwayX =
      !isPixelcoreReducedMotion() && Number.isFinite(swayX) ? swayX : 0;
    ctx.drawImage(entry.canvas, Math.round(cx + safeSwayX - entry.originX), Math.round(baseY - entry.originY));
  }
}

// ============================================================================
// Cached 3D-Lit Stylized Conifer / Pine / Alpine Spruce Engine
// (Inspired by `riverfjs/stylized-tree` Stone Pine / Cedar & Dylearn 3-step cel)
// ============================================================================

export interface StylizedConiferOptions {
  cx: number;
  groundY: number;
  scale: number;
  seed: number;
  palette: FoliagePalette;
  /** Optional 3-tone contoured pixel snow pillows resting along upper boughs */
  snow?: { shadow: string; mid: string; hi: string };
  /** Horizontal sway offset (used when windPhase is omitted) */
  swayX?: number;
  /** Continuous wind phase in seconds for 3-tier spire wind ripple */
  windPhase?: number;
  /** Skip trunk drawing if caller renders custom root snowbanks / mossy trunk */
  skipTrunk?: boolean;
  /** Optional bark palette override */
  barkColor?: string;
}

function paintConiferBoughDome(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tierFrac: number, // 0 = bottom, 1 = top spire
  pal: ParsedPalette,
  seed: number,
  snow?: { shadow: RGB; mid: RGB; hi: RGB }
): void {
  const lx = -0.54;
  const ly = -0.74;
  const lz = 0.4;
  const prx = Math.max(5, rx);
  const pry = Math.max(4, ry);

  // Drooping asymmetric conifer bough silhouette: wider & lower toward tips, jagged serrations
  const count = Math.max(10, Math.min(34, Math.round((prx * pry) / 11)));
  interface NeedleCard {
    sx: number;
    sy: number;
    band: number;
    st: CompiledStamp;
  }
  const cards: NeedleCard[] = [];

  // Pass 1: Solid dark-needle underbelly core for deep overhang shadow
  buf.stamp(CONIFER_FAN_STAMPS[0]!, cx + 1, cy + 2, pal.deep);
  buf.stamp(CONIFER_FAN_STAMPS[1]!, cx - prx * 0.42, cy + 3, pal.deep);
  buf.stamp(CONIFER_FAN_STAMPS[1]!, cx + prx * 0.42, cy + 3, pal.deep);

  const golden = 2.39996323;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const a = i * golden + seed * 0.81;
    const r = Math.sqrt(t) * 0.92;
    const ox = Math.cos(a) * prx * r;
    // Droop outer bough tips downward slightly like real spruce/pine limbs
    const droop = Math.pow(Math.abs(ox) / Math.max(1, prx), 1.45) * (pry * 0.48);
    const oy = Math.sin(a) * pry * r * 0.78 + droop;
    const sx = cx + ox;
    const sy = cy + oy;

    // 3D hemisphere normal + tier height sun exposure
    const ux = Math.max(-0.98, Math.min(0.98, ox / prx));
    const uy = Math.max(-0.98, Math.min(0.98, (oy - droop * 0.5) / pry));
    const uz = Math.sqrt(Math.max(0.05, 1 - ux * ux * 0.68 - uy * uy * 0.68));
    const nLen = Math.hypot(ux * 0.9, uy * 0.95 - 0.12, uz * 0.85);
    const lum = ((ux * 0.9) / nLen) * lx + ((uy * 0.95 - 0.12) / nLen) * ly + ((uz * 0.85) / nLen) * lz
      + (tierFrac - 0.35) * 0.24
      + (hash2d(seed + i, 29) - 0.5) * 0.14;

    let band: number;
    if (lum < -0.16) band = 0;
    else if (lum < 0.08) band = 1;
    else if (lum < 0.32) band = 2;
    else if (lum < 0.56) band = 3;
    else band = 4;

    const st =
      band >= 4
        ? CONIFER_FAN_STAMPS[2]!
        : CONIFER_FAN_STAMPS[Math.floor(hash2d(seed + i, 37) * CONIFER_FAN_STAMPS.length) % CONIFER_FAN_STAMPS.length]!;
    cards.push({ sx, sy, band, st });
  }

  cards.sort((a, b) => a.band - b.band || b.sy - a.sy);
  const cols: readonly RGB[] = [pal.deep, pal.shadow, pal.mid, pal.light, pal.spec];
  for (const c of cards) {
    if (c.band >= 2) {
      buf.stamp(c.st, c.sx + 1, c.sy + 2, c.band >= 3 ? pal.shadow : pal.deep);
    }
    buf.stamp(c.st, c.sx, c.sy, cols[c.band]!);
  }

  // Optional 3-tone sculptural snow cushion draped organically across upper bough ridge
  if (snow) {
    const snowClusters = Math.max(3, Math.min(8, Math.round(prx / 5.5)));
    for (let si = 0; si < snowClusters; si++) {
      const u = snowClusters === 1 ? 0 : (si / (snowClusters - 1)) * 2 - 1;
      const sx = cx + u * prx * 0.72 + (hash2d(seed + si * 11, 51) - 0.5) * 2.4;
      const droop = Math.pow(Math.abs(u), 1.45) * (pry * 0.45);
      const sy = cy - pry * 0.34 + droop + (hash2d(seed + si * 13, 57) - 0.5) * 1.8;
      buf.stamp(OAK_STAMPS_SM[si % OAK_STAMPS_SM.length]!, sx, sy + 2, snow.shadow);
      buf.stamp(OAK_STAMPS_SM[(si + 1) % OAK_STAMPS_SM.length]!, sx, sy, snow.mid);
      if (u < 0.35) {
        buf.stamp(OAK_STAMPS_XS[si % OAK_STAMPS_XS.length]!, sx - 1, sy - 2, snow.hi);
      }
    }
  }
}

export function drawCachedStylizedConifer(
  ctx: CanvasRenderingContext2D,
  opts: StylizedConiferOptions
): void {
  if (
    !Number.isFinite(opts.cx) ||
    !Number.isFinite(opts.groundY) ||
    !Number.isFinite(opts.scale) ||
    !Number.isFinite(opts.seed) ||
    opts.scale <= 0
  ) {
    return;
  }
  const safeScale = Math.max(0.1, Math.min(5, opts.scale));
  const sKey = Math.max(8, Math.round(safeScale * 20));
  const pal = opts.palette;
  const snowSig = opts.snow ? `${opts.snow.shadow}:${opts.snow.mid}:${opts.snow.hi}` : 'nosnow';
  const key = [
    'conifer3d',
    sKey,
    Math.round(opts.seed),
    pal.deep,
    pal.shadow,
    pal.mid,
    pal.light,
    pal.spec,
    pal.outline,
    snowSig,
    opts.skipTrunk ? 'notrunk' : (opts.barkColor ?? '#54301b'),
  ].join('|');

  let entry = getCachedEntry(key);
  if (!entry && typeof document !== 'undefined') {
    const s = sKey / 20;
    const cw = Math.min(1024, Math.max(84, Math.ceil(176 * s)));
    const ch = Math.min(1024, Math.max(104, Math.ceil(196 * s)));
    const ox = Math.floor(cw / 2);
    const oy = ch - 14;

    const makeLayer = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; buf: PixelBuffer } | null => {
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const sctx = canvas.getContext('2d');
      if (!sctx) {
        canvas.width = 0;
        canvas.height = 0;
        return null;
      }
      sctx.imageSmoothingEnabled = false;
      try {
        return { canvas, ctx: sctx, buf: new PixelBuffer(sctx, cw, ch) };
      } catch {
        canvas.width = 0;
        canvas.height = 0;
        return null;
      }
    };

    const l0 = makeLayer(); // Trunk + lower/back boughs
    const l1 = l0 ? makeLayer() : null; // Mid sweeping boughs
    const l2 = l1 ? makeLayer() : null; // Upper sunlit crown & needle spire
    if (!l0 || !l1 || !l2) {
      if (l0) {
        l0.canvas.width = 0;
        l0.canvas.height = 0;
      }
      if (l1) {
        l1.canvas.width = 0;
        l1.canvas.height = 0;
      }
      if (l2) {
        l2.canvas.width = 0;
        l2.canvas.height = 0;
      }
      return;
    }

    const parsedPal: ParsedPalette = {
      deep: hexToRgb(pal.deep),
      shadow: hexToRgb(pal.shadow),
      mid: hexToRgb(pal.mid),
      light: hexToRgb(pal.light),
      spec: hexToRgb(pal.spec),
      outline: hexToRgb(pal.outline),
    };
    const parsedSnow = opts.snow
      ? { shadow: hexToRgb(opts.snow.shadow), mid: hexToRgb(opts.snow.mid), hi: hexToRgb(opts.snow.hi) }
      : undefined;

    // 1. Gnarled tapered pine trunk with bark fissures + flared roots (on base Layer 0)
    if (!opts.skipTrunk) {
      const barkBaseHex = opts.barkColor ?? '#56331c';
      const barkBase = hexToRgb(barkBaseHex);
      const barkHi = hexToRgb(shadeHex(barkBaseHex, 0.36));
      const barkSh = hexToRgb(shadeHex(barkBaseHex, -0.34));
      const barkCrease = hexToRgb(shadeHex(barkBaseHex, -0.52));
      const trunkH = Math.round(58 * s);
      for (let dy = 0; dy <= trunkH; dy++) {
        const u = dy / Math.max(1, trunkH); // 0 = top, 1 = root ground
        const curve = Math.round(Math.sin(u * 2.3 + opts.seed) * 1.6 * s);
        const flare = u > 0.74 ? Math.pow((u - 0.74) / 0.26, 1.8) * 10 * s : 0;
        const hw = Math.max(3, Math.round((6.5 + u * 4.2) * s + flare));
        const ty = oy - trunkH + dy;
        l0.buf.fillRect(ox + curve - hw, ty, hw * 2, 1, barkBase);
        l0.buf.fillRect(ox + curve - hw, ty, Math.max(2, Math.round(hw * 0.42)), 1, barkHi);
        l0.buf.fillRect(ox + curve + Math.round(hw * 0.35), ty, Math.max(2, Math.round(hw * 0.65)), 1, barkSh);
        if (dy % 5 === 0) {
          l0.buf.fillRect(ox + curve - 1, ty, 2, 2, barkCrease);
        }
      }
      // Grasping flared root spurs
      l0.buf.drawGnarledBranch(ox - Math.round(6 * s), oy - Math.round(6 * s), ox - Math.round(20 * s), oy + 1, Math.max(2, Math.round(4 * s)), 2, barkBaseHex, '#1c100a', opts.seed + 71, -2);
      l0.buf.drawGnarledBranch(ox + Math.round(6 * s), oy - Math.round(5 * s), ox + Math.round(19 * s), oy + 1, Math.max(2, Math.round(4 * s)), 2, barkBaseHex, '#1c100a', opts.seed + 77, -2);
    }

    // 2. Five Asymmetric Organic 3D Bough-Dome Tiers (ZERO flat geometric triangles!)
    const tierSpecs = [
      { yOff: 44, span: 54, rx: 24, ry: 15, layer: 0, domes: [-0.82, 0.0, 0.85] },
      { yOff: 70, span: 45, rx: 22, ry: 14, layer: 0, domes: [-0.88, -0.1, 0.8] },
      { yOff: 96, span: 36, rx: 20, ry: 13, layer: 1, domes: [-0.82, 0.12, 0.84] },
      { yOff: 120, span: 26, rx: 17, ry: 12, layer: 1, domes: [-0.74, 0.72] },
      { yOff: 140, span: 15, rx: 14, ry: 11, layer: 2, domes: [-0.45, 0.48] },
    ];
    const layerBufs = [l0.buf, l1.buf, l2.buf];

    for (let ti = 0; ti < tierSpecs.length; ti++) {
      const tier = tierSpecs[ti]!;
      const tierFrac = ti / (tierSpecs.length - 1);
      const targetBuf = layerBufs[tier.layer]!;
      const baseTy = oy - Math.round(tier.yOff * s);

      for (let di = 0; di < tier.domes.length; di++) {
        const u = tier.domes[di]!;
        const jx = (hash2d(opts.seed + ti * 31 + di * 13, 17) - 0.5) * 6 * s;
        const jy = (hash2d(opts.seed + ti * 37 + di * 19, 23) - 0.5) * 5 * s;
        const droop = Math.abs(u) * 5 * s;
        const dx = ox + u * tier.span * s + jx;
        const dy = baseTy + droop + jy;
        const drx = tier.rx * s * (0.9 + hash2d(opts.seed + ti * 7 + di, 41) * 0.22);
        const dry = tier.ry * s * (0.9 + hash2d(opts.seed + ti * 11 + di, 47) * 0.2);

        // Subtle dark wood limb peeking under lower/mid outer boughs
        if (!opts.skipTrunk && ti <= 2 && Math.abs(u) > 0.4) {
          targetBuf.drawGnarledBranch(
            ox,
            baseTy + Math.round(7 * s),
            dx,
            dy + Math.round(4 * s),
            Math.max(2, Math.round(3.5 * s)),
            1,
            opts.barkColor ?? '#56331c',
            '#1c100a',
            opts.seed + ti * 19 + di,
            2
          );
        }

        paintConiferBoughDome(
          targetBuf,
          dx,
          dy,
          drx,
          dry,
          tierFrac,
          parsedPal,
          opts.seed + ti * 61 + di * 23,
          parsedSnow
        );
      }
    }

    // 3. Sculpted Pointed Conifer Leader Spire Crown on Top Layer (l2)
    const spireY = oy - Math.round(156 * s);
    paintConiferBoughDome(l2.buf, ox, spireY + Math.round(4 * s), 10 * s, 10 * s, 1.0, parsedPal, opts.seed + 501, parsedSnow);
    l2.buf.stamp(CYPRESS_TUFT_UP[0]!, ox, spireY - Math.round(5 * s), parsedPal.mid);
    l2.buf.stamp(CYPRESS_TUFT_UP[1]!, ox - 1, spireY - Math.round(7 * s), parsedPal.light);
    if (parsedSnow) {
      l2.buf.stamp(OAK_STAMPS_XS[0]!, ox - 1, spireY - Math.round(8 * s), parsedSnow.hi);
    } else {
      l2.buf.stamp(MICRO_LEAF_STAMPS[0]!, ox - 1, spireY - Math.round(9 * s), parsedPal.spec);
    }

    // Crisp notched 1px pixel-art silhouette outlines on each depth tier
    l0.buf.applyOutline(parsedPal.outline);
    l1.buf.applyOutline(parsedPal.outline);
    l2.buf.applyOutline(parsedPal.outline);

    l0.ctx.putImageData(l0.buf.img, 0, 0);
    l1.ctx.putImageData(l1.buf.img, 0, 0);
    l2.ctx.putImageData(l2.buf.img, 0, 0);

    entry = {
      canvas: l2.canvas,
      layers: [l0.canvas, l1.canvas, l2.canvas],
      originX: ox,
      originY: oy,
    };
    setCachedEntry(key, entry);
  }

  if (entry) {
    const baseX = opts.cx - entry.originX;
    const baseY = opts.groundY - entry.originY;
    const reducedMotion = isPixelcoreReducedMotion();
    const sway =
      !reducedMotion && opts.swayX !== undefined && Number.isFinite(opts.swayX)
        ? opts.swayX
        : 0;
    if (entry.layers && entry.layers.length === 3) {
      const wp =
        !reducedMotion && opts.windPhase !== undefined && Number.isFinite(opts.windPhase)
          ? opts.windPhase
          : undefined;
      const dx0 = opts.skipTrunk
        ? (wp !== undefined ? Math.round(Math.sin(wp * 1.05 + opts.seed * 0.6) * 0.5) : Math.round(sway * 0.25))
        : 0;
      const dx1 = wp !== undefined ? Math.round(Math.sin(wp * 1.05 + opts.seed * 0.6 + 0.55) * 1.35) : Math.round(sway * 0.78);
      const dx2 = wp !== undefined ? Math.round(Math.sin(wp * 1.05 + opts.seed * 0.6 + 1.1) * 2.15) : Math.round(sway * 1.25);
      ctx.drawImage(entry.layers[0]!, Math.round(baseX + dx0), Math.round(baseY));
      ctx.drawImage(entry.layers[1]!, Math.round(baseX + dx1), Math.round(baseY));
      ctx.drawImage(entry.layers[2]!, Math.round(baseX + dx2), Math.round(baseY));
    } else {
      ctx.drawImage(entry.canvas, Math.round(baseX + sway), Math.round(baseY));
    }
  }
}

// ============================================================================
// Cached Snow-Laden Winter Conifer / Spruce (Dongdong Town Winter Trees)
// ============================================================================

export function drawCachedWinterConifer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  scale: number,
  seed: number,
  swayX = 0,
  windPhase?: number
): void {
  const safeScale = Number.isFinite(scale) ? Math.max(0.1, Math.min(8, scale)) : 1;
  drawCachedStylizedConifer(ctx, {
    cx,
    groundY,
    scale: safeScale * 0.82,
    seed,
    palette: {
      deep: '#0c2028',
      shadow: '#153440',
      mid: '#23525e',
      light: '#35737d',
      spec: '#6da5ab',
      outline: '#09181f',
    },
    snow: { shadow: '#9ec0de', mid: '#dbeafe', hi: '#ffffff' },
    swayX,
    windPhase,
  });
}

// ============================================================================
// Cached Scalloped Botanical Hedge (Midnight Zoo Park Hedges)
// ============================================================================

export function drawCachedBotanicalHedge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseHex: string,
  seed: number
): void {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    !Number.isFinite(seed) ||
    w <= 0 ||
    h <= 0
  ) {
    return;
  }
  const iw = Math.min(1008, Math.max(20, Math.round(w)));
  const ih = Math.min(1008, Math.max(16, Math.round(h)));
  const key = `hedge2|${iw}x${ih}|${baseHex}|${Math.round(seed)}`;
  let entry = getCachedEntry(key);

  if (!entry && typeof document !== 'undefined') {
    const pad = 8;
    const cw = iw + pad * 2;
    const ch = ih + pad * 2;
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const sctx = canvas.getContext('2d');
    if (!sctx) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    sctx.imageSmoothingEnabled = false;

    let buf: PixelBuffer;
    try {
      buf = new PixelBuffer(sctx, cw, ch);
    } catch {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    const cDeep = hexToRgb(shadeHex(baseHex, -0.42));
    const cSh = hexToRgb(shadeHex(baseHex, -0.2));
    const cMid = hexToRgb(baseHex);
    const cLit = hexToRgb(shadeHex(baseHex, 0.24));
    const cSpec = hexToRgb(shadeHex(baseHex, 0.44));

    buf.fillRect(pad + 2, pad + 8, iw - 4, ih - 8, cDeep);

    const cols = Math.max(4, Math.ceil(iw / 10));
    const rows = Math.max(2, Math.ceil(ih / 9));
    for (let r = rows - 1; r >= 0; r--) {
      for (let c = 0; c <= cols; c++) {
        const fx = pad + (c / cols) * iw + (hash2d(seed + c * 13 + r * 29, 7) - 0.5) * 5;
        const fy = pad + 5 + (r / Math.max(1, rows - 1)) * (ih - 8) + (hash2d(seed + c * 17 + r * 31, 11) - 0.5) * 4;
        const st = OAK_STAMPS_MD[(c + r) % OAK_STAMPS_MD.length]!;
        buf.stamp(st, fx + 1, fy + 2, cDeep);
        buf.stamp(st, fx, fy, r >= rows - 1 ? cSh : cMid);
        if (r <= 1) {
          buf.stamp(OAK_STAMPS_SM[(c + r) % OAK_STAMPS_SM.length]!, fx - 1, fy - 2, r === 0 ? cLit : cMid);
        }
        if (r === 0 && hash2d(c * 11, seed + 37) > 0.3) {
          buf.stamp(OAK_STAMPS_XS[c % OAK_STAMPS_XS.length]!, fx - 2, fy - 4, cSpec);
        }
      }
    }

    for (let i = 0; i < Math.floor(iw / 12); i++) {
      const lx = pad + 6 + Math.floor(hash2d(i * 19, seed + 53) * Math.max(4, iw - 12));
      const ly = pad + 10 + Math.floor(hash2d(i * 23, seed + 59) * Math.max(4, ih - 14));
      buf.stamp(OAK_STAMPS_XS[i % OAK_STAMPS_XS.length]!, lx, ly + 2, cDeep);
      buf.stamp(OAK_STAMPS_XS[(i + 1) % OAK_STAMPS_XS.length]!, lx - 1, ly, i % 3 === 0 ? cLit : cMid);
    }

    buf.applyOutline(hexToRgb('#08151b'));
    sctx.putImageData(buf.img, 0, 0);

    entry = { canvas, originX: pad, originY: pad };
    setCachedEntry(key, entry);
  }

  if (entry) {
    ctx.drawImage(entry.canvas, Math.round(x - entry.originX), Math.round(y - entry.originY));
  }
}

// ============================================================================
// Crisp Layered Bamboo Leaf Fan Spray (Bamboo Fox Shrine)
// ============================================================================

export function drawCrispBambooLeafFan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: 1 | -1,
  sway: number,
  seed: number,
  scale = 1
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(scale) || scale <= 0) return;
  const safeSeed = Number.isFinite(seed) ? seed : 0;
  const safeSway = !isPixelcoreReducedMotion() && Number.isFinite(sway) ? sway : 0;
  const safeScale = Math.max(0.1, Math.min(8, scale));
  const bx = Math.round(x + safeSway);
  const by = Math.round(y);

  // Dark slender bamboo twig
  ctx.fillStyle = '#052e16';
  ctx.fillRect(bx, by, dir * Math.round(9 * safeScale), 2);

  // 4 tapered slender lance-shaped bamboo blades fanning gracefully from the twig
  const blades: readonly { angle: number; len: number; col: string; hi: string }[] = [
    { angle: -0.52, len: 24, col: '#14532d', hi: '#22c55e' },
    { angle: -0.14, len: 30, col: '#166534', hi: '#4ade80' },
    { angle: 0.26, len: 28, col: '#15803d', hi: '#86efac' },
    { angle: 0.68, len: 22, col: '#16a34a', hi: '#bbf7d0' },
  ];

  for (let i = 0; i < blades.length; i++) {
    const b = blades[i]!;
    const jitter = (hash2d(safeSeed + i * 7, 19) - 0.5) * 0.16;
    const ang = b.angle + jitter;
    const len = Math.round(b.len * safeScale);
    const cos = Math.cos(ang) * dir;
    const sin = Math.sin(ang);

    for (let s = 2; s <= len; s += 2) {
      const u = s / len;
      const thick = u < 0.18 ? 2 : u < 0.62 ? 4 : u < 0.85 ? 2 : 1;
      const px0 = Math.round(bx + dir * 6 + cos * s);
      const py0 = Math.round(by + 2 + sin * s + u * u * 5 * safeScale);
      ctx.fillStyle = '#051f14';
      ctx.fillRect(px0 - 1, py0 - 1, thick + 2, thick + 1);
      ctx.fillStyle = b.col;
      ctx.fillRect(px0, py0, thick, thick);
      if (thick >= 2 && u > 0.22 && u < 0.85) {
        ctx.fillStyle = b.hi;
        ctx.fillRect(px0, py0, Math.max(1, thick - 1), 1);
      }
    }
  }
}

// ============================================================================
// Crisp Jagged Distant Pixel Treeline Crown & Shoji Maple Silhouette
// ============================================================================

export function drawDistantNotchedTreeCrown(
  ctx: CanvasRenderingContext2D,
  tx: number,
  topY: number,
  radius: number,
  shCol: string,
  midCol: string,
  hiCol: string,
  seed: number
): void {
  if (!Number.isFinite(tx) || !Number.isFinite(topY) || !Number.isFinite(radius) || radius <= 0) {
    return;
  }
  const safeSeed = Number.isFinite(seed) ? seed : 0;
  const ix = Math.round(tx);
  const iy = Math.round(topY + radius + 2);
  const r = Math.max(5, Math.round(radius));

  const offsets: readonly [number, number, number][] = [
    [-Math.round(r * 0.45), 2, 0],
    [Math.round(r * 0.45), 3, 1],
    [0, -Math.round(r * 0.3), 2],
    [Math.round((hash2d(safeSeed, 5) - 0.5) * r * 0.5), 1, 0],
  ];

  for (const [ox, oy, idx] of offsets) {
    stampDirect(ctx, OAK_STAMPS_MD[idx % OAK_STAMPS_MD.length]!, ix + ox, iy + oy + 2, shCol);
  }
  for (const [ox, oy, idx] of offsets) {
    stampDirect(ctx, OAK_STAMPS_MD[(idx + 1) % OAK_STAMPS_MD.length]!, ix + ox, iy + oy, midCol);
  }
  stampDirect(
    ctx,
    OAK_STAMPS_SM[Math.floor(hash2d(safeSeed, 11) * OAK_STAMPS_SM.length) % OAK_STAMPS_SM.length]!,
    ix - 2,
    iy - Math.round(r * 0.35),
    hiCol
  );
  stampDirect(ctx, OAK_STAMPS_XS[0]!, ix + 2, iy - Math.round(r * 0.22), hiCol);
}

/** Crisp 5-lobe maple silhouette cluster (for translucent shoji paper shadow screens!) */
export function drawShojiMapleLeafSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  colDeep: string,
  colMid: string,
  seed: number
): void {
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(size) || size <= 0) return;
  const safeSeed = Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : 0;
  const count = Math.min(128, Math.max(4, Math.round(size / 4)));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + hash2d(safeSeed + i, 7) * 0.6;
    const d = hash2d(safeSeed + i, 13) * size * 0.72;
    const lx = cx + Math.cos(a) * d;
    const ly = cy + Math.sin(a) * d * 0.72;
    stampDirect(ctx, MAPLE_STAMPS_MD[i % MAPLE_STAMPS_MD.length]!, lx, ly, i % 2 === 0 ? colDeep : colMid);
  }
  stampDirect(ctx, MAPLE_STAMPS_LG[safeSeed % MAPLE_STAMPS_LG.length]!, cx, cy, colDeep);
  stampDirect(ctx, MAPLE_STAMPS_SM[(safeSeed + 1) % MAPLE_STAMPS_SM.length]!, cx + 5, cy - 5, colMid);
}
