import { drawNb3Sprite } from './nb3SpriteEngine';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

// ============================================================================
// Koi-Fish-Density Bespoke Death Gag Artist (Gaokao + Zhenjia — 27 Pixel Gags)
// 640×360 logical canvas space rendered crisp at 2× native resolution.
// Crisp #120b1e pixel outlines, integer rectangles/polygons, and concentric
// layered translucent halos only (zero canvas blur filters).
// ============================================================================

const STAGE_W = 640;
const STAGE_H = 360;
const OUTLINE = '#120b1e';

export interface DeathGagContext {
  deathId?: string;
  progress: number; // 0..1 animated over 1.45s
  targetX: number;
  targetY: number;
}

// ============================================================================
// Low-Level Micro-Pixel Primitives & Easing
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInQuad(t: number): number {
  const x = clamp01(t);
  return x * x;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string
): void {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function fillPixelBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  thickness = 2,
  dash?: [number, number]
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const t = Math.max(1, Math.round(thickness));
  if (rw <= 0 || rh <= 0) return;
  ctx.fillStyle = color;
  if (!dash) {
    ctx.fillRect(rx, ry, rw, Math.min(t, rh));
    if (rh > t) {
      ctx.fillRect(rx, ry + rh - t, rw, Math.min(t, rh - t));
    }
    const innerH = rh - t * 2;
    if (innerH > 0) {
      ctx.fillRect(rx, ry + t, Math.min(t, rw), innerH);
      if (rw > t) {
        ctx.fillRect(rx + rw - t, ry + t, Math.min(t, rw - t), innerH);
      }
    }
    return;
  }
  const [dashLen, gapLen] = dash;
  const step = Math.max(2, Math.round(dashLen + gapLen));
  const seg = Math.max(1, Math.round(dashLen));
  for (let px = 0; px < rw; px += step) {
    const sw = Math.min(seg, rw - px);
    ctx.fillRect(rx + px, ry, sw, Math.min(t, rh));
    if (rh > t) ctx.fillRect(rx + px, ry + rh - t, sw, Math.min(t, rh - t));
  }
  for (let py = t; py < rh - t; py += step) {
    const sh = Math.min(seg, rh - t - py);
    ctx.fillRect(rx, ry + py, Math.min(t, rw), sh);
    if (rw > t) ctx.fillRect(rx + rw - t, ry + py, Math.min(t, rw - t), sh);
  }
}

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
  if (highlight && rw >= 3 && rh >= 3) {
    ctx.fillStyle = highlight;
    ctx.fillRect(rx, ry, rw, 1);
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
  layers = 4
): void {
  if (rx <= 0 || ry <= 0 || maxAlpha <= 0) return;
  for (let i = layers; i >= 1; i--) {
    const frac = i / layers;
    const alpha = (maxAlpha / layers) * (1.28 - frac * 0.55);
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

function drawLayeredCone(
  ctx: CanvasRenderingContext2D,
  topX: number,
  topY: number,
  topHalfW: number,
  botX: number,
  botY: number,
  botHalfW: number,
  r: number,
  g: number,
  b: number,
  maxAlpha: number,
  layers = 3
): void {
  for (let i = layers; i >= 1; i--) {
    const frac = i / layers;
    const alpha = (maxAlpha / layers) * (1.2 - frac * 0.45);
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(topX - topHalfW * frac, topY);
    ctx.lineTo(topX + topHalfW * frac, topY);
    ctx.lineTo(botX + botHalfW * frac, botY);
    ctx.lineTo(botX - botHalfW * frac, botY);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPixelTextOutlined(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size = 12,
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
    ctx.fillText(text, rx - 1, ry - 1);
    ctx.fillText(text, rx + 1, ry + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, rx, ry);
  } finally {
    ctx.restore();
  }
}

function drawComicStarburst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  spikes: number,
  fill: string,
  outline = OUTLINE,
  rot = 0
): void {
  if (outerR <= 1) return;
  ctx.save();
  try {
    ctx.beginPath();
    const total = spikes * 2;
    for (let i = 0; i < total; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const ang = rot + (i / total) * Math.PI * 2;
      const px = Math.round(cx + Math.cos(ang) * r);
      const py = Math.round(cy + Math.sin(ang) * r);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = outline;
    ctx.stroke();
  } finally {
    ctx.restore();
  }
}

function drawJaggedBolt(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments: number,
  jitterAmt: number,
  seed: number,
  outerColor: string,
  midColor: string,
  coreColor = '#ffffff'
): void {
  const pts: Array<[number, number]> = [[x1, y1]];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 1; i < segments; i++) {
    const f = i / segments;
    const j = (hash1(seed + i * 29.3) - 0.5) * 2 * jitterAmt;
    pts.push([Math.round(x1 + dx * f + nx * j), Math.round(y1 + dy * f + ny * j)]);
  }
  pts.push([x2, y2]);

  const stroke = (w: number, col: string) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  };
  stroke(10, outerColor);
  stroke(5, midColor);
  stroke(2, coreColor);
}

function drawPixelSpark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
  core = '#ffffff'
): void {
  const s = Math.max(2, Math.round(size));
  rect(ctx, cx - s, cy - 1, s * 2 + 1, 2, color);
  rect(ctx, cx - 1, cy - s, 2, s * 2 + 1, color);
  rect(ctx, cx - 1, cy - 1, 2, 2, core);
}

function drawRubberStampSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  angle: number,
  scale: number,
  bgColor: string,
  borderColor: string,
  textColor: string,
  fontSize = 14
): void {
  if (scale <= 0.05) return;
  ctx.save();
  try {
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    const w = Math.max(92, text.length * (fontSize * 0.92) + 22);
    const h = fontSize + 18;
    outlinedRect(ctx, -w / 2, -h / 2, w, h, bgColor, OUTLINE);
    fillPixelBorder(ctx, -w / 2 + 3, -h / 2 + 3, w - 6, h - 6, borderColor, 2);
    drawPixelTextOutlined(ctx, text, 0, 1, textColor, fontSize, 'center', OUTLINE);
  } finally {
    ctx.restore();
  }
}

function drawPixelSmokePuff(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  base: string,
  light: string
): void {
  const rr = Math.max(4, Math.round(r));
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(Math.round(cx), Math.round(cy), rr + 1, 0, Math.PI * 2);
  ctx.arc(Math.round(cx - rr * 0.65), Math.round(cy + rr * 0.25), rr * 0.72 + 1, 0, Math.PI * 2);
  ctx.arc(Math.round(cx + rr * 0.65), Math.round(cy + rr * 0.2), rr * 0.75 + 1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(Math.round(cx), Math.round(cy), rr, 0, Math.PI * 2);
  ctx.arc(Math.round(cx - rr * 0.65), Math.round(cy + rr * 0.25), rr * 0.72, 0, Math.PI * 2);
  ctx.arc(Math.round(cx + rr * 0.65), Math.round(cy + rr * 0.2), rr * 0.75, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(Math.round(cx - rr * 0.2), Math.round(cy - rr * 0.25), rr * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

function drawPixelHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  fill: string,
  highlight: string
): void {
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  const b = Math.max(2, Math.round(s));
  const spans: Array<[number, number, number]> = [
    [-4, -1, -3], [1, 4, -3],
    [-5, 5, -2],
    [-5, 5, -1],
    [-4, 4, 0],
    [-3, 3, 1],
    [-2, 2, 2],
    [-1, 1, 3],
  ];
  // Crisp outer perimeter frame
  ctx.fillStyle = OUTLINE;
  for (const [x0, x1, row] of spans) {
    ctx.fillRect(rx + x0 * b - 1, ry + row * b - 1, (x1 - x0) * b + 2, b + 2);
  }
  // Fill pass
  ctx.fillStyle = fill;
  for (const [x0, x1, row] of spans) {
    ctx.fillRect(rx + x0 * b, ry + row * b, (x1 - x0) * b, b);
  }
  // Specular glint
  ctx.fillStyle = highlight;
  ctx.fillRect(rx - 3 * b, ry - 2 * b, b * 2, b);
  ctx.fillRect(rx - 4 * b, ry - 1 * b, b, b);
}

// ============================================================================
// PART 1: ALL 13 `gaokao_*` BESPOKE PIXEL DEATH GAGS
// ============================================================================

// 1. gaokao_eavesdrop_zap: Violet pact lightning bursting sideways from ajar bedroom door crack + frizz sparks + `✦ 泄密天雷!`
function drawGaokaoEavesdropZap(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  if (isPixelcoreReducedMotion()) {
    ctx.fillStyle = 'rgba(46,24,78,0.40)';
  } else {
    const flash = Math.sin(progress * Math.PI * 10) > 0;
    ctx.fillStyle = flash ? 'rgba(139,92,246,0.28)' : 'rgba(18,8,34,0.52)';
  }
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Ajar bedroom door frame on the left edge (or opposite side of protagonist)
  const doorOnLeft = targetX >= 170;
  const doorX = doorOnLeft ? 18 : STAGE_W - 64;
  const crackX = doorOnLeft ? doorX + 42 : doorX + 4;
  const doorY = 86;
  const doorH = 196;

  // Dark hallway recess & wooden ajar door panel
  outlinedRect(ctx, doorX, doorY, 46, doorH, '#3b1d14', OUTLINE, '#5c2f20');
  outlinedRect(ctx, doorX + 6, doorY + 12, 34, 72, '#5c2f20', OUTLINE, '#7c432d');
  outlinedRect(ctx, doorX + 6, doorY + 96, 34, 84, '#5c2f20', OUTLINE, '#7c432d');
  // Brass doorknob
  outlinedRect(ctx, doorOnLeft ? doorX + 34 : doorX + 6, doorY + 94, 6, 8, '#fbbf24', OUTLINE, '#fef08a');

  // Glowing violet crack fissure along the ajar edge
  drawLayeredHalo(ctx, crackX, doorY + 96, 18, 92, 192, 132, 252, 0.65, 4);
  rect(ctx, crackX - 2, doorY + 4, 5, doorH - 8, '#e879f9');
  rect(ctx, crackX - 1, doorY + 8, 2, doorH - 16, '#ffffff');

  // Three jagged violet pact lightning bolts bursting sideways from door crack into target
  const boltReach = easeOutCubic(clamp01(progress * 2.4));
  const hitX = crackX + (targetX - crackX) * boltReach;
  const hitY = targetY - 26;
  const tick = Math.floor(time * 28);
  drawJaggedBolt(ctx, crackX, doorY + 56, hitX, hitY - 12, 8, 18, tick * 13 + 1, 'rgba(147,51,234,0.5)', '#d946ef', '#ffffff');
  drawJaggedBolt(ctx, crackX, doorY + 98, hitX, hitY, 9, 22, tick * 17 + 5, 'rgba(168,85,247,0.55)', '#e879f9', '#fef08a');
  drawJaggedBolt(ctx, crackX, doorY + 142, hitX, hitY + 10, 8, 16, tick * 23 + 9, 'rgba(192,132,252,0.45)', '#a855f7', '#ffffff');

  // Impact electric frizz halo & crackling arcs around protagonist
  if (progress > 0.14) {
    drawLayeredHalo(ctx, targetX, targetY - 24, 52, 46, 217, 70, 239, 0.55, 4);
    drawLayeredHalo(ctx, targetX, targetY - 24, 24, 24, 254, 240, 138, 0.45, 3);
    // Electric frizz spikes radiating around head
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + Math.sin(time * 24 + i) * 0.18;
      const r0 = 18 + (i % 3) * 4;
      const r1 = 36 + hash1(tick + i * 7) * 18;
      ctx.strokeStyle = i % 2 === 0 ? '#fef08a' : '#f0abfc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(targetX + Math.cos(ang) * r0, targetY - 26 + Math.sin(ang) * r0);
      ctx.lineTo(targetX + Math.cos(ang + 0.12) * ((r0 + r1) / 2), targetY - 26 + Math.sin(ang + 0.12) * ((r0 + r1) / 2));
      ctx.lineTo(targetX + Math.cos(ang) * r1, targetY - 26 + Math.sin(ang) * r1);
      ctx.stroke();
      drawPixelSpark(ctx, targetX + Math.cos(ang) * r1, targetY - 26 + Math.sin(ang) * r1, 3, '#e879f9');
    }
  }

  // Slamming `✦ 泄密天雷!` stamp
  const stampScale = progress > 0.22 ? easeOutBack((progress - 0.22) * 3.2) : 0;
  drawRubberStampSeal(ctx, STAGE_W / 2, 74, '✦ 泄密天雷!', -0.07, stampScale, '#4c1d95', '#f0abfc', '#fef08a', 17);
}

// 2. gaokao_tell_mom: Giant red rubber stamp slamming down (`休学静养 · 批准!`) onto flying pale-pink hospital leave slip + swirling pill icons
function drawGaokaoTellMom(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  ctx.fillStyle = 'rgba(255,228,236,0.28)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Flying pale-pink hospital leave slip sliding into center
  const slipT = easeOutCubic(progress * 2.2);
  const slipX = 320 + (1 - slipT) * -210;
  const slipY = 178 + (1 - slipT) * 90 + Math.sin(time * 6) * 2;
  const slipTilt = -0.06 + (1 - slipT) * 0.22;

  ctx.save();
  try {
    ctx.translate(Math.round(slipX), Math.round(slipY));
    ctx.rotate(slipTilt);
    // Shadow plate
    rect(ctx, -104, -64, 212, 134, 'rgba(18,11,30,0.32)');
    // Pale-pink slip body
    outlinedRect(ctx, -108, -68, 216, 136, '#ffe4e6', OUTLINE, '#fff1f2');
    rect(ctx, -102, -62, 204, 22, '#fda4af');
    // Red medical cross emblem
    outlinedRect(ctx, -96, -58, 14, 14, '#ffffff', '#be123c');
    rect(ctx, -91, -56, 4, 10, '#e11d48');
    rect(ctx, -94, -53, 10, 4, '#e11d48');
    drawPixelTextOutlined(ctx, '高三病休诊断证明', 6, -51, '#881337', 11, 'center', '#ffe4e6');

    // Form lines & checked boxes
    for (let i = 0; i < 4; i++) {
      const ly = -24 + i * 18;
      rect(ctx, -92, ly, 184, 2, '#f43f5e');
      rect(ctx, -88, ly - 8, 56 + (i % 2) * 32, 4, '#fb7185');
    }
    drawPixelTextOutlined(ctx, '医嘱：远离考场 · 卧床静养', 0, 42, '#9f1239', 10, 'center', '#fff1f2');

    // Red stamped ink mark appears right after rubber stamp slams down!
    if (progress > 0.42) {
      const inkScale = easeOutBack((progress - 0.42) * 4.5);
      drawRubberStampSeal(ctx, 8, 6, '休学静养 · 批准!', -0.14, inkScale, 'rgba(220,38,38,0.92)', '#fecaca', '#fef08a', 15);
    }
  } finally {
    ctx.restore();
  }

  // Giant animated wooden-handle red rubber stamp slamming down & lifting back up!
  const slamDown = clamp01((progress - 0.16) / 0.26);
  const liftUp = clamp01((progress - 0.56) / 0.3);
  const stampY = -90 + easeInQuad(slamDown) * 238 - easeOutCubic(liftUp) * 110;
  const squash = progress > 0.4 && progress < 0.54 ? 0.84 : 1;

  if (progress > 0.12) {
    ctx.save();
    try {
      ctx.translate(330, Math.round(stampY));
      ctx.scale(1 / squash, squash);
      // Wooden handle knob
      outlinedRect(ctx, -18, -82, 36, 26, '#92400e', OUTLINE, '#d97706');
      outlinedRect(ctx, -11, -56, 22, 26, '#b45309', OUTLINE, '#f59e0b');
      // Brass collar
      outlinedRect(ctx, -20, -32, 40, 8, '#fbbf24', OUTLINE, '#fef08a');
      // Heavy wooden mount & red rubber block
      outlinedRect(ctx, -64, -24, 128, 16, '#78350f', OUTLINE, '#b45309');
      outlinedRect(ctx, -60, -8, 120, 12, '#dc2626', OUTLINE, '#f87171');
    } finally {
      ctx.restore();
    }
  }

  // Impact shock ring on stamp hit
  if (progress > 0.4 && progress < 0.65) {
    const r = (progress - 0.4) * 320;
    ctx.strokeStyle = 'rgba(225,29,72,0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(326, 184, r, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Swirling pixel pill capsules orbiting target & slip
  const pillCols: Array<[string, string]> = [
    ['#ef4444', '#ffffff'],
    ['#38bdf8', '#fef08a'],
    ['#f472b6', '#ffffff'],
    ['#34d399', '#fef08a'],
  ];
  for (let i = 0; i < 10; i++) {
    const ang = time * 4.2 + (i * Math.PI * 2) / 10;
    const radX = 115 + Math.sin(time * 3 + i) * 26;
    const radY = 74 + Math.cos(time * 2.5 + i) * 18;
    const px = (i < 5 ? 320 : targetX) + Math.cos(ang) * radX;
    const py = (i < 5 ? 178 : targetY - 20) + Math.sin(ang) * radY;
    const [c1, c2] = pillCols[i % pillCols.length];
    ctx.save();
    try {
      ctx.translate(Math.round(px), Math.round(py));
      ctx.rotate(ang * 1.4);
      outlinedRect(ctx, -9, -4, 9, 8, c1, OUTLINE, '#ffffff');
      outlinedRect(ctx, 0, -4, 9, 8, c2, OUTLINE);
    } finally {
      ctx.restore();
    }
  }
}

// 3. gaokao_too_honest: Towering avalanche of colorful `五三真题` / `导数压轴` math workbooks raining down + spinning calculus symbols
function drawGaokaoTooHonest(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  const cx = clamp(targetX, 120, STAGE_W - 120);
  const groundY = clamp(targetY + 8, 220, 326);

  ctx.fillStyle = 'rgba(15,23,42,0.34)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  const books = [
    { title: '五三真题', fill: '#7c3aed', spine: '#4c1d95', accent: '#fef08a', dx: -44, dy: -10, rot: -0.14, delay: 0.0 },
    { title: '导数压轴', fill: '#dc2626', spine: '#7f1d1d', accent: '#fde047', dx: 36, dy: -12, rot: 0.12, delay: 0.04 },
    { title: '圆锥曲线', fill: '#059669', spine: '#064e3b', accent: '#a7f3d0', dx: -8, dy: -26, rot: 0.03, delay: 0.08 },
    { title: '必刷题', fill: '#d97706', spine: '#78350f', accent: '#fef3c7', dx: -58, dy: -36, rot: -0.22, delay: 0.12 },
    { title: '模拟押题', fill: '#0284c7', spine: '#0c4a6e', accent: '#bae6fd', dx: 50, dy: -38, rot: 0.18, delay: 0.16 },
    { title: '五三真题', fill: '#9333ea', spine: '#581c87', accent: '#f5d0fe', dx: 6, dy: -52, rot: -0.07, delay: 0.21 },
    { title: '导数压轴', fill: '#e11d48', spine: '#881337', accent: '#fecdd3', dx: -32, dy: -66, rot: 0.11, delay: 0.26 },
    { title: '高考真题', fill: '#2563eb', spine: '#1e3a8a', accent: '#fef08a', dx: 32, dy: -72, rot: -0.15, delay: 0.31 },
    { title: '五三真题', fill: '#6d28d9', spine: '#3b0764', accent: '#fde047', dx: -4, dy: -90, rot: 0.06, delay: 0.36 },
    { title: '导数压轴', fill: '#b91c1c', spine: '#450a0a', accent: '#ffffff', dx: 12, dy: -112, rot: -0.09, delay: 0.42 },
  ];

  for (let i = 0; i < books.length; i++) {
    const b = books[i];
    const localP = clamp01((progress - b.delay) / 0.32);
    if (localP <= 0) continue;
    const drop = easeOutBack(localP);
    const bx = cx + b.dx;
    const by = -48 + (groundY + b.dy + 48) * Math.min(1.04, drop);

    ctx.save();
    try {
      ctx.translate(Math.round(bx), Math.round(by));
      ctx.rotate(b.rot);
      // Thick pages block
      outlinedRect(ctx, -38, -14, 76, 28, '#f8fafc', OUTLINE);
      rect(ctx, -36, 9, 72, 2, '#cbd5e1');
      // Colorful textbook cover
      outlinedRect(ctx, -40, -18, 76, 24, b.fill, OUTLINE, b.accent);
      rect(ctx, -40, -18, 10, 24, b.spine);
      drawPixelTextOutlined(ctx, b.title, 4, -6, b.accent, 10, 'center', OUTLINE);
    } finally {
      ctx.restore();
    }
  }

  // Impact dust clouds at base of book mountain
  if (progress > 0.22) {
    const puff = Math.sin(clamp01((progress - 0.22) * 1.6) * Math.PI);
    drawPixelSmokePuff(ctx, cx - 72, groundY - 4, 14 + puff * 8, '#e2e8f0', '#ffffff');
    drawPixelSmokePuff(ctx, cx + 72, groundY - 4, 14 + puff * 8, '#e2e8f0', '#ffffff');
  }

  // Spinning calculus symbols (`∫`, `∑`, `π`, `dx`, `lim`, `f'(x)`)
  const symbols = ['∫', '∑', 'π', 'dx', 'lim', '∞', '∂y', '√x'];
  const symColors = ['#fef08a', '#38bdf8', '#f472b6', '#4ade80'];
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + time * 3.2;
    const spread = easeOutCubic(progress) * (95 + (i % 3) * 38);
    const sx = cx + Math.cos(ang) * spread;
    const sy = groundY - 64 + Math.sin(ang) * spread * 0.65 - progress * 24;
    ctx.save();
    try {
      ctx.translate(Math.round(sx), Math.round(sy));
      ctx.rotate(Math.sin(time * 5 + i) * 0.45);
      drawPixelTextOutlined(ctx, symbols[i % symbols.length], 0, 0, symColors[i % symColors.length], 15, 'center', OUTLINE);
    } finally {
      ctx.restore();
    }
  }

  if (progress > 0.35) {
    const s = easeOutBack((progress - 0.35) * 3);
    drawRubberStampSeal(ctx, cx, 58, '◆ 题海活埋!!', -0.05, s, '#4c1d95', '#fde047', '#fef08a', 15);
  }
}

// 4. gaokao_gate_explode: Animated school iron gate slamming shut + giant ticking clock ringing `09:00 迟到!` + red warning cone
function drawGaokaoGateExplode(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  const slamT = easeOutCubic(clamp01(progress * 2.5));
  const halfGap = Math.round((1 - slamT) * 260);
  const gateY = 82;
  const gateH = 224;

  // Brick school gate pillars on edges
  outlinedRect(ctx, 14, 62, 42, 248, '#9a3412', OUTLINE, '#ea580c');
  outlinedRect(ctx, STAGE_W - 56, 62, 42, 248, '#9a3412', OUTLINE, '#ea580c');
  for (let py = 74; py < 302; py += 16) {
    rect(ctx, 16, py, 38, 2, '#7c2d12');
    rect(ctx, STAGE_W - 54, py, 38, 2, '#7c2d12');
  }
  outlinedRect(ctx, 10, 56, 50, 10, '#e2e8f0', OUTLINE, '#ffffff');
  outlinedRect(ctx, STAGE_W - 60, 56, 50, 10, '#e2e8f0', OUTLINE, '#ffffff');

  // Left and Right Iron Gate Wings slamming shut
  const drawGateWing = (x0: number, w: number) => {
    outlinedRect(ctx, x0, gateY, w, 12, '#334155', OUTLINE, '#64748b');
    outlinedRect(ctx, x0, gateY + gateH - 14, w, 14, '#334155', OUTLINE, '#64748b');
    outlinedRect(ctx, x0, gateY + 112, w, 10, '#1e293b', OUTLINE, '#475569');
    for (let bx = x0 + 10; bx < x0 + w - 6; bx += 22) {
      outlinedRect(ctx, bx, gateY - 12, 6, gateH + 12, '#1e293b', OUTLINE, '#94a3b8');
      // Gold spearhead tip
      outlinedRect(ctx, bx - 1, gateY - 18, 8, 8, '#fbbf24', OUTLINE, '#fef08a');
    }
  };
  drawGateWing(56 - halfGap, 264);
  drawGateWing(320 + halfGap, 264);

  // Metallic clang sparks when gates slam together at center
  if (progress > 0.34 && progress < 0.78) {
    const sp = (progress - 0.34) / 0.44;
    drawLayeredHalo(ctx, 320, 194, 44 * (1 - sp * 0.5), 74 * (1 - sp * 0.5), 251, 191, 36, 0.55, 3);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const d = 14 + sp * 68;
      drawPixelSpark(ctx, 320 + Math.cos(ang) * d, 194 + Math.sin(ang) * d * 1.2, 4, '#fde047');
    }
  }

  // Giant ringing alarm clock overhead
  const clkDrop = easeOutBack(clamp01((progress - 0.14) * 2.8));
  const clkX = 320;
  const clkY = -40 + clkDrop * 138;
  const ringVib = Math.sin(time * 60) * 4;
  ctx.save();
  try {
    ctx.translate(Math.round(clkX + ringVib), Math.round(clkY));
    ctx.rotate(Math.sin(time * 48) * 0.08);
    // Twin brass alarm bells
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(-28, -28, 16, 0, Math.PI * 2);
    ctx.arc(28, -28, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(-28, -28, 13, 0, Math.PI * 2);
    ctx.arc(28, -28, 13, 0, Math.PI * 2);
    ctx.fill();
    // Clock housing
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.fill();
    // Clock hands snapping to 09:00!
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -19); // 12 o'clock minute hand
    ctx.moveTo(0, 0);
    ctx.lineTo(-15, 0); // 9 o'clock hour hand
    ctx.stroke();
    rect(ctx, -2, -2, 4, 4, '#dc2626');
    // Ringing sound arcs
    for (let side of [-1, 1]) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(side * 34, -30, 14 + (Math.floor(time * 16) % 2) * 5, side < 0 ? 2.4 : -0.7, side < 0 ? 3.8 : 0.7);
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }

  // Digital red flashing banner `09:00 迟到!`
  if (progress > 0.25) {
    const blink = Math.floor(time * 10) % 2 === 0;
    outlinedRect(ctx, 232, 150, 176, 32, blink ? '#991b1b' : '#450a0a', '#fef08a');
    drawPixelTextOutlined(ctx, '[!] 09:00 迟到!', 320, 166, '#fef08a', 16, 'center', OUTLINE);
  }

  // Chunky orange/white pixel traffic warning cone bouncing near target
  const coneX = clamp(targetX + 54, 96, STAGE_W - 96);
  const coneBaseY = clamp(targetY + 12, 236, 322);
  const coneBounce = Math.abs(Math.sin(progress * Math.PI * 3)) * 18 * (1 - progress);
  const cy = coneBaseY - coneBounce;
  outlinedRect(ctx, coneX - 22, cy - 6, 44, 8, '#ea580c', OUTLINE, '#fb923c');
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.moveTo(coneX - 16, cy - 6);
  ctx.lineTo(coneX - 4, cy - 46);
  ctx.lineTo(coneX + 4, cy - 46);
  ctx.lineTo(coneX + 16, cy - 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(coneX - 14, cy - 7);
  ctx.lineTo(coneX - 3, cy - 44);
  ctx.lineTo(coneX + 3, cy - 44);
  ctx.lineTo(coneX + 14, cy - 7);
  ctx.closePath();
  ctx.fill();
  rect(ctx, coneX - 10, cy - 22, 20, 6, '#ffffff');
  rect(ctx, coneX - 6, cy - 35, 12, 5, '#ffffff');
}

// 5. gaokao_muscle_memory: Giant blazing golden rocket-pencil zooming across exam paper scribbling `710 分!!` in flames + red `白打工!` stamp
function drawGaokaoMuscleMemory(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;
  ctx.fillStyle = 'rgba(18,11,30,0.38)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Giant ruled exam sheet sliding in
  const paperT = easeOutCubic(progress * 2.4);
  const px = 320;
  const py = 186 + (1 - paperT) * 120;
  const penProgress = clamp01((progress - 0.08) / 0.56);
  ctx.save();
  try {
    ctx.translate(px, Math.round(py));
    ctx.rotate(-0.04);
    outlinedRect(ctx, -210, -108, 420, 216, '#fffbeb', OUTLINE, '#ffffff');
    rect(ctx, -196, -94, 392, 22, '#dbeafe');
    drawPixelTextOutlined(ctx, '全国普通高校招生统一考试 · 数学答卷', 0, -83, '#1e3a8a', 11, 'center', '#eff6ff');
    // Ruled lines & bubble sheet boxes
    for (let row = 0; row < 6; row++) {
      const ry = -56 + row * 24;
      rect(ctx, -186, ry, 372, 1, '#cbd5e1');
      for (let col = 0; col < 5; col++) {
        outlinedRect(ctx, -184 + col * 24, ry - 12, 12, 8, (row + col) % 2 === 0 ? '#1e293b' : '#f8fafc', '#64748b');
      }
    }

    // Fiery golden `710 分!!` revealed progressively behind the rocket-pencil
    const revealW = Math.round(penProgress * 260);
    if (revealW > 8) {
      ctx.save();
      try {
        ctx.beginPath();
        ctx.rect(-125, -52, revealW, 96);
        ctx.clip();
        drawLayeredHalo(ctx, 4, 2, 118, 36, 251, 146, 60, 0.42, 3);
        drawPixelTextOutlined(ctx, '710 分!!', 0, 2, '#fef08a', 34, 'center', '#b91c1c');
      } finally {
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }

  // Blazing golden rocket-pencil zooming across the exam paper!
  const pencilX = 110 + penProgress * 440;
  const pencilY = 182 + Math.sin(time * 42) * 5;
  if (progress > 0.05 && progress < 0.88) {
    ctx.save();
    try {
      ctx.translate(Math.round(pencilX), Math.round(pencilY));
      ctx.rotate(-0.42);
      // Blazing rocket flames shooting from eraser tail
      const fl = 28 + Math.sin(time * 55) * 12;
      drawLayeredHalo(ctx, -46, 0, 28, 16, 249, 115, 22, 0.6, 3);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-36, -11);
      ctx.lineTo(-36 - fl, 0);
      ctx.lineTo(-36, 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-36, -6);
      ctx.lineTo(-36 - fl * 0.65, 0);
      ctx.lineTo(-36, 6);
      ctx.closePath();
      ctx.fill();

      // Rocket fins
      outlinedRect(ctx, -34, -18, 12, 8, '#dc2626', OUTLINE);
      outlinedRect(ctx, -34, 10, 12, 8, '#dc2626', OUTLINE);
      // Pink eraser + silver ferrule
      outlinedRect(ctx, -38, -10, 10, 20, '#f472b6', OUTLINE, '#fbcfe8');
      outlinedRect(ctx, -28, -10, 8, 20, '#cbd5e1', OUTLINE, '#ffffff');
      // Golden hexagonal pencil barrel
      outlinedRect(ctx, -20, -10, 56, 20, '#f59e0b', OUTLINE, '#fef08a');
      rect(ctx, -20, -2, 56, 5, '#fbbf24');
      // Sharpened wood tip + glowing graphite point
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.moveTo(36, -11);
      ctx.lineTo(58, 0);
      ctx.lineTo(36, 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.moveTo(37, -9);
      ctx.lineTo(54, 0);
      ctx.lineTo(37, 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(48, -4);
      ctx.lineTo(56, 0);
      ctx.lineTo(48, 4);
      ctx.closePath();
      ctx.fill();
    } finally {
      ctx.restore();
    }

    // Sparks spraying from pencil tip
    for (let i = 0; i < 6; i++) {
      const sx = pencilX + 26 - hash1(Math.floor(time * 24) + i * 11) * 44;
      const sy = pencilY - 12 + (hash1(i * 19 + Math.floor(time * 24)) - 0.5) * 34;
      drawPixelSpark(ctx, sx, sy, 3, '#fb923c', '#fef08a');
    }
  }

  // Red `白打工!` stamp dropping hard
  if (progress > 0.52) {
    const sc = easeOutBack((progress - 0.52) * 3.8);
    drawRubberStampSeal(ctx, 438, 232, '白打工!', 0.14, sc, '#dc2626', '#fef08a', '#ffffff', 19);
  }
}

// 6. gaokao_zero_showoff: Live TV camera flashbulbs + chunky bright-blue pixel `异世界速递` delivery truck + comic `BOOM!!` starburst
function drawGaokaoZeroShowoff(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;

  // Live TV broadcast HUD frame
  const recBlink = Math.floor(time * 6) % 2 === 0;
  outlinedRect(ctx, 18, 16, 128, 24, 'rgba(15,23,42,0.85)', '#e2e8f0');
  if (recBlink) {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(30, 28, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  drawPixelTextOutlined(ctx, 'LIVE 状元直播', 86, 28, '#f8fafc', 10, 'center', OUTLINE);

  // Popping TV camera flashbulbs across background
  for (let i = 0; i < 7; i++) {
    const phase = (progress * 4.5 + i * 0.41) % 1;
    if (phase < 0.36) {
      const fx = 60 + hash1(i * 31) * (STAGE_W - 120);
      const fy = 54 + hash1(i * 53) * 118;
      const fr = (1 - phase / 0.36) * 34;
      drawLayeredHalo(ctx, fx, fy, fr, fr, 255, 255, 255, 0.72, 3);
      drawPixelSpark(ctx, fx, fy, fr * 0.65, '#fef08a', '#ffffff');
    }
  }

  // Chunky bright-blue pixel `异世界速递` delivery truck zooming rapidly right-to-left
  const truckX = STAGE_W + 96 - progress * (STAGE_W + 280);
  const truckY = clamp(targetY - 48, 154, 244);

  // Speedlines trailing behind
  for (let i = 0; i < 12; i++) {
    const ly = truckY - 8 + i * 7;
    rect(ctx, truckX + 106 + (i % 3) * 24, ly, 58 + (i % 4) * 20, 2, 'rgba(255,255,255,0.72)');
  }

  // Volumetric yellow headlight cone
  drawLayeredCone(ctx, truckX - 24, truckY + 42, 5, truckX - 110, truckY + 60, 34, 254, 240, 138, 0.36, 3);

  // Cargo box
  outlinedRect(ctx, truckX + 24, truckY, 114, 58, '#f8fafc', OUTLINE, '#ffffff');
  rect(ctx, truckX + 24, truckY + 40, 114, 14, '#0284c7');
  rect(ctx, truckX + 24, truckY + 36, 114, 4, '#fbbf24');
  drawPixelTextOutlined(ctx, '异世界速递', truckX + 81, truckY + 21, '#0284c7', 12, 'center', '#e0f2fe');

  // Bright-blue truck cab
  outlinedRect(ctx, truckX - 22, truckY + 14, 46, 44, '#0ea5e9', OUTLINE, '#7dd3fc');
  outlinedRect(ctx, truckX - 18, truckY + 20, 24, 16, '#bae6fd', OUTLINE, '#ffffff');
  outlinedRect(ctx, truckX - 26, truckY + 42, 8, 9, '#fef08a', OUTLINE);
  outlinedRect(ctx, truckX - 26, truckY + 52, 16, 6, '#94a3b8', OUTLINE, '#e2e8f0');

  // 3 spinning spoked pixel wheels
  const wheelXs = [truckX - 4, truckX + 48, truckX + 112];
  for (const wx of wheelXs) {
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(wx, truckY + 60, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(wx, truckY + 60, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(wx, truckY + 60, 4, 0, Math.PI * 2);
    ctx.fill();
    const ang = -time * 26;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx - Math.cos(ang) * 7, truckY + 60 - Math.sin(ang) * 7);
    ctx.lineTo(wx + Math.cos(ang) * 7, truckY + 60 + Math.sin(ang) * 7);
    ctx.stroke();
  }

  // Comic `BOOM!!` starburst upon impact
  if (progress > 0.28 && progress < 0.85) {
    const burst = easeOutBack(clamp01((progress - 0.28) * 3.5));
    drawComicStarburst(ctx, targetX, targetY - 26, 62 * burst, 34 * burst, 12, '#dc2626', OUTLINE, time * 1.4);
    drawComicStarburst(ctx, targetX, targetY - 26, 44 * burst, 24 * burst, 10, '#facc15', OUTLINE, -time * 1.1);
    drawPixelTextOutlined(ctx, 'BOOM!!', targetX, targetY - 26, '#ffffff', 18, 'center', '#7f1d1d');
  }
}

// 7. gaokao_too_close: Violet-pink meltdown shockwave ring from right side + charred comic smoke clouds & sizzling static arcs
function drawGaokaoTooClose(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  const originX = STAGE_W - 18;
  const originY = clamp(targetY - 24, 130, 260);

  // Violet-pink radiation wash
  ctx.fillStyle = `rgba(112,26,117,${(0.32 * Math.sin(progress * Math.PI)).toFixed(3)})`;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Expanding violet-pink meltdown shockwave rings from right edge
  drawLayeredHalo(ctx, originX, originY, 64 + progress * 48, 86 + progress * 48, 232, 121, 249, 0.45, 4);
  for (let i = 0; i < 3; i++) {
    const ringP = clamp01(progress * 1.35 - i * 0.18);
    if (ringP <= 0) continue;
    const rad = ringP * 680;
    ctx.strokeStyle = i === 0 ? '#f0abfc' : i === 1 ? '#e879f9' : '#ec4899';
    ctx.lineWidth = 10 - i * 2;
    ctx.beginPath();
    ctx.ellipse(originX, originY, rad, rad * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(originX, originY, rad, rad * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Charred comic smoke clouds rising around protagonist
  const smokeT = clamp01((progress - 0.18) / 0.82);
  if (smokeT > 0) {
    for (let i = 0; i < 8; i++) {
      const sx = targetX + (hash1(i * 19) - 0.5) * 86;
      const sy = targetY - 12 - smokeT * (48 + (i % 3) * 34) + Math.sin(time * 4 + i) * 4;
      const sr = 12 + (i % 3) * 6 + smokeT * 8;
      drawPixelSmokePuff(ctx, sx, sy, sr, i % 2 === 0 ? '#334155' : '#1e293b', '#64748b');
    }

    // Sizzling pink-violet static arcs crackling around protagonist
    const tick = Math.floor(time * 24);
    for (let i = 0; i < 5; i++) {
      const a1 = (i / 5) * Math.PI * 2 + time * 3;
      const a2 = a1 + 1.1;
      drawJaggedBolt(
        ctx,
        targetX + Math.cos(a1) * 34,
        targetY - 26 + Math.sin(a1) * 28,
        targetX + Math.cos(a2) * 38,
        targetY - 26 + Math.sin(a2) * 30,
        4,
        9,
        tick * 11 + i * 7,
        'rgba(236,72,153,0.45)',
        '#f472b6',
        '#ffffff'
      );
    }
    const stampS = easeOutBack(clamp01((progress - 0.34) * 3.2));
    drawRubberStampSeal(ctx, targetX, Math.max(54, targetY - 94), '[!] 契约过载熔断!', 0.04, stampS, '#701a75', '#f0abfc', '#fef08a', 14);
  }
}

// 8. gaokao_rain_search: Personal dark thundercloud pouring heavy rain + flipped-inside-out broken umbrella + rising `40.5°C` giant red mercury thermometer
function drawGaokaoRainSearch(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  const cx = clamp(targetX, 110, STAGE_W - 140);
  const cloudY = clamp(targetY - 134, 48, 128);

  // Chilly rain vignette
  ctx.fillStyle = 'rgba(15,23,42,0.34)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Heavy personal rain column strictly under the cloud
  const rainTop = cloudY + 18;
  const rainBot = Math.min(STAGE_H - 18, targetY + 26);
  for (let i = 0; i < 28; i++) {
    const rx = cx - 54 + (i * 4) + ((Math.floor(time * 20) + i * 7) % 5);
    const ry = rainTop + ((time * 290 + i * 37) % Math.max(20, rainBot - rainTop));
    ctx.strokeStyle = i % 3 === 0 ? '#bae6fd' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 4, ry + 14);
    ctx.stroke();
  }
  // Rain puddle splash rings at feet
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 2;
  const splashR = Math.max(1, 14 + ((((time * 48) % 24) + 24) % 24));
  ctx.beginPath();
  ctx.ellipse(cx, targetY + 10, splashR, Math.max(1, splashR * 0.28), 0, 0, Math.PI * 2);
  ctx.stroke();

  // Grumpy dark thundercloud hovering right over targetX
  drawPixelSmokePuff(ctx, cx - 28, cloudY + 4, 24, '#334155', '#475569');
  drawPixelSmokePuff(ctx, cx + 28, cloudY + 4, 24, '#334155', '#475569');
  drawPixelSmokePuff(ctx, cx, cloudY - 4, 30, '#1e293b', '#475569');
  // Tiny grumpy eyebrows & lightning glint inside cloud
  rect(ctx, cx - 12, cloudY - 2, 7, 3, '#fde047');
  rect(ctx, cx + 5, cloudY - 2, 7, 3, '#fde047');
  if (Math.floor(time * 8) % 3 === 0) {
    drawJaggedBolt(ctx, cx, cloudY + 18, cx + 10, cloudY + 52, 4, 8, Math.floor(time * 20), 'rgba(250,204,21,0.4)', '#fde047', '#ffffff');
  }

  // Flipped-inside-out broken pixel umbrella tumbling beside protagonist
  const umbX = cx - 48;
  const umbY = targetY - 24 + Math.sin(time * 8) * 3;
  ctx.save();
  try {
    ctx.translate(Math.round(umbX), Math.round(umbY));
    ctx.rotate(-0.48 + Math.sin(time * 12) * 0.08);
    // Bent pole & J-handle
    rect(ctx, -2, -2, 4, 34, '#94a3b8');
    outlinedRect(ctx, -8, 28, 10, 6, '#78350f', OUTLINE);
    // Inverted broken V-canopy
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(-26, -16);
    ctx.lineTo(-10, -8);
    ctx.lineTo(0, -18);
    ctx.lineTo(12, -8);
    ctx.lineTo(28, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Snapped metal rib sticking out
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, -8);
    ctx.lineTo(24, -26);
    ctx.stroke();
  } finally {
    ctx.restore();
  }

  // Giant rising red mercury thermometer (`40.5°C`) on right of protagonist
  const thX = clamp(cx + 88, 200, STAGE_W - 76);
  const thBotY = clamp(targetY + 8, 220, 316);
  const mercFrac = easeOutCubic(clamp01(progress * 1.45));
  const tubeH = 128;

  outlinedRect(ctx, thX - 10, thBotY - tubeH - 18, 20, tubeH + 8, '#f8fafc', OUTLINE, '#ffffff');
  // Thermometer glass bulb
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(thX, thBotY - 6, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(thX, thBotY - 6, 15, 0, Math.PI * 2);
  ctx.fill();
  rect(ctx, thX - 8, thBotY - 14, 5, 5, '#fca5a5');

  // Rising crimson mercury column
  const colH = Math.round(mercFrac * (tubeH - 6));
  rect(ctx, thX - 5, thBotY - 16 - colH, 10, colH + 4, '#ef4444');
  rect(ctx, thX - 3, thBotY - 16 - colH, 3, colH, '#fca5a5');
  // Tick marks
  for (let ty = 0; ty < 8; ty++) {
    rect(ctx, thX + 5, thBotY - 26 - ty * 14, 5, 2, '#334155');
  }

  // Boiling red halo & `40.5°C` label popping at top
  if (mercFrac > 0.65) {
    drawLayeredHalo(ctx, thX, thBotY - tubeH - 22, 36, 22, 239, 68, 68, 0.52, 3);
    drawPixelTextOutlined(ctx, '40.5°C', thX, thBotY - tubeH - 32, '#fef08a', 17, 'center', '#991b1b');
  }
}

// 9. gaokao_leak_pact: Glowing pixel email envelope (`匿名爆料.eml`) zapped midair by crimson-violet sky laser & glitching binary `403 FORBIDDEN` bars
function drawGaokaoLeakPact(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  const cx = clamp(targetX, 130, STAGE_W - 130);
  const envStartY = clamp(targetY - 28, 180, 290);
  const envY = envStartY - easeOutCubic(clamp01(progress * 2.2)) * 124;

  // Cyber-pact dark tint
  ctx.fillStyle = 'rgba(15,6,28,0.42)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  const zapped = progress >= 0.34;

  // Flying glowing pixel email envelope before/during vaporization
  if (!zapped || progress < 0.46) {
    ctx.save();
    try {
      ctx.translate(Math.round(cx), Math.round(envY));
      ctx.rotate(Math.sin(time * 12) * 0.08);
      drawLayeredHalo(ctx, 0, 0, 48, 28, 56, 189, 248, 0.48, 3);
      outlinedRect(ctx, -34, -20, 68, 40, '#f0f9ff', OUTLINE, '#ffffff');
      // Envelope flap lines
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-33, -19);
      ctx.lineTo(0, 4);
      ctx.lineTo(33, -19);
      ctx.stroke();
      // Red wax/secret seal
      outlinedRect(ctx, -6, -2, 12, 12, '#e11d48', OUTLINE, '#fda4af');
      drawPixelTextOutlined(ctx, '匿名爆料.eml', 0, -30, '#bae6fd', 11, 'center', OUTLINE);
    } finally {
      ctx.restore();
    }
  }

  // Blinding crimson-violet sky laser zapping envelope out of the sky!
  if (zapped) {
    const beamP = clamp01((progress - 0.34) / 0.14);
    const beamW = Math.round(28 * beamP * (1 - clamp01((progress - 0.72) * 2.4) * 0.6));
    if (beamW > 2) {
      drawLayeredCone(ctx, cx, 0, beamW * 1.4, cx, STAGE_H, beamW * 1.6, 225, 29, 72, 0.38, 3);
      rect(ctx, cx - beamW / 2, 0, beamW, envY + 12, '#c026d3');
      rect(ctx, cx - beamW / 4, 0, Math.max(2, beamW / 2), envY + 10, '#ffffff');
    }

    // Midair explosion & flying burned envelope fragments
    const expT = clamp01((progress - 0.34) / 0.66);
    drawLayeredHalo(ctx, cx, envY, 64 * (1 - expT * 0.4), 48 * (1 - expT * 0.4), 244, 63, 94, 0.58, 4);
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.3;
      const dist = 16 + expT * (78 + (i % 3) * 26);
      outlinedRect(
        ctx,
        cx + Math.cos(ang) * dist - 5,
        envY + Math.sin(ang) * dist - 3,
        10,
        6,
        i % 2 === 0 ? '#f8fafc' : '#fda4af',
        OUTLINE
      );
    }

    // Glitching binary bars & `403 FORBIDDEN` warning strip
    const tick = Math.floor(time * 18);
    for (let i = 0; i < 10; i++) {
      const by = 24 + ((i * 33 + tick * 7) % (STAGE_H - 48));
      const bw = 90 + Math.floor(hash1(i * 17 + tick) * 190);
      const bx = Math.floor(hash1(i * 29 + tick) * (STAGE_W - bw));
      rect(ctx, bx, by, bw, 12, i % 2 === 0 ? 'rgba(225,29,72,0.55)' : 'rgba(147,51,234,0.52)');
      drawPixelTextOutlined(ctx, i % 2 === 0 ? '01000100 403 ERR' : '10110010 BLOCKED', bx + bw / 2, by + 6, '#fda4af', 9, 'center', OUTLINE);
    }

    const barS = easeOutBack(clamp01((progress - 0.4) * 3.5));
    drawRubberStampSeal(ctx, STAGE_W / 2, 188, '403 FORBIDDEN · 发信拦截', 0, barS, '#450a0a', '#f43f5e', '#fef08a', 16);
  }
}

// 10. gaokao_smash_vanity: Shattering pink/cyan perfume bottles, flying lipstick & powder-puff smoke cloud + hotel spotlights & red caution tape
function drawGaokaoSmashVanity(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  const cx = clamp(targetX, 140, STAGE_W - 140);
  const cy = clamp(targetY - 26, 130, 260);

  ctx.fillStyle = 'rgba(14,8,28,0.44)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Crossing hotel security spotlights sweeping from top corners
  const sweep = Math.sin(time * 6.5) * 90;
  drawLayeredCone(ctx, 70, 0, 12, cx + sweep * 0.5, STAGE_H, 84, 244, 63, 94, 0.28, 3);
  drawLayeredCone(ctx, STAGE_W - 70, 0, 12, cx - sweep * 0.5, STAGE_H, 84, 56, 189, 248, 0.28, 3);

  // Expanding rosy powder-puff smoke cloud enveloping target
  const puffT = easeOutCubic(progress);
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2 + progress * 0.8;
    const dist = 16 + puffT * (48 + (i % 3) * 18);
    drawPixelSmokePuff(
      ctx,
      cx + Math.cos(ang) * dist,
      cy + Math.sin(ang) * dist * 0.65,
      14 + (i % 3) * 5,
      i % 2 === 0 ? '#fbcfe8' : '#fce7f3',
      '#ffffff'
    );
  }

  // Shattering pink & cyan glass perfume bottle shards flying outward
  const shardCols = ['#f472b6', '#38bdf8', '#fbbf24', '#c084fc'];
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.15;
    const dist = 14 + easeOutCubic(progress) * (82 + (i % 4) * 28);
    const sx = cx + Math.cos(ang) * dist;
    const sy = cy + Math.sin(ang) * dist * 0.72 + progress * progress * 38;
    ctx.save();
    try {
      ctx.translate(Math.round(sx), Math.round(sy));
      ctx.rotate(time * 9 + i);
      ctx.fillStyle = shardCols[i % shardCols.length];
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(6, 2);
      ctx.lineTo(-4, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }

  // Spinning flying pixel lipstick tube
  const lipX = cx + easeOutCubic(progress) * 116;
  const lipY = cy - 42 - Math.sin(progress * Math.PI) * 54;
  ctx.save();
  try {
    ctx.translate(Math.round(lipX), Math.round(lipY));
    ctx.rotate(time * 14);
    outlinedRect(ctx, -6, 0, 12, 18, '#1e293b', OUTLINE, '#475569');
    outlinedRect(ctx, -5, -10, 10, 10, '#fbbf24', OUTLINE, '#fef08a');
    outlinedRect(ctx, -4, -18, 8, 8, '#e11d48', OUTLINE, '#fda4af');
  } finally {
    ctx.restore();
  }

  // Diagonal red caution tape snapping across stage
  ctx.save();
  try {
    ctx.translate(STAGE_W / 2, 184);
    ctx.rotate(-0.12);
    const tapeW = easeOutCubic(clamp01((progress - 0.12) * 2.2)) * STAGE_W * 1.3;
    if (tapeW > 8) {
      outlinedRect(ctx, -tapeW / 2, -16, tapeW, 32, '#dc2626', '#fef08a');
      if (progress > 0.28) {
        drawPixelTextOutlined(ctx, '[!] 酒店安保封锁 · 毁坏贵重妆台 [!]', 0, 1, '#fef08a', 13, 'center', '#450a0a');
      }
    }
  } finally {
    ctx.restore();
  }
}

// 11. gaokao_hesitate_stage: Giant plug yanked out of wall socket with blue sparks + blackout scanline wipe (`投影已断电!`) + fake crocodile teardrops
function drawGaokaoHesitateStage(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;

  // Blackout CRT power-down wipe
  const blackout = easeOutCubic(clamp01((progress - 0.22) * 2.4));
  const wipeH = Math.round(blackout * (STAGE_H * 0.44));
  rect(ctx, 0, 0, STAGE_W, wipeH, 'rgba(8,6,18,0.88)');
  rect(ctx, 0, STAGE_H - wipeH, STAGE_W, wipeH, 'rgba(8,6,18,0.88)');
  // CRT scanlines
  for (let sy = 4; sy < STAGE_H; sy += 6) {
    rect(ctx, 0, sy, STAGE_W, 1, 'rgba(15,23,42,0.38)');
  }
  if (progress > 0.25 && progress < 0.56) {
    rect(ctx, 0, STAGE_H / 2 - 2, STAGE_W, 4, '#e0f2fe');
  }

  // Wall socket mounted on right side
  const sockX = 528;
  const sockY = 178;
  outlinedRect(ctx, sockX - 24, sockY - 30, 48, 60, '#e2e8f0', OUTLINE, '#ffffff');
  outlinedRect(ctx, sockX - 16, sockY - 20, 32, 40, '#cbd5e1', OUTLINE);
  rect(ctx, sockX - 8, sockY - 12, 4, 12, '#0f172a');
  rect(ctx, sockX + 4, sockY - 12, 4, 12, '#0f172a');
  rect(ctx, sockX - 2, sockY + 4, 4, 10, '#0f172a');

  // Giant power plug yanked left out of the wall socket!
  const yankT = easeOutBack(clamp01(progress * 2.2));
  const plugX = sockX - 18 - yankT * 116;
  const plugY = sockY + Math.sin(time * 22) * 3;
  // Thick coiled black cable trailing left
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(plugX - 36, plugY);
  ctx.quadraticCurveTo(plugX - 110, plugY + 34, 0, plugY + 12);
  ctx.stroke();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Plug body & 3 brass prongs
  outlinedRect(ctx, plugX - 38, plugY - 18, 42, 36, '#1e293b', OUTLINE, '#64748b');
  outlinedRect(ctx, plugX + 4, plugY - 12, 16, 6, '#fbbf24', OUTLINE, '#fef08a');
  outlinedRect(ctx, plugX + 4, plugY + 6, 16, 6, '#fbbf24', OUTLINE, '#fef08a');
  outlinedRect(ctx, plugX + 4, plugY - 3, 12, 5, '#cbd5e1', OUTLINE);

  // Electric blue sparks between socket and yanked plug
  if (progress > 0.08 && progress < 0.72) {
    drawJaggedBolt(ctx, plugX + 18, plugY, sockX - 8, sockY, 5, 14, Math.floor(time * 28), 'rgba(56,189,248,0.5)', '#38bdf8', '#ffffff');
    for (let i = 0; i < 6; i++) {
      const sx = sockX - 20 - hash1(Math.floor(time * 20) + i * 13) * 60;
      const sy = sockY + (hash1(i * 19 + Math.floor(time * 20)) - 0.5) * 44;
      drawPixelSpark(ctx, sx, sy, 4, '#38bdf8', '#ffffff');
    }
  }

  // Glossy blue fake crocodile teardrops raining down across stage
  for (let i = 0; i < 12; i++) {
    const tx = 44 + ((i * 53) % (STAGE_W - 88));
    const ty = ((progress * 380 + i * 47) % (STAGE_H + 40)) - 20;
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(tx, ty - 14);
    ctx.lineTo(tx + 9, ty);
    ctx.arc(tx, ty + 2, 9, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(tx, ty - 11);
    ctx.lineTo(tx + 7, ty);
    ctx.arc(tx, ty + 2, 7, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    rect(ctx, tx - 3, ty - 1, 3, 4, '#e0f2fe');
  }

  // Bold amber blackout warning
  if (progress > 0.3) {
    outlinedRect(ctx, 198, 158, 244, 42, '#0f172a', '#fbbf24');
    drawPixelTextOutlined(ctx, '✦ 投影已断电! ✦', 320, 179, '#fde047', 17, 'center', OUTLINE);
  }
}

// 12. gaokao_tear_letter: Shredded white paper confetti flying everywhere + gleaming silver pixel handcuffs & flashing red-blue patrol siren lights
function drawGaokaoTearLetter(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;

  // Flashing red-blue patrol siren lights from top-left and top-right
  const sirenToggle = Math.floor(time * 10) % 2 === 0;
  drawLayeredCone(ctx, 78, 0, 18, 210, STAGE_H, 160, 239, 68, 68, sirenToggle ? 0.38 : 0.12, 4);
  drawLayeredCone(ctx, STAGE_W - 78, 0, 18, STAGE_W - 210, STAGE_H, 160, 59, 130, 246, sirenToggle ? 0.12 : 0.38, 4);
  drawLayeredHalo(ctx, 78, 22, 44, 24, 239, 68, 68, sirenToggle ? 0.65 : 0.2, 3);
  drawLayeredHalo(ctx, STAGE_W - 78, 22, 44, 24, 59, 130, 246, sirenToggle ? 0.2 : 0.65, 3);

  // Shredded white paper confetti fluttering everywhere
  for (let i = 0; i < 36; i++) {
    const px = (hash1(i * 19) * STAGE_W + Math.sin(time * 4.5 + i) * 38 + STAGE_W) % STAGE_W;
    const py = ((hash1(i * 41) * STAGE_H + progress * (160 + (i % 5) * 42)) % (STAGE_H + 30)) - 15;
    ctx.save();
    try {
      ctx.translate(Math.round(px), Math.round(py));
      ctx.rotate(time * 5 + i);
      outlinedRect(ctx, -6, -4, 12, 8, i % 4 === 0 ? '#f1f5f9' : '#ffffff', '#475569');
      if (i % 3 === 0) rect(ctx, -4, -1, 8, 2, '#94a3b8');
    } finally {
      ctx.restore();
    }
  }

  // Gleaming silver pixel handcuffs snapping into center foreground!
  const cuffS = easeOutBack(clamp01((progress - 0.14) * 2.6));
  if (cuffS > 0.05) {
    ctx.save();
    try {
      ctx.translate(320, 182);
      ctx.scale(cuffS, cuffS);
      // Connecting chain links
      for (let cx = -22; cx <= 22; cx += 11) {
        outlinedRect(ctx, cx - 5, -5, 10, 10, '#94a3b8', OUTLINE, '#f8fafc');
        rect(ctx, cx - 2, -2, 4, 4, '#334155');
      }
      // Left & right steel cuff rings
      for (const side of [-1, 1]) {
        const rx = side * 56;
        ctx.fillStyle = OUTLINE;
        ctx.beginPath();
        ctx.arc(rx, 8, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(rx, 8, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = OUTLINE;
        ctx.beginPath();
        ctx.arc(rx, 8, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(15,23,42,0.55)';
        ctx.beginPath();
        ctx.arc(rx, 8, 17, 0, Math.PI * 2);
        ctx.fill();
        // Keyhole lock housing
        outlinedRect(ctx, rx - 10, -28, 20, 14, '#94a3b8', OUTLINE, '#ffffff');
        rect(ctx, rx - 2, -23, 4, 5, OUTLINE);
        // Specular gleam
        drawPixelSpark(ctx, rx - 18, -10, 4, '#ffffff', '#e0f2fe');
      }
    } finally {
      ctx.restore();
    }
  }

  if (progress > 0.34) {
    const bs = easeOutBack((progress - 0.34) * 3.2);
    drawRubberStampSeal(ctx, 320, 92, '[!] 毁证带走 · 银手镯已送达', 0, bs, '#1e3a8a', '#f87171', '#fef08a', 14);
  }
}

// 13. gaokao_no_reconcile: Heavy iron padlock slamming shut over an iced pixel heart + departing airplane window silhouette receding into frosty blue mist
function drawGaokaoNoReconcile(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;

  // Frosty blue mist wash
  const mistA = clamp01(progress * 0.62);
  ctx.fillStyle = `rgba(186,230,253,${(mistA * 0.48).toFixed(3)})`;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  ctx.fillStyle = `rgba(12,74,110,${(mistA * 0.34).toFixed(3)})`;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Departing airplane window silhouette receding upper-right into mist
  const planeT = easeOutCubic(progress);
  const winX = 438 + planeT * 82;
  const winY = 128 - planeT * 36;
  const winScale = 1 - planeT * 0.24;
  ctx.save();
  try {
    ctx.translate(Math.round(winX), Math.round(winY));
    ctx.scale(winScale, winScale);
    outlinedRect(ctx, -38, -50, 76, 100, '#f1f5f9', OUTLINE, '#ffffff');
    outlinedRect(ctx, -28, -40, 56, 80, '#0284c7', OUTLINE, '#7dd3fc');
    // Clouds & airplane wingtip silhouette inside window
    rect(ctx, -26, 12, 52, 26, '#bae6fd');
    drawPixelSmokePuff(ctx, -10, 8, 12, '#e0f2fe', '#ffffff');
    drawPixelSmokePuff(ctx, 14, 14, 10, '#e0f2fe', '#ffffff');
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(-26, 26);
    ctx.lineTo(18, 8);
    ctx.lineTo(26, 12);
    ctx.lineTo(-10, 34);
    ctx.closePath();
    ctx.fill();
  } finally {
    ctx.restore();
  }

  // Iced pixel heart at center-left
  const heartX = 248;
  const heartY = 194;
  drawLayeredHalo(ctx, heartX, heartY, 64, 58, 125, 211, 252, 0.5, 4);
  drawPixelHeart(ctx, heartX, heartY, 7, '#7dd3fc', '#f0f9ff');
  // Ice crystal shards jutting from heart
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.4;
    const ix = heartX + Math.cos(ang) * 40;
    const iy = heartY + Math.sin(ang) * 34;
    drawPixelSpark(ctx, ix, iy, 4, '#e0f2fe', '#ffffff');
  }

  // Heavy iron padlock slamming shut over the iced heart!
  const lockT = easeOutBack(clamp01((progress - 0.18) * 2.8));
  if (lockT > 0.05) {
    const lockY = heartY - 90 + lockT * 96;
    const shackleClose = clamp01((progress - 0.36) * 4.5);
    const shackleOffset = (1 - shackleClose) * 14;
    // Heavy U-shackle
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(heartX, lockY - 18 - shackleOffset, 20, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 7;
    ctx.stroke();
    // Lock iron body
    outlinedRect(ctx, heartX - 28, lockY - 12, 56, 46, '#334155', OUTLINE, '#64748b');
    rect(ctx, heartX - 24, lockY - 8, 48, 6, '#475569');
    // Keyhole
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(heartX, lockY + 7, 5, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, heartX - 2, lockY + 10, 4, 12, OUTLINE);
  }

  // Rolling mist puffs along bottom
  for (let i = 0; i < 9; i++) {
    const mx = ((i * 86 + time * 18) % (STAGE_W + 80)) - 40;
    drawPixelSmokePuff(ctx, mx, STAGE_H - 16, 26, 'rgba(224,242,254,0.55)', 'rgba(255,255,255,0.65)');
  }

  if (progress > 0.36) {
    drawPixelTextOutlined(ctx, '✦ 永不相见 · 航班已起飞 ✦', 320, 56, '#e0f2fe', 16, 'center', '#0c4a6e');
  }
}

// ============================================================================
// PART 2: ALL 14 `zhenjia_*` BESPOKE PIXEL DEATH GAGS
// ============================================================================

// 14. zhenjia_push_bunny: Popping paparazzi camera flashes + spinning pixel tabloid front page (`《头条：真千金推人!》`) zooming forward
function drawZhenjiaPushBunny(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;
  ctx.fillStyle = 'rgba(15,10,26,0.45)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Popping paparazzi camera flashes around edges
  for (let i = 0; i < 9; i++) {
    const phase = (progress * 5 + i * 0.31) % 1;
    if (phase < 0.38) {
      const fx = 42 + hash1(i * 43) * (STAGE_W - 84);
      const fy = 40 + hash1(i * 19) * (STAGE_H - 90);
      const fr = (1 - phase / 0.38) * 42;
      drawLayeredHalo(ctx, fx, fy, fr, fr, 255, 255, 255, 0.78, 3);
      drawPixelSpark(ctx, fx, fy, fr * 0.72, '#fef08a', '#ffffff');
    }
  }
  // Row of paparazzi camera silhouettes along bottom
  for (let cx = 64; cx < STAGE_W; cx += 108) {
    outlinedRect(ctx, cx - 18, STAGE_H - 28, 36, 24, '#1e293b', OUTLINE, '#475569');
    outlinedRect(ctx, cx - 8, STAGE_H - 34, 16, 6, '#334155', OUTLINE);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx, STAGE_H - 16, 8, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, cx - 2, STAGE_H - 18, 4, 4, '#38bdf8');
  }

  // Spinning pixel tabloid newspaper zooming forward to full dramatic tilt!
  const spinT = easeOutBack(clamp01(progress * 1.65));
  const scale = 0.15 + spinT * 0.92;
  const rot = (1 - clamp01(progress * 1.8)) * Math.PI * 4 - 0.06;

  ctx.save();
  try {
    ctx.translate(320, 174);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    // Newsprint page shadow & body
    rect(ctx, -142, -102, 290, 210, 'rgba(12,6,20,0.45)');
    outlinedRect(ctx, -146, -106, 292, 212, '#f5f0e1', OUTLINE, '#fffbeb');
    // Red tabloid masthead
    rect(ctx, -140, -100, 280, 28, '#dc2626');
    drawPixelTextOutlined(ctx, '★ 豪门八卦特刊 · BREAKING ★', 0, -86, '#fef08a', 12, 'center', '#450a0a');
    // Giant headline
    drawPixelTextOutlined(ctx, '《头条：真千金推人!》', 0, -54, '#b91c1c', 18, 'center', '#fef2f2');
    // Halftone pixel photo box of dramatic NB3 bunny (沈蔓) tumble
    outlinedRect(ctx, -132, -34, 142, 118, '#cbd5e1', OUTLINE, '#e2e8f0');
    let drewNb3Bunny = false;
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(-131, -33, 140, 116);
      ctx.clip();
      ctx.translate(-68, 34);
      ctx.rotate(-0.48);
      drewNb3Bunny = drawNb3Sprite(ctx, 'story_angora_bunny', 0, 30, {
        facing: 'left',
        moving: false,
        timeMs: time * 1000,
        scale: 1.55,
        drawShadow: false,
        entityKey: 'tabloid_shenman_fall',
      });
    } finally {
      ctx.restore();
    }
    if (!drewNb3Bunny) {
      outlinedRect(ctx, -78, 12, 26, 28, '#ffffff', OUTLINE);
      outlinedRect(ctx, -84, -12, 8, 22, '#ffffff', OUTLINE);
      outlinedRect(ctx, -64, -12, 8, 22, '#ffffff', OUTLINE);
      rect(ctx, -72, 20, 4, 4, '#f43f5e');
    }
    drawPixelTextOutlined(ctx, '摔!!', -22, -8, '#dc2626', 14, 'center', '#ffffff');
    // Fake newspaper column lines on right
    for (let row = 0; row < 8; row++) {
      rect(ctx, 20, -28 + row * 14, 110 - (row % 3) * 14, 5, row === 0 ? '#1e293b' : '#64748b');
    }
  } finally {
    ctx.restore();
  }
}

// 15. zhenjia_flood_tears: Rising sparkling cyan cartoon tear-flood wave filling lower half + bobbing rubber duck & tissue boxes (`泪海淹没!`)
function drawZhenjiaFloodTears(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;
  const riseT = easeOutCubic(clamp01(progress * 1.45));
  const waterY = STAGE_H - riseT * 196;

  // Back darker wave layer
  ctx.fillStyle = 'rgba(2,132,199,0.78)';
  ctx.beginPath();
  ctx.moveTo(0, STAGE_H);
  for (let x = 0; x <= STAGE_W; x += 16) {
    const wy = waterY - 8 + Math.sin(x * 0.035 + time * 6) * 8;
    ctx.lineTo(x, wy);
  }
  ctx.lineTo(STAGE_W, STAGE_H);
  ctx.closePath();
  ctx.fill();

  // Bobbing pastel-pink tissue boxes riding the waves!
  const drawTissueBox = (bx: number, phase: number) => {
    const by = waterY + Math.sin(bx * 0.03 + time * 5.2 + phase) * 8 - 8;
    ctx.save();
    try {
      ctx.translate(Math.round(bx), Math.round(by));
      ctx.rotate(Math.sin(time * 4 + phase) * 0.16);
      // Fluttering white tissue sticking out top
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-8, -10);
      ctx.lineTo(-14, -26);
      ctx.lineTo(2, -22);
      ctx.lineTo(12, -28);
      ctx.lineTo(8, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      outlinedRect(ctx, -20, -10, 40, 22, '#f472b6', OUTLINE, '#fbcfe8');
      rect(ctx, -10, -10, 20, 4, '#be185d');
    } finally {
      ctx.restore();
    }
  };
  drawTissueBox(152, 0.4);
  drawTissueBox(492, 2.2);

  // Cute yellow pixel rubber duck bobbing center-stage!
  const duckX = 320 + Math.sin(time * 2.2) * 32;
  const duckY = waterY + Math.sin(time * 5.5) * 7 - 12;
  ctx.save();
  try {
    ctx.translate(Math.round(duckX), Math.round(duckY));
    ctx.rotate(Math.sin(time * 4.6) * 0.14);
    outlinedRect(ctx, -18, -2, 36, 18, '#facc15', OUTLINE, '#fef08a'); // body
    outlinedRect(ctx, -14, -18, 18, 18, '#facc15', OUTLINE, '#fef08a'); // head
    outlinedRect(ctx, -24, -10, 10, 6, '#f97316', OUTLINE, '#fdba74'); // orange beak
    rect(ctx, -10, -13, 3, 3, OUTLINE); // eye
    outlinedRect(ctx, -2, 2, 14, 8, '#eab308', OUTLINE); // wing
  } finally {
    ctx.restore();
  }

  // Front sparkling bright cyan wave layer with white pixel foam crests
  ctx.fillStyle = 'rgba(56,189,248,0.82)';
  ctx.beginPath();
  ctx.moveTo(0, STAGE_H);
  for (let x = 0; x <= STAGE_W; x += 12) {
    const wy = waterY + 6 + Math.sin(x * 0.04 - time * 7) * 9;
    ctx.lineTo(x, wy);
  }
  ctx.lineTo(STAGE_W, STAGE_H);
  ctx.closePath();
  ctx.fill();

  for (let x = 8; x < STAGE_W; x += 28) {
    const fy = waterY + 5 + Math.sin(x * 0.04 - time * 7) * 9;
    rect(ctx, x, fy, 14, 3, '#e0f2fe');
    if ((x / 28) % 2 === 0) drawPixelSpark(ctx, x + 6, fy + 26, 3, '#ffffff', '#bae6fd');
  }

  // Sparkling tear droplets splashing upward
  for (let i = 0; i < 10; i++) {
    const tx = 60 + i * 58;
    const ty = waterY - 22 - Math.abs(Math.sin(time * 5 + i)) * 42;
    outlinedRect(ctx, tx - 3, ty - 4, 6, 8, '#7dd3fc', '#0369a1', '#ffffff');
  }

  if (progress > 0.25) {
    const s = easeOutBack((progress - 0.25) * 3);
    drawRubberStampSeal(ctx, 320, Math.max(66, waterY - 58), '◆ 泪海淹没!', -0.04, s, '#0369a1', '#bae6fd', '#ffffff', 17);
  }
}

// 16. zhenjia_poison_coffee: Oversized porcelain coffee cup steaming toxic neon-green skull bubbles & floating purple rose petals (`花香昏迷!`)
function drawZhenjiaPoisonCoffee(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  const cx = clamp(targetX, 150, STAGE_W - 150);
  const cupY = clamp(targetY - 12, 210, 290);

  // Hazy toxic violet-green wash
  ctx.fillStyle = `rgba(88,28,135,${(0.28 * clamp01(progress * 1.5)).toFixed(3)})`;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  drawLayeredHalo(ctx, cx, cupY - 46, 98, 72, 132, 204, 22, 0.34, 4);

  // Oversized porcelain coffee cup & saucer sliding up
  const cupScale = easeOutBack(clamp01(progress * 2.2));
  ctx.save();
  try {
    ctx.translate(Math.round(cx), Math.round(cupY));
    ctx.scale(cupScale, cupScale);
    // Gold-rimmed porcelain saucer
    outlinedRect(ctx, -56, 12, 112, 10, '#f8fafc', OUTLINE, '#ffffff');
    rect(ctx, -48, 15, 96, 3, '#fbbf24');
    // Ornate curved handle
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(38, -14, 16, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 5;
    ctx.stroke();
    // Cup body
    outlinedRect(ctx, -40, -40, 80, 52, '#f8fafc', OUTLINE, '#ffffff');
    rect(ctx, -38, -32, 76, 4, '#fbbf24');
    rect(ctx, -38, 2, 76, 3, '#fbbf24');
    // Toxic neon-green bubbling coffee surface
    outlinedRect(ctx, -36, -44, 72, 10, '#84cc16', OUTLINE, '#d9f99d');
  } finally {
    ctx.restore();
  }

  // Rising toxic neon-green skull bubbles!
  for (let i = 0; i < 6; i++) {
    const bPhase = (progress * 1.8 + i * 0.23) % 1;
    const bx = cx + Math.sin(time * 4 + i * 1.9) * 38;
    const by = cupY - 52 - bPhase * 145;
    const br = 12 + (i % 3) * 4;
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(Math.round(bx), Math.round(by), br + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.arc(Math.round(bx), Math.round(by), br, 0, Math.PI * 2);
    ctx.fill();
    // Pixel skull face inside bubble
    rect(ctx, bx - 5, by - 4, 3, 3, '#1a2e05');
    rect(ctx, bx + 2, by - 4, 3, 3, '#1a2e05');
    rect(ctx, bx - 3, by + 3, 6, 2, '#1a2e05');
    rect(ctx, bx - br * 0.5, by - br * 0.5, 3, 3, '#ecfccb');
  }

  // Floating purple rose petals drifting across the entire stage
  for (let i = 0; i < 18; i++) {
    const px = ((hash1(i * 23) * STAGE_W + time * 42 + Math.sin(time * 3 + i) * 28) % (STAGE_W + 24)) - 12;
    const py = ((hash1(i * 47) * STAGE_H + time * 32) % (STAGE_H + 24)) - 12;
    ctx.save();
    try {
      ctx.translate(Math.round(px), Math.round(py));
      ctx.rotate(time * 2.6 + i);
      outlinedRect(ctx, -6, -3, 12, 7, i % 2 === 0 ? '#9333ea' : '#c084fc', '#3b0764', '#f3e8ff');
    } finally {
      ctx.restore();
    }
  }

  if (progress > 0.28) {
    const s = easeOutBack((progress - 0.28) * 3.2);
    drawRubberStampSeal(ctx, cx, 62, '◆ 花香昏迷!', -0.05, s, '#3f6212', '#d9f99d', '#fef08a', 16);
  }
}

// 17. zhenjia_show_photo: Framed golden portrait whisked away into shadow by gloved thief silhouette + giant red `证据失窃!` alert stamp
function drawZhenjiaShowPhoto(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;
  ctx.fillStyle = 'rgba(10,6,22,0.52)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Snatch choreography: portrait hovers at center until 0.25, then thief whisks it rapidly right!
  const snatchT = easeInQuad(clamp01((progress - 0.24) / 0.42));
  const frameX = 300 + snatchT * 390;
  const frameY = 178 - Math.sin(snatchT * Math.PI) * 26;

  // Empty dashed outline where evidence used to be
  if (progress > 0.26) {
    fillPixelBorder(ctx, 244, 114, 112, 128, '#fbbf24', 2, [6, 4]);
  }

  // Ornate golden framed portrait
  if (frameX < STAGE_W + 90) {
    ctx.save();
    try {
      ctx.translate(Math.round(frameX), Math.round(frameY));
      ctx.rotate(snatchT * 0.25);
      outlinedRect(ctx, -54, -64, 108, 128, '#d97706', OUTLINE, '#fef08a');
      outlinedRect(ctx, -44, -54, 88, 108, '#fef3c7', OUTLINE);
      // Sepia family portrait silhouette inside
      rect(ctx, -36, -46, 72, 92, '#fde68a');
      outlinedRect(ctx, -16, -26, 32, 34, '#92400e', OUTLINE);
      outlinedRect(ctx, -26, 10, 52, 34, '#78350f', OUTLINE);
      // Gold corner studs
      for (const [gx, gy] of [[-52, -62], [44, -62], [-52, 54], [44, 54]]) {
        outlinedRect(ctx, gx, gy, 8, 8, '#fde047', OUTLINE);
      }
    } finally {
      ctx.restore();
    }
  }

  // Sleek gloved thief silhouette darting across to steal the frame
  const thiefEnter = easeOutCubic(clamp01(progress / 0.26));
  const thiefX = (1 - thiefEnter) * (STAGE_W + 80) + thiefEnter * (frameX + 42);
  const thiefY = frameY + 6;
  if (thiefX < STAGE_W + 120) {
    // Motion streaks behind thief
    for (let i = 0; i < 6; i++) {
      rect(ctx, thiefX - 70 - i * 16, thiefY - 24 + i * 12, 56, 3, 'rgba(148,163,184,0.45)');
    }
    // Shadowy phantom cloak & fedora hat
    outlinedRect(ctx, thiefX - 18, thiefY - 52, 36, 12, '#0f172a', '#475569');
    outlinedRect(ctx, thiefX - 28, thiefY - 40, 56, 6, '#0f172a', '#475569');
    outlinedRect(ctx, thiefX - 22, thiefY - 34, 44, 68, '#1e1b4b', OUTLINE, '#312e81');
    // Glowing mischievous eyes
    rect(ctx, thiefX - 12, thiefY - 24, 6, 3, '#fde047');
    rect(ctx, thiefX + 2, thiefY - 24, 6, 3, '#fde047');
    // Crisp white-gloved thief hands gripping the portrait frame!
    outlinedRect(ctx, frameX + 26, frameY - 12, 22, 16, '#ffffff', OUTLINE, '#e2e8f0');
    outlinedRect(ctx, frameX + 22, frameY + 14, 22, 16, '#ffffff', OUTLINE, '#e2e8f0');
  }

  // Flashing red alert corners + giant `证据失窃!` stamp
  if (progress > 0.42) {
    const blink = Math.floor(time * 10) % 2 === 0;
    if (blink) {
      rect(ctx, 0, 0, STAGE_W, 8, '#dc2626');
      rect(ctx, 0, STAGE_H - 8, STAGE_W, 8, '#dc2626');
    }
    const stampS = easeOutBack((progress - 0.42) * 3.4);
    drawRubberStampSeal(ctx, 300, 178, '证据失窃!', -0.1, stampS, '#dc2626', '#fef08a', '#ffffff', 20);
  }
}

// 18. zhenjia_ppt_blind: Blinding neon-rainbow WordArt PPT slide (`✦ 超级炫彩总结 ✦`) + cascading retro error popups (`眼睛已瞎!`)
function drawZhenjiaPptBlind(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;
  const reducedMotion = isPixelcoreReducedMotion();
  const rainbow = ['#ff007f', '#ff8c00', '#ffee00', '#00ff66', '#00e5ff', '#9900ff'];
  const shift = reducedMotion ? 0 : Math.floor(time * 18);

  // Blinding flashing rainbow background strobe!
  const strobe = reducedMotion ? 0.24 : Math.sin(time * 28) > 0 ? 0.36 : 0.18;
  ctx.fillStyle = `rgba(255,255,255,${strobe.toFixed(3)})`;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Giant gaudy WordArt PPT Slide in center
  const slideX = 110;
  const slideY = 44;
  const slideW = 420;
  const slideH = 220;
  outlinedRect(ctx, slideX - 6, slideY - 6, slideW + 12, slideH + 12, rainbow[shift % rainbow.length], OUTLINE);
  outlinedRect(ctx, slideX, slideY, slideW, slideH, '#1e1b4b', OUTLINE);

  // Garish horizontal neon-rainbow stripes inside slide
  for (let i = 0; i < 6; i++) {
    rect(ctx, slideX + 8, slideY + 10 + i * 34, slideW - 16, 26, rainbow[(i + shift) % rainbow.length]);
  }
  // Wavy flashing WordArt title
  const wobbleY = reducedMotion ? 0 : Math.sin(time * 22) * 5;
  drawLayeredHalo(ctx, 320, 146, 176, 46, 255, 255, 255, 0.55, 3);
  drawPixelTextOutlined(ctx, '✦ 超级炫彩总结 ✦', 320, 138 + wobbleY, '#fef08a', 26, 'center', '#be185d');
  drawPixelTextOutlined(ctx, '2003 酷炫艺术字模板.ppt', 320, 176 - wobbleY * 0.5, '#ffffff', 13, 'center', '#1e1b4b');

  // Spinning clip-art stars on slide corners
  for (const [sx, sy] of [[146, 82], [494, 82], [146, 224], [494, 224]]) {
    drawComicStarburst(ctx, sx, sy, 18, 8, 6, '#ffee00', '#ff007f', time * 6);
  }

  // Cascading retro Windows-98 error popups (`眼睛已瞎!`)
  const popupCount = Math.min(5, Math.floor(clamp01((progress - 0.16) / 0.58) * 6));
  const popupLabels = ['眼睛已瞎!', '视觉过载 ERROR', '眼睛已瞎!', 'PPT 闪瞎警告!', '眼睛已瞎!'];
  for (let i = 0; i < popupCount; i++) {
    const px = 128 + i * 44;
    const py = 132 + i * 28;
    // Classic bevel window
    outlinedRect(ctx, px, py, 198, 72, '#d4d4d8', OUTLINE, '#ffffff');
    rect(ctx, px + 2, py + 2, 194, 18, '#1d4ed8');
    drawPixelTextOutlined(ctx, 'System Error', px + 8, py + 11, '#ffffff', 9, 'left', '#1e3a8a');
    outlinedRect(ctx, px + 180, py + 4, 14, 14, '#e4e4e7', OUTLINE);
    drawPixelTextOutlined(ctx, 'X', px + 187, py + 11, '#18181b', 9, 'center', '#e4e4e7');
    // Red error circle with X
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(px + 26, py + 44, 12, 0, Math.PI * 2);
    ctx.fill();
    drawPixelTextOutlined(ctx, '!', px + 26, py + 45, '#ffffff', 13, 'center', '#7f1d1d');
    drawPixelTextOutlined(ctx, popupLabels[i], px + 116, py + 44, '#18181b', 13, 'center', '#ffffff');
  }
}

// 19. zhenjia_blame_no_proof: Giant crimson `辞退通知书` scroll unrolling + heavy wooden office banker's box dropping beside target
function drawZhenjiaBlameNoProof(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  ctx.fillStyle = 'rgba(28,10,16,0.38)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Giant crimson `辞退通知书` scroll unrolling dramatically from top center
  const unrollT = easeOutCubic(clamp01(progress * 1.9));
  const scrollTop = 32;
  const scrollH = Math.round(unrollT * 168);
  const sx = 196;
  const sw = 248;

  // Scroll parchment/crimson banner body
  if (scrollH > 6) {
    outlinedRect(ctx, sx, scrollTop, sw, scrollH, '#991b1b', OUTLINE, '#ef4444');
    rect(ctx, sx + 8, scrollTop + 6, sw - 16, Math.max(0, scrollH - 12), '#b91c1c');
    // Gold border trim
    fillPixelBorder(ctx, sx + 8, scrollTop + 6, sw - 16, Math.max(2, scrollH - 12), '#fbbf24', 2);

    if (scrollH > 60) {
      drawPixelTextOutlined(ctx, '辞退通知书', 320, scrollTop + 44, '#fef08a', 22, 'center', '#450a0a');
    }
    if (scrollH > 118) {
      drawPixelTextOutlined(ctx, '污蔑无凭 · 即刻收拾工位!', 320, scrollTop + 88, '#fee2e2', 12, 'center', '#450a0a');
      outlinedRect(ctx, 276, scrollTop + 112, 88, 28, '#fef2f2', '#dc2626');
      drawPixelTextOutlined(ctx, '人事部 印', 320, scrollTop + 126, '#dc2626', 12, 'center', '#ffffff');
    }
  }
  // Top & Bottom wooden scroll rollers with gold endcaps
  for (const ry of [scrollTop - 8, scrollTop + scrollH - 4]) {
    outlinedRect(ctx, sx - 16, ry, sw + 32, 12, '#78350f', OUTLINE, '#d97706');
    outlinedRect(ctx, sx - 22, ry - 2, 10, 16, '#fbbf24', OUTLINE, '#fef08a');
    outlinedRect(ctx, sx + sw + 12, ry - 2, 10, 16, '#fbbf24', OUTLINE, '#fef08a');
  }

  // Heavy wooden/cardboard office banker's box dropping beside targetX!
  const boxX = clamp(targetX + 64, 110, STAGE_W - 110);
  const groundY = clamp(targetY + 12, 240, 326);
  const dropT = easeOutBack(clamp01((progress - 0.18) * 2.5));
  const boxY = -60 + dropT * (groundY + 60);

  if (progress > 0.18) {
    // Office items poking out of box (manila folders, cactus pot, mug)
    outlinedRect(ctx, boxX - 26, boxY - 64, 18, 24, '#fde68a', OUTLINE);
    outlinedRect(ctx, boxX - 6, boxY - 68, 16, 28, '#93c5fd', OUTLINE);
    // Tiny potted cactus
    outlinedRect(ctx, boxX + 12, boxY - 56, 14, 16, '#ea580c', OUTLINE);
    outlinedRect(ctx, boxX + 15, boxY - 70, 8, 16, '#22c55e', OUTLINE, '#86efac');

    // Heavy wooden banker's box
    outlinedRect(ctx, boxX - 34, boxY - 44, 68, 44, '#b45309', OUTLINE, '#f59e0b');
    rect(ctx, boxX - 34, boxY - 30, 68, 2, '#78350f');
    rect(ctx, boxX - 34, boxY - 14, 68, 2, '#78350f');
    // Cutout handle slot & label
    outlinedRect(ctx, boxX - 12, boxY - 36, 24, 7, '#451a03', OUTLINE);
    outlinedRect(ctx, boxX - 20, boxY - 22, 40, 14, '#fffbeb', OUTLINE);
    drawPixelTextOutlined(ctx, '个人物品', boxX, boxY - 15, '#78350f', 9, 'center', '#fffbeb');

    // Thud dust puffs
    if (progress > 0.44 && progress < 0.85) {
      const p = (progress - 0.44) / 0.41;
      drawPixelSmokePuff(ctx, boxX - 38 - p * 18, groundY - 4, 12 * (1 - p * 0.4), '#d6d3d1', '#f5f5f4');
      drawPixelSmokePuff(ctx, boxX + 38 + p * 18, groundY - 4, 12 * (1 - p * 0.4), '#d6d3d1', '#f5f5f4');
    }
  }
  void time;
}

// 20. zhenjia_strike_early: Dark luxury black-sedan/truck headlights roaring out of alley + tire skid marks & `KPI达成!!` comic starburst
function drawZhenjiaStrikeEarly(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;

  // Dark noir alley vignette
  ctx.fillStyle = 'rgba(8,8,16,0.48)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  const carY = clamp(targetY - 44, 166, 250);
  const carX = STAGE_W + 100 - progress * (STAGE_W + 290);

  // Screeching black rubber tire skid marks left across the road
  const skidStart = Math.max(0, carX + 120);
  rect(ctx, skidStart, carY + 52, STAGE_W - skidStart, 5, 'rgba(15,23,42,0.85)');
  rect(ctx, skidStart, carY + 62, STAGE_W - skidStart, 5, 'rgba(15,23,42,0.85)');

  // Twin blinding halogen headlight cones cutting through alley darkness
  drawLayeredCone(ctx, carX - 24, carY + 34, 6, carX - 154, carY + 54, 44, 254, 249, 195, 0.44, 4);
  drawLayeredHalo(ctx, carX - 24, carY + 36, 22, 16, 254, 240, 138, 0.72, 3);

  // Sleek dark luxury black sedan/SUV roaring right-to-left
  // Upper cabin & tinted windows
  outlinedRect(ctx, carX + 20, carY + 2, 92, 24, '#0f172a', OUTLINE, '#334155');
  outlinedRect(ctx, carX + 26, carY + 6, 36, 16, '#1e293b', OUTLINE, '#64748b');
  outlinedRect(ctx, carX + 66, carY + 6, 38, 16, '#1e293b', OUTLINE, '#64748b');
  // Long luxury chassis & chrome trim
  outlinedRect(ctx, carX - 24, carY + 22, 166, 30, '#111827', OUTLINE, '#475569');
  rect(ctx, carX - 22, carY + 35, 162, 3, '#cbd5e1'); // chrome side trim
  outlinedRect(ctx, carX - 26, carY + 30, 10, 12, '#fef08a', OUTLINE, '#ffffff'); // headlight
  outlinedRect(ctx, carX + 136, carY + 28, 8, 10, '#ef4444', OUTLINE, '#fca5a5'); // taillight
  drawPixelTextOutlined(ctx, 'VIP 豪门专车', carX + 64, carY + 42, '#fbbf24', 9, 'center', OUTLINE);

  // Spinning dark luxury alloy wheels
  for (const wx of [carX + 8, carX + 112]) {
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(wx, carY + 54, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(wx, carY + 54, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(wx, carY + 54, 5, 0, Math.PI * 2);
    ctx.fill();
    const ang = -time * 32;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx - Math.cos(ang) * 8, carY + 54 - Math.sin(ang) * 8);
    ctx.lineTo(wx + Math.cos(ang) * 8, carY + 54 + Math.sin(ang) * 8);
    ctx.stroke();
  }

  // `KPI达成!!` comic starburst on impact!
  if (progress > 0.28 && progress < 0.88) {
    const s = easeOutBack(clamp01((progress - 0.28) * 3.4));
    drawComicStarburst(ctx, targetX, targetY - 30, 68 * s, 38 * s, 12, '#b91c1c', OUTLINE, time * 1.3);
    drawComicStarburst(ctx, targetX, targetY - 30, 48 * s, 26 * s, 10, '#fbbf24', OUTLINE, -time * 1.1);
    drawPixelTextOutlined(ctx, 'KPI达成!!', targetX, targetY - 30, '#ffffff', 16, 'center', '#7f1d1d');
  }
}

// 21. zhenjia_bribe_witness: Pixel witness silhouette bolting out emergency exit door leaving swirling dust clouds & red `人去楼空!` sign
function drawZhenjiaBribeWitness(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;
  ctx.fillStyle = 'rgba(15,23,42,0.34)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Emergency exit door on the right + glowing green EXIT sign above
  const doorX = 524;
  const doorY = 128;
  drawLayeredHalo(ctx, doorX + 26, doorY - 22, 46, 20, 34, 197, 94, 0.48, 3);
  outlinedRect(ctx, doorX - 4, doorY - 34, 62, 22, '#15803d', OUTLINE, '#4ade80');
  drawPixelTextOutlined(ctx, 'EXIT 出口', doorX + 27, doorY - 23, '#ffffff', 10, 'center', '#052e16');

  // Open doorway dark exterior & swung-open metallic door leaf
  outlinedRect(ctx, doorX, doorY, 54, 152, '#020617', OUTLINE);
  const doorSwing = easeOutBack(clamp01(progress * 2.8));
  outlinedRect(ctx, doorX + 52, doorY + 4, Math.round(28 * doorSwing), 144, '#64748b', OUTLINE, '#cbd5e1');

  // Witness silhouette bolting rapidly right out the doorway!
  const runT = easeInQuad(clamp01(progress * 1.7));
  const wx = 260 + runT * 360;
  const wy = 248;
  const legStride = Math.sin(time * 34) * 12;
  if (wx < STAGE_W + 40) {
    // Speed lines behind fleeing witness
    for (let i = 0; i < 6; i++) {
      rect(ctx, wx - 68 - i * 10, wy - 44 + i * 10, 46, 2, 'rgba(255,255,255,0.68)');
    }
    ctx.save();
    try {
      ctx.translate(Math.round(wx), Math.round(wy));
      ctx.rotate(0.18); // leaning forward in sprint
      // Running silhouette legs
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(legStride, 8);
      ctx.moveTo(0, -14);
      ctx.lineTo(-legStride, 8);
      ctx.stroke();
      // Trenchcoat body & fedora hat
      outlinedRect(ctx, -14, -44, 28, 34, '#1e293b', OUTLINE, '#475569');
      outlinedRect(ctx, -10, -60, 20, 16, '#0f172a', OUTLINE);
      outlinedRect(ctx, -18, -58, 36, 5, '#334155', OUTLINE);
      // Cash briefcase in hand
      outlinedRect(ctx, 12, -26, 18, 14, '#854d0e', OUTLINE, '#fbbf24');
    } finally {
      ctx.restore();
    }
  }

  // Billowing cartoon swirling dust clouds & trailing cash bills left behind
  for (let i = 0; i < 7; i++) {
    const dx = 250 + i * 38 + Math.sin(time * 5 + i) * 6;
    const dy = 256 - (i % 3) * 14 - progress * 22;
    const dr = (14 + (i % 3) * 5) * clamp01(progress * 2.5 - i * 0.12);
    if (dr > 3) drawPixelSmokePuff(ctx, dx, dy, dr, '#e2e8f0', '#ffffff');
  }
  for (let i = 0; i < 5; i++) {
    const bx = 270 + i * 44;
    const by = 188 + Math.sin(time * 6 + i) * 14;
    outlinedRect(ctx, bx - 9, by - 5, 18, 10, '#22c55e', '#14532d', '#86efac');
    drawPixelTextOutlined(ctx, '¥', bx, by + 1, '#fef08a', 9, 'center', '#14532d');
  }

  // Hanging red `人去楼空!` sign swinging down
  const signDrop = easeOutBack(clamp01((progress - 0.24) * 2.8));
  if (signDrop > 0.05) {
    ctx.save();
    try {
      ctx.translate(290, Math.round(-40 + signDrop * 124));
      ctx.rotate(Math.sin(time * 7) * 0.08);
      rect(ctx, -56, -54, 3, 42, '#94a3b8');
      rect(ctx, 53, -54, 3, 42, '#94a3b8');
      outlinedRect(ctx, -78, -18, 156, 40, '#b91c1c', '#fef08a', '#ef4444');
      drawPixelTextOutlined(ctx, '人去楼空!', 0, 3, '#fef08a', 19, 'center', '#450a0a');
    } finally {
      ctx.restore();
    }
  }
}

// 22. zhenjia_peacock_infarct: Glowing green hospital ECG monitor spiking wildly then flatlining (`哔————`) surrounded by floating emerald-gold peacock feathers
function drawZhenjiaPeacockInfarct(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;
  ctx.fillStyle = 'rgba(4,20,18,0.52)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Hospital ECG Monitor screen bezel center-stage
  const mx = 112;
  const my = 72;
  const mw = 416;
  const mh = 158;
  outlinedRect(ctx, mx - 8, my - 8, mw + 16, mh + 16, '#1e293b', OUTLINE, '#475569');
  outlinedRect(ctx, mx, my, mw, mh, '#021a14', OUTLINE);

  // Subtle green ECG grid lines
  for (let gx = mx + 20; gx < mx + mw; gx += 20) rect(ctx, gx, my, 1, mh, 'rgba(16,185,129,0.18)');
  for (let gy = my + 20; gy < my + mh; gy += 20) rect(ctx, mx, gy, mw, 1, 'rgba(16,185,129,0.18)');

  // ECG trace scrolling left-to-right: frantic spikes then flatline!
  const traceLen = Math.round(clamp01(progress * 1.25) * (mw - 24));
  const baseY = my + 92;
  const flatThreshold = Math.round(mw * 0.56);

  const sampleEcgY = (dx: number): number => {
    if (dx > flatThreshold) return baseY;
    const cycle = dx % 36;
    if (cycle > 10 && cycle < 14) return baseY - 46;
    if (cycle >= 14 && cycle < 18) return baseY + 26;
    if (cycle >= 18 && cycle < 22) return baseY - 62;
    if (cycle >= 22 && cycle < 26) return baseY + 18;
    return baseY + Math.sin(dx * 0.4) * 3;
  };

  if (traceLen > 4) {
    const drawTrace = (w: number, col: string) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let dx = 0; dx <= traceLen; dx += 3) {
        const px = mx + 12 + dx;
        const py = sampleEcgY(dx);
        if (dx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    drawTrace(6, 'rgba(52,211,153,0.35)');
    drawTrace(2.5, '#4ade80');

    // Glowing trace cursor dot
    const curX = mx + 12 + traceLen;
    const curY = sampleEcgY(traceLen);
    drawLayeredHalo(ctx, curX, curY, 12, 12, 74, 222, 128, 0.72, 3);
    rect(ctx, curX - 2, curY - 2, 4, 4, '#ffffff');
  }

  // Heart-rate readout & flatline `哔————`
  const isFlat = traceLen > flatThreshold;
  drawPixelTextOutlined(
    ctx,
    isFlat ? 'HR: 0 BPM' : `HR: ${178 + Math.floor(Math.sin(time * 25) * 14)} BPM`,
    mx + mw - 14,
    my + 22,
    isFlat ? '#f87171' : '#4ade80',
    13,
    'right',
    OUTLINE
  );
  if (isFlat) {
    drawPixelTextOutlined(ctx, '哔————', 320, my + 132, '#fef08a', 20, 'center', '#064e3b');
  }

  // Floating emerald-gold peacock feathers drifting around the stage!
  for (let i = 0; i < 9; i++) {
    const fx = 52 + ((i * 74 + Math.sin(time * 2.2 + i) * 26) % (STAGE_W - 104));
    const fy = ((i * 58 + time * 36) % (STAGE_H + 40)) - 20;
    ctx.save();
    try {
      ctx.translate(Math.round(fx), Math.round(fy));
      ctx.rotate(Math.sin(time * 3 + i) * 0.45 + 0.35);
      // Quill stem
      rect(ctx, -1, -24, 2, 48, '#fef08a');
      // Emerald plume oval
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.ellipse(0, -10, 12, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.ellipse(0, -10, 10, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      // Iridescent gold & sapphire peacock eye-spot!
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(0, -12, 7, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.ellipse(0, -13, 4, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, -2, -15, 4, 4, '#1e1b4b');
    } finally {
      ctx.restore();
    }
  }
}

// 23. zhenjia_spoiler_remote: Sleek black projector remote encased in solid crystalline pixel ice cube dropping from above with frost cracks (`剧透冻结!`)
function drawZhenjiaSpoilerRemote(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  const cx = clamp(targetX, 130, STAGE_W - 130);
  const landY = clamp(targetY - 24, 160, 260);

  // Chilly frost vignette
  ctx.fillStyle = `rgba(14,116,144,${(0.32 * clamp01(progress * 1.5)).toFixed(3)})`;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Dropping giant crystalline pixel ice cube
  const dropT = easeOutBack(clamp01(progress * 2.1));
  const cubeY = -90 + dropT * (landY + 90);

  // Radiating jagged frost cracks across floor upon impact
  if (progress > 0.36) {
    const crackT = easeOutCubic((progress - 0.36) / 0.45);
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.2;
      const r = 34 + crackT * 88;
      ctx.beginPath();
      ctx.moveTo(cx, landY + 42);
      ctx.lineTo(cx + Math.cos(ang) * r * 0.5, landY + 42 + Math.sin(ang) * r * 0.16);
      ctx.lineTo(cx + Math.cos(ang + 0.14) * r, landY + 42 + Math.sin(ang + 0.14) * r * 0.28);
      ctx.stroke();
    }
  }

  drawLayeredHalo(ctx, cx, cubeY, 68, 68, 56, 189, 248, 0.38, 4);

  // Back face of ice cube
  outlinedRect(ctx, cx - 48, cubeY - 52, 96, 100, 'rgba(125,211,252,0.72)', '#0284c7', '#e0f2fe');

  // Sleek black projector remote frozen inside the ice block!
  ctx.save();
  try {
    ctx.translate(Math.round(cx), Math.round(cubeY));
    ctx.rotate(-0.18);
    outlinedRect(ctx, -16, -38, 32, 76, '#1e293b', OUTLINE, '#475569');
    // Red power button & IR emitter
    rect(ctx, -3, -40, 6, 3, '#38bdf8');
    outlinedRect(ctx, -10, -30, 8, 8, '#ef4444', OUTLINE, '#fca5a5');
    // Directional D-pad & crisp grid buttons
    outlinedRect(ctx, -8, -14, 16, 16, '#334155', OUTLINE, '#94a3b8');
    rect(ctx, -2, -10, 4, 8, '#e2e8f0');
    rect(ctx, -6, -8, 12, 4, '#e2e8f0');
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        rect(ctx, -10 + col * 8, 8 + row * 8, 5, 5, '#64748b');
      }
    }
  } finally {
    ctx.restore();
  }

  // Translucent crystalline front facets & frost cracks on the ice cube
  rect(ctx, cx - 46, cubeY - 50, 92, 96, 'rgba(186,230,253,0.34)');
  // Diagonal specular ice gleam bars
  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 38, cubeY - 26);
  ctx.lineTo(cx - 12, cubeY - 46);
  ctx.moveTo(cx - 38, cubeY + 6);
  ctx.lineTo(cx + 12, cubeY - 44);
  ctx.stroke();

  // Sparkling cyan ice shards flying around
  for (let i = 0; i < 8; i++) {
    const sx = cx + Math.cos(time * 2.5 + i * 0.9) * (62 + (i % 3) * 14);
    const sy = cubeY + Math.sin(time * 2.5 + i * 0.9) * 52;
    drawPixelSpark(ctx, sx, sy, 4, '#7dd3fc', '#ffffff');
  }

  if (progress > 0.28) {
    const s = easeOutBack((progress - 0.28) * 3.2);
    drawRubberStampSeal(ctx, cx, Math.max(54, landY - 92), '✦ 剧透冻结!', 0, s, '#0c4a6e', '#7dd3fc', '#e0f2fe', 16);
  }
}

// 24. zhenjia_kneel_defeat: Cracking golden crown shattering into tumbling pixel shards + icy frost chains descending across stage
function drawZhenjiaKneelDefeat(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;

  // Chilling twilight royal-blue wash
  ctx.fillStyle = `rgba(15,23,66,${(0.46 * clamp01(progress * 1.5)).toFixed(3)})`;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Icy frost chains descending diagonally from corners across the stage!
  const chainT = easeOutCubic(clamp01(progress * 1.7));
  const drawFrostChain = (x1: number, y1: number, x2: number, y2: number) => {
    const curX = x1 + (x2 - x1) * chainT;
    const curY = y1 + (y2 - y1) * chainT;
    const links = 14;
    for (let i = 0; i <= links; i++) {
      const f = i / links;
      const lx = x1 + (curX - x1) * f;
      const ly = y1 + (curY - y1) * f;
      ctx.save();
      try {
        ctx.translate(Math.round(lx), Math.round(ly));
        ctx.rotate(Math.atan2(y2 - y1, x2 - x1));
        outlinedRect(ctx, -9, -5, 18, 10, i % 2 === 0 ? '#7dd3fc' : '#38bdf8', '#0c4a6e', '#ffffff');
        rect(ctx, -4, -2, 8, 4, '#0f172a');
      } finally {
        ctx.restore();
      }
    }
  };
  drawFrostChain(0, 12, 320, 210);
  drawFrostChain(STAGE_W, 12, 320, 210);
  drawFrostChain(0, STAGE_H - 18, 320, 196);
  drawFrostChain(STAGE_W, STAGE_H - 18, 320, 196);

  // Golden crown at center-upper stage: cracks first, then shatters into tumbling shards!
  const crownX = 320;
  const crownY = 144;
  if (progress < 0.38) {
    const shake = isPixelcoreReducedMotion() ? 0 : Math.sin(time * 55) * 4;
    ctx.save();
    try {
      ctx.translate(Math.round(crownX + shake), crownY);
      // Crown base & 5 jeweled points
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-48, 22);
      ctx.lineTo(-56, -24);
      ctx.lineTo(-24, -4);
      ctx.lineTo(0, -34);
      ctx.lineTo(24, -4);
      ctx.lineTo(56, -24);
      ctx.lineTo(48, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Ruby & sapphire crown gems
      outlinedRect(ctx, -6, 2, 12, 12, '#e11d48', OUTLINE, '#fda4af');
      outlinedRect(ctx, -32, 4, 10, 10, '#0284c7', OUTLINE, '#7dd3fc');
      outlinedRect(ctx, 22, 4, 10, 10, '#0284c7', OUTLINE, '#7dd3fc');
      // Spreading jagged dark fracture cracks
      if (progress > 0.12) {
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -32);
        ctx.lineTo(-8, -8);
        ctx.lineTo(6, 6);
        ctx.lineTo(-4, 22);
        ctx.stroke();
      }
    } finally {
      ctx.restore();
    }
  } else {
    // Shattered tumbling golden crown shards & gems!
    const shT = clamp01((progress - 0.38) / 0.62);
    drawLayeredHalo(ctx, crownX, crownY, 72 * (1 - shT * 0.5), 52 * (1 - shT * 0.5), 251, 191, 36, 0.52, 3);
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + 0.25;
      const dist = 16 + easeOutCubic(shT) * (95 + (i % 3) * 32);
      const sx = crownX + Math.cos(ang) * dist;
      const sy = crownY + Math.sin(ang) * dist * 0.65 + shT * shT * 74;
      ctx.save();
      try {
        ctx.translate(Math.round(sx), Math.round(sy));
        ctx.rotate(time * 8 + i * 1.1);
        const col = i % 5 === 0 ? '#e11d48' : i % 4 === 0 ? '#38bdf8' : '#fbbf24';
        outlinedRect(ctx, -8, -5, 16, 10, col, OUTLINE, '#fef08a');
      } finally {
        ctx.restore();
      }
    }
  }

  if (progress > 0.4) {
    drawPixelTextOutlined(ctx, '◆ 王冠碎裂 · 霜链封喉', 320, 60, '#e0f2fe', 16, 'center', '#0f172a');
  }
}

// 25. zhenjia_give_mic_bunny: Heavy industrial breaker lever slamming `OFF` with orange sparks + stage spotlight dying into spotlight-on-villain pink beam
function drawZhenjiaGiveMicBunny(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;
  const switchedOff = progress >= 0.34;

  // Stage blackout once breaker slams OFF
  ctx.fillStyle = switchedOff ? 'rgba(8,4,18,0.72)' : 'rgba(15,10,28,0.28)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Vivid hot-pink villain spotlight beam snapping onto right side once main lights die!
  if (switchedOff) {
    const beamT = easeOutCubic((progress - 0.34) / 0.24);
    const villainX = 468;
    drawLayeredCone(ctx, villainX - 24, 0, 14, villainX, STAGE_H, Math.round(92 * beamT), 244, 114, 182, 0.42, 4);
    drawLayeredHalo(ctx, villainX, 276, 86 * beamT, 26 * beamT, 244, 114, 182, 0.48, 3);
    // Floating pink sparkle microphone emblem inside villain beam
    const micY = 176 + Math.sin(time * 6) * 5;
    outlinedRect(ctx, villainX - 5, micY + 4, 10, 26, '#334155', OUTLINE, '#94a3b8');
    outlinedRect(ctx, villainX - 11, micY - 14, 22, 20, '#f472b6', OUTLINE, '#fbcfe8');
    drawPixelSpark(ctx, villainX - 22, micY - 18, 4, '#fef08a');
    drawPixelSpark(ctx, villainX + 24, micY - 6, 5, '#f9a8d4');
    drawPixelTextOutlined(ctx, '✦ 话筒易主!', villainX, 114, '#fbcfe8', 16, 'center', '#831843');
  }

  // Heavy industrial steel circuit-breaker box on the left
  const bx = 114;
  const by = 186;
  outlinedRect(ctx, bx - 44, by - 66, 88, 132, '#475569', OUTLINE, '#94a3b8');
  outlinedRect(ctx, bx - 34, by - 54, 68, 108, '#334155', OUTLINE);
  // ON / OFF indicator plates
  outlinedRect(ctx, bx - 22, by - 46, 44, 18, switchedOff ? '#1e293b' : '#16a34a', OUTLINE);
  drawPixelTextOutlined(ctx, 'ON', bx, by - 37, switchedOff ? '#64748b' : '#ffffff', 10, 'center', OUTLINE);
  outlinedRect(ctx, bx - 22, by + 28, 44, 18, switchedOff ? '#dc2626' : '#1e293b', OUTLINE);
  drawPixelTextOutlined(ctx, 'OFF', bx, by + 37, switchedOff ? '#fef08a' : '#64748b', 10, 'center', OUTLINE);

  // Heavy lever arm slamming down from ON to OFF!
  const leverT = easeInQuad(clamp01(progress / 0.36));
  const leverY = by - 22 + leverT * 44;
  rect(ctx, bx - 6, by - 26, 12, 52, '#0f172a');
  outlinedRect(ctx, bx - 4, Math.min(by, leverY), 8, Math.abs(leverY - by) + 8, '#cbd5e1', OUTLINE);
  outlinedRect(ctx, bx - 26, leverY - 7, 52, 14, '#dc2626', OUTLINE, '#f87171');

  // Shower of bright orange sparks erupting when lever slams OFF!
  if (progress > 0.32 && progress < 0.85) {
    const spT = (progress - 0.32) / 0.53;
    drawLayeredHalo(ctx, bx, by + 20, 44 * (1 - spT * 0.5), 34 * (1 - spT * 0.5), 249, 115, 22, 0.58, 3);
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI * 0.1 + (i / 12) * Math.PI * 1.4;
      const d = 12 + spT * (65 + (i % 3) * 24);
      drawPixelSpark(ctx, bx + Math.cos(ang) * d, by + 22 + Math.sin(ang) * d + spT * 32, 3, '#fb923c', '#fef08a');
    }
  }
}

// 26. zhenjia_48h_meeting: Giant wall clock spinning furiously (`48:00`) + pile of red debt-collector banners (`还钱!`) + floating `Zzz` over stacked meeting agendas
function drawZhenjia48hMeeting(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress, targetX, targetY } = gag;
  ctx.fillStyle = 'rgba(20,12,28,0.42)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Giant wall clock spinning furiously at upper-center
  const clkX = 320;
  const clkY = 104;
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(clkX, clkY, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(clkX, clkY, 49, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(clkX, clkY, 42, 0, Math.PI * 2);
  ctx.fill();
  // Hour ticks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    rect(ctx, clkX + Math.cos(a) * 35 - 1, clkY + Math.sin(a) * 35 - 1, 3, 3, '#334155');
  }
  // Furiously spinning clock hands!
  const minAng = time * 26;
  const hrAng = time * 6.5;
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(clkX, clkY);
  ctx.lineTo(clkX + Math.cos(minAng) * 32, clkY + Math.sin(minAng) * 32);
  ctx.stroke();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(clkX, clkY);
  ctx.lineTo(clkX + Math.cos(hrAng) * 22, clkY + Math.sin(hrAng) * 22);
  ctx.stroke();
  // Flashing red digital readout `48:00`
  outlinedRect(ctx, clkX - 46, clkY + 46, 92, 24, '#0f172a', '#ef4444');
  drawPixelTextOutlined(ctx, '48:00', clkX, clkY + 58, '#f87171', 15, 'center', OUTLINE);

  // Red debt-collector banners (`还钱!`, `欠债还钱!`) slamming in from left & right!
  const banT = easeOutBack(clamp01((progress - 0.14) * 2.4));
  const leftX = -160 + banT * 184;
  const rightX = STAGE_W + 160 - banT * 184;
  const banners = [
    { x: leftX, y: 84, text: '还钱!', rot: -0.09 },
    { x: leftX + 16, y: 158, text: '欠债还钱!', rot: 0.06 },
    { x: leftX - 4, y: 234, text: '立刻结账!', rot: -0.05 },
    { x: rightX, y: 92, text: '还钱!', rot: 0.08 },
    { x: rightX - 16, y: 170, text: '连夜催债!', rot: -0.07 },
    { x: rightX + 4, y: 244, text: '别想溜!', rot: 0.05 },
  ];
  for (const b of banners) {
    ctx.save();
    try {
      ctx.translate(Math.round(b.x), Math.round(b.y));
      ctx.rotate(b.rot);
      outlinedRect(ctx, -64, -18, 128, 36, '#dc2626', '#fef08a', '#f87171');
      drawPixelTextOutlined(ctx, b.text, 0, 1, '#fef08a', 15, 'center', '#450a0a');
    } finally {
      ctx.restore();
    }
  }

  // Stacked towering meeting agendas beside target + floating `Zzz`
  const stackX = clamp(targetX, 190, STAGE_W - 190);
  const stackBaseY = clamp(targetY + 10, 250, 326);
  for (let i = 0; i < 6; i++) {
    const sy = stackBaseY - 12 - i * 11;
    const jx = (i % 2 === 0 ? -3 : 3);
    outlinedRect(ctx, stackX - 42 + jx, sy, 84, 10, i % 2 === 0 ? '#f8fafc' : '#e0f2fe', OUTLINE);
    if (i === 5) drawPixelTextOutlined(ctx, '第48版议程', stackX + jx, sy + 5, '#1e3a8a', 8, 'center', '#ffffff');
  }
  for (let i = 0; i < 3; i++) {
    const zPhase = (time * 1.1 + i * 0.33) % 1;
    const zx = stackX + 28 + i * 16 + Math.sin(time * 3 + i) * 6;
    const zy = stackBaseY - 76 - zPhase * 52;
    drawPixelTextOutlined(ctx, i === 2 ? 'Z' : 'z', zx, zy, '#c4b5fd', 12 + i * 4, 'center', '#3b0764');
  }
}

// 27. zhenjia_mercy_book: Giant bestseller book cover (`《我的白莲自传》`) sliding up on golden pedestal + flying dollar/coin bills & comical backstab dagger sticker
function drawZhenjiaMercyBook(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): void {
  const { progress } = gag;

  // Radiant golden bestseller spotlight halo
  ctx.fillStyle = 'rgba(24,14,42,0.44)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  drawLayeredHalo(ctx, 320, 186, 178, 128, 251, 191, 36, 0.36, 4);

  // Rotating golden sunburst rays behind book
  ctx.save();
  try {
    ctx.translate(320, 174);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + time * 0.7;
      ctx.fillStyle = 'rgba(254,240,138,0.16)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - 0.1) * 210, Math.sin(a - 0.1) * 160);
      ctx.lineTo(Math.cos(a + 0.1) * 210, Math.sin(a + 0.1) * 160);
      ctx.closePath();
      ctx.fill();
    }
  } finally {
    ctx.restore();
  }

  // Golden pedestal + Giant bestseller hardcover sliding up!
  const riseT = easeOutBack(clamp01(progress * 1.8));
  const baseY = STAGE_H + 140 - riseT * 166;

  // Golden velvet-draped pedestal
  outlinedRect(ctx, 212, baseY + 64, 216, 20, '#fbbf24', OUTLINE, '#fef08a');
  outlinedRect(ctx, 228, baseY + 84, 184, 54, '#991b1b', OUTLINE, '#dc2626');
  rect(ctx, 228, baseY + 84, 184, 6, '#fbbf24');
  drawPixelTextOutlined(ctx, '★ 全球畅销 TOP 1 ★', 320, baseY + 108, '#fef08a', 12, 'center', '#450a0a');

  // Giant hardcover pixel book (`《我的白莲自传》`)
  const bookX = 248;
  const bookY = baseY - 120;
  // White page edge & spine
  outlinedRect(ctx, bookX + 12, bookY - 6, 138, 184, '#f8fafc', OUTLINE);
  outlinedRect(ctx, bookX, bookY, 144, 184, '#fff1f2', OUTLINE, '#ffffff');
  rect(ctx, bookX, bookY, 18, 184, '#fbbf24');
  // Gold ornamental frame on book cover
  fillPixelBorder(ctx, bookX + 24, bookY + 8, 112, 168, '#f59e0b', 2);

  // Cute pastel pixel lotus flower emblem on cover
  const lx = bookX + 80;
  const ly = bookY + 108;
  for (const dx of [-18, -9, 0, 9, 18]) {
    const h = 24 - Math.abs(dx) * 0.55;
    outlinedRect(ctx, lx + dx - 6, ly - h, 12, h, dx === 0 ? '#f472b6' : '#fbcfe8', '#9d174d', '#ffffff');
  }
  rect(ctx, lx - 22, ly, 44, 5, '#4ade80');

  // Book title
  drawPixelTextOutlined(ctx, '《我的白莲', lx, bookY + 34, '#be185d', 15, 'center', '#ffffff');
  drawPixelTextOutlined(ctx, '自传》', lx, bookY + 56, '#be185d', 16, 'center', '#ffffff');
  drawPixelTextOutlined(ctx, '心慈手软·含泪大卖', lx, bookY + 148, '#b45309', 10, 'center', '#fffbeb');

  // Comical backstab dagger sticker slapping onto top-right corner of cover!
  if (progress > 0.42) {
    const stS = easeOutBack((progress - 0.42) * 3.6);
    ctx.save();
    try {
      ctx.translate(bookX + 132, bookY + 26);
      ctx.rotate(0.22);
      ctx.scale(stS, stS);
      drawComicStarburst(ctx, 0, 0, 34, 24, 10, '#fef08a', '#dc2626', 0);
      // Pixel cartoon dagger icon
      outlinedRect(ctx, -14, -4, 18, 6, '#cbd5e1', OUTLINE, '#ffffff'); // blade
      outlinedRect(ctx, 4, -8, 4, 14, '#fbbf24', OUTLINE); // crossguard
      outlinedRect(ctx, 8, -3, 10, 5, '#78350f', OUTLINE); // hilt
      drawPixelTextOutlined(ctx, '背刺附赠!', 0, 15, '#dc2626', 9, 'center', '#ffffff');
    } finally {
      ctx.restore();
    }
  }

  // Flying green dollar/cash bills & spinning gold coins raining around pedestal!
  for (let i = 0; i < 14; i++) {
    const cx = 42 + ((i * 46 + Math.sin(time * 3 + i) * 26) % (STAGE_W - 84));
    const cy = ((i * 52 + time * 72) % (STAGE_H + 30)) - 15;
    if (i % 2 === 0) {
      ctx.save();
      try {
        ctx.translate(Math.round(cx), Math.round(cy));
        ctx.rotate(Math.sin(time * 5 + i) * 0.5);
        outlinedRect(ctx, -11, -6, 22, 12, '#22c55e', '#14532d', '#86efac');
        drawPixelTextOutlined(ctx, '$', 0, 1, '#fef08a', 10, 'center', '#14532d');
      } finally {
        ctx.restore();
      }
    } else {
      const spinW = Math.max(3, Math.round(Math.abs(Math.cos(time * 7 + i)) * 9));
      outlinedRect(ctx, cx - spinW, cy - 8, spinW * 2, 16, '#fbbf24', '#92400e', '#fef08a');
    }
  }
}

// ============================================================================
// Master Dispatcher (27 Unique Gaokao + Zhenjia Death Gags)
// ============================================================================

export function drawGaokaoOrZhenjiaDeathGag(
  ctx: CanvasRenderingContext2D,
  gag: DeathGagContext,
  time: number
): boolean {
  if (!gag?.deathId) return false;
  let matched = true;
  ctx.save();
  try {
    const safeTime = Number.isFinite(time) ? Math.max(0, time) : 0;
    const clampedGag: DeathGagContext = {
      ...gag,
      progress: clamp01(gag.progress),
      targetX: Number.isFinite(gag.targetX) ? gag.targetX : STAGE_W * 0.5,
      targetY: Number.isFinite(gag.targetY) ? gag.targetY : STAGE_H * 0.72,
    };

    switch (clampedGag.deathId) {
      // 13 Gaokao bespoke death gags
      case 'gaokao_eavesdrop_zap':
        drawGaokaoEavesdropZap(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_tell_mom':
        drawGaokaoTellMom(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_too_honest':
        drawGaokaoTooHonest(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_gate_explode':
        drawGaokaoGateExplode(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_muscle_memory':
        drawGaokaoMuscleMemory(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_zero_showoff':
        drawGaokaoZeroShowoff(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_too_close':
        drawGaokaoTooClose(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_rain_search':
        drawGaokaoRainSearch(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_leak_pact':
        drawGaokaoLeakPact(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_smash_vanity':
        drawGaokaoSmashVanity(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_hesitate_stage':
        drawGaokaoHesitateStage(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_tear_letter':
        drawGaokaoTearLetter(ctx, clampedGag, safeTime);
        break;
      case 'gaokao_no_reconcile':
        drawGaokaoNoReconcile(ctx, clampedGag, safeTime);
        break;

      // 14 Zhenjia bespoke death gags
      case 'zhenjia_push_bunny':
        drawZhenjiaPushBunny(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_flood_tears':
        drawZhenjiaFloodTears(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_poison_coffee':
        drawZhenjiaPoisonCoffee(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_show_photo':
        drawZhenjiaShowPhoto(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_ppt_blind':
        drawZhenjiaPptBlind(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_blame_no_proof':
        drawZhenjiaBlameNoProof(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_strike_early':
        drawZhenjiaStrikeEarly(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_bribe_witness':
        drawZhenjiaBribeWitness(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_peacock_infarct':
        drawZhenjiaPeacockInfarct(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_spoiler_remote':
        drawZhenjiaSpoilerRemote(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_kneel_defeat':
        drawZhenjiaKneelDefeat(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_give_mic_bunny':
        drawZhenjiaGiveMicBunny(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_48h_meeting':
        drawZhenjia48hMeeting(ctx, clampedGag, safeTime);
        break;
      case 'zhenjia_mercy_book':
        drawZhenjiaMercyBook(ctx, clampedGag, safeTime);
        break;

      default:
        matched = false;
        break;
    }
  } finally {
    ctx.restore();
  }
  return matched;
}
