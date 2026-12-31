import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PixelUiIcon } from './PixelUiIcons';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import type { SkyMode } from './PixelCabinExterior';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import {
  computeWalkPath,
  findNearestWalkable,
  isPositionWalkable,
  moveWithCollision,
  type WalkPoint,
  type ZoneCollisionMap,
} from '../lib/collision';
import {
  createCompanionFollowMemory,
  stepCompanionPetFollow,
  type CompanionPetActor,
} from '../lib/companionFollow';
import { disposeFoliageCache, drawCachedFoliageCanopy, type FoliagePalette } from '../lib/pixelFoliageEngine';
import {
  applyPixelcoreSceneLighting,
  disposePixelcoreLightingResources,
  isPixelcoreReducedMotion,
  type PixelcoreLightingPreset,
} from '../lib/pixelcoreLighting2D';
import { soundEngine } from '../lib/sound';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import {
  getFreshVisibleDialogs,
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { isMidnightZooCleared } from '../lib/midnightZooScript';
import {
  matchActiveMainStoryNpc,
  openMainStoryNode,
} from '../lib/mainStoryScript';
import {
  drawZoneStoryAndLoreOverlays,
  getActiveStoryCutscene,
  tryInteractZoneStoryOrLore,
} from '../lib/storyArcs/worldOverlayHelper';
import { buildCutsceneStageEntities, type CutsceneStageEntity } from '../lib/storyArcs/cutsceneActorRenderer';
import { drawHdSceneBackdrop } from '../lib/hdSceneBackdrop';
import { drawModularSpriteBottom } from '../lib/modularHdSprites';

const EMPTY_CUTSCENE_STAGE_ENTITIES: readonly CutsceneStageEntity[] = [];

const zooPlazaGradientCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

function getCachedZooPlazaGradient(
  ctx: CanvasRenderingContext2D,
  key: string,
  factory: () => CanvasGradient
): CanvasGradient {
  let ctxMap = zooPlazaGradientCache.get(ctx);
  if (!ctxMap) {
    ctxMap = new Map<string, CanvasGradient>();
    zooPlazaGradientCache.set(ctx, ctxMap);
  }
  let grad = ctxMap.get(key);
  if (!grad) {
    if (ctxMap.size >= 32) ctxMap.clear();
    grad = factory();
    ctxMap.set(key, grad);
  }
  return grad;
}

const ZOO_OAK_PALETTE: FoliagePalette = {
  deep: '#071718',
  shadow: '#0e2c2a',
  mid: '#15443e',
  light: '#236658',
  spec: '#4a917d',
  outline: '#040c0f',
};

const ZOO_PURIFIED_OAK_PALETTE: FoliagePalette = {
  deep: '#14532d',
  shadow: '#15803d',
  mid: '#22c55e',
  light: '#4ade80',
  spec: '#bbf7d0',
  outline: '#0d331d',
};

export interface PixelZooPlazaProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  spawnFromZone?: WorldZone;
  onChangeZone: (zone: WorldZone) => void;
  onOpenMap: () => void;
}

const W = 640;
const H = 360;

const ZOO_PLAZA_COLLISION: ZoneCollisionMap = {
  bounds: { x: 24, y: 246, w: 592, h: 100 },
  blocked: [
    // Left perimeter wall, vintage streetlamp & left stone lion statue
    { x: 24, y: 246, w: 214, h: 8 },
    // Left forecourt notice board & post (x=128..172)
    { x: 128, y: 246, w: 44, h: 18 },
    // Right stone lion statue, right archway tower, vintage streetlamp & right ticket booth (x=504..616)
    { x: 402, y: 246, w: 214, h: 8 },
    // HD left foreground iron streetlamp base
    { x: 38, y: 280, w: 24, h: 16 },
  ],
};

function hasVisibleDialog(excludeSelector?: string): boolean {
  const dialogs = getFreshVisibleDialogs(true);
  if (!excludeSelector) return dialogs.length > 0;
  return dialogs.some((el) => !el.closest(excludeSelector));
}

function blurOnMouseClick(e: React.MouseEvent<HTMLButtonElement>): void {
  if (e.detail > 0) {
    e.currentTarget.blur();
  }
}

function blurFocusedSceneButton(root?: HTMLElement | null): void {
  const activeEl = document.activeElement;
  if (!(activeEl instanceof HTMLElement)) return;
  if (
    activeEl.tagName === 'INPUT' ||
    activeEl.tagName === 'TEXTAREA' ||
    activeEl.tagName === 'SELECT' ||
    activeEl.isContentEditable
  ) {
    return;
  }
  const btn = activeEl.closest('button, [role="button"]');
  if (!(btn instanceof HTMLElement)) return;
  if (!root || root.contains(btn) || btn.closest('.px-hud-bar')) {
    btn.blur();
  }
}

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
  t: number,
  zooCleared: boolean,
  reducedMotion = false
): void {
  const f = facing;
  const out = zooCleared ? '#524738' : '#0c111d';
  const dark = zooCleared ? '#968770' : '#1e293b';
  const mid = zooCleared ? '#d6ccb8' : '#475569';
  const light = zooCleared ? '#ede6d6' : '#64748b';
  const hi = zooCleared ? '#faf6ec' : '#94a3b8';

  // Ground cast shadow under plinth
  p(ctx, cx - 22, baseY - 2, 44, 4, 'rgba(8, 10, 18, 0.34)');

  // Stepped classical stone plinth with dark pixel outline, cornice & recessed panel
  p(ctx, cx - 21, baseY - 5, 42, 5, out);
  p(ctx, cx - 20, baseY - 4, 40, 3, dark);
  p(ctx, cx - 19, baseY - 25, 38, 21, out);
  p(ctx, cx - 18, baseY - 24, 36, 19, dark);
  p(ctx, cx - 16, baseY - 22, 32, 16, mid);
  p(ctx, cx - 14, baseY - 20, 28, 12, light);
  p(ctx, cx - 14, baseY - 20, 28, 1, hi);
  // Top plinth cornice slab
  p(ctx, cx - 21, baseY - 29, 42, 6, out);
  p(ctx, cx - 20, baseY - 28, 40, 4, hi);
  p(ctx, cx - 20, baseY - 25, 40, 1, zooCleared ? '#f59e0b' : dark);
  if (!zooCleared) {
    // Weathered moss & stone fissure crack on corrupted plinth
    p(ctx, cx - 12, baseY - 14, 5, 3, '#1e3a2f');
    p(ctx, cx + 6, baseY - 18, 4, 2, '#1e293b');
    p(ctx, cx + 8, baseY - 16, 1, 5, '#0f172a');
  } else {
    // Carved gilded laurel plaque on purified marble plinth
    p(ctx, cx - 7, baseY - 16, 14, 4, '#d97706');
    p(ctx, cx - 5, baseY - 15, 10, 2, '#fef08a');
  }

  // Sculpted seated guardian lion silhouette (facing inward toward the archway!)
  const backX = cx - f * 8;
  const frontX = cx + f * 6;

  // Curled stone tail hugging the rear haunch
  p(ctx, backX - f * 7 - 2, baseY - 36, 5, 7, out);
  p(ctx, backX - f * 7 - 1, baseY - 35, 3, 5, light);
  p(ctx, backX - f * 6 - 1, baseY - 37, 3, 2, hi);

  // Seated muscular haunches & arched spine
  p(ctx, backX - 8, baseY - 45, 16, 17, out);
  p(ctx, backX - 7, baseY - 44, 14, 15, dark);
  p(ctx, backX - 6, baseY - 43, 12, 13, mid);
  p(ctx, backX - 5, baseY - 42, 8, 6, light);

  // Proud upright chest & sturdy vertical forelegs
  p(ctx, cx - 8, baseY - 50, 16, 22, out);
  p(ctx, cx - 7, baseY - 49, 14, 20, mid);
  p(ctx, cx - 5 + f * 2, baseY - 48, 8, 16, light);
  p(ctx, cx - 3 + f * 3, baseY - 47, 4, 12, hi);

  // Extended sculpted forelegs & carved lion paws resting on the plinth cornice
  p(ctx, frontX - 4, baseY - 34, 11, 6, out);
  p(ctx, frontX - 3, baseY - 33, 9, 4, light);
  p(ctx, frontX + f * 1 - 2, baseY - 33, 6, 2, hi);
  // Carved toe/claw notches on paws
  p(ctx, frontX + f * 3, baseY - 31, 1, 2, out);
  p(ctx, frontX + f * 1, baseY - 31, 1, 2, out);

  // Jagged layered heraldic lion mane crowning shoulders & head
  const headCx = cx + f * 4;
  p(ctx, headCx - 12, baseY - 64, 24, 20, out);
  p(ctx, headCx - 11, baseY - 63, 22, 18, dark);
  p(ctx, headCx - 10, baseY - 62, 20, 16, mid);
  // Scalloped mane ruff tufts sticking out left/right/top
  p(ctx, headCx - 13, baseY - 59, 3, 10, out);
  p(ctx, headCx - 12, baseY - 58, 2, 8, mid);
  p(ctx, headCx + 10, baseY - 59, 3, 10, out);
  p(ctx, headCx + 10, baseY - 58, 2, 8, dark);
  p(ctx, headCx - 7, baseY - 66, 14, 3, out);
  p(ctx, headCx - 6, baseY - 65, 12, 2, light);

  // Carved rounded lion ears peeking from top of mane
  p(ctx, headCx - 9, baseY - 67, 5, 5, out);
  p(ctx, headCx - 8, baseY - 66, 3, 3, light);
  p(ctx, headCx + 4, baseY - 67, 5, 5, out);
  p(ctx, headCx + 5, baseY - 66, 3, 3, light);

  // Sculpted lion face, brow ridge & projecting snout/muzzle
  p(ctx, headCx - 7 + f * 1, baseY - 60, 14, 12, light);
  p(ctx, headCx - 6 + f * 2, baseY - 59, 11, 5, hi); // sunlit brow
  // Projecting muzzle & chin
  p(ctx, headCx - 4 + f * 3, baseY - 53, 9, 6, out);
  p(ctx, headCx - 3 + f * 3, baseY - 52, 7, 4, hi);
  p(ctx, headCx - 1 + f * 4, baseY - 52, 3, 2, dark); // carved nose bridge

  if (!zooCleared) {
    // Eerie cold cyan / occasional crimson glowing eyes!
    const crimsonFlash = !reducedMotion && Math.sin(t * 2.9 + facing * 1.3) > 0.87;
    const glint = reducedMotion ? 0.78 : 0.62 + 0.38 * Math.sin(t * 3.1 + facing);
    const eyeCol = crimsonFlash
      ? `rgba(244, 63, 94, ${Math.min(1, glint + 0.12).toFixed(2)})`
      : `rgba(56, 189, 248, ${glint.toFixed(2)})`;
    const haloCol = crimsonFlash ? 'rgba(244, 63, 94, 0.28)' : 'rgba(56, 189, 248, 0.24)';
    p(ctx, headCx - 5 + f * 2, baseY - 57, 4, 4, haloCol);
    p(ctx, headCx + 1 + f * 2, baseY - 57, 4, 4, haloCol);
    p(ctx, headCx - 4 + f * 2, baseY - 56, 2, 2, eyeCol);
    p(ctx, headCx + 2 + f * 2, baseY - 56, 2, 2, eyeCol);
  } else {
    // Serene carved ivory marble eyes (ZERO eerie glow!)
    p(ctx, headCx - 4 + f * 2, baseY - 56, 2, 2, '#5c5243');
    p(ctx, headCx + 2 + f * 2, baseY - 56, 2, 2, '#5c5243');
  }
}

function drawPixelFlowerbed(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  t: number,
  seed: number
): void {
  // Warm terracotta border & lush emerald foliage mound
  p(ctx, x, y + 6, w, 6, '#9a5b32');
  p(ctx, x + 1, y + 7, w - 2, 3, '#c27a46');
  p(ctx, x + 2, y + 2, w - 4, 6, '#15803d');
  p(ctx, x + 4, y, w - 8, 5, '#22c55e');
  p(ctx, x + 6, y - 1, w - 12, 3, '#4ade80');
  // Colorful blooming pixel flowers (pink, yellow, sky-blue, coral)
  const bloomCols = ['#f472b6', '#fde047', '#38bdf8', '#fb7185', '#fef08a'];
  const count = Math.max(3, Math.floor((w - 8) / 8));
  for (let i = 0; i < count; i++) {
    const fx = x + 6 + i * 8 + ((seed + i) % 3);
    const swayY = Math.sin(t * 2.4 + i + seed) > 0.35 ? -1 : 0;
    const fy = y + (i % 2 === 0 ? -1 : 2) + swayY;
    const col = bloomCols[(i + seed) % bloomCols.length]!;
    p(ctx, fx, fy, 3, 3, col);
    p(ctx, fx + 1, fy + 1, 1, 1, '#ffffff');
  }
}

function drawCreepingVines(
  ctx: CanvasRenderingContext2D,
  x: number,
  yStart: number,
  h: number,
  seed: number
): void {
  for (let dy = 0; dy < h; dy += 6) {
    const vx = x + Math.round(Math.sin(dy * 0.14 + seed) * 5);
    const vy = yStart + dy;
    p(ctx, vx, vy, 2, 7, '#0f1f1a');
    p(ctx, vx + 1, vy + 1, 1, 5, '#1e3a30');
    if (dy % 12 === 0) {
      p(ctx, vx - 3, vy + 2, 3, 2, '#172e26');
      p(ctx, vx + 2, vy + 4, 3, 2, '#11241d');
    }
  }
}

function drawMonumentalZooPlaza(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  playerX: number,
  playerY: number,
  playerFacing: 'left' | 'right',
  walking: boolean,
  petX: number,
  petY: number,
  petFacing: 'left' | 'right',
  petState: 'idle' | 'walking' | 'sleeping' | 'happy',
  character: CharacterConfig,
  pet: PetConfig,
  hovered: string | null,
  zooCleared: boolean,
  stageExtras?: ReadonlyArray<{ y: number; draw: (ctx: CanvasRenderingContext2D) => void }>
): void {
  // When uncleared, the 00:04 curse locks the plaza in eternal oppressive midnight indigo!
  const reducedMotion = isPixelcoreReducedMotion();
  const animT = reducedMotion ? 0 : t;
  const effectiveSky: SkyMode = zooCleared ? skyMode : 'night';
  const isNight = effectiveSky === 'night';
  const isSunset = effectiveSky === 'sunset';
  const isDay = effectiveSky === 'day';
  const gateHover = hovered === 'zooGate';

  const hdZooDrawn = drawHdSceneBackdrop(
    ctx,
    zooCleared ? 'zoo_plaza_purified' : 'zoo_plaza_cursed',
    W,
    H,
    effectiveSky
  );

  if (hdZooDrawn) {
    // === TRUE 1:1 EXTRACTED MULTI-LAYER ZOO PLAZA SCENE GRAPH ===
    // L1: Independent top-left overhanging wisteria gently swaying in the breeze (zero sky dragging!)
    ctx.save();
    try {
      ctx.transform(1, 0, reducedMotion ? 0 : Math.sin(animT * 1.15) * 0.018, 1, 0, 0);
      drawModularSpriteBottom(
        ctx,
        'props',
        zooCleared ? 'ext_zoo_wisteria_day' : 'ext_zoo_wisteria_cursed',
        147.2,
        134,
        293.5,
        133.5
      );
    } finally {
      ctx.restore();
    }

    if (zooCleared) {
      // L2 (Purified): Gently fluttering festive bunting flags across the golden Zoo Gate arch
      const buntX = reducedMotion ? 0 : Math.round(Math.sin(animT * 1.9) * 1.1);
      const buntY = reducedMotion ? 0 : Math.round(Math.sin(animT * 2.5) * 0.6);
      drawModularSpriteBottom(ctx, 'props', 'ext_zoo_bunting', 322.5 + buntX, 126 + buntY, 162, 34.5);
    } else {
      // L2 (Cursed): Live flickering & glitch-buzzing neon pink "404" sign inside the locked iron arch!
      const glitchCycle = animT % 4.3;
      const isFlicker =
        !reducedMotion &&
        ((glitchCycle > 3.6 && glitchCycle < 3.72) || (glitchCycle > 3.82 && glitchCycle < 3.88));
      const neonAlpha = reducedMotion ? 0.85 : isFlicker ? 0.32 : 0.9 + Math.sin(animT * 9.5) * 0.1;
      const jitterX = reducedMotion
        ? 0
        : isFlicker
          ? Math.floor(animT * 40) % 2 === 0
            ? -1
            : 1
          : 0;
      drawModularSpriteBottom(ctx, 'props', 'ext_zoo_neon_404', 322.2 + jitterX, 150, 107.5, 64, {
        alpha: neonAlpha,
      });

      // L4: Live creeping cyan-indigo abyssal mist rolling beneath the cursed 404 gate!
      for (let m = 0; m < 8; m++) {
        const mp = (animT * (0.24 + (m % 3) * 0.08) + m * 0.14) % 1;
        const dir = m % 2 === 0 ? 1 : -1;
        const mx = Math.round(320 + dir * mp * 124 + Math.sin(animT * 1.6 + m) * 10);
        const my = Math.round(234 + (m % 3) * 7 + Math.sin(animT * 2 + m) * 2);
        const env = Math.sin(mp * Math.PI);
        const mw = 28 + (m % 3) * 14;
        p(ctx, mx - mw / 2, my, mw, 5, `rgba(34, 211, 238, ${(0.24 * env).toFixed(2)})`);
        p(ctx, mx - mw / 3, my + 3, (mw * 2) / 3, 4, `rgba(79, 70, 229, ${(0.22 * env).toFixed(2)})`);
      }
    }
  } else {
  // 1. Atmospheric Sky Vault
  const sky = getCachedZooPlazaGradient(
    ctx,
    `sky|${zooCleared ? 1 : 0}|${effectiveSky}|${gateHover ? 1 : 0}`,
    () => {
      const g = ctx.createLinearGradient(0, 0, 0, 220);
      if (!zooCleared) {
        // Oppressive cursed 00:04 midnight indigo sky
        g.addColorStop(0, '#040612');
        g.addColorStop(0.55, '#0b1228');
        g.addColorStop(1, '#141d38');
      } else if (isNight) {
        // Clear warm starlit park evening
        g.addColorStop(0, '#0e1b3d');
        g.addColorStop(0.55, '#1b3563');
        g.addColorStop(1, '#2b4f82');
      } else if (isSunset) {
        // Golden peach sunset
        g.addColorStop(0, '#3b2d6b');
        g.addColorStop(0.48, '#e87954');
        g.addColorStop(1, '#fde68a');
      } else {
        // Bright joyful azure daylight sky
        g.addColorStop(0, '#0284c7');
        g.addColorStop(0.55, '#38bdf8');
        g.addColorStop(1, '#e0f2fe');
      }
      return g;
    }
  );
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 220);

  if (!zooCleared) {
    // Dim cold stars & eerie pale sliver moon
    for (let i = 0; i < 32; i++) {
      const sx = (i * 73 + 19) % W;
      const sy = 10 + ((i * 37) % 105);
      const a = 0.22 + 0.45 * Math.abs(Math.sin(animT * 1.7 + i));
      p(ctx, sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1, `rgba(186,230,253,${a.toFixed(2)})`);
    }
    p(ctx, 540, 24, 20, 20, '#cbd5e1');
    p(ctx, 546, 24, 16, 16, '#070c1e');

    // Dark ominous clouds drifting slowly across the sky & conservatory dome!
    for (let c = 0; c < 5; c++) {
      const cx = Math.round(((c * 148 + animT * (6 + (c % 2) * 3)) % (W + 140)) - 70);
      const cy = 28 + (c % 3) * 28;
      const cw = 66 + (c % 3) * 24;
      p(ctx, cx, cy, cw, 12, 'rgba(13, 19, 40, 0.82)');
      p(ctx, cx + 10, cy - 6, cw - 20, 8, 'rgba(20, 28, 56, 0.78)');
      p(ctx, cx + 6, cy + 8, cw - 12, 4, 'rgba(8, 12, 28, 0.85)');
    }
  } else if (isDay) {
    // Bright warm pixel sun & joyful sunshine glow in upper sky
    p(ctx, 536, 22, 26, 26, 'rgba(254, 240, 138, 0.32)');
    p(ctx, 540, 26, 18, 18, '#fde047');
    p(ctx, 543, 29, 12, 12, '#fef9c3');
    // Fluffy white pixel clouds drifting cheerfully!
    for (let c = 0; c < 5; c++) {
      const cx = Math.round(((c * 145 + animT * (8 + (c % 2) * 3)) % (W + 120)) - 60);
      const cy = 22 + (c % 3) * 24;
      const cw = 46 + (c % 3) * 16;
      p(ctx, cx, cy + 4, cw, 10, '#e0f2fe');
      p(ctx, cx + 4, cy, cw - 8, 10, '#ffffff');
      p(ctx, cx + 10, cy - 5, cw - 22, 7, '#ffffff');
    }
  } else if (isSunset) {
    // Golden peach horizon sun + glowing sunset clouds
    p(ctx, 534, 44, 28, 28, 'rgba(253, 224, 71, 0.3)');
    p(ctx, 539, 49, 18, 18, '#fde047');
    for (let c = 0; c < 4; c++) {
      const cx = Math.round(((c * 168 + animT * 7) % (W + 120)) - 60);
      const cy = 26 + (c % 3) * 22;
      const cw = 52 + (c % 2) * 18;
      p(ctx, cx, cy + 4, cw, 9, '#fdba74');
      p(ctx, cx + 6, cy, cw - 12, 8, '#fef3c7');
    }
  } else {
    // Clear warm starlit park evening
    for (let i = 0; i < 42; i++) {
      const sx = (i * 73 + 19) % W;
      const sy = 10 + ((i * 37) % 105);
      const a = 0.45 + 0.55 * Math.abs(Math.sin(animT * 2.1 + i));
      p(ctx, sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1, `rgba(254,249,195,${a.toFixed(2)})`);
    }
    p(ctx, 540, 26, 20, 20, '#fef08a');
    p(ctx, 546, 26, 16, 16, '#152952');
  }

  // 2. Towering Background Glass Whale Conservatory Dome (Right Wing, x=410..625)
  const domeCx = 524;
  const domeBaseY = 205;
  const domeRx = 102;
  const domeRy = 108;
  for (let row = 0; row < domeRy; row += 2) {
    const frac = row / domeRy;
    const halfW = Math.round(Math.sqrt(Math.max(0, 1 - frac * frac)) * domeRx);
    const y = domeBaseY - row;
    if (!zooCleared) {
      p(ctx, domeCx - halfW - 2, y, halfW * 2 + 4, 2, '#081829');
      p(ctx, domeCx - halfW, y, halfW * 2, 2, row % 14 < 2 ? '#1e4e6e' : '#09243b');
    } else {
      // Crystal-clear bright turquoise Whale Conservatory dome!
      const frameCol = isNight ? '#154d73' : '#0369a1';
      const glassCol = isDay ? '#22d3ee' : isSunset ? '#38bdf8' : '#0ea5e9';
      const bandCol = isDay ? '#a5f3fc' : '#7dd3fc';
      p(ctx, domeCx - halfW - 2, y, halfW * 2 + 4, 2, frameCol);
      p(ctx, domeCx - halfW, y, halfW * 2, 2, row % 12 < 2 ? bandCol : glassCol);
    }
  }
  // Vertical arched glass ribs clipped strictly inside the dome ellipse curve (zero sky overshoot!)
  for (const ribDx of [-64, -32, 0, 32, 64]) {
    const yTop = Math.ceil(domeBaseY - Math.sqrt(Math.max(0, 1 - (ribDx / domeRx) ** 2)) * domeRy) + 2;
    const ribH = Math.max(0, domeBaseY - yTop);
    if (ribH > 0) {
      p(ctx, domeCx + ribDx, yTop, 2, ribH, zooCleared ? '#e0f2fe' : '#386a8a');
    }
  }

  // Sunlit turquoise water shimmer & rising bubbles inside purified dome!
  if (zooCleared) {
    for (let s = 0; s < 6; s++) {
      const shX = domeCx - 66 + s * 26 + Math.round(Math.sin(animT * 2.2 + s) * 6);
      const shY = 122 + (s % 3) * 24;
      p(ctx, shX, shY, 16, 2, 'rgba(255, 255, 255, 0.55)');
      p(ctx, shX + 4, shY + 3, 10, 1, 'rgba(165, 243, 252, 0.5)');
    }
    for (let b = 0; b < 7; b++) {
      const bp = (animT * 0.45 + b * 0.17) % 1;
      const bx = domeCx - 58 + b * 20 + Math.round(Math.sin(animT * 2.6 + b) * 4);
      const by = Math.round(196 - bp * 76);
      p(ctx, bx, by, 3, 3, 'rgba(255, 255, 255, 0.65)');
    }
  }

  // The Blue Whale gliding inside the Conservatory!
  const whaleDrift = Math.round(Math.sin(animT * (zooCleared ? 0.85 : 0.55)) * 26);
  const wx = domeCx + whaleDrift;
  const wy = 158 + Math.round(Math.cos(animT * 1.1) * 5);
  if (!zooCleared) {
    // Shadowy eerie spectral whale silhouette
    p(ctx, wx - 28, wy - 7, 56, 14, 'rgba(125, 211, 252, 0.2)');
    p(ctx, wx - 40, wy - 3, 14, 6, 'rgba(125, 211, 252, 0.18)');
    p(ctx, wx - 46, wy - 9, 8, 18, 'rgba(125, 211, 252, 0.16)');
    p(ctx, wx + 18, wy - 2, 3, 3, 'rgba(56, 189, 248, 0.72)');
  } else {
    // Happy bright sunlit blue whale gliding cheerfully with white belly & sparkle!
    p(ctx, wx - 28, wy - 8, 56, 14, '#0284c7');
    p(ctx, wx - 26, wy - 6, 52, 9, '#38bdf8');
    p(ctx, wx - 20, wy + 2, 42, 4, '#e0f2fe'); // bright cream-white belly
    p(ctx, wx - 40, wy - 3, 14, 6, '#0284c7');
    p(ctx, wx - 46, wy - 9, 8, 18, '#38bdf8');
    p(ctx, wx + 18, wy - 3, 3, 3, '#0f172a');
    p(ctx, wx + 18, wy - 3, 1, 1, '#ffffff'); // joyful eye catchlight
    p(ctx, wx + 12, wy - 12, 4, 2, '#ffffff'); // playful spout sparkle
  }

  // Dark ominous storm cloud drift hugging the top of the dome when corrupted
  if (!zooCleared) {
    const dcX = Math.round(448 + Math.sin(animT * 0.28) * 24);
    p(ctx, dcX, 92, 128, 14, 'rgba(10, 15, 34, 0.72)');
    p(ctx, dcX + 18, 84, 92, 10, 'rgba(18, 25, 50, 0.65)');
  }

  // 3. Left Wing: Clock/Giraffe Tower with Staggered Masonry, Pitched Shingle Roof & Eaves Cast Shadow
  if (!zooCleared) {
    p(ctx, 32, 76, 84, 150, '#141a29');
    p(ctx, 35, 79, 78, 145, '#242e42');
    // Staggered weathered slate stone-block masonry courses
    for (let row = 0; row < 10; row++) {
      const sy = 84 + row * 13;
      const off = (row % 2) * 10;
      p(ctx, 35, sy + 12, 78, 1, '#141a29');
      for (let bx = 35 + off; bx < 110; bx += 20) {
        const bw = Math.min(18, 112 - bx);
        if (bw > 4) {
          p(ctx, bx, sy, bw, 11, (row + bx) % 3 === 0 ? '#2c374f' : '#242e42');
          p(ctx, bx, sy, bw, 1, '#3b4a66');
          p(ctx, bx - 1, sy, 1, 12, '#141a29');
        }
      }
    }
    // Pitched slate shingle roof + eaves shadow
    for (let r = 0; r < 24; r += 2) {
      const rw = 96 - r * 2;
      const rx0 = 26 + r;
      const ry0 = 76 - r;
      p(ctx, rx0, ry0, rw, 2, '#0a0f1c');
      p(ctx, rx0 + 3, ry0, Math.max(2, rw - 6), 2, r % 4 === 0 ? '#1e2c48' : '#17233b');
      for (let sx = rx0 + 6 + (r % 4); sx < rx0 + rw - 6; sx += 8) {
        p(ctx, sx, ry0, 3, 1, '#31446b');
      }
    }
    p(ctx, 32, 78, 84, 5, 'rgba(6, 9, 18, 0.48)'); // eaves cast shadow
    // Recessed arched tower window with stone lintel & sill
    p(ctx, 53, 96, 42, 4, '#364156');
    p(ctx, 56, 100, 36, 46, '#090d16');
    const towerFlicker = !reducedMotion && Math.sin(animT * 9.2) > 0.82 ? '#64748b' : '#b45309';
    p(ctx, 59, 103, 30, 40, towerFlicker);
    p(ctx, 73, 103, 2, 40, '#141a29');
    p(ctx, 59, 122, 30, 2, '#141a29');
    p(ctx, 53, 146, 42, 4, '#475569');
  } else {
    // Restored warm cream-limestone & honey-sandstone pavilion with staggered ashlar masonry & azure tile roof!
    p(ctx, 32, 76, 84, 150, '#6e5c47');
    p(ctx, 35, 79, 78, 145, '#d8c8ad');
    for (let row = 0; row < 10; row++) {
      const sy = 86 + row * 13;
      const off = (row % 2) * 10;
      p(ctx, 35, sy + 12, 78, 1, '#9c886c');
      for (let bx = 35 + off; bx < 110; bx += 20) {
        const bw = Math.min(18, 112 - bx);
        if (bw > 4) {
          p(ctx, bx, sy, bw, 11, (row + bx) % 3 === 0 ? '#e5d8c2' : '#d8c8ad');
          p(ctx, bx, sy, bw, 1, '#f3ebd8');
          p(ctx, bx - 1, sy, 1, 12, '#9c886c');
        }
      }
    }
    p(ctx, 35, 80, 78, 5, '#f59e0b'); // gold cornice trim
    for (let r = 0; r < 24; r += 2) {
      const rw = 96 - r * 2;
      const rx0 = 26 + r;
      const ry0 = 76 - r;
      p(ctx, rx0, ry0, rw, 2, '#1e3a5f');
      p(ctx, rx0 + 3, ry0, Math.max(2, rw - 6), 2, r % 4 === 0 ? '#2563eb' : '#1d4ed8');
      for (let sx = rx0 + 6 + (r % 4); sx < rx0 + rw - 6; sx += 8) {
        p(ctx, sx, ry0, 4, 1, '#60a5fa');
      }
    }
    p(ctx, 32, 78, 84, 4, 'rgba(30, 24, 18, 0.28)'); // eaves cast shadow
    p(ctx, 53, 96, 42, 4, '#f3ebd8');
    p(ctx, 56, 100, 36, 46, '#78350f');
    p(ctx, 59, 103, 30, 40, isNight ? '#fde047' : '#fffbeb');
    p(ctx, 73, 103, 2, 40, '#92400e');
    p(ctx, 59, 122, 30, 2, '#92400e');
    p(ctx, 53, 146, 42, 4, '#b8a487');
  }

  // Bark trunks with root flare & branches beneath the 3 perimeter oaks!
  const drawPerimeterTrunk = (tx: number, canopyCy: number) => {
    const barkOut = zooCleared ? '#231309' : '#080c12';
    const barkDark = zooCleared ? '#4a2b16' : '#1b212e';
    const barkMid = zooCleared ? '#6e4223' : '#2a3345';
    const barkHi = zooCleared ? '#945d36' : '#3d4a63';
    const topY = canopyCy + 10;
    const h = Math.max(18, 210 - topY);
    p(ctx, tx - 5, topY, 10, h, barkOut);
    p(ctx, tx - 4, topY, 8, h, barkMid);
    p(ctx, tx - 4, topY, 3, h, barkHi);
    p(ctx, tx + 2, topY, 2, h, barkDark);
    // Forked upper branches entering canopy
    p(ctx, tx - 9, topY + 2, 6, 4, barkOut);
    p(ctx, tx - 8, topY + 3, 5, 2, barkHi);
    p(ctx, tx + 3, topY + 4, 6, 4, barkOut);
    p(ctx, tx + 3, topY + 5, 5, 2, barkDark);
  };
  drawPerimeterTrunk(28, 174);
  drawPerimeterTrunk(132, 164);
  drawPerimeterTrunk(612, 168);

  // Crisp 16-bit notched pixel trees framing the grand Zoo perimeter (dark nocturnal vs lush emerald!)
  const sway = reducedMotion ? 0 : Math.sin(animT * 1.4) * 1.5;
  const oakPalette = zooCleared ? ZOO_PURIFIED_OAK_PALETTE : ZOO_OAK_PALETTE;
  drawCachedFoliageCanopy(ctx, { cx: 28, cy: 174, rx: 32, ry: 28, style: 'oak', palette: oakPalette, seed: 4041, swayX: sway });
  drawCachedFoliageCanopy(ctx, { cx: 132, cy: 164, rx: 30, ry: 26, style: 'oak', palette: oakPalette, seed: 4042, swayX: -sway });
  drawCachedFoliageCanopy(ctx, { cx: 612, cy: 168, rx: 34, ry: 28, style: 'oak', palette: oakPalette, seed: 4043, swayX: sway });

  // 4. Perimeter Stone-and-Wrought-Iron Zoo Walls (spanning full 640px width!)
  if (!zooCleared) {
    p(ctx, 0, 206, W, 38, '#141926');
    for (let x = 0; x < W; x += 24) {
      p(ctx, x + 1, 208, 22, 15, '#293245');
      p(ctx, x + 2, 225, 20, 17, '#1f2838');
    }
    for (let x = 8; x < W; x += 12) {
      if (x > 168 && x < 472) continue;
      p(ctx, x, 178, 2, 28, '#0b0f1a');
      p(ctx, x - 1, 174, 4, 4, '#475569');
    }
    p(ctx, 0, 186, 170, 2, '#0b0f1a');
    p(ctx, 470, 186, 170, 2, '#0b0f1a');
  } else {
    // Warm cream-limestone & honey-sandstone walls with gilded gold coping & ornate railings
    p(ctx, 0, 206, W, 38, '#7c6a54');
    p(ctx, 0, 206, W, 3, '#f59e0b');
    for (let x = 0; x < W; x += 24) {
      p(ctx, x + 1, 210, 22, 14, '#e2d4bc');
      p(ctx, x + 2, 226, 20, 16, '#c8b496');
    }
    for (let x = 8; x < W; x += 12) {
      if (x > 168 && x < 472) continue;
      p(ctx, x, 178, 2, 28, '#1e3a5f');
      p(ctx, x - 1, 174, 4, 4, '#f59e0b'); // gold spear finials
    }
    p(ctx, 0, 186, 170, 2, '#1e3a5f');
    p(ctx, 470, 186, 170, 2, '#1e3a5f');
  }

  // 5. MONUMENTAL CENTERPIECE: Grand 404 Zoo Archway Gatehouse (x=156..484, y=42..246!)
  const hdZooGateDrawn = drawModularSpriteBottom(
    ctx,
    'buildings',
    zooCleared ? 'landmark_zoo_gate_purified' : 'landmark_zoo_gate_cursed',
    320,
    248,
    316,
    212
  );
  if (hdZooGateDrawn) {
    if (!zooCleared) {
      // Keep creeping ghostly cyan-indigo abyssal mist rolling out beneath the cursed 404 gate!
      for (let m = 0; m < 8; m++) {
        const mp = (animT * (0.24 + (m % 3) * 0.08) + m * 0.14) % 1;
        const dir = m % 2 === 0 ? 1 : -1;
        const mx = Math.round(320 + dir * mp * 124 + Math.sin(animT * 1.6 + m) * 10);
        const my = Math.round(234 + (m % 3) * 7 + Math.sin(animT * 2 + m) * 2);
        const env = Math.sin(mp * Math.PI);
        const mw = 28 + (m % 3) * 14;
        p(ctx, mx - mw / 2, my, mw, 5, `rgba(34, 211, 238, ${(0.24 * env).toFixed(2)})`);
        p(ctx, mx - mw / 3, my + 3, (mw * 2) / 3, 4, `rgba(79, 70, 229, ${(0.22 * env).toFixed(2)})`);
      }
    }
  } else {
  for (const tx of [162, 428]) {
    if (!zooCleared) {
      // Dark weathered charcoal-slate gatehouse towers with staggered stone-block masonry & shingled turret cap
      p(ctx, tx, 82, 50, 164, '#131624');
      p(ctx, tx + 3, 86, 44, 158, '#293245');
      for (let row = 0; row < 11; row++) {
        const by = 88 + row * 14;
        const off = (row % 2) * 11;
        p(ctx, tx + 3, by, 44, 2, '#161d2e');
        for (let bx = tx + 4 + off; bx < tx + 45; bx += 22) {
          const bw = Math.min(20, tx + 46 - bx);
          if (bw > 4) {
            p(ctx, bx, by + 2, bw, 11, (row + bx) % 2 === 0 ? '#364156' : '#2d374b');
            p(ctx, bx, by + 2, bw, 1, '#475569');
            p(ctx, bx - 1, by + 2, 1, 12, '#161d2e');
          }
        }
      }
      // Stepped slate shingle turret roof + eaves drop shadow
      for (let r = 0; r < 22; r += 2) {
        const rw = 58 - r * 2;
        const rx0 = tx - 4 + r;
        const ry0 = 82 - r;
        p(ctx, rx0, ry0, rw, 2, '#090d16');
        p(ctx, rx0 + 3, ry0, Math.max(2, rw - 6), 2, r % 4 === 0 ? '#1d2b47' : '#162138');
        for (let sx = rx0 + 5 + (r % 4); sx < rx0 + rw - 5; sx += 7) {
          p(ctx, sx, ry0, 3, 1, '#31446b');
        }
      }
      p(ctx, tx + 2, 84, 46, 5, 'rgba(6, 9, 18, 0.5)'); // eaves drop shadow
      // Dim flickering eerie lantern finial
      const lf = !reducedMotion && Math.sin(animT * 11 + tx) > 0.78 ? '#64748b' : '#d97706';
      p(ctx, tx + 21, 52, 8, 10, lf);
      p(ctx, tx + 23, 54, 4, 6, '#fde68a');
      // Dead dark creeping vines climbing up the gatehouse pillars!
      drawCreepingVines(ctx, tx + 10, 108, 128, tx);
      drawCreepingVines(ctx, tx + 36, 136, 98, tx + 7);
    } else {
      // Restored warm cream-limestone & honey-sandstone grand archway towers with staggered stone masonry & shingled azure roof!
      p(ctx, tx, 82, 50, 164, '#6e5c47');
      p(ctx, tx + 3, 86, 44, 158, '#c8b496');
      for (let row = 0; row < 11; row++) {
        const by = 88 + row * 14;
        const off = (row % 2) * 11;
        p(ctx, tx + 3, by, 44, 2, '#9c8669');
        for (let bx = tx + 4 + off; bx < tx + 45; bx += 22) {
          const bw = Math.min(20, tx + 46 - bx);
          if (bw > 4) {
            p(ctx, bx, by + 2, bw, 11, (row + bx) % 2 === 0 ? '#e2d4bc' : '#d5c4a8');
            p(ctx, bx, by + 2, bw, 1, '#f5eedf');
            p(ctx, bx - 1, by + 2, 1, 12, '#9c8669');
          }
        }
      }
      // Gilded gold trim bands with subtle drop shadow beneath
      p(ctx, tx + 1, 84, 48, 3, '#f59e0b');
      p(ctx, tx + 1, 148, 48, 3, '#f59e0b');
      p(ctx, tx + 3, 151, 44, 2, 'rgba(58, 42, 24, 0.25)');
      p(ctx, tx + 1, 238, 48, 3, '#f59e0b');
      // Bright azure-shingled turret cap + eaves drop shadow + gleaming gold lantern finial
      for (let r = 0; r < 22; r += 2) {
        const rw = 58 - r * 2;
        const rx0 = tx - 4 + r;
        const ry0 = 82 - r;
        p(ctx, rx0, ry0, rw, 2, '#1e3a5f');
        p(ctx, rx0 + 3, ry0, Math.max(2, rw - 6), 2, r % 4 === 0 ? '#2563eb' : '#1d4ed8');
        for (let sx = rx0 + 5 + (r % 4); sx < rx0 + rw - 5; sx += 7) {
          p(ctx, sx, ry0, 3, 1, '#60a5fa');
        }
      }
      p(ctx, tx + 2, 87, 46, 4, 'rgba(30, 22, 14, 0.28)');
      p(ctx, tx + 21, 52, 8, 10, '#f59e0b');
      p(ctx, tx + 23, 54, 4, 6, '#fef9c3');
    }
  }

  // Grand Sweeping Archway Marquee Bridge spanning x=194..446!
  if (!zooCleared) {
    p(ctx, 194, 70, 252, 42, '#090d1a');
    p(ctx, 198, 74, 244, 34, '#141c2e');
    p(ctx, 202, 78, 236, 26, '#070b14');
    // Weathered rusted bronze trim
    p(ctx, 196, 70, 248, 3, '#92400e');
    p(ctx, 196, 109, 248, 3, '#92400e');
    p(ctx, 196, 70, 3, 42, '#92400e');
    p(ctx, 441, 70, 3, 42, '#92400e');

    // Eerie Glitch Flicker & Horizontal Static Jitter on "404 午夜动物园"!
    const glitchWave = Math.sin(animT * 13.7) * Math.sin(animT * 3.1);
    const isGlitching = !reducedMotion && glitchWave > 0.82;
    const jitterX = isGlitching ? Math.round(Math.sin(animT * 67) * 3) : 0;
    const flicker = reducedMotion ? 0.85 : Math.sin(animT * 17) * Math.sin(animT * 4.3) > 0.9 ? 0.38 : 1;

    ctx.save();
    try {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (isGlitching) {
        // Chromatic crimson/cyan ghost offset + horizontal static scanlines
        ctx.globalAlpha = 0.55;
        ctx.font = 'bold 16px "Microsoft YaHei", monospace';
        ctx.fillStyle = '#f43f5e';
        ctx.fillText('404 午夜动物园', 320 - jitterX - 2, 89);
        p(ctx, 206, 84 + Math.abs(jitterX), 228, 2, 'rgba(56, 189, 248, 0.38)');
        p(ctx, 224, 96 - Math.abs(jitterX), 184, 1, 'rgba(244, 63, 94, 0.45)');
      }
      ctx.globalAlpha = flicker;
      ctx.font = 'bold 16px "Microsoft YaHei", monospace';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('404 午夜动物园', 320 + jitterX, 89);
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = isGlitching ? '#fda4af' : '#fde68a';
      ctx.fillText('MIDNIGHT ZOO · GATE 0404', 320 - Math.round(jitterX * 0.5), 103);
    } finally {
      ctx.restore();
    }
  } else {
    // Crisp Celebratory Starlight Zoo Marquee with Warm Golden Border & ZERO Glitch!
    p(ctx, 194, 70, 252, 42, '#78350f');
    p(ctx, 198, 74, 244, 34, '#1d4ed8');
    p(ctx, 202, 78, 236, 26, '#1e3a8a');
    p(ctx, 196, 70, 248, 3, '#f59e0b');
    p(ctx, 196, 109, 248, 3, '#f59e0b');
    p(ctx, 196, 70, 3, 42, '#f59e0b');
    p(ctx, 441, 70, 3, 42, '#f59e0b');
    // Sparkling corner rivets
    p(ctx, 200, 74, 3, 3, '#fef08a');
    p(ctx, 437, 74, 3, 3, '#fef08a');
    p(ctx, 200, 105, 3, 3, '#fef08a');
    p(ctx, 437, 105, 3, 3, '#fef08a');

    ctx.save();
    try {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 16px "Microsoft YaHei", monospace';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('404 星海动物园', 320, 89);
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = '#bae6fd';
      ctx.fillText('STARLIGHT ZOO · OPEN', 320, 103);
    } finally {
      ctx.restore();
    }
  }

  // Archway Opening + Iron Double Gates
  if (!zooCleared) {
    // Deep eerie dark archway interior
    p(ctx, 212, 112, 216, 134, '#040610');
    const mistGrad = getCachedZooPlazaGradient(
      ctx,
      `mist|${zooCleared ? 1 : 0}|${effectiveSky}|${gateHover ? 1 : 0}`,
      () => {
        const g = ctx.createLinearGradient(0, 120, 0, 246);
        g.addColorStop(0, gateHover ? 'rgba(56,189,248,0.28)' : 'rgba(14,116,144,0.18)');
        g.addColorStop(1, 'rgba(67,56,202,0.14)');
        return g;
      }
    );
    ctx.fillStyle = mistGrad;
    ctx.fillRect(212, 112, 216, 134);

    // Rusted iron bars MOSTLY SHUT (only a narrow eerie gap in center!)
    for (let gx = 218; gx <= 422; gx += 11) {
      if (gx > 304 && gx < 336) continue;
      p(ctx, gx, 115, 3, 130, '#1f2330');
      p(ctx, gx + 1, 115, 1, 130, '#475569');
      // Rust flecks on bars
      if (gx % 22 < 11) {
        p(ctx, gx, 148 + (gx % 18), 3, 4, '#7c2d12');
        p(ctx, gx + 1, 198 + (gx % 12), 2, 5, '#9a3412');
      }
    }
    p(ctx, 212, 150, 96, 3, '#272c3d');
    p(ctx, 332, 150, 96, 3, '#272c3d');
    p(ctx, 212, 214, 96, 3, '#272c3d');
    p(ctx, 332, 214, 96, 3, '#272c3d');
    // Dim cold entrance threshold
    p(ctx, 286, 232, 68, 16, gateHover ? '#38bdf8' : '#16243d');
    p(ctx, 290, 235, 60, 10, gateHover ? '#7dd3fc' : '#0c4a6e');

    // Creeping ghostly cyan-indigo abyssal mist rolling out beneath the iron archway gate!
    for (let m = 0; m < 8; m++) {
      const mp = (animT * (0.24 + (m % 3) * 0.08) + m * 0.14) % 1;
      const dir = m % 2 === 0 ? 1 : -1;
      const mx = Math.round(320 + dir * mp * 124 + Math.sin(animT * 1.6 + m) * 10);
      const my = Math.round(234 + (m % 3) * 7 + Math.sin(animT * 2 + m) * 2);
      const env = Math.sin(mp * Math.PI);
      const mw = 28 + (m % 3) * 14;
      p(ctx, mx - mw / 2, my, mw, 5, `rgba(34, 211, 238, ${(0.24 * env).toFixed(2)})`);
      p(ctx, mx - mw / 3, my + 3, (mw * 2) / 3, 4, `rgba(79, 70, 229, ${(0.22 * env).toFixed(2)})`);
    }
  } else {
    // Wide-open welcoming archway revealing bright sunlit lush zoo park vista inside!
    const parkGrad = getCachedZooPlazaGradient(
      ctx,
      `park|${zooCleared ? 1 : 0}|${effectiveSky}|${gateHover ? 1 : 0}`,
      () => {
        const g = ctx.createLinearGradient(0, 112, 0, 244);
        if (isDay) {
          g.addColorStop(0, '#7dd3fc');
          g.addColorStop(0.55, '#bae6fd');
          g.addColorStop(1, '#86efac');
        } else if (isSunset) {
          g.addColorStop(0, '#fb923c');
          g.addColorStop(0.55, '#fde68a');
          g.addColorStop(1, '#86efac');
        } else {
          g.addColorStop(0, '#1e3a6e');
          g.addColorStop(0.6, '#2b558a');
          g.addColorStop(1, '#155e4d');
        }
        return g;
      }
    );
    ctx.fillStyle = parkGrad;
    ctx.fillRect(212, 112, 216, 134);
    // Lush park trees (cached botanical pixel canopies!) & carved warm garden walkway glimpsed through open gate!
    p(ctx, 212, 188, 216, 58, isNight ? '#14532d' : '#1e8a48');
    p(ctx, 212, 188, 216, 4, isNight ? '#166534' : '#4ade80');
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(212, 112, 216, 134);
      ctx.clip();
      // Bark trunks for purified park trees inside the archway
      p(ctx, 245, 174, 7, 22, '#5c341a');
      p(ctx, 246, 174, 2, 22, '#8c5530');
      p(ctx, 389, 176, 7, 20, '#5c341a');
      p(ctx, 390, 176, 2, 20, '#8c5530');
      drawCachedFoliageCanopy(ctx, {
        cx: 248,
        cy: 164,
        rx: 26,
        ry: 20,
        style: 'oak',
        palette: isNight ? ZOO_OAK_PALETTE : ZOO_PURIFIED_OAK_PALETTE,
        seed: 4051,
        swayX: sway * 0.7,
      });
      drawCachedFoliageCanopy(ctx, {
        cx: 392,
        cy: 166,
        rx: 25,
        ry: 19,
        style: 'oak',
        palette: isNight ? ZOO_OAK_PALETTE : ZOO_PURIFIED_OAK_PALETTE,
        seed: 4052,
        swayX: -sway * 0.7,
      });
    } finally {
      ctx.restore();
    }
    // Inviting carved warm-sandstone park pathway receding inside (crisp contrast, zero white-out!)
    p(ctx, 294, 188, 52, 58, isNight ? '#6e604c' : '#d6c4a5');
    p(ctx, 276, 212, 88, 34, isNight ? '#5c5040' : '#c9b38f');
    p(ctx, 294, 188, 2, 58, '#8c7656');
    p(ctx, 344, 188, 2, 58, '#8c7656');
    for (let gy = 196; gy < 240; gy += 10) {
      p(ctx, 286, gy, 68, 1, isNight ? '#473d31' : '#a6906d');
    }
    // Wide-open welcoming wrought-iron gates swung neatly to the far sides!
    for (const gx of [218, 227, 236, 404, 413, 422]) {
      p(ctx, gx, 116, 3, 128, '#1e3a5f');
      p(ctx, gx + 1, 116, 1, 128, '#f59e0b');
    }
    p(ctx, 212, 150, 30, 3, '#1e3a5f');
    p(ctx, 398, 150, 30, 3, '#1e3a5f');
    p(ctx, 212, 214, 30, 3, '#1e3a5f');
    p(ctx, 398, 214, 30, 3, '#1e3a5f');
    // Welcoming golden entrance mat
    p(ctx, 286, 232, 68, 14, gateHover ? '#fde047' : '#f59e0b');
    p(ctx, 290, 235, 60, 8, gateHover ? '#fef9c3' : '#fde68a');

    // Colorful Festive Triangular Bunting Pennants strung cheerfully across the archway!
    const pennantCols = ['#fb7185', '#fbbf24', '#38bdf8', '#34d399'];
    for (let i = 0; i < 15; i++) {
      const frac = i / 14;
      const bx = Math.round(214 + frac * 212);
      const sag = Math.round(Math.sin(frac * Math.PI) * 18);
      const swayY = reducedMotion ? 0 : Math.round(Math.sin(animT * 3.4 + i * 0.7) * 1.2);
      const by = 114 + sag + swayY;
      // Thin string segment
      p(ctx, bx - 7, by - 1, 15, 1, '#fef3c7');
      // Crisp 4-row pixel triangular pennant!
      const col = pennantCols[i % pennantCols.length]!;
      p(ctx, bx - 4, by, 9, 2, col);
      p(ctx, bx - 3, by + 2, 7, 2, col);
      p(ctx, bx - 2, by + 4, 5, 2, col);
      p(ctx, bx - 1, by + 6, 3, 2, col);
      p(ctx, bx, by + 8, 1, 1, col);
    }
  }
  }

  // 6. Right Brick Ticket Pavilion (x=504..598, y=156..246) with Staggered Masonry, Pitched Shingle Awning & Eaves Shadow
  if (!zooCleared) {
    // Dim shadowed ticket booth with staggered weathered brick masonry & ominous dark silhouette behind frosted glass!
    p(ctx, 504, 168, 94, 78, '#1a121b');
    p(ctx, 507, 171, 88, 73, '#331d25');
    for (let row = 0; row < 9; row++) {
      const by = 174 + row * 8;
      const off = (row % 2) * 7;
      p(ctx, 507, by + 7, 88, 1, '#1f1016');
      for (let bx = 508 + off; bx < 592; bx += 14) {
        p(ctx, bx, by, Math.min(12, 594 - bx), 6, (row + bx) % 2 === 0 ? '#3f242e' : '#331d25');
        p(ctx, bx - 1, by, 1, 7, '#1f1016');
      }
    }
    // Pitched faded weathered awning with stepped shingle slope & eaves cast shadow
    p(ctx, 502, 154, 98, 5, '#0f172a');
    p(ctx, 504, 155, 94, 3, '#334155');
    for (let ax = 500; ax < 602; ax += 12) {
      p(ctx, ax, 158, 6, 12, '#475569');
      p(ctx, ax + 6, 158, 6, 12, '#3b1520');
      p(ctx, ax, 170, 11, 2, '#1e293b');
    }
    p(ctx, 504, 172, 94, 4, 'rgba(8, 10, 18, 0.45)'); // awning eaves shadow
    // Flickering dim overhead ticket lamp
    const lampOn = reducedMotion ? true : Math.sin(animT * 13.3) * Math.cos(animT * 5.7) > -0.65;
    p(ctx, 547, 172, 8, 4, '#1e293b');
    p(ctx, 548, 176, 6, 3, lampOn ? '#ca8a04' : '#334155');
    // Frosted dim glass window + ominous dark silhouette inside
    p(ctx, 522, 180, 58, 36, '#090d16');
    p(ctx, 525, 183, 52, 30, lampOn ? '#475569' : '#334155');
    // Ominous dark bear silhouette behind frosted glass
    p(ctx, 542, 193, 18, 20, '#090d16');
    p(ctx, 540, 190, 5, 5, '#090d16');
    p(ctx, 557, 190, 5, 5, '#090d16');
    // Frosted glass streaks over silhouette
    p(ctx, 526, 188, 50, 2, 'rgba(148, 163, 184, 0.28)');
    p(ctx, 526, 198, 50, 2, 'rgba(148, 163, 184, 0.24)');
    p(ctx, 526, 207, 50, 2, 'rgba(148, 163, 184, 0.22)');
    p(ctx, 520, 214, 62, 5, '#78350f');
  } else {
    // Bright cheerful red-and-cream striped ticket booth with stone/brick courses, eaves shadow & smiling fox ticket-keeper!
    p(ctx, 504, 168, 94, 78, '#7f1d1d');
    p(ctx, 507, 171, 88, 73, '#f5e6c8');
    // Subtle staggered cream-brick masonry on upper facade
    for (let row = 0; row < 5; row++) {
      const by = 175 + row * 8;
      const off = (row % 2) * 7;
      p(ctx, 507, by + 7, 88, 1, '#d4bfa0');
      for (let bx = 508 + off; bx < 592; bx += 14) {
        p(ctx, bx - 1, by, 1, 7, '#d4bfa0');
      }
    }
    // Cheerful red vertical wainscot panels below counter
    for (let sx = 512; sx < 590; sx += 12) {
      p(ctx, sx, 220, 6, 22, '#dc2626');
      p(ctx, sx + 1, 221, 2, 20, '#ef4444');
    }
    // Pitched tile ridge + crisp bright red-and-cream striped awning canopy + eaves shadow!
    p(ctx, 502, 154, 98, 5, '#7f1d1d');
    p(ctx, 504, 155, 94, 3, '#dc2626');
    for (let ax = 500; ax < 602; ax += 12) {
      p(ctx, ax, 158, 6, 12, '#ffffff');
      p(ctx, ax + 6, 158, 6, 12, '#ef4444');
      p(ctx, ax, 170, 6, 2, '#cbd5e1');
      p(ctx, ax + 6, 170, 6, 2, '#991b1b');
    }
    p(ctx, 504, 172, 94, 4, 'rgba(54, 28, 16, 0.28)'); // awning eaves shadow
    // Warm illuminated ticket counter window
    p(ctx, 522, 180, 58, 36, '#92400e');
    p(ctx, 525, 183, 52, 30, '#fef08a');
    p(ctx, 528, 186, 46, 24, '#fffbeb');
    // Cute smiling furry fox/bear ticket-keeper waving inside!
    const waveY = reducedMotion ? 0 : Math.sin(animT * 6.5) > 0 ? -2 : 0;
    p(ctx, 543, 195, 16, 18, '#ea580c'); // warm cinnamon-fox body & head
    p(ctx, 542, 190, 5, 6, '#ea580c'); // left ear
    p(ctx, 555, 190, 5, 6, '#ea580c'); // right ear
    p(ctx, 543, 191, 3, 4, '#fed7aa'); // inner ear
    p(ctx, 556, 191, 3, 4, '#fed7aa');
    p(ctx, 545, 200, 12, 6, '#fff7ed'); // cream furry muzzle & cheeks
    p(ctx, 547, 198, 2, 2, '#1e293b'); // happy eye
    p(ctx, 553, 198, 2, 2, '#1e293b');
    p(ctx, 545, 201, 2, 1, '#fb7185'); // rosy cheek
    p(ctx, 555, 201, 2, 1, '#fb7185');
    p(ctx, 550, 201, 2, 2, '#7c2d12'); // cute nose
    p(ctx, 548, 207, 6, 3, '#dc2626'); // red bow-tie!
    // Animated waving furry paw!
    p(ctx, 559, 197 + waveY, 6, 5, '#ea580c');
    p(ctx, 562, 196 + waveY, 3, 3, '#fff7ed');
    // Polished golden-amber ticket counter
    p(ctx, 520, 214, 62, 5, '#f59e0b');
    p(ctx, 522, 215, 58, 2, '#fef08a');
  }

  // 7. Twin Sculpted Stone Lion Statues (+ Colorful Blooming Pixel Flowerbeds when purified!)
  drawStoneLionStatue(ctx, 186, 250, 1, animT, zooCleared, reducedMotion);
  drawStoneLionStatue(ctx, 454, 250, -1, animT, zooCleared, reducedMotion);
  if (zooCleared) {
    drawPixelFlowerbed(ctx, 140, 239, 32, animT, 1);
    drawPixelFlowerbed(ctx, 206, 239, 30, animT, 4);
    drawPixelFlowerbed(ctx, 404, 239, 30, animT, 7);
    drawPixelFlowerbed(ctx, 470, 239, 32, animT, 11);
  }

  // 8. Grand Cobblestone Forecourt Plaza (y=244..360)
  if (!zooCleared) {
    p(ctx, 0, 244, W, H - 244, '#141928');
    for (let row = 0; row < 10; row++) {
      const py = 248 + row * 12;
      for (let col = 0; col < 22; col++) {
        const pxPos = col * 30 + (row % 2 === 0 ? 0 : 14);
        p(ctx, pxPos, py, 26, 9, row % 2 === 0 ? '#20283d' : '#1b2234');
        p(ctx, pxPos + 1, py + 1, 24, 2, '#2d3752');
      }
    }
    p(ctx, 272, 244, 96, 116, '#232c40');
    p(ctx, 276, 244, 88, 116, '#334155');
    for (let sy = 252; sy < 356; sy += 16) {
      p(ctx, 282, sy, 76, 2, '#475569');
    }
  } else {
    // Warm sunlit sandstone & cream travertine cobblestone plaza!
    const baseCobble = isNight ? '#3d3a47' : '#a8967c';
    const tileA = isNight ? '#524d5e' : '#cbbba0';
    const tileB = isNight ? '#494554' : '#bfa98a';
    const tileHi = isNight ? '#686278' : '#e2d4bc';
    p(ctx, 0, 244, W, H - 244, baseCobble);
    for (let row = 0; row < 10; row++) {
      const py = 248 + row * 12;
      for (let col = 0; col < 22; col++) {
        const pxPos = col * 30 + (row % 2 === 0 ? 0 : 14);
        p(ctx, pxPos, py, 26, 9, row % 2 === 0 ? tileA : tileB);
        p(ctx, pxPos + 1, py + 1, 24, 2, tileHi);
      }
    }
    // Crisp carved sandstone ceremonial steps & walkway (balanced contrast, zero white-out glare!)
    p(ctx, 272, 244, 96, 116, '#8f6c40');
    p(ctx, 276, 244, 88, 116, isNight ? '#706352' : '#d2c0a1');
    for (let sy = 250; sy < 356; sy += 16) {
      p(ctx, 278, sy, 84, 2, isNight ? '#8c7c66' : '#e6d8be'); // sunlit step tread
      p(ctx, 278, sy + 12, 84, 2, isNight ? '#52473a' : '#a38d6d'); // recessed step riser
    }
  }

  // Vintage streetlamps casting pools on the forecourt
  for (const lx of [128, 512]) {
    p(ctx, lx - 2, 196, 4, 56, zooCleared ? '#1e3a5f' : '#0f172a');
    p(ctx, lx - 6, 190, 12, 10, zooCleared ? '#f59e0b' : '#b45309');
    p(ctx, lx - 4, 192, 8, 6, zooCleared ? '#fef9c3' : '#fde68a');
    p(
      ctx,
      lx - 24,
      248,
      48,
      8,
      zooCleared ? 'rgba(254, 240, 138, 0.16)' : 'rgba(254, 240, 138, 0.10)'
    );
  }

  // Notice Board on Left Forecourt (x=128..172, y=218..258)
  p(ctx, 134, 222, 36, 26, zooCleared ? '#92400e' : '#451a03');
  p(ctx, 137, 225, 30, 20, zooCleared ? '#fffbeb' : '#cbd5e1');
  if (!zooCleared) {
    p(ctx, 140, 229, 24, 2, '#991b1b');
    p(ctx, 140, 234, 20, 2, '#1e293b');
    p(ctx, 140, 239, 22, 2, '#991b1b');
  } else {
    // Cheerful colorful park map icons on clean notice board
    p(ctx, 140, 228, 8, 6, '#38bdf8');
    p(ctx, 150, 228, 12, 5, '#4ade80');
    p(ctx, 140, 237, 22, 2, '#f59e0b');
    p(ctx, 140, 241, 16, 2, '#1e3a5f');
  }
  p(ctx, 150, 248, 4, 14, zooCleared ? '#78350f' : '#271206');
  }

  // 9. Y-sorted Player, Companion Pet, HD Streetlamps & Cutscene Stage Actors across the 2D collision-aware plaza!
  const timeMs = t * 1000;
  const actors: Array<{ y: number; draw: () => void }> = [
    {
      y: playerY,
      draw: () => drawWorldCharacter(ctx, playerX, playerY, character, playerFacing, walking, timeMs),
    },
    {
      y: petY,
      draw: () => drawWorldPet(ctx, petX, petY, pet, petFacing, petState, timeMs),
    },
  ];
  if (hdZooDrawn) {
    actors.push(
      {
        y: 291.5,
        draw: () =>
          zooCleared
            ? drawModularSpriteBottom(ctx, 'buildings', 'ext_zoo_lamp_l_day', 50.2, 291.5, 39.5, 200.5)
            : drawModularSpriteBottom(ctx, 'buildings', 'ext_zoo_lamp_l_cursed', 50, 291.5, 47, 205),
      },
      {
        y: 257,
        draw: () =>
          zooCleared
            ? drawModularSpriteBottom(ctx, 'buildings', 'ext_zoo_lamp_r_day', 621.8, 257, 34.5, 154.5)
            : drawModularSpriteBottom(ctx, 'buildings', 'ext_zoo_lamp_r_cursed', 619, 256.5, 41, 156),
      }
    );
  }
  if (stageExtras && stageExtras.length > 0) {
    for (const extra of stageExtras) {
      actors.push({
        y: extra.y,
        draw: () => extra.draw(ctx),
      });
    }
  }
  actors.sort((a, b) => a.y - b.y);
  for (const actor of actors) {
    actor.draw();
  }

  // 10. Pixelcore 2D Lighting — Deep Oppressive Indigo Curse vs Bright Restored Park!
  const zooLighting: PixelcoreLightingPreset = !zooCleared
    ? {
        ambientRgb: '8, 12, 34',
        ambientAlpha: 0.16,
        edgeVignetteAlpha: 0.22,
        edgeVignetteRgb: '6, 8, 22',
        crevices: [
          { y: 244, x0: 0, x1: W, thickness: 4, alpha: 0.46 },
          { y: 206, x0: 0, x1: 162, thickness: 2, alpha: 0.32 },
          { y: 206, x0: 478, x1: W, thickness: 2, alpha: 0.32 },
        ],
        shafts: [
          {
            x: 386,
            y: 0,
            width: 72,
            slantX: -116,
            height: 304,
            rgb: '148, 196, 248',
            alpha: 0.09,
            floorLanding: true,
            motes: 7,
            seed: 404.1,
          },
          {
            x: 242,
            y: 112,
            width: 96,
            slantX: 28,
            height: 162,
            rgb: '56, 232, 255',
            alpha: gateHover ? 0.13 : 0.08,
            floorLanding: true,
            motes: 6,
            seed: 404.2,
          },
        ],
        pools: [
          { x: 128, y: 195, radius: 52, rgb: '245, 178, 80', intensity: 0.24, aspect: 0.85, flicker: 0.12, seed: 11 },
          { x: 128, y: 254, radius: 62, rgb: '245, 172, 74', intensity: 0.18, aspect: 0.34, flicker: 0.12, seed: 12 },
          { x: 512, y: 195, radius: 52, rgb: '245, 178, 80', intensity: 0.24, aspect: 0.85, flicker: 0.12, seed: 21 },
          { x: 512, y: 254, radius: 62, rgb: '245, 172, 74', intensity: 0.18, aspect: 0.34, flicker: 0.12, seed: 22 },
          { x: 556, y: 198, radius: 42, rgb: '214, 168, 92', intensity: 0.16, aspect: 0.72, flicker: 0.18, seed: 41 },
          { x: 524, y: 154, radius: 104, rgb: '56, 189, 248', intensity: 0.2, aspect: 0.78, flicker: 0.06, seed: 51 },
          { x: 320, y: 90, radius: 84, rgb: '56, 232, 255', intensity: 0.16, aspect: 0.42, flicker: 0.14, seed: 52 },
        ],
        speculars: [
          { x: 320, y: 266, width: 76, height: 22, rgb: '125, 211, 252', alpha: 0.16, seed: 61 },
          { x: 318, y: 304, width: 62, height: 18, rgb: '56, 232, 255', alpha: 0.12, seed: 62 },
        ],
        framing: 'gothic_iron',
        framingColor: '#070914',
      }
    : isNight
      ? {
          ambientRgb: '14, 24, 52',
          ambientAlpha: 0.10,
          edgeVignetteAlpha: 0.10,
          edgeVignetteRgb: '10, 18, 38',
          crevices: [{ y: 244, x0: 0, x1: W, thickness: 3, alpha: 0.26 }],
          shafts: [
            {
              x: 386,
              y: 0,
              width: 72,
              slantX: -116,
              height: 304,
              rgb: '220, 238, 255',
              alpha: 0.08,
              floorLanding: true,
              motes: 6,
              seed: 404.1,
            },
          ],
          pools: [
            { x: 128, y: 195, radius: 56, rgb: '255, 208, 108', intensity: 0.28, aspect: 0.85, flicker: 0.04, seed: 11 },
            { x: 512, y: 195, radius: 56, rgb: '255, 208, 108', intensity: 0.28, aspect: 0.85, flicker: 0.04, seed: 21 },
            { x: 187, y: 57, radius: 34, rgb: '255, 212, 112', intensity: 0.24, aspect: 0.9, flicker: 0.03, seed: 31 },
            { x: 453, y: 57, radius: 34, rgb: '255, 212, 112', intensity: 0.24, aspect: 0.9, flicker: 0.03, seed: 32 },
            { x: 556, y: 202, radius: 58, rgb: '255, 214, 120', intensity: 0.28, aspect: 0.72, flicker: 0.03, seed: 41 },
            { x: 524, y: 154, radius: 112, rgb: '56, 232, 255', intensity: 0.22, aspect: 0.78, flicker: 0.03, seed: 51 },
          ],
          speculars: [
            { x: 320, y: 266, width: 76, height: 18, rgb: '255, 224, 152', alpha: 0.12, seed: 61 },
          ],
          framing: 'none',
        }
      : isSunset
        ? {
            ambientRgb: '48, 22, 34',
            ambientAlpha: 0.05,
            edgeVignetteAlpha: 0.07,
            edgeVignetteRgb: '32, 14, 24',
            crevices: [{ y: 244, x0: 0, x1: W, thickness: 2, alpha: 0.22 }],
            shafts: [
              {
                x: 112,
                y: 0,
                width: 84,
                slantX: 114,
                height: 306,
                rgb: '255, 206, 134',
                alpha: 0.12,
                floorLanding: true,
                motes: 7,
                seed: 405.1,
              },
              {
                x: 344,
                y: 0,
                width: 72,
                slantX: 102,
                height: 298,
                rgb: '255, 216, 148',
                alpha: 0.1,
                floorLanding: true,
                motes: 6,
                seed: 405.2,
              },
            ],
            pools: [
              { x: 128, y: 195, radius: 44, rgb: '255, 204, 108', intensity: 0.2, aspect: 0.85, flicker: 0.03, seed: 11 },
              { x: 512, y: 195, radius: 44, rgb: '255, 204, 108', intensity: 0.2, aspect: 0.85, flicker: 0.03, seed: 21 },
              { x: 556, y: 202, radius: 48, rgb: '255, 214, 120', intensity: 0.2, aspect: 0.72, seed: 41 },
              { x: 524, y: 154, radius: 100, rgb: '56, 232, 255', intensity: 0.14, aspect: 0.78, seed: 51 },
            ],
            speculars: [
              { x: 320, y: 274, width: 72, height: 16, rgb: '255, 218, 152', alpha: 0.14, seed: 71 },
            ],
            framing: 'none',
          }
        : {
            ambientAlpha: 0.0,
            edgeVignetteAlpha: 0.0,
            crevices: [{ y: 244, x0: 0, x1: W, thickness: 2, alpha: 0.18 }],
            shafts: [
              {
                x: 118,
                y: 0,
                width: 82,
                slantX: 84,
                height: 298,
                rgb: '255, 244, 200',
                alpha: 0.055,
                floorLanding: true,
                motes: 6,
                seed: 406.1,
              },
              {
                x: 428,
                y: 0,
                width: 72,
                slantX: 78,
                height: 292,
                rgb: '255, 246, 214',
                alpha: 0.05,
                floorLanding: true,
                motes: 5,
                seed: 406.2,
              },
            ],
            pools: [
              { x: 524, y: 152, radius: 98, rgb: '56, 232, 255', intensity: 0.11, aspect: 0.78, seed: 51 },
              { x: 320, y: 234, radius: 56, rgb: '245, 216, 148', intensity: gateHover ? 0.09 : 0.04, aspect: 0.34, seed: 52 },
            ],
            speculars: [
              { x: 320, y: 278, width: 64, height: 12, rgb: '245, 224, 176', alpha: 0.05, seed: 81 },
            ],
            framing: 'none',
          };

  applyPixelcoreSceneLighting(ctx, W, H, animT, zooLighting);
}

const ZOO_TICKET_DAILY_KEY = 'dongdong_daily_easter_zoo_ticket_v1';

const ZOO_CLEARED_TRIVIA: readonly string[] = [
  '售票狐热情挥手：「欢迎光临 404 星海动物园！蓝鲸穹顶馆的彩虹水雾秀每整点上演哦～」',
  '售票狐分享园内冷知识：「小熊猫最爱在下午三点晒太阳打盹，连尾巴都会卷成甜甜圈！」',
  '售票狐眨眼笑道：「据说在星海馆对着蓝鲸哼轻柔旋律，玻璃上会浮现细碎星光波纹呢～」',
];

const ZOO_MYSTERY_TRIVIA: readonly string[] = [
  '售票熊压低声音：「午夜过后请务必细读检票厅《游客守则》，别直视三区鲸鱼馆裂缝……」',
  '售票熊递来一枚旧铜币：「记住，园内只有四个正常展区——若听见深海低鸣，先稳住呼吸。」',
  '售票熊轻敲柜台：「带好这枚晴光纪念币当护身符吧，祝你平安揭开 404 动物园的真相！」',
];

function getZooTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function claimDailyZooTicketSouvenir(): {
  status: 'claimed' | 'already' | 'failed';
  rollback: () => void;
} {
  if (typeof window === 'undefined') return { status: 'failed', rollback: () => {} };
  try {
    const today = getZooTodayKey();
    const prev = window.localStorage.getItem(ZOO_TICKET_DAILY_KEY);
    if (typeof prev === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(prev) && prev >= today) {
      return { status: 'already', rollback: () => {} };
    }
    window.localStorage.setItem(ZOO_TICKET_DAILY_KEY, today);
    return {
      status: 'claimed',
      rollback: () => {
        try {
          if (prev === null) {
            window.localStorage.removeItem(ZOO_TICKET_DAILY_KEY);
          } else {
            window.localStorage.setItem(ZOO_TICKET_DAILY_KEY, prev);
          }
        } catch {
          // ignore storage cleanup errors
        }
      },
    };
  } catch {
    return { status: 'failed', rollback: () => {} };
  }
}

export const PixelZooPlaza: React.FC<PixelZooPlazaProps> = ({
  character,
  pet,
  skyMode,
  spawnFromZone,
  onChangeZone,
  onOpenMap,
}) => {
  const sceneRootRef = useRef<HTMLDivElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageSvgRectRef = useRef<{ left: number; top: number; width: number; height: number }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  });
  const refreshStageRect = useCallback((el?: HTMLCanvasElement | null) => {
    const target = el ?? canvasRef.current;
    if (!target) return stageSvgRectRef.current;
    const r = target.getBoundingClientRect();
    const next = { left: r.left, top: r.top, width: r.width, height: r.height };
    stageSvgRectRef.current = next;
    return next;
  }, []);
  const [hovered, setHovered] = useState<string | null>(null);
  const hoveredRef = useRef<string | null>(null);
  hoveredRef.current = hovered;
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const triviaIdxRef = useRef<number>(0);
  const [zooCleared, setZooCleared] = useState<boolean>(() => isMidnightZooCleared());
  const zooClearedRef = useRef<boolean>(zooCleared);
  zooClearedRef.current = zooCleared;
  const characterRef = useRef<CharacterConfig>(character);
  characterRef.current = character;
  const petRef = useRef<PetConfig>(pet);
  petRef.current = pet;
  const skyModeRef = useRef<SkyMode>(skyMode);
  skyModeRef.current = skyMode;
  const onChangeZoneRef = useRef(onChangeZone);
  onChangeZoneRef.current = onChangeZone;
  const gamepadDirsRef = useRef({ left: false, right: false, up: false, down: false, sprint: false });
  const lastInteractAtRef = useRef(0);
  const [canPan, setCanPan] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });
  const needsCameraSnapRef = useRef(true);
  const wasScrollableRef = useRef(false);
  const lastScrollMetricsRef = useRef({
    scrollW: 0,
    clientW: 0,
    scrollL: 0,
    maxScroll: 0,
    measured: false,
    canPanLeft: false,
    canPanRight: false,
  });

  const hoverPtRef = useRef<{ x: number; y: number } | null>(null);
  const initialSpawn =
    spawnFromZone === 'midnight_zoo'
      ? { playerX: 320, playerY: 274, petX: 292, petY: 278 }
      : { playerX: 118, playerY: 294, petX: 88, petY: 298 };

  const liveRef = useRef({
    playerX: initialSpawn.playerX,
    playerY: initialSpawn.playerY,
    petX: initialSpawn.petX,
    petY: initialSpawn.petY,
    facing: 'right' as 'left' | 'right',
    petFacing: 'right' as 'left' | 'right',
    walking: false,
    petState: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
    pathQueue: [] as WalkPoint[],
    keys: new Set<string>(),
    pendingEnterZoo: false,
  });

  const clearGamepadDirs = useCallback(() => {
    const gp = gamepadDirsRef.current;
    if (gp.left) {
      gp.left = false;
      liveRef.current.keys.delete('gp_left');
    }
    if (gp.right) {
      gp.right = false;
      liveRef.current.keys.delete('gp_right');
    }
    if (gp.up) {
      gp.up = false;
      liveRef.current.keys.delete('gp_up');
    }
    if (gp.down) {
      gp.down = false;
      liveRef.current.keys.delete('gp_down');
    }
    if (gp.sprint) {
      gp.sprint = false;
      liveRef.current.keys.delete('gp_sprint');
    }
  }, []);

  const measureScrollMetrics = useCallback((scrollEl?: HTMLDivElement | null) => {
    const el = scrollEl ?? stageScrollRef.current;
    const m = lastScrollMetricsRef.current;
    if (!el) {
      m.scrollW = 0;
      m.clientW = 0;
      m.scrollL = 0;
      m.maxScroll = 0;
      m.measured = false;
      return m;
    }
    m.scrollW = el.scrollWidth;
    m.clientW = el.clientWidth;
    m.scrollL = el.scrollLeft;
    m.maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    m.measured = m.scrollW > 0 && m.clientW > 0;
    return m;
  }, []);

  const syncStagePan = useCallback(() => {
    const m = lastScrollMetricsRef.current;
    if (m.scrollW <= m.clientW + 2) {
      if (m.canPanLeft || m.canPanRight) {
        m.canPanLeft = false;
        m.canPanRight = false;
        setCanPan({ left: false, right: false });
      }
      return;
    }
    const nextLeft = m.scrollL > 12;
    const nextRight = m.scrollL < m.maxScroll - 12;
    if (nextLeft !== m.canPanLeft || nextRight !== m.canPanRight) {
      m.canPanLeft = nextLeft;
      m.canPanRight = nextRight;
      setCanPan({ left: nextLeft, right: nextRight });
    }
  }, []);

  const centerCameraOnPlayer = useCallback(() => {
    const el = stageScrollRef.current;
    if (!el) return;
    const m = measureScrollMetrics(el);
    if (m.scrollW > m.clientW + 2) {
      const targetLeft = Math.round(
        (liveRef.current.playerX / W) * m.scrollW - m.clientW / 2
      );
      const clamped = Math.max(0, Math.min(m.maxScroll, targetLeft));
      try {
        el.scrollTo({ left: clamped, behavior: 'instant' as ScrollBehavior });
      } catch {
        el.scrollLeft = clamped;
      }
      m.scrollL = clamped;
      wasScrollableRef.current = true;
    }
    refreshStageRect();
    syncStagePan();
  }, [measureScrollMetrics, refreshStageRect, syncStagePan]);

  const syncStagePanRef = useRef(syncStagePan);
  syncStagePanRef.current = syncStagePan;
  const centerCameraOnPlayerRef = useRef(centerCameraOnPlayer);
  centerCameraOnPlayerRef.current = centerCameraOnPlayer;

  const panBy = useCallback((dir: -1 | 1) => {
    const el = stageScrollRef.current;
    if (!el) return;
    const m = lastScrollMetricsRef.current;
    if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
      measureScrollMetrics(el);
    }
    if (m.scrollW <= m.clientW) return;
    needsCameraSnapRef.current = false;
    const step = Math.max(160, Math.round(m.clientW * 0.65));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  }, [measureScrollMetrics]);

  // Center panoramic stage horizontally on the player on portrait viewports + keep rect & pan chevrons synced (zero 60Hz DOM layout thrashing)
  useEffect(() => {
    const canvasEl = canvasRef.current;
    const scrollEl = stageScrollRef.current;
    needsCameraSnapRef.current = true;
    const trySnap = (allowClear: boolean) => {
      if (!needsCameraSnapRef.current) return;
      const el = stageScrollRef.current;
      const m = measureScrollMetrics(el);
      if (el && m.scrollW > m.clientW + 2) {
        centerCameraOnPlayer();
        if (allowClear) {
          needsCameraSnapRef.current = false;
        }
      } else {
        refreshStageRect(canvasEl);
        syncStagePan();
      }
    };
    const onResizeOrObserve = () => {
      const m = measureScrollMetrics(scrollEl);
      const isScrollable = m.scrollW > m.clientW + 2;
      const becameScrollable = isScrollable && !wasScrollableRef.current;
      wasScrollableRef.current = isScrollable;
      if (isScrollable && (needsCameraSnapRef.current || becameScrollable)) {
        centerCameraOnPlayer();
        needsCameraSnapRef.current = false;
        return;
      }
      refreshStageRect(canvasEl);
      syncStagePan();
    };
    const onStageScroll = () => {
      if (!scrollEl) return;
      const m = lastScrollMetricsRef.current;
      const prevScrollL = m.scrollL;
      if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
        measureScrollMetrics(scrollEl);
        refreshStageRect(canvasEl);
      } else {
        const nextScrollL = scrollEl.scrollLeft;
        m.scrollL = nextScrollL;
        if (Math.abs(nextScrollL - prevScrollL) > 1.5) {
          refreshStageRect(canvasEl);
        } else if (stageSvgRectRef.current.width > 0) {
          stageSvgRectRef.current.left -= nextScrollL - prevScrollL;
        }
      }
      syncStagePan();
    };
    const cancelPendingSnap = () => {
      const m = lastScrollMetricsRef.current;
      if (scrollEl && (!m.measured || m.scrollW <= 0 || m.clientW <= 0)) {
        measureScrollMetrics(scrollEl);
      }
      if (m.scrollW > m.clientW + 2) {
        needsCameraSnapRef.current = false;
      }
    };
    trySnap(false);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        trySnap(true);
      });
    });
    const fallbackTimer = window.setTimeout(() => {
      trySnap(true);
    }, 120);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onResizeOrObserve);
      if (scrollEl) {
        ro.observe(scrollEl);
        if (scrollEl.firstElementChild) {
          ro.observe(scrollEl.firstElementChild);
        }
      }
      if (canvasEl) ro.observe(canvasEl);
    }
    window.addEventListener('resize', onResizeOrObserve, { passive: true });
    scrollEl?.addEventListener('scroll', onStageScroll, { passive: true });
    scrollEl?.addEventListener('pointerdown', cancelPendingSnap, { passive: true });
    scrollEl?.addEventListener('touchstart', cancelPendingSnap, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onResizeOrObserve);
      scrollEl?.removeEventListener('scroll', onStageScroll);
      scrollEl?.removeEventListener('pointerdown', cancelPendingSnap);
      scrollEl?.removeEventListener('touchstart', cancelPendingSnap);
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(fallbackTimer);
    };
  }, [centerCameraOnPlayer, measureScrollMetrics, refreshStageRect, syncStagePan]);

  useEffect(() => {
    const syncZooCleared = () => {
      setZooCleared(isMidnightZooCleared());
      setCoins(getTownHoneyCoins());
    };
    const onVisibility = () => {
      if (!document.hidden) syncZooCleared();
    };
    const onSlotChanged = () => {
      syncZooCleared();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      liveRef.current.pathQueue = [];
      liveRef.current.pendingEnterZoo = false;
      liveRef.current.keys.clear();
      clearGamepadDirs();
      triviaIdxRef.current = 0;
      hoverPtRef.current = null;
      setHovered(null);
      setToast(null);
    };
    syncZooCleared();
    window.addEventListener('dongdong:midnight-zoo-changed', syncZooCleared);
    window.addEventListener('dongdong:coins-changed', syncZooCleared);
    window.addEventListener('furrytown:save-slot-changed', onSlotChanged);
    window.addEventListener('storage', syncZooCleared);
    window.addEventListener('focus', syncZooCleared);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(() => {
      if (document.hidden || document.documentElement.dataset.titleScreenOpen === 'true') return;
      syncZooCleared();
    }, 2000);
    return () => {
      window.removeEventListener('dongdong:midnight-zoo-changed', syncZooCleared);
      window.removeEventListener('dongdong:coins-changed', syncZooCleared);
      window.removeEventListener('furrytown:save-slot-changed', onSlotChanged);
      window.removeEventListener('storage', syncZooCleared);
      window.removeEventListener('focus', syncZooCleared);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  const showNotice = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
      toastTimerRef.current = null;
    }, 3800);
  };

  const handleEnterZooGate = () => {
    const gateQuest = matchActiveMainStoryNpc('zoo_plaza', 'gate');
    if (gateQuest && gateQuest.gateSatisfied) {
      soundEngine.playPageTurn();
      openMainStoryNode(gateQuest.node.id, { xPct: 50, yPct: 68 });
      return;
    }
    soundEngine.playDoorOpen();
    onChangeZoneRef.current('midnight_zoo');
  };

  const interactTicketBooth = () => {
    const pool = zooClearedRef.current ? ZOO_CLEARED_TRIVIA : ZOO_MYSTERY_TRIVIA;
    const line = pool[triviaIdxRef.current % pool.length]!;
    triviaIdxRef.current += 1;
    const dailyClaim = claimDailyZooTicketSouvenir();
    if (dailyClaim.status === 'claimed') {
      const credit = tryAddTownHoneyCoins(8, { skipArcadeMultiplier: true });
      if (!credit.ok) {
        dailyClaim.rollback();
        setCoins(credit.coins);
        soundEngine.playHurt();
        showNotice('本地存储空间不足，今日游客纪念币 +8 蜜罐币未能写入存档，请清理浏览器存储后重试。');
        return;
      }
      soundEngine.playBellChime();
      setCoins(credit.coins);
      showNotice(`✦ ${line}（领取今日游客纪念币 +8 蜜罐币！）`);
    } else if (dailyClaim.status === 'failed') {
      soundEngine.playHurt();
      showNotice('本地存储空间不足，无法记录今日游客纪念币领取状态，请清理浏览器存储后重试。');
    } else {
      soundEngine.playClick();
      showNotice(`✦ ${line}`);
    }
  };

  const interactNoticePlaque = () => {
    const noticeQuest = matchActiveMainStoryNpc('zoo_plaza', 'notice');
    if (noticeQuest && noticeQuest.gateSatisfied) {
      soundEngine.playPageTurn();
      openMainStoryNode(noticeQuest.node.id, { xPct: 24, yPct: 68 });
      return;
    }
    soundEngine.playClick();
    showNotice(
      zooClearedRef.current
        ? '园区导览牌：「404 星海动物园已全面恢复正常开放！所有展区与晴空蓝鲸穹顶馆欢迎镇民随时参观！」'
        : '告示残页：「本园仅设四个正常展区，若您在玻璃后看见巨大蓝鲸，请立刻低头离开。」'
    );
  };

  const interactNearestRef = useRef<() => boolean>(() => false);
  interactNearestRef.current = () => {
    const now = performance.now();
    if (now - lastInteractAtRef.current < 120) return false;
    const s = liveRef.current;
    if (tryInteractZoneStoryOrLore('zoo_plaza', s.playerX, s.playerY, 2.0)) {
      lastInteractAtRef.current = now;
      return true;
    }
    const candidates: Array<{ dist: number; run: () => void }> = [];
    const gateDist = Math.hypot(s.playerX - 320, s.playerY - 266);
    if (gateDist < 105) {
      candidates.push({ dist: gateDist, run: handleEnterZooGate });
    }
    const boothDist = Math.hypot(s.playerX - 556, s.playerY - 268);
    if (boothDist < 95) {
      candidates.push({ dist: boothDist, run: interactTicketBooth });
    }
    const noticeDist = Math.hypot(s.playerX - 148, s.playerY - 266);
    if (noticeDist < 95) {
      candidates.push({ dist: noticeDist, run: interactNoticePlaque });
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => a.dist - b.dist);
      lastInteractAtRef.current = now;
      candidates[0]!.run();
      return true;
    }
    return false;
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        hasVisibleDialog()
      ) {
        liveRef.current.keys.clear();
        clearGamepadDirs();
        return;
      }
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        liveRef.current.keys.add(e.code);
        return;
      }
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        blurFocusedSceneButton(sceneRootRef.current);
        liveRef.current.keys.add(k);
        liveRef.current.pathQueue = [];
        liveRef.current.pendingEnterZoo = false;
      } else if (!e.repeat && (k === 'e' || k === 'enter' || k === ' ' || e.code === 'Space')) {
        const focusedInteractive = Boolean(targetEl?.closest('button, a, [role="button"]'));
        if ((k === 'enter' || k === ' ' || e.code === 'Space') && focusedInteractive) return;
        if (interactNearestRef.current()) {
          e.preventDefault();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        liveRef.current.keys.delete(e.code);
      }
      liveRef.current.keys.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      liveRef.current.keys.clear();
      clearGamepadDirs();
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        liveRef.current.keys.clear();
        clearGamepadDirs();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      liveRef.current.keys.clear();
      clearGamepadDirs();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [clearGamepadDirs]);

  // Native Gamepad walk, sprint, interact (A) & cancel autopilot (B)
  useEffect(() => {
    const onBlur = () => clearGamepadDirs();
    const onVisibilityChange = () => {
      if (document.hidden) clearGamepadDirs();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const unsubscribe = subscribeGamepadFrame((snap) => {
      if (!snap.connected) {
        clearGamepadDirs();
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable)
      ) {
        clearGamepadDirs();
        return;
      }

      if (
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        hasCachedVisibleDialog({ includePxModal: true }) ||
        getActiveStoryCutscene().active
      ) {
        clearGamepadDirs();
        return;
      }

      if (snap.justPressed.cancel && liveRef.current.pathQueue.length > 0) {
        liveRef.current.pathQueue = [];
        liveRef.current.pendingEnterZoo = false;
        return;
      }

      if (snap.justPressed.confirm) {
        interactNearestRef.current();
      }

      const gp = gamepadDirsRef.current;
      const syncDir = (dir: 'left' | 'right' | 'up' | 'down', key: string, active: boolean) => {
        if (active && !gp[dir]) {
          gp[dir] = true;
          liveRef.current.pathQueue = [];
          liveRef.current.pendingEnterZoo = false;
          liveRef.current.keys.add(key);
        } else if (!active && gp[dir]) {
          gp[dir] = false;
          liveRef.current.keys.delete(key);
        }
      };

      syncDir('left', 'gp_left', snap.moveX < -0.25);
      syncDir('right', 'gp_right', snap.moveX > 0.25);
      syncDir('up', 'gp_up', snap.moveY < -0.35);
      syncDir('down', 'gp_down', snap.moveY > 0.35);

      const sprintActive = Boolean(snap.held.rt || snap.held.rb || snap.held.lt);
      if (sprintActive && !gp.sprint) {
        gp.sprint = true;
        liveRef.current.keys.add('gp_sprint');
      } else if (!sprintActive && gp.sprint) {
        gp.sprint = false;
        liveRef.current.keys.delete('gp_sprint');
      }
    }, { claimDirectInput: true });

    return () => {
      unsubscribe();
      clearGamepadDirs();
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;
    let inTick = false;
    let mounted = true;
    let last = performance.now();
    const petFollowMem = createCompanionFollowMemory(-1);
    const petActor: CompanionPetActor = {
      x: liveRef.current.petX,
      y: liveRef.current.petY,
      facing: liveRef.current.petFacing,
      state: liveRef.current.petState,
    };
    const isLoopPaused = () =>
      document.hidden ||
      document.documentElement.dataset.titleScreenOpen === 'true' ||
      hasCachedVisibleDialog({
        excludeSelector: '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]',
      });
    const tick = (now: number) => {
      rafId = 0;
      if (!mounted || isLoopPaused()) return;
      inTick = true;
      try {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const s = liveRef.current;

      // 1. 2D WASD / Arrow or A* Click-to-Walk player movement with collision sliding
      const activeCutscene = getActiveStoryCutscene();
      const overlayLocked =
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        hasCachedVisibleDialog({ includePxModal: true });
      if (overlayLocked || activeCutscene.active) {
        if (s.keys.size > 0) {
          s.keys.clear();
        }
        clearGamepadDirs();
        s.pathQueue = [];
        s.pendingEnterZoo = false;
        s.walking = false;
      }
      let vx = 0;
      let vy = 0;
      if (activeCutscene.active) {
        s.pathQueue = [];
        s.pendingEnterZoo = false;
        s.walking = false;
        if (activeCutscene.zone === 'zoo_plaza' && Math.abs(activeCutscene.triggerX - s.playerX) > 3) {
          s.facing = activeCutscene.triggerX >= s.playerX ? 'right' : 'left';
        }
      } else if (!overlayLocked) {
        if (s.keys.has('a') || s.keys.has('arrowleft') || s.keys.has('gp_left')) vx -= 1;
        if (s.keys.has('d') || s.keys.has('arrowright') || s.keys.has('gp_right')) vx += 1;
        if (s.keys.has('w') || s.keys.has('arrowup') || s.keys.has('gp_up')) vy -= 1;
        if (s.keys.has('s') || s.keys.has('arrowdown') || s.keys.has('gp_down')) vy += 1;
      }

      if (!activeCutscene.active && !overlayLocked && (vx !== 0 || vy !== 0)) {
        const len = Math.hypot(vx, vy) || 1;
        const sprintMult =
          s.keys.has('ShiftLeft') || s.keys.has('ShiftRight') || s.keys.has('gp_sprint') ? 1.45 : 1;
        const speed = 128 * sprintMult * dt;
        const moved = moveWithCollision(
          s.playerX,
          s.playerY,
          (vx / len) * speed,
          (vy / len) * speed,
          ZOO_PLAZA_COLLISION
        );
        s.playerX = moved.x;
        s.playerY = moved.y;
        s.walking = moved.moved;
        if (vx < 0) s.facing = 'left';
        if (vx > 0) s.facing = 'right';
      } else if (!activeCutscene.active && !overlayLocked && s.pathQueue.length > 0) {
        const wp = s.pathQueue[0]!;
        const dx = wp.x - s.playerX;
        const dy = wp.y - s.playerY;
        const dist = Math.hypot(dx, dy);
        if (dist < 4) {
          s.playerX = wp.x;
          s.playerY = wp.y;
          s.pathQueue.shift();
          s.walking = s.pathQueue.length > 0;
          if (s.pathQueue.length === 0 && s.pendingEnterZoo) {
            s.pendingEnterZoo = false;
            handleEnterZooGate();
          }
        } else {
          const speed = Math.min(dist, 134 * dt);
          const moved = moveWithCollision(
            s.playerX,
            s.playerY,
            (dx / dist) * speed,
            (dy / dist) * speed,
            ZOO_PLAZA_COLLISION
          );
          s.playerX = moved.x;
          s.playerY = moved.y;
          s.walking = moved.moved;
          if (dx < -0.5) s.facing = 'left';
          if (dx > 0.5) s.facing = 'right';
          if (!moved.moved) {
            const finalGoal = s.pathQueue[s.pathQueue.length - 1];
            const reroute = finalGoal
              ? computeWalkPath(s.playerX, s.playerY, finalGoal.x, finalGoal.y, ZOO_PLAZA_COLLISION, 8)
              : [];
            if (reroute.length > 0 && Math.hypot(reroute[0]!.x - wp.x, reroute[0]!.y - wp.y) > 2) {
              s.pathQueue = reroute;
            } else {
              s.pathQueue.shift();
              if (s.pathQueue.length === 0 && s.pendingEnterZoo) {
                s.pendingEnterZoo = false;
                if (Math.hypot(s.playerX - 320, s.playerY - 266) < 110) {
                  handleEnterZooGate();
                }
              }
            }
          }
        }
      } else {
        s.walking = false;
      }

      const stageEl = stageScrollRef.current;
      const m = lastScrollMetricsRef.current;
      if (stageEl && (!m.measured || m.scrollW <= 0 || m.clientW <= 0)) {
        const sw = stageEl.scrollWidth;
        const cw = stageEl.clientWidth;
        if (sw > 0 && cw > 0) {
          m.scrollW = sw;
          m.clientW = cw;
          m.scrollL = stageEl.scrollLeft;
          m.maxScroll = Math.max(0, sw - cw);
          m.measured = true;
          const isScrollable = sw > cw + 2;
          const becameScrollable = isScrollable && !wasScrollableRef.current;
          wasScrollableRef.current = isScrollable;
          if (isScrollable && (needsCameraSnapRef.current || becameScrollable)) {
            centerCameraOnPlayerRef.current();
            needsCameraSnapRef.current = false;
          } else {
            syncStagePanRef.current();
          }
        }
      }

      if (s.walking) {
        if (stageEl && m.scrollW > m.clientW + 2) {
          needsCameraSnapRef.current = false;
          const targetLeft = Math.max(
            0,
            Math.min(m.maxScroll, (s.playerX / W) * m.scrollW - m.clientW / 2)
          );
          const diff = targetLeft - m.scrollL;
          if (Math.abs(diff) > 0.5) {
            const alpha = Math.min(1, 1 - Math.exp(-9 * dt));
            const prevScrollL = m.scrollL;
            const nextScrollL = Math.max(0, Math.min(m.maxScroll, prevScrollL + diff * alpha));
            stageEl.scrollLeft = nextScrollL;
            m.scrollL = nextScrollL;
            if (stageSvgRectRef.current.width > 0) {
              stageSvgRectRef.current.left -= nextScrollL - prevScrollL;
            }
            syncStagePanRef.current();
          }
        }
      } else if (stageEl && m.scrollW > m.clientW + 2 && needsCameraSnapRef.current) {
        centerCameraOnPlayerRef.current();
        needsCameraSnapRef.current = false;
      }

      // 2. Smooth 2D collision-safe companion pet follow (Schmitt-trigger hysteresis + speed matching + throttled A*)
      petActor.x = s.petX;
      petActor.y = s.petY;
      petActor.facing = s.petFacing;
      petActor.state = s.petState;
      stepCompanionPetFollow(
        petActor,
        { x: s.playerX, y: s.playerY, facing: s.facing, moving: s.walking, speed: 92 },
        ZOO_PLAZA_COLLISION,
        petFollowMem,
        {
          offsetX: 28,
          offsetY: 5,
          maxSpeed: 108,
          dtSec: dt,
          nowMs: now,
          idleState: 'idle',
          usePathfinding: true,
          gridStep: 10,
        }
      );
      s.petX = petActor.x;
      s.petY = petActor.y;
      s.petFacing = petActor.facing;
      s.petState = petActor.state === 'walking' ? 'walking' : 'idle';

      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          try {
            ctx.setTransform(2, 0, 0, 2, 0, 0);
            ctx.imageSmoothingEnabled = false;
            const stageExtras = activeCutscene.active
              ? buildCutsceneStageEntities({
                  colMap: ZOO_PLAZA_COLLISION,
                  playerX: s.playerX,
                  playerY: s.playerY,
                  playerSpecies: characterRef.current.species,
                  existingActors: [],
                  timeMs: now,
                  currentZone: 'zoo_plaza',
                })
              : EMPTY_CUTSCENE_STAGE_ENTITIES;
            drawMonumentalZooPlaza(
              ctx,
              now / 1000,
              skyModeRef.current,
              s.playerX,
              s.playerY,
              s.facing,
              s.walking,
              s.petX,
              s.petY,
              s.petFacing,
              s.petState,
              characterRef.current,
              petRef.current,
              hoveredRef.current,
              zooClearedRef.current,
              stageExtras
            );
            drawZoneStoryAndLoreOverlays(ctx, 'zoo_plaza', now / 1000, hoverPtRef.current);
          } finally {
            ctx.restore();
          }
        }
      }
      } finally {
        inTick = false;
      }
      if (mounted && !isLoopPaused() && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };
    const syncLoopPauseState = () => {
      if (!mounted) return;
      if (isLoopPaused()) {
        const s = liveRef.current;
        if (s.keys.size > 0) s.keys.clear();
        clearGamepadDirs();
        if (s.pathQueue.length > 0) s.pathQueue = [];
        s.pendingEnterZoo = false;
        s.walking = false;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!inTick && !rafId) {
        last = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', syncLoopPauseState);
    window.addEventListener('furrytown:title-screen-changed', syncLoopPauseState);
    const unsubVisibleDialogs = subscribeVisibleDialogs(syncLoopPauseState);
    if (!isLoopPaused()) {
      rafId = requestAnimationFrame(tick);
    }
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', syncLoopPauseState);
      window.removeEventListener('furrytown:title-screen-changed', syncLoopPauseState);
      unsubVisibleDialogs();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      disposeFoliageCache();
      disposePixelcoreLightingResources();
    };
  }, []);

  const hasExternalModalOpen = () => hasVisibleDialog();

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (
      document.documentElement.dataset.titleScreenOpen === 'true' ||
      hasExternalModalOpen() ||
      getActiveStoryCutscene().active
    ) {
      return;
    }
    blurFocusedSceneButton(sceneRootRef.current);
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const s = liveRef.current;

    if (tryInteractZoneStoryOrLore('zoo_plaza', x, y)) {
      return;
    }

    // Grand 404 Zoo Archway Gate (HD archway x=196..444, y=40..274)
    if (x >= 196 && x <= 444 && y >= 40 && y <= 274) {
      const gateQuest = matchActiveMainStoryNpc('zoo_plaza', 'gate');
      if (gateQuest && gateQuest.gateSatisfied) {
        soundEngine.playPageTurn();
        openMainStoryNode(gateQuest.node.id, { xPct: 50, yPct: 68 });
        return;
      }
      if (Math.hypot(s.playerX - 320, s.playerY - 266) <= 95) {
        soundEngine.playDoorOpen();
        onChangeZone('midnight_zoo');
      } else {
        const path = computeWalkPath(s.playerX, s.playerY, 320, 260, ZOO_PLAZA_COLLISION, 8);
        s.pathQueue = path.length > 0 ? path : [{ x: 320, y: 260 }];
        s.pendingEnterZoo = true;
        soundEngine.playClick();
      }
      return;
    }
    // Right-Side HD Ticket Booth (x=504..616, y=132..276) — Mascot Trivia + Daily +8 蜜罐币 Souvenir Coin!
    if (x >= 504 && x <= 616 && y >= 132 && y <= 276) {
      interactTicketBooth();
      return;
    }
    // Left Stone Pillar Plaque / Park Notice (x=106..190, y=132..270)
    if (x >= 106 && x <= 190 && y >= 132 && y <= 270) {
      interactNoticePlaque();
      return;
    }
    // Walk anywhere on 2D collision-aware plaza
    const tx = Math.max(26, Math.min(614, x));
    const ty = Math.max(248, Math.min(344, y));
    const path = computeWalkPath(s.playerX, s.playerY, tx, ty, ZOO_PLAZA_COLLISION, 8);
    if (path.length > 0) {
      s.pathQueue = path;
    }
    s.pendingEnterZoo = false;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    let rect = stageSvgRectRef.current;
    if (rect.width <= 0 || rect.height <= 0) {
      rect = refreshStageRect(e.currentTarget);
      if (rect.width <= 0 || rect.height <= 0) return;
    }
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    hoverPtRef.current = { x, y };
    if (x >= 196 && x <= 444 && y >= 40 && y <= 274) setHovered('zooGate');
    else if (x >= 504 && x <= 616 && y >= 132 && y <= 276) setHovered('ticketBooth');
    else if (x >= 106 && x <= 190 && y >= 132 && y <= 270) setHovered('notice');
    else setHovered(null);
  };

  return (
    <div
      ref={sceneRootRef}
      data-px-theme="zoo"
      className="px-theme-zoo game-no-select relative h-full w-full overflow-hidden bg-[#060914] text-[var(--px-fg)] select-none"
    >
      {/* Full-Bleed Responsive 16:9 Stage (edge-to-edge on desktop/landscape, pannable on portrait) */}
      <div
        ref={stageScrollRef}
        className="world-stage-scroll no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="world-stage-fullbleed relative aspect-video h-full w-[calc(100dvh*16/9)] shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]">
          <canvas
            ref={canvasRef}
            data-webgl2-scene={zooCleared ? 'vivid_outdoor' : 'horror_mystery'}
            width={W * 2}
            height={H * 2}
            onClick={handleCanvasClick}
            onContextMenu={(e) => e.preventDefault()}
            onMouseEnter={(e) => refreshStageRect(e.currentTarget)}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => {
              hoverPtRef.current = null;
              setHovered(null);
            }}
            className={`pixel-art block h-full w-full ${hovered ? 'cursor-pointer' : 'cursor-default'}`}
            style={{ imageRendering: 'pixelated' }}
          />
        </div>
      </div>

      {/* Portrait-Mobile Edge Pan Chevrons */}
      {canPan.left && (
        <button
          type="button"
          onClick={(e) => {
            blurOnMouseClick(e);
            soundEngine.playClick();
            panBy(-1);
          }}
          aria-label="向左滑动查看场景"
          className="px-btn fixed top-1/2 left-[max(0.35rem,var(--safe-left))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
        >
          ‹
        </button>
      )}
      {canPan.right && (
        <button
          type="button"
          onClick={(e) => {
            blurOnMouseClick(e);
            soundEngine.playClick();
            panBy(1);
          }}
          aria-label="向右滑动查看场景"
          className="px-btn fixed top-1/2 right-[max(0.35rem,var(--safe-right))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
        >
          ›
        </button>
      )}

      {/* Floating Crisp Pixel-Bevel Top HUD Bar */}
      <div className="pointer-events-none fixed top-[max(0.5rem,var(--safe-top))] right-[max(0.5rem,var(--safe-right))] left-[max(0.5rem,var(--safe-left))] z-30 flex items-center justify-between gap-1 sm:gap-1.5 md:top-[max(0.75rem,var(--safe-top))] md:right-[max(0.75rem,var(--safe-right))] md:left-[max(0.75rem,var(--safe-left))] [@media(max-height:460px)]:top-[max(0.375rem,var(--safe-top))]">
        <div className="px-hud-bar pointer-events-auto flex min-w-0 items-center gap-1.5 overflow-hidden max-sm:gap-1 max-sm:px-1.5">
          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              soundEngine.playDoorOpen();
              onChangeZone('market');
            }}
            title="返回夜市广场"
            className="px-btn shrink-0 max-sm:gap-1 max-sm:px-1.5"
          >
            <PixelUiIcon name="door" size={14} />
            <span>← 夜市</span>
          </button>
          <span className="px-plate inline-flex min-w-0 items-center gap-1 overflow-hidden max-sm:px-1.5">
            <PixelUiIcon name={zooCleared ? 'sparkle' : 'paw'} size={13} />
            <span className="min-w-0 truncate">{zooCleared ? '404星海园' : '404动物园'}</span>
          </span>
        </div>

        <div className="px-hud-bar pointer-events-auto flex shrink-0 items-center gap-1.5 max-sm:gap-1 max-sm:px-1.5">
          <span className="px-plate inline-flex shrink-0 items-center gap-1 tabular-nums max-sm:px-1.5" title="蜜罐币">
            <PixelUiIcon name="honey" size={12} />
            <span className="tabular-nums">{coins}</span>
          </span>
          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              soundEngine.playClick();
              onOpenMap();
            }}
            title="世界地图"
            className="px-btn shrink-0 max-sm:gap-1 max-sm:px-1.5"
          >
            <PixelUiIcon name="map" size={14} />
            <span>地图</span>
          </button>
        </div>
      </div>

      {/* Floating Notice Toast */}
      {toast && (
        <div className="pointer-events-none fixed bottom-[max(4.5rem,calc(var(--safe-bottom)+3.75rem))] left-1/2 z-30 w-[min(92%,520px)] -translate-x-1/2 max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(6.75rem+var(--safe-bottom))] [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)]">
          <div className="px-hud-bar w-full justify-center px-3.5 py-1.5 text-center text-xs font-bold text-[var(--px-fg)]">
            {toast}
          </div>
        </div>
      )}

      {/* Floating Bottom Quick-Action Pill */}
      <div className="pointer-events-none fixed bottom-[max(0.85rem,var(--safe-bottom))] left-1/2 z-30 flex max-w-[94%] -translate-x-1/2 items-center justify-center max-md:bottom-[calc(4rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)]">
        <div className="px-hud-bar pointer-events-auto flex min-w-0 max-w-full items-center gap-2 px-3 py-1.5 text-xs">
          <span className="min-w-0 flex-1 truncate text-[var(--px-muted)]">
            {zooCleared
              ? '点击「404 星海动物园」拱门或按 [E] 重游园区'
              : '点击「404 午夜动物园」铁艺大门或按 [E] 进入副本'}
          </span>
          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              handleEnterZooGate();
            }}
            className="px-btn px-btn-accent shrink-0 px-3 py-1"
          >
            <PixelUiIcon name={zooCleared ? 'sparkle' : 'door'} size={14} />
            <span>{zooCleared ? '游览星海园' : '踏入动物园'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
