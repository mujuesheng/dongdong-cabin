import type { SkyMode } from '../components/PixelCabinExterior';
import type { TownSeason } from './townSeason';
import { loadAnomalyTrainSave } from './anomalyTrainData';
import type { HdSceneId } from './hdSceneBackdrop';
import { drawModularSpriteBottom, getModularImage } from './modularHdSprites';
import { SINGLE_HD_BBOXES } from './modularHdBboxes';
import { hash2d, px, rect } from './pixelRenderer';
import { loadGameSettings } from './gameSettings';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

/**
 * Pure-Integer Live Motion Engine for Unified 1280×720 HD Pixel-Art Scenes.
 *
 * Strictly ZERO background-dragging rect-shears & ZERO shadowBlur:
 *  1. Canonical 3-Livery Train Resolver (Normal Vintage / K404 Cursed / K404 Astral) shared by all 4 rail maps.
 *  2. True Alpha-Isolated Independent Bobbing Boats (waterline pivot bob + subtle pitch + foam).
 *  3. Pure Additive Overlays (4-tone dancing flames, candle flicker, chimney smoke, steam, water glints, aurora, petals/snow).
 */

const WORLD_W = 640;
const WORLD_H = 360;

export type CanonicalTrainVariant = 'normal' | 'k404_express' | 'k404_cursed';

export interface CanonicalTrainVisuals {
  variant: CanonicalTrainVariant;
  loco: string;
  car: string;
  steamColor: string;
  headlampRgbaDay: string;
  headlampRgbaNight: string;
}

const TRAIN_VISUALS_CURSED: Readonly<CanonicalTrainVisuals> = Object.freeze({
  variant: 'k404_cursed',
  loco: 'prop_k404_cursed_loco',
  car: 'prop_k404_cursed_car',
  steamColor: '#c084fc',
  headlampRgbaDay: 'rgba(244, 63, 94, 0.16)',
  headlampRgbaNight: 'rgba(244, 63, 94, 0.28)',
});

const TRAIN_VISUALS_EXPRESS: Readonly<CanonicalTrainVisuals> = Object.freeze({
  variant: 'k404_express',
  loco: 'prop_k404_train_loco',
  car: 'prop_k404_train_car',
  steamColor: '#e879f9',
  headlampRgbaDay: 'rgba(56, 189, 248, 0.14)',
  headlampRgbaNight: 'rgba(254, 240, 138, 0.26)',
});

const TRAIN_VISUALS_NORMAL: Readonly<CanonicalTrainVisuals> = Object.freeze({
  variant: 'normal',
  loco: 'prop_vintage_train_loco',
  car: 'prop_vintage_train_car',
  steamColor: '#f8fafc',
  headlampRgbaDay: 'rgba(254, 240, 138, 0.12)',
  headlampRgbaNight: 'rgba(254, 240, 138, 0.24)',
});

/** Single source of truth for train appearance across Forest Station, Seaside, Aurora & Maple! */
export function resolveCanonicalTrainVisuals(skyMode: SkyMode): CanonicalTrainVisuals {
  const save = loadAnomalyTrainSave();
  const cleared = save.clearedTrueEnding;
  if (!cleared && skyMode === 'night') {
    return TRAIN_VISUALS_CURSED;
  }
  if (cleared && save.equippedTrainSkin === 'k404_express') {
    return TRAIN_VISUALS_EXPRESS;
  }
  return TRAIN_VISUALS_NORMAL;
}

/**
 * Draws a TRUE alpha-isolated independent tree sprite gently swaying around its rooted trunk base!
 * Uses horizontal shear anchored strictly at bottom-center (cx, bottomY) so roots NEVER slide
 * and ZERO background pixels are ever dragged!
 */
export function drawSwayingIndependentTree(
  ctx: CanvasRenderingContext2D,
  cat: 'buildings' | 'props',
  spriteName: string,
  cx: number,
  bottomY: number,
  maxW: number,
  maxH: number,
  timeMs: number,
  opts?: { phase?: number; swayAmp?: number; speed?: number; flipX?: boolean }
): boolean {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(bottomY) ||
    !Number.isFinite(maxW) ||
    !Number.isFinite(maxH) ||
    maxW <= 0 ||
    maxH <= 0
  ) {
    return false;
  }
  const img = getModularImage(cat, spriteName);
  if (!img || img.complete === false || img.naturalWidth <= 0 || img.naturalHeight <= 0) return false;
  const bbox = SINGLE_HD_BBOXES[`${cat}/${spriteName}`] ?? ([0, 0, img.naturalWidth, img.naturalHeight] as const);
  const [x0, y0, x1, y1] = bbox;
  const sw = Math.max(1, x1 - x0);
  const sh = Math.max(1, y1 - y0);
  const scale = Math.min(maxW / sw, maxH / sh);
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  const safeTimeMs = Number.isFinite(timeMs) ? timeMs : 0;
  const phase = opts?.phase !== undefined && Number.isFinite(opts.phase) ? opts.phase : 0;
  const speed = opts?.speed !== undefined && Number.isFinite(opts.speed) ? opts.speed : 0.0015;
  const swayAmp = opts?.swayAmp !== undefined && Number.isFinite(opts.swayAmp) ? opts.swayAmp : 0.032;
  // Compound gentle breeze wave so neighboring trees feel organic rather than robotic
  const skewX = isPixelcoreReducedMotion()
    ? 0
    : (Math.sin(safeTimeMs * speed + phase) * 0.72 + Math.sin(safeTimeMs * speed * 2.1 + phase * 1.7) * 0.28) * swayAmp;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(cx), Math.round(bottomY));
    ctx.transform(1, 0, -skewX, 1, 0, 0);
    if (opts?.flipX) ctx.scale(-1, 1);
    ctx.drawImage(img, x0, y0, sw, sh, -Math.round(dw / 2), -dh, dw, dh);
  } finally {
    ctx.restore();
  }
  return true;
}

/**
 * Draws a TRUE alpha-isolated independent boat/ship sprite gently bobbing & pitching on water.
 * Leaves the Clean Plate background 100% untouched!
 */
export function drawIndependentBobbingBoat(
  ctx: CanvasRenderingContext2D,
  spriteName: string,
  cx: number,
  baseBottomY: number,
  maxW: number,
  maxH: number,
  timeMs: number,
  opts?: {
    phase?: number;
    bobAmp?: number;
    tiltAmp?: number;
    clipBottomY?: number;
    foamWidth?: number;
    foamColor?: string;
    waterlineY?: number;
  }
): void {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(baseBottomY) ||
    !Number.isFinite(maxW) ||
    !Number.isFinite(maxH) ||
    maxW <= 0 ||
    maxH <= 0
  ) {
    return;
  }
  const reducedMotion = isPixelcoreReducedMotion();
  const safeTimeMs = Number.isFinite(timeMs) ? timeMs : 0;
  const phase = opts?.phase !== undefined && Number.isFinite(opts.phase) ? opts.phase : 0;
  const bobAmp = opts?.bobAmp !== undefined && Number.isFinite(opts.bobAmp) ? opts.bobAmp : 1.6;
  const tiltAmp = opts?.tiltAmp !== undefined && Number.isFinite(opts.tiltAmp) ? opts.tiltAmp : 0.016;
  const bobY = reducedMotion ? 0 : Math.round(Math.sin(safeTimeMs * 0.0021 + phase) * bobAmp);
  const tilt = reducedMotion ? 0 : Math.sin(safeTimeMs * 0.0014 + phase + 0.9) * tiltAmp;

  const safeWaterlineY =
    opts?.waterlineY !== undefined && Number.isFinite(opts.waterlineY) ? opts.waterlineY : undefined;
  const safeClipBottomY =
    opts?.clipBottomY !== undefined && Number.isFinite(opts.clipBottomY) ? opts.clipBottomY : undefined;
  const waterY = Math.round(safeWaterlineY ?? safeClipBottomY ?? baseBottomY);
  const clipY = Math.round(safeClipBottomY ?? waterY);

  ctx.save();
  try {
    // Always clip strictly horizontally at the sea waterline so the submerged keel rises & dips UNDER the ocean surface!
    ctx.beginPath();
    ctx.rect(Math.round(cx - maxW * 0.8), 0, Math.round(maxW * 1.6), clipY);
    ctx.clip();
    // Pivot gentle pitch around the true waterline (cx, waterY) — ZERO aspect-ratio floating lift!
    ctx.translate(Math.round(cx), waterY);
    if (Math.abs(tilt) > 0.001) {
      ctx.rotate(tilt);
    }
    drawModularSpriteBottom(ctx, 'buildings', spriteName, 0, Math.round(baseBottomY + bobY - waterY), maxW, maxH);
  } finally {
    ctx.restore();
  }

  // Crisp pixel waterline foam ripples kissing the submerged hull seam (zero 1px air gap!)
  const rawFoamW =
    opts?.foamWidth !== undefined && Number.isFinite(opts.foamWidth) ? opts.foamWidth : maxW * 0.68;
  const foamW = Math.max(0, Math.round(rawFoamW));
  const rippleShift = reducedMotion ? 0 : Math.round(Math.sin(safeTimeMs * 0.0036 + phase) * 2.5);
  ctx.save();
  try {
    ctx.fillStyle = opts?.foamColor ?? 'rgba(224, 247, 255, 0.72)';
    ctx.fillRect(Math.round(cx - foamW / 2 + rippleShift), waterY - 1, foamW, 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.fillRect(Math.round(cx - foamW * 0.35 - rippleShift), waterY + 1, Math.round(foamW * 0.7), 1);
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 3. DANCING MULTI-TONE PIXEL FIRE, CAMPFIRES, CANDLES & LANTERNS
// ============================================================================
export function drawDancingPixelFire(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number,
  timeMs: number,
  palette: 'warm' | 'magic' | 'cyber' = 'warm'
): void {
  if (!Number.isFinite(cx) || !Number.isFinite(baseY) || !Number.isFinite(scale) || scale <= 0) return;
  const cols =
    palette === 'magic'
      ? { outer: '#9333ea', mid: '#f97316', inner: '#facc15', core: '#fef9c3', glow: 'rgba(192, 132, 252, 0.16)' }
      : palette === 'cyber'
      ? { outer: '#ec4899', mid: '#f97316', inner: '#fde047', core: '#ffffff', glow: 'rgba(244, 114, 182, 0.16)' }
      : { outer: '#dc2626', mid: '#f97316', inner: '#facc15', core: '#fef9c3', glow: 'rgba(251, 146, 60, 0.16)' };

  const fxMs = isPixelcoreReducedMotion() || !Number.isFinite(timeMs) ? 0 : timeMs;
  const t = fxMs * 0.011;
  const s = Math.max(0.6, scale);

  // Soft pulsing hearth glow (zero shadowBlur!)
  const glowR = Math.max(0, Math.round((16 + Math.sin(t * 0.9) * 2.5) * s));
  ctx.save();
  try {
    ctx.fillStyle = cols.glow;
    ctx.beginPath();
    ctx.arc(Math.round(cx), Math.round(baseY - 7 * s), glowR, 0, Math.PI * 2);
    ctx.fill();
  } finally {
    ctx.restore();
  }

  // 3 dancing pixel flame tongues (left, center tall, right)
  const tongues = [
    { ox: -5 * s, w: 5 * s, h: (9 + Math.sin(t * 1.4 + 1.1) * 3.5) * s, sway: Math.round(Math.sin(t * 1.6 + 0.5) * 1.5) },
    { ox: 0, w: 7 * s, h: (14 + Math.sin(t * 1.8) * 4.2) * s, sway: Math.round(Math.sin(t * 1.3) * 1.8) },
    { ox: 5 * s, w: 5 * s, h: (8.5 + Math.cos(t * 1.5 + 2.2) * 3.2) * s, sway: Math.round(Math.cos(t * 1.7) * 1.5) },
  ];

  for (const tg of tongues) {
    const tx = Math.round(cx + tg.ox);
    const th = Math.max(4, Math.round(tg.h));
    const tw = Math.max(3, Math.round(tg.w));
    // Outer crimson/magenta flame skirt
    rect(ctx, tx - Math.floor(tw / 2), baseY - Math.round(th * 0.55), tw, Math.round(th * 0.55), cols.outer);
    rect(ctx, tx - Math.floor(tw * 0.35) + tg.sway, baseY - th, Math.max(2, Math.round(tw * 0.6)), Math.round(th * 0.6), cols.outer);
    // Mid bright orange body
    rect(ctx, tx - Math.floor(tw * 0.35), baseY - Math.round(th * 0.72), Math.max(2, Math.round(tw * 0.7)), Math.round(th * 0.62), cols.mid);
    // Inner golden yellow tongue
    rect(ctx, tx - Math.floor(tw * 0.22) + Math.round(tg.sway * 0.5), baseY - Math.round(th * 0.56), Math.max(2, Math.round(tw * 0.45)), Math.round(th * 0.46), cols.inner);
    // Hot cream-white base core
    rect(ctx, tx - 1, baseY - Math.round(th * 0.28), Math.max(2, Math.round(tw * 0.3)), Math.max(2, Math.round(th * 0.22)), cols.core);
  }

  // Rising sparkling fire embers!
  for (let i = 0; i < 4; i++) {
    const p = ((((fxMs / 950) + i * 0.27) % 1) + 1) % 1;
    const ex = Math.round(cx + Math.sin(p * 7 + i * 2.1) * 7 * s);
    const ey = Math.round(baseY - 6 * s - p * 22 * s);
    ctx.save();
    try {
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.9;
      px(ctx, ex, ey, i % 2 === 0 ? cols.core : cols.inner);
    } finally {
      ctx.restore();
    }
  }
}

export function drawFlickeringCandlePoints(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[],
  timeMs: number,
  glowRadius = 7
): void {
  const fxMs = isPixelcoreReducedMotion() || !Number.isFinite(timeMs) ? 0 : timeMs;
  const safeGlowRadius = Number.isFinite(glowRadius) ? Math.max(0, glowRadius) : 7;
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const flk = Math.sin(fxMs * 0.015 + i * 2.3);
    const sway = flk > 0.4 ? 1 : flk < -0.5 ? -1 : 0;
    const tall = flk > 0.1 ? 3 : 2;
    ctx.save();
    try {
      ctx.fillStyle = `rgba(254, 240, 138, ${(0.15 + (flk + 1) * 0.04).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y - 1, safeGlowRadius, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }
    rect(ctx, x - 1, y - tall, 2, tall, '#f97316');
    px(ctx, x + sway, y - tall - 1, '#fef08a');
    px(ctx, x, y - 1, '#ffffff');
  }
}

// ============================================================================
// 4. RISING STEAM, CHIMNEY SMOKE & WATERFALL / FOUNTAIN DROPLETS
// ============================================================================
export function drawRisingSteamPlumes(
  ctx: CanvasRenderingContext2D,
  sources: readonly { x: number; y: number; spreadX: number; riseH: number; count: number; color?: string; speed?: number }[],
  timeMs: number
): void {
  const fxMs = isPixelcoreReducedMotion() || !Number.isFinite(timeMs) ? 0 : timeMs;
  for (let sIdx = 0; sIdx < sources.length; sIdx++) {
    const src = sources[sIdx]!;
    if (
      !Number.isFinite(src.x) ||
      !Number.isFinite(src.y) ||
      !Number.isFinite(src.spreadX) ||
      !Number.isFinite(src.riseH) ||
      !Number.isFinite(src.count) ||
      src.count <= 0
    ) {
      continue;
    }
    const spd = src.speed !== undefined && Number.isFinite(src.speed) ? src.speed : 0.00042;
    const col = src.color ?? '#f8fafc';
    const count = Math.min(64, Math.floor(src.count));
    for (let i = 0; i < count; i++) {
      const p = (((fxMs * spd + i / count + sIdx * 0.19) % 1) + 1) % 1;
      const wx = Math.round(src.x + Math.sin(p * 6 + i * 1.7 + sIdx) * src.spreadX);
      const wy = Math.round(src.y - p * src.riseH);
      const rw = Math.round(3 + p * 6);
      const rh = Math.round(2 + p * 3);
      ctx.save();
      try {
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.34;
        rect(ctx, wx - Math.floor(rw / 2), wy - Math.floor(rh / 2), rw, rh, col);
      } finally {
        ctx.restore();
      }
    }
  }
}

// ============================================================================
// 5. WATER GLINTS, RIPPLES, FOUNTAIN ARCS & AURORA SHIMMER
// ============================================================================
export function drawWaterSparkles(
  ctx: CanvasRenderingContext2D,
  box: { x: number; y: number; w: number; h: number },
  count: number,
  timeMs: number,
  color = '#ffffff',
  seedOffset = 0
): void {
  if (
    !Number.isFinite(box.x) ||
    !Number.isFinite(box.y) ||
    !Number.isFinite(box.w) ||
    !Number.isFinite(box.h) ||
    !Number.isFinite(count) ||
    count <= 0
  ) {
    return;
  }
  const fxMs = isPixelcoreReducedMotion() || !Number.isFinite(timeMs) ? 0 : timeMs;
  const safeSeedOffset = Number.isFinite(seedOffset) ? seedOffset : 0;
  const safeCount = Math.min(128, Math.floor(count));
  for (let i = 0; i < safeCount; i++) {
    const sx = Math.round(box.x + hash2d(i + safeSeedOffset, 17) * box.w);
    const sy = Math.round(box.y + hash2d(i + safeSeedOffset, 43) * box.h);
    const phase = Math.sin(fxMs * 0.0034 + i * 1.93 + safeSeedOffset);
    if (phase > 0.45) {
      const drift = Math.round(Math.sin(fxMs * 0.0014 + i) * 2);
      const len = phase > 0.78 ? 5 : 3;
      ctx.save();
      try {
        ctx.globalAlpha = (phase - 0.45) * 1.25;
        rect(ctx, sx + drift, sy, len, 1, color);
        if (phase > 0.85) {
          px(ctx, sx + drift + 2, sy - 1, color);
          px(ctx, sx + drift + 2, sy + 1, color);
        }
      } finally {
        ctx.restore();
      }
    }
  }
}

export function drawAmbientSceneParticles(
  ctx: CanvasRenderingContext2D,
  kind: 'sakura' | 'maple' | 'snow' | 'firefly' | 'magic',
  count: number,
  timeMs: number,
  skyMode: SkyMode
): void {
  if (isPixelcoreReducedMotion() || !loadGameSettings().weatherParticlesEnabled) return;
  if (!Number.isFinite(count) || count <= 0) return;
  const safeTimeMs = Number.isFinite(timeMs) ? timeMs : 0;
  const safeCount = Math.min(128, Math.floor(count));
  for (let i = 0; i < safeCount; i++) {
    const h1 = hash2d(i, 101);
    const h2 = hash2d(i, 211);
    const h3 = hash2d(i, 307);
    if (kind === 'firefly' || kind === 'magic') {
      const fx = Math.round(40 + h1 * (WORLD_W - 80) + Math.sin(safeTimeMs * (0.0008 + h3 * 0.0006) + i * 2) * 26);
      const fy = Math.round(90 + h2 * 190 + Math.cos(safeTimeMs * (0.001 + h3 * 0.0005) + i * 1.5) * 14);
      const pulse = 0.25 + 0.75 * Math.max(0, Math.sin(safeTimeMs * 0.004 + i * 2.1));
      const col = kind === 'magic' ? (i % 2 === 0 ? '#c084fc' : '#67e8f9') : '#fef08a';
      ctx.save();
      try {
        ctx.globalAlpha = pulse * (skyMode === 'day' ? 0.55 : 0.9);
        rect(ctx, fx, fy, 2, 2, col);
        if (pulse > 0.8) px(ctx, fx - 1, fy, '#ffffff');
      } finally {
        ctx.restore();
      }
    } else {
      const fallSpd = kind === 'snow' ? 0.018 : 0.015;
      const windX = kind === 'snow' ? 0.008 : 0.022;
      const pxPos = Math.round(((h1 * WORLD_W + safeTimeMs * (windX + h3 * 0.01) + Math.sin(safeTimeMs * 0.0018 + i) * 14) % WORLD_W + WORLD_W) % WORLD_W);
      const pyPos = Math.round(((h2 * WORLD_H + safeTimeMs * (fallSpd + h3 * 0.008)) % WORLD_H + WORLD_H) % WORLD_H);
      const col =
        kind === 'sakura'
          ? i % 3 === 0 ? '#fbcfe8' : i % 3 === 1 ? '#f9a8d4' : '#ffffff'
          : kind === 'maple'
          ? i % 3 === 0 ? '#ef4444' : i % 3 === 1 ? '#f97316' : '#facc15'
          : i % 2 === 0 ? '#ffffff' : '#dbeafe';
      const w = kind === 'snow' ? (i % 3 === 0 ? 2 : 1) : 2;
      const h = kind === 'snow' ? w : (Math.floor(safeTimeMs / 240 + i) % 2 === 0 ? 1 : 2);
      ctx.save();
      try {
        ctx.globalAlpha = kind === 'snow' ? 0.82 : 0.88;
        rect(ctx, pxPos, pyPos, w, h, col);
      } finally {
        ctx.restore();
      }
    }
  }
}

// ============================================================================
// 6. MASTER SCENE-BY-SCENE LIVE MOTION DISPATCHER
// ============================================================================
export function drawHdSceneLiveMotion(
  ctx: CanvasRenderingContext2D,
  sceneId: HdSceneId,
  timeMs: number,
  skyMode: SkyMode,
  opts?: { fireOn?: boolean; livingTheme?: string; cursed?: boolean; season?: TownSeason }
): void {
  const fxMs = isPixelcoreReducedMotion() || !Number.isFinite(timeMs) ? 0 : timeMs;
  const season: TownSeason =
    opts?.season ??
    (sceneId.endsWith('_winter')
      ? 'winter'
      : sceneId.endsWith('_autumn')
        ? 'autumn'
        : sceneId.endsWith('_summer')
          ? 'summer'
          : 'spring');

  // --- CABIN LIVING ROOM (All 6 Themes!) ---
  if (sceneId === 'indoor_living' || sceneId.startsWith('indoor_living_')) {
    const firePalette =
      opts?.livingTheme === 'magic' ? 'magic' : opts?.livingTheme === 'cyber' ? 'cyber' : 'warm';
    if (opts?.fireOn !== false) {
      drawDancingPixelFire(ctx, 389, 179, 1.12, fxMs, firePalette);
    }
    drawFlickeringCandlePoints(ctx, [[411, 86], [418, 84], [424, 88]], fxMs, 5);
    return;
  }

  // --- TOWN YARD (All 4 Seasons!) ---
  // Evening lantern pools & seasonal weather particles are rendered once by terrariaScenes.ts.
  if (sceneId.startsWith('outdoor_yard')) {
    drawRisingSteamPlumes(ctx, [{ x: 378, y: 78, spreadX: 6, riseH: 48, count: 5, color: '#f1f5f9' }], fxMs);
    return;
  }

  // --- TOWN POND (All 4 Seasons!) ---
  if (sceneId.startsWith('outdoor_pond')) {
    const pondSparkleColor = season === 'winter' ? '#f0f9ff' : '#e0f2fe';
    // Split water sparkles cleanly around the dry wooden pier so glints NEVER blink on dry planks
    drawWaterSparkles(ctx, { x: 44, y: 196, w: 296, h: 98 }, 17, fxMs, pondSparkleColor, 11);
    drawWaterSparkles(ctx, { x: 340, y: 274, w: 134, h: 20 }, 5, fxMs, pondSparkleColor, 31);
    return;
  }

  // --- TOWN FARM (All 4 Seasons!) ---
  if (sceneId.startsWith('outdoor_farm')) {
    return;
  }

  // --- TOWN STATION (All 4 Seasons!) ---
  if (sceneId.startsWith('outdoor_station')) {
    return;
  }

  // --- SAKURA HOT SPRING (All 4 Seasons!) ---
  if (sceneId.startsWith('outdoor_hotspring')) {
    drawWaterSparkles(ctx, { x: 114, y: 204, w: 206, h: 66 }, 16, fxMs, '#ccfbf1', 33);
    drawRisingSteamPlumes(
      ctx,
      [
        { x: 156, y: 214, spreadX: 16, riseH: season === 'winter' ? 48 : 38, count: season === 'winter' ? 6 : 4, color: '#ffffff', speed: 0.00032 },
        { x: 248, y: 222, spreadX: 22, riseH: season === 'winter' ? 52 : 42, count: season === 'winter' ? 7 : 5, color: '#ffffff', speed: 0.00028 },
      ],
      fxMs
    );
    for (let i = 0; i < 4; i++) {
      const dp = (((fxMs * 0.0032 + i * 0.25) % 1) + 1) % 1;
      px(ctx, 144 + (i % 2), Math.round(182 + dp * 24), '#e0f2fe');
    }
    return;
  }

  // --- NIGHT MARKET ---
  if (sceneId === 'outdoor_market') {
    drawRisingSteamPlumes(
      ctx,
      [
        { x: 96, y: 186, spreadX: 10, riseH: 26, count: 4, color: '#fef9c3', speed: 0.0005 },
        { x: 146, y: 184, spreadX: 10, riseH: 24, count: 3, color: '#ffffff', speed: 0.00046 },
      ],
      fxMs
    );
    drawAmbientSceneParticles(ctx, 'magic', 8, fxMs, 'night');
    return;
  }

  // --- OUTER SEASIDE TOWN ---
  if (sceneId === 'outer_seaside' || sceneId === 'outer_seaside_cursed') {
    // Split open ocean sparkles cleanly above wooden pier (y<=212) and west of pier
    drawWaterSparkles(ctx, { x: 148, y: 162, w: 184, h: 64 }, 14, fxMs, opts?.cursed ? '#67e8f9' : '#ffffff', 51);
    drawWaterSparkles(ctx, { x: 332, y: 162, w: 144, h: 48 }, 8, fxMs, opts?.cursed ? '#67e8f9' : '#ffffff', 59);
    drawWaterSparkles(ctx, { x: 166, y: 244, w: 156, h: 40 }, 8, fxMs, '#bae6fd', 77);
    return;
  }

  // --- OUTER AURORA SNOW TOWN ---
  if (sceneId === 'outer_aurora' || sceneId === 'outer_aurora_cursed') {
    ctx.save();
    try {
      for (let i = 0; i < 6; i++) {
        const ax = Math.round(60 + i * 96 + Math.sin(fxMs * 0.0007 + i) * 18);
        const ah = Math.round(48 + Math.sin(fxMs * 0.0011 + i * 1.4) * 14);
        ctx.globalAlpha = 0.07 + 0.04 * Math.sin(fxMs * 0.0018 + i);
        rect(ctx, ax, 4, 28, ah, i % 2 === 0 ? '#34d399' : '#a855f7');
      }
    } finally {
      ctx.restore();
    }
    drawRisingSteamPlumes(ctx, [{ x: 212, y: 148, spreadX: 8, riseH: 40, count: 5, color: '#e2e8f0' }], fxMs);
    drawWaterSparkles(ctx, { x: 266, y: 218, w: 120, h: 44 }, 12, fxMs, '#bae6fd', 91);
    drawAmbientSceneParticles(ctx, 'snow', 22, fxMs, skyMode);
    return;
  }

  // --- OUTER MAPLE TOWN ---
  if (sceneId === 'outer_maple' || sceneId === 'outer_maple_cursed') {
    // Split koi creek sparkles cleanly above and below the Vermilion Drum Bridge (y=244..308 dry!)
    drawWaterSparkles(ctx, { x: 288, y: 206, w: 54, h: 36 }, 7, fxMs, opts?.cursed ? '#67e8f9' : '#fde68a', 61);
    drawWaterSparkles(ctx, { x: 288, y: 312, w: 54, h: 42 }, 7, fxMs, opts?.cursed ? '#67e8f9' : '#fde68a', 67);
    drawAmbientSceneParticles(ctx, 'maple', 16, fxMs, skyMode);
    return;
  }

  // --- OUTER CORAL ISLAND ---
  if (sceneId === 'outer_coral' || sceneId === 'outer_coral_cursed') {
    drawWaterSparkles(ctx, { x: 100, y: 138, w: 420, h: 92 }, 22, fxMs, opts?.cursed ? '#67e8f9' : '#e0f2fe', 83);
    return;
  }

  // --- 3 STORY LANDMARKS ---
  // Note: Seasonal weather particles are rendered once by storyLandmarkScenes.ts drawSeasonalParticles()
  // so landmark HD live motion only renders scene-specific animated water/fire/smoke effects.
  if (sceneId === 'landmark_school') {
    return;
  }

  if (sceneId === 'landmark_zhaosheng') {
    drawWaterSparkles(ctx, { x: 218, y: 232, w: 106, h: 50 }, 16, fxMs, '#7dd3fc', 121);
    for (let i = 0; i < 6; i++) {
      const p = (((fxMs * 0.0024 + i / 6) % 1) + 1) % 1;
      const dir = i % 2 === 0 ? -1 : 1;
      const fx = Math.round(271 + dir * p * 34);
      const fy = Math.round(234 - Math.sin(p * Math.PI) * 18 + p * 30);
      rect(ctx, fx, fy, 2, 2, '#e0f2fe');
    }
    return;
  }

  if (sceneId === 'landmark_fortress') {
    // Live dancing fire on the 2 distant castle bridge braziers (foreground campfire at (540, 272) is Y-sorted at y=292 in renderFortressPlaza)
    drawDancingPixelFire(ctx, 465, 134, 0.44, fxMs + 310, 'warm');
    drawDancingPixelFire(ctx, 559, 134, 0.44, fxMs + 770, 'warm');
    drawRisingSteamPlumes(ctx, [{ x: 364, y: 38, spreadX: 9, riseH: 36, count: 5, color: '#e2e8f0' }], fxMs);
    return;
  }

  // --- BUILDING INTERIORS ---
  if (sceneId === 'building_tavern_interior') {
    drawDancingPixelFire(ctx, 79, 206, 1.05, fxMs, 'warm');
    drawFlickeringCandlePoints(
      ctx,
      [[180, 32], [202, 29], [224, 32], [412, 32], [434, 29], [456, 32], [116, 266], [129, 263], [378, 266], [391, 263]],
      fxMs,
      6
    );
    return;
  }

  if (sceneId === 'building_ramen_interior') {
    drawRisingSteamPlumes(
      ctx,
      [
        { x: 176, y: 154, spreadX: 14, riseH: 38, count: 5, color: '#ffffff', speed: 0.00052 },
        { x: 108, y: 174, spreadX: 6, riseH: 20, count: 2, color: '#fef9c3', speed: 0.00048 },
      ],
      fxMs
    );
    drawFlickeringCandlePoints(ctx, [[90, 52], [224, 52], [406, 52], [546, 52]], fxMs, 8);
    return;
  }

  if (sceneId === 'building_magic_shop_interior') {
    drawFlickeringCandlePoints(ctx, [[276, 36], [312, 34], [354, 36], [186, 174]], fxMs, 7);
    drawAmbientSceneParticles(ctx, 'magic', 14, fxMs, 'night');
  }
}
