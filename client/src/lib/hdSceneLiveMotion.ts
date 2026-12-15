import type { SkyMode } from '../components/PixelCabinExterior';
import { getLoadedHdSceneImage, type HdSceneId } from './hdSceneBackdrop';
import { hash2d, px, rect } from './pixelRenderer';

/**
 * Pure-Integer Live Motion Engine for Unified 1280×720 HD Pixel-Art Scenes.
 *
 * Brings static HD backdrops to life with ZERO style mismatch & ZERO shadowBlur:
 *  1. Swaying HD Tree Canopies — samples horizontal wind bands directly from the
 *     loaded HD scene image and shifts crown strips by integer ±1px in organic breeze waves.
 *  2. Bobbing HD Boats — gently rocks painted HD harbor/lagoon boats & ghost ships
 *     with crisp sky/water edge sealing and animated hull waterline foam.
 *  3. Dancing Pixel Flames — 4-tone flickering hearth/campfire/torch/candle tongues + embers.
 *  4. Rising Steam, Chimney Smoke & Fountain Spray — integer pixel puffs & droplets.
 *  5. Water Glints, Aurora Shimmer & Ambient Petals/Leaves/Snow/Sparkles.
 */

const WORLD_W = 640;
const WORLD_H = 360;

// ============================================================================
// 1. REAL SWAYING HD TREE CANOPIES (Zero Style Mismatch!)
// ============================================================================
export interface CanopySwayBox {
  x: number;
  y: number;
  w: number;
  h: number;
  phase: number;
  /** Max horizontal pixel sway at top of crown (default 1.5 -> ±1..2px) */
  amp?: number;
  /** Number of horizontal wind slices (default 4) */
  strips?: number;
}

export function drawSwayingHdCanopies(
  ctx: CanvasRenderingContext2D,
  sceneId: HdSceneId,
  canopies: readonly CanopySwayBox[],
  timeMs: number,
  speed = 0.0018
): void {
  const img = getLoadedHdSceneImage(sceneId);
  if (!img || !img.naturalWidth || !img.naturalHeight) return;
  const sxScale = img.naturalWidth / WORLD_W;
  const syScale = img.naturalHeight / WORLD_H;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const c of canopies) {
    const strips = c.strips ?? 4;
    const amp = c.amp ?? 1.4;
    const stripH = c.h / strips;
    for (let i = 0; i < strips; i++) {
      // Top of canopy sways most; bottom anchored near trunk sways least!
      const heightWeight = 1 - i / strips;
      const wave = Math.sin(timeMs * speed + c.phase + i * 0.65);
      const shiftX = Math.round(wave * amp * (0.45 + 0.55 * heightWeight));
      if (shiftX === 0) continue;

      const dy = Math.round(c.y + i * stripH);
      const dh = Math.max(1, Math.round(c.y + (i + 1) * stripH) - dy);
      const sx = Math.max(0, Math.round(c.x * sxScale));
      const sy = Math.max(0, Math.round(dy * syScale));
      const sw = Math.min(img.naturalWidth - sx, Math.round(c.w * sxScale));
      const sh = Math.min(img.naturalHeight - sy, Math.round(dh * syScale));
      if (sw <= 0 || sh <= 0) continue;

      // Inset 1px vertically so adjacent slices mesh without tearing
      ctx.drawImage(img, sx, sy, sw, sh, Math.round(c.x + shiftX), dy, c.w, dh);
    }
  }
  ctx.restore();
}

// ============================================================================
// 2. REAL BOBBING HD BOATS & WATERLINE FOAM
// ============================================================================
export interface BobbingBoatBox {
  x: number;
  y: number;
  w: number;
  h: number;
  waterY: number;
  phase: number;
  amp?: number;
  foamColor?: string;
}

export function drawBobbingHdBoat(
  ctx: CanvasRenderingContext2D,
  sceneId: HdSceneId,
  boat: BobbingBoatBox,
  timeMs: number
): void {
  const img = getLoadedHdSceneImage(sceneId);
  if (!img || !img.naturalWidth || !img.naturalHeight) return;
  const sxScale = img.naturalWidth / WORLD_W;
  const syScale = img.naturalHeight / WORLD_H;

  const amp = boat.amp ?? 1.6;
  const bobY = Math.round(Math.sin(timeMs * 0.0022 + boat.phase) * amp);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // When boat bobs downward, seal the 1-2px strip above its top edge using sky/horizon pixels right above the box
  if (bobY > 0 && boat.y >= 2) {
    const sealSy = Math.max(0, Math.round((boat.y - 2) * syScale));
    const sx = Math.max(0, Math.round(boat.x * sxScale));
    const sw = Math.min(img.naturalWidth - sx, Math.round(boat.w * sxScale));
    ctx.drawImage(img, sx, sealSy, sw, Math.max(2, Math.round(2 * syScale)), boat.x, boat.y, boat.w, bobY + 1);
  }

  // Re-blit the HD boat shifted vertically by bobY, clipped cleanly above waterY!
  if (bobY !== 0) {
    const sx = Math.max(0, Math.round(boat.x * sxScale));
    const sy = Math.max(0, Math.round(boat.y * syScale));
    const sw = Math.min(img.naturalWidth - sx, Math.round(boat.w * sxScale));
    const sh = Math.min(img.naturalHeight - sy, Math.round(boat.h * syScale));
    ctx.save();
    ctx.beginPath();
    ctx.rect(boat.x, boat.y - 3, boat.w, boat.waterY - boat.y + 4);
    ctx.clip();
    ctx.drawImage(img, sx, sy, sw, sh, boat.x, boat.y + bobY, boat.w, boat.h);
    ctx.restore();
  }

  // Animated crisp pixel foam ripples & bobbing waterline reflection right along hull bottom!
  const foamCol = boat.foamColor ?? 'rgba(224, 247, 255, 0.72)';
  const rippleShift = Math.round(Math.sin(timeMs * 0.0038 + boat.phase) * 3);
  ctx.fillStyle = foamCol;
  ctx.fillRect(Math.round(boat.x + 6 + rippleShift), boat.waterY, Math.max(10, boat.w - 14), 1);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(Math.round(boat.x + 12 - rippleShift), boat.waterY + 2, Math.max(8, boat.w - 26), 1);
  ctx.restore();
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
  const cols =
    palette === 'magic'
      ? { outer: '#9333ea', mid: '#f97316', inner: '#facc15', core: '#fef9c3', glow: 'rgba(192, 132, 252, 0.16)' }
      : palette === 'cyber'
      ? { outer: '#ec4899', mid: '#f97316', inner: '#fde047', core: '#ffffff', glow: 'rgba(244, 114, 182, 0.16)' }
      : { outer: '#dc2626', mid: '#f97316', inner: '#facc15', core: '#fef9c3', glow: 'rgba(251, 146, 60, 0.16)' };

  const t = timeMs * 0.011;
  const s = Math.max(0.6, scale);

  // Soft pulsing hearth glow (zero shadowBlur!)
  const glowR = Math.round((16 + Math.sin(t * 0.9) * 2.5) * s);
  ctx.save();
  ctx.fillStyle = cols.glow;
  ctx.beginPath();
  ctx.arc(Math.round(cx), Math.round(baseY - 7 * s), glowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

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
    const p = ((timeMs / 950) + i * 0.27) % 1;
    const ex = Math.round(cx + Math.sin(p * 7 + i * 2.1) * 7 * s);
    const ey = Math.round(baseY - 6 * s - p * 22 * s);
    ctx.save();
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.9;
    px(ctx, ex, ey, i % 2 === 0 ? cols.core : cols.inner);
    ctx.restore();
  }
}

export function drawFlickeringCandlePoints(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[],
  timeMs: number,
  glowRadius = 7
): void {
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i]!;
    const flk = Math.sin(timeMs * 0.015 + i * 2.3);
    const sway = flk > 0.4 ? 1 : flk < -0.5 ? -1 : 0;
    const tall = flk > 0.1 ? 3 : 2;
    ctx.save();
    ctx.fillStyle = `rgba(254, 240, 138, ${(0.15 + (flk + 1) * 0.04).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y - 1, glowRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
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
  for (let sIdx = 0; sIdx < sources.length; sIdx++) {
    const src = sources[sIdx]!;
    const spd = src.speed ?? 0.00042;
    const col = src.color ?? '#f8fafc';
    for (let i = 0; i < src.count; i++) {
      const p = (timeMs * spd + i / src.count + sIdx * 0.19) % 1;
      const wx = Math.round(src.x + Math.sin(p * 6 + i * 1.7 + sIdx) * src.spreadX);
      const wy = Math.round(src.y - p * src.riseH);
      const rw = Math.round(3 + p * 6);
      const rh = Math.round(2 + p * 3);
      ctx.save();
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.34;
      rect(ctx, wx - Math.floor(rw / 2), wy - Math.floor(rh / 2), rw, rh, col);
      ctx.restore();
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
  for (let i = 0; i < count; i++) {
    const sx = Math.round(box.x + hash2d(i + seedOffset, 17) * box.w);
    const sy = Math.round(box.y + hash2d(i + seedOffset, 43) * box.h);
    const phase = Math.sin(timeMs * 0.0034 + i * 1.93 + seedOffset);
    if (phase > 0.45) {
      const drift = Math.round(Math.sin(timeMs * 0.0014 + i) * 2);
      const len = phase > 0.78 ? 5 : 3;
      ctx.save();
      ctx.globalAlpha = (phase - 0.45) * 1.25;
      rect(ctx, sx + drift, sy, len, 1, color);
      if (phase > 0.85) {
        px(ctx, sx + drift + 2, sy - 1, color);
        px(ctx, sx + drift + 2, sy + 1, color);
      }
      ctx.restore();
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
  for (let i = 0; i < count; i++) {
    const h1 = hash2d(i, 101);
    const h2 = hash2d(i, 211);
    const h3 = hash2d(i, 307);
    if (kind === 'firefly' || kind === 'magic') {
      const fx = Math.round(40 + h1 * (WORLD_W - 80) + Math.sin(timeMs * (0.0008 + h3 * 0.0006) + i * 2) * 26);
      const fy = Math.round(90 + h2 * 190 + Math.cos(timeMs * (0.001 + h3 * 0.0005) + i * 1.5) * 14);
      const pulse = 0.25 + 0.75 * Math.max(0, Math.sin(timeMs * 0.004 + i * 2.1));
      const col = kind === 'magic' ? (i % 2 === 0 ? '#c084fc' : '#67e8f9') : '#fef08a';
      ctx.save();
      ctx.globalAlpha = pulse * (skyMode === 'day' ? 0.55 : 0.9);
      rect(ctx, fx, fy, 2, 2, col);
      if (pulse > 0.8) px(ctx, fx - 1, fy, '#ffffff');
      ctx.restore();
    } else {
      const fallSpd = kind === 'snow' ? 0.018 : 0.015;
      const windX = kind === 'snow' ? 0.008 : 0.022;
      const pxPos = Math.round(((h1 * WORLD_W + timeMs * (windX + h3 * 0.01) + Math.sin(timeMs * 0.0018 + i) * 14) % WORLD_W + WORLD_W) % WORLD_W);
      const pyPos = Math.round((h2 * WORLD_H + timeMs * (fallSpd + h3 * 0.008)) % WORLD_H);
      const col =
        kind === 'sakura'
          ? i % 3 === 0 ? '#fbcfe8' : i % 3 === 1 ? '#f9a8d4' : '#ffffff'
          : kind === 'maple'
          ? i % 3 === 0 ? '#ef4444' : i % 3 === 1 ? '#f97316' : '#facc15'
          : i % 2 === 0 ? '#ffffff' : '#dbeafe';
      const w = kind === 'snow' ? (i % 3 === 0 ? 2 : 1) : 2;
      const h = kind === 'snow' ? w : (Math.floor(timeMs / 240 + i) % 2 === 0 ? 1 : 2);
      ctx.save();
      ctx.globalAlpha = kind === 'snow' ? 0.82 : 0.88;
      rect(ctx, pxPos, pyPos, w, h, col);
      ctx.restore();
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
  opts?: { fireOn?: boolean; livingTheme?: string; cursed?: boolean }
): void {
  // --- CABIN LIVING ROOM (All 6 Themes!) ---
  if (sceneId === 'indoor_living' || sceneId.startsWith('indoor_living_')) {
    const firePalette =
      opts?.livingTheme === 'magic' ? 'magic' : opts?.livingTheme === 'cyber' ? 'cyber' : 'warm';
    if (opts?.fireOn !== false) {
      drawDancingPixelFire(ctx, 389, 179, 1.12, timeMs, firePalette);
    }
    // Flickering mantel candles & desk/bedside candlelights
    drawFlickeringCandlePoints(ctx, [[411, 86], [418, 84], [424, 88]], timeMs, 5);
    return;
  }

  // --- TOWN YARD ---
  if (sceneId === 'outdoor_yard') {
    drawSwayingHdCanopies(
      ctx,
      'outdoor_yard',
      [
        { x: 46, y: 132, w: 80, h: 74, phase: 0.4, amp: 1.3 },
        { x: 498, y: 140, w: 94, h: 68, phase: 1.9, amp: 1.5 },
      ],
      timeMs
    );
    drawRisingSteamPlumes(ctx, [{ x: 378, y: 78, spreadX: 6, riseH: 48, count: 5, color: '#f1f5f9' }], timeMs);
    drawFlickeringCandlePoints(ctx, [[348, 184], [435, 192]], timeMs, 9);
    drawAmbientSceneParticles(ctx, skyMode === 'night' ? 'firefly' : 'sakura', 10, timeMs, skyMode);
    return;
  }

  // --- TOWN POND ---
  if (sceneId === 'outdoor_pond') {
    drawSwayingHdCanopies(
      ctx,
      'outdoor_pond',
      [{ x: 0, y: 102, w: 112, h: 110, phase: 0.7, amp: 1.8, strips: 5 }],
      timeMs
    );
    drawWaterSparkles(ctx, { x: 44, y: 196, w: 430, h: 98 }, 22, timeMs, '#e0f2fe', 11);
    drawFlickeringCandlePoints(ctx, [[354, 198]], timeMs, 10);
    if (skyMode === 'night') {
      drawAmbientSceneParticles(ctx, 'firefly', 10, timeMs, skyMode);
    }
    return;
  }

  // --- TOWN STATION ---
  if (sceneId === 'outdoor_station') {
    drawSwayingHdCanopies(
      ctx,
      'outdoor_station',
      [
        { x: 0, y: 158, w: 92, h: 50, phase: 0.3, amp: 1.4 },
        { x: 498, y: 158, w: 142, h: 52, phase: 2.1, amp: 1.4 },
      ],
      timeMs
    );
    drawAmbientSceneParticles(ctx, 'sakura', 10, timeMs, skyMode);
    return;
  }

  // --- SAKURA HOT SPRING ---
  if (sceneId === 'outdoor_hotspring') {
    drawSwayingHdCanopies(
      ctx,
      'outdoor_hotspring',
      [
        { x: 0, y: 60, w: 108, h: 112, phase: 0.2, amp: 1.6, strips: 5 },
        { x: 104, y: 68, w: 106, h: 80, phase: 1.3, amp: 1.4 },
        { x: 280, y: 64, w: 104, h: 86, phase: 2.4, amp: 1.5 },
        { x: 518, y: 58, w: 122, h: 116, phase: 3.1, amp: 1.6, strips: 5 },
      ],
      timeMs
    );
    // Campfire on the right lawn!
    drawDancingPixelFire(ctx, 545, 267, 0.95, timeMs, 'warm');
    // Warm rising onsen bath steam + shimmering turquoise water + bamboo fountain splash!
    drawWaterSparkles(ctx, { x: 114, y: 204, w: 206, h: 66 }, 16, timeMs, '#ccfbf1', 33);
    drawRisingSteamPlumes(
      ctx,
      [
        { x: 156, y: 214, spreadX: 16, riseH: 38, count: 4, color: '#ffffff', speed: 0.00032 },
        { x: 248, y: 222, spreadX: 22, riseH: 42, count: 5, color: '#ffffff', speed: 0.00028 },
      ],
      timeMs
    );
    // Bamboo spout water droplets
    for (let i = 0; i < 4; i++) {
      const dp = (timeMs * 0.0032 + i * 0.25) % 1;
      px(ctx, 144 + (i % 2), Math.round(182 + dp * 24), '#e0f2fe');
    }
    drawFlickeringCandlePoints(ctx, [[135, 142], [218, 142], [302, 142]], timeMs, 10);
    drawAmbientSceneParticles(ctx, 'sakura', 14, timeMs, skyMode);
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
      timeMs
    );
    drawFlickeringCandlePoints(
      ctx,
      [[32, 42], [90, 56], [148, 66], [206, 74], [262, 78], [320, 80], [376, 78], [432, 74], [490, 66], [548, 56], [606, 42]],
      timeMs,
      9
    );
    drawAmbientSceneParticles(ctx, 'magic', 8, timeMs, 'night');
    return;
  }

  // --- OUTER SEASIDE TOWN ---
  if (sceneId === 'outer_seaside' || sceneId === 'outer_seaside_cursed') {
    drawBobbingHdBoat(
      ctx,
      sceneId,
      { x: 396, y: 228, w: 62, h: 48, waterY: 274, phase: 0.5, amp: 1.5 },
      timeMs
    );
    drawWaterSparkles(ctx, { x: 140, y: 162, w: 340, h: 64 }, 22, timeMs, opts?.cursed ? '#67e8f9' : '#ffffff', 51);
    drawWaterSparkles(ctx, { x: 166, y: 244, w: 156, h: 40 }, 8, timeMs, '#bae6fd', 77);
    return;
  }

  // --- OUTER AURORA SNOW TOWN ---
  if (sceneId === 'outer_aurora' || sceneId === 'outer_aurora_cursed') {
    // Shimmering translucent aurora borealis ribbon wave across upper sky
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const ax = Math.round(60 + i * 96 + Math.sin(timeMs * 0.0007 + i) * 18);
      const ah = Math.round(48 + Math.sin(timeMs * 0.0011 + i * 1.4) * 14);
      ctx.globalAlpha = 0.07 + 0.04 * Math.sin(timeMs * 0.0018 + i);
      rect(ctx, ax, 4, 28, ah, i % 2 === 0 ? '#34d399' : '#a855f7');
    }
    ctx.restore();
    // Cozy chimney smoke from Cocoa Chalet
    drawRisingSteamPlumes(ctx, [{ x: 212, y: 148, spreadX: 8, riseH: 40, count: 5, color: '#e2e8f0' }], timeMs);
    drawWaterSparkles(ctx, { x: 266, y: 218, w: 120, h: 44 }, 12, timeMs, '#bae6fd', 91);
    drawAmbientSceneParticles(ctx, 'snow', 22, timeMs, skyMode);
    return;
  }

  // --- OUTER MAPLE TOWN ---
  if (sceneId === 'outer_maple' || sceneId === 'outer_maple_cursed') {
    drawSwayingHdCanopies(
      ctx,
      sceneId,
      [
        { x: 0, y: 128, w: 150, h: 60, phase: 0.4, amp: 1.3 },
        { x: 205, y: 132, w: 92, h: 66, phase: 1.6, amp: 1.5 },
        { x: 332, y: 142, w: 72, h: 52, phase: 2.5, amp: 1.4 },
        { x: 586, y: 68, w: 54, h: 80, phase: 3.2, amp: 1.4 },
      ],
      timeMs
    );
    drawWaterSparkles(ctx, { x: 282, y: 204, w: 66, h: 144 }, 14, timeMs, opts?.cursed ? '#67e8f9' : '#fde68a', 61);
    drawAmbientSceneParticles(ctx, 'maple', 16, timeMs, skyMode);
    return;
  }

  // --- OUTER CORAL ISLAND ---
  if (sceneId === 'outer_coral' || sceneId === 'outer_coral_cursed') {
    // Swaying tropical coconut palm fronds!
    drawSwayingHdCanopies(
      ctx,
      sceneId,
      [
        { x: 66, y: 148, w: 74, h: 54, phase: 0.3, amp: 1.7, strips: 3 },
        { x: 232, y: 144, w: 78, h: 56, phase: 1.5, amp: 1.8, strips: 3 },
        { x: 416, y: 148, w: 74, h: 54, phase: 2.7, amp: 1.7, strips: 3 },
        { x: 0, y: 256, w: 66, h: 48, phase: 0.9, amp: 1.5, strips: 3 },
        { x: 576, y: 256, w: 64, h: 48, phase: 2.1, amp: 1.5, strips: 3 },
      ],
      timeMs
    );
    // Gently bobbing left sailboat AND right Ghost Ship / Purified Galleon!
    drawBobbingHdBoat(
      ctx,
      sceneId,
      { x: 14, y: 168, w: 58, h: 62, waterY: 228, phase: 0.3, amp: 1.5 },
      timeMs
    );
    drawBobbingHdBoat(
      ctx,
      sceneId,
      {
        x: 504,
        y: 112,
        w: 134,
        h: 122,
        waterY: 234,
        phase: 2.0,
        amp: 1.8,
        foamColor: opts?.cursed ? 'rgba(103, 232, 249, 0.72)' : 'rgba(224, 247, 255, 0.75)',
      },
      timeMs
    );
    drawWaterSparkles(ctx, { x: 100, y: 138, w: 420, h: 92 }, 22, timeMs, opts?.cursed ? '#67e8f9' : '#e0f2fe', 83);
    return;
  }

  // --- 3 STORY LANDMARKS ---
  if (sceneId === 'landmark_school') {
    drawSwayingHdCanopies(
      ctx,
      'landmark_school',
      [
        { x: 28, y: 158, w: 94, h: 50, phase: 0.5, amp: 1.3 },
        { x: 530, y: 158, w: 96, h: 50, phase: 1.8, amp: 1.3 },
      ],
      timeMs
    );
    drawAmbientSceneParticles(ctx, 'sakura', 12, timeMs, skyMode);
    return;
  }

  if (sceneId === 'landmark_zhaosheng') {
    // Sparkling fountain spray arcs & basin ripples!
    drawWaterSparkles(ctx, { x: 218, y: 232, w: 106, h: 50 }, 16, timeMs, '#7dd3fc', 121);
    for (let i = 0; i < 6; i++) {
      const p = (timeMs * 0.0024 + i / 6) % 1;
      const dir = i % 2 === 0 ? -1 : 1;
      const fx = Math.round(271 + dir * p * 34);
      const fy = Math.round(234 - Math.sin(p * Math.PI) * 18 + p * 30);
      rect(ctx, fx, fy, 2, 2, '#e0f2fe');
    }
    return;
  }

  if (sceneId === 'landmark_fortress') {
    drawDancingPixelFire(ctx, 535, 270, 1.0, timeMs, 'warm');
    drawRisingSteamPlumes(ctx, [{ x: 364, y: 38, spreadX: 9, riseH: 36, count: 5, color: '#e2e8f0' }], timeMs);
    drawAmbientSceneParticles(ctx, 'snow', 18, timeMs, skyMode);
    return;
  }

  // --- BUILDING INTERIORS ---
  if (sceneId === 'building_tavern_interior') {
    drawDancingPixelFire(ctx, 79, 206, 1.05, timeMs, 'warm');
    drawFlickeringCandlePoints(
      ctx,
      [[180, 32], [202, 29], [224, 32], [412, 32], [434, 29], [456, 32], [116, 266], [129, 263], [378, 266], [391, 263]],
      timeMs,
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
      timeMs
    );
    drawFlickeringCandlePoints(ctx, [[90, 52], [224, 52], [406, 52], [546, 52]], timeMs, 8);
    return;
  }

  if (sceneId === 'building_magic_shop_interior') {
    drawFlickeringCandlePoints(ctx, [[276, 36], [312, 34], [354, 36], [186, 174]], timeMs, 7);
    drawAmbientSceneParticles(ctx, 'magic', 14, timeMs, 'night');
  }
}
