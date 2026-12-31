import type { SkyMode } from '../components/PixelCabinExterior';
import type { FurnitureStyleId } from './world';
import { hash2d, shadeHex } from './pixelRenderer';
import {
  drawModularSpriteBottom,
  drawModularSpriteCentered,
  getModularImage,
} from './modularHdSprites';

// Native 1280x720 high-density pixel-art space (2x of 640x360 world coordinates)
const HW = 1280;
const WALL_H = 384;
const FLOOR_H = 336;

function withHiRes(ctx: CanvasRenderingContext2D, fn: () => void) {
  ctx.save();
  try {
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;
    fn();
  } finally {
    ctx.restore();
  }
}

function hPx(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function hRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  alpha?: number
) {
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), rw, rh);
  if (alpha !== undefined) ctx.globalAlpha = 1;
}

/**
 * Crisp 1280x720 4-tone beveled pixel rectangle with configurable outline thickness.
 */
function hBevel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = '#23140e',
  border = 2
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;

  const isRgba = base.startsWith('rgba');
  const hi = isRgba ? 'rgba(255,255,255,0.28)' : shadeHex(base, 0.24);
  const sh = isRgba ? 'rgba(0,0,0,0.26)' : shadeHex(base, -0.26);

  ctx.fillStyle = outline;
  ctx.fillRect(rx, ry, rw, rh);
  if (rw > border * 2 && rh > border * 2) {
    const ix = rx + border;
    const iy = ry + border;
    const iw = rw - border * 2;
    const ih = rh - border * 2;
    ctx.fillStyle = base;
    ctx.fillRect(ix, iy, iw, ih);
    const rim = iw >= 10 && ih >= 10 ? 2 : 1;
    ctx.fillStyle = hi;
    ctx.fillRect(ix, iy, iw, rim);
    ctx.fillRect(ix, iy, rim, Math.max(1, ih - rim));
    ctx.fillStyle = sh;
    ctx.fillRect(ix, iy + ih - rim, iw, rim);
    ctx.fillRect(ix + iw - rim, iy + rim, rim, Math.max(1, ih - rim));
  }
}

/**
 * Corner-clipped 1280x720 rounded pixel box (Eastward / Stardew crafted look).
 */
function hRoundBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = '#23140e'
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw < 6 || rh < 6) {
    hBevel(ctx, rx, ry, rw, rh, base, outline, 1);
    return;
  }
  const hi = shadeHex(base, 0.26);
  const sh = shadeHex(base, -0.24);
  ctx.fillStyle = outline;
  ctx.fillRect(rx + 2, ry, rw - 4, rh);
  ctx.fillRect(rx, ry + 2, rw, rh - 4);
  ctx.fillStyle = base;
  ctx.fillRect(rx + 2, ry + 2, rw - 4, rh - 4);
  ctx.fillStyle = hi;
  ctx.fillRect(rx + 3, ry + 2, rw - 6, 2);
  ctx.fillRect(rx + 2, ry + 3, 2, rh - 7);
  ctx.fillStyle = sh;
  ctx.fillRect(rx + 3, ry + rh - 4, rw - 6, 2);
  ctx.fillRect(rx + rw - 4, ry + 4, 2, rh - 7);
}

/**
 * Crisp scanline-stepped pixel ellipse fill (pure integer fillRect, zero anti-alias blur).
 */
function hEllipseFill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  alpha?: number
) {
  if (rx <= 0 || ry <= 0) return;
  if (alpha !== undefined) ctx.globalAlpha = alpha;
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
  if (alpha !== undefined) ctx.globalAlpha = 1;
}

/**
 * Crisp scanline-stepped pixel ellipse ring outline.
 */
function hEllipseRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  thick: number,
  color: string,
  alpha?: number
) {
  if (rx <= 0 || ry <= 0) return;
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const iry = Math.round(ry);
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const inRx = Math.max(0, rx - thick);
  const inRy = Math.max(0, ry - thick);
  for (let dy = -iry; dy <= iry; dy++) {
    const tOut = dy / ry;
    const sOut = Math.round(rx * Math.sqrt(Math.max(0, 1 - tOut * tOut)));
    if (sOut <= 0) continue;
    if (inRy > 0 && Math.abs(dy) < inRy) {
      const tIn = dy / inRy;
      const sIn = Math.round(inRx * Math.sqrt(Math.max(0, 1 - tIn * tIn)));
      const w = Math.max(1, sOut - sIn);
      ctx.fillRect(icx - sOut, icy + dy, w, 1);
      ctx.fillRect(icx + sIn, icy + dy, w, 1);
    } else {
      ctx.fillRect(icx - sOut, icy + dy, sOut * 2, 1);
    }
  }
  if (alpha !== undefined) ctx.globalAlpha = 1;
}

function hLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  size = 2,
  alpha?: number
) {
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  const stepInc = Math.max(1, Math.floor(size * 0.65));
  for (let i = 0; i <= steps; i += stepInc) {
    ctx.fillRect(Math.round(x0 + (dx * i) / steps), Math.round(y0 + (dy * i) / steps), size, size);
  }
  if (alpha !== undefined) ctx.globalAlpha = 1;
}

function hSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  arm: number,
  outer: string,
  core = '#ffffff',
  alpha?: number
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const a = Math.max(1, Math.round(arm));
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.fillStyle = outer;
  ctx.fillRect(rx - a, ry, a * 2 + 1, 1);
  ctx.fillRect(rx, ry - a, 1, a * 2 + 1);
  ctx.fillStyle = core;
  ctx.fillRect(rx, ry, 1, 1);
  if (a >= 3) {
    ctx.fillRect(rx - 1, ry, 3, 1);
    ctx.fillRect(rx, ry - 1, 1, 3);
  }
  if (alpha !== undefined) ctx.globalAlpha = 1;
}

function hDropShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  hRect(ctx, x, y, w, h, 'rgba(12, 8, 18, 0.24)');
  if (w > 8 && h > 4) {
    hRect(ctx, x + 4, y + 2, w - 8, h - 2, 'rgba(12, 8, 18, 0.14)');
  }
}

/**
 * Crisp scanline-stepped arch-topped silhouette fill (semi-ellipse top of height archH + straight sides).
 */
function hArchFill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  archH: number,
  color: string,
  alpha?: number
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const ah = Math.max(0, Math.min(Math.round(archH), rh));
  if (rw <= 0 || rh <= 0) return;
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const cx = rx + rw / 2;
  const halfW = rw / 2;
  for (let row = 0; row < ah; row++) {
    const t = (ah - row) / ah;
    const span = Math.round(halfW * Math.sqrt(Math.max(0, 1 - t * t)));
    if (span > 0) {
      ctx.fillRect(Math.round(cx - span), ry + row, span * 2, 1);
    }
  }
  if (rh > ah) {
    ctx.fillRect(rx, ry + ah, rw, rh - ah);
  }
  if (alpha !== undefined) ctx.globalAlpha = 1;
}

/**
 * Outlined & 3D-beveled arch-topped panel (headboards, arched fireboxes, gothic/cottage crowns).
 */
function hArchBevel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  archH: number,
  base: string,
  outline = '#23140e',
  border = 2
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const ah = Math.max(2, Math.min(Math.round(archH), rh));
  if (rw <= border * 2 || rh <= border * 2) return;

  const hi = shadeHex(base, 0.25);
  const sh = shadeHex(base, -0.24);
  hArchFill(ctx, rx, ry, rw, rh, ah, outline);
  hArchFill(ctx, rx + border, ry + border, rw - border * 2, rh - border * 2, Math.max(1, ah - border), base);

  // Curved top-left highlight & bottom-right inner bevel
  const ix = rx + border;
  const iy = ry + border;
  const iw = rw - border * 2;
  const ih = rh - border * 2;
  const iah = Math.max(1, ah - border);
  const cx = ix + iw / 2;
  const halfW = iw / 2;
  for (let row = 0; row < iah; row++) {
    const t = (iah - row) / iah;
    const span = Math.round(halfW * Math.sqrt(Math.max(0, 1 - t * t)));
    if (span > 2) {
      const lx = Math.round(cx - span);
      const rxEdge = Math.round(cx + span);
      hRect(ctx, lx, iy + row, Math.min(3, span), 1, hi);
      if (row < 3) hRect(ctx, lx, iy + row, span * 2, 1, hi);
      hRect(ctx, rxEdge - 2, iy + row, 2, 1, sh);
    }
  }
  if (ih > iah) {
    hRect(ctx, ix, iy + iah, 2, ih - iah - 2, hi);
    hRect(ctx, ix + iw - 2, iy + iah, 2, ih - iah, sh);
    hRect(ctx, ix + 2, iy + ih - 2, iw - 2, 2, sh);
  }
}

/**
 * Sculpted trapezoidal/tapered pixel block with outline & bevels (lampshades, tapered legs, roofs).
 */
function hTrapezoid(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  topW: number,
  botW: number,
  h: number,
  base: string,
  outline = '#23140e',
  border = 2
) {
  const ry = Math.round(y);
  const rh = Math.round(h);
  if (rh <= 0) return;
  const hi = shadeHex(base, 0.24);
  const sh = shadeHex(base, -0.24);
  for (let row = 0; row < rh; row++) {
    const t = rh <= 1 ? 0 : row / (rh - 1);
    const w = Math.round(topW + (botW - topW) * t);
    const x0 = Math.round(cx - w / 2);
    if (w <= 0) continue;
    ctx.fillStyle = outline;
    ctx.fillRect(x0, ry + row, w, 1);
    if (row >= border && row < rh - border && w > border * 2) {
      ctx.fillStyle = base;
      ctx.fillRect(x0 + border, ry + row, w - border * 2, 1);
      if (row < border + 2) {
        ctx.fillStyle = hi;
        ctx.fillRect(x0 + border, ry + row, w - border * 2, 1);
      } else if (row >= rh - border - 2) {
        ctx.fillStyle = sh;
        ctx.fillRect(x0 + border, ry + row, w - border * 2, 1);
      } else {
        ctx.fillStyle = hi;
        ctx.fillRect(x0 + border, ry + row, 2, 1);
        ctx.fillStyle = sh;
        ctx.fillRect(x0 + w - border - 2, ry + row, 2, 1);
      }
    }
  }
}

/**
 * Organic subtle woodgrain streaks & warm tactile texture inside a wood surface.
 */
function hWoodGrain(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  darkCol: string,
  lightCol: string,
  vertical = false
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw < 6 || rh < 6) return;
  if (vertical) {
    for (let gx = rx + 3; gx < rx + rw - 3; gx += 6) {
      const n = hash2d(gx, ry);
      const segY = ry + 3 + Math.floor(n * Math.max(1, rh * 0.25));
      const segH = Math.max(6, Math.floor(rh * (0.45 + n * 0.35)));
      hRect(ctx, gx, segY, 1, Math.min(segH, ry + rh - 2 - segY), n > 0.5 ? darkCol : lightCol, 0.55);
    }
  } else {
    for (let gy = ry + 3; gy < ry + rh - 3; gy += 5) {
      const n = hash2d(rx, gy);
      const segX = rx + 4 + Math.floor(n * Math.max(1, rw * 0.22));
      const segW = Math.max(8, Math.floor(rw * (0.42 + n * 0.36)));
      hRect(ctx, segX, gy, Math.min(segW, rx + rw - 4 - segX), 1, n > 0.48 ? darkCol : lightCol, 0.55);
    }
  }
}

/**
 * Carved decorative corbel bracket (stepped curved S-scroll) supporting overhanging mantels or shelves.
 */
function hCorbel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isLeft: boolean,
  base: string,
  outline = '#23140e'
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const hi = shadeHex(base, 0.24);
  const sh = shadeHex(base, -0.25);
  for (let row = 0; row < rh; row++) {
    const t = row / Math.max(1, rh - 1);
    const curve = Math.cos(t * Math.PI * 0.5);
    const curW = Math.max(4, Math.round(rw * (0.35 + 0.65 * curve)));
    const sx = isLeft ? rx : rx + (rw - curW);
    hRect(ctx, sx, ry + row, curW, 1, outline);
    if (row >= 1 && row < rh - 1 && curW > 3) {
      hRect(ctx, sx + 1, ry + row, curW - 2, 1, base);
      hRect(ctx, isLeft ? sx + 1 : sx + curW - 3, ry + row, 2, 1, isLeft ? hi : sh);
    }
  }
}

/**
 * Sculpted lathe-turned furniture post with waisted neck, decorative collar rings & glossy finial knob.
 */
function hTurnedPost(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  botY: number,
  w: number,
  base: string,
  outline = '#23140e',
  finialCol?: string
) {
  const icx = Math.round(cx);
  const ty = Math.round(topY);
  const by = Math.round(botY);
  const hi = shadeHex(base, 0.28);
  const sh = shadeHex(base, -0.26);
  const fCol = finialCol ?? shadeHex(base, 0.14);

  // Glossy ball finial on top
  const fr = Math.max(5, Math.round(w * 0.65));
  hEllipseFill(ctx, icx, ty + fr, fr + 2, fr + 2, outline);
  hEllipseFill(ctx, icx, ty + fr, fr, fr, fCol);
  hEllipseFill(ctx, icx - 2, ty + fr - 2, Math.max(2, fr - 4), Math.max(2, fr - 4), shadeHex(fCol, 0.3));
  hRect(ctx, icx - Math.floor(fr * 0.45), ty + fr - Math.floor(fr * 0.45), 2, 2, '#ffffff', 0.85);

  // Turned neck & collar rings
  const neckY = ty + fr * 2;
  hBevel(ctx, icx - Math.round(w * 0.36), neckY, Math.round(w * 0.72), 6, base, outline, 1);
  hBevel(ctx, icx - Math.round(w * 0.62), neckY + 5, Math.round(w * 1.24), 6, fCol, outline, 1);

  // Main shaft with subtle mid-turning swell & specular highlight strip
  const shaftTop = neckY + 10;
  const shaftH = Math.max(8, by - shaftTop);
  hBevel(ctx, icx - Math.round(w / 2), shaftTop, w, shaftH, base, outline, 2);
  hRect(ctx, icx - Math.round(w / 2) + 3, shaftTop + 3, 2, Math.max(2, shaftH - 6), hi);
  hRect(ctx, icx + Math.round(w / 2) - 4, shaftTop + 3, 2, Math.max(2, shaftH - 6), sh);
}

/**
 * Sculpted tapered/curved furniture foot resting on a soft floor contact shadow.
 */
function hCarvedFoot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  w: number,
  h: number,
  base: string,
  outline = '#23140e'
) {
  hEllipseFill(ctx, cx, topY + h + 1, Math.round(w * 0.72), 3, 'rgba(12, 8, 18, 0.3)');
  hTrapezoid(ctx, cx, topY, w, Math.max(6, Math.round(w * 0.58)), h, base, outline, 2);
  hRect(ctx, cx - Math.round(w * 0.4), topY + Math.round(h * 0.45), Math.round(w * 0.8), 2, shadeHex(base, 0.22));
}

/**
 * Truly organic plump elliptical pillow (ZERO rectangular box!) with ear tucks, dome shading & cast shadow.
 */
function hPlumpPillow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline: string,
  creaseCol?: string
) {
  const cx = Math.round(x + w / 2);
  const cy = Math.round(y + h / 2);
  const rx = Math.round(w / 2);
  const ry = Math.round(h / 2);
  const hi = shadeHex(base, 0.18);
  const sh = shadeHex(base, -0.14);
  const crease = creaseCol ?? shadeHex(base, -0.22);

  // Soft curved cast shadow onto sheet below
  hEllipseFill(ctx, cx + 1, cy + 5, rx, ry - 1, 'rgba(15, 10, 24, 0.22)');

  // Slightly pinched organic pillow contour (flared corner "ears" + plump middle!)
  const iry = ry + 1;
  for (let dy = -iry; dy <= iry; dy++) {
    const t = dy / iry;
    // Slight pinch at center & flared rounded pillow corners
    const cornerFluff = 1 + 0.08 * Math.sin(t * t * Math.PI);
    const span = Math.round(rx * cornerFluff * Math.sqrt(Math.max(0, 1 - t * t * 0.92)));
    if (span <= 0) continue;
    ctx.fillStyle = outline;
    ctx.fillRect(cx - span - 2, cy + dy, (span + 2) * 2, 1);
  }
  for (let dy = -ry + 1; dy <= ry - 1; dy++) {
    const t = dy / ry;
    const cornerFluff = 1 + 0.08 * Math.sin(t * t * Math.PI);
    const span = Math.round((rx - 1) * cornerFluff * Math.sqrt(Math.max(0, 1 - t * t * 0.92)));
    if (span <= 0) continue;
    // Vertical plump dome shading: bright upper crown, rich base middle, warm lower belly shadow
    const col = dy < -ry * 0.35 ? hi : dy > ry * 0.42 ? sh : base;
    ctx.fillStyle = col;
    ctx.fillRect(cx - span, cy + dy, span * 2, 1);
  }

  // Upper plump sheen arc & soft multi-tone pillow luster
  hEllipseFill(ctx, cx - Math.round(rx * 0.16), cy - Math.round(ry * 0.4), Math.round(rx * 0.54), Math.max(2, Math.round(ry * 0.25)), '#ffffff', 0.48);
  hEllipseFill(ctx, cx - Math.round(rx * 0.22), cy - Math.round(ry * 0.48), Math.round(rx * 0.28), Math.max(1, Math.round(ry * 0.14)), '#ffffff', 0.65);
  // Subtle ruffled piped seam ticks along left & right pillow ears
  for (let py = cy - ry + 5; py <= cy + ry - 5; py += 5) {
    hRect(ctx, cx - rx - 1, py, 2, 2, hi, 0.8);
    hRect(ctx, cx + rx - 1, py, 2, 2, sh, 0.8);
  }
  // Subtle center head-indentation dimple, tufted stitch & corner tuck creases
  hRect(ctx, cx - Math.round(rx * 0.38), cy + 1, Math.round(rx * 0.76), 2, crease, 0.72);
  hRect(ctx, cx - Math.round(rx * 0.26), cy + 3, Math.round(rx * 0.52), 1, '#ffffff', 0.48);
  hRect(ctx, cx - 2, cy - 1, 4, 2, crease, 0.55);
  hPx(ctx, cx, cy - 1, '#ffffff');
  hLine(ctx, cx - rx + 5, cy - ry + 5, cx - rx + 11, cy - ry + 10, crease, 1, 0.7);
  hLine(ctx, cx + rx - 5, cy - ry + 5, cx + rx - 11, cy - ry + 10, crease, 1, 0.7);
  hLine(ctx, cx - rx + 5, cy + ry - 5, cx - rx + 11, cy + ry - 10, crease, 1, 0.7);
  hLine(ctx, cx + rx - 5, cy + ry - 5, cx + rx - 11, cy + ry - 10, crease, 1, 0.7);
}

/**
 * Organic multi-layered bed quilt with:
 * - Soft overhanging left-side draped skirt with vertical fabric folds
 * - Curved scalloped/wavy turn-down top sheet collar + cast crease shadow
 * - Puffy quilt surface with curved diagonal fabric wrinkle highlights & shadow creases
 * - Layered woven/embroidered foot-of-bed folded throw blanket runner + hanging side fringe tassels!
 */
interface OrganicQuiltOptions {
  quiltBase: string;
  quiltOutline: string;
  collarCol: string;
  collarTrim?: string;
  runnerCol?: string;
  runnerAccent?: string;
  runnerFringeCol?: string;
  leftOverhang?: number;
  wavyScallop?: boolean;
  onPattern?: (qx: number, qy: number, qw: number, qh: number) => void;
}

function hOrganicQuilt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: OrganicQuiltOptions
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const overhang = opts.leftOverhang ?? 8;
  const hi = shadeHex(opts.quiltBase, 0.2);
  const sh = shadeHex(opts.quiltBase, -0.2);
  const deepSh = shadeHex(opts.quiltBase, -0.34);

  // 1. Soft overhanging left-side draped quilt skirt (breaks rigid straight mattress box!)
  if (overhang > 0) {
    hRect(ctx, rx - overhang - 3, ry + 14, overhang + 4, rh - 10, 'rgba(12, 8, 20, 0.22)');
    for (let dy = 8; dy < rh - 2; dy++) {
      const wave = Math.round(Math.sin(dy * 0.085) * 2.5);
      const sx = rx - overhang + wave;
      hRect(ctx, sx - 2, ry + dy, overhang + 4 - wave, 1, opts.quiltOutline);
      hRect(ctx, sx, ry + dy, overhang + 2 - wave, 1, dy % 18 < 9 ? sh : deepSh);
      if (dy % 18 < 4) {
        hRect(ctx, sx + 2, ry + dy, 2, 1, opts.quiltBase);
      }
    }
  }

  // 2. Main puffy quilt body with softly rounded lower corners & subtle wavy side profile
  for (let dy = 0; dy < rh; dy++) {
    const cornerInset =
      dy < 4 ? 4 - dy : dy > rh - 6 ? Math.max(0, dy - (rh - 6)) : 0;
    const sideWave = dy > 22 && dy < rh - 10 ? Math.round(Math.sin(dy * 0.07) * 1.4) : 0;
    const lx = rx + cornerInset - Math.max(0, sideWave);
    const curW = rw - cornerInset * 2 + Math.abs(sideWave);
    hRect(ctx, lx, ry + dy, curW, 1, opts.quiltOutline);
    if (dy >= 2 && dy < rh - 2) {
      const innerCol = dy > rh - 14 ? sh : dy < 24 ? hi : opts.quiltBase;
      hRect(ctx, lx + 2, ry + dy, curW - 4, 1, innerCol);
      // Soft pillowy left & right edge shading (3D cushion loft)
      hRect(ctx, lx + 2, ry + dy, 4, 1, hi, 0.55);
      hRect(ctx, lx + curW - 8, ry + dy, 6, 1, sh, 0.7);
    }
  }

  // 3. Optional theme-specific quilt pattern (patchwork / embroidery / circuits / stars)
  if (opts.onPattern) {
    opts.onPattern(rx + 6, ry + 26, rw - 12, rh - 34);
  }

  // 4. Organic diagonal fabric wrinkle creases, quilted tuft dimples & stitched border embroidery!
  const folds: [number, number, number, number][] = [
    [rx + 16, ry + 38, rx + Math.round(rw * 0.56), ry + 53],
    [rx + Math.round(rw * 0.4), ry + 62, rx + rw - 16, ry + 78],
    [rx + 20, ry + 84, rx + Math.round(rw * 0.68), ry + 95],
    [rx + Math.round(rw * 0.22), ry + 54, rx + Math.round(rw * 0.44), ry + 64],
  ];
  for (const [fx0, fy0, fx1, fy1] of folds) {
    if (fy1 < ry + rh - 12) {
      hLine(ctx, fx0, fy0 + 2, fx1, fy1 + 2, deepSh, 2, 0.52);
      hLine(ctx, fx0 + 1, fy0 + 1, fx1 - 2, fy1 + 1, sh, 1, 0.58);
      hLine(ctx, fx0 + 2, fy0 - 1, fx1 - 4, fy1 - 1, hi, 2, 0.62);
    }
  }
  // Fine stitched quilt border embroidery running along left & right margins
  const stitchCol = opts.collarTrim ?? hi;
  for (let sy = ry + 30; sy < ry + rh - 14; sy += 8) {
    hRect(ctx, rx + 6, sy, 2, 4, stitchCol, 0.62);
    hRect(ctx, rx + rw - 8, sy, 2, 4, stitchCol, 0.62);
  }
  // Subtle quilted diamond tuft dimples for plush duvet loft
  for (let ty = ry + 42; ty < ry + rh - 44; ty += 26) {
    for (let tx = rx + 26; tx < rx + rw - 24; tx += 34) {
      hRect(ctx, tx, ty, 3, 2, deepSh, 0.42);
      hPx(ctx, tx + 1, ty - 1, hi);
    }
  }

  // 5. Curved / wavy turn-down top sheet collar folded over top of quilt + deep fold shadow!
  const collarH = 20;
  for (let dx = 2; dx < rw - 2; dx++) {
    const t = dx / rw;
    const dip = opts.wavyScallop
      ? Math.round(Math.abs(Math.sin(t * Math.PI * 5)) * 7)
      : Math.round(Math.sin(t * Math.PI) * 7 + Math.sin(t * Math.PI * 3) * 2.5);
    const bot = ry + collarH + dip;
    // Soft cast shadow directly beneath the turned-down sheet edge
    hRect(ctx, rx + dx, bot + 1, 1, 5, 'rgba(15, 10, 24, 0.28)');
    // Outline edge of folded collar
    hRect(ctx, rx + dx, bot, 1, 2, opts.quiltOutline);
    // Main collar fill with bright top fold ridge
    hRect(ctx, rx + dx, ry + 2, 1, Math.max(2, bot - (ry + 2)), opts.collarCol);
    hRect(ctx, rx + dx, ry + 2, 1, 4, '#ffffff', 0.48);
    if (opts.collarTrim) {
      hRect(ctx, rx + dx, bot - 3, 1, 2, opts.collarTrim);
      if (dx % 6 < 3 && dx > 6 && dx < rw - 6) {
        hPx(ctx, rx + dx, bot - 5, opts.collarTrim);
      }
    }
  }
  // Collar overhanging flap on left side too!
  if (overhang > 0) {
    hBevel(ctx, rx - overhang + 1, ry + 3, overhang + 3, collarH + 2, opts.collarCol, opts.quiltOutline, 1);
  }

  // 6. Layered foot-of-bed folded woven throw blanket runner with wavy drape & hanging side tassels!
  if (opts.runnerCol) {
    const rTop = ry + Math.round(rh * 0.67);
    const rH = Math.round(rh * 0.24);
    const rHi = shadeHex(opts.runnerCol, 0.22);
    const rSh = shadeHex(opts.runnerCol, -0.24);
    // Slightly diagonal organic wave along top & bottom edges of throw runner
    for (let dx = -overhang; dx < rw + 2; dx++) {
      const waveTop = Math.round(Math.sin((dx / rw) * Math.PI * 2.2) * 3 - (dx / rw) * 3);
      const waveBot = Math.round(Math.cos((dx / rw) * Math.PI * 1.8) * 2.5 - (dx / rw) * 2);
      const y0 = rTop + waveTop;
      const y1 = rTop + rH + waveBot;
      // Cast shadow below folded throw
      hRect(ctx, rx + dx, y1 + 1, 1, 4, 'rgba(12, 8, 20, 0.3)');
      hRect(ctx, rx + dx, y0 - 1, 1, y1 - y0 + 2, opts.quiltOutline);
      const col = dx < 2 ? rSh : opts.runnerCol;
      hRect(ctx, rx + dx, y0 + 1, 1, Math.max(2, y1 - y0 - 2), col);
      // Top fold highlight & bottom fold depth
      hRect(ctx, rx + dx, y0 + 1, 1, 3, rHi);
      hRect(ctx, rx + dx, y1 - 3, 1, 2, rSh);
      // Woven stripe / embroidery band across throw
      if (opts.runnerAccent) {
        const midY = Math.round((y0 + y1) / 2);
        hRect(ctx, rx + dx, midY - 1, 1, 3, opts.runnerAccent);
        if (dx > 4 && dx < rw - 4 && dx % 8 < 4) {
          hRect(ctx, rx + dx, midY - 5, 1, 1, rHi);
          hRect(ctx, rx + dx, midY + 5, 1, 1, rHi);
        }
      }
    }
    // Delicate hanging fringe tassels off the left draped edge of the throw!
    const fringeCol = opts.runnerFringeCol ?? opts.runnerAccent ?? '#fef3c7';
    for (let fy = rTop + 3; fy <= rTop + rH - 2; fy += 5) {
      hRect(ctx, rx - overhang - 6, fy, 6, 2, fringeCol);
      hRect(ctx, rx - overhang - 6, fy + 2, 5, 1, 'rgba(15, 10, 24, 0.25)');
    }
  }
}

/**
 * Gracefully cinched hourglass draped curtain billowing at top & bottom and pinched at tieback!
 */
function hCinchedCurtain(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  y: number,
  maxW: number,
  h: number,
  pinchY: number,
  isLeft: boolean,
  base: string,
  outline: string,
  tieCol: string
) {
  const hi = shadeHex(base, 0.26);
  const midHi = shadeHex(base, 0.12);
  const sh = shadeHex(base, -0.24);
  const pinchRatio = (pinchY - y) / Math.max(1, h);

  // Soft cast shadow behind curtain onto window/wall
  for (let row = 0; row < h; row++) {
    const t = row / Math.max(1, h - 1);
    let wFactor: number;
    if (t < pinchRatio) {
      const u = t / Math.max(0.01, pinchRatio);
      wFactor = 1.0 - 0.56 * Math.sin(u * Math.PI * 0.5);
    } else {
      const u = (t - pinchRatio) / Math.max(0.01, 1 - pinchRatio);
      wFactor = 0.44 + 0.52 * Math.sin(u * Math.PI * 0.5);
    }
    const curW = Math.max(10, Math.round(maxW * wFactor));
    const sx = isLeft ? anchorX : anchorX + (maxW - curW);
    const shOff = isLeft ? 4 : -4;
    hRect(ctx, sx + shOff, y + row + 2, curW, 1, 'rgba(14, 8, 22, 0.22)');
  }

  // Main contoured curtain fabric with curved pleat folds!
  for (let row = 0; row < h; row++) {
    const t = row / Math.max(1, h - 1);
    let wFactor: number;
    if (t < pinchRatio) {
      const u = t / Math.max(0.01, pinchRatio);
      wFactor = 1.0 - 0.56 * Math.sin(u * Math.PI * 0.5);
    } else {
      const u = (t - pinchRatio) / Math.max(0.01, 1 - pinchRatio);
      wFactor = 0.44 + 0.52 * Math.sin(u * Math.PI * 0.5);
    }
    // Gentle scalloped hem at very bottom
    const hemDip = row > h - 6 ? Math.round(Math.sin(t * 25) * 2) : 0;
    if (row >= h + hemDip) continue;

    const curW = Math.max(10, Math.round(maxW * wFactor));
    const sx = isLeft ? anchorX : anchorX + (maxW - curW);
    hRect(ctx, sx, y + row, curW, 1, outline);
    if (row >= 2 && row < h - 2 && curW > 4) {
      hRect(ctx, sx + 2, y + row, curW - 4, 1, base);
      // Curved proportional pleat folds following the hourglass contour
      const p1 = Math.round(curW * 0.24);
      const p2 = Math.round(curW * 0.52);
      const p3 = Math.round(curW * 0.76);
      hRect(ctx, sx + p1, y + row, Math.max(2, Math.round(curW * 0.14)), 1, hi);
      hRect(ctx, sx + p2, y + row, Math.max(2, Math.round(curW * 0.12)), 1, midHi);
      hRect(ctx, sx + p3, y + row, Math.max(2, Math.round(curW * 0.12)), 1, sh);
    }
  }

  // Sculpted tieback band + hanging tassel at pinchY!
  const pinchW = Math.max(10, Math.round(maxW * 0.44));
  const px0 = isLeft ? anchorX - 1 : anchorX + (maxW - pinchW) - 1;
  hBevel(ctx, px0, pinchY - 3, pinchW + 2, 7, tieCol, outline, 1);
  const tasselX = isLeft ? px0 + pinchW - 2 : px0 - 2;
  hRect(ctx, tasselX, pinchY + 4, 4, 10, tieCol);
  hRect(ctx, tasselX + 1, pinchY + 4, 2, 8, '#fef9c3');
}

/**
 * Fine 1px-molded desk drawer front with recessed mitered panel, keyhole plate & curved brass bail pull.
 */
function hDeskDrawer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline: string,
  metalCol = '#eab308'
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const hi = shadeHex(base, 0.24);
  const sh = shadeHex(base, -0.26);
  const mHi = shadeHex(metalCol, 0.34);
  hFinePanel(ctx, rx, ry, rw, rh, base, outline);
  if (rw > 10 && rh > 10) {
    hRect(ctx, rx + 3, ry + 3, rw - 6, rh - 6, sh);
    hRect(ctx, rx + 4, ry + 4, rw - 7, rh - 7, hi);
    hRect(ctx, rx + 4, ry + 4, rw - 8, rh - 8, base);
  }
  const cx = rx + Math.floor(rw / 2);
  const cy = ry + Math.floor(rh / 2);
  // Curved antique brass bail pull & backplate
  hRect(ctx, cx - 5, cy - 2, 10, 4, outline);
  hRect(ctx, cx - 4, cy - 1, 8, 2, metalCol);
  hRect(ctx, cx - 3, cy - 1, 6, 1, mHi);
  hRect(ctx, cx - 3, cy + 1, 6, 2, metalCol);
  hRect(ctx, cx - 2, cy + 1, 4, 1, sh);
}

/**
 * Soot-darkened inner firebrick courses & forged wrought-iron andirons/grate for open fireplaces.
 */
function hFireboxBrickAndGrate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  archH: number,
  fireOn: boolean,
  emberGlow: string,
  ironCol = '#27272a',
  finialCol = '#ca8a04'
) {
  // Deep soot-darkened firebox backdrop
  hArchFill(ctx, x, y, w, h, archH, '#0f0b0b');
  // Subtle dark firebrick running-bond courses inside hearth back wall (warm-lit when fireOn)
  const brickBase = fireOn ? '#2a1814' : '#1b1514';
  const brickHi = fireOn ? '#3f2219' : '#251e1c';
  for (let row = 0; row < 7; row++) {
    const by = y + archH + 4 + row * 11;
    if (by + 8 >= y + h - 4) break;
    const off = (row % 2) * 10;
    for (let bx = x + 6 + off; bx < x + w - 16; bx += 20) {
      const rw = Math.min(18, x + w - 6 - bx);
      if (rw < 6) continue;
      hRect(ctx, bx, by, rw, 9, brickBase);
      hRect(ctx, bx, by, rw, 1, brickHi);
      if (fireOn && row >= 3) {
        hRect(ctx, bx + 1, by + 7, rw - 2, 1, emberGlow, 0.24);
      }
    }
  }
  // Soft rising soot gradient along the upper arch keystone lip
  hArchFill(ctx, x + 2, y + 2, w - 4, Math.min(30, archH + 8), Math.max(4, archH - 2), '#070506', 0.45);

  // Forged wrought-iron fire grate & split hardwood logs with bark texture & end-grain rings!
  const logY = y + h - 18;
  const cx = Math.round(x + w / 2);
  // Lower rear log + upper angled split log
  hFinePanel(ctx, cx - 30, logY - 1, 60, 10, '#4a2612', '#120804');
  hWoodGrain(ctx, cx - 28, logY + 1, 56, 6, '#2b1408', '#6b3a1d');
  hEllipseFill(ctx, cx - 28, logY + 4, 3, 4, '#d6b483');
  hPx(ctx, cx - 28, logY + 4, '#5c341d');
  hFinePanel(ctx, cx - 23, logY - 8, 46, 9, '#5e3218', '#120804');
  hWoodGrain(ctx, cx - 21, logY - 6, 42, 5, '#3b1e0c', '#854a24');
  hEllipseFill(ctx, cx + 21, logY - 4, 3, 4, '#e7c998');
  hPx(ctx, cx + 21, logY - 4, '#5c341d');
  if (fireOn) {
    // Glowing incandescent char cracks along split logs
    hRect(ctx, cx - 16, logY - 1, 14, 2, emberGlow, 0.9);
    hRect(ctx, cx + 4, logY + 2, 16, 2, emberGlow, 0.85);
    hRect(ctx, cx - 6, logY - 5, 12, 1, '#fef08a', 0.8);
  }

  // Wrought-iron horizontal fender rail & curved vertical grate tines
  const grateY = y + h - 8;
  hRect(ctx, x + 6, grateY, w - 12, 3, '#09090b');
  hRect(ctx, x + 7, grateY + 1, w - 14, 1, '#52525b');
  for (let gx = x + 16; gx <= x + w - 18; gx += 10) {
    hRect(ctx, gx, grateY - 10, 2, 11, ironCol);
    hPx(ctx, gx, grateY - 10, '#71717a');
  }

  // Twin forged wrought-iron & brass-finial Andirons (firedogs) flanking grate!
  for (const ax of [x + 11, x + w - 15]) {
    // Splayed iron feet
    hRect(ctx, ax - 2, grateY + 2, 8, 3, '#09090b');
    hRect(ctx, ax - 1, grateY + 2, 6, 1, '#52525b');
    // Upright forged iron standard
    hRect(ctx, ax, grateY - 18, 4, 20, '#09090b');
    hRect(ctx, ax + 1, grateY - 17, 2, 18, '#3f3f46');
    hRect(ctx, ax + 1, grateY - 17, 1, 16, '#71717a');
    // Gleaming spherical brass andiron finial
    hEllipseFill(ctx, ax + 2, grateY - 20, 4, 4, '#451a03');
    hEllipseFill(ctx, ax + 2, grateY - 20, 3, 3, finialCol);
    hPx(ctx, ax + 1, grateY - 21, '#fef9c3');
  }
}

/**
 * High-detail 1280x720 stone/brick masonry with micro crevices, 4-tone bevel edges & optional moss flecks.
 */
function hBricks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  mortar = '#1e1715',
  bw = 28,
  bh = 14,
  mossCol?: string
) {
  hRect(ctx, x, y, w, h, mortar);
  const hi = shadeHex(base, 0.24);
  const hi2 = shadeHex(base, 0.11);
  const sh = shadeHex(base, -0.24);
  const sh2 = shadeHex(base, -0.12);
  let row = 0;
  for (let by = y + 1; by < y + h - 1; by += bh) {
    const off = (row % 2) * Math.floor(bw * 0.48);
    let bx = x - off;
    while (bx < x + w) {
      const n = hash2d(bx + row * 13, by);
      const stoneW = Math.round(bw * (0.78 + n * 0.42));
      const rx = Math.max(x + 1, bx + 1);
      const rw = Math.min(x + w - 1, bx + stoneW - 1) - rx;
      const rh = Math.min(y + h - 1, by + bh - 1) - by;
      bx += stoneW;
      if (rw <= 3 || rh <= 3) continue;
      const tone = n > 0.72 ? hi2 : n < 0.28 ? sh2 : base;
      hRect(ctx, rx, by, rw, rh, tone);
      // Crisp 1px top/left highlight & 1px bottom/right chamfered shadow
      hRect(ctx, rx, by, rw, 1, hi);
      hRect(ctx, rx, by, 1, rh - 1, hi2);
      hRect(ctx, rx, by + rh - 1, rw, 1, sh);
      hRect(ctx, rx + rw - 1, by + 1, 1, rh - 1, sh);
      // Subtle weathered chisel pitting & hairline cracks
      if (n > 0.56 && rw > 10 && rh > 6) {
        const cx0 = rx + 3 + Math.floor(hash2d(rx + 7, by) * (rw - 8));
        const cy0 = by + 2 + Math.floor(hash2d(rx, by + 11) * (rh - 5));
        hRect(ctx, cx0, cy0, 3, 1, sh);
        hPx(ctx, cx0 + 2, cy0 + 1, sh);
      } else if (n < 0.22 && rw > 8) {
        hRect(ctx, rx + 2, by + 3, 2, 1, hi);
      }
      // Optional moss tuft hugging mortar joint
      if (mossCol && n > 0.84 && rw > 8) {
        hRect(ctx, rx + 2, by + rh - 2, Math.min(8, rw - 4), 2, mossCol);
        hRect(ctx, rx + 3, by + rh - 3, Math.min(5, rw - 6), 1, shadeHex(mossCol, 0.22));
      }
    }
    row++;
  }
}

/**
 * Draws a crisp 1280x720 diagonal glass reflection across a rectangular glass pane.
 */
function hGlassGlare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.22
) {
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    ctx.clip();
    for (let i = 0; i < h + w; i += 2) {
      hRect(ctx, x + w * 0.22 + i - h * 0.6, y + i * 0.8, 10, 2, '#ffffff', alpha);
      hRect(ctx, x + w * 0.22 + i - h * 0.6 + 16, y + i * 0.8, 4, 2, '#ffffff', alpha * 0.65);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Cute 1280x720 miniature themed plushie sitting by the bed pillow!
 */
function hTinyPlushie(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  style: FurnitureStyleId
) {
  if (style === 'candy') {
    // Pastel strawberry-bunny plushie with floppy ears & bow
    hRect(ctx, x + 2, y + 18, 16, 4, 'rgba(76, 5, 25, 0.18)');
    hRoundBox(ctx, x + 3, y + 10, 14, 11, '#fbcfe8', '#831843');
    hRoundBox(ctx, x + 4, y + 3, 12, 10, '#fce7f3', '#831843');
    // Bunny ears
    hBevel(ctx, x + 3, y - 4, 4, 8, '#f9a8d4', '#831843', 1);
    hBevel(ctx, x + 13, y - 4, 4, 8, '#f9a8d4', '#831843', 1);
    hRect(ctx, x + 4, y - 2, 2, 5, '#fff1f2');
    hRect(ctx, x + 14, y - 2, 2, 5, '#fff1f2');
    // Cute eyes, rosy cheeks & red ribbon bow
    hPx(ctx, x + 7, y + 7, '#4c0519');
    hPx(ctx, x + 12, y + 7, '#4c0519');
    hRect(ctx, x + 5, y + 8, 2, 1, '#fb7185');
    hRect(ctx, x + 13, y + 8, 2, 1, '#fb7185');
    hRect(ctx, x + 8, y + 11, 4, 2, '#f43f5e');
    return;
  }
  if (style === 'space') {
    // Mini star-astronaut / lunar slime plushie with glowing cyan visor
    hRect(ctx, x + 2, y + 18, 16, 4, 'rgba(2, 6, 23, 0.28)');
    hRoundBox(ctx, x + 3, y + 9, 14, 11, '#e2e8f0', '#0f172a');
    hRoundBox(ctx, x + 3, y + 1, 14, 11, '#f8fafc', '#0f172a');
    // Visor
    hRect(ctx, x + 5, y + 4, 10, 5, '#0c4a6e');
    hRect(ctx, x + 6, y + 5, 8, 3, '#38bdf8');
    hRect(ctx, x + 7, y + 5, 3, 1, '#e0f2fe');
    // Tiny antenna & chest star
    hRect(ctx, x + 9, y - 3, 2, 4, '#94a3b8');
    hRect(ctx, x + 9, y - 4, 2, 2, '#fde047');
    hRect(ctx, x + 9, y + 14, 2, 2, '#22d3ee');
    return;
  }
  if (style === 'magic') {
    // Tiny black wizard-cat plushie wearing a miniature pointed star hat!
    hRect(ctx, x + 2, y + 18, 16, 4, 'rgba(13, 7, 23, 0.35)');
    hRoundBox(ctx, x + 3, y + 10, 14, 10, '#1e1b4b', '#090512');
    hRoundBox(ctx, x + 4, y + 4, 12, 9, '#312e81', '#090512');
    // Mini wizard hat
    hRect(ctx, x + 2, y + 3, 16, 2, '#6d28d9');
    hRect(ctx, x + 5, y + 0, 10, 3, '#6d28d9');
    hRect(ctx, x + 7, y - 3, 6, 3, '#7c3aed');
    hRect(ctx, x + 9, y - 5, 3, 2, '#7c3aed');
    hRect(ctx, x + 5, y + 2, 10, 1, '#facc15');
    // Glowing golden cat eyes
    hRect(ctx, x + 6, y + 7, 2, 2, '#fde047');
    hRect(ctx, x + 12, y + 7, 2, 2, '#fde047');
    hPx(ctx, x + 9, y + 10, '#f472b6');
    return;
  }
  if (style === 'sakura') {
    // Cute Maneki-Neko / white Shiba plushie with crimson collar & gold bell
    hRect(ctx, x + 2, y + 18, 16, 4, 'rgba(69, 10, 10, 0.18)');
    hRoundBox(ctx, x + 3, y + 10, 14, 10, '#fffbeb', '#78350f');
    hRoundBox(ctx, x + 4, y + 2, 12, 10, '#ffffff', '#78350f');
    // Pointed ears
    hRect(ctx, x + 4, y - 1, 4, 4, '#f59e0b');
    hRect(ctx, x + 12, y - 1, 4, 4, '#f59e0b');
    hRect(ctx, x + 5, y + 0, 2, 2, '#fbcfe8');
    hRect(ctx, x + 13, y + 0, 2, 2, '#fbcfe8');
    // Happy curved eyes, collar & gold bell
    hRect(ctx, x + 6, y + 6, 2, 1, '#292524');
    hRect(ctx, x + 12, y + 6, 2, 1, '#292524');
    hRect(ctx, x + 5, y + 8, 2, 1, '#fda4af');
    hRect(ctx, x + 13, y + 8, 2, 1, '#fda4af');
    hRect(ctx, x + 5, y + 11, 10, 2, '#dc2626');
    hRect(ctx, x + 9, y + 12, 2, 2, '#facc15');
    return;
  }
  if (style === 'cyber') {
    // Chibi cyan-and-magenta cyber-fox plushie with glowing neon visor
    hRect(ctx, x + 2, y + 18, 16, 4, 'rgba(0, 245, 255, 0.22)');
    hRoundBox(ctx, x + 3, y + 10, 14, 10, '#0f172a', '#00f5ff');
    hRoundBox(ctx, x + 4, y + 3, 12, 9, '#1e293b', '#00f5ff');
    // Sharp fox ears
    hRect(ctx, x + 3, y - 2, 4, 6, '#00f5ff');
    hRect(ctx, x + 13, y - 2, 4, 6, '#00f5ff');
    hRect(ctx, x + 4, y + 0, 2, 3, '#ff2a85');
    hRect(ctx, x + 14, y + 0, 2, 3, '#ff2a85');
    // Glowing magenta visor & tail spark
    hRect(ctx, x + 6, y + 6, 8, 3, '#ff2a85');
    hRect(ctx, x + 7, y + 7, 3, 1, '#ffffff');
    hRect(ctx, x + 16, y + 12, 4, 5, '#00f5ff');
    return;
  }
  // Stardew: Cozy golden-brown teddy bear plushie with cream belly & red bow
  hRect(ctx, x + 2, y + 18, 16, 4, 'rgba(35, 20, 14, 0.22)');
  hRoundBox(ctx, x + 3, y + 10, 14, 10, '#b45309', '#451a03');
  hRect(ctx, x + 6, y + 13, 8, 5, '#fde68a'); // Cream tummy
  hRoundBox(ctx, x + 4, y + 2, 12, 10, '#d97706', '#451a03');
  // Round teddy ears
  hBevel(ctx, x + 2, y + 0, 5, 5, '#b45309', '#451a03', 1);
  hBevel(ctx, x + 13, y + 0, 5, 5, '#b45309', '#451a03', 1);
  hRect(ctx, x + 7, y + 7, 6, 4, '#fef3c7'); // Snout
  hPx(ctx, x + 9, y + 8, '#451a03');
  hPx(ctx, x + 10, y + 8, '#451a03');
  hPx(ctx, x + 7, y + 5, '#1c1917');
  hPx(ctx, x + 12, y + 5, '#1c1917');
  hRect(ctx, x + 7, y + 11, 6, 2, '#dc2626'); // Red neck ribbon
}

/**
 * Delicate dangling silk ribbon bookmark with forked swallowtail tip.
 */
function hHangingBookmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  col: string,
  hiCol = '#fef9c3'
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rh = Math.max(8, Math.round(len));
  hRect(ctx, rx + 1, ry + 1, 3, rh, 'rgba(15, 8, 4, 0.28)');
  hRect(ctx, rx, ry, 3, rh - 3, col);
  hRect(ctx, rx + 1, ry, 1, rh - 4, hiCol, 0.72);
  // Forked swallowtail tip
  hRect(ctx, rx, ry + rh - 3, 1, 3, col);
  hRect(ctx, rx + 2, ry + rh - 3, 1, 3, col);
  hPx(ctx, rx + 1, ry + rh - 3, col);
}

/**
 * Koi-density 1px-outlined refined architectural panel with 4-value molding bevels.
 */
function hFinePanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = '#1c1008',
  hiBoost = 0.24,
  shBoost = -0.24
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 2 || rh <= 2) return;
  const hi = shadeHex(base, hiBoost);
  const midHi = shadeHex(base, hiBoost * 0.45);
  const sh = shadeHex(base, shBoost);
  hRect(ctx, rx, ry, rw, rh, outline);
  hRect(ctx, rx + 1, ry + 1, rw - 2, rh - 2, base);
  hRect(ctx, rx + 1, ry + 1, rw - 2, 1, hi);
  hRect(ctx, rx + 1, ry + 1, 1, rh - 2, hi);
  if (rw > 6 && rh > 6) {
    hRect(ctx, rx + 2, ry + 2, rw - 4, 1, midHi);
  }
  hRect(ctx, rx + 1, ry + rh - 2, rw - 2, 1, sh);
  hRect(ctx, rx + rw - 2, ry + 2, 1, rh - 3, sh);
}

/**
 * Architectural stepped cornice with crisp alternating 2x3 dentil teeth & specular molding ridge.
 */
function hDentilCornice(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  base: string,
  outline: string,
  accentCol?: string
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const hi = shadeHex(base, 0.28);
  const sh = shadeHex(base, -0.24);
  const deepSh = shadeHex(base, -0.38);

  // Cast shadow beneath cornice
  hRect(ctx, rx + 6, ry + 13, rw - 12, 4, 'rgba(10, 5, 16, 0.34)');
  // Top projecting crown lip
  hFinePanel(ctx, rx, ry, rw, 5, shadeHex(base, 0.1), outline);
  hRect(ctx, rx + 2, ry + 1, rw - 4, 1, hi);
  // Stepped frieze band with crisp dentil teeth
  hFinePanel(ctx, rx + 4, ry + 4, rw - 8, 6, base, outline);
  for (let dx = rx + 8; dx < rx + rw - 10; dx += 6) {
    hRect(ctx, dx, ry + 6, 3, 3, hi);
    hRect(ctx, dx, ry + 8, 3, 1, sh);
    hRect(ctx, dx + 3, ry + 6, 2, 3, deepSh);
  }
  // Lower ogee fillet trim
  hFinePanel(ctx, rx + 6, ry + 9, rw - 12, 4, accentCol ?? sh, outline);
}

/**
 * Vertically fluted architectural pilaster with carved capital, 1px highlight/shadow channels & plinth base.
 */
function hFlutedPilaster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline: string,
  trimCol?: string
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const hi = shadeHex(base, 0.24);
  const sh = shadeHex(base, -0.26);
  const groove = shadeHex(base, -0.38);

  hFinePanel(ctx, rx, ry, rw, rh, base, outline);
  // Vertical fluted grooves (1px recessed shadow + 1px catch-light ridge)
  for (let fx = rx + 3; fx < rx + rw - 3; fx += 3) {
    hRect(ctx, fx, ry + 10, 1, Math.max(4, rh - 20), groove);
    hRect(ctx, fx + 1, ry + 10, 1, Math.max(4, rh - 20), hi, 0.72);
  }
  // Carved stepped capital at top
  hFinePanel(ctx, rx - 1, ry, rw + 2, 5, shadeHex(base, 0.12), outline);
  hRect(ctx, rx + 1, ry + 5, rw - 2, 3, trimCol ?? sh);
  hRect(ctx, rx + 1, ry + 5, rw - 2, 1, hi);
  // Stepped molded plinth base at bottom
  hFinePanel(ctx, rx - 1, ry + rh - 6, rw + 2, 6, shadeHex(base, -0.08), outline);
  if (trimCol) {
    hRect(ctx, rx + 2, ry + rh - 8, rw - 4, 2, trimCol);
  }
}

/**
 * Twin-ready raised-panel cabinet door with mitered inner bevel, brass strap hinges, keyhole escutcheon & knob.
 */
function hRaisedPanelDoor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  frameCol: string,
  panelCol: string,
  outline: string,
  metalCol: string,
  hingeSide: 'left' | 'right',
  archTop = false
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const fHi = shadeHex(frameCol, 0.22);
  const fSh = shadeHex(frameCol, -0.26);
  const pHi = shadeHex(panelCol, 0.2);
  const pSh = shadeHex(panelCol, -0.24);
  const mHi = shadeHex(metalCol, 0.35);

  // Outer door frame
  hFinePanel(ctx, rx, ry, rw, rh, frameCol, outline);
  // Subtle miter corner joints
  hLine(ctx, rx + 1, ry + 1, rx + 5, ry + 5, fSh, 1, 0.7);
  hLine(ctx, rx + rw - 2, ry + 1, rx + rw - 6, ry + 5, fSh, 1, 0.7);
  hLine(ctx, rx + 1, ry + rh - 2, rx + 5, ry + rh - 6, fSh, 1, 0.7);
  hLine(ctx, rx + rw - 2, ry + rh - 2, rx + rw - 6, ry + rh - 6, fSh, 1, 0.7);

  // Recessed molded channel around inner raised panel
  const px = rx + 6;
  const py = ry + 6;
  const pw = rw - 12;
  const ph = rh - 12;
  if (pw > 8 && ph > 8) {
    if (archTop) {
      hArchFill(ctx, px, py, pw, ph, 10, fSh);
      hArchFill(ctx, px + 1, py + 1, pw - 2, ph - 2, 9, fHi);
      hArchFill(ctx, px + 2, py + 2, pw - 4, ph - 4, 8, panelCol);
      hRect(ctx, px + 3, py + ph - 3, pw - 6, 1, pSh);
    } else {
      hRect(ctx, px, py, pw, ph, fSh);
      hRect(ctx, px + 1, py + 1, pw - 1, ph - 1, fHi);
      hFinePanel(ctx, px + 2, py + 2, pw - 4, ph - 4, panelCol, fSh);
      hWoodGrain(ctx, px + 4, py + 4, pw - 8, ph - 8, pSh, pHi, true);
    }
    // Delicate carved central diamond / rosette ornament
    const cx = rx + Math.floor(rw / 2);
    const cy = ry + Math.floor(rh / 2);
    hRect(ctx, cx - 3, cy, 7, 1, pHi, 0.65);
    hRect(ctx, cx, cy - 3, 1, 7, pHi, 0.65);
    hPx(ctx, cx, cy, metalCol);
  }

  // Tiny forged strap hinges on outer jamb edge
  for (const hy of [ry + 7, ry + rh - 12]) {
    const hx = hingeSide === 'left' ? rx : rx + rw - 7;
    hRect(ctx, hx, hy, 7, 4, outline);
    hRect(ctx, hx + 1, hy + 1, 5, 2, metalCol);
    hRect(ctx, hx + 1, hy + 1, 4, 1, mHi);
  }

  // Antique keyhole escutcheon plate + gleaming brass knob on center-meeting edge
  const kx = hingeSide === 'left' ? rx + rw - 9 : rx + 4;
  const ky = ry + Math.floor(rh * 0.42);
  hRect(ctx, kx, ky - 2, 5, 11, outline);
  hRect(ctx, kx + 1, ky - 1, 3, 9, metalCol);
  hRect(ctx, kx + 1, ky - 1, 2, 2, mHi);
  // Spherical knob
  hRect(ctx, kx + 1, ky, 3, 3, mHi);
  hPx(ctx, kx + 1, ky, '#ffffff');
  // Tiny keyhole beneath knob
  hPx(ctx, kx + 2, ky + 5, outline);
  hPx(ctx, kx + 2, ky + 6, outline);
}

/**
 * Slender, museum-grade hand-crafted hardcover book (7..13px wide, 32..52px tall):
 * 1px dark outline, visible cream page-block edge at top, 3D curved spine shading,
 * raised leather ribs & gilded spine emblem!
 */
function hArtisanBook(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottomY: number,
  w: number,
  h: number,
  spineHex: string,
  trimHex = '#eab308',
  variant = 0
) {
  const rx = Math.round(x);
  const rw = Math.max(7, Math.round(w));
  const rh = Math.max(24, Math.round(h));
  const topY = Math.round(bottomY - rh);

  const outline = shadeHex(spineHex, -0.58);
  const leftSh = shadeHex(spineHex, -0.24);
  const hi = shadeHex(spineHex, 0.28);
  const midHi = shadeHex(spineHex, 0.12);
  const rightSh = shadeHex(spineHex, -0.3);
  const trimHi = shadeHex(trimHex, 0.28);

  // Subtle cream page-block edge peeking 2px above cover boards!
  hRect(ctx, rx + 1, topY - 2, rw - 2, 2, '#451a03');
  hRect(ctx, rx + 2, topY - 1, Math.max(1, rw - 4), 2, '#fefce8');
  if (rw >= 9) {
    hPx(ctx, rx + Math.floor(rw / 2), topY - 1, '#d6c5a3');
  }

  // 1px dark outline + 3D cylindrical curved spine shading
  hRect(ctx, rx, topY, rw, rh, outline);
  const innerW = rw - 2;
  hRect(ctx, rx + 1, topY + 1, innerW, rh - 2, spineHex);
  hRect(ctx, rx + 1, topY + 1, 1, rh - 2, leftSh);
  if (innerW >= 5) {
    hRect(ctx, rx + 2, topY + 1, 1, rh - 2, hi);
    if (innerW >= 7) {
      hRect(ctx, rx + 3, topY + 1, 1, rh - 2, midHi);
    }
    hRect(ctx, rx + rw - 2, topY + 1, 1, rh - 2, rightSh);
  }
  // Top/bottom headcap bands
  hRect(ctx, rx + 1, topY + 1, innerW, 1, midHi);
  hRect(ctx, rx + 1, bottomY - 2, innerW, 1, rightSh);

  // Raised leather spine ribs (1px light + 1px dark shadow) & gilded motifs by variant
  const v = ((variant % 5) + 5) % 5;
  const rib1 = topY + 6;
  const rib2 = bottomY - 7;
  hRect(ctx, rx + 1, rib1, innerW, 1, trimHex);
  hRect(ctx, rx + 1, rib1 + 1, innerW, 1, outline);
  hRect(ctx, rx + 1, rib2, innerW, 1, trimHex);
  hRect(ctx, rx + 1, rib2 + 1, innerW, 1, outline);
  if (innerW >= 6) {
    hPx(ctx, rx + 2, rib1, trimHi);
    hPx(ctx, rx + 2, rib2, trimHi);
  }

  const midY = topY + Math.floor(rh * 0.44);
  const cx = rx + Math.floor(rw / 2);
  if (v === 0) {
    // Gilded diamond crest + secondary upper fillet
    hRect(ctx, rx + 2, topY + 9, Math.max(1, innerW - 2), 1, trimHex);
    hPx(ctx, cx, midY - 2, trimHi);
    hRect(ctx, cx - 1, midY - 1, 3, 3, trimHex);
    hPx(ctx, cx, midY + 2, trimHex);
    hPx(ctx, cx, midY, '#ffffff');
  } else if (v === 1) {
    // Dark inlaid leather title patch with tiny gold lettering ticks
    hRect(ctx, rx + 2, topY + 10, Math.max(2, innerW - 2), 8, outline);
    hRect(ctx, rx + 2, topY + 12, Math.max(2, innerW - 2), 1, trimHi);
    hRect(ctx, rx + 2, topY + 15, Math.max(1, innerW - 3), 1, trimHex);
    // Mid raised rib
    hRect(ctx, rx + 1, bottomY - 13, innerW, 1, hi);
    hRect(ctx, rx + 1, bottomY - 12, innerW, 1, outline);
  } else if (v === 2) {
    // Miniature arcane star / moon rune emblem + bottom double band
    hRect(ctx, rx + 1, bottomY - 10, innerW, 1, trimHex);
    hPx(ctx, cx, midY - 2, trimHi);
    hPx(ctx, cx - 1, midY, trimHex);
    hPx(ctx, cx + 1, midY, trimHex);
    hPx(ctx, cx, midY + 2, trimHex);
    hPx(ctx, cx, midY, '#ffffff');
  } else if (v === 3) {
    // Roman numeral stripes + gilded corner bands
    hRect(ctx, rx + 2, midY - 4, Math.max(2, innerW - 2), 1, trimHex);
    hRect(ctx, rx + 2, midY - 1, Math.max(2, innerW - 2), 1, trimHi);
    hRect(ctx, rx + 2, midY + 2, Math.max(2, innerW - 2), 1, trimHex);
  } else {
    // Vertical gilded spine pinstripe + rosette dot
    hRect(ctx, cx, topY + 9, 1, Math.max(4, rh - 18), trimHex, 0.75);
    hRect(ctx, cx - 1, midY - 1, 3, 3, trimHi);
    hPx(ctx, cx, midY, spineHex);
  }
}

/**
 * Refined 1px-outlined diagonally leaning hardcover book with cylindrical highlight & cream page edge.
 */
function hArtisanLeaningBook(
  ctx: CanvasRenderingContext2D,
  bx: number,
  bottomY: number,
  w: number,
  h: number,
  tiltDir: -1 | 1,
  spineHex: string,
  trimHex = '#eab308'
) {
  const rw = Math.max(7, Math.round(w));
  const rh = Math.max(24, Math.round(h));
  const outline = shadeHex(spineHex, -0.58);
  const hi = shadeHex(spineHex, 0.28);
  const sh = shadeHex(spineHex, -0.28);
  for (let row = 0; row < rh; row++) {
    const shift = Math.round(((rh - row) / rh) * 9) * tiltDir;
    const rx = Math.round(bx + shift);
    const ry = Math.round(bottomY - rh + row);
    if (row === 0) {
      // Cream page edge peeking on top
      hRect(ctx, rx + 1, ry - 1, rw - 2, 1, '#fefce8');
    }
    hRect(ctx, rx, ry, rw, 1, outline);
    if (row >= 1 && row < rh - 1 && rw > 3) {
      hRect(ctx, rx + 1, ry, rw - 2, 1, spineHex);
      hRect(ctx, rx + 2, ry, 1, 1, hi);
      hRect(ctx, rx + rw - 2, ry, 1, 1, sh);
      if (row === 6 || row === rh - 7 || row === Math.floor(rh * 0.48)) {
        hRect(ctx, rx + 1, ry, rw - 2, 1, trimHex);
      }
    }
  }
}

/**
 * Horizontal stacked hardcover tomes showing cream page-block striations & tiny brass clasp!
 */
function hHorizontalBookStack(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottomY: number,
  books: readonly { w: number; h: number; cover: string; trim: string; dx?: number }[]
) {
  let curY = Math.round(bottomY);
  for (const b of books) {
    const bx = Math.round(x + (b.dx ?? 0));
    const bw = Math.round(b.w);
    const bh = Math.max(7, Math.round(b.h));
    const topY = curY - bh;
    const out = shadeHex(b.cover, -0.56);
    const hi = shadeHex(b.cover, 0.26);
    const sh = shadeHex(b.cover, -0.22);

    // Outer 1px cover outline
    hRect(ctx, bx, topY, bw, bh, out);
    // Top hardcover board
    hRect(ctx, bx + 1, topY + 1, bw - 2, 2, b.cover);
    hRect(ctx, bx + 2, topY + 1, bw - 4, 1, hi);
    // Bottom hardcover board
    hRect(ctx, bx + 1, curY - 2, bw - 2, 1, sh);
    // Spine rounded cap on left end + recessed cream page block on right!
    hRect(ctx, bx + 1, topY + 2, 5, bh - 3, b.cover);
    hRect(ctx, bx + 2, topY + 3, 1, bh - 5, hi);
    hRect(ctx, bx + 6, topY + 3, bw - 8, bh - 5, '#fef3c7');
    for (let py = topY + 4; py < curY - 2; py += 2) {
      hRect(ctx, bx + 7, py, bw - 10, 1, '#d6c5a3');
    }
    // Tiny brass clasp / gold spine band
    hRect(ctx, bx + 1, topY + Math.floor(bh / 2), 5, 1, b.trim);
    hRect(ctx, bx + bw - 9, topY + 1, 3, bh - 2, b.trim);
    hPx(ctx, bx + bw - 8, topY + 2, '#ffffff');
    curY = topY;
  }
}

/**
 * Museum-grade faceted crystal orb on a sculpted triple-claw antique brass tripod stand!
 */
function hOrnateCrystalOrb(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  timeMs: number,
  orbColor = '#7e22ce',
  glowColor = '#c084fc'
) {
  const icx = Math.round(cx);
  const by = Math.round(bottomY);
  const cy = by - 21;
  const r = 12;
  const pulse = 0.65 + 0.35 * Math.sin(timeMs / 340);

  // Subtle stepped arcane shimmer ring behind orb (pure crisp fillRect)
  hEllipseFill(ctx, icx, cy, r + 5, r + 4, glowColor, 0.14 * pulse);
  hEllipseFill(ctx, icx, cy, r + 3, r + 2, glowColor, 0.18 * pulse);

  // Sculpted stepped brass tripod base & central stem
  hRect(ctx, icx - 11, by - 3, 22, 3, '#451a03');
  hRect(ctx, icx - 10, by - 2, 20, 1, '#eab308');
  hRect(ctx, icx - 8, by - 5, 16, 3, '#451a03');
  hRect(ctx, icx - 7, by - 4, 14, 1, '#facc15');
  hRect(ctx, icx - 4, by - 10, 8, 6, '#451a03');
  hRect(ctx, icx - 3, by - 9, 6, 4, '#ca8a04');
  hRect(ctx, icx - 2, by - 9, 2, 4, '#fef08a');

  // Deep multi-stop faceted glass sphere
  hEllipseFill(ctx, icx, cy, r + 1, r + 1, '#1e0b38');
  hEllipseFill(ctx, icx, cy, r, r, shadeHex(orbColor, -0.35));
  hEllipseFill(ctx, icx - 1, cy - 1, r - 2, r - 2, orbColor);
  hEllipseFill(ctx, icx - 2, cy - 2, r - 4, r - 4, glowColor);

  // Swirling inner cosmic nebula wisp & twinkling star specks
  const ang = timeMs * 0.0018;
  const wx = Math.round(Math.cos(ang) * 4);
  const wy = Math.round(Math.sin(ang) * 3);
  hEllipseFill(ctx, icx + wx, cy + wy, 4, 2, '#38bdf8', 0.62);
  hEllipseFill(ctx, icx - wx, cy - wy + 2, 3, 2, '#f472b6', 0.55);
  hPx(ctx, icx + wx + 1, cy - 2, '#ffffff');
  hPx(ctx, icx - 3, cy + 3, '#fef08a');
  if (Math.sin(timeMs / 220) > 0.2) {
    hSparkle(ctx, icx + 3, cy - 4, 2, '#e9d5ff', '#ffffff', 0.9);
  }

  // Curved glass specular crescent highlight (top-left) & subtle bottom-right bounce glint
  hRect(ctx, icx - 7, cy - 8, 5, 2, '#f5d0fe', 0.85);
  hRect(ctx, icx - 8, cy - 6, 2, 4, '#f5d0fe', 0.78);
  hRect(ctx, icx - 6, cy - 7, 2, 2, '#ffffff');
  hRect(ctx, icx + 4, cy + 6, 4, 1, '#e9d5ff', 0.6);

  // Triple brass claw talons curving up & gripping the lower orb equator!
  hLine(ctx, icx - 10, by - 12, icx - 7, by - 6, '#451a03', 3);
  hLine(ctx, icx - 9, by - 12, icx - 6, by - 6, '#eab308', 1);
  hPx(ctx, icx - 10, by - 13, '#fef08a');
  hLine(ctx, icx + 10, by - 12, icx + 7, by - 6, '#451a03', 3);
  hLine(ctx, icx + 9, by - 12, icx + 6, by - 6, '#ca8a04', 1);
  hPx(ctx, icx + 10, by - 13, '#fef08a');
  // Center front talon
  hRect(ctx, icx - 1, by - 14, 3, 6, '#451a03');
  hRect(ctx, icx, by - 13, 1, 5, '#fef08a');
}

/**
 * Delicate 1px-outlined curved glass alchemy flask with cork stopper, liquid meniscus & rising micro-bubbles.
 */
function hAlchemyFlask(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  liquidHex: string,
  shape: 'round' | 'teardrop' | 'tall',
  timeMs: number,
  phase = 0
) {
  const icx = Math.round(cx);
  const by = Math.round(bottomY);
  const liqHi = shadeHex(liquidHex, 0.35);
  const liqSh = shadeHex(liquidHex, -0.28);
  const glassOut = '#1e293b';

  if (shape === 'tall') {
    // Slender apothecary bottle
    hRect(ctx, icx - 6, by - 22, 12, 22, glassOut);
    hRect(ctx, icx - 5, by - 21, 10, 20, '#cbd5e1', 0.45);
    hRect(ctx, icx - 5, by - 14, 10, 13, liquidHex);
    hRect(ctx, icx - 5, by - 14, 10, 2, liqHi);
    hRect(ctx, icx + 2, by - 12, 3, 11, liqSh);
    // Neck & lip & cork
    hRect(ctx, icx - 3, by - 28, 6, 7, glassOut);
    hRect(ctx, icx - 2, by - 27, 4, 6, '#e2e8f0', 0.65);
    hRect(ctx, icx - 4, by - 29, 8, 2, '#94a3b8');
    hRect(ctx, icx - 2, by - 32, 4, 4, '#92400e');
    hRect(ctx, icx - 2, by - 32, 2, 2, '#d97706');
    // Curved specular shine
    hRect(ctx, icx - 4, by - 19, 1, 15, '#ffffff', 0.85);
    hPx(ctx, icx - 3, by - 18, '#ffffff');
    // Rising bubble
    const bOff = Math.floor(((timeMs / 130) + phase * 5) % 10);
    hPx(ctx, icx + 1, by - 4 - bOff, '#ffffff');
    return;
  }

  const rx = shape === 'round' ? 8 : 7;
  const ry = shape === 'round' ? 8 : 9;
  const bodyCy = by - ry;

  // Glass bulb outline & translucent upper empty glass
  hEllipseFill(ctx, icx, bodyCy, rx + 1, ry + 1, glassOut);
  hEllipseFill(ctx, icx, bodyCy, rx, ry, '#cbd5e1', 0.35);

  // Glowing liquid filling lower 65% of bulb with crisp bright meniscus!
  for (let dy = -2; dy <= ry - 1; dy++) {
    const t = dy / ry;
    const span = Math.round((rx - 1) * Math.sqrt(Math.max(0, 1 - t * t)));
    if (span <= 0) continue;
    const col = dy <= -1 ? liqHi : dy >= ry - 3 ? liqSh : liquidHex;
    hRect(ctx, icx - span, bodyCy + dy, span * 2, 1, col);
  }
  // Curved meniscus highlight
  hRect(ctx, icx - Math.max(2, rx - 3), bodyCy - 2, Math.max(4, (rx - 3) * 2), 1, '#ffffff', 0.72);

  // Slender neck, flared glass rim & wooden cork
  const neckTop = bodyCy - ry - 7;
  hRect(ctx, icx - 3, neckTop, 6, 8, glassOut);
  hRect(ctx, icx - 2, neckTop + 1, 4, 7, '#e2e8f0', 0.55);
  hRect(ctx, icx - 4, neckTop - 1, 8, 2, '#94a3b8');
  hRect(ctx, icx - 3, neckTop - 1, 3, 1, '#ffffff');
  hRect(ctx, icx - 2, neckTop - 4, 4, 3, '#78350f');
  hRect(ctx, icx - 2, neckTop - 4, 2, 2, '#b45309');

  // Crisp 1px curved glass highlight on left wall
  hRect(ctx, icx - rx + 2, bodyCy - 4, 1, 6, '#ffffff', 0.9);
  hPx(ctx, icx - rx + 3, bodyCy - 5, '#ffffff');

  // Animated rising micro-bubbles
  const bub = Math.floor(((timeMs / 110) + phase * 7) % 12);
  hPx(ctx, icx + (bub % 2), by - 4 - bub, '#ffffff');
  if (bub > 5) {
    hPx(ctx, icx - 1, neckTop - 5 - (bub - 5), liqHi);
  }
}

/**
 * Slender taper candle in brass saucer holder with wax drips & crisp stepped glow halo.
 */
function hTaperCandle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  h: number,
  waxCol: string,
  flameCol: string,
  timeMs: number,
  phase = 0
) {
  const icx = Math.round(cx);
  const by = Math.round(bottomY);
  const topY = by - 4 - Math.round(h);
  // Brass saucer with curved thumb loop
  hRect(ctx, icx - 6, by - 3, 12, 3, '#451a03');
  hRect(ctx, icx - 5, by - 2, 10, 1, '#eab308');
  hRect(ctx, icx - 3, by - 2, 4, 1, '#fef08a');
  hRect(ctx, icx + 5, by - 5, 3, 3, '#ca8a04');
  hPx(ctx, icx + 6, by - 4, '#140b24');
  // Candle body + melted wax drips
  hRect(ctx, icx - 3, topY, 6, by - 3 - topY, '#78350f');
  hRect(ctx, icx - 2, topY + 1, 4, by - 4 - topY, waxCol);
  hRect(ctx, icx - 2, topY + 1, 1, by - 4 - topY, '#ffffff', 0.65);
  hRect(ctx, icx + 1, topY + 2, 1, 5, '#ffffff', 0.85);
  // Wick & flickering teardrop flame + crisp stepped pixel halo (zero shadowBlur!)
  hPx(ctx, icx, topY - 1, '#1c1917');
  const sway = Math.round(Math.sin(timeMs / 160 + phase) * 0.8);
  hEllipseFill(ctx, icx + sway, topY - 5, 8, 7, flameCol, 0.14);
  hEllipseFill(ctx, icx + sway, topY - 5, 4, 4, flameCol, 0.24);
  hRect(ctx, icx - 1 + sway, topY - 6, 3, 5, flameCol);
  hPx(ctx, icx + sway, topY - 7, flameCol);
  hRect(ctx, icx + sway, topY - 5, 1, 3, '#ffffff');
}

/**
 * Stacked rolled parchment scrolls with visible spiral paper ends, ribbon & wax seal.
 */
function hRolledScrolls(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottomY: number,
  w: number,
  ribbonCol: string,
  count = 2
) {
  const rx = Math.round(x);
  const rw = Math.round(w);
  for (let i = 0; i < count; i++) {
    const sy = Math.round(bottomY - 7 - i * 7);
    const sx = rx + (i % 2) * 3;
    hRect(ctx, sx, sy, rw, 7, '#5c341d');
    hRect(ctx, sx + 1, sy + 1, rw - 2, 5, '#fef3c7');
    hRect(ctx, sx + 2, sy + 1, rw - 4, 1, '#ffffff');
    hRect(ctx, sx + 1, sy + 5, rw - 2, 1, '#d6c5a3');
    // Coiled spiral parchment ends
    hRect(ctx, sx + 1, sy + 2, 2, 3, '#d97706');
    hPx(ctx, sx + 2, sy + 3, '#5c341d');
    hRect(ctx, sx + rw - 3, sy + 2, 2, 3, '#b45309');
    // Silk tie ribbon + crimson/gold wax seal
    const mx = sx + Math.floor(rw / 2) - 2;
    hRect(ctx, mx, sy, 4, 7, ribbonCol);
    hRect(ctx, mx + 1, sy + 1, 1, 5, shadeHex(ribbonCol, 0.35));
    hRect(ctx, mx + 1, sy + 2, 3, 3, '#dc2626');
    hPx(ctx, mx + 1, sy + 2, '#fda4af');
  }
}

/**
 * Soft woven bedside carpet with knotted tassels peeking out beneath and beside each bed.
 */
function hBedsideWovenRug(
  ctx: CanvasRenderingContext2D,
  style: FurnitureStyleId,
  timeMs: number
) {
  if (style === 'candy') {
    // Scalloped strawberry-cream lace bedside mat with ruffled ribbon fringe
    hEllipseFill(ctx, 1138, 492, 118, 44, 'rgba(131, 24, 67, 0.16)');
    hRoundBox(ctx, 1024, 434, 104, 96, '#f9a8d4', '#db2777');
    hRoundBox(ctx, 1032, 442, 88, 80, '#fff1f2', '#f472b6');
    // Delicate ruffled white lace scallops along left & bottom mat edges
    for (let fy = 438; fy <= 522; fy += 10) {
      hEllipseFill(ctx, 1022, fy, 5, 5, '#ffffff');
      hPx(ctx, 1020, fy, '#fbcfe8');
    }
    for (let fx = 1030; fx <= 1254; fx += 12) {
      hEllipseFill(ctx, fx, 530, 6, 4, '#ffffff');
      hPx(ctx, fx, 531, '#f9a8d4');
    }
    // Tiny woven sugar hearts on left exposed mat area
    hRect(ctx, 1042, 500, 6, 4, '#fb7185');
    hRect(ctx, 1044, 504, 2, 2, '#fb7185');
    hRect(ctx, 1068, 504, 6, 4, '#38bdf8');
    hRect(ctx, 1070, 508, 2, 2, '#38bdf8');
    return;
  }
  if (style === 'space') {
    // Sleek illuminated starship dock mat beneath cryo-pod & nightstand
    const p = 0.22 + 0.08 * Math.sin(timeMs / 480);
    hTrapezoid(ctx, 1142, 432, 226, 244, 104, '#0c162b', '#06b6d4', 2);
    hRect(ctx, 1036, 442, 212, 84, '#082f49', 0.45);
    for (let gx = 1044; gx <= 1244; gx += 20) {
      hRect(ctx, gx, 442, 1, 84, '#22d3ee', p);
    }
    for (let gy = 452; gy <= 520; gy += 16) {
      hRect(ctx, 1036, gy, 212, 1, '#38bdf8', p);
    }
    // Glowing corner edge ticks
    hRect(ctx, 1032, 526, 28, 3, '#22d3ee');
    hRect(ctx, 1222, 526, 28, 3, '#c084fc');
    return;
  }
  if (style === 'magic') {
    // Deep velvet mystic runner with gold fringe tassels & stitched runes
    hRoundBox(ctx, 1024, 436, 238, 96, 'rgba(9, 4, 18, 0.34)', 'rgba(9, 4, 18, 0.16)');
    // Knotted golden silk fringe tassels along left & bottom edges
    for (let fy = 442; fy <= 524; fy += 8) {
      hRect(ctx, 1016, fy, 10, 3, '#facc15');
      hRect(ctx, 1016, fy + 3, 9, 1, '#a16207');
    }
    for (let fx = 1034; fx <= 1250; fx += 10) {
      hRect(ctx, fx, 530, 4, 7, '#facc15');
      hRect(ctx, fx + 1, 530, 2, 5, '#fef08a');
    }
    hRoundBox(ctx, 1026, 436, 232, 94, '#4c1d95', '#140921');
    hRoundBox(ctx, 1034, 444, 216, 78, '#581c87', '#facc15');
    // Stitched rune diamonds on visible front/left runner
    for (const [rx, ry] of [[1048, 504], [1076, 508], [1148, 522], [1212, 522]]) {
      hSparkle(ctx, rx, ry, 3, '#facc15', '#fef9c3', 0.85);
    }
    return;
  }
  if (style === 'sakura') {
    // Woven rush-straw tatami bedside mat with crimson brocade rim & silk fringes
    hRoundBox(ctx, 1024, 436, 240, 96, 'rgba(42, 18, 12, 0.2)', 'rgba(42, 18, 12, 0.1)');
    for (let fy = 444; fy <= 522; fy += 8) {
      hRect(ctx, 1016, fy, 10, 3, '#fde68a');
      hRect(ctx, 1016, fy + 3, 9, 1, '#b45309');
    }
    for (let fx = 1036; fx <= 1250; fx += 12) {
      hRect(ctx, fx, 530, 4, 6, '#fde68a');
    }
    hRoundBox(ctx, 1026, 436, 234, 94, '#9f1239', '#4c0519');
    hRoundBox(ctx, 1034, 444, 218, 78, '#d4c890', '#facc15');
    for (let sy = 450; sy < 518; sy += 5) {
      hRect(ctx, 1038, sy, 210, 1, sy % 10 === 0 ? '#e3d9a8' : '#bfb177');
    }
    // Delicate embroidered cherry petal on left exposed mat
    hEllipseFill(ctx, 1054, 504, 7, 4, '#f472b6');
    hEllipseFill(ctx, 1052, 503, 3, 2, '#fff1f2');
    return;
  }
  if (style === 'cyber') {
    // Chamfered neon-stitched hex-weave floor pad under cyber pod & dock
    const p = 0.24 + 0.08 * Math.sin(timeMs / 340);
    hTrapezoid(ctx, 1142, 434, 224, 244, 100, '#090d1c', '#00f5ff', 2);
    hRect(ctx, 1038, 444, 208, 80, '#111827');
    for (let gx = 1048; gx <= 1236; gx += 18) {
      hRect(ctx, gx, 446, 2, 76, '#1e293b');
    }
    hRect(ctx, 1034, 528, 104, 3, '#00f5ff', 0.85);
    hRect(ctx, 1146, 528, 104, 3, '#ff2a85', 0.85);
    hRect(ctx, 1030, 456, 3, 56, '#00f5ff', p + 0.4);
    return;
  }
  // Stardew: Cozy hand-loomed terracotta & cream bedside runner with individual knotted wool fringes!
  hRoundBox(ctx, 1024, 436, 240, 96, 'rgba(28, 16, 8, 0.22)', 'rgba(28, 16, 8, 0.1)');
  for (let fy = 442; fy <= 524; fy += 8) {
    const len = 10 + Math.floor(hash2d(fy, 19) * 4);
    hRect(ctx, 1026 - len, fy, len, 3, '#fef3c7');
    hRect(ctx, 1026 - len, fy + 3, len, 1, '#c8b288');
  }
  for (let fx = 1034; fx <= 1252; fx += 10) {
    const len = 6 + Math.floor(hash2d(fx, 23) * 3);
    hRect(ctx, fx, 530, 4, len, '#fef3c7');
    hRect(ctx, fx + 4, 530, 1, len, '#c8b288');
  }
  hRoundBox(ctx, 1026, 436, 234, 94, '#9a3412', '#431407');
  hRoundBox(ctx, 1034, 444, 218, 78, '#c2410c', '#fef3c7');
  hRoundBox(ctx, 1042, 452, 202, 62, '#fed7aa', '#9a3412');
  // Subtle woven diamond motifs on exposed mat border
  for (const [dx, dy] of [[1052, 504], [1074, 504], [1142, 522], [1214, 522]]) {
    hRect(ctx, dx - 3, dy - 1, 7, 3, '#9a3412');
    hRect(ctx, dx - 1, dy - 3, 3, 7, '#9a3412');
    hPx(ctx, dx, dy, '#facc15');
  }
}

/**
 * Carved theme-matched bedside nightstand side-table (x=1036..1092, y=424..494)
 * with miniature glowing theme lamp & cute plushie/mug, cleanly tucked beside EVERY bed!
 */
function hBedsideNightstand(
  ctx: CanvasRenderingContext2D,
  style: FurnitureStyleId,
  timeMs: number
) {
  const nx = 1038;
  const ny = 428;
  const nw = 54;
  const nh = 54;
  const glowPulse = 0.78 + 0.22 * Math.sin(timeMs / 420);

  // Soft floor contact shadow under nightstand feet
  hEllipseFill(ctx, nx + nw / 2, ny + nh + 8, 30, 6, 'rgba(12, 8, 18, 0.3)');

  if (style === 'candy') {
    // Wafer-biscuit nightstand with dripping pink frosting, heart drawer & gumdrop lamp + cocoa mug
    hCarvedFoot(ctx, nx + 10, ny + nh - 2, 10, 9, '#c97b46', '#5c2e14');
    hCarvedFoot(ctx, nx + nw - 10, ny + nh - 2, 10, 9, '#c97b46', '#5c2e14');
    hRoundBox(ctx, nx + 2, ny + 8, nw - 4, nh - 8, '#f5c098', '#6b3416');
    // Pastel strawberry drawer + heart pull
    hRoundBox(ctx, nx + 7, ny + 18, nw - 14, 18, '#fbcfe8', '#831843');
    hRect(ctx, nx + 24, ny + 25, 6, 4, '#f43f5e');
    hPx(ctx, nx + 26, ny + 29, '#f43f5e');
    // Lower open shelf with tiny rolled pink towel
    hRoundBox(ctx, nx + 8, ny + 40, nw - 16, 10, '#fff1f2', '#db2777');
    hRoundBox(ctx, nx + 12, ny + 42, 26, 6, '#6ee7b7', '#065f46');
    // Overhanging frosted wafer tabletop
    hRoundBox(ctx, nx - 2, ny, nw + 4, 12, '#ffffff', '#db2777');
    for (let dx = nx + 2; dx < nx + nw - 4; dx += 10) {
      hArchFill(ctx, dx, ny + 9, 8, 6, 3, '#f9a8d4');
    }
    // Mini glowing cotton-candy gumdrop bedside lamp (left)
    hEllipseFill(ctx, nx + 15, ny - 12, 18, 16, '#fbcfe8', 0.22 * glowPulse);
    hEllipseFill(ctx, nx + 15, ny - 12, 10, 9, '#fef08a', 0.25 * glowPulse);
    hTrapezoid(ctx, nx + 15, ny - 4, 8, 13, 5, '#f472b6', '#831843', 1);
    hArchBevel(ctx, nx + 7, ny - 19, 16, 16, 8, '#fde047', '#db2777', 2);
    hRect(ctx, nx + 11, ny - 15, 5, 5, '#ffffff', 0.85);
    // Cute frosted strawberry milk mug with marshmallow (right)
    hRoundBox(ctx, nx + 33, ny - 11, 14, 12, '#ffffff', '#831843');
    hRect(ctx, nx + 46, ny - 8, 4, 6, '#f9a8d4');
    hRect(ctx, nx + 36, ny - 10, 8, 3, '#f472b6');
    hRect(ctx, nx + 38, ny - 12, 4, 3, '#fff1f2');
    return;
  }

  if (style === 'space') {
    // Cantilevered titanium bedside dock with glowing cyan holo-lamp & zero-G star-tea flask
    hTrapezoid(ctx, nx + 12, ny + nh - 2, 12, 8, 9, '#334155', '#020617', 1);
    hTrapezoid(ctx, nx + nw - 12, ny + nh - 2, 12, 8, 9, '#334155', '#020617', 1);
    hBevel(ctx, nx + 2, ny + 8, nw - 4, nh - 8, '#1e293b', '#020617', 2);
    hBevel(ctx, nx + 8, ny + 18, nw - 16, 16, '#0f172a', '#38bdf8', 1);
    hRect(ctx, nx + 14, ny + 24, 20, 3, '#22d3ee');
    hRect(ctx, nx + 36, ny + 24, 6, 3, '#c084fc');
    hBevel(ctx, nx + 8, ny + 38, nw - 16, 11, '#090f1d', '#334155', 1);
    hRect(ctx, nx + 12, ny + 42, 14, 3, '#38bdf8', 0.65);
    // Chamfered titanium top deck
    hTrapezoid(ctx, nx + nw / 2, ny, nw + 6, nw, 10, '#475569', '#020617', 2);
    hRect(ctx, nx + 4, ny + 7, nw - 8, 2, '#22d3ee');
    // Mini levitating holo-orb bedside lamp (left)
    const bob = Math.round(Math.sin(timeMs / 460) * 2);
    hEllipseFill(ctx, nx + 15, ny - 12 + bob, 18, 16, '#22d3ee', 0.2 * glowPulse);
    hTrapezoid(ctx, nx + 15, ny - 4, 10, 14, 5, '#334155', '#020617', 1);
    hEllipseFill(ctx, nx + 15, ny - 13 + bob, 8, 8, '#0c4a6e');
    hEllipseFill(ctx, nx + 15, ny - 13 + bob, 6, 6, '#38bdf8');
    hRect(ctx, nx + 12, ny - 16 + bob, 3, 3, '#ffffff');
    // Sealed glowing star-tea tumbler (right)
    hRoundBox(ctx, nx + 34, ny - 13, 12, 14, '#0c4a6e', '#67e8f9');
    hRect(ctx, nx + 37, ny - 9, 6, 7, '#a5f3fc');
    hRect(ctx, nx + 36, ny - 15, 8, 3, '#94a3b8');
    return;
  }

  if (style === 'magic') {
    // Carved gothic amethyst-oak nightstand with golden rune drawer, crystal candle & potion vial
    hCarvedFoot(ctx, nx + 10, ny + nh - 2, 10, 9, '#ca8a04', '#2e1a47');
    hCarvedFoot(ctx, nx + nw - 10, ny + nh - 2, 10, 9, '#ca8a04', '#2e1a47');
    hBevel(ctx, nx + 2, ny + 8, nw - 4, nh - 8, '#2e1a47', '#0d0717', 2);
    hBevel(ctx, nx + 7, ny + 18, nw - 14, 16, '#3b2454', '#0d0717', 1);
    hRect(ctx, nx + 23, ny + 24, 8, 4, '#facc15');
    hBevel(ctx, nx + 7, ny + 38, nw - 14, 12, '#1e1038', '#0d0717', 1);
    // Tiny stacked leather spellbook on lower shelf
    hBevel(ctx, nx + 11, ny + 42, 24, 7, '#6d28d9', '#0d0717', 1);
    hRect(ctx, nx + 14, ny + 44, 18, 2, '#facc15');
    // Gilded overhanging tabletop
    hBevel(ctx, nx - 2, ny, nw + 4, 10, '#4a2b5e', '#0d0717', 2);
    hRect(ctx, nx + 2, ny + 7, nw - 4, 2, '#eab308');
    // Mini glowing crystal-orb bedside lantern (left)
    hEllipseFill(ctx, nx + 15, ny - 12, 19, 16, '#c084fc', 0.22 * glowPulse);
    hEllipseFill(ctx, nx + 15, ny - 12, 11, 10, '#fde047', 0.22 * glowPulse);
    hTrapezoid(ctx, nx + 15, ny - 5, 8, 14, 6, '#ca8a04', '#451a03', 1);
    hEllipseFill(ctx, nx + 15, ny - 13, 8, 8, '#581c87');
    hEllipseFill(ctx, nx + 15, ny - 13, 6, 6, '#d8b4fe');
    hRect(ctx, nx + 12, ny - 16, 3, 3, '#ffffff');
    // Glowing emerald dream-potion flask (right)
    hEllipseFill(ctx, nx + 39, ny - 5, 7, 7, '#064e3b');
    hEllipseFill(ctx, nx + 39, ny - 5, 5, 5, '#34d399');
    hRect(ctx, nx + 37, ny - 14, 4, 5, '#cbd5e1');
    hRect(ctx, nx + 37, ny - 16, 4, 3, '#92400e');
    hPx(ctx, nx + 36, ny - 7, '#ffffff');
    return;
  }

  if (style === 'sakura') {
    // Low Hinoki Cedar Tansu Bedside Chest with dark iron corner clasps, mini lamp & matcha set!
    hCarvedFoot(ctx, nx + 10, ny + nh - 2, 12, 8, '#3b1e0f', '#1c0e07');
    hCarvedFoot(ctx, nx + nw - 10, ny + nh - 2, 12, 8, '#3b1e0f', '#1c0e07');
    hBevel(ctx, nx + 2, ny + 8, nw - 4, nh - 8, '#6e4026', '#211109', 2);
    hWoodGrain(ctx, nx + 5, ny + 12, nw - 10, nh - 16, '#4a2816', '#8c5633');
    // Twin tansu drawers with wrought-iron pulls & corner clasps
    hBevel(ctx, nx + 7, ny + 16, nw - 14, 15, '#854e30', '#2b160b', 1);
    hRect(ctx, nx + 23, ny + 22, 8, 3, '#27272a');
    hRect(ctx, nx + 25, ny + 22, 4, 1, '#facc15');
    hBevel(ctx, nx + 7, ny + 34, nw - 14, 15, '#854e30', '#2b160b', 1);
    hRect(ctx, nx + 23, ny + 40, 8, 3, '#27272a');
    hRect(ctx, nx + 25, ny + 40, 4, 1, '#facc15');
    // Iron corner clasps
    hRect(ctx, nx + 3, ny + 10, 5, 5, '#27272a');
    hRect(ctx, nx + nw - 8, ny + 10, 5, 5, '#27272a');
    // Overhanging lacquered cedar top
    hBevel(ctx, nx - 2, ny, nw + 4, 10, '#4a2816', '#1c0e07', 2);
    hRect(ctx, nx + 2, ny + 7, nw - 4, 2, '#9f1239');
    // Mini glowing sakura-washi table lantern (left)
    hEllipseFill(ctx, nx + 15, ny - 11, 18, 15, '#fef08a', 0.2 * glowPulse);
    hBevel(ctx, nx + 8, ny - 18, 14, 18, '#fff7ed', '#4a2816', 1);
    hRect(ctx, nx + 10, ny - 15, 10, 12, '#fef08a');
    hRect(ctx, nx + 12, ny - 12, 6, 6, '#ffffff');
    hRect(ctx, nx + 8, ny - 10, 14, 1, '#7c4a2d');
    // Steaming celadon yunomi matcha teacup + pink sakura mochi (right)
    hRoundBox(ctx, nx + 32, ny - 11, 12, 12, '#15803d', '#052e16');
    hRect(ctx, nx + 34, ny - 10, 8, 3, '#bef264');
    const stY = Math.round((timeMs / 100) % 12);
    hRect(ctx, nx + 37, ny - 14 - stY, 2, 4, '#ffffff', 0.65);
    hEllipseFill(ctx, nx + 47, ny - 2, 5, 3, '#f472b6');
    hPx(ctx, nx + 46, ny - 3, '#fff1f2');
    return;
  }

  if (style === 'cyber') {
    // Chamfered carbon-fiber bedside charging dock with neon strip, holo-lamp & energy can!
    hTrapezoid(ctx, nx + 11, ny + nh - 2, 12, 8, 9, '#1e293b', '#020617', 1);
    hTrapezoid(ctx, nx + nw - 11, ny + nh - 2, 12, 8, 9, '#1e293b', '#020617', 1);
    hBevel(ctx, nx + 2, ny + 8, nw - 4, nh - 8, '#111827', '#020617', 2);
    hRect(ctx, nx + 4, ny + 12, 3, nh - 16, '#00f5ff');
    hRect(ctx, nx + nw - 7, ny + 12, 3, nh - 16, '#ff2a85');
    hBevel(ctx, nx + 10, ny + 18, nw - 20, 14, '#090d1c', '#334155', 1);
    hRect(ctx, nx + 16, ny + 23, 22, 4, '#00f5ff');
    hBevel(ctx, nx + 10, ny + 36, nw - 20, 12, '#090d1c', '#334155', 1);
    hRect(ctx, nx + 16, ny + 40, 22, 4, '#ff2a85');
    // Chamfered carbon tabletop with wireless charge pad
    hTrapezoid(ctx, nx + nw / 2, ny, nw + 6, nw, 10, '#1e293b', '#020617', 2);
    hRect(ctx, nx + 6, ny + 7, nw - 12, 2, '#00f5ff');
    // Mini glowing neon holo-cat/prism lamp (left)
    hEllipseFill(ctx, nx + 15, ny - 12, 18, 16, '#00f5ff', 0.2 * glowPulse);
    hEllipseFill(ctx, nx + 15, ny - 12, 10, 9, '#ff2a85', 0.16 * glowPulse);
    hTrapezoid(ctx, nx + 15, ny - 4, 10, 14, 5, '#0f172a', '#00f5ff', 1);
    hTrapezoid(ctx, nx + 15, ny - 19, 6, 16, 8, '#00f5ff', '#ffffff', 1);
    hTrapezoid(ctx, nx + 15, ny - 11, 16, 6, 7, '#ff2a85', '#ffffff', 1);
    // Glowing cyber energy drink can (right)
    hRoundBox(ctx, nx + 35, ny - 13, 11, 14, '#0f172a', '#00f5ff');
    hRect(ctx, nx + 38, ny - 9, 5, 7, '#ff2a85');
    hRect(ctx, nx + 37, ny - 13, 7, 2, '#cbd5e1');
    return;
  }

  // Stardew: Carved walnut bedside nightstand with woodgrain, brass knob, warm pleated mini lamp & steaming cocoa mug!
  hCarvedFoot(ctx, nx + 10, ny + nh - 2, 10, 9, '#5c341d', '#1c1008');
  hCarvedFoot(ctx, nx + nw - 10, ny + nh - 2, 10, 9, '#5c341d', '#1c1008');
  hBevel(ctx, nx + 2, ny + 8, nw - 4, nh - 8, '#7c4d2b', '#23140e', 2);
  hWoodGrain(ctx, nx + 5, ny + 12, nw - 10, nh - 16, '#593318', '#a46d3d');
  // Cast shadow beneath overhanging walnut tabletop
  hRect(ctx, nx + 4, ny + 10, nw - 8, 4, 'rgba(20, 10, 5, 0.34)');
  // Top drawer with brass pull
  hBevel(ctx, nx + 7, ny + 16, nw - 14, 16, '#9a6338', '#3b1e0a', 1);
  hEllipseFill(ctx, nx + nw / 2, ny + 24, 4, 2, '#facc15');
  hPx(ctx, nx + nw / 2 - 1, ny + 23, '#fef9c3');
  // Lower cubby with stacked bedtime storybooks + bookmark
  hBevel(ctx, nx + 7, ny + 36, nw - 14, 14, '#3d2010', '#1c1008', 1);
  hBevel(ctx, nx + 10, ny + 43, 24, 6, '#dc2626', '#450a0a', 1);
  hBevel(ctx, nx + 12, ny + 38, 22, 5, '#0284c7', '#0c4a6e', 1);
  hRect(ctx, nx + 22, ny + 43, 2, 7, '#facc15');
  // Overhanging beveled walnut tabletop
  hBevel(ctx, nx - 2, ny, nw + 4, 10, '#8b5a2b', '#23140e', 2);
  hRect(ctx, nx + 2, ny + 2, nw - 4, 2, '#c48f5a');
  // Miniature warm pleated bedside lamp (left)
  hEllipseFill(ctx, nx + 15, ny - 13, 20, 17, '#fde047', 0.2 * glowPulse);
  hEllipseFill(ctx, nx + 15, ny - 13, 11, 10, '#fef08a', 0.24 * glowPulse);
  hTrapezoid(ctx, nx + 15, ny - 6, 6, 12, 7, '#a16207', '#451a03', 1);
  hTrapezoid(ctx, nx + 15, ny - 20, 10, 20, 14, '#fbbf24', '#451a03', 2);
  hTrapezoid(ctx, nx + 15, ny - 18, 6, 14, 10, '#fef08a', '#fbbf24', 1);
  hRect(ctx, nx + 13, ny - 15, 4, 5, '#ffffff', 0.85);
  // Cute ceramic bedtime cocoa mug with rising steam (right)
  hRoundBox(ctx, nx + 33, ny - 11, 13, 12, '#fef3c7', '#78350f');
  hRect(ctx, nx + 45, ny - 8, 4, 6, '#fde68a');
  hRect(ctx, nx + 36, ny - 10, 7, 3, '#78350f');
  const stY = Math.round((timeMs / 100) % 12);
  hRect(ctx, nx + 38, ny - 15 - stY, 2, 4, '#ffffff', 0.65);
}

// =========================================================================
// 1. WALL & FLOOR — Museum-Grade 1280x720 Architecture for All 6 Themes
// =========================================================================
export function drawThemedWallAndFloor(
  ctx: CanvasRenderingContext2D,
  style: FurnitureStyleId,
  timeMs: number
) {
  withHiRes(ctx, () => {
    if (style === 'candy') {
      // --- SWEET CANDY PATISSERIE WALL & WAFFLE FLOOR ---
      hRect(ctx, 0, 0, HW, WALL_H, '#fff2f7');
      // Pastel strawberry-cream wallpaper stripes + micro heart/diamond confection motifs
      for (let wx = 0; wx < HW; wx += 36) {
        hRect(ctx, wx, 36, 18, 260, '#ffdce9');
        hRect(ctx, wx, 36, 2, 260, '#ffe8f1');
        hRect(ctx, wx + 16, 36, 2, 260, '#f9c7db');
        for (let wy = 72; wy < 284; wy += 48) {
          const cx = wx + 26;
          const cy = wy + ((wx / 36) % 2) * 24;
          hRect(ctx, cx - 2, cy, 5, 1, '#f9b4cf');
          hRect(ctx, cx - 1, cy - 1, 3, 3, '#f9b4cf');
          hPx(ctx, cx, cy - 2, '#f9b4cf');
          hPx(ctx, cx, cy + 2, '#f9b4cf');
          hPx(ctx, cx, cy, '#ffffff');
        }
      }

      // Glossy dripping strawberry ceiling icing with curved specular highlights & sprinkles
      hRect(ctx, 0, 0, HW, 38, '#f472b6');
      hRect(ctx, 0, 0, HW, 10, '#fbcfe8');
      hRect(ctx, 0, 10, HW, 4, '#f9a8d4');
      const sprinkleCols = ['#fde047', '#38bdf8', '#4ade80', '#ffffff', '#fb923c', '#c084fc'];
      for (let dx = 0; dx < HW; dx += 32) {
        const drop = 16 + Math.floor(hash2d(dx, 3) * 28);
        // Drop shadow on wallpaper
        hRect(ctx, dx + 2, 38, 24, drop + 6, 'rgba(131, 24, 67, 0.14)');
        // Main icing drip body (rounded tip)
        hRect(ctx, dx, 34, 24, drop, '#f472b6');
        hRect(ctx, dx + 2, 34 + drop, 20, 4, '#f472b6');
        hRect(ctx, dx + 5, 38 + drop, 14, 3, '#db2777');
        hRect(ctx, dx + 8, 41 + drop, 8, 2, '#be185d');
        // Glossy curved icing highlight
        hRect(ctx, dx + 4, 38, 5, Math.max(4, drop - 8), '#fbcfe8');
        hRect(ctx, dx + 5, 40, 2, Math.max(2, drop - 12), '#ffffff');
        // Curved/angled sugar sprinkles
        const sc1 = sprinkleCols[(dx / 32) % sprinkleCols.length];
        const sc2 = sprinkleCols[((dx / 32) + 3) % sprinkleCols.length];
        hRect(ctx, dx + 8, 12 + (dx % 12), 8, 3, sc1);
        hRect(ctx, dx + 9, 12 + (dx % 12), 5, 1, '#ffffff');
        hRect(ctx, dx + 20, 22 + ((dx * 3) % 10), 6, 3, sc2);
        hPx(ctx, dx + 14, 42 + Math.min(drop - 8, 10), sc2);
      }

      // Embossed wafer-biscuit wainscoting with piped cream chair-rail
      hRect(ctx, 0, 294, HW, 90, '#eec093');
      hRect(ctx, 0, 290, HW, 8, '#ffffff'); // Piped cream rail
      hRect(ctx, 0, 298, HW, 3, '#f472b6');
      hRect(ctx, 0, 301, HW, 4, 'rgba(124, 45, 18, 0.22)');
      for (let wx = 8; wx < HW; wx += 36) {
        hBevel(ctx, wx, 308, 28, 28, '#e3a26e', '#9a562c', 2);
        hRect(ctx, wx + 6, 314, 16, 16, '#d68d56');
        hRect(ctx, wx + 6, 314, 16, 2, '#b86f3c');
        hRect(ctx, wx + 6, 328, 16, 2, '#f5c69c');

        hBevel(ctx, wx, 342, 28, 28, '#e3a26e', '#9a562c', 2);
        hRect(ctx, wx + 6, 348, 16, 16, '#d68d56');
        hRect(ctx, wx + 6, 348, 16, 2, '#b86f3c');
        hRect(ctx, wx + 6, 362, 16, 2, '#f5c69c');
      }
      // Baseboard biscuit molding + floor contact shadow
      hBevel(ctx, 0, 372, HW, 12, '#c97b46', '#6b3416', 2);
      hRect(ctx, 0, 384, HW, 6, 'rgba(92, 46, 20, 0.2)');

      // Checkered Waffle-Cookie Floor with recessed dimples & sugar glaze flecks!
      hRect(ctx, 0, WALL_H, HW, FLOOR_H, '#f5d4b0');
      for (let fy = WALL_H; fy < 720; fy += 48) {
        for (let fx = 0; fx < HW; fx += 48) {
          const alt = (((fx / 48) + ((fy - WALL_H) / 48)) & 1) === 0;
          const tileCol = alt ? '#fde4c6' : '#f6c39b';
          const groove = alt ? '#dfb082' : '#cf9568';
          const hiCol = alt ? '#fff4e6' : '#fce0c4';
          hRect(ctx, fx, fy, 48, 48, tileCol);
          // Outer tile bevel
          hRect(ctx, fx, fy, 48, 2, hiCol);
          hRect(ctx, fx, fy, 2, 48, hiCol);
          hRect(ctx, fx, fy + 46, 48, 2, groove);
          hRect(ctx, fx + 46, fy, 2, 48, groove);
          // 2x2 Waffle cookie pockets inside each tile
          for (let py = 0; py < 2; py++) {
            for (let px0 = 0; px0 < 2; px0++) {
              const wx = fx + 8 + px0 * 18;
              const wy = fy + 8 + py * 18;
              hRect(ctx, wx, wy, 14, 14, groove);
              hRect(ctx, wx + 2, wy + 2, 12, 12, alt ? '#f5cfa6' : '#e9ae82');
              hRect(ctx, wx + 2, wy + 12, 12, 2, hiCol);
            }
          }
          // Subtle sugar glaze sparkle
          if (hash2d(fx, fy) > 0.72) {
            hRect(ctx, fx + 6, fy + 5, 4, 2, '#ffffff', 0.75);
          }
        }
      }
      return;
    }

    if (style === 'space') {
      // --- DEEP SPACE STARSHIP TITANIUM BULKHEAD & GRATED DECK ---
      hRect(ctx, 0, 0, HW, WALL_H, '#0b1222');
      // Brushed titanium bulkhead plates with recessed seams, rivets & diagonal sheen
      for (let bx = 0; bx < HW; bx += 128) {
        hBevel(ctx, bx, 36, 128, 260, '#1e293b', '#070b14', 2);
        // Recessed vertical panel groove & brushed metal highlight
        hRect(ctx, bx + 12, 48, 104, 236, '#172233');
        hRect(ctx, bx + 14, 50, 100, 2, '#334155');
        hRect(ctx, bx + 14, 282, 100, 2, '#090f1c');
        // Brushed titanium micro streaks
        for (let sy = 64; sy < 274; sy += 26) {
          const sx = bx + 20 + Math.floor(hash2d(bx, sy) * 32);
          hRect(ctx, sx, sy, 36, 1, '#28364d');
        }
        // Horizontal structural seam across midsection
        hRect(ctx, bx + 2, 164, 124, 3, '#0b1222');
        hRect(ctx, bx + 2, 167, 124, 1, '#334155');
        // 4-corner recessed hex rivets with specular dot
        for (const [rx, ry] of [
          [bx + 6, 42],
          [bx + 116, 42],
          [bx + 6, 156],
          [bx + 116, 156],
          [bx + 6, 286],
          [bx + 116, 286],
        ]) {
          hRect(ctx, rx, ry, 5, 5, '#090d16');
          hRect(ctx, rx + 1, ry + 1, 3, 3, '#64748b');
          hPx(ctx, rx + 1, ry + 1, '#cbd5e1');
        }
      }

      // Upper armored header with twin pulsing fiber-optic cyan/violet data buses
      hBevel(ctx, 0, 0, HW, 36, '#334155', '#020617', 2);
      hRect(ctx, 0, 24, HW, 6, '#083344');
      hRect(ctx, 0, 26, HW, 3, '#06b6d4');
      hRect(ctx, 0, 32, HW, 2, '#6366f1');
      const pulse1 = Math.floor((timeMs * 0.2) % HW);
      const pulse2 = (HW - Math.floor((timeMs * 0.14) % HW)) % HW;
      hRect(ctx, pulse1, 25, 58, 5, '#67e8f9');
      hRect(ctx, pulse1 + 14, 26, 28, 3, '#ffffff');
      hRect(ctx, pulse2, 31, 40, 3, '#c084fc');
      // Ceiling shadow spill onto wall
      hRect(ctx, 0, 36, HW, 8, 'rgba(2, 6, 23, 0.42)');

      // Lower armored bulkhead dado with cooling louvers & pulsing telemetry LEDs
      hBevel(ctx, 0, 296, HW, 88, '#1e293b', '#020617', 2);
      hRect(ctx, 0, 302, HW, 4, '#38bdf8');
      hRect(ctx, 0, 306, HW, 2, '#0284c7');
      for (let hx = 18; hx < HW; hx += 72) {
        hBevel(ctx, hx, 318, 46, 52, '#0f172a', '#020617', 2);
        // Recessed cooling louver slots
        for (let ly = 324; ly <= 344; ly += 6) {
          hRect(ctx, hx + 6, ly, 34, 3, '#020617');
          hRect(ctx, hx + 6, ly + 3, 34, 1, '#334155');
        }
        // Pulsing status bar
        const active = Math.floor(timeMs / 450 + hx / 72) % 3 === 0;
        hRect(ctx, hx + 8, 354, 18, 4, active ? '#22d3ee' : '#0ea5e9');
        hRect(ctx, hx + 30, 354, 8, 4, active ? '#c084fc' : '#4f46e5');
      }
      // Subtle yellow-black caution trim ticks at baseboard
      hRect(ctx, 0, 378, HW, 6, '#090d16');
      for (let cx = 0; cx < HW; cx += 24) {
        hRect(ctx, cx, 380, 12, 3, '#334155');
      }

      // Metallic Starship Grated Deck Floor with ambient under-deck cyan glow!
      hRect(ctx, 0, WALL_H, HW, FLOOR_H, '#1a2436');
      const deckPulse = 0.16 + 0.08 * Math.sin(timeMs / 750);
      for (let fy = WALL_H; fy < 720; fy += 48) {
        hRect(ctx, 0, fy, HW, 3, '#090e1a');
        hRect(ctx, 0, fy + 3, HW, 2, '#334155');
        for (let fx = 0; fx < HW; fx += 96) {
          hRect(ctx, fx, fy, 3, 48, '#090e1a');
          hRect(ctx, fx + 3, fy + 3, 1, 44, '#2d3b52');
          // Bolted deck plate corners
          hRect(ctx, fx + 8, fy + 8, 3, 3, '#475569');
          hRect(ctx, fx + 84, fy + 8, 3, 3, '#475569');
          // Recessed grating vent with subtle under-deck cyan glow
          hRect(ctx, fx + 18, fy + 14, 60, 22, '#070b14');
          hRect(ctx, fx + 20, fy + 16, 56, 18, '#06b6d4', deckPulse);
          for (let gy = fy + 17; gy <= fy + 31; gy += 5) {
            hRect(ctx, fx + 18, gy, 60, 2, '#1e293b');
            hRect(ctx, fx + 18, gy + 2, 60, 1, '#334155');
          }
          hRect(ctx, fx + 46, fy + 14, 4, 22, '#1e293b');
        }
      }
      return;
    }

    if (style === 'magic') {
      // --- ARCANE WIZARD TOWER STONE MASONRY, FLOATING CANDLES & STAR FLOOR ---
      hBricks(ctx, 0, 36, HW, 262, '#362a4d', '#140e22', 48, 24, '#2d4f38');

      // Glowing etched golden & amethyst arcane wall runes
      for (let i = 0; i < 12; i++) {
        const rx = 68 + i * 104;
        const ry = 88 + (i % 3) * 62;
        const glow = 0.5 + 0.5 * Math.sin(timeMs / 550 + i * 1.1);
        if (glow > 0.2) {
          const isGold = i % 2 === 0;
          const outer = isGold ? '#facc15' : '#a855f7';
          const core = isGold ? '#fef9c3' : '#e9d5ff';
          hRect(ctx, rx - 6, ry - 6, 16, 20, outer, glow * 0.14);
          hRect(ctx, rx + 1, ry - 4, 2, 16, outer, 0.45 + glow * 0.55);
          hRect(ctx, rx - 4, ry + 2, 12, 2, outer, 0.45 + glow * 0.55);
          hRect(ctx, rx - 2, ry - 1, 2, 2, core, glow);
          hRect(ctx, rx + 4, ry + 6, 2, 2, core, glow);
          hPx(ctx, rx + 1, ry + 2, '#ffffff');
        }
      }

      // Gothic vaulted ceiling timber beam with trefoil brackets & floating enchanted candles!
      hBevel(ctx, 0, 0, HW, 36, '#26173c', '#0b0614', 2);
      hRect(ctx, 0, 28, HW, 3, '#ca8a04');
      hRect(ctx, 0, 36, HW, 8, 'rgba(9, 4, 18, 0.4)');
      for (let bx = 48; bx < HW; bx += 160) {
        hBevel(ctx, bx, 0, 24, 42, '#362154', '#0b0614', 2);
        hRect(ctx, bx + 8, 10, 8, 12, '#eab308');
      }
      // Floating enchanted beeswax candles with wax drips & crisp multi-layer flames
      for (const cx of [276, 580, 880, 1120]) {
        const bob = Math.round(Math.sin(timeMs / 520 + cx * 0.02) * 5);
        const fl = Math.round(Math.sin(timeMs / 110 + cx) * 2);
        // Warm layered pixel halo
        hEllipseFill(ctx, cx + 4, 44 + bob, 24, 18, '#fde047', 0.11);
        hEllipseFill(ctx, cx + 4, 44 + bob, 13, 10, '#fef08a', 0.18);
        // Candle body + melted wax drip
        hBevel(ctx, cx, 50 + bob, 9, 22, '#fef3c7', '#78350f', 1);
        hRect(ctx, cx + 2, 52 + bob, 2, 16, '#ffffff');
        hRect(ctx, cx + 6, 52 + bob, 2, 9, '#fde68a');
        // Wick + flame
        hRect(ctx, cx + 4, 47 + bob, 1, 3, '#292524');
        hRect(ctx, cx + 2, 39 + bob - fl, 5, 9 + fl, '#f59e0b');
        hRect(ctx, cx + 3, 37 + bob - fl, 3, 8 + fl, '#fde047');
        hRect(ctx, cx + 4, 41 + bob, 2, 4, '#ffffff');
      }

      // Carved dark-stone dado wainscoting + gilded astral rail
      hBricks(ctx, 0, 296, HW, 88, '#241a38', '#0c0717', 40, 22);
      hBevel(ctx, 0, 292, HW, 10, '#eab308', '#451a03', 2);
      hRect(ctx, 0, 295, HW, 2, '#fef08a');
      hRect(ctx, 0, 302, HW, 5, 'rgba(9, 4, 18, 0.45)');
      hRect(ctx, 0, 384, HW, 6, 'rgba(9, 4, 18, 0.35)');

      // Weathered slate flagstone tower floor with carved golden inlaid micro-stars!
      hBricks(ctx, 0, WALL_H, HW, FLOOR_H, '#2e2542', '#130e20', 68, 40);
      for (let fy = WALL_H + 40; fy < 700; fy += 80) {
        for (let fx = 68; fx < HW - 40; fx += 136) {
          hSparkle(ctx, fx, fy, 4, '#ca8a04', '#fef08a', 0.65);
        }
      }
      return;
    }

    if (style === 'sakura') {
      // --- JAPANESE SAKURA TEA ROOM: BACKLIT SHOJI, KUMIKO LATTICE & WOVEN TATAMI ---
      hRect(ctx, 0, 36, HW, 260, '#faf2df');
      // Fine handmade washi paper horizontal fiber texture
      for (let wy = 40; wy < 296; wy += 6) {
        hRect(ctx, 0, wy, HW, 1, wy % 12 === 0 ? '#f3e5c8' : '#f7ecd5');
      }

      // Painterly backlit cherry blossom branch silhouettes behind translucent shoji paper!
      for (const bx of [48, 420, 840, 1120]) {
        hRect(ctx, bx, 52, 86, 6, 'rgba(120, 24, 58, 0.14)');
        hRect(ctx, bx + 54, 58, 68, 5, 'rgba(120, 24, 58, 0.13)');
        hRect(ctx, bx + 28, 38, 6, 32, 'rgba(120, 24, 58, 0.12)');
        hRect(ctx, bx + 84, 48, 4, 24, 'rgba(120, 24, 58, 0.11)');
        const clusters: [number, number, number, number][] = [
          [bx + 14, 42, 34, 20],
          [bx + 48, 38, 38, 24],
          [bx + 86, 52, 34, 22],
          [bx + 34, 64, 28, 18],
          [bx + 104, 66, 24, 16],
        ];
        for (const [cx, cy, cw, ch] of clusters) {
          hEllipseFill(ctx, cx + cw / 2, cy + ch / 2, cw / 2, ch / 2, '#f472b6', 0.22);
          hEllipseFill(ctx, cx + cw / 2 - 2, cy + ch / 2 - 2, cw / 3, ch / 3, '#fbcfe8', 0.34);
        }
      }
      // Drifting backlit sakura petal silhouettes across shoji
      for (let i = 0; i < 12; i++) {
        const px0 = (i * 112 + Math.floor(timeMs * 0.024 + i * 37)) % HW;
        const py0 = 48 + ((i * 41 + Math.floor(timeMs * 0.02)) % 224);
        hRect(ctx, px0, py0, 6, 3, '#f472b6', 0.35);
        hRect(ctx, px0 + 1, py0 - 1, 3, 2, '#fbcfe8', 0.4);
      }

      // Cedar Kumiko shoji lattice grid with crisp woodgrain & soft drop shadow
      for (let lx = 0; lx < HW; lx += 64) {
        const major = lx % 192 === 0;
        const mw = major ? 12 : 4;
        hRect(ctx, lx + mw, 36, 3, 260, 'rgba(69, 32, 14, 0.12)');
        hRect(ctx, lx, 36, mw, 260, major ? '#59331d' : '#8c5633');
        hRect(ctx, lx + 1, 36, major ? 3 : 1, 260, major ? '#7c4a2b' : '#a86c44');
        if (major) hRect(ctx, lx + mw - 2, 36, 2, 260, '#381e10');
      }
      for (const ly of [92, 148, 204, 260]) {
        hRect(ctx, 0, ly + 4, HW, 2, 'rgba(69, 32, 14, 0.1)');
        hRect(ctx, 0, ly, HW, 4, '#8c5633');
        hRect(ctx, 0, ly, HW, 1, '#b5784d');
      }

      // Dark cypress ceiling beam with carved Ranma transom vents & brass studs
      hBevel(ctx, 0, 0, HW, 36, '#4a2816', '#1c0e07', 2);
      for (let rx = 36; rx < HW; rx += 96) {
        hBevel(ctx, rx, 7, 60, 22, '#2b150b', '#170a04', 2);
        for (let sx = rx + 8; sx < rx + 56; sx += 10) {
          hRect(ctx, sx, 9, 4, 18, '#7c4a2d');
          hRect(ctx, sx, 9, 1, 18, '#a66b43');
        }
        // Brass kugikakushi nail ornament
        hRect(ctx, rx - 18, 15, 6, 6, '#eab308');
        hRect(ctx, rx - 17, 16, 2, 2, '#fef08a');
      }
      hRect(ctx, 0, 36, HW, 6, 'rgba(28, 14, 7, 0.25)');

      // Lower cedar wainscoting with vermilion lacquer & gold leaf rail
      hBevel(ctx, 0, 296, HW, 88, '#6e4026', '#261309', 2);
      hRect(ctx, 0, 294, HW, 7, '#9f1239');
      hRect(ctx, 0, 295, HW, 2, '#fb7185');
      hRect(ctx, 0, 301, HW, 2, '#facc15');
      for (let wx = 0; wx < HW; wx += 96) {
        hBevel(ctx, wx + 8, 312, 80, 60, '#854e30', '#4a2816', 2);
        hRect(ctx, wx + 16, 322, 64, 3, '#9c603d');
        hRect(ctx, wx + 16, 356, 64, 3, '#9c603d');
        hRect(ctx, wx + 22, 338, 52, 2, '#754328');
      }
      hRect(ctx, 0, 384, HW, 6, 'rgba(33, 17, 9, 0.26)');

      // Woven Tatami Mat Floor with fine rush-straw lines & gold-stitched indigo-pine Heri borders!
      hRect(ctx, 0, WALL_H, HW, FLOOR_H, '#b5c489');
      const tileH = 84;
      const tileW = 192;
      for (let row = 0; row < 4; row++) {
        const fy = WALL_H + row * tileH;
        const offset = (row % 2) * 96;
        for (let fx = -offset; fx < HW; fx += tileW) {
          const alt = ((row + Math.floor((fx + 192) / tileW)) & 1) === 0;
          hRect(ctx, fx, fy, tileW, tileH, alt ? '#b8c88c' : '#a8b97b');
          // Fine 1px woven rush-straw striations
          for (let sy = fy + 7; sy < fy + tileH - 6; sy += 4) {
            hRect(ctx, fx + 6, sy, tileW - 12, 1, sy % 8 === 0 ? '#c7d69c' : '#96a86a');
          }
          // Subtle diagonal sunlight sheen across straw
          hRect(ctx, fx + 12, fy + 10, tileW - 24, 2, '#d4e2ab', 0.45);
          // Dark indigo-pine brocade cloth border (heri)
          hRect(ctx, fx, fy, tileW, 6, '#26382b');
          hRect(ctx, fx, fy + tileH - 6, tileW, 6, '#223326');
          hRect(ctx, fx, fy, 6, tileH, '#314737');
          hRect(ctx, fx + tileW - 6, fy, 6, tileH, '#1d2b20');
          // Golden diamond brocade stitches along top & bottom heri
          for (let gx = fx + 14; gx < fx + tileW - 10; gx += 16) {
            hRect(ctx, gx, fy + 2, 4, 2, '#d4af37');
            hPx(ctx, gx + 1, fy + 1, '#fef08a');
            hRect(ctx, gx, fy + tileH - 4, 4, 2, '#b89428');
          }
        }
      }
      return;
    }

    if (style === 'cyber') {
      // --- CYBERPUNK NEON ESPORTS ROOM: CARBON PANELS, PCB TRACES & WET GRID FLOOR ---
      hRect(ctx, 0, 0, HW, WALL_H, '#070a14');
      for (let bx = 0; bx < HW; bx += 128) {
        hBevel(ctx, bx, 36, 128, 260, '#11182b', '#04060d', 2);
        // Fine carbon-fiber twill weave pattern
        for (let wy = 48; wy < 284; wy += 12) {
          const shift = ((wy / 12) % 2) * 6;
          for (let wx = bx + 10 + shift; wx < bx + 116; wx += 18) {
            hRect(ctx, wx, wy, 7, 3, '#182138');
            hRect(ctx, wx, wy, 3, 1, '#23304f');
          }
        }
        // Glowing corner hex bolts
        hRect(ctx, bx + 7, 43, 4, 4, '#00f5ff');
        hRect(ctx, bx + 117, 43, 4, 4, '#ff2a85');
        hRect(ctx, bx + 7, 285, 4, 4, '#a855f7');
        hRect(ctx, bx + 117, 285, 4, 4, '#00f5ff');
      }

      // Fine branching PCB circuit traces + gold/cyan vias + animated traveling data packets!
      const dataShift = Math.floor((timeMs * 0.11) % 192);
      for (let cx = 0; cx < HW; cx += 192) {
        // Cyan upper bus
        hRect(ctx, cx + 20, 84, 108, 3, '#0891b2');
        hRect(ctx, cx + 125, 84, 3, 52, '#0891b2');
        hRect(ctx, cx + 125, 133, 52, 3, '#0891b2');
        hRect(ctx, cx + 52, 84, 2, 24, '#0e7490');
        hBevel(ctx, cx + 16, 80, 10, 10, '#00f5ff', '#083344', 1);
        hBevel(ctx, cx + 172, 129, 10, 10, '#00f5ff', '#083344', 1);
        hRect(ctx, cx + 50, 106, 6, 6, '#38bdf8');
        // Magenta lower bus
        hRect(ctx, cx + 44, 216, 88, 3, '#be185d');
        hRect(ctx, cx + 129, 180, 3, 39, '#be185d');
        hRect(ctx, cx + 129, 180, 48, 3, '#be185d');
        hBevel(ctx, cx + 38, 212, 9, 9, '#ff2a85', '#4c0519', 1);
        hRect(ctx, cx + 174, 177, 7, 7, '#f472b6');
        // Animated high-speed data packets
        const pPos = (cx + dataShift) % HW;
        hRect(ctx, pPos, 84, 22, 3, '#a5f3fc');
        hRect(ctx, pPos + 6, 84, 10, 3, '#ffffff');
        hRect(ctx, (HW - pPos) % HW, 216, 18, 3, '#f9a8d4');
      }

      // Upper ceiling RGB LED light bar + soft wall light spill
      hBevel(ctx, 0, 0, HW, 36, '#0d1324', '#02040a', 2);
      const rgbPalette = ['#00f5ff', '#38bdf8', '#a855f7', '#ff2a85', '#f43f5e', '#a855f7'];
      const phaseShift = Math.floor(timeMs / 240);
      for (let sx = 0; sx < HW; sx += 64) {
        const c = rgbPalette[(sx / 64 + phaseShift) % rgbPalette.length];
        hRect(ctx, sx + 4, 25, 56, 6, c);
        hRect(ctx, sx + 8, 27, 48, 2, '#ffffff', 0.7);
        hRect(ctx, sx + 4, 36, 56, 14, c, 0.08); // Crisp wall wash
        hBevel(ctx, sx + 12, 7, 40, 12, '#1e293b', '#020617', 1);
      }

      // Lower carbon wainscoting with animated neon LED spectrum equalizer vents
      hBevel(ctx, 0, 296, HW, 88, '#0e1426', '#04060d', 2);
      hRect(ctx, 0, 298, HW, 3, '#00f5ff');
      hRect(ctx, 0, 301, HW, 2, '#0891b2');
      hRect(ctx, 0, 378, HW, 3, '#ff2a85');
      for (let vx = 24; vx < HW; vx += 96) {
        hBevel(ctx, vx, 314, 58, 52, '#060912', '#1e293b', 2);
        for (let bar = 0; bar < 5; bar++) {
          const eqH = 8 + Math.round((Math.sin(timeMs / 170 + vx * 0.06 + bar * 1.2) + 1) * 16);
          const barCol = bar < 2 ? '#00f5ff' : bar === 2 ? '#a855f7' : '#ff2a85';
          const bx0 = vx + 6 + bar * 10;
          for (let seg = 0; seg < eqH; seg += 5) {
            hRect(ctx, bx0, 358 - seg, 7, 3, barCol);
          }
          hRect(ctx, bx0, 358 - eqH - 2, 7, 2, '#ffffff');
        }
      }

      // Wet Reflective Dark-Slate Cyber-Grid Floor!
      hRect(ctx, 0, WALL_H, HW, FLOOR_H, '#060812');
      // Subtle vertical wet neon reflections from upper wall
      for (let rx = 32; rx < HW; rx += 96) {
        const c = rx % 192 === 32 ? '#00f5ff' : '#ff2a85';
        hRect(ctx, rx, WALL_H + 4, 24, 52, c, 0.06);
        hRect(ctx, rx + 6, WALL_H + 4, 12, 26, c, 0.07);
      }
      for (let fy = WALL_H; fy < 720; fy += 48) {
        const isMajorY = (fy - WALL_H) % 96 === 0;
        hRect(ctx, 0, fy, HW, isMajorY ? 2 : 1, isMajorY ? '#00f5ff' : '#164e63');
        if (isMajorY) hRect(ctx, 0, fy + 2, HW, 3, '#00f5ff', 0.12);
        for (let fx = 0; fx < HW; fx += 64) {
          const isMajorX = fx % 128 === 0;
          hRect(ctx, fx, fy, isMajorX ? 2 : 1, 48, isMajorX ? '#a21caf' : '#1e1b4b');
          if (isMajorX && isMajorY) {
            hRect(ctx, fx - 3, fy - 3, 8, 8, '#00f5ff', 0.25);
            hRect(ctx, fx - 1, fy - 1, 4, 4, '#00f5ff');
            hRect(ctx, fx, fy, 2, 2, '#ffffff');
          }
        }
      }
      // Sweeping dual-tone cyber scanline
      const scanY = WALL_H + 4 + Math.floor((timeMs * 0.09) % (FLOOR_H - 12));
      hRect(ctx, 0, scanY, HW, 4, '#00f5ff', 0.18);
      hRect(ctx, 0, scanY + 2, HW, 2, '#ff2a85', 0.16);
      return;
    }

    // --- DEFAULT ('stardew'): COZY FOREST OAK CABIN ---
    // Warm cream-parchment wallpaper with micro-diamond damask & subtle vertical striping
    hRect(ctx, 0, 0, HW, WALL_H, '#f5e2c4');
    for (let wx = 0; wx < HW; wx += 32) {
      hRect(ctx, wx, 36, 9, 260, '#ebd2aa');
      hRect(ctx, wx + 8, 36, 2, 260, '#e3c596');
      for (let wy = 64; wy < 284; wy += 44) {
        const cx = wx + 20;
        const cy = wy + ((wx / 32) % 2) * 22;
        hPx(ctx, cx, cy - 3, '#dfc092');
        hRect(ctx, cx - 2, cy - 1, 5, 3, '#e4c79a');
        hPx(ctx, cx, cy + 3, '#dfc092');
        hPx(ctx, cx, cy, '#faf0dc');
      }
    }

    // Multi-tiered carved dark-oak crown molding & exposed ceiling rafters
    hBevel(ctx, 0, 0, HW, 34, '#5c341d', '#1c1008', 2);
    hRect(ctx, 0, 26, HW, 4, '#7c4a2a');
    hRect(ctx, 0, 34, HW, 4, '#3d2010');
    hRect(ctx, 0, 38, HW, 7, 'rgba(35, 20, 14, 0.22)');
    for (let bx = 144; bx < HW; bx += 248) {
      hBevel(ctx, bx, 0, 28, 44, '#7c4a2a', '#1c1008', 2);
      hRect(ctx, bx + 5, 6, 4, 32, '#945d38');
      hRect(ctx, bx + 20, 6, 3, 32, '#5c341d');
      hRect(ctx, bx + 2, 44, 24, 5, 'rgba(35, 20, 14, 0.2)');
    }

    // Beadboard oak wainscoting with chair-rail bevel, woodgrain & baseboard shadow
    hBevel(ctx, 0, 296, HW, 88, '#b47b48', '#4f2c17', 2);
    hBevel(ctx, 0, 290, HW, 10, '#8c552b', '#3b1e0a', 2);
    hRect(ctx, 0, 300, HW, 4, 'rgba(35, 20, 14, 0.25)');
    for (let px0 = 0; px0 < HW; px0 += 48) {
      hBevel(ctx, px0 + 6, 308, 36, 60, '#c28855', '#7c4d2b', 2);
      hRect(ctx, px0 + 13, 314, 2, 48, '#a66d3d');
      hRect(ctx, px0 + 24, 314, 2, 48, '#cf9968');
      hRect(ctx, px0 + 33, 314, 2, 48, '#a66d3d');
      // Corner wooden pegs
      hRect(ctx, px0 + 10, 312, 2, 2, '#5c341d');
      hRect(ctx, px0 + 36, 312, 2, 2, '#5c341d');
    }
    hBevel(ctx, 0, 372, HW, 12, '#6b3e22', '#26140a', 2);
    hRect(ctx, 0, 384, HW, 7, 'rgba(35, 20, 14, 0.24)');

    // Hand-scraped honey-oak hardwood plank floor with grain lines, knots & iron nails!
    hRect(ctx, 0, WALL_H, HW, FLOOR_H, '#c98e5b');
    let row = 0;
    for (let py = WALL_H; py < 720; py += 28) {
      const off = (row * 106) % 192;
      for (let x0 = -off; x0 < HW; x0 += 192) {
        const n = hash2d(x0 + row * 17, py);
        const plankCol = n > 0.68 ? '#d19865' : n < 0.32 ? '#be824f' : '#c98e5b';
        const rx = Math.max(0, x0);
        const rw = Math.min(HW, x0 + 192) - rx;
        if (rw <= 0) continue;
        hRect(ctx, rx, py, rw, 28, plankCol);
        // Plank top bevel highlight & seam groove
        hRect(ctx, rx, py, rw, 2, '#966136');
        hRect(ctx, rx, py + 2, rw, 2, '#dfa979');
        // Fine horizontal woodgrain streaks
        hRect(ctx, rx + 18, py + 9, Math.min(64, rw - 24), 1, '#b37745');
        hRect(ctx, rx + 76, py + 17, Math.min(56, rw - 82), 1, '#b37745');
        hRect(ctx, rx + 34, py + 22, Math.min(44, rw - 40), 1, '#d9a16f');
        // Occasional wood knot
        if (n > 0.74 && rw > 90) {
          hRect(ctx, rx + 58, py + 11, 10, 6, '#9e6638');
          hRect(ctx, rx + 60, py + 13, 6, 2, '#784824');
        }
        // Vertical plank butt joint & twin iron nail heads
        if (x0 > 0) {
          hRect(ctx, x0, py, 2, 28, '#8c572f');
          hRect(ctx, x0 + 6, py + 7, 3, 3, '#5c361b');
          hPx(ctx, x0 + 6, py + 7, '#a1734d');
          hRect(ctx, x0 + 6, py + 19, 3, 3, '#5c361b');
          hPx(ctx, x0 + 6, py + 19, '#a1734d');
        }
      }
      row++;
    }
  });
}

// =========================================================================
// 2. RUG — Crisp 1280x720 Woven Tapestry / Frosted Donut / Holo Star-Map / Magic Circle / Tatami / Cyber Wave
// =========================================================================
export function drawThemedRug(
  ctx: CanvasRenderingContext2D,
  style: FurnitureStyleId,
  timeMs: number
) {
  withHiRes(ctx, () => {
    if (drawModularSpriteCentered(ctx, 'furniture', `furn_${style}_rug`, 640, 560, 416, 184)) {
      return;
    }
    if (style === 'candy') {
      // Giant Glossy Frosted Strawberry Donut Rug with Scalloped Glaze & Curved Sprinkles!
      hEllipseFill(ctx, 640, 568, 208, 84, 'rgba(92, 46, 20, 0.24)');
      hEllipseFill(ctx, 640, 564, 204, 82, '#7c3a1d'); // Dark biscuit outline
      hEllipseFill(ctx, 640, 560, 198, 78, '#f3b778'); // Toasted golden brioche rim
      hEllipseFill(ctx, 640, 557, 192, 72, '#fbd09d'); // Top brioche highlight
      // Strawberry icing layer with subtle scalloped bumps around perimeter
      hEllipseFill(ctx, 640, 558, 178, 66, '#db2777');
      hEllipseFill(ctx, 640, 555, 174, 63, '#f472b6');
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        const bx = 640 + Math.cos(ang) * 168;
        const by = 556 + Math.sin(ang) * 60;
        hEllipseFill(ctx, bx, by, 14, 7, '#f472b6');
      }
      // Curved glossy sugar specular sheen
      hEllipseFill(ctx, 608, 530, 102, 24, '#fbcfe8');
      hEllipseFill(ctx, 596, 524, 62, 11, '#fff1f2');
      // Inner donut hole showing waffle floor & biscuit crumb rim
      hEllipseFill(ctx, 640, 558, 58, 25, '#8c4c2a');
      hEllipseFill(ctx, 640, 560, 52, 22, '#e5a365');
      hEllipseFill(ctx, 640, 562, 46, 18, '#f5c79e');

      // Angled / curved rainbow sugar sprinkles with 1px white glints
      const spr: [number, number, string, number][] = [
        [502, 542, '#fde047', 1],
        [548, 588, '#38bdf8', -1],
        [608, 510, '#4ade80', 1],
        [704, 514, '#ffffff', -1],
        [764, 548, '#fde047', 1],
        [740, 592, '#38bdf8', -1],
        [664, 606, '#ffffff', 1],
        [576, 602, '#4ade80', -1],
        [524, 568, '#fb923c', 1],
        [726, 532, '#c084fc', -1],
        [562, 524, '#fb923c', 1],
        [692, 598, '#fde047', 1],
      ];
      for (const [sx, sy, sc, dir] of spr) {
        hRect(ctx, sx, sy + 2, 13, 5, 'rgba(131, 24, 67, 0.22)');
        hRect(ctx, sx, sy, 12, 5, sc);
        hRect(ctx, sx + (dir > 0 ? 4 : -2), sy + dir * 2, 8, 4, sc);
        hRect(ctx, sx + 2, sy + 1, 6, 1, '#ffffff');
      }
      return;
    }

    if (style === 'space') {
      // Glowing Holographic Galaxy Star-Chart Projection Pad with Orbiting Pixel Planets!
      // Metallic emitter floor bezel
      hEllipseFill(ctx, 640, 566, 214, 84, '#090f1d');
      hEllipseRing(ctx, 640, 564, 212, 82, 6, '#334155');
      hEllipseFill(ctx, 640, 564, 204, 77, '#061428', 0.72);
      hEllipseFill(ctx, 640, 564, 186, 68, '#0ea5e9', 0.14);
      hEllipseFill(ctx, 610, 556, 110, 38, '#a855f7', 0.14);

      // Crisp pixel orbital rings + degree tick marks
      hEllipseRing(ctx, 640, 564, 206, 78, 3, '#06b6d4');
      hEllipseRing(ctx, 640, 564, 144, 54, 2, '#a855f7', 0.8);
      hEllipseRing(ctx, 640, 564, 82, 31, 2, '#38bdf8', 0.75);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const tx = 640 + Math.cos(a) * 198;
        const ty = 564 + Math.sin(a) * 74;
        hRect(ctx, tx - 2, ty - 1, 4, 3, i % 4 === 0 ? '#67e8f9' : '#0284c7');
      }

      // Twinkling miniature galaxy starfield inside pad
      for (let i = 0; i < 22; i++) {
        const a = hash2d(i, 71) * Math.PI * 2;
        const r = 0.25 + hash2d(i, 72) * 0.68;
        const sx = 640 + Math.cos(a) * 190 * r;
        const sy = 564 + Math.sin(a) * 70 * r;
        const tw = 0.4 + 0.6 * Math.sin(timeMs / 420 + i * 1.9);
        hRect(ctx, sx, sy, i % 4 === 0 ? 3 : 2, i % 4 === 0 ? 3 : 2, '#e0f2fe', tw);
      }

      // Central radiant golden star core
      hEllipseFill(ctx, 640, 564, 28, 18, '#f59e0b', 0.22);
      hEllipseFill(ctx, 640, 564, 16, 15, '#f59e0b');
      hEllipseFill(ctx, 640, 563, 12, 11, '#fde047');
      hEllipseFill(ctx, 637, 560, 5, 4, '#ffffff');

      // Orbiting Planet 1: Ice-blue ocean world with cloud bands & tiny moon
      const a1 = timeMs / 1200;
      const p1x = 640 + Math.cos(a1) * 144;
      const p1y = 564 + Math.sin(a1) * 54;
      hEllipseFill(ctx, p1x, p1y, 11, 11, '#0c4a6e');
      hEllipseFill(ctx, p1x, p1y, 9, 9, '#0ea5e9');
      hRect(ctx, p1x - 6, p1y - 4, 10, 3, '#bae6fd');
      hRect(ctx, p1x - 3, p1y + 2, 8, 2, '#34d399');
      // Tiny orbiting moon
      const m1x = p1x + Math.cos(a1 * 3.5) * 17;
      const m1y = p1y + Math.sin(a1 * 3.5) * 8;
      hRect(ctx, m1x - 2, m1y - 2, 5, 5, '#e2e8f0');

      // Orbiting Planet 2: Ringed Lavender Saturn!
      const a2 = -timeMs / 1800 + 2;
      const p2x = 640 + Math.cos(a2) * 198;
      const p2y = 564 + Math.sin(a2) * 74;
      hEllipseFill(ctx, p2x, p2y, 13, 12, '#3b0764');
      hEllipseFill(ctx, p2x, p2y, 11, 10, '#c084fc');
      hRect(ctx, p2x - 8, p2y - 4, 14, 3, '#e9d5ff');
      hRect(ctx, p2x - 21, p2y - 1, 42, 4, '#fde047');
      hRect(ctx, p2x - 18, p2y, 36, 2, '#fef9c3');
      return;
    }

    if (style === 'magic') {
      // Glowing Golden & Amethyst Arcane Magic Circle (魔法阵)!
      const glowA = 0.68 + Math.sin(timeMs / 450) * 0.24;
      hEllipseFill(ctx, 640, 564, 206, 80, '#581c87', 0.2);
      hEllipseFill(ctx, 640, 564, 174, 66, '#7c3aed', 0.12);
      hEllipseRing(ctx, 640, 564, 202, 77, 4, '#facc15', glowA);
      hEllipseRing(ctx, 640, 564, 176, 66, 2, '#fde047', glowA * 0.85);
      hEllipseRing(ctx, 640, 564, 118, 44, 2, '#c084fc', glowA * 0.78);

      // Crisp pixel-drawn 6-pointed Alchemy Hexagram
      const t1: [number, number][] = [
        [640, 498],
        [788, 598],
        [492, 598],
      ];
      const t2: [number, number][] = [
        [640, 630],
        [788, 530],
        [492, 530],
      ];
      for (const tri of [t1, t2]) {
        hLine(ctx, tri[0][0], tri[0][1], tri[1][0], tri[1][1], '#c084fc', 3, glowA);
        hLine(ctx, tri[1][0], tri[1][1], tri[2][0], tri[2][1], '#c084fc', 3, glowA);
        hLine(ctx, tri[2][0], tri[2][1], tri[0][0], tri[0][1], '#c084fc', 3, glowA);
      }

      // Central glowing crescent-and-star seal
      hEllipseFill(ctx, 640, 564, 24, 16, '#facc15', glowA * 0.25);
      hSparkle(ctx, 640, 564, 14, '#fde047', '#ffffff', glowA);

      // Rotating arcane rune nodes along perimeter band
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + timeMs / 5200;
        const rx = 640 + Math.cos(ang) * 189;
        const ry = 564 + Math.sin(ang) * 71;
        hRect(ctx, rx - 4, ry - 4, 8, 8, '#facc15', glowA * 0.35);
        hRect(ctx, rx - 2, ry - 2, 5, 5, '#fef08a', glowA);
        hPx(ctx, rx, ry, '#ffffff');
      }
      return;
    }

    if (style === 'sakura') {
      // Round Woven Sakura Blossom Tatami Rug with Crimson Silk Brocade & Gold Embroidery!
      hEllipseFill(ctx, 640, 568, 210, 83, 'rgba(56, 12, 24, 0.24)');
      hEllipseFill(ctx, 640, 564, 206, 80, '#4c0519');
      hEllipseFill(ctx, 640, 562, 200, 76, '#9f1239'); // Crimson silk brocade rim
      hEllipseRing(ctx, 640, 562, 186, 70, 3, '#facc15'); // Gold embroidery ring
      hEllipseFill(ctx, 640, 562, 178, 65, '#dfd09a'); // Woven rush-straw tatami surface
      // Concentric fine straw weave rings
      for (const [rx, ry] of [
        [152, 55],
        [124, 45],
        [96, 35],
        [68, 25],
      ]) {
        hEllipseRing(ctx, 640, 562, rx, ry, 2, '#c5b273');
      }

      // Rich 5-petal layered Sakura Blossom centerpiece emblem
      const petals: [number, number][] = [
        [0, -23],
        [29, -8],
        [18, 19],
        [-18, 19],
        [-29, -8],
      ];
      for (const [ox, oy] of petals) {
        hEllipseFill(ctx, 640 + ox, 562 + oy, 15, 10, '#db2777');
        hEllipseFill(ctx, 640 + ox, 561 + oy, 13, 8, '#f472b6');
        hEllipseFill(ctx, 640 + ox - 2, 559 + oy, 8, 5, '#fbcfe8');
        hRect(ctx, 640 + ox - 2, 557 + oy, 4, 2, '#fff1f2');
      }
      hEllipseFill(ctx, 640, 562, 10, 7, '#f59e0b');
      hEllipseFill(ctx, 640, 561, 6, 4, '#fde047');

      // Scattered fallen sakura petals on mat (1 gently fluttering)
      const fl = Math.round(Math.sin(timeMs / 650) * 4);
      const fallen: [number, number, string][] = [
        [512, 544, '#f9a8d4'],
        [756, 576, '#f472b6'],
        [736 + fl, 532, '#fbcfe8'],
        [556, 592, '#f9a8d4'],
        [594, 520, '#fbcfe8'],
      ];
      for (const [px0, py0, col] of fallen) {
        hRect(ctx, px0, py0 + 2, 10, 4, 'rgba(76, 5, 25, 0.14)');
        hRect(ctx, px0, py0, 10, 5, col);
        hRect(ctx, px0 + 2, py0 - 1, 5, 3, '#fff1f2');
      }
      return;
    }

    if (style === 'cyber') {
      // Chamfered Octagonal RGB Cyber Gaming Mat with 3D Beveled Edge & 40-Bar Synthwave Equalizer!
      hEllipseFill(ctx, 640, 642, 224, 12, 'rgba(2, 6, 23, 0.45)');
      hRect(ctx, 416, 478, 448, 168, '#00f5ff', 0.13);
      hRect(ctx, 428, 490, 424, 144, '#ff2a85', 0.08);
      // True chamfered octagonal base silhouette + 3px carpet thickness rim!
      hTrapezoid(ctx, 640, 482, 404, 434, 14, '#080c1a', '#00f5ff', 3);
      hRect(ctx, 424, 496, 432, 132, '#080c1a');
      hTrapezoid(ctx, 640, 628, 434, 404, 14, '#080c1a', '#ff2a85', 3);
      // Side neon rails + thickness shadow rim
      hRect(ctx, 424, 496, 4, 132, '#00f5ff');
      hRect(ctx, 852, 496, 4, 132, '#ff2a85');
      hRect(ctx, 436, 642, 408, 3, 'rgba(0, 0, 0, 0.48)');

      // Inner tech carbon weave & grid lines
      for (let gx = 468; gx <= 812; gx += 44) {
        hRect(ctx, gx, 496, 2, 132, '#151e36');
      }
      for (const gy of [528, 562, 596]) {
        hRect(ctx, 438, gy, 404, 2, '#151e36');
      }

      // Chasing white LED light packets along chamfered borders
      const chase = Math.floor((timeMs * 0.12) % 360);
      hRect(ctx, 448 + chase, 483, 28, 3, '#ffffff');
      hRect(ctx, 816 - chase, 639, 28, 3, '#ffffff');

      // High-Resolution 40-Bar Animated Synthwave Equalizer Wave!
      for (let i = 0; i < 40; i++) {
        const wx = 444 + i * 10;
        const amp = Math.round(Math.abs(Math.sin(timeMs / 230 + i * 0.32)) * 38) + 6;
        const col = i < 14 ? '#00f5ff' : i < 26 ? '#c084fc' : '#ff2a85';
        hRect(ctx, wx, 562 - amp, 7, amp * 2, col);
        hRect(ctx, wx + 1, 562 - Math.max(4, Math.floor(amp * 0.45)), 5, Math.max(8, amp), '#ffffff', 0.85);
        hRect(ctx, wx, 562 - amp - 4, 7, 2, '#ffffff');
        hRect(ctx, wx, 562 + amp + 2, 7, 2, '#ffffff');
      }
      return;
    }

    // --- DEFAULT ('stardew'): HAND-WOVEN PLUSH RUSTIC TAPESTRY RUG WITH BRAIDED EDGE, THICKNESS RIM & KNOTTED FRINGE ---
    // Grounded soft floor shadow + 3px carpet thickness lip
    hRoundBox(ctx, 424, 488, 434, 158, 'rgba(18, 10, 6, 0.24)', 'rgba(18, 10, 6, 0.12)');
    // Individual organic knotted cream wool fringe tassels (varied subtle lengths!)
    for (let ry = 492; ry <= 632; ry += 9) {
      const len = 14 + Math.floor(hash2d(ry, 3) * 5);
      hRect(ctx, 428 - len, ry + 1, len, 4, '#fef3c7');
      hRect(ctx, 428 - len, ry + 4, len, 1, '#c8b288');
      hRect(ctx, 423, ry + 1, 3, 3, '#9a3412');
      hRect(ctx, 852, ry + 1, len, 4, '#fef3c7');
      hRect(ctx, 852, ry + 4, len, 1, '#c8b288');
      hRect(ctx, 854, ry + 1, 3, 3, '#9a3412');
    }
    // Rounded-corner plush woven tapestry body + 3px bottom thickness rim
    hRoundBox(ctx, 428, 484, 424, 156, '#7c2d12', '#26120a');
    hRect(ctx, 432, 636, 416, 4, '#431407'); // Plush carpet edge thickness
    // Braided outer wool stitch ticks
    for (let bx = 436; bx <= 840; bx += 12) {
      hRect(ctx, bx, 487, 6, 2, '#b45309');
      hRect(ctx, bx + 4, 633, 6, 2, '#9a3412');
    }
    hRoundBox(ctx, 442, 496, 396, 132, '#c2410c', '#7c2d12');
    // Cream geometric diamond border chain
    hRoundBox(ctx, 456, 508, 368, 108, '#fef3c7', '#9a3412');
    for (let dx = 468; dx <= 808; dx += 24) {
      hRect(ctx, dx, 511, 8, 6, '#9a3412');
      hRect(ctx, dx + 2, 513, 4, 2, '#facc15');
      hRect(ctx, dx, 607, 8, 6, '#9a3412');
      hRect(ctx, dx + 2, 609, 4, 2, '#facc15');
    }
    // Inner terracotta field + tactile woven wool fiber cross-hatch
    hRoundBox(ctx, 474, 522, 332, 80, '#ea580c', '#9a3412');
    hRoundBox(ctx, 490, 534, 300, 56, '#fed7aa', '#c2410c');
    for (let wy = 538; wy < 588; wy += 4) {
      hRect(ctx, 494, wy, 292, 1, wy % 8 === 0 ? '#f3c18f' : '#ffe4c4', 0.75);
    }
    for (let wx = 502; wx < 782; wx += 14) {
      hRect(ctx, wx, 536, 1, 52, '#e6b17e', 0.35);
    }
    // Ornate woven diamond-floral centerpiece
    for (let step = 0; step < 24; step += 2) {
      const halfW = 60 - step * 2;
      if (halfW > 0) {
        hRect(ctx, 640 - halfW, 562 - step, halfW * 2, 2, '#9a3412');
        hRect(ctx, 640 - halfW, 562 + step, halfW * 2, 2, '#9a3412');
      }
    }
    for (let step = 0; step < 16; step += 2) {
      const halfW = 38 - step * 2;
      if (halfW > 0) {
        hRect(ctx, 640 - halfW, 562 - step, halfW * 2, 2, '#facc15');
        hRect(ctx, 640 - halfW, 562 + step, halfW * 2, 2, '#facc15');
      }
    }
    hRect(ctx, 632, 556, 16, 12, '#7c2d12');
    hRect(ctx, 636, 559, 8, 6, '#fef3c7');
    for (const fx of [534, 746]) {
      hRect(ctx, fx - 12, 558, 24, 8, '#c2410c');
      hRect(ctx, fx - 6, 554, 12, 16, '#c2410c');
      hRect(ctx, fx - 4, 559, 8, 6, '#fef3c7');
    }
  });
}

// =========================================================================
// 3. BOOKSHELF — Museum-Grade 1280x720 Architectural Bookcases (All 6 Themes)
// =========================================================================
export function drawThemedBookshelf(
  ctx: CanvasRenderingContext2D,
  style: FurnitureStyleId,
  timeMs: number
) {
  withHiRes(ctx, () => {
    // Soft grounded floor contact shadow under carved feet
    hEllipseFill(ctx, 230, 395, 92, 8, 'rgba(12, 8, 18, 0.28)');

    if (drawModularSpriteBottom(ctx, 'furniture', `furn_${style}_bookshelf`, 230, 396, 178, 304)) {
      return;
    }

    if (style === 'candy') {
      // Patisserie Display Cabinet: Scalloped Lace Cornice, Glass Cloche Cake, Macarons & Glazed Cabinet Doors!
      hFinePanel(ctx, 148, 102, 164, 282, '#d98a54', '#5c2e14');
      // Soft rose-stripe patisserie wainscot backboard
      hRect(ctx, 160, 114, 140, 264, '#fff2f7');
      for (let sx = 160; sx < 300; sx += 14) {
        hRect(ctx, sx, 114, 7, 264, '#ffe4ef');
        hRect(ctx, sx + 7, 114, 1, 264, '#fbcfe8', 0.45);
      }
      // Fluted biscuit pilasters with white royal-icing piping trim
      hFlutedPilaster(ctx, 146, 104, 14, 278, '#e5a365', '#6b3416', '#ffffff');
      hFlutedPilaster(ctx, 300, 104, 14, 278, '#e5a365', '#6b3416', '#ffffff');

      // Scalloped Arched Lace Cornice with pearl piping beads & rose medallion!
      hArchBevel(ctx, 144, 76, 172, 32, 20, '#fff5f8', '#be185d', 1);
      hArchFill(ctx, 152, 82, 156, 22, 14, '#fbcfe8');
      // Pearl frosting piping beads along arched crown
      for (let px = 154; px <= 304; px += 8) {
        const norm = (px - 230) / 78;
        const py = Math.round(98 - 17 * Math.sqrt(Math.max(0, 1 - norm * norm)));
        hRect(ctx, px - 1, py - 1, 3, 3, '#be185d');
        hRect(ctx, px - 1, py - 1, 2, 2, '#ffffff');
      }
      // Central rose ribbon medallion crest
      hEllipseFill(ctx, 230, 89, 13, 6, '#be185d');
      hEllipseFill(ctx, 230, 89, 11, 5, '#f472b6');
      hRect(ctx, 226, 87, 8, 3, '#fff1f2');
      hPx(ctx, 230, 88, '#f43f5e');
      // Hanging scalloped lace swag directly beneath cornice
      hRect(ctx, 160, 112, 140, 4, 'rgba(131, 24, 67, 0.14)');
      for (let sx = 148; sx < 310; sx += 12) {
        hArchFill(ctx, sx, 104, 11, 8, 4, '#ffffff');
        hRect(ctx, sx + 2, 111, 7, 1, '#f472b6');
        hPx(ctx, sx + 5, 108, '#fbcfe8');
      }
      // Miniature potted strawberry-mint sprig perched on top-left cornice shoulder
      hTrapezoid(ctx, 164, 79, 16, 11, 11, '#f472b6', '#831843', 1);
      for (const [vx, vy] of [[156, 75], [151, 82], [148, 92], [149, 102], [146, 113]]) {
        hEllipseFill(ctx, vx, vy, 4, 3, '#16a34a');
        hEllipseFill(ctx, vx - 1, vy - 1, 2, 2, '#4ade80');
      }
      hPx(ctx, 152, 85, '#f43f5e');
      hPx(ctx, 147, 100, '#f43f5e');

      // Sculpted strawberry-cream shelves with fine 1px molding & deep cast shadows
      for (const sy of [184, 248, 312]) {
        hRect(ctx, 160, sy + 8, 140, 6, 'rgba(131, 24, 67, 0.18)');
        hFinePanel(ctx, 158, sy, 144, 8, '#f472b6', '#831843');
        hRect(ctx, 160, sy + 1, 140, 1, '#fce7f3');
        hRect(ctx, 160, sy + 6, 140, 1, '#be185d');
      }
      // Draped scalloped cream doily runner hanging softly off shelf 2
      for (let lx = 248; lx < 296; lx += 8) {
        hArchFill(ctx, lx, 255, 7, 8, 3, '#ffffff');
        hPx(ctx, lx + 3, 260, '#f9a8d4');
      }

      // Shelf 1 (bottom=184): Crystal Glass Cloche over Miniature Layered Strawberry Cake + Dual Macaron Towers!
      {
        // Scalloped porcelain pedestal cake stand
        hRect(ctx, 186, 181, 24, 3, '#94a3b8');
        hRect(ctx, 195, 175, 6, 6, '#e2e8f0');
        hFinePanel(ctx, 174, 171, 48, 5, '#ffffff', '#64748b');
        // Miniature 2-tier strawberry cream shortcake inside cloche
        hFinePanel(ctx, 181, 157, 34, 14, '#fef3c7', '#b45309');
        hRect(ctx, 182, 163, 32, 3, '#ffffff');
        hRect(ctx, 182, 165, 32, 1, '#f43f5e');
        hFinePanel(ctx, 186, 147, 24, 10, '#fff1f2', '#be185d');
        hRect(ctx, 187, 148, 22, 2, '#ffffff');
        // Glossy strawberries on top tier
        for (const sx of [190, 197, 204]) {
          hRect(ctx, sx, 143, 4, 4, '#e11d48');
          hPx(ctx, sx + 1, 144, '#ffffff');
          hPx(ctx, sx + 1, 142, '#22c55e');
        }
        // Delicate curved crystal glass cloche dome over cake + tiny glass knob
        hArchFill(ctx, 176, 134, 44, 38, 18, '#e0f2fe', 0.22);
        hEllipseRing(ctx, 198, 152, 21, 18, 1, '#94a3b8', 0.72);
        hRect(ctx, 196, 130, 4, 4, '#e0f2fe');
        hPx(ctx, 197, 131, '#ffffff');
        // Curved specular reflection strip on cloche
        hRect(ctx, 181, 144, 2, 18, '#ffffff', 0.78);
        hRect(ctx, 184, 140, 2, 6, '#ffffff', 0.55);

        // Two multi-tiered pastel macaron stacks with ruffled feet (right half of shelf 1)
        const macTower: [number, string[]][] = [
          [238, ['#f472b6', '#facc15', '#34d399']],
          [268, ['#60a5fa', '#c084fc', '#fb7185']],
        ];
        for (const [mx, cols] of macTower) {
          hFinePanel(ctx, mx - 2, 180, 24, 4, '#ffffff', '#94a3b8');
          cols.forEach((mc, idx) => {
            const my = 171 - idx * 10;
            hFinePanel(ctx, mx, my, 20, 4, mc, '#4c0519');
            hRect(ctx, mx + 2, my + 1, 8, 1, '#ffffff', 0.7);
            hRect(ctx, mx + 1, my + 4, 18, 2, '#fffbeb');
            hFinePanel(ctx, mx, my + 5, 20, 4, shadeHex(mc, -0.08), '#4c0519');
          });
        }
      }

      // Shelf 2 (bottom=248): 3 Crystal Apothecary Candy Jars + Miniature Mint Tea Tin
      const jarCols = ['#f472b6', '#facc15', '#34d399', '#60a5fa'];
      for (let j = 0; j < 3; j++) {
        const jx = 166 + j * 34;
        hFinePanel(ctx, jx, 210, 26, 38, '#e0f2fe', '#64748b');
        hRect(ctx, jx + 1, 211, 24, 36, '#f8fafc', 0.45);
        // Sculpted glass lid + bow
        hFinePanel(ctx, jx + 3, 204, 20, 6, '#f43f5e', '#881337');
        hEllipseFill(ctx, jx + 13, 202, 3, 2, '#fb7185');
        hPx(ctx, jx + 12, 201, '#ffffff');
        // Tiny gleaming jewel candies packed inside
        for (let b = 0; b < 12; b++) {
          const bx = jx + 5 + (b % 4) * 5;
          const by = 224 + Math.floor(b / 4) * 7 + (b % 2);
          hRect(ctx, bx, by, 4, 4, jarCols[(b + j) % 4]);
          hPx(ctx, bx + 1, by + 1, '#ffffff');
        }
        // Ribbon collar & vertical glass specular shine
        hRect(ctx, jx + 1, 212, 24, 2, '#f9a8d4');
        hRect(ctx, jx + 3, 215, 2, 28, '#ffffff', 0.78);
      }
      // Miniature mint-pastel tea tin with gold label on right
      hFinePanel(ctx, 270, 218, 24, 30, '#6ee7b7', '#065f46');
      hFinePanel(ctx, 268, 214, 28, 5, '#34d399', '#065f46');
      hFinePanel(ctx, 275, 226, 14, 14, '#fffbeb', '#b45309');
      hRect(ctx, 278, 230, 8, 2, '#f43f5e');
      hRect(ctx, 279, 234, 6, 1, '#92400e');

      // Shelf 3 (bottom=312): Slender Ribbon-Bound Patisserie Recipe Books + Leaning + Horizontal Stack!
      const recipeBooks: [number, number, string, string][] = [
        [9, 44, '#f472b6', '#fef08a'],
        [11, 48, '#38bdf8', '#ffffff'],
        [8, 40, '#facc15', '#be185d'],
        [10, 46, '#34d399', '#fef08a'],
        [9, 43, '#c084fc', '#ffffff'],
        [10, 49, '#fb7185', '#fef08a'],
      ];
      let rbx = 164;
      recipeBooks.forEach(([bw, bh, col, trim], idx) => {
        hArtisanBook(ctx, rbx, 312, bw, bh, col, trim, idx);
        rbx += bw + 1;
      });
      hArtisanLeaningBook(ctx, 234, 312, 9, 44, -1, '#f43f5e', '#fef08a');
      hHorizontalBookStack(ctx, 250, 312, [
        { w: 44, h: 10, cover: '#ec4899', trim: '#fef08a' },
        { w: 40, h: 9, cover: '#38bdf8', trim: '#ffffff', dx: 2 },
        { w: 36, h: 8, cover: '#a855f7', trim: '#fef08a', dx: 4 },
      ]);
      hHangingBookmark(ctx, 198, 312, 16, '#f43f5e', '#fecdd3');
      hHangingBookmark(ctx, 268, 300, 18, '#38bdf8', '#e0f2fe');

      // Lower Compartment (y=320..378): Twin Scalloped Glazed Patisserie Cabinet Doors!
      for (const [dx, side] of [[162, 'left'], [232, 'right']] as const) {
        hFinePanel(ctx, dx, 321, 66, 57, '#f9a8d4', '#831843');
        // Recessed glazed glass window showing soft pastel gift boxes inside
        hRect(ctx, dx + 6, 327, 54, 45, '#be185d');
        hRect(ctx, dx + 7, 328, 52, 43, '#e0f2fe');
        // Soft visible pastel patisserie box silhouettes behind glass
        hFinePanel(ctx, dx + 13, 348, 40, 21, side === 'left' ? '#fda4af' : '#6ee7b7', '#9d174d');
        hRect(ctx, dx + 31, 349, 4, 19, '#ffffff');
        // White lacy wooden muntin mullions (scalloped top arch + crossbars)
        hRect(ctx, dx + 32, 328, 2, 43, '#ffffff');
        hRect(ctx, dx + 7, 348, 52, 2, '#ffffff');
        hGlassGlare(ctx, dx + 7, 328, 52, 43, 0.24);
        // Rose-gold door knob
        const kx = side === 'left' ? dx + 61 : dx + 3;
        hRect(ctx, kx, 346, 3, 5, '#eab308');
        hPx(ctx, kx, 347, '#ffffff');
      }
      // Carved biscuit bun feet
      hCarvedFoot(ctx, 164, 383, 18, 11, '#c97b46', '#5c2e14');
      hCarvedFoot(ctx, 296, 383, 18, 11, '#c97b46', '#5c2e14');
      return;
    }

    if (style === 'space') {
      // Precision Starship Archive Core: Brushed Titanium Chassis, Holographic Planetary Orrery, Slim Data Blades & Cryo Vials!
      hFinePanel(ctx, 148, 98, 164, 286, '#334155', '#020617');
      // Recessed server backplane with faint circuit bus lines
      hRect(ctx, 160, 110, 140, 268, '#070c18');
      for (let bx = 172; bx < 296; bx += 22) {
        hRect(ctx, bx, 112, 1, 264, '#1e293b', 0.7);
      }
      // Precision riveted brushed-titanium side pilasters with micro-louvers
      hFlutedPilaster(ctx, 146, 102, 14, 280, '#475569', '#020617', '#22d3ee');
      hFlutedPilaster(ctx, 300, 102, 14, 280, '#475569', '#020617', '#22d3ee');
      for (let ry = 122; ry <= 362; ry += 48) {
        hPx(ctx, 152, ry, '#e2e8f0');
        hPx(ctx, 306, ry, '#e2e8f0');
      }

      // Chamfered Titanium Sensor Crown with micro-rivets & telemetry strip
      hTrapezoid(ctx, 230, 80, 118, 176, 20, '#475569', '#020617', 1);
      hRect(ctx, 174, 83, 112, 1, '#cbd5e1');
      hRect(ctx, 178, 88, 104, 6, '#020617');
      hRect(ctx, 180, 90, 100, 2, '#0891b2');
      const scanX = 182 + Math.floor((timeMs * 0.05) % 72);
      hRect(ctx, scanX, 89, 24, 4, '#22d3ee');
      hRect(ctx, scanX + 7, 90, 10, 2, '#ecfeff');

      // Top Bay: Recessed Arched Holographic Planetary Orrery Dome!
      hArchBevel(ctx, 166, 114, 128, 96, 26, '#082f49', '#38bdf8', 1);
      hArchFill(ctx, 169, 117, 122, 90, 24, '#041224');
      // Fine orbital rings & star specks inside dome
      hEllipseRing(ctx, 230, 162, 48, 16, 1, '#38bdf8', 0.4);
      hEllipseRing(ctx, 230, 162, 34, 11, 1, '#a855f7', 0.45);
      for (const [sx, sy] of [[184, 134], [202, 126], [264, 130], [276, 146], [190, 186], [270, 184]]) {
        hPx(ctx, sx, sy, '#e0f2fe');
      }
      const floatY = Math.round(Math.sin(timeMs / 420) * 4);
      // Orbiting tiny cyan moonlet
      const moonA = timeMs * 0.0022;
      const mx = Math.round(230 + Math.cos(moonA) * 44);
      const my = Math.round(162 + floatY + Math.sin(moonA) * 14);
      hEllipseFill(ctx, mx, my, 3, 3, '#67e8f9');
      hPx(ctx, mx - 1, my - 1, '#ffffff');
      // Central ringed exoplanet with multi-band atmosphere
      hEllipseFill(ctx, 230, 162 + floatY, 15, 14, '#3b0764');
      hEllipseFill(ctx, 230, 162 + floatY, 14, 13, '#9333ea');
      hRect(ctx, 218, 156 + floatY, 22, 3, '#d8b4fe');
      hRect(ctx, 219, 165 + floatY, 20, 3, '#6b21a8');
      hRect(ctx, 222, 152 + floatY, 6, 2, '#ffffff', 0.8);
      // Crisp tilted golden planetary ring
      hLine(ctx, 204, 168 + floatY, 256, 156 + floatY, '#fde047', 2);
      hLine(ctx, 208, 167 + floatY, 252, 157 + floatY, '#fef9c3', 1);
      hGlassGlare(ctx, 170, 120, 120, 84, 0.14);

      // Precision titanium shelves with cast shadows & edge cyan piping
      for (const sy of [214, 274, 330]) {
        hRect(ctx, 160, sy + 7, 140, 5, 'rgba(2, 6, 23, 0.6)');
        hFinePanel(ctx, 158, sy, 144, 7, '#475569', '#020617');
        hRect(ctx, 162, sy + 1, 136, 1, '#94a3b8');
        hRect(ctx, 164, sy + 5, 132, 1, '#0891b2', 0.6);
      }

      // Shelf 2 (bottom=274): 9 Sleek Slim Glowing Data-Cartridge Blades + 1 Tilted Blade!
      const bladeAccents = ['#22d3ee', '#a855f7', '#34d399', '#38bdf8', '#f472b6', '#facc15', '#22d3ee', '#c084fc'];
      for (let i = 0; i < 8; i++) {
        const bx = 164 + i * 12;
        const bh = 42 + ((i * 7) % 10);
        const blink = Math.floor(timeMs / 240 + i) % 3 === 0;
        hFinePanel(ctx, bx, 274 - bh, 10, bh, '#1e293b', '#020617');
        hRect(ctx, bx + 2, 274 - bh + 2, 1, bh - 4, '#64748b');
        // Tiny status LED
        hRect(ctx, bx + 3, 274 - bh + 5, 4, 2, blink ? '#ffffff' : bladeAccents[i]);
        // Optical data stripe
        hRect(ctx, bx + 3, 274 - bh + 12, 4, bh - 24, '#0f172a');
        hRect(ctx, bx + 4, 274 - bh + 14, 2, Math.max(4, bh - 28), bladeAccents[i], 0.85);
        // Micro-etched serial ticks
        hRect(ctx, bx + 3, 267, 4, 1, '#94a3b8');
      }
      hArtisanLeaningBook(ctx, 272, 274, 10, 44, -1, '#1e293b', '#22d3ee');

      // Shelf 3 (bottom=330): 3 Cryo-Specimen Tubes with Graduation Ticks + Mini Holo-Cube + Datapad Stack!
      const cryoCols = ['#34d399', '#38bdf8', '#c084fc'];
      for (let c = 0; c < 3; c++) {
        const cx = 168 + c * 22;
        hFinePanel(ctx, cx, 290, 16, 40, '#0c4a6e', '#38bdf8');
        hRect(ctx, cx + 2, 292, 12, 36, '#082f49');
        // Glowing liquid specimen & tiny floating crystal inside
        hRect(ctx, cx + 3, 304, 10, 23, cryoCols[c], 0.72);
        hRect(ctx, cx + 3, 304, 10, 2, '#ffffff', 0.7);
        const cb = Math.round(Math.sin(timeMs / 320 + c * 1.5) * 2);
        hRect(ctx, cx + 6, 311 + cb, 4, 5, '#ffffff', 0.85);
        // Fine horizontal graduation ticks on glass tube
        for (let gy = 296; gy <= 324; gy += 6) {
          hRect(ctx, cx + 10, gy, 3, 1, '#e0f2fe', 0.8);
        }
        // Metallic top & bottom caps + specular glass line
        hFinePanel(ctx, cx - 1, 287, 18, 4, '#64748b', '#020617');
        hFinePanel(ctx, cx - 1, 326, 18, 4, '#475569', '#020617');
        hRect(ctx, cx + 3, 293, 1, 31, '#ffffff', 0.85);
      }
      // Horizontal stack of sleek titanium datapads on right
      hHorizontalBookStack(ctx, 240, 330, [
        { w: 52, h: 9, cover: '#334155', trim: '#22d3ee' },
        { w: 48, h: 8, cover: '#1e293b', trim: '#a855f7', dx: 2 },
        { w: 44, h: 8, cover: '#334155', trim: '#34d399', dx: 4 },
      ]);

      // Lower Compartment (y=337..378): Twin Armored Vent Bay Doors with Louvers & Telemetry Bars!
      for (const [dx, isLeft] of [[162, true], [232, false]] as const) {
        hFinePanel(ctx, dx, 338, 66, 40, '#1e293b', '#020617');
        // Precision horizontal cooling louver slats
        for (let ly = 344; ly <= 362; ly += 5) {
          hRect(ctx, dx + 6, ly, 54, 2, '#020617');
          hRect(ctx, dx + 6, ly + 2, 54, 1, '#475569');
        }
        // Recessed telemetry bar
        hRect(ctx, dx + 8, 369, 44, 5, '#020617');
        const loadW = isLeft
          ? 20 + Math.round(Math.sin(timeMs / 320) * 12)
          : 18 + Math.round(Math.cos(timeMs / 280) * 10);
        hRect(ctx, dx + 9, 370, loadW, 3, isLeft ? '#22d3ee' : '#a855f7');
        // Biometric status LED
        hRect(ctx, dx + 55, 369, 5, 5, isLeft ? '#34d399' : '#f43f5e');
      }
      hCarvedFoot(ctx, 166, 383, 20, 10, '#334155', '#020617');
      hCarvedFoot(ctx, 294, 383, 20, 10, '#334155', '#020617');
      return;
    }

    if (style === 'magic') {
      // === MUSEUM-GRADE GOTHIC ARCANE GRIMOIRE LIBRARY (SHOWPIECE FOR ACTIVE LIVING ROOM!) ===
      // Main dark-plum walnut cabinet carcass (1px crisp architectural joinery!)
      hFinePanel(ctx, 148, 102, 164, 282, '#2d1945', '#0a0512');

      // Deep recessed Gothic-paneled indigo backboard with pointed lancet tracery in each bay!
      hRect(ctx, 160, 112, 140, 266, '#130a22');
      for (let vx = 180; vx <= 280; vx += 25) {
        hRect(ctx, vx, 112, 1, 266, '#23133b');
        hRect(ctx, vx + 1, 112, 1, 266, '#0b0514');
      }
      // Subtle recessed Gothic lancet arch paneling behind upper shelves
      for (const bayTop of [118, 190, 254]) {
        for (const archX of [164, 208, 252]) {
          hArchFill(ctx, archX, bayTop, 42, 58, 14, '#1b0f30');
          hArchFill(ctx, archX + 2, bayTop + 2, 38, 54, 12, '#150b26');
          // Miniature trefoil apex accent
          hPx(ctx, archX + 21, bayTop + 6, '#3b2454');
        }
      }

      // Fluted Gothic dark-mahogany side pilasters with gilded capitals, brass corner filigree & plinths!
      hFlutedPilaster(ctx, 146, 104, 14, 278, '#3d2459', '#0a0512', '#eab308');
      hFlutedPilaster(ctx, 300, 104, 14, 278, '#3d2459', '#0a0512', '#eab308');
      // Miniature brass filigree corner brackets along pilasters
      for (const py of [118, 184, 248, 312, 368]) {
        hRect(ctx, 148, py, 9, 3, '#451a03');
        hRect(ctx, 149, py + 1, 7, 1, '#eab308');
        hPx(ctx, 150, py + 1, '#fef9c3');
        hRect(ctx, 303, py, 9, 3, '#451a03');
        hRect(ctx, 304, py + 1, 7, 1, '#eab308');
        hPx(ctx, 305, py + 1, '#fef9c3');
      }

      // Carved Gothic Pointed-Arch Tracery Canopy Crown (y=56..108) with twin pinnacles & glowing amethyst filigree!
      hDentilCornice(ctx, 140, 96, 180, '#3d2459', '#0a0512', '#ca8a04');
      // Sculpted Gothic pointed-arch gable pediment
      hArchBevel(ctx, 156, 70, 148, 30, 24, '#361f52', '#0a0512', 1);
      hArchFill(ctx, 162, 74, 136, 24, 20, '#26143d');
      // Gilded Gothic spire finial apex + twin flanking carved pinnacles
      hTrapezoid(ctx, 230, 56, 4, 28, 18, '#eab308', '#2e1065', 1);
      hRect(ctx, 229, 58, 2, 14, '#fef9c3');
      for (const pinX of [152, 308]) {
        hTrapezoid(ctx, pinX, 74, 3, 12, 22, '#4a2b6b', '#0a0512', 1);
        hRect(ctx, pinX - 1, 72, 2, 4, '#eab308');
        hPx(ctx, pinX, 71, '#fef9c3');
      }
      // Pierced trefoil tracery cutouts flanking central amethyst bezel
      for (const tx of [186, 204, 256, 274]) {
        hEllipseFill(ctx, tx, 88, 5, 5, '#0d0618');
        hEllipseRing(ctx, tx, 88, 5, 5, 1, '#ca8a04');
        hPx(ctx, tx, 88, '#a855f7');
      }
      // Faceted Amethyst Cabochon Jewel in gilded bezel at crown center
      const gemPulse = 0.65 + 0.35 * Math.sin(timeMs / 360);
      hEllipseFill(ctx, 230, 86, 11, 11, '#a855f7', 0.16 * gemPulse);
      hEllipseFill(ctx, 230, 86, 9, 10, '#451a03');
      hEllipseRing(ctx, 230, 86, 9, 10, 1, '#facc15');
      hEllipseFill(ctx, 230, 86, 7, 8, '#6b21a8');
      hEllipseFill(ctx, 229, 85, 5, 6, '#a855f7');
      hRect(ctx, 226, 81, 3, 4, '#f5d0fe');
      hPx(ctx, 227, 82, '#ffffff');
      if (gemPulse > 0.78) {
        hSparkle(ctx, 233, 82, 2, '#fde047', '#ffffff', 0.9);
      }

      // Molded mahogany shelves with gilded edge bead & deep under-shelf cast shadows
      for (const sy of [182, 246, 310]) {
        hRect(ctx, 160, sy + 8, 140, 6, 'rgba(4, 1, 10, 0.62)');
        hFinePanel(ctx, 158, sy, 144, 8, '#4e2e6e', '#0a0512');
        hRect(ctx, 160, sy + 1, 140, 1, '#7e4ea8');
        hRect(ctx, 162, sy + 6, 136, 1, '#ca8a04', 0.55);
      }

      // Draped plum velvet altar cloth with gold bullion fringe trailing off Shelf 1 left!
      hTrapezoid(ctx, 190, 189, 44, 34, 11, '#6b21a8', '#2e1065', 1);
      hRect(ctx, 174, 190, 32, 1, '#a855f7');
      hRect(ctx, 175, 197, 30, 2, '#eab308');
      for (let fx = 176; fx <= 203; fx += 3) {
        hPx(ctx, fx, 200, '#fef08a');
      }

      // === SHELF 1 (bottom=182): Ornate Crystal Orb + Brass Armillary Astrolabe + Twin Alchemy Flasks + Taper Candle ===
      hOrnateCrystalOrb(ctx, 190, 182, timeMs, '#7e22ce', '#c084fc');

      // Miniature Brass Armillary Sphere / Astrolabe (cx=231)
      {
        const ax = 231;
        const ay = 160;
        // Turned brass pedestal
        hRect(ctx, ax - 7, 179, 14, 3, '#451a03');
        hRect(ctx, ax - 6, 180, 12, 1, '#eab308');
        hRect(ctx, ax - 1, 172, 3, 7, '#ca8a04');
        hPx(ctx, ax, 173, '#fef08a');
        // Intersecting delicate gold meridian rings
        hEllipseRing(ctx, ax, ay, 11, 11, 1, '#ca8a04');
        hEllipseRing(ctx, ax, ay, 11, 4, 1, '#facc15');
        hEllipseRing(ctx, ax, ay, 4, 11, 1, '#eab308');
        // Tilted ecliptic brass axis rod
        hLine(ctx, ax - 8, ay + 8, ax + 8, ay - 8, '#fef08a', 1);
        // Tiny glowing golden star sun at core
        hRect(ctx, ax - 2, ay - 2, 4, 4, '#f59e0b');
        hRect(ctx, ax - 1, ay - 1, 2, 2, '#ffffff');
      }

      // Pair of delicate curved glass Alchemy Flasks (emerald & sapphire) with meniscus & bubbles!
      hAlchemyFlask(ctx, 260, 182, '#10b981', 'round', timeMs, 0.2);
      hAlchemyFlask(ctx, 279, 182, '#38bdf8', 'tall', timeMs, 1.8);
      // Melting tallow taper candle in brass saucer on far right
      hTaperCandle(ctx, 294, 182, 18, '#fef3c7', '#fbbf24', timeMs, 0.7);

      // === SHELF 2 (bottom=246): 9 Slender Hand-Crafted Leather Grimoires + Leaning Tomes + Miniature Snow-Owl Figurine! ===
      const magicBooks: [number, number, string, string][] = [
        [9, 46, '#581c87', '#facc15'],
        [11, 50, '#991b1b', '#eab308'],
        [8, 41, '#1e3a8a', '#fde047'],
        [10, 48, '#065f46', '#facc15'],
        [8, 44, '#78350f', '#fbbf24'],
        [11, 51, '#4c1d95', '#fef08a'],
        [9, 43, '#881337', '#eab308'],
      ];
      let mbx = 163;
      magicBooks.forEach(([bw, bh, col, trim], idx) => {
        hArtisanBook(ctx, mbx, 246, bw, bh, col, trim, idx);
        mbx += bw + 1;
      });
      hArtisanLeaningBook(ctx, 240, 246, 9, 46, -1, '#312e81', '#facc15');
      hArtisanLeaningBook(ctx, 251, 246, 8, 41, -1, '#7f1d1d', '#fde047');

      // Miniature carved snow-owl figurine perched on right end of Shelf 2 (cx=284)
      {
        const ox = 284;
        const oy = 246;
        hRect(ctx, ox - 7, oy - 3, 14, 3, '#451a03'); // Wooden perch plinth
        hRect(ctx, ox - 6, oy - 2, 12, 1, '#92400e');
        // Owl plump feathered body & folded wings
        hEllipseFill(ctx, ox, oy - 12, 7, 9, '#334155');
        hEllipseFill(ctx, ox, oy - 12, 6, 8, '#f8fafc');
        hEllipseFill(ctx, ox, oy - 10, 4, 5, '#e2e8f0');
        // Subtle breast feather flecks
        hPx(ctx, ox - 2, oy - 11, '#94a3b8');
        hPx(ctx, ox + 2, oy - 11, '#94a3b8');
        hPx(ctx, ox, oy - 9, '#94a3b8');
        // Round owl head + ear tufts + glowing amber eyes + tiny beak
        hEllipseFill(ctx, ox, oy - 21, 6, 5, '#334155');
        hEllipseFill(ctx, ox, oy - 21, 5, 4, '#ffffff');
        hRect(ctx, ox - 5, oy - 26, 2, 3, '#cbd5e1');
        hRect(ctx, ox + 3, oy - 26, 2, 3, '#cbd5e1');
        hRect(ctx, ox - 3, oy - 22, 2, 2, '#f59e0b');
        hRect(ctx, ox + 1, oy - 22, 2, 2, '#f59e0b');
        hPx(ctx, ox - 2, oy - 22, '#0f172a');
        hPx(ctx, ox + 2, oy - 22, '#0f172a');
        hPx(ctx, ox, oy - 19, '#d97706');
      }
      // Forked velvet bookmarks trailing softly over Shelf 2 lip
      hHangingBookmark(ctx, 186, 246, 17, '#eab308', '#fef9c3');
      hHangingBookmark(ctx, 247, 246, 13, '#e11d48', '#fda4af');

      // === SHELF 3 (bottom=310): Horizontal Grimoire Stack + Floating Open Spellbook + Slim Tomes & Wax-Sealed Scrolls ===
      hHorizontalBookStack(ctx, 163, 310, [
        { w: 42, h: 10, cover: '#7f1d1d', trim: '#facc15' },
        { w: 38, h: 9, cover: '#1e3a8a', trim: '#eab308', dx: 2 },
        { w: 34, h: 8, cover: '#065f46', trim: '#fde047', dx: 4 },
      ]);
      // Tiny brass inkwell & white feathered quill resting on top of the book stack
      hFinePanel(ctx, 178, 276, 8, 7, '#1e293b', '#020617');
      hRect(ctx, 180, 274, 4, 2, '#eab308');
      hLine(ctx, 183, 274, 193, 260, '#f8fafc', 2);
      hLine(ctx, 184, 273, 192, 261, '#fde68a', 1);

      // Center: Enchanted Floating Open Illuminated Grimoire hovering over arcane rune shimmer!
      const fBob = Math.round(Math.sin(timeMs / 360) * 3);
      hEllipseFill(ctx, 232, 305, 19, 3, '#c084fc', 0.34);
      hEllipseFill(ctx, 232, 305, 11, 2, '#f5d0fe', 0.48);
      // Leather cover boards underneath open pages
      hFinePanel(ctx, 211, 272 + fBob, 42, 24, '#581c87', '#1e0b38');
      // Curved cream left & right parchment pages with miniature drop-cap & runes
      hRect(ctx, 213, 273 + fBob, 18, 21, '#fef3c7');
      hRect(ctx, 233, 273 + fBob, 18, 21, '#fefce8');
      hRect(ctx, 231, 273 + fBob, 2, 21, '#92400e'); // Center spine crease
      hRect(ctx, 215, 276 + fBob, 4, 4, '#dc2626'); // Illuminated crimson drop-cap
      hRect(ctx, 221, 277 + fBob, 8, 1, '#581c87');
      hRect(ctx, 215, 282 + fBob, 14, 1, '#78350f');
      hRect(ctx, 215, 286 + fBob, 12, 1, '#78350f');
      hRect(ctx, 215, 290 + fBob, 13, 1, '#92400e');
      // Right page arcane star diagram
      hEllipseRing(ctx, 242, 282 + fBob, 5, 5, 1, '#7c3aed');
      hPx(ctx, 242, 282 + fBob, '#10b981');
      hRect(ctx, 236, 290 + fBob, 12, 1, '#78350f');
      if (Math.sin(timeMs / 260) > 0.3) {
        hSparkle(ctx, 242, 267 + fBob, 2, '#34d399', '#ffffff', 0.85);
      }

      // Right side of Shelf 3: Tied Wax-Sealed Parchment Scrolls + 2 slim vertical spellbooks
      hRolledScrolls(ctx, 256, 310, 24, '#7c3aed', 2);
      hArtisanBook(ctx, 283, 310, 8, 42, '#4c1d95', '#facc15', 2);
      hArtisanBook(ctx, 292, 310, 7, 36, '#991b1b', '#fef08a', 0);

      // === LOWER COMPARTMENT (y=318..378): Twin Carved Gothic Raised-Panel Cabinet Doors with Moon Handles! ===
      hRaisedPanelDoor(ctx, 162, 319, 67, 59, '#3d2459', '#2b1642', '#0a0512', '#eab308', 'left', true);
      hRaisedPanelDoor(ctx, 231, 319, 67, 59, '#3d2459', '#2b1642', '#0a0512', '#eab308', 'right', true);
      // Tiny gilded crescent moon pulls flanking the center meeting stile
      hRect(ctx, 223, 344, 3, 7, '#facc15');
      hPx(ctx, 222, 346, '#2b1642');
      hPx(ctx, 222, 348, '#2b1642');
      hRect(ctx, 234, 344, 3, 7, '#facc15');
      hPx(ctx, 237, 346, '#2b1642');
      hPx(ctx, 237, 348, '#2b1642');

      // Carved Gothic claw feet
      hCarvedFoot(ctx, 164, 383, 18, 11, '#3b2454', '#0a0512');
      hCarvedFoot(ctx, 296, 383, 18, 11, '#3b2454', '#0a0512');
      return;
    }

    if (style === 'sakura') {
      // Japanese Kiri-Tansu Lacquer Bookcase: Curved Upturned Top Beam with Gilded Kamon, Kumiko Lattice, Bonsai & Shoji Doors!
      hFinePanel(ctx, 148, 106, 164, 278, '#5c3520', '#1c0e07');
      // Warm handmade textured washi paper backboard
      hRect(ctx, 160, 116, 140, 260, '#f7ecd6');
      for (let wy = 124; wy < 374; wy += 16) {
        hRect(ctx, 162, wy, 136, 1, '#e7d7b8', 0.55);
      }

      // Hinoki-cedar side pilasters inlaid with delicate Kumiko geometric diamond lattice!
      hFinePanel(ctx, 146, 106, 14, 276, '#6b3e24', '#1c0e07');
      hFinePanel(ctx, 300, 106, 14, 276, '#6b3e24', '#1c0e07');
      for (let ky = 114; ky < 374; ky += 12) {
        for (const kx of [149, 303]) {
          hRect(ctx, kx, ky, 8, 10, '#3b1e0f');
          hLine(ctx, kx, ky + 5, kx + 4, ky + 1, '#d4a373', 1);
          hLine(ctx, kx + 4, ky + 1, kx + 7, ky + 5, '#d4a373', 1);
          hLine(ctx, kx, ky + 5, kx + 4, ky + 9, '#b8834d', 1);
          hLine(ctx, kx + 4, ky + 9, kx + 7, ky + 5, '#b8834d', 1);
          hPx(ctx, kx + 4, ky + 5, '#f472b6');
        }
      }

      // Curved upturned Torii / Kiri-Tansu lacquered crown beam + gilded Kamon crest!
      hTrapezoid(ctx, 230, 88, 174, 206, 16, '#4a2816', '#1c0e07', 1);
      hRect(ctx, 126, 84, 14, 8, '#5c3520');
      hRect(ctx, 126, 84, 14, 2, '#8c552b');
      hRect(ctx, 320, 84, 14, 8, '#5c3520');
      hRect(ctx, 320, 84, 14, 2, '#8c552b');
      hFinePanel(ctx, 144, 101, 172, 6, '#9f1239', '#4c0519');
      // Gilded circular Kamon clan crest in center of crown
      hEllipseFill(ctx, 230, 97, 7, 7, '#451a03');
      hEllipseRing(ctx, 230, 97, 6, 6, 1, '#facc15');
      hPx(ctx, 230, 94, '#fef08a');
      hPx(ctx, 227, 98, '#fef08a');
      hPx(ctx, 233, 98, '#fef08a');

      // Miniature Sculpted Sakura Bonsai in Shallow Celadon Glazed Pot perched on top!
      hTrapezoid(ctx, 226, 72, 56, 44, 17, '#0f766e', '#042f2e', 1);
      hRect(ctx, 201, 73, 50, 2, '#5eead4', 0.55);
      hRect(ctx, 204, 68, 44, 5, '#3f2314');
      hEllipseFill(ctx, 214, 68, 9, 3, '#65a30d');
      // Gnarled bonsai trunk & branches with bark highlights
      hLine(ctx, 225, 69, 220, 48, '#4a2816', 5);
      hLine(ctx, 224, 68, 220, 49, '#7c4a2d', 1);
      hLine(ctx, 221, 52, 204, 44, '#4a2816', 3);
      hLine(ctx, 222, 48, 242, 38, '#4a2816', 3);
      // Multi-tone layered sakura blossom clusters
      for (const [cx, cy, rx, ry] of [
        [204, 41, 16, 9],
        [232, 32, 20, 11],
        [248, 42, 14, 8],
      ]) {
        hEllipseFill(ctx, cx, cy + 1, rx, ry, '#be185d');
        hEllipseFill(ctx, cx, cy, rx - 2, ry - 2, '#f472b6');
        hEllipseFill(ctx, cx - 2, cy - 2, Math.max(4, rx - 7), Math.max(3, ry - 4), '#fbcfe8');
        hPx(ctx, cx - 4, cy - 3, '#ffffff');
      }
      const fallY = Math.floor((timeMs / 85) % 48);
      hRect(ctx, 266 - Math.floor(fallY / 3), 48 + fallY, 4, 2, '#f9a8d4');

      // Lacquered shelves with cast shadows
      for (const sy of [182, 246, 310]) {
        hRect(ctx, 160, sy + 7, 140, 6, 'rgba(69, 32, 14, 0.2)');
        hFinePanel(ctx, 158, sy, 144, 7, '#7c2d12', '#2b1208');
        hRect(ctx, 160, sy + 1, 140, 1, '#b45309');
      }

      // Shelf 1 (bottom=182): Rolled Silk Kakejiku Scrolls + Ceramic Maneki-Neko + Mini Red Daruma!
      hRolledScrolls(ctx, 165, 182, 48, '#0f766e', 2);
      // Ivory roller ends on silk scroll
      hRect(ctx, 163, 176, 2, 5, '#fef3c7');
      hRect(ctx, 213, 176, 2, 5, '#fef3c7');
      // Miniature Ceramic Maneki-Neko (beckoning lucky cat!) at cx=238
      {
        const mx = 238;
        const my = 182;
        hRect(ctx, mx - 9, my - 3, 18, 3, '#9f1239'); // Red silk cushion mat
        hEllipseFill(ctx, mx, my - 11, 8, 9, '#78350f');
        hEllipseFill(ctx, mx, my - 11, 7, 8, '#ffffff');
        hEllipseFill(ctx, mx, my - 21, 7, 6, '#78350f');
        hEllipseFill(ctx, mx, my - 21, 6, 5, '#ffffff');
        // Pointed calico ears & raised beckoning left paw
        hRect(ctx, mx - 6, my - 28, 3, 4, '#ea580c');
        hRect(ctx, mx + 3, my - 28, 3, 4, '#1c1917');
        hRect(ctx, mx - 9, my - 20, 4, 7, '#78350f');
        hRect(ctx, mx - 8, my - 19, 2, 5, '#ffffff');
        // Happy eyes, red bib collar & golden bell
        hRect(ctx, mx - 3, my - 22, 2, 1, '#1c1917');
        hRect(ctx, mx + 1, my - 22, 2, 1, '#1c1917');
        hRect(ctx, mx - 5, my - 16, 10, 2, '#dc2626');
        hRect(ctx, mx - 1, my - 15, 3, 3, '#facc15');
        hPx(ctx, mx, my - 15, '#ffffff');
      }
      // Expressive mini red Daruma on right (cx=276)
      hEllipseFill(ctx, 276, 166, 13, 15, '#450a0a');
      hEllipseFill(ctx, 276, 166, 12, 14, '#dc2626');
      hFinePanel(ctx, 268, 156, 16, 10, '#fef3c7', '#78350f');
      hRect(ctx, 270, 158, 4, 1, '#18181b');
      hRect(ctx, 278, 158, 4, 1, '#18181b');
      hRect(ctx, 271, 161, 2, 2, '#18181b');
      hRect(ctx, 279, 161, 2, 2, '#18181b');
      hRect(ctx, 272, 171, 8, 4, '#facc15');

      // Shelf 2 (bottom=246): Artisan Matcha Tea Ceremony Set (Chawan, Chasen Whisk, Tetsubin, Natsume Caddy)
      // Raku matcha chawan bowl + frothy jade matcha
      hFinePanel(ctx, 166, 226, 28, 20, '#27272a', '#09090b');
      hRect(ctx, 170, 227, 20, 4, '#84cc16');
      hRect(ctx, 173, 228, 10, 1, '#ecfccb');
      // Bamboo chasen tea whisk beside bowl
      hRect(ctx, 201, 234, 6, 12, '#d97706');
      hRect(ctx, 200, 224, 8, 11, '#fde68a');
      for (let wx = 201; wx <= 207; wx += 2) {
        hRect(ctx, wx, 225, 1, 9, '#b45309');
      }
      // Cast-iron Tetsubin teapot with arched handle & curved spout
      hEllipseFill(ctx, 234, 232, 15, 13, '#09090b');
      hEllipseFill(ctx, 234, 232, 14, 12, '#27272a');
      hEllipseFill(ctx, 231, 228, 5, 4, '#3f3f46');
      hArchFill(ctx, 225, 212, 18, 10, 7, '#52525b');
      hArchFill(ctx, 227, 214, 14, 8, 5, '#f7ecd6');
      hLine(ctx, 247, 232, 255, 224, '#27272a', 3);
      // Crimson lacquered Natsume tea caddy with gold sakura motif
      hFinePanel(ctx, 266, 218, 24, 28, '#9f1239', '#4c0519');
      hRect(ctx, 267, 225, 22, 2, '#facc15');
      hPx(ctx, 278, 234, '#fbcfe8');
      hPx(ctx, 277, 233, '#f472b6');
      hPx(ctx, 279, 235, '#f472b6');

      // Shelf 3 (bottom=310): Traditional Thread-Bound Wahon Poetry Books with Stitched Spines & Daisen Title Slips!
      const wahonCols = ['#1e3a8a', '#9f1239', '#166534', '#92400e', '#4c1d95', '#0f766e', '#7f1d1d'];
      let wbx = 163;
      wahonCols.forEach((wc, i) => {
        const bw = i % 2 === 0 ? 10 : 9;
        const bh = 42 + ((i * 5) % 9);
        hArtisanBook(ctx, wbx, 310, bw, bh, wc, '#fefce8', 1);
        // White paper daisen title slip + vertical ink calligraphy ticks + exposed stab-binding stitches
        hRect(ctx, wbx + 3, 310 - bh + 6, 4, 16, '#fefce8');
        hRect(ctx, wbx + 4, 310 - bh + 8, 1, 11, '#1c1917');
        for (let sy = 310 - bh + 10; sy < 306; sy += 9) {
          hRect(ctx, wbx + 1, sy, 2, 1, '#ffffff');
        }
        wbx += bw + 1;
      });
      hArtisanLeaningBook(ctx, 244, 310, 9, 44, -1, '#312e81', '#fefce8');
      hHorizontalBookStack(ctx, 258, 310, [
        { w: 38, h: 9, cover: '#9f1239', trim: '#fef08a' },
        { w: 34, h: 8, cover: '#1e3a8a', trim: '#fefce8', dx: 2 },
      ]);
      hHangingBookmark(ctx, 206, 310, 16, '#dc2626', '#fecaca');
      hHangingBookmark(ctx, 268, 300, 14, '#facc15', '#fef9c3');

      // Lower Compartment (y=318..378): Sliding Shoji / Fusuma Doors with Gold-Leaf Clouds & Round Hikite Pulls!
      for (const [dx, isLeft] of [[162, true], [231, false]] as const) {
        hFinePanel(ctx, dx, 319, 67, 59, '#faf0d7', '#5c3520');
        // Subtle fine cedar kumiko grid at top strip of shoji door
        for (let sx = dx + 12; sx < dx + 62; sx += 12) {
          hRect(ctx, sx, 321, 1, 14, '#c48f5a', 0.7);
        }
        hRect(ctx, dx + 2, 335, 63, 1, '#9a6338');
        // Painted gold-leaf cloud ribbons (suyari-gasumi) + drifting pink sakura blossoms
        hRect(ctx, dx + 8, isLeft ? 354 : 344, 48, 6, '#fde68a');
        hRect(ctx, dx + 14, isLeft ? 352 : 342, 36, 2, '#fef08a');
        hEllipseFill(ctx, dx + (isLeft ? 22 : 44), isLeft ? 344 : 362, 5, 4, '#f472b6');
        hPx(ctx, dx + (isLeft ? 21 : 43), isLeft ? 343 : 361, '#fff1f2');
        // Recessed round iron hikite finger pull with brass rim
        const hx = isLeft ? dx + 54 : dx + 6;
        hEllipseFill(ctx, hx + 3, 350, 4, 5, '#09090b');
        hEllipseRing(ctx, hx + 3, 350, 4, 5, 1, '#ca8a04');
      }
      hCarvedFoot(ctx, 164, 383, 18, 10, '#4a2816', '#1c0e07');
      hCarvedFoot(ctx, 296, 383, 18, 10, '#4a2816', '#1c0e07');
      return;
    }

    if (style === 'cyber') {
      // Neon Hardware & Holo-Archive: Matte Carbon Chassis, PCB Backplane, Holo-Fox Mascot, RGB Headset & Vault Doors!
      hFinePanel(ctx, 148, 98, 164, 286, '#111827', '#020617');
      // Dark glass server backplane with fine visible PCB circuit traces & fiber-optic lines
      hRect(ctx, 160, 110, 140, 268, '#050914');
      for (let tx = 172; tx < 296; tx += 18) {
        hRect(ctx, tx, 114, 1, 260, '#0f2942', 0.65);
        hRect(ctx, tx, 140 + ((tx * 7) % 180), 8, 1, '#0891b2', 0.5);
      }
      // Carbon side pilasters with micro-hex LED trim
      hFlutedPilaster(ctx, 146, 102, 14, 280, '#1e293b', '#020617', '#00f5ff');
      hFlutedPilaster(ctx, 300, 102, 14, 280, '#1e293b', '#020617', '#ff2a85');
      for (let ly = 114; ly < 372; ly += 10) {
        hRect(ctx, 151, ly, 2, 5, '#00f5ff', 0.85);
        hRect(ctx, 307, ly, 2, 5, '#ff2a85', 0.85);
      }

      // Matte-carbon vented crown with animated LED equalizer marquee
      hTrapezoid(ctx, 230, 80, 120, 176, 20, '#1e293b', '#020617', 1);
      hRect(ctx, 174, 87, 112, 7, '#020617');
      for (let eq = 0; eq < 18; eq++) {
        const lit = ((eq + Math.floor(timeMs / 140)) % 6) < 4;
        hRect(ctx, 178 + eq * 6, 89, 4, 3, lit ? (eq % 2 === 0 ? '#00f5ff' : '#ff2a85') : '#1e293b');
      }

      // Precision neon-edged glass shelves
      for (const sy of [182, 246, 310]) {
        hRect(ctx, 160, sy + 7, 140, 5, 'rgba(2, 6, 23, 0.65)');
        hFinePanel(ctx, 158, sy, 144, 7, '#1e293b', '#020617');
        hRect(ctx, 160, sy + 1, 140, 1, sy === 246 ? '#ff2a85' : '#00f5ff');
      }

      // Shelf 1 (bottom=182): Mini Holographic Cyber-Fox Mascot Projection + Faceted Neon Crystal!
      hFinePanel(ctx, 168, 173, 52, 9, '#1e293b', '#020617');
      hRect(ctx, 172, 174, 44, 2, '#00f5ff');
      const figBob = Math.round(Math.sin(timeMs / 360) * 3);
      // Holographic projection cone + scanlines
      hTrapezoid(ctx, 194, 152, 34, 44, 22, 'rgba(0, 245, 255, 0.16)', 'rgba(0, 245, 255, 0.01)', 1);
      // Crisp chibi holographic fox mascot
      hFinePanel(ctx, 182, 138 + figBob, 24, 26, '#0891b2', '#00f5ff');
      hRect(ctx, 183, 129 + figBob, 6, 10, '#00f5ff');
      hRect(ctx, 199, 129 + figBob, 6, 10, '#00f5ff');
      hRect(ctx, 185, 132 + figBob, 2, 5, '#ff2a85');
      hRect(ctx, 201, 132 + figBob, 2, 5, '#ff2a85');
      hRect(ctx, 186, 146 + figBob, 16, 5, '#ff2a85');
      hRect(ctx, 188, 147 + figBob, 6, 2, '#ffffff');
      for (let sl = 138 + figBob; sl < 164 + figBob; sl += 4) {
        hRect(ctx, 182, sl, 24, 1, '#ecfeff', 0.28);
      }
      // Faceted neon crystal shard on illuminated cradle
      hFinePanel(ctx, 240, 173, 48, 9, '#1e293b', '#020617');
      hRect(ctx, 244, 174, 40, 2, '#ff2a85');
      hTrapezoid(ctx, 264, 134 - figBob, 6, 22, 14, '#c026d3', '#f5d0fe', 1);
      hTrapezoid(ctx, 264, 148 - figBob, 22, 6, 14, '#86198f', '#f5d0fe', 1);
      hRect(ctx, 261, 138 - figBob, 3, 14, '#ffffff', 0.55);

      // Shelf 2 (bottom=246): Glass Server Module Rack with PCB Traces + Sculpted RGB Gaming Headset!
      // Left: Mini visible server blade unit with blinking fiber-optic patch cords
      hFinePanel(ctx, 166, 202, 48, 44, '#0f172a', '#334155');
      for (let sb = 0; sb < 4; sb++) {
        const sy = 206 + sb * 9;
        hRect(ctx, 170, sy, 40, 7, '#1e293b');
        hRect(ctx, 172, sy + 2, 22, 1, '#0891b2');
        hRect(ctx, 172, sy + 4, 16, 1, '#334155');
        const led = ((sb + Math.floor(timeMs / 210)) % 3) === 0;
        hRect(ctx, 203, sy + 2, 4, 3, led ? '#00f5ff' : '#ff2a85');
      }
      // Curved cyan & magenta fiber-optic patch cable loop
      hLine(ctx, 174, 212, 169, 232, '#00f5ff', 1);
      hLine(ctx, 206, 216, 211, 236, '#ff2a85', 1);
      // Right: Sculpted RGB gaming headset on anodized stand + slim glowing energy can
      hRect(ctx, 240, 204, 5, 38, '#475569');
      hFinePanel(ctx, 228, 240, 28, 6, '#1e293b', '#00f5ff');
      hArchBevel(ctx, 224, 196, 36, 14, 9, '#1e293b', '#00f5ff', 1);
      hFinePanel(ctx, 222, 208, 10, 22, '#0f172a', '#00f5ff');
      hFinePanel(ctx, 252, 208, 10, 22, '#0f172a', '#ff2a85');
      hFinePanel(ctx, 274, 216, 16, 30, '#0f172a', '#22d3ee');
      hRect(ctx, 278, 222, 8, 18, '#00f5ff');
      hRect(ctx, 280, 224, 2, 14, '#ffffff', 0.7);

      // Shelf 3 (bottom=310): 9 Sleek Slim Cyberpunk Manga & Neon-Spine Datapads!
      const cCols = ['#00f5ff', '#ff2a85', '#a855f7', '#4ade80', '#38bdf8', '#facc15', '#f43f5e'];
      let cbx = 163;
      cCols.forEach((cc, i) => {
        const bw = i % 2 === 0 ? 10 : 9;
        const bh = 42 + ((i * 5) % 9);
        hArtisanBook(ctx, cbx, 310, bw, bh, '#111827', cc, i);
        hRect(ctx, cbx + 3, 310 - bh + 8, bw - 6, bh - 18, cc, 0.85);
        hRect(ctx, cbx + 4, 310 - bh + 10, 1, 10, '#ffffff');
        cbx += bw + 1;
      });
      hArtisanLeaningBook(ctx, 244, 310, 9, 44, -1, '#111827', '#ff2a85');
      hHorizontalBookStack(ctx, 258, 310, [
        { w: 38, h: 9, cover: '#1e293b', trim: '#00f5ff' },
        { w: 34, h: 8, cover: '#0f172a', trim: '#ff2a85', dx: 2 },
      ]);

      // Lower Compartment (y=318..378): Dual Lockable Biometric Vault Doors with Tempered Glass Spinning RGB Fans!
      const fanPhase = Math.floor(timeMs / 100) % 2;
      for (const [dx, isLeft] of [[162, true], [231, false]] as const) {
        const ringCol = isLeft ? '#00f5ff' : '#ff2a85';
        const bladeCol = isLeft ? '#a5f3fc' : '#f9a8d4';
        hFinePanel(ctx, dx, 319, 67, 59, '#111827', '#334155');
        hRect(ctx, dx + 5, 324, 57, 42, '#050812');
        const fcx = dx + 33;
        const fcy = 345;
        hEllipseFill(ctx, fcx, fcy, 16, 16, '#020617');
        hEllipseRing(ctx, fcx, fcy, 15, 15, 2, ringCol);
        if (fanPhase === 0) {
          hRect(ctx, fcx - 2, fcy - 11, 4, 22, bladeCol);
          hRect(ctx, fcx - 11, fcy - 2, 22, 4, bladeCol);
        } else {
          hLine(ctx, fcx - 8, fcy - 8, fcx + 8, fcy + 8, bladeCol, 2);
          hLine(ctx, fcx + 8, fcy - 8, fcx - 8, fcy + 8, bladeCol, 2);
        }
        hEllipseFill(ctx, fcx, fcy, 4, 4, '#ffffff');
        hGlassGlare(ctx, dx + 5, 324, 57, 42, 0.14);
        // Biometric fingerprint lock strip at bottom of vault door
        hRect(ctx, dx + 8, 369, 40, 5, '#020617');
        hRect(ctx, dx + 10, 371, 24, 1, ringCol);
        hRect(ctx, dx + 52, 368, 8, 7, '#0f172a');
        hRect(ctx, dx + 54, 370, 4, 3, ringCol);
      }
      hCarvedFoot(ctx, 166, 383, 20, 10, '#1e293b', '#020617');
      hCarvedFoot(ctx, 294, 383, 20, 10, '#1e293b', '#020617');
      return;
    }

    // --- DEFAULT ('stardew'): OAK COTTAGE LIBRARY WITH DENTIL CORNICE, FLUTED PILASTERS, ARTISAN BOOKS & RAISED-PANEL DOORS ---
    hFinePanel(ctx, 148, 102, 164, 282, '#61391e', '#1c1008');

    // Tongue-and-groove vertical oak plank backboard
    hRect(ctx, 160, 112, 140, 266, '#3a1f10');
    for (let vx = 176; vx < 300; vx += 16) {
      hRect(ctx, vx, 112, 1, 266, '#261309');
      hRect(ctx, vx + 1, 112, 1, 266, '#4d2b16', 0.6);
    }

    // Fluted honey-oak side pilasters with woodgrain, carved capitals & antique brass corner brackets!
    hFlutedPilaster(ctx, 146, 104, 14, 278, '#734424', '#1c1008', '#ca8a04');
    hFlutedPilaster(ctx, 300, 104, 14, 278, '#734424', '#1c1008', '#ca8a04');
    for (const py of [118, 246, 368]) {
      hRect(ctx, 149, py, 8, 3, '#451a03');
      hRect(ctx, 150, py + 1, 6, 1, '#eab308');
      hPx(ctx, 151, py + 1, '#fef9c3');
      hRect(ctx, 303, py, 8, 3, '#451a03');
      hRect(ctx, 304, py + 1, 6, 1, '#eab308');
      hPx(ctx, 305, py + 1, '#fef9c3');
    }

    // Carved Dentil Oak Cornice + Stepped Arched Center Medallion!
    hArchBevel(ctx, 168, 76, 124, 24, 16, '#734424', '#1c1008', 1);
    hArchFill(ctx, 174, 80, 112, 18, 12, '#5c3419');
    // Tiny carved leaf rosette in crown center
    hEllipseFill(ctx, 230, 88, 8, 4, '#8c552b');
    hPx(ctx, 230, 88, '#fef08a');
    hDentilCornice(ctx, 140, 95, 180, '#7c4d2b', '#1c1008', '#a46a3f');

    // Perched on Crown: Terracotta Pot with Lush Cascading Trailing Ivy/Fern!
    hTrapezoid(ctx, 212, 72, 30, 22, 22, '#c2410c', '#431407', 1);
    hRect(ctx, 200, 74, 8, 18, '#ea580c');
    hRect(ctx, 202, 74, 2, 16, '#fb923c');
    hFinePanel(ctx, 195, 68, 34, 6, '#d9531e', '#431407');
    // Lush domed fern & ivy crown with layered 2-3px leaves
    for (const [lx, ly, col] of [
      [204, 62, '#14532d'], [213, 56, '#15803d'], [222, 60, '#16a34a'],
      [208, 53, '#22c55e'], [218, 52, '#4ade80'], [200, 66, '#15803d'],
    ] as const) {
      hEllipseFill(ctx, lx, ly, 6, 4, col);
      hPx(ctx, lx - 1, ly - 1, '#86efac');
    }
    // Delicate cascading ivy trail draping softly down left cornice & pilaster
    for (const [ix, iy] of [
      [192, 68], [186, 76], [181, 86], [177, 96], [174, 106],
      [170, 116], [173, 126], [168, 136], [164, 146], [167, 156],
    ]) {
      hEllipseFill(ctx, ix, iy, 4, 3, '#14532d');
      hEllipseFill(ctx, ix - 1, iy - 1, 3, 2, '#22c55e');
      hPx(ctx, ix - 1, iy - 1, '#86efac');
    }
    hPx(ctx, 180, 94, '#fefce8');
    hPx(ctx, 169, 134, '#fefce8');

    // Miniature Vintage Terrestrial Brass Globe on Curved Meridian Arc (top-right crown, cx=274)!
    {
      const gx = 274;
      hRect(ctx, gx - 7, 92, 14, 3, '#451a03');
      hRect(ctx, gx - 6, 93, 12, 1, '#eab308');
      hRect(ctx, gx - 1, 86, 3, 6, '#ca8a04');
      // Curved brass C-meridian bracket embracing globe
      hEllipseRing(ctx, gx, 76, 11, 11, 1, '#eab308');
      hRect(ctx, gx - 12, 65, 11, 22, 'rgba(0,0,0,0)'); // visual clarity — globe covers left
      hEllipseFill(ctx, gx, 76, 9, 9, '#0c4a6e');
      hEllipseFill(ctx, gx, 76, 8, 8, '#0284c7');
      hRect(ctx, gx - 5, 72, 5, 4, '#22c55e');
      hRect(ctx, gx + 1, 75, 4, 5, '#16a34a');
      hRect(ctx, gx - 4, 70, 3, 2, '#bae6fd', 0.8);
    }
    // Tiny antique brass candlestick on left crown corner
    hTaperCandle(ctx, 156, 95, 12, '#fef3c7', '#fb923c', timeMs, 1.3);

    // Sculpted oak shelves with fine 1px top highlight & deep under-shelf cast shadows
    for (const sy of [180, 244, 308]) {
      hRect(ctx, 160, sy + 8, 140, 6, 'rgba(15, 8, 4, 0.5)');
      hFinePanel(ctx, 158, sy, 144, 8, '#7c4d2b', '#1c1008');
      hRect(ctx, 160, sy + 1, 140, 1, '#b57b4a');
      hWoodGrain(ctx, 162, sy + 2, 136, 4, '#593318', '#a46a3f');
    }

    // === SHELF 1 (bottom=180): 9 Varied-Height Vintage Hardcover Books + Tiny Framed Woodland Portrait! ===
    const cottageBooks: [number, number, string, string][] = [
      [9, 44, '#b91c1c', '#fde047'],
      [11, 48, '#0f766e', '#fef08a'],
      [8, 38, '#d97706', '#fef3c7'],
      [10, 46, '#1d4ed8', '#facc15'],
      [9, 42, '#166534', '#fde047'],
      [10, 49, '#7c2d12', '#eab308'],
      [8, 40, '#6b21a8', '#fef08a'],
    ];
    let sbx = 163;
    cottageBooks.forEach(([bw, bh, col, trim], idx) => {
      hArtisanBook(ctx, sbx, 180, bw, bh, col, trim, idx);
      sbx += bw + 1;
    });
    hArtisanLeaningBook(ctx, 240, 180, 9, 44, -1, '#0284c7', '#fde047');
    // Tiny framed woodland sunset portrait leaning on right of Shelf 1
    hFinePanel(ctx, 266, 146, 30, 34, '#a46a3f', '#451a03');
    hRect(ctx, 270, 150, 22, 26, '#7dd3fc');
    hRect(ctx, 270, 160, 22, 8, '#fdba74');
    hRect(ctx, 270, 168, 22, 8, '#16a34a');
    hRect(ctx, 284, 153, 4, 4, '#fef08a');
    hRect(ctx, 274, 161, 4, 9, '#14532d');
    hHangingBookmark(ctx, 198, 180, 16, '#dc2626', '#fecaca');

    // === SHELF 2 (bottom=244): Apothecary Flasks + Ceramic Teapot + Firefly Mason Jar + Field Guides ===
    hAlchemyFlask(ctx, 173, 244, '#38bdf8', 'teardrop', timeMs, 0.5);
    // Tiny glazed cream & cobalt ceramic teapot (cx=199)
    hEllipseFill(ctx, 199, 234, 10, 9, '#1e3a8a');
    hEllipseFill(ctx, 199, 234, 9, 8, '#f8fafc');
    hRect(ctx, 193, 232, 12, 2, '#3b82f6');
    hEllipseFill(ctx, 199, 225, 6, 2, '#2563eb');
    hPx(ctx, 199, 222, '#eab308');
    hLine(ctx, 208, 234, 214, 227, '#1e3a8a', 2);
    hRect(ctx, 186, 229, 4, 8, '#1e3a8a');
    hRect(ctx, 187, 231, 2, 4, '#3a1f10');
    // Glass Mason Jar glowing with twinkling golden fireflies (cx=226)!
    hFinePanel(ctx, 219, 218, 16, 26, '#0c4a6e', '#64748b');
    hRect(ctx, 220, 219, 14, 24, '#e0f2fe', 0.28);
    hFinePanel(ctx, 221, 214, 12, 4, '#ca8a04', '#451a03');
    hRect(ctx, 221, 221, 1, 18, '#ffffff', 0.78);
    for (let fi = 0; fi < 3; fi++) {
      const fx = 223 + Math.round(Math.sin(timeMs / 420 + fi * 2.1) * 4) + 3;
      const fy = 225 + fi * 5 + Math.round(Math.cos(timeMs / 360 + fi) * 2);
      hRect(ctx, fx - 1, fy - 1, 3, 3, '#fde047', 0.45);
      hPx(ctx, fx, fy, '#ffffff');
    }
    // 4 slender field-guide books + 1 leaning journal on right half of Shelf 2
    const fgBooks: [number, number, string, string][] = [
      [9, 44, '#15803d', '#fef08a'],
      [10, 47, '#b45309', '#fde047'],
      [8, 41, '#1e3a8a', '#fef9c3'],
      [10, 45, '#9f1239', '#facc15'],
    ];
    let fgx = 242;
    fgBooks.forEach(([bw, bh, col, trim], idx) => {
      hArtisanBook(ctx, fgx, 244, bw, bh, col, trim, idx + 2);
      fgx += bw + 1;
    });
    hArtisanLeaningBook(ctx, 286, 244, 8, 42, -1, '#0f766e', '#fde047');
    hHangingBookmark(ctx, 256, 244, 15, '#38bdf8', '#e0f2fe');

    // === SHELF 3 (bottom=308): Upright Books + Leaning Journal + Horizontal Book Stack + Vintage Brass Clock ===
    const s3Books: [number, number, string, string][] = [
      [9, 43, '#7c2d12', '#facc15'],
      [10, 47, '#0369a1', '#fef08a'],
      [8, 39, '#166534', '#fde047'],
      [11, 46, '#be123c', '#fef9c3'],
      [9, 44, '#92400e', '#facc15'],
    ];
    let s3x = 163;
    s3Books.forEach(([bw, bh, col, trim], idx) => {
      hArtisanBook(ctx, s3x, 308, bw, bh, col, trim, idx + 1);
      s3x += bw + 1;
    });
    hArtisanLeaningBook(ctx, 220, 308, 9, 43, -1, '#d97706', '#fef3c7');
    // Horizontal stack of 3 vintage leather volumes on right + tiny brass alarm clock on top!
    hHorizontalBookStack(ctx, 246, 308, [
      { w: 48, h: 10, cover: '#0f766e', trim: '#facc15' },
      { w: 44, h: 9, cover: '#991b1b', trim: '#fef08a', dx: 2 },
      { w: 40, h: 8, cover: '#1e3a8a', trim: '#eab308', dx: 4 },
    ]);
    // Miniature round brass alarm clock resting on top of horizontal stack (cx=270, bottom=281)
    hEllipseFill(ctx, 270, 273, 8, 8, '#451a03');
    hEllipseFill(ctx, 270, 273, 7, 7, '#eab308');
    hEllipseFill(ctx, 270, 273, 5, 5, '#fefce8');
    hRect(ctx, 270, 270, 1, 3, '#1c1917');
    hRect(ctx, 270, 273, 3, 1, '#1c1917');
    hRect(ctx, 264, 264, 4, 3, '#facc15');
    hRect(ctx, 272, 264, 4, 3, '#facc15');
    hHangingBookmark(ctx, 274, 290, 22, '#facc15', '#fef9c3');

    // === LOWER COMPARTMENT (y=316..378): Twin Recessed Raised-Panel Oak Cabinet Doors! ===
    hRaisedPanelDoor(ctx, 162, 317, 67, 61, '#734424', '#5c3419', '#1c1008', '#eab308', 'left', false);
    hRaisedPanelDoor(ctx, 231, 317, 67, 61, '#734424', '#5c3419', '#1c1008', '#eab308', 'right', false);

    // Carved bracket feet resting cleanly on floor shadow
    hCarvedFoot(ctx, 164, 383, 18, 11, '#593318', '#1c1008');
    hCarvedFoot(ctx, 296, 383, 18, 11, '#593318', '#1c1008');
  });
}

// =========================================================================
// 4. DESK — Museum-Grade 1280x720 Molded Writing Desks, Fine Props & Sculpted Spindle/Carved Chairs
// =========================================================================
export function drawThemedDesk(
  ctx: CanvasRenderingContext2D,
  style: FurnitureStyleId,
  timeMs: number
) {
  withHiRes(ctx, () => {
    // Soft floor contact shadows under desk legs & pedestal
    hEllipseFill(ctx, 356, 402, 17, 5, 'rgba(12, 8, 18, 0.28)');
    hEllipseFill(ctx, 486, 402, 31, 6, 'rgba(12, 8, 18, 0.28)');

    if (drawModularSpriteBottom(ctx, 'furniture', `furn_${style}_desk`, 426, 416, 194, 200)) {
      return;
    }

    if (style === 'candy') {
      // Patisserie Wafer Writing Desk with Carved Molding, Recessed Drawers & Scalloped Spindle Chair!
      hTrapezoid(ctx, 356, 320, 16, 10, 80, '#f472b6', '#831843', 1);
      for (let sy = 330; sy < 394; sy += 12) {
        hRect(ctx, 351, sy, 10, 3, '#ffffff', 0.85);
      }
      hRect(ctx, 352, 396, 8, 4, '#eab308');
      hFinePanel(ctx, 460, 320, 50, 74, '#fbcfe8', '#831843');
      hCarvedFoot(ctx, 470, 394, 11, 7, '#e5a365', '#6b3416');
      hCarvedFoot(ctx, 500, 394, 11, 7, '#e5a365', '#6b3416');
      // Crisp overhang shadow + recessed molded drawer fronts with rose-gold pulls
      hRect(ctx, 344, 320, 166, 6, 'rgba(131, 24, 67, 0.22)');
      hDeskDrawer(ctx, 466, 330, 38, 24, '#f9a8d4', '#831843', '#f43f5e');
      hDeskDrawer(ctx, 466, 360, 38, 24, '#f9a8d4', '#831843', '#f43f5e');

      // Sculpted Thin Molded Biscuit Tabletop with Royal-Icing Scallops!
      hFinePanel(ctx, 336, 302, 184, 18, '#f5c098', '#7c3a1d');
      hRect(ctx, 338, 303, 180, 2, '#fde4c6');
      hRect(ctx, 338, 317, 180, 2, '#c97b46');
      for (let dx = 342; dx < 510; dx += 18) {
        const drop = 8 + (dx % 7);
        hArchFill(ctx, dx, 303, 14, drop + 2, 4, '#f9a8d4');
        hRect(ctx, dx + 2, 304 + drop, 10, 1, '#f472b6');
        hRect(ctx, dx + 3, 305, 3, Math.max(2, drop - 4), '#fff1f2');
      }

      // Slim Pink Cat-Ear Monitor + Pastel Desk Mat + Open Recipe Notebook
      hFinePanel(ctx, 382, 210, 18, 16, '#f472b6', '#831843');
      hRect(ctx, 386, 214, 10, 8, '#fff1f2');
      hFinePanel(ctx, 448, 210, 18, 16, '#f472b6', '#831843');
      hRect(ctx, 452, 214, 10, 8, '#fff1f2');
      hFinePanel(ctx, 376, 222, 96, 66, '#f9a8d4', '#831843');
      hRect(ctx, 382, 228, 84, 52, '#fff5f9');
      hRect(ctx, 384, 230, 80, 6, '#fbcfe8');
      hRect(ctx, 388, 242, 38, 5, '#ec4899');
      hRect(ctx, 388, 251, 52, 4, '#38bdf8');
      hRect(ctx, 388, 259, 30, 4, '#a855f7');
      hRect(ctx, 444, 242, 14, 14, '#fde047');
      hGlassGlare(ctx, 382, 228, 84, 52, 0.2);
      hTrapezoid(ctx, 424, 288, 12, 22, 14, '#f472b6', '#831843', 1);
      // Pastel desk mat + keyboard & macaron mouse
      hFinePanel(ctx, 374, 297, 92, 6, '#fbcfe8', '#db2777');
      hFinePanel(ctx, 380, 295, 56, 7, '#ffffff', '#db2777');
      const pkCols = ['#f472b6', '#fde047', '#38bdf8', '#4ade80', '#c084fc'];
      for (let k = 0; k < 10; k++) {
        hRect(ctx, 383 + k * 5, 297, 4, 2, pkCols[k % pkCols.length]);
      }
      hEllipseFill(ctx, 452, 299, 6, 3, '#f472b6');
      hPx(ctx, 450, 298, '#ffffff');

      // Delicate Strawberry Boba Milk Tea with Striped Straw & Tapioca Pearls
      hLine(ctx, 492, 274, 498, 256, '#ec4899', 3);
      hLine(ctx, 493, 268, 496, 262, '#ffffff', 2);
      hFinePanel(ctx, 482, 274, 20, 28, '#fbcfe8', '#831843');
      hRect(ctx, 483, 275, 18, 5, '#ffffff');
      hRect(ctx, 484, 281, 2, 18, '#ffffff', 0.65);
      for (const [bx, by] of [[485, 295], [490, 297], [495, 295], [488, 291], [494, 292]]) {
        hRect(ctx, bx, by, 3, 3, '#3b1e0c');
        hPx(ctx, bx, by, '#78350f');
      }

      // Sculpted Scalloped Patisserie Swivel Chair with Curved Rim & Tufted Cushion
      hEllipseFill(ctx, 422, 424, 26, 5, 'rgba(92, 46, 20, 0.24)');
      hTrapezoid(ctx, 422, 400, 8, 12, 18, '#e2e8f0', '#64748b', 1);
      hTrapezoid(ctx, 422, 416, 14, 44, 6, '#f9a8d4', '#831843', 1);
      hArchBevel(ctx, 396, 350, 52, 38, 18, '#f472b6', '#831843', 1);
      hArchFill(ctx, 402, 356, 40, 26, 14, '#fbcfe8');
      // Fine scalloped shell channels in backrest
      for (const sx of [412, 422, 432]) {
        hRect(ctx, sx, 360, 1, 20, '#db2777', 0.45);
      }
      hPlumpPillow(ctx, 406, 368, 32, 15, '#6ee7b7', '#065f46', '#10b981');
      hPlumpPillow(ctx, 394, 384, 56, 16, '#fef08a', '#831843', '#f59e0b');
      return;
    }

    if (style === 'space') {
      // Precision Starship Command Console + Ergonomic Anti-Grav Captain Chair!
      hTrapezoid(ctx, 358, 320, 20, 12, 80, '#1e293b', '#020617', 1);
      hRect(ctx, 356, 330, 3, 60, '#0284c7');
      hTrapezoid(ctx, 498, 320, 20, 12, 80, '#1e293b', '#020617', 1);
      hRect(ctx, 496, 330, 3, 60, '#a855f7');
      hRect(ctx, 342, 320, 172, 6, 'rgba(2, 6, 23, 0.48)');

      // Precision chamfered overhanging titanium command deck
      hTrapezoid(ctx, 428, 302, 198, 184, 19, '#334155', '#020617', 1);
      hRect(ctx, 338, 304, 180, 1, '#94a3b8');
      hRect(ctx, 338, 311, 180, 3, '#06b6d4');
      hRect(ctx, 346, 312, 164, 1, '#cffafe');

      const fY = Math.round(Math.sin(timeMs / 420) * 3);
      hFinePanel(ctx, 348, 214 + fY, 76, 64, 'rgba(6, 182, 212, 0.24)', '#22d3ee');
      hEllipseRing(ctx, 386, 246 + fY, 22, 18, 1, '#67e8f9', 0.85);
      hEllipseRing(ctx, 386, 246 + fY, 12, 10, 1, '#22d3ee', 0.6);
      hRect(ctx, 360, 246 + fY, 52, 1, '#a5f3fc', 0.45);
      hRect(ctx, 386, 226 + fY, 1, 40, '#a5f3fc', 0.45);
      hRect(ctx, 394, 238 + fY, 4, 4, '#fde047');
      hFinePanel(ctx, 432, 222 - fY, 76, 56, 'rgba(168, 85, 247, 0.24)', '#c084fc');
      for (let gi = 0; gi < 6; gi++) {
        const gh = 8 + Math.round((Math.sin(timeMs / 240 + gi * 1.1) + 1) * 14);
        hRect(ctx, 442 + gi * 10, 268 - fY - gh, 5, gh, gi % 2 === 0 ? '#f5d0fe' : '#38bdf8');
      }
      // Illuminated holo keyboard + sleek astro-mug
      hRect(ctx, 384, 295, 72, 6, '#22d3ee', 0.8);
      for (let k = 0; k < 10; k++) {
        hRect(ctx, 388 + k * 7, 297, 4, 2, '#ffffff');
      }
      hFinePanel(ctx, 494, 280, 16, 22, '#0c4a6e', '#67e8f9');
      hRect(ctx, 497, 286, 10, 11, '#38bdf8');
      hRect(ctx, 498, 282, 1, 16, '#ffffff', 0.8);

      // Ergonomic Anti-Grav Captain Seat with ventilated spine shell
      hEllipseFill(ctx, 424, 418, 34, 8, '#22d3ee', 0.34);
      hArchBevel(ctx, 396, 346 + fY, 56, 48, 20, '#1e293b', '#38bdf8', 1);
      hArchFill(ctx, 404, 354 + fY, 40, 30, 14, '#0f172a');
      hPlumpPillow(ctx, 408, 353 + fY, 32, 12, '#334155', '#0284c7', '#0f172a');
      hRect(ctx, 412, 369 + fY, 24, 2, '#22d3ee');
      hRect(ctx, 415, 375 + fY, 18, 2, '#38bdf8', 0.6);
      hTrapezoid(ctx, 424, 395 + fY, 50, 32, 12, '#334155', '#020617', 1);
      hRect(ctx, 412, 404 + fY, 24, 3, '#22d3ee');
      return;
    }

    if (style === 'magic') {
      // === MUSEUM-GRADE ALCHEMIST'S CARVED RUNIC WRITING DESK & GOTHIC SPINDLE THRONE CHAIR ===
      // Slender turned dark-mahogany tapered left leg with brass collar & ferrule foot
      hTrapezoid(ctx, 356, 320, 14, 9, 80, '#361f52', '#0a0512', 1);
      hRect(ctx, 352, 324, 2, 70, '#58347a');
      hRect(ctx, 350, 330, 12, 3, '#eab308');
      hRect(ctx, 352, 395, 8, 5, '#ca8a04');
      hRect(ctx, 353, 396, 3, 3, '#fef08a');

      // Right carved drawer pedestal with mitered molding & brass bail pulls!
      hFinePanel(ctx, 458, 320, 52, 74, '#2d1945', '#0a0512');
      hCarvedFoot(ctx, 468, 394, 11, 7, '#3b2454', '#0a0512');
      hCarvedFoot(ctx, 500, 394, 11, 7, '#3b2454', '#0a0512');
      // Overhang cast shadow & carved gilded scroll corbel
      hRect(ctx, 344, 320, 168, 6, 'rgba(8, 3, 16, 0.52)');
      hCorbel(ctx, 361, 320, 14, 18, true, '#ca8a04', '#140921');
      hDeskDrawer(ctx, 464, 330, 40, 25, '#3d2459', '#0a0512', '#eab308');
      hDeskDrawer(ctx, 464, 360, 40, 25, '#3d2459', '#0a0512', '#eab308');

      // Sculpted Thin Overhanging Desktop with Stepped Edge Molding & Inlaid Gold Filigree!
      hFinePanel(ctx, 336, 302, 184, 18, '#462863', '#0a0512');
      hWoodGrain(ctx, 340, 305, 176, 11, '#2b1642', '#6a3e91');
      hRect(ctx, 338, 303, 180, 1, '#8c5eb8');
      hRect(ctx, 342, 313, 172, 2, '#eab308');
      hRect(ctx, 346, 313, 164, 1, '#fef08a');
      // Subtle inlaid desk blotter leather pad in center
      hFinePanel(ctx, 376, 299, 88, 5, '#1e1033', '#ca8a04');

      // Floating Golden Arched Arcane Scrying Mirror-Screen (refined 1px gold filigree & starry interior!)
      const fY = Math.round(Math.sin(timeMs / 380) * 3);
      hArchBevel(ctx, 386, 210 + fY, 76, 70, 22, '#4c1d95', '#eab308', 1);
      hArchFill(ctx, 392, 216 + fY, 64, 58, 18, '#1e0b38');
      // Delicate golden crown finial at apex of mirror
      hTrapezoid(ctx, 424, 202 + fY, 3, 14, 10, '#facc15', '#451a03', 1);
      hPx(ctx, 424, 206 + fY, '#ffffff');
      // Starfield & rotating astrolabe ring inside mirror
      hEllipseRing(ctx, 424, 244 + fY, 17, 15, 1, '#fde047', 0.85);
      hEllipseRing(ctx, 424, 244 + fY, 11, 10, 1, '#a855f7', 0.7);
      hSparkle(ctx, 424, 244 + fY, 6, '#34d399', '#ffffff');
      hPx(ctx, 404, 232 + fY, '#e9d5ff');
      hPx(ctx, 443, 236 + fY, '#fef08a');
      hRect(ctx, 402, 263 + fY, 44, 2, '#c084fc', 0.8);
      hRect(ctx, 408, 267 + fY, 32, 1, '#34d399', 0.7);
      // Ornate brass mirror stand prongs resting softly on desk
      hRect(ctx, 412, 284, 24, 3, '#451a03');
      hRect(ctx, 413, 285, 22, 1, '#eab308');

      // Left: Miniature Brass Alchemist's Desk Lamp with Emerald Glass Shade + Open Illuminated Book + Inkwell & Quill!
      // Brass Banker's/Alchemy Lamp (cx=348)
      hRect(ctx, 341, 299, 14, 3, '#451a03');
      hRect(ctx, 342, 300, 12, 1, '#eab308');
      hRect(ctx, 347, 282, 2, 18, '#ca8a04');
      hTrapezoid(ctx, 348, 272, 12, 20, 10, '#10b981', '#064e3b', 1);
      hRect(ctx, 342, 274, 6, 3, '#6ee7b7');
      hRect(ctx, 340, 282, 16, 2, '#fef08a', 0.55);

      // Open Illuminated Grimoire on desk (x=366..414) with red drop-cap, tiny text lines & crimson bookmark!
      hFinePanel(ctx, 366, 287, 46, 15, '#581c87', '#140921');
      hRect(ctx, 368, 288, 20, 12, '#fef3c7');
      hRect(ctx, 390, 288, 20, 12, '#fefce8');
      hRect(ctx, 388, 288, 2, 12, '#92400e');
      hRect(ctx, 370, 290, 4, 4, '#dc2626');
      hRect(ctx, 376, 291, 9, 1, '#581c87');
      hRect(ctx, 370, 296, 15, 1, '#78350f');
      hRect(ctx, 393, 290, 14, 1, '#7c3aed');
      hRect(ctx, 393, 293, 12, 1, '#78350f');
      hRect(ctx, 393, 296, 10, 1, '#92400e');
      hHangingBookmark(ctx, 388, 299, 12, '#e11d48', '#fda4af');

      // Faceted glass inkwell & curved white feathered quill beside open book!
      hFinePanel(ctx, 417, 293, 9, 9, '#1e293b', '#020617');
      hRect(ctx, 419, 291, 5, 2, '#eab308');
      hPx(ctx, 419, 295, '#ffffff');
      hLine(ctx, 422, 291, 434, 273, '#f8fafc', 2);
      hLine(ctx, 423, 290, 433, 274, '#fde68a', 1);

      // Right: Delicate Brass-Rimmed Bubbling Cauldron Tea Mug!
      hEllipseFill(ctx, 492, 291, 11, 10, '#09090b');
      hEllipseFill(ctx, 492, 291, 10, 9, '#27272a');
      hRect(ctx, 483, 283, 18, 2, '#eab308');
      hEllipseFill(ctx, 492, 282, 8, 3, '#10b981');
      hRect(ctx, 488, 281, 6, 1, '#a7f3d0');
      hRect(ctx, 486, 287, 2, 5, '#52525b');
      const bY = Math.floor((timeMs / 85) % 16);
      hRect(ctx, 489, 275 - bY, 3, 3, '#6ee7b7');
      hRect(ctx, 495, 271 - ((bY + 8) % 16), 2, 2, '#fde047');

      // === SCULPTED GOTHIC CARVED-SPINDLE HIGH-BACK CHAIR (NO CHUNKY PURPLE BLOB!) ===
      hEllipseFill(ctx, 422, 424, 28, 5, 'rgba(9, 4, 18, 0.34)');
      // Slender carved cabriole legs with brass ferrules
      hTrapezoid(ctx, 402, 400, 7, 5, 22, '#3d2459', '#0a0512', 1);
      hRect(ctx, 400, 418, 4, 4, '#eab308');
      hTrapezoid(ctx, 442, 400, 7, 5, 22, '#3d2459', '#0a0512', 1);
      hRect(ctx, 440, 418, 4, 4, '#eab308');
      // Sculpted Gothic pointed-arch mahogany chair frame with open carved tracery & central tufted velvet medallion!
      hArchBevel(ctx, 396, 338, 52, 52, 18, '#462863', '#0a0512', 1);
      // Hollow carved backrest cutout with slender wooden spindles flanking central velvet medallion!
      hArchFill(ctx, 402, 346, 40, 38, 13, '#190d2b');
      for (const sx of [407, 437]) {
        hRect(ctx, sx, 350, 2, 34, '#58347a');
        hRect(ctx, sx, 350, 1, 34, '#8c5eb8');
      }
      // Central arched tufted plum-velvet backrest medallion trimmed in gold piping
      hArchBevel(ctx, 412, 348, 20, 34, 8, '#7e22ce', '#eab308', 1);
      hSparkle(ctx, 422, 360, 3, '#fde047', '#ffffff');
      hPx(ctx, 422, 372, '#eab308');
      // Carved gilt finials atop the two backrest posts
      for (const fx of [397, 445]) {
        hRect(ctx, fx, 340, 3, 5, '#eab308');
        hPx(ctx, fx + 1, 339, '#fef9c3');
      }
      // Curved carved wooden armrests + tufted velvet seat cushion with gold piping!
      hFinePanel(ctx, 392, 384, 60, 14, '#581c87', '#0a0512');
      hRect(ctx, 394, 385, 56, 2, '#a855f7');
      hRect(ctx, 394, 395, 56, 2, '#eab308');
      // Tuft button dimples across seat cushion
      for (const tx of [408, 422, 436]) {
        hRect(ctx, tx, 390, 2, 2, '#2e1065');
        hPx(ctx, tx, 389, '#d8b4fe');
      }
      return;
    }

    if (style === 'sakura') {
      // Crimson Urushi Lacquer Calligraphy Desk with Gold Byobu Folding Screen & Plush Silk Zabuton!
      hFinePanel(ctx, 348, 228, 48, 76, '#fde68a', '#5c3520');
      hFinePanel(ctx, 396, 224, 56, 80, '#fef08a', '#5c3520');
      hFinePanel(ctx, 452, 228, 48, 76, '#fde68a', '#5c3520');
      // Delicate gold-leaf border trim on byobu screen
      hRect(ctx, 351, 231, 42, 1, '#d97706');
      hRect(ctx, 399, 227, 50, 1, '#d97706');
      hRect(ctx, 455, 231, 42, 1, '#d97706');
      hLine(ctx, 358, 270, 410, 256, '#5c3520', 2);
      hLine(ctx, 404, 256, 488, 246, '#5c3520', 2);
      for (const [sx, sy] of [[368, 256], [388, 248], [420, 244], [452, 238], [474, 248]]) {
        hEllipseFill(ctx, sx + 5, sy + 4, 7, 5, '#f472b6');
        hEllipseFill(ctx, sx + 4, sy + 3, 3, 2, '#fff1f2');
      }

      // Flared curved lacquer leg + recessed drawer pedestal + overhang shadow
      hTrapezoid(ctx, 354, 320, 17, 11, 80, '#991b1b', '#450a0a', 1);
      hFinePanel(ctx, 342, 393, 24, 7, '#7f1d1d', '#450a0a');
      hFinePanel(ctx, 462, 320, 50, 74, '#991b1b', '#450a0a');
      hCarvedFoot(ctx, 472, 394, 11, 7, '#7f1d1d', '#450a0a');
      hCarvedFoot(ctx, 502, 394, 11, 7, '#7f1d1d', '#450a0a');
      hRect(ctx, 344, 320, 168, 6, 'rgba(69, 10, 10, 0.3)');
      hDeskDrawer(ctx, 468, 330, 38, 24, '#b91c1c', '#450a0a', '#facc15');
      hDeskDrawer(ctx, 468, 360, 38, 24, '#b91c1c', '#450a0a', '#facc15');

      // Overhanging upturned-edge crimson lacquer tabletop with gold maki-e inlay
      hFinePanel(ctx, 332, 302, 192, 18, '#b91c1c', '#450a0a');
      hRect(ctx, 328, 298, 10, 7, '#991b1b');
      hRect(ctx, 518, 298, 10, 7, '#991b1b');
      hRect(ctx, 338, 313, 180, 2, '#facc15');

      // Unrolled Washi Calligraphy Scroll + Slate Inkstone + Bamboo Brush
      hFinePanel(ctx, 368, 290, 68, 14, '#fefce8', '#78350f');
      hRect(ctx, 364, 288, 5, 18, '#b45309');
      hRect(ctx, 435, 288, 5, 18, '#b45309');
      hRect(ctx, 378, 294, 24, 2, '#18181b');
      hRect(ctx, 408, 293, 12, 4, '#18181b');
      hRect(ctx, 424, 295, 5, 5, '#dc2626');
      hFinePanel(ctx, 448, 290, 18, 12, '#27272a', '#09090b');
      hRect(ctx, 452, 293, 9, 5, '#020617');
      hLine(ctx, 444, 288, 470, 284, '#a16207', 2);

      // Steaming Celadon Matcha Teacup + Miniature Potted Moss Kokedama
      hEllipseFill(ctx, 346, 294, 7, 5, '#3f6212');
      hEllipseFill(ctx, 346, 293, 5, 3, '#65a30d');
      hLine(ctx, 346, 290, 342, 278, '#16a34a', 2);
      hEllipseFill(ctx, 341, 277, 5, 3, '#f472b6');
      hFinePanel(ctx, 484, 282, 18, 20, '#15803d', '#052e16');
      hRect(ctx, 487, 284, 12, 3, '#bef264');
      hRect(ctx, 486, 287, 2, 12, '#4ade80', 0.65);
      const stY = Math.round((timeMs / 95) % 18);
      hRect(ctx, 491, 274 - stY, 2, 6, '#ffffff', 0.72);
      hRect(ctx, 496, 268 - ((stY + 9) % 18), 2, 5, '#ffffff', 0.52);

      // Plump Embroidered Silk Zabuton Cushion + Gold Corner Tassels
      hEllipseFill(ctx, 420, 412, 42, 9, 'rgba(56, 12, 24, 0.25)');
      hPlumpPillow(ctx, 382, 374, 76, 36, '#be123c', '#4c0519', '#9f1239');
      hRect(ctx, 412, 388, 16, 7, '#fde047');
      for (const [tx, ty] of [[378, 376], [456, 376], [378, 404], [456, 404]]) {
        hRect(ctx, tx, ty, 5, 5, '#facc15');
        hPx(ctx, tx + 1, ty + 1, '#fef9c3');
      }
      return;
    }

    if (style === 'cyber') {
      // Triple-Monitor RGB Neon Battlestation with Angled Z-Legs & Contoured Racing Chair!
      hTrapezoid(ctx, 350, 320, 18, 12, 80, '#1e293b', '#020617', 1);
      hRect(ctx, 348, 328, 3, 62, '#00f5ff');
      hTrapezoid(ctx, 506, 320, 18, 12, 80, '#1e293b', '#020617', 1);
      hRect(ctx, 504, 328, 3, 62, '#ff2a85');
      hRect(ctx, 340, 320, 176, 6, 'rgba(2, 6, 23, 0.55)');

      hTrapezoid(ctx, 428, 302, 198, 186, 19, '#111827', '#020617', 1);
      hRect(ctx, 336, 316, 184, 3, '#00f5ff');
      hRect(ctx, 348, 304, 160, 7, '#1e1b4b');
      hRect(ctx, 348, 310, 160, 1, '#ff2a85');

      hRect(ctx, 422, 280, 12, 24, '#334155');
      hRect(ctx, 364, 268, 128, 5, '#1e293b');
      hFinePanel(ctx, 336, 228, 44, 60, '#0f172a', '#00f5ff');
      hRect(ctx, 339, 231, 38, 54, '#040814');
      for (let li = 0; li < 7; li++) {
        const lw = 14 + ((li * 9 + Math.floor(timeMs / 360)) % 18);
        hRect(ctx, 343, 236 + li * 7, lw, 2, li % 2 === 0 ? '#00f5ff' : '#38bdf8');
      }
      hFinePanel(ctx, 384, 212, 88, 68, '#0f172a', '#ff2a85');
      hRect(ctx, 388, 216, 80, 60, '#09071a');
      hRect(ctx, 388, 248, 80, 28, '#2e1065');
      hEllipseFill(ctx, 428, 237, 12, 11, '#f43f5e');
      hRect(ctx, 419, 229, 18, 4, '#fde047');
      hRect(ctx, 416, 238, 24, 2, '#09071a');
      hRect(ctx, 416, 243, 24, 2, '#09071a');
      hRect(ctx, 388, 249, 80, 2, '#00f5ff');
      hRect(ctx, 388, 259, 80, 1, '#ff2a85');
      const retX = 404 + Math.round((Math.sin(timeMs / 350) + 1) * 20);
      hRect(ctx, retX, 234, 10, 1, '#4ade80');
      hRect(ctx, retX + 5, 229, 1, 10, '#4ade80');

      hFinePanel(ctx, 476, 228, 44, 60, '#0f172a', '#a855f7');
      hRect(ctx, 479, 231, 38, 54, '#090617');
      for (let bi = 0; bi < 5; bi++) {
        const bh = 8 + Math.round((Math.sin(timeMs / 160 + bi * 1.3) + 1) * 16);
        hRect(ctx, 483 + bi * 6, 279 - bh, 4, bh, bi % 2 === 0 ? '#ff2a85' : '#00f5ff');
      }

      hFinePanel(ctx, 386, 294, 68, 10, '#18181b', '#020617');
      const kbCols = ['#00f5ff', '#38bdf8', '#a855f7', '#ff2a85', '#facc15', '#4ade80'];
      const kbShift = Math.floor(timeMs / 170);
      for (let k = 0; k < 10; k++) {
        const kc = kbCols[(k + kbShift) % kbCols.length];
        hRect(ctx, 390 + k * 6, 296, 4, 2, kc);
        hRect(ctx, 390 + k * 6, 300, 4, 2, kc);
      }
      hEllipseFill(ctx, 472, 299, 7, 4, '#00f5ff');
      hEllipseFill(ctx, 472, 299, 5, 3, '#18181b');
      hRect(ctx, 471, 297, 2, 3, '#00f5ff');

      // Contoured High-Back Winged Esports Racing Chair
      hEllipseFill(ctx, 426, 426, 30, 5, 'rgba(0, 245, 255, 0.22)');
      hRect(ctx, 423, 400, 6, 18, '#475569');
      hTrapezoid(ctx, 426, 416, 14, 54, 6, '#1e293b', '#020617', 1);
      hRect(ctx, 400, 421, 8, 3, '#00f5ff');
      hRect(ctx, 444, 421, 8, 3, '#ff2a85');
      hTrapezoid(ctx, 426, 338, 36, 52, 54, '#111827', '#020617', 1);
      hLine(ctx, 408, 344, 402, 388, '#00f5ff', 2);
      hLine(ctx, 444, 344, 450, 388, '#ff2a85', 2);
      hPlumpPillow(ctx, 411, 346, 30, 11, '#1e293b', '#38bdf8', '#0f172a');
      hPlumpPillow(ctx, 408, 371, 36, 13, '#3b0764', '#ff2a85', '#1e1b4b');
      hPlumpPillow(ctx, 398, 386, 56, 15, '#1e293b', '#020617', '#0f172a');
      return;
    }

    // --- DEFAULT ('stardew'): HANDCRAFTED OAK STUDY DESK WITH FINE 1PX JOINERY, BANKER'S LAMP & SPINDLE CHAIR ---
    // Turned tapered oak left leg with brass ferrule foot
    hTrapezoid(ctx, 356, 320, 15, 9, 80, '#6b4226', '#1c1008', 1);
    hRect(ctx, 352, 324, 2, 70, '#9a6338');
    hRect(ctx, 352, 395, 8, 5, '#ca8a04');
    hRect(ctx, 353, 396, 3, 3, '#fef08a');

    // Right oak drawer pedestal with mitered drawers & curved antique brass bail pulls!
    hFinePanel(ctx, 456, 320, 52, 74, '#734424', '#1c1008');
    hWoodGrain(ctx, 459, 324, 46, 66, '#593318', '#9a6338');
    hCarvedFoot(ctx, 466, 394, 11, 7, '#593318', '#1c1008');
    hCarvedFoot(ctx, 498, 394, 11, 7, '#593318', '#1c1008');
    // Cast shadow beneath molded tabletop overhang
    hRect(ctx, 344, 320, 166, 6, 'rgba(20, 10, 5, 0.4)');
    hDeskDrawer(ctx, 462, 330, 40, 25, '#8c552b', '#2b1608', '#eab308');
    hDeskDrawer(ctx, 462, 360, 40, 25, '#8c552b', '#2b1608', '#eab308');

    // Sculpted Thin Overhanging Oak Desktop with stepped cove edge molding & rich woodgrain!
    hFinePanel(ctx, 334, 302, 188, 18, '#9a6338', '#1c1008');
    hWoodGrain(ctx, 338, 305, 180, 11, '#734424', '#c9905c');
    hRect(ctx, 336, 303, 184, 2, '#d49d6a');
    hRect(ctx, 336, 317, 184, 2, '#5c3419');

    // Crisp Slim-Bezel Monitor with Detailed Code Editor & Status Bar
    hFinePanel(ctx, 378, 220, 94, 68, '#27272a', '#09090b');
    hRect(ctx, 383, 225, 84, 54, '#0f172a');
    hRect(ctx, 383, 225, 13, 54, '#1e293b');
    hRect(ctx, 386, 230, 7, 2, '#64748b');
    hRect(ctx, 386, 236, 5, 2, '#38bdf8');
    hRect(ctx, 386, 242, 7, 2, '#64748b');
    hRect(ctx, 402, 231, 28, 3, '#38bdf8');
    hRect(ctx, 434, 231, 16, 3, '#f472b6');
    hRect(ctx, 406, 239, 42, 3, '#a78bfa');
    hRect(ctx, 406, 247, 30, 3, '#34d399');
    hRect(ctx, 402, 255, 22, 3, '#fde047');
    if (Math.floor(timeMs / 450) % 2 === 0) {
      hRect(ctx, 428, 255, 3, 5, '#ffffff');
    }
    // Tiny IDE status bar at bottom of monitor
    hRect(ctx, 383, 274, 84, 5, '#1d4ed8');
    hRect(ctx, 386, 276, 12, 1, '#bfdbfe');
    hGlassGlare(ctx, 383, 225, 84, 54, 0.13);
    hTrapezoid(ctx, 425, 288, 12, 20, 12, '#3f3f46', '#18181b', 1);
    hFinePanel(ctx, 409, 298, 32, 4, '#52525b', '#18181b');

    // Felt Desk Mat + Mechanical Keyboard + Mouse
    hFinePanel(ctx, 376, 297, 86, 5, '#334155', '#1e293b');
    hFinePanel(ctx, 381, 294, 54, 7, '#e4e4e7', '#3f3f46');
    for (let k = 0; k < 10; k++) {
      hRect(ctx, 384 + k * 5, 296, 3, 1, '#71717a');
      hRect(ctx, 384 + k * 5, 298, 3, 2, k === 4 || k === 5 ? '#38bdf8' : '#71717a');
    }
    hEllipseFill(ctx, 449, 299, 6, 3, '#f4f4f5');
    hPx(ctx, 448, 298, '#ffffff');

    // Left: Brass Banker's Lamp + Open Illustrated Field Journal + Tiny Trailing Succulent!
    hRect(ctx, 340, 299, 14, 3, '#451a03');
    hRect(ctx, 341, 300, 12, 1, '#eab308');
    hRect(ctx, 346, 282, 2, 18, '#ca8a04');
    hTrapezoid(ctx, 347, 273, 12, 19, 9, '#15803d', '#052e16', 1);
    hRect(ctx, 341, 275, 5, 2, '#4ade80');
    hRect(ctx, 339, 282, 16, 2, '#fef08a', 0.45);
    // Open field notebook with tiny botanical sketch & crimson bookmark
    hFinePanel(ctx, 352, 291, 24, 11, '#fef3c7', '#78350f');
    hRect(ctx, 363, 292, 2, 9, '#92400e');
    hRect(ctx, 355, 294, 6, 1, '#64748b');
    hRect(ctx, 355, 297, 5, 1, '#64748b');
    hPx(ctx, 368, 295, '#16a34a');
    hPx(ctx, 369, 294, '#f43f5e');
    hHangingBookmark(ctx, 363, 300, 13, '#dc2626', '#fecaca');

    // Right: Steaming Glazed Ceramic Coffee Mug on Cork Coaster + Brass Inkwell
    hEllipseFill(ctx, 491, 302, 12, 3, '#92400e');
    hFinePanel(ctx, 483, 281, 16, 20, '#ffffff', '#52525b');
    hRect(ctx, 499, 286, 4, 10, '#e4e4e7');
    hRect(ctx, 500, 288, 2, 6, '#f5e2c4');
    hRect(ctx, 485, 282, 12, 3, '#78350f');
    hRect(ctx, 485, 289, 12, 3, '#f59e0b');
    hRect(ctx, 485, 285, 2, 13, '#ffffff');
    const steamY = Math.round((timeMs / 90) % 18);
    hRect(ctx, 488, 273 - steamY, 2, 6, '#ffffff', 0.72);
    hRect(ctx, 493, 267 - ((steamY + 9) % 18), 2, 5, '#ffffff', 0.5);

    // === SCULPTED WINDSOR SPINDLE-BACK OAK STUDY CHAIR ===
    hEllipseFill(ctx, 422, 425, 28, 5, 'rgba(20, 10, 5, 0.28)');
    hTrapezoid(ctx, 403, 400, 8, 5, 22, '#5c341d', '#1c1008', 1);
    hRect(ctx, 401, 418, 4, 4, '#eab308');
    hTrapezoid(ctx, 441, 400, 8, 5, 22, '#5c341d', '#1c1008', 1);
    hRect(ctx, 439, 418, 4, 4, '#eab308');
    // Curved arched oak crest rail + open vertical turned wooden spindles!
    hArchBevel(ctx, 396, 344, 52, 44, 18, '#7c4d2b', '#1c1008', 1);
    hArchFill(ctx, 402, 351, 40, 34, 13, '#3a1f10');
    // 5 crisp turned vertical oak spindles visible inside open chair back
    for (const sx of [407, 414, 421, 428, 435]) {
      hRect(ctx, sx, 353, 3, 32, '#8c552b');
      hRect(ctx, sx, 353, 1, 32, '#c48f5a');
    }
    // Warm honey-cream quilted lumbar cushion + tufted indigo seat cushion
    hPlumpPillow(ctx, 406, 370, 32, 15, '#fef3c7', '#92400e', '#f59e0b');
    hRect(ctx, 416, 377, 12, 1, '#d97706');
    hPlumpPillow(ctx, 394, 385, 56, 16, '#4f46e5', '#1e1b4b', '#312e81');
  });
}

// =========================================================================
// 5. WINDOW — Crisp 1280x720 Cottage / Gingerbread / Deep-Space Porthole / Gothic Stained Glass / Marumado / Cyber Skyline
// =========================================================================
export function drawThemedWindow(
  ctx: CanvasRenderingContext2D,
  style: FurnitureStyleId,
  skyMode: SkyMode,
  timeMs: number
) {
  const winSky = {
    day: { s1: '#3b82f6', s2: '#7dd3fc', s3: '#e0f2fe' },
    sunset: { s1: '#4c1d95', s2: '#db2777', s3: '#fb923c' },
    night: { s1: '#090e24', s2: '#171c44', s3: '#2e2561' },
  }[skyMode];

  withHiRes(ctx, () => {
    if (style === 'candy') {
      // Gingerbread Frosted Window Flanked by Twisted Candy-Cane Pillars!
      hDropShadow(ctx, 496, 236, 204, 10);
      hBevel(ctx, 512, 88, 168, 144, '#d98a54', '#5c2e14', 3);
      // Multi-band sky + cotton candy clouds & pastel hills
      hRect(ctx, 524, 100, 144, 46, winSky.s1);
      hRect(ctx, 524, 146, 144, 42, winSky.s2);
      hRect(ctx, 524, 188, 144, 32, winSky.s3);
      if (skyMode === 'night') {
        hRect(ctx, 546, 114, 4, 4, '#fef08a');
        hRect(ctx, 636, 118, 4, 4, '#ffffff');
        hEllipseFill(ctx, 616, 124, 10, 10, '#fef08a');
      } else {
        // Fluffy cotton-candy clouds
        hEllipseFill(ctx, 558, 126, 20, 9, '#fff1f2');
        hEllipseFill(ctx, 634, 134, 18, 8, '#fce7f3');
      }
      // Rolling pastel sugar hills
      hEllipseFill(ctx, 560, 214, 52, 22, '#f9a8d4');
      hEllipseFill(ctx, 636, 218, 56, 24, '#6ee7b7');
      hRect(ctx, 524, 214, 144, 6, '#f472b6');
      hGlassGlare(ctx, 524, 100, 144, 120, 0.2);

      // White royal-icing mullions
      hBevel(ctx, 592, 100, 8, 120, '#ffffff', '#f472b6', 1);
      hBevel(ctx, 524, 156, 144, 8, '#ffffff', '#f472b6', 1);

      // Red-and-White Twisted Candy-Cane Side Pillars + Gracefully Cinched Strawberry Sheer Curtains!
      for (const cx of [496, 668]) {
        hRoundBox(ctx, cx, 88, 24, 146, '#ffffff', '#5c2e14');
        for (let sy = 94; sy < 226; sy += 20) {
          hRect(ctx, cx + 2, sy, 20, 9, '#f43f5e');
          hRect(ctx, cx + 5, sy, 4, 9, '#fda4af');
        }
        hRect(ctx, cx + 4, 90, 3, 140, '#ffffff', 0.5);
      }
      // Scalloped royal-icing valance swag across top of window
      for (let vx = 508; vx < 676; vx += 20) {
        hArchFill(ctx, vx, 88, 18, 12, 5, '#ffffff');
        hRect(ctx, vx + 3, 98, 12, 2, '#f9a8d4');
      }
      // Gracefully cinched pastel pink curtains hugging inside the candy-cane pillars!
      hCinchedCurtain(ctx, 514, 94, 28, 134, 168, true, '#f9a8d4', '#831843', '#fde047');
      hCinchedCurtain(ctx, 650, 94, 28, 134, 168, false, '#f9a8d4', '#831843', '#fde047');
      // Frosted Icing Window Sill + Corbels + Tiny Gumdrop Knick-Knacks
      hCorbel(ctx, 504, 240, 14, 12, true, '#f472b6', '#831843');
      hCorbel(ctx, 674, 240, 14, 12, false, '#f472b6', '#831843');
      hRoundBox(ctx, 492, 226, 208, 16, '#ffffff', '#db2777');
      hRoundBox(ctx, 536, 216, 12, 11, '#fde047', '#854d0e');
      hRoundBox(ctx, 642, 216, 12, 11, '#38bdf8', '#075985');
      return;
    }

    if (style === 'space') {
      // Round Riveted Starship Porthole Looking into Deep Outer Space (Nebula + Ringed Saturn!)
      hEllipseFill(ctx, 596, 168, 86, 86, 'rgba(2, 6, 23, 0.45)');
      hEllipseFill(ctx, 596, 164, 84, 84, '#020617');
      hEllipseFill(ctx, 596, 164, 80, 80, '#475569');
      hEllipseRing(ctx, 596, 164, 80, 80, 3, '#94a3b8');

      ctx.save();
      try {
      ctx.beginPath();
      ctx.arc(596, 164, 66, 0, Math.PI * 2);
      ctx.clip();
      // Deep space backdrop & pixel nebula clouds
      hRect(ctx, 528, 96, 136, 136, '#050814');
      hEllipseFill(ctx, 566, 144, 52, 32, '#7c3aed', 0.32);
      hEllipseFill(ctx, 624, 184, 46, 26, '#06b6d4', 0.24);
      hEllipseFill(ctx, 578, 152, 28, 16, '#ec4899', 0.18);
      // Crisp twinkling starfield
      for (let i = 0; i < 28; i++) {
        const sx = 532 + Math.floor(hash2d(i, 41) * 128);
        const sy = 100 + Math.floor(hash2d(i, 42) * 128);
        const tw = 0.45 + 0.55 * Math.sin(timeMs / 460 + i * 1.7);
        const col = i % 3 === 0 ? '#fde047' : i % 5 === 0 ? '#67e8f9' : '#ffffff';
        hRect(ctx, sx, sy, i % 4 === 0 ? 3 : 2, i % 4 === 0 ? 3 : 2, col, tw);
      }
      // Banded Ringed Saturn Planet gently drifting!
      const bob = Math.round(Math.sin(timeMs / 900) * 4);
      hLine(ctx, 566, 174 + bob, 646, 150 + bob, '#b45309', 4); // Back ring
      hEllipseFill(ctx, 606, 162 + bob, 22, 20, '#78350f');
      hEllipseFill(ctx, 606, 162 + bob, 20, 18, '#f59e0b');
      hRect(ctx, 588, 154 + bob, 34, 4, '#fde68a');
      hRect(ctx, 589, 164 + bob, 32, 4, '#d97706');
      hRect(ctx, 594, 149 + bob, 10, 3, '#fffbeb', 0.75);
      hLine(ctx, 564, 176 + bob, 648, 152 + bob, '#fde68a', 4); // Front bright ring
      hGlassGlare(ctx, 530, 98, 132, 132, 0.15);
      } finally {
        ctx.restore();
      }

      // Crisp stepped pixel inner bezel & 12 shaded hull rivets!
      hEllipseRing(ctx, 596, 164, 68, 68, 4, '#0f172a');
      hEllipseRing(ctx, 596, 164, 71, 71, 2, '#64748b');
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rx = 596 + Math.cos(a) * 74;
        const ry = 164 + Math.sin(a) * 74;
        hRect(ctx, rx - 3, ry - 3, 6, 6, '#0f172a');
        hRect(ctx, rx - 2, ry - 2, 4, 4, '#cbd5e1');
        hPx(ctx, rx - 2, ry - 2, '#ffffff');
      }
      return;
    }

    if (style === 'magic') {
      // Sculpted Gothic Pointed-Arch Stained Glass Window with Draped Velvet Curtains & Candles!
      hDropShadow(ctx, 502, 238, 192, 10);
      hArchBevel(ctx, 512, 82, 168, 152, 40, '#2e1a47', '#0b0614', 3);
      hArchFill(ctx, 524, 94, 144, 130, 32, '#1e1b4b');
      // Rich jewel-toned leaded glass mosaic panes clipped to arch
      hArchFill(ctx, 524, 94, 68, 62, 28, '#581c87');
      hArchFill(ctx, 600, 94, 68, 62, 28, '#312e81');
      hBevel(ctx, 524, 162, 68, 62, '#0f766e', '#042f2e', 2);
      hBevel(ctx, 600, 162, 68, 62, '#6d28d9', '#140921', 2);
      hRect(ctx, 550, 118, 16, 18, '#a855f7', 0.55);
      hRect(ctx, 626, 118, 16, 18, '#38bdf8', 0.45);
      hRect(ctx, 550, 184, 16, 20, '#34d399', 0.55);
      hRect(ctx, 626, 184, 16, 20, '#f472b6', 0.45);
      // Glowing golden crescent moon & shimmering star in center
      const mPulse = 0.75 + 0.25 * Math.sin(timeMs / 500);
      hEllipseFill(ctx, 596, 158, 28, 28, '#facc15', 0.16 * mPulse);
      hEllipseFill(ctx, 594, 158, 19, 19, '#facc15');
      hEllipseFill(ctx, 603, 155, 16, 16, '#312e81');
      hSparkle(ctx, 606, 154, 6, '#fde047', '#ffffff', mPulse);
      hGlassGlare(ctx, 524, 100, 144, 124, 0.14);
      // Gilded leadwork mullions
      hBevel(ctx, 592, 94, 8, 130, '#eab308', '#451a03', 1);
      hBevel(ctx, 524, 156, 144, 8, '#eab308', '#451a03', 1);
      // Gracefully cinched royal-purple velvet side drapes!
      hCinchedCurtain(ctx, 496, 92, 34, 138, 172, true, '#581c87', '#140921', '#facc15');
      hCinchedCurtain(ctx, 662, 92, 34, 138, 172, false, '#581c87', '#140921', '#facc15');
      // Carved golden-trimmed sill + Gothic corbels + miniature flickering candles!
      hCorbel(ctx, 508, 240, 14, 14, true, '#ca8a04', '#2e1a47');
      hCorbel(ctx, 670, 240, 14, 14, false, '#ca8a04', '#2e1a47');
      hBevel(ctx, 498, 228, 196, 15, '#eab308', '#2e1a47', 2);
      for (const cx of [536, 650]) {
        hBevel(ctx, cx, 212, 8, 16, '#fef3c7', '#78350f', 1);
        hRect(ctx, cx + 2, 204, 4, 8, '#f59e0b');
        hRect(ctx, cx + 3, 206, 2, 4, '#ffffff');
      }
      return;
    }

    if (style === 'sakura') {
      // Round Japanese Zen Marumado Window with Mount Fuji, Overhanging Sakura Bough & Swaying Furin!
      hDropShadow(ctx, 498, 236, 198, 10);
      hBevel(ctx, 500, 88, 192, 148, '#f7ecd6', '#5c3520', 3);
      hRect(ctx, 508, 96, 176, 4, '#8c5633');
      hRect(ctx, 508, 224, 176, 4, '#8c5633');

      hEllipseFill(ctx, 596, 160, 68, 68, '#4a2816');
      hEllipseFill(ctx, 596, 160, 64, 64, '#8c5633');

      ctx.save();
      try {
      ctx.beginPath();
      ctx.arc(596, 160, 58, 0, Math.PI * 2);
      ctx.clip();
      const sakSky = {
        day: { top: '#60a5fa', mid: '#bae6fd', bot: '#fce7f3' },
        sunset: { top: '#6b21a8', mid: '#e11d48', bot: '#fdba74' },
        night: { top: '#090e24', mid: '#1e1b4b', bot: '#3730a3' },
      }[skyMode];
      hRect(ctx, 536, 100, 120, 44, sakSky.top);
      hRect(ctx, 536, 144, 120, 40, sakSky.mid);
      hRect(ctx, 536, 184, 120, 38, sakSky.bot);
      // Moon or Sunset Sun
      if (skyMode === 'night') {
        hEllipseFill(ctx, 566, 126, 12, 12, '#fef08a');
        hEllipseFill(ctx, 566, 126, 9, 9, '#fefce8');
        hRect(ctx, 616, 118, 3, 3, '#ffffff');
        hRect(ctx, 592, 112, 2, 2, '#fef08a');
      } else if (skyMode === 'sunset') {
        hEllipseFill(ctx, 570, 158, 14, 13, '#fde047');
      }
      // Crisp stepped pixel Mount Fuji silhouette with snow cap!
      const fujiCol = skyMode === 'night' ? '#1e1b4b' : '#4f46e5';
      for (let row = 0; row < 64; row += 2) {
        const hw = Math.round(row * 0.92) + 4;
        hRect(ctx, 596 - hw, 152 + row, hw * 2, 2, fujiCol);
        if (row < 18) {
          hRect(ctx, 596 - hw, 152 + row, hw * 2, 2, '#f8fafc');
        }
      }
      // Misty garden pine ridge
      hRect(ctx, 536, 198, 120, 24, skyMode === 'night' ? '#14532d' : '#15803d');
      hRect(ctx, 536, 202, 120, 6, skyMode === 'night' ? '#166534' : '#22c55e');

      // Overhanging Cherry Blossom Bough from top-right!
      hLine(ctx, 654, 114, 596, 124, '#4a2816', 5);
      hEllipseFill(ctx, 632, 114, 18, 11, '#ec4899');
      hEllipseFill(ctx, 608, 122, 15, 10, '#f472b6');
      hEllipseFill(ctx, 642, 128, 14, 10, '#f9a8d4');
      hEllipseFill(ctx, 628, 111, 9, 5, '#fff1f2');
      hEllipseFill(ctx, 605, 119, 7, 4, '#fff1f2');
      // Drifting sakura petals
      for (let i = 0; i < 4; i++) {
        const px0 = 636 - ((Math.floor(timeMs * 0.036) + i * 38) % 96);
        const py0 = 120 + ((Math.floor(timeMs * 0.03) + i * 31) % 86);
        hRect(ctx, px0, py0, 5, 3, '#fbcfe8');
      }
      } finally {
        ctx.restore();
      }

      // Crisp stepped pixel circular frame & vertical bamboo lower lattice bars
      hEllipseRing(ctx, 596, 160, 60, 60, 4, '#4a2816');
      for (const bx of [572, 596, 620]) {
        hRect(ctx, bx, 194, 4, 24, '#7c4a2d');
        hRect(ctx, bx, 194, 1, 24, '#b5784d');
      }

      // Cedar window sill + swaying glass Furin wind chime!
      hBevel(ctx, 496, 228, 200, 16, '#6e4026', '#2b160b', 2);
      const chimeSway = Math.round(Math.sin(timeMs / 600) * 3);
      hRect(ctx, 524, 108, 2, 16, '#facc15');
      hEllipseFill(ctx, 525, 130, 8, 7, '#bae6fd');
      hRect(ctx, 521, 127, 4, 3, '#ffffff');
      hRect(ctx, 522 + chimeSway, 138, 6, 20, '#f43f5e');
      hRect(ctx, 524 + chimeSway, 141, 2, 12, '#fff1f2');
      return;
    }

    if (style === 'cyber') {
      // Holographic Cyberpunk Megacity Skyline Viewport with Flying Hover-Cars & HUD!
      hDropShadow(ctx, 494, 236, 204, 10);
      hBevel(ctx, 496, 88, 200, 152, '#111827', '#020617', 3);
      // Glowing cyan & magenta HUD corner brackets
      hRect(ctx, 496, 88, 28, 4, '#00f5ff');
      hRect(ctx, 496, 88, 4, 28, '#00f5ff');
      hRect(ctx, 668, 88, 28, 4, '#ff2a85');
      hRect(ctx, 692, 88, 4, 28, '#ff2a85');
      hRect(ctx, 496, 236, 28, 4, '#ff2a85');
      hRect(ctx, 668, 236, 28, 4, '#00f5ff');

      const cySky = {
        day: { top: '#0e7490', mid: '#7e22ce', bot: '#ec4899' },
        sunset: { top: '#3b0764', mid: '#be185d', bot: '#fb923c' },
        night: { top: '#060818', mid: '#1e1b4b', bot: '#701a75' },
      }[skyMode];
      hRect(ctx, 508, 100, 176, 48, cySky.top);
      hRect(ctx, 508, 148, 176, 40, cySky.mid);
      hRect(ctx, 508, 188, 176, 36, cySky.bot);

      // Retro horizontal-sliced Synthwave Sun / Cyber Moon
      hEllipseFill(ctx, 596, 138, 24, 22, skyMode === 'night' ? '#a855f7' : '#fb7185');
      hRect(ctx, 578, 120, 36, 8, skyMode === 'night' ? '#e879f9' : '#fde047');
      hRect(ctx, 572, 136, 48, 3, cySky.mid);
      hRect(ctx, 572, 144, 48, 4, cySky.mid);
      hRect(ctx, 572, 152, 48, 4, cySky.mid);

      // Layered Cyberpunk Megacity Skyscraper Silhouettes + Window Grids!
      const towers: [number, number, number, number, string][] = [
        [508, 156, 28, 68, '#00f5ff'],
        [536, 132, 32, 92, '#ff2a85'],
        [568, 164, 28, 60, '#fde047'],
        [596, 124, 32, 100, '#00f5ff'],
        [628, 148, 28, 76, '#ff2a85'],
        [656, 160, 28, 64, '#c084fc'],
      ];
      for (const [tx, ty, tw, th, wc] of towers) {
        hRect(ctx, tx, ty, tw, th, '#080b18');
        hRect(ctx, tx, ty, tw, 2, wc);
        for (let wy = ty + 8; wy < 216; wy += 10) {
          for (let wx = tx + 5; wx < tx + tw - 5; wx += 8) {
            if (hash2d(wx, wy) > 0.34) {
              hRect(ctx, wx, wy, 5, 4, wc);
            }
          }
        }
      }
      // Rooftop antenna + blinking red beacon + glowing holo billboard
      hRect(ctx, 610, 108, 3, 16, '#64748b');
      if (Math.floor(timeMs / 450) % 2 === 0) {
        hRect(ctx, 608, 105, 7, 6, '#f43f5e');
        hRect(ctx, 610, 107, 3, 2, '#ffffff');
      }
      hBevel(ctx, 540, 144, 24, 20, '#ff2a85', '#fdf2f8', 2);
      hRect(ctx, 545, 149, 14, 3, '#ffffff');
      hRect(ctx, 545, 155, 10, 3, '#00f5ff');

      // Animated flying hover-car light trails zipping across the megacity!
      const car1X = 508 + Math.floor((timeMs * 0.11) % 158);
      const car2X = 668 - Math.floor((timeMs * 0.085) % 158);
      hRect(ctx, car1X, 172, 16, 4, '#00f5ff');
      hRect(ctx, car1X + 12, 172, 4, 4, '#ffffff');
      hRect(ctx, car2X, 192, 14, 4, '#ff2a85');
      hRect(ctx, car2X, 192, 4, 4, '#fef08a');

      // Crisp glass scanlines & lower cyber console sill
      for (let sy = 104; sy < 224; sy += 6) {
        hRect(ctx, 508, sy, 176, 1, '#00f5ff', 0.1);
      }
      hBevel(ctx, 492, 228, 208, 16, '#1e293b', '#020617', 2);
      hRect(ctx, 520, 234, 152, 4, '#00f5ff');
      return;
    }

    // --- DEFAULT ('stardew'): COZY COTTAGE WINDOW WITH DRAPED CURTAINS, TIEBACKS & FLOWER SILL ---
    hDropShadow(ctx, 496, 238, 202, 10);
    // Brass curtain rod + finial knobs
    hBevel(ctx, 492, 84, 208, 7, '#ca8a04', '#451a03', 1);
    hEllipseFill(ctx, 492, 87, 5, 5, '#eab308');
    hEllipseFill(ctx, 700, 87, 5, 5, '#eab308');

    // Timber window frame & scenic outdoor view
    hBevel(ctx, 512, 92, 168, 140, '#593318', '#1c1008', 3);
    hRect(ctx, 524, 104, 144, 46, winSky.s1);
    hRect(ctx, 524, 150, 144, 42, winSky.s2);
    hRect(ctx, 524, 192, 144, 28, winSky.s3);
    if (skyMode === 'night') {
      hEllipseFill(ctx, 628, 128, 10, 10, '#fef08a');
      hEllipseFill(ctx, 633, 126, 8, 8, winSky.s1);
      hRect(ctx, 548, 118, 3, 3, '#ffffff');
      hRect(ctx, 574, 128, 2, 2, '#fef08a');
      hRect(ctx, 646, 116, 2, 2, '#ffffff');
    } else if (skyMode === 'sunset') {
      hEllipseFill(ctx, 620, 178, 14, 12, '#fde047');
    } else {
      hEllipseFill(ctx, 558, 126, 18, 8, '#ffffff');
      hEllipseFill(ctx, 632, 134, 16, 7, '#f8fafc');
    }
    // Distant pine tree line & meadow hills
    const hillCol = skyMode === 'night' ? '#14532d' : '#16a34a';
    hEllipseFill(ctx, 560, 214, 52, 18, hillCol);
    hEllipseFill(ctx, 634, 216, 54, 18, skyMode === 'night' ? '#166534' : '#22c55e');
    hGlassGlare(ctx, 524, 104, 144, 116, 0.2);

    // Crisp timber mullions
    hBevel(ctx, 592, 104, 8, 116, '#6b3e22', '#23140e', 1);
    hBevel(ctx, 524, 160, 144, 8, '#6b3e22', '#23140e', 1);

    // Gracefully Cinched Hourglass Crimson Velvet Curtains Billowing at Top & Bottom + Scalloped Valance!
    hCinchedCurtain(ctx, 494, 89, 38, 145, 174, true, '#be123c', '#4c0519', '#facc15');
    hCinchedCurtain(ctx, 660, 89, 38, 145, 174, false, '#be123c', '#4c0519', '#facc15');
    // Curved draped upper valance swag across brass curtain rod
    for (let vx = 524; vx < 668; vx += 24) {
      hArchFill(ctx, vx, 89, 24, 11, 5, '#be123c');
      hRect(ctx, vx + 4, 98, 16, 2, '#facc15');
    }

    // Sculpted Overhanging Oak Window Sill with Corbels + Organic Trailing Potted Daisy & Mini Bud!
    hCorbel(ctx, 506, 240, 14, 14, true, '#6b3e22', '#1c1008');
    hCorbel(ctx, 672, 240, 14, 14, false, '#6b3e22', '#1c1008');
    hBevel(ctx, 492, 228, 208, 15, '#7c4d2b', '#23140e', 2);
    hWoodGrain(ctx, 498, 231, 196, 8, '#593318', '#a46d3d');
    // Brass corner brackets on window sill edges
    hRect(ctx, 496, 231, 5, 5, '#ca8a04');
    hPx(ctx, 497, 232, '#fef08a');
    hRect(ctx, 691, 231, 5, 5, '#ca8a04');
    hPx(ctx, 692, 232, '#fef08a');
    hTrapezoid(ctx, 554, 214, 18, 13, 14, '#c2410c', '#451a03', 1);
    hRect(ctx, 552, 204, 4, 10, '#16a34a');
    hEllipseFill(ctx, 554, 200, 6, 5, '#ffffff');
    hRect(ctx, 552, 198, 4, 4, '#facc15');
    // Tiny trailing vine leaves draping softly over oak sill
    for (const [vx, vy] of [
      [564, 226],
      [570, 232],
      [574, 239],
      [572, 246],
      [576, 253],
    ]) {
      hEllipseFill(ctx, vx, vy, 4, 3, '#16a34a');
      hRect(ctx, vx - 1, vy - 1, 2, 1, '#4ade80');
    }
    // Second tiny trailing fern pot on right sill
    hTrapezoid(ctx, 636, 216, 15, 11, 12, '#d97706', '#451a03', 1);
    hEllipseFill(ctx, 636, 212, 7, 4, '#15803d');
    hEllipseFill(ctx, 634, 210, 4, 3, '#4ade80');
    for (const [vx, vy] of [[628, 224], [624, 231], [626, 239]]) {
      hEllipseFill(ctx, vx, vy, 3, 2, '#16a34a');
      hPx(ctx, vx, vy - 1, '#86efac');
    }
  });
}

// =========================================================================
// 6. FIREPLACE — Sculpted 1280x720 Arched Hearths, Corbel Mantels & Stepped Hearthstones (All 6 Themes)
// =========================================================================
export function drawThemedFireplace(
  ctx: CanvasRenderingContext2D,
  style: FurnitureStyleId,
  fireOn: boolean,
  timeMs: number
) {
  withHiRes(ctx, () => {
    // Crisp layered pixel floor light pool when lit (pure fillRect glow)
    if (fireOn) {
      const pulse = 0.04 * Math.sin(timeMs / 170);
      const glowCol =
        style === 'candy'
          ? '#fb7185'
          : style === 'space'
          ? '#22d3ee'
          : style === 'magic'
          ? '#34d399'
          : style === 'cyber'
          ? '#ff2a85'
          : '#fb923c';
      hEllipseFill(ctx, 776, 412, 134, 44, glowCol, 0.14 + pulse);
      hEllipseFill(ctx, 776, 410, 88, 28, glowCol, 0.15 + pulse);
      if (style === 'cyber') {
        hEllipseFill(ctx, 776, 410, 56, 18, '#00f5ff', 0.16);
      }
    }
    hEllipseFill(ctx, 776, 398, 92, 9, 'rgba(12, 8, 18, 0.28)');

    if (
      drawModularSpriteBottom(
        ctx,
        'furniture',
        `furn_${style}_fireplace_${fireOn ? 'on' : 'off'}`,
        776,
        399,
        178,
        212
      )
    ) {
      return;
    }

    if (style === 'candy') {
      // Gingerbread Brick Cookie Oven with Scalloped Corbels, Arched Bake Chamber & Wafer Hearth!
      hBricks(ctx, 704, 210, 144, 174, '#d98a54', '#7c3a1d', 26, 13);
      // Cast shadow under mantel & scrolled wafer corbel brackets
      hRect(ctx, 704, 212, 144, 7, 'rgba(92, 46, 20, 0.28)');
      hCorbel(ctx, 700, 212, 16, 24, true, '#f472b6', '#831843');
      hCorbel(ctx, 836, 212, 16, 24, false, '#f472b6', '#831843');
      // Thick piped white-icing mantel with scalloped drips
      hRoundBox(ctx, 688, 188, 176, 24, '#ffffff', '#db2777');
      for (let dx = 696; dx < 854; dx += 20) {
        hArchFill(ctx, dx, 206, 14, 10, 4, '#ffffff');
        hRect(ctx, dx + 3, 214, 8, 2, '#fbcfe8');
      }
      // Cozy Mantel treats (cleanly y=174..190 below corkboard!)
      hRoundBox(ctx, 708, 174, 16, 15, '#f43f5e', '#881337');
      hRect(ctx, 712, 176, 5, 3, '#fecdd3');
      hRoundBox(ctx, 766, 172, 20, 17, '#fde047', '#854d0e'); // Mini frosted cupcake
      hEllipseFill(ctx, 776, 173, 10, 5, '#f472b6');
      hRoundBox(ctx, 824, 174, 16, 15, '#4ade80', '#166534');

      // Sculpted Arched Brick Oven Opening with Pastel Icing Keystone Arch!
      hArchBevel(ctx, 722, 266, 108, 122, 34, '#f472b6', '#831843', 3);
      hArchFill(ctx, 732, 276, 88, 110, 28, '#2b1206');
      // Cream sugar keystone at top of oven arch
      hTrapezoid(ctx, 776, 262, 22, 16, 16, '#ffffff', '#db2777', 2);

      if (fireOn) {
        const fl = Math.round(Math.sin(timeMs / 130) * 3);
        const fl2 = Math.round(Math.cos(timeMs / 105) * 3);
        hArchFill(ctx, 736, 284, 80, 96, 24, '#ea580c');
        hArchFill(ctx, 742, 294, 68, 82, 20, '#f59e0b');
        // Dancing twin caramel-gold fire tongues behind baking tray!
        hArchFill(ctx, 746 + fl2, 304 - fl, 28, 60 + fl, 12, '#fb923c');
        hArchFill(ctx, 778 - fl2, 302 + fl, 28, 62 - fl, 12, '#fb923c');
        hArchFill(ctx, 750, 306 - fl, 52, 62 + fl, 16, '#fde047');
        hArchFill(ctx, 764, 318, 24, 38, 8, '#fef9c3');
        // Baking tray loaded with golden chocolate-chip cookies & rising vanilla aroma curls!
        hBevel(ctx, 742, 348, 68, 11, '#94a3b8', '#334155', 2);
        for (const cx of [750, 770, 790]) {
          hEllipseFill(ctx, cx + 6, 342, 9, 6, '#b45309');
          hEllipseFill(ctx, cx + 6, 341, 7, 4, '#d97706');
          hRect(ctx, cx + 3, 340, 2, 2, '#3b180a');
          hRect(ctx, cx + 8, 342, 2, 2, '#3b180a');
        }
        const spY = Math.round((timeMs / 45) % 40);
        hRect(ctx, 764 + fl, 336 - spY, 3, 3, '#fff1f2', 0.8);
        hRect(ctx, 788 - fl, 332 - ((spY + 20) % 40), 3, 3, '#fef08a', 0.8);
      }
      // Stepped wafer hearthstone slab jutting out onto floor
      hRoundBox(ctx, 688, 382, 176, 16, '#f3b778', '#6b3416');
      hRect(ctx, 696, 385, 160, 3, '#fde4c6');
      return;
    }

    if (style === 'space') {
      // Starship Chamfered Warp-Core Plasma Reactor with Arched Containment Dome & Angled Pedestal!
      hTrapezoid(ctx, 776, 198, 148, 162, 188, '#334155', '#020617', 3);
      hRect(ctx, 706, 208, 140, 6, 'rgba(2, 6, 23, 0.45)');
      // Angled titanium support brackets + cantilevered telemetry mantel
      hCorbel(ctx, 696, 206, 16, 22, true, '#475569', '#020617');
      hCorbel(ctx, 840, 206, 16, 22, false, '#475569', '#020617');
      hTrapezoid(ctx, 776, 186, 174, 162, 20, '#475569', '#020617', 2);
      hRect(ctx, 704, 190, 144, 3, '#94a3b8');
      // Compact top telemetry coils on mantel
      hBevel(ctx, 712, 174, 24, 12, '#1e293b', '#06b6d4', 1);
      hRect(ctx, 716, 178, 16, 4, fireOn ? '#22d3ee' : '#475569');
      hBevel(ctx, 816, 174, 24, 12, '#1e293b', '#a855f7', 1);
      hRect(ctx, 820, 178, 16, 4, fireOn ? '#c084fc' : '#475569');

      // Arched Armored Plasma Containment Chamber (NOT a flat square!)
      hArchBevel(ctx, 728, 222, 96, 158, 28, '#020617', '#64748b', 3);
      if (fireOn) {
        const pW = 28 + Math.round(Math.sin(timeMs / 150) * 6);
        hRect(ctx, 776 - pW / 2 - 8, 238, pW + 16, 138, '#0891b2', 0.35);
        hRect(ctx, 776 - pW / 2, 232, pW, 144, '#06b6d4');
        hRect(ctx, 776 - 9, 232, 18, 144, '#a5f3fc');
        hRect(ctx, 776 - 4, 234, 8, 142, '#ffffff');
        const ringY1 = 238 + Math.round((timeMs / 20) % 126);
        const ringY2 = 238 + Math.round(((timeMs / 20) + 63) % 126);
        hRect(ctx, 736, ringY1, 80, 6, '#c084fc');
        hRect(ctx, 740, ringY1 + 2, 72, 2, '#f5d0fe');
        hRect(ctx, 736, ringY2, 80, 6, '#38bdf8');
      } else {
        hRect(ctx, 768, 242, 16, 132, '#1e293b');
      }
      // Curved horizontal stabilizer containment ribs
      for (const ry of [262, 304, 346]) {
        hBevel(ctx, 722, ry, 108, 8, '#64748b', '#0f172a', 1);
        hRect(ctx, 728, ry + 3, 12, 2, fireOn ? '#22d3ee' : '#334155');
        hRect(ctx, 812, ry + 3, 12, 2, fireOn ? '#22d3ee' : '#334155');
      }
      // Stepped beveled deck hearth pad
      hTrapezoid(ctx, 776, 382, 166, 180, 16, '#1e293b', '#020617', 2);
      hRect(ctx, 712, 387, 128, 3, fireOn ? '#22d3ee' : '#475569');
      return;
    }

    if (style === 'magic') {
      // Gothic Dragon-Stone Hearth with Individual Beveled Stones, Soot-Darkened Inner Firebrick Arch & Forged Andirons!
      hBricks(ctx, 704, 210, 144, 174, '#3b2454', '#0d0717', 26, 13);
      hRect(ctx, 704, 211, 144, 7, 'rgba(9, 4, 18, 0.48)');
      // Carved golden Gothic corbels supporting stepped gilded mantel cornice
      hCorbel(ctx, 698, 211, 16, 24, true, '#ca8a04', '#1e0b38');
      hCorbel(ctx, 838, 211, 16, 24, false, '#ca8a04', '#1e0b38');
      hDentilCornice(ctx, 686, 192, 180, '#ca8a04', '#140921', '#eab308');
      hRect(ctx, 690, 193, 172, 1, '#fef9c3');
      // Refined mantel curios: faceted amethyst crystal orb + twin melting taper candles
      hEllipseFill(ctx, 776, 182, 8, 8, '#1e0b38');
      hEllipseFill(ctx, 776, 182, 7, 7, '#7e22ce');
      hEllipseFill(ctx, 774, 180, 4, 4, '#c084fc');
      hRect(ctx, 772, 178, 2, 2, '#ffffff');
      hRect(ctx, 771, 189, 10, 3, '#eab308');
      hTaperCandle(ctx, 718, 192, 13, '#fef3c7', '#34d399', timeMs, 0.3);
      hTaperCandle(ctx, 834, 192, 13, '#fef3c7', '#34d399', timeMs, 1.9);

      // Sculpted Pointed Gothic Arch Firebox with Radiating Stone Voussoirs & Carved Rune Keystone!
      hArchBevel(ctx, 722, 264, 108, 120, 34, '#58347a', '#0d0717', 2);
      for (const [jx, jy] of [[737, 277], [755, 268], [795, 268], [813, 277]]) {
        hRect(ctx, jx, jy, 1, 9, '#1e0b38');
        hRect(ctx, jx + 1, jy, 1, 9, '#8b5cf6', 0.45);
      }
      // Soot-darkened inner firebrick wall + forged wrought-iron andirons & grate + split logs!
      hFireboxBrickAndGrate(ctx, 731, 273, 90, 111, 28, fireOn, '#34d399', '#1e1b4b', '#facc15');
      // Gothic apex gilded keystone with glowing emerald rune
      hTrapezoid(ctx, 776, 256, 12, 22, 17, '#eab308', '#140921', 1);
      hRect(ctx, 774, 262, 4, 4, '#34d399');
      hPx(ctx, 775, 263, '#ecfdf5');

      if (fireOn) {
        const fH = Math.round(Math.sin(timeMs / 95) * 7);
        const swayL = Math.round(Math.sin(timeMs / 120) * 3);
        const swayR = Math.round(Math.cos(timeMs / 105) * 3);
        hEllipseFill(ctx, 776, 366, 26, 4, '#581c87');
        hEllipseFill(ctx, 776, 366, 16, 3, '#10b981');
        // Multi-tongue animated violet & emerald arcane fire layers!
        hArchFill(ctx, 740 + swayL, 326 - Math.floor(fH * 0.6), 24, 38 + Math.floor(fH * 0.6), 12, '#6d28d9');
        hArchFill(ctx, 788 + swayR, 328 - Math.floor(fH * 0.5), 24, 36 + Math.floor(fH * 0.5), 12, '#7c3aed');
        hArchFill(ctx, 750, 304 - fH, 52, 58 + fH, 22, '#7c3aed');
        hArchFill(ctx, 756 + Math.floor(swayL / 2), 298 - fH, 40, 62 + fH, 18, '#10b981');
        hArchFill(ctx, 764 + Math.floor(swayR / 2), 314 - Math.floor(fH / 2), 24, 44, 10, '#6ee7b7');
        hArchFill(ctx, 771, 330, 10, 24, 5, '#ecfdf5');
        for (let i = 0; i < 4; i++) {
          const sp = Math.round(((timeMs / 30) + i * 15) % 58);
          const sx = 752 + ((sp * 3 + i * 19) % 44);
          hRect(ctx, sx, 314 - sp, i % 2 === 0 ? 3 : 2, i % 2 === 0 ? 3 : 2, i % 2 === 0 ? '#6ee7b7' : '#fde047');
        }
      }
      // Multi-tile beveled slate hearthstone apron with inlaid gold corner runes!
      hFinePanel(ctx, 686, 382, 180, 16, '#241a38', '#090512');
      for (let hx = 716; hx <= 836; hx += 30) {
        hRect(ctx, hx, 383, 1, 14, '#0d0717');
        hRect(ctx, hx + 1, 383, 1, 14, '#3b2454');
      }
      hRect(ctx, 690, 384, 172, 2, '#6b21a8');
      hPx(ctx, 694, 389, '#eab308');
      hPx(ctx, 857, 389, '#eab308');
      return;
    }

    if (style === 'sakura') {
      // Mossy River-Stone Zen Hearth with Curved Arch Alcove, Cedar Corbels & Hanging Tetsubin Kettle!
      hBricks(ctx, 704, 210, 144, 174, '#57534e', '#1c1917', 28, 15, '#4d7c0f');
      hRect(ctx, 704, 212, 144, 7, 'rgba(28, 14, 7, 0.34)');
      // Curved charred-cedar corbels + upturned eaves mantel shelf
      hCorbel(ctx, 696, 210, 18, 24, true, '#4a2816', '#1c0f08');
      hCorbel(ctx, 838, 210, 18, 24, false, '#4a2816', '#1c0f08');
      hBevel(ctx, 688, 188, 176, 22, '#3f2314', '#1c0f08', 2);
      hRect(ctx, 684, 184, 10, 8, '#5c3520');
      hRect(ctx, 858, 184, 10, 8, '#5c3520');
      // Compact sake flask & mini stone lantern
      hRoundBox(ctx, 712, 170, 16, 18, '#f8fafc', '#64748b');
      hRect(ctx, 716, 167, 8, 5, '#dc2626');
      hBevel(ctx, 816, 168, 24, 20, '#78716c', '#292524', 2);
      hRect(ctx, 822, 174, 12, 8, fireOn ? '#fde047' : '#44403c');

      // Sculpted Arched Stone Brazier Alcove!
      hArchBevel(ctx, 722, 258, 108, 128, 30, '#44403c', '#1c1917', 3);
      hArchFill(ctx, 730, 266, 92, 118, 26, '#1c1917');
      hBevel(ctx, 732, 354, 88, 26, '#a8a29e', '#44403c', 2);
      hRect(ctx, 736, 358, 80, 10, '#d6d3d1');

      // Bamboo-and-iron Jizaikagi hook + carved wooden koi adjuster + Tetsubin Kettle
      hRect(ctx, 774, 266, 4, 48, '#78716c');
      hBevel(ctx, 764, 282, 24, 9, '#b45309', '#451a03', 1);
      hRect(ctx, 768, 284, 12, 4, '#facc15');
      hEllipseFill(ctx, 776, 326, 21, 16, '#09090b');
      hEllipseFill(ctx, 776, 326, 19, 14, '#27272a');
      hRect(ctx, 766, 304, 20, 8, '#52525b');
      hRect(ctx, 770, 307, 12, 5, '#1c1917');
      hRect(ctx, 794, 320, 11, 6, '#3f3f46');
      hRect(ctx, 764, 319, 7, 4, '#52525b');

      if (fireOn) {
        const glow = Math.floor(timeMs / 180) % 2;
        const fl = Math.round(Math.sin(timeMs / 130) * 2);
        hEllipseFill(ctx, 776, 356, 30, 9, '#7f1d1d');
        hEllipseFill(ctx, 776, 355, 22, 7, '#dc2626');
        hEllipseFill(ctx, 776, 354, 15, 5, '#ea580c');
        hEllipseFill(ctx, 776, 353, 9, 3, glow === 0 ? '#fde047' : '#fb923c');
        // Subtle flickering blue-gold charcoal flame tips licking beneath tetsubin kettle
        hRect(ctx, 766 + fl, 346, 4, 6, '#f97316', 0.85);
        hRect(ctx, 775, 344 - fl, 4, 8, '#fde047', 0.9);
        hRect(ctx, 784 - fl, 347, 4, 5, '#f97316', 0.85);
        const stY = Math.round((timeMs / 65) % 40);
        hRect(ctx, 804, 312 - stY, 6, 8, '#ffffff', 0.72);
        hRect(ctx, 808, 300 - ((stY + 20) % 40), 5, 6, '#ffffff', 0.5);
      }
      // Stepped natural river-stone hearth apron
      hRoundBox(ctx, 688, 382, 176, 16, '#78716c', '#292524');
      hRect(ctx, 696, 385, 160, 3, '#a8a29e');
      return;
    }

    if (style === 'cyber') {
      // Chamfered Twin-Coil Plasma-Core Cyber Heater with Angled Fins & Stepped Base!
      hTrapezoid(ctx, 776, 198, 152, 166, 188, '#111827', '#020617', 3);
      hRect(ctx, 704, 208, 144, 6, 'rgba(2, 6, 23, 0.5)');
      hCorbel(ctx, 694, 206, 16, 22, true, '#1e293b', '#00f5ff');
      hCorbel(ctx, 842, 206, 16, 22, false, '#1e293b', '#ff2a85');
      hTrapezoid(ctx, 776, 188, 174, 164, 20, '#1e293b', '#020617', 2);
      for (let fx = 708; fx <= 836; fx += 16) {
        hRect(ctx, fx, 180, 8, 8, '#475569');
        hRect(ctx, fx, 180, 8, 2, '#94a3b8');
      }
      hRect(ctx, 716, 212, 120, 8, '#020617');
      hRect(ctx, 720, 214, fireOn ? 88 : 20, 4, fireOn ? '#00f5ff' : '#475569');
      if (fireOn) hRect(ctx, 812, 214, 20, 4, '#ff2a85');

      // Arched Armored Plasma Chamber
      hArchBevel(ctx, 722, 228, 108, 152, 22, '#050712', '#334155', 2);
      for (const cx of [732, 812]) {
        hRect(ctx, cx, 242, 8, 130, '#334155');
        for (let ry = 250; ry <= 358; ry += 20) {
          hRect(ctx, cx - 2, ry, 12, 6, fireOn ? '#00f5ff' : '#475569');
        }
      }
      if (fireOn) {
        const pW = 28 + Math.round(Math.sin(timeMs / 140) * 6);
        hRect(ctx, 776 - Math.floor(pW / 2), 240, pW, 132, '#ff2a85');
        hRect(ctx, 768, 240, 16, 132, '#00f5ff');
        hRect(ctx, 772, 240, 8, 132, '#ffffff');
        const r1Y = 364 - Math.floor((timeMs / 18) % 120);
        const r2Y = 364 - Math.floor(((timeMs / 18) + 60) % 120);
        hRect(ctx, 740, r1Y, 72, 5, '#a5f3fc');
        hRect(ctx, 744, r2Y, 64, 5, '#f9a8d4');
        const arcY = 264 + Math.floor((timeMs / 85) % 88);
        hRect(ctx, 740, arcY, 32, 3, '#00f5ff');
        hRect(ctx, 780, arcY + 8, 32, 3, '#f9a8d4');
      } else {
        hRect(ctx, 768, 248, 16, 116, '#1e293b');
      }
      // Stepped neon-trimmed base apron
      hTrapezoid(ctx, 776, 382, 168, 182, 16, '#111827', '#020617', 2);
      hRect(ctx, 706, 388, 66, 3, '#00f5ff');
      hRect(ctx, 780, 388, 66, 3, '#ff2a85');
      return;
    }

    // --- DEFAULT ('stardew'): HAND-LAID STONE BRICK HEARTH WITH SOOT-DARKENED FIREBRICK ARCH, FORGED ANDIRONS & TILED HEARTH ---
    hBricks(ctx, 704, 210, 144, 174, '#78716c', '#292524', 26, 13);
    // Deep cast shadow underneath dentil-molded overhanging oak mantel beam + carved S-scroll oak corbels!
    hRect(ctx, 704, 211, 144, 7, 'rgba(20, 10, 5, 0.38)');
    hCorbel(ctx, 696, 211, 18, 25, true, '#6b3e22', '#1c1008');
    hCorbel(ctx, 838, 211, 18, 25, false, '#6b3e22', '#1c1008');
    hDentilCornice(ctx, 686, 190, 180, '#6b3e22', '#1c1008', '#8c552b');
    hWoodGrain(ctx, 692, 194, 168, 9, '#3d2010', '#854d2b');

    // Cozy Mantel Props (cleanly sitting y=170..190 below corkboard!):
    hFinePanel(ctx, 704, 174, 20, 16, '#b45309', '#451a03');
    hRect(ctx, 707, 177, 14, 6, '#7dd3fc');
    hRect(ctx, 707, 183, 14, 4, '#22c55e');
    // Center: Sculpted Arched Brass Mantle Clock with crisp clock dial!
    hArchBevel(ctx, 762, 172, 28, 19, 9, '#b45309', '#451a03', 1);
    hEllipseFill(ctx, 776, 182, 6, 6, '#fefce8');
    hRect(ctx, 776, 178, 1, 4, '#18181b');
    hRect(ctx, 776, 182, 4, 1, '#18181b');
    hPx(ctx, 776, 177, '#92400e');
    hPx(ctx, 776, 187, '#92400e');
    // Right: Antique Brass Candlestick + lush trailing mantelpiece ivy!
    hTaperCandle(ctx, 836, 190, 12, '#fef3c7', fireOn ? '#f97316' : '#fef3c7', timeMs, 0.9);
    for (const [vx, vy] of [[730, 194], [734, 203], [730, 212], [734, 221], [818, 194], [814, 203], [818, 212]]) {
      hEllipseFill(ctx, vx, vy, 4, 3, '#14532d');
      hEllipseFill(ctx, vx - 1, vy - 1, 2, 2, '#22c55e');
      hPx(ctx, vx - 1, vy - 1, '#86efac');
    }

    // Sculpted Arched Stone-Ring Firebox Opening + Radiating Voussoirs + Carved Keystone!
    hArchBevel(ctx, 720, 264, 112, 120, 34, '#a8a29e', '#292524', 2);
    for (const [jx, jy] of [[737, 277], [755, 268], [795, 268], [813, 277]]) {
      hRect(ctx, jx, jy, 1, 10, '#44403c');
      hRect(ctx, jx + 1, jy, 1, 10, '#d6d3d1');
    }
    // Soot-darkened inner firebrick arch + forged wrought-iron andirons & grate + split oak logs!
    hFireboxBrickAndGrate(ctx, 730, 273, 92, 111, 28, fireOn, '#f97316', '#27272a', '#eab308');
    // Carved raised stone keystone at top of arch
    hTrapezoid(ctx, 776, 257, 22, 16, 17, '#d6d3d1', '#292524', 1);
    hRect(ctx, 770, 259, 12, 1, '#ffffff', 0.65);

    if (fireOn) {
      // Pulsing glowing coal & ember bed beneath split oak logs
      const emberPulse = 0.65 + 0.35 * Math.sin(timeMs / 180);
      hEllipseFill(ctx, 776, 368, 28, 4, '#991b1b');
      hRect(ctx, 752, 365, 48, 3, '#dc2626');
      hRect(ctx, 760, 366, 32, 2, '#f97316', emberPulse);
      hRect(ctx, 768, 366, 16, 2, '#fef08a', emberPulse);
      // Multi-tongue dancing pixel fire layers!
      const fH = Math.round(Math.sin(timeMs / 95) * 7);
      const fH2 = Math.round(Math.cos(timeMs / 115) * 5);
      const sway = Math.round(Math.cos(timeMs / 130) * 3);
      hArchFill(ctx, 740 + sway, 324 - fH2, 24, 38 + fH2, 12, '#b91c1c');
      hArchFill(ctx, 744 + sway, 330 - fH2, 16, 30 + fH2, 9, '#ea580c');
      hArchFill(ctx, 788 - sway, 322 + Math.floor(fH2 / 2), 24, 40 - Math.floor(fH2 / 2), 12, '#b91c1c');
      hArchFill(ctx, 792 - sway, 328 + Math.floor(fH2 / 2), 16, 32 - Math.floor(fH2 / 2), 9, '#ea580c');
      hArchFill(ctx, 748, 314 - fH, 56, 48 + fH, 20, '#dc2626');
      hArchFill(ctx, 754, 302 - fH, 44, 58 + fH, 18, '#ea580c');
      hArchFill(ctx, 760 + sway, 294 - fH, 32, 64 + fH, 14, '#f97316');
      hArchFill(ctx, 767 + Math.floor(sway / 2), 312 - Math.floor(fH / 2), 20, 46, 9, '#facc15');
      hArchFill(ctx, 772, 328, 10, 26, 5, '#fef9c3');
      for (let i = 0; i < 5; i++) {
        const sparkY = Math.round(((timeMs / 32) + i * 14) % 62);
        const sx = 754 + ((sparkY * 3 + i * 19) % 44);
        hRect(ctx, sx, 316 - sparkY, i % 2 === 0 ? 3 : 2, i % 2 === 0 ? 3 : 2, i % 3 === 0 ? '#fef9c3' : i % 3 === 1 ? '#fde047' : '#fb923c');
      }
    }

    // Stepped Multi-Tile Beveled Hearthstone Apron with individual tile seams, stacked firewood & brass poker rack!
    hFinePanel(ctx, 686, 382, 180, 16, '#87807a', '#292524');
    for (let hx = 716; hx <= 836; hx += 30) {
      hRect(ctx, hx, 383, 1, 14, '#44403c');
      hRect(ctx, hx + 1, 383, 1, 14, '#b8b2ab');
    }
    hRect(ctx, 690, 384, 172, 2, '#d6d3d1');
    // Stacked split firewood logs resting on left hearth apron
    for (const [lx, ly] of [[694, 374], [706, 374], [700, 366]]) {
      hEllipseFill(ctx, lx + 6, ly + 4, 7, 5, '#451a03');
      hEllipseFill(ctx, lx + 6, ly + 4, 5, 3, '#92400e');
      hEllipseFill(ctx, lx + 6, ly + 4, 3, 2, '#fde68a');
      hPx(ctx, lx + 6, ly + 4, '#78350f');
    }
    // Wrought-iron & brass hearth poker/shovel tool stand on right hearth apron
    hFinePanel(ctx, 842, 378, 16, 6, '#27272a', '#09090b');
    hRect(ctx, 845, 344, 2, 35, '#3f3f46');
    hRect(ctx, 853, 346, 2, 33, '#3f3f46');
    hRect(ctx, 849, 338, 2, 41, '#18181b');
    hRect(ctx, 843, 340, 14, 2, '#ca8a04');
    hRect(ctx, 844, 341, 4, 3, '#facc15');
    hRect(ctx, 852, 343, 4, 3, '#facc15');
  });
}

// =========================================================================
// 7. FLOOR LAMP — Sculpted 1280x720 Curved Bell Shades, Waisted Pedestals & Scrolled Stands (All 6 Themes)
// =========================================================================
export function drawThemedLamp(
  ctx: CanvasRenderingContext2D,
  style: FurnitureStyleId,
  lampOn: boolean,
  resting: boolean,
  timeMs: number
) {
  withHiRes(ctx, () => {
    const glowScale = resting ? 0.55 : 1.0;

    if (lampOn) {
      const lGlow =
        style === 'cyber' ? '#00f5ff' : style === 'space' ? '#38bdf8' : style === 'magic' ? '#c084fc' : '#fde047';
      hEllipseFill(ctx, 1068, 224, 58, 52, lGlow, 0.16 * glowScale);
      hEllipseFill(ctx, 1068, 404, 48, 12, lGlow, 0.14 * glowScale);
    }
    if (
      drawModularSpriteBottom(
        ctx,
        'furniture',
        `furn_${style}_lamp_${lampOn ? 'on' : 'off'}`,
        1068,
        406,
        118,
        256
      )
    ) {
      return;
    }

    if (style === 'candy') {
      // Giant Swirl Lollipop Lamp on Twisted Waisted Candy-Cane Pole & Macaron Stepped Base!
      if (lampOn) {
        hEllipseFill(ctx, 1068, 174, 88, 88, '#fbcfe8', 0.14 * glowScale);
        hEllipseFill(ctx, 1068, 174, 58, 58, '#fef08a', 0.12 * glowScale);
      }
      hEllipseFill(ctx, 1068, 403, 28, 6, 'rgba(92, 46, 20, 0.24)');
      hTrapezoid(ctx, 1068, 386, 36, 54, 16, '#f472b6', '#831843', 2);
      hTrapezoid(ctx, 1068, 376, 22, 36, 12, '#fbcfe8', '#831843', 2);
      hRect(ctx, 1062, 208, 12, 170, '#ffffff');
      for (let sy = 216; sy < 374; sy += 22) {
        hRect(ctx, 1062, sy, 12, 10, '#f43f5e');
      }
      hRect(ctx, 1062, 208, 2, 170, '#831843');
      hRect(ctx, 1072, 208, 2, 170, '#831843');
      // Sculpted satin bow below lollipop
      hEllipseFill(ctx, 1057, 214, 9, 6, '#881337');
      hEllipseFill(ctx, 1057, 214, 7, 4, '#fb7185');
      hEllipseFill(ctx, 1079, 214, 9, 6, '#881337');
      hEllipseFill(ctx, 1079, 214, 7, 4, '#fb7185');
      hEllipseFill(ctx, 1068, 214, 5, 5, '#f43f5e');

      // Giant Crisp Pixel Swirl Lollipop Head!
      hEllipseFill(ctx, 1068, 172, 40, 40, '#831843');
      hEllipseFill(ctx, 1068, 172, 36, 36, lampOn ? '#f472b6' : '#cbd5e1');
      hEllipseRing(ctx, 1068, 172, 27, 27, 6, lampOn ? '#fef08a' : '#f1f5f9');
      hEllipseRing(ctx, 1068, 172, 16, 16, 5, lampOn ? '#38bdf8' : '#e2e8f0');
      hEllipseFill(ctx, 1068, 172, 7, 7, lampOn ? '#ffffff' : '#cbd5e1');
      hRect(ctx, 1046, 148, 14, 5, '#ffffff', 0.78);
      hRect(ctx, 1042, 154, 6, 8, '#ffffff', 0.65);
      return;
    }

    if (style === 'space') {
      // Anti-Gravity Levitating Plasma Moon Orb Lamp on Tapered Emitter Pedestal!
      const bob = Math.round(Math.sin(timeMs / 450) * 8);
      if (lampOn) {
        hEllipseFill(ctx, 1068, 172 + bob, 88, 88, '#22d3ee', 0.14 * glowScale);
        hEllipseFill(ctx, 1068, 172 + bob, 56, 56, '#a5f3fc', 0.14 * glowScale);
      }
      hEllipseFill(ctx, 1068, 403, 32, 6, 'rgba(2, 6, 23, 0.36)');
      hTrapezoid(ctx, 1068, 366, 38, 62, 36, '#334155', '#020617', 2);
      hTrapezoid(ctx, 1068, 354, 48, 36, 14, '#475569', '#020617', 2);
      hRect(ctx, 1048, 357, 40, 5, lampOn ? '#22d3ee' : '#475569');
      // Pulsing magnetic levitation rings
      const rOff = Math.floor((timeMs / 18) % 60);
      hEllipseRing(ctx, 1068, 336 - rOff, 18, 4, 2, '#22d3ee', lampOn ? 0.65 : 0.2);
      hEllipseRing(ctx, 1068, 276 - ((rOff + 30) % 60), 22, 5, 2, '#a855f7', lampOn ? 0.55 : 0.15);

      // Hovering Luminous Moon / Plasma Orb!
      hEllipseFill(ctx, 1068, 172 + bob, 30, 30, '#0c4a6e');
      hEllipseFill(ctx, 1068, 172 + bob, 27, 27, lampOn ? '#38bdf8' : '#64748b');
      if (lampOn) {
        hEllipseFill(ctx, 1064, 168 + bob, 16, 16, '#bae6fd');
        hEllipseFill(ctx, 1060, 163 + bob, 8, 7, '#ffffff');
      }
      hEllipseRing(ctx, 1068, 172 + bob, 36, 10, 3, lampOn ? '#67e8f9' : '#475569', 0.75);
      return;
    }

    if (style === 'magic') {
      // Ornate Scrolled Wrought-Gold 3-Branch Wizard Candelabra with Waisted Pedestal!
      if (lampOn) {
        hEllipseFill(ctx, 1068, 166, 88, 84, '#fde047', 0.13 * glowScale);
        hEllipseFill(ctx, 1068, 166, 56, 52, '#c084fc', 0.12 * glowScale);
      }
      hEllipseFill(ctx, 1068, 403, 28, 6, 'rgba(9, 4, 18, 0.36)');
      // Stepped chalice pedestal base + turned waisted stem
      hTrapezoid(ctx, 1068, 386, 30, 52, 16, '#ca8a04', '#451a03', 2);
      hTrapezoid(ctx, 1068, 372, 16, 30, 16, '#eab308', '#451a03', 2);
      hTurnedPost(ctx, 1068, 198, 376, 10, '#eab308', '#451a03', '#fde047');
      hEllipseFill(ctx, 1068, 294, 9, 6, '#ca8a04');
      // Gracefully curved U-scrolled wrought-gold branches (ZERO flat crossbar!)
      for (let dx = -30; dx <= 30; dx += 2) {
        const lift = Math.round((dx * dx) / 62);
        const by = 216 - lift;
        hRect(ctx, 1068 + dx - 2, by, 5, 6, '#451a03');
        hRect(ctx, 1068 + dx - 1, by + 1, 3, 4, '#eab308');
      }
      // 3 Curved Drip-Bobeche Cups + Melted-Wax Tapers + Arcane Flames!
      for (const [cx, cy] of [
        [1038, 196],
        [1068, 190],
        [1098, 196],
      ]) {
        hTrapezoid(ctx, cx, cy, 18, 10, 6, '#eab308', '#451a03', 1);
        hBevel(ctx, cx - 5, cy - 30, 10, 30, '#fef3c7', '#78350f', 2);
        hRect(ctx, cx - 2, cy - 26, 3, 18, '#ffffff');
        if (lampOn) {
          const fl = Math.round(Math.sin(timeMs / 120 + cx) * 4);
          hArchFill(ctx, cx - 4, cy - 50 - fl, 8, 20 + fl, 7, '#a855f7');
          hArchFill(ctx, cx - 2, cy - 44 - Math.floor(fl / 2), 4, 14, 4, '#fde047');
          hRect(ctx, cx - 1, cy - 38, 2, 6, '#ffffff');
        }
      }
      return;
    }

    if (style === 'sakura') {
      // Gently Bowed Cedar Arch Stand Suspending an Elliptical Ribbed Sakura Paper Lantern (Chochin)!
      const sway = Math.round(Math.sin(timeMs / 850) * 3);
      if (lampOn) {
        hEllipseFill(ctx, 1060 + sway, 188, 88, 88, '#fed7aa', 0.14 * glowScale);
        hEllipseFill(ctx, 1060 + sway, 188, 56, 56, '#fbcfe8', 0.12 * glowScale);
      }
      hEllipseFill(ctx, 1068, 403, 30, 6, 'rgba(33, 17, 9, 0.28)');
      hTrapezoid(ctx, 1068, 386, 40, 56, 16, '#5c3520', '#211109', 2);
      // Bowed curved cedar pole with arched overhanging arm!
      hBevel(ctx, 1084, 144, 10, 244, '#5c3520', '#211109', 2);
      hLine(ctx, 1088, 148, 1076, 132, '#5c3520', 8);
      hLine(ctx, 1076, 132, 1054, 134, '#5c3520', 7);
      hRect(ctx, 1058 + sway, 138, 4, 14, '#facc15');

      // Plump Elliptical Ribbed Washi Paper Lantern Body (ZERO boxy rectangle!)
      hBevel(ctx, 1048 + sway, 148, 24, 8, '#1c1917', '#09090b', 1);
      hEllipseFill(ctx, 1060 + sway, 186, 27, 34, '#7c2d12');
      hEllipseFill(ctx, 1060 + sway, 186, 24, 31, lampOn ? '#ffedd5' : '#d6d3d1');
      if (lampOn) {
        hEllipseFill(ctx, 1060 + sway, 186, 17, 23, '#fef08a');
        hEllipseFill(ctx, 1060 + sway, 185, 10, 14, '#fefce8');
      }
      // Curved bamboo horizontal ribs following elliptical width
      for (const [ry, hw] of [
        [168, 19],
        [180, 23],
        [192, 23],
        [204, 19],
      ]) {
        hRect(ctx, 1060 + sway - hw, ry, hw * 2, 2, lampOn ? '#d97706' : '#78716c');
      }
      hEllipseFill(ctx, 1060 + sway, 186, 8, 6, '#f472b6');
      hRect(ctx, 1058 + sway, 184, 4, 4, '#fff1f2');
      hBevel(ctx, 1048 + sway, 217, 24, 8, '#1c1917', '#09090b', 1);
      hRect(ctx, 1058 + sway, 225, 4, 10, '#facc15');
      hTrapezoid(ctx, 1060 + sway, 235, 5, 11, 16, '#e11d48', '#881337', 1);
      return;
    }

    if (style === 'cyber') {
      // Faceted Levitating Holo-Diamond Prism on Tapered RGB Neon Tower!
      const bob = Math.round(Math.sin(timeMs / 420) * 5);
      const topNeon = ['#00f5ff', '#ff2a85', '#a855f7'][Math.floor(timeMs / 600) % 3];
      if (lampOn) {
        hEllipseFill(ctx, 1068, 174 + bob, 88, 88, topNeon, 0.14 * glowScale);
        hEllipseFill(ctx, 1068, 174 + bob, 50, 50, '#ffffff', 0.08 * glowScale);
      }
      hEllipseFill(ctx, 1068, 403, 32, 6, 'rgba(0, 245, 255, 0.24)');
      hTrapezoid(ctx, 1068, 376, 40, 62, 26, '#111827', '#020617', 2);
      hRect(ctx, 1046, 384, 44, 4, lampOn ? '#00f5ff' : '#334155');
      // Tapered aluminum spine + twin vertical neon tubes
      hTrapezoid(ctx, 1068, 214, 10, 16, 164, '#1e293b', '#020617', 2);
      hRect(ctx, 1054, 220, 6, 154, lampOn ? '#00f5ff' : '#334155');
      hRect(ctx, 1076, 220, 6, 154, lampOn ? '#ff2a85' : '#334155');
      if (lampOn) {
        const pulseY = 366 - Math.floor((timeMs / 18) % 140);
        hRect(ctx, 1054, pulseY, 6, 16, '#ffffff');
        hRect(ctx, 1076, 366 - ((pulseY - 220 + 70) % 140), 6, 16, '#ffffff');
      }
      // Faceted Octagonal Diamond Holo-Prism Top (ZERO square box!)
      hTrapezoid(ctx, 1068, 140 + bob, 16, 58, 32, '#0f172a', lampOn ? topNeon : '#475569', 3);
      hTrapezoid(ctx, 1068, 172 + bob, 58, 16, 32, '#0f172a', lampOn ? topNeon : '#475569', 3);
      if (lampOn) {
        hTrapezoid(ctx, 1068, 152 + bob, 10, 32, 20, topNeon, '#ffffff', 1);
        hTrapezoid(ctx, 1068, 172 + bob, 32, 10, 20, topNeon, '#ffffff', 1);
        hEllipseFill(ctx, 1068, 172 + bob, 7, 7, '#ffffff');
      }
      return;
    }

    // --- DEFAULT ('stardew'): TAPERED PLEATED BELL-SHADE LAMP WITH SCALLOPED FRINGE & TURNED WALNUT PEDESTAL ---
    if (lampOn) {
      for (let step = 0; step < 24; step++) {
        const y0 = 204 + step * 9;
        const halfW = 28 + step * 2.5;
        const a = (0.16 - step * 0.0055) * glowScale;
        if (a > 0.01) {
          hRect(ctx, 1068 - halfW, y0, halfW * 2, 9, '#fde047', a);
        }
      }
      hEllipseFill(ctx, 1068, 412, 68, 22, '#fef08a', 0.14 * glowScale);
    }
    hEllipseFill(ctx, 1068, 403, 30, 6, 'rgba(20, 10, 5, 0.28)');
    // Stepped beveled turned-walnut base + waisted turned pedestal pole with mid-swell!
    hTrapezoid(ctx, 1068, 386, 36, 54, 16, '#5c341d', '#1c1008', 2);
    hTrapezoid(ctx, 1068, 374, 20, 36, 14, '#78350f', '#1c1008', 2);
    hTurnedPost(ctx, 1068, 204, 376, 11, '#78350f', '#1c1008', '#eab308');
    // Decorative turned mid-bobbin swell & brass pull-chain
    hEllipseFill(ctx, 1068, 294, 9, 6, '#5c341d');
    hEllipseFill(ctx, 1068, 294, 7, 4, '#a16207');
    hRect(ctx, 1080, 204, 2, 22, '#eab308');
    hEllipseFill(ctx, 1081, 227, 3, 3, '#fde047');

    // Warm inner rim glow peeking under tapered bell shade
    if (lampOn) {
      hEllipseFill(ctx, 1068, 204, 31, 6, '#fef9c3');
    }
    // Tapered Curved Pleated Fabric Bell Lampshade (narrow crown -> wide flared hem!)
    hTrapezoid(ctx, 1068, 148, 36, 72, 56, lampOn ? '#fbbf24' : '#9ca3af', '#451a03', 3);
    if (lampOn) {
      hTrapezoid(ctx, 1068, 156, 24, 52, 42, '#fef08a', '#fbbf24', 1);
      hTrapezoid(ctx, 1068, 164, 14, 32, 28, '#fef9c3', '#fef08a', 1);
    }
    // Angled fabric pleats radiating cleanly from narrow top to wide bottom
    for (const [tx, bx] of [
      [1058, 1044],
      [1064, 1058],
      [1072, 1078],
      [1078, 1092],
    ]) {
      hLine(ctx, tx, 152, bx, 198, lampOn ? '#d97706' : '#6b7280', 1);
    }
    // Scalloped golden fringe trim along bottom edge of shade + brass finial top!
    for (let sx = 1034; sx <= 1096; sx += 8) {
      hArchFill(ctx, sx, 200, 7, 6, 3, '#eab308');
      hRect(ctx, sx + 2, 204, 3, 2, '#fef08a');
    }
    hEllipseFill(ctx, 1068, 145, 5, 4, '#451a03');
    hEllipseFill(ctx, 1068, 145, 3, 3, '#eab308');
  });
}

// =========================================================================
// 8. BED — Sculpted 1280x720 Multi-Layered Organic Beds for All 6 Themes (ZERO Boxy Rectangles!)
// =========================================================================
export function drawThemedBed(
  ctx: CanvasRenderingContext2D,
  style: FurnitureStyleId,
  timeMs: number,
  onDrawSleeper?: (ctx: CanvasRenderingContext2D) => void
) {
  const drawSleeperUnderQuilt = (hiResOffsetY = 0) => {
    if (!onDrawSleeper) return;
    ctx.save();
    try {
      ctx.scale(2, 2);
      if (hiResOffsetY !== 0) ctx.translate(0, hiResOffsetY * 0.5);
      ctx.imageSmoothingEnabled = false;
      onDrawSleeper(ctx);
    } finally {
      ctx.restore();
    }
  };
  withHiRes(ctx, () => {
    const bedBaseImg = getModularImage('furniture', `furn_${style}_bed_base`);
    const bedQuiltImg = getModularImage('furniture', `furn_${style}_bed_quilt`);
    if (bedBaseImg && bedQuiltImg) {
      hBedsideWovenRug(ctx, style, timeMs);
      hEllipseFill(ctx, 1180, 528, 86, 11, 'rgba(12, 8, 18, 0.24)');
      // Shared 256×256 canvas registration keeps bed_quilt pixel-aligned over bed_base while tucking sleeper underneath!
      const bedRectX = 1044;
      const bedRectY = 266;
      const bedRectW = 272;
      const bedRectH = 272;
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(bedBaseImg, bedRectX, bedRectY, bedRectW, bedRectH);
      } finally {
        ctx.restore();
      }
      drawSleeperUnderQuilt(8);
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(bedQuiltImg, bedRectX, bedRectY, bedRectW, bedRectH);
      } finally {
        ctx.restore();
      }
      return;
    }
    if (style === 'candy') {
      // --- CANDY: SCALLOPED TWIN-ARCH MACARON & CREAM-WAFER BED ---
      // 1. Wall cast shadow + scalloped lace-fringed pastel bedside mat + stepped floor shadow
      hArchFill(ctx, 1106, 276, 154, 102, 26, 'rgba(131, 24, 67, 0.14)');
      hBedsideWovenRug(ctx, 'candy', timeMs);
      hEllipseFill(ctx, 1180, 528, 86, 11, 'rgba(92, 46, 20, 0.24)');

      // 2. Scalloped twin-arch pink macaron & cream-wafer headboard + pearl piping + candy-pearl posts!
      hArchBevel(ctx, 1106, 278, 78, 96, 32, '#e6a16d', '#6b3416', 3);
      hArchBevel(ctx, 1176, 278, 78, 96, 32, '#e6a16d', '#6b3416', 3);
      // Recessed biscuit wafer ribs inside twin arches
      hArchBevel(ctx, 1114, 288, 62, 74, 24, '#d98a54', '#8c4c2a', 2);
      hArchBevel(ctx, 1184, 288, 62, 74, 24, '#d98a54', '#8c4c2a', 2);
      for (const archX of [1124, 1194]) {
        for (let wy = 304; wy <= 340; wy += 12) {
          hRect(ctx, archX, wy, 42, 3, '#b86f3c');
          hRect(ctx, archX, wy + 3, 42, 1, '#f3b778');
        }
      }
      // Glossy dripping strawberry glaze hugging the twin-arch crest + sugar-pearl beads!
      hArchFill(ctx, 1110, 280, 70, 26, 24, '#f472b6');
      hArchFill(ctx, 1180, 280, 70, 26, 24, '#f472b6');
      for (let gx = 1116; gx <= 1236; gx += 16) {
        const drop = 8 + Math.floor(hash2d(gx, 9) * 10);
        hRect(ctx, gx, 298, 11, drop, '#f472b6');
        hRect(ctx, gx + 2, 298 + drop, 7, 3, '#db2777');
        hRect(ctx, gx + 2, 296, 3, Math.max(3, drop - 4), '#fbcfe8');
      }
      // Sculpted cream-icing heart medallions centered inside each twin arch!
      for (const mx of [1145, 1215]) {
        hEllipseFill(ctx, mx, 314, 10, 8, '#fff1f2');
        hRect(ctx, mx - 5, 311, 4, 4, '#f43f5e');
        hRect(ctx, mx + 1, 311, 4, 4, '#f43f5e');
        hRect(ctx, mx - 3, 314, 6, 3, '#f43f5e');
        hPx(ctx, mx - 1, 317, '#f43f5e');
        hPx(ctx, mx - 4, 312, '#fecdd3');
      }
      // Candy-pearl turned wafer posts on both sides with sugar-star finials
      hTurnedPost(ctx, 1105, 274, 376, 12, '#f9a8d4', '#831843', '#ffffff');
      hTurnedPost(ctx, 1255, 274, 376, 12, '#f9a8d4', '#831843', '#ffffff');
      hSparkle(ctx, 1105, 278, 3, '#fde047', '#ffffff', 0.85);
      hSparkle(ctx, 1255, 278, 3, '#fde047', '#ffffff', 0.85);
      // Glossy Red Maraschino Cherry + cream ribbon rosette nestled in the valley between the twin arches!
      hEllipseFill(ctx, 1180, 292, 16, 7, '#ffffff');
      hEllipseFill(ctx, 1180, 284, 14, 13, '#4c0519');
      hEllipseFill(ctx, 1180, 284, 12, 11, '#e11d48');
      hRect(ctx, 1173, 278, 5, 4, '#fecdd3');
      hPx(ctx, 1174, 278, '#ffffff');
      hLine(ctx, 1180, 272, 1188, 258, '#16a34a', 3);
      hEllipseFill(ctx, 1192, 261, 6, 3, '#22c55e');

      // 3. Cream fitted sheet base + plump marshmallow pillows + mint macaron accent pillow + bunny plushie!
      hRoundBox(ctx, 1108, 336, 144, 48, '#fff7fa', '#f9a8d4');
      hPlumpPillow(ctx, 1118, 332, 60, 34, '#ffffff', '#db2777', '#fbcfe8');
      hPlumpPillow(ctx, 1182, 332, 60, 34, '#fff1f2', '#db2777', '#f9a8d4');
      // Cute mint-macaron accent throw cushion layered in front center!
      hPlumpPillow(ctx, 1158, 348, 44, 24, '#6ee7b7', '#065f46', '#10b981');
      hRect(ctx, 1166, 359, 28, 3, '#ffffff', 0.8);
      hTinyPlushie(ctx, 1114, 344, 'candy');

      // 3B. Sleeper upper body & head resting on pillow (tucked UNDER the quilt!)
      drawSleeperUnderQuilt();

      // 4. Organic Multi-Layered Strawberry-Cream Duvet + Scalloped Whipped Cream Collar + Buttercream Throw Runner!
      hOrganicQuilt(ctx, 1106, 368, 148, 134, {
        quiltBase: '#fb7185',
        quiltOutline: '#881337',
        collarCol: '#ffffff',
        collarTrim: '#fbcfe8',
        runnerCol: '#fef08a',
        runnerAccent: '#38bdf8',
        runnerFringeCol: '#fbcfe8',
        leftOverhang: 9,
        wavyScallop: true,
        onPattern: (qx, qy, qw, qh) => {
          // Quilted strawberry-cream diamond stitches & colorful sugar sprinkles
          const sprCols = ['#fde047', '#38bdf8', '#4ade80', '#ffffff', '#c084fc'];
          for (let y0 = qy + 8; y0 < qy + qh - 36; y0 += 20) {
            for (let x0 = qx + 12; x0 < qx + qw - 14; x0 += 28) {
              const idx = Math.floor((x0 + y0) / 17) % sprCols.length;
              hRect(ctx, x0, y0, 7, 3, sprCols[idx]);
              hRect(ctx, x0 + 1, y0, 3, 1, '#ffffff');
              hPx(ctx, x0 + 14, y0 + 10, '#fecdd3');
            }
          }
        },
      });

      // 5. Rounded Pastel Pastry Footboard & Plump Caramel-Biscuit Bun Feet!
      hArchBevel(ctx, 1098, 494, 164, 24, 10, '#ffffff', '#881337', 3);
      for (let fx = 1112; fx <= 1242; fx += 24) {
        hRect(ctx, fx, 498, 11, 16, '#f43f5e');
        hRect(ctx, fx + 2, 498, 3, 16, '#fda4af');
      }
      hEllipseFill(ctx, 1112, 524, 11, 7, '#6b3416');
      hEllipseFill(ctx, 1112, 523, 9, 5, '#e5a365');
      hEllipseFill(ctx, 1248, 524, 11, 7, '#6b3416');
      hEllipseFill(ctx, 1248, 523, 9, 5, '#e5a365');
      // 6. Carved Candy Bedside Nightstand with mini gumdrop lamp & strawberry milk mug!
      hBedsideNightstand(ctx, 'candy', timeMs);
      return;
    }

    if (style === 'space') {
      // --- SPACE: CURVED BEVELED CRYO-SLEEP CAPSULE POD (ZERO BLOCKY RECTANGLES!) ---
      const bob = Math.round(Math.sin(timeMs / 550) * 4);
      // 1. Illuminated starship dock mat + anti-grav thruster underglow on floor + wall shadow
      hBedsideWovenRug(ctx, 'space', timeMs);
      hEllipseFill(ctx, 1180, 528, 92, 16, '#06b6d4', 0.24);
      hEllipseFill(ctx, 1180, 528, 62, 10, '#a5f3fc', 0.26);
      hEllipseFill(ctx, 1180, 528, 34, 6, '#c084fc', 0.2);
      hArchFill(ctx, 1102, 286 + bob, 160, 112, 40, 'rgba(2, 6, 23, 0.28)');

      // 2. Sculpted arched titanium cryo-capsule shell + angled side bolster wings!
      hArchBevel(ctx, 1102, 286 + bob, 156, 214, 46, '#334155', '#020617', 3);
      // Sculpted alloy apex telemetry crest & illuminated star-compass medallion
      hTrapezoid(ctx, 1180, 274 + bob, 44, 68, 16, '#475569', '#020617', 2);
      hEllipseFill(ctx, 1180, 282 + bob, 9, 6, '#0c4a6e');
      hSparkle(ctx, 1180, 282 + bob, 5, '#22d3ee', '#ffffff', 0.95);
      // Angled titanium side bolster fins flanking the pod
      hTrapezoid(ctx, 1100, 356 + bob, 12, 18, 124, '#475569', '#020617', 2);
      hTrapezoid(ctx, 1260, 356 + bob, 12, 18, 124, '#475569', '#020617', 2);
      hRect(ctx, 1098, 372 + bob, 4, 86, '#22d3ee');
      hRect(ctx, 1258, 372 + bob, 4, 86, '#c084fc');

      // Recessed arched cryo chamber & glowing cyan status arc
      hArchBevel(ctx, 1114, 298 + bob, 132, 194, 38, '#0f172a', '#06b6d4', 2);
      // Telemetry arch status dots along upper headrest curve
      for (let i = 0; i < 5; i++) {
        const ang = Math.PI + ((i + 1) / 6) * Math.PI;
        const dx = Math.round(1180 + Math.cos(ang) * 52);
        const dy = Math.round(332 + bob + Math.sin(ang) * 26);
        const active = Math.floor(timeMs / 350 + i) % 3 === 0;
        hRect(ctx, dx - 2, dy - 1, 5, 3, active ? '#ffffff' : '#22d3ee');
      }

      // 3. Plump contoured ice-blue ergonomic cryo-pillow + mini star bolster + astronaut plushie!
      hPlumpPillow(ctx, 1124, 328 + bob, 112, 34, '#e0f2fe', '#0284c7', '#7dd3fc');
      hRect(ctx, 1144, 341 + bob, 72, 3, '#38bdf8', 0.75);
      hPlumpPillow(ctx, 1152, 348 + bob, 42, 20, '#38bdf8', '#0c4a6e', '#0284c7');
      hTinyPlushie(ctx, 1214, 336 + bob, 'space');

      // 3B. Sleeper upper body & head hovering gently with the cryo pod (tucked UNDER the thermal blanket!)
      drawSleeperUnderQuilt(bob);

      // 4. Organic Layered Quilted Thermal Sleep-Blanket + Deep-Indigo Cryo Runner!
      hOrganicQuilt(ctx, 1116, 368 + bob, 128, 120, {
        quiltBase: '#0891b2',
        quiltOutline: '#0c4a6e',
        collarCol: '#e0f2fe',
        collarTrim: '#22d3ee',
        runnerCol: '#1e1b4b',
        runnerAccent: '#38bdf8',
        runnerFringeCol: '#67e8f9',
        leftOverhang: 4,
        onPattern: (qx, qy, qw, qh) => {
          // Quilted hexagonal thermal insulation lines
          for (let sy = qy + 10; sy < qy + qh - 32; sy += 20) {
            hRect(ctx, qx + 6, sy, qw - 12, 2, '#22d3ee', 0.45);
            for (let sx = qx + 14; sx < qx + qw - 14; sx += 24) {
              hRect(ctx, sx, sy - 6, 2, 12, '#67e8f9', 0.35);
            }
          }
        },
      });

      // 5. Curved tinted-glass canopy rim highlight + curved lower thruster pod!
      hArchFill(ctx, 1116, 300 + bob, 128, 34, 36, '#67e8f9', 0.12);
      hGlassGlare(ctx, 1116, 302 + bob, 128, 184, 0.13);
      hTrapezoid(ctx, 1180, 492 + bob, 152, 122, 18, '#334155', '#020617', 2);
      hRect(ctx, 1136, 498 + bob, 88, 5, '#06b6d4');
      hRect(ctx, 1152, 499 + bob, 56, 2, '#cffafe');
      // Twin under-pod anti-grav thruster emitters
      hTrapezoid(ctx, 1136, 510 + bob, 28, 20, 8, '#22d3ee', '#0c4a6e', 1);
      hTrapezoid(ctx, 1224, 510 + bob, 28, 20, 8, '#22d3ee', '#0c4a6e', 1);
      // 6. Titanium Cryo Bedside Nightstand with levitating holo-orb lamp & star-tea tumbler!
      hBedsideNightstand(ctx, 'space', timeMs);
      return;
    }

    if (style === 'magic') {
      // --- MAGIC: GOTHIC CARVED FOUR-POSTER VELVET CANOPY BED WITH DRAPED CURTAINS ---
      // 1. Floor & wall depth + fringed mystical velvet bedside rug
      hBedsideWovenRug(ctx, 'magic', timeMs);
      hEllipseFill(ctx, 1180, 528, 88, 12, 'rgba(9, 4, 18, 0.36)');
      hRect(ctx, 1106, 240, 154, 140, 'rgba(9, 4, 18, 0.25)');

      // 2. Starry velvet interior backdrop + Gothic Pointed-Arch Crescent-Moon Headboard!
      hRect(ctx, 1108, 252, 144, 116, '#1e1038');
      // Twinkling interior canopy stars
      for (const [sx, sy] of [
        [1136, 274],
        [1180, 266],
        [1224, 278],
        [1156, 290],
        [1206, 288],
      ]) {
        const tw = 0.55 + 0.45 * Math.sin(timeMs / 420 + sx);
        hSparkle(ctx, sx, sy, 3, '#facc15', '#ffffff', tw);
      }
      // Sculpted Gothic pointed-arch carved dark-oak headboard!
      hArchBevel(ctx, 1110, 286, 140, 88, 32, '#3b2454', '#0d0717', 3);
      hTrapezoid(ctx, 1180, 268, 8, 56, 24, '#3b2454', '#0d0717', 2); // Gothic pointed apex
      hArchBevel(ctx, 1122, 298, 116, 68, 24, '#2e1a47', '#eab308', 2);
      // Glowing golden crescent moon & star carved into gilded filigree headboard medallion
      hEllipseRing(ctx, 1180, 316, 17, 14, 2, '#eab308', 0.85);
      hEllipseFill(ctx, 1178, 316, 11, 11, '#facc15');
      hEllipseFill(ctx, 1183, 314, 9, 9, '#2e1a47');
      hSparkle(ctx, 1186, 313, 4, '#fde047', '#ffffff');
      hEllipseFill(ctx, 1152, 316, 4, 4, '#a855f7');
      hPx(ctx, 1151, 315, '#f5d0fe');
      hEllipseFill(ctx, 1208, 316, 4, 4, '#a855f7');
      hPx(ctx, 1207, 315, '#f5d0fe');

      // 3. Slender twisted dark-oak canopy posts with golden spiral inlay & twinkling spire finials!
      for (const px of [1102, 1258]) {
        hTurnedPost(ctx, px, 218, 520, 12, '#3b2454', '#0d0717', '#eab308');
        hSparkle(ctx, px, 218, 4, '#fde047', '#ffffff', 0.85);
        // Golden spiral twist inlays along tall post
        for (let ty = 252; ty < 494; ty += 18) {
          hRect(ctx, px - 3, ty, 6, 3, '#facc15', 0.78);
        }
      }

      // 4. Curved scalloped velvet canopy crown & hanging gold tassels!
      hArchBevel(ctx, 1092, 224, 176, 32, 12, '#581c87', '#0d0717', 3);
      hRect(ctx, 1098, 246, 164, 6, '#facc15');
      for (let tx = 1102; tx < 1258; tx += 14) {
        hArchFill(ctx, tx, 250, 12, 9, 4, '#6b21a8');
        hRect(ctx, tx + 4, 256, 4, 5, '#fde047');
      }

      // 5. Softly draped parted purple velvet canopy curtains tied with golden tassels!
      hCinchedCurtain(ctx, 1104, 254, 34, 134, 328, true, '#6b21a8', '#2e1065', '#facc15');
      hCinchedCurtain(ctx, 1222, 254, 34, 134, 328, false, '#6b21a8', '#2e1065', '#facc15');

      // 6. Plump lavender silk pillows + golden velvet accent pillow + wizard-cat plushie!
      hPlumpPillow(ctx, 1124, 332, 56, 32, '#f5d0fe', '#6b21a8', '#e879f9');
      hPlumpPillow(ctx, 1180, 332, 56, 32, '#fae8ff', '#6b21a8', '#d946ef');
      hPlumpPillow(ctx, 1158, 348, 44, 22, '#7c3aed', '#2e1065', '#4c1d95');
      hSparkle(ctx, 1180, 358, 4, '#facc15', '#ffffff');
      hTinyPlushie(ctx, 1126, 344, 'magic');

      // 6B. Sleeper upper body & head resting on silk pillows (tucked UNDER the velvet quilt!)
      drawSleeperUnderQuilt();

      // 7. Organic Multi-Layered Royal Amethyst Star-Embroidered Quilt + Gold-Brocade Throw Runner!
      hOrganicQuilt(ctx, 1108, 368, 144, 134, {
        quiltBase: '#4c1d95',
        quiltOutline: '#0d0717',
        collarCol: '#fef3c7',
        collarTrim: '#eab308',
        runnerCol: '#312e81',
        runnerAccent: '#facc15',
        runnerFringeCol: '#fde047',
        leftOverhang: 8,
        onPattern: (qx, qy) => {
          hSparkle(ctx, qx + 38, qy + 22, 7, '#facc15', '#ffffff');
          hSparkle(ctx, qx + 96, qy + 38, 6, '#fde047', '#ffffff');
          hSparkle(ctx, qx + 56, qy + 52, 5, '#facc15', '#ffffff');
          hEllipseFill(ctx, qx + 94, qy + 16, 7, 7, '#facc15');
          hEllipseFill(ctx, qx + 98, qy + 14, 5, 5, '#4c1d95');
        },
      });

      // 8. Carved Gothic Arched Footboard & Turned Dark-Oak Feet!
      hArchBevel(ctx, 1096, 494, 168, 24, 8, '#3b2454', '#0d0717', 3);
      hRect(ctx, 1112, 504, 136, 4, '#eab308');
      hSparkle(ctx, 1180, 506, 4, '#fef08a', '#ffffff');
      hCarvedFoot(ctx, 1108, 518, 14, 10, '#3b2454', '#0d0717');
      hCarvedFoot(ctx, 1252, 518, 14, 10, '#3b2454', '#0d0717');
      // 9. Carved Gothic Bedside Nightstand with glowing crystal lamp & dream-potion vial!
      hBedsideNightstand(ctx, 'magic', timeMs);
      return;
    }

    if (style === 'sakura') {
      // --- SAKURA: LOW STEPPED HINOKI CEDAR JAPANESE FUTON DAIS + GLOWING BEDSIDE ANDON LAMP ---
      // 1. Woven silk-fringed tatami bedside mat + soft floor shadow + scattered sakura petals
      hBedsideWovenRug(ctx, 'sakura', timeMs);
      hEllipseFill(ctx, 1180, 528, 92, 12, 'rgba(42, 18, 12, 0.24)');
      hRect(ctx, 1084, 492, 7, 4, '#f9a8d4');
      hRect(ctx, 1076, 456, 6, 3, '#fbcfe8');
      hArchFill(ctx, 1102, 274, 160, 74, 16, 'rgba(42, 18, 12, 0.16)');

      // 2. Curved Hinoki Cedar Scroll-Crest Headboard with Gold-Leaf Sakura Painting & Kamon Medallion!
      hArchBevel(ctx, 1100, 274, 160, 66, 18, '#5c3520', '#211109', 3);
      hArchBevel(ctx, 1110, 282, 140, 52, 14, '#fef08a', '#7c4a2d', 2);
      // Carved golden sakura kamon crest medallion at headboard apex
      hEllipseFill(ctx, 1180, 278, 11, 8, '#9f1239');
      hEllipseRing(ctx, 1180, 278, 11, 8, 2, '#facc15');
      hEllipseFill(ctx, 1180, 278, 5, 4, '#fbcfe8');
      hPx(ctx, 1180, 278, '#fde047');
      // Curved wooden upturned scroll tips on left & right of headboard with gold cap finials!
      hRoundBox(ctx, 1094, 276, 14, 12, '#4a2816', '#211109');
      hRect(ctx, 1096, 279, 4, 6, '#eab308');
      hRoundBox(ctx, 1252, 276, 14, 12, '#4a2816', '#211109');
      hRect(ctx, 1260, 279, 4, 6, '#eab308');
      // Sweeping painted sakura branch across gold-leaf headrest
      hLine(ctx, 1118, 314, 1172, 298, '#5c3520', 3);
      hLine(ctx, 1168, 298, 1242, 308, '#5c3520', 3);
      for (const [bx, by] of [
        [1132, 304],
        [1160, 292],
        [1194, 295],
        [1228, 302],
      ]) {
        hEllipseFill(ctx, bx, by, 9, 6, '#f472b6');
        hEllipseFill(ctx, bx - 1, by - 1, 5, 3, '#fff1f2');
      }

      // 3. Low Stepped Hinoki Cedar Platform Dais + Woven Tatami Border!
      hBevel(ctx, 1092, 332, 176, 188, '#6e4026', '#211109', 3);
      hWoodGrain(ctx, 1096, 336, 168, 180, '#4a2816', '#8c5633');
      // Recessed woven rush-straw tatami mat with dark indigo brocade heri border
      hBevel(ctx, 1100, 338, 160, 174, '#b8c88c', '#26382b', 3);
      for (let sy = 344; sy < 508; sy += 5) {
        hRect(ctx, 1104, sy, 152, 1, sy % 10 === 0 ? '#c7d69c' : '#96a86a');
      }

      // 4. Tiny Glowing Bedside *Andon* Paper Lantern perched on left dais corner rail!
      const glowPulse = 0.15 + 0.04 * Math.sin(timeMs / 460);
      hEllipseFill(ctx, 1104, 330, 32, 24, '#fde047', glowPulse);
      hBevel(ctx, 1094, 316, 20, 26, '#fef3c7', '#4a2816', 2);
      hRect(ctx, 1098, 320, 12, 18, '#fef08a');
      hRect(ctx, 1101, 324, 6, 10, '#ffffff');
      hRect(ctx, 1094, 328, 20, 2, '#5c3520');
      hBevel(ctx, 1092, 314, 24, 4, '#4a2816', '#211109', 1);
      hBevel(ctx, 1092, 340, 24, 5, '#4a2816', '#211109', 1);

      // 5. Traditional Plump Buckwheat Makura Pillow + Sakura Cushion + Cute Shiba Plushie!
      hPlumpPillow(ctx, 1134, 336, 94, 28, '#fffbeb', '#78716c', '#e7e5e4');
      // Crimson & gold silk obi ribbon wrapped around center of makura pillow
      hRect(ctx, 1173, 337, 16, 26, '#be123c');
      hRect(ctx, 1177, 343, 8, 12, '#facc15');
      hPlumpPillow(ctx, 1196, 350, 38, 20, '#fbcfe8', '#9f1239', '#f472b6');
      hTinyPlushie(ctx, 1118, 344, 'sakura');

      // 5B. Sleeper upper body & head resting on makura pillow (tucked UNDER the sakura futon!)
      drawSleeperUnderQuilt();

      // 6. Thick Billowy Quilted Sakura-Pink Futon + Layered Folded Crimson Silk Obi Throw!
      hOrganicQuilt(ctx, 1106, 368, 148, 134, {
        quiltBase: '#f472b6',
        quiltOutline: '#831843',
        collarCol: '#fff1f2',
        collarTrim: '#f9a8d4',
        runnerCol: '#be123c',
        runnerAccent: '#facc15',
        runnerFringeCol: '#fde047',
        leftOverhang: 10,
        onPattern: (qx, qy) => {
          for (const [fx, fy] of [
            [qx + 28, qy + 22],
            [qx + 96, qy + 28],
            [qx + 54, qy + 52],
            [qx + 108, qy + 62],
          ]) {
            hEllipseFill(ctx, fx, fy, 9, 6, '#fbcfe8');
            hEllipseFill(ctx, fx - 2, fy - 1, 5, 3, '#fff1f2');
            hRect(ctx, fx - 1, fy - 1, 3, 2, '#fde047');
          }
        },
      });

      // 7. Stepped Hinoki Cedar End-Rail & Low Japanese Bracket Feet!
      hBevel(ctx, 1094, 502, 172, 18, '#4a2816', '#211109', 2);
      hRect(ctx, 1102, 506, 156, 3, '#7c4a2d');
      hCarvedFoot(ctx, 1110, 520, 18, 7, '#3b1e0f', '#1c0e07');
      hCarvedFoot(ctx, 1250, 520, 18, 7, '#3b1e0f', '#1c0e07');
      // 8. Low Hinoki Cedar Tansu Bedside Chest with table lamp & steaming matcha cup!
      hBedsideNightstand(ctx, 'sakura', timeMs);
      return;
    }

    if (style === 'cyber') {
      // --- CYBER: CHAMFERED ANGLED ERGONOMIC NEON POD BED ---
      const uGlow = 0.24 + Math.sin(timeMs / 320) * 0.08;
      // 1. Chamfered hex-weave neon floor pad + pulsing cyan & magenta floor underglow + wall shadow
      hBedsideWovenRug(ctx, 'cyber', timeMs);
      hEllipseFill(ctx, 1180, 526, 94, 15, '#00f5ff', uGlow);
      hEllipseFill(ctx, 1180, 528, 66, 10, '#ff2a85', 0.2);
      hTrapezoid(ctx, 1180, 276, 134, 174, 72, 'rgba(2, 6, 23, 0.35)', 'rgba(2, 6, 23, 0.2)', 1);

      // 2. Chamfered Angled Carbon-Fiber Headrest + Glowing Contoured Neon Strips & Neon-Fox Medallion!
      hTrapezoid(ctx, 1180, 274, 128, 172, 68, '#111827', '#020617', 3);
      // Carbon twill micro-weave inside headrest
      for (let wy = 282; wy < 332; wy += 8) {
        for (let wx = 1126; wx < 1232; wx += 14) {
          hRect(ctx, wx + ((wy / 8) % 2) * 5, wy, 6, 2, '#1e293b');
        }
      }
      // Illuminated cyber-diamond crest medallion at headrest crown
      hTrapezoid(ctx, 1180, 278, 12, 28, 8, '#1e293b', '#00f5ff', 1);
      hTrapezoid(ctx, 1180, 286, 28, 12, 8, '#1e293b', '#ff2a85', 1);
      hRect(ctx, 1177, 284, 6, 4, '#ffffff');
      // Glowing contoured neon edge strips hugging angled wings!
      hLine(ctx, 1116, 276, 1098, 338, '#00f5ff', 3);
      hLine(ctx, 1244, 276, 1262, 338, '#ff2a85', 3);
      hRect(ctx, 1118, 275, 124, 3, '#a855f7');
      // Scanning cyber visor HUD bar
      hBevel(ctx, 1122, 298, 116, 12, '#020617', '#334155', 1);
      const visX = 1126 + Math.round(((Math.sin(timeMs / 450) + 1) / 2) * 72);
      hRect(ctx, visX, 300, 36, 8, '#00f5ff');
      hRect(ctx, visX + 10, 302, 16, 4, '#ffffff');

      // 3. Angled Ergonomic Side Bolster Wings flanking mattress
      hTrapezoid(ctx, 1100, 344, 14, 20, 154, '#1e293b', '#020617', 2);
      hTrapezoid(ctx, 1260, 344, 14, 20, 154, '#1e293b', '#020617', 2);
      hRect(ctx, 1098, 356, 3, 132, '#00f5ff');
      hRect(ctx, 1259, 356, 3, 132, '#ff2a85');

      // 4. Contoured Ergonomic Memory-Foam Pillows + Magenta Bolster + Cyber-Fox Plushie!
      hPlumpPillow(ctx, 1120, 334, 120, 32, '#0f172a', '#00f5ff', '#1e293b');
      hRect(ctx, 1144, 346, 72, 3, '#38bdf8', 0.85);
      hPlumpPillow(ctx, 1152, 350, 48, 20, '#3b0764', '#ff2a85', '#701a75');
      hTinyPlushie(ctx, 1220, 340, 'cyber');

      // 4B. Sleeper upper body & head resting on memory-foam pillows (tucked UNDER the tech-weave quilt!)
      drawSleeperUnderQuilt();

      // 5. Organic Matte-Obsidian Tech-Weave Quilt + PCB Trace Embroidery + Iridescent Throw!
      hOrganicQuilt(ctx, 1108, 368, 144, 132, {
        quiltBase: '#0f172a',
        quiltOutline: '#020617',
        collarCol: '#1e1b4b',
        collarTrim: '#ff2a85',
        runnerCol: '#4c1d95',
        runnerAccent: '#00f5ff',
        runnerFringeCol: '#ff2a85',
        leftOverhang: 7,
        onPattern: (qx, qy) => {
          // Glowing cyan & magenta PCB trace embroidery
          hRect(ctx, qx + 12, qy + 12, 48, 3, '#00f5ff');
          hRect(ctx, qx + 58, qy + 12, 3, 22, '#00f5ff');
          hRect(ctx, qx + 58, qy + 32, 54, 3, '#00f5ff');
          hRect(ctx, qx + 110, qy + 29, 7, 7, '#a5f3fc');
          hRect(ctx, qx + 20, qy + 46, 40, 3, '#ff2a85');
          hRect(ctx, qx + 58, qy + 46, 3, 16, '#ff2a85');
          hRect(ctx, qx + 16, qy + 43, 7, 7, '#f9a8d4');
        },
      });

      // 6. Chamfered Angled Footboard & Cantilevered Skid Legs!
      hTrapezoid(ctx, 1180, 494, 170, 152, 22, '#111827', '#020617', 3);
      hRect(ctx, 1112, 502, 52, 5, '#00f5ff');
      hRect(ctx, 1196, 502, 52, 5, '#ff2a85');
      hTrapezoid(ctx, 1118, 516, 20, 12, 10, '#334155', '#020617', 2);
      hTrapezoid(ctx, 1242, 516, 20, 12, 10, '#334155', '#020617', 2);
      // 7. Carbon-Fiber Bedside Charging Dock with holo-prism lamp & energy can!
      hBedsideNightstand(ctx, 'cyber', timeMs);
      return;
    }

    // --- DEFAULT ('stardew'): ARCHED CARVED WALNUT COTTAGE/SLEIGH BED WITH LAYERED QUILT & THROW ---
    // 1. Floor & wall depth: hand-loomed bedside woven runner with knotted fringes + wall shadow + contact shadows
    hBedsideWovenRug(ctx, 'stardew', timeMs);
    hEllipseFill(ctx, 1180, 528, 90, 12, 'rgba(28, 16, 8, 0.28)');
    hArchFill(ctx, 1108, 276, 152, 102, 28, 'rgba(28, 16, 8, 0.18)');

    // 2. Sculpted Arched Carved Walnut Headboard + Recessed Woodgrain Panel + Carved Rosette Medallion + Turned Finial Posts!
    hArchBevel(ctx, 1108, 276, 144, 98, 28, '#5c341d', '#1c1008', 3);
    hArchBevel(ctx, 1118, 288, 124, 76, 22, '#8b5a2b', '#3b1e0a', 2);
    hWoodGrain(ctx, 1122, 298, 116, 58, '#5c341d', '#b87d4b');
    // Carved golden-walnut oak-leaf & rosette crest medallion with scroll flourishes at headboard apex
    hEllipseFill(ctx, 1180, 295, 22, 9, '#5c341d');
    hEllipseFill(ctx, 1180, 294, 18, 8, '#a46d3d');
    hEllipseFill(ctx, 1180, 294, 9, 5, '#eab308');
    hRect(ctx, 1178, 292, 4, 3, '#fef08a');
    hLine(ctx, 1154, 296, 1164, 293, '#d4a373', 2);
    hLine(ctx, 1196, 293, 1206, 296, '#d4a373', 2);
    // Turned wooden corner posts with gleaming brass-collared walnut finials
    hTurnedPost(ctx, 1104, 270, 378, 12, '#6b3e22', '#1c1008', '#9a6338');
    hTurnedPost(ctx, 1256, 270, 378, 12, '#6b3e22', '#1c1008', '#9a6338');
    hRect(ctx, 1099, 286, 10, 2, '#eab308');
    hRect(ctx, 1251, 286, 10, 2, '#eab308');

    // 3. Warm cream fitted sheet + TWO plump rounded pillows + terracotta accent pillow + Teddy Bear Plushie!
    hRoundBox(ctx, 1108, 336, 144, 48, '#fefce8', '#cbd5e1');
    hPlumpPillow(ctx, 1118, 332, 60, 34, '#f8fafc', '#64748b', '#cbd5e1');
    hPlumpPillow(ctx, 1182, 332, 60, 34, '#f1f5f9', '#64748b', '#94a3b8');
    // Warm honey-ochre knitted accent throw pillow tucked in front!
    hPlumpPillow(ctx, 1158, 348, 44, 24, '#f59e0b', '#78350f', '#b45309');
    hRect(ctx, 1170, 358, 20, 2, '#fef3c7', 0.8);
    hTinyPlushie(ctx, 1114, 344, 'stardew');

    // 3B. Sleeper upper body & head resting on pillows (tucked UNDER the patchwork quilt!)
    drawSleeperUnderQuilt();

    // 4. Organic Multi-Layered Patchwork Quilt + Wavy Linen Collar + Woven Terracotta Foot Throw Runner!
    hOrganicQuilt(ctx, 1106, 368, 148, 134, {
      quiltBase: '#3b82f6',
      quiltOutline: '#1e3a8a',
      collarCol: '#fefce8',
      collarTrim: '#bfdbfe',
      runnerCol: '#c2410c',
      runnerAccent: '#fef3c7',
      runnerFringeCol: '#fde68a',
      leftOverhang: 9,
      onPattern: (qx, qy) => {
        // Stitched patchwork squares with hand-sewn dashed stitch accents
        for (let px0 = qx + 6; px0 <= qx + 102; px0 += 32) {
          hRect(ctx, px0, qy + 8, 16, 20, '#60a5fa', 0.78);
          hRect(ctx, px0 + 16, qy + 28, 16, 20, '#2563eb', 0.78);
          hRect(ctx, px0, qy + 48, 16, 20, '#60a5fa', 0.78);
          hRect(ctx, px0 + 4, qy + 17, 5, 2, '#dbeafe');
          hRect(ctx, px0 + 20, qy + 37, 5, 2, '#93c5fd');
          hRect(ctx, px0 + 4, qy + 57, 5, 2, '#dbeafe');
        }
      },
    });

    // 5. Gently Arched Carved Walnut Footboard + Turned End Finials & Carved Tapered Legs!
    hArchBevel(ctx, 1100, 492, 160, 26, 9, '#5c341d', '#1c1008', 3);
    hWoodGrain(ctx, 1108, 498, 144, 14, '#3b1e0a', '#8b5a2b');
    hRect(ctx, 1114, 503, 132, 3, '#a46d3d');
    hEllipseFill(ctx, 1102, 494, 7, 7, '#1c1008');
    hEllipseFill(ctx, 1102, 494, 5, 5, '#8b5a2b');
    hEllipseFill(ctx, 1258, 494, 7, 7, '#1c1008');
    hEllipseFill(ctx, 1258, 494, 5, 5, '#8b5a2b');
    hCarvedFoot(ctx, 1108, 517, 14, 11, '#5c341d', '#1c1008');
    hCarvedFoot(ctx, 1252, 517, 14, 11, '#5c341d', '#1c1008');
    // 6. Carved Walnut Bedside Nightstand with warm pleated lamp & steaming cocoa mug!
    hBedsideNightstand(ctx, 'stardew', timeMs);
  });
}
