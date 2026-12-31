import type { SkyMode } from '../components/PixelCabinExterior';
import {
  applyIndoorSkyGlaze,
  applyOutdoorTerrainTimeGrade,
  drawHdSceneBackdrop,
  getLoadedHdSceneImage,
  resolveSeasonalOutdoorSceneId,
  type HdSceneId,
} from './hdSceneBackdrop';
import { loadGameSettings } from './gameSettings';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';
import { drawHdSceneLiveMotion, drawSwayingIndependentTree, resolveCanonicalTrainVisuals } from './hdSceneLiveMotion';
import type { OutdoorZone } from '../components/PixelOutdoorWorld';
import type { IndoorRoom } from '../components/PixelRoomInterior';
import type { RoomDecorConfig } from './world';
import {
  drawModularSpriteBottom,
  drawModularSpriteCentered,
  getModularImage,
} from './modularHdSprites';
import { EDITION } from './editionConfig';
export { drawModularSpriteBottom } from './modularHdSprites';
import { drawNb3Sprite } from './nb3SpriteEngine';
import { getLivingWorldSnapshot } from './livingNpcSchedule';
import {
  drawEveningLanternPools,
  drawGoldenHourRimPass,
  drawPixelLanternPool,
  drawSeasonalWeatherParticles,
  type LanternPoolAnchor,
  type TownSeason,
} from './townSeason';
import { bevelRect, hash2d, px, rect } from './pixelRenderer';
import {
  drawThemedBed,
  drawThemedBookshelf,
  drawThemedDesk,
  drawThemedFireplace,
  drawThemedLamp,
  drawThemedRug,
  drawThemedWallAndFloor,
  drawThemedWindow,
} from './terrariaFurniture';
import { drawHotSpringScene, drawNightMarketScene } from './newOutdoorScenes';
import {
  drawHiResFarmScene,
  drawHiResOutdoorBackdrop,
  drawHiResPondScene,
  drawHiResStationScene,
  drawHiResYardScene,
  type OutdoorHiResPalette,
} from './hiResOutdoorProps';
import {
  drawHiResLivingForegroundProps,
  drawHiResLivingWallProps,
  drawHiResLoftScene,
  drawHiResSunroomScene,
} from './hiResIndoorProps';
import { getCachedCustomMural, MURAL_SIZE } from './pixelMural';

export const WORLD_W = 640;
export const WORLD_H = 360;

// 4x4 Bayer matrix for authentic smooth pixel-art dithering
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// Static cloud puff geometry (hoisted to avoid per-frame allocations)
const CLOUD_PUFFS: readonly (readonly [number, number, number, number])[] = [
  [-22, 6, 11, 7],
  [-12, 2, 14, 10],
  [-2, -4, 15, 12],
  [10, -2, 14, 11],
  [22, 4, 12, 8],
  [30, 7, 8, 5],
];

const FARM_BED_COLS = [244, 320, 396] as const;
const FARM_BED_ROWS = [228, 258] as const;
const MARKET_BUNTING_COLORS = ['#e11d48', '#f59e0b', '#7c3aed', '#0d9488'] as const;

type FarmBlendedSpriteName = 'ext_farm_barn' | 'ext_farm_windmill';
const farmSpriteBlendCache = new Map<string, HTMLCanvasElement>();
const MAX_FARM_SPRITE_BLEND_CACHE = 8;

export function clearFarmSpriteBlendCache(): void {
  for (const canvas of farmSpriteBlendCache.values()) {
    canvas.width = 0;
    canvas.height = 0;
  }
  farmSpriteBlendCache.clear();
}

function drawGroundBlendedFarmSprite(
  ctx: CanvasRenderingContext2D,
  name: FarmBlendedSpriteName,
  cx: number,
  bottomY: number,
  maxW: number,
  maxH: number,
  season: TownSeason
): boolean {
  if (!Number.isFinite(maxW) || !Number.isFinite(maxH) || maxW <= 0 || maxH <= 0) return false;
  const img = getModularImage('buildings', name);
  if (!img) return false;
  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  if (sw <= 0 || sh <= 0) return false;

  if (typeof document === 'undefined') {
    return drawModularSpriteBottom(ctx, 'buildings', name, cx, bottomY, maxW, maxH);
  }

  const cacheKey = `${name}|${season}`;
  let blended = farmSpriteBlendCache.get(cacheKey);
  if (blended) {
    farmSpriteBlendCache.delete(cacheKey);
    farmSpriteBlendCache.set(cacheKey, blended);
  } else {
    const off = document.createElement('canvas');
    off.width = sw;
    off.height = sh;
    const octx = off.getContext('2d');
    if (!octx) {
      off.width = 0;
      off.height = 0;
      return drawModularSpriteBottom(ctx, 'buildings', name, cx, bottomY, maxW, maxH);
    }

    try {
      octx.imageSmoothingEnabled = false;
      octx.drawImage(img, 0, 0, sw, sh);

      // 1. Soft stepped destination-out edge masks to erase rectangular flank crop artifacts
      octx.save();
      try {
        octx.globalCompositeOperation = 'destination-out';
        if (name === 'ext_farm_barn') {
          const sx = sw / 362;
          const sy = sh / 353;
          const cutY = Math.round(276 * sy);
          // Left stray flank strip (x < 44, y < 276) with stepped vertical feather
          const leftFull = Math.round(34 * sx);
          const leftEdge = Math.round(44 * sx);
          octx.fillStyle = 'rgba(0,0,0,1)';
          octx.fillRect(0, 0, leftFull, Math.max(1, cutY - Math.round(8 * sy)));
          const leftSteps: readonly [number, number, number][] = [
            [leftFull, Math.max(1, Math.round(4 * sx)), 0.72],
            [leftFull + Math.round(4 * sx), Math.max(1, Math.round(3 * sx)), 0.45],
            [leftFull + Math.round(7 * sx), Math.max(1, leftEdge - (leftFull + Math.round(7 * sx))), 0.2],
          ];
          for (const [fx, fw, alpha] of leftSteps) {
            octx.fillStyle = `rgba(0,0,0,${alpha})`;
            octx.fillRect(fx, 0, fw, cutY);
          }
          // Soft horizontal transition into the lower left grass skirt (y = 266..276)
          octx.fillStyle = 'rgba(0,0,0,0.65)';
          octx.fillRect(0, Math.max(0, cutY - Math.round(8 * sy)), leftFull, Math.max(1, Math.round(4 * sy)));
          octx.fillStyle = 'rgba(0,0,0,0.32)';
          octx.fillRect(0, Math.max(0, cutY - Math.round(4 * sy)), leftFull, Math.max(1, Math.round(4 * sy)));

          // Right stray green hedge cutout strip (scoped vertically to y = 216..292 so the right roof eave y < 216 and bottom-right wooden trough y >= 296 stay intact)
          const rightStart = Math.round(330 * sx);
          const rightFull = Math.round(339 * sx);
          const hedgeTop = Math.round(216 * sy);
          const hedgeBot = Math.round(292 * sy);
          const hedgeH = Math.max(1, hedgeBot - hedgeTop);
          const hedgeSoft = Math.max(1, Math.round(4 * sy));
          octx.fillStyle = 'rgba(0,0,0,0.22)';
          octx.fillRect(rightStart, hedgeTop, Math.max(1, Math.round(3 * sx)), hedgeH);
          octx.fillStyle = 'rgba(0,0,0,0.5)';
          octx.fillRect(rightStart + Math.round(3 * sx), hedgeTop, Math.max(1, Math.round(3 * sx)), hedgeH);
          octx.fillStyle = 'rgba(0,0,0,0.78)';
          octx.fillRect(rightStart + Math.round(6 * sx), hedgeTop, Math.max(1, rightFull - (rightStart + Math.round(6 * sx))), hedgeH);
          octx.fillStyle = 'rgba(0,0,0,0.45)';
          octx.fillRect(rightFull, Math.max(0, hedgeTop - hedgeSoft), Math.max(1, sw - rightFull), hedgeSoft);
          octx.fillStyle = 'rgba(0,0,0,1)';
          octx.fillRect(rightFull, hedgeTop, Math.max(1, sw - rightFull), hedgeH);
          octx.fillStyle = 'rgba(0,0,0,0.45)';
          octx.fillRect(rightFull, hedgeBot, Math.max(1, sw - rightFull), hedgeSoft);
        } else {
          const sx = sw / 182;
          const sy = sh / 323;
          const startY = Math.round(180 * sy);
          const fullY = Math.round(188 * sy);
          // Left stray flank strip (x < 20, y > 180)
          const leftFull = Math.round(12 * sx);
          const leftEdge = Math.round(20 * sx);
          octx.fillStyle = 'rgba(0,0,0,0.45)';
          octx.fillRect(0, startY, leftFull, Math.max(1, fullY - startY));
          octx.fillStyle = 'rgba(0,0,0,1)';
          octx.fillRect(0, fullY, leftFull, Math.max(1, sh - fullY));
          octx.fillStyle = 'rgba(0,0,0,0.68)';
          octx.fillRect(leftFull, startY, Math.max(1, Math.round(3 * sx)), Math.max(1, sh - startY));
          octx.fillStyle = 'rgba(0,0,0,0.34)';
          octx.fillRect(leftFull + Math.round(3 * sx), startY, Math.max(1, leftEdge - (leftFull + Math.round(3 * sx))), Math.max(1, sh - startY));

          // Right stray flank strip (x > 164, y > 180)
          const rightStart = Math.round(164 * sx);
          const rightFull = Math.round(172 * sx);
          octx.fillStyle = 'rgba(0,0,0,0.34)';
          octx.fillRect(rightStart, startY, Math.max(1, Math.round(4 * sx)), Math.max(1, sh - startY));
          octx.fillStyle = 'rgba(0,0,0,0.68)';
          octx.fillRect(rightStart + Math.round(4 * sx), startY, Math.max(1, rightFull - (rightStart + Math.round(4 * sx))), Math.max(1, sh - startY));
          octx.fillStyle = 'rgba(0,0,0,0.45)';
          octx.fillRect(rightFull, startY, Math.max(1, sw - rightFull), Math.max(1, fullY - startY));
          octx.fillStyle = 'rgba(0,0,0,1)';
          octx.fillRect(rightFull, fullY, Math.max(1, sw - rightFull), Math.max(1, sh - fullY));
        }

        // Bottom 8px stepped pixel-feathered grass edge so ZERO hard horizontal cutoff remains
        const featherBands: readonly [number, number, number][] = [
          [8, 2, 0.14],
          [6, 2, 0.30],
          [4, 2, 0.56],
          [2, 2, 0.86],
        ];
        for (const [offsetFromBottom, bandH, baseAlpha] of featherBands) {
          const yPos = sh - offsetFromBottom;
          if (yPos < 0) continue;
          for (let x = 0; x < sw; x += 4) {
            const jitter = hash2d(x, yPos + (name === 'ext_farm_barn' ? 17 : 53));
            const a = Math.min(1, Math.max(0.08, baseAlpha + (jitter - 0.5) * 0.22));
            octx.fillStyle = `rgba(0,0,0,${a.toFixed(2)})`;
            octx.fillRect(x, yPos, Math.min(4, sw - x), bandH);
          }
        }
      } finally {
        octx.restore();
      }

      // 2. Seasonal meadow skirt tint (~bottom 12% of sprite) for summer/autumn/winter
      if (season !== 'spring') {
        const skirtH = Math.max(10, Math.round(sh * 0.12));
        const skirtY = sh - skirtH;
        const band1 = Math.max(2, Math.round(skirtH * 0.34));
        const band2 = Math.max(2, Math.round(skirtH * 0.33));
        const band3 = Math.max(2, skirtH - band1 - band2);
        const tintRgb =
          season === 'summer'
            ? '32, 134, 48'
            : season === 'autumn'
              ? '198, 128, 42'
              : '226, 240, 252';
        const tintAlphas: readonly [number, number, number] =
          season === 'winter'
            ? [0.22, 0.44, 0.64]
            : season === 'autumn'
              ? [0.16, 0.30, 0.44]
              : [0.12, 0.24, 0.36];
        octx.save();
        try {
          octx.globalCompositeOperation = 'source-atop';
          octx.fillStyle = `rgba(${tintRgb}, ${tintAlphas[0]})`;
          octx.fillRect(0, skirtY, sw, band1);
          octx.fillStyle = `rgba(${tintRgb}, ${tintAlphas[1]})`;
          octx.fillRect(0, skirtY + band1, sw, band2);
          octx.fillStyle = `rgba(${tintRgb}, ${tintAlphas[2]})`;
          octx.fillRect(0, skirtY + band1 + band2, sw, band3);
        } finally {
          octx.restore();
        }
      }
    } catch {
      off.width = 0;
      off.height = 0;
      return drawModularSpriteBottom(ctx, 'buildings', name, cx, bottomY, maxW, maxH);
    }

    if (farmSpriteBlendCache.size >= MAX_FARM_SPRITE_BLEND_CACHE) {
      const oldestKey = farmSpriteBlendCache.keys().next().value;
      if (oldestKey !== undefined) {
        const evicted = farmSpriteBlendCache.get(oldestKey);
        farmSpriteBlendCache.delete(oldestKey);
        if (evicted) {
          evicted.width = 0;
          evicted.height = 0;
        }
      }
    }
    farmSpriteBlendCache.set(cacheKey, off);
    blended = off;
  }

  if (blended.width <= 0 || blended.height <= 0) return false;

  const scale = Math.min(maxW / sw, maxH / sh);
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));
  const rx = Math.round(cx) - Math.round(dw / 2);
  const ry = Math.round(bottomY) - dh;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(blended, 0, 0, sw, sh, rx, ry, dw, dh);
  } finally {
    ctx.restore();
  }
  return true;
}

function drawFarmFoundationGroundTufts(
  ctx: CanvasRenderingContext2D,
  season: TownSeason
): void {
  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // Crisp integer-pixel ground contact shadows grounding barn & windmill foundations
    ctx.fillStyle = 'rgba(16, 36, 18, 0.24)';
    ctx.fillRect(16, 249, 174, 3);
    ctx.fillRect(22, 252, 162, 1);
    ctx.fillRect(470, 252, 84, 3);
    ctx.fillRect(476, 255, 72, 1);

    const tuftDark =
      season === 'winter'
        ? '#cbd5e1'
        : season === 'autumn'
          ? '#9a5b1e'
          : season === 'summer'
            ? '#1e6b2a'
            : '#2f8536';
    const tuftMid =
      season === 'winter'
        ? '#e2eef8'
        : season === 'autumn'
          ? '#c78532'
          : season === 'summer'
            ? '#2e8b38'
            : '#4eb246';
    const tuftHi =
      season === 'winter'
        ? '#f8fbff'
        : season === 'autumn'
          ? '#eab348'
          : season === 'summer'
            ? '#57b847'
            : '#7cd459';
    const accentA =
      season === 'winter'
        ? '#ffffff'
        : season === 'autumn'
          ? '#d97706'
          : season === 'summer'
            ? '#fef08a'
            : '#f9a8d4';
    const accentB =
      season === 'winter'
        ? '#dbeafe'
        : season === 'autumn'
          ? '#dc2626'
          : season === 'summer'
            ? '#ffffff'
            : '#fef08a';

    const drawTuftSpan = (xMin: number, xMax: number, yMin: number, yMax: number, seed: number) => {
      const spanH = Math.max(1, yMax - yMin);
      for (let x = xMin; x <= xMax; x += 6) {
        const h1 = hash2d(x, seed);
        const h2 = hash2d(x + 19, seed + 7);
        const tx = x + Math.floor(h1 * 3);
        const ty = yMin + Math.floor(h2 * spanH);
        const w = h1 > 0.55 ? 5 : 4;
        ctx.fillStyle = tuftDark;
        ctx.fillRect(tx, ty + 2, w, 2);
        ctx.fillStyle = tuftMid;
        ctx.fillRect(tx + 1, ty + 1, Math.max(2, w - 1), 2);
        ctx.fillStyle = tuftHi;
        ctx.fillRect(tx + 1, ty, 2, 1);
        if (w >= 5) {
          ctx.fillRect(tx + 3, ty, 1, 1);
        }
        if (h2 > 0.78) {
          ctx.fillStyle = h1 > 0.5 ? accentA : accentB;
          ctx.fillRect(tx + 2, ty - 1, 2, 1);
        }
      }
    };

    // Knit red barn foundation (x=14..192, y=246..253) & stone windmill base (x=468..556, y=250..256) into meadow
    drawTuftSpan(14, 188, 246, 251, 311);
    drawTuftSpan(468, 552, 250, 254, 523);
  } finally {
    ctx.restore();
  }
}

const INDOOR_WINDOW_SKY: Readonly<Record<SkyMode, { s1: string; s2: string }>> = {
  day: { s1: '#3b82f6', s2: '#bae6fd' },
  sunset: { s1: '#5b21b6', s2: '#fb923c' },
  night: { s1: '#0c1328', s2: '#1e1b4b' },
};

// Pixel-accurate outdoor lantern & warm window pool anchors (zero per-frame allocations)
const OUTDOOR_ZONE_LANTERN_POOLS: Readonly<Record<OutdoorZone, readonly LanternPoolAnchor[]>> = {
  yard: [
    [348, 186, 20, 0.30], // Cabin porch lantern
    [348, 224, 22, 0.14], // Porch ground spill
    [435, 192, 24, 0.34], // Garden lamppost
    [435, 246, 26, 0.16], // Stone-path light spill
    [254, 190, 18, 0.22], // Cabin left window warmth
    [372, 190, 18, 0.22], // Cabin right window warmth
  ],
  pond: [
    [355, 196, 24, 0.34], // Wooden fishing pier hanging lantern
    [355, 236, 20, 0.16], // Warm lantern reflection on pond surface
  ],
  farm: [
    [62, 178, 18, 0.26],  // Red barn left lamp/window
    [156, 178, 18, 0.26], // Red barn right lamp/window
    [110, 152, 16, 0.24], // Red barn hayloft window
    [512, 206, 18, 0.24], // Windmill doorway lantern
  ],
  station: [
    [175, 162, 20, 0.28], // West platform lamp
    [356, 162, 20, 0.28], // East platform lamp
    [231, 188, 22, 0.26], // Ticket booth arched window glow
    [418, 206, 22, 0.28], // Platform post lantern
  ],
  hotspring: [
    [135, 142, 20, 0.30], // Bamboo fence left lantern
    [218, 142, 20, 0.30], // Bamboo fence center lantern
    [302, 142, 20, 0.30], // Bamboo fence right lantern
    [70, 188, 16, 0.24],  // West stone path lantern
    [364, 186, 16, 0.24], // Deck edge lantern
    [566, 188, 16, 0.24], // East garden lantern
  ],
  market: [
    [124, 198, 28, 0.26], // Ramen stall counter pool
    [318, 204, 28, 0.26], // Windwhisper tavern doorway pool
    [519, 202, 28, 0.24], // Magic shop storefront pool
  ],
};

const OUTDOOR_ZONE_PARTICLE_SEEDS: Readonly<Record<OutdoorZone, number>> = {
  yard: 11,
  pond: 29,
  farm: 47,
  station: 67,
  hotspring: 89,
  market: 113,
};

function drawDitherBand(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  height: number,
  colorA: string,
  colorB: string
) {
  const y0 = yStart | 0;
  const h = height | 0;
  for (let y = 0; y < h; y++) {
    const ratio = y / Math.max(1, h - 1);
    for (let x = 0; x < WORLD_W; x += 2) {
      const thresh = BAYER4[y & 3][(x >> 1) & 3] / 16;
      ctx.fillStyle = ratio > thresh ? colorB : colorA;
      ctx.fillRect(x, (y0 + y) | 0, 2, 1);
    }
  }
}

function drawSteppedPixelCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
) {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const ir = Math.max(1, Math.round(r));
  ctx.fillStyle = color;
  for (let dy = -ir; dy <= ir; dy++) {
    const span = Math.floor(Math.sqrt(ir * ir - dy * dy));
    ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
  }
}

function drawSteppedCloudPuff(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  flatBottom = false
) {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.max(2, Math.round(rx));
  const iry = Math.max(2, Math.round(ry));
  const maxDy = flatBottom ? Math.floor(iry * 0.45) : iry;
  ctx.fillStyle = color;
  for (let dy = -iry; dy <= maxDy; dy++) {
    const ny = dy / iry;
    const span = Math.floor(irx * Math.sqrt(Math.max(0, 1 - ny * ny)));
    if (span > 0) {
      ctx.fillRect(icx - span, icy + dy, span * 2, 1);
    }
  }
}

function drawShadedCloud(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, alpha: number) {
  ctx.save();
  try {
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = alpha;
    const x0 = Math.round(cx * 2);
    const y0 = Math.round(cy * 2);
    const s = scale * 2;
    // Flat shaded underside base (cool slate shadow)
    rect(ctx, x0 - 26 * s, y0 + 7 * s, 58 * s, 4 * s, '#94a3b8');
    for (let i = 0; i < CLOUD_PUFFS.length; i++) {
      const [ox, oy, rx, ry] = CLOUD_PUFFS[i];
      drawSteppedCloudPuff(ctx, x0 + ox * s, y0 + oy * s + 3 * s, rx * s, ry * s, '#94a3b8', true);
    }
    // Mid-shadow soft silver transition
    rect(ctx, x0 - 25 * s, y0 + 5 * s, 56 * s, 4 * s, '#cbd5e1');
    for (let i = 0; i < CLOUD_PUFFS.length; i++) {
      const [ox, oy, rx, ry] = CLOUD_PUFFS[i];
      drawSteppedCloudPuff(ctx, x0 + ox * s, y0 + oy * s + 1.5 * s, rx * s, ry * s, '#cbd5e1', true);
    }
    // Main billowy cloud body
    rect(ctx, x0 - 24 * s, y0 + 3 * s, 54 * s, 4 * s, '#f1f5f9');
    for (let i = 0; i < CLOUD_PUFFS.length; i++) {
      const [ox, oy, rx, ry] = CLOUD_PUFFS[i];
      drawSteppedCloudPuff(ctx, x0 + ox * s, y0 + oy * s, rx * s, ry * s, '#f1f5f9', true);
    }
    // Sunlit cream-white rounded top highlight domes
    for (let i = 0; i < CLOUD_PUFFS.length; i++) {
      const [ox, oy, rx, ry] = CLOUD_PUFFS[i];
      drawSteppedCloudPuff(
        ctx,
        x0 + (ox - 1) * s,
        y0 + (oy - 2) * s,
        Math.max(3, rx * s * 0.72),
        Math.max(2, ry * s * 0.52),
        '#fffbeb',
        false
      );
      drawSteppedCloudPuff(
        ctx,
        x0 + (ox - 1.5) * s,
        y0 + (oy - 2.6) * s,
        Math.max(2, rx * s * 0.5),
        Math.max(2, ry * s * 0.34),
        '#ffffff',
        false
      );
    }
  } finally {
    ctx.restore();
  }
}

export interface OutdoorRenderState {
  zone: OutdoorZone;
  siteTitle: string;
  skyMode: SkyMode;
  hovered: string | null;
  crops: number[];
  fishing: boolean;
  trainProgress: number | null;
  trainDocked?: boolean;
  soaking?: boolean;
  /** @deprecated Hotspring campfire permanently removed; kept optional for caller compatibility. */
  marshmallowState?: 'idle' | 'roasting' | 'golden';
  gachaSpinning?: boolean;
  autoManaged?: boolean;
  season?: TownSeason;
  reducedMotion?: boolean;
  timeMs: number;
}

const SEASONAL_PALETTES: Record<TownSeason, Record<SkyMode, OutdoorHiResPalette>> = {
  spring: {
    day: {
      s1: '#3b8ee8',
      s2: '#70beff',
      s3: '#bce8ff',
      m1: '#5580b5',
      m2: '#3f7354',
      g1: '#62bf4e',
      g2: '#489f3c',
      g3: '#327b2f',
      dirt: '#8f633e',
      w1: '#35b8e8',
      w2: '#1683b8',
      glow: '#fef08a',
      amb: '',
      ambA: 0,
    },
    sunset: {
      s1: '#3b2468',
      s2: '#b34d7c',
      s3: '#fca574',
      m1: '#663f6b',
      m2: '#42474d',
      g1: '#598c44',
      g2: '#416e35',
      g3: '#2c5025',
      dirt: '#785134',
      w1: '#f09446',
      w2: '#a85124',
      glow: '#fde047',
      amb: '#f9a8d4',
      ambA: 0.08,
    },
    night: {
      s1: '#0a1129',
      s2: '#18244a',
      s3: '#2b396b',
      m1: '#1d2b52',
      m2: '#173638',
      g1: '#265c41',
      g2: '#1a4532',
      g3: '#102e23',
      dirt: '#4a3527',
      w1: '#235ab0',
      w2: '#14336e',
      glow: '#fde047',
      amb: '#0f172a',
      ambA: 0.2,
    },
  },
  summer: {
    day: {
      s1: '#1d6ad9',
      s2: '#499bf2',
      s3: '#9bd8ff',
      m1: '#3e68a3',
      m2: '#265743',
      g1: '#3fa33e',
      g2: '#2d8231',
      g3: '#1e5f24',
      dirt: '#8c5d37',
      w1: '#209cd9',
      w2: '#0e66a3',
      glow: '#fef08a',
      amb: '',
      ambA: 0,
    },
    sunset: {
      s1: '#2e1a59',
      s2: '#9c3a5e',
      s3: '#f58b45',
      m1: '#54325c',
      m2: '#333b42',
      g1: '#3f7337',
      g2: '#2d592b',
      g3: '#1e401e',
      dirt: '#734b2e',
      w1: '#e68425',
      w2: '#9e4711',
      glow: '#fde047',
      amb: '#fb923c',
      ambA: 0.1,
    },
    night: {
      s1: '#070e21',
      s2: '#121c3d',
      s3: '#212d59',
      m1: '#162042',
      m2: '#0f262c',
      g1: '#184231',
      g2: '#103025',
      g3: '#09211a',
      dirt: '#422e22',
      w1: '#1a4999',
      w2: '#0f2a5e',
      glow: '#fde047',
      amb: '#0f172a',
      ambA: 0.22,
    },
  },
  autumn: {
    day: {
      s1: '#3b73ba',
      s2: '#7ca9d9',
      s3: '#f2dab1',
      m1: '#6e688c',
      m2: '#8a4c2a',
      g1: '#c78c38',
      g2: '#a86b28',
      g3: '#7d4b1d',
      dirt: '#854e2b',
      w1: '#368ec2',
      w2: '#1d5d8c',
      glow: '#fef08a',
      amb: '#f59e0b',
      ambA: 0.04,
    },
    sunset: {
      s1: '#3d1b3f',
      s2: '#b3443b',
      s3: '#f7a44c',
      m1: '#6e3748',
      m2: '#6b3624',
      g1: '#a8692c',
      g2: '#854c1e',
      g3: '#5c3114',
      dirt: '#6b3e22',
      w1: '#e37e2b',
      w2: '#8f3f14',
      glow: '#fde047',
      amb: '#ea580c',
      ambA: 0.11,
    },
    night: {
      s1: '#0f0e21',
      s2: '#1e1c3b',
      s3: '#362c52',
      m1: '#282342',
      m2: '#332224',
      g1: '#593d22',
      g2: '#422b18',
      g3: '#2b1b10',
      dirt: '#42291c',
      w1: '#204d87',
      w2: '#122c54',
      glow: '#fde047',
      amb: '#1e1b4b',
      ambA: 0.22,
    },
  },
  winter: {
    day: {
      s1: '#4d7cb8',
      s2: '#8bb4db',
      s3: '#d8ebf7',
      m1: '#6c88ad',
      m2: '#89a3bd',
      g1: '#e6f1fa',
      g2: '#cfe2f2',
      g3: '#a8c4de',
      dirt: '#9aa5b5',
      w1: '#5cb3de',
      w2: '#276d9e',
      glow: '#fef08a',
      amb: '',
      ambA: 0,
    },
    sunset: {
      s1: '#2a2459',
      s2: '#7a528a',
      s3: '#f0b8c8',
      m1: '#5e5682',
      m2: '#6e6d8f',
      g1: '#d9d4eb',
      g2: '#b8b8db',
      g3: '#8c94bf',
      dirt: '#888da3',
      w1: '#6c8fc7',
      w2: '#39558a',
      glow: '#fde047',
      amb: '#c084fc',
      ambA: 0.08,
    },
    night: {
      s1: '#081024',
      s2: '#122245',
      s3: '#233b69',
      m1: '#23385e',
      m2: '#2d4669',
      g1: '#7d9ec2',
      g2: '#5f80a8',
      g3: '#415f87',
      dirt: '#576880',
      w1: '#245d8f',
      w2: '#143861',
      glow: '#fde047',
      amb: '#0f172a',
      ambA: 0.2,
    },
  },
};

export function renderOutdoorScene(ctx: CanvasRenderingContext2D, s: OutdoorRenderState) {
  ctx.imageSmoothingEnabled = false;
  const season: TownSeason = s.season ?? 'spring';
  const reducedMotion = s.reducedMotion ?? isPixelcoreReducedMotion();
  const safeTimeMs = Number.isFinite(s.timeMs) ? Math.max(0, s.timeMs) : 0;
  const fxTimeMs = reducedMotion ? 0 : safeTimeMs;
  const weatherParticlesEnabled = loadGameSettings().weatherParticlesEnabled;
  const outdoorSceneId: HdSceneId = resolveSeasonalOutdoorSceneId(s.zone, season);
  // Preload spring fallback & current seasonal plate; fall back cleanly to spring while a seasonal plate loads
  const drawnScene =
    drawHdSceneBackdrop(ctx, outdoorSceneId, WORLD_W, WORLD_H, s.skyMode, { deferTimeTint: true }) ||
    drawHdSceneBackdrop(ctx, `outdoor_${s.zone}` as HdSceneId, WORLD_W, WORLD_H, s.skyMode, { deferTimeTint: true });
  if (drawnScene) {
    // Seasonal complete unclipped tree resolvers (Spring Sakura / Summer Emerald / Autumn Maple / Winter Snow!)
    const deciduousTree =
      season === 'winter'
        ? 'ext_tree_winter_tree'
        : season === 'autumn'
          ? 'ext_tree_autumn_maple'
          : season === 'summer'
            ? 'ext_valley_green_full'
            : 'ext_yard_sakura';
    const hotspringTree =
      season === 'winter'
        ? 'ext_tree_winter_tree'
        : season === 'autumn'
          ? 'ext_tree_autumn_maple'
          : season === 'summer'
            ? 'ext_valley_green_full'
            : 'ext_hotspring_sakura_full';
    const pineTree = season === 'winter' ? 'ext_tree_winter_pine' : 'ext_yard_pine';
    const valleyGreenOrSeasonal =
      season === 'winter'
        ? 'ext_tree_winter_pine'
        : season === 'autumn'
          ? 'ext_tree_autumn_maple'
          : 'ext_valley_green_full';
    const willowTree =
      season === 'winter'
        ? 'ext_tree_winter_willow'
        : season === 'autumn'
          ? 'ext_tree_autumn_willow'
          : 'ext_pond_willow';

    // === TRUE MULTI-LAYER SCENE GRAPH EXTRACTED 1:1 FROM COMPLETE HD SCENES ===
    if (s.zone === 'yard') {
      // L1: Independent root-anchored swaying seasonal pine & deciduous trees (ZERO sky/mountain dragging!)
      drawSwayingIndependentTree(ctx, 'props', pineTree, 88.5, 227.5, 83, 96, fxTimeMs, {
        phase: 0.4,
        swayAmp: 0.026,
      });
      drawSwayingIndependentTree(ctx, 'props', deciduousTree, 550.5, 237.5, 96, 98, fxTimeMs, {
        phase: 2.1,
        swayAmp: 0.032,
      });
      // L2: Pixel-exact extracted Dongdong Cabin + picket fences + mailbox + lamppost
      drawModularSpriteBottom(ctx, 'buildings', 'ext_yard_cabin', 318, 281.5, 371, 211);
    } else if (s.zone === 'pond') {
      // L1: Independent root-anchored swaying seasonal weeping willow overhanging the pond
      drawSwayingIndependentTree(ctx, 'props', willowTree, 56.5, 232, 118, 126, fxTimeMs, {
        phase: 0.8,
        swayAmp: 0.036,
        speed: 0.0013,
      });
      // L2: Pixel-exact extracted wooden fishing pier + glowing lantern + tackle box + rod
      drawModularSpriteBottom(ctx, 'buildings', 'ext_pond_pier', 428.2, 271.5, 163.5, 103);
      // L2b: Subtle integer-pixel submerged piling shadows & animated waterline foam/ripples (y=269..274, zero shadowBlur)
      ctx.save();
      try {
        const pierPilingXs = [355, 386, 415, 444, 464] as const;
        const pierRippleStep = Math.floor(fxTimeMs / 280);
        // Soft dark-teal water contact shadow band beneath the pier overhang
        ctx.fillStyle = 'rgba(12, 42, 64, 0.34)';
        ctx.fillRect(348, 269, 118, 2);
        ctx.fillStyle = 'rgba(12, 42, 64, 0.20)';
        ctx.fillRect(350, 271, 114, 2);
        for (let pIdx = 0; pIdx < pierPilingXs.length; pIdx++) {
          const px0 = pierPilingXs[pIdx]!;
          const rippleShift = ((pierRippleStep + pIdx) % 3) - 1;
          // Submerged wooden piling shadow & reflection stub (y=269..274)
          ctx.fillStyle = 'rgba(15, 35, 56, 0.42)';
          ctx.fillRect(px0 - 3, 269, 6, 3);
          ctx.fillStyle = 'rgba(15, 35, 56, 0.24)';
          ctx.fillRect(px0 - 2 + rippleShift, 272, 5, 2);
          // Gentle animated pale-aqua waterline foam collar kissing each piling
          ctx.fillStyle = 'rgba(224, 247, 255, 0.62)';
          ctx.fillRect(px0 - 5 + rippleShift, 270, 10, 1);
          ctx.fillStyle = 'rgba(186, 230, 253, 0.38)';
          ctx.fillRect(px0 - 7 - rippleShift, 272, 14, 1);
        }
        // Subtle animated lapping waterline glints under the pier span (y=273..274)
        const glintShift = (pierRippleStep % 4) - 1;
        ctx.fillStyle = 'rgba(224, 242, 254, 0.32)';
        ctx.fillRect(364 + glintShift, 273, 18, 1);
        ctx.fillRect(400 - glintShift, 274, 16, 1);
        ctx.fillRect(434 + glintShift, 273, 14, 1);
      } finally {
        ctx.restore();
      }
    } else if (s.zone === 'farm') {
      // L1: Independent 100% complete unclipped seasonal swaying trees (layered naturally with zero cropped edges!)
      drawSwayingIndependentTree(ctx, 'props', deciduousTree, 18, 236, 62, 60, fxTimeMs, {
        phase: 0.3,
        swayAmp: 0.03,
      });
      drawSwayingIndependentTree(ctx, 'props', valleyGreenOrSeasonal, 576, 240, 56, 64, fxTimeMs, {
        phase: 1.9,
        swayAmp: 0.028,
      });
      drawSwayingIndependentTree(ctx, 'props', deciduousTree, 618, 242, 60, 58, fxTimeMs, {
        phase: 3.1,
        swayAmp: 0.032,
        flipX: true,
      });
      // L2: Ground-blended Red Barn, Raised Planter Beds & Stone Windmill Tower
      drawGroundBlendedFarmSprite(ctx, 'ext_farm_barn', 103, 251, 181, 176.5, season);
      drawModularSpriteBottom(ctx, 'buildings', 'ext_farm_planter', 322, 271.5, 259, 79);
      drawGroundBlendedFarmSprite(ctx, 'ext_farm_windmill', 512, 254, 91, 161.5, season);
      drawFarmFoundationGroundTufts(ctx, season);
      // L2b: Live rotating HD windmill sails mounted on the exact bronze hub (510, 134)
      const bladeAngle = (fxTimeMs / 2600) % (Math.PI * 2);
      drawModularSpriteCentered(ctx, 'buildings', 'bld_windmill_blades', 510, 134, 108, 108, {
        rotation: bladeAngle,
      });
      // L2c: Live 4-stage HD pixel crops planted cleanly inside the 6 dark-soil planter beds
      const cropCount = s.crops.length;
      for (let i = 0; i < Math.min(cropCount, 12); i++) {
        const stage = Math.max(0, Math.min(3, Math.floor(s.crops[i] ?? 0)));
        if (stage <= 0 && cropCount > 6 && i >= 6) continue;
        const cellIdx = i % 6;
        const col = cellIdx % 3;
        const row = Math.floor(cellIdx / 3);
        const subOffset = cropCount > 6 ? (i < 6 ? -16 : 16) : 0;
        const cx = FARM_BED_COLS[col] + subOffset;
        const by = FARM_BED_ROWS[row];
        const sz = stage === 0 ? 18 : stage === 1 ? 24 : stage === 2 ? 30 : 34;
        const sway = stage >= 2 ? Math.round(Math.sin(fxTimeMs / 680 + i * 1.1)) : 0;
        drawModularSpriteBottom(ctx, 'props', `farm_crop_stage${stage}`, cx + sway, by, sz, sz);
      }
    } else if (s.zone === 'station') {
      // L0b: 5 independent 100% complete unclipped seasonal swaying trees behind the steel railway tracks!
      drawSwayingIndependentTree(ctx, 'props', deciduousTree, 28, 226, 64, 62, fxTimeMs, { phase: 0.2, swayAmp: 0.032 });
      drawSwayingIndependentTree(ctx, 'props', valleyGreenOrSeasonal, 73, 226, 52, 58, fxTimeMs, { phase: 1.4, swayAmp: 0.028 });
      drawSwayingIndependentTree(ctx, 'props', deciduousTree, 522, 226, 62, 60, fxTimeMs, { phase: 2.3, swayAmp: 0.032, flipX: true });
      drawSwayingIndependentTree(ctx, 'props', valleyGreenOrSeasonal, 572, 226, 56, 64, fxTimeMs, { phase: 3.5, swayAmp: 0.028, flipX: true });
      drawSwayingIndependentTree(ctx, 'props', deciduousTree, 618, 226, 58, 56, fxTimeMs, { phase: 4.4, swayAmp: 0.032 });

      // Preload pixel-exact foreground station plate (snow-capped winter version in winter!)
      const stationFgId: HdSceneId = season === 'winter' ? 'outdoor_station_fg_winter' : 'outdoor_station_fg';
      const stationFgImg = getLoadedHdSceneImage(stationFgId) ?? getLoadedHdSceneImage('outdoor_station_fg');
      if (s.trainProgress !== null && Number.isFinite(s.trainProgress)) {
        // Layer 1: Live canonical HD train (Normal Vintage / K404 Cursed / K404 Astral) flush on the LOWER front steel rail (bottomY = 244)
        const trainVis = resolveCanonicalTrainVisuals(s.skyMode);
        const tx = Math.round(s.trainProgress * 2);
        const railBottomY = 244;
        drawModularSpriteBottom(ctx, 'buildings', trainVis.car, tx + 38, railBottomY, 83, 57);
        drawModularSpriteBottom(ctx, 'buildings', trainVis.car, tx + 120, railBottomY, 83, 57);
        drawModularSpriteBottom(ctx, 'buildings', trainVis.loco, tx + 206, railBottomY, 93, 67);

        // Billowing pixel steam / stardust plumes from the locomotive chimney
        const docked = Boolean(s.trainDocked);
        const puffCount = docked ? 6 : 5;
        for (let pIdx = 0; pIdx < puffCount; pIdx++) {
          const prog = (fxTimeMs / (docked ? 2100 : 860) + pIdx / puffCount) % 1;
          const sx = docked
            ? Math.round(tx + 224 + Math.sin(prog * 6.5 + pIdx * 1.2) * (3 + prog * 4) - prog * 9)
            : Math.round(tx + 222 - prog * 54);
          const sy = Math.round(188 - prog * (docked ? 36 : 26));
          const sr = Math.round((docked ? 3 : 5) + prog * (docked ? 8 : 9));
          ctx.save();
          try {
            ctx.globalAlpha = (docked ? Math.sin(prog * Math.PI) : 1 - prog) * 0.72;
            drawSteppedPixelCircle(ctx, sx, sy, sr, trainVis.steamColor);
          } finally {
            ctx.restore();
          }
        }

        // Headlamp beam on the track (always glows on K404 trains or at dusk/night!)
        if (s.skyMode !== 'day' || trainVis.variant !== 'normal') {
          ctx.save();
          try {
            ctx.fillStyle = s.skyMode === 'night' ? trainVis.headlampRgbaNight : trainVis.headlampRgbaDay;
            ctx.beginPath();
            ctx.moveTo(tx + 244, 210);
            ctx.lineTo(tx + 344, 190);
            ctx.lineTo(tx + 344, 244);
            ctx.lineTo(tx + 244, 220);
            ctx.closePath();
            ctx.fill();
          } finally {
            ctx.restore();
          }
        }

        // Layer 2: Pixel-exact alpha foreground cutout (station pavilion + vending machine + trash can + flowers)
        // ZERO stray sky/grass pixels — train glides cleanly behind the station & peeks cleanly through the gap!
        if (stationFgImg) {
          ctx.save();
          try {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(stationFgImg, 0, 0, WORLD_W, WORLD_H);
          } finally {
            ctx.restore();
          }
        }
      } else if (!stationFgImg) {
        // Trigger background load so station foreground cutout is ready the instant a train arrives!
        drawHdSceneBackdrop(ctx, stationFgId, WORLD_W, WORLD_H, s.skyMode, { isIndoor: true, deferTimeTint: true });
      }

      // Layer 2b: Crisp carved wood-ink signboard lettering centered on the blank station plaque (world 266, 149)
      ctx.save();
      try {
        const stationSignTitle = EDITION.isPureGame ? '森林车站' : '东东森林站';
        ctx.fillStyle = '#b47a32';
        ctx.fillRect(223.5, 148.5, 1.5, 1.5);
        ctx.fillRect(307.5, 148.5, 1.5, 1.5);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(223.5, 148.5, 0.5, 0.5);
        ctx.fillRect(307.5, 148.5, 0.5, 0.5);
        ctx.font = 'bold 12px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff7e0';
        ctx.fillText(stationSignTitle, 266, 149.5);
        ctx.fillStyle = '#4a2511';
        ctx.fillText(stationSignTitle, 266, 149);
      } finally {
        ctx.restore();
      }

      // Layer 3: Stationmaster Owl Ticket Agent 阿得/阿彻 sitting visibly inside the wooden arched ticket window!
      const agentBob = Math.round(Math.sin(fxTimeMs * 0.0042) * 0.8);
      ctx.save();
      try {
        ctx.beginPath();
        ctx.rect(209, 172, 45, 30);
        ctx.clip();
        drawNb3Sprite(ctx, 'booth_owl_ticket_agent', 231, 216 + agentBob, {
          facing: 'right',
          moving: false,
          timeMs: fxTimeMs,
          scale: 0.76,
          drawShadow: false,
          entityKey: 'station_owl_ticket_agent',
        });
      } finally {
        ctx.restore();
      }
    } else if (s.zone === 'hotspring') {
      // L1: 2 complete unclipped seasonal trees gently swaying BEHIND the bamboo lantern fence
      // + L2a: Widened spotless NB3 bamboo privacy fence (vertical pillars x=84..348 flush with widest pool stones!)
      // Clipped cleanly above y=199 so nothing leaks below the rear stone rim, then occluded in front by L2a-fg!
      ctx.save();
      try {
        ctx.beginPath();
        ctx.rect(0, 0, WORLD_W, 199);
        ctx.clip();
        drawSwayingIndependentTree(ctx, 'props', hotspringTree, 142, 204, 148, 140, fxTimeMs, {
          phase: 1.1,
          swayAmp: 0.026,
          flipX: true,
        });
        drawSwayingIndependentTree(ctx, 'props', hotspringTree, 314, 204, 154, 146, fxTimeMs, {
          phase: 2.8,
          swayAmp: 0.028,
        });
        drawModularSpriteBottom(ctx, 'buildings', 'ext_hotspring_bamboo', 216, 202, 278, 88);
      } finally {
        ctx.restore();
      }
      // L2a-fg: Pixel-exact seasonal pool rim boulders + bamboo water spout + falling waterfall IN FRONT OF fence!
      drawModularSpriteBottom(ctx, 'buildings', `ext_hotspring_rim_${season}`, 215, 210, 280, 55);
      // L2b: Spotless NB3 wooden stargazing observation deck + chalkboard + brass telescope (all gaps transparent!)
      drawModularSpriteBottom(ctx, 'buildings', 'ext_hotspring_deck', 454, 238, 144, 92);
      // L2c: 2 complete unclipped grand seasonal trees framing Mount Fuji (ZERO flat cut edges!)
      drawSwayingIndependentTree(ctx, 'props', hotspringTree, 26, 244, 168, 160, fxTimeMs, {
        phase: 0.3,
        swayAmp: 0.032,
      });
      drawSwayingIndependentTree(ctx, 'props', hotspringTree, 598, 242, 174, 164, fxTimeMs, {
        phase: 2.1,
        swayAmp: 0.032,
        flipX: true,
      });
    } else if (s.zone === 'market') {
      // L1: Pixel-exact extracted Night Market Trio (Ramen Stall, Windwhisper Tavern, Magic Shop + warm reflections)
      drawModularSpriteBottom(ctx, 'buildings', 'ext_market_ramen', 122, 293.5, 207, 185);
      drawModularSpriteBottom(ctx, 'buildings', 'ext_market_tavern', 318, 293.5, 187, 193);
      drawModularSpriteBottom(ctx, 'buildings', 'ext_market_magic', 519, 293.5, 217, 193);

      // L2: Night Market Ramen Stall shopkeepers (拉面 + 阿焰) cleanly behind the exact open wooden ramen counter!
      const livingNow = getLivingWorldSnapshot(s.skyMode);
      const ramianAtRamenShop = !livingNow.absentInteriorNpcs.has('npc_ramian');
      ctx.save();
      try {
        ctx.beginPath();
        ctx.rect(62, 166, 134, 38);
        ctx.clip();
        if (ramianAtRamenShop) {
          drawNb3Sprite(ctx, 'town_ramian_bluepanda', 113, 221, {
            facing: 'right',
            moving: false,
            timeMs: fxTimeMs,
            scale: 0.84,
            drawShadow: false,
            entityKey: 'night_market_ramian_stall',
          });
        }
        drawNb3Sprite(ctx, 'interior_npc_ayan', 151, 222, {
          facing: 'left',
          moving: false,
          timeMs: fxTimeMs,
          scale: 0.82,
          drawShadow: false,
          entityKey: 'night_market_ayan_stall',
        });
      } finally {
        ctx.restore();
      }

      // L3: Razor-sharp catenary cables + 11 individually pendulum-swaying extracted lanterns + crisp fluttering bunting flags!
      const upperCableY = (wx: number) => {
        const u = wx / WORLD_W;
        const sag = Math.sin(u * Math.PI);
        return Math.round(3 + sag * 33 + Math.sin(fxTimeMs * 0.0015 + u * 3.1) * 0.7 * sag);
      };
      const lowerCableY = (wx: number) => {
        const u = wx / WORLD_W;
        const sag = Math.sin(u * Math.PI);
        return Math.round(25 + sag * 40 + Math.sin(fxTimeMs * 0.0018 + u * 3.4 + 0.8) * 0.9 * sag);
      };

      // Draw crisp lower catenary wire & 15 festive pixel triangular bunting flags
      for (let wx = 0; wx < WORLD_W; wx += 2) {
        const wy = lowerCableY(wx);
        rect(ctx, wx, wy, 2, 1, '#1e1326');
        rect(ctx, wx, wy + 1, 2, 1, '#78350f');
      }
      for (let f = 0; f < 15; f++) {
        const fx = Math.round(20 + f * 42.8);
        const fy = lowerCableY(fx) + 1;
        const col = MARKET_BUNTING_COLORS[f % MARKET_BUNTING_COLORS.length]!;
        const flutter = Math.round(Math.sin(fxTimeMs * 0.0034 + f * 0.9) * 1.1);
        ctx.save();
        try {
          ctx.fillStyle = '#241030';
          ctx.beginPath();
          ctx.moveTo(fx - 6, fy);
          ctx.lineTo(fx + 6, fy);
          ctx.lineTo(fx + flutter, fy + 13);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(fx - 5, fy + 1);
          ctx.lineTo(fx + 5, fy + 1);
          ctx.lineTo(fx + flutter, fy + 11);
          ctx.closePath();
          ctx.fill();
          px(ctx, fx + Math.round(flutter * 0.35), fy + 4, '#fef08a');
        } finally {
          ctx.restore();
        }
      }

      // Draw crisp upper catenary wire
      for (let wx = 0; wx < WORLD_W; wx += 2) {
        const wy = upperCableY(wx);
        rect(ctx, wx, wy, 2, 1, '#1e1326');
        rect(ctx, wx, wy + 1, 2, 1, '#92400e');
      }

      // Hang 11 copies of our spotless single extracted red lantern, each pendulum-swinging smoothly from its hook!
      for (let i = 0; i < 11; i++) {
        const lx = Math.round(32 + i * 57.6);
        const ly = upperCableY(lx);
        const swing = reducedMotion ? 0 : Math.sin(fxTimeMs * 0.0021 + i * 0.85) * 0.055;

        // Stepped-pixel concentric warm gold dithered light pool behind each lantern (zero shadowBlur, zero ctx.arc, zero alloc!)
        drawPixelLanternPool(ctx, lx, (ly + 15) | 0, 16, 0.32, fxTimeMs, i * 1.4);

        ctx.save();
        try {
          ctx.translate(lx, ly);
          ctx.rotate(swing);
          drawModularSpriteBottom(ctx, 'props', 'ext_market_lantern_single', 0, 38, 20, 38.5);
        } finally {
          ctx.restore();
        }
      }
    }

    // L3b: Apply consistent Sunset / Moonlight atmospheric grading over terrain, buildings & trees
    // (leaves the real starry sky & sunset clouds pure AND leaves Layer 4 emissive windows/lamps brightly glowing!)
    const effectivePhase = s.zone === 'market' ? 'night' : s.skyMode;
    if (s.zone !== 'market') {
      applyOutdoorTerrainTimeGrade(ctx, WORLD_W, WORLD_H, s.skyMode);
      // Crisp integer-pixel golden-hour rim warmth & subtle slanted light shafts
      drawGoldenHourRimPass(ctx, WORLD_W, WORLD_H, season, s.skyMode, fxTimeMs, reducedMotion);
    }

    // L3c: Crisp stepped-pixel evening lantern & warm window glow pools (zero shadowBlur / zero gradient alloc)
    drawEveningLanternPools(ctx, OUTDOOR_ZONE_LANTERN_POOLS[s.zone], effectivePhase, fxTimeMs, reducedMotion);

    // L4: Pure-additive live atmospheric motion & warm emissive lights ON TOP (glowing windows/lamps, steam, water glints)
    drawHdSceneLiveMotion(ctx, outdoorSceneId, fxTimeMs, effectivePhase, { season });

    // L4b: Layered integer-pixel seasonal weather particles (2-tone sakura, blinking fireflies/sun-motes, 3x2/2x3 maple leaves, parallax snow)
    if (weatherParticlesEnabled) {
      drawSeasonalWeatherParticles(ctx, WORLD_W, WORLD_H, season, effectivePhase, fxTimeMs, {
        reducedMotion,
        density: s.zone === 'market' ? 0.45 : 0.72,
        seedOffset: OUTDOOR_ZONE_PARTICLE_SEEDS[s.zone],
      });
    }
    return;
  }

  if (s.zone === 'hotspring') {
    drawHotSpringScene(ctx, {
      skyMode: s.skyMode,
      soaking: Boolean(s.soaking),
      season,
      timeMs: safeTimeMs,
      reducedMotion: s.reducedMotion,
      weatherParticlesEnabled,
    });
    return;
  }
  if (s.zone === 'market') {
    drawNightMarketScene(ctx, {
      skyMode: 'night',
      gachaSpinning: Boolean(s.gachaSpinning),
      season,
      timeMs: safeTimeMs,
      reducedMotion: s.reducedMotion,
      weatherParticlesEnabled,
    });
    return;
  }

  const pal: OutdoorHiResPalette = SEASONAL_PALETTES[season][s.skyMode];

  // 1. Dithered Terraria Sky
  rect(ctx, 0, 0, WORLD_W, 64, pal.s1);
  drawDitherBand(ctx, 64, 34, pal.s1, pal.s2);
  rect(ctx, 0, 98, WORLD_W, 38, pal.s2);
  drawDitherBand(ctx, 136, 36, pal.s2, pal.s3);
  rect(ctx, 0, 172, WORLD_W, 30, pal.s3);

  // Twinkling stars
  if (s.skyMode !== 'day') {
    for (let i = 0; i < 36; i++) {
      const sx = Math.floor(hash2d(i, 1) * WORLD_W);
      const sy = Math.floor(hash2d(i, 2) * 110);
      const blink = Math.sin(fxTimeMs / 480 + i * 1.7) > 0.1;
      if (blink) {
        px(ctx, sx, sy, i % 4 === 0 ? '#fef08a' : '#ffffff');
        if (i % 5 === 0) {
          px(ctx, sx - 1, sy, '#fef9c3');
          px(ctx, sx + 1, sy, '#fef9c3');
          px(ctx, sx, sy - 1, '#fef9c3');
          px(ctx, sx, sy + 1, '#fef9c3');
        }
      }
    }
  }

  // Crisp Stepped Pixel Circle Sun / Moon (with subtle shaded craters on the moon)
  if (s.skyMode === 'night') {
    const mx = 526;
    const my = 41;
    ctx.save();
    try {
      ctx.globalAlpha = 0.16;
      drawSteppedPixelCircle(ctx, mx, my, 18, '#fef9c3');
    } finally {
      ctx.restore();
    }
    drawSteppedPixelCircle(ctx, mx, my, 15, '#e8d27c');
    drawSteppedPixelCircle(ctx, mx - 1, my - 1, 14, '#fef08a');
    // Sunlit top-left crescent gleam
    drawSteppedPixelCircle(ctx, mx - 4, my - 4, 8, '#fef9c3');
    drawSteppedPixelCircle(ctx, mx - 2, my - 2, 11, '#fef08a');
    // Subtle lunar mare & stepped pixel craters with tiny sunlit inner rims
    drawSteppedPixelCircle(ctx, mx - 5, my - 4, 3, '#dfd07c');
    px(ctx, mx - 6, my - 5, '#fefce8');
    drawSteppedPixelCircle(ctx, mx + 4, my - 3, 2, '#d6c16c');
    px(ctx, mx + 3, my - 4, '#fef9c3');
    drawSteppedPixelCircle(ctx, mx + 2, my + 5, 3, '#d6c16c');
    px(ctx, mx + 1, my + 4, '#fef9c3');
    drawSteppedPixelCircle(ctx, mx - 6, my + 4, 2, '#dfd07c');
    px(ctx, mx - 7, my + 3, '#fefce8');
    rect(ctx, mx + 7, my + 2, 2, 2, '#ccb65e');
  } else {
    const sx = 518;
    const sy = s.skyMode === 'sunset' ? 130 : 40;
    const r = s.skyMode === 'sunset' ? 17 : 15;
    ctx.save();
    try {
      ctx.globalAlpha = 0.16;
      drawSteppedPixelCircle(ctx, sx, sy, r + 4, s.skyMode === 'sunset' ? '#fb923c' : '#fef08a');
      ctx.globalAlpha = 0.28;
      drawSteppedPixelCircle(ctx, sx, sy, r + 2, s.skyMode === 'sunset' ? '#facc15' : '#fde047');
    } finally {
      ctx.restore();
    }
    drawSteppedPixelCircle(ctx, sx, sy, r, s.skyMode === 'sunset' ? '#f97316' : '#facc15');
    drawSteppedPixelCircle(ctx, sx, sy, r - 2, s.skyMode === 'sunset' ? '#facc15' : '#fde047');
    drawSteppedPixelCircle(ctx, sx - 2, sy - 2, r - 6, '#fef9c3');
    drawSteppedPixelCircle(ctx, sx - 3, sy - 3, Math.max(3, r - 10), '#ffffff');
  }

  // Drifting Shaded Hi-Res Pixel Clouds (integer-snapped)
  const cAlpha = s.skyMode === 'night' ? 0.22 : 0.92;
  const c1 = Math.round(((fxTimeMs * 0.008) % (WORLD_W + 120)) - 60);
  const c2 = Math.round(((fxTimeMs * 0.005 + 340) % (WORLD_W + 120)) - 60);
  drawShadedCloud(ctx, c1, 44, 1.3, cAlpha);
  drawShadedCloud(ctx, c2, 74, 1.0, cAlpha * 0.9);

  // 2. Native 1280×720 Painterly Mountains, Seasonal Foothills, Meadow & Cobblestone Footpath
  drawHiResOutdoorBackdrop(ctx, s.skyMode, pal, fxTimeMs, season);

  // 3. Native 1280×720 Zone-Specific Hi-Res Pixel Architecture & Props
  if (s.zone === 'yard') {
    drawHiResYardScene(ctx, pal, s.siteTitle, s.hovered, fxTimeMs, season);
  } else if (s.zone === 'farm') {
    drawHiResFarmScene(ctx, s.crops, fxTimeMs, Boolean(s.autoManaged), season);
  } else if (s.zone === 'pond') {
    drawHiResPondScene(ctx, pal, s.fishing, fxTimeMs, season);
  } else if (s.zone === 'station') {
    const safeTrainProgress =
      s.trainProgress !== null && Number.isFinite(s.trainProgress) ? s.trainProgress : null;
    drawHiResStationScene(ctx, pal, safeTrainProgress, fxTimeMs, season, s.skyMode, Boolean(s.trainDocked));
  }

  // 4. Ambient sky tint + crisp golden-hour rim warmth, evening lantern pools & layered seasonal weather particles
  if (pal.ambA > 0) {
    ctx.save();
    try {
      ctx.globalAlpha = pal.ambA;
      rect(ctx, 0, 0, WORLD_W, WORLD_H, pal.amb);
    } finally {
      ctx.restore();
    }
  }
  drawGoldenHourRimPass(ctx, WORLD_W, WORLD_H, season, s.skyMode, fxTimeMs, reducedMotion);
  drawEveningLanternPools(ctx, OUTDOOR_ZONE_LANTERN_POOLS[s.zone], s.skyMode, fxTimeMs, reducedMotion);
  if (weatherParticlesEnabled) {
    drawSeasonalWeatherParticles(ctx, WORLD_W, WORLD_H, season, s.skyMode, fxTimeMs, {
      reducedMotion,
      density: 0.95,
      seedOffset: OUTDOOR_ZONE_PARTICLE_SEEDS[s.zone],
    });
  }
}

export interface IndoorRenderState {
  room: IndoorRoom;
  skyMode: SkyMode;
  decor: RoomDecorConfig;
  lampOn: boolean;
  fireOn: boolean;
  resting: boolean;
  musicOn: boolean;
  chestUnlocked: boolean;
  flowerBloom: number;
  timeMs: number;
  reducedMotion?: boolean;
  /** Skip drawing the unlocked living-room chest in the background pass so caller can Y-sort it with actors */
  skipForegroundChest?: boolean;
  /** Optional callback to render the sleeping character on the pillow directly UNDER the themed quilt */
  onDrawSleeper?: (ctx: CanvasRenderingContext2D) => void;
}

function getLivingThemeSceneId(theme: RoomDecorConfig['wallFloor']): HdSceneId {
  return theme === 'stardew' ? 'indoor_living' : (`indoor_living_${theme}` as HdSceneId);
}

const LIVING_MIX_SLOT_RECTS: readonly (readonly [keyof RoomDecorConfig, number, number, number, number])[] = [
  ['bookshelf', 66, 20, 98, 180],
  ['curtains', 236, 36, 118, 90],
  ['fireplace', 354, 88, 88, 112],
  ['fireplace', 320, 162, 34, 38],
  ['desk', 166, 108, 70, 104],
  ['desk', 236, 126, 28, 86],
  ['lamp', 512, 68, 42, 64],
  ['lamp', 518, 132, 30, 68],
  ['bed', 548, 132, 90, 138],
  ['bed', 506, 200, 42, 70],
  ['rug', 200, 236, 240, 86],
];

const livingMixPlateCache = new Map<string, HTMLCanvasElement>();
const MAX_LIVING_MIX_PLATES = 4;

export function clearLivingMixPlateCache(): void {
  for (const canvas of livingMixPlateCache.values()) {
    canvas.width = 0;
    canvas.height = 0;
  }
  livingMixPlateCache.clear();
  clearFarmSpriteBlendCache();
}

export function renderIndoorScene(ctx: CanvasRenderingContext2D, s: IndoorRenderState) {
  ctx.imageSmoothingEnabled = false;
  const safeTimeMs = Number.isFinite(s.timeMs) ? Math.max(0, s.timeMs) : 0;
  const indoorFxTimeMs = (s.reducedMotion ?? isPixelcoreReducedMotion()) ? 0 : safeTimeMs;
  const targetSceneId: HdSceneId =
    s.room === 'living' ? getLivingThemeSceneId(s.decor.wallFloor) : ((`indoor_${s.room}`) as HdSceneId);

  // Fast-path cached composite for customized living-room mix-and-match plates (1 blit instead of 7!)
  let hdIndoorDrawn = false;
  if (s.room === 'living' && typeof document !== 'undefined') {
    const hasCustomSlots = LIVING_MIX_SLOT_RECTS.some(([slot]) => s.decor[slot] !== s.decor.wallFloor);
    if (hasCustomSlots) {
      const mixKey = `${targetSceneId}|${s.skyMode}|${LIVING_MIX_SLOT_RECTS.map(([slot]) => s.decor[slot]).join(',')}`;
      const cachedMix = livingMixPlateCache.get(mixKey);
      if (cachedMix) {
        livingMixPlateCache.delete(mixKey);
        livingMixPlateCache.set(mixKey, cachedMix);
        ctx.drawImage(cachedMix, 0, 0, WORLD_W, WORLD_H);
        hdIndoorDrawn = true;
      } else {
        const baseImg = getLoadedHdSceneImage(targetSceneId);
        let allSlotsReady = Boolean(baseImg);
        if (allSlotsReady) {
          for (const [slot] of LIVING_MIX_SLOT_RECTS) {
            const slotTheme = s.decor[slot];
            if (slotTheme === s.decor.wallFloor) continue;
            const slotSceneId = getLivingThemeSceneId(slotTheme);
            if (!getLoadedHdSceneImage(slotSceneId)) {
              allSlotsReady = false;
            }
          }
        }
        if (allSlotsReady) {
          const off = document.createElement('canvas');
          off.width = WORLD_W * 2;
          off.height = WORLD_H * 2;
          const octx = off.getContext('2d');
          if (octx) {
            try {
              octx.setTransform(2, 0, 0, 2, 0, 0);
              octx.imageSmoothingEnabled = false;
              const drewBase =
                drawHdSceneBackdrop(octx, targetSceneId, WORLD_W, WORLD_H, s.skyMode, {
                  isIndoor: true,
                  deferTimeTint: true,
                }) ||
                (targetSceneId !== 'indoor_living' &&
                  drawHdSceneBackdrop(octx, 'indoor_living', WORLD_W, WORLD_H, s.skyMode, {
                    isIndoor: true,
                    deferTimeTint: true,
                  }));
              if (drewBase) {
                for (const [slot, rx, ry, rw, rh] of LIVING_MIX_SLOT_RECTS) {
                  const slotTheme = s.decor[slot];
                  if (slotTheme === s.decor.wallFloor) continue;
                  const slotImg = getLoadedHdSceneImage(getLivingThemeSceneId(slotTheme));
                  if (!slotImg) continue;
                  const sx = Math.round((rx / WORLD_W) * slotImg.naturalWidth);
                  const sy = Math.round((ry / WORLD_H) * slotImg.naturalHeight);
                  const sw = Math.round((rw / WORLD_W) * slotImg.naturalWidth);
                  const sh = Math.round((rh / WORLD_H) * slotImg.naturalHeight);
                  octx.drawImage(slotImg, sx, sy, sw, sh, rx, ry, rw, rh);
                }
                applyIndoorSkyGlaze(octx, WORLD_W, WORLD_H, s.skyMode);
                if (livingMixPlateCache.size >= MAX_LIVING_MIX_PLATES) {
                  const oldest = livingMixPlateCache.keys().next().value;
                  if (oldest !== undefined) {
                    const evicted = livingMixPlateCache.get(oldest);
                    livingMixPlateCache.delete(oldest);
                    if (evicted) {
                      evicted.width = 0;
                      evicted.height = 0;
                    }
                  }
                }
                livingMixPlateCache.set(mixKey, off);
                ctx.drawImage(off, 0, 0, WORLD_W, WORLD_H);
                hdIndoorDrawn = true;
              } else {
                off.width = 0;
                off.height = 0;
              }
            } catch {
              if (livingMixPlateCache.get(mixKey) === off) {
                livingMixPlateCache.delete(mixKey);
              }
              off.width = 0;
              off.height = 0;
              hdIndoorDrawn = false;
            }
          } else {
            off.width = 0;
            off.height = 0;
          }
        }
      }
    }
  }

  if (!hdIndoorDrawn) {
    const hasCustomLivingSlots =
      s.room === 'living' && LIVING_MIX_SLOT_RECTS.some(([slot]) => s.decor[slot] !== s.decor.wallFloor);
    const baseOpts = hasCustomLivingSlots ? { isIndoor: true, deferTimeTint: true } : { isIndoor: true };
    hdIndoorDrawn =
      drawHdSceneBackdrop(ctx, targetSceneId, WORLD_W, WORLD_H, s.skyMode, baseOpts) ||
      (s.room === 'living' &&
        targetSceneId !== 'indoor_living' &&
        drawHdSceneBackdrop(ctx, 'indoor_living', WORLD_W, WORLD_H, s.skyMode, baseOpts));

    if (hdIndoorDrawn && hasCustomLivingSlots) {
      // Fallback per-slot blit while individual mix-and-match plates are still warming up
      for (const [slot, rx, ry, rw, rh] of LIVING_MIX_SLOT_RECTS) {
        const slotTheme = s.decor[slot];
        if (slotTheme === s.decor.wallFloor) continue;
        const slotSceneId = getLivingThemeSceneId(slotTheme);
        const slotImg = getLoadedHdSceneImage(slotSceneId);
        if (slotImg) {
          const sx = Math.round((rx / WORLD_W) * slotImg.naturalWidth);
          const sy = Math.round((ry / WORLD_H) * slotImg.naturalHeight);
          const sw = Math.round((rw / WORLD_W) * slotImg.naturalWidth);
          const sh = Math.round((rh / WORLD_H) * slotImg.naturalHeight);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(slotImg, sx, sy, sw, sh, rx, ry, rw, rh);
        }
      }
      applyIndoorSkyGlaze(ctx, WORLD_W, WORLD_H, s.skyMode);
    }
  }

  if (hdIndoorDrawn) {
    if (s.room === 'living') {
      // Live dancing fireplace hearth flames + flickering mantel candles (or dim firebox when extinguished!)
      if (s.fireOn) {
        drawHdSceneLiveMotion(ctx, targetSceneId, indoorFxTimeMs, s.skyMode, {
          fireOn: true,
          livingTheme: s.decor.fireplace,
        });
      } else {
        rect(ctx, 368, 152, 42, 34, 'rgba(15, 10, 12, 0.72)');
        drawHdSceneLiveMotion(ctx, targetSceneId, indoorFxTimeMs, s.skyMode, {
          fireOn: false,
          livingTheme: s.decor.fireplace,
        });
      }

      // Show opened treasure chest overlay when unlocked (unless caller Y-sorts it with actors)
      if (s.chestUnlocked && !s.skipForegroundChest) {
        drawModularSpriteBottom(ctx, 'props', 'prop_chest_open', 465, 310, 52, 46);
      }

      // Draw sleeper on the pillow, then re-blit the EXACT equipped bed theme's HD quilt cleanly over the body!
      if (s.resting && s.onDrawSleeper) {
        s.onDrawSleeper(ctx);
        const bedImg =
          getLoadedHdSceneImage(getLivingThemeSceneId(s.decor.bed)) ??
          getLoadedHdSceneImage('indoor_living');
        if (bedImg) {
          const sx = Math.round((546 / WORLD_W) * bedImg.naturalWidth);
          const sy = Math.round((188 / WORLD_H) * bedImg.naturalHeight);
          const sw = Math.round((88 / WORLD_W) * bedImg.naturalWidth);
          const sh = Math.round((64 / WORLD_H) * bedImg.naturalHeight);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(bedImg, sx, sy, sw, sh, 546, 188, 88, 64);
          if (s.skyMode !== 'day') {
            ctx.save();
            try {
              ctx.beginPath();
              ctx.rect(546, 188, 88, 64);
              ctx.clip();
              applyIndoorSkyGlaze(ctx, WORLD_W, WORLD_H, s.skyMode);
            } finally {
              ctx.restore();
            }
          }
        }
      }

      // Render player's saved custom 16×16 pixel mural in ornate carved gallery frame at (548, 38)
      const mural = getCachedCustomMural();
      if (mural) {
        ctx.save();
        try {
          ctx.scale(0.5, 0.5);
          ctx.imageSmoothingEnabled = false;
          const fx = 1096;
          const fy = 76;
          const frameW = 84;
          const frameH = 84;
          const nailX = fx + 42;
          const nailY = fy - 12;

          // Braided V-shaped hanging wire
          for (let step = 0; step < 12; step++) {
            const col = step % 2 === 0 ? '#78350f' : '#b45309';
            rect(ctx, nailX - step * 2 - 2, nailY + step, 2, 2, col);
            rect(ctx, nailX + step * 2 + 1, nailY + step, 2, 2, col);
          }
          // Brass hanging nail with highlight
          rect(ctx, nailX - 3, nailY - 3, 6, 6, '#3b1e0a');
          rect(ctx, nailX - 2, nailY - 2, 4, 4, '#eab308');
          px(ctx, nailX - 1, nailY - 1, '#fef9c3');

          // Crisp wall drop shadow
          ctx.save();
          try {
            ctx.globalAlpha = 0.28;
            rect(ctx, fx + 4, fy + 4, frameW, frameH, '#1c0f07');
          } finally {
            ctx.restore();
          }

          // Sculpted golden-oak gallery molding
          bevelRect(ctx, fx, fy, frameW, frameH, '#a6652c', '#2b1608');
          rect(ctx, fx + 3, fy + 3, frameW - 6, frameH - 6, '#c88743');
          rect(ctx, fx + 5, fy + 5, frameW - 10, frameH - 10, '#6e3d16');
          // Inner gold-leaf fillet
          rect(ctx, fx + 6, fy + 6, frameW - 12, frameH - 12, '#eab308');
          rect(ctx, fx + 6, fy + 6, frameW - 12, 1, '#fef08a');
          rect(ctx, fx + 6, fy + 6, 1, frameH - 12, '#fef08a');
          rect(ctx, fx + 8, fy + 8, frameW - 16, frameH - 16, '#713f12');

          // Carved corner gilded rosettes
          const rosettes = [
            [fx + 2, fy + 2],
            [fx + frameW - 7, fy + 2],
            [fx + 2, fy + frameH - 7],
            [fx + frameW - 7, fy + frameH - 7],
          ];
          for (const [rx0, ry0] of rosettes) {
            rect(ctx, rx0, ry0, 5, 5, '#713f12');
            rect(ctx, rx0 + 1, ry0 + 1, 3, 3, '#facc15');
            px(ctx, rx0 + 1, ry0 + 1, '#fef9c3');
          }

          // Warm museum linen mat (66×66)
          rect(ctx, fx + 9, fy + 9, frameW - 18, frameH - 18, '#faf3e3');
          rect(ctx, fx + 9, fy + 9, frameW - 18, 1, '#d6c5a3');
          rect(ctx, fx + 9, fy + 9, 1, frameH - 18, '#d6c5a3');

          // Crisp 16×16 pixel mural artwork (4×4 native px per cell when MURAL_SIZE=16)
          const safeSize = Math.max(1, MURAL_SIZE);
          const cellPx = Math.max(1, Math.floor(64 / safeSize));
          const artSpan = cellPx * safeSize;
          const ax = fx + Math.floor((frameW - artSpan) / 2);
          const ay = fy + Math.floor((frameH - artSpan) / 2);
          rect(ctx, ax, ay, artSpan, artSpan, '#fffaf0');
          for (let idx = 0; idx < mural.length; idx++) {
            const col = mural[idx];
            if (!col) continue;
            const colX = ax + (idx % safeSize) * cellPx;
            const colY = ay + Math.floor(idx / safeSize) * cellPx;
            ctx.fillStyle = col;
            ctx.fillRect(colX, colY, cellPx, cellPx);
          }
        } finally {
          ctx.restore();
        }
      }

      // Theme-aware carved plaque signage in native 1280×720 HD space (NO shadowBlur, NO strokeRect)
      {
        const wallTheme = s.decor.wallFloor;
        const loftSignPalette: Record<
          RoomDecorConfig['wallFloor'],
          { fill: string; bevel: string; bevelDx: number; bevelDy: number }
        > = {
          stardew: { fill: '#4a250d', bevel: '#fde7bd', bevelDx: 1, bevelDy: 1 },
          candy: { fill: '#7c2d3e', bevel: '#fff7ed', bevelDx: 1, bevelDy: 1 },
          space: { fill: '#1e293b', bevel: '#e2e8f0', bevelDx: 1, bevelDy: 1 },
          magic: { fill: '#f5d07a', bevel: '#231018', bevelDx: -1, bevelDy: -1 },
          sakura: { fill: '#5c2618', bevel: '#fde7c5', bevelDx: 1, bevelDy: 1 },
          cyber: { fill: '#67e8f9', bevel: '#0f172a', bevelDx: -1, bevelDy: -1 },
        };
        const doorSignPalette: Partial<
          Record<
            RoomDecorConfig['wallFloor'],
            { fill: string; bevel: string; bevelDx: number; bevelDy: number }
          >
        > = {
          stardew: { fill: '#4a250d', bevel: '#fff3d6', bevelDx: 1, bevelDy: 1 },
          sakura: { fill: '#5c2618', bevel: '#fff5e1', bevelDx: 1, bevelDy: 1 },
          magic: { fill: '#3b1c2a', bevel: '#f5e2c4', bevelDx: 1, bevelDy: 1 },
        };

        ctx.save();
        try {
          ctx.scale(0.5, 0.5);
          ctx.imageSmoothingEnabled = false;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          const loftPal = loftSignPalette[wallTheme] ?? loftSignPalette.stardew;
          ctx.font = 'bold 17px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
          ctx.fillStyle = loftPal.bevel;
          ctx.fillText('二楼阁楼', 952 + loftPal.bevelDx, 208 + loftPal.bevelDy);
          ctx.fillStyle = loftPal.fill;
          ctx.fillText('二楼阁楼', 952, 208);

          const doorPal = doorSignPalette[wallTheme];
          if (doorPal) {
            ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
            ctx.fillStyle = doorPal.bevel;
            ctx.fillText('出门', 104 + doorPal.bevelDx, 167 + doorPal.bevelDy);
            ctx.fillStyle = doorPal.fill;
            ctx.fillText('出门', 104, 167);
          }
        } finally {
          ctx.restore();
        }
      }

      // Subtle evening veil when the room lamp is switched off
      if (!s.lampOn) {
        rect(ctx, 0, 0, WORLD_W, WORLD_H, 'rgba(12, 16, 36, 0.24)');
      }
    }
    return;
  }

  const winSky = INDOOR_WINDOW_SKY[s.skyMode];

  // ========== ROOM 3: SUNLIT BOTANICAL CONSERVATORY (Full Native 1280×720) ==========
  if (s.room === 'sunroom') {
    drawHiResSunroomScene(ctx, winSky, s.skyMode, s.flowerBloom, indoorFxTimeMs);
    return;
  }

  // Shared themed wall & floor for Living Room & Loft
  drawThemedWallAndFloor(ctx, s.decor.wallFloor, indoorFxTimeMs);
  drawThemedRug(ctx, s.decor.rug, indoorFxTimeMs);

  // ========== ROOM 1: LIVING ROOM (Hi-Res Themed Furniture + Native 1280×720 Props) ==========
  if (s.room === 'living') {
    drawHiResLivingWallProps(ctx, indoorFxTimeMs);
    drawThemedBookshelf(ctx, s.decor.bookshelf, indoorFxTimeMs);
    drawThemedDesk(ctx, s.decor.desk, indoorFxTimeMs);
    drawThemedWindow(ctx, s.decor.curtains, s.skyMode, indoorFxTimeMs);
    drawThemedFireplace(ctx, s.decor.fireplace, s.fireOn, indoorFxTimeMs);
    drawThemedLamp(ctx, s.decor.lamp, s.lampOn, s.resting, indoorFxTimeMs);
    drawThemedBed(ctx, s.decor.bed, indoorFxTimeMs, s.onDrawSleeper);
    drawHiResLivingForegroundProps(ctx, {
      musicOn: s.musicOn,
      chestUnlocked: s.chestUnlocked,
      timeMs: indoorFxTimeMs,
      customMural: getCachedCustomMural(),
      muralSize: MURAL_SIZE,
    });
    return;
  }

  // ========== ROOM 2: SECOND-FLOOR LOFT (Native 1280×720 Arcade, CRT, Telescope, Trophies & 404 Door) ==========
  if (s.room === 'loft') {
    drawHiResLoftScene(ctx, winSky, indoorFxTimeMs);
  }
}
