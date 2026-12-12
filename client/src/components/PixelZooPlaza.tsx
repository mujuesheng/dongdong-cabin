import React, { useEffect, useRef, useState } from 'react';
import { DoorOpen, Map as MapIcon, Sparkles } from 'lucide-react';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import type { SkyMode } from './PixelCabinExterior';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import { drawCachedFoliageCanopy, type FoliagePalette } from '../lib/pixelFoliageEngine';
import {
  applyPixelcoreSceneLighting,
  type PixelcoreLightingPreset,
} from '../lib/pixelcoreLighting2D';
import { soundEngine } from '../lib/sound';

const ZOO_OAK_PALETTE: FoliagePalette = {
  deep: '#0b2220',
  shadow: '#123933',
  mid: '#1c5a4d',
  light: '#2f826c',
  spec: '#68b99a',
  outline: '#061314',
};

export interface PixelZooPlazaProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  onChangeZone: (zone: WorldZone) => void;
  onOpenMap: () => void;
}

const W = 640;
const H = 360;

function p(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: string
): void {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

function drawStoneLionStatue(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  facing: -1 | 1,
  t: number
): void {
  // Marble pedestal
  p(ctx, cx - 18, baseY - 24, 36, 24, '#334155');
  p(ctx, cx - 16, baseY - 22, 32, 20, '#64748b');
  p(ctx, cx - 14, baseY - 20, 28, 16, '#94a3b8');
  p(ctx, cx - 20, baseY - 28, 40, 5, '#cbd5e1');
  p(ctx, cx - 20, baseY - 4, 40, 4, '#475569');
  // Carved sitting lion body & mane
  p(ctx, cx - 13, baseY - 48, 26, 20, '#475569');
  p(ctx, cx - 11, baseY - 46, 22, 18, '#cbd5e1');
  // Sculpted layered lion mane
  p(ctx, cx - 12 + facing * 2, baseY - 62, 24, 18, '#64748b');
  p(ctx, cx - 10 + facing * 2, baseY - 60, 20, 15, '#e2e8f0');
  p(ctx, cx - 8 + facing * 3, baseY - 57, 16, 11, '#f1f5f9');
  // Pointed carved lion ears
  p(ctx, cx - 9 + facing * 2, baseY - 65, 5, 4, '#cbd5e1');
  p(ctx, cx + 4 + facing * 2, baseY - 65, 5, 4, '#cbd5e1');
  // Faint eerie amber-cyan eye glint at night
  const glint = 0.55 + 0.45 * Math.sin(t * 2.4 + facing);
  p(ctx, cx - 4 + facing * 3, baseY - 54, 2, 2, `rgba(56, 189, 248, ${glint.toFixed(2)})`);
  p(ctx, cx + 2 + facing * 3, baseY - 54, 2, 2, `rgba(56, 189, 248, ${glint.toFixed(2)})`);
}

function drawMonumentalZooPlaza(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  playerX: number,
  playerFacing: 'left' | 'right',
  walking: boolean,
  character: CharacterConfig,
  pet: PetConfig,
  hovered: string | null
): void {
  const isNight = skyMode === 'night';
  const isSunset = skyMode === 'sunset';

  // 1. Atmospheric Sky Vault
  const sky = ctx.createLinearGradient(0, 0, 0, 220);
  if (isNight) {
    sky.addColorStop(0, '#070b1a');
    sky.addColorStop(0.55, '#111d3a');
    sky.addColorStop(1, '#1c2b4a');
  } else if (isSunset) {
    sky.addColorStop(0, '#1e1b4b');
    sky.addColorStop(0.5, '#7c2d12');
    sky.addColorStop(1, '#d97706');
  } else {
    sky.addColorStop(0, '#1e3a5f');
    sky.addColorStop(0.6, '#38bdf8');
    sky.addColorStop(1, '#bae6fd');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 220);

  // Twinkling stars & crescent moon
  if (isNight || isSunset) {
    for (let i = 0; i < 36; i++) {
      const sx = (i * 73 + 19) % W;
      const sy = 10 + ((i * 37) % 105);
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.9 + i));
      p(ctx, sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1, `rgba(224,242,254,${a.toFixed(2)})`);
    }
    // Crisp pixel moon
    p(ctx, 540, 26, 20, 20, '#fef9c3');
    p(ctx, 546, 26, 16, 16, isNight ? '#0a1228' : '#3b1c40');
  }

  // 2. Towering Background Glass Whale Conservatory Dome (Right Wing, x=410..625)
  //    Monumental arched teal-glass botanical & marine pavilion rising behind perimeter walls!
  const domeCx = 524;
  const domeBaseY = 205;
  for (let row = 0; row < 108; row += 2) {
    const frac = row / 108;
    const halfW = Math.round(Math.sqrt(1 - frac * frac) * 102);
    const y = domeBaseY - row;
    p(ctx, domeCx - halfW - 2, y, halfW * 2 + 4, 2, '#0f2942');
    p(ctx, domeCx - halfW, y, halfW * 2, 2, row % 12 < 2 ? '#38bdf8' : isNight ? '#0c3b5e' : '#1d6fa5');
  }
  // Vertical arched glass ribs on conservatory dome
  for (const ribDx of [-64, -32, 0, 32, 64]) {
    p(ctx, domeCx + ribDx, 102, 2, 103, '#7dd3fc');
  }
  // Subtle silhouette of the legendary Blue Whale gliding gently behind the conservatory glass!
  const whaleDrift = Math.round(Math.sin(t * 0.7) * 26);
  const wx = domeCx + whaleDrift;
  const wy = 158 + Math.round(Math.cos(t * 1.1) * 5);
  p(ctx, wx - 28, wy - 7, 56, 14, 'rgba(186, 230, 253, 0.24)');
  p(ctx, wx - 40, wy - 3, 14, 6, 'rgba(186, 230, 253, 0.22)');
  p(ctx, wx - 46, wy - 9, 8, 18, 'rgba(186, 230, 253, 0.2)');
  p(ctx, wx + 18, wy - 2, 3, 3, 'rgba(255, 255, 255, 0.65)');

  // 3. Left Wing: Monumental Gothic Clock/Giraffe Tower & Lush Pixel Trees
  p(ctx, 32, 76, 84, 150, '#1e293b');
  p(ctx, 36, 80, 76, 144, '#334155');
  // Stepped Victorian gable roof
  for (let r = 0; r < 24; r += 2) {
    p(ctx, 26 + r, 76 - r, 96 - r * 2, 2, '#0f172a');
    p(ctx, 30 + r, 76 - r, 88 - r * 2, 2, '#1e3a5f');
  }
  // Glowing arched sanctuary windows
  p(ctx, 56, 100, 36, 46, '#0f172a');
  p(ctx, 59, 103, 30, 40, isNight ? '#fbbf24' : '#fde68a');
  p(ctx, 73, 103, 2, 40, '#1e293b');
  p(ctx, 59, 122, 30, 2, '#1e293b');

  // Crisp 16-bit notched pixel trees framing the grand Zoo perimeter (ZERO stacked ovals!)
  const sway = Math.sin(t * 1.4) * 1.5;
  drawCachedFoliageCanopy(ctx, { cx: 28, cy: 174, rx: 32, ry: 28, style: 'oak', palette: ZOO_OAK_PALETTE, seed: 4041, swayX: sway });
  drawCachedFoliageCanopy(ctx, { cx: 132, cy: 164, rx: 30, ry: 26, style: 'oak', palette: ZOO_OAK_PALETTE, seed: 4042, swayX: -sway });
  drawCachedFoliageCanopy(ctx, { cx: 612, cy: 168, rx: 34, ry: 28, style: 'oak', palette: ZOO_OAK_PALETTE, seed: 4043, swayX: sway });

  // 4. Perimeter Stone-and-Wrought-Iron Zoo Walls (spanning full 640px width!)
  p(ctx, 0, 206, W, 38, '#1e293b');
  for (let x = 0; x < W; x += 24) {
    p(ctx, x + 1, 208, 22, 15, '#3b4963');
    p(ctx, x + 2, 225, 20, 17, '#334155');
  }
  // Ornate wrought-iron fence spears atop the stone walls
  for (let x = 8; x < W; x += 12) {
    if (x > 168 && x < 472) continue;
    p(ctx, x, 178, 2, 28, '#0f172a');
    p(ctx, x - 1, 174, 4, 4, '#64748b');
  }
  p(ctx, 0, 186, 170, 2, '#0f172a');
  p(ctx, 470, 186, 170, 2, '#0f172a');

  // 5. MONUMENTAL CENTERPIECE: Grand 404 Zoo Archway Gatehouse (x=156..484, y=42..246!)
  // Left & Right Towering Brick/Limestone Gate Towers
  for (const tx of [162, 428]) {
    p(ctx, tx, 82, 50, 164, '#1e1b2e');
    p(ctx, tx + 3, 86, 44, 158, '#475569');
    // Dressed stone masonry courses
    for (let by = 92; by < 240; by += 14) {
      p(ctx, tx + 4, by, 42, 2, '#334155');
      p(ctx, tx + 6, by + 2, 38, 10, '#64748b');
    }
    // Ornate pagoda/Victorian turret cap + glowing brass lantern finial
    for (let r = 0; r < 22; r += 2) {
      p(ctx, tx - 4 + r, 82 - r, 58 - r * 2, 2, '#0f172a');
      p(ctx, tx - 1 + r, 82 - r, 52 - r * 2, 2, '#1e3a5f');
    }
    p(ctx, tx + 21, 52, 8, 10, '#fbbf24');
    p(ctx, tx + 23, 54, 4, 6, '#fef9c3');
  }

  // Grand Sweeping Wrought-Iron & Brass Archway Bridge spanning x=196..444!
  p(ctx, 194, 70, 252, 42, '#0f172a');
  p(ctx, 198, 74, 244, 34, '#1e293b');
  p(ctx, 202, 78, 236, 26, '#0b1120');
  // Ornate golden trim frame around the marquee
  p(ctx, 196, 70, 248, 3, '#f59e0b');
  p(ctx, 196, 109, 248, 3, '#f59e0b');
  p(ctx, 196, 70, 3, 42, '#f59e0b');
  p(ctx, 441, 70, 3, 42, '#f59e0b');

  // Flickering Neon-Cyan & Brass Marquee: "404 午夜动物园"
  const flicker = Math.sin(t * 17) * Math.sin(t * 4.3) > 0.93 ? 0.45 : 1;
  ctx.save();
  ctx.globalAlpha = flicker;
  ctx.font = 'bold 16px "Microsoft YaHei", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('🦁 404 午夜动物园', 320, 89);
  ctx.font = 'bold 8px monospace';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('MIDNIGHT ZOO · GATE 0404', 320, 103);
  ctx.restore();

  // Deep Dark Archway Opening + Ornate Iron Double Gates (glowing when hovered!)
  const gateHover = hovered === 'zooGate';
  p(ctx, 212, 112, 216, 134, '#050814');
  // Mysterious blue-cyan mist seeping from inside the zoo park!
  const mistGrad = ctx.createLinearGradient(0, 120, 0, 246);
  mistGrad.addColorStop(0, gateHover ? 'rgba(56,189,248,0.28)' : 'rgba(14,116,144,0.18)');
  mistGrad.addColorStop(1, 'rgba(56,189,248,0.04)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(212, 112, 216, 134);

  // Open/half-ajar wrought-iron double gates with golden crests
  for (let gx = 220; gx <= 420; gx += 14) {
    if (gx > 282 && gx < 358) continue; // inviting central open entry passage!
    p(ctx, gx, 116, 3, 128, '#1e293b');
    p(ctx, gx + 1, 116, 1, 128, '#475569');
  }
  p(ctx, 212, 152, 74, 3, '#334155');
  p(ctx, 354, 152, 74, 3, '#334155');
  p(ctx, 212, 218, 74, 3, '#334155');
  p(ctx, 354, 218, 74, 3, '#334155');
  // Glowing golden entrance threshold carpet inside archway
  p(ctx, 286, 232, 68, 16, gateHover ? '#38bdf8' : '#1e3a5f');
  p(ctx, 290, 235, 60, 10, gateHover ? '#7dd3fc' : '#0284c7');

  // 6. Left Brick Ticket Pavilion (x=48..146, y=156..246) with warm lit window & bear clerk!
  p(ctx, 50, 168, 94, 78, '#3f1d20');
  p(ctx, 54, 172, 86, 72, '#7f1d1d');
  // Striped awning canopy
  for (let ax = 46; ax < 148; ax += 12) {
    p(ctx, ax, 158, 6, 12, '#fef3c7');
    p(ctx, ax + 6, 158, 6, 12, '#b91c1c');
  }
  // Lit arched ticket window + nocturnal bear attendant silhouette
  p(ctx, 68, 180, 58, 36, '#0f172a');
  p(ctx, 71, 183, 52, 30, '#fef08a');
  p(ctx, 88, 194, 18, 19, '#78350f'); // bear clerk silhouette
  p(ctx, 86, 191, 5, 5, '#78350f');
  p(ctx, 103, 191, 5, 5, '#78350f');
  p(ctx, 66, 214, 62, 5, '#d97706'); // brass ticket counter

  // 7. Twin Sculpted Marble Stone Lion Statues flanking the grand gate!
  drawStoneLionStatue(ctx, 186, 250, 1, t);
  drawStoneLionStatue(ctx, 454, 250, -1, t);

  // 8. Grand Cobblestone Forecourt Plaza (y=244..360)
  p(ctx, 0, 244, W, H - 244, '#1e2436');
  for (let row = 0; row < 10; row++) {
    const py = 248 + row * 12;
    for (let col = 0; col < 22; col++) {
      const pxPos = col * 30 + (row % 2 === 0 ? 0 : 14);
      p(ctx, pxPos, py, 26, 9, row % 2 === 0 ? '#2b344c' : '#252d42');
      p(ctx, pxPos + 1, py + 1, 24, 2, '#3a4663');
    }
  }
  // Central ceremonial walkway leading straight into the 404 Zoo Archway
  p(ctx, 272, 244, 96, 116, '#334155');
  p(ctx, 276, 244, 88, 116, '#475569');
  for (let sy = 252; sy < 356; sy += 16) {
    p(ctx, 282, sy, 76, 2, '#64748b');
  }

  // Vintage glowing streetlamps casting warm pools on the forecourt
  for (const lx of [128, 512]) {
    p(ctx, lx - 2, 196, 4, 56, '#0f172a');
    p(ctx, lx - 6, 190, 12, 10, '#fbbf24');
    p(ctx, lx - 4, 192, 8, 6, '#fef9c3');
    p(ctx, lx - 24, 248, 48, 8, 'rgba(254, 240, 138, 0.14)');
  }

  // Notice Board on Right Forecourt (x=538..582, y=218..258)
  p(ctx, 544, 222, 36, 26, '#78350f');
  p(ctx, 547, 225, 30, 20, '#fef3c7');
  p(ctx, 550, 229, 24, 2, '#991b1b');
  p(ctx, 550, 234, 20, 2, '#1e293b');
  p(ctx, 550, 239, 22, 2, '#991b1b');
  p(ctx, 560, 248, 4, 14, '#451a03');

  // 9. Player & Pet walking on the grand plaza!
  const walkY = 294;
  const timeMs = t * 1000;
  drawWorldPet(
    ctx,
    playerX + (playerFacing === 'right' ? -30 : 30),
    walkY + 8,
    pet,
    playerFacing,
    walking ? 'walking' : 'idle',
    timeMs
  );
  drawWorldCharacter(ctx, playerX, walkY, character, playerFacing, walking, timeMs);

  // 10. Pixelcore 2D Lighting, Volumetric Shafts, Specular Wet-Stone Bounce & Gothic Iron Framing
  const zooLighting: PixelcoreLightingPreset = isNight
    ? {
        ambientRgb: '10, 14, 34',
        ambientAlpha: 0.14,
        edgeVignetteAlpha: 0.18,
        edgeVignetteRgb: '8, 10, 24',
        crevices: [
          { y: 244, x0: 0, x1: W, thickness: 4, alpha: 0.42 },
          { y: 206, x0: 0, x1: 162, thickness: 2, alpha: 0.28 },
          { y: 206, x0: 478, x1: W, thickness: 2, alpha: 0.28 },
        ],
        shafts: [
          {
            x: 386,
            y: 0,
            width: 72,
            slantX: -116,
            height: 304,
            rgb: '176, 218, 255',
            alpha: 0.11,
            floorLanding: true,
            motes: 8,
            seed: 404.1,
          },
          {
            x: 242,
            y: 112,
            width: 96,
            slantX: 28,
            height: 162,
            rgb: '56, 232, 255',
            alpha: gateHover ? 0.11 : 0.065,
            floorLanding: true,
            motes: 5,
            seed: 404.2,
          },
        ],
        pools: [
          // Warm golden-amber brass lantern pools flanking iron archway & ticket booth
          { x: 128, y: 195, radius: 54, rgb: '255, 194, 88', intensity: 0.28, aspect: 0.85, flicker: 0.06, seed: 11 },
          { x: 128, y: 254, radius: 66, rgb: '255, 186, 82', intensity: 0.22, aspect: 0.34, flicker: 0.06, seed: 12 },
          { x: 512, y: 195, radius: 54, rgb: '255, 194, 88', intensity: 0.28, aspect: 0.85, flicker: 0.06, seed: 21 },
          { x: 512, y: 254, radius: 66, rgb: '255, 186, 82', intensity: 0.22, aspect: 0.34, flicker: 0.06, seed: 22 },
          { x: 187, y: 57, radius: 34, rgb: '255, 204, 102', intensity: 0.24, aspect: 0.9, flicker: 0.05, seed: 31 },
          { x: 453, y: 57, radius: 34, rgb: '255, 204, 102', intensity: 0.24, aspect: 0.9, flicker: 0.05, seed: 32 },
          { x: 97, y: 202, radius: 52, rgb: '255, 198, 96', intensity: 0.24, aspect: 0.72, flicker: 0.04, seed: 41 },
          { x: 97, y: 256, radius: 56, rgb: '255, 188, 86', intensity: 0.16, aspect: 0.32, flicker: 0.04, seed: 42 },
          // Bioluminescent cyan dome glow over the Whale Conservatory
          { x: 524, y: 154, radius: 108, rgb: '56, 232, 255', intensity: 0.24, aspect: 0.78, flicker: 0.04, seed: 51 },
          { x: 320, y: 90, radius: 84, rgb: '56, 232, 255', intensity: 0.14, aspect: 0.42, flicker: 0.05, seed: 52 },
        ],
        speculars: [
          { x: 320, y: 266, width: 76, height: 22, rgb: '176, 218, 255', alpha: 0.16, seed: 61 },
          { x: 318, y: 304, width: 62, height: 18, rgb: '56, 232, 255', alpha: 0.12, seed: 62 },
          { x: 128, y: 264, width: 52, height: 14, rgb: '255, 204, 112', alpha: 0.14, seed: 63 },
          { x: 512, y: 264, width: 52, height: 14, rgb: '255, 204, 112', alpha: 0.14, seed: 64 },
        ],
        framing: 'gothic_iron',
        framingColor: '#090b16',
      }
    : isSunset
      ? {
          ambientRgb: '34, 16, 44',
          ambientAlpha: 0.10,
          edgeVignetteAlpha: 0.14,
          edgeVignetteRgb: '20, 10, 28',
          crevices: [
            { y: 244, x0: 0, x1: W, thickness: 3, alpha: 0.34 },
            { y: 206, x0: 0, x1: 162, thickness: 2, alpha: 0.22 },
            { y: 206, x0: 478, x1: W, thickness: 2, alpha: 0.22 },
          ],
          shafts: [
            {
              x: 112,
              y: 0,
              width: 78,
              slantX: 114,
              height: 306,
              rgb: '255, 186, 108',
              alpha: 0.11,
              floorLanding: true,
              motes: 7,
              seed: 405.1,
            },
            {
              x: 344,
              y: 0,
              width: 68,
              slantX: 102,
              height: 298,
              rgb: '255, 198, 124',
              alpha: 0.095,
              floorLanding: true,
              motes: 6,
              seed: 405.2,
            },
          ],
          pools: [
            { x: 128, y: 195, radius: 44, rgb: '255, 192, 92', intensity: 0.22, aspect: 0.85, flicker: 0.05, seed: 11 },
            { x: 512, y: 195, radius: 44, rgb: '255, 192, 92', intensity: 0.22, aspect: 0.85, flicker: 0.05, seed: 21 },
            { x: 187, y: 57, radius: 28, rgb: '255, 204, 108', intensity: 0.20, aspect: 0.9, flicker: 0.04, seed: 31 },
            { x: 453, y: 57, radius: 28, rgb: '255, 204, 108', intensity: 0.20, aspect: 0.9, flicker: 0.04, seed: 32 },
            { x: 97, y: 202, radius: 44, rgb: '255, 196, 98', intensity: 0.18, aspect: 0.72, seed: 41 },
            { x: 524, y: 154, radius: 96, rgb: '56, 232, 255', intensity: 0.14, aspect: 0.78, seed: 51 },
          ],
          speculars: [
            { x: 320, y: 274, width: 72, height: 18, rgb: '255, 198, 128', alpha: 0.14, seed: 71 },
            { x: 132, y: 268, width: 46, height: 12, rgb: '255, 206, 124', alpha: 0.11, seed: 72 },
          ],
          framing: 'gothic_iron',
          framingColor: '#120a1c',
        }
      : {
          ambientAlpha: 0.0,
          edgeVignetteAlpha: 0.06,
          edgeVignetteRgb: '12, 16, 30',
          crevices: [{ y: 244, x0: 0, x1: W, thickness: 3, alpha: 0.26 }],
          shafts: [
            {
              x: 198,
              y: 0,
              width: 82,
              slantX: 98,
              height: 304,
              rgb: '255, 244, 204',
              alpha: 0.08,
              floorLanding: true,
              motes: 6,
              seed: 406.1,
            },
          ],
          pools: [
            // Subtle cyan Whale Conservatory glass shimmer in bright daylight
            { x: 524, y: 152, radius: 92, rgb: '56, 232, 255', intensity: 0.12, aspect: 0.78, seed: 51 },
            { x: 320, y: 236, radius: 52, rgb: '125, 211, 252', intensity: gateHover ? 0.15 : 0.08, aspect: 0.34, seed: 52 },
          ],
          speculars: [
            { x: 320, y: 278, width: 64, height: 14, rgb: '224, 242, 254', alpha: 0.10, seed: 81 },
          ],
          framing: 'gothic_iron',
          framingColor: '#0c1020',
        };

  applyPixelcoreSceneLighting(ctx, W, H, t, zooLighting);
}

export const PixelZooPlaza: React.FC<PixelZooPlazaProps> = ({
  character,
  pet,
  skyMode,
  onChangeZone,
  onOpenMap,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const liveRef = useRef({
    playerX: 118,
    walkTargetX: null as number | null,
    facing: 'right' as 'left' | 'right',
    walking: false,
    keyLeft: false,
    keyRight: false,
    pendingEnterZoo: false,
  });

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        liveRef.current.keyLeft = true;
        liveRef.current.walkTargetX = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        liveRef.current.keyRight = true;
        liveRef.current.walkTargetX = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') {
        if (Math.abs(liveRef.current.playerX - 320) < 95) {
          soundEngine.playDoorOpen();
          onChangeZone('midnight_zoo');
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') liveRef.current.keyLeft = false;
      if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') liveRef.current.keyRight = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [onChangeZone]);

  useEffect(() => {
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const s = liveRef.current;

      let dir = 0;
      if (s.keyLeft) dir -= 1;
      if (s.keyRight) dir += 1;
      if (dir !== 0) {
        s.playerX = Math.max(40, Math.min(600, s.playerX + dir * 180 * dt));
        s.facing = dir < 0 ? 'left' : 'right';
        s.walking = true;
      } else if (s.walkTargetX !== null) {
        const diff = s.walkTargetX - s.playerX;
        if (Math.abs(diff) <= 6) {
          s.playerX = s.walkTargetX;
          s.walkTargetX = null;
          s.walking = false;
          if (s.pendingEnterZoo) {
            s.pendingEnterZoo = false;
            soundEngine.playDoorOpen();
            onChangeZone('midnight_zoo');
          }
        } else {
          s.playerX += Math.sign(diff) * Math.min(Math.abs(diff), 195 * dt);
          s.facing = diff < 0 ? 'left' : 'right';
          s.walking = true;
        }
      } else {
        s.walking = false;
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;
          drawMonumentalZooPlaza(
            ctx,
            now / 1000,
            skyMode,
            s.playerX,
            s.facing,
            s.walking,
            character,
            pet,
            hovered
          );
          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [character, pet, skyMode, hovered, onChangeZone]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;

    // Grand 404 Zoo Archway Gate
    if (x >= 200 && x <= 440 && y >= 72 && y <= 255) {
      if (Math.abs(liveRef.current.playerX - 320) <= 95) {
        soundEngine.playDoorOpen();
        onChangeZone('midnight_zoo');
      } else {
        liveRef.current.walkTargetX = 320;
        liveRef.current.pendingEnterZoo = true;
      }
      return;
    }
    // Left Ticket Booth
    if (x >= 48 && x <= 148 && y >= 158 && y <= 248) {
      soundEngine.playClick();
      showNotice('🐻 售票熊低声提醒：「午夜过后请务必细读检票厅《游客守则》，别直视三区鲸鱼馆裂缝……」');
      return;
    }
    // Right Notice Board
    if (x >= 534 && x <= 592 && y >= 214 && y <= 268) {
      soundEngine.playClick();
      showNotice('📋 告示残页：「本园仅设四个正常展区，若您在玻璃后看见巨大蓝鲸，请立刻低头离开。」');
      return;
    }
    // Walk anywhere on plaza
    liveRef.current.walkTargetX = Math.max(42, Math.min(598, x));
    liveRef.current.pendingEnterZoo = false;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    if (x >= 200 && x <= 440 && y >= 72 && y <= 255) setHovered('zooGate');
    else if (x >= 48 && x <= 148 && y >= 158 && y <= 248) setHovered('ticketBooth');
    else if (x >= 534 && x <= 592 && y >= 214 && y <= 268) setHovered('notice');
    else setHovered(null);
  };

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#060914] text-slate-100 select-none">
      {/* Compact Top Bar */}
      <header className="z-20 flex shrink-0 items-center justify-between gap-2 border-b border-sky-500/30 bg-[#0a1022]/95 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playDoorOpen();
              onChangeZone('market');
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-950/60 px-2.5 py-1 text-xs font-bold text-amber-100 hover:bg-amber-900/70 cursor-pointer"
          >
            <DoorOpen className="h-3.5 w-3.5" />
            <span>← 返回夜市广场</span>
          </button>
          <span className="rounded-full border border-sky-400/45 bg-sky-950/75 px-2.5 py-0.5 text-xs font-black text-sky-200">
            🦁 404 午夜动物园 · 正门广场
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenMap();
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-sky-400/50 bg-slate-900/85 px-2.5 py-1 text-xs font-bold text-sky-100 hover:bg-slate-800 cursor-pointer"
        >
          <MapIcon className="h-3.5 w-3.5" />
          <span>世界地图</span>
        </button>
      </header>

      {/* Main 1280x720 Canvas Stage */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center p-2">
        <div className="relative aspect-[16/9] max-h-full w-full max-w-[1160px] overflow-hidden rounded-xl border border-sky-500/35 bg-black shadow-2xl">
          <canvas
            ref={canvasRef}
            width={W * 2}
            height={H * 2}
            onClick={handleCanvasClick}
            onMouseMove={handleMouseMove}
            className={`block h-full w-full ${hovered ? 'cursor-pointer' : 'cursor-default'}`}
            style={{ imageRendering: 'pixelated' }}
          />
          {toast && (
            <div className="pointer-events-none absolute top-3 left-1/2 z-20 max-w-[90%] -translate-x-1/2 rounded-xl border border-sky-400/60 bg-[#0b1224]/95 px-3.5 py-1.5 text-xs font-bold text-sky-100 shadow-lg">
              {toast}
            </div>
          )}
        </div>
      </main>

      {/* Footer Quick Actions */}
      <footer className="z-20 flex shrink-0 items-center justify-between gap-2 border-t border-sky-500/25 bg-[#0a1022]/95 px-3 py-1.5 text-xs">
        <span className="text-slate-300/90">
          点击宏伟的「404 午夜动物园」铁艺大门或按 [E] 即可进入副本（左侧可逛售票亭，右侧可看蓝鲸穹顶馆）
        </span>
        <button
          type="button"
          onClick={() => {
            soundEngine.playDoorOpen();
            onChangeZone('midnight_zoo');
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border-2 border-sky-300 bg-gradient-to-r from-sky-400 to-cyan-300 px-3.5 py-1 text-xs font-black text-slate-950 shadow-md hover:brightness-105 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>🦁 踏入 404 午夜动物园</span>
        </button>
      </footer>
    </div>
  );
};
