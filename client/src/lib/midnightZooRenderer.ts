/**
 * 《404 午夜动物园 · 守则怪谈漫游》 Crisp 640x360 Pixel Canvas Renderer
 * Strictly zero canvas blur filters — all moonlight, flickering 404 neon tubes,
 * luminous clover fireflies, starlight whale holograms, and sunrise rays are
 * composed with crisp integer pixel art, stepped bevels, layered translucent
 * shapes, and offscreen visibility masks.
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
import type { StoryActorPose, StoryEmoteId, StoryRenderActor } from './storyTheaterTypes';
import type { ZooActorSpecies, ZooStageCue, ZooZoneId } from './midnightZooScript';

export const ZOO_W = 640;
export const ZOO_H = 360;
export const ZOO_FLOOR_Y = 278;

const OUTLINE = '#120b1e';

export interface ZooRenderActor {
  id: string;
  name: string;
  title: string;
  species: ZooActorSpecies;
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

export interface ZooRenderHotspot {
  id: string;
  kind: 'clue' | 'staff';
  x: number;
  y: number;
  w: number;
  h: number;
  emoji: string;
  label: string;
  completed: boolean;
}

export interface ZooGateIndicator {
  side: 'left' | 'right';
  label: string;
  highlight?: boolean;
  locked?: boolean;
}

export interface ZooRenderState {
  zoneId: ZooZoneId;
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  character: CharacterConfig;
  playerHopY: number;
  playerSpeaking: boolean;
  playerName: string;
  actors: ZooRenderActor[];
  /** Empty during cutscenes so floating speech bubbles stay 100% unobstructed */
  hotspots: ZooRenderHotspot[];
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  walkTargetX: number | null;
  gates: ZooGateIndicator[];
  staffRoomUnlocked: boolean;
  projectorLit: boolean;
  stageCue: ZooStageCue;
  dawnProgress: number; // 0..1
}

// Cached offscreen moonlight mask canvas (640x360, zero per-frame allocation)
let cachedZooMask: HTMLCanvasElement | null = null;
function getZooMaskCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedZooMask) {
    cachedZooMask = document.createElement('canvas');
    cachedZooMask.width = ZOO_W;
    cachedZooMask.height = ZOO_H;
  }
  return cachedZooMask;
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

function drawMoonlitSky(
  ctx: CanvasRenderingContext2D,
  time: number,
  dawn: number,
  moonX: number,
  moonY: number,
  skyH = 210
) {
  const bands = 10;
  const bandH = Math.ceil(skyH / bands);
  for (let i = 0; i < bands; i++) {
    const f = i / (bands - 1);
    const nightCol: [number, number, number] = [
      lerpNum(8, 22, f),
      lerpNum(14, 34, f),
      lerpNum(36, 68, f),
    ];
    const dawnCol: [number, number, number] = [
      lerpNum(82, 252, f),
      lerpNum(74, 188, f),
      lerpNum(144, 146, f),
    ];
    ctx.fillStyle = lerpRgb(nightCol, dawnCol, dawn);
    ctx.fillRect(0, i * bandH, ZOO_W, bandH + 1);
  }

  // Twinkling pixel stars (fade softly at sunrise)
  if (dawn < 0.85) {
    const starFade = 1 - dawn * 0.9;
    for (let i = 0; i < 38; i++) {
      const sx = Math.floor(hash2d(i * 13, 7) * (ZOO_W - 16)) + 8;
      const sy = Math.floor(hash2d(i * 29, 31) * (skyH - 42)) + 8;
      const tw = 0.4 + 0.6 * Math.sin(time * (2.2 + (i % 4) * 0.6) + i * 1.9);
      ctx.fillStyle = `rgba(224, 242, 254, ${(tw * 0.85 * starFade).toFixed(2)})`;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
  }

  // Luminous full/gibbous zoo moon
  const moonPulse = 0.9 + 0.1 * Math.sin(time * 1.8);
  drawLayeredGlow(ctx, moonX, moonY, 44 * moonPulse, 44 * moonPulse, 186, 230, 253, 0.24 * (1 - dawn * 0.5), 4);
  ctx.fillStyle = dawn > 0.5 ? '#fef3c7' : '#e0f2fe';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = dawn > 0.5 ? '#fde68a' : '#bae6fd';
  ctx.fillRect(moonX - 7, moonY - 5, 5, 4);
  ctx.fillRect(moonX + 3, moonY + 2, 6, 5);
  ctx.fillRect(moonX - 3, moonY + 6, 4, 3);
}

function drawStoneTiles(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  bw = 26,
  bh = 14
) {
  const mortar = shadeHex(base, -0.34);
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
      const v = hash2d(px0 + 47, py * 5);
      const col = v > 0.65 ? hi : v < 0.28 ? sh : base;
      rect(ctx, bx, py + 1, rw, rh, col);
      rect(ctx, bx, py + 1, rw, 1, shadeHex(col, 0.14));
    }
    row += 1;
  }
}

function drawParkLamp(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, tint: 'warm' | 'cyan' = 'warm') {
  // Vintage wrought-iron zoo lamp post
  rect(ctx, x - 3, y + 66, 7, 6, '#1e293b');
  rect(ctx, x - 2, y + 8, 4, 60, '#334155');
  rect(ctx, x - 1, y + 8, 1, 60, '#64748b');
  bevelRect(ctx, x - 7, y, 14, 12, '#1e293b', '#090d16');
  const fl = 0.88 + 0.12 * Math.sin(time * 6.5 + x * 0.1);
  const bulbCol = tint === 'cyan' ? '#7dd3fc' : '#fef08a';
  rect(ctx, x - 4, y + 3, 8, 6, bulbCol);
  rect(ctx, x - 2, y + 4, 4, 4, '#ffffff');
  if (tint === 'cyan') {
    drawLayeredGlow(ctx, x, y + 6, 36 * fl, 30 * fl, 56, 189, 248, 0.25 * fl, 4);
    drawLightCone(ctx, x, y + 12, 16, 84, 96, 125, 211, 252, 0.12 * fl);
  } else {
    drawLayeredGlow(ctx, x, y + 6, 36 * fl, 30 * fl, 251, 191, 36, 0.26 * fl, 4);
    drawLightCone(ctx, x, y + 12, 16, 84, 96, 253, 224, 128, 0.13 * fl);
  }
}

// ============================================================================
// Bespoke Koi-Density Furry Zoo Cast Renderer (100% Biological Consistency!)
// ============================================================================

function drawZooBespokeActorBody(
  ctx: CanvasRenderingContext2D,
  actor: ZooRenderActor,
  time: number
) {
  // Owl Director delegates to the existing authentic horned-owl rig in storyTheaterActors!
  if (actor.species === 'owl_director') {
    const owlBridge: StoryRenderActor = {
      id: actor.id,
      name: actor.name,
      title: actor.title,
      species: 'owl_teacher',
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
    drawKoiActorBody(ctx, owlBridge, time);
    return;
  }

  const seed = actor.id.length * 1.7 + actor.name.charCodeAt(0) * 0.03;
  const dir: -1 | 1 = actor.facing === 'right' ? 1 : -1;
  const vx = actor.vx ?? 0;
  const isWalking = actor.walking || Math.abs(vx) > 12;
  const walkCycle = isWalking ? Math.sin(time * 12 + seed) : 0;
  const walkBob = isWalking
    ? Math.abs(Math.sin(time * 12 + seed)) * 3.1
    : Math.sin(time * 2.8 + seed) * 0.85;
  const totalLift = actor.hopOffset + walkBob;
  const sy = actor.squashY ?? 1;
  const sx = 1 / Math.sqrt(clamp(sy, 0.8, 1.25));
  const rx = Math.round(actor.x);
  const ry = Math.round(actor.y);
  const headY = -44;
  const eyeShift = dir * 2;
  const blink = (time + seed * 1.9) % 4.6 > 4.44;
  const talkingOpen = Boolean(actor.isSpeaking) && Math.floor(time * 10) % 2 === 0;

  // 1. Contact shadow
  const liftScale = clamp(1 - Math.max(0, totalLift) * 0.016, 0.7, 1.05);
  ctx.fillStyle = 'rgba(10, 8, 26, 0.44)';
  ctx.beginPath();
  ctx.ellipse(rx, ry + 2, 15 * liftScale, 4.6 * liftScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Speaking golden/moonlight ground aura
  if (actor.isSpeaking) {
    const pulse = 0.88 + 0.12 * Math.sin(time * 5.2);
    drawLayeredGlow(ctx, rx, ry + 2, 23 * pulse, 8 * pulse, 56, 189, 248, 0.36, 3);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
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

  // ---- SPECIES 1: 树懒检票员「慢拍」 (Sloth Clerk) ----
  if (actor.species === 'sloth_clerk') {
    const fur = '#9c7e65';
    const furDark = '#785d47';
    const furLight = '#c4a88e';
    const mask = '#f5e8d6';
    const patch = '#4a3222';
    const vest = actor.outfitColor || '#1e3a5f';

    // Sturdy sloth legs & shoes
    outlinedRect(ctx, -7, -9 + Math.min(0, legL), 5, 9, '#1e293b', OUTLINE);
    outlinedRect(ctx, 2, -9 + Math.min(0, legR), 5, 9, '#1e293b', OUTLINE);

    // Torso: midnight-navy ticket uniform vest + brass buttons + crisp shirt
    roundedPixelRect(ctx, -10, -24, 20, 16, vest, OUTLINE, '#3b6ea5', '#0f233d');
    rect(ctx, -3, -23, 6, 14, '#f8fafc'); // white shirt strip
    rect(ctx, -1, -21, 2, 6, '#f59e0b'); // golden bow/tie
    rect(ctx, -5, -18, 2, 2, '#fbbf24');
    rect(ctx, 3, -18, 2, 2, '#fbbf24');

    // Cozy long sloth arms with iconic 3 curved pale claws!
    const waveLift = actor.pose === 'wave' ? -10 : 0;
    const armSwing = Math.round(walkCycle * 2.5);
    // Back arm
    outlinedRect(ctx, -14, -22 + armSwing, 5, 13, fur, OUTLINE, furLight);
    rect(ctx, -14, -9 + armSwing, 5, 3, '#e2e8f0'); // 3 little claws
    px(ctx, -13, -8 + armSwing, OUTLINE);
    px(ctx, -11, -8 + armSwing, OUTLINE);
    // Front arm (holds ticket or waves)
    outlinedRect(ctx, 9, -22 - armSwing + waveLift, 5, 13, fur, OUTLINE, furLight);
    rect(ctx, 9, -9 - armSwing + waveLift, 5, 3, '#e2e8f0');
    if (actor.pose === 'hold_envelope') {
      outlinedRect(ctx, dir > 0 ? 11 : -19, -18, 9, 6, '#38bdf8', OUTLINE, '#e0f2fe');
      rect(ctx, dir > 0 ? 13 : -17, -16, 4, 2, '#fef08a');
    }

    // Sloth shaggy rounded head (flat-topped cozy sloth silhouette, no tall ears!)
    roundedPixelRect(ctx, -13, headY + 1, 26, 21, fur, OUTLINE, furLight, furDark);
    // Shaggy cheek fur tufts
    rect(ctx, -15, headY + 9, 3, 7, fur);
    rect(ctx, 12, headY + 9, 3, 7, fur);
    // Iconic cream sloth face mask
    rect(ctx, -10, headY + 5, 20, 14, mask);
    rect(ctx, -8, headY + 3, 16, 3, mask);
    // Iconic dark chocolate teardrop sloth eye-patches!
    rect(ctx, -10 + eyeShift, headY + 7, 6, 6, patch);
    rect(ctx, -11 + eyeShift, headY + 10, 3, 3, patch);
    rect(ctx, 4 + eyeShift, headY + 7, 6, 6, patch);
    rect(ctx, 8 + eyeShift, headY + 10, 3, 3, patch);

    // Gentle sleepy half-lidded sloth eyes
    if (blink) {
      rect(ctx, -8 + eyeShift, headY + 10, 4, 1, '#fef3c7');
      rect(ctx, 4 + eyeShift, headY + 10, 4, 1, '#fef3c7');
    } else {
      rect(ctx, -8 + eyeShift, headY + 9, 3, 3, '#0f172a');
      rect(ctx, -8 + eyeShift, headY + 9, 1, 1, '#ffffff');
      rect(ctx, 5 + eyeShift, headY + 9, 3, 3, '#0f172a');
      rect(ctx, 5 + eyeShift, headY + 9, 1, 1, '#ffffff');
    }
    // Cute round sloth button nose & serene smile
    rect(ctx, -2 + eyeShift, headY + 12, 4, 3, '#2d1b12');
    px(ctx, -1 + eyeShift, headY + 12, '#785d47');
    if (talkingOpen) {
      rect(ctx, -2 + eyeShift, headY + 16, 4, 2, '#e11d48');
    } else {
      rect(ctx, -3 + eyeShift, headY + 16, 6, 1, '#4a3222');
      px(ctx, -4 + eyeShift, headY + 15, '#4a3222');
      px(ctx, 3 + eyeShift, headY + 15, '#4a3222');
    }
    // Little ticket-clerk blue visor cap with golden "404" emblem
    roundedPixelRect(ctx, -12, headY - 4, 24, 6, '#1d4ed8', OUTLINE, '#60a5fa', '#1e3a8a');
    outlinedRect(ctx, dir > 0 ? -1 : -14, headY + 1, 15, 2, '#1e3a8a', OUTLINE);
    rect(ctx, -3, headY - 2, 6, 2, '#fde047');
  }

  // ---- SPECIES 2: 蓝衣导游梅花鹿「青苔」 (Sika Deer Guide) ----
  else if (actor.species === 'sika_deer') {
    const fur = '#c8854c';
    const furDark = '#995f30';
    const furLight = '#e8b382';
    const cream = '#fef3e2';
    const cape = actor.outfitColor || '#0284c7';

    // Fluffy white-tipped sika deer tail
    const tw = Math.round(Math.sin(time * 5 + seed) * 1.5);
    outlinedRect(ctx, tdir * 9 - 2, -16 + tw, 6, 6, fur, OUTLINE, '#ffffff');
    rect(ctx, tdir * 10 - 1, -15 + tw, 4, 3, '#ffffff');

    // Slender deer legs & neat dark hooves/boots
    outlinedRect(ctx, -6, -9 + Math.min(0, legL), 4, 9, '#1e293b', OUTLINE);
    outlinedRect(ctx, 2, -9 + Math.min(0, legR), 4, 9, '#1e293b', OUTLINE);

    // Blue zoo guide capelet & pleated skirt
    roundedPixelRect(ctx, -9, -24, 18, 16, cape, OUTLINE, '#38bdf8', '#0369a1');
    rect(ctx, -10, -14, 20, 6, '#0369a1');
    rect(ctx, -9, -10, 18, 1, '#bae6fd'); // crisp white-blue trim
    // Gleaming BLUE PINECONE GUIDE BADGE on chest!
    outlinedRect(ctx, dir > 0 ? 1 : -5, -21, 5, 6, '#38bdf8', '#0c4a6e', '#e0f2fe');
    px(ctx, dir > 0 ? 3 : -3, -19, '#ffffff');

    // Arms
    const waveLift = actor.pose === 'wave' ? -9 : 0;
    outlinedRect(ctx, -12, -22 + Math.round(walkCycle * 2), 4, 11, cape, OUTLINE, '#38bdf8');
    outlinedRect(ctx, 8, -22 - Math.round(walkCycle * 2) + waveLift, 4, 11, cape, OUTLINE, '#38bdf8');

    // Branching Caramel Antlers (drawn cleanly above crown!)
    const antlerCol = '#78350f';
    const antlerHi = '#b45309';
    // Left antler branch
    outlinedRect(ctx, -10, headY - 11, 3, 12, antlerCol, OUTLINE, antlerHi);
    outlinedRect(ctx, -15, headY - 13, 5, 3, antlerCol, OUTLINE, antlerHi);
    outlinedRect(ctx, -8, headY - 15, 3, 5, antlerCol, OUTLINE, antlerHi);
    // Right antler branch + tiny glowing clover leaf!
    outlinedRect(ctx, 7, headY - 11, 3, 12, antlerCol, OUTLINE, antlerHi);
    outlinedRect(ctx, 10, headY - 13, 5, 3, antlerCol, OUTLINE, antlerHi);
    outlinedRect(ctx, 5, headY - 15, 3, 5, antlerCol, OUTLINE, antlerHi);
    rect(ctx, 13, headY - 15, 3, 2, '#4ade80'); // moss-clover leaf on antler!

    // Graceful pointed deer ears sticking sideways
    outlinedRect(ctx, -18, headY + 2, 7, 5, fur, OUTLINE, furLight);
    rect(ctx, -16, headY + 4, 4, 2, '#fbcfe8');
    outlinedRect(ctx, 11, headY + 2, 7, 5, fur, OUTLINE, furLight);
    rect(ctx, 12, headY + 4, 4, 2, '#fbcfe8');

    // Sculpted sika deer head
    roundedPixelRect(ctx, -12, headY + 1, 24, 21, fur, OUTLINE, furLight, furDark);
    // Creamy white sika deer spots on forehead & cheeks!
    rect(ctx, -9, headY + 3, 2, 2, cream);
    rect(ctx, -5, headY + 2, 2, 2, cream);
    rect(ctx, 4, headY + 2, 2, 2, cream);
    rect(ctx, 8, headY + 4, 2, 2, cream);
    // Soft cream muzzle
    rect(ctx, -6, headY + 12, 12, 8, cream);
    // Gentle bright emerald-hazel deer eyes
    if (blink) {
      rect(ctx, -8 + eyeShift, headY + 10, 5, 1, OUTLINE);
      rect(ctx, 3 + eyeShift, headY + 10, 5, 1, OUTLINE);
    } else {
      rect(ctx, -8 + eyeShift, headY + 7, 5, 5, OUTLINE);
      rect(ctx, -7 + eyeShift, headY + 8, 3, 3, '#059669');
      rect(ctx, -7 + eyeShift, headY + 8, 1, 1, '#ffffff');
      rect(ctx, 3 + eyeShift, headY + 7, 5, 5, OUTLINE);
      rect(ctx, 4 + eyeShift, headY + 8, 3, 3, '#059669');
      rect(ctx, 4 + eyeShift, headY + 8, 1, 1, '#ffffff');
    }
    // Rosy cheeks + cute dark deer nose
    rect(ctx, -10 + eyeShift, headY + 13, 3, 2, 'rgba(244,114,182,0.55)');
    rect(ctx, 7 + eyeShift, headY + 13, 3, 2, 'rgba(244,114,182,0.55)');
    rect(ctx, -2 + eyeShift, headY + 13, 4, 2, '#29170a');
    if (talkingOpen) {
      rect(ctx, -2 + eyeShift, headY + 16, 4, 2, '#f43f5e');
    } else {
      rect(ctx, -2 + eyeShift, headY + 16, 4, 1, '#7c2d12');
    }
  }

  // ---- SPECIES 3: 海豚馆员「蔚蓝」 (Dolphin Aquarium Keeper) ----
  else if (actor.species === 'dolphin_keeper') {
    const skin = '#60a5fa';
    const skinDark = '#2563eb';
    const skinLight = '#bae6fd';
    const belly = '#f0f9ff';
    const suit = actor.outfitColor || '#0369a1';

    // Sleek animated dolphin tail fluke swaying behind!
    const tw = Math.sin(time * 6.2 + seed) * 2.5;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(tdir * 7, -13);
    ctx.quadraticCurveTo(tdir * 15, -12 + tw * 0.5, tdir * 19, -16 + tw);
    ctx.stroke();
    ctx.strokeStyle = skin;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tdir * 7, -13);
    ctx.quadraticCurveTo(tdir * 15, -12 + tw * 0.5, tdir * 19, -16 + tw);
    ctx.stroke();
    // Tail fluke crescent
    outlinedRect(ctx, tdir * 19 - 2, -21 + Math.round(tw), 5, 10, skin, OUTLINE, skinLight);

    // Waterproof keeper boots
    outlinedRect(ctx, -7, -9 + Math.min(0, legL), 5, 9, '#0f172a', OUTLINE, '#38bdf8');
    outlinedRect(ctx, 2, -9 + Math.min(0, legR), 5, 9, '#0f172a', OUTLINE, '#38bdf8');

    // Deep-sea aquarium jumpsuit with luminous aqua wave stripe
    roundedPixelRect(ctx, -10, -24, 20, 16, suit, OUTLINE, '#38bdf8', '#0c4a6e');
    rect(ctx, -9, -15, 18, 2, '#7dd3fc');
    // Glowing water-drop emblem
    outlinedRect(ctx, -2, -22, 4, 5, '#38bdf8', '#082f49', '#e0f2fe');

    // Flipper-styled sleeves/arms
    const waveLift = actor.pose === 'wave' ? -10 : 0;
    outlinedRect(ctx, -13, -22 + Math.round(walkCycle * 2.5), 4, 11, skin, OUTLINE, skinLight);
    outlinedRect(ctx, 9, -22 - Math.round(walkCycle * 2.5) + waveLift, 4, 11, skin, OUTLINE, skinLight);

    // Sleek Dorsal Crest Fin on top of crown!
    outlinedRect(ctx, -3, headY - 7, 6, 8, skin, OUTLINE, skinLight);
    rect(ctx, -2, headY - 9, 4, 3, skinDark);

    // Smooth hydro-sleek dolphin head (no mammal ears!)
    roundedPixelRect(ctx, -12, headY + 1, 24, 21, skin, OUTLINE, skinLight, skinDark);
    // Pearl-white lower cheek & belly-tone face contour
    rect(ctx, -10, headY + 11, 20, 10, belly);
    // Cute bottlenose dolphin rostrum profile facing direction!
    outlinedRect(ctx, dir > 0 ? 8 : -15, headY + 13, 7, 5, belly, OUTLINE, '#ffffff');
    rect(ctx, dir > 0 ? 10 : -13, headY + 14, 4, 1, skinLight);

    // Sparkling cheerful navy dolphin eyes
    if (blink) {
      rect(ctx, -8 + eyeShift, headY + 10, 5, 1, OUTLINE);
      rect(ctx, 3 + eyeShift, headY + 10, 5, 1, OUTLINE);
    } else {
      rect(ctx, -8 + eyeShift, headY + 7, 5, 5, OUTLINE);
      rect(ctx, -7 + eyeShift, headY + 8, 3, 3, '#0284c7');
      rect(ctx, -7 + eyeShift, headY + 8, 2, 1, '#ffffff');
      rect(ctx, 3 + eyeShift, headY + 7, 5, 5, OUTLINE);
      rect(ctx, 4 + eyeShift, headY + 8, 3, 3, '#0284c7');
      rect(ctx, 4 + eyeShift, headY + 8, 2, 1, '#ffffff');
    }
    // Cheerful dolphin smile
    if (talkingOpen) {
      rect(ctx, -2 + eyeShift, headY + 16, 5, 2, '#f43f5e');
    } else {
      rect(ctx, -3 + eyeShift, headY + 16, 7, 1, '#0369a1');
      px(ctx, 4 + eyeShift, headY + 15, '#0369a1');
    }
  }

  // ---- SPECIES 4: 白狮守望者「金鬃」 (White Lion Watchman) ----
  else if (actor.species === 'white_lion') {
    const fur = '#f8fafc';
    const furShade = '#cbd5e1';
    const maneOuter = '#d6b77b'; // champagne pale-gold mane!
    const maneInner = '#f3e1b6';
    const cloak = actor.outfitColor || '#1e293b';

    // White lion tail with champagne-gold tuft
    const tw = Math.sin(time * 3.8 + seed) * 2.2;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(tdir * 7, -13);
    ctx.quadraticCurveTo(tdir * 14, -12 + tw * 0.5, tdir * 16, -20 + tw);
    ctx.stroke();
    ctx.strokeStyle = fur;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(tdir * 7, -13);
    ctx.quadraticCurveTo(tdir * 14, -12 + tw * 0.5, tdir * 16, -20 + tw);
    ctx.stroke();
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(tdir * 16.5, -21 + tw, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = maneOuter;
    ctx.beginPath();
    ctx.arc(tdir * 16.5, -21 + tw, 3, 0, Math.PI * 2);
    ctx.fill();

    // Boots
    outlinedRect(ctx, -7, -9 + Math.min(0, legL), 5, 9, '#0f172a', OUTLINE);
    outlinedRect(ctx, 2, -9 + Math.min(0, legR), 5, 9, '#0f172a', OUTLINE);

    // Regal night-watch cloak with silver-gold lion clasp
    roundedPixelRect(ctx, -11, -24, 22, 16, cloak, OUTLINE, '#475569', '#0f172a');
    rect(ctx, -9, -23, 18, 3, '#334155');
    outlinedRect(ctx, -3, -22, 6, 4, '#fde047', '#78350f', '#ffffff');

    // Arms
    const waveLift = actor.pose === 'wave' ? -10 : 0;
    outlinedRect(ctx, -14, -22 + Math.round(walkCycle * 2.5), 4, 12, cloak, OUTLINE, '#475569');
    outlinedRect(ctx, 10, -22 - Math.round(walkCycle * 2.5) + waveLift, 4, 12, cloak, OUTLINE, '#475569');

    // Lush Scalloped Champagne-Gold White-Lion Mane!
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(0, headY + 11, 19.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = maneOuter;
    ctx.beginPath();
    ctx.arc(0, headY + 11, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = maneInner;
    ctx.beginPath();
    ctx.arc(0, headY + 10, 15.8, 0, Math.PI * 2);
    ctx.fill();

    // Rounded snow-white lion ears
    outlinedRect(ctx, -13, headY - 3, 6, 6, fur, OUTLINE, '#ffffff');
    rect(ctx, -11, headY - 1, 3, 3, '#fbcfe8');
    outlinedRect(ctx, 7, headY - 3, 6, 6, fur, OUTLINE, '#ffffff');
    rect(ctx, 8, headY - 1, 3, 3, '#fbcfe8');

    // Snow-white feline face
    roundedPixelRect(ctx, -12, headY + 1, 24, 20, fur, OUTLINE, '#ffffff', furShade);
    // Warm amber-gold lion eyes & bold brows
    rect(ctx, -9 + eyeShift, headY + 5, 6, 2, '#92400e');
    rect(ctx, 3 + eyeShift, headY + 5, 6, 2, '#92400e');
    if (blink) {
      rect(ctx, -8 + eyeShift, headY + 10, 5, 1, OUTLINE);
      rect(ctx, 3 + eyeShift, headY + 10, 5, 1, OUTLINE);
    } else {
      rect(ctx, -8 + eyeShift, headY + 7, 5, 5, OUTLINE);
      rect(ctx, -7 + eyeShift, headY + 8, 3, 3, '#d97706');
      rect(ctx, -7 + eyeShift, headY + 8, 1, 1, '#fef9c3');
      rect(ctx, 3 + eyeShift, headY + 7, 5, 5, OUTLINE);
      rect(ctx, 4 + eyeShift, headY + 8, 3, 3, '#d97706');
      rect(ctx, 4 + eyeShift, headY + 8, 1, 1, '#fef9c3');
    }
    // Dignified feline lion nose & confident grin
    rect(ctx, -2 + eyeShift, headY + 13, 5, 2, '#475569');
    if (talkingOpen) {
      rect(ctx, -2 + eyeShift, headY + 16, 4, 3, '#e11d48');
    } else {
      rect(ctx, -3 + eyeShift, headY + 16, 6, 1, '#334155');
    }
  }

  ctx.restore();
}

function drawZooActorOverlay(ctx: CanvasRenderingContext2D, actor: ZooRenderActor, time: number) {
  // Reuse the crisp Koi-Density emote bubble & stepped nameplate pill (with proper headroom for antlers/fins)
  const overlayBridge: StoryRenderActor = {
    id: actor.id,
    name: actor.name,
    title: actor.title,
    species:
      actor.species === 'owl_director'
        ? 'owl_teacher'
        : actor.species === 'sika_deer'
          ? 'angora_bunny' // Gives extra tall headroom for antlers!
          : actor.species === 'dolphin_keeper'
            ? 'peacock_fiance' // Extra headroom for dorsal fin!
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
// Zone 1: gate_plaza (一区 · 午夜检票大厅)
// ============================================================================

function drawGatePlazaZone(ctx: CanvasRenderingContext2D, state: ZooRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  drawMoonlitSky(ctx, t, dawn, 118, 56, 210);

  // Distant moonlit cypress & willow park skyline
  const treeCol = lerpRgb([14, 24, 46], [54, 62, 86], dawn);
  for (let tx = 0; tx < ZOO_W; tx += 34) {
    const th = 36 + Math.floor(hash2d(tx, 9) * 34);
    ctx.fillStyle = treeCol;
    ctx.beginPath();
    ctx.arc(tx + 14, 198 - th * 0.45, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wrought-iron perimeter zoo fence
  rect(ctx, 0, 174, ZOO_W, 84, '#111827');
  for (let fx = 8; fx < ZOO_W; fx += 14) {
    rect(ctx, fx, 148, 2, 110, '#334155');
    rect(ctx, fx - 1, 145, 4, 3, '#64748b');
  }
  rect(ctx, 0, 158, ZOO_W, 3, '#475569');
  rect(ctx, 0, 236, ZOO_W, 3, '#475569');

  // Grand "404 午夜动物园" Flickering Neon Entrance Arch! (x = 136..384)
  bevelRect(ctx, 144, 94, 22, 164, '#334155', '#0f172a');
  bevelRect(ctx, 354, 94, 22, 164, '#334155', '#0f172a');
  // Ornate arch crossbeam
  bevelRect(ctx, 134, 62, 252, 38, '#1e293b', '#090d16');
  rect(ctx, 140, 66, 240, 30, '#0f172a');

  // Flickering Cyan/Amber Neon "404 午夜动物园" Signboard!
  const neonJitter = Math.sin(t * 23) * Math.sin(t * 7.3) > 0.78 ? 0.52 : 1.0;
  const cueBoost = state.stageCue === 'neon_flicker' ? 1.15 : 1.0;
  drawLayeredGlow(ctx, 260, 81, 108, 24, 56, 189, 248, 0.24 * neonJitter * cueBoost, 4);
  ctx.save();
  ctx.font = '900 13px "Microsoft YaHei", "PingFang SC", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = neonJitter > 0.7 ? '#38bdf8' : '#0284c7';
  ctx.fillText('🦁 404 午夜动物园', 260, 81);
  ctx.fillStyle = neonJitter > 0.7 ? '#e0f2fe' : '#7dd3fc';
  ctx.fillText('🦁 404 午夜动物园', 260, 80);
  ctx.restore();

  // Hanging Moonlit Festoon Bulbs along the arch
  for (let bx = 152; bx <= 368; bx += 24) {
    const glow = 0.75 + 0.25 * Math.sin(t * 4 + bx * 0.2);
    rect(ctx, bx, 100, 3, 4, '#fef08a');
    drawLayeredGlow(ctx, bx + 1, 102, 10, 8, 251, 191, 36, 0.22 * glow, 2);
  }

  // Weathered Wooden 《游客守则告示牌》 (x = 240..314)
  rect(ctx, 252, 206, 6, 52, '#4a2e1b');
  rect(ctx, 298, 206, 6, 52, '#4a2e1b');
  bevelRect(ctx, 238, 146, 78, 66, '#5c3a21', '#1a0e07');
  rect(ctx, 244, 152, 66, 54, '#3d2515');
  // Pinned cream & blue rule sheets!
  bevelRect(ctx, 249, 157, 28, 36, '#fef3c7', '#78350f');
  rect(ctx, 253, 163, 20, 2, '#92400e');
  rect(ctx, 253, 169, 16, 1, '#92400e');
  rect(ctx, 253, 174, 18, 1, '#92400e');
  rect(ctx, 253, 179, 14, 1, '#92400e');
  // Blue pinecone addendum note!
  bevelRect(ctx, 280, 162, 24, 30, '#e0f2fe', '#0369a1');
  rect(ctx, 286, 168, 12, 2, '#0284c7');
  rect(ctx, 289, 174, 6, 8, '#38bdf8');
  // Tiny overhead brass board lamp
  rect(ctx, 272, 140, 12, 5, '#b88d42');
  drawLayeredGlow(ctx, 278, 168, 42, 34, 254, 240, 138, 0.2, 3);

  // Cozy Vintage Ticket Booth on Right (for Sloth Clerk 慢拍, x = 448..548)
  bevelRect(ctx, 456, 138, 92, 120, '#1e3a5f', '#0a1426');
  bevelRect(ctx, 448, 126, 108, 14, '#0f294a', '#060e1a');
  // Glowing warm glass booth window
  bevelRect(ctx, 466, 150, 72, 52, '#fef08a', '#0f172a');
  rect(ctx, 470, 154, 64, 44, '#fde68a');
  rect(ctx, 474, 184, 56, 14, '#78350f'); // warm desk inside booth
  drawLayeredGlow(ctx, 502, 176, 56, 42, 251, 191, 36, 0.24, 4);
  // Brass turnstile beside booth
  bevelRect(ctx, 396, 214, 12, 44, '#64748b', '#0f172a');
  rect(ctx, 388, 224, 28, 3, '#eab308');

  // Park Lamps & Moonlit Cobblestone Plaza
  drawParkLamp(ctx, 92, 142, t, 'warm');
  drawParkLamp(ctx, 578, 142, t, 'cyan');
  drawStoneTiles(ctx, 0, 258, ZOO_W, 60, '#273248', 28, 14);
}

// ============================================================================
// Zone 2: rabbit_deer_lane (二区 · 兔鹿林荫小径)
// ============================================================================

function drawRabbitDeerLaneZone(ctx: CanvasRenderingContext2D, state: ZooRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  drawMoonlitSky(ctx, t, dawn, 488, 52, 190);

  // Lush Moonlit Forest Canopy Silhouettes
  const canopyBack = lerpRgb([11, 28, 38], [32, 64, 62], dawn);
  const canopyMid = lerpRgb([16, 44, 52], [44, 88, 72], dawn);
  for (let cx = 0; cx < ZOO_W + 40; cx += 56) {
    ctx.fillStyle = canopyBack;
    ctx.beginPath();
    ctx.arc(cx, 122 + Math.sin(cx) * 14, 48, 0, Math.PI * 2);
    ctx.fill();
  }
  // Wooden tree trunks framing the lane
  for (const tx of [74, 284, 536]) {
    bevelRect(ctx, tx, 64, 18, 194, '#36231a', '#140c08');
    ctx.fillStyle = canopyMid;
    ctx.beginPath();
    ctx.arc(tx + 9, 64, 52, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rolling Moonlit Glowing Clover Meadow! (y = 176..258)
  rect(ctx, 0, 184, ZOO_W, 74, '#133a38');
  rect(ctx, 0, 206, ZOO_W, 52, '#184b44');
  // Luminous cyan-mint clover tufts & shy little hopping moonlit bunnies!
  for (let i = 0; i < 36; i++) {
    const cx = 14 + ((i * 39) % (ZOO_W - 28));
    const cy = 194 + ((i * 19) % 56);
    const sway = Math.round(Math.sin(t * 2.6 + i) * 1.2);
    rect(ctx, cx + sway, cy, 4, 2, '#34d399');
    rect(ctx, cx + 1 + sway, cy - 2, 2, 2, '#a7f3d0');
  }
  // Cute tiny background white rabbits peeking & bobbing in the clover meadow!
  for (const bx of [136, 404, 514]) {
    const hop = Math.max(0, Math.sin(t * 3.2 + bx * 0.04)) * 5;
    const by = Math.round(230 - hop);
    rect(ctx, bx, by, 8, 6, '#f8fafc'); // body
    rect(ctx, bx + 5, by - 4, 5, 5, '#f8fafc'); // head
    rect(ctx, bx + 6, by - 9, 2, 5, '#e2e8f0'); // tall ears
    rect(ctx, bx + 9, by - 8, 2, 4, '#e2e8f0');
    px(ctx, bx + 9, by - 2, '#0f172a');
  }

  // Wooden Zoo Map Signpost with Altered Map (x = 174..234)
  rect(ctx, 201, 200, 6, 58, '#4a2e1b');
  bevelRect(ctx, 174, 150, 60, 54, '#5c3a21', '#1a0e07');
  rect(ctx, 179, 155, 50, 44, '#fef3c7');
  // Mini map routes
  rect(ctx, 184, 166, 40, 2, '#64748b');
  rect(ctx, 198, 160, 2, 30, '#64748b');
  // Tiny blue whale icon crossed out with bold red ink X!
  rect(ctx, 207, 174, 14, 8, '#38bdf8');
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(205, 172);
  ctx.lineTo(223, 184);
  ctx.moveTo(223, 172);
  ctx.lineTo(205, 184);
  ctx.stroke();

  // Sparkling Dropped Silver-Blue Pinecone Brooch in the clover! (x = 344, y = 248)
  const glint = 0.65 + 0.35 * Math.sin(t * 5.8);
  drawLayeredGlow(ctx, 344, 248, 18 * glint, 12 * glint, 56, 189, 248, 0.36 * glint, 3);
  outlinedRect(ctx, 339, 243, 10, 10, '#cbd5e1', OUTLINE, '#ffffff');
  rect(ctx, 341, 245, 6, 6, '#38bdf8');
  px(ctx, 343, 246, '#ffffff');

  // Park Lamps & Firefly-lit Gravel Footpath
  drawParkLamp(ctx, 120, 142, t, 'cyan');
  drawParkLamp(ctx, 434, 142, t, 'warm');
  drawStoneTiles(ctx, 0, 258, ZOO_W, 60, '#293746', 24, 14);

  // Drifting golden-cyan fireflies
  for (let f = 0; f < 16; f++) {
    const fx = 36 + ((f * 43 + Math.sin(t * 0.8 + f) * 24) % (ZOO_W - 72));
    const fy = 128 + ((f * 27 + Math.cos(t * 1.1 + f * 1.7) * 18) % 118);
    const pulse = 0.4 + 0.6 * Math.sin(t * 4.5 + f * 2.1);
    ctx.fillStyle = f % 2 === 0
      ? `rgba(167, 243, 208, ${pulse.toFixed(2)})`
      : `rgba(125, 211, 252, ${pulse.toFixed(2)})`;
    ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
  }
}

// ============================================================================
// Zone 3: whale_aquarium (三区 · 幽蓝鲸鱼水族馆)
// ============================================================================

function drawWhaleAquariumZone(ctx: CanvasRenderingContext2D, state: ZooRenderState) {
  const t = state.time;

  // Sleek dark marine gallery ceiling & steel framing
  rect(ctx, 0, 0, ZOO_W, 38, '#071022');
  for (let rx = 24; rx < ZOO_W; rx += 92) {
    bevelRect(ctx, rx, 0, 12, 38, '#132645', '#040914');
  }

  // Giant Floor-to-Ceiling Panoramic Deep-Blue Aquarium Glass Tank! (x = 46..594, y = 38..228)
  bevelRect(ctx, 42, 34, 556, 198, '#1e3a5f', '#040b18');
  ctx.save();
  ctx.beginPath();
  ctx.rect(48, 40, 544, 186);
  ctx.clip();

  // Luminous abyssal blue water gradient bands
  const waterBands = 10;
  const wbH = Math.ceil(186 / waterBands);
  for (let i = 0; i < waterBands; i++) {
    const f = i / (waterBands - 1);
    ctx.fillStyle = lerpRgb([14, 68, 128], [6, 26, 62], f);
    ctx.fillRect(48, 40 + i * wbH, 544, wbH + 1);
  }

  // Animated underwater caustic light shafts from above!
  for (let r = 0; r < 6; r++) {
    const sway = Math.sin(t * 1.1 + r * 1.4) * 18;
    const rx = 92 + r * 92 + sway;
    drawLightCone(ctx, rx, 40, 26, 78, 186, 125, 211, 252, 0.14, 14);
  }

  // Majestic Gliding Holographic Starlight Whale Silhouette!
  const whaleX = ((t * 22 + 240) % 680) - 60 + 48;
  const whaleY = 122 + Math.sin(t * 1.3) * 10;
  const cueGlow = state.stageCue === 'whale_pulse' ? 1.45 : 1.0;

  drawLayeredGlow(ctx, whaleX, whaleY, 108, 42, 56, 189, 248, 0.24 * cueGlow, 4);
  // Crisp layered pixel-smooth translucent starlight whale body
  ctx.fillStyle = `rgba(125, 211, 252, ${(0.42 * Math.min(1.4, cueGlow)).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(whaleX, whaleY, 76, 24, -0.04, 0, Math.PI * 2);
  ctx.fill();
  // Head & gentle belly glow
  ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
  ctx.beginPath();
  ctx.ellipse(whaleX + 28, whaleY + 5, 36, 12, 0.04, 0, Math.PI * 2);
  ctx.fill();
  // Sweeping animated whale tail fluke
  const tailBeat = Math.sin(t * 2.8) * 9;
  ctx.fillStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.beginPath();
  ctx.moveTo(whaleX - 66, whaleY);
  ctx.lineTo(whaleX - 104, whaleY - 18 + tailBeat);
  ctx.lineTo(whaleX - 94, whaleY + tailBeat * 0.4);
  ctx.lineTo(whaleX - 104, whaleY + 18 + tailBeat);
  ctx.closePath();
  ctx.fill();
  // Pectoral fin
  ctx.beginPath();
  ctx.moveTo(whaleX + 12, whaleY + 12);
  ctx.lineTo(whaleX - 12, whaleY + 34);
  ctx.lineTo(whaleX + 22, whaleY + 18);
  ctx.closePath();
  ctx.fill();
  // Glowing starlight constellation speckles across the whale's back!
  for (let s = 0; s < 14; s++) {
    const sx = whaleX - 48 + s * 8;
    const sy = whaleY - 8 + Math.sin(s * 1.9) * 10;
    const tw = 0.5 + 0.5 * Math.sin(t * 5 + s * 1.3);
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.9 * tw).toFixed(2)})`;
    ctx.fillRect(Math.round(sx), Math.round(sy), s % 3 === 0 ? 2 : 1, s % 3 === 0 ? 2 : 1);
  }
  // Gentle starlight whale eye
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(Math.round(whaleX + 54), Math.round(whaleY - 2), 3, 3);

  // Shimmering school of tiny silver aquarium fish
  for (let f = 0; f < 10; f++) {
    const fx = 580 - (((t * (24 + (f % 3) * 8) + f * 58) % 560));
    const fy = 74 + (f * 17) % 120 + Math.sin(t * 3 + f) * 3;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.fillRect(Math.round(fx), Math.round(fy), 5, 2);
    ctx.fillRect(Math.round(fx) + 5, Math.round(fy) - 1, 2, 4);
  }

  // Rising luminous pixel bubbles
  for (let b = 0; b < 24; b++) {
    const bx = 64 + ((b * 37) % 512) + Math.sin(t * 2 + b) * 4;
    const by = 224 - (((t * (18 + (b % 4) * 6) + b * 23) % 184));
    const sz = b % 4 === 0 ? 3 : 2;
    ctx.fillStyle = 'rgba(224, 242, 254, 0.68)';
    ctx.fillRect(Math.round(bx), Math.round(by), sz, sz);
  }

  // Glass reflection streaks & steel mullion dividers
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.fillRect(184, 40, 6, 186);
  ctx.fillRect(424, 40, 6, 186);
  rect(ctx, 226, 40, 5, 186, '#0f223d');
  rect(ctx, 412, 40, 5, 186, '#0f223d');

  ctx.restore();

  // Observation Deck Railing & Luminous 《水族馆检修日志》 Console (x = 250..326)
  rect(ctx, 0, 232, ZOO_W, 26, '#0e1b33');
  for (let rx = 32; rx < ZOO_W - 20; rx += 48) {
    rect(ctx, rx, 224, 3, 34, '#334155');
  }
  rect(ctx, 24, 224, ZOO_W - 48, 3, '#64748b');

  // Illuminated Maintenance Console & Open Waterproof Logbook
  bevelRect(ctx, 256, 206, 64, 52, '#1e293b', '#090d16');
  bevelRect(ctx, 262, 200, 52, 12, '#0284c7', '#082f49');
  rect(ctx, 268, 203, 24, 6, '#e0f2fe'); // open logbook pages
  rect(ctx, 296, 203, 12, 6, '#38bdf8'); // glowing status screen
  drawLayeredGlow(ctx, 288, 206, 38, 24, 56, 189, 248, 0.28, 3);

  // Dark Reflective Ocean-Tile Gallery Floor
  drawStoneTiles(ctx, 0, 258, ZOO_W, 60, '#13223b', 32, 14);
  // Soft cyan water glow reflected on floor
  drawLayeredGlow(ctx, 320, 274, 220, 22, 56, 189, 248, 0.14, 3);
}

// ============================================================================
// Zone 4: lion_statue_square (四区 · 白狮石雕广场)
// ============================================================================

function drawLionStatueSquareZone(ctx: CanvasRenderingContext2D, state: ZooRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  drawMoonlitSky(ctx, t, dawn, 320, 48, 194);

  // Ornamental stone plaza balustrade wall
  rect(ctx, 0, 178, ZOO_W, 80, '#1c2436');
  drawStoneTiles(ctx, 0, 186, ZOO_W, 72, '#2a3347', 24, 14);
  bevelRect(ctx, 0, 176, ZOO_W, 8, '#475569', '#0f172a');

  // Moon-Reflecting Central Fountain Silhouette (x = 290..356)
  bevelRect(ctx, 296, 206, 54, 50, '#64748b', '#1e293b');
  rect(ctx, 302, 212, 42, 8, '#7dd3fc');
  // Animated sparkling water jet!
  for (let d = 0; d < 6; d++) {
    const p = (t * 2.2 + d * 0.17) % 1;
    const dx = 323 + Math.sin(d * 2.3) * p * 14;
    const dy = 210 - Math.sin(p * Math.PI) * 24;
    rect(ctx, Math.round(dx), Math.round(dy), 2, 2, '#e0f2fe');
  }

  // 4 Carved Marble White-Lion Statues! (One wearing the folded blue ticket!)
  const drawWhiteLionStatue = (sx: number, facingRight: boolean, hasBlueTicket: boolean) => {
    // Marble pedestal
    bevelRect(ctx, sx - 20, 214, 40, 44, '#94a3b8', '#1e293b');
    bevelRect(ctx, sx - 24, 210, 48, 6, '#cbd5e1', '#1e293b');
    // Sculpted white marble lion sitting proudly on pedestal
    const dir = facingRight ? 1 : -1;
    // Body
    roundedPixelRect(ctx, sx - 12, 186, 24, 24, '#e2e8f0', '#334155', '#ffffff', '#94a3b8');
    // Scalloped stone mane
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(sx + dir * 4, 180, 12, 0, Math.PI * 2);
    ctx.fill();
    // Lion stone head
    roundedPixelRect(ctx, sx + dir * 4 - 7, 172, 14, 13, '#f8fafc', '#334155', '#ffffff');
    px(ctx, sx + dir * 7, 177, '#475569');
    // Paws resting on pedestal edge
    rect(ctx, sx + dir * 6 - 3, 204, 8, 6, '#f8fafc');

    if (hasBlueTicket) {
      // Crisp folded blue ticket tucked under the lion's paw!
      const flutter = Math.sin(t * 4.5) > 0.3 ? 1 : 0;
      outlinedRect(ctx, sx + dir * 6 - 1, 205 - flutter, 10, 6, '#38bdf8', '#0c4a6e', '#e0f2fe');
      drawLayeredGlow(ctx, sx + dir * 6 + 4, 208, 16, 12, 56, 189, 248, 0.38, 3);
    }
  };

  drawWhiteLionStatue(126, true, false);
  drawWhiteLionStatue(262, true, true); // Clue #5: White Lion Pedestal Note!
  drawWhiteLionStatue(384, false, false);
  drawWhiteLionStatue(494, false, false);

  // Far-Right Staff Room Archway Door (locked cyan keypad -> warm golden lantern when unlocked!)
  bevelRect(ctx, 544, 146, 56, 112, '#334155', '#0f172a');
  bevelRect(ctx, 550, 154, 44, 102, state.staffRoomUnlocked ? '#3b2416' : '#1e293b', '#090d16');
  if (state.staffRoomUnlocked) {
    const pulse = 0.78 + 0.22 * Math.sin(t * 4.2);
    rect(ctx, 558, 164, 28, 22, '#fef08a');
    rect(ctx, 568, 206, 8, 10, '#34d399');
    drawLayeredGlow(ctx, 572, 188, 38 * pulse, 44 * pulse, 251, 191, 36, 0.32 * pulse, 4);
  } else {
    // Locked 0404 keypad indicator
    bevelRect(ctx, 560, 192, 24, 14, '#0f172a', '#38bdf8');
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 7px monospace';
    ctx.fillText('LOCK', 563, 201);
  }

  drawParkLamp(ctx, 194, 142, t, 'cyan');
  drawParkLamp(ctx, 442, 142, t, 'cyan');
  drawStoneTiles(ctx, 0, 258, ZOO_W, 60, '#2a3449', 26, 14);
}

// ============================================================================
// Zone 5: staff_archive (五区 · 员工值班真相屋)
// ============================================================================

function drawStaffArchiveZone(ctx: CanvasRenderingContext2D, state: ZooRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  // Warm wood-paneled zoo director archive walls
  rect(ctx, 0, 0, ZOO_W, 42, '#1f1512');
  rect(ctx, 0, 42, ZOO_W, 216, '#3b261d');
  for (let px0 = 20; px0 < ZOO_W; px0 += 44) {
    rect(ctx, px0, 42, 2, 216, '#2a1a14');
  }
  rect(ctx, 0, 178, ZOO_W, 3, '#c89b4b');

  // Wide Arched Observatory Skylight Window (Midnight Stars -> Golden-Rose Sunrise Dawn!)
  bevelRect(ctx, 174, 48, 292, 92, '#4c3222', '#140c08');
  ctx.save();
  ctx.beginPath();
  ctx.rect(180, 54, 280, 80);
  ctx.clip();
  for (let i = 0; i < 8; i++) {
    const f = i / 7;
    const nightCol: [number, number, number] = [lerpNum(10, 26, f), lerpNum(18, 42, f), lerpNum(44, 78, f)];
    const dawnCol: [number, number, number] = [lerpNum(96, 255, f), lerpNum(84, 198, f), lerpNum(158, 134, f)];
    ctx.fillStyle = lerpRgb(nightCol, dawnCol, dawn);
    ctx.fillRect(180, 54 + i * 11, 280, 12);
  }
  // Rising golden sun arc during finale!
  if (dawn > 0.15) {
    const sunY = Math.round(138 - dawn * 38);
    drawLayeredGlow(ctx, 320, sunY, 74 * dawn, 48 * dawn, 253, 224, 71, 0.36 * dawn, 4);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(320, sunY, 18, 0, Math.PI * 2);
    ctx.fill();
  } else {
    for (let s = 0; s < 16; s++) {
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(190 + ((s * 37) % 260), 62 + ((s * 19) % 52), 2, 2);
    }
  }
  // Window mullions
  rect(ctx, 272, 54, 3, 80, '#2a1a14');
  rect(ctx, 366, 54, 3, 80, '#2a1a14');
  ctx.restore();

  // Left Wall: Corkboard with 《星光夜游彩排表》 & Hanging Matte-Black Stagehand Cloaks!
  bevelRect(ctx, 64, 72, 92, 68, '#784828', '#1a0e07');
  rect(ctx, 69, 77, 82, 58, '#a16236');
  bevelRect(ctx, 76, 84, 32, 22, '#fef3c7', '#78350f');
  bevelRect(ctx, 114, 86, 30, 24, '#e0f2fe', '#0284c7');
  bevelRect(ctx, 88, 110, 44, 18, '#fde68a', '#92400e');

  // Coat Rack with 3 Neat Matte-Black Stagehand Cloaks (visual punchline!)
  rect(ctx, 74, 162, 76, 4, '#b88d42');
  for (const cx of [84, 108, 132]) {
    bevelRect(ctx, cx, 166, 16, 48, '#111827', '#05070c');
    rect(ctx, cx + 6, 170, 4, 4, '#38bdf8'); // tiny blue backstage tag!
  }

  // Right Wall: Archive Blueprint Shelves
  bevelRect(ctx, 484, 68, 98, 188, '#4c2c1b', '#160b06');
  for (let sy = 80; sy < 236; sy += 34) {
    rect(ctx, 488, sy + 24, 90, 4, '#2a160c');
    for (let bx = 492; bx < 570; bx += 11) {
      const col = ['#0284c7', '#1e3a8a', '#7c2d12', '#14532d', '#854d0e'][(bx + sy) % 5];
      rect(ctx, bx, sy + 6, 8, 18, col);
    }
  }

  // Center Archive Desk with Antique Brass Hologram Film Projector! (x = 266..372)
  bevelRect(ctx, 268, 210, 102, 48, '#54311e', '#170c06');
  bevelRect(ctx, 262, 204, 114, 8, '#6e4026', '#170c06');
  // Warm desk lamp on left edge
  rect(ctx, 276, 186, 3, 18, '#c89b4b');
  bevelRect(ctx, 268, 178, 19, 10, '#f59e0b', '#451a03');
  drawLayeredGlow(ctx, 278, 192, 42, 34, 251, 191, 36, 0.28, 4);

  // Brass Film Projector + Spinning Reels!
  bevelRect(ctx, 314, 188, 26, 16, '#b88d42', '#261808');
  rect(ctx, 340, 191, 8, 8, '#38bdf8'); // glowing cyan lens
  // Two rotating brass reels
  const reelAngle = t * (state.projectorLit ? 5.5 : 1.2);
  for (const rcx of [318, 334]) {
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(rcx, 181, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(rcx, 181, 4, 0, Math.PI * 2);
    ctx.fill();
    px(ctx, Math.round(rcx + Math.cos(reelAngle) * 3), Math.round(181 + Math.sin(reelAngle) * 3), '#fef08a');
  }

  // Shimmering Starlight Whale Projection Beam when active or in finale!
  if (state.projectorLit || state.stageCue === 'projector_beam' || state.stageCue === 'dawn_opening') {
    const pulse = 0.85 + 0.15 * Math.sin(t * 4.8);
    drawLightCone(ctx, 348, 194, 10, 116, 104, 125, 211, 252, 0.22 * pulse, 84);
    // Floating mini hologram whale silhouette hovering in the projector light!
    const hx = 414 + Math.sin(t * 2) * 6;
    const hy = 154 + Math.cos(t * 2.4) * 4;
    drawLayeredGlow(ctx, hx, hy, 32, 16, 56, 189, 248, 0.28 * pulse, 3);
    ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
    ctx.beginPath();
    ctx.ellipse(hx, hy, 18, 7, -0.08, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, Math.round(hx - 24), Math.round(hy - 4), 6, 8, 'rgba(125, 211, 252, 0.72)');
  }

  // Cozy Hardwood Floor & Midnight-Gold Archive Carpet
  drawStoneTiles(ctx, 0, 258, ZOO_W, 60, '#362117', 26, 12);
  rect(ctx, 136, 266, 368, 34, '#1e3a5f');
  rect(ctx, 142, 270, 356, 26, '#1d4ed8');
  rect(ctx, 146, 272, 348, 2, '#fbbf24');
  rect(ctx, 146, 292, 348, 2, '#fbbf24');
}

// ============================================================================
// Gate Indicators, Hotspots, Walk Ripple, Atmosphere & Dawn Rays
// ============================================================================

function drawZoneGates(ctx: CanvasRenderingContext2D, state: ZooRenderState) {
  const t = state.time;
  for (const gate of state.gates) {
    const isLeft = gate.side === 'left';
    const gx = isLeft ? 8 : ZOO_W - 44;
    const gy = 152;
    const gw = 36;
    const gh = 116;

    bevelRect(ctx, gx - 2, gy - 4, gw + 4, gh + 4, '#24344d', '#090f1d');
    bevelRect(ctx, gx, gy, gw, gh, gate.locked ? '#1e293b' : '#132238', '#070b14');
    // Subtle decorative zoo gate bars
    for (let bx = gx + 7; bx < gx + gw - 4; bx += 7) {
      rect(ctx, bx, gy + 8, 2, gh - 16, gate.highlight ? '#34d399' : '#475569');
    }

    const pulse = 0.72 + 0.28 * Math.sin(t * 3.8 + (isLeft ? 0 : 1.7));
    drawLayeredGlow(
      ctx,
      gx + gw / 2,
      gy + 34,
      24,
      36,
      gate.locked ? 148 : gate.highlight ? 52 : 56,
      gate.locked ? 163 : gate.highlight ? 211 : 189,
      gate.locked ? 184 : gate.highlight ? 153 : 248,
      (gate.highlight ? 0.3 : 0.16) * pulse,
      3
    );

    const arrow = gate.locked
      ? `🔒 ${gate.label}`
      : isLeft
        ? `← ${gate.label}`
        : `${gate.label} →`;
    ctx.save();
    ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
    const tw = Math.ceil(ctx.measureText(arrow).width);
    const pw = Math.max(58, Math.min(124, tw + 12));
    const ph = 15;
    const px0 = isLeft ? 8 : ZOO_W - pw - 8;
    const py0 = gy - 24;
    drawSteppedPill(
      ctx,
      px0,
      py0,
      pw,
      ph,
      'rgba(10, 18, 36, 0.90)',
      gate.locked ? '#64748b' : gate.highlight ? '#34d399' : '#38bdf8',
      gate.highlight ? 'rgba(167, 243, 208, 0.65)' : 'rgba(186, 230, 253, 0.5)'
    );
    ctx.fillStyle = gate.locked ? '#94a3b8' : gate.highlight ? '#a7f3d0' : '#e0f2fe';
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
  ctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(Math.round(targetX), ZOO_FLOOR_Y + 1, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  rect(ctx, Math.round(targetX) - 2, ZOO_FLOOR_Y, 4, 2, '#e0f2fe');
  ctx.restore();
}

function drawHotspotsAndBeacons(ctx: CanvasRenderingContext2D, state: ZooRenderState) {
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
    const isStaff = hs.kind === 'staff';

    if (!hs.completed) {
      ctx.fillStyle = isStaff
        ? active
          ? 'rgba(56, 189, 248, 0.16)'
          : 'rgba(56, 189, 248, 0.06)'
        : active
          ? 'rgba(251, 191, 36, 0.18)'
          : 'rgba(251, 191, 36, 0.07)';
      ctx.fillRect(hs.x, hs.y, hs.w, hs.h);

      const x1 = hs.x - (active ? 3 : 1);
      const y1 = hs.y - (active ? 3 : 1);
      const x2 = hs.x + hs.w + (active ? 3 : 1);
      const y2 = hs.y + hs.h + (active ? 3 : 1);
      const arm = active ? 8 : 5;
      ctx.fillStyle = isStaff
        ? active
          ? '#7dd3fc'
          : `rgba(56, 189, 248, ${(0.68 * pulse).toFixed(2)})`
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
        isStaff ? 56 : 251,
        isStaff ? 189 : 191,
        isStaff ? 248 : 36,
        active ? 0.42 : 0.24 * pulse,
        3
      );
      rect(ctx, cx - 1, beaconY - 5, 3, 11, OUTLINE);
      rect(ctx, cx - 3, beaconY - 3, 7, 7, OUTLINE);
      rect(ctx, cx - 5, beaconY - 1, 11, 3, OUTLINE);
      rect(ctx, cx, beaconY - 4, 1, 9, isStaff ? '#0284c7' : '#f59e0b');
      rect(ctx, cx - 2, beaconY - 2, 5, 5, isStaff ? '#38bdf8' : '#fbbf24');
      rect(ctx, cx - 4, beaconY, 9, 1, isStaff ? '#0284c7' : '#f59e0b');
      rect(ctx, cx - 1, beaconY - 2, 2, 2, isStaff ? '#e0f2fe' : '#fef08a');

      const labelText = `${hs.emoji} ${hs.label}`;
      ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(labelText).width);
      const pw = Math.max(54, Math.min(172, tw + 14));
      const ph = 16;
      const pillX = Math.max(8, Math.min(ZOO_W - pw - 8, Math.round(cx - pw / 2)));
      const pillY = Math.max(44, beaconY - 23);
      drawSteppedPill(
        ctx,
        pillX,
        pillY,
        pw,
        ph,
        active ? 'rgba(15, 24, 52, 0.95)' : 'rgba(10, 16, 34, 0.88)',
        isStaff ? (active ? '#7dd3fc' : '#0284c7') : active ? '#fde047' : '#d97706',
        isStaff ? 'rgba(186, 230, 253, 0.65)' : 'rgba(254, 240, 138, 0.65)'
      );
      ctx.fillStyle = isStaff ? '#e0f2fe' : '#fef9c3';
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
        const pw = Math.max(54, Math.min(172, tw + 14));
        const ph = 16;
        const pillX = Math.max(8, Math.min(ZOO_W - pw - 8, Math.round(cx - pw / 2)));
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

function drawPlayerNameplate(ctx: CanvasRenderingContext2D, state: ZooRenderState) {
  if (!state.playerName) return;
  const label = state.playerName;
  const speaking = state.playerSpeaking;
  const cx = Math.round(state.playerX);

  ctx.save();
  ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
  const tw = Math.ceil(ctx.measureText(label).width);
  const pillW = Math.max(36, tw + (speaking ? 16 : 12));
  const pillH = 13;
  const pillX = Math.max(6, Math.min(ZOO_W - pillW - 6, Math.round(cx - pillW / 2)));
  const pillY = ZOO_FLOOR_Y + 6;

  drawSteppedPill(
    ctx,
    pillX,
    pillY,
    pillW,
    pillH,
    speaking ? 'rgba(18, 26, 52, 0.94)' : 'rgba(12, 16, 34, 0.85)',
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

function drawZooAtmosphere(ctx: CanvasRenderingContext2D, state: ZooRenderState) {
  const t = state.time;
  const dawn = clamp01(state.dawnProgress);

  let darkAlpha =
    state.zoneId === 'staff_archive'
      ? 0.1
      : state.zoneId === 'whale_aquarium'
        ? 0.18
        : 0.22;
  if (state.stageCue === 'dawn_opening') darkAlpha *= 0.12;
  darkAlpha *= 1 - dawn * 0.92;

  const maskCanvas = getZooMaskCanvas();
  if (maskCanvas && darkAlpha > 0.03) {
    const mCtx = maskCanvas.getContext('2d');
    if (mCtx) {
      mCtx.clearRect(0, 0, ZOO_W, ZOO_H);
      mCtx.globalCompositeOperation = 'source-over';
      mCtx.fillStyle = `rgba(6, 12, 28, ${darkAlpha.toFixed(3)})`;
      mCtx.fillRect(0, 0, ZOO_W, ZOO_H);

      mCtx.globalCompositeOperation = 'destination-out';
      const py = ZOO_FLOOR_Y - 26 - state.playerHopY;
      drawLayeredGlow(mCtx, state.playerX, py, 92, 76, 0, 0, 0, 0.9, 4);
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
      if (state.zoneId === 'whale_aquarium') {
        drawLayeredGlow(mCtx, 320, 140, 260, 108, 0, 0, 0, 0.72, 3);
      } else if (state.zoneId === 'gate_plaza') {
        drawLayeredGlow(mCtx, 268, 128, 140, 88, 0, 0, 0, 0.78, 3);
      }
      mCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(maskCanvas, 0, 0);
    }
  }

  // Stage cues (zero blur!)
  if (state.stageCue === 'clover_breeze') {
    for (let i = 0; i < 14; i++) {
      const lx = (((i * 47 + t * 52) % (ZOO_W + 40)) - 20);
      const ly = 110 + Math.sin(t * 2.5 + i) * 60 + (i % 4) * 18;
      ctx.fillStyle = 'rgba(110, 231, 183, 0.55)';
      ctx.fillRect(Math.round(lx), Math.round(ly), 4, 2);
    }
  } else if (state.stageCue === 'moon_chime') {
    const ring = (t * 1.4) % 1;
    ctx.strokeStyle = `rgba(125, 211, 252, ${((1 - ring) * 0.55).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(320, 188, 22 + ring * 68, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Golden-Rose Sunrise Opening Rays (Finale!)
  const effectiveDawn = Math.max(dawn, state.stageCue === 'dawn_opening' ? 0.7 : 0);
  if (effectiveDawn > 0.02) {
    for (let ray = 0; ray < 5; ray++) {
      const shimmer = 0.82 + 0.18 * Math.sin(t * 2.1 + ray * 1.3);
      const rx = 86 + ray * 118;
      ctx.fillStyle = `rgba(255, 224, 152, ${(effectiveDawn * 0.18 * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(rx, 42);
      ctx.lineTo(rx + 64, 42);
      ctx.lineTo(rx - 28, 316);
      ctx.lineTo(rx - 98, 316);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = `rgba(255, 206, 148, ${(effectiveDawn * 0.12).toFixed(3)})`;
    ctx.fillRect(0, 0, ZOO_W, ZOO_H);

    for (let m = 0; m < 22; m++) {
      const mx = ((m * 47 + t * (9 + (m % 3) * 3)) % (ZOO_W - 40)) + 20;
      const my = (((m * 31 - t * 7) % 230) + 230) % 230 + 46;
      const tw = 0.45 + 0.55 * Math.sin(t * 3.6 + m * 2.2);
      ctx.fillStyle = `rgba(254, 240, 138, ${(effectiveDawn * 0.85 * tw).toFixed(2)})`;
      ctx.fillRect(Math.round(mx), Math.round(my), m % 4 === 0 ? 2 : 1, m % 4 === 0 ? 2 : 1);
    }
  }
}

function drawForegroundCurb(ctx: CanvasRenderingContext2D) {
  rect(ctx, 0, 318, ZOO_W, 42, '#070b14');
  rect(ctx, 0, 318, ZOO_W, 3, '#1e293b');
  rect(ctx, 0, 321, ZOO_W, 1, '#38bdf8');
}

// ============================================================================
// Main Exported Renderer Entrypoint (640x360 Logical, Scaled 2x -> 1280x720)
// ============================================================================

export function renderMidnightZooZone(
  ctx: CanvasRenderingContext2D,
  state: ZooRenderState
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Hand-crafted moonlight zoo backdrop
  switch (state.zoneId) {
    case 'gate_plaza':
      drawGatePlazaZone(ctx, state);
      break;
    case 'rabbit_deer_lane':
      drawRabbitDeerLaneZone(ctx, state);
      break;
    case 'whale_aquarium':
      drawWhaleAquariumZone(ctx, state);
      break;
    case 'lion_statue_square':
      drawLionStatueSquareZone(ctx, state);
      break;
    case 'staff_archive':
      drawStaffArchiveZone(ctx, state);
      break;
  }

  // 2. Interconnected Zoo Gates (hidden cleanly during cutscenes)
  drawZoneGates(ctx, state);

  // 3. Click-to-walk floor ripple
  if (state.walkTargetX !== null) {
    drawWalkTargetBeacon(ctx, state.walkTargetX, state.time);
  }

  // 4. Glowing Rule Clue & Staff Beacons (empty during cutscenes!)
  drawHotspotsAndBeacons(ctx, state);

  // 5. Y-Sorted Cast + Player Layer (Player rendered at 1.52x matching Koi-Density NPCs!)
  const timeMs = Math.max(0, state.time * 1000);
  type DepthEnt =
    | { kind: 'actor'; y: number; order: number; actor: ZooRenderActor }
    | { kind: 'player'; y: number; order: number };

  const entities: DepthEnt[] = state.actors.map((actor, idx) => ({
    kind: 'actor',
    y: actor.y,
    order: idx,
    actor,
  }));
  entities.push({ kind: 'player', y: ZOO_FLOOR_Y, order: 10000 });
  entities.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.order - b.order));

  for (const ent of entities) {
    if (ent.kind === 'actor') {
      drawZooBespokeActorBody(ctx, ent.actor, state.time);
    } else {
      if (state.playerSpeaking) {
        const pulse = 0.88 + 0.12 * Math.sin(state.time * 5.2);
        drawLayeredGlow(
          ctx,
          state.playerX,
          ZOO_FLOOR_Y + 1,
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
          ZOO_FLOOR_Y + 1,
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
      ctx.translate(Math.round(state.playerX), Math.round(ZOO_FLOOR_Y - state.playerHopY));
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

      // Cute blue-pinecone moonlit guide lantern held in night zones!
      if (state.zoneId !== 'staff_archive') {
        const dir = state.facing === 'right' ? 1 : -1;
        const lx = Math.round(state.playerX + dir * Math.round(9 * playerScale));
        const ly = Math.round(ZOO_FLOOR_Y - state.playerHopY - Math.round(22 * playerScale));
        bevelRect(ctx, lx - 3, ly - 3, 6, 8, '#0284c7', '#082f49');
        rect(ctx, lx - 1, ly - 1, 3, 4, '#e0f2fe');
        drawLayeredGlow(ctx, lx, ly + 1, 24, 20, 56, 189, 248, 0.26, 3);
      }
    }
  }

  // 6. Moonlight Atmosphere & Sunrise Finale Rays
  drawZooAtmosphere(ctx, state);

  // 7. Foreground Architectural Curb
  drawForegroundCurb(ctx);

  // 8. Unobstructed Emote Bubbles & Crisp Nameplates
  for (const actor of state.actors) {
    drawZooActorOverlay(ctx, actor, state.time);
  }
  drawPlayerNameplate(ctx, state);

  ctx.restore();
}
