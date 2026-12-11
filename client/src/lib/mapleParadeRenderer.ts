/**
 * 《赤枫百鬼夜行 · 红灯笼守则录》 Koi-Density 640x360 Pixel Canvas Renderer
 * Strictly zero canvas blur filters — all red lantern halos, autumn maple flurries,
 * shoji silhouettes, bamboo moonlight beams, wagasa umbrellas, and harvest-moon
 * parade sky lanterns are rendered via crisp integer pixel art, stepped bevels,
 * concentric translucent glows, and an offscreen lighting mask.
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
import type { StoryActorPose, StoryEmoteId } from './storyTheaterTypes';
import type {
  FolkloreSpeciesId,
  MapleSceneId,
  MapleStageCue,
} from './mapleParadeScript';

export const MAPLE_W = 640;
export const MAPLE_H = 360;
export const MAPLE_FLOOR_Y = 278;

const OUTLINE = '#120b1e';

export interface MapleRenderActor {
  id: string;
  name: string;
  title: string;
  species: FolkloreSpeciesId;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose: StoryActorPose;
  emote: StoryEmoteId;
  walking: boolean;
  hopOffset: number;
  isSpeaking?: boolean;
  vx?: number;
  squashY?: number;
}

export interface MapleRenderHotspot {
  id: string;
  kind: 'rule' | 'folk';
  x: number;
  y: number;
  w: number;
  h: number;
  emoji: string;
  label: string;
  completed: boolean;
}

export interface MapleDoorIndicator {
  side: 'left' | 'right';
  label: string;
  highlight?: boolean;
  locked?: boolean;
}

export interface MapleRenderState {
  sceneId: MapleSceneId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  character: CharacterConfig;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  hasRedUmbrella: boolean;
  actors: MapleRenderActor[];
  /** Empty during cutscenes so floating speech bubbles remain 100% unobstructed */
  hotspots: MapleRenderHotspot[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  doors: MapleDoorIndicator[];
  altarUnlocked: boolean;
  mainLanternLit: boolean;
  stageCue: MapleStageCue;
  paradeProgress: number; // 0..1
}

// Cached offscreen autumn dusk mask canvas (640x360, zero per-frame allocation)
let cachedMapleMask: HTMLCanvasElement | null = null;
function getMapleMaskCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedMapleMask) {
    cachedMapleMask = document.createElement('canvas');
    cachedMapleMask.width = MAPLE_W;
    cachedMapleMask.height = MAPLE_H;
  }
  return cachedMapleMask;
}

// ============================================================================
// Crisp Micro-Pixel Primitives (Zero Blur)
// ============================================================================

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 100;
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
) {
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
      const hv = hash2d(px0, rowIdx * 17);
      if (hv > 0.45) {
        const len = 5 + Math.floor(hv * 11);
        const oy = 2 + Math.floor((hv * 100) % Math.max(1, plankH - 4));
        rect(ctx, px0, py + oy, Math.min(len, x + w - px0), 1, grain);
      }
    }
    const jointX = x + ((rowIdx * 79 + 29) % Math.max(16, w - 12));
    rect(ctx, jointX, py + 1, 1, Math.min(plankH - 2, y + h - py - 1), sh);
  }
}

function drawStoneFlagstones(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  bw = 28,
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
      const v = hash2d(px0 + 73, py * 5);
      const col = v > 0.65 ? hi : v < 0.28 ? sh : base;
      rect(ctx, bx, py + 1, rw, rh, col);
      rect(ctx, bx, py + 1, rw, 1, shadeHex(col, 0.12));
    }
    row += 1;
  }
}

function drawRedLantern(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  time: number,
  opts: { scale?: number; swayAmp?: number; cordLen?: number; glow?: boolean } = {}
) {
  const sc = opts.scale ?? 1;
  const swayAmp = opts.swayAmp ?? 2.2;
  const cordLen = opts.cordLen ?? 10;
  const glow = opts.glow ?? true;
  const sway = Math.round(Math.sin(time * 2.3 + cx * 0.09) * swayAmp);
  const lx = Math.round(cx + sway);
  const ly = Math.round(cy);

  if (cordLen > 0) {
    rect(ctx, Math.round(cx), ly - cordLen, 1, cordLen, '#1f1624');
  }

  const w = Math.max(8, Math.round(12 * sc));
  const h = Math.max(10, Math.round(16 * sc));
  const halfW = Math.floor(w / 2);

  if (glow) {
    const fl = 0.88 + 0.12 * Math.sin(time * 6.5 + cx * 0.17);
    drawLayeredGlow(ctx, lx, ly + Math.floor(h / 2), 26 * sc * fl, 24 * sc * fl, 239, 68, 68, 0.26 * fl, 4);
    drawLayeredGlow(ctx, lx, ly + Math.floor(h / 2), 14 * sc * fl, 14 * sc * fl, 251, 191, 36, 0.24 * fl, 3);
  }

  // Top & bottom black lacquer caps
  rect(ctx, lx - halfW + 1, ly - 2, w - 2, 2, '#1f1624');
  rect(ctx, lx - halfW + 1, ly + h, w - 2, 2, '#1f1624');
  // Crimson ribbed paper body
  roundedPixelRect(ctx, lx - halfW, ly, w, h, '#dc2626', OUTLINE, '#fb7185', '#991b1b');
  // Warm incandescent paper core
  rect(ctx, lx - Math.max(2, halfW - 3), ly + 3, Math.max(4, w - 6), Math.max(4, h - 6), '#fb923c');
  rect(ctx, lx - Math.max(1, halfW - 4), ly + 5, Math.max(2, w - 8), Math.max(2, h - 10), '#fef08a');
  // Horizontal bamboo paper ribs
  if (h >= 12) {
    rect(ctx, lx - halfW + 1, ly + Math.floor(h * 0.34), w - 2, 1, 'rgba(127, 29, 29, 0.45)');
    rect(ctx, lx - halfW + 1, ly + Math.floor(h * 0.68), w - 2, 1, 'rgba(127, 29, 29, 0.45)');
  }
  // Golden tassel
  rect(ctx, lx, ly + h + 2, 1, Math.max(4, Math.round(6 * sc)), '#f59e0b');
  px(ctx, lx, ly + h + Math.max(5, Math.round(7 * sc)), '#fef08a');
}

function drawMapleLeafCluster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number
) {
  const palette = ['#991b1b', '#b91c1c', '#dc2626', '#ea580c', '#f59e0b'];
  const count = Math.max(8, Math.floor((w * h) / 48));
  for (let i = 0; i < count; i++) {
    const hx = hash2d(i * 13 + seed, seed * 7);
    const hy = hash2d(seed * 11, i * 19 + seed);
    const lx = Math.round(x + hx * w);
    const ly = Math.round(y + hy * h);
    const col = palette[Math.floor(hash2d(lx, ly) * palette.length) % palette.length];
    const sz = i % 3 === 0 ? 5 : 4;
    rect(ctx, lx, ly, sz, sz - 1, col);
    px(ctx, lx + 1, ly - 1, col);
    if (i % 4 === 0) {
      px(ctx, lx + 1, ly, '#fde68a');
    }
  }
}

function drawDriftingMapleLeaves(
  ctx: CanvasRenderingContext2D,
  time: number,
  count: number,
  speedScale = 1
) {
  const colors = ['#ef4444', '#dc2626', '#f97316', '#f59e0b', '#fb7185'];
  for (let i = 0; i < count; i++) {
    const spdX = (22 + (i % 4) * 11) * speedScale;
    const spdY = (14 + (i % 3) * 8) * speedScale;
    const lx =
      ((((i * 53 - Math.floor(time * spdX)) % (MAPLE_W + 30)) + (MAPLE_W + 30)) % (MAPLE_W + 30)) - 15;
    const ly =
      ((i * 31 + Math.floor(time * spdY) + Math.round(Math.sin(time * 2.4 + i) * 10)) % 276) + 12;
    const col = colors[i % colors.length];
    const rot = Math.floor(time * 3 + i) % 2;
    ctx.fillStyle = col;
    if (rot === 0) {
      ctx.fillRect(Math.round(lx), Math.round(ly), 4, 2);
      ctx.fillRect(Math.round(lx) + 1, Math.round(ly) - 1, 2, 4);
    } else {
      ctx.fillRect(Math.round(lx), Math.round(ly), 3, 3);
      ctx.fillRect(Math.round(lx) + 2, Math.round(ly) + 2, 2, 1);
    }
  }
}

function drawAutumnNightSky(
  ctx: CanvasRenderingContext2D,
  topH: number,
  time: number,
  moonOpts: { x: number; y: number; r: number; golden?: boolean }
) {
  const bands = 8;
  const bandH = Math.ceil(topH / bands);
  for (let i = 0; i < bands; i++) {
    const f = i / (bands - 1);
    const r = Math.round(14 + f * 30);
    const g = Math.round(11 + f * 16);
    const b = Math.round(32 + f * 24);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, i * bandH, MAPLE_W, bandH + 1);
  }

  // Twinkling autumn stars
  for (let s = 0; s < 34; s++) {
    const sx = Math.floor(hash2d(s * 17, 3) * (MAPLE_W - 12)) + 6;
    const sy = Math.floor(hash2d(7, s * 29) * (topH - 28)) + 8;
    const tw = 0.35 + 0.65 * Math.sin(time * 2.8 + s * 1.9);
    ctx.fillStyle = `rgba(254, 243, 199, ${(tw * 0.78).toFixed(2)})`;
    ctx.fillRect(sx, sy, s % 5 === 0 ? 2 : 1, s % 5 === 0 ? 2 : 1);
  }

  // Luminous Full Autumn Moon
  const { x, y, r, golden } = moonOpts;
  drawLayeredGlow(
    ctx,
    x,
    y,
    r * 2.5,
    r * 2.3,
    golden ? 251 : 254,
    golden ? 191 : 240,
    golden ? 60 : 168,
    golden ? 0.34 : 0.24,
    5
  );
  ctx.fillStyle = golden ? '#fde047' : '#fef3c7';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = golden ? '#fef9c3' : '#fffbeb';
  ctx.beginPath();
  ctx.arc(x - Math.round(r * 0.16), y - Math.round(r * 0.14), Math.round(r * 0.78), 0, Math.PI * 2);
  ctx.fill();
  // Subtle harvest-moon crater silhouette
  ctx.fillStyle = golden ? 'rgba(217, 119, 6, 0.22)' : 'rgba(180, 140, 80, 0.18)';
  ctx.beginPath();
  ctx.arc(x + Math.round(r * 0.22), y + Math.round(r * 0.16), Math.round(r * 0.24), 0, Math.PI * 2);
  ctx.fill();
}

// ============================================================================
// Scene 1: torii_steps (一境 · 朱红鸟居石阶)
// ============================================================================

function drawToriiStepsScene(ctx: CanvasRenderingContext2D, state: MapleRenderState) {
  const t = state.time;

  drawAutumnNightSky(ctx, 184, t, { x: 496, y: 66, r: 24, golden: true });

  // Distant layered crimson autumn mountains
  ctx.fillStyle = '#251328';
  ctx.beginPath();
  ctx.moveTo(0, 184);
  ctx.lineTo(110, 112);
  ctx.lineTo(230, 152);
  ctx.lineTo(366, 98);
  ctx.lineTo(510, 148);
  ctx.lineTo(MAPLE_W, 108);
  ctx.lineTo(MAPLE_W, 184);
  ctx.closePath();
  ctx.fill();

  // Midground dark maple woodland ridge
  ctx.fillStyle = '#33121e';
  ctx.fillRect(0, 154, MAPLE_W, 104);
  drawMapleLeafCluster(ctx, 0, 128, 188, 60, 11);
  drawMapleLeafCluster(ctx, 434, 122, 206, 66, 23);

  // Ascending stone shrine stairway behind the Torii
  for (let step = 0; step < 9; step++) {
    const sy = 158 + step * 11;
    const sw = 128 + step * 14;
    const sx = Math.round(300 - sw / 2);
    bevelRect(ctx, sx, sy, sw, 11, step % 2 === 0 ? '#4b4b5c' : '#404050', '#1c1824');
  }

  // Towering Vermilion Torii Gate (Center x = 200..396)
  // Twin vertical vermilion pillars
  bevelRect(ctx, 212, 92, 20, 166, '#dc2626', '#450a0a');
  bevelRect(ctx, 364, 92, 20, 166, '#dc2626', '#450a0a');
  // Black stone base plinths
  bevelRect(ctx, 206, 240, 32, 18, '#27272a', '#09090b');
  bevelRect(ctx, 358, 240, 32, 18, '#27272a', '#09090b');
  // Lower tie beam (nuki)
  bevelRect(ctx, 188, 116, 220, 14, '#dc2626', '#450a0a');
  // Upper lintel & curved black kasagi roof cap
  bevelRect(ctx, 174, 86, 248, 16, '#b91c1c', '#450a0a');
  bevelRect(ctx, 166, 78, 264, 10, '#1e1b26', '#09080f');
  rect(ctx, 160, 74, 16, 7, '#1e1b26');
  rect(ctx, 420, 74, 16, 7, '#1e1b26');
  // Center gold-framed wooden plaque ("赤枫")
  bevelRect(ctx, 282, 98, 32, 28, '#1e1b26', '#eab308');
  rect(ctx, 294, 104, 8, 16, '#f59e0b');
  rect(ctx, 290, 108, 16, 3, '#fde047');

  // Sacred Shimenawa braided rope + paper shide zigzags
  rect(ctx, 232, 129, 132, 4, '#d6b26e');
  rect(ctx, 244, 132, 108, 3, '#b88f46');
  for (const sx of [250, 344]) {
    rect(ctx, sx, 134, 6, 6, '#f8fafc');
    rect(ctx, sx + 2, 140, 6, 6, '#e2e8f0');
  }

  // Rule ① Hero Prop: Hanging Copper Maple Wind-Chime right under Torii center!
  const chimeSway = Math.round(Math.sin(t * 3.6) * 4);
  const chimeX = 296 + chimeSway;
  rect(ctx, 296, 133, 2, 24, '#f59e0b');
  // Copper bell dome
  roundedPixelRect(ctx, chimeX - 8, 156, 16, 14, '#d97706', '#451a03', '#fde047', '#92400e');
  rect(ctx, chimeX - 4, 168, 8, 3, '#f59e0b');
  // Fluttering crimson tanzaku paper strip
  const slipSway = Math.round(Math.sin(t * 5.2) * 3);
  bevelRect(ctx, chimeX - 4 + slipSway, 174, 9, 26, '#fef3c7', '#b91c1c');
  rect(ctx, chimeX - 1 + slipSway, 179, 3, 15, '#dc2626');
  drawLayeredGlow(ctx, chimeX, 166, 28, 28, 251, 191, 36, 0.24, 3);

  // Twin Carved Stone Fox Lanterns (石狐灯笼) flanking the steps
  const drawStoneFoxLantern = (fx: number) => {
    bevelRect(ctx, fx - 14, 244, 28, 14, '#525264', '#1f1f2b');
    bevelRect(ctx, fx - 9, 212, 18, 32, '#646478', '#1f1f2b');
    bevelRect(ctx, fx - 13, 188, 26, 24, '#525264', '#1f1f2b');
    // Glowing inner lantern window
    rect(ctx, fx - 6, 194, 12, 12, '#f97316');
    rect(ctx, fx - 4, 196, 8, 8, '#fef08a');
    drawLayeredGlow(ctx, fx, 200, 32, 26, 251, 146, 60, 0.28, 4);
    // Stone roof + little carved fox ears on top!
    bevelRect(ctx, fx - 17, 180, 34, 8, '#3f3f4e', '#181822');
    rect(ctx, fx - 8, 172, 5, 8, '#646478');
    rect(ctx, fx + 3, 172, 5, 8, '#646478');
  };
  drawStoneFoxLantern(126);
  drawStoneFoxLantern(486);

  // Hanging red lanterns flanking the Torii gate
  drawRedLantern(ctx, 184, 134, t, { cordLen: 16 });
  drawRedLantern(ctx, 412, 134, t, { cordLen: 16 });

  // Overhanging crimson autumn maple boughs framing top corners
  bevelRect(ctx, 0, 26, 118, 8, '#3b1d18', '#170a09');
  bevelRect(ctx, 520, 22, 120, 8, '#3b1d18', '#170a09');
  drawMapleLeafCluster(ctx, -6, 0, 168, 72, 31);
  drawMapleLeafCluster(ctx, 476, 0, 170, 68, 47);

  // Moss-edged stone pathway floor
  drawStoneFlagstones(ctx, 0, 258, MAPLE_W, 60, '#444254', 32, 15);
  // Scattered fallen red maple leaves on the stone steps
  for (let i = 0; i < 24; i++) {
    const lx = 34 + ((i * 39) % (MAPLE_W - 68));
    const ly = 262 + ((i * 17) % 44);
    rect(ctx, lx, ly, 4, 2, i % 3 === 0 ? '#f97316' : '#dc2626');
  }

  drawDriftingMapleLeaves(ctx, t, 22, state.stageCue === 'maple_flurry' ? 1.85 : 1);
}

// ============================================================================
// Scene 2: maple_teahouse (二境 · 枫影古茶屋)
// ============================================================================

function drawMapleTeahouseScene(ctx: CanvasRenderingContext2D, state: MapleRenderState) {
  const t = state.time;

  // Warm cedar timber ceiling & beams
  rect(ctx, 0, 0, MAPLE_W, 44, '#1e1210');
  for (let bx = 24; bx < MAPLE_W; bx += 92) {
    bevelRect(ctx, bx, 0, 12, 44, '#3d2318', '#140b08');
  }
  drawWoodPlanks(ctx, 0, 44, MAPLE_W, 214, '#3e2318', 14);

  // Wide Warm Glowing Shoji Sliding Screens (x = 76..564) with Swaying Maple Silhouettes!
  const drawShojiPanel = (sx: number, sy: number, sw: number, sh: number, seed: number) => {
    bevelRect(ctx, sx - 3, sy - 3, sw + 6, sh + 6, '#4a291a', '#160b07');
    rect(ctx, sx, sy, sw, sh, '#f6dfb0');
    rect(ctx, sx, sy, sw, Math.floor(sh * 0.4), '#f2ce8c');
    // Warm amber back-glow
    drawLayeredGlow(ctx, sx + sw / 2, sy + sh / 2, sw * 0.52, sh * 0.48, 251, 146, 60, 0.2, 3);
    // Swaying exterior maple branch silhouette projected on paper screen!
    const sway = Math.round(Math.sin(t * 1.9 + seed) * 3);
    ctx.fillStyle = 'rgba(92, 34, 24, 0.34)';
    ctx.fillRect(sx + 8, sy + 18, sw - 20, 4);
    ctx.fillRect(sx + 18 + sway, sy + 10, 16, 10);
    ctx.fillRect(sx + 48 + sway, sy + 22, 20, 12);
    ctx.fillRect(sx + 26 + sway, sy + 34, 14, 9);
    // Crisp kumiko shoji wooden grid mullions
    for (let gx = sx + 22; gx < sx + sw; gx += 22) {
      rect(ctx, gx, sy, 2, sh, '#523020');
    }
    for (let gy = sy + 24; gy < sy + sh; gy += 24) {
      rect(ctx, sx, gy, sw, 2, '#523020');
    }
  };
  drawShojiPanel(84, 58, 134, 134, 1);
  drawShojiPanel(254, 58, 134, 134, 2);
  drawShojiPanel(424, 58, 134, 134, 3);

  // Hanging red festival lanterns beneath rafters
  drawRedLantern(ctx, 152, 54, t, { cordLen: 12, scale: 0.95 });
  drawRedLantern(ctx, 320, 52, t, { cordLen: 10, scale: 1.05 });
  drawRedLantern(ctx, 490, 54, t, { cordLen: 12, scale: 0.95 });

  // Rule ② Hero Prop: Low Lacquer Tea Table + Steaming Iron Teapot + Amber Tea vs Shadowless White Cup
  bevelRect(ctx, 174, 214, 108, 10, '#7f1d1d', '#2b080a');
  bevelRect(ctx, 184, 224, 10, 34, '#5c1418', '#1f0608');
  bevelRect(ctx, 262, 224, 10, 34, '#5c1418', '#1f0608');
  // Steaming black cast-iron tetsubin teapot
  roundedPixelRect(ctx, 194, 198, 22, 16, '#27272a', '#09090b', '#52525b', '#18181b');
  rect(ctx, 216, 202, 6, 4, '#27272a'); // spout
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(205, 198, 8, Math.PI, 0);
  ctx.stroke();
  // Animated steam ribbons rising from iron teapot & amber tea
  for (let s = 0; s < 4; s++) {
    const p = (t * 0.72 + s * 0.25) % 1;
    const sx = 205 + s * 6 + Math.round(Math.sin(p * 6 + s) * 3);
    const sy = Math.round(194 - p * 34);
    ctx.fillStyle = `rgba(254, 243, 199, ${(Math.sin(p * Math.PI) * 0.72).toFixed(2)})`;
    ctx.fillRect(sx, sy, 2, 4);
  }
  // Glowing warm Amber Hojicha cup (with clear shadow underneath!)
  rect(ctx, 226, 212, 14, 2, 'rgba(18, 10, 12, 0.55)');
  bevelRect(ctx, 227, 204, 12, 9, '#78350f', '#291206');
  rect(ctx, 229, 205, 8, 3, '#f59e0b');
  drawLayeredGlow(ctx, 233, 207, 16, 12, 245, 158, 11, 0.28, 3);
  // Eerie Shadowless Pale White Cup (NO shadow underneath + cool pale shimmer!)
  bevelRect(ctx, 254, 204, 12, 9, '#f1f5f9', '#94a3b8');
  rect(ctx, 256, 205, 8, 3, '#e0f2fe');
  drawLayeredGlow(ctx, 260, 208, 14, 10, 186, 230, 253, 0.2, 2);

  // Rule ③ Hero Prop: Storyteller's Lectern + Ancient Lantern Tally Scroll + Clappers (x = 314..386)
  bevelRect(ctx, 322, 204, 58, 54, '#4e2918', '#190c06');
  bevelRect(ctx, 316, 198, 70, 9, '#6e3b22', '#190c06');
  // Unrolled yellowed lantern-tally parchment scroll with red lantern icons!
  bevelRect(ctx, 326, 186, 46, 14, '#fef3c7', '#78350f');
  for (let lx = 331; lx <= 363; lx += 8) {
    rect(ctx, lx, 190, 4, 6, '#dc2626');
    px(ctx, lx + 1, 192, '#fef08a');
  }
  // Wooden storyteller clapper (惊堂木)
  bevelRect(ctx, 374, 193, 10, 5, '#92400e', '#291206');

  // Woven Tatami Floor with Dark Indigo Brocade Borders
  rect(ctx, 0, 258, MAPLE_W, 60, '#9c8f58');
  for (let tx = 0; tx < MAPLE_W; tx += 128) {
    rect(ctx, tx, 258, 128, 28, '#a69860');
    rect(ctx, tx, 286, 128, 32, '#968952');
    rect(ctx, tx, 258, 4, 60, '#2c2538');
    rect(ctx, tx, 285, 128, 3, '#2c2538');
  }
  // Crimson seating cushions (座布団)
  bevelRect(ctx, 134, 268, 34, 14, '#991b1b', '#3b0a0c');
  bevelRect(ctx, 444, 268, 38, 14, '#991b1b', '#3b0a0c');
}

// ============================================================================
// Scene 3: umbrella_workshop (三境 · 油纸伞画坊)
// ============================================================================

function drawWagasaUmbrella(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  mainCol: string,
  trimCol: string,
  sway = 0
) {
  const x = Math.round(cx + sway);
  const y = Math.round(cy);
  // Bamboo center handle
  rect(ctx, x - 1, y - 4, 2, Math.round(radius * 1.15), '#a16207');
  // Canopy dome
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(x, y + 4, radius + 1, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = mainCol;
  ctx.beginPath();
  ctx.arc(x, y + 4, radius, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  // Gold radial bamboo ribs & crimson-gold border band
  ctx.fillStyle = trimCol;
  ctx.fillRect(x - radius + 2, y + 1, (radius - 2) * 2, 3);
  rect(ctx, x - 2, y - radius, 4, 3, '#1e1b26'); // umbrella tip cap
  for (let rib = -2; rib <= 2; rib++) {
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - radius + 2);
    ctx.lineTo(x + rib * Math.round(radius * 0.42), y + 4);
    ctx.stroke();
  }
}

function drawUmbrellaWorkshopScene(ctx: CanvasRenderingContext2D, state: MapleRenderState) {
  const t = state.time;

  // Timber rafters & warm indigo-plaster craft studio walls
  rect(ctx, 0, 0, MAPLE_W, 40, '#1c1418');
  drawWoodPlanks(ctx, 0, 40, MAPLE_W, 218, '#332220', 14);

  // Lattice Workshop Window showing misty autumn maple night outside
  bevelRect(ctx, 412, 54, 152, 92, '#4a2b1c', '#140a07');
  rect(ctx, 416, 58, 144, 84, '#1d1b36');
  drawMapleLeafCluster(ctx, 418, 60, 62, 36, 71);
  // Rolling autumn night mist outside lattice window
  for (let m = 0; m < 4; m++) {
    const mx = 420 + ((m * 36 + Math.floor(t * 14)) % 110);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
    ctx.fillRect(mx, 114 + (m % 2) * 10, 32, 8);
  }
  for (let gx = 434; gx < 560; gx += 18) {
    rect(ctx, gx, 58, 2, 84, '#4a2b1c');
  }
  rect(ctx, 416, 98, 144, 3, '#4a2b1c');

  // Overhead Canopy of Hanging Crimson & Gold Wagasa Oil-Paper Umbrellas!
  const hangingUmbrellas = [
    { x: 102, y: 84, r: 34, c: '#b91c1c', tr: '#fbbf24' },
    { x: 184, y: 74, r: 38, c: '#dc2626', tr: '#fde047' },
    { x: 278, y: 68, r: 36, c: '#991b1b', tr: '#f59e0b' },
    { x: 364, y: 80, r: 34, c: '#ea580c', tr: '#fef08a' },
    { x: 528, y: 78, r: 32, c: '#dc2626', tr: '#fbbf24' },
  ];
  for (const u of hangingUmbrellas) {
    const sw = Math.sin(t * 1.8 + u.x * 0.03) * 2.4;
    rect(ctx, u.x, 38, 1, u.y - u.r - 36, '#78350f');
    drawWagasaUmbrella(ctx, u.x, u.y, u.r, u.c, u.tr, sw);
  }

  // Artisan Lantern Shelf on Left Wall
  bevelRect(ctx, 64, 146, 114, 108, '#45261a', '#160b07');
  for (let sy = 166; sy <= 228; sy += 30) {
    rect(ctx, 68, sy, 106, 4, '#2a150d');
  }
  drawRedLantern(ctx, 92, 148, t, { cordLen: 0, scale: 0.78, swayAmp: 0 });
  drawRedLantern(ctx, 122, 148, t, { cordLen: 0, scale: 0.78, swayAmp: 0 });
  drawRedLantern(ctx, 152, 148, t, { cordLen: 0, scale: 0.78, swayAmp: 0 });
  // Lacquer paint jars & gold-leaf bowls on middle shelf
  rect(ctx, 80, 184, 12, 12, '#dc2626');
  rect(ctx, 98, 184, 12, 12, '#f59e0b');
  rect(ctx, 116, 184, 12, 12, '#1e293b');
  rect(ctx, 136, 182, 28, 14, '#fef3c7'); // stacks of washi paper

  // Rule ④ Hero Prop: Painter's Workbench + Newly Painted Crimson-Gold Maple Wagasa! (Center x = 222..336)
  bevelRect(ctx, 224, 212, 112, 46, '#4c2c1b', '#170c06');
  bevelRect(ctx, 218, 206, 124, 8, '#663c24', '#170c06');
  // Standing Hero Crimson Wagasa displayed right above the workbench!
  drawWagasaUmbrella(ctx, 276, 188, 38, '#dc2626', '#fde047', Math.sin(t * 2.2) * 1.2);
  drawLayeredGlow(ctx, 276, 184, 48, 34, 239, 68, 68, 0.24, 4);
  // Inkstone, crimson lacquer dish & calligraphy brushes on workbench
  bevelRect(ctx, 228, 198, 18, 8, '#1e293b', '#09090b');
  rect(ctx, 232, 200, 8, 3, '#dc2626');
  rect(ctx, 308, 196, 22, 3, '#a16207');
  rect(ctx, 326, 195, 6, 4, '#ef4444'); // brush tip dipped in vermilion!

  // Hanging red craftsman lantern above workbench
  drawRedLantern(ctx, 392, 142, t, { cordLen: 36, scale: 0.9 });

  // Hardwood studio floor with subtle crimson paint flecks
  drawWoodPlanks(ctx, 0, 258, MAPLE_W, 60, '#362018', 10);
  // Soft autumn mist curls drifting along floor edge
  for (let m = 0; m < 6; m++) {
    const mx = ((m * 116 + Math.floor(t * 16)) % (MAPLE_W + 90)) - 45;
    ctx.fillStyle =
      state.stageCue === 'mist_umbrella' ? 'rgba(226, 232, 240, 0.2)' : 'rgba(226, 232, 240, 0.09)';
    ctx.fillRect(mx, 250 + (m % 2) * 12, 68, 10);
  }
}

// ============================================================================
// Scene 4: bamboo_fox_shrine (四境 · 竹林狐面祠)
// ============================================================================

function drawBambooFoxShrineScene(ctx: CanvasRenderingContext2D, state: MapleRenderState) {
  const t = state.time;

  drawAutumnNightSky(ctx, 194, t, { x: 162, y: 62, r: 22, golden: false });

  // Silver-blue moonlit bamboo mist backdrop
  rect(ctx, 0, 152, MAPLE_W, 106, '#0f2228');

  // Towering Layered Emerald Bamboo Stalks (swaying softly in autumn breeze!)
  const stalks = [
    { x: 42, w: 7, col: '#14532d' },
    { x: 64, w: 9, col: '#166534' },
    { x: 96, w: 6, col: '#15803d' },
    { x: 132, w: 8, col: '#14532d' },
    { x: 168, w: 7, col: '#166534' },
    { x: 398, w: 7, col: '#14532d' },
    { x: 432, w: 9, col: '#166534' },
    { x: 472, w: 6, col: '#15803d' },
    { x: 516, w: 8, col: '#14532d' },
    { x: 558, w: 9, col: '#166534' },
    { x: 596, w: 7, col: '#14532d' },
  ];
  for (const st of stalks) {
    const sway = Math.round(Math.sin(t * 1.6 + st.x * 0.04) * 2);
    rect(ctx, st.x + sway, 0, st.w, 258, st.col);
    rect(ctx, st.x + sway + 1, 0, 2, 258, '#4ade80'); // crisp moonlight rim
    // Segmented bamboo nodes
    for (let ny = 24; ny < 248; ny += 34) {
      rect(ctx, st.x + sway - 1, ny, st.w + 2, 2, '#052e16');
      rect(ctx, st.x + sway, ny + 2, st.w, 1, '#86efac');
    }
    // Rustling bamboo leaf tufts
    const leafY = 26 + ((st.x * 13) % 72);
    rect(ctx, st.x + sway - 10, leafY, 12, 3, '#16a34a');
    rect(ctx, st.x + sway + st.w, leafY + 8, 12, 3, '#22c55e');
  }

  // Slanted Silver Moonlight Beams piercing the bamboo grove
  for (let ray = 0; ray < 3; ray++) {
    const rx = 128 + ray * 136;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.09)';
    ctx.beginPath();
    ctx.moveTo(rx, 0);
    ctx.lineTo(rx + 46, 0);
    ctx.lineTo(rx + 126, 260);
    ctx.lineTo(rx + 66, 260);
    ctx.closePath();
    ctx.fill();
  }

  // Rule ⑤ Hero Prop: Wooden Fox-Mask Shrine Pavilion (狐面祠, Center x = 212..354)
  // Curved dark cedar shrine roof
  bevelRect(ctx, 200, 114, 166, 16, '#27202b', '#0d0a12');
  bevelRect(ctx, 214, 102, 138, 14, '#362b3b', '#0d0a12');
  rect(ctx, 226, 98, 114, 5, '#c89b4b'); // gold ridge trim
  // Vermilion shrine pillars & cedar back wall
  bevelRect(ctx, 218, 130, 130, 128, '#3b241c', '#140b08');
  bevelRect(ctx, 216, 130, 12, 128, '#b91c1c', '#3b0a0a');
  bevelRect(ctx, 338, 130, 12, 128, '#b91c1c', '#3b0a0a');

  // Wooden Fox-Mask Display Rack (3 Crisp Hand-Carved Smiling White Fox Masks!)
  rect(ctx, 234, 162, 98, 4, '#78350f');
  const drawFoxMask = (mx: number, my: number) => {
    // Pointed white fox-mask ears
    rect(ctx, mx - 8, my - 10, 5, 7, '#f8fafc');
    rect(ctx, mx + 3, my - 10, 5, 7, '#f8fafc');
    rect(ctx, mx - 7, my - 8, 3, 4, '#dc2626');
    rect(ctx, mx + 4, my - 8, 3, 4, '#dc2626');
    // Mask face
    roundedPixelRect(ctx, mx - 9, my - 4, 18, 15, '#fffbeb', OUTLINE, '#ffffff', '#e2e8f0');
    // Narrow curved smiling fox eyes & crimson cheek markings
    rect(ctx, mx - 6, my + 1, 4, 2, '#1e1b4b');
    rect(ctx, mx + 2, my + 1, 4, 2, '#1e1b4b');
    rect(ctx, mx - 7, my + 5, 3, 2, '#dc2626');
    rect(ctx, mx + 4, my + 5, 3, 2, '#dc2626');
    px(ctx, mx, my + 8, '#1e1b4b');
  };
  drawFoxMask(254, 174);
  drawFoxMask(283, 172);
  drawFoxMask(312, 174);

  // Mossy Shrine Bench holding Jade-Tasseled Bamboo Flute (引路竹笛)
  bevelRect(ctx, 244, 218, 78, 38, '#475569', '#1e293b');
  bevelRect(ctx, 238, 212, 90, 8, '#64748b', '#1e293b');
  // Glowing emerald bamboo flute + crimson silk tassel
  bevelRect(ctx, 256, 206, 52, 5, '#10b981', '#064e3b');
  for (let hole = 266; hole <= 294; hole += 7) {
    px(ctx, hole, 208, '#022c22');
  }
  rect(ctx, 306, 210, 4, 12, '#ef4444');
  drawLayeredGlow(ctx, 282, 208, 32, 18, 52, 211, 153, 0.24, 3);

  // Shrine eaves red lanterns
  drawRedLantern(ctx, 222, 136, t, { cordLen: 8, scale: 0.9 });
  drawRedLantern(ctx, 344, 136, t, { cordLen: 8, scale: 0.9 });

  // Right-Side Golden Moon-Cloud Steps Portal (illuminated once 5/5 lower rules unlocked!)
  if (state.altarUnlocked) {
    const pulse = 0.72 + 0.28 * Math.sin(t * 4.2);
    bevelRect(ctx, 528, 174, 58, 84, '#7f1d1d', '#2b080a');
    rect(ctx, 536, 182, 42, 74, '#fde047');
    rect(ctx, 542, 188, 30, 62, '#fffbeb');
    drawLayeredGlow(ctx, 557, 216, 44 * pulse, 52 * pulse, 251, 191, 36, 0.34 * pulse, 4);
  }

  // Animated floating silver-emerald flute notes & fireflies in bamboo grove
  for (let i = 0; i < 14; i++) {
    const fx = 52 + ((i * 47 + Math.floor(t * 14)) % (MAPLE_W - 104));
    const fy = 84 + ((i * 29 + Math.round(Math.sin(t * 2.2 + i) * 16)) % 154);
    const tw = 0.4 + 0.6 * Math.sin(t * 3.8 + i * 2.1);
    ctx.fillStyle =
      i % 2 === 0
        ? `rgba(110, 231, 183, ${(tw * 0.8).toFixed(2)})`
        : `rgba(254, 240, 138, ${(tw * 0.75).toFixed(2)})`;
    ctx.fillRect(fx, fy, 2, 2);
  }

  // Mossy bamboo-leaf stone ground
  drawStoneFlagstones(ctx, 0, 258, MAPLE_W, 60, '#2c3d3b', 30, 15);
  for (let i = 0; i < 16; i++) {
    rect(ctx, 28 + ((i * 41) % (MAPLE_W - 56)), 266 + ((i * 19) % 38), 5, 2, '#15803d');
  }
}

// ============================================================================
// Scene 5: moonlit_altar (五境 · 山顶月见祭坛)
// ============================================================================

function drawMoonlitAltarScene(ctx: CanvasRenderingContext2D, state: MapleRenderState) {
  const t = state.time;
  const parade = clamp01(state.paradeProgress);
  const lit = state.mainLanternLit || parade > 0.05;

  // Vast Autumn Night Sky with HUGE Luminous Golden Harvest Moon!
  drawAutumnNightSky(ctx, 206, t, { x: 320, y: 108, r: 58, golden: true });

  // Soft sea of mountain clouds & glowing distant town lights below summit
  for (let c = 0; c < 9; c++) {
    const cx = ((c * 88 + Math.floor(t * 6)) % (MAPLE_W + 100)) - 50;
    ctx.fillStyle = 'rgba(254, 243, 199, 0.14)';
    ctx.fillRect(cx, 178 + (c % 3) * 10, 74, 12);
    ctx.fillRect(cx + 12, 172 + (c % 3) * 10, 48, 8);
  }
  // Distant crimson maple canopy ridge
  ctx.fillStyle = '#3b121c';
  ctx.fillRect(0, 196, MAPLE_W, 62);
  drawMapleLeafCluster(ctx, 0, 186, 176, 46, 81);
  drawMapleLeafCluster(ctx, 464, 186, 176, 46, 97);

  // Carved Mountaintop Stone Balustrade Rail
  bevelRect(ctx, 0, 212, MAPLE_W, 8, '#525266', '#1e1b2e');
  for (let px0 = 28; px0 < MAPLE_W; px0 += 64) {
    bevelRect(ctx, px0, 208, 12, 50, '#64647a', '#1e1b2e');
    rect(ctx, px0 + 2, 204, 8, 4, '#dc2626'); // vermilion finial cap
  }

  // Twin Sacred Vermilion Altar Pillars & Festival Lantern Garlands
  bevelRect(ctx, 134, 62, 18, 196, '#b91c1c', '#450a0a');
  bevelRect(ctx, 488, 62, 18, 196, '#b91c1c', '#450a0a');
  bevelRect(ctx, 124, 52, 38, 12, '#1e1b26', '#09080f');
  bevelRect(ctx, 478, 52, 38, 12, '#1e1b26', '#09080f');
  // Festive red lantern garland arching above altar
  for (let i = 0; i < 7; i++) {
    const lx = 172 + i * 50;
    const archY = 74 + Math.round(Math.sin((i / 6) * Math.PI) * 20);
    drawRedLantern(ctx, lx, archY, t, { scale: 0.72, cordLen: 8, glow: lit || i % 2 === 0 });
  }

  // Rule ⑥ Hero Prop: Ancient Bronze Shrine Brazier & Main Return Lantern (归途主灯, Center x = 282..358)
  bevelRect(ctx, 286, 236, 68, 22, '#475569', '#1e293b');
  bevelRect(ctx, 298, 214, 44, 24, '#78350f', '#291206');
  // Ornate bronze lantern cradle
  bevelRect(ctx, 292, 204, 56, 12, '#b45309', '#451a03');
  // Giant Main Return Paper Lantern resting atop bronze brazier
  bevelRect(ctx, 300, 152, 40, 52, lit ? '#dc2626' : '#57282b', '#1f0b10');
  rect(ctx, 306, 148, 28, 5, '#1e1b26');
  rect(ctx, 306, 202, 28, 5, '#1e1b26');
  if (lit) {
    const fl = 0.9 + 0.1 * Math.sin(t * 8.5);
    rect(ctx, 306, 158, 28, 40, '#f97316');
    rect(ctx, 311, 163, 18, 30, '#fef08a');
    rect(ctx, 316, 168, 8, 20, '#ffffff');
    drawLayeredGlow(ctx, 320, 178, 92 * fl, 76 * fl, 251, 146, 60, 0.36 * fl, 5);
    drawLayeredGlow(ctx, 320, 178, 56 * fl, 50 * fl, 254, 240, 138, 0.32 * fl, 4);
  } else {
    // Soft inviting golden ember waiting to be kindled
    const pulse = 0.6 + 0.4 * Math.sin(t * 3.4);
    rect(ctx, 314, 172, 12, 14, '#7c2d12');
    rect(ctx, 317, 176, 6, 6, '#f59e0b');
    drawLayeredGlow(ctx, 320, 178, 32 * pulse, 28 * pulse, 251, 191, 36, 0.24 * pulse, 3);
  }

  // Grand Moonlit Hundred-Lantern Parade Sky Lanterns (rising across the entire harvest moon sky!)
  if (lit) {
    const lanternCount = parade > 0.1 ? 30 : 14;
    for (let i = 0; i < lanternCount; i++) {
      const spd = 14 + (i % 5) * 6;
      const sx =
        36 + ((i * 59 + Math.round(Math.sin(t * 1.4 + i) * 14)) % (MAPLE_W - 72));
      const sy =
        (((236 - ((t * spd + i * 31) % 256)) + 256) % 256) - 10;
      const sz = i % 3 === 0 ? 1.0 : 0.72;
      const lw = Math.round(8 * sz);
      const lh = Math.round(10 * sz);
      drawLayeredGlow(ctx, sx + lw / 2, sy + lh / 2, 14 * sz, 14 * sz, 251, 146, 60, 0.22, 2);
      rect(ctx, sx, sy, lw, lh, '#dc2626');
      rect(ctx, sx + 2, sy + 2, Math.max(2, lw - 4), Math.max(3, lh - 4), '#fef08a');
    }
  }

  // Sacred Flagstone Summit Floor with Crimson Ritual Carpet
  drawStoneFlagstones(ctx, 0, 258, MAPLE_W, 60, '#443f54', 32, 15);
  rect(ctx, 168, 266, 304, 34, '#7f1d1d');
  rect(ctx, 174, 270, 292, 26, '#991b1b');
  rect(ctx, 178, 272, 284, 2, '#eab308');
  rect(ctx, 178, 292, 284, 2, '#eab308');

  drawDriftingMapleLeaves(ctx, t, lit ? 24 : 12, lit ? 1.25 : 0.85);
}

// ============================================================================
// Interconnected Autumn Shrine Gateways
// ============================================================================

function drawScenePortals(ctx: CanvasRenderingContext2D, state: MapleRenderState) {
  const t = state.time;
  for (const door of state.doors) {
    const isLeft = door.side === 'left';
    const dx = isLeft ? 8 : MAPLE_W - 44;
    const dy = 148;
    const dw = 36;
    const dh = 112;

    // Vermilion & dark cedar wooden shrine archway portal
    bevelRect(ctx, dx - 3, dy - 6, dw + 6, dh + 6, door.locked ? '#334155' : '#991b1b', '#14080a');
    bevelRect(ctx, dx, dy, dw, dh, door.locked ? '#1e293b' : '#2b1218', '#0d060a');
    rect(ctx, dx - 5, dy - 9, dw + 10, 5, '#1e1b26');
    // Hanging mini lantern inside archway
    if (!door.locked) {
      drawRedLantern(ctx, dx + Math.floor(dw / 2), dy + 18, t, {
        scale: 0.72,
        cordLen: 8,
        swayAmp: 1.4,
      });
    } else {
      // Soft mist barrier lock emblem
      rect(ctx, dx + 13, dy + 44, 10, 12, '#64748b');
      rect(ctx, dx + 15, dy + 38, 6, 6, '#94a3b8');
    }

    const pulse = 0.72 + 0.28 * Math.sin(t * 3.6 + (isLeft ? 0 : 1.7));
    if (door.highlight && !door.locked) {
      drawLayeredGlow(ctx, dx + dw / 2, dy + 46, 26, 44, 251, 191, 36, 0.3 * pulse, 3);
    }

    const arrow = door.locked
      ? `🔒 ${door.label}`
      : isLeft
        ? `← ${door.label}`
        : `${door.label} →`;
    ctx.save();
    ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
    const tw = Math.ceil(ctx.measureText(arrow).width);
    const pw = Math.max(58, Math.min(126, tw + 12));
    const ph = 15;
    const px0 = isLeft ? 8 : MAPLE_W - pw - 8;
    const py0 = dy - 28;
    drawSteppedPill(
      ctx,
      px0,
      py0,
      pw,
      ph,
      'rgba(22, 12, 24, 0.90)',
      door.locked ? '#64748b' : door.highlight ? '#fde047' : '#ef4444',
      door.locked
        ? 'rgba(148, 163, 184, 0.35)'
        : door.highlight
          ? 'rgba(254, 240, 138, 0.75)'
          : 'rgba(252, 165, 165, 0.55)'
    );
    ctx.fillStyle = door.locked ? '#94a3b8' : door.highlight ? '#fef08a' : '#ffe4e6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(arrow, px0 + Math.floor(pw / 2), py0 + 8);
    ctx.restore();
  }
}

// ============================================================================
// 5 Bespoke Koi-Density Furry Folklore Sprites (Strict Biological Consistency!)
// ============================================================================

function drawFolkloreEmoteBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  emote: StoryEmoteId,
  time: number
) {
  const bob = Math.sin(time * 6.2) * 2;
  const bx = Math.round(cx);
  const by = Math.round(cy + bob);

  roundedPixelRect(ctx, bx - 11, by - 10, 22, 17, '#fffdf7', OUTLINE, '#ffffff', '#f1e7d5');
  rect(ctx, bx - 2, by + 7, 4, 3, OUTLINE);
  rect(ctx, bx - 1, by + 7, 2, 2, '#fffdf7');

  if (emote === 'music') {
    const m1 = Math.sin(time * 8) * 1.8;
    const m2 = Math.cos(time * 8) * 1.8;
    rect(ctx, bx - 5, by - 5 + m1, 2, 7, '#0f766e');
    rect(ctx, bx - 7, by + m1, 4, 3, '#0f766e');
    rect(ctx, bx + 3, by - 6 + m2, 2, 7, '#dc2626');
    rect(ctx, bx + 1, by - 1 + m2, 4, 3, '#dc2626');
    rect(ctx, bx - 4, by - 5 + m1, 8, 2, '#0f766e');
  } else if (emote === 'idea') {
    roundedPixelRect(ctx, bx - 4, by - 6, 8, 7, '#fde047', '#b45309', '#ffffff');
    rect(ctx, bx - 2, by + 2, 4, 2, '#64748b');
  } else {
    // sparkle default
    const rot = Math.floor(time * 6) % 2;
    const drawStar = (sx: number, sy: number, r: number, col: string) => {
      rect(ctx, sx - r, sy, r * 2 + 1, 1, col);
      rect(ctx, sx, sy - r, 1, r * 2 + 1, col);
    };
    drawStar(bx - 3, by - 2, 3 + rot, '#f59e0b');
    drawStar(bx + 4, by - 4, 2, '#ef4444');
    drawStar(bx + 4, by + 2, 2, '#fbbf24');
  }
}

function drawFolkloreActorBody(
  ctx: CanvasRenderingContext2D,
  actor: MapleRenderActor,
  time: number
) {
  const seed = hashSeed(actor.id);
  const dir: -1 | 1 = actor.facing === 'right' ? 1 : -1;
  const tdir: -1 | 1 = (-dir) as -1 | 1;
  const isWalking = actor.walking || Math.abs(actor.vx ?? 0) > 10;
  const walkCycle = isWalking ? Math.sin(time * 11 + seed) : 0;
  const bob = isWalking
    ? Math.abs(Math.sin(time * 11 + seed)) * 3
    : Math.sin(time * 2.8 + seed) * 0.9;
  const totalLift = actor.hopOffset + bob;
  const sy = actor.squashY ?? 1;
  const sx = 1 / Math.sqrt(clamp(sy, 0.78, 1.22));
  const x = Math.round(actor.x);
  const y = Math.round(actor.y);

  // 1. Ground contact shadow
  const shadowScale = clamp(1 - totalLift * 0.015, 0.7, 1.05);
  ctx.fillStyle = 'rgba(15, 8, 22, 0.44)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 15 * shadowScale, 4.8 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Active Speaker Warm Red-Gold Ground Aura
  if (actor.isSpeaking) {
    const pulse = 0.88 + 0.12 * Math.sin(time * 5.2);
    drawLayeredGlow(ctx, x, y + 2, 24 * pulse, 8.2 * pulse, 251, 191, 36, 0.4, 3);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 18 * pulse, 5.8 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(x, Math.round(y - totalLift));
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

  const legL = Math.round(walkCycle * 3.5);
  const legR = -legL;
  const waveLift = actor.pose === 'wave' ? -7 + Math.sin(time * 10) * 2.5 : 0;
  const blink = Math.sin(time * 1.4 + seed * 3.1) > 0.965;

  // ======================== SPECIES 1: 赤狐巫女「绯樱」 ========================
  if (actor.species === 'red_fox_miko') {
    // Lush vermilion-orange fox tail with white fluffy tip
    const tw = Math.round(Math.sin(time * 4.2 + seed) * 2.2);
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.ellipse(tdir * 12, -14 + tw, 11, 6.6, tdir * -0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.ellipse(tdir * 12, -14 + tw, 9.6, 5.3, tdir * -0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(tdir * 17.5, -18 + tw, 4.8, 3.2, tdir * -0.42, 0, Math.PI * 2);
    ctx.fill();

    // Flowing auburn-red back hair
    roundedPixelRect(ctx, -11, -35, 22, 18, '#9a3412', OUTLINE, '#ea580c', '#7c2d12');

    // White tabi socks & red zori sandals
    roundedPixelRect(ctx, -7, -6 + legL, 5, 6, '#f8fafc', OUTLINE);
    roundedPixelRect(ctx, 2, -6 + legR, 5, 6, '#f8fafc', OUTLINE);
    rect(ctx, -7, -2 + legL, 5, 2, '#dc2626');
    rect(ctx, 2, -2 + legR, 5, 2, '#dc2626');

    // Traditional White Miko Kimono Top + Vermilion Hakama Skirt
    roundedPixelRect(ctx, -10, -17, 20, 13, '#b91c1c', OUTLINE, '#ef4444', '#7f1d1d');
    roundedPixelRect(ctx, -9, -26, 18, 11, '#fffbeb', OUTLINE, '#ffffff', '#e2e8f0');
    rect(ctx, -9, -17, 18, 3, '#fbbf24'); // gold obi band
    // Wide miko sleeves
    roundedPixelRect(ctx, -13, -24, 5, 11, '#fffbeb', OUTLINE);
    roundedPixelRect(ctx, 8, -24 + waveLift * 0.4, 5, 11, '#fffbeb', OUTLINE);

    // Gohei / Copper Bell Shrine Wand in front hand
    const wx = dir * 13;
    rect(ctx, wx - 1, -34 + waveLift, 2, 18, '#78350f');
    rect(ctx, wx - 4, -36 + waveLift, 8, 5, '#fef08a');
    rect(ctx, wx - 3, -31 + waveLift, 6, 4, '#f8fafc');

    // Sculpted Red Fox Head
    const hy = -44;
    // Tall pointed red fox ears with dark tips!
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(-10, hy + 4);
    ctx.lineTo(-12, hy - 10);
    ctx.lineTo(-2, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, hy + 4);
    ctx.lineTo(12, hy - 10);
    ctx.lineTo(2, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(-9, hy + 3);
    ctx.lineTo(-10.5, hy - 7);
    ctx.lineTo(-3, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(9, hy + 3);
    ctx.lineTo(10.5, hy - 7);
    ctx.lineTo(3, hy + 1);
    ctx.closePath();
    ctx.fill();
    // Dark fox ear tips + cream inner ear
    rect(ctx, -11, hy - 8, 3, 3, '#1e1b2e');
    rect(ctx, 8, hy - 8, 3, 3, '#1e1b2e');
    rect(ctx, -8, hy - 3, 3, 4, '#fef3c7');
    rect(ctx, 5, hy - 3, 3, 4, '#fef3c7');

    // Fox head & fluffy white cheek ruffs
    roundedPixelRect(ctx, -11, hy, 22, 20, '#ea580c', OUTLINE, '#fb923c', '#c2410c');
    rect(ctx, -11, hy + 12, 22, 8, '#fff7ed');
    rect(ctx, -5, hy + 10, 10, 4, '#fff7ed');
    // Maple-red ribbon hair ornament
    rect(ctx, -4, hy - 1, 8, 3, '#dc2626');
    rect(ctx, -1, hy - 2, 2, 4, '#fde047');

    // Warm golden fox eyes & cute fox nose
    if (blink) {
      rect(ctx, -6 + dir, hy + 9, 4, 1, OUTLINE);
      rect(ctx, 3 + dir, hy + 9, 4, 1, OUTLINE);
    } else {
      rect(ctx, -6 + dir, hy + 7, 4, 5, '#7c2d12');
      rect(ctx, -5 + dir, hy + 8, 2, 3, '#f59e0b');
      px(ctx, -5 + dir, hy + 8, '#ffffff');
      rect(ctx, 3 + dir, hy + 7, 4, 5, '#7c2d12');
      rect(ctx, 4 + dir, hy + 8, 2, 3, '#f59e0b');
      px(ctx, 4 + dir, hy + 8, '#ffffff');
    }
    rect(ctx, dir * 2 - 1, hy + 13, 2, 2, '#1e1b2e');
    px(ctx, -8 + dir, hy + 12, '#fb7185');
    px(ctx, 7 + dir, hy + 12, '#fb7185');
  }

  // ======================== SPECIES 2: 狸猫说书人「阿狸」 ========================
  else if (actor.species === 'tanuki_teller') {
    // Plump ringed tanuki tail!
    const tw = Math.round(Math.sin(time * 4.5 + seed) * 2);
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.ellipse(tdir * 12, -13 + tw, 10.5, 6.8, tdir * -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.ellipse(tdir * 12, -13 + tw, 9.2, 5.5, tdir * -0.35, 0, Math.PI * 2);
    ctx.fill();
    // Signature dark tanuki tail rings
    rect(ctx, tdir * 10 - 1, -16 + tw, 3, 6, '#291a12');
    rect(ctx, tdir * 15 - 1, -18 + tw, 3, 6, '#291a12');

    // Straw sandals
    roundedPixelRect(ctx, -7, -6 + legL, 5, 6, '#78350f', OUTLINE);
    roundedPixelRect(ctx, 2, -6 + legR, 5, 6, '#78350f', OUTLINE);

    // Cozy Storyteller Indigo Haori Coat + Amber Sash
    roundedPixelRect(ctx, -11, -26, 22, 21, '#1e3a5f', OUTLINE, '#3b82f6', '#172554');
    rect(ctx, -3, -25, 6, 19, '#fef3c7'); // inner kimono
    rect(ctx, -11, -14, 22, 4, '#d97706'); // warm amber sash
    roundedPixelRect(ctx, -14, -23, 5, 10, '#1e3a5f', OUTLINE);
    roundedPixelRect(ctx, 9, -23 + waveLift * 0.4, 5, 10, '#1e3a5f', OUTLINE);

    // Painted Storytelling Folding Fan (折扇)
    const fx = dir * 13;
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(fx, -18 + waveLift);
    ctx.lineTo(fx + dir * 9, -28 + waveLift);
    ctx.lineTo(fx - dir * 3, -30 + waveLift);
    ctx.closePath();
    ctx.fill();
    rect(ctx, fx + dir * 2, -26 + waveLift, 4, 3, '#dc2626'); // red sun/maple crest on fan

    // Sculpted Tanuki Head with Rounded Dark-Rimmed Ears + Dark Eye Mask + Maple Leaf on Head!
    const hy = -43;
    // Rounded tanuki ears
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(-8, hy, 5.5, 0, Math.PI * 2);
    ctx.arc(8, hy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.arc(-8, hy, 4.2, 0, Math.PI * 2);
    ctx.arc(8, hy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(-8, hy + 0.5, 2.2, 0, Math.PI * 2);
    ctx.arc(8, hy + 0.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Cute red maple leaf perched atop tanuki's head!
    rect(ctx, -4, hy - 5, 8, 4, '#dc2626');
    rect(ctx, -2, hy - 7, 4, 2, '#ef4444');
    rect(ctx, 0, hy - 2, 1, 3, '#78350f');

    // Chestnut brown tanuki face
    roundedPixelRect(ctx, -11, hy, 22, 19, '#b45309', OUTLINE, '#d97706', '#78350f');
    // Cream tanuki muzzle & cheeks
    rect(ctx, -6, hy + 11, 12, 8, '#fef3c7');
    // Unmistakable dark brown tanuki eye-mask bandit patches!
    roundedPixelRect(ctx, -9 + dir, hy + 6, 7, 6, '#2b1a12', '#2b1a12');
    roundedPixelRect(ctx, 2 + dir, hy + 6, 7, 6, '#2b1a12', '#2b1a12');

    if (blink) {
      rect(ctx, -7 + dir, hy + 9, 4, 1, '#fef3c7');
      rect(ctx, 4 + dir, hy + 9, 4, 1, '#fef3c7');
    } else {
      rect(ctx, -7 + dir, hy + 7, 3, 4, '#fbbf24');
      px(ctx, -6 + dir, hy + 8, '#ffffff');
      rect(ctx, 4 + dir, hy + 7, 3, 4, '#fbbf24');
      px(ctx, 5 + dir, hy + 8, '#ffffff');
    }
    rect(ctx, dir * 1 - 1, hy + 12, 3, 2, '#1e1b2e');
  }

  // ======================== SPECIES 3: 黑猫灯笼匠「墨影」 ========================
  else if (actor.species === 'black_cat_artisan') {
    // Sleek sinuous S-curved jet-black cat tail
    const tw = Math.sin(time * 3.8 + seed) * 2.6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(tdir * 7, -13);
    ctx.quadraticCurveTo(tdir * 16, -12 + tw * 0.5, tdir * 18, -24 + tw);
    ctx.stroke();
    ctx.strokeStyle = '#232038';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(tdir * 7, -13);
    ctx.quadraticCurveTo(tdir * 16, -12 + tw * 0.5, tdir * 18, -24 + tw);
    ctx.stroke();

    // Dark artisan footwear
    roundedPixelRect(ctx, -7, -6 + legL, 5, 6, '#1e293b', OUTLINE);
    roundedPixelRect(ctx, 2, -6 + legR, 5, 6, '#1e293b', OUTLINE);

    // Charcoal Craftsman Happi Coat + Crimson Sash
    roundedPixelRect(ctx, -10, -26, 20, 21, '#1e293b', OUTLINE, '#475569', '#0f172a');
    rect(ctx, -10, -14, 20, 4, '#dc2626'); // vermilion craftsman obi
    rect(ctx, -2, -25, 4, 11, '#f8fafc');
    roundedPixelRect(ctx, -13, -24, 5, 10, '#1e293b', OUTLINE);
    roundedPixelRect(ctx, 8, -24 + waveLift * 0.4, 5, 10, '#1e293b', OUTLINE);

    // Mini glowing red lantern held by craftsman
    drawRedLantern(ctx, dir * 14, -22 + waveLift, time, { scale: 0.62, cordLen: 4, swayAmp: 1 });

    // Sculpted Sleek Black Cat Head
    const hy = -44;
    // Sharp triangular black cat ears
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(-10, hy + 4);
    ctx.lineTo(-10, hy - 9);
    ctx.lineTo(-2, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, hy + 4);
    ctx.lineTo(10, hy - 9);
    ctx.lineTo(2, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#232038';
    ctx.beginPath();
    ctx.moveTo(-9, hy + 3);
    ctx.lineTo(-9, hy - 7);
    ctx.lineTo(-3, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(9, hy + 3);
    ctx.lineTo(9, hy - 7);
    ctx.lineTo(3, hy + 1);
    ctx.closePath();
    ctx.fill();
    rect(ctx, -8, hy - 3, 2, 4, '#6366f1');
    rect(ctx, 6, hy - 3, 2, 4, '#6366f1');

    // Obsidian black feline face with indigo rim sheen
    roundedPixelRect(ctx, -11, hy, 22, 20, '#1c1b29', OUTLINE, '#4338ca', '#0f0e1a');
    // Luminous golden-amber feline slit eyes!
    if (blink) {
      rect(ctx, -6 + dir, hy + 9, 4, 1, '#fbbf24');
      rect(ctx, 3 + dir, hy + 9, 4, 1, '#fbbf24');
    } else {
      rect(ctx, -7 + dir, hy + 7, 5, 5, '#f59e0b');
      rect(ctx, -5 + dir, hy + 7, 1, 5, '#120b1e'); // vertical feline pupil
      px(ctx, -6 + dir, hy + 8, '#fef9c3');
      rect(ctx, 3 + dir, hy + 7, 5, 5, '#f59e0b');
      rect(ctx, 5 + dir, hy + 7, 1, 5, '#120b1e');
      px(ctx, 4 + dir, hy + 8, '#fef9c3');
    }
    // Delicate nose & crisp whisker ticks
    px(ctx, dir * 1, hy + 13, '#fb7185');
    rect(ctx, -13, hy + 11, 3, 1, '#94a3b8');
    rect(ctx, 10, hy + 11, 3, 1, '#94a3b8');
  }

  // ======================== SPECIES 4: 白鹤笛师「清羽」 ========================
  else if (actor.species === 'white_crane_flutist') {
    // Graceful white crane tail-plume bustle & black-tipped folded wings (100% Avian!)
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.ellipse(tdir * 10, -14, 9, 6, tdir * -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(tdir * 10, -14, 7.6, 4.8, tdir * -0.25, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, tdir * 13 - 2, -14, 5, 4, '#1e293b'); // black crane secondary plumes

    // Slender crane legs
    rect(ctx, -5, -7 + legL, 3, 7, '#334155');
    rect(ctx, 2, -7 + legR, 3, 7, '#334155');

    // Moon-Celadon Scholar Flutist Robe + Folded White Crane Wings
    roundedPixelRect(ctx, -9, -27, 18, 22, '#0f766e', OUTLINE, '#2dd4bf', '#115e59');
    rect(ctx, -4, -26, 8, 20, '#f0fdfa');
    rect(ctx, -9, -15, 18, 3, '#fbbf24');
    // Folded snow-white avian wing sleeves with black primary tips!
    roundedPixelRect(ctx, -13, -24, 5, 13, '#f8fafc', OUTLINE, '#ffffff', '#1e293b');
    roundedPixelRect(ctx, 8, -24 + waveLift * 0.35, 5, 13, '#f8fafc', OUTLINE, '#ffffff', '#1e293b');

    // Horizontal Emerald Bamboo Flute held gracefully across chest
    rect(ctx, -2 + dir * 2, -23 + waveLift * 0.5, 22 * dir, 3, '#10b981');
    rect(ctx, dir * 18, -20 + waveLift * 0.5, 2, 8, '#ef4444'); // crimson flute tassel

    // Pure Avian Red-Crowned White Crane Head (丹顶白鹤 — NO mammal ears!)
    const hy = -45;
    roundedPixelRect(ctx, -9, hy, 18, 19, '#f8fafc', OUTLINE, '#ffffff', '#cbd5e1');
    // Dark slate neck-throat feather band characteristic of red-crowned cranes
    rect(ctx, -6, hy + 15, 12, 4, '#1e293b');
    // Iconic Crimson Red-Crowned Crest (丹顶)!
    roundedPixelRect(ctx, -5, hy - 3, 10, 4, '#dc2626', OUTLINE, '#fb7185');
    // Slender Golden-Ivory Crane Beak pointing in facing direction!
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(dir * 8, hy + 9);
    ctx.lineTo(dir * 18, hy + 12);
    ctx.lineTo(dir * 8, hy + 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(dir * 8, hy + 10);
    ctx.lineTo(dir * 16, hy + 12);
    ctx.lineTo(dir * 8, hy + 14);
    ctx.closePath();
    ctx.fill();

    // Serene avian eyes
    if (blink) {
      rect(ctx, dir * 2 - 2, hy + 9, 4, 1, OUTLINE);
    } else {
      rect(ctx, -5 + dir * 2, hy + 7, 3, 4, '#1e293b');
      px(ctx, -4 + dir * 2, hy + 8, '#fef08a');
      rect(ctx, 2 + dir * 2, hy + 7, 3, 4, '#1e293b');
      px(ctx, 3 + dir * 2, hy + 8, '#fef08a');
    }
  }

  // ======================== SPECIES 5: 九尾长老「白璃」 ========================
  else {
    // MAGNIFICENT ANIMATED FAN OF NINE LUMINOUS WHITE-AND-CRIMSON FOX TAILS!
    for (let ti = 0; ti < 9; ti++) {
      const spread = -1.28 + (ti / 8) * 2.56;
      const sway = Math.sin(time * 2.4 + ti * 0.72) * 0.1;
      const ang = spread + sway;
      const dist = 16 + (ti % 2) * 4;
      const tx = Math.round(Math.sin(ang) * dist);
      const ty = Math.round(-22 - Math.cos(ang) * dist * 0.78);
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(ang * 0.7);
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.6, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ti % 2 === 0 ? '#ffffff' : '#f1f5f9';
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.6, 9.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Delicate crimson tip on each of the 9 tails!
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(0, -6.4, 2.4, 3.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Flowing silver-white elder hair
    roundedPixelRect(ctx, -12, -36, 24, 20, '#e2e8f0', OUTLINE, '#ffffff', '#cbd5e1');

    // Ceremonial Ivory-White & Vermilion-Gold Elder Shrine Robes
    roundedPixelRect(ctx, -11, -26, 22, 24, '#fffbeb', OUTLINE, '#ffffff', '#e2e8f0');
    rect(ctx, -11, -13, 22, 5, '#b91c1c');
    rect(ctx, -11, -12, 22, 2, '#fbbf24');
    // Vermilion brocade stole
    rect(ctx, -5, -25, 3, 18, '#dc2626');
    rect(ctx, 2, -25, 3, 18, '#dc2626');
    roundedPixelRect(ctx, -14, -24, 5, 13, '#fffbeb', OUTLINE);
    roundedPixelRect(ctx, 9, -24 + waveLift * 0.4, 5, 13, '#fffbeb', OUTLINE);

    // Sculpted Pure-White Nine-Tailed Fox Elder Head
    const hy = -45;
    // Tall pure-white fox ears with vermilion tips
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(-10, hy + 4);
    ctx.lineTo(-12, hy - 11);
    ctx.lineTo(-2, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, hy + 4);
    ctx.lineTo(12, hy - 11);
    ctx.lineTo(2, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-9, hy + 3);
    ctx.lineTo(-10.5, hy - 8);
    ctx.lineTo(-3, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(9, hy + 3);
    ctx.lineTo(10.5, hy - 8);
    ctx.lineTo(3, hy + 1);
    ctx.closePath();
    ctx.fill();
    rect(ctx, -11, hy - 9, 3, 3, '#ef4444');
    rect(ctx, 8, hy - 9, 3, 3, '#ef4444');
    rect(ctx, -8, hy - 3, 3, 4, '#fecdd3');
    rect(ctx, 5, hy - 3, 3, 4, '#fecdd3');

    // Golden Crescent Moon Hairpin above forehead!
    rect(ctx, -3, hy - 4, 6, 3, '#fde047');
    rect(ctx, -2, hy - 5, 4, 2, '#fffbeb');

    roundedPixelRect(ctx, -11, hy, 22, 20, '#ffffff', OUTLINE, '#ffffff', '#e2e8f0');
    // Vermilion shrine forehead mark
    rect(ctx, -1, hy + 3, 2, 3, '#dc2626');
    if (blink) {
      rect(ctx, -6 + dir, hy + 9, 4, 1, OUTLINE);
      rect(ctx, 3 + dir, hy + 9, 4, 1, OUTLINE);
    } else {
      rect(ctx, -6 + dir, hy + 7, 4, 5, '#991b1b');
      rect(ctx, -5 + dir, hy + 8, 2, 3, '#fbbf24');
      px(ctx, -5 + dir, hy + 8, '#ffffff');
      rect(ctx, 3 + dir, hy + 7, 4, 5, '#991b1b');
      rect(ctx, 4 + dir, hy + 8, 2, 3, '#fbbf24');
      px(ctx, 4 + dir, hy + 8, '#ffffff');
    }
    px(ctx, dir * 1, hy + 13, '#f43f5e');
  }

  ctx.restore();
}

function drawFolkloreActorOverlay(
  ctx: CanvasRenderingContext2D,
  actor: MapleRenderActor,
  time: number
) {
  const x = Math.round(actor.x);
  const y = Math.round(actor.y);
  const headTopY = y - Math.round(actor.hopOffset) - 66;

  if (actor.emote && actor.emote !== 'none') {
    drawFolkloreEmoteBubble(ctx, x, headTopY, actor.emote, time);
  }

  // Crisp stepped nameplate pill below feet
  const label = actor.name;
  ctx.save();
  ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
  const tw = Math.ceil(ctx.measureText(label).width);
  const pillW = Math.max(38, tw + (actor.isSpeaking ? 16 : 12));
  const pillH = 13;
  const pillX = Math.max(6, Math.min(MAPLE_W - pillW - 6, Math.round(x - pillW / 2)));
  const pillY = Math.round(y + 6);

  drawSteppedPill(
    ctx,
    pillX,
    pillY,
    pillW,
    pillH,
    actor.isSpeaking ? 'rgba(42, 14, 24, 0.94)' : 'rgba(18, 10, 22, 0.86)',
    actor.isSpeaking ? '#fde047' : '#b91c1c',
    actor.isSpeaking ? 'rgba(254, 240, 138, 0.75)' : 'rgba(252, 165, 165, 0.4)'
  );
  if (actor.isSpeaking) {
    const pip = Math.sin(time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
    rect(ctx, pillX + 3, pillY + 6, 2, 2, pip);
    rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, pip);
  }
  ctx.fillStyle = actor.isSpeaking ? '#fef08a' : '#ffe4e6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, pillX + Math.floor(pillW / 2), pillY + 7);
  ctx.restore();
}

// ============================================================================
// Walk Target Beacon, Glowing Rule Hotspots, Player Nameplate & Atmosphere
// ============================================================================

function drawWalkTargetBeacon(ctx: CanvasRenderingContext2D, targetX: number, time: number) {
  const pulse = (time * 1.8) % 1;
  const rx = Math.round(7 + pulse * 14);
  const ry = Math.round(3 + pulse * 5);
  const alpha = (1 - pulse) * 0.72;
  ctx.save();
  ctx.strokeStyle = `rgba(252, 165, 165, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(Math.round(targetX), MAPLE_FLOOR_Y + 1, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  rect(ctx, Math.round(targetX) - 2, MAPLE_FLOOR_Y, 4, 2, '#fef08a');
  ctx.restore();
}

function drawHotspotsAndBeacons(ctx: CanvasRenderingContext2D, state: MapleRenderState) {
  if (!state.hotspots.length) return;
  const t = state.time;

  ctx.save();
  for (const hs of state.hotspots) {
    const isNearby = state.nearbyHotspotId === hs.id;
    const isHovered = state.hoveredHotspotId === hs.id;
    const active = isNearby || isHovered;
    const cx = Math.round(hs.x + hs.w / 2);
    const pulse = 0.65 + 0.35 * Math.sin(t * 4.4 + hs.x * 0.05);
    const bob = Math.round(Math.sin(t * 4.2 + hs.x * 0.07) * 2.5);
    const isFolk = hs.kind === 'folk';

    if (!hs.completed) {
      ctx.fillStyle = isFolk
        ? active
          ? 'rgba(251, 146, 60, 0.16)'
          : 'rgba(251, 146, 60, 0.06)'
        : active
          ? 'rgba(239, 68, 68, 0.18)'
          : 'rgba(239, 68, 68, 0.07)';
      ctx.fillRect(hs.x, hs.y, hs.w, hs.h);

      const x1 = hs.x - (active ? 3 : 1);
      const y1 = hs.y - (active ? 3 : 1);
      const x2 = hs.x + hs.w + (active ? 3 : 1);
      const y2 = hs.y + hs.h + (active ? 3 : 1);
      const arm = active ? 8 : 5;
      ctx.fillStyle = isFolk
        ? active
          ? '#fed7aa'
          : `rgba(251, 146, 60, ${(0.7 * pulse).toFixed(2)})`
        : active
          ? '#fef08a'
          : `rgba(239, 68, 68, ${(0.78 * pulse).toFixed(2)})`;
      ctx.fillRect(x1, y1, arm, 2);
      ctx.fillRect(x1, y1, 2, arm);
      ctx.fillRect(x2 - arm, y1, arm, 2);
      ctx.fillRect(x2 - 2, y1, 2, arm);
      ctx.fillRect(x1, y2 - 2, arm, 2);
      ctx.fillRect(x1, y2 - arm, 2, arm);
      ctx.fillRect(x2 - arm, y2 - 2, arm, 2);
      ctx.fillRect(x2 - 2, y2 - arm, 2, arm);

      const beaconY = Math.max(66, Math.round(hs.y - 8)) + bob;
      drawLayeredGlow(
        ctx,
        cx,
        beaconY,
        active ? 18 : 13,
        active ? 14 : 10,
        isFolk ? 251 : 239,
        isFolk ? 146 : 68,
        isFolk ? 60 : 68,
        active ? 0.44 : 0.25 * pulse,
        3
      );
      // Glowing mini lantern diamond beacon
      rect(ctx, cx - 1, beaconY - 5, 3, 11, OUTLINE);
      rect(ctx, cx - 3, beaconY - 3, 7, 7, OUTLINE);
      rect(ctx, cx - 5, beaconY - 1, 11, 3, OUTLINE);
      rect(ctx, cx, beaconY - 4, 1, 9, isFolk ? '#ea580c' : '#dc2626');
      rect(ctx, cx - 2, beaconY - 2, 5, 5, isFolk ? '#fb923c' : '#ef4444');
      rect(ctx, cx - 4, beaconY, 9, 1, isFolk ? '#ea580c' : '#dc2626');
      rect(ctx, cx - 1, beaconY - 2, 2, 2, '#fef08a');

      const labelText = `${hs.emoji} ${hs.label}`;
      ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(labelText).width);
      const pw = Math.max(54, Math.min(176, tw + 14));
      const ph = 16;
      const pillX = Math.max(8, Math.min(MAPLE_W - pw - 8, Math.round(cx - pw / 2)));
      const pillY = Math.max(44, beaconY - 23);
      drawSteppedPill(
        ctx,
        pillX,
        pillY,
        pw,
        ph,
        active ? 'rgba(42, 14, 24, 0.95)' : 'rgba(20, 10, 22, 0.88)',
        isFolk ? (active ? '#fdba74' : '#ea580c') : active ? '#fde047' : '#ef4444',
        isFolk ? 'rgba(254, 215, 170, 0.65)' : 'rgba(254, 240, 138, 0.7)'
      );
      ctx.fillStyle = isFolk ? '#ffedd5' : '#fef9c3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, pillX + Math.floor(pw / 2), pillY + 8);
    } else {
      // Completed rule / character encounter: calm jade-gold checkmark badge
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
        const pw = Math.max(54, Math.min(176, tw + 14));
        const ph = 16;
        const pillX = Math.max(8, Math.min(MAPLE_W - pw - 8, Math.round(cx - pw / 2)));
        const pillY = Math.max(44, by - 20);
        drawSteppedPill(
          ctx,
          pillX,
          pillY,
          pw,
          ph,
          'rgba(8, 32, 26, 0.92)',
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

function drawPlayerNameplate(ctx: CanvasRenderingContext2D, state: MapleRenderState) {
  if (!state.playerName) return;
  const label = state.playerName;
  const speaking = state.playerSpeaking;
  const cx = Math.round(state.playerX);

  ctx.save();
  ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
  const tw = Math.ceil(ctx.measureText(label).width);
  const pillW = Math.max(38, tw + (speaking ? 16 : 12));
  const pillH = 13;
  const pillX = Math.max(6, Math.min(MAPLE_W - pillW - 6, Math.round(cx - pillW / 2)));
  const pillY = MAPLE_FLOOR_Y + 6;

  drawSteppedPill(
    ctx,
    pillX,
    pillY,
    pillW,
    pillH,
    speaking ? 'rgba(42, 14, 24, 0.94)' : 'rgba(18, 10, 22, 0.86)',
    speaking ? '#fde047' : '#f97316',
    speaking ? 'rgba(254, 240, 138, 0.78)' : 'rgba(253, 186, 116, 0.5)'
  );
  if (speaking) {
    const pip = Math.sin(state.time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
    rect(ctx, pillX + 3, pillY + 6, 2, 2, pip);
    rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, pip);
  }
  ctx.fillStyle = speaking ? '#fef08a' : '#ffedd5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, pillX + Math.floor(pillW / 2), pillY + 7);
  ctx.restore();
}

function drawMapleAtmosphere(ctx: CanvasRenderingContext2D, state: MapleRenderState) {
  const t = state.time;
  const parade = clamp01(state.paradeProgress);

  // Subtle autumn lantern night shading mask (always cozy and legible, zero blur!)
  let darkAlpha =
    state.sceneId === 'bamboo_fox_shrine'
      ? 0.24
      : state.sceneId === 'umbrella_workshop'
        ? 0.16
        : state.sceneId === 'torii_steps'
          ? 0.18
          : 0.13;
  if (state.stageCue === 'moon_parade' || state.mainLanternLit) {
    darkAlpha *= 0.25;
  }
  darkAlpha *= 1 - parade * 0.85;

  const maskCanvas = getMapleMaskCanvas();
  if (maskCanvas && darkAlpha > 0.03) {
    const mCtx = maskCanvas.getContext('2d');
    if (mCtx) {
      mCtx.clearRect(0, 0, MAPLE_W, MAPLE_H);
      mCtx.globalCompositeOperation = 'source-over';
      mCtx.fillStyle = `rgba(14, 8, 22, ${darkAlpha.toFixed(3)})`;
      mCtx.fillRect(0, 0, MAPLE_W, MAPLE_H);

      mCtx.globalCompositeOperation = 'destination-out';
      // Warm visibility lantern halo around player & folklore cast
      const py = MAPLE_FLOOR_Y - 26 - state.playerHopY;
      drawLayeredGlow(mCtx, state.playerX, py, 94, 78, 0, 0, 0, 0.92, 4);
      for (const actor of state.actors) {
        drawLayeredGlow(
          mCtx,
          actor.x,
          actor.y - 26,
          actor.isSpeaking ? 72 : 52,
          actor.isSpeaking ? 60 : 46,
          0,
          0,
          0,
          actor.isSpeaking ? 0.88 : 0.65,
          3
        );
      }
      // Scene focal light pools
      if (state.sceneId === 'torii_steps') {
        drawLayeredGlow(mCtx, 296, 174, 118, 86, 0, 0, 0, 0.85, 3);
      } else if (state.sceneId === 'bamboo_fox_shrine') {
        drawLayeredGlow(mCtx, 282, 186, 108, 84, 0, 0, 0, 0.86, 3);
      } else if (state.sceneId === 'moonlit_altar') {
        drawLayeredGlow(mCtx, 320, 152, 150, 116, 0, 0, 0, 0.92, 4);
      }

      mCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(maskCanvas, 0, 0);
    }
  }

  // Expressive Stage Cues (zero canvas blur!)
  if (state.stageCue === 'chime_rings') {
    for (let r = 0; r < 3; r++) {
      const ring = (t * 1.15 + r * 0.33) % 1;
      ctx.strokeStyle = `rgba(253, 224, 71, ${((1 - ring) * 0.52).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(296, 164, 14 + ring * 68, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (state.stageCue === 'flute_melody') {
    for (let i = 0; i < 10; i++) {
      const fx = 140 + ((i * 44 + t * 34) % 360);
      const fy = 142 + Math.sin(t * 3.1 + i * 0.9) * 26;
      ctx.fillStyle = 'rgba(110, 231, 183, 0.58)';
      ctx.fillRect(Math.round(fx), Math.round(fy), 6, 2);
      ctx.fillRect(Math.round(fx + 3), Math.round(fy - 2), 2, 6);
    }
  } else if (state.stageCue === 'mist_umbrella') {
    for (let i = 0; i < 10; i++) {
      const mx = ((i * 78 + t * 28) % (MAPLE_W + 80)) - 40;
      const my = 128 + (i % 4) * 36;
      ctx.fillStyle = 'rgba(255, 228, 230, 0.16)';
      ctx.fillRect(Math.round(mx), my, 52, 6);
    }
  }

  // Grand Golden Moonlight & Lantern Parade Celebration Beams
  const glowIntensity = Math.max(
    parade,
    state.stageCue === 'moon_parade' ? 0.68 : state.mainLanternLit ? 0.36 : 0
  );
  if (glowIntensity > 0.02) {
    for (let ray = 0; ray < 5; ray++) {
      const shimmer = 0.82 + 0.18 * Math.sin(t * 2.2 + ray * 1.4);
      const rx = 92 + ray * 116;
      ctx.fillStyle = `rgba(255, 224, 146, ${(glowIntensity * 0.17 * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 60, 0);
      ctx.lineTo(rx - 26, 316);
      ctx.lineTo(rx - 94, 316);
      ctx.closePath();
      ctx.fill();
    }
    // Floating warm crimson-gold lantern sparks
    for (let m = 0; m < 24; m++) {
      const mx = ((m * 47 + t * (9 + (m % 3) * 3)) % (MAPLE_W - 40)) + 20;
      const my = (((m * 31 - t * 10) % 240) + 240) % 240 + 36;
      const tw = 0.45 + 0.55 * Math.sin(t * 3.8 + m * 2.1);
      ctx.fillStyle =
        m % 2 === 0
          ? `rgba(254, 240, 138, ${(glowIntensity * 0.88 * tw).toFixed(2)})`
          : `rgba(251, 113, 133, ${(glowIntensity * 0.82 * tw).toFixed(2)})`;
      ctx.fillRect(Math.round(mx), Math.round(my), m % 4 === 0 ? 2 : 1, m % 4 === 0 ? 2 : 1);
    }
  }
}

function drawForegroundSill(ctx: CanvasRenderingContext2D) {
  rect(ctx, 0, 318, MAPLE_W, 42, '#0e0812');
  rect(ctx, 0, 318, MAPLE_W, 3, '#4c1d24');
  rect(ctx, 0, 321, MAPLE_W, 1, '#991b1b');
}

// ============================================================================
// Main Exported Renderer Entrypoint (640x360 Logical, Scaled 2x -> 1280x720)
// ============================================================================

export function renderMapleParadeScene(
  ctx: CanvasRenderingContext2D,
  state: MapleRenderState
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Hand-crafted Koi-Density autumn folklore scene backdrop
  switch (state.sceneId) {
    case 'torii_steps':
      drawToriiStepsScene(ctx, state);
      break;
    case 'maple_teahouse':
      drawMapleTeahouseScene(ctx, state);
      break;
    case 'umbrella_workshop':
      drawUmbrellaWorkshopScene(ctx, state);
      break;
    case 'bamboo_fox_shrine':
      drawBambooFoxShrineScene(ctx, state);
      break;
    case 'moonlit_altar':
      drawMoonlitAltarScene(ctx, state);
      break;
  }

  // 2. Interconnected Scene Gateways
  drawScenePortals(ctx, state);

  // 3. Click-to-walk target floor ripple
  if (state.walkTargetX !== null) {
    drawWalkTargetBeacon(ctx, state.walkTargetX, state.time);
  }

  // 4. Folklore Rule & Cast Beacons (automatically empty during cutscenes!)
  drawHotspotsAndBeacons(ctx, state);

  // 5. Y-Sorted Folklore Cast + Player Layer (Player rendered at 1.52x matching Koi-Density cast height!)
  const timeMs = Math.max(0, state.time * 1000);
  type DepthEnt =
    | { kind: 'actor'; y: number; order: number; actor: MapleRenderActor }
    | { kind: 'player'; y: number; order: number };

  const entities: DepthEnt[] = state.actors.map((actor, idx) => ({
    kind: 'actor',
    y: actor.y,
    order: idx,
    actor,
  }));
  entities.push({ kind: 'player', y: MAPLE_FLOOR_Y, order: 10000 });
  entities.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.order - b.order));

  for (const ent of entities) {
    if (ent.kind === 'actor') {
      drawFolkloreActorBody(ctx, ent.actor, state.time);
    } else {
      if (state.playerSpeaking) {
        const pulse = 0.88 + 0.12 * Math.sin(state.time * 5.2);
        drawLayeredGlow(
          ctx,
          state.playerX,
          MAPLE_FLOOR_Y + 1,
          23 * pulse,
          7.5 * pulse,
          251,
          191,
          36,
          0.38,
          3
        );
        ctx.save();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(
          Math.round(state.playerX),
          MAPLE_FLOOR_Y + 1,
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
      ctx.translate(Math.round(state.playerX), Math.round(MAPLE_FLOOR_Y - state.playerHopY));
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

      // Player's warm glowing Red Festival Paper Lantern (红灯笼)!
      const dir = state.facing === 'right' ? 1 : -1;
      const lx = Math.round(state.playerX + dir * Math.round(10 * playerScale));
      const ly = Math.round(MAPLE_FLOOR_Y - state.playerHopY - Math.round(23 * playerScale));
      drawRedLantern(ctx, lx, ly, state.time, {
        scale: 0.68,
        cordLen: 5,
        swayAmp: state.walking ? 2.6 : 1.0,
        glow: true,
      });

      // Crimson Wagasa umbrella held over player once Rule ④ is collected in misty scenes!
      if (
        state.hasRedUmbrella &&
        (state.sceneId === 'umbrella_workshop' ||
          state.sceneId === 'bamboo_fox_shrine' ||
          state.stageCue === 'mist_umbrella')
      ) {
        drawWagasaUmbrella(
          ctx,
          state.playerX - dir * 5,
          MAPLE_FLOOR_Y - state.playerHopY - 62,
          22,
          '#dc2626',
          '#fde047',
          state.walking ? Math.sin(state.time * 9) * 1.5 : 0
        );
      }
    }
  }

  // 6. Autumn Lantern Atmospheric Lighting & Stage Cues
  drawMapleAtmosphere(ctx, state);

  // 7. Foreground Architectural Sill
  drawForegroundSill(ctx);

  // 8. Top Unobstructed Emote Bubbles & Crisp Nameplates
  for (const actor of state.actors) {
    drawFolkloreActorOverlay(ctx, actor, state.time);
  }
  drawPlayerNameplate(ctx, state);

  ctx.restore();
}
