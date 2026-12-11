import { bevelRect, hash2d, px, rect, shadeHex } from './pixelRenderer';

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

const TERRACOTTA_PALETTE = ['#d4956a', '#cb885c', '#dc9f74', '#c27e53', '#d8976b'] as const;

const SAGE_BRICK_PALETTE = ['#c7dec5', '#b8d4b6', '#d2e6d0', '#aecbab'] as const;

const IVY_ANCHORS = [
  { x: 344, strands: [106, 138, 86] },
  { x: 608, strands: [96, 128, 112] },
  { x: 896, strands: [102, 134, 88] },
  { x: 1104, strands: [90, 122, 104] },
] as const;

const SUNROOM_NIGHT_STARS: readonly (readonly [number, number, number])[] = [
  [74, 42, 0.2],
  [148, 76, 1.4],
  [212, 34, 2.5],
  [298, 56, 0.9],
  [386, 38, 3.1],
  [448, 88, 1.8],
  [544, 48, 0.5],
  [618, 28, 2.7],
  [694, 72, 1.1],
  [740, 44, 3.8],
  [818, 58, 0.6],
  [884, 34, 2.1],
  [962, 82, 1.5],
  [1054, 46, 3.3],
  [1126, 70, 0.8],
  [1198, 36, 2.9],
  [1242, 86, 1.9],
  [116, 112, 2.3],
  [332, 108, 0.4],
  [578, 104, 3.5],
  [848, 114, 1.2],
  [1086, 110, 2.6],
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
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillText(label, Math.round(x + w / 2), Math.round(y + h / 2) + textOffsetY + 1);
  ctx.fillStyle = textCol;
  ctx.fillText(label, Math.round(x + w / 2), Math.round(y + h / 2) + textOffsetY);
  ctx.restore();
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

function drawHeartLeaf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dir: -1 | 1,
  dark: string,
  mid: string,
  hi: string
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  // Delicate 1px botanical leaf outline with angled pointed apex & midrib vein
  rect(ctx, ix - 3, iy - 2, 7, 5, '#0c2b16');
  rect(ctx, ix - 2, iy - 3, 5, 7, '#0c2b16');
  rect(ctx, ix - 2, iy - 2, 5, 5, mid);
  rect(ctx, ix - 1, iy, 3, 3, dark);
  // Sunlit upper lobe, pale midrib vein & pointed leaf tip
  if (dir > 0) {
    rect(ctx, ix - 2, iy - 2, 3, 2, hi);
    px(ctx, ix, iy - 1, '#bbf7d0');
    px(ctx, ix + 1, iy + 1, '#86efac');
    px(ctx, ix + 2, iy + 2, mid);
    px(ctx, ix + 3, iy + 3, '#0c2b16');
  } else {
    rect(ctx, ix, iy - 2, 3, 2, hi);
    px(ctx, ix, iy - 1, '#bbf7d0');
    px(ctx, ix - 1, iy + 1, '#86efac');
    px(ctx, ix - 2, iy + 2, mid);
    px(ctx, ix - 3, iy + 3, '#0c2b16');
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

/**
 * Victorian wrought-iron hanging basket brimming with lush arching pinnate Boston fern fronds.
 */
function drawHangingFernBasket(
  ctx: CanvasRenderingContext2D,
  ax: number,
  topY: number,
  timeMs: number,
  phase: number
): void {
  const sway = Math.sin(timeMs / 1080 + phase);
  const bx = ax + Math.round(sway * 1.5);
  const basketY = topY + 34;

  // Wrought-iron ceiling ring & 3 slender dark-iron suspension chains
  rect(ctx, ax - 2, topY, 5, 5, '#475569');
  px(ctx, ax - 1, topY + 1, '#f8fafc');
  drawPixelLine(ctx, ax, topY + 5, bx - 17, basketY, '#475569', 2);
  drawPixelLine(ctx, ax, topY + 5, bx + 17, basketY, '#475569', 2);
  drawPixelLine(ctx, ax, topY + 5, bx, basketY + 2, '#64748b', 1);
  // Subtle metallic chain glint dots
  px(ctx, Math.round((ax + bx - 17) / 2), topY + 18, '#e2e8f0');
  px(ctx, Math.round((ax + bx + 17) / 2), topY + 18, '#e2e8f0');

  // Curved coconut-moss & white-iron wire half-round basket (y=basketY..basketY+18)
  for (let row = 0; row < 16; row++) {
    const shrink = Math.floor((row * row) / 24);
    const rw = Math.max(10, 38 - shrink * 2);
    const rx0 = bx - Math.floor(rw / 2);
    rect(ctx, rx0, basketY + row, rw, 1, '#334155');
    if (rw > 4) {
      rect(ctx, rx0 + 2, basketY + row, rw - 4, 1, row % 4 === 0 ? '#92400e' : '#78350f');
      // White wrought-iron lattice wire bars crossing moss liner
      for (let wx = rx0 + 4; wx < rx0 + rw - 3; wx += 7) {
        rect(ctx, wx, basketY + row, 2, 1, '#e2e8f0');
      }
    }
  }
  // White wrought-iron basket top rim ring
  bevelRect(ctx, bx - 20, basketY - 2, 40, 5, '#f8fafc', '#475569');

  // Lush domed crown of deep emerald & sunlit fern foliage
  drawPixelEllipse(ctx, bx, basketY - 4, 20, 8, '#14532d');
  drawPixelEllipse(ctx, bx - 6, basketY - 6, 12, 6, '#16a34a');
  drawPixelEllipse(ctx, bx + 7, basketY - 5, 11, 5, '#15803d');
  drawPixelEllipse(ctx, bx - 2, basketY - 8, 8, 4, '#4ade80');

  // 5 graceful arching pinnate Boston fern fronds cascading down & outward!
  const fronds: readonly (readonly [number, number, number])[] = [
    [-16, -26, 46],
    [-8, -14, 58],
    [0, 2, 64],
    [8, 16, 56],
    [16, 26, 44],
  ];
  for (let fi = 0; fi < fronds.length; fi++) {
    const [sxOff, spreadX, dropH] = fronds[fi];
    const startX = bx + sxOff;
    const startY = basketY - 2;
    let px0 = startX;
    let py0 = startY;
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      // Parabolic outward arch then graceful downward cascade
      const nx = Math.round(startX + spreadX * Math.sin(t * Math.PI * 0.65) + sway * (t * 4.5));
      const ny = Math.round(startY - Math.sin(t * Math.PI) * 5 + dropH * t * t * 0.85 + dropH * t * 0.15);
      drawPixelLine(ctx, px0, py0, nx, ny, '#14532d', 2);
      // Paired feathered pinnate fern leaflets along both sides of stem
      const leafSpan = Math.max(2, Math.round((1 - t * 0.55) * 6));
      const leafCol = s <= 2 ? '#4ade80' : s <= 4 ? '#22c55e' : '#16a34a';
      const darkCol = '#14532d';
      rect(ctx, nx - leafSpan - 1, ny - 1, leafSpan * 2 + 3, 4, darkCol);
      rect(ctx, nx - leafSpan, ny, leafSpan * 2 + 1, 2, leafCol);
      if (s <= 3) {
        rect(ctx, nx - Math.floor(leafSpan * 0.6), ny, Math.max(2, leafSpan), 1, '#86efac');
      }
      px0 = nx;
      py0 = ny;
    }
  }
}

// ===========================================================================
// 1. LIVING ROOM — WALL & UPPER PROPS (1280x720)
// ===========================================================================

export function drawHiResLivingWallProps(ctx: CanvasRenderingContext2D, timeMs: number): void {
  ctx.save();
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
    const sp1 = 0.45 + 0.55 * Math.sin(timeMs / 340);
    const sp2 = 0.45 + 0.55 * Math.sin(timeMs / 460 + 2.1);
    const sp3 = 0.45 + 0.55 * Math.sin(timeMs / 520 + 4.0);
    if (sp1 > 0.35) drawSparkle4(ctx, gx + 42, gy + 48, sp1 > 0.75 ? 4 : 3, '#fde047', '#ffffff', sp1);
    if (sp2 > 0.4) drawSparkle4(ctx, gx + 16, gy + 20, sp2 > 0.78 ? 3 : 2, '#fef08a', '#ffffff', sp2);
    if (sp3 > 0.45) drawSparkle4(ctx, gx + 38, gy + 16, 2, '#e0f2fe', '#ffffff', sp3);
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
  // 1D. Woodgrain Loft Ladder (x=904..1000, y=36..400)
  // -------------------------------------------------------------------------
  {
    const lx = 904;
    const rx = 984;
    const ly = 36;
    const lh = 364;

    // Cast wall drop shadow behind rails
    pRect(ctx, lx + 5, ly + 4, 16, lh, '#1c0f07', 0.24);
    pRect(ctx, rx + 5, ly + 4, 16, lh, '#1c0f07', 0.24);

    // Rounded shaded oak rungs with cast shadows & dowel pegs
    for (let ry = 84; ry <= 368; ry += 48) {
      // Wall drop shadow below rung
      pRect(ctx, lx + 14, ry + 13, rx - lx - 12, 5, '#1c0f07', 0.22);
      // Rung body
      rect(ctx, lx + 12, ry, rx - lx - 8, 14, '#2a1508');
      rect(ctx, lx + 13, ry + 1, rx - lx - 10, 12, '#a47148');
      rect(ctx, lx + 13, ry + 1, rx - lx - 10, 3, '#d4a373');
      rect(ctx, lx + 13, ry + 2, rx - lx - 10, 1, '#e6be94');
      rect(ctx, lx + 13, ry + 10, rx - lx - 10, 3, '#6b4226');
      // Subtle woodgrain streaks along rung
      pRect(ctx, lx + 24, ry + 6, 22, 1, '#7c4d2b', 0.6);
      pRect(ctx, lx + 54, ry + 8, 18, 1, '#7c4d2b', 0.6);
    }

    // Left & right beveled oak side rails
    drawWoodPanel(ctx, lx, ly, 16, lh, '#754626', '#2a1508', true);
    drawWoodPanel(ctx, rx, ly, 16, lh, '#754626', '#2a1508', true);

    // Top iron loft mounting hooks
    for (const mx of [lx - 1, rx - 1]) {
      bevelRect(ctx, mx, ly, 18, 10, '#475569', '#0f172a');
      px(ctx, mx + 4, ly + 4, '#e2e8f0');
      px(ctx, mx + 13, ly + 4, '#e2e8f0');
    }

    // Wooden dowel pegs on rails aligned with every rung
    for (let ry = 84; ry <= 368; ry += 48) {
      for (const px0 of [lx + 5, rx + 5]) {
        rect(ctx, px0, ry + 4, 6, 6, '#3b1e0a');
        rect(ctx, px0 + 1, ry + 5, 4, 4, '#c48f5a');
        px(ctx, px0 + 1, ry + 5, '#edd0ae');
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

  ctx.restore();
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
  const { musicOn, chestUnlocked, timeMs, customMural, muralSize } = opts;

  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  // -------------------------------------------------------------------------
  // 2A. Ornate Carved Gallery Frame + Custom 16x16 Mural (fx=1096, fy=76, 84x84)
  // -------------------------------------------------------------------------
  if (customMural) {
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

    for (let idx = 0; idx < customMural.length; idx++) {
      const col = customMural[idx];
      if (!col) continue;
      const colX = ax + (idx % safeSize) * cellPx;
      const colY = ay + Math.floor(idx / safeSize) * cellPx;
      ctx.fillStyle = col;
      ctx.fillRect(colX, colY, cellPx, cellPx);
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
        ? 3 + Math.floor((0.5 + 0.5 * Math.sin(timeMs / 130 + m * 1.9)) * 13)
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
    const spinAngle = musicOn ? timeMs * 0.006 : 0.7;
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
    const armBob = musicOn ? Math.round(Math.sin(timeMs / 220) * 0.6) : 0;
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
        const phase = ((timeMs * 0.032 + ni * 28) % 80) / 80;
        const nx = dx + 24 + ni * 26 + Math.sin(timeMs / 360 + ni * 2.1) * 10;
        const ny = dy - 10 - phase * 68;
        const alpha = phase < 0.15 ? phase / 0.15 : phase > 0.78 ? (1 - phase) / 0.22 : 1;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        drawPixelNote(ctx, nx, ny, NOTE_COLS[ni % NOTE_COLS.length], ni === 1);
        ctx.restore();
      }
    }
  }

  // -------------------------------------------------------------------------
  // 2C. Ornate Iron-Bound Rune Dungeon Trapdoor (x=264..376, y=564..640)
  // -------------------------------------------------------------------------
  {
    const tx = 264;
    const ty = 564;
    const runePulse = 0.55 + 0.45 * Math.sin(timeMs / 420);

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
      const lift = ((timeMs * 0.024 + si * 19) % 36);
      const sx = tx + 52 + si * 3 + Math.sin(timeMs / 280 + si * 2) * 5;
      const sy = ty + 48 - lift;
      pRect(ctx, sx, sy, 2, 2, si % 2 === 0 ? '#67e8f9' : '#d8b4fe', 1 - lift / 38);
    }

    // Carved "地牢" emblem badge at bottom center of hatch
    rect(ctx, tx + 34, ty + 46, 44, 18, '#090d1f');
    rect(ctx, tx + 35, ty + 47, 42, 16, '#1e1b4b');
    pRect(ctx, tx + 35, ty + 47, 42, 1, '#38bdf8', 0.75);
    ctx.save();
    ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.fillText('地牢', tx + 56, ty + 57);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText('地牢', tx + 56, ty + 56);
    ctx.restore();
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
      const spA = 0.5 + 0.5 * Math.sin(timeMs / 280);
      const spB = 0.5 + 0.5 * Math.sin(timeMs / 340 + 2.1);
      drawSparkle4(ctx, cx + 34, cy + 6, spA > 0.7 ? 4 : 3, '#fde047', '#ffffff', spA);
      drawSparkle4(ctx, cx + 60, cy + 4, spB > 0.7 ? 4 : 3, '#6ee7b7', '#ffffff', spB);
    } else {
      // Classic dark recessed keyhole with metallic glint
      rect(ctx, kx + 8, ky + 6, 6, 5, '#451a03');
      rect(ctx, kx + 9, ky + 11, 4, 5, '#451a03');
      px(ctx, kx + 9, ky + 7, '#78350f');
    }
  }

  // -------------------------------------------------------------------------
  // 2E. Botanical Woven Sunroom Doorway Mat (x=1092..1208, y=588..672)
  // -------------------------------------------------------------------------
  {
    const mx = 1092;
    const my = 588;
    const mw = 116;
    const mh = 84;

    pRect(ctx, mx + 3, my + 4, mw, mh, '#0c2b16', 0.28);
    // Tiny woven fringe tassels on left & right edges
    for (let fy = my + 6; fy < my + mh - 6; fy += 6) {
      rect(ctx, mx - 4, fy, 4, 3, '#bbf7d0');
      rect(ctx, mx + mw, fy, 4, 3, '#bbf7d0');
    }
    // Outer forest border & rich emerald coir field
    bevelRect(ctx, mx, my, mw, mh, '#15803d', '#0c2b16');
    rect(ctx, mx + 4, my + 4, mw - 8, mh - 8, '#16a34a');

    // Braided border trim all around perimeter
    for (let bx = mx + 6; bx < mx + mw - 10; bx += 8) {
      rect(ctx, bx, my + 5, 5, 3, '#4ade80');
      rect(ctx, bx + 3, my + 5, 2, 3, '#14532d');
      rect(ctx, bx, my + mh - 8, 5, 3, '#4ade80');
      rect(ctx, bx + 3, my + mh - 8, 2, 3, '#14532d');
    }
    for (let by = my + 8; by < my + mh - 12; by += 8) {
      rect(ctx, mx + 5, by, 3, 5, '#4ade80');
      rect(ctx, mx + mw - 8, by, 3, 5, '#4ade80');
    }

    // Inner woven sage-emerald field with subtle basket-weave texture
    rect(ctx, mx + 10, my + 10, mw - 20, mh - 20, '#15803d');
    for (let wy = my + 12; wy < my + mh - 12; wy += 6) {
      for (let wx = mx + 12; wx < mx + mw - 14; wx += 10) {
        const shift = ((wy - my) % 12 === 0) ? 0 : 5;
        pRect(ctx, wx + shift, wy, 4, 2, '#22c55e', 0.5);
      }
    }

    // 4 delicate pixel leaf embroidery corners
    const leafCorners: readonly (readonly [number, number, number, number])[] = [
      [mx + 14, my + 14, 1, 1],
      [mx + mw - 18, my + 14, -1, 1],
      [mx + 14, my + mh - 18, 1, -1],
      [mx + mw - 18, my + mh - 18, -1, -1],
    ];
    for (const [lx0, ly0, dx, dy] of leafCorners) {
      rect(ctx, lx0, ly0, 4, 4, '#bbf7d0');
      rect(ctx, lx0 + dx * 4, ly0 + dy, 4, 2, '#86efac');
      rect(ctx, lx0 + dx, ly0 + dy * 4, 2, 4, '#86efac');
      px(ctx, lx0 + dx, ly0 + dy, '#fef08a');
    }

    // Crisp centered "花房 →" lettering
    ctx.save();
    ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0c2b16';
    ctx.fillText('花房 →', mx + mw / 2 + 1, my + mh / 2 + 2);
    ctx.fillStyle = '#f0fdf4';
    ctx.fillText('花房 →', mx + mw / 2, my + mh / 2);
    ctx.restore();
  }

  ctx.restore();
}

// ===========================================================================
// 3. LOFT ROOM — FULL HI-RES PROPS SCENE (1280x720)
// ===========================================================================

export function drawHiResLoftScene(
  ctx: CanvasRenderingContext2D,
  winSky: { s1: string; s2: string },
  timeMs: number
): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  // -------------------------------------------------------------------------
  // 3A. Dimensional Descending Oak Staircase (x=72..220, y=164..400)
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
    pRect(ctx, sx + 4, sy + 4, sw, sh, '#1c0f07', 0.26);
    bevelRect(ctx, sx, sy, sw, sh, '#6b3c1c', '#2a1508');
    // Recessed shadowy stairwell interior
    rect(ctx, sx + 10, sy + 10, sw - 20, sh - 12, '#2a170c');
    rect(ctx, sx + 10, sy + 10, sw - 20, 48, '#3b2112');
    rect(ctx, sx + 10, sy + 130, sw - 20, 54, '#1a0d06');

    // Left & right oak stair stringers
    drawWoodPanel(ctx, sx + 10, sy + 10, 12, sh - 12, '#7c4d2b', '#2a1508', true);
    drawWoodPanel(ctx, sx + sw - 22, sy + 10, 12, sh - 12, '#7c4d2b', '#2a1508', true);

    // 6 dimensional shaded oak stair treads descending smoothly
    for (let step = 0; step < 6; step++) {
      const ty = sy + 20 + step * 27;
      const inset = Math.max(0, 5 - step);
      const tx = sx + 22 + inset;
      const tw = sw - 44 - inset * 2;
      // Vertical riser shadow
      rect(ctx, tx, ty + 14, tw, 13, '#4a2610');
      rect(ctx, tx, ty + 14, tw, 3, '#2a1508');
      // Tread top with woodgrain & bullnose front highlight
      rect(ctx, tx - 2, ty, tw + 4, 15, '#2a1508');
      rect(ctx, tx - 1, ty + 1, tw + 2, 13, '#a47148');
      rect(ctx, tx - 1, ty + 1, tw + 2, 3, '#d4a373');
      rect(ctx, tx - 1, ty + 11, tw + 2, 3, '#7c4d2b');
      // Subtle grain lines across tread
      pRect(ctx, tx + 10, ty + 6, Math.floor(tw * 0.4), 1, '#7c4d2b', 0.55);
      pRect(ctx, tx + Math.floor(tw * 0.55), ty + 8, Math.floor(tw * 0.3), 1, '#c48f5a', 0.55);
    }

    // Turned wooden newel posts & handrail trim on bottom corners
    for (const nx of [sx + 6, sx + sw - 18]) {
      bevelRect(ctx, nx, sy + sh - 52, 12, 52, '#8b522c', '#2a1508');
      bevelRect(ctx, nx - 2, sy + sh - 58, 16, 8, '#a47148', '#2a1508');
    }
  }

  // -------------------------------------------------------------------------
  // 3B. Museum-Grade Upright Retro Arcade Cabinet (x=296..412, y=168..392)
  // -------------------------------------------------------------------------
  {
    const ax = 296;
    const ay = 168;
    const aw = 116;
    const ah = 224;

    pRect(ctx, ax + 4, ay + ah - 2, aw, 8, '#090414', 0.32);

    // Main sculpted violet/indigo cabinet silhouette
    bevelRect(ctx, ax, ay, aw, ah, '#4c1d95', '#160b2e');
    // Left & right side cheeks with glowing neon cyan/magenta T-molding trim
    const neonPulse = 0.72 + 0.28 * Math.sin(timeMs / 400);
    rect(ctx, ax + 2, ay + 4, 5, ah - 8, '#2e1065');
    rect(ctx, ax + aw - 7, ay + 4, 5, ah - 8, '#2e1065');
    pRect(ctx, ax + 3, ay + 6, 2, ah - 12, '#f43f5e', neonPulse);
    pRect(ctx, ax + aw - 5, ay + 6, 2, ah - 12, '#22d3ee', neonPulse);

    // Illuminated pixel-art marquee header ("ARCADE")
    bevelRect(ctx, ax + 8, ay + 8, aw - 16, 30, '#be123c', '#3b0722');
    rect(ctx, ax + 11, ay + 11, aw - 22, 12, '#f43f5e');
    rect(ctx, ax + 11, ay + 23, aw - 22, 12, '#fb7185');
    // Checkered neon rim accents
    for (let cx0 = ax + 12; cx0 < ax + aw - 14; cx0 += 8) {
      rect(ctx, cx0, ay + 11, 4, 2, '#fef08a');
      rect(ctx, cx0 + 4, ay + 33, 4, 2, '#22d3ee');
    }
    ctx.save();
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3b0722';
    ctx.fillText('ARCADE', ax + aw / 2 + 1, ay + 25);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('ARCADE', ax + aw / 2, ay + 24);
    ctx.restore();

    // Recessed speaker grille vents
    rect(ctx, ax + 12, ay + 41, aw - 24, 10, '#1e1b4b');
    for (let gx = ax + 16; gx < ax + aw - 16; gx += 6) {
      rect(ctx, gx, ay + 43, 3, 6, '#09090b');
    }

    // Curved CRT glass bezel & live animated mini pixel platformer game
    const sx = ax + 12;
    const sy = ay + 54;
    const sw = aw - 24; // 92
    const sh = 70;
    // Soft stepped CRT phosphor light spill onto surrounding cabinet bezel
    pRect(ctx, sx - 3, sy - 3, sw + 6, sh + 6, '#38bdf8', 0.14);
    bevelRect(ctx, sx, sy, sw, sh, '#1e293b', '#09090b');
    rect(ctx, sx + 4, sy + 4, sw - 8, sh - 8, '#090d24');

    // Deep night-nebula gradient bands & twinkling stars inside CRT screen
    pRect(ctx, sx + 4, sy + 18, sw - 8, 16, '#3b0764', 0.45);
    pRect(ctx, sx + 4, sy + 34, sw - 8, 18, '#0c4a6e', 0.35);
    const gameStars: readonly (readonly [number, number])[] = [
      [14, 15], [32, 18], [56, 13], [74, 19], [44, 24], [24, 29], [66, 28],
    ];
    for (let si = 0; si < gameStars.length; si++) {
      const [ox, oy] = gameStars[si];
      const tw = 0.55 + 0.45 * Math.sin(timeMs / 280 + si * 1.4);
      pRect(ctx, sx + ox, sy + oy, si % 3 === 0 ? 2 : 1, 1, si % 2 === 0 ? '#e0f2fe' : '#fde047', tw);
    }
    // Mini HUD hearts (left) + blinking "1UP" & score pips (right)
    for (let hi = 0; hi < 3; hi++) {
      rect(ctx, sx + 8 + hi * 7, sy + 8, 4, 4, '#f43f5e');
      px(ctx, sx + 9 + hi * 7, sy + 8, '#fecdd3');
    }
    if (Math.floor(timeMs / 420) % 2 === 0) {
      rect(ctx, sx + 54, sy + 8, 2, 4, '#4ade80');
      rect(ctx, sx + 58, sy + 8, 4, 4, '#4ade80');
      rect(ctx, sx + 64, sy + 8, 4, 4, '#4ade80');
    }
    for (let d = 0; d < 4; d++) {
      rect(ctx, sx + 70 + d * 4, sy + 8, 2, 4, '#fef08a');
    }
    // Grassy brick ground + floating mid-right platform with subtle brick seams
    rect(ctx, sx + 4, sy + sh - 14, sw - 8, 4, '#22c55e');
    rect(ctx, sx + 4, sy + sh - 13, sw - 8, 1, '#86efac');
    rect(ctx, sx + 4, sy + sh - 10, sw - 8, 6, '#92400e');
    for (let bx0 = sx + 12; bx0 < sx + sw - 8; bx0 += 12) {
      rect(ctx, bx0, sy + sh - 10, 1, 6, '#5c2d16');
    }
    rect(ctx, sx + 50, sy + 36, 28, 4, '#22c55e');
    rect(ctx, sx + 50, sy + 36, 28, 1, '#86efac');
    rect(ctx, sx + 50, sy + 40, 28, 4, '#92400e');

    // Patrolling bouncy emerald pixel slime enemy on lower right ground!
    const slimeX = sx + 58 + Math.round(Math.sin(timeMs / 520) * 14);
    const slimeSquish = Math.floor(timeMs / 240) % 2;
    const slimeY = sy + sh - 20 + slimeSquish;
    rect(ctx, slimeX, slimeY, 10, 6 - slimeSquish, '#10b981');
    rect(ctx, slimeX + 2, slimeY - 2, 6, 3, '#34d399');
    px(ctx, slimeX + 2, slimeY + 1, '#09090b');
    px(ctx, slimeX + 6, slimeY + 1, '#09090b');
    px(ctx, slimeX + 3, slimeY - 1, '#ffffff');

    // Animated jumping furry fox hero on CRT screen
    const jumpArc = Math.abs(Math.sin(timeMs / 300));
    const hx = sx + 18 + Math.round(Math.sin(timeMs / 900) * 10);
    const hy = sy + sh - 28 - Math.round(jumpArc * 16);
    // Fox ears, head, body & fluffy tail
    rect(ctx, hx + 1, hy - 3, 3, 3, '#f97316');
    rect(ctx, hx + 8, hy - 3, 3, 3, '#f97316');
    rect(ctx, hx + 1, hy, 10, 7, '#fb923c');
    rect(ctx, hx + 3, hy + 2, 2, 2, '#09090b');
    rect(ctx, hx + 7, hy + 2, 2, 2, '#09090b');
    rect(ctx, hx + 2, hy + 7, 8, 7, '#38bdf8');
    rect(ctx, hx - 3, hy + 8, 5, 4, '#fef3c7'); // tail tip

    // Spinning golden coins floating above platform + twinkling star glint
    const coinW = Math.max(2, Math.round(Math.abs(Math.cos(timeMs / 240)) * 7));
    for (let ci = 0; ci < 2; ci++) {
      const coinCx = sx + 58 + ci * 12;
      const coinCy = sy + 24 + Math.round(Math.sin(timeMs / 320 + ci) * 2);
      rect(ctx, coinCx - Math.floor(coinW / 2), coinCy, coinW, 8, '#facc15');
      if (coinW >= 4) rect(ctx, coinCx - 1, coinCy + 1, 2, 5, '#fef9c3');
    }
    if (Math.floor(timeMs / 320) % 2 === 0) {
      drawSparkle4(ctx, sx + 64, sy + 20, 3, '#fde047', '#ffffff', 0.9);
    }

    // Subtle scanlines & curved CRT glass diagonal specular reflection
    for (let ly = sy + 6; ly < sy + sh - 5; ly += 4) {
      pRect(ctx, sx + 4, ly, sw - 8, 1, '#020617', 0.25);
    }
    pRect(ctx, sx + 8, sy + 7, 16, 3, '#ffffff', 0.3);
    pRect(ctx, sx + 8, sy + 10, 6, 10, '#ffffff', 0.18);
    pRect(ctx, sx + sw - 16, sy + sh - 12, 8, 2, '#38bdf8', 0.22);

    // Angled control deck (y=296..328) with subtle CRT screen light reflection
    bevelRect(ctx, ax - 2, ay + 128, aw + 4, 30, '#1e293b', '#09090b');
    rect(ctx, ax, ay + 130, aw, 16, '#334155');
    pRect(ctx, ax + 14, ay + 130, aw - 28, 5, '#38bdf8', 0.14);
    rect(ctx, ax, ay + 146, aw, 3, '#22d3ee');
    rect(ctx, ax + 10, ay + 147, aw - 20, 1, '#a5f3fc');

    // Gleaming chrome-shaft red ball-top joystick on left
    const joyTilt = Math.round(Math.sin(timeMs / 420) * 2);
    // Dust washer collar
    drawPixelEllipse(ctx, ax + 25, ay + 142, 8, 3, '#09090b');
    drawPixelEllipse(ctx, ax + 25, ay + 141, 6, 2, '#475569');
    // Polished steel shaft + white highlight streak
    rect(ctx, ax + 23 + Math.floor(joyTilt / 2), ay + 131, 4, 12, '#64748b');
    rect(ctx, ax + 24 + Math.floor(joyTilt / 2), ay + 131, 2, 11, '#f8fafc');
    // Multi-tone glossy crimson ball-top with crisp specular shine
    rect(ctx, ax + 20 + joyTilt, ay + 122, 11, 11, '#450a0a');
    rect(ctx, ax + 21 + joyTilt, ay + 123, 9, 9, '#dc2626');
    rect(ctx, ax + 21 + joyTilt, ay + 123, 7, 6, '#ef4444');
    rect(ctx, ax + 22 + joyTilt, ay + 124, 3, 3, '#fca5a5');
    px(ctx, ax + 22 + joyTilt, ay + 124, '#ffffff');

    // 6 colorful backlit arcade buttons (2x3 grid) with animated press highlight
    const activeBtn = Math.floor(timeMs / 260) % 6;
    for (let bi = 0; bi < 6; bi++) {
      const col = ARCADE_BTN_COLS[bi];
      const bx0 = ax + 50 + (bi % 3) * 18;
      const by0 = ay + 131 + Math.floor(bi / 3) * 9;
      const pressed = bi === activeBtn ? 1 : 0;
      pRect(ctx, bx0 - 1, by0 - 1, 13, 9, col, bi === activeBtn ? 0.35 : 0.14);
      rect(ctx, bx0, by0, 11, 7, '#09090b');
      rect(ctx, bx0 + 1, by0 + 1 + pressed, 9, 5 - pressed, col);
      rect(ctx, bx0 + 2, by0 + 1 + pressed, 4, 2, '#ffffff');
    }

    // Lower coin-door panel with metallic rivets, gleaming chrome coin slots & backlit "25¢" reject buttons!
    bevelRect(ctx, ax + 10, ay + 164, aw - 20, 52, '#2e1065', '#0f0720');
    // Retro diagonal magenta-cyan cabinet kickplate accent stripes
    drawPixelLine(ctx, ax + 12, ay + 174, ax + 20, ay + 166, '#f43f5e', 2);
    drawPixelLine(ctx, ax + aw - 20, ay + 166, ax + aw - 12, ay + 174, '#22d3ee', 2);
    bevelRect(ctx, ax + 22, ay + 170, aw - 44, 40, '#1e293b', '#09090b');
    // Corner metallic coin-door bolts + keyhole lock
    for (const [rx, ry] of [[ax + 25, ay + 173], [ax + aw - 27, ay + 173], [ax + 25, ay + 205], [ax + aw - 27, ay + 205]]) {
      rect(ctx, rx, ry, 2, 2, '#94a3b8');
      px(ctx, rx, ry, '#f8fafc');
    }
    rect(ctx, ax + aw / 2 - 2, ay + 173, 4, 4, '#cbd5e1');
    px(ctx, ax + aw / 2, ay + 174, '#09090b');
    for (const rx0 of [ax + 34, ax + 64]) {
      // Polished chrome coin mechanism plate
      rect(ctx, rx0 - 1, ay + 179, 17, 25, '#09090b');
      rect(ctx, rx0, ay + 180, 15, 23, '#475569');
      rect(ctx, rx0, ay + 180, 15, 2, '#cbd5e1');
      // Backlit crimson 25¢ reject button
      pRect(ctx, rx0 + 1, ay + 182, 13, 8, '#f43f5e', 0.35);
      rect(ctx, rx0 + 2, ay + 183, 11, 6, '#e11d48');
      rect(ctx, rx0 + 3, ay + 184, 5, 2, '#fecdd3');
      px(ctx, rx0 + 3, ay + 184, '#ffffff');
      // Vertical chrome coin insertion slit with glint
      rect(ctx, rx0 + 11, ay + 184, 2, 5, '#09090b');
      px(ctx, rx0 + 10, ay + 184, '#f8fafc');
      // Recessed metallic coin return pocket
      rect(ctx, rx0 + 2, ay + 193, 11, 8, '#09090b');
      rect(ctx, rx0 + 3, ay + 194, 9, 5, '#334155');
      rect(ctx, rx0 + 4, ay + 194, 7, 1, '#94a3b8');
    }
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
    const clX = scx + ((Math.floor(timeMs / 90) % 72) + 4);
    rect(ctx, clX, scy + 10, 18, 6, '#ffffff');
    rect(ctx, clX + 4, scy + 7, 10, 4, '#ffffff');
    // Rolling pixel meadow & tiny pixel tree
    rect(ctx, scx, scy + sch - 16, scw, 5, '#22c55e');
    rect(ctx, scx, scy + sch - 11, scw, 11, '#15803d');
    rect(ctx, scx + 12, scy + sch - 28, 4, 12, '#78350f');
    rect(ctx, scx + 7, scy + sch - 38, 14, 12, '#16a34a');
    // Animated hopping blue adventurer + bobbing gold star
    const hopY = Math.round(Math.abs(Math.sin(timeMs / 260)) * 10);
    const pHeroX = scx + 34 + Math.round(Math.sin(timeMs / 800) * 8);
    const pHeroY = scy + sch - 30 - hopY;
    rect(ctx, pHeroX, pHeroY, 10, 14, '#0f172a');
    rect(ctx, pHeroX + 1, pHeroY + 1, 8, 6, '#fde68a');
    rect(ctx, pHeroX + 1, pHeroY + 7, 8, 6, '#38bdf8');
    rect(ctx, pHeroX + 2, pHeroY - 2, 8, 3, '#ef4444');
    // Sparkling golden star target
    drawSparkle4(ctx, scx + 76, scy + 30 + Math.round(Math.sin(timeMs / 320) * 3), 5, '#facc15', '#ffffff');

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
      const tw = 0.4 + 0.6 * Math.sin(timeMs / 420 + ph);
      if (tw > 0.72) {
        drawSparkle4(ctx, gx + ox, gy + oy, 3, '#fef08a', '#ffffff', tw);
      } else {
        pRect(ctx, gx + ox, gy + oy, 2, 2, '#ffffff', tw);
      }
    }

    // Periodic shooting star glint streaking diagonally across the skylight
    const meteorCycle = (timeMs % 5200) / 5200;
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
    const lensTw = 0.55 + 0.45 * Math.sin(timeMs / 380);
    if (lensTw > 0.6) {
      drawSparkle4(ctx, 843, 243, lensTw > 0.85 ? 4 : 3, '#bae6fd', '#ffffff', lensTw);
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
      const gA = 0.5 + 0.5 * Math.sin(timeMs / 360);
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
      const spC = 0.5 + 0.5 * Math.sin(timeMs / 410 + 1.4);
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
    const dormPulse = 0.55 + 0.45 * Math.sin(timeMs / 460);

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
    if (Math.sin(timeMs / 900) > -0.76) {
      const glance = Math.round(Math.sin(timeMs / 1800) * 2);
      for (const ex of [1114 + glance, 1138 + glance]) {
        pRect(ctx, ex - 2, 228, 12, 9, '#be123c', 0.45);
        rect(ctx, ex, 230, 8, 5, '#f43f5e');
        rect(ctx, ex + 2, 231, 3, 3, '#fda4af');
        px(ctx, ex + 2, 231, '#ffffff');
      }
    }

    // Fluttering yellow Daoist paper talisman with red cinnabar seal calligraphy
    const flutter = Math.round(Math.sin(timeMs / 380) * 1.5);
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
      const lift = (timeMs * 0.052 + wi * 44) % 196;
      const wy = 382 - lift;
      const wx = 1078 + wi * 24 + Math.sin(timeMs / 420 + wi * 1.9) * 8;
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

  ctx.restore();
}

// ===========================================================================
// 4. SUNROOM — FULL BOTANICAL CONSERVATORY SCENE (1280x720)
// ===========================================================================

function drawConservatoryCloud(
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

function drawTerracottaPot(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  // Grounded pot contact shadow on wooden bench
  drawPixelEllipse(ctx, x + 24, y + 42, 21, 3, '#2b1608', 0.36);

  // Tapered pot body (y+10..y+42) with 1px outline & 5-stop cylindrical clay shading!
  for (let row = 0; row < 32; row++) {
    const taper = Math.floor(row * 0.22);
    const rw = 44 - taper * 2;
    const rx0 = x + 2 + taper;
    rect(ctx, rx0, y + 10 + row, rw, 1, '#3b1206');
    if (rw > 4) {
      const ix = rx0 + 1;
      const iw = rw - 2;
      rect(ctx, ix, y + 10 + row, iw, 1, '#c2410c');
      // 5-stop cylindrical terracotta lighting: warm specular left → bright clay → base → shaded → deep shadow right
      rect(ctx, ix + 1, y + 10 + row, Math.max(4, Math.floor(iw * 0.28)), 1, '#ea580c');
      rect(ctx, ix + 3, y + 10 + row, 2, 1, '#fb923c');
      if (row > 3 && row < 27) {
        px(ctx, ix + 4, y + 10 + row, '#fed7aa');
      }
      rect(ctx, ix + iw - Math.max(5, Math.floor(iw * 0.3)), y + 10 + row, Math.max(4, Math.floor(iw * 0.28)), 1, '#9a3412');
      rect(ctx, ix + iw - 3, y + 10 + row, 3, 1, '#7c2d12');
      // Cast shadow directly under overhanging flared rim
      if (row < 3) {
        pRect(ctx, ix, y + 10 + row, iw, 1, '#3b1206', 0.42 - row * 0.12);
      }
      // Subtle embossed decorative pottery shoulder rib & mineral patina flecks near base
      if (row === 8) rect(ctx, ix + 1, y + 10 + row, iw - 2, 1, '#fb923c', );
      if (row === 9) rect(ctx, ix + 1, y + 10 + row, iw - 2, 1, '#7c2d12');
      if (row >= 26 && (row % 2 === 0)) {
        pRect(ctx, ix + 6 + (row % 5) * 4, y + 10 + row, 3, 1, '#fde68a', 0.28);
      }
    }
  }
  // Curved flared terracotta rim lip with 1px outline & glossy upper highlight (y+1..y+11)
  rect(ctx, x, y + 2, 48, 9, '#3b1206');
  rect(ctx, x + 1, y + 3, 46, 7, '#d9531e');
  rect(ctx, x + 2, y + 3, 44, 1, '#fdba74');
  rect(ctx, x + 3, y + 4, 13, 4, '#ea580c');
  rect(ctx, x + 5, y + 4, 4, 3, '#fb923c');
  rect(ctx, x + 34, y + 4, 12, 5, '#9a3412');
  rect(ctx, x + 41, y + 4, 5, 5, '#7c2d12');

  // Rich dark mounded potting soil with perlite grains & velvety moss tufts
  drawPixelEllipse(ctx, x + 24, y + 1, 20, 4, '#2a1206');
  drawPixelEllipse(ctx, x + 24, y, 17, 3, '#4a2410');
  for (const [sx, sy] of [[x + 12, y], [x + 21, y - 1], [x + 31, y + 1], [x + 36, y - 1]]) {
    px(ctx, sx, sy, '#a8a29e');
  }
  drawPixelEllipse(ctx, x + 13, y + 1, 5, 2, '#15803d');
  px(ctx, x + 12, y, '#4ade80');
  drawPixelEllipse(ctx, x + 34, y + 1, 4, 2, '#16a34a');
  px(ctx, x + 33, y, '#86efac');
}

/**
 * Koi-density sculpted serrated botanical leaf with 1px outline, midrib & lateral veins.
 */
function drawSculptedLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: -1 | 1,
  len: number,
  dark: string,
  mid: string,
  hi: string
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const steps = Math.max(6, Math.round(len));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const lx = ix + Math.round(dir * s);
    const ly = iy - Math.round(Math.sin(t * Math.PI * 0.72) * 5) + Math.round(t * 2);
    const halfH = Math.max(1, Math.round(Math.sin(t * Math.PI) * 3.8));
    // 1px dark outline
    rect(ctx, lx, ly - halfH - 1, 2, halfH * 2 + 2, '#0c2b16');
    // Upper sunlit blade & lower shaded blade
    rect(ctx, lx, ly - halfH, 1, halfH, hi);
    rect(ctx, lx, ly, 1, halfH, s % 2 === 0 ? mid : dark);
    // Pale central midrib vein
    if (s > 1 && s < steps - 1) {
      px(ctx, lx, ly, '#bbf7d0');
    }
  }
}

/**
 * Miniature spiraled crimson velvet rose head (reusable for primary & companion blooms).
 */
function drawRoseHead(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  radius: number
): void {
  // Calyx sepals cradling rose base
  rect(ctx, bx - Math.floor(radius * 0.5), by - 1, radius, 3, '#14532d');
  px(ctx, bx - Math.floor(radius * 0.6), by + 1, '#16a34a');
  px(ctx, bx + Math.floor(radius * 0.6), by + 1, '#16a34a');

  const cy = by - Math.round(radius * 0.72);
  // 1px deep burgundy outline + layered scalloped outer velvet petals
  drawPixelEllipse(ctx, bx, cy, radius + 1, Math.max(5, radius - 1), '#4c0519');
  drawPixelEllipse(ctx, bx - Math.round(radius * 0.36), cy - 1, Math.round(radius * 0.56), Math.round(radius * 0.52), '#be123c');
  drawPixelEllipse(ctx, bx + Math.round(radius * 0.36), cy, Math.round(radius * 0.54), Math.round(radius * 0.5), '#9f1239');
  drawPixelEllipse(ctx, bx, cy - Math.round(radius * 0.34), Math.round(radius * 0.64), Math.round(radius * 0.48), '#e11d48');
  // Curled sunlit petal rims
  drawPixelEllipse(ctx, bx - 1, cy - Math.round(radius * 0.14), Math.round(radius * 0.56), Math.round(radius * 0.46), '#f43f5e');
  // Inner spiraled crimson whorl shadows & blush highlights
  drawPixelEllipse(ctx, bx, cy, Math.max(3, Math.round(radius * 0.34)), Math.max(3, Math.round(radius * 0.3)), '#881337');
  drawPixelEllipse(ctx, bx - 1, cy - 1, Math.max(2, Math.round(radius * 0.24)), Math.max(2, Math.round(radius * 0.2)), '#fb7185');
  rect(ctx, bx - Math.round(radius * 0.42), cy - Math.round(radius * 0.38), Math.max(3, Math.round(radius * 0.55)), 1, '#ffe4e6');
  rect(ctx, bx + 1, cy + Math.round(radius * 0.18), Math.max(2, Math.round(radius * 0.3)), 1, '#fda4af');
  px(ctx, bx - 1, cy - 2, '#fff1f2');
}

function drawRoseFlower(
  ctx: CanvasRenderingContext2D,
  cx: number,
  potY: number,
  bloom: number,
  sway: number
): void {
  const stemH = 26 + bloom * 15;
  const topY = potY - stemH;

  // Lush basal leafy bush spilling softly over terracotta pot rim!
  drawSculptedLeaf(ctx, cx - 2, potY - 3, -1, 13, '#14532d', '#15803d', '#22c55e');
  drawSculptedLeaf(ctx, cx + 2, potY - 2, 1, 12, '#14532d', '#16a34a', '#4ade80');

  // Secondary arching side branch with unfurling rosebud (present even at bloom === 1!)
  const sideX = cx - 12 + Math.floor(sway * 0.6);
  const sideY = potY - Math.round(stemH * 0.62);
  drawPixelLine(ctx, cx - 1, potY - 10, sideX, sideY, '#14532d', 2);
  drawPixelLine(ctx, cx, potY - 10, sideX + 1, sideY, '#16a34a', 1);
  if (bloom >= 1) {
    drawRoseHead(ctx, sideX, sideY, bloom >= 3 ? 8 : 6);
  }
  if (bloom >= 2) {
    const rSideX = cx + 13 + Math.floor(sway * 0.7);
    const rSideY = potY - Math.round(stemH * 0.72);
    drawPixelLine(ctx, cx + 1, potY - 14, rSideX, rSideY, '#14532d', 2);
    drawRoseHead(ctx, rSideX, rSideY, bloom >= 3 ? 9 : 7);
  }

  // Primary curved thorny rose stem with bright highlight edge
  drawPixelLine(ctx, cx, potY - 1, cx + sway, topY, '#0c2b16', 4);
  drawPixelLine(ctx, cx, potY - 1, cx + sway, topY, '#15803d', 2);
  drawPixelLine(ctx, cx - 1, potY - 2, cx - 1 + sway, topY, '#4ade80', 1);
  // Crisp rose thorns & mid-stem serrated compound leaves
  px(ctx, cx + 3, potY - 15, '#86efac');
  px(ctx, cx - 3, potY - 25, '#86efac');
  drawSculptedLeaf(ctx, cx - 2 + Math.floor(sway * 0.4), potY - 16, -1, 11, '#14532d', '#16a34a', '#4ade80');
  drawSculptedLeaf(ctx, cx + 2 + Math.floor(sway * 0.5), potY - 22, 1, 11, '#14532d', '#16a34a', '#4ade80');

  if (bloom <= 0) return;

  // Primary grand velvet rose blossom (already sculpted & multi-petaled at bloom === 1!)
  const mainR = bloom === 1 ? 9 : bloom === 2 ? 12 : 14;
  drawRoseHead(ctx, cx + sway, topY, mainR);
}

/**
 * Multi-layered radial golden sunflower blossom (16 pointed petals + Fibonacci seed disk).
 */
function drawSunflowerHead(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  petR: number,
  diskR: number
): void {
  // Back layer: 8 rich amber-gold pointed petals
  for (let i = 0; i < 8; i++) {
    const ang = ((i + 0.5) / 8) * Math.PI * 2;
    const tipX = bx + Math.round(Math.cos(ang) * (petR + 3));
    const tipY = by + Math.round(Math.sin(ang) * (petR + 3));
    const midX = bx + Math.round(Math.cos(ang) * (petR * 0.78));
    const midY = by + Math.round(Math.sin(ang) * (petR * 0.78));
    drawPixelLine(ctx, midX, midY, tipX, tipY, '#78350f', 5);
    drawPixelLine(ctx, midX, midY, tipX, tipY, '#d97706', 3);
    px(ctx, tipX, tipY, '#f59e0b');
  }
  // Front layer: 8 radiant lemon-gold overlapping pointed petals with sunlit tips
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const tipX = bx + Math.round(Math.cos(ang) * (petR + 4));
    const tipY = by + Math.round(Math.sin(ang) * (petR + 4));
    const midX = bx + Math.round(Math.cos(ang) * (petR * 0.72));
    const midY = by + Math.round(Math.sin(ang) * (petR * 0.72));
    drawPixelLine(ctx, midX, midY, tipX, tipY, '#713f12', 5);
    drawPixelLine(ctx, midX, midY, tipX, tipY, '#facc15', 3);
    drawPixelLine(ctx, midX, midY, tipX, tipY, '#fef08a', 1);
  }
  // Golden pollen collar & textured espresso seed disk
  drawPixelEllipse(ctx, bx, by, diskR + 1, diskR + 1, '#451a03');
  drawPixelEllipse(ctx, bx, by, diskR, diskR, '#2b1608');
  drawPixelEllipse(ctx, bx, by, Math.max(3, diskR - 1), Math.max(3, diskR - 1), '#5c2d16');
  for (let sy = -diskR + 2; sy <= diskR - 2; sy += 2) {
    for (let sx = -diskR + 2; sx <= diskR - 2; sx += 2) {
      if (sx * sx + sy * sy <= (diskR - 1) * (diskR - 1)) {
        px(ctx, bx + sx, by + sy, (sx + sy) % 4 === 0 ? '#b45309' : '#3b1e0a');
      }
    }
  }
  // Subtle sunlit amber arc on upper-left seed disk
  rect(ctx, bx - Math.floor(diskR * 0.55), by - Math.floor(diskR * 0.55), 3, 2, '#f59e0b');
}

function drawSunflower(
  ctx: CanvasRenderingContext2D,
  cx: number,
  potY: number,
  bloom: number,
  sway: number
): void {
  const stemH = 28 + bloom * 16;
  const topY = potY - stemH;

  // Lush broad veined basal sunflower leaves hugging pot rim
  drawSculptedLeaf(ctx, cx - 2, potY - 4, -1, 14, '#14532d', '#15803d', '#4ade80');
  drawSculptedLeaf(ctx, cx + 2, potY - 6, 1, 13, '#14532d', '#16a34a', '#4ade80');

  // Sturdy slightly arching fibrous sunflower stem
  drawPixelLine(ctx, cx, potY - 1, cx + sway, topY, '#0c2b16', 5);
  drawPixelLine(ctx, cx, potY - 1, cx + sway, topY, '#15803d', 3);
  drawPixelLine(ctx, cx - 1, potY - 2, cx - 1 + sway, topY, '#4ade80', 1);
  // Broad mid-stem heart leaves
  drawSculptedLeaf(ctx, cx - 2 + Math.floor(sway * 0.4), potY - 18, -1, 12, '#14532d', '#22c55e', '#86efac');
  drawSculptedLeaf(ctx, cx + 2 + Math.floor(sway * 0.5), potY - 24, 1, 12, '#14532d', '#22c55e', '#86efac');

  if (bloom <= 0) return;

  // Secondary companion sunflower bud/blossom on side branch!
  if (bloom >= 2) {
    const sx = cx + 14 + Math.floor(sway * 0.6);
    const sy = potY - Math.round(stemH * 0.68);
    drawPixelLine(ctx, cx + 1, potY - 15, sx, sy, '#14532d', 3);
    drawPixelLine(ctx, cx + 1, potY - 15, sx, sy, '#22c55e', 1);
    drawSunflowerHead(ctx, sx, sy - 4, bloom >= 3 ? 7 : 6, 4);
  }

  // Primary sunflower head (already sculpted with pointed golden crown petals at bloom === 1!)
  const petR = bloom === 1 ? 8 : bloom === 2 ? 11 : 13;
  const diskR = bloom === 1 ? 5 : bloom === 2 ? 7 : 8;
  drawSunflowerHead(ctx, cx + sway, topY - 7, petR, diskR);
}

/**
 * Cupped multi-petal blush-rose & cream botanical tulip goblet.
 */
function drawTulipCup(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  w: number,
  h: number,
  mainCol: string,
  hiCol: string,
  outCol: string
): void {
  const hw = Math.floor(w / 2);
  // Rounded goblet base + dark 1px botanical outline
  drawPixelEllipse(ctx, bx, by - Math.floor(h * 0.42), hw, Math.floor(h * 0.52), outCol);
  drawPixelEllipse(ctx, bx, by - Math.floor(h * 0.42), Math.max(2, hw - 1), Math.max(2, Math.floor(h * 0.52) - 1), shadeHex(mainCol, -0.18));
  // Left & right sculpted overlapping wing petals
  for (let row = 0; row < h - 3; row++) {
    const t = row / Math.max(1, h - 3);
    const spread = Math.round(hw * (0.62 + 0.38 * Math.sin(t * Math.PI * 0.85)));
    rect(ctx, bx - spread, by - h + row, 4, 1, outCol);
    rect(ctx, bx - spread + 1, by - h + row, 2, 1, mainCol);
    rect(ctx, bx + spread - 4, by - h + row, 4, 1, outCol);
    rect(ctx, bx + spread - 3, by - h + row, 2, 1, shadeHex(mainCol, -0.12));
  }
  // Center front cupped petal with warm creamy blush highlight & sunlit specular streak!
  const cw = Math.max(6, Math.round(w * 0.52));
  const chw = Math.floor(cw / 2);
  for (let row = 0; row < h; row++) {
    const t = row / Math.max(1, h - 1);
    const curW = Math.max(3, Math.round(cw * Math.sin(Math.min(1, t * 0.85 + 0.15) * Math.PI * 0.82)));
    const x0 = bx - Math.floor(curW / 2);
    rect(ctx, x0 - 1, by - h - 1 + row, curW + 2, 1, outCol);
    rect(ctx, x0, by - h - 1 + row, curW, 1, row > h - 4 ? '#fef08a' : mainCol);
    if (curW >= 4 && row < h - 3) {
      rect(ctx, x0 + 1, by - h - 1 + row, Math.max(1, chw - 1), 1, hiCol);
    }
  }
  rect(ctx, bx - 1, by - h, 2, 3, '#ffffff');
}

function drawTulipFlower(
  ctx: CanvasRenderingContext2D,
  cx: number,
  potY: number,
  bloom: number,
  sway: number
): void {
  const stemH = 26 + bloom * 15;
  const topY = potY - stemH;

  // Sweeping curved arching sword-shaped tulip leaves emerging organically from pot soil!
  const leafCurves: readonly [number, number, number][] = [
    [-1, 15, 28],
    [1, 16, 25],
    [-1, 10, 20],
    [1, 10, 18],
  ];
  for (const [dir, reachX, reachH] of leafCurves) {
    let lx0 = cx + dir * 2;
    let ly0 = potY;
    for (let s = 1; s <= 5; s++) {
      const t = s / 5;
      const nx = cx + dir * Math.round(2 + reachX * Math.sin(t * Math.PI * 0.65) + sway * t * 0.4);
      const ny = potY - Math.round(reachH * t);
      const thick = Math.max(2, 5 - Math.floor(t * 3));
      drawPixelLine(ctx, lx0, ly0, nx, ny, '#14532d', thick + 1);
      drawPixelLine(ctx, lx0, ly0, nx, ny, dir < 0 ? '#22c55e' : '#16a34a', thick - 1);
      drawPixelLine(ctx, lx0, ly0 - 1, nx, ny - 1, '#86efac', 1);
      lx0 = nx;
      ly0 = ny;
    }
  }

  // Flanking companion tulip stems & cupped blooms (2 tulips at bloom === 1, lush trio at bloom >= 2!)
  if (bloom >= 1) {
    const lx = cx - 10 + Math.floor(sway * 0.7);
    const ly = potY - Math.round(stemH * 0.78);
    drawPixelLine(ctx, cx - 2, potY - 1, lx, ly, '#14532d', 3);
    drawPixelLine(ctx, cx - 2, potY - 1, lx, ly, '#22c55e', 1);
    drawTulipCup(ctx, lx, ly, bloom >= 2 ? 12 : 10, bloom >= 2 ? 14 : 12, '#fb7185', '#ffe4e6', '#881337');
  }
  if (bloom >= 2) {
    const rx = cx + 11 + Math.floor(sway * 0.75);
    const ry = potY - Math.round(stemH * 0.84);
    drawPixelLine(ctx, cx + 2, potY - 1, rx, ry, '#14532d', 3);
    drawPixelLine(ctx, cx + 2, potY - 1, rx, ry, '#22c55e', 1);
    drawTulipCup(ctx, rx, ry, 12, 14, '#f472b6', '#fce7f3', '#831843');
  }

  // Primary tall slender tulip stem + sculpted goblet tulip blossom
  drawPixelLine(ctx, cx, potY - 1, cx + sway, topY, '#14532d', 3);
  drawPixelLine(ctx, cx, potY - 1, cx + sway, topY, '#22c55e', 2);
  drawPixelLine(ctx, cx + 1, potY - 1, cx + 1 + sway, topY, '#bbf7d0', 1);
  if (bloom <= 0) return;

  const tw = bloom === 1 ? 13 : bloom === 2 ? 16 : 18;
  const th = bloom === 1 ? 16 : bloom === 2 ? 19 : 21;
  drawTulipCup(ctx, cx + sway, topY, tw, th, '#ec4899', '#fbcfe8', '#831843');
}

/**
 * Billowing cloud of individual 4-petal azure/periwinkle/lavender hydrangea florets!
 */
function drawHydrangeaCluster(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  rad: number,
  scale: number
): void {
  drawPixelEllipse(ctx, bx, by, rad + 1, rad, '#0c4a6e');
  drawPixelEllipse(ctx, bx, by, rad - 1, Math.max(3, rad - 2), '#0369a1');
  const florets: readonly (readonly [number, number, string, string])[] = [
    [-9, -8, '#7dd3fc', '#e0f2fe'], [-2, -11, '#bae6fd', '#ffffff'], [6, -9, '#818cf8', '#e0e7ff'],
    [-11, -2, '#38bdf8', '#bae6fd'], [-5, -5, '#e0f2fe', '#ffffff'], [2, -5, '#7dd3fc', '#e0f2fe'], [9, -3, '#a5b4fc', '#e0e7ff'],
    [-8, 4, '#818cf8', '#c7d2fe'], [-2, 2, '#38bdf8', '#bae6fd'], [5, 3, '#c4b5fd', '#f3e8ff'],
    [-1, -8, '#38bdf8', '#e0f2fe'], [6, -6, '#bae6fd', '#ffffff'], [-6, -1, '#c4b5fd', '#f3e8ff'], [2, 0, '#e0f2fe', '#ffffff'],
    [-5, 6, '#38bdf8', '#7dd3fc'], [3, 6, '#818cf8', '#c7d2fe'],
  ];
  for (const [ox, oy, col, hi] of florets) {
    const fx = bx + Math.round(ox * scale);
    const fy = by + Math.round(oy * scale);
    // Crisp 4-petal floret cross with 1px dark cleft & sunlit upper petal + golden center!
    rect(ctx, fx - 3, fy - 1, 7, 3, '#0c4a6e');
    rect(ctx, fx - 1, fy - 3, 3, 7, '#0c4a6e');
    rect(ctx, fx - 2, fy - 1, 5, 2, col);
    rect(ctx, fx - 1, fy - 2, 2, 5, col);
    px(ctx, fx - 1, fy - 2, hi);
    px(ctx, fx - 2, fy - 1, hi);
    px(ctx, fx, fy, '#fef08a');
  }
}

function drawHydrangeaFlower(
  ctx: CanvasRenderingContext2D,
  cx: number,
  potY: number,
  bloom: number,
  sway: number
): void {
  const stemH = 24 + bloom * 14;
  const topY = potY - stemH;

  // Lush broad serrated hydrangea leaves spilling over terracotta rim
  drawSculptedLeaf(ctx, cx - 2, potY - 4, -1, 14, '#14532d', '#15803d', '#4ade80');
  drawSculptedLeaf(ctx, cx + 2, potY - 4, 1, 14, '#14532d', '#16a34a', '#4ade80');

  // Woody branched hydrangea stems
  drawPixelLine(ctx, cx, potY - 1, cx + sway, topY, '#0c2b16', 4);
  drawPixelLine(ctx, cx, potY - 1, cx + sway, topY, '#15803d', 2);
  drawPixelLine(ctx, cx - 1, potY - 2, cx - 1 + sway, topY, '#4ade80', 1);
  drawSculptedLeaf(ctx, cx - 2 + Math.floor(sway * 0.4), potY - 16, -1, 11, '#14532d', '#16a34a', '#4ade80');
  drawSculptedLeaf(ctx, cx + 2 + Math.floor(sway * 0.4), potY - 17, 1, 11, '#14532d', '#16a34a', '#4ade80');

  if (bloom <= 0) return;

  // Secondary companion hydrangea dome (bloom >= 2)
  if (bloom >= 2) {
    const sx = cx - 11 + Math.floor(sway * 0.7);
    const sy = topY + 6;
    drawPixelLine(ctx, cx - 1, potY - 12, sx, sy, '#14532d', 2);
    drawHydrangeaCluster(ctx, sx, sy - 4, bloom >= 3 ? 11 : 9, bloom >= 3 ? 0.74 : 0.62);
  }
  if (bloom >= 3) {
    const rx = cx + 12 + Math.floor(sway * 0.7);
    const ry = topY + 7;
    drawPixelLine(ctx, cx + 1, potY - 12, rx, ry, '#14532d', 2);
    drawHydrangeaCluster(ctx, rx, ry - 4, 10, 0.68);
  }

  // Primary billowing hydrangea cluster (already rich 4-petal floret bouquet at bloom === 1!)
  const rad = bloom === 1 ? 11 : bloom === 2 ? 14 : 16;
  const sc = bloom === 1 ? 0.72 : bloom === 2 ? 0.94 : 1.08;
  drawHydrangeaCluster(ctx, cx + sway, topY - 8, rad, sc);
}

export function drawHiResSunroomScene(
  ctx: CanvasRenderingContext2D,
  winSky: { s1: string; s2: string },
  skyMode: 'day' | 'sunset' | 'night',
  flowerBloom: number,
  timeMs: number
): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  // -------------------------------------------------------------------------
  // 4A. Conservatory Sky & Tall Arched White-Iron Glass Panes (y=0..300)
  // -------------------------------------------------------------------------
  rect(ctx, 0, 0, HIRES_W, 148, winSky.s1);
  // Crisp 4x4 Bayer dither transition band (y=148..244)
  for (let dy = 0; dy < 96; dy += 2) {
    const ratio = dy / 96;
    for (let dx = 0; dx < HIRES_W; dx += 4) {
      const th = BAYER4[(dy >> 1) & 3][(dx >> 2) & 3] / 16;
      ctx.fillStyle = ratio > th ? winSky.s2 : winSky.s1;
      ctx.fillRect(dx, 148 + dy, 4, 2);
    }
  }
  rect(ctx, 0, 244, HIRES_W, 56, winSky.s2);

  // Sky celestial / cloud details visible through glass
  if (skyMode === 'day' || skyMode === 'sunset') {
    const cTint = skyMode === 'day' ? '#f1f5f9' : '#fed7aa';
    const cSh = skyMode === 'day' ? '#cbd5e1' : '#fb923c';
    const c1x = ((timeMs * 0.015) % (HIRES_W + 240)) - 120;
    const c2x = (((timeMs * 0.011) + 640) % (HIRES_W + 240)) - 120;
    drawConservatoryCloud(ctx, c1x, 86, 1.0, cTint, cSh);
    drawConservatoryCloud(ctx, c2x, 118, 0.8, cTint, cSh);
  } else {
    // Twinkling stars & crescent moon at night
    drawPixelEllipse(ctx, 1084, 72, 16, 16, '#fef08a');
    drawPixelEllipse(ctx, 1092, 66, 13, 13, winSky.s1);
    for (const [sx, sy, ph] of SUNROOM_NIGHT_STARS) {
      const tw = 0.35 + 0.65 * Math.sin(timeMs / 450 + ph);
      if (tw > 0.78) {
        drawSparkle4(ctx, sx, sy, 3, '#fef08a', '#ffffff', tw);
      } else {
        pRect(ctx, sx, sy, 2, 2, '#e0f2fe', tw);
      }
    }
  }

  // Diagonal glass reflection sheen bands across bays
  const glassSheenA = skyMode === 'night' ? 0.05 : 0.12;
  for (let bay = 0; bay < 5; bay++) {
    const bx = bay * 256;
    for (let step = 0; step < 52; step++) {
      pRect(ctx, bx + 28 + step * 3, 28 + step * 4, 18, 4, '#ffffff', glassSheenA);
      pRect(ctx, bx + 78 + step * 3, 38 + step * 4, 8, 4, '#ffffff', glassSheenA * 0.7);
    }
  }

  // Painted white-iron conservatory mullions, arches & fanlight transoms
  for (let bay = 0; bay < 5; bay++) {
    const bx = bay * 256;
    // Intermediate thin glazing bar down bay center
    rect(ctx, bx + 126, 136, 4, 162, '#cbd5e1');
    rect(ctx, bx + 127, 136, 2, 162, '#f8fafc');
    // Stepped arched fanlight frame spanning top of each 256px bay
    const archCx = bx + 128;
    const archRx = 118;
    const archRy = 86;
    for (let ax = -archRx; ax <= archRx; ax += 2) {
      const norm = ax / archRx;
      const ay = 132 - Math.round(archRy * Math.sqrt(Math.max(0, 1 - norm * norm)));
      rect(ctx, archCx + ax, ay - 2, 3, 6, '#64748b');
      rect(ctx, archCx + ax, ay - 1, 2, 4, '#f8fafc');
    }
    // Delicate radial iron fanlight spokes
    drawPixelLine(ctx, archCx, 132, archCx - 66, 62, '#e2e8f0', 2);
    drawPixelLine(ctx, archCx, 132, archCx, 46, '#e2e8f0', 2);
    drawPixelLine(ctx, archCx, 132, archCx + 66, 62, '#e2e8f0', 2);
  }

  // Main conservatory eaves beam, Victorian wrought-iron lattice trusses & horizontal transom rail
  bevelRect(ctx, 0, 0, HIRES_W, 20, '#f1f5f9', '#64748b');
  // Ornate Victorian white-iron roof truss frieze (y=20..36) with crisp diagonal X-braces!
  rect(ctx, 0, 34, HIRES_W, 5, '#64748b');
  rect(ctx, 0, 35, HIRES_W, 3, '#f8fafc');
  for (let tx0 = 16; tx0 < HIRES_W - 16; tx0 += 32) {
    drawPixelLine(ctx, tx0, 20, tx0 + 28, 34, '#cbd5e1', 2);
    drawPixelLine(ctx, tx0 + 28, 20, tx0, 34, '#cbd5e1', 2);
    drawPixelLine(ctx, tx0 + 1, 20, tx0 + 27, 33, '#ffffff', 1);
    // Tiny riveted truss node rosette at each cross point
    rect(ctx, tx0 + 13, 25, 4, 4, '#64748b');
    rect(ctx, tx0 + 14, 26, 2, 2, '#f8fafc');
  }
  // Decorative arch apex iron rosettes above each bay fanlight
  for (let bay = 0; bay < 5; bay++) {
    const peakX = bay * 256 + 128;
    rect(ctx, peakX - 5, 41, 10, 10, '#64748b');
    rect(ctx, peakX - 4, 42, 8, 8, '#f8fafc');
    rect(ctx, peakX - 2, 44, 4, 4, '#cbd5e1');
    px(ctx, peakX - 1, 44, '#ffffff');
  }
  bevelRect(ctx, 0, 132, HIRES_W, 12, '#f8fafc', '#64748b');
  // Main structural white-iron bay columns + curved Victorian wrought-iron corner spandrel brackets!
  for (let gx = 0; gx <= HIRES_W; gx += 256) {
    bevelRect(ctx, gx - 8, 0, 16, 300, '#f8fafc', '#475569');
    rect(ctx, gx - 4, 18, 8, 280, '#e2e8f0');
    rect(ctx, gx - 6, 20, 2, 276, '#ffffff');
    // Decorative capital bracket under eaves & truss chord
    bevelRect(ctx, gx - 12, 18, 24, 10, '#f8fafc', '#64748b');
    bevelRect(ctx, gx - 11, 34, 22, 6, '#e2e8f0', '#64748b');
    // Curved wrought-iron spandrel scroll braces flanking each column below truss
    for (const dir of [-1, 1] as const) {
      if (gx + dir * 32 < 0 || gx + dir * 32 > HIRES_W) continue;
      drawPixelLine(ctx, gx + dir * 8, 66, gx + dir * 30, 38, '#64748b', 3);
      drawPixelLine(ctx, gx + dir * 8, 65, gx + dir * 29, 38, '#f8fafc', 1);
      // Hollow iron scroll ring nestled in spandrel corner
      rect(ctx, gx + dir * 16 - 4, 44, 8, 8, '#64748b');
      rect(ctx, gx + dir * 16 - 3, 45, 6, 6, '#f8fafc');
      rect(ctx, gx + dir * 16 - 1, 47, 2, 2, winSky.s1);
    }
  }

  // -------------------------------------------------------------------------
  // 4B. Pale Sage-Green Glazed Brick Wainscoting (y=292..386)
  // -------------------------------------------------------------------------
  rect(ctx, 0, 298, HIRES_W, 88, '#5d7d5a'); // mortar base
  const brickW = 44;
  const brickH = 16;
  for (let row = 0; row < 5; row++) {
    const by = 304 + row * brickH;
    const xOff = (row % 2) * 22;
    for (let bx = -22 + xOff; bx < HIRES_W; bx += brickW) {
      const h = hash2d(bx, row * 17);
      const col = SAGE_BRICK_PALETTE[Math.floor(h * SAGE_BRICK_PALETTE.length)];
      rect(ctx, bx + 2, by + 2, brickW - 3, brickH - 3, col);
      // Glazed top-left sheen
      rect(ctx, bx + 2, by + 2, brickW - 4, 2, shadeHex(col, 0.22));
      rect(ctx, bx + 2, by + brickH - 2, brickW - 3, 1, shadeHex(col, -0.18));
    }
  }
  // Cream-painted wooden dado cap rail & baseboard
  bevelRect(ctx, 0, 292, HIRES_W, 12, '#f1f5f9', '#4d6b4b');
  rect(ctx, 0, 294, HIRES_W, 3, '#ffffff');
  bevelRect(ctx, 0, 378, HIRES_W, 8, '#dcead8', '#4d6b4b');

  // Subtle creeping ivy sprigs peeking over the dado cap rail
  for (const ix of [240, 488, 752]) {
    drawHeartLeaf(ctx, ix, 304, -1, '#14532d', '#16a34a', '#4ade80');
    drawHeartLeaf(ctx, ix + 10, 308, 1, '#15803d', '#22c55e', '#86efac');
  }

  // -------------------------------------------------------------------------
  // 4C. Warm Sunlit Hand-Laid Terracotta Tile Floor (y=386..720)
  // -------------------------------------------------------------------------
  rect(ctx, 0, 386, HIRES_W, HIRES_H - 386, '#7d4b2d'); // grout mortar
  const tileW = 64;
  const tileH = 34;
  for (let row = 0; row < 10; row++) {
    const ty = 386 + row * tileH;
    const xOff = (row % 2) * 32;
    for (let tx = -32 + xOff; tx < HIRES_W; tx += tileW) {
      const h = hash2d(tx, row * 29 + 3);
      const col = TERRACOTTA_PALETTE[Math.floor(h * TERRACOTTA_PALETTE.length)];
      rect(ctx, tx + 2, ty + 2, tileW - 3, tileH - 3, col);
      // Warm hand-laid bevel highlights & shadows
      rect(ctx, tx + 2, ty + 2, tileW - 4, 2, shadeHex(col, 0.16));
      rect(ctx, tx + 2, ty + 2, 2, tileH - 4, shadeHex(col, 0.12));
      rect(ctx, tx + 2, ty + tileH - 3, tileW - 3, 2, shadeHex(col, -0.16));
      // Natural clay texture speck
      if (h > 0.45) {
        rect(ctx, tx + 14 + Math.floor(h * 30), ty + 12 + Math.floor(h * 10), 3, 2, shadeHex(col, -0.22));
      }
    }
  }

  // Warm angled sunlit window-pane light patches across the terracotta floor
  if (skyMode !== 'night') {
    const sunCol = skyMode === 'day' ? '#fef9c3' : '#fdba74';
    const sunA = skyMode === 'day' ? 0.18 : 0.2;
    for (const startX of [210, 490, 770]) {
      for (let strip = 0; strip < 26; strip++) {
        const sy = 408 + strip * 10;
        const sx = startX + strip * 4;
        // Split each window light pool with a subtle mullion shadow gap
        pRect(ctx, sx, sy, 76, 8, sunCol, sunA);
        pRect(ctx, sx + 88, sy, 76, 8, sunCol, sunA);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4D. Carved Oak Door Back to Living Room (x=72..172, y=160..416)
  // -------------------------------------------------------------------------
  drawOrnatePlaque(ctx, 72, 160, 104, 32, '← 回客厅', {
    frameCol: '#7c4d2b',
    fillCol: '#fef3c7',
    inlayCol: '#b45309',
    textCol: '#451a03',
    font: 'bold 17px "Microsoft YaHei", sans-serif',
  });
  drawCarvedOakDoor(ctx, 76, 200, 96, 188);
  drawBraidedMat(ctx, 80, 392, 88, 24);

  // -------------------------------------------------------------------------
  // 4E. Organic Trailing Botanical Hanging Ivy & Macramé Planters
  // -------------------------------------------------------------------------
  for (const anchor of IVY_ANCHORS) {
    const ax = anchor.x;
    const swayBase = Math.sin(timeMs / 980 + ax * 0.02);

    // Brass hook at conservatory eaves
    rect(ctx, ax - 2, 16, 4, 6, '#ca8a04');
    px(ctx, ax - 1, 17, '#fef08a');

    // Woven cream macramé hanging cords & decorative knots
    drawPixelLine(ctx, ax, 22, ax - 15, 56, '#fef3c7', 2);
    drawPixelLine(ctx, ax, 22, ax + 15, 56, '#fef3c7', 2);
    drawPixelLine(ctx, ax, 22, ax, 56, '#d6c5a3', 1);
    rect(ctx, ax - 3, 34, 6, 4, '#d6c5a3');
    rect(ctx, ax - 11, 44, 4, 3, '#d6c5a3');
    rect(ctx, ax + 7, 44, 4, 3, '#d6c5a3');

    // Shaded terracotta hanging bowl (y=54..74)
    for (let row = 0; row < 18; row++) {
      const shrink = Math.floor((row * row) / 36);
      const bw = Math.max(12, 36 - shrink * 2);
      const bx0 = ax - Math.floor(bw / 2);
      rect(ctx, bx0, 56 + row, bw, 1, '#431407');
      if (bw > 4) {
        rect(ctx, bx0 + 2, 56 + row, bw - 4, 1, '#c2410c');
        rect(ctx, bx0 + 3, 56 + row, Math.max(2, Math.floor(bw * 0.28)), 1, '#ea580c');
        rect(ctx, bx0 + bw - Math.max(3, Math.floor(bw * 0.25)), 56 + row, Math.max(2, Math.floor(bw * 0.2)), 1, '#9a3412');
      }
    }
    bevelRect(ctx, ax - 20, 52, 40, 7, '#d9531e', '#431407');
    // Lush billowing crown of spilling botanical leaves over the terracotta bowl rim!
    drawPixelEllipse(ctx, ax, 52, 20, 8, '#14532d');
    drawPixelEllipse(ctx, ax - 7, 50, 12, 6, '#15803d');
    drawPixelEllipse(ctx, ax + 7, 51, 11, 5, '#16a34a');
    drawPixelEllipse(ctx, ax - 2, 48, 9, 4, '#22c55e');
    drawHeartLeaf(ctx, ax - 17, 57, -1, '#14532d', '#16a34a', '#4ade80');
    drawHeartLeaf(ctx, ax + 17, 57, 1, '#14532d', '#16a34a', '#4ade80');
    drawHeartLeaf(ctx, ax - 9, 59, -1, '#15803d', '#22c55e', '#86efac');
    drawHeartLeaf(ctx, ax + 9, 60, 1, '#15803d', '#22c55e', '#86efac');

    // 3 lush, dense cascading leafy ivy garlands with overlapping paired leaves, curly tendrils & 4-petal jasmine blossoms!
    const offsets = [-13, 0, 13];
    for (let si = 0; si < anchor.strands.length; si++) {
      const len = anchor.strands[si];
      const startX = ax + offsets[si];
      let prevX = startX;
      let prevY = 60;
      let stepIdx = 0;
      for (let d = 6; d <= len; d += 7) {
        const frac = d / len;
        const vx = Math.round(
          startX + Math.sin(d * 0.075 + si * 1.7) * 5.5 + swayBase * (frac * 6.5)
        );
        const vy = 60 + d;
        drawPixelLine(ctx, prevX, prevY, vx, vy, '#14532d', 2);
        drawPixelLine(ctx, prevX + 1, prevY, vx + 1, vy, '#16a34a', 1);
        const side: -1 | 1 = ((stepIdx + si) % 2 === 0) ? -1 : 1;
        // Dense overlapping foliage clusters near top, tapering into delicate leaves & curly tendril at tip
        drawHeartLeaf(
          ctx,
          vx + side * 4,
          vy - 1,
          side,
          '#14532d',
          stepIdx % 3 === 0 ? '#15803d' : '#22c55e',
          stepIdx % 2 === 0 ? '#86efac' : '#4ade80'
        );
        if (frac < 0.65 && stepIdx % 2 === 0) {
          // Second opposite-side companion leaf for full lush garland density!
          drawHeartLeaf(ctx, vx - side * 3, vy + 1, (side === 1 ? -1 : 1), '#14532d', '#16a34a', '#4ade80');
        }
        // Dainty 4-petal white jasmine blossoms with golden pollen centers
        if ((stepIdx === 4 && si === 1) || (stepIdx === 7 && si !== 1) || (stepIdx === 12 && si === 1)) {
          const jx = vx - side * 5;
          const jy = vy - 1;
          rect(ctx, jx - 2, jy - 1, 5, 3, '#cbd5e1');
          rect(ctx, jx - 1, jy - 2, 3, 5, '#cbd5e1');
          rect(ctx, jx - 2, jy, 5, 1, '#ffffff');
          rect(ctx, jx, jy - 2, 1, 5, '#ffffff');
          px(ctx, jx, jy, '#facc15');
        }
        prevX = vx;
        prevY = vy;
        stepIdx++;
      }
      // Delicate tapering green vine tip & tiny sprout curl
      px(ctx, prevX + 1, prevY + 2, '#22c55e');
      px(ctx, prevX + 2, prevY + 3, '#86efac');
    }
  }

  // Hanging Trailing Boston Fern Baskets suspended from the Victorian white-iron roof trusses!
  const fernAnchors: readonly (readonly [number, number])[] = [
    [204, 0.4],
    [464, 1.9],
    [720, 3.2],
    [980, 4.7],
  ];
  for (const [fx, fPhase] of fernAnchors) {
    drawHangingFernBasket(ctx, fx, 36, timeMs, fPhase);
  }

  // -------------------------------------------------------------------------
  // 4F. Wrought-Iron & Lace Conservatory Tea Table (x=512..752, y=424..520)
  // -------------------------------------------------------------------------
  {
    const tx = 512;
    const ty = 424;
    const tw = 240;

    // Ground shadows for flanking wicker stools & tea table
    drawPixelEllipse(ctx, tx - 26, ty + 90, 22, 6, '#5c341d', 0.32);
    drawPixelEllipse(ctx, tx + tw + 26, ty + 90, 22, 6, '#5c341d', 0.32);
    drawPixelEllipse(ctx, tx + tw / 2, ty + 94, 114, 10, '#5c341d', 0.32);

    // Two cozy cushioned wicker garden stools flanking the table
    for (const [stoolX, cushCol] of [
      [tx - 46, '#86efac'],
      [tx + tw + 6, '#fbcfe8'],
    ] as const) {
      // White wrought-iron stool legs
      rect(ctx, stoolX + 6, ty + 52, 4, 38, '#64748b');
      rect(ctx, stoolX + 7, ty + 52, 2, 36, '#f8fafc');
      rect(ctx, stoolX + 30, ty + 52, 4, 38, '#64748b');
      rect(ctx, stoolX + 31, ty + 52, 2, 36, '#f8fafc');
      rect(ctx, stoolX + 8, ty + 76, 24, 3, '#cbd5e1');
      // Woven wicker seat drum
      bevelRect(ctx, stoolX + 2, ty + 42, 36, 14, '#c48f5a', '#451a03');
      for (let wx = stoolX + 6; wx < stoolX + 34; wx += 6) {
        rect(ctx, wx, ty + 46, 3, 6, '#92400e');
      }
      // Plump tufted pastel cushion
      bevelRect(ctx, stoolX, ty + 32, 40, 12, cushCol, '#475569');
      rect(ctx, stoolX + 4, ty + 34, 32, 3, '#ffffff');
    }

    // Scrolled white wrought-iron legs & S-scroll cross-stretcher
    for (const lx0 of [tx + 14, tx + tw - 20]) {
      rect(ctx, lx0, ty + 46, 6, 48, '#475569');
      rect(ctx, lx0 + 1, ty + 46, 4, 46, '#f8fafc');
      rect(ctx, lx0 + 4, ty + 46, 1, 46, '#cbd5e1');
    }
    // Delicate scrolled iron stretcher bar & decorative open S-scroll rings
    rect(ctx, tx + 20, ty + 78, tw - 40, 5, '#475569');
    rect(ctx, tx + 20, ty + 79, tw - 40, 3, '#f8fafc');
    // Open iron scroll arch above stretcher (truly hollow!)
    for (let sx = -16; sx <= 16; sx += 2) {
      const sy = Math.round(8 * Math.sqrt(Math.max(0, 1 - (sx / 16) * (sx / 16))));
      rect(ctx, tx + tw / 2 + sx - 1, ty + 78 - sy - 1, 3, 4, '#475569');
      rect(ctx, tx + tw / 2 + sx, ty + 78 - sy, 2, 2, '#f8fafc');
    }

    // White wrought-iron tabletop rim
    bevelRect(ctx, tx, ty, tw, 64, '#f8fafc', '#475569');
    rect(ctx, tx + 4, ty + 4, tw - 8, 56, '#e2e8f0');

    // Delicate embroidered cream lace tablecloth with scalloped eyelet hanging edge & gold floral weave
    const clothX = tx + 10;
    const clothY = ty + 6;
    const clothW = tw - 20;
    rect(ctx, clothX, clothY, clothW, 56, '#fffbeb');
    rect(ctx, clothX + 2, clothY + 2, clothW - 4, 50, '#fef3c7');
    rect(ctx, clothX + 6, clothY + 6, clothW - 12, 42, '#fffbeb');
    // Pale gold embroidered inner border & delicate corner floral filigree
    rect(ctx, clothX + 10, clothY + 10, clothW - 20, 1, '#f59e0b');
    rect(ctx, clothX + 10, clothY + 44, clothW - 20, 1, '#f59e0b');
    for (const [fx, fy] of [[clothX + 14, clothY + 14], [clothX + clothW - 18, clothY + 14], [clothX + 14, clothY + 38], [clothX + clothW - 18, clothY + 38]]) {
      rect(ctx, fx, fy + 1, 5, 1, '#f59e0b');
      rect(ctx, fx + 2, fy - 1, 1, 5, '#f59e0b');
      px(ctx, fx + 2, fy + 1, '#fb7185');
    }
    // Scalloped hanging lace skirt along front edge with soft drape shadows
    for (let sx = clothX; sx < clothX + clothW - 8; sx += 12) {
      pRect(ctx, sx + 1, clothY + 64, 10, 4, '#5c341d', 0.18);
      rect(ctx, sx, clothY + 56, 12, 8, '#fde68a');
      rect(ctx, sx + 1, clothY + 56, 10, 7, '#ffffff');
      rect(ctx, sx + 2, clothY + 63, 8, 3, '#ffffff');
      // Tiny lace eyelet hole
      rect(ctx, sx + 5, clothY + 59, 2, 2, '#b45309');
    }

    // --- Ornate Glazed Celadon & Gold-Rim Floral Ceramic Teapot (center-left) ---
    {
      const px0 = tx + 86;
      const py0 = ty + 14;
      drawPixelEllipse(ctx, px0 + 22, py0 + 36, 17, 5, '#b45309', 0.25);
      // Curved glazed spout (left) with gold rim tip
      drawPixelLine(ctx, px0 + 8, py0 + 24, px0 - 2, py0 + 12, '#064e3b', 5);
      drawPixelLine(ctx, px0 + 8, py0 + 23, px0 - 1, py0 + 12, '#10b981', 3);
      drawPixelLine(ctx, px0 + 7, py0 + 22, px0, py0 + 13, '#6ee7b7', 1);
      rect(ctx, px0 - 3, py0 + 10, 4, 2, '#facc15');
      // Arched porcelain handle (right) with highlight
      rect(ctx, px0 + 36, py0 + 12, 11, 18, '#064e3b');
      rect(ctx, px0 + 37, py0 + 13, 9, 16, '#10b981');
      rect(ctx, px0 + 38, py0 + 13, 7, 2, '#a7f3d0');
      rect(ctx, px0 + 37, py0 + 16, 6, 10, '#fffbeb');
      // Rounded layered-glaze celadon ceramic body with glossy porcelain shine!
      drawPixelEllipse(ctx, px0 + 22, py0 + 22, 17, 15, '#064e3b');
      drawPixelEllipse(ctx, px0 + 22, py0 + 22, 15, 13, '#059669');
      drawPixelEllipse(ctx, px0 + 21, py0 + 20, 13, 11, '#10b981');
      drawPixelEllipse(ctx, px0 + 18, py0 + 17, 9, 7, '#34d399');
      drawPixelEllipse(ctx, px0 + 16, py0 + 16, 6, 4, '#a7f3d0');
      // Crisp curved porcelain specular crescent highlight
      rect(ctx, px0 + 11, py0 + 13, 5, 3, '#ecfdf5');
      rect(ctx, px0 + 12, py0 + 13, 3, 2, '#ffffff');
      px(ctx, px0 + 10, py0 + 17, '#ffffff');
      // Golden porcelain foot ring & neck collar band
      rect(ctx, px0 + 12, py0 + 34, 20, 2, '#eab308');
      rect(ctx, px0 + 12, py0 + 11, 20, 2, '#facc15');
      // Delicate hand-painted rose-blossom sprig on teapot belly
      rect(ctx, px0 + 21, py0 + 22, 5, 5, '#fef3c7');
      px(ctx, px0 + 23, py0 + 24, '#f43f5e');
      px(ctx, px0 + 26, py0 + 26, '#86efac');
      px(ctx, px0 + 19, py0 + 25, '#86efac');
      // Domed porcelain lid with white glaze shine & golden finial knob
      drawPixelEllipse(ctx, px0 + 22, py0 + 8, 10, 4, '#064e3b');
      drawPixelEllipse(ctx, px0 + 22, py0 + 8, 8, 3, '#34d399');
      rect(ctx, px0 + 17, py0 + 7, 5, 1, '#ffffff');
      rect(ctx, px0 + 20, py0 + 2, 5, 5, '#ca8a04');
      px(ctx, px0 + 21, py0 + 3, '#fef9c3');

      // Gentle animated curling pixel steam wisps rising from teapot spout
      for (let st = 0; st < 3; st++) {
        const rise = (timeMs * 0.018 + st * 10) % 30;
        const sx = px0 - 2 + Math.sin(timeMs / 380 + st * 2.1) * 3.5;
        const sy = py0 + 8 - rise;
        pRect(ctx, sx, sy, st === 0 ? 3 : 2, st === 0 ? 3 : 2, '#ffffff', (1 - rise / 30) * 0.78);
      }
    }

    // --- Extra Glazed Porcelain Berry Tartlet Plate (front-left beside teapot) ---
    {
      const dpx = tx + 64;
      const dpy = ty + 20;
      drawPixelEllipse(ctx, dpx, dpy + 3, 15, 6, '#94a3b8');
      drawPixelEllipse(ctx, dpx, dpy + 2, 14, 5, '#ffffff');
      drawPixelEllipse(ctx, dpx, dpy + 2, 11, 3, '#e0f2fe');
      // Gold rim highlight dots on porcelain plate
      px(ctx, dpx - 12, dpy + 2, '#eab308');
      px(ctx, dpx + 12, dpy + 2, '#eab308');
      // Miniature fluted berry tartlet (golden crust + vanilla custard + ruby & blueberry glaze)
      rect(ctx, dpx - 7, dpy - 3, 14, 6, '#b45309');
      rect(ctx, dpx - 6, dpy - 3, 12, 4, '#d97706');
      rect(ctx, dpx - 5, dpy - 4, 10, 3, '#fef3c7');
      // Glossy ruby strawberry & sapphire blueberries + tiny mint leaf
      rect(ctx, dpx - 4, dpy - 7, 5, 4, '#e11d48');
      px(ctx, dpx - 3, dpy - 6, '#ffffff');
      rect(ctx, dpx + 1, dpy - 6, 3, 3, '#2563eb');
      px(ctx, dpx + 2, dpy - 6, '#bae6fd');
      rect(ctx, dpx + 4, dpy - 5, 3, 2, '#22c55e');
    }

    // --- Two Delicate Layered-Porcelain Teacups, Gold-Trim Saucers & Silver Teaspoons ---
    for (const [cupX, phaseOff] of [[tx + 30, 0], [tx + 184, 1.7]] as const) {
      const cupY = ty + 32;
      drawPixelEllipse(ctx, cupX + 12, cupY + 15, 16, 6, '#b45309', 0.18);
      drawPixelEllipse(ctx, cupX + 12, cupY + 14, 15, 6, '#94a3b8');
      drawPixelEllipse(ctx, cupX + 12, cupY + 13, 14, 5, '#ffffff');
      // Cobalt-blue & gold porcelain saucer ring
      drawPixelEllipse(ctx, cupX + 12, cupY + 13, 11, 3, '#bae6fd');
      drawPixelEllipse(ctx, cupX + 12, cupY + 13, 9, 2, '#fef3c7');
      // Tiny gleaming silver teaspoon resting on saucer right lip
      drawPixelLine(ctx, cupX + 20, cupY + 14, cupX + 27, cupY + 12, '#64748b', 2);
      drawPixelLine(ctx, cupX + 21, cupY + 13, cupX + 26, cupY + 12, '#f8fafc', 1);
      // Curved porcelain cup handle
      rect(ctx, cupX + 20, cupY + 4, 6, 7, '#64748b');
      rect(ctx, cupX + 21, cupY + 5, 4, 5, '#ffffff');
      rect(ctx, cupX + 21, cupY + 6, 2, 3, '#fffbeb');
      // Layered glazed porcelain cup body with vertical specular shine & gold rim!
      bevelRect(ctx, cupX + 4, cupY + 1, 16, 13, '#f8fafc', '#64748b');
      rect(ctx, cupX + 5, cupY + 4, 14, 1, '#eab308'); // Gold porcelain band
      rect(ctx, cupX + 6, cupY + 5, 3, 7, '#ffffff'); // Crisp glaze shine strip
      rect(ctx, cupX + 15, cupY + 5, 3, 7, '#e2e8f0'); // Soft shade curve
      px(ctx, cupX + 11, cupY + 8, '#38bdf8'); // Tiny blue floral dot
      // Warm amber honey tea visible inside rim with shimmer highlight
      rect(ctx, cupX + 6, cupY + 2, 12, 3, '#d97706');
      rect(ctx, cupX + 8, cupY + 2, 6, 1, '#fde047');
      px(ctx, cupX + 9, cupY + 2, '#ffffff');
      // Delicate faint rising tea steam curl
      const cRise = (timeMs * 0.015 + phaseOff * 9) % 18;
      pRect(ctx, cupX + 11 + Math.sin(timeMs / 460 + phaseOff) * 2, cupY - 2 - cRise, 2, 2, '#ffffff', (1 - cRise / 18) * 0.58);
    }

    // --- 2-Tier Layered Porcelain Pastry, Macaron & Glazed Berry Tart Stand (center-right) ---
    {
      const sx = tx + 138;
      const sy = ty + 2;
      // Brass center post & ornate top ring handle with metallic gleam
      rect(ctx, sx + 17, sy + 2, 6, 6, '#ca8a04');
      rect(ctx, sx + 18, sy + 3, 4, 4, '#fffbeb');
      px(ctx, sx + 18, sy + 2, '#fef9c3');
      rect(ctx, sx + 19, sy + 8, 2, 34, '#ca8a04');
      // Lower glossy porcelain cake plate with gold rim glint
      drawPixelEllipse(ctx, sx + 20, sy + 43, 21, 6, '#b45309', 0.18);
      drawPixelEllipse(ctx, sx + 20, sy + 42, 20, 6, '#94a3b8');
      drawPixelEllipse(ctx, sx + 20, sy + 41, 19, 5, '#ffffff');
      drawPixelEllipse(ctx, sx + 20, sy + 41, 15, 3, '#f0f9ff');
      // 4 plump French macarons (strawberry, lemon, pistachio, lavender) with glossy shells & cream filling!
      const macs: readonly (readonly [number, number, string, string])[] = [
        [4, 33, '#f472b6', '#fbcfe8'],
        [13, 35, '#facc15', '#fef9c3'],
        [22, 35, '#4ade80', '#bbf7d0'],
        [30, 32, '#c084fc', '#f3e8ff'],
      ];
      for (const [mx0, my0, col, hi] of macs) {
        rect(ctx, sx + mx0, sy + my0, 9, 8, '#78350f');
        rect(ctx, sx + mx0 + 1, sy + my0 + 1, 7, 2, col);
        rect(ctx, sx + mx0 + 1, sy + my0 + 3, 7, 2, '#fffbeb');
        rect(ctx, sx + mx0 + 1, sy + my0 + 5, 7, 2, col);
        rect(ctx, sx + mx0 + 2, sy + my0 + 1, 3, 1, hi);
        px(ctx, sx + mx0 + 2, sy + my0 + 1, '#ffffff');
      }
      // Upper porcelain tier + fluted strawberry-blueberry cream tart with mint garnish!
      drawPixelEllipse(ctx, sx + 20, sy + 24, 15, 4, '#94a3b8');
      drawPixelEllipse(ctx, sx + 20, sy + 23, 14, 4, '#ffffff');
      // Fluted golden pastry tart shell
      rect(ctx, sx + 12, sy + 16, 16, 7, '#b45309');
      rect(ctx, sx + 13, sy + 16, 14, 6, '#d97706');
      for (let fx = sx + 14; fx <= sx + 25; fx += 3) {
        rect(ctx, fx, sy + 17, 1, 4, '#f59e0b');
      }
      // Piped whipped cream cloud + ruby strawberry + blueberries + fresh mint leaf
      rect(ctx, sx + 13, sy + 13, 14, 4, '#ffffff');
      rect(ctx, sx + 15, sy + 12, 10, 2, '#fefce8');
      rect(ctx, sx + 16, sy + 9, 6, 5, '#e11d48');
      px(ctx, sx + 17, sy + 10, '#ffffff');
      rect(ctx, sx + 22, sy + 11, 3, 3, '#2563eb');
      px(ctx, sx + 22, sy + 11, '#bae6fd');
      rect(ctx, sx + 13, sy + 11, 3, 2, '#22c55e');
      rect(ctx, sx + 24, sy + 10, 3, 2, '#16a34a');
    }
  }

  // -------------------------------------------------------------------------
  // 4G. Greenhouse Potting Bench & 4 Lush Blooming Flower Pots (x=840..1176)
  // -------------------------------------------------------------------------
  {
    const bx = 840;
    const by = 342;
    const bw = 336;

    // Bench floor shadow
    pRect(ctx, bx + 6, 396, bw - 8, 8, '#5c341d', 0.34);

    // Sturdy square cedar bench legs
    for (const lx0 of [bx + 8, bx + bw - 22]) {
      drawWoodPanel(ctx, lx0, by + 12, 14, 48, '#7c4d2b', '#2b1608', true);
    }

    // Lower slatted cedar storage shelf (y=376..388)
    drawWoodPanel(ctx, bx + 16, by + 34, bw - 32, 12, '#8b5a2b', '#2b1608', false);

    // --- Gleaming Copper Watering Can on lower shelf ---
    {
      const wx = bx + 36;
      const wy = by + 12;
      // Open arched rear handle (genuinely hollow C-shape)
      rect(ctx, wx - 7, wy + 5, 8, 4, '#431407');
      rect(ctx, wx - 7, wy + 5, 4, 17, '#431407');
      rect(ctx, wx - 7, wy + 18, 8, 4, '#431407');
      rect(ctx, wx - 6, wy + 6, 7, 2, '#ea580c');
      rect(ctx, wx - 6, wy + 6, 2, 15, '#ea580c');
      rect(ctx, wx - 6, wy + 19, 7, 2, '#ea580c');
      // Arched top carry handle
      rect(ctx, wx + 4, wy - 2, 14, 4, '#431407');
      rect(ctx, wx + 5, wy - 1, 12, 2, '#fdba74');
      rect(ctx, wx + 4, wy, 3, 5, '#431407');
      rect(ctx, wx + 15, wy, 3, 5, '#431407');
      // Long angled copper spout + perforated sprinkler rose
      drawPixelLine(ctx, wx + 22, wy + 20, wx + 42, wy + 4, '#431407', 5);
      drawPixelLine(ctx, wx + 22, wy + 19, wx + 42, wy + 4, '#ea580c', 3);
      bevelRect(ctx, wx + 38, wy, 9, 9, '#f97316', '#431407');
      px(ctx, wx + 44, wy + 2, '#fef08a');
      px(ctx, wx + 44, wy + 5, '#fef08a');
      // Burnished copper can cylinder
      bevelRect(ctx, wx, wy + 4, 24, 24, '#c2410c', '#431407');
      rect(ctx, wx + 3, wy + 6, 7, 20, '#ea580c');
      rect(ctx, wx + 5, wy + 6, 3, 18, '#fdba74');
      rect(ctx, wx + 17, wy + 6, 5, 20, '#9a3412');
    }

    // --- Tiny Colorful Seed Packets on lower shelf ---
    const pktCols = ['#f43f5e', '#facc15', '#38bdf8'] as const;
    for (let pi = 0; pi < 3; pi++) {
      const px0 = bx + 124 + pi * 18;
      bevelRect(ctx, px0, by + 18, 14, 18, '#fffbeb', '#78350f');
      rect(ctx, px0 + 3, by + 21, 8, 8, pktCols[pi]);
      px(ctx, px0 + 6, by + 24, '#ffffff');
      rect(ctx, px0 + 3, by + 31, 8, 2, '#92400e');
    }

    // --- Garden Hand Trowel on lower shelf ---
    rect(ctx, bx + 212, by + 28, 16, 6, '#92400e');
    rect(ctx, bx + 213, by + 29, 14, 2, '#d97706');
    rect(ctx, bx + 228, by + 29, 6, 4, '#64748b');
    bevelRect(ctx, bx + 234, by + 26, 20, 10, '#cbd5e1', '#334155');
    rect(ctx, bx + 236, by + 28, 14, 2, '#ffffff');

    // --- Spare Stacked Terracotta Saucer ---
    bevelRect(ctx, bx + 272, by + 28, 30, 7, '#c2410c', '#431407');
    bevelRect(ctx, bx + 276, by + 22, 22, 6, '#ea580c', '#431407');

    // Thick slatted cedar bench tabletop (y=342..358)
    drawWoodPanel(ctx, bx, by, bw, 16, '#9a6338', '#2b1608', false);
    rect(ctx, bx + 2, by + 2, bw - 4, 3, '#c48f5a');
    for (let nx = bx + 12; nx < bx + bw - 8; nx += 54) {
      px(ctx, nx, by + 7, '#3b1e0a');
      px(ctx, nx + 1, by + 7, '#d4a373');
    }

    // 4 Sculpted Shaded Terracotta Flower Pots & 4 Distinct Botanical Flowers
    const potXs = [872, 952, 1032, 1104] as const;
    const clampedBloom = Math.max(0, Math.min(4, Math.floor(flowerBloom)));
    const potTopY = 304;

    for (let i = 0; i < potXs.length; i++) {
      const px0 = potXs[i];
      const cx = px0 + 24;
      const sway = Math.round(Math.sin(timeMs / 1050 + i * 1.4) * (clampedBloom >= 2 ? 2.2 : 1.0));

      drawTerracottaPot(ctx, px0, potTopY);

      if (i === 0) {
        drawRoseFlower(ctx, cx, potTopY, clampedBloom, sway);
      } else if (i === 1) {
        drawSunflower(ctx, cx, potTopY, clampedBloom, sway);
      } else if (i === 2) {
        drawTulipFlower(ctx, cx, potTopY, clampedBloom, sway);
      } else {
        drawHydrangeaFlower(ctx, cx, potTopY, clampedBloom, sway);
      }

      // Radiant pollen/dew sparkles around fully bloomed flowers (bloom >= 3)
      if (clampedBloom >= 3) {
        const sp = 0.4 + 0.6 * Math.sin(timeMs / 440 + i * 1.7);
        if (sp > 0.65) {
          drawSparkle4(
            ctx,
            cx + sway + (i % 2 === 0 ? 14 : -14),
            potTopY - (44 + clampedBloom * 14),
            3,
            '#fef08a',
            '#ffffff',
            sp
          );
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4H. Cozy Plush Botanical Floor Pillows & Sunlit Reading Lounges
  // -------------------------------------------------------------------------
  {
    // Left Sunlit Reading Nook (x=196..364, y=528..636) — round braided jute mat + layered linen pillows!
    drawPixelEllipse(ctx, 278, 586, 78, 34, '#5c341d', 0.24);
    drawPixelEllipse(ctx, 278, 582, 74, 31, '#78350f');
    drawPixelEllipse(ctx, 278, 581, 70, 29, '#c48f5a');
    drawPixelEllipse(ctx, 278, 581, 58, 24, '#d4a373');
    drawPixelEllipse(ctx, 278, 581, 44, 18, '#b8834d');
    drawPixelEllipse(ctx, 278, 581, 30, 12, '#d4a373');

    // Sage-green botanical tufted floor pillow + blush-rose plush bolster pillow
    drawPlushFloorPillow(ctx, 262, 574, 34, 20, '#86efac', '#14532d', '#fef08a', '#dcfce7');
    drawPlushFloorPillow(ctx, 306, 558, 25, 15, '#fbcfe8', '#9d174d', '#ffffff', '#f9a8d4');

    // Open botanical watercolor flower sketchbook resting on jute mat
    pRect(ctx, 214, 594, 34, 18, '#451a03', 0.26);
    bevelRect(ctx, 212, 590, 34, 18, '#7c4d2b', '#2b1608');
    rect(ctx, 215, 592, 13, 14, '#fffbeb');
    rect(ctx, 230, 592, 13, 14, '#fffbeb');
    // Tiny painted flower sketch on left page & neat ink notes on right
    rect(ctx, 220, 598, 2, 6, '#16a34a');
    rect(ctx, 219, 595, 4, 4, '#f43f5e');
    px(ctx, 220, 596, '#fef08a');
    rect(ctx, 233, 595, 7, 2, '#92400e');
    rect(ctx, 233, 599, 6, 2, '#92400e');

    // Right Conservatory Garden Lounge Nook (x=956..1110, y=540..626)
    drawPlushFloorPillow(ctx, 1002, 584, 34, 20, '#f59e0b', '#78350f', '#fef3c7', '#fde68a');
    drawPlushFloorPillow(ctx, 1044, 566, 24, 15, '#fef3c7', '#92400e', '#f472b6', '#fde68a');
    // Cozy woven wicker blanket basket tucked right beside right lounge pillows
    drawPixelEllipse(ctx, 1084, 598, 22, 7, '#5c341d', 0.28);
    bevelRect(ctx, 1066, 566, 36, 30, '#b45309', '#451a03');
    for (let wy = 572; wy < 592; wy += 5) {
      for (let wx = 1070; wx < 1098; wx += 8) {
        rect(ctx, wx + ((wy % 10 === 0) ? 0 : 4), wy, 4, 3, '#d97706');
      }
    }
    // Soft folded pastel sage & cream throws peeking over wicker basket rim
    drawPixelEllipse(ctx, 1078, 565, 10, 6, '#86efac');
    drawPixelEllipse(ctx, 1078, 564, 7, 4, '#bbf7d0');
    drawPixelEllipse(ctx, 1090, 566, 9, 5, '#fbcfe8');
    drawPixelEllipse(ctx, 1090, 565, 6, 3, '#fff1f2');
  }

  ctx.restore();
}
