import React, { useEffect, useRef, useState } from 'react';
import { LogOut, Skull } from 'lucide-react';
import {
  HORROR_DEATH_DEFS,
  horrorAudio,
  loadHorrorDeaths,
  recordHorrorDeath,
  type HorrorDeathDef,
  type HorrorDeathId,
} from '../lib/horrorTheaterEngine';

export interface HorrorDeathSequenceModalProps {
  deathId: HorrorDeathId | null;
  onRetry: () => void;
  onExit?: () => void;
}

const STAGE_W = 640;
const STAGE_H = 360;
const TOTAL_DEATH_CODEX = Object.keys(HORROR_DEATH_DEFS).length;

// ============================================================================
// Crisp Pixel-Art Drawing Toolkit (100% local, zero blur, zero stroke rects)
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function easeOutCubic(x: number): number {
  const c = clamp(x, 0, 1);
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

function easeInExpo(x: number): number {
  const c = clamp(x, 0, 1);
  return c === 0 ? 0 : Math.pow(2, 10 * c - 10);
}

function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [225, 29, 72];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

function drawPixBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  color: string
): void {
  px(ctx, x, y, w, t, color);
  px(ctx, x, y + h - t, w, t, color);
  px(ctx, x, y + t, t, h - t * 2, color);
  px(ctx, x + w - t, y + t, t, h - t * 2, color);
}

function drawPixLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  size: number,
  color: string
): void {
  ctx.fillStyle = color;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / Math.max(1, size * 0.75)));
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    ctx.fillRect(
      Math.round(x0 + dx * f - size * 0.5),
      Math.round(y0 + dy * f - size * 0.5),
      Math.max(1, Math.round(size)),
      Math.max(1, Math.round(size))
    );
  }
}

function drawPixDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  step: number,
  color: string
): void {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  const s = Math.max(1, Math.round(step));
  const top = Math.floor(-ry / s) * s;
  const bot = Math.ceil(ry / s) * s;
  for (let y = top; y <= bot; y += s) {
    const ny = y / ry;
    const rem = 1 - ny * ny;
    if (rem <= 0) continue;
    const halfW = Math.floor((Math.sqrt(rem) * rx) / s) * s;
    if (halfW <= 0) continue;
    ctx.fillRect(Math.round(cx - halfW), Math.round(cy + y), halfW * 2, s);
  }
}

function drawSteppedGlowEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  coreColor: string,
  haloRgb: string,
  openRatio: number,
  pupilMode: 'none' | 'slit' | 'void' | 'dot' = 'none',
  pupilColor = '#050509'
): void {
  const open = clamp(openRatio, 0, 1);
  if (open <= 0.02) return;
  const effRy = Math.max(2, ry * open);
  drawPixDisc(ctx, cx, cy, rx * 2.1, effRy * 2.1, 4, `rgba(${haloRgb}, 0.14)`);
  drawPixDisc(ctx, cx, cy, rx * 1.45, effRy * 1.45, 3, `rgba(${haloRgb}, 0.30)`);
  drawPixDisc(ctx, cx, cy, rx, effRy, 2, coreColor);

  if (pupilMode === 'slit' && open > 0.25) {
    px(ctx, cx - Math.max(2, rx * 0.14), cy - effRy * 0.85, Math.max(3, rx * 0.28), effRy * 1.7, pupilColor);
  } else if (pupilMode === 'void' && open > 0.25) {
    drawPixDisc(ctx, cx, cy, rx * 0.38, effRy * 0.48, 2, pupilColor);
  } else if (pupilMode === 'dot' && open > 0.25) {
    px(ctx, cx - 2, cy - 2, 4, 4, pupilColor);
  }
}

function drawPixelHand(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  angleRad: number,
  fillColor: string,
  shadeColor: string,
  clawColor?: string
): void {
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  ctx.rotate(angleRad);
  const s = scale;

  // Wrist & palm
  px(ctx, -10 * s, 10 * s, 20 * s, 22 * s, shadeColor);
  px(ctx, -14 * s, -12 * s, 28 * s, 26 * s, fillColor);
  px(ctx, -10 * s, -8 * s, 20 * s, 16 * s, shadeColor);
  px(ctx, -12 * s, -10 * s, 24 * s, 20 * s, fillColor);

  // Five splayed pixel fingers
  const fingers: Array<[number, number, number, number, number]> = [
    [-22, -4, 7, 18, -0.55], // thumb
    [-14, -36, 6, 26, -0.18], // index
    [-4, -42, 6, 32, -0.02], // middle
    [6, -38, 6, 28, 0.14], // ring
    [14, -28, 5, 22, 0.32], // pinky
  ];

  for (const [fx, fy, fw, fh, rot] of fingers) {
    ctx.save();
    ctx.translate(fx * s, (fy + fh) * s);
    ctx.rotate(rot);
    px(ctx, 0, -fh * s, fw * s, fh * s, fillColor);
    px(ctx, 0, -fh * s, Math.max(2, fw * 0.35 * s), fh * s, shadeColor);
    if (clawColor) {
      px(ctx, 1 * s, -(fh + 7) * s, Math.max(2, (fw - 2) * s), 8 * s, clawColor);
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawSteppedVignette(
  ctx: CanvasRenderingContext2D,
  rgb: string,
  strength: number
): void {
  const s = clamp(strength, 0, 1);
  if (s <= 0.01) return;
  const bands = [
    { inset: 0, thick: 22, a: 0.56 * s },
    { inset: 22, thick: 26, a: 0.34 * s },
    { inset: 48, thick: 28, a: 0.16 * s },
  ];
  for (const b of bands) {
    ctx.fillStyle = `rgba(${rgb}, ${b.a.toFixed(3)})`;
    ctx.fillRect(b.inset, b.inset, STAGE_W - b.inset * 2, b.thick);
    ctx.fillRect(b.inset, STAGE_H - b.inset - b.thick, STAGE_W - b.inset * 2, b.thick);
    ctx.fillRect(b.inset, b.inset + b.thick, b.thick, STAGE_H - (b.inset + b.thick) * 2);
    ctx.fillRect(STAGE_W - b.inset - b.thick, b.inset + b.thick, b.thick, STAGE_H - (b.inset + b.thick) * 2);
  }
}

function drawCrtScanlines(ctx: CanvasRenderingContext2D, alpha = 0.22): void {
  ctx.fillStyle = `rgba(0, 0, 0, ${alpha.toFixed(3)})`;
  for (let y = 0; y < STAGE_H; y += 3) {
    ctx.fillRect(0, y, STAGE_W, 1);
  }
}

function drawGlitchTears(
  ctx: CanvasRenderingContext2D,
  t: number,
  accentHex: string,
  intensity: number
): void {
  const count = Math.round(4 + intensity * 14);
  for (let i = 0; i < count; i++) {
    const seed = Math.floor(t * 28) * 31 + i * 17;
    const y = Math.floor(hash01(seed) * STAGE_H);
    const h = 2 + Math.floor(hash01(seed + 1) * (4 + intensity * 10));
    const x = Math.floor((hash01(seed + 2) - 0.15) * STAGE_W);
    const w = 40 + Math.floor(hash01(seed + 3) * (STAGE_W * 0.75));
    const pick = i % 4;
    const color =
      pick === 0
        ? `rgba(239, 68, 68, ${(0.22 + intensity * 0.45).toFixed(2)})`
        : pick === 1
          ? `rgba(34, 211, 238, ${(0.16 + intensity * 0.32).toFixed(2)})`
          : pick === 2
            ? accentHex
            : 'rgba(248, 250, 252, 0.28)';
    px(ctx, x, y, w, h, color);
  }
}

// ============================================================================
// 12 Bespoke 16+ Horror Entity / Phenomenon Pixel-Art Scenes
// ============================================================================

function renderWhaleMaw(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  // Deep abyssal aquarium backdrop
  px(ctx, 0, 0, STAGE_W, STAGE_H, '#030a15');
  for (let y = 0; y < STAGE_H; y += 24) {
    const shade = 8 + Math.floor((y / STAGE_H) * 14);
    px(ctx, 0, y, STAGE_W, 24, `rgb(3, ${shade}, ${shade + 18})`);
  }

  // Emergency red tank header & footer alarm strobes
  const alarmOn = Math.floor(t * 9) % 2 === 0;
  px(ctx, 0, 0, STAGE_W, 18, '#0c1524');
  px(ctx, 0, STAGE_H - 18, STAGE_W, 18, '#0c1524');
  for (let x = 24; x < STAGE_W; x += 96) {
    px(ctx, x, 4, 34, 8, alarmOn ? '#ef4444' : '#450a0a');
    px(ctx, x, STAGE_H - 12, 34, 8, alarmOn ? '#ef4444' : '#450a0a');
  }

  // Frantic expanding sonar rings
  for (let r = 0; r < 3; r++) {
    const rad = ((t * 210 + r * 110) % 340) + 20;
    const alpha = Math.max(0.05, 0.35 - rad / 980);
    drawPixDisc(ctx, 320, 175, rad, rad * 0.62, 6, `rgba(56, 189, 248, ${alpha.toFixed(3)})`);
    drawPixDisc(ctx, 320, 175, Math.max(0, rad - 8), Math.max(0, (rad - 8) * 0.62), 6, '#030a15');
  }

  // Lunging colossal abyssal whale head + gaping maw
  const lunge = easeOutCubic(p);
  const breath = Math.sin(idle * 4.5) * 4;
  const scale = 0.42 + lunge * 0.88 + Math.sin(idle * 3.1) * 0.03;
  const cx = 320 + Math.sin(t * 17) * (p < 0.95 ? 4 : 1);
  const cy = 186 + breath;

  // Dark writhing abyssal tendrils shooting straight toward viewer
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const baseAngle = side * (0.25 + Math.floor(i / 2) * 0.34) + Math.sin(t * 5 + i) * 0.14;
    const reach = (80 + lunge * 260) * (0.85 + (i % 3) * 0.12);
    let prevX = cx + side * 42 * scale;
    let prevY = cy + (i - 3.5) * 18;
    for (let seg = 1; seg <= 7; seg++) {
      const f = seg / 7;
      const nx = prevX + Math.cos(baseAngle) * (reach / 7) * side;
      const ny = prevY + Math.sin(baseAngle + f * 1.4) * 28 + Math.sin(t * 7 + seg + i) * 7;
      const thick = Math.max(4, Math.round((16 - seg * 1.5) * scale));
      drawPixLine(ctx, prevX, prevY, nx, ny, thick, '#020612');
      drawPixLine(ctx, prevX, prevY, nx, ny, Math.max(2, thick - 6), '#0f2942');
      if (seg % 2 === 0) {
        px(ctx, nx - 2, ny - 2, 4, 4, '#38bdf8');
      }
      prevX = nx;
      prevY = ny;
    }
  }

  // Massive whale silhouette dome & lower jaw
  drawPixDisc(ctx, cx, cy - 18 * scale, 195 * scale, 128 * scale, 6, '#020712');
  drawPixDisc(ctx, cx, cy - 30 * scale, 178 * scale, 92 * scale, 6, '#07172b');

  // Gaping crimson-black abyssal maw
  const jawOpen = (36 + lunge * 68 + Math.sin(idle * 5) * 5) * scale;
  drawPixDisc(ctx, cx, cy + 28 * scale, 152 * scale, jawOpen, 4, '#010308');
  drawPixDisc(ctx, cx, cy + 32 * scale, 118 * scale, jawOpen * 0.65, 4, '#1b0614');

  // Jagged glowing baleen & fang rows
  const teethCount = 11;
  for (let i = 0; i < teethCount; i++) {
    const frac = (i / (teethCount - 1)) * 2 - 1;
    const tx = cx + frac * 130 * scale;
    const arch = (1 - frac * frac) * 24 * scale;
    const toothH = (18 + (1 - Math.abs(frac)) * 18) * scale;
    // Upper teeth pointing down
    px(ctx, tx - 4 * scale, cy + 22 * scale - jawOpen * 0.72 - arch * 0.3, 8 * scale, toothH, '#e0f2fe');
    px(ctx, tx - 2 * scale, cy + 22 * scale - jawOpen * 0.72 + toothH - 4, 4 * scale, 6 * scale, '#7dd3fc');
    // Lower teeth pointing up
    px(ctx, tx - 4 * scale, cy + 32 * scale + jawOpen * 0.68 - toothH + arch * 0.2, 8 * scale, toothH, '#cbd5e1');
  }

  // Multiple eerie glowing abyssal eyes (6 eyes across whale brow)
  const eyePairs = [
    { dx: 74, dy: -46, rx: 18, ry: 11 },
    { dx: 112, dy: -22, rx: 11, ry: 7 },
    { dx: 42, dy: -66, rx: 9, ry: 6 },
  ];
  for (const ep of eyePairs) {
    const open = clamp((p - 0.08) * 2.2, 0.15, 1);
    drawSteppedGlowEye(ctx, cx - ep.dx * scale, cy + ep.dy * scale, ep.rx * scale, ep.ry * scale, '#f0f9ff', '56, 189, 248', open, 'slit', '#020617');
    drawSteppedGlowEye(ctx, cx + ep.dx * scale, cy + ep.dy * scale, ep.rx * scale, ep.ry * scale, '#f0f9ff', '56, 189, 248', open, 'slit', '#020617');
  }

  // Shattering bulletproof glass cracks & flying shards
  const crackProg = clamp(p * 1.4, 0, 1);
  const crackCount = 12;
  for (let i = 0; i < crackCount; i++) {
    const ang = (i / crackCount) * Math.PI * 2 + hash01(i + 5) * 0.35;
    let x0 = 320;
    let y0 = 180;
    const segs = 6;
    for (let s = 1; s <= segs; s++) {
      const len = (24 + s * 16) * crackProg;
      const jitter = (hash01(i * 19 + s) - 0.5) * 0.42;
      const x1 = x0 + Math.cos(ang + jitter) * len;
      const y1 = y0 + Math.sin(ang + jitter) * len;
      drawPixLine(ctx, x0, y0, x1, y1, s < 3 ? 4 : 2, '#e0f2fe');
      drawPixLine(ctx, x0 + 2, y0 + 2, x1 + 2, y1 + 2, 2, 'rgba(56, 189, 248, 0.55)');
      x0 = x1;
      y0 = y1;
    }
  }

  // Flying glass shards bursting outward
  for (let i = 0; i < 18; i++) {
    const ang = hash01(i * 11 + 2) * Math.PI * 2;
    const dist = (35 + p * 310) * (0.5 + hash01(i * 7) * 0.7);
    const sx = 320 + Math.cos(ang) * dist;
    const sy = 180 + Math.sin(ang) * dist;
    const sz = 5 + Math.floor(hash01(i * 13) * 10);
    px(ctx, sx, sy, sz, sz * 0.6, '#bae6fd');
    px(ctx, sx + 2, sy + 2, sz * 0.5, sz * 0.5, '#ffffff');
  }
}

function renderCloakGaze(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  px(ctx, 0, 0, STAGE_W, STAGE_H, '#070308');

  // Heavy steel doorframe + "0404" forbidden header
  const doorOpen = easeOutCubic(clamp(p * 1.35, 0, 1));
  px(ctx, 118, 20, 404, 340, '#020103');
  drawPixBorder(ctx, 110, 14, 420, 346, 12, '#1f1826');
  drawPixBorder(ctx, 122, 26, 396, 334, 4, '#3f2230');

  // Red quarantine strip & 0404 stencil
  px(ctx, 250, 2, 140, 20, '#450a0a');
  px(ctx, 254, 6, 132, 12, '#991b1b');
  // Pixel digits "0404"
  const drawDigit = (dx: number, dy: number, isFour: boolean) => {
    if (!isFour) {
      drawPixBorder(ctx, dx, dy, 12, 10, 2, '#fecaca');
    } else {
      px(ctx, dx, dy, 2, 6, '#fecaca');
      px(ctx, dx, dy + 4, 12, 2, '#fecaca');
      px(ctx, dx + 8, dy, 2, 10, '#fecaca');
    }
  };
  drawDigit(278, 7, false);
  drawDigit(298, 7, true);
  drawDigit(322, 7, false);
  drawDigit(342, 7, true);

  // Swinging heavy door slabs opening outwards
  const slabW = Math.max(12, Math.round(198 * (1 - doorOpen * 0.88)));
  px(ctx, 122, 26, slabW, 330, '#18141f');
  px(ctx, 122 + slabW - 4, 26, 4, 330, '#475569');
  px(ctx, 518 - slabW, 26, slabW, 330, '#18141f');
  px(ctx, 518 - slabW, 26, 4, 330, '#475569');

  // Billowing layered black cloaks surging out of pitch blackness
  const lunge = easeOutCubic(p);
  for (let layer = 0; layer < 4; layer++) {
    const sway = Math.sin(t * 4.2 + layer * 1.4) * (10 + layer * 4);
    const spread = 80 + lunge * (130 + layer * 55);
    const col = layer % 2 === 0 ? '#09060d' : '#130b19';
    // Left billowing cloak wing
    px(ctx, 0, 40 + layer * 30, spread + sway, STAGE_H, col);
    // Right billowing cloak wing
    px(ctx, STAGE_W - spread + sway, 40 + layer * 30, spread + 40, STAGE_H, col);
  }

  // Central towering hooded Black-Cloak Sweeper silhouette lunging forward
  const hoodScale = 0.55 + lunge * 0.95 + Math.sin(idle * 3.2) * 0.03;
  const cx = 320 + Math.sin(t * 14) * (p < 0.95 ? 3 : 0.8);
  const cy = 195 + Math.cos(idle * 2.7) * 4;
  drawPixDisc(ctx, cx, cy - 35 * hoodScale, 118 * hoodScale, 125 * hoodScale, 6, '#050308');
  px(ctx, cx - 155 * hoodScale, cy + 20 * hoodScale, 310 * hoodScale, 240, '#040206');
  // Eerie crimson inner hood rim
  drawPixDisc(ctx, cx, cy - 32 * hoodScale, 92 * hoodScale, 98 * hoodScale, 4, '#1a060e');
  drawPixDisc(ctx, cx, cy - 28 * hoodScale, 82 * hoodScale, 90 * hoodScale, 4, '#020103');

  // SEVEN PAIRS of eerie pupil-less pale glowing eyes snapping open and lunging closer!
  const eyePairs: Array<{ x: number; y: number; delay: number; size: number; primary?: boolean }> = [
    { x: 320, y: 158, delay: 0.02, size: 1.35, primary: true },
    { x: 186, y: 112, delay: 0.14, size: 0.85 },
    { x: 454, y: 118, delay: 0.22, size: 0.88 },
    { x: 152, y: 214, delay: 0.30, size: 0.92 },
    { x: 488, y: 206, delay: 0.38, size: 0.92 },
    { x: 226, y: 268, delay: 0.46, size: 0.78 },
    { x: 416, y: 274, delay: 0.54, size: 0.78 },
  ];

  eyePairs.forEach((pair, idx) => {
    const open = clamp((p - pair.delay) * 3.6, 0, 1);
    if (open <= 0.02) return;
    const zoom = pair.primary ? 0.7 + lunge * 0.95 : 0.6 + lunge * 0.55;
    const pxCenter = 320 + (pair.x - 320) * (0.78 + lunge * 0.35);
    const pyCenter = 180 + (pair.y - 180) * (0.78 + lunge * 0.35) + Math.sin(t * 3 + idx) * 2;
    const sep = 26 * pair.size * zoom;
    const rx = 13 * pair.size * zoom;
    const ry = 7 * pair.size * zoom;
    const blink = idx > 0 && Math.sin(idle * 2.5 + idx * 3.1) > 0.96 ? 0.12 : 1;

    drawSteppedGlowEye(ctx, pxCenter - sep, pyCenter, rx, ry, '#f8fafc', '239, 68, 68', open * blink, 'none');
    drawSteppedGlowEye(ctx, pxCenter + sep, pyCenter, rx, ry, '#f8fafc', '239, 68, 68', open * blink, 'none');
  });
}

function renderPoisonShatter(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  px(ctx, 0, 0, STAGE_W, STAGE_H, '#120309');

  // Tilting vertigo banquet hall
  const tilt = (Math.sin(t * 2.6) * 0.08 + easeOutCubic(p) * 0.14) * (p < 0.5 ? 1 : 0.85);
  ctx.save();
  ctx.translate(STAGE_W / 2, STAGE_H / 2);
  ctx.rotate(tilt);
  ctx.translate(-STAGE_W / 2, -STAGE_H / 2);

  // Dark burgundy gothic wallpaper stripes
  for (let x = -60; x < STAGE_W + 60; x += 32) {
    px(ctx, x, -60, 16, STAGE_H + 120, '#1d0611');
  }

  // Dying flickering dining hall candelabra in background
  const flameAlive = Math.max(0, 1 - p * 1.15);
  for (const cx of [120, 520]) {
    px(ctx, cx - 5, 195, 10, 95, '#451a2b');
    px(ctx, cx - 22, 208, 44, 6, '#70243d');
    if (flameAlive > 0.05) {
      const fh = 16 * flameAlive + Math.sin(t * 24) * 3;
      px(ctx, cx - 4, 195 - fh, 8, fh, '#fbbf24');
      px(ctx, cx - 2, 195 - fh + 4, 4, fh * 0.5, '#fef9c3');
    } else {
      // Wispy smoke trail
      px(ctx, cx - 2 + Math.sin(t * 4) * 4, 162, 5, 28, 'rgba(148, 163, 184, 0.25)');
    }
  }

  // Sinister grinning shadow silhouette leaning in behind table
  const shadowScale = 0.65 + easeOutCubic(p) * 0.65;
  const sx = 320;
  const sy = 152 - easeOutCubic(p) * 18;
  drawPixDisc(ctx, sx, sy - 20 * shadowScale, 76 * shadowScale, 88 * shadowScale, 6, '#050104');
  px(ctx, sx - 165 * shadowScale, sy + 52 * shadowScale, 330 * shadowScale, 220, '#050104');
  // Cold glinting monocle / predator eyes
  const eyeOpen = clamp((p - 0.15) * 2.5, 0, 1);
  drawSteppedGlowEye(ctx, sx - 28 * shadowScale, sy - 28 * shadowScale, 12 * shadowScale, 6 * shadowScale, '#fecdd3', '244, 63, 94', eyeOpen, 'slit');
  drawSteppedGlowEye(ctx, sx + 28 * shadowScale, sy - 28 * shadowScale, 12 * shadowScale, 6 * shadowScale, '#fecdd3', '244, 63, 94', eyeOpen, 'slit');
  // Razor-thin pale crescent grin
  if (p > 0.22) {
    const grinW = 54 * shadowScale * clamp((p - 0.22) * 2.4, 0, 1);
    for (let gx = -grinW; gx <= grinW; gx += 4) {
      const curve = (gx * gx) / (grinW * 2.4 + 1);
      px(ctx, sx + gx, sy + 20 * shadowScale - curve * 0.45, 5, 4, '#ffe4e6');
    }
  }

  // Foreground shattering crystal wine goblet
  const shatter = clamp((p - 0.25) / 0.55, 0, 1);
  const gx = 320;
  const gy = 250;
  if (shatter < 0.85) {
    const split = shatter * 38;
    // Left & right halves of goblet breaking apart
    px(ctx, gx - 42 - split, gy - 68, 40, 68, 'rgba(226, 232, 240, 0.32)');
    px(ctx, gx + 2 + split, gy - 68, 40, 68, 'rgba(226, 232, 240, 0.32)');
    // Dark blackberry poison liquid inside
    px(ctx, gx - 36 - split, gy - 34, 34, 30, '#581c87');
    px(ctx, gx + 2 + split, gy - 34, 34, 30, '#881337');
    // Stem & base
    px(ctx, gx - 5, gy, 10, 64, 'rgba(241, 245, 249, 0.45)');
    px(ctx, gx - 38, gy + 62, 76, 10, 'rgba(241, 245, 249, 0.45)');
    // Crack lightning across goblet
    drawPixLine(ctx, gx - 10, gy - 68, gx + 6, gy - 26, 3, '#ffffff');
    drawPixLine(ctx, gx + 6, gy - 26, gx - 14, gy - 2, 3, '#fda4af');
  }

  // Exploding crystal shards & dark blackberry poison droplets
  for (let i = 0; i < 24; i++) {
    const ang = -Math.PI * 0.1 - hash01(i * 13) * Math.PI * 0.8;
    const speed = 90 + hash01(i * 7 + 3) * 240;
    const dt = Math.max(0, p - 0.22) + idle * 0.2;
    const pxX = gx + Math.cos(ang) * speed * dt;
    const pxY = gy - 35 + Math.sin(ang) * speed * dt + 220 * dt * dt;
    if (i % 2 === 0) {
      px(ctx, pxX, pxY, 7, 7, '#e2e8f0');
      px(ctx, pxX + 2, pxY + 2, 3, 3, '#ffffff');
    } else {
      px(ctx, pxX, pxY, 9, 12, '#6b21a8');
      px(ctx, pxX + 2, pxY + 2, 5, 7, '#be123c');
    }
  }

  ctx.restore();

  // Poison streaks dripping down the camera viewport
  const dripProg = clamp((p - 0.35) * 1.4, 0, 1);
  for (let i = 0; i < 14; i++) {
    const dx = 22 + i * 45 + Math.round(hash01(i * 5) * 18);
    const len = (40 + hash01(i * 11) * 210) * dripProg + Math.sin(idle * 2 + i) * 6;
    if (len > 4) {
      px(ctx, dx, 0, 8 + (i % 3) * 3, len, '#4c0519');
      px(ctx, dx + 2, 0, 4, len - 6, '#9f1239');
      drawPixDisc(ctx, dx + 5, len, 6, 7, 2, '#be123c');
    }
  }

  drawSteppedVignette(ctx, '159, 18, 57', 0.65 + Math.sin(t * 7) * 0.12);
}

function renderChimneyBlade(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  // Gothic lightning flash beats
  const bolt1 = p > 0.08 && p < 0.24;
  const bolt2 = p > 0.56 && p < 0.72;
  const slashFlash = p > 0.72 && p < 0.88;
  const lit = bolt1 || bolt2;

  px(ctx, 0, 0, STAGE_W, STAGE_H, lit ? '#cbd5e1' : '#08070f');

  // Tall gothic blizzard window on left showing howling snow & lightning bolt
  px(ctx, 26, 22, 134, 240, lit ? '#f8fafc' : '#0f172a');
  drawPixBorder(ctx, 22, 18, 142, 248, 8, lit ? '#0f172a' : '#272038');
  px(ctx, 88, 22, 8, 240, lit ? '#0f172a' : '#272038');
  px(ctx, 26, 134, 134, 8, lit ? '#0f172a' : '#272038');

  if (lit) {
    // Jagged lightning bolt outside window
    drawPixLine(ctx, 118, 22, 72, 108, 5, '#38bdf8');
    drawPixLine(ctx, 72, 108, 108, 140, 5, '#ffffff');
    drawPixLine(ctx, 108, 140, 54, 250, 4, '#7dd3fc');
  }

  // Diagonal blizzard snow streaks across window
  for (let i = 0; i < 20; i++) {
    const sx = 30 + ((i * 37 + t * 240) % 124);
    const sy = 26 + ((i * 53 + t * 180) % 230);
    px(ctx, sx, sy, 6, 2, lit ? '#0284c7' : '#94a3b8');
  }

  // Stone gothic fireplace hearth & pitch-black chimney flue (right-center)
  const fx = 210;
  const fy = 44;
  px(ctx, fx, fy, 390, 316, lit ? '#1e293b' : '#181422');
  // Stone brick masonry pattern
  for (let row = 0; row < 10; row++) {
    const by = fy + row * 32;
    px(ctx, fx, by, 390, 2, '#090710');
    for (let col = 0; col < 6; col++) {
      const bx = fx + col * 66 + (row % 2) * 32;
      px(ctx, bx, by, 2, 32, '#090710');
    }
  }
  // Chimney flue dark opening
  px(ctx, 262, 108, 286, 252, '#030206');
  drawPixBorder(ctx, 254, 100, 302, 260, 10, '#2e243d');

  // Towering black-gloved shadow lunging out of the soot-black flue
  const lunge = easeOutCubic(clamp(p * 1.15, 0, 1));
  const kx = 405 - lunge * 85;
  const ky = 225 - lunge * 35 + Math.sin(idle * 3) * 3;
  const kScale = 0.6 + lunge * 0.78;
  // Coat & broad shoulders
  px(ctx, kx - 115 * kScale, ky - 20 * kScale, 230 * kScale, 250, '#040308');
  // Tall wide-brimmed silhouette / hooded head
  drawPixDisc(ctx, kx, ky - 62 * kScale, 54 * kScale, 64 * kScale, 5, '#040308');
  // Cold glint eyes under brim
  drawSteppedGlowEye(ctx, kx - 18 * kScale, ky - 66 * kScale, 8 * kScale, 4 * kScale, '#ffe4e6', '244, 63, 94', clamp(p * 2, 0, 1), 'dot');
  drawSteppedGlowEye(ctx, kx + 18 * kScale, ky - 66 * kScale, 8 * kScale, 4 * kScale, '#ffe4e6', '244, 63, 94', clamp(p * 2, 0, 1), 'dot');

  // Giant black-gloved hand grabbing forward
  drawPixelHand(
    ctx,
    kx - 96 * kScale,
    ky + 12 * kScale,
    1.1 + lunge * 1.35,
    -0.42 + lunge * 0.25,
    '#0f172a',
    '#020617',
    '#94a3b8'
  );

  // Diagonal silver blade flash ripping across entire viewport at p >= 0.64!
  if (p >= 0.62) {
    const slashP = clamp((p - 0.62) / 0.22, 0, 1);
    const sx0 = 590;
    const sy0 = 18;
    const sx1 = sx0 - 540 * slashP;
    const sy1 = sy0 + 324 * slashP;
    // Crimson blood-wake trail
    drawPixLine(ctx, sx0 + 8, sy0 + 10, sx1 + 8, sy1 + 10, 26, 'rgba(225, 29, 72, 0.55)');
    drawPixLine(ctx, sx0, sy0, sx1, sy1, 14, '#e11d48');
    // Razor silver-white blade core
    drawPixLine(ctx, sx0, sy0, sx1, sy1, slashFlash ? 10 : 6, '#f8fafc');
    drawPixLine(ctx, sx0 - 4, sy0 - 4, sx1 - 4, sy1 - 4, 3, '#38bdf8');

    // Crimson splatter beads along slash path
    for (let i = 0; i < 16; i++) {
      const f = hash01(i * 19 + 1) * slashP;
      const bx = sx0 + (sx1 - sx0) * f + (hash01(i * 7) - 0.5) * 65;
      const by = sy0 + (sy1 - sy0) * f + (hash01(i * 11) - 0.5) * 55;
      px(ctx, bx, by, 5 + (i % 4) * 2, 5 + (i % 3) * 3, '#be123c');
    }
  }
}

function renderSeat44Conductor(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  // 3-beat emergency red strobe inside Carriage 01 with pitch-black blackout gaps!
  let beat: 0 | 1 | 2 | 3 = 3;
  let blackout = false;
  if (p < 0.26) {
    beat = 1;
    blackout = p > 0.20;
  } else if (p < 0.58) {
    beat = 2;
    blackout = p > 0.51;
  } else {
    beat = 3;
    blackout = p > 0.94 && p < 0.98;
  }

  if (blackout) {
    px(ctx, 0, 0, STAGE_W, STAGE_H, '#020104');
    // Faint red afterimage of "44"
    px(ctx, 296, 166, 48, 22, 'rgba(225, 29, 72, 0.28)');
    return;
  }

  const strobePulse = beat === 3 ? 0.55 + Math.sin(t * 16) * 0.25 : 0.72;
  px(ctx, 0, 0, STAGE_W, STAGE_H, '#16040a');

  // Converging vintage K404 green-steel carriage perspective
  // Ceiling & floor trapezoids approximated in stepped horizontal pixel strips
  for (let i = 0; i < 14; i++) {
    const f = i / 14;
    const insetX = Math.round(f * 210);
    const yTop = Math.round(f * 115);
    const yBot = Math.round(STAGE_H - f * 115);
    px(ctx, insetX, yTop, STAGE_W - insetX * 2, 10, i % 2 === 0 ? '#2b0914' : '#1b050c');
    px(ctx, insetX, yBot - 10, STAGE_W - insetX * 2, 10, i % 2 === 0 ? '#19060d' : '#100308');
  }

  // Left & right train seat rows with crimson strobe illumination
  for (let row = 0; row < 4; row++) {
    const scale = 0.4 + row * 0.22;
    const y = 175 + row * 38;
    const seatW = Math.round(115 * scale);
    const seatH = Math.round(62 * scale);
    px(ctx, 18, y, seatW, seatH, '#1f2924');
    px(ctx, 18, y, seatW, 6, '#7f1d1d');
    px(ctx, STAGE_W - 18 - seatW, y, seatW, seatH, '#1f2924');
    px(ctx, STAGE_W - 18 - seatW, y, seatW, 6, '#7f1d1d');
  }

  // Overhead flickering crimson emergency lamps
  for (const ly of [28, 66, 98]) {
    const lw = Math.round(130 - ly * 0.75);
    px(ctx, 320 - lw / 2, ly, lw, 8, `rgba(244, 63, 94, ${strobePulse.toFixed(2)})`);
    px(ctx, 320 - lw / 4, ly + 2, lw / 2, 4, '#ffe4e6');
  }

  // Stark glowing red "44" seat plaque on left wall
  px(ctx, 74, 128, 56, 32, '#450a0a');
  drawPixBorder(ctx, 74, 128, 56, 32, 3, '#f43f5e');
  const drawFour = (fx: number, fy: number) => {
    px(ctx, fx, fy, 4, 12, '#ffe4e6');
    px(ctx, fx, fy + 8, 16, 4, '#ffe4e6');
    px(ctx, fx + 10, fy, 4, 20, '#ffe4e6');
  };
  drawFour(84, 134);
  drawFour(106, 134);

  // Tall faceless railway conductor teleporting closer on each strobe beat!
  const cScale = beat === 1 ? 0.48 : beat === 2 ? 1.02 : 2.05 + Math.sin(idle * 6) * 0.05;
  const cx = 320 + (beat === 2 ? -14 : 0) + Math.sin(t * 28) * (beat === 3 ? 4 : 1);
  const cy = beat === 1 ? 188 : beat === 2 ? 205 : 235;
  const headTilt = beat === 2 ? 0.34 : beat === 3 ? -0.11 + Math.sin(idle * 3.5) * 0.04 : 0;

  // Long dark railway uniform coat & brass buttons
  px(ctx, cx - 54 * cScale, cy - 10 * cScale, 108 * cScale, 260 * cScale, '#07060d');
  px(ctx, cx - 68 * cScale, cy - 10 * cScale, 136 * cScale, 28 * cScale, '#0d0c18');
  for (let b = 0; b < 4; b++) {
    px(ctx, cx - 14 * cScale, cy + (18 + b * 24) * cScale, 5 * cScale, 5 * cScale, '#b45309');
    px(ctx, cx + 9 * cScale, cy + (18 + b * 24) * cScale, 5 * cScale, 5 * cScale, '#b45309');
  }

  // Tilted faceless head + peaked conductor cap
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy - 54 * cScale));
  ctx.rotate(headTilt);

  // Blank eerie pale oval face (NO eyes, NO mouth — except creeping dark crack on Beat 3!)
  drawPixDisc(ctx, 0, 4 * cScale, 32 * cScale, 42 * cScale, 3, '#e2d9d5');
  drawPixDisc(ctx, 0, 8 * cScale, 26 * cScale, 34 * cScale, 3, '#c7b8b3');

  if (beat === 3) {
    // Vertical void fissure splitting the blank face!
    drawPixLine(ctx, -2 * cScale, -22 * cScale, 4 * cScale, 2 * cScale, Math.max(4, 5 * cScale), '#050107');
    drawPixLine(ctx, 4 * cScale, 2 * cScale, -3 * cScale, 32 * cScale, Math.max(4, 6 * cScale), '#050107');
    px(ctx, -2 * cScale, -6 * cScale, 6 * cScale, 12 * cScale, '#e11d48');
  }

  // Peaked dark railway conductor cap with crimson emblem
  px(ctx, -44 * cScale, -34 * cScale, 88 * cScale, 10 * cScale, '#020205');
  px(ctx, -38 * cScale, -56 * cScale, 76 * cScale, 24 * cScale, '#111827');
  px(ctx, -38 * cScale, -38 * cScale, 76 * cScale, 5 * cScale, '#9f1239');
  px(ctx, -7 * cScale, -50 * cScale, 14 * cScale, 10 * cScale, '#f43f5e');

  ctx.restore();

  // Red strobe wash overlay
  px(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(225, 29, 72, ${(0.14 + (beat === 3 ? 0.16 : 0.06)).toFixed(2)})`);
}

function renderMistHands(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  px(ctx, 0, 0, STAGE_W, STAGE_H, '#090312');

  // Swirling violet-black fog outside train window
  for (let i = 0; i < 12; i++) {
    const drift = ((t * (38 + (i % 4) * 22) + i * 95) % (STAGE_W + 240)) - 120;
    const wy = 24 + (i % 6) * 54 + Math.sin(t * 2.4 + i) * 14;
    const col = i % 3 === 0 ? 'rgba(168, 85, 247, 0.20)' : i % 3 === 1 ? 'rgba(88, 28, 135, 0.36)' : 'rgba(15, 6, 28, 0.65)';
    drawPixDisc(ctx, drift, wy, 105 + (i % 3) * 35, 36 + (i % 2) * 16, 6, col);
  }

  // Train window outer frame (metallic midnight compartment border)
  drawPixBorder(ctx, 0, 0, STAGE_W, STAGE_H, 24, '#110c1c');
  drawPixBorder(ctx, 24, 24, STAGE_W - 48, STAGE_H - 48, 6, '#3b1d5e');
  // Window divider bar
  px(ctx, 24, 92, STAGE_W - 48, 8, '#1a112b');

  // Waves of pale ghostly handprints slamming onto the glass!
  const handprints: Array<{ x: number; y: number; scale: number; rot: number; delay: number }> = [
    { x: 112, y: 165, scale: 0.95, rot: -0.25, delay: 0.02 },
    { x: 522, y: 148, scale: 1.0, rot: 0.30, delay: 0.07 },
    { x: 218, y: 248, scale: 0.9, rot: 0.14, delay: 0.12 },
    { x: 432, y: 262, scale: 0.95, rot: -0.18, delay: 0.17 },
    { x: 152, y: 92, scale: 0.85, rot: -0.4, delay: 0.22 },
    { x: 486, y: 86, scale: 0.88, rot: 0.38, delay: 0.27 },
    { x: 298, y: 108, scale: 0.92, rot: 0.05, delay: 0.32 },
    { x: 96, y: 274, scale: 1.05, rot: -0.12, delay: 0.37 },
    { x: 548, y: 268, scale: 1.05, rot: 0.22, delay: 0.42 },
    { x: 356, y: 278, scale: 0.98, rot: -0.08, delay: 0.48 },
    { x: 244, y: 155, scale: 1.15, rot: -0.22, delay: 0.54 },
    { x: 396, y: 162, scale: 1.15, rot: 0.20, delay: 0.58 },
  ];

  for (const hp of handprints) {
    if (p < hp.delay) continue;
    const age = p - hp.delay + idle * 0.2;
    const slam = clamp(age * 9, 0, 1);
    const slide = Math.min(28, age * 14);
    // Frosted condensation halo on slam impact
    drawPixDisc(ctx, hp.x, hp.y + slide, 36 * hp.scale * slam, 44 * hp.scale * slam, 4, 'rgba(216, 180, 254, 0.16)');
    // Downward smear streak
    px(ctx, hp.x - 16 * hp.scale, hp.y - 12 * hp.scale, 32 * hp.scale, slide + 14, 'rgba(233, 213, 255, 0.14)');
    drawPixelHand(
      ctx,
      hp.x,
      hp.y + slide,
      hp.scale * (1.28 - slam * 0.28),
      hp.rot,
      'rgba(241, 245, 249, 0.78)',
      'rgba(192, 132, 252, 0.58)',
      '#f8fafc'
    );
  }

  // Finale twin GIANT ghostly palms slamming dead-center against the glass!
  if (p >= 0.66) {
    const slamP = clamp((p - 0.66) / 0.16, 0, 1);
    const slide = clamp((p - 0.80) * 35 + idle * 6, 0, 40);
    const giantScale = 2.5 - easeOutCubic(slamP) * 0.45;

    // Frosted crack starbursts under both palms
    for (const gx of [235, 405]) {
      drawPixDisc(ctx, gx, 185 + slide, 68, 80, 4, 'rgba(243, 232, 255, 0.26)');
      for (let c = 0; c < 6; c++) {
        const a = (c / 6) * Math.PI * 2 + 0.3;
        drawPixLine(ctx, gx, 185, gx + Math.cos(a) * 95 * slamP, 185 + Math.sin(a) * 95 * slamP, 2, '#f3e8ff');
      }
    }

    drawPixelHand(ctx, 232, 192 + slide, giantScale, -0.14, '#f8fafc', '#c084fc', '#e9d5ff');
    drawPixelHand(ctx, 408, 192 + slide, giantScale, 0.14, '#f8fafc', '#c084fc', '#e9d5ff');
  }
}

function renderSeaHatchFlood(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  px(ctx, 0, 0, STAGE_W, STAGE_H, '#030c0b');

  // Rusted lighthouse bulkhead steel plating
  for (let x = 0; x < STAGE_W; x += 64) {
    px(ctx, x, 0, 2, STAGE_H, '#0f2422');
  }
  for (let y = 0; y < STAGE_H; y += 64) {
    px(ctx, 0, y, STAGE_W, 2, '#0f2422');
  }

  // Bursting circular riveted iron porthole hatch
  const burst = easeOutCubic(clamp(p * 1.4, 0, 1));
  const hCx = 320;
  const hCy = 166;
  drawPixDisc(ctx, hCx, hCy, 146, 146, 6, '#1e2928');
  drawPixDisc(ctx, hCx, hCy, 126, 126, 5, '#021210');

  // Rivets around hatch ring
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    px(ctx, hCx + Math.cos(a) * 136 - 4, hCy + Math.sin(a) * 136 - 4, 8, 8, '#475569');
  }

  // Hatch iron wheel flying off to the right
  const wheelX = hCx + burst * 290;
  const wheelY = hCy + burst * 120;
  ctx.save();
  ctx.translate(Math.round(wheelX), Math.round(wheelY));
  ctx.rotate(t * 9);
  drawPixDisc(ctx, 0, 0, 44, 44, 4, '#7c2d12');
  drawPixDisc(ctx, 0, 0, 30, 30, 4, '#021210');
  px(ctx, -42, -4, 84, 8, '#9a3412');
  px(ctx, -4, -42, 8, 84, '#9a3412');
  ctx.restore();

  // Sunken glowing lantern eyes staring from inside the dark sea hatch
  const eyeOpen = clamp((p - 0.12) * 2.4, 0, 1);
  drawSteppedGlowEye(ctx, hCx - 44, hCy - 18, 17, 13, '#fef08a', '16, 185, 129', eyeOpen, 'void', '#022c22');
  drawSteppedGlowEye(ctx, hCx + 44, hCy - 18, 17, 13, '#fef08a', '16, 185, 129', eyeOpen, 'void', '#022c22');

  // Violent green-black storm water surging upward across the entire viewport!
  const floodTop = STAGE_H - easeOutCubic(clamp(p * 1.15, 0, 1)) * (STAGE_H * 0.88) + Math.sin(idle * 4) * 8;
  px(ctx, 0, floodTop, STAGE_W, STAGE_H - floodTop + 20, 'rgba(4, 47, 46, 0.88)');
  px(ctx, 0, floodTop + 28, STAGE_W, STAGE_H - floodTop, 'rgba(2, 24, 24, 0.90)');

  // Pixelated churning white-emerald foam crests
  for (let x = 0; x < STAGE_W; x += 14) {
    const wave = Math.sin(x * 0.045 + t * 11) * 10 + Math.cos(x * 0.09 - t * 7) * 6;
    px(ctx, x, floodTop + wave - 6, 16, 10, '#6ee7b7');
    px(ctx, x + 2, floodTop + wave - 10, 10, 6, '#ecfdf5');
  }

  // Grasping barnacle-crusted undead sailor hands reaching out of the flood!
  const hands = [
    { x: 112, baseY: 360, targetY: 208, sc: 1.25, rot: 0.22, delay: 0.18 },
    { x: 528, baseY: 360, targetY: 196, sc: 1.3, rot: -0.25, delay: 0.24 },
    { x: 224, baseY: 370, targetY: 162, sc: 1.55, rot: 0.1, delay: 0.34 },
    { x: 422, baseY: 370, targetY: 168, sc: 1.55, rot: -0.12, delay: 0.40 },
    { x: 320, baseY: 380, targetY: 142, sc: 2.05, rot: 0.02, delay: 0.54 },
  ];

  for (const h of hands) {
    const rise = easeOutCubic(clamp((p - h.delay) * 2.2, 0, 1));
    if (rise <= 0.01) continue;
    const hy = h.baseY + (h.targetY - h.baseY) * rise + Math.sin(t * 5.5 + h.x) * 6;
    drawPixelHand(ctx, h.x, hy, h.sc, h.rot, '#134e4a', '#064e3b', '#a7f3d0');
    // Barnacle speckles on wrist/palm
    px(ctx, h.x - 8 * h.sc, hy + 2 * h.sc, 5, 5, '#d1fae5');
    px(ctx, h.x + 6 * h.sc, hy - 4 * h.sc, 4, 4, '#5eead4');
  }
}

function renderGearTeeth(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  px(ctx, 0, 0, STAGE_W, STAGE_H, '#120803');

  // Industrial danger amber-crimson warning stripes in background
  for (let x = -40; x < STAGE_W + 40; x += 48) {
    px(ctx, x + ((t * 40) % 48), 0, 18, STAGE_H, 'rgba(180, 83, 9, 0.12)');
  }

  // Helper to draw crisp pixel brass gear wheel
  const drawGear = (gx: number, gy: number, outerR: number, teeth: number, angle: number, mainCol: string, rimCol: string) => {
    ctx.save();
    ctx.translate(Math.round(gx), Math.round(gy));
    ctx.rotate(angle);
    // Gear teeth blocks
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      px(ctx, outerR - 14, -14, 34, 28, rimCol);
      px(ctx, outerR - 10, -10, 26, 20, mainCol);
      ctx.restore();
    }
    drawPixDisc(ctx, 0, 0, outerR, outerR, 6, rimCol);
    drawPixDisc(ctx, 0, 0, outerR - 16, outerR - 16, 6, mainCol);
    drawPixDisc(ctx, 0, 0, outerR * 0.45, outerR * 0.45, 5, '#1c0f06');
    // Spokes
    px(ctx, -outerR + 20, -12, (outerR - 20) * 2, 24, rimCol);
    px(ctx, -12, -outerR + 20, 24, (outerR - 20) * 2, rimCol);
    drawPixDisc(ctx, 0, 0, 26, 26, 4, '#fbbf24');
    ctx.restore();
  };

  const clampProg = easeInExpo(clamp(p * 1.15, 0, 1));
  const spin = t * (p < 0.85 ? 2.6 : 0.35);

  // Two colossal interlocking side gears slamming toward center
  const leftX = -65 + clampProg * 215;
  const rightX = STAGE_W + 65 - clampProg * 215;
  drawGear(leftX, 180, 158, 12, spin, '#b45309', '#78350f');
  drawGear(rightX, 180, 158, 12, -spin + 0.26, '#d97706', '#92400e');

  // Enormous snapping upper & lower clockwork jaw racks closing violently across the viewport!
  const jawClose = easeInExpo(clamp((p - 0.1) * 1.25, 0, 1));
  const topJawY = -120 + jawClose * 265 + Math.sin(idle * 8) * 1.5;
  const botJawY = STAGE_H + 120 - jawClose * 265 - Math.sin(idle * 8) * 1.5;

  px(ctx, 0, topJawY - 160, STAGE_W, 160, '#451a03');
  px(ctx, 0, topJawY - 18, STAGE_W, 18, '#b45309');
  px(ctx, 0, botJawY, STAGE_W, 160, '#451a03');
  px(ctx, 0, botJawY, STAGE_W, 18, '#b45309');

  // Interlocking razor brass teeth along upper & lower jaw plates
  for (let x = 0; x < STAGE_W; x += 48) {
    // Upper teeth pointing down
    px(ctx, x + 6, topJawY, 26, 36, '#d97706');
    px(ctx, x + 10, topJawY + 26, 18, 16, '#fbbf24');
    // Lower teeth offset by 24px pointing up
    px(ctx, x + 30, botJawY - 36, 26, 36, '#d97706');
    px(ctx, x + 34, botJawY - 42, 18, 16, '#fbbf24');
  }

  // Explosive shower of flying orange-gold pixel sparks upon jaw crunch!
  if (p >= 0.62) {
    const spDt = p - 0.62 + idle * 0.4;
    for (let i = 0; i < 32; i++) {
      const ang = hash01(i * 17 + 4) * Math.PI * 2;
      const spd = 120 + hash01(i * 9 + 1) * 340;
      const sx = 320 + Math.cos(ang) * spd * ((spDt * 1.4) % 1.2);
      const sy = 180 + Math.sin(ang) * spd * ((spDt * 1.4) % 1.2);
      px(ctx, sx, sy, 8, 4, i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#fbbf24' : '#f97316');
    }
  }
}

function renderCrackedFoxMask(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  px(ctx, 0, 0, STAGE_W, STAGE_H, '#120307');

  // Row of 7 shrine lanterns across top snuffing out from crimson -> ghostly pale cyan!
  for (let i = 0; i < 7; i++) {
    const lx = 56 + i * 88;
    const snuffed = p > i * 0.08;
    px(ctx, lx - 2, 0, 4, 24, '#3f1d28');
    drawPixDisc(ctx, lx, 44, 18, 22, 3, snuffed ? '#0f2933' : '#991b1b');
    drawPixDisc(ctx, lx, 44, 12, 15, 2, snuffed ? '#67e8f9' : '#f43f5e');
    px(ctx, lx - 14, 22, 28, 5, '#1e1b24');
    px(ctx, lx - 14, 64, 28, 5, '#1e1b24');
  }

  // Monumental Kitsune Fox Mask surging forward and SPLITTING WIDE OPEN!
  const lunge = easeOutCubic(clamp(p * 1.15, 0, 1));
  const split = easeOutCubic(clamp((p - 0.48) / 0.42, 0, 1));
  const maskScale = 0.62 + lunge * 0.68;
  const cx = 320;
  const cy = 196 + Math.sin(idle * 3.5) * 4;
  const splitGap = split * 72;

  // Pitch-black abyssal void exposed inside the split mask with blazing crimson demon eyes!
  if (split > 0.05) {
    px(ctx, cx - splitGap - 18, cy - 110 * maskScale, (splitGap + 18) * 2, 210 * maskScale, '#020104');
    const demonOpen = clamp(split * 1.8, 0, 1);
    drawSteppedGlowEye(ctx, cx - 24, cy - 14, 18, 12, '#fecdd3', '244, 63, 94', demonOpen, 'slit', '#090105');
    drawSteppedGlowEye(ctx, cx + 24, cy - 14, 18, 12, '#fecdd3', '244, 63, 94', demonOpen, 'slit', '#090105');
    // Jagged dark-crimson fanged grin in the void
    for (let f = -3; f <= 3; f++) {
      px(ctx, cx + f * 12 - 3, cy + 36, 6, 14 + (Math.abs(f) % 2) * 8, '#fda4af');
    }
  }

  // Draw Left and Right porcelain halves of the Kitsune Fox Mask
  const drawMaskHalf = (side: -1 | 1) => {
    ctx.save();
    ctx.translate(Math.round(cx + side * splitGap), Math.round(cy));
    ctx.rotate(side * split * 0.16);
    const s = maskScale;

    // Pointed fox ear
    for (let row = 0; row < 12; row++) {
      const ew = Math.max(4, (12 - row) * 4 * s);
      px(ctx, side > 0 ? 18 * s : -18 * s - ew, (-128 + row * 7) * s, ew, 8 * s, '#f8fafc');
      if (row > 2 && row < 10) {
        const iw = Math.max(2, ew * 0.48);
        px(ctx, side > 0 ? 24 * s : -24 * s - iw, (-126 + row * 7) * s, iw, 6 * s, '#e11d48');
      }
    }

    // Porcelain cheek & snout half
    for (let row = 0; row < 20; row++) {
      const f = row / 20;
      const hw = (1 - f * 0.72) * 98 * s;
      const y = (-68 + row * 9) * s;
      px(ctx, side > 0 ? 0 : -hw, y, hw, 10 * s, '#f1f5f9');
      // Subtle porcelain rim shade
      px(ctx, side > 0 ? hw - 8 * s : -hw, y, 8 * s, 10 * s, '#cbd5e1');
    }

    // Traditional crimson fox cheek markings & slanted eye slit
    const ex = side * 44 * s;
    px(ctx, ex - 22 * s, -24 * s, 44 * s, 10 * s, '#be123c');
    px(ctx, ex - 16 * s, -22 * s, 32 * s, 6 * s, '#090205');
    // Blazing crimson glow inside fox mask eye slit
    px(ctx, ex - 6 * s, -21 * s, 12 * s, 4 * s, '#fb7185');
    // Crimson whisker swirls
    px(ctx, side > 0 ? 18 * s : -62 * s, 16 * s, 44 * s, 5 * s, '#e11d48');
    px(ctx, side > 0 ? 14 * s : -50 * s, 30 * s, 36 * s, 4 * s, '#be123c');

    // Jagged fracture edge along centerline
    for (let j = -68; j < 105; j += 14) {
      const jx = (j % 28 === 0 ? 4 : -4) * s;
      px(ctx, jx - 2, j * s, 5, 14 * s, '#1e1b24');
    }

    ctx.restore();
  };

  drawMaskHalf(-1);
  drawMaskHalf(1);

  // Snapping cursed white paper ofuda talismans whipping across screen
  for (let i = 0; i < 8; i++) {
    const tx = ((i * 117 + t * (190 + (i % 3) * 70)) % (STAGE_W + 120)) - 60;
    const ty = 45 + ((i * 67) % 270) + Math.sin(t * 9 + i) * 18;
    ctx.save();
    ctx.translate(Math.round(tx), Math.round(ty));
    ctx.rotate(Math.sin(t * 7 + i) * 0.55);
    px(ctx, -12, -26, 24, 52, '#f8fafc');
    drawPixBorder(ctx, -10, -24, 20, 48, 2, '#e11d48');
    px(ctx, -3, -16, 6, 32, '#be123c');
    px(ctx, -7, -6, 14, 4, '#be123c');
    ctx.restore();
  }
}

function renderWhiteFlameLantern(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  px(ctx, 0, 0, STAGE_W, STAGE_H, '#040912');

  // Stone shrine stairs receding into eerie cyan-crimson mist
  for (let s = 0; s < 8; s++) {
    const sy = 210 + s * 20;
    const sw = 240 + s * 48;
    px(ctx, 320 - sw / 2, sy, sw, 16, s % 2 === 0 ? '#0d1726' : '#132236');
    px(ctx, 320 - sw / 2, sy, sw, 3, '#1e3a5f');
  }

  // Swirling cold white-cyan ghost-fire curling upward around the 100th lantern
  const flare = easeOutCubic(p);
  const lx = 320;
  const ly = 166 + Math.sin(t * 3.4) * 6;

  // Multi-ring stepped pale ghost-fire aura (ZERO blur)
  drawPixDisc(ctx, lx, ly, 165 * (0.6 + flare * 0.6), 145 * (0.6 + flare * 0.6), 8, 'rgba(103, 232, 249, 0.08)');
  drawPixDisc(ctx, lx, ly, 112 * (0.6 + flare * 0.5), 112 * (0.6 + flare * 0.5), 6, 'rgba(186, 230, 253, 0.14)');

  // Curling pixel ghost-flame ribbons rising around the lantern
  for (let f = 0; f < 16; f++) {
    const phase = (t * 2.1 + f * 0.37) % 1;
    const spiralX = lx + Math.sin(phase * 7.5 + f) * (42 + phase * 86);
    const spiralY = ly + 72 - phase * 240;
    const sz = Math.max(4, Math.round((1 - phase) * 20));
    px(ctx, spiralX - sz / 2, spiralY, sz, sz * 1.4, phase < 0.45 ? '#f0f9ff' : '#67e8f9');
  }

  // The cursed 100th Paper Lantern dead-center
  const lScale = 0.72 + flare * 0.62;
  px(ctx, lx - 3, 0, 6, ly - 64 * lScale, '#334155');
  px(ctx, lx - 38 * lScale, ly - 64 * lScale, 76 * lScale, 12 * lScale, '#0f172a');
  px(ctx, lx - 38 * lScale, ly + 52 * lScale, 76 * lScale, 12 * lScale, '#0f172a');
  drawPixDisc(ctx, lx, ly, 56 * lScale, 60 * lScale, 4, '#e0f2fe');
  drawPixDisc(ctx, lx, ly, 42 * lScale, 48 * lScale, 4, '#ffffff');
  // Lantern horizontal ribs
  for (let ry = -36; ry <= 36; ry += 18) {
    px(ctx, lx - 50 * lScale, ly + ry * lScale, 100 * lScale, 3, 'rgba(14, 116, 144, 0.35)');
  }
  // Eerie dark ink kanji-like glyph ("百") & hidden watching eye inside lantern
  px(ctx, lx - 20 * lScale, ly - 26 * lScale, 40 * lScale, 5 * lScale, '#082f49');
  drawPixBorder(ctx, lx - 16 * lScale, ly - 10 * lScale, 32 * lScale, 34 * lScale, 4, '#082f49');
  drawSteppedGlowEye(ctx, lx, ly + 6 * lScale, 13 * lScale, 8 * lScale, '#0c4a6e', '6, 182, 212', clamp((p - 0.25) * 2.5, 0, 1), 'slit', '#e0f2fe');

  // Shadowy pitch-black claws closing violently around ALL FOUR screen edges!
  const clawClose = easeOutCubic(clamp((p - 0.12) * 1.2, 0, 1));
  const reach = clawClose * 145 + Math.sin(idle * 5) * 6;
  const edgeClaws: Array<[number, number, number]> = [
    [reach - 40, 88, 1.45],
    [reach - 30, 268, 1.25],
    [STAGE_W - reach + 40, 92, -1.45],
    [STAGE_W - reach + 30, 272, -1.25],
    [185, reach - 35, 3.0],
    [455, reach - 35, 3.28],
    [195, STAGE_H - reach + 35, 0.15],
    [445, STAGE_H - reach + 35, -0.15],
  ];
  for (const [cx, cy, rot] of edgeClaws) {
    drawPixelHand(ctx, cx, cy, 1.45 + clawClose * 0.55, rot, '#03050a', '#0c1322', '#67e8f9');
  }
}

function renderCursedChestEyes(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  px(ctx, 0, 0, STAGE_W, STAGE_H, '#020b0e');

  // Splintering timber chest & crimson blood seals
  const burst = easeOutCubic(clamp(p * 1.3, 0, 1));

  // Eerie swirling teal-green cursed smoke pouring out from chest maw
  for (let i = 0; i < 16; i++) {
    const ang = -Math.PI * 0.1 - hash01(i * 11) * Math.PI * 0.8;
    const dist = (30 + burst * 260) * (0.4 + hash01(i * 5) * 0.8) + Math.sin(t * 3.5 + i) * 10;
    const sx = 320 + Math.cos(ang) * dist;
    const sy = 250 + Math.sin(ang) * dist;
    const rad = 28 + (i % 4) * 16;
    drawPixDisc(ctx, sx, sy, rad, rad * 0.8, 6, i % 2 === 0 ? 'rgba(20, 184, 166, 0.24)' : 'rgba(6, 78, 59, 0.36)');
  }

  // Chest lower body (shuddering dark oak + iron bands)
  const shakeX = p < 0.5 ? Math.sin(t * 45) * 5 : 0;
  px(ctx, 130 + shakeX, 232, 380, 128, '#2b1810');
  px(ctx, 130 + shakeX, 232, 380, 18, '#020608'); // gaping interior shadow
  // Rusted iron straps
  for (const bx of [158, 304, 452]) {
    px(ctx, bx + shakeX, 232, 26, 128, '#334155');
    px(ctx, bx + 4 + shakeX, 240, 18, 120, '#1e293b');
  }
  // Broken crimson wax seal halves
  px(ctx, 294 - burst * 40, 264 + burst * 20, 20, 22, '#991b1b');
  px(ctx, 326 + burst * 40, 264 + burst * 18, 20, 22, '#be123c');

  // Chest lid blown violently backward & flying wood splinters
  const lidLift = burst * 185;
  px(ctx, 122, 164 - lidLift, 396, 66, '#3a2015');
  drawPixBorder(ctx, 122, 164 - lidLift, 396, 66, 8, '#1e293b');

  for (let i = 0; i < 16; i++) {
    const ang = -Math.PI * 0.15 - hash01(i * 19) * Math.PI * 0.7;
    const dist = burst * (110 + hash01(i * 7) * 230);
    const wx = 320 + Math.cos(ang) * dist;
    const wy = 225 + Math.sin(ang) * dist;
    px(ctx, wx, wy, 18 + (i % 3) * 8, 6, i % 2 === 0 ? '#5c3322' : '#78350f');
  }

  // LUNGING SKELETAL CAPTAIN SKULL & TWO BLAZING TOXIC-TEAL EYES!
  const lunge = easeOutCubic(clamp((p - 0.14) * 1.25, 0, 1));
  const sc = 0.45 + lunge * 1.15 + Math.sin(idle * 4) * 0.04;
  const cx = 320;
  const cy = 225 - lunge * 54 + Math.sin(idle * 3.2) * 5;

  // Shadowy pirate tricorne hat silhouette
  px(ctx, cx - 125 * sc, cy - 86 * sc, 250 * sc, 26 * sc, '#041216');
  drawPixDisc(ctx, cx, cy - 92 * sc, 72 * sc, 36 * sc, 5, '#071e24');
  // Bony skull cranium & hollow cheekbones
  drawPixDisc(ctx, cx, cy - 20 * sc, 66 * sc, 64 * sc, 5, '#134e4a');
  drawPixDisc(ctx, cx, cy - 22 * sc, 58 * sc, 56 * sc, 4, '#cbd5e1');
  px(ctx, cx - 38 * sc, cy + 16 * sc, 76 * sc, 36 * sc, '#94a3b8');
  // Skeletal grin teeth
  for (let ti = -3; ti <= 3; ti++) {
    px(ctx, cx + ti * 10 * sc - 3 * sc, cy + 28 * sc, 6 * sc, 22 * sc, '#e2e8f0');
    px(ctx, cx + ti * 10 * sc + 3 * sc, cy + 28 * sc, 4 * sc, 22 * sc, '#020617');
  }
  // Hollow nasal cavity
  px(ctx, cx - 8 * sc, cy - 2 * sc, 16 * sc, 18 * sc, '#020617');

  // Deep hollow eye sockets + blazing glowing skeletal captain eyes!
  drawPixDisc(ctx, cx - 28 * sc, cy - 24 * sc, 20 * sc, 18 * sc, 3, '#020617');
  drawPixDisc(ctx, cx + 28 * sc, cy - 24 * sc, 20 * sc, 18 * sc, 3, '#020617');
  const eyeOpen = clamp((p - 0.16) * 2.8, 0, 1);
  drawSteppedGlowEye(ctx, cx - 28 * sc, cy - 24 * sc, 13 * sc, 11 * sc, '#ccfbf1', '20, 184, 166', eyeOpen, 'dot', '#042f2e');
  drawSteppedGlowEye(ctx, cx + 28 * sc, cy - 24 * sc, 13 * sc, 11 * sc, '#ccfbf1', '20, 184, 166', eyeOpen, 'dot', '#042f2e');
}

function renderAbyssalChains(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  // Viewport dragging downward into pitch-black glowing sea abyss
  const dragDepth = easeInExpo(clamp((p - 0.35) * 1.45, 0, 1));
  px(ctx, 0, 0, STAGE_W, STAGE_H, '#020710');

  // Bioluminescent coral trench walls streaking UPWARD as you are dragged DOWN!
  const scrollY = (t * 280 + dragDepth * 420) % 120;
  for (let i = -1; i < 5; i++) {
    const y = i * 120 - scrollY;
    // Left & right jagged trench cliffs
    px(ctx, 0, y, 108 + (i % 2) * 28, 122, '#071728');
    px(ctx, STAGE_W - 108 - ((i + 1) % 2) * 28, y, 140, 122, '#071728');
    // Glowing cyan deep-sea coral veins
    px(ctx, 94 + (i % 2) * 22, y + 24, 12, 52, '#0891b2');
    px(ctx, STAGE_W - 110 - ((i + 1) % 2) * 22, y + 36, 12, 48, '#06b6d4');
  }

  // Rising bioluminescent bubbles
  for (let b = 0; b < 22; b++) {
    const bx = 60 + hash01(b * 13) * (STAGE_W - 120);
    const by = STAGE_H - ((t * (140 + (b % 5) * 55) + b * 65) % (STAGE_H + 40));
    const bs = 4 + (b % 3) * 3;
    px(ctx, bx, by, bs, bs, '#67e8f9');
  }

  // Glowing abyssal deep-sea eyes waiting at the bottom of the trench
  const eyesY = 395 - dragDepth * 145 + Math.sin(idle * 3.5) * 5;
  drawSteppedGlowEye(ctx, 245, eyesY, 22, 12, '#cffafe', '6, 182, 212', clamp(p * 1.8, 0, 1), 'slit', '#020617');
  drawSteppedGlowEye(ctx, 395, eyesY, 22, 12, '#cffafe', '6, 182, 212', clamp(p * 1.8, 0, 1), 'slit', '#020617');

  // Helper to draw a heavy rusted iron anchor chain link-by-link
  const drawAnchorChain = (x0: number, y0: number, x1: number, y1: number, prog: number, linkSize: number) => {
    const cProg = clamp(prog, 0, 1);
    if (cProg <= 0.01) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy) * cProg;
    const ang = Math.atan2(dy, dx);
    const count = Math.max(1, Math.floor(dist / (linkSize * 1.15)));
    for (let i = 0; i <= count; i++) {
      const f = i / Math.max(1, count);
      const lx = x0 + dx * cProg * f;
      const ly = y0 + dy * cProg * f;
      ctx.save();
      ctx.translate(Math.round(lx), Math.round(ly));
      ctx.rotate(ang);
      if (i % 2 === 0) {
        drawPixBorder(ctx, -linkSize, -linkSize * 0.58, linkSize * 2, linkSize * 1.16, Math.max(4, linkSize * 0.34), '#475569');
        px(ctx, -linkSize * 0.6, -linkSize * 0.56, linkSize * 1.2, 4, '#94a3b8');
        px(ctx, -linkSize * 0.8, linkSize * 0.2, linkSize * 0.6, 5, '#9a3412'); // rust patch
      } else {
        px(ctx, -linkSize * 0.85, -linkSize * 0.25, linkSize * 1.7, linkSize * 0.5, '#64748b');
        px(ctx, -linkSize * 0.5, -linkSize * 0.14, linkSize, 4, '#cbd5e1');
      }
      ctx.restore();
    }
  };

  // 4 heavy rusted anchor chains whipping diagonally across the screen in rapid violent strikes!
  drawAnchorChain(-30, 35, 670, 325, (p - 0.02) * 3.4, 18);
  drawAnchorChain(670, 45, -30, 315, (p - 0.18) * 3.4, 18);
  drawAnchorChain(-20, 260, 660, 95, (p - 0.34) * 3.4, 21);
  drawAnchorChain(660, 275, -20, 80, (p - 0.50) * 3.4, 21);

  // Dark abyssal water closing from top as player sinks
  px(ctx, 0, 0, STAGE_W, dragDepth * 135, 'rgba(2, 6, 18, 0.78)');
}

// 13. neck_snap_crimson — High-Impact Pixel-Art Neck-Snap & Crimson Splatter CG
function renderNeckSnapCrimson(
  ctx: CanvasRenderingContext2D,
  p: number,
  idle: number,
  t: number
): void {
  const snapped = p >= 0.36;
  const snapP = clamp((p - 0.36) / 0.64, 0, 1);

  ctx.save();
  // Violent permanent head-tilt collapse after the snap moment!
  if (snapped) {
    const tilt = easeOutCubic(clamp(snapP * 2.2, 0, 1)) * 0.42;
    ctx.translate(STAGE_W / 2, STAGE_H / 2);
    ctx.rotate(tilt);
    ctx.translate(-STAGE_W / 2, -STAGE_H / 2);
  }

  // Dark wooden floorboards & crimson-splashed hallway floor backdrop
  px(ctx, -80, -80, STAGE_W + 160, STAGE_H + 160, '#0a0307');
  for (let y = 0; y < STAGE_H + 100; y += 22) {
    px(ctx, -80, y, STAGE_W + 160, 2, '#1f0b12');
    px(ctx, -80, y + 2, STAGE_W + 160, 18, y % 44 === 0 ? '#14070c' : '#100509');
  }

  // Expanding dark-crimson pixel blood pool across the wooden floor after snap
  if (snapped) {
    const poolRx = 70 + easeOutCubic(snapP) * 235 + Math.sin(idle * 1.4) * 6;
    const poolRy = 34 + easeOutCubic(snapP) * 118;
    drawPixDisc(ctx, STAGE_W / 2, STAGE_H * 0.66, poolRx, poolRy, 4, '#5c0614');
    drawPixDisc(ctx, STAGE_W / 2 + 18, STAGE_H * 0.68, poolRx * 0.72, poolRy * 0.68, 4, '#880d1e');
    drawPixDisc(ctx, STAGE_W / 2 - 22, STAGE_H * 0.64, poolRx * 0.45, poolRy * 0.44, 3, '#b91c1c');

    // Explosive radial crimson pixel blood droplets spraying outward across the floor & lens!
    for (let i = 0; i < 48; i++) {
      const ang = hash01(i * 17.3) * Math.PI * 2;
      const maxR = 65 + hash01(i * 31.1) * 270;
      const r = easeOutCubic(snapP) * maxR;
      const bx = STAGE_W / 2 + Math.cos(ang) * r;
      const by = STAGE_H * 0.52 + Math.sin(ang) * r * 0.72;
      const sz = 4 + Math.floor(hash01(i * 7.9) * 10);
      px(ctx, bx - sz / 2, by - sz / 2, sz, sz, i % 3 === 0 ? '#dc2626' : '#7f1d1d');
      if (i % 4 === 0) {
        // Dripping crimson streak
        px(ctx, bx, by, 3, 14 + Math.round(snapP * 28), '#991b1b');
      }
    }
  }

  // Towering pale blood-eyed Fireplace/Stalker entity looming directly above
  const loomY = snapped ? 148 : 178 - p * 40;
  drawPixDisc(ctx, STAGE_W / 2, loomY, 96, 114, 4, '#11060b');
  drawPixDisc(ctx, STAGE_W / 2, loomY - 8, 72, 86, 4, '#cbd5e1');
  // Hollow bleeding eye sockets pouring thick pixel blood streams
  for (const side of [-1, 1]) {
    const ex = STAGE_W / 2 + side * 34;
    const ey = loomY - 22;
    drawPixDisc(ctx, ex, ey, 22, 16, 2, '#020104');
    drawSteppedGlowEye(ctx, ex, ey, 11, 8, '#ef4444', '220, 38, 38', 1, 'dot', '#ffffff');
    // Pouring blood tears
    const tearH = 44 + Math.round((t * 36 + (side > 0 ? 12 : 0)) % 36);
    px(ctx, ex - 4, ey + 10, 8, tearH, '#991b1b');
    px(ctx, ex - 2, ey + 12, 4, tearH - 4, '#dc2626');
  }
  // Jagged roaring grin
  drawPixDisc(ctx, STAGE_W / 2, loomY + 34, 44, 20, 3, '#020104');
  for (let tx = -30; tx <= 30; tx += 10) {
    px(ctx, STAGE_W / 2 + tx - 2, loomY + 18, 5, 10, '#f8fafc');
    px(ctx, STAGE_W / 2 + tx, loomY + 42, 5, 10, '#f8fafc');
  }

  // Pale skeletal claws wrenching inward from left & right (the neck-snap torque!)
  const grip = easeOutCubic(clamp(p * 2.4, 0, 1));
  drawPixelHand(
    ctx,
    92 + grip * 138,
    STAGE_H * 0.52 + (snapped ? -22 : 0),
    2.6,
    snapped ? 0.92 : 0.36,
    '#e2e8f0',
    '#64748b',
    '#dc2626'
  );
  drawPixelHand(
    ctx,
    STAGE_W - 92 - grip * 138,
    STAGE_H * 0.54 + (snapped ? 26 : 0),
    2.6,
    snapped ? -0.95 : -0.36,
    '#e2e8f0',
    '#64748b',
    '#dc2626'
  );

  // Brief stark bone-crack white flash right at the snap frame (p = 0.36..0.44)
  if (p >= 0.36 && p <= 0.45) {
    const f = 1 - Math.abs(p - 0.39) / 0.06;
    if (f > 0.02) {
      px(ctx, -80, -80, STAGE_W + 160, STAGE_H + 160, `rgba(255, 241, 242, ${(f * 0.85).toFixed(3)})`);
    }
  }

  ctx.restore();
}

function renderBespokeDeathVisual(
  ctx: CanvasRenderingContext2D,
  def: HorrorDeathDef,
  p: number,
  idle: number,
  t: number
): void {
  switch (def.visualKind) {
    case 'whale_maw':
      renderWhaleMaw(ctx, p, idle, t);
      break;
    case 'cloak_gaze':
      renderCloakGaze(ctx, p, idle, t);
      break;
    case 'poison_shatter':
      renderPoisonShatter(ctx, p, idle, t);
      break;
    case 'chimney_blade':
      renderChimneyBlade(ctx, p, idle, t);
      break;
    case 'seat44_conductor':
      renderSeat44Conductor(ctx, p, idle, t);
      break;
    case 'mist_hands':
      renderMistHands(ctx, p, idle, t);
      break;
    case 'sea_hatch_flood':
      renderSeaHatchFlood(ctx, p, idle, t);
      break;
    case 'gear_teeth':
      renderGearTeeth(ctx, p, idle, t);
      break;
    case 'cracked_fox_mask':
      renderCrackedFoxMask(ctx, p, idle, t);
      break;
    case 'white_flame_lantern':
      renderWhiteFlameLantern(ctx, p, idle, t);
      break;
    case 'cursed_chest_eyes':
      renderCursedChestEyes(ctx, p, idle, t);
      break;
    case 'abyssal_chains':
      renderAbyssalChains(ctx, p, idle, t);
      break;
    case 'neck_snap_crimson':
      renderNeckSnapCrimson(ctx, p, idle, t);
      break;
  }
}

// ============================================================================
// Psychological Horror Close-Up Layer (Uncanny Hollow Stare, Unhinged Jaw,
// Glass-Grabbing Pale Hands & High-Contrast VHS Negative Grain — ZERO blur!)
// ============================================================================

function drawUncannyBuildupStare(
  ctx: CanvasRenderingContext2D,
  def: HorrorDeathDef,
  creep: number,
  t: number
): void {
  // TRANSPARENT start over the live game room: the actual scene you are standing in
  // goes dead silent, drains of warmth, and darkens around you before the strike!
  ctx.clearRect(0, 0, STAGE_W, STAGE_H);

  // Progressive cold desaturated gloom creeping over the live room (0.14 -> 0.82)
  const roomDark = 0.14 + creep * 0.68;
  px(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(5, 8, 7, ${roomDark.toFixed(3)})`);

  // Faint creeping silhouette of the bespoke entity emerging out of the live room's shadow
  if (creep > 0.28) {
    ctx.save();
    const zoom = 1.0 + creep * 0.18;
    ctx.translate(STAGE_W / 2, STAGE_H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-STAGE_W / 2, -STAGE_H / 2);
    ctx.globalAlpha = clamp((creep - 0.28) * 0.42, 0, 0.3);
    renderBespokeDeathVisual(ctx, def, 0.12 + creep * 0.14, 0, t);
    ctx.restore();
  }

  // Uncanny fourth-wall staring pinprick eyes slowly materializing directly inside the darkened room
  if (creep > 0.22) {
    const eyeAlpha = clamp((creep - 0.22) / 0.55, 0, 1);
    const eyeSep = Math.round(52 + creep * 18);
    const eyeY = Math.round(STAGE_H * 0.43);
    const jitterX = creep > 0.72 ? Math.round((hash01(Math.floor(t * 28)) - 0.5) * 4) : 0;

    ctx.save();
    ctx.globalAlpha = eyeAlpha;
    for (const side of [-1, 1]) {
      const ex = STAGE_W / 2 + side * eyeSep + jitterX;
      // Sunken pitch-black orbital hollow
      drawPixDisc(ctx, ex, eyeY, 22, 14, 2, '#020203');
      // Pale bloodshot sclera ring
      drawPixDisc(ctx, ex, eyeY, 13, 8, 2, '#cbd5e1');
      // Crimson capillary ticks at eye corners
      px(ctx, ex - 12, eyeY - 1, 4, 2, '#991b1b');
      px(ctx, ex + 8, eyeY, 4, 2, '#991b1b');
      // Tiny pinprick pupil locked directly onto the player
      px(ctx, ex - 2, eyeY - 2, 4, 4, '#020203');
      px(ctx, ex, eyeY - 1, 1, 1, '#f8fafc');
    }
    ctx.restore();
  }

  // Dense analog VHS film grain specks over the live room
  for (let g = 0; g < 68; g++) {
    const gx = Math.floor(hash01(g * 17.3 + Math.floor(t * 24)) * STAGE_W);
    const gy = Math.floor(hash01(g * 31.7 + Math.floor(t * 24)) * STAGE_H);
    const bright = hash01(g * 9.1 + Math.floor(t * 15)) > 0.5;
    px(ctx, gx, gy, 3, 2, bright ? 'rgba(203, 213, 225, 0.14)' : 'rgba(0, 0, 0, 0.35)');
  }

  // Eerie whispered fourth-wall warning text at bottom during dead silence
  if (creep > 0.18) {
    ctx.save();
    ctx.font = 'bold 14px "Microsoft YaHei", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const whisper =
      creep < 0.58
        ? '……有什么东西，停在了你的身后。'
        : '……别回头。它已经贴上你的后颈了。';
    ctx.fillStyle = `rgba(226, 232, 240, ${(0.45 + creep * 0.48).toFixed(3)})`;
    ctx.fillText(whisper, STAGE_W / 2, STAGE_H - 36);
    ctx.restore();
  }

  drawCrtScanlines(ctx, 0.28 * (0.4 + creep * 0.6));
  drawSteppedVignette(ctx, '0, 0, 0', 0.45 + creep * 0.52);
}

function drawCloseUpTerrorFaceOverlay(
  ctx: CanvasRenderingContext2D,
  def: HorrorDeathDef,
  lunge: number,
  t: number,
  invertPolarity: 'normal' | 'white_neg' | 'black_neg'
): void {
  const twitchTick = Math.floor(t * 22);
  const tx = Math.round((hash01(twitchTick * 13.1) - 0.5) * 14 * lunge);
  const ty = Math.round((hash01(twitchTick * 29.7) - 0.5) * 10 * lunge);
  const cx = STAGE_W / 2 + tx;
  const cy = STAGE_H * 0.45 + ty;

  const skinCol =
    invertPolarity === 'white_neg'
      ? '#09090b'
      : invertPolarity === 'black_neg'
      ? '#f8fafc'
      : 'rgba(226, 232, 240, 0.24)';
  const socketCol = invertPolarity === 'white_neg' ? '#f8fafc' : '#030205';
  const irisCol = invertPolarity === 'white_neg' ? '#09090b' : '#f8fafc';
  const bloodCol = invertPolarity === 'white_neg' ? '#18181b' : '#b91c1c';

  // Subtle corpse-pale spectral face contours framing the bespoke entity
  const faceScale = 0.85 + easeOutCubic(lunge) * 0.52;
  drawPixDisc(ctx, cx, cy + 8, 128 * faceScale, 152 * faceScale, 6, skinCol);

  // Oversized hollow staring eye sockets locked directly on the player
  const eyeOffset = Math.round(66 * faceScale);
  const eyeY = Math.round(cy - 26 * faceScale);
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeOffset;
    drawPixDisc(ctx, ex, eyeY, Math.round(38 * faceScale), Math.round(28 * faceScale), 3, socketCol);
    // Blood-streaked sclera & pinprick locked pupil
    drawPixDisc(ctx, ex, eyeY, Math.round(20 * faceScale), Math.round(14 * faceScale), 2, irisCol);
    // Jagged blood veins radiating from sockets
    drawPixLine(ctx, ex - 22, eyeY + 14, ex - 30, eyeY + 54, 3, bloodCol);
    drawPixLine(ctx, ex + 10, eyeY + 18, ex + 16, eyeY + 62, 2, bloodCol);
    // Unblinking pinprick pupil + crimson rim
    drawPixDisc(ctx, ex, eyeY, 6, 6, 2, def.accentHex);
    px(ctx, ex - 3, eyeY - 3, 6, 6, '#020104');
    px(ctx, ex - 1, eyeY - 1, 2, 2, '#ffffff');
  }

  // Unhinged screaming shadow maw stretching downward with jagged pixel teeth
  const jawOpen = Math.round(46 * faceScale * (0.65 + 0.35 * Math.sin(t * 36)));
  const mouthY = Math.round(cy + 62 * faceScale);
  drawPixDisc(ctx, cx, mouthY, Math.round(58 * faceScale), jawOpen, 3, socketCol);
  // Jagged upper & lower pixel teeth
  for (let i = -4; i <= 4; i++) {
    const toothX = cx + i * Math.round(11 * faceScale);
    const toothH = 8 + (Math.abs(i) % 2) * 5;
    px(ctx, toothX - 3, mouthY - jawOpen + 2, 6, toothH, irisCol);
    px(ctx, toothX - 3, mouthY + jawOpen - toothH - 2, 6, toothH, irisCol);
  }
  // Vertical crimson drips running from the unhinged jaw
  for (let d = -3; d <= 3; d++) {
    const dx = cx + d * 16;
    const dh = 24 + Math.round(((t * 60 + Math.abs(d) * 19) % 44));
    px(ctx, dx, mouthY + jawOpen - 4, 3, dh, bloodCol);
  }

  // Pale corpse hands slamming onto the left & right edges of the screen glass!
  const handGrip = easeOutCubic(clamp(lunge * 1.15, 0, 1));
  const handFill = invertPolarity === 'white_neg' ? '#09090b' : '#d4d4d8';
  const handShade = invertPolarity === 'white_neg' ? '#27272a' : '#52525b';
  drawPixelHand(
    ctx,
    -26 + handGrip * 76,
    STAGE_H * 0.56 + ty * 0.6,
    2.2,
    0.42,
    handFill,
    handShade,
    bloodCol
  );
  drawPixelHand(
    ctx,
    STAGE_W + 26 - handGrip * 76,
    STAGE_H * 0.54 - ty * 0.6,
    2.2,
    -0.42,
    handFill,
    handShade,
    bloodCol
  );
}

// ============================================================================
// Main Modal Component
// ============================================================================

export function HorrorDeathSequenceModal({
  deathId,
  onRetry,
  onExit,
}: HorrorDeathSequenceModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const lastRecordedRef = useRef<HorrorDeathId | null>(null);

  const [codexCount, setCodexCount] = useState<number>(() => loadHorrorDeaths().length);
  const [isNewCodex, setIsNewCodex] = useState<boolean>(false);
  const [showDeathCard, setShowDeathCard] = useState<boolean>(false);

  const def: HorrorDeathDef | null = deathId ? HORROR_DEATH_DEFS[deathId] : null;

  // Fire psychological dead-silence buildup at t=0, violent shriek strike at t=820ms,
  // and reveal tragic dossier card at t=2050ms!
  useEffect(() => {
    if (!deathId) {
      lastRecordedRef.current = null;
      setShowDeathCard(false);
      setIsNewCodex(false);
      if (stageWrapRef.current) {
        stageWrapRef.current.style.transform = 'translate3d(0px, 0px, 0)';
      }
      return;
    }

    if (lastRecordedRef.current !== deathId) {
      lastRecordedRef.current = deathId;
      horrorAudio.playJumpscareBuildup();
      const rec = recordHorrorDeath(deathId);
      setCodexCount(rec.deaths.length);
      setIsNewCodex(rec.isNew);
    }

    setShowDeathCard(false);
    const strikeTimer = window.setTimeout(() => {
      horrorAudio.playJumpscareStinger();
      if (HORROR_DEATH_DEFS[deathId]?.visualKind === 'neck_snap_crimson') {
        window.setTimeout(() => horrorAudio.playBoneSnap(), 280);
      }
    }, 820);

    const revealTimer = window.setTimeout(() => {
      setShowDeathCard(true);
    }, 2050);

    return () => {
      window.clearTimeout(strikeTimer);
      window.clearTimeout(revealTimer);
    };
  }, [deathId]);

  // 60fps 3-Act Psychological Horror Choreography:
  //   Phase 1 (0.00s - 0.82s): Dead-silence uncanny creep + fourth-wall staring pinprick eyes
  //   Phase 2 (0.82s - 1.95s): Sudden negative-invert B&W flash + 2.2x close-up face lunge + glass hands
  //   Phase 3 (1.95s+):        Frozen monochrome-crimson cursed-photo aftershock with erratic twitches
  useEffect(() => {
    if (!deathId || !def) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startMs = performance.now();
    const [accR, accG, accB] = hexToRgbTuple(def.accentHex);
    const accentRgb = `${accR}, ${accG}, ${accB}`;
    const STRIKE_T = 0.82;

    const renderFrame = (nowMs: number) => {
      const t = (nowMs - startMs) / 1000;
      ctx.imageSmoothingEnabled = false;

      // Erratic cursed-photograph shake: DEAD STILL in Phase 1, VIOLENT jerky snap in Phase 2,
      // occasional unsettling single-frame twitch in Phase 3!
      let shakeAmp = 0;
      if (t >= STRIKE_T && t < 1.95) {
        const strikeElapsed = t - STRIKE_T;
        shakeAmp = strikeElapsed < 0.25 ? 18 : 13 * (1 - (strikeElapsed - 0.25) / 0.95);
      } else if (t >= 1.95) {
        const twitchPulse = (t * 1.15) % 1;
        shakeAmp = twitchPulse < 0.07 ? 5.5 : 0;
      }

      if (stageWrapRef.current) {
        if (shakeAmp > 0.25) {
          const snapTick = Math.floor(nowMs / 38);
          const sx = Math.round((hash01(snapTick * 0.37) * 2 - 1) * shakeAmp);
          const sy = Math.round((hash01(snapTick * 0.73 + 19) * 2 - 1) * shakeAmp);
          stageWrapRef.current.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
        } else {
          stageWrapRef.current.style.transform = 'translate3d(0px, 0px, 0)';
        }
      }

      // ------------------------------------------------------------------
      // Phase 1 (0.00s - 0.82s): Dead-Silence Uncanny Creep
      // ------------------------------------------------------------------
      if (t < STRIKE_T) {
        const creep = clamp(t / STRIKE_T, 0, 1);
        drawUncannyBuildupStare(ctx, def, creep, t);
      } else {
        // ------------------------------------------------------------------
        // Phase 2 (0.82s - 1.95s): Sudden Negative-Flash 2.2x Close-Up Lunge
        // Phase 3 (1.95s+):        Cursed Monochrome-Red Aftershock Freeze
        // ------------------------------------------------------------------
        const st = t - STRIKE_T;
        const p = clamp(st / 0.88, 0, 1);
        const idle = Math.max(0, t - 1.95);

        // Rapid alternating negative-inversion strobe frames on impact (0.82s - 0.98s)
        let polarity: 'normal' | 'white_neg' | 'black_neg' = 'normal';
        if (st < 0.16) {
          const frameIdx = Math.floor(st / 0.032);
          polarity = frameIdx % 2 === 0 ? 'white_neg' : 'black_neg';
        } else if (st > 0.42 && st < 0.47) {
          polarity = 'white_neg';
        }

        // Violent zoom-in lunge (1.18x -> 1.55x) on bespoke scene + giant foreground terror face
        ctx.save();
        const zoomScale = 1.12 + easeOutCubic(p) * 0.36;
        const jTick = Math.floor(nowMs / 42);
        const jx = st < 1.15 ? Math.round((hash01(jTick * 0.19) * 2 - 1) * 7) : 0;
        const jy = st < 1.15 ? Math.round((hash01(jTick * 0.41) * 2 - 1) * 6) : 0;
        ctx.translate(STAGE_W / 2 + jx, STAGE_H / 2 + jy);
        ctx.scale(zoomScale, zoomScale);
        ctx.translate(-STAGE_W / 2, -STAGE_H / 2);

        renderBespokeDeathVisual(ctx, def, clamp(0.35 + p * 0.65, 0, 1), idle, t);
        ctx.restore();

        // Stark negative polarity flash fill
        if (polarity === 'white_neg') {
          px(ctx, 0, 0, STAGE_W, STAGE_H, 'rgba(248, 250, 252, 0.86)');
        } else if (polarity === 'black_neg') {
          px(ctx, 0, 0, STAGE_W, STAGE_H, 'rgba(4, 2, 6, 0.78)');
        }

        // Full-screen psychological-horror close-up stare, unhinged jaw & glass-grabbing hands
        drawCloseUpTerrorFaceOverlay(ctx, def, clamp(st / 0.35, 0, 1), t, polarity);

        // Violent horizontal VHS tear slices during strike + periodic corpse-twitch tear in aftermath
        if (st < 1.1) {
          drawGlitchTears(ctx, t, polarity === 'white_neg' ? '#09090b' : '#ef4444', (1 - p) * 0.85 + 0.25);
        } else if ((t * 1.15) % 1 < 0.08) {
          drawGlitchTears(ctx, t, '#f8fafc', 0.42);
        }

        drawCrtScanlines(ctx, 0.32);
        drawSteppedVignette(ctx, '4, 1, 6', t >= 1.95 ? 0.95 : 0.78);
        drawSteppedVignette(ctx, accentRgb, 0.28);

        // Dark blood-veil settle after 1.95s so death dossier stays razor-legible over the haunted stare
        if (t >= 1.95) {
          const veil = easeOutCubic(clamp((t - 1.95) / 0.55, 0, 1)) * 0.54;
          px(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(4, 1, 7, ${veil.toFixed(3)})`);
        }
      }

      // No artificial popup border — pure full-bleed edge-to-edge in-scene immersion!
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [deathId, def]);

  // Allow quick keyboard retry once the death card is visible
  useEffect(() => {
    if (!deathId || !showDeathCard) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R' || e.key === 'Enter') {
        e.preventDefault();
        onRetry();
      } else if (e.key === 'Escape' && onExit) {
        e.preventDefault();
        onExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deathId, showDeathCard, onRetry, onExit]);

  if (!deathId || !def) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] overflow-hidden select-none bg-transparent"
      role="dialog"
      aria-modal="true"
      aria-label={`${def.code} ${def.title}`}
    >
      {/* Edge-to-edge full-viewport direct in-scene horror stage (ZERO modal frame / ZERO popup borders!) */}
      <div
        ref={stageWrapRef}
        className="relative w-full h-full will-change-transform"
      >
        <canvas
          ref={canvasRef}
          width={STAGE_W}
          height={STAGE_H}
          className="block w-full h-full object-cover"
          style={{ imageRendering: 'pixelated' }}
        />

        {/* Phase 3 (2.05s+): Frameless full-bleed cinematic crimson aftermath overlay */}
        <div
          className={`fixed inset-0 flex flex-col justify-between p-4 sm:p-8 transition-opacity duration-700 ${
            showDeathCard
              ? 'opacity-100 pointer-events-auto bg-gradient-to-b from-black/55 via-transparent to-black/92'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          {/* Top-left subtle DEAD END stamp + Top-right codex tally (no card box) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 bg-black/55 px-2.5 py-1 border-l-2 border-rose-500">
              <Skull className="w-3.5 h-3.5 text-rose-400" />
              <span className="font-mono text-xs font-bold tracking-[0.22em] text-rose-200">
                {def.code}
              </span>
            </div>

            <div className="inline-flex items-center gap-2 bg-black/55 px-2.5 py-1 text-xs font-medium text-slate-200">
              <span>
                💀 死局图鉴 ({codexCount}/{TOTAL_DEATH_CODEX})
              </span>
              {isNewCodex && (
                <span
                  className="px-1.5 py-0.5 text-[10px] font-black tracking-wider text-black animate-pulse"
                  style={{ backgroundColor: def.accentHex }}
                >
                  NEW
                </span>
              )}
            </div>
          </div>

          {/* Bottom cinematic epitaph strip (leaves the haunting full-screen face unobstructed in upper/center screen) */}
          <div className="mx-auto w-full max-w-3xl space-y-2.5 pb-1 sm:pb-2">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
              <div>
                <h2
                  className="text-xl sm:text-3xl font-black tracking-[0.12em] text-white"
                  style={{ textShadow: `0 2px 18px ${def.accentHex}, 0 2px 6px #000` }}
                >
                  {def.title}
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm font-medium text-rose-200/90">
                  {def.subtitle}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onExit && (
                  <button
                    type="button"
                    onClick={onExit}
                    className="inline-flex items-center gap-1.5 border border-slate-500/70 bg-black/75 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-slate-900 hover:text-white transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>退出副本</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1.5 border px-4 py-2 text-xs sm:text-sm font-bold text-white transition-transform active:scale-95 hover:brightness-110 cursor-pointer"
                  style={{
                    backgroundColor: def.accentHex,
                    borderColor: '#ffffff66',
                  }}
                >
                  <span>↺ 回到机关前重试</span>
                </button>
              </div>
            </div>

            <div
              className="border-l-4 bg-black/68 px-3.5 py-2 text-xs sm:text-sm leading-relaxed text-slate-100 italic"
              style={{ borderLeftColor: def.accentHex }}
            >
              “{def.epitaph}”
            </div>

            <div className="bg-amber-950/65 border-l-2 border-amber-400 px-3 py-1.5 text-xs text-amber-100 leading-snug">
              <strong className="text-amber-300">⚠️ 避死提示：</strong>
              {def.hint}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
