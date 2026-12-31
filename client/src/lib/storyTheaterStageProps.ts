// ============================================================================
// Guardian-Tales-Style Furry Pixel Stage — Koi-Density Depth Props & Atmosphere
// 640×360 logical coordinates (rendered at 2× crisp 1280×720).
// Strictly zero canvas blur filters — crisp #120b1e pixel outlines, integer
// micro-pixel highlights, and concentric translucent alpha glows/cones only.
// ============================================================================

import type { StoryBookId, StoryStageTheme } from './storyTheaterTypes';

const STAGE_W = 640;
const STAGE_H = 360;
const OUTLINE = '#120b1e';

export interface StageDepthProp {
  y: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

// ============================================================================
// Low-Level Micro-Pixel Primitives (Crisp, Zero Blur, 60fps Lightweight)
// ============================================================================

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

function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 0.3
): void {
  ctx.fillStyle = `rgba(14,8,26,${alpha.toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(Math.round(cx), Math.round(cy), Math.round(rx), Math.round(ry), 0, 0, Math.PI * 2);
  ctx.fill();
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
  for (let i = layers; i >= 1; i--) {
    const frac = i / layers;
    const alpha = (maxAlpha / layers) * (1.25 - frac * 0.5);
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

function drawSlantedShaft(
  ctx: CanvasRenderingContext2D,
  topX: number,
  topW: number,
  botX: number,
  botW: number,
  topY: number,
  botY: number,
  r: number,
  g: number,
  b: number,
  maxAlpha: number,
  layers = 3
): void {
  for (let i = layers; i >= 1; i--) {
    const frac = i / layers;
    const alpha = (maxAlpha / layers) * (1.18 - frac * 0.42);
    const tw = topW * frac;
    const bw = botW * frac;
    const tx0 = topX + (topW - tw) * 0.5;
    const bx0 = botX + (botW - bw) * 0.5;
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(tx0, topY);
    ctx.lineTo(tx0 + tw, topY);
    ctx.lineTo(bx0 + bw, botY);
    ctx.lineTo(bx0, botY);
    ctx.closePath();
    ctx.fill();
  }
}

function drawCrossGlint(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  arm: number,
  color: string
): void {
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  const a = Math.max(1, Math.round(arm));
  ctx.fillStyle = color;
  ctx.fillRect(rx - a, ry, a * 2 + 1, 1);
  ctx.fillRect(rx, ry - a, 1, a * 2 + 1);
  ctx.fillRect(rx, ry, 1, 1);
}

function drawTinyStencil(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  outlineColor = OUTLINE
): void {
  ctx.save();
  try {
    ctx.font = 'bold 8px "Microsoft YaHei", "PingFang SC", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const rx = Math.round(x);
    const ry = Math.round(y);
    ctx.fillStyle = outlineColor;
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
// Stage-Specific Koi-Density Depth Prop Builders (All 17 Stages)
// ============================================================================

function drawBedroomStudyChair(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  drawContactShadow(ctx, x, y + 2, 22, 6, 0.34);
  // 5-star rolling caster base
  rect(ctx, x - 16, y - 3, 32, 3, '#334155');
  outlinedRect(ctx, x - 18, y - 2, 5, 4, '#1e293b', OUTLINE, '#64748b');
  outlinedRect(ctx, x + 13, y - 2, 5, 4, '#1e293b', OUTLINE, '#64748b');
  outlinedRect(ctx, x - 2, y - 1, 5, 4, '#1e293b', OUTLINE, '#64748b');
  // Gas-lift center stem
  outlinedRect(ctx, x - 3, y - 16, 6, 13, '#475569', OUTLINE, '#94a3b8');
  // Padded seat underside rim
  outlinedRect(ctx, x - 18, y - 22, 36, 8, '#4c1d95', OUTLINE, '#7c3aed');
  // Curved ergonomic armrests
  outlinedRect(ctx, x - 22, y - 34, 5, 16, '#3b0764', OUTLINE, '#6d28d9');
  outlinedRect(ctx, x + 17, y - 34, 5, 16, '#3b0764', OUTLINE, '#6d28d9');
  // Cozy velvet chair backrest (catching cyan tablet & warm amber lamp rim light!)
  outlinedRect(ctx, x - 16, y - 48, 32, 28, '#581c87', OUTLINE, '#a78bfa');
  rect(ctx, x - 13, y - 45, 26, 20, '#6b21a8');
  // Tufted stitch lines & glowing top rim highlights
  rect(ctx, x - 10, y - 36, 20, 1, '#4c1d95');
  rect(ctx, x - 14, y - 47, 13, 2, '#7dd3fc'); // subtle cyan tablet rim
  rect(ctx, x + 1, y - 47, 13, 2, '#fde047'); // subtle warm lamp rim
  // Soft headrest cushion band
  outlinedRect(ctx, x - 11, y - 53, 22, 6, '#7c3aed', OUTLINE, '#ddd6fe');
}

function drawBedroomOttomanAndSlippers(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  drawContactShadow(ctx, x - 4, y + 4, 38, 10, 0.36);
  // Turned wooden stub legs
  outlinedRect(ctx, x - 28, y - 3, 6, 7, '#5c3c2e', OUTLINE, '#855844');
  outlinedRect(ctx, x + 14, y - 3, 6, 7, '#5c3c2e', OUTLINE, '#855844');
  // Plush knitted plum ottoman body
  outlinedRect(ctx, x - 34, y - 24, 58, 22, '#6d28d9', OUTLINE, '#c4b5fd');
  rect(ctx, x - 32, y - 16, 54, 12, '#5b21b6');
  // Braided knit texture ribs
  for (let kx = x - 28; kx <= x + 18; kx += 8) {
    rect(ctx, kx, y - 22, 3, 18, '#7c3aed');
    rect(ctx, kx + 1, y - 21, 1, 14, '#a78bfa');
  }
  // Top button tufts
  rect(ctx, x - 18, y - 20, 3, 3, '#fef08a');
  rect(ctx, x + 6, y - 20, 3, 3, '#fef08a');
  // Cozy folded amber plaid throw draped over right corner
  outlinedRect(ctx, x + 2, y - 25, 22, 16, '#f59e0b', OUTLINE, '#fef08a');
  rect(ctx, x + 6, y - 24, 3, 14, '#b45309');
  rect(ctx, x + 14, y - 24, 3, 14, '#b45309');
  rect(ctx, x + 3, y - 18, 20, 3, '#dc2626');

  // Pair of cute fluffy snow-fox house slippers parked right beside ottoman
  const drawSlipper = (sx: number, sy: number) => {
    drawContactShadow(ctx, sx + 6, sy + 5, 9, 3, 0.28);
    outlinedRect(ctx, sx, sy, 13, 6, '#f8fafc', OUTLINE, '#ffffff');
    rect(ctx, sx + 2, sy + 2, 5, 3, '#f472b6'); // cozy pink lining
    // Cute tiny fox ears on toe
    outlinedRect(ctx, sx + 8, sy - 3, 3, 3, '#f8fafc', OUTLINE);
    outlinedRect(ctx, sx + 11, sy - 3, 3, 3, '#f8fafc', OUTLINE);
    rect(ctx, sx + 10, sy + 2, 2, 1, '#1e293b'); // sleepy eye stitch
  };
  drawSlipper(x + 28, y - 1);
  drawSlipper(x + 42, y + 3);
}

function drawSchoolStonePlanter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  seed: number
): void {
  drawContactShadow(ctx, x, y + 5, 38, 10, 0.32);
  // Carved stepped stone pedestal & planter box
  outlinedRect(ctx, x - 34, y - 3, 68, 8, '#cbd5e1', OUTLINE, '#f8fafc');
  outlinedRect(ctx, x - 30, y - 26, 60, 23, '#e2e8f0', OUTLINE, '#ffffff');
  // Carved recessed relief panels & academy gold diamond emblem
  outlinedRect(ctx, x - 24, y - 21, 48, 14, '#cbd5e1', '#64748b', '#f1f5f9');
  outlinedRect(ctx, x - 5, y - 17, 10, 6, '#fbbf24', '#92400e', '#fef08a');
  // Wide molded top lip
  outlinedRect(ctx, x - 35, y - 32, 70, 7, '#f1f5f9', OUTLINE, '#ffffff');
  // Rich dark soil line
  rect(ctx, x - 29, y - 34, 58, 3, '#451a03');

  // Swaying seasonal autumn foliage & blossoming shrub clusters
  const sway = Math.sin(time * 2.2 + seed) * 2.2;
  const bushes = [
    { dx: -20, dy: -42, r: 14, c: '#15803d', hi: '#4ade80' },
    { dx: 18, dy: -41, r: 13, c: '#166534', hi: '#4ade80' },
    { dx: -4, dy: -49, r: 16, c: '#b91c1c', hi: '#f97316' },
    { dx: 10, dy: -47, r: 12, c: '#ea580c', hi: '#fbbf24' },
    { dx: -14, dy: -47, r: 11, c: '#dc2626', hi: '#f87171' },
  ];
  for (const b of bushes) {
    const bx = Math.round(x + b.dx + sway * (b.dy < -44 ? 1 : 0.6));
    const by = Math.round(y + b.dy);
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(bx, by, b.r + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.c;
    ctx.beginPath();
    ctx.arc(bx, by, b.r, 0, Math.PI * 2);
    ctx.fill();
    // Crisp micro-pixel blossom & leaf highlights
    rect(ctx, bx - 4, by - Math.round(b.r * 0.55), 5, 3, b.hi);
    rect(ctx, bx + 2, by - 2, 3, 3, '#fef08a');
  }
  // Tiny blooming autumn cosmos & fallen maple leaves at base
  rect(ctx, x - 26, y + 4, 5, 3, '#ef4444');
  rect(ctx, x + 22, y + 5, 4, 3, '#f97316');
  rect(ctx, x + 32, y + 1, 5, 3, '#fbbf24');
}

function drawExamTeacherLectern(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  drawContactShadow(ctx, x, y + 3, 44, 8, 0.28);
  // Oak lectern base & front panel
  outlinedRect(ctx, x - 38, y - 34, 76, 36, '#92400e', OUTLINE, '#d97706');
  outlinedRect(ctx, x - 32, y - 28, 64, 24, '#78350f', '#451a03', '#b45309');
  // Gold academy emblem plaque centered on front
  outlinedRect(ctx, x - 12, y - 21, 24, 10, '#f59e0b', '#451a03', '#fef08a');
  rect(ctx, x - 7, y - 17, 14, 2, '#78350f');
  // Beveled desktop lip
  outlinedRect(ctx, x - 42, y - 40, 84, 7, '#b45309', OUTLINE, '#fbbf24');
  // Sealed exam paper envelope stack & wooden pointer
  outlinedRect(ctx, x - 26, y - 44, 24, 5, '#fef3c7', OUTLINE, '#ffffff');
  rect(ctx, x - 22, y - 42, 16, 1, '#dc2626'); // red seal strip
  outlinedRect(ctx, x + 8, y - 43, 24, 3, '#e0a96d', OUTLINE, '#fef3c7'); // pointer stick
  rect(ctx, x + 2, y - 43, 4, 3, '#ef4444'); // red grading pen cap
}

function drawExamForegroundDesk(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  mirror: boolean
): void {
  drawContactShadow(ctx, x, y + 5, 46, 10, 0.3);
  // Chair back peeking slightly behind foreground desk edge
  const chairX = mirror ? x - 6 : x + 6;
  outlinedRect(ctx, chairX - 18, y - 50, 36, 14, '#a16207', OUTLINE, '#eab308');
  rect(ctx, chairX - 15, y - 36, 4, 24, '#64748b');
  rect(ctx, chairX + 11, y - 36, 4, 24, '#64748b');

  // Steel tubular desk legs + modesty crossbar
  outlinedRect(ctx, x - 38, y - 24, 5, 27, '#475569', OUTLINE, '#94a3b8');
  outlinedRect(ctx, x + 33, y - 24, 5, 27, '#475569', OUTLINE, '#94a3b8');
  rect(ctx, x - 34, y - 11, 68, 3, '#334155');
  // Open bookcubby drawer beneath tabletop
  outlinedRect(ctx, x - 34, y - 26, 68, 12, '#78350f', OUTLINE, '#92400e');
  rect(ctx, x - 28, y - 23, 24, 6, '#3b82f6'); // reference textbook spine
  rect(ctx, x + 4, y - 22, 18, 5, '#fef3c7'); // notebook

  // Detailed beveled wooden desktop
  outlinedRect(ctx, x - 42, y - 42, 84, 18, '#c2854c', OUTLINE, '#f0c48b');
  rect(ctx, x - 40, y - 27, 80, 3, '#9a5f32');

  // Crisp exam paper sheet with printed columns + answer bubbles
  const paperX = mirror ? x - 8 : x - 28;
  outlinedRect(ctx, paperX, y - 39, 34, 13, '#ffffff', '#64748b');
  rect(ctx, paperX + 4, y - 36, 14, 2, '#94a3b8');
  rect(ctx, paperX + 20, y - 36, 10, 2, '#ef4444'); // red header stamp
  rect(ctx, paperX + 4, y - 32, 26, 1, '#cbd5e1');
  rect(ctx, paperX + 4, y - 29, 22, 1, '#cbd5e1');

  // Transparent stationery pouch / pencil case + 2B pencil & eraser
  const caseX = mirror ? x - 36 : x + 12;
  outlinedRect(ctx, caseX, y - 38, 22, 9, '#bae6fd', '#0284c7', '#f0f9ff');
  rect(ctx, caseX + 2, y - 35, 16, 2, '#16a34a'); // 2B pencil inside
  rect(ctx, caseX + 4, y - 32, 8, 2, '#f8fafc'); // white eraser
  rect(ctx, caseX + 18, y - 37, 3, 2, '#fbbf24'); // zipper pull
}

function drawMidnightDeskChairCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rimCol: string,
  accentCol: string
): void {
  drawContactShadow(ctx, x, y + 6, 34, 9, 0.42);
  // Heavy rolling star base & casters
  rect(ctx, x - 24, y - 2, 48, 4, '#1e293b');
  outlinedRect(ctx, x - 26, y, 6, 5, '#0f172a', OUTLINE, '#475569');
  outlinedRect(ctx, x + 20, y, 6, 5, '#0f172a', OUTLINE, '#475569');
  outlinedRect(ctx, x - 4, y - 16, 8, 15, '#334155', OUTLINE, '#64748b');
  // Contoured gaming/executive seat & padded side wings
  outlinedRect(ctx, x - 24, y - 25, 48, 10, '#1e293b', OUTLINE, '#475569');
  outlinedRect(ctx, x - 28, y - 46, 7, 22, '#0f172a', OUTLINE, '#334155');
  outlinedRect(ctx, x + 21, y - 46, 7, 22, '#0f172a', OUTLINE, '#334155');
  // High-back silhouette with crisp story-matched monitor rim light
  outlinedRect(ctx, x - 22, y - 74, 44, 50, '#111827', OUTLINE, rimCol);
  rect(ctx, x - 18, y - 68, 36, 40, '#1e293b');
  // Accent racing/stitch stripes & ergonomic headrest cushion
  rect(ctx, x - 16, y - 66, 3, 34, accentCol);
  rect(ctx, x + 13, y - 66, 3, 34, accentCol);
  outlinedRect(ctx, x - 14, y - 70, 28, 11, '#0f172a', OUTLINE, rimCol);
  rect(ctx, x - 8, y - 66, 16, 2, accentCol);
}

function drawMidnightServerTower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  bookId?: StoryBookId
): void {
  const isZhenjia = bookId === 'zhenjiaqianjin';
  const isMoshi = bookId === 'moshi';
  const ledA = isZhenjia ? '#c084fc' : isMoshi ? '#f97316' : '#38bdf8';
  const ledB = isZhenjia ? '#fbbf24' : isMoshi ? '#ef4444' : '#34d399';
  const haloRgb: [number, number, number] = isZhenjia
    ? [192, 132, 252]
    : isMoshi
      ? [249, 115, 22]
      : [56, 189, 248];

  drawContactShadow(ctx, x, y + 6, 36, 10, 0.44);
  // Bundled power conduit trailing from tower base
  rect(ctx, x - 38, y + 2, 16, 3, '#0f172a');
  rect(ctx, x - 36, y + 3, 12, 1, '#334155');

  // Heavy dark brushed-steel server rack chassis
  outlinedRect(ctx, x - 26, y - 82, 52, 86, '#0f172a', OUTLINE, '#334155');
  rect(ctx, x - 23, y - 79, 46, 80, '#161f33');
  // Rack unit blades & ventilation grilles
  for (let i = 0; i < 4; i++) {
    const by = y - 74 + i * 19;
    outlinedRect(ctx, x - 20, by, 40, 15, '#1e293b', '#090d16', '#334155');
    for (let vx = x - 17; vx <= x + 1; vx += 4) {
      rect(ctx, vx, by + 4, 2, 7, '#090d16');
    }
    // Animated blinking telemetry LEDs
    const blink1 = Math.sin(time * (5 + i * 1.7) + i * 2.3) > -0.15;
    const blink2 = Math.cos(time * (4.2 + i * 1.3) + i) > 0.1;
    rect(ctx, x + 7, by + 5, 4, 3, blink1 ? ledA : '#1e293b');
    rect(ctx, x + 13, by + 5, 4, 3, blink2 ? ledB : '#1e293b');
  }
  // Vertical edge light bar
  const barGlow = 0.65 + 0.35 * Math.sin(time * 3.8);
  drawLayeredHalo(ctx, x - 22, y - 40, 16, 36, haloRgb[0], haloRgb[1], haloRgb[2], 0.24 * barGlow, 3);
  rect(ctx, x - 22, y - 76, 2, 72, ledA);
  // Status glow halo on floor
  drawLayeredHalo(ctx, x - 8, y + 3, 30, 8, haloRgb[0], haloRgb[1], haloRgb[2], 0.18, 2);
}

function drawRainyStreetBollard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  seed: number
): void {
  // Wet reflective puddle & expanding animated splash rings around base
  drawContactShadow(ctx, x, y + 4, 26, 8, 0.38);
  const phase = (time * 1.9 + seed) % 1;
  ctx.strokeStyle = `rgba(186,230,253,${(0.6 * (1 - phase)).toFixed(2)})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x + (seed > 0.5 ? -10 : 12), y + 4, 4 + phase * 18, 2 + phase * 6, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Cast-iron hexagonal flanged base
  outlinedRect(ctx, x - 12, y - 4, 24, 7, '#1e293b', OUTLINE, '#64748b');
  // Main cast-iron cylindrical post
  outlinedRect(ctx, x - 8, y - 46, 16, 42, '#1e293b', OUTLINE, '#475569');
  // Glossy wet vertical specular streak
  rect(ctx, x - 5, y - 44, 2, 38, '#64748b');
  rect(ctx, x - 5, y - 40, 1, 14, '#bae6fd');
  // Bright dual yellow reflective safety bands catching headlight/lamp glow
  outlinedRect(ctx, x - 8, y - 38, 16, 6, '#facc15', OUTLINE, '#fef9c3');
  outlinedRect(ctx, x - 8, y - 26, 16, 5, '#facc15', OUTLINE, '#fef9c3');
  drawLayeredHalo(ctx, x, y - 32, 16, 12, 250, 204, 21, 0.18, 2);
  // Domed cast-iron finial cap
  outlinedRect(ctx, x - 10, y - 50, 20, 5, '#334155', OUTLINE, '#94a3b8');
  outlinedRect(ctx, x - 6, y - 55, 12, 5, '#334155', OUTLINE, '#e0f2fe');
  // Tiny bouncing splash ticks on cap & ground
  const sp = (time * 6 + seed * 5) % 1;
  if (sp < 0.5) {
    rect(ctx, x - 3, y - 58 - sp * 6, 2, 2, '#e0f2fe');
    rect(ctx, x + 11, y + 1 - sp * 5, 2, 2, '#bae6fd');
  }
}

function drawBackstageVelvetStool(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  drawContactShadow(ctx, x, y + 4, 30, 8, 0.36);
  // Gilded curved cabriole legs + gold stretcher bar
  outlinedRect(ctx, x - 20, y - 24, 5, 28, '#d97706', OUTLINE, '#fef08a');
  outlinedRect(ctx, x + 15, y - 24, 5, 28, '#d97706', OUTLINE, '#fef08a');
  outlinedRect(ctx, x - 16, y - 9, 32, 3, '#b45309', OUTLINE, '#fde047');
  // Ornate gilded seat apron
  outlinedRect(ctx, x - 24, y - 29, 48, 7, '#f59e0b', OUTLINE, '#fef08a');
  // Plush tufted crimson-velvet cushion
  outlinedRect(ctx, x - 26, y - 41, 52, 13, '#9f1239', OUTLINE, '#fb7185');
  rect(ctx, x - 22, y - 39, 44, 5, '#be123c');
  rect(ctx, x - 12, y - 36, 3, 3, '#fef08a');
  rect(ctx, x + 9, y - 36, 3, 3, '#fef08a');
  // Draped champagne silk scarf corner
  outlinedRect(ctx, x + 8, y - 40, 14, 18, '#fef3c7', OUTLINE, '#ffffff');
  rect(ctx, x + 11, y - 26, 8, 2, '#f59e0b');
}

function drawBackstageBouquetStand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number
): void {
  drawContactShadow(ctx, x, y + 5, 28, 8, 0.35);
  // Gilded tripod stand legs
  outlinedRect(ctx, x - 16, y - 34, 4, 38, '#d97706', OUTLINE, '#fef08a');
  outlinedRect(ctx, x + 12, y - 34, 4, 38, '#d97706', OUTLINE, '#fef08a');
  outlinedRect(ctx, x - 2, y - 38, 4, 40, '#b45309', OUTLINE, '#fde047');
  // Fluted porcelain & gold urn
  outlinedRect(ctx, x - 15, y - 50, 30, 18, '#f8fafc', '#b45309', '#ffffff');
  rect(ctx, x - 15, y - 42, 30, 3, '#fbbf24');
  // Cascading satin gold ribbon bow & card
  outlinedRect(ctx, x - 8, y - 36, 16, 6, '#fbbf24', OUTLINE, '#fef08a');
  outlinedRect(ctx, x - 6, y - 30, 5, 11, '#f59e0b', OUTLINE);
  outlinedRect(ctx, x + 2, y - 30, 5, 11, '#f59e0b', OUTLINE);
  // Lush bouquet foliage & glowing roses
  const glow = 0.78 + 0.22 * Math.sin(time * 3.8);
  drawLayeredHalo(ctx, x, y - 62, 34 * glow, 24 * glow, 254, 240, 138, 0.24, 3);
  const leaves = [
    [-20, -54],
    [16, -54],
    [-16, -66],
    [14, -66],
    [0, -72],
  ];
  for (const [lx, ly] of leaves) {
    outlinedRect(ctx, x + lx, y + ly, 8, 6, '#15803d', OUTLINE, '#4ade80');
  }
  const roses = [
    [-14, -60, '#e11d48', '#fda4af'],
    [8, -60, '#f43f5e', '#fecdd3'],
    [-3, -68, '#be123c', '#fda4af'],
    [-10, -70, '#fb7185', '#ffe4e6'],
    [6, -70, '#f472b6', '#fbcfe8'],
    [-2, -56, '#e11d48', '#fda4af'],
  ] as const;
  for (const [rx, ry, c, hi] of roses) {
    outlinedRect(ctx, x + rx, y + ry, 9, 8, c, OUTLINE, hi);
  }
  // Tiny twinkling fairy lights woven into bouquet
  if (Math.sin(time * 6) > 0) drawCrossGlint(ctx, x - 12, y - 64, 3, '#fef9c3');
  if (Math.cos(time * 5.2) > 0) drawCrossGlint(ctx, x + 11, y - 67, 3, '#ffffff');
}

function drawBanquetForegroundTable(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  seed: number
): void {
  drawContactShadow(ctx, x, y + 6, 56, 14, 0.36);
  // Floor-length pleated ivory & crimson tablecloth drape
  outlinedRect(ctx, x - 48, y - 28, 96, 32, '#f8fafc', OUTLINE, '#ffffff');
  // Vertical fabric folds
  for (let fx = x - 40; fx <= x + 36; fx += 12) {
    rect(ctx, fx, y - 24, 4, 27, '#e2e8f0');
  }
  // Embroidered crimson valance + gold tassel hem
  outlinedRect(ctx, x - 50, y - 30, 100, 11, '#9f1239', OUTLINE, '#e11d48');
  rect(ctx, x - 48, y - 20, 96, 2, '#fbbf24');
  for (let tx = x - 44; tx <= x + 44; tx += 10) {
    rect(ctx, tx, y - 18, 2, 3, '#fde047');
  }
  // Oval linen tabletop with shimmering gold runner
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.ellipse(x, y - 30, 54, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.ellipse(x, y - 30, 51, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  // Embroidered gold table runner across center
  outlinedRect(ctx, x - 44, y - 33, 88, 6, '#f59e0b', '#92400e', '#fef08a');
  // Sparkling crystal champagne flutes (left & right)
  const drawFlute = (fx: number, fy: number) => {
    rect(ctx, fx - 2, fy + 4, 5, 1, '#cbd5e1'); // base
    rect(ctx, fx, fy, 1, 4, '#e2e8f0'); // stem
    outlinedRect(ctx, fx - 2, fy - 9, 5, 9, '#fef08a', '#64748b', '#ffffff');
    const by = fy - 2 - ((time * 14 + fx) % 8);
    rect(ctx, fx, by, 1, 1, '#ffffff');
  };
  drawFlute(x - 28, y - 34);
  drawFlute(x - 19, y - 32);
  drawFlute(x + 22, y - 33);
  drawFlute(x + 31, y - 35);
  // Gilded porcelain rose centerpiece
  outlinedRect(ctx, x - 8, y - 42, 16, 11, '#fbbf24', OUTLINE, '#fef08a');
  outlinedRect(ctx, x - 11, y - 48, 8, 7, '#e11d48', OUTLINE, '#fda4af');
  outlinedRect(ctx, x + 3, y - 48, 8, 7, '#f43f5e', OUTLINE, '#fecdd3');
  outlinedRect(ctx, x - 4, y - 53, 9, 8, '#be123c', OUTLINE, '#fb7185');
  drawLayeredHalo(ctx, x, y - 46, 22, 16, 254, 240, 138, 0.2, 2);
  if (Math.sin(time * 5 + seed) > 0.35) {
    drawCrossGlint(ctx, x - 28, y - 42, 3, '#ffffff');
  }
}

function drawAirportStanchionAndSuitcase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number
): void {
  drawContactShadow(ctx, x + 6, y + 5, 42, 9, 0.3);
  // Left & Right Brass Velvet Stanchion Posts
  const drawPost = (px: number) => {
    outlinedRect(ctx, px - 7, y - 2, 14, 5, '#b45309', OUTLINE, '#fef08a');
    outlinedRect(ctx, px - 2, y - 42, 4, 40, '#f59e0b', OUTLINE, '#fef9c3');
    outlinedRect(ctx, px - 4, y - 47, 8, 6, '#fbbf24', OUTLINE, '#ffffff');
  };
  drawPost(x - 24);
  drawPost(x + 28);
  // Draped crimson velvet rope between posts
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 21, y - 36);
  ctx.quadraticCurveTo(x + 2, y - 20, x + 25, y - 36);
  ctx.stroke();
  ctx.strokeStyle = '#be123c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 21, y - 36);
  ctx.quadraticCurveTo(x + 2, y - 20, x + 25, y - 36);
  ctx.stroke();

  // Gleaming rolling carry-on suitcase parked right beside stanchion
  const sx = x + 4;
  // Telescoping aluminum handle
  rect(ctx, sx - 6, y - 54, 2, 20, '#cbd5e1');
  rect(ctx, sx + 5, y - 54, 2, 20, '#cbd5e1');
  outlinedRect(ctx, sx - 7, y - 57, 15, 4, '#334155', OUTLINE, '#94a3b8');
  // Caster wheels
  outlinedRect(ctx, sx - 11, y - 1, 5, 5, '#1e293b', OUTLINE, '#64748b');
  outlinedRect(ctx, sx + 7, y - 1, 5, 5, '#1e293b', OUTLINE, '#64748b');
  // Hard-shell sky-navy ribbed suitcase body
  outlinedRect(ctx, sx - 14, y - 35, 29, 34, '#0284c7', OUTLINE, '#7dd3fc');
  for (let rx = sx - 9; rx <= sx + 9; rx += 6) {
    rect(ctx, rx, y - 32, 2, 28, '#0369a1');
    rect(ctx, rx + 2, y - 32, 1, 28, '#38bdf8');
  }
  // Corner bumper guards & destination stickers
  rect(ctx, sx - 14, y - 35, 4, 4, '#fbbf24');
  rect(ctx, sx + 11, y - 35, 4, 4, '#fbbf24');
  outlinedRect(ctx, sx - 9, y - 24, 10, 6, '#fef08a', '#92400e'); // boarding sticker
  outlinedRect(ctx, sx + 2, y - 16, 9, 5, '#f43f5e', '#881337'); // priority tag
  // Fluttering paper baggage tag hanging from handle
  const sway = Math.round(Math.sin(time * 3.5) * 1.5);
  outlinedRect(ctx, sx + 8 + sway, y - 48, 7, 10, '#fef9c3', '#92400e');
  rect(ctx, sx + 9 + sway, y - 44, 5, 2, '#ef4444');
}

function drawAirportRightStanchion(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  drawContactShadow(ctx, x, y + 4, 24, 6, 0.28);
  // Velvet rope trailing gracefully off right edge
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x + 3, y - 36);
  ctx.quadraticCurveTo(x + 28, y - 24, STAGE_W + 4, y - 34);
  ctx.stroke();
  ctx.strokeStyle = '#be123c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 3, y - 36);
  ctx.quadraticCurveTo(x + 28, y - 24, STAGE_W + 4, y - 34);
  ctx.stroke();
  // Brass post with sleek illuminated mini-sign topper
  outlinedRect(ctx, x - 8, y - 2, 16, 5, '#b45309', OUTLINE, '#fef08a');
  outlinedRect(ctx, x - 2, y - 46, 4, 44, '#f59e0b', OUTLINE, '#fef9c3');
  outlinedRect(ctx, x - 16, y - 62, 32, 16, '#0f172a', '#fbbf24', '#334155');
  rect(ctx, x - 12, y - 57, 16, 3, '#38bdf8');
  rect(ctx, x - 12, y - 51, 22, 2, '#fef08a');
}

function drawMansionMingVasePlinth(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  seed: number
): void {
  drawContactShadow(ctx, x, y + 5, 30, 8, 0.34);
  // Gilded cream-marble plinth pedestal
  outlinedRect(ctx, x - 22, y - 4, 44, 8, '#e7dfd1', OUTLINE, '#ffffff');
  outlinedRect(ctx, x - 18, y - 38, 36, 34, '#f5f0e6', OUTLINE, '#ffffff');
  // Marble veins & gilded frame molding
  rect(ctx, x - 12, y - 28, 14, 1, 'rgba(180,155,130,0.45)');
  rect(ctx, x - 6, y - 16, 16, 1, 'rgba(180,155,130,0.4)');
  outlinedRect(ctx, x - 13, y - 33, 26, 24, '#f1e7d8', '#d97706', '#ffffff');
  outlinedRect(ctx, x - 22, y - 44, 44, 6, '#fbbf24', OUTLINE, '#fef9c3');

  // Ming Blue-and-White Porcelain Vase
  outlinedRect(ctx, x - 8, y - 49, 16, 5, '#f8fafc', OUTLINE); // foot ring
  outlinedRect(ctx, x - 13, y - 68, 26, 20, '#f8fafc', OUTLINE, '#ffffff'); // belly
  outlinedRect(ctx, x - 7, y - 78, 14, 10, '#f8fafc', OUTLINE, '#ffffff'); // slender neck
  outlinedRect(ctx, x - 10, y - 82, 20, 4, '#fbbf24', OUTLINE, '#fef08a'); // gilded rim
  // Cobalt-blue Ming cloud & wave bands
  rect(ctx, x - 12, y - 64, 24, 3, '#1d4ed8');
  rect(ctx, x - 10, y - 58, 6, 6, '#2563eb');
  rect(ctx, x + 2, y - 60, 7, 6, '#1e40af');
  rect(ctx, x - 6, y - 74, 12, 2, '#2563eb');
  rect(ctx, x - 9, y - 66, 2, 14, '#ffffff'); // porcelain glaze glint

  // Blooming Golden Lilies & Emerald Leaves
  const sway = Math.sin(time * 1.8 + seed) * 1.5;
  outlinedRect(ctx, x - 16, y - 92, 10, 8, '#15803d', OUTLINE, '#4ade80');
  outlinedRect(ctx, x + 7, y - 91, 10, 8, '#166534', OUTLINE, '#4ade80');
  const lilies = [
    [-11, -98],
    [7, -96],
    [-2, -104],
  ];
  for (const [lx, ly] of lilies) {
    const px = Math.round(x + lx + sway);
    const py = Math.round(y + ly);
    outlinedRect(ctx, px, py, 9, 8, '#fbbf24', OUTLINE, '#fef9c3');
    rect(ctx, px + 3, py + 3, 3, 2, '#f97316'); // lily stamen
  }
}

function drawAtticStorageTrunk(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  drawContactShadow(ctx, x, y + 5, 42, 9, 0.4);
  // Dusty dark-oak storage chest body
  outlinedRect(ctx, x - 36, y - 34, 72, 38, '#4a3022', OUTLINE, '#784c35');
  for (let py = y - 26; py <= y - 6; py += 9) {
    rect(ctx, x - 34, py, 68, 1, '#2b1b12');
  }
  // Curved dome lid with dusty highlight edge
  outlinedRect(ctx, x - 38, y - 46, 76, 13, '#5c3b29', OUTLINE, '#9c7863');
  // Tarnished brass banding straps & corner rivets
  outlinedRect(ctx, x - 26, y - 46, 6, 50, '#b45309', OUTLINE, '#fde047');
  outlinedRect(ctx, x + 20, y - 46, 6, 50, '#b45309', OUTLINE, '#fde047');
  // Central brass padlock clasp
  outlinedRect(ctx, x - 5, y - 37, 10, 12, '#d97706', OUTLINE, '#fef08a');
  rect(ctx, x - 1, y - 32, 2, 4, '#1e293b');
  // Dust patches resting along lid edge
  rect(ctx, x - 30, y - 45, 14, 2, 'rgba(203,213,225,0.45)');
  rect(ctx, x + 4, y - 45, 12, 2, 'rgba(203,213,225,0.38)');
}

function drawAtticPhotoBoxes(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  drawContactShadow(ctx, x, y + 5, 36, 9, 0.38);
  // Bottom large cardboard archive box
  outlinedRect(ctx, x - 30, y - 26, 60, 30, '#855e42', OUTLINE, '#b08463');
  outlinedRect(ctx, x - 32, y - 31, 64, 7, '#9c7150', OUTLINE, '#c99b76');
  outlinedRect(ctx, x - 10, y - 18, 20, 9, '#f1f5f9', '#475569'); // white label
  rect(ctx, x - 7, y - 15, 14, 2, '#64748b');
  rect(ctx, x - 7, y - 12, 10, 1, '#94a3b8');
  // Upper offset box with curling vintage sepia photo corner peeking out
  outlinedRect(ctx, x - 22, y - 52, 44, 21, '#78563a', OUTLINE, '#a67b56');
  rect(ctx, x - 4, y - 52, 8, 21, '#dc2626'); // tied red ribbon
  // Peeking sepia photo frame
  outlinedRect(ctx, x + 10, y - 58, 15, 12, '#fef3c7', '#451a03', '#ffffff');
  rect(ctx, x + 12, y - 56, 11, 8, '#a16207');
  rect(ctx, x + 15, y - 54, 4, 4, '#fef3c7');
}

function drawBoardroomChairBack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facingCenter: 'left' | 'right'
): void {
  drawContactShadow(ctx, x, y + 5, 32, 8, 0.42);
  // Sleek chrome pedestal stem
  outlinedRect(ctx, x - 3, y - 16, 6, 18, '#64748b', OUTLINE, '#e2e8f0');
  rect(ctx, x - 20, y + 1, 40, 3, '#475569');
  // High-back stitched obsidian-leather executive chair silhouette
  outlinedRect(ctx, x - 24, y - 76, 48, 62, '#0f172a', OUTLINE, '#64748b');
  rect(ctx, x - 20, y - 72, 40, 54, '#1e293b');
  // Horizontal luxury leather ribbing
  for (let ry = y - 64; ry <= y - 26; ry += 9) {
    rect(ctx, x - 18, ry, 36, 2, '#0f172a');
    rect(ctx, x - 18, ry + 2, 36, 1, '#334155');
  }
  // Polished chrome side spine & dramatic city-skyline rim highlight
  const rimX = facingCenter === 'right' ? x + 20 : x - 23;
  rect(ctx, rimX, y - 74, 3, 56, '#94a3b8');
  rect(ctx, x - 22, y - 76, 44, 2, '#38bdf8'); // cool dusk glass rim reflection
  // Chrome armrest arc
  outlinedRect(ctx, x - 28, y - 42, 6, 18, '#475569', OUTLINE, '#e2e8f0');
  outlinedRect(ctx, x + 22, y - 42, 6, 18, '#475569', OUTLINE, '#e2e8f0');
}

function drawBoardroomBriefingStand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number
): void {
  drawContactShadow(ctx, x, y + 4, 22, 6, 0.36);
  // Brushed chrome weighted base & twin sleek pillars
  outlinedRect(ctx, x - 16, y - 2, 32, 5, '#475569', OUTLINE, '#e2e8f0');
  outlinedRect(ctx, x - 5, y - 48, 3, 46, '#94a3b8', OUTLINE, '#f8fafc');
  outlinedRect(ctx, x + 2, y - 48, 3, 46, '#94a3b8', OUTLINE, '#f8fafc');
  // Angled obsidian-glass lectern top with glowing cyan-gold equity tablet
  outlinedRect(ctx, x - 20, y - 60, 40, 14, '#0f172a', '#64748b', '#38bdf8');
  const pulse = 0.72 + 0.28 * Math.sin(time * 4.2);
  drawLayeredHalo(ctx, x, y - 54, 22, 12, 56, 189, 248, 0.22 * pulse, 2);
  rect(ctx, x - 15, y - 57, 30, 8, '#0c4a6e');
  rect(ctx, x - 12, y - 55, 16, 2, '#fef08a');
  rect(ctx, x - 12, y - 52, 22, 2, '#38bdf8');
}

function drawBallroomChampagneTowerAndUrn(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  side: 'left' | 'right'
): void {
  drawContactShadow(ctx, x, y + 6, 48, 12, 0.38);

  // Paired white-gold floral urn tucked slightly to the outer corner
  const urnX = side === 'left' ? x - 34 : x + 34;
  outlinedRect(ctx, urnX - 10, y - 34, 20, 36, '#f8fafc', '#b45309', '#ffffff');
  rect(ctx, urnX - 10, y - 22, 20, 3, '#fbbf24');
  outlinedRect(ctx, urnX - 13, y - 38, 26, 5, '#fbbf24', OUTLINE, '#fef9c3');
  // White & blush gala roses spilling over urn
  const urnFlowers = [
    [-10, -45, '#fff1f2'],
    [2, -46, '#fbcfe8'],
    [-4, -52, '#f472b6'],
    [-11, -50, '#ffffff'],
    [5, -51, '#fef9c3'],
  ] as const;
  for (const [fx, fy, col] of urnFlowers) {
    outlinedRect(ctx, urnX + fx, y + fy, 7, 7, col, OUTLINE, '#ffffff');
  }

  // Draped midnight-violet & champagne-gold round pedestal table
  outlinedRect(ctx, x - 26, y - 28, 52, 32, '#3b1c6e', OUTLINE, '#7c3aed');
  for (let fx = x - 20; fx <= x + 18; fx += 10) {
    rect(ctx, fx, y - 24, 3, 26, '#2e1065');
  }
  rect(ctx, x - 26, y - 28, 52, 4, '#fbbf24');
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.ellipse(x, y - 28, 30, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#faf5ff';
  ctx.beginPath();
  ctx.ellipse(x, y - 28, 27, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3-Tier Sparkling Champagne Glass Pyramid
  const glow = 0.82 + 0.18 * Math.sin(time * 4.5 + (side === 'left' ? 0 : 2));
  drawLayeredHalo(ctx, x, y - 48, 34 * glow, 28 * glow, 253, 224, 71, 0.28, 3);
  // Tier 1 (bottom 4 flutes)
  for (let i = 0; i < 4; i++) {
    outlinedRect(ctx, x - 20 + i * 10, y - 41, 9, 11, '#fde047', '#b45309', '#ffffff');
  }
  // Tier 2 (middle 3 flutes)
  for (let i = 0; i < 3; i++) {
    outlinedRect(ctx, x - 15 + i * 10, y - 53, 9, 11, '#fbbf24', '#b45309', '#fef9c3');
  }
  // Tier 3 (top 2 flutes + crowning coupe)
  outlinedRect(ctx, x - 10, y - 64, 9, 10, '#fef08a', '#b45309', '#ffffff');
  outlinedRect(ctx, x + 1, y - 64, 9, 10, '#fef08a', '#b45309', '#ffffff');
  outlinedRect(ctx, x - 4, y - 74, 9, 9, '#fef9c3', '#d97706', '#ffffff');

  // Rising animated effervescent champagne bubbles & crystal glints
  for (let i = 0; i < 6; i++) {
    const by = y - 34 - ((time * 22 + i * 8) % 46);
    const bx = x - 14 + i * 6 + Math.sin(time * 4 + i) * 2;
    rect(ctx, bx, by, 2, 2, i % 2 === 0 ? '#ffffff' : '#fef08a');
  }
  if (Math.sin(time * 7 + (side === 'left' ? 1 : 4)) > 0.2) {
    drawCrossGlint(ctx, x, y - 73, 4, '#ffffff');
  }
}

function drawSupermarketOverflowCart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facingRight: boolean
): void {
  drawContactShadow(ctx, x, y + 6, 42, 10, 0.34);
  const dir = facingRight ? 1 : -1;

  // Overflowing apocalyptic stockpile inside cart basket
  // Shrink-wrapped cyan water bottle case
  outlinedRect(ctx, x - 26, y - 46, 22, 22, '#38bdf8', OUTLINE, '#bae6fd');
  rect(ctx, x - 22, y - 42, 4, 15, '#e0f2fe');
  rect(ctx, x - 15, y - 42, 4, 15, '#e0f2fe');
  rect(ctx, x - 26, y - 35, 22, 3, '#0284c7');
  // Stacked colorful canned goods
  outlinedRect(ctx, x - 4, y - 42, 14, 16, '#ef4444', OUTLINE, '#fca5a5');
  rect(ctx, x - 2, y - 36, 10, 5, '#fef08a');
  outlinedRect(ctx, x - 2, y - 53, 12, 11, '#f59e0b', OUTLINE, '#fef08a');
  // White red-cross emergency medkit box sticking out!
  outlinedRect(ctx, x + 10, y - 48, 20, 20, '#f8fafc', OUTLINE, '#ffffff');
  rect(ctx, x + 18, y - 44, 4, 12, '#ef4444');
  rect(ctx, x + 14, y - 40, 12, 4, '#ef4444');

  // Chrome wire-mesh shopping cart basket
  outlinedRect(ctx, x - 30, y - 32, 62, 24, 'rgba(226,232,240,0.42)', '#334155', '#ffffff');
  for (let gx = x - 22; gx <= x + 24; gx += 8) {
    rect(ctx, gx, y - 31, 2, 22, '#475569');
  }
  rect(ctx, x - 29, y - 24, 60, 2, '#475569');
  rect(ctx, x - 29, y - 16, 60, 2, '#475569');
  // Red ergonomic push handle bar
  const handleX = dir > 0 ? x - 38 : x + 31;
  outlinedRect(ctx, handleX, y - 39, 9, 6, '#dc2626', OUTLINE, '#f87171');
  rect(ctx, dir > 0 ? x - 32 : x + 31, y - 34, 3, 28, '#64748b');

  // Lower chrome frame & 4 swivel rubber wheels
  outlinedRect(ctx, x - 26, y - 6, 54, 4, '#64748b', OUTLINE, '#cbd5e1');
  outlinedRect(ctx, x - 23, y - 2, 8, 8, '#1e293b', OUTLINE, '#94a3b8');
  outlinedRect(ctx, x + 16, y - 2, 8, 8, '#1e293b', OUTLINE, '#94a3b8');
}

function drawHomesteadSupplyCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  withLantern: boolean
): void {
  drawContactShadow(ctx, x, y + 6, 46, 10, 0.36);

  // Heavy ribbed blue emergency water drum
  const drumX = withLantern ? x + 18 : x - 26;
  outlinedRect(ctx, drumX - 13, y - 38, 26, 41, '#0284c7', OUTLINE, '#7dd3fc');
  rect(ctx, drumX - 12, y - 27, 24, 3, '#0369a1');
  rect(ctx, drumX - 12, y - 14, 24, 3, '#0369a1');
  rect(ctx, drumX - 9, y - 35, 3, 34, '#38bdf8'); // specular shine
  outlinedRect(ctx, drumX - 9, y - 42, 6, 4, '#e2e8f0', OUTLINE); // drum cap

  // Stenciled reinforced wooden supply crate
  const crateX = withLantern ? x - 18 : x + 14;
  outlinedRect(ctx, crateX - 24, y - 34, 48, 37, '#92400e', OUTLINE, '#d97706');
  rect(ctx, crateX - 19, y - 29, 38, 27, '#78350f');
  // Diagonal timber brace & iron corner rivets
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(crateX - 18, y - 28);
  ctx.lineTo(crateX + 18, y - 3);
  ctx.stroke();
  rect(ctx, crateX - 22, y - 32, 3, 3, '#94a3b8');
  rect(ctx, crateX + 19, y - 32, 3, 3, '#94a3b8');
  rect(ctx, crateX - 22, y - 2, 3, 3, '#94a3b8');
  rect(ctx, crateX + 19, y - 2, 3, 3, '#94a3b8');
  drawTinyStencil(ctx, withLantern ? '工具' : '粮油', crateX, y - 15, '#fef08a', '#451a03');

  if (!withLantern) {
    // Stacked upper med/seed crate
    outlinedRect(ctx, crateX - 16, y - 58, 34, 24, '#7c3f1d', OUTLINE, '#b45309');
    rect(ctx, crateX - 12, y - 54, 26, 16, '#5c2c12');
    drawTinyStencil(ctx, '急救', crateX + 1, y - 46, '#fca5a5', '#450a0a');
  } else {
    // Flickering amber welding-torch work lantern atop the crate!
    const lx = crateX - 2;
    const ly = y - 44;
    const flick = 0.78 + 0.22 * Math.sin(time * 15) + (Math.sin(time * 31) > 0.82 ? 0.18 : 0);
    drawLayeredHalo(ctx, lx, ly - 4, 42 * flick, 32 * flick, 251, 146, 60, 0.34, 4);
    drawLayeredHalo(ctx, lx, ly - 4, 16 * flick, 14 * flick, 254, 240, 138, 0.42, 2);
    outlinedRect(ctx, lx - 9, ly + 4, 18, 6, '#334155', OUTLINE, '#64748b');
    outlinedRect(ctx, lx - 7, ly - 10, 14, 14, '#fef08a', '#334155', '#ffffff');
    rect(ctx, lx - 3, ly - 7, 6, 8, '#fb923c');
    rect(ctx, lx - 1, ly - 5, 2, 4, '#ffffff');
    outlinedRect(ctx, lx - 10, ly - 14, 20, 4, '#475569', OUTLINE, '#94a3b8');
    // Tiny occasional warm sparks drifting up from torch lantern
    for (let i = 0; i < 3; i++) {
      const sy = ly - 16 - ((time * 24 + i * 9) % 24);
      const sx = lx + Math.sin(time * 7 + i * 2) * 8;
      rect(ctx, sx, sy, 2, 2, i === 0 ? '#ffffff' : '#fde047');
    }
  }
}

function drawFortressSandbagCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  withTomatoCrate: boolean
): void {
  drawContactShadow(ctx, x, y + 6, 44, 10, 0.36);

  // Layered staggered canvas sandbags with snow-dusted tops
  const drawBag = (bx: number, by: number, bw: number, shade: string, top: string) => {
    outlinedRect(ctx, bx, by, bw, 13, shade, '#44403c', top);
    rect(ctx, bx + 4, by + 6, bw - 8, 1, 'rgba(68,64,60,0.45)'); // center seam
    rect(ctx, bx + 2, by + 1, bw - 4, 2, 'rgba(241,245,249,0.55)'); // snow dusting
  };
  drawBag(x - 36, y - 10, 32, '#a8a29e', '#d6d3d1');
  drawBag(x - 2, y - 10, 34, '#9c968e', '#d6d3d1');
  drawBag(x - 26, y - 22, 32, '#b8b1aa', '#e7e5e4');
  drawBag(x + 6, y - 22, 28, '#a8a29e', '#d6d3d1');
  drawBag(x - 16, y - 33, 30, '#c2bbb4', '#f5f5f4');

  if (!withTomatoCrate) {
    // Rugged lookout field binoculars resting on top sandbag
    outlinedRect(ctx, x - 9, y - 41, 7, 8, '#334155', OUTLINE, '#94a3b8');
    outlinedRect(ctx, x, y - 41, 7, 8, '#334155', OUTLINE, '#94a3b8');
    rect(ctx, x - 2, y - 38, 3, 2, '#64748b');
    rect(ctx, x - 8, y - 35, 5, 2, '#38bdf8'); // lens glint
    rect(ctx, x + 1, y - 35, 5, 2, '#38bdf8');
  } else {
    // Sprouting potted wooden tomato crate thriving beside the parapet!
    const tx = x - 18;
    const ty = y - 16;
    outlinedRect(ctx, tx - 18, ty - 14, 36, 22, '#78350f', OUTLINE, '#b45309');
    rect(ctx, tx - 15, ty - 16, 30, 4, '#3f2314'); // rich soil
    // Lush green tomato foliage & bright ripe cherry tomatoes
    outlinedRect(ctx, tx - 13, ty - 34, 14, 18, '#15803d', '#052e16', '#4ade80');
    outlinedRect(ctx, tx - 1, ty - 38, 15, 22, '#16a34a', '#052e16', '#86efac');
    // Support wooden stake & tiny plant tag
    rect(ctx, tx + 4, ty - 44, 2, 28, '#d97706');
    outlinedRect(ctx, tx - 15, ty - 24, 5, 8, '#fef3c7', '#78350f');
    // Ripe glossy red tomatoes
    outlinedRect(ctx, tx - 10, ty - 28, 5, 5, '#ef4444', '#7f1d1d', '#fca5a5');
    outlinedRect(ctx, tx + 1, ty - 32, 6, 6, '#ef4444', '#7f1d1d', '#ffffff');
    outlinedRect(ctx, tx + 8, ty - 24, 5, 5, '#f97316', '#7c2d12', '#fed7aa');
  }
}

function drawWinterFirewoodBasket(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  drawContactShadow(ctx, x, y + 5, 36, 9, 0.36);
  // Stacked seasoned oak & birch logs sticking above rim
  const logs = [
    [-22, -34, '#78350f'],
    [-10, -39, '#92400e'],
    [2, -37, '#78350f'],
    [13, -33, '#a16207'],
    [-16, -28, '#5c2d16'],
    [-2, -30, '#78350f'],
    [10, -28, '#92400e'],
  ] as const;
  for (const [lx, ly, col] of logs) {
    outlinedRect(ctx, x + lx, y + ly, 12, 11, col, OUTLINE, '#d97706');
    // Warm golden cut end-grain wood circle
    outlinedRect(ctx, x + lx + 2, y + ly + 2, 8, 7, '#fde68a', '#78350f', '#fffbeb');
    rect(ctx, x + lx + 5, y + ly + 4, 2, 2, '#b45309');
  }
  // Woven willow basket body
  outlinedRect(ctx, x - 28, y - 24, 56, 28, '#7c4a26', OUTLINE, '#b07240');
  for (let wy = y - 20; wy <= y - 4; wy += 6) {
    rect(ctx, x - 27, wy, 54, 2, '#543018');
    const shift = ((wy / 6) % 2) * 5;
    for (let wx = x - 24 + shift; wx <= x + 22; wx += 10) {
      rect(ctx, wx, wy - 3, 2, 5, '#a16236');
    }
  }
  // Braided top rim & iron side handles
  outlinedRect(ctx, x - 30, y - 27, 60, 5, '#9c6238', OUTLINE, '#d49461');
  outlinedRect(ctx, x - 34, y - 23, 5, 9, '#334155', OUTLINE, '#94a3b8');
  outlinedRect(ctx, x + 29, y - 23, 5, 9, '#334155', OUTLINE, '#94a3b8');
}

function drawWinterHotpotSideStool(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number
): void {
  drawContactShadow(ctx, x, y + 5, 34, 9, 0.36);
  // Rustic warm pinewood 4-legged stool
  outlinedRect(ctx, x - 22, y - 26, 6, 30, '#78350f', OUTLINE, '#b45309');
  outlinedRect(ctx, x + 16, y - 26, 6, 30, '#78350f', OUTLINE, '#b45309');
  rect(ctx, x - 18, y - 10, 36, 4, '#5c280b');
  outlinedRect(ctx, x - 28, y - 34, 56, 9, '#92400e', OUTLINE, '#d97706');

  // Ceramic dish 1: Sliced marbled beef rolls
  outlinedRect(ctx, x - 24, y - 40, 22, 6, '#f8fafc', OUTLINE, '#ffffff');
  outlinedRect(ctx, x - 21, y - 46, 16, 7, '#dc2626', '#7f1d1d', '#fca5a5');
  rect(ctx, x - 18, y - 44, 3, 4, '#fecdd3'); // marbling streaks
  rect(ctx, x - 12, y - 45, 3, 4, '#fecdd3');

  // Ceramic dish 2: Fresh leafy greenhouse cabbage & golden tofu cubes
  outlinedRect(ctx, x + 2, y - 40, 22, 6, '#f8fafc', OUTLINE, '#ffffff');
  outlinedRect(ctx, x + 4, y - 46, 11, 7, '#16a34a', '#052e16', '#86efac');
  outlinedRect(ctx, x + 15, y - 45, 7, 6, '#fde047', '#a16207', '#fffbeb');

  // Rising delicate warm steam wisps from the freshly prepped side dishes
  for (let i = 0; i < 4; i++) {
    const sy = y - 48 - ((time * 13 + i * 7) % 24);
    const sx = x - 10 + i * 8 + Math.sin(time * 3.2 + i) * 3;
    const alpha = Math.max(0.15, 0.65 - (y - 48 - sy) / 30);
    rect(ctx, sx, sy, 2, 2, `rgba(255,251,235,${alpha.toFixed(2)})`);
  }
}

function drawSpringCherryShrubCurb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  seed: number
): void {
  drawContactShadow(ctx, x, y + 6, 44, 10, 0.28);
  // Mossy carved garden stone curb blocks
  outlinedRect(ctx, x - 40, y - 8, 38, 12, '#cbd5e1', OUTLINE, '#f8fafc');
  outlinedRect(ctx, x - 2, y - 6, 42, 11, '#94a3b8', OUTLINE, '#e2e8f0');
  // Fresh emerald moss cushions along curb seams
  rect(ctx, x - 28, y - 9, 14, 3, '#22c55e');
  rect(ctx, x + 10, y - 7, 16, 3, '#16a34a');

  // Swaying blooming cherry-blossom foreground shrub
  const sway = Math.sin(time * 2.1 + seed) * 2.5;
  const puffs = [
    { dx: -22, dy: -20, r: 15, c: '#15803d', hi: '#4ade80' },
    { dx: 18, dy: -18, r: 14, c: '#16a34a', hi: '#86efac' },
    { dx: -10, dy: -32, r: 16, c: '#f472b6', hi: '#fbcfe8' },
    { dx: 10, dy: -30, r: 15, c: '#f9a8d4', hi: '#fff1f2' },
    { dx: 0, dy: -41, r: 14, c: '#fbcfe8', hi: '#ffffff' },
  ];
  for (const p of puffs) {
    const px = Math.round(x + p.dx + sway * (p.dy < -24 ? 1 : 0.4));
    const py = Math.round(y + p.dy);
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(px, py, p.r + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.c;
    ctx.beginPath();
    ctx.arc(px, py, p.r, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, px - 5, py - Math.round(p.r * 0.55), 6, 3, p.hi);
    rect(ctx, px + 2, py - 1, 3, 3, '#fff1f2');
  }

  // Cheerful foreground wildflowers & grass tufts along the curb
  const flowers = [
    [-34, -14, '#fde047'],
    [-6, -12, '#f472b6'],
    [28, -11, '#fef08a'],
    [35, -8, '#38bdf8'],
  ] as const;
  for (const [fx, fy, col] of flowers) {
    rect(ctx, x + fx, y + fy, 2, 6, '#15803d');
    outlinedRect(ctx, x + fx - 1, y + fy - 3, 4, 4, col, '#451a03');
  }
}

// ============================================================================
// Export 1: Y-Sorted Midground & Foreground Depth Props (All 17 Stages)
// ============================================================================

export function getStageDepthProps(
  stage: StoryStageTheme,
  time: number,
  bookId?: StoryBookId
): StageDepthProp[] {
  switch (stage) {
    case 'bedroom_night':
      return [
        {
          y: 252,
          draw: (ctx) => drawBedroomStudyChair(ctx, 318, 252),
        },
        {
          y: 334,
          draw: (ctx) => drawBedroomOttomanAndSlippers(ctx, 64, 334),
        },
      ];

    case 'school_gate':
      return [
        {
          y: 336,
          draw: (ctx) => drawSchoolStonePlanter(ctx, 52, 336, time, 0.4),
        },
        {
          y: 336,
          draw: (ctx) => drawSchoolStonePlanter(ctx, 588, 336, time, 2.7),
        },
      ];

    case 'exam_hall':
      return [
        {
          y: 248,
          draw: (ctx) => drawExamTeacherLectern(ctx, 325, 248),
        },
        {
          y: 326,
          draw: (ctx) => drawExamForegroundDesk(ctx, 64, 326, false),
        },
        {
          y: 326,
          draw: (ctx) => drawExamForegroundDesk(ctx, 576, 326, true),
        },
      ];

    case 'computer_midnight': {
      const isZhenjia = bookId === 'zhenjiaqianjin';
      const isMoshi = bookId === 'moshi';
      const rim = isZhenjia ? '#d8b4fe' : isMoshi ? '#fdba74' : '#7dd3fc';
      const accent = isZhenjia ? '#fbbf24' : isMoshi ? '#ef4444' : '#38bdf8';
      return [
        {
          y: 336,
          draw: (ctx) => drawMidnightDeskChairCorner(ctx, 62, 336, rim, accent),
        },
        {
          y: 336,
          draw: (ctx) => drawMidnightServerTower(ctx, 584, 336, time, bookId),
        },
      ];
    }

    case 'rainy_street':
      return [
        {
          y: 338,
          draw: (ctx) => drawRainyStreetBollard(ctx, 48, 338, time, 0.2),
        },
        {
          y: 338,
          draw: (ctx) => drawRainyStreetBollard(ctx, 592, 338, time, 0.72),
        },
      ];

    case 'backstage_mirror':
      return [
        {
          y: 332,
          draw: (ctx) => drawBackstageVelvetStool(ctx, 58, 332),
        },
        {
          y: 332,
          draw: (ctx) => drawBackstageBouquetStand(ctx, 582, 332, time),
        },
      ];

    case 'banquet_hall':
      return [
        {
          y: 324,
          draw: (ctx) => drawBanquetForegroundTable(ctx, 76, 324, time, 0.5),
        },
        {
          y: 324,
          draw: (ctx) => drawBanquetForegroundTable(ctx, 564, 324, time, 3.1),
        },
      ];

    case 'airport_dawn':
      return [
        {
          y: 334,
          draw: (ctx) => drawAirportStanchionAndSuitcase(ctx, 64, 334, time),
        },
        {
          y: 334,
          draw: (ctx) => drawAirportRightStanchion(ctx, 586, 334),
        },
      ];

    case 'mansion_living':
      return [
        {
          y: 334,
          draw: (ctx) => drawMansionMingVasePlinth(ctx, 54, 334, time, 0.8),
        },
        {
          y: 334,
          draw: (ctx) => drawMansionMingVasePlinth(ctx, 586, 334, time, 2.9),
        },
      ];

    case 'attic_guestroom':
      return [
        {
          y: 336,
          draw: (ctx) => drawAtticStorageTrunk(ctx, 64, 336),
        },
        {
          y: 336,
          draw: (ctx) => drawAtticPhotoBoxes(ctx, 578, 336),
        },
      ];

    case 'boardroom_glass':
      return [
        {
          y: 338,
          draw: (ctx) => drawBoardroomChairBack(ctx, 56, 338, 'right'),
        },
        {
          y: 338,
          draw: (ctx) => drawBoardroomBriefingStand(ctx, 532, 338, time),
        },
        {
          y: 338,
          draw: (ctx) => drawBoardroomChairBack(ctx, 592, 338, 'left'),
        },
      ];

    case 'crystal_ballroom':
      return [
        {
          y: 328,
          draw: (ctx) => drawBallroomChampagneTowerAndUrn(ctx, 64, 328, time, 'left'),
        },
        {
          y: 328,
          draw: (ctx) => drawBallroomChampagneTowerAndUrn(ctx, 576, 328, time, 'right'),
        },
      ];

    case 'supermarket_rush':
      return [
        {
          y: 330,
          draw: (ctx) => drawSupermarketOverflowCart(ctx, 62, 330, true),
        },
        {
          y: 330,
          draw: (ctx) => drawSupermarketOverflowCart(ctx, 578, 330, false),
        },
      ];

    case 'homestead_yard':
      return [
        {
          y: 332,
          draw: (ctx) => drawHomesteadSupplyCorner(ctx, 64, 332, time, false),
        },
        {
          y: 332,
          draw: (ctx) => drawHomesteadSupplyCorner(ctx, 576, 332, time, true),
        },
      ];

    case 'fortress_rooftop':
      return [
        {
          y: 336,
          draw: (ctx) => drawFortressSandbagCorner(ctx, 62, 336, false),
        },
        {
          y: 336,
          draw: (ctx) => drawFortressSandbagCorner(ctx, 578, 336, true),
        },
      ];

    case 'winter_watch':
      return [
        {
          y: 334,
          draw: (ctx) => drawWinterFirewoodBasket(ctx, 60, 334),
        },
        {
          y: 334,
          draw: (ctx) => drawWinterHotpotSideStool(ctx, 580, 334, time),
        },
      ];

    case 'spring_dawn':
      return [
        {
          y: 338,
          draw: (ctx) => drawSpringCherryShrubCurb(ctx, 60, 338, time, 0.5),
        },
        {
          y: 338,
          draw: (ctx) => drawSpringCherryShrubCurb(ctx, 580, 338, time, 2.4),
        },
      ];

    default: {
      const _exhaustive: never = stage;
      return _exhaustive;
    }
  }
}

// ============================================================================
// Export 2: Layer 4 Living Atmosphere Overlay (After Actors & Props, Before UI)
// ============================================================================

export function drawStageAtmosphereLayer(
  ctx: CanvasRenderingContext2D,
  stage: StoryStageTheme,
  time: number,
  bookId?: StoryBookId
): void {
  ctx.save();
  try {

  switch (stage) {
    case 'bedroom_night': {
      // Soft diagonal moonbeam shaft drifting across foreground
      drawSlantedShaft(ctx, 118, 96, 26, 178, 32, 316, 147, 197, 253, 0.085, 3);
      // Warm amber bedside-lamp rim glow
      drawLayeredHalo(ctx, 362, 118, 92, 68, 251, 191, 36, 0.09, 3);
      // Lazily drifting dust motes caught in moonlight
      for (let i = 0; i < 16; i++) {
        const mx = (hash1(i * 17 + 3) * 320 + Math.sin(time * 0.7 + i) * 14 + 30) % 340;
        const my = 54 + ((hash1(i * 31 + 9) * 260 + time * (4 + (i % 3) * 2)) % 260);
        const a = 0.24 + 0.42 * Math.sin(time * 2.1 + i);
        rect(ctx, mx, my, 2, 2, `rgba(224,242,254,${a.toFixed(2)})`);
      }
      // Subtle Gaokao eerie violet wisps near right door (never leaks into Moshi!)
      if (!bookId || bookId === 'gaokao') {
        const pulse = 0.55 + 0.45 * Math.sin(time * 3.4);
        drawLayeredHalo(ctx, 488, 176, 56, 78, 168, 85, 247, 0.1 * pulse, 3);
        for (let i = 0; i < 6; i++) {
          const wx = 456 + Math.sin(time * 1.9 + i * 1.3) * 28;
          const wy = 240 - ((time * 14 + i * 26) % 150);
          rect(ctx, wx, wy, 2, 2, 'rgba(216,180,254,0.68)');
        }
      }
      break;
    }

    case 'school_gate': {
      // Crisp golden autumn sunbeams slanting from upper-left
      drawSlantedShaft(ctx, 20, 88, 168, 160, 0, 320, 254, 240, 138, 0.1, 3);
      drawSlantedShaft(ctx, 180, 62, 340, 124, 0, 300, 253, 224, 71, 0.075, 2);
      // Foreground drifting autumn maple leaves (larger parallax petals)
      const leafCols = ['#ef4444', '#f97316', '#fbbf24', '#dc2626'];
      for (let i = 0; i < 14; i++) {
        const lx = ((hash1(i * 23) * STAGE_W + time * (32 + (i % 4) * 9)) % (STAGE_W + 30)) - 15;
        const ly =
          ((hash1(i * 41) * STAGE_H + time * (22 + (i % 3) * 7) + Math.sin(time * 2.6 + i) * 12) %
            (STAGE_H + 20)) -
          10;
        const col = leafCols[i % leafCols.length];
        rect(ctx, lx, ly, 4, 3, col);
        rect(ctx, lx + 2, ly - 1, 2, 2, '#fef08a');
      }
      break;
    }

    case 'exam_hall': {
      // Sunlit volumetric shafts pouring through open left windows
      drawSlantedShaft(ctx, 18, 92, 160, 184, 32, 340, 254, 240, 138, 0.125, 3);
      drawSlantedShaft(ctx, 76, 56, 260, 132, 40, 326, 254, 249, 195, 0.085, 2);
      // Golden sunlit chalk-dust motes floating lazily inside the sunbeams
      for (let i = 0; i < 22; i++) {
        const mx = 36 + ((hash1(i * 19) * 390 + time * (6 + (i % 3) * 2)) % 390);
        const my = 62 + ((hash1(i * 37) * 240 + Math.sin(time * 1.4 + i) * 14) % 240);
        const tw = 0.25 + 0.55 * Math.sin(time * 2.5 + i * 1.7);
        rect(ctx, mx, my, 2, 2, `rgba(254,249,195,${tw.toFixed(2)})`);
      }
      break;
    }

    case 'computer_midnight': {
      const isZhenjia = bookId === 'zhenjiaqianjin';
      const isMoshi = bookId === 'moshi';
      const rgb: [number, number, number] = isZhenjia
        ? [192, 132, 252]
        : isMoshi
          ? [249, 115, 22]
          : [56, 189, 248];
      const pulse = 0.8 + 0.2 * Math.sin(time * 3.2);
      // Subtle volumetric screen-glow cone washing forward across actors
      drawSlantedShaft(ctx, 224, 192, 110, 420, 44, 344, rgb[0], rgb[1], rgb[2], 0.095 * pulse, 3);
      // Illuminated midnight screen dust motes
      for (let i = 0; i < 16; i++) {
        const mx = 120 + ((hash1(i * 29) * 400 + Math.sin(time * 0.9 + i) * 16) % 400);
        const my = 48 + ((hash1(i * 47) * 260 - time * (5 + (i % 3) * 2) + 260) % 260);
        const a = 0.22 + 0.48 * Math.sin(time * 2.4 + i);
        rect(ctx, mx, my, 2, 2, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a.toFixed(2)})`);
      }
      // Subtle dark midnight cinema rim edges
      rect(ctx, 0, 0, 14, STAGE_H, 'rgba(6,9,22,0.28)');
      rect(ctx, STAGE_W - 14, 0, 14, STAGE_H, 'rgba(6,9,22,0.28)');
      break;
    }

    case 'rainy_street': {
      // Warm streetlamp volumetric mist halos diffusing through foreground rain
      drawLayeredHalo(ctx, 108, 128, 74, 88, 251, 191, 36, 0.085, 3);
      drawLayeredHalo(ctx, 332, 128, 74, 88, 251, 191, 36, 0.085, 3);
      // Foreground parallax rain streaks (crisp, fast, slightly brighter)
      ctx.strokeStyle = 'rgba(224,242,254,0.42)';
      ctx.lineWidth = 1.25;
      for (let i = 0; i < 42; i++) {
        const rx = ((hash1(i * 23 + 11) * STAGE_W - time * 175) % STAGE_W + STAGE_W) % STAGE_W;
        const ry = (hash1(i * 43 + 7) * STAGE_H + time * (410 + (i % 3) * 55)) % STAGE_H;
        const len = 14 + (i % 3) * 6;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + len);
        ctx.stroke();
      }
      // Low drifting cool splash mist ribbon along foreground wet asphalt
      for (let i = 0; i < 5; i++) {
        const mx = ((i * 155 + time * 16) % (STAGE_W + 140)) - 70;
        rect(ctx, mx, 334 + (i % 2) * 8, 120, 14, 'rgba(186,230,253,0.08)');
      }
      // Crisp micro-splash ticks on foreground road
      for (let i = 0; i < 10; i++) {
        const sx = hash1(i * 53 + Math.floor(time * 12)) * STAGE_W;
        const sy = 304 + hash1(i * 67 + Math.floor(time * 12)) * 46;
        rect(ctx, sx, sy, 3, 1, 'rgba(224,242,254,0.65)');
      }
      break;
    }

    case 'backstage_mirror': {
      // Warm theatrical spotlight beams framing the mirror vanity
      drawSlantedShaft(ctx, 180, 96, 108, 180, 0, 324, 254, 240, 138, 0.08, 3);
      drawSlantedShaft(ctx, 364, 96, 352, 180, 0, 324, 251, 191, 36, 0.08, 3);
      // Drifting rose-gold theatrical shimmer motes & bokeh glints
      for (let i = 0; i < 18; i++) {
        const gx = 72 + ((hash1(i * 19 + 5) * 496 + Math.sin(time * 1.1 + i) * 14) % 496);
        const gy = 30 + ((hash1(i * 37 + 2) * 290 - time * (6 + (i % 3) * 2) + 290) % 290);
        const tw = 0.25 + 0.55 * Math.sin(time * 3.1 + i * 1.3);
        const col = i % 3 === 0 ? `rgba(253,164,175,${tw.toFixed(2)})` : `rgba(254,240,138,${tw.toFixed(2)})`;
        if (i % 5 === 0 && tw > 0.6) {
          drawCrossGlint(ctx, gx, gy, 3, col);
        } else {
          rect(ctx, gx, gy, 2, 2, col);
        }
      }
      break;
    }

    case 'banquet_hall': {
      // Twin golden chandelier overhead light shafts
      drawSlantedShaft(ctx, 56, 68, 22, 148, 34, 316, 254, 240, 138, 0.095, 3);
      drawSlantedShaft(ctx, 516, 68, 470, 148, 34, 316, 254, 240, 138, 0.095, 3);
      // Floating champagne-gold dust motes & twinkling chandelier glints
      for (let i = 0; i < 18; i++) {
        const sx = 32 + ((hash1(i * 29) * 576 + Math.sin(time * 0.8 + i) * 12) % 576);
        const sy = 28 + ((hash1(i * 43) * 292 - time * (5 + (i % 3) * 2) + 292) % 292);
        const tw = 0.3 + 0.6 * Math.sin(time * 3.8 + i * 1.9);
        if (i % 4 === 0 && tw > 0.68) {
          drawCrossGlint(ctx, sx, sy, 3, `rgba(255,251,235,${tw.toFixed(2)})`);
        } else {
          rect(ctx, sx, sy, 2, 2, `rgba(253,224,71,${tw.toFixed(2)})`);
        }
      }
      break;
    }

    case 'airport_dawn': {
      // Radiant golden-peach sunrise shafts streaming through panoramic glass
      drawSlantedShaft(ctx, 412, 110, 180, 236, 14, 348, 254, 240, 138, 0.11, 3);
      drawSlantedShaft(ctx, 276, 84, 72, 186, 14, 338, 251, 146, 60, 0.08, 3);
      // Warm drifting sunlit dust motes
      for (let i = 0; i < 18; i++) {
        const dx = ((hash1(i * 23) * STAGE_W - time * (10 + (i % 3) * 3)) % STAGE_W + STAGE_W) % STAGE_W;
        const dy = 40 + ((hash1(i * 31) * 276 + Math.sin(time * 1.5 + i) * 10) % 276);
        const a = 0.25 + 0.5 * Math.sin(time * 2.4 + i);
        rect(ctx, dx, dy, 2, 2, i % 2 === 0 ? `rgba(255,251,235,${a.toFixed(2)})` : `rgba(254,215,170,${a.toFixed(2)})`);
      }
      break;
    }

    case 'mansion_living': {
      // Grand chandelier warm center shaft
      drawSlantedShaft(ctx, 278, 84, 212, 216, 40, 322, 254, 240, 138, 0.085, 3);
      // Warm fireplace ambient flicker glow from right hearth + rising amber embers!
      const flick = 0.8 + 0.2 * Math.sin(time * 8.5);
      drawLayeredHalo(ctx, 548, 214, 112 * flick, 82 * flick, 251, 146, 60, 0.11, 3);
      for (let i = 0; i < 12; i++) {
        const ex = 472 + ((hash1(i * 19) * 136 + Math.sin(time * 2.8 + i) * 12) % 136);
        const ey = 296 - ((time * (18 + (i % 4) * 5) + i * 24) % 210);
        const a = 0.35 + 0.55 * Math.sin(time * 4.5 + i);
        rect(ctx, ex, ey, 2, 2, i % 2 === 0 ? `rgba(253,224,71,${a.toFixed(2)})` : `rgba(251,146,60,${a.toFixed(2)})`);
      }
      // Subtle floating golden villa dust motes
      for (let i = 0; i < 10; i++) {
        const mx = 80 + ((hash1(i * 41) * 360 + Math.sin(time * 0.8 + i) * 12) % 360);
        const my = 60 + ((hash1(i * 53) * 240 + time * 4) % 240);
        rect(ctx, mx, my, 2, 2, 'rgba(254,243,199,0.42)');
      }
      break;
    }

    case 'attic_guestroom': {
      // Cool silver-blue skylight volumetric shaft cutting across actors
      drawSlantedShaft(ctx, 246, 108, 152, 244, 24, 336, 147, 197, 253, 0.11, 3);
      // Slow nostalgic attic dust motes sparkling inside the moonbeam
      for (let i = 0; i < 20; i++) {
        const mx = 162 + ((hash1(i * 17) * 260 + Math.sin(time * 0.65 + i) * 16) % 260);
        const my = 44 + ((hash1(i * 37) * 270 + time * (4 + (i % 3) * 1.5)) % 270);
        const a = 0.24 + 0.5 * Math.sin(time * 1.8 + i * 1.5);
        rect(ctx, mx, my, 2, 2, `rgba(224,242,254,${a.toFixed(2)})`);
      }
      // Faint flickering warm desk-lamp rim on right
      const lamp = Math.sin(time * 27) > 0.88 ? 0.45 : 0.85;
      drawLayeredHalo(ctx, 456, 134, 72, 54, 251, 191, 36, 0.08 * lamp, 2);
      // Subtle darkened attic rafter corners
      rect(ctx, 0, 0, STAGE_W, 8, 'rgba(12,10,20,0.22)');
      break;
    }

    case 'boardroom_glass': {
      // Subtle skyscraper dusk-to-night rim lighting & glass reflection bands
      drawSlantedShaft(ctx, 18, 66, 98, 128, 0, 326, 251, 146, 60, 0.065, 2);
      drawSlantedShaft(ctx, 512, 74, 428, 142, 0, 326, 56, 189, 248, 0.075, 2);
      // Crisp floating corporate air motes catching blue/gold screen glow
      for (let i = 0; i < 14; i++) {
        const mx = 48 + ((hash1(i * 23) * 544 + Math.sin(time * 0.7 + i) * 10) % 544);
        const my = 32 + ((hash1(i * 41) * 280 - time * 4 + 280) % 280);
        const a = 0.2 + 0.4 * Math.sin(time * 2.2 + i);
        rect(ctx, mx, my, 2, 2, i % 3 === 0 ? `rgba(253,224,71,${a.toFixed(2)})` : `rgba(125,211,252,${a.toFixed(2)})`);
      }
      // Sleek cinema letterbox shadow edges
      rect(ctx, 0, 0, 12, STAGE_H, 'rgba(7,12,26,0.24)');
      rect(ctx, STAGE_W - 12, 0, 12, STAGE_H, 'rgba(7,12,26,0.24)');
      break;
    }

    case 'crystal_ballroom': {
      // Opulent amethyst & champagne-gold gala volumetric beams
      drawSlantedShaft(ctx, 54, 76, 16, 162, 26, 330, 254, 240, 138, 0.09, 3);
      drawSlantedShaft(ctx, 510, 76, 462, 162, 26, 330, 192, 132, 252, 0.085, 3);
      // Shimmering crystal chandelier prism glints (animated 4-point pixel stars!)
      for (let i = 0; i < 22; i++) {
        const px = 24 + ((hash1(i * 31 + 3) * 592 + Math.sin(time * 0.9 + i) * 10) % 592);
        const py = 22 + ((hash1(i * 47 + 7) * 296 - time * (6 + (i % 3) * 2) + 296) % 296);
        const tw = 0.25 + 0.75 * Math.max(0, Math.sin(time * (3.5 + (i % 4) * 0.8) + i * 2.1));
        const col =
          i % 3 === 0
            ? `rgba(255,255,255,${tw.toFixed(2)})`
            : i % 3 === 1
              ? `rgba(254,240,138,${tw.toFixed(2)})`
              : `rgba(186,230,253,${tw.toFixed(2)})`;
        if (tw > 0.62) {
          drawCrossGlint(ctx, px, py, i % 5 === 0 ? 4 : 2, col);
        } else {
          rect(ctx, px, py, 2, 2, col);
        }
      }
      break;
    }

    case 'supermarket_rush': {
      // Crisp overhead fluorescent warehouse shafts
      drawSlantedShaft(ctx, 44, 62, 22, 118, 16, 316, 224, 242, 254, 0.065, 2);
      drawSlantedShaft(ctx, 534, 62, 500, 118, 16, 316, 224, 242, 254, 0.065, 2);
      // Urgent subtle crimson-amber countdown pulse aura near top center
      const alert = 0.55 + 0.45 * Math.sin(time * 6);
      drawLayeredHalo(ctx, 320, 32, 118, 42, 239, 68, 68, 0.1 * alert, 3);
      // Floating warehouse air specks under bright fluorescent tubes
      for (let i = 0; i < 12; i++) {
        const mx = 40 + ((hash1(i * 19) * 560 + time * 12) % 560);
        const my = 46 + ((hash1(i * 29) * 250 + Math.sin(time * 2 + i) * 8) % 250);
        rect(ctx, mx, my, 2, 2, 'rgba(224,242,254,0.38)');
      }
      break;
    }

    case 'homestead_yard': {
      // Drifting overcast mountain fog ribbons sweeping across yard foreground & top
      for (let i = 0; i < 6; i++) {
        const fx = ((i * 135 + time * (15 + (i % 3) * 5)) % (STAGE_W + 180)) - 90;
        const fy = i < 3 ? 28 + i * 26 : 316 + (i - 3) * 14;
        rect(ctx, fx, fy, 138, 12, 'rgba(148,163,184,0.11)');
      }
      // Warm flickering amber lantern rim washing across lower-right corner
      const flick = 0.78 + 0.22 * Math.sin(time * 13);
      drawLayeredHalo(ctx, 562, 294, 86 * flick, 56 * flick, 251, 146, 60, 0.13, 3);
      // Sparse misty floating mountain dust specks
      for (let i = 0; i < 12; i++) {
        const mx = ((hash1(i * 37) * STAGE_W + time * 18) % STAGE_W);
        const my = 60 + ((hash1(i * 53) * 260 + Math.sin(time * 1.6 + i) * 10) % 260);
        rect(ctx, mx, my, 2, 2, 'rgba(203,213,225,0.45)');
      }
      break;
    }

    case 'fortress_rooftop': {
      // Subtle shimmering high-altitude aurora light shafts
      const drift = Math.sin(time * 0.85) * 22;
      drawSlantedShaft(ctx, 96 + drift, 76, 180 + drift, 152, 0, 290, 56, 189, 248, 0.08, 2);
      drawSlantedShaft(ctx, 258 - drift * 0.6, 64, 342 - drift * 0.6, 136, 0, 276, 52, 211, 153, 0.065, 2);
      // Swirling rooftop snow & volcanic-ash flurries across foreground
      for (let i = 0; i < 34; i++) {
        const sx = ((hash1(i * 17) * STAGE_W + time * (38 + (i % 4) * 14)) % (STAGE_W + 20)) - 10;
        const sy =
          ((hash1(i * 31) * STAGE_H + time * (24 + (i % 3) * 9) + Math.sin(time * 2.5 + i) * 10) %
            (STAGE_H + 16)) -
          8;
        const isSnow = i % 3 !== 0;
        const sz = i % 5 === 0 ? 3 : 2;
        rect(ctx, sx, sy, sz, sz, isSnow ? 'rgba(241,245,249,0.72)' : 'rgba(148,163,184,0.58)');
      }
      break;
    }

    case 'winter_watch': {
      // Stormy apocalypse night mist & pulsing amber-crimson perimeter alert rim on top-left (near 警戒 LV.4 panel & vent window)
      const alertGlow = 0.65 + 0.35 * Math.sin(time * 6);
      drawLayeredHalo(ctx, 26, 86, 56, 62, 239, 68, 68, 0.13 * alertGlow, 3);
      // Dark stormy mist ribbons & diagonal rain streaks across outer window frame
      for (let m = 0; m < 4; m++) {
        const mx = 52 + (((m * 84 + time * (16 + m * 4)) % 270));
        const my = 42 + m * 24;
        rect(ctx, mx, my, Math.min(72, 384 - mx), 8, 'rgba(30,41,59,0.22)');
      }
      ctx.strokeStyle = 'rgba(147,197,253,0.36)';
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 18; i++) {
        const rx = 56 + (((hash1(i * 23) * 324 - time * 110) % 324 + 324) % 324);
        const ry = 36 + ((hash1(i * 41) * 102 + time * 195) % 102);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(Math.max(52, rx - 5), Math.min(144, ry + 10));
        ctx.stroke();
      }

      // Warm cozy furnace ambient glow & rising golden amber embers on right side!
      const firePulse = 0.82 + 0.18 * Math.sin(time * 9.5);
      drawLayeredHalo(ctx, 548, 224, 134 * firePulse, 96 * firePulse, 251, 146, 60, 0.14, 3);
      for (let i = 0; i < 16; i++) {
        const ex = 436 + ((hash1(i * 23) * 188 + Math.sin(time * 3.1 + i) * 14) % 188);
        const ey = 326 - ((time * (22 + (i % 4) * 7) + i * 21) % 256);
        const a = 0.35 + 0.6 * Math.sin(time * 5 + i);
        rect(ctx, ex, ey, i % 4 === 0 ? 3 : 2, 2, i % 2 === 0 ? `rgba(253,224,71,${a.toFixed(2)})` : `rgba(251,146,60,${a.toFixed(2)})`);
      }
      break;
    }

    case 'spring_dawn': {
      // Radiant golden-peach morning sunbeams slanting across meadow
      drawSlantedShaft(ctx, 326, 112, 118, 246, 18, 348, 254, 240, 138, 0.115, 3);
      drawSlantedShaft(ctx, 434, 78, 294, 178, 24, 344, 254, 215, 170, 0.08, 2);
      // Joyful foreground drifting cherry blossom petals
      for (let i = 0; i < 20; i++) {
        const px =
          STAGE_W - (((hash1(i * 29) * STAGE_W + time * (26 + (i % 4) * 8)) % (STAGE_W + 30)) - 15);
        const py =
          ((hash1(i * 43) * STAGE_H + time * (16 + (i % 3) * 6) + Math.sin(time * 2.4 + i) * 14) %
            (STAGE_H + 20)) -
          10;
        const col = i % 3 === 0 ? '#fbcfe8' : i % 3 === 1 ? '#f472b6' : '#fff1f2';
        rect(ctx, px, py, 4, 3, col);
        rect(ctx, px + 1, py - 1, 2, 1, '#ffffff');
      }
      // Shimmering morning dew sparkles
      for (let i = 0; i < 8; i++) {
        const sx = 46 + hash1(i * 59) * 548;
        const sy = 216 + hash1(i * 71) * 124;
        const tw = Math.sin(time * 3.4 + i * 2.2);
        if (tw > 0.45) {
          drawCrossGlint(ctx, sx, sy, 3, `rgba(255,251,235,${tw.toFixed(2)})`);
        }
      }
      break;
    }

    default: {
      const _exhaustive: never = stage;
      return _exhaustive;
    }
  }
  } finally {
    ctx.restore();
  }
}
