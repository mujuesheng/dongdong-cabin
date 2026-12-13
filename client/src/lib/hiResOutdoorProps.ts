import { hash2d, px, rect, shadeHex } from './pixelRenderer';
import type { TownSeason } from './townSeason';
import { getEquippedTrainSkin, isRailwayUnlocked } from './anomalyTrainData';
import {
  drawCachedFoliageCanopy,
  drawCachedWinterConifer,
  drawDistantNotchedTreeCrown,
  drawGnarledBranch,
  type FoliageStyle,
} from './pixelFoliageEngine';
import { drawGraniteBoulder } from './newOutdoorScenes';
import {
  drawIsoBambooGrove,
  drawIsoCastShadow,
  drawIsoFallenLeaves,
  drawIsoFernTuft,
  drawIsoLotusCluster,
  drawIsoStoneToro,
  drawIsoWildflowerClump,
} from './isoPixelAtlas';

// Offscreen cache for sculpted river-granite pond perimeter ring (0ms per-frame cost)
const pondRimCache = new Map<string, HTMLCanvasElement>();
// Offscreen cache for high-density backdrop micro-ecology (wildflowers, ferns, fallen leaves, mossy rocks)
const backdropEcologyCache = new Map<string, HTMLCanvasElement>();

export interface OutdoorHiResPalette {
  s1: string;
  s2: string;
  s3: string;
  m1: string;
  m2: string;
  g1: string;
  g2: string;
  g3: string;
  dirt: string;
  w1: string;
  w2: string;
  glow: string;
  amb: string;
  ambA: number;
}

const HIRES_W = 1280;
const HIRES_H = 720;

// ============================================================================
//  1280x720 HI-RES PIXEL ART PRIMITIVES (Integer fillRect only, zero blur)
// ============================================================================

function beginHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;
}

function endHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.restore();
}

function fillPixelEllipse(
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

function fillRoundedPixelRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const rr = Math.max(0, Math.min(Math.round(r), Math.floor(Math.min(rw, rh) / 2)));
  ctx.fillStyle = color;
  if (rr <= 0) {
    ctx.fillRect(rx, ry, rw, rh);
    return;
  }
  ctx.fillRect(rx + rr, ry, rw - rr * 2, rh);
  ctx.fillRect(rx, ry + rr, rw, rh - rr * 2);
  for (let dy = 0; dy < rr; dy++) {
    const dx = Math.ceil(rr - Math.sqrt(rr * rr - (rr - dy - 0.5) * (rr - dy - 0.5)));
    ctx.fillRect(rx + dx, ry + dy, rw - dx * 2, 1);
    ctx.fillRect(rx + dx, ry + rh - 1 - dy, rw - dx * 2, 1);
  }
}

function drawBevelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = '#23140e',
  border = 2
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const hi = shadeHex(base, 0.22);
  const sh = shadeHex(base, -0.24);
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

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 2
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
  const half = Math.floor(thickness / 2);
  ctx.fillStyle = color;
  for (let steps = 0; steps < 2000; steps++) {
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

function drawPixelGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  maxAlpha = 0.26
): void {
  ctx.save();
  const rings = 4;
  for (let i = rings; i >= 1; i--) {
    const frac = i / rings;
    ctx.globalAlpha = maxAlpha * (1 - frac * 0.72) * 0.55;
    fillPixelEllipse(ctx, cx, cy, Math.round(radius * frac), Math.round(radius * frac), color);
  }
  ctx.restore();
}

function drawWoodPlanks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline: string,
  vertical: boolean,
  plankSize: number,
  seed: number
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const seamCol = shadeHex(base, -0.36);
  const hiCol = shadeHex(base, 0.16);
  const grainCol = shadeHex(base, -0.14);

  rect(ctx, rx, ry, rw, rh, outline);
  if (vertical) {
    for (let px0 = rx + 2; px0 < rx + rw - 2; px0 += plankSize) {
      const pw = Math.min(plankSize, rx + rw - 2 - px0);
      if (pw <= 1) break;
      const idx = Math.floor((px0 - rx) / plankSize);
      const toneShift = (hash2d(idx, seed) - 0.5) * 0.16;
      const pCol = shadeHex(base, toneShift);
      rect(ctx, px0, ry + 2, pw, rh - 4, pCol);
      rect(ctx, px0, ry + 2, 1, rh - 4, shadeHex(pCol, 0.14));
      if (pw > 3) {
        rect(ctx, px0 + pw - 1, ry + 2, 1, rh - 4, seamCol);
      }
      // Subtle grain streaks & nail dots
      for (let g = 0; g < 3; g++) {
        const gy = ry + 6 + Math.floor(hash2d(idx * 7 + g, seed + 11) * Math.max(4, rh - 18));
        const gl = 6 + Math.floor(hash2d(idx * 3 + g, seed + 23) * 14);
        const gx = px0 + 2 + Math.floor(hash2d(idx + g, seed + 37) * Math.max(1, pw - 4));
        rect(ctx, gx, gy, 1, Math.min(gl, ry + rh - 4 - gy), grainCol);
      }
      px(ctx, px0 + Math.floor(pw / 2), ry + 6, seamCol);
      px(ctx, px0 + Math.floor(pw / 2), ry + rh - 7, seamCol);
    }
  } else {
    for (let py0 = ry + 2; py0 < ry + rh - 2; py0 += plankSize) {
      const ph = Math.min(plankSize, ry + rh - 2 - py0);
      if (ph <= 1) break;
      const idx = Math.floor((py0 - ry) / plankSize);
      const toneShift = (hash2d(seed, idx) - 0.5) * 0.16;
      const pCol = shadeHex(base, toneShift);
      rect(ctx, rx + 2, py0, rw - 4, ph, pCol);
      rect(ctx, rx + 2, py0, rw - 4, 2, hiCol);
      if (ph > 3) {
        rect(ctx, rx + 2, py0 + ph - 2, rw - 4, 2, seamCol);
      }
      for (let g = 0; g < 4; g++) {
        const gx = rx + 8 + Math.floor(hash2d(g * 13 + idx, seed + 17) * Math.max(6, rw - 28));
        const gl = 10 + Math.floor(hash2d(g * 5 + idx, seed + 41) * 20);
        const gy = py0 + 2 + Math.floor(hash2d(g + idx, seed + 53) * Math.max(1, ph - 4));
        rect(ctx, gx, gy, Math.min(gl, rx + rw - 4 - gx), 1, grainCol);
      }
    }
  }
}

function drawFieldstoneWall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  mortar: string,
  stoneW: number,
  stoneH: number,
  seed: number,
  addMoss = true
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  rect(ctx, rx, ry, rw, rh, mortar);

  let row = 0;
  for (let sy = ry + 2; sy < ry + rh - 2; sy += stoneH) {
    const sh = Math.min(stoneH - 2, ry + rh - 2 - sy);
    if (sh <= 1) break;
    const offset = row % 2 === 0 ? 0 : Math.floor(stoneW * 0.5);
    let sx = rx + 2 - offset;
    let col = 0;
    while (sx < rx + rw - 2) {
      const jitterW = Math.round((hash2d(col + seed, row * 3) - 0.5) * 6);
      const cw = Math.max(8, stoneW + jitterW);
      const drawX = Math.max(rx + 2, sx);
      const drawRight = Math.min(rx + rw - 2, sx + cw - 2);
      const drawW = drawRight - drawX;
      if (drawW > 3) {
        const n = hash2d(col * 11 + seed, row * 17 + 3);
        const sCol = shadeHex(base, (n - 0.5) * 0.28);
        const hi = shadeHex(sCol, 0.22);
        const shCol = shadeHex(sCol, -0.25);
        rect(ctx, drawX, sy, drawW, sh, sCol);
        rect(ctx, drawX + 1, sy, Math.max(1, drawW - 2), 2, hi);
        rect(ctx, drawX, sy + 1, 1, Math.max(1, sh - 2), hi);
        rect(ctx, drawX + 1, sy + sh - 2, Math.max(1, drawW - 2), 2, shCol);
        rect(ctx, drawX + drawW - 1, sy + 1, 1, Math.max(1, sh - 2), shCol);
        if (addMoss && n > 0.78 && row >= 0) {
          rect(ctx, drawX + 1, sy + sh - 1, Math.min(6, drawW - 2), 2, '#4d7c3f');
          px(ctx, drawX + 2, sy + sh - 2, '#65a34e');
        }
      }
      sx += cw;
      col++;
    }
    row++;
  }
}

function drawShingledRoofRow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colA: string,
  colB: string,
  outline: string,
  tileW: number,
  rowIndex: number,
  mossChance = 0.08
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  // Crisp dark eaves shadow lip beneath row
  rect(ctx, rx - 2, ry - 2, rw + 4, rh + 4, outline);
  const offset = (rowIndex % 2) * Math.floor(tileW / 2);
  for (let tx = rx - offset; tx < rx + rw; tx += tileW) {
    const lx = Math.max(rx, tx);
    const rxEnd = Math.min(rx + rw, tx + tileW - 1);
    const tw = rxEnd - lx;
    if (tw <= 2) continue;
    const hVal = hash2d(tx + rowIndex * 19, rowIndex * 7 + 5);
    const base = hVal < mossChance ? '#4d7c43' : (rowIndex + Math.floor(tx / tileW)) % 2 === 0 ? colA : colB;
    const finalCol = shadeHex(base, (hVal - 0.5) * 0.14);
    const hi = shadeHex(finalCol, 0.24);
    const sh = shadeHex(finalCol, -0.28);

    rect(ctx, lx, ry, tw, rh - 1, finalCol);
    // Scalloped rounded bottom tab
    if (tw > 4) {
      rect(ctx, lx + 1, ry + rh - 1, tw - 2, 2, sh);
      rect(ctx, lx + 2, ry + rh, tw - 4, 1, outline);
    }
    // Sunlit upper lip
    rect(ctx, lx + 1, ry, Math.max(1, tw - 2), 2, hi);
    // Side shadow crease
    rect(ctx, lx + tw - 1, ry + 1, 1, rh - 2, sh);
  }
}

function drawFoliageCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  cDeep: string,
  cShadow: string,
  cMid: string,
  cLight: string,
  cSpec: string,
  seed: number,
  outline = '#21130d',
  style: FoliageStyle = 'oak',
  snowDusting = false
): void {
  drawCachedFoliageCanopy(ctx, {
    cx,
    cy,
    rx,
    ry,
    style,
    palette: {
      deep: cDeep,
      shadow: cShadow,
      mid: cMid,
      light: cLight,
      spec: cSpec,
      outline,
    },
    seed,
    showBranches: rx >= 24,
    skyPeepholes: rx >= 26,
    edgeLeaves: true,
    snowDusting,
  });
}

function drawTinyFlower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  petal: string,
  center: string,
  stem: string,
  sway: number
): void {
  const bx = Math.round(x);
  const by = Math.round(y);
  const hx = bx + sway;
  rect(ctx, bx, by - 4, 1, 5, stem);
  px(ctx, bx - 1, by - 2, shadeHex(stem, 0.22));
  px(ctx, bx + 1, by - 1, stem);
  // 5-pixel crisp flower head with sunlit micro-highlight
  px(ctx, hx - 2, by - 5, petal);
  px(ctx, hx + 2, by - 5, petal);
  px(ctx, hx, by - 7, petal);
  px(ctx, hx, by - 3, petal);
  rect(ctx, hx - 1, by - 6, 3, 3, petal);
  px(ctx, hx - 1, by - 6, shadeHex(petal, 0.28));
  px(ctx, hx, by - 5, center);
}

// ============================================================================
//  SEASONAL PIXEL-ART HELPERS (Snow Caps, Icicles, Fallen Leaves, Snowman)
// ============================================================================

function drawSnowBlanketStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.max(4, Math.round(h));
  if (rw <= 2) return;
  // Crisp cool outline & soft ice-blue lower shadow
  rect(ctx, rx - 1, ry - 1, rw + 2, rh + 2, '#4a6b8a');
  rect(ctx, rx, ry, rw, rh, '#dbeafe');
  rect(ctx, rx, ry, rw, Math.max(2, Math.floor(rh * 0.52)), '#ffffff');
  rect(ctx, rx, ry + rh - 2, rw, 2, '#9ec0de');
  // Organic scalloped overhanging snow puffs along bottom edge
  for (let px0 = rx + 6; px0 < rx + rw - 4; px0 += 12) {
    const n = hash2d(px0, seed);
    const pr = 4 + Math.floor(n * 4);
    const py0 = ry + rh - 1 + (n > 0.55 ? 2 : 0);
    fillPixelEllipse(ctx, px0, py0 + 1, pr + 1, Math.max(2, Math.floor(pr * 0.55)) + 1, '#4a6b8a');
    fillPixelEllipse(ctx, px0, py0, pr, Math.max(2, Math.floor(pr * 0.55)), '#dbeafe');
    fillPixelEllipse(ctx, px0 - 1, py0 - 1, Math.max(2, pr - 2), Math.max(1, Math.floor(pr * 0.35)), '#ffffff');
  }
}

function drawIcicleFringe(
  ctx: CanvasRenderingContext2D,
  xStart: number,
  xEnd: number,
  y: number,
  step: number,
  seed: number
): void {
  for (let ix = Math.round(xStart); ix <= Math.round(xEnd); ix += step) {
    const n = hash2d(ix, seed);
    if (n < 0.25) continue;
    const len = 6 + Math.floor(n * 11);
    const iy = Math.round(y);
    rect(ctx, ix - 2, iy, 5, 2, '#7dd3fc');
    rect(ctx, ix - 1, iy, 3, Math.max(2, Math.floor(len * 0.55)), '#e0f2fe');
    rect(ctx, ix, iy, 2, len, '#bae6fd');
    rect(ctx, ix, iy + len - 2, 1, 2, '#38bdf8');
    px(ctx, ix - 1, iy + 1, '#ffffff');
    px(ctx, ix, iy + 3, '#ffffff');
  }
}

function drawFallenLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  hiColor: string,
  variant: number
): void {
  const bx = Math.round(x);
  const by = Math.round(y);
  if (variant % 2 === 0) {
    rect(ctx, bx - 2, by, 5, 2, color);
    rect(ctx, bx - 1, by - 1, 3, 4, color);
    px(ctx, bx - 1, by, hiColor);
    px(ctx, bx + 2, by + 1, '#451a03');
  } else {
    rect(ctx, bx - 2, by - 1, 4, 3, color);
    px(ctx, bx + 2, by, color);
    px(ctx, bx - 1, by - 1, hiColor);
    px(ctx, bx - 3, by + 1, '#451a03');
  }
}

function drawDecorativePumpkin(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const rx = Math.round(10 * scale);
  const ry = Math.round(8 * scale);
  ctx.save();
  ctx.globalAlpha = 0.25;
  fillPixelEllipse(ctx, x, y + ry - 1, rx + 2, 3, '#1c1008');
  ctx.restore();
  fillPixelEllipse(ctx, x, y, rx + 2, ry + 2, '#431407');
  fillPixelEllipse(ctx, x, y, rx, ry, '#ea580c');
  fillPixelEllipse(ctx, x - Math.round(rx * 0.36), y, Math.max(3, Math.round(rx * 0.44)), ry, '#f97316');
  fillPixelEllipse(ctx, x + Math.round(rx * 0.36), y, Math.max(3, Math.round(rx * 0.44)), ry, '#d97706');
  fillPixelEllipse(ctx, x, y, Math.max(3, Math.round(rx * 0.4)), ry, '#fb923c');
  rect(ctx, x - 2, y - Math.round(ry * 0.5), 3, Math.max(2, Math.round(ry * 0.45)), '#fed7aa');
  // Curly woody stem
  rect(ctx, x - 1, y - ry - 4, 3, 5, '#3f6212');
  rect(ctx, x + 1, y - ry - 5, 3, 2, '#65a30d');
}

function drawPixelSnowman(ctx: CanvasRenderingContext2D, cx: number, groundY: number, timeMs: number): void {
  const x = Math.round(cx);
  const y = Math.round(groundY);
  const scarfWave = Math.round(Math.sin(timeMs / 520) * 1.5);

  // Soft snow shadow
  ctx.save();
  ctx.globalAlpha = 0.25;
  fillPixelEllipse(ctx, x + 2, y + 3, 22, 6, '#3b5978');
  ctx.restore();

  // Lower plump snowball
  fillPixelEllipse(ctx, x, y - 13, 19, 16, '#4a6b8a');
  fillPixelEllipse(ctx, x, y - 13, 17, 14, '#dbeafe');
  fillPixelEllipse(ctx, x - 2, y - 15, 14, 11, '#f8fafc');
  fillPixelEllipse(ctx, x - 5, y - 18, 7, 5, '#ffffff');
  // Coal buttons
  rect(ctx, x - 2, y - 19, 3, 3, '#1e293b');
  rect(ctx, x - 2, y - 12, 3, 3, '#1e293b');

  // Twig stick arms
  drawPixelLine(ctx, x - 15, y - 18, x - 31, y - 28, '#5c3317', 2);
  drawPixelLine(ctx, x - 25, y - 24, x - 29, y - 31, '#5c3317', 2);
  drawPixelLine(ctx, x + 15, y - 18, x + 31, y - 27, '#5c3317', 2);
  drawPixelLine(ctx, x + 26, y - 24, x + 30, y - 31, '#5c3317', 2);

  // Upper head snowball
  fillPixelEllipse(ctx, x, y - 35, 14, 13, '#4a6b8a');
  fillPixelEllipse(ctx, x, y - 35, 12, 11, '#dbeafe');
  fillPixelEllipse(ctx, x - 2, y - 37, 9, 8, '#ffffff');

  // Cozy crimson-and-gold striped scarf around neck
  rect(ctx, x - 13, y - 27, 26, 6, '#7f1d1d');
  rect(ctx, x - 12, y - 26, 24, 4, '#dc2626');
  rect(ctx, x - 7, y - 26, 3, 4, '#facc15');
  rect(ctx, x + 3, y - 26, 3, 4, '#facc15');
  // Fluttering scarf tail
  rect(ctx, x + 6 + scarfWave, y - 22, 6, 13, '#7f1d1d');
  rect(ctx, x + 7 + scarfWave, y - 22, 4, 11, '#ef4444');
  rect(ctx, x + 7 + scarfWave, y - 17, 4, 2, '#facc15');
  rect(ctx, x + 7 + scarfWave, y - 12, 4, 2, '#fde047');

  // Coal bead eyes, rosy cheeks & bright pixel carrot nose
  rect(ctx, x - 6, y - 39, 3, 3, '#0f172a');
  px(ctx, x - 6, y - 39, '#ffffff');
  rect(ctx, x + 3, y - 39, 3, 3, '#0f172a');
  px(ctx, x + 3, y - 39, '#ffffff');
  rect(ctx, x - 9, y - 35, 3, 2, '#fda4af');
  rect(ctx, x + 6, y - 35, 3, 2, '#fda4af');
  // Bright orange carrot nose pointing slightly right
  rect(ctx, x - 1, y - 36, 9, 4, '#9a3412');
  rect(ctx, x, y - 35, 7, 2, '#f97316');
  rect(ctx, x, y - 35, 4, 1, '#fdba74');
  // Coal pebble smile
  px(ctx, x - 5, y - 31, '#1e293b');
  px(ctx, x - 2, y - 30, '#1e293b');
  px(ctx, x + 1, y - 30, '#1e293b');
  px(ctx, x + 4, y - 31, '#1e293b');

  // Jaunty charcoal pixel top hat with crimson ribbon & tiny snow puff
  rect(ctx, x - 14, y - 47, 28, 4, '#0f172a');
  rect(ctx, x - 12, y - 46, 24, 2, '#334155');
  drawBevelPanel(ctx, x - 9, y - 61, 18, 15, '#1e293b', '#09090b', 2);
  rect(ctx, x - 7, y - 50, 14, 3, '#dc2626');
  rect(ctx, x - 7, y - 62, 11, 3, '#ffffff');
  rect(ctx, x - 5, y - 63, 7, 2, '#e0f2fe');
}

function drawSeasonalWoodlandTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  scale: number,
  season: TownSeason,
  timeMs: number,
  seed: number
): void {
  const x = Math.round(cx);
  const y = Math.round(groundY);
  const sway = Math.round(Math.sin(timeMs / 1300 + seed) * 1.2);

  // Ground shadow
  ctx.save();
  ctx.globalAlpha = 0.24;
  fillPixelEllipse(ctx, x + 2, y + 3, Math.round(38 * scale), Math.round(9 * scale), '#0b1f14');
  ctx.restore();

  if (season === 'winter') {
    // Cached snow-laden serrated evergreen conifer (ZERO smooth ellipses or flat triangles!)
    drawCachedWinterConifer(ctx, x, y, scale, seed, sway);
    return;
  }

  // Sculpted deciduous woodland tree trunk with forked gnarled upper boughs
  const trunkH = Math.round(52 * scale);
  const trunkW = Math.max(8, Math.round(14 * scale));
  const trunkTop = y - trunkH;
  rect(ctx, x - Math.floor(trunkW / 2) - 2, trunkTop, trunkW + 4, trunkH + 2, '#1e110a');
  rect(ctx, x - Math.floor(trunkW / 2), trunkTop, trunkW, trunkH, '#6b4226');
  rect(ctx, x - Math.floor(trunkW / 2), trunkTop, Math.max(2, Math.floor(trunkW * 0.35)), trunkH, '#8f5a38');
  rect(ctx, x + Math.floor(trunkW / 2) - Math.max(2, Math.floor(trunkW * 0.28)), trunkTop, Math.max(2, Math.floor(trunkW * 0.28)), trunkH, '#422514');
  // Gnarled forked limbs reaching into the leaf canopy
  const bTh = Math.max(3, Math.round(5 * scale));
  drawGnarledBranch(ctx, x - Math.round(2 * scale), trunkTop + Math.round(8 * scale), x - Math.round(22 * scale), trunkTop - Math.round(14 * scale), bTh, 2, '#5c361e', '#1e110a', seed * 7, -5);
  drawGnarledBranch(ctx, x + Math.round(2 * scale), trunkTop + Math.round(6 * scale), x + Math.round(21 * scale), trunkTop - Math.round(12 * scale), bTh, 2, '#5c361e', '#1e110a', seed * 11 + 3, -5);

  const palettes: Record<'spring' | 'summer' | 'autumn', [string, string, string, string, string, string]> = {
    spring:
      seed % 2 === 0
        ? ['#7a2b52', '#b84878', '#ec78a5', '#fbcfe8', '#ffffff', '#3d1228'] // cherry/peach sakura
        : ['#1e5928', '#338038', '#52ad47', '#86d663', '#c4f299', '#122e16'], // fresh spring green
    summer: ['#0e3820', '#185732', '#267d44', '#43a858', '#7ed678', '#0c2113'],
    autumn:
      seed % 3 === 0
        ? ['#5c1210', '#991b1b', '#dc2626', '#f97316', '#fde047', '#2b0807'] // crimson maple
        : seed % 3 === 1
        ? ['#6b270b', '#b45309', '#ea580c', '#f59e0b', '#fef08a', '#301005'] // burnt orange maple
        : ['#61410a', '#a16207', '#ca8a04', '#eab308', '#fef08a', '#301e05'], // golden ginkgo
  };
  const [cDeep, cSh, cMid, cLit, cSpec, cOut] = palettes[season];
  const style: FoliageStyle =
    season === 'spring'
      ? seed % 2 === 0
        ? 'sakura'
        : 'oak'
      : season === 'autumn'
        ? seed % 3 === 2
          ? 'ginkgo'
          : 'maple'
        : 'oak';

  const lobes = [
    { ox: Math.round(-26 * scale), oy: Math.round(-60 * scale), rx: Math.max(9, Math.round(24 * scale)), ry: Math.max(8, Math.round(20 * scale)), seedOffset: 1 },
    { ox: Math.round(26 * scale), oy: Math.round(-58 * scale), rx: Math.max(9, Math.round(24 * scale)), ry: Math.max(8, Math.round(20 * scale)), seedOffset: 2 },
    { ox: 0, oy: Math.round(-52 * scale), rx: Math.max(10, Math.round(28 * scale)), ry: Math.max(8, Math.round(20 * scale)), seedOffset: 3 },
    { ox: Math.round(-18 * scale), oy: Math.round(-82 * scale), rx: Math.max(9, Math.round(24 * scale)), ry: Math.max(8, Math.round(20 * scale)), seedOffset: 4 },
    { ox: Math.round(18 * scale), oy: Math.round(-80 * scale), rx: Math.max(9, Math.round(24 * scale)), ry: Math.max(8, Math.round(20 * scale)), seedOffset: 5 },
    { ox: 0, oy: Math.round(-94 * scale), rx: Math.max(9, Math.round(26 * scale)), ry: Math.max(8, Math.round(20 * scale)), seedOffset: 6 },
  ];

  drawCachedFoliageCanopy(ctx, {
    cx: x,
    cy: y,
    rx: Math.round(48 * scale),
    ry: Math.round(42 * scale),
    style,
    palette: {
      deep: cDeep,
      shadow: cSh,
      mid: cMid,
      light: cLit,
      spec: cSpec,
      outline: cOut,
    },
    seed: seed * 17,
    lobes,
    showBranches: true,
    branchOrigin: { ox: 0, oy: Math.round(-48 * scale) },
    barkColor: '#5c361e',
    skyPeepholes: scale >= 0.72,
    edgeLeaves: true,
    swayX: sway,
    accentDots:
      season === 'spring' && seed % 2 === 1
        ? { color: '#f9a8d4', hiColor: '#ffffff', count: 7 }
        : undefined,
  });
}

// ============================================================================
//  1. HI-RES OUTDOOR BACKDROP (Mountains, Forest Ridge, Meadow, Country Road)
// ============================================================================

export function drawHiResOutdoorBackdrop(
  ctx: CanvasRenderingContext2D,
  skyMode: 'day' | 'sunset' | 'night',
  pal: OutdoorHiResPalette,
  timeMs: number,
  season: TownSeason = 'spring'
): void {
  beginHiRes(ctx);

  const m1Lit =
    skyMode === 'sunset'
      ? season === 'winter'
        ? '#9d8fb8'
        : '#8a5278'
      : skyMode === 'night'
      ? season === 'winter'
        ? '#395585'
        : '#253263'
      : shadeHex(pal.m1, 0.22);
  const m1Sh = shadeHex(pal.m1, -0.26);
  const snowCol =
    skyMode === 'sunset'
      ? season === 'winter'
        ? '#fce7f3'
        : '#fed7aa'
      : skyMode === 'night'
      ? season === 'winter'
        ? '#cbd5e1'
        : '#94a3b8'
      : season === 'winter'
      ? '#ffffff'
      : '#f1f5f9';
  const snowSh =
    skyMode === 'sunset'
      ? season === 'winter'
        ? '#c7b8e0'
        : '#f59e7a'
      : skyMode === 'night'
      ? season === 'winter'
        ? '#64748b'
        : '#475569'
      : season === 'winter'
      ? '#bfd6eb'
      : '#cbd5e1';

  // --- A. Distant Layered Painterly Alpine Mountains (y = 200..400) ---
  const farCol = shadeHex(pal.m1, skyMode === 'night' ? -0.1 : 0.32);
  for (let x = 0; x < HIRES_W; x += 2) {
    const ridge =
      274 -
      Math.sin(x * 0.0052 + 1.1) * 44 -
      Math.sin(x * 0.013 + 2.4) * 20 -
      Math.abs(Math.sin(x * 0.0085)) * 18;
    const ry = Math.round(ridge);
    rect(ctx, x, ry, 2, 404 - ry, farCol);
  }

  // Primary faceted mountain peaks with sunlit vs shadowed slopes & seasonal snowline
  const snowLineOffset = season === 'winter' ? 68 : season === 'summer' ? -14 : season === 'autumn' ? -6 : 6;
  const peakDefs = [
    { cx: 148, topY: 222, halfW: 210, snowLine: 268 + snowLineOffset },
    { cx: 430, topY: 204, halfW: 255, snowLine: 258 + snowLineOffset },
    { cx: 760, topY: 218, halfW: 240, snowLine: 266 + snowLineOffset },
    { cx: 1095, topY: 208, halfW: 250, snowLine: 260 + snowLineOffset },
  ];

  for (const pk of peakDefs) {
    const xStart = Math.max(0, pk.cx - pk.halfW);
    const xEnd = Math.min(HIRES_W, pk.cx + pk.halfW);
    for (let x = xStart; x < xEnd; x += 2) {
      const dist = Math.abs(x - pk.cx) / pk.halfW;
      const crag =
        Math.sin(x * 0.045 + pk.cx) * 7 +
        Math.sin(x * 0.11 + pk.topY) * 3 +
        (hash2d(x, pk.cx) - 0.5) * 2;
      const yTop = Math.round(pk.topY + Math.pow(dist, 0.92) * (396 - pk.topY) + crag * dist);
      if (yTop >= 398) continue;

      const spineX = pk.cx + Math.round(Math.sin((yTop - pk.topY) * 0.035 + pk.cx) * 14);
      const isLit = x < spineX;
      rect(ctx, x, yTop, 2, 400 - yTop, isLit ? m1Lit : m1Sh);

      if (isLit && hash2d(x >> 2, yTop >> 3) > 0.66) {
        rect(ctx, x, yTop + 6, 2, 18, pal.m1);
      } else if (!isLit && hash2d(x >> 2, yTop >> 3) > 0.7) {
        rect(ctx, x, yTop + 8, 2, 16, shadeHex(m1Sh, -0.14));
      }

      const snowEdge =
        pk.snowLine + Math.round(Math.sin(x * 0.08) * 10 + Math.cos(x * 0.19) * 5);
      if (yTop < snowEdge) {
        const snowH = Math.min(snowEdge - yTop, 398 - yTop);
        rect(ctx, x, yTop, 2, snowH, isLit ? snowCol : snowSh);
      }
    }
  }

  // Soft valley mist hovering at the foot of the mountains
  ctx.save();
  const mistCol =
    skyMode === 'sunset'
      ? '#fbcfe8'
      : skyMode === 'night'
      ? '#334155'
      : season === 'autumn'
      ? '#fef3c7'
      : '#e0f2fe';
  const mistDrift = Math.round(Math.sin(timeMs / 4500) * 18);
  ctx.globalAlpha = skyMode === 'night' ? 0.14 : 0.24;
  rect(ctx, 0, 344, HIRES_W, 24, mistCol);
  ctx.globalAlpha = skyMode === 'night' ? 0.1 : 0.16;
  for (let i = 0; i < 8; i++) {
    const mx = ((i * 185 + mistDrift + HIRES_W) % (HIRES_W + 160)) - 80;
    fillPixelEllipse(ctx, mx, 356 + (i % 3) * 8, 95, 11, mistCol);
  }
  ctx.restore();

  // --- B. Rolling Foothills & Season-Specific Forest Tree-Line (y = 324..398) ---
  const hillBack =
    season === 'winter'
      ? skyMode === 'night'
        ? '#557396'
        : '#d5e6f5'
      : shadeHex(pal.m2, 0.14);
  const hillFront = pal.m2;
  const hillDeep =
    season === 'winter'
      ? skyMode === 'night'
        ? '#1c333b'
        : '#2a4a4e'
      : shadeHex(pal.m2, -0.28);

  // Back rolling foothill silhouette
  for (let x = 0; x < HIRES_W; x += 2) {
    const h = 352 - Math.sin(x * 0.0085 + 0.6) * 20 - Math.sin(x * 0.021) * 8;
    const hy = Math.round(h);
    rect(ctx, x, hy, 2, 400 - hy, hillBack);
  }

  // Distant forest tree-line — transforms dramatically per season!
  const autumnTreeCols = ['#dc2626', '#ea580c', '#eab308', '#c2410c', '#b91c1c', '#d97706'];
  for (let tx = 4; tx < HIRES_W; tx += 11) {
    const n = hash2d(tx, 77);
    const n2 = hash2d(tx, 91);
    const baseRidge =
      368 - Math.sin(tx * 0.009 + 2.1) * 16 - Math.sin(tx * 0.026) * 6;
    const treeH = 18 + Math.floor(n * 20);
    const topY = Math.round(baseRidge - treeH);

    if (season === 'autumn') {
      // Alternating fiery crimson, burnt orange, and golden ginkgo autumn forest silhouettes!
      const rawCol = autumnTreeCols[Math.floor(n2 * autumnTreeCols.length) % autumnTreeCols.length];
      const col = skyMode === 'night' ? shadeHex(rawCol, -0.52) : skyMode === 'sunset' ? shadeHex(rawCol, -0.12) : rawCol;
      const hiCol = shadeHex(col, 0.28);
      const shCol = shadeHex(col, -0.26);
      if (n > 0.35) {
        // Jagged scalloped deciduous maple/ginkgo crown (zero smooth ellipses!)
        const cr = 7 + Math.floor(n * 5);
        drawDistantNotchedTreeCrown(ctx, tx, topY, cr, shCol, col, hiCol, tx + Math.floor(n2 * 100));
        rect(ctx, tx - 4, topY + cr * 2 - 2, 8, Math.max(4, 392 - (topY + cr * 2 - 2)), shCol);
      } else {
        // Tapered autumn larch/pine spire
        for (let dy = 0; dy < treeH + 14; dy += 2) {
          const progress = dy / Math.max(1, treeH);
          const notch = dy % 6 === 0 ? -2 : 0;
          const halfW = Math.max(1, Math.round(progress * 7.5) + notch);
          rect(ctx, tx - halfW, topY + dy, halfW * 2, 2, col);
          if (halfW >= 2 && dy < treeH - 4) {
            rect(ctx, tx - halfW, topY + dy, Math.max(1, halfW - 1), 2, hiCol);
          }
        }
      }
    } else if (season === 'winter') {
      // Dark winter spruce silhouettes crowned with crisp white snow caps!
      const spruceCol = skyMode === 'night' ? '#152930' : '#2a4a4e';
      const spruceDeep = skyMode === 'night' ? '#0e1d24' : '#1d363b';
      const capCol = skyMode === 'night' ? '#9cb7d4' : '#e2eef8';
      const capHi = skyMode === 'night' ? '#cbd5e1' : '#ffffff';
      for (let dy = 0; dy < treeH + 14; dy += 2) {
        const progress = dy / Math.max(1, treeH);
        const notch = dy % 6 === 0 ? -2 : 0;
        const halfW = Math.max(1, Math.round(progress * 7.5) + notch);
        rect(ctx, tx - halfW, topY + dy, halfW * 2, 2, dy > treeH - 4 ? spruceDeep : spruceCol);
        // Thick snow cap on upper spire & bough ledges
        if (dy < treeH * 0.42 || (dy % 6 === 2 && dy < treeH - 2)) {
          rect(ctx, tx - halfW, topY + dy, Math.max(2, halfW * 2 - 1), 2, capCol);
          rect(ctx, tx - halfW, topY + dy, Math.max(1, halfW), 2, capHi);
        }
      }
    } else if (season === 'spring') {
      // Fresh bright tender green woodland dotted with blooming pink/white sakura crowns!
      const isBlossom = n2 > 0.72;
      const baseGreen = n > 0.58 ? '#4c9952' : n > 0.25 ? '#3a7d44' : '#2b6138';
      const blossomCol = n2 > 0.87 ? '#fbcfe8' : '#f48fb1';
      const col = skyMode === 'night'
        ? shadeHex(isBlossom ? blossomCol : baseGreen, -0.5)
        : isBlossom
        ? blossomCol
        : baseGreen;
      const hiCol = shadeHex(col, 0.24);
      if (isBlossom) {
        const cr = 8 + Math.floor(n * 4);
        const shCol = shadeHex(col, -0.26);
        const litCol = skyMode === 'night' ? hiCol : '#ffffff';
        rect(ctx, tx - 3, topY + cr + 4, 6, Math.max(4, 392 - (topY + cr + 4)), '#2b6138');
        drawDistantNotchedTreeCrown(ctx, tx, topY + 2, cr, shCol, col, litCol, tx * 3 + 17);
      } else {
        for (let dy = 0; dy < treeH + 14; dy += 2) {
          const progress = dy / Math.max(1, treeH);
          const notch = dy % 6 === 0 ? -2 : 0;
          const halfW = Math.max(1, Math.round(progress * 7.5) + notch);
          rect(ctx, tx - halfW, topY + dy, halfW * 2, 2, col);
          if (halfW >= 2 && dy < treeH - 4) {
            rect(ctx, tx - halfW, topY + dy, Math.max(1, halfW - 1), 2, hiCol);
          }
        }
      }
    } else {
      // Summer: dense deep lush emerald conifer forest ridge
      const col = n > 0.58 ? hillFront : n > 0.25 ? shadeHex(hillFront, -0.14) : hillDeep;
      const hiCol = shadeHex(col, 0.2);
      for (let dy = 0; dy < treeH + 14; dy += 2) {
        const progress = dy / Math.max(1, treeH);
        const notch = dy % 6 === 0 ? -2 : 0;
        const halfW = Math.max(1, Math.round(progress * 7.5) + notch);
        rect(ctx, tx - halfW, topY + dy, halfW * 2, 2, col);
        if (halfW >= 2 && dy < treeH - 4) {
          rect(ctx, tx - halfW, topY + dy, Math.max(1, halfW - 1), 2, hiCol);
        }
      }
    }
  }
  // Solid forest floor base transition
  for (let x = 0; x < HIRES_W; x += 4) {
    const fy = Math.round(378 - Math.sin(x * 0.012) * 5);
    rect(ctx, x, fy, 4, 396 - fy, hillDeep);
  }

  // --- C. Rich Multi-Tone Rolling Meadow / Autumn Field / Winter Snowfield (y = 388..720) ---
  const gLit = shadeHex(pal.g1, season === 'winter' ? 0.08 : 0.16);
  const gMid = pal.g1;
  const gMed = pal.g2;
  const gDeep = pal.g3;
  const gDark = shadeHex(pal.g3, -0.2);

  rect(ctx, 0, 388, HIRES_W, 332, gMid);

  // Subtle contour hills across upper & mid field
  for (let x = 0; x < HIRES_W; x += 4) {
    const yBand1 = Math.round(434 + Math.sin(x * 0.0065) * 14 + Math.sin(x * 0.018) * 5);
    rect(ctx, x, 388, 4, yBand1 - 388, gLit);
    const yBand2 = Math.round(506 + Math.sin(x * 0.0075 + 2.2) * 14);
    rect(ctx, x, yBand2, 4, 720 - yBand2, gMed);
    const yBand3 = Math.round(646 + Math.sin(x * 0.009 + 1.0) * 10);
    rect(ctx, x, yBand3, 4, 720 - yBand3, gDeep);
    const yBand4 = Math.round(694 + Math.sin(x * 0.011 + 3.5) * 6);
    rect(ctx, x, yBand4, 4, 720 - yBand4, gDark);
  }

  // Distant meadow hedgerow tufts along horizon using serrated notched crowns (y = 380..394)
  for (let hx = 14; hx < HIRES_W; hx += 26) {
    const n = hash2d(hx, 303);
    const hr = 7 + Math.floor(n * 6);
    if (season === 'winter') {
      drawDistantNotchedTreeCrown(ctx, hx, 377, hr, '#364d5e', gMed, '#ffffff', hx + 901);
    } else if (season === 'autumn') {
      const hCol = n > 0.65 ? '#dc2626' : n > 0.32 ? '#ea580c' : '#d97706';
      const hLit = shadeHex(hCol, 0.25);
      const midCol = skyMode === 'night' ? shadeHex(hCol, -0.45) : hCol;
      const litCol = skyMode === 'night' ? shadeHex(hLit, -0.45) : hLit;
      drawDistantNotchedTreeCrown(ctx, hx, 377, hr, '#5c2410', midCol, litCol, hx + 902);
    } else {
      drawDistantNotchedTreeCrown(ctx, hx, 377, hr, hillDeep, gMed, gLit, hx + 903);
      if (season === 'spring' && n > 0.35) {
        rect(ctx, hx - 3, 385, 3, 2, n > 0.68 ? '#fbcfe8' : '#ffffff');
        px(ctx, hx + 2, 386, '#f9a8d4');
      }
    }
  }

  // Sunlit dithered ground patches / snowdrifts
  for (let i = 0; i < 60; i++) {
    const px0 = Math.floor(hash2d(i, 401) * HIRES_W);
    const py0 = 398 + Math.floor(hash2d(i, 402) * 310);
    if (py0 > 564 && py0 < 646) continue;
    const rw = 16 + Math.floor(hash2d(i, 403) * 34);
    const rh = 4 + Math.floor(hash2d(i, 404) * 6);
    const patchCol =
      season === 'winter'
        ? py0 < 540
          ? '#ffffff'
          : shadeHex(gMed, 0.08)
        : py0 < 500
        ? shadeHex(gLit, 0.09)
        : py0 < 640
        ? shadeHex(gMid, 0.08)
        : shadeHex(gMed, -0.08);
    fillPixelEllipse(ctx, px0, py0, rw, rh, patchCol);
  }

  const bladeSh = shadeHex(pal.g3, -0.22);
  const bladeMid = shadeHex(pal.g2, -0.06);
  const bladeHi = shadeHex(pal.g1, 0.3);

  if (season === 'winter') {
    // Winter: Sculpted snowdrifts, tiny frost crystals & frosted dry sedge twigs (NO green clover/wildflowers!)
    for (let i = 0; i < 42; i++) {
      const sx = 18 + Math.floor(hash2d(i, 509) * (HIRES_W - 36));
      const sy = 406 + Math.floor(hash2d(i, 510) * 300);
      if (sy > 562 && sy < 648) continue;
      const rw = 10 + Math.floor(hash2d(i, 511) * 18);
      fillPixelEllipse(ctx, sx, sy + 2, rw, 4, gDeep);
      fillPixelEllipse(ctx, sx - 1, sy, rw - 1, 3, '#ffffff');
    }
    // Sparkling ice-blue frost crystals twinkling gently
    for (let i = 0; i < 68; i++) {
      const cx = 10 + Math.floor(hash2d(i, 611) * (HIRES_W - 20));
      const cy = 400 + Math.floor(hash2d(i, 612) * 308);
      if (cy > 564 && cy < 646) continue;
      const glint = Math.sin(timeMs / 650 + i * 1.9) > 0.25;
      px(ctx, cx, cy, glint ? '#ffffff' : '#bae6fd');
      if (i % 3 === 0) {
        px(ctx, cx - 1, cy, '#7dd3fc');
        px(ctx, cx + 1, cy, '#7dd3fc');
        px(ctx, cx, cy - 1, '#e0f2fe');
        px(ctx, cx, cy + 1, '#e0f2fe');
      }
    }
    // Sparse frosted winter sedge stalks poking through snow
    for (let i = 0; i < 30; i++) {
      const gx = 14 + Math.floor(hash2d(i, 719) * (HIRES_W - 28));
      const gy = 408 + Math.floor(hash2d(i, 720) * 296);
      if (gy > 564 && gy < 648) continue;
      rect(ctx, gx, gy - 4, 1, 5, '#64748b');
      rect(ctx, gx + 2, gy - 3, 1, 4, '#94a3b8');
      px(ctx, gx, gy - 5, '#ffffff');
    }
  } else {
    // Spring / Summer / Autumn grass tufts & ground flora
    if (season === 'spring' || season === 'summer') {
      const cloverCol = shadeHex(pal.g1, -0.14);
      const cloverHi = shadeHex(pal.g1, 0.24);
      for (let i = 0; i < (season === 'summer' ? 62 : 46); i++) {
        const cx = 12 + Math.floor(hash2d(i, 509) * (HIRES_W - 24));
        const cy = 402 + Math.floor(hash2d(i, 510) * 304);
        if (cy > 566 && cy < 646) continue;
        rect(ctx, cx - 2, cy, 2, 2, cloverCol);
        rect(ctx, cx + 1, cy, 2, 2, cloverCol);
        rect(ctx, cx, cy - 2, 2, 2, cloverHi);
        px(ctx, cx - 2, cy, cloverHi);
      }
    }

    // Fine 1-2px sculpted grass tufts across meadow (taller in summer, golden-russet in autumn)
    const tuftCount = season === 'summer' ? 190 : season === 'spring' ? 165 : 135;
    const tuftH = season === 'summer' ? 6 : 5;
    for (let i = 0; i < tuftCount; i++) {
      const gx = 6 + Math.floor(hash2d(i, 611) * (HIRES_W - 12));
      const gy = 398 + Math.floor(hash2d(i, 612) * 312);
      if (gy > 566 && gy < 646) continue;
      const sway = Math.round(Math.sin(timeMs / 1050 + i * 0.8) * 0.8);
      rect(ctx, gx - 2, gy + 1, 6, 1, bladeSh);
      rect(ctx, gx - 2 + sway, gy - (tuftH - 2), 1, tuftH - 1, bladeMid);
      px(ctx, gx - 3 + sway, gy - (tuftH - 1), bladeHi);
      rect(ctx, gx + sway, gy - tuftH, 2, tuftH + 1, bladeMid);
      px(ctx, gx + sway, gy - (tuftH + 1), bladeHi);
      rect(ctx, gx + 3 + sway, gy - (tuftH - 2), 1, tuftH - 1, bladeMid);
      px(ctx, gx + 4 + sway, gy - (tuftH - 1), bladeHi);
    }

    if (season === 'spring') {
      // Spring: Abundant pink/yellow/white tulips & blossoms + scattered fallen pink sakura petals
      const springFlowers: [string, string][] = [
        ['#f472b6', '#fef08a'], // pink tulips
        ['#fbcfe8', '#facc15'], // sakura florets
        ['#fef08a', '#f59e0b'], // yellow daffodils
        ['#ffffff', '#facc15'], // white daisies
      ];
      for (let i = 0; i < 58; i++) {
        const fx = 16 + Math.floor(hash2d(i, 719) * (HIRES_W - 32));
        const fy = 406 + Math.floor(hash2d(i, 720) * 302);
        if (fy > 564 && fy < 648) continue;
        const [petal, center] = springFlowers[i % springFlowers.length];
        const sway = Math.round(Math.sin(timeMs / 880 + i * 1.35));
        drawTinyFlower(ctx, fx, fy, petal, center, bladeMid, sway);
      }
      // Fallen pink sakura petals resting softly on grass
      for (let i = 0; i < 52; i++) {
        const lx = 12 + Math.floor(hash2d(i, 751) * (HIRES_W - 24));
        const ly = 400 + Math.floor(hash2d(i, 752) * 308);
        if (ly > 568 && ly < 644) continue;
        rect(ctx, lx, ly, 3, 2, i % 2 === 0 ? '#f9a8d4' : '#fbcfe8');
        px(ctx, lx, ly, '#ffffff');
      }
    } else if (season === 'summer') {
      // Summer: Lush sunflowers, vivid bluebells, crimson poppies & daisies
      const summerFlowers: [string, string][] = [
        ['#facc15', '#78350f'], // mini sunflowers
        ['#60a5fa', '#eff6ff'], // bright bluebells
        ['#ef4444', '#450a0a'], // summer poppies
        ['#ffffff', '#facc15'], // meadow daisies
      ];
      for (let i = 0; i < 50; i++) {
        const fx = 16 + Math.floor(hash2d(i, 719) * (HIRES_W - 32));
        const fy = 406 + Math.floor(hash2d(i, 720) * 302);
        if (fy > 564 && fy < 648) continue;
        const [petal, center] = summerFlowers[i % summerFlowers.length];
        const sway = Math.round(Math.sin(timeMs / 880 + i * 1.35));
        drawTinyFlower(ctx, fx, fy, petal, center, bladeMid, sway);
      }
    } else {
      // Autumn: Abundant scattered fallen red, orange & gold maple/ginkgo leaves carpeting the meadow!
      const leafColors: [string, string][] = [
        ['#dc2626', '#f87171'],
        ['#ea580c', '#fdba74'],
        ['#eab308', '#fef08a'],
        ['#b45309', '#fbbf24'],
      ];
      for (let i = 0; i < 125; i++) {
        const lx = 10 + Math.floor(hash2d(i, 719) * (HIRES_W - 20));
        const ly = 402 + Math.floor(hash2d(i, 720) * 308);
        if (ly > 566 && ly < 646) continue;
        const [lc, lhi] = leafColors[i % leafColors.length];
        drawFallenLeaf(ctx, lx, ly, lc, lhi, i);
      }
    }
  }

  // --- D. Detailed Cobblestone & Packed-Earth Country Footpath (y = 572..640) ---
  const roadEdge = shadeHex(pal.dirt, -0.38);
  const roadBase = shadeHex(pal.dirt, season === 'winter' ? 0.14 : 0.24);
  const roadWarm = shadeHex(pal.dirt, season === 'winter' ? 0.24 : 0.38);
  const roadRut = shadeHex(pal.dirt, season === 'winter' ? -0.02 : 0.08);
  const roadHi = shadeHex(pal.dirt, season === 'winter' ? 0.34 : 0.48);

  // Undulating organic footpath silhouette
  for (let x = 0; x < HIRES_W; x += 4) {
    const topOff = Math.round(Math.sin(x * 0.012) * 2.2 + Math.sin(x * 0.037) * 1.2);
    const botOff = Math.round(Math.cos(x * 0.011 + 1.4) * 2.2 + Math.sin(x * 0.031) * 1.2);
    const ryTop = 572 + topOff;
    const ryBot = 640 + botOff;
    rect(ctx, x, ryTop, 4, ryBot - ryTop, roadEdge);
    rect(ctx, x, ryTop + 3, 4, ryBot - ryTop - 6, roadBase);
    rect(ctx, x, ryTop + 7, 4, ryBot - ryTop - 14, roadWarm);
    rect(ctx, x, ryTop + 17, 4, 8, roadRut);
    rect(ctx, x, ryTop + 44, 4, 8, roadRut);
    rect(ctx, x, ryTop + 28, 4, 10, roadHi);
  }

  // Recessed sculpted stepping stones & cobblestone clusters embedded in earth
  for (let rx = 10; rx < HIRES_W - 14; rx += 22) {
    const n1 = hash2d(rx, 811);
    if (n1 < 0.22) continue;
    const sy = 579 + Math.floor(hash2d(rx, 812) * 48);
    const sw = 12 + Math.floor(hash2d(rx, 813) * 15);
    const sh = 6 + Math.floor(hash2d(rx, 814) * 6);
    const stoneTone =
      season === 'winter'
        ? n1 > 0.72
          ? '#cbd5e1'
          : n1 > 0.48
          ? '#b8c4d4'
          : '#9aa8ba'
        : n1 > 0.72
        ? '#b8aa99'
        : n1 > 0.48
        ? '#c7b8a1'
        : '#a69682';
    const stoneOutline = shadeHex(pal.dirt, -0.32);
    const stoneHi = season === 'winter' ? '#f1f5f9' : shadeHex(stoneTone, 0.24);
    const stoneSh = shadeHex(stoneTone, -0.22);

    fillRoundedPixelRect(ctx, rx, sy, sw, sh, 2, stoneOutline);
    fillRoundedPixelRect(ctx, rx + 1, sy + 1, sw - 2, sh - 2, 1, stoneTone);
    rect(ctx, rx + 2, sy + 1, Math.max(2, sw - 5), 2, stoneHi);
    rect(ctx, rx + 2, sy + sh - 2, Math.max(2, sw - 4), 1, stoneSh);
  }

  // Fine textured gravel pebbles, autumn leaves on footpath, or winter snow patches
  for (let i = 0; i < 190; i++) {
    const gx = Math.floor(hash2d(i, 901) * HIRES_W);
    const gy = 576 + Math.floor(hash2d(i, 902) * 58);
    const n = hash2d(i, 903);
    const pCol =
      season === 'winter'
        ? n > 0.62
          ? '#f1f5f9'
          : n > 0.3
          ? '#cbd5e1'
          : '#64748b'
        : n > 0.66
        ? roadHi
        : n > 0.33
        ? shadeHex(pal.dirt, -0.18)
        : '#e7d5b8';
    rect(ctx, gx, gy, n > 0.75 ? 3 : 2, n > 0.85 ? 2 : 1, pCol);
  }

  // Season-specific footpath accents: pink petals (spring), fallen maple leaves (autumn), snow patches (winter)
  if (season === 'spring') {
    for (let i = 0; i < 24; i++) {
      const lx = 16 + Math.floor(hash2d(i, 931) * (HIRES_W - 32));
      const ly = 576 + Math.floor(hash2d(i, 932) * 56);
      rect(ctx, lx, ly, 3, 2, i % 2 === 0 ? '#f9a8d4' : '#fbcfe8');
    }
  } else if (season === 'autumn') {
    const pathLeaves: [string, string][] = [
      ['#dc2626', '#f87171'],
      ['#ea580c', '#fdba74'],
      ['#eab308', '#fef08a'],
    ];
    for (let i = 0; i < 56; i++) {
      const lx = 14 + Math.floor(hash2d(i, 931) * (HIRES_W - 28));
      const ly = 575 + Math.floor(hash2d(i, 932) * 58);
      const [lc, lhi] = pathLeaves[i % pathLeaves.length];
      drawFallenLeaf(ctx, lx, ly, lc, lhi, i);
    }
  } else if (season === 'winter') {
    for (let i = 0; i < 34; i++) {
      const sx = 12 + Math.floor(hash2d(i, 931) * (HIRES_W - 24));
      const sy = i % 2 === 0 ? 575 + Math.floor(hash2d(i, 932) * 10) : 624 + Math.floor(hash2d(i, 932) * 12);
      const sw = 10 + Math.floor(hash2d(i, 933) * 16);
      fillPixelEllipse(ctx, sx, sy, sw, 4, '#dbeafe');
      fillPixelEllipse(ctx, sx - 1, sy - 1, Math.max(4, sw - 3), 2, '#ffffff');
    }
  }

  // Overhanging road border verges (grass in spring/summer/autumn, snowdrifts in winter!)
  for (let vx = 4; vx < HIRES_W; vx += 10) {
    const n = hash2d(vx, 955);
    const topOff = Math.round(Math.sin(vx * 0.012) * 2.2);
    const botOff = Math.round(Math.cos(vx * 0.011 + 1.4) * 2.2);
    if (season === 'winter') {
      const dr = 5 + Math.floor(n * 5);
      fillPixelEllipse(ctx, vx + 3, 574 + topOff, dr, 4, gDeep);
      fillPixelEllipse(ctx, vx + 3, 572 + topOff, dr - 1, 3, '#ffffff');
      fillPixelEllipse(ctx, vx + 2, 640 + botOff, dr + 1, 4, gDeep);
      fillPixelEllipse(ctx, vx + 2, 639 + botOff, dr - 1, 3, '#ffffff');
    } else {
      const th = 3 + Math.floor(n * 5);
      rect(ctx, vx, 571 + topOff, 3, th, bladeMid);
      rect(ctx, vx + 3, 572 + topOff, 2, Math.max(2, th - 2), bladeHi);
      if (n > 0.84) {
        if (season === 'spring') {
          drawTinyFlower(ctx, vx + 2, 571 + topOff, '#f9a8d4', '#fef08a', bladeMid, 0);
        } else if (season === 'summer') {
          drawTinyFlower(ctx, vx + 2, 571 + topOff, '#fef08a', '#d97706', bladeMid, 0);
        } else {
          drawFallenLeaf(ctx, vx + 2, 572 + topOff, '#dc2626', '#f87171', vx);
        }
      }
      const bh = 4 + Math.floor(hash2d(vx, 966) * 5);
      rect(ctx, vx + 1, 641 + botOff - bh, 2, bh, gDeep);
      px(ctx, vx + 1, 640 + botOff - bh, bladeHi);
      rect(ctx, vx + 5, 642 + botOff - Math.max(2, bh - 2), 2, Math.max(2, bh - 1), bladeMid);
    }
  }

  // --- E. Cached High-Density Natural Micro-Ecology (Wildflowers, Ferns, Fallen Leaves, Mossy Rocks) ---
  const ecoKey = `bg-eco-${skyMode}-${season}`;
  const paintBackdropEcology = (ec: CanvasRenderingContext2D) => {
    // Grounded mossy accent rocks tucked along meadow edges & upper verge (clear of road y=572..640)
    const rockSpots: ReadonlyArray<readonly [number, number, number, number]> = [
      [34, 548, 22, 14],
      [226, 554, 18, 12],
      [482, 556, 16, 11],
      [764, 554, 20, 13],
      [1046, 550, 22, 14],
      [1218, 552, 20, 13],
      [68, 668, 24, 15],
      [348, 678, 19, 12],
      [938, 676, 22, 14],
      [1192, 666, 24, 15],
    ];
    for (let i = 0; i < rockSpots.length; i++) {
      const [rx0, ry0, rw, rh] = rockSpots[i];
      drawIsoCastShadow(ec, rx0 + Math.round(rw * 0.55), ry0 + rh, Math.round(rw * 0.58), 4, 0.24);
      drawGraniteBoulder(
        ec,
        rx0,
        ry0,
        rw,
        rh,
        season === 'winter' ? '#8595a6' : i % 2 === 0 ? '#7c7670' : '#8f867b',
        true,
        false,
        1400 + i * 13,
        season,
        skyMode
      );
    }

    if (season !== 'winter') {
      // Arching pixel fern tufts hugging upper road shoulder & lush foreground meadow border
      const fernSpots: ReadonlyArray<readonly [number, number]> = [
        [24, 566], [92, 562], [186, 565], [292, 564], [434, 565], [536, 562],
        [744, 564], [858, 562], [998, 565], [1122, 563], [1240, 566],
        [44, 658], [142, 666], [268, 654], [392, 674], [528, 658], [676, 664],
        [818, 656], [964, 670], [1088, 658], [1224, 664],
        [118, 696], [312, 702], [584, 698], [872, 700], [1148, 694],
      ];
      for (let i = 0; i < fernSpots.length; i++) {
        const [fx, fy] = fernSpots[i];
        drawIsoFernTuft(ec, fx, fy, 200 + i, skyMode);
      }

      // Dense seasonal wildflower clumps (pink / gold / violet) across foreground & midground meadow
      const flowerPalettes: Record<'spring' | 'summer' | 'autumn', ReadonlyArray<readonly [string, string]>> = {
        spring: [
          ['#f472b6', '#fef08a'],
          ['#fde047', '#f59e0b'],
          ['#c084fc', '#fef9c3'],
          ['#fbcfe8', '#facc15'],
        ],
        summer: [
          ['#facc15', '#78350f'],
          ['#a855f7', '#fef08a'],
          ['#fb7185', '#fef9c3'],
          ['#60a5fa', '#ffffff'],
        ],
        autumn: [
          ['#f59e0b', '#fef08a'],
          ['#ea580c', '#fde68a'],
          ['#c084fc', '#fef9c3'],
          ['#eab308', '#78350f'],
        ],
      };
      const fPal = flowerPalettes[season];
      for (let i = 0; i < 36; i++) {
        const fx = 26 + Math.floor(hash2d(i, 1511) * (HIRES_W - 52));
        const inFront = i < 20;
        const fy = inFront
          ? 652 + Math.floor(hash2d(i, 1512) * 54)
          : 448 + Math.floor(hash2d(i, 1512) * 112);
        const [petal, center] = fPal[i % fPal.length];
        drawIsoWildflowerClump(ec, fx, fy, petal, center, 300 + i);
      }

      // Scattered fallen blossoms / golden-crimson maple leaves along meadow & road verges
      const leafCols =
        season === 'spring'
          ? ['#fbcfe8', '#f9a8d4', '#fff1f2']
          : season === 'autumn'
          ? ['#dc2626', '#ea580c', '#f59e0b', '#eab308']
          : ['#bef264', '#fef08a', '#fbcfe8'];
      const leafCenters: ReadonlyArray<readonly [number, number, number]> = [
        [160, 560, 14],
        [490, 564, 12],
        [830, 560, 14],
        [1110, 562, 16],
        [210, 668, 16],
        [640, 672, 14],
        [1040, 666, 16],
      ];
      for (let i = 0; i < leafCenters.length; i++) {
        const [lx, ly, cnt] = leafCenters[i];
        drawIsoFallenLeaves(ec, lx, ly, cnt, 46, leafCols, 1600 + i * 29);
      }
    }
  };

  if (typeof document !== 'undefined') {
    let cachedEco = backdropEcologyCache.get(ecoKey);
    if (!cachedEco) {
      cachedEco = document.createElement('canvas');
      cachedEco.width = HIRES_W;
      cachedEco.height = HIRES_H;
      const ectx = cachedEco.getContext('2d');
      if (ectx) {
        ectx.imageSmoothingEnabled = false;
        paintBackdropEcology(ectx);
      }
      if (backdropEcologyCache.size >= 16) {
        backdropEcologyCache.clear();
      }
      backdropEcologyCache.set(ecoKey, cachedEco);
    }
    ctx.drawImage(cachedEco, 0, 0);
  } else {
    paintBackdropEcology(ctx);
  }

  endHiRes(ctx);
}

// ============================================================================
//  2. HI-RES YARD SCENE (Pine, Apple Tree, Fences, Timber Cabin, Mailbox)
// ============================================================================

function drawHiResPineTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  timeMs: number,
  season: TownSeason
): void {
  // Ground shadow
  ctx.save();
  ctx.globalAlpha = 0.28;
  fillPixelEllipse(ctx, cx + 4, groundY + 4, 58, 13, season === 'winter' ? '#3b5978' : '#0b1f14');
  ctx.restore();

  // Tapered gnarled bark trunk & exposed flared buttress roots (groundY - 66 .. groundY + 3)
  const trunkTop = groundY - 66;
  for (let y = trunkTop; y <= groundY + 3; y++) {
    const t = (y - trunkTop) / 69;
    const curve = Math.round(Math.sin(t * 2.2) * 1.6);
    const flare = t > 0.76 ? Math.pow((t - 0.76) / 0.24, 1.8) * 13 : 0;
    const halfW = Math.round(8.5 + t * 5 + flare);
    rect(ctx, cx + curve - halfW - 2, y, halfW * 2 + 4, 1, '#1e110a');
    for (let dx = -halfW; dx < halfW; dx += 2) {
      const n = hash2d(cx + dx, y);
      const col =
        dx < -halfW + 4
          ? '#8a5836'
          : dx > halfW - 5
          ? '#3d2213'
          : n > 0.65
          ? '#6e4326'
          : '#56331c';
      rect(ctx, cx + curve + dx, y, 2, 1, col);
    }
    // Rugged vertical bark fissure grooves
    if (y % 5 === 0) {
      rect(ctx, cx + curve - 2, y, 2, 3, '#2b160b');
      rect(ctx, cx + curve + 4, y + 1, 1, 3, '#2b160b');
    }
  }
  // Grasping flared roots anchoring pine firmly into the meadow
  drawGnarledBranch(ctx, cx - 8, groundY - 8, cx - 26, groundY + 3, 5, 2, '#56331c', '#1e110a', 71, -2);
  drawGnarledBranch(ctx, cx + 8, groundY - 7, cx + 25, groundY + 3, 5, 2, '#4a2b17', '#1e110a', 77, -2);
  if (season === 'winter') {
    rect(ctx, cx - 24, groundY - 1, 18, 4, '#dbeafe');
    rect(ctx, cx - 22, groundY - 2, 13, 2, '#ffffff');
    rect(ctx, cx + 7, groundY, 17, 4, '#dbeafe');
    rect(ctx, cx + 9, groundY - 1, 12, 2, '#ffffff');
  } else {
    rect(ctx, cx - 10, groundY - 14, 4, 7, season === 'autumn' ? '#92400e' : '#3f7339');
    rect(ctx, cx - 9, groundY - 13, 2, 4, season === 'autumn' ? '#ca8a04' : '#65a34e');
  }

  // 5 Ragged, Asymmetrically Drooping Serrated Pixel Needle-Bough Tiers (ZERO smooth ovals or flat triangles!)
  const tiers = [
    { y: groundY - 52, w: 126, h: 36, leanL: -5, leanR: 3, plumes: 11 },
    { y: groundY - 78, w: 106, h: 34, leanL: -2, leanR: 5, plumes: 9 },
    { y: groundY - 103, w: 86, h: 32, leanL: -4, leanR: 2, plumes: 8 },
    { y: groundY - 126, w: 62, h: 29, leanL: -2, leanR: 4, plumes: 6 },
    { y: groundY - 147, w: 38, h: 26, leanL: -2, leanR: 1, plumes: 5 },
  ];

  const palette = {
    spring: { out: '#0c2214', deep: '#143d22', sh: '#1f5e32', mid: '#328744', lit: '#54b55b', tip: '#9be682' },
    summer: { out: '#081b11', deep: '#0e301f', sh: '#184a2f', mid: '#246b42', lit: '#399157', tip: '#6ec478' },
    autumn: { out: '#241608', deep: '#3d2a10', sh: '#614417', mid: '#8a631f', lit: '#bd8928', tip: '#eab308' },
    winter: { out: '#09191f', deep: '#11272e', sh: '#1b3c45', mid: '#29545e', lit: '#3e727d', tip: '#74a1ab' },
  }[season];

  // Hand-pixeled serrated drooping conifer needle-plume stamp (integer fillRect only!)
  const drawNeedlePlume = (
    px0: number,
    py0: number,
    pw: number,
    ph: number,
    sideBias: number,
    litCol: string,
    midCol: string,
    shCol: string,
    deepCol: string,
    outCol: string,
    seedVal: number
  ) => {
    const ix = Math.round(px0);
    const iy = Math.round(py0);
    const hw = Math.max(4, Math.round(pw * 0.5));
    const ih = Math.max(6, Math.round(ph));
    // Outline pass
    for (let dy = 0; dy < ih; dy++) {
      const f = dy / Math.max(1, ih - 1);
      const jag = (dy % 3 === 0 ? 1 : 0) + (hash2d(seedVal + dy, 3) > 0.65 ? 1 : 0);
      const span = Math.max(2, Math.round(hw * (0.35 + Math.sin(f * Math.PI * 0.78) * 0.72)) + jag);
      const shift = Math.round(sideBias * f * 3.5);
      rect(ctx, ix + shift - span - 1, iy + dy - 1, span * 2 + 2, 2, outCol);
    }
    // Layered shaded needle body + serrated drooping needle teeth at bottom
    for (let dy = 0; dy < ih; dy++) {
      const f = dy / Math.max(1, ih - 1);
      const jag = (dy % 3 === 0 ? 1 : 0) + (hash2d(seedVal + dy, 3) > 0.65 ? 1 : 0);
      const span = Math.max(1, Math.round(hw * (0.35 + Math.sin(f * Math.PI * 0.78) * 0.72)) + jag);
      const shift = Math.round(sideBias * f * 3.5);
      const col = dy >= ih - 3 ? deepCol : dy >= ih - 6 ? shCol : midCol;
      rect(ctx, ix + shift - span, iy + dy, span * 2, 1, col);
      // Directional sunlit upper-left needle spray highlight
      if (dy < ih - 4 && sideBias <= 0.45) {
        const litSpan = Math.max(2, Math.round(span * (sideBias < 0 ? 1.15 : 0.75)));
        rect(ctx, ix + shift - span, iy + dy, litSpan, 1, dy < 4 ? litCol : midCol);
      }
    }
    // Crisp hanging needle teeth along jagged bottom rim
    for (let tx = -hw + 1; tx <= hw - 1; tx += 3) {
      const toothLen = 2 + Math.floor(hash2d(seedVal + tx, 11) * 3);
      const tipX = ix + Math.round(sideBias * 3) + tx;
      rect(ctx, tipX, iy + ih - 1, 2, toothLen, outCol);
      rect(ctx, tipX, iy + ih - 1, 1, Math.max(1, toothLen - 1), deepCol);
    }
  };

  tiers.forEach((tier, ti) => {
    const sway = Math.round(Math.sin(timeMs / 1250 + ti * 0.45) * (0.4 + ti * 0.35));
    const halfBase = Math.round(tier.w / 2);

    // 1. Dark inner bough crevice & woody under-shadow between tiers
    const coreTop = tier.y - tier.h + 4;
    for (let dy = 0; dy < tier.h - 4; dy += 2) {
      const frac = dy / Math.max(1, tier.h - 5);
      const hw = Math.max(3, Math.round(halfBase * (0.24 + frac * 0.72)));
      const asym = Math.round((tier.leanL + tier.leanR) * 0.5 * frac);
      rect(ctx, cx + sway + asym - hw - 1, coreTop + dy, hw * 2 + 2, 2, palette.out);
      rect(ctx, cx + sway + asym - hw, coreTop + dy, hw * 2, 2, palette.deep);
    }

    // 2. Back row of drooping asymmetric needle-bough plumes (wider & darker at flanks)
    for (let p = 0; p < tier.plumes; p++) {
      const u = tier.plumes === 1 ? 0 : (p / (tier.plumes - 1)) * 2 - 1; // -1..1
      const asymOffset = u < 0 ? tier.leanL * Math.abs(u) : tier.leanR * Math.abs(u);
      const px0 = cx + sway + u * (halfBase - 6) + asymOffset;
      // Outer boughs sag lower naturally under foliage/snow weight!
      const droop = Math.round(Math.pow(Math.abs(u), 1.45) * 9 + (hash2d(ti * 19 + p, 5) - 0.5) * 4);
      const py0 = tier.y - Math.round(tier.h * 0.48) + droop;
      const pw = Math.round(16 + (1 - Math.abs(u) * 0.3) * 8);
      const ph = Math.round(15 + (hash2d(ti * 23 + p, 7) * 5));
      drawNeedlePlume(
        px0,
        py0,
        pw,
        ph,
        u,
        u > 0.3 ? palette.mid : palette.lit,
        u > 0.35 ? palette.sh : palette.mid,
        palette.sh,
        palette.deep,
        palette.out,
        ti * 71 + p * 13
      );
    }

    // 3. Upper-mid sunlit staggered bough fans overhanging the dark inner crevices
    const upperCount = Math.max(3, tier.plumes - 2);
    for (let p = 0; p < upperCount; p++) {
      const u = upperCount === 1 ? 0 : (p / (upperCount - 1)) * 2 - 1;
      const px0 = cx + sway + u * (halfBase * 0.68) + (hash2d(ti * 17 + p, 19) - 0.5) * 4;
      const droop = Math.round(Math.pow(Math.abs(u), 1.35) * 6);
      const py0 = tier.y - tier.h + 4 + droop;
      const pw = Math.round(15 + (1 - Math.abs(u) * 0.25) * 7);
      const ph = Math.round(14 + (hash2d(ti * 29 + p, 21) * 4));
      drawNeedlePlume(
        px0,
        py0,
        pw,
        ph,
        u * 0.85,
        u > 0.35 ? palette.lit : palette.tip,
        u > 0.3 ? palette.mid : palette.lit,
        palette.mid,
        palette.sh,
        palette.out,
        ti * 97 + p * 17 + 3
      );
    }

    // 4. Crisp dark shadowed needle crevice pockets carved into tier interior
    for (let c = 0; c < Math.max(2, Math.floor(tier.plumes * 0.45)); c++) {
      const cx0 = Math.round(cx + sway + (hash2d(ti * 37 + c, 41) - 0.45) * (tier.w * 0.58));
      const cy0 = Math.round(tier.y - tier.h * 0.38 + (hash2d(ti * 37 + c, 42) - 0.5) * 8);
      rect(ctx, cx0, cy0, 5, 3, palette.out);
      rect(ctx, cx0 + 1, cy0 + 1, 3, 2, palette.deep);
    }

    // 5. Winter: Sculpted irregular stepped snow pillows clinging along upper ragged bough ledges
    if (season === 'winter') {
      const snowCount = Math.max(3, tier.plumes - 1);
      for (let s = 0; s < snowCount; s++) {
        const u = snowCount === 1 ? 0 : (s / (snowCount - 1)) * 2 - 1;
        const droop = Math.round(Math.pow(Math.abs(u), 1.4) * 7);
        const sx = Math.round(cx + sway + u * (halfBase * 0.8));
        const sy = tier.y - Math.round(tier.h * 0.58) + droop;
        const sw = Math.max(8, Math.round(13 + hash2d(ti * 43 + s, 51) * 6));
        const sh = Math.max(4, Math.round(6 + hash2d(ti * 43 + s, 52) * 3));
        rect(ctx, sx - Math.floor(sw / 2) - 1, sy, sw + 2, sh + 1, '#33526e');
        rect(ctx, sx - Math.floor(sw / 2), sy, sw, sh, '#bfdbfe');
        rect(ctx, sx - Math.floor(sw / 2), sy, Math.max(4, sw - 2), Math.max(2, sh - 2), '#e0f2fe');
        rect(ctx, sx - Math.floor(sw / 2) + 1, sy - 1, Math.max(3, sw - 4), 2, '#ffffff');
      }
    }

    // 6. Tiny hanging pinecones tucked under lower 3 tiers
    if (ti < 3) {
      for (const side of [-1, 1]) {
        const px0 = Math.round(cx + sway + side * (halfBase * 0.48));
        const py0 = tier.y + 4;
        rect(ctx, px0 - 1, py0 - 1, 6, 8, '#23140e');
        rect(ctx, px0, py0, 4, 6, '#7c4521');
        px(ctx, px0 + 1, py0 + 1, '#b56e3a');
        px(ctx, px0 + 2, py0 + 3, '#b56e3a');
        px(ctx, px0 + 1, py0 + 4, '#4a2611');
      }
    }
  });

  // Crisp feathered apical leader spire tip
  const topSway = Math.round(Math.sin(timeMs / 1250 + 2.2) * 1.8);
  rect(ctx, cx + topSway - 3, groundY - 178, 6, 10, palette.out);
  rect(ctx, cx + topSway - 2, groundY - 177, 4, 8, palette.mid);
  rect(ctx, cx + topSway - 1, groundY - 181, 2, 10, season === 'winter' ? '#ffffff' : palette.tip);
  px(ctx, cx + topSway - 4, groundY - 172, palette.lit);
  px(ctx, cx + topSway + 3, groundY - 171, palette.sh);

  // Crisp seasonal crown accents on pine boughs (winter snow frost glints / sunlit dew flecks)
  for (let i = 0; i < 6; i++) {
    const gx = cx - 34 + Math.floor(hash2d(i, 421) * 68);
    const gy = groundY - 152 + Math.floor(hash2d(i, 427) * 86);
    const pulse = Math.sin(timeMs / 580 + i * 2.1);
    if (season === 'winter' && pulse > 0.35) {
      px(ctx, gx, gy, '#ffffff');
      px(ctx, gx - 1, gy, '#bae6fd');
      px(ctx, gx + 1, gy, '#bae6fd');
    } else if (season !== 'winter' && pulse > 0.55) {
      px(ctx, gx, gy, season === 'autumn' ? '#fef08a' : '#ecfccb');
    }
  }

  // Fallen golden-russet needles & leaves at base in autumn
  if (season === 'autumn') {
    for (let i = 0; i < 12; i++) {
      const lx = cx - 44 + Math.floor(hash2d(i, 412) * 88);
      const ly = groundY + 1 + Math.floor(hash2d(i, 413) * 10);
      drawFallenLeaf(ctx, lx, ly, i % 2 === 0 ? '#ea580c' : '#eab308', '#fef08a', i);
    }
  }
}

function drawPixelApple(ctx: CanvasRenderingContext2D, cx: number, cy: number, golden = false): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  rect(ctx, x - 4, y - 3, 9, 8, '#3b0912');
  rect(ctx, x - 3, y - 4, 7, 10, '#3b0912');
  rect(ctx, x - 3, y - 3, 7, 8, golden ? '#d97706' : '#dc2626');
  rect(ctx, x - 2, y - 3, 5, 7, golden ? '#f59e0b' : '#ef4444');
  rect(ctx, x - 2, y + 3, 5, 2, golden ? '#92400e' : '#991b1b');
  rect(ctx, x + 2, y, 2, 4, golden ? '#b45309' : '#b91c1c');
  rect(ctx, x - 2, y - 2, 2, 2, golden ? '#fef08a' : '#fecaca');
  px(ctx, x - 2, y - 2, '#ffffff');
  rect(ctx, x, y - 6, 1, 3, '#5c3317');
  rect(ctx, x + 1, y - 6, 3, 2, golden ? '#ea580c' : '#22c55e');
  px(ctx, x + 2, y - 6, golden ? '#fde047' : '#86efac');
}

function drawHiResAppleTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  timeMs: number,
  season: TownSeason
): void {
  // Ground shadow
  ctx.save();
  ctx.globalAlpha = 0.28;
  fillPixelEllipse(ctx, cx + 2, groundY + 4, 66, 15, season === 'winter' ? '#3b5978' : '#0b1f14');
  ctx.restore();

  // Gnarled mossy oak trunk with exposed curving roots
  const trunkTop = groundY - 76;
  for (let y = trunkTop; y <= groundY + 2; y++) {
    const t = (y - trunkTop) / 78;
    const curve = Math.round(Math.sin(t * 2.6) * 2.5);
    const halfW = Math.round(11 + t * 5 + (t > 0.78 ? (t - 0.78) * 34 : 0));
    rect(ctx, cx + curve - halfW - 2, y, halfW * 2 + 4, 1, '#1e110a');
    for (let dx = -halfW; dx < halfW; dx += 2) {
      const n = hash2d(cx + dx, y + 13);
      const col =
        dx < -halfW + 4
          ? '#96623d'
          : dx > halfW - 5
          ? '#422514'
          : n > 0.68
          ? '#75492b'
          : '#5e3920';
      rect(ctx, cx + curve + dx, y, 2, 1, col);
    }
  }
  // Forked gnarled upper boughs reaching into crown
  drawGnarledBranch(ctx, cx - 4, trunkTop + 14, cx - 32, trunkTop - 16, 7, 2, '#5e3920', '#1e110a', 41, -7);
  drawGnarledBranch(ctx, cx + 4, trunkTop + 12, cx + 30, trunkTop - 14, 7, 2, '#5e3920', '#1e110a', 47, -6);
  drawGnarledBranch(ctx, cx, trunkTop + 6, cx - 4, trunkTop - 28, 5, 2, '#5e3920', '#1e110a', 53, -5);

  if (season === 'winter') {
    // Winter: Bare sculptural snow-capped branches — NO green/pink/red foliage!
    const branches: [number, number, number, number, number][] = [
      [cx, trunkTop + 4, cx - 48, trunkTop - 26, 5],
      [cx - 24, trunkTop - 10, cx - 58, trunkTop - 44, 4],
      [cx - 34, trunkTop - 18, cx - 20, trunkTop - 52, 3],
      [cx, trunkTop + 2, cx + 46, trunkTop - 24, 5],
      [cx + 22, trunkTop - 8, cx + 56, trunkTop - 42, 4],
      [cx + 30, trunkTop - 16, cx + 18, trunkTop - 54, 3],
      [cx, trunkTop, cx - 6, trunkTop - 58, 5],
      [cx - 4, trunkTop - 32, cx - 34, trunkTop - 64, 3],
      [cx - 2, trunkTop - 34, cx + 28, trunkTop - 62, 3],
      [cx - 6, trunkTop - 48, cx + 4, trunkTop - 74, 2],
    ];
    for (const [x0, y0, x1, y1, th] of branches) {
      drawPixelLine(ctx, x0, y0 + 1, x1, y1 + 1, '#1e110a', th + 2);
      drawPixelLine(ctx, x0, y0, x1, y1, '#5e3920', th);
      // Crisp white snow ridge resting along top of each bare winter branch
      drawPixelLine(ctx, x0, y0 - Math.max(2, Math.floor(th * 0.6)), x1, y1 - Math.max(2, Math.floor(th * 0.6)), '#dbeafe', Math.max(2, th - 1));
      drawPixelLine(ctx, x0, y0 - Math.max(2, Math.floor(th * 0.6)) - 1, x1, y1 - Math.max(2, Math.floor(th * 0.6)) - 1, '#ffffff', Math.max(1, th - 2));
    }
    // Delicate frost glints & snowdrifts piled around exposed tree roots
    fillPixelEllipse(ctx, cx - 20, groundY + 2, 18, 6, '#dbeafe');
    fillPixelEllipse(ctx, cx - 21, groundY, 14, 4, '#ffffff');
    fillPixelEllipse(ctx, cx + 22, groundY + 3, 18, 6, '#dbeafe');
    fillPixelEllipse(ctx, cx + 21, groundY + 1, 14, 4, '#ffffff');
    for (let gi = 0; gi < 4; gi++) {
      const [gx, gy] = [
        [-48, -104],
        [42, -100],
        [-16, -130],
        [20, -124],
      ][gi];
      const glint = Math.sin(timeMs / 520 + gi * 1.9) > 0.2;
      px(ctx, cx + gx, groundY + gy, '#ffffff');
      px(ctx, cx + gx + 1, groundY + gy + 1, '#bae6fd');
      if (glint) {
        px(ctx, cx + gx - 1, groundY + gy, '#e0f2fe');
        px(ctx, cx + gx, groundY + gy - 1, '#ffffff');
      }
    }
    return;
  }

  // Mossy damp bark patches on left side of trunk
  rect(ctx, cx - 12, groundY - 30, 5, 10, season === 'autumn' ? '#92400e' : '#4d7c3f');
  rect(ctx, cx - 11, groundY - 29, 3, 6, season === 'autumn' ? '#b45309' : '#65a34e');
  rect(ctx, cx - 16, groundY - 5, 7, 4, season === 'autumn' ? '#92400e' : '#4d7c3f');

  const sway = Math.round(Math.sin(timeMs / 1350 + 1.2) * 1.4);
  const crownPalette = {
    spring: {
      deep: '#8a2d55',
      sh: '#bd4d7b',
      mid: '#f48fb1',
      lit: '#fbcfe8',
      spec: '#ffffff',
      out: '#4a1530',
    },
    summer: {
      deep: '#154524',
      sh: '#1f6331',
      mid: '#2f8a42',
      lit: '#4fb355',
      spec: '#8be072',
      out: '#0d2618',
    },
    autumn: {
      deep: '#5c140e',
      sh: '#991b1b',
      mid: '#dc2626',
      lit: '#f59e0b',
      spec: '#fde047',
      out: '#3b0908',
    },
  }[season];

  const lobes = [
    { ox: -38, oy: -82, rx: 32, ry: 26, seedOffset: 1 },
    { ox: 38, oy: -80, rx: 32, ry: 25, seedOffset: 2 },
    { ox: -44, oy: -102, rx: 28, ry: 24, seedOffset: 3 },
    { ox: 42, oy: -104, rx: 28, ry: 24, seedOffset: 4 },
    { ox: 0, oy: -76, rx: 38, ry: 26, seedOffset: 5 },
    { ox: -22, oy: -120, rx: 32, ry: 26, seedOffset: 6 },
    { ox: 22, oy: -118, rx: 32, ry: 25, seedOffset: 7 },
    { ox: 0, oy: -132, rx: 34, ry: 24, seedOffset: 8 },
    { ox: -6, oy: -100, rx: 34, ry: 25, seedOffset: 9 },
  ];
  const appleStyle: FoliageStyle = season === 'spring' ? 'sakura' : season === 'autumn' ? 'maple' : 'oak';
  drawCachedFoliageCanopy(ctx, {
    cx,
    cy: groundY,
    rx: 68,
    ry: 56,
    style: appleStyle,
    palette: {
      deep: crownPalette.deep,
      shadow: crownPalette.sh,
      mid: crownPalette.mid,
      light: crownPalette.lit,
      spec: crownPalette.spec,
      outline: '#21130d',
    },
    seed: 109,
    lobes,
    showBranches: true,
    branchOrigin: { ox: 0, oy: -72 },
    barkColor: '#5e3920',
    skyPeepholes: true,
    edgeLeaves: true,
    swayX: sway,
    accentDots:
      season === 'spring'
        ? { color: '#ffffff', hiColor: '#fef9c3', count: 14 }
        : undefined,
  });

  if (season === 'spring') {
    // Spring: Tender fresh green sprout leaves peeking through pink-and-white apple blossoms + fallen petals!
    const sproutSpots: [number, number][] = [
      [-42, -92],
      [-18, -118],
      [14, -126],
      [38, -98],
      [-6, -86],
      [24, -80],
    ];
    for (const [sx, sy] of sproutSpots) {
      rect(ctx, cx + sx + sway - 2, groundY + sy, 5, 3, '#4ade80');
      px(ctx, cx + sx + sway, groundY + sy - 1, '#bbf7d0');
    }
    // Fallen pink blossom petals scattered softly beneath the tree
    for (let i = 0; i < 20; i++) {
      const px0 = cx - 56 + Math.floor(hash2d(i, 831) * 112);
      const py0 = groundY - 2 + Math.floor(hash2d(i, 832) * 16);
      rect(ctx, px0, py0, 3, 2, i % 2 === 0 ? '#f9a8d4' : '#ffffff');
    }
    // Gentle fluttering sakura petals drifting down from the blooming crown
    for (let p = 0; p < 5; p++) {
      const prog = ((timeMs / 3400 + p * 0.2) % 1);
      const fx = Math.round(cx - 38 + p * 19 + Math.sin(timeMs / 680 + p * 1.6) * 8);
      const fy = Math.round(groundY - 102 + prog * 98);
      rect(ctx, fx, fy, 3, 2, p % 2 === 0 ? '#fbcfe8' : '#f9a8d4');
      px(ctx, fx, fy, '#ffffff');
    }
  } else {
    // Summer: Bright ripe red apples | Autumn: Ripe harvest red & golden-amber apples + raked leaf pile
    const apples: [number, number][] = [
      [-38, -86],
      [-16, -112],
      [10, -124],
      [34, -104],
      [-4, -84],
      [26, -78],
      [-34, -108],
    ];
    apples.forEach(([ax, ay], idx) => {
      drawPixelApple(ctx, cx + ax + sway, groundY + ay, season === 'autumn' && idx % 2 === 1);
    });

    if (season === 'autumn') {
      // Plush pile of raked fiery autumn leaves around the base of the apple tree
      fillPixelEllipse(ctx, cx - 34, groundY + 3, 22, 8, '#991b1b');
      fillPixelEllipse(ctx, cx - 36, groundY + 1, 18, 6, '#ea580c');
      fillPixelEllipse(ctx, cx - 38, groundY - 1, 12, 4, '#f59e0b');
      fillPixelEllipse(ctx, cx + 32, groundY + 5, 20, 7, '#b45309');
      fillPixelEllipse(ctx, cx + 30, groundY + 3, 15, 5, '#eab308');
      for (let i = 0; i < 14; i++) {
        const lx = cx - 54 + Math.floor(hash2d(i, 845) * 108);
        const ly = groundY - 2 + Math.floor(hash2d(i, 846) * 14);
        drawFallenLeaf(ctx, lx, ly, i % 2 === 0 ? '#dc2626' : '#eab308', '#fef08a', i);
      }
      // Softly drifting crimson & gold maple leaves falling from the autumn crown
      for (let p = 0; p < 4; p++) {
        const prog = ((timeMs / 3600 + p * 0.25) % 1);
        const fx = Math.round(cx - 34 + p * 23 + Math.sin(timeMs / 720 + p * 1.9) * 10);
        const fy = Math.round(groundY - 98 + prog * 94);
        drawFallenLeaf(ctx, fx, fy, p % 2 === 0 ? '#dc2626' : '#f59e0b', '#fef08a', p);
      }
    } else if (season === 'summer') {
      // Crisp sunlit summer leaf-dapple sparkles along the lush canopy
      for (let s = 0; s < 5; s++) {
        if (Math.sin(timeMs / 620 + s * 2.1) > 0.35) {
          const sx = cx - 34 + s * 17 + sway;
          const sy = groundY - 118 + (s % 3) * 14;
          rect(ctx, sx, sy, 2, 2, '#ecfccb');
        }
      }
    }

    // 2 fallen apples resting in the grass/leaves below
    ctx.save();
    ctx.globalAlpha = 0.35;
    fillPixelEllipse(ctx, cx - 42, groundY + 4, 6, 2, '#0b1f14');
    fillPixelEllipse(ctx, cx + 38, groundY + 8, 6, 2, '#0b1f14');
    ctx.restore();
    drawPixelApple(ctx, cx - 42, groundY, season === 'autumn');
    drawPixelApple(ctx, cx + 38, groundY + 4, false);
  }
}

function drawPicketFenceRun(
  ctx: CanvasRenderingContext2D,
  xStart: number,
  xEnd: number,
  yTop: number,
  yBot: number,
  seed: number,
  season: TownSeason
): void {
  const h = yBot - yTop;
  // Soft ground shadow
  ctx.save();
  ctx.globalAlpha = 0.25;
  rect(ctx, xStart - 2, yBot - 2, xEnd - xStart + 4, 6, season === 'winter' ? '#3b5978' : '#142614');
  ctx.restore();

  // Horizontal back rails
  drawBevelPanel(ctx, xStart, yTop + 14, xEnd - xStart, 8, '#7c4d2b', '#2b160a', 2);
  drawBevelPanel(ctx, xStart, yTop + 32, xEnd - xStart, 8, '#734524', '#2b160a', 2);
  if (season === 'winter') {
    rect(ctx, xStart + 2, yTop + 13, xEnd - xStart - 4, 3, '#ffffff');
    rect(ctx, xStart + 2, yTop + 31, xEnd - xStart - 4, 2, '#dbeafe');
  }

  // Pointed beveled wooden pickets
  for (let fx = xStart + 2; fx <= xEnd - 12; fx += 16) {
    const n = hash2d(fx, seed);
    const col = shadeHex('#a36b3e', (n - 0.5) * 0.16);
    const hi = shadeHex(col, 0.22);
    const sh = shadeHex(col, -0.25);

    rect(ctx, fx + 3, yTop - 4, 4, 2, '#23140e');
    rect(ctx, fx + 1, yTop - 2, 8, 2, '#23140e');
    rect(ctx, fx + 3, yTop - 2, 4, 2, hi);
    rect(ctx, fx, yTop, 10, h, '#23140e');
    rect(ctx, fx + 2, yTop, 6, h - 2, col);
    rect(ctx, fx + 2, yTop, 2, h - 2, hi);
    rect(ctx, fx + 7, yTop + 2, 1, h - 4, sh);
    rect(ctx, fx + 4, yTop + 17, 2, 2, '#27272a');
    rect(ctx, fx + 4, yTop + 35, 2, 2, '#27272a');
    // Snow cap heaped on every pointed picket top in winter
    if (season === 'winter') {
      rect(ctx, fx + 1, yTop - 5, 8, 3, '#dbeafe');
      rect(ctx, fx + 2, yTop - 6, 6, 2, '#ffffff');
    }
  }

  // Sturdy end posts with finials & seasonal vines/flowers/snow/leaves
  for (const px0 of [xStart - 2, xEnd - 12]) {
    drawBevelPanel(ctx, px0, yTop - 6, 14, h + 6, '#855029', '#23140e', 2);
    drawBevelPanel(ctx, px0 - 2, yTop - 10, 18, 6, '#9c6238', '#23140e', 2);
    if (season === 'winter') {
      // Crisp snow mound atop fence post finial
      fillPixelEllipse(ctx, px0 + 7, yTop - 11, 10, 4, '#dbeafe');
      fillPixelEllipse(ctx, px0 + 6, yTop - 12, 8, 3, '#ffffff');
    } else {
      const ivyDark = season === 'autumn' ? '#7f1d1d' : '#14532d';
      const ivyLit = season === 'autumn' ? '#f97316' : season === 'spring' ? '#86efac' : '#4ade80';
      const ivyPoints = [
        [px0 + 2, yBot - 6],
        [px0 + 6, yBot - 14],
        [px0 + 2, yBot - 22],
        [px0 + 8, yBot - 30],
        [px0 + 4, yBot - 38],
      ];
      for (const [ix, iy] of ivyPoints) {
        rect(ctx, ix - 1, iy - 1, 5, 4, ivyDark);
        rect(ctx, ix, iy, 3, 2, ivyLit);
      }
      if (season === 'spring') {
        drawTinyFlower(ctx, px0 + 10, yBot - 2, '#f472b6', '#fef08a', '#22c55e', 0);
        drawTinyFlower(ctx, px0 - 4, yBot - 1, '#fef08a', '#f59e0b', '#22c55e', 0);
      } else if (season === 'summer') {
        // Lush blue/pink hydrangea puff at post base
        fillPixelEllipse(ctx, px0 + 9, yBot - 5, 8, 6, '#14532d');
        fillPixelEllipse(ctx, px0 + 9, yBot - 7, 6, 5, '#60a5fa');
        rect(ctx, px0 + 6, yBot - 9, 3, 2, '#dbeafe');
        rect(ctx, px0 + 10, yBot - 7, 3, 2, '#93c5fd');
      }
    }
  }

  // Seasonal ground accents banked along fence base
  if (season === 'spring') {
    for (let tx = xStart + 18; tx < xEnd - 16; tx += 26) {
      drawTinyFlower(ctx, tx, yBot + 1, tx % 2 === 0 ? '#f472b6' : '#fef08a', '#ffffff', '#22c55e', 0);
    }
  } else if (season === 'autumn') {
    // Raked piles of red/orange/gold autumn leaves banked against the fence!
    const midX = Math.round((xStart + xEnd) / 2);
    fillPixelEllipse(ctx, midX - 24, yBot + 1, 22, 7, '#991b1b');
    fillPixelEllipse(ctx, midX - 25, yBot - 1, 17, 5, '#ea580c');
    fillPixelEllipse(ctx, midX - 27, yBot - 2, 11, 3, '#f59e0b');
    fillPixelEllipse(ctx, midX + 26, yBot + 1, 18, 6, '#b45309');
    fillPixelEllipse(ctx, midX + 25, yBot - 1, 13, 4, '#eab308');
  } else if (season === 'winter') {
    const midX = Math.round((xStart + xEnd) / 2);
    fillPixelEllipse(ctx, midX - 18, yBot + 2, 26, 6, '#dbeafe');
    fillPixelEllipse(ctx, midX - 19, yBot, 21, 4, '#ffffff');
    fillPixelEllipse(ctx, midX + 24, yBot + 2, 22, 5, '#dbeafe');
    fillPixelEllipse(ctx, midX + 23, yBot + 1, 18, 3, '#ffffff');
  }
}

export function drawHiResYardScene(
  ctx: CanvasRenderingContext2D,
  pal: OutdoorHiResPalette,
  siteTitle: string,
  hovered: string | null,
  timeMs: number,
  season: TownSeason = 'spring'
): void {
  beginHiRes(ctx);

  // 1. Grounded directional cast shadows & Sculpted Trees (4-Season Botanicals!)
  const yardSkyMode: 'day' | 'sunset' | 'night' =
    pal.ambA >= 0.15 ? 'night' : pal.ambA >= 0.06 ? 'sunset' : 'day';
  drawIsoCastShadow(ctx, 198, 456, 78, 16, 0.24);
  drawIsoCastShadow(ctx, 1110, 470, 82, 17, 0.24);
  drawHiResPineTree(ctx, 176, 448, timeMs, season);
  drawHiResAppleTree(ctx, 1088, 464, timeMs, season);

  // 2. Weathered Wooden Picket Fences (x=276..412 and x=864..1000, y=420..470) + directional ground shadows
  drawIsoCastShadow(ctx, 352, 476, 72, 7, 0.22);
  drawIsoCastShadow(ctx, 940, 476, 72, 7, 0.22);
  drawPicketFenceRun(ctx, 276, 412, 420, 470, 101, season);
  drawPicketFenceRun(ctx, 864, 1000, 420, 470, 202, season);

  // Mossy accent boulders, fern tufts & seasonal fallen leaves tucked along fence bases & tree roots
  drawGraniteBoulder(ctx, 252, 462, 24, 15, season === 'winter' ? '#8595a6' : '#7c7670', true, false, 1801, season, yardSkyMode);
  drawGraniteBoulder(ctx, 996, 463, 22, 14, season === 'winter' ? '#8595a6' : '#8a8279', true, false, 1802, season, yardSkyMode);
  if (season !== 'winter') {
    const yardFlowers: readonly [string, string][] =
      season === 'autumn'
        ? [['#f59e0b', '#fef08a'], ['#ea580c', '#fde68a'], ['#c084fc', '#fef9c3']]
        : season === 'summer'
        ? [['#facc15', '#78350f'], ['#fb7185', '#fef9c3'], ['#a855f7', '#fef08a']]
        : [['#f472b6', '#fef08a'], ['#fde047', '#f59e0b'], ['#c084fc', '#ffffff']];
    for (const [fx, fy, idx] of [
      [246, 476, 0], [292, 478, 1], [378, 478, 2],
      [882, 478, 3], [964, 478, 4], [1024, 476, 5],
      [1138, 476, 6], [516, 542, 7], [756, 542, 8],
    ] as const) {
      drawIsoFernTuft(ctx, fx, fy, 310 + idx, yardSkyMode);
      const [pc, cc] = yardFlowers[idx % yardFlowers.length];
      drawIsoWildflowerClump(ctx, fx + 12, fy + 4, pc, cc, 320 + idx);
    }
    const yardLeafCols =
      season === 'spring'
        ? ['#fbcfe8', '#f9a8d4', '#fff1f2']
        : season === 'autumn'
        ? ['#dc2626', '#ea580c', '#eab308']
        : ['#bef264', '#f9a8d4', '#fef08a'];
    drawIsoFallenLeaves(ctx, 184, 466, 12, 44, yardLeafCols, 1811);
    drawIsoFallenLeaves(ctx, 1086, 476, 14, 50, yardLeafCols, 1812);
  }

  // Charming mossy stone garden lantern (tōrō) tucked beside the left cabin picket fence
  drawIsoStoneToro(ctx, 408, 492, yardSkyMode, timeMs, 1.12);

  drawHiResCabinCore(ctx, pal, siteTitle, hovered === 'cabin', timeMs, season);
  // 4. Chamfered & Cracked Flagstone Stepping-Stone Garden Path with Tucked Seam Pebbles (y=505..568)
  const flagstones = [
    { x: 598, y: 506, w: 84, h: 16, c: '#c7c2bc' },
    { x: 586, y: 525, w: 50, h: 17, c: '#bdb7b0' },
    { x: 642, y: 525, w: 52, h: 17, c: '#cfc9c2' },
    { x: 576, y: 545, w: 68, h: 19, c: '#c7c2bc' },
    { x: 650, y: 545, w: 56, h: 19, c: '#b8b2ab' },
  ];
  for (let si = 0; si < flagstones.length; si++) {
    const st = flagstones[si];
    const bodyCol = season === 'winter' ? '#cbd5e1' : st.c;
    const hiCol = season === 'winter' ? '#ffffff' : shadeHex(st.c, 0.22);
    const shCol = shadeHex(bodyCol, -0.24);
    // Ground contact rim + 2-stage chamfered outline
    rect(ctx, st.x + 4, st.y + st.h - 1, st.w - 8, 2, '#292524');
    rect(ctx, st.x + 4, st.y, st.w - 8, st.h, '#44403c');
    rect(ctx, st.x + 2, st.y + 1, st.w - 4, st.h - 2, '#44403c');
    rect(ctx, st.x, st.y + 3, st.w, st.h - 6, '#44403c');
    // Inner chamfered stone slab
    rect(ctx, st.x + 4, st.y + 1, st.w - 8, st.h - 2, bodyCol);
    rect(ctx, st.x + 2, st.y + 2, st.w - 4, st.h - 4, bodyCol);
    rect(ctx, st.x + 1, st.y + 3, st.w - 2, st.h - 6, bodyCol);
    rect(ctx, st.x + 5, st.y + 2, st.w - 10, 2, hiCol);
    rect(ctx, st.x + 4, st.y + st.h - 3, st.w - 8, 2, shCol);
    // Stepped diagonal hairline fracture crack with crisp sunlit edge
    const cStart = st.x + Math.round(st.w * (0.35 + (si % 3) * 0.14));
    const cDir = si % 2 === 0 ? 1 : -1;
    for (let k = 0; k < 5; k++) {
      const cx0 = cStart + Math.floor(k * 0.65) * cDir;
      const cy0 = st.y + 4 + k;
      if (cy0 < st.y + st.h - 3 && cx0 > st.x + 4 && cx0 < st.x + st.w - 5) {
        px(ctx, cx0, cy0, shCol);
        px(ctx, cx0 + 1, cy0, hiCol);
      }
    }
    // Tiny tucked seam pebbles nestled in the soil gaps beside each stone
    rect(ctx, st.x - 5, st.y + st.h - 6, 4, 3, '#44403c');
    rect(ctx, st.x - 4, st.y + st.h - 5, 2, 1, bodyCol);
    rect(ctx, st.x + st.w + 2, st.y + 4, 4, 3, '#44403c');
    rect(ctx, st.x + st.w + 3, st.y + 5, 2, 1, hiCol);
    if (season === 'winter') {
      rect(ctx, st.x + st.w - 11, st.y + 2, 7, 4, '#ffffff');
    } else if (season === 'autumn') {
      drawFallenLeaf(ctx, st.x + st.w - 8, st.y + st.h - 4, '#ea580c', '#fde047', st.x);
    } else {
      rect(ctx, st.x + st.w - 7, st.y + st.h - 2, 5, 3, '#4d7c3f');
    }
  }

  // Organic notched leafy seasonal garden bushes flanking the stone path (ZERO smooth ovals!)
  const yardBushPal = {
    spring: { deep: '#174a24', sh: '#246e34', mid: '#389946', lit: '#64c45c', spec: '#a8eb8c', out: '#0c2914' },
    summer: { deep: '#0e361e', sh: '#17542e', mid: '#257842', lit: '#3fa85b', spec: '#7ce087', out: '#071f11' },
    autumn: { deep: '#591a0c', sh: '#8c2d12', mid: '#c2410c', lit: '#f59e0b', spec: '#fde047', out: '#2e0d05' },
    winter: { deep: '#162d38', sh: '#244654', mid: '#345e6e', lit: '#568394', spec: '#9ec4d4', out: '#0b1a21' },
  }[season];
  for (let bi = 0; bi < 2; bi++) {
    const bx = bi === 0 ? 544 : 728;
    ctx.save();
    ctx.globalAlpha = 0.24;
    fillPixelEllipse(ctx, bx + 1, 544, 24, 6, season === 'winter' ? '#3b5978' : '#0b1f14');
    ctx.restore();
    drawFoliageCluster(
      ctx,
      bx,
      531,
      23,
      14,
      yardBushPal.deep,
      yardBushPal.sh,
      yardBushPal.mid,
      yardBushPal.lit,
      yardBushPal.spec,
      620 + bi * 23,
      yardBushPal.out,
      season === 'autumn' ? 'maple' : 'oak',
      season === 'winter'
    );
    if (season === 'autumn') {
      // Plump crimson autumn hawthorn berries nestled in notched crimson leaves
      for (let k = -12; k <= 12; k += 8) {
        rect(ctx, bx + k - 1, 524 + (k % 3), 5, 5, '#7f1d1d');
        rect(ctx, bx + k, 525 + (k % 3), 3, 3, '#dc2626');
        px(ctx, bx + k, 525 + (k % 3), '#fde047');
      }
    } else if (season === 'spring') {
      // Spring pink tulips & yellow blossoms peeking from serrated leaves
      for (let k = -12; k <= 12; k += 8) {
        drawTinyFlower(ctx, bx + k, 524, k % 16 === 0 ? '#f472b6' : '#fef08a', '#ffffff', '#22c55e', 0);
      }
    } else if (season === 'summer') {
      // Summer lavender spikes & golden marigolds
      for (let k = -12; k <= 12; k += 8) {
        rect(ctx, bx + k, 513, 3, 12, '#a855f7');
        rect(ctx, bx + k, 513, 2, 6, '#e9d5ff');
        rect(ctx, bx + k + 4, 526, 5, 5, '#f59e0b');
        rect(ctx, bx + k + 5, 527, 3, 3, '#fef08a');
      }
    }
  }

  drawHiResMailboxCore(ctx, season);
  // 6. Winter Yard Highlight: Adorable Pixel Snowman with Scarf & Carrot Nose!
  if (season === 'winter') {
    drawPixelSnowman(ctx, 340, 492, timeMs);
  }

  endHiRes(ctx);
}

// ============================================================================
//  3. HI-RES FARM SCENE (Barn, Windmill, Crop Beds, Scarecrow, Hen & Chick)
// ============================================================================

function drawHiResCrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cropIdx: number,
  stage: number,
  timeMs: number
): void {
  const bx = Math.round(x);
  const by = Math.round(y);
  const sway = Math.round(Math.sin(timeMs / 950 + bx * 0.05) * 0.7);

  if (stage === 0) {
    // Finely shaded planted seed mound with tiny sprout tips
    fillPixelEllipse(ctx, bx, by + 6, 10, 4, '#361b0c');
    fillPixelEllipse(ctx, bx, by + 5, 8, 3, '#522c16');
    rect(ctx, bx - 4, by + 3, 3, 3, '#d97706');
    px(ctx, bx - 3, by + 3, '#fde68a');
    rect(ctx, bx + 2, by + 4, 3, 2, '#d97706');
    // Tiny emerald sprout tip peeking out
    rect(ctx, bx, by, 2, 4, '#22c55e');
    px(ctx, bx + 1, by - 1, '#86efac');
    return;
  }

  if (stage === 1) {
    // Lush leafy multi-shade young sprouts with sparkling dew pixels
    fillPixelEllipse(ctx, bx, by + 7, 10, 3, '#2b1509');
    rect(ctx, bx - 1, by - 4, 3, 11, '#15803d');
    // Left leaf
    fillPixelEllipse(ctx, bx - 6 + sway, by - 2, 6, 4, '#14532d');
    fillPixelEllipse(ctx, bx - 6 + sway, by - 3, 5, 3, '#22c55e');
    rect(ctx, bx - 8 + sway, by - 4, 3, 1, '#86efac');
    // Right leaf
    fillPixelEllipse(ctx, bx + 6 + sway, by - 3, 6, 4, '#14532d');
    fillPixelEllipse(ctx, bx + 6 + sway, by - 4, 5, 3, '#4ade80');
    // Center crown bud + dewdrop sparkle
    rect(ctx, bx - 1 + sway, by - 8, 3, 5, '#4ade80');
    px(ctx, bx + 6 + sway, by - 5, '#e0f2fe');
    return;
  }

  // Stage 2: 6 distinct hi-res multi-tone pixel crops!
  const kind = cropIdx % 6;
  fillPixelEllipse(ctx, bx, by + 7, 12, 4, '#291409');

  if (kind === 0) {
    // 0: Plump Speckled Red Strawberries
    fillPixelEllipse(ctx, bx + sway, by - 2, 13, 8, '#14532d');
    fillPixelEllipse(ctx, bx - 2 + sway, by - 4, 11, 6, '#16a34a');
    fillPixelEllipse(ctx, bx + 3 + sway, by - 5, 7, 4, '#4ade80');
    for (const [ox, oy] of [
      [-6, 1],
      [4, 2],
      [-1, -3],
    ]) {
      const sx = bx + ox + sway;
      const sy = by + oy;
      rect(ctx, sx - 3, sy - 2, 7, 7, '#4c0519');
      rect(ctx, sx - 2, sy - 1, 5, 6, '#e11d48');
      rect(ctx, sx - 1, sy, 3, 4, '#fb7185');
      px(ctx, sx - 1, sy, '#fef08a');
      px(ctx, sx + 1, sy + 2, '#fde047');
      px(ctx, sx - 1, sy + 3, '#fde047');
      // Calyx crown
      rect(ctx, sx - 2, sy - 3, 5, 2, '#22c55e');
    }
  } else if (kind === 1) {
    // 1: Radiant Golden Sunflowers
    rect(ctx, bx - 1, by - 12, 3, 19, '#15803d');
    rect(ctx, bx, by - 12, 1, 18, '#22c55e');
    fillPixelEllipse(ctx, bx - 6, by, 5, 3, '#16a34a');
    fillPixelEllipse(ctx, bx + 6, by - 2, 5, 3, '#22c55e');
    const hx = bx + sway;
    const hy = by - 14;
    // Petal halo
    fillPixelEllipse(ctx, hx, hy, 10, 10, '#92400e');
    fillPixelEllipse(ctx, hx, hy, 9, 9, '#f59e0b');
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4;
      const px0 = Math.round(hx + Math.cos(ang) * 7);
      const py0 = Math.round(hy + Math.sin(ang) * 7);
      rect(ctx, px0 - 2, py0 - 2, 4, 4, '#facc15');
      px(ctx, px0 - 1, py0 - 1, '#fef08a');
    }
    // Textured dark seed center
    fillPixelEllipse(ctx, hx, hy, 5, 5, '#451a03');
    rect(ctx, hx - 2, hy - 2, 2, 2, '#78350f');
    px(ctx, hx + 1, hy + 1, '#92400e');
  } else if (kind === 2) {
    // 2: Leafy Orange Carrots poking from soil
    // Feathery emerald plumes fanning up
    drawPixelLine(ctx, bx, by - 2, bx - 8 + sway, by - 16, '#15803d', 2);
    drawPixelLine(ctx, bx, by - 2, bx + sway, by - 18, '#22c55e', 2);
    drawPixelLine(ctx, bx, by - 2, bx + 8 + sway, by - 15, '#16a34a', 2);
    rect(ctx, bx - 10 + sway, by - 16, 5, 4, '#4ade80');
    rect(ctx, bx - 2 + sway, by - 19, 5, 4, '#86efac');
    rect(ctx, bx + 6 + sway, by - 16, 5, 4, '#4ade80');
    // Plump ribbed orange carrot shoulders emerging from soil
    rect(ctx, bx - 6, by - 3, 13, 10, '#431407');
    rect(ctx, bx - 5, by - 2, 11, 8, '#f97316');
    rect(ctx, bx - 4, by - 1, 5, 6, '#fb923c');
    rect(ctx, bx - 3, by - 1, 2, 4, '#fed7aa');
    rect(ctx, bx - 4, by + 2, 9, 1, '#c2410c');
    rect(ctx, bx - 3, by + 5, 7, 1, '#c2410c');
  } else if (kind === 3) {
    // 3: Ribbed Golden Pumpkins with curly tendrils
    // Broad leaves & curly vine
    fillPixelEllipse(ctx, bx - 9, by + 3, 6, 4, '#15803d');
    fillPixelEllipse(ctx, bx + 9, by + 2, 6, 4, '#22c55e');
    px(ctx, bx + 13, by - 2, '#4ade80');
    px(ctx, bx + 14, by - 4, '#4ade80');
    px(ctx, bx + 12, by - 5, '#86efac');
    // Sculpted ribbed pumpkin body
    fillPixelEllipse(ctx, bx, by, 11, 9, '#431407');
    fillPixelEllipse(ctx, bx, by, 9, 7, '#ea580c');
    fillPixelEllipse(ctx, bx - 4, by, 4, 7, '#f97316');
    fillPixelEllipse(ctx, bx + 4, by, 4, 7, '#d97706');
    fillPixelEllipse(ctx, bx, by, 4, 7, '#fb923c');
    rect(ctx, bx - 2, by - 4, 3, 4, '#fed7aa');
    // Twisted woody stem
    rect(ctx, bx - 1, by - 10, 3, 5, '#3f6212');
    rect(ctx, bx + 1, by - 11, 3, 2, '#65a30d');
  } else if (kind === 4) {
    // 4: Glowing Twilight-Blue Moonberries
    drawPixelGlow(ctx, bx, by - 6, 18, '#38bdf8', 0.22);
    fillPixelEllipse(ctx, bx + sway, by - 4, 12, 9, '#1e3a5f');
    fillPixelEllipse(ctx, bx - 1 + sway, by - 5, 10, 7, '#2d6a6a');
    fillPixelEllipse(ctx, bx - 2 + sway, by - 7, 7, 4, '#5eead4');
    // Luminescent sapphire/cyan berry cluster
    for (const [ox, oy] of [
      [-5, -7],
      [4, -8],
      [0, -2],
      [-4, 1],
      [5, 0],
    ]) {
      const mx = bx + ox + sway;
      const my = by + oy;
      rect(ctx, mx - 3, my - 3, 6, 6, '#0c4a6e');
      rect(ctx, mx - 2, my - 2, 4, 4, '#38bdf8');
      px(ctx, mx, my - 1, '#e0f2fe');
      px(ctx, mx - 1, my - 1, '#ffffff');
    }
  } else {
    // 5: Vibrant Rainbow Radishes with lush rosette tops
    fillPixelEllipse(ctx, bx - 6 + sway, by - 9, 6, 5, '#15803d');
    fillPixelEllipse(ctx, bx + 6 + sway, by - 9, 6, 5, '#16a34a');
    fillPixelEllipse(ctx, bx + sway, by - 12, 6, 5, '#4ade80');
    px(ctx, bx + sway, by - 14, '#bbf7d0');
    // Plump magenta-to-white sculpted radish bulb
    fillPixelEllipse(ctx, bx, by + 1, 8, 7, '#4a044e');
    fillPixelEllipse(ctx, bx, by, 7, 6, '#db2777');
    fillPixelEllipse(ctx, bx - 2, by - 1, 4, 4, '#f472b6');
    // Crisp white radish lower tip & specular glint
    rect(ctx, bx - 4, by + 3, 8, 3, '#fce7f3');
    rect(ctx, bx - 2, by + 5, 4, 2, '#ffffff');
    px(ctx, bx - 3, by - 2, '#ffffff');
  }
}

export function drawHiResFarmScene(
  ctx: CanvasRenderingContext2D,
  crops: number[],
  timeMs: number,
  autoManaged = false,
  season: TownSeason = 'spring'
): void {
  beginHiRes(ctx);

  // Seasonal framing woodland trees tucked behind barn & right of windmill
  drawSeasonalWoodlandTree(ctx, 48, 434, 0.88, season, timeMs, 20);
  drawSeasonalWoodlandTree(ctx, 1176, 456, 0.96, season, timeMs, 21);
  drawSeasonalWoodlandTree(ctx, 1236, 444, 0.76, season, timeMs, 22);

  drawHiResRedBarnCore(ctx, season, timeMs, true);
  drawHiResWindmillCore(ctx, season, timeMs);
  drawHiResFarmCropsCore(ctx, crops, season, timeMs);
  // Directional ground shadow under scarecrow & warm barn/windmill micro-ecology
  drawIsoCastShadow(ctx, 419, 414, 16, 5, 0.24);
  drawGraniteBoulder(ctx, 376, 470, 18, 12, season === 'winter' ? '#8595a6' : '#7c7670', true, false, 1901, season, 'day');
  drawGraniteBoulder(ctx, 944, 470, 20, 13, season === 'winter' ? '#8595a6' : '#8a817c', true, false, 1902, season, 'day');
  if (season !== 'winter') {
    const farmFlowers: readonly [string, string][] =
      season === 'autumn'
        ? [['#f59e0b', '#fef08a'], ['#ea580c', '#fde68a'], ['#c084fc', '#fef9c3']]
        : season === 'summer'
        ? [['#facc15', '#78350f'], ['#fb7185', '#fef9c3'], ['#60a5fa', '#ffffff']]
        : [['#f472b6', '#fef08a'], ['#fde047', '#f59e0b'], ['#c084fc', '#ffffff']];
    // Warm wildflowers, arching ferns & stacked clover/herb tufts near barn & windmill
    for (const [fx, fy, idx] of [
      [88, 488, 0], [162, 490, 1], [304, 490, 2], [362, 488, 3],
      [964, 488, 4], [1068, 488, 5], [1128, 482, 6], [1192, 466, 7],
    ] as const) {
      drawIsoFernTuft(ctx, fx, fy, 410 + idx, 'day');
      const [pc, cc] = farmFlowers[idx % farmFlowers.length];
      drawIsoWildflowerClump(ctx, fx + 13, fy + 3, pc, cc, 420 + idx);
      // Stacked fragrant herb/clover tuft beside clump
      rect(ctx, fx - 9, fy + 1, 7, 3, '#1f4d1a');
      rect(ctx, fx - 8, fy - 1, 5, 3, '#3d8029');
      rect(ctx, fx - 7, fy - 2, 3, 2, '#65a838');
      px(ctx, fx - 6, fy - 2, '#bef264');
    }
    const farmLeafCols =
      season === 'spring'
        ? ['#fbcfe8', '#f9a8d4', '#fef08a']
        : season === 'autumn'
        ? ['#dc2626', '#ea580c', '#eab308']
        : ['#bef264', '#fef08a', '#86efac'];
    drawIsoFallenLeaves(ctx, 64, 444, 10, 36, farmLeafCols, 1911);
    drawIsoFallenLeaves(ctx, 1178, 468, 14, 44, farmLeafCols, 1912);
  }

  // Adorable Hovering Pixel Auto-Farm Helper Bot ("小福瑞农夫无人机") when 一键托管 is ON!
  if (autoManaged) {
    const patrolX = Math.round(644 + Math.sin(timeMs / 1600) * 195);
    const hoverY = Math.round(308 + Math.sin(timeMs / 260) * 5);
    const rotorW = Math.floor(timeMs / 55) % 2 === 0 ? 22 : 10;

    // Ground/soil hover shadow on crop bed
    ctx.save();
    ctx.globalAlpha = 0.18;
    fillPixelEllipse(ctx, patrolX, 408, 12, 3, '#0b1f14');
    ctx.restore();

    // Spinning pixel top propeller rotor
    rect(ctx, patrolX - 2, hoverY - 19, 4, 6, '#334155');
    rect(ctx, patrolX - Math.floor(rotorW / 2), hoverY - 21, rotorW, 3, '#e2e8f0');
    rect(ctx, patrolX - 3, hoverY - 22, 6, 3, '#f59e0b');

    // Cute fox-eared farm drone body (sky-blue & cream metallic shell)
    rect(ctx, patrolX - 11, hoverY - 17, 5, 6, '#1e293b');
    rect(ctx, patrolX - 10, hoverY - 16, 3, 4, '#f59e0b');
    rect(ctx, patrolX + 6, hoverY - 17, 5, 6, '#1e293b');
    rect(ctx, patrolX + 7, hoverY - 16, 3, 4, '#f59e0b');
    fillRoundedPixelRect(ctx, patrolX - 15, hoverY - 12, 30, 22, 4, '#1e293b');
    fillRoundedPixelRect(ctx, patrolX - 13, hoverY - 10, 26, 18, 3, '#38bdf8');
    rect(ctx, patrolX - 11, hoverY - 10, 22, 4, '#bae6fd');
    // Visor screen with happy glowing emerald digital eyes
    rect(ctx, patrolX - 10, hoverY - 6, 20, 10, '#0f172a');
    rect(ctx, patrolX - 7, hoverY - 3, 4, 3, '#34d399');
    rect(ctx, patrolX + 3, hoverY - 3, 4, 3, '#34d399');
    px(ctx, patrolX - 6, hoverY - 3, '#ecfdf5');
    px(ctx, patrolX + 4, hoverY - 3, '#ecfdf5');
    rect(ctx, patrolX - 2, hoverY, 4, 2, '#fde047');
    // Bottom brass watering nozzle & gentle sparkling water/gold spray droplets
    rect(ctx, patrolX - 5, hoverY + 10, 10, 5, '#78350f');
    rect(ctx, patrolX - 3, hoverY + 11, 6, 3, '#eab308');
    for (let d = 0; d < 4; d++) {
      const p = ((timeMs * 0.0022 + d * 0.25) % 1);
      const dx = Math.round(patrolX + (d - 1.5) * (4 + p * 7));
      const dy = Math.round(hoverY + 16 + p * 26);
      rect(ctx, dx, dy, 3, 3, d % 2 === 0 ? '#7dd3fc' : '#fde047');
    }
  }

  endHiRes(ctx);
}

// ============================================================================
//  4. HI-RES POND SCENE (Mossy Shoreline, Willow, Lotus & Frog, Pier, Bobber)
// ============================================================================

function drawHiResWeepingWillow(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  timeMs: number,
  season: TownSeason
): void {
  // Ground shadow
  ctx.save();
  ctx.globalAlpha = 0.25;
  fillPixelEllipse(ctx, baseX + 8, baseY + 6, 56, 13, season === 'winter' ? '#3b5978' : '#0b1f14');
  ctx.restore();

  // Gnarled twisted bark trunk leaning gently toward the pond
  for (let y = baseY - 96; y <= baseY + 4; y++) {
    const t = (y - (baseY - 96)) / 100;
    const lean = Math.round((1 - t) * 12 + Math.sin(t * 3.8) * 4);
    const halfW = Math.round(10 + t * 7 + (t > 0.8 ? (t - 0.8) * 32 : 0));
    rect(ctx, baseX + lean - halfW - 2, y, halfW * 2 + 4, 1, '#1c120b');
    for (let dx = -halfW; dx < halfW; dx += 2) {
      const n = hash2d(baseX + dx, y + 7);
      const col =
        dx < -halfW + 4
          ? '#826347'
          : dx > halfW - 5
          ? '#3b291c'
          : n > 0.65
          ? '#664a33'
          : '#523b28';
      rect(ctx, baseX + lean + dx, y, 2, 1, col);
    }
  }

  if (season === 'winter') {
    // Snowdrifts nestled around willow roots
    fillPixelEllipse(ctx, baseX - 10, baseY + 3, 18, 6, '#dbeafe');
    fillPixelEllipse(ctx, baseX - 11, baseY + 1, 14, 4, '#ffffff');
    fillPixelEllipse(ctx, baseX + 18, baseY + 4, 16, 5, '#dbeafe');
    fillPixelEllipse(ctx, baseX + 17, baseY + 2, 12, 3, '#ffffff');

    // Bare frost-rimed dark woody arching willow branches with crisp snow caps & hanging crystal icicles!
    const boughs: [number, number, number, number, number][] = [
      [baseX + 10, baseY - 92, baseX - 38, baseY - 122, 5],
      [baseX - 16, baseY - 108, baseX - 52, baseY - 102, 4],
      [baseX + 12, baseY - 94, baseX + 58, baseY - 118, 5],
      [baseX + 38, baseY - 108, baseX + 86, baseY - 92, 4],
      [baseX + 10, baseY - 96, baseX + 2, baseY - 148, 5],
      [baseX + 6, baseY - 124, baseX - 28, baseY - 150, 3],
      [baseX + 8, baseY - 126, baseX + 46, baseY - 146, 3],
      [baseX + 22, baseY - 134, baseX + 68, baseY - 126, 3],
    ];
    for (const [x0, y0, x1, y1, th] of boughs) {
      drawPixelLine(ctx, x0, y0 + 1, x1, y1 + 1, '#1c120b', th + 2);
      drawPixelLine(ctx, x0, y0, x1, y1, '#523b28', th);
      // Thick crisp snow ridge resting on top of each bare limb
      drawPixelLine(ctx, x0, y0 - Math.max(2, Math.floor(th * 0.65)), x1, y1 - Math.max(2, Math.floor(th * 0.65)), '#dbeafe', Math.max(2, th - 1));
      drawPixelLine(ctx, x0, y0 - Math.max(2, Math.floor(th * 0.65)) - 1, x1, y1 - Math.max(2, Math.floor(th * 0.65)) - 1, '#ffffff', Math.max(1, th - 2));
    }
    // Delicate pale-cyan hanging crystal icicles draping down like winter willow fronds!
    for (let i = 0; i < 14; i++) {
      const ix = baseX - 46 + i * 10;
      const iy = baseY - 116 + Math.round(Math.abs(i - 6.5) * 4.5);
      const len = 14 + Math.floor(hash2d(i, 616) * 20);
      rect(ctx, ix - 2, iy, 5, 3, '#e0f2fe');
      rect(ctx, ix - 1, iy, 3, Math.floor(len * 0.55), '#bae6fd');
      rect(ctx, ix, iy, 2, len, '#7dd3fc');
      px(ctx, ix, iy + len, '#38bdf8');
      px(ctx, ix - 1, iy + 2, '#ffffff');
      if (len > 22) px(ctx, ix, iy + 10, '#ffffff');
      if (Math.sin(timeMs / 480 + i * 1.7) > 0.55) {
        px(ctx, ix, iy + Math.floor(len * 0.45), '#ffffff');
      }
    }
    return;
  }

  // Damp bark moss (warm ochre in autumn)
  rect(ctx, baseX + 2, baseY - 26, 6, 12, season === 'autumn' ? '#92400e' : '#4d7c3f');
  rect(ctx, baseX - 10, baseY - 6, 8, 5, season === 'autumn' ? '#b45309' : '#65a34e');

  // 3-season foliage crown palette (Spring lime-chartreuse, Summer lush emerald, Autumn golden-amber!)
  const crownPal = {
    spring: { deep: '#245222', sh: '#3c8030', mid: '#63b842', lit: '#9be060', spec: '#d6f799', out: '#123015' },
    summer: { deep: '#153b27', sh: '#21593a', mid: '#36804d', lit: '#5ba864', spec: '#93d684', out: '#0d2618' },
    autumn: { deep: '#5c280a', sh: '#9a4312', mid: '#d97706', lit: '#f59e0b', spec: '#fde047', out: '#381506' },
  }[season];

  const crownLobes = [
    { ox: -24, oy: -106, rx: 36, ry: 26, seedOffset: 11 },
    { ox: 26, oy: -102, rx: 42, ry: 28, seedOffset: 12 },
    { ox: 60, oy: -92, rx: 32, ry: 24, seedOffset: 13 },
    { ox: -12, oy: -134, rx: 38, ry: 28, seedOffset: 14 },
    { ox: 32, oy: -132, rx: 40, ry: 28, seedOffset: 15 },
    { ox: 12, oy: -150, rx: 36, ry: 24, seedOffset: 16 },
  ];
  drawCachedFoliageCanopy(ctx, {
    cx: baseX,
    cy: baseY,
    rx: 78,
    ry: 52,
    style: season === 'autumn' ? 'ginkgo' : 'oak',
    palette: {
      deep: crownPal.deep,
      shadow: crownPal.sh,
      mid: crownPal.mid,
      light: crownPal.lit,
      spec: crownPal.spec,
      outline: crownPal.out,
    },
    seed: 253,
    lobes: crownLobes,
    showBranches: true,
    branchOrigin: { ox: 10, oy: -96 },
    barkColor: '#5c361e',
    skyPeepholes: true,
    edgeLeaves: true,
  });

  // 14 delicate swaying vertical drooping willow leaf fronds
  for (let i = 0; i < 14; i++) {
    const anchorX = baseX - 46 + i * 11;
    const anchorY = baseY - 110 + Math.round(Math.abs(i - 6.5) * 3.5);
    const frondLen = (season === 'spring' ? 48 : 58) + Math.floor(hash2d(i, 606) * 42);
    const phase = timeMs / 950 + i * 0.72;

    for (let dy = 0; dy < frondLen; dy += 4) {
      const frac = dy / frondLen;
      const swayX = Math.round(Math.sin(phase - frac * 1.4) * (1.5 + frac * 6.5));
      const fx = anchorX + swayX;
      const fy = anchorY + dy;
      const col = frac > 0.72 ? crownPal.spec : frac > 0.35 ? crownPal.lit : crownPal.mid;
      rect(ctx, fx - 1, fy, 4, 3, crownPal.deep);
      rect(ctx, fx, fy, 2, 3, col);
      if (dy % 8 === 0) {
        px(ctx, fx + 2, fy + 1, crownPal.spec);
      }
      // Spring: tiny pink blossom flecks nestled on budding shoots!
      if (season === 'spring' && (i + dy) % 20 === 0) {
        rect(ctx, fx - 1, fy, 3, 2, '#f9a8d4');
        px(ctx, fx, fy, '#ffffff');
      }
    }
  }
  // Subtle seasonal shimmer motes dancing gently around the drooping willow fronds
  for (let m = 0; m < 4; m++) {
    const mx = Math.round(baseX - 24 + m * 24 + Math.sin(timeMs / 900 + m * 2.1) * 7);
    const my = Math.round(baseY - 78 + (m % 2) * 26 + Math.cos(timeMs / 750 + m) * 5);
    if (Math.sin(timeMs / 520 + m * 1.8) > 0.2) {
      rect(
        ctx,
        mx,
        my,
        2,
        2,
        season === 'autumn' ? '#fde047' : season === 'spring' ? '#fbcfe8' : '#fef08a'
      );
    }
  }
}

function drawNotchedLilyPad(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  notchRight: boolean,
  season: TownSeason = 'summer'
): void {
  ctx.save();
  ctx.globalAlpha = 0.28;
  fillPixelEllipse(ctx, cx + 2, cy + 4, rx + 1, ry + 1, '#082f49');
  ctx.restore();

  const padColors =
    season === 'autumn'
      ? { edge: '#451a03', vein: '#f59e0b', top: '#b45309', base: '#78350f' }
      : season === 'spring'
      ? { edge: '#14532d', vein: '#bef264', top: '#4ade80', base: '#22c55e' }
      : { edge: '#0c2b16', vein: '#4ade80', top: '#22c55e', base: '#15803d' };

  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const ry2 = ry * ry;
  for (let dy = -ry; dy <= ry; dy++) {
    const t = 1 - (dy * dy) / (ry2 + 0.25);
    if (t <= 0) continue;
    const span = Math.round(rx * Math.sqrt(t));
    for (let dx = -span; dx <= span; dx++) {
      const inNotch = notchRight
        ? dx > 2 && Math.abs(dy) < dx * 0.42
        : dx < -2 && Math.abs(dy) < -dx * 0.42;
      if (inNotch) continue;
      const isEdge = Math.abs(dx) >= span - 1 || Math.abs(dy) >= ry - 1;
      const isVein = dy === 0 || Math.abs(dx) === Math.abs(dy * 2);
      const col = isEdge
        ? padColors.edge
        : isVein
        ? padColors.vein
        : dy < -ry * 0.3
        ? padColors.top
        : padColors.base;
      ctx.fillStyle = col;
      ctx.fillRect(icx + dx, icy + dy, 1, 1);
    }
  }
}

export function drawHiResPondScene(
  ctx: CanvasRenderingContext2D,
  pal: OutdoorHiResPalette,
  fishing: boolean,
  timeMs: number,
  season: TownSeason = 'spring'
): void {
  beginHiRes(ctx);

  // =========================================================================
  //  1. SCULPTED STONE & PEBBLE POND SHORELINE (x=72..984, y=384..620)
  // =========================================================================
  fillRoundedPixelRect(ctx, 72, 384, 912, 236, 44, season === 'winter' ? '#334d5e' : '#452c16');
  fillRoundedPixelRect(ctx, 76, 388, 904, 228, 42, season === 'winter' ? '#cbd5e1' : '#c29b67');
  fillRoundedPixelRect(ctx, 84, 394, 888, 214, 38, season === 'winter' ? '#94a3b8' : '#a67f4e');

  // Layered underwater depth gradient (turquoise shallows -> deep pool)
  const shallowCol = shadeHex(pal.w1, 0.24);
  const deepCol = shadeHex(pal.w2, -0.2);
  fillRoundedPixelRect(ctx, 90, 400, 876, 202, 34, shallowCol);
  fillRoundedPixelRect(ctx, 102, 410, 852, 182, 30, pal.w1);
  fillRoundedPixelRect(ctx, 134, 426, 780, 150, 26, pal.w2);
  fillRoundedPixelRect(ctx, 198, 448, 620, 104, 22, deepCol);

  // Winter: Translucent crystalline frozen ice shelf & frost rim hugging the inner shoreline boulders
  // (leaving the deep center pool x=210..760, y=452..552 open so koi fish swim clearly visibly!)
  if (season === 'winter') {
    ctx.save();
    // Top & bottom crystalline shore ice shelves
    for (let x = 96; x < 956; x += 8) {
      const topDepth = 30 + Math.round(Math.sin(x * 0.035) * 9 + hash2d(x, 21) * 10);
      const botDepth = 28 + Math.round(Math.cos(x * 0.031 + 1.2) * 8 + hash2d(x, 22) * 10);
      ctx.globalAlpha = 0.62;
      rect(ctx, x, 398, 8, topDepth, '#bae6fd');
      rect(ctx, x, 602 - botDepth, 8, botDepth, '#bae6fd');
      ctx.globalAlpha = 0.85;
      rect(ctx, x, 398, 8, Math.max(8, topDepth - 10), '#e0f2fe');
      rect(ctx, x, 602 - Math.max(8, botDepth - 10), 8, Math.max(8, botDepth - 10), '#e0f2fe');
      // Crisp bright frosted ice rim edge
      ctx.globalAlpha = 0.95;
      rect(ctx, x, 398 + topDepth - 2, 8, 2, '#ffffff');
      rect(ctx, x, 602 - botDepth, 8, 2, '#ffffff');
    }
    // Left & right shore ice shelves
    for (let y = 418; y < 582; y += 8) {
      const leftW = 54 + Math.round(Math.sin(y * 0.05) * 12 + hash2d(y, 23) * 10);
      const rightW = 46 + Math.round(Math.cos(y * 0.045) * 10 + hash2d(y, 24) * 10);
      ctx.globalAlpha = 0.62;
      rect(ctx, 90, y, leftW, 8, '#bae6fd');
      rect(ctx, 964 - rightW, y, rightW, 8, '#bae6fd');
      ctx.globalAlpha = 0.88;
      rect(ctx, 90 + leftW - 3, y, 3, 8, '#ffffff');
      rect(ctx, 964 - rightW, y, 3, 8, '#ffffff');
    }
    // Crisp crystalline ice crack lines on shelf
    ctx.globalAlpha = 0.78;
    drawPixelLine(ctx, 134, 404, 168, 426, '#ffffff', 1);
    drawPixelLine(ctx, 412, 402, 434, 424, '#ffffff', 1);
    drawPixelLine(ctx, 310, 594, 344, 578, '#ffffff', 1);
    drawPixelLine(ctx, 566, 596, 542, 578, '#ffffff', 1);
    ctx.restore();
  }

  // Gentle animated water surface caustic shimmer (leaving clear contrast for koi!)
  const shimmerShift = Math.round(Math.sin(timeMs / 750) * 14);
  ctx.save();
  ctx.globalAlpha = 0.42;
  for (let i = 0; i < 16; i++) {
    const wx = 172 + (((i * 113 + shimmerShift) % 580) + 580) % 580;
    const wy = 446 + (i % 5) * 22;
    const ww = 28 + (i % 3) * 14;
    rect(ctx, wx, wy, ww, 2, '#bae6fd');
    rect(ctx, wx + 6, wy + 2, Math.round(ww * 0.5), 1, '#e0f2fe');
  }
  ctx.restore();

  // Floating seasonal accents on pond surface: Spring sakura petals | Autumn maple/ginkgo leaves!
  if (season === 'spring') {
    for (let i = 0; i < 18; i++) {
      const px0 = 150 + (((i * 67 + Math.round(Math.sin(timeMs / 1800 + i) * 10)) % 680) + 680) % 680;
      const py0 = 424 + Math.floor(hash2d(i, 211) * 148);
      rect(ctx, px0, py0, 4, 2, i % 2 === 0 ? '#f9a8d4' : '#fbcfe8');
      px(ctx, px0 + 1, py0, '#ffffff');
    }
  } else if (season === 'autumn') {
    const pondLeafCols: [string, string][] = [
      ['#dc2626', '#f87171'],
      ['#ea580c', '#fdba74'],
      ['#eab308', '#fef08a'],
    ];
    for (let i = 0; i < 22; i++) {
      const lx = 148 + (((i * 71 + Math.round(Math.sin(timeMs / 2100 + i * 1.4) * 12)) % 670) + 670) % 670;
      const ly = 422 + Math.floor(hash2d(i, 215) * 150);
      const [lc, lhi] = pondLeafCols[i % pondLeafCols.length];
      drawFallenLeaf(ctx, lx, ly, lc, lhi, i);
    }
  }

  // Sculpted mossy river-granite perimeter stone ring (cached on offscreen canvas for zero per-frame lag!)
  const pondSkyMode: 'day' | 'sunset' | 'night' =
    pal.ambA >= 0.15 ? 'night' : pal.ambA >= 0.06 ? 'sunset' : 'day';
  const rimCacheKey = `pond-rim-${pondSkyMode}-${season}`;
  const paintPondStoneRim = (rc: CanvasRenderingContext2D) => {
    const stoneHues =
      season === 'winter'
        ? ['#8c99a8', '#788696', '#9ba8b8', '#6b798a', '#8591a0']
        : ['#8c857d', '#78716c', '#9a9186', '#6e6a66', '#a3988c'];

    // North bank staggered mossy river-granite boulders (x=96..956, y=370..404)
    let bx = 92;
    let bIdx = 0;
    while (bx < 944) {
      const h1 = hash2d(bx, 112);
      const h2 = hash2d(bx, 113);
      const bw = 28 + Math.round(h1 * 22);
      const bh = 20 + Math.round(h2 * 10);
      const by = 374 + Math.round((hash2d(bx, 114) - 0.5) * 7);
      const hue = stoneHues[bIdx % stoneHues.length];
      drawGraniteBoulder(rc, bx, by, bw, bh, hue, h2 > 0.36, true, 300 + bIdx * 7, season, pondSkyMode);
      // Nestled smaller gap cobble tucked into the joint beside boulder
      if (bIdx % 2 === 0 && bx + bw < 940) {
        drawGraniteBoulder(
          rc,
          bx + bw - 8,
          by + bh - 12,
          16 + Math.round(h1 * 6),
          12 + Math.round(h2 * 4),
          stoneHues[(bIdx + 2) % stoneHues.length],
          false,
          true,
          500 + bIdx * 5,
          season,
          pondSkyMode
        );
      }
      bx += Math.round(bw * 0.78);
      bIdx++;
    }

    // West bank river-granite boulders (x=60..104, y=396..592)
    let wy = 398;
    let wIdx = 0;
    while (wy < 590) {
      const h1 = hash2d(wy, 121);
      const h2 = hash2d(wy, 122);
      const bw = 26 + Math.round(h1 * 14);
      const bh = 22 + Math.round(h2 * 10);
      const wx = 66 + Math.round((hash2d(wy, 123) - 0.5) * 8);
      drawGraniteBoulder(
        rc,
        wx,
        wy,
        bw,
        bh,
        stoneHues[(wIdx + 1) % stoneHues.length],
        h1 > 0.35,
        true,
        600 + wIdx * 9,
        season,
        pondSkyMode
      );
      wy += Math.round(bh * 0.76);
      wIdx++;
    }

    // East bank boulders above & below pier entrance (x=946..988, skipping pier y=482..546)
    for (const [ey, ew, eh, eseed] of [
      [396, 30, 24, 701],
      [416, 32, 26, 709],
      [438, 28, 24, 717],
      [458, 30, 24, 725],
      [544, 30, 24, 733],
      [564, 32, 24, 741],
      [584, 28, 24, 749],
    ] as const) {
      drawGraniteBoulder(
        rc,
        952 + Math.round((hash2d(ey, 129) - 0.5) * 6),
        ey,
        ew,
        eh,
        stoneHues[eseed % stoneHues.length],
        eseed % 2 === 1,
        true,
        eseed,
        season,
        pondSkyMode
      );
    }

    // South foreground bank staggered river-granite boulders (x=88..958, y=588..624)
    let sx = 88;
    let sIdx = 0;
    while (sx < 952) {
      const h1 = hash2d(sx, 135);
      const h2 = hash2d(sx, 136);
      const bw = 30 + Math.round(h1 * 22);
      const bh = 21 + Math.round(h2 * 10);
      const sy = 594 + Math.round((hash2d(sx, 137) - 0.5) * 6);
      const hue = stoneHues[(sIdx + 3) % stoneHues.length];
      drawGraniteBoulder(rc, sx, sy, bw, bh, hue, h1 > 0.42, true, 800 + sIdx * 7, season, pondSkyMode);
      // Tucked foreground seam cobble
      if (sIdx % 2 === 1 && sx + bw < 944) {
        drawGraniteBoulder(
          rc,
          sx + bw - 9,
          sy + 7,
          17 + Math.round(h2 * 6),
          13 + Math.round(h1 * 4),
          stoneHues[(sIdx + 1) % stoneHues.length],
          false,
          false,
          920 + sIdx * 5,
          season,
          pondSkyMode
        );
      }
      sx += Math.round(bw * 0.78);
      sIdx++;
    }
  };

  if (typeof document !== 'undefined') {
    let cachedRim = pondRimCache.get(rimCacheKey);
    if (!cachedRim) {
      cachedRim = document.createElement('canvas');
      cachedRim.width = HIRES_W;
      cachedRim.height = HIRES_H;
      const rctx = cachedRim.getContext('2d');
      if (rctx) {
        rctx.imageSmoothingEnabled = false;
        paintPondStoneRim(rctx);
      }
      if (pondRimCache.size >= 16) {
        const firstKey = pondRimCache.keys().next().value;
        if (firstKey !== undefined) pondRimCache.delete(firstKey);
      }
      pondRimCache.set(rimCacheKey, cachedRim);
    }
    ctx.drawImage(cachedRim, 0, 0);
  } else {
    paintPondStoneRim(ctx);
  }

  // Crisp animated shoreline white water-foam glints hugging the inner granite bank rocks
  if (season !== 'winter') {
    const foamPulse = Math.sin(timeMs * 0.0032);
    ctx.save();
    ctx.globalAlpha = 0.62 + 0.22 * foamPulse;
    for (let fx = 114; fx < 938; fx += 34) {
      const shift = Math.round(Math.sin(timeMs * 0.0024 + fx * 0.05) * 2);
      const len = 10 + (fx % 12);
      rect(ctx, fx + shift, 399 + (fx % 3), len, 1, '#f0fdfa');
      rect(ctx, fx + 3 + shift, 401 + (fx % 2), Math.max(4, len - 5), 1, '#bae6fd');
      rect(ctx, fx - shift, 597 - (fx % 3), len, 1, '#f0fdfa');
      rect(ctx, fx + 2 - shift, 595 - (fx % 2), Math.max(4, len - 5), 1, '#99f6e4');
    }
    for (let fy = 418; fy < 580; fy += 32) {
      const shift = Math.round(Math.cos(timeMs * 0.0026 + fy * 0.06) * 1.5);
      rect(ctx, 92 + shift, fy, 2, 9, '#f0fdfa');
      if (fy < 476 || fy > 548) {
        rect(ctx, 954 - shift, fy, 2, 8, '#f0fdfa');
      }
    }
    ctx.restore();
  }

  // Lush waterside ferns, wild iris tufts & seasonal wildflowers flanking the granite pond bank
  if (season !== 'winter') {
    const watersidePoints: ReadonlyArray<readonly [number, number]> = [
      [154, 378], [286, 376], [438, 375], [596, 376], [768, 377], [898, 378],
      [148, 622], [312, 624], [496, 625], [682, 624], [858, 622],
      [1024, 488], [1042, 548], [1018, 596],
    ];
    for (let i = 0; i < watersidePoints.length; i++) {
      const [wx, wy] = watersidePoints[i];
      drawIsoFernTuft(ctx, wx, wy, 510 + i, pondSkyMode);
      // Wild waterside iris tuft (slender sword leaves + violet-indigo iris blossom)
      if (i % 2 === 0) {
        const ix = wx + 13;
        const iy = wy + 1;
        rect(ctx, ix - 2, iy - 9, 1, 10, '#166534');
        rect(ctx, ix, iy - 11, 2, 12, '#228b22');
        rect(ctx, ix + 3, iy - 8, 1, 9, '#15803d');
        rect(ctx, ix - 1, iy - 14, 4, 4, '#818cf8');
        rect(ctx, ix, iy - 15, 2, 2, '#c084fc');
        px(ctx, ix, iy - 13, '#fef08a');
      } else {
        drawIsoWildflowerClump(
          ctx,
          wx + 12,
          wy + 2,
          season === 'autumn' ? '#f59e0b' : '#f472b6',
          '#fef08a',
          530 + i
        );
      }
    }
  }

  // Swaying seasonal reeds & cattails clustered at pond corners
  const reedClusters = [
    { x: 112, y: 422, count: 6 },
    { x: 108, y: 598, count: 7 },
    { x: 924, y: 416, count: 6 },
    { x: 940, y: 598, count: 5 },
  ];
  const reedCols = {
    spring: ['#22c55e', '#4ade80', '#86efac'],
    summer: ['#15803d', '#22c55e', '#4ade80'],
    autumn: ['#92400e', '#b45309', '#d97706'],
    winter: ['#64748b', '#94a3b8', '#ffffff'],
  }[season];

  for (const rc of reedClusters) {
    for (let i = 0; i < rc.count; i++) {
      const rx = rc.x + i * 8 - rc.count * 3;
      const rh = (season === 'winter' ? 22 : 30) + Math.floor(hash2d(rx, rc.y) * 22);
      const sway = Math.round(Math.sin(timeMs / 820 + i * 0.9 + rc.x) * (season === 'winter' ? 1 : 2.5));
      drawPixelLine(ctx, rx, rc.y, rx + sway, rc.y - rh, i % 2 === 0 ? reedCols[0] : reedCols[1], 2);
      if (i % 2 === 1) {
        const cx0 = rx + Math.round(sway * 0.85);
        const cy0 = rc.y - rh + 4;
        if (season === 'winter') {
          // Frosted snow-tipped winter reed plume
          rect(ctx, cx0 - 2, cy0 - 1, 5, 6, '#dbeafe');
          rect(ctx, cx0 - 1, cy0 - 2, 3, 4, '#ffffff');
        } else {
          rect(ctx, cx0 - 2, cy0, 5, 13, '#451a03');
          rect(ctx, cx0 - 1, cy0 + 1, 3, 11, '#78350f');
          rect(ctx, cx0 - 1, cy0 + 2, 1, 8, '#b45309');
          rect(ctx, cx0, cy0 - 5, 1, 6, reedCols[2]);
        }
      }
    }
  }

  // =========================================================================
  //  2. SEASONAL LILY PADS, LOTUS / BUDS / ICE FLOES & PIXEL FROG
  // =========================================================================
  if (season === 'winter') {
    // Winter: Two floating crystalline pixel ice floes bobbing gently near pond margins!
    const bob1 = Math.round(Math.sin(timeMs / 900) * 1.5);
    const bob2 = Math.round(Math.cos(timeMs / 1050) * 1.5);
    for (const [ix, iy, irx, iry] of [
      [212, 506 + bob1, 22, 11],
      [798, 536 + bob2, 20, 10],
    ]) {
      fillPixelEllipse(ctx, ix, iy + 2, irx + 1, iry + 1, '#0c4a6e');
      fillPixelEllipse(ctx, ix, iy, irx, iry, '#bae6fd');
      fillPixelEllipse(ctx, ix - 2, iy - 1, irx - 3, iry - 2, '#e0f2fe');
      fillPixelEllipse(ctx, ix - 4, iy - 2, Math.max(4, irx - 8), Math.max(2, iry - 4), '#ffffff');
    }
  } else {
    // Left lily pad cluster (x=176..244, y=486..522)
    drawNotchedLilyPad(ctx, 206, 504, 24, 13, true, season);
    drawNotchedLilyPad(ctx, 232, 514, 13, 8, false, season);
    const lx = 204;
    const ly = 496;
    if (season === 'summer') {
      // Full vibrant blooming multi-petal pink-and-white lotus
      fillPixelEllipse(ctx, lx, ly + 2, 12, 6, '#831843');
      fillPixelEllipse(ctx, lx - 7, ly + 1, 5, 4, '#ec4899');
      fillPixelEllipse(ctx, lx + 7, ly + 1, 5, 4, '#ec4899');
      fillPixelEllipse(ctx, lx, ly + 3, 7, 4, '#f472b6');
      fillPixelEllipse(ctx, lx - 4, ly - 2, 4, 5, '#f9a8d4');
      fillPixelEllipse(ctx, lx + 4, ly - 2, 4, 5, '#f9a8d4');
      fillPixelEllipse(ctx, lx, ly - 4, 4, 6, '#fce7f3');
      px(ctx, lx, ly - 8, '#ffffff');
      rect(ctx, lx - 2, ly - 2, 4, 3, '#facc15');
      px(ctx, lx - 1, ly - 2, '#fef9c3');
    } else if (season === 'spring') {
      // Spring: Tender small closed/half-open pink lotus bud
      fillPixelEllipse(ctx, lx, ly + 1, 6, 4, '#9d174d');
      fillPixelEllipse(ctx, lx - 2, ly - 1, 4, 5, '#f472b6');
      fillPixelEllipse(ctx, lx + 2, ly - 1, 4, 5, '#f9a8d4');
      fillPixelEllipse(ctx, lx, ly - 3, 3, 4, '#fce7f3');
      px(ctx, lx, ly - 6, '#ffffff');
    } else {
      // Autumn: Warm bronze dried lotus seed pod & fallen crimson leaf on pad
      rect(ctx, lx - 1, ly - 4, 2, 7, '#78350f');
      fillPixelEllipse(ctx, lx, ly - 5, 5, 3, '#92400e');
      rect(ctx, lx - 3, ly - 6, 6, 2, '#d97706');
      drawFallenLeaf(ctx, lx + 12, ly + 5, '#dc2626', '#f87171', 3);
    }

    // Right lily pad (animated emerald frogs are owned exclusively by sceneHiResDetails.ts)
    drawNotchedLilyPad(ctx, 804, 536, 23, 13, false, season);

    // Additional blooming pink lotus clusters gently bobbing along the tranquil pond margins
    drawIsoLotusCluster(ctx, 274, 456, timeMs, 11, season !== 'autumn');
    drawIsoLotusCluster(ctx, 632, 444, timeMs, 23, season !== 'autumn');
    drawIsoLotusCluster(ctx, 488, 560, timeMs, 37, true);
  }

  // =========================================================================
  //  3. WEATHERED WOODGRAIN FISHING PIER & HANGING IRON LANTERN (x=688..984)
  // =========================================================================
  // Water shadow beneath pier
  ctx.save();
  ctx.globalAlpha = 0.34;
  rect(ctx, 688, 540, 296, 14, '#082f49');
  ctx.restore();

  // Submerged timber pilings with waterline moss & ripples
  for (const pilX of [698, 774, 856, 944]) {
    drawWoodPlanks(ctx, pilX, 538, 16, 42, '#5e361a', '#23140e', true, 7, pilX);
    // Wet algae/moss waterline collar
    rect(ctx, pilX + 2, 566, 12, 8, '#1e4d30');
    rect(ctx, pilX + 3, 568, 6, 3, '#3f8a4e');
    // Animated waterline ripple rings
    const rPulse = Math.round(Math.sin(timeMs / 520 + pilX) * 2);
    rect(ctx, pilX - 4 - rPulse, 578, 24 + rPulse * 2, 2, '#bae6fd');
  }

  // Horizontal structural stringer beam under planks + soaked dark waterline fascia shading
  drawBevelPanel(ctx, 690, 536, 294, 10, '#593318', '#23140e', 2);
  rect(ctx, 692, 541, 290, 4, '#382012'); // water-soaked lower fascia timber
  rect(ctx, 692, 544, 290, 2, '#1f362d'); // damp mossy water-lap sheen

  // 3 Weathered Timber Mooring Bollards along back pier edge linked by crisp pixel rope catenaries
  const bollardXs = [722, 824, 926];
  // Crisp hanging hemp rope catenaries draping between bollards
  for (let bi = 0; bi < bollardXs.length - 1; bi++) {
    const x0 = bollardXs[bi] + 6;
    const x1 = bollardXs[bi + 1] + 6;
    const span = x1 - x0;
    for (let sx = 0; sx <= span; sx += 2) {
      const u = sx / span;
      const sag = Math.round(Math.sin(u * Math.PI) * 10);
      const rx = x0 + sx;
      const ry = 476 + sag;
      rect(ctx, rx, ry - 1, 2, 4, '#2b1608'); // dark rope outline
      rect(ctx, rx, ry, 2, 2, '#c99755'); // twisted hemp rope body
      if (sx % 4 === 0) px(ctx, rx, ry, '#f3d49c'); // rope strand catchlight
    }
  }
  for (const bx of bollardXs) {
    // Grounded bollard shadow on back pier curb
    ctx.save();
    ctx.globalAlpha = 0.28;
    rect(ctx, bx - 1, 488, 16, 4, '#1a0c06');
    ctx.restore();
    // Weathered timber bollard post
    drawBevelPanel(ctx, bx, 468, 12, 24, '#6e4021', '#23140e', 2);
    rect(ctx, bx + 2, 470, 3, 20, '#9a6338');
    // Wrought-iron mooring ring collar & weathered cap
    rect(ctx, bx - 1, 474, 14, 3, '#27272a');
    rect(ctx, bx + 1, 474, 5, 1, '#71717a');
    drawBevelPanel(ctx, bx - 1, 465, 14, 5, '#854e27', '#23140e', 1);
    if (season === 'winter') {
      rect(ctx, bx, 463, 12, 3, '#dbeafe');
      rect(ctx, bx + 2, 462, 8, 2, '#ffffff');
    }
  }

  // Weathered timber pier deck planks (x=688..984, y=488..540)
  drawWoodPlanks(ctx, 688, 488, 296, 52, '#9a6338', '#23140e', true, 16, 808);
  // Crisp deck side curb & soaked dark lower lip
  rect(ctx, 690, 488, 292, 4, '#b87d4b');
  rect(ctx, 690, 534, 292, 4, '#5e351a');
  rect(ctx, 690, 537, 292, 2, '#2d180c');

  // 2-Plank Beveled Transition Ramp stepping from right end of pier cleanly into the meadow bank (x=982..1012, y=492..540)
  ctx.save();
  ctx.globalAlpha = 0.26;
  rect(ctx, 984, 539, 30, 5, season === 'winter' ? '#3b5978' : '#0b1f14');
  ctx.restore();
  // Ramp plank 1 (upper bevel anchored at pier edge)
  drawBevelPanel(ctx, 982, 492, 15, 48, '#8f5a30', '#23140e', 2);
  rect(ctx, 984, 494, 4, 44, '#b87d4b');
  rect(ctx, 985, 498, 2, 2, '#3b1d0c');
  rect(ctx, 985, 532, 2, 2, '#3b1d0c');
  // Ramp plank 2 (lower bevel grounded into meadow edge)
  drawBevelPanel(ctx, 996, 495, 14, 44, '#7c4b27', '#23140e', 2);
  rect(ctx, 998, 497, 3, 40, '#a66d3c');
  rect(ctx, 999, 501, 2, 2, '#3b1d0c');
  rect(ctx, 999, 531, 2, 2, '#3b1d0c');
  // Side wooden ramp cheek rails & meadow grass / snow edge overlap
  rect(ctx, 982, 491, 28, 3, '#593318');
  rect(ctx, 982, 538, 28, 3, '#4a2815');
  if (season === 'winter') {
    rect(ctx, 998, 494, 12, 5, '#dbeafe');
    rect(ctx, 1000, 493, 9, 2, '#ffffff');
  } else {
    for (let gy = 496; gy <= 534; gy += 9) {
      rect(ctx, 1008, gy, 4, 4, season === 'autumn' ? '#a16207' : '#3f7d3a');
      px(ctx, 1010, gy, season === 'autumn' ? '#eab308' : '#84cc58');
    }
  }
  if (season === 'winter') {
    // Snow-dusted wooden pier curbs & hanging icicles beneath stringer beam
    drawSnowBlanketStrip(ctx, 690, 486, 290, 6, 690);
    drawIcicleFringe(ctx, 696, 972, 545, 22, 696);
    for (const [sx, sy, rw] of [
      [718, 496, 16],
      [812, 524, 20],
      [930, 526, 18],
    ]) {
      fillPixelEllipse(ctx, sx, sy, rw, 4, '#dbeafe');
      fillPixelEllipse(ctx, sx - 2, sy - 1, rw - 4, 2, '#ffffff');
    }
  } else if (season === 'autumn') {
    for (const [lx, ly] of [
      [726, 498],
      [822, 522],
      [868, 502],
      [948, 524],
    ]) {
      drawFallenLeaf(ctx, lx, ly, lx % 2 === 0 ? '#dc2626' : '#eab308', '#fef08a', lx);
    }
  }

  // Cast-iron mooring cleat & coiled hemp rope (x=742..770, y=516..534)
  fillPixelEllipse(ctx, 756, 524, 12, 7, '#78350f');
  fillPixelEllipse(ctx, 756, 523, 10, 5, '#d4a359');
  fillPixelEllipse(ctx, 756, 523, 6, 3, '#9a6338');
  fillPixelEllipse(ctx, 756, 522, 3, 2, '#fde68a');
  rect(ctx, 742, 502, 16, 4, '#27272a');
  rect(ctx, 747, 500, 6, 8, '#3f3f46');

  // Wooden tackle box & leaning bamboo fishing pole on far right of pier
  drawBevelPanel(ctx, 892, 474, 42, 26, '#3f6212', '#1a2e05', 2);
  rect(ctx, 894, 484, 38, 2, '#1a2e05');
  rect(ctx, 904, 482, 6, 5, '#eab308');
  rect(ctx, 916, 482, 6, 5, '#eab308');
  rect(ctx, 906, 469, 14, 5, '#78350f');
  // Segmented bamboo fishing pole leaning upward
  drawPixelLine(ctx, 936, 498, 974, 428, '#ca8a04', 3);
  for (let s = 1; s <= 4; s++) {
    const bx = Math.round(936 + s * 8);
    const by = Math.round(498 - s * 15);
    rect(ctx, bx - 1, by - 1, 3, 3, '#713f12');
  }

  // Tall pier lantern post & ornate hanging iron lantern (x=692..724, y=382..424)
  drawWoodPlanks(ctx, 702, 412, 12, 82, '#5e351a', '#23140e', true, 6, 702);
  // Decorative wrought-iron support bracket
  rect(ctx, 696, 386, 26, 4, '#18181b');
  rect(ctx, 706, 386, 4, 28, '#27272a');
  drawPixelLine(ctx, 706, 404, 698, 390, '#27272a', 2);

  // Warm layered lantern halo & lively water shimmer reflection
  const lPulse = 0.27 + Math.sin(timeMs / 460) * 0.05 + Math.sin(timeMs / 190) * 0.02;
  drawPixelGlow(ctx, 708, 406, 48, '#fde047', lPulse);
  ctx.save();
  ctx.globalAlpha = 0.32;
  for (let r = 0; r < 5; r++) {
    const rw = 26 - r * 3 + Math.round(Math.sin(timeMs / 360 + r * 1.3) * 3);
    const rxShift = Math.round(Math.sin(timeMs / 500 + r) * 3);
    rect(ctx, 708 - Math.round(rw / 2) + rxShift, 548 + r * 7, rw, 2, r === 0 ? '#fef9c3' : '#fde047');
  }
  ctx.restore();

  // Ornate wrought-iron lantern housing
  rect(ctx, 704, 380, 8, 5, '#3f3f46'); // spire finial
  drawBevelPanel(ctx, 694, 385, 28, 7, '#27272a', '#09090b', 2);
  drawBevelPanel(ctx, 696, 392, 24, 24, '#f59e0b', '#18181b', 2);
  rect(ctx, 700, 395, 16, 18, '#fde047');
  rect(ctx, 703, 398, 10, 12, '#fef9c3');
  const pierFlameH = Math.sin(timeMs / 220) > 0 ? 7 : 6;
  rect(ctx, 706, 400 + (7 - pierFlameH), 4, pierFlameH, '#ffffff');
  // Crisp iron mullions & ornate base
  rect(ctx, 707, 392, 2, 24, '#27272a');
  rect(ctx, 696, 403, 24, 2, '#27272a');
  drawBevelPanel(ctx, 695, 416, 26, 6, '#27272a', '#09090b', 2);
  // Tiny warm light motes orbiting the pier lantern
  for (let m = 0; m < 3; m++) {
    const ang = timeMs / 820 + (m * Math.PI * 2) / 3;
    const mx = Math.round(708 + Math.cos(ang) * (18 + (m % 2) * 4));
    const my = Math.round(405 + Math.sin(ang * 1.4) * 11);
    rect(ctx, mx, my, 2, 2, m === 1 ? '#ffffff' : '#fef08a');
  }
  if (season === 'winter') {
    // Crisp snow cap & tiny hanging icicles on pier lamppost lantern roof + tackle box!
    drawSnowBlanketStrip(ctx, 694, 381, 28, 6, 708);
    drawIcicleFringe(ctx, 696, 718, 392, 8, 709);
    drawSnowBlanketStrip(ctx, 892, 471, 42, 5, 892);
  }

  // =========================================================================
  //  4. FISHING LINE & BOBBING RED-AND-WHITE BOBBER (when fishing === true)
  // =========================================================================
  if (fishing) {
    const bobY = Math.round(Math.sin(timeMs / 180) * 5);
    const bx = 588;
    const by = 496 + bobY;

    // Delicate taut fishing line arc from pier edge to bobber
    drawPixelLine(ctx, 708, 466, 646, 476, '#e2e8f0', 1);
    drawPixelLine(ctx, 646, 476, bx, by - 8, '#cbd5e1', 1);

    // Animated expanding concentric pixel water ripples
    const r1 = 10 + Math.round(((timeMs / 36) % 24));
    const r2 = 10 + Math.round((((timeMs / 36) + 12) % 24));
    ctx.save();
    for (const rad of [r1, r2]) {
      const alpha = Math.max(0, 1 - (rad - 10) / 24) * 0.65;
      ctx.globalAlpha = alpha;
      const rx = rad;
      const ry = Math.max(3, Math.round(rad * 0.42));
      for (let a = 0; a < 24; a++) {
        const ang = (a / 24) * Math.PI * 2;
        rect(
          ctx,
          Math.round(bx + Math.cos(ang) * rx),
          Math.round(by + 4 + Math.sin(ang) * ry),
          2,
          1,
          '#e0f2fe'
        );
      }
    }
    ctx.restore();

    // Crisp red-and-white spherical pixel bobber
    rect(ctx, bx - 1, by - 11, 2, 5, '#fef08a');
    fillPixelEllipse(ctx, bx, by, 8, 8, '#23140e');
    fillPixelEllipse(ctx, bx, by - 1, 6, 5, '#ef4444');
    rect(ctx, bx - 6, by + 1, 12, 5, '#ffffff');
    rect(ctx, bx - 4, by + 5, 8, 2, '#cbd5e1');
    rect(ctx, bx - 3, by - 4, 3, 2, '#fecaca');
    px(ctx, bx - 2, by - 4, '#ffffff');
  }

  // =========================================================================
  //  5. BAMBOO GROVE BEHIND LEFT WILLOW & ORGANIC MULTI-LAYERED WEEPING WILLOW
  // =========================================================================
  drawIsoBambooGrove(ctx, 36, 434, 6, 118, timeMs, 41, pondSkyMode);
  drawIsoBambooGrove(ctx, 68, 424, 4, 92, timeMs, 57, pondSkyMode);
  drawIsoCastShadow(ctx, 98, 444, 58, 14, 0.24);
  drawHiResWeepingWillow(ctx, 84, 438, timeMs, season);

  endHiRes(ctx);
}

// ============================================================================
//  5. HI-RES STATION SCENE (Trackbed, Steam Train, Platform, Pavilion, Vending)
// ============================================================================

function drawSpokedWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  rimCol: string,
  angle: number
): void {
  fillPixelEllipse(ctx, cx, cy, r + 2, r + 2, '#09090b');
  fillPixelEllipse(ctx, cx, cy, r, r, '#71717a');
  fillPixelEllipse(ctx, cx, cy, r - 2, r - 2, rimCol);
  fillPixelEllipse(ctx, cx, cy, r - 5, r - 5, '#18181b');
  for (let s = 0; s < 4; s++) {
    const a = angle + (s * Math.PI) / 4;
    const dx = Math.round(Math.cos(a) * (r - 3));
    const dy = Math.round(Math.sin(a) * (r - 3));
    drawPixelLine(ctx, cx - dx, cy - dy, cx + dx, cy + dy, '#e4e4e7', 2);
  }
  fillPixelEllipse(ctx, cx, cy, 4, 4, '#d4d4d8');
  rect(ctx, cx - 1, cy - 1, 2, 2, '#18181b');
}

export function drawHiResStationScene(
  ctx: CanvasRenderingContext2D,
  pal: OutdoorHiResPalette,
  trainProgress: number | null,
  timeMs: number,
  season: TownSeason = 'spring',
  skyMode: 'day' | 'sunset' | 'night' = 'day',
  trainDocked = false
): void {
  const trainCleared = isRailwayUnlocked();
  const equippedSkin = getEquippedTrainSkin();
  const isK404Visual = trainCleared
    ? equippedSkin === 'k404_express'
    : skyMode === 'night';
  const isEerieK404 = !trainCleared && skyMode === 'night';
  beginHiRes(ctx);

  // =========================================================================
  //  0. FLANKING SEASONAL FOREST WOODLAND TREES (Behind Railway Trackbed)
  // =========================================================================
  drawSeasonalWoodlandTree(ctx, 64, 446, 1.08, season, timeMs, 30);
  drawSeasonalWoodlandTree(ctx, 136, 444, 0.82, season, timeMs, 31);
  drawSeasonalWoodlandTree(ctx, 1046, 446, 0.92, season, timeMs, 32);
  drawSeasonalWoodlandTree(ctx, 1142, 446, 1.12, season, timeMs, 33);
  drawSeasonalWoodlandTree(ctx, 1226, 444, 0.86, season, timeMs, 34);

  // =========================================================================
  //  1. DETAILED RAILWAY TRACKBED (y=446..498)
  // =========================================================================
  rect(ctx, 0, 446, HIRES_W, 52, '#44403c');
  rect(ctx, 0, 449, HIRES_W, 46, '#6b655e');
  rect(ctx, 0, 453, HIRES_W, 38, '#78716c');

  // Crushed grey-brown granite gravel ballast texture
  for (let i = 0; i < 360; i++) {
    const gx = Math.floor(hash2d(i, 911) * HIRES_W);
    const gy = 448 + Math.floor(hash2d(i, 912) * 46);
    const n = hash2d(i, 913);
    const col =
      season === 'winter' && n > 0.65
        ? '#e2eef8'
        : n > 0.72
        ? '#a8a29e'
        : n > 0.4
        ? '#57534e'
        : '#3f3a36';
    rect(ctx, gx, gy, n > 0.6 ? 3 : 2, 2, col);
  }

  // Weathered woodgrain railway sleepers with iron tie-plates
  for (let tx = 4; tx < HIRES_W; tx += 28) {
    drawBevelPanel(ctx, tx, 450, 14, 42, '#5c3a21', '#23140e', 2);
    rect(ctx, tx + 4, 454, 1, 34, '#3d2412');
    rect(ctx, tx + 9, 454, 1, 34, '#784c2b');
    // Iron tie-plates & rail spikes
    rect(ctx, tx + 2, 456, 10, 8, '#27272a');
    rect(ctx, tx + 2, 476, 10, 8, '#27272a');
    px(ctx, tx + 4, 458, '#a1a1aa');
    px(ctx, tx + 9, 478, '#a1a1aa');
    // Winter: Snowdrifts settled between & edging railway ties!
    if (season === 'winter') {
      fillPixelEllipse(ctx, tx + 20, 469, 7, 5, '#dbeafe');
      fillPixelEllipse(ctx, tx + 19, 468, 5, 3, '#ffffff');
      rect(ctx, tx + 2, 449, 10, 4, '#ffffff');
      rect(ctx, tx + 2, 488, 10, 4, '#dbeafe');
    }
  }

  // Seasonal ballast scatter: Spring sakura petals | Autumn maple leaves | Winter ballast snow edges
  if (season === 'spring') {
    for (let i = 0; i < 28; i++) {
      const px0 = Math.floor(hash2d(i, 921) * HIRES_W);
      const py0 = 450 + Math.floor(hash2d(i, 922) * 42);
      rect(ctx, px0, py0, 3, 2, i % 2 === 0 ? '#f9a8d4' : '#fbcfe8');
    }
  } else if (season === 'autumn') {
    for (let i = 0; i < 42; i++) {
      const lx = Math.floor(hash2d(i, 921) * HIRES_W);
      const ly = 450 + Math.floor(hash2d(i, 922) * 42);
      drawFallenLeaf(ctx, lx, ly, i % 3 === 0 ? '#dc2626' : i % 3 === 1 ? '#ea580c' : '#eab308', '#fef08a', i);
    }
  } else if (season === 'winter') {
    for (let sx = 12; sx < HIRES_W; sx += 28) {
      fillPixelEllipse(ctx, sx, 447, 16, 4, '#ffffff');
      fillPixelEllipse(ctx, sx + 8, 496, 15, 4, '#dbeafe');
    }
  }

  // Gleaming dual steel rails with specular highlight
  for (const ry of [457, 477]) {
    rect(ctx, 0, ry + 4, HIRES_W, 2, '#18181b');
    rect(ctx, 0, ry, HIRES_W, 5, '#64748b');
    rect(ctx, 0, ry, HIRES_W, 2, '#e2e8f0');
    rect(ctx, 0, ry, HIRES_W, 1, '#ffffff');
  }

  // =========================================================================
  //  2. VINTAGE RAILWAY SEMAPHORE SIGNAL POST (x=180..216, y=320..448)
  // =========================================================================
  drawBevelPanel(ctx, 184, 434, 28, 16, '#94a3b8', '#334155', 2);
  // White & dark-iron lattice signal mast
  drawBevelPanel(ctx, 194, 326, 10, 110, '#e2e8f0', '#1e293b', 2);
  for (let ly = 338; ly < 430; ly += 10) {
    rect(ctx, 190, ly, 4, 2, '#334155');
  }
  // Finial cap
  rect(ctx, 196, 318, 6, 8, '#334155');
  px(ctx, 198, 316, '#facc15');
  // Pivoted red-and-white striped semaphore blade arm
  const signalClear = trainProgress === null || trainDocked;
  ctx.save();
  ctx.translate(200, 342);
  ctx.rotate(trainDocked ? -0.22 : signalClear ? -0.45 : 0);
  drawBevelPanel(ctx, -6, -6, 40, 12, '#dc2626', '#450a0a', 2);
  rect(ctx, 16, -4, 8, 8, '#ffffff');
  ctx.restore();
  // Signal lamp glowing green (clear/docked boarding) or warm amber (train moving)
  const lampCol = trainDocked ? (isK404Visual ? '#a855f7' : '#22c55e') : signalClear ? '#22c55e' : '#f59e0b';
  const lampCore = trainDocked ? (isK404Visual ? '#f5d0fe' : '#bbf7d0') : signalClear ? '#bbf7d0' : '#fef08a';
  drawPixelGlow(ctx, 199, 342, 20, lampCol, 0.34);
  rect(ctx, 193, 336, 12, 12, '#18181b');
  rect(ctx, 195, 338, 8, 8, lampCol);
  rect(ctx, 197, 340, 4, 4, lampCore);

  drawHiResTrainCore(ctx, trainProgress, trainDocked, isK404Visual, isEerieK404, skyMode, timeMs);
  // =========================================================================
  //  4. TEXTURED CONCRETE PLATFORM (x=284..972, y=496..552)
  // =========================================================================
  ctx.save();
  ctx.globalAlpha = 0.28;
  rect(ctx, 282, 548, 694, 10, '#0b1f14');
  ctx.restore();

  drawBevelPanel(ctx, 284, 496, 688, 56, '#b5afa8', '#3f3c38', 2);
  // Concrete slab expansion joints & subtle aggregate speckle
  for (let sx = 340; sx < 960; sx += 56) {
    rect(ctx, sx, 498, 2, 42, '#8c857d');
    rect(ctx, sx + 2, 498, 1, 42, '#d6d1ca');
  }
  for (let i = 0; i < 120; i++) {
    const px0 = 290 + Math.floor(hash2d(i, 701) * 676);
    const py0 = 512 + Math.floor(hash2d(i, 702) * 28);
    rect(ctx, px0, py0, 2, 1, i % 2 === 0 ? '#9c968e' : '#d6d3d1');
  }
  // Vertical shaded platform front edge drop-face
  rect(ctx, 286, 538, 684, 12, '#78716c');
  rect(ctx, 286, 538, 684, 2, '#d6d3d1');
  // Weathered dark-iron rear safety rail framing right open platform edge (x=754..968, y=474..498)
  rect(ctx, 754, 474, 214, 4, '#18181b');
  rect(ctx, 755, 475, 212, 1, '#52525b');
  rect(ctx, 754, 485, 214, 3, '#27272a');
  for (let rx = 758; rx <= 964; rx += 26) {
    rect(ctx, rx, 474, 4, 23, '#18181b');
    rect(ctx, rx + 1, 476, 1, 20, '#52525b');
  }

  // Yellow tactile bumpy safety strip along rail edge (y=500..510)
  rect(ctx, 288, 500, 680, 10, '#eab308');
  rect(ctx, 288, 500, 680, 2, '#fef08a');
  for (let bx = 292; bx < 964; bx += 8) {
    rect(ctx, bx, 503, 4, 2, '#fef9c3');
    rect(ctx, bx, 507, 4, 2, '#ca8a04');
  }

  // 3-Step Concrete-and-Iron-Railing Platform Access Staircase descending cleanly to the country road (x=942..986, y=538..572)
  ctx.save();
  ctx.globalAlpha = 0.28;
  rect(ctx, 940, 569, 50, 6, '#0b1f14');
  ctx.restore();
  // Side concrete stair cheek wall (right flank)
  drawBevelPanel(ctx, 978, 538, 8, 32, '#8c857d', '#3f3c38', 1);
  rect(ctx, 980, 539, 3, 29, '#b5afa8');
  // 3 Distinct beveled concrete steps descending downward
  for (let st = 0; st < 3; st++) {
    const sy = 539 + st * 10;
    const sx = 942 + st * 2;
    const sw = 38 - st * 2;
    // Sunlit concrete tread
    drawBevelPanel(ctx, sx, sy, sw, 5, '#c7c1b9', '#3f3c38', 1);
    rect(ctx, sx + 2, sy + 1, sw - 4, 2, '#e7e5e4');
    // Dark recessed concrete riser
    rect(ctx, sx + 1, sy + 5, sw - 2, 6, '#6b655f');
    rect(ctx, sx + 1, sy + 5, sw - 2, 2, '#44403c'); // tread overhang shadow
    if (season === 'winter') {
      rect(ctx, sx + 2, sy, Math.round(sw * 0.45), 2, '#ffffff');
    }
  }
  // Weathered wrought-iron staircase handrail & vertical balusters on left cheek of steps
  for (const [px0, topY, h] of [
    [940, 514, 28],
    [955, 524, 28],
    [970, 534, 28],
    [984, 542, 28],
  ] as const) {
    rect(ctx, px0, topY, 3, h, '#18181b');
    rect(ctx, px0 + 1, topY + 1, 1, h - 2, '#52525b');
  }
  // Sloped wrought-iron top & mid rails
  drawPixelLine(ctx, 940, 515, 986, 543, '#18181b', 4);
  drawPixelLine(ctx, 940, 514, 986, 542, '#71717a', 1);
  drawPixelLine(ctx, 940, 526, 986, 554, '#27272a', 2);

  // Lush corner fern & wildflower clumps + mossy stones flanking the station platform steps & left edge
  drawIsoCastShadow(ctx, 964, 572, 28, 6, 0.24);
  drawGraniteBoulder(ctx, 994, 554, 18, 12, season === 'winter' ? '#8595a6' : '#7c7670', true, false, 1951, season, skyMode);
  drawGraniteBoulder(ctx, 272, 550, 20, 12, season === 'winter' ? '#8595a6' : '#8a8279', true, false, 1952, season, skyMode);
  if (season !== 'winter') {
    const stFl =
      season === 'autumn'
        ? ['#f59e0b', '#ea580c', '#c084fc']
        : season === 'summer'
        ? ['#facc15', '#fb7185', '#60a5fa']
        : ['#f472b6', '#fde047', '#c084fc'];
    for (const [fx, fy, idx] of [
      [918, 566, 0], [932, 570, 1], [1002, 566, 2], [1024, 560, 3],
      [262, 562, 4], [288, 566, 5],
    ] as const) {
      drawIsoFernTuft(ctx, fx, fy, 610 + idx, skyMode);
      drawIsoWildflowerClump(ctx, fx + 10, fy + 3, stFl[idx % stFl.length], '#fef08a', 620 + idx);
    }
    const stLeafCols =
      season === 'spring'
        ? ['#fbcfe8', '#f9a8d4', '#fff1f2']
        : season === 'autumn'
        ? ['#dc2626', '#ea580c', '#eab308']
        : ['#bef264', '#fef08a', '#fbcfe8'];
    drawIsoFallenLeaves(ctx, 970, 568, 10, 36, stLeafCols, 1961);
    drawIsoFallenLeaves(ctx, 282, 564, 8, 28, stLeafCols, 1962);
  }

  // Two Potted Seasonal Station Shrubs at platform ends
  const shrubPal = {
    spring: { deep: '#1c5429', sh: '#2d7d3c', mid: '#48a84f', lit: '#77d46c', spec: '#b5f09c', out: '#103318' },
    summer: { deep: '#113b22', sh: '#1b5933', mid: '#2c8047', lit: '#4fb063', spec: '#86db8a', out: '#0b2616' },
    autumn: { deep: '#5c1810', sh: '#992b14', mid: '#d95b16', lit: '#f59e0b', spec: '#fde047', out: '#3b0c08' },
    winter: { deep: '#122b33', sh: '#1d404a', mid: '#2b5863', lit: '#407580', spec: '#74a1ab', out: '#0a1c21' },
  }[season];
  for (const px0 of [306, 948]) {
    drawBevelPanel(ctx, px0 - 14, 474, 28, 24, '#b8533d', '#3b150e', 2);
    drawBevelPanel(ctx, px0 - 16, 470, 32, 6, '#d46d55', '#3b150e', 2);
    drawFoliageCluster(
      ctx,
      px0,
      458,
      17,
      16,
      shrubPal.deep,
      shrubPal.sh,
      shrubPal.mid,
      shrubPal.lit,
      shrubPal.spec,
      px0,
      shrubPal.out,
      season === 'autumn' ? 'maple' : 'oak',
      season === 'winter'
    );
    if (season === 'spring') {
      rect(ctx, px0 - 7, 452, 4, 3, '#f9a8d4');
      rect(ctx, px0 + 4, 458, 4, 3, '#fbcfe8');
      rect(ctx, px0 - 1, 447, 3, 3, '#ffffff');
    } else if (season === 'summer') {
      px(ctx, px0 - 5, 454, '#f43f5e');
      px(ctx, px0 + 6, 460, '#f43f5e');
    }
  }

  // Seasonal scatter along concrete platform surface
  if (season === 'spring') {
    for (let i = 0; i < 16; i++) {
      const sx = 310 + Math.floor(hash2d(i, 731) * 630);
      const sy = 514 + Math.floor(hash2d(i, 732) * 20);
      rect(ctx, sx, sy, 3, 2, i % 2 === 0 ? '#f9a8d4' : '#fbcfe8');
    }
  } else if (season === 'autumn') {
    for (let i = 0; i < 24; i++) {
      const lx = 304 + Math.floor(hash2d(i, 731) * 644);
      const ly = 512 + Math.floor(hash2d(i, 732) * 22);
      drawFallenLeaf(ctx, lx, ly, i % 2 === 0 ? '#dc2626' : '#eab308', '#fef08a', i);
    }
  } else if (season === 'winter') {
    for (const [sx, sy, rw] of [
      [330, 522, 22],
      [560, 526, 26],
      [770, 520, 20],
      [924, 524, 18],
    ]) {
      fillPixelEllipse(ctx, sx, sy, rw, 4, '#dbeafe');
      fillPixelEllipse(ctx, sx - 2, sy - 1, rw - 4, 2, '#ffffff');
    }
  }

  drawHiResStationPavilionCore(ctx, pal, skyMode, season, timeMs, trainCleared, isK404Visual, isEerieK404);
  endHiRes(ctx);
}

// ============================================================================
//  6. KOI-DENSITY INTERACTIVE LANDMARK PROPS (Wishing Fountain & Wood Benches)
//  Called in 640×360 logical world coordinates; rendered at native 1280×720
//  4× pixel density via beginHiRes/endHiRes. Strictly ZERO ctx.shadowBlur!
// ============================================================================

export type KoiBenchStyle = 'park' | 'station' | 'dock' | 'onsen';

/**
 * Multi-tier carved marble-stone & golden-trim pixel Wishing Fountain (✨ 星愿喷泉)
 * with animated sparkling aqua streams, concentric basin ripples, and gleaming
 * sunken wishing coins. Anchor (x, y) is the ground-center base in 640×360 coords.
 */
export function drawKoiWishingFountain(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeSec: number
): void {
  beginHiRes(ctx);
  const cx = Math.round(x * 2);
  const by = Math.round(y * 2);

  // 1. Soft stepped ground contact shadow
  ctx.save();
  ctx.globalAlpha = 0.28;
  fillPixelEllipse(ctx, cx, by + 4, 72, 18, '#0f172a');
  ctx.restore();

  // 2. Outer stepped stone plinth & lower sculpted basin masonry wall
  fillPixelEllipse(ctx, cx, by, 68, 18, '#1e293b');
  fillPixelEllipse(ctx, cx, by - 2, 65, 16, '#64748b');
  fillPixelEllipse(ctx, cx, by - 4, 62, 15, '#94a3b8');

  // Vertical curved basin wall body (by - 24 .. by - 4)
  rect(ctx, cx - 64, by - 24, 128, 20, '#1e293b');
  rect(ctx, cx - 62, by - 23, 124, 18, '#78716c');
  rect(ctx, cx - 60, by - 22, 56, 16, '#a8a29e'); // sunlit left masonry
  rect(ctx, cx + 10, by - 22, 50, 16, '#57534e'); // shaded right masonry
  // Sculpted stone panels & golden decorative pilasters around basin wall
  for (let i = -2; i <= 2; i++) {
    const px0 = cx + i * 24;
    rect(ctx, px0 - 3, by - 22, 6, 16, '#44403c');
    rect(ctx, px0 - 2, by - 21, 4, 14, i <= 0 ? '#cbd5e1' : '#94a3b8');
    rect(ctx, px0 - 1, by - 17, 2, 6, '#eab308');
    px(ctx, px0 - 1, by - 17, '#fef08a');
  }
  // Golden base trim band
  rect(ctx, cx - 62, by - 7, 124, 2, '#ca8a04');
  rect(ctx, cx - 54, by - 7, 62, 1, '#fef08a');

  // 3. Upper chamfered marble-stone coping rim & gilded outer lip
  fillPixelEllipse(ctx, cx, by - 22, 66, 18, '#1e293b');
  fillPixelEllipse(ctx, cx, by - 23, 64, 16, '#cbd5e1');
  fillPixelEllipse(ctx, cx - 2, by - 25, 61, 14, '#f1f5f9');
  // Subtle golden trim inlay on rim front edge
  fillPixelEllipse(ctx, cx, by - 23, 59, 14, '#ca8a04');
  fillPixelEllipse(ctx, cx, by - 24, 57, 13, '#fef08a');

  // 4. Shimmering crystal-aqua water pool inside main basin
  fillPixelEllipse(ctx, cx, by - 23, 55, 12, '#0c4a6e');
  fillPixelEllipse(ctx, cx, by - 23, 52, 11, '#0284c7');
  fillPixelEllipse(ctx, cx, by - 24, 46, 9, '#38bdf8');
  fillPixelEllipse(ctx, cx - 6, by - 25, 32, 6, '#7dd3fc');

  // Animated concentric shimmer ripples across basin water
  const rip1 = (timeSec * 0.85) % 1;
  const rip2 = (timeSec * 0.85 + 0.5) % 1;
  for (const rp of [rip1, rip2]) {
    ctx.save();
    ctx.globalAlpha = (1 - rp) * 0.65;
    const rx = Math.round(12 + rp * 38);
    const ry = Math.max(2, Math.round(3 + rp * 7));
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx, by - 23, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Gleaming sunken wishing coins glinting at the bottom of the clear aqua pool!
  const coins: ReadonlyArray<readonly [number, number, number]> = [
    [-34, -22, 0.0],
    [-22, -18, 1.3],
    [-12, -16, 2.7],
    [14, -17, 0.8],
    [28, -20, 2.1],
    [36, -24, 3.6],
    [-4, -15, 4.4],
  ];
  for (const [ox, oy, ph] of coins) {
    const glint = Math.sin(timeSec * 4.2 + ph) > 0.55;
    rect(ctx, cx + ox - 2, by + oy, 4, 2, '#b45309');
    rect(ctx, cx + ox - 1, by + oy, 3, 2, glint ? '#fef9c3' : '#facc15');
    if (glint) {
      px(ctx, cx + ox, by + oy - 1, '#ffffff');
    }
  }

  // 5. Fluted central stone pedestal & gilded collar
  drawBevelPanel(ctx, cx - 12, by - 58, 24, 35, '#94a3b8', '#1e293b', 2);
  rect(ctx, cx - 8, by - 56, 4, 31, '#e2e8f0');
  rect(ctx, cx - 1, by - 56, 2, 31, '#64748b');
  rect(ctx, cx + 5, by - 56, 3, 31, '#475569');
  // Pedestal base ring & mid golden band
  fillPixelEllipse(ctx, cx, by - 25, 16, 5, '#475569');
  fillPixelEllipse(ctx, cx, by - 26, 14, 4, '#cbd5e1');
  rect(ctx, cx - 13, by - 44, 26, 4, '#ca8a04');
  rect(ctx, cx - 11, by - 44, 14, 2, '#fef08a');

  // 6. Mid-tier carved lotus stone bowl + golden rim
  fillPixelEllipse(ctx, cx, by - 56, 32, 10, '#1e293b');
  fillPixelEllipse(ctx, cx, by - 58, 30, 8, '#cbd5e1');
  fillPixelEllipse(ctx, cx - 2, by - 60, 27, 6, '#f8fafc');
  fillPixelEllipse(ctx, cx, by - 59, 25, 6, '#ca8a04');
  fillPixelEllipse(ctx, cx, by - 60, 23, 5, '#0284c7');
  fillPixelEllipse(ctx, cx - 2, by - 61, 18, 4, '#7dd3fc');

  // 7. Upper carved spire & glowing golden wish-star finial
  drawBevelPanel(ctx, cx - 7, by - 82, 14, 22, '#cbd5e1', '#1e293b', 2);
  rect(ctx, cx - 4, by - 80, 3, 18, '#ffffff');
  rect(ctx, cx - 8, by - 72, 16, 3, '#eab308');
  // Star finial soft layered glow (zero shadowBlur!)
  const starPulse = 0.22 + 0.08 * Math.sin(timeSec * 3.4);
  drawPixelGlow(ctx, cx, by - 90, 24, '#fef08a', starPulse);
  // Sculpted golden star emblem atop spire
  rect(ctx, cx - 2, by - 98, 4, 16, '#92400e');
  rect(ctx, cx - 8, by - 92, 16, 4, '#92400e');
  rect(ctx, cx - 1, by - 97, 2, 14, '#facc15');
  rect(ctx, cx - 7, by - 91, 14, 2, '#facc15');
  rect(ctx, cx - 3, by - 93, 6, 6, '#fde047');
  rect(ctx, cx - 1, by - 92, 2, 3, '#ffffff');

  // 8. Animated sparkling aqua water streams (upper arcs + mid-tier cascades!)
  // Top twin arcing jets from star spire into mid-tier bowl
  for (const side of [-1, 1]) {
    for (let s = 0; s < 10; s++) {
      const u = ((s / 10 + timeSec * 1.45) % 1);
      const jx = Math.round(cx + side * (3 + u * 18));
      const jy = Math.round(by - 83 - Math.sin(u * Math.PI) * 10 + u * 23);
      rect(ctx, jx - 1, jy - 1, 3, 3, u < 0.45 ? '#e0f2fe' : '#7dd3fc');
      if (s % 2 === 0) px(ctx, jx, jy - 1, '#ffffff');
    }
  }
  // 4 shimmering waterfalls spilling from mid-tier bowl down into main basin
  const streamOffsets = [-22, -9, 9, 22];
  const scrollOff = Math.floor(timeSec * 24) % 8;
  for (let idx = 0; idx < streamOffsets.length; idx++) {
    const sx = cx + streamOffsets[idx];
    const startY = by - 55 + (Math.abs(streamOffsets[idx]) > 15 ? 0 : 3);
    const endY = by - 23 + (idx % 2 === 0 ? 1 : -1);
    const len = Math.max(8, endY - startY);
    rect(ctx, sx - 2, startY, 4, len, '#38bdf8');
    rect(ctx, sx - 1, startY, 2, len, '#bae6fd');
    for (let sy = startY + ((scrollOff + idx * 3) % 8); sy < endY - 2; sy += 8) {
      rect(ctx, sx - 1, sy, 2, 3, '#ffffff');
    }
    // Bubbling splash foam where each waterfall hits the lower pool
    const foamR = 4 + ((Math.floor(timeSec * 8 + idx) % 2));
    fillPixelEllipse(ctx, sx, endY, foamR, 2, '#e0f2fe');
    px(ctx, sx - 1, endY - 1, '#ffffff');
  }

  // Subtle floating starlight sparkles around the fountain crown
  for (let k = 0; k < 4; k++) {
    const ang = timeSec * 1.1 + (k * Math.PI) / 2;
    const spX = Math.round(cx + Math.cos(ang) * 34);
    const spY = Math.round(by - 62 + Math.sin(ang * 1.4) * 14);
    if (Math.sin(timeSec * 4.5 + k * 2.1) > 0.15) {
      rect(ctx, spX - 2, spY, 5, 1, '#fef08a');
      rect(ctx, spX, spY - 2, 1, 5, '#fef08a');
      px(ctx, spX, spY, '#ffffff');
    }
  }

  endHiRes(ctx);
}

/**
 * Layered Koi-Density wooden park / station / dock / onsen bench with curved
 * wrought-iron armrests (or hinoki/dock timber supports) and beveled warm planks.
 * Anchor (x, y) is the ground-center baseline in 640×360 logical coordinates.
 */
export function drawKoiWoodBench(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  style: KoiBenchStyle = 'park'
): void {
  beginHiRes(ctx);
  const cx = Math.round(x * 2);
  const by = Math.round(y * 2);

  const isBackless = style === 'dock' || style === 'onsen';
  const halfW = style === 'dock' ? 44 : 52;
  const fullW = halfW * 2;

  const pal =
    style === 'onsen'
      ? {
          plank: '#d4a36a',
          plankHi: '#f3cfa0',
          plankSh: '#9a6838',
          outline: '#3b2110',
          iron: '#6b4226',
          ironHi: '#9a6338',
          rivet: '#fef08a',
        }
      : style === 'dock'
      ? {
          plank: '#9a6338',
          plankHi: '#c88d55',
          plankSh: '#5e351a',
          outline: '#23140e',
          iron: '#4a2815',
          ironHi: '#7c4d2b',
          rivet: '#eab308',
        }
      : style === 'station'
      ? {
          plank: '#8f5830',
          plankHi: '#bc824e',
          plankSh: '#593318',
          outline: '#23140e',
          iron: '#1e293b',
          ironHi: '#475569',
          rivet: '#facc15',
        }
      : {
          plank: '#b46b3a',
          plankHi: '#df9b62',
          plankSh: '#733e1c',
          outline: '#23140e',
          iron: '#1f2937',
          ironHi: '#4b5563',
          rivet: '#facc15',
        };

  // 1. Soft ground shadow beneath bench
  ctx.save();
  ctx.globalAlpha = 0.28;
  fillPixelEllipse(ctx, cx, by + 2, halfW + 4, 6, '#14100d');
  ctx.restore();

  // 2. Backrest (park & station styles)
  if (!isBackless) {
    // Back wrought-iron vertical stanchions
    for (const lx of [cx - halfW + 10, cx + halfW - 14]) {
      rect(ctx, lx - 1, by - 40, 6, 40, '#09090b');
      rect(ctx, lx, by - 39, 4, 38, pal.iron);
      rect(ctx, lx + 1, by - 38, 1, 34, pal.ironHi);
    }
    // 2 beveled horizontal backrest timber slats with woodgrain & brass rivets
    for (const sy of [by - 38, by - 27]) {
      drawBevelPanel(ctx, cx - halfW, sy, fullW, 9, pal.plank, pal.outline, 2);
      rect(ctx, cx - halfW + 3, sy + 2, fullW - 6, 2, pal.plankHi);
      rect(ctx, cx - halfW + 3, sy + 6, fullW - 6, 1, pal.plankSh);
      // Grain flecks
      rect(ctx, cx - 22, sy + 4, 16, 1, pal.plankSh);
      rect(ctx, cx + 12, sy + 4, 18, 1, pal.plankSh);
      // Brass bolts
      rect(ctx, cx - halfW + 11, sy + 3, 2, 2, pal.rivet);
      rect(ctx, cx + halfW - 13, sy + 3, 2, 2, pal.rivet);
    }
  }

  // 3. Sturdy bench legs & lower cross-stretcher
  const legLx = cx - halfW + 8;
  const legRx = cx + halfW - 14;
  // Cross-brace stretcher
  rect(ctx, legLx + 4, by - 7, legRx - legLx - 2, 3, pal.outline);
  rect(ctx, legLx + 5, by - 6, legRx - legLx - 4, 1, pal.ironHi);

  for (const lx of [legLx, legRx]) {
    rect(ctx, lx - 1, by - 16, 8, 17, '#09090b');
    rect(ctx, lx, by - 15, 6, 15, pal.iron);
    rect(ctx, lx + 1, by - 14, 2, 13, pal.ironHi);
    // Flared base foot pad
    rect(ctx, lx - 3, by - 2, 12, 3, '#09090b');
    rect(ctx, lx - 2, by - 1, 10, 1, pal.ironHi);
  }

  // 4. Layered horizontal seat planks (HiRes by - 18 .. by - 8 -> Logical y - 9 .. y - 4)
  drawBevelPanel(ctx, cx - halfW - 2, by - 18, fullW + 4, 11, pal.plank, pal.outline, 2);
  rect(ctx, cx - halfW + 1, by - 16, fullW - 2, 3, pal.plankHi);
  rect(ctx, cx - halfW + 1, by - 12, fullW - 2, 1, pal.plankSh); // plank gap seam
  rect(ctx, cx - halfW + 1, by - 9, fullW - 2, 2, pal.plankSh);
  // Subtle woodgrain lines across seat
  rect(ctx, cx - 28, by - 14, 22, 1, pal.plankSh);
  rect(ctx, cx + 6, by - 11, 20, 1, pal.plankSh);
  // Brass rivets on seat plank
  rect(ctx, legLx + 2, by - 14, 2, 2, pal.rivet);
  rect(ctx, legRx + 2, by - 14, 2, 2, pal.rivet);

  // 5. Curved wrought-iron armrests (park & station) OR cozy style accents (dock & onsen)
  if (!isBackless) {
    for (const side of [-1, 1]) {
      const ax = side === -1 ? cx - halfW - 1 : cx + halfW - 5;
      // Curved top armrest loop
      rect(ctx, ax - 1, by - 25, 8, 10, '#09090b');
      rect(ctx, ax, by - 24, 6, 3, pal.ironHi);
      rect(ctx, ax + (side === -1 ? 0 : 3), by - 22, 3, 7, pal.iron);
      px(ctx, ax + 2, by - 24, '#cbd5e1');
    }
    if (style === 'park') {
      // Cute resting pink sakura petals on the right end of the park bench!
      rect(ctx, cx + halfW - 18, by - 16, 4, 2, '#f9a8d4');
      px(ctx, cx + halfW - 17, by - 16, '#fff1f2');
      rect(ctx, cx + halfW - 12, by - 36, 4, 2, '#fbcfe8');
    } else if (style === 'station') {
      // Tiny folded vintage cream railway ticket/timetable on left seat edge
      rect(ctx, cx - halfW + 14, by - 17, 10, 5, '#451a03');
      rect(ctx, cx - halfW + 15, by - 16, 8, 3, '#fef3c7');
      rect(ctx, cx - halfW + 16, by - 15, 5, 1, '#dc2626');
    }
  } else if (style === 'dock') {
    // Cozy aqua-woven pier sitting mat tucked cleanly on dock bench center
    drawBevelPanel(ctx, cx - 24, by - 20, 48, 5, '#0e7490', '#083344', 1);
    rect(ctx, cx - 22, by - 19, 44, 2, '#38bdf8');
    rect(ctx, cx - 18, by - 19, 36, 1, '#bae6fd');
  } else if (style === 'onsen') {
    // Folded white spa towel with sakura stripe on left end + chilled fruit-milk bottle on right!
    drawBevelPanel(ctx, cx - halfW + 6, by - 26, 22, 9, '#f8fafc', '#64748b', 1);
    rect(ctx, cx - halfW + 8, by - 24, 18, 2, '#ffffff');
    rect(ctx, cx - halfW + 8, by - 21, 18, 2, '#f9a8d4');
    // Miniature chilled fruit-milk glass bottle on right end
    const bx = cx + halfW - 16;
    rect(ctx, bx - 1, by - 29, 8, 12, '#334155');
    rect(ctx, bx, by - 27, 6, 9, '#fff7ed');
    rect(ctx, bx + 1, by - 26, 2, 7, '#ffffff');
    rect(ctx, bx + 1, by - 31, 4, 3, '#f472b6'); // cute pink paper milk cap!
  }

  endHiRes(ctx);
}


// ============================================================================
//  7. SHARED MUSEUM-GRADE 2× LANDMARK ARCHITECTURES (REUSED BY 2.5D VALLEY!)
// ============================================================================

function drawHiResCabinCore(
  ctx: CanvasRenderingContext2D,
  pal: { glow: string },
  siteTitle: string,
  isOpen: boolean,
  timeMs: number,
  season: TownSeason
): void {
  const hovered = isOpen ? 'cabin' : null;
  // 3. COZY TIMBER CABIN (x=428..852, y=160..496)
  ctx.save();
  ctx.globalAlpha = 0.3;
  fillRoundedPixelRect(ctx, 412, 486, 456, 18, 6, season === 'winter' ? '#3b5978' : '#0d1a0f');
  ctx.restore();

  // Mortared Stone Chimney (x=736..792, y=166..276) + Billowing Pixel Smoke
  drawFieldstoneWall(ctx, 736, 174, 56, 102, '#8b6355', '#2b1812', 16, 10, 44, season !== 'winter');
  // Chimney coping cap
  drawBevelPanel(ctx, 728, 162, 72, 14, '#5c382c', '#23140e', 2);
  rect(ctx, 736, 160, 56, 3, '#381e16');
  if (season === 'winter') {
    drawSnowBlanketStrip(ctx, 728, 157, 72, 7, 731);
  }
  // Chimney smoke curls are rendered by sceneHiResDetails.ts (no duplicate ellipse puffs here).

  // Timber cabin main body (x=440..840, y=304..492)
  rect(ctx, 438, 302, 404, 190, '#23140e');

  // Individual horizontal chinked timber logs (y=304..462)
  const logH = 14;
  for (let ly = 304; ly < 462; ly += logH) {
    const idx = Math.floor((ly - 304) / logH);
    const tone = shadeHex('#c98d52', (hash2d(idx, 55) - 0.5) * 0.14);
    const hi = shadeHex(tone, 0.24);
    const sh = shadeHex(tone, -0.26);
    const deep = shadeHex(tone, -0.4);
    // Warm mortar chinking strip between logs
    rect(ctx, 440, ly, 400, 2, '#e5d5bc');
    // Cylindrical log shading
    rect(ctx, 440, ly + 2, 400, logH - 2, tone);
    rect(ctx, 440, ly + 2, 400, 3, hi);
    rect(ctx, 440, ly + logH - 3, 400, 2, sh);
    rect(ctx, 440, ly + logH - 1, 400, 1, deep);
    // Woodgrain streaks & knots
    for (let g = 0; g < 5; g++) {
      const gx = 456 + Math.floor(hash2d(idx * 9 + g, 67) * 356);
      const gl = 12 + Math.floor(hash2d(idx + g * 5, 73) * 24);
      rect(ctx, gx, ly + 5 + (g % 2) * 2, gl, 1, sh);
    }
    if (idx % 2 === 0) {
      const kx = 472 + Math.floor(hash2d(idx, 88) * 330);
      rect(ctx, kx, ly + 5, 6, 4, sh);
      rect(ctx, kx + 1, ly + 6, 4, 2, deep);
    }
  }

  // Eaves cast shadow across top of timber wall
  ctx.save();
  ctx.globalAlpha = 0.34;
  rect(ctx, 440, 304, 400, 14, '#1a0c06');
  ctx.restore();

  // Sculpted fieldstone brick foundation (y=460..492)
  drawFieldstoneWall(ctx, 436, 460, 408, 34, '#8c857d', '#292524', 24, 11, 91, true);
  // Subtle foundation cap trim
  rect(ctx, 434, 458, 412, 4, '#57534e');
  rect(ctx, 436, 458, 408, 2, '#a8a29e');

  // Heavy corner mortise timber pillars & interlocking log ends
  for (const cx0 of [430, 826]) {
    drawWoodPlanks(ctx, cx0, 304, 24, 190, '#784624', '#23140e', true, 8, cx0);
    // Iron corner bands
    rect(ctx, cx0 + 2, 332, 20, 4, '#27272a');
    rect(ctx, cx0 + 2, 452, 20, 4, '#27272a');
    px(ctx, cx0 + 5, 333, '#71717a');
    px(ctx, cx0 + 17, 333, '#71717a');
    // Interlocking protruding horizontal log-end notches
    for (let ly = 310; ly < 454; ly += 28) {
      const endX = cx0 < 500 ? cx0 - 6 : cx0 + 24;
      drawBevelPanel(ctx, endX, ly, 6, 10, '#8f5830', '#23140e', 1);
    }
  }

  // Lush Scalloped Terracotta Shingled Roof (x=396..884, y=160..308)
  const roofRows = 12;
  for (let row = 0; row < roofRows; row++) {
    const rw = 486 - row * 34;
    const rx = Math.round(640 - rw / 2);
    const ry = 294 - row * 12;
    drawShingledRoofRow(
      ctx,
      rx,
      ry,
      rw,
      13,
      '#b8533d',
      '#a14330',
      '#23140e',
      18,
      row,
      season === 'winter' ? 0 : 0.07
    );
    // Thick crisp snow blanket layered on shingles in winter!
    if (season === 'winter') {
      drawSnowBlanketStrip(ctx, rx + 2, ry - 1, rw - 4, row === 0 ? 11 : 10, 900 + row * 17);
    }
  }
  // Autumn scattered fallen golden/red leaves resting on cabin roof
  if (season === 'autumn') {
    for (let i = 0; i < 14; i++) {
      const lx = 445 + Math.floor(hash2d(i, 415) * 390);
      const ly = 210 + Math.floor(hash2d(i, 416) * 86);
      if (Math.abs(lx - 640) < (ly - 150) * 1.45) {
        drawFallenLeaf(ctx, lx, ly, i % 2 === 0 ? '#eab308' : '#dc2626', '#fef08a', i);
      }
    }
  }
  // Angled dark-timber gable bargeboards flanking left & right terracotta roof slopes
  drawPixelLine(ctx, 578, 162, 396, 305, '#1c0f08', 8);
  drawPixelLine(ctx, 579, 162, 397, 305, '#5e3319', 4);
  drawPixelLine(ctx, 579, 161, 397, 304, '#8f5830', 1);
  drawPixelLine(ctx, 702, 162, 884, 305, '#1c0f08', 8);
  drawPixelLine(ctx, 701, 162, 883, 305, '#5e3319', 4);
  drawPixelLine(ctx, 701, 161, 883, 304, '#8f5830', 1);

  // Curved terracotta ridge cap at peak + gable finial
  drawBevelPanel(ctx, 578, 158, 124, 12, '#c96248', '#23140e', 2);
  rect(ctx, 582, 160, 116, 3, '#eb9275');
  drawBevelPanel(ctx, 634, 148, 12, 12, '#7c4521', '#23140e', 2);
  if (season === 'winter') {
    drawSnowBlanketStrip(ctx, 576, 154, 128, 9, 576);
    fillPixelEllipse(ctx, 640, 148, 8, 4, '#ffffff');
  }

  // Overhanging carved timber eaves rafters beneath bottom roof lip
  for (let ex = 408; ex <= 864; ex += 24) {
    drawBevelPanel(ctx, ex, 306, 8, 9, '#5e3319', '#23140e', 1);
  }
  // Hanging crystal icicles along the cabin roof eaves in winter!
  if (season === 'winter') {
    drawIcicleFringe(ctx, 404, 876, 307, 16, 404);
  }

  // Cozy Mullioned Attic Gable Window (x=612..668, y=198..252)
  drawBevelPanel(ctx, 608, 194, 64, 10, '#6e3d1e', '#23140e', 2); // eyebrow lintel
  drawBevelPanel(ctx, 612, 202, 56, 52, '#593318', '#23140e', 2);
  rect(ctx, 618, 208, 44, 40, pal.glow);
  rect(ctx, 620, 210, 40, 18, '#fef9c3');
  // Subtle attic curtain drapery
  rect(ctx, 618, 208, 10, 16, '#f59e0b');
  rect(ctx, 652, 208, 10, 16, '#f59e0b');
  // Glass specular glint
  drawPixelLine(ctx, 624, 238, 636, 222, '#ffffff', 2);
  // Cross mullions
  rect(ctx, 638, 208, 4, 40, '#4a2812');
  rect(ctx, 618, 226, 44, 4, '#4a2812');
  drawBevelPanel(ctx, 608, 250, 64, 6, '#7c4d2b', '#23140e', 1);

  // Left & Right Mullioned Windows with Shutters & Overflowing Flowerboxes
  for (const wx of [480, 712]) {
    // Open louvered wooden shutters flanking window
    for (const sx of [wx - 18, wx + 88]) {
      drawBevelPanel(ctx, sx, 348, 18, 72, '#3b6e52', '#172b20', 2);
      for (let ly = 356; ly < 414; ly += 6) {
        rect(ctx, sx + 4, ly, 10, 2, '#224733');
        rect(ctx, sx + 4, ly + 2, 10, 1, '#589470');
      }
      // Tiny iron shutter hinges
      rect(ctx, sx + (sx < wx ? 14 : 2), 360, 3, 4, '#27272a');
      rect(ctx, sx + (sx < wx ? 14 : 2), 400, 3, 4, '#27272a');
    }

    // Window frame & glowing warm interior
    drawBevelPanel(ctx, wx, 348, 88, 72, '#5c3318', '#23140e', 2);
    rect(ctx, wx + 8, 356, 72, 56, pal.glow);
    rect(ctx, wx + 10, 358, 68, 24, '#fef9c3');
    // Cozy warm interior curtain silhouettes
    rect(ctx, wx + 8, 356, 14, 34, '#f59e0b');
    rect(ctx, wx + 8, 356, 10, 44, '#d97706');
    rect(ctx, wx + 66, 356, 14, 34, '#f59e0b');
    rect(ctx, wx + 70, 356, 10, 44, '#d97706');
    // Crisp glass diagonal glint
    drawPixelLine(ctx, wx + 18, 398, wx + 36, 370, '#ffffff', 2);
    drawPixelLine(ctx, wx + 26, 400, wx + 40, 378, '#fffbeb', 1);
    // Dark wood mullions
    rect(ctx, wx + 42, 356, 4, 56, '#4a2812');
    rect(ctx, wx + 8, 382, 72, 4, '#4a2812');
    // Subtle window light glow
    drawPixelGlow(ctx, wx + 44, 384, 56, pal.glow, 0.14);

    // Crisp recessed cast shadow beneath window flowerbox & brackets onto timber wall
    ctx.save();
    ctx.globalAlpha = 0.34;
    rect(ctx, wx - 2, 436, 94, 9, '#1a0c06');
    ctx.globalAlpha = 0.2;
    rect(ctx, wx + 2, 445, 86, 4, '#1a0c06');
    ctx.restore();
    // Overflowing wooden window flowerbox (y=416..436)
    drawBevelPanel(ctx, wx - 4, 416, 96, 20, '#855029', '#23140e', 2);
    rect(ctx, wx, 424, 88, 2, '#5e351a');
    // Iron brackets beneath box
    rect(ctx, wx + 10, 436, 6, 8, '#27272a');
    rect(ctx, wx + 72, 436, 6, 8, '#27272a');

    if (season === 'winter') {
      // Winter: Cozy snow pillows inside flowerbox & tiny hanging icicles
      drawSnowBlanketStrip(ctx, wx - 4, 410, 96, 8, wx);
      drawIcicleFringe(ctx, wx, wx + 86, 436, 18, wx + 7);
    } else {
      const boxFoliageDark = season === 'autumn' ? '#7c2d12' : '#14532d';
      const boxFoliageMid = season === 'autumn' ? '#c2410c' : season === 'spring' ? '#4ade80' : '#22c55e';
      for (let fx = wx + 4; fx < wx + 86; fx += 12) {
        fillPixelEllipse(ctx, fx + 4, 415, 9, 6, boxFoliageDark);
        fillPixelEllipse(ctx, fx + 3, 413, 7, 4, boxFoliageMid);
      }
      const boxFlowers: [number, number, string, string][] =
        season === 'spring'
          ? [
              [wx + 12, 410, '#f472b6', '#fbcfe8'],
              [wx + 28, 407, '#fef08a', '#ffffff'],
              [wx + 44, 411, '#f9a8d4', '#ffffff'],
              [wx + 60, 408, '#ffffff', '#facc15'],
              [wx + 76, 410, '#f472b6', '#fef08a'],
            ]
          : season === 'autumn'
          ? [
              [wx + 12, 410, '#ea580c', '#fdba74'],
              [wx + 28, 407, '#f59e0b', '#fef08a'],
              [wx + 44, 411, '#b91c1c', '#fca5a5'],
              [wx + 60, 408, '#eab308', '#fef9c3'],
              [wx + 76, 410, '#ea580c', '#fed7aa'],
            ]
          : [
              [wx + 12, 410, '#f43f5e', '#fecdd3'],
              [wx + 28, 407, '#fbbf24', '#fef08a'],
              [wx + 44, 411, '#ec4899', '#fbcfe8'],
              [wx + 60, 408, '#ffffff', '#facc15'],
              [wx + 76, 410, '#f43f5e', '#fde047'],
            ];
      for (const [bx, by, col, hi] of boxFlowers) {
        rect(ctx, bx - 4, by - 4, 9, 8, '#3b0912');
        rect(ctx, bx - 3, by - 3, 7, 6, col);
        rect(ctx, bx - 1, by - 2, 3, 3, hi);
      }
      // Trailing ivy vines hanging over front edge of flowerbox
      const vineDark = season === 'autumn' ? '#991b1b' : '#166534';
      const vineMid = season === 'autumn' ? '#ea580c' : '#22c55e';
      const vineHi = season === 'autumn' ? '#f59e0b' : '#4ade80';
      for (const vx of [wx + 6, wx + 36, wx + 78]) {
        rect(ctx, vx, 418, 3, 22, vineDark);
        rect(ctx, vx - 2, 424, 4, 4, vineMid);
        rect(ctx, vx + 2, 432, 4, 4, vineHi);
        rect(ctx, vx - 1, 438, 3, 4, vineMid);
      }
    }
  }

  // Ornate Timber Signboard (x=544..736, y=296..336)
  // Hanging iron links
  rect(ctx, 566, 290, 4, 8, '#27272a');
  rect(ctx, 710, 290, 4, 8, '#27272a');
  drawBevelPanel(ctx, 544, 296, 192, 40, '#6e3d1e', '#23140e', 2);
  drawBevelPanel(ctx, 550, 302, 180, 28, '#fef3c7', '#451a03', 2);
  // Decorative inner hairline border & 4 gleaming brass corner bolts
  rect(ctx, 554, 306, 172, 1, '#d97706');
  rect(ctx, 554, 325, 172, 1, '#d97706');
  for (const [bx, by] of [
    [553, 305],
    [723, 305],
    [553, 323],
    [723, 323],
  ]) {
    rect(ctx, bx, by, 4, 4, '#ca8a04');
    px(ctx, bx + 1, by + 1, '#fef08a');
  }
  ctx.fillStyle = '#451a03';
  ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(siteTitle || '东东的小屋', 640, 317);
  ctx.textBaseline = 'alphabetic';

  // Carved Arched-Panel Oak Front Door (x=596..684, y=348..492)
  // 2-Step Timber-and-Fieldstone Front Porch Stoop with Side Stone Cheek Blocks & Woven Welcome Mat
  ctx.save();
  ctx.globalAlpha = 0.3;
  rect(ctx, 570, 502, 140, 6, season === 'winter' ? '#3b5978' : '#0d1a0f');
  ctx.restore();
  // Flanking chiseled fieldstone side cheek blocks
  for (const chx of [572, 694]) {
    drawBevelPanel(ctx, chx, 480, 14, 24, '#878079', '#292524', 2);
    rect(ctx, chx + 2, 482, 10, 3, '#c7c1b9');
    rect(ctx, chx + 2, 492, 10, 2, '#57534e'); // horizontal stone course seam
    if (season === 'winter') {
      rect(ctx, chx + 1, 478, 12, 4, '#dbeafe');
      rect(ctx, chx + 2, 478, 10, 2, '#ffffff');
    } else {
      rect(ctx, chx + 2, 498, 5, 3, season === 'autumn' ? '#a16207' : '#4d7c3f');
    }
  }
  // Upper porch stoop step (sunlit cedar-plank & fieldstone threshold, y=482..493)
  drawBevelPanel(ctx, 586, 482, 108, 11, '#b8824e', '#2b1608', 2);
  rect(ctx, 588, 484, 104, 3, '#e0b07a');
  rect(ctx, 588, 491, 104, 3, '#4a2812'); // upper riser shadow
  // Woven coir welcome mat centered on upper porch threshold
  rect(ctx, 615, 484, 50, 7, '#451a03');
  rect(ctx, 617, 485, 46, 5, '#b45309');
  for (let mx = 619; mx < 661; mx += 4) {
    rect(ctx, mx, 486, 2, 3, '#d97706');
    px(ctx, mx, 486, '#fde68a');
  }
  // Lower wider timber-and-fieldstone porch step (y=493..504)
  drawBevelPanel(ctx, 582, 493, 116, 11, '#a8a29e', '#292524', 2);
  rect(ctx, 584, 495, 112, 3, season === 'winter' ? '#f1f5f9' : '#d6d3d1');
  rect(ctx, 584, 500, 112, 3, '#57534e'); // recessed stone riser
  // Subtle mortar joints across lower stone step
  rect(ctx, 616, 495, 2, 7, '#6c655f');
  rect(ctx, 662, 495, 2, 7, '#6c655f');
  // Heavy recessed oak doorframe with keystone header
  drawBevelPanel(ctx, 596, 348, 88, 140, '#4a2814', '#1c0f08', 2);
  drawBevelPanel(ctx, 628, 344, 24, 10, '#6e3d1e', '#1c0f08', 2);

  if (hovered === 'cabin') {
    // Warm golden open-door interior
    rect(ctx, 604, 356, 72, 130, '#f59e0b');
    rect(ctx, 608, 360, 64, 122, '#fde047');
    rect(ctx, 616, 368, 48, 108, '#fef9c3');
    // Subtle indoor floorboards peeking through
    for (let fy = 456; fy < 484; fy += 6) {
      rect(ctx, 608, fy, 64, 2, '#f59e0b');
    }
    // Swung-open oak door panel on left
    drawWoodPlanks(ctx, 602, 356, 22, 130, '#7c4223', '#23140e', true, 7, 33);
    rect(ctx, 620, 420, 3, 10, '#facc15');
    // Golden light spill trapezoid onto garden path (pure pixel scanlines)
    ctx.save();
    for (let dy = 0; dy < 82; dy += 2) {
      const t = dy / 82;
      const lx = Math.round(602 - t * 56);
      const rxEnd = Math.round(678 + t * 56);
      ctx.globalAlpha = 0.28 * (1 - t * 0.72);
      rect(ctx, lx, 492 + dy, rxEnd - lx, 2, '#fde047');
    }
    ctx.restore();
  } else {
    // Closed carved oak plank door
    drawWoodPlanks(ctx, 604, 356, 72, 130, '#804524', '#23140e', true, 12, 77);
    // Upper recessed arched panel with glowing leaded glass pane
    drawBevelPanel(ctx, 614, 368, 52, 44, '#592e16', '#23140e', 2);
    rect(ctx, 620, 374, 40, 32, pal.glow);
    rect(ctx, 622, 376, 36, 14, '#fef9c3');
    // Diamond leaded mullions
    rect(ctx, 639, 374, 2, 32, '#4a2812');
    rect(ctx, 620, 389, 40, 2, '#4a2812');
    // Lower raised carved oak panel
    drawBevelPanel(ctx, 614, 424, 52, 50, '#6b371b', '#23140e', 2);
    drawBevelPanel(ctx, 620, 430, 40, 38, '#7d4322', '#3d1e0d', 2);
    // Wrought-iron strap hinges on left
    for (const hy of [380, 456]) {
      rect(ctx, 604, hy, 22, 6, '#18181b');
      rect(ctx, 606, hy + 1, 18, 2, '#52525b');
      px(ctx, 610, hy + 2, '#a1a1aa');
      px(ctx, 620, hy + 2, '#a1a1aa');
    }
    // Ornate gleaming brass knocker & handle plate on right
    rect(ctx, 660, 418, 8, 18, '#a16207');
    rect(ctx, 661, 419, 6, 16, '#eab308');
    rect(ctx, 662, 421, 3, 5, '#fef08a');
    // Knocker ring
    rect(ctx, 636, 415, 8, 6, '#ca8a04');
    rect(ctx, 638, 416, 4, 3, '#fef08a');
  }

  // Glowing Wrought-Iron Porch Lantern (x=686..704, y=348..384)
  rect(ctx, 684, 352, 16, 4, '#18181b');
  rect(ctx, 694, 352, 4, 10, '#27272a');
  // Subtle warm lantern glow halo with lively flame breathing
  const lanternPulse = 0.24 + Math.sin(timeMs / 420) * 0.05 + Math.sin(timeMs / 170) * 0.02;
  drawPixelGlow(ctx, 695, 372, 38, '#fde047', lanternPulse);
  // Lantern cap, warm glowing glass & mullions
  rect(ctx, 688, 360, 14, 4, '#18181b');
  rect(ctx, 691, 357, 8, 3, '#3f3f46');
  if (season === 'winter') {
    // Crisp tiny snow tuft resting on porch lantern hood
    rect(ctx, 689, 356, 12, 3, '#dbeafe');
    rect(ctx, 691, 355, 8, 2, '#ffffff');
  }
  drawBevelPanel(ctx, 687, 364, 16, 18, '#fbbf24', '#18181b', 2);
  rect(ctx, 690, 367, 10, 12, '#fef08a');
  const flameH = Math.sin(timeMs / 210) > 0 ? 7 : 6;
  rect(ctx, 693, 369 + (7 - flameH), 4, flameH, '#ffffff');
  rect(ctx, 694, 364, 2, 18, '#27272a');
  rect(ctx, 687, 372, 16, 2, '#27272a');
  rect(ctx, 689, 382, 12, 3, '#18181b');
  // Tiny orbiting warm lantern light motes
  for (let m = 0; m < 3; m++) {
    const ang = timeMs / 780 + (m * Math.PI * 2) / 3;
    const mx = Math.round(695 + Math.cos(ang) * (13 + (m % 2) * 4));
    const my = Math.round(372 + Math.sin(ang * 1.3) * 9);
    rect(ctx, mx, my, 2, 2, m === 0 ? '#ffffff' : '#fef08a');
  }

}

function drawHiResMailboxCore(
  ctx: CanvasRenderingContext2D,
  season: TownSeason
): void {
  // 5. Detailed Curved-Hood Red Pixel Mailbox (x=776..824, y=462..544)
  drawIsoCastShadow(ctx, 808, 546, 22, 6, 0.28);
  drawWoodPlanks(ctx, 794, 492, 12, 52, '#7c4d2b', '#23140e', true, 6, 404);
  drawPixelLine(ctx, 794, 510, 782, 496, '#5e351a', 4);
  fillRoundedPixelRect(ctx, 774, 462, 50, 34, 10, '#3b0912');
  fillRoundedPixelRect(ctx, 776, 464, 46, 30, 9, '#dc2626');
  fillRoundedPixelRect(ctx, 780, 466, 36, 6, 3, '#f87171');
  rect(ctx, 784, 467, 22, 2, '#fecaca');
  rect(ctx, 778, 488, 42, 4, '#991b1b');
  drawBevelPanel(ctx, 776, 468, 22, 24, '#b91c1c', '#3b0912', 2);
  rect(ctx, 780, 475, 14, 4, '#18181b');
  rect(ctx, 781, 474, 11, 7, '#ffffff');
  rect(ctx, 781, 480, 11, 1, '#cbd5e1');
  rect(ctx, 788, 476, 3, 2, '#ef4444');
  rect(ctx, 822, 456, 4, 24, '#a16207');
  rect(ctx, 823, 456, 2, 22, '#facc15');
  drawBevelPanel(ctx, 824, 454, 12, 8, '#eab308', '#422006', 1);
  rect(ctx, 826, 456, 6, 2, '#fef08a');
  if (season === 'winter') {
    // Snow cap heaped on top of the curved red mailbox!
    drawSnowBlanketStrip(ctx, 776, 458, 46, 7, 776);
  }
  // Tiny terracotta potted flower at post base (or snow puff in winter)
  drawBevelPanel(ctx, 808, 530, 14, 14, '#c25934', '#3b180c', 2);
  rect(ctx, 806, 528, 18, 4, '#d96b43');
  if (season === 'winter') {
    fillPixelEllipse(ctx, 815, 526, 8, 4, '#dbeafe');
    fillPixelEllipse(ctx, 814, 525, 6, 3, '#ffffff');
  } else {
    drawTinyFlower(
      ctx,
      815,
      528,
      season === 'autumn' ? '#f59e0b' : '#f472b6',
      '#fef08a',
      season === 'autumn' ? '#92400e' : '#16a34a',
      0
    );
  }

}

function drawHiResRedBarnCore(
  ctx: CanvasRenderingContext2D,
  season: TownSeason,
  timeMs: number,
  withFarRightProps: boolean
): void {
  // =========================================================================
  //  1. MUSEUM-GRADE RED BARN (x=80..364, y=180..480)
  // =========================================================================
  ctx.save();
  ctx.globalAlpha = 0.28;
  fillRoundedPixelRect(ctx, 72, 472, 304, 16, 6, season === 'winter' ? '#3b5978' : '#0d1a0f');
  ctx.restore();

  // Barn stone foundation & weathered crimson vertical timber walls
  drawWoodPlanks(ctx, 96, 292, 252, 174, '#b91c1c', '#2b0d0d', true, 12, 51);
  drawFieldstoneWall(ctx, 92, 462, 260, 20, '#857f78', '#292524', 20, 9, 52, season !== 'winter');

  // Crisp white corner trim boards
  drawBevelPanel(ctx, 94, 292, 10, 172, '#f8fafc', '#2b0d0d', 2);
  drawBevelPanel(ctx, 340, 292, 10, 172, '#f8fafc', '#2b0d0d', 2);

  // Summer lush climbing ivy vines creeping up the barn trim
  if (season === 'summer') {
    for (const vx of [104, 336]) {
      for (let vy = 326; vy <= 452; vy += 14) {
        const ox = ((vy / 14) % 2 === 0 ? -2 : 2);
        rect(ctx, vx + ox - 2, vy, 6, 5, '#14532d');
        rect(ctx, vx + ox - 1, vy + 1, 4, 3, '#22c55e');
        px(ctx, vx + ox, vy + 1, '#86efac');
      }
    }
  }

  // Shingled Gambrel Barn Roof (authentic double-pitched silhouette, y=208..298)
  const gambrelRows = [
    { y: 286, w: 284 },
    { y: 274, w: 274 },
    { y: 262, w: 260 },
    { y: 250, w: 242 },
    { y: 238, w: 214 },
    { y: 226, w: 174 },
    { y: 214, w: 122 },
  ];
  gambrelRows.forEach((gr, i) => {
    const rx = Math.round(222 - gr.w / 2);
    drawShingledRoofRow(
      ctx,
      rx,
      gr.y,
      gr.w,
      13,
      '#6b1c1c',
      '#7f2222',
      '#240909',
      16,
      i,
      season === 'winter' ? 0 : 0.04
    );
    if (season === 'winter') {
      drawSnowBlanketStrip(ctx, rx + 2, gr.y - 1, gr.w - 4, 10, 150 + i * 11);
    }
  });
  // Recessed eaves cast shadow band under gambrel roof overhang across barn boards (y=292..306)
  ctx.save();
  ctx.globalAlpha = 0.36;
  rect(ctx, 94, 294, 256, 12, '#1c0505');
  ctx.restore();

  // Crisp dark-outlined white gambrel gable fascia trim & dark ridge cap
  drawBevelPanel(ctx, 160, 208, 124, 9, '#450a0a', '#1c0505', 2);
  // Crisp dark outline behind white gambrel fascia lines
  drawPixelLine(ctx, 84, 296, 118, 248, '#240909', 7);
  drawPixelLine(ctx, 118, 248, 222, 214, '#240909', 7);
  drawPixelLine(ctx, 360, 296, 326, 248, '#240909', 7);
  drawPixelLine(ctx, 326, 248, 222, 214, '#240909', 7);
  drawPixelLine(ctx, 84, 296, 118, 248, '#f8fafc', 4);
  drawPixelLine(ctx, 118, 248, 222, 214, '#f8fafc', 4);
  drawPixelLine(ctx, 360, 296, 326, 248, '#f8fafc', 4);
  drawPixelLine(ctx, 326, 248, 222, 214, '#f8fafc', 4);
  if (season === 'winter') {
    drawSnowBlanketStrip(ctx, 158, 204, 128, 7, 160);
    drawIcicleFringe(ctx, 84, 358, 298, 18, 298);
  }

  // Timber Cupola perched on ridge (x=198..246, y=184..216) + Weathervane Spire Rod
  // (Rotating golden rooster is rendered exclusively by sceneHiResDetails.ts so there is no ghost double head!)
  drawBevelPanel(ctx, 202, 192, 40, 24, '#f8fafc', '#2b0d0d', 2);
  for (let ly = 197; ly < 211; ly += 4) {
    rect(ctx, 208, ly, 28, 2, '#475569');
  }
  drawBevelPanel(ctx, 196, 186, 52, 8, '#7f1d1d', '#240909', 2);
  drawBevelPanel(ctx, 204, 180, 36, 8, '#991b1b', '#240909', 2);
  if (season === 'winter') {
    drawSnowBlanketStrip(ctx, 196, 178, 52, 7, 196);
  }
  // Vertical brass weathervane spire rod only
  rect(ctx, 221, 162, 2, 18, '#b45309');

  // Arched Wooden Hayloft Window (x=196..248, y=308..352) + deep vaulted loft interior & overflowing golden straw
  // Hayloft pulley hook above
  rect(ctx, 220, 294, 4, 14, '#27272a');
  rect(ctx, 218, 304, 8, 4, '#52525b');
  fillRoundedPixelRect(ctx, 194, 306, 56, 48, 12, '#f8fafc');
  fillRoundedPixelRect(ctx, 198, 310, 48, 42, 10, '#5c2b12');
  fillRoundedPixelRect(ctx, 202, 314, 40, 34, 8, '#140804');
  // Subtle recessed dark-wood loft rafters visible inside deep shadow interior
  rect(ctx, 204, 316, 36, 10, '#0c0402');
  rect(ctx, 208, 326, 28, 2, '#241008');
  // Overflowing golden straw mound inside hayloft
  fillPixelEllipse(ctx, 222, 344, 18, 10, '#ca8a04');
  fillPixelEllipse(ctx, 220, 341, 15, 7, '#facc15');
  rect(ctx, 210, 336, 18, 4, '#fef08a');
  // Dangling straw wisps over window sill
  for (const sx of [206, 214, 224, 233]) {
    rect(ctx, sx, 346, 2, 8 + (sx % 4), '#facc15');
    px(ctx, sx + 1, 350, '#fef08a');
  }
  // Dark wood cross-mullions
  rect(ctx, 220, 312, 4, 36, '#5c2b12');
  rect(ctx, 202, 330, 40, 4, '#5c2b12');
  drawBevelPanel(ctx, 192, 348, 60, 6, '#f8fafc', '#2b0d0d', 1);

  // Sliding Barn Door Track Rail (y=360..368)
  rect(ctx, 150, 362, 144, 5, '#18181b');
  rect(ctx, 152, 363, 140, 2, '#52525b');
  for (const rx of [184, 256]) {
    rect(ctx, rx, 358, 8, 12, '#27272a');
    rect(ctx, rx + 2, 360, 4, 4, '#a1a1aa');
  }

  // Crisp White-Trimmed X-Braced Double Barn Doors (x=172..272, y=368..476)
  drawBevelPanel(ctx, 172, 368, 100, 108, '#f8fafc', '#2b0d0d', 2);
  // Left & right crimson door leaves
  drawWoodPlanks(ctx, 178, 374, 42, 96, '#dc2626', '#450a0a', true, 10, 61);
  drawWoodPlanks(ctx, 224, 374, 42, 96, '#dc2626', '#450a0a', true, 10, 62);
  // Crisp white X-braces on both leaves
  drawPixelLine(ctx, 180, 376, 218, 468, '#f8fafc', 4);
  drawPixelLine(ctx, 218, 376, 180, 468, '#f8fafc', 4);
  drawPixelLine(ctx, 226, 376, 264, 468, '#f8fafc', 4);
  drawPixelLine(ctx, 264, 376, 226, 468, '#f8fafc', 4);
  // Center white stile & black wrought-iron strap hinges & latch
  rect(ctx, 219, 372, 6, 100, '#f8fafc');
  rect(ctx, 221, 372, 2, 100, '#94a3b8');
  for (const hy of [388, 446]) {
    rect(ctx, 174, hy, 22, 6, '#18181b');
    rect(ctx, 248, hy, 22, 6, '#18181b');
    px(ctx, 182, hy + 2, '#a1a1aa');
    px(ctx, 258, hy + 2, '#a1a1aa');
  }
  rect(ctx, 215, 422, 14, 8, '#18181b');
  rect(ctx, 217, 424, 10, 4, '#71717a');

  // Stacked Golden Hay Bales beside left of barn
  const drawHayBale = (hx: number, hy: number, hw: number, hh: number) => {
    drawBevelPanel(ctx, hx, hy, hw, hh, '#eab308', '#422006', 2);
    for (let i = 0; i < 16; i++) {
      const sx = hx + 4 + Math.floor(hash2d(hx + i, hy + 3) * (hw - 12));
      const sy = hy + 3 + Math.floor(hash2d(hx + i, hy + 9) * (hh - 6));
      rect(ctx, sx, sy, 6, 1, i % 2 === 0 ? '#fef08a' : '#a16207');
    }
    // Twin baling twine bands
    rect(ctx, hx + Math.round(hw * 0.28), hy + 2, 3, hh - 4, '#78350f');
    rect(ctx, hx + Math.round(hw * 0.72), hy + 2, 3, hh - 4, '#78350f');
  };
  drawHayBale(30, 456, 44, 24);
  drawHayBale(68, 456, 42, 24);
  drawHayBale(48, 434, 42, 24);
  if (season === 'winter') {
    drawSnowBlanketStrip(ctx, 48, 430, 42, 6, 48);
    drawSnowBlanketStrip(ctx, 30, 452, 22, 5, 30);
  } else if (season === 'autumn') {
    // Extra harvest hay bale & cute plump decorative pumpkins beside barn!
    if (withFarRightProps) drawHayBale(1086, 458, 46, 24);
    drawDecorativePumpkin(ctx, 126, 474, 1.05);
    drawDecorativePumpkin(ctx, 148, 478, 0.78);
    if (withFarRightProps) drawDecorativePumpkin(ctx, 1084, 478, 0.95);
    if (withFarRightProps) drawDecorativePumpkin(ctx, 1110, 480, 0.75);
  } else if (season === 'spring') {
    // Blooming spring wildflowers clustered around the barn & hay bales
    for (const [fx, fy, col] of [
      [120, 484, '#f472b6'],
      [138, 487, '#fef08a'],
      [154, 484, '#fbcfe8'],
      [310, 485, '#f472b6'],
      [328, 488, '#ffffff'],
    ] as [number, number, string][]) {
      drawTinyFlower(ctx, fx, fy, col, '#facc15', '#22c55e', 0);
    }
  } else if (season === 'summer') {
    // Tall blooming summer sunflowers beside the barn & windmill!
    for (const [sx, sy] of [
      [118, 476],
      [134, 478],
      ...(withFarRightProps ? ([[1094, 474], [1112, 478]] as [number, number][]) : []),

    ]) {
      const sway = Math.round(Math.sin(timeMs / 920 + sx) * 1);
      rect(ctx, sx - 1, sy - 24, 3, 25, '#15803d');
      fillPixelEllipse(ctx, sx - 5, sy - 10, 4, 2, '#22c55e');
      fillPixelEllipse(ctx, sx + 5, sy - 14, 4, 2, '#22c55e');
      fillPixelEllipse(ctx, sx + sway, sy - 26, 8, 8, '#f59e0b');
      fillPixelEllipse(ctx, sx + sway, sy - 26, 6, 6, '#facc15');
      fillPixelEllipse(ctx, sx + sway, sy - 26, 3, 3, '#451a03');
    }
  }

  // Rustic Wooden Watering Trough & Leaning Pitchfork (right of barn)
  drawWoodPlanks(ctx, 344, 458, 44, 22, '#7c4d2b', '#23140e', false, 7, 81);
  if (season === 'winter') {
    rect(ctx, 348, 460, 36, 5, '#bae6fd');
    rect(ctx, 352, 461, 22, 2, '#ffffff');
  } else {
    rect(ctx, 348, 460, 36, 5, '#0284c7');
    rect(ctx, 352, 461, 18, 2, '#7dd3fc');
  }
  // Leaning iron pitchfork against right barn wall
  drawPixelLine(ctx, 356, 408, 346, 466, '#9a6338', 3);
  rect(ctx, 350, 396, 14, 3, '#3f3f46');
  rect(ctx, 350, 386, 2, 12, '#71717a');
  rect(ctx, 356, 385, 2, 13, '#a1a1aa');
  rect(ctx, 362, 386, 2, 12, '#71717a');

}

function drawHiResWindmillCore(
  ctx: CanvasRenderingContext2D,
  season: TownSeason,
  timeMs: number
): void {
  // =========================================================================
  //  2. TAPERED DUTCH STONE & TIMBER WINDMILL (x=956..1084, y=200..480)
  // =========================================================================
  ctx.save();
  ctx.globalAlpha = 0.28;
  fillPixelEllipse(ctx, 1020, 478, 70, 14, '#0d1a0f');
  ctx.restore();

  // Tapered cylindrical tower (y=252..480)
  for (let y = 252; y < 480; y += 2) {
    const t = (y - 252) / 228;
    const halfW = Math.round(40 + t * 20);
    const isStoneBase = y >= 400;
    rect(ctx, 1020 - halfW - 2, y, halfW * 2 + 4, 2, '#23140e');
    if (isStoneBase) {
      // Staggered chiseled stone masonry courses with cylindrical shading & mortar crevices
      const course = Math.floor((y - 400) / 10);
      const rowInCourse = (y - 400) % 10;
      const stag = (course % 2) * 7;
      for (let dx = -halfW; dx < halfW; dx += 14) {
        const bx = dx + (dx > -halfW ? stag % 14 : 0);
        const startX = Math.max(-halfW, bx - (bx > dx ? 14 : 0));
        const sw = Math.min(13, halfW - startX);
        if (sw <= 0) continue;
        const shadeFactor = -0.24 * (startX / halfW) + (hash2d(startX + course * 11, course + 5) - 0.5) * 0.2;
        const sCol = shadeHex('#8f8880', shadeFactor);
        if (rowInCourse === 0) {
          rect(ctx, 1020 + startX, y, sw, 2, '#292524');
        } else {
          rect(ctx, 1020 + startX, y, sw, 2, sCol);
          if (rowInCourse === 2 && sw >= 5) {
            rect(ctx, 1020 + startX + 1, y, sw - 2, 1, shadeHex(sCol, 0.22)); // chiseled top bevel
          }
          if (sw >= 6 && startX + sw < halfW) {
            rect(ctx, 1020 + startX + sw - 1, y, 1, 2, '#292524'); // vertical mortar seam
          }
        }
      }
    } else {
      // Warm weathered plaster/timber tower body with cylindrical shading & stone quoins
      for (let dx = -halfW; dx < halfW; dx += 4) {
        const cw = Math.min(4, halfW - dx);
        const lum = -0.24 * (dx / halfW) + (hash2d(dx, y >> 2) - 0.5) * 0.08;
        rect(ctx, 1020 + dx, y, cw, 2, shadeHex('#d4a373', lum));
      }
      // Subtle weathered plaster masonry patches peeking through stucco
      if (y % 18 === 6 && hash2d(y, 1020) > 0.45) {
        const patchX = 1020 + Math.round((hash2d(y, 1021) - 0.5) * halfW * 1.1);
        rect(ctx, patchX, y, 8, 4, '#a68260');
        rect(ctx, patchX + 1, y + 1, 6, 2, '#8c694a');
      }
      // Horizontal dark timber strapping rings
      if (y === 296 || y === 348 || y === 396) {
        rect(ctx, 1020 - halfW, y, halfW * 2, 4, '#593318');
        rect(ctx, 1020 - halfW, y, halfW * 2, 1, '#8c5a35');
      }
    }
  }
  // Curved conical roof overhang cast shadow across top of cylindrical windmill tower (y=252..265)
  ctx.save();
  ctx.globalAlpha = 0.38;
  for (let dx = -42; dx <= 42; dx += 2) {
    const arcDrop = Math.round(Math.cos((dx / 42) * (Math.PI * 0.5)) * 7);
    rect(ctx, 1020 + dx, 252, 2, 7 + arcDrop, '#1a0c06');
  }
  ctx.restore();

  // Arched Oak Windmill Entry Door (x=998..1042, y=396..478)
  fillRoundedPixelRect(ctx, 996, 396, 48, 82, 18, '#44403c');
  fillRoundedPixelRect(ctx, 1000, 400, 40, 76, 15, '#6b3a1c');
  for (let dx = 1008; dx < 1036; dx += 8) {
    rect(ctx, dx, 406, 1, 68, '#3b1d0b');
  }
  rect(ctx, 1002, 426, 14, 4, '#18181b');
  rect(ctx, 1002, 456, 14, 4, '#18181b');
  rect(ctx, 1030, 438, 4, 6, '#facc15');
  drawBevelPanel(ctx, 992, 474, 56, 8, '#a8a29e', '#292524', 2);

  // Small Round Upper Porthole Window (cx=1020, cy=324)
  fillPixelEllipse(ctx, 1020, 324, 15, 15, '#23140e');
  fillPixelEllipse(ctx, 1020, 324, 13, 13, '#593318');
  fillPixelEllipse(ctx, 1020, 324, 9, 9, '#fde047');
  fillPixelEllipse(ctx, 1018, 322, 5, 4, '#fef9c3');
  rect(ctx, 1019, 314, 2, 20, '#4a2812');
  rect(ctx, 1010, 323, 20, 2, '#4a2812');

  // Tiled Conical Cap Roof (y=200..256)
  for (let row = 0; row < 5; row++) {
    const rw = 96 - row * 17;
    const rx = Math.round(1020 - rw / 2);
    const ry = 244 - row * 10;
    drawShingledRoofRow(ctx, rx, ry, rw, 11, '#a44835', '#8c3726', '#23140e', 14, row, season === 'winter' ? 0 : 0.05);
    if (season === 'winter') {
      drawSnowBlanketStrip(ctx, rx + 2, ry - 1, rw - 4, 8, 1020 + row * 13);
    }
  }
  if (season === 'winter') {
    drawIcicleFringe(ctx, 974, 1064, 255, 16, 1025);
  }
  // Brass cap finial
  rect(ctx, 1018, 190, 4, 14, '#ca8a04');
  px(ctx, 1019, 190, '#fef08a');

  // Smooth Rotating Lattice-Framed Canvas Windmill Sails (hub at 1020, 272)
  ctx.save();
  ctx.translate(1020, 272);
  ctx.rotate((timeMs / 2600) % (Math.PI * 2));
  for (let arm = 0; arm < 4; arm++) {
    ctx.rotate(Math.PI / 2);
    // Heavy tapered oak main stock
    rect(ctx, -5, 0, 10, 104, '#23140e');
    rect(ctx, -3, 2, 6, 100, '#6e3d1e');
    rect(ctx, -3, 2, 2, 98, '#9a6338');
    // Woven cream canvas sail panel framed by wooden lattice
    rect(ctx, 5, 18, 28, 78, '#3b2110');
    rect(ctx, 7, 20, 24, 74, '#fef3c7');
    rect(ctx, 7, 20, 8, 74, '#fffbeb');
    rect(ctx, 25, 20, 6, 74, '#e7d2a8');
    // Fine wooden lattice cross-slats
    for (let sy = 20; sy <= 94; sy += 12) {
      rect(ctx, 3, sy, 30, 2, '#593318');
    }
    rect(ctx, 19, 20, 2, 74, '#7c4d2b');
    rect(ctx, 31, 18, 3, 78, '#593318');
  }
  // Octagonal iron-bound hub
  fillPixelEllipse(ctx, 0, 0, 13, 13, '#18181b');
  fillPixelEllipse(ctx, 0, 0, 10, 10, '#7c4d2b');
  fillPixelEllipse(ctx, -2, -2, 6, 6, '#a36b3e');
  rect(ctx, -3, -3, 6, 6, '#3f3f46');
  px(ctx, -1, -1, '#d4d4d8');
  ctx.restore();

}

function drawHiResFarmCropsCore(
  ctx: CanvasRenderingContext2D,
  crops: number[],
  season: TownSeason,
  timeMs: number
): void {
  // =========================================================================
  //  3. RICH FURROWED SOIL CROP BEDS (x=392..896, y=400..544)
  // =========================================================================
  ctx.save();
  ctx.globalAlpha = 0.25;
  fillRoundedPixelRect(ctx, 388, 538, 514, 12, 4, '#0b1f14');
  ctx.restore();

  // Raised timber retaining frame
  drawWoodPlanks(ctx, 392, 400, 504, 144, '#754624', '#23140e', false, 12, 99);
  rect(ctx, 404, 412, 480, 120, '#4a2815');
  // Moist dark earth texture inside raised bed
  for (let i = 0; i < 90; i++) {
    const sx = 408 + Math.floor(hash2d(i, 311) * 472);
    const sy = 416 + Math.floor(hash2d(i, 312) * 112);
    rect(ctx, sx, sy, 3, 2, i % 3 === 0 ? '#5c341d' : '#381d0e');
  }
  // Corner timber posts with iron brackets
  for (const [px0, py0] of [
    [388, 396],
    [886, 396],
    [388, 532],
    [886, 532],
  ]) {
    drawBevelPanel(ctx, px0, py0, 14, 14, '#8f5830', '#23140e', 2);
    rect(ctx, px0 + 4, py0 + 4, 6, 6, '#3f3f46');
  }

  // Cute Mini Pixel Scarecrow at upper-left corner of garden (x=394..432, y=342..412)
  rect(ctx, 410, 366, 6, 46, '#593318');
  rect(ctx, 394, 378, 38, 5, '#593318');
  // Patched plaid shirt & dangling straw wisps
  drawBevelPanel(ctx, 402, 374, 22, 24, '#2563eb', '#172554', 2);
  rect(ctx, 404, 382, 18, 2, '#60a5fa');
  rect(ctx, 412, 376, 2, 20, '#60a5fa');
  rect(ctx, 405, 388, 6, 6, '#dc2626'); // cute red patch
  rect(ctx, 391, 378, 5, 7, '#facc15'); // left sleeve straw
  rect(ctx, 430, 378, 5, 7, '#facc15'); // right sleeve straw
  // Burlap head with stitched smile
  fillPixelEllipse(ctx, 413, 366, 8, 8, '#451a03');
  fillPixelEllipse(ctx, 413, 366, 6, 6, '#d6b483');
  px(ctx, 410, 364, '#18181b');
  px(ctx, 416, 364, '#18181b');
  rect(ctx, 411, 369, 4, 1, '#451a03');
  // Floppy straw hat with red ribbon
  fillPixelEllipse(ctx, 413, 359, 15, 4, '#78350f');
  fillPixelEllipse(ctx, 413, 358, 13, 3, '#eab308');
  drawBevelPanel(ctx, 405, 348, 16, 10, '#facc15', '#78350f', 2);
  rect(ctx, 406, 355, 14, 3, '#dc2626');
  if (season === 'winter') {
    // Cozy snow cap on scarecrow hat & frosted crop bed timber rim!
    fillPixelEllipse(ctx, 413, 347, 9, 4, '#dbeafe');
    fillPixelEllipse(ctx, 412, 346, 7, 3, '#ffffff');
    drawSnowBlanketStrip(ctx, 396, 397, 496, 6, 396);
  } else if (season === 'autumn') {
    // Fallen autumn leaves nestled along the raised crop bed & barn yard
    for (let i = 0; i < 16; i++) {
      const lx = 340 + Math.floor(hash2d(i, 651) * 620);
      const ly = i % 2 === 0 ? 394 + Math.floor(hash2d(i, 652) * 8) : 546 + Math.floor(hash2d(i, 652) * 14);
      drawFallenLeaf(ctx, lx, ly, i % 2 === 0 ? '#dc2626' : '#eab308', '#fef08a', i);
    }
  }

  // 6 Crop Plots (col=0..2, row=0..1, cx = 424 + col*156, cy = 424 + row*60, 124x44)
  crops.forEach((stage, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const cx = 424 + col * 156;
    const cy = 424 + row * 60;

    drawBevelPanel(ctx, cx, cy, 124, 44, '#5c341d', '#291408', 2);
    // 4 sculpted soil furrows with sunlit crests & damp crevices
    for (let f = 0; f < 4; f++) {
      const fy = cy + 7 + f * 9;
      rect(ctx, cx + 6, fy, 112, 3, '#3b1e0e');
      rect(ctx, cx + 6, fy + 3, 112, 2, '#734427');
      if (f % 2 === 0) {
        rect(ctx, cx + 14 + f * 12, fy + 1, 6, 1, '#93c5fd'); // subtle moisture glint
      }
    }

    // 3 sculpted hi-res crops per plot
    for (let p = 0; p < 3; p++) {
      drawHiResCrop(ctx, cx + 26 + p * 36, cy + 19, idx, stage, timeMs);
    }
  });

  // Vintage Galvanized Watering Can sitting at lower-right garden corner
  drawBevelPanel(ctx, 858, 520, 22, 22, '#64748b', '#1e293b', 2);
  rect(ctx, 862, 524, 5, 14, '#cbd5e1');
  rect(ctx, 862, 514, 14, 6, '#475569'); // top handle
  rect(ctx, 864, 516, 10, 4, '#4a2815');
  drawPixelLine(ctx, 858, 534, 846, 522, '#64748b', 4); // spout
  fillPixelEllipse(ctx, 844, 520, 4, 4, '#94a3b8'); // rose head

  // =========================================================================
  //  4. ANIMATED FEATHERED PIXEL HEN & TINY YELLOW CHICK (x=904..948, y=506..544)
  // =========================================================================
  const peckCycle = (timeMs % 2400) / 2400;
  const isPecking = peckCycle > 0.65 && peckCycle < 0.85;
  const bob = Math.floor(timeMs / 420) % 2;
  const hx = 924;
  const hy = 528 + (isPecking ? 3 : bob);

  // Hen ground shadow & slender orange legs
  ctx.save();
  ctx.globalAlpha = 0.25;
  fillPixelEllipse(ctx, hx + 2, 543, 16, 4, '#0b1f14');
  ctx.restore();
  rect(ctx, hx - 3, 536, 2, 7, '#f97316');
  rect(ctx, hx + 5, 536, 2, 7, '#ea580c');
  rect(ctx, hx - 6, 542, 6, 2, '#f97316');
  rect(ctx, hx + 3, 542, 6, 2, '#ea580c');

  // Plump feathered hen body
  fillPixelEllipse(ctx, hx + 2, hy, 15, 11, '#23140e');
  fillPixelEllipse(ctx, hx + 2, hy, 13, 9, '#f8fafc');
  fillPixelEllipse(ctx, hx + 4, hy + 3, 10, 5, '#e2e8f0');
  // Layered shaded wing feathers
  fillPixelEllipse(ctx, hx + 4, hy + 1, 8, 5, '#cbd5e1');
  rect(ctx, hx, hy - 1, 8, 2, '#ffffff');
  rect(ctx, hx + 2, hy + 2, 8, 2, '#94a3b8');
  // Lifted tail plumes on right
  rect(ctx, hx + 13, hy - 10, 7, 10, '#23140e');
  rect(ctx, hx + 14, hy - 9, 5, 8, '#f1f5f9');
  rect(ctx, hx + 16, hy - 11, 4, 5, '#ffffff');
  // Hen head (dips down when pecking!)
  const headX = hx - 10;
  const headY = hy - (isPecking ? 2 : 9);
  fillPixelEllipse(ctx, headX, headY, 8, 8, '#23140e');
  fillPixelEllipse(ctx, headX, headY, 6, 6, '#ffffff');
  // Bright red scalloped comb & wattle
  rect(ctx, headX - 3, headY - 10, 3, 4, '#ef4444');
  rect(ctx, headX, headY - 11, 3, 5, '#dc2626');
  rect(ctx, headX + 3, headY - 9, 2, 3, '#ef4444');
  rect(ctx, headX - 4, headY + 4, 3, 4, '#dc2626');
  // Sharp orange beak & dark eye
  rect(ctx, headX - 10, headY - 1, 5, 3, '#f97316');
  rect(ctx, headX - 9, headY - 1, 3, 1, '#fde047');
  rect(ctx, headX - 3, headY - 2, 2, 2, '#18181b');
  px(ctx, headX - 3, headY - 2, '#ffffff');

  // Tiny Hopping Yellow Baby Chick right beside her
  const hopPhase = Math.max(0, Math.sin(timeMs / 240));
  const chickHop = hopPhase > 0.55 ? -Math.round((hopPhase - 0.55) * 14) : 0;
  const cx0 = 955;
  const cy0 = 536 + chickHop;
  ctx.save();
  ctx.globalAlpha = 0.24;
  fillPixelEllipse(ctx, cx0, 544, 7, 2, '#0b1f14');
  ctx.restore();
  rect(ctx, cx0 - 2, 540 + Math.round(chickHop * 0.5), 1, 4, '#f97316');
  rect(ctx, cx0 + 2, 540 + Math.round(chickHop * 0.5), 1, 4, '#f97316');
  fillPixelEllipse(ctx, cx0, cy0, 7, 6, '#422006');
  fillPixelEllipse(ctx, cx0, cy0, 5, 4, '#facc15');
  rect(ctx, cx0 - 3, cy0 - 3, 4, 2, '#fef08a');
  rect(ctx, cx0 - 7, cy0, 3, 2, '#f97316'); // tiny beak
  px(ctx, cx0 - 3, cy0 - 1, '#18181b'); // bead eye
  rect(ctx, cx0 + 1, cy0, 3, 2, '#eab308'); // tiny wing

}

function drawHiResTrainCore(
  ctx: CanvasRenderingContext2D,
  trainProgress: number | null,
  trainDocked: boolean,
  isK404Visual: boolean,
  isEerieK404: boolean,
  skyMode: 'day' | 'sunset' | 'night',
  timeMs: number
): void {
  // =========================================================================
  //  3. VINTAGE STEAM LOCOMOTIVE OR ULTRA-COOL K404 ASTRAL PHANTOM EXPRESS
  // =========================================================================
  if (trainProgress !== null) {
    const tx = Math.round(trainProgress * 4);
    const ty = 344;
    const wheelAng = trainDocked ? 0 : (timeMs / 95) % (Math.PI * 2);

    const coachBody = isK404Visual ? (isEerieK404 ? '#1e1b4b' : '#171133') : '#1d4ed8';
    const coachHi = isK404Visual ? (isEerieK404 ? '#4338ca' : '#7c3aed') : '#3b82f6';
    const coachStripeA = isK404Visual ? (isEerieK404 ? '#c084fc' : '#f59e0b') : '#fef3c7';
    const coachStripeB = isK404Visual ? (isEerieK404 ? '#f43f5e' : '#38bdf8') : '#eab308';
    const winGlass = isK404Visual ? (isEerieK404 ? '#a855f7' : '#e879f9') : '#fde047';
    const winCore = isK404Visual ? (isEerieK404 ? '#f5d0fe' : '#fef08a') : '#fef9c3';
    const locoCab = isK404Visual ? (isEerieK404 ? '#1e1338' : '#1b1035') : '#b91c1c';
    const locoBoiler = isK404Visual ? (isEerieK404 ? '#2e1065' : '#24144a') : '#991b1b';
    const locoHi = isK404Visual ? (isEerieK404 ? '#7e22ce' : '#9333ea') : '#dc2626';
    const locoSpec = isK404Visual ? (isEerieK404 ? '#d8b4fe' : '#38bdf8') : '#f87171';
    const wheelRim = isK404Visual ? (isEerieK404 ? '#a855f7' : '#f59e0b') : '#dc2626';
    const beamCol = isK404Visual ? (isEerieK404 ? '#c084fc' : '#38bdf8') : '#fef08a';

    // 2 Passenger Coaches
    for (const ox of [0, 164]) {
      const cx0 = tx + ox;
      // Curved clerestory roof
      fillRoundedPixelRect(ctx, cx0 - 2, ty + 20, 154, 14, 6, '#09090b');
      fillRoundedPixelRect(ctx, cx0 + 2, ty + 22, 146, 8, 4, isK404Visual ? '#312e81' : '#334155');
      rect(ctx, cx0 + 16, ty + 16, 118, 6, isK404Visual ? '#f59e0b' : '#1e293b');
      if (isK404Visual) {
        rect(ctx, cx0 + 20, ty + 18, 110, 2, isEerieK404 ? '#e879f9' : '#fef08a');
      }
      // Body with waist stripe
      drawBevelPanel(ctx, cx0, ty + 30, 150, 74, coachBody, '#09090b', 2);
      rect(ctx, cx0 + 2, ty + 32, 146, 6, coachHi);
      rect(ctx, cx0 + 2, ty + 74, 146, 6, coachStripeA);
      rect(ctx, cx0 + 2, ty + 80, 146, 2, coachStripeB);
      if (isK404Visual && !isEerieK404) {
        // Twinkling astral gold star studs along K404 Express hull
        for (let st = 0; st < 6; st++) {
          const sx = cx0 + 14 + st * 24;
          const tw = Math.sin(timeMs * 0.008 + st + ox) > 0;
          rect(ctx, sx, ty + 88, 3, 3, tw ? '#fef08a' : '#38bdf8');
        }
      }
      // 3 glowing framed passenger windows with silhouettes & warm layered coach window glow!
      const coachGlowBoost = trainDocked ? (skyMode === 'day' ? 0.16 : 0.3) : skyMode === 'day' ? 0.08 : 0.2;
      const coachGlowCol = isK404Visual ? (isEerieK404 ? '#c084fc' : '#fef08a') : '#fde047';
      const winShimmer = 0.9 + 0.1 * Math.sin(timeMs / 480 + ox * 0.05);
      for (let w = 0; w < 3; w++) {
        const wx = cx0 + 16 + w * 42;
        // Skip middle window glow on Coach 2 when docked because the open boarding doorway occupies it
        const coveredByDoor = trainDocked && ox === 164 && w === 1;
        drawBevelPanel(ctx, wx, ty + 40, 34, 28, isK404Visual ? '#ca8a04' : '#593318', '#09090b', 2);
        rect(ctx, wx + 4, ty + 44, 26, 20, winGlass);
        rect(ctx, wx + 6, ty + 46, 22, 9, winCore);
        if (trainDocked && !coveredByDoor) {
          // Cozy warm interior lamp valance glow at top of docked coach window
          rect(ctx, wx + 10, ty + 45, 14, 3, '#ffffff');
        }
        if ((w + ox) % 2 === 0) {
          fillPixelEllipse(ctx, wx + 17, ty + 55, 4, 4, isK404Visual ? '#1e1b4b' : '#78350f');
          rect(ctx, wx + 11, ty + 59, 12, 5, isK404Visual ? '#1e1b4b' : '#78350f');
        }
        drawPixelLine(ctx, wx + 6, ty + 62, wx + 14, ty + 48, '#ffffff', 1);
        if (!coveredByDoor) {
          drawPixelGlow(ctx, wx + 17, ty + 54, trainDocked ? 28 : 20, coachGlowCol, coachGlowBoost * winShimmer);
          // Subtle warm light spill down onto the lower coach wall & platform when docked
          if (trainDocked) {
            ctx.save();
            ctx.globalAlpha = (skyMode === 'day' ? 0.1 : 0.2) * winShimmer;
            rect(ctx, wx + 2, ty + 102, 30, 12, coachGlowCol);
            ctx.restore();
          }
        }
      }
      // Brass entry handrails & flexible coupler
      rect(ctx, cx0 + 4, ty + 42, 2, 52, '#facc15');
      rect(ctx, cx0 + 144, ty + 42, 2, 52, '#facc15');
      // When docked at platform, Coach 2 opens its illuminated boarding doorway & brass step!
      if (trainDocked && ox === 164) {
        const doorPulse = 0.72 + 0.28 * Math.sin(timeMs * 0.006);
        drawBevelPanel(ctx, cx0 + 56, ty + 36, 38, 66, '#09090b', isK404Visual ? '#facc15' : '#eab308', 2);
        rect(ctx, cx0 + 60, ty + 40, 30, 58, isK404Visual ? (isEerieK404 ? '#4c1d95' : '#312e81') : '#fef3c7');
        rect(ctx, cx0 + 64, ty + 44, 22, 48, isK404Visual ? (isEerieK404 ? '#c084fc' : '#fef08a') : '#fffbeb');
        // Warm welcome light spill down onto the platform edge
        ctx.save();
        ctx.globalAlpha = 0.28 * doorPulse;
        rect(ctx, cx0 + 54, ty + 98, 42, 22, isK404Visual ? (isEerieK404 ? '#c084fc' : '#fde047') : '#fef08a');
        ctx.restore();
        // Lowered brass boarding step + pulsing emerald/gold indicator lamp above door
        drawBevelPanel(ctx, cx0 + 58, ty + 100, 34, 8, isK404Visual ? '#ca8a04' : '#78350f', '#09090b', 1);
        rect(ctx, cx0 + 60, ty + 102, 30, 2, '#fef08a');
        rect(ctx, cx0 + 71, ty + 30, 8, 5, isK404Visual ? (isEerieK404 ? '#f43f5e' : '#38bdf8') : '#22c55e');
        rect(ctx, cx0 + 73, ty + 31, 4, 3, '#ffffff');
      }
      rect(ctx, cx0 + 150, ty + 38, 14, 62, '#18181b');
      rect(ctx, cx0 + 154, ty + 42, 6, 54, '#3f3f46');
      // Bogie undercarriage & wheels
      rect(ctx, cx0 + 8, ty + 104, 134, 10, '#18181b');
      drawSpokedWheel(ctx, cx0 + 28, ty + 112, 10, isK404Visual ? '#ca8a04' : '#3f3f46', wheelAng);
      drawSpokedWheel(ctx, cx0 + 54, ty + 112, 10, isK404Visual ? '#ca8a04' : '#3f3f46', wheelAng);
      drawSpokedWheel(ctx, cx0 + 96, ty + 112, 10, isK404Visual ? '#ca8a04' : '#3f3f46', wheelAng);
      drawSpokedWheel(ctx, cx0 + 122, ty + 112, 10, isK404Visual ? '#ca8a04' : '#3f3f46', wheelAng);
    }

    // Steam Locomotive (ox = 328)
    const lx = tx + 328;
    // Billowing steam or violet-gold stardust plumes from smokestack (extra-cozy layered idle puffs when docked!)
    const puffCount = trainDocked ? 8 : 6;
    for (let s = 0; s < puffCount; s++) {
      const prog = ((timeMs / (trainDocked ? 2100 : 860) + s / puffCount) % 1);
      const sx = trainDocked
        ? Math.round(lx + 112 + Math.sin(prog * 6.5 + s * 1.2) * (6 + prog * 8) - prog * 18)
        : Math.round(lx + 110 - prog * 108);
      const sy = Math.round(ty - 14 - prog * (trainDocked ? 74 : 52));
      const sr = Math.round((trainDocked ? 6 : 10) + prog * (trainDocked ? 16 : 18));
      const puffAlpha = trainDocked
        ? Math.sin(prog * Math.PI) * (isK404Visual ? 0.82 : 0.76)
        : (1 - prog) * (isK404Visual ? 0.85 : 0.78);
      ctx.save();
      ctx.globalAlpha = puffAlpha;
      fillPixelEllipse(
        ctx,
        sx + 1,
        sy + 2,
        sr,
        Math.round(sr * 0.74),
        isK404Visual ? (isEerieK404 ? '#581c87' : '#6366f1') : '#cbd5e1'
      );
      fillPixelEllipse(
        ctx,
        sx,
        sy,
        sr,
        Math.round(sr * 0.68),
        isK404Visual ? (isEerieK404 ? '#c084fc' : '#e879f9') : '#f8fafc'
      );
      // Crisp bright sunlit highlight cap on each curling puff
      fillPixelEllipse(
        ctx,
        sx - 2,
        sy - 2,
        Math.max(3, Math.round(sr * 0.55)),
        Math.max(2, Math.round(sr * 0.42)),
        isK404Visual ? '#fef08a' : '#ffffff'
      );
      if (isK404Visual) {
        rect(ctx, sx - 2, sy - 2, 4, 4, '#fef08a');
      }
      ctx.restore();
    }
    // Delicate secondary idle steam wisp drifting lazily from the brass steam dome when docked
    if (trainDocked) {
      for (let d = 0; d < 3; d++) {
        const dp = ((timeMs / 1700 + d / 3) % 1);
        const dx = Math.round(lx + 87 + Math.sin(dp * 5 + d) * 4 - dp * 8);
        const dy = Math.round(ty + 10 - dp * 28);
        ctx.save();
        ctx.globalAlpha = Math.sin(dp * Math.PI) * 0.52;
        fillPixelEllipse(ctx, dx, dy, Math.round(3 + dp * 5), Math.round(2 + dp * 3), isK404Visual ? '#e879f9' : '#ffffff');
        ctx.restore();
      }
    }

    // Engineer's cab (rear of locomotive)
    drawBevelPanel(ctx, lx - 4, ty + 10, 62, 8, '#18181b', '#09090b', 2);
    drawBevelPanel(ctx, lx, ty + 16, 54, 88, locoCab, '#09090b', 2);
    drawBevelPanel(ctx, lx + 12, ty + 28, 30, 28, winGlass, '#09090b', 2);
    rect(ctx, lx + 16, ty + 32, 22, 12, winCore);
    if (trainDocked || skyMode !== 'day') {
      drawPixelGlow(
        ctx,
        lx + 27,
        ty + 42,
        24,
        isK404Visual ? (isEerieK404 ? '#c084fc' : '#fef08a') : '#fde047',
        trainDocked ? 0.24 : 0.16
      );
    }
    if (isK404Visual) {
      // Glowing K404 numberplate on cab side
      drawBevelPanel(ctx, lx + 6, ty + 66, 42, 18, '#09090b', '#f59e0b', 1);
      ctx.fillStyle = isEerieK404 ? '#f43f5e' : '#38bdf8';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('K404', lx + 27, ty + 79);
    }
    // Cylindrical boiler
    drawBevelPanel(ctx, lx + 54, ty + 32, 76, 62, locoBoiler, '#09090b', 2);
    rect(ctx, lx + 56, ty + 36, 72, 10, locoHi);
    rect(ctx, lx + 56, ty + 38, 72, 3, locoSpec);
    // Gleaming brass boiler bands & steam dome
    for (const bx of [lx + 72, lx + 98, lx + 120]) {
      rect(ctx, bx, ty + 32, 5, 62, '#ca8a04');
      rect(ctx, bx + 1, ty + 34, 2, 58, '#fef08a');
    }
    fillRoundedPixelRect(ctx, lx + 76, ty + 14, 22, 22, 8, '#ca8a04');
    fillRoundedPixelRect(ctx, lx + 80, ty + 16, 10, 14, 4, '#fde047');
    // Flared iron smokestack
    drawBevelPanel(ctx, lx + 104, ty - 4, 16, 38, '#27272a', '#09090b', 2);
    drawBevelPanel(ctx, lx + 100, ty - 10, 24, 10, isK404Visual ? '#ca8a04' : '#3f3f46', '#09090b', 2);
    // Brass headlamp & radiant beam ahead
    drawBevelPanel(ctx, lx + 126, ty + 42, 10, 14, '#eab308', '#422006', 2);
    rect(ctx, lx + 132, ty + 44, 4, 10, isK404Visual ? '#e0f2fe' : '#fef9c3');
    ctx.save();
    for (let dx = 0; dx < (isK404Visual ? 108 : 84); dx += 3) {
      const spread = Math.round(6 + dx * 0.3);
      ctx.globalAlpha = (isK404Visual ? 0.34 : 0.24) * (1 - dx / (isK404Visual ? 108 : 84));
      rect(ctx, lx + 136 + dx, ty + 49 - spread, 3, spread * 2, beamCol);
    }
    ctx.restore();
    // Slatted iron cowcatcher at front
    for (let c = 0; c < 5; c++) {
      drawPixelLine(ctx, lx + 128, ty + 90 + c * 4, lx + 146 - c * 2, ty + 116, isK404Visual ? '#eab308' : '#3f3f46', 2);
    }
    // Chassis & large spoked driving wheels + animated connecting rod
    rect(ctx, lx, ty + 94, 134, 16, '#18181b');
    drawSpokedWheel(ctx, lx + 26, ty + 110, 15, wheelRim, wheelAng);
    drawSpokedWheel(ctx, lx + 64, ty + 110, 15, wheelRim, wheelAng);
    drawSpokedWheel(ctx, lx + 106, ty + 114, 10, isK404Visual ? '#38bdf8' : '#71717a', wheelAng);
    const rodOffX = Math.round(Math.cos(wheelAng) * 6);
    const rodOffY = Math.round(Math.sin(wheelAng) * 6);
    drawPixelLine(
      ctx,
      lx + 26 + rodOffX,
      ty + 110 + rodOffY,
      lx + 64 + rodOffX,
      ty + 110 + rodOffY,
      isK404Visual ? '#fef08a' : '#e4e4e7',
      3
    );
  }

}

function drawHiResStationPavilionCore(
  ctx: CanvasRenderingContext2D,
  pal: { glow: string },
  skyMode: 'day' | 'sunset' | 'night',
  season: TownSeason,
  timeMs: number,
  trainCleared: boolean,
  isK404Visual: boolean,
  isEerieK404: boolean
): void {
  // =========================================================================
  //  5. COUNTRYSIDE TIMBER STATION PAVILION (x=308..756, y=240..496)
  // =========================================================================
  // Cedar vertical boarding & darker lower wainscoting (x=336..728, y=298..496)
  drawWoodPlanks(ctx, 336, 298, 392, 198, '#cfa06b', '#3b2110', true, 16, 610);
  // Darker horizontal wainscoting along lower wall (y=432..496)
  drawWoodPlanks(ctx, 338, 432, 388, 64, '#8f5a32', '#3b2110', false, 12, 611);
  rect(ctx, 336, 430, 392, 4, '#593318');
  rect(ctx, 336, 430, 392, 1, '#b8824e');
  // Grounded fieldstone plinth strip along pavilion wall base (y=484..496)
  drawFieldstoneWall(ctx, 336, 484, 392, 12, '#8c857d', '#292524', 22, 6, 612, false);
  rect(ctx, 336, 483, 392, 2, '#c7c1b9');

  // Heavy structural timber support columns with knee-braces
  for (const colX of [334, 716]) {
    drawWoodPlanks(ctx, colX, 298, 16, 198, '#784624', '#23140e', true, 8, colX);
    drawBevelPanel(ctx, colX - 2, 482, 20, 14, '#8c857d', '#292524', 2);
  }
  drawPixelLine(ctx, 350, 324, 374, 302, '#593318', 5);
  drawPixelLine(ctx, 716, 324, 692, 302, '#593318', 5);

  // Crisp 12px eaves cast shadow band beneath cobalt-blue roof overhang across cedar walls & columns (y=302..314)
  ctx.save();
  ctx.globalAlpha = 0.36;
  rect(ctx, 334, 302, 398, 12, '#1a0c06');
  ctx.restore();

  // Layered Cobalt-Blue Tiled Pitched Roof (x=308..756, y=240..304)
  for (let row = 0; row < 6; row++) {
    const rw = 448 - row * 24;
    const rx = Math.round(532 - rw / 2);
    const ry = 290 - row * 10;
    drawShingledRoofRow(
      ctx,
      rx,
      ry,
      rw,
      11,
      '#1e3a8a',
      '#2563eb',
      '#0f172a',
      18,
      row,
      0
    );
    if (season === 'winter') {
      drawSnowBlanketStrip(ctx, rx + 2, ry - 1, rw - 4, 9, 532 + row * 19);
    }
  }
  // Angled blue-roof gable fascia trim flanking both pitched roof slopes
  drawPixelLine(ctx, 396, 240, 308, 300, '#0f172a', 7);
  drawPixelLine(ctx, 397, 240, 309, 300, '#3b82f6', 4);
  drawPixelLine(ctx, 397, 239, 309, 299, '#93c5fd', 1);
  drawPixelLine(ctx, 668, 240, 756, 300, '#0f172a', 7);
  drawPixelLine(ctx, 667, 240, 755, 300, '#3b82f6', 4);
  drawPixelLine(ctx, 667, 239, 755, 299, '#93c5fd', 1);
  // Curved cobalt ridge cap & finials
  drawBevelPanel(ctx, 396, 236, 272, 10, '#1d4ed8', '#0f172a', 2);
  rect(ctx, 400, 238, 264, 2, '#93c5fd');
  drawBevelPanel(ctx, 392, 232, 10, 12, '#1e3a8a', '#0f172a', 2);
  drawBevelPanel(ctx, 662, 232, 10, 12, '#1e3a8a', '#0f172a', 2);
  if (season === 'winter') {
    drawSnowBlanketStrip(ctx, 394, 232, 276, 8, 394);
  }

  // Overhanging timber rafters & warm hanging brass eaves lanterns
  for (let rx = 318; rx <= 744; rx += 22) {
    rect(ctx, rx, 302, 6, 7, '#4a2812');
  }
  if (season === 'winter') {
    // Hanging crystal icicles along station roof eaves (keeping center signboard clear!)
    drawIcicleFringe(ctx, 312, 404, 303, 14, 312);
    drawIcicleFringe(ctx, 660, 748, 303, 14, 660);
  }
  for (let li = 0; li < 2; li++) {
    const lx = li === 0 ? 356 : 708;
    const eavesPulse = 0.24 + Math.sin(timeMs / 440 + li * 1.9) * 0.05;
    rect(ctx, lx - 1, 302, 2, 8, '#18181b');
    drawPixelGlow(ctx, lx, 318, skyMode === 'night' ? 36 : 28, '#fde047', skyMode === 'night' ? eavesPulse * 1.25 : eavesPulse);
    drawBevelPanel(ctx, lx - 6, 310, 12, 14, '#f59e0b', '#18181b', 2);
    rect(ctx, lx - 3, 313, 6, 8, '#fef9c3');
    rect(ctx, lx - 1, 315, 2, 4, '#ffffff');
    if (season === 'winter') {
      rect(ctx, lx - 6, 308, 12, 3, '#dbeafe');
      rect(ctx, lx - 4, 307, 8, 2, '#ffffff');
    }
  }

  // Crisp Framed "东东森林站" Station Signboard (x=412..652, y=276..324)
  drawBevelPanel(ctx, 412, 276, 240, 48, '#1e3a8a', '#0f172a', 2);
  drawBevelPanel(ctx, 418, 282, 228, 36, '#ffffff', '#1e3a8a', 2);
  rect(ctx, 422, 286, 220, 2, '#93c5fd');
  rect(ctx, 422, 312, 220, 2, '#93c5fd');
  // Tiny 5-petal sakura emblem on left
  const skX = 442;
  const skY = 300;
  for (const [ox, oy] of [
    [0, -5],
    [5, -1],
    [3, 4],
    [-3, 4],
    [-5, -1],
  ]) {
    rect(ctx, skX + ox - 2, skY + oy - 2, 4, 4, '#f472b6');
    px(ctx, skX + ox - 1, skY + oy - 1, '#fbcfe8');
  }
  rect(ctx, skX - 1, skY - 1, 2, 2, '#facc15');
  // 4 brass corner bolts
  for (const [bx, by] of [
    [421, 285],
    [639, 285],
    [421, 311],
    [639, 311],
  ]) {
    rect(ctx, bx, by, 3, 3, '#ca8a04');
  }
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('东东森林站', 544, 301);
  ctx.textBaseline = 'alphabetic';

  // Hanging Antique Station Clock (cx=382, cy=362, r=18)
  fillPixelEllipse(ctx, 382, 362, 19, 19, '#23140e');
  fillPixelEllipse(ctx, 382, 362, 17, 17, '#ca8a04');
  fillPixelEllipse(ctx, 382, 362, 14, 14, '#fefce8');
  // 12, 3, 6, 9 ticks (animated hour & minute hands are rendered exclusively by sceneHiResDetails.ts)
  rect(ctx, 381, 350, 2, 3, '#1e293b');
  rect(ctx, 381, 371, 2, 3, '#1e293b');
  rect(ctx, 370, 361, 3, 2, '#1e293b');
  rect(ctx, 391, 361, 3, 2, '#1e293b');
  rect(ctx, 381, 361, 3, 3, '#b91c1c');

  // Cozy Arched Wooden Ticket Window + Koi-Density Owl Ticket Agent 阿彻 (x=416..514, y=342..414)
  fillRoundedPixelRect(ctx, 416, 342, 98, 72, 14, '#4a2812');
  const boothBg = !trainCleared
    ? skyMode === 'night'
      ? '#1e1338'
      : '#282438'
    : pal.glow;
  fillRoundedPixelRect(ctx, 422, 348, 86, 60, 11, boothBg);
  rect(
    ctx,
    426,
    352,
    78,
    18,
    !trainCleared ? (skyMode === 'night' ? '#3b1c63' : '#3f3856') : '#fef9c3'
  );

  // Koi-Density Furry Owl Ticket Agent 阿彻 inside the booth!
  const agentCx = 465;
  const agentBob = !trainCleared
    ? Math.round(Math.sin(timeMs * 0.0022) * 1)
    : Math.round(Math.sin(timeMs * 0.0045) * 1.5);
  const agentTilt = !trainCleared ? 2 : 0; // Eerie slight head tilt before K404 clear!
  const blink = Math.floor(timeMs / 260) % 19 === 0;

  // Shoulders & Conductor Uniform Coat
  rect(ctx, agentCx - 16, 390 + agentBob, 32, 18, !trainCleared ? '#1e293b' : '#1d4ed8');
  rect(ctx, agentCx - 14, 392 + agentBob, 28, 14, !trainCleared ? '#334155' : '#2563eb');
  // Gold brass buttons & collar
  rect(ctx, agentCx - 5, 390 + agentBob, 10, 4, !trainCleared ? '#94a3b8' : '#fef08a');
  rect(ctx, agentCx - 1, 395 + agentBob, 2, 2, '#facc15');
  rect(ctx, agentCx - 1, 400 + agentBob, 2, 2, '#facc15');
  if (trainCleared) {
    // Cheerful golden star stationmaster lapel badge
    rect(ctx, agentCx + 7, 394 + agentBob, 4, 4, '#facc15');
    px(ctx, agentCx + 8, 395 + agentBob, '#ffffff');
  }

  // Owl head & ear tufts
  const hx = agentCx + agentTilt;
  const hy = 374 + agentBob;
  fillPixelEllipse(ctx, hx, hy, 12, 11, !trainCleared ? '#475569' : '#92400e');
  fillPixelEllipse(ctx, hx, hy + 2, 9, 8, !trainCleared ? '#cbd5e1' : '#fde68a');
  // Pointed owl feather ear tufts
  rect(ctx, hx - 12, hy - 11, 5, 5, !trainCleared ? '#334155' : '#78350f');
  rect(ctx, hx + 7, hy - 11, 5, 5, !trainCleared ? '#334155' : '#78350f');

  // Conductor peaked cap (pulled low & shadowy when eerie!)
  drawBevelPanel(ctx, hx - 13, hy - 13, 26, 7, !trainCleared ? '#0f172a' : '#1e3a8a', '#09090b', 1);
  rect(ctx, hx - 15, hy - 7, 30, 3, '#09090b');
  rect(ctx, hx - 3, hy - 11, 6, 3, !trainCleared ? '#c084fc' : '#facc15'); // cap badge

  // Eyes & beak
  if (!trainCleared) {
    // Shadow cast under low cap brim + eerie pale amber glowing owl eyes
    rect(ctx, hx - 10, hy - 5, 20, 6, '#1e293b');
    if (!blink) {
      rect(ctx, hx - 6, hy - 2, 3, 3, skyMode === 'night' ? '#f59e0b' : '#fde047');
      rect(ctx, hx + 3, hy - 2, 3, 3, skyMode === 'night' ? '#f59e0b' : '#fde047');
      px(ctx, hx - 5, hy - 1, '#ffffff');
      px(ctx, hx + 4, hy - 1, '#ffffff');
    }
    rect(ctx, hx - 2, hy + 2, 4, 3, '#64748b');
    // Gently swinging violet 404 pocket watch on brass chain!
    const swing = Math.round(Math.sin(timeMs * 0.0038) * 5);
    drawPixelLine(ctx, agentCx + 15, 392, agentCx + 20 + swing, 401, '#ca8a04', 1);
    fillPixelEllipse(ctx, agentCx + 20 + swing, 403, 4, 4, '#7c3aed');
    rect(ctx, agentCx + 19 + swing, 402, 2, 2, '#f5d0fe');
    // Subtle eerie mist specks when unpurified (stronger at night)
    if (skyMode === 'night') {
      drawPixelGlow(ctx, agentCx, 384, 32, '#a855f7', 0.22);
      for (let m = 0; m < 4; m++) {
        const mx = 428 + Math.round(((timeMs * 0.015 + m * 22) % 74));
        const my = 398 - Math.round(Math.sin(timeMs * 0.003 + m * 1.7) * 8);
        ctx.save();
        ctx.globalAlpha = 0.42;
        rect(ctx, mx, my, 4, 2, '#c084fc');
        ctx.restore();
      }
    }
  } else {
    // Bright cheerful smiling eyes + rosy cheeks + waving golden departure flag!
    if (!blink) {
      rect(ctx, hx - 6, hy - 2, 3, 4, '#1e1b4b');
      rect(ctx, hx + 3, hy - 2, 3, 4, '#1e1b4b');
      px(ctx, hx - 6, hy - 2, '#ffffff');
      px(ctx, hx + 3, hy - 2, '#ffffff');
    } else {
      rect(ctx, hx - 6, hy, 4, 1, '#1e1b4b');
      rect(ctx, hx + 2, hy, 4, 1, '#1e1b4b');
    }
    rect(ctx, hx - 9, hy + 3, 3, 2, '#fb7185');
    rect(ctx, hx + 6, hy + 3, 3, 2, '#fb7185');
    rect(ctx, hx - 2, hy + 1, 4, 3, '#f59e0b');
    // Waving golden station flag on right
    const wave = Math.round(Math.sin(timeMs * 0.006) * 2);
    rect(ctx, agentCx + 18, 382 + wave, 2, 22, '#78350f');
    rect(ctx, agentCx + 20, 382 + wave, 11, 8, '#facc15');
    rect(ctx, agentCx + 22, 384 + wave, 7, 3, '#fef08a');
  }

  // Ticket bars & semicircular pass-through opening (drawn in front of agent cleanly)
  for (const bx of [432, 498]) {
    rect(ctx, bx, 350, 2, 56, '#4a2812');
  }
  fillPixelEllipse(ctx, 465, 408, 12, 9, '#23140e');
  // Protruding cedar counter shelf
  drawBevelPanel(ctx, 408, 408, 114, 10, '#7c4d2b', '#23140e', 2);
  rect(ctx, 456, 406, 18, 3, !trainCleared ? '#a855f7' : '#eab308'); // brass/violet ticket tray

  // Interactive Train-Switch Signboard & Timetable (x=532..584, y=348..408)
  drawBevelPanel(
    ctx,
    532,
    348,
    52,
    60,
    isK404Visual ? '#ca8a04' : '#593318',
    '#23140e',
    2
  );
  rect(ctx, 536, 352, 44, 52, isK404Visual ? '#130e24' : '#f8fafc');
  rect(
    ctx,
    538,
    354,
    40,
    12,
    isK404Visual ? (isEerieK404 ? '#9f1239' : '#7c3aed') : '#2563eb'
  );
  ctx.fillStyle = isK404Visual ? '#fef08a' : '#ffffff';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(isK404Visual ? 'K404' : '普通', 558, 363);
  for (let ly = 370; ly < 400; ly += 6) {
    rect(ctx, 540, ly, 12, 2, isK404Visual ? '#c084fc' : '#64748b');
    rect(ctx, 556, ly, 18, 2, isK404Visual ? '#38bdf8' : '#94a3b8');
  }

  // (Interactive waiting bench is rendered exclusively by PixelOutdoorWorld.tsx to prevent duplicate bench overlap.)

  // Detailed Ornate Brass Railway Station Bell (x=608..664, y=380..444)
  // Dark timber bellhouse frame
  drawBevelPanel(ctx, 608, 380, 56, 64, '#593318', '#23140e', 2);
  rect(ctx, 614, 386, 44, 52, '#2b160a');
  // Mini overhanging top hood
  drawBevelPanel(ctx, 604, 374, 64, 8, '#1e3a8a', '#0f172a', 2);
  // Crossbar & iron yoke
  rect(ctx, 616, 392, 40, 6, '#9a6338');
  rect(ctx, 632, 396, 8, 6, '#713f12');
  // Flared sculpted gleaming brass bell
  rect(ctx, 626, 400, 20, 8, '#eab308');
  rect(ctx, 622, 408, 28, 12, '#facc15');
  rect(ctx, 618, 420, 36, 6, '#ca8a04');
  rect(ctx, 618, 425, 36, 2, '#713f12');
  // Specular brass highlight streak
  rect(ctx, 626, 403, 5, 16, '#fef08a');
  rect(ctx, 627, 405, 2, 11, '#ffffff');
  // Clapper & twisted hemp pull-rope
  rect(ctx, 633, 426, 6, 5, '#713f12');
  rect(ctx, 635, 431, 2, 34, '#d4a359');
  rect(ctx, 633, 463, 6, 6, '#b8824e');

  // =========================================================================
  //  6. ULTRA-DETAILED RETRO JAPANESE RED VENDING MACHINE (x=784..884, y=364..496)
  // =========================================================================
  ctx.save();
  ctx.globalAlpha = 0.28;
  rect(ctx, 780, 492, 108, 8, '#1c1917');
  ctx.restore();

  // Leveling feet
  rect(ctx, 792, 492, 12, 6, '#18181b');
  rect(ctx, 864, 492, 12, 6, '#18181b');

  // Rounded glossy crimson-red steel casing
  fillRoundedPixelRect(ctx, 784, 364, 100, 130, 8, '#450a0a');
  fillRoundedPixelRect(ctx, 786, 366, 96, 126, 7, '#e11d48');
  if (season === 'winter') {
    // Crisp white snow cap atop red vending machine + bellhouse hood
    drawSnowBlanketStrip(ctx, 786, 359, 96, 8, 786);
    drawIcicleFringe(ctx, 790, 878, 368, 22, 790);
    drawSnowBlanketStrip(ctx, 604, 370, 64, 6, 604);
  }
  // Left specular metallic sheen & right side depth shadow
  rect(ctx, 790, 370, 5, 118, '#fb7185');
  rect(ctx, 874, 370, 6, 118, '#9f1239');

  // Illuminated glass display showcase (x=796..872, y=376..436)
  drawPixelGlow(ctx, 834, 406, 48, '#bae6fd', 0.18);
  drawBevelPanel(ctx, 796, 376, 76, 62, '#e0f2fe', '#1e293b', 2);
  rect(ctx, 800, 380, 68, 54, '#f0f9ff');

  // 3 shelves of distinct miniature pixel drink cans/bottles + price strips + LED buttons
  const drinkColors = [
    ['#38bdf8', '#22c55e', '#facc15', '#fb7185', '#a855f7'],
    ['#ef4444', '#f97316', '#06b6d4', '#84cc16', '#ec4899'],
    ['#3b82f6', '#eab308', '#14b8a6', '#f43f5e', '#6366f1'],
  ];
  for (let shelf = 0; shelf < 3; shelf++) {
    const sy = 382 + shelf * 17;
    for (let d = 0; d < 5; d++) {
      const dx = 803 + d * 13;
      const col = drinkColors[shelf][d];
      // Miniature can/bottle silhouette
      rect(ctx, dx + 2, sy, 4, 2, '#94a3b8'); // cap/top
      rect(ctx, dx + 1, sy + 2, 6, 9, col);
      rect(ctx, dx + 2, sy + 3, 2, 6, shadeHex(col, 0.35)); // glossy glint
      // Price label & glowing cold (blue) / hot (red) selection button
      rect(ctx, dx, sy + 12, 8, 2, '#ffffff');
      rect(ctx, dx + 1, sy + 14, 6, 2, shelf === 2 && d >= 3 ? '#ef4444' : '#0284c7');
    }
    rect(ctx, 800, sy + 11, 68, 1, '#94a3b8');
  }
  // Subtle diagonal glass glare streak
  drawPixelLine(ctx, 804, 430, 826, 382, '#ffffff', 2);

  // Control strip: digital readout, coin slot & bill acceptor (y=442..458)
  drawBevelPanel(ctx, 796, 442, 76, 16, '#9f1239', '#450a0a', 1);
  // Digital green LED price readout
  rect(ctx, 802, 446, 20, 8, '#09090b');
  rect(ctx, 805, 448, 14, 4, '#22c55e');
  // Bill acceptor & silver coin slot
  rect(ctx, 830, 446, 16, 6, '#18181b');
  rect(ctx, 832, 448, 12, 2, '#38bdf8');
  rect(ctx, 854, 445, 10, 10, '#cbd5e1');
  rect(ctx, 858, 447, 2, 6, '#18181b');

  // Illuminated pickup flap (x=798..856, y=462..486) + coin return cup
  drawBevelPanel(ctx, 798, 462, 56, 24, '#18181b', '#09090b', 2);
  rect(ctx, 802, 466, 48, 6, '#334155');
  rect(ctx, 804, 474, 44, 8, '#0f172a');
  rect(ctx, 808, 476, 36, 2, '#38bdf8'); // subtle inner light strip
  drawBevelPanel(ctx, 858, 464, 14, 16, '#27272a', '#09090b', 2);

  // Tiny Side Recycling Bin (x=888..914, y=448..496)
  drawBevelPanel(ctx, 888, 456, 26, 40, '#94a3b8', '#1e293b', 2);
  drawBevelPanel(ctx, 886, 448, 30, 10, '#0284c7', '#0f172a', 2);
  fillPixelEllipse(ctx, 901, 453, 5, 3, '#09090b'); // bottle drop hole
  if (season === 'winter') {
    drawSnowBlanketStrip(ctx, 886, 444, 30, 5, 886);
  }
  // Tiny green recycling badge
  rect(ctx, 895, 468, 12, 10, '#e2e8f0');
  rect(ctx, 898, 470, 6, 6, '#22c55e');
  rect(ctx, 900, 472, 2, 2, '#e2e8f0');

}

/** Museum-grade 2× Koi-density Dongdong Cabin (anchor = ground center in 640×360 world coords) */
export function drawHiResCabinLandmark(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  baseY: number,
  skyMode: 'day' | 'sunset' | 'night',
  season: TownSeason,
  timeMs: number,
  siteTitle = '东东的小屋',
  isOpen = false,
  scale = 0.5
): void {
  const glow = skyMode === 'night' ? '#fde047' : skyMode === 'sunset' ? '#fcd34d' : '#fef08a';
  ctx.save();
  ctx.translate(Math.round(centerX), Math.round(baseY));
  ctx.scale(scale, scale);
  ctx.translate(-640, -500);
  ctx.imageSmoothingEnabled = false;
  // Gentle rising chimney smoke curls behind roof cap
  const t = timeMs * 0.001;
  for (let p = 0; p < 5; p++) {
    const prog = (t * 0.36 + p * 0.2) % 1;
    const sx = 764 + Math.sin(prog * 5.2 + p) * 10 + prog * 24;
    const sy = 152 - prog * 68;
    const r = 7 + Math.round(prog * 11);
    ctx.save();
    ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.56;
    fillPixelEllipse(ctx, sx, sy, r, Math.max(4, Math.round(r * 0.72)), '#f8fafc');
    ctx.restore();
  }
  drawHiResCabinCore(ctx, { glow }, siteTitle, isOpen, timeMs, season);
  ctx.restore();
}

/** Museum-grade 2× Curved-Hood Red Pixel Mailbox */
export function drawHiResMailboxLandmark(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  baseY: number,
  season: TownSeason,
  scale = 0.5
): void {
  ctx.save();
  ctx.translate(Math.round(centerX), Math.round(baseY));
  ctx.scale(scale, scale);
  ctx.translate(-800, -544);
  ctx.imageSmoothingEnabled = false;
  drawHiResMailboxCore(ctx, season);
  ctx.restore();
}

/** Museum-grade 2× Gambrel Red Barn with Hayloft, Bales & Pitchfork */
export function drawHiResBarnLandmark(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  baseY: number,
  season: TownSeason,
  timeMs: number,
  scale = 0.5
): void {
  ctx.save();
  ctx.translate(Math.round(centerX), Math.round(baseY));
  ctx.scale(scale, scale);
  ctx.translate(-222, -480);
  ctx.imageSmoothingEnabled = false;
  drawHiResRedBarnCore(ctx, season, timeMs, false);
  ctx.restore();
}

/** Museum-grade 2× Tapered Stone & Timber Dutch Windmill with Rotating Canvas Sails */
export function drawHiResWindmillLandmark(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  baseY: number,
  season: TownSeason,
  timeMs: number,
  scale = 0.5
): void {
  ctx.save();
  ctx.translate(Math.round(centerX), Math.round(baseY));
  ctx.scale(scale, scale);
  ctx.translate(-1020, -480);
  ctx.imageSmoothingEnabled = false;
  drawHiResWindmillCore(ctx, season, timeMs);
  ctx.restore();
}

/** Museum-grade 2× Raised Timber Crop Beds with Scarecrow, 6 Plots, Watering Can & Pecking Hen + Chick */
export function drawHiResCropBedsLandmark(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  baseY: number,
  season: TownSeason,
  timeMs: number,
  crops: number[] = [3, 3, 2, 3, 2, 3],
  scale = 0.5
): void {
  ctx.save();
  ctx.translate(Math.round(centerX), Math.round(baseY));
  ctx.scale(scale, scale);
  ctx.translate(-644, -544);
  ctx.imageSmoothingEnabled = false;
  drawHiResFarmCropsCore(ctx, crops, season, timeMs);
  ctx.restore();
}

/** Museum-grade 2× Cobalt-Tiled Forest Station Pavilion (Clock, Owl Ticket Agent 阿彻, Bell & Red Vending Machine!) */
export function drawHiResForestStationLandmark(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  baseY: number,
  skyMode: 'day' | 'sunset' | 'night',
  season: TownSeason,
  timeMs: number,
  scale = 0.5
): void {
  const trainCleared = isRailwayUnlocked();
  const equippedSkin = getEquippedTrainSkin();
  const isK404Visual = trainCleared ? equippedSkin === 'k404_express' : skyMode === 'night';
  const isEerieK404 = !trainCleared && skyMode === 'night';
  const glow = skyMode === 'night' ? '#fde047' : skyMode === 'sunset' ? '#fcd34d' : '#fef08a';
  ctx.save();
  ctx.translate(Math.round(centerX), Math.round(baseY));
  ctx.scale(scale, scale);
  ctx.translate(-598, -496);
  ctx.imageSmoothingEnabled = false;
  drawHiResStationPavilionCore(ctx, { glow }, skyMode, season, timeMs, trainCleared, isK404Visual, isEerieK404);
  ctx.restore();
}

/** Museum-grade 2× K404 Express / Vintage Steam Locomotive + Passenger Coaches (docked on tracks!) */
export function drawHiResK404TrainLandmark(
  ctx: CanvasRenderingContext2D,
  startX: number,
  baseY: number,
  skyMode: 'day' | 'sunset' | 'night',
  timeMs: number,
  scale = 0.5
): void {
  const trainCleared = isRailwayUnlocked();
  const equippedSkin = getEquippedTrainSkin();
  const isK404Visual = trainCleared ? equippedSkin === 'k404_express' : true;
  const isEerieK404 = !trainCleared;
  ctx.save();
  ctx.translate(Math.round(startX), Math.round(baseY));
  ctx.scale(scale, scale);
  ctx.translate(0, -464);
  ctx.imageSmoothingEnabled = false;
  drawHiResTrainCore(ctx, 0, true, isK404Visual, isEerieK404, skyMode, timeMs);
  ctx.restore();
}
