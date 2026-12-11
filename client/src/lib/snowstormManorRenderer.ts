/**
 * 《暴风雪山庄 · 雪松古堡密室录》 Koi-Fish-Density 640x360 Pixel Canvas Renderer
 * Strictly zero canvas blur filters — all firelight, blizzard gusts, candle halos,
 * lantern cones, and alpine dawn rays are composed with crisp integer pixel art,
 * stepped bevels, layered translucent polygons, and offscreen light masks.
 */

import type { CharacterConfig } from './character';
import {
  bevelRect,
  drawWorldCharacter,
  hash2d,
  px,
  rect,
  shadeHex,
} from './pixelRenderer';
import { drawKoiActorBody, drawKoiActorOverlay } from './storyTheaterActors';
import type { StoryRenderActor } from './storyTheaterTypes';
import type { ManorRoomId, ManorStageCue } from './snowstormManorScript';

export const MANOR_W = 640;
export const MANOR_H = 360;
export const MANOR_FLOOR_Y = 278;

export interface ManorRenderHotspot {
  id: string;
  kind: 'clue' | 'suspect';
  x: number;
  y: number;
  w: number;
  h: number;
  emoji: string;
  label: string;
  completed: boolean;
}

export interface ManorDoorIndicator {
  side: 'left' | 'right';
  label: string;
  highlight?: boolean;
}

export interface ManorRenderState {
  roomId: ManorRoomId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  character: CharacterConfig;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  storyActors: StoryRenderActor[];
  /** Empty during cutscenes so floating speech bubbles stay 100% unobstructed */
  storyClues: ManorRenderHotspot[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  doors: ManorDoorIndicator[];
  cellarUnlocked: boolean;
  hollowCaskOpened: boolean;
  stageCue: ManorStageCue;
  dawnProgress: number; // 0..1
}

// Cached offscreen darkness mask canvas (640x360, zero per-frame allocation)
let cachedManorMask: HTMLCanvasElement | null = null;
function getManorMaskCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedManorMask) {
    cachedManorMask = document.createElement('canvas');
    cachedManorMask.width = MANOR_W;
    cachedManorMask.height = MANOR_H;
  }
  return cachedManorMask;
}

// ============================================================================
// Crisp Micro-Pixel Primitives (Zero Blur)
// ============================================================================

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number
): string {
  const k = clamp01(t);
  return `rgb(${Math.round(lerpNum(c1[0], c2[0], k))},${Math.round(
    lerpNum(c1[1], c2[1], k)
  )},${Math.round(lerpNum(c1[2], c2[2], k))})`;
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
) {
  for (let i = steps; i >= 1; i--) {
    const frac = i / steps;
    const alpha = (maxAlpha / steps) * (1.25 - frac * 0.55);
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
  maxAlpha: number,
  slantX = 0
) {
  const layers = [
    { scale: 1.0, alpha: maxAlpha * 0.24 },
    { scale: 0.74, alpha: maxAlpha * 0.34 },
    { scale: 0.48, alpha: maxAlpha * 0.46 },
  ];
  for (const l of layers) {
    const tw = (topW * l.scale) / 2;
    const bw = (botW * l.scale) / 2;
    ctx.fillStyle = `rgba(${r},${g},${b},${l.alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(Math.round(topX - tw), Math.round(topY));
    ctx.lineTo(Math.round(topX + tw), Math.round(topY));
    ctx.lineTo(Math.round(topX + slantX + bw), Math.round(topY + height));
    ctx.lineTo(Math.round(topX + slantX - bw), Math.round(topY + height));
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
  bg: string,
  border: string,
  topHighlight?: string
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = border;
  ctx.fillRect(rx, ry - 1, rw, rh + 2);
  ctx.fillRect(rx - 1, ry, rw + 2, rh);
  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, rw, rh);
  if (topHighlight && rw > 2) {
    ctx.fillStyle = topHighlight;
    ctx.fillRect(rx + 1, ry, rw - 2, 1);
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
) {
  const hi = shadeHex(base, 0.14);
  const sh = shadeHex(base, -0.22);
  const grain = shadeHex(base, -0.1);
  rect(ctx, x, y, w, h, base);
  for (let py = y; py < y + h; py += plankH) {
    rect(ctx, x, py, w, 1, hi);
    if (py + plankH - 1 < y + h) {
      rect(ctx, x, py + plankH - 1, w, 1, sh);
    }
    const rowIdx = Math.floor(py / plankH);
    for (let px0 = x + 4; px0 < x + w - 8; px0 += 20) {
      const hv = hash2d(px0, rowIdx * 19);
      if (hv > 0.44) {
        const len = 5 + Math.floor(hv * 11);
        const oy = 2 + Math.floor((hv * 100) % Math.max(1, plankH - 4));
        rect(ctx, px0, py + oy, Math.min(len, x + w - px0), 1, grain);
      }
    }
    const jointX = x + ((rowIdx * 83 + 31) % Math.max(16, w - 12));
    rect(ctx, jointX, py + 1, 1, Math.min(plankH - 2, y + h - py - 1), sh);
  }
}

function drawStoneBlocks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  bw = 24,
  bh = 14
) {
  const mortar = shadeHex(base, -0.35);
  const hi = shadeHex(base, 0.14);
  const sh = shadeHex(base, -0.16);
  rect(ctx, x, y, w, h, mortar);
  let row = 0;
  for (let py = y; py < y + h; py += bh) {
    const offset = (row % 2) * Math.floor(bw / 2);
    for (let px0 = x - offset; px0 < x + w; px0 += bw) {
      const bx = Math.max(x, px0 + 1);
      const bxEnd = Math.min(x + w, px0 + bw - 1);
      const byEnd = Math.min(y + h, py + bh - 1);
      const rw = bxEnd - bx;
      const rh = byEnd - (py + 1);
      if (rw <= 1 || rh <= 1) continue;
      const v = hash2d(px0 + 99, py * 3);
      const col = v > 0.66 ? hi : v < 0.28 ? sh : base;
      rect(ctx, bx, py + 1, rw, rh, col);
      rect(ctx, bx, py + 1, rw, 1, shadeHex(col, 0.12));
      if (rh > 4 && v > 0.52) {
        px(ctx, bx + 3, py + 3, shadeHex(col, -0.18));
      }
    }
    row += 1;
  }
}

// ============================================================================
// Alpine Blizzard Gothic Window (Animated Howling Snow -> Golden Sunrise Dawn)
// ============================================================================

function drawGothicBlizzardWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number,
  dawn: number,
  opts: { arched?: boolean; frost?: number; snowSpeed?: number } = {}
) {
  const arched = opts.arched ?? true;
  const frost = opts.frost ?? 0.3;
  const snowSpeed = opts.snowSpeed ?? 1;

  // Outer carved stone/oak casing
  bevelRect(ctx, x - 3, y - 3, w + 6, h + 6, '#3b2b20', '#120b14');
  if (arched) {
    rect(ctx, x + 6, y - 6, w - 12, 4, '#3b2b20');
    rect(ctx, x + 14, y - 8, w - 28, 3, '#4c382a');
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Banded alpine night sky -> warm golden-rose sunrise sky
  const bands = 8;
  const bandH = Math.ceil(h / bands);
  for (let i = 0; i < bands; i++) {
    const f = i / (bands - 1);
    const nightCol: [number, number, number] = [
      lerpNum(9, 26, f),
      lerpNum(16, 42, f),
      lerpNum(34, 68, f),
    ];
    const dawnCol: [number, number, number] = [
      lerpNum(74, 252, f),
      lerpNum(68, 194, f),
      lerpNum(122, 126, f),
    ];
    ctx.fillStyle = lerpRgb(nightCol, dawnCol, dawn);
    ctx.fillRect(x, y + i * bandH, w, bandH + 1);
  }

  // Distant snowy alpine peaks
  const peakColor = lerpRgb([22, 34, 56], [134, 102, 128], dawn);
  const peakSnow = lerpRgb([148, 178, 212], [255, 232, 198], dawn);
  ctx.fillStyle = peakColor;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x + w * 0.25, y + h * 0.48);
  ctx.lineTo(x + w * 0.55, y + h * 0.72);
  ctx.lineTo(x + w * 0.82, y + h * 0.42);
  ctx.lineTo(x + w, y + h * 0.68);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
  // Crisp snow caps
  ctx.fillStyle = peakSnow;
  ctx.fillRect(Math.round(x + w * 0.25 - 4), Math.round(y + h * 0.48), 8, 5);
  ctx.fillRect(Math.round(x + w * 0.82 - 5), Math.round(y + h * 0.42), 10, 6);

  // Swaying snow-dusted cedar pine silhouettes in blizzard wind
  const windSway = Math.round(Math.sin(time * 3.4) * 2 * (1 - dawn * 0.7));
  const pineCol = lerpRgb([12, 22, 34], [46, 52, 68], dawn);
  for (let tx = x + 6; tx < x + w - 4; tx += 16) {
    const th = 22 + Math.floor(hash2d(tx, y) * 14);
    rect(ctx, tx + 4, y + h - th, 2, th, pineCol);
    for (let tier = 0; tier < 4; tier++) {
      const tw = 4 + tier * 3;
      const sway = Math.round(windSway * (1 - tier * 0.2));
      rect(ctx, tx + 5 - Math.floor(tw / 2) + sway, y + h - th + tier * 5, tw, 4, pineCol);
      rect(ctx, tx + 5 - Math.floor(tw / 2) + sway, y + h - th + tier * 5, tw, 1, peakSnow);
    }
  }

  // Animated howling diagonal blizzard snow streaks (calming into gentle sparkling flakes at dawn)
  const flakeCount = dawn > 0.7 ? 10 : 28;
  for (let i = 0; i < flakeCount; i++) {
    const spdX = (dawn > 0.6 ? 18 : 68) * snowSpeed * (0.7 + (i % 3) * 0.25);
    const spdY = (dawn > 0.6 ? 14 : 46) * snowSpeed * (0.75 + (i % 4) * 0.18);
    const sx = x + ((((i * 37 - Math.floor(time * spdX)) % (w + 16)) + (w + 16)) % (w + 16)) - 8;
    const sy = y + ((i * 23 + Math.floor(time * spdY)) % (h + 8)) - 4;
    const isStreak = dawn < 0.6 && i % 2 === 0;
    ctx.fillStyle =
      dawn > 0.55
        ? 'rgba(255, 244, 214, 0.72)'
        : i % 3 === 0
          ? 'rgba(224, 242, 254, 0.85)'
          : 'rgba(186, 230, 253, 0.58)';
    if (isStreak) {
      ctx.fillRect(Math.round(sx), Math.round(sy), 3, 1);
      ctx.fillRect(Math.round(sx) - 2, Math.round(sy) + 1, 3, 1);
    } else {
      ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
    }
  }

  // Frost rim & sill snowdrift
  if (frost > 0) {
    ctx.fillStyle = `rgba(219, 238, 252, ${(frost * 0.45).toFixed(2)})`;
    ctx.fillRect(x, y, w, 4);
    ctx.fillRect(x, y, 4, h);
    ctx.fillRect(x + w - 4, y, 4, h);
    // Piled snow along bottom panes
    ctx.fillStyle = `rgba(241, 245, 249, ${(0.75 - dawn * 0.25).toFixed(2)})`;
    ctx.fillRect(x, y + h - 5, w, 5);
    ctx.fillRect(x + 2, y + h - 7, Math.floor(w * 0.4), 2);
    ctx.fillRect(x + Math.floor(w * 0.6), y + h - 7, Math.floor(w * 0.35), 2);
  }

  // Leaded Gothic mullions
  const midX = x + Math.floor(w / 2);
  const midY = y + Math.floor(h * 0.46);
  rect(ctx, midX - 1, y, 3, h, '#261b15');
  rect(ctx, x, midY - 1, w, 3, '#261b15');
  rect(ctx, x, y + Math.floor(h * 0.75), w, 2, '#261b15');
  // Subtle glass sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(x + 5, y + 4, 2, h - 10);

  ctx.restore();

  // Carved window sill
  bevelRect(ctx, x - 5, y + h + 1, w + 10, 5, '#5c402c', '#18100c');
}

function drawWallSconce(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  flickerScale = 1
) {
  const fl = 0.86 + 0.14 * Math.sin(time * 9.5 + x * 0.13) * flickerScale;
  bevelRect(ctx, x - 3, y, 6, 12, '#a87d35', '#241608');
  rect(ctx, x - 1, y - 5, 2, 5, '#fef3c7');
  // Animated candle flame
  const fy = y - 8 - (Math.sin(time * 14 + x) > 0.3 ? 1 : 0);
  rect(ctx, x - 2, fy, 4, 4, '#f59e0b');
  rect(ctx, x - 1, fy, 2, 2, '#fef08a');
  px(ctx, x, fy, '#ffffff');
  drawLayeredGlow(ctx, x, y - 6, 24 * fl, 20 * fl, 251, 191, 36, 0.25 * fl, 4);
}

function drawDoorways(ctx: CanvasRenderingContext2D, state: ManorRenderState) {
  const t = state.time;
  for (const door of state.doors) {
    const isLeft = door.side === 'left';
    const dx = isLeft ? 8 : MANOR_W - 44;
    const dy = 148;
    const dw = 36;
    const dh = 122;

    // Architrave gothic oak doorway
    bevelRect(ctx, dx - 3, dy - 6, dw + 6, dh + 6, '#3c2618', '#110a08');
    bevelRect(ctx, dx, dy, dw, dh, '#261710', '#0e0806');
    // Inset wooden panels
    bevelRect(ctx, dx + 5, dy + 10, dw - 10, 44, '#332016', '#150c08');
    bevelRect(ctx, dx + 5, dy + 62, dw - 10, 46, '#332016', '#150c08');
    // Brass doorknob
    const knobX = isLeft ? dx + dw - 9 : dx + 6;
    rect(ctx, knobX, dy + 64, 4, 4, '#eab308');
    px(ctx, knobX + 1, dy + 65, '#fef9c3');

    // Subtle glowing warm transom strip above door
    const pulse = 0.72 + 0.28 * Math.sin(t * 3.8 + (isLeft ? 0 : 1.7));
    drawLayeredGlow(
      ctx,
      dx + dw / 2,
      dy + 34,
      24,
      40,
      door.highlight ? 52 : 251,
      door.highlight ? 211 : 191,
      door.highlight ? 153 : 80,
      (door.highlight ? 0.28 : 0.14) * pulse,
      3
    );

    // Compact direction plaque above doorway (only in explore mode)
    if (state.storyClues.length > 0 || state.doors.length > 0) {
      const arrow = isLeft ? `← ${door.label}` : `${door.label} →`;
      ctx.save();
      ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(arrow).width);
      const pw = Math.max(54, Math.min(118, tw + 12));
      const ph = 15;
      const px0 = isLeft ? 8 : MANOR_W - pw - 8;
      const py0 = dy - 26;
      drawSteppedPill(
        ctx,
        px0,
        py0,
        pw,
        ph,
        'rgba(18, 14, 28, 0.88)',
        door.highlight ? '#34d399' : '#c0843d',
        door.highlight ? 'rgba(167, 243, 208, 0.65)' : 'rgba(253, 224, 71, 0.45)'
      );
      ctx.fillStyle = door.highlight ? '#a7f3d0' : '#fef3c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arrow, px0 + Math.floor(pw / 2), py0 + 8);
      ctx.restore();
    }
  }
}

// ============================================================================
// Room 1: hall (一楼 · 壁炉暖厅)
// ============================================================================

function drawHallRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  // Vaulted dark timber ceiling + stone-and-walnut gothic walls
  rect(ctx, 0, 0, MANOR_W, 44, '#1b1414');
  for (let bx = 24; bx < MANOR_W; bx += 84) {
    bevelRect(ctx, bx, 0, 12, 44, '#362319', '#120b09');
  }
  drawStoneBlocks(ctx, 0, 44, MANOR_W, 136, '#393846', 28, 16);
  drawWoodPlanks(ctx, 0, 180, MANOR_W, 78, '#4a2b1d', 13);
  rect(ctx, 0, 178, MANOR_W, 3, '#b88b3d');

  // Towering Gothic Blizzard Windows flanking the fireplace
  drawGothicBlizzardWindow(ctx, 74, 56, 86, 112, t, dawn);
  drawGothicBlizzardWindow(ctx, 480, 56, 86, 112, t, dawn);

  // Sweeping Grand Staircase Silhouette on Left-Back
  bevelRect(ctx, 174, 96, 66, 162, '#3d2417', '#150c08');
  for (let step = 0; step < 9; step++) {
    const sy = 112 + step * 16;
    rect(ctx, 176, sy, 62, 6, '#5c3622');
    rect(ctx, 188, sy, 38, 6, '#7f1d1d'); // crimson carpet runner
    rect(ctx, 188, sy + 5, 38, 1, '#d4a64a'); // brass stair rod
  }
  // Balustrade rail
  rect(ctx, 174, 92, 68, 5, '#784828');

  // Antique Framed Portraits on the Wainscot
  const drawPortrait = (px0: number, py0: number, furCol: string) => {
    bevelRect(ctx, px0, py0, 32, 40, '#a87e34', '#26180a');
    rect(ctx, px0 + 3, py0 + 3, 26, 34, '#1d1c28');
    // Dignified furry ancestor silhouette
    rect(ctx, px0 + 11, py0 + 11, 10, 10, furCol);
    rect(ctx, px0 + 11, py0 + 8, 3, 3, furCol);
    rect(ctx, px0 + 18, py0 + 8, 3, 3, furCol);
    rect(ctx, px0 + 8, py0 + 22, 16, 14, '#3b1d24');
    rect(ctx, px0 + 14, py0 + 22, 4, 6, '#fef3c7');
  };
  drawPortrait(404, 84, '#cbd5e1');
  drawPortrait(442, 92, '#d97706');

  // Roaring Grand Stone Hearth (Center x = 258..366)
  drawStoneBlocks(ctx, 256, 52, 110, 206, '#4b4c5c', 22, 14);
  // Carved cedar mantelpiece
  bevelRect(ctx, 246, 166, 130, 11, '#5e3721', '#1a0e08');
  rect(ctx, 250, 168, 122, 2, '#9a623c');
  // Brass manor crest & candle clocks on mantle
  bevelRect(ctx, 299, 132, 24, 28, '#b88d42', '#261808');
  rect(ctx, 303, 136, 16, 20, '#1e293b');
  rect(ctx, 309, 140, 4, 10, '#38bdf8'); // pine crest emblem
  rect(ctx, 306, 144, 10, 4, '#38bdf8');
  drawWallSconce(ctx, 264, 154, t);
  drawWallSconce(ctx, 358, 154, t);

  // Hearth firebox opening
  bevelRect(ctx, 274, 186, 74, 72, '#161114', '#090709');
  // Glowing oak logs & coal bed
  rect(ctx, 282, 244, 58, 10, '#3d1c14');
  rect(ctx, 288, 240, 46, 6, '#7c2d12');
  rect(ctx, 294, 244, 34, 4, '#f97316');
  // Animated multi-layered flame tongues!
  for (let f = 0; f < 5; f++) {
    const fx = 290 + f * 10;
    const fh = 16 + Math.round(Math.sin(t * 11 + f * 1.9) * 5 + Math.cos(t * 7 + f) * 3);
    const sway = Math.round(Math.sin(t * 9 + f * 2.3) * 2);
    rect(ctx, fx + sway - 3, 244 - fh, 8, fh, '#ea580c');
    rect(ctx, fx + sway - 2, 244 - Math.floor(fh * 0.78), 6, Math.floor(fh * 0.78), '#f59e0b');
    rect(ctx, fx + sway - 1, 244 - Math.floor(fh * 0.45), 3, Math.floor(fh * 0.45), '#fef08a');
  }
  // Rising pixel embers
  for (let e = 0; e < 7; e++) {
    const life = (t * 0.85 + e * 0.17) % 1;
    const ex = 288 + ((e * 19) % 44) + Math.round(Math.sin(life * 8 + e) * 4);
    const ey = Math.round(236 - life * 48);
    ctx.fillStyle = life < 0.5 ? '#fef08a' : '#fb923c';
    ctx.fillRect(ex, ey, 2, 2);
  }
  // Warm hearth firelight glow onto floor
  const firePulse = 0.88 + 0.12 * Math.sin(t * 8.4);
  drawLayeredGlow(ctx, 311, 232, 92 * firePulse, 52 * firePulse, 251, 146, 60, 0.28 * firePulse, 4);

  // Hanging Wrought-Iron Chandelier
  rect(ctx, 310, 0, 2, 34, '#334155');
  bevelRect(ctx, 272, 32, 78, 5, '#475569', '#0f172a');
  for (const cx of [278, 298, 324, 344]) {
    rect(ctx, cx - 1, 24, 2, 8, '#fef3c7');
    rect(ctx, cx - 1, 21, 2, 3, '#fbbf24');
    drawLayeredGlow(ctx, cx, 23, 18, 14, 253, 224, 71, 0.2, 3);
  }
  drawLightCone(ctx, 311, 36, 74, 240, 220, 253, 210, 128, 0.14);

  // Polished Walnut Floor & Plush Burgundy Hearth Rug
  drawWoodPlanks(ctx, 0, 258, MANOR_W, 60, '#3a2216', 10);
  rect(ctx, 198, 266, 226, 36, '#6e1d26');
  rect(ctx, 202, 269, 218, 30, '#881f2c');
  rect(ctx, 206, 272, 210, 2, '#d4a64a');
  rect(ctx, 206, 294, 210, 2, '#d4a64a');

  // Secret Cellar Hatch Emblem on Far Right (illuminated emerald-gold when unlocked!)
  if (state.cellarUnlocked) {
    const pulse = 0.72 + 0.28 * Math.sin(t * 4.5);
    bevelRect(ctx, 522, 184, 52, 74, '#243c32', '#0b1813');
    rect(ctx, 528, 190, 40, 62, '#152922');
    // Glowing golden keyhole & downward arrow
    rect(ctx, 545, 212, 6, 12, '#34d399');
    rect(ctx, 541, 220, 14, 4, '#6ee7b7');
    rect(ctx, 544, 224, 8, 3, '#a7f3d0');
    drawLayeredGlow(ctx, 548, 220, 34 * pulse, 42 * pulse, 52, 211, 153, 0.3 * pulse, 4);
  }
}

// ============================================================================
// Room 2: corridor (二楼 · 钟塔回廊)
// ============================================================================

function drawCorridorRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  // Dark oak ceiling beams
  rect(ctx, 0, 0, MANOR_W, 42, '#17151f');
  for (let bx = 36; bx < MANOR_W; bx += 96) {
    bevelRect(ctx, bx, 0, 10, 42, '#2d2536', '#0d0a12');
  }

  // Deep slate-blue gallery wallpaper + carved walnut wainscoting
  rect(ctx, 0, 42, MANOR_W, 138, '#232c42');
  for (let sx = 14; sx < MANOR_W; sx += 24) {
    rect(ctx, sx, 42, 4, 138, '#29344e');
  }
  drawWoodPlanks(ctx, 0, 180, MANOR_W, 78, '#3f261b', 12);
  rect(ctx, 0, 178, MANOR_W, 3, '#b88d42');

  // Three tall frosty corridor windows with howling alpine snow
  drawGothicBlizzardWindow(ctx, 84, 58, 94, 110, t, dawn, { frost: 0.45, snowSpeed: 1.2 });
  drawGothicBlizzardWindow(ctx, 326, 58, 94, 110, t, dawn, { frost: 0.52, snowSpeed: 1.3 });
  drawGothicBlizzardWindow(ctx, 476, 58, 94, 110, t, dawn, { frost: 0.4, snowSpeed: 1.15 });

  // Velvet curtain drapery beside middle window
  bevelRect(ctx, 314, 52, 12, 132, '#5c1824', '#1d070b');
  bevelRect(ctx, 420, 52, 12, 132, '#5c1824', '#1d070b');

  // Wall brass sconces
  drawWallSconce(ctx, 198, 128, t);
  drawWallSconce(ctx, 452, 128, t);

  // Towering Grandfather Clock Frozen at 23:17 (x = 214..278)
  bevelRect(ctx, 218, 68, 56, 190, '#4e2c1a', '#170c06');
  bevelRect(ctx, 212, 60, 68, 12, '#613822', '#170c06');
  // Finial spires
  rect(ctx, 243, 46, 6, 14, '#c89b4b');
  rect(ctx, 245, 42, 2, 4, '#fef08a');
  // Ivory clock face showing frozen 23:17!
  bevelRect(ctx, 226, 78, 40, 40, '#f8fafc', '#854d0e');
  // Hour ticks
  for (let h = 0; h < 12; h++) {
    const ang = (h / 12) * Math.PI * 2;
    px(ctx, Math.round(246 + Math.cos(ang) * 14), Math.round(98 + Math.sin(ang) * 14), '#1e293b');
  }
  // Hour hand pointing near 11 (23:17) & Minute hand pointing past 3 (17 min)
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(246, 98);
  ctx.lineTo(241, 88); // ~11:15
  ctx.stroke();
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(246, 98);
  ctx.lineTo(259, 101); // 17 min
  ctx.stroke();
  px(ctx, 246, 98, '#b45309');
  // Digital-crisp brass plaque reading "23:17"
  bevelRect(ctx, 228, 122, 36, 13, '#1e1b24', '#c89b4b');
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 8px monospace';
  ctx.fillText('23:17', 233, 131);
  // Glass pendulum case (motionless brass pendulum + tiny golden hairpin wedge!)
  bevelRect(ctx, 230, 140, 32, 92, '#18141c', '#7c4d2b');
  rect(ctx, 245, 144, 2, 58, '#c89b4b');
  bevelRect(ctx, 238, 200, 16, 16, '#eab308', '#78350f');
  rect(ctx, 242, 204, 6, 6, '#fef08a');
  // Stuck brass hairpin wedging the pendulum rod!
  rect(ctx, 247, 174, 11, 2, '#facc15');
  px(ctx, 256, 173, '#ffffff');

  // Polished corridor floor & Royal Blue-Gold Runner
  drawWoodPlanks(ctx, 0, 258, MANOR_W, 60, '#332018', 10);
  rect(ctx, 44, 268, 552, 28, '#1e2c4a');
  rect(ctx, 44, 270, 552, 2, '#c89b4b');
  rect(ctx, 44, 292, 552, 2, '#c89b4b');

  // Glistening Melting Snow Bootprints leading toward the frosty window latch!
  const prints = [
    { x: 296, y: 278 },
    { x: 318, y: 272 },
    { x: 342, y: 277 },
    { x: 364, y: 270 },
    { x: 382, y: 266 },
  ];
  for (const fp of prints) {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.fillRect(fp.x, fp.y, 10, 5);
    ctx.fillStyle = 'rgba(240, 249, 255, 0.78)';
    ctx.fillRect(fp.x + 2, fp.y + 1, 4, 2);
  }
}

// ============================================================================
// Room 3: study (二楼 · 典藏密室书房)
// ============================================================================

function drawStudyRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  rect(ctx, 0, 0, MANOR_W, 42, '#1d1312');
  drawWoodPlanks(ctx, 0, 42, MANOR_W, 216, '#3d2219', 14);

  // Floor-to-ceiling Antique Mahogany Bookshelves (Left & Right)
  const drawBookshelf = (bx: number, bw: number) => {
    bevelRect(ctx, bx, 46, bw, 210, '#4c2818', '#170b06');
    const bookColors = ['#7f1d1d', '#1e3a5f', '#14532d', '#78350f', '#4c1d95', '#854d0e', '#334155'];
    for (let sy = 56; sy < 236; sy += 34) {
      rect(ctx, bx + 4, sy + 24, bw - 8, 5, '#2b150c');
      let cx = bx + 6;
      let idx = 0;
      while (cx < bx + bw - 12) {
        const w = 5 + (Math.floor(hash2d(cx, sy) * 5));
        const h = 16 + (Math.floor(hash2d(sy, cx) * 8));
        const col = bookColors[(idx + Math.floor(sy / 10)) % bookColors.length];
        rect(ctx, cx, sy + 24 - h, w, h, col);
        rect(ctx, cx + 1, sy + 24 - h + 3, w - 2, 1, '#eab308');
        cx += w + 1;
        idx += 1;
      }
    }
  };
  drawBookshelf(56, 134);
  drawBookshelf(454, 130);

  // Brass Rolling Library Ladder on left shelf
  rect(ctx, 56, 52, 134, 2, '#c89b4b');
  rect(ctx, 152, 52, 3, 204, '#854d0e');
  rect(ctx, 174, 52, 3, 204, '#854d0e');
  for (let ly = 72; ly < 248; ly += 20) {
    rect(ctx, 152, ly, 25, 2, '#a16207');
  }

  // Study Window (Upper Center-Left)
  drawGothicBlizzardWindow(ctx, 204, 54, 72, 86, t, dawn, { arched: false, frost: 0.35 });

  // Warm Study Fireplace with Hidden Rotating Flue Draft (Center-Right x = 310..428)
  drawStoneBlocks(ctx, 316, 62, 114, 196, '#4c4654', 20, 14);
  bevelRect(ctx, 308, 166, 130, 10, '#5a321e', '#1a0d07');
  bevelRect(ctx, 336, 184, 74, 72, '#181216', '#0a0709');
  // Soft banked embers inside fireplace
  rect(ctx, 346, 242, 54, 10, '#431407');
  rect(ctx, 354, 240, 38, 6, '#c2410c');
  drawLayeredGlow(ctx, 373, 238, 42, 26, 251, 146, 60, 0.22, 3);
  // Subtle swirling secret-draft breeze ribbons emerging from behind the stone backplate!
  for (let d = 0; d < 6; d++) {
    const prog = (t * 0.65 + d * 0.18) % 1;
    const dx = 372 + Math.sin(prog * 6 + d) * 18;
    const dy = 232 - prog * 54;
    ctx.fillStyle = `rgba(186, 230, 253, ${(Math.sin(prog * Math.PI) * 0.55).toFixed(2)})`;
    ctx.fillRect(Math.round(dx), Math.round(dy), 8, 2);
    ctx.fillRect(Math.round(dx + 4), Math.round(dy - 2), 5, 1);
  }

  // Velvet Display Pedestal with Shattered Glass Case (x = 224..288)
  bevelRect(ctx, 234, 200, 44, 58, '#4a2819', '#140a06');
  rect(ctx, 238, 204, 36, 8, '#7f1d1d'); // velvet cushion
  // Empty watch cradle indent
  rect(ctx, 250, 206, 12, 4, '#450a0a');
  // Broken jagged glass frame edges
  ctx.fillStyle = 'rgba(207, 250, 254, 0.45)';
  ctx.fillRect(236, 174, 2, 26);
  ctx.fillRect(274, 182, 2, 18);
  ctx.fillRect(236, 174, 14, 2);
  // Glittering inward-fallen glass shards on the velvet & desk!
  for (let s = 0; s < 10; s++) {
    const sx = 238 + ((s * 11) % 36);
    const sy = 202 + ((s * 7) % 10);
    const glint = Math.sin(t * 5 + s * 2.1) > 0.35 ? '#ffffff' : '#bae6fd';
    px(ctx, sx, sy, glint);
    px(ctx, sx + 1, sy + 1, '#7dd3fc');
  }

  // Torn Wax-Sealed Parchment Note peeking beside the fireplace
  bevelRect(ctx, 294, 238, 22, 12, '#fef3c7', '#78350f');
  rect(ctx, 298, 242, 10, 1, '#92400e');
  rect(ctx, 298, 245, 13, 1, '#92400e');
  rect(ctx, 310, 241, 4, 4, '#dc2626'); // red cedar wax seal!

  // Green Banker's Lamp on side desk
  bevelRect(ctx, 194, 212, 32, 46, '#522f1c', '#180c06');
  rect(ctx, 208, 198, 3, 14, '#c89b4b');
  bevelRect(ctx, 201, 190, 17, 9, '#15803d', '#052e16');
  drawLayeredGlow(ctx, 210, 202, 34, 26, 74, 222, 128, 0.2, 3);

  // Study Hardwood Floor & Deep Emerald Persian Carpet
  drawWoodPlanks(ctx, 0, 258, MANOR_W, 60, '#361f15', 10);
  rect(ctx, 142, 266, 356, 36, '#144236');
  rect(ctx, 148, 270, 344, 28, '#1b5748');
  rect(ctx, 152, 272, 336, 2, '#d4a64a');
  rect(ctx, 152, 294, 336, 2, '#d4a64a');
}

// ============================================================================
// Room 4: dining (一楼 · 烛光宴会厅)
// ============================================================================

function drawDiningRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  // Rich crimson damask wallpaper & dark mahogany dado
  rect(ctx, 0, 0, MANOR_W, 42, '#1f1016');
  rect(ctx, 0, 42, MANOR_W, 138, '#4a1420');
  for (let dx = 12; dx < MANOR_W; dx += 20) {
    for (let dy = 50; dy < 176; dy += 20) {
      rect(ctx, dx, dy, 4, 4, '#5e1a28');
      px(ctx, dx + 1, dy + 1, '#732132');
    }
  }
  drawWoodPlanks(ctx, 0, 180, MANOR_W, 78, '#3b2116', 12);
  rect(ctx, 0, 178, MANOR_W, 3, '#c89b4b');

  // Tall Gothic Snow Windows
  drawGothicBlizzardWindow(ctx, 92, 54, 96, 114, t, dawn);
  drawGothicBlizzardWindow(ctx, 446, 54, 96, 114, t, dawn);

  // Antique Silverware Sideboard Cabinet (Center Back)
  bevelRect(ctx, 224, 152, 186, 104, '#472517', '#140a06');
  bevelRect(ctx, 232, 162, 78, 38, '#341a10', '#120805');
  bevelRect(ctx, 322, 162, 78, 38, '#341a10', '#120805');
  // Hanging framed painting above sideboard
  bevelRect(ctx, 274, 72, 86, 62, '#c89b4b', '#2b1b0a');
  rect(ctx, 280, 78, 74, 50, '#1e293b');
  rect(ctx, 280, 108, 74, 20, '#334155'); // alpine winter landscape painting
  rect(ctx, 304, 86, 18, 22, '#e2e8f0');
  drawWallSconce(ctx, 232, 114, t);
  drawWallSconce(ctx, 404, 114, t);

  // Long Velvet-Draped Banquet Table (x = 186..456)
  bevelRect(ctx, 198, 232, 10, 28, '#2b160d', '#0f0704');
  bevelRect(ctx, 434, 232, 10, 28, '#2b160d', '#0f0704');
  // Crimson velvet tablecloth + ivory lace runner
  bevelRect(ctx, 188, 202, 266, 36, '#7f1d1d', '#2b080a');
  rect(ctx, 194, 204, 254, 10, '#f8fafc');
  rect(ctx, 194, 214, 254, 2, '#d4a64a');

  // Two Flickering 3-Branch Brass Candlesticks
  const drawCandelabra = (cx: number) => {
    rect(ctx, cx - 1, 180, 3, 24, '#c89b4b');
    rect(ctx, cx - 10, 186, 21, 2, '#c89b4b');
    rect(ctx, cx - 5, 202, 11, 3, '#a16207');
    for (const ox of [-9, 0, 9]) {
      rect(ctx, cx + ox - 1, 174, 2, 12, '#fef3c7');
      const fy = 170 - (Math.sin(t * 13 + cx + ox) > 0.2 ? 1 : 0);
      rect(ctx, cx + ox - 1, fy, 3, 4, '#f59e0b');
      px(ctx, cx + ox, fy, '#fef9c3');
      drawLayeredGlow(ctx, cx + ox, 172, 18, 15, 251, 191, 36, 0.2, 3);
    }
  };
  drawCandelabra(248);
  drawCandelabra(392);

  // Still-Warm Silver Teacup with Delicate Rising Steam Curls!
  bevelRect(ctx, 294, 194, 14, 10, '#e2e8f0', '#475569');
  rect(ctx, 308, 196, 4, 5, '#cbd5e1');
  rect(ctx, 292, 204, 18, 2, '#94a3b8');
  for (let s = 0; s < 3; s++) {
    const p = (t * 0.75 + s * 0.33) % 1;
    const sx = 299 + Math.round(Math.sin(p * 6 + s) * 3);
    const sy = Math.round(192 - p * 22);
    ctx.fillStyle = `rgba(241, 245, 249, ${(Math.sin(p * Math.PI) * 0.75).toFixed(2)})`;
    ctx.fillRect(sx, sy, 2, 3);
  }

  // Spilled Blackberry Wine Goblet + Deep Purple Stain + Guest Seating Card
  rect(ctx, 336, 204, 24, 6, '#581c87'); // spilled blackberry wine pool
  rect(ctx, 342, 202, 16, 4, '#7e22ce');
  bevelRect(ctx, 326, 196, 12, 6, '#cbd5e1', '#475569'); // tipped silver goblet
  bevelRect(ctx, 364, 196, 14, 8, '#fef3c7', '#78350f'); // gilded guest seating card
  px(ctx, 369, 200, '#b45309');

  // Parquet floor
  drawWoodPlanks(ctx, 0, 258, MANOR_W, 60, '#3a2318', 10);
  rect(ctx, 130, 268, 380, 28, '#5a1622');
  rect(ctx, 134, 270, 372, 2, '#c89b4b');
  rect(ctx, 134, 292, 372, 2, '#c89b4b');
}

// ============================================================================
// Room 5: attic (三楼 · 电报观星阁楼)
// ============================================================================

function drawAtticRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  // Dark cedar attic walls + angled timber roof trusses
  drawWoodPlanks(ctx, 0, 0, MANOR_W, 258, '#2d1e18', 13);

  // Exposed diagonal roof rafters
  ctx.fillStyle = '#1e1310';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(130, 0);
  ctx.lineTo(0, 120);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(MANOR_W, 0);
  ctx.lineTo(MANOR_W - 130, 0);
  ctx.lineTo(MANOR_W, 120);
  ctx.closePath();
  ctx.fill();

  for (let rx = 74; rx < MANOR_W - 60; rx += 116) {
    bevelRect(ctx, rx, 0, 12, 258, '#3b251a', '#140c08');
  }
  bevelRect(ctx, 0, 28, MANOR_W, 10, '#3b251a', '#140c08');

  // Large Frosted Stargazing Skylight Window (x = 188..450)
  drawGothicBlizzardWindow(ctx, 194, 46, 252, 92, t, dawn, {
    arched: false,
    frost: 0.42,
    snowSpeed: 1.4,
  });

  // Swaying Brass Storm Lantern hanging from ridge beam!
  const swayAngle = Math.sin(t * 2.4) * 0.14;
  const lanternX = Math.round(320 + Math.sin(swayAngle) * 58);
  const lanternY = Math.round(38 + Math.cos(swayAngle) * 58);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(320, 38);
  ctx.lineTo(lanternX, lanternY);
  ctx.stroke();
  bevelRect(ctx, lanternX - 7, lanternY, 14, 18, '#b88d42', '#1e140a');
  rect(ctx, lanternX - 4, lanternY + 4, 8, 10, '#fef08a');
  rect(ctx, lanternX - 2, lanternY + 6, 4, 6, '#ffffff');
  drawLayeredGlow(ctx, lanternX, lanternY + 9, 44, 38, 251, 191, 36, 0.3, 4);
  drawLightCone(ctx, lanternX, lanternY + 16, 22, 184, 174, 253, 224, 128, 0.16, Math.sin(swayAngle) * 46);

  // Brass Stargazing Telescope on Tripod (Left)
  rect(ctx, 118, 212, 3, 46, '#6b4226');
  rect(ctx, 128, 212, 3, 46, '#6b4226');
  rect(ctx, 106, 206, 36, 7, '#c89b4b');
  rect(ctx, 138, 204, 8, 10, '#92400e');

  // Telegraph Desk with Brass Morse Key & Freshly Snipped Copper Wire! (Center x = 236..332)
  bevelRect(ctx, 240, 204, 88, 54, '#4e2f1d', '#180e08');
  bevelRect(ctx, 236, 198, 96, 8, '#663d26', '#180e08');
  // Brass telegraph unit
  bevelRect(ctx, 260, 184, 34, 14, '#c89b4b', '#2e1d0a');
  rect(ctx, 266, 188, 16, 4, '#1e293b');
  rect(ctx, 286, 186, 5, 5, '#fef08a'); // Morse tapping knob
  // Snipped copper wire hanging from wall insulator with tiny spark!
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(294, 190);
  ctx.lineTo(312, 194);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(324, 186);
  ctx.lineTo(340, 146);
  ctx.stroke();
  // Occasional crisp electric static spark on the snipped ends
  if (Math.sin(t * 9.2) > 0.72) {
    rect(ctx, 314, 189, 5, 2, '#7dd3fc');
    rect(ctx, 316, 187, 2, 6, '#ffffff');
    drawLayeredGlow(ctx, 316, 190, 12, 10, 56, 189, 248, 0.34, 2);
  }
  // Tiny purple blackberry wine droplet stain on desk corner
  rect(ctx, 304, 200, 6, 3, '#7e22ce');

  // Grand Upright Piano in Right Corner (x = 486..584)
  bevelRect(ctx, 492, 152, 88, 106, '#1f1722', '#0a070c');
  bevelRect(ctx, 496, 158, 80, 42, '#2d2133', '#0e0a12');
  // Ivory & ebony keyboard strip
  bevelRect(ctx, 490, 204, 92, 14, '#f8fafc', '#18181b');
  for (let kx = 496; kx < 576; kx += 7) {
    rect(ctx, kx, 205, 3, 7, '#0f172a');
  }
  // Music sheet on stand
  bevelRect(ctx, 518, 174, 34, 22, '#fef3c7', '#475569');
  for (let my = 179; my <= 190; my += 4) {
    rect(ctx, 522, my, 26, 1, '#334155');
  }

  // Attic Plank Floor
  drawWoodPlanks(ctx, 0, 258, MANOR_W, 60, '#2c1c14', 10);
}

// ============================================================================
// Room 6: cellar (地下 · 橡木酒窖密道)
// ============================================================================

function drawCellarRoom(ctx: CanvasRenderingContext2D, state: ManorRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  // Vaulted cellar stonework
  drawStoneBlocks(ctx, 0, 0, MANOR_W, 258, '#2d313d', 26, 16);

  // Vaulted masonry arch ribs
  for (const ax of [120, 320, 520]) {
    bevelRect(ctx, ax - 14, 0, 28, 36, '#3e4454', '#161922');
    bevelRect(ctx, ax - 8, 36, 16, 222, '#353a48', '#141720');
  }

  // High narrow cellar dawn slit window (streams golden morning light in finale!)
  drawGothicBlizzardWindow(ctx, 502, 54, 72, 42, t, dawn, { arched: false, frost: 0.2 });

  // Hanging antique brass cellar lanterns
  drawWallSconce(ctx, 120, 128, t);
  drawWallSconce(ctx, 520, 128, t);

  // Helper: Banded Oak Wine Barrel
  const drawOakBarrel = (bx: number, by: number, bw: number, bh: number, plaque?: string) => {
    bevelRect(ctx, bx, by, bw, bh, '#6b3e22', '#1d1008');
    // Vertical oak staves
    for (let sx = bx + 6; sx < bx + bw - 4; sx += 8) {
      rect(ctx, sx, by + 2, 1, bh - 4, '#4a2915');
    }
    // Iron barrel hoops
    rect(ctx, bx, by + 7, bw, 4, '#334155');
    rect(ctx, bx, by + 8, bw, 1, '#94a3b8');
    rect(ctx, bx, by + bh - 11, bw, 4, '#334155');
    rect(ctx, bx, by + bh - 10, bw, 1, '#94a3b8');
    if (plaque) {
      bevelRect(ctx, bx + Math.floor(bw / 2) - 18, by + Math.floor(bh / 2) - 8, 36, 16, '#c89b4b', '#2b1b0a');
      ctx.fillStyle = '#1c1208';
      ctx.font = 'bold 8px monospace';
      ctx.fillText(plaque, bx + Math.floor(bw / 2) - 12, by + Math.floor(bh / 2) + 3);
    }
  };

  // Left & Right Oak Barrel Racks
  bevelRect(ctx, 64, 198, 172, 8, '#3b2416', '#140b06');
  drawOakBarrel(74, 142, 48, 56);
  drawOakBarrel(130, 142, 48, 56);
  drawOakBarrel(184, 142, 44, 56);
  drawOakBarrel(86, 206, 54, 52);
  drawOakBarrel(152, 206, 54, 52);

  bevelRect(ctx, 434, 198, 152, 8, '#3b2416', '#140b06');
  drawOakBarrel(444, 144, 48, 54);
  drawOakBarrel(502, 144, 48, 54);
  drawOakBarrel(458, 206, 54, 52);
  drawOakBarrel(520, 206, 54, 52);

  // Center Secret Sanctuary Alcove behind the Hollow "1896" Cask! (x = 278..410)
  bevelRect(ctx, 286, 120, 116, 138, '#291e1a', '#0f0a0a');
  // Warm hidden golden stone sanctuary interior
  rect(ctx, 294, 128, 100, 128, '#462c20');
  // Cozy velvet armchair & warm tea lantern inside alcove
  bevelRect(ctx, 344, 206, 36, 46, '#7f1d1d', '#2b080a');
  bevelRect(ctx, 314, 224, 24, 30, '#5c3622', '#1c0f08');
  rect(ctx, 322, 214, 8, 10, '#fef08a'); // warm sanctuary table lamp
  drawLayeredGlow(ctx, 344, 196, 68, 58, 251, 191, 36, 0.34, 4);

  // Hollow "1896" Cask Door (slides open once discovered!)
  const caskX = state.hollowCaskOpened ? 256 : 302;
  drawOakBarrel(caskX, 158, 84, 98, '1896');
  if (!state.hollowCaskOpened) {
    // Golden lantern seam light spilling around the hollow cask edges!
    const pulse = 0.7 + 0.3 * Math.sin(t * 3.6);
    rect(ctx, 386, 162, 3, 92, '#fde047');
    drawLayeredGlow(ctx, 387, 206, 24, 52, 251, 191, 36, 0.3 * pulse, 3);
  }

  // Floating golden lantern dust motes across the cellar passage
  for (let m = 0; m < 18; m++) {
    const mx = 230 + ((m * 29 + Math.floor(t * 7)) % 210);
    const my = 128 + ((m * 19 + Math.round(Math.sin(t * 1.4 + m) * 14)) % 120);
    const tw = 0.4 + 0.6 * Math.sin(t * 3.2 + m * 1.7);
    ctx.fillStyle = `rgba(254, 240, 138, ${(0.72 * tw).toFixed(2)})`;
    ctx.fillRect(Math.round(mx), Math.round(my), m % 3 === 0 ? 2 : 1, m % 3 === 0 ? 2 : 1);
  }

  // Flagstone Cellar Floor
  drawStoneBlocks(ctx, 0, 258, MANOR_W, 60, '#2b2e3a', 30, 15);
}

// ============================================================================
// Story Clues, Walk Target Ripple, Player Nameplate, Atmosphere & Stage Cues
// ============================================================================

function drawWalkTargetBeacon(ctx: CanvasRenderingContext2D, targetX: number, time: number) {
  const pulse = (time * 1.8) % 1;
  const rx = Math.round(7 + pulse * 14);
  const ry = Math.round(3 + pulse * 5);
  const alpha = (1 - pulse) * 0.72;
  ctx.save();
  ctx.strokeStyle = `rgba(253, 224, 71, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(Math.round(targetX), MANOR_FLOOR_Y + 1, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  rect(ctx, Math.round(targetX) - 2, MANOR_FLOOR_Y, 4, 2, '#fef08a');
  ctx.restore();
}

function drawHotspotsAndBeacons(ctx: CanvasRenderingContext2D, state: ManorRenderState) {
  if (!state.storyClues.length) return;
  const t = state.time;

  ctx.save();
  for (const hs of state.storyClues) {
    const isNearby = state.nearbyHotspotId === hs.id;
    const isHovered = state.hoveredHotspotId === hs.id;
    const active = isNearby || isHovered;
    const cx = Math.round(hs.x + hs.w / 2);
    const pulse = 0.65 + 0.35 * Math.sin(t * 4.4 + hs.x * 0.05);
    const bob = Math.round(Math.sin(t * 4.2 + hs.x * 0.07) * 2.5);

    const isSuspect = hs.kind === 'suspect';

    if (!hs.completed) {
      // Soft glowing hotspot outline
      const tint = isSuspect
        ? active
          ? 'rgba(56, 189, 248, 0.16)'
          : 'rgba(56, 189, 248, 0.06)'
        : active
          ? 'rgba(251, 191, 36, 0.18)'
          : 'rgba(251, 191, 36, 0.07)';
      ctx.fillStyle = tint;
      ctx.fillRect(hs.x, hs.y, hs.w, hs.h);

      // Crisp corner brackets
      const x1 = hs.x - (active ? 3 : 1);
      const y1 = hs.y - (active ? 3 : 1);
      const x2 = hs.x + hs.w + (active ? 3 : 1);
      const y2 = hs.y + hs.h + (active ? 3 : 1);
      const arm = active ? 8 : 5;
      ctx.fillStyle = isSuspect
        ? active
          ? '#7dd3fc'
          : `rgba(56, 189, 248, ${(0.65 * pulse).toFixed(2)})`
        : active
          ? '#fef08a'
          : `rgba(245, 158, 11, ${(0.65 * pulse).toFixed(2)})`;
      ctx.fillRect(x1, y1, arm, 2);
      ctx.fillRect(x1, y1, 2, arm);
      ctx.fillRect(x2 - arm, y1, arm, 2);
      ctx.fillRect(x2 - 2, y1, 2, arm);
      ctx.fillRect(x1, y2 - 2, arm, 2);
      ctx.fillRect(x1, y2 - arm, 2, arm);
      ctx.fillRect(x2 - arm, y2 - 2, arm, 2);
      ctx.fillRect(x2 - 2, y2 - arm, 2, arm);

      // Bobbing golden diamond (clue) or sky speech marker (suspect)
      const beaconY = Math.max(66, Math.round(hs.y - 8)) + bob;
      drawLayeredGlow(
        ctx,
        cx,
        beaconY,
        active ? 18 : 13,
        active ? 14 : 10,
        isSuspect ? 56 : 251,
        isSuspect ? 189 : 191,
        isSuspect ? 248 : 36,
        active ? 0.42 : 0.24 * pulse,
        3
      );
      rect(ctx, cx - 1, beaconY - 5, 3, 11, '#120b1e');
      rect(ctx, cx - 3, beaconY - 3, 7, 7, '#120b1e');
      rect(ctx, cx - 5, beaconY - 1, 11, 3, '#120b1e');
      rect(ctx, cx, beaconY - 4, 1, 9, isSuspect ? '#0284c7' : '#f59e0b');
      rect(ctx, cx - 2, beaconY - 2, 5, 5, isSuspect ? '#38bdf8' : '#fbbf24');
      rect(ctx, cx - 4, beaconY, 9, 1, isSuspect ? '#0284c7' : '#f59e0b');
      rect(ctx, cx - 1, beaconY - 2, 2, 2, isSuspect ? '#e0f2fe' : '#fef08a');

      // Label pill cleanly above beacon
      const labelText = `${hs.emoji} ${hs.label}`;
      ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(labelText).width);
      const pw = Math.max(52, Math.min(168, tw + 14));
      const ph = 16;
      const pillX = Math.max(8, Math.min(MANOR_W - pw - 8, Math.round(cx - pw / 2)));
      const pillY = Math.max(44, beaconY - 23);
      drawSteppedPill(
        ctx,
        pillX,
        pillY,
        pw,
        ph,
        active ? 'rgba(30, 20, 48, 0.94)' : 'rgba(15, 14, 28, 0.86)',
        isSuspect ? (active ? '#7dd3fc' : '#0284c7') : active ? '#fde047' : '#d97706',
        isSuspect ? 'rgba(186, 230, 253, 0.65)' : 'rgba(254, 240, 138, 0.65)'
      );
      ctx.fillStyle = isSuspect ? '#e0f2fe' : '#fef9c3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, pillX + Math.floor(pw / 2), pillY + 8);
    } else {
      // Completed clue/testimony: calm emerald checkmark badge
      const badgeY = Math.max(56, Math.round(hs.y - 4));
      drawLayeredGlow(ctx, cx, badgeY, 10, 10, 16, 185, 129, active ? 0.28 : 0.14, 2);
      const bx = cx - 6;
      const by = badgeY - 6;
      drawSteppedPill(
        ctx,
        bx,
        by,
        13,
        13,
        '#065f46',
        active ? '#6ee7b7' : '#34d399',
        'rgba(167, 243, 208, 0.55)'
      );
      rect(ctx, bx + 3, by + 6, 2, 2, '#ecfdf5');
      rect(ctx, bx + 4, by + 7, 2, 2, '#ecfdf5');
      rect(ctx, bx + 6, by + 6, 2, 2, '#ecfdf5');
      rect(ctx, bx + 7, by + 5, 2, 2, '#ecfdf5');
      rect(ctx, bx + 8, by + 4, 2, 2, '#a7f3d0');

      if (active) {
        const labelText = `✓ ${hs.label}`;
        ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
        const tw = Math.ceil(ctx.measureText(labelText).width);
        const pw = Math.max(52, Math.min(168, tw + 14));
        const ph = 16;
        const pillX = Math.max(8, Math.min(MANOR_W - pw - 8, Math.round(cx - pw / 2)));
        const pillY = Math.max(44, by - 20);
        drawSteppedPill(
          ctx,
          pillX,
          pillY,
          pw,
          ph,
          'rgba(8, 32, 26, 0.90)',
          '#34d399',
          'rgba(167, 243, 208, 0.55)'
        );
        ctx.fillStyle = '#a7f3d0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, pillX + Math.floor(pw / 2), pillY + 8);
      }
    }
  }
  ctx.restore();
}

function drawPlayerNameplate(ctx: CanvasRenderingContext2D, state: ManorRenderState) {
  if (!state.playerName) return;
  const label = state.playerName;
  const speaking = state.playerSpeaking;
  const cx = Math.round(state.playerX);

  ctx.save();
  ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
  const tw = Math.ceil(ctx.measureText(label).width);
  const pillW = Math.max(36, tw + (speaking ? 16 : 12));
  const pillH = 13;
  const pillX = Math.max(6, Math.min(MANOR_W - pillW - 6, Math.round(cx - pillW / 2)));
  const pillY = MANOR_FLOOR_Y + 6;

  drawSteppedPill(
    ctx,
    pillX,
    pillY,
    pillW,
    pillH,
    speaking ? 'rgba(28, 18, 44, 0.92)' : 'rgba(15, 10, 28, 0.84)',
    speaking ? '#fbbf24' : '#38bdf8',
    speaking ? 'rgba(254, 240, 138, 0.75)' : 'rgba(125, 211, 252, 0.45)'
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

function drawManorAtmosphere(ctx: CanvasRenderingContext2D, state: ManorRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  // Subtle ambient darkness mask for cozy atmospheric depth (never blindingly dark!)
  let darkAlpha =
    state.roomId === 'cellar'
      ? 0.28
      : state.roomId === 'attic' || state.roomId === 'corridor'
        ? 0.2
        : 0.11;
  if (state.stageCue === 'dawn_burst') {
    darkAlpha *= 0.15;
  }
  darkAlpha *= 1 - dawn * 0.9;

  const maskCanvas = getManorMaskCanvas();
  if (maskCanvas && darkAlpha > 0.03) {
    const mCtx = maskCanvas.getContext('2d');
    if (mCtx) {
      mCtx.clearRect(0, 0, MANOR_W, MANOR_H);
      mCtx.globalCompositeOperation = 'source-over';
      mCtx.fillStyle = `rgba(9, 12, 24, ${darkAlpha.toFixed(3)})`;
      mCtx.fillRect(0, 0, MANOR_W, MANOR_H);

      mCtx.globalCompositeOperation = 'destination-out';
      // Cozy visibility halo around player & speaking cast
      const py = MANOR_FLOOR_Y - 26 - state.playerHopY;
      drawLayeredGlow(mCtx, state.playerX, py, 86, 74, 0, 0, 0, 0.9, 4);
      for (const actor of state.storyActors) {
        drawLayeredGlow(
          mCtx,
          actor.x,
          actor.y - 26,
          actor.isSpeaking ? 68 : 48,
          actor.isSpeaking ? 58 : 44,
          0,
          0,
          0,
          actor.isSpeaking ? 0.85 : 0.62,
          3
        );
      }
      // Room focal warm cutouts
      if (state.roomId === 'hall') {
        drawLayeredGlow(mCtx, 311, 224, 110, 74, 0, 0, 0, 0.85, 3);
      } else if (state.roomId === 'attic') {
        drawLayeredGlow(mCtx, 320, 120, 112, 92, 0, 0, 0, 0.82, 3);
      } else if (state.roomId === 'cellar') {
        drawLayeredGlow(mCtx, 344, 198, 96, 82, 0, 0, 0, 0.88, 3);
      }

      mCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(maskCanvas, 0, 0);
    }
  }

  // Stage Cues (zero canvas blur!)
  if (state.stageCue === 'snow_gust') {
    for (let i = 0; i < 18; i++) {
      const gx = (((i * 41 - t * 140) % (MANOR_W + 40)) + (MANOR_W + 40)) % (MANOR_W + 40) - 20;
      const gy = 52 + ((i * 29 + Math.floor(t * 28)) % 190);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.28)';
      ctx.fillRect(Math.round(gx), gy, 10, 1);
      ctx.fillRect(Math.round(gx) - 4, gy + 1, 6, 1);
    }
  } else if (state.stageCue === 'secret_draft') {
    for (let i = 0; i < 12; i++) {
      const dx = 180 + ((i * 34 + t * 38) % 280);
      const dy = 140 + Math.sin(t * 2.5 + i) * 44;
      ctx.fillStyle = 'rgba(165, 243, 252, 0.28)';
      ctx.fillRect(Math.round(dx), Math.round(dy), 12, 2);
    }
  } else if (state.stageCue === 'clock_chime') {
    const ring = (t * 1.4) % 1;
    ctx.strokeStyle = `rgba(253, 224, 71, ${((1 - ring) * 0.5).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(246, 98, 18 + ring * 54, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Golden Alpine Dawn Rays (Finale & dawn_burst cue)
  const effectiveDawn = Math.max(dawn, state.stageCue === 'dawn_burst' ? 0.65 : 0);
  if (effectiveDawn > 0.02) {
    for (let ray = 0; ray < 5; ray++) {
      const shimmer = 0.82 + 0.18 * Math.sin(t * 2.1 + ray * 1.3);
      const rx = 86 + ray * 118;
      ctx.fillStyle = `rgba(255, 226, 148, ${(effectiveDawn * 0.18 * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(rx, 42);
      ctx.lineTo(rx + 64, 42);
      ctx.lineTo(rx - 28, 316);
      ctx.lineTo(rx - 98, 316);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = `rgba(255, 212, 134, ${(effectiveDawn * 0.13).toFixed(3)})`;
    ctx.fillRect(0, 0, MANOR_W, MANOR_H);

    // Floating sunrise dust sparkles
    for (let m = 0; m < 22; m++) {
      const mx = ((m * 47 + t * (8 + (m % 3) * 3)) % (MANOR_W - 40)) + 20;
      const my = (((m * 31 - t * 6) % 230) + 230) % 230 + 50;
      const tw = 0.45 + 0.55 * Math.sin(t * 3.6 + m * 2.2);
      ctx.fillStyle = `rgba(254, 240, 138, ${(effectiveDawn * 0.85 * tw).toFixed(2)})`;
      ctx.fillRect(Math.round(mx), Math.round(my), m % 4 === 0 ? 2 : 1, m % 4 === 0 ? 2 : 1);
    }
  }
}

function drawForegroundSill(ctx: CanvasRenderingContext2D) {
  rect(ctx, 0, 318, MANOR_W, 42, '#0b0a10');
  rect(ctx, 0, 318, MANOR_W, 3, '#2d211a');
  rect(ctx, 0, 321, MANOR_W, 1, '#5a3d2a');
}

// ============================================================================
// Main Exported Renderer Entrypoint (640x360 Logical, Scaled 2x -> 1280x720)
// ============================================================================

export function renderSnowstormManorRoom(
  ctx: CanvasRenderingContext2D,
  state: ManorRenderState
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Hand-crafted Koi-Density room backdrop
  switch (state.roomId) {
    case 'hall':
      drawHallRoom(ctx, state);
      break;
    case 'corridor':
      drawCorridorRoom(ctx, state);
      break;
    case 'study':
      drawStudyRoom(ctx, state);
      break;
    case 'dining':
      drawDiningRoom(ctx, state);
      break;
    case 'attic':
      drawAtticRoom(ctx, state);
      break;
    case 'cellar':
      drawCellarRoom(ctx, state);
      break;
  }

  // 2. Interconnected Manor Doorways
  drawDoorways(ctx, state);

  // 3. Click-to-walk target floor ripple
  if (state.walkTargetX !== null) {
    drawWalkTargetBeacon(ctx, state.walkTargetX, state.time);
  }

  // 4. Clue & Suspect Beacons (automatically empty during cutscenes!)
  drawHotspotsAndBeacons(ctx, state);

  // 5. Y-Sorted Cast + Player Layer (Player rendered at 1.52x to match Koi-Density cast height!)
  const timeMs = Math.max(0, state.time * 1000);
  type DepthEnt =
    | { kind: 'actor'; y: number; order: number; actor: StoryRenderActor }
    | { kind: 'player'; y: number; order: number };

  const entities: DepthEnt[] = state.storyActors.map((actor, idx) => ({
    kind: 'actor',
    y: actor.y,
    order: idx,
    actor,
  }));
  entities.push({ kind: 'player', y: MANOR_FLOOR_Y, order: 10000 });
  entities.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.order - b.order));

  for (const ent of entities) {
    if (ent.kind === 'actor') {
      drawKoiActorBody(ctx, ent.actor, state.time);
    } else {
      if (state.playerSpeaking) {
        const pulse = 0.88 + 0.12 * Math.sin(state.time * 5.2);
        drawLayeredGlow(
          ctx,
          state.playerX,
          MANOR_FLOOR_Y + 1,
          22 * pulse,
          7.5 * pulse,
          251,
          191,
          36,
          0.36,
          3
        );
        ctx.save();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(
          Math.round(state.playerX),
          MANOR_FLOOR_Y + 1,
          Math.round(17 * pulse),
          Math.round(5.4 * pulse),
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      }

      const playerScale = 1.52;
      ctx.save();
      ctx.translate(Math.round(state.playerX), Math.round(MANOR_FLOOR_Y - state.playerHopY));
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

      // Tiny warm brass detective lantern in darker rooms (attic / corridor / cellar)
      if (state.roomId === 'attic' || state.roomId === 'cellar' || state.roomId === 'corridor') {
        const dir = state.facing === 'right' ? 1 : -1;
        const lx = Math.round(state.playerX + dir * Math.round(9 * playerScale));
        const ly = Math.round(MANOR_FLOOR_Y - state.playerHopY - Math.round(22 * playerScale));
        bevelRect(ctx, lx - 3, ly - 3, 6, 8, '#b88d42', '#1c1208');
        rect(ctx, lx - 1, ly - 1, 3, 4, '#fef08a');
        drawLayeredGlow(ctx, lx, ly + 1, 24, 20, 251, 191, 36, 0.24, 3);
      }
    }
  }

  // 6. Atmospheric Lighting, Blizzard Gusts & Dawn Alpenglow
  drawManorAtmosphere(ctx, state);

  // 7. Foreground Architectural Sill
  drawForegroundSill(ctx);

  // 8. Top Unobstructed Emote Bubbles & Crisp Nameplates
  for (const actor of state.storyActors) {
    drawKoiActorOverlay(ctx, actor, state.time);
  }
  drawPlayerNameplate(ctx, state);

  ctx.restore();
}
