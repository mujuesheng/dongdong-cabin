/**
 * 《星潮幽灵船 · 珍珠罗盘航海录》 Crisp 640x360 Pixel Canvas Renderer
 * Strictly zero canvas blur filters — all cyan starlight sails, swaying brass
 * gimbal lanterns, rotating astrolabes, bioluminescent barnacles, underwater
 * glass-hull coral reefs, and golden sunrise rays are composed with crisp
 * integer pixel art, stepped bevels, layered translucent shapes, and offscreen
 * moonlight masks.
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
import { drawKoiActorOverlay } from './storyTheaterActors';
import type { StoryActorPose, StoryEmoteId, StoryRenderActor } from './storyTheaterTypes';
import type {
  GhostShipActorSpecies,
  GhostShipDeckId,
  GhostShipStageCue,
} from './ghostShipScript';

export const SHIP_W = 640;
export const SHIP_H = 360;
export const SHIP_FLOOR_Y = 278;

const OUTLINE = '#0e0c1d';

export interface GhostShipRenderActor {
  id: string;
  name: string;
  title: string;
  species: GhostShipActorSpecies;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose: StoryActorPose;
  emote: StoryEmoteId;
  outfitColor?: string;
  walking: boolean;
  hopOffset: number;
  isSpeaking?: boolean;
  vx?: number;
  squashY?: number;
}

export interface GhostShipRenderHotspot {
  id: string;
  kind: 'clue' | 'crew';
  x: number;
  y: number;
  w: number;
  h: number;
  emoji: string;
  label: string;
  completed: boolean;
}

export interface GhostShipHatchIndicator {
  side: 'left' | 'right';
  label: string;
  highlight?: boolean;
  locked?: boolean;
}

export interface GhostShipRenderState {
  deckId: GhostShipDeckId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  character: CharacterConfig;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  actors: GhostShipRenderActor[];
  /** Empty during cutscenes so floating speech bubbles stay 100% unobstructed */
  hotspots: GhostShipRenderHotspot[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  hatches: GhostShipHatchIndicator[];
  vaultUnlocked: boolean;
  compassLit: boolean;
  stageCue: GhostShipStageCue;
  dawnProgress: number; // 0..1
}

// Cached offscreen moonlight mask canvas (640x360, zero per-frame allocation)
let cachedShipMask: HTMLCanvasElement | null = null;
function getShipMaskCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedShipMask) {
    cachedShipMask = document.createElement('canvas');
    cachedShipMask.width = SHIP_W;
    cachedShipMask.height = SHIP_H;
  }
  return cachedShipMask;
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
    { scale: 0.72, alpha: maxAlpha * 0.34 },
    { scale: 0.45, alpha: maxAlpha * 0.46 },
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

function outlinedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = OUTLINE,
  highlight?: string
) {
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

function drawOakDeckPlanks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  plankW = 46,
  plankH = 12
) {
  const seam = shadeHex(base, -0.38);
  const hi = shadeHex(base, 0.14);
  const sh = shadeHex(base, -0.15);
  rect(ctx, x, y, w, h, seam);
  let row = 0;
  for (let py = y; py < y + h; py += plankH) {
    const offset = (row % 2) * Math.floor(plankW / 2);
    for (let px0 = x - offset; px0 < x + w; px0 += plankW) {
      const bx = Math.max(x, px0 + 1);
      const bxEnd = Math.min(x + w, px0 + plankW - 1);
      const byEnd = Math.min(y + h, py + plankH - 1);
      const rw = bxEnd - bx;
      const rh = byEnd - (py + 1);
      if (rw <= 1 || rh <= 1) continue;
      const v = hash2d(px0 + 31, py * 7);
      const col = v > 0.66 ? hi : v < 0.28 ? sh : base;
      rect(ctx, bx, py + 1, rw, rh, col);
      rect(ctx, bx, py + 1, rw, 1, shadeHex(col, 0.12));
      // Brass deck nails
      if (rw > 10 && rh > 4) {
        px(ctx, bx + 2, py + 4, seam);
        px(ctx, bx + rw - 3, py + 4, seam);
      }
    }
    row += 1;
  }
}

function drawStarTideSky(
  ctx: CanvasRenderingContext2D,
  time: number,
  dawn: number,
  moonX: number,
  moonY: number,
  skyH = 200
) {
  const bands = 10;
  const bandH = Math.ceil(skyH / bands);
  for (let i = 0; i < bands; i++) {
    const f = i / (bands - 1);
    const nightCol: [number, number, number] = [
      lerpNum(6, 16, f),
      lerpNum(16, 36, f),
      lerpNum(38, 68, f),
    ];
    const dawnCol: [number, number, number] = [
      lerpNum(74, 254, f),
      lerpNum(92, 198, f),
      lerpNum(158, 138, f),
    ];
    ctx.fillStyle = lerpRgb(nightCol, dawnCol, dawn);
    ctx.fillRect(0, i * bandH, SHIP_W, bandH + 1);
  }

  // Twinkling nautical stars
  if (dawn < 0.85) {
    const starFade = 1 - dawn * 0.9;
    for (let i = 0; i < 42; i++) {
      const sx = Math.floor(hash2d(i * 17, 11) * (SHIP_W - 16)) + 8;
      const sy = Math.floor(hash2d(i * 23, 37) * (skyH - 40)) + 8;
      const tw = 0.4 + 0.6 * Math.sin(time * (2.1 + (i % 4) * 0.55) + i * 2.1);
      ctx.fillStyle = `rgba(186, 230, 253, ${(tw * 0.9 * starFade).toFixed(2)})`;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
  }

  // Luminous crescent/full sea moon
  const moonPulse = 0.92 + 0.08 * Math.sin(time * 1.7);
  drawLayeredGlow(
    ctx,
    moonX,
    moonY,
    46 * moonPulse,
    46 * moonPulse,
    125,
    211,
    252,
    0.26 * (1 - dawn * 0.45),
    4
  );
  ctx.fillStyle = dawn > 0.5 ? '#fef3c7' : '#e0f2fe';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = dawn > 0.5 ? '#fde68a' : '#bae6fd';
  ctx.fillRect(moonX - 6, moonY - 5, 5, 4);
  ctx.fillRect(moonX + 3, moonY + 2, 6, 4);
}

function drawBrassShipLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  tint: 'warm' | 'cyan' = 'warm'
) {
  const fl = 0.88 + 0.12 * Math.sin(time * 5.8 + x * 0.13);
  rect(ctx, x - 1, y - 8, 2, 8, '#785a2c');
  bevelRect(ctx, x - 6, y, 12, 14, '#b88d42', '#261808');
  rect(ctx, x - 4, y + 3, 8, 8, tint === 'cyan' ? '#67e8f9' : '#fef08a');
  rect(ctx, x - 2, y + 5, 4, 4, '#ffffff');
  if (tint === 'cyan') {
    drawLayeredGlow(ctx, x, y + 7, 34 * fl, 28 * fl, 34, 211, 238, 0.25 * fl, 4);
    drawLightCone(ctx, x, y + 14, 14, 78, 88, 103, 232, 249, 0.11 * fl);
  } else {
    drawLayeredGlow(ctx, x, y + 7, 36 * fl, 30 * fl, 251, 191, 36, 0.27 * fl, 4);
    drawLightCone(ctx, x, y + 14, 14, 82, 88, 253, 224, 128, 0.13 * fl);
  }
}

// ============================================================================
// 5 Bespoke Biologically Consistent Furry Nautical Crewmates
// ============================================================================

function drawGhostShipActorBody(
  ctx: CanvasRenderingContext2D,
  actor: GhostShipRenderActor,
  time: number
) {
  const seed = actor.id.length * 1.9 + actor.name.charCodeAt(0) * 0.04;
  const dir: -1 | 1 = actor.facing === 'right' ? 1 : -1;
  const vx = actor.vx ?? 0;
  const isWalking = actor.walking || Math.abs(vx) > 12;
  const walkCycle = isWalking ? Math.sin(time * 12 + seed) : 0;
  const walkBob = isWalking
    ? Math.abs(Math.sin(time * 12 + seed)) * 3.0
    : Math.sin(time * 2.6 + seed) * 0.9;
  const spiritFloat =
    actor.species === 'silver_seal_spirit' ? Math.sin(time * 2.4 + seed) * 2.4 + 2.5 : 0;
  const totalLift = actor.hopOffset + walkBob + spiritFloat;
  const sy = actor.squashY ?? 1;
  const sx = 1 / Math.sqrt(clamp(sy, 0.8, 1.25));
  const rx = Math.round(actor.x);
  const ry = Math.round(actor.y);
  const headY = -44;
  const eyeShift = dir * 2;
  const blink = (time + seed * 1.9) % 4.7 > 4.54;
  const talkingOpen = Boolean(actor.isSpeaking) && Math.floor(time * 10) % 2 === 0;

  // 1. Ground contact shadow
  const liftScale = clamp(1 - Math.max(0, totalLift) * 0.015, 0.68, 1.05);
  ctx.fillStyle =
    actor.species === 'silver_seal_spirit'
      ? 'rgba(56, 189, 248, 0.28)'
      : 'rgba(6, 10, 24, 0.45)';
  ctx.beginPath();
  ctx.ellipse(rx, ry + 2, 15 * liftScale, 4.6 * liftScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Speaking star-tide aura
  if (actor.isSpeaking) {
    const pulse = 0.88 + 0.12 * Math.sin(time * 5.2);
    drawLayeredGlow(ctx, rx, ry + 2, 23 * pulse, 8 * pulse, 34, 211, 238, 0.36, 3);
    ctx.strokeStyle = 'rgba(165, 243, 252, 0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(rx, ry + 2, 18 * pulse, 5.6 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(rx, Math.round(ry - totalLift));
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

  const tdir = -dir;
  const legL = Math.round(walkCycle * 3.5);
  const legR = -legL;
  const waveLift = actor.pose === 'wave' ? -10 : 0;

  // ---- SPECIES 1: 虎鲸船长「墨潮」 (Biologically Accurate Black-and-White Orca Captain) ----
  if (actor.species === 'orca_captain') {
    const black = '#0f172a';
    const blackHi = '#334155';
    const white = '#f8fafc';
    const coat = actor.outfitColor || '#172554';

    // Hydro-sleek black-and-white orca tail fluke swaying behind!
    const tw = Math.sin(time * 4.5 + seed) * 2.4;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(tdir * 8, -13);
    ctx.quadraticCurveTo(tdir * 16, -12 + tw * 0.5, tdir * 20, -17 + tw);
    ctx.stroke();
    ctx.strokeStyle = black;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(tdir * 8, -13);
    ctx.quadraticCurveTo(tdir * 16, -12 + tw * 0.5, tdir * 20, -17 + tw);
    ctx.stroke();
    outlinedRect(ctx, tdir * 20 - 3, -22 + Math.round(tw), 6, 11, black, OUTLINE, white);

    // Tall sea-captain boots
    outlinedRect(ctx, -7, -9 + Math.min(0, legL), 5, 9, '#090d16', OUTLINE, '#475569');
    outlinedRect(ctx, 2, -9 + Math.min(0, legR), 5, 9, '#090d16', OUTLINE, '#475569');

    // Navy double-breasted captain's coat with gold epaulets & brass buttons
    roundedPixelRect(ctx, -11, -25, 22, 17, coat, OUTLINE, '#2563eb', '#0b1433');
    rect(ctx, -4, -24, 8, 15, white); // crisp white orca belly / waistcoat front
    rect(ctx, -11, -25, 5, 3, '#fbbf24'); // left gold epaulet
    rect(ctx, 6, -25, 5, 3, '#fbbf24'); // right gold epaulet
    rect(ctx, -6, -19, 2, 2, '#fde047');
    rect(ctx, 4, -19, 2, 2, '#fde047');
    rect(ctx, -6, -14, 2, 2, '#fde047');
    rect(ctx, 4, -14, 2, 2, '#fde047');

    // Coat sleeves & sleek black orca pectoral-flipper hands
    outlinedRect(ctx, -15, -23 + Math.round(walkCycle * 2.4), 5, 12, coat, OUTLINE, '#3b82f6');
    rect(ctx, -15, -12 + Math.round(walkCycle * 2.4), 5, 3, black);
    outlinedRect(ctx, 10, -23 - Math.round(walkCycle * 2.4) + waveLift, 5, 12, coat, OUTLINE, '#3b82f6');
    rect(ctx, 10, -12 - Math.round(walkCycle * 2.4) + waveLift, 5, 3, black);

    // Subtle glossy black dorsal crest behind the tricorn hat (no mammal ears!)
    outlinedRect(ctx, tdir * 4 - 2, headY - 12, 5, 9, black, OUTLINE, blackHi);

    // Smooth glossy obsidian-black orca head (rounded whale melon, no ears!)
    roundedPixelRect(ctx, -13, headY + 1, 26, 21, black, OUTLINE, blackHi, '#020617');
    // Iconic crisp white orca chin, lower jaw & throat blaze!
    rect(ctx, -10, headY + 13, 20, 8, white);
    rect(ctx, -6, headY + 11, 12, 3, white);
    // Iconic unmistakable white oval post-ocular orca eye patches!
    rect(ctx, -12 + eyeShift, headY + 5, 6, 4, white);
    rect(ctx, 6 + eyeShift, headY + 5, 6, 4, white);
    // Warm steady amber-cyan captain eyes
    if (blink) {
      rect(ctx, -8 + eyeShift, headY + 10, 4, 1, white);
      rect(ctx, 4 + eyeShift, headY + 10, 4, 1, white);
    } else {
      rect(ctx, -8 + eyeShift, headY + 8, 4, 4, '#020617');
      rect(ctx, -7 + eyeShift, headY + 9, 2, 2, '#38bdf8');
      px(ctx, -7 + eyeShift, headY + 9, '#ffffff');
      rect(ctx, 4 + eyeShift, headY + 8, 4, 4, '#020617');
      rect(ctx, 5 + eyeShift, headY + 9, 2, 2, '#38bdf8');
      px(ctx, 5 + eyeShift, headY + 9, '#ffffff');
    }
    // Gentle confident smile on white lower jaw
    if (talkingOpen) {
      rect(ctx, -2 + eyeShift, headY + 16, 5, 2, '#e11d48');
    } else {
      rect(ctx, -3 + eyeShift, headY + 16, 7, 1, '#334155');
    }

    // Classic Navy & Gold Tricorn Captain Hat with Star-Pearl Crest!
    outlinedRect(ctx, -16, headY - 2, 32, 4, '#1e293b', OUTLINE, '#fbbf24');
    roundedPixelRect(ctx, -12, headY - 9, 24, 8, '#0f172a', OUTLINE, '#334155', '#020617');
    rect(ctx, -11, headY - 3, 22, 1, '#fbbf24'); // gold braid trim
    rect(ctx, -2, headY - 7, 4, 4, '#67e8f9'); // star-pearl hat emblem
    px(ctx, -1, headY - 6, '#ffffff');
  }

  // ---- SPECIES 2: 红狐大副「赤帆」 (Biologically Accurate Red Fox First Mate) ----
  else if (actor.species === 'red_fox_mate') {
    const fur = '#ea580c';
    const furHi = '#fb923c';
    const furDark = '#9a3412';
    const cream = '#fff7ed';
    const vest = actor.outfitColor || '#7f1d1d';

    // Lush bushy russet fox tail with iconic snow-white tip!
    const tw = Math.sin(time * 5.2 + seed) * 2.5;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(tdir * 7, -12);
    ctx.quadraticCurveTo(tdir * 16, -15 + tw * 0.5, tdir * 19, -22 + tw);
    ctx.stroke();
    ctx.strokeStyle = fur;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(tdir * 7, -12);
    ctx.quadraticCurveTo(tdir * 16, -15 + tw * 0.5, tdir * 19, -22 + tw);
    ctx.stroke();
    // Snow-white fluffy fox tail tip!
    outlinedRect(ctx, tdir * 19 - 3, -26 + Math.round(tw), 7, 6, cream, OUTLINE, '#ffffff');

    // Neat deck boots
    outlinedRect(ctx, -6, -9 + Math.min(0, legL), 4, 9, '#1c1917', OUTLINE);
    outlinedRect(ctx, 2, -9 + Math.min(0, legR), 4, 9, '#1c1917', OUTLINE);

    // Burgundy-navy first mate waistcoat & cream ruffled nautical cravat
    roundedPixelRect(ctx, -9, -24, 18, 16, vest, OUTLINE, '#dc2626', '#450a0a');
    rect(ctx, -3, -23, 6, 9, cream); // ruffled cravat
    rect(ctx, -9, -13, 18, 2, '#d97706'); // brass sash belt
    rect(ctx, -2, -13, 4, 3, '#fde047'); // belt buckle

    // Sleeves & dark fox paws
    outlinedRect(ctx, -13, -22 + Math.round(walkCycle * 2.4), 4, 11, '#1e293b', OUTLINE, '#475569');
    rect(ctx, -13, -12 + Math.round(walkCycle * 2.4), 4, 3, '#1c1917');
    outlinedRect(ctx, 9, -22 - Math.round(walkCycle * 2.4) + waveLift, 4, 11, '#1e293b', OUTLINE, '#475569');
    rect(ctx, 9, -12 - Math.round(walkCycle * 2.4) + waveLift, 4, 3, '#1c1917');

    // Tall pointed black-tipped red fox ears!
    outlinedRect(ctx, -12, headY - 9, 6, 11, fur, OUTLINE, furHi);
    rect(ctx, -12, headY - 9, 6, 3, '#1c1917'); // iconic black ear tip!
    rect(ctx, -10, headY - 5, 3, 5, cream);
    outlinedRect(ctx, 6, headY - 9, 6, 11, fur, OUTLINE, furHi);
    rect(ctx, 6, headY - 9, 6, 3, '#1c1917'); // iconic black ear tip!
    rect(ctx, 7, headY - 5, 3, 5, cream);

    // Sculpted russet fox head + fluffy white cheek ruffs
    roundedPixelRect(ctx, -12, headY + 1, 24, 20, fur, OUTLINE, furHi, furDark);
    rect(ctx, -14, headY + 11, 4, 7, cream);
    rect(ctx, 10, headY + 11, 4, 7, cream);
    rect(ctx, -10, headY + 12, 20, 9, cream);
    // Pointed muzzle highlight
    rect(ctx, -4 + eyeShift, headY + 11, 8, 6, '#ffffff');

    // Sharp emerald-amber fox eyes
    if (blink) {
      rect(ctx, -8 + eyeShift, headY + 9, 5, 1, OUTLINE);
      rect(ctx, 3 + eyeShift, headY + 9, 5, 1, OUTLINE);
    } else {
      rect(ctx, -8 + eyeShift, headY + 7, 5, 5, OUTLINE);
      rect(ctx, -7 + eyeShift, headY + 8, 3, 3, '#10b981');
      px(ctx, -7 + eyeShift, headY + 8, '#ffffff');
      rect(ctx, 3 + eyeShift, headY + 7, 5, 5, OUTLINE);
      rect(ctx, 4 + eyeShift, headY + 8, 3, 3, '#10b981');
      px(ctx, 4 + eyeShift, headY + 8, '#ffffff');
    }
    // Cute black fox nose & lively grin
    rect(ctx, -2 + eyeShift, headY + 13, 4, 2, '#0f172a');
    if (talkingOpen) {
      rect(ctx, -2 + eyeShift, headY + 16, 4, 2, '#f43f5e');
    } else {
      rect(ctx, -3 + eyeShift, headY + 16, 6, 1, '#7c2d12');
    }
    // Red nautical headscarf bandana across brow
    rect(ctx, -12, headY + 1, 24, 3, '#991b1b');
    rect(ctx, -11, headY + 2, 22, 1, '#fbbf24');
  }

  // ---- SPECIES 3: 雪鸮领航员「星羽」 (Biologically Accurate Snowy Owl Navigator) ----
  else if (actor.species === 'snowy_owl_navigator') {
    const plumage = '#f8fafc';
    const plumageShade = '#cbd5e1';
    const spot = '#64748b';
    const cloak = actor.outfitColor || '#1e3a8a';

    // Feathered snowy owl tail behind cloak
    outlinedRect(ctx, tdir * 7 - 2, -13, 7, 8, plumage, OUTLINE, plumageShade);
    px(ctx, tdir * 8, -10, spot);
    px(ctx, tdir * 10, -8, spot);

    // Taloned dark boots
    outlinedRect(ctx, -6, -9 + Math.min(0, legL), 4, 9, '#1e293b', OUTLINE);
    outlinedRect(ctx, 2, -9 + Math.min(0, legR), 4, 9, '#1e293b', OUTLINE);

    // Star-embroidered deep-indigo navigator cloak + brass astrolabe clasp
    roundedPixelRect(ctx, -10, -24, 20, 16, cloak, OUTLINE, '#3b82f6', '#0f172a');
    rect(ctx, -4, -22, 8, 12, plumage); // snowy feathered chest
    px(ctx, -2, -18, spot);
    px(ctx, 2, -15, spot);
    // Tiny golden stars embroidered on cloak
    px(ctx, -8, -19, '#fde047');
    px(ctx, 7, -16, '#fde047');
    px(ctx, -7, -13, '#7dd3fc');
    // Brass astrolabe clasp at collar
    outlinedRect(ctx, -2, -24, 5, 4, '#fbbf24', '#78350f', '#fef08a');

    // Feathered snowy-owl wing sleeves!
    outlinedRect(ctx, -14, -22 + Math.round(walkCycle * 2), 5, 13, plumage, OUTLINE, '#ffffff');
    px(ctx, -12, -17 + Math.round(walkCycle * 2), spot);
    px(ctx, -12, -13 + Math.round(walkCycle * 2), spot);
    outlinedRect(ctx, 9, -22 - Math.round(walkCycle * 2) + waveLift, 5, 13, plumage, OUTLINE, '#ffffff');
    px(ctx, 11, -17 - Math.round(walkCycle * 2) + waveLift, spot);

    // Smooth rounded earless Snowy Owl head (authentic snowy owl dome, subtle slate flecking!)
    roundedPixelRect(ctx, -12, headY + 1, 24, 21, plumage, OUTLINE, '#ffffff', plumageShade);
    // Subtle slate-grey snowy-owl crown flecks
    rect(ctx, -8, headY + 3, 2, 1, spot);
    rect(ctx, -2, headY + 2, 2, 1, spot);
    rect(ctx, 5, headY + 3, 2, 1, spot);
    // Facial disc framing
    rect(ctx, -10, headY + 6, 20, 12, '#ffffff');

    // Bright luminous golden-amber owl eyes (with brass navigator monocle on right eye!)
    if (blink) {
      rect(ctx, -9 + eyeShift, headY + 10, 5, 1, OUTLINE);
      rect(ctx, 3 + eyeShift, headY + 10, 5, 1, OUTLINE);
    } else {
      rect(ctx, -9 + eyeShift, headY + 7, 6, 6, OUTLINE);
      rect(ctx, -8 + eyeShift, headY + 8, 4, 4, '#f59e0b');
      rect(ctx, -7 + eyeShift, headY + 9, 2, 2, '#0f172a');
      px(ctx, -8 + eyeShift, headY + 8, '#fef9c3');

      rect(ctx, 3 + eyeShift, headY + 7, 6, 6, '#d97706'); // brass monocle rim
      rect(ctx, 4 + eyeShift, headY + 8, 4, 4, '#f59e0b');
      rect(ctx, 5 + eyeShift, headY + 9, 2, 2, '#0f172a');
      px(ctx, 4 + eyeShift, headY + 8, '#fef9c3');
    }
    // Crisp dark curved owl beak (moves slightly when speaking)
    outlinedRect(ctx, -2 + eyeShift, headY + 12, 4, talkingOpen ? 5 : 4, '#1e293b', OUTLINE, '#475569');
    if (talkingOpen) {
      rect(ctx, -1 + eyeShift, headY + 15, 2, 2, '#f59e0b');
    }
  }

  // ---- SPECIES 4: 棕熊水手长「铁锚」 (Biologically Accurate Brown Bear Bosun) ----
  else if (actor.species === 'brown_bear_bosun') {
    const fur = '#8b5a2b';
    const furHi = '#b57b45';
    const furDark = '#5c3818';
    const muzzle = '#e2b887';
    const sweater = actor.outfitColor || '#1e3a5f';

    // Cute short round brown bear tail
    outlinedRect(ctx, tdir * 10 - 2, -14, 5, 5, fur, OUTLINE, furHi);

    // Sturdy sea-bosun boots
    outlinedRect(ctx, -8, -9 + Math.min(0, legL), 6, 9, '#29170a', OUTLINE, '#5c3818');
    outlinedRect(ctx, 2, -9 + Math.min(0, legR), 6, 9, '#29170a', OUTLINE, '#5c3818');

    // Broad cozy torso: navy-and-cream striped sailor sweater + leather harness & brass anchor!
    roundedPixelRect(ctx, -12, -25, 24, 17, '#f8fafc', OUTLINE, '#ffffff', '#cbd5e1');
    rect(ctx, -11, -23, 22, 3, sweater);
    rect(ctx, -11, -17, 22, 3, sweater);
    rect(ctx, -11, -11, 22, 2, sweater);
    // Leather diagonal bosun strap & brass anchor emblem
    rect(ctx, -8, -24, 3, 15, '#5c3818');
    rect(ctx, 5, -24, 3, 15, '#5c3818');
    outlinedRect(ctx, -3, -19, 6, 6, '#fbbf24', '#451a03', '#fef08a');

    // Strong furry bear arms
    outlinedRect(ctx, -16, -23 + Math.round(walkCycle * 2.5), 5, 13, fur, OUTLINE, furHi);
    outlinedRect(ctx, 11, -23 - Math.round(walkCycle * 2.5) + waveLift, 5, 13, fur, OUTLINE, furHi);

    // Rounded furry brown bear ears!
    outlinedRect(ctx, -14, headY - 4, 7, 7, fur, OUTLINE, furHi);
    rect(ctx, -12, headY - 2, 3, 3, muzzle);
    outlinedRect(ctx, 7, headY - 4, 7, 7, fur, OUTLINE, furHi);
    rect(ctx, 9, headY - 2, 3, 3, muzzle);

    // Broad warm brown bear head
    roundedPixelRect(ctx, -13, headY + 1, 26, 21, fur, OUTLINE, furHi, furDark);
    // Warm tan bear snout & broad dark bear nose
    roundedPixelRect(ctx, -6 + eyeShift, headY + 10, 12, 9, muzzle, furDark, '#f5d7b0');
    rect(ctx, -3 + eyeShift, headY + 11, 6, 3, '#1c1917');
    px(ctx, -2 + eyeShift, headY + 11, '#57534e');

    // Friendly warm dark bear eyes
    if (blink) {
      rect(ctx, -8 + eyeShift, headY + 9, 4, 1, OUTLINE);
      rect(ctx, 4 + eyeShift, headY + 9, 4, 1, OUTLINE);
    } else {
      rect(ctx, -8 + eyeShift, headY + 7, 4, 4, '#0f172a');
      px(ctx, -7 + eyeShift, headY + 8, '#ffffff');
      rect(ctx, 4 + eyeShift, headY + 7, 4, 4, '#0f172a');
      px(ctx, 5 + eyeShift, headY + 8, '#ffffff');
    }
    // Hearty warm grin
    if (talkingOpen) {
      rect(ctx, -2 + eyeShift, headY + 16, 4, 2, '#e11d48');
    } else {
      rect(ctx, -3 + eyeShift, headY + 16, 6, 1, '#451a03');
    }
    // Cozy knitted navy sailor beanie
    roundedPixelRect(ctx, -10, headY - 5, 20, 6, '#1e3a5f', OUTLINE, '#38bdf8', '#0f172a');
  }

  // ---- SPECIES 5: 银海豹守护灵「汐月」 (Biologically Accurate Silver Harbor Seal Spirit) ----
  else if (actor.species === 'silver_seal_spirit') {
    const coat = '#cbd5e1';
    const coatHi = '#f1f5f9';
    const coatShade = '#94a3b8';
    const spot = '#64748b';
    const sash = actor.outfitColor || '#38bdf8';

    // Gentle moonlit spirit glow aura behind body
    drawLayeredGlow(ctx, 0, -24, 24, 28, 125, 211, 252, 0.24, 3);

    // Graceful split hind-flipper seal tail trailing moonlit pearl shimmer!
    const tw = Math.sin(time * 3.8 + seed) * 2.8;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(tdir * 6, -10);
    ctx.quadraticCurveTo(tdir * 14, -8 + tw * 0.5, tdir * 19, -12 + tw);
    ctx.stroke();
    ctx.strokeStyle = coat;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(tdir * 6, -10);
    ctx.quadraticCurveTo(tdir * 14, -8 + tw * 0.5, tdir * 19, -12 + tw);
    ctx.stroke();
    // Split twin hind flippers
    outlinedRect(ctx, tdir * 19 - 2, -17 + Math.round(tw), 5, 5, coat, OUTLINE, coatHi);
    outlinedRect(ctx, tdir * 19 - 1, -11 + Math.round(tw), 5, 5, coatShade, OUTLINE, coat);

    // Soft floating translucent sea-foam hem & lower seal silhouette
    roundedPixelRect(ctx, -9, -24, 18, 18, coat, OUTLINE, coatHi, coatShade);
    // Harbor seal dappled silver spots on torso
    rect(ctx, -6, -15, 2, 2, spot);
    rect(ctx, 4, -18, 2, 2, spot);
    rect(ctx, -3, -11, 2, 2, spot);

    // Flowing translucent sea-foam pearl sash & glowing coral-pearl pendant!
    rect(ctx, -10, -23, 20, 4, sash);
    rect(ctx, -9, -22, 18, 1, '#e0f2fe');
    outlinedRect(ctx, -2, -21, 5, 5, '#fef08a', '#0369a1', '#ffffff');

    // Cute smooth seal fore-flippers
    outlinedRect(ctx, -13, -21 + Math.round(walkCycle * 2), 4, 10, coat, OUTLINE, coatHi);
    outlinedRect(ctx, 9, -21 - Math.round(walkCycle * 2) + waveLift, 4, 10, coat, OUTLINE, coatHi);

    // Smooth round earless harbor seal head (authentic phocid seal — no external ears!)
    roundedPixelRect(ctx, -12, headY + 1, 24, 21, coat, OUTLINE, coatHi, coatShade);
    // Subtle silver dappled seal spots on brow
    px(ctx, -8, headY + 4, spot);
    px(ctx, 7, headY + 5, spot);
    // Soft pale-white muzzle pads & delicate whiskers
    rect(ctx, -7 + eyeShift, headY + 12, 14, 7, '#f8fafc');
    rect(ctx, -12 + eyeShift, headY + 14, 4, 1, '#94a3b8');
    rect(ctx, -12 + eyeShift, headY + 16, 4, 1, '#94a3b8');
    rect(ctx, 8 + eyeShift, headY + 14, 4, 1, '#94a3b8');
    rect(ctx, 8 + eyeShift, headY + 16, 4, 1, '#94a3b8');

    // Big soulful dark-sapphire seal eyes
    if (blink) {
      rect(ctx, -8 + eyeShift, headY + 10, 5, 1, OUTLINE);
      rect(ctx, 3 + eyeShift, headY + 10, 5, 1, OUTLINE);
    } else {
      rect(ctx, -8 + eyeShift, headY + 7, 5, 5, '#0f172a');
      rect(ctx, -7 + eyeShift, headY + 8, 3, 3, '#1d4ed8');
      rect(ctx, -7 + eyeShift, headY + 8, 2, 1, '#ffffff');
      rect(ctx, 3 + eyeShift, headY + 7, 5, 5, '#0f172a');
      rect(ctx, 4 + eyeShift, headY + 8, 3, 3, '#1d4ed8');
      rect(ctx, 4 + eyeShift, headY + 8, 2, 1, '#ffffff');
    }
    // Cute heart-shaped dark seal nose & gentle smile
    rect(ctx, -2 + eyeShift, headY + 12, 4, 2, '#1e293b');
    if (talkingOpen) {
      rect(ctx, -2 + eyeShift, headY + 16, 4, 2, '#fb7185');
    } else {
      rect(ctx, -3 + eyeShift, headY + 16, 6, 1, '#475569');
    }

    // Floating moonlit pearl crown crescent above head
    const crownBob = Math.round(Math.sin(time * 3.5) * 1.5);
    rect(ctx, -3, headY - 7 + crownBob, 6, 4, '#e0f2fe');
    rect(ctx, -2, headY - 6 + crownBob, 4, 2, '#fef08a');
  }

  ctx.restore();
}

function drawGhostShipActorOverlay(
  ctx: CanvasRenderingContext2D,
  actor: GhostShipRenderActor,
  time: number
) {
  const overlayBridge: StoryRenderActor = {
    id: actor.id,
    name: actor.name,
    title: actor.title,
    species:
      actor.species === 'orca_captain' || actor.species === 'red_fox_mate'
        ? 'angora_bunny' // Tall headroom for tricorn hat / tall fox ears!
        : actor.species === 'silver_seal_spirit'
          ? 'peacock_fiance' // Extra headroom for spirit float & pearl crown
          : 'golden_lion',
    x: actor.x,
    y: actor.y,
    facing: actor.facing,
    pose: actor.pose,
    emote: actor.emote,
    outfitColor: actor.outfitColor,
    walking: actor.walking,
    hopOffset: actor.hopOffset,
    isSpeaking: actor.isSpeaking,
    vx: actor.vx,
    squashY: actor.squashY,
  };
  drawKoiActorOverlay(ctx, overlayBridge, time);
}

// ============================================================================
// Deck 1: quarterdeck (甲板一 · 星潮主甲板 · 舵楼)
// ============================================================================

function drawQuarterdeck(ctx: CanvasRenderingContext2D, state: GhostShipRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  drawStarTideSky(ctx, t, dawn, 114, 52, 184);

  // Shimmering Moonlit Sea Horizon & Distant Coral Pearl Island Lighthouse!
  rect(ctx, 0, 174, SHIP_W, 84, lerpRgb([10, 28, 58], [34, 72, 112], dawn));
  for (let w = 0; w < 22; w++) {
    const wx = ((w * 43 + t * 14) % (SHIP_W + 30)) - 15;
    const wy = 180 + (w % 4) * 10;
    ctx.fillStyle = 'rgba(125, 211, 252, 0.25)';
    ctx.fillRect(Math.round(wx), wy, 22, 2);
  }
  // Distant Coral Pearl Island silhouette & gentle blinking lighthouse on left horizon
  ctx.fillStyle = '#0f203d';
  ctx.beginPath();
  ctx.ellipse(94, 176, 54, 14, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  rect(ctx, 88, 150, 8, 22, '#e2e8f0');
  rect(ctx, 86, 146, 12, 5, '#0284c7');
  const lhPulse = 0.65 + 0.35 * Math.sin(t * 2.8);
  drawLayeredGlow(ctx, 92, 148, 26 * lhPulse, 16 * lhPulse, 254, 240, 138, 0.34 * lhPulse, 3);

  // Towering Wooden Mainmast & Billowing Cyan Starlight Sails!
  bevelRect(ctx, 214, 10, 14, 248, '#4a2e1b', '#170d07');
  rect(ctx, 116, 38, 216, 6, '#3b2415'); // upper yardarm
  rect(ctx, 92, 112, 264, 7, '#3b2415'); // main yardarm

  // Billowing translucent cyan starlight main sail (animated wind curve!)
  const billow = Math.sin(t * 2.0) * 8 + (state.stageCue === 'starlight_sail' ? 6 : 0);
  drawLayeredGlow(ctx, 224, 96, 128, 66, 34, 211, 238, 0.22, 4);
  ctx.fillStyle = 'rgba(165, 243, 252, 0.34)';
  ctx.beginPath();
  ctx.moveTo(122, 44);
  ctx.quadraticCurveTo(224 + billow, 62, 326, 44);
  ctx.quadraticCurveTo(348 + billow, 86, 344, 150);
  ctx.quadraticCurveTo(224 + billow * 1.2, 166, 104, 150);
  ctx.quadraticCurveTo(100 + billow, 86, 122, 44);
  ctx.closePath();
  ctx.fill();
  // Crisp starlight sail seams & twinkling woven star motifs
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let s = 0; s < 12; s++) {
    const sx = 132 + ((s * 31) % 184);
    const sy = 58 + ((s * 17) % 82);
    const tw = 0.45 + 0.55 * Math.sin(t * 4.2 + s);
    ctx.fillStyle = `rgba(255, 255, 255, ${tw.toFixed(2)})`;
    ctx.fillRect(sx, sy, 2, 2);
  }
  // Rope rigging lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(221, 16);
  ctx.lineTo(52, 200);
  ctx.moveTo(221, 16);
  ctx.lineTo(418, 200);
  ctx.stroke();

  // Ornate Wooden Quarterdeck Taffrail & Carved Stern Balustrade (y = 196..258)
  bevelRect(ctx, 0, 198, SHIP_W, 8, '#5c3a21', '#1a0e07');
  for (let rx = 18; rx < SHIP_W; rx += 22) {
    bevelRect(ctx, rx, 206, 6, 52, '#4a2e1b', '#170d07');
  }
  rect(ctx, 0, 248, SHIP_W, 10, '#3b2415');

  // Star-Tide Ship's Wheel & Binnacle Pedestal (Clue #1: wheel_notch_clue, x = 286)
  bevelRect(ctx, 266, 208, 40, 50, '#4a2e1b', '#170d07');
  bevelRect(ctx, 272, 214, 28, 14, '#0f172a', '#b88d42');
  rect(ctx, 278, 218, 16, 6, '#67e8f9'); // glowing locked compass dial!
  // Giant Brass Ship's Wheel
  const wheelCx = 286;
  const wheelCy = 192;
  drawLayeredGlow(ctx, wheelCx, wheelCy, 34, 34, 56, 189, 248, 0.25, 3);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(wheelCx, wheelCy, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(wheelCx, wheelCy, 22, 0, Math.PI * 2);
  ctx.stroke();
  // 8 wheel spokes (with glowing cyan notch at S 24°!)
  for (let sp = 0; sp < 8; sp++) {
    const ang = (sp * Math.PI) / 4 + 0.18;
    const x2 = Math.round(wheelCx + Math.cos(ang) * 29);
    const y2 = Math.round(wheelCy + Math.sin(ang) * 29);
    ctx.strokeStyle = sp === 2 ? '#67e8f9' : '#b45309';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(wheelCx, wheelCy);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(wheelCx, wheelCy, 5, 0, Math.PI * 2);
  ctx.fill();

  // Stern Cabin Entrance Bulkhead on Far Right
  bevelRect(ctx, 514, 134, 126, 124, '#3b2415', '#120a05');
  bevelRect(ctx, 526, 148, 42, 34, '#fef08a', '#1e1008'); // warm stern window
  rect(ctx, 545, 148, 3, 34, '#3b2415');
  rect(ctx, 526, 164, 42, 3, '#3b2415');
  drawLayeredGlow(ctx, 547, 165, 36, 26, 251, 191, 36, 0.24, 3);

  // Brass Deck Lanterns & Weathered Oak Quarterdeck Planks
  drawBrassShipLantern(ctx, 96, 166, t, 'cyan');
  drawBrassShipLantern(ctx, 478, 166, t, 'warm');
  drawOakDeckPlanks(ctx, 0, 258, SHIP_W, 60, '#4f3524', 48, 12);
}

// ============================================================================
// Deck 2: captain_cabin (甲板二 · 船长油灯密室)
// ============================================================================

function drawCaptainCabin(ctx: CanvasRenderingContext2D, state: GhostShipRenderState) {
  const t = state.time;

  // Rich timber-paneled galleon cabin walls & ceiling beams
  rect(ctx, 0, 0, SHIP_W, 38, '#1a0f0a');
  rect(ctx, 0, 38, SHIP_W, 220, '#362015');
  for (let wx = 28; wx < SHIP_W; wx += 48) {
    rect(ctx, wx, 38, 3, 220, '#24140d');
  }
  rect(ctx, 0, 174, SHIP_W, 4, '#b88d42'); // brass wainscoting trim

  // Arched Stern Gallery Windows Looking Out to Moonlit Sea! (x = 170..470)
  bevelRect(ctx, 166, 48, 308, 92, '#4a2e1b', '#120a05');
  ctx.save();
  ctx.beginPath();
  ctx.rect(172, 54, 296, 80);
  ctx.clip();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = lerpRgb([10, 24, 54], [20, 46, 86], i / 5);
    ctx.fillRect(172, 54 + i * 14, 296, 15);
  }
  // Twinkling stars & crescent sea moon through stern glass
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(392, 82, 12, 0, Math.PI * 2);
  ctx.fill();
  for (let s = 0; s < 14; s++) {
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(184 + ((s * 39) % 270), 60 + ((s * 17) % 44), 2, 2);
  }
  // Mullion window panes
  for (const mx of [246, 320, 394]) {
    rect(ctx, mx, 54, 4, 80, '#2b180e');
  }
  rect(ctx, 172, 92, 296, 4, '#2b180e');
  ctx.restore();

  // Swaying Brass Gimbal Oil Lantern Hanging from Ceiling Beam!
  const swayAmp = state.stageCue === 'lantern_sway' ? 12 : 6;
  const swayX = Math.sin(t * 2.1) * swayAmp;
  const lampX = Math.round(320 + swayX);
  const lampY = 96;
  ctx.strokeStyle = '#926728';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(320, 38);
  ctx.lineTo(lampX, lampY);
  ctx.stroke();
  // Gimbal ring & warm lantern glass
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(lampX, lampY + 10, 12, 0, Math.PI * 2);
  ctx.stroke();
  bevelRect(ctx, lampX - 6, lampY + 2, 12, 16, '#b88d42', '#261808');
  rect(ctx, lampX - 4, lampY + 5, 8, 10, '#fef08a');
  rect(ctx, lampX - 2, lampY + 7, 4, 6, '#ffffff');
  drawLayeredGlow(ctx, lampX, lampY + 10, 56, 46, 251, 191, 36, 0.3, 4);
  drawLightCone(ctx, lampX, lampY + 18, 20, 160, 152, 253, 224, 128, 0.14, swayX * 1.6);

  // Captain's Antique Writing Desk with Open Torn Logbook (Clue #2, x = 206)
  bevelRect(ctx, 158, 204, 98, 54, '#54311e', '#170c06');
  bevelRect(ctx, 152, 198, 110, 8, '#6e4026', '#170c06');
  // Open weathered logbook (one page neatly torn!)
  bevelRect(ctx, 184, 190, 22, 14, '#fef3c7', '#78350f');
  bevelRect(ctx, 206, 190, 14, 12, '#fde68a', '#78350f');
  rect(ctx, 188, 194, 14, 2, '#92400e');
  rect(ctx, 188, 198, 12, 1, '#92400e');
  // Quill feather & brass inkwell
  rect(ctx, 232, 192, 6, 7, '#0f172a');
  rect(ctx, 235, 182, 2, 10, '#f8fafc');
  drawLayeredGlow(ctx, 206, 196, 30, 18, 254, 240, 138, 0.24, 3);

  // Iron-Bound Antique Sea Chest with Glowing Coral Glass Bottle Message (Clue #3, x = 344)
  bevelRect(ctx, 312, 214, 66, 44, '#5c341d', '#140b06');
  bevelRect(ctx, 310, 206, 70, 10, '#784426', '#140b06'); // slightly open lid
  rect(ctx, 322, 214, 4, 44, '#b88d42');
  rect(ctx, 364, 214, 4, 44, '#b88d42');
  // Glowing Coral-Stoppered Glass Bottle peeking out!
  const bGlow = 0.72 + 0.28 * Math.sin(t * 4.5);
  drawLayeredGlow(ctx, 345, 206, 22 * bGlow, 18 * bGlow, 56, 189, 248, 0.36 * bGlow, 3);
  outlinedRect(ctx, 339, 196, 12, 16, '#7dd3fc', '#0c4a6e', '#e0f2fe');
  rect(ctx, 342, 192, 6, 4, '#fb7185'); // pink coral stopper!
  rect(ctx, 342, 201, 6, 8, '#fef3c7'); // rolled letter inside!

  // Wall Bookshelf of Sea Charts on Far Right
  bevelRect(ctx, 502, 74, 84, 182, '#452818', '#140a05');
  for (let sy = 88; sy < 236; sy += 34) {
    rect(ctx, 506, sy + 22, 76, 4, '#24140d');
    for (let bx = 510; bx < 576; bx += 11) {
      const col = ['#7f1d1d', '#1e3a8a', '#065f46', '#92400e', '#334155'][(bx + sy) % 5];
      rect(ctx, bx, sy + 5, 8, 17, col);
    }
  }

  // Polished Cabin Plank Floor + Crimson-Gold Nautical Carpet
  drawOakDeckPlanks(ctx, 0, 258, SHIP_W, 60, '#442b1c', 44, 12);
  rect(ctx, 138, 266, 364, 34, '#7f1d1d');
  rect(ctx, 144, 270, 352, 26, '#991b1b');
  rect(ctx, 148, 272, 344, 2, '#fbbf24');
  rect(ctx, 148, 292, 344, 2, '#fbbf24');
}

// ============================================================================
// Deck 3: chart_room (甲板三 · 星图导航观测舱)
// ============================================================================

function drawChartRoom(ctx: CanvasRenderingContext2D, state: GhostShipRenderState) {
  const t = state.time;

  // Deep Observatory Dome Ceiling Painted with Glowing Constellations!
  rect(ctx, 0, 0, SHIP_W, 180, '#09152e');
  ctx.fillStyle = '#0e1f44';
  ctx.beginPath();
  ctx.ellipse(320, 146, 330, 140, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Golden celestial meridian arcs across the dome
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
  ctx.lineWidth = 1.5;
  for (const r of [110, 180, 250]) {
    ctx.beginPath();
    ctx.ellipse(320, 152, r, r * 0.56, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  // Constellation lines & sparkling dome stars
  const stars: [number, number][] = [
    [120, 68], [164, 52], [202, 78], [268, 44], [320, 36],
    [372, 54], [430, 48], [486, 74], [526, 60], [312, 92], [336, 78],
  ];
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < stars.length - 1; i++) {
    ctx.moveTo(stars[i][0], stars[i][1]);
    ctx.lineTo(stars[i + 1][0], stars[i + 1][1]);
  }
  ctx.stroke();
  for (let i = 0; i < stars.length; i++) {
    const tw = 0.55 + 0.45 * Math.sin(t * 3.8 + i * 1.4);
    ctx.fillStyle = `rgba(254, 240, 138, ${tw.toFixed(2)})`;
    ctx.fillRect(stars[i][0] - 1, stars[i][1] - 1, 3, 3);
  }

  // Timber Wainscoting Wall & Navigation Instrument Racks (y = 148..258)
  rect(ctx, 0, 152, SHIP_W, 106, '#1e293b');
  rect(ctx, 0, 150, SHIP_W, 4, '#b88d42');
  // Left & Right Brass Spyglass & Rolled Star-Chart Cabinets
  for (const sx of [68, 496]) {
    bevelRect(ctx, sx, 158, 76, 100, '#362115', '#0f0a06');
    for (let row = 0; row < 3; row++) {
      const ry = 172 + row * 28;
      rect(ctx, sx + 6, ry + 14, 64, 3, '#1a0f0a');
      rect(ctx, sx + 10, ry + 4, 24, 9, '#fef3c7'); // rolled scroll
      rect(ctx, sx + 40, ry + 6, 26, 5, '#d97706'); // brass spyglass tube
    }
  }

  // Giant Rotating Brass Astrolabe & Armillary Sphere! (Centerpiece x = 288, y = 128)
  const astroX = 288;
  const astroY = 126;
  const spinSpeed = state.stageCue === 'astrolabe_spin' ? 2.6 : 0.7;
  const rot = t * spinSpeed;
  drawLayeredGlow(ctx, astroX, astroY, 64, 54, 56, 189, 248, 0.24, 4);
  // Outer brass zodiac ring
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(astroX, astroY, 44, 0, Math.PI * 2);
  ctx.stroke();
  // Animated tilted brass orbital rings
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(astroX, astroY, 42, Math.max(8, Math.abs(Math.sin(rot)) * 34), 0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(astroX, astroY, Math.max(8, Math.abs(Math.cos(rot * 0.8)) * 38), 38, -0.35, 0, Math.PI * 2);
  ctx.stroke();
  // Glowing silver star core inside astrolabe
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(astroX, astroY, 7, 0, Math.PI * 2);
  ctx.fill();

  // Illuminated Star-Chart Table with Misplaced Southern Cross Silver Pin (Clue #4, x = 288)
  bevelRect(ctx, 218, 206, 140, 52, '#4a2e1b', '#140b06');
  bevelRect(ctx, 212, 198, 152, 10, '#6b4226', '#140b06');
  // Spread star chart parchment
  bevelRect(ctx, 228, 192, 120, 14, '#0f294a', '#b88d42');
  // Glowing Southern Cross Silver Pin!
  const pinPulse = 0.7 + 0.3 * Math.sin(t * 5.2);
  drawLayeredGlow(ctx, 288, 196, 20 * pinPulse, 14 * pinPulse, 125, 211, 252, 0.42 * pinPulse, 3);
  rect(ctx, 286, 186, 4, 12, '#e2e8f0');
  rect(ctx, 284, 184, 8, 5, '#67e8f9');
  px(ctx, 287, 186, '#ffffff');

  drawBrassShipLantern(ctx, 166, 152, t, 'cyan');
  drawBrassShipLantern(ctx, 412, 152, t, 'cyan');

  // Dark Navy-Oak Observatory Floor
  drawOakDeckPlanks(ctx, 0, 258, SHIP_W, 60, '#2a2b3f', 44, 12);
}

// ============================================================================
// Deck 4: cargo_hold (甲板四 · 底层橡木货舱)
// ============================================================================

function drawCargoHold(ctx: CanvasRenderingContext2D, state: GhostShipRenderState) {
  const t = state.time;

  // Curved Heavy Oak Ship Ribs & Deep Cargo Hull
  rect(ctx, 0, 0, SHIP_W, 258, '#1f140d');
  for (let rx = 32; rx < SHIP_W; rx += 76) {
    bevelRect(ctx, rx, 0, 16, 258, '#3d2516', '#120a05');
  }
  bevelRect(ctx, 0, 32, SHIP_W, 14, '#4a2e1b', '#120a05'); // overhead deck beam

  // Stacked Aromatic Spice Barrels & Coiled Anchor Ropes (Left & Center-Left)
  const drawBarrel = (bx: number, by: number) => {
    bevelRect(ctx, bx, by, 30, 38, '#6e4226', '#1a0e07');
    rect(ctx, bx + 2, by + 6, 26, 3, '#334155'); // iron hoop
    rect(ctx, bx + 2, by + 28, 26, 3, '#334155'); // iron hoop
    rect(ctx, bx + 11, by + 15, 8, 8, '#d97706'); // spice emblem
  };
  drawBarrel(84, 220);
  drawBarrel(118, 220);
  drawBarrel(101, 184);
  drawBarrel(158, 220);
  // Coiled thick hemp rope
  bevelRect(ctx, 198, 238, 34, 20, '#b48a54', '#3b2415');
  rect(ctx, 202, 244, 26, 2, '#785024');
  rect(ctx, 202, 250, 26, 2, '#785024');

  // Glowing Bioluminescent Cyan-Teal Barnacles Clinging to Oak Hull Planks!
  const barnacles: [number, number][] = [
    [66, 134], [142, 118], [216, 152], [352, 128], [462, 146], [512, 124], [386, 232],
  ];
  const chimeBoost = state.stageCue === 'barnacle_chime' ? 1.45 : 1.0;
  for (let i = 0; i < barnacles.length; i++) {
    const [bx, by] = barnacles[i];
    const pulse = (0.65 + 0.35 * Math.sin(t * 3.4 + i * 1.5)) * chimeBoost;
    drawLayeredGlow(ctx, bx, by, 18 * pulse, 14 * pulse, 34, 211, 238, 0.28 * Math.min(1.4, pulse), 3);
    outlinedRect(ctx, bx - 5, by - 4, 10, 7, '#0891b2', '#083344', '#a5f3fc');
    outlinedRect(ctx, bx + 3, by + 1, 7, 5, '#06b6d4', '#083344', '#cffafe');
  }

  // Suspended Pearl-Crested Bronze Ship's Bell on Oak Gantry (Clue #5: pearl_ship_bell, x = 274)
  bevelRect(ctx, 246, 144, 8, 114, '#4a2e1b', '#140b06');
  bevelRect(ctx, 296, 144, 8, 114, '#4a2e1b', '#140b06');
  bevelRect(ctx, 242, 138, 66, 10, '#5c3a21', '#140b06');
  const bellSwing = state.stageCue === 'barnacle_chime' ? Math.sin(t * 14) * 5 : Math.sin(t * 1.8) * 1.2;
  const bellX = Math.round(274 + bellSwing);
  const bellY = 178;
  drawLayeredGlow(ctx, bellX, bellY + 6, 30, 26, 251, 191, 36, 0.28 * chimeBoost, 3);
  rect(ctx, 273, 148, 3, 16, '#b88d42');
  // Bell dome & pearl crest
  roundedPixelRect(ctx, bellX - 11, bellY - 12, 22, 18, '#d97706', '#261808', '#fde047', '#92400e');
  bevelRect(ctx, bellX - 15, bellY + 4, 30, 6, '#f59e0b', '#261808');
  rect(ctx, bellX - 3, bellY - 5, 6, 6, '#e0f2fe'); // pearl crest!
  rect(ctx, bellX - 2, bellY + 10, 4, 5, '#78350f'); // clapper

  // Far-Right Underwater Pearl Compass Vault Hatch Door! (x = 542..598)
  bevelRect(ctx, 540, 144, 58, 114, '#334155', '#0a101d');
  bevelRect(ctx, 546, 152, 46, 104, state.vaultUnlocked ? '#0e3a5c' : '#1e293b', '#050a14');
  if (state.vaultUnlocked) {
    const pulse = 0.78 + 0.22 * Math.sin(t * 4.2);
    rect(ctx, 554, 162, 30, 30, '#67e8f9');
    rect(ctx, 564, 206, 10, 10, '#fef08a');
    drawLayeredGlow(ctx, 569, 188, 40 * pulse, 46 * pulse, 34, 211, 238, 0.34 * pulse, 4);
  } else {
    bevelRect(ctx, 556, 188, 26, 16, '#0f172a', '#38bdf8');
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 7px monospace';
    ctx.fillText('5/5', 562, 198);
  }

  drawBrassShipLantern(ctx, 188, 72, t, 'warm');
  drawBrassShipLantern(ctx, 434, 72, t, 'cyan');

  // Heavy Oak Hold Deck Floor
  drawOakDeckPlanks(ctx, 0, 258, SHIP_W, 60, '#3b2416', 50, 12);
}

// ============================================================================
// Deck 5: compass_vault (甲板五 · 船底珍珠罗盘祭台)
// ============================================================================

function drawCompassVault(ctx: CanvasRenderingContext2D, state: GhostShipRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  // Curved Brass-Ribbed Vault Ceiling
  rect(ctx, 0, 0, SHIP_W, 42, '#0c1a30');
  for (let rx = 28; rx < SHIP_W; rx += 88) {
    bevelRect(ctx, rx, 0, 12, 42, '#b88d42', '#1e1408');
  }

  // Panoramic Underwater Curved Glass Hull Revealing Glowing Coral Reefs! (x = 42..598, y = 40..230)
  bevelRect(ctx, 38, 36, 564, 198, '#b88d42', '#0b1324');
  ctx.save();
  ctx.beginPath();
  ctx.rect(44, 42, 552, 186);
  ctx.clip();

  // Abyssal Moonlit Turquoise Sea -> Radiant Golden-Aqua Dawn Sea!
  const waterBands = 10;
  const wbH = Math.ceil(186 / waterBands);
  for (let i = 0; i < waterBands; i++) {
    const f = i / (waterBands - 1);
    const nightCol: [number, number, number] = [lerpNum(12, 6, f), lerpNum(74, 30, f), lerpNum(126, 68, f)];
    const dawnCol: [number, number, number] = [lerpNum(68, 22, f), lerpNum(172, 108, f), lerpNum(188, 152, f)];
    ctx.fillStyle = lerpRgb(nightCol, dawnCol, dawn);
    ctx.fillRect(44, 42 + i * wbH, 552, wbH + 1);
  }

  // Shimmering Underwater Sun/Moon Caustic Shafts
  for (let r = 0; r < 6; r++) {
    const sway = Math.sin(t * 1.2 + r * 1.3) * 16;
    const rx = 86 + r * 92 + sway;
    if (dawn > 0.3) {
      drawLightCone(ctx, rx, 42, 26, 82, 186, 253, 224, 128, 0.16 + dawn * 0.1, 14);
    } else {
      drawLightCone(ctx, rx, 42, 24, 74, 186, 103, 232, 249, 0.14, 12);
    }
  }

  // Lush Glowing Underwater Coral Reefs along Bottom of Glass Hull!
  const coralColors = ['#fb7185', '#f472b6', '#38bdf8', '#fbbf24', '#34d399', '#a78bfa'];
  for (let c = 0; c < 18; c++) {
    const cx = 58 + c * 31;
    const ch = 22 + Math.floor(hash2d(c * 11, 5) * 28);
    const col = coralColors[c % coralColors.length];
    const sway = Math.round(Math.sin(t * 2.0 + c) * 2);
    rect(ctx, cx + sway, 228 - ch, 10, ch, col);
    rect(ctx, cx - 5 + sway, 228 - ch + 8, 6, ch - 8, shadeHex(col, -0.15));
    rect(ctx, cx + 9 + sway, 228 - ch + 10, 6, ch - 10, shadeHex(col, 0.14));
    // Glowing coral tips
    rect(ctx, cx + 2 + sway, 226 - ch, 6, 3, '#fef9c3');
  }

  // Swimming Reef Fish & Rising Luminous Pearl Bubbles!
  for (let f = 0; f < 10; f++) {
    const fx = 580 - (((t * (20 + (f % 3) * 8) + f * 62) % 560));
    const fy = 74 + (f * 19) % 108 + Math.sin(t * 3 + f) * 3;
    ctx.fillStyle = f % 2 === 0 ? '#fde047' : '#fb7185';
    ctx.fillRect(Math.round(fx), Math.round(fy), 6, 3);
    ctx.fillRect(Math.round(fx) + 6, Math.round(fy) - 1, 2, 5);
  }
  for (let b = 0; b < 24; b++) {
    const bx = 64 + ((b * 37) % 512) + Math.sin(t * 2.1 + b) * 4;
    const by = 224 - (((t * (16 + (b % 4) * 6) + b * 23) % 184));
    ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
    ctx.fillRect(Math.round(bx), Math.round(by), b % 4 === 0 ? 3 : 2, b % 4 === 0 ? 3 : 2);
  }

  // Curved brass glass-hull divider ribs
  rect(ctx, 212, 42, 6, 186, '#78501e');
  rect(ctx, 422, 42, 6, 186, '#78501e');
  ctx.restore();

  // Grand Center Marble & Brass Pearl Star-Tide Compass Pedestal! (Clue #6: pearl_compass_core, x = 318)
  bevelRect(ctx, 266, 218, 104, 40, '#e2e8f0', '#1e293b');
  bevelRect(ctx, 258, 210, 120, 10, '#f8fafc', '#1e293b');
  bevelRect(ctx, 286, 198, 64, 14, '#b88d42', '#261808');

  // Floating Luminous Pearl Star-Core & Rotating Brass Compass Rose!
  const lit = state.compassLit || state.stageCue === 'compass_reunite' || state.stageCue === 'dawn_departure';
  const pearlY = 180 + Math.sin(t * 3.0) * 3;
  const glowScale = lit ? 1.55 : 1.0;
  drawLayeredGlow(ctx, 318, pearlY, 34 * glowScale, 28 * glowScale, lit ? 253 : 103, lit ? 224 : 232, lit ? 128 : 249, lit ? 0.42 : 0.3, 4);

  // Rotating Compass Rose Halo behind Pearl
  const ang = t * (lit ? 2.4 : 0.45);
  ctx.strokeStyle = lit ? '#fde047' : '#67e8f9';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(318, pearlY, 18, 0, Math.PI * 2);
  ctx.stroke();
  for (let p = 0; p < 4; p++) {
    const a = ang + (p * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(318, pearlY);
    ctx.lineTo(Math.round(318 + Math.cos(a) * 24), Math.round(pearlY + Math.sin(a) * 24));
    ctx.stroke();
  }
  // Radiant Giant Sea Pearl Core!
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(318, pearlY, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(315, pearlY - 3, 4, 0, Math.PI * 2);
  ctx.fill();

  // Upward Starlight Resonance Beam when Pearl Core is Reunited!
  if (lit) {
    const pulse = 0.85 + 0.15 * Math.sin(t * 4.5);
    drawLightCone(ctx, 318, 42, 46, 168, 170, 254, 240, 138, 0.22 * pulse);
  }

  // Polished Hull Deck Floor with Glowing Inlaid Brass Compass Circle
  drawOakDeckPlanks(ctx, 0, 258, SHIP_W, 60, '#203049', 42, 12);
  rect(ctx, 136, 266, 368, 34, '#0f294a');
  rect(ctx, 142, 270, 356, 26, '#0369a1');
  rect(ctx, 146, 272, 348, 2, '#fbbf24');
  rect(ctx, 146, 292, 348, 2, '#fbbf24');
}

// ============================================================================
// Cabin Hatches, Hotspots, Walk Ripple, Atmosphere & Dawn Rays
// ============================================================================

function drawDeckHatches(ctx: CanvasRenderingContext2D, state: GhostShipRenderState) {
  const t = state.time;
  for (const hatch of state.hatches) {
    const isLeft = hatch.side === 'left';
    const gx = isLeft ? 8 : SHIP_W - 44;
    const gy = 152;
    const gw = 36;
    const gh = 116;

    bevelRect(ctx, gx - 2, gy - 4, gw + 4, gh + 4, '#5c3a21', '#140b06');
    bevelRect(ctx, gx, gy, gw, gh, hatch.locked ? '#1e293b' : '#2a180d', '#09070a');
    // Brass cabin porthole inside hatch door
    ctx.fillStyle = hatch.locked ? '#334155' : hatch.highlight ? '#67e8f9' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(gx + gw / 2, gy + 36, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.stroke();

    const pulse = 0.72 + 0.28 * Math.sin(t * 3.8 + (isLeft ? 0 : 1.7));
    drawLayeredGlow(
      ctx,
      gx + gw / 2,
      gy + 36,
      24,
      36,
      hatch.locked ? 148 : hatch.highlight ? 34 : 56,
      hatch.locked ? 163 : hatch.highlight ? 211 : 189,
      hatch.locked ? 184 : hatch.highlight ? 238 : 248,
      (hatch.highlight ? 0.34 : 0.16) * pulse,
      3
    );

    const arrow = hatch.locked
      ? `🔒 ${hatch.label}`
      : isLeft
        ? `← ${hatch.label}`
        : `${hatch.label} →`;
    ctx.save();
    ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
    const tw = Math.ceil(ctx.measureText(arrow).width);
    const pw = Math.max(58, Math.min(130, tw + 12));
    const ph = 15;
    const px0 = isLeft ? 8 : SHIP_W - pw - 8;
    const py0 = gy - 24;
    drawSteppedPill(
      ctx,
      px0,
      py0,
      pw,
      ph,
      'rgba(10, 18, 36, 0.90)',
      hatch.locked ? '#64748b' : hatch.highlight ? '#22d3ee' : '#38bdf8',
      hatch.highlight ? 'rgba(165, 243, 252, 0.7)' : 'rgba(186, 230, 253, 0.5)'
    );
    ctx.fillStyle = hatch.locked ? '#94a3b8' : hatch.highlight ? '#a5f3fc' : '#e0f2fe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(arrow, px0 + Math.floor(pw / 2), py0 + 8);
    ctx.restore();
  }
}

function drawWalkTargetBeacon(ctx: CanvasRenderingContext2D, targetX: number, time: number) {
  const pulse = (time * 1.8) % 1;
  const rx = Math.round(7 + pulse * 14);
  const ry = Math.round(3 + pulse * 5);
  const alpha = (1 - pulse) * 0.72;
  ctx.save();
  ctx.strokeStyle = `rgba(103, 232, 249, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(Math.round(targetX), SHIP_FLOOR_Y + 1, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  rect(ctx, Math.round(targetX) - 2, SHIP_FLOOR_Y, 4, 2, '#e0f2fe');
  ctx.restore();
}

function drawHotspotsAndBeacons(ctx: CanvasRenderingContext2D, state: GhostShipRenderState) {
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
    const isCrew = hs.kind === 'crew';

    if (!hs.completed) {
      ctx.fillStyle = isCrew
        ? active
          ? 'rgba(34, 211, 238, 0.16)'
          : 'rgba(34, 211, 238, 0.06)'
        : active
          ? 'rgba(251, 191, 36, 0.18)'
          : 'rgba(251, 191, 36, 0.07)';
      ctx.fillRect(hs.x, hs.y, hs.w, hs.h);

      const x1 = hs.x - (active ? 3 : 1);
      const y1 = hs.y - (active ? 3 : 1);
      const x2 = hs.x + hs.w + (active ? 3 : 1);
      const y2 = hs.y + hs.h + (active ? 3 : 1);
      const arm = active ? 8 : 5;
      ctx.fillStyle = isCrew
        ? active
          ? '#67e8f9'
          : `rgba(34, 211, 238, ${(0.68 * pulse).toFixed(2)})`
        : active
          ? '#fef08a'
          : `rgba(245, 158, 11, ${(0.68 * pulse).toFixed(2)})`;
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
        isCrew ? 34 : 251,
        isCrew ? 211 : 191,
        isCrew ? 238 : 36,
        active ? 0.42 : 0.24 * pulse,
        3
      );
      rect(ctx, cx - 1, beaconY - 5, 3, 11, OUTLINE);
      rect(ctx, cx - 3, beaconY - 3, 7, 7, OUTLINE);
      rect(ctx, cx - 5, beaconY - 1, 11, 3, OUTLINE);
      rect(ctx, cx, beaconY - 4, 1, 9, isCrew ? '#0891b2' : '#f59e0b');
      rect(ctx, cx - 2, beaconY - 2, 5, 5, isCrew ? '#22d3ee' : '#fbbf24');
      rect(ctx, cx - 4, beaconY, 9, 1, isCrew ? '#0891b2' : '#f59e0b');
      rect(ctx, cx - 1, beaconY - 2, 2, 2, isCrew ? '#ecfeff' : '#fef08a');

      const labelText = `${hs.emoji} ${hs.label}`;
      ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(labelText).width);
      const pw = Math.max(54, Math.min(182, tw + 14));
      const ph = 16;
      const pillX = Math.max(8, Math.min(SHIP_W - pw - 8, Math.round(cx - pw / 2)));
      const pillY = Math.max(44, beaconY - 23);
      drawSteppedPill(
        ctx,
        pillX,
        pillY,
        pw,
        ph,
        active ? 'rgba(12, 26, 52, 0.95)' : 'rgba(8, 16, 34, 0.88)',
        isCrew ? (active ? '#67e8f9' : '#0891b2') : active ? '#fde047' : '#d97706',
        isCrew ? 'rgba(165, 243, 252, 0.65)' : 'rgba(254, 240, 138, 0.65)'
      );
      ctx.fillStyle = isCrew ? '#ecfeff' : '#fef9c3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, pillX + Math.floor(pw / 2), pillY + 8);
    } else {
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
        const pw = Math.max(54, Math.min(182, tw + 14));
        const ph = 16;
        const pillX = Math.max(8, Math.min(SHIP_W - pw - 8, Math.round(cx - pw / 2)));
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

function drawPlayerNameplate(ctx: CanvasRenderingContext2D, state: GhostShipRenderState) {
  if (!state.playerName) return;
  const label = state.playerName;
  const speaking = state.playerSpeaking;
  const cx = Math.round(state.playerX);

  ctx.save();
  ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
  const tw = Math.ceil(ctx.measureText(label).width);
  const pillW = Math.max(36, tw + (speaking ? 16 : 12));
  const pillH = 13;
  const pillX = Math.max(6, Math.min(SHIP_W - pillW - 6, Math.round(cx - pillW / 2)));
  const pillY = SHIP_FLOOR_Y + 6;

  drawSteppedPill(
    ctx,
    pillX,
    pillY,
    pillW,
    pillH,
    speaking ? 'rgba(18, 26, 52, 0.94)' : 'rgba(10, 18, 36, 0.85)',
    speaking ? '#fbbf24' : '#22d3ee',
    speaking ? 'rgba(254, 240, 138, 0.75)' : 'rgba(165, 243, 252, 0.45)'
  );
  if (speaking) {
    const pip = Math.sin(state.time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
    rect(ctx, pillX + 3, pillY + 6, 2, 2, pip);
    rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, pip);
  }
  ctx.fillStyle = speaking ? '#fef08a' : '#ecfeff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, pillX + Math.floor(pillW / 2), pillY + 7);
  ctx.restore();
}

function drawShipAtmosphere(ctx: CanvasRenderingContext2D, state: GhostShipRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  let darkAlpha =
    state.deckId === 'compass_vault'
      ? 0.1
      : state.deckId === 'cargo_hold'
        ? 0.24
        : 0.2;
  if (state.stageCue === 'dawn_departure') darkAlpha *= 0.1;
  darkAlpha *= 1 - dawn * 0.92;

  const maskCanvas = getShipMaskCanvas();
  if (maskCanvas && darkAlpha > 0.03) {
    const mCtx = maskCanvas.getContext('2d');
    if (mCtx) {
      mCtx.clearRect(0, 0, SHIP_W, SHIP_H);
      mCtx.globalCompositeOperation = 'source-over';
      mCtx.fillStyle = `rgba(4, 12, 28, ${darkAlpha.toFixed(3)})`;
      mCtx.fillRect(0, 0, SHIP_W, SHIP_H);

      mCtx.globalCompositeOperation = 'destination-out';
      const py = SHIP_FLOOR_Y - 26 - state.playerHopY;
      drawLayeredGlow(mCtx, state.playerX, py, 94, 78, 0, 0, 0, 0.9, 4);
      for (const actor of state.actors) {
        drawLayeredGlow(
          mCtx,
          actor.x,
          actor.y - 26,
          actor.isSpeaking ? 74 : 54,
          actor.isSpeaking ? 62 : 48,
          0,
          0,
          0,
          actor.isSpeaking ? 0.88 : 0.65,
          3
        );
      }
      if (state.deckId === 'compass_vault') {
        drawLayeredGlow(mCtx, 318, 154, 240, 108, 0, 0, 0, 0.78, 3);
      } else if (state.deckId === 'quarterdeck') {
        drawLayeredGlow(mCtx, 254, 126, 152, 92, 0, 0, 0, 0.76, 3);
      }
      mCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(maskCanvas, 0, 0);
    }
  }

  // Drifting Cyan Star-Tide Fireflies / Sea Motes
  for (let m = 0; m < 14; m++) {
    const mx = ((m * 51 + t * (10 + (m % 3) * 4)) % (SHIP_W - 40)) + 20;
    const my = 72 + ((m * 29 + Math.sin(t * 1.4 + m) * 20) % 178);
    const tw = 0.4 + 0.6 * Math.sin(t * 4.2 + m * 1.8);
    ctx.fillStyle = `rgba(165, 243, 252, ${(tw * 0.7).toFixed(2)})`;
    ctx.fillRect(Math.round(mx), Math.round(my), m % 4 === 0 ? 2 : 1, m % 4 === 0 ? 2 : 1);
  }

  // Stage cues (zero blur!)
  if (state.stageCue === 'barnacle_chime' || state.stageCue === 'compass_reunite') {
    const ring = (t * 1.4) % 1;
    ctx.strokeStyle = `rgba(103, 232, 249, ${((1 - ring) * 0.6).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(318, 184, 24 + ring * 74, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Radiant Golden Sunrise Star-Tide Departure Rays (Finale!)
  const effectiveDawn = Math.max(dawn, state.stageCue === 'dawn_departure' ? 0.72 : 0);
  if (effectiveDawn > 0.02) {
    for (let ray = 0; ray < 5; ray++) {
      const shimmer = 0.82 + 0.18 * Math.sin(t * 2.2 + ray * 1.3);
      const rx = 86 + ray * 118;
      ctx.fillStyle = `rgba(255, 224, 152, ${(effectiveDawn * 0.18 * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(rx, 40);
      ctx.lineTo(rx + 64, 40);
      ctx.lineTo(rx - 28, 316);
      ctx.lineTo(rx - 98, 316);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = `rgba(255, 212, 148, ${(effectiveDawn * 0.12).toFixed(3)})`;
    ctx.fillRect(0, 0, SHIP_W, SHIP_H);

    for (let m = 0; m < 24; m++) {
      const mx = ((m * 47 + t * (10 + (m % 3) * 3)) % (SHIP_W - 40)) + 20;
      const my = (((m * 31 - t * 8) % 230) + 230) % 230 + 46;
      const tw = 0.45 + 0.55 * Math.sin(t * 3.8 + m * 2.2);
      ctx.fillStyle = `rgba(254, 240, 138, ${(effectiveDawn * 0.88 * tw).toFixed(2)})`;
      ctx.fillRect(Math.round(mx), Math.round(my), m % 4 === 0 ? 2 : 1, m % 4 === 0 ? 2 : 1);
    }
  }
}

function drawForegroundHullRail(ctx: CanvasRenderingContext2D) {
  rect(ctx, 0, 318, SHIP_W, 42, '#070b14');
  rect(ctx, 0, 318, SHIP_W, 3, '#3b2415');
  rect(ctx, 0, 321, SHIP_W, 1, '#22d3ee');
}

// ============================================================================
// Main Exported Renderer Entrypoint (640x360 Logical, Scaled 2x -> 1280x720)
// ============================================================================

export function renderGhostShipDeck(
  ctx: CanvasRenderingContext2D,
  state: GhostShipRenderState
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Hand-crafted moonlit galleon deck / cabin backdrop
  switch (state.deckId) {
    case 'quarterdeck':
      drawQuarterdeck(ctx, state);
      break;
    case 'captain_cabin':
      drawCaptainCabin(ctx, state);
      break;
    case 'chart_room':
      drawChartRoom(ctx, state);
      break;
    case 'cargo_hold':
      drawCargoHold(ctx, state);
      break;
    case 'compass_vault':
      drawCompassVault(ctx, state);
      break;
  }

  // 2. Interconnected Deck Hatches (hidden cleanly during cutscenes)
  drawDeckHatches(ctx, state);

  // 3. Click-to-walk floor ripple
  if (state.walkTargetX !== null) {
    drawWalkTargetBeacon(ctx, state.walkTargetX, state.time);
  }

  // 4. Glowing Nautical Clue & Crew Beacons (empty during cutscenes!)
  drawHotspotsAndBeacons(ctx, state);

  // 5. Y-Sorted Crew + Player Layer (Player rendered at 1.52x matching bespoke Furry crew!)
  const timeMs = Math.max(0, state.time * 1000);
  type DepthEnt =
    | { kind: 'actor'; y: number; order: number; actor: GhostShipRenderActor }
    | { kind: 'player'; y: number; order: number };

  const entities: DepthEnt[] = state.actors.map((actor, idx) => ({
    kind: 'actor',
    y: actor.y,
    order: idx,
    actor,
  }));
  entities.push({ kind: 'player', y: SHIP_FLOOR_Y, order: 10000 });
  entities.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.order - b.order));

  for (const ent of entities) {
    if (ent.kind === 'actor') {
      drawGhostShipActorBody(ctx, ent.actor, state.time);
    } else {
      if (state.playerSpeaking) {
        const pulse = 0.88 + 0.12 * Math.sin(state.time * 5.2);
        drawLayeredGlow(
          ctx,
          state.playerX,
          SHIP_FLOOR_Y + 1,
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
          SHIP_FLOOR_Y + 1,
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
      ctx.translate(Math.round(state.playerX), Math.round(SHIP_FLOOR_Y - state.playerHopY));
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

      // Cute glowing brass pearl sea-lantern held in night decks!
      if (state.deckId !== 'compass_vault') {
        const dir = state.facing === 'right' ? 1 : -1;
        const lx = Math.round(state.playerX + dir * Math.round(9 * playerScale));
        const ly = Math.round(SHIP_FLOOR_Y - state.playerHopY - Math.round(22 * playerScale));
        bevelRect(ctx, lx - 3, ly - 3, 6, 8, '#b88d42', '#261808');
        rect(ctx, lx - 1, ly - 1, 3, 4, '#a5f3fc');
        drawLayeredGlow(ctx, lx, ly + 1, 24, 20, 34, 211, 238, 0.26, 3);
      }
    }
  }

  // 6. Star-Tide Atmosphere & Sunrise Departure Rays
  drawShipAtmosphere(ctx, state);

  // 7. Foreground Architectural Hull Curb
  drawForegroundHullRail(ctx);

  // 8. Unobstructed Emote Bubbles & Crisp Nameplates
  for (const actor of state.actors) {
    drawGhostShipActorOverlay(ctx, actor, state.time);
  }
  drawPlayerNameplate(ctx, state);

  ctx.restore();
}
