/**
 * 《雾海灯塔 · 守夜人回声》 Koi-Fish-Density 640x360 Pixel Canvas Renderer
 *
 * Craftsmanship rules:
 * - Strictly zero blur filters: all volumetric glows, Fresnel starlight beams, hearth
 *   warmth, fog banks, and halos use crisp layered translucent polygons & ellipses.
 * - 4 distinct vertical lighthouse floors with rich maritime pixel detail.
 * - Custom biologically accurate ~56px marine characters:
 *   老海鸥船长「白帆」(seagull), 小海獭邮差「潮汐」(sea otter), 白鲸气象官「霜鲸」(beluga whale).
 * - Player rendered at 1.52x scale to match cast stature seamlessly.
 */

import type { CharacterConfig } from './character';
import { bevelRect, drawWorldCharacter, hash2d, px, rect, shadeHex } from './pixelRenderer';
import type {
  LighthouseActorPose,
  LighthouseEmoteId,
  LighthouseFloorId,
  LighthouseSpecies,
  LighthouseStageCue,
} from './lighthouseStoryScript';

export const LIGHTHOUSE_W = 640;
export const LIGHTHOUSE_H = 360;
export const LIGHTHOUSE_FLOOR_Y = 278;

export const STAIRS_DOWN_X = 68;
export const STAIRS_UP_X = 572;
export const STAIRS_PORTAL_Y = 204;

const OUTLINE = '#120b1e';

export interface LighthouseRenderActor {
  id: string;
  name: string;
  roleTitle: string;
  species: LighthouseSpecies;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose: LighthouseActorPose;
  emote: LighthouseEmoteId;
  walking: boolean;
  hopOffset: number;
  isSpeaking?: boolean;
  squashY?: number;
}

export interface LighthouseRenderClue {
  id: string;
  x: number; // left
  y: number; // top
  w: number;
  h: number;
  emoji: string;
  label: string;
  inspected: boolean;
  isFinaleTrigger?: boolean;
  finaleReady?: boolean;
}

export interface LighthouseRenderState {
  floorId: LighthouseFloorId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  character: CharacterConfig;
  actors: LighthouseRenderActor[];
  clues: LighthouseRenderClue[];
  showInteractiveMarkers: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  hasStairsDown: boolean;
  hasStairsUp: boolean;
  stairsDownLabel?: string;
  stairsUpLabel?: string;
  counterweightFixed: boolean;
  tuningForkFound: boolean;
  allCluesCollected: boolean;
  symphonyProgress: number; // 0..1 during finale crescendo
  stageCue: LighthouseStageCue;
}

// ============================================================================
// Crisp Micro-Pixel Primitives & Layered Volumetric Lighting
// ============================================================================

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function drawLayeredGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  r: number,
  g: number,
  b: number,
  maxAlpha: number,
  steps = 4
): void {
  for (let i = steps; i >= 1; i--) {
    const frac = i / steps;
    const alpha = (maxAlpha / steps) * (1.28 - frac * 0.56);
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      Math.round(cx),
      Math.round(cy),
      Math.max(1, Math.round(rx * frac)),
      Math.max(1, Math.round(ry * frac)),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

function drawLightCone(
  ctx: CanvasRenderingContext2D,
  topX: number,
  topY: number,
  topW: number,
  botW: number,
  height: number,
  r: number,
  g: number,
  b: number,
  maxAlpha: number
): void {
  const layers = [
    { scale: 1.0, alpha: maxAlpha * 0.26 },
    { scale: 0.76, alpha: maxAlpha * 0.34 },
    { scale: 0.52, alpha: maxAlpha * 0.44 },
    { scale: 0.3, alpha: maxAlpha * 0.55 },
  ];
  for (const l of layers) {
    const tw = (topW * l.scale) / 2;
    const bw = (botW * l.scale) / 2;
    ctx.fillStyle = `rgba(${r},${g},${b},${l.alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(Math.round(topX - tw), Math.round(topY));
    ctx.lineTo(Math.round(topX + tw), Math.round(topY));
    ctx.lineTo(Math.round(topX + bw), Math.round(topY + height));
    ctx.lineTo(Math.round(topX - bw), Math.round(topY + height));
    ctx.closePath();
    ctx.fill();
  }
}

function drawSteppedPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bgFill: string,
  borderCol: string,
  topHighlight: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = borderCol;
  ctx.fillRect(rx, ry - 1, rw, rh + 2);
  ctx.fillRect(rx - 1, ry, rw + 2, rh);
  ctx.fillStyle = bgFill;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.fillStyle = topHighlight;
  ctx.fillRect(rx + 1, ry, rw - 2, 1);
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

function drawWoodPlanks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  plankH = 12
): void {
  const hi = shadeHex(base, 0.14);
  const sh = shadeHex(base, -0.24);
  const grain = shadeHex(base, -0.1);
  rect(ctx, x, y, w, h, base);
  for (let py = y; py < y + h; py += plankH) {
    rect(ctx, x, py, w, 1, hi);
    if (py + plankH - 1 < y + h) {
      rect(ctx, x, py + plankH - 1, w, 1, sh);
    }
    const rowIdx = Math.floor(py / plankH);
    for (let px0 = x + 4; px0 < x + w - 8; px0 += 18) {
      const hVal = hash2d(px0, rowIdx * 19);
      if (hVal > 0.44) {
        const len = 5 + Math.floor(hVal * 10);
        const oy = 2 + Math.floor((hVal * 100) % Math.max(1, plankH - 4));
        rect(ctx, px0, py + oy, Math.min(len, x + w - px0), 1, grain);
      }
    }
    const jointX = x + ((rowIdx * 67 + 23) % Math.max(16, w - 12));
    rect(ctx, jointX, py + 1, 1, Math.min(plankH - 2, y + h - py - 1), sh);
  }
}

function drawCurvedStoneWall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseHex: string
): void {
  rect(ctx, x, y, w, h, baseHex);
  const brickH = 14;
  const brickW = 28;
  for (let row = 0; row < Math.ceil(h / brickH); row++) {
    const by = y + row * brickH;
    const offset = (row % 2) * 14;
    for (let bx = x - offset; bx < x + w; bx += brickW) {
      const rx = Math.max(x, bx);
      const rw = Math.min(x + w, bx + brickW) - rx;
      if (rw <= 2) continue;
      // Cylindrical curvature shading near left/right edges of circular lighthouse tower
      const cxNorm = Math.abs((rx + rw / 2 - LIGHTHOUSE_W / 2) / (LIGHTHOUSE_W / 2));
      const curveShade = -cxNorm * 0.26;
      const jitter = (hash2d(Math.floor(bx), row * 13) - 0.5) * 0.12;
      const col = shadeHex(baseHex, curveShade + jitter);
      rect(ctx, rx + 1, by + 1, Math.max(1, rw - 2), Math.min(brickH - 2, y + h - by - 1), col);
      rect(ctx, rx + 1, by + 1, Math.max(1, rw - 2), 1, shadeHex(col, 0.14));
      rect(ctx, rx, by, rw, 1, shadeHex(baseHex, -0.35));
    }
  }
}

function drawRivetStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  count: number,
  dx: number,
  dy: number,
  hi = '#cbd5e1',
  sh = '#0f172a'
): void {
  for (let i = 0; i < count; i++) {
    const rx = Math.round(x + i * dx);
    const ry = Math.round(y + i * dy);
    px(ctx, rx, ry, hi);
    px(ctx, rx + 1, ry + 1, sh);
  }
}

// ============================================================================
// Maritime Porthole Window (Starlit Misty Night Ocean)
// ============================================================================

function drawBrassPorthole(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  time: number,
  symphony = 0
): void {
  // Outer brass bezel
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a87e34';
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e2bd6b';
  ctx.beginPath();
  ctx.arc(cx - 1, cy - 1, r + 2, 0, Math.PI * 2);
  ctx.fill();

  // Clip ocean view inside porthole
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Night sky gradient
  rect(ctx, cx - r, cy - r, r * 2, r + 4, '#0b172a');
  rect(ctx, cx - r, cy - r + 10, r * 2, r, '#122640');
  // Twinkling stars
  for (let i = 0; i < 7; i++) {
    const sx = cx - r + 5 + Math.floor(hash2d(i * 17, cx) * (r * 2 - 10));
    const sy = cy - r + 4 + Math.floor(hash2d(i * 23, cy) * (r - 6));
    const tw = 0.45 + 0.55 * Math.sin(time * 2.5 + i * 1.8);
    ctx.fillStyle = `rgba(224, 242, 254, ${tw.toFixed(2)})`;
    ctx.fillRect(sx, sy, 1, 1);
  }
  // Distant misty sea & animated wave crests
  rect(ctx, cx - r, cy + 3, r * 2, r, '#0d293e');
  for (let w = 0; w < 5; w++) {
    const wx = cx - r + (((w * 17 + Math.floor(time * 12)) % (r * 2 + 8)) - 4);
    const wy = cy + 6 + w * 4;
    rect(ctx, wx, wy, 9, 1, symphony > 0.3 ? '#67e8f9' : '#38bdf8');
  }
  // Swirling silver fog ribbon
  const fogShift = Math.sin(time * 0.9 + cx) * 6;
  ctx.fillStyle = `rgba(186, 230, 253, ${(0.24 - symphony * 0.1).toFixed(2)})`;
  ctx.fillRect(Math.round(cx - r + fogShift), cy - 2, r * 2, 7);

  // Specular glass highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(cx - r + 5, cy - r + 4, 3, r);
  ctx.restore();

  // Brass rivets around porthole bezel
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const bx = Math.round(cx + Math.cos(ang) * (r + 2.5));
    const by = Math.round(cy + Math.sin(ang) * (r + 2.5));
    px(ctx, bx, by, '#fef08a');
    px(ctx, bx + 1, by + 1, '#5c3a14');
  }
}

// ============================================================================
// Spiral Cast-Iron Stairway Portals (Left = Down, Right = Up)
// ============================================================================

function drawSpiralStairway(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  direction: 'up' | 'down',
  time: number,
  hovered: boolean
): void {
  const x = side === 'left' ? 30 : 548;
  const w = 62;
  const topY = 128;
  const botY = 264;

  // Stone archway recess
  bevelRect(ctx, x, topY, w, botY - topY, '#1c2430', OUTLINE);
  rect(ctx, x + 4, topY + 4, w - 8, botY - topY - 4, '#0c121c');

  // Curved iron handrail & central column
  const poleX = side === 'left' ? x + 14 : x + w - 18;
  rect(ctx, poleX, topY + 6, 4, botY - topY - 6, '#475569');
  rect(ctx, poleX + 1, topY + 6, 1, botY - topY - 6, '#94a3b8');

  // Stepped iron spiral treads
  for (let s = 0; s < 8; s++) {
    const sy = topY + 14 + s * 15;
    const stepW = 24 + Math.round(Math.sin(s * 0.7) * 6);
    const sx = side === 'left' ? poleX + 3 : poleX - stepW;
    bevelRect(ctx, sx, sy, stepW, 6, '#334155', '#0f172a');
    rect(ctx, sx + 2, sy + 1, stepW - 4, 1, '#64748b');
  }

  // Brass wall sconce beside stairwell
  const lampX = side === 'left' ? x + w - 8 : x + 8;
  const lampY = topY + 26;
  rect(ctx, lampX - 2, lampY, 5, 7, '#b88d42');
  rect(ctx, lampX - 1, lampY - 4, 3, 5, '#fef08a');
  drawLayeredGlow(
    ctx,
    lampX,
    lampY - 1,
    hovered ? 24 : 16,
    hovered ? 22 : 14,
    direction === 'up' ? 56 : 251,
    direction === 'up' ? 189 : 191,
    direction === 'up' ? 248 : 36,
    hovered ? 0.36 : 0.22 + 0.05 * Math.sin(time * 3.1),
    3
  );
}

// ============================================================================
// Floor 1: Watchroom (一楼 · 守夜人起居室)
// ============================================================================

function drawWatchroomFloor(ctx: CanvasRenderingContext2D, state: LighthouseRenderState): void {
  const t = state.time;

  // Curved warm sandstone walls + driftwood wainscot
  drawCurvedStoneWall(ctx, 24, 38, 592, 162, '#504b44');
  drawWoodPlanks(ctx, 24, 198, 592, 60, '#5a3d2b', 12);
  rect(ctx, 24, 196, 592, 3, '#c89b4b');
  rect(ctx, 24, 199, 592, 1, '#26170e');

  // Timber ceiling rafters & hanging driftwood lantern
  rect(ctx, 0, 0, LIGHTHOUSE_W, 40, '#2a1c14');
  for (let bx = 42; bx < LIGHTHOUSE_W; bx += 84) {
    bevelRect(ctx, bx, 4, 14, 36, '#472d1f', OUTLINE);
  }
  // Hanging Driftwood Lantern in center-left
  rect(ctx, 286, 38, 2, 24, '#94a3b8');
  bevelRect(ctx, 266, 60, 42, 7, '#7c5333', OUTLINE); // driftwood beam
  bevelRect(ctx, 279, 67, 16, 20, '#334155', OUTLINE);
  rect(ctx, 282, 70, 10, 14, '#fef08a');
  const flicker = 0.92 + 0.08 * Math.sin(t * 6.4);
  drawLightCone(ctx, 287, 86, 22, 196, 174, 253, 210, 118, 0.22 * flicker);
  drawLayeredGlow(ctx, 287, 77, 36, 28, 251, 191, 36, 0.32 * flicker, 4);

  // Two brass portholes flanking the driftwood nook
  drawBrassPorthole(ctx, 184, 118, 24, t);
  drawBrassPorthole(ctx, 456, 118, 24, t);

  // Warm plank floor + circular braided maritime rug
  drawWoodPlanks(ctx, 0, 256, LIGHTHOUSE_W, 64, '#452c1e', 10);
  // Oval woven ocean-blue & cream rug
  ctx.fillStyle = '#1e3a5f';
  ctx.beginPath();
  ctx.ellipse(320, 284, 174, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d4a64a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(320, 284, 164, 14, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(320, 284, 146, 10, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Left Cozy Cast-Iron Stove & Humming Brass Tea Kettle (x = 76..140)
  rect(ctx, 104, 40, 12, 134, '#27303b'); // flue pipe
  rect(ctx, 107, 40, 3, 134, '#475569');
  bevelRect(ctx, 82, 174, 56, 82, '#222831', OUTLINE);
  bevelRect(ctx, 78, 172, 64, 7, '#39414d', OUTLINE);
  // Glowing hearth grate
  const hearthPulse = 0.85 + 0.15 * Math.sin(t * 7.8);
  bevelRect(ctx, 94, 208, 32, 24, '#14171c', OUTLINE);
  rect(ctx, 98, 214, 24, 14, '#ea580c');
  rect(ctx, 102, 218, 16, 8, '#facc15');
  rect(ctx, 106, 221, 8, 4, '#fef9c3');
  drawLayeredGlow(ctx, 110, 220, 44, 34, 249, 115, 22, 0.34 * hearthPulse, 4);
  // Humming Copper Tea Kettle on stove top
  bevelRect(ctx, 98, 156, 22, 16, '#c27834', OUTLINE);
  rect(ctx, 102, 152, 14, 4, '#e5a454');
  rect(ctx, 120, 160, 7, 3, '#c27834'); // spout
  // Rising white steam puffs from kettle
  for (let p = 0; p < 4; p++) {
    const life = (t * 0.7 + p * 0.25) % 1;
    const sx = Math.round(128 + Math.sin(life * 5 + p) * 5);
    const sy = Math.round(156 - life * 36);
    const alpha = Math.sin(life * Math.PI) * 0.55;
    ctx.fillStyle = `rgba(241, 245, 249, ${alpha.toFixed(2)})`;
    ctx.fillRect(sx, sy, 4, 3);
    ctx.fillRect(sx + 2, sy - 2, 3, 2);
  }

  // Weathered Yellow Rain Slicker & Hat on Coat Rack (x = 152..196)
  rect(ctx, 166, 152, 4, 104, '#5c3a21');
  rect(ctx, 156, 252, 24, 5, '#3b2416');
  rect(ctx, 154, 160, 28, 3, '#7c4d2b');
  // Yellow Sou'wester Hat
  bevelRect(ctx, 157, 144, 22, 12, '#eab308', OUTLINE);
  rect(ctx, 153, 153, 30, 4, '#ca8a04');
  // Hanging Yellow Rain Slicker Coat
  bevelRect(ctx, 155, 164, 26, 56, '#facc15', OUTLINE);
  rect(ctx, 167, 166, 2, 52, '#a16207');
  for (let by = 174; by <= 204; by += 10) {
    rect(ctx, 164, by, 3, 2, '#1e293b');
  }

  // Right-Center Driftwood Table with Brass Bell & Old Bell-Log Book (Clue #1 at x=418)
  bevelRect(ctx, 368, 212, 108, 9, '#7c5333', OUTLINE);
  rect(ctx, 376, 221, 7, 36, '#4d321d');
  rect(ctx, 461, 221, 7, 36, '#4d321d');
  // Open Old Bell-Log Book on table
  bevelRect(ctx, 398, 200, 40, 12, '#78350f', OUTLINE);
  rect(ctx, 401, 201, 16, 9, '#fef3c7');
  rect(ctx, 419, 201, 16, 9, '#fde68a');
  rect(ctx, 404, 204, 10, 1, '#92400e');
  rect(ctx, 404, 207, 8, 1, '#92400e');
  rect(ctx, 422, 204, 10, 1, '#92400e');
  // Brass Tea Mug & Brass Ship Bell mounted above table
  bevelRect(ctx, 378, 200, 10, 12, '#e2e8f0', OUTLINE);
  rect(ctx, 380, 202, 6, 3, '#38bdf8');
  bevelRect(ctx, 410, 156, 18, 16, '#d97706', OUTLINE);
  rect(ctx, 413, 159, 12, 10, '#fbbf24');
  rect(ctx, 418, 172, 2, 6, '#92400e');

  // Spiral Staircase Up to 2F on right
  drawSpiralStairway(ctx, 'right', 'up', t, state.hoveredHotspotId === 'stairs_up');
}

// ============================================================================
// Floor 2: Logroom (二楼 · 航海日志室)
// ============================================================================

function drawLogroomFloor(ctx: CanvasRenderingContext2D, state: LighthouseRenderState): void {
  const t = state.time;

  // Deep maritime slate-stone upper wall + navy wainscoting
  drawCurvedStoneWall(ctx, 24, 38, 592, 158, '#364556');
  drawWoodPlanks(ctx, 24, 196, 592, 62, '#22364a', 12);
  rect(ctx, 24, 194, 592, 3, '#c89b4b');

  // Timber ceiling & two warm brass pendant lamps
  rect(ctx, 0, 0, LIGHTHOUSE_W, 40, '#182433');
  for (const lx of [210, 434]) {
    rect(ctx, lx, 38, 2, 18, '#b88d42');
    bevelRect(ctx, lx - 10, 56, 22, 9, '#1e3a5f', OUTLINE);
    rect(ctx, lx - 6, 65, 14, 4, '#fef08a');
    drawLightCone(ctx, lx + 1, 69, 18, 156, 184, 253, 224, 142, 0.16);
    drawLayeredGlow(ctx, lx + 1, 67, 26, 18, 251, 191, 36, 0.24, 3);
  }

  // Two misty portholes
  drawBrassPorthole(ctx, 148, 112, 22, t);
  drawBrassPorthole(ctx, 492, 112, 22, t);

  // Dark oak floor planks
  drawWoodPlanks(ctx, 0, 256, LIGHTHOUSE_W, 64, '#34271f', 10);

  // Framed Giant Nautical Wall Map & Brass Barometer (center wall x = 258..388)
  bevelRect(ctx, 264, 72, 114, 76, '#6b4226', OUTLINE);
  rect(ctx, 270, 78, 102, 64, '#e7d7b8');
  // Map coastline & compass rose
  rect(ctx, 276, 86, 28, 44, '#c2b280');
  rect(ctx, 304, 96, 14, 22, '#c2b280');
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(306, 80, 62, 58);
  rect(ctx, 318, 92, 36, 2, '#93c5fd');
  rect(ctx, 326, 112, 26, 2, '#93c5fd');
  // Red dotted 1998 mist-tide route
  for (let d = 0; d < 6; d++) {
    rect(ctx, 314 + d * 8, 126 - d * 5, 3, 2, '#dc2626');
  }
  // Wall Brass Barometer to left of map
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(232, 110, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d4a64a';
  ctx.beginPath();
  ctx.arc(232, 110, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fefce8';
  ctx.beginPath();
  ctx.arc(232, 110, 11, 0, Math.PI * 2);
  ctx.fill();
  // Barometer oscillating needle
  const needleAng = -0.6 + Math.sin(t * 1.4) * 0.25;
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(232, 110);
  ctx.lineTo(232 + Math.cos(needleAng) * 9, 110 + Math.sin(needleAng) * 9);
  ctx.stroke();

  // Left Oak Chart Table with Stacked Charts & 1998 Mist-Tide Logbook (Clue #2 at x=204)
  bevelRect(ctx, 142, 208, 128, 10, '#6e4527', OUTLINE);
  rect(ctx, 150, 218, 8, 40, '#452815');
  rect(ctx, 254, 218, 8, 40, '#452815');
  // Rolled nautical charts
  bevelRect(ctx, 150, 198, 26, 9, '#e7d7b8', OUTLINE);
  rect(ctx, 162, 198, 3, 9, '#b91c1c');
  // Open 1998 Mist-Tide Logbook
  bevelRect(ctx, 186, 194, 46, 14, '#1e3a8a', OUTLINE);
  rect(ctx, 190, 196, 18, 10, '#fef3c7');
  rect(ctx, 210, 196, 18, 10, '#fef9c3');
  rect(ctx, 193, 199, 12, 1, '#1e3a8a');
  rect(ctx, 213, 199, 12, 1, '#dc2626');
  rect(ctx, 213, 202, 10, 1, '#475569');
  // Brass magnifier
  bevelRect(ctx, 240, 200, 12, 8, '#fbbf24', OUTLINE);
  rect(ctx, 242, 202, 8, 4, '#bae6fd');

  // Right Sea-Glass Mail Bottle Sorting Rack (Clue #3 at x=454)
  bevelRect(ctx, 412, 152, 84, 104, '#5c3a21', OUTLINE);
  for (let sy = 176; sy <= 232; sy += 26) {
    rect(ctx, 416, sy, 76, 4, '#3d2412');
  }
  // Colorful drifting sea-glass bottles lined up on shelves
  const bottleColors = ['#22d3ee', '#34d399', '#38bdf8', '#2dd4bf', '#67e8f9', '#a5f3fc'];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const bx = 424 + col * 17;
      const by = 160 + row * 26;
      const bCol = bottleColors[(row * 4 + col) % bottleColors.length];
      rect(ctx, bx + 2, by, 4, 4, '#92400e'); // cork
      bevelRect(ctx, bx, by + 4, 8, 12, bCol, OUTLINE);
      rect(ctx, bx + 2, by + 7, 3, 6, '#fef9c3'); // rolled letter inside
    }
  }
  // Highlighted glowing sea-glass bottle aura
  drawLayeredGlow(ctx, 454, 206, 26, 24, 56, 189, 248, 0.24 + 0.08 * Math.sin(t * 3.4), 3);

  // Spiral Staircases: Down to 1F (left) & Up to 3F (right)
  drawSpiralStairway(ctx, 'left', 'down', t, state.hoveredHotspotId === 'stairs_down');
  drawSpiralStairway(ctx, 'right', 'up', t, state.hoveredHotspotId === 'stairs_up');
}

// ============================================================================
// Floor 3: Clockwork Machinery Layer (三楼 · 铜轮机械层)
// ============================================================================

function drawPixelGear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  teeth: number,
  angle: number,
  brassCol: string,
  hiCol: string
): void {
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  ctx.rotate(angle);

  // Gear teeth
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    bevelRect(ctx, -4, -outerR - 5, 8, 8, brassCol, OUTLINE);
    ctx.restore();
  }

  // Outer brass ring
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(0, 0, outerR + 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = brassCol;
  ctx.beginPath();
  ctx.arc(0, 0, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Inner dark cutout
  const innerR = Math.max(8, Math.round(outerR * 0.68));
  ctx.fillStyle = '#18202c';
  ctx.beginPath();
  ctx.arc(0, 0, innerR, 0, Math.PI * 2);
  ctx.fill();

  // 4 structural spokes
  for (let s = 0; s < 4; s++) {
    ctx.save();
    ctx.rotate((s * Math.PI) / 2);
    rect(ctx, -3, -innerR, 6, innerR * 2, brassCol);
    rect(ctx, -1, -innerR, 2, innerR * 2, hiCol);
    ctx.restore();
  }

  // Center axle hub
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hiCol;
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawClockworkFloor(ctx: CanvasRenderingContext2D, state: LighthouseRenderState): void {
  const t = state.time;
  const fixed = state.counterweightFixed;

  // Industrial maritime stone & riveted bronze ribs
  drawCurvedStoneWall(ctx, 24, 38, 592, 220, '#2a333f');
  for (let rx = 112; rx <= 528; rx += 104) {
    bevelRect(ctx, rx, 38, 10, 220, '#3e4c5c', OUTLINE);
    drawRivetStrip(ctx, rx + 3, 46, 10, 0, 20, '#94a3b8', '#0f172a');
  }

  // Ceiling girder & brass industrial cage lamps
  rect(ctx, 0, 0, LIGHTHOUSE_W, 40, '#161c24');
  for (const lx of [200, 440]) {
    bevelRect(ctx, lx - 10, 38, 20, 12, '#475569', OUTLINE);
    rect(ctx, lx - 6, 48, 12, 5, '#fde68a');
    drawLightCone(ctx, lx, 53, 18, 152, 200, 251, 191, 36, 0.14);
  }

  // Riveted iron floor plates with brass tread inlay
  rect(ctx, 0, 256, LIGHTHOUSE_W, 64, '#1e2630');
  for (let fy = 260; fy < 316; fy += 10) {
    for (let fx = (fy % 20 === 0 ? 8 : 0); fx < LIGHTHOUSE_W; fx += 18) {
      rect(ctx, fx, fy, 6, 2, '#334155');
      rect(ctx, fx + 1, fy + 2, 4, 1, '#0f172a');
    }
  }
  rect(ctx, 24, 256, 592, 3, '#b88d42');

  // Giant Ticking Brass Clockwork Gears (jittery before counterweight pin fix, silky smooth after!)
  const gearTick = fixed
    ? t * 0.72
    : Math.floor(t * 1.5) * 0.36 + Math.sin(t * 9.4) * 0.03;

  // Background large drive gear + meshed medium gear + upper lantern-shaft pinion
  drawPixelGear(ctx, 214, 132, 44, 12, gearTick, '#b48234', '#fde047');
  drawPixelGear(ctx, 286, 168, 28, 10, -gearTick * 1.2 + 0.2, '#9a6b24', '#facc15');
  drawPixelGear(ctx, 214, 62, 20, 8, -gearTick * 1.5, '#c89b4b', '#fef08a');

  // Central Vertical Brass Shaft extending up to Floor 4 Fresnel Lens
  bevelRect(ctx, 208, 38, 12, 218, '#a67b34', OUTLINE);
  rect(ctx, 211, 40, 3, 214, '#fef08a');

  // Counterweight Chain & Suspended Bronze Weight (left of shaft)
  const weightY = 176 + Math.round(Math.sin(t * (fixed ? 1.4 : 0.7)) * 12);
  for (let cy = 44; cy < weightY; cy += 7) {
    rect(ctx, 166, cy, 4, 5, '#64748b');
    px(ctx, 167, cy + 1, '#cbd5e1');
  }
  bevelRect(ctx, 154, weightY, 28, 42, '#92400e', OUTLINE);
  rect(ctx, 158, weightY + 6, 20, 5, '#fbbf24');
  rect(ctx, 158, weightY + 26, 20, 5, '#fbbf24');

  // Bronze Counterweight Pin Housing (Clue #4 at x=204)
  const pinWobble = fixed ? 0 : Math.round(Math.sin(t * 11) * 2);
  bevelRect(ctx, 194, 198, 40, 22, '#475569', OUTLINE);
  bevelRect(
    ctx,
    200 + pinWobble,
    204,
    28,
    10,
    fixed ? '#34d399' : '#f59e0b',
    OUTLINE
  );
  rect(ctx, 204 + pinWobble, 207, 20, 3, fixed ? '#ecfdf5' : '#fef08a');

  // Right Bank of Giant Maritime Foghorn Acoustic Pipes (x = 408..516)
  const pipes = [
    { x: 416, top: 62, w: 18, col: '#0f766e' },
    { x: 440, top: 48, w: 22, col: '#0e7490' },
    { x: 468, top: 56, w: 20, col: '#0f766e' },
    { x: 494, top: 72, w: 16, col: '#115e59' },
  ];
  for (const p of pipes) {
    bevelRect(ctx, p.x, p.top, p.w, 166 - p.top + 38, p.col, OUTLINE);
    rect(ctx, p.x + 3, p.top + 4, 3, 190 - p.top, '#5eead4');
    // Flared brass bell top
    bevelRect(ctx, p.x - 3, p.top - 6, p.w + 6, 9, '#c89b4b', OUTLINE);
    rect(ctx, p.x - 1, p.top - 4, p.w + 2, 2, '#fef08a');
  }
  // Brass manifold bar joining pipes
  bevelRect(ctx, 410, 198, 106, 12, '#b88d42', OUTLINE);

  // Harmonic Tuning Fork Pedestal Stand (Clue #5 at x=454)
  bevelRect(ctx, 442, 210, 26, 46, '#4d321d', OUTLINE);
  // Twin brass tuning fork prongs
  const forkVib = state.tuningForkFound ? Math.sin(t * 28) * 1 : 0;
  rect(ctx, 454, 198, 3, 12, '#fbbf24');
  rect(ctx, Math.round(449 - forkVib), 178, 3, 21, '#fde047');
  rect(ctx, Math.round(459 + forkVib), 178, 3, 21, '#fde047');
  rect(ctx, 449, 196, 13, 3, '#f59e0b');
  if (state.tuningForkFound || state.stageCue === 'harmonic_wave') {
    const waveR = 14 + ((t * 26) % 28);
    const waveA = Math.max(0, 0.55 - waveR / 56);
    ctx.strokeStyle = `rgba(103, 232, 249, ${waveA.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(455, 188, waveR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Spiral Staircases: Down to 2F (left) & Up to 4F (right)
  drawSpiralStairway(ctx, 'left', 'down', t, state.hoveredHotspotId === 'stairs_down');
  drawSpiralStairway(ctx, 'right', 'up', t, state.hoveredHotspotId === 'stairs_up');
}

// ============================================================================
// Floor 4: Starlight Fresnel Lantern Deck (四楼 · 星穹菲涅尔灯台)
// ============================================================================

function drawLanternDeckFloor(ctx: CanvasRenderingContext2D, state: LighthouseRenderState): void {
  const t = state.time;
  const sym = clamp01(state.symphonyProgress);
  const brightBoost = state.stageCue === 'starlight_symphony' ? Math.max(sym, 0.85) : sym;

  // 1. Panoramic Starlit Night Ocean Backdrop behind glass lantern dome (y = 0..244)
  const skyBands = 10;
  const bandH = Math.ceil(162 / skyBands);
  for (let i = 0; i < skyBands; i++) {
    const f = i / (skyBands - 1);
    const r = Math.round(lerpNum(6, 20, f) + brightBoost * lerpNum(8, 22, f));
    const g = Math.round(lerpNum(14, 42, f) + brightBoost * lerpNum(24, 52, f));
    const b = Math.round(lerpNum(34, 72, f) + brightBoost * lerpNum(32, 46, f));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, i * bandH, LIGHTHOUSE_W, bandH + 1);
  }

  // Twinkling constellation stars
  for (let s = 0; s < 56; s++) {
    const sx = Math.floor(hash2d(s * 13, 101) * (LIGHTHOUSE_W - 20)) + 10;
    const sy = Math.floor(hash2d(s * 29, 207) * 136) + 12;
    const twinkle = 0.4 + 0.6 * Math.sin(t * 2.2 + s * 1.7);
    const col = s % 5 === 0 ? `rgba(254, 240, 138, ${twinkle.toFixed(2)})` : `rgba(224, 242, 254, ${twinkle.toFixed(2)})`;
    ctx.fillStyle = col;
    ctx.fillRect(sx, sy, s % 9 === 0 ? 2 : 1, s % 9 === 0 ? 2 : 1);
  }

  // Crescent Moon & soft aura (upper right sky)
  drawLayeredGlow(ctx, 514, 62, 34, 34, 186, 230, 253, 0.24, 4);
  ctx.fillStyle = '#f0f9ff';
  ctx.beginPath();
  ctx.arc(514, 62, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0c1c36';
  ctx.beginPath();
  ctx.arc(519, 59, 9, 0, Math.PI * 2);
  ctx.fill();

  // Deep Night Ocean (y = 158..244)
  rect(ctx, 0, 158, LIGHTHOUSE_W, 86, '#092036');
  rect(ctx, 0, 158, LIGHTHOUSE_W, 14, '#0f304d');
  // Moon & light shimmer ripples on sea
  for (let w = 0; w < 22; w++) {
    const wx = ((w * 47 + Math.floor(t * (10 + (w % 3) * 4))) % (LIGHTHOUSE_W + 40)) - 20;
    const wy = 166 + (w % 8) * 9;
    const ww = 12 + (w % 4) * 7;
    ctx.fillStyle =
      w % 3 === 0
        ? `rgba(103, 232, 249, ${(0.22 + brightBoost * 0.26).toFixed(2)})`
        : `rgba(253, 224, 71, ${(0.14 + brightBoost * 0.25).toFixed(2)})`;
    ctx.fillRect(wx, wy, ww, 2);
  }

  // Distant Midnight Mail Ship 「星潮号」 Silhouette (faint in fog before finale, sails proudly closer & lit up during finale!)
  const shipX = Math.round(lerpNum(528, 434, brightBoost));
  const shipY = Math.round(166 + Math.sin(t * 2.1) * 1.5);
  const shipAlpha = 0.28 + brightBoost * 0.72;
  ctx.save();
  ctx.globalAlpha = shipAlpha;
  // Hull
  rect(ctx, shipX - 24, shipY, 48, 9, '#1e293b');
  rect(ctx, shipX - 20, shipY + 9, 40, 3, '#0f172a');
  // Cabin & funnel
  rect(ctx, shipX - 12, shipY - 8, 22, 8, '#334155');
  rect(ctx, shipX + 2, shipY - 15, 6, 8, '#9f1239');
  // Mast & warm ship lanterns
  rect(ctx, shipX - 6, shipY - 22, 2, 16, '#cbd5e1');
  rect(ctx, shipX - 10, shipY - 5, 3, 3, '#fef08a');
  rect(ctx, shipX - 2, shipY - 5, 3, 3, '#fef08a');
  rect(ctx, shipX + 6, shipY - 5, 3, 3, '#fef08a');
  if (brightBoost > 0.25) {
    drawLayeredGlow(ctx, shipX, shipY - 6, 32, 18, 253, 224, 71, 0.34 * brightBoost, 3);
  }
  ctx.restore();

  // Drifting Silver Sea Fog Banks (part smoothly during finale symphony)
  const fogDensity = 1 - brightBoost * 0.65;
  for (let f = 0; f < 7; f++) {
    const fx = ((f * 110 + t * (8 + (f % 3) * 4)) % (LIGHTHOUSE_W + 160)) - 80;
    const fy = 152 + (f % 3) * 18;
    drawLayeredGlow(ctx, fx, fy, 78, 16, 186, 230, 253, 0.17 * fogDensity, 3);
  }

  // 2. Sweeping Golden-Cyan Fresnel Starlight Beams!
  const beamAngle = Math.sin(t * (0.55 + brightBoost * 0.35)) * 0.28;
  const beamAlpha = state.allCluesCollected ? 0.22 + brightBoost * 0.26 : 0.14;
  const lensCx = 320;
  const lensCy = 152;
  ctx.save();
  ctx.translate(lensCx, lensCy);
  // Left & Right sweeping golden-cyan volumetric twin wings
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * (0.06 + beamAngle * 0.45));
    // Outer cyan starlight halo wing
    ctx.fillStyle = `rgba(56, 189, 248, ${(beamAlpha * 0.65).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(side * 360, -96);
    ctx.lineTo(side * 360, 58);
    ctx.lineTo(0, 14);
    ctx.closePath();
    ctx.fill();
    // Inner warm golden beam core
    ctx.fillStyle = `rgba(253, 224, 71, ${(beamAlpha * 0.82).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(side * 360, -54);
    ctx.lineTo(side * 360, 28);
    ctx.lineTo(0, 8);
    ctx.closePath();
    ctx.fill();
    // Crisp white-gold inner filament
    ctx.fillStyle = `rgba(254, 249, 195, ${(beamAlpha * 0.72).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(side * 360, -18);
    ctx.lineTo(side * 360, 10);
    ctx.lineTo(0, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 3. Panoramic Iron Glass Dome Mullions & Curved Cupola Roof
  rect(ctx, 0, 0, LIGHTHOUSE_W, 24, '#111827');
  rect(ctx, 0, 24, LIGHTHOUSE_W, 4, '#b88d42');
  for (let mx = 52; mx < LIGHTHOUSE_W; mx += 76) {
    rect(ctx, mx, 26, 4, 212, '#1e293b');
    rect(ctx, mx + 1, 26, 1, 212, '#475569');
  }
  // Horizontal iron balcony rail outside glass
  rect(ctx, 0, 208, LIGHTHOUSE_W, 3, '#1e293b');
  rect(ctx, 0, 236, LIGHTHOUSE_W, 22, '#273545');
  rect(ctx, 0, 236, LIGHTHOUSE_W, 3, '#c89b4b');

  // 4. Central Starlight Fresnel Prism Lens Assembly (x = 320, y = 152)
  // Ornate octagonal brass pedestal base
  bevelRect(ctx, 286, 202, 68, 56, '#7c5322', OUTLINE);
  bevelRect(ctx, 294, 210, 52, 40, '#a67b34', OUTLINE);
  rect(ctx, 304, 218, 32, 24, '#1e293b');
  // Brass control wheel on pedestal
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(320, 230, 8, 0, Math.PI * 2);
  ctx.stroke();

  // Multi-tiered Glass Fresnel Prism Cage
  const prismPulse = 0.78 + 0.22 * Math.sin(t * (state.allCluesCollected ? 4.8 : 2.2));
  bevelRect(ctx, 290, 114, 60, 88, '#1e293b', OUTLINE);
  // Concentric crystal prism rings
  const prismGlow = state.allCluesCollected || brightBoost > 0.2;
  for (let ring = 0; ring < 5; ring++) {
    const ry = 120 + ring * 15;
    rect(ctx, 295, ry, 50, 11, prismGlow ? '#67e8f9' : '#38bdf8');
    rect(ctx, 299, ry + 2, 42, 6, prismGlow ? '#fef08a' : '#bae6fd');
    rect(ctx, 306, ry + 3, 28, 3, '#ffffff');
  }
  // Vertical brass prism struts rotating smoothly
  const strutOffset = Math.round(Math.sin(t * (state.counterweightFixed ? 1.8 : 0.7)) * 16);
  rect(ctx, 318 + strutOffset, 114, 4, 88, '#d4a64a');
  rect(ctx, 318 - strutOffset, 114, 3, 88, '#92400e');
  // Crown brass dome cap atop Fresnel lens
  bevelRect(ctx, 296, 102, 48, 12, '#b88d42', OUTLINE);
  bevelRect(ctx, 308, 92, 24, 10, '#d4a64a', OUTLINE);
  rect(ctx, 318, 82, 4, 10, '#fef08a');

  // Radiant core layered glow on lens
  drawLayeredGlow(
    ctx,
    320,
    154,
    (prismGlow ? 64 : 42) * prismPulse,
    (prismGlow ? 58 : 38) * prismPulse,
    253,
    224,
    71,
    prismGlow ? 0.42 + brightBoost * 0.26 : 0.22,
    4
  );
  drawLayeredGlow(
    ctx,
    320,
    154,
    34 * prismPulse,
    32 * prismPulse,
    103,
    232,
    249,
    prismGlow ? 0.34 : 0.16,
    3
  );

  // 5. Starlight Lantern Deck Brass-Inlaid Floor
  rect(ctx, 0, 256, LIGHTHOUSE_W, 64, '#1b2838');
  for (let fx = 28; fx < LIGHTHOUSE_W; fx += 44) {
    rect(ctx, fx, 258, 1, 60, '#2a3d54');
  }
  rect(ctx, 0, 256, LIGHTHOUSE_W, 3, '#d4a64a');
  rect(ctx, 40, 276, 560, 2, 'rgba(103, 232, 249, 0.28)');

  // Left Spiral Stairway Hatch Down to 3F
  drawSpiralStairway(ctx, 'left', 'down', t, state.hoveredHotspotId === 'stairs_down');
}

// ============================================================================
// Biologically-Accurate Koi-Density Marine Cast Sprites (~56px tall)
// ============================================================================

function drawMarineActorBody(
  ctx: CanvasRenderingContext2D,
  actor: LighthouseRenderActor,
  time: number
): void {
  const dir: -1 | 1 = actor.facing === 'right' ? 1 : -1;
  const tdir: -1 | 1 = -dir as -1 | 1;
  const walkCycle = actor.walking ? Math.sin(time * 12) : 0;
  const walkBob = actor.walking ? Math.abs(Math.sin(time * 12)) * 3 : Math.sin(time * 2.8 + actor.x) * 0.9;
  const lift = actor.hopOffset + walkBob;
  const sy = actor.squashY ?? 1;
  const sx = 1 / Math.sqrt(Math.max(0.78, Math.min(1.22, sy)));

  ctx.save();
  ctx.translate(Math.round(actor.x), Math.round(actor.y));

  // Contact shadow
  ctx.fillStyle = 'rgba(6, 10, 20, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 14, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Golden speaking halo underfoot
  if (actor.isSpeaking) {
    const pulse = 0.88 + 0.12 * Math.sin(time * 5.4);
    drawLayeredGlow(ctx, 0, 1, 22 * pulse, 7.5 * pulse, 251, 191, 36, 0.36, 3);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.82)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 1, Math.round(17 * pulse), Math.round(5.4 * pulse), 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(0, -Math.round(lift));
  ctx.scale(sx, sy);

  const legL = Math.round(walkCycle * 3);
  const legR = Math.round(-walkCycle * 3);
  const tailWag = Math.sin(time * (actor.walking ? 10 : 3.6) + actor.x) * 2;

  if (actor.species === 'seagull_captain') {
    // =========================================================================
    // 老海鸥船长「白帆」 — Strict Avian Seagull Anatomy (NO mammal ears/snout)
    // =========================================================================
    // White fanned gull tail feathers behind
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(tdir * 8 - 4, -17, 11, 7);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(tdir * 8 - 3, -16, 9, 5);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(tdir * 10 - 2, -14, 4, 2);

    // Orange webbed gull feet
    roundedPixelRect(ctx, -7 + legL, -7, 6, 7, '#f97316', OUTLINE, '#fdba74');
    roundedPixelRect(ctx, 2 + legR, -7, 6, 7, '#f97316', OUTLINE, '#fdba74');
    // Webbed toe spread
    rect(ctx, -8 + legL + (dir > 0 ? 2 : 0), -2, 8, 2, '#ea580c');
    rect(ctx, 1 + legR + (dir > 0 ? 2 : 0), -2, 8, 2, '#ea580c');

    // Weathered yellow rain slicker coat over navy mariner sweater
    roundedPixelRect(ctx, -11, -27, 22, 21, '#eab308', OUTLINE, '#fef08a', '#ca8a04');
    // Navy inner sweater V-neck
    rect(ctx, -4, -27, 8, 7, '#1e3a5f');
    rect(ctx, -2, -25, 4, 3, '#f8fafc'); // white maritime stripe
    // Raincoat brass buttons
    rect(ctx, dir * 2 - 1, -19, 2, 2, '#78350f');
    rect(ctx, dir * 2 - 1, -14, 2, 2, '#78350f');

    // Folded slate-and-white feathered gull wings (arms)
    const waveLift = actor.pose === 'wave' || actor.pose === 'salute' ? -10 : 0;
    roundedPixelRect(ctx, -14, -25, 5, 14, '#e2e8f0', OUTLINE, '#ffffff', '#64748b');
    roundedPixelRect(ctx, 9, -25 + waveLift, 5, 14, '#e2e8f0', OUTLINE, '#ffffff', '#64748b');
    // Slate-gray gull wingtip primaries
    rect(ctx, -13, -15, 3, 4, '#475569');
    rect(ctx, 10, -15 + waveLift, 3, 4, '#475569');

    // Crisp White Avian Seagull Head
    roundedPixelRect(ctx, -11, -46, 22, 20, '#f8fafc', OUTLINE, '#ffffff', '#cbd5e1');
    // Subtle silver-grey nape feather tuft
    rect(ctx, tdir * 8 - 2, -44, 5, 11, '#cbd5e1');

    // Authentic Hooked Golden-Yellow Seagull Beak (with tiny red coastal-gull spot!)
    const beakX = dir > 0 ? 9 : -18;
    roundedPixelRect(ctx, beakX, -36, 9, 5, '#facc15', OUTLINE, '#fef08a', '#d97706');
    rect(ctx, dir > 0 ? beakX + 5 : beakX + 2, -33, 2, 2, '#ef4444'); // red lower-mandible spot!

    // Keen captain eyes & fluffy white feather-brows
    const eyeX = dir > 0 ? 3 : -6;
    const eyeX2 = dir > 0 ? -5 : 2;
    rect(ctx, eyeX, -39, 3, 4, '#0f172a');
    px(ctx, eyeX + (dir > 0 ? 1 : 0), -38, '#ffffff');
    rect(ctx, eyeX2, -39, 3, 4, '#0f172a');
    px(ctx, eyeX2 + (dir > 0 ? 1 : 0), -38, '#ffffff');
    rect(ctx, eyeX - 1, -41, 5, 2, '#e2e8f0');
    rect(ctx, eyeX2 - 1, -41, 5, 2, '#e2e8f0');

    // Navy Peaked Sea-Captain Cap with Gold Anchor Emblem
    roundedPixelRect(ctx, -12, -53, 24, 8, '#1e3a5f', OUTLINE, '#3b82f6');
    rect(ctx, dir > 0 ? -6 : -14, -46, 20, 3, '#0f172a'); // cap visor
    rect(ctx, -11, -47, 22, 2, '#fbbf24'); // gold braid
    rect(ctx, -2, -51, 4, 3, '#fef08a'); // anchor emblem
  } else if (actor.species === 'sea_otter_postman') {
    // =========================================================================
    // 小海獭邮差「潮汐」 — Strict Mustelid Sea Otter Anatomy
    // =========================================================================
    // Broad flat rudder-like brown swimming otter tail behind
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.ellipse(tdir * 11, -12 + tailWag * 0.4, 9.5, 4.2, tdir * -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4226';
    ctx.beginPath();
    ctx.ellipse(tdir * 11, -12 + tailWag * 0.4, 8.2, 3.0, tdir * -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8b5a36';
    ctx.beginPath();
    ctx.ellipse(tdir * 11, -13 + tailWag * 0.4, 5.5, 1.4, tdir * -0.22, 0, Math.PI * 2);
    ctx.fill();

    // Dark otter webbed paws / postman boots
    roundedPixelRect(ctx, -7 + legL, -7, 6, 7, '#452815', OUTLINE, '#78492a');
    roundedPixelRect(ctx, 1 + legR, -7, 6, 7, '#452815', OUTLINE, '#78492a');

    // Teal & cream coastal postman vest + leather mail satchel
    roundedPixelRect(ctx, -10, -26, 20, 20, '#0284c7', OUTLINE, '#38bdf8', '#0369a1');
    rect(ctx, -3, -25, 6, 16, '#fef3c7'); // cream inner shirt
    // Diagonal brown leather postal strap & side pouch
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-8, -25);
    ctx.lineTo(7, -11);
    ctx.stroke();
    roundedPixelRect(ctx, tdir * 8 - 3, -17, 7, 9, '#92400e', OUTLINE, '#d97706');
    // Aqua sea-glass bottle peeking out of satchel
    rect(ctx, tdir * 8 - 1, -21, 3, 5, '#67e8f9');

    // Otter arms (holding glowing sea-glass bottle when pose === 'hold_bottle')
    const armLift = actor.pose === 'wave' ? -9 : actor.pose === 'hold_bottle' ? -4 : 0;
    roundedPixelRect(ctx, -13, -24, 5, 12, '#7c4d2b', OUTLINE, '#a66e44');
    roundedPixelRect(ctx, 8, -24 + armLift, 5, 12, '#7c4d2b', OUTLINE, '#a66e44');
    if (actor.pose === 'hold_bottle') {
      const bx = dir > 0 ? 11 : -16;
      roundedPixelRect(ctx, bx, -24, 6, 10, '#22d3ee', OUTLINE, '#a5f3fc');
      rect(ctx, bx + 1, -26, 4, 2, '#92400e');
    }

    // Small rounded side-set sea otter ears (strictly small rounded mustelid ears!)
    roundedPixelRect(ctx, -12, -42, 4, 4, '#6b4226', OUTLINE);
    roundedPixelRect(ctx, 8, -42, 4, 4, '#6b4226', OUTLINE);

    // Glossy chestnut sea-otter head with creamy facial mask & whiskers
    roundedPixelRect(ctx, -11, -45, 22, 20, '#855231', OUTLINE, '#a66e44', '#5c361d');
    // Cream otter cheek/muzzle fur
    rect(ctx, -8, -36, 16, 10, '#fef3c7');
    rect(ctx, -6, -38, 12, 3, '#fde68a');
    // Glossy dark button nose & smile
    rect(ctx, dir * 2 - 2, -35, 4, 3, '#1e1b18');
    px(ctx, dir * 2 - 1, -35, '#94a3b8');
    // Cute otter cheek whiskers
    rect(ctx, -10, -33, 3, 1, '#5c361d');
    rect(ctx, 7, -33, 3, 1, '#5c361d');
    // Bright dark otter eyes
    const e1 = dir > 0 ? 3 : -6;
    const e2 = dir > 0 ? -5 : 2;
    rect(ctx, e1, -40, 3, 4, '#120b1e');
    px(ctx, e1 + 1, -39, '#ffffff');
    rect(ctx, e2, -40, 3, 4, '#120b1e');
    px(ctx, e2 + 1, -39, '#ffffff');

    // Cute aqua postman cap with wave badge
    roundedPixelRect(ctx, -10, -51, 20, 7, '#0ea5e9', OUTLINE, '#7dd3fc');
    rect(ctx, dir > 0 ? -5 : -12, -45, 17, 2, '#0369a1');
    rect(ctx, -2, -49, 4, 2, '#fef08a');
  } else {
    // =========================================================================
    // 白鲸气象官「霜鲸」 — Strict Cetacean Beluga Whale Anatomy (ZERO ears!)
    // =========================================================================
    // Smooth curved white beluga tail fluke behind
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.ellipse(tdir * 12, -13 + tailWag * 0.4, 8, 5, tdir * -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.ellipse(tdir * 12, -13 + tailWag * 0.4, 6.5, 3.8, tdir * -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(tdir * 14, -16 + tailWag * 0.4, 4, 2.5, tdir * -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Tall navy maritime boots
    roundedPixelRect(ctx, -8 + legL, -8, 7, 8, '#1e293b', OUTLINE, '#475569');
    roundedPixelRect(ctx, 1 + legR, -8, 7, 8, '#1e293b', OUTLINE, '#475569');

    // Tailored Navy & Brass Meteorologist Greatcoat (broad dignified stance)
    roundedPixelRect(ctx, -12, -28, 24, 21, '#1e3a5f', OUTLINE, '#38bdf8', '#0f172a');
    // Crisp white scarf collar & brass barometer medallion
    rect(ctx, -6, -28, 12, 5, '#e0f2fe');
    rect(ctx, -2, -22, 4, 4, '#fbbf24');
    rect(ctx, -1, -21, 2, 2, '#fef9c3');
    // Gold double-breasted buttons
    rect(ctx, -6, -18, 2, 2, '#fbbf24');
    rect(ctx, 4, -18, 2, 2, '#fbbf24');
    rect(ctx, -6, -13, 2, 2, '#fbbf24');
    rect(ctx, 4, -13, 2, 2, '#fbbf24');

    // Streamlined white beluga pectoral flippers in navy coat cuffs
    const fLift = actor.pose === 'hold_fork' || actor.pose === 'salute' ? -8 : 0;
    roundedPixelRect(ctx, -16, -25, 5, 13, '#1e3a5f', OUTLINE, '#38bdf8');
    roundedPixelRect(ctx, -16, -14, 5, 5, '#f0f9ff', OUTLINE, '#ffffff');
    roundedPixelRect(ctx, 11, -25 + fLift, 5, 13, '#1e3a5f', OUTLINE, '#38bdf8');
    roundedPixelRect(ctx, 11, -14 + fLift, 5, 5, '#f0f9ff', OUTLINE, '#ffffff');

    // Holding brass harmonic tuning fork when pose === 'hold_fork'
    if (actor.pose === 'hold_fork') {
      const fx = dir > 0 ? 15 : -19;
      rect(ctx, fx + 1, -28, 2, 8, '#f59e0b');
      rect(ctx, fx - 1, -37, 2, 10, '#fde047');
      rect(ctx, fx + 3, -37, 2, 10, '#fde047');
      rect(ctx, fx - 1, -29, 6, 2, '#fbbf24');
    }

    // Iconic Pearlescent Rounded Beluga Whale Melon Head (NO EARS!)
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.ellipse(0, -40, 14, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0f9ff';
    ctx.beginPath();
    ctx.ellipse(0, -40, 12.6, 11.6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Prominent rounded beluga melon brow shine
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(dir * 3, -44, 7.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Soft ice-blue chin shade
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.ellipse(0, -32, 9.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gentle beluga whale smile & serene sky-blue eyes
    const be1 = dir > 0 ? 4 : -7;
    const be2 = dir > 0 ? -5 : 2;
    rect(ctx, be1, -39, 3, 4, '#0369a1');
    px(ctx, be1 + 1, -38, '#ffffff');
    rect(ctx, be2, -39, 3, 4, '#0369a1');
    px(ctx, be2 + 1, -38, '#ffffff');
    // Iconic serene curved beluga smile
    rect(ctx, dir > 0 ? 1 : -8, -33, 7, 1, '#0284c7');
    px(ctx, dir > 0 ? 8 : -9, -34, '#0284c7');

    // Tiny brass meteorological monocle / brow band (fits cleanly without ears)
    rect(ctx, -10, -49, 20, 2, '#b88d42');
    rect(ctx, dir * 3 - 2, -51, 5, 4, '#fbbf24');
    rect(ctx, dir * 3 - 1, -50, 3, 2, '#67e8f9');
  }

  ctx.restore();
}

function drawMarineActorOverlay(
  ctx: CanvasRenderingContext2D,
  actor: LighthouseRenderActor,
  time: number
): void {
  const cx = Math.round(actor.x);
  const cy = Math.round(actor.y);

  // Emote pip above head
  if (actor.emote && actor.emote !== 'none') {
    const bob = Math.round(Math.sin(time * 5.2 + actor.x) * 2.5);
    const ey = cy - 66 - Math.round(actor.hopOffset) + bob;
    const emoteMap: Record<Exclude<LighthouseEmoteId, 'none'>, { icon: string; col: string }> = {
      idea: { icon: '💡', col: '#fde047' },
      sparkle: { icon: '✨', col: '#fef08a' },
      music: { icon: '🎵', col: '#67e8f9' },
      sweat: { icon: '💧', col: '#93c5fd' },
      shock: { icon: '❗', col: '#fca5a5' },
      heart: { icon: '💛', col: '#fde047' },
    };
    const em = emoteMap[actor.emote];
    drawSteppedPill(ctx, cx - 10, ey - 8, 20, 16, 'rgba(15, 23, 42, 0.92)', em.col, 'rgba(255,255,255,0.45)');
    ctx.save();
    ctx.font = '10px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(em.icon, cx, ey);
    ctx.restore();
  }

  // Crisp stepped nameplate below feet
  const label = actor.name;
  ctx.save();
  ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
  const tw = Math.ceil(ctx.measureText(label).width);
  const pillW = Math.max(36, tw + (actor.isSpeaking ? 16 : 12));
  const pillH = 13;
  const pillX = Math.max(6, Math.min(LIGHTHOUSE_W - pillW - 6, Math.round(cx - pillW / 2)));
  const pillY = cy + 6;

  drawSteppedPill(
    ctx,
    pillX,
    pillY,
    pillW,
    pillH,
    actor.isSpeaking ? 'rgba(28, 22, 46, 0.94)' : 'rgba(15, 23, 42, 0.86)',
    actor.isSpeaking ? '#fbbf24' : '#64748b',
    actor.isSpeaking ? 'rgba(254, 240, 138, 0.78)' : 'rgba(148, 163, 184, 0.45)'
  );
  if (actor.isSpeaking) {
    const pip = Math.sin(time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
    rect(ctx, pillX + 3, pillY + 6, 2, 2, pip);
    rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, pip);
  }
  ctx.fillStyle = actor.isSpeaking ? '#fef08a' : '#f1f5f9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, pillX + Math.floor(pillW / 2), pillY + 7);
  ctx.restore();
}

function drawPlayerNameplate(ctx: CanvasRenderingContext2D, state: LighthouseRenderState): void {
  const label = state.playerName || '旅人';
  const speaking = state.playerSpeaking;
  const cx = Math.round(state.playerX);

  ctx.save();
  ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
  const tw = Math.ceil(ctx.measureText(label).width);
  const pillW = Math.max(36, tw + (speaking ? 16 : 12));
  const pillH = 13;
  const pillX = Math.max(6, Math.min(LIGHTHOUSE_W - pillW - 6, Math.round(cx - pillW / 2)));
  const pillY = LIGHTHOUSE_FLOOR_Y + 6;

  drawSteppedPill(
    ctx,
    pillX,
    pillY,
    pillW,
    pillH,
    speaking ? 'rgba(28, 22, 46, 0.94)' : 'rgba(15, 23, 42, 0.86)',
    speaking ? '#fbbf24' : '#38bdf8',
    speaking ? 'rgba(254, 240, 138, 0.78)' : 'rgba(125, 211, 252, 0.5)'
  );
  if (speaking) {
    const pip = Math.sin(state.time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
    rect(ctx, pillX + 3, pillY + 6, 2, 2, pip);
    rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, pip);
  }
  ctx.fillStyle = speaking ? '#fef08a' : '#e0f2fe';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, pillX + Math.floor(pillW / 2), pillY + 7);
  ctx.restore();
}

// ============================================================================
// Interactive Clue Beacons, Walk Target Ripple & Stairway Signposts
// ============================================================================

function drawWalkTargetBeacon(ctx: CanvasRenderingContext2D, x: number, time: number): void {
  const pulse = (time * 2.4) % 1;
  const rx = 8 + pulse * 14;
  const ry = 3 + pulse * 5;
  const alpha = (1 - pulse) * 0.72;
  ctx.save();
  ctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(Math.round(x), LIGHTHOUSE_FLOOR_Y + 2, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawCluesAndStairBeacons(
  ctx: CanvasRenderingContext2D,
  state: LighthouseRenderState
): void {
  if (!state.showInteractiveMarkers) return;
  const t = state.time;

  // 1. Clue & Prism Lens Hotspots
  for (const clue of state.clues) {
    const cx = Math.round(clue.x + clue.w / 2);
    const active =
      state.hoveredHotspotId === clue.id || state.nearbyHotspotId === clue.id;
    const pulse = 0.65 + 0.35 * Math.sin(t * 4.4 + clue.x * 0.04);
    const bob = Math.round(Math.sin(t * 3.8 + clue.x * 0.03) * 3);

    if (!clue.inspected || clue.isFinaleTrigger) {
      const isGoldenStar = Boolean(clue.isFinaleTrigger && clue.finaleReady);
      const borderCol = isGoldenStar
        ? '#67e8f9'
        : active
          ? '#fde047'
          : '#f59e0b';
      const x1 = Math.round(clue.x);
      const y1 = Math.round(clue.y);
      const x2 = Math.round(clue.x + clue.w);
      const y2 = Math.round(clue.y + clue.h);
      const arm = active ? 8 : 6;

      ctx.fillStyle = isGoldenStar
        ? `rgba(103, 232, 249, ${(0.12 + 0.08 * pulse).toFixed(2)})`
        : active
          ? 'rgba(253, 224, 71, 0.14)'
          : 'rgba(251, 191, 36, 0.06)';
      ctx.fillRect(x1, y1, clue.w, clue.h);

      // 4 crisp corner brackets
      ctx.fillStyle = borderCol;
      ctx.fillRect(x1, y1, arm, 2);
      ctx.fillRect(x1, y1, 2, arm);
      ctx.fillRect(x2 - arm, y1, arm, 2);
      ctx.fillRect(x2 - 2, y1, 2, arm);
      ctx.fillRect(x1, y2 - 2, arm, 2);
      ctx.fillRect(x1, y2 - arm, 2, arm);
      ctx.fillRect(x2 - arm, y2 - 2, arm, 2);
      ctx.fillRect(x2 - 2, y2 - arm, 2, arm);

      // Floating diamond beacon
      const beaconY = Math.max(58, Math.round(clue.y - 8)) + bob;
      drawLayeredGlow(
        ctx,
        cx,
        beaconY,
        active || isGoldenStar ? 20 : 13,
        active || isGoldenStar ? 16 : 10,
        isGoldenStar ? 103 : 251,
        isGoldenStar ? 232 : 191,
        isGoldenStar ? 249 : 36,
        active || isGoldenStar ? 0.44 : 0.25 * pulse,
        3
      );
      rect(ctx, cx - 1, beaconY - 5, 3, 11, OUTLINE);
      rect(ctx, cx - 3, beaconY - 3, 7, 7, OUTLINE);
      rect(ctx, cx - 5, beaconY - 1, 11, 3, OUTLINE);
      rect(ctx, cx, beaconY - 4, 1, 9, isGoldenStar ? '#38bdf8' : '#f59e0b');
      rect(ctx, cx - 2, beaconY - 2, 5, 5, isGoldenStar ? '#67e8f9' : '#fbbf24');
      rect(ctx, cx - 4, beaconY, 9, 1, isGoldenStar ? '#38bdf8' : '#f59e0b');
      rect(ctx, cx - 1, beaconY - 2, 2, 2, '#ffffff');

      // Label pill cleanly above beacon
      const labelText = `${clue.emoji} ${clue.label}`;
      ctx.save();
      ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
      const textW = Math.ceil(ctx.measureText(labelText).width);
      const pillW = Math.max(54, Math.min(186, textW + 16));
      const pillH = 16;
      const pillX = Math.max(8, Math.min(LIGHTHOUSE_W - pillW - 8, Math.round(cx - pillW / 2)));
      const pillY = Math.max(38, beaconY - 23);

      drawSteppedPill(
        ctx,
        pillX,
        pillY,
        pillW,
        pillH,
        isGoldenStar
          ? 'rgba(8, 34, 52, 0.94)'
          : active
            ? 'rgba(34, 24, 50, 0.94)'
            : 'rgba(15, 23, 42, 0.88)',
        borderCol,
        isGoldenStar ? 'rgba(165, 243, 252, 0.8)' : 'rgba(254, 249, 195, 0.7)'
      );
      ctx.fillStyle = isGoldenStar ? '#ecfeff' : active ? '#fef9c3' : '#fde68a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, pillX + Math.floor(pillW / 2), pillY + 8);
      ctx.restore();
    } else {
      // Inspected clue: calm emerald checkmark badge
      const badgeY = Math.max(54, Math.round(clue.y - 4));
      drawLayeredGlow(ctx, cx, badgeY, 10, 10, 16, 185, 129, active ? 0.3 : 0.14, 2);
      const bx = cx - 6;
      const by = badgeY - 6;
      drawSteppedPill(ctx, bx, by, 13, 13, '#065f46', active ? '#6ee7b7' : '#34d399', 'rgba(167,243,208,0.55)');
      rect(ctx, bx + 3, by + 6, 2, 2, '#ecfdf5');
      rect(ctx, bx + 4, by + 7, 2, 2, '#ecfdf5');
      rect(ctx, bx + 6, by + 6, 2, 2, '#ecfdf5');
      rect(ctx, bx + 7, by + 5, 2, 2, '#ecfdf5');
      rect(ctx, bx + 8, by + 4, 2, 2, '#a7f3d0');

      if (active) {
        const labelText = `✓ ${clue.label}`;
        ctx.save();
        ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
        const textW = Math.ceil(ctx.measureText(labelText).width);
        const pillW = Math.max(52, Math.min(168, textW + 14));
        const pillH = 16;
        const pillX = Math.max(8, Math.min(LIGHTHOUSE_W - pillW - 8, Math.round(cx - pillW / 2)));
        const pillY = Math.max(38, by - 20);
        drawSteppedPill(ctx, pillX, pillY, pillW, pillH, 'rgba(8, 32, 26, 0.92)', '#34d399', 'rgba(167,243,208,0.55)');
        ctx.fillStyle = '#a7f3d0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, pillX + Math.floor(pillW / 2), pillY + 8);
        ctx.restore();
      }
    }
  }

  // 2. Stairway Down / Up Floating Signposts
  const drawStairBadge = (
    x: number,
    text: string,
    accentHex: string,
    hovered: boolean
  ) => {
    const bob = Math.round(Math.sin(t * 3.4) * 2);
    ctx.save();
    ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
    const tw = Math.ceil(ctx.measureText(text).width);
    const pw = Math.max(58, tw + 14);
    const ph = 17;
    const px0 = Math.max(6, Math.min(LIGHTHOUSE_W - pw - 6, Math.round(x - pw / 2)));
    const py0 = 104 + bob;
    drawSteppedPill(
      ctx,
      px0,
      py0,
      pw,
      ph,
      hovered ? 'rgba(14, 34, 54, 0.96)' : 'rgba(15, 23, 42, 0.88)',
      hovered ? '#fef08a' : accentHex,
      'rgba(224, 242, 254, 0.6)'
    );
    ctx.fillStyle = hovered ? '#fef08a' : '#e0f2fe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, px0 + Math.floor(pw / 2), py0 + 8.5);
    ctx.restore();
  };

  if (state.hasStairsDown && state.stairsDownLabel) {
    drawStairBadge(
      STAIRS_DOWN_X,
      `↓ ${state.stairsDownLabel}`,
      '#f59e0b',
      state.hoveredHotspotId === 'stairs_down'
    );
  }
  if (state.hasStairsUp && state.stairsUpLabel) {
    drawStairBadge(
      STAIRS_UP_X,
      `↑ ${state.stairsUpLabel}`,
      '#38bdf8',
      state.hoveredHotspotId === 'stairs_up'
    );
  }
}

// ============================================================================
// Stage Cue Atmospheric Overlays (Zero Blur)
// ============================================================================

function drawStageCueOverlay(ctx: CanvasRenderingContext2D, state: LighthouseRenderState): void {
  const cue = state.stageCue;
  const t = state.time;

  if (cue === 'warm_hearth') {
    const p = 0.85 + 0.15 * Math.sin(t * 5.2);
    drawLayeredGlow(ctx, 130, 224, 110, 74, 251, 146, 60, 0.16 * p, 4);
  } else if (cue === 'mist_swirl') {
    for (let i = 0; i < 6; i++) {
      const fx = ((i * 118 - t * (16 + (i % 3) * 6)) % (LIGHTHOUSE_W + 120) + (LIGHTHOUSE_W + 120)) % (LIGHTHOUSE_W + 120) - 60;
      const fy = 266 + (i % 3) * 12;
      drawLayeredGlow(ctx, fx, fy, 64, 14, 148, 220, 242, 0.15, 3);
    }
  } else if (cue === 'harmonic_wave') {
    for (let k = 0; k < 3; k++) {
      const r = 24 + ((t * 54 + k * 42) % 130);
      const a = Math.max(0, 0.4 - r / 340);
      ctx.strokeStyle = `rgba(103, 232, 249, ${a.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(state.floorId === 'lantern_deck' ? 320 : 454, state.floorId === 'lantern_deck' ? 154 : 188, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (cue === 'starlight_symphony' || state.symphonyProgress > 0.05) {
    const strength = Math.max(state.symphonyProgress, cue === 'starlight_symphony' ? 0.85 : 0);
    // Shimmering golden-cyan stardust motes floating upward across the glass dome
    for (let m = 0; m < 30; m++) {
      const mx = ((m * 43 + t * (10 + (m % 4) * 3)) % (LIGHTHOUSE_W - 24)) + 12;
      const my = ((m * 37 - t * (14 + (m % 3) * 5)) % 260 + 260) % 260 + 28;
      const tw = 0.45 + 0.55 * Math.sin(t * 4.2 + m * 1.9);
      ctx.fillStyle =
        m % 2 === 0
          ? `rgba(254, 240, 138, ${(0.85 * tw * strength).toFixed(2)})`
          : `rgba(103, 232, 249, ${(0.85 * tw * strength).toFixed(2)})`;
      ctx.fillRect(Math.round(mx), Math.round(my), m % 4 === 0 ? 2 : 1, m % 4 === 0 ? 2 : 1);
    }
  }
}

function drawForegroundSill(ctx: CanvasRenderingContext2D): void {
  rect(ctx, 0, 320, LIGHTHOUSE_W, 40, '#090e17');
  rect(ctx, 0, 320, LIGHTHOUSE_W, 3, '#1e293b');
  rect(ctx, 0, 323, LIGHTHOUSE_W, 1, '#b88d42');
  drawRivetStrip(ctx, 18, 328, 22, 29, 0, '#64748b', '#05080f');
}

// ============================================================================
// Main Exported Renderer Entrypoint
// ============================================================================

export function renderLighthouseFloor(
  ctx: CanvasRenderingContext2D,
  state: LighthouseRenderState
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Base fill
  rect(ctx, 0, 0, LIGHTHOUSE_W, LIGHTHOUSE_H, '#090e17');

  // 1. Floor-specific Koi-Density architectural backdrop
  switch (state.floorId) {
    case 'watchroom':
      drawWatchroomFloor(ctx, state);
      break;
    case 'logroom':
      drawLogroomFloor(ctx, state);
      break;
    case 'clockwork':
      drawClockworkFloor(ctx, state);
      break;
    case 'lantern_deck':
    default:
      drawLanternDeckFloor(ctx, state);
      break;
  }

  // 2. Click-to-walk destination ripple
  if (state.walkTargetX !== null && state.showInteractiveMarkers) {
    drawWalkTargetBeacon(ctx, state.walkTargetX, state.time);
  }

  // 3. Clue & Stairway Beacons (cleanly hidden during cutscenes!)
  drawCluesAndStairBeacons(ctx, state);

  // 4. Y-Sorted Cast + Player (1.52x Scale matching ~56px Koi-Density NPCs!)
  const timeMs = Math.max(0, state.time * 1000);
  type DepthItem =
    | { kind: 'actor'; y: number; order: number; actor: LighthouseRenderActor }
    | { kind: 'player'; y: number; order: number };

  const items: DepthItem[] = state.actors.map((actor, idx) => ({
    kind: 'actor',
    y: actor.y,
    order: idx,
    actor,
  }));
  items.push({ kind: 'player', y: LIGHTHOUSE_FLOOR_Y, order: 1000 });
  items.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.order - b.order));

  for (const item of items) {
    if (item.kind === 'actor') {
      drawMarineActorBody(ctx, item.actor, state.time);
    } else {
      // Subtle golden ring underfoot when player speaks
      if (state.playerSpeaking) {
        const pulse = 0.88 + 0.12 * Math.sin(state.time * 5.2);
        drawLayeredGlow(
          ctx,
          state.playerX,
          LIGHTHOUSE_FLOOR_Y + 1,
          22 * pulse,
          7.5 * pulse,
          251,
          191,
          36,
          0.36,
          3
        );
        ctx.save();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(
          Math.round(state.playerX),
          LIGHTHOUSE_FLOOR_Y + 1,
          Math.round(17 * pulse),
          Math.round(5.4 * pulse),
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      }

      // Player rendered at 1.52x scale matching Koi-Density NPC stature
      const playerScale = 1.52;
      ctx.save();
      ctx.translate(
        Math.round(state.playerX),
        Math.round(LIGHTHOUSE_FLOOR_Y - state.playerHopY)
      );
      ctx.scale(playerScale, playerScale);
      drawWorldCharacter(
        ctx,
        0,
        0,
        state.character,
        state.facing,
        state.walking,
        timeMs,
        false
      );
      ctx.restore();
    }
  }

  // 5. Atmospheric stage cue overlays + foreground diorama sill
  drawStageCueOverlay(ctx, state);
  drawForegroundSill(ctx);

  // 6. Crisp unobstructed Actor & Player nameplates / emotes on top
  for (const actor of state.actors) {
    drawMarineActorOverlay(ctx, actor, state.time);
  }
  drawPlayerNameplate(ctx, state);

  ctx.restore();
}
