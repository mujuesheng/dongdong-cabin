// ============================================================================
// High-Density Furry Pixel Stage Drama Renderer (Koi-Fish-Density)
// 640×360 logical resolution rendered at 2× native 1280×720
// Strictly zero canvas blur filters and zero strokeRect — crisp #120b1e
// outlines & layered translucent pixel glows only.
// ============================================================================

import type {
  StoryActorSpecies,
  StoryBookId,
  StoryDeathGagAnim,
  StoryEmoteId,
  StoryRenderActor,
  StoryStageTheme,
  StoryWalkObjective,
} from './storyTheaterTypes';
import {
  beginCinematicCameraTransform,
  endCinematicCameraTransform,
  type CinematicCameraState,
} from './cinematicCamera';
import {
  renderHorrorAtmosphereOverlay,
  renderHorrorSceneDetails,
  type HorrorSceneGrimeConfig,
} from './horrorTheaterEngine';
import {
  disposeStoryActorSpriteCache,
  drawKoiActorBody,
  drawKoiActorOverlay,
} from './storyTheaterActors';
import { drawStageAtmosphereLayer, getStageDepthProps } from './storyTheaterStageProps';
import { drawGaokaoOrZhenjiaDeathGag } from './storyDeathGagsA';
import { drawMoshiDeathGag } from './storyDeathGagsB';
import {
  applyPixelcoreSceneLighting,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';
import {
  drawHdInstanceBackdrop,
  isHdSceneReady,
  READY_HD_SCENES,
  type HdSceneId,
} from './hdSceneBackdrop';

const STORY_HD_SCENE_IDS: Record<StoryStageTheme, HdSceneId> = {
  bedroom_night: 'inst_story_bedroom_night',
  school_gate: 'inst_story_school_gate',
  exam_hall: 'inst_story_exam_hall',
  computer_midnight: 'inst_story_computer_midnight',
  rainy_street: 'inst_story_rainy_street',
  backstage_mirror: 'inst_story_backstage_mirror',
  banquet_hall: 'inst_story_banquet_hall',
  airport_dawn: 'inst_story_airport_dawn',
  mansion_living: 'inst_story_mansion_living',
  attic_guestroom: 'inst_story_attic_guestroom',
  boardroom_glass: 'inst_story_boardroom_glass',
  crystal_ballroom: 'inst_story_crystal_ballroom',
  supermarket_rush: 'inst_story_supermarket_rush',
  homestead_yard: 'inst_story_homestead_yard',
  fortress_rooftop: 'inst_story_fortress_rooftop',
  winter_watch: 'inst_story_winter_watch',
  spring_dawn: 'inst_story_spring_dawn',
};

export type { StoryRenderActor };

export const STAGE_W = 640;
export const STAGE_H = 360;

export interface StoryWalkBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Pixel-verified unobstructed floor walkbands for all 17 1280×720 HD Story Theater stages
 * (in 640×360 logical coordinates). Guarantees zero characters ever walk onto walls, beds,
 * desks, sofas, banquet tables, or supermarket shelves!
 */
export const HD_STORY_WALK_BOUNDS: Record<StoryStageTheme, StoryWalkBounds> = {
  bedroom_night: { minX: 68, maxX: 560, minY: 306, maxY: 348 },
  school_gate: { minX: 64, maxX: 572, minY: 310, maxY: 348 },
  exam_hall: { minX: 64, maxX: 576, minY: 274, maxY: 348 },
  computer_midnight: { minX: 72, maxX: 568, minY: 294, maxY: 348 },
  rainy_street: { minX: 64, maxX: 576, minY: 294, maxY: 326 },
  backstage_mirror: { minX: 68, maxX: 552, minY: 288, maxY: 344 },
  banquet_hall: { minX: 68, maxX: 572, minY: 296, maxY: 348 },
  airport_dawn: { minX: 64, maxX: 576, minY: 298, maxY: 348 },
  mansion_living: { minX: 68, maxX: 572, minY: 300, maxY: 348 },
  attic_guestroom: { minX: 72, maxX: 568, minY: 304, maxY: 348 },
  boardroom_glass: { minX: 68, maxX: 572, minY: 284, maxY: 348 },
  crystal_ballroom: { minX: 68, maxX: 572, minY: 294, maxY: 348 },
  supermarket_rush: { minX: 112, maxX: 576, minY: 318, maxY: 350 },
  homestead_yard: { minX: 68, maxX: 572, minY: 308, maxY: 334 },
  fortress_rooftop: { minX: 68, maxX: 572, minY: 294, maxY: 334 },
  winter_watch: { minX: 68, maxX: 572, minY: 288, maxY: 312 },
  spring_dawn: { minX: 68, maxX: 572, minY: 288, maxY: 344 },
};

export function getStoryEffectiveWalkBounds(
  stage: StoryStageTheme,
  fallback: StoryWalkBounds
): StoryWalkBounds {
  // Check synchronous READY_HD_SCENES registry (not async image-load state) so initial actor spawns
  // never race the first-visit .webp download and always land squarely on the calibrated HD floor!
  return READY_HD_SCENES.has(STORY_HD_SCENE_IDS[stage]) ? HD_STORY_WALK_BOUNDS[stage] : fallback;
}

const OUTLINE = '#120b1e';

export interface StoryStageRenderState {
  stage: StoryStageTheme;
  bookId?: StoryBookId;
  bgmMood?: 'cozy' | 'tense' | 'dramatic' | 'triumph' | 'danger' | 'horror';
  time: number;
  actors: StoryRenderActor[];
  walkObjective?: StoryWalkObjective | null;
  walkTargetPos?: { x: number; y: number } | null;
  walkObjectiveNear?: boolean;
  /** Default false: hide neon walk/prop hint rings unless toggled on via 提示框 */
  showHints?: boolean;
  screenDisplayText?: string;
  activeFx?: 'none' | 'shake' | 'spotlight' | 'pact_glitch' | 'projector_reveal' | 'confetti';
  fxTimer?: number;
  projectorRevealed?: boolean;
  /** Shared close-up camera zoom, mechanical shake & letterbox director */
  cinematicCam?: CinematicCameraState;
  /** 0..1 smooth progress of each book's climax stage mechanism animation */
  climaxMechanismProgress?: number;
  /** Optional climax interactive prop location for re-triggerable mini-game */
  climaxProp?: {
    x: number;
    y: number;
    emoji: string;
    label: string;
    solved: boolean;
  } | null;
  deathGag?: {
    anim: StoryDeathGagAnim;
    deathId?: string;
    progress: number; // 0..1
    targetX: number;
    targetY: number;
  } | null;
  confettiActive?: boolean;
}

// ============================================================================
// Low-Level Micro-Pixel Helpers (Zero Blur)
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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

function drawPixelFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  thickness: number,
  fill: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const t = Math.max(1, Math.round(thickness));
  ctx.fillStyle = fill;
  ctx.fillRect(rx, ry, rw, t);
  ctx.fillRect(rx, ry + rh - t, rw, t);
  ctx.fillRect(rx, ry + t, t, Math.max(0, rh - t * 2));
  ctx.fillRect(rx + rw - t, ry + t, t, Math.max(0, rh - t * 2));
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
  for (let i = layers; i >= 1; i--) {
    const frac = i / layers;
    const alpha = (maxAlpha / layers) * (1.28 - frac * 0.55);
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(Math.round(cx), Math.round(cy), Math.max(1, rx * frac), Math.max(1, ry * frac), 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLayeredCone(
  ctx: CanvasRenderingContext2D,
  topX: number,
  topY: number,
  topHalfW: number,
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
    ctx.lineTo(topX + botHalfW * frac, botY);
    ctx.lineTo(topX - botHalfW * frac, botY);
    ctx.closePath();
    ctx.fill();
  }
}

function shadeHexColor(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = clamp(Math.round(((num >> 16) & 255) * factor), 0, 255);
  const g = clamp(Math.round(((num >> 8) & 255) * factor), 0, 255);
  const b = clamp(Math.round((num & 255) * factor), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawPixelTextOutlined(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size = 10,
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
    ctx.fillStyle = color;
    ctx.fillText(text, rx, ry);
  } finally {
    ctx.restore();
  }
}

function drawWoodFloor(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  base: string,
  alt: string,
  seam: string
): void {
  rect(ctx, 0, yStart, STAGE_W, STAGE_H - yStart, base);
  const plankH = 14;
  for (let py = yStart; py < STAGE_H; py += plankH) {
    const row = Math.floor((py - yStart) / plankH);
    if (row % 2 === 1) {
      rect(ctx, 0, py, STAGE_W, plankH, alt);
    }
    rect(ctx, 0, py, STAGE_W, 1, seam);
    // Plank specular top edge
    rect(ctx, 0, py + 1, STAGE_W, 1, 'rgba(255,255,255,0.05)');
    const offset = (row % 3) * 38;
    for (let px = offset; px < STAGE_W; px += 92) {
      rect(ctx, px, py, 1, plankH, seam);
    }
  }
}

function drawStarField(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  count: number,
  time: number,
  seedOffset = 0
): void {
  for (let i = 0; i < count; i++) {
    const sx = x + Math.floor(hash1(i * 13 + seedOffset) * (w - 4)) + 2;
    const sy = y + Math.floor(hash1(i * 29 + seedOffset + 7) * (h - 4)) + 2;
    const tw = 0.45 + 0.55 * Math.sin(time * (1.8 + (i % 4) * 0.6) + i * 2.1);
    ctx.fillStyle = i % 5 === 0 ? `rgba(253,224,71,${tw.toFixed(2)})` : `rgba(224,242,254,${tw.toFixed(2)})`;
    ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
  }
}

// ============================================================================
// 17 Bespoke Koi-Density Stage Backdrops
// ============================================================================

function drawBedroomNightStageBase(
  ctx: CanvasRenderingContext2D,
  bookId?: StoryBookId,
  screenDisplayText?: string
): void {
  // Deep indigo wallpaper
  rect(ctx, 0, 0, STAGE_W, 198, '#1a1530');
  for (let x = 0; x < STAGE_W; x += 16) {
    rect(ctx, x, 0, 6, 146, '#201a3b');
  }
  // Crown molding & wainscot
  rect(ctx, 0, 0, STAGE_W, 8, '#120d22');
  rect(ctx, 0, 142, STAGE_W, 6, '#3b2848');
  rect(ctx, 0, 148, STAGE_W, 50, '#2a1e38');
  for (let x = 10; x < 450; x += 44) {
    outlinedRect(ctx, x, 155, 34, 34, '#241932', '#171022', '#3a2b4d');
  }
  // Baseboard
  rect(ctx, 0, 194, STAGE_W, 5, '#4c3557');

  // Wooden floorboards
  drawWoodFloor(ctx, 199, '#3e2934', '#37242f', '#251721');

  // Moonlit Bedroom Window frame & curtains (stars + moon rendered at 60 FPS in live pass)
  outlinedRect(ctx, 114, 30, 118, 98, '#0b1026', '#4a355b', '#6d5082');
  // Window panes
  rect(ctx, 171, 30, 4, 98, '#4a355b');
  rect(ctx, 114, 78, 118, 4, '#4a355b');
  // Sheer curtains
  rect(ctx, 108, 28, 16, 106, '#64548a');
  rect(ctx, 112, 28, 4, 106, '#8471ad');
  rect(ctx, 220, 28, 16, 106, '#64548a');
  rect(ctx, 224, 28, 4, 106, '#8471ad');
  outlinedRect(ctx, 104, 24, 138, 5, '#7c5e42', OUTLINE, '#a6825f');
  // Moonbeam cast on floor
  ctx.fillStyle = 'rgba(147,197,253,0.08)';
  ctx.beginPath();
  ctx.moveTo(118, 128);
  ctx.lineTo(226, 128);
  ctx.lineTo(190, 268);
  ctx.lineTo(68, 268);
  ctx.closePath();
  ctx.fill();

  // Cozy Bed on far left
  outlinedRect(ctx, 14, 146, 86, 62, '#4c3245', OUTLINE, '#6e4a65');
  outlinedRect(ctx, 18, 152, 78, 18, '#f8fafc', OUTLINE, '#ffffff'); // pillow
  outlinedRect(ctx, 18, 170, 78, 36, '#7c3aed', OUTLINE, '#a78bfa'); // blanket
  // Plaid stripe on blanket
  rect(ctx, 18, 182, 78, 4, 'rgba(251,191,36,0.35)');
  rect(ctx, 42, 170, 6, 36, 'rgba(251,191,36,0.28)');
  rect(ctx, 72, 170, 6, 36, 'rgba(251,191,36,0.28)');

  // Cozy Study Desk with glowing tablet + bedside lamp
  outlinedRect(ctx, 256, 136, 128, 62, '#5c3c2e', OUTLINE, '#855844');
  outlinedRect(ctx, 252, 132, 136, 9, '#7a503d', OUTLINE, '#a6725a');
  // Books stack
  outlinedRect(ctx, 264, 118, 24, 14, '#2563eb', OUTLINE, '#60a5fa');
  outlinedRect(ctx, 267, 110, 20, 8, '#dc2626', OUTLINE, '#f87171');
  // Glowing Tablet on stand
  outlinedRect(ctx, 298, 108, 34, 24, '#1e293b', OUTLINE, '#475569');
  rect(ctx, 301, 111, 28, 18, '#38bdf8');
  rect(ctx, 304, 114, 16, 2, '#e0f2fe');
  rect(ctx, 304, 119, 22, 2, '#fef08a');
  rect(ctx, 304, 124, 12, 2, '#bae6fd');
  drawLayeredHalo(ctx, 315, 119, 34, 24, 56, 189, 248, 0.22, 3);
  // Warm Bedside Lamp
  outlinedRect(ctx, 354, 122, 14, 10, '#78350f', OUTLINE);
  rect(ctx, 359, 112, 4, 10, '#d97706');
  outlinedRect(ctx, 348, 96, 26, 16, '#fbbf24', OUTLINE, '#fef08a');
  drawLayeredHalo(ctx, 361, 108, 68, 56, 251, 191, 36, 0.24, 4);

  // Soft woven bedroom rug
  outlinedRect(ctx, 186, 244, 196, 54, '#581c87', '#3b0764', '#7e22ce');
  rect(ctx, 196, 252, 176, 38, '#6b21a8');
  rect(ctx, 204, 258, 160, 26, '#4c1d95');

  // Right-side wooden door frame
  const doorX = 468;
  outlinedRect(ctx, doorX - 8, 52, 96, 148, '#3d251e', OUTLINE, '#613c31');
  if (bookId && bookId !== 'gaokao') {
    // Solid closed wooden bedroom door + glowing wall emergency countdown display (zero Gaokao violet magic!)
    outlinedRect(ctx, doorX, 58, 84, 140, '#69402e', OUTLINE, '#8c5840');
    outlinedRect(ctx, doorX + 12, 72, 60, 48, '#543224', '#3b2218', '#7d4d38');
    outlinedRect(ctx, doorX + 12, 132, 60, 52, '#543224', '#3b2218', '#7d4d38');
    outlinedRect(ctx, doorX + 8, 124, 6, 6, '#fbbf24', OUTLINE, '#fef08a');
    if (screenDisplayText) {
      outlinedRect(ctx, 256, 36, 152, 34, '#180c1c', '#f59e0b', '#3b1c2e');
      drawLayeredHalo(ctx, 332, 53, 66, 20, 239, 68, 68, 0.2, 3);
      drawPixelTextOutlined(ctx, screenDisplayText, 332, 53, '#fef08a', 9, 'center', '#450a0a');
    }
  }

  // Subtle wall poster on left
  outlinedRect(ctx, 24, 46, 58, 72, '#1e293b', '#475569');
  rect(ctx, 30, 54, 46, 10, '#f59e0b');
  rect(ctx, 30, 70, 38, 4, '#94a3b8');
  rect(ctx, 30, 80, 42, 4, '#64748b');
  rect(ctx, 30, 90, 32, 4, '#64748b');
}

function drawBedroomNightStageLive(
  ctx: CanvasRenderingContext2D,
  time: number,
  bookId?: StoryBookId
): void {
  // 60 FPS twinkling night sky & crescent moon inside the exposed window glass (between curtains x:124..220)
  rect(ctx, 124, 34, 96, 90, '#0b1026');
  drawStarField(ctx, 124, 34, 96, 90, 20, time, 11);
  drawLayeredHalo(ctx, 188, 60, 26, 26, 186, 230, 253, 0.24, 4);
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(188, 60, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0b1026';
  ctx.beginPath();
  ctx.arc(193, 57, 9, 0, Math.PI * 2);
  ctx.fill();
  // Re-stamp exposed window muntins cleanly over moon & stars
  rect(ctx, 171, 34, 4, 90, '#4a355b');
  rect(ctx, 124, 78, 96, 4, '#4a355b');

  // 60 FPS eerie violet pact door crack, glitch scanlines & rising motes for 《重启高三》
  if (!bookId || bookId === 'gaokao') {
    const doorX = 468;
    rect(ctx, doorX, 58, 22, 140, '#130624');
    const pactPulse = 0.55 + 0.45 * Math.sin(time * 5.2);
    drawLayeredHalo(ctx, doorX + 6, 126, 34 + pactPulse * 10, 74, 168, 85, 247, 0.34, 4);
    drawLayeredHalo(ctx, doorX + 4, 126, 16, 62, 232, 121, 249, 0.42, 3);
    for (let i = 0; i < 12; i++) {
      const gy = 64 + ((i * 11 + Math.floor(time * 24)) % 128);
      const gw = 10 + Math.floor(hash1(i + Math.floor(time * 8)) * 26);
      const gx = doorX - 8 + Math.floor(hash1(i * 7 + Math.floor(time * 10)) * 22);
      rect(ctx, gx, gy, gw, 2, i % 2 === 0 ? 'rgba(192,132,252,0.85)' : 'rgba(244,63,94,0.75)');
    }
    ctx.fillStyle = `rgba(168,85,247,${(0.14 + pactPulse * 0.09).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(doorX, 198);
    ctx.lineTo(doorX + 20, 198);
    ctx.lineTo(doorX - 18, 292);
    ctx.lineTo(doorX - 78, 272);
    ctx.closePath();
    ctx.fill();
    outlinedRect(ctx, doorX + 18, 58, 66, 140, '#69402e', OUTLINE, '#8c5840');
    outlinedRect(ctx, doorX + 28, 72, 46, 48, '#543224', '#3b2218', '#7d4d38');
    outlinedRect(ctx, doorX + 28, 132, 46, 52, '#543224', '#3b2218', '#7d4d38');
    outlinedRect(ctx, doorX + 22, 124, 6, 6, '#fbbf24', OUTLINE, '#fef08a');
    for (let i = 0; i < 8; i++) {
      const mx = doorX - 6 + Math.sin(time * 2.1 + i * 1.4) * 18;
      const my = 186 - ((time * 18 + i * 22) % 120);
      rect(ctx, mx, my, 2, 2, i % 2 === 0 ? '#e879f9' : '#c084fc');
    }
  }
}

function drawSchoolGateStageBase(ctx: CanvasRenderingContext2D, time: number): void {
  // Crisp autumn sky
  const skyBands = ['#38bdf8', '#60a5fa', '#93c5fd', '#fed7aa', '#fde68a'];
  for (let i = 0; i < skyBands.length; i++) {
    rect(ctx, 0, i * 36, STAGE_W, 38, skyBands[i]);
  }
  // Soft drifting clouds
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 185 + time * 8) % (STAGE_W + 90)) - 45;
    const cy = 22 + (i % 2) * 18;
    rect(ctx, cx, cy, 46, 12, 'rgba(255,255,255,0.82)');
    rect(ctx, cx + 10, cy - 6, 26, 8, 'rgba(255,255,255,0.9)');
  }

  // Distant campus building silhouette
  outlinedRect(ctx, 175, 118, 290, 82, '#d6b49c', '#7c4a3a', '#f1d9c6');
  for (let wx = 192; wx < 450; wx += 30) {
    outlinedRect(ctx, wx, 132, 16, 22, '#bae6fd', '#7c4a3a', '#e0f2fe');
  }

  // Stone courtyard & sidewalk
  rect(ctx, 0, 198, STAGE_W, STAGE_H - 198, '#cbd5e1');
  for (let py = 200; py < STAGE_H; py += 20) {
    rect(ctx, 0, py, STAGE_W, 1, '#94a3b8');
    const shift = ((py / 20) % 2) * 28;
    for (let px = shift; px < STAGE_W; px += 56) {
      rect(ctx, px, py, 1, 20, '#94a3b8');
    }
  }
  // Red carpet / academy path down center
  rect(ctx, 210, 198, 220, STAGE_H - 198, '#e2e8f0');
  rect(ctx, 210, 198, 4, STAGE_H - 198, '#b45309');
  rect(ctx, 426, 198, 4, STAGE_H - 198, '#b45309');

  // Red-Brick Academy Archway
  const drawBrickPillar = (px: number, pw: number) => {
    outlinedRect(ctx, px, 56, pw, 144, '#991b1b', OUTLINE, '#dc2626');
    for (let by = 64; by < 196; by += 10) {
      rect(ctx, px, by, pw, 1, '#7f1d1d');
      const offset = ((by / 10) % 2) * 12;
      for (let bx = px + offset; bx < px + pw - 2; bx += 22) {
        rect(ctx, bx, by, 1, 10, '#7f1d1d');
      }
    }
    // Stone capital & base
    outlinedRect(ctx, px - 5, 48, pw + 10, 10, '#f1f5f9', OUTLINE, '#ffffff');
    outlinedRect(ctx, px - 4, 188, pw + 8, 12, '#cbd5e1', OUTLINE, '#f8fafc');
  };
  drawBrickPillar(128, 44);
  drawBrickPillar(468, 44);

  // Top Archway Beam
  outlinedRect(ctx, 118, 22, 404, 34, '#991b1b', OUTLINE, '#ef4444');
  outlinedRect(ctx, 112, 16, 416, 8, '#f8fafc', OUTLINE, '#ffffff');
  // Gold Academy Plaque: 绒谷第一学园
  outlinedRect(ctx, 226, 26, 188, 24, '#7f1d1d', '#fbbf24', '#b91c1c');
  drawPixelTextOutlined(ctx, '绒谷第一学园', 320, 39, '#fef08a', 13, 'center', '#450a0a');

  // Golden "距离高考 0 天" Banner
  const sway = Math.sin(time * 2.5) * 1.5;
  outlinedRect(ctx, 186, 62 + sway * 0.4, 268, 24, '#dc2626', '#fbbf24', '#f87171');
  drawPixelTextOutlined(ctx, '★ 距离高考 0 天 · 全力以赴 ★', 320, 74 + sway * 0.4, '#fef08a', 11, 'center', '#7f1d1d');

  // Wrought Iron Gates (open slightly)
  for (let gx = 180; gx <= 236; gx += 11) {
    rect(ctx, gx, 116, 3, 82, '#1e293b');
    rect(ctx, gx, 112, 3, 4, '#fbbf24');
  }
  rect(ctx, 174, 130, 68, 4, '#1e293b');
  rect(ctx, 174, 182, 68, 4, '#1e293b');

  for (let gx = 404; gx <= 460; gx += 11) {
    rect(ctx, gx, 116, 3, 82, '#1e293b');
    rect(ctx, gx, 112, 3, 4, '#fbbf24');
  }
  rect(ctx, 398, 130, 68, 4, '#1e293b');
  rect(ctx, 398, 182, 68, 4, '#1e293b');

  // Autumn Maple Trees (Left & Right)
  const drawMapleTree = (tx: number) => {
    outlinedRect(ctx, tx - 9, 108, 18, 92, '#5c3a21', OUTLINE, '#7c5334');
    const clusters = [
      { dx: -26, dy: 72, r: 30, c: '#b91c1c' },
      { dx: 24, dy: 76, r: 28, c: '#ea580c' },
      { dx: 0, dy: 52, r: 34, c: '#dc2626' },
      { dx: -12, dy: 44, r: 22, c: '#f97316' },
      { dx: 14, dy: 58, r: 20, c: '#fbbf24' },
    ];
    for (const cl of clusters) {
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(tx + cl.dx, cl.dy, cl.r + 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cl.c;
      ctx.beginPath();
      ctx.arc(tx + cl.dx, cl.dy, cl.r, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawMapleTree(56);
  drawMapleTree(584);
}

function drawSchoolGateStageLive(ctx: CanvasRenderingContext2D, time: number): void {
  // 60 FPS fluttering autumn maple petals
  for (let i = 0; i < 18; i++) {
    const px = ((i * 53 + time * (22 + (i % 4) * 7)) % (STAGE_W + 40)) - 20;
    const py = ((i * 31 + time * (15 + (i % 3) * 5) + Math.sin(time * 2 + i) * 14) % (STAGE_H - 40)) + 20;
    rect(ctx, px, py, 4, 3, i % 3 === 0 ? '#ef4444' : i % 3 === 1 ? '#f97316' : '#fbbf24');
  }
}

function drawExamHallStage(ctx: CanvasRenderingContext2D, time: number): void {
  // Bright sunlit cream classroom wall
  rect(ctx, 0, 0, STAGE_W, 198, '#fef9ef');
  rect(ctx, 0, 146, STAGE_W, 52, '#d8e6dc');
  rect(ctx, 0, 144, STAGE_W, 4, '#a3b8a9');
  rect(ctx, 0, 194, STAGE_W, 5, '#8c6d53');

  // Sunlit tiled classroom floor
  rect(ctx, 0, 199, STAGE_W, STAGE_H - 199, '#e7e0d3');
  for (let py = 199; py < STAGE_H; py += 24) {
    rect(ctx, 0, py, STAGE_W, 1, '#cfc5b4');
    for (let px = 0; px < STAGE_W; px += 32) {
      rect(ctx, px, py, 1, 24, '#cfc5b4');
    }
  }

  // Open Left Windows with breeze & diagonal sunbeams
  for (let wy = 0; wy < 2; wy++) {
    const x = 14 + wy * 56;
    outlinedRect(ctx, x, 30, 48, 102, '#7dd3fc', '#8c6239', '#bae6fd');
    rect(ctx, x + 22, 30, 4, 102, '#8c6239');
    rect(ctx, x, 78, 48, 4, '#8c6239');
    // Fluttering white curtain
    const breeze = Math.sin(time * 2.4 + wy) * 4;
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.beginPath();
    ctx.moveTo(x, 30);
    ctx.lineTo(x + 14, 30);
    ctx.lineTo(x + 20 + breeze, 132);
    ctx.lineTo(x + breeze * 0.5, 132);
    ctx.closePath();
    ctx.fill();
  }
  // Diagonal warm sunbeams
  ctx.fillStyle = 'rgba(254,240,138,0.16)';
  ctx.beginPath();
  ctx.moveTo(20, 132);
  ctx.lineTo(120, 132);
  ctx.lineTo(295, 310);
  ctx.lineTo(140, 310);
  ctx.closePath();
  ctx.fill();

  // Green Chalkboard (center-right)
  outlinedRect(ctx, 162, 34, 326, 102, '#14532d', '#78350f', '#166534');
  // Chalk ledge & chalk sticks
  outlinedRect(ctx, 158, 136, 334, 8, '#92400e', OUTLINE, '#b45309');
  rect(ctx, 210, 133, 12, 3, '#f8fafc');
  rect(ctx, 228, 133, 10, 3, '#fde047');
  outlinedRect(ctx, 434, 128, 22, 8, '#451a03', OUTLINE, '#78350f');
  // Chalkboard text
  drawPixelTextOutlined(ctx, '高考考场 · 诚信应考', 325, 64, '#f8fafc', 16, 'center', '#052e16');
  drawPixelTextOutlined(ctx, '语文 09:00 - 11:30  |  理综 15:00 - 17:00', 325, 92, '#bbf7d0', 9, 'center', '#052e16');
  drawPixelTextOutlined(ctx, '请关闭通讯工具 · 认真核对准考证号', 325, 114, '#fde68a', 9, 'center', '#052e16');

  // Wall Clock on right
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(548, 62, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(548, 62, 19, 0, Math.PI * 2);
  ctx.fill();
  rect(ctx, 547, 47, 2, 16, '#1e293b'); // minute hand
  rect(ctx, 537, 61, 12, 2, '#1e293b'); // hour hand
  const secAng = (time * 0.4) % (Math.PI * 2);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(548, 62);
  ctx.lineTo(548 + Math.cos(secAng) * 14, 62 + Math.sin(secAng) * 14);
  ctx.stroke();

  // Teacher Podium
  outlinedRect(ctx, 286, 162, 78, 42, '#b45309', OUTLINE, '#d97706');
  rect(ctx, 294, 170, 62, 26, '#92400e');

  // Neat Rows of Wooden Exam Desks with Crisp Exam Papers
  const deskPositions = [
    { x: 112, y: 224 },
    { x: 256, y: 224 },
    { x: 400, y: 224 },
    { x: 112, y: 288 },
    { x: 256, y: 288 },
    { x: 400, y: 288 },
  ];
  for (const d of deskPositions) {
    outlinedRect(ctx, d.x, d.y, 88, 28, '#c2854c', OUTLINE, '#e0a96d');
    rect(ctx, d.x + 4, d.y + 28, 6, 14, '#78350f');
    rect(ctx, d.x + 78, d.y + 28, 6, 14, '#78350f');
    // Exam paper sheet
    outlinedRect(ctx, d.x + 20, d.y + 5, 34, 18, '#ffffff', '#94a3b8');
    rect(ctx, d.x + 24, d.y + 9, 24, 2, '#94a3b8');
    rect(ctx, d.x + 24, d.y + 13, 20, 2, '#cbd5e1');
    rect(ctx, d.x + 24, d.y + 17, 16, 2, '#cbd5e1');
    // Pen
    rect(ctx, d.x + 60, d.y + 10, 12, 2, '#2563eb');
  }
}

function drawComputerMidnightStage(
  ctx: CanvasRenderingContext2D,
  time: number,
  screenDisplayText?: string,
  bookId?: StoryBookId
): void {
  // Midnight study room
  rect(ctx, 0, 0, STAGE_W, 198, '#0c1022');
  rect(ctx, 0, 148, STAGE_W, 50, '#141a33');
  rect(ctx, 0, 194, STAGE_W, 5, '#252e4f');
  drawWoodFloor(ctx, 199, '#1f1c2e', '#191626', '#100d1a');

  // Left Moonlight Window
  outlinedRect(ctx, 26, 28, 108, 104, '#070b1a', '#2b365e', '#47598f');
  drawStarField(ctx, 30, 32, 100, 96, 20, time, 43);
  drawLayeredHalo(ctx, 96, 56, 22, 22, 147, 197, 253, 0.24, 3);
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(96, 56, 9, 0, Math.PI * 2);
  ctx.fill();
  rect(ctx, 78, 28, 4, 104, '#2b365e');
  rect(ctx, 26, 78, 108, 4, '#2b365e');

  // Bookshelf on right
  outlinedRect(ctx, 502, 34, 114, 160, '#2e1f2b', OUTLINE, '#4a3245');
  for (let sy = 44; sy <= 148; sy += 34) {
    rect(ctx, 506, sy + 26, 106, 4, '#4a3245');
    for (let bx = 510; bx < 604; bx += 11) {
      const h = 16 + Math.floor(hash1(bx + sy) * 9);
      const colors = ['#3b82f6', '#ef4444', '#eab308', '#10b981', '#8b5cf6'];
      rect(ctx, bx, sy + 26 - h, 8, h, colors[(bx + sy) % colors.length]);
    }
  }

  // Study Desk
  outlinedRect(ctx, 174, 152, 294, 52, '#312333', OUTLINE, '#4d3752');
  outlinedRect(ctx, 168, 146, 306, 10, '#443047', OUTLINE, '#654769');

  // Glowing Desktop Monitor (Hero Focal Point!)
  drawLayeredHalo(ctx, 320, 98, 152, 92, 56, 189, 248, 0.24, 4);
  drawLayeredHalo(ctx, 320, 98, 96, 58, 251, 191, 36, 0.14, 3);
  // Stand
  outlinedRect(ctx, 306, 134, 28, 14, '#334155', OUTLINE, '#64748b');
  outlinedRect(ctx, 286, 142, 68, 6, '#475569', OUTLINE, '#94a3b8');
  // Bezel
  outlinedRect(ctx, 212, 36, 216, 100, '#1e293b', OUTLINE, '#475569');
  // Glowing Screen (strictly story-matched header — never leaks Gaokao exam banner into Zhenjia/Moshi!)
  const isZhenjia = bookId === 'zhenjiaqianjin';
  const isMoshi = bookId === 'moshi';
  const headerBarCol = isZhenjia ? '#581c87' : isMoshi ? '#991b1b' : '#0284c7';
  const headerTitle = isZhenjia
    ? 'Z CAPITAL · 加密离岸审计终端'
    : isMoshi
      ? '末日应急监测 · 72小时警报终端'
      : '全国普通高校招生考试成绩查询';
  rect(ctx, 220, 44, 200, 84, isZhenjia ? '#140c29' : '#082f49');
  rect(ctx, 220, 44, 200, 16, headerBarCol);
  drawPixelTextOutlined(ctx, headerTitle, 320, 52, '#f0f9ff', 9, 'center', '#082f49');
  // Subtle scanlines
  for (let sy = 62; sy < 126; sy += 4) {
    rect(ctx, 220, sy, 200, 1, 'rgba(56,189,248,0.12)');
  }
  // Display screenDisplayText prominently!
  const textToShow = screenDisplayText || '总分：1 分';
  const pulse = 0.8 + 0.2 * Math.sin(time * 5);
  ctx.fillStyle = `rgba(251,191,36,${(0.18 * pulse).toFixed(2)})`;
  ctx.fillRect(232, 70, 176, 34);
  const lines = textToShow.split('\n');
  if (lines.length === 1) {
    drawPixelTextOutlined(ctx, lines[0], 320, 88, '#fef08a', lines[0].length > 14 ? 11 : 15, 'center', '#0c4a6e');
  } else {
    drawPixelTextOutlined(ctx, lines[0], 320, 79, '#bae6fd', 10, 'center', '#0c4a6e');
    drawPixelTextOutlined(ctx, lines[1], 320, 96, '#fef08a', 13, 'center', '#0c4a6e');
  }
  // Blinking status dot
  rect(ctx, 232, 114, 176, 4, '#0369a1');
  if (Math.floor(time * 2) % 2 === 0) {
    rect(ctx, 412, 128, 4, 4, '#22c55e');
  }

  // Keyboard & Mouse
  outlinedRect(ctx, 268, 156, 86, 10, '#1e293b', OUTLINE, '#38bdf8');
  outlinedRect(ctx, 366, 157, 14, 9, '#334155', OUTLINE, '#67e8f9');
  // Cyan monitor light pool on floor
  drawLayeredHalo(ctx, 320, 240, 130, 42, 56, 189, 248, 0.14, 3);
}

function drawRainyStreetStageBase(
  ctx: CanvasRenderingContext2D,
  bookId?: StoryBookId
): void {
  // Stormy midnight sky
  rect(ctx, 0, 0, STAGE_W, 198, '#090e1f');
  rect(ctx, 0, 110, STAGE_W, 88, '#101830');

  // Distant pixel city skyline
  const buildings = [
    { x: 10, w: 68, h: 120 },
    { x: 86, w: 82, h: 145 },
    { x: 176, w: 64, h: 108 },
    { x: 252, w: 94, h: 138 },
    { x: 356, w: 78, h: 118 },
  ];
  for (const b of buildings) {
    outlinedRect(ctx, b.x, 198 - b.h, b.w, b.h, '#141e38', '#090e1f');
    for (let wy = 198 - b.h + 12; wy < 180; wy += 18) {
      for (let wx = b.x + 10; wx < b.x + b.w - 14; wx += 18) {
        const lit = hash1(wx * 7 + wy * 13) > 0.62;
        rect(ctx, wx, wy, 8, 10, lit ? '#fbbf24' : '#1e293b');
      }
    }
  }

  // Sidewalk & Wet Asphalt Road
  rect(ctx, 0, 198, STAGE_W, 38, '#334155');
  rect(ctx, 0, 234, STAGE_W, 4, '#475569');
  rect(ctx, 0, 238, STAGE_W, STAGE_H - 238, '#172033');
  // Dashed road markings
  for (let rx = 20; rx < STAGE_W; rx += 76) {
    rect(ctx, rx, 294, 42, 4, 'rgba(226,232,240,0.32)');
  }

  // Vintage Streetlamps with warm glowing volumetric cones
  const lampXs = [108, 332];
  for (const lx of lampXs) {
    outlinedRect(ctx, lx - 3, 56, 6, 146, '#1e293b', OUTLINE, '#475569');
    outlinedRect(ctx, lx - 10, 48, 20, 14, '#fef08a', OUTLINE, '#ffffff');
    drawLayeredHalo(ctx, lx, 56, 36, 26, 251, 191, 36, 0.34, 4);
    drawLayeredCone(ctx, lx, 62, 10, 246, 78, 251, 191, 36, 0.17, 3);
    // Wet pavement lamp reflection
    drawLayeredHalo(ctx, lx, 258, 54, 16, 251, 191, 36, 0.14, 3);
  }

  // Warm Lit Right-Side Doorway: 小夏家
  outlinedRect(ctx, 466, 48, 168, 156, '#3b2d38', OUTLINE, '#574252');
  // Awning
  outlinedRect(ctx, 460, 44, 176, 16, '#991b1b', OUTLINE, '#ef4444');
  for (let ax = 466; ax < 630; ax += 22) {
    rect(ctx, ax, 44, 11, 16, '#fef3c7');
  }
  // Glowing Storefront Sign (strictly story-matched!)
  const streetSignText =
    bookId === 'zhenjiaqianjin' ? '夜雨咖啡馆' : bookId === 'moshi' ? '应急物资站' : '小夏家';
  outlinedRect(ctx, 496, 68, 92, 22, '#fef08a', '#78350f', '#ffffff');
  drawLayeredHalo(ctx, 542, 79, 54, 24, 251, 191, 36, 0.25, 3);
  drawPixelTextOutlined(ctx, streetSignText, 542, 80, '#78350f', 12, 'center', '#fef9c3');
  // Warm doorway & window
  outlinedRect(ctx, 482, 102, 54, 98, '#fbbf24', OUTLINE, '#fef9c3');
  rect(ctx, 488, 108, 42, 42, '#fde047');
  outlinedRect(ctx, 548, 106, 56, 48, '#fef08a', '#451a03', '#ffffff');
  rect(ctx, 574, 106, 4, 48, '#451a03');
  rect(ctx, 548, 128, 56, 4, '#451a03');
  // Warm light spill onto wet street
  drawLayeredCone(ctx, 510, 200, 26, 286, 72, 251, 191, 36, 0.2, 3);
}

function drawRainyStreetStageLive(ctx: CanvasRenderingContext2D, time: number): void {
  // 60 FPS Expanding Rain Puddle Ripples
  const puddles = [
    { x: 145, y: 266 },
    { x: 280, y: 284 },
    { x: 420, y: 262 },
    { x: 528, y: 312 },
  ];
  for (let i = 0; i < puddles.length; i++) {
    const p = puddles[i];
    const phase = (time * 1.4 + i * 0.37) % 1;
    const rx = 5 + phase * 22;
    const ry = 2 + phase * 7;
    ctx.strokeStyle = `rgba(147,197,253,${(0.55 * (1 - phase)).toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 60 FPS Animated Slanted Pixel Rain Streaks
  ctx.strokeStyle = 'rgba(186,230,253,0.48)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 68; i++) {
    const rx = ((hash1(i * 19) * STAGE_W + time * -120) % STAGE_W + STAGE_W) % STAGE_W;
    const ry = ((hash1(i * 37) * STAGE_H + time * (320 + (i % 4) * 45)) % STAGE_H);
    const len = 10 + (i % 3) * 5;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 4, ry + len);
    ctx.stroke();
  }
}

function drawBackstageMirrorStage(ctx: CanvasRenderingContext2D, time: number): void {
  // Plush plum-burgundy luxury backstage room
  rect(ctx, 0, 0, STAGE_W, 198, '#2d1226');
  for (let x = 0; x < STAGE_W; x += 24) {
    rect(ctx, x, 0, 10, 198, '#36162e');
  }
  // Diamond carpet floor
  rect(ctx, 0, 198, STAGE_W, STAGE_H - 198, '#4a1834');
  for (let py = 206; py < STAGE_H; py += 26) {
    for (let px = 12; px < STAGE_W; px += 36) {
      rect(ctx, px, py, 10, 4, 'rgba(251,191,36,0.12)');
    }
  }

  // Luxury Velvet Curtains framing sides
  const drawCurtain = (x: number, w: number) => {
    outlinedRect(ctx, x, 0, w, 212, '#7f1d1d', OUTLINE, '#991b1b');
    for (let cx = x + 10; cx < x + w - 6; cx += 18) {
      rect(ctx, cx, 0, 7, 212, '#991b1b');
      rect(ctx, cx + 7, 0, 3, 212, '#5c1111');
    }
    // Gold tieback tassel
    outlinedRect(ctx, x, 134, w, 7, '#fbbf24', OUTLINE, '#fef08a');
  };
  drawCurtain(0, 114);
  drawCurtain(STAGE_W - 114, 114);

  // Grand Bulb-Framed Hollywood Vanity Mirror
  outlinedRect(ctx, 174, 24, 292, 136, '#78350f', OUTLINE, '#fbbf24');
  // Mirror glass with diagonal shimmer
  rect(ctx, 190, 38, 260, 108, '#cbd5e1');
  rect(ctx, 190, 38, 260, 108, 'rgba(224,242,254,0.55)');
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.moveTo(222, 38);
  ctx.lineTo(258, 38);
  ctx.lineTo(208, 146);
  ctx.lineTo(190, 146);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(356, 38);
  ctx.lineTo(376, 38);
  ctx.lineTo(326, 146);
  ctx.lineTo(306, 146);
  ctx.closePath();
  ctx.fill();

  // Illuminated Vanity Bulbs around frame
  const bulbPoints: Array<[number, number]> = [];
  for (let bx = 186; bx <= 454; bx += 38) bulbPoints.push([bx, 31]);
  for (let by = 58; by <= 138; by += 36) {
    bulbPoints.push([182, by]);
    bulbPoints.push([458, by]);
  }
  for (let i = 0; i < bulbPoints.length; i++) {
    const [bx, by] = bulbPoints[i];
    const glow = 0.8 + 0.2 * Math.sin(time * 3.5 + i);
    drawLayeredHalo(ctx, bx, by, 14 * glow, 14 * glow, 254, 240, 138, 0.34, 3);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bx, by, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Marble Vanity Counter with Crystal Perfume Bottles & Roses
  outlinedRect(ctx, 146, 160, 348, 42, '#f1f5f9', OUTLINE, '#ffffff');
  rect(ctx, 150, 174, 340, 26, '#e2e8f0');
  // Perfume bottles
  outlinedRect(ctx, 182, 142, 14, 18, '#f472b6', OUTLINE, '#fbcfe8');
  rect(ctx, 186, 136, 6, 6, '#fbbf24');
  outlinedRect(ctx, 206, 146, 12, 14, '#38bdf8', OUTLINE, '#bae6fd');
  rect(ctx, 209, 141, 6, 5, '#e2e8f0');
  // Bouquet of roses on right of counter
  outlinedRect(ctx, 428, 142, 18, 18, '#e2e8f0', OUTLINE, '#ffffff');
  const roseSpots = [
    [431, 136],
    [439, 133],
    [445, 138],
  ];
  for (const [rx, ry] of roseSpots) {
    outlinedRect(ctx, rx, ry, 7, 7, '#e11d48', OUTLINE, '#fda4af');
  }
  // Golden jewelry box
  outlinedRect(ctx, 300, 146, 40, 14, '#fbbf24', OUTLINE, '#fef08a');
}

function drawBanquetHallStage(
  ctx: CanvasRenderingContext2D,
  time: number,
  screenDisplayText?: string,
  projectorRevealed?: boolean,
  activeFx?: string
): void {
  // Crimson-and-gold grand banquet hall
  rect(ctx, 0, 0, STAGE_W, 198, '#3f0c1a');
  // Damask gold wall columns
  for (let x = 22; x < STAGE_W; x += 112) {
    outlinedRect(ctx, x, 0, 20, 196, '#78350f', '#260810', '#d97706');
    rect(ctx, x + 6, 8, 8, 180, '#b45309');
  }
  // Luxury crimson carpet floor
  rect(ctx, 0, 198, STAGE_W, STAGE_H - 198, '#5b1024');
  for (let py = 206; py < STAGE_H; py += 28) {
    rect(ctx, 0, py, STAGE_W, 2, 'rgba(251,191,36,0.14)');
  }

  // Sparkling Twin Chandeliers
  const drawChandelier = (cx: number) => {
    rect(ctx, cx - 2, 0, 4, 24, '#fbbf24');
    outlinedRect(ctx, cx - 38, 22, 76, 8, '#d97706', OUTLINE, '#fef08a');
    outlinedRect(ctx, cx - 26, 30, 52, 8, '#fbbf24', OUTLINE, '#ffffff');
    drawLayeredHalo(ctx, cx, 36, 72, 48, 254, 240, 138, 0.25, 4);
    for (let dx = -30; dx <= 30; dx += 12) {
      const tw = 0.6 + 0.4 * Math.sin(time * 6 + dx);
      rect(ctx, cx + dx - 1, 38, 3, 7, `rgba(255,255,255,${tw.toFixed(2)})`);
    }
  };
  drawChandelier(88);
  drawChandelier(552);

  // Giant LED Projector Screen (center wall)
  const revealed = Boolean(projectorRevealed || activeFx === 'projector_reveal');
  outlinedRect(ctx, 166, 20, 308, 128, '#1e1b4b', '#fbbf24', '#4338ca');
  if (revealed) {
    // Dramatic illuminated evidence/score projection!
    drawLayeredHalo(ctx, 320, 84, 195, 96, 56, 189, 248, 0.34, 4);
    drawLayeredHalo(ctx, 320, 84, 136, 68, 251, 191, 36, 0.2, 3);
    rect(ctx, 174, 28, 292, 112, '#0c1a38');
    rect(ctx, 174, 28, 292, 22, '#b91c1c');
    drawPixelTextOutlined(ctx, '★ 现场大屏同步直播 · 实锤公开 ★', 320, 39, '#fef08a', 10, 'center', '#450a0a');
    // Scanlines
    for (let sy = 54; sy < 138; sy += 4) {
      rect(ctx, 174, sy, 292, 1, 'rgba(56,189,248,0.15)');
    }
    const display = screenDisplayText || '真相大白 · 723分状元实锤！';
    const lines = display.split('\n');
    if (lines.length === 1) {
      drawPixelTextOutlined(ctx, lines[0], 320, 92, '#fef08a', display.length > 16 ? 12 : 16, 'center', '#082f49');
    } else {
      drawPixelTextOutlined(ctx, lines[0], 320, 78, '#7dd3fc', 12, 'center', '#082f49');
      drawPixelTextOutlined(ctx, lines[1], 320, 102, '#fef08a', 14, 'center', '#082f49');
    }
    // Live indicator dot
    if (Math.floor(time * 4) % 2 === 0) {
      rect(ctx, 182, 35, 6, 6, '#fef08a');
    }
  } else {
    rect(ctx, 174, 28, 292, 112, '#4c0519');
    rect(ctx, 180, 34, 280, 100, '#7f1d1d');
    drawPixelTextOutlined(ctx, '✦ 金榜题名 · 盛大谢师宴 ✦', 320, 72, '#fef08a', 15, 'center', '#450a0a');
    drawPixelTextOutlined(ctx, '（大屏投影待机中）', 320, 102, '#fda4af', 10, 'center', '#450a0a');
  }

  // Elevated Presentation Stage + Microphone Stand
  outlinedRect(ctx, 134, 158, 372, 46, '#881337', '#fbbf24', '#be123c');
  rect(ctx, 134, 196, 372, 8, '#d97706');
  // Stage Microphone Stand
  rect(ctx, 319, 148, 3, 36, '#e2e8f0');
  outlinedRect(ctx, 312, 182, 16, 4, '#64748b', OUTLINE, '#cbd5e1');
  outlinedRect(ctx, 316, 142, 9, 7, '#94a3b8', OUTLINE, '#ffffff');
  // Foreground round banquet tables are rendered dynamically in Layer 3 via getStageDepthProps for true Y-sorting!
}

function drawAirportDawnStage(ctx: CanvasRenderingContext2D, time: number): void {
  // Golden-Rose Sunrise Panoramic Sky
  const bands = ['#312e81', '#6d28d9', '#be185d', '#f472b6', '#fb923c', '#fde68a'];
  for (let i = 0; i < bands.length; i++) {
    rect(ctx, 0, i * 32, STAGE_W, 34, bands[i]);
  }
  // Rising Sun over horizon
  drawLayeredHalo(ctx, 456, 168, 96, 68, 254, 240, 138, 0.36, 4);
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(456, 174, 30, 0, Math.PI * 2);
  ctx.fill();

  // Rose-lit drifting pixel clouds
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 130 + time * 9) % (STAGE_W + 100)) - 50;
    const cy = 62 + (i % 3) * 28;
    rect(ctx, cx, cy, 58, 12, 'rgba(255,228,230,0.72)');
    rect(ctx, cx + 12, cy - 6, 34, 8, 'rgba(254,243,199,0.85)');
  }

  // Departing Pixel Airplane Silhouette rising diagonally over clouds!
  const planeProgress = (time * 0.08) % 1;
  const px = 110 + planeProgress * 440;
  const py = 148 - planeProgress * 92;
  // Twin glowing contrails
  ctx.strokeStyle = 'rgba(255,255,255,0.52)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px - 6, py + 4);
  ctx.lineTo(px - 74, py + 22);
  ctx.stroke();
  // Fuselage & wings
  ctx.save();
  try {
    ctx.translate(Math.round(px), Math.round(py));
    ctx.rotate(-0.2);
    outlinedRect(ctx, -16, -3, 34, 6, '#f8fafc', '#1e293b', '#ffffff');
    rect(ctx, -4, -13, 8, 26, '#e2e8f0'); // main wings
    rect(ctx, -16, -9, 6, 8, '#ef4444'); // tail fin
  } finally {
    ctx.restore();
  }

  // Terminal Panoramic Steel Window Mullions
  for (let mx = 0; mx <= STAGE_W; mx += 80) {
    rect(ctx, mx - 2, 0, 5, 198, '#1e293b');
  }
  rect(ctx, 0, 0, STAGE_W, 14, '#1e293b');
  rect(ctx, 0, 188, STAGE_W, 12, '#334155');

  // Polished Terrazzo Terminal Floor with Sunrise Reflection
  rect(ctx, 0, 198, STAGE_W, STAGE_H - 198, '#cbd5e1');
  drawLayeredHalo(ctx, 456, 236, 160, 44, 251, 146, 60, 0.24, 3);
  for (let py = 200; py < STAGE_H; py += 26) {
    rect(ctx, 0, py, STAGE_W, 1, 'rgba(100,116,139,0.3)');
  }

  // Departure Gate Arch on Right
  outlinedRect(ctx, 462, 68, 142, 132, '#1e293b', OUTLINE, '#475569');
  outlinedRect(ctx, 474, 78, 118, 28, '#0f172a', '#38bdf8', '#1e293b');
  drawPixelTextOutlined(ctx, 'GATE A07 · 登机口', 533, 87, '#38bdf8', 9, 'center', '#020617');
  drawPixelTextOutlined(ctx, 'NEW JOURNEY · BOARDING', 533, 99, '#fef08a', 8, 'center', '#020617');
  // Gate glass corridor with crisp sliding doors & warm flight status monitor
  outlinedRect(ctx, 478, 110, 110, 88, '#1e293b', OUTLINE, '#334155');
  rect(ctx, 482, 114, 102, 80, '#fde68a');
  rect(ctx, 482, 114, 102, 42, 'rgba(251,146,60,0.42)');
  // Sliding glass door split + reflections
  rect(ctx, 532, 114, 3, 80, '#334155');
  rect(ctx, 488, 120, 12, 68, 'rgba(255,255,255,0.28)');
  rect(ctx, 542, 120, 10, 68, 'rgba(255,255,255,0.22)');
  // Illuminated departure schedule sub-display beside doors
  outlinedRect(ctx, 486, 154, 40, 26, '#0f172a', '#38bdf8', '#1e293b');
  rect(ctx, 490, 159, 20, 3, '#34d399');
  rect(ctx, 513, 159, 9, 3, '#fef08a');
  rect(ctx, 490, 165, 24, 3, '#7dd3fc');
  rect(ctx, 490, 171, 18, 3, '#fbbf24');
  // Gate stanchion posts + velvet ribbon
  rect(ctx, 470, 180, 3, 18, '#fbbf24');
  rect(ctx, 594, 180, 3, 18, '#fbbf24');
  // Terminal waiting benches on left
  for (let bx = 38; bx <= 148; bx += 54) {
    outlinedRect(ctx, bx, 182, 44, 18, '#3b82f6', OUTLINE, '#60a5fa');
    rect(ctx, bx + 4, 200, 4, 8, '#334155');
    rect(ctx, bx + 36, 200, 4, 8, '#334155');
  }
}

function drawMansionLivingStageBase(ctx: CanvasRenderingContext2D): void {
  // Warm champagne-cream luxury villa wall with gilded wainscoting
  rect(ctx, 0, 0, STAGE_W, 198, '#f3e5d0');
  for (let x = 0; x < STAGE_W; x += 20) {
    rect(ctx, x, 0, 8, 144, '#ead7bc');
  }
  // Ornate gilded crown molding
  rect(ctx, 0, 0, STAGE_W, 10, '#5c3424');
  rect(ctx, 0, 10, STAGE_W, 3, '#fbbf24');
  // Rich mahogany lower wainscot
  rect(ctx, 0, 140, STAGE_W, 5, '#d97706');
  rect(ctx, 0, 145, STAGE_W, 53, '#4a251d');
  for (let x = 186; x < 448; x += 48) {
    outlinedRect(ctx, x, 152, 38, 36, '#3c1d16', '#26110c', '#7c4333');
  }
  rect(ctx, 0, 194, STAGE_W, 5, '#78350f');

  // Warm Marble Checkerboard Floor
  const tileW = 28;
  const tileH = 18;
  for (let py = 199; py < STAGE_H; py += tileH) {
    const row = Math.floor((py - 199) / tileH);
    for (let px = 0; px < STAGE_W; px += tileW) {
      const col = Math.floor(px / tileW);
      const isLight = (row + col) % 2 === 0;
      rect(ctx, px, py, tileW, tileH, isLight ? '#f5ede0' : '#d6bfa6');
      // Subtle marble vein & sheen
      if (isLight) {
        rect(ctx, px + 4, py + 5, 10, 1, 'rgba(180,155,130,0.35)');
      } else {
        rect(ctx, px + 8, py + 11, 12, 1, 'rgba(255,250,240,0.22)');
      }
      rect(ctx, px, py, tileW, 1, 'rgba(120,85,60,0.25)');
      rect(ctx, px, py, 1, tileH, 'rgba(120,85,60,0.2)');
    }
  }

  // Sweeping Velvet Staircase & Mahogany Railings (left side)
  outlinedRect(ctx, 0, 56, 174, 142, '#5c2d20', OUTLINE, '#854634');
  // Upper landing arch window behind stairs (live stars rendered at 60 FPS in live pass)
  outlinedRect(ctx, 20, 22, 68, 62, '#1e293b', '#b45309', '#fbbf24');
  rect(ctx, 52, 22, 4, 62, '#b45309');
  rect(ctx, 20, 52, 68, 4, '#b45309');
  // Descending marble steps with plush crimson velvet carpet & brass stair rods
  for (let s = 0; s < 8; s++) {
    const sx = 12 + s * 18;
    const sy = 96 + s * 13;
    const sw = 162 - s * 18;
    outlinedRect(ctx, sx, sy, sw, 14, '#f1e4d1', OUTLINE, '#ffffff');
    rect(ctx, sx + 10, sy, Math.max(12, sw - 24), 13, '#991b1b');
    rect(ctx, sx + 10, sy + 10, Math.max(12, sw - 24), 2, '#fbbf24');
  }
  // Sweeping mahogany banister & balusters
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(8, 72);
  ctx.lineTo(176, 182);
  ctx.stroke();
  ctx.strokeStyle = '#7c3f2c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(8, 72);
  ctx.lineTo(176, 182);
  ctx.stroke();
  for (let b = 0; b < 7; b++) {
    const bx = 22 + b * 22;
    const byTop = 82 + b * 14;
    rect(ctx, bx, byTop, 3, 24, '#5c2d20');
    rect(ctx, bx + 1, byTop, 1, 24, '#a16244');
  }
  // Grand mahogany newel post with golden finial
  outlinedRect(ctx, 168, 168, 14, 34, '#5c2d20', OUTLINE, '#8c4c38');
  outlinedRect(ctx, 170, 159, 10, 9, '#fbbf24', OUTLINE, '#fef08a');

  // Gilded Portrait Frames on Center Wall
  const drawPortrait = (px: number, py: number, pw: number, ph: number, accent: string) => {
    outlinedRect(ctx, px, py, pw, ph, '#b45309', OUTLINE, '#fef08a');
    outlinedRect(ctx, px + 5, py + 5, pw - 10, ph - 10, '#2a1826', '#fbbf24');
    // Stylized aristocratic crest/silhouette inside frame
    rect(ctx, px + 10, py + 12, pw - 20, ph - 26, accent);
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph * 0.42, 7, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, px + pw / 2 - 9, py + ph * 0.56, 18, 12, '#7f1d1d');
  };
  drawPortrait(206, 36, 56, 68, '#451a03');
  drawPortrait(376, 36, 56, 68, '#1e3a8a');

  // Grand Glowing Crystal Chandelier (center top — candle wax static, flames animated at 60 FPS)
  rect(ctx, 318, 10, 4, 20, '#d97706');
  outlinedRect(ctx, 276, 28, 88, 8, '#b45309', OUTLINE, '#fef08a');
  outlinedRect(ctx, 290, 36, 60, 8, '#fbbf24', OUTLINE, '#ffffff');
  drawLayeredHalo(ctx, 320, 44, 112, 62, 254, 240, 138, 0.28, 4);
  for (let dx = -36; dx <= 36; dx += 12) {
    rect(ctx, 320 + dx - 1, 22, 3, 6, '#fffbeb');
  }

  // Grand Carved Marble Fireplace (right side)
  outlinedRect(ctx, 464, 78, 142, 120, '#f5f0e6', OUTLINE, '#ffffff');
  outlinedRect(ctx, 456, 70, 158, 12, '#e7dfd1', OUTLINE, '#ffffff'); // mantel shelf
  // Mantelpiece golden clock & porcelain vases
  outlinedRect(ctx, 520, 44, 30, 26, '#b45309', OUTLINE, '#fef08a');
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(535, 57, 8, 0, Math.PI * 2);
  ctx.fill();
  rect(ctx, 534, 52, 2, 6, '#1e293b');
  rect(ctx, 535, 56, 5, 2, '#1e293b');
  outlinedRect(ctx, 476, 48, 14, 22, '#2563eb', OUTLINE, '#93c5fd');
  outlinedRect(ctx, 580, 48, 14, 22, '#2563eb', OUTLINE, '#93c5fd');
  // Hearth firebox frame (flames & embers drawn at 60 FPS in live overlay)
  outlinedRect(ctx, 492, 122, 86, 74, '#1c1917', '#78350f');
  rect(ctx, 498, 182, 74, 8, '#57534e'); // hearth logs grate

  // Ornate Burgundy & Gold Rug on Marble Floor
  outlinedRect(ctx, 188, 248, 254, 62, '#7f1d1d', '#fbbf24', '#991b1b');
  rect(ctx, 198, 256, 234, 46, '#991b1b');
  outlinedRect(ctx, 208, 262, 214, 34, '#6b121c', '#f59e0b');

  // Plush Velvet Sofa (center back)
  outlinedRect(ctx, 224, 136, 186, 56, '#7f1d1d', OUTLINE, '#b91c1c');
  // Tufted backrest cushions + gold buttons
  for (let cx = 236; cx <= 370; cx += 44) {
    outlinedRect(ctx, cx, 142, 40, 28, '#991b1b', '#450a0a', '#dc2626');
    rect(ctx, cx + 19, 154, 3, 3, '#fbbf24');
  }
  // Rolled armrests & seat cushions
  outlinedRect(ctx, 214, 154, 16, 40, '#7f1d1d', OUTLINE, '#dc2626');
  outlinedRect(ctx, 404, 154, 16, 40, '#7f1d1d', OUTLINE, '#dc2626');
  outlinedRect(ctx, 230, 170, 174, 22, '#b91c1c', OUTLINE, '#ef4444');
  // Velvet throw pillows
  outlinedRect(ctx, 236, 156, 20, 16, '#fbbf24', OUTLINE, '#fef08a');
  outlinedRect(ctx, 378, 156, 20, 16, '#fbbf24', OUTLINE, '#fef08a');

  // Low Mahogany & Marble Porcelain Tea Table (in front of sofa)
  outlinedRect(ctx, 262, 200, 110, 22, '#f8fafc', '#78350f', '#ffffff');
  rect(ctx, 268, 222, 6, 10, '#5c2d20');
  rect(ctx, 360, 222, 6, 10, '#5c2d20');
  // Blue-and-white porcelain teapot & teacups
  outlinedRect(ctx, 306, 192, 16, 12, '#f8fafc', OUTLINE, '#ffffff');
  rect(ctx, 309, 196, 10, 4, '#2563eb');
  rect(ctx, 322, 194, 4, 4, '#f8fafc'); // spout
  outlinedRect(ctx, 284, 197, 9, 7, '#f8fafc', OUTLINE);
  rect(ctx, 286, 200, 5, 2, '#2563eb');
  outlinedRect(ctx, 336, 197, 9, 7, '#f8fafc', OUTLINE);
  rect(ctx, 338, 200, 5, 2, '#2563eb');
}

function drawMansionLivingStageLive(ctx: CanvasRenderingContext2D, time: number): void {
  // 60 FPS twinkling stars strictly in upper arch window (above staircase banister y < 74)
  rect(ctx, 24, 26, 60, 44, '#1e293b');
  drawStarField(ctx, 24, 26, 60, 44, 10, time, 61);
  rect(ctx, 52, 26, 4, 44, '#b45309');
  rect(ctx, 24, 52, 60, 4, '#b45309');

  // 60 FPS crystal chandelier candle flame & prism twinkle
  for (let dx = -36; dx <= 36; dx += 12) {
    const flicker = 0.72 + 0.28 * Math.sin(time * 7 + dx);
    rect(ctx, 320 + dx - 1, 18, 3, 4, `rgba(253,224,71,${flicker.toFixed(2)})`);
    rect(ctx, 320 + dx, 44, 2, 7, `rgba(255,255,255,${flicker.toFixed(2)})`);
  }

  // 60 FPS roaring hearth fire, warm floor bounce & rising embers
  rect(ctx, 495, 125, 80, 57, '#1c1917');
  rect(ctx, 498, 182, 74, 8, '#57534e');
  const f1 = Math.sin(time * 9) * 3;
  const f2 = Math.cos(time * 12) * 3;
  drawLayeredHalo(ctx, 535, 174, 96, 64, 251, 146, 60, 0.3, 4);
  drawLayeredHalo(ctx, 535, 220, 88, 30, 251, 146, 60, 0.16, 3);
  outlinedRect(ctx, 512, 154 + f1 * 0.4, 46, 28, '#dc2626', '#7f1d1d');
  rect(ctx, 520, 158 + f2 * 0.5, 30, 24, '#f97316');
  rect(ctx, 527, 165 - f1 * 0.4, 16, 16, '#fde047');
  rect(ctx, 532, 171, 6, 9, '#fffbeb');
  for (let i = 0; i < 5; i++) {
    const ey = 172 - ((time * 24 + i * 11) % 38);
    const ex = 524 + i * 6 + Math.sin(time * 5 + i) * 4;
    rect(ctx, ex, ey, 2, 2, '#fde047');
  }

  // 60 FPS delicate rising porcelain tea steam pixels
  for (let i = 0; i < 3; i++) {
    const sy = 190 - ((time * 12 + i * 6) % 16);
    const sx = 313 + Math.sin(time * 3 + i) * 3;
    rect(ctx, sx, sy, 2, 2, 'rgba(255,255,255,0.65)');
  }
}

function drawAtticGuestroomStage(ctx: CanvasRenderingContext2D, time: number): void {
  // Cold neglected slate-blue attic wall with damp patches & taped peeling wallpaper
  rect(ctx, 0, 0, STAGE_W, 198, '#232938');
  for (let x = 0; x < STAGE_W; x += 22) {
    rect(ctx, x, 0, 8, 198, '#283042');
  }
  // Damp stains & patched wallpaper squares
  rect(ctx, 134, 112, 46, 34, 'rgba(15,23,42,0.45)');
  rect(ctx, 378, 86, 52, 28, 'rgba(15,23,42,0.38)');
  outlinedRect(ctx, 146, 98, 28, 22, '#3b4252', '#1e293b');
  rect(ctx, 144, 96, 8, 3, '#cbd5e1'); // masking tape
  rect(ctx, 168, 117, 8, 3, '#cbd5e1');
  outlinedRect(ctx, 392, 128, 24, 20, '#334155', '#1e293b');
  rect(ctx, 390, 126, 7, 3, '#cbd5e1');

  // Slanted Wooden Attic Rafters & Ceiling Beams
  ctx.fillStyle = '#1f161d';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(148, 0);
  ctx.lineTo(0, 108);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(STAGE_W, 0);
  ctx.lineTo(STAGE_W - 148, 0);
  ctx.lineTo(STAGE_W, 108);
  ctx.closePath();
  ctx.fill();
  // Diagonal heavy timber rafters
  const drawRafter = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = '#3f2a24';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  drawRafter(0, 108, 152, 0);
  drawRafter(STAGE_W, 108, STAGE_W - 152, 0);
  outlinedRect(ctx, 0, 0, STAGE_W, 14, '#36231e', OUTLINE, '#543830');
  // Baseboard
  rect(ctx, 0, 193, STAGE_W, 6, '#3b2c27');

  // Dusty Worn Wooden Floorboards
  drawWoodFloor(ctx, 199, '#2e2529', '#271f23', '#161114');

  // Dusty Skylight Window + Sweeping Moonlight Beam (drawLayeredCone)
  outlinedRect(ctx, 232, 20, 134, 74, '#090e21', '#4a352c', '#6b4e42');
  drawStarField(ctx, 238, 25, 122, 64, 18, time, 77);
  // Cold pale moon in skylight
  drawLayeredHalo(ctx, 326, 46, 22, 22, 186, 230, 253, 0.28, 3);
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(326, 46, 9, 0, Math.PI * 2);
  ctx.fill();
  // Skylight mullions & dusty corner cobweb lines
  rect(ctx, 297, 20, 4, 74, '#4a352c');
  rect(ctx, 232, 55, 134, 4, '#4a352c');
  ctx.strokeStyle = 'rgba(203,213,225,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(234, 22);
  ctx.lineTo(256, 22);
  ctx.moveTo(234, 22);
  ctx.lineTo(234, 42);
  ctx.moveTo(234, 32);
  ctx.lineTo(246, 22);
  ctx.stroke();

  // Slanted Moonlight Cone Beam + Drifting Dust Motes
  drawLayeredCone(ctx, 298, 94, 58, 296, 126, 147, 197, 253, 0.16, 4);
  for (let i = 0; i < 16; i++) {
    const mx = 216 + ((hash1(i * 23) * 164 + Math.sin(time * 0.9 + i) * 14) % 164);
    const my = 104 + ((hash1(i * 41) * 170 + time * 7) % 170);
    const alpha = 0.25 + 0.45 * Math.sin(time * 2.2 + i);
    rect(ctx, mx, my, 2, 2, `rgba(224,242,254,${alpha.toFixed(2)})`);
  }

  // Tiny Narrow Wooden Bed (left)
  outlinedRect(ctx, 20, 144, 114, 60, '#4a3228', OUTLINE, '#6b493b');
  outlinedRect(ctx, 18, 130, 12, 74, '#5c3f32', OUTLINE, '#825b49'); // wooden headboard
  outlinedRect(ctx, 32, 152, 24, 16, '#e2e8f0', OUTLINE, '#ffffff'); // flat pillow
  outlinedRect(ctx, 56, 152, 74, 44, '#475569', OUTLINE, '#64748b'); // thin slate blanket
  // Sewn cloth patch on blanket
  outlinedRect(ctx, 84, 164, 16, 14, '#64748b', '#334155');
  rect(ctx, 88, 168, 8, 2, '#94a3b8');

  // Old Cardboard Storage Boxes (far right corner)
  outlinedRect(ctx, 562, 152, 58, 46, '#78563a', OUTLINE, '#9c7350');
  rect(ctx, 564, 168, 54, 4, '#5c3f28');
  outlinedRect(ctx, 572, 122, 42, 30, '#8c6645', OUTLINE, '#b0845c');
  rect(ctx, 584, 122, 16, 6, '#cbd5e1'); // packing tape

  // Scuffed Wooden Desk with Flickering Desk Lamp & Hidden Glowing Evidence Notebook
  outlinedRect(ctx, 412, 140, 136, 58, '#4a332a', OUTLINE, '#6b4b3e');
  outlinedRect(ctx, 406, 134, 148, 9, '#5e4236', OUTLINE, '#825d4d');
  // Flickering brass desk lamp
  const lampFlicker =
    Math.sin(time * 27) > 0.88 ? 0.42 : 0.82 + 0.18 * Math.sin(time * 4.5);
  outlinedRect(ctx, 424, 124, 18, 10, '#475569', OUTLINE, '#94a3b8');
  rect(ctx, 431, 104, 3, 20, '#94a3b8');
  rect(ctx, 431, 102, 14, 3, '#94a3b8');
  outlinedRect(ctx, 438, 102, 18, 10, '#d97706', OUTLINE, '#fde047');
  drawLayeredHalo(ctx, 448, 118, 54 * lampFlicker, 42 * lampFlicker, 251, 191, 36, 0.28 * lampFlicker, 4);
  drawLayeredCone(ctx, 447, 112, 8, 148, 36, 254, 240, 138, 0.22 * lampFlicker, 3);

  // Hidden Glowing Evidence Notebook (hero clue on desk!)
  const cluePulse = 0.65 + 0.35 * Math.sin(time * 4.2);
  drawLayeredHalo(ctx, 502, 128, 30 + cluePulse * 8, 20 + cluePulse * 4, 56, 189, 248, 0.32, 3);
  drawLayeredHalo(ctx, 502, 128, 18, 12, 251, 191, 36, 0.28, 2);
  outlinedRect(ctx, 484, 120, 36, 14, '#7f1d1d', '#fbbf24', '#b91c1c');
  rect(ctx, 488, 122, 28, 10, '#fef9c3'); // glowing pages peeking out
  rect(ctx, 491, 125, 18, 2, '#0284c7');
  rect(ctx, 491, 129, 14, 2, '#dc2626');
  // Floating tiny sparkle pixels above evidence notebook
  const spY = 112 - Math.sin(time * 5) * 4;
  rect(ctx, 501, spY, 2, 2, '#fef08a');
  rect(ctx, 514, spY + 4, 2, 2, '#38bdf8');

  // Faded small frayed rug on floor
  outlinedRect(ctx, 214, 258, 146, 40, '#334155', '#1e293b', '#475569');
  rect(ctx, 224, 266, 126, 24, '#3f4b5e');
}

function drawBoardroomGlassStage(
  ctx: CanvasRenderingContext2D,
  time: number,
  screenDisplayText?: string,
  projectorRevealed?: boolean,
  activeFx?: string
): void {
  // Panoramic Skyscraper Dusk-to-Night City Skyline Gradient
  const skyBands = ['#090d1f', '#131838', '#231f4d', '#4c1d57', '#882848', '#c2543a'];
  for (let i = 0; i < skyBands.length; i++) {
    rect(ctx, 0, i * 33, STAGE_W, 35, skyBands[i]);
  }
  drawStarField(ctx, 6, 8, STAGE_W - 12, 90, 26, time, 103);

  // Distant & Midground Animated Twinkling Skyscrapers
  const towers = [
    { x: 6, w: 46, h: 126, spire: true },
    { x: 56, w: 58, h: 156, spire: false },
    { x: 118, w: 44, h: 112, spire: false },
    { x: 168, w: 62, h: 142, spire: true },
    { x: 422, w: 56, h: 148, spire: true },
    { x: 484, w: 48, h: 118, spire: false },
    { x: 536, w: 62, h: 162, spire: true },
    { x: 602, w: 36, h: 132, spire: false },
  ];
  for (let idx = 0; idx < towers.length; idx++) {
    const t = towers[idx];
    const topY = 198 - t.h;
    outlinedRect(ctx, t.x, topY, t.w, t.h, '#0f172a', '#020617', '#1e293b');
    if (t.spire) {
      const sx = t.x + Math.floor(t.w / 2);
      rect(ctx, sx, topY - 18, 2, 18, '#475569');
      // Blinking red aviation beacon
      if (Math.floor(time * 2 + idx) % 2 === 0) {
        drawLayeredHalo(ctx, sx + 1, topY - 19, 8, 8, 239, 68, 68, 0.45, 2);
        rect(ctx, sx, topY - 20, 2, 2, '#f87171');
      }
    }
    // Twinkling office lights
    for (let wy = topY + 10; wy < 188; wy += 12) {
      for (let wx = t.x + 6; wx < t.x + t.w - 8; wx += 10) {
        const seed = hash1(wx * 11 + wy * 17);
        if (seed > 0.46) {
          const tw = 0.55 + 0.45 * Math.sin(time * (1.2 + (wx % 3)) + seed * 10);
          const col =
            seed > 0.82
              ? `rgba(56,189,248,${tw.toFixed(2)})`
              : `rgba(253,224,71,${tw.toFixed(2)})`;
          rect(ctx, wx, wy, 5, 6, col);
        }
      }
    }
  }

  // Panoramic Floor-to-Ceiling Glass Window Mullions & Sheen
  ctx.fillStyle = 'rgba(186,230,253,0.06)';
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.lineTo(92, 0);
  ctx.lineTo(36, 198);
  ctx.lineTo(0, 198);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(510, 0);
  ctx.lineTo(558, 0);
  ctx.lineTo(498, 198);
  ctx.lineTo(454, 198);
  ctx.closePath();
  ctx.fill();
  for (let mx = 0; mx <= STAGE_W; mx += 80) {
    rect(ctx, mx - 2, 0, 5, 198, '#1e293b');
    rect(ctx, mx, 0, 1, 198, '#475569');
  }
  rect(ctx, 0, 0, STAGE_W, 12, '#0f172a');
  rect(ctx, 0, 190, STAGE_W, 10, '#334155');

  // Glossy Dark Obsidian-Slate Executive Floor
  rect(ctx, 0, 199, STAGE_W, STAGE_H - 199, '#162033');
  for (let py = 200; py < STAGE_H; py += 24) {
    rect(ctx, 0, py, STAGE_W, 1, '#24344d');
    const shift = ((py / 24) % 2) * 32;
    for (let px = shift; px < STAGE_W; px += 64) {
      rect(ctx, px, py, 1, 24, '#1e2c42');
    }
  }
  // Subtle skyline sunset reflection on floor
  drawLayeredHalo(ctx, 320, 232, 200, 38, 56, 189, 248, 0.14, 3);

  // Giant Interactive Equity LED Screen (Center Wall — live reveal just like banquet_hall!)
  const revealed = Boolean(projectorRevealed || activeFx === 'projector_reveal');
  outlinedRect(ctx, 160, 16, 320, 132, '#0f172a', '#fbbf24', '#334155');
  if (revealed) {
    drawLayeredHalo(ctx, 320, 82, 205, 98, 56, 189, 248, 0.32, 4);
    drawLayeredHalo(ctx, 320, 82, 140, 68, 251, 191, 36, 0.18, 3);
    rect(ctx, 168, 24, 304, 116, '#071a33');
    rect(ctx, 168, 24, 304, 22, '#991b1b');
    drawPixelTextOutlined(ctx, '★ 昭盛集团股权实况 · 最终控股揭晓 ★', 320, 35, '#fef08a', 10, 'center', '#450a0a');
    for (let sy = 50; sy < 138; sy += 4) {
      rect(ctx, 168, sy, 304, 1, 'rgba(56,189,248,0.14)');
    }
    // Live animated equity bar chart along bottom of LED screen
    const barPulse = 0.85 + 0.15 * Math.sin(time * 4);
    rect(ctx, 182, 118, 276, 14, '#0f294a');
    rect(ctx, 184, 120, Math.round(168 * barPulse), 10, '#fbbf24');
    rect(ctx, 356, 120, 62, 10, '#38bdf8');
    rect(ctx, 422, 120, 34, 10, '#f43f5e');
    // Screen display text
    const display = screenDisplayText || '控股股东变更生效 · 51% 绝对控股！';
    const lines = display.split('\n');
    if (lines.length === 1) {
      drawPixelTextOutlined(ctx, lines[0], 320, 82, '#fef08a', display.length > 16 ? 12 : 15, 'center', '#082f49');
    } else {
      drawPixelTextOutlined(ctx, lines[0], 320, 69, '#7dd3fc', 11, 'center', '#082f49');
      drawPixelTextOutlined(ctx, lines[1], 320, 92, '#fef08a', 14, 'center', '#082f49');
    }
    if (Math.floor(time * 4) % 2 === 0) {
      rect(ctx, 176, 31, 6, 6, '#fef08a');
    }
  } else {
    rect(ctx, 168, 24, 304, 116, '#0f172a');
    rect(ctx, 174, 30, 292, 104, '#172554');
    // Subtle corporate grid lines
    for (let gx = 188; gx < 462; gx += 28) {
      rect(ctx, gx, 30, 1, 104, 'rgba(56,189,248,0.1)');
    }
    rect(ctx, 212, 54, 216, 2, '#fbbf24');
    rect(ctx, 212, 104, 216, 2, '#fbbf24');
    drawPixelTextOutlined(ctx, '★ 昭盛集团董事局', 320, 74, '#fef08a', 16, 'center', '#1e1b4b');
    drawPixelTextOutlined(ctx, 'ZHAOSHENG HOLDINGS · BOARDROOM', 320, 94, '#93c5fd', 8, 'center', '#0f172a');
  }

  // Long Polished Mahogany Conference Table + Executive Chairs
  for (let cx = 148; cx <= 468; cx += 64) {
    outlinedRect(ctx, cx, 154, 30, 24, '#1e293b', OUTLINE, '#475569'); // leather chair backs
  }
  outlinedRect(ctx, 110, 172, 420, 42, '#5c261b', OUTLINE, '#9a4431');
  rect(ctx, 118, 177, 404, 5, 'rgba(255,237,213,0.22)'); // polished tabletop gloss stripe
  rect(ctx, 140, 214, 14, 14, '#36140e');
  rect(ctx, 486, 214, 14, 14, '#36140e');
  // Conference folders, water glasses & table microphones
  for (let mx = 164; mx <= 476; mx += 78) {
    outlinedRect(ctx, mx - 12, 184, 24, 14, '#1e3a8a', OUTLINE, '#3b82f6'); // legal dossier
    rect(ctx, mx + 18, 186, 5, 7, '#bae6fd'); // water glass
    rect(ctx, mx - 20, 182, 2, 8, '#cbd5e1'); // mic stem
    rect(ctx, mx - 21, 180, 4, 3, '#ef4444'); // mic tip
  }
}

function drawCrystalBallroomStage(
  ctx: CanvasRenderingContext2D,
  time: number,
  screenDisplayText?: string,
  projectorRevealed?: boolean,
  activeFx?: string
): void {
  // Deep Midnight-Violet & Champagne-Gold Opulent Gala Hall
  rect(ctx, 0, 0, STAGE_W, 198, '#190e30');
  for (let x = 0; x < STAGE_W; x += 28) {
    rect(ctx, x, 0, 12, 198, '#21133e');
  }
  // Champagne-gold architectural arches along back wall
  for (let ax = 48; ax < STAGE_W; ax += 116) {
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(ax + 44, 72, 42, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ax + 44, 72, 38, Math.PI, 0);
    ctx.stroke();
    outlinedRect(ctx, ax, 72, 10, 126, '#b45309', OUTLINE, '#fde68a');
    outlinedRect(ctx, ax + 78, 72, 10, 126, '#b45309', OUTLINE, '#fde68a');
  }

  // Mirror-Polished Midnight-Marble Dancefloor with Gold Filigree Grid
  rect(ctx, 0, 198, STAGE_W, STAGE_H - 198, '#20123d');
  for (let py = 200; py < STAGE_H; py += 22) {
    const row = Math.floor((py - 200) / 22);
    for (let px = 0; px < STAGE_W; px += 32) {
      const col = Math.floor(px / 32);
      if ((row + col) % 2 === 0) {
        rect(ctx, px, py, 32, 22, '#29174d');
      }
      rect(ctx, px, py, 32, 1, 'rgba(251,191,36,0.16)');
    }
  }
  drawLayeredHalo(ctx, 320, 260, 180, 46, 253, 224, 71, 0.14, 3);

  // Cascading Pixel Crystal Chandeliers (left & right) with Twinkling Sparkles
  const drawCrystalChandelier = (cx: number) => {
    rect(ctx, cx - 2, 0, 4, 18, '#fbbf24');
    outlinedRect(ctx, cx - 42, 18, 84, 7, '#f59e0b', OUTLINE, '#fef9c3');
    outlinedRect(ctx, cx - 30, 25, 60, 7, '#bae6fd', OUTLINE, '#ffffff');
    outlinedRect(ctx, cx - 18, 32, 36, 7, '#e0f2fe', OUTLINE, '#ffffff');
    outlinedRect(ctx, cx - 6, 39, 12, 9, '#fef08a', OUTLINE, '#ffffff');
    drawLayeredHalo(ctx, cx, 36, 84, 54, 254, 240, 138, 0.28, 4);
    drawLayeredHalo(ctx, cx, 36, 52, 34, 186, 230, 253, 0.22, 3);
    // Cascading crystal pendants & twinkling cross-sparkles
    for (let dx = -34; dx <= 34; dx += 11) {
      const drop = 8 + (34 - Math.abs(dx)) * 0.3;
      const tw = 0.5 + 0.5 * Math.sin(time * 7 + dx * 0.7);
      rect(ctx, cx + dx, 25, 2, drop, `rgba(224,242,254,${tw.toFixed(2)})`);
      if (tw > 0.8) {
        rect(ctx, cx + dx - 2, 25 + drop, 6, 1, '#ffffff');
        rect(ctx, cx + dx, 23 + drop, 2, 5, '#ffffff');
      }
    }
  };
  drawCrystalChandelier(92);
  drawCrystalChandelier(548);

  // Giant Live Gala LED Screen (Center Wall — screenDisplayText + projectorRevealed)
  const revealed = Boolean(projectorRevealed || activeFx === 'projector_reveal');
  outlinedRect(ctx, 164, 18, 312, 128, '#1e1b4b', '#fde68a', '#6366f1');
  if (revealed) {
    drawLayeredHalo(ctx, 320, 82, 200, 96, 192, 132, 252, 0.3, 4);
    drawLayeredHalo(ctx, 320, 82, 140, 68, 253, 224, 71, 0.22, 3);
    rect(ctx, 172, 26, 296, 112, '#0c1636');
    rect(ctx, 172, 26, 296, 22, '#7e22ce');
    drawPixelTextOutlined(ctx, '◆ 昭盛钻石盛典直播 · 全场见证 ◆', 320, 37, '#fef08a', 10, 'center', '#2e1065');
    for (let sy = 52; sy < 136; sy += 4) {
      rect(ctx, 172, sy, 296, 1, 'rgba(192,132,252,0.16)');
    }
    const display = screenDisplayText || '真千金华丽归位 · 全场掌声雷动！';
    const lines = display.split('\n');
    if (lines.length === 1) {
      drawPixelTextOutlined(ctx, lines[0], 320, 90, '#fef08a', display.length > 16 ? 12 : 15, 'center', '#1e1b4b');
    } else {
      drawPixelTextOutlined(ctx, lines[0], 320, 76, '#e9d5ff', 11, 'center', '#1e1b4b');
      drawPixelTextOutlined(ctx, lines[1], 320, 100, '#fef08a', 14, 'center', '#1e1b4b');
    }
    if (Math.floor(time * 4) % 2 === 0) {
      rect(ctx, 180, 33, 6, 6, '#f43f5e');
    }
  } else {
    rect(ctx, 172, 26, 296, 112, '#24124a');
    rect(ctx, 178, 32, 284, 100, '#311a63');
    drawPixelTextOutlined(ctx, '◆ 昭盛钻石水晶盛典 ◆', 320, 70, '#fef08a', 15, 'center', '#1e1b4b');
    drawPixelTextOutlined(ctx, 'DIAMOND CRYSTAL GALA · LIVE', 320, 98, '#ddd6fe', 9, 'center', '#1e1b4b');
  }

  // Grand Gala Stage + Illuminated Footlights
  outlinedRect(ctx, 134, 158, 372, 46, '#3b1c6e', '#fbbf24', '#6d28d9');
  rect(ctx, 134, 196, 372, 8, '#f59e0b');
  for (let fx = 152; fx <= 488; fx += 34) {
    drawLayeredHalo(ctx, fx, 196, 12, 6, 254, 240, 138, 0.32, 2);
    rect(ctx, fx - 2, 194, 4, 3, '#fef9c3');
  }

  // Floral Pillars (Left & Right)
  const drawFloralPillar = (px: number) => {
    outlinedRect(ctx, px, 72, 26, 126, '#f8fafc', OUTLINE, '#ffffff');
    rect(ctx, px + 5, 76, 4, 118, '#e2e8f0');
    rect(ctx, px + 17, 76, 4, 118, '#e2e8f0');
    outlinedRect(ctx, px - 4, 66, 34, 8, '#fbbf24', OUTLINE, '#fef08a');
    outlinedRect(ctx, px - 4, 190, 34, 10, '#fbbf24', OUTLINE, '#fef08a');
    // Wrapping pixel rose garland
    const flowers = [
      [px + 3, 94, '#f472b6'],
      [px + 13, 104, '#fda4af'],
      [px + 6, 122, '#fbcfe8'],
      [px + 16, 136, '#f43f5e'],
      [px + 5, 154, '#f472b6'],
      [px + 14, 168, '#fda4af'],
    ] as const;
    for (const [fx, fy, fc] of flowers) {
      rect(ctx, fx - 2, fy + 2, 9, 4, '#16a34a');
      outlinedRect(ctx, fx, fy, 6, 6, fc, OUTLINE, '#ffffff');
    }
  };
  drawFloralPillar(22);
  drawFloralPillar(592);
  // Foreground crystal champagne towers are rendered dynamically in Layer 3 via getStageDepthProps for true Y-sorting!
}

function drawSupermarketRushStage(ctx: CanvasRenderingContext2D, time: number): void {
  // Industrial Wholesale Hypermarket Ceiling & Back Wall
  rect(ctx, 0, 0, STAGE_W, 198, '#1e293b');
  // Steel roof trusses
  for (let tx = 0; tx < STAGE_W; tx += 64) {
    rect(ctx, tx, 0, 4, 34, '#334155');
    rect(ctx, tx, 28, 64, 4, '#334155');
  }
  // Glowing Fluorescent Ceiling Light Tubes
  const lightXs = [68, 196, 444, 572];
  for (const lx of lightXs) {
    outlinedRect(ctx, lx - 36, 10, 72, 6, '#e0f2fe', '#475569', '#ffffff');
    drawLayeredHalo(ctx, lx, 16, 62, 26, 224, 242, 254, 0.24, 3);
    drawLayeredCone(ctx, lx, 16, 28, 180, 72, 224, 242, 254, 0.08, 3);
  }

  // Polished Warehouse Concrete Floor with Yellow-Black Safety Lane Stripes
  rect(ctx, 0, 198, STAGE_W, STAGE_H - 198, '#cbd5e1');
  for (let py = 200; py < STAGE_H; py += 26) {
    rect(ctx, 0, py, STAGE_W, 1, '#94a3b8');
  }
  // Center aisle yellow safety guidelines
  rect(ctx, 212, 198, 6, STAGE_H - 198, '#facc15');
  rect(ctx, 422, 198, 6, STAGE_H - 198, '#facc15');
  for (let sy = 204; sy < STAGE_H; sy += 24) {
    rect(ctx, 212, sy, 6, 10, '#1e293b');
    rect(ctx, 422, sy, 6, 10, '#1e293b');
  }

  // Helper: Towering Steel Warehouse Rack filled with Canned Food, Water, Rice Sacks & Medkits
  const drawWarehouseShelf = (sx: number, sw: number, variant: 'food' | 'med' | 'mix') => {
    outlinedRect(ctx, sx, 46, sw, 154, '#334155', OUTLINE, '#475569');
    rect(ctx, sx + 4, 50, sw - 8, 146, '#1e293b');
    // 4 orange steel shelf beams
    const shelfYs = [86, 124, 162, 194];
    for (let r = 0; r < shelfYs.length; r++) {
      const sy = shelfYs[r];
      outlinedRect(ctx, sx + 2, sy, sw - 4, 6, '#ea580c', OUTLINE, '#fb923c');
      // Stock goods densely along each shelf
      for (let gx = sx + 8; gx < sx + sw - 20; gx += 22) {
        if (variant === 'food' || (variant === 'mix' && r % 2 === 0)) {
          if (r === 0 || r === 2) {
            // Colorful stacked canned food
            const canCol = (gx + r) % 3 === 0 ? '#ef4444' : (gx + r) % 3 === 1 ? '#f59e0b' : '#2563eb';
            outlinedRect(ctx, gx, sy - 16, 16, 15, canCol, OUTLINE, '#fef08a');
            rect(ctx, gx + 2, sy - 11, 12, 5, '#f8fafc');
            outlinedRect(ctx, gx + 2, sy - 27, 12, 11, '#dc2626', OUTLINE, '#fca5a5');
          } else {
            // Plump cream rice sacks
            outlinedRect(ctx, gx - 1, sy - 22, 19, 21, '#fef3c7', OUTLINE, '#ffffff');
            rect(ctx, gx + 3, sy - 14, 11, 6, '#dc2626');
          }
        } else {
          if (r === 0 || r === 2) {
            // Shrink-wrapped cyan bottled water cases
            outlinedRect(ctx, gx, sy - 22, 18, 21, '#38bdf8', OUTLINE, '#bae6fd');
            rect(ctx, gx + 3, sy - 19, 4, 15, '#e0f2fe');
            rect(ctx, gx + 10, sy - 19, 4, 15, '#e0f2fe');
            rect(ctx, gx, sy - 11, 18, 3, '#0284c7');
          } else {
            // White Emergency Medkit Boxes with crisp red cross
            outlinedRect(ctx, gx, sy - 20, 18, 19, '#f8fafc', OUTLINE, '#ffffff');
            rect(ctx, gx + 7, sy - 16, 4, 11, '#ef4444');
            rect(ctx, gx + 3, sy - 12, 12, 4, '#ef4444');
          }
        }
      }
    }
    // Vertical steel uprights
    rect(ctx, sx, 46, 5, 154, '#64748b');
    rect(ctx, sx + sw - 5, 46, 5, 154, '#64748b');
  };
  drawWarehouseShelf(12, 196, 'food');
  drawWarehouseShelf(234, 172, 'mix');
  drawWarehouseShelf(432, 196, 'med');

  // Neon Aisle Signs: A1 粮油罐头 & A2 净水急救
  const drawAisleSign = (cx: number, text: string, bg: string, border: string, glowRgb: [number, number, number]) => {
    rect(ctx, cx - 28, 14, 2, 14, '#64748b');
    rect(ctx, cx + 26, 14, 2, 14, '#64748b');
    drawLayeredHalo(ctx, cx, 36, 62, 18, glowRgb[0], glowRgb[1], glowRgb[2], 0.28, 3);
    outlinedRect(ctx, cx - 54, 24, 108, 22, bg, border, '#ffffff');
    drawPixelTextOutlined(ctx, text, cx, 35, '#ffffff', 11, 'center', OUTLINE);
  };
  drawAisleSign(110, 'A1 粮油罐头', '#14532d', '#4ade80', [74, 222, 128]);
  drawAisleSign(530, 'A2 净水急救', '#0c4a6e', '#38bdf8', [56, 189, 248]);

  // Urgency 72-Hour Apocalypse Countdown Clock (center top)
  const alertPulse = 0.65 + 0.35 * Math.sin(time * 6);
  drawLayeredHalo(ctx, 320, 32, 78, 26, 239, 68, 68, 0.32 * alertPulse, 3);
  outlinedRect(ctx, 250, 12, 140, 38, '#090d16', '#ef4444', '#450a0a');
  drawPixelTextOutlined(ctx, '[!] 极寒倒计时 [!]', 320, 22, '#fca5a5', 8, 'center', '#450a0a');
  const secLeft = Math.max(0, 59 - (Math.floor(time) % 60));
  const clockStr = `71:59:${secLeft < 10 ? '0' : ''}${secLeft}`;
  drawPixelTextOutlined(ctx, clockStr, 320, 38, '#fef08a', 13, 'center', '#7f1d1d');

  // Overflowing Pixel Shopping Carts (foreground left & right)
  const drawCart = (cx: number, cy: number, flip = 1) => {
    // Overflowing supplies inside basket
    outlinedRect(ctx, cx + 6, cy - 16, 18, 16, '#38bdf8', OUTLINE, '#bae6fd'); // water case
    outlinedRect(ctx, cx + 22, cy - 14, 16, 14, '#fef3c7', OUTLINE, '#ffffff'); // rice bag
    outlinedRect(ctx, cx + 36, cy - 12, 12, 12, '#ef4444', OUTLINE, '#fca5a5'); // cans
    // Wire mesh cart basket
    outlinedRect(ctx, cx, cy - 4, 54, 24, 'rgba(203,213,225,0.55)', '#475569', '#f8fafc');
    for (let gx = cx + 8; gx < cx + 50; gx += 8) {
      rect(ctx, gx, cy - 4, 2, 24, '#64748b');
    }
    rect(ctx, cx, cy + 6, 54, 2, '#64748b');
    // Red plastic push handle
    const hx = flip > 0 ? cx - 8 : cx + 52;
    outlinedRect(ctx, hx, cy - 10, 10, 5, '#dc2626', OUTLINE, '#f87171');
    // Cart legs & wheels
    rect(ctx, cx + 6, cy + 20, 42, 3, '#475569');
    outlinedRect(ctx, cx + 8, cy + 23, 7, 7, '#1e293b', OUTLINE, '#94a3b8');
    outlinedRect(ctx, cx + 38, cy + 23, 7, 7, '#1e293b', OUTLINE, '#94a3b8');
  };
  drawCart(34, 294, 1);
  drawCart(548, 294, -1);
}

function drawHomesteadYardStageBase(ctx: CanvasRenderingContext2D, time: number): void {
  // Ominous Fog Ridge Overcast Sky
  const skyBands = ['#0f172a', '#1e293b', '#2b394e', '#3c4c63'];
  for (let i = 0; i < skyBands.length; i++) {
    rect(ctx, 0, i * 42, STAGE_W, 44, skyBands[i]);
  }
  // Distant Fog Ridge Pine Silhouette
  for (let px = 0; px < STAGE_W; px += 26) {
    const h = 34 + Math.floor(hash1(px * 7) * 32);
    ctx.fillStyle = '#182234';
    ctx.beginPath();
    ctx.moveTo(px - 10, 168);
    ctx.lineTo(px + 12, 168 - h);
    ctx.lineTo(px + 34, 168);
    ctx.closePath();
    ctx.fill();
  }

  // Ominous Dark Misty Perimeter Fence (background right)
  rect(ctx, 370, 96, 270, 104, '#334155');
  for (let bx = 370; bx < STAGE_W; bx += 20) {
    rect(ctx, bx, 96, 1, 104, '#1e293b');
  }
  // Barbed wire coils on perimeter wall
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.5;
  for (let wx = 376; wx < STAGE_W - 8; wx += 18) {
    ctx.beginPath();
    ctx.arc(wx + 8, 92, 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Courtyard Rugged Flagstone Ground
  rect(ctx, 0, 198, STAGE_W, STAGE_H - 198, '#556070');
  for (let py = 200; py < STAGE_H; py += 22) {
    rect(ctx, 0, py, STAGE_W, 1, '#3b4452');
    const shift = ((py / 22) % 2) * 26;
    for (let px = shift; px < STAGE_W; px += 52) {
      rect(ctx, px, py, 1, 22, '#3b4452');
    }
  }

  // Sturdy 3-Story Reinforced Old Homestead Stone & Brick Facade (left-center)
  // Pitched dark slate roof
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.moveTo(14, 52);
  ctx.lineTo(196, 12);
  ctx.lineTo(378, 52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(20, 50);
  ctx.lineTo(196, 16);
  ctx.lineTo(372, 50);
  ctx.closePath();
  ctx.fill();
  // Chimney with cozy warm smoke puffs
  outlinedRect(ctx, 74, 10, 18, 30, '#64748b', OUTLINE, '#94a3b8');
  for (let i = 0; i < 4; i++) {
    const sy = 8 - ((time * 10 + i * 7) % 20);
    const sx = 82 + i * 5 + Math.sin(time * 2 + i) * 3;
    rect(ctx, sx, sy, 6, 4, 'rgba(203,213,225,0.45)');
  }
  // 3-story brick & reinforced concrete facade
  outlinedRect(ctx, 28, 50, 336, 148, '#7c4335', OUTLINE, '#9e5745');
  // Brick rows texture
  for (let by = 60; by < 194; by += 12) {
    rect(ctx, 30, by, 332, 1, 'rgba(40,18,12,0.35)');
  }
  // Reinforced steel-grey concrete floor slabs & corner pilasters
  outlinedRect(ctx, 24, 50, 18, 148, '#64748b', OUTLINE, '#94a3b8');
  outlinedRect(ctx, 350, 50, 18, 148, '#64748b', OUTLINE, '#94a3b8');
  rect(ctx, 28, 98, 336, 5, '#475569');
  rect(ctx, 28, 146, 336, 5, '#475569');

  // Warm Glowing House Windows (3 floors) with Steel Storm Shutters
  const winCols = [64, 152, 244, 304];
  const winRows = [62, 110];
  for (const wy of winRows) {
    for (const wx of winCols) {
      outlinedRect(ctx, wx - 5, wy, 5, 28, '#334155', OUTLINE); // left steel shutter
      outlinedRect(ctx, wx + 32, wy, 5, 28, '#334155', OUTLINE); // right steel shutter
      outlinedRect(ctx, wx, wy, 32, 28, '#fef08a', '#334155', '#ffffff');
      rect(ctx, wx + 15, wy, 2, 28, '#475569');
      rect(ctx, wx, wy + 13, 32, 2, '#475569');
      drawLayeredHalo(ctx, wx + 16, wy + 14, 28, 22, 251, 191, 36, 0.2, 3);
    }
  }
  // Ground-floor warm windows & heavy steel-reinforced front door
  outlinedRect(ctx, 64, 158, 36, 26, '#fde047', '#334155', '#ffffff');
  outlinedRect(ctx, 282, 158, 36, 26, '#fde047', '#334155', '#ffffff');
  outlinedRect(ctx, 168, 144, 52, 54, '#334155', OUTLINE, '#64748b');
  rect(ctx, 174, 152, 40, 4, '#94a3b8');
  rect(ctx, 174, 172, 40, 4, '#94a3b8');
  drawLayeredHalo(ctx, 194, 140, 26, 18, 254, 240, 138, 0.28, 3);
  outlinedRect(ctx, 189, 134, 10, 6, '#fef08a', OUTLINE);

  // Double-Layer Welded I-Beam Steel Security Gate (right side)
  outlinedRect(ctx, 412, 86, 184, 114, '#334155', OUTLINE, '#64748b');
  rect(ctx, 502, 86, 4, 114, '#0f172a'); // double gate seam
  // Crossed heavy welded I-beams & steel rivets
  outlinedRect(ctx, 418, 104, 172, 10, '#475569', OUTLINE, '#94a3b8');
  outlinedRect(ctx, 418, 164, 172, 10, '#475569', OUTLINE, '#94a3b8');
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(422, 110);
  ctx.lineTo(498, 168);
  ctx.moveTo(586, 110);
  ctx.lineTo(510, 168);
  ctx.stroke();
  for (let rx = 426; rx <= 582; rx += 16) {
    rect(ctx, rx, 107, 3, 3, '#cbd5e1');
    rect(ctx, rx, 167, 3, 3, '#cbd5e1');
  }
  outlinedRect(ctx, 464, 128, 80, 20, '#facc15', OUTLINE, '#fef08a');
  drawPixelTextOutlined(ctx, '雾岭安全堡垒', 504, 138, '#1e293b', 9, 'center', '#fef08a');

  // Stacked Wooden Supply Crates & Blue Water Barrels
  const drawCrate = (x: number, y: number, w: number, h: number, tag: string) => {
    outlinedRect(ctx, x, y, w, h, '#92400e', OUTLINE, '#b45309');
    rect(ctx, x + 4, y + 4, w - 8, h - 8, '#78350f');
    rect(ctx, x + 2, y + Math.floor(h / 2) - 1, w - 4, 2, '#b45309');
    drawPixelTextOutlined(ctx, tag, x + w / 2, y + h / 2, '#fef08a', 8, 'center', '#451a03');
  };
  drawCrate(18, 198, 42, 34, '粮');
  drawCrate(62, 204, 38, 28, '煤');
  drawCrate(30, 168, 34, 30, '急救');
  // Blue water barrels
  outlinedRect(ctx, 356, 176, 22, 28, '#0284c7', OUTLINE, '#38bdf8');
  rect(ctx, 356, 184, 22, 3, '#0369a1');
  outlinedRect(ctx, 380, 180, 22, 24, '#0284c7', OUTLINE, '#38bdf8');

  // Ominous Dark Misty Perimeter Ribbons drifting at top/right
  for (let i = 0; i < 5; i++) {
    const fx = ((i * 150 + time * (12 + i * 3)) % (STAGE_W + 140)) - 70;
    const fy = 66 + (i % 3) * 28;
    rect(ctx, fx, fy, 110, 10, 'rgba(148,163,184,0.14)');
  }
}

function drawHomesteadYardStageLive(ctx: CanvasRenderingContext2D, time: number): void {
  // 60 FPS Crackling Glowing Welding Sparks near the I-Beam Gate!
  const sparkBurst = Math.sin(time * 9) > 0.2;
  if (sparkBurst) {
    const sx = 504;
    const sy = 166;
    drawLayeredHalo(ctx, sx, sy, 26, 20, 251, 146, 60, 0.42, 3);
    drawLayeredHalo(ctx, sx, sy, 10, 10, 255, 255, 255, 0.65, 2);
    for (let i = 0; i < 8; i++) {
      const ang = hash1(i * 19 + Math.floor(time * 24)) * Math.PI * 2;
      const dist = 6 + hash1(i * 37 + Math.floor(time * 24)) * 22;
      rect(ctx, sx + Math.cos(ang) * dist, sy + Math.sin(ang) * dist, 2, 2, i % 2 === 0 ? '#fef08a' : '#fb923c');
    }
  }
}

function drawFortressRooftopStageBase(ctx: CanvasRenderingContext2D, time: number): void {
  // High-Altitude Misty Apocalyptic Dawn / Aurora Sky
  const skyBands = ['#0b132b', '#1c2541', '#2b4162', '#475569', '#64748b'];
  for (let i = 0; i < skyBands.length; i++) {
    rect(ctx, 0, i * 36, STAGE_W, 38, skyBands[i]);
  }
  // Shimmering Aurora / High-Altitude Sun Rays (drawLayeredCone)
  const auroraShift = Math.sin(time * 0.9) * 18;
  drawLayeredCone(ctx, 130 + auroraShift, 0, 44, 198, 130, 56, 189, 248, 0.14, 3);
  drawLayeredCone(ctx, 250 - auroraShift * 0.6, 0, 36, 198, 110, 52, 211, 153, 0.11, 3);
  drawLayeredCone(ctx, 84, 0, 26, 210, 96, 254, 240, 138, 0.12, 3);

  // Distant Misty Apocalyptic Skyline
  const ruins = [
    { x: 18, w: 38, h: 66 },
    { x: 64, w: 52, h: 88 },
    { x: 126, w: 34, h: 54 },
    { x: 256, w: 46, h: 72 },
    { x: 312, w: 54, h: 64 },
    { x: 540, w: 48, h: 78 },
    { x: 594, w: 38, h: 58 },
  ];
  for (const r of ruins) {
    rect(ctx, r.x, 174 - r.h, r.w, r.h, 'rgba(30,41,59,0.68)');
    rect(ctx, r.x, 174 - r.h, r.w, 3, 'rgba(226,232,240,0.45)'); // snow-dusted roof
  }

  // Sandbag Lookout Parapet Wall
  outlinedRect(ctx, 0, 168, STAGE_W, 32, '#475569', OUTLINE, '#64748b');
  for (let sx = 6; sx < STAGE_W - 12; sx += 26) {
    outlinedRect(ctx, sx, 158, 24, 12, '#a8a29e', '#44403c', '#d6d3d1');
    if (sx % 52 === 6) {
      outlinedRect(ctx, sx + 8, 148, 22, 11, '#b8b1aa', '#44403c', '#e7e5e4');
    }
  }
  // Radio Antenna Mast with blinking signal beacon (center-left)
  rect(ctx, 286, 56, 3, 108, '#94a3b8');
  rect(ctx, 276, 72, 23, 2, '#cbd5e1');
  rect(ctx, 279, 86, 17, 2, '#cbd5e1');
  if (Math.floor(time * 2.5) % 2 === 0) {
    drawLayeredHalo(ctx, 287, 54, 10, 10, 52, 211, 153, 0.45, 2);
    rect(ctx, 286, 53, 3, 3, '#6ee7b7');
  }

  // Rooftop Concrete Deck
  rect(ctx, 0, 198, STAGE_W, STAGE_H - 198, '#475569');
  for (let py = 200; py < STAGE_H; py += 28) {
    rect(ctx, 0, py, STAGE_W, 1, '#334155');
    for (let px = 0; px < STAGE_W; px += 64) {
      rect(ctx, px, py, 1, 28, '#334155');
    }
  }
  // Heavy yellow insulated power cable from solar panels to greenhouse
  rect(ctx, 246, 206, 90, 4, '#facc15');
  rect(ctx, 246, 209, 90, 1, '#a16207');

  // Angled Gleaming Blue Photovoltaic Solar Panels (left side)
  const drawSolarBank = (bx: number, by: number) => {
    // Steel support struts
    rect(ctx, bx + 14, by + 44, 5, 24, '#334155');
    rect(ctx, bx + 84, by + 44, 5, 24, '#334155');
    // Tilted photovoltaic panel polygon
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(bx + 12, by);
    ctx.lineTo(bx + 106, by);
    ctx.lineTo(bx + 94, by + 50);
    ctx.lineTo(bx, by + 50);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.moveTo(bx + 14, by + 2);
    ctx.lineTo(bx + 103, by + 2);
    ctx.lineTo(bx + 92, by + 48);
    ctx.lineTo(bx + 3, by + 48);
    ctx.closePath();
    ctx.fill();
    // Crisp solar cell grid lines
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1;
    for (let c = 1; c < 5; c++) {
      const f = c / 5;
      ctx.beginPath();
      ctx.moveTo(bx + 14 + 89 * f, by + 2);
      ctx.lineTo(bx + 3 + 89 * f, by + 48);
      ctx.stroke();
    }
    for (let r = 1; r < 3; r++) {
      const ry = by + r * 16;
      ctx.beginPath();
      ctx.moveTo(bx + 14 - r * 3, ry);
      ctx.lineTo(bx + 103 - r * 3, ry);
      ctx.stroke();
    }
    // Animated gleaming sunlight glint sweep
    const glint = ((time * 42 + bx) % 140) - 20;
    if (glint > 0 && glint < 88) {
      ctx.fillStyle = 'rgba(224,242,254,0.38)';
      ctx.beginPath();
      ctx.moveTo(bx + 14 + glint, by + 2);
      ctx.lineTo(bx + 24 + glint, by + 2);
      ctx.lineTo(bx + 13 + glint, by + 48);
      ctx.lineTo(bx + 3 + glint, by + 48);
      ctx.closePath();
      ctx.fill();
    }
  };
  drawSolarBank(24, 134);
  drawSolarBank(144, 134);
  // Green battery charge inverter box
  outlinedRect(ctx, 256, 174, 24, 30, '#334155', OUTLINE, '#64748b');
  rect(ctx, 260, 179, 16, 8, '#052e16');
  rect(ctx, 262, 181, 12, 4, '#22c55e');

  // Glowing Glass Hydroponic Vegetable Greenhouse (right side)
  drawLayeredHalo(ctx, 466, 146, 148, 72, 74, 222, 128, 0.22, 4);
  drawLayeredHalo(ctx, 466, 132, 118, 52, 254, 240, 138, 0.18, 3);
  // Pitched glass roof & frame
  ctx.fillStyle = 'rgba(209,250,229,0.28)';
  ctx.beginPath();
  ctx.moveTo(324, 108);
  ctx.lineTo(466, 68);
  ctx.lineTo(608, 108);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(324, 108);
  ctx.lineTo(466, 68);
  ctx.lineTo(608, 108);
  ctx.stroke();
  // Greenhouse glass body
  outlinedRect(ctx, 326, 108, 280, 92, 'rgba(15,23,42,0.52)', '#cbd5e1');
  // Overhead warm/violet LED grow light bars
  rect(ctx, 344, 114, 244, 4, '#f0abfc');
  rect(ctx, 344, 152, 244, 4, '#fef08a');
  // 2-tier white PVC hydroponic vegetable beds with lush green cabbages & red tomatoes
  const bedYs = [138, 180];
  for (let tier = 0; tier < bedYs.length; tier++) {
    const by = bedYs[tier];
    outlinedRect(ctx, 340, by, 252, 10, '#f1f5f9', '#475569', '#ffffff');
    for (let vx = 348; vx < 576; vx += 26) {
      if (tier === 0) {
        // Lush leafy green cabbages
        outlinedRect(ctx, vx, by - 14, 18, 14, '#16a34a', '#052e16', '#86efac');
        rect(ctx, vx + 4, by - 11, 10, 6, '#4ade80');
      } else {
        // Tomato bushes with bright ripe red tomatoes
        outlinedRect(ctx, vx, by - 16, 18, 16, '#15803d', '#052e16', '#4ade80');
        outlinedRect(ctx, vx + 3, by - 12, 5, 5, '#ef4444', '#7f1d1d', '#fca5a5');
        outlinedRect(ctx, vx + 11, by - 8, 5, 5, '#ef4444', '#7f1d1d', '#fca5a5');
      }
    }
  }
  // Vertical glass greenhouse mullions
  for (let gx = 382; gx <= 550; gx += 56) {
    rect(ctx, gx, 108, 3, 92, 'rgba(226,232,240,0.72)');
  }
}

function drawFortressRooftopStageLive(ctx: CanvasRenderingContext2D, time: number): void {
  // 60 FPS Distant Drifting Ash / Snow Flakes
  for (let i = 0; i < 24; i++) {
    const ax = ((hash1(i * 19) * STAGE_W + time * (16 + (i % 3) * 6)) % STAGE_W);
    const ay = ((hash1(i * 31) * 188 + time * (10 + (i % 4) * 4)) % 188);
    rect(ctx, ax, ay, 2, 2, 'rgba(226,232,240,0.65)');
  }
}

function drawWinterWatchStageBase(ctx: CanvasRenderingContext2D): void {
  // Insulated Dark Timber & Riveted Steel Shelter Interior Wall
  rect(ctx, 0, 0, STAGE_W, 198, '#2b2025');
  for (let y = 0; y < 198; y += 16) {
    rect(ctx, 0, y, STAGE_W, 1, '#1e161a');
  }
  rect(ctx, 0, 192, STAGE_W, 7, '#4a332b');

  // Cozy Insulated Pinewood Floor + Warm Crimson Rug
  drawWoodFloor(ctx, 199, '#4c3228', '#422a21', '#291913');
  outlinedRect(ctx, 294, 242, 232, 66, '#7f1d1d', '#f59e0b', '#991b1b');
  rect(ctx, 304, 250, 212, 50, '#991b1b');

  // Left Wall Bunker Biohazard / Perimeter Alert Panel Frame (animated LEDs/bar in 60 FPS live pass)
  outlinedRect(ctx, 8, 54, 30, 78, '#1e293b', OUTLINE, '#475569');
  rect(ctx, 11, 75, 24, 13, '#0f172a');
  drawPixelTextOutlined(ctx, 'LV.4', 23, 82, '#fbbf24', 7, 'center', '#09040a');

  // Panoramic Reinforced Steel Bunker Window Frame + Rivets (storm sky & rain rendered at 60 FPS in live pass)
  outlinedRect(ctx, 44, 24, 348, 130, '#334155', OUTLINE, '#64748b');
  for (let rx = 50; rx <= 384; rx += 28) {
    rect(ctx, rx, 26, 3, 3, '#94a3b8');
    rect(ctx, rx, 149, 3, 3, '#94a3b8');
  }

  // Cozy Roaring Cast-Iron Furnace (right side)
  // Stovepipe rising to ceiling
  outlinedRect(ctx, 524, 0, 24, 88, '#1f2937', OUTLINE, '#4b5563');
  rect(ctx, 520, 42, 32, 5, '#374151');
  // Stacked firewood logs beside stove
  for (let ly = 170; ly <= 190; ly += 10) {
    outlinedRect(ctx, 434, ly, 36, 9, '#78350f', OUTLINE, '#b45309');
    rect(ctx, 437, ly + 2, 6, 5, '#fde68a');
  }
  // Heavy Cast-Iron Furnace Body + Firebox recess
  outlinedRect(ctx, 476, 86, 118, 114, '#1f2937', OUTLINE, '#4b5563');
  outlinedRect(ctx, 470, 80, 130, 10, '#374151', OUTLINE, '#6b7280');
  outlinedRect(ctx, 496, 112, 78, 62, '#450a0a', '#111827');
  // Kettle warming on top of stove
  outlinedRect(ctx, 486, 64, 22, 16, '#94a3b8', OUTLINE, '#e2e8f0');
  rect(ctx, 492, 58, 10, 6, '#475569');

  // Bubbling Hotpot Table (center-right)
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.ellipse(376, 218, 52, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.ellipse(376, 218, 49, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  // Copper dual-broth hotpot
  outlinedRect(ctx, 356, 202, 40, 18, '#d97706', OUTLINE, '#fef08a');
  rect(ctx, 360, 205, 16, 10, '#dc2626'); // spicy broth
  rect(ctx, 376, 205, 16, 10, '#fef3c7'); // bone broth
  // Small bowls beside hotpot
  outlinedRect(ctx, 336, 214, 12, 7, '#f8fafc', OUTLINE);
  outlinedRect(ctx, 404, 214, 12, 7, '#f8fafc', OUTLINE);
}

function drawWinterWatchStageLive(ctx: CanvasRenderingContext2D, time: number): void {
  // 60 FPS Perimeter Alert Panel blink & threat bar
  rect(ctx, 11, 58, 24, 15, '#2a0a12');
  const alertBlink = Math.sin(time * 6) > -0.2;
  drawPixelTextOutlined(ctx, '警戒', 23, 66, alertBlink ? '#fca5a5' : '#ef4444', 7, 'center', '#09040a');
  rect(ctx, 13, 92, 20, 31, '#090d16');
  const barPulse = 0.72 + 0.28 * Math.sin(time * 7.5);
  const barFillH = Math.round(25 * barPulse);
  rect(ctx, 16, 121 - barFillH, 14, barFillH, '#dc2626');
  rect(ctx, 16, 121 - barFillH, 14, Math.max(2, Math.round(barFillH * 0.36)), '#f59e0b');
  rect(ctx, 13, 125, 4, 3, alertBlink ? '#ef4444' : '#7f1d1d');
  rect(ctx, 21, 125, 4, 3, !alertBlink ? '#fbbf24' : '#78350f');
  rect(ctx, 29, 125, 4, 3, '#22c55e');

  // 60 FPS Panoramic Bunker Window Storm Night, Clouds, Lightning & Pouring Rain
  rect(ctx, 52, 32, 332, 114, '#0c1024');
  rect(ctx, 52, 68, 332, 78, '#171936');
  const horizonPulse = 0.78 + 0.22 * Math.sin(time * 2.2);
  rect(ctx, 52, 92, 332, 54, `rgba(127,29,29,${(0.22 * horizonPulse).toFixed(3)})`);
  rect(ctx, 52, 110, 332, 36, `rgba(185,28,28,${(0.18 * horizonPulse).toFixed(3)})`);
  if (Math.sin(time * 3.7) > 0.96) {
    rect(ctx, 52, 32, 332, 46, 'rgba(199,210,254,0.18)');
  }
  for (let c = 0; c < 6; c++) {
    const cx = 52 + (((c * 68 + time * (10 + (c % 3) * 4)) % 350) - 24);
    const cy = 36 + (c % 3) * 10;
    const cw = clamp(64 - Math.max(0, cx + 64 - 384), 0, 64);
    const rx = Math.max(52, cx);
    const rw = Math.max(0, Math.min(384, cx + 64) - rx);
    if (rw > 4 && cw > 0) {
      rect(ctx, rx, cy, rw, 12, '#1e2444');
      rect(ctx, rx + 2, cy + 2, Math.max(2, rw - 4), 6, '#272f56');
    }
  }
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(52, 146);
  ctx.lineTo(52, 120);
  ctx.lineTo(148, 110);
  ctx.lineTo(256, 124);
  ctx.lineTo(384, 108);
  ctx.lineTo(384, 146);
  ctx.closePath();
  ctx.fill();
  for (const tx of [96, 174, 292, 344]) {
    ctx.fillStyle = '#090d1a';
    ctx.beginPath();
    ctx.moveTo(tx - 10, 126);
    ctx.lineTo(tx, 94);
    ctx.lineTo(tx + 10, 126);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(147,197,253,0.52)';
  ctx.lineWidth = 1.25;
  for (let i = 0; i < 52; i++) {
    const sx = 54 + (((hash1(i * 17) * 328 - time * (120 + (i % 4) * 30)) % 328 + 328) % 328);
    const sy = 34 + (((hash1(i * 29) * 110 + time * (210 + (i % 3) * 45)) % 110));
    const ex = clamp(sx - 5, 52, 384);
    const ey = clamp(sy + 11, 32, 146);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }
  // Re-stamp steel window mullions cleanly in front of pouring rain
  rect(ctx, 162, 32, 6, 114, '#334155');
  rect(ctx, 272, 32, 6, 114, '#334155');
  rect(ctx, 52, 86, 332, 5, '#334155');
  // Subtle stormy night window reflection & faint crimson alert spill beneath window
  drawLayeredHalo(ctx, 218, 174, 150, 26, 99, 102, 241, 0.11, 3);
  drawLayeredHalo(ctx, 96, 168, 64, 20, 220, 38, 38, 0.08 * horizonPulse, 2);

  // 60 FPS Roaring Furnace Flames, Iron Grate & Pulsing Firelight Halos
  const fPulse = 0.85 + 0.15 * Math.sin(time * 10);
  drawLayeredHalo(ctx, 535, 148, 145 * fPulse, 96 * fPulse, 251, 146, 60, 0.34, 4);
  drawLayeredHalo(ctx, 535, 148, 72 * fPulse, 52 * fPulse, 253, 224, 71, 0.28, 3);
  drawLayeredHalo(ctx, 512, 238, 126, 42, 251, 146, 60, 0.22, 3);
  rect(ctx, 498, 114, 74, 58, '#450a0a');
  const fl = Math.sin(time * 13) * 4;
  rect(ctx, 504, 134 + fl * 0.4, 62, 38, '#dc2626');
  rect(ctx, 512, 138 - fl * 0.5, 46, 34, '#f97316');
  rect(ctx, 522, 146 + fl * 0.3, 26, 26, '#fde047');
  rect(ctx, 529, 154, 12, 16, '#fffbeb');
  for (let gx = 508; gx <= 562; gx += 12) {
    rect(ctx, gx, 112, 3, 62, '#1f2937');
  }

  // 60 FPS Simmering Hotpot Steam Curls
  for (let i = 0; i < 6; i++) {
    const sy = 202 - ((time * 16 + i * 7) % 34);
    const sx = 362 + i * 5 + Math.sin(time * 4 + i) * 3;
    rect(ctx, sx, sy, 3, 3, 'rgba(255,255,255,0.62)');
  }
}

function drawSpringDawnStageBase(ctx: CanvasRenderingContext2D): void {
  // Radiant Golden-Peach Sunrise Sky
  const skyBands = ['#38bdf8', '#7dd3fc', '#bae6fd', '#fbcfe8', '#fed7aa', '#fef08a'];
  for (let i = 0; i < skyBands.length; i++) {
    rect(ctx, 0, i * 32, STAGE_W, 34, skyBands[i]);
  }
  // Radiant Rising Sun & Warm Sunbeam Halos
  drawLayeredHalo(ctx, 378, 148, 128, 86, 254, 240, 138, 0.36, 4);
  drawLayeredHalo(ctx, 378, 148, 66, 50, 251, 191, 36, 0.3, 3);
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(378, 150, 28, 0, Math.PI * 2);
  ctx.fill();

  // Melting Snow Hills transitioning into Lush Spring Green
  ctx.fillStyle = '#86efac';
  ctx.beginPath();
  ctx.moveTo(0, 198);
  ctx.lineTo(0, 148);
  ctx.quadraticCurveTo(160, 116, 330, 152);
  ctx.quadraticCurveTo(490, 118, STAGE_W, 146);
  ctx.lineTo(STAGE_W, 198);
  ctx.closePath();
  ctx.fill();
  // Remaining melting snow patches along hilltops
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(220, 138);
  ctx.quadraticCurveTo(275, 132, 318, 150);
  ctx.lineTo(234, 154);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(410, 140);
  ctx.quadraticCurveTo(475, 126, 536, 142);
  ctx.lineTo(426, 152);
  ctx.closePath();
  ctx.fill();

  // Sturdy Old Homestead Fortress Bathed in Morning Sunlight (left-mid)
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.moveTo(22, 92);
  ctx.lineTo(132, 54);
  ctx.lineTo(242, 92);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(28, 90);
  ctx.lineTo(132, 58);
  ctx.lineTo(236, 90);
  ctx.closePath();
  ctx.fill();
  // Gleaming rooftop solar panel on house
  outlinedRect(ctx, 138, 66, 56, 18, '#2563eb', OUTLINE, '#93c5fd');
  // 3-story reinforced house body
  outlinedRect(ctx, 34, 90, 196, 108, '#9a5443', OUTLINE, '#c2715d');
  outlinedRect(ctx, 30, 90, 12, 108, '#94a3b8', OUTLINE, '#cbd5e1');
  outlinedRect(ctx, 222, 90, 12, 108, '#94a3b8', OUTLINE, '#cbd5e1');
  for (const wy of [102, 138]) {
    for (const wx of [58, 114, 170]) {
      outlinedRect(ctx, wx, wy, 26, 22, '#fef08a', '#475569', '#ffffff');
    }
  }
  outlinedRect(ctx, 114, 166, 28, 32, '#475569', OUTLINE, '#94a3b8');

  // Hope Banner Post & String (swaying flags rendered at 60 FPS in live pass)
  outlinedRect(ctx, 396, 114, 8, 86, '#78350f', OUTLINE, '#b45309');
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(228, 96);
  ctx.quadraticCurveTo(312, 134, 400, 118);
  ctx.stroke();

  // Sunlit Courtyard Stone Path & Fresh Green Meadow Ground
  rect(ctx, 0, 198, STAGE_W, STAGE_H - 198, '#4ade80');
  rect(ctx, 0, 198, STAGE_W, 18, '#22c55e');
  // Warm stone courtyard walkway
  rect(ctx, 148, 198, 344, STAGE_H - 198, '#e2e8f0');
  for (let py = 202; py < STAGE_H; py += 22) {
    rect(ctx, 148, py, 344, 1, '#cbd5e1');
  }
  drawLayeredHalo(ctx, 360, 238, 160, 42, 254, 240, 138, 0.2, 3);

  // Fresh Green Sprouts & Wildflowers beside the path
  const sproutSpots = [
    [34, 232],
    [82, 268],
    [118, 224],
    [524, 242],
    [568, 286],
    [606, 236],
  ];
  for (let i = 0; i < sproutSpots.length; i++) {
    const [sx, sy] = sproutSpots[i];
    rect(ctx, sx, sy, 2, 7, '#15803d');
    rect(ctx, sx - 3, sy - 2, 4, 3, '#22c55e');
    rect(ctx, sx + 1, sy - 3, 4, 3, '#86efac');
    if (i % 2 === 0) {
      rect(ctx, sx - 1, sy - 5, 4, 4, i % 4 === 0 ? '#fde047' : '#f472b6');
    }
  }

  // Blooming Cherry Blossom Tree (right side)
  outlinedRect(ctx, 542, 108, 20, 94, '#5c3a21', OUTLINE, '#7c5334');
  const sakuraClusters = [
    { dx: -44, dy: 82, r: 34, c: '#f472b6' },
    { dx: 28, dy: 86, r: 30, c: '#f9a8d4' },
    { dx: -10, dy: 54, r: 40, c: '#f472b6' },
    { dx: -26, dy: 64, r: 26, c: '#fbcfe8' },
    { dx: 18, dy: 62, r: 24, c: '#fff1f2' },
  ];
  for (const cl of sakuraClusters) {
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(552 + cl.dx, cl.dy, cl.r + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cl.c;
    ctx.beginPath();
    ctx.arc(552 + cl.dx, cl.dy, cl.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSpringDawnStageLive(ctx: CanvasRenderingContext2D, time: number): void {
  // 60 FPS Blue Sky Birds Gliding Overhead (strictly in open upper sky above roofline)
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    const bx = ((i * 95 + time * 26) % (STAGE_W + 60)) - 30;
    const by = 22 + (i % 3) * 12 + Math.sin(time * 3 + i) * 3;
    const flap = Math.sin(time * 9 + i * 1.4) * 3;
    ctx.beginPath();
    ctx.moveTo(bx - 6, by + flap);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + 6, by + flap);
    ctx.stroke();
  }

  // 60 FPS Fluttering Colorful Hope Banner Flags
  const flagCols = ['#ef4444', '#fbbf24', '#38bdf8', '#34d399', '#f472b6'];
  for (let i = 0; i < 8; i++) {
    const t = (i + 0.6) / 8.5;
    const fx = 228 + (400 - 228) * t;
    const fy = (1 - t) * (1 - t) * 96 + 2 * (1 - t) * t * 134 + t * t * 118;
    const sway = Math.sin(time * 5 + i) * 2.5;
    ctx.fillStyle = flagCols[i % flagCols.length];
    ctx.beginPath();
    ctx.moveTo(fx - 5, fy);
    ctx.lineTo(fx + 5, fy);
    ctx.lineTo(fx + sway, fy + 13);
    ctx.closePath();
    ctx.fill();
  }

  // 60 FPS Gently Drifting Cherry Blossom Petals
  for (let i = 0; i < 20; i++) {
    const px = ((STAGE_W - ((i * 47 + time * (20 + (i % 4) * 6)) % (STAGE_W + 40))) + 20);
    const py = ((i * 29 + time * (14 + (i % 3) * 4) + Math.sin(time * 2.2 + i) * 12) % (STAGE_H - 30)) + 15;
    rect(ctx, px, py, 4, 3, i % 2 === 0 ? '#fbcfe8' : '#f472b6');
  }
}

// ============================================================================
// Expressive Koi-Density Furry Chibi Actors (17 Species + All Poses)
// ============================================================================

interface SpeciesPalette {
  fur: string;
  furShade: string;
  furLight: string;
  innerEar: string;
  outfit: string;
  outfitAccent: string;
  eye: string;
  earStyle:
    | 'fox'
    | 'fold_cat'
    | 'persian'
    | 'owl'
    | 'shiba'
    | 'wolf'
    | 'panther'
    | 'bunny'
    | 'lion'
    | 'peacock'
    | 'hyena'
    | 'zombie';
  tailStyle:
    | 'fluffy'
    | 'curl'
    | 'cat'
    | 'owl_feather'
    | 'bunny_puff'
    | 'lion_tuft'
    | 'peacock_fan'
    | 'hyena_tuft'
    | 'zombie_tail';
  accessory?:
    | 'ribbon'
    | 'pearls'
    | 'glasses'
    | 'hoodie'
    | 'cap_bag'
    | 'badge'
    | 'scarf'
    | 'brows'
    | 'ceo_suit'
    | 'cravat'
    | 'patched_jacket'
    | 'torn_collar';
  spotted?: boolean;
  hairpin?: boolean;
}

const SPECIES_PALETTES: Record<StoryActorSpecies, SpeciesPalette> = {
  snow_fox: {
    fur: '#f1f5f9',
    furShade: '#cbd5e1',
    furLight: '#ffffff',
    innerEar: '#bae6fd',
    outfit: '#1e3a8a',
    outfitAccent: '#fbbf24',
    eye: '#2563eb',
    earStyle: 'fox',
    tailStyle: 'fluffy',
    accessory: 'ribbon',
  },
  fox_mom: {
    fur: '#f8fafc',
    furShade: '#e2e8f0',
    furLight: '#ffffff',
    innerEar: '#fbcfe8',
    outfit: '#881337',
    outfitAccent: '#fef08a',
    eye: '#7c3aed',
    earStyle: 'fox',
    tailStyle: 'fluffy',
    accessory: 'pearls',
    hairpin: true,
  },
  fold_cat: {
    fur: '#fff7ed',
    furShade: '#fed7aa',
    furLight: '#ffffff',
    innerEar: '#fbcfe8',
    outfit: '#f472b6',
    outfitAccent: '#fff1f2',
    eye: '#db2777',
    earStyle: 'fold_cat',
    tailStyle: 'cat',
    accessory: 'ribbon',
  },
  persian_cat: {
    fur: '#fef3c7',
    furShade: '#fde68a',
    furLight: '#fffbeb',
    innerEar: '#fda4af',
    outfit: '#881337',
    outfitAccent: '#f8fafc',
    eye: '#059669',
    earStyle: 'persian',
    tailStyle: 'fluffy',
    accessory: 'pearls',
  },
  owl_teacher: {
    fur: '#b45309',
    furShade: '#78350f',
    furLight: '#fef3c7',
    innerEar: '#d97706',
    outfit: '#475569',
    outfitAccent: '#fbbf24',
    eye: '#f59e0b',
    earStyle: 'owl',
    tailStyle: 'owl_feather',
    accessory: 'glasses',
  },
  shiba_friend: {
    fur: '#f59e0b',
    furShade: '#d97706',
    furLight: '#fef3c7',
    innerEar: '#fde68a',
    outfit: '#facc15',
    outfitAccent: '#ffffff',
    eye: '#451a03',
    earStyle: 'shiba',
    tailStyle: 'curl',
    accessory: 'hoodie',
  },
  courier_owl: {
    fur: '#92400e',
    furShade: '#78350f',
    furLight: '#fef3c7',
    innerEar: '#b45309',
    outfit: '#0284c7',
    outfitAccent: '#bae6fd',
    eye: '#1e293b',
    earStyle: 'owl',
    tailStyle: 'owl_feather',
    accessory: 'cap_bag',
  },
  wolf_officer: {
    fur: '#94a3b8',
    furShade: '#64748b',
    furLight: '#f1f5f9',
    innerEar: '#cbd5e1',
    outfit: '#1e293b',
    outfitAccent: '#fbbf24',
    eye: '#0ea5e9',
    earStyle: 'wolf',
    tailStyle: 'fluffy',
    accessory: 'badge',
  },
  black_panther: {
    fur: '#312e81',
    furShade: '#1e1b4b',
    furLight: '#4f46e5',
    innerEar: '#6366f1',
    outfit: '#1f2937',
    outfitAccent: '#e2e8f0',
    eye: '#fbbf24',
    earStyle: 'panther',
    tailStyle: 'cat',
    accessory: 'badge',
  },
  leopard_boss: {
    fur: '#f59e0b',
    furShade: '#b45309',
    furLight: '#fef3c7',
    innerEar: '#fde68a',
    outfit: '#111827',
    outfitAccent: '#fbbf24',
    eye: '#d97706',
    earStyle: 'panther',
    tailStyle: 'cat',
    accessory: 'ceo_suit',
    spotted: true,
  },
  angora_bunny: {
    fur: '#fdf4ff',
    furShade: '#f5d0fe',
    furLight: '#ffffff',
    innerEar: '#f9a8d4',
    outfit: '#a855f7',
    outfitAccent: '#fbcfe8',
    eye: '#ec4899',
    earStyle: 'bunny',
    tailStyle: 'bunny_puff',
    accessory: 'ribbon',
  },
  golden_lion: {
    fur: '#fbbf24',
    furShade: '#d97706',
    furLight: '#fef3c7',
    innerEar: '#b45309',
    outfit: '#7f1d1d',
    outfitAccent: '#fde047',
    eye: '#92400e',
    earStyle: 'lion',
    tailStyle: 'lion_tuft',
    accessory: 'badge',
  },
  shiba_hero: {
    fur: '#ea580c',
    furShade: '#c2410c',
    furLight: '#ffedd5',
    innerEar: '#fed7aa',
    outfit: '#0f766e',
    outfitAccent: '#ef4444',
    eye: '#1e293b',
    earStyle: 'shiba',
    tailStyle: 'curl',
    accessory: 'scarf',
  },
  elder_shiba: {
    fur: '#e2e8f0',
    furShade: '#94a3b8',
    furLight: '#ffffff',
    innerEar: '#cbd5e1',
    outfit: '#7c2d12',
    outfitAccent: '#fbbf24',
    eye: '#1e293b',
    earStyle: 'shiba',
    tailStyle: 'curl',
    accessory: 'brows',
  },
  peacock_fiance: {
    fur: '#0284c7',
    furShade: '#0f766e',
    furLight: '#67e8f9',
    innerEar: '#2dd4bf',
    outfit: '#1e1b4b',
    outfitAccent: '#9f1239',
    eye: '#fbbf24',
    earStyle: 'peacock',
    tailStyle: 'peacock_fan',
    accessory: 'cravat',
  },
  hyena_raider: {
    fur: '#c29b61',
    furShade: '#9a7540',
    furLight: '#e6cfa8',
    innerEar: '#374151',
    outfit: '#4b5563',
    outfitAccent: '#d97706',
    eye: '#f59e0b',
    earStyle: 'hyena',
    tailStyle: 'hyena_tuft',
    accessory: 'patched_jacket',
    spotted: true,
  },
  zombie_hound: {
    fur: '#99e2d0',
    furShade: '#5f9ea0',
    furLight: '#ccfbf1',
    innerEar: '#475569',
    outfit: '#334155',
    outfitAccent: '#ef4444',
    eye: '#ef4444',
    earStyle: 'zombie',
    tailStyle: 'zombie_tail',
    accessory: 'torn_collar',
  },
};

function drawActorChibi(
  ctx: CanvasRenderingContext2D,
  actor: StoryRenderActor,
  time: number
): void {
  const pal = SPECIES_PALETTES[actor.species] ?? SPECIES_PALETTES.snow_fox;
  const outfitMain = actor.outfitColor || pal.outfit;
  const outfitDark = shadeHexColor(outfitMain, 0.72);
  const outfitLight = shadeHexColor(outfitMain, 1.2);
  const dir = actor.facing === 'right' ? 1 : -1;

  const isWalking = actor.walking || actor.pose === 'walk';
  const walkCycle = isWalking ? Math.sin(time * 12 + actor.x * 0.08) : 0;
  const walkBob = isWalking ? Math.abs(Math.sin(time * 12)) * 3.5 : Math.sin(time * 2.8 + actor.x * 0.05) * 0.9;
  const shockLift = actor.pose === 'shock_jump' ? 9 + Math.abs(Math.sin(time * 18)) * 5 : 0;
  const kneelDrop = actor.pose === 'kneel_defeat' ? 7 : 0;
  const sleepDrop = actor.pose === 'sleep_desk' ? 6 : 0;
  const totalLift = actor.hopOffset + walkBob + shockLift - kneelDrop - sleepDrop;

  const x = Math.round(actor.x);
  const y = Math.round(actor.y);

  // Ground contact shadow
  ctx.fillStyle = 'rgba(15,10,30,0.42)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, actor.pose === 'kneel_defeat' ? 18 : 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Active speaker golden foot aura
  if (actor.isSpeaking) {
    drawLayeredHalo(ctx, x, y + 2, 22, 8, 251, 191, 36, 0.34, 3);
  }

  // Zombie Hound icy mist vapor around paws (layered halo + drifting frost pixels, zero blur)
  if (pal.earStyle === 'zombie') {
    drawLayeredHalo(ctx, x, y + 1, 20, 7, 103, 232, 249, 0.24, 3);
    for (let i = 0; i < 6; i++) {
      const mx = x - 14 + ((i * 6 + Math.sin(time * 2.4 + i) * 5) % 28);
      const my = y + 2 - ((time * 10 + i * 5) % 14);
      rect(ctx, mx, my, 2, 2, i % 2 === 0 ? 'rgba(165,243,252,0.78)' : 'rgba(204,251,241,0.68)');
    }
  }

  ctx.save();
  try {
  ctx.translate(x, Math.round(y - totalLift));

  // ---- Tail (drawn behind torso — every tail root firmly anchored at x = -dir*8, y = -14!) ----
  const tailWag = Math.sin(time * (isWalking ? 11 : 4.2) + actor.x * 0.1) * 2.2;
  const tdir = -dir;
  const tailRootX = tdir * 9;
  if (pal.tailStyle === 'fluffy') {
    // Lush curved big fluffy fox/persian tail firmly rooted into torso hip
    const tw = Math.round(tailWag * 0.4);
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.ellipse(tdir * 12, -15 + tw, 11, 6.8, tdir * -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.fur;
    ctx.beginPath();
    ctx.ellipse(tdir * 12, -15 + tw, 9.5, 5.4, tdir * -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.furShade;
    ctx.beginPath();
    ctx.ellipse(tdir * 10, -13 + tw, 6, 3.2, tdir * -0.4, 0, Math.PI * 2);
    ctx.fill();
    // Bright white fluffy tip
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(tdir * 17, -18 + tw, 4.6, 3.2, tdir * -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.tailStyle === 'curl') {
    const tw = Math.round(tailWag * 0.35);
    outlinedRect(ctx, tailRootX - 4, -21 + tw, 9, 9, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, tailRootX - 2, -19 + tw, 4, 4, pal.furLight);
  } else if (pal.tailStyle === 'cat') {
    const tw = Math.round(tailWag * 0.45);
    // Root connector + upright sleek cat/panther tail
    rect(ctx, tdir > 0 ? 7 : -11, -15, 5, 4, pal.fur);
    outlinedRect(ctx, tailRootX + tdir * 2 - 2, -23 + tw, 5, 12, pal.fur, OUTLINE, pal.furLight);
    if (pal.spotted) {
      rect(ctx, tailRootX + tdir * 2 - 1, -20 + tw, 2, 2, '#451a03');
      rect(ctx, tailRootX + tdir * 2, -15 + tw, 2, 2, '#451a03');
    }
  } else if (pal.tailStyle === 'bunny_puff') {
    outlinedRect(ctx, tailRootX - 3, -17, 7, 7, '#ffffff', OUTLINE);
  } else if (pal.tailStyle === 'lion_tuft') {
    const tw = Math.round(tailWag * 0.35);
    // Connected lion tail shaft + dark brown tuft
    outlinedRect(ctx, tdir > 0 ? 7 : -15, -16, 9, 4, pal.fur, OUTLINE);
    outlinedRect(ctx, tdir > 0 ? 13 : -18, -20 + tw, 6, 6, '#92400e', OUTLINE, '#b45309');
  } else if (pal.tailStyle === 'owl_feather') {
    outlinedRect(ctx, tailRootX - 3, -17, 7, 7, pal.furShade, OUTLINE, pal.fur);
  } else if (pal.tailStyle === 'peacock_fan') {
    // Ornate shimmering emerald-blue fanned peacock tail feathers with golden eyespots!
    const fanAngles = [-1.05, -0.55, 0, 0.55, 1.05];
    const fanSway = Math.sin(time * 3.2 + actor.x * 0.05) * 0.05;
    for (let i = 0; i < fanAngles.length; i++) {
      const ang = fanAngles[i] + fanSway;
      const fx = Math.sin(ang) * 23;
      const fy = -22 - Math.cos(ang) * 20;
      const plumeCol = i % 2 === 0 ? '#0d9488' : '#0284c7';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.strokeStyle = plumeCol;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(fx, fy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(fx, fy, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.4, 0, Math.PI * 2);
      ctx.fill();
      if (Math.sin(time * 6 + i * 1.3) > 0.65) {
        rect(ctx, fx - 1, fy - 1, 2, 2, '#fef08a');
      }
    }
  } else if (pal.tailStyle === 'hyena_tuft') {
    const tw = Math.round(tailWag * 0.35);
    outlinedRect(ctx, tailRootX - 3, -20 + tw, 7, 10, pal.fur, OUTLINE, pal.furLight);
    outlinedRect(ctx, tailRootX + tdir * 3 - 3, -23 + tw, 7, 7, '#1f2937', OUTLINE, '#374151');
  } else if (pal.tailStyle === 'zombie_tail') {
    const tw = Math.round(tailWag * 0.3);
    outlinedRect(ctx, tailRootX - 2, -19 + tw, 5, 9, pal.furShade, OUTLINE, pal.fur);
    rect(ctx, tailRootX + tdir * 2 - 2, -22 + tw, 4, 4, '#ccfbf1');
  }

  // ---- Feet / Legs (Hips permanently tucked inside torso bottom y = -7, ZERO walk detachment!) ----
  if (actor.pose === 'kneel_defeat') {
    outlinedRect(ctx, -11, -9, 9, 8, outfitDark, OUTLINE);
    outlinedRect(ctx, 2, -9, 9, 8, outfitDark, OUTLINE);
  } else {
    const stride = Math.round(walkCycle * 1.8);
    // Leg tops always stay at y = -10 (deep inside torso hem -7); only foot length/stride animates!
    outlinedRect(ctx, -8, -10, 6, 10 + stride, '#1e293b', OUTLINE, '#475569');
    outlinedRect(ctx, 2, -10, 6, 10 - stride, '#1e293b', OUTLINE, '#475569');
  }

  // ---- Torso / Outfit ----
  outlinedRect(ctx, -11, -24, 22, 17, outfitMain, OUTLINE, outfitLight);
  // Subtle lower hem shade
  rect(ctx, -10, -10, 20, 3, outfitDark);
  // Outfit accents & collar
  rect(ctx, -4, -24, 8, 5, '#f8fafc');
  if (pal.accessory === 'ribbon') {
    outlinedRect(ctx, -3, -20, 6, 4, '#ef4444', OUTLINE, '#fca5a5');
  } else if (pal.accessory === 'pearls') {
    // Fluffy Persian pearl shawl
    outlinedRect(ctx, -12, -24, 24, 7, '#f8fafc', OUTLINE, '#ffffff');
    rect(ctx, -5, -18, 2, 2, '#fef08a');
    rect(ctx, -1, -17, 2, 2, '#fef08a');
    rect(ctx, 3, -18, 2, 2, '#fef08a');
  } else if (pal.accessory === 'hoodie') {
    rect(ctx, -3, -21, 1, 6, '#ffffff');
    rect(ctx, 2, -21, 1, 6, '#ffffff');
    outlinedRect(ctx, -6, -14, 12, 6, shadeHexColor(outfitMain, 0.88), OUTLINE);
  } else if (pal.accessory === 'ceo_suit') {
    // Tailored executive double-breasted suit lapel + golden silk tie + pocket square
    rect(ctx, -6, -24, 3, 10, '#334155');
    rect(ctx, 3, -24, 3, 10, '#334155');
    rect(ctx, -2, -22, 4, 11, '#fbbf24');
    rect(ctx, -1, -21, 2, 3, '#fef08a');
    rect(ctx, 5, -19, 4, 2, '#f8fafc');
  } else if (pal.accessory === 'badge') {
    rect(ctx, -10, -24, 5, 3, '#fbbf24');
    rect(ctx, 5, -24, 5, 3, '#fbbf24');
    rect(ctx, 4, -18, 4, 4, '#fbbf24');
  } else if (pal.accessory === 'scarf') {
    outlinedRect(ctx, -11, -25, 22, 5, '#ef4444', OUTLINE, '#fca5a5');
    outlinedRect(ctx, -dir * 8, -22, 5, 10, '#dc2626', OUTLINE);
  } else if (pal.accessory === 'cap_bag') {
    // Diagonal courier mailbag strap + pouch
    rect(ctx, -9, -23, 18, 3, '#78350f');
    outlinedRect(ctx, 6, -15, 8, 9, '#92400e', OUTLINE, '#d97706');
  } else if (pal.accessory === 'cravat') {
    // Crisp aristocratic tuxedo lapels + burgundy silk cravat with golden gem pin!
    rect(ctx, -6, -24, 3, 12, '#312e81');
    rect(ctx, 3, -24, 3, 12, '#312e81');
    outlinedRect(ctx, -4, -22, 8, 7, '#9f1239', OUTLINE, '#e11d48');
    rect(ctx, -1, -20, 2, 2, '#fde047'); // golden cravat jewel
    rect(ctx, -2, -14, 4, 2, '#fbbf24'); // tuxedo gold clasp
    rect(ctx, 5, -19, 3, 2, '#e11d48'); // pocket square
  } else if (pal.accessory === 'patched_jacket') {
    // Rugged patched winter jacket with worn fur collar & stitched patches
    outlinedRect(ctx, -11, -25, 22, 4, '#d6d3d1', OUTLINE, '#f5f5f4'); // faux-fur collar
    rect(ctx, -1, -21, 2, 13, '#1f2937'); // zipper
    outlinedRect(ctx, -9, -17, 6, 5, '#b45309', '#1f2937', '#d97706'); // stitched patch
    outlinedRect(ctx, 4, -14, 5, 5, '#78350f', '#1f2937'); // pocket patch
  } else if (pal.accessory === 'torn_collar') {
    // Ragged torn crimson dog collar with dangling broken chain & frosty shreds
    outlinedRect(ctx, -11, -25, 22, 4, '#7f1d1d', OUTLINE, '#dc2626');
    rect(ctx, -2, -21, 4, 4, '#94a3b8'); // broken tag/chain link
    rect(ctx, -1, -17, 2, 3, '#cbd5e1');
    rect(ctx, -9, -11, 4, 3, '#ccfbf1'); // ragged frost hem
    rect(ctx, 4, -11, 5, 3, '#ccfbf1');
  } else {
    rect(ctx, -2, -21, 4, 9, pal.outfitAccent);
  }

  // ---- Arms & Held Props (Every arm permanently anchored to torso shoulder joint at x = ±9..13, y = -23..-16!) ----
  const armSwing = isWalking ? Math.round(walkCycle * 2) : 0;
  const frontArmX = dir > 0 ? 8 : -13;
  const backArmX = dir > 0 ? -13 : 8;
  if (actor.pose === 'wave') {
    const waveX = Math.round(Math.sin(time * 11) * 1.5);
    const waveY = Math.round(Math.cos(time * 11) * 1.5);
    // Resting back arm attached firmly at shoulder
    outlinedRect(ctx, backArmX, -22, 5, 11, outfitMain, OUTLINE, outfitLight);
    rect(ctx, backArmX + 1, -12, 3, 2, pal.fur);
    // Waving front arm: shoulder anchor + raised forearm + fur paw (NEVER detaches from shoulder!)
    outlinedRect(ctx, frontArmX, -23, 5, 7, outfitMain, OUTLINE, outfitLight);
    outlinedRect(ctx, frontArmX + dir * 2 + waveX, -30 + waveY, 5, 10, outfitMain, OUTLINE, outfitLight);
    outlinedRect(ctx, frontArmX + dir * 2 + waveX, -32 + waveY, 5, 4, pal.fur, OUTLINE, pal.furLight);
    // Cute motion sparkles beside raised paw
    rect(ctx, frontArmX + dir * 8 + waveX, -32 + waveY, 2, 2, '#fef08a');
    rect(ctx, frontArmX + dir * 9 + waveX, -27 + waveY, 2, 2, '#fef08a');
  } else if (actor.pose === 'shock_jump') {
    // Both arms thrown upward, firmly rooted into torso shoulders (-14..-9 and +9..+14)
    outlinedRect(ctx, -14, -28, 5, 11, outfitMain, OUTLINE, outfitLight);
    outlinedRect(ctx, -14, -30, 5, 4, pal.fur, OUTLINE, pal.furLight);
    outlinedRect(ctx, 9, -28, 5, 11, outfitMain, OUTLINE, outfitLight);
    outlinedRect(ctx, 9, -30, 5, 4, pal.fur, OUTLINE, pal.furLight);
  } else if (actor.pose === 'sleep_desk') {
    // Cozy tucked arms folded in front
    outlinedRect(ctx, -12, -19, 5, 8, outfitMain, OUTLINE);
    outlinedRect(ctx, 7, -19, 5, 8, outfitMain, OUTLINE);
  } else if (actor.pose === 'hold_tray') {
    outlinedRect(ctx, -13, -21, 5, 10, outfitMain, OUTLINE, outfitLight);
    outlinedRect(ctx, 8, -21, 5, 10, outfitMain, OUTLINE, outfitLight);
    // Silver fruit platter resting right in front paw!
    const tx = dir * 12;
    outlinedRect(ctx, tx - 10, -19, 20, 4, '#e2e8f0', OUTLINE, '#ffffff');
    outlinedRect(ctx, tx - 7, -24, 6, 5, '#22c55e', OUTLINE, '#86efac');
    outlinedRect(ctx, tx - 1, -25, 6, 6, '#a855f7', OUTLINE, '#d8b4fe');
    outlinedRect(ctx, tx + 4, -23, 5, 4, '#ef4444', OUTLINE, '#fca5a5');
  } else if (actor.pose === 'hold_tablet') {
    outlinedRect(ctx, backArmX, -21, 5, 10, outfitMain, OUTLINE, outfitLight);
    outlinedRect(ctx, frontArmX, -22, 5, 9, outfitMain, OUTLINE, outfitLight);
    const tx = dir * 11;
    outlinedRect(ctx, tx - 7, -26, 14, 11, '#1e293b', OUTLINE, '#475569');
    rect(ctx, tx - 5, -24, 10, 7, '#38bdf8');
    drawLayeredHalo(ctx, tx, -21, 14, 12, 56, 189, 248, 0.28, 2);
  } else if (actor.pose === 'hold_mic') {
    // Facing-aware mic hand so arm & mic ALWAYS stay physically connected!
    outlinedRect(ctx, backArmX, -21, 5, 10, outfitMain, OUTLINE, outfitLight);
    outlinedRect(ctx, frontArmX, -24, 5, 10, outfitMain, OUTLINE, outfitLight);
    outlinedRect(ctx, frontArmX + dir * 1, -25, 4, 4, pal.fur, OUTLINE);
    const mx = dir * 12;
    outlinedRect(ctx, mx - 2, -31, 4, 11, '#334155', OUTLINE);
    outlinedRect(ctx, mx - 4, -36, 8, 6, '#cbd5e1', OUTLINE, '#ffffff');
  } else if (actor.pose === 'hold_envelope') {
    outlinedRect(ctx, backArmX, -21, 5, 10, outfitMain, OUTLINE, outfitLight);
    outlinedRect(ctx, frontArmX, -21, 5, 10, outfitMain, OUTLINE, outfitLight);
    const ex = dir * 11;
    outlinedRect(ctx, ex - 8, -24, 16, 11, '#fef9c3', OUTLINE, '#ffffff');
    rect(ctx, ex - 2, -20, 4, 4, '#dc2626');
    drawLayeredHalo(ctx, ex, -19, 14, 11, 251, 191, 36, 0.3, 2);
  } else {
    // Standard idle / walk arms anchored firmly into shoulder edges (-13..-9 and +9..+13)
    outlinedRect(ctx, -13, -22 + armSwing, 4, 11, outfitMain, OUTLINE, outfitLight);
    rect(ctx, -12, -13 + armSwing, 2, 2, pal.fur);
    outlinedRect(ctx, 9, -22 - armSwing, 4, 11, outfitMain, OUTLINE, outfitLight);
    rect(ctx, 10, -13 - armSwing, 2, 2, pal.fur);
  }

  // ---- Head & Mane / Ears (Always overlaps torso collar at y = -24 so head NEVER detaches!) ----
  const headY = actor.pose === 'sleep_desk' ? -38 : -45;

  // Lion Mane behind head
  if (pal.earStyle === 'lion') {
    outlinedRect(ctx, -18, headY - 4, 36, 28, '#b45309', OUTLINE, '#d97706');
  }

  // Ears (distinct per species!)
  if (pal.earStyle === 'fox') {
    // Unmistakable sharp angled triangular fox ears (wide base, crisp pointed silver/slate tips, rosy/ice inner triangle)
    const drawFoxEar = (side: -1 | 1) => {
      const baseInnerX = side * 3;
      const baseOuterX = side * 14;
      const tipX = side * 13;
      const tipY = headY - 12;
      // Dark crisp outline triangle
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.moveTo(baseInnerX - side * 1, headY + 2);
      ctx.lineTo(baseOuterX + side * 2, headY + 3);
      ctx.lineTo(tipX + side * 1, tipY - 2);
      ctx.closePath();
      ctx.fill();
      // Main fur ear triangle
      ctx.fillStyle = pal.fur;
      ctx.beginPath();
      ctx.moveTo(baseInnerX, headY + 1);
      ctx.lineTo(baseOuterX, headY + 1);
      ctx.lineTo(tipX, tipY);
      ctx.closePath();
      ctx.fill();
      // Silver-slate pointed ear tip cap (signature snow-fox detail!)
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(tipX - side * 3, tipY + 4);
      ctx.lineTo(tipX + side * 0.6, tipY + 4);
      ctx.lineTo(tipX, tipY);
      ctx.closePath();
      ctx.fill();
      // Inner ear triangle
      ctx.fillStyle = pal.innerEar;
      ctx.beginPath();
      ctx.moveTo(baseInnerX + side * 2.5, headY);
      ctx.lineTo(baseOuterX - side * 2.5, headY);
      ctx.lineTo(tipX - side * 1, tipY + 5);
      ctx.closePath();
      ctx.fill();
    };
    drawFoxEar(-1);
    drawFoxEar(1);
  } else if (pal.earStyle === 'wolf') {
    // Sharp triangular wolf ears
    const drawWolfEar = (side: -1 | 1) => {
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.moveTo(side * 4, headY + 2);
      ctx.lineTo(side * 14, headY + 2);
      ctx.lineTo(side * 11, headY - 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.fur;
      ctx.beginPath();
      ctx.moveTo(side * 5, headY + 1);
      ctx.lineTo(side * 12.5, headY + 1);
      ctx.lineTo(side * 10.5, headY - 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.innerEar;
      ctx.beginPath();
      ctx.moveTo(side * 6.5, headY);
      ctx.lineTo(side * 11, headY);
      ctx.lineTo(side * 10, headY - 6);
      ctx.closePath();
      ctx.fill();
    };
    drawWolfEar(-1);
    drawWolfEar(1);
  } else if (pal.earStyle === 'shiba') {
    outlinedRect(ctx, -13, headY - 8, 8, 9, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, -11, headY - 6, 4, 5, pal.innerEar);
    outlinedRect(ctx, 5, headY - 8, 8, 9, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, 7, headY - 6, 4, 5, pal.innerEar);
  } else if (pal.earStyle === 'fold_cat') {
    // Cute folded-down ears on sides of head
    outlinedRect(ctx, -16, headY - 2, 7, 8, pal.fur, OUTLINE, pal.furLight);
    outlinedRect(ctx, 9, headY - 2, 7, 8, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, -14, headY + 2, 4, 3, pal.innerEar);
    rect(ctx, 10, headY + 2, 4, 3, pal.innerEar);
  } else if (pal.earStyle === 'persian') {
    outlinedRect(ctx, -13, headY - 6, 7, 7, pal.fur, OUTLINE, pal.furLight);
    outlinedRect(ctx, 6, headY - 6, 7, 7, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, -11, headY - 4, 3, 3, pal.innerEar);
    rect(ctx, 8, headY - 4, 3, 3, pal.innerEar);
  } else if (pal.earStyle === 'panther' || pal.earStyle === 'lion') {
    outlinedRect(ctx, -13, headY - 6, 7, 7, pal.fur, OUTLINE, pal.furLight);
    outlinedRect(ctx, 6, headY - 6, 7, 7, pal.fur, OUTLINE, pal.furLight);
  } else if (pal.earStyle === 'bunny') {
    outlinedRect(ctx, -11, headY - 16, 7, 17, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, -9, headY - 13, 3, 12, pal.innerEar);
    outlinedRect(ctx, 4, headY - 16, 7, 17, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, 6, headY - 13, 3, 12, pal.innerEar);
  } else if (pal.earStyle === 'owl') {
    // Owl feathered ear tufts
    outlinedRect(ctx, -14, headY - 6, 6, 7, pal.furShade, OUTLINE, pal.fur);
    outlinedRect(ctx, 8, headY - 6, 6, 7, pal.furShade, OUTLINE, pal.fur);
  } else if (pal.earStyle === 'peacock') {
    // Miniature golden feather crown tuft rising from head!
    const tuftStems = [
      { dx: -5, h: 10 },
      { dx: 0, h: 13 },
      { dx: 5, h: 10 },
    ];
    for (const s of tuftStems) {
      rect(ctx, s.dx - 1, headY - s.h, 2, s.h + 1, '#0f766e');
      outlinedRect(ctx, s.dx - 2, headY - s.h - 3, 4, 4, '#fbbf24', OUTLINE, '#fef08a');
      rect(ctx, s.dx - 1, headY - s.h - 2, 2, 2, '#34d399');
    }
  } else if (pal.earStyle === 'hyena') {
    // Rounded spotted hyena ears + scruffy dark charcoal mohawk mane tuft!
    outlinedRect(ctx, -14, headY - 7, 8, 8, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, -12, headY - 5, 4, 4, pal.innerEar);
    outlinedRect(ctx, 6, headY - 7, 8, 8, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, 8, headY - 5, 4, 4, pal.innerEar);
    // Scruffy spiked charcoal mohawk tuft on crown
    outlinedRect(ctx, -5, headY - 9, 10, 9, '#1f2937', OUTLINE, '#4b5563');
    rect(ctx, -4, headY - 11, 3, 3, '#1f2937');
    rect(ctx, 1, headY - 12, 3, 4, '#1f2937');
  } else if (pal.earStyle === 'zombie') {
    // Jagged hound ears with a distinctive tattered ear notch on right ear!
    outlinedRect(ctx, -13, headY - 10, 7, 11, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, -11, headY - 7, 3, 6, pal.innerEar);
    // Right ear with missing tattered notch
    outlinedRect(ctx, 6, headY - 9, 7, 10, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, 8, headY - 6, 3, 5, pal.innerEar);
    rect(ctx, 10, headY - 7, 4, 3, OUTLINE); // tattered notch cut
    rect(ctx, 11, headY - 7, 3, 2, '#1e293b');
  }

  // Head Base (Chibi Rounded Pixel Box)
  outlinedRect(ctx, -14, headY, 28, 22, pal.fur, OUTLINE, pal.furLight);
  // Soft cheek tufts
  rect(ctx, -16, headY + 11, 3, 7, pal.fur);
  rect(ctx, 13, headY + 11, 3, 7, pal.fur);
  // Lower muzzle / cream fur patch
  if (
    pal.earStyle === 'shiba' ||
    pal.earStyle === 'owl' ||
    pal.earStyle === 'wolf' ||
    pal.earStyle === 'peacock' ||
    pal.earStyle === 'zombie' ||
    pal.spotted
  ) {
    rect(ctx, -10, headY + 12, 20, 9, pal.furLight);
  }

  // Distinguished Leopard Rosette / Hyena Charcoal Spots
  if (pal.spotted) {
    const spotCol = pal.earStyle === 'hyena' ? '#1f2937' : '#451a03';
    rect(ctx, -11, headY + 2, 3, 2, spotCol);
    rect(ctx, -4, headY + 1, 3, 2, spotCol);
    rect(ctx, 5, headY + 2, 3, 2, spotCol);
    rect(ctx, 10, headY + 6, 2, 2, spotCol);
    rect(ctx, -12, headY + 6, 2, 2, spotCol);
    if (pal.earStyle === 'hyena') {
      rect(ctx, -9, headY + 14, 2, 2, spotCol);
      rect(ctx, 8, headY + 15, 2, 2, spotCol);
    }
  }

  // Graceful Golden Pearl Hairpin for Fox Mom
  if (pal.hairpin) {
    outlinedRect(ctx, 6, headY - 2, 6, 4, '#fbbf24', OUTLINE, '#fef9c3');
    rect(ctx, 8, headY - 1, 2, 2, '#f43f5e');
  }

  // Courier Owl Blue Cap
  if (pal.accessory === 'cap_bag') {
    outlinedRect(ctx, -14, headY - 4, 28, 7, '#0284c7', OUTLINE, '#38bdf8');
    outlinedRect(ctx, dir > 0 ? -2 : -16, headY + 1, 18, 3, '#0369a1', OUTLINE);
  }

  // Facial Expressions (Eyes, Cheeks, Nose/Beak)
  const eyeShift = dir * 2;
  const blink = Math.sin(time * 0.9 + actor.x) > 0.97 && actor.pose !== 'shock_jump';
  if (actor.pose === 'sleep_desk') {
    // Sleeping closed eyes
    rect(ctx, -8 + eyeShift, headY + 11, 5, 2, OUTLINE);
    rect(ctx, 3 + eyeShift, headY + 11, 5, 2, OUTLINE);
  } else if (actor.pose === 'shock_jump') {
    // Wide startled eyes
    outlinedRect(ctx, -9 + eyeShift, headY + 7, 6, 7, '#ffffff', OUTLINE);
    outlinedRect(ctx, 3 + eyeShift, headY + 7, 6, 7, '#ffffff', OUTLINE);
    rect(ctx, -7 + eyeShift, headY + 9, 2, 3, OUTLINE);
    rect(ctx, 5 + eyeShift, headY + 9, 2, 3, OUTLINE);
  } else if (actor.pose === 'kneel_defeat') {
    // Sad > < eyes + forehead gloom lines
    rect(ctx, -8 + eyeShift, headY + 10, 5, 2, OUTLINE);
    rect(ctx, 3 + eyeShift, headY + 10, 5, 2, OUTLINE);
    rect(ctx, -11, headY + 2, 2, 5, '#475569');
    rect(ctx, -7, headY + 2, 2, 4, '#475569');
    rect(ctx, -3, headY + 2, 2, 5, '#475569');
  } else if (blink) {
    rect(ctx, -8 + eyeShift, headY + 10, 5, 2, OUTLINE);
    rect(ctx, 3 + eyeShift, headY + 10, 5, 2, OUTLINE);
  } else if (pal.earStyle === 'zombie') {
    // Glowing crimson-amber pixel eyes (layered halo, zero blur!)
    drawLayeredHalo(ctx, -6 + eyeShift, headY + 10, 7, 6, 239, 68, 68, 0.42, 2);
    drawLayeredHalo(ctx, 5 + eyeShift, headY + 10, 7, 6, 239, 68, 68, 0.42, 2);
    rect(ctx, -8 + eyeShift, headY + 7, 5, 6, OUTLINE);
    rect(ctx, -7 + eyeShift, headY + 8, 3, 4, '#ef4444');
    rect(ctx, -6 + eyeShift, headY + 9, 2, 2, '#fbbf24');
    rect(ctx, 3 + eyeShift, headY + 7, 5, 6, OUTLINE);
    rect(ctx, 4 + eyeShift, headY + 8, 3, 4, '#ef4444');
    rect(ctx, 5 + eyeShift, headY + 9, 2, 2, '#fbbf24');
  } else {
    // Expressive sparkling chibi eyes
    rect(ctx, -8 + eyeShift, headY + 7, 5, 6, OUTLINE);
    rect(ctx, -7 + eyeShift, headY + 9, 3, 3, pal.eye);
    rect(ctx, -8 + eyeShift, headY + 7, 2, 2, '#ffffff'); // eye shine

    rect(ctx, 3 + eyeShift, headY + 7, 5, 6, OUTLINE);
    rect(ctx, 4 + eyeShift, headY + 9, 3, 3, pal.eye);
    rect(ctx, 3 + eyeShift, headY + 7, 2, 2, '#ffffff');
    // Mischievous angled brows for hyena raider
    if (pal.earStyle === 'hyena') {
      rect(ctx, -9 + eyeShift, headY + 5, 5, 2, '#1f2937');
      rect(ctx, 4 + eyeShift, headY + 5, 5, 2, '#1f2937');
    }
  }

  // Round Spectacles for Owl Teacher (crisp fillRect frame, zero strokeRect)
  if (pal.accessory === 'glasses') {
    drawPixelFrame(ctx, -10 + eyeShift, headY + 6, 8, 8, 1, '#fbbf24');
    drawPixelFrame(ctx, 2 + eyeShift, headY + 6, 8, 8, 1, '#fbbf24');
    rect(ctx, -2 + eyeShift, headY + 9, 4, 1, '#fbbf24');
  }
  // Elder Shiba white fluffy eyebrows
  if (pal.accessory === 'brows') {
    outlinedRect(ctx, -10 + eyeShift, headY + 4, 7, 3, '#ffffff', OUTLINE);
    outlinedRect(ctx, 3 + eyeShift, headY + 4, 7, 3, '#ffffff', OUTLINE);
  }

  // Rosy Cheeks
  rect(ctx, -12 + eyeShift, headY + 13, 3, 2, 'rgba(244,114,182,0.58)');
  rect(ctx, 9 + eyeShift, headY + 13, 3, 2, 'rgba(244,114,182,0.58)');

  // Nose / Owl & Peacock Beak / Hyena Mischievous Grin
  if (pal.earStyle === 'owl' || pal.earStyle === 'peacock') {
    outlinedRect(ctx, -2 + eyeShift, headY + 12, 4, 4, '#fbbf24', OUTLINE, '#fef08a');
  } else if (pal.earStyle === 'hyena') {
    rect(ctx, -2 + eyeShift, headY + 13, 4, 2, '#1f2937');
    // Mischievous toothy hyena grin!
    rect(ctx, -5 + eyeShift, headY + 16, 10, 2, OUTLINE);
    rect(ctx, -4 + eyeShift, headY + 16, 2, 2, '#ffffff');
    rect(ctx, 2 + eyeShift, headY + 16, 2, 2, '#ffffff');
  } else {
    rect(ctx, -2 + eyeShift, headY + 13, 4, 2, '#1e1b4b');
    // Tiny cute mouth
    if (actor.isSpeaking && Math.floor(time * 10) % 2 === 0) {
      rect(ctx, -2 + eyeShift, headY + 16, 4, 3, '#e11d48');
    } else {
      rect(ctx, -1 + eyeShift, headY + 16, 2, 1, '#64748b');
    }
  }

  // Floating Zzz for sleep_desk pose
  if (actor.pose === 'sleep_desk') {
    for (let i = 0; i < 3; i++) {
      const p = (time * 0.65 + i * 0.33) % 1;
      const zx = 12 + p * 12 + Math.sin(time * 3 + i) * 3;
      const zy = headY - 4 - p * 26;
      drawPixelTextOutlined(ctx, i === 2 ? 'Z' : 'z', zx, zy, '#bae6fd', 8 + i * 2, 'center', OUTLINE);
    }
  }

  // ---- Animated Pixel Emote Bubble ----
  if (actor.emote && actor.emote !== 'none') {
    drawEmoteBubble(ctx, actor.isSpeaking ? 18 : 0, headY - 40, actor.emote, time);
  }
  } finally {
    ctx.restore();
  }

  // ---- Compact Crisp Nameplate below feet ----
  const label = actor.name;
  ctx.save();
  try {
    ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
    const tw = Math.ceil(ctx.measureText(label).width);
    const pillW = Math.max(34, tw + 12);
    const pillX = Math.round(x - pillW / 2);
    const pillY = Math.round(y + 6);
    const borderColor = actor.isSpeaking ? '#fbbf24' : actor.isPlayer ? '#38bdf8' : '#475569';
    outlinedRect(ctx, pillX, pillY, pillW, 13, 'rgba(15,10,28,0.82)', borderColor);
    ctx.fillStyle = actor.isSpeaking ? '#fef08a' : actor.isPlayer ? '#e0f2fe' : '#f1f5f9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, pillY + 7);
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// Authentic Animated Pixel Emote Bubbles
// ============================================================================

function drawEmoteBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  emote: StoryEmoteId,
  time: number
): void {
  const bob = Math.sin(time * 6.5) * 2.2;
  const bx = Math.round(cx);
  const by = Math.round(cy + bob);

  // Crisp pixel speech bubble
  const bg = emote === 'pact' ? '#2e1065' : '#fffdf7';
  const border = emote === 'pact' ? '#e879f9' : OUTLINE;
  outlinedRect(ctx, bx - 12, by - 11, 24, 19, bg, border, emote === 'pact' ? '#6b21a8' : '#ffffff');
  // Speech pointer tail
  rect(ctx, bx - 2, by + 8, 4, 3, border);
  rect(ctx, bx - 1, by + 8, 2, 2, bg);

  switch (emote) {
    case 'shock': {
      const pop = Math.abs(Math.sin(time * 12)) * 2;
      rect(ctx, bx - 2, by - 8 - pop * 0.5, 4, 9, '#ef4444');
      rect(ctx, bx - 2, by + 3, 4, 3, '#ef4444');
      rect(ctx, bx - 1, by - 7, 1, 4, '#fecaca');
      break;
    }
    case 'sweat': {
      const drop = (time * 14) % 7;
      outlinedRect(ctx, bx - 6, by - 7 + drop * 0.5, 4, 6, '#38bdf8', '#0284c7');
      rect(ctx, bx - 5, by - 6 + drop * 0.5, 1, 2, '#e0f2fe');
      outlinedRect(ctx, bx + 2, by - 5 + ((drop + 3) % 7) * 0.5, 4, 6, '#38bdf8', '#0284c7');
      break;
    }
    case 'anger': {
      const pulse = Math.sin(time * 10) > 0 ? 1 : 0;
      const c = '#dc2626';
      rect(ctx, bx - 6 - pulse, by - 3, 12 + pulse * 2, 2, c);
      rect(ctx, bx - 6 - pulse, by + 1, 12 + pulse * 2, 2, c);
      rect(ctx, bx - 3, by - 7 - pulse, 2, 12 + pulse * 2, c);
      rect(ctx, bx + 1, by - 7 - pulse, 2, 12 + pulse * 2, c);
      break;
    }
    case 'idea': {
      drawLayeredHalo(ctx, bx, by - 2, 12, 12, 251, 191, 36, 0.36, 2);
      outlinedRect(ctx, bx - 4, by - 7, 8, 8, '#fde047', '#b45309', '#ffffff');
      rect(ctx, bx - 2, by + 2, 4, 3, '#64748b');
      // Rays
      rect(ctx, bx, by - 10, 1, 2, '#f59e0b');
      rect(ctx, bx - 8, by - 4, 2, 1, '#f59e0b');
      rect(ctx, bx + 6, by - 4, 2, 1, '#f59e0b');
      break;
    }
    case 'heartbreak': {
      const split = Math.sin(time * 6) * 1.2;
      rect(ctx, bx - 7 - split, by - 6, 5, 5, '#ec4899');
      rect(ctx, bx - 5 - split, by - 1, 4, 4, '#ec4899');
      rect(ctx, bx + 2 + split, by - 6, 5, 5, '#ec4899');
      rect(ctx, bx + 1 + split, by - 1, 4, 4, '#ec4899');
      rect(ctx, bx - 1, by - 5, 2, 9, '#1e1b4b'); // jagged crack
      break;
    }
    case 'sparkle': {
      const rot = Math.floor(time * 6) % 2;
      const drawStar = (sx: number, sy: number, r: number, col: string) => {
        rect(ctx, sx - r, sy, r * 2 + 1, 1, col);
        rect(ctx, sx, sy - r, 1, r * 2 + 1, col);
      };
      drawStar(bx - 3, by - 2, 3 + rot, '#f59e0b');
      drawStar(bx + 5, by - 5, 2 - rot * 0.5, '#fbbf24');
      drawStar(bx + 4, by + 3, 2, '#38bdf8');
      break;
    }
    case 'music': {
      const m1 = Math.sin(time * 8) * 2;
      const m2 = Math.cos(time * 8) * 2;
      rect(ctx, bx - 6, by - 6 + m1, 2, 8, '#7c3aed');
      rect(ctx, bx - 8, by + m1, 4, 3, '#7c3aed');
      rect(ctx, bx + 3, by - 7 + m2, 2, 8, '#ec4899');
      rect(ctx, bx + 1, by - 1 + m2, 4, 3, '#ec4899');
      rect(ctx, bx - 5, by - 6 + m1, 9, 2, '#7c3aed');
      break;
    }
    case 'pact': {
      const jit = Math.sin(time * 32) > 0 ? 1 : -1;
      // Glitching violet-red lightning sigil
      rect(ctx, bx - 1 + jit, by - 8, 4, 4, '#f43f5e');
      rect(ctx, bx - 4 - jit, by - 4, 7, 3, '#e879f9');
      rect(ctx, bx - 1 + jit, by - 1, 5, 3, '#f43f5e');
      rect(ctx, bx - 3, by + 2, 4, 4, '#c084fc');
      break;
    }
    default:
      break;
  }
}

// ============================================================================
// Walk-to-Trigger Fitted Prop Target Brackets (Default-Hidden) & Click Ripple
// ============================================================================

function drawFittedCornerBrackets(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfSize: number,
  armLen: number,
  color: string
): void {
  const x0 = Math.round(cx - halfSize);
  const y0 = Math.round(cy - halfSize);
  const x1 = Math.round(cx + halfSize);
  const y1 = Math.round(cy + halfSize);
  const t = 2;

  const drawArm = (x: number, y: number, w: number, h: number) => {
    rect(ctx, x - 1, y - 1, w + 2, h + 2, OUTLINE);
    rect(ctx, x, y, w, h, color);
  };

  // Top-left
  drawArm(x0, y0, armLen, t);
  drawArm(x0, y0, t, armLen);
  // Top-right
  drawArm(x1 - armLen, y0, armLen, t);
  drawArm(x1 - t, y0, t, armLen);
  // Bottom-left
  drawArm(x0, y1 - t, armLen, t);
  drawArm(x0, y1 - armLen, t, armLen);
  // Bottom-right
  drawArm(x1 - armLen, y1 - t, armLen, t);
  drawArm(x1 - t, y1 - armLen, t, armLen);
}

function drawWalkBeacon(
  ctx: CanvasRenderingContext2D,
  obj: StoryWalkObjective,
  time: number,
  isNear: boolean,
  showHints: boolean
): void {
  const bx = Math.round(obj.targetX);
  const by = Math.round(obj.targetY);
  const pulse = 0.5 + 0.5 * Math.sin(time * 5.2);

  // When hints are hidden (default), render ONLY subtle natural scene storytelling glints — zero neon bullseyes!
  if (!showHints) {
    drawLayeredHalo(
      ctx,
      bx,
      by,
      15 + pulse * 3,
      5 + pulse * 1.5,
      isNear ? 110 : 254,
      isNear ? 231 : 240,
      isNear ? 183 : 190,
      isNear ? 0.22 : 0.13,
      2
    );
    // 3 tiny organic rising dust/light glint pixels on the prop
    for (let i = 0; i < 3; i++) {
      const ph = (time * 0.85 + i * 0.34) % 1;
      const gx = Math.round(bx + Math.sin(time * 2.2 + i * 2.1) * 11);
      const gy = Math.round(by - 6 - ph * 20);
      const alpha = Math.sin(ph * Math.PI) * (isNear ? 0.72 : 0.45);
      ctx.fillStyle = isNear
        ? `rgba(110, 231, 183, ${alpha.toFixed(2)})`
        : `rgba(254, 243, 199, ${alpha.toFixed(2)})`;
      ctx.fillRect(gx, gy, 2, 2);
    }
    if (isNear) {
      drawPixelTextOutlined(ctx, '[E]', bx, by - 26 - Math.round(pulse * 2), '#a7f3d0', 8, 'center', OUTLINE);
    }
    return;
  }

  // Hints ON (提示框): Crisp fitted ±26px glowing target brackets + bobbing pixel arrow + compact tag
  drawLayeredHalo(
    ctx,
    bx,
    by,
    24 + pulse * 6,
    10 + pulse * 3,
    isNear ? 52 : 251,
    isNear ? 211 : 191,
    isNear ? 153 : 36,
    0.34,
    3
  );

  // Exact ±26px fitted interactive prop bracket frame (zero strokeRect!)
  const bracketHalf = 26 + Math.round(pulse * 2);
  drawFittedCornerBrackets(ctx, bx, by - 4, bracketHalf, 10, isNear ? '#34d399' : '#fef08a');

  // Floating bobbing golden pixel arrow above fitted bracket
  const arrowY = Math.round(by - 38 - pulse * 5);
  outlinedRect(ctx, bx - 4, arrowY - 10, 8, 9, isNear ? '#34d399' : '#fbbf24', OUTLINE, '#fef9c3');
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.moveTo(bx - 9, arrowY - 1);
  ctx.lineTo(bx + 9, arrowY - 1);
  ctx.lineTo(bx, arrowY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = isNear ? '#6ee7b7' : '#fde047';
  ctx.beginPath();
  ctx.moveTo(bx - 6, arrowY);
  ctx.lineTo(bx + 6, arrowY);
  ctx.lineTo(bx, arrowY + 5);
  ctx.closePath();
  ctx.fill();

  // Crisp Beacon Tag (auto-clamped inside stage & never duplicates leading emoji)
  const titleText = obj.label.startsWith(obj.emoji) ? obj.label : `${obj.emoji} ${obj.label}`;
  const subText = isNear ? '✦ 按 [E] 或点击立即触发' : '[E] / 点击互动';
  const tagX = clamp(bx, 74, STAGE_W - 74);
  const tagY = Math.max(24, arrowY - 26);
  outlinedRect(ctx, tagX - 66, tagY - 11, 132, 24, 'rgba(15,10,32,0.9)', isNear ? '#34d399' : '#fbbf24');
  drawPixelTextOutlined(ctx, titleText, tagX, tagY - 3, '#fef08a', 9, 'center', OUTLINE);
  drawPixelTextOutlined(ctx, subText, tagX, tagY + 7, isNear ? '#6ee7b7' : '#7dd3fc', 8, 'center', OUTLINE);
}

function drawClimaxPropCue(
  ctx: CanvasRenderingContext2D,
  prop: NonNullable<StoryStageRenderState['climaxProp']>,
  time: number,
  showHints: boolean
): void {
  const bx = Math.round(prop.x);
  const by = Math.round(prop.y);
  const pulse = 0.5 + 0.5 * Math.sin(time * 4.6);

  if (!showHints) {
    // Minimal organic glint only
    const gx = Math.round(bx + Math.sin(time * 2.4) * 8);
    const gy = Math.round(by - 14 - ((time * 10) % 12));
    rect(ctx, gx, gy, 2, 2, prop.solved ? 'rgba(52,211,153,0.45)' : 'rgba(251,191,36,0.52)');
    return;
  }

  const col = prop.solved ? '#34d399' : '#f472b6';
  drawFittedCornerBrackets(ctx, bx, by - 4, 26 + Math.round(pulse * 2), 9, col);
  const tagX = clamp(bx, 70, STAGE_W - 70);
  const tagY = Math.max(26, by - 44 - Math.round(pulse * 3));
  outlinedRect(ctx, tagX - 62, tagY - 10, 124, 21, 'rgba(15,10,32,0.88)', col);
  drawPixelTextOutlined(
    ctx,
    `${prop.emoji} ${prop.label}`,
    tagX,
    tagY,
    prop.solved ? '#a7f3d0' : '#fef08a',
    8,
    'center',
    OUTLINE
  );
}

function drawWalkTargetRipple(
  ctx: CanvasRenderingContext2D,
  pos: { x: number; y: number },
  time: number
): void {
  const p = (time * 2.2) % 1;
  ctx.strokeStyle = `rgba(56,189,248,${(0.75 * (1 - p)).toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(pos.x, pos.y, 4 + p * 16, 2 + p * 6, 0, 0, Math.PI * 2);
  ctx.stroke();
}

// ============================================================================
// Beat Visual FX & Confetti
// ============================================================================

function drawStageFx(
  ctx: CanvasRenderingContext2D,
  state: StoryStageRenderState
): void {
  const { activeFx, fxTimer = 0, time, actors } = state;

  if (activeFx === 'spotlight') {
    const speaker = actors.find((a) => a.isSpeaking) || actors[0];
    const sx = speaker ? speaker.x : STAGE_W / 2;
    const sy = speaker ? speaker.y - 24 : STAGE_H / 2;
    // Dramatic darkened perimeter + volumetric cone
    ctx.fillStyle = 'rgba(8,5,18,0.48)';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    drawLayeredCone(ctx, sx, 0, 26, sy + 42, 86, 254, 240, 138, 0.34, 4);
    drawLayeredHalo(ctx, sx, sy + 24, 62, 22, 254, 240, 138, 0.25, 3);
  }

  if (activeFx === 'pact_glitch') {
    const intensity = Math.max(0.28, 1 - fxTimer * 0.4);
    ctx.fillStyle = `rgba(126,34,206,${(0.18 * intensity).toFixed(3)})`;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    for (let i = 0; i < 16; i++) {
      const gy = Math.floor(hash1(i * 19 + Math.floor(time * 18)) * STAGE_H);
      const gh = 2 + (i % 4);
      const gw = 40 + Math.floor(hash1(i * 7 + Math.floor(time * 12)) * 220);
      const gx = Math.floor(hash1(i * 31 + Math.floor(time * 14)) * (STAGE_W - gw));
      rect(ctx, gx, gy, gw, gh, i % 2 === 0 ? 'rgba(232,121,249,0.58)' : 'rgba(244,63,94,0.48)');
    }
  }

  if (activeFx === 'projector_reveal') {
    const flash = Math.max(0, 1 - fxTimer * 1.4);
    drawLayeredCone(ctx, 320, 0, 14, 152, 168, 56, 189, 248, 0.24, 3);
    if (flash > 0.01) {
      ctx.fillStyle = `rgba(224,242,254,${(flash * 0.45).toFixed(3)})`;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    }
  }

  if (activeFx === 'confetti' || state.confettiActive) {
    const colors = ['#f43f5e', '#fbbf24', '#38bdf8', '#34d399', '#c084fc', '#fb7185'];
    for (let i = 0; i < 54; i++) {
      const cx = (hash1(i * 17) * STAGE_W + Math.sin(time * 2.5 + i) * 26 + STAGE_W) % STAGE_W;
      const cy = ((hash1(i * 41) * STAGE_H + time * (48 + (i % 5) * 14)) % (STAGE_H + 24)) - 12;
      const w = 4 + (i % 3);
      const h = Math.max(2, Math.round(3 + Math.sin(time * 8 + i) * 2));
      rect(ctx, cx, cy, w, h, colors[i % colors.length]);
    }
  }
}

// ============================================================================
// Hilarious Animated Death Gags (5 Distinct Pixel Gags)
// ============================================================================

function drawDeathGag(
  ctx: CanvasRenderingContext2D,
  gag: NonNullable<StoryStageRenderState['deathGag']>,
  time: number
): void {
  // First dispatch to ALL 41 unique bespoke Koi-Density death gags by deathId (zero repetition!)
  if (gag.deathId) {
    if (drawGaokaoOrZhenjiaDeathGag(ctx, gag, time)) return;
    if (drawMoshiDeathGag(ctx, gag, time)) return;
  }

  const { anim, progress, targetX, targetY } = gag;

  if (anim === 'truck') {
    // Chunky bright-blue pixel Delivery Truck zooms rapidly across the stage!
    const truckX = STAGE_W + 90 - progress * (STAGE_W + 260);
    const truckY = clamp(targetY - 46, 150, 245);

    // Motion speedlines
    for (let i = 0; i < 14; i++) {
      const ly = truckY - 12 + i * 8;
      const lx = truckX + 90 + (i % 3) * 24;
      rect(ctx, lx, ly, 60 + (i % 4) * 22, 2, 'rgba(255,255,255,0.65)');
    }

    // Headlight beam
    drawLayeredCone(ctx, truckX - 18, truckY + 42, 6, truckY + 62, 42, 254, 240, 138, 0.32, 3);

    // Cargo Box
    outlinedRect(ctx, truckX + 24, truckY, 108, 56, '#f8fafc', OUTLINE, '#ffffff');
    rect(ctx, truckX + 24, truckY + 38, 108, 14, '#0284c7');
    drawPixelTextOutlined(ctx, '异世界速递', truckX + 78, truckY + 22, '#0284c7', 12, 'center', '#e0f2fe');
    // Truck Cab (bright blue)
    outlinedRect(ctx, truckX - 20, truckY + 14, 44, 42, '#0ea5e9', OUTLINE, '#38bdf8');
    outlinedRect(ctx, truckX - 16, truckY + 20, 22, 16, '#bae6fd', OUTLINE, '#ffffff'); // windshield
    outlinedRect(ctx, truckX - 24, truckY + 42, 8, 8, '#fef08a', OUTLINE); // headlight
    // Spinning Pixel Wheels
    const wheelXs = [truckX - 4, truckX + 46, truckX + 106];
    for (const wx of wheelXs) {
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(wx, truckY + 58, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(wx, truckY + 58, 9, 0, Math.PI * 2);
      ctx.fill();
      const sp = Math.round(Math.sin(time * 36) * 4);
      rect(ctx, wx - 4, truckY + 57, 8, 2, '#cbd5e1');
      rect(ctx, wx - 1 + sp * 0.2, truckY + 54, 2, 8, '#cbd5e1');
    }

    // Impact comic starburst when truck passes protagonist
    if (progress > 0.3 && progress < 0.72) {
      const burst = 1 - Math.abs(progress - 0.5) * 4;
      drawLayeredHalo(ctx, targetX, targetY - 24, 58 * burst, 46 * burst, 251, 191, 36, 0.55, 3);
      drawPixelTextOutlined(ctx, 'BOOM!!', targetX, targetY - 34, '#fef08a', 18, 'center', '#991b1b');
    }
  } else if (anim === 'zap') {
    // Violet-white lightning bolt from ceiling + glitch scanlines!
    const flash = Math.sin(progress * Math.PI * 6) > 0;
    ctx.fillStyle = flash ? 'rgba(192,132,252,0.32)' : 'rgba(20,10,38,0.45)';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Multi-layered jagged bolt
    const segments = 9;
    const pts: Array<[number, number]> = [[targetX, 0]];
    for (let i = 1; i < segments; i++) {
      const frac = i / segments;
      const jitter = (hash1(i * 17 + Math.floor(time * 24)) - 0.5) * 42;
      pts.push([targetX + jitter, frac * (targetY - 12)]);
    }
    pts.push([targetX, targetY - 8]);

    const strokeBolt = (width: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    };
    strokeBolt(12, 'rgba(168,85,247,0.45)');
    strokeBolt(6, '#e879f9');
    strokeBolt(2.5, '#ffffff');
    drawLayeredHalo(ctx, targetX, targetY - 18, 48, 36, 232, 121, 249, 0.52, 4);

    // Glitch scanlines
    for (let i = 0; i < 14; i++) {
      const gy = (i * 27 + Math.floor(time * 90)) % STAGE_H;
      rect(ctx, 0, gy, STAGE_W, 2, i % 2 === 0 ? 'rgba(244,63,94,0.4)' : 'rgba(192,132,252,0.45)');
    }
    drawPixelTextOutlined(ctx, '✦ ZZZAP!! ✦', targetX, Math.max(46, targetY - 76), '#f5d0fe', 15, 'center', '#3b0764');
  } else if (anim === 'security') {
    // Dual spotlights + red caution tape + blackout curtain drop!
    const curtainH = Math.min(STAGE_H * 0.42, progress * STAGE_H * 0.55);
    ctx.fillStyle = 'rgba(10,6,20,0.48)';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    const sweep = Math.sin(progress * Math.PI * 3) * 38;
    drawLayeredCone(ctx, 120, 0, 14, STAGE_H, 86, 244, 63, 94, 0.25, 3);
    drawLayeredCone(ctx, STAGE_W - 120, 0, 14, STAGE_H, 86, 56, 189, 248, 0.25, 3);
    drawLayeredHalo(ctx, targetX + sweep * 0.3, targetY - 22, 46, 46, 254, 240, 138, 0.28, 3);

    // Diagonal Red-Gold Caution Tape
    ctx.save();
    try {
      ctx.translate(STAGE_W / 2, STAGE_H / 2);
      ctx.rotate(-0.14);
      const tapeW = progress * STAGE_W * 1.4;
      outlinedRect(ctx, -tapeW / 2, -16, tapeW, 30, '#dc2626', '#fef08a');
      if (progress > 0.28) {
        drawPixelTextOutlined(ctx, '[!] 现场封锁 · 保安大哥已就位 [!]', 0, 0, '#fef08a', 13, 'center', '#450a0a');
      }
    } finally {
      ctx.restore();
    }

    // Heavy Crimson Velvet Curtain Drop from top
    outlinedRect(ctx, 0, 0, STAGE_W, curtainH, '#7f1d1d', OUTLINE);
    for (let x = 14; x < STAGE_W; x += 28) {
      rect(ctx, x, 0, 10, curtainH, '#991b1b');
    }
    rect(ctx, 0, Math.max(0, curtainH - 6), STAGE_W, 6, '#fbbf24');
  } else if (anim === 'collapse') {
    // Dramatic manga speedlines + dizzy orbiting golden stars!
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + progress * 0.5;
      const r1 = 120 + (i % 3) * 24;
      const r2 = 380;
      ctx.beginPath();
      ctx.moveTo(targetX + Math.cos(ang) * r1, targetY - 22 + Math.sin(ang) * r1);
      ctx.lineTo(targetX + Math.cos(ang) * r2, targetY - 22 + Math.sin(ang) * r2);
      ctx.stroke();
    }
    // Orbiting dizzy golden stars above protagonist's head
    for (let i = 0; i < 5; i++) {
      const ang = time * 6.5 + (i * Math.PI * 2) / 5;
      const sx = targetX + Math.cos(ang) * 26;
      const sy = targetY - 62 + Math.sin(ang) * 8;
      outlinedRect(ctx, sx - 3, sy - 3, 6, 6, '#fde047', '#b45309', '#ffffff');
    }
    drawPixelTextOutlined(ctx, '★ 晕菜了... ★', targetX, Math.max(38, targetY - 82), '#fef08a', 14, 'center', OUTLINE);
  } else if (anim === 'freeze') {
    // Frosty blue-grey desaturated freeze vignette + pixel icicles!
    const freezeA = Math.min(0.55, progress * 0.72);
    ctx.fillStyle = `rgba(148,197,235,${freezeA.toFixed(3)})`;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    ctx.fillStyle = `rgba(30,58,138,${(freezeA * 0.45).toFixed(3)})`;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Pixel icicles hanging from top edge
    const icicleGrow = Math.min(1, progress * 1.4);
    for (let ix = 8; ix < STAGE_W; ix += 24) {
      const ih = (18 + (ix % 5) * 9) * icicleGrow;
      outlinedRect(ctx, ix, 0, 12, ih, '#bae6fd', '#0284c7', '#ffffff');
      rect(ctx, ix + 3, ih, 6, ih * 0.35, '#e0f2fe');
    }
    // Frost block around protagonist
    const blockH = 56 * icicleGrow;
    outlinedRect(
      ctx,
      targetX - 22,
      targetY - blockH + 6,
      44,
      blockH,
      'rgba(186,230,253,0.52)',
      '#38bdf8',
      'rgba(255,255,255,0.8)'
    );
    drawPixelTextOutlined(ctx, '◈ 社死冰封 ◈', targetX, Math.max(44, targetY - 72), '#e0f2fe', 14, 'center', '#0c4a6e');
  }
}

// ============================================================================
// Main Stage Entry Point
// ============================================================================

/**
 * Physical Architectural Barrier Overlay rendered strictly IN FRONT OF `layer === 'behind_bars'` actors
 * (outside blizzard vent bars, exterior rooftop CCTV railings, welded fortress gates, or ajar corridor doors)
 * so exterior threats/peeking actors NEVER look like they are hopping around inside the safe room!
 */
function drawStageBarrierOverlay(
  ctx: CanvasRenderingContext2D,
  stage: StoryStageTheme,
  time: number,
  bookId?: StoryBookId
): void {
  const isHd = READY_HD_SCENES.has(STORY_HD_SCENE_IDS[stage]);
  if (stage === 'winter_watch') {
    const rattle = Math.round(Math.sin(time * 28) * 1.2);
    if (isHd) {
      // HD Snowbound Outpost: riveted steel fortification bars fitted cleanly inside the stone battlement embrasure (x=276..336, y=206..270)
      for (let bx = 282; bx <= 330; bx += 12) {
        rect(ctx, bx + Math.round(rattle * 0.4), 208, 3, 62, '#1e293b');
        rect(ctx, bx + 1 + Math.round(rattle * 0.4), 208, 1, 62, '#94a3b8');
      }
      rect(ctx, 276, 206, 62, 5, '#334155');
      rect(ctx, 276, 236, 62, 4, '#334155');
      rect(ctx, 276, 266, 62, 6, '#334155');
      if (Math.sin(time * 16) > 0.15) {
        drawLayeredHalo(ctx, 306, 242, 16, 12, 251, 146, 60, 0.36, 2);
        rect(ctx, 302 + rattle, 238, 3, 3, '#fef08a');
        rect(ctx, 310 - rattle, 244, 2, 2, '#fb923c');
      }
      return;
    }
    // Legacy procedural basement vent grille (only when HD backdrop is not active)
    ctx.strokeStyle = 'rgba(147,197,253,0.48)';
    ctx.lineWidth = 1.25;
    for (let i = 0; i < 24; i++) {
      const sx = 56 + (((i * 29 - time * 115) % 320 + 320) % 320);
      const sy = 36 + ((i * 19 + time * 190) % 102);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(Math.max(52, sx - 5), Math.min(145, sy + 11));
      ctx.stroke();
    }
    for (let bx = 76; bx <= 178; bx += 14) {
      rect(ctx, bx + (bx < 152 ? rattle * 0.4 : 0), 34, 4, 112, '#1e293b');
      rect(ctx, bx + 1 + (bx < 152 ? rattle * 0.4 : 0), 34, 1, 112, '#94a3b8');
    }
    rect(ctx, 52, 86, 332, 5, '#334155');
    rect(ctx, 72, 134, 112, 12, '#334155');
    rect(ctx, 74, 136, 108, 2, '#94a3b8');
    drawPixelTextOutlined(ctx, '[!] 地窖通风铁栅 [!]', 128, 141, '#fde047', 7, 'center', '#0f172a');
    if (Math.sin(time * 16) > 0.15) {
      drawLayeredHalo(ctx, 136, 116, 16, 12, 251, 146, 60, 0.36, 2);
      rect(ctx, 132 + rattle, 112, 3, 3, '#fef08a');
      rect(ctx, 140 - rattle, 118, 2, 2, '#fb923c');
      rect(ctx, 128, 121, 2, 2, '#ffffff');
    }
    drawPixelFrame(ctx, 48, 28, 340, 122, 4, '#334155');
  } else if (stage === 'fortress_rooftop') {
    const rattle = Math.round(Math.sin(time * 24) * 1.1);
    if (isHd) {
      // HD Rooftop Lookout: align steel safety railing & rattling CCTV arm directly onto the real HD concrete parapet (y=244..284)
      outlinedRect(ctx, 376, 244 + rattle * 0.3, 188, 5, '#475569', OUTLINE, '#cbd5e1');
      outlinedRect(ctx, 376, 260, 188, 4, '#334155', OUTLINE, '#94a3b8');
      for (let bx = 384; bx <= 558; bx += 18) {
        rect(ctx, bx, 244, 4, 38, '#1e293b');
        rect(ctx, bx + 1, 244, 1, 38, '#94a3b8');
      }
      outlinedRect(ctx, 374, 272, 194, 12, '#64748b', OUTLINE, '#cbd5e1');
      rect(ctx, 462, 224, 4, 50, '#334155');
      outlinedRect(ctx, 454 + rattle, 220, 20, 10, '#1e293b', OUTLINE, '#64748b');
      rect(ctx, 469 + rattle, 223, 3, 3, Math.floor(time * 4) % 2 === 0 ? '#ef4444' : '#7f1d1d');
      if (Math.sin(time * 18) > 0.25) {
        rect(ctx, 456 + rattle, 246, 3, 3, '#fef08a');
        rect(ctx, 474 - rattle, 252, 2, 2, '#38bdf8');
      }
      return;
    }
    outlinedRect(ctx, 396, 166 + rattle * 0.3, 188, 5, '#475569', OUTLINE, '#cbd5e1');
    outlinedRect(ctx, 396, 186, 188, 4, '#334155', OUTLINE, '#94a3b8');
    for (let bx = 404; bx <= 578; bx += 18) {
      rect(ctx, bx, 166, 4, 44, '#1e293b');
      rect(ctx, bx + 1, 166, 1, 44, '#94a3b8');
    }
    outlinedRect(ctx, 394, 198, 194, 14, '#64748b', OUTLINE, '#cbd5e1');
    rect(ctx, 482, 144, 4, 54, '#334155');
    outlinedRect(ctx, 474 + rattle, 140, 20, 10, '#1e293b', OUTLINE, '#64748b');
    rect(ctx, 489 + rattle, 143, 3, 3, Math.floor(time * 4) % 2 === 0 ? '#ef4444' : '#7f1d1d');
    if (Math.sin(time * 18) > 0.25) {
      rect(ctx, 476 + rattle, 168, 3, 3, '#fef08a');
      rect(ctx, 494 - rattle, 174, 2, 2, '#38bdf8');
    }
  } else if (stage === 'homestead_yard') {
    if (isHd) {
      // HD Homestead Courtyard: wrought-iron perimeter gate cleanly nested inside the stone wall gap between farmhouse & greenhouse (x=308..366, y=224..288)
      outlinedRect(ctx, 308, 224, 58, 5, '#475569', OUTLINE, '#94a3b8');
      outlinedRect(ctx, 308, 282, 58, 6, '#334155', OUTLINE, '#64748b');
      for (let bx = 313; bx <= 361; bx += 10) {
        rect(ctx, bx, 228, 3, 56, '#1e293b');
        rect(ctx, bx + 1, 228, 1, 56, '#94a3b8');
      }
      outlinedRect(ctx, 310, 252, 12, 14, '#b45309', OUTLINE, '#fde047');
      return;
    }
    outlinedRect(ctx, 464, 196, 98, 6, '#475569', OUTLINE, '#94a3b8');
    outlinedRect(ctx, 464, 266, 98, 8, '#334155', OUTLINE, '#64748b');
    for (let bx = 470; bx <= 556; bx += 12) {
      rect(ctx, bx, 200, 3, 70, '#1e293b');
      rect(ctx, bx + 1, 200, 1, 70, '#94a3b8');
    }
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(468, 202);
    ctx.lineTo(558, 268);
    ctx.stroke();
    outlinedRect(ctx, 466, 230, 14, 16, '#b45309', OUTLINE, '#fde047');
  } else if (stage === 'bedroom_night' && (!bookId || bookId === 'gaokao')) {
    if (isHd) {
      // HD Bedroom: floor-standing slightly ajar oak bedroom door anchored cleanly on the far-left open wall down to floorboards (x=4..52, y=144..304 — ZERO overlap with bed or guitar!)
      const doorX = 4;
      outlinedRect(ctx, doorX, 144, 48, 160, '#5e3927', OUTLINE, '#8c5840');
      outlinedRect(ctx, doorX + 8, 158, 32, 54, '#4a2b1d', '#321c12', '#754935');
      outlinedRect(ctx, doorX + 8, 224, 32, 66, '#4a2b1d', '#321c12', '#754935');
      outlinedRect(ctx, doorX + 38, 226, 6, 6, '#fbbf24', OUTLINE, '#fef08a');
      // Subtle pulsing violet static leaking along the right door crack
      for (let i = 0; i < 6; i++) {
        const gy = 156 + ((i * 23 + Math.floor(time * 24)) % 136);
        rect(ctx, doorX + 50, gy, 7, 2, i % 2 === 0 ? 'rgba(232,121,249,0.75)' : 'rgba(244,63,94,0.65)');
      }
      return;
    }
    const doorX = 468;
    outlinedRect(ctx, doorX + 18, 58, 66, 140, '#69402e', OUTLINE, '#8c5840');
    outlinedRect(ctx, doorX + 28, 72, 46, 48, '#543224', '#3b2218', '#7d4d38');
    outlinedRect(ctx, doorX + 28, 132, 46, 52, '#543224', '#3b2218', '#7d4d38');
    outlinedRect(ctx, doorX + 22, 124, 6, 6, '#fbbf24', OUTLINE, '#fef08a');
    for (let i = 0; i < 6; i++) {
      const gy = 72 + ((i * 21 + Math.floor(time * 24)) % 116);
      rect(ctx, doorX + 14, gy, 7, 2, i % 2 === 0 ? 'rgba(232,121,249,0.75)' : 'rgba(244,63,94,0.65)');
    }
  }
}

// ============================================================================
// 16+ Horror Grime & Atmospheric Tension Helpers + Climax Mechanism Animations
// ============================================================================

function getStoryHorrorGrimeConfig(state: StoryStageRenderState): HorrorSceneGrimeConfig | null {
  const { stage, bookId, bgmMood } = state;
  // Never add grime onto bright dawn / sunrise finale stages
  if (stage === 'spring_dawn' || stage === 'airport_dawn' || stage === 'school_gate') return null;

  const isTenseMood =
    bgmMood === 'tense' || bgmMood === 'dramatic' || bgmMood === 'danger' || bgmMood === 'horror';

  if (bookId === 'moshi') {
    if (stage === 'winter_watch') {
      return {
        bloodstains: [
          { x: 96, y: 158, scale: 1.0, drip: true },
          { x: 162, y: 174, scale: 0.85, drip: false },
        ],
        scratches: [
          { x: 78, y: 92, count: 4, len: 22 },
          { x: 146, y: 102, count: 3, len: 18 },
        ],
        cobwebs: [
          { corner: 'tl', size: 32 },
          { corner: 'tr', size: 30 },
        ],
        shadowEyes: { x: 64, y: 72, color: '#ef4444' },
        intensity: 0.88,
      };
    }
    if (stage === 'fortress_rooftop') {
      return {
        bloodstains: [
          { x: 432, y: 204, scale: 0.9, drip: true },
          { x: 526, y: 206, scale: 0.85, drip: false },
        ],
        scratches: [
          { x: 416, y: 172, count: 4, len: 20 },
          { x: 504, y: 176, count: 4, len: 18 },
        ],
        shadowEyes: { x: 564, y: 158, color: '#ef4444' },
        intensity: isTenseMood ? 0.85 : 0.6,
      };
    }
    if (stage === 'homestead_yard') {
      return {
        bloodstains: [
          { x: 492, y: 262, scale: 0.95, drip: false },
          { x: 544, y: 244, scale: 0.75, drip: true },
        ],
        scratches: [
          { x: 472, y: 208, count: 4, len: 22 },
          { x: 528, y: 214, count: 3, len: 18 },
        ],
        cobwebs: [{ corner: 'tl', size: 24 }],
        shadowEyes: isTenseMood ? { x: 548, y: 220, color: '#ef4444' } : undefined,
        intensity: isTenseMood ? 0.82 : 0.52,
      };
    }
    if (stage === 'supermarket_rush') {
      return {
        bloodstains: [{ x: 122, y: 268, scale: 0.85, drip: false }],
        scratches: [{ x: 540, y: 156, count: 3, len: 18 }],
        cobwebs: [{ corner: 'tr', size: 24 }],
        intensity: 0.65,
      };
    }
    return {
      cobwebs: [{ corner: 'tl', size: 22 }],
      shadowEyes: { x: 162, y: 74, color: '#ef4444' },
      intensity: 0.65,
    };
  }

  // Subtle gritty suspense details on dark tense/dramatic stages of 《重启高三》 & 《真假千金》
  if (!isTenseMood) return null;

  if (stage === 'bedroom_night') {
    return {
      cobwebs: [{ corner: 'tl', size: 22 }],
      scratches: [{ x: 454, y: 126, count: 3, len: 16 }],
      shadowEyes: bookId === 'gaokao' ? { x: 476, y: 112, color: '#c084fc' } : undefined,
      intensity: 0.68,
    };
  }
  if (stage === 'computer_midnight' || stage === 'attic_guestroom') {
    return {
      cobwebs: [
        { corner: 'tl', size: 26 },
        { corner: 'tr', size: 24 },
      ],
      scratches: [{ x: 146, y: 142, count: 3, len: 14 }],
      intensity: 0.62,
    };
  }
  if (stage === 'rainy_street') {
    return {
      bloodstains: [{ x: 188, y: 246, scale: 0.75, drip: false }],
      shadowEyes: { x: 66, y: 176, color: '#f43f5e' },
      intensity: 0.66,
    };
  }
  return null;
}

function drawClimaxMechanismEffect(
  ctx: CanvasRenderingContext2D,
  state: StoryStageRenderState
): void {
  const p = state.climaxMechanismProgress ?? 0;
  if (p <= 0.01 || !state.bookId) return;

  const { bookId, time } = state;
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;

  if (bookId === 'gaokao') {
    // Shattering violet swap-pact sigil & golden 723-score authentic verification seal
    const cx = 320;
    const cy = 152;
    const burst = Math.sin(Math.min(1, p) * Math.PI);
    if (burst > 0.04) {
      drawLayeredHalo(ctx, cx, cy, 74 * burst, 44 * burst, 192, 132, 252, 0.36 * burst, 4);
      // Flying shattered violet pact shards
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + p * 0.9;
        const dist = 16 + p * 82;
        const sx = Math.round(cx + Math.cos(ang) * dist);
        const sy = Math.round(cy + Math.sin(ang) * dist * 0.6);
        ctx.globalAlpha = Math.max(0, 1 - p * 0.95);
        outlinedRect(ctx, sx - 3, sy - 2, 6, 4, i % 2 === 0 ? '#c084fc' : '#f43f5e', OUTLINE);
      }
      ctx.globalAlpha = 1;
    }
    if (p > 0.45) {
      const a = clamp((p - 0.45) / 0.4, 0, 1);
      ctx.globalAlpha = a;
      outlinedRect(ctx, cx - 92, 26, 184, 22, 'rgba(20,12,38,0.9)', '#34d399', '#a7f3d0');
      drawPixelTextOutlined(ctx, '✓ 723分原卷验真 · 换分伪符已碎裂', cx, 37, '#fef08a', 9, 'center', OUTLINE);
      ctx.globalAlpha = 1;
    }
  } else if (bookId === 'zhenjiaqianjin') {
    // Obsidian-gold 51% equity vault popping open + citywide crimson LIVE broadcast beam!
    const vx = 462;
    const vy = 178;
    const slide = clamp(p, 0, 1);
    const doorOffset = Math.round(slide * 24);
    outlinedRect(ctx, vx - 34, vy - 26, 68, 48, '#14110f', '#eab308', '#fef08a');
    // Golden equity glow radiating out from inside the opened vault
    drawLayeredHalo(ctx, vx, vy - 2, 34 * slide, 26 * slide, 250, 204, 21, 0.35 * slide, 3);
    // Sliding heavy black-gold vault door leaf
    outlinedRect(ctx, vx - 30 + doorOffset, vy - 22, 34, 40, '#292524', '#ca8a04', '#fde047');
    if (slide > 0.35) {
      const blink = Math.floor(time * 4) % 2 === 0;
      outlinedRect(ctx, vx - 56, vy - 46, 112, 18, 'rgba(69,10,10,0.92)', '#f87171', '#fecaca');
      rect(ctx, vx - 49, vy - 40, 5, 5, blink ? '#ef4444' : '#7f1d1d');
      drawPixelTextOutlined(ctx, 'LIVE · 51% 股权同步直播', vx + 4, vy - 37, '#fef08a', 8, 'center', OUTLINE);
    }
  } else if (bookId === 'moshi') {
    // 3 Heavy steel hydraulic bolts slamming locked + emerald solar power barrier pulse!
    const bx = 424;
    const by = 186;
    const slide = clamp(p, 0, 1);
    outlinedRect(ctx, bx - 44, by - 36, 88, 66, '#1e293b', '#34d399', '#94a3b8');
    for (let i = 0; i < 3; i++) {
      const boltY = by - 26 + i * 20;
      const boltShift = Math.round(slide * 26);
      rect(ctx, bx - 38, boltY, 76, 10, '#0f172a');
      outlinedRect(ctx, bx - 36 + boltShift, boltY + 1, 46, 8, slide > 0.9 ? '#10b981' : '#64748b', OUTLINE, '#d1fae5');
    }
    // Weld-arc sparks while slamming shut
    if (slide > 0.1 && slide < 0.95) {
      for (let i = 0; i < 8; i++) {
        const sx = bx + 18 + Math.round(Math.sin(time * 24 + i * 1.9) * 14);
        const sy = by - 14 + Math.round(Math.cos(time * 28 + i * 2.3) * 22);
        rect(ctx, sx, sy, 2, 2, i % 2 === 0 ? '#fef08a' : '#34d399');
      }
    }
    if (slide > 0.5) {
      drawLayeredHalo(ctx, bx, by - 4, 58, 36, 16, 185, 129, 0.24 * slide, 3);
      outlinedRect(ctx, bx - 64, by - 56, 128, 18, 'rgba(6,78,59,0.92)', '#34d399', '#a7f3d0');
      drawPixelTextOutlined(ctx, '✦ 三栓焊封 · 太阳能稳态 75%', bx, by - 47, '#d1fae5', 8, 'center', OUTLINE);
    }
  }
  } finally {
    ctx.restore();
  }
}

/**
 * Build a stage-matched Pixelcore 2D theatrical diorama lighting preset for all 17 stages
 * across 《重启高三》(`gaokao`), 《真假千金》(`zhenjiaqianjin`), and 《末世重生》(`moshi`).
 * Applied strictly BEFORE Layer 5 actor overlays/labels so speech bubbles & nameplates stay 100% crisp.
 */
function getStoryStagePixelcorePreset(state: StoryStageRenderState): PixelcoreLightingPreset {
  const { stage, bookId, projectorRevealed, activeFx } = state;
  const revealed = Boolean(projectorRevealed || activeFx === 'projector_reveal');

  switch (stage) {
    case 'bedroom_night': {
      const isGaokaoPact = !bookId || bookId === 'gaokao';
      return {
        ambientRgb: '12, 10, 30',
        ambientAlpha: 0.10,
        edgeVignetteAlpha: 0.14,
        crevices: [
          { y: 198, thickness: 3, alpha: 0.36 },
          { y: 148, thickness: 2, alpha: 0.22 },
        ],
        shafts: [
          {
            x: 122,
            y: 34,
            width: 96,
            slantX: -48,
            height: 234,
            rgb: '156, 206, 255',
            alpha: 0.10,
            floorLanding: true,
            motes: 7,
            seed: 10.1,
          },
        ],
        pools: [
          { x: 361, y: 108, radius: 68, rgb: '255, 198, 92', intensity: 0.24, aspect: 0.82, flicker: 0.04, seed: 10.2 },
          { x: 315, y: 119, radius: 42, rgb: '72, 204, 255', intensity: 0.16, aspect: 0.72, seed: 10.3 },
          ...(isGaokaoPact
            ? [
                {
                  x: 476,
                  y: 146,
                  radius: 62,
                  rgb: '192, 112, 255',
                  intensity: 0.26,
                  aspect: 1.1,
                  flicker: 0.12,
                  seed: 10.4,
                },
              ]
            : []),
        ],
        speculars: [
          { x: 144, y: 248, width: 78, height: 16, rgb: '164, 212, 255', alpha: 0.11, seed: 10.5 },
          { x: 356, y: 234, width: 58, height: 14, rgb: '255, 206, 112', alpha: 0.10, seed: 10.6 },
          ...(isGaokaoPact
            ? [{ x: 454, y: 258, width: 64, height: 14, rgb: '192, 112, 255', alpha: 0.12, seed: 10.7 }]
            : []),
        ],
        framing: 'timber_eaves',
      };
    }

    case 'school_gate':
      return {
        ambientAlpha: 0.0,
        edgeVignetteAlpha: 0.14,
        edgeVignetteRgb: '20, 14, 24',
        crevices: [
          { y: 198, thickness: 3, alpha: 0.28 },
          { y: 201, x0: 122, x1: 178, thickness: 2, alpha: 0.22 },
          { y: 201, x0: 462, x1: 518, thickness: 2, alpha: 0.22 },
        ],
        shafts: [
          {
            x: 166,
            y: 0,
            width: 78,
            slantX: 84,
            height: 298,
            rgb: '255, 234, 174',
            alpha: 0.085,
            floorLanding: true,
            motes: 7,
            seed: 11.1,
          },
          {
            x: 410,
            y: 0,
            width: 68,
            slantX: 74,
            height: 288,
            rgb: '255, 224, 156',
            alpha: 0.075,
            floorLanding: true,
            motes: 5,
            seed: 11.2,
          },
        ],
        pools: [{ x: 320, y: 74, radius: 74, rgb: '255, 228, 142', intensity: 0.12, aspect: 0.42, seed: 11.3 }],
        speculars: [
          { x: 320, y: 264, width: 118, height: 16, rgb: '255, 236, 182', alpha: 0.10, seed: 11.4 },
        ],
        framing: 'maple_twigs',
      };

    case 'exam_hall':
      return {
        ambientAlpha: 0.0,
        edgeVignetteAlpha: 0.14,
        edgeVignetteRgb: '24, 20, 26',
        crevices: [
          { y: 198, thickness: 3, alpha: 0.26 },
          { y: 145, thickness: 2, alpha: 0.15 },
        ],
        shafts: [
          {
            x: 20,
            y: 34,
            width: 96,
            slantX: 146,
            height: 274,
            rgb: '255, 240, 182',
            alpha: 0.105,
            floorLanding: true,
            motes: 8,
            seed: 12.1,
          },
        ],
        pools: [{ x: 186, y: 244, radius: 84, rgb: '255, 242, 196', intensity: 0.11, aspect: 0.34, seed: 12.2 }],
        speculars: [
          { x: 224, y: 274, width: 96, height: 16, rgb: '255, 246, 208', alpha: 0.11, seed: 12.3 },
          { x: 382, y: 254, width: 76, height: 14, rgb: '214, 236, 255', alpha: 0.08, seed: 12.4 },
        ],
        framing: 'none',
      };

    case 'computer_midnight': {
      const screenRgb =
        bookId === 'zhenjiaqianjin'
          ? '184, 132, 255'
          : bookId === 'moshi'
            ? '255, 118, 118'
            : '72, 206, 255';
      return {
        ambientRgb: '8, 12, 30',
        ambientAlpha: 0.12,
        edgeVignetteAlpha: 0.14,
        crevices: [
          { y: 198, thickness: 3, alpha: 0.38 },
          { y: 148, thickness: 2, alpha: 0.22 },
        ],
        shafts: [
          {
            x: 34,
            y: 32,
            width: 92,
            slantX: 74,
            height: 250,
            rgb: '148, 198, 255',
            alpha: 0.09,
            floorLanding: true,
            motes: 6,
            seed: 13.1,
          },
        ],
        pools: [
          { x: 320, y: 94, radius: 112, rgb: screenRgb, intensity: 0.24, aspect: 0.65, flicker: 0.04, seed: 13.2 },
          { x: 320, y: 236, radius: 108, rgb: screenRgb, intensity: 0.16, aspect: 0.32, flicker: 0.04, seed: 13.3 },
        ],
        speculars: [
          { x: 320, y: 256, width: 104, height: 18, rgb: screenRgb, alpha: 0.13, seed: 13.4 },
          { x: 112, y: 268, width: 72, height: 14, rgb: '148, 198, 255', alpha: 0.10, seed: 13.5 },
        ],
        framing: 'none',
      };
    }

    case 'rainy_street':
      return {
        ambientRgb: '8, 12, 28',
        ambientAlpha: 0.12,
        edgeVignetteAlpha: 0.14,
        crevices: [
          { y: 198, thickness: 3, alpha: 0.36 },
          { y: 236, thickness: 2, alpha: 0.30 },
        ],
        shafts: [
          {
            x: 92,
            y: 56,
            width: 34,
            slantX: 12,
            height: 196,
            rgb: '255, 204, 104',
            alpha: 0.10,
            floorLanding: true,
            motes: 5,
            seed: 14.1,
          },
          {
            x: 316,
            y: 56,
            width: 34,
            slantX: 10,
            height: 196,
            rgb: '255, 204, 104',
            alpha: 0.10,
            floorLanding: true,
            motes: 5,
            seed: 14.2,
          },
        ],
        pools: [
          { x: 108, y: 56, radius: 44, rgb: '255, 212, 114', intensity: 0.24, aspect: 0.85, flicker: 0.05, seed: 14.3 },
          { x: 332, y: 56, radius: 44, rgb: '255, 212, 114', intensity: 0.24, aspect: 0.85, flicker: 0.05, seed: 14.4 },
          { x: 524, y: 152, radius: 74, rgb: '255, 198, 92', intensity: 0.24, aspect: 0.78, flicker: 0.04, seed: 14.5 },
          { x: 520, y: 264, radius: 82, rgb: '255, 196, 94', intensity: 0.18, aspect: 0.34, seed: 14.6 },
        ],
        speculars: [
          { x: 112, y: 266, width: 64, height: 18, rgb: '255, 212, 116', alpha: 0.16, seed: 14.7 },
          { x: 334, y: 274, width: 64, height: 18, rgb: '255, 212, 116', alpha: 0.16, seed: 14.8 },
          { x: 518, y: 292, width: 78, height: 20, rgb: '255, 204, 110', alpha: 0.16, seed: 14.9 },
        ],
        framing: 'none',
      };

    case 'backstage_mirror':
      return {
        ambientRgb: '28, 10, 26',
        ambientAlpha: 0.08,
        edgeVignetteAlpha: 0.14,
        crevices: [
          { y: 198, thickness: 3, alpha: 0.36 },
          { y: 146, thickness: 2, alpha: 0.20 },
        ],
        shafts: [
          {
            x: 248,
            y: 0,
            width: 144,
            slantX: 8,
            height: 286,
            rgb: '255, 224, 158',
            alpha: 0.085,
            floorLanding: true,
            motes: 6,
            seed: 15.1,
          },
        ],
        pools: [
          { x: 224, y: 90, radius: 66, rgb: '255, 226, 138', intensity: 0.22, aspect: 0.8, flicker: 0.03, seed: 15.2 },
          { x: 416, y: 90, radius: 66, rgb: '255, 226, 138', intensity: 0.22, aspect: 0.8, flicker: 0.03, seed: 15.3 },
          { x: 320, y: 174, radius: 88, rgb: '255, 232, 168', intensity: 0.14, aspect: 0.34, seed: 15.4 },
        ],
        speculars: [
          { x: 320, y: 252, width: 106, height: 16, rgb: '255, 224, 152', alpha: 0.12, seed: 15.5 },
          { x: 188, y: 274, width: 64, height: 12, rgb: '216, 164, 255', alpha: 0.09, seed: 15.6 },
        ],
        framing: 'gothic_iron',
      };

    case 'banquet_hall':
      return {
        ambientRgb: '32, 8, 18',
        ambientAlpha: 0.08,
        edgeVignetteAlpha: 0.14,
        crevices: [{ y: 198, thickness: 3, alpha: 0.34 }],
        shafts: [
          {
            x: 68,
            y: 26,
            width: 52,
            slantX: 112,
            height: 264,
            rgb: '255, 226, 148',
            alpha: 0.09,
            floorLanding: true,
            motes: 6,
            seed: 16.1,
          },
          {
            x: 520,
            y: 26,
            width: 52,
            slantX: -112,
            height: 264,
            rgb: '255, 226, 148',
            alpha: 0.09,
            floorLanding: true,
            motes: 6,
            seed: 16.2,
          },
        ],
        pools: [
          { x: 88, y: 36, radius: 64, rgb: '255, 228, 138', intensity: 0.22, aspect: 0.72, seed: 16.3 },
          { x: 552, y: 36, radius: 64, rgb: '255, 228, 138', intensity: 0.22, aspect: 0.72, seed: 16.4 },
          {
            x: 320,
            y: 90,
            radius: 116,
            rgb: revealed ? '86, 208, 255' : '255, 198, 108',
            intensity: revealed ? 0.24 : 0.16,
            aspect: 0.56,
            seed: 16.5,
          },
        ],
        speculars: [
          { x: 320, y: 248, width: 124, height: 18, rgb: revealed ? '112, 216, 255' : '255, 224, 142', alpha: 0.13, seed: 16.6 },
          { x: 164, y: 274, width: 76, height: 14, rgb: '255, 220, 148', alpha: 0.10, seed: 16.7 },
          { x: 476, y: 274, width: 76, height: 14, rgb: '255, 220, 148', alpha: 0.10, seed: 16.8 },
        ],
        framing: 'none',
      };

    case 'airport_dawn':
      return {
        ambientAlpha: 0.0,
        edgeVignetteAlpha: 0.14,
        edgeVignetteRgb: '24, 14, 34',
        crevices: [{ y: 198, thickness: 3, alpha: 0.26 }],
        shafts: [
          {
            x: 368,
            y: 14,
            width: 116,
            slantX: -130,
            height: 294,
            rgb: '255, 212, 156',
            alpha: 0.10,
            floorLanding: true,
            motes: 8,
            seed: 17.1,
          },
        ],
        pools: [
          { x: 456, y: 168, radius: 88, rgb: '255, 228, 156', intensity: 0.20, aspect: 0.7, seed: 17.2 },
          { x: 420, y: 248, radius: 104, rgb: '255, 192, 128', intensity: 0.14, aspect: 0.32, seed: 17.3 },
        ],
        speculars: [{ x: 432, y: 258, width: 112, height: 18, rgb: '255, 216, 156', alpha: 0.14, seed: 17.4 }],
        framing: 'none',
      };

    case 'mansion_living':
      return {
        ambientRgb: '28, 16, 18',
        ambientAlpha: 0.05,
        edgeVignetteAlpha: 0.14,
        crevices: [
          { y: 198, thickness: 3, alpha: 0.32 },
          { y: 145, x0: 174, x1: 464, thickness: 2, alpha: 0.18 },
        ],
        shafts: [
          {
            x: 274,
            y: 42,
            width: 92,
            slantX: 0,
            height: 244,
            rgb: '255, 234, 166',
            alpha: 0.085,
            floorLanding: true,
            motes: 6,
            seed: 18.1,
          },
        ],
        pools: [
          { x: 320, y: 44, radius: 82, rgb: '255, 232, 148', intensity: 0.22, aspect: 0.62, seed: 18.2 },
          { x: 535, y: 168, radius: 82, rgb: '255, 156, 72', intensity: 0.28, aspect: 0.72, flicker: 0.10, seed: 18.3 },
          { x: 528, y: 228, radius: 78, rgb: '255, 174, 88', intensity: 0.18, aspect: 0.34, flicker: 0.09, seed: 18.4 },
        ],
        speculars: [
          { x: 520, y: 244, width: 82, height: 16, rgb: '255, 188, 108', alpha: 0.14, seed: 18.5 },
          { x: 320, y: 278, width: 96, height: 16, rgb: '255, 234, 168', alpha: 0.11, seed: 18.6 },
          { x: 96, y: 256, width: 74, height: 14, rgb: '164, 206, 255', alpha: 0.09, seed: 18.7 },
        ],
        framing: 'none',
      };

    case 'attic_guestroom':
      return {
        ambientRgb: '10, 14, 30',
        ambientAlpha: 0.13,
        edgeVignetteAlpha: 0.14,
        crevices: [{ y: 198, thickness: 3, alpha: 0.40 }],
        shafts: [
          {
            x: 248,
            y: 24,
            width: 102,
            slantX: -32,
            height: 274,
            rgb: '154, 204, 255',
            alpha: 0.11,
            floorLanding: true,
            motes: 9,
            seed: 19.1,
          },
        ],
        pools: [
          { x: 448, y: 118, radius: 64, rgb: '255, 198, 92', intensity: 0.26, aspect: 0.78, flicker: 0.14, seed: 19.2 },
          { x: 502, y: 128, radius: 42, rgb: '86, 206, 255', intensity: 0.20, aspect: 0.65, flicker: 0.05, seed: 19.3 },
        ],
        speculars: [
          { x: 266, y: 266, width: 88, height: 16, rgb: '176, 218, 255', alpha: 0.12, seed: 19.4 },
          { x: 456, y: 244, width: 66, height: 14, rgb: '255, 204, 112', alpha: 0.11, seed: 19.5 },
        ],
        framing: 'timber_eaves',
      };

    case 'boardroom_glass':
      return {
        ambientRgb: '12, 14, 34',
        ambientAlpha: 0.08,
        edgeVignetteAlpha: 0.14,
        crevices: [{ y: 198, thickness: 3, alpha: 0.34 }],
        shafts: [
          {
            x: 24,
            y: 12,
            width: 72,
            slantX: 82,
            height: 276,
            rgb: '255, 188, 138',
            alpha: 0.08,
            floorLanding: true,
            motes: 5,
            seed: 20.1,
          },
          {
            x: 544,
            y: 12,
            width: 72,
            slantX: -82,
            height: 276,
            rgb: '172, 204, 255',
            alpha: 0.08,
            floorLanding: true,
            motes: 5,
            seed: 20.2,
          },
        ],
        pools: [
          {
            x: 320,
            y: 82,
            radius: 124,
            rgb: revealed ? '72, 198, 255' : '168, 196, 255',
            intensity: revealed ? 0.25 : 0.15,
            aspect: 0.54,
            seed: 20.3,
          },
          { x: 320, y: 196, radius: 112, rgb: '255, 218, 138', intensity: 0.12, aspect: 0.30, seed: 20.4 },
        ],
        speculars: [
          { x: 320, y: 246, width: 132, height: 18, rgb: '125, 211, 252', alpha: 0.13, seed: 20.5 },
          { x: 146, y: 268, width: 84, height: 16, rgb: '255, 196, 146', alpha: 0.11, seed: 20.6 },
        ],
        framing: 'none',
      };

    case 'crystal_ballroom':
      return {
        ambientRgb: '20, 10, 38',
        ambientAlpha: 0.08,
        edgeVignetteAlpha: 0.14,
        crevices: [{ y: 198, thickness: 3, alpha: 0.34 }],
        shafts: [
          {
            x: 84,
            y: 26,
            width: 56,
            slantX: 118,
            height: 272,
            rgb: '255, 232, 162',
            alpha: 0.095,
            floorLanding: true,
            motes: 8,
            seed: 21.1,
          },
          {
            x: 500,
            y: 26,
            width: 56,
            slantX: -118,
            height: 272,
            rgb: '224, 186, 255',
            alpha: 0.095,
            floorLanding: true,
            motes: 8,
            seed: 21.2,
          },
        ],
        pools: [
          { x: 92, y: 36, radius: 74, rgb: '255, 236, 156', intensity: 0.24, aspect: 0.68, seed: 21.3 },
          { x: 548, y: 36, radius: 74, rgb: '255, 236, 156', intensity: 0.24, aspect: 0.68, seed: 21.4 },
          {
            x: 320,
            y: 82,
            radius: 120,
            rgb: revealed ? '212, 148, 255' : '255, 224, 142',
            intensity: revealed ? 0.24 : 0.16,
            aspect: 0.56,
            seed: 21.5,
          },
          { x: 320, y: 214, radius: 124, rgb: '255, 232, 148', intensity: 0.15, aspect: 0.28, seed: 21.6 },
        ],
        speculars: [
          { x: 320, y: 256, width: 138, height: 20, rgb: '255, 234, 158', alpha: 0.15, seed: 21.7 },
          { x: 206, y: 288, width: 88, height: 16, rgb: '216, 168, 255', alpha: 0.13, seed: 21.8 },
          { x: 434, y: 288, width: 88, height: 16, rgb: '216, 168, 255', alpha: 0.13, seed: 21.9 },
        ],
        framing: 'none',
      };

    case 'supermarket_rush':
      return {
        ambientAlpha: 0.02,
        edgeVignetteAlpha: 0.14,
        edgeVignetteRgb: '12, 18, 28',
        crevices: [{ y: 198, thickness: 3, alpha: 0.28 }],
        shafts: [
          {
            x: 162,
            y: 14,
            width: 68,
            slantX: 0,
            height: 266,
            rgb: '214, 240, 255',
            alpha: 0.08,
            floorLanding: true,
            motes: 4,
            seed: 22.1,
          },
          {
            x: 410,
            y: 14,
            width: 68,
            slantX: 0,
            height: 266,
            rgb: '214, 240, 255',
            alpha: 0.08,
            floorLanding: true,
            motes: 4,
            seed: 22.2,
          },
        ],
        pools: [
          { x: 320, y: 34, radius: 74, rgb: '255, 82, 82', intensity: 0.24, aspect: 0.45, flicker: 0.10, seed: 22.3 },
          { x: 110, y: 36, radius: 56, rgb: '74, 222, 128', intensity: 0.16, aspect: 0.42, seed: 22.4 },
          { x: 530, y: 36, radius: 56, rgb: '56, 189, 248', intensity: 0.16, aspect: 0.42, seed: 22.5 },
        ],
        speculars: [
          { x: 196, y: 264, width: 88, height: 14, rgb: '224, 242, 254', alpha: 0.12, seed: 22.6 },
          { x: 444, y: 264, width: 88, height: 14, rgb: '224, 242, 254', alpha: 0.12, seed: 22.7 },
          { x: 320, y: 242, width: 72, height: 12, rgb: '255, 112, 112', alpha: 0.09, seed: 22.8 },
        ],
        framing: 'none',
      };

    case 'homestead_yard':
      return {
        ambientRgb: '12, 16, 30',
        ambientAlpha: 0.11,
        edgeVignetteAlpha: 0.14,
        crevices: [
          { y: 198, thickness: 3, alpha: 0.36 },
          { y: 204, x0: 360, x1: 640, thickness: 2, alpha: 0.20 },
        ],
        shafts: [
          {
            x: 340,
            y: 0,
            width: 84,
            slantX: -66,
            height: 292,
            rgb: '176, 208, 244',
            alpha: 0.08,
            floorLanding: true,
            motes: 6,
            seed: 23.1,
          },
        ],
        pools: [
          { x: 194, y: 146, radius: 74, rgb: '255, 198, 92', intensity: 0.24, aspect: 0.72, flicker: 0.05, seed: 23.2 },
          { x: 112, y: 128, radius: 66, rgb: '255, 194, 88', intensity: 0.18, aspect: 0.78, flicker: 0.04, seed: 23.3 },
          { x: 504, y: 166, radius: 58, rgb: '255, 152, 68', intensity: 0.26, aspect: 0.72, flicker: 0.20, seed: 23.4 },
        ],
        speculars: [
          { x: 196, y: 234, width: 82, height: 14, rgb: '255, 206, 118', alpha: 0.12, seed: 23.5 },
          { x: 496, y: 242, width: 68, height: 14, rgb: '255, 168, 88', alpha: 0.11, seed: 23.6 },
        ],
        framing: 'timber_eaves',
      };

    case 'fortress_rooftop':
      return {
        ambientRgb: '10, 18, 34',
        ambientAlpha: 0.09,
        edgeVignetteAlpha: 0.14,
        crevices: [{ y: 198, thickness: 3, alpha: 0.34 }],
        shafts: [
          {
            x: 112,
            y: 0,
            width: 72,
            slantX: 62,
            height: 288,
            rgb: '92, 224, 255',
            alpha: 0.085,
            floorLanding: true,
            motes: 7,
            seed: 24.1,
          },
          {
            x: 248,
            y: 0,
            width: 64,
            slantX: 48,
            height: 278,
            rgb: '88, 232, 178',
            alpha: 0.08,
            floorLanding: true,
            motes: 6,
            seed: 24.2,
          },
        ],
        pools: [
          { x: 466, y: 148, radius: 118, rgb: '112, 236, 156', intensity: 0.22, aspect: 0.56, flicker: 0.03, seed: 24.3 },
          { x: 268, y: 182, radius: 36, rgb: '52, 211, 153', intensity: 0.18, aspect: 0.78, seed: 24.4 },
        ],
        speculars: [
          { x: 184, y: 248, width: 92, height: 16, rgb: '112, 224, 255', alpha: 0.12, seed: 24.5 },
          { x: 466, y: 234, width: 108, height: 16, rgb: '112, 236, 156', alpha: 0.12, seed: 24.6 },
        ],
        framing: 'none',
      };

    case 'winter_watch':
      return {
        ambientRgb: '12, 12, 28',
        ambientAlpha: 0.11,
        edgeVignetteAlpha: 0.14,
        crevices: [{ y: 198, thickness: 3, alpha: 0.38 }],
        shafts: [
          {
            x: 120,
            y: 32,
            width: 120,
            slantX: -54,
            height: 256,
            rgb: '132, 174, 255',
            alpha: 0.085,
            floorLanding: true,
            motes: 6,
            seed: 25.1,
          },
        ],
        pools: [
          { x: 535, y: 148, radius: 112, rgb: '255, 146, 58', intensity: 0.30, aspect: 0.72, flicker: 0.12, seed: 25.2 },
          { x: 502, y: 242, radius: 98, rgb: '255, 172, 78', intensity: 0.20, aspect: 0.36, flicker: 0.10, seed: 25.3 },
          { x: 376, y: 212, radius: 58, rgb: '255, 188, 96', intensity: 0.15, aspect: 0.52, flicker: 0.05, seed: 25.4 },
          { x: 24, y: 96, radius: 42, rgb: '244, 63, 94', intensity: 0.20, aspect: 0.9, flicker: 0.14, seed: 25.5 },
        ],
        speculars: [
          { x: 496, y: 256, width: 92, height: 18, rgb: '255, 178, 92', alpha: 0.14, seed: 25.6 },
          { x: 196, y: 248, width: 96, height: 16, rgb: '132, 174, 255', alpha: 0.10, seed: 25.7 },
        ],
        framing: 'timber_eaves',
      };

    case 'spring_dawn':
    default:
      return {
        ambientAlpha: 0.0,
        edgeVignetteAlpha: 0.14,
        edgeVignetteRgb: '20, 22, 32',
        crevices: [
          { y: 198, thickness: 3, alpha: 0.26 },
          { y: 201, x0: 492, x1: 640, thickness: 2, alpha: 0.18 },
        ],
        shafts: [
          {
            x: 332,
            y: 0,
            width: 112,
            slantX: -120,
            height: 306,
            rgb: '255, 234, 168',
            alpha: 0.10,
            floorLanding: true,
            motes: 9,
            seed: 26.1,
          },
        ],
        pools: [
          { x: 378, y: 148, radius: 92, rgb: '255, 236, 158', intensity: 0.18, aspect: 0.72, seed: 26.2 },
          { x: 280, y: 268, radius: 108, rgb: '255, 240, 176', intensity: 0.12, aspect: 0.34, seed: 26.3 },
        ],
        speculars: [
          { x: 332, y: 262, width: 124, height: 16, rgb: '255, 240, 178', alpha: 0.11, seed: 26.4 },
        ],
        framing: 'foliage_boughs',
      };
  }
}

// ============================================================================
// Bounded LRU Offscreen Stage Backdrop Cache (1280×720 HiDPI, Max 6 Stages)
// Eliminates redundant per-frame architectural wall/floor/furniture redraws
// while keeping rain, storm, fire, sparks, petals, actors & lighting at 60 FPS.
// ============================================================================

const STAGE_BACKDROP_CACHE_MAX = 6;

interface StageBackdropCacheEntry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  contentKey: string;
  bakedTick: number;
  lastUsedSeq: number;
}

const stageBackdropCache = new Map<StoryStageTheme, StageBackdropCacheEntry>();
let stageBackdropLruSeq = 0;

/** Release cached offscreen stage backdrop canvases to reclaim VRAM on unmount. */
export function disposeStoryTheaterRendererCaches(): void {
  for (const entry of stageBackdropCache.values()) {
    entry.canvas.width = 0;
    entry.canvas.height = 0;
  }
  stageBackdropCache.clear();
  stageBackdropLruSeq = 0;
  disposeStoryActorSpriteCache();
}

/**
 * Per-stage backdrop re-bake cadence:
 *  - 0 = pure static architectural base baked ONCE per contentKey (60 FPS live overlay handles motion)
 *  - >0 = quantized ambient Hz for slow background shimmer/clouds/clocks (4×–7.5× fewer redraws)
 */
function getStageBackdropBakeHz(stage: StoryStageTheme): number {
  switch (stage) {
    case 'bedroom_night':
    case 'rainy_street':
    case 'mansion_living':
    case 'winter_watch':
    case 'spring_dawn':
      return 0;
    case 'school_gate':
    case 'exam_hall':
    case 'homestead_yard':
      return 10;
    case 'attic_guestroom':
    case 'fortress_rooftop':
      return 12;
    case 'airport_dawn':
      return 15;
    case 'computer_midnight':
    case 'backstage_mirror':
    case 'banquet_hall':
    case 'boardroom_glass':
    case 'crystal_ballroom':
    case 'supermarket_rush':
    default:
      return 8;
  }
}

function acquireStageBackdropEntry(stage: StoryStageTheme): StageBackdropCacheEntry | null {
  if (typeof document === 'undefined') return null;
  const existing = stageBackdropCache.get(stage);
  if (existing) {
    existing.lastUsedSeq = ++stageBackdropLruSeq;
    return existing;
  }
  if (stageBackdropCache.size >= STAGE_BACKDROP_CACHE_MAX) {
    let oldestKey: StoryStageTheme | null = null;
    let oldestSeq = Infinity;
    for (const [k, v] of stageBackdropCache.entries()) {
      if (v.lastUsedSeq < oldestSeq) {
        oldestSeq = v.lastUsedSeq;
        oldestKey = k;
      }
    }
    if (oldestKey !== null) {
      const evicted = stageBackdropCache.get(oldestKey);
      if (evicted) {
        evicted.canvas.width = 0;
        evicted.canvas.height = 0;
      }
      stageBackdropCache.delete(oldestKey);
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = STAGE_W * 2;
  canvas.height = STAGE_H * 2;
  const bctx = canvas.getContext('2d');
  if (!bctx) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  bctx.imageSmoothingEnabled = false;
  const entry: StageBackdropCacheEntry = {
    canvas,
    ctx: bctx,
    contentKey: '',
    bakedTick: Number.NaN,
    lastUsedSeq: ++stageBackdropLruSeq,
  };
  stageBackdropCache.set(stage, entry);
  return entry;
}

function drawStoryStageBase(
  ctx: CanvasRenderingContext2D,
  state: StoryStageRenderState,
  bakeTime: number
): void {
  switch (state.stage) {
    case 'bedroom_night':
      drawBedroomNightStageBase(ctx, state.bookId, state.screenDisplayText);
      break;
    case 'school_gate':
      drawSchoolGateStageBase(ctx, bakeTime);
      break;
    case 'exam_hall':
      drawExamHallStage(ctx, bakeTime);
      break;
    case 'computer_midnight':
      drawComputerMidnightStage(ctx, bakeTime, state.screenDisplayText, state.bookId);
      break;
    case 'rainy_street':
      drawRainyStreetStageBase(ctx, state.bookId);
      break;
    case 'backstage_mirror':
      drawBackstageMirrorStage(ctx, bakeTime);
      break;
    case 'banquet_hall':
      drawBanquetHallStage(
        ctx,
        bakeTime,
        state.screenDisplayText,
        state.projectorRevealed,
        state.activeFx
      );
      break;
    case 'airport_dawn':
      drawAirportDawnStage(ctx, bakeTime);
      break;
    case 'mansion_living':
      drawMansionLivingStageBase(ctx);
      break;
    case 'attic_guestroom':
      drawAtticGuestroomStage(ctx, bakeTime);
      break;
    case 'boardroom_glass':
      drawBoardroomGlassStage(
        ctx,
        bakeTime,
        state.screenDisplayText,
        state.projectorRevealed,
        state.activeFx
      );
      break;
    case 'crystal_ballroom':
      drawCrystalBallroomStage(
        ctx,
        bakeTime,
        state.screenDisplayText,
        state.projectorRevealed,
        state.activeFx
      );
      break;
    case 'supermarket_rush':
      drawSupermarketRushStage(ctx, bakeTime);
      break;
    case 'homestead_yard':
      drawHomesteadYardStageBase(ctx, bakeTime);
      break;
    case 'fortress_rooftop':
      drawFortressRooftopStageBase(ctx, bakeTime);
      break;
    case 'winter_watch':
      drawWinterWatchStageBase(ctx);
      break;
    case 'spring_dawn':
      drawSpringDawnStageBase(ctx);
      break;
  }
}

function drawStoryStageLiveOverlay(
  ctx: CanvasRenderingContext2D,
  state: StoryStageRenderState
): void {
  switch (state.stage) {
    case 'bedroom_night':
      drawBedroomNightStageLive(ctx, state.time, state.bookId);
      break;
    case 'school_gate':
      drawSchoolGateStageLive(ctx, state.time);
      break;
    case 'rainy_street':
      drawRainyStreetStageLive(ctx, state.time);
      break;
    case 'mansion_living':
      drawMansionLivingStageLive(ctx, state.time);
      break;
    case 'homestead_yard':
      drawHomesteadYardStageLive(ctx, state.time);
      break;
    case 'fortress_rooftop':
      drawFortressRooftopStageLive(ctx, state.time);
      break;
    case 'winter_watch':
      drawWinterWatchStageLive(ctx, state.time);
      break;
    case 'spring_dawn':
      drawSpringDawnStageLive(ctx, state.time);
      break;
    default:
      break;
  }
}

/**
 * Renders live dynamic story LED / monitor / countdown screens on top of HD stage plates
 * so plot reveals (`screenDisplayText`, `projectorRevealed`, `projector_reveal`) stay 100% crisp!
 */
function drawStoryHdLiveScreenOverlay(
  ctx: CanvasRenderingContext2D,
  state: StoryStageRenderState
): void {
  const { stage, time, bookId, screenDisplayText, projectorRevealed, activeFx } = state;
  const revealed = Boolean(projectorRevealed || activeFx === 'projector_reveal');

  switch (stage) {
    case 'bedroom_night':
      if (bookId && bookId !== 'gaokao' && screenDisplayText) {
        outlinedRect(ctx, 256, 36, 152, 34, '#180c1c', '#f59e0b', '#3b1c2e');
        drawLayeredHalo(ctx, 332, 53, 66, 20, 239, 68, 68, 0.2, 3);
        drawPixelTextOutlined(ctx, screenDisplayText, 332, 53, '#fef08a', 9, 'center', '#450a0a');
      }
      break;

    case 'computer_midnight': {
      // Aligned cleanly onto the central HD wide workstation display (x=289..351, y=166..208) + crisp floating terminal readout directly over the central screen!
      const isZhenjia = bookId === 'zhenjiaqianjin';
      const isMoshi = bookId === 'moshi';
      const headerBarCol = isZhenjia ? '#581c87' : isMoshi ? '#991b1b' : '#0284c7';
      const headerTitle = isZhenjia
        ? 'Z CAPITAL · 离岸审计终端'
        : isMoshi
          ? '末日监测 · 72小时警报'
          : '高考成绩查询终端';
      // Illuminated monitor glass glow inside the HD monitor bay (clear of desk lamp at x>=366)
      drawLayeredHalo(ctx, 307, 186, 56, 32, isMoshi ? 239 : 56, isMoshi ? 68 : 189, isMoshi ? 68 : 248, 0.24, 3);
      outlinedRect(ctx, 250, 162, 114, 48, isZhenjia ? '#140c29' : '#082f49', '#38bdf8', '#7dd3fc');
      rect(ctx, 252, 164, 110, 12, headerBarCol);
      drawPixelTextOutlined(ctx, headerTitle, 307, 170, '#f0f9ff', 7, 'center', '#082f49');
      const textToShow = screenDisplayText || '总分：1 分';
      const pulse = 0.8 + 0.2 * Math.sin(time * 5);
      ctx.fillStyle = `rgba(251,191,36,${(0.18 * pulse).toFixed(2)})`;
      ctx.fillRect(256, 179, 102, 26);
      const lines = textToShow.split('\n');
      if (lines.length === 1) {
        drawPixelTextOutlined(ctx, lines[0], 307, 192, '#fef08a', lines[0].length > 12 ? 8 : 10, 'center', '#0c4a6e');
      } else {
        drawPixelTextOutlined(ctx, lines[0], 307, 186, '#bae6fd', 7, 'center', '#0c4a6e');
        drawPixelTextOutlined(ctx, lines[1], 307, 198, '#fef08a', 9, 'center', '#0c4a6e');
      }
      if (Math.floor(time * 2) % 2 === 0) {
        rect(ctx, 358, 204, 3, 3, '#22c55e');
      }
      break;
    }

    case 'banquet_hall':
      if (revealed || screenDisplayText) {
        outlinedRect(ctx, 236, 102, 168, 78, '#1e1b4b', '#fbbf24', '#4338ca');
        drawLayeredHalo(ctx, 320, 141, 112, 54, 56, 189, 248, 0.26, 3);
        rect(ctx, 240, 106, 160, 70, '#0c1a38');
        rect(ctx, 240, 106, 160, 16, '#b91c1c');
        drawPixelTextOutlined(ctx, '★ 现场大屏同步直播 ★', 320, 114, '#fef08a', 8, 'center', '#450a0a');
        const display = screenDisplayText || '真相大白 · 723分状元实锤！';
        const lines = display.split('\n');
        if (lines.length === 1) {
          drawPixelTextOutlined(ctx, lines[0], 320, 148, '#fef08a', display.length > 14 ? 9 : 11, 'center', '#082f49');
        } else {
          drawPixelTextOutlined(ctx, lines[0], 320, 138, '#7dd3fc', 9, 'center', '#082f49');
          drawPixelTextOutlined(ctx, lines[1], 320, 155, '#fef08a', 10, 'center', '#082f49');
        }
      }
      break;

    case 'boardroom_glass':
      // Fitted 1:1 inside the real HD wall-mounted dark glass presentation monitor on the walnut pillar (x=193, y=135, w=96, h=58)
      if (revealed || screenDisplayText) {
        drawLayeredHalo(ctx, 241, 164, 68, 42, 56, 189, 248, 0.28, 3);
        rect(ctx, 194, 136, 94, 56, '#071a33');
        rect(ctx, 194, 136, 94, 12, '#991b1b');
        drawPixelTextOutlined(ctx, '昭盛股权实况', 241, 142, '#fef08a', 7, 'center', '#450a0a');
        const barPulse = 0.85 + 0.15 * Math.sin(time * 4);
        rect(ctx, 199, 179, 84, 8, '#0f294a');
        rect(ctx, 200, 180, Math.round(50 * barPulse), 6, '#fbbf24');
        rect(ctx, 252, 180, 18, 6, '#38bdf8');
        rect(ctx, 272, 180, 10, 6, '#f43f5e');
        const display = screenDisplayText || '51% 绝对控股！';
        const lines = display.split('\n');
        if (lines.length === 1) {
          drawPixelTextOutlined(ctx, lines[0], 241, 163, '#fef08a', lines[0].length > 10 ? 7 : 9, 'center', '#082f49');
        } else {
          drawPixelTextOutlined(ctx, lines[0], 241, 156, '#7dd3fc', 7, 'center', '#082f49');
          drawPixelTextOutlined(ctx, lines[1], 241, 168, '#fef08a', 8, 'center', '#082f49');
        }
      }
      break;

    case 'crystal_ballroom':
      // Fitted 1:1 inside the real HD gold-framed blank white gala projection screen inside the crimson velvet arch (x=266, y=136, w=108, h=80)
      if (revealed || screenDisplayText) {
        drawLayeredHalo(ctx, 320, 176, 84, 56, 192, 132, 252, 0.28, 3);
        rect(ctx, 270, 140, 100, 72, '#0c1636');
        rect(ctx, 270, 140, 100, 14, '#7e22ce');
        drawPixelTextOutlined(ctx, '◆ 盛典实锤直播', 320, 147, '#fef08a', 7, 'center', '#2e1065');
        const display = screenDisplayText || '真千金华丽归位！';
        const lines = display.split('\n');
        if (lines.length === 1) {
          drawPixelTextOutlined(ctx, lines[0], 320, 182, '#fef08a', lines[0].length > 12 ? 7 : 9, 'center', '#1e1b4b');
        } else {
          drawPixelTextOutlined(ctx, lines[0], 320, 172, '#e9d5ff', 7, 'center', '#1e1b4b');
          drawPixelTextOutlined(ctx, lines[1], 320, 189, '#fef08a', 8, 'center', '#1e1b4b');
        }
      }
      break;

    default:
      break;
  }
}

function drawCachedStoryStageBackdrop(
  ctx: CanvasRenderingContext2D,
  state: StoryStageRenderState
): void {
  // Layer 0: HD Story Stage Plate (zero 404s via READY_HD_SCENES guard!) + live dynamic screens (atmosphere runs in Layer 4!)
  const hdSceneId = STORY_HD_SCENE_IDS[state.stage];
  if (drawHdInstanceBackdrop(ctx, hdSceneId, STAGE_W, STAGE_H)) {
    drawStoryHdLiveScreenOverlay(ctx, state);
    return;
  }

  const entry = acquireStageBackdropEntry(state.stage);
  if (!entry) {
    drawStoryStageBase(ctx, state, state.time);
    drawStoryStageLiveOverlay(ctx, state);
    return;
  }

  const hz = getStageBackdropBakeHz(state.stage);
  const targetTick = hz > 0 ? Math.floor(state.time * hz) : 0;
  const isRevealed = Boolean(state.projectorRevealed || state.activeFx === 'projector_reveal');
  const contentKey = `${state.bookId ?? ''}|${isRevealed ? 1 : 0}|${state.screenDisplayText ?? ''}`;

  if (entry.contentKey !== contentKey || entry.bakedTick !== targetTick) {
    const bctx = entry.ctx;
    bctx.save();
    try {
      bctx.setTransform(2, 0, 0, 2, 0, 0);
      bctx.imageSmoothingEnabled = false;
      bctx.clearRect(0, 0, STAGE_W, STAGE_H);
      const bakeTime = hz > 0 ? targetTick / hz : 0;
      drawStoryStageBase(bctx, state, bakeTime);
    } finally {
      bctx.restore();
    }
    entry.contentKey = contentKey;
    entry.bakedTick = targetTick;
  }

  // Blit cached 1280×720 offscreen backing store 1:1 into logical 640×360 stage coordinates
  ctx.drawImage(entry.canvas, 0, 0, STAGE_W, STAGE_H);
  // Layer silky 60 FPS animated stage details on top (skip redundant procedural windows/fixtures when HD stage plate is active)
  if (!isHdSceneReady(STORY_HD_SCENE_IDS[state.stage])) {
    drawStoryStageLiveOverlay(ctx, state);
  }
}

export function renderStoryStage(
  ctx: CanvasRenderingContext2D,
  state: StoryStageRenderState
): void {
  if (!ctx.canvas || ctx.canvas.width <= 0 || ctx.canvas.height <= 0) return;
  ctx.save();
  try {
  // Crisp 2× pixel transform onto 1280×720 canvas (640×360 logical coords)
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.imageSmoothingEnabled = false;

  // Cinematic close-up camera zoom & mechanical rumble shake transform
  let camApplied = false;
  let renderCompleted = false;
  try {
  camApplied = beginCinematicCameraTransform(ctx, state.cinematicCam, STAGE_W, STAGE_H);

  // Fallback camera shake offset when cinematic camera is not actively zooming
  let shakeX = 0;
  let shakeY = 0;
  if (!camApplied) {
    if (state.activeFx === 'shake' && (state.fxTimer ?? 0) < 0.45) {
      const mag = (1 - (state.fxTimer ?? 0) / 0.45) * 6;
      shakeX = Math.round((Math.sin(state.time * 65) + Math.cos(state.time * 41)) * mag * 0.6);
      shakeY = Math.round(Math.sin(state.time * 53) * mag * 0.5);
    } else if (state.deathGag && state.deathGag.progress > 0.12 && state.deathGag.progress < 0.72) {
      const mag = state.deathGag.anim === 'truck' || state.deathGag.anim === 'zap' ? 5 : 2.5;
      shakeX = Math.round(Math.sin(state.time * 72) * mag);
      shakeY = Math.round(Math.cos(state.time * 61) * mag * 0.6);
    }
    if (shakeX !== 0 || shakeY !== 0) {
      ctx.translate(shakeX, shakeY);
    }
  }

  // 1. Bespoke Koi-Density Backdrop (Bounded LRU 1280×720 Offscreen Cache + 60 FPS Live Stage FX)
  drawCachedStoryStageBackdrop(ctx, state);

  // 1.25 Layer 1.25 — 16+ Horror Grime Details (Dried Crimson Stains, Claw Scratches, Cobwebs, Shadow Eyes)
  const grimeCfg = getStoryHorrorGrimeConfig(state);
  if (grimeCfg) {
    renderHorrorSceneDetails(ctx, state.time, grimeCfg);
  }

  // 1.5 Layer 1.5 — Exterior / Behind-Bars Actors + Physical Architectural Barriers IN FRONT of Them!
  const behindActors = state.actors.filter((a) => a.layer === 'behind_bars').sort((a, b) => a.y - b.y);
  if (behindActors.length > 0) {
    for (const actor of behindActors) {
      drawKoiActorBody(ctx, actor, state.time);
    }
    drawStageBarrierOverlay(ctx, state.stage, state.time, state.bookId);
  }

  // 2. Walk-to-Trigger Fitted Prop Cue (Default-Hidden unless showHints === true) & Click Ripple
  const hintsVisible = Boolean(state.showHints);
  if (state.walkObjective) {
    drawWalkBeacon(ctx, state.walkObjective, state.time, Boolean(state.walkObjectiveNear), hintsVisible);
  } else if (state.climaxProp) {
    drawClimaxPropCue(ctx, state.climaxProp, state.time, hintsVisible);
  }
  if (state.walkTargetPos) {
    drawWalkTargetRipple(ctx, state.walkTargetPos, state.time);
  }

  // 3. Layer 3 — True 2.5D Y-Sorted Interior Koi-Density Actors Interleaved with Midground & Foreground Stage Depth Props!
  const depthQueue: Array<{ y: number; draw: () => void }> = [];
  for (const actor of state.actors) {
    if (actor.layer === 'behind_bars') continue;
    depthQueue.push({
      y: actor.y,
      draw: () => drawKoiActorBody(ctx, actor, state.time),
    });
  }
  const stageHdId = STORY_HD_SCENE_IDS[state.stage];
  if (!isHdSceneReady(stageHdId)) {
    const stageProps = getStageDepthProps(state.stage, state.time, state.bookId);
    for (const prop of stageProps) {
      depthQueue.push({
        y: prop.y,
        draw: () => prop.draw(ctx),
      });
    }
  }
  depthQueue.sort((a, b) => a.y - b.y);
  for (const item of depthQueue) {
    item.draw();
  }

  // 3.5 Layer 3.5 — Climax Animated Stage Mechanism Visuals (Vault / Blast Door / Pact Shatter)
  drawClimaxMechanismEffect(ctx, state);

  // 4. Layer 4 — Living Stage Atmosphere + 16+ Horror Vignette/Flicker Grading + Dramatic Stage FX
  drawStageAtmosphereLayer(ctx, state.stage, state.time, state.bookId);

  const isDawnClear = state.stage === 'spring_dawn' || state.stage === 'airport_dawn';
  const isHorrorTense =
    !isDawnClear &&
    (state.bookId === 'moshi' ||
      state.bgmMood === 'tense' ||
      state.bgmMood === 'danger' ||
      state.bgmMood === 'horror' ||
      (state.bgmMood === 'dramatic' &&
        (state.stage === 'bedroom_night' ||
          state.stage === 'computer_midnight' ||
          state.stage === 'rainy_street' ||
          state.stage === 'backstage_mirror' ||
          state.stage === 'boardroom_glass')));

  if (isHorrorTense) {
    const isMoshi = state.bookId === 'moshi';
    const dreadLevel = isMoshi
      ? state.stage === 'winter_watch' || state.stage === 'fortress_rooftop'
        ? 0.68
        : 0.5
      : state.bgmMood === 'danger' || state.bgmMood === 'horror'
        ? 0.62
        : 0.42;
    const tint =
      isMoshi && state.stage === 'winter_watch'
        ? 'frost'
        : state.bookId === 'gaokao'
          ? 'spectral'
          : 'crimson';
    const enableFlicker =
      isMoshi ||
      state.stage === 'bedroom_night' ||
      state.stage === 'computer_midnight' ||
      state.stage === 'rainy_street' ||
      state.bgmMood === 'danger' ||
      state.bgmMood === 'horror';
    renderHorrorAtmosphereOverlay(ctx, state.time, {
      stageW: STAGE_W,
      stageH: STAGE_H,
      dreadLevel,
      tint,
      enableFlicker,
    });
  }

  drawStageFx(ctx, state);

  // 4.5 Layer 4.5 — Pixelcore 2D Theatrical Diorama Lighting Pass (strictly BEFORE Layer 5 actor labels/emotes!)
  applyPixelcoreSceneLighting(ctx, STAGE_W, STAGE_H, state.time, getStoryStagePixelcorePreset(state));

  // 5. Layer 5 — Crisp Unobstructed Actor Emotes & Nameplates + Death Gag Overlay (Strictly ABOVE Props & Weather!)
  const sortedOverlayActors = [...state.actors].sort((a, b) => a.y - b.y);
  for (const actor of sortedOverlayActors) {
    drawKoiActorOverlay(ctx, actor, state.time);
  }
  if (state.deathGag) {
    drawDeathGag(ctx, state.deathGag, state.time);
  }

  renderCompleted = true;
  } finally {
    if (renderCompleted) {
      // Restore close-up camera transform & draw cinema letterbox bars + dust motes + caption
      endCinematicCameraTransform(ctx, state.cinematicCam, camApplied, STAGE_W, STAGE_H);
    } else if (camApplied) {
      ctx.restore();
    }
  }
  } finally {
    ctx.restore();
  }
}

/**
 * Compact 120×120 (2× native 240×240) live Koi-Density Furry Chibi preview for the Lobby card.
 */
export function renderStoryActorPreview(
  ctx: CanvasRenderingContext2D,
  species: StoryActorSpecies,
  name: string,
  time: number,
  outfitColor?: string
): void {
  if (!ctx.canvas || ctx.canvas.width <= 0 || ctx.canvas.height <= 0) return;
  ctx.save();
  try {
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Starry velvet backdrop
    rect(ctx, 0, 0, 120, 120, '#18102b');
    drawLayeredHalo(ctx, 60, 74, 44, 34, 168, 85, 247, 0.25, 3);
    drawLayeredHalo(ctx, 60, 62, 26, 26, 251, 191, 36, 0.16, 3);
    drawStarField(ctx, 4, 4, 112, 84, 14, time, 91);

    // Stage pedestal
    ctx.fillStyle = '#311a47';
    ctx.beginPath();
    ctx.ellipse(60, 92, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(60, 92, 34, 10, 0, 0, Math.PI * 2);
    ctx.stroke();

    const previewActor: StoryRenderActor = {
      id: 'preview',
      name,
      title: '',
      species,
      x: 60,
      y: 90,
      facing: 'right',
      pose: 'wave',
      emote: 'sparkle',
      isPlayer: true,
      outfitColor,
      walking: false,
      hopOffset: 0,
      isSpeaking: false,
      squashY: 1,
    };
    drawKoiActorBody(ctx, previewActor, time);
    drawKoiActorOverlay(ctx, previewActor, time);
  } finally {
    ctx.restore();
  }
}

