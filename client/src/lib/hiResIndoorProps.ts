import { bevelRect, hash2d, px, rect, shadeHex } from './pixelRenderer';
import { loadStoryTheaterSave, type StoryBookId } from './storyTheaterTypes';
import { drawModularSpriteBottom } from './modularHdSprites';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

let cachedStoryCleared: StoryBookId[] = [];
let cachedStoryAtMs = -9999;

/**
 * Invalidates the cached Story Theater wall-plaque completion list so save-slot
 * switches, imports, or resets never bleed plaques from one slot into another.
 */
export function invalidateIndoorPropsStoryCache(): void {
  cachedStoryCleared = [];
  cachedStoryAtMs = -9999;
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('furrytown:save-slot-changed', invalidateIndoorPropsStoryCache);
  window.addEventListener('storage', invalidateIndoorPropsStoryCache);
  window.addEventListener('dongdong:story-theater-changed', invalidateIndoorPropsStoryCache);
}

function getClearedStoryBooksCached(): StoryBookId[] {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - cachedStoryAtMs > 1200) {
    cachedStoryAtMs = now;
    try {
      cachedStoryCleared = loadStoryTheaterSave().clearedBooks;
    } catch {
      cachedStoryCleared = [];
    }
  }
  return cachedStoryCleared;
}

const HIRES_W = 1280;
const HIRES_H = 720;

// 4x4 Bayer ordered-dither matrix for crisp sky & atmosphere transitions
const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const VINYL_SLEEVE_COLS = [
  '#ef4444',
  '#f59e0b',
  '#38bdf8',
  '#22c55e',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
  '#facc15',
] as const;

const CARTRIDGE_COLS = ['#ef4444', '#3b82f6', '#eab308', '#22c55e', '#a855f7', '#f97316'] as const;

const ARCADE_BTN_COLS = ['#22c55e', '#facc15', '#38bdf8', '#f43f5e', '#a855f7', '#fb923c'] as const;

const NOTE_COLS = ['#fef08a', '#fda4af', '#7dd3fc'] as const;

const WALNUT_PARQUET_COLS = ['#3c2415', '#492c19', '#341f12', '#52321d', '#422716'] as const;

const OBSERVATORY_NIGHT_STARS: readonly (readonly [number, number, number])[] = [
  [52, 46, 0.2], [116, 78, 1.4], [178, 36, 2.5], [244, 62, 0.9], [312, 40, 3.1],
  [378, 86, 1.8], [446, 48, 0.5], [516, 30, 2.7], [588, 74, 1.1], [646, 42, 3.8],
  [712, 60, 0.6], [778, 34, 2.1], [846, 82, 1.5], [918, 46, 3.3], [988, 70, 0.8],
  [1054, 38, 2.9], [1124, 84, 1.9], [1192, 44, 2.3], [1246, 76, 0.4], [86, 114, 1.7],
  [210, 108, 2.8], [344, 116, 0.7], [482, 106, 3.5], [618, 112, 1.2], [754, 104, 2.6],
  [892, 114, 0.3], [1024, 108, 2.2], [1158, 116, 3.0], [148, 152, 1.1], [412, 148, 2.4],
  [674, 146, 0.9], [946, 150, 3.4], [1214, 142, 1.6], [286, 158, 2.0], [548, 156, 0.5],
];

const OBSERVATORY_CONSTELLATIONS: readonly (readonly (readonly [number, number])[])[] = [
  // Western Crown Constellation
  [[148, 88], [186, 62], [224, 78], [262, 52], [302, 82], [268, 112]],
  // Zenith Star-Dragon Arc above Telescope Dome Slit
  [[564, 96], [608, 66], [654, 78], [696, 48], [742, 64], [778, 42]],
  // Eastern Celestial Ship / Fox
  [[918, 92], [964, 66], [1012, 84], [1062, 58], [1114, 76], [1072, 114]],
];

const OBSERVATORY_MILKY_WAY_PUFFS: readonly (readonly [number, number, number, number, string])[] = [
  [192, 118, 68, 16, '#4338ca'], [296, 98, 82, 18, '#6366f1'], [414, 82, 92, 20, '#38bdf8'],
  [544, 68, 104, 22, '#818cf8'], [668, 58, 112, 20, '#38bdf8'], [796, 72, 94, 18, '#6366f1'],
  [926, 86, 86, 18, '#4f46e5'], [1048, 104, 76, 16, '#818cf8'],
];

// ---------------------------------------------------------------------------
// Crisp Integer Pixel-Art Primitives (1280x720 Hi-Res Space, Pure fillRect)
// ---------------------------------------------------------------------------

function pRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  alpha = 1
): void {
  if (w <= 0 || h <= 0 || alpha <= 0) return;
  if (alpha < 1) {
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * alpha;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    ctx.globalAlpha = prev;
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  size = 1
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
  ctx.fillStyle = color;
  for (;;) {
    ctx.fillRect(ix0, iy0, size, size);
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

function drawPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  alpha = 1
): void {
  if (rx <= 0 || ry <= 0 || alpha <= 0) return;
  const prev = ctx.globalAlpha;
  if (alpha < 1) ctx.globalAlpha = prev * alpha;
  ctx.fillStyle = color;
  const iry = Math.round(ry);
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  for (let dy = -iry; dy <= iry; dy++) {
    const t = dy / ry;
    const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
    if (span > 0) {
      ctx.fillRect(icx - span, icy + dy, span * 2, 1);
    }
  }
  if (alpha < 1) ctx.globalAlpha = prev;
}

function drawSparkle4(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  outerCol: string,
  coreCol: string,
  alpha = 1
): void {
  const r = Math.max(1, Math.round(radius));
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  pRect(ctx, ix - r, iy, r * 2 + 1, 1, outerCol, alpha * 0.85);
  pRect(ctx, ix, iy - r, 1, r * 2 + 1, outerCol, alpha * 0.85);
  if (r >= 3) {
    pRect(ctx, ix - 1, iy - 1, 3, 3, outerCol, alpha * 0.65);
  }
  pRect(ctx, ix, iy, 1, 1, coreCol, alpha);
}

function drawWoodPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = '#2a1508',
  verticalGrain = true
): void {
  bevelRect(ctx, x, y, w, h, base, outline);
  const hi = shadeHex(base, 0.14);
  const sh = shadeHex(base, -0.15);
  if (verticalGrain) {
    for (let gx = x + 4; gx < x + w - 3; gx += 5) {
      const n = hash2d(gx, y);
      const gy0 = y + 3 + Math.floor(n * 4);
      const gh = Math.max(4, h - 6 - Math.floor(hash2d(gx, y + 7) * 8));
      pRect(ctx, gx, gy0, 1, gh, n > 0.5 ? sh : hi, 0.55);
    }
  } else {
    for (let gy = y + 3; gy < y + h - 3; gy += 4) {
      const n = hash2d(x, gy);
      const gx0 = x + 3 + Math.floor(n * 6);
      const gw = Math.max(6, w - 6 - Math.floor(hash2d(x + 9, gy) * 10));
      pRect(ctx, gx0, gy, gw, 1, n > 0.5 ? sh : hi, 0.55);
    }
  }
}

function drawBrassRivet(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  rect(ctx, x, y, 3, 3, '#451a03');
  rect(ctx, x, y, 2, 2, '#eab308');
  px(ctx, x, y, '#fef9c3');
}

function drawOrnatePlaque(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  opts: {
    frameCol?: string;
    fillCol?: string;
    inlayCol?: string;
    textCol?: string;
    font?: string;
    textOffsetY?: number;
  } = {}
): void {
  const frameCol = opts.frameCol ?? '#7c4d2b';
  const fillCol = opts.fillCol ?? '#fef3c7';
  const inlayCol = opts.inlayCol ?? '#d97706';
  const textCol = opts.textCol ?? '#451a03';
  const font = opts.font ?? 'bold 17px "Microsoft YaHei", sans-serif';
  const textOffsetY = opts.textOffsetY ?? 1;

  // Crisp drop shadow
  pRect(ctx, x + 3, y + 3, w, h, '#1c0f07', 0.28);
  // Outer carved molding
  bevelRect(ctx, x, y, w, h, frameCol, '#3b1e0a');
  // Recessed parchment/plate field
  rect(ctx, x + 3, y + 3, w - 6, h - 6, inlayCol);
  rect(ctx, x + 4, y + 4, w - 8, h - 8, fillCol);
  // Subtle parchment top-left highlight & bottom-right warmth
  rect(ctx, x + 4, y + 4, w - 8, 1, shadeHex(fillCol, 0.35));
  rect(ctx, x + 4, y + h - 5, w - 8, 1, shadeHex(fillCol, -0.14));
  // 4 corner brass rivets
  drawBrassRivet(ctx, x + 5, y + 5);
  drawBrassRivet(ctx, x + w - 8, y + 5);
  drawBrassRivet(ctx, x + 5, y + h - 8);
  drawBrassRivet(ctx, x + w - 8, y + h - 8);

  ctx.save();
  try {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillText(label, Math.round(x + w / 2), Math.round(y + h / 2) + textOffsetY + 1);
  ctx.fillStyle = textCol;
  ctx.fillText(label, Math.round(x + w / 2), Math.round(y + h / 2) + textOffsetY);
  } finally {
    ctx.restore();
  }
}

function drawBraidedMat(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  pRect(ctx, x + 2, y + 3, w, h, '#1c0f07', 0.24);
  // Outer dark cord edge (clipped corners for cozy rounded shape)
  rect(ctx, x + 2, y, w - 4, h, '#3b1e0a');
  rect(ctx, x, y + 2, w, h - 4, '#3b1e0a');
  // Outer warm chestnut braid ring
  rect(ctx, x + 2, y + 2, w - 4, h - 4, '#92400e');
  // Middle honey coir ring
  rect(ctx, x + 6, y + 5, w - 12, h - 10, '#b45309');
  // Inner warm woven center
  rect(ctx, x + 10, y + 8, w - 20, h - 16, '#d97706');
  // Alternating braided stitch pattern along border
  for (let bx = x + 4; bx < x + w - 6; bx += 6) {
    rect(ctx, bx, y + 2, 3, 2, '#f59e0b');
    rect(ctx, bx + 2, y + h - 4, 3, 2, '#78350f');
  }
  for (let by = y + 4; by < y + h - 6; by += 5) {
    rect(ctx, x + 2, by, 2, 3, '#f59e0b');
    rect(ctx, x + w - 4, by, 2, 3, '#78350f');
  }
  // Woven herringbone highlights inside
  for (let bx = x + 12; bx < x + w - 12; bx += 8) {
    rect(ctx, bx, y + 10, 4, 2, '#fde68a');
    if (h >= 24) {
      rect(ctx, bx + 3, y + 14, 4, 2, '#92400e');
    }
  }
}

function drawCarvedOakDoor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  // Wall cast shadow
  pRect(ctx, x + 4, y + 3, w, h, '#1c0f07', 0.25);
  // Heavy outer molded frame with stepped 1px inner chamfer
  bevelRect(ctx, x, y, w, h, '#6b3c1c', '#2a1508');
  rect(ctx, x + 3, y + 3, w - 6, h - 6, '#4a2610');
  rect(ctx, x + 4, y + 4, w - 8, 1, '#a6683c');
  rect(ctx, x + 4, y + 4, 1, h - 8, '#8a5029');
  // Oak door leaf
  const dx = x + 8;
  const dy = y + 8;
  const dw = w - 16;
  const dh = h - 12;
  drawWoodPanel(ctx, dx, dy, dw, dh, '#8b522c', '#2a1508', true);

  // Fine vertical tongue-and-groove plank seams + subtle natural oak woodgrain knots
  const plankCount = 4;
  for (let pi = 1; pi < plankCount; pi++) {
    const seamX = dx + Math.round((dw * pi) / plankCount);
    pRect(ctx, seamX, dy + 2, 1, dh - 4, '#4a2610', 0.65);
    pRect(ctx, seamX + 1, dy + 2, 1, dh - 4, '#b57445', 0.35);
  }
  // Subtle organic woodgrain knot ovals
  drawPixelEllipse(ctx, dx + Math.floor(dw * 0.25), dy + Math.floor(dh * 0.22), 2, 4, '#593318', 0.55);
  drawPixelEllipse(ctx, dx + Math.floor(dw * 0.72), dy + Math.floor(dh * 0.76), 2, 3, '#593318', 0.5);

  // Recessed double-bevel mitered upper & lower oak panels
  const pw = dw - 18;
  const px0 = dx + 9;
  const upperH = Math.floor(dh * 0.36);
  const lowerY = dy + upperH + 22;
  const lowerH = Math.max(24, dh - upperH - 34);

  const panels = [
    { py: dy + 12, ph: upperH },
    { py: lowerY, ph: lowerH },
  ];
  for (const p of panels) {
    // Outer recessed 1px shadow + 1px warm catch-light bevel
    rect(ctx, px0, p.py, pw, p.ph, '#4a2610');
    rect(ctx, px0 + 1, p.py + 1, pw - 1, p.ph - 1, '#b57445');
    // Inner raised wood tablet with fine corner miters
    drawWoodPanel(ctx, px0 + 3, p.py + 3, pw - 6, p.ph - 6, '#754120', '#3d200d', true);
    drawPixelLine(ctx, px0 + 1, p.py + 1, px0 + 4, p.py + 4, '#4a2610', 1);
    drawPixelLine(ctx, px0 + pw - 2, p.py + 1, px0 + pw - 5, p.py + 4, '#4a2610', 1);
    // Tiny carved wooden diamond rosette in center
    const cx = px0 + Math.floor(pw / 2);
    const cy = p.py + Math.floor(p.ph / 2);
    rect(ctx, cx - 4, cy, 9, 1, '#a6683c');
    rect(ctx, cx, cy - 4, 1, 9, '#a6683c');
    rect(ctx, cx - 2, cy - 1, 5, 3, '#8b522c');
    px(ctx, cx, cy, '#4a2610');
  }

  // Hammered wrought-iron strap hinges on left with spear tip & gleaming rivets
  for (const hy of [dy + 22, dy + dh - 34]) {
    rect(ctx, dx - 2, hy, 19, 7, '#18181b');
    rect(ctx, dx - 1, hy + 1, 16, 5, '#3f3f46');
    rect(ctx, dx - 1, hy + 1, 15, 1, '#94a3b8');
    rect(ctx, dx - 1, hy + 5, 15, 1, '#27272a');
    // Tapered spear tip
    rect(ctx, dx + 17, hy + 2, 3, 3, '#18181b');
    px(ctx, dx + 17, hy + 3, '#71717a');
    // Iron rivets
    px(ctx, dx + 3, hy + 3, '#e2e8f0');
    px(ctx, dx + 10, hy + 3, '#e2e8f0');
  }

  // Ornate brass doorknob & keyhole escutcheon plate on right
  const kx = dx + dw - 15;
  const ky = dy + Math.floor(dh * 0.48);
  rect(ctx, kx, ky - 5, 11, 24, '#451a03');
  rect(ctx, kx + 1, ky - 4, 9, 22, '#ca8a04');
  rect(ctx, kx + 2, ky - 3, 7, 20, '#eab308');
  rect(ctx, kx + 2, ky - 3, 7, 1, '#fef08a');
  px(ctx, kx + 5, ky - 2, '#713f12'); // Top plate screw
  px(ctx, kx + 5, ky + 16, '#713f12'); // Bottom plate screw
  // Brass knob sphere
  rect(ctx, kx + 1, ky + 1, 9, 9, '#451a03');
  rect(ctx, kx + 2, ky + 2, 7, 7, '#facc15');
  rect(ctx, kx + 2, ky + 2, 3, 3, '#fef9c3');
  px(ctx, kx + 3, ky + 3, '#ffffff');
  rect(ctx, kx + 6, ky + 6, 3, 3, '#a16207');
  // Tiny dark keyhole below knob
  rect(ctx, kx + 4, ky + 11, 3, 2, '#2a1508');
  rect(ctx, kx + 5, ky + 13, 1, 3, '#2a1508');

  // Heavy oak sill threshold at bottom
  bevelRect(ctx, x - 2, y + h - 6, w + 4, 8, '#7c4d2b', '#2a1508');
  rect(ctx, x, y + h - 4, w, 1, '#b57445');
}

function drawPixelNote(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  beamed: boolean
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (!beamed) {
    // Eighth note with crisp dark outline
    rect(ctx, ix - 1, iy + 5, 7, 6, '#1e1b4b');
    rect(ctx, ix + 4, iy - 5, 4, 14, '#1e1b4b');
    rect(ctx, ix + 7, iy - 5, 5, 5, '#1e1b4b');
    // Bright fill
    rect(ctx, ix, iy + 6, 5, 4, color);
    px(ctx, ix + 1, iy + 7, '#ffffff');
    rect(ctx, ix + 5, iy - 4, 2, 12, color);
    rect(ctx, ix + 7, iy - 4, 4, 3, color);
  } else {
    // Beamed pair of notes with crisp hollow interior between stems
    rect(ctx, ix - 1, iy + 5, 7, 6, '#1e1b4b');
    rect(ctx, ix + 9, iy + 3, 7, 6, '#1e1b4b');
    rect(ctx, ix + 4, iy - 6, 4, 14, '#1e1b4b');
    rect(ctx, ix + 12, iy - 7, 4, 13, '#1e1b4b');
    rect(ctx, ix + 4, iy - 6, 12, 5, '#1e1b4b');
    // Fill noteheads, stems, top beam
    rect(ctx, ix, iy + 6, 5, 4, color);
    rect(ctx, ix + 10, iy + 4, 5, 4, color);
    rect(ctx, ix + 5, iy - 4, 2, 11, color);
    rect(ctx, ix + 13, iy - 6, 2, 11, color);
    rect(ctx, ix + 5, iy - 5, 10, 3, color);
    px(ctx, ix + 1, iy + 7, '#ffffff');
    px(ctx, ix + 11, iy + 5, '#ffffff');
  }
}

/**
 * Plump organic tufted floor pillow with pinched corner ears, corner tassels,
 * multi-band dome lighting, and soft ground contact shadow (pure integer fillRect).
 */
function drawPlushFloorPillow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  base: string,
  outline: string,
  tasselCol: string,
  stitchCol?: string
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const hi = shadeHex(base, 0.22);
  const sh = shadeHex(base, -0.2);
  const deepSh = shadeHex(base, -0.32);

  // Soft floor contact shadow
  drawPixelEllipse(ctx, icx + 2, icy + 6, rx + 4, ry, '#1c0f07', 0.26);

  // Corner tassels tucked at the 4 diagonal corners
  const corners: readonly (readonly [number, number])[] = [
    [-rx + 2, -ry + 4],
    [rx - 2, -ry + 4],
    [-rx + 1, ry - 4],
    [rx - 1, ry - 4],
  ];
  for (const [ox, oy] of corners) {
    rect(ctx, icx + ox - 3, icy + oy - 2, 7, 5, outline);
    rect(ctx, icx + ox - 2, icy + oy - 1, 5, 3, tasselCol);
    px(ctx, icx + ox - 1, icy + oy - 1, '#fef9c3');
  }

  // Pinched organic pillow contour (flared cozy corners + plump center)
  const iry = ry + 2;
  for (let dy = -iry; dy <= iry; dy++) {
    const t = dy / iry;
    const ear = 1 + 0.09 * Math.sin(t * t * Math.PI);
    const span = Math.round(rx * ear * Math.sqrt(Math.max(0, 1 - t * t * 0.9)));
    if (span <= 0) continue;
    ctx.fillStyle = outline;
    ctx.fillRect(icx - span - 2, icy + dy, (span + 2) * 2, 1);
  }
  for (let dy = -ry; dy <= ry; dy++) {
    const t = dy / ry;
    const ear = 1 + 0.09 * Math.sin(t * t * Math.PI);
    const span = Math.round((rx - 1) * ear * Math.sqrt(Math.max(0, 1 - t * t * 0.9)));
    if (span <= 0) continue;
    const col = dy < -ry * 0.34 ? hi : dy > ry * 0.44 ? sh : base;
    ctx.fillStyle = col;
    ctx.fillRect(icx - span, icy + dy, span * 2, 1);
  }

  // Upper sunlit dome luster & radiating tuft fold creases
  drawPixelEllipse(ctx, icx - Math.round(rx * 0.14), icy - Math.round(ry * 0.36), Math.round(rx * 0.46), Math.max(2, Math.round(ry * 0.24)), '#ffffff', 0.36);
  drawPixelLine(ctx, icx - 12, icy - 6, icx - 3, icy - 1, deepSh, 1);
  drawPixelLine(ctx, icx + 12, icy - 6, icx + 3, icy - 1, deepSh, 1);
  drawPixelLine(ctx, icx - 13, icy + 6, icx - 3, icy + 2, deepSh, 1);
  drawPixelLine(ctx, icx + 13, icy + 6, icx + 3, icy + 2, deepSh, 1);

  // Optional decorative embroidery stitch band
  if (stitchCol) {
    for (let sx = icx - Math.round(rx * 0.55); sx <= icx + Math.round(rx * 0.55); sx += 6) {
      pRect(ctx, sx, icy + Math.round(ry * 0.55), 3, 2, stitchCol, 0.85);
    }
  }

  // Center tufted fabric button with specular glint
  rect(ctx, icx - 4, icy - 2, 8, 6, deepSh);
  rect(ctx, icx - 3, icy - 2, 6, 4, tasselCol);
  rect(ctx, icx - 2, icy - 2, 2, 2, '#ffffff');
}

// ===========================================================================
// 1. LIVING ROOM — WALL & UPPER PROPS (1280x720)
// ===========================================================================

export function drawHiResLivingWallProps(ctx: CanvasRenderingContext2D, rawTimeMs: number): void {
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const fxTimeMs = isPixelcoreReducedMotion() ? 0 : timeMs;
  ctx.save();
  try {
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  // -------------------------------------------------------------------------
  // 1A. Left Carved Oak Exit Door (x=64..144, y=152..424)
  // -------------------------------------------------------------------------
  drawOrnatePlaque(ctx, 68, 152, 72, 30, '出门', {
    frameCol: '#7c4d2b',
    fillCol: '#fef3c7',
    inlayCol: '#b45309',
    textCol: '#451a03',
    font: 'bold 17px "Microsoft YaHei", sans-serif',
  });
  drawCarvedOakDoor(ctx, 64, 188, 80, 200);
  drawBraidedMat(ctx, 66, 396, 76, 28);

  // -------------------------------------------------------------------------
  // 1B. Ornate Baroque Gilded Magic Wardrobe Mirror (x=384..464, y=84..180)
  // -------------------------------------------------------------------------
  {
    const mx = 384;
    const my = 84;
    const mw = 80;
    const mh = 96;

    // Soft wall drop shadow
    pRect(ctx, mx + 4, my + 8, mw, mh - 4, '#1c0f07', 0.25);

    if (drawModularSpriteBottom(ctx, 'props', 'prop_dressing_mirror', mx + mw / 2, my + mh + 2, 92, 112)) {
      const sp1 = 0.45 + 0.55 * Math.sin(fxTimeMs / 340);
      if (sp1 > 0.35) drawSparkle4(ctx, mx + 50, my + 58, sp1 > 0.75 ? 4 : 3, '#fde047', '#ffffff', sp1);
    } else {

    // Royal Baroque gilded crown crest at top (x=408..440, y=78..92)
    rect(ctx, mx + 26, my - 4, 28, 14, '#451a03');
    rect(ctx, mx + 28, my - 2, 24, 10, '#ca8a04');
    // Three crown prongs
    rect(ctx, mx + 28, my - 6, 5, 7, '#451a03');
    rect(ctx, mx + 29, my - 5, 3, 6, '#facc15');
    rect(ctx, mx + 37, my - 8, 6, 9, '#451a03');
    rect(ctx, mx + 38, my - 7, 4, 8, '#fef08a');
    rect(ctx, mx + 47, my - 6, 5, 7, '#451a03');
    rect(ctx, mx + 48, my - 5, 3, 6, '#facc15');
    // Ruby jewel in crown center
    rect(ctx, mx + 38, my + 1, 4, 4, '#e11d48');
    px(ctx, mx + 39, my + 1, '#fda4af');
    // Baroque scroll volutes flanking crown
    rect(ctx, mx + 14, my + 2, 12, 6, '#451a03');
    rect(ctx, mx + 15, my + 3, 10, 4, '#eab308');
    rect(ctx, mx + 54, my + 2, 12, 6, '#451a03');
    rect(ctx, mx + 55, my + 3, 10, 4, '#eab308');

    // Main sculpted antique-gold frame
    bevelRect(ctx, mx + 2, my + 6, mw - 4, mh - 8, '#ca8a04', '#451a03');
    rect(ctx, mx + 5, my + 9, mw - 10, mh - 14, '#eab308');
    rect(ctx, mx + 7, my + 11, mw - 14, mh - 18, '#92400e');
    // Top & left gilded highlight ridges
    rect(ctx, mx + 5, my + 9, mw - 10, 2, '#fef08a');
    rect(ctx, mx + 5, my + 9, 2, mh - 16, '#fef08a');
    // Carved corner scroll bosses
    const corners = [
      [mx, my + 4],
      [mx + mw - 10, my + 4],
      [mx, my + mh - 10],
      [mx + mw - 10, my + mh - 10],
    ];
    for (const [cx, cy] of corners) {
      bevelRect(ctx, cx, cy, 10, 10, '#facc15', '#451a03');
      rect(ctx, cx + 2, cy + 2, 4, 4, '#fef9c3');
      px(ctx, cx + 5, cy + 5, '#92400e');
    }

    // Beveled crystalline mirror glass pane (x=394..454, y=98..168)
    const gx = mx + 10;
    const gy = my + 14;
    const gw = mw - 20;
    const gh = mh - 24;
    rect(ctx, gx, gy, gw, gh, '#451a03');
    rect(ctx, gx + 1, gy + 1, gw - 2, gh - 2, '#93c5fd');
    // Smooth vertical crystal gradient bands
    rect(ctx, gx + 2, gy + 2, gw - 4, 18, '#7dd3fc');
    rect(ctx, gx + 2, gy + 20, gw - 4, 22, '#bae6fd');
    rect(ctx, gx + 2, gy + 42, gw - 4, 16, '#e0f2fe');
    rect(ctx, gx + 2, gy + 58, gw - 4, gh - 60, '#c7d2fe');
    // Inner glass bevel highlight & shadow
    rect(ctx, gx + 2, gy + 2, gw - 4, 2, '#ffffff');
    rect(ctx, gx + 2, gy + 2, 2, gh - 4, '#f0f9ff');
    rect(ctx, gx + 2, gy + gh - 3, gw - 4, 1, '#38bdf8');
    rect(ctx, gx + gw - 3, gy + 2, 1, gh - 4, '#38bdf8');

    // Diagonal specular glass sheen streaks
    for (let step = 0; step < 36; step++) {
      const sx1 = gx + 6 + step;
      const sy1 = gy + 42 - step;
      if (sx1 < gx + gw - 4 && sy1 > gy + 2) {
        pRect(ctx, sx1, sy1, 5, 2, '#ffffff', 0.65);
      }
      const sx2 = gx + 22 + step;
      const sy2 = gy + 58 - step;
      if (sx2 < gx + gw - 4 && sy2 > gy + 2 && sy2 < gy + gh - 4) {
        pRect(ctx, sx2, sy2, 2, 2, '#ffffff', 0.45);
      }
    }

    // Twinkling golden magic star sparkles inside the mirror
    const sp1 = 0.45 + 0.55 * Math.sin(fxTimeMs / 340);
    const sp2 = 0.45 + 0.55 * Math.sin(fxTimeMs / 460 + 2.1);
    const sp3 = 0.45 + 0.55 * Math.sin(fxTimeMs / 520 + 4.0);
    if (sp1 > 0.35) drawSparkle4(ctx, gx + 42, gy + 48, sp1 > 0.75 ? 4 : 3, '#fde047', '#ffffff', sp1);
    if (sp2 > 0.4) drawSparkle4(ctx, gx + 16, gy + 20, sp2 > 0.78 ? 3 : 2, '#fef08a', '#ffffff', sp2);
    if (sp3 > 0.45) drawSparkle4(ctx, gx + 38, gy + 16, 2, '#e0f2fe', '#ffffff', sp3);
    }
  }

  // -------------------------------------------------------------------------
  // 1C. Rich Textured Corkboard (x=712..840, y=88..172)
  // -------------------------------------------------------------------------
  {
    const bx = 712;
    const by = 88;
    const bw = 128;
    const bh = 84;

    pRect(ctx, bx + 3, by + 4, bw, bh, '#1c0f07', 0.25);
    // Beveled oak picture frame with brass corner brackets & mitered inner chamfer
    bevelRect(ctx, bx, by, bw, bh, '#7c4d2b', '#2b1608');
    rect(ctx, bx + 4, by + 4, bw - 8, bh - 8, '#593318');
    // Corner miter joint lines
    drawPixelLine(ctx, bx + 1, by + 1, bx + 5, by + 5, '#3b1e0a');
    drawPixelLine(ctx, bx + bw - 2, by + 1, bx + bw - 6, by + 5, '#3b1e0a');
    drawPixelLine(ctx, bx + 1, by + bh - 2, bx + 5, by + bh - 6, '#3b1e0a');
    drawPixelLine(ctx, bx + bw - 2, by + bh - 2, bx + bw - 6, by + bh - 6, '#3b1e0a');
    // Gleaming antique brass L-corner brackets on corkboard frame
    for (const [cx0, cy0, dx0, dy0] of [
      [bx + 1, by + 1, 1, 1],
      [bx + bw - 8, by + 1, -1, 1],
      [bx + 1, by + bh - 8, 1, -1],
      [bx + bw - 8, by + bh - 8, -1, -1],
    ] as const) {
      rect(ctx, cx0, cy0 + (dy0 < 0 ? 5 : 0), 7, 2, '#eab308');
      rect(ctx, cx0 + (dx0 < 0 ? 5 : 0), cy0, 2, 7, '#eab308');
      px(ctx, cx0 + (dx0 < 0 ? 5 : 1), cy0 + (dy0 < 0 ? 5 : 1), '#fef9c3');
    }

    // Speckled natural cork interior (x=718..834, y=94..166)
    const cx = bx + 6;
    const cy = by + 6;
    const cw = bw - 12;
    const ch = bh - 12;
    rect(ctx, cx, cy, cw, ch, '#cfa070');
    rect(ctx, cx, cy, cw, 2, '#9e6f44');
    rect(ctx, cx, cy, 2, ch, '#9e6f44');
    for (let ty = cy + 2; ty < cy + ch - 2; ty += 3) {
      for (let tx = cx + 2; tx < cx + cw - 2; tx += 4) {
        const h = hash2d(tx, ty);
        if (h > 0.72) {
          rect(ctx, tx, ty, 2, 1, '#b58352');
        } else if (h < 0.22) {
          rect(ctx, tx, ty, 2, 1, '#e2b98e');
        }
      }
    }

    // Yellow curled sticky note (top-left)
    pRect(ctx, cx + 7, cy + 7, 28, 28, '#593318', 0.35);
    rect(ctx, cx + 5, cy + 5, 28, 28, '#fef08a');
    rect(ctx, cx + 5, cy + 5, 28, 4, '#fde047');
    // Curled bottom-right corner
    rect(ctx, cx + 27, cy + 27, 6, 6, '#cfa070');
    rect(ctx, cx + 27, cy + 27, 5, 2, '#eab308');
    rect(ctx, cx + 27, cy + 27, 2, 5, '#eab308');
    // Micro pixel text lines
    rect(ctx, cx + 9, cy + 13, 18, 2, '#a16207');
    rect(ctx, cx + 9, cy + 18, 14, 2, '#a16207');
    rect(ctx, cx + 9, cy + 23, 12, 2, '#ca8a04');

    // Sky-blue sticky note (top-center)
    pRect(ctx, cx + 41, cy + 11, 28, 24, '#593318', 0.35);
    rect(ctx, cx + 39, cy + 9, 28, 24, '#bfdbfe');
    rect(ctx, cx + 39, cy + 9, 28, 4, '#93c5fd');
    rect(ctx, cx + 43, cy + 16, 3, 3, '#1d4ed8');
    rect(ctx, cx + 48, cy + 17, 14, 2, '#1e40af');
    rect(ctx, cx + 43, cy + 22, 3, 3, '#1d4ed8');
    rect(ctx, cx + 48, cy + 23, 11, 2, '#1e40af');

    // Miniature hand-drawn town adventure map sketch (bottom-left/center, replacing plain pink note)
    pRect(ctx, cx + 19, cy + 40, 42, 26, '#451a03', 0.38);
    rect(ctx, cx + 17, cy + 38, 42, 26, '#fef3c7');
    rect(ctx, cx + 17, cy + 38, 42, 1, '#ffffff');
    rect(ctx, cx + 17, cy + 63, 42, 1, '#d6c5a3');
    // Curled bottom-left map corner
    rect(ctx, cx + 17, cy + 59, 5, 5, '#cfa070');
    rect(ctx, cx + 17, cy + 59, 4, 2, '#d97706');
    rect(ctx, cx + 20, cy + 59, 2, 4, '#d97706');
    // Hand-drawn pale blue river, green hills, dotted path & crimson X!
    drawPixelLine(ctx, cx + 20, cy + 44, cx + 32, cy + 56, '#38bdf8', 2);
    drawPixelLine(ctx, cx + 32, cy + 56, cx + 44, cy + 59, '#0284c7', 2);
    rect(ctx, cx + 22, cy + 49, 5, 3, '#4ade80');
    rect(ctx, cx + 36, cy + 43, 6, 3, '#22c55e');
    // Dotted trail leading to red treasure X
    for (let di = 0; di < 5; di++) {
      px(ctx, cx + 26 + di * 4, cy + 47 + (di % 2), '#92400e');
    }
    drawPixelLine(ctx, cx + 46, cy + 46, cx + 52, cy + 52, '#dc2626', 1);
    drawPixelLine(ctx, cx + 52, cy + 46, cx + 46, cy + 52, '#dc2626', 1);

    // Pinned mini Polaroid mountain snapshot (top-right)
    const px0 = cx + 74;
    const py0 = cy + 6;
    pRect(ctx, px0 + 2, py0 + 2, 32, 36, '#593318', 0.38);
    rect(ctx, px0, py0, 32, 36, '#ffffff');
    rect(ctx, px0, py0 + 35, 32, 1, '#cbd5e1');
    // Photo window inside Polaroid
    rect(ctx, px0 + 3, py0 + 3, 26, 23, '#7dd3fc');
    rect(ctx, px0 + 3, py0 + 13, 26, 13, '#bae6fd');
    // Tiny warm sun
    rect(ctx, px0 + 22, py0 + 6, 4, 4, '#fef08a');
    // Pixel mountain peak with snow cap
    for (let row = 0; row < 12; row++) {
      const mw = 2 + row * 2;
      rect(ctx, px0 + 14 - Math.floor(mw / 2), py0 + 11 + row, mw, 1, row < 4 ? '#ffffff' : '#475569');
    }
    // Meadow strip & tiny pine tree
    rect(ctx, px0 + 3, py0 + 22, 26, 4, '#22c55e');
    rect(ctx, px0 + 23, py0 + 17, 3, 5, '#15803d');
    // Polaroid caption line
    rect(ctx, px0 + 7, py0 + 30, 18, 2, '#94a3b8');

    // Concert / Railway ticket stub (bottom-right)
    const tx0 = cx + 68;
    const ty0 = cy + 46;
    pRect(ctx, tx0 + 2, ty0 + 2, 36, 16, '#593318', 0.35);
    rect(ctx, tx0, ty0, 36, 16, '#fffbeb');
    rect(ctx, tx0, ty0, 10, 16, '#f43f5e');
    rect(ctx, tx0 + 10, ty0, 1, 16, '#fda4af');
    // Notched sides
    rect(ctx, tx0, ty0 + 6, 2, 4, '#cfa070');
    rect(ctx, tx0 + 34, ty0 + 6, 2, 4, '#cfa070');
    rect(ctx, tx0 + 13, ty0 + 4, 16, 2, '#9f1239');
    rect(ctx, tx0 + 13, ty0 + 9, 12, 2, '#78350f');
    rect(ctx, tx0 + 28, ty0 + 4, 3, 9, '#1e293b');

    // Diagonal red yarn thread connecting yellow note tack to Polaroid tack
    drawPixelLine(ctx, cx + 19, cy + 7, px0 + 16, py0 + 3, '#dc2626', 1);
    drawPixelLine(ctx, cx + 19, cy + 8, cx + 52, cy + 12, '#b91c1c', 1);

    // 3D Sculpted Pushpins with cast needle shadows & crisp specular dot
    const tacks: readonly (readonly [number, number, string, string])[] = [
      [cx + 17, cy + 5, '#ef4444', '#fca5a5'],
      [cx + 51, cy + 9, '#eab308', '#fef08a'],
      [cx + 36, cy + 38, '#ef4444', '#fca5a5'],
      [px0 + 14, py0 + 1, '#ef4444', '#fca5a5'],
      [tx0 + 16, ty0 - 1, '#10b981', '#a7f3d0'],
    ];
    for (const [tx, ty, col, hi] of tacks) {
      pRect(ctx, tx + 2, ty + 3, 4, 4, '#3b1e0a', 0.42);
      rect(ctx, tx, ty, 5, 5, '#1c0f07');
      rect(ctx, tx + 1, ty + 1, 3, 3, col);
      px(ctx, tx + 1, ty + 1, hi);
      px(ctx, tx + 2, ty + 2, '#ffffff');
    }
  }

  // -------------------------------------------------------------------------
  // 1D. Woodgrain Loft Ladder + Dark-Oak Ceiling Loft Hatch (x=876..1028, y=0..402)
  // -------------------------------------------------------------------------
  {
    const lx = 904;
    const rx = 984;
    const ly = 36;
    const lh = 364;

    // 1. Framed dark-oak ceiling loft hatch / trapdoor bezel at y=0..40
    const hx = 876;
    const hw = 152;
    // Soft cast shadow on wallpaper directly under the ceiling hatch frame
    pRect(ctx, hx + 2, 40, hw, 7, '#1c0f07', 0.28);
    pRect(ctx, hx + 6, 47, hw - 8, 4, '#1c0f07', 0.14);
    // Outer dark-oak ceiling trim casing
    bevelRect(ctx, hx, 0, hw, 40, '#4a2511', '#1c0f07');
    drawWoodPanel(ctx, hx + 4, 2, hw - 8, 34, '#5c3118', '#241108', false);
    // Recessed attic hatch cavity & interior loft timber joists
    rect(ctx, hx + 14, 4, hw - 28, 24, '#140904');
    rect(ctx, hx + 16, 6, hw - 32, 20, '#1f0e06');
    // Subtle warm loft skylight glow peeking down through the hatch seam
    pRect(ctx, hx + 20, 8, hw - 40, 12, '#f59e0b', 0.12);
    pRect(ctx, hx + 28, 10, hw - 56, 7, '#fde68a', 0.08);
    // Interior recessed dark-oak trapdoor slat grooves
    for (let jx = hx + 32; jx < hx + hw - 24; jx += 22) {
      rect(ctx, jx, 6, 2, 20, '#2e160a');
      pRect(ctx, jx + 2, 6, 1, 20, '#6b3c1c', 0.35);
    }
    // Beveled lower hatch lip molding (y=28..40)
    drawWoodPanel(ctx, hx + 2, 28, hw - 4, 12, '#6b3c1c', '#241108', false);
    rect(ctx, hx + 4, 29, hw - 8, 2, '#b48050');
    rect(ctx, hx + 4, 37, hw - 8, 2, '#3b1e0a');
    // Twin forged brass hatch hinges mounted cleanly on the bezel (left & right)
    for (const hgx of [hx + 16, hx + hw - 34]) {
      // Hinge drop shadow
      pRect(ctx, hgx + 1, 27, 18, 13, '#1c0f07', 0.3);
      // Upper & lower brass hinge leaves
      bevelRect(ctx, hgx, 24, 18, 14, '#ca8a04', '#451a03');
      rect(ctx, hgx + 2, 26, 14, 2, '#fef08a');
      // Cylindrical hinge barrel knuckle along seam (y=30..33)
      rect(ctx, hgx - 1, 29, 20, 4, '#451a03');
      rect(ctx, hgx, 30, 18, 2, '#facc15');
      rect(ctx, hgx + 2, 30, 5, 1, '#fef9c3');
      rect(ctx, hgx + 11, 30, 5, 1, '#fef9c3');
      // Brass hinge screws
      drawBrassRivet(ctx, hgx + 3, 25);
      drawBrassRivet(ctx, hgx + 12, 25);
      drawBrassRivet(ctx, hgx + 3, 34);
      drawBrassRivet(ctx, hgx + 12, 34);
    }
    // Center brass hatch pull-ring latch
    rect(ctx, hx + 70, 31, 12, 7, '#451a03');
    rect(ctx, hx + 71, 32, 10, 5, '#ca8a04');
    rect(ctx, hx + 73, 33, 6, 3, '#3b1e0a');
    px(ctx, hx + 72, 32, '#fef9c3');

    // 2. Grounded floor contact shadows directly under both ladder feet (y=400)
    drawPixelEllipse(ctx, lx + 10, 401, 15, 4, '#1c0f07', 0.34);
    drawPixelEllipse(ctx, rx + 10, 401, 15, 4, '#1c0f07', 0.34);
    pRect(ctx, lx + 4, 399, rx - lx + 16, 4, '#1c0f07', 0.16);
    drawPixelEllipse(ctx, lx + 8, 400, 10, 2, '#0f0703', 0.48);
    drawPixelEllipse(ctx, rx + 8, 400, 10, 2, '#0f0703', 0.48);

    // 3. Subtle layered wall cast shadow behind rails & ladder span
    pRect(ctx, lx + 14, ly + 4, rx - lx - 10, lh - 4, '#1c0f07', 0.08);
    pRect(ctx, lx + 5, ly + 4, 18, lh - 4, '#1c0f07', 0.26);
    pRect(ctx, rx + 5, ly + 4, 18, lh - 4, '#1c0f07', 0.26);
    pRect(ctx, lx + 9, ly + 6, 16, lh - 6, '#1c0f07', 0.12);
    pRect(ctx, rx + 9, ly + 6, 16, lh - 6, '#1c0f07', 0.12);

    // 4. Rounded shaded oak rungs with wall cast shadows & woodgrain streaks
    for (let ry = 84; ry <= 368; ry += 48) {
      // Soft two-step wall drop shadow below rung
      pRect(ctx, lx + 15, ry + 13, rx - lx - 10, 6, '#1c0f07', 0.24);
      pRect(ctx, lx + 17, ry + 19, rx - lx - 14, 3, '#1c0f07', 0.1);
      // Rung body
      rect(ctx, lx + 12, ry, rx - lx - 8, 14, '#2a1508');
      rect(ctx, lx + 13, ry + 1, rx - lx - 10, 12, '#a47148');
      rect(ctx, lx + 13, ry + 1, rx - lx - 10, 3, '#d4a373');
      rect(ctx, lx + 13, ry + 2, rx - lx - 10, 1, '#e8c49a');
      rect(ctx, lx + 13, ry + 10, rx - lx - 10, 3, '#6b4226');
      // Subtle woodgrain streaks along rung
      pRect(ctx, lx + 24, ry + 6, 22, 1, '#7c4d2b', 0.65);
      pRect(ctx, lx + 54, ry + 8, 18, 1, '#7c4d2b', 0.65);
      pRect(ctx, lx + 34, ry + 4, 14, 1, '#e6be94', 0.45);
    }

    // 5. Left & right beveled oak side rails with rich vertical woodgrain
    for (const railX of [lx, rx]) {
      drawWoodPanel(ctx, railX, ly, 16, lh, '#754626', '#2a1508', true);
      // Crisp sunlit left bevel & deep right shadow bevel
      rect(ctx, railX + 2, ly + 2, 2, lh - 4, '#b07b4f');
      pRect(ctx, railX + 4, ly + 2, 1, lh - 4, '#d4a373', 0.45);
      rect(ctx, railX + 12, ly + 2, 2, lh - 4, '#4a2511');
      // Richer organic vertical woodgrain streaks & subtle knot eyes
      for (let gy = ly + 18; gy < ly + lh - 18; gy += 34) {
        const off = Math.floor(hash2d(railX, gy) * 5);
        pRect(ctx, railX + 5 + off, gy, 1, 20, '#4a2511', 0.55);
        pRect(ctx, railX + 6 + off, gy + 4, 1, 14, '#c48f5a', 0.4);
      }
      // Iron/rubber non-slip ladder foot shoe anchored firmly at y=392..400
      bevelRect(ctx, railX - 1, ly + lh - 8, 18, 8, '#334155', '#0f172a');
      rect(ctx, railX + 1, ly + lh - 7, 14, 2, '#64748b');
      px(ctx, railX + 3, ly + lh - 4, '#cbd5e1');
      px(ctx, railX + 12, ly + lh - 4, '#cbd5e1');
    }

    // 6. Top iron loft mounting brackets hooking solidly into the ceiling hatch lip
    for (const mx of [lx - 1, rx - 1]) {
      bevelRect(ctx, mx, ly - 3, 18, 13, '#475569', '#0f172a');
      rect(ctx, mx + 2, ly - 1, 14, 2, '#94a3b8');
      drawBrassRivet(ctx, mx + 3, ly + 3);
      drawBrassRivet(ctx, mx + 12, ly + 3);
    }

    // 7. Recessed mortise-and-tenon joints & twin oak dowel pegs aligned with every rung
    for (let ry = 84; ry <= 368; ry += 48) {
      for (const railX of [lx, rx]) {
        // Recessed mortise socket shadow + end-grain tenon block
        rect(ctx, railX + 3, ry + 2, 10, 10, '#241108');
        rect(ctx, railX + 4, ry + 3, 8, 8, '#8c5730');
        rect(ctx, railX + 4, ry + 3, 8, 2, '#b58052');
        rect(ctx, railX + 4, ry + 9, 8, 2, '#593118');
        // Raised rounded wooden dowel peg with top-left highlight & bottom micro-shadow
        pRect(ctx, railX + 6, ry + 6, 5, 5, '#1c0f07', 0.45);
        rect(ctx, railX + 5, ry + 4, 6, 6, '#3b1e0a');
        rect(ctx, railX + 6, ry + 5, 4, 4, '#c48f5a');
        px(ctx, railX + 6, ry + 5, '#f5dec0');
        px(ctx, railX + 9, ry + 8, '#6b3c1c');
      }
    }

    // Ornate framed parchment plaque "二楼阁楼" (x=892..1012, y=188..228)
    drawOrnatePlaque(ctx, 892, 188, 120, 40, '二楼阁楼', {
      frameCol: '#7c4d2b',
      fillCol: '#fde68a',
      inlayCol: '#b45309',
      textCol: '#451a03',
      font: 'bold 20px "Microsoft YaHei", sans-serif',
    });
  }

  } finally {
    ctx.restore();
  }
}

// ===========================================================================
// 2. LIVING ROOM — FOREGROUND PROPS & MURAL (1280x720)
// ===========================================================================

export function drawHiResLivingForegroundProps(
  ctx: CanvasRenderingContext2D,
  opts: {
    musicOn: boolean;
    chestUnlocked: boolean;
    timeMs: number;
    customMural: (string | null)[] | null;
    muralSize: number;
  }
): void {
  const { musicOn, chestUnlocked, timeMs: rawTimeMs, customMural, muralSize } = opts;
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const fxTimeMs = isPixelcoreReducedMotion() ? 0 : timeMs;

  ctx.save();
  try {
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  // -------------------------------------------------------------------------
  // 2A. Ornate Carved Gallery Frame + Custom 16x16 Mural (fx=1096, fy=76, 84x84)
  // Always render the gallery frame so players can see & click the hanging painting even before saving a custom mural!
  // -------------------------------------------------------------------------
  {
    const fx = 1096;
    const fy = 76;
    const frameW = 84;
    const frameH = 84;
    const nailX = fx + 42;
    const nailY = fy - 12;

    // Braided V-shaped hanging wire
    for (let step = 0; step < 12; step++) {
      const col = step % 2 === 0 ? '#78350f' : '#b45309';
      rect(ctx, nailX - step * 2 - 2, nailY + step, 2, 2, col);
      rect(ctx, nailX + step * 2 + 1, nailY + step, 2, 2, col);
    }
    // Brass hanging nail with highlight
    rect(ctx, nailX - 3, nailY - 3, 6, 6, '#3b1e0a');
    rect(ctx, nailX - 2, nailY - 2, 4, 4, '#eab308');
    px(ctx, nailX - 1, nailY - 1, '#fef9c3');

    // Crisp wall drop shadow
    pRect(ctx, fx + 4, fy + 4, frameW, frameH, '#1c0f07', 0.28);

    // Sculpted golden-oak gallery molding
    bevelRect(ctx, fx, fy, frameW, frameH, '#a6652c', '#2b1608');
    rect(ctx, fx + 3, fy + 3, frameW - 6, frameH - 6, '#c88743');
    rect(ctx, fx + 5, fy + 5, frameW - 10, frameH - 10, '#6e3d16');
    // Inner gold-leaf fillet
    rect(ctx, fx + 6, fy + 6, frameW - 12, frameH - 12, '#eab308');
    rect(ctx, fx + 6, fy + 6, frameW - 12, 1, '#fef08a');
    rect(ctx, fx + 6, fy + 6, 1, frameH - 12, '#fef08a');
    rect(ctx, fx + 8, fy + 8, frameW - 16, frameH - 16, '#713f12');

    // Carved corner gilded rosettes
    const rosettes = [
      [fx + 2, fy + 2],
      [fx + frameW - 7, fy + 2],
      [fx + 2, fy + frameH - 7],
      [fx + frameW - 7, fy + frameH - 7],
    ];
    for (const [rx0, ry0] of rosettes) {
      rect(ctx, rx0, ry0, 5, 5, '#713f12');
      rect(ctx, rx0 + 1, ry0 + 1, 3, 3, '#facc15');
      px(ctx, rx0 + 1, ry0 + 1, '#fef9c3');
    }

    // Warm museum linen mat (66x66)
    rect(ctx, fx + 9, fy + 9, frameW - 18, frameH - 18, '#faf3e3');
    rect(ctx, fx + 9, fy + 9, frameW - 18, 1, '#d6c5a3');
    rect(ctx, fx + 9, fy + 9, 1, frameH - 18, '#d6c5a3');

    // Crisp 16x16 pixel mural artwork (4x4 native px per cell when muralSize=16)
    const safeSize = Math.max(1, muralSize);
    const cellPx = Math.max(1, Math.floor(64 / safeSize));
    const artSpan = cellPx * safeSize;
    const ax = fx + Math.floor((frameW - artSpan) / 2);
    const ay = fy + Math.floor((frameH - artSpan) / 2);
    rect(ctx, ax, ay, artSpan, artSpan, '#fffaf0');

    if (customMural) {
      for (let idx = 0; idx < customMural.length; idx++) {
        const col = customMural[idx];
        if (!col) continue;
        const colX = ax + (idx % safeSize) * cellPx;
        const colY = ay + Math.floor(idx / safeSize) * cellPx;
        ctx.fillStyle = col;
        ctx.fillRect(colX, colY, cellPx, cellPx);
      }
    } else {
      // Default charming Furry Town twilight meadow miniature painting
      rect(ctx, ax, ay, artSpan, 24, '#7dd3fc');
      rect(ctx, ax, ay + 16, artSpan, 16, '#fde68a');
      rect(ctx, ax + 44, ay + 8, 10, 10, '#fef08a');
      rect(ctx, ax + 46, ay + 10, 6, 6, '#ffffff');
      rect(ctx, ax, ay + 32, artSpan, 14, '#4ade80');
      rect(ctx, ax, ay + 44, artSpan, artSpan - 44, '#15803d');
      // Tiny cozy red-roof cabin silhouette
      rect(ctx, ax + 14, ay + 28, 16, 12, '#fef3c7');
      rect(ctx, ax + 12, ay + 24, 20, 5, '#dc2626');
      rect(ctx, ax + 16, ay + 21, 12, 3, '#ef4444');
      rect(ctx, ax + 20, ay + 33, 5, 7, '#78350f');
      // Tiny blossom dot accents
      rect(ctx, ax + 44, ay + 42, 4, 4, '#f472b6');
      rect(ctx, ax + 52, ay + 48, 4, 4, '#fbbf24');
    }

    // Tiny engraved brass gallery nameplate below frame
    const npx = fx + 26;
    const npy = fy + frameH + 4;
    rect(ctx, npx, npy, 32, 8, '#3b1e0a');
    rect(ctx, npx + 1, npy + 1, 30, 6, '#eab308');
    rect(ctx, npx + 2, npy + 1, 28, 1, '#fef08a');
    px(ctx, npx + 3, npy + 4, '#451a03');
    px(ctx, npx + 28, npy + 4, '#451a03');
    rect(ctx, npx + 7, npy + 3, 18, 2, '#713f12');
  }

  // -------------------------------------------------------------------------
  // 2B. Hi-Fi Vinyl Turntable Cabinet (x=72..200, y=508..636)
  // -------------------------------------------------------------------------
  {
    const cx = 72;
    const cy = 546;

    // Ground shadow beneath mid-century tapered legs
    drawPixelEllipse(ctx, cx + 64, 636, 62, 6, '#1c0f07', 0.25);

    if (drawModularSpriteBottom(ctx, 'props', 'prop_vinyl_player', cx + 64, 638, 132, 134)) {
      if (musicOn) {
        for (let ni = 0; ni < 3; ni++) {
          const phase = ((fxTimeMs * 0.032 + ni * 28) % 80) / 80;
          const nx = cx + 32 + ni * 26 + Math.sin(fxTimeMs / 360 + ni * 2.1) * 10;
          const ny = 516 - phase * 68;
          const alpha = phase < 0.15 ? phase / 0.15 : phase > 0.78 ? (1 - phase) / 0.22 : 1;
          ctx.save();
          try {
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          drawPixelNote(ctx, nx, ny, NOTE_COLS[ni % NOTE_COLS.length], ni === 1);
          } finally {
            ctx.restore();
          }
        }
      }
    } else {
    // 4 tapered walnut legs with gleaming brass ferrule feet
    const legXs = [cx + 8, cx + 22, cx + 100, cx + 114];
    for (let i = 0; i < legXs.length; i++) {
      const lx0 = legXs[i];
      const back = i === 1 || i === 2;
      rect(ctx, lx0, 620, 6, 14, back ? '#3b1e0a' : '#593318');
      rect(ctx, lx0 + 1, 620, 3, 10, back ? '#593318' : '#7c4d2b');
      rect(ctx, lx0 + 1, 630, 4, 4, '#eab308');
      px(ctx, lx0 + 1, 631, '#fef08a');
    }

    // Main mid-century walnut console cabinet body with fine 1px brass corner brackets
    drawWoodPanel(ctx, cx, cy, 128, 78, '#7c4d2b', '#2b1608', false);
    // Recessed decorative chamfer border around cabinet front
    rect(ctx, cx + 3, cy + 9, 122, 1, '#593318');
    rect(ctx, cx + 3, cy + 73, 122, 1, '#a46a3f');
    // Overhanging beveled walnut top slab
    bevelRect(ctx, cx - 2, cy - 2, 132, 10, '#9a5f32', '#2b1608');
    rect(ctx, cx, cy, 128, 1, '#d49d6a');
    // Sculpted brass corner L-brackets with rivets on all 4 console corners!
    for (const [bx0, by0, right, bot] of [
      [cx + 1, cy + 8, false, false],
      [cx + 119, cy + 8, true, false],
      [cx + 1, cy + 68, false, true],
      [cx + 119, cy + 68, true, true],
    ] as const) {
      rect(ctx, bx0, by0 + (bot ? 6 : 0), 8, 3, '#451a03');
      rect(ctx, bx0 + (right ? 5 : 0), by0, 3, 9, '#451a03');
      rect(ctx, bx0 + 1, by0 + (bot ? 7 : 1), 6, 1, '#eab308');
      rect(ctx, bx0 + (right ? 6 : 1), by0 + 1, 1, 7, '#eab308');
      px(ctx, bx0 + (right ? 6 : 1), by0 + (bot ? 7 : 1), '#fef9c3');
    }

    // Left & right built-in woven speaker grilles with fine brass trim bezel
    for (const sx of [cx + 6, cx + 104]) {
      rect(ctx, sx - 1, cy + 19, 20, 52, '#ca8a04');
      bevelRect(ctx, sx, cy + 20, 18, 50, '#3b2416', '#1c0f07');
      for (let gy = cy + 23; gy < cy + 68; gy += 3) {
        for (let gx = sx + 3; gx < sx + 16; gx += 3) {
          px(ctx, gx, gy, (gx + gy) % 2 === 0 ? '#c49b6c' : '#6b4c32');
          if ((gx + gy) % 6 === 0) px(ctx, gx + 1, gy + 1, '#e2c091');
        }
      }
      // Subtle brass speaker trim badge
      rect(ctx, sx + 5, cy + 62, 8, 3, '#451a03');
      rect(ctx, sx + 6, cy + 63, 6, 1, '#facc15');
    }

    // Upper fascia bar with animated green/amber VU meters & rotary knobs
    rect(ctx, cx + 26, cy + 10, 76, 12, '#18181b');
    rect(ctx, cx + 27, cy + 11, 74, 10, '#27272a');
    // Dual glowing VU meters
    for (let m = 0; m < 2; m++) {
      const mvx = cx + 30 + m * 24;
      rect(ctx, mvx, cy + 12, 20, 8, '#09090b');
      const level = musicOn
        ? 3 + Math.floor((0.5 + 0.5 * Math.sin(fxTimeMs / 130 + m * 1.9)) * 13)
        : 2;
      for (let seg = 0; seg < 16; seg += 2) {
        const lit = seg < level;
        const col = seg >= 12 ? '#f43f5e' : seg >= 8 ? '#f59e0b' : '#22c55e';
        rect(ctx, mvx + 2 + seg, cy + 14, 1, 4, lit ? col : '#1f2937');
      }
    }
    // Silver rotary volume/tone knobs
    for (const kx of [cx + 80, cx + 90]) {
      rect(ctx, kx, cy + 13, 6, 6, '#09090b');
      rect(ctx, kx + 1, cy + 14, 4, 4, '#cbd5e1');
      px(ctx, kx + 1, cy + 14, '#ffffff');
    }

    // Lower record cubby filled with colorful angled vinyl album sleeves
    bevelRect(ctx, cx + 26, cy + 24, 76, 46, '#2b1608', '#1c0f07');
    rect(ctx, cx + 28, cy + 26, 72, 42, '#3d2010');
    for (let i = 0; i < 7; i++) {
      const sx = cx + 31 + i * 8;
      const col = VINYL_SLEEVE_COLS[i % VINYL_SLEEVE_COLS.length];
      rect(ctx, sx, cy + 30, 6, 36, '#1c0f07');
      rect(ctx, sx + 1, cy + 31, 4, 34, col);
      rect(ctx, sx + 1, cy + 31, 1, 34, shadeHex(col, 0.25));
      rect(ctx, sx + 2, cy + 36, 2, 7, '#ffffff');
    }
    // One leaning vinyl sleeve on the right side of the cubby
    const leanCol = VINYL_SLEEVE_COLS[7];
    for (let step = 0; step < 30; step++) {
      const lx0 = cx + 88 + Math.floor(step * 0.22);
      const ly0 = cy + 35 + step;
      rect(ctx, lx0, ly0, 5, 2, '#1c0f07');
      rect(ctx, lx0 + 1, ly0, 3, 2, leanCol);
    }

    // Upper Hi-Fi Record Deck (x=80..192, y=508..546)
    const dx = 80;
    const dy = 510;
    // Open hinged acrylic dust cover silhouette behind plinth
    pRect(ctx, dx + 2, dy - 10, 108, 12, '#e0f2fe', 0.22);
    pRect(ctx, dx + 2, dy - 10, 108, 2, '#ffffff', 0.45);
    // Warm walnut plinth base
    bevelRect(ctx, dx, dy, 112, 36, '#d97706', '#3b1e0a');
    rect(ctx, dx + 4, dy + 4, 104, 28, '#e2e8f0');
    rect(ctx, dx + 4, dy + 4, 104, 2, '#ffffff');
    rect(ctx, dx + 4, dy + 30, 104, 2, '#94a3b8');

    // Spinning grooved black vinyl LP record on metallic platter
    const pcx = dx + 42;
    const pcy = dy + 18;
    drawPixelEllipse(ctx, pcx, pcy + 2, 28, 12, '#64748b');
    drawPixelEllipse(ctx, pcx, pcy, 27, 11, '#09090b');
    drawPixelEllipse(ctx, pcx, pcy, 24, 9, '#18181b');
    drawPixelEllipse(ctx, pcx, pcy, 20, 7, '#27272a');
    drawPixelEllipse(ctx, pcx, pcy, 16, 6, '#18181b');
    // Animated rotating specular vinyl glint
    const spinAngle = musicOn ? fxTimeMs * 0.006 : 0.7;
    const gx1 = pcx + Math.cos(spinAngle) * 18;
    const gy1 = pcy + Math.sin(spinAngle) * 6.5;
    const gx2 = pcx - Math.cos(spinAngle) * 18;
    const gy2 = pcy - Math.sin(spinAngle) * 6.5;
    pRect(ctx, gx1 - 2, gy1 - 1, 5, 2, '#e2e8f0', 0.72);
    pRect(ctx, gx2 - 1, gy2 - 1, 4, 2, '#94a3b8', 0.55);
    // Crimson center LP label & spindle
    drawPixelEllipse(ctx, pcx, pcy, 9, 4, '#e11d48');
    drawPixelEllipse(ctx, pcx - 1, pcy - 1, 5, 2, '#fb7185');
    rect(ctx, pcx - 1, pcy - 1, 2, 2, '#ffffff');

    // Curved metallic S-shaped tonearm resting on the vinyl groove
    const gimbX = dx + 88;
    const gimbY = dy + 12;
    rect(ctx, gimbX - 5, gimbY - 4, 11, 10, '#334155');
    rect(ctx, gimbX - 4, gimbY - 3, 9, 8, '#cbd5e1');
    rect(ctx, gimbX - 2, gimbY - 1, 4, 4, '#64748b');
    const armBob = musicOn ? Math.round(Math.sin(fxTimeMs / 220) * 0.6) : 0;
    // S-curve segments from gimbal down-left to stylus headshell
    drawPixelLine(ctx, gimbX, gimbY + 1, gimbX - 10, gimbY + 9, '#475569', 3);
    drawPixelLine(ctx, gimbX, gimbY, gimbX - 10, gimbY + 8, '#f8fafc', 1);
    drawPixelLine(ctx, gimbX - 10, gimbY + 8, pcx + 16, pcy + 4 + armBob, '#475569', 3);
    drawPixelLine(ctx, gimbX - 10, gimbY + 7, pcx + 16, pcy + 3 + armBob, '#e2e8f0', 1);
    // Headshell & ruby cartridge
    rect(ctx, pcx + 12, pcy + 2 + armBob, 7, 4, '#18181b');
    px(ctx, pcx + 13, pcy + 4 + armBob, '#f43f5e');

    // Pitch slider & power LED on right edge of deck
    rect(ctx, dx + 98, dy + 10, 4, 16, '#334155');
    rect(ctx, dx + 97, dy + 16, 6, 3, '#f8fafc');
    rect(ctx, dx + 98, dy + 28, 4, 3, musicOn ? '#22c55e' : '#ef4444');
    if (musicOn) px(ctx, dx + 99, dy + 28, '#bbf7d0');

    // Animated floating crisp pixel musical notes when musicOn === true
    if (musicOn) {
      for (let ni = 0; ni < 3; ni++) {
        const phase = ((fxTimeMs * 0.032 + ni * 28) % 80) / 80;
        const nx = dx + 24 + ni * 26 + Math.sin(fxTimeMs / 360 + ni * 2.1) * 10;
        const ny = dy - 10 - phase * 68;
        const alpha = phase < 0.15 ? phase / 0.15 : phase > 0.78 ? (1 - phase) / 0.22 : 1;
        ctx.save();
        try {
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        drawPixelNote(ctx, nx, ny, NOTE_COLS[ni % NOTE_COLS.length], ni === 1);
        } finally {
          ctx.restore();
        }
      }
    }
    }
  }

  // -------------------------------------------------------------------------
  // 2C. Ornate Iron-Bound Rune Dungeon Trapdoor (x=264..376, y=564..640)
  // -------------------------------------------------------------------------
  {
    const tx = 264;
    const ty = 564;
    const runePulse = 0.55 + 0.45 * Math.sin(fxTimeMs / 420);

    // Subtle layered abyssal aura bleeding onto floor planks (pure stepped pixel layers)
    pRect(ctx, tx, ty, 112, 76, '#7c3aed', 0.18 + runePulse * 0.16);
    pRect(ctx, tx + 4, ty + 4, 104, 68, '#22d3ee', 0.14 + runePulse * 0.14);

    // Recessed carved stone hatch surround (x=270..370, y=570..634)
    bevelRect(ctx, tx + 6, ty + 6, 100, 64, '#334155', '#0f172a');
    // Chiseled stone block seams around the rim
    for (let sx = tx + 22; sx < tx + 94; sx += 20) {
      rect(ctx, sx, ty + 7, 2, 8, '#1e293b');
      rect(ctx, sx, ty + 61, 2, 8, '#1e293b');
    }
    rect(ctx, tx + 7, ty + 36, 8, 2, '#1e293b');
    rect(ctx, tx + 97, ty + 36, 8, 2, '#1e293b');

    // Glowing arcane corner glyphs carved into the stone rim
    const glyphAlpha = 0.55 + runePulse * 0.45;
    const glyphs: readonly (readonly [number, number, string])[] = [
      [tx + 10, ty + 10, '#38bdf8'],
      [tx + 96, ty + 10, '#38bdf8'],
      [tx + 10, ty + 60, '#c084fc'],
      [tx + 96, ty + 60, '#c084fc'],
    ];
    for (const [gx, gy, col] of glyphs) {
      pRect(ctx, gx, gy, 6, 6, col, glyphAlpha * 0.35);
      pRect(ctx, gx + 1, gy + 1, 4, 4, col, glyphAlpha);
      pRect(ctx, gx + 2, gy + 2, 2, 2, '#ffffff', glyphAlpha * 0.9);
    }

    // Deep abyssal hatch pit & heavy riveted obsidian-iron double trapdoors
    rect(ctx, tx + 14, ty + 14, 84, 48, '#050816');
    bevelRect(ctx, tx + 16, ty + 16, 38, 44, '#1e1b4b', '#090d1f');
    bevelRect(ctx, tx + 58, ty + 16, 38, 44, '#1e1b4b', '#090d1f');

    // Forged horizontal iron strap hinges & rivets on both doors
    for (const hy of [ty + 22, ty + 48]) {
      // Left strap
      rect(ctx, tx + 16, hy, 22, 6, '#0f172a');
      rect(ctx, tx + 17, hy + 1, 20, 4, '#475569');
      rect(ctx, tx + 17, hy + 1, 20, 1, '#94a3b8');
      px(ctx, tx + 21, hy + 2, '#e2e8f0');
      px(ctx, tx + 32, hy + 2, '#e2e8f0');
      // Right strap
      rect(ctx, tx + 74, hy, 22, 6, '#0f172a');
      rect(ctx, tx + 75, hy + 1, 20, 4, '#475569');
      rect(ctx, tx + 75, hy + 1, 20, 1, '#94a3b8');
      px(ctx, tx + 79, hy + 2, '#e2e8f0');
      px(ctx, tx + 90, hy + 2, '#e2e8f0');
    }

    // Pulsing cyan/violet abyssal energy leaking through center seam & inner cracks
    pRect(ctx, tx + 54, ty + 14, 4, 48, '#22d3ee', 0.65 + runePulse * 0.35);
    pRect(ctx, tx + 55, ty + 14, 2, 48, '#e0f2fe', 0.55 + runePulse * 0.4);
    pRect(ctx, tx + 16, ty + 37, 80, 3, '#a855f7', 0.45 + runePulse * 0.45);
    pRect(ctx, tx + 16, ty + 38, 80, 1, '#e9d5ff', 0.45 + runePulse * 0.35);

    // Heavy iron pull rings on left & right leaves
    for (const rx0 of [tx + 41, tx + 62]) {
      rect(ctx, rx0, ty + 31, 9, 9, '#090d1f');
      rect(ctx, rx0 + 1, ty + 32, 7, 7, '#94a3b8');
      rect(ctx, rx0 + 3, ty + 34, 3, 3, '#1e1b4b');
      rect(ctx, rx0 + 2, ty + 32, 5, 1, '#f8fafc');
    }

    // Tiny rising abyssal spark motes
    for (let si = 0; si < 3; si++) {
      const lift = ((fxTimeMs * 0.024 + si * 19) % 36);
      const sx = tx + 52 + si * 3 + Math.sin(fxTimeMs / 280 + si * 2) * 5;
      const sy = ty + 48 - lift;
      pRect(ctx, sx, sy, 2, 2, si % 2 === 0 ? '#67e8f9' : '#d8b4fe', 1 - lift / 38);
    }

    // Carved "地牢" emblem badge at bottom center of hatch
    rect(ctx, tx + 34, ty + 46, 44, 18, '#090d1f');
    rect(ctx, tx + 35, ty + 47, 42, 16, '#1e1b4b');
    pRect(ctx, tx + 35, ty + 47, 42, 1, '#38bdf8', 0.75);
    ctx.save();
    try {
    ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.fillText('地牢', tx + 56, ty + 57);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText('地牢', tx + 56, ty + 56);
    } finally {
      ctx.restore();
    }
  }

  // -------------------------------------------------------------------------
  // 2D. RPG Curved-Lid Mystery Treasure Chest (x=884..976, y=556..624)
  // -------------------------------------------------------------------------
  {
    const cx = 884;
    const cy = 556;
    const strapBase = chestUnlocked ? '#eab308' : '#475569';
    const strapHi = chestUnlocked ? '#fef08a' : '#94a3b8';
    const strapOutline = chestUnlocked ? '#451a03' : '#0f172a';

    // Ground shadow
    drawPixelEllipse(ctx, cx + 46, cy + 66, 44, 6, '#1c0f07', 0.28);

    if (
      drawModularSpriteBottom(
        ctx,
        'props',
        chestUnlocked ? 'prop_chest_open' : 'prop_chest_closed',
        cx + 46,
        cy + 68,
        104,
        92
      )
    ) {
      if (chestUnlocked) {
        const spA = 0.5 + 0.5 * Math.sin(fxTimeMs / 280);
        const spB = 0.5 + 0.5 * Math.sin(fxTimeMs / 340 + 2.1);
        drawSparkle4(ctx, cx + 34, cy + 6, spA > 0.7 ? 4 : 3, '#fde047', '#ffffff', spA);
        drawSparkle4(ctx, cx + 60, cy + 4, spB > 0.7 ? 4 : 3, '#6ee7b7', '#ffffff', spB);
      }
    } else {
    // Lower oak chest body (y=586..622) — individually beveled horizontal oak planks with grain!
    rect(ctx, cx + 4, cy + 30, 84, 36, '#2b1608');
    const plankCols = ['#925027', '#834520', '#753d1b'] as const;
    for (let pi = 0; pi < 3; pi++) {
      const py0 = cy + 31 + pi * 11;
      rect(ctx, cx + 5, py0, 82, 10, plankCols[pi]);
      rect(ctx, cx + 5, py0, 82, 1, shadeHex(plankCols[pi], 0.24));
      rect(ctx, cx + 5, py0 + 9, 82, 1, '#3b1c0a');
      // Subtle woodgrain fiber streaks across each oak plank
      pRect(ctx, cx + 26 + pi * 7, py0 + 4, 24, 1, '#5c2e14', 0.55);
      pRect(ctx, cx + 38 - pi * 5, py0 + 7, 18, 1, '#b56c3b', 0.45);
    }

    // Forged side carry rings
    rect(ctx, cx, cy + 41, 5, 13, '#0f172a');
    rect(ctx, cx + 1, cy + 42, 3, 11, '#64748b');
    rect(ctx, cx + 2, cy + 44, 2, 7, '#2b1608');
    rect(ctx, cx + 87, cy + 41, 5, 13, '#0f172a');
    rect(ctx, cx + 88, cy + 42, 3, 11, '#64748b');
    rect(ctx, cx + 88, cy + 44, 2, 7, '#2b1608');

    // Hammered vertical corner & inner reinforcement iron/gold straps with raised rivets!
    for (const sx of [cx + 4, cx + 18, cx + 66, cx + 80]) {
      rect(ctx, sx, cy + 30, 8, 36, strapOutline);
      rect(ctx, sx + 1, cy + 31, 6, 34, strapBase);
      rect(ctx, sx + 1, cy + 31, 1, 34, strapHi);
      rect(ctx, sx + 6, cy + 31, 1, 34, shadeHex(strapBase, -0.3));
      // Raised rounded rivets along iron band
      for (const ry of [cy + 35, cy + 46, cy + 58]) {
        rect(ctx, sx + 3, ry, 2, 2, strapOutline);
        px(ctx, sx + 3, ry, strapHi);
        px(ctx, sx + 4, ry, '#ffffff');
      }
    }
    // Lower iron base corner brackets
    rect(ctx, cx + 4, cy + 62, 84, 4, strapOutline);
    rect(ctx, cx + 5, cy + 63, 82, 2, strapBase);
    rect(ctx, cx + 5, cy + 63, 82, 1, strapHi);

    // If unlocked, chest lid pops open revealing sparkling gold coins, ruby & emerald!
    const lidLift = chestUnlocked ? -10 : 0;
    if (chestUnlocked) {
      // Dark open interior cavity
      rect(ctx, cx + 8, cy + 20, 76, 14, '#1c0f07');
      // Warm treasure radiance inside cavity
      pRect(ctx, cx + 10, cy + 16, 72, 16, '#facc15', 0.25);
      // Heaped sparkling gold coins
      const coins: readonly (readonly [number, number])[] = [
        [14, 26], [22, 24], [30, 22], [38, 25], [46, 21],
        [54, 24], [62, 23], [70, 26], [26, 27], [42, 27], [58, 27],
      ];
      for (const [ox, oy] of coins) {
        rect(ctx, cx + ox, cy + oy, 8, 5, '#b45309');
        rect(ctx, cx + ox + 1, cy + oy, 6, 4, '#facc15');
        rect(ctx, cx + ox + 2, cy + oy, 3, 2, '#fef9c3');
      }
      // Faceted gleaming crimson ruby (left-center)
      rect(ctx, cx + 28, cy + 19, 9, 9, '#881337');
      rect(ctx, cx + 29, cy + 20, 7, 7, '#f43f5e');
      rect(ctx, cx + 30, cy + 21, 3, 3, '#fda4af');
      px(ctx, cx + 30, cy + 21, '#ffffff');
      // Faceted gleaming emerald (right-center)
      rect(ctx, cx + 54, cy + 19, 9, 9, '#064e3b');
      rect(ctx, cx + 55, cy + 20, 7, 7, '#10b981');
      rect(ctx, cx + 56, cy + 21, 3, 3, '#6ee7b7');
      px(ctx, cx + 56, cy + 21, '#ffffff');
    }

    // Sculpted Arched Curved Oak Lid
    const ly = cy + 6 + lidLift;
    // Stepped arched silhouette narrowing at top
    rect(ctx, cx + 8, ly, 76, 4, '#2b1608');
    rect(ctx, cx + 4, ly + 4, 84, 22, '#2b1608');
    // Curved oak staves from bright top highlight to shaded front lip
    rect(ctx, cx + 10, ly + 2, 72, 4, '#c97d42');
    rect(ctx, cx + 6, ly + 6, 80, 6, '#a66033');
    rect(ctx, cx + 6, ly + 12, 80, 7, '#8b4c24');
    rect(ctx, cx + 6, ly + 19, 80, 5, '#6b3818');
    // Top stave specular streak & seam lines
    rect(ctx, cx + 14, ly + 3, 64, 2, '#e2a36b');
    rect(ctx, cx + 6, ly + 11, 80, 1, '#4a2410');
    rect(ctx, cx + 6, ly + 18, 80, 1, '#4a2410');

    // Curved forged iron/gold straps wrapping over the arched lid
    for (const sx of [cx + 4, cx + 18, cx + 66, cx + 80]) {
      const insetTop = sx === cx + 4 || sx === cx + 80 ? 4 : 0;
      rect(ctx, sx, ly + insetTop, 8, 26 - insetTop, strapOutline);
      rect(ctx, sx + 1, ly + insetTop + 1, 6, 24 - insetTop, strapBase);
      rect(ctx, sx + 2, ly + insetTop + 2, 4, 4, strapHi);
      px(ctx, sx + 3, ly + 14, strapHi);
    }

    // Ornate heraldic golden lockplate clasp centered on front with corner rivets & beveled filigree!
    const kx = cx + 35;
    const ky = cy + 23;
    // Heraldic shield silhouette
    rect(ctx, kx, ky, 22, 17, '#451a03');
    rect(ctx, kx + 2, ky + 17, 18, 4, '#451a03');
    rect(ctx, kx + 5, ky + 21, 12, 2, '#451a03');
    rect(ctx, kx + 1, ky + 1, 20, 15, '#ca8a04');
    rect(ctx, kx + 3, ky + 16, 16, 4, '#ca8a04');
    rect(ctx, kx + 2, ky + 2, 18, 14, '#facc15');
    rect(ctx, kx + 4, ky + 16, 14, 3, '#eab308');
    rect(ctx, kx + 3, ky + 2, 16, 1, '#fef9c3');
    // 4 tiny corner rivets on lockplate
    px(ctx, kx + 3, ky + 3, '#713f12');
    px(ctx, kx + 18, ky + 3, '#713f12');
    px(ctx, kx + 4, ky + 14, '#713f12');
    px(ctx, kx + 17, ky + 14, '#713f12');
    if (chestUnlocked) {
      // Glowing emerald lock jewel
      rect(ctx, kx + 7, ky + 6, 8, 8, '#065f46');
      rect(ctx, kx + 8, ky + 7, 6, 6, '#34d399');
      rect(ctx, kx + 9, ky + 7, 2, 2, '#d1fae5');
      px(ctx, kx + 9, ky + 7, '#ffffff');
      // Animated golden sparkles rising from open treasure
      const spA = 0.5 + 0.5 * Math.sin(fxTimeMs / 280);
      const spB = 0.5 + 0.5 * Math.sin(fxTimeMs / 340 + 2.1);
      drawSparkle4(ctx, cx + 34, cy + 6, spA > 0.7 ? 4 : 3, '#fde047', '#ffffff', spA);
      drawSparkle4(ctx, cx + 60, cy + 4, spB > 0.7 ? 4 : 3, '#6ee7b7', '#ffffff', spB);
    } else {
      // Classic dark recessed keyhole with metallic glint
      rect(ctx, kx + 8, ky + 6, 6, 5, '#451a03');
      rect(ctx, kx + 9, ky + 11, 4, 5, '#451a03');
      px(ctx, kx + 9, ky + 7, '#78350f');
    }
    }
  }

  // -------------------------------------------------------------------------
  // 2E. Celestial Observatory & Exhibition Gallery Doorway Mat (x=1092..1208, y=588..672)
  // -------------------------------------------------------------------------
  {
    const mx = 1092;
    const my = 588;
    const mw = 116;
    const mh = 84;

    pRect(ctx, mx + 3, my + 4, mw, mh, '#0b0a1f', 0.32);
    // Tiny woven golden fringe tassels on left & right edges
    for (let fy = my + 6; fy < my + mh - 6; fy += 6) {
      rect(ctx, mx - 4, fy, 4, 3, '#fde047');
      rect(ctx, mx + mw, fy, 4, 3, '#fde047');
    }
    // Outer midnight-velvet border & royal indigo field
    bevelRect(ctx, mx, my, mw, mh, '#312e81', '#0f0e29');
    rect(ctx, mx + 4, my + 4, mw - 8, mh - 8, '#1e1b4b');

    // Braided burnished-gold border trim all around perimeter
    for (let bx = mx + 6; bx < mx + mw - 10; bx += 8) {
      rect(ctx, bx, my + 5, 5, 3, '#eab308');
      rect(ctx, bx + 3, my + 5, 2, 3, '#fef08a');
      rect(ctx, bx, my + mh - 8, 5, 3, '#eab308');
      rect(ctx, bx + 3, my + mh - 8, 2, 3, '#fef08a');
    }
    for (let by = my + 8; by < my + mh - 12; by += 8) {
      rect(ctx, mx + 5, by, 3, 5, '#eab308');
      rect(ctx, mx + mw - 8, by, 3, 5, '#eab308');
    }

    // Inner starry velvet field with subtle gold thread weave
    rect(ctx, mx + 10, my + 10, mw - 20, mh - 20, '#17153b');
    for (let wy = my + 12; wy < my + mh - 12; wy += 6) {
      for (let wx = mx + 12; wx < mx + mw - 14; wx += 10) {
        const shift = ((wy - my) % 12 === 0) ? 0 : 5;
        pRect(ctx, wx + shift, wy, 4, 2, '#4338ca', 0.45);
      }
    }

    // 4 delicate golden embroidered star corners
    const starCorners: readonly (readonly [number, number])[] = [
      [mx + 16, my + 16],
      [mx + mw - 16, my + 16],
      [mx + 16, my + mh - 16],
      [mx + mw - 16, my + mh - 16],
    ];
    for (const [sx0, sy0] of starCorners) {
      drawSparkle4(ctx, sx0, sy0, 3, '#eab308', '#fef9c3', 0.95);
    }

    // Crisp centered "展馆 →" lettering
    ctx.save();
    try {
    ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#09071a';
    ctx.fillText('展馆 →', mx + mw / 2 + 1, my + mh / 2 + 2);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('展馆 →', mx + mw / 2, my + mh / 2);
    } finally {
      ctx.restore();
    }
  }

  } finally {
    ctx.restore();
  }
}

// ===========================================================================
// 3. LOFT ROOM — FULL HI-RES PROPS SCENE (1280x720)
// ===========================================================================

export function drawHiResLoftScene(
  ctx: CanvasRenderingContext2D,
  winSky: { s1: string; s2: string },
  rawTimeMs: number
): void {
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const fxTimeMs = isPixelcoreReducedMotion() ? 0 : timeMs;
  ctx.save();
  try {
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  // -------------------------------------------------------------------------
  // 3A. Dimensional Descending Oak Staircase with Balustrades & Brass Sconce (x=72..220, y=164..402)
  // -------------------------------------------------------------------------
  {
    // Framed wooden plaque "← 返回客厅" (x=72..220, y=164..208)
    drawOrnatePlaque(ctx, 72, 164, 148, 44, '← 返回客厅', {
      frameCol: '#7c4d2b',
      fillCol: '#fef3c7',
      inlayCol: '#b45309',
      textCol: '#451a03',
      font: 'bold 19px "Microsoft YaHei", sans-serif',
    });

    // Deep shadowed stairwell portal (x=80..212, y=214..400)
    const sx = 80;
    const sy = 214;
    const sw = 132;
    const sh = 186;
    const sconcePulse = 0.86 + 0.14 * Math.sin(fxTimeMs / 260);
    pRect(ctx, sx + 4, sy + 4, sw, sh, '#1c0f07', 0.28);
    bevelRect(ctx, sx, sy, sw, sh, '#6b3c1c', '#241108');
    // Outer stairwell frame timber grain trim
    rect(ctx, sx + 2, sy + 2, sw - 4, 3, '#a47148');
    rect(ctx, sx + 2, sy + 2, 3, sh - 4, '#9a6338');
    rect(ctx, sx + sw - 5, sy + 2, 3, sh - 4, '#4a2511');

    // Recessed shadowy stairwell interior (deeper depth gradient top -> bottom)
    rect(ctx, sx + 10, sy + 10, sw - 20, sh - 12, '#241209');
    rect(ctx, sx + 10, sy + 10, sw - 20, 44, '#3a1f10');
    rect(ctx, sx + 10, sy + 126, sw - 20, 58, '#140904');

    // Warm brass wall sconce & stepped ambient light pool inside upper stairwell
    const scx = sx + Math.floor(sw / 2);
    const scy = sy + 20;
    drawPixelEllipse(ctx, scx, scy + 6, 46, 36, '#f59e0b', 0.14 * sconcePulse);
    drawPixelEllipse(ctx, scx, scy + 4, 28, 22, '#fde047', 0.18 * sconcePulse);
    drawPixelEllipse(ctx, scx, scy + 2, 14, 11, '#fef9c3', 0.24 * sconcePulse);
    // Brass sconce wall backplate & curved bracket
    bevelRect(ctx, scx - 6, scy - 7, 12, 14, '#b45309', '#451a03');
    rect(ctx, scx - 4, scy - 5, 8, 2, '#fde047');
    rect(ctx, scx - 2, scy + 1, 4, 6, '#92400e');
    // Glowing amber glass lantern globe
    rect(ctx, scx - 5, scy - 3, 10, 9, '#451a03');
    rect(ctx, scx - 4, scy - 2, 8, 7, '#f59e0b');
    rect(ctx, scx - 3, scy - 1, 6, 5, '#fef08a');
    rect(ctx, scx - 1, scy, 2, 3, '#ffffff');
    // Brass cap & finial
    rect(ctx, scx - 6, scy - 4, 12, 2, '#ca8a04');
    rect(ctx, scx - 2, scy - 6, 4, 2, '#facc15');

    // Left & right oak stair stringers
    drawWoodPanel(ctx, sx + 10, sy + 10, 12, sh - 12, '#7c4d2b', '#2a1508', true);
    drawWoodPanel(ctx, sx + sw - 22, sy + 10, 12, sh - 12, '#7c4d2b', '#2a1508', true);

    // 6 dimensional shaded oak stair treads with deepened tread-vs-riser bevel contrast
    for (let step = 0; step < 6; step++) {
      const ty = sy + 32 + step * 25;
      const inset = Math.max(0, 5 - step);
      const tx = sx + 22 + inset;
      const tw = sw - 44 - inset * 2;
      const warmth = Math.max(0, 1 - step * 0.16);
      // Deep shadowed vertical riser panel with overhanging bullnose shadow
      rect(ctx, tx, ty + 13, tw, 12, '#32180b');
      rect(ctx, tx, ty + 13, tw, 4, '#1b0c05');
      pRect(ctx, tx + 2, ty + 23, tw - 4, 2, '#4a2610', 0.65);
      // Recessed vertical riser paneling ticks
      pRect(ctx, tx + Math.floor(tw * 0.33), ty + 17, 1, 6, '#1f0e06', 0.7);
      pRect(ctx, tx + Math.floor(tw * 0.66), ty + 17, 1, 6, '#1f0e06', 0.7);
      // Bright honey-oak bullnose tread top with crisp bevel contrast
      rect(ctx, tx - 2, ty, tw + 4, 14, '#1e0e06');
      rect(ctx, tx - 1, ty + 1, tw + 2, 12, '#b07645');
      // Sunlit / sconce-lit bullnose upper bevel & crisp specular lip
      rect(ctx, tx - 1, ty + 1, tw + 2, 3, '#e2b480');
      rect(ctx, tx, ty + 1, tw, 1, '#f5d7ae');
      if (warmth > 0.2) {
        pRect(ctx, tx + 6, ty + 2, tw - 12, 4, '#fef08a', 0.16 * warmth * sconcePulse);
      }
      // Deep lower bullnose front-edge shadow lip
      rect(ctx, tx - 1, ty + 10, tw + 2, 3, '#6e3f1d');
      rect(ctx, tx - 1, ty + 12, tw + 2, 1, '#3b1e0a');
      // Subtle woodgrain streaks across tread
      pRect(ctx, tx + 10, ty + 6, Math.floor(tw * 0.36), 1, '#7c4d2b', 0.6);
      pRect(ctx, tx + Math.floor(tw * 0.54), ty + 8, Math.floor(tw * 0.28), 1, '#d4a373', 0.55);
    }

    // Connected Left & Right Oak Balustrades:
    // Upper stairwell frame anchors -> diagonal mitered oak handrails -> turned vertical spindles -> bottom newel posts!
    for (const side of [-1, 1] as const) {
      const isLeft = side === -1;
      const topX = isLeft ? sx + 21 : sx + sw - 21;
      const topY = sy + 42;
      const newelCenterX = isLeft ? sx + 10 : sx + sw - 10;
      const newelTopY = sy + sh - 54;
      const newelBaseY = sy + sh;

      // Grounded floor contact shadow under bottom newel post
      drawPixelEllipse(ctx, newelCenterX, newelBaseY + 1, 11, 3, '#1c0f07', 0.38);

      // Sloped lower curb / shoe-rail connecting upper stringer smoothly into bottom newel base
      const curbTopY = topY + 26;
      const curbBotY = newelBaseY - 12;
      drawPixelLine(ctx, topX, curbTopY, newelCenterX, curbBotY, '#241108', 6);
      drawPixelLine(ctx, topX, curbTopY + 1, newelCenterX, curbBotY + 1, '#6b3c1c', 4);
      drawPixelLine(ctx, topX, curbTopY, newelCenterX, curbBotY, '#a47148', 2);

      // Vertical turned oak spindles running cleanly between handrail & sloped stringer curb
      const spindleCount = 5;
      for (let i = 1; i <= spindleCount; i++) {
        const t = i / (spindleCount + 1);
        const bx = Math.round(topX + (newelCenterX - topX) * t);
        const railY = Math.round(topY + (newelTopY - topY) * t);
        const curbY = Math.round(curbTopY + (curbBotY - curbTopY) * t);
        const spH = Math.max(8, curbY - railY);
        const midY = railY + Math.floor(spH * 0.45);
        // Subtle shadow behind spindle
        pRect(ctx, bx + (isLeft ? 2 : -3), railY + 2, 2, spH - 2, '#140904', 0.35);
        // Spindle shaft
        rect(ctx, bx - 2, railY + 2, 5, spH - 2, '#241108');
        rect(ctx, bx - 1, railY + 2, 3, spH - 2, '#9a6338');
        rect(ctx, bx - 1, railY + 2, 1, spH - 2, '#d4a373');
        // Turned decorative mid-bead collar
        rect(ctx, bx - 3, midY - 1, 7, 4, '#241108');
        rect(ctx, bx - 2, midY, 5, 2, '#c48f5a');
        px(ctx, bx - 1, midY, '#f3d1a5');
      }

      // Upper stairwell frame anchor rosette & mitered wall-return post
      const wallAnchorX = isLeft ? sx + 10 : sx + sw - 22;
      bevelRect(ctx, wallAnchorX, topY - 4, 12, 12, '#8b522c', '#241108');
      drawBrassRivet(ctx, wallAnchorX + 4, topY + 1);

      // Diagonal mitered oak handrail connecting upper stairwell frame smoothly into bottom newel post
      drawPixelLine(ctx, topX, topY + 3, newelCenterX, newelTopY + 3, '#1c0f07', 7);
      drawPixelLine(ctx, topX, topY, newelCenterX, newelTopY, '#241108', 7);
      drawPixelLine(ctx, topX, topY + 1, newelCenterX, newelTopY + 1, '#9a6238', 5);
      drawPixelLine(ctx, topX, topY, newelCenterX, newelTopY, '#d8a774', 2);
      drawPixelLine(ctx, topX, topY, newelCenterX, newelTopY, '#f0cca2', 1);

      // Mitered brass-oak collar where handrail joins the bottom newel post
      const collarX = isLeft ? newelCenterX + 4 : newelCenterX - 9;
      rect(ctx, collarX, newelTopY - 1, 5, 8, '#451a03');
      rect(ctx, collarX + 1, newelTopY, 3, 6, '#ca8a04');
      px(ctx, collarX + 1, newelTopY + 1, '#fef08a');

      // Turned bottom oak newel post with plinth base, fluted shaft & chamfered cap
      const nx = newelCenterX - 6;
      // Plinth foot
      bevelRect(ctx, nx - 2, newelBaseY - 10, 16, 10, '#5c3118', '#241108');
      // Main fluted shaft
      bevelRect(ctx, nx, newelTopY, 12, newelBaseY - newelTopY - 8, '#8b522c', '#241108');
      rect(ctx, nx + 2, newelTopY + 3, 2, newelBaseY - newelTopY - 14, '#c48f5a');
      rect(ctx, nx + 8, newelTopY + 3, 2, newelBaseY - newelTopY - 14, '#593118');
      // Turned decorative neck collar
      rect(ctx, nx - 1, newelTopY + 6, 14, 4, '#241108');
      rect(ctx, nx, newelTopY + 7, 12, 2, '#d4a373');
      // Chamfered pyramidal oak cap + brass finial stud
      bevelRect(ctx, nx - 2, newelTopY - 7, 16, 8, '#a47148', '#241108');
      rect(ctx, nx, newelTopY - 6, 12, 2, '#e8c49a');
      rect(ctx, nx + 3, newelTopY - 10, 6, 4, '#451a03');
      rect(ctx, nx + 4, newelTopY - 9, 4, 2, '#facc15');
      px(ctx, nx + 4, newelTopY - 9, '#fef9c3');
    }
  }

  // -------------------------------------------------------------------------
  // 3B. Koi-Density Glowing Neon "像素游艺厅" Entrance Archway (x=284..418, y=150..404)
  // -------------------------------------------------------------------------
  {
    const ax = 284;
    const ay = 150;
    const aw = 134;
    const ah = 254;
    const neonPulse = 0.72 + 0.28 * Math.sin(fxTimeMs / 360);
    const chaseStep = Math.floor(fxTimeMs / 160);

    // Subtle warm neon carpet light spill onto Loft wood floor right in front of the archway
    pRect(ctx, ax - 6, ay + ah - 4, aw + 12, 26, '#c084fc', 0.14 * neonPulse);
    pRect(ctx, ax + 6, ay + ah - 2, aw - 12, 16, '#22d3ee', 0.12 * neonPulse);

    // Velvet arcade welcome mat at doorway threshold (y=396..420)
    bevelRect(ctx, ax + 16, ay + ah - 4, aw - 32, 22, '#581c87', '#1e0b36');
    rect(ctx, ax + 20, ay + ah, aw - 40, 14, '#7e22ce');
    rect(ctx, ax + 22, ay + ah + 2, aw - 44, 10, '#3b0764');
    // Golden woven pixel stars on the welcome mat
    drawSparkle4(ctx, ax + 34, ay + ah + 7, 2, '#facc15', '#fef9c3', 0.9);
    drawSparkle4(ctx, ax + aw - 34, ay + ah + 7, 2, '#facc15', '#fef9c3', 0.9);
    rect(ctx, ax + aw / 2 - 14, ay + ah + 5, 28, 4, '#f59e0b');
    rect(ctx, ax + aw / 2 - 12, ay + ah + 6, 24, 2, '#fef08a');

    // Sculpted dark-walnut & obsidian-indigo entrance portal frame
    bevelRect(ctx, ax, ay + 28, aw, ah - 28, '#3b1c6e', '#120724');
    rect(ctx, ax + 4, ay + 32, 12, ah - 34, '#241046');
    rect(ctx, ax + aw - 16, ay + 32, 12, ah - 34, '#241046');

    // Dual vertical neon tube strips framing the doorway (magenta left, cyan right)
    pRect(ctx, ax + 6, ay + 36, 6, ah - 42, '#f43f5e', 0.25 * neonPulse);
    rect(ctx, ax + 8, ay + 38, 2, ah - 46, '#fb7185');
    px(ctx, ax + 8, ay + 40, '#ffffff');
    pRect(ctx, ax + aw - 12, ay + 36, 6, ah - 42, '#22d3ee', 0.25 * neonPulse);
    rect(ctx, ax + aw - 10, ay + 38, 2, ah - 46, '#67e8f9');
    px(ctx, ax + aw - 10, ay + 40, '#ffffff');

    // Grand Overhead Glowing Marquee Crown ("游艺厅 · ARCADE")
    bevelRect(ctx, ax - 8, ay, aw + 16, 42, '#4c1d95', '#16072d');
    rect(ctx, ax - 4, ay + 4, aw + 8, 34, '#1b0d38');
    rect(ctx, ax - 2, ay + 6, aw + 4, 30, '#2e1065');
    // Chasing pixel marquee bulbs around the sign perimeter
    const bulbPalette = ['#fef08a', '#38bdf8', '#f472b6', '#34d399'];
    for (let i = 0; i < 12; i++) {
      const bx = ax - 2 + i * 12;
      const topCol = bulbPalette[(i + chaseStep) % bulbPalette.length];
      const botCol = bulbPalette[(i + 2 + chaseStep) % bulbPalette.length];
      rect(ctx, bx, ay + 3, 4, 3, topCol);
      rect(ctx, bx, ay + 36, 4, 3, botCol);
    }
    ctx.save();
    try {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 10px monospace';
    ctx.fillStyle = '#67e8f9';
    ctx.fillText('★ ARCADE HALL ★', ax + aw / 2, ay + 14);
    ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#3b0722';
    ctx.fillText('游 艺 厅 入 口', ax + aw / 2 + 1, ay + 29);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('游 艺 厅 入 口', ax + aw / 2, ay + 28);
    } finally {
      ctx.restore();
    }

    // Recessed Open Portal Interior: peeking straight into the glowing starlight Pixel Arcade Hall!
    const dx = ax + 18;
    const dy = ay + 46;
    const dw = aw - 36; // 98
    const dh = ah - 50; // 204
    bevelRect(ctx, dx - 2, dy - 2, dw + 4, dh + 4, '#0f0722', '#05020d');
    rect(ctx, dx, dy, dw, dh, '#130c29');

    // Perspective Arcade Hall ceiling & neon wall stripe inside the doorway
    rect(ctx, dx, dy, dw, 32, '#1f1238');
    rect(ctx, dx + 6, dy + 28, dw - 12, 3, '#22d3ee');
    rect(ctx, dx + 10, dy + 33, dw - 20, 2, '#f472b6');

    // Hanging miniature starlight lantern inside the arcade corridor
    rect(ctx, dx + dw / 2 - 1, dy, 2, 14, '#78350f');
    rect(ctx, dx + dw / 2 - 5, dy + 14, 10, 12, '#f59e0b');
    rect(ctx, dx + dw / 2 - 3, dy + 16, 6, 8, '#fef08a');
    pRect(ctx, dx + dw / 2 - 11, dy + 10, 22, 20, '#fde047', 0.16 * neonPulse);

    // Peeking miniature glowing arcade cabinets on the far wall inside the hall!
    const miniCabs: readonly [number, string, string][] = [
      [dx + 8, '#1e3a8a', '#38bdf8'],
      [dx + 36, '#581c87', '#f472b6'],
      [dx + 64, '#065f46', '#34d399'],
    ];
    for (let ci = 0; ci < miniCabs.length; ci++) {
      const [cx0, bodyCol, scrCol] = miniCabs[ci];
      bevelRect(ctx, cx0, dy + 48, 24, 62, bodyCol, '#090616');
      rect(ctx, cx0 + 3, dy + 52, 18, 6, '#facc15');
      rect(ctx, cx0 + 3, dy + 62, 18, 22, '#090d24');
      // Animated tiny attract-mode pixels inside each peeking cabinet
      const animOff = Math.floor(fxTimeMs / 240 + ci * 2) % 3;
      rect(ctx, cx0 + 6 + animOff * 3, dy + 68, 5, 5, scrCol);
      rect(ctx, cx0 + 13 - animOff * 2, dy + 75, 4, 4, '#fef08a');
      rect(ctx, cx0 + 4, dy + 88, 16, 4, '#334155');
    }

    // Perspective checkered starlight arcade carpet leading forward into the Loft!
    const floorY = dy + 112;
    const floorH = dh - 112; // 92
    for (let row = 0; row < 8; row++) {
      const ry = floorY + row * 12;
      const rh = Math.min(12, floorY + floorH - ry);
      if (rh <= 0) break;
      for (let col = 0; col < 6; col++) {
        const rx = dx + col * 17;
        const rw = Math.min(17, dx + dw - rx);
        const checker = (row + col) % 2 === 0;
        rect(ctx, rx, ry, rw, rh, checker ? '#1e1b4b' : '#2e1065');
        if (checker && row % 2 === 0) {
          px(ctx, rx + 7, ry + 5, '#fef08a');
        }
      }
    }
    // Red-gold velvet runner stripe right down the middle of the corridor
    rect(ctx, dx + 28, floorY, 42, floorH, '#7f1d1d');
    rect(ctx, dx + 31, floorY, 2, floorH, '#facc15');
    rect(ctx, dx + 65, floorY, 2, floorH, '#facc15');

    // Warm animated floorlight arrow chevrons inviting the player inside!
    const arrowIdx = Math.floor(fxTimeMs / 280) % 3;
    for (let ai = 0; ai < 3; ai++) {
      const ay0 = floorY + 62 - ai * 18;
      const bright = ai === arrowIdx;
      const col = bright ? '#fef08a' : '#f59e0b';
      const alpha = bright ? 0.95 : 0.4;
      pRect(ctx, dx + 44, ay0, 10, 3, col, alpha);
      pRect(ctx, dx + 41, ay0 + 3, 4, 3, col, alpha);
      pRect(ctx, dx + 53, ay0 + 3, 4, 3, col, alpha);
      pRect(ctx, dx + 38, ay0 + 6, 4, 3, col, alpha);
      pRect(ctx, dx + 56, ay0 + 6, 4, 3, col, alpha);
    }

    // Swung-open glass-paneled arcade door leaf tucked neatly on the left side
    bevelRect(ctx, dx + 2, dy + 4, 10, dh - 8, '#312e81', '#0f172a');
    pRect(ctx, dx + 4, dy + 14, 6, 86, '#38bdf8', 0.28);
    rect(ctx, dx + 8, dy + 114, 2, 10, '#facc15'); // brass handle
  }

  // -------------------------------------------------------------------------
  // 3C. Retro Woodgrain CRT TV + Classic Console Cabinet (x=436..612, y=200..392)
  // -------------------------------------------------------------------------
  {
    const mx = 436;
    const my = 288;
    const mw = 176;
    const mh = 104;

    pRect(ctx, mx + 4, my + mh - 2, mw, 8, '#1c0f07', 0.28);

    // Media cabinet feet
    rect(ctx, mx + 8, my + mh - 6, 12, 8, '#2b1608');
    rect(ctx, mx + mw - 20, my + mh - 6, 12, 8, '#2b1608');

    // Mid-century walnut & charcoal media stand
    drawWoodPanel(ctx, mx, my, mw, mh - 4, '#5e3c24', '#1c0f07', false);
    // Upper open console shelf
    bevelRect(ctx, mx + 10, my + 12, mw - 20, 38, '#27272a', '#09090b');
    // Lower cartridge storage shelf
    bevelRect(ctx, mx + 10, my + 56, mw - 20, 36, '#27272a', '#09090b');

    // Classic silver/cream retro game console (left of upper shelf)
    const cx = mx + 18;
    const cy = my + 24;
    bevelRect(ctx, cx, cy, 74, 24, '#e4e4e7', '#3f3f46');
    rect(ctx, cx + 6, cy + 4, 62, 6, '#d4d4d8');
    // Inserted blue retro cartridge on top
    bevelRect(ctx, cx + 22, cy - 6, 30, 10, '#3b82f6', '#1e3a8a');
    rect(ctx, cx + 26, cy - 4, 22, 4, '#fef08a');
    // Purple power/reset switches & glowing emerald LED
    rect(ctx, cx + 10, cy + 13, 12, 5, '#8b5cf6');
    rect(ctx, cx + 26, cy + 13, 12, 5, '#a78bfa');
    rect(ctx, cx + 44, cy + 14, 5, 4, '#22c55e');
    px(ctx, cx + 45, cy + 14, '#bbf7d0');
    // Two controller port sockets
    rect(ctx, cx + 54, cy + 14, 6, 5, '#18181b');
    rect(ctx, cx + 63, cy + 14, 6, 5, '#18181b');

    // Two tiny wired pixel controllers beside console
    for (let ci = 0; ci < 2; ci++) {
      const px0 = mx + 102 + ci * 30;
      const py0 = my + 32 + (ci % 2) * 3;
      drawPixelLine(ctx, cx + 57 + ci * 9, cy + 19, px0 + 10, py0, '#18181b', 1);
      bevelRect(ctx, px0, py0, 24, 12, '#d4d4d8', '#18181b');
      // Cross D-pad
      rect(ctx, px0 + 4, py0 + 5, 6, 2, '#18181b');
      rect(ctx, px0 + 6, py0 + 3, 2, 6, '#18181b');
      // Red & yellow A/B buttons
      rect(ctx, px0 + 15, py0 + 6, 3, 3, '#ef4444');
      rect(ctx, px0 + 19, py0 + 4, 3, 3, '#eab308');
    }

    // Stacked colorful retro game cartridges on lower shelf
    for (let gi = 0; gi < 6; gi++) {
      const gx = mx + 18 + gi * 13;
      const col = CARTRIDGE_COLS[gi % CARTRIDGE_COLS.length];
      bevelRect(ctx, gx, my + 64, 11, 26, col, '#18181b');
      rect(ctx, gx + 3, my + 68, 5, 10, '#f8fafc');
    }
    // Horizontal stacked game boxes on right side of lower shelf
    bevelRect(ctx, mx + 106, my + 78, 50, 12, '#38bdf8', '#0c4a6e');
    bevelRect(ctx, mx + 110, my + 68, 44, 11, '#f43f5e', '#4c0519');
    rect(ctx, mx + 116, my + 71, 24, 3, '#fef08a');

    // Retro Woodgrain CRT Television (x=452..596, y=200..292)
    const tvx = 452;
    const tvy = 200;
    const tvw = 144;
    const tvh = 92;

    // Rabbit-ear V-antenna on top
    rect(ctx, tvx + 62, tvy - 5, 20, 6, '#3f3f46');
    drawPixelLine(ctx, tvx + 68, tvy - 5, tvx + 44, tvy - 24, '#94a3b8', 2);
    drawPixelLine(ctx, tvx + 76, tvy - 5, tvx + 100, tvy - 24, '#cbd5e1', 2);
    rect(ctx, tvx + 42, tvy - 26, 4, 4, '#18181b');
    rect(ctx, tvx + 99, tvy - 26, 4, 4, '#18181b');

    // Walnut woodgrain CRT casing
    drawWoodPanel(ctx, tvx, tvy, tvw, tvh, '#7c4a28', '#23140e', false);
    // Metallic inner front bezel
    bevelRect(ctx, tvx + 6, tvy + 6, tvw - 12, tvh - 12, '#3f3f46', '#18181b');

    // Curved CRT screen (x=464..564, y=212..280)
    const scx = tvx + 12;
    const scy = tvy + 12;
    const scw = 98;
    const sch = 68;
    rect(ctx, scx - 2, scy - 2, scw + 4, sch + 4, '#09090b');
    // Adventure game scene on TV
    rect(ctx, scx, scy, scw, sch, '#0284c7');
    rect(ctx, scx, scy + 24, scw, 28, '#38bdf8');
    // Drifting pixel cloud
    const clX = scx + ((Math.floor(fxTimeMs / 90) % 72) + 4);
    rect(ctx, clX, scy + 10, 18, 6, '#ffffff');
    rect(ctx, clX + 4, scy + 7, 10, 4, '#ffffff');
    // Rolling pixel meadow & tiny pixel tree
    rect(ctx, scx, scy + sch - 16, scw, 5, '#22c55e');
    rect(ctx, scx, scy + sch - 11, scw, 11, '#15803d');
    rect(ctx, scx + 12, scy + sch - 28, 4, 12, '#78350f');
    rect(ctx, scx + 7, scy + sch - 38, 14, 12, '#16a34a');
    // Animated hopping blue adventurer + bobbing gold star
    const hopY = Math.round(Math.abs(Math.sin(fxTimeMs / 260)) * 10);
    const pHeroX = scx + 34 + Math.round(Math.sin(fxTimeMs / 800) * 8);
    const pHeroY = scy + sch - 30 - hopY;
    rect(ctx, pHeroX, pHeroY, 10, 14, '#0f172a');
    rect(ctx, pHeroX + 1, pHeroY + 1, 8, 6, '#fde68a');
    rect(ctx, pHeroX + 1, pHeroY + 7, 8, 6, '#38bdf8');
    rect(ctx, pHeroX + 2, pHeroY - 2, 8, 3, '#ef4444');
    // Sparkling golden star target
    drawSparkle4(ctx, scx + 76, scy + 30 + Math.round(Math.sin(fxTimeMs / 320) * 3), 5, '#facc15', '#ffffff');

    // Subtle scanlines & curved corner screen glint
    for (let ly = scy + 2; ly < scy + sch; ly += 4) {
      pRect(ctx, scx, ly, scw, 1, '#09090b', 0.22);
    }
    pRect(ctx, scx + 5, scy + 4, 18, 3, '#ffffff', 0.34);
    pRect(ctx, scx + 5, scy + 7, 6, 10, '#ffffff', 0.2);

    // Right vertical TV control panel: 2 rotary dials, speaker vents, amber power LED
    const ctrlX = tvx + 116;
    rect(ctx, ctrlX, tvy + 12, 20, 68, '#27272a');
    for (const dy0 of [tvy + 18, tvy + 36]) {
      rect(ctx, ctrlX + 4, dy0, 12, 12, '#09090b');
      rect(ctx, ctrlX + 5, dy0 + 1, 10, 10, '#cbd5e1');
      rect(ctx, ctrlX + 7, dy0 + 3, 6, 6, '#52525b');
      rect(ctx, ctrlX + 9, dy0 + 2, 2, 4, '#ffffff');
    }
    for (let vy = tvy + 54; vy < tvy + 70; vy += 4) {
      rect(ctx, ctrlX + 3, vy, 14, 2, '#09090b');
    }
    rect(ctx, ctrlX + 7, tvy + 73, 6, 4, '#f59e0b');
    px(ctx, ctrlX + 8, tvy + 74, '#fef08a');
  }

  // -------------------------------------------------------------------------
  // 3D. Starlight Skylight & Masterwork Brass Telescope (x=688..880, y=80..392)
  // -------------------------------------------------------------------------
  {
    const wx = 688;
    const wy = 80;
    const ww = 192;
    const wh = 152;

    pRect(ctx, wx + 4, wy + 5, ww, wh, '#1c0f07', 0.28);
    // Deeply beveled oak skylight casing
    drawWoodPanel(ctx, wx, wy, ww, wh, '#6b4226', '#2a1508', false);
    rect(ctx, wx + 10, wy + 10, ww - 20, wh - 20, '#3b1e0a');

    // Sky glass pane (x=700..868, y=92..220)
    const gx = wx + 12;
    const gy = wy + 12;
    const gw = ww - 24;
    const gh = wh - 24;
    rect(ctx, gx, gy, gw, 56, winSky.s1);
    for (let dy = 0; dy < 44; dy += 2) {
      const ratio = dy / 44;
      for (let dx = 0; dx < gw; dx += 4) {
        const th = BAYER4[(dy >> 1) & 3][(dx >> 2) & 3] / 16;
        ctx.fillStyle = ratio > th ? winSky.s2 : winSky.s1;
        ctx.fillRect(gx + dx, gy + 56 + dy, 4, 2);
      }
    }
    rect(ctx, gx, gy + 100, gw, gh - 100, winSky.s2);

    // Luminous crescent moon silhouette in upper-left pane
    drawPixelEllipse(ctx, gx + 34, gy + 30, 12, 12, '#fef08a');
    drawPixelEllipse(ctx, gx + 40, gy + 26, 10, 10, winSky.s1);

    // Twinkling pixel stars across skylight
    const skyStars: readonly (readonly [number, number, number])[] = [
      [68, 22, 0.2], [112, 34, 1.5], [148, 20, 2.7], [134, 62, 0.9],
      [28, 76, 2.1], [62, 86, 3.4], [108, 92, 1.1], [152, 98, 2.9],
    ];
    for (const [ox, oy, ph] of skyStars) {
      const tw = 0.4 + 0.6 * Math.sin(fxTimeMs / 420 + ph);
      if (tw > 0.72) {
        drawSparkle4(ctx, gx + ox, gy + oy, 3, '#fef08a', '#ffffff', tw);
      } else {
        pRect(ctx, gx + ox, gy + oy, 2, 2, '#ffffff', tw);
      }
    }

    // Periodic shooting star glint streaking diagonally across the skylight
    const meteorCycle = (fxTimeMs % 5200) / 5200;
    if (meteorCycle < 0.22) {
      const p = meteorCycle / 0.22;
      const mx0 = gx + 148 - p * 96;
      const my0 = gy + 16 + p * 48;
      for (let t = 0; t < 12; t++) {
        pRect(ctx, mx0 + t * 3, my0 - t * 1.5, t < 3 ? 2 : 1, t < 3 ? 2 : 1, t < 4 ? '#ffffff' : '#bae6fd', (1 - t / 12) * Math.sin(p * Math.PI));
      }
      drawSparkle4(ctx, mx0, my0, 3, '#fef08a', '#ffffff', Math.sin(p * Math.PI));
    }

    // Oak skylight mullions & glass sheen
    pRect(ctx, gx + 14, gy + 8, 12, gh - 16, '#ffffff', 0.08);
    bevelRect(ctx, gx + Math.floor(gw / 2) - 4, gy, 8, gh, '#6b4226', '#2a1508');
    bevelRect(ctx, gx, gy + Math.floor(gh / 2) - 3, gw, 6, '#6b4226', '#2a1508');

    // Masterwork Sculpted Angled Brass Astronomical Telescope (y=234..392)
    drawPixelEllipse(ctx, 784, 391, 48, 6, '#1c0f07', 0.26);

    if (!drawModularSpriteBottom(ctx, 'props', 'prop_telescope', 784, 392, 166, 174)) {
    // Back center stabilizer leg (darker shaded oak)
    rect(ctx, 780, 294, 8, 88, '#4a2610');
    rect(ctx, 782, 294, 3, 84, '#6b3c1c');
    rect(ctx, 780, 378, 8, 6, '#ca8a04');

    // Angled left & right woodgrain A-frame tripod legs with brass leg tips
    for (let step = 0; step < 24; step++) {
      const ly = 294 + step * 4;
      const spread = Math.round(step * 1.75);
      // Left leg
      rect(ctx, 778 - spread, ly, 9, 5, '#2a1508');
      rect(ctx, 779 - spread, ly, 7, 5, step >= 21 ? '#eab308' : '#7c4d2b');
      rect(ctx, 780 - spread, ly, 2, 5, step >= 21 ? '#fef08a' : '#a47148');
      // Right leg
      rect(ctx, 781 + spread, ly, 9, 5, '#2a1508');
      rect(ctx, 782 + spread, ly, 7, 5, step >= 21 ? '#eab308' : '#7c4d2b');
      rect(ctx, 783 + spread, ly, 2, 5, step >= 21 ? '#fef08a' : '#a47148');
    }

    // Horizontal wood & brass cross-brace tray with tiny spare eyepiece
    bevelRect(ctx, 754, 344, 62, 8, '#7c4d2b', '#2a1508');
    rect(ctx, 772, 336, 6, 8, '#475569');
    rect(ctx, 773, 336, 4, 3, '#eab308');

    // Equatorial brass swivel mount, engraved altitude setting circle & counterweight
    bevelRect(ctx, 772, 276, 24, 20, '#ca8a04', '#451a03');
    rect(ctx, 776, 280, 16, 12, '#eab308');
    rect(ctx, 778, 281, 6, 4, '#fef08a');
    // Engraved circular brass altitude calibration dial with fine degree ticks!
    drawPixelEllipse(ctx, 784, 286, 8, 8, '#451a03');
    drawPixelEllipse(ctx, 784, 286, 6, 6, '#facc15');
    drawPixelEllipse(ctx, 784, 286, 4, 4, '#854d0e');
    for (const [tx0, ty0] of [[784, 280], [789, 286], [784, 292], [779, 286]]) {
      px(ctx, tx0, ty0, '#fef9c3');
    }
    rect(ctx, 783, 284, 2, 4, '#ffffff');
    // Brass leg locking clamps halfway down tripod
    rect(ctx, 756, 332, 10, 4, '#eab308');
    rect(ctx, 804, 332, 10, 4, '#eab308');
    drawPixelLine(ctx, 784, 294, 798, 314, '#713f12', 2);
    bevelRect(ctx, 794, 308, 12, 10, '#ca8a04', '#451a03');
    rect(ctx, 796, 310, 4, 2, '#fef08a');

    // Multi-ringed diagonal golden-brass optical barrel pointing up-right toward skylight
    // Dark rubber eyepiece, silver drawtube & knurled brass focus wheel at lower-left
    bevelRect(ctx, 730, 286, 16, 12, '#27272a', '#09090b');
    bevelRect(ctx, 742, 280, 16, 13, '#cbd5e1', '#334155');
    rect(ctx, 744, 282, 12, 2, '#ffffff');
    // Knurled brass rack-and-pinion focus wheel beneath drawtube
    drawPixelEllipse(ctx, 752, 296, 5, 5, '#451a03');
    drawPixelEllipse(ctx, 752, 296, 4, 4, '#facc15');
    px(ctx, 751, 294, '#fef9c3');
    px(ctx, 752, 296, '#713f12');
    // Tapered cylindrical brass optical segments with engraved calibration rings & leather grip!
    const barrelSegs: readonly (readonly [number, number, number, number])[] = [
      [754, 272, 22, 17],
      [770, 263, 24, 19],
      [788, 253, 26, 21],
      [806, 242, 26, 23],
    ];
    for (let si = 0; si < barrelSegs.length; si++) {
      const [bx0, by0, bw0, bh0] = barrelSegs[si];
      rect(ctx, bx0, by0, bw0, bh0, '#451a03');
      if (si === 1) {
        // Rich mahogany-leather barrel grip sleeve on segment 2
        rect(ctx, bx0 + 1, by0 + 1, bw0 - 2, bh0 - 2, '#5c2d16');
        rect(ctx, bx0 + 2, by0 + 2, bw0 - 4, Math.floor(bh0 * 0.45), '#8b4c24');
        rect(ctx, bx0 + 3, by0 + 3, bw0 - 6, 2, '#c48f5a');
      } else {
        rect(ctx, bx0 + 1, by0 + 1, bw0 - 2, bh0 - 2, '#ca8a04');
        rect(ctx, bx0 + 2, by0 + 2, bw0 - 4, Math.floor(bh0 * 0.55), '#facc15');
        rect(ctx, bx0 + 3, by0 + 3, bw0 - 6, 3, '#fef9c3');
        rect(ctx, bx0 + 2, by0 + bh0 - 4, bw0 - 4, 3, '#854d0e');
      }
      // Raised decorative brass calibration clamp ring with etched vernier ticks!
      rect(ctx, bx0, by0 - 2, 5, bh0 + 4, '#451a03');
      rect(ctx, bx0 + 1, by0 - 1, 3, bh0 + 2, '#eab308');
      rect(ctx, bx0 + 2, by0, 1, Math.floor(bh0 * 0.5), '#fef9c3');
      for (let ty0 = by0 + 2; ty0 < by0 + bh0 - 2; ty0 += 4) {
        px(ctx, bx0 + 1, ty0, '#713f12');
      }
    }

    // Parallel miniature brass finder scope perched on struts above barrel
    rect(ctx, 774, 256, 3, 8, '#713f12');
    rect(ctx, 798, 244, 3, 8, '#713f12');
    drawPixelLine(ctx, 766, 256, 808, 236, '#451a03', 6);
    drawPixelLine(ctx, 767, 256, 807, 236, '#eab308', 4);
    drawPixelLine(ctx, 768, 255, 806, 235, '#fef08a', 1);
    // Tiny finder cyan lens tip
    rect(ctx, 808, 235, 3, 4, '#38bdf8');
    px(ctx, 809, 235, '#ffffff');

    // Flared brass dew shield / lens hood & glistening multi-coated star-reflecting objective lens!
    bevelRect(ctx, 826, 234, 16, 28, '#ca8a04', '#451a03');
    rect(ctx, 828, 236, 10, 5, '#fef08a');
    rect(ctx, 825, 233, 3, 30, '#eab308');
    // Curved optical glass objective lens with deep sapphire-to-cyan coating & starlight glint
    rect(ctx, 838, 236, 8, 24, '#0c4a6e');
    rect(ctx, 839, 237, 6, 22, '#0369a1');
    rect(ctx, 840, 238, 5, 19, '#0ea5e9');
    rect(ctx, 841, 239, 4, 15, '#38bdf8');
    rect(ctx, 842, 240, 3, 9, '#bae6fd');
    rect(ctx, 842, 241, 2, 4, '#ffffff');
    // Subtle violet anti-reflective coating tint on lower lens meniscus
    rect(ctx, 840, 252, 4, 4, '#818cf8');
    // Animated star reflection twinkling right on the optical objective lens!
    const lensTw = 0.55 + 0.45 * Math.sin(fxTimeMs / 380);
    if (lensTw > 0.6) {
      drawSparkle4(ctx, 843, 243, lensTw > 0.85 ? 4 : 3, '#bae6fd', '#ffffff', lensTw);
    }
    }
  }

  // -------------------------------------------------------------------------
  // 3E. Glass-Fronted Trophy Showcase Cabinet (x=888..1052, y=168..392)
  // -------------------------------------------------------------------------
  {
    const tx = 888;
    const ty = 168;
    const tw = 164;
    const th = 224;

    pRect(ctx, tx + 4, ty + th - 2, tw, 8, '#1c0f07', 0.28);

    // Rich mahogany display case body + crowned pediment molding
    bevelRect(ctx, tx, ty + 8, tw, th - 8, '#5c2d16', '#231008');
    bevelRect(ctx, tx - 4, ty, tw + 8, 12, '#753b1e', '#231008');
    rect(ctx, tx + 74, ty + 2, 16, 8, '#eab308');
    rect(ctx, tx + 76, ty + 3, 12, 3, '#fef08a');

    // Deep burgundy-crimson velvet backing
    const vx = tx + 12;
    const vy = ty + 20;
    const vw = tw - 24;
    const vh = th - 36;
    rect(ctx, vx, vy, vw, vh, '#3d101e');
    // Subtle vertical velvet sheen stripes & showcase top light wash
    for (let sx = vx + 8; sx < vx + vw - 6; sx += 18) {
      pRect(ctx, sx, vy, 8, vh, '#54172a', 0.45);
    }
    pRect(ctx, vx, vy, vw, 28, '#fef08a', 0.08);

    // Two beveled mahogany display shelves
    for (const sy of [ty + 84, ty + 156]) {
      pRect(ctx, vx, sy + 10, vw, 6, '#1a060c', 0.45);
      bevelRect(ctx, vx, sy, vw, 10, '#7c4324', '#231008');
    }

    // --- Trophy 1 (Top-Left): Golden Champion Chalice Trophy ---
    {
      const cx = vx + 34;
      const baseY = ty + 84;
      // Stepped marble/walnut pedestal + gold plate
      bevelRect(ctx, cx - 14, baseY - 12, 28, 12, '#3b1e0a', '#1c0f07');
      rect(ctx, cx - 8, baseY - 8, 16, 4, '#facc15');
      // Fluted golden stem
      rect(ctx, cx - 4, baseY - 24, 8, 12, '#451a03');
      rect(ctx, cx - 3, baseY - 24, 6, 12, '#eab308');
      rect(ctx, cx - 2, baseY - 24, 2, 12, '#fef08a');
      // Curved handles
      rect(ctx, cx - 17, baseY - 46, 7, 16, '#451a03');
      rect(ctx, cx - 15, baseY - 44, 4, 12, '#eab308');
      rect(ctx, cx - 13, baseY - 42, 3, 8, '#3d101e');
      rect(ctx, cx + 10, baseY - 46, 7, 16, '#451a03');
      rect(ctx, cx + 11, baseY - 44, 4, 12, '#eab308');
      rect(ctx, cx + 10, baseY - 42, 3, 8, '#3d101e');
      // Sculpted golden chalice cup
      rect(ctx, cx - 12, baseY - 50, 24, 26, '#451a03');
      rect(ctx, cx - 10, baseY - 48, 20, 22, '#eab308');
      rect(ctx, cx - 8, baseY - 48, 16, 18, '#facc15');
      rect(ctx, cx - 7, baseY - 46, 5, 14, '#fef9c3');
      rect(ctx, cx - 13, baseY - 52, 26, 4, '#ca8a04');
      rect(ctx, cx - 12, baseY - 51, 24, 2, '#fef08a');
      // Animated glint
      const gA = 0.5 + 0.5 * Math.sin(fxTimeMs / 360);
      if (gA > 0.65) drawSparkle4(ctx, cx - 6, baseY - 46, 3, '#fef08a', '#ffffff', gA);
    }

    // --- Trophy 2 (Top-Right): Crimson Velvet Cushion + Golden Ruby Crown ---
    {
      const cx = vx + 104;
      const baseY = ty + 84;
      // Plump tufted crimson velvet cushion with 4 gold corner tassels
      rect(ctx, cx - 22, baseY - 6, 5, 5, '#eab308');
      rect(ctx, cx + 17, baseY - 6, 5, 5, '#eab308');
      bevelRect(ctx, cx - 19, baseY - 18, 38, 16, '#be123c', '#4c0519');
      rect(ctx, cx - 16, baseY - 16, 32, 6, '#e11d48');
      rect(ctx, cx - 12, baseY - 15, 24, 3, '#fb7185');
      // Royal golden crown with pointed tines, velvet inner cap & jewels
      rect(ctx, cx - 14, baseY - 34, 28, 14, '#881337');
      rect(ctx, cx - 16, baseY - 30, 32, 14, '#451a03');
      rect(ctx, cx - 15, baseY - 29, 30, 12, '#eab308');
      // 5 golden tines tipped with pearls
      for (const txOff of [-14, -7, 0, 7, 14]) {
        const th0 = txOff === 0 ? 11 : Math.abs(txOff) === 7 ? 8 : 7;
        rect(ctx, cx + txOff - 2, baseY - 29 - th0, 5, th0 + 2, '#451a03');
        rect(ctx, cx + txOff - 1, baseY - 28 - th0, 3, th0 + 1, '#facc15');
        rect(ctx, cx + txOff - 1, baseY - 31 - th0, 3, 3, '#ffffff');
      }
      // Crown band jewels (ruby center, emerald flanks)
      rect(ctx, cx - 2, baseY - 25, 4, 4, '#f43f5e');
      px(ctx, cx - 1, baseY - 25, '#ffe4e6');
      rect(ctx, cx - 10, baseY - 24, 3, 3, '#10b981');
      rect(ctx, cx + 7, baseY - 24, 3, 3, '#38bdf8');
    }

    // --- Trophy 3 (Bottom-Left): Sapphire Crystal Star Award ---
    {
      const cx = vx + 34;
      const baseY = ty + 156;
      // Stepped dark walnut & silver base
      bevelRect(ctx, cx - 15, baseY - 12, 30, 12, '#1e293b', '#09090b');
      rect(ctx, cx - 12, baseY - 14, 24, 3, '#cbd5e1');
      // Faceted glowing sapphire crystal star
      // Outer dark sapphire silhouette
      rect(ctx, cx - 3, baseY - 52, 6, 38, '#0c4a6e');
      rect(ctx, cx - 18, baseY - 38, 36, 8, '#0c4a6e');
      rect(ctx, cx - 11, baseY - 44, 22, 22, '#0c4a6e');
      rect(ctx, cx - 14, baseY - 26, 10, 12, '#0c4a6e');
      rect(ctx, cx + 4, baseY - 26, 10, 12, '#0c4a6e');
      // Bright azure/cyan faceted crystal body
      rect(ctx, cx - 2, baseY - 50, 4, 34, '#38bdf8');
      rect(ctx, cx - 16, baseY - 36, 32, 4, '#38bdf8');
      rect(ctx, cx - 9, baseY - 42, 18, 18, '#0ea5e9');
      rect(ctx, cx - 12, baseY - 25, 7, 10, '#0284c7');
      rect(ctx, cx + 5, baseY - 25, 7, 10, '#0284c7');
      // Bright crystalline highlight facets
      rect(ctx, cx - 6, baseY - 40, 6, 8, '#bae6fd');
      rect(ctx, cx - 2, baseY - 46, 3, 12, '#e0f2fe');
      rect(ctx, cx - 2, baseY - 36, 4, 4, '#ffffff');
      const spC = 0.5 + 0.5 * Math.sin(fxTimeMs / 410 + 1.4);
      if (spC > 0.6) drawSparkle4(ctx, cx + 10, baseY - 44, 3, '#7dd3fc', '#ffffff', spC);
    }

    // --- Trophy 4 (Bottom-Right): Amethyst Furry Fox Collector Figurine ---
    {
      const cx = vx + 104;
      const baseY = ty + 156;
      // Lit amethyst-rimmed collector plinth
      bevelRect(ctx, cx - 16, baseY - 10, 32, 10, '#3b0764', '#160526');
      rect(ctx, cx - 14, baseY - 12, 28, 3, '#d8b4fe');
      // Curled fluffy crystal-amethyst tail behind/beside body
      rect(ctx, cx + 6, baseY - 28, 12, 14, '#3b0764');
      rect(ctx, cx + 7, baseY - 27, 10, 12, '#a855f7');
      rect(ctx, cx + 11, baseY - 27, 5, 5, '#f3e8ff');
      // Seated fox torso & paws
      rect(ctx, cx - 10, baseY - 30, 18, 18, '#3b0764');
      rect(ctx, cx - 9, baseY - 29, 16, 16, '#9333ea');
      rect(ctx, cx - 6, baseY - 26, 8, 12, '#e9d5ff'); // fluffy chest tuft
      // Sculpted fox head + perked pointed ears
      rect(ctx, cx - 12, baseY - 48, 22, 20, '#3b0764');
      rect(ctx, cx - 11, baseY - 47, 20, 18, '#a855f7');
      rect(ctx, cx - 9, baseY - 45, 8, 6, '#c084fc'); // glossy forehead highlight
      // Perked ears
      rect(ctx, cx - 12, baseY - 56, 7, 10, '#3b0764');
      rect(ctx, cx - 11, baseY - 55, 5, 8, '#a855f7');
      rect(ctx, cx - 10, baseY - 53, 3, 5, '#f3e8ff');
      rect(ctx, cx + 3, baseY - 56, 7, 10, '#3b0764');
      rect(ctx, cx + 4, baseY - 55, 5, 8, '#a855f7');
      rect(ctx, cx + 5, baseY - 53, 3, 5, '#f3e8ff');
      // Cute dark eyes & snout
      rect(ctx, cx - 8, baseY - 39, 3, 3, '#1e0536');
      rect(ctx, cx + 2, baseY - 39, 3, 3, '#1e0536');
      px(ctx, cx - 8, baseY - 39, '#ffffff');
      px(ctx, cx + 2, baseY - 39, '#ffffff');
      rect(ctx, cx - 5, baseY - 35, 7, 4, '#f3e8ff');
      px(ctx, cx - 2, baseY - 35, '#1e0536');
    }

    // Diagonal glass-door reflection streaks & slender center glass stile
    for (let step = 0; step < 52; step++) {
      const rx0 = vx + 6 + step * 2;
      const ry0 = vy + 108 - step * 2;
      if (rx0 < vx + vw - 8 && ry0 > vy + 2) {
        pRect(ctx, rx0, ry0, 8, 3, '#e0f2fe', 0.14);
      }
      const rx1 = vx + 30 + step * 2;
      const ry1 = vy + 176 - step * 2;
      if (rx1 < vx + vw - 8 && ry1 > vy + 4 && ry1 < vy + vh - 6) {
        pRect(ctx, rx1, ry1, 4, 3, '#ffffff', 0.11);
      }
    }
    // Thin vertical center glass-door stile & brass handle
    rect(ctx, vx + Math.floor(vw / 2) - 2, vy, 4, vh, '#3b1e0a');
    rect(ctx, vx + Math.floor(vw / 2) - 1, vy, 2, vh, '#7c4324');
    rect(ctx, vx + Math.floor(vw / 2) + 3, vy + 92, 3, 12, '#eab308');
    // Plinth base molding
    bevelRect(ctx, tx - 2, ty + th - 12, tw + 4, 12, '#4a2410', '#1c0f07');
  }

  // -------------------------------------------------------------------------
  // 3F. Spooky "404" Midnight Dormitory Door (x=1064..1196, y=160..400)
  // -------------------------------------------------------------------------
  {
    const dormPulse = 0.55 + 0.45 * Math.sin(fxTimeMs / 460);

    // Pulsing eerie violet/crimson aura around the doorway (pure stepped pixel layers)
    pRect(ctx, 1064, 172, 132, 228, '#a855f7', 0.18 * dormPulse);
    pRect(ctx, 1072, 180, 116, 216, '#f43f5e', 0.12 * dormPulse);

    // Engraved obsidian-and-gold "404" room plaque above door (x=1100..1160, y=160..184)
    drawOrnatePlaque(ctx, 1100, 160, 60, 24, '404', {
      frameCol: '#ca8a04',
      fillCol: '#2e0650',
      inlayCol: '#facc15',
      textCol: '#fef08a',
      font: 'bold 16px monospace',
      textOffsetY: 1,
    });

    // Heavy gothic obsidian-iron doorframe (x=1076..1184, y=184..394)
    bevelRect(ctx, 1076, 184, 108, 210, '#1e1035', '#090414');
    rect(ctx, 1080, 188, 100, 204, '#120824');
    // Gothic iron door leaf (x=1086..1174, y=196..392)
    bevelRect(ctx, 1086, 196, 88, 196, '#2e1650', '#090414');
    // Vertical plank seams & wood scratches
    rect(ctx, 1114, 196, 3, 196, '#170a2b');
    rect(ctx, 1143, 196, 3, 196, '#170a2b');
    // Heavy horizontal iron bands with bright violet-steel rivets
    for (const bandY of [204, 372]) {
      rect(ctx, 1086, bandY, 88, 10, '#140924');
      rect(ctx, 1088, bandY + 2, 84, 6, '#3b1c69');
      for (const rx0 of [1092, 1118, 1146, 1166]) {
        rect(ctx, rx0, bandY + 3, 4, 4, '#a78bfa');
        px(ctx, rx0, bandY + 3, '#f3e8ff');
      }
    }

    // Delicate gray pixel cobwebs in upper-left & upper-right door corners
    for (let c = 0; c < 18; c += 3) {
      pRect(ctx, 1086 + c, 196 + Math.floor(c * 0.4), 2, 1, '#cbd5e1', 0.45);
      pRect(ctx, 1086 + Math.floor(c * 0.4), 196 + c, 1, 2, '#cbd5e1', 0.45);
      pRect(ctx, 1172 - c, 196 + Math.floor(c * 0.4), 2, 1, '#cbd5e1', 0.45);
      pRect(ctx, 1172 - Math.floor(c * 0.4), 196 + c, 1, 2, '#cbd5e1', 0.45);
    }
    drawPixelLine(ctx, 1086, 212, 1102, 196, 'rgba(203,213,225,0.42)', 1);
    drawPixelLine(ctx, 1173, 212, 1157, 196, 'rgba(203,213,225,0.42)', 1);

    // Frosted gothic transom window with blinking glowing crimson eyes
    bevelRect(ctx, 1100, 216, 60, 34, '#0f0720', '#7c3aed');
    rect(ctx, 1104, 220, 52, 26, '#090314');
    // Subtle vertical iron bars
    rect(ctx, 1120, 220, 2, 26, '#2e1650');
    rect(ctx, 1138, 220, 2, 26, '#2e1650');
    // Blinking glowing crimson eyes peeking through
    if (Math.sin(fxTimeMs / 900) > -0.76) {
      const glance = Math.round(Math.sin(fxTimeMs / 1800) * 2);
      for (const ex of [1114 + glance, 1138 + glance]) {
        pRect(ctx, ex - 2, 228, 12, 9, '#be123c', 0.45);
        rect(ctx, ex, 230, 8, 5, '#f43f5e');
        rect(ctx, ex + 2, 231, 3, 3, '#fda4af');
        px(ctx, ex + 2, 231, '#ffffff');
      }
    }

    // Fluttering yellow Daoist paper talisman with red cinnabar seal calligraphy
    const flutter = Math.round(Math.sin(fxTimeMs / 380) * 1.5);
    const talX = 1142;
    const talY = 264;
    pRect(ctx, talX + 2, talY + 2, 18, 46, '#090414', 0.4);
    rect(ctx, talX, talY, 18, 26, '#facc15');
    rect(ctx, talX + flutter, talY + 26, 18, 20, '#eab308');
    rect(ctx, talX + 1, talY + 1, 16, 3, '#fef08a');
    // Intricate red cinnabar seal calligraphy
    rect(ctx, talX + 4, talY + 4, 10, 3, '#dc2626');
    rect(ctx, talX + 7, talY + 7, 4, 4, '#dc2626');
    rect(ctx, talX + 4, talY + 12, 10, 2, '#dc2626');
    rect(ctx, talX + 8, talY + 14, 2, 12, '#dc2626');
    rect(ctx, talX + 5, talY + 18, 8, 2, '#dc2626');
    rect(ctx, talX + 6 + flutter, talY + 28, 6, 2, '#b91c1c');
    rect(ctx, talX + 8 + flutter, talY + 30, 2, 10, '#b91c1c');
    rect(ctx, talX + 5 + flutter, talY + 36, 8, 2, '#b91c1c');

    // Ornate brass doorknob with glowing crimson keyhole
    bevelRect(ctx, 1094, 290, 14, 24, '#ca8a04', '#451a03');
    rect(ctx, 1096, 293, 10, 10, '#451a03');
    rect(ctx, 1097, 294, 8, 8, '#facc15');
    rect(ctx, 1098, 295, 3, 3, '#fef9c3');
    // Glowing crimson keyhole
    pRect(ctx, 1097, 304, 8, 9, '#f43f5e', 0.45 * dormPulse);
    rect(ctx, 1099, 305, 4, 6, '#f43f5e');
    px(ctx, 1100, 306, '#ffe4e6');

    // Rising violet & rose ghostly embers around the door
    for (let wi = 0; wi < 5; wi++) {
      const lift = (fxTimeMs * 0.052 + wi * 44) % 196;
      const wy = 382 - lift;
      const wx = 1078 + wi * 24 + Math.sin(fxTimeMs / 420 + wi * 1.9) * 8;
      const col = wi % 2 === 0 ? '#e879f9' : '#fda4af';
      const a = Math.sin((lift / 196) * Math.PI);
      pRect(ctx, wx, wy, 4, 4, col, a * 0.85);
      pRect(ctx, wx + 1, wy + 4, 2, 4, col, a * 0.4);
      pRect(ctx, wx + 1, wy + 1, 2, 2, '#ffffff', a * 0.8);
    }
  }

  // -------------------------------------------------------------------------
  // 3G. Cozy Plush Loft Floor Pillows & Stargazing Lounge Nooks
  // -------------------------------------------------------------------------
  {
    // Left Gaming Lounge Nook (x=244..364, y=496..584) — cleanly left of central rug
    drawPlushFloorPillow(ctx, 294, 542, 34, 20, '#d97706', '#451a03', '#fef08a', '#fef3c7');
    drawPlushFloorPillow(ctx, 328, 520, 24, 15, '#e11d48', '#4c0519', '#fda4af', '#ffe4e6');
    // Tiny retro handheld & comic magazine resting beside the gaming cushions
    pRect(ctx, 252, 562, 26, 14, '#1c0f07', 0.25);
    bevelRect(ctx, 250, 558, 26, 14, '#fef08a', '#713f12');
    rect(ctx, 254, 561, 10, 8, '#38bdf8');
    rect(ctx, 266, 562, 6, 2, '#f43f5e');
    rect(ctx, 266, 566, 5, 2, '#78350f');

    // Right Stargazing Nook (x=910..1026, y=506..588) — cleanly right of central rug
    drawPlushFloorPillow(ctx, 962, 544, 34, 20, '#312e81', '#0f172a', '#facc15', '#818cf8');
    // Delicate golden embroidered star right beside tuft on stargazing pillow
    drawSparkle4(ctx, 946, 538, 3, '#facc15', '#fef9c3', 0.9);
    drawSparkle4(ctx, 978, 536, 2, '#fde047', '#ffffff', 0.85);
    drawPlushFloorPillow(ctx, 994, 522, 23, 14, '#fef3c7', '#78350f', '#eab308', '#fde68a');
    // Open leather-bound Star Atlas notebook resting on floor beside cushion
    pRect(ctx, 916, 562, 34, 18, '#1c0f07', 0.26);
    bevelRect(ctx, 914, 558, 34, 18, '#5c2d16', '#1c0f07');
    rect(ctx, 917, 560, 13, 14, '#fefce8');
    rect(ctx, 932, 560, 13, 14, '#fefce8');
    rect(ctx, 920, 563, 7, 6, '#1e3a8a');
    px(ctx, 922, 565, '#fde047');
    px(ctx, 925, 567, '#ffffff');
    rect(ctx, 935, 563, 7, 2, '#92400e');
    rect(ctx, 935, 567, 6, 2, '#92400e');
    rect(ctx, 930, 574, 2, 6, '#dc2626'); // Tiny crimson ribbon bookmark
  }

  } finally {
    ctx.restore();
  }
}


// ===========================================================================
// 4. SUNROOM — CELESTIAL OBSERVATORY & GRAND EXHIBITION GALLERY (1280x720)
// ===========================================================================

function drawObservatoryCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  tint: string,
  shadow: string
): void {
  const puffs: readonly (readonly [number, number, number, number])[] = [
    [0, 0, 56, 22],
    [-34, 8, 44, 18],
    [34, 8, 44, 18],
    [-14, -12, 42, 20],
    [16, -8, 36, 18],
  ];
  for (const [ox, oy, pw, ph] of puffs) {
    rect(ctx, cx + ox * scale, cy + oy * scale + 4, pw * scale, ph * scale, shadow);
  }
  for (const [ox, oy, pw, ph] of puffs) {
    rect(ctx, cx + ox * scale, cy + oy * scale, pw * scale, ph * scale, tint);
    rect(ctx, cx + ox * scale + 4, cy + oy * scale, pw * scale - 8, 5 * scale, '#ffffff');
  }
}

function drawBrassWallSconce(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  skyMode: 'day' | 'sunset' | 'night',
  timeMs: number,
  phase: number
): void {
  const pulse = 0.88 + 0.12 * Math.sin(timeMs / 460 + phase);
  const glowBoost = skyMode === 'night' ? 1.35 : skyMode === 'sunset' ? 1.15 : 0.72;

  // Soft concentric layered pixel warmth halo (pure integer fillRect glow)
  drawPixelEllipse(ctx, x, y - 6, 28, 24, '#f59e0b', 0.06 * glowBoost * pulse);
  drawPixelEllipse(ctx, x, y - 6, 18, 16, '#fbbf24', 0.12 * glowBoost * pulse);
  drawPixelEllipse(ctx, x, y - 6, 11, 10, '#fef08a', 0.18 * glowBoost * pulse);

  // Carved mahogany & brass wall backplate
  bevelRect(ctx, x - 5, y + 2, 10, 22, '#92400e', '#2a1508');
  rect(ctx, x - 3, y + 5, 6, 16, '#ca8a04');
  px(ctx, x - 1, y + 7, '#fef9c3');
  px(ctx, x - 1, y + 18, '#fef9c3');
  // Curved brass swan-neck arm & cup holder
  rect(ctx, x - 2, y - 1, 4, 8, '#eab308');
  rect(ctx, x - 6, y - 2, 12, 3, '#b45309');
  rect(ctx, x - 5, y - 2, 10, 1, '#fef08a');
  // Frosted glowing amber lantern globe
  drawPixelEllipse(ctx, x, y - 9, 7, 8, '#78350f');
  drawPixelEllipse(ctx, x, y - 9, 6, 7, '#f59e0b');
  drawPixelEllipse(ctx, x, y - 10, 4, 5, '#fef08a');
  rect(ctx, x - 2, y - 12, 3, 3, '#ffffff');
  // Tiny brass finial cap
  rect(ctx, x - 3, y - 18, 6, 2, '#ca8a04');
  px(ctx, x, y - 20, '#fef08a');
}

function drawZodiacCompassRug(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  timeMs: number
): void {
  // Grounded rug shadow on dark walnut parquet
  drawPixelEllipse(ctx, cx + 3, cy + 5, rx + 5, ry + 3, '#0b0603', 0.36);
  // Outer antique-gold braided fringe ring & deep burgundy velvet welt
  drawPixelEllipse(ctx, cx, cy, rx + 2, ry + 2, '#451a03');
  drawPixelEllipse(ctx, cx, cy, rx, ry, '#991b1b');
  drawPixelEllipse(ctx, cx, cy, rx - 5, ry - 3, '#ca8a04');
  drawPixelEllipse(ctx, cx, cy, rx - 8, ry - 4, '#17153b');
  drawPixelEllipse(ctx, cx, cy, rx - 14, ry - 6, '#1e1b4b');

  // Outer zodiac ring inlaid gold track + 12 gold zodiac division ticks & glowing stars
  drawPixelEllipse(ctx, cx, cy, rx - 24, ry - 11, '#ca8a04');
  drawPixelEllipse(ctx, cx, cy, rx - 27, ry - 12, '#1e1b4b');
  drawPixelEllipse(ctx, cx, cy, rx - 54, ry - 22, '#a16207');
  drawPixelEllipse(ctx, cx, cy, rx - 57, ry - 23, '#17153b');

  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const x1 = cx + Math.round(Math.cos(ang) * (rx - 52));
    const y1 = cy + Math.round(Math.sin(ang) * (ry - 21));
    const x2 = cx + Math.round(Math.cos(ang) * (rx - 26));
    const y2 = cy + Math.round(Math.sin(ang) * (ry - 12));
    drawPixelLine(ctx, x1, y1, x2, y2, '#ca8a04', 2);

    // Mid-sector golden zodiac glyph star dot
    const midAng = ((i + 0.5) / 12) * Math.PI * 2;
    const gx = cx + Math.round(Math.cos(midAng) * (rx - 39));
    const gy = cy + Math.round(Math.sin(midAng) * (ry - 16));
    const tw = 0.65 + 0.35 * Math.sin(timeMs / 620 + i * 0.9);
    drawSparkle4(ctx, gx, gy, 2, '#facc15', '#fef9c3', tw);
  }

  // Ornate 8-point gold & ivory compass star rose inlaid at rug center
  const minorPts: readonly (readonly [number, number])[] = [
    [-72, -26], [72, -26], [-72, 26], [72, 26],
  ];
  for (const [dx, dy] of minorPts) {
    drawPixelLine(ctx, cx, cy, cx + dx, cy + dy, '#b45309', 4);
    drawPixelLine(ctx, cx, cy, cx + dx, cy + dy, '#fde047', 2);
  }
  const majorPts: readonly (readonly [number, number])[] = [
    [-124, 0], [124, 0], [0, -42], [0, 42],
  ];
  for (const [dx, dy] of majorPts) {
    drawPixelLine(ctx, cx, cy, cx + dx, cy + dy, '#78350f', 6);
    drawPixelLine(ctx, cx, cy, cx + dx, cy + dy, '#eab308', 4);
    drawPixelLine(ctx, cx, cy, cx + dx, cy + dy, '#fef9c3', 1);
  }
  // Center gilded sunburst medallion
  drawPixelEllipse(ctx, cx, cy, 24, 10, '#78350f');
  drawPixelEllipse(ctx, cx, cy, 21, 8, '#eab308');
  drawPixelEllipse(ctx, cx, cy, 14, 5, '#fef08a');
  drawPixelEllipse(ctx, cx, cy, 6, 3, '#312e81');
  px(ctx, cx, cy, '#ffffff');
}

/**
 * Landmark 1 (Left x=148..388, y=166..398):
 * 传奇兵器与奖杯红丝绒展柜 (Mahogany & Crimson Velvet Trophy & Legendary Weapon Cabinet)
 */
function drawTrophyVelvetCabinet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  timeMs: number
): void {
  // Floor & wall contact shadows
  pRect(ctx, x + 6, y + h - 4, w - 4, 10, '#090503', 0.42);
  pRect(ctx, x + 5, y + 6, w, h - 6, '#140a04', 0.32);

  // Carved pediment crest crown above cabinet
  bevelRect(ctx, x + 68, y - 14, w - 136, 16, '#5c2d16', '#210e05');
  bevelRect(ctx, x + 84, y - 20, w - 168, 10, '#7c4d2b', '#210e05');
  // Golden crest medallion at pediment apex
  drawPixelEllipse(ctx, x + w / 2, y - 9, 14, 7, '#78350f');
  drawPixelEllipse(ctx, x + w / 2, y - 9, 11, 5, '#facc15');
  px(ctx, x + w / 2 - 2, y - 10, '#ffffff');
  px(ctx, x + w / 2, y - 9, '#dc2626');

  // --- LIVE STORY DUNGEON TROPHY PEDESTALS ON CABINET CORNICE (Zero shadowBlur!) ---
  {
    const cleared = getClearedStoryBooksCached();
    const hasGaokao = cleared.includes('gaokao');
    const hasZhenjia = cleared.includes('zhenjiaqianjin');
    const hasMoshi = cleared.includes('moshi');
    const tw = 0.5 + 0.5 * Math.sin(timeMs / 360);

    // Left Cornice Pedestal: 723分反杀状元匾 (《重启高三》)
    const lx = x + 32;
    const ly = y - 2;
    bevelRect(ctx, lx - 18, ly - 5, 36, 6, '#3b1e0a', '#1c0f07');
    if (hasGaokao) {
      drawPixelEllipse(ctx, lx, ly - 16, 22, 12, '#fde047', 0.16 + tw * 0.08);
      bevelRect(ctx, lx - 16, ly - 24, 32, 18, '#7f1d1d', '#eab308');
      rect(ctx, lx - 14, ly - 22, 28, 14, '#991b1b');
      rect(ctx, lx - 10, ly - 18, 20, 4, '#fef08a');
      rect(ctx, lx - 6, ly - 12, 12, 3, '#fde047');
      if (tw > 0.55) drawSparkle4(ctx, lx - 13, ly - 22, 3, '#fde047', '#ffffff', tw);
    } else {
      bevelRect(ctx, lx - 14, ly - 20, 28, 14, '#292524', '#44403c');
      rect(ctx, lx - 8, ly - 15, 16, 3, '#57534e');
    }

    // Center Pediment Crown Pedestal: 昭盛控股金印 (《真假千金》)
    const cx = x + w / 2;
    const cy = y - 20;
    if (hasZhenjia) {
      drawPixelEllipse(ctx, cx, cy - 12, 20, 14, '#c084fc', 0.18 + tw * 0.08);
      bevelRect(ctx, cx - 12, cy - 12, 24, 12, '#ca8a04', '#78350f');
      rect(ctx, cx - 10, cy - 10, 20, 8, '#facc15');
      rect(ctx, cx - 6, cy - 18, 12, 6, '#fef08a');
      rect(ctx, cx - 3, cy - 22, 6, 4, '#a855f7'); // Amethyst finial
      px(ctx, cx - 1, cy - 21, '#ffffff');
      if (tw > 0.5) drawSparkle4(ctx, cx + 10, cy - 18, 3, '#e9d5ff', '#ffffff', tw);
    }

    // Right Cornice Pedestal: 曙光钢铁盾 (《末世重生》)
    const rx = x + w - 32;
    const ry = y - 2;
    bevelRect(ctx, rx - 18, ry - 5, 36, 6, '#3b1e0a', '#1c0f07');
    if (hasMoshi) {
      drawPixelEllipse(ctx, rx, ry - 16, 20, 12, '#38bdf8', 0.16 + tw * 0.08);
      rect(ctx, rx - 11, ry - 25, 22, 14, '#334155');
      rect(ctx, rx - 9, ry - 23, 18, 11, '#94a3b8');
      rect(ctx, rx - 7, ry - 21, 14, 8, '#0f766e');
      rect(ctx, rx - 7, ry - 11, 14, 4, '#64748b');
      rect(ctx, rx - 3, ry - 7, 6, 3, '#cbd5e1');
      drawSparkle4(ctx, rx, ry - 17, 4, '#fbbf24', '#fef9c3', 1);
      if (tw > 0.6) drawSparkle4(ctx, rx + 11, ry - 23, 3, '#7dd3fc', '#ffffff', tw);
    } else {
      rect(ctx, rx - 9, ry - 22, 18, 14, '#292524');
      rect(ctx, rx - 5, ry - 18, 10, 6, '#44403c');
    }
  }

  // Heavy outer carved mahogany cabinet frame & overhanging cornice molding
  drawWoodPanel(ctx, x, y, w, h, '#5c2d16', '#1e0d05', true);
  bevelRect(ctx, x - 6, y, w + 12, 12, '#7c4d2b', '#1e0d05');
  rect(ctx, x - 4, y + 2, w + 8, 2, '#d4a373');
  rect(ctx, x - 4, y + 10, w + 8, 2, '#ca8a04'); // Gold cornice inlay strip

  // Lower walnut drawer plinth base (y + 178 .. y + h)
  const baseTop = y + 178;
  drawWoodPanel(ctx, x + 4, baseTop, w - 8, h - 180, '#4a2310', '#1e0d05', false);
  rect(ctx, x + 4, baseTop, w - 8, 3, '#ca8a04');
  // Two recessed drawer panels with brass pulls
  for (const dx0 of [x + 12, x + w / 2 + 4]) {
    const dw = w / 2 - 16;
    bevelRect(ctx, dx0, baseTop + 8, dw, 36, '#5c2d16', '#210e05');
    rect(ctx, dx0 + 4, baseTop + 12, dw - 8, 28, '#3f1d0c');
    // Brass pull handle
    rect(ctx, dx0 + dw / 2 - 10, baseTop + 23, 20, 5, '#78350f');
    rect(ctx, dx0 + dw / 2 - 9, baseTop + 24, 18, 3, '#eab308');
    rect(ctx, dx0 + dw / 2 - 7, baseTop + 24, 6, 1, '#fef9c3');
  }
  // Gleaming centered brass exhibition nameplate on plinth
  drawOrnatePlaque(ctx, x + w / 2 - 58, baseTop + 12, 116, 26, '传奇兵器 · 奖杯', {
    frameCol: '#92400e',
    fillCol: '#fef08a',
    inlayCol: '#eab308',
    textCol: '#451a03',
    font: 'bold 13px "Microsoft YaHei", sans-serif',
  });

  // Illuminated Crimson Velvet Display Vitrine Interior (x+10..x+w-10, y+16..y+174)
  const vx = x + 10;
  const vy = y + 16;
  const vw = w - 20;
  const vh = 158;
  rect(ctx, vx, vy, vw, vh, '#450a0a');
  rect(ctx, vx + 2, vy + 2, vw - 4, vh - 4, '#7f1d1d');
  // Pleated crimson velvet drapery vertical folds
  for (let fx = vx + 6; fx < vx + vw - 6; fx += 12) {
    pRect(ctx, fx, vy + 3, 5, vh - 6, '#991b1b', 0.65);
    pRect(ctx, fx + 5, vy + 3, 3, vh - 6, '#5c0f14', 0.55);
  }
  // Twin warm museum spotlight cones from top bar
  for (const sx of [vx + 56, vx + vw - 56]) {
    rect(ctx, sx - 12, vy + 2, 24, 4, '#ca8a04');
    rect(ctx, sx - 8, vy + 4, 16, 2, '#fef9c3');
    for (let step = 0; step < 18; step++) {
      const cw = 18 + step * 5;
      pRect(ctx, sx - cw / 2, vy + 6 + step * 8, cw, 8, '#fef08a', Math.max(0.015, 0.14 - step * 0.007));
    }
  }

  // 2 horizontal thick tempered-glass display shelves (creating 3 richly stocked exhibition tiers!)
  const shelfYs = [vy + 54, vy + 108] as const;
  for (const sy of shelfYs) {
    pRect(ctx, vx + 2, sy + 4, vw - 4, 4, '#2a0505', 0.45);
    rect(ctx, vx + 2, sy, vw - 4, 4, '#94a3b8');
    rect(ctx, vx + 2, sy, vw - 4, 2, '#e0f2fe');
    // Brass shelf brackets
    rect(ctx, vx + 4, sy + 3, 8, 5, '#ca8a04');
    rect(ctx, vx + vw - 12, sy + 3, 8, 5, '#ca8a04');
  }

  // --- TIER 1 LEFT: Miniature Glowing Legendary Pixel Starblade Sword (on twin brass cradles) ---
  {
    const sx = vx + 14;
    const sy = vy + 24;
    // Brass cradle stands
    rect(ctx, sx + 14, sy + 20, 6, 10, '#ca8a04');
    rect(ctx, sx + 68, sy + 20, 6, 10, '#ca8a04');
    rect(ctx, sx + 10, sy + 28, 14, 3, '#78350f');
    rect(ctx, sx + 64, sy + 28, 14, 3, '#78350f');
    // Sword pommel, wrapped leather hilt & gilded winged crossguard
    rect(ctx, sx + 4, sy + 12, 6, 6, '#eab308');
    px(ctx, sx + 6, sy + 14, '#fef9c3');
    rect(ctx, sx + 10, sy + 13, 12, 4, '#451a03');
    rect(ctx, sx + 12, sy + 14, 8, 2, '#92400e');
    rect(ctx, sx + 22, sy + 6, 5, 18, '#78350f');
    rect(ctx, sx + 23, sy + 7, 3, 16, '#facc15');
    px(ctx, sx + 24, sy + 14, '#38bdf8'); // Sapphire hilt gem
    // Faceted glowing sapphire-silver legendary blade
    rect(ctx, sx + 27, sy + 11, 56, 8, '#0c4a6e');
    rect(ctx, sx + 27, sy + 12, 54, 6, '#38bdf8');
    rect(ctx, sx + 27, sy + 12, 50, 3, '#bae6fd');
    rect(ctx, sx + 27, sy + 13, 44, 1, '#ffffff');
    // Tapered razor sword tip
    rect(ctx, sx + 81, sy + 12, 5, 6, '#7dd3fc');
    rect(ctx, sx + 86, sy + 13, 4, 4, '#e0f2fe');
    rect(ctx, sx + 90, sy + 14, 3, 2, '#ffffff');
    // Animated starlight glint sliding along blade
    const glintX = sx + 32 + Math.floor(((timeMs * 0.045) % 52));
    drawSparkle4(ctx, glintX, sy + 14, 4, '#7dd3fc', '#ffffff', 0.92);
  }

  // --- TIER 1 RIGHT: Grand Golden Championship Trophy Cup ---
  {
    const tx = vx + 158;
    const ty = vy + 10;
    // Stepped dark walnut trophy plinth
    bevelRect(ctx, tx - 16, ty + 35, 32, 9, '#3b1e0a', '#1c0f07');
    rect(ctx, tx - 10, ty + 38, 20, 4, '#eab308');
    // Trophy stem & flared base
    rect(ctx, tx - 8, ty + 31, 16, 4, '#ca8a04');
    rect(ctx, tx - 3, ty + 24, 6, 8, '#eab308');
    // Curved golden laurel handles
    rect(ctx, tx - 17, ty + 9, 6, 13, '#b45309');
    rect(ctx, tx - 15, ty + 11, 3, 9, '#7f1d1d');
    rect(ctx, tx + 11, ty + 9, 6, 13, '#b45309');
    rect(ctx, tx + 12, ty + 11, 3, 9, '#7f1d1d');
    // Sculpted gleaming gold chalice bowl
    rect(ctx, tx - 12, ty + 5, 24, 18, '#78350f');
    rect(ctx, tx - 11, ty + 6, 22, 16, '#eab308');
    rect(ctx, tx - 9, ty + 7, 7, 13, '#fde047');
    rect(ctx, tx - 7, ty + 8, 3, 10, '#ffffff');
    rect(ctx, tx + 4, ty + 7, 6, 14, '#ca8a04');
    // Rim & ruby centerpiece gem
    rect(ctx, tx - 13, ty + 4, 26, 3, '#fef08a');
    rect(ctx, tx - 2, ty + 12, 4, 4, '#e11d48');
    px(ctx, tx - 1, ty + 12, '#fda4af');
    const cupTw = 0.5 + 0.5 * Math.sin(timeMs / 410);
    if (cupTw > 0.6) drawSparkle4(ctx, tx - 10, ty + 6, 3, '#fde047', '#ffffff', cupTw);
  }

  // --- TIER 2 LEFT: Pulsing Abyssal Relic Orb on Bronze Claw Pedestal ---
  {
    const ox = vx + 52;
    const oy = vy + 78;
    const orbPulse = 0.72 + 0.28 * Math.sin(timeMs / 390);
    // Layered violet/cyan crystal aura (pure integer fillRect glow)
    drawPixelEllipse(ctx, ox, oy, 22, 18, '#a855f7', 0.16 * orbPulse);
    drawPixelEllipse(ctx, ox, oy, 15, 14, '#22d3ee', 0.22 * orbPulse);
    // Sculpted bronze claw pedestal
    bevelRect(ctx, ox - 12, oy + 20, 24, 10, '#78350f', '#2a1508');
    rect(ctx, ox - 6, oy + 14, 12, 6, '#b45309');
    drawPixelLine(ctx, ox - 8, oy + 15, ox - 12, oy + 6, '#eab308', 2);
    drawPixelLine(ctx, ox + 8, oy + 15, ox + 12, oy + 6, '#eab308', 2);
    // Faceted glowing Abyssal Orb
    drawPixelEllipse(ctx, ox, oy, 12, 12, '#3b0764');
    drawPixelEllipse(ctx, ox, oy, 10, 10, '#7e22ce');
    drawPixelEllipse(ctx, ox - 2, oy - 2, 7, 7, '#a855f7');
    drawPixelEllipse(ctx, ox - 3, oy - 3, 4, 4, '#67e8f9');
    rect(ctx, ox - 5, oy - 6, 3, 3, '#ffffff');
    // Tiny orbiting mystic rune mote
    const mAng = timeMs / 520;
    const mx = ox + Math.round(Math.cos(mAng) * 16);
    const my = oy + Math.round(Math.sin(mAng) * 8);
    rect(ctx, mx - 1, my - 1, 3, 3, '#fef08a');
  }

  // --- TIER 2 RIGHT: Royal Pixel Crown & Explorer's Golden Compass ---
  {
    const cx0 = vx + 132;
    const cy0 = vy + 82;
    // Crimson velvet pillow beneath royal crown
    drawPixelEllipse(ctx, cx0, cy0 + 20, 18, 6, '#4c0519');
    drawPixelEllipse(ctx, cx0, cy0 + 18, 16, 5, '#be123c');
    // 3-spired golden pixel crown
    rect(ctx, cx0 - 12, cy0 + 8, 24, 10, '#78350f');
    rect(ctx, cx0 - 11, cy0 + 9, 22, 8, '#eab308');
    rect(ctx, cx0 - 11, cy0 + 2, 5, 8, '#facc15');
    rect(ctx, cx0 - 3, cy0, 6, 10, '#fef08a');
    rect(ctx, cx0 + 6, cy0 + 2, 5, 8, '#facc15');
    px(ctx, cx0 - 9, cy0 + 1, '#ffffff');
    px(ctx, cx0, cy0 - 1, '#38bdf8');
    px(ctx, cx0 + 8, cy0 + 1, '#ffffff');
    rect(ctx, cx0 - 2, cy0 + 11, 4, 4, '#e11d48');
    // Golden Explorer Compass standing beside crown
    const gx = vx + 184;
    const gy = vy + 90;
    drawPixelEllipse(ctx, gx, gy, 13, 13, '#451a03');
    drawPixelEllipse(ctx, gx, gy, 11, 11, '#eab308');
    drawPixelEllipse(ctx, gx, gy, 8, 8, '#fef3c7');
    drawPixelLine(ctx, gx - 5, gy + 3, gx + 5, gy - 3, '#dc2626', 2);
    px(ctx, gx, gy, '#1e293b');
    rect(ctx, gx - 3, gy - 16, 6, 4, '#ca8a04');
  }

  // --- TIER 3 LEFT: Ancient Knight Kite Shield & Glowing Ruby Gem Cluster ---
  {
    const shx = vx + 44;
    const shy = vy + 120;
    // Knight kite shield with silver trim & golden star crest
    rect(ctx, shx - 13, shy, 26, 22, '#334155');
    rect(ctx, shx - 11, shy + 2, 22, 18, '#cbd5e1');
    rect(ctx, shx - 9, shy + 4, 18, 15, '#1d4ed8');
    rect(ctx, shx - 9, shy + 22, 18, 6, '#334155');
    rect(ctx, shx - 7, shy + 22, 14, 5, '#cbd5e1');
    rect(ctx, shx - 4, shy + 27, 8, 4, '#334155');
    rect(ctx, shx - 2, shy + 27, 4, 3, '#cbd5e1');
    // Golden star emblem on shield
    drawSparkle4(ctx, shx, shy + 13, 5, '#eab308', '#fef9c3', 1);
    // Glowing ruby crystal cluster beside shield
    const rx = vx + 82;
    const ry = vy + 136;
    rect(ctx, rx - 6, ry + 4, 8, 12, '#881337');
    rect(ctx, rx - 5, ry + 5, 6, 10, '#f43f5e');
    rect(ctx, rx - 4, ry + 6, 2, 6, '#fda4af');
    rect(ctx, rx + 2, ry - 4, 10, 20, '#881337');
    rect(ctx, rx + 3, ry - 3, 8, 18, '#e11d48');
    rect(ctx, rx + 4, ry - 2, 3, 12, '#ffe4e6');
    rect(ctx, rx + 11, ry + 6, 7, 10, '#9f1239');
    rect(ctx, rx + 12, ry + 7, 5, 8, '#fb7185');
  }

  // --- TIER 3 RIGHT: Golden Dragon Statuette & Achievement Medal Ribbon ---
  {
    const dx = vx + 148;
    const dy = vy + 122;
    // Stepped obsidian base + golden pixel dragon silhouette
    bevelRect(ctx, dx - 18, dy + 24, 36, 8, '#1e293b', '#09071a');
    rect(ctx, dx - 12, dy + 14, 24, 10, '#b45309');
    rect(ctx, dx - 10, dy + 12, 18, 10, '#eab308');
    rect(ctx, dx - 14, dy + 4, 10, 12, '#facc15'); // Dragon neck & head
    rect(ctx, dx - 17, dy + 6, 6, 4, '#fef08a'); // Snout
    px(ctx, dx - 12, dy + 7, '#ef4444'); // Ruby eye
    // Raised golden dragon wings
    rect(ctx, dx - 2, dy + 2, 14, 10, '#ca8a04');
    rect(ctx, dx, dy + 3, 10, 6, '#fde047');
    rect(ctx, dx + 10, dy + 16, 8, 5, '#eab308'); // Curled tail
    // Achievement crimson-gold medal pinned on velvet right
    const mx = vx + 194;
    const my = vy + 126;
    rect(ctx, mx - 5, my - 6, 10, 14, '#dc2626');
    rect(ctx, mx - 2, my - 6, 4, 14, '#fde047');
    drawPixelEllipse(ctx, mx, my + 12, 8, 8, '#78350f');
    drawPixelEllipse(ctx, mx, my + 12, 6, 6, '#facc15');
    px(ctx, mx - 2, my + 10, '#ffffff');
  }

  // Front glass doors vertical center mullion + brass lock + diagonal glass reflection sheen!
  rect(ctx, x + w / 2 - 3, vy, 6, vh, '#3b1e0a');
  rect(ctx, x + w / 2 - 2, vy, 4, vh, '#7c4d2b');
  rect(ctx, x + w / 2 - 2, vy + 74, 5, 14, '#eab308');
  px(ctx, x + w / 2, vy + 79, '#3b1e0a');
  // Crisp diagonal museum glass reflection streaks
  for (let s = 0; s < 26; s++) {
    pRect(ctx, vx + 14 + s * 3, vy + 8 + s * 5, 14, 5, '#ffffff', 0.08);
    pRect(ctx, vx + 124 + s * 3, vy + 12 + s * 5, 10, 5, '#ffffff', 0.07);
  }
  // 4 corner antique brass trim brackets
  for (const [bx, by] of [[vx, vy], [vx + vw - 8, vy], [vx, vy + vh - 8], [vx + vw - 8, vy + vh - 8]]) {
    rect(ctx, bx, by, 8, 3, '#eab308');
    rect(ctx, bx, by, 3, 8, '#eab308');
    px(ctx, bx + 1, by + 1, '#fef9c3');
  }
}

/**
 * Landmark 2 (Center-Left x=400..582, y=182..398):
 * 海洋贝壳与水族标本展柜 (Illuminated Turquoise Marine Shell & Koi Specimen Vitrine)
 */
function drawMarineSpecimenCabinet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  timeMs: number
): void {
  pRect(ctx, x + 5, y + h - 4, w - 4, 10, '#090503', 0.42);
  pRect(ctx, x + 4, y + 6, w, h - 6, '#0d0704', 0.3);

  // Scalloped marine brass-shell pediment crest on top
  bevelRect(ctx, x + 44, y - 10, w - 88, 12, '#4a2c19', '#1e0d05');
  drawPixelEllipse(ctx, x + w / 2, y - 5, 16, 7, '#0e7490');
  drawPixelEllipse(ctx, x + w / 2, y - 6, 12, 5, '#38bdf8');
  px(ctx, x + w / 2 - 2, y - 7, '#e0f2fe');

  // Outer carved dark-teak & brass vitrine shell
  drawWoodPanel(ctx, x, y, w, h, '#4a2c19', '#1c0f07', true);
  bevelRect(ctx, x - 4, y, w + 8, 10, '#6b3c1c', '#1c0f07');
  rect(ctx, x - 2, y + 8, w + 4, 2, '#ca8a04');

  // Illuminated Turquoise-Aqua Backlit Curio Interior (x+10..x+w-10, y+14..y+162)
  const ix = x + 10;
  const iy = y + 14;
  const iw = w - 20;
  const ih = 148;
  rect(ctx, ix, iy, iw, ih, '#062c3b');
  rect(ctx, ix + 2, iy + 2, iw - 4, ih - 4, '#0c4a6e');
  rect(ctx, ix + 4, iy + 4, iw - 8, 66, '#0e7490');
  // Subtle animated underwater turquoise caustic bands inside display backplane
  for (let cy = iy + 10; cy < iy + ih - 12; cy += 18) {
    const shift = Math.round(Math.sin(timeMs / 950 + cy * 0.08) * 8);
    pRect(ctx, ix + 12 + shift, cy, iw - 32, 4, '#67e8f9', 0.12);
  }
  // Top aqua LED bar
  rect(ctx, ix + 16, iy + 2, iw - 32, 3, '#a5f3fc');

  // Tempered glass mid shelf
  const shelfY = iy + 68;
  rect(ctx, ix + 2, shelfY, iw - 4, 4, '#94a3b8');
  rect(ctx, ix + 2, shelfY, iw - 4, 2, '#cffafe');

  // --- TOP SHELF: Spiral Rainbow Conch + Glowing Coral Starfish + Crimson Branching Coral ---
  // 1. Spiral Rainbow Mother-of-Pearl Conch (left)
  {
    const cx = ix + 30;
    const cy = shelfY - 18;
    drawPixelEllipse(ctx, cx, cy + 14, 16, 4, '#083344', 0.45);
    drawPixelEllipse(ctx, cx, cy + 2, 16, 13, '#701a75');
    drawPixelEllipse(ctx, cx - 1, cy + 1, 14, 11, '#f472b6');
    drawPixelEllipse(ctx, cx - 3, cy - 1, 10, 8, '#fbcfe8');
    drawPixelEllipse(ctx, cx + 6, cy + 3, 7, 7, '#c084fc');
    drawPixelEllipse(ctx, cx + 9, cy + 4, 4, 5, '#fef08a');
    // Spire tip & mother-of-pearl sheen ribs
    rect(ctx, cx - 19, cy - 1, 6, 5, '#f9a8d4');
    rect(ctx, cx - 22, cy, 4, 3, '#fce7f3');
    rect(ctx, cx - 7, cy - 6, 5, 2, '#ffffff');
    px(ctx, cx + 2, cy - 4, '#67e8f9');
  }
  // 2. Glowing Coral-Gold 5-Point Starfish (center)
  {
    const sx = ix + 82;
    const sy = shelfY - 22;
    const stPulse = 0.78 + 0.22 * Math.sin(timeMs / 480);
    drawPixelEllipse(ctx, sx, sy, 17, 15, '#fb923c', 0.16 * stPulse);
    const arms: readonly (readonly [number, number])[] = [
      [0, -14], [14, -4], [9, 13], [-9, 13], [-14, -4],
    ];
    for (const [ax, ay] of arms) {
      drawPixelLine(ctx, sx, sy, sx + ax, sy + ay, '#7c2d12', 6);
      drawPixelLine(ctx, sx, sy, sx + ax, sy + ay, '#f97316', 4);
      drawPixelLine(ctx, sx, sy, sx + Math.round(ax * 0.75), sy + Math.round(ay * 0.75), '#fdba74', 2);
    }
    drawPixelEllipse(ctx, sx, sy, 6, 6, '#fb923c');
    px(ctx, sx, sy, '#fef08a');
    px(ctx, sx, sy - 7, '#fef08a');
    px(ctx, sx + 7, sy - 2, '#fef08a');
  }
  // 3. Branching Crimson Sea Coral Fan (right)
  {
    const kx = ix + 132;
    const ky = shelfY - 2;
    // Driftwood base block
    rect(ctx, kx - 14, ky - 4, 28, 4, '#5c2d16');
    // Multi-forked sculpted coral branches
    const branches: readonly (readonly [number, number, number, number])[] = [
      [0, -4, 0, -28],
      [0, -14, -14, -34],
      [-8, -24, -18, -42],
      [0, -16, 13, -36],
      [8, -26, 17, -44],
      [0, -24, -6, -42],
      [0, -24, 7, -40],
    ];
    for (const [x0, y0, x1, y1] of branches) {
      drawPixelLine(ctx, kx + x0, ky + y0, kx + x1, ky + y1, '#881337', 5);
      drawPixelLine(ctx, kx + x0, ky + y0, kx + x1, ky + y1, '#f43f5e', 3);
      drawPixelLine(ctx, kx + x0, ky + y0 - 1, kx + x1, ky + y1 - 1, '#fda4af', 1);
    }
  }

  // --- MIDDLE SHELF: Illuminated Glass Specimen Koi/Lanternfish Tank + Iridescent Pearl Clam ---
  // 1. Illuminated Glass Specimen Aquarium Jar (left-center)
  {
    const jx = ix + 10;
    const jy = shelfY + 12;
    const jw = 88;
    const jh = 60;
    // Brass jar cap & pedestal base
    bevelRect(ctx, jx + 6, jy - 5, jw - 12, 7, '#ca8a04', '#451a03');
    rect(ctx, jx + 12, jy - 3, jw - 24, 2, '#fef08a');
    bevelRect(ctx, jx + 2, jy + jh - 4, jw - 4, 7, '#b45309', '#451a03');
    // Thick glowing cyan water glass tank
    bevelRect(ctx, jx, jy, jw, jh - 3, '#38bdf8', '#083344');
    rect(ctx, jx + 3, jy + 3, jw - 6, jh - 9, '#0284c7');
    rect(ctx, jx + 4, jy + 4, jw - 8, 22, '#0ea5e9');
    // Fine sand floor & swaying green pixel kelp fronds
    rect(ctx, jx + 3, jy + jh - 12, jw - 6, 6, '#d97706');
    rect(ctx, jx + 5, jy + jh - 11, jw - 10, 3, '#fde68a');
    const kelpSway = Math.round(Math.sin(timeMs / 680) * 2);
    for (const kx0 of [jx + 14, jx + 24, jx + jw - 16]) {
      drawPixelLine(ctx, kx0, jy + jh - 12, kx0 + kelpSway, jy + 18, '#14532d', 4);
      drawPixelLine(ctx, kx0, jy + jh - 12, kx0 + kelpSway, jy + 18, '#22c55e', 2);
    }
    // Animated Miniature Preserved Koi / Deep-Sea Lanternfish swimming gently inside!
    const swimT = Math.sin(timeMs / 920);
    const fx = jx + 44 + Math.round(swimT * 18);
    const fy = jy + 28 + Math.round(Math.cos(timeMs / 620) * 4);
    const dir = Math.cos(timeMs / 920) >= 0 ? 1 : -1;
    // Tail fin with brisk wiggle
    const tailWag = Math.round(Math.sin(timeMs / 140) * 2);
    rect(ctx, fx - dir * 13, fy - 4 + tailWag, 6, 8, '#fb923c');
    // Plump Koi body (ivory-white with vivid vermilion & gold calico markings!)
    drawPixelEllipse(ctx, fx, fy, 11, 6, '#7c2d12');
    drawPixelEllipse(ctx, fx, fy, 9, 5, '#fff7ed');
    rect(ctx, fx - 4, fy - 4, 7, 5, '#f97316');
    rect(ctx, fx + dir * 2, fy - 2, 4, 4, '#ef4444');
    rect(ctx, fx - 5, fy - 3, 6, 1, '#ffffff');
    // Eye
    px(ctx, fx + dir * 6, fy - 1, '#0f172a');
    // Rising animated micro-bubbles inside jar
    for (let bi = 0; bi < 3; bi++) {
      const bProg = ((timeMs * 0.0005 + bi * 0.34) % 1);
      const bx = jx + 26 + bi * 22 + Math.round(Math.sin(bProg * 6 + bi) * 2);
      const by = jy + jh - 14 - Math.round(bProg * 38);
      rect(ctx, bx, by, 3, 3, '#e0f2fe');
      px(ctx, bx, by, '#ffffff');
    }
    // Crisp glass jar vertical specular reflection bar
    pRect(ctx, jx + 6, jy + 5, 5, jh - 16, '#ffffff', 0.35);
    pRect(ctx, jx + 13, jy + 6, 2, jh - 18, '#e0f2fe', 0.22);
  }

  // 2. Iridescent Giant Pearl Clam (right of specimen jar)
  {
    const px0 = ix + 130;
    const py0 = shelfY + 52;
    drawPixelEllipse(ctx, px0, py0 + 10, 22, 7, '#083344', 0.45);
    // Upper opened scalloped violet-teal shell lid
    drawPixelEllipse(ctx, px0, py0 - 8, 19, 11, '#312e81');
    drawPixelEllipse(ctx, px0, py0 - 8, 16, 9, '#6366f1');
    drawPixelEllipse(ctx, px0, py0 - 7, 12, 6, '#c4b5fd');
    // Lower shell cup
    drawPixelEllipse(ctx, px0, py0 + 5, 20, 8, '#1e1b4b');
    drawPixelEllipse(ctx, px0, py0 + 4, 17, 6, '#4f46e5');
    // Luminous giant iridescent pearl nestled inside!
    const pGlow = 0.72 + 0.28 * Math.sin(timeMs / 500 + 1.2);
    drawPixelEllipse(ctx, px0, py0 + 1, 11, 10, '#a5f3fc', 0.24 * pGlow);
    drawPixelEllipse(ctx, px0, py0 + 1, 7, 7, '#e2e8f0');
    drawPixelEllipse(ctx, px0 - 1, py0, 5, 5, '#ffffff');
    px(ctx, px0 - 2, py0 - 2, '#fef08a');
  }

  // Lower Driftwood Pedestal & Marine Nameplate (y + 166 .. y + h)
  const baseY = y + 166;
  drawWoodPanel(ctx, x + 4, baseY, w - 8, h - 168, '#52341e', '#1c0f07', false);
  rect(ctx, x + 4, baseY, w - 8, 3, '#38bdf8');
  drawOrnatePlaque(ctx, x + w / 2 - 52, baseY + 11, 104, 24, '海贝 · 水族馆', {
    frameCol: '#0e7490',
    fillCol: '#e0f2fe',
    inlayCol: '#38bdf8',
    textCol: '#083344',
    font: 'bold 13px "Microsoft YaHei", sans-serif',
  });

  // Front glass diagonal highlight streaks
  for (let s = 0; s < 22; s++) {
    pRect(ctx, ix + 10 + s * 3, iy + 8 + s * 5, 12, 4, '#ffffff', 0.08);
  }
}

/**
 * Landmark 3 (Hero Center x=572..776, y=264..520):
 * 穹顶黄铜天文望远镜与旋转星象仪 (Hero Equatorial Brass Telescope + Rotating Golden Planetary Orrery)
 */
function drawHeroTelescopeAndOrrery(
  ctx: CanvasRenderingContext2D,
  timeMs: number
): void {
  const cx = 644;
  const mountY = 392;

  // --- PART A: Heavy Carved Mahogany Tripod & Equatorial Brass Mount ---
  // Ground shadows on the Zodiac Star Compass Rug
  drawPixelEllipse(ctx, cx, 506, 62, 12, '#090503', 0.44);
  drawPixelEllipse(ctx, 748, 496, 26, 8, '#090503', 0.36);

  // Rear center tripod leg
  drawPixelLine(ctx, cx, mountY + 8, cx + 6, 488, '#1e0d05', 10);
  drawPixelLine(ctx, cx, mountY + 8, cx + 6, 488, '#4a2310', 6);
  // Left & right splayed turned mahogany tripod legs with brass leg ferrules & claw feet
  drawPixelLine(ctx, cx - 6, mountY + 8, cx - 50, 508, '#1e0d05', 12);
  drawPixelLine(ctx, cx - 6, mountY + 8, cx - 50, 508, '#6b3c1c', 8);
  drawPixelLine(ctx, cx - 7, mountY + 8, cx - 51, 508, '#a6683c', 2);
  drawPixelLine(ctx, cx + 6, mountY + 8, cx + 52, 508, '#1e0d05', 12);
  drawPixelLine(ctx, cx + 6, mountY + 8, cx + 52, 508, '#5c2d16', 8);
  drawPixelLine(ctx, cx + 5, mountY + 8, cx + 51, 508, '#92400e', 2);
  // Brass claw feet & mid-leg engraved brass stabilizer tray
  for (const [fx, fy] of [[cx - 52, 506], [cx + 48, 506], [cx + 2, 486]]) {
    bevelRect(ctx, fx - 5, fy - 2, 12, 7, '#eab308', '#451a03');
    px(ctx, fx - 2, fy, '#fef9c3');
  }
  rect(ctx, cx - 34, 456, 68, 6, '#451a03');
  rect(ctx, cx - 32, 457, 64, 4, '#ca8a04');
  rect(ctx, cx - 28, 457, 56, 1, '#fef08a');

  // Heavy Equatorial Brass Gear Head, Counterweight Bar & Setting Circles
  bevelRect(ctx, cx - 16, mountY - 8, 32, 20, '#b45309', '#451a03');
  rect(ctx, cx - 12, mountY - 5, 24, 14, '#eab308');
  rect(ctx, cx - 10, mountY - 4, 20, 3, '#fef9c3');
  // Brass declination gear circle
  drawPixelEllipse(ctx, cx, mountY - 12, 16, 16, '#451a03');
  drawPixelEllipse(ctx, cx, mountY - 12, 14, 14, '#ca8a04');
  drawPixelEllipse(ctx, cx, mountY - 12, 10, 10, '#facc15');
  drawPixelEllipse(ctx, cx, mountY - 12, 5, 5, '#78350f');
  px(ctx, cx - 4, mountY - 16, '#ffffff');
  // Counterweight shaft & heavy brass cylinder weight hanging bottom-left
  drawPixelLine(ctx, cx - 6, mountY - 4, cx - 34, mountY + 26, '#451a03', 5);
  drawPixelLine(ctx, cx - 6, mountY - 4, cx - 34, mountY + 26, '#eab308', 2);
  drawPixelEllipse(ctx, cx - 32, mountY + 24, 10, 9, '#451a03');
  drawPixelEllipse(ctx, cx - 32, mountY + 24, 8, 7, '#eab308');
  rect(ctx, cx - 36, mountY + 20, 4, 3, '#fef9c3');

  // --- PART B: Grand Polished Brass Equatorial Refracting Telescope Barrel ---
  // Angled diagonally upward-right aimed straight through the glass observatory dome slit!
  const eyeX = 576;
  const eyeY = 418;
  const objX = 738;
  const objY = 286;

  // Main outer dark bronze outline + thick tapered cylindrical brass optical barrel
  const segs = 36;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const bx = Math.round(eyeX + (objX - eyeX) * t);
    const by = Math.round(eyeY + (objY - eyeY) * t);
    // Taper from slender eyepiece drawtube (t<0.22) to grand objective barrel (t>=0.22)
    const r = t < 0.2 ? 6 : t < 0.84 ? Math.round(11 + t * 5) : 17;
    // Deep outline
    drawPixelEllipse(ctx, bx, by, r + 2, r + 2, '#3b1604');
    // Cylindrical multi-stop burnished brass shading (shadow underside → gold mid → specular ridge)
    drawPixelEllipse(ctx, bx, by, r, r, '#92400e');
    drawPixelEllipse(ctx, bx - 1, by - 1, Math.max(3, r - 2), Math.max(3, r - 2), '#ca8a04');
    drawPixelEllipse(ctx, bx - 2, by - 3, Math.max(2, r - 5), Math.max(2, r - 5), '#facc15');
    if (r >= 9) {
      rect(ctx, bx - Math.floor(r * 0.45), by - Math.floor(r * 0.65), 4, 2, '#fef9c3');
    }
    // Engraved reinforcing brass collar rings along tube
    if (i === 8 || i === 17 || i === 29) {
      drawPixelEllipse(ctx, bx, by, r + 3, r + 3, '#451a03');
      drawPixelEllipse(ctx, bx, by, r + 1, r + 1, '#fef08a');
    }
  }

  // Piggyback miniature brass Finder Scope mounted along upper-left side of main barrel
  drawPixelLine(ctx, 624, 344, 696, 286, '#451a03', 8);
  drawPixelLine(ctx, 624, 344, 696, 286, '#eab308', 4);
  drawPixelLine(ctx, 624, 342, 696, 284, '#fef9c3', 1);
  // Finder mounting rings
  rect(ctx, 642, 326, 4, 18, '#78350f');
  rect(ctx, 678, 298, 4, 18, '#78350f');

  // Flared Objective Lens Hood & Coated Sapphire Optical Glass Glint at top-right (objX, objY)
  drawPixelEllipse(ctx, objX + 4, objY - 2, 19, 19, '#3b1604');
  drawPixelEllipse(ctx, objX + 4, objY - 2, 16, 16, '#eab308');
  drawPixelEllipse(ctx, objX + 6, objY - 4, 13, 13, '#0c4a6e');
  drawPixelEllipse(ctx, objX + 6, objY - 4, 10, 10, '#0284c7');
  drawPixelEllipse(ctx, objX + 4, objY - 7, 6, 5, '#7dd3fc');
  rect(ctx, objX + 1, objY - 10, 4, 3, '#ffffff');
  // Animated starlight beam sparkle at telescope objective lens
  const lensTw = 0.55 + 0.45 * Math.sin(timeMs / 420);
  drawSparkle4(ctx, objX + 10, objY - 10, 5, '#7dd3fc', '#ffffff', lensTw);

  // Brass Eyepiece & Knurled Focus Wheel at bottom-left (eyeX, eyeY)
  drawPixelEllipse(ctx, eyeX - 6, eyeY + 5, 8, 8, '#2a1508');
  drawPixelEllipse(ctx, eyeX - 6, eyeY + 5, 5, 5, '#475569');
  px(ctx, eyeX - 7, eyeY + 4, '#bae6fd');
  drawPixelEllipse(ctx, eyeX + 18, eyeY + 2, 6, 6, '#451a03');
  drawPixelEllipse(ctx, eyeX + 18, eyeY + 2, 4, 4, '#facc15');

  // --- PART C: Rotating Golden Planetary Orrery on Companion Mahogany-Brass Column ---
  {
    const ox = 748;
    const oy = 392;
    // Turned mahogany & brass pedestal column (y=424..496)
    bevelRect(ctx, ox - 18, 486, 36, 10, '#4a2310', '#1e0d05');
    bevelRect(ctx, ox - 12, 478, 24, 10, '#6b3c1c', '#1e0d05');
    rect(ctx, ox - 6, 428, 12, 52, '#5c2d16');
    rect(ctx, ox - 4, 428, 4, 52, '#92400e');
    // Brass gear bowl supporting orrery
    bevelRect(ctx, ox - 14, 420, 28, 10, '#ca8a04', '#451a03');
    rect(ctx, ox - 10, 422, 20, 2, '#fef08a');
    rect(ctx, ox - 2, oy + 4, 4, 24, '#eab308');

    // Warm golden ambient halo around floating orrery
    const sunPulse = 0.8 + 0.2 * Math.sin(timeMs / 360);
    drawPixelEllipse(ctx, ox, oy, 38, 26, '#f59e0b', 0.12 * sunPulse);
    drawPixelEllipse(ctx, ox, oy, 24, 16, '#fde047', 0.18 * sunPulse);

    // 3 Concentric Tilted Rotating Golden Armillary / Orbital Rings (drawn as crisp pixel ellipses)
    const ringSpecs: readonly (readonly [number, number, string])[] = [
      [34, 14, '#ca8a04'],
      [25, 10, '#eab308'],
      [17, 7, '#fde047'],
    ];
    for (const [rrx, rry, col] of ringSpecs) {
      for (let step = 0; step < 36; step++) {
        const a = (step / 36) * Math.PI * 2;
        const rxp = ox + Math.round(Math.cos(a) * rrx);
        const ryp = oy + Math.round(Math.sin(a) * rry);
        rect(ctx, rxp, ryp, 2, 2, col);
      }
    }
    // Tilted diagonal meridian brass ring rotating slowly
    const rot = timeMs / 1600;
    for (let step = 0; step < 28; step++) {
      const a = (step / 28) * Math.PI * 2;
      const mx = ox + Math.round(Math.cos(a) * 26 * Math.cos(rot * 0.4) - Math.sin(a) * 14);
      const my = oy + Math.round(Math.sin(a) * 22);
      pRect(ctx, mx, my, 2, 2, '#fef08a', 0.65);
    }

    // Glowing Miniature Golden Sun Core
    drawPixelEllipse(ctx, ox, oy, 8, 8, '#d97706');
    drawPixelEllipse(ctx, ox, oy, 6, 6, '#facc15');
    drawPixelEllipse(ctx, ox - 1, oy - 1, 4, 4, '#fef9c3');
    px(ctx, ox - 1, oy - 1, '#ffffff');

    // 3 Animated Orbiting Pixel Planets (Azure Earth, Crimson Mars, Ringed Amber Saturn!)
    const planets = [
      { rx: 17, ry: 7, spd: 0.0018, ph: 0.4, r: 3, col: '#f43f5e', hi: '#fda4af', ringed: false },
      { rx: 25, ry: 10, spd: 0.0012, ph: 2.3, r: 4, col: '#38bdf8', hi: '#e0f2fe', ringed: false },
      { rx: 34, ry: 14, spd: 0.0008, ph: 4.5, r: 4, col: '#f59e0b', hi: '#fef08a', ringed: true },
    ];
    for (const pl of planets) {
      const a = timeMs * pl.spd + pl.ph;
      const px0 = ox + Math.round(Math.cos(a) * pl.rx);
      const py0 = oy + Math.round(Math.sin(a) * pl.ry);
      if (pl.ringed) {
        drawPixelLine(ctx, px0 - 7, py0 + 2, px0 + 7, py0 - 2, '#fde047', 2);
      }
      drawPixelEllipse(ctx, px0, py0, pl.r + 1, pl.r + 1, '#1e1b4b');
      drawPixelEllipse(ctx, px0, py0, pl.r, pl.r, pl.col);
      px(ctx, px0 - 1, py0 - 1, pl.hi);
    }
  }
}

/**
 * Landmark 4 (Center-Right x=792..992, y=156..398):
 * 怪谈密封档案柜与像素画廊墙 (3 Framed Miniature Pixel Artworks + Sealed K404 Steel Archive Cabinet & Celestial Globe)
 */
function drawArchiveAndGalleryWall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  timeMs: number
): void {
  // --- UPPER HALF: Gilded Pixel Art Gallery Wall Panel (y=156..268) ---
  {
    const gx = x;
    const gy = y;
    const gw = w;
    const gh = 112;
    pRect(ctx, gx + 4, gy + 4, gw, gh, '#0b0604', 0.34);
    bevelRect(ctx, gx, gy, gw, gh, '#5c2d16', '#1e0d05');
    rect(ctx, gx + 4, gy + 4, gw - 8, gh - 8, '#1e1b4b');
    rect(ctx, gx + 6, gy + 6, gw - 12, gh - 12, '#27235c');
    // Subtle gold museum gallery border trim
    rect(ctx, gx + 8, gy + 8, gw - 16, 1, '#ca8a04');
    rect(ctx, gx + 8, gy + gh - 9, gw - 16, 1, '#ca8a04');

    // 3 Ornate Gilded Miniature Pixel Artworks side-by-side!
    const frames = [
      { fx: gx + 12, fy: gy + 24, fw: 52, fh: 72, kind: 'cabin' as const },
      { fx: gx + 74, fy: gy + 24, fw: 52, fh: 72, kind: 'koi' as const },
      { fx: gx + 136, fy: gy + 24, fw: 52, fh: 72, kind: 'spire' as const },
    ];
    for (const f of frames) {
      // Brass picture-rail lamp perched above each frame casting warm glow
      rect(ctx, f.fx + 14, f.fy - 11, 24, 4, '#ca8a04');
      rect(ctx, f.fx + 18, f.fy - 9, 16, 2, '#fef9c3');
      pRect(ctx, f.fx + 8, f.fy - 6, 36, 16, '#fef08a', 0.14);

      // Carved gilded frame
      bevelRect(ctx, f.fx, f.fy, f.fw, f.fh, '#ca8a04', '#451a03');
      rect(ctx, f.fx + 3, f.fy + 3, f.fw - 6, f.fh - 6, '#fef3c7'); // Cream matting
      const ax = f.fx + 6;
      const ay = f.fy + 6;
      const aw = f.fw - 12;
      const ah = f.fh - 12;

      if (f.kind === 'cabin') {
        // Artwork 1: Starry Night Pixel Cabin
        rect(ctx, ax, ay, aw, ah, '#0f172a');
        rect(ctx, ax, ay + 36, aw, ah - 36, '#14532d');
        drawPixelEllipse(ctx, ax + 30, ay + 12, 5, 5, '#fef08a');
        px(ctx, ax + 8, ay + 8, '#ffffff');
        px(ctx, ax + 18, ay + 14, '#7dd3fc');
        // Miniature cozy pixel cabin with warm glowing window
        rect(ctx, ax + 10, ay + 28, 20, 16, '#7c4d2b');
        rect(ctx, ax + 7, ay + 22, 26, 7, '#b91c1c');
        rect(ctx, ax + 16, ay + 32, 7, 7, '#fef08a');
      } else if (f.kind === 'koi') {
        // Artwork 2: Crimson & Gold Koi Pond
        rect(ctx, ax, ay, aw, ah, '#0369a1');
        rect(ctx, ax + 2, ay + 2, aw - 4, 24, '#0284c7');
        // Emerald lily pads & pink lotus
        drawPixelEllipse(ctx, ax + 10, ay + 14, 7, 5, '#15803d');
        drawPixelEllipse(ctx, ax + 30, ay + 46, 8, 5, '#16a34a');
        rect(ctx, ax + 28, ay + 43, 5, 4, '#f472b6');
        // Curved orange-white pixel koi
        drawPixelEllipse(ctx, ax + 20, ay + 30, 8, 5, '#f97316');
        rect(ctx, ax + 18, ay + 28, 5, 4, '#ffffff');
        rect(ctx, ax + 10, ay + 32, 6, 4, '#fb923c');
      } else {
        // Artwork 3: 404 Crimson Moonlit Spire
        rect(ctx, ax, ay, aw, ah, '#1e1038');
        rect(ctx, ax, ay + 34, aw, ah - 34, '#311042');
        drawPixelEllipse(ctx, ax + 20, ay + 16, 8, 8, '#f43f5e');
        drawPixelEllipse(ctx, ax + 19, ay + 15, 6, 6, '#fda4af');
        // Gothic silhouette spire with eerie violet window
        rect(ctx, ax + 14, ay + 26, 12, 34, '#090412');
        rect(ctx, ax + 17, ay + 18, 6, 10, '#090412');
        rect(ctx, ax + 18, ay + 34, 4, 6, '#c084fc');
      }
    }
  }

  // --- LOWER HALF: Vintage Riveted Steel K404 Sealed Anomaly Archive Cabinet (y=282..398) ---
  {
    const cx = x + 6;
    const cy = 284;
    const cw = w - 12;
    const ch = 114;

    pRect(ctx, cx + 5, cy + ch - 2, cw - 4, 9, '#090503', 0.44);
    // Heavy dark slate-steel cabinet casing with riveted brass corners
    bevelRect(ctx, cx, cy, cw, ch, '#334155', '#0f172a');
    rect(ctx, cx + 4, cy + 4, cw - 8, ch - 8, '#1e293b');
    // Polished oak top counter slab on archive cabinet
    drawWoodPanel(ctx, cx - 4, cy - 6, cw + 8, 10, '#6b3c1c', '#1e0d05', false);
    rect(ctx, cx - 2, cy - 5, cw + 4, 2, '#b57445');

    // 2 Columns × 3 Steel Archive Drawers with brass index-card frames & handles
    const colW = Math.floor((cw - 18) / 2);
    for (let col = 0; col < 2; col++) {
      const dx0 = cx + 6 + col * (colW + 6);
      for (let row = 0; row < 3; row++) {
        const dy0 = cy + 8 + row * 33;
        bevelRect(ctx, dx0, dy0, colW, 29, '#475569', '#0f172a');
        rect(ctx, dx0 + 3, dy0 + 3, colW - 6, 23, '#334155');
        // Brass index label holder
        rect(ctx, dx0 + colW / 2 - 14, dy0 + 5, 28, 8, '#ca8a04');
        rect(ctx, dx0 + colW / 2 - 12, dy0 + 6, 24, 6, '#fef3c7');
        rect(ctx, dx0 + colW / 2 - 9, dy0 + 8, 18, 2, '#64748b');
        // Brass drawer pull
        rect(ctx, dx0 + colW / 2 - 10, dy0 + 17, 20, 5, '#78350f');
        rect(ctx, dx0 + colW / 2 - 9, dy0 + 18, 18, 3, '#eab308');
      }
    }

    // Iconic Bright Yellow Paper Talisman Seal ("K404 档案") pasted diagonally across left drawers!
    drawPixelLine(ctx, cx + 10, cy + 16, cx + 88, cy + 56, '#713f12', 14);
    drawPixelLine(ctx, cx + 10, cy + 16, cx + 88, cy + 56, '#facc15', 11);
    drawPixelLine(ctx, cx + 10, cy + 16, cx + 88, cy + 56, '#fef08a', 3);
    // Crimson seal glyphs & wax stamp dot
    for (let gi = 0; gi < 5; gi++) {
      const gx = cx + 22 + gi * 13;
      const gy = cy + 22 + Math.round(gi * 6.5);
      rect(ctx, gx, gy, 5, 2, '#dc2626');
      rect(ctx, gx + 1, gy + 2, 2, 4, '#dc2626');
    }
    drawPixelEllipse(ctx, cx + 48, cy + 36, 6, 6, '#b91c1c');
    px(ctx, cx + 46, cy + 34, '#fca5a5');

    // Crisp "K404 档案" badge on lower-right drawer
    drawOrnatePlaque(ctx, cx + colW + 16, cy + 74, colW - 10, 22, 'K404 档案', {
      frameCol: '#7f1d1d',
      fillCol: '#fef08a',
      inlayCol: '#dc2626',
      textCol: '#7f1d1d',
      font: 'bold 12px "Microsoft YaHei", sans-serif',
    });

    // --- ON TOP OF CABINET: Glowing Brass Celestial Desk Globe + Red-Sealed Dossiers + Anomaly Vial ---
    // 1. Glowing Brass Celestial Desk Globe (left)
    {
      const glx = cx + 34;
      const gly = cy - 26;
      const gPulse = 0.78 + 0.22 * Math.sin(timeMs / 540);
      drawPixelEllipse(ctx, glx, gly, 20, 18, '#38bdf8', 0.16 * gPulse);
      // Brass stand & semi-circular meridian arc
      bevelRect(ctx, glx - 10, cy - 10, 20, 5, '#b45309', '#451a03');
      rect(ctx, glx - 2, cy - 16, 4, 8, '#eab308');
      drawPixelEllipse(ctx, glx, gly, 15, 15, '#ca8a04');
      drawPixelEllipse(ctx, glx, gly, 13, 13, '#1e3a8a');
      drawPixelEllipse(ctx, glx - 2, gly - 2, 10, 10, '#0284c7');
      // Golden latitude/longitude constellation lines on globe
      rect(ctx, glx - 11, gly, 22, 1, '#fde047');
      rect(ctx, glx - 1, gly - 11, 2, 22, '#fde047');
      px(ctx, glx - 5, gly - 5, '#ffffff');
      px(ctx, glx + 5, gly + 4, '#fef08a');
    }
    // 2. Stacked Classified K404 Manila Dossiers with Crimson Wax Seal (center)
    {
      const fx = cx + 74;
      const fy = cy - 20;
      bevelRect(ctx, fx, fy + 6, 54, 9, '#d6b478', '#451a03');
      bevelRect(ctx, fx + 4, fy, 50, 8, '#fde68a', '#78350f');
      rect(ctx, fx + 10, fy + 2, 22, 2, '#92400e');
      drawPixelEllipse(ctx, fx + 42, fy + 4, 4, 4, '#dc2626');
    }
    // 3. Glowing Violet Anomaly Specimen Vial (right)
    {
      const vx = cx + 144;
      const vy = cy - 28;
      const vPulse = 0.65 + 0.35 * Math.sin(timeMs / 340);
      drawPixelEllipse(ctx, vx + 7, vy + 12, 12, 12, '#c084fc', 0.2 * vPulse);
      rect(ctx, vx + 3, vy, 8, 4, '#92400e'); // Cork stopper
      bevelRect(ctx, vx, vy + 4, 14, 18, '#e0f2fe', '#334155');
      rect(ctx, vx + 2, vy + 9, 10, 11, '#a855f7');
      rect(ctx, vx + 3, vy + 10, 4, 8, '#e879f9');
      px(ctx, vx + 4, vy + 12, '#ffffff');
    }
  }
}

/**
 * Landmark 5 (Far-Right x=1010..1224, y=168..520):
 * 星夜观星茶座与天象古籍架 (Celestial Ancient Bookcase + Star-Map Tea Desk + Brass Armillary Lamp + Velvet Armchair)
 */
function drawStarTeaAndBookcase(
  ctx: CanvasRenderingContext2D,
  timeMs: number
): void {
  // --- PART A: Back-Right Tall Celestial Ancient Bookcase (x=1016..1218, y=168..398) ---
  {
    const bx = 1016;
    const by = 168;
    const bw = 202;
    const bh = 230;
    pRect(ctx, bx + 5, by + bh - 4, bw - 4, 10, '#090503', 0.42);
    drawWoodPanel(ctx, bx, by, bw, bh, '#4a2310', '#1c0d05', true);
    bevelRect(ctx, bx - 6, by, bw + 12, 12, '#6b3c1c', '#1c0d05');
    rect(ctx, bx - 4, by + 10, bw + 8, 2, '#ca8a04');

    // 4 Richly Packed Astronomical Shelves
    const shelfBookCols = [
      '#991b1b', '#1e3a8a', '#065f46', '#581c87', '#92400e', '#1e40af', '#7f1d1d', '#0f766e',
    ] as const;
    for (let row = 0; row < 4; row++) {
      const sy = by + 18 + row * 50;
      rect(ctx, bx + 10, sy, bw - 20, 44, '#241006');
      // Shelf plank
      bevelRect(ctx, bx + 8, sy + 42, bw - 16, 7, '#6b3c1c', '#1c0d05');

      if (row === 0 || row === 2) {
        // Packed rows of gilded leather star-atlases & astronomy tomes
        let curX = bx + 14;
        let idx = row * 7;
        while (curX < bx + bw - 24) {
          const bookW = 10 + (idx % 3) * 3;
          const bookH = 30 + (idx % 4) * 3;
          const col = shelfBookCols[idx % shelfBookCols.length];
          bevelRect(ctx, curX, sy + 42 - bookH, bookW, bookH, col, '#140804');
          // Gilded spine bands & tiny star emblem
          rect(ctx, curX + 2, sy + 42 - bookH + 5, bookW - 4, 2, '#eab308');
          rect(ctx, curX + 2, sy + 42 - 8, bookW - 4, 2, '#eab308');
          px(ctx, curX + Math.floor(bookW / 2), sy + 42 - Math.floor(bookH / 2), '#fef08a');
          curX += bookW + 2;
          idx++;
        }
      } else if (row === 1) {
        // Left: Rolled Star-Chart Parchment Scrolls tied with crimson ribbon
        for (let sc = 0; sc < 3; sc++) {
          const sx0 = bx + 16 + sc * 20;
          bevelRect(ctx, sx0, sy + 14, 16, 28, '#fef3c7', '#78350f');
          rect(ctx, sx0 + 2, sy + 24, 12, 4, '#dc2626');
          rect(ctx, sx0 + 4, sy + 16, 8, 2, '#d4a373');
        }
        // Center: Gleaming Brass Sextant & Golden Hourglass
        const hx = bx + 96;
        rect(ctx, hx, sy + 10, 18, 4, '#ca8a04');
        rect(ctx, hx, sy + 38, 18, 4, '#ca8a04');
        rect(ctx, hx + 2, sy + 14, 2, 24, '#eab308');
        rect(ctx, hx + 14, sy + 14, 2, 24, '#eab308');
        rect(ctx, hx + 5, sy + 15, 8, 9, '#bae6fd');
        rect(ctx, hx + 7, sy + 24, 4, 4, '#fef08a');
        rect(ctx, hx + 5, sy + 28, 8, 9, '#facc15');
        // Right: Glowing Bottle of Captured Starlight!
        const lx = bx + 142;
        const lPulse = 0.72 + 0.28 * Math.sin(timeMs / 410 + 0.7);
        drawPixelEllipse(ctx, lx + 12, sy + 26, 18, 15, '#fde047', 0.18 * lPulse);
        rect(ctx, lx + 8, sy + 10, 8, 5, '#92400e');
        bevelRect(ctx, lx + 3, sy + 15, 18, 26, '#e0f2fe', '#334155');
        rect(ctx, lx + 5, sy + 20, 14, 19, '#1e1b4b');
        drawSparkle4(ctx, lx + 12, sy + 29, 4, '#facc15', '#ffffff', lPulse);
        px(ctx, lx + 8, sy + 24, '#7dd3fc');
        px(ctx, lx + 16, sy + 34, '#fde047');
      } else {
        // Bottom shelf: Heavy horizontal star-atlas folio stacks & brass telescope case
        bevelRect(ctx, bx + 16, sy + 28, 66, 14, '#1e3a8a', '#0f172a');
        rect(ctx, bx + 20, sy + 32, 58, 2, '#eab308');
        bevelRect(ctx, bx + 20, sy + 16, 58, 12, '#7f1d1d', '#2a0505');
        rect(ctx, bx + 24, sy + 20, 50, 2, '#fef08a');
        bevelRect(ctx, bx + 96, sy + 16, 84, 26, '#5c2d16', '#1c0d05');
        rect(ctx, bx + 104, sy + 24, 68, 4, '#ca8a04');
        rect(ctx, bx + 134, sy + 21, 10, 10, '#eab308');
      }
    }
  }

  // --- PART B: Foreground-Right Cozy Stargazing Tea Desk & Plush Velvet Armchair ---
  {
    const tx = 1014;
    const ty = 426;
    const tw = 128;

    // Ground shadows under star-tea desk & velvet armchair
    drawPixelEllipse(ctx, tx + tw / 2, ty + 88, 66, 10, '#090503', 0.42);
    drawPixelEllipse(ctx, 1184, 514, 38, 11, '#090503', 0.42);

    if (!drawModularSpriteBottom(ctx, 'props', 'prop_star_tea_table', tx + tw / 2, ty + 90, 146, 128)) {
    // Carved Walnut Star-Map Tea Desk Legs & Brass Stretcher
    for (const lx of [tx + 10, tx + tw - 18]) {
      drawWoodPanel(ctx, lx, ty + 36, 9, 50, '#4a2310', '#1c0d05', true);
      rect(ctx, lx + 1, ty + 80, 7, 6, '#ca8a04'); // Brass foot cap
    }
    rect(ctx, tx + 18, ty + 70, tw - 36, 4, '#ca8a04');

    // Carved Star-Map Tabletop + Inlaid Indigo-Gold Celestial Runner
    drawWoodPanel(ctx, tx, ty, tw, 44, '#5c2d16', '#1e0d05', false);
    rect(ctx, tx + 3, ty + 3, tw - 6, 3, '#a6683c');
    // Midnight-indigo star-map runner draped across center
    rect(ctx, tx + 22, ty + 4, tw - 44, 42, '#1e1b4b');
    rect(ctx, tx + 24, ty + 4, 2, 42, '#eab308');
    rect(ctx, tx + tw - 26, ty + 4, 2, 42, '#eab308');
    rect(ctx, tx + 24, ty + 42, tw - 48, 4, '#ca8a04');
    // Tiny embroidered gold stars on runner
    px(ctx, tx + 44, ty + 14, '#fef08a');
    px(ctx, tx + 78, ty + 28, '#fef08a');
    px(ctx, tx + 60, ty + 38, '#fde047');

    // 1. Brass Celestial Armillary Table Lamp (left corner of desk)
    {
      const lx = tx + 20;
      const ly = ty - 20;
      const lampPulse = 0.85 + 0.15 * Math.sin(timeMs / 440);
      drawPixelEllipse(ctx, lx, ly + 8, 30, 22, '#f59e0b', 0.14 * lampPulse);
      drawPixelEllipse(ctx, lx, ly + 8, 18, 14, '#fef08a', 0.22 * lampPulse);
      bevelRect(ctx, lx - 9, ty + 6, 18, 6, '#b45309', '#451a03');
      rect(ctx, lx - 2, ly + 18, 4, 12, '#ca8a04');
      // Concentric glowing brass armillary lamp shade
      drawPixelEllipse(ctx, lx, ly + 8, 12, 11, '#b45309');
      drawPixelEllipse(ctx, lx, ly + 8, 10, 9, '#f59e0b');
      drawPixelEllipse(ctx, lx, ly + 8, 7, 7, '#fef08a');
      rect(ctx, lx - 2, ly + 5, 4, 5, '#ffffff');
      rect(ctx, lx - 12, ly + 7, 24, 2, '#ca8a04');
    }

    // 2. Glowing Midnight-Porcelain Star-Tea Pot & Twin Gold-Rim Teacups
    {
      const px0 = tx + 52;
      const py0 = ty - 4;
      // Curved spout & handle
      drawPixelLine(ctx, px0 + 6, py0 + 20, px0 - 3, py0 + 10, '#0f172a', 5);
      drawPixelLine(ctx, px0 + 6, py0 + 19, px0 - 2, py0 + 10, '#312e81', 3);
      rect(ctx, px0 - 4, py0 + 8, 4, 2, '#facc15');
      rect(ctx, px0 + 28, py0 + 10, 8, 14, '#0f172a');
      rect(ctx, px0 + 29, py0 + 11, 6, 12, '#4338ca');
      rect(ctx, px0 + 29, py0 + 13, 4, 8, '#1e1b4b');
      // Midnight-blue porcelain belly with gilded star motifs
      drawPixelEllipse(ctx, px0 + 17, py0 + 18, 13, 12, '#0f172a');
      drawPixelEllipse(ctx, px0 + 17, py0 + 18, 11, 10, '#1e1b4b');
      drawPixelEllipse(ctx, px0 + 15, py0 + 16, 8, 7, '#312e81');
      rect(ctx, px0 + 10, py0 + 12, 4, 3, '#818cf8');
      px(ctx, px0 + 17, py0 + 18, '#fef08a');
      px(ctx, px0 + 21, py0 + 15, '#fde047');
      px(ctx, px0 + 13, py0 + 21, '#7dd3fc');
      // Gold lid & finial
      drawPixelEllipse(ctx, px0 + 17, py0 + 7, 8, 3, '#ca8a04');
      rect(ctx, px0 + 15, py0 + 2, 4, 4, '#fef08a');

      // Continuous gentle rising star-tea pixel steam wisps!
      for (let st = 0; st < 3; st++) {
        const rise = (timeMs * 0.018 + st * 11) % 32;
        const sx = px0 - 2 + Math.sin(timeMs / 380 + st * 2.0) * 3.5;
        const sy = py0 + 6 - rise;
        pRect(ctx, sx, sy, st === 0 ? 3 : 2, st === 0 ? 3 : 2, st === 1 ? '#fef08a' : '#e0f2fe', (1 - rise / 32) * 0.8);
      }

      // Twin Gold-Rim Teacups with glowing honey-starlight tea
      for (const [cx0, cy0] of [[tx + 36, ty + 24], [tx + 96, ty + 20]] as const) {
        drawPixelEllipse(ctx, cx0 + 8, cy0 + 11, 11, 4, '#ca8a04');
        drawPixelEllipse(ctx, cx0 + 8, cy0 + 10, 10, 3, '#e0e7ff');
        bevelRect(ctx, cx0 + 2, cy0 + 1, 12, 10, '#312e81', '#0f172a');
        rect(ctx, cx0 + 3, cy0 + 2, 10, 2, '#facc15'); // Glowing star-tea surface
        px(ctx, cx0 + 5, cy0 + 2, '#ffffff');
        rect(ctx, cx0 + 14, cy0 + 3, 4, 5, '#ca8a04');
      }
    }
    }

    // 3. Plush Winged Midnight-Velvet Observatory Armchair (far-right x=1146..1222, y=406..518)
    {
      const ax = 1146;
      const ay = 408;
      // Mahogany claw legs
      rect(ctx, ax + 10, ay + 84, 8, 22, '#3b1e0a');
      rect(ctx, ax + 56, ay + 84, 8, 22, '#3b1e0a');
      // Winged midnight-indigo velvet high backrest
      bevelRect(ctx, ax + 12, ay, 56, 66, '#312e81', '#0f0e29');
      rect(ctx, ax + 16, ay + 4, 48, 56, '#1e1b4b');
      // Brass upholstery stud trim along wings
      for (let sy = ay + 8; sy < ay + 54; sy += 9) {
        px(ctx, ax + 14, sy, '#facc15');
        px(ctx, ax + 64, sy, '#facc15');
      }
      // Tufted golden diamond buttons on chair back
      px(ctx, ax + 30, ay + 20, '#eab308');
      px(ctx, ax + 50, ay + 20, '#eab308');
      px(ctx, ax + 40, ay + 34, '#eab308');
      // Rolled padded armrests
      bevelRect(ctx, ax + 2, ay + 44, 16, 40, '#312e81', '#0f0e29');
      bevelRect(ctx, ax + 60, ay + 44, 16, 40, '#312e81', '#0f0e29');
      // Plump golden-piped velvet seat cushion + embroidered crescent pillow
      bevelRect(ctx, ax + 14, ay + 58, 50, 26, '#3730a3', '#0f0e29');
      rect(ctx, ax + 16, ay + 60, 46, 3, '#eab308');
      // Embroidered crescent-moon throw cushion resting on seat
      bevelRect(ctx, ax + 26, ay + 42, 24, 20, '#fef3c7', '#78350f');
      drawPixelEllipse(ctx, ax + 38, ay + 52, 5, 5, '#eab308');
      drawPixelEllipse(ctx, ax + 40, ay + 50, 4, 4, '#fef3c7');
    }
  }
}

export function drawHiResSunroomScene(
  ctx: CanvasRenderingContext2D,
  winSky: { s1: string; s2: string },
  skyMode: 'day' | 'sunset' | 'night',
  _flowerBloom: number,
  rawTimeMs: number
): void {
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const fxTimeMs = isPixelcoreReducedMotion() ? 0 : timeMs;
  ctx.save();
  try {
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  // -------------------------------------------------------------------------
  // 4A. Live Observatory Dome Sky & Arched Brass-and-Mahogany Vault (y=0..286)
  // -------------------------------------------------------------------------
  const skyTop = skyMode === 'night' ? '#05091a' : skyMode === 'sunset' ? '#311552' : winSky.s1;
  const skyMid = skyMode === 'night' ? '#11193b' : skyMode === 'sunset' ? '#9d365c' : winSky.s2;
  const skyBot = skyMode === 'night' ? '#1e1b4b' : skyMode === 'sunset' ? '#f59e0b' : '#dbeafe';

  rect(ctx, 0, 0, HIRES_W, 112, skyTop);
  // Crisp 4x4 Bayer dither transition band 1 (y=112..204)
  for (let dy = 0; dy < 92; dy += 2) {
    const ratio = dy / 92;
    for (let dx = 0; dx < HIRES_W; dx += 4) {
      const th = BAYER4[(dy >> 1) & 3][(dx >> 2) & 3] / 16;
      ctx.fillStyle = ratio > th ? skyMid : skyTop;
      ctx.fillRect(dx, 112 + dy, 4, 2);
    }
  }
  // Crisp 4x4 Bayer dither transition band 2 (y=204..286)
  for (let dy = 0; dy < 82; dy += 2) {
    const ratio = dy / 82;
    for (let dx = 0; dx < HIRES_W; dx += 4) {
      const th = BAYER4[(dy >> 1) & 3][(dx >> 2) & 3] / 16;
      ctx.fillStyle = ratio > th ? skyBot : skyMid;
      ctx.fillRect(dx, 204 + dy, 4, 2);
    }
  }

  // Live Celestial Sky Details visible through the Grand Glass Dome
  if (skyMode === 'day' || skyMode === 'sunset') {
    const cTint = skyMode === 'day' ? '#f8fafc' : '#fed7aa';
    const cSh = skyMode === 'day' ? '#cbd5e1' : '#fb7185';
    // Sun glow disk peeking through upper-right dome
    if (skyMode === 'day') {
      drawPixelEllipse(ctx, 1084, 72, 42, 42, '#fef08a', 0.22);
      drawPixelEllipse(ctx, 1084, 72, 24, 24, '#fef9c3', 0.45);
      drawPixelEllipse(ctx, 1084, 72, 14, 14, '#ffffff', 0.85);
    } else {
      drawPixelEllipse(ctx, 640, 178, 92, 44, '#fb923c', 0.2);
      drawPixelEllipse(ctx, 640, 186, 52, 26, '#fde047', 0.32);
      // Early twilight stars twinkling at top of sunset dome
      for (let i = 0; i < 12; i++) {
        const [sx, sy, ph] = OBSERVATORY_NIGHT_STARS[i];
        const tw = 0.25 + 0.55 * Math.sin(fxTimeMs / 520 + ph);
        pRect(ctx, sx, sy, 2, 2, '#fef9c3', tw);
      }
    }
    const c1x = ((fxTimeMs * 0.014) % (HIRES_W + 260)) - 130;
    const c2x = (((fxTimeMs * 0.01) + 640) % (HIRES_W + 260)) - 130;
    drawObservatoryCloud(ctx, c1x, 82, 1.05, cTint, cSh);
    drawObservatoryCloud(ctx, c2x, 124, 0.82, cTint, cSh);
  } else {
    // DEEP INDIGO MILKY WAY BAND across the observatory dome
    for (const [mx, my, mrx, mry, mcol] of OBSERVATORY_MILKY_WAY_PUFFS) {
      drawPixelEllipse(ctx, mx, my, mrx, mry, mcol, 0.14);
      drawPixelEllipse(ctx, mx + 12, my - 4, Math.round(mrx * 0.55), Math.round(mry * 0.55), '#e0e7ff', 0.07);
    }
    // Luminous Crescent Moon with layered pixel halo
    drawPixelEllipse(ctx, 1094, 76, 36, 36, '#fef08a', 0.09);
    drawPixelEllipse(ctx, 1094, 76, 24, 24, '#fef9c3', 0.18);
    drawPixelEllipse(ctx, 1094, 76, 16, 16, '#fef08a');
    drawPixelEllipse(ctx, 1102, 70, 13, 13, skyTop);

    // 3 Glowing Constellation Patterns with fine star-chart lines & sparkling nodes
    for (const poly of OBSERVATORY_CONSTELLATIONS) {
      for (let i = 0; i < poly.length - 1; i++) {
        const [x0, y0] = poly[i];
        const [x1, y1] = poly[i + 1];
        const steps = 18;
        for (let s = 1; s < steps; s += 2) {
          const lx = Math.round(x0 + ((x1 - x0) * s) / steps);
          const ly = Math.round(y0 + ((y1 - y0) * s) / steps);
          pRect(ctx, lx, ly, 2, 1, '#93c5fd', 0.34);
        }
      }
      for (let i = 0; i < poly.length; i++) {
        const [sx, sy] = poly[i];
        const tw = 0.6 + 0.4 * Math.sin(fxTimeMs / 460 + sx * 0.05);
        drawSparkle4(ctx, sx, sy, 3, '#bae6fd', '#ffffff', tw);
      }
    }

    // Dense twinkling background starfield
    for (const [sx, sy, ph] of OBSERVATORY_NIGHT_STARS) {
      const tw = 0.35 + 0.65 * Math.sin(fxTimeMs / 430 + ph);
      if (tw > 0.8) {
        drawSparkle4(ctx, sx, sy, 3, '#fef08a', '#ffffff', tw);
      } else {
        pRect(ctx, sx, sy, 2, 2, '#e0f2fe', tw);
      }
    }

    // Occasional Animated Shooting Star streaking across the dome every 6.5s!
    const cycle = (fxTimeMs % 6500) / 6500;
    if (cycle < 0.16) {
      const p = cycle / 0.16;
      const sx = Math.round(880 - p * 420);
      const sy = Math.round(36 + p * 116);
      const fade = Math.sin(p * Math.PI);
      for (let t = 0; t < 18; t++) {
        const tx = sx + t * 4;
        const ty = sy - Math.round(t * 1.1);
        pRect(ctx, tx, ty, Math.max(1, 4 - Math.floor(t / 5)), 2, t < 6 ? '#ffffff' : '#fef08a', fade * (1 - t / 18) * 0.9);
      }
      drawSparkle4(ctx, sx, sy, 5, '#fef08a', '#ffffff', fade);
    }
  }

  // Diagonal glass dome reflection sheen across bays
  const glassSheenA = skyMode === 'night' ? 0.045 : 0.1;
  for (let bay = 0; bay < 5; bay++) {
    const bx = bay * 256;
    for (let step = 0; step < 48; step++) {
      pRect(ctx, bx + 26 + step * 3, 28 + step * 4, 16, 4, '#ffffff', glassSheenA);
      pRect(ctx, bx + 74 + step * 3, 38 + step * 4, 7, 4, '#ffffff', glassSheenA * 0.65);
    }
  }

  // Grand Arched Brass-and-Mahogany Glass Observatory Dome Ribs & Transoms
  for (let bay = 0; bay < 5; bay++) {
    const bx = bay * 256;
    const archCx = bx + 128;
    const archRx = 118;
    const archRy = 86;
    // Thin vertical brass glazing bar
    rect(ctx, bx + 126, 134, 4, 154, '#92400e');
    rect(ctx, bx + 127, 134, 2, 154, '#eab308');
    // Stepped arched mahogany & polished-brass observatory rib vault
    for (let ax = -archRx; ax <= archRx; ax += 2) {
      const norm = ax / archRx;
      const ay = 130 - Math.round(archRy * Math.sqrt(Math.max(0, 1 - norm * norm)));
      rect(ctx, archCx + ax, ay - 3, 4, 8, '#3b1e0a');
      rect(ctx, archCx + ax, ay - 1, 3, 4, '#ca8a04');
      px(ctx, archCx + ax, ay - 1, '#fef08a');
    }
    // Delicate radial brass astrolabe fanlight spokes
    drawPixelLine(ctx, archCx, 130, archCx - 66, 60, '#b45309', 2);
    drawPixelLine(ctx, archCx, 130, archCx, 44, '#ca8a04', 2);
    drawPixelLine(ctx, archCx, 130, archCx + 66, 60, '#b45309', 2);
    // Center bay (bay === 2): highlight Observatory Telescope Dome Viewing Slit Rails!
    if (bay === 2) {
      rect(ctx, bx + 26, 36, 6, 98, '#78350f');
      rect(ctx, bx + 28, 36, 2, 98, '#fde047');
      rect(ctx, bx + 224, 36, 6, 98, '#78350f');
      rect(ctx, bx + 226, 36, 2, 98, '#fde047');
    }
  }

  // Upper Mahogany & Brass Cornice Beam + Riveted Celestial Truss Frieze (y=0..38)
  bevelRect(ctx, 0, 0, HIRES_W, 20, '#4a2310', '#1c0d05');
  rect(ctx, 0, 16, HIRES_W, 3, '#ca8a04');
  rect(ctx, 0, 34, HIRES_W, 5, '#3b1e0a');
  rect(ctx, 0, 35, HIRES_W, 3, '#eab308');
  for (let tx0 = 16; tx0 < HIRES_W - 16; tx0 += 32) {
    drawPixelLine(ctx, tx0, 20, tx0 + 28, 34, '#78350f', 2);
    drawPixelLine(ctx, tx0 + 28, 20, tx0, 34, '#78350f', 2);
    drawPixelLine(ctx, tx0 + 1, 20, tx0 + 27, 33, '#eab308', 1);
    rect(ctx, tx0 + 13, 25, 4, 4, '#451a03');
    rect(ctx, tx0 + 14, 26, 2, 2, '#fef08a');
  }
  // Golden apex star rosettes above each observatory bay arch
  for (let bay = 0; bay < 5; bay++) {
    const peakX = bay * 256 + 128;
    drawPixelEllipse(ctx, peakX, 45, 7, 7, '#451a03');
    drawPixelEllipse(ctx, peakX, 45, 5, 5, '#eab308');
    px(ctx, peakX - 1, 44, '#fef9c3');
  }
  // Horizontal brass & mahogany transom beam (y=130..142)
  bevelRect(ctx, 0, 130, HIRES_W, 12, '#5c2d16', '#1c0d05');
  rect(ctx, 0, 134, HIRES_W, 3, '#eab308');
  rect(ctx, 0, 135, HIRES_W, 1, '#fef9c3');

  // Heavy Structural Mahogany-and-Brass Dome Columns + Curved Spandrel Scroll Braces
  for (let gx = 0; gx <= HIRES_W; gx += 256) {
    bevelRect(ctx, gx - 9, 0, 18, 290, '#4a2310', '#1c0d05');
    rect(ctx, gx - 4, 18, 8, 270, '#6b3c1c');
    rect(ctx, gx - 6, 20, 2, 266, '#ca8a04');
    rect(ctx, gx + 4, 20, 2, 266, '#ca8a04');
    // Brass capitals
    bevelRect(ctx, gx - 13, 18, 26, 10, '#ca8a04', '#3b1e0a');
    bevelRect(ctx, gx - 11, 34, 22, 6, '#eab308', '#3b1e0a');
    for (const dir of [-1, 1] as const) {
      if (gx + dir * 32 < 0 || gx + dir * 32 > HIRES_W) continue;
      drawPixelLine(ctx, gx + dir * 9, 66, gx + dir * 30, 38, '#451a03', 3);
      drawPixelLine(ctx, gx + dir * 9, 65, gx + dir * 29, 38, '#eab308', 1);
      rect(ctx, gx + dir * 16 - 4, 44, 8, 8, '#78350f');
      rect(ctx, gx + dir * 16 - 3, 45, 6, 6, '#eab308');
      rect(ctx, gx + dir * 16 - 1, 47, 2, 2, skyTop);
    }
  }

  // -------------------------------------------------------------------------
  // 4B. Carved Dark Mahogany Gallery Wainscoting Wall (y=282..390)
  // -------------------------------------------------------------------------
  rect(ctx, 0, 286, HIRES_W, 104, '#361a0c');
  // Recessed gilded wainscot panels spanning gallery wall
  for (let px0 = 16; px0 < HIRES_W - 16; px0 += 64) {
    bevelRect(ctx, px0, 300, 52, 72, '#4a2310', '#1e0d05');
    rect(ctx, px0 + 5, 305, 42, 62, '#3b1c0c');
    rect(ctx, px0 + 6, 306, 40, 1, '#92400e');
    rect(ctx, px0 + 6, 365, 40, 1, '#1e0d05');
  }
  // Brass-inlaid mahogany dado rail & heavy baseboard
  bevelRect(ctx, 0, 282, HIRES_W, 12, '#6b3c1c', '#1e0d05');
  rect(ctx, 0, 285, HIRES_W, 3, '#eab308');
  rect(ctx, 0, 285, HIRES_W, 1, '#fef9c3');
  bevelRect(ctx, 0, 380, HIRES_W, 10, '#5c2d16', '#1c0d05');
  rect(ctx, 0, 382, HIRES_W, 2, '#ca8a04');

  // Warm Brass Wall Sconces spaced cleanly between exhibition landmarks!
  const sconceXs: readonly (readonly [number, number])[] = [
    [140, 0.2],
    [394, 1.3],
    [590, 2.5],
    [786, 3.6],
    [1004, 4.8],
    [1242, 5.7],
  ];
  for (const [sx, sph] of sconceXs) {
    drawBrassWallSconce(ctx, sx, 224, skyMode, fxTimeMs, sph);
  }

  // -------------------------------------------------------------------------
  // 4C. Dark Walnut Chevron Parquet Floor (y=390..720) + Brass Gallery Trim
  // -------------------------------------------------------------------------
  rect(ctx, 0, 390, HIRES_W, HIRES_H - 390, '#26150b');
  const chevW = 48;
  const chevH = 18;
  for (let row = 0; row < 20; row++) {
    const py = 390 + row * chevH;
    for (let colIdx = 0; colIdx < Math.ceil(HIRES_W / chevW) + 1; colIdx++) {
      const px0 = colIdx * chevW;
      const dir = colIdx % 2 === 0 ? 1 : -1;
      const h = hash2d(colIdx * 13, row * 29 + 7);
      const base = WALNUT_PARQUET_COLS[Math.floor(h * WALNUT_PARQUET_COLS.length)];
      const hi = shadeHex(base, 0.16);
      const sh = shadeHex(base, -0.18);
      // Stepped chevron diagonal plank slices (crisp 100% fillRect!)
      for (let step = 0; step < 6; step++) {
        const sx = px0 + step * 8;
        const sy = py + (dir > 0 ? step * 2 : (5 - step) * 2);
        rect(ctx, sx, sy, 8, chevH - 2, base);
        rect(ctx, sx, sy, 8, 2, hi);
        rect(ctx, sx, sy + chevH - 4, 8, 2, sh);
        if (step === 0) rect(ctx, sx, sy, 1, chevH - 2, '#1a0e06');
      }
    }
  }
  // Inlaid golden brass gallery border strips framing floor perimeter
  rect(ctx, 18, 404, HIRES_W - 36, 3, '#ca8a04');
  rect(ctx, 18, 404, HIRES_W - 36, 1, '#fef08a');
  rect(ctx, 18, 696, HIRES_W - 36, 3, '#ca8a04');
  rect(ctx, 18, 404, 3, 295, '#ca8a04');
  rect(ctx, HIRES_W - 21, 404, 3, 295, '#ca8a04');

  // Soft skylight / moonlight pools cast across dark walnut parquet
  const poolCol = skyMode === 'day' ? '#fef9c3' : skyMode === 'sunset' ? '#fdba74' : '#818cf8';
  const poolA = skyMode === 'night' ? 0.07 : 0.11;
  for (const startX of [224, 536, 848]) {
    for (let strip = 0; strip < 18; strip++) {
      pRect(ctx, startX + strip * 4, 424 + strip * 12, 92, 9, poolCol, poolA);
    }
  }

  // Grand Circular Gold-Inlaid Zodiac Star Compass Rug centered under Hero Telescope!
  drawZodiacCompassRug(ctx, 648, 526, 228, 78, fxTimeMs);

  // -------------------------------------------------------------------------
  // 4D. Carved Mahogany & Brass Doorway Back to Living Room (x=24..136)
  // -------------------------------------------------------------------------
  drawOrnatePlaque(ctx, 24, 156, 112, 30, '← 回客厅', {
    frameCol: '#5c2d16',
    fillCol: '#fef3c7',
    inlayCol: '#ca8a04',
    textCol: '#451a03',
    font: 'bold 16px "Microsoft YaHei", sans-serif',
  });
  drawCarvedOakDoor(ctx, 32, 194, 96, 194);
  // Royal indigo-gold welcome runner mat
  bevelRect(ctx, 34, 392, 92, 26, '#312e81', '#0f0e29');
  rect(ctx, 38, 396, 84, 18, '#1e1b4b');
  rect(ctx, 40, 398, 80, 1, '#eab308');
  rect(ctx, 40, 411, 80, 1, '#eab308');
  drawSparkle4(ctx, 80, 405, 3, '#eab308', '#fef9c3', 0.9);

  // -------------------------------------------------------------------------
  // 4E. Five Handcrafted Koi-Fish-Density Exhibition Landmarks
  // -------------------------------------------------------------------------
  // Landmark 1 (Left x=148..388): 传奇兵器与奖杯红丝绒展柜
  drawTrophyVelvetCabinet(ctx, 148, 168, 240, 230, fxTimeMs);

  // Landmark 2 (Center-Left x=400..582): 海洋贝壳与水族标本展柜
  drawMarineSpecimenCabinet(ctx, 400, 182, 182, 216, fxTimeMs);

  // Landmark 4 (Center-Right x=792..992): 怪谈密封档案柜与像素画廊墙
  drawArchiveAndGalleryWall(ctx, 792, 156, 200, fxTimeMs);

  // Landmark 5 (Far-Right x=1010..1224): 星夜观星茶座与天象古籍架
  drawStarTeaAndBookcase(ctx, fxTimeMs);

  // Landmark 3 (Hero Foreground-Center x=572..776): 穹顶黄铜天文望远镜与旋转星象仪
  drawHeroTelescopeAndOrrery(ctx, fxTimeMs);

  // -------------------------------------------------------------------------
  // 4F. Foreground Museum Gallery Finishing Touches (Zero Empty Space!)
  // -------------------------------------------------------------------------
  {
    // Bottom-Left Crimson Velvet Gallery Viewing Bench & Brass Visitor Guestbook Lectern (x=114..324, y=596..684)
    const bx = 122;
    const by = 608;
    drawPixelEllipse(ctx, bx + 64, by + 58, 70, 11, '#090503', 0.42);
    // Carved mahogany cabriole legs with brass feet
    for (const lx of [bx + 8, bx + 114]) {
      rect(ctx, lx, by + 28, 9, 30, '#3b1e0a');
      rect(ctx, lx + 2, by + 28, 3, 28, '#7c4d2b');
      rect(ctx, lx, by + 54, 9, 4, '#ca8a04');
    }
    // Carved mahogany apron & tufted crimson velvet cushion
    bevelRect(ctx, bx, by + 20, 132, 14, '#5c2d16', '#1e0d05');
    rect(ctx, bx + 4, by + 24, 124, 2, '#ca8a04');
    bevelRect(ctx, bx - 2, by + 2, 136, 20, '#991b1b', '#450a0a');
    rect(ctx, bx + 2, by + 4, 128, 4, '#dc2626');
    for (let tx = bx + 20; tx <= bx + 112; tx += 23) {
      rect(ctx, tx, by + 10, 4, 4, '#7f1d1d');
      px(ctx, tx + 1, by + 11, '#facc15');
    }
    // Miniature Brass Museum Guestbook Lectern beside bench
    const lx = 282;
    const ly = 594;
    drawPixelEllipse(ctx, lx + 16, ly + 66, 18, 6, '#090503', 0.36);
    bevelRect(ctx, lx + 6, ly + 56, 20, 9, '#b45309', '#451a03');
    rect(ctx, lx + 13, ly + 22, 6, 36, '#ca8a04');
    rect(ctx, lx + 14, ly + 22, 2, 36, '#fef08a');
    bevelRect(ctx, lx - 2, ly + 6, 36, 18, '#5c2d16', '#1e0d05');
    // Open golden starlight visitor guestbook
    rect(ctx, lx + 2, ly + 8, 13, 13, '#fffbeb');
    rect(ctx, lx + 17, ly + 8, 13, 13, '#fffbeb');
    rect(ctx, lx + 5, ly + 11, 7, 2, '#92400e');
    rect(ctx, lx + 5, ly + 15, 6, 2, '#92400e');
    rect(ctx, lx + 20, ly + 11, 7, 2, '#1e3a8a');
    px(ctx, lx + 23, ly + 16, '#eab308');

    // Bottom-Right Celestial Floor Cushion Nook & Brass Eyepiece Lens Trunk (x=966..1168, y=596..684)
    drawPlushFloorPillow(ctx, 1004, 640, 34, 19, '#312e81', '#0f0e29', '#facc15', '#818cf8');
    drawPlushFloorPillow(ctx, 1044, 622, 23, 14, '#fef3c7', '#78350f', '#eab308', '#fde68a');
    // Brass-cornered vintage observatory eyepiece trunk + rolled star charts
    const kx = 1084;
    const ky = 610;
    drawPixelEllipse(ctx, kx + 34, ky + 56, 40, 9, '#090503', 0.4);
    drawWoodPanel(ctx, kx, ky + 12, 68, 42, '#5c2d16', '#1e0d05', false);
    bevelRect(ctx, kx - 2, ky + 6, 72, 12, '#7c4d2b', '#1e0d05');
    // Brass corner straps & center clasp
    for (const sx of [kx, kx + 58]) {
      rect(ctx, sx, ky + 6, 10, 48, '#ca8a04');
      rect(ctx, sx + 2, ky + 8, 3, 44, '#fef08a');
    }
    bevelRect(ctx, kx + 28, ky + 16, 12, 14, '#eab308', '#451a03');
    px(ctx, kx + 33, ky + 23, '#1e0d05');
    // Rolled celestial chart resting atop trunk
    bevelRect(ctx, kx + 10, ky - 2, 46, 9, '#fef3c7', '#78350f');
    rect(ctx, kx + 30, ky - 2, 5, 9, '#dc2626');
  }

  } finally {
    ctx.restore();
  }
}
