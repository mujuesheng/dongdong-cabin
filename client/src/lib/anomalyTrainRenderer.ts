/**
 * 《K404 次 · 午夜规则怪谈列车》 Koi-Fish-Density 640x360 Pixel Canvas Renderer
 * Strictly zero canvas blur filters — all lighting, cones, glows, mist & flashlight beams
 * are composed with crisp layered translucent polygons, ellipses, and offscreen masks.
 */

import type { CharacterConfig } from './character';
import {
  bevelRect,
  drawWorldCharacter,
  getCharacterSpriteCanvas,
  hash2d,
  px,
  rect,
  shadeHex,
} from './pixelRenderer';
import { drawNb3Sprite } from './nb3SpriteEngine';
import { resolvePlayerNb3SpriteId } from './nb3Customization';
import { getCarriageByIndex } from './anomalyTrainData';
import {
  disposeStoryActorSpriteCache,
  drawKoiActorBody,
  drawKoiActorOverlay,
} from './storyTheaterActors';
import type { StoryRenderActor } from './storyTheaterTypes';
import {
  beginCinematicCameraTransform,
  endCinematicCameraTransform,
  type CinematicCameraState,
} from './cinematicCamera';
import {
  renderHorrorAtmosphereOverlay,
  renderHorrorSceneDetails,
} from './horrorTheaterEngine';
import {
  applyPixelcoreSceneLighting,
  isPixelcoreReducedMotion,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';
import { drawHdInstanceBackdrop, isHdSceneReady, type HdSceneId } from './hdSceneBackdrop';

const TRAIN_HD_SCENE_IDS: readonly HdSceneId[] = [
  'inst_train_01_hardseat',
  'inst_train_02_dining',
  'inst_train_03_sleeper',
  'inst_train_04_washroom',
  'inst_train_05_luggage',
  'inst_train_06_locomotive',
];

export const TRAIN_W = 640;
export const TRAIN_H = 360;
export const TRAIN_FLOOR_Y = 278;

/** Pixel-verified unobstructed floor baselines for all 6 1280×720 HD K404 train carriages */
const TRAIN_HD_FLOOR_Y: readonly number[] = [306, 298, 308, 306, 304, 306];

export function getTrainFloorY(carriageIndex: number): number {
  const idx = Math.max(0, Math.min(TRAIN_HD_SCENE_IDS.length - 1, carriageIndex));
  return isHdSceneReady(TRAIN_HD_SCENE_IDS[idx]) ? TRAIN_HD_FLOOR_Y[idx] : TRAIN_FLOOR_Y;
}

export interface TrainRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Exact 2D sprite-fitted bounding rects for every painted clue prop in Carriages 01..06 (calibrated to 1280×720 HD plates) */
export const TRAIN_CLUE_RECTS: Record<string, TrainRect> = {
  // Carriage 01: Hard Seat
  seat12_manual: { x: 146, y: 210, w: 50, h: 66 },
  window_frost: { x: 264, y: 120, w: 112, h: 98 },
  seat44_note: { x: 432, y: 210, w: 54, h: 66 },
  // Carriage 02: Dining Car (aligned to real HD kitchen counter & white-cloth booth tables!)
  counter_log: { x: 84, y: 192, w: 120, h: 74 },
  dining_menu: { x: 222, y: 204, w: 62, h: 66 },
  service_bell: { x: 342, y: 204, w: 66, h: 66 },
  // Carriage 03: Sleeper Car
  berth_diary: { x: 108, y: 204, w: 94, h: 72 },
  curtain_knocks: { x: 424, y: 136, w: 96, h: 138 },
  // Carriage 04: Washroom Corridor
  red_faucet: { x: 236, y: 206, w: 156, h: 74 },
  fog_mirror: { x: 416, y: 122, w: 78, h: 146 },
  // Carriage 05: Postal Luggage Car
  mail_manifest: { x: 66, y: 196, w: 96, h: 86 },
  crate_inspect: { x: 222, y: 166, w: 146, h: 60 },
  mist_vent: { x: 432, y: 162, w: 88, h: 98 },
  // Carriage 06: Steam Locomotive Cab
  conductor_log: { x: 78, y: 216, w: 96, h: 74 },
  truth_confrontation: { x: 220, y: 198, w: 162, h: 84 },
  dawn_brake: { x: 422, y: 196, w: 148, h: 86 },
};

/** Exact 2D sprite-fitted bounding rects for interactive mechanisms, exit doors & 16+ taboo death traps */
export const TRAIN_SPECIAL_RECTS = {
  /** Carriage 03/04 mounted iron carriage latch lever beside right steel bulkhead door */
  bulkhead_lever: { x: 560, y: 146, w: 28, h: 58 } as TrainRect,
  /** Carriage 01 taboo empty Seat 44 (far-right green bench — zero overlap with seat44_note table!) */
  taboo_seat44: { x: 492, y: 174, w: 52, h: 98 } as TrainRect,
  /** Carriage 04/05 upper-wall glowing crimson fake emergency brake pull-handle (zero overlap with window or crates!) */
  taboo_fake_brake: { x: 236, y: 112, w: 34, h: 48 } as TrainRect,
  /** Right-side forward connecting steel door */
  exit_door: { x: 594, y: 120, w: 44, h: 154 } as TrainRect,
} as const;

export interface TrainRenderState {
  carriageIndex: number;
  /** Elapsed time in seconds (e.g. performance.now() / 1000) */
  time: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  hiding: boolean;
  eyesClosed: boolean;
  flashlightOn: boolean;
  san: number;
  blackoutActive: boolean;
  flickerIntensity: number; // 0..1
  mistX: number | null;
  stewardX: number | null;
  stewardIsFake: boolean;
  faucetRed: boolean;
  sealedBoxes: Record<string, 'yellow' | 'blue'>;
  doorUnlocked: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  character: CharacterConfig;
  endingDawnProgress: number; // 0..1
  /** Koi-Density theatrical cast actors performing inside this carriage */
  storyActors?: StoryRenderActor[];
  /** Custom clue hotspots for pure-story exploration mode (overrides legacy TRAIN_CARRIAGES hotspots when provided) */
  storyClues?: {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    emoji: string;
    label: string;
    inspected: boolean;
    required: boolean;
  }[];
  /** Optional unlocked right-side exit door beacon when carriage chapter is complete */
  nextDoorBeacon?: { x: number; y: number; label: string } | null;
  /** Optional player click-to-walk destination ripple */
  walkTargetX?: number | null;
  /** Player theatrical hop offset (px upward) & speaking highlight */
  playerHopY?: number;
  playerSpeaking?: boolean;
  playerName?: string;
  /** Purely atmospheric storytelling cue */
  stageCue?:
    | 'none'
    | 'flicker'
    | 'blackout_brief'
    | 'red_glow'
    | 'mist_drift'
    | 'steam_hiss'
    | 'dawn_burst';
  /** Cinematic close-up camera transform (zoom + mechanical shake + letterbox) */
  cinematicCam?: CinematicCameraState;
  /** 0..1 physical animation of Carriage 03/04 sliding steel bulkhead door & iron lever */
  bulkheadDoorSlide?: number;
  /** 0..1 physical animation of Carriage 06 golden locomotive throttle lever (-35° → +40°) */
  throttlePush?: number;
  /** Default-hidden floating clue/mechanism hint boxes (false by default for pure exploration) */
  showHints?: boolean;
  /** Hovered special mechanism or taboo trap id for crisp visual hover affordance */
  hoveredSpecialId?: string | null;
  /** 0..1 progressive supernatural horror intensity (0 at nostalgic Carriage 01 start -> surges on anomalies / Otherworld shift) */
  horrorEscalation?: number;
  /** Optional explicit Otherworld (里世界) active flag */
  otherworldActive?: boolean;
}

// Cached offscreen darkness & flashlight mask canvas (640x360, zero per-frame alloc)
let cachedLightMask: HTMLCanvasElement | null = null;
function getLightMaskCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedLightMask || cachedLightMask.width <= 0 || cachedLightMask.height <= 0) {
    cachedLightMask = document.createElement('canvas');
    cachedLightMask.width = TRAIN_W;
    cachedLightMask.height = TRAIN_H;
  }
  return cachedLightMask.width > 0 && cachedLightMask.height > 0 ? cachedLightMask : null;
}

/** Release cached offscreen light mask canvas to reclaim VRAM on unmount. */
export function disposeAnomalyTrainRendererCaches(): void {
  if (cachedLightMask) {
    cachedLightMask.width = 0;
    cachedLightMask.height = 0;
    cachedLightMask = null;
  }
  disposeStoryActorSpriteCache();
}

// ============================================================================
// Micro-Pixel Art Helpers (Layered Alpha Lighting)
// ============================================================================

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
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
  const r = Math.round(lerpNum(c1[0], c2[0], k));
  const g = Math.round(lerpNum(c1[1], c2[1], k));
  const b = Math.round(lerpNum(c1[2], c2[2], k));
  return `rgb(${r},${g},${b})`;
}

/** Layered concentric translucent ellipses (soft volumetric glow) */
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

/** Layered volumetric trapezoid lamp cone */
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
) {
  const layers = [
    { scale: 1.0, alpha: maxAlpha * 0.25 },
    { scale: 0.78, alpha: maxAlpha * 0.34 },
    { scale: 0.55, alpha: maxAlpha * 0.42 },
    { scale: 0.34, alpha: maxAlpha * 0.52 },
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

/** Draw wood plank wall with deterministic 1px grain ticks & beveled seams */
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
    for (let px0 = x + 4; px0 < x + w - 8; px0 += 18) {
      const hVal = hash2d(px0, rowIdx * 17);
      if (hVal > 0.42) {
        const len = 5 + Math.floor(hVal * 11);
        const oy = 2 + Math.floor((hVal * 100) % Math.max(1, plankH - 4));
        rect(ctx, px0, py + oy, Math.min(len, x + w - px0), 1, grain);
      }
    }
    // Vertical plank butt joint
    const jointX = x + ((rowIdx * 73 + 29) % Math.max(16, w - 12));
    rect(ctx, jointX, py + 1, 1, Math.min(plankH - 2, y + h - py - 1), sh);
  }
}

/** Draw crisp 2x2 riveted metal strip */
function drawRivetStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  count: number,
  dx: number,
  dy: number,
  hi = '#cbd5e1',
  sh = '#1e293b'
) {
  for (let i = 0; i < count; i++) {
    const rx = Math.round(x + i * dx);
    const ry = Math.round(y + i * dy);
    px(ctx, rx, ry, hi);
    px(ctx, rx + 1, ry + 1, sh);
  }
}

// ============================================================================
// Exterior Parallax Window (Midnight Pines, Ghost 404 Sign, Crimson Fog, Dawn)
// ============================================================================

function drawExteriorWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number,
  dawn: number,
  opts: {
    frameColor?: string;
    brassTrim?: boolean;
    showGhostSign?: boolean;
    frostAmount?: number;
    crimsonFog?: boolean;
    angledRight?: boolean;
  } = {}
) {
  const frameColor = opts.frameColor ?? '#28313b';
  const gx = x + 4;
  const gy = y + 4;
  const gw = w - 8;
  const gh = h - 8;

  // Outer riveted frame
  bevelRect(ctx, x, y, w, h, frameColor, '#10151c');
  if (opts.brassTrim) {
    rect(ctx, x + 2, y + 2, w - 4, 1, '#c89b4b');
    rect(ctx, x + 2, y + h - 3, w - 4, 1, '#7c5a22');
  }
  drawRivetStrip(ctx, x + 6, y + 1, Math.max(2, Math.floor((w - 12) / 18)), 18, 0, '#94a3b8', '#0f172a');

  ctx.save();
  try {
    ctx.beginPath();
    if (opts.angledRight) {
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + gw - 14, gy);
      ctx.lineTo(gx + gw, gy + gh);
      ctx.lineTo(gx, gy + gh);
    } else {
      ctx.rect(gx, gy, gw, gh);
    }
    ctx.closePath();
    ctx.clip();

    // Banded pixel sky gradient (Midnight -> Rose-Gold Dawn)
    const bands = 8;
    const bandH = Math.ceil(gh / bands);
    for (let i = 0; i < bands; i++) {
      const f = i / (bands - 1);
      const nightCol: [number, number, number] = opts.crimsonFog
        ? [lerpNum(22, 54, f), lerpNum(8, 16, f), lerpNum(24, 34, f)]
        : [lerpNum(6, 22, f), lerpNum(11, 34, f), lerpNum(26, 56, f)];
      const dawnCol: [number, number, number] = [
        lerpNum(52, 248, f),
        lerpNum(44, 184, f),
        lerpNum(96, 118, f),
      ];
      ctx.fillStyle = lerpRgb(nightCol, dawnCol, dawn);
      ctx.fillRect(gx, gy + i * bandH, gw, bandH + 1);
    }

    // Twinkling stars (fade during dawn)
    if (dawn < 0.7) {
      const starAlpha = (1 - dawn / 0.7) * 0.75;
      for (let s = 0; s < 14; s++) {
        const sx = gx + Math.floor(hash2d(s * 13, x) * gw);
        const sy = gy + Math.floor(hash2d(s * 29, y) * (gh * 0.52));
        const twinkle = 0.5 + 0.5 * Math.sin(time * 2.4 + s * 1.9);
        ctx.fillStyle = `rgba(226, 232, 255, ${(starAlpha * twinkle).toFixed(2)})`;
        ctx.fillRect(sx, sy, 1, 1);
      }
    }

    // Pale Moon (night) or Rising Sun (dawn)
    const celestialX = gx + gw * 0.72;
    const celestialY = gy + lerpNum(22, gh * 0.58, dawn);
    if (dawn < 0.55) {
      const moonA = 1 - dawn / 0.55;
      drawLayeredGlow(ctx, celestialX, celestialY, 16, 16, 186, 214, 245, 0.24 * moonA, 3);
      ctx.fillStyle = `rgba(235, 244, 255, ${(0.85 * moonA).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(Math.round(celestialX), Math.round(celestialY), 6, 0, Math.PI * 2);
      ctx.fill();
      // Crescent nibble
      ctx.fillStyle = lerpRgb([11, 18, 36], [90, 72, 108], dawn);
      ctx.beginPath();
      ctx.arc(Math.round(celestialX + 3), Math.round(celestialY - 1), 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const sunA = (dawn - 0.55) / 0.45;
      drawLayeredGlow(ctx, celestialX, celestialY, 34, 24, 255, 206, 122, 0.55 * sunA, 4);
      ctx.fillStyle = `rgba(255, 244, 198, ${(0.95 * sunA).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(Math.round(celestialX), Math.round(celestialY), 9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Parallax Layer 1: Distant rolling ridge (slow)
    const farScroll = (time * 16) % 96;
    const farColor = lerpRgb(opts.crimsonFog ? [28, 12, 26] : [13, 24, 38], [86, 56, 82], dawn);
    ctx.fillStyle = farColor;
    for (let rx = gx - 96; rx < gx + gw + 96; rx += 4) {
      const sample = Math.floor((rx + farScroll) / 4);
      const ridgeH = 18 + Math.round(Math.sin(sample * 0.28) * 7 + Math.cos(sample * 0.13) * 5);
      ctx.fillRect(Math.round(rx), gy + gh - ridgeH, 5, ridgeH);
    }

    // Parallax Layer 2: Pine forest silhouettes (medium)
    const midScroll = (time * 54) % 36;
    const pineColor = lerpRgb(opts.crimsonFog ? [18, 8, 18] : [8, 16, 24], [38, 42, 54], dawn);
    for (let tx = gx - 36; tx < gx + gw + 36; tx += 18) {
      const pxTree = Math.round(tx - midScroll);
      const treeH = 22 + Math.floor(hash2d(Math.round(tx / 18), 7) * 18);
      const baseY = gy + gh;
      ctx.fillStyle = pineColor;
      // Tiered pixel pine silhouette
      ctx.fillRect(pxTree + 6, baseY - treeH, 2, treeH);
      for (let tier = 0; tier < 4; tier++) {
        const tw = 4 + tier * 3;
        const ty = baseY - treeH + 2 + tier * 5;
        ctx.fillRect(pxTree + 7 - Math.floor(tw / 2), ty, tw, 4);
      }
    }

    // Misty low horizon haze band
    const mistRgba = opts.crimsonFog
      ? `rgba(180, 48, 72, ${(0.22 * (1 - dawn)).toFixed(2)})`
      : dawn > 0.4
      ? `rgba(255, 224, 178, ${(0.22 * dawn).toFixed(2)})`
      : 'rgba(148, 178, 204, 0.14)';
    ctx.fillStyle = mistRgba;
    ctx.fillRect(gx, gy + gh - 20, gw, 14);
    ctx.fillRect(gx, gy + gh - 10, gw, 10);

    // Occasional ghostly passing station sign "404站"
    if (opts.showGhostSign && dawn < 0.45) {
      const cycle = (time * 95) % 620;
      const signX = gx + gw + 40 - cycle;
      if (signX > gx - 36 && signX < gx + gw + 24) {
        const sx = Math.round(signX);
        const sy = gy + gh - 34;
        // Rusty lamp post & pale sign
        rect(ctx, sx + 10, sy + 12, 2, 22, '#1e293b');
        bevelRect(ctx, sx, sy, 26, 13, '#cbd5e1', '#1e293b');
        rect(ctx, sx + 2, sy + 2, 22, 3, '#1e3a5f');
        // Tiny crisp "404" pixel text
        ctx.fillStyle = '#991b1b';
        ctx.font = 'bold 7px monospace';
        ctx.fillText('404', sx + 5, sy + 11);
        drawLayeredGlow(ctx, sx + 12, sy - 3, 12, 8, 251, 191, 36, 0.24, 3);
      }
    }

    // Parallax Layer 3: Telegraph poles & swaying wire (fast)
    const poleCycle = (time * 165) % 190;
    const poleX = Math.round(gx + gw + 20 - poleCycle);
    if (poleX > gx - 12 && poleX < gx + gw + 12) {
      rect(ctx, poleX, gy + 8, 3, gh - 8, '#0b1017');
      rect(ctx, poleX - 5, gy + 14, 13, 2, '#0b1017');
    }
    // Wire line gently undulating across window
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    for (let wx = gx; wx < gx + gw; wx += 2) {
      const wy = gy + 16 + Math.round(Math.sin((wx + poleCycle) * 0.032) * 3);
      ctx.fillRect(wx, wy, 2, 1);
    }

    // Subtle diagonal night mist / rain streaks
    ctx.fillStyle = dawn > 0.5 ? 'rgba(255, 240, 200, 0.12)' : 'rgba(203, 213, 225, 0.10)';
    for (let r = 0; r < 6; r++) {
      const rx = gx + (((r * 37 + Math.floor(time * 90)) % (gw + 20)) - 10);
      const ry = gy + ((r * 19 + Math.floor(time * 45)) % gh);
      ctx.fillRect(rx, ry, 2, 1);
      ctx.fillRect(rx - 2, ry + 1, 2, 1);
    }

    // Frost condensation & scratched warning (Washroom Carriage 3)
    if (opts.frostAmount && opts.frostAmount > 0) {
      ctx.fillStyle = `rgba(205, 226, 238, ${(opts.frostAmount * 0.46).toFixed(2)})`;
      ctx.fillRect(gx, gy, gw, gh);
      // Frosted edge vignettes
      ctx.fillStyle = `rgba(226, 240, 248, ${(opts.frostAmount * 0.35).toFixed(2)})`;
      ctx.fillRect(gx, gy, gw, 7);
      ctx.fillRect(gx, gy + gh - 9, gw, 9);
      ctx.fillRect(gx, gy, 7, gh);
      ctx.fillRect(gx + gw - 7, gy, 7, gh);
      // Delicate reversed warning scratches "5× 别看镜"
      ctx.fillStyle = 'rgba(136, 24, 36, 0.72)';
      ctx.font = 'bold 9px monospace';
      ctx.fillText('5× 勿视镜', gx + 10, gy + 36);
      ctx.fillStyle = 'rgba(60, 74, 88, 0.55)';
      ctx.fillText('背身倒退→', gx + 11, gy + 52);
    }

    // Specular glass streak
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(gx + 5, gy + 3, 2, gh - 8);
    ctx.fillRect(gx + 9, gy + 6, 1, gh - 16);

  } finally {
    ctx.restore();
  }

  // Window sill ledge
  bevelRect(ctx, x - 2, y + h - 2, w + 4, 5, opts.brassTrim ? '#8c6632' : '#475569', '#111827');
}

// ============================================================================
// Common Carriage Shell: Roof, Luggage Rack, Straps, Doors, Floor & Frame
// ============================================================================

function drawCarriageShell(ctx: CanvasRenderingContext2D, state: TrainRenderState, bob: number) {
  const idx = state.carriageIndex;
  const dawn = clamp01(state.endingDawnProgress);

  // Base background fill
  rect(ctx, 0, 0, TRAIN_W, TRAIN_H, '#0d1117');

  // --- Wall Backdrop per Carriage ---
  if (idx === 0) {
    // Hard seat: vintage cream upper + railway deep green lower wainscot
    rect(ctx, 36, 40, 558, 152, '#cfc8b4');
    // Subtle vertical panel lines
    for (let px0 = 60; px0 < 580; px0 += 64) {
      rect(ctx, px0, 42, 1, 148, '#b5ad97');
    }
    rect(ctx, 36, 192, 558, 66, '#274638');
    rect(ctx, 36, 191, 558, 3, '#a68344'); // brass waist rail
    rect(ctx, 36, 194, 558, 1, '#182d24');
  } else if (idx === 1) {
    // Dining car: rich walnut paneling + burgundy dado
    drawWoodPlanks(ctx, 36, 40, 558, 152, '#4c2f21', 14);
    drawWoodPlanks(ctx, 36, 192, 558, 66, '#391b1e', 11);
    rect(ctx, 36, 190, 558, 3, '#c89b4b');
    rect(ctx, 36, 193, 558, 1, '#24120c');
  } else if (idx === 2) {
    // Sleeper car: deep mahogany paneling + warm brass molding
    drawWoodPlanks(ctx, 36, 40, 558, 218, '#3f261b', 13);
    rect(ctx, 36, 190, 558, 2, '#9a7234');
  } else if (idx === 3) {
    // Washroom corridor: vintage 8x8 green-white ceramic wall tiles
    rect(ctx, 36, 40, 558, 218, '#c7d3cc');
    for (let ty = 42; ty < 256; ty += 10) {
      for (let tx = 36; tx < 594; tx += 10) {
        const isGreen = ty > 176 || ((Math.floor(tx / 10) + Math.floor(ty / 10)) % 2 === 0 && ty > 150);
        const col = isGreen ? '#476e60' : '#d2ded6';
        rect(ctx, tx, ty, 9, 9, col);
        px(ctx, tx + 1, ty + 1, shadeHex(col, 0.16));
      }
    }
    rect(ctx, 36, 174, 558, 3, '#2d4a40');
    rect(ctx, 36, 177, 558, 1, '#8fb3a4');
  } else if (idx === 4) {
    // Postal Luggage Car: corrugated dark olive-steel walls + cross braces
    rect(ctx, 36, 40, 558, 218, '#2b332c');
    for (let vx = 42; vx < 590; vx += 12) {
      rect(ctx, vx, 42, 4, 214, '#343e36');
      rect(ctx, vx + 4, 42, 2, 214, '#1f2620');
    }
    // Steel horizontal structural beam
    bevelRect(ctx, 36, 168, 558, 7, '#3f4941', '#141916');
    drawRivetStrip(ctx, 46, 170, 26, 21, 0, '#78857a', '#141916');
  } else {
    // Locomotive cab: gunmetal riveted bulkhead
    rect(ctx, 36, 40, 588, 218, '#252b34');
    for (let px0 = 40; px0 < 455; px0 += 46) {
      rect(ctx, px0, 42, 1, 214, '#181d24');
      rect(ctx, px0 + 1, 42, 1, 214, '#343c48');
      drawRivetStrip(ctx, px0 + 4, 52, 9, 0, 21, '#64748b', '#0f172a');
    }
  }

  // --- Curved Riveted Roof & Structural Ribs (y = 0..42) ---
  rect(ctx, 0, 0, TRAIN_W, 42, '#1b222c');
  rect(ctx, 0, 34, TRAIN_W, 8, '#2b3544');
  rect(ctx, 0, 40, TRAIN_W, 2, '#0f141c');
  for (let rx = 28; rx < TRAIN_W; rx += 76) {
    bevelRect(ctx, rx, 2, 10, 38, '#334155', '#0f172a');
    drawRivetStrip(ctx, rx + 3, 6, 4, 0, 8, '#94a3b8', '#0f172a');
  }
  // Roof ventilation louvers
  for (let vx = 128; vx < 520; vx += 152) {
    bevelRect(ctx, vx, 10, 44, 14, '#1e293b', '#0b0f17');
    for (let ly = 13; ly <= 21; ly += 3) {
      rect(ctx, vx + 4, ly, 36, 1, '#475569');
    }
  }

  // Brass luggage rack rail (Carriages 0, 1, 2, 4)
  if (idx === 0 || idx === 1 || idx === 2 || idx === 4) {
    const rackColor = idx === 4 ? '#64748b' : '#b88d42';
    rect(ctx, 56, 52 + bob, 520, 2, rackColor);
    rect(ctx, 56, 54 + bob, 520, 1, shadeHex(rackColor, -0.35));
    for (let bx = 78; bx < 560; bx += 68) {
      rect(ctx, bx, 42, 3, 12 + bob, shadeHex(rackColor, -0.2));
      px(ctx, bx + 1, 46, '#fde68a');
    }
  }

  // --- Perspective Floor (y = 256..318) ---
  if (idx === 0) {
    rect(ctx, 0, 256, TRAIN_W, 62, '#2d3538');
    rect(ctx, 0, 256, TRAIN_W, 2, '#14191b');
    // Subtle dark green aisle runner & brass strips
    rect(ctx, 40, 270, 554, 24, '#243631');
    rect(ctx, 40, 270, 554, 1, '#9c7d41');
    rect(ctx, 40, 293, 554, 1, '#9c7d41');
    for (let fx = 60; fx < 590; fx += 44) {
      rect(ctx, fx, 258, 1, 58, 'rgba(15, 20, 24, 0.35)');
    }
  } else if (idx === 1) {
    drawWoodPlanks(ctx, 0, 256, TRAIN_W, 62, '#3d2519', 10);
    // Crimson gold-bordered aisle carpet
    rect(ctx, 42, 268, 550, 28, '#6e1d26');
    rect(ctx, 42, 270, 550, 2, '#d4a64a');
    rect(ctx, 42, 292, 550, 2, '#d4a64a');
    for (let cx = 56; cx < 580; cx += 24) {
      rect(ctx, cx, 280, 6, 4, '#8b2632');
      px(ctx, cx + 2, 281, '#eab308');
    }
  } else if (idx === 2) {
    drawWoodPlanks(ctx, 0, 256, TRAIN_W, 62, '#321e16', 10);
    rect(ctx, 42, 270, 550, 24, '#1e2c44');
    rect(ctx, 42, 272, 550, 1, '#9a7a3e');
    rect(ctx, 42, 291, 550, 1, '#9a7a3e');
  } else if (idx === 3) {
    rect(ctx, 0, 256, TRAIN_W, 62, '#50645d');
    for (let fy = 256; fy < 316; fy += 12) {
      for (let fx = 0; fx < TRAIN_W; fx += 16) {
        const alt = (Math.floor(fx / 16) + Math.floor(fy / 12)) % 2 === 0;
        rect(ctx, fx, fy, 15, 11, alt ? '#364d46' : '#768f86');
      }
    }
  } else if (idx === 4) {
    rect(ctx, 0, 256, TRAIN_W, 62, '#23282b');
    for (let fy = 260; fy < 312; fy += 8) {
      for (let fx = (fy % 16 === 0 ? 8 : 0); fx < TRAIN_W; fx += 16) {
        rect(ctx, fx, fy, 4, 1, '#394247');
        rect(ctx, fx + 1, fy + 1, 2, 1, '#14181a');
      }
    }
    // Caution yellow safety trim along floor wall
    for (let sx = 40; sx < 586; sx += 16) {
      rect(ctx, sx, 257, 8, 3, '#b48a28');
    }
  } else {
    rect(ctx, 0, 256, TRAIN_W, 62, '#1f242c');
    for (let fy = 260; fy < 312; fy += 8) {
      for (let fx = (fy % 16 === 0 ? 6 : 0); fx < TRAIN_W; fx += 14) {
        rect(ctx, fx, fy, 3, 2, '#2f3742');
      }
    }
    // Brass steam floor pipe
    rect(ctx, 36, 257, 588, 4, '#8f6c30');
    rect(ctx, 36, 258, 588, 1, '#d8b464');
  }

  // --- Rear Left Bulkhead & Enamel Carriage Number Plaque ---
  bevelRect(ctx, 0, 40, 40, 232, '#222b34', '#0b0f14');
  bevelRect(ctx, 6, 134, 28, 138, '#2d3945', '#0f141a');
  // Porthole on rear door
  bevelRect(ctx, 12, 154, 16, 22, '#0c1320', '#475569');
  // Glowing enamel carriage number plaque ("01" .. "06")
  const codeNum = String(idx + 1).padStart(2, '0');
  bevelRect(ctx, 6, 98, 28, 22, '#164234', '#0a1410');
  rect(ctx, 8, 100, 24, 18, '#1e5b47');
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 11px monospace';
  ctx.fillText(codeNum, 13, 113);
  if (dawn < 0.7) {
    drawLayeredGlow(ctx, 20, 109, 18, 12, 253, 224, 71, 0.14, 3);
  }

  // --- Right Forward Connecting Steel Door (Carriages 0..4) ---
  if (idx < 5) {
    bevelRect(ctx, 592, 40, 48, 232, '#202933', '#0b0f14');

    const hasBulkheadMech = idx === 2 || idx === 3;
    const slide = hasBulkheadMech ? clamp01(state.bulkheadDoorSlide ?? 0) : 0;

    // Recessed corridor doorway opening revealed behind sliding steel bulkhead door
    bevelRect(ctx, 596, 138, 38, 134, '#0c131d', '#05080d');
    if (slide > 0.02) {
      const openW = Math.min(34, Math.round(slide * 32));
      rect(ctx, 598, 141, openW, 128, '#081318');
      // Warm emerald-amber passage corridor depth glow spilling through opened steel gap
      ctx.fillStyle = `rgba(16, 185, 129, ${(0.18 * slide).toFixed(3)})`;
      ctx.fillRect(598, 142, openW, 126);
      ctx.fillStyle = `rgba(253, 224, 71, ${(0.14 * slide).toFixed(3)})`;
      ctx.fillRect(598, 144, Math.max(2, Math.round(openW * 0.45)), 122);
      // Exposed steel slide track grooves
      rect(ctx, 598, 140, 34, 2, '#475569');
      rect(ctx, 598, 268, 34, 2, '#475569');
    }

    // Heavy riveted steel sliding door (shifts sideways cleanly inside frame clip!)
    const slidePx = Math.round(slide * 30);
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(596, 138, 38, 134);
      ctx.clip();
      const dx = 596 + slidePx;
      bevelRect(ctx, dx, 138, 38, 134, '#334150', '#0c1118');
      rect(ctx, dx + 4, 142, 30, 126, '#27323f');
      // Rivets along door edge
      drawRivetStrip(ctx, dx + 3, 146, 8, 0, 15, '#94a3b8', '#0f172a');
      // Circular porthole window
      bevelRect(ctx, dx + 10, 158, 18, 26, '#0b1220', '#64748b');
      px(ctx, dx + 13, 162, '#64748b');
      // Brass push handle
      bevelRect(ctx, dx + 4, 204, 7, 22, '#caa04f', '#2e200b');
    } finally {
      ctx.restore();
    }

    // Status lamp above door (GREEN = unlocked or bulkhead open, RED = locked)
    bevelRect(ctx, 605, 120, 20, 12, '#1e293b', '#090d14');
    const lampOpen = state.doorUnlocked || slide > 0.6;
    const lampHex = lampOpen ? '#22c55e' : '#ef4444';
    const lampHi = lampOpen ? '#bbf7d0' : '#fecaca';
    rect(ctx, 610, 123, 10, 6, lampHex);
    rect(ctx, 612, 124, 4, 2, lampHi);
    if (lampOpen) {
      drawLayeredGlow(ctx, 615, 126, 22, 16, 34, 197, 94, 0.34, 4);
    } else {
      drawLayeredGlow(ctx, 615, 126, 18, 13, 239, 68, 68, 0.30, 3);
    }

    // --- Mechanism ①: Mounted Iron Carriage Latch Lever (Carriages 03 & 04) ---
    if (hasBulkheadMech) {
      const lx = 562;
      const ly = 148;
      // Riveted cast-iron housing plate mounted beside right bulkhead door
      bevelRect(ctx, lx, ly, 24, 52, '#3b4654', '#0e131b');
      rect(ctx, lx + 3, ly + 4, 18, 44, '#242d38');
      drawRivetStrip(ctx, lx + 2, ly + 3, 2, 18, 0, '#94a3b8', '#0f172a');
      drawRivetStrip(ctx, lx + 2, ly + 47, 2, 18, 0, '#94a3b8', '#0f172a');
      // Dark vertical ratchet throw slot
      rect(ctx, lx + 9, ly + 10, 6, 32, '#090d14');
      // Indicator pip on housing top (amber locked -> bright emerald thrown)
      rect(ctx, lx + 9, ly + 5, 6, 3, slide > 0.5 ? '#34d399' : '#f59e0b');
      if (slide > 0.5) {
        drawLayeredGlow(ctx, lx + 12, ly + 6, 11, 8, 52, 211, 153, 0.32, 3);
      }
      // Rotating forged iron lever arm (throws visibly UP -> DOWN as slide 0 -> 1!)
      const pivotX = lx + 12;
      const pivotY = ly + 26;
      const leverAngleDeg = lerpNum(-54, 58, slide);
      ctx.save();
      try {
        ctx.translate(pivotX, pivotY);
        ctx.rotate((leverAngleDeg * Math.PI) / 180);
        // Forged iron shaft extending left/outward from housing
        rect(ctx, -20, -2, 22, 4, '#94a3b8');
        rect(ctx, -19, -2, 20, 1, '#e2e8f0');
        // Weighted brass & iron grip knob at tip
        bevelRect(ctx, -25, -5, 8, 10, slide > 0.5 ? '#10b981' : '#d97706', '#1e1307');
        rect(ctx, -23, -3, 3, 6, slide > 0.5 ? '#a7f3d0' : '#fef08a');
      } finally {
        ctx.restore();
      }
      // Center iron pivot bolt
      bevelRect(ctx, pivotX - 4, pivotY - 4, 8, 8, '#64748b', '#0f172a');
      px(ctx, pivotX - 1, pivotY - 1, '#e2e8f0');

      // Subtle hover or showHints highlight on bulkhead lever
      if (state.hoveredSpecialId === 'bulkhead_lever' || state.showHints) {
        const isHov = state.hoveredSpecialId === 'bulkhead_lever';
        const brCol = isHov ? '#6ee7b7' : 'rgba(52, 211, 153, 0.78)';
        const r = TRAIN_SPECIAL_RECTS.bulkhead_lever;
        const arm = 6;
        ctx.fillStyle = brCol;
        ctx.fillRect(r.x - 1, r.y - 1, arm, 2);
        ctx.fillRect(r.x - 1, r.y - 1, 2, arm);
        ctx.fillRect(r.x + r.w + 1 - arm, r.y - 1, arm, 2);
        ctx.fillRect(r.x + r.w - 1, r.y - 1, 2, arm);
        ctx.fillRect(r.x - 1, r.y + r.h - 1, arm, 2);
        ctx.fillRect(r.x - 1, r.y + r.h + 1 - arm, 2, arm);
        ctx.fillRect(r.x + r.w + 1 - arm, r.y + r.h - 1, arm, 2);
        ctx.fillRect(r.x + r.w - 1, r.y + r.h + 1 - arm, 2, arm);
        if (isHov || state.showHints) {
          const tag = slide > 0.5 ? '✓ 钢门拉闸已开' : '◈ 扳下铁闸开门';
          ctx.save();
          try {
            ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
            const tw = Math.ceil(ctx.measureText(tag).width);
            const pw = tw + 12;
            const px0 = Math.min(TRAIN_W - pw - 4, Math.max(8, Math.round(r.x + r.w / 2 - pw / 2)));
            const py0 = r.y - 20;
            drawSteppedPill(ctx, px0, py0, pw, 15, 'rgba(10, 28, 26, 0.92)', '#34d399', 'rgba(167, 243, 208, 0.6)');
            ctx.fillStyle = '#a7f3d0';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(tag, px0 + Math.floor(pw / 2), py0 + 8);
          } finally {
            ctx.restore();
          }
        }
      }
    }
  }
}

// ============================================================================
// Carriage-Specific Koi-Density Scenes (0..5)
// ============================================================================

function drawHardSeatCarriage(ctx: CanvasRenderingContext2D, state: TrainRenderState, bob: number) {
  const t = state.time;
  const dawn = clamp01(state.endingDawnProgress);

  // 3 Riveted Exterior Windows
  drawExteriorWindow(ctx, 72, 76, 134, 92, t, dawn, { showGhostSign: true });
  drawExteriorWindow(ctx, 248, 76, 134, 92, t, dawn, { showGhostSign: false });
  drawExteriorWindow(ctx, 424, 76, 134, 92, t, dawn, { showGhostSign: true });

  // Overhead Fluorescent Tubes
  const tubeOn = !state.blackoutActive && state.flickerIntensity < 0.72;
  for (const lx of [150, 320, 490]) {
    bevelRect(ctx, lx - 32, 34, 64, 7, '#475569', '#0f172a');
    rect(ctx, lx - 28, 37, 56, 3, tubeOn ? '#e2f8ff' : '#334155');
    if (tubeOn) {
      const dim = 1 - state.flickerIntensity * 0.65;
      drawLightCone(ctx, lx, 40, 48, 150, 224, 200, 238, 255, 0.14 * dim);
    }
  }

  // Swaying leather hand-straps along brass rail
  const strapPositions = [110, 196, 286, 338, 412, 514];
  for (let i = 0; i < strapPositions.length; i++) {
    const sx = strapPositions[i];
    // K-03 Anomaly: strap #3 (x=338) sways counter-phase with eerie wider arc!
    const isAnomalyStrap = i === 3;
    const sway = isAnomalyStrap
      ? -Math.sin(t * 2.9) * 8
      : Math.sin(t * 2.1 + i * 0.5) * 3;
    const topY = 54 + bob;
    const endX = Math.round(sx + sway);
    const endY = topY + 26;
    // Leather strap stem
    ctx.strokeStyle = isAnomalyStrap ? '#7c2d12' : '#5c3a21';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, topY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    // Ring handle
    bevelRect(ctx, endX - 4, endY, 8, 9, isAnomalyStrap ? '#d97706' : '#cbd5e1', '#1e1b18');
    rect(ctx, endX - 2, endY + 2, 4, 5, '#0f172a');
  }

  // Helper for green vinyl bench seat with white scalloped lace headrest, upholstered armrest & recessed wainscoting
  const drawBench = (
    bx: number,
    seatNum: string,
    facingRight: boolean,
    isAnomaly44 = false
  ) => {
    const vinyl = isAnomaly44 ? '#1b4032' : '#255c44';
    const vinylHi = isAnomaly44 ? '#2b5947' : '#357a5c';
    const vinylShadow = isAnomaly44 ? '#102920' : '#143828';
    const backX = facingRight ? bx : bx + 26;
    const seatX = facingRight ? bx + 6 : bx + 2;

    // Recessed mahogany bench wainscoting panel behind & below seat back
    bevelRect(ctx, bx + 1, 206, 36, 58, '#4a2b1a', '#1b0f08');
    rect(ctx, bx + 4, 210, 30, 20, '#361e12');
    rect(ctx, bx + 5, 211, 28, 1, '#6b4226');
    rect(ctx, bx + 5, 229, 28, 1, '#24120a');
    rect(ctx, bx + 3, 244, 32, 18, '#2f190e');
    rect(ctx, bx + 5, 246, 28, 1, '#5c3621');

    // High tufted vinyl seat back
    bevelRect(ctx, backX, 178, 12, 66, vinyl, '#0d1f17');
    rect(ctx, backX + 2, 198, 8, 2, vinylShadow); // horizontal stitch crease
    rect(ctx, backX + 2, 214, 8, 2, vinylShadow);
    rect(ctx, backX + (facingRight ? 9 : 2), 197, 1, 42, vinylHi);

    // Scalloped white antimacassar lace headrest cover!
    rect(ctx, backX + 1, 179, 10, 16, '#ebe7db');
    for (let ly = 180; ly < 194; ly += 3) {
      px(ctx, backX + 3, ly, '#cbd5e1');
      px(ctx, backX + 7, ly + 1, '#cbd5e1');
    }
    for (let lx = backX + 1; lx < backX + 11; lx += 2) {
      px(ctx, lx, 195, '#ebe7db');
    }

    // Thick upholstered seat cushion with stitch tufts & underside cast shadow
    rect(ctx, seatX + 1, 244, 28, 4, 'rgba(8, 6, 6, 0.55)');
    bevelRect(ctx, seatX, 231, 30, 13, vinyl, '#0d1f17');
    rect(ctx, seatX + 2, 233, 26, 2, vinylHi);
    rect(ctx, seatX + 10, 236, 2, 2, vinylShadow);
    rect(ctx, seatX + 20, 236, 2, 2, vinylShadow);

    // Turned mahogany legs + forged iron side bracket + upholstered vinyl-and-walnut armrest
    bevelRect(ctx, bx + 4, 244, 5, 24, '#3b2416', '#160c07');
    bevelRect(ctx, bx + 29, 244, 5, 24, '#3b2416', '#160c07');
    rect(ctx, bx + 5, 224, 3, 20, '#334155'); // iron armrest post
    rect(ctx, bx + 28, 224, 3, 20, '#334155');
    bevelRect(ctx, bx + 4, 219, 29, 6, '#6b4226', '#24140a'); // sculpted walnut armrest rail
    rect(ctx, bx + 7, 220, 22, 3, vinyl); // padded vinyl bolster inset
    rect(ctx, bx + 8, 220, 20, 1, vinylHi);
    px(ctx, bx + 6, 222, '#d4a64a'); // brass armrest stud
    px(ctx, bx + 30, 222, '#d4a64a');

    // Brass seat tag plaque above seat
    bevelRect(ctx, backX - 2, 164, 18, 11, isAnomaly44 ? '#7f1d1d' : '#a87e34', '#1c1208');
    ctx.fillStyle = isAnomaly44 ? '#fecaca' : '#fef3c7';
    ctx.font = 'bold 8px monospace';
    ctx.fillText(seatNum, backX + 2, 172);
  };

  // Group 1: Seats #11 & #12 with tea table, enamel mug & crumpled note
  drawBench(124, '11', true);
  drawBench(204, '12', false);
  // Small window tea table between 11 & 12
  bevelRect(ctx, 166, 214, 38, 6, '#7c4d2b', '#26150a');
  rect(ctx, 183, 220, 4, 48, '#334155');
  rect(ctx, 175, 265, 20, 3, '#1e293b');
  // Enamel railway mug
  bevelRect(ctx, 176, 202, 11, 12, '#e2e8f0', '#1e293b');
  rect(ctx, 177, 204, 9, 2, '#1d4ed8');
  rect(ctx, 187, 205, 3, 6, '#cbd5e1');
  // Crumpled pencil note peeking out under mug
  rect(ctx, 188, 210, 12, 4, '#fef3c7');
  px(ctx, 191, 211, '#78350f');
  px(ctx, 195, 212, '#78350f');

  // Group 2: Seats #23 & #24 + Center Window Tea Table with Stalled 00:04 Brass Pocketwatch!
  drawBench(284, '23', true);
  drawBench(364, '24', false);
  bevelRect(ctx, 326, 214, 38, 6, '#7c4d2b', '#26150a');
  rect(ctx, 343, 220, 4, 48, '#334155');
  rect(ctx, 335, 265, 20, 3, '#1e293b');
  // Antique brass K404 Pocketwatch frozen at 00:04 (triggers k404_pocketwatch_rewind!)
  bevelRect(ctx, 338, 202, 14, 12, '#d4a64a', '#451a03');
  rect(ctx, 340, 204, 10, 8, '#fefce8');
  rect(ctx, 344, 205, 1, 4, '#dc2626'); // frozen minute hand
  rect(ctx, 345, 207, 3, 1, '#0f172a'); // frozen hour hand
  rect(ctx, 343, 200, 4, 2, '#facc15'); // crown ring
  // Gleaming gold chain draped off table corner
  px(ctx, 352, 210, '#eab308');
  px(ctx, 354, 212, '#facc15');
  px(ctx, 355, 215, '#ca8a04');
  const watchGlint = 0.45 + 0.45 * Math.sin(t * 4.2);
  drawLayeredGlow(ctx, 345, 208, 14, 11, 250, 204, 21, 0.24 * watchGlint, 3);

  // Side Tea Table beside Seat #44 (safe clue prop for seat44_note, separated from taboo Seat 44!)
  bevelRect(ctx, 412, 214, 36, 6, '#7c4d2b', '#26150a');
  rect(ctx, 428, 220, 4, 48, '#334155');
  rect(ctx, 420, 265, 20, 3, '#1e293b');
  bevelRect(ctx, 418, 202, 10, 12, '#e2e8f0', '#1e293b');
  rect(ctx, 419, 204, 8, 2, '#1d4ed8');
  // Peeking yellow pencil warning note beneath enamel mug
  rect(ctx, 429, 210, 14, 4, '#fef08a');
  px(ctx, 432, 211, '#78350f');
  px(ctx, 437, 212, '#991b1b');

  // Group 3: Taboo Trap ① — Eerie Ghost Seat #44 (x≈466, y≈212, red 44 headrest!)
  drawBench(458, '44', false, true);
  // Dark dried crimson stain & warning tint across Seat 44 white headrest
  rect(ctx, 486, 182, 6, 4, '#7f1d1d');
  rect(ctx, 488, 186, 3, 5, '#450a0a');
  drawLayeredGlow(ctx, 491, 170, 16, 10, 225, 29, 72, 0.22 + 0.12 * Math.sin(t * 3.4), 3);
  const ghostAlpha = 0.28 + state.flickerIntensity * 0.28 + (state.san < 55 ? 0.14 : 0);
  const ghostShift = Math.sin(t * 1.4) * 1.5;
  // Subtle seated extra shadow on seat #44
  ctx.fillStyle = `rgba(10, 14, 22, ${ghostAlpha.toFixed(2)})`;
  ctx.fillRect(Math.round(472 + ghostShift), 184, 12, 14); // head shadow
  ctx.fillRect(Math.round(466 + ghostShift), 199, 22, 34); // torso shadow
  // Double shadow cast onto floor beneath seat #44
  ctx.fillStyle = `rgba(6, 10, 16, ${(ghostAlpha * 1.15).toFixed(2)})`;
  ctx.fillRect(450, 266, 48, 7);

  if (state.hoveredSpecialId === 'taboo_seat44' || state.showHints) {
    const isHov = state.hoveredSpecialId === 'taboo_seat44';
    const r = TRAIN_SPECIAL_RECTS.taboo_seat44;
    const arm = 6;
    ctx.fillStyle = isHov ? '#fb7185' : 'rgba(225, 29, 72, 0.72)';
    ctx.fillRect(r.x - 1, r.y - 1, arm, 2);
    ctx.fillRect(r.x - 1, r.y - 1, 2, arm);
    ctx.fillRect(r.x + r.w + 1 - arm, r.y - 1, arm, 2);
    ctx.fillRect(r.x + r.w - 1, r.y - 1, 2, arm);
    ctx.fillRect(r.x - 1, r.y + r.h - 1, arm, 2);
    ctx.fillRect(r.x - 1, r.y + r.h + 1 - arm, 2, arm);
    ctx.fillRect(r.x + r.w + 1 - arm, r.y + r.h - 1, arm, 2);
    ctx.fillRect(r.x + r.w - 1, r.y + r.h + 1 - arm, 2, arm);
    if (isHov || state.showHints) {
      const tag = '[!] 44号禁忌空座';
      ctx.save();
      try {
        ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
        const tw = Math.ceil(ctx.measureText(tag).width);
        const pw = tw + 12;
        const px0 = Math.min(TRAIN_W - pw - 6, Math.max(8, Math.round(r.x + r.w / 2 - pw / 2)));
        const py0 = r.y - 20;
        drawSteppedPill(ctx, px0, py0, pw, 15, 'rgba(38, 6, 16, 0.92)', '#e11d48', 'rgba(253, 164, 175, 0.6)');
        ctx.fillStyle = '#fecdd3';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, px0 + Math.floor(pw / 2), py0 + 8);
      } finally {
        ctx.restore();
      }
    }
  }
}

function drawDiningCarriage(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  const t = state.time;
  const dawn = clamp01(state.endingDawnProgress);

  // Brass-trimmed panoramic dining windows
  drawExteriorWindow(ctx, 226, 76, 146, 92, t, dawn, { brassTrim: true, showGhostSign: false });
  drawExteriorWindow(ctx, 412, 76, 146, 92, t, dawn, { brassTrim: true, showGhostSign: true });

  // Wall brass sconces with warm amber cones
  for (const sx of [96, 392]) {
    bevelRect(ctx, sx - 4, 114, 8, 16, '#b88d42', '#2b1b0a');
    rect(ctx, sx - 3, 108, 6, 7, '#fef08a');
    if (!state.blackoutActive) {
      drawLayeredGlow(ctx, sx, 112, 26, 22, 251, 191, 36, 0.24, 4);
    }
  }

  // Framed Chalkboard Menu (x = 122..198)
  bevelRect(ctx, 122, 108, 78, 86, '#5c3a21', '#1c1008');
  rect(ctx, 127, 113, 68, 76, '#1b2b24');
  // Chalk header & prices
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 8px monospace';
  ctx.fillText('夜宵价目', 142, 125);
  rect(ctx, 132, 129, 58, 1, '#94a3b8');
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '8px monospace';
  ctx.fillText('素面  12元', 134, 144);
  ctx.fillText('热茶   4元', 134, 158);
  // Eerie unpriced red braised pork line
  ctx.fillStyle = '#fca5a5';
  ctx.fillText('红烧肉  ??', 134, 174);
  // Tiny chalk stick on ledge
  rect(ctx, 134, 190, 9, 2, '#f8fafc');

  // Burgundy dining booth & checkered tablecloth (x = 244..364)
  bevelRect(ctx, 240, 178, 18, 84, '#6b1c26', '#24090d');
  bevelRect(ctx, 354, 178, 18, 84, '#6b1c26', '#24090d');
  // Tufted booth cushion highlights
  for (let by = 188; by < 248; by += 14) {
    px(ctx, 248, by, '#992b3a');
    px(ctx, 362, by, '#992b3a');
  }
  // Table pedestal
  rect(ctx, 303, 226, 6, 42, '#2d1c14');
  rect(ctx, 291, 265, 30, 4, '#2d1c14');
  // Red-white checkered tablecloth (4x4 micro-pixel squares!)
  const tx = 262;
  const ty = 208;
  const tw = 88;
  const th = 22;
  bevelRect(ctx, tx - 1, ty - 1, tw + 2, th + 2, '#e2e8f0', '#2b1316');
  for (let cy = 0; cy < th; cy += 4) {
    for (let cx = 0; cx < tw; cx += 4) {
      const red = (Math.floor(cx / 4) + Math.floor(cy / 4)) % 2 === 0;
      rect(ctx, tx + cx, ty + cy, Math.min(4, tw - cx), Math.min(4, th - cy), red ? '#b91c1c' : '#f8fafc');
    }
  }
  // Brass table lamp with green shade
  rect(ctx, 278, 194, 4, 14, '#c89b4b');
  bevelRect(ctx, 272, 186, 16, 9, '#15803d', '#0c2b16');
  rect(ctx, 275, 195, 10, 2, '#fef08a');
  if (!state.blackoutActive) {
    drawLightCone(ctx, 280, 196, 10, 56, 46, 253, 224, 130, 0.24);
  }
  // Steaming Noodle Bowl
  bevelRect(ctx, 314, 199, 20, 10, '#f1f5f9', '#1e293b');
  rect(ctx, 316, 201, 16, 2, '#3b82f6'); // blue porcelain rim
  rect(ctx, 318, 198, 12, 2, '#fde68a'); // noodles
  // Chopsticks
  rect(ctx, 326, 197, 13, 1, '#92400e');
  // Animated rising pixel steam puffs
  for (let s = 0; s < 3; s++) {
    const rise = ((t * 14 + s * 6) % 16);
    const sx = 320 + s * 4 + Math.round(Math.sin(t * 2.5 + s) * 2);
    const sy = 195 - rise;
    const sa = Math.max(0, 0.55 - rise / 26);
    ctx.fillStyle = `rgba(241, 245, 249, ${sa.toFixed(2)})`;
    ctx.fillRect(sx, Math.round(sy), 2, 2);
  }

  // --- Dining Service Pedestal (Unified Cast mode) OR Legacy Owl Steward & Cart (when state.stewardX !== null) ---
  if (state.stewardX !== null) {
    const stX = Math.round(state.stewardX);
    const fake = state.stewardIsFake;
    const baseY = TRAIN_FLOOR_Y;

    // Ground shadow cue! Real steward has crisp shadow; Fake steward has NO shadow!
    if (!fake) {
      ctx.fillStyle = 'rgba(12, 8, 8, 0.42)';
      ctx.fillRect(stX - 30, baseY - 3, 62, 6);
      ctx.fillRect(stX - 24, baseY - 5, 50, 10);
    }

    // Brass serving cart (left side of steward)
    const cartX = stX - 28;
    bevelRect(ctx, cartX, baseY - 40, 34, 5, '#d4a64a', '#2b1c08'); // top tray
    bevelRect(ctx, cartX + 2, baseY - 22, 30, 4, '#b88d42', '#2b1c08'); // lower tray
    rect(ctx, cartX + 3, baseY - 36, 3, 28, '#9a7234');
    rect(ctx, cartX + 28, baseY - 36, 3, 28, '#9a7234');
    // Cart wheels
    bevelRect(ctx, cartX + 2, baseY - 9, 8, 8, '#475569', '#0f172a');
    bevelRect(ctx, cartX + 24, baseY - 9, 8, 8, '#475569', '#0f172a');
    // Covered silver/copper cloche dish
    bevelRect(ctx, cartX + 6, baseY - 50, 22, 10, fake ? '#b8735b' : '#cbd5e1', '#1e293b');
    rect(ctx, cartX + 15, baseY - 53, 4, 3, '#eab308');
    if (fake) {
      // Subtle crimson wisp leaking under fake cloche
      const wy = baseY - 52 - ((t * 10) % 10);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.42)';
      ctx.fillRect(cartX + 10, Math.round(wy), 3, 2);
      ctx.fillRect(cartX + 20, Math.round(wy - 3), 2, 2);
    }

    // Legacy Owl Steward Sprite
    const ox = stX + 16;
    const oy = baseY;
    const swayY = Math.round(Math.sin(t * 2.2) * 1);
    rect(ctx, ox - 5, oy - 12, 4, 12, '#1e293b');
    rect(ctx, ox + 2, oy - 12, 4, 12, '#1e293b');
    bevelRect(ctx, ox - 10, oy - 38 + swayY, 21, 27, '#1e3a5f', '#0b1424');
    rect(ctx, ox - 3, oy - 37 + swayY, 7, 10, '#f1f5f9');
    rect(ctx, ox - 4, oy - 36 + swayY, 9, 3, '#991b1b');
    bevelRect(ctx, ox - 14, oy - 34 + swayY, 6, 14, '#5c4636', '#1e1510');
    const badgeHex = fake ? '#dc2626' : '#facc15';
    rect(ctx, ox + 3, oy - 32 + swayY, 5, 5, badgeHex);
    px(ctx, ox + 4, oy - 31 + swayY, fake ? '#fca5a5' : '#fef9c3');
    if (fake) {
      drawLayeredGlow(ctx, ox + 5, oy - 30 + swayY, 9, 9, 220, 38, 38, 0.25, 2);
    } else {
      drawLayeredGlow(ctx, ox + 5, oy - 30 + swayY, 9, 9, 250, 204, 21, 0.25, 2);
    }
    bevelRect(ctx, ox - 10, oy - 58 + swayY, 21, 20, '#7c5d44', '#261a11');
    rect(ctx, ox - 11, oy - 62 + swayY, 5, 6, '#5c4330');
    rect(ctx, ox + 7, oy - 62 + swayY, 5, 6, '#5c4330');
    rect(ctx, ox - 8, oy - 54 + swayY, 17, 11, '#d6c3a5');
    rect(ctx, ox - 6, oy - 52 + swayY, 4, 4, fake ? '#ef4444' : '#f59e0b');
    rect(ctx, ox + 3, oy - 52 + swayY, 4, 4, fake ? '#ef4444' : '#f59e0b');
    px(ctx, ox - 5, oy - 51 + swayY, '#0f172a');
    px(ctx, ox + 4, oy - 51 + swayY, '#0f172a');
    rect(ctx, ox - 1, oy - 48 + swayY, 3, 3, '#d97706');
    bevelRect(ctx, ox - 7, oy - 64 + swayY, 15, 6, '#1e3a5f', '#0b1424');
    rect(ctx, ox - 5, oy - 60 + swayY, 11, 1, '#eab308');
  } else {
    // Sleek brass-trimmed service bell stand for `service_bell` (no legacy boxy steward overlapping unified cast!)
    const bellStandX = 426;
    const baseY = TRAIN_FLOOR_Y;
    bevelRect(ctx, bellStandX, baseY - 38, 34, 5, '#6b3e24', '#1d1008');
    bevelRect(ctx, bellStandX + 3, baseY - 33, 28, 31, '#4a2917', '#1a0e07');
    rect(ctx, bellStandX + 6, baseY - 28, 22, 18, '#341c10');
    rect(ctx, bellStandX + 7, baseY - 27, 20, 1, '#8c5634');
    // Gleaming brass service counter bell atop stand
    bevelRect(ctx, bellStandX + 10, baseY - 45, 14, 7, '#d4a64a', '#2b1c08');
    rect(ctx, bellStandX + 13, baseY - 47, 8, 2, '#facc15');
    rect(ctx, bellStandX + 16, baseY - 49, 2, 2, '#fef08a');
    px(ctx, bellStandX + 13, baseY - 43, '#fef9c3');
  }
}

function drawSleeperCarriage(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  const t = state.time;
  const dawn = clamp01(state.endingDawnProgress);

  // One moonlit berth window on the left
  drawExteriorWindow(ctx, 64, 78, 128, 86, t, dawn, { brassTrim: true, showGhostSign: false });

  // --- Left Lower Bunk with carved frame, folded wool blanket & fading ticket (x = 64..206) ---
  bevelRect(ctx, 64, 178, 142, 86, '#4b2d1f', '#1c0f09');
  // Recessed timber headboard paneling
  rect(ctx, 70, 184, 130, 28, '#382015');
  rect(ctx, 72, 185, 126, 1, '#633c29');
  // Mattress sheet & plump striped railway pillow
  bevelRect(ctx, 70, 224, 130, 18, '#e2e8f0', '#334155');
  bevelRect(ctx, 74, 212, 30, 14, '#f8fafc', '#475569');
  rect(ctx, 78, 216, 22, 2, '#cbd5e1');
  rect(ctx, 78, 220, 22, 1, '#94a3b8');
  // Neatly folded railway wool blanket with turned-back cream cuff & woven heather stripes
  bevelRect(ctx, 110, 218, 90, 26, '#2d535c', '#13262b');
  bevelRect(ctx, 110, 218, 14, 26, '#e5dfd2', '#334155'); // turned-back top sheet cuff
  rect(ctx, 124, 220, 2, 22, '#13262b'); // crisp fold shadow
  for (let wy = 224; wy <= 238; wy += 5) {
    rect(ctx, 128, wy, 68, 2, wy === 229 ? '#b88d42' : '#3d6f7a'); // woven gold & teal wool stripes
  }
  rect(ctx, 128, 232, 68, 1, '#1e3c44'); // blanket crease
  // Carved wood marks + tucked ticket clue
  rect(ctx, 134, 190, 22, 10, '#2e1910');
  rect(ctx, 137, 193, 15, 1, '#d6b88e');
  rect(ctx, 139, 196, 11, 1, '#d6b88e');
  rect(ctx, 162, 216, 9, 6, '#fde68a'); // fading ticket

  // --- Center Double Bunk Shelter with Folded Wool Blankets & Striped Cotton Curtains (x = 248..388) ---
  bevelRect(ctx, 248, 72, 140, 194, '#44281b', '#170d08');
  // Upper bunk platform + folded wool blanket & pillow
  bevelRect(ctx, 254, 154, 128, 10, '#5a3625', '#1d100a');
  bevelRect(ctx, 260, 138, 116, 16, '#2a4d57', '#13262b');
  bevelRect(ctx, 264, 132, 24, 10, '#f1f5f9', '#475569'); // upper pillow
  bevelRect(ctx, 296, 136, 76, 18, '#365e69', '#13262b'); // folded upper wool blanket
  rect(ctx, 296, 136, 10, 18, '#e5dfd2'); // turned cuff
  rect(ctx, 308, 142, 60, 2, '#c89b4b'); // wool stripe
  rect(ctx, 308, 147, 60, 2, '#214049');
  // Lower bunk mattress + folded burgundy-teal wool blanket & pillow
  bevelRect(ctx, 256, 232, 124, 22, '#334e59', '#142329');
  bevelRect(ctx, 262, 220, 26, 13, '#e2e8f0', '#475569');
  bevelRect(ctx, 294, 228, 82, 24, '#274652', '#102026');
  rect(ctx, 294, 228, 11, 24, '#e5dfd2');
  rect(ctx, 307, 235, 65, 2, '#b88d42');
  rect(ctx, 307, 241, 65, 2, '#3c6775');

  // Bedside warm reading lamp inside berth
  bevelRect(ctx, 356, 186, 12, 10, '#b88d42', '#261808');
  rect(ctx, 358, 195, 8, 3, '#fde047');
  if (!state.blackoutActive) {
    drawLightCone(ctx, 362, 198, 10, 52, 46, 251, 191, 36, 0.24);
  }

  // Proper Forged Iron Bunk Climbing Ladder (top hooks, flanged mounts, shaded rails & knurled rungs)
  // Cast ladder shadow on bunk frame
  ctx.fillStyle = 'rgba(10, 8, 12, 0.42)';
  ctx.fillRect(373, 126, 18, 140);
  // Curved top anchor hooks gripping upper bunk rail
  bevelRect(ctx, 368, 118, 8, 9, '#64748b', '#0f172a');
  bevelRect(ctx, 381, 118, 8, 9, '#64748b', '#0f172a');
  rect(ctx, 370, 120, 4, 2, '#e2e8f0');
  rect(ctx, 383, 120, 4, 2, '#e2e8f0');
  // Twin forged iron side rails with specular metallic edge
  bevelRect(ctx, 370, 124, 5, 142, '#475569', '#0f172a');
  bevelRect(ctx, 383, 124, 5, 142, '#475569', '#0f172a');
  rect(ctx, 371, 126, 1, 138, '#cbd5e1');
  rect(ctx, 384, 126, 1, 138, '#cbd5e1');
  // Rubberized floor feet
  rect(ctx, 369, 263, 7, 3, '#1e293b');
  rect(ctx, 382, 263, 7, 3, '#1e293b');
  // Flat-bar knurled steel rungs with mounting bolts & underside shadow
  for (let ly = 138; ly < 258; ly += 18) {
    rect(ctx, 374, ly + 4, 10, 2, 'rgba(8, 10, 16, 0.5)');
    bevelRect(ctx, 371, ly, 16, 4, '#94a3b8', '#0f172a');
    rect(ctx, 373, ly + 1, 12, 1, '#e2e8f0');
    px(ctx, 372, ly + 1, '#334155');
    px(ctx, 385, ly + 1, '#334155');
  }

  // Curtain rod
  rect(ctx, 252, 166, 124, 3, '#c89b4b');

  // Striped Cotton Curtains (Drawn closed when player hides; parted otherwise!)
  const drawStripedCurtain = (cx: number, cw: number) => {
    bevelRect(ctx, cx, 168, cw, 92, '#d8d2c3', '#231f1a');
    for (let sx = cx + 2; sx < cx + cw - 2; sx += 6) {
      rect(ctx, sx, 170, 3, 88, '#2d4759'); // vintage navy stripe
      rect(ctx, sx + 3, 170, 1, 88, '#bab2a0'); // stitched fold shadow
    }
    // Brass curtain rings
    for (let rx = cx + 3; rx < cx + cw - 3; rx += 9) {
      rect(ctx, rx, 165, 3, 4, '#eab308');
    }
  };

  if (state.hiding) {
    drawStripedCurtain(254, 60);
    drawStripedCurtain(314, 60);
    // Tiny dark breathing slit in middle showing player safely hidden inside
    rect(ctx, 313, 172, 2, 84, '#0f172a');
  } else {
    drawStripedCurtain(254, 24);
    drawStripedCurtain(348, 24);
  }

  // --- Frosted Glass Corridor Check-In Door (x = 424..506) ---
  bevelRect(ctx, 424, 128, 82, 138, '#4a2d1e', '#160c07');
  // Frosted glass upper panel
  bevelRect(ctx, 434, 138, 62, 68, '#8fa7b3', '#1e293b');
  // Dim blue corridor silhouette behind frosted glass
  rect(ctx, 440, 144, 50, 56, '#647d8c');
  // Frosted diamond etch pattern
  for (let fy = 148; fy < 196; fy += 12) {
    for (let fx = 444; fx < 488; fx += 12) {
      px(ctx, fx, fy, '#cbd5e1');
      px(ctx, fx + 1, fy + 1, '#e2e8f0');
    }
  }
  // Brass sliding handle
  bevelRect(ctx, 432, 214, 8, 24, '#caa04f', '#241707');

  // Knocking ripple rings when knocking/flicker active!
  if (state.flickerIntensity > 0.18) {
    const pulse = (((t * 2.6) % 1) + 1) % 1;
    const rad = Math.max(1, Math.round(8 + pulse * 26));
    const alpha = (1 - pulse) * 0.55;
    ctx.strokeStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(465, 172, rad, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawFakeEmergencyBrakeWallUnit(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  const t = state.time;
  const dawn = clamp01(state.endingDawnProgress);
  if (dawn > 0.85) return;

  // Taboo Trap ②: Glowing crimson fake emergency brake pull-handle synced 1:1 to TRAIN_SPECIAL_RECTS.taboo_fake_brake
  const bx = TRAIN_SPECIAL_RECTS.taboo_fake_brake.x + 3;
  const by = TRAIN_SPECIAL_RECTS.taboo_fake_brake.y + 4;
  const pulse = 0.55 + 0.45 * Math.sin(t * 4.8);

  // Dark steel wall box + crimson-black hazard trim
  bevelRect(ctx, bx, by, 28, 40, '#272026', '#090608');
  rect(ctx, bx + 2, by + 2, 24, 36, '#140c12');
  for (let sx = bx + 2; sx < bx + 24; sx += 6) {
    rect(ctx, sx, by + 2, 3, 3, '#991b1b');
    rect(ctx, sx, by + 35, 3, 3, '#991b1b');
  }
  // Pulsing crimson alarm indicator LED
  rect(ctx, bx + 11, by + 7, 6, 4, pulse > 0.6 ? '#ef4444' : '#7f1d1d');
  rect(ctx, bx + 13, by + 8, 2, 2, '#fecaca');
  drawLayeredGlow(ctx, bx + 14, by + 16, 20, 18, 225, 29, 72, 0.26 * pulse, 4);

  // Vertical recessed pull slot & glowing crimson T-handle
  rect(ctx, bx + 12, by + 13, 4, 18, '#050307');
  rect(ctx, bx + 13, by + 14, 2, 10, '#cbd5e1');
  bevelRect(ctx, bx + 6, by + 21, 16, 7, '#dc2626', '#450a0a');
  rect(ctx, bx + 8, by + 22, 12, 2, '#fca5a5');

  if (state.hoveredSpecialId === 'taboo_fake_brake' || state.showHints) {
    const isHov = state.hoveredSpecialId === 'taboo_fake_brake';
    const r = TRAIN_SPECIAL_RECTS.taboo_fake_brake;
    const arm = 6;
    ctx.fillStyle = isHov ? '#fb7185' : 'rgba(239, 68, 68, 0.78)';
    ctx.fillRect(r.x - 1, r.y - 1, arm, 2);
    ctx.fillRect(r.x - 1, r.y - 1, 2, arm);
    ctx.fillRect(r.x + r.w + 1 - arm, r.y - 1, arm, 2);
    ctx.fillRect(r.x + r.w - 1, r.y - 1, 2, arm);
    ctx.fillRect(r.x - 1, r.y + r.h - 1, arm, 2);
    ctx.fillRect(r.x - 1, r.y + r.h + 1 - arm, 2, arm);
    ctx.fillRect(r.x + r.w + 1 - arm, r.y + r.h - 1, arm, 2);
    ctx.fillRect(r.x + r.w - 1, r.y + r.h + 1 - arm, 2, arm);
    if (isHov || state.showHints) {
      const tag = '[!] 猩红紧急拉闸';
      ctx.save();
      try {
        ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
        const tw = Math.ceil(ctx.measureText(tag).width);
        const pw = tw + 12;
        const px0 = Math.min(TRAIN_W - pw - 6, Math.max(8, Math.round(r.x + r.w / 2 - pw / 2)));
        const py0 = r.y - 20;
        drawSteppedPill(ctx, px0, py0, pw, 15, 'rgba(38, 6, 16, 0.92)', '#ef4444', 'rgba(254, 202, 202, 0.65)');
        ctx.fillStyle = '#fecaca';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, px0 + Math.floor(pw / 2), py0 + 8);
      } finally {
        ctx.restore();
      }
    }
  }
}

function drawWashroomCarriage(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  const t = state.time;
  const dawn = clamp01(state.endingDawnProgress);

  // Frosted Window with scratched warning (x = 96..200)
  drawExteriorWindow(ctx, 96, 86, 104, 86, t, dawn, {
    frameColor: '#3f5750',
    frostAmount: 0.92,
  });

  // Taboo Trap ②: Fake crimson emergency brake pull-handle mounted on upper wall (x≈218, y≈154)
  drawFakeEmergencyBrakeWallUnit(ctx, state);

  // Overhead caged damp corridor lamp
  bevelRect(ctx, 304, 34, 34, 9, '#475569', '#0f172a');
  const lampOn = !state.blackoutActive && state.flickerIntensity < 0.7;
  rect(ctx, 310, 41, 22, 4, lampOn ? '#d9f9ec' : '#334155');
  if (lampOn) {
    drawLightCone(ctx, 321, 44, 24, 176, 220, 196, 242, 230, 0.15 * (1 - state.flickerIntensity * 0.6));
  }

  // --- Riveted Copper Washbasin & Gooseneck Faucet (x = 258..330) ---
  // Cast iron drain pipe
  rect(ctx, 290, 226, 8, 38, '#334155');
  rect(ctx, 292, 226, 2, 38, '#64748b');
  // Hammered copper basin
  bevelRect(ctx, 260, 206, 68, 22, '#9a5838', '#2b150b');
  rect(ctx, 265, 208, 58, 6, state.faucetRed ? '#5c191e' : '#3e6268'); // water pool inside basin
  drawRivetStrip(ctx, 265, 223, 6, 11, 0, '#e3a57e', '#3a1d10');
  // Brass soap dish with hidden note glint
  bevelRect(ctx, 262, 199, 14, 6, '#c89b4b', '#2b1c08');
  rect(ctx, 265, 197, 8, 3, '#f1f5f9');
  // Curved brass gooseneck faucet
  rect(ctx, 292, 184, 5, 22, '#c89b4b');
  rect(ctx, 292, 182, 14, 4, '#d9b15f');
  rect(ctx, 303, 184, 4, 8, '#b88d42');
  // Valve wheel (red-tinted if dripping red)
  bevelRect(ctx, 286, 196, 8, 6, state.faucetRed ? '#dc2626' : '#64748b', '#1e1b18');

  // Animated water / crimson-red droplets
  const dropPhase = (t * 2.1) % 1;
  const dropY = Math.round(192 + dropPhase * 16);
  const dropColor = state.faucetRed ? '#dc2626' : '#7dd3fc';
  const dropHi = state.faucetRed ? '#fca5a5' : '#e0f2fe';
  rect(ctx, 304, dropY, 2, 4, dropColor);
  px(ctx, 304, dropY, dropHi);
  if (state.faucetRed) {
    // Crimson splash pixel on basin rim
    rect(ctx, 299, 209, 11, 2, '#991b1b');
    drawLayeredGlow(ctx, 305, 204, 16, 12, 220, 38, 38, 0.18, 3);
  }

  // --- Brass-Framed Copper Mirror with LIVE Delayed Pixel Reflection (x = 374..450) ---
  const mx = 374;
  const my = 108;
  const mw = 76;
  const mh = 104;
  // Ornate brass frame with rivets
  bevelRect(ctx, mx, my, mw, mh, '#a67b37', '#261808');
  bevelRect(ctx, mx + 3, my + 3, mw - 6, mh - 6, '#c89b4b', '#3b260c');
  drawRivetStrip(ctx, mx + 8, my + 2, 4, 18, 0, '#fef08a', '#3b260c');

  const gx = mx + 6;
  const gy = my + 6;
  const gw = mw - 12;
  const gh = mh - 12;

  ctx.save();
  try {
  ctx.beginPath();
  ctx.rect(gx, gy, gw, gh);
  ctx.closePath();
  ctx.clip();

  // Tarnished copper-teal mirror backdrop
  rect(ctx, gx, gy, gw, gh, '#2c423f');
  rect(ctx, gx, gy, gw, 26, '#395450');
  // Faint reflected opposite tiles
  for (let ty = gy; ty < gy + gh; ty += 12) {
    rect(ctx, gx, ty, gw, 1, 'rgba(180, 210, 200, 0.12)');
  }

  // LIVE Pixel Reflection of the Player!
  const mirrorCenterX = mx + mw / 2;
  const relX = state.playerX - mirrorCenterX;
  if (Math.abs(relX) < 130) {
    // Subtle eerie delay lag & tilt when flickering or low SAN (zero jumpscare!)
    const eerieLag =
      state.flickerIntensity > 0.12 || state.san < 58
        ? Math.sin(t * 1.9) * 6 + (state.walking ? (state.facing === 'right' ? -7 : 7) : 0)
        : 0;
    const reflX = mirrorCenterX + relX * 0.55 + eerieLag;
    const reflY = gy + gh + 14;
    const phase = state.walking ? Math.floor((t * 1000) / 150) % 4 : 0;
    const sprite = getCharacterSpriteCanvas(state.character, phase, false);
    const drawW = 36;
    const drawH = 48;

    ctx.save();
    try {
      ctx.globalAlpha = 0.72;
      ctx.imageSmoothingEnabled = false;
      // Slight uncanny tilt during flicker
      if (state.flickerIntensity > 0.15 || state.san < 50) {
        ctx.translate(Math.round(reflX), Math.round(reflY - drawH / 2));
        ctx.rotate(Math.sin(t * 1.5) * 0.075);
        ctx.translate(-Math.round(reflX), -Math.round(reflY - drawH / 2));
      }
      // Mirror reflection faces opposite or eerily stares back during flicker
      const mirrorFlip = state.facing === 'right';
      const drewNb3Refl =
        state.character.mode !== 'imageSprite' &&
        drawNb3Sprite(ctx, resolvePlayerNb3SpriteId(state.character), reflX, reflY - 2, {
          facing: mirrorFlip ? 'left' : 'right',
          moving: state.walking,
          timeMs: t * 1000,
          scale: 1.0,
          drawShadow: false,
          alpha: 0.72,
          entityKey: 'train_mirror_refl',
          characterConfig: state.character,
        });

      if (!drewNb3Refl && sprite.width > 0 && sprite.height > 0) {
        if (mirrorFlip) {
          ctx.translate(Math.round(reflX + drawW / 2), Math.round(reflY - drawH));
          ctx.scale(-1, 1);
          ctx.drawImage(sprite, 0, 0, drawW, drawH);
        } else {
          ctx.drawImage(sprite, Math.round(reflX - drawW / 2), Math.round(reflY - drawH), drawW, drawH);
        }
      }
    } finally {
      ctx.restore();
    }
  }

  // Aged mirror glass sheen & subtle patina overlay
  ctx.fillStyle = 'rgba(72, 118, 108, 0.24)';
  ctx.fillRect(gx, gy, gw, gh);
  ctx.fillStyle = 'rgba(226, 245, 240, 0.14)';
  ctx.fillRect(gx + 6, gy + 4, 3, gh - 12);
  ctx.fillRect(gx + 12, gy + 10, 1, gh - 26);
  } finally {
    ctx.restore();
  }
}

function drawLuggageCarriage(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  const t = state.time;
  const dawn = clamp01(state.endingDawnProgress);

  // High barred luggage-car windows
  drawExteriorWindow(ctx, 84, 72, 112, 54, t, dawn, { frameColor: '#363f38' });
  drawExteriorWindow(ctx, 266, 72, 112, 54, t, dawn, { frameColor: '#363f38' });
  drawExteriorWindow(ctx, 444, 72, 112, 54, t, dawn, { frameColor: '#363f38' });
  // Protective vertical iron bars over luggage windows
  for (const wx of [84, 266, 444]) {
    for (let bx = wx + 22; bx < wx + 100; bx += 22) {
      rect(ctx, bx, 76, 2, 46, '#1c221e');
    }
  }

  // Taboo Trap ②: Glowing crimson fake emergency brake pull-handle on upper wall (x≈218, y≈154)
  drawFakeEmergencyBrakeWallUnit(ctx, state);

  // Overhead caged industrial bulbs (dim)
  for (const bx of [174, 424]) {
    rect(ctx, bx - 1, 40, 2, 10, '#475569');
    bevelRect(ctx, bx - 6, 50, 12, 10, '#64748b', '#0f172a');
    if (!state.blackoutActive) {
      rect(ctx, bx - 3, 53, 6, 4, '#fef08a');
      drawLayeredGlow(ctx, bx, 56, 28, 22, 253, 224, 130, 0.18, 3);
    }
  }

  // --- K404 Canvas Mail Sacks (x = 76..136) ---
  bevelRect(ctx, 78, 212, 34, 52, '#9e9278', '#2a241b');
  bevelRect(ctx, 106, 224, 30, 40, '#8c8067', '#2a241b');
  rect(ctx, 86, 206, 18, 7, '#b0a388'); // tied sack neck
  rect(ctx, 85, 212, 20, 2, '#5c3a21'); // hemp twine
  ctx.fillStyle = '#3b2416';
  ctx.font = 'bold 7px monospace';
  ctx.fillText('K404', 84, 236);
  ctx.fillText('邮', 91, 248);

  // --- Stacked Vintage Leather Suitcases Shelter (x = 228..300) ---
  // Bottom large chestnut suitcase
  bevelRect(ctx, 228, 232, 68, 34, '#6e3d24', '#211108');
  rect(ctx, 242, 232, 5, 34, '#3d1f11'); // leather strap 1
  rect(ctx, 276, 232, 5, 34, '#3d1f11'); // leather strap 2
  rect(ctx, 243, 246, 3, 4, '#eab308'); // brass buckle
  rect(ctx, 277, 246, 3, 4, '#eab308');
  // Brass corner protectors
  rect(ctx, 229, 233, 5, 5, '#c89b4b');
  rect(ctx, 290, 233, 5, 5, '#c89b4b');
  // Middle oxblood suitcase
  bevelRect(ctx, 236, 204, 54, 28, '#5c2329', '#1e0a0c');
  rect(ctx, 252, 204, 4, 28, '#2b1214');
  rect(ctx, 272, 204, 4, 28, '#2b1214');
  rect(ctx, 258, 212, 10, 6, '#e2e8f0'); // old vintage luggage tag
  // Top smaller tan hatbox
  bevelRect(ctx, 246, 186, 36, 18, '#8c5e35', '#26180a');
  rect(ctx, 258, 181, 12, 5, '#4a2c15'); // handle

  // --- 3 Wooden Cargo Crates (crate_a: living, crate_b: quiet, crate_c: living) ---
  const crates: { id: string; x: number; isLiving: boolean; tag: string }[] = [
    { id: 'crate_a', x: 154, isLiving: true, tag: 'A' },
    { id: 'crate_b', x: 310, isLiving: false, tag: 'B' },
    { id: 'crate_c', x: 448, isLiving: true, tag: 'C' },
  ];

  for (const c of crates) {
    const cx = c.x;
    const cy = 204;
    const cw = 54;
    const ch = 62;
    bevelRect(ctx, cx, cy, cw, ch, '#7d5634', '#24160b');
    // Recessed horizontal pine slats
    for (let sy = cy + 12; sy < cy + ch - 8; sy += 11) {
      rect(ctx, cx + 4, sy, cw - 8, 2, '#3a2413');
      rect(ctx, cx + 4, sy + 2, cw - 8, 1, '#946a42');
    }
    // Integer-stepped diagonal wooden cross-bracing battens (pure pixel steps, zero blur!)
    const braceSteps = 14;
    for (let bi = 0; bi <= braceSteps; bi++) {
      const frac = bi / braceSteps;
      const bx1 = Math.round(cx + 7 + frac * (cw - 18));
      const by1 = Math.round(cy + 10 + frac * (ch - 24));
      rect(ctx, bx1 - 1, by1 - 1, 6, 5, '#2b180b');
      rect(ctx, bx1, by1, 4, 3, '#9a6e43');
      px(ctx, bx1, by1, '#b88a5a');

      const bx2 = Math.round(cx + cw - 11 - frac * (cw - 18));
      rect(ctx, bx2 - 1, by1 - 1, 6, 5, '#2b180b');
      rect(ctx, bx2, by1, 4, 3, '#8f653e');
    }
    // Heavy outer timber perimeter frame & forged iron corner brackets + nails
    bevelRect(ctx, cx + 2, cy + 2, cw - 4, 7, '#8f653e', '#2e1b0d');
    bevelRect(ctx, cx + 2, cy + ch - 9, cw - 4, 7, '#8f653e', '#2e1b0d');
    bevelRect(ctx, cx + 2, cy + 9, 6, ch - 18, '#875e39', '#2e1b0d');
    bevelRect(ctx, cx + cw - 8, cy + 9, 6, ch - 18, '#875e39', '#2e1b0d');
    for (const [nx, ny] of [
      [cx + 4, cy + 4],
      [cx + cw - 6, cy + 4],
      [cx + 4, cy + ch - 6],
      [cx + cw - 6, cy + ch - 6],
    ]) {
      rect(ctx, nx, ny, 3, 3, '#475569');
      px(ctx, nx, ny, '#cbd5e1');
    }
    // Heavy riveted dark leather cargo straps & brass buckles wrapping crate
    rect(ctx, cx + 11, cy + 2, 4, ch - 4, '#3b1e10');
    rect(ctx, cx + 12, cy + 2, 1, ch - 4, '#6b3b22');
    rect(ctx, cx + cw - 15, cy + 2, 4, ch - 4, '#3b1e10');
    rect(ctx, cx + cw - 14, cy + 2, 1, ch - 4, '#6b3b22');
    bevelRect(ctx, cx + 10, cy + 25, 6, 6, '#d4a64a', '#2b1a08');
    bevelRect(ctx, cx + cw - 16, cy + 25, 6, 6, '#d4a64a', '#2b1a08');
    // Stenciled parchment shipping label plaque with red rail stripe & bold freight code
    bevelRect(ctx, cx + 16, cy + 12, 22, 15, '#e8dec3', '#3b2b18');
    rect(ctx, cx + 17, cy + 13, 20, 3, '#991b1b');
    ctx.fillStyle = '#1c1008';
    ctx.font = 'bold 8px monospace';
    ctx.fillText(`K-${c.tag}`, cx + 18, cy + 24);

    // Living crate eyes ONLY visible inside the player's flashlight beam!
    const crateCenterX = cx + cw / 2;
    const inFlashlightBeam =
      state.flashlightOn &&
      !state.eyesClosed &&
      !state.hiding &&
      ((state.facing === 'right' && crateCenterX > state.playerX - 10 && crateCenterX < state.playerX + 220) ||
        (state.facing === 'left' && crateCenterX < state.playerX + 10 && crateCenterX > state.playerX - 220));

    const seal = state.sealedBoxes[c.id];
    if (c.isLiving && inFlashlightBeam && seal !== 'yellow') {
      const blink = Math.sin(t * 2.8 + cx) > -0.78;
      // Dark peephole gap
      rect(ctx, cx + 16, cy + 28, 22, 6, '#09060a');
      if (blink) {
        rect(ctx, cx + 20, cy + 30, 4, 2, '#fef08a');
        rect(ctx, cx + 30, cy + 30, 4, 2, '#fef08a');
        px(ctx, cx + 22, cy + 30, '#991b1b');
        px(ctx, cx + 32, cy + 30, '#991b1b');
      }
      // Subtle scratch lines near slat
      rect(ctx, cx + 12, cy + 42, 1, 7, '#e2e8f0');
      rect(ctx, cx + 15, cy + 43, 1, 6, '#e2e8f0');
    }

    // Applied Yellow or Blue Talisman Seal!
    if (seal) {
      const sx = cx + 26;
      const sy = cy + 6;
      if (seal === 'yellow') {
        bevelRect(ctx, sx, sy, 14, 34, '#facc15', '#713f12');
        // Cinnabar red talisman strokes
        rect(ctx, sx + 4, sy + 5, 6, 2, '#dc2626');
        rect(ctx, sx + 6, sy + 7, 2, 12, '#dc2626');
        rect(ctx, sx + 3, sy + 14, 8, 2, '#dc2626');
        rect(ctx, sx + 5, sy + 22, 4, 6, '#dc2626');
      } else {
        bevelRect(ctx, sx, sy, 14, 34, '#38bdf8', '#0c4a6e');
        rect(ctx, sx + 3, sy + 8, 8, 2, '#e0f2fe');
        rect(ctx, sx + 3, sy + 14, 8, 2, '#e0f2fe');
        rect(ctx, sx + 5, sy + 20, 4, 6, '#e0f2fe');
      }
    }
  }
}

function drawPatrollingBlackMist(ctx: CanvasRenderingContext2D, mistX: number, time: number) {
  const mx = Math.round(mistX);
  const my = TRAIN_FLOOR_Y - 46 + Math.round(Math.sin(time * 2.2) * 5);

  // Layered dark obsidian-violet mist cloud
  drawLayeredGlow(ctx, mx, my, 48, 56, 12, 6, 24, 0.72, 5);
  drawLayeredGlow(ctx, mx - 14, my + 12, 34, 38, 36, 14, 58, 0.45, 4);
  drawLayeredGlow(ctx, mx + 14, my - 8, 30, 34, 20, 10, 38, 0.52, 4);

  // Drifting pixel smoke tendrils & ash particles
  for (let i = 0; i < 12; i++) {
    const angle = time * 1.4 + i * 0.55;
    const px0 = mx + Math.round(Math.cos(angle) * (16 + (i % 4) * 8));
    const py0 = my + Math.round(Math.sin(angle * 1.3) * (20 + (i % 3) * 10));
    ctx.fillStyle = i % 2 === 0 ? 'rgba(18, 10, 32, 0.65)' : 'rgba(92, 44, 126, 0.35)';
    ctx.fillRect(px0, py0, 4, 3);
  }

  // Faint cold eye-slits deep inside the mist core
  const eyeA = 0.45 + 0.25 * Math.sin(time * 3.1);
  ctx.fillStyle = `rgba(216, 180, 254, ${eyeA.toFixed(2)})`;
  ctx.fillRect(mx - 8, my - 8, 4, 2);
  ctx.fillRect(mx + 4, my - 8, 4, 2);
}

function drawLocomotiveCarriage(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  const t = state.time;
  const dawn = clamp01(state.endingDawnProgress);

  // Side observation porthole window
  drawExteriorWindow(ctx, 64, 78, 86, 76, t, dawn, {
    frameColor: '#334155',
    crimsonFog: true,
  });

  // --- Sweeping Panoramic Front Locomotive Windshield (x = 456..626, y = 56..178) ---
  drawExteriorWindow(ctx, 456, 56, 170, 122, t, dawn, {
    frameColor: '#374151',
    brassTrim: true,
    crimsonFog: true,
    angledRight: true,
    showGhostSign: false,
  });

  // Animated dual windshield wipers sweeping crimson fog
  const wiperAngle = -0.45 + Math.sin(t * 2.1) * 0.55;
  for (const wx of [504, 572]) {
    const wy = 172;
    const tipX = Math.round(wx + Math.sin(wiperAngle) * 52);
    const tipY = Math.round(wy - Math.cos(wiperAngle) * 52);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    px(ctx, wx, wy, '#94a3b8');
  }

  // Left firebox furnace vent with subtle warm orange hearth glow
  bevelRect(ctx, 56, 184, 58, 76, '#2b2626', '#0f0c0c');
  for (let fy = 194; fy < 246; fy += 8) {
    rect(ctx, 64, fy, 42, 4, '#7c2d12');
    rect(ctx, 68, fy + 1, 34, 2, '#f97316');
  }
  drawLayeredGlow(ctx, 85, 222, 40, 32, 249, 115, 22, 0.24, 4);

  // --- Brass Steam Manifold & 3 Ticking Analog Pressure Gauges (x = 162..256) ---
  bevelRect(ctx, 162, 134, 96, 112, '#333d48', '#11161d');
  // Brass steam pipes
  rect(ctx, 178, 42, 5, 92, '#b88d42');
  rect(ctx, 232, 42, 5, 92, '#b88d42');
  rect(ctx, 179, 42, 1, 92, '#fde68a');
  rect(ctx, 233, 42, 1, 92, '#fde68a');

  const gaugeXs = [180, 210, 240];
  for (let i = 0; i < gaugeXs.length; i++) {
    const gx = gaugeXs[i];
    const gy = 160;
    // Brass bezel
    ctx.fillStyle = '#261a0a';
    ctx.beginPath();
    ctx.arc(gx, gy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c89b4b';
    ctx.beginPath();
    ctx.arc(gx, gy, 12, 0, Math.PI * 2);
    ctx.fill();
    // Cream dial face
    ctx.fillStyle = '#f8f5e8';
    ctx.beginPath();
    ctx.arc(gx, gy, 9, 0, Math.PI * 2);
    ctx.fill();
    // Red danger tick arc
    px(ctx, gx + 5, gy - 5, '#dc2626');
    px(ctx, gx + 6, gy - 3, '#dc2626');
    px(ctx, gx + 6, gy - 1, '#dc2626');
    // Ticking pressure needle
    const needleAng = -2.2 + ((i * 0.7 + Math.sin(t * (2.6 + i * 0.9)) * 0.45 + 1.4) % 2.4);
    ctx.strokeStyle = i === 2 ? '#dc2626' : '#0f172a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(Math.round(gx + Math.cos(needleAng) * 7), Math.round(gy + Math.sin(needleAng) * 7));
    ctx.stroke();
    px(ctx, gx, gy, '#475569');
  }

  // Pinned pencil sea-chart beneath gauges (Note #8 clue)
  bevelRect(ctx, 184, 186, 52, 40, '#e8dec3', '#3b2b18');
  rect(ctx, 190, 194, 38, 1, '#64748b');
  rect(ctx, 190, 200, 32, 1, '#64748b');
  rect(ctx, 190, 208, 28, 2, '#2563eb'); // blue brake hint stroke
  rect(ctx, 190, 215, 22, 2, '#d97706'); // brass whistle hint stroke

  // --- Shadowy Impostor Conductor Silhouette (only in legacy mode when unified cast does not render conductor!) ---
  const hasUnifiedConductor = Boolean(
    state.storyActors?.some(
      (a) => a.id === 'fake_conductor' || a.id === 'real_conductor'
    )
  );
  if (dawn < 0.75 && !hasUnifiedConductor) {
    const impA = 1 - dawn / 0.75;
    const ix = 320;
    const iy = TRAIN_FLOOR_Y;
    const floatY = Math.round(Math.sin(t * 1.8) * 1.5);
    ctx.save();
    try {
      ctx.globalAlpha = impA;
      // Tall dark-navy greatcoat silhouette
      ctx.fillStyle = 'rgba(8, 10, 18, 0.45)';
      ctx.fillRect(ix - 14, iy - 3, 28, 6);
      bevelRect(ctx, ix - 12, iy - 52 + floatY, 24, 50, '#141e33', '#070a12');
      // Double-breasted tarnished brass buttons
      for (let by = iy - 44; by < iy - 16; by += 8) {
        px(ctx, ix - 4, by + floatY, '#a18040');
        px(ctx, ix + 4, by + floatY, '#a18040');
      }
      // Shadowy face under low peaked cap
      rect(ctx, ix - 8, iy - 68 + floatY, 16, 16, '#0d111a');
      // Faint eerie narrow eye glint
      rect(ctx, ix - 5, iy - 60 + floatY, 3, 1, '#f87171');
      rect(ctx, ix + 2, iy - 60 + floatY, 3, 1, '#f87171');
      // Peaked conductor cap
      bevelRect(ctx, ix - 11, iy - 76 + floatY, 22, 9, '#192642', '#070a12');
      rect(ctx, ix - 12, iy - 68 + floatY, 24, 3, '#0b101c');
      rect(ctx, ix - 3, iy - 74 + floatY, 6, 3, '#b91c1c'); // crimson cap emblem
      // Dim crimson railway lantern in left hand
      bevelRect(ctx, ix - 22, iy - 32 + floatY, 9, 14, '#334155', '#0f172a');
      rect(ctx, ix - 20, iy - 28 + floatY, 5, 7, '#ef4444');
      drawLayeredGlow(ctx, ix - 17, iy - 24 + floatY, 22, 22, 239, 68, 68, 0.24 * impA, 3);
    } finally {
      ctx.restore();
    }
  }

  // --- Main Brass Throttle & Emergency Brake Console (x = 374..600) ---
  const throttle = clamp01(state.throttlePush ?? (dawn > 0.1 ? 1 : 0));
  const emeraldLit = throttle > 0.35 || dawn > 0.15;

  bevelRect(ctx, 374, 198, 222, 74, '#2d3540', '#0e1218');
  bevelRect(ctx, 378, 194, 214, 12, '#475569', '#0f172a'); // slanted control deck
  drawRivetStrip(ctx, 386, 204, 11, 19, 0, '#94a3b8', '#0f172a');

  // Hidden Brass Whistle resting in console tray (x = 398, y = 200)
  bevelRect(ctx, 392, 196, 24, 8, '#d4a64a', '#2e1e08');
  rect(ctx, 395, 198, 14, 2, '#fef08a');
  const glint = 0.35 + 0.45 * Math.sin(t * 3.8);
  drawLayeredGlow(ctx, 404, 200, 14, 10, 250, 204, 21, 0.28 * glint, 3);

  // 3 Emerald Steam-Pressure / Rail-Lock Indicator Gauges (light up brilliantly when throttlePush → 1!)
  for (let g = 0; g < 3; g++) {
    const gx = 392 + g * 18;
    const gy = 218;
    bevelRect(ctx, gx, gy, 14, 14, '#1e293b', '#090d14');
    rect(ctx, gx + 2, gy + 2, 10, 10, emeraldLit ? '#065f46' : '#111827');
    const lampCol = emeraldLit ? '#34d399' : '#475569';
    rect(ctx, gx + 4, gy + 4, 6, 6, lampCol);
    if (emeraldLit) {
      rect(ctx, gx + 5, gy + 5, 2, 2, '#ecfdf5');
      drawLayeredGlow(ctx, gx + 7, gy + 7, 14, 14, 16, 185, 129, 0.36 * Math.max(throttle, dawn), 3);
    }
  }
  // Emerald pressure bar strip below gauges
  rect(ctx, 392, 238, 50, 6, '#0b1018');
  const barFill = Math.round(50 * Math.max(0.18, throttle));
  rect(ctx, 392, 239, barFill, 4, emeraldLit ? '#10b981' : '#38bdf8');
  if (emeraldLit) {
    rect(ctx, 392, 239, barFill, 1, '#a7f3d0');
  }

  // --- Mechanism ②: Riveted Golden Locomotive Throttle Lever (-35° → +40°) & Blue Dawn Quadrant ---
  bevelRect(ctx, 456, 208, 60, 46, '#1e293b', '#090d14');
  // Brass notched throttle quadrant arc
  bevelRect(ctx, 464, 214, 44, 26, '#78561e', '#1c1205');
  rect(ctx, 468, 218, 36, 18, '#0b0f17');
  for (let n = 0; n < 5; n++) {
    rect(ctx, 471 + n * 7, 216, 2, 3, '#fde68a');
  }

  // Heavy riveted brass throttle lever pivoted at (486, 232) rotating -35° -> +40°!
  const pivotX = 486;
  const pivotY = 232;
  const throttleAngleDeg = lerpNum(-35, 40, throttle);
  ctx.save();
  try {
    ctx.translate(pivotX, pivotY);
    ctx.rotate((throttleAngleDeg * Math.PI) / 180);
    // Heavy riveted golden brass shaft
    rect(ctx, -3, -46, 6, 46, '#b45309');
    rect(ctx, -2, -45, 3, 44, '#fbbf24');
    px(ctx, 0, -14, '#fef3c7');
    px(ctx, 0, -26, '#fef3c7');
    // Wide gleaming brass & sapphire T-handle grip
    bevelRect(ctx, -14, -56, 28, 12, emeraldLit ? '#f59e0b' : '#2563eb', '#1e1307');
    rect(ctx, -11, -54, 22, 3, emeraldLit ? '#fef08a' : '#93c5fd');
    rect(ctx, -3, -53, 6, 6, emeraldLit ? '#34d399' : '#60a5fa');
  } finally {
    ctx.restore();
  }
  // Heavy brass pivot hub
  bevelRect(ctx, pivotX - 6, pivotY - 5, 12, 10, '#d97706', '#2e1a05');
  rect(ctx, pivotX - 2, pivotY - 2, 4, 4, '#fef08a');

  // Radiant glow around throttle handle & golden dawn rail burst through windshield!
  const handleRad = ((throttleAngleDeg - 90) * Math.PI) / 180;
  const tipX = pivotX + Math.cos(handleRad) * 50;
  const tipY = pivotY + Math.sin(handleRad) * 50;
  if (emeraldLit) {
    drawLayeredGlow(ctx, tipX, tipY, 26, 22, 251, 191, 36, 0.42 * throttle, 4);
    drawLayeredGlow(ctx, 540, 120, 74, 52, 253, 224, 130, 0.34 * throttle, 4);
    // Golden dawn rail burst rays shooting across windshield
    for (let r = 0; r < 3; r++) {
      const rx = 468 + r * 48;
      ctx.fillStyle = `rgba(254, 240, 138, ${(0.22 * throttle).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(rx, 60);
      ctx.lineTo(rx + 26, 60);
      ctx.lineTo(rx - 14, 174);
      ctx.lineTo(rx - 34, 174);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    drawLayeredGlow(ctx, tipX, tipY, 20, 16, 59, 130, 246, 0.30, 3);
  }
  ctx.fillStyle = emeraldLit ? '#fde68a' : '#93c5fd';
  ctx.font = 'bold 8px monospace';
  ctx.fillText(emeraldLit ? '黄金推进' : '蓝闸推进', 466, 265);

  // UNMISTAKABLE RED EMERGENCY BRAKE LEVER (x = 548)
  bevelRect(ctx, 530, 208, 36, 46, '#1e293b', '#090d14');
  rect(ctx, 545, 214, 6, 34, '#0b0f17');
  rect(ctx, 546, 182, 4, 38, '#cbd5e1');
  bevelRect(ctx, 536, 174, 24, 12, '#dc2626', '#450a0a');
  rect(ctx, 539, 176, 18, 3, '#fca5a5');
  drawLayeredGlow(ctx, 548, 180, 20, 16, 239, 68, 68, 0.32, 3);
  ctx.fillStyle = '#fca5a5';
  ctx.font = 'bold 8px monospace';
  ctx.fillText('红闸', 538, 265);
}

// ============================================================================
// Story Exploration Mode: Walk Beacon, Story Clue Hotspots & Exit Door Plaque
// ============================================================================

function drawWalkTargetBeacon(
  ctx: CanvasRenderingContext2D,
  targetX: number,
  time: number,
  floorY = TRAIN_FLOOR_Y
) {
  const wx = Math.round(targetX);
  const wy = floorY;

  ctx.save();
  try {
    // Warm golden floor halo
    drawLayeredGlow(ctx, wx, wy, 20, 7, 251, 191, 36, 0.24, 3);

    // Two staggered concentric expanding pixel-crisp golden rings
    for (let i = 0; i < 2; i++) {
      const phase = (((time * 1.55 + i * 0.5) % 1) + 1) % 1;
      const rx = Math.max(3, Math.round(5 + phase * 16));
      const ry = Math.max(2, Math.round(2 + phase * 5.2));
      const alpha = (1 - phase) * 0.85;
      ctx.strokeStyle = `rgba(254, 240, 138, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crisp inner golden anchor ring + center pip
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(wx, wy, 6, 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    rect(ctx, wx - 1, wy - 1, 2, 2, '#fef08a');

    // Subtle bobbing downward golden pixel chevron above target
    const bob = Math.round(Math.sin(time * 5.5) * 2);
    const cy = wy - 9 + bob;
    rect(ctx, wx - 3, cy - 2, 7, 1, '#120b1e');
    rect(ctx, wx - 2, cy - 1, 5, 1, '#f59e0b');
    rect(ctx, wx - 1, cy, 3, 1, '#fef08a');
    px(ctx, wx, cy + 1, '#ffffff');
  } finally {
    ctx.restore();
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
  topRimCol: string
) {
  // Stepped rounded dark outer outline
  ctx.fillStyle = '#120b1e';
  ctx.fillRect(x, y - 2, w, h + 4);
  ctx.fillRect(x - 2, y, w + 4, h);
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  // Crisp inner colored border
  ctx.fillStyle = borderCol;
  ctx.fillRect(x, y - 1, w, h + 2);
  ctx.fillRect(x - 1, y, w + 2, h);
  // Body fill + top rim sheen
  ctx.fillStyle = bgFill;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = topRimCol;
  ctx.fillRect(x + 1, y, w - 2, 1);
}

function drawStoryCluesAndDoorBeacon(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  const t = state.time;
  const showHints = Boolean(state.showHints);

  if (state.storyClues && state.storyClues.length > 0) {
    ctx.save();
    try {
      for (const clue of state.storyClues) {
        const isHovered = state.hoveredHotspotId === clue.id;
        const isNearby = state.nearbyHotspotId === clue.id;
        // Default-hidden hint boxes: hide floating beacons/labels unless showHints is ON!
        // When showHints is OFF, only show a minimal crisp 4-corner hover micro-bracket on direct mouseover.
        if (!showHints) {
          if (!isHovered) continue;
          const x1 = clue.x - 1;
          const y1 = clue.y - 1;
          const x2 = clue.x + clue.w + 1;
          const y2 = clue.y + clue.h + 1;
          const arm = 5;
          ctx.fillStyle = clue.inspected ? 'rgba(52, 211, 153, 0.85)' : 'rgba(253, 224, 71, 0.88)';
          ctx.fillRect(x1, y1, arm, 1);
          ctx.fillRect(x1, y1, 1, arm);
          ctx.fillRect(x2 - arm, y1, arm, 1);
          ctx.fillRect(x2 - 1, y1, 1, arm);
          ctx.fillRect(x1, y2 - 1, arm, 1);
          ctx.fillRect(x1, y2 - arm, 1, arm);
          ctx.fillRect(x2 - arm, y2 - 1, arm, 1);
          ctx.fillRect(x2 - 1, y2 - arm, 1, arm);
          continue;
        }

        const active = isHovered || isNearby;
        const cx = Math.round(clue.x + clue.w / 2);

        if (!clue.inspected) {
          const pulse = 0.72 + 0.28 * Math.sin(t * 4.4 + clue.x * 0.03);
          const bob = Math.round(Math.sin(t * 4.0 + clue.x * 0.05) * 2.5);

          // Subtle translucent highlight frame inside clue rect (stronger when hovered or nearby)
          ctx.fillStyle = active
            ? `rgba(251, 191, 36, ${(0.18 * pulse).toFixed(3)})`
            : `rgba(251, 191, 36, ${(0.06 * pulse).toFixed(3)})`;
          ctx.fillRect(clue.x, clue.y, clue.w, clue.h);

          // Crisp corner highlight frame brackets (pure integer fillRect edges)
          const x1 = clue.x - 2;
          const y1 = clue.y - 2;
          const x2 = clue.x + clue.w + 2;
          const y2 = clue.y + clue.h + 2;
          const arm = active ? 8 : 6;
          const bracketCol = active
            ? '#fef08a'
            : clue.required
            ? `rgba(251, 191, 36, ${(0.75 * pulse).toFixed(2)})`
            : `rgba(245, 158, 11, ${(0.58 * pulse).toFixed(2)})`;

          if (active) {
            ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
            ctx.fillRect(x1, y1, x2 - x1, 1);
            ctx.fillRect(x1, y2 - 1, x2 - x1, 1);
            ctx.fillRect(x1, y1 + 1, 1, y2 - y1 - 2);
            ctx.fillRect(x2 - 1, y1 + 1, 1, y2 - y1 - 2);
          }

          ctx.fillStyle = bracketCol;
          ctx.fillRect(x1, y1, arm, 2);
          ctx.fillRect(x1, y1, 2, arm);
          ctx.fillRect(x2 - arm, y1, arm, 2);
          ctx.fillRect(x2 - 2, y1, 2, arm);
          ctx.fillRect(x1, y2 - 2, arm, 2);
          ctx.fillRect(x1, y2 - arm, 2, arm);
          ctx.fillRect(x2 - arm, y2 - 2, arm, 2);
          ctx.fillRect(x2 - 2, y2 - arm, 2, arm);

          // Floating bobbing golden/amber diamond + sparkle beacon
          const beaconY = Math.max(66, Math.round(clue.y - 8)) + bob;
          drawLayeredGlow(
            ctx,
            cx,
            beaconY,
            active ? 19 : 13,
            active ? 15 : 10,
            251,
            191,
            36,
            active ? 0.42 : 0.24 * pulse,
            3
          );
          // Dark outline diamond
          rect(ctx, cx - 1, beaconY - 5, 3, 11, '#120b1e');
          rect(ctx, cx - 3, beaconY - 3, 7, 7, '#120b1e');
          rect(ctx, cx - 5, beaconY - 1, 11, 3, '#120b1e');
          // Golden amber body
          rect(ctx, cx, beaconY - 4, 1, 9, '#f59e0b');
          rect(ctx, cx - 2, beaconY - 2, 5, 5, '#fbbf24');
          rect(ctx, cx - 4, beaconY, 9, 1, '#f59e0b');
          // Bright specular center
          rect(ctx, cx - 1, beaconY - 2, 2, 2, '#fef08a');
          px(ctx, cx - 1, beaconY - 2, '#ffffff');
          // Twinkling sparkle rays flanking the diamond
          if (Math.sin(t * 6.4 + clue.x) > -0.25) {
            const spX = cx + 7;
            const spY = beaconY - 4;
            rect(ctx, spX - 2, spY, 5, 1, '#fef08a');
            rect(ctx, spX, spY - 2, 1, 5, '#fef08a');
            px(ctx, spX, spY, '#ffffff');
          }
          if (active && Math.sin(t * 6.4 + clue.x + 2.1) > -0.35) {
            const spX = cx - 8;
            const spY = beaconY + 2;
            rect(ctx, spX - 1, spY, 3, 1, '#fde68a');
            rect(ctx, spX, spY - 1, 1, 3, '#fde68a');
          }

          // Compact pill label (font: 700 10px) cleanly above the clue
          const labelText = clue.emoji ? `${clue.emoji} ${clue.label}` : clue.label;
          ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
          const textW = Math.ceil(ctx.measureText(labelText).width);
          const pillW = Math.max(46, Math.min(168, textW + 14));
          const pillH = 16;
          const pillX = Math.max(8, Math.min(TRAIN_W - pillW - 8, Math.round(cx - pillW / 2)));
          const pillY = Math.max(44, beaconY - 23);

          drawSteppedPill(
            ctx,
            pillX,
            pillY,
            pillW,
            pillH,
            active ? 'rgba(34, 22, 50, 0.94)' : 'rgba(18, 14, 32, 0.86)',
            active ? '#fde047' : clue.required ? '#d97706' : '#b45309',
            active ? 'rgba(254, 249, 195, 0.75)' : 'rgba(251, 191, 36, 0.42)'
          );
          ctx.fillStyle = active ? '#fef9c3' : '#fde68a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(labelText, pillX + Math.floor(pillW / 2), pillY + 8);
        } else {
          // Inspected clue: soft calm emerald tint + crisp emerald ✓ badge
          ctx.fillStyle = active ? 'rgba(16, 185, 129, 0.14)' : 'rgba(16, 185, 129, 0.05)';
          ctx.fillRect(clue.x, clue.y, clue.w, clue.h);

          if (active) {
            const x1 = clue.x - 1;
            const y1 = clue.y - 1;
            const x2 = clue.x + clue.w + 1;
            const y2 = clue.y + clue.h + 1;
            const arm = 5;
            ctx.fillStyle = 'rgba(52, 211, 153, 0.85)';
            ctx.fillRect(x1, y1, arm, 1);
            ctx.fillRect(x1, y1, 1, arm);
            ctx.fillRect(x2 - arm, y1, arm, 1);
            ctx.fillRect(x2 - 1, y1, 1, arm);
            ctx.fillRect(x1, y2 - 1, arm, 1);
            ctx.fillRect(x1, y2 - arm, 1, arm);
            ctx.fillRect(x2 - arm, y2 - 1, arm, 1);
            ctx.fillRect(x2 - 1, y2 - arm, 1, arm);
          }

          const badgeY = Math.max(54, Math.round(clue.y - 4));
          drawLayeredGlow(ctx, cx, badgeY, 10, 10, 16, 185, 129, active ? 0.28 : 0.14, 2);
          // Stepped rounded emerald ✓ badge (13x13)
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
          // Crisp pixel checkmark inside badge
          rect(ctx, bx + 3, by + 6, 2, 2, '#ecfdf5');
          rect(ctx, bx + 4, by + 7, 2, 2, '#ecfdf5');
          rect(ctx, bx + 6, by + 6, 2, 2, '#ecfdf5');
          rect(ctx, bx + 7, by + 5, 2, 2, '#ecfdf5');
          rect(ctx, bx + 8, by + 4, 2, 2, '#a7f3d0');

          // On hover/nearby, also display compact emerald pill label so player can re-read clue
          if (active) {
            const labelText = `✓ ${clue.label}`;
            ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
            const textW = Math.ceil(ctx.measureText(labelText).width);
            const pillW = Math.max(46, Math.min(168, textW + 14));
            const pillH = 16;
            const pillX = Math.max(8, Math.min(TRAIN_W - pillW - 8, Math.round(cx - pillW / 2)));
            const pillY = Math.max(44, by - 20);
            drawSteppedPill(
              ctx,
              pillX,
              pillY,
              pillW,
              pillH,
              'rgba(8, 32, 26, 0.90)',
              '#34d399',
              'rgba(167, 243, 208, 0.55)'
            );
            ctx.fillStyle = '#a7f3d0';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(labelText, pillX + Math.floor(pillW / 2), pillY + 8);
          }
        }
      }
    } finally {
      ctx.restore();
    }
  }

  // Unlocked Right-Side Exit Door Beacon when carriage chapter is complete (clean pulsing arrow; hover-only compact tag, zero overlap with seat 44!)
  if (state.nextDoorBeacon && (showHints || state.hoveredSpecialId === 'exit_door')) {
    const b = state.nextDoorBeacon;
    const pulse = 0.68 + 0.32 * Math.sin(t * 4.6);
    const slide = Math.round(Math.sin(t * 5.4) * 2.5);
    const ax = Math.min(614, Math.round(b.x));
    const ay = Math.round(b.y);

    ctx.save();
    try {
      // Warm golden glow enveloping right bulkhead exit door
      drawLayeredGlow(ctx, Math.max(598, ax), Math.max(168, ay), 32, 52, 251, 191, 36, 0.28 * pulse, 4);

      // Pulsing warm golden pixel right-arrow pointing into the exit door
      const arrowX = Math.min(604, ax - 4) + slide;
      const arrowY = ay + 18;
      // Outline
      rect(ctx, arrowX - 11, arrowY - 3, 12, 7, '#120b1e');
      rect(ctx, arrowX, arrowY - 7, 3, 15, '#120b1e');
      rect(ctx, arrowX + 3, arrowY - 5, 3, 11, '#120b1e');
      rect(ctx, arrowX + 6, arrowY - 3, 3, 7, '#120b1e');
      rect(ctx, arrowX + 9, arrowY - 1, 2, 3, '#120b1e');
      // Golden shaft & head
      rect(ctx, arrowX - 10, arrowY - 2, 11, 5, '#f59e0b');
      rect(ctx, arrowX - 9, arrowY - 1, 10, 2, '#fef08a');
      rect(ctx, arrowX + 1, arrowY - 6, 2, 13, '#fbbf24');
      rect(ctx, arrowX + 3, arrowY - 4, 2, 9, '#fef08a');
      rect(ctx, arrowX + 5, arrowY - 2, 2, 5, '#fef08a');
      rect(ctx, arrowX + 7, arrowY - 1, 2, 3, '#ffffff');

      // Only show compact hover plaque high on the door panel when cursor actually hovers the exit door (never blocks seat 44!)
      if (state.hoveredSpecialId === 'exit_door') {
        const cleanLabel = (b.label || '前往下一节')
          .replace(/^[^\u4e00-\u9fffA-Za-z0-9]+/, '')
          .trim();
        const plaqueText = `${cleanLabel} ►`;
        ctx.font = '700 10px "Microsoft YaHei", "PingFang SC", monospace';
        const textW = Math.ceil(ctx.measureText(plaqueText).width);
        const pillW = Math.max(72, Math.min(152, textW + 14));
        const pillH = 18;
        const pillX = Math.max(8, TRAIN_W - pillW - 30);
        const pillY = Math.max(54, ay - 62);

        drawSteppedPill(
          ctx,
          pillX,
          pillY,
          pillW,
          pillH,
          'rgba(32, 20, 44, 0.94)',
          pulse > 0.84 ? '#fef08a' : '#fbbf24',
          'rgba(254, 249, 195, 0.85)'
        );
        ctx.fillStyle = '#fef3c7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(plaqueText, pillX + Math.floor(pillW / 2), pillY + 9);
      }
    } finally {
      ctx.restore();
    }
  }
}

// ============================================================================
// Interactive Hotspot Affordance Brackets & Label Pill (Legacy Mode)
// ============================================================================

function drawHotspotHighlights(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  const carriage = getCarriageByIndex(state.carriageIndex);
  const pulse = 0.65 + 0.35 * Math.sin(state.time * 4.2);

  for (const hs of carriage.hotspots) {
    const isNearby = state.nearbyHotspotId === hs.id;
    const isHovered = state.hoveredHotspotId === hs.id;
    if (!isNearby && !isHovered) continue;

    const col = isNearby ? `rgba(253, 224, 71, ${pulse.toFixed(2)})` : 'rgba(186, 230, 253, 0.8)';
    const x1 = hs.x - 4;
    const y1 = hs.y - 4;
    const x2 = hs.x + hs.w + 4;
    const y2 = hs.y + hs.h + 4;
    const arm = 7;

    ctx.fillStyle = col;
    // 4 crisp pixel corner brackets
    ctx.fillRect(x1, y1, arm, 2);
    ctx.fillRect(x1, y1, 2, arm);
    ctx.fillRect(x2 - arm, y1, arm, 2);
    ctx.fillRect(x2 - 2, y1, 2, arm);
    ctx.fillRect(x1, y2 - 2, arm, 2);
    ctx.fillRect(x1, y2 - arm, 2, arm);
    ctx.fillRect(x2 - arm, y2 - 2, arm, 2);
    ctx.fillRect(x2 - 2, y2 - arm, 2, arm);

    // Compact floating pixel label pill
    const text = `${hs.label}`;
    ctx.font = 'bold 9px monospace';
    const textW = Math.max(46, Math.min(130, text.length * 9 + 14));
    const pillX = Math.max(8, Math.min(TRAIN_W - textW - 8, Math.round(hs.x + hs.w / 2 - textW / 2)));
    const pillY = Math.max(46, hs.y - 22);
    bevelRect(ctx, pillX, pillY, textW, 16, '#141c28', isNearby ? '#eab308' : '#38bdf8');
    ctx.fillStyle = isNearby ? '#fef08a' : '#e0f2fe';
    ctx.fillText(text, pillX + 7, pillY + 11);
  }
}

// ============================================================================
// Darkness Mask, Directional Flashlight Beam, Dawn Rays, Eyes Closed, Low SAN
// ============================================================================

/**
 * Single source of truth for the player's handheld brass flashlight & light-cone origin
 * using the true dynamic HD `getTrainFloorY(carriageIndex)` and `playerScale`, so the
 * beam always fires cleanly out of the flashlight lens at hand/waist height (never eyes!).
 */
function getTrainFlashlightOrigin(state: TrainRenderState): {
  dir: 1 | -1;
  handX: number;
  handY: number;
  lensX: number;
  lensY: number;
  playerCenterY: number;
  playerScale: number;
} {
  const floorY = getTrainFloorY(state.carriageIndex);
  const hopY = state.playerHopY ?? 0;
  const playerScale =
    state.storyActors !== undefined || state.storyClues !== undefined ? 1.52 : 1.0;
  const dir: 1 | -1 = state.facing === 'right' ? 1 : -1;
  const handX = Math.round(state.playerX + dir * Math.round(8 * playerScale));
  const handY = Math.round(floorY - hopY - Math.round(21 * playerScale));
  const lensX = handX + dir * 4;
  const lensY = handY;
  const playerCenterY = Math.round(floorY - hopY - Math.round(24 * playerScale));
  return { dir, handX, handY, lensX, lensY, playerCenterY, playerScale };
}

function drawStageCueOverlay(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  const cue = state.stageCue;
  if (!cue || cue === 'none') return;
  const t = state.time;

  ctx.save();
  try {
    switch (cue) {
      case 'flicker': {
        const wave = 0.5 + 0.5 * Math.sin(t * 9.5) * Math.cos(t * 4.3);
        const warmPhase = Math.sin(t * 6.2) >= 0;
        const r = warmPhase ? 253 : 186;
        const g = warmPhase ? 224 : 230;
        const b = warmPhase ? 130 : 253;
        const alpha = (warmPhase ? 0.08 : 0.07) + wave * 0.09;
        for (const lx of [150, 320, 490]) {
          drawLightCone(ctx, lx, 38, 34, 154, 190, r, g, b, alpha);
        }
        ctx.fillStyle = `rgba(${r},${g},${b},${(0.05 + wave * 0.05).toFixed(3)})`;
        ctx.fillRect(36, 40, 558, 14);
        break;
      }

      case 'blackout_brief': {
        // Glowing carriage emergency guide strips along roof trim & floor skirting
        const stripPulse = 0.65 + 0.35 * Math.sin(t * 4.0);
        for (const sx of [78, 174, 270, 366, 462, 554]) {
          // Floor emergency emerald-amber guide bar
          rect(ctx, sx, 255, 16, 2, '#34d399');
          px(ctx, sx + 7, 255, '#ecfdf5');
          drawLayeredGlow(ctx, sx + 8, 256, 18, 8, 52, 211, 153, 0.22 * stripPulse, 3);
          // Subtle ceiling emergency marker
          rect(ctx, sx + 4, 41, 8, 2, '#f59e0b');
          drawLayeredGlow(ctx, sx + 8, 42, 14, 7, 251, 191, 36, 0.16 * stripPulse, 2);
        }
        // Warm cozy player lantern aura (aligned to true dynamic floorY hand/torso height)
        const flOrigin = getTrainFlashlightOrigin(state);
        drawLayeredGlow(ctx, state.playerX, flOrigin.playerCenterY, 82, 70, 253, 212, 118, 0.24, 5);
        drawLayeredGlow(ctx, state.playerX, flOrigin.playerCenterY, 34, 30, 254, 240, 138, 0.18, 3);
        break;
      }

      case 'red_glow': {
        const pulse = 0.55 + 0.45 * Math.sin(t * 3.2);
        // Right corridor bulkhead crimson lantern spill
        drawLayeredGlow(ctx, 610, 152, 76, 98, 220, 38, 38, 0.26 * pulse, 5);
        // Angled crimson light wash along right corridor floor
        ctx.fillStyle = `rgba(220, 38, 38, ${(0.12 * pulse).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(596, 120);
        ctx.lineTo(TRAIN_W, 120);
        ctx.lineTo(TRAIN_W, 316);
        ctx.lineTo(486, 316);
        ctx.closePath();
        ctx.fill();
        // Subtle mirrored crimson edge hint on left bulkhead
        drawLayeredGlow(ctx, 26, 164, 38, 66, 220, 38, 38, 0.14 * pulse, 4);
        break;
      }

      case 'mist_drift': {
        // Drifting layered translucent teal-blue floor fog wisps
        for (let i = 0; i < 8; i++) {
          const speed = 18 + (i % 3) * 10;
          const fx = ((i * 96 - t * speed) % (TRAIN_W + 140) + (TRAIN_W + 140)) % (TRAIN_W + 140) - 70;
          const fy = 264 + (i % 4) * 12 + Math.round(Math.sin(t * 1.4 + i) * 3);
          const rx = 56 + (i % 3) * 20;
          const ry = 13 + (i % 2) * 6;
          drawLayeredGlow(ctx, fx, fy, rx, ry, 94, 212, 222, 0.16, 3);
        }
        // Crisp horizontal pixel mist ribbons drifting near floor
        for (let s = 0; s < 14; s++) {
          const sx =
            ((s * 54 - t * (26 + (s % 4) * 7)) % (TRAIN_W + 60) + (TRAIN_W + 60)) % (TRAIN_W + 60) - 30;
          const sy = 256 + ((s * 17) % 52);
          const sw = 18 + (s % 4) * 10;
          ctx.fillStyle =
            s % 2 === 0 ? 'rgba(165, 243, 252, 0.14)' : 'rgba(103, 232, 249, 0.11)';
          ctx.fillRect(Math.round(sx), sy, sw, 2);
          ctx.fillRect(Math.round(sx) + 4, sy - 2, Math.max(6, sw - 10), 1);
        }
        break;
      }

      case 'steam_hiss': {
        // Rising white pixel steam puffs from brass pipes
        const vents =
          state.carriageIndex === 5
            ? [
                { x: 180, y: 138 },
                { x: 234, y: 138 },
                { x: 390, y: 256 },
              ]
            : [
                { x: 108, y: 256 },
                { x: 314, y: 256 },
                { x: 510, y: 256 },
              ];
        for (let vIdx = 0; vIdx < vents.length; vIdx++) {
          const v = vents[vIdx];
          for (let p = 0; p < 7; p++) {
            const life = (t * 0.72 + p * 0.143 + vIdx * 0.27) % 1;
            const drift = Math.sin(life * 5.2 + p * 1.7 + vIdx) * (6 + life * 10);
            const px0 = Math.round(v.x + drift);
            const py0 = Math.round(v.y - life * 112);
            const alpha = Math.sin(life * Math.PI) * 0.42;
            if (alpha <= 0.02) continue;
            const r = Math.round(6 + life * 14);
            drawLayeredGlow(ctx, px0, py0, r, Math.round(r * 0.72), 241, 245, 249, alpha, 3);
            // Crisp micro-pixel steam flecks
            ctx.fillStyle = `rgba(248, 250, 252, ${(alpha * 1.25).toFixed(2)})`;
            const sz = life < 0.45 ? 3 : 2;
            ctx.fillRect(px0 - 1, py0 - 1, sz, sz);
            ctx.fillRect(px0 + 4, py0 + 2, 2, 2);
          }
        }
        break;
      }

      case 'dawn_burst': {
        // Radiant golden sunrise diagonal light shafts + floating golden dust motes
        for (let ray = 0; ray < 5; ray++) {
          const shimmer = 0.8 + 0.2 * Math.sin(t * 1.9 + ray * 1.3);
          const rx = 84 + ray * 118;
          ctx.fillStyle = `rgba(255, 228, 148, ${(0.17 * shimmer).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(rx, 46);
          ctx.lineTo(rx + 66, 46);
          ctx.lineTo(rx - 28, 316);
          ctx.lineTo(rx - 102, 316);
          ctx.closePath();
          ctx.fill();

          // Brighter inner golden core beam
          ctx.fillStyle = `rgba(255, 247, 205, ${(0.12 * shimmer).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(rx + 18, 46);
          ctx.lineTo(rx + 46, 46);
          ctx.lineTo(rx - 44, 316);
          ctx.lineTo(rx - 76, 316);
          ctx.closePath();
          ctx.fill();
        }
        // Warm sunrise ambient bloom
        ctx.fillStyle = 'rgba(255, 214, 130, 0.14)';
        ctx.fillRect(0, 0, TRAIN_W, TRAIN_H);

        // Floating golden dust motes drifting across the shafts
        for (let m = 0; m < 26; m++) {
          const mx =
            ((m * 43 + t * (9 + (m % 4) * 3) + Math.sin(t * 1.3 + m) * 14) % (TRAIN_W - 40)) + 20;
          const my =
            ((m * 31 - t * (6 + (m % 3) * 2)) % 240 + 240) % 240 + 54;
          const twinkle = 0.45 + 0.55 * Math.sin(t * 3.8 + m * 2.1);
          const sz = m % 4 === 0 ? 2 : 1;
          ctx.fillStyle =
            m % 3 === 0
              ? `rgba(255, 255, 255, ${(0.75 * twinkle).toFixed(2)})`
              : `rgba(254, 240, 138, ${(0.82 * twinkle).toFixed(2)})`;
          ctx.fillRect(Math.round(mx), Math.round(my), sz, sz);
        }
        break;
      }

      default:
        break;
    }
  } finally {
    ctx.restore();
  }
}

function drawPlayerNameplate(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  if (!state.playerName || state.eyesClosed) return;
  const label = state.playerName;
  const speaking = Boolean(state.playerSpeaking);
  const cx = Math.round(state.playerX);

  ctx.save();
  try {
    ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
    const tw = Math.ceil(ctx.measureText(label).width);
    const pillW = Math.max(36, tw + (speaking ? 16 : 12));
    const pillH = 13;
    const floorY = getTrainFloorY(state.carriageIndex);
    const pillX = Math.max(6, Math.min(TRAIN_W - pillW - 6, Math.round(cx - pillW / 2)));
    let pillY = floorY + 6;

    // Prevent nameplate overlap if player stands beside any visible cast NPC
    const actors = state.storyActors ?? [];
    for (const actor of actors) {
      const atw = Math.ceil(ctx.measureText(actor.name).width);
      const aW = Math.max(36, atw + (actor.isSpeaking ? 16 : 12));
      const aX = Math.round(actor.x - aW / 2);
      const aY = Math.round(floorY + (actor.y - TRAIN_FLOOR_Y) + 6);
      if (
        Math.abs(pillY - aY) < pillH + 2 &&
        pillX - 2 < aX + aW &&
        pillX + pillW + 2 > aX
      ) {
        pillY = floorY + 21;
        break;
      }
    }

    const borderCol = speaking ? '#fbbf24' : '#38bdf8';
    const topHighlight = speaking ? 'rgba(254, 240, 138, 0.75)' : 'rgba(125, 211, 252, 0.45)';
    const bgFill = speaking ? 'rgba(28, 18, 44, 0.92)' : 'rgba(15, 10, 28, 0.84)';

    // Crisp stepped rounded nameplate pill (matches drawKoiActorOverlay)
    ctx.fillStyle = borderCol;
    ctx.fillRect(pillX, pillY - 1, pillW, pillH + 2);
    ctx.fillRect(pillX - 1, pillY, pillW + 2, pillH);
    ctx.fillStyle = bgFill;
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.fillStyle = topHighlight;
    ctx.fillRect(pillX + 1, pillY, pillW - 2, 1);

    if (speaking) {
      const blinkPip = Math.sin(state.time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
      rect(ctx, pillX + 3, pillY + 6, 2, 2, blinkPip);
      rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, blinkPip);
    }

    ctx.fillStyle = speaking ? '#fef08a' : '#e0f2fe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + Math.floor(pillW / 2), pillY + 7);
  } finally {
    ctx.restore();
  }
}

function drawLightingAndAtmosphere(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  const idx = state.carriageIndex;
  const dawn = clamp01(state.endingDawnProgress);
  const t = state.time;
  const isStoryMode = state.storyClues !== undefined || state.stageCue !== undefined;
  const briefBlackout = state.stageCue === 'blackout_brief';

  // Base darkness alpha per carriage & blackout state
  let darkAlpha: number;
  if (isStoryMode) {
    // Story exploration mode: warm, atmospheric & readable (never pitch-black blind!)
    darkAlpha = idx === 2 ? 0.22 : idx === 4 ? 0.26 : idx === 5 ? 0.22 : 0.10;
    if (briefBlackout || state.blackoutActive) {
      darkAlpha = 0.54;
    } else if (state.stageCue === 'flicker') {
      darkAlpha = isPixelcoreReducedMotion()
        ? Math.min(0.36, darkAlpha + 0.12)
        : Math.min(0.36, darkAlpha + 0.08 + 0.08 * Math.abs(Math.sin(t * 11.5) * Math.sin(t * 3.7)));
    } else if (state.flickerIntensity > 0) {
      darkAlpha = Math.min(0.42, darkAlpha + state.flickerIntensity * 0.18);
    }
    if (state.stageCue === 'dawn_burst') {
      darkAlpha *= 0.15;
    }
  } else {
    darkAlpha = idx === 2 ? 0.56 : idx === 4 ? 0.68 : idx === 5 ? 0.56 : 0.16;
    if (state.blackoutActive) {
      darkAlpha = 0.90;
    } else if (state.flickerIntensity > 0) {
      darkAlpha = Math.min(0.84, darkAlpha + state.flickerIntensity * 0.36);
    }
  }
  darkAlpha *= 1 - dawn * 0.92;

  const maskCanvas = getLightMaskCanvas();
  if (maskCanvas && darkAlpha > 0.03) {
    const mCtx = maskCanvas.getContext('2d');
    if (mCtx) {
      mCtx.clearRect(0, 0, TRAIN_W, TRAIN_H);
      mCtx.globalCompositeOperation = 'source-over';
      mCtx.fillStyle = isStoryMode
        ? `rgba(10, 12, 26, ${darkAlpha.toFixed(3)})`
        : `rgba(5, 8, 18, ${darkAlpha.toFixed(3)})`;
      mCtx.fillRect(0, 0, TRAIN_W, TRAIN_H);

      // Carve soft light pools using destination-out
      mCtx.globalCompositeOperation = 'destination-out';

      // Subtle visibility aura around the player so they are never lost in darkness
      const flOrigin = getTrainFlashlightOrigin(state);
      const playerCenterY = flOrigin.playerCenterY;
      if (isStoryMode) {
        const auraRx = briefBlackout ? 88 : 74;
        const auraRy = briefBlackout ? 76 : 64;
        drawLayeredGlow(mCtx, state.playerX, playerCenterY, auraRx, auraRy, 0, 0, 0, 0.88, 4);
        // Gentle visibility halos around performing story actors & unlocked door
        if (state.storyActors) {
          const floorY = getTrainFloorY(state.carriageIndex);
          const floorDelta = floorY - TRAIN_FLOOR_Y;
          for (const actor of state.storyActors) {
            drawLayeredGlow(
              mCtx,
              actor.x,
              actor.y + floorDelta - 24,
              actor.isSpeaking ? 62 : 44,
              actor.isSpeaking ? 56 : 42,
              0,
              0,
              0,
              actor.isSpeaking ? 0.82 : 0.58,
              3
            );
          }
        }
        if (state.nextDoorBeacon) {
          drawLayeredGlow(mCtx, state.nextDoorBeacon.x, state.nextDoorBeacon.y, 46, 56, 0, 0, 0, 0.78, 3);
        }
      } else {
        const playerAuraA = state.blackoutActive ? 0.42 : 0.72;
        drawLayeredGlow(mCtx, state.playerX, playerCenterY, 48, 52, 0, 0, 0, playerAuraA, 4);
      }

      // Door status lamp glow cutout
      if (idx < 5) {
        drawLayeredGlow(mCtx, 615, 126, 26, 20, 0, 0, 0, 0.7, 3);
      }

      // Carriage-specific cozy accent light cutouts when not in blackout
      if (!state.blackoutActive && !briefBlackout) {
        if (idx === 1) {
          drawLayeredGlow(mCtx, 280, 204, 48, 40, 0, 0, 0, 0.8, 3);
        } else if (idx === 2) {
          drawLayeredGlow(mCtx, 360, 206, 52, 44, 0, 0, 0, 0.78, 3);
        } else if (idx === 5) {
          drawLayeredGlow(mCtx, 85, 220, 48, 40, 0, 0, 0, 0.65, 3);
          drawLayeredGlow(mCtx, 474, 180, 26, 20, 0, 0, 0, 0.68, 3);
          drawLayeredGlow(mCtx, 504, 192, 86, 54, 0, 0, 0, 0.55, 3);
        }
      }

      // Directional Flashlight Beam Cutout (anchored precisely at handheld brass flashlight lens!)
      if (state.flashlightOn && !state.eyesClosed && !state.hiding) {
        const { dir, lensX: ox, lensY: oy } = flOrigin;
        const reach = 232;
        const layers = [
          { spread: 56, len: reach, alpha: 0.44 },
          { spread: 42, len: reach * 0.92, alpha: 0.58 },
          { spread: 30, len: reach * 0.80, alpha: 0.74 },
          { spread: 18, len: reach * 0.64, alpha: 0.92 },
        ];
        for (const l of layers) {
          mCtx.fillStyle = `rgba(0,0,0,${l.alpha})`;
          mCtx.beginPath();
          mCtx.moveTo(ox, oy - 2);
          mCtx.lineTo(ox + dir * l.len, oy - l.spread);
          mCtx.lineTo(ox + dir * l.len, oy + l.spread * 0.72);
          mCtx.lineTo(ox, oy + 2);
          mCtx.closePath();
          mCtx.fill();
        }
      }

      mCtx.globalCompositeOperation = 'source-over';
      if (maskCanvas.width > 0 && maskCanvas.height > 0) {
        ctx.drawImage(maskCanvas, 0, 0);
      }
    }
  }

  // Subtle warm additive dust-beam overlay for active flashlight (exact same handheld lens origin!)
  if (state.flashlightOn && !state.eyesClosed && !state.hiding && dawn < 0.75) {
    const { dir, lensX: ox, lensY: oy } = getTrainFlashlightOrigin(state);
    const beamLayers = [
      { spread: 48, len: 220, alpha: 0.06 },
      { spread: 30, len: 180, alpha: 0.09 },
      { spread: 14, len: 128, alpha: 0.11 },
    ];
    for (const bl of beamLayers) {
      ctx.fillStyle = `rgba(255, 246, 200, ${bl.alpha})`;
      ctx.beginPath();
      ctx.moveTo(ox, oy - 1.5);
      ctx.lineTo(ox + dir * bl.len, oy - bl.spread);
      ctx.lineTo(ox + dir * bl.len, oy + bl.spread * 0.72);
      ctx.lineTo(ox, oy + 1.5);
      ctx.closePath();
      ctx.fill();
    }
    // Floating illuminated dust motes inside beam
    ctx.fillStyle = 'rgba(254, 249, 195, 0.42)';
    for (let m = 0; m < 8; m++) {
      const dist = 26 + ((m * 29 + Math.floor(t * 14)) % 156);
      const mx = ox + dir * dist;
      const my = oy + Math.round(Math.sin(t * 1.6 + m * 2.1) * (dist * 0.14));
      ctx.fillRect(Math.round(mx), Math.round(my), 1, 1);
    }
  }

  // Golden Dawn Sunbeams when endingDawnProgress > 0!
  if (dawn > 0.02) {
    for (let ray = 0; ray < 4; ray++) {
      const rx = 110 + ray * 135;
      ctx.fillStyle = `rgba(255, 226, 152, ${(dawn * 0.17).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(rx, 64);
      ctx.lineTo(rx + 68, 64);
      ctx.lineTo(rx - 22, 316);
      ctx.lineTo(rx - 96, 316);
      ctx.closePath();
      ctx.fill();
    }
    // Warm golden ambient wash
    ctx.fillStyle = `rgba(255, 208, 128, ${(dawn * 0.16).toFixed(3)})`;
    ctx.fillRect(0, 0, TRAIN_W, TRAIN_H);
  }

  // Cinematic storytelling stage cue atmospheric overlays (strictly zero canvas blur)
  drawStageCueOverlay(ctx, state);

  // Low SAN (< 50) subtle crimson peripheral vignette + calm drifting static motes (NEVER flashing!)
  if (state.san < 50 && dawn < 0.6 && !isStoryMode) {
    const severity = clamp01((50 - state.san) / 50) * (1 - dawn);
    const edgeA = severity * 0.24;
    // Layered outer crimson frame
    ctx.fillStyle = `rgba(127, 29, 29, ${edgeA.toFixed(3)})`;
    ctx.fillRect(0, 0, TRAIN_W, 18);
    ctx.fillRect(0, TRAIN_H - 18, TRAIN_W, 18);
    ctx.fillRect(0, 18, 18, TRAIN_H - 36);
    ctx.fillRect(TRAIN_W - 18, 18, 18, TRAIN_H - 36);

    ctx.fillStyle = `rgba(127, 29, 29, ${(edgeA * 0.5).toFixed(3)})`;
    ctx.fillRect(18, 18, TRAIN_W - 36, 14);
    ctx.fillRect(18, TRAIN_H - 32, TRAIN_W - 36, 14);
    ctx.fillRect(18, 32, 14, TRAIN_H - 64);
    ctx.fillRect(TRAIN_W - 32, 32, 14, TRAIN_H - 64);

    // Delicate scattered 1px film grain motes (calm, slow-drifting)
    const moteCount = Math.round(14 + severity * 26);
    for (let i = 0; i < moteCount; i++) {
      const mx = Math.floor(hash2d(i * 19, Math.floor(t * 4)) * TRAIN_W);
      const my = Math.floor(hash2d(i * 37, Math.floor(t * 3) + 5) * TRAIN_H);
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(248, 113, 113, ${(0.22 * severity).toFixed(2)})`
          : `rgba(226, 232, 240, ${(0.16 * severity).toFixed(2)})`;
      ctx.fillRect(mx, my, 1, 1);
    }
  }

  // Gentle Dark Eyelid Vignette when eyesClosed === true
  if (state.eyesClosed) {
    ctx.fillStyle = 'rgba(4, 6, 14, 0.90)';
    ctx.fillRect(0, 0, TRAIN_W, 152);
    ctx.fillRect(0, 208, TRAIN_W, 152);
    ctx.fillStyle = 'rgba(4, 6, 14, 0.62)';
    ctx.fillRect(0, 152, TRAIN_W, 16);
    ctx.fillRect(0, 192, TRAIN_W, 16);
    // Soft breathing cue text
    const breathA = 0.55 + 0.35 * Math.sin(t * 2.2);
    ctx.fillStyle = `rgba(226, 232, 240, ${breathA.toFixed(2)})`;
    ctx.font = 'bold 11px monospace';
    ctx.fillText('闭眼装睡中 · 保持静止呼吸……', 238, 184);
  }
}

// ============================================================================
// Foreground Sill Framing (gives crisp diorama depth)
// ============================================================================

function drawForegroundFrame(ctx: CanvasRenderingContext2D, isHd = false) {
  if (isHd) {
    // Sleek 4px undercarriage trim so the full 1280×720 HD carriage floor stays 100% unobstructed!
    rect(ctx, 0, 356, TRAIN_W, 4, '#0a0d13');
    rect(ctx, 0, 355, TRAIN_W, 1, '#334155');
    return;
  }
  // Lower carriage floor-frame sill (y = 318..360)
  rect(ctx, 0, 318, TRAIN_W, 42, '#0a0d13');
  rect(ctx, 0, 318, TRAIN_W, 3, '#1f2937');
  rect(ctx, 0, 321, TRAIN_W, 1, '#334155');
  drawRivetStrip(ctx, 18, 326, 22, 29, 0, '#475569', '#05070a');
}

function drawTrainHorrorGrime(ctx: CanvasRenderingContext2D, state: TrainRenderState) {
  const dawn = clamp01(state.endingDawnProgress);
  const escalation = clamp01(
    state.horrorEscalation ?? (state.carriageIndex === 0 ? 0 : Math.min(1, state.carriageIndex * 0.25))
  );
  const grimeIntensity = (1 - dawn) * 0.92 * escalation;
  if (grimeIntensity <= 0.02) return;

  switch (state.carriageIndex) {
    case 0:
      // 01号硬座：44号禁忌座旁暗红手印/血渍、钢门隔板爪痕、角落蛛网、窗外夜暗红眼
      renderHorrorSceneDetails(ctx, state.time, {
        bloodstains: [
          { x: 492, y: 196, scale: 1.05, drip: true },
          { x: 468, y: 266, scale: 0.95 },
        ],
        scratches: [
          { x: 576, y: 150, count: 4, len: 20 },
          { x: 454, y: 186, count: 3, len: 14 },
        ],
        cobwebs: [
          { corner: 'tl', size: 28 },
          { corner: 'tr', size: 26 },
        ],
        shadowEyes: { x: 492, y: 112, color: '#ef4444' },
        intensity: grimeIntensity,
      });
      break;
    case 1:
      // 02号餐车：餐车地毯血渍、隔板爪痕、角落蛛网、窗外红眼
      renderHorrorSceneDetails(ctx, state.time, {
        bloodstains: [{ x: 448, y: 268, scale: 0.95 }],
        scratches: [{ x: 54, y: 148, count: 4, len: 18 }],
        cobwebs: [
          { corner: 'tl', size: 24 },
          { corner: 'tr', size: 24 },
        ],
        shadowEyes: { x: 496, y: 112, color: '#ef4444' },
        intensity: grimeIntensity * 0.85,
      });
      break;
    case 2:
      // 03号软卧：磨砂门旁血渍、右隔板门爪痕、角落蛛网、夜窗红眼
      renderHorrorSceneDetails(ctx, state.time, {
        bloodstains: [
          { x: 506, y: 232, scale: 1.0, drip: true },
          { x: 542, y: 264, scale: 0.85 },
        ],
        scratches: [
          { x: 546, y: 152, count: 4, len: 22 },
          { x: 416, y: 158, count: 3, len: 16 },
        ],
        cobwebs: [
          { corner: 'tl', size: 30 },
          { corner: 'tr', size: 28 },
        ],
        shadowEyes: { x: 126, y: 114, color: '#ef4444' },
        intensity: grimeIntensity,
      });
      break;
    case 3:
      // 04号盥洗室：铜盆下暗红滴渍、铜镜旁爪痕、角落蛛网、霜窗后红眼
      renderHorrorSceneDetails(ctx, state.time, {
        bloodstains: [
          { x: 294, y: 230, scale: 1.1, drip: true },
          { x: 218, y: 182, scale: 0.85, drip: true },
        ],
        scratches: [
          { x: 454, y: 136, count: 4, len: 20 },
          { x: 544, y: 162, count: 3, len: 18 },
        ],
        cobwebs: [
          { corner: 'tl', size: 26 },
          { corner: 'tr', size: 28 },
        ],
        shadowEyes: { x: 146, y: 118, color: '#ef4444' },
        intensity: grimeIntensity,
      });
      break;
    case 4:
      // 05号行李车：行李门旁血渍手印、伪造红闸下滴渍、隔板与木箱爪痕、铁栅窗红眼
      renderHorrorSceneDetails(ctx, state.time, {
        bloodstains: [
          { x: 576, y: 222, scale: 1.15, drip: true },
          { x: 218, y: 180, scale: 0.9, drip: true },
        ],
        scratches: [
          { x: 552, y: 144, count: 4, len: 22 },
          { x: 166, y: 212, count: 3, len: 16 },
        ],
        cobwebs: [
          { corner: 'tl', size: 32 },
          { corner: 'tr', size: 30 },
        ],
        shadowEyes: { x: 322, y: 98, color: '#ef4444' },
        intensity: grimeIntensity,
      });
      break;
    case 5:
    default:
      // 06号驾驶舱：红闸旁暗渍、钢板爪痕、侧舷窗红眼（随破晓完全消散）
      renderHorrorSceneDetails(ctx, state.time, {
        bloodstains: [{ x: 556, y: 248, scale: 0.9 }],
        scratches: [{ x: 122, y: 158, count: 4, len: 18 }],
        cobwebs: [{ corner: 'tl', size: 24 }],
        shadowEyes: { x: 106, y: 112, color: '#ef4444' },
        intensity: grimeIntensity * 0.82,
      });
      break;
  }
}

function buildTrainPixelcorePreset(state: TrainRenderState): PixelcoreLightingPreset {
  const idx = state.carriageIndex;
  const dawn = clamp01(state.endingDawnProgress);
  const escalation = clamp01(
    state.horrorEscalation ?? (idx === 0 ? 0 : Math.min(1, idx * 0.25))
  );
  const otherworld =
    Boolean(state.otherworldActive) ||
    (escalation >= 0.55 && dawn < 0.45) ||
    state.stageCue === 'red_glow';

  const lightsOff = state.blackoutActive || state.stageCue === 'blackout_brief';
  const dim = lightsOff ? 0.28 : Math.max(0.45, 1 - state.flickerIntensity * 0.45);
  const elecFlicker = Math.min(0.22, 0.14 + state.flickerIntensity * 0.08);

  // Balanced ambient shade (0.10–0.20) so characters & props remain crisp and readable
  const ambientRgb =
    dawn > 0.5
      ? '36, 26, 22'
      : otherworld
        ? '26, 10, 22'
        : '12, 16, 34';
  const baseAmbient = otherworld ? 0.18 : 0.13;
  const ambientAlpha = Math.max(
    0.1,
    Math.min(0.2, (baseAmbient + (idx === 2 || idx === 4 ? 0.02 : 0)) * (1 - dawn * 0.3))
  );

  const fluorRgb = otherworld ? '194, 222, 246' : '214, 240, 255';
  const brassRgb = otherworld ? '255, 152, 92' : '255, 198, 112';
  const moonRgb =
    dawn > 0.45
      ? '255, 226, 156'
      : otherworld
        ? '216, 154, 186'
        : '196, 224, 255';

  const crevices = [
    { y: 256, thickness: 4, alpha: 0.36 },
    { y: 40, thickness: 3, alpha: 0.26 },
  ];

  switch (idx) {
    case 0:
      // Carriage 01: Hard Seat — 3 fluorescent strips + 3 moonlit windows + polished green aisle
      return {
        ambientRgb,
        ambientAlpha,
        edgeVignetteAlpha: 0.13,
        edgeVignetteRgb: otherworld ? '18, 6, 16' : '10, 12, 24',
        crevices,
        shafts: [
          { x: 92, y: 80, width: 48, slantX: 46, height: 194, rgb: moonRgb, alpha: 0.09, floorLanding: true, motes: 5, seed: 11 },
          { x: 268, y: 80, width: 48, slantX: 44, height: 194, rgb: moonRgb, alpha: 0.09, floorLanding: true, motes: 5, seed: 22 },
          { x: 444, y: 80, width: 48, slantX: 42, height: 194, rgb: moonRgb, alpha: 0.09, floorLanding: true, motes: 5, seed: 33 },
        ],
        pools: [
          { x: 150, y: 42, radius: 66, rgb: fluorRgb, intensity: 0.2 * dim, aspect: 0.62, flicker: elecFlicker, seed: 1.1 },
          { x: 320, y: 42, radius: 68, rgb: fluorRgb, intensity: 0.21 * dim, aspect: 0.62, flicker: elecFlicker, seed: 2.3 },
          { x: 490, y: 42, radius: 66, rgb: fluorRgb, intensity: 0.2 * dim, aspect: 0.62, flicker: elecFlicker, seed: 3.5 },
          { x: 150, y: 274, radius: 84, rgb: fluorRgb, intensity: 0.12 * dim, aspect: 0.3, flicker: elecFlicker, seed: 4.1 },
          { x: 320, y: 274, radius: 92, rgb: fluorRgb, intensity: 0.13 * dim, aspect: 0.3, flicker: elecFlicker, seed: 5.2 },
          { x: 490, y: 274, radius: 84, rgb: fluorRgb, intensity: 0.12 * dim, aspect: 0.3, flicker: elecFlicker, seed: 6.4 },
          // Antique brass pocketwatch glint on center tea table
          { x: 345, y: 208, radius: 44, rgb: brassRgb, intensity: 0.14, aspect: 0.72, flicker: 0.06, seed: 7.1 },
        ],
        speculars: [
          { x: 156, y: 276, width: 76, height: 14, rgb: fluorRgb, alpha: 0.14 * dim, seed: 1 },
          { x: 324, y: 280, width: 92, height: 14, rgb: moonRgb, alpha: 0.14, seed: 2 },
          { x: 494, y: 276, width: 76, height: 14, rgb: fluorRgb, alpha: 0.13 * dim, seed: 3 },
        ],
        framing: 'carriage_pillars',
        framingColor: '#0d0b18',
      };

    case 1:
      // Carriage 02: Dining Car — warm brass wall sconces, booth green table lamp & 2 panoramic windows
      return {
        ambientRgb,
        ambientAlpha,
        edgeVignetteAlpha: 0.14,
        edgeVignetteRgb: otherworld ? '18, 6, 16' : '12, 9, 22',
        crevices,
        shafts: [
          { x: 248, y: 80, width: 56, slantX: 44, height: 194, rgb: moonRgb, alpha: 0.09, floorLanding: true, motes: 5, seed: 41 },
          { x: 434, y: 80, width: 56, slantX: 40, height: 194, rgb: moonRgb, alpha: 0.09, floorLanding: true, motes: 5, seed: 52 },
        ],
        pools: [
          // Wall brass sconces
          { x: 96, y: 112, radius: 66, rgb: brassRgb, intensity: 0.23 * dim, aspect: 0.8, flicker: 0.08, seed: 8.1 },
          { x: 392, y: 112, radius: 66, rgb: brassRgb, intensity: 0.23 * dim, aspect: 0.8, flicker: 0.08, seed: 9.2 },
          // Green-shaded brass booth table lamp + warm dining aisle pool
          { x: 280, y: 198, radius: 74, rgb: brassRgb, intensity: 0.24 * dim, aspect: 0.72, flicker: 0.07, seed: 10.4 },
          { x: 280, y: 274, radius: 96, rgb: brassRgb, intensity: 0.14 * dim, aspect: 0.3, flicker: 0.07, seed: 11.3 },
          // Overhead subtle dining strip
          { x: 482, y: 44, radius: 62, rgb: fluorRgb, intensity: 0.14 * dim, aspect: 0.64, flicker: elecFlicker, seed: 12.1 },
        ],
        speculars: [
          { x: 164, y: 276, width: 72, height: 14, rgb: brassRgb, alpha: 0.14 * dim, seed: 4 },
          { x: 312, y: 280, width: 92, height: 14, rgb: brassRgb, alpha: 0.15 * dim, seed: 5 },
          { x: 478, y: 276, width: 76, height: 14, rgb: moonRgb, alpha: 0.13, seed: 6 },
        ],
        framing: 'carriage_pillars',
        framingColor: '#0d0b18',
      };

    case 2:
      // Carriage 03: Sleeper Car — left moonlit berth window, warm brass reading lamp & frosted door spill
      return {
        ambientRgb,
        ambientAlpha,
        edgeVignetteAlpha: 0.15,
        edgeVignetteRgb: otherworld ? '18, 6, 16' : '10, 10, 24',
        crevices,
        shafts: [
          { x: 86, y: 82, width: 52, slantX: 52, height: 192, rgb: moonRgb, alpha: 0.1, floorLanding: true, motes: 5, seed: 61 },
          { x: 444, y: 142, width: 42, slantX: -28, height: 132, rgb: fluorRgb, alpha: 0.08 * dim, floorLanding: true, motes: 5, seed: 72 },
        ],
        pools: [
          // Dim overhead sleeper corridor strip
          { x: 218, y: 44, radius: 64, rgb: fluorRgb, intensity: 0.16 * dim, aspect: 0.62, flicker: elecFlicker, seed: 13.1 },
          // Warm brass berth reading lamp & floor splash
          { x: 362, y: 196, radius: 74, rgb: brassRgb, intensity: 0.24 * dim, aspect: 0.78, flicker: 0.08, seed: 14.2 },
          { x: 348, y: 274, radius: 92, rgb: brassRgb, intensity: 0.14 * dim, aspect: 0.3, flicker: 0.08, seed: 15.3 },
          // Frosted corridor check-in door cool glow
          { x: 465, y: 172, radius: 58, rgb: fluorRgb, intensity: 0.15 * dim, aspect: 0.85, flicker: elecFlicker, seed: 16.5 },
        ],
        speculars: [
          { x: 152, y: 276, width: 74, height: 14, rgb: moonRgb, alpha: 0.14, seed: 7 },
          { x: 334, y: 280, width: 84, height: 14, rgb: brassRgb, alpha: 0.14 * dim, seed: 8 },
          { x: 468, y: 276, width: 70, height: 14, rgb: fluorRgb, alpha: 0.13 * dim, seed: 9 },
        ],
        framing: 'carriage_pillars',
        framingColor: '#0d0b18',
      };

    case 3:
      // Carriage 04: Washroom Corridor — frosted window moonlight, caged overhead fluorescent & brass mirror sheen
      return {
        ambientRgb,
        ambientAlpha,
        edgeVignetteAlpha: 0.14,
        edgeVignetteRgb: otherworld ? '18, 6, 16' : '9, 14, 22',
        crevices,
        shafts: [
          { x: 112, y: 90, width: 46, slantX: 52, height: 184, rgb: moonRgb, alpha: 0.1, floorLanding: true, motes: 5, seed: 81 },
        ],
        pools: [
          // Overhead caged damp fluorescent lamp + tiled aisle landing
          { x: 321, y: 44, radius: 74, rgb: fluorRgb, intensity: 0.22 * dim, aspect: 0.64, flicker: Math.min(0.22, elecFlicker + 0.02), seed: 17.1 },
          { x: 321, y: 274, radius: 102, rgb: fluorRgb, intensity: 0.14 * dim, aspect: 0.3, flicker: elecFlicker, seed: 18.2 },
          // Warm brass mirror frame & basin sconce bounce
          { x: 412, y: 158, radius: 64, rgb: brassRgb, intensity: 0.16 * dim, aspect: 0.85, flicker: 0.08, seed: 19.4 },
          { x: 294, y: 212, radius: 52, rgb: state.faucetRed ? '255, 92, 92' : fluorRgb, intensity: 0.13, aspect: 0.72, flicker: 0.08, seed: 20.1 },
        ],
        speculars: [
          { x: 168, y: 276, width: 72, height: 14, rgb: moonRgb, alpha: 0.15, seed: 10 },
          { x: 312, y: 282, width: 96, height: 14, rgb: fluorRgb, alpha: 0.16 * dim, seed: 11 },
          { x: 438, y: 276, width: 70, height: 14, rgb: brassRgb, alpha: 0.13 * dim, seed: 12 },
        ],
        framing: 'carriage_pillars',
        framingColor: '#0d0b18',
      };

    case 4:
      // Carriage 05: Postal Luggage Car — 3 barred high windows, twin caged industrial sconces & steel floor sheen
      return {
        ambientRgb,
        ambientAlpha,
        edgeVignetteAlpha: 0.16,
        edgeVignetteRgb: otherworld ? '18, 6, 16' : '9, 12, 20',
        crevices,
        shafts: [
          { x: 102, y: 76, width: 44, slantX: 48, height: 198, rgb: moonRgb, alpha: 0.09, floorLanding: true, motes: 5, seed: 91 },
          { x: 284, y: 76, width: 44, slantX: 46, height: 198, rgb: moonRgb, alpha: 0.09, floorLanding: true, motes: 5, seed: 102 },
          { x: 462, y: 76, width: 44, slantX: 44, height: 198, rgb: moonRgb, alpha: 0.09, floorLanding: true, motes: 5, seed: 113 },
        ],
        pools: [
          // Overhead caged industrial brass-filament bulbs
          { x: 174, y: 56, radius: 68, rgb: brassRgb, intensity: 0.21 * dim, aspect: 0.72, flicker: elecFlicker, seed: 21.1 },
          { x: 424, y: 56, radius: 68, rgb: brassRgb, intensity: 0.21 * dim, aspect: 0.72, flicker: elecFlicker, seed: 22.3 },
          { x: 174, y: 274, radius: 86, rgb: brassRgb, intensity: 0.12 * dim, aspect: 0.3, flicker: elecFlicker, seed: 23.2 },
          { x: 424, y: 274, radius: 86, rgb: brassRgb, intensity: 0.12 * dim, aspect: 0.3, flicker: elecFlicker, seed: 24.4 },
          // Cool overhead cargo door indicator spill
          { x: 564, y: 146, radius: 54, rgb: fluorRgb, intensity: 0.13 * dim, aspect: 0.78, flicker: elecFlicker, seed: 25.1 },
        ],
        speculars: [
          { x: 158, y: 276, width: 74, height: 14, rgb: moonRgb, alpha: 0.14, seed: 13 },
          { x: 326, y: 280, width: 88, height: 14, rgb: brassRgb, alpha: 0.13 * dim, seed: 14 },
          { x: 492, y: 276, width: 74, height: 14, rgb: moonRgb, alpha: 0.14, seed: 15 },
        ],
        framing: 'carriage_pillars',
        framingColor: '#0d0b18',
      };

    case 5:
    default:
      // Carriage 06: Steam Locomotive Cab — firebox embers, brass gauge sconce, cab fluorescent & panoramic windshield shaft
      return {
        ambientRgb,
        ambientAlpha,
        edgeVignetteAlpha: 0.14,
        edgeVignetteRgb: otherworld ? '18, 6, 16' : '10, 12, 22',
        crevices,
        shafts: [
          { x: 80, y: 82, width: 38, slantX: 42, height: 190, rgb: moonRgb, alpha: 0.09, floorLanding: true, motes: 5, seed: 121 },
          { x: 492, y: 66, width: 64, slantX: -72, height: 208, rgb: moonRgb, alpha: dawn > 0.3 ? 0.13 : 0.1, floorLanding: true, motes: 6, seed: 132 },
        ],
        pools: [
          // Left steam firebox furnace warm embers + hearth floor splash
          { x: 85, y: 222, radius: 74, rgb: '255, 168, 82', intensity: 0.25, aspect: 0.78, flicker: 0.1, seed: 26.1 },
          { x: 108, y: 274, radius: 88, rgb: '255, 168, 82', intensity: 0.16, aspect: 0.32, flicker: 0.1, seed: 27.2 },
          // Brass pressure gauge sconce
          { x: 210, y: 156, radius: 62, rgb: brassRgb, intensity: 0.19 * dim, aspect: 0.78, flicker: 0.08, seed: 28.4 },
          // Overhead cab fluorescent strip
          { x: 332, y: 44, radius: 68, rgb: fluorRgb, intensity: 0.18 * dim, aspect: 0.62, flicker: elecFlicker, seed: 29.5 },
          // Front locomotive control console glow
          { x: 486, y: 208, radius: 72, rgb: dawn > 0.4 ? '255, 226, 148' : brassRgb, intensity: 0.18, aspect: 0.72, flicker: 0.07, seed: 30.1 },
        ],
        speculars: [
          { x: 120, y: 276, width: 78, height: 14, rgb: '255, 184, 102', alpha: 0.16, seed: 16 },
          { x: 306, y: 280, width: 88, height: 14, rgb: fluorRgb, alpha: 0.13 * dim, seed: 17 },
          { x: 466, y: 276, width: 84, height: 14, rgb: moonRgb, alpha: 0.15, seed: 18 },
        ],
        framing: 'carriage_pillars',
        framingColor: '#0d0b18',
      };
  }
}

// ============================================================================
// Independent Stateful Interactive Mechanisms Layer (Over HD Instance Backdrop)
// ============================================================================

function drawTrainHdBulkheadLatchLever(
  ctx: CanvasRenderingContext2D,
  state: TrainRenderState,
  slide: number
): void {
  const lx = 562;
  const ly = 148;
  // Riveted cast-iron housing plate mounted beside right bulkhead door (TRAIN_SPECIAL_RECTS.bulkhead_lever: x:560, y:146)
  bevelRect(ctx, lx, ly, 24, 52, '#3b4654', '#0e131b');
  rect(ctx, lx + 3, ly + 4, 18, 44, '#242d38');
  drawRivetStrip(ctx, lx + 2, ly + 3, 2, 18, 0, '#94a3b8', '#0f172a');
  drawRivetStrip(ctx, lx + 2, ly + 47, 2, 18, 0, '#94a3b8', '#0f172a');
  rect(ctx, lx + 9, ly + 10, 6, 32, '#090d14');
  // Indicator pip on housing top (amber locked -> bright emerald thrown)
  rect(ctx, lx + 9, ly + 5, 6, 3, slide > 0.5 ? '#34d399' : '#f59e0b');
  if (slide > 0.5) {
    drawLayeredGlow(ctx, lx + 12, ly + 6, 11, 8, 52, 211, 153, 0.34, 3);
  }
  // Rotating forged iron lever arm (flips UP -> DOWN as slide 0 -> 1!)
  const pivotX = lx + 12;
  const pivotY = ly + 26;
  const leverAngleDeg = lerpNum(-54, 58, slide);
  ctx.save();
  try {
    ctx.translate(pivotX, pivotY);
    ctx.rotate((leverAngleDeg * Math.PI) / 180);
    rect(ctx, -20, -2, 22, 4, '#94a3b8');
    rect(ctx, -19, -2, 20, 1, '#e2e8f0');
    bevelRect(ctx, -25, -5, 8, 10, slide > 0.5 ? '#10b981' : '#d97706', '#1e1307');
    rect(ctx, -23, -3, 3, 6, slide > 0.5 ? '#a7f3d0' : '#fef08a');
  } finally {
    ctx.restore();
  }
  bevelRect(ctx, pivotX - 4, pivotY - 4, 8, 8, '#64748b', '#0f172a');
  px(ctx, pivotX - 1, pivotY - 1, '#e2e8f0');

  if (state.hoveredSpecialId === 'bulkhead_lever' || state.showHints) {
    const isHov = state.hoveredSpecialId === 'bulkhead_lever';
    const brCol = isHov ? '#6ee7b7' : 'rgba(52, 211, 153, 0.78)';
    const r = TRAIN_SPECIAL_RECTS.bulkhead_lever;
    const arm = 6;
    ctx.fillStyle = brCol;
    ctx.fillRect(r.x - 1, r.y - 1, arm, 2);
    ctx.fillRect(r.x - 1, r.y - 1, 2, arm);
    ctx.fillRect(r.x + r.w + 1 - arm, r.y - 1, arm, 2);
    ctx.fillRect(r.x + r.w - 1, r.y - 1, 2, arm);
    ctx.fillRect(r.x - 1, r.y + r.h - 1, arm, 2);
    ctx.fillRect(r.x - 1, r.y + r.h + 1 - arm, 2, arm);
    ctx.fillRect(r.x + r.w + 1 - arm, r.y + r.h - 1, arm, 2);
    ctx.fillRect(r.x + r.w - 1, r.y + r.h + 1 - arm, 2, arm);
    const tag = slide > 0.5 ? '✓ 钢门拉闸已开' : '◈ 扳下铁闸开门';
    ctx.save();
    try {
      ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
      const tw = Math.ceil(ctx.measureText(tag).width);
      const pw = tw + 12;
      const px0 = Math.min(TRAIN_W - pw - 4, Math.max(8, Math.round(r.x + r.w / 2 - pw / 2)));
      const py0 = r.y - 20;
      drawSteppedPill(ctx, px0, py0, pw, 15, 'rgba(10, 28, 26, 0.92)', '#34d399', 'rgba(167, 243, 208, 0.6)');
      ctx.fillStyle = '#a7f3d0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, px0 + Math.floor(pw / 2), py0 + 8);
    } finally {
      ctx.restore();
    }
  }
}

function drawTrainHdInteractiveMechanisms(
  ctx: CanvasRenderingContext2D,
  state: TrainRenderState,
  bob: number
): void {
  const idx = state.carriageIndex;
  const t = state.time;
  const dawn = clamp01(state.endingDawnProgress);
  const pulse = 0.68 + 0.32 * Math.sin(t * 4.2);

  // --- Common Right-Side Exit Door Lock Status Indicator (Carriages 0..4, x:594, y:120) ---
  if (idx < 5) {
    const hasBulkheadMech = idx === 2 || idx === 3;
    const slide = hasBulkheadMech
      ? clamp01(state.bulkheadDoorSlide ?? (state.doorUnlocked ? 1 : 0))
      : 0;
    const lampOpen = state.doorUnlocked || slide > 0.6;

    // Sliding corridor doorway gap spill when bulkhead door slides open
    if (slide > 0.02) {
      const openW = Math.min(34, Math.round(slide * 32));
      rect(ctx, 598, 141 + bob, openW, 128, '#081318');
      ctx.fillStyle = `rgba(16, 185, 129, ${(0.24 * slide).toFixed(3)})`;
      ctx.fillRect(598, 142 + bob, openW, 126);
      ctx.fillStyle = `rgba(253, 224, 71, ${(0.16 * slide).toFixed(3)})`;
      ctx.fillRect(598, 144 + bob, Math.max(2, Math.round(openW * 0.45)), 122);
    }

    // Crisp Exit Door Status Lamp (Locked Crimson LED vs Unlocked Emerald LED)
    bevelRect(ctx, 605, 120 + bob, 20, 12, '#1e293b', '#090d14');
    rect(ctx, 610, 123 + bob, 10, 6, lampOpen ? '#22c55e' : '#ef4444');
    rect(ctx, 612, 124 + bob, 4, 2, lampOpen ? '#bbf7d0' : '#fecaca');
    if (lampOpen) {
      drawLayeredGlow(ctx, 615, 126 + bob, 24, 16, 34, 197, 94, 0.36 * pulse, 4);
    } else {
      drawLayeredGlow(ctx, 615, 126 + bob, 18, 13, 239, 68, 68, 0.30, 3);
    }

    // Gleaming brass door handle highlight (shifts cleanly with bulkhead slide)
    const handleX = Math.min(626, 600 + Math.round(slide * 26));
    bevelRect(ctx, handleX, 204 + bob, 7, 22, '#caa04f', '#2e200b');
    rect(ctx, handleX + 2, 207 + bob, 2, 14, '#fef08a');
    if (lampOpen) {
      drawLayeredGlow(ctx, handleX + 3, 215 + bob, 12, 16, 250, 204, 21, 0.24 * pulse, 2);
    }
  }

  switch (idx) {
    case 0: {
      // Carriage 01: Hard Seat — subtle window rain/moon shimmer across 3 windows
      ctx.fillStyle = dawn > 0.5 ? 'rgba(255, 240, 200, 0.14)' : 'rgba(203, 213, 225, 0.13)';
      for (const wx of [76, 252, 428]) {
        for (let r = 0; r < 5; r++) {
          const rx = wx + ((r * 31 + Math.floor(t * 88)) % 122);
          const ry = 80 + bob + ((r * 17 + Math.floor(t * 42)) % 82);
          ctx.fillRect(rx, ry, 2, 1);
          ctx.fillRect(rx - 2, ry + 1, 2, 1);
        }
      }
      // Glowing manual booklet on Seat 12 table (TRAIN_CLUE_RECTS.seat12_manual: x:146..196, y:210..276)
      bevelRect(ctx, 160, 214 + bob, 20, 11, '#fef3c7', '#78350f');
      rect(ctx, 163, 217 + bob, 14, 1, '#92400e');
      rect(ctx, 163, 220 + bob, 10, 1, '#b91c1c');
      drawLayeredGlow(ctx, 170, 219 + bob, 16, 10, 253, 224, 71, 0.24 * pulse, 3);

      // Center tea table pocketwatch glint (x:320, y:214)
      drawLayeredGlow(ctx, 320, 214 + bob, 13, 10, 250, 204, 21, 0.24 * pulse, 3);
      px(ctx, 319, 212 + bob, '#fef9c3');

      // Seat 44 note on right tea table (TRAIN_CLUE_RECTS.seat44_note: x:432..486, y:210..276)
      bevelRect(ctx, 448, 214 + bob, 16, 8, '#fef08a', '#78350f');
      px(ctx, 452, 217 + bob, '#991b1b');
      px(ctx, 457, 218 + bob, '#78350f');
      drawLayeredGlow(ctx, 456, 218 + bob, 14, 9, 254, 240, 138, 0.22 * pulse, 2);

      // Taboo Seat 44 crimson plaque & eerie seated silhouette shimmer (TRAIN_SPECIAL_RECTS.taboo_seat44: x:492..544, y:174..272)
      bevelRect(ctx, 509, 176 + bob, 18, 11, '#7f1d1d', '#1c1208');
      ctx.fillStyle = '#fecaca';
      ctx.font = 'bold 8px monospace';
      ctx.fillText('44', 513, 184 + bob);
      drawLayeredGlow(ctx, 518, 182 + bob, 16, 10, 225, 29, 72, 0.24 + 0.12 * Math.sin(t * 3.4), 3);
      const ghostA = 0.24 + state.flickerIntensity * 0.26 + (state.san < 55 ? 0.14 : 0);
      const ghostShift = Math.round(Math.sin(t * 1.4) * 1.5);
      ctx.fillStyle = `rgba(10, 14, 22, ${ghostA.toFixed(2)})`;
      ctx.fillRect(512 + ghostShift, 196 + bob, 12, 14);
      ctx.fillRect(507 + ghostShift, 211 + bob, 22, 34);

      if (state.hoveredSpecialId === 'taboo_seat44' || state.showHints) {
        const isHov = state.hoveredSpecialId === 'taboo_seat44';
        const r = TRAIN_SPECIAL_RECTS.taboo_seat44;
        const arm = 6;
        ctx.fillStyle = isHov ? '#fb7185' : 'rgba(225, 29, 72, 0.72)';
        ctx.fillRect(r.x - 1, r.y - 1, arm, 2);
        ctx.fillRect(r.x - 1, r.y - 1, 2, arm);
        ctx.fillRect(r.x + r.w + 1 - arm, r.y - 1, arm, 2);
        ctx.fillRect(r.x + r.w - 1, r.y - 1, 2, arm);
        ctx.fillRect(r.x - 1, r.y + r.h - 1, arm, 2);
        ctx.fillRect(r.x - 1, r.y + r.h + 1 - arm, 2, arm);
        ctx.fillRect(r.x + r.w + 1 - arm, r.y + r.h - 1, arm, 2);
        ctx.fillRect(r.x + r.w - 1, r.y + r.h + 1 - arm, 2, arm);
        const tag = '[!] 44号禁忌空座';
        ctx.save();
        try {
          ctx.font = '700 9px "Microsoft YaHei", "PingFang SC", monospace';
          const tw = Math.ceil(ctx.measureText(tag).width);
          const pw = tw + 12;
          const px0 = Math.min(TRAIN_W - pw - 6, Math.max(8, Math.round(r.x + r.w / 2 - pw / 2)));
          const py0 = r.y - 20;
          drawSteppedPill(ctx, px0, py0, pw, 15, 'rgba(38, 6, 16, 0.92)', '#e11d48', 'rgba(253, 164, 175, 0.6)');
          ctx.fillStyle = '#fecdd3';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, px0 + Math.floor(pw / 2), py0 + 8);
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 1: {
      // Carriage 02: Dining Car — counter ledger (x:118, y:208), dining menu & steam on Table 1 (x:242, y:220), brass service bell on Table 2 (x:368, y:224)
      bevelRect(ctx, 118, 208 + bob, 26, 14, '#fef3c7', '#451a03');
      rect(ctx, 122, 212 + bob, 16, 1, '#991b1b');
      rect(ctx, 122, 216 + bob, 12, 1, '#78350f');
      drawLayeredGlow(ctx, 131, 215 + bob, 18, 12, 251, 191, 36, 0.22 * pulse, 3);

      // Dining menu card & rising noodle steam on booth Table 1 (TRAIN_CLUE_RECTS.dining_menu: x:222..284)
      bevelRect(ctx, 242, 220 + bob, 18, 12, '#fffbeb', '#78350f');
      rect(ctx, 245, 223 + bob, 12, 1, '#b91c1c');
      rect(ctx, 245, 226 + bob, 10, 1, '#78350f');
      for (let s = 0; s < 3; s++) {
        const rise = (t * 14 + s * 6) % 16;
        const sx = 262 + s * 4 + Math.round(Math.sin(t * 2.5 + s) * 2);
        const sy = 212 + bob - rise;
        const sa = Math.max(0, 0.55 - rise / 26);
        ctx.fillStyle = `rgba(241, 245, 249, ${sa.toFixed(2)})`;
        ctx.fillRect(sx, Math.round(sy), 2, 2);
      }

      // Gleaming brass service bell on booth Table 2 (TRAIN_CLUE_RECTS.service_bell: x:342..408)
      const bellX = 368;
      const bellY = 224 + bob;
      bevelRect(ctx, bellX, bellY, 14, 7, '#d4a64a', '#2b1c08');
      rect(ctx, bellX + 3, bellY - 2, 8, 2, '#facc15');
      rect(ctx, bellX + 6, bellY - 4, 2, 2, '#fef08a');
      px(ctx, bellX + 3, bellY + 2, '#fef9c3');
      drawLayeredGlow(ctx, bellX + 7, bellY + 2, 15, 11, 250, 204, 21, 0.24 * pulse, 3);

      // Legacy steward & brass cart when present in non-cast mode
      if (state.stewardX !== null) {
        const stX = Math.round(state.stewardX);
        const fake = state.stewardIsFake;
        const baseY = TRAIN_FLOOR_Y;
        if (!fake) {
          ctx.fillStyle = 'rgba(12, 8, 8, 0.42)';
          ctx.fillRect(stX - 24, baseY - 4, 50, 8);
        }
        const ox = stX + 12;
        const swayY = Math.round(Math.sin(t * 2.2) * 1);
        bevelRect(ctx, ox - 10, baseY - 38 + swayY, 21, 27, '#1e3a5f', '#0b1424');
        bevelRect(ctx, ox - 10, baseY - 58 + swayY, 21, 20, '#7c5d44', '#261a11');
        rect(ctx, ox + 3, baseY - 32 + swayY, 5, 5, fake ? '#dc2626' : '#facc15');
        drawLayeredGlow(ctx, ox + 5, baseY - 30 + swayY, 9, 9, fake ? 220 : 250, fake ? 38 : 204, fake ? 38 : 21, 0.25, 2);
      }
      break;
    }

    case 2: {
      // Carriage 03: Sleeper Car — berth diary (x:108, y:186), knocking curtain ripple (x:424, y:128), iron bulkhead lever (x:560, y:146)
      bevelRect(ctx, 148, 214 + bob, 18, 10, '#fef3c7', '#451a03');
      rect(ctx, 151, 217 + bob, 12, 1, '#92400e');
      rect(ctx, 151, 220 + bob, 9, 1, '#78350f');
      drawLayeredGlow(ctx, 157, 219 + bob, 15, 10, 253, 224, 71, 0.22 * pulse, 2);

      // Drawn berth curtains when player hides inside shelter
      if (state.hiding) {
        bevelRect(ctx, 254, 168 + bob, 60, 92, '#d8d2c3', '#231f1a');
        bevelRect(ctx, 314, 168 + bob, 60, 92, '#d8d2c3', '#231f1a');
        rect(ctx, 313, 172 + bob, 2, 84, '#0f172a');
      }

      // Knocking frosted door / curtain ripple at (x:424, y:128 -> center 465, 172)
      const knockStrength = state.flickerIntensity > 0.14 ? 0.62 : 0.24;
      const kPulse = (((t * 2.4) % 1) + 1) % 1;
      const rad = Math.max(1, Math.round(7 + kPulse * 24));
      ctx.strokeStyle = `rgba(226, 232, 240, ${((1 - kPulse) * knockStrength).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(465, 172 + bob, rad, 0, Math.PI * 2);
      ctx.stroke();

      // Mounted iron bulkhead latch lever (x:560, y:146)
      const slide2 = clamp01(state.bulkheadDoorSlide ?? (state.doorUnlocked ? 1 : 0));
      drawTrainHdBulkheadLatchLever(ctx, state, slide2);
      break;
    }

    case 3: {
      // Carriage 04: Washroom — animated twin HD sink faucets (x=282/350, y=220..244) + HD framed wall mirror (x=422..488, y=128..258)
      const dropPhase = (t * 2.3) % 1;
      const dropY = Math.round(220 + bob + dropPhase * 20);
      if (state.faucetRed) {
        for (const fx of [282, 350]) {
          rect(ctx, fx - 1, 218 + bob, 3, 22, '#991b1b');
          rect(ctx, fx, dropY, 2, 6, '#ef4444');
          px(ctx, fx, dropY, '#fecaca');
          rect(ctx, fx - 14, 238 + bob, 28, 4, '#7f1d1d');
          drawLayeredGlow(ctx, fx, 232 + bob, 18, 12, 220, 38, 38, 0.28 * pulse, 3);
        }
      } else {
        for (const fx of [282, 350]) {
          rect(ctx, fx, dropY, 2, 5, '#7dd3fc');
          px(ctx, fx, dropY, '#e0f2fe');
          rect(ctx, fx - 4, 238 + bob, 9, 2, 'rgba(125, 211, 252, 0.55)');
        }
      }

      // Foggy mirror eerie silhouette shimmer & live player reflection inside the real HD framed mirror (x=422..488, y=128..258)
      const gx = 422;
      const gy = 128 + bob;
      const gw = 66;
      const gh = 130;
      ctx.save();
      try {
        ctx.beginPath();
        ctx.rect(gx, gy, gw, gh);
        ctx.closePath();
        ctx.clip();
        const mirrorCenterX = 455;
        const relX = state.playerX - mirrorCenterX;
        if (Math.abs(relX) < 130) {
          const eerieLag =
            state.flickerIntensity > 0.12 || state.san < 58
              ? Math.sin(t * 1.9) * 6 + (state.walking ? (state.facing === 'right' ? -7 : 7) : 0)
              : 0;
          const reflX = mirrorCenterX + relX * 0.55 + eerieLag;
          const reflY = gy + gh + 14;
          const phase = state.walking ? Math.floor((t * 1000) / 150) % 4 : 0;
          const sprite = getCharacterSpriteCanvas(state.character, phase, false);
          const mirrorFlip = state.facing === 'right';
          const drewNb3 =
            state.character.mode !== 'imageSprite' &&
            drawNb3Sprite(ctx, resolvePlayerNb3SpriteId(state.character), reflX, reflY - 2, {
              facing: mirrorFlip ? 'left' : 'right',
              moving: state.walking,
              timeMs: t * 1000,
              scale: 1.0,
              drawShadow: false,
              alpha: 0.58,
              entityKey: 'train_hd_mirror_refl',
              characterConfig: state.character,
            });
          if (!drewNb3 && sprite.width > 0 && sprite.height > 0) {
            ctx.save();
            try {
              ctx.globalAlpha = 0.58;
              if (mirrorFlip) {
                ctx.translate(Math.round(reflX + 18), Math.round(reflY - 48));
                ctx.scale(-1, 1);
                ctx.drawImage(sprite, 0, 0, 36, 48);
              } else {
                ctx.drawImage(sprite, Math.round(reflX - 18), Math.round(reflY - 48), 36, 48);
              }
            } finally {
              ctx.restore();
            }
          }
        }
        // Subtle mirror condensation shimmer streak
        ctx.globalAlpha = 1;
        ctx.fillStyle = `rgba(204, 251, 241, ${(0.12 + 0.06 * Math.sin(t * 2.2)).toFixed(2)})`;
        ctx.fillRect(gx + 6, gy + 4, 3, gh - 12);
      } finally {
        ctx.restore();
      }

      // Crimson fake emergency brake handle (x:204, y:132)
      drawFakeEmergencyBrakeWallUnit(ctx, state);
      // Mounted iron bulkhead latch lever (x:560, y:146)
      const slide3 = clamp01(state.bulkheadDoorSlide ?? (state.doorUnlocked ? 1 : 0));
      drawTrainHdBulkheadLatchLever(ctx, state, slide3);
      break;
    }

    case 4: {
      // Carriage 05: Luggage Car — mail manifest (x:66..162, y:196..282), stateful sealed crates (TRAIN_CLUE_RECTS.crate_inspect: x:222..368, y:166..226), mist vent wisps (x:432..520, y:162..260), fake brake (x:236, y:112)
      bevelRect(ctx, 90, 214 + bob, 16, 10, '#fef3c7', '#451a03');
      rect(ctx, 93, 217 + bob, 10, 1, '#991b1b');
      drawLayeredGlow(ctx, 98, 219 + bob, 14, 9, 253, 224, 71, 0.2 * pulse, 2);

      const crates: readonly { id: string; x: number; isLiving: boolean }[] = [
        { id: 'crate_a', x: 232, isLiving: true },
        { id: 'crate_b', x: 282, isLiving: false },
        { id: 'crate_c', x: 330, isLiving: true },
      ];
      for (const c of crates) {
        const cx = c.x;
        const cy = 184 + bob;
        const seal = state.sealedBoxes[c.id];
        const crateCenterX = cx + 19;
        const inBeam =
          state.flashlightOn &&
          !state.eyesClosed &&
          !state.hiding &&
          ((state.facing === 'right' && crateCenterX > state.playerX - 10 && crateCenterX < state.playerX + 220) ||
            (state.facing === 'left' && crateCenterX < state.playerX + 10 && crateCenterX > state.playerX - 220));
        if (c.isLiving && inBeam && seal !== 'yellow') {
          const blink = Math.sin(t * 2.8 + cx) > -0.78;
          rect(ctx, cx + 8, cy + 24, 22, 6, '#09060a');
          if (blink) {
            rect(ctx, cx + 12, cy + 26, 4, 2, '#fef08a');
            rect(ctx, cx + 22, cy + 26, 4, 2, '#fef08a');
            px(ctx, cx + 14, cy + 26, '#991b1b');
            px(ctx, cx + 24, cy + 26, '#991b1b');
          }
        }
        if (seal) {
          const sx = cx + 12;
          const sy = cy + 2;
          if (seal === 'yellow') {
            bevelRect(ctx, sx, sy, 14, 34, '#facc15', '#713f12');
            rect(ctx, sx + 4, sy + 5, 6, 2, '#dc2626');
            rect(ctx, sx + 6, sy + 7, 2, 12, '#dc2626');
            rect(ctx, sx + 3, sy + 14, 8, 2, '#dc2626');
            rect(ctx, sx + 5, sy + 22, 4, 6, '#dc2626');
            drawLayeredGlow(ctx, sx + 7, sy + 17, 12, 16, 250, 204, 21, 0.24, 2);
          } else {
            bevelRect(ctx, sx, sy, 14, 34, '#38bdf8', '#0c4a6e');
            rect(ctx, sx + 3, sy + 8, 8, 2, '#e0f2fe');
            rect(ctx, sx + 3, sy + 14, 8, 2, '#e0f2fe');
            rect(ctx, sx + 5, sy + 20, 4, 6, '#e0f2fe');
            drawLayeredGlow(ctx, sx + 7, sy + 17, 12, 16, 56, 189, 248, 0.24, 2);
          }
        }
      }

      // Mist vent grating wisps at (x:446, y:202 -> center 475, 224)
      for (let w = 0; w < 5; w++) {
        const life = (t * 0.55 + w * 0.2) % 1;
        const wx = 456 + w * 9 + Math.round(Math.sin(life * 5 + w) * 6);
        const wy = Math.round(236 + bob - life * 38);
        const wa = Math.sin(life * Math.PI) * 0.42;
        ctx.fillStyle = `rgba(148, 118, 196, ${wa.toFixed(2)})`;
        ctx.fillRect(wx, wy, 7, 3);
      }

      // Crimson fake emergency brake handle (x:204, y:132)
      drawFakeEmergencyBrakeWallUnit(ctx, state);
      break;
    }

    case 5:
    default: {
      // Carriage 06: Locomotive Cab — firebox glow, conductor log & gauges (x:162, y:134), interactive Dawn Emergency Brake / Golden Throttle Lever (x:444, y:162)
      drawLayeredGlow(ctx, 85, 222 + bob, 40, 30, 249, 115, 22, 0.24 + 0.08 * Math.sin(t * 7), 3);

      // Ticking pressure gauge needles & conductor log gleam (TRAIN_CLUE_RECTS.conductor_log: x:78..174, y:216..290)
      for (let i = 0; i < 3; i++) {
        const gx = 180 + i * 30;
        const gy = 160 + bob;
        const needleAng = -2.2 + ((i * 0.7 + Math.sin(t * (2.6 + i * 0.9)) * 0.45 + 1.4) % 2.4);
        ctx.strokeStyle = i === 2 ? '#dc2626' : '#0f172a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(Math.round(gx + Math.cos(needleAng) * 7), Math.round(gy + Math.sin(needleAng) * 7));
        ctx.stroke();
      }
      drawLayeredGlow(ctx, 126, 242 + bob, 20, 14, 253, 224, 71, 0.2 * pulse, 2);

      // Interactive Dawn Throttle / Emergency Brake Lever (TRAIN_CLUE_RECTS.dawn_brake: x:422..570, y:196..282)
      const throttle = clamp01(state.throttlePush ?? (dawn > 0.1 ? 1 : 0));
      const emeraldLit = throttle > 0.35 || dawn > 0.15;
      // 3 Emerald steam-pressure indicator LEDs (aligned inside x:422..464)
      for (let g = 0; g < 3; g++) {
        const gx = 424 + g * 13;
        const gy = 220 + bob;
        bevelRect(ctx, gx, gy, 12, 12, '#1e293b', '#090d14');
        rect(ctx, gx + 3, gy + 3, 6, 6, emeraldLit ? '#34d399' : '#475569');
        if (emeraldLit) {
          drawLayeredGlow(ctx, gx + 6, gy + 6, 12, 12, 16, 185, 129, 0.36 * Math.max(throttle, dawn), 3);
        }
      }
      // Pivoting brass dawn throttle lever (-35° -> +40°)
      const pivotX = 486;
      const pivotY = 232 + bob;
      const throttleAngleDeg = lerpNum(-35, 40, throttle);
      bevelRect(ctx, 464, 214 + bob, 44, 26, '#78561e', '#1c1205');
      rect(ctx, 468, 218 + bob, 36, 18, '#0b0f17');
      ctx.save();
      try {
        ctx.translate(pivotX, pivotY);
        ctx.rotate((throttleAngleDeg * Math.PI) / 180);
        rect(ctx, -3, -46, 6, 46, '#b45309');
        rect(ctx, -2, -45, 3, 44, '#fbbf24');
        bevelRect(ctx, -14, -56, 28, 12, emeraldLit ? '#f59e0b' : '#2563eb', '#1e1307');
        rect(ctx, -11, -54, 22, 3, emeraldLit ? '#fef08a' : '#93c5fd');
        rect(ctx, -3, -53, 6, 6, emeraldLit ? '#34d399' : '#60a5fa');
      } finally {
        ctx.restore();
      }
      bevelRect(ctx, pivotX - 6, pivotY - 5, 12, 10, '#d97706', '#2e1a05');

      const handleRad = ((throttleAngleDeg - 90) * Math.PI) / 180;
      const tipX = pivotX + Math.cos(handleRad) * 50;
      const tipY = pivotY + Math.sin(handleRad) * 50;
      const dawnGlow = Math.max(throttle, dawn);
      if (emeraldLit) {
        drawLayeredGlow(ctx, tipX, tipY, 26, 22, 251, 191, 36, 0.42 * dawnGlow, 4);
        drawLayeredGlow(ctx, 540, 120 + bob, 78, 56, 253, 224, 130, 0.36 * dawnGlow, 4);
        for (let r = 0; r < 3; r++) {
          const rx = 468 + r * 48;
          ctx.fillStyle = `rgba(254, 240, 138, ${(0.22 * dawnGlow).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(rx, 60 + bob);
          ctx.lineTo(rx + 26, 60 + bob);
          ctx.lineTo(rx - 14, 174 + bob);
          ctx.lineTo(rx - 34, 174 + bob);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        drawLayeredGlow(ctx, tipX, tipY, 20, 16, 59, 130, 246, 0.30, 3);
      }

      // Red emergency brake handle (x:548, aligned cleanly within dawn_brake y:196..282)
      rect(ctx, 546, 210 + bob, 4, 36, '#cbd5e1');
      bevelRect(ctx, 536, 202 + bob, 24, 12, '#dc2626', '#450a0a');
      rect(ctx, 539, 204 + bob, 18, 3, '#fca5a5');
      drawLayeredGlow(ctx, 548, 208 + bob, 18, 12, 239, 68, 68, 0.30, 3);
      break;
    }
  }
}

// ============================================================================
// Main Exported Renderer Entrypoint
// ============================================================================

export function renderAnomalyTrainCarriage(
  ctx: CanvasRenderingContext2D,
  rawState: TrainRenderState
): void {
  if (
    ctx.canvas &&
    (!Number.isFinite(ctx.canvas.width) ||
      !Number.isFinite(ctx.canvas.height) ||
      ctx.canvas.width <= 0 ||
      ctx.canvas.height <= 0)
  ) {
    return;
  }

  const safeTime = Number.isFinite(rawState.time) ? Math.max(0, rawState.time) : 0;
  const safePlayerX = Number.isFinite(rawState.playerX) ? rawState.playerX : TRAIN_W / 2;
  const safePlayerHopY =
    rawState.playerHopY !== undefined && Number.isFinite(rawState.playerHopY)
      ? rawState.playerHopY
      : 0;
  const safeWalkTargetX =
    rawState.walkTargetX != null && Number.isFinite(rawState.walkTargetX)
      ? rawState.walkTargetX
      : null;
  const safeStoryActors = rawState.storyActors
    ?.filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y))
    .map((a) => (Number.isFinite(a.hopOffset) ? a : { ...a, hopOffset: 0 }));
  const state: TrainRenderState = {
    ...rawState,
    time: safeTime,
    playerX: safePlayerX,
    playerHopY: safePlayerHopY,
    walkTargetX: safeWalkTargetX,
    san: Number.isFinite(rawState.san) ? rawState.san : 100,
    flickerIntensity: clamp01(rawState.flickerIntensity),
    endingDawnProgress: clamp01(rawState.endingDawnProgress),
    mistX: rawState.mistX !== null && Number.isFinite(rawState.mistX) ? rawState.mistX : null,
    stewardX:
      rawState.stewardX !== null && Number.isFinite(rawState.stewardX) ? rawState.stewardX : null,
    bulkheadDoorSlide:
      rawState.bulkheadDoorSlide !== undefined ? clamp01(rawState.bulkheadDoorSlide) : undefined,
    throttlePush:
      rawState.throttlePush !== undefined ? clamp01(rawState.throttlePush) : undefined,
    horrorEscalation:
      rawState.horrorEscalation !== undefined ? clamp01(rawState.horrorEscalation) : undefined,
    storyActors: safeStoryActors,
  };

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    let camApplied = false;
    let renderCompleted = false;
    try {
      camApplied = beginCinematicCameraTransform(ctx, state.cinematicCam, TRAIN_W, TRAIN_H);

      // Subtle periodic clickety-clack train wheel micro-bob (1px rhythmic pulse, gated under reducedMotion)
      const reducedMotion = isPixelcoreReducedMotion();
      const dawn = clamp01(state.endingDawnProgress);
      const bob = reducedMotion || dawn > 0.85 ? 0 : Math.sin(state.time * 7.2) > 0.78 ? 1 : 0;

      // 1. HD Instance Room Backdrop (+ Independent Stateful Interactive Mechanisms) OR Procedural Fallback
      const hdSceneId = TRAIN_HD_SCENE_IDS[state.carriageIndex] ?? TRAIN_HD_SCENE_IDS[0];
      const baseEsc = clamp01(
        state.horrorEscalation ?? (state.carriageIndex === 0 ? 0 : Math.min(1, state.carriageIndex * 0.25))
      );
      const hdOtherworldAlpha =
        Boolean(state.otherworldActive) ||
        (baseEsc >= 0.55 && dawn < 0.45) ||
        state.stageCue === 'red_glow'
          ? clamp01(baseEsc * (1 - dawn))
          : 0;

      if (
        drawHdInstanceBackdrop(ctx, hdSceneId, TRAIN_W, TRAIN_H, {
          offsetY: bob,
          dawnProgress: dawn,
          otherworldAlpha: hdOtherworldAlpha,
        })
      ) {
        drawTrainHdInteractiveMechanisms(ctx, state, bob);
      } else {
        drawCarriageShell(ctx, state, bob);
        switch (state.carriageIndex) {
          case 0:
            drawHardSeatCarriage(ctx, state, bob);
            break;
          case 1:
            drawDiningCarriage(ctx, state);
            break;
          case 2:
            drawSleeperCarriage(ctx, state);
            break;
          case 3:
            drawWashroomCarriage(ctx, state);
            break;
          case 4:
            drawLuggageCarriage(ctx, state);
            break;
          case 5:
          default:
            drawLocomotiveCarriage(ctx, state);
            break;
        }
      }

      // 1b. 16+ Horror environmental grime (dried crimson stains, bulkhead scratches, cobwebs, night-window eyes)
      drawTrainHorrorGrime(ctx, state);

      // 2. Floor walk-target beacon ripple (click-to-walk destination)
      const floorY = getTrainFloorY(state.carriageIndex);
      const drewHdCarriage = isHdSceneReady(
        TRAIN_HD_SCENE_IDS[Math.max(0, Math.min(TRAIN_HD_SCENE_IDS.length - 1, state.carriageIndex))]
      );
      if (state.walkTargetX != null && !state.eyesClosed) {
        drawWalkTargetBeacon(ctx, state.walkTargetX, state.time, floorY);
      }

      // 3. Story Clue Hotspots & Unlocked Exit Door Beacon (or legacy hotspot highlights)
      if (!state.eyesClosed) {
        if (state.storyClues !== undefined) {
          drawStoryCluesAndDoorBeacon(ctx, state);
        } else {
          drawHotspotHighlights(ctx, state);
          if (state.nextDoorBeacon) {
            drawStoryCluesAndDoorBeacon(ctx, state);
          }
        }
      }

      // 4. Y-Sorted Cast + Player Layer (aligned per-carriage to HD unobstructed floorY)
      const timeMs = Math.max(0, state.time * 1000);
      const hopY = state.playerHopY ?? 0;
      const floorDelta = floorY - TRAIN_FLOOR_Y;
      const actors = (state.storyActors ?? []).map((a) => ({
        ...a,
        y: a.y + floorDelta,
      }));

      type DepthEntity =
        | { kind: 'actor'; y: number; order: number; actor: StoryRenderActor }
        | { kind: 'player'; y: number; order: number };

      const entities: DepthEntity[] = actors.map((actor, idx) => ({
        kind: 'actor',
        y: actor.y,
        order: idx,
        actor,
      }));
      entities.push({ kind: 'player', y: floorY, order: 10000 });
      entities.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.order - b.order));

      for (const ent of entities) {
        if (ent.kind === 'actor') {
          drawKoiActorBody(ctx, ent.actor, state.time);
        } else if (state.hiding) {
          // Draw player softly crouched/tucked behind shelter (subtle presence indicator)
          ctx.save();
          try {
            ctx.globalAlpha = 0.28;
            drawWorldCharacter(
              ctx,
              state.playerX,
              floorY + 4,
              state.character,
              state.facing,
              false,
              timeMs,
              false
            );
          } finally {
            ctx.restore();
          }
        } else {
          // Subtle golden ring underfoot when player is speaking
          if (state.playerSpeaking) {
            const pulse = 0.88 + 0.12 * Math.sin(state.time * 5.2);
            drawLayeredGlow(
              ctx,
              state.playerX,
              floorY + 1,
              22 * pulse,
              7.5 * pulse,
              251,
              191,
              36,
              0.36,
              3
            );
            ctx.save();
            try {
              ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.ellipse(
                Math.round(state.playerX),
                floorY + 1,
                Math.max(1, Math.round(17 * pulse)),
                Math.max(1, Math.round(5.4 * pulse)),
                0,
                0,
                Math.PI * 2
              );
              ctx.stroke();
            } finally {
              ctx.restore();
            }
          }

          // Match Koi-Density cast height (~56px) in story theater mode so player never looks tiny beside NPCs!
          const playerScale =
            state.storyActors !== undefined || state.storyClues !== undefined ? 1.52 : 1.0;
          ctx.save();
          try {
            ctx.translate(Math.round(state.playerX), Math.round(floorY - hopY));
            if (playerScale !== 1.0) {
              ctx.scale(playerScale, playerScale);
            }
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
          } finally {
            ctx.restore();
          }

          // Tiny brass handheld flashlight sprite in hand when flashlightOn (exact shared origin with beam!)
          if (state.flashlightOn && !state.eyesClosed) {
            const { dir, handX: fx, handY: fy } = getTrainFlashlightOrigin(state);
            bevelRect(ctx, fx - 3, fy - 2, 7, 4, '#64748b', '#0f172a');
            px(ctx, fx + dir * 3, fy - 1, '#fef08a');
            px(ctx, fx + dir * 3, fy, '#fde047');
          }
        }
      }

      // Carriage 4 Patrolling Black Mist (legacy aisle foreground layer)
      if (state.carriageIndex === 4 && state.mistX !== null) {
        drawPatrollingBlackMist(ctx, state.mistX, state.time);
      }

      // 5. Pixelcore 2D Scene Lighting (fluorescent strips, brass sconces, moonlit window shafts, baseboard crevice & aisle speculars)
      if (!state.eyesClosed) {
        applyPixelcoreSceneLighting(
          ctx,
          TRAIN_W,
          TRAIN_H,
          state.time,
          buildTrainPixelcorePreset(state)
        );
      }

      // 5a. Atmospheric Lighting & Cinematic Stage Cues (zero canvas blur)
      drawLightingAndAtmosphere(ctx, state);

      // 5b. Progressive Horror vignette + eerie green-black fluorescent voltage flicker
      // Strictly 0 at nostalgic Carriage 01 start; escalates on later carriages, anomalies & Otherworld shift, and fades cleanly with dawn!
      const escalation = clamp01(
        state.horrorEscalation ?? (state.carriageIndex === 0 ? 0 : Math.min(1, state.carriageIndex * 0.25))
      );
      const horrorFade = (1 - dawn) * escalation;
      if (horrorFade > 0.02) {
        renderHorrorAtmosphereOverlay(ctx, state.time, {
          stageW: TRAIN_W,
          stageH: TRAIN_H,
          dreadLevel: horrorFade * (state.carriageIndex === 0 || state.carriageIndex === 4 ? 0.6 : 0.48),
          tint:
            state.carriageIndex === 3
              ? 'abyss'
              : state.carriageIndex === 4
                ? 'spectral'
                : 'crimson',
          enableFlicker: dawn < 0.35 && horrorFade > 0.25,
        });
        // Brief eerie green-black vintage fluorescent tube voltage dip (gated under reducedMotion)
        const fCycle = state.time % 6.8;
        if (!reducedMotion && ((fCycle > 2.1 && fCycle < 2.2) || (fCycle > 5.75 && fCycle < 5.83))) {
          ctx.fillStyle = `rgba(6, 22, 16, ${(0.32 * horrorFade).toFixed(3)})`;
          ctx.fillRect(0, 0, TRAIN_W, TRAIN_H);
        }
      }

      // Foreground diorama undercarriage framing
      drawForegroundFrame(ctx, drewHdCarriage);

      // 6. Top Unobstructed Actor Overlays (emotes & crisp nameplates cleanly above lighting!)
      if (!state.eyesClosed) {
        for (const actor of actors) {
          drawKoiActorOverlay(ctx, actor, state.time);
        }
        if (state.playerName && !state.hiding) {
          drawPlayerNameplate(ctx, state);
        }
      }

      renderCompleted = true;
    } finally {
      if (renderCompleted) {
        endCinematicCameraTransform(ctx, state.cinematicCam, camApplied, TRAIN_W, TRAIN_H);
      } else if (camApplied) {
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }
}
