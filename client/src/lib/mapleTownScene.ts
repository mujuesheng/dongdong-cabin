/**
 * 《赤枫古镇》 (Maple Lantern Town)
 * Native 1280×720 Koi-Density Hand-Crafted Pixel Art Eastern Autumn Lantern Town Renderer,
 * Collision Map, Hotspots, Sky Lanterns, Koi Reflection Stream & 3 Offscreen-Cached
 * 72×96 Koi-Density Exclusive Autumn NPCs.
 *
 * Logical resolution: 640×360 (rendered at 2× native 1280×720 crisp HiDPI pixel art).
 * Strictly ZERO `ctx.shadowBlur`, ZERO `strokeRect`, pure integer pixel geometry & layered alpha halos.
 */

import type { SkyMode } from '../components/PixelCabinExterior';
import { drawHdSceneBackdrop } from './hdSceneBackdrop';
import {
  drawHdSceneLiveMotion,
  drawRisingSteamPlumes,
  drawSwayingIndependentTree,
  resolveCanonicalTrainVisuals,
} from './hdSceneLiveMotion';
import { drawModularSpriteBottom } from './modularHdSprites';
import {
  disposeSteppedWaterCache,
  drawSteppedPixelWaterSurface,
} from './steppedPixelWater';
import { loadGameSettings } from './gameSettings';
import type { ZoneCollisionMap } from './collision';
import { hash2d, hexToRgb, px, rect, shadeHex } from './pixelRenderer';
import { drawNb3Sprite } from './nb3SpriteEngine';
import {
  disposeFoliageCache,
  drawCachedFoliageCanopy,
  drawDistantNotchedTreeCrown,
  drawGnarledBranch,
} from './pixelFoliageEngine';
import {
  applyPixelcoreSceneLighting,
  disposePixelcoreLightingResources,
  isPixelcoreReducedMotion,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';

function applyMapleLighting(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  preset: PixelcoreLightingPreset,
  reducedMotion: boolean
): void {
  if (!reducedMotion) {
    applyPixelcoreSceneLighting(ctx, MAPLE_W, MAPLE_H, timeSec, preset);
    return;
  }
  const calmPreset: PixelcoreLightingPreset = preset.pools
    ? {
        ...preset,
        pools: preset.pools.map((pool) => (pool.flicker ? { ...pool, flicker: 0 } : pool)),
      }
    : preset;
  applyPixelcoreSceneLighting(ctx, MAPLE_W, MAPLE_H, 0, calmPreset);
}
import { drawGraniteBoulder } from './newOutdoorScenes';
import { EDITION } from './editionConfig';

export const MAPLE_W = 640;
export const MAPLE_H = 360;

const HIRES_W = 1280;
const HIRES_H = 720;

// ============================================================================
// 1. Hotspots, Exclusive NPC Lore & Cozy Eastern Autumn Data (Zero Spoilers)
// ============================================================================

export type MapleHotspotId =
  | 'mapleStation'
  | 'taiyakiStall'
  | 'mapleBench'
  | 'umbrellaStall'
  | 'emaRack'
  | 'lanternParadeGate';

export interface MapleHotspotDef {
  readonly id: MapleHotspotId;
  readonly emoji: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly subLabel: string;
  readonly accent: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly walkX: number;
  readonly walkY: number;
  readonly tagX: number;
  readonly tagY: number;
}

export const MAPLE_HOTSPOTS: readonly MapleHotspotDef[] = [
  {
    id: 'mapleStation',
    emoji: '►',
    label: '赤枫古巷车站',
    shortLabel: '古巷车站',
    subLabel: EDITION.isPureGame ? '乘秋枫列车回福瑞镇' : '乘秋枫列车回东东镇',
    accent: '#fb923c',
    x: 8,
    y: 156,
    w: 110,
    h: 102,
    walkX: 72,
    walkY: 276,
    tagX: 62,
    tagY: 144,
  },
  {
    id: 'taiyakiStall',
    emoji: '◆',
    label: '团子丸鲷鱼烧抹茶摊 · 团子丸',
    shortLabel: '鲷鱼烧摊',
    subLabel: '品热抹茶鲷鱼烧 +10 蜜罐币',
    accent: '#f43f5e',
    x: 128,
    y: 168,
    w: 104,
    h: 108,
    walkX: 210,
    walkY: 286,
    tagX: 180,
    tagY: 156,
  },
  {
    id: 'mapleBench',
    emoji: '◎',
    label: '红叶茶亭木长椅',
    shortLabel: '红叶长椅',
    subLabel: '桥畔赏枫听溪 · 轻摇红枫',
    accent: '#fbbf24',
    x: 200,
    y: 298,
    w: 46,
    h: 30,
    walkX: 222,
    walkY: 330,
    tagX: 222,
    tagY: 286,
  },
  {
    id: 'umbrellaStall',
    emoji: '◇',
    label: '油纸伞小摊 · 油纸君',
    shortLabel: '油纸伞摊',
    subLabel: '彩绘红枫油纸伞工坊',
    accent: '#fb7185',
    x: 364,
    y: 190,
    w: 72,
    h: 76,
    walkX: 400,
    walkY: 280,
    tagX: 398,
    tagY: 178,
  },
  {
    id: 'emaRack',
    emoji: '✦',
    label: '古社绘马祈愿架',
    shortLabel: '绘马祈愿',
    subLabel: '挂上心愿绘马祈福',
    accent: '#fde047',
    x: 444,
    y: 172,
    w: 62,
    h: 88,
    walkX: 476,
    walkY: 278,
    tagX: 476,
    tagY: 160,
  },
  {
    id: 'lanternParadeGate',
    emoji: '★',
    label: '赤枫百鬼夜行鸟居门 · 绯樱',
    shortLabel: '百鬼鸟居',
    subLabel: '进入《赤枫百鬼夜行》',
    accent: '#ef4444',
    x: 514,
    y: 104,
    w: 114,
    h: 158,
    walkX: 568,
    walkY: 280,
    tagX: 572,
    tagY: 92,
  },
];

export const MAPLE_COLLISION: ZoneCollisionMap = {
  bounds: { x: 16, y: 258, w: 608, h: 90 },
  blocked: [
    // Stone Tōrō Garden Lantern #1 (station east edge)
    { x: 118, y: 258, w: 12, h: 12 },
    // Stone Tōrō Garden Lantern #2 (left promenade south)
    { x: 150, y: 302, w: 12, h: 11 },
    // Taiyaki wooden stool
    { x: 202, y: 266, w: 16, h: 11 },
    // Taiyaki side cedar tea table (sealed flush against stool & top wall)
    { x: 218, y: 256, w: 22, h: 10 },
    // Full-width Maple Chaya Viewing Bench (shifted 22px west to cx=222)
    { x: 200, y: 306, w: 44, h: 15 },
    // Sparkling Autumn Koi Stream & mossy river boulders (crossed via Vermilion Drum Bridge!)
    { x: 274, y: 250, w: 84, h: 110 },
    // Umbrella Artisan Stall & Raccoon Artisan「油纸君」
    { x: 366, y: 254, w: 64, h: 14 },
    // Stone Tōrō Garden Lantern #3 (right plaza south)
    { x: 432, y: 302, w: 12, h: 11 },
    // Shrine Maiden Fox「绯樱」plinth
    { x: 511, y: 256, w: 18, h: 14 },
    // Grand Torii left granite guardian plinth
    { x: 539, y: 256, w: 13, h: 10 },
    // Grand Torii right granite guardian plinth
    { x: 593, y: 256, w: 13, h: 10 },
  ],
  walkableOverrides: [
    // Arched Vermilion Wooden Drum Bridge over the Koi Stream (sole walkable override!)
    { x: 268, y: 271, w: 96, h: 20 },
  ],
};

export interface MapleTaiyakiTreat {
  readonly id: string;
  readonly emoji: string;
  readonly name: string;
  readonly desc: string;
  readonly quote: string;
}

export const MAPLE_TAIYAKI_MENU: readonly MapleTaiyakiTreat[] = [
  {
    id: 'azuki_taiyaki',
    emoji: '◆',
    name: '红豆栗蓉脆皮鲷鱼烧',
    desc: '铁模现烤的焦香脆皮包裹绵密丹波红豆与秋栗，从鱼尾吃到鱼头都满馅！',
    quote: '团子丸挥着铁铲笑道：“汪！刚出炉最酥脆，小心烫嘴哟～”',
  },
  {
    id: 'uji_matcha_bowl',
    emoji: '◈',
    name: '石臼现点手打热抹茶',
    desc: '茶筅打出翠绿细腻泡沫，淡淡海苔清香与甘甜回韵，最配红豆鲷鱼烧。',
    quote: '团子丸扶正白布头带：“秋风微凉，喝一口热抹茶，赏枫更有滋味！”',
  },
  {
    id: 'maple_dango',
    emoji: '✦',
    name: '枫糖炙烤三色花见团子',
    desc: '炭火微微烤出焦斑的软糯团子，淋上一勺琥珀色古镇枫糖浆。',
    quote: '团子丸晃着卷尾巴：“连对岸的油纸君画完伞都要跑来买两串呢！”',
  },
];

export const MAPLE_EMA_WISHES: readonly string[] = [
  '红丝带在秋风中轻扬：愿你所盼之事，如漫山红枫般热烈圆满。',
  '绘马清脆相碰：一盏暖金天灯正带着你的心愿，缓缓升入星夜。',
  '神乐金铃轻响：今秋将有温柔巧遇，在朱红拱桥与灯火间等你。',
  '古社檐下枫叶飘落：烦恼随清溪远去，好运与灵感日日相伴。',
  '朱红鸟居泛起暖芒：鼓起勇气迈出下一步，精彩故事就在眼前！',
];

export interface MapleUmbrellaArt {
  readonly id: string;
  readonly emoji: string;
  readonly name: string;
  readonly desc: string;
  readonly palette: string;
}

export const MAPLE_UMBRELLA_WORKS: readonly MapleUmbrellaArt[] = [
  {
    id: 'crimson_maple',
    emoji: '✦',
    name: '朱砂醉枫二十四骨伞',
    desc: '手刷桐油泛着柔亮琥珀光，伞面绘满随雨滴晕开的层叠红枫。',
    palette: '#dc2626',
  },
  {
    id: 'golden_ginkgo',
    emoji: '✧',
    name: '月影金杏竹骨油纸伞',
    desc: '明黄与绛紫交织的秋夜色调，伞骨轻盈，撑开如同一轮秋月。',
    palette: '#f59e0b',
  },
  {
    id: 'indigo_koi',
    emoji: '◆',
    name: '靛青锦鲤戏溪纸伞',
    desc: '以溪畔游动的橙金锦鲤为灵感，细笔勾勒水纹与金鳞。',
    palette: '#2563eb',
  },
];

export interface MapleNpcProfile {
  readonly id: 'fox_miko' | 'shiba_chef' | 'raccoon_artisan';
  readonly name: string;
  readonly title: string;
  readonly emoji: string;
  readonly accent: string;
  readonly intro: string;
  readonly quotes: readonly string[];
}

export const MAPLE_NPCS: Readonly<Record<MapleNpcProfile['id'], MapleNpcProfile>> = {
  fox_miko: {
    id: 'fox_miko',
    name: '绯樱',
    title: '赤狐巫女',
    emoji: '★',
    accent: '#ef4444',
    intro: '身着红白巫女装、手持金铃神乐杖的优雅赤狐，常年守护赤枫古社的朱红鸟居与绘马祈愿架。',
    quotes: [
      '秋风起，红灯亮。欢迎来到赤枫古镇，不妨先在绘马架挂上一块心愿木牌吧。',
      '每逢暮霞与秋夜，山谷里便会升起温暖的天灯，照亮锦鲤清溪与朱红拱桥。',
      '高处那座悬满红灯笼的古鸟居后，流传着「百鬼夜行」的奇异守则传说……若想一探究竟，请务必细心留神。',
    ],
  },
  shiba_chef: {
    id: 'shiba_chef',
    name: '团子丸',
    title: '柴犬鲷鱼烧师傅',
    emoji: '◆',
    accent: '#f97316',
    intro: '扎着雪白扭结头带、穿着朱红祭典法披的元气柴犬，一手翻转铁模鲷鱼烧的绝活名扬古镇！',
    quotes: [
      '汪哈哈！来一尾刚烤好的热红豆鲷鱼烧配手打抹茶吗？每天前两份还能领 10 枚蜜罐币补贴哟！',
      '听见铁板滋滋响了吗？红豆馅要小火慢熬三小时，配着漫天落叶吃最幸福啦！',
      '坐完长椅、摇完红枫树，肚子饿了随时回我这儿加餐！',
    ],
  },
  raccoon_artisan: {
    id: 'raccoon_artisan',
    name: '油纸君',
    title: '浣熊纸伞匠',
    emoji: '◈',
    accent: '#6366f1',
    intro: '系着靛蓝匠人围裙、眼周自带俏皮墨色面罩的巧手浣熊，最擅长在桥畔手绘朱红红枫油纸伞。',
    quotes: [
      '嘘——最后一笔朱砂红枫刚落纸！转动伞骨时，落叶仿佛在伞面上跳舞呢。',
      '朱红拱桥下的橙金锦鲤是我最爱的配色老师，你看它们在溪水里游得多自在！',
      '不管是晴昼还是灯火秋夜，撑一把手工油纸伞走过红枫古巷，心情都会亮起来。',
    ],
  },
};

export interface MapleBurstLeaf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  hiColor: string;
  phase: number;
  size: number;
}

// ============================================================================
// 2. Native 1280×720 Hi-Res Pixel Art Primitives (Zero shadowBlur, Zero strokeRect)
// ============================================================================

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function beginHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;
}

function endHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.restore();
}

function hline(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  color: string
): void {
  const ix1 = Math.round(Math.min(x1, x2));
  const ix2 = Math.round(Math.max(x1, x2));
  ctx.fillStyle = color;
  ctx.fillRect(ix1, Math.round(y), ix2 - ix1 + 1, 1);
}

function fillPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.round(rx);
  const iry = Math.round(ry);
  const ry2 = iry * iry + 0.3;
  for (let dy = -iry; dy <= iry; dy++) {
    const t = 1 - (dy * dy) / ry2;
    if (t <= 0) continue;
    const span = Math.round(irx * Math.sqrt(t));
    if (span > 0) {
      ctx.fillRect(icx - span, icy + dy, span * 2, 1);
    }
  }
}

function fillRoundedPixelRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const rr = Math.max(0, Math.min(Math.round(r), Math.floor(Math.min(rw, rh) / 2)));
  ctx.fillStyle = color;
  if (rr <= 0) {
    ctx.fillRect(rx, ry, rw, rh);
    return;
  }
  ctx.fillRect(rx + rr, ry, rw - rr * 2, rh);
  ctx.fillRect(rx, ry + rr, rw, rh - rr * 2);
  for (let dy = 0; dy < rr; dy++) {
    const dx = Math.ceil(rr - Math.sqrt(rr * rr - (rr - dy - 0.5) * (rr - dy - 0.5)));
    ctx.fillRect(rx + dx, ry + dy, rw - dx * 2, 1);
    ctx.fillRect(rx + dx, ry + rh - 1 - dy, rw - dx * 2, 1);
  }
}

function drawBevelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = '#23140e',
  border = 2
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const hi = shadeHex(base, 0.22);
  const sh = shadeHex(base, -0.24);
  ctx.fillStyle = outline;
  ctx.fillRect(rx, ry, rw, rh);
  if (rw > border * 2 && rh > border * 2) {
    ctx.fillStyle = base;
    ctx.fillRect(rx + border, ry + border, rw - border * 2, rh - border * 2);
    ctx.fillStyle = hi;
    ctx.fillRect(rx + border, ry + border, rw - border * 2, 2);
    ctx.fillRect(rx + border, ry + border, 2, rh - border * 2 - 2);
    ctx.fillStyle = sh;
    ctx.fillRect(rx + border, ry + rh - border - 2, rw - border * 2, 2);
    ctx.fillRect(rx + rw - border - 2, ry + border + 2, 2, rh - border * 2 - 2);
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 2
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  const half = Math.floor(thickness / 2);
  ctx.fillStyle = color;
  for (let steps = 0; steps < 2000; steps++) {
    ctx.fillRect(ix0 - half, iy0 - half, thickness, thickness);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function drawPixelGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  maxAlpha = 0.28,
  rings = 4
): void {
  ctx.save();
  try {
  for (let i = rings; i >= 1; i--) {
    const frac = i / rings;
    ctx.globalAlpha = maxAlpha * (1 - frac * 0.68) * (2.0 / rings);
    fillPixelEllipse(ctx, cx, cy, Math.round(radius * frac), Math.round(radius * frac), color);
  }
  } finally {
    ctx.restore();
  }
}

function drawDitherBandHiRes(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  height: number,
  colorA: string,
  colorB: string
): void {
  for (let y = 0; y < height; y += 2) {
    const ratio = y / Math.max(1, height - 2);
    const row = BAYER4[(y >> 1) & 3]!;
    for (let x = 0; x < HIRES_W; x += 4) {
      const thresh = row[(x >> 2) & 3]! / 16;
      ctx.fillStyle = ratio > thresh ? colorB : colorA;
      ctx.fillRect(x, yStart + y, 4, 2);
    }
  }
}

function drawWoodPlanks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline: string,
  vertical: boolean,
  plankSize: number,
  seed: number
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const seamCol = shadeHex(base, -0.36);
  const hiCol = shadeHex(base, 0.16);
  const grainCol = shadeHex(base, -0.14);

  rect(ctx, rx, ry, rw, rh, outline);
  if (vertical) {
    for (let px0 = rx + 2; px0 < rx + rw - 2; px0 += plankSize) {
      const pw = Math.min(plankSize, rx + rw - 2 - px0);
      if (pw <= 1) break;
      const idx = Math.floor((px0 - rx) / plankSize);
      const toneShift = (hash2d(idx, seed) - 0.5) * 0.16;
      const pCol = shadeHex(base, toneShift);
      rect(ctx, px0, ry + 2, pw, rh - 4, pCol);
      rect(ctx, px0, ry + 2, 1, rh - 4, shadeHex(pCol, 0.14));
      if (pw > 3) {
        rect(ctx, px0 + pw - 1, ry + 2, 1, rh - 4, seamCol);
      }
      for (let g = 0; g < 3; g++) {
        const gy = ry + 6 + Math.floor(hash2d(idx * 7 + g, seed + 11) * Math.max(4, rh - 18));
        const gl = 6 + Math.floor(hash2d(idx * 3 + g, seed + 23) * 14);
        const gx = px0 + 2 + Math.floor(hash2d(idx + g, seed + 37) * Math.max(1, pw - 4));
        rect(ctx, gx, gy, 1, Math.min(gl, ry + rh - 4 - gy), grainCol);
      }
      px(ctx, px0 + Math.floor(pw / 2), ry + 6, seamCol);
      px(ctx, px0 + Math.floor(pw / 2), ry + rh - 7, seamCol);
    }
  } else {
    for (let py0 = ry + 2; py0 < ry + rh - 2; py0 += plankSize) {
      const ph = Math.min(plankSize, ry + rh - 2 - py0);
      if (ph <= 1) break;
      const idx = Math.floor((py0 - ry) / plankSize);
      const toneShift = (hash2d(seed, idx) - 0.5) * 0.16;
      const pCol = shadeHex(base, toneShift);
      rect(ctx, rx + 2, py0, rw - 4, ph, pCol);
      rect(ctx, rx + 2, py0, rw - 4, 2, hiCol);
      if (ph > 3) {
        rect(ctx, rx + 2, py0 + ph - 2, rw - 4, 2, seamCol);
      }
      for (let g = 0; g < 4; g++) {
        const gx = rx + 8 + Math.floor(hash2d(g * 13 + idx, seed + 17) * Math.max(6, rw - 28));
        const gl = 10 + Math.floor(hash2d(g * 5 + idx, seed + 41) * 20);
        const gy = py0 + 2 + Math.floor(hash2d(g + idx, seed + 53) * Math.max(1, ph - 4));
        rect(ctx, gx, gy, Math.min(gl, rx + rw - 4 - gx), 1, grainCol);
      }
    }
  }
}

function drawFieldstoneWall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  mortar: string,
  stoneW: number,
  stoneH: number,
  seed: number,
  addMoss = true
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  rect(ctx, rx, ry, rw, rh, mortar);

  let row = 0;
  for (let sy = ry + 2; sy < ry + rh - 2; sy += stoneH) {
    const sh = Math.min(stoneH - 2, ry + rh - 2 - sy);
    if (sh <= 1) break;
    const offset = row % 2 === 0 ? 0 : Math.floor(stoneW * 0.5);
    let sx = rx + 2 - offset;
    let col = 0;
    while (sx < rx + rw - 2) {
      const jitterW = Math.round((hash2d(col + seed, row * 3) - 0.5) * 6);
      const cw = Math.max(8, stoneW + jitterW);
      const drawX = Math.max(rx + 2, sx);
      const drawRight = Math.min(rx + rw - 2, sx + cw - 2);
      const drawW = drawRight - drawX;
      if (drawW > 3) {
        const n = hash2d(col * 11 + seed, row * 17 + 3);
        const sCol = shadeHex(base, (n - 0.5) * 0.24);
        const hi = shadeHex(sCol, 0.22);
        const shCol = shadeHex(sCol, -0.25);
        rect(ctx, drawX, sy, drawW, sh, sCol);
        rect(ctx, drawX + 1, sy, Math.max(1, drawW - 2), 2, hi);
        rect(ctx, drawX, sy + 1, 1, Math.max(1, sh - 2), hi);
        rect(ctx, drawX + 1, sy + sh - 2, Math.max(1, drawW - 2), 2, shCol);
        rect(ctx, drawX + drawW - 1, sy + 1, 1, Math.max(1, sh - 2), shCol);
        if (addMoss && n > 0.74) {
          rect(ctx, drawX + 1, sy + sh - 1, Math.min(7, drawW - 2), 2, '#4d7c3f');
          px(ctx, drawX + 2, sy + sh - 2, '#65a34e');
        }
      }
      sx += cw;
      col++;
    }
    row++;
  }
}

/**
 * Hand-crafted Eastern curved clay Kawara tiled roof with individual curved tiles,
 * upturned eaves, dark eaves shadow lip, golden ridge beam & ornamental end caps.
 */
function drawKawaraRoof(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  bottomY: number,
  topHalfW: number,
  botHalfW: number,
  tileColA: string,
  tileColB: string,
  outline: string,
  ridgeCol: string,
  seed: number,
  eaveFlare = 10
): void {
  const totalH = Math.max(8, Math.round(bottomY - topY));
  const rowH = 8;
  const rows = Math.max(2, Math.ceil(totalH / rowH));

  // Sweeping outer dark silhouette first
  for (let dy = 0; dy <= totalH + 2; dy++) {
    const u = dy / Math.max(1, totalH);
    const curve = u * u * eaveFlare;
    const hw = Math.round(topHalfW + (botHalfW - topHalfW) * u + curve);
    rect(ctx, Math.round(cx - hw - 3), Math.round(topY + dy - 1), hw * 2 + 6, 2, outline);
  }

  // Individual overlapped cylindrical clay kawara tiles row by row (top to bottom)
  for (let r = 0; r < rows; r++) {
    const ry = Math.round(topY + r * rowH);
    const rh = Math.min(rowH, Math.round(bottomY - ry));
    if (rh <= 1) break;
    const u = (ry - topY + rh * 0.5) / Math.max(1, totalH);
    const curve = u * u * eaveFlare;
    const hw = Math.round(topHalfW + (botHalfW - topHalfW) * u + curve);
    const xLeft = Math.round(cx - hw);
    const xRight = Math.round(cx + hw);
    const tileW = 11;
    const isBottomRow = r === rows - 1;

    for (let tx = xLeft; tx < xRight; tx += tileW) {
      const tw = Math.min(tileW - 1, xRight - tx);
      if (tw <= 2) continue;
      const hVal = hash2d(tx + seed, r * 13 + 7);
      const base = (r + Math.floor((tx - xLeft) / tileW)) % 2 === 0 ? tileColA : tileColB;
      const tCol = shadeHex(base, (hVal - 0.5) * 0.14);
      const hi = shadeHex(tCol, 0.24);
      const sh = shadeHex(tCol, -0.3);

      // Curved barrel-tile body
      rect(ctx, tx, ry, tw, rh, tCol);
      // Left sunlit cylindrical highlight ridge
      rect(ctx, tx + 1, ry, Math.max(2, Math.floor(tw * 0.36)), rh - 1, hi);
      // Right vertical tile channel seam
      rect(ctx, tx + tw - 1, ry, 1, rh, sh);
      // Crisp lower overlap shadow
      rect(ctx, tx, ry + rh - 2, tw, 2, sh);
      if (isBottomRow && tw >= 5) {
        // Ornate circular round eaves-end tile (nokimarugawara)
        fillPixelEllipse(ctx, tx + Math.floor(tw / 2), ry + rh, 3, 2, outline);
        fillPixelEllipse(ctx, tx + Math.floor(tw / 2), ry + rh - 1, 2, 2, shadeHex(tCol, 0.18));
        px(ctx, tx + Math.floor(tw / 2), ry + rh - 1, ridgeCol);
      }
    }
  }

  // Upturned wing tips at both eaves corners
  for (const side of [-1, 1]) {
    const ex = Math.round(cx + side * (botHalfW + eaveFlare));
    const ey = Math.round(bottomY - 3);
    rect(ctx, ex + (side < 0 ? -7 : 0), ey - 4, 7, 5, outline);
    rect(ctx, ex + (side < 0 ? -6 : 1), ey - 3, 5, 3, shadeHex(tileColA, 0.2));
    px(ctx, ex + (side < 0 ? -6 : 5), ey - 4, ridgeCol);
  }

  // Heavy top ridge beam (mune) with ornamental end finials (onigawara)
  const rx = Math.round(cx - topHalfW - 4);
  const rw = Math.round(topHalfW * 2 + 8);
  drawBevelPanel(ctx, rx, Math.round(topY - 5), rw, 8, shadeHex(tileColA, -0.15), outline, 2);
  rect(ctx, rx + 3, Math.round(topY - 4), rw - 6, 2, ridgeCol);
  // Left & right ornamental ridge end caps
  drawBevelPanel(ctx, rx - 4, Math.round(topY - 9), 8, 12, shadeHex(tileColA, 0.05), outline, 2);
  rect(ctx, rx - 2, Math.round(topY - 7), 4, 3, ridgeCol);
  drawBevelPanel(ctx, rx + rw - 4, Math.round(topY - 9), 8, 12, shadeHex(tileColA, 0.05), outline, 2);
  rect(ctx, rx + rw - 2, Math.round(topY - 7), 4, 3, ridgeCol);
}

/** Crisp 5-lobe pixel maple leaf in hi-res 1280×720 space */
function drawHiResMapleLeaf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  hiColor: string,
  size = 1,
  tilt = 0
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const s = Math.max(1, Math.round(size));
  const dx = tilt > 0.25 ? 1 : tilt < -0.25 ? -1 : 0;
  // Crisp star-lobed maple silhouette
  rect(ctx, x - 2 * s, y, 5 * s, s, color);
  rect(ctx, x - s + dx, y - 2 * s, 3 * s, 4 * s, color);
  rect(ctx, x + dx, y - 3 * s, s, 5 * s, color);
  rect(ctx, x - s, y - s, 2 * s, s, hiColor);
  px(ctx, x + dx, y - 2 * s, hiColor);
  px(ctx, x - dx, y + 2 * s, '#451a03'); // tiny dark stem
}

/** Rich multi-toned painterly pixel-art 5-lobe maple foliage cluster (cached offscreen, ZERO ovals!) */
function drawMapleFoliageCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  cDeep: string,
  cShadow: string,
  cMid: string,
  cLight: string,
  cSpec: string,
  seed: number,
  outline = '#2a0808'
): void {
  drawCachedFoliageCanopy(ctx, {
    cx,
    cy,
    rx,
    ry,
    style: 'maple',
    palette: {
      deep: cDeep,
      shadow: cShadow,
      mid: cMid,
      light: cLight,
      spec: cSpec,
      outline,
    },
    seed,
    showBranches: rx >= 24,
    skyPeepholes: rx >= 26,
    edgeLeaves: true,
  });
}

/** Traditional glowing crimson Chōchin paper lantern in hi-res 1280×720 space */
function drawHiResChochinLantern(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  w: number,
  h: number,
  bodyCol: string,
  coreCol: string,
  skyMode: SkyMode,
  haloRgbHex = '#fb923c',
  withTassel = true
): void {
  const x = Math.round(cx);
  const y = Math.round(topY);
  const hw = Math.round(w / 2);
  const glowR = skyMode === 'night' ? w * 3.4 : skyMode === 'sunset' ? w * 2.5 : w * 1.6;
  const glowA = skyMode === 'night' ? 0.36 : skyMode === 'sunset' ? 0.24 : 0.12;
  drawPixelGlow(ctx, x, y + h * 0.5, glowR, haloRgbHex, glowA, 3);

  // Top & bottom dark lacquer caps
  rect(ctx, x - Math.max(3, hw - 2), y, Math.max(6, w - 4), 3, '#1e1010');
  rect(ctx, x - Math.max(3, hw - 2), y + h - 3, Math.max(6, w - 4), 3, '#1e1010');
  // Oval ribbed paper lantern body
  fillRoundedPixelRect(ctx, x - hw - 1, y + 2, w + 2, h - 4, 3, '#260a0c');
  fillRoundedPixelRect(ctx, x - hw, y + 3, w, h - 6, 2, bodyCol);
  // Warm candlelit core
  fillRoundedPixelRect(
    ctx,
    x - Math.max(2, hw - 2),
    y + 5,
    Math.max(4, w - 4),
    Math.max(4, h - 10),
    2,
    coreCol
  );
  // Bright center highlight
  rect(ctx, x - 1, y + Math.floor(h * 0.38), 3, Math.max(2, Math.floor(h * 0.25)), '#fffbeb');
  // Horizontal bamboo rib lines across lantern
  const ribCol = shadeHex(bodyCol, -0.35);
  for (let ry = y + 6; ry < y + h - 5; ry += 4) {
    hline(ctx, x - hw + 1, x + hw - 1, ry, ribCol);
  }
  // Golden silk tassel below
  if (withTassel) {
    rect(ctx, x - 1, y + h, 2, 4, '#f59e0b');
    px(ctx, x, y + h + 4, '#fde047');
  }
}

/** Carved mossy granite stone garden lantern (Tōrō) in native 1280×720 space */
function drawHiResStoneToro(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  scale: number,
  t: number,
  skyMode: SkyMode,
  seed: number,
  cursed = false
): void {
  const x = Math.round(cx);
  const y = Math.round(groundY);
  const s = scale;
  const flicker = cursed
    ? 0.62 + 0.38 * Math.sin(t * 9.2 + seed) * Math.cos(t * 3.7 + seed)
    : 0.88 + 0.12 * Math.sin(t * 4.4 + seed);
  const stBase = cursed ? '#3f3b47' : skyMode === 'night' ? '#57535e' : '#857f7a';
  const stHi = shadeHex(stBase, 0.26);
  const stSh = shadeHex(stBase, -0.28);
  const out = '#1c1718';

  // Soft ground contact shadow & lantern light pool on flagstones
  ctx.save();
  try {
  ctx.globalAlpha = 0.3;
  fillPixelEllipse(ctx, x + 2, y + 2, Math.round(16 * s), Math.round(4 * s), '#140c10');
  } finally {
    ctx.restore();
  }

  if (skyMode !== 'day' || cursed) {
    ctx.save();
    try {
    ctx.globalAlpha = (cursed ? 0.22 : skyMode === 'night' ? 0.18 : 0.11) * flicker;
    fillPixelEllipse(ctx, x, y + 3, Math.round(32 * s), Math.round(9 * s), cursed ? '#ef4444' : '#fde047');
    } finally {
      ctx.restore();
    }
  }

  // Stepped carved granite base (kiso)
  drawBevelPanel(ctx, x - Math.round(11 * s), y - Math.round(7 * s), Math.round(22 * s), Math.round(8 * s), stBase, out, 2);
  // Moss tuft clinging to base
  rect(ctx, x - Math.round(9 * s), y - Math.round(2 * s), Math.round(6 * s), 2, cursed ? '#1e3a3a' : '#4d7c3f');
  rect(ctx, x + Math.round(4 * s), y - Math.round(7 * s), Math.round(5 * s), 2, cursed ? '#2d5a58' : '#65a34e');

  // Sculpted cylindrical stone pillar (sao)
  const postW = Math.round(10 * s);
  const postH = Math.round(22 * s);
  drawBevelPanel(ctx, x - Math.floor(postW / 2), y - Math.round(7 * s) - postH, postW, postH + 1, stBase, out, 2);
  rect(ctx, x - Math.floor(postW / 2) + 2, y - Math.round(5 * s) - postH, 2, postH - 3, stHi);

  // Flared middle lotus platform (chūdai)
  const midY = y - Math.round(7 * s) - postH;
  drawBevelPanel(ctx, x - Math.round(11 * s), midY - Math.round(6 * s), Math.round(22 * s), Math.round(7 * s), stBase, out, 2);

  // Firebox chamber (hibukuro) with glowing lattice!
  const boxY = midY - Math.round(6 * s) - Math.round(14 * s);
  const boxH = Math.round(14 * s);
  const boxW = Math.round(16 * s);
  rect(ctx, x - Math.floor(boxW / 2) - 2, boxY, boxW + 4, boxH, out);
  rect(ctx, x - Math.floor(boxW / 2), boxY + 2, boxW, boxH - 4, cursed ? '#991b1b' : '#f59e0b');
  rect(
    ctx,
    x - Math.floor(boxW / 2) + 2,
    boxY + 3,
    boxW - 4,
    boxH - 6,
    cursed ? (flicker > 0.78 ? '#f87171' : '#dc2626') : flicker > 0.92 ? '#fffbeb' : '#fef08a'
  );
  // Carved stone side mullions & center lattice bar
  rect(ctx, x - Math.floor(boxW / 2), boxY, 3, boxH, stBase);
  rect(ctx, x + Math.floor(boxW / 2) - 3, boxY, 3, boxH, stSh);
  rect(ctx, x - 1, boxY + 2, 2, boxH - 4, stSh);

  // Sweeping upturned stone pagoda roof cap (kasa) & lotus bud finial (hōju)
  const capY = boxY - Math.round(8 * s);
  for (let dy = 0; dy < Math.round(9 * s); dy++) {
    const frac = dy / Math.max(1, Math.round(8 * s));
    const hw = Math.round((5 + frac * 11) * s);
    rect(ctx, x - hw - 2, capY + dy, hw * 2 + 4, 1, out);
    rect(ctx, x - hw, capY + dy, hw * 2, 1, dy < 3 ? stHi : dy > Math.round(6 * s) ? stSh : stBase);
  }
  // Moss & fallen crimson maple leaf perched on lantern roof
  rect(ctx, x - Math.round(10 * s), capY + Math.round(5 * s), Math.round(5 * s), 2, cursed ? '#1e3a3a' : '#65a34e');
  if (seed % 2 === 0 && !cursed) {
    drawHiResMapleLeaf(ctx, x + Math.round(7 * s), capY + Math.round(5 * s), '#ef4444', '#fca5a5', 1);
  }
  // Hōju finial jewel
  rect(ctx, x - 3, capY - 5, 6, 5, out);
  rect(ctx, x - 2, capY - 4, 4, 3, stHi);
  px(ctx, x, capY - 6, out);

  // Concentric pixel halo (sinister blood-red flicker when cursed vs warm amber when pure)
  drawPixelGlow(
    ctx,
    x,
    boxY + boxH * 0.5,
    (cursed ? 42 : skyMode === 'night' ? 46 : skyMode === 'sunset' ? 32 : 20) * s * Math.max(0.55, flicker),
    cursed ? '#ef4444' : '#fbbf24',
    (cursed ? 0.34 : skyMode === 'night' ? 0.36 : skyMode === 'sunset' ? 0.24 : 0.14) * Math.max(0.5, flicker),
    4
  );
}

// ============================================================================
// 3. Native 1280×720 Bayer-Dithered Autumn Sky, Sculpted Clouds & Sky Lanterns
// ============================================================================

function drawSculptedAutumnCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  skyMode: SkyMode
): void {
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  const s = scale;
  const puffs: readonly [number, number, number, number][] = [
    [0, 0, 56, 18],
    [-34, 7, 44, 15],
    [34, 7, 44, 15],
    [-14, -10, 40, 17],
    [16, -7, 36, 15],
    [-52, 11, 24, 10],
    [54, 11, 24, 10],
  ];

  const cSh = skyMode === 'day' ? '#c9a99c' : skyMode === 'sunset' ? '#9e3e52' : '#311a42';
  const cMid = skyMode === 'day' ? '#edd9cc' : skyMode === 'sunset' ? '#e37762' : '#4a2657';
  const cLit = skyMode === 'day' ? '#fff4eb' : skyMode === 'sunset' ? '#fdba74' : '#6e3969';
  const cHi = skyMode === 'day' ? '#ffffff' : skyMode === 'sunset' ? '#fef08a' : '#8f4d7a';

  ctx.save();
  try {
  ctx.globalAlpha = skyMode === 'night' ? 0.32 : skyMode === 'sunset' ? 0.72 : 0.88;
  for (const [ox, oy, pw, ph] of puffs) {
    fillRoundedPixelRect(ctx, x0 + (ox - pw / 2) * s, y0 + oy * s + 4, pw * s, ph * s, 5, cSh);
  }
  for (const [ox, oy, pw, ph] of puffs) {
    fillRoundedPixelRect(ctx, x0 + (ox - pw / 2) * s, y0 + oy * s + 2, pw * s, ph * s, 5, cMid);
  }
  for (const [ox, oy, pw, ph] of puffs) {
    fillRoundedPixelRect(ctx, x0 + (ox - pw / 2) * s, y0 + oy * s, pw * s, ph * s, 5, cLit);
    rect(
      ctx,
      x0 + (ox - pw / 2) * s + 5,
      y0 + oy * s + 1,
      Math.max(6, pw * s - 10),
      Math.max(3, Math.round(4 * s)),
      cHi
    );
  }
  } finally {
    ctx.restore();
  }
}

function drawAutumnSkyAndLanterns(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode): void {
  // 1. Native 1280×720 Bayer 4×4 Ordered Dithered Autumn Sky
  const pal =
    skyMode === 'day'
      ? { s1: '#28558c', s2: '#4d82b5', s3: '#99b8cc', s4: '#e8bc96', s5: '#fce1be' }
      : skyMode === 'sunset'
        ? { s1: '#211036', s2: '#541d4a', s3: '#a62e42', s4: '#e06038', s5: '#f8ad5a' }
        : { s1: '#0a071a', s2: '#150f30', s3: '#261742', s4: '#3c1e47', s5: '#542945' };

  rect(ctx, 0, 0, HIRES_W, 56, pal.s1);
  drawDitherBandHiRes(ctx, 56, 36, pal.s1, pal.s2);
  rect(ctx, 0, 92, HIRES_W, 38, pal.s2);
  drawDitherBandHiRes(ctx, 130, 38, pal.s2, pal.s3);
  rect(ctx, 0, 168, HIRES_W, 36, pal.s3);
  drawDitherBandHiRes(ctx, 204, 40, pal.s3, pal.s4);
  rect(ctx, 0, 244, HIRES_W, 36, pal.s4);
  drawDitherBandHiRes(ctx, 280, 36, pal.s4, pal.s5);
  rect(ctx, 0, 316, HIRES_W, 60, pal.s5);

  // 2. Crisp twinkling autumn stars (vivid at night, emerging at sunset)
  if (skyMode !== 'day') {
    const starCount = skyMode === 'night' ? 96 : 38;
    for (let i = 0; i < starCount; i++) {
      const sx = Math.floor(hash2d(i, 23) * HIRES_W);
      const sy = Math.floor(hash2d(i, 47) * (skyMode === 'night' ? 236 : 148));
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (1.6 + (i % 4) * 0.6) + i * 2.3));
      if (tw < 0.42) continue;
      const col = i % 6 === 0 ? '#fef08a' : i % 5 === 0 ? '#fdba74' : '#fff7ed';
      ctx.save();
      try {
      ctx.globalAlpha = (skyMode === 'night' ? 0.92 : 0.56) * tw;
      const sz = i % 9 === 0 ? 3 : 2;
      rect(ctx, sx, sy, sz, sz, col);
      if (i % 13 === 0 && tw > 0.78) {
        rect(ctx, sx - 3, sy + 1, 9, 1, col);
        rect(ctx, sx + 1, sy - 3, 1, 9, col);
      }
      } finally {
        ctx.restore();
      }
    }
  }

  // 3. Sculpted glowing pixel Sun / Persimmon Sunset / Crescent Harvest Moon
  if (skyMode === 'day') {
    drawPixelGlow(ctx, 632, 96, 86, '#fef08a', 0.38, 4);
    fillPixelEllipse(ctx, 632, 96, 25, 25, '#fde68a');
    fillPixelEllipse(ctx, 632, 96, 20, 20, '#fef3c7');
    fillPixelEllipse(ctx, 630, 94, 14, 14, '#fffbeb');
  } else if (skyMode === 'sunset') {
    drawPixelGlow(ctx, 640, 214, 112, '#fb923c', 0.42, 4);
    fillPixelEllipse(ctx, 640, 214, 34, 34, '#f97316');
    fillPixelEllipse(ctx, 640, 214, 27, 27, '#fb923c');
    fillPixelEllipse(ctx, 638, 210, 19, 19, '#fed7aa');
    fillPixelEllipse(ctx, 636, 208, 10, 10, '#fffbeb');
  } else {
    drawPixelGlow(ctx, 592, 86, 74, '#fef08a', 0.34, 4);
    fillPixelEllipse(ctx, 592, 86, 22, 22, '#fef08a');
    fillPixelEllipse(ctx, 590, 84, 19, 19, '#fef9c3');
    // Crisp crescent moon shadow cutout matching sky band
    fillPixelEllipse(ctx, 603, 79, 19, 19, pal.s1);
  }

  // 4. Sculpted drifting pixel autumn clouds
  const cloudSeeds = [
    { baseX: 110, y: 54, sc: 1.05, spd: 5.2 },
    { baseX: 430, y: 92, sc: 0.85, spd: 3.8 },
    { baseX: 820, y: 64, sc: 1.15, spd: 4.5 },
    { baseX: 1090, y: 112, sc: 0.82, spd: 6.0 },
  ];
  for (const cl of cloudSeeds) {
    const cx = ((cl.baseX + t * cl.spd) % (HIRES_W + 240)) - 120;
    drawSculptedAutumnCloud(ctx, cx, cl.y, cl.sc, skyMode);
  }

  // 5. Rising Luminous Sky Lanterns (天灯) with warm concentric pixel halos!
  const lanternCount = skyMode === 'night' ? 20 : skyMode === 'sunset' ? 14 : 6;
  for (let i = 0; i < lanternCount; i++) {
    const seedX = hash2d(i, 83) * (HIRES_W - 80) + 40;
    const riseSpeed = 10 + hash2d(i, 89) * 12;
    const cycleH = 330;
    const rawY = hash2d(i, 97) * cycleH - t * riseSpeed;
    const ly = ((rawY % cycleH) + cycleH) % cycleH - 22;
    const swayX = Math.sin(t * (0.9 + (i % 3) * 0.3) + i * 1.9) * 18;
    const lx = Math.round(seedX + swayX);
    const scale = i % 3 === 0 ? 1.2 : i % 3 === 1 ? 0.9 : 0.66;
    const flicker = 0.84 + 0.16 * Math.sin(t * 5.2 + i * 2.7);
    const fadeTop = Math.max(0, Math.min(1, (ly + 16) / 48));
    const fadeBot = Math.max(0, Math.min(1, (304 - ly) / 52));
    const env = fadeTop * fadeBot;
    if (env <= 0.05) continue;

    const haloAlpha = (skyMode === 'night' ? 0.4 : skyMode === 'sunset' ? 0.3 : 0.14) * env * flicker;
    drawPixelGlow(ctx, lx, ly, Math.round(24 * scale), '#fb923c', haloAlpha, 3);

    const w = Math.max(6, Math.round(10 * scale));
    const h = Math.max(8, Math.round(13 * scale));
    const hw = Math.floor(w / 2);
    const hh = Math.floor(h / 2);

    ctx.save();
    try {
    ctx.globalAlpha = 0.94 * env;
    // Tapered rice-paper sky lantern silhouette
    rect(ctx, lx - hw - 1, ly - hh, w + 2, h - 2, '#7c2d12');
    rect(ctx, lx - hw, ly - hh - 1, w, 2, '#9a3412');
    rect(ctx, lx - hw, ly - hh + 1, w, h - 3, '#ea580c');
    rect(ctx, lx - hw + 1, ly - hh + 2, Math.max(2, w - 2), Math.max(3, h - 5), '#f59e0b');
    rect(ctx, lx - hw + 2, ly - hh + 3, Math.max(2, w - 4), Math.max(2, h - 7), '#fbbf24');
    // Glowing candle flame core at base opening
    rect(ctx, lx - Math.max(1, hw - 2), ly + hh - 4, Math.max(2, w - 4), 3, '#fef9c3');
    // Dark bamboo rim ring at bottom
    rect(ctx, lx - Math.max(2, hw - 1), ly + hh - 1, Math.max(4, w - 2), 2, '#451a03');
    } finally {
      ctx.restore();
    }
  }
}

// ============================================================================
// 4. Layered Autumn Mountains, Detailed 5-Tier Wooden Pagoda & Forest Treeline
// ============================================================================

function drawDistantFiveTierPagoda(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  skyMode: SkyMode
): void {
  const x = Math.round(cx);
  const y = Math.round(baseY);
  const woodCol = skyMode === 'day' ? '#632934' : skyMode === 'sunset' ? '#471529' : '#1b0d29';
  const roofCol = skyMode === 'day' ? '#3d1e2e' : skyMode === 'sunset' ? '#2c0f24' : '#11081c';
  const litRoof = skyMode === 'day' ? '#8c4450' : skyMode === 'sunset' ? '#7a253a' : '#311a45';
  const winGlow = skyMode === 'day' ? '#fef08a' : '#fde047';

  // Ornamental bronze spire finial (sōrin)
  rect(ctx, x - 1, y - 102, 2, 20, roofCol);
  rect(ctx, x - 3, y - 94, 6, 2, litRoof);
  rect(ctx, x - 3, y - 89, 6, 2, litRoof);
  rect(ctx, x - 4, y - 84, 8, 3, woodCol);

  // 5 graceful progressively wider pagoda tiers with upturned eaves & glowing windows!
  for (let tier = 0; tier < 5; tier++) {
    const ty = y - 80 + tier * 16;
    const roofW = 24 + tier * 7;
    const wallW = 14 + tier * 5;
    const rhw = Math.floor(roofW / 2);
    const whw = Math.floor(wallW / 2);

    // Sweeping pagoda eave roof
    rect(ctx, x - rhw - 2, ty + 3, roofW + 4, 3, roofCol);
    rect(ctx, x - rhw, ty + 1, roofW, 3, roofCol);
    rect(ctx, x - rhw + 3, ty, roofW - 6, 2, litRoof);
    // Upturned corner horn tips
    rect(ctx, x - rhw - 4, ty + 1, 3, 2, litRoof);
    rect(ctx, x + rhw + 1, ty + 1, 3, 2, litRoof);

    // Pagoda tier walls & warm glowing central shoji window
    rect(ctx, x - whw, ty + 6, wallW, 10, woodCol);
    rect(ctx, x - whw + 1, ty + 6, 2, 10, litRoof);
    // Glowing window
    rect(ctx, x - 2, ty + 8, 5, 5, winGlow);
    if (tier >= 2) {
      rect(ctx, x - whw + 3, ty + 9, 3, 4, '#f59e0b');
      rect(ctx, x + whw - 6, ty + 9, 3, 4, '#f59e0b');
    }
    // Balcony railing line
    rect(ctx, x - whw - 2, ty + 14, wallW + 4, 2, roofCol);
  }

  // Subtle warm glow around distant pagoda lanterns at sunset/night
  if (skyMode !== 'day') {
    drawPixelGlow(ctx, x, y - 34, 38, '#fb923c', skyMode === 'night' ? 0.24 : 0.16, 3);
  }
}

function drawAutumnHillsAndTreeline(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode): void {
  // --- A. Far Faceted Autumn Mountains (hy = 155..364) ---
  const farLit = skyMode === 'day' ? '#c2837a' : skyMode === 'sunset' ? '#9e384b' : '#351c45';
  const farBase = skyMode === 'day' ? '#9c6370' : skyMode === 'sunset' ? '#6e233e' : '#241336';
  const farSh = skyMode === 'day' ? '#7a4a5c' : skyMode === 'sunset' ? '#4d1631' : '#180c26';

  const peaks = [
    { cx: 150, topY: 196, halfW: 215 },
    { cx: 472, topY: 170, halfW: 255 },
    { cx: 830, topY: 186, halfW: 260 },
    { cx: 1140, topY: 168, halfW: 245 },
  ];

  // Soft distant silhouette ridge behind peaks
  for (let x = 0; x < HIRES_W; x += 2) {
    const ridge = 248 - Math.sin(x * 0.0055 + 0.8) * 32 - Math.sin(x * 0.014) * 14;
    rect(ctx, x, Math.round(ridge), 2, 370 - Math.round(ridge), shadeHex(farBase, 0.14));
  }

  for (const pk of peaks) {
    const xStart = Math.max(0, pk.cx - pk.halfW);
    const xEnd = Math.min(HIRES_W, pk.cx + pk.halfW);
    for (let x = xStart; x < xEnd; x += 2) {
      const dist = Math.abs(x - pk.cx) / pk.halfW;
      const crag =
        Math.sin(x * 0.04 + pk.cx) * 6 +
        Math.sin(x * 0.1 + pk.topY) * 3 +
        (hash2d(x, pk.cx) - 0.5) * 2;
      const yTop = Math.round(pk.topY + Math.pow(dist, 0.94) * (368 - pk.topY) + crag * dist);
      if (yTop >= 368) continue;
      const spineX = pk.cx + Math.round(Math.sin((yTop - pk.topY) * 0.032 + pk.cx) * 14);
      const isLit = x < spineX;
      rect(ctx, x, yTop, 2, 370 - yTop, isLit ? farLit : farSh);
      if (isLit && hash2d(x >> 2, yTop >> 3) > 0.64) {
        rect(ctx, x, yTop + 6, 2, 16, farBase);
      }
    }
  }

  // Detailed Distant 5-Tier Wooden Pagoda perched on the left-center autumn mountain ridge!
  drawDistantFiveTierPagoda(ctx, 476, 234, skyMode);

  // Soft drifting golden-rose autumn valley mist at foot of mountains
  ctx.save();
  try {
  const mistCol = skyMode === 'day' ? '#fde6cc' : skyMode === 'sunset' ? '#fdba74' : '#4a2452';
  const drift = Math.round(Math.sin(t * 0.35) * 22);
  ctx.globalAlpha = skyMode === 'night' ? 0.16 : 0.24;
  rect(ctx, 0, 294, HIRES_W, 28, mistCol);
  for (let i = 0; i < 8; i++) {
    const mx = ((i * 190 + drift + HIRES_W) % (HIRES_W + 180)) - 90;
    fillPixelEllipse(ctx, mx, 308 + (i % 3) * 8, 96, 11, mistCol);
  }
  } finally {
    ctx.restore();
  }

  // --- B. Midground Crimson & Amber Foothills + Sculpted Autumn Forest Treeline ---
  const midBack = skyMode === 'day' ? '#a63829' : skyMode === 'sunset' ? '#7d1e24' : '#321222';
  const midDeep = skyMode === 'day' ? '#631d19' : skyMode === 'sunset' ? '#4a121b' : '#1f0b17';

  for (let x = 0; x < HIRES_W; x += 2) {
    const h = 324 - Math.sin(x * 0.0075 + 0.5) * 18 - Math.sin(x * 0.02) * 8 - (x > 980 ? 22 : 0);
    rect(ctx, x, Math.round(h), 2, 376 - Math.round(h), midBack);
  }

  // Dense multi-hue autumn maple & golden ginkgo distant treeline silhouettes!
  const treePalette = ['#dc2626', '#ea580c', '#eab308', '#c2410c', '#b91c1c', '#f59e0b'];
  for (let tx = 4; tx < HIRES_W; tx += 12) {
    const n = hash2d(tx, 77);
    const n2 = hash2d(tx, 91);
    const baseRidge =
      344 - Math.sin(tx * 0.0085 + 2.0) * 14 - Math.sin(tx * 0.024) * 6 - (tx > 1000 ? 18 : 0);
    const treeH = 18 + Math.floor(n * 22);
    const topY = Math.round(baseRidge - treeH);
    const rawCol = treePalette[Math.floor(n2 * treePalette.length) % treePalette.length]!;
    const col =
      skyMode === 'night'
        ? shadeHex(rawCol, -0.56)
        : skyMode === 'sunset'
          ? shadeHex(rawCol, -0.15)
          : rawCol;
    const hiCol = shadeHex(col, 0.28);
    const shCol = shadeHex(col, -0.28);

    if (n > 0.3) {
      // Sculpted jagged pixel maple/ginkgo deciduous crown (zero smooth ovals!)
      const cr = 8 + Math.floor(n * 6);
      drawDistantNotchedTreeCrown(ctx, tx, topY, cr, shCol, col, hiCol, tx + Math.floor(n2 * 100));
      rect(ctx, tx - 4, topY + cr * 2 - 2, 8, Math.max(4, 372 - (topY + cr * 2 - 2)), shCol);
    } else {
      // Tapered autumn cedar / larch spire
      for (let dy = 0; dy < treeH + 16; dy += 2) {
        const progress = dy / Math.max(1, treeH);
        const notch = dy % 6 === 0 ? -2 : 0;
        const halfW = Math.max(1, Math.round(progress * 8) + notch);
        rect(ctx, tx - halfW, topY + dy, halfW * 2, 2, col);
        if (halfW >= 2 && dy < treeH - 4) {
          rect(ctx, tx - halfW, topY + dy, Math.max(1, halfW - 1), 2, hiCol);
        }
      }
    }
  }

  // Deep forest floor border transition
  for (let x = 0; x < HIRES_W; x += 4) {
    const fy = Math.round(354 - Math.sin(x * 0.012) * 4);
    rect(ctx, x, fy, 4, 376 - fy, midDeep);
  }
}

// ============================================================================
// 5. Sculpted Pixel Crimson & Gold Maple Trees (Native 1280×720)
// ============================================================================

function drawAutumnMapleTreeHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  scale: number,
  t: number,
  seed: number,
  skyMode: SkyMode,
  variant: 'crimson' | 'amber' | 'scarlet' = 'crimson'
): void {
  const x = Math.round(cx);
  const y = Math.round(groundY);
  const s = scale;
  const sway = Math.round(Math.sin(t * 1.4 + seed) * 2.2 * s);

  // Soft ground contact shadow
  ctx.save();
  try {
  ctx.globalAlpha = 0.28;
  fillPixelEllipse(ctx, x + 2, y + 3, Math.round(38 * s), Math.round(9 * s), '#16080a');
  } finally {
    ctx.restore();
  }

  const hdTreeSz = Math.round(142 * s);
  if (drawModularSpriteBottom(ctx, 'props', 'nature_maple_tree', x + Math.round(sway * 0.35), y + 4, hdTreeSz, hdTreeSz, { flipX: seed % 2 === 1 })) {
    return;
  }

  // Gnarled tapered dark-bark maple trunk with exposed curving roots
  const trunkH = Math.round(52 * s);
  const trunkTop = y - trunkH;
  for (let py0 = trunkTop; py0 <= y + 2; py0++) {
    const frac = (py0 - trunkTop) / Math.max(1, trunkH + 2);
    const curve = Math.round(Math.sin(frac * 2.5 + seed) * 2.5 * s);
    const halfW = Math.max(3, Math.round((6 + frac * 4 + (frac > 0.78 ? (frac - 0.78) * 22 : 0)) * s));
    rect(ctx, x + curve - halfW - 2, py0, halfW * 2 + 4, 1, '#1d0d08');
    for (let dx = -halfW; dx < halfW; dx += 2) {
      const n = hash2d(x + dx, py0 + Math.round(seed * 11));
      const bark =
        dx < -halfW + 3
          ? '#7c4a2b'
          : dx > halfW - 4
            ? '#33180e'
            : n > 0.65
              ? '#5e341d'
              : '#4a2614';
      rect(ctx, x + curve + dx, py0, 2, 1, bark);
    }
  }
  // Forked gnarled upper boughs reaching organically into the tiered maple canopy
  const bTh = Math.max(3, Math.round(6 * s));
  drawGnarledBranch(ctx, x - Math.round(2 * s), trunkTop + Math.round(12 * s), x - Math.round(26 * s), trunkTop - Math.round(12 * s), bTh, 2, '#4a2614', '#1d0d08', seed * 11, -6);
  drawGnarledBranch(ctx, x + Math.round(2 * s), trunkTop + Math.round(10 * s), x + Math.round(25 * s), trunkTop - Math.round(10 * s), bTh, 2, '#4a2614', '#1d0d08', seed * 13 + 3, -5);
  drawGnarledBranch(ctx, x, trunkTop + Math.round(6 * s), x - Math.round(4 * s), trunkTop - Math.round(22 * s), Math.max(2, Math.round(4 * s)), 1, '#4a2614', '#1d0d08', seed * 17 + 5, -4);
  // Moss tuft on trunk root
  rect(ctx, x - Math.round(9 * s), y - Math.round(4 * s), Math.round(6 * s), 3, '#4d7c3f');
  rect(ctx, x - Math.round(8 * s), y - Math.round(5 * s), Math.round(4 * s), 2, '#65a34e');

  // 5-tone autumn maple canopy color palette
  let pal =
    variant === 'amber'
      ? { deep: '#6b270b', sh: '#b45309', mid: '#ea580c', lit: '#f59e0b', spec: '#fef08a', out: '#381205' }
      : variant === 'scarlet'
        ? { deep: '#691215', sh: '#b91c1c', mid: '#ef4444', lit: '#f97316', spec: '#fde047', out: '#330709' }
        : { deep: '#590d16', sh: '#991b1b', mid: '#dc2626', lit: '#f87171', spec: '#fdba74', out: '#2b060a' };

  if (skyMode === 'night') {
    pal = {
      deep: shadeHex(pal.deep, -0.32),
      sh: shadeHex(pal.sh, -0.34),
      mid: shadeHex(pal.mid, -0.3),
      lit: shadeHex(pal.lit, -0.24),
      spec: shadeHex(pal.spec, -0.2),
      out: '#140408',
    };
  }

  // Unified cached offscreen multi-tier 5-lobe maple canopy (ZERO smooth ovals!)
  const lobes = [
    { ox: Math.round(-30 * s), oy: Math.round(-54 * s), rx: Math.max(9, Math.round(24 * s)), ry: Math.max(7, Math.round(17 * s)), seedOffset: 1 },
    { ox: Math.round(30 * s), oy: Math.round(-56 * s), rx: Math.max(9, Math.round(25 * s)), ry: Math.max(7, Math.round(18 * s)), seedOffset: 2 },
    { ox: Math.round(-16 * s), oy: Math.round(-70 * s), rx: Math.max(9, Math.round(24 * s)), ry: Math.max(7, Math.round(18 * s)), seedOffset: 3 },
    { ox: Math.round(18 * s), oy: Math.round(-72 * s), rx: Math.max(9, Math.round(23 * s)), ry: Math.max(7, Math.round(17 * s)), seedOffset: 4 },
    { ox: 0, oy: Math.round(-58 * s), rx: Math.max(10, Math.round(28 * s)), ry: Math.max(7, Math.round(18 * s)), seedOffset: 5 },
    { ox: 0, oy: Math.round(-82 * s), rx: Math.max(9, Math.round(24 * s)), ry: Math.max(7, Math.round(16 * s)), seedOffset: 6 },
  ];

  drawCachedFoliageCanopy(ctx, {
    cx: x,
    cy: y,
    rx: Math.round(48 * s),
    ry: Math.round(34 * s),
    style: 'maple',
    palette: {
      deep: pal.deep,
      shadow: pal.sh,
      mid: pal.mid,
      light: pal.lit,
      spec: pal.spec,
      outline: pal.out,
    },
    seed: Math.round(seed * 23),
    lobes,
    showBranches: true,
    branchOrigin: { ox: 0, oy: Math.round(-46 * s) },
    barkColor: '#4a2614',
    skyPeepholes: s >= 0.72,
    edgeLeaves: true,
    swayX: sway,
    windPhase: t,
  });

  // Crisp fallen maple leaf drift gathered at roots
  for (let i = 0; i < 6; i++) {
    const lx = x + Math.round((hash2d(i, Math.round(seed * 41)) - 0.5) * 58 * s);
    const ly = y + Math.round(hash2d(i, Math.round(seed * 59)) * 7 * s);
    drawHiResMapleLeaf(ctx, lx, ly, i % 2 === 0 ? pal.mid : pal.lit, pal.spec, 1);
  }
}

// ============================================================================
// 6. Continuous Mossy Stone Flagstone Street, Koi Stream & Drum Bridge (1280×720)
// ============================================================================

/** Low traditional Eastern cedar & bamboo garden fence (takegaki) */
function drawEasternGardenFence(
  ctx: CanvasRenderingContext2D,
  xStart: number,
  xEnd: number,
  groundY: number,
  skyMode: SkyMode
): void {
  const y = Math.round(groundY);
  const wood = skyMode === 'night' ? '#4a2b1c' : '#784628';
  const hi = shadeHex(wood, 0.24);
  const sh = shadeHex(wood, -0.32);
  const out = '#1f0e08';
  const bamboo = skyMode === 'night' ? '#52442c' : '#8c7443';

  // Horizontal cedar rails
  drawBevelPanel(ctx, xStart, y - 22, xEnd - xStart, 5, wood, out, 1);
  drawBevelPanel(ctx, xStart, y - 10, xEnd - xStart, 5, wood, out, 1);

  // Vertical bamboo slats between rails
  for (let bx = xStart + 6; bx < xEnd - 4; bx += 7) {
    rect(ctx, bx, y - 20, 4, 17, out);
    rect(ctx, bx + 1, y - 19, 2, 15, bamboo);
    px(ctx, bx + 1, y - 18, shadeHex(bamboo, 0.25));
  }

  // Sturdy capped cedar posts every 34px
  for (let px0 = xStart; px0 <= xEnd - 4; px0 += 34) {
    rect(ctx, px0 - 1, y - 28, 9, 30, out);
    rect(ctx, px0 + 1, y - 26, 5, 26, wood);
    rect(ctx, px0 + 1, y - 26, 2, 25, hi);
    rect(ctx, px0 + 5, y - 26, 1, 25, sh);
    // Tiny dark tiled post cap
    rect(ctx, px0 - 2, y - 30, 11, 3, '#261d24');
    rect(ctx, px0 - 1, y - 30, 9, 1, '#574a57');
  }
}

/** Detailed Native 1280×720 Swimming Pixel Koi Fish */
function drawHiResKoiFish(
  ctx: CanvasRenderingContext2D,
  kx: number,
  ky: number,
  facingR: boolean,
  tailWag: number,
  bodyCol: string,
  spotCol: string,
  finCol: string
): void {
  const x = Math.round(kx);
  const y = Math.round(ky);
  const dir = facingR ? 1 : -1;
  const tw = Math.round(tailWag);
  const out = '#1e1b2e';

  // Subtle concentric pixel water ripple ring around koi
  ctx.save();
  try {
  ctx.globalAlpha = 0.22;
  hline(ctx, x - 10, x + 10, y - 6, '#fff7ed');
  hline(ctx, x - 10, x + 10, y + 6, '#fff7ed');
  rect(ctx, x - 12, y - 4, 2, 8, '#fff7ed');
  rect(ctx, x + 11, y - 4, 2, 8, '#fff7ed');
  } finally {
    ctx.restore();
  }

  // Underwater soft silhouette shadow
  ctx.save();
  try {
  ctx.globalAlpha = 0.26;
  fillPixelEllipse(ctx, x, y + 3, 9, 4, '#081020');
  } finally {
    ctx.restore();
  }

  // Articulated swaying forked caudal fin
  const tailX = x - dir * 9;
  rect(ctx, tailX - (dir > 0 ? 5 : 0), y - 3 + tw, 5, 6, finCol);
  rect(ctx, tailX - (dir > 0 ? 7 : -2), y - 4 + tw, 3, 3, finCol);
  rect(ctx, tailX - (dir > 0 ? 7 : -2), y + 1 + tw, 3, 3, finCol);

  // Fluttering pectoral fins
  rect(ctx, x + dir * 1, y - 5, 4, 2, finCol);
  rect(ctx, x + dir * 1, y + 3, 4, 2, finCol);

  // Tapered koi body with crisp dark outline & vivid calico spot!
  fillPixelEllipse(ctx, x, y, 8, 4, out);
  fillPixelEllipse(ctx, x, y, 7, 3, bodyCol);
  rect(ctx, x - 3, y - 2, 5, 4, spotCol);
  rect(ctx, x + dir * 2, y - 2, 3, 2, shadeHex(bodyCol, 0.28)); // dorsal sheen
  // Head & tiny dark koi eye
  rect(ctx, x + dir * 5, y - 2, 3, 4, bodyCol);
  px(ctx, x + dir * 6, y - 1, '#0f172a');
}

/** Crisp irregular notched pixel-art ground moss cluster (ZERO smooth ovals!) */
function drawPixelMossTuft(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  darkCol: string,
  midCol: string,
  hiCol: string,
  seed: number
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const iw = Math.max(8, Math.round(w));
  const ih = Math.max(4, Math.round(h));
  const hw = Math.floor(iw / 2);

  // Stepped jagged dark shadow base
  rect(ctx, ix - hw + 2, iy, iw - 4, Math.max(2, ih - 1), darkCol);
  rect(ctx, ix - hw, iy + 1, iw, Math.max(2, ih - 2), darkCol);

  // Organic notched mid-moss lobes
  const lobes = 3 + (Math.abs(seed) % 3);
  for (let i = 0; i < lobes; i++) {
    const frac = lobes > 1 ? i / (lobes - 1) : 0.5;
    const lx = ix - hw + 2 + Math.round(frac * Math.max(2, iw - 8));
    const lw = 4 + Math.floor(hash2d(seed + i * 7, 13) * 5);
    const lh = Math.max(2, ih - 1 - (i % 2));
    const ly = iy - (i === 1 || i === lobes - 2 ? 2 : 1);
    rect(ctx, lx, ly, lw, lh, midCol);
    if (hash2d(seed + i * 11, 29) > 0.35) {
      rect(ctx, lx + 1, ly, Math.max(2, lw - 2), 1, hiCol);
    }
  }
  // Tiny notched pixel moss crown flecks
  const peakX = ix - Math.floor(hw * 0.4) + Math.floor(hash2d(seed, 47) * Math.max(2, hw));
  rect(ctx, peakX, iy - 2, 3, 2, midCol);
  px(ctx, peakX + 1, iy - 2, hiCol);
}

/** Swaying autumn shoreline cattail reeds & slender water sedge blades */
function drawCattailReedCluster(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  stalkCount: number,
  t: number,
  seed: number,
  skyMode: SkyMode
): void {
  const stalkDark = skyMode === 'night' ? '#14291d' : '#2d4723';
  const stalkMid = skyMode === 'night' ? '#1f402b' : '#4a6b31';
  const stalkHi = skyMode === 'night' ? '#366141' : '#7a9445';
  const headOut = '#1f0d06';
  const headBody = skyMode === 'night' ? '#4a2315' : '#6e3219';
  const headHi = skyMode === 'night' ? '#6e3a25' : '#a1532c';

  for (let i = 0; i < stalkCount; i++) {
    const ox = Math.round((i - (stalkCount - 1) * 0.5) * 5 + (hash2d(seed + i, 5) - 0.5) * 3);
    const h = 24 + Math.floor(hash2d(seed + i, 19) * 18);
    const leanDir = (hash2d(seed + i, 37) - 0.5) * 10;
    const sway = Math.sin(t * 2.1 + seed * 0.7 + i * 1.1) * 2.6;
    const hasCattail = i % 2 === 0;

    // Slender curving pixel stalk
    for (let s = 0; s < h; s += 2) {
      const u = s / h;
      const sx = Math.round(bx + ox + u * u * (leanDir + sway));
      const sy = Math.round(by - s);
      rect(ctx, sx, sy, 2, 2, u > 0.65 ? stalkHi : u > 0.25 ? stalkMid : stalkDark);
    }

    // Velvety dark brown cattail cylinder near stalk tip
    if (hasCattail) {
      const uHead = 0.76;
      const hx = Math.round(bx + ox + uHead * uHead * (leanDir + sway));
      const hy = Math.round(by - h * uHead);
      rect(ctx, hx - 2, hy - 5, 5, 11, headOut);
      rect(ctx, hx - 1, hy - 4, 3, 9, headBody);
      rect(ctx, hx - 1, hy - 4, 1, 7, headHi);
      // Thin seed spike poking above cattail
      rect(ctx, hx, hy - 9, 1, 4, stalkHi);
    }
  }
}

function drawTerrainStreamAndBridgeBack(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode
): void {
  // === A. Upper Autumn Mossy Earth Terrace & Retaining Wall (hy = 352..524) ===
  const earthTop = skyMode === 'night' ? '#3d2829' : skyMode === 'sunset' ? '#7a4536' : '#966847';
  const earthMid = skyMode === 'night' ? '#2c1d21' : skyMode === 'sunset' ? '#59322b' : '#734f38';
  const earthMoss = skyMode === 'night' ? '#263d28' : skyMode === 'sunset' ? '#4a5c2c' : '#587836';
  const earthMossDark = shadeHex(earthMoss, -0.32);
  const earthMossHi = shadeHex(earthMoss, 0.24);

  rect(ctx, 0, 354, HIRES_W, 174, earthMid);
  for (let x = 0; x < HIRES_W; x += 6) {
    const wave = Math.round(Math.sin(x * 0.01) * 5);
    rect(ctx, x, 354, 6, 38 + wave, earthTop);
  }

  // Crisp notched pixel moss patches & autumn grass tufts across upper terrace (zero flat ovals!)
  for (let i = 0; i < 48; i++) {
    const mx = Math.floor(hash2d(i, 311) * HIRES_W);
    if (mx > 544 && mx < 726) continue;
    const my = 368 + Math.floor(hash2d(i, 317) * 144);
    const mw = 14 + Math.floor(hash2d(i, 331) * 20);
    drawPixelMossTuft(ctx, mx, my, mw, 5, earthMossDark, earthMoss, earthMossHi, i * 19 + 3);
  }

  // Low traditional wooden garden fences framing the courtyard backdrop
  drawEasternGardenFence(ctx, 212, 266, 514, skyMode);
  drawEasternGardenFence(ctx, 464, 542, 514, skyMode);
  drawEasternGardenFence(ctx, 728, 764, 514, skyMode);

  // === B. Continuous Mossy Stone Flagstone Street + Carved Granite Curbstones (hy = 516..720) ===
  const vergeBase = skyMode === 'night' ? '#2e2229' : skyMode === 'sunset' ? '#593b36' : '#7a5a42';
  const vergeMoss = skyMode === 'night' ? '#2a452d' : skyMode === 'sunset' ? '#4d612e' : '#5b8238';
  const vergeMossHi = shadeHex(vergeMoss, 0.25);

  // Lower courtyard earth & mossy lawn borders
  rect(ctx, 0, 516, HIRES_W, 204, vergeBase);

  // Continuous recessed street mortar bed (hy = 532..674) across left & right banks
  const mortarCol = skyMode === 'night' ? '#201824' : skyMode === 'sunset' ? '#3d2829' : '#57483e';
  const stoneA = skyMode === 'night' ? '#4a3e4d' : skyMode === 'sunset' ? '#856561' : '#a89888';
  const stoneB = skyMode === 'night' ? '#594b59' : skyMode === 'sunset' ? '#99756d' : '#b8a898';
  const curbCol = skyMode === 'night' ? '#635666' : skyMode === 'sunset' ? '#a6857d' : '#c7bab0';

  const drawBankFlagstoneStreet = (xStart: number, xEnd: number, seedOff: number) => {
    const sw = xEnd - xStart;
    // Deep mortar bed
    rect(ctx, xStart, 526, sw, 148, mortarCol);

    // Upper carved granite curbstone course (hy = 524..534)
    for (let cx = xStart; cx < xEnd; cx += 28) {
      const cw = Math.min(26, xEnd - cx);
      if (cw <= 4) break;
      const tone = shadeHex(curbCol, (hash2d(cx, 11 + seedOff) - 0.5) * 0.14);
      drawBevelPanel(ctx, cx, 522, cw, 12, tone, mortarCol, 1);
      if (hash2d(cx, 29 + seedOff) > 0.62) {
        rect(ctx, cx + 2, 521, Math.min(8, cw - 4), 3, vergeMoss);
        rect(ctx, cx + 3, 521, Math.min(5, cw - 6), 1, vergeMossHi);
      }
    }

    // Continuous multi-row fitted mossy stone flagstones (5 staggered courses!)
    const rowH = 24;
    for (let row = 0; row < 5; row++) {
      const sy = 536 + row * rowH;
      const offset = row % 2 === 0 ? 0 : 18;
      let sx = xStart - offset;
      let colIdx = 0;
      while (sx < xEnd) {
        const jw = Math.round((hash2d(colIdx + seedOff, row * 17) - 0.5) * 12);
        const bw = Math.max(24, 38 + jw);
        const lx = Math.max(xStart + 2, sx);
        const rx = Math.min(xEnd - 2, sx + bw - 3);
        const fw = rx - lx;
        const fh = rowH - 3;
        if (fw > 6) {
          const n = hash2d(colIdx * 13 + seedOff, row * 23 + 5);
          const base = n > 0.5 ? stoneA : stoneB;
          const sCol = shadeHex(base, (n - 0.5) * 0.16);
          const hi = shadeHex(sCol, 0.2);
          const sh = shadeHex(sCol, -0.22);

          fillRoundedPixelRect(ctx, lx, sy, fw, fh, 2, sCol);
          rect(ctx, lx + 2, sy, Math.max(2, fw - 4), 2, hi);
          rect(ctx, lx, sy + 2, 2, Math.max(2, fh - 4), hi);
          rect(ctx, lx + 2, sy + fh - 2, Math.max(2, fw - 4), 2, sh);
          rect(ctx, lx + fw - 2, sy + 2, 2, Math.max(2, fh - 4), sh);

          // Subtle chiselled stone grain flecks
          if (n > 0.35) {
            rect(ctx, lx + 6, sy + 6, 4, 2, shadeHex(sCol, -0.1));
            px(ctx, lx + Math.floor(fw * 0.65), sy + 11, hi);
          }
          // Moss tufts growing cleanly in flagstone joints!
          if (n > 0.72) {
            rect(ctx, lx + 2, sy + fh - 1, Math.min(9, fw - 4), 3, vergeMoss);
            rect(ctx, lx + 4, sy + fh - 1, Math.min(5, fw - 6), 1, vergeMossHi);
          }
        }
        sx += bw;
        colIdx++;
      }
    }

    // Lower carved granite curbstone course (hy = 658..670)
    for (let cx = xStart; cx < xEnd; cx += 28) {
      const cw = Math.min(26, xEnd - cx);
      if (cw <= 4) break;
      const tone = shadeHex(curbCol, (hash2d(cx, 73 + seedOff) - 0.5) * 0.14);
      drawBevelPanel(ctx, cx, 658, cw, 12, tone, mortarCol, 1);
      if (hash2d(cx, 89 + seedOff) > 0.58) {
        rect(ctx, cx + 3, 668, Math.min(9, cw - 5), 3, vergeMoss);
        px(ctx, cx + 5, 668, vergeMossHi);
      }
    }
  };

  drawBankFlagstoneStreet(0, 558, 10);
  drawBankFlagstoneStreet(710, HIRES_W, 90);

  // Foreground notched pixel mossy verge & lush autumn grass blades along bottom edge (hy = 672..720)
  const vergeMossDark = shadeHex(vergeMoss, -0.34);
  for (let i = 0; i < 65; i++) {
    const gx = Math.floor(hash2d(i, 419) * HIRES_W);
    if (gx > 544 && gx < 724) continue;
    const gy = 674 + Math.floor(hash2d(i, 421) * 42);
    const mw = 12 + Math.floor(hash2d(i, 431) * 18);
    drawPixelMossTuft(ctx, gx, gy, mw, 5, vergeMossDark, vergeMoss, vergeMossHi, i * 23 + 7);
    // Tiny autumn sedge blades
    rect(ctx, gx - 2, gy - 5, 2, 5, '#85642c');
    rect(ctx, gx + 3, gy - 4, 2, 4, '#a67b35');
    if (i % 3 === 0) {
      px(ctx, gx - 2, gy - 6, '#d97706');
    }
  }

  // Lush drifts of fallen red, vermilion & golden maple leaves carpeting the flagstones!
  const leafPairs: readonly [string, string][] = [
    ['#dc2626', '#fca5a5'],
    ['#ef4444', '#fed7aa'],
    ['#ea580c', '#fdba74'],
    ['#f59e0b', '#fef08a'],
    ['#b91c1c', '#f87171'],
  ];
  for (let i = 0; i < 110; i++) {
    const lx = 18 + Math.floor(hash2d(i, 127) * (HIRES_W - 36));
    if (lx > 550 && lx < 718) continue;
    const ly = 514 + Math.floor(hash2d(i, 131) * 198);
    const [lc, lhi] = leafPairs[i % leafPairs.length]!;
    drawHiResMapleLeaf(ctx, lx, ly, lc, lhi, 1, (i % 3) - 1);
  }

  // === C. SPARKLING AUTUMN KOI REFLECTION STREAM (hx = 568..700, hy = 356..720) ===
  const stX = 568;
  const stW = 132;

  // Deep reflective autumn water body
  const waterEdge = skyMode === 'night' ? '#0e142b' : skyMode === 'sunset' ? '#2c1730' : '#18445c';
  const waterDeep = skyMode === 'night' ? '#152042' : skyMode === 'sunset' ? '#422242' : '#246080';
  const waterMid = skyMode === 'night' ? '#20315e' : skyMode === 'sunset' ? '#63324d' : '#3584a8';
  const waterHi = skyMode === 'night' ? '#334d85' : skyMode === 'sunset' ? '#944a5c' : '#57acc9';

  rect(ctx, stX, 356, stW, 364, waterEdge);
  rect(ctx, stX + 8, 356, stW - 16, 364, waterDeep);
  rect(ctx, stX + 20, 356, stW - 40, 364, waterMid);

  // Carved mossy multi-course stone embankments lining BOTH sides of the stream!
  drawFieldstoneWall(ctx, stX - 18, 356, 20, 364, '#7d7574', '#261f22', 14, 16, 41, true);
  drawFieldstoneWall(ctx, stX + stW - 2, 356, 20, 364, '#7d7574', '#261f22', 14, 16, 83, true);
  // Wet waterline stone darkening + notched hanging pixel moss drapes (zero smooth ovals!)
  const bankMossDark = skyMode === 'night' ? '#1c3322' : '#2d4d25';
  const bankMossMid = skyMode === 'night' ? '#2c4f32' : '#4d7c3f';
  const bankMossHi = skyMode === 'night' ? '#437348' : '#65a34e';
  for (let wy = 368; wy < 712; wy += 22) {
    rect(ctx, stX, wy, 4, 12, 'rgba(10, 14, 28, 0.35)');
    rect(ctx, stX + stW - 4, wy, 4, 12, 'rgba(10, 14, 28, 0.35)');
    if (hash2d(wy, 71) > 0.45) {
      drawPixelMossTuft(ctx, stX - 2, wy + 5, 10, 4, bankMossDark, bankMossMid, bankMossHi, wy + 13);
    }
    if (hash2d(wy, 97) > 0.45) {
      drawPixelMossTuft(ctx, stX + stW + 2, wy + 7, 10, 4, bankMossDark, bankMossMid, bankMossHi, wy + 29);
    }
  }

  // Naturalize the vertical canal walls with sculpted mossy river boulders along upper & lower banks!
  const riverBoulders: ReadonlyArray<readonly [number, number, number, number, string, boolean, number]> = [
    // Upper left bank (hy = 360..516, above bridge abutment)
    [stX - 22, 366, 38, 28, '#6e6866', true, 11],
    [stX - 16, 404, 30, 24, '#7d7671', true, 17],
    [stX - 24, 444, 40, 30, '#635d5c', true, 23],
    [stX - 18, 488, 34, 26, '#756f6c', true, 31],
    // Upper right bank (hy = 362..516)
    [stX + stW - 14, 374, 36, 26, '#6b6563', true, 43],
    [stX + stW - 18, 418, 38, 28, '#7a736e', true, 53],
    [stX + stW - 12, 462, 32, 24, '#615c5a', true, 61],
    [stX + stW - 16, 496, 34, 24, '#736d6a', true, 71],
    // Lower left bank (hy = 610..714, below bridge)
    [stX - 20, 614, 38, 28, '#6c6664', true, 83],
    [stX - 14, 652, 30, 24, '#7c7570', true, 97],
    [stX - 24, 684, 42, 30, '#5f5958', true, 107],
    // Lower right bank (hy = 612..714, below bridge)
    [stX + stW - 16, 618, 36, 26, '#706a67', true, 113],
    [stX + stW - 20, 656, 40, 28, '#645e5c', true, 127],
    [stX + stW - 14, 690, 36, 26, '#78716c', true, 139],
  ];
  for (const [bx, by, bw, bh, bCol, mossy, bSeed] of riverBoulders) {
    // Soft water contact ripple halo beneath submerged boulder foot
    rect(ctx, bx + 4, by + bh - 2, bw - 8, 2, 'rgba(207, 250, 254, 0.24)');
    drawGraniteBoulder(ctx, bx, by, bw, bh, bCol, mossy, true, bSeed, 'autumn', skyMode);
  }

  // Delicate swaying shoreline cattail reeds tucked behind river boulders!
  drawCattailReedCluster(ctx, stX - 12, 404, 4, t, 201, skyMode);
  drawCattailReedCluster(ctx, stX - 14, 488, 3, t, 211, skyMode);
  drawCattailReedCluster(ctx, stX + stW + 10, 418, 4, t, 223, skyMode);
  drawCattailReedCluster(ctx, stX + stW + 12, 494, 3, t, 233, skyMode);
  drawCattailReedCluster(ctx, stX - 10, 652, 4, t, 241, skyMode);
  drawCattailReedCluster(ctx, stX + stW + 10, 654, 4, t, 251, skyMode);
  drawCattailReedCluster(ctx, stX + stW + 8, 706, 3, t, 263, skyMode);

  // Additional floating autumn maple leaves swirling gently in bankside eddies!
  for (let e = 0; e < 7; e++) {
    const isLeft = e % 2 === 0;
    const baseEx = isLeft ? stX + 18 + (e % 3) * 6 : stX + stW - 22 - (e % 3) * 6;
    const baseEy = e < 4 ? 386 + e * 32 : 626 + (e - 4) * 28;
    const ex = Math.round(baseEx + Math.sin(t * 1.3 + e * 1.9) * 5);
    const ey = Math.round(baseEy + Math.cos(t * 0.9 + e * 2.3) * 4);
    // Tiny water ripple around floating leaf
    rect(ctx, ex - 5, ey + 2, 11, 1, 'rgba(254, 243, 199, 0.24)');
    drawHiResMapleLeaf(
      ctx,
      ex,
      ey,
      e % 3 === 0 ? '#dc2626' : e % 3 === 1 ? '#ea580c' : '#f59e0b',
      e % 3 === 0 ? '#fca5a5' : '#fef08a',
      1,
      e % 2 === 0 ? 1 : -1
    );
  }

  // Shimmering autumn maple, lantern & sky reflection ripples flowing down the stream!
  for (let ry = 366; ry < 714; ry += 10) {
    const wave = Math.round(Math.sin(t * 2.5 + ry * 0.08) * 8);
    const mode = Math.floor(ry / 10) % 4;
    const col =
      mode === 0
        ? skyMode === 'night'
          ? 'rgba(220, 38, 38, 0.24)'
          : 'rgba(239, 68, 68, 0.30)'
        : mode === 1
          ? 'rgba(251, 191, 36, 0.28)'
          : mode === 2
            ? waterHi
            : 'rgba(254, 243, 199, 0.20)';
    const rw = 42 + ((ry * 7) % 28);
    rect(ctx, stX + 20 + wave, ry, rw, 3, col);
    if (mode === 3) {
      // Crisp animated white pixel water current sparkle
      const sx = stX + 24 + (((ry * 13 + Math.floor(t * 32)) % 68) + 68) % 68;
      rect(ctx, sx, ry + 1, 8, 2, 'rgba(255, 251, 235, 0.42)');
    }
  }

  // Floating pixel autumn lily pads along calm stream edges
  const lilyPads: readonly [number, number, number, boolean][] = [
    [stX + 22, 412, 9, false],
    [stX + 106, 456, 10, true],
    [stX + 24, 636, 11, true],
    [stX + 104, 678, 9, false],
  ];
  for (const [lx, ly, lr, hasBloom] of lilyPads) {
    const bob = Math.round(Math.sin(t * 1.9 + lx) * 1.5);
    fillPixelEllipse(ctx, lx, ly + bob + 2, lr, Math.round(lr * 0.55), '#14331d');
    fillPixelEllipse(ctx, lx, ly + bob, lr, Math.round(lr * 0.52), '#2e6b38');
    fillPixelEllipse(ctx, lx - 2, ly + bob - 1, Math.round(lr * 0.68), Math.round(lr * 0.32), '#4d9652');
    // Lily pad V-notch
    rect(ctx, lx + lr - 4, ly + bob - 1, 5, 2, waterDeep);
    if (hasBloom) {
      rect(ctx, lx - 3, ly + bob - 4, 6, 4, '#fff7ed');
      rect(ctx, lx - 2, ly + bob - 5, 4, 3, '#fecdd3');
      rect(ctx, lx - 1, ly + bob - 4, 2, 2, '#facc15');
    }
  }

  // === D. 5 DETAILED PIXEL KOI FISH SWIMMING CLEANLY IN THE STREAM! ===
  const koiList = [
    { cx: 632, cy: 468, rx: 30, ry: 22, spd: 0.9, phase: 0.2, body: '#f97316', spot: '#ffffff', fin: '#fef08a' },
    { cx: 640, cy: 504, rx: 26, ry: 14, spd: -0.78, phase: 2.1, body: '#fbbf24', spot: '#ef4444', fin: '#fef9c3' },
    { cx: 626, cy: 648, rx: 32, ry: 24, spd: 0.85, phase: 1.4, body: '#ef4444', spot: '#ffffff', fin: '#fed7aa' },
    { cx: 644, cy: 678, rx: 28, ry: 18, spd: -0.95, phase: 4.0, body: '#fb923c', spot: '#dc2626', fin: '#fffbeb' },
    { cx: 634, cy: 420, rx: 24, ry: 14, spd: 0.72, phase: 3.1, body: '#f59e0b', spot: '#ffffff', fin: '#fef08a' },
  ];
  for (const koi of koiList) {
    const ang = t * koi.spd + koi.phase;
    const kx = koi.cx + Math.cos(ang) * koi.rx;
    const ky = koi.cy + Math.sin(ang) * koi.ry;
    const dirX = -Math.sin(ang) * koi.spd;
    const facingR = dirX >= 0;
    const tailWag = Math.sin(t * 9.5 + koi.phase) * 2.4;
    drawHiResKoiFish(ctx, kx, ky, facingR, tailWag, koi.body, koi.spot, koi.fin);
  }

  // Drifting fallen crimson & gold maple leaves floating downstream on water!
  for (let fl = 0; fl < 7; fl++) {
    const fy = 364 + ((hash2d(fl, 211) * 340 + t * 18) % 340);
    const fx = stX + 20 + hash2d(fl, 223) * (stW - 40) + Math.sin(t * 2 + fl) * 6;
    drawHiResMapleLeaf(
      ctx,
      fx,
      fy,
      fl % 2 === 0 ? '#ef4444' : '#f59e0b',
      fl % 2 === 0 ? '#fca5a5' : '#fef08a',
      1
    );
  }

  // === E. ARCHED VERMILION WOODEN DRUM BRIDGE (Deck + Back Railing, hx = 540..728) ===
  // Bridge shadow cast across water beneath the arch
  ctx.save();
  try {
  ctx.globalAlpha = 0.36;
  rect(ctx, stX, 586, stW, 24, '#0c0816');
  } finally {
    ctx.restore();
  }

  // Carved stone bridge abutments anchoring both ends to the flagstones
  drawBevelPanel(ctx, 534, 548, 16, 60, '#78716c', '#1c1917', 2);
  drawBevelPanel(ctx, 718, 548, 16, 60, '#78716c', '#1c1917', 2);

  // Richly beveled arched cedar timber bridge deck planks
  const bStart = 544;
  const bEnd = 724;
  const bSpan = bEnd - bStart;
  for (let bx = bStart; bx <= bEnd; bx += 8) {
    const u = (bx - bStart) / bSpan;
    const archLift = Math.round(Math.sin(u * Math.PI) * 15);
    const deckY = 548 - archLift;
    const isAlt = Math.floor(bx / 8) % 2 === 0;
    const plankCol = isAlt ? '#96562c' : '#a86334';
    const plankHi = shadeHex(plankCol, 0.24);
    const plankSh = shadeHex(plankCol, -0.32);

    // Timber deck plank strip
    rect(ctx, bx, deckY - 2, 8, 58, '#261108');
    rect(ctx, bx + 1, deckY, 6, 52, plankCol);
    rect(ctx, bx + 1, deckY, 6, 4, plankHi); // sunlit bevel edge
    rect(ctx, bx + 1, deckY + 48, 6, 4, plankSh);
    // Nail studs on plank ends
    px(ctx, bx + 3, deckY + 5, '#3b1b0a');
    px(ctx, bx + 3, deckY + 46, '#3b1b0a');
    // Curved vermilion under-arch fascia beam with brass bolts
    rect(ctx, bx, deckY + 52, 8, 8, '#7f1d1d');
    rect(ctx, bx, deckY + 53, 8, 3, '#b91c1c');
    if (isAlt) {
      rect(ctx, bx + 3, deckY + 54, 2, 2, '#facc15');
    }
  }

  // Back Vermilion Railing (drawn BEFORE characters so players walk authentically in front!)
  drawBridgeRailingHiRes(ctx, 524, true, t, skyMode);
}

function drawBridgeRailingHiRes(
  ctx: CanvasRenderingContext2D,
  baseRailY: number,
  isBack: boolean,
  t: number,
  skyMode: SkyMode
): void {
  const bStart = 544;
  const bEnd = 724;
  const bSpan = bEnd - bStart;
  const out = '#29090b';
  const mainRed = isBack ? '#c92222' : '#dc2626';
  const hiRed = isBack ? '#f87171' : '#fca5a5';
  const shRed = '#7f1d1d';

  // Carved arched handrails & lower lattice bar
  for (let bx = bStart; bx <= bEnd; bx += 6) {
    const u = (bx - bStart) / bSpan;
    const archLift = Math.round(Math.sin(u * Math.PI) * 15);
    const ry = baseRailY - archLift;

    // Upper curved handrail
    rect(ctx, bx, ry - 1, 7, 8, out);
    rect(ctx, bx, ry, 7, 5, mainRed);
    rect(ctx, bx, ry, 7, 2, hiRed);
    // Lower tie-bar
    rect(ctx, bx, ry + 11, 7, 7, out);
    rect(ctx, bx, ry + 12, 7, 4, shRed);
    rect(ctx, bx, ry + 12, 7, 1, mainRed);
    // Vertical carved balusters
    if ((bx - bStart) % 18 === 6) {
      rect(ctx, bx + 1, ry + 5, 4, 8, out);
      rect(ctx, bx + 2, ry + 5, 2, 7, mainRed);
    }
  }

  // 5 Sculpted Vermilion Bridge Posts with Gleaming Brass Giboshi Finials!
  const posts = [544, 589, 634, 679, 724];
  for (const px0 of posts) {
    const u = (px0 - bStart) / bSpan;
    const archLift = Math.round(Math.sin(u * Math.PI) * 15);
    const py = baseRailY - 6 - archLift;

    // Lacquered vermilion square post
    drawBevelPanel(ctx, px0 - 5, py, 10, 34, mainRed, out, 2);
    rect(ctx, px0 - 3, py + 2, 2, 28, hiRed);
    // Brass post collar band
    rect(ctx, px0 - 5, py + 2, 10, 3, '#b45309');
    rect(ctx, px0 - 4, py + 2, 8, 2, '#facc15');
    // Ornate Brass Giboshi onion-dome post finial!
    rect(ctx, px0 - 6, py - 5, 12, 6, out);
    rect(ctx, px0 - 5, py - 4, 10, 4, '#d97706');
    rect(ctx, px0 - 4, py - 4, 6, 2, '#fde047');
    rect(ctx, px0 - 4, py - 9, 8, 5, out);
    rect(ctx, px0 - 3, py - 8, 6, 4, '#f59e0b');
    rect(ctx, px0 - 2, py - 8, 3, 2, '#fef9c3');
    rect(ctx, px0 - 2, py - 12, 4, 4, out);
    rect(ctx, px0 - 1, py - 11, 2, 3, '#fef08a');
  }

  // Twin swaying warm glowing paper lanterns on front entry posts!
  if (!isBack) {
    const sway = Math.round(Math.sin(t * 2.8) * 1.5);
    for (const lx of [544, 724]) {
      drawHiResChochinLantern(ctx, lx + sway, 558, 12, 16, '#dc2626', '#fef08a', skyMode, '#fb923c', true);
    }
  }
}

/** Y-sortable Front Vermilion Railing of the Arched Drum Bridge (drawn at y=303) */
export function drawMapleBridgeFrontRail(
  ctx: CanvasRenderingContext2D,
  rawT: number,
  skyMode: SkyMode
): void {
  const t = Number.isFinite(rawT) ? Math.max(0, rawT) : 0;
  beginHiRes(ctx);
  try {
  drawBridgeRailingHiRes(ctx, 578, false, t, skyMode);
  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// 7. Hand-Crafted 1280×720 Eastern Architecture & Sacred Landmarks
// ============================================================================

/** Landmark 1: Autumn Timber Station + Crimson & Gold Express Carriage (`mapleStation`) */
function drawMapleStation(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
): void {
  // --- A. Gravel Ballast & Timber Railway Tracks (hx: 0..228, hy: 446..472) ---
  rect(ctx, 0, 446, 228, 24, '#362724');
  for (let gx = 4; gx < 224; gx += 6) {
    px(ctx, gx, 449 + (gx % 5), '#574642');
    px(ctx, gx + 2, 464 - (gx % 4), '#4a3a36');
  }
  for (let tx = 6; tx < 220; tx += 16) {
    drawBevelPanel(ctx, tx, 448, 8, 20, '#633c24', '#241209', 1);
  }
  // Twin steel rails with bright specular top rim
  rect(ctx, 0, 451, 226, 4, '#475569');
  rect(ctx, 0, 451, 226, 2, '#cbd5e1');
  rect(ctx, 0, 463, 226, 4, '#334155');
  rect(ctx, 0, 463, 226, 2, '#94a3b8');

  // --- B. Autumn Crimson & Gold Express Carriage (hx: 2..130, hy: 382..454) ---
  // Undercarriage iron bogies & spoked wheels
  rect(ctx, 8, 444, 114, 9, '#1e1b24');
  for (const wx of [24, 52, 86, 112]) {
    fillPixelEllipse(ctx, wx, 451, 7, 7, '#0f172a');
    fillPixelEllipse(ctx, wx, 451, 5, 5, '#475569');
    fillPixelEllipse(ctx, wx, 451, 2, 2, '#facc15');
  }

  // Curved dark-bronze carriage roof with brass vent cowls
  drawBevelPanel(ctx, 4, 382, 122, 10, '#332933', '#140c10', 2);
  rect(ctx, 8, 384, 114, 3, '#5c4d5c');
  for (const vx of [24, 62, 98]) {
    drawBevelPanel(ctx, vx, 376, 12, 7, '#473c47', '#140c10', 1);
  }

  // Lacquered crimson-burgundy timber carriage body + gleaming gold coach trim
  drawBevelPanel(ctx, 2, 390, 126, 56, '#881337', '#1c070c', 2);
  rect(ctx, 4, 392, 122, 4, '#be123c');
  rect(ctx, 4, 424, 122, 6, '#b45309');
  rect(ctx, 4, 425, 122, 3, '#fbbf24');
  rect(ctx, 4, 434, 122, 10, '#660e29');

  // Warm glowing brass-framed passenger windows with subtle shoji/curtain framing
  for (const wx of [16, 48, 80]) {
    drawBevelPanel(ctx, wx, 399, 24, 21, '#fef08a', '#2b130a', 2);
    rect(ctx, wx + 2, 401, 20, 6, '#fffbeb');
    rect(ctx, wx + 2, 414, 20, 4, '#f59e0b');
    // Brass window mullions & crimson side curtains
    rect(ctx, wx + 11, 401, 2, 17, '#78350f');
    rect(ctx, wx + 2, 401, 4, 14, '#be123c');
    rect(ctx, wx + 18, 401, 4, 14, '#be123c');
    if (skyMode !== 'day') {
      drawPixelGlow(ctx, wx + 12, 410, 26, '#fef08a', 0.24, 2);
    }
  }

  // Front locomotive brass lamp & warm headlamp beam
  drawBevelPanel(ctx, 122, 424, 9, 10, '#facc15', '#24110b', 1);
  rect(ctx, 124, 426, 5, 6, '#fffbeb');
  drawPixelGlow(ctx, 130, 429, 28, '#fef08a', skyMode === 'night' ? 0.44 : 0.24, 3);

  // Drifting pixel steam puffs rising gently from the autumn express
  for (let s = 0; s < 4; s++) {
    const p = (t * 0.55 + s * 0.25) % 1;
    const sx = Math.round(108 + p * 26 + Math.sin(t * 2 + s) * 4);
    const sy = Math.round(376 - p * 36);
    const r = Math.round(4 + p * 7);
    ctx.save();
    try {
    ctx.globalAlpha = 0.54 * (1 - p);
    fillPixelEllipse(ctx, sx, sy, r, Math.max(3, Math.round(r * 0.72)), '#fff7ed');
    } finally {
      ctx.restore();
    }
  }

  // --- C. Cedar Timber Platform Deck & Fieldstone Foundation (hx: 30..236, hy: 470..520) ---
  drawFieldstoneWall(ctx, 32, 492, 200, 22, '#7d7574', '#241d1f', 18, 12, 19, true);
  drawWoodPlanks(ctx, 30, 470, 204, 24, '#87512b', '#241209', false, 6, 33);
  // Cedar steps with wooden cheek stringers, overhanging sunlit treads & deep shadow risers
  const stepOut = '#241209';
  // Soft ground shadow cast onto flagstones beneath bottom step
  ctx.save();
  try {
  ctx.globalAlpha = 0.34;
  rect(ctx, 114, 517, 74, 5, '#140a05');
  } finally {
    ctx.restore();
  }

  // Three stepped cedar stair treads & deeply recessed dark risers
  const stationSteps: readonly [number, number, number, string][] = [
    [124, 486, 52, '#8f572e'],
    [122, 496, 56, '#9c6135'],
    [120, 506, 60, '#ab6d3f'],
  ];
  for (let si = 0; si < stationSteps.length; si++) {
    const [sx, sy, sw, treadCol] = stationSteps[si]!;
    const treadHi = shadeHex(treadCol, 0.24);
    const treadLip = shadeHex(treadCol, -0.18);
    const riserCol = shadeHex(treadCol, -0.44);
    const riserDeep = shadeHex(treadCol, -0.58);
    // Crisp dark outline housing tread + riser
    rect(ctx, sx - 1, sy, sw + 2, 11, stepOut);
    // Sunlit top cedar tread plank (4px) + woodgrain & nail studs
    rect(ctx, sx, sy + 1, sw, 4, treadCol);
    rect(ctx, sx + 1, sy + 1, sw - 2, 1, treadHi);
    rect(ctx, sx, sy + 4, sw, 1, treadLip);
    rect(ctx, sx + 10 + si * 4, sy + 2, 14, 1, treadLip);
    px(ctx, sx + 4, sy + 2, stepOut);
    px(ctx, sx + sw - 5, sy + 2, stepOut);
    // Deep shadow riser beneath overhanging tread nosing (5px)
    rect(ctx, sx + 1, sy + 5, sw - 2, 5, riserCol);
    rect(ctx, sx + 1, sy + 5, sw - 2, 2, riserDeep);
  }

  // Flanking carved cedar wooden cheek stringers & iron corner brackets
  for (const side of [-1, 1]) {
    for (let si = 0; si < 3; si++) {
      const sy = 484 + si * 10;
      const sx = side < 0 ? 116 - si * 2 : 176 + si * 2;
      drawBevelPanel(ctx, sx, sy, 8, 12, '#693a1d', stepOut, 1);
      rect(ctx, sx + 1, sy + 1, 6, 2, '#9c5f35');
      // Small wrought-iron fastener stud on outer cheek stringer
      px(ctx, sx + 3, sy + 6, '#1f1714');
      px(ctx, sx + 4, sy + 6, '#94a3b8');
    }
  }
  // Stray fallen maple leaf resting on the bottom cedar step
  drawHiResMapleLeaf(ctx, 134, 508, '#ea580c', '#fed7aa', 1, 1);

  // --- D. Traditional Timber Shelter Frame, Curved Kawara Roof & Hanging Lantern ---
  // Back timber lattice windbreak screen
  drawWoodPlanks(ctx, 124, 394, 92, 78, '#66381e', '#241209', true, 12, 51);
  // Warm station noticeboard & glowing autumn timetable lantern box
  drawBevelPanel(ctx, 140, 412, 34, 24, '#fef3c7', '#241209', 2);
  rect(ctx, 144, 417, 14, 3, '#b91c1c');
  rect(ctx, 144, 423, 24, 2, '#78350f');
  rect(ctx, 144, 428, 20, 2, '#78350f');
  drawBevelPanel(ctx, 182, 414, 22, 26, '#fde68a', '#241209', 2);
  rect(ctx, 184, 416, 18, 22, '#fffbeb');
  rect(ctx, 192, 416, 2, 22, '#92400e');
  rect(ctx, 184, 426, 18, 2, '#92400e');

  // Heavy beveled cedar shelter posts & angled knee braces
  drawBevelPanel(ctx, 118, 384, 10, 90, '#592b16', '#1f0d07', 2);
  drawBevelPanel(ctx, 214, 384, 10, 90, '#592b16', '#1f0d07', 2);
  drawPixelLine(ctx, 128, 404, 142, 390, '#4a2312', 4);
  drawPixelLine(ctx, 214, 404, 200, 390, '#4a2312', 4);

  // Sweeping individual Kawara clay tiled shelter roof!
  drawKawaraRoof(ctx, 171, 336, 388, 36, 70, '#3d3547', '#322b3b', '#19141f', '#eab308', 17, 12);

  // Fallen crimson & gold maple leaves perched on the curved roof tiles
  drawHiResMapleLeaf(ctx, 128, 372, '#dc2626', '#fca5a5', 1);
  drawHiResMapleLeaf(ctx, 194, 362, '#f97316', '#fed7aa', 1);
  drawHiResMapleLeaf(ctx, 218, 378, '#f59e0b', '#fef08a', 1);

  // Carved wooden station plaque ("赤枫駅" golden motif)
  drawBevelPanel(ctx, 136, 388, 70, 22, '#3b1c12', '#140805', 2);
  rect(ctx, 138, 390, 66, 2, '#d97706');
  rect(ctx, 138, 406, 66, 2, '#d97706');
  // Crisp golden calligraphy blocks
  rect(ctx, 148, 395, 10, 8, '#fef08a');
  rect(ctx, 151, 397, 4, 4, '#3b1c12');
  rect(ctx, 166, 395, 10, 8, '#fde047');
  rect(ctx, 169, 397, 4, 2, '#3b1c12');
  rect(ctx, 184, 395, 10, 8, '#fef08a');
  rect(ctx, 187, 398, 4, 2, '#3b1c12');

  // Swaying glowing crimson station lantern
  const sw = Math.round(Math.sin(t * 2.5) * 2.5);
  rect(ctx, 220, 386, 2, 12, '#1f1621');
  drawHiResChochinLantern(ctx, 221 + sw, 398, 13, 18, '#dc2626', '#fef08a', skyMode, '#fb923c', true);

  if (hovered) {
    drawPixelGlow(ctx, 132, 428, 92, '#fb923c', 0.22, 3);
  }
}

/** Landmark 2: Taiyaki & Matcha Chalet (`taiyakiStall`) + 72×96 Cached Shiba Chef 「团子丸」 */
function drawTaiyakiMatchaStall(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
): void {
  const sx = 264;
  const sy = 368;
  const stallW = 172;

  // --- A. Fieldstone Foundation Base & Beveled Cedar Timber Frame ---
  drawFieldstoneWall(ctx, sx - 2, sy + 132, stallW + 4, 16, '#78716c', '#1c1917', 16, 12, 61, true);
  drawWoodPlanks(ctx, sx, sy + 28, stallW, 106, '#61331d', '#1c0c06', true, 14, 71);

  // Heavy structural corner cedar columns
  drawBevelPanel(ctx, sx, sy + 26, 12, 108, '#4a2414', '#1c0c06', 2);
  drawBevelPanel(ctx, sx + stallW - 12, sy + 26, 12, 108, '#4a2414', '#1c0c06', 2);

  // --- B. Warm Glowing Shoji Paper Lattice Window Backdrop ---
  const winX = sx + 14;
  const winY = sy + 42;
  const winW = stallW - 28;
  const winH = 56;
  drawBevelPanel(
    ctx,
    winX,
    winY,
    winW,
    winH,
    skyMode === 'night' ? '#fef08a' : '#fde68a',
    '#2e1408',
    2
  );
  rect(ctx, winX + 2, winY + 2, winW - 4, 14, '#fffbeb');
  // Kumiko cedar shoji lattice grid inside warm interior
  for (let gx = winX + 24; gx < winX + winW - 6; gx += 24) {
    rect(ctx, gx, winY + 2, 2, winH - 4, 'rgba(146, 64, 14, 0.34)');
  }
  rect(ctx, winX + 2, winY + 22, winW - 4, 2, 'rgba(146, 64, 14, 0.28)');
  rect(ctx, winX + 2, winY + 40, winW - 4, 2, 'rgba(146, 64, 14, 0.28)');

  // Warm ambient glow spilling out from the cozy taiyaki chalet
  drawPixelGlow(
    ctx,
    sx + stallW / 2,
    winY + winH * 0.5,
    skyMode === 'night' ? 78 : 48,
    '#fbbf24',
    skyMode === 'night' ? 0.32 : 0.16,
    4
  );

  // --- C. EXCLUSIVE NPC #2: 72×96 Offscreen-Cached Shiba Chef 「团子丸」 Behind Griddle! ---
  ctx.save();
  try {
  // Clip cleanly at the wooden counter sill so 团子丸 stands authentically behind the griddle
  ctx.beginPath();
  ctx.rect(winX + 2, winY - 12, winW - 4, winH + 10);
  ctx.clip();
  drawCachedShibaChefHiRes(ctx, sx + 86, sy + 114, t);
  } finally {
    ctx.restore();
  }

  // --- D. Lower Wainscot Cedar Paneling + Serving Counter Sill ---
  drawWoodPlanks(ctx, sx + 12, sy + 102, stallW - 24, 30, '#783f22', '#210e06', false, 8, 79);
  // Decorative carved wood panel slats on front apron
  for (let px0 = sx + 22; px0 < sx + stallW - 22; px0 += 20) {
    rect(ctx, px0, sy + 106, 2, 22, '#451f0e');
  }
  // Thick polished hinoki/cedar serving counter ledge
  drawBevelPanel(ctx, sx + 6, sy + 94, stallW - 12, 12, '#9a4f22', '#210e06', 2);
  rect(ctx, sx + 8, sy + 96, stallW - 16, 3, '#d98445');

  // --- E. Sizzling Cast-Iron Taiyaki Mold Griddle & Stacked Matcha Bowls! ---
  // Glowing charcoal firebox beneath griddle
  drawBevelPanel(ctx, sx + 18, sy + 82, 50, 14, '#334155', '#0f172a', 2);
  rect(ctx, sx + 22, sy + 91, 42, 3, '#ea580c');
  rect(ctx, sx + 28, sy + 91, 30, 2, '#facc15');
  // 3 Crisp Golden Fish-Shaped Taiyaki Cakes Sizzling on Iron Griddle!
  for (let tk = 0; tk < 3; tk++) {
    const tx = sx + 23 + tk * 14;
    const ty = sy + 84;
    rect(ctx, tx, ty, 11, 6, '#92400e');
    rect(ctx, tx + 1, ty + 1, 8, 4, '#d97706');
    rect(ctx, tx + 2, ty + 1, 5, 2, '#fbbf24');
    // Fish tail notch & eye dot
    rect(ctx, tx + 9, ty, 2, 2, '#d97706');
    rect(ctx, tx + 9, ty + 4, 2, 2, '#d97706');
    px(ctx, tx + 2, ty + 2, '#451a03');
  }

  // Stacked Ceramic Matcha Bowls (Chawan) + Bamboo Whisk (Chasen) on right of counter!
  // Stack of 2 ceramic bowls
  drawBevelPanel(ctx, sx + 114, sy + 84, 16, 11, '#292524', '#0c0a09', 1);
  rect(ctx, sx + 116, sy + 86, 12, 3, '#57534e');
  drawBevelPanel(ctx, sx + 122, sy + 82, 18, 12, '#1e293b', '#090d16', 1);
  // Vibrant whipped Uji matcha green foam!
  rect(ctx, sx + 124, sy + 82, 14, 4, '#22c55e');
  rect(ctx, sx + 126, sy + 82, 8, 2, '#86efac');
  // Golden bamboo chasen whisk standing beside bowl
  rect(ctx, sx + 144, sy + 80, 6, 14, '#78350f');
  rect(ctx, sx + 145, sy + 81, 4, 12, '#fcd34d');
  rect(ctx, sx + 146, sy + 83, 1, 6, '#b45309');
  rect(ctx, sx + 148, sy + 83, 1, 6, '#b45309');

  // Fragrant rising pixel steam curls from sizzling taiyaki & hot matcha!
  for (let st = 0; st < 5; st++) {
    const sp = (t * 0.9 + st * 0.2) % 1;
    const stx = Math.round(sx + 28 + (st % 3) * 14 + Math.sin(t * 3.8 + st * 2) * 4);
    const sty = Math.round(sy + 78 - sp * 32);
    ctx.save();
    try {
    ctx.globalAlpha = 0.72 * (1 - sp);
    rect(ctx, stx, sty, 4, 4, '#fffbeb');
    rect(ctx, stx + 2, sty - 3, 3, 3, '#ffffff');
    } finally {
      ctx.restore();
    }
  }
  for (let st = 0; st < 2; st++) {
    const sp = (t * 0.78 + st * 0.5) % 1;
    const stx = Math.round(sx + 130 + Math.cos(t * 3.2 + st * 2) * 3);
    const sty = Math.round(sy + 78 - sp * 26);
    ctx.save();
    try {
    ctx.globalAlpha = 0.7 * (1 - sp);
    rect(ctx, stx, sty, 3, 3, '#ffffff');
    } finally {
      ctx.restore();
    }
  }

  // --- F. 5 Fluttering Crimson Noren Curtains with White Fox-Crest Emblems! ---
  for (let n = 0; n < 5; n++) {
    const nx = sx + 14 + n * 30;
    const sway = Math.round(Math.sin(t * 3.0 + n * 0.75) * 2.2);
    const nw = 26;
    const nh = 22;
    const ny = sy + 28;
    // Hanging bamboo rod & cloth panel
    rect(ctx, nx - 1 + Math.round(sway * 0.3), ny, nw + 2, nh + 2, '#3b090c');
    rect(ctx, nx + Math.round(sway * 0.3), ny + 1, nw, nh, '#b91c1c');
    rect(ctx, nx + 2 + Math.round(sway * 0.3), ny + 1, nw - 4, nh - 3, '#dc2626');
    rect(ctx, nx + 2 + Math.round(sway * 0.3), ny + 1, nw - 4, 2, '#f87171');
    // Crisp white circular fox-crest / maple emblem on each noren panel!
    const ecx = nx + Math.floor(nw / 2) + Math.round(sway * 0.45);
    const ecy = ny + 11;
    fillPixelEllipse(ctx, ecx, ecy, 6, 5, '#fef3c7');
    // Tiny crimson fox-mask ears & emblem inside crest
    rect(ctx, ecx - 3, ecy - 2, 2, 2, '#dc2626');
    rect(ctx, ecx + 1, ecy - 2, 2, 2, '#dc2626');
    rect(ctx, ecx - 2, ecy, 4, 3, '#dc2626');
    px(ctx, ecx, ecy + 1, '#fef3c7');
  }
  // Noren bamboo suspension rod
  rect(ctx, sx + 10, sy + 26, stallW - 20, 4, '#24110b');
  rect(ctx, sx + 12, sy + 27, stallW - 24, 2, '#a16207');

  // --- G. Sweeping Individual Kawara Tiled Chalet Roof! ---
  drawKawaraRoof(
    ctx,
    sx + stallW / 2,
    sy - 16,
    sy + 30,
    54,
    98,
    '#452b3d',
    '#362030',
    '#1a0f18',
    '#f59e0b',
    43,
    14
  );
  // Fallen autumn leaves perched on roof eaves
  drawHiResMapleLeaf(ctx, sx + 24, sy + 14, '#ef4444', '#fca5a5', 1);
  drawHiResMapleLeaf(ctx, sx + 136, sy + 10, '#f59e0b', '#fef08a', 1);

  // Swaying glowing crimson corner lanterns
  for (let side = 0; side < 2; side++) {
    const ax = side === 0 ? sx - 2 : sx + stallW + 2;
    const sw = Math.round(Math.sin(t * 2.7 + side * 1.6) * 2.5);
    rect(ctx, ax - 1, sy + 28, 2, 10, '#1f1621');
    drawHiResChochinLantern(ctx, ax + sw, sy + 38, 13, 18, '#ef4444', '#fef08a', skyMode, '#fb923c', true);
  }

  // --- H. Side Cedar Tea Table with Green Matcha Teapot & Teacup (hx: 438..478, hy: 492..526) ---
  drawBevelPanel(ctx, 444, 502, 28, 24, '#78350f', '#210e06', 2);
  drawBevelPanel(ctx, 438, 494, 40, 10, '#92400e', '#210e06', 2);
  rect(ctx, 440, 496, 36, 2, '#d97706');
  // Green glazed kyusu teapot + tiny cream teacup
  fillRoundedPixelRect(ctx, 446, 484, 12, 10, 3, '#14532d');
  fillRoundedPixelRect(ctx, 447, 485, 10, 8, 2, '#16a34a');
  rect(ctx, 449, 486, 4, 2, '#86efac');
  rect(ctx, 457, 487, 4, 2, '#15803d'); // side handle
  rect(ctx, 444, 488, 3, 2, '#15803d'); // spout
  rect(ctx, 464, 487, 7, 7, '#292524');
  rect(ctx, 465, 488, 5, 5, '#fef3c7');
  rect(ctx, 466, 488, 3, 2, '#4ade80');

  if (hovered) {
    drawPixelGlow(ctx, sx + stallW / 2, sy + 64, 96, '#f43f5e', 0.22, 3);
  }
}

/** Detailed multi-ribbed rotating pixel Wagasa oil-paper umbrella (1280×720) */
function drawHiResWagasaUmbrella(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  baseCol: string,
  accentCol: string,
  rimCol: string,
  rotAngle: number
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const r = Math.round(radius);

  // Wooden handle extending diagonally down-right behind umbrella
  drawPixelLine(ctx, x, y, x + Math.round(r * 0.7), y + Math.round(r * 1.15), '#3b1b0a', 5);
  drawPixelLine(ctx, x, y, x + Math.round(r * 0.7), y + Math.round(r * 1.15), '#92400e', 3);

  // Dark crisp outer rim outline + scalloped paper canopy
  fillPixelEllipse(ctx, x, y, r + 2, r + 2, '#24110b');
  fillPixelEllipse(ctx, x, y, r, r, baseCol);
  fillPixelEllipse(ctx, x - 2, y - 2, Math.round(r * 0.85), Math.round(r * 0.85), shadeHex(baseCol, 0.14));

  // Decorative accent petal wedges & 12 rotating fine bamboo spoke ribs!
  const spokes = 12;
  for (let i = 0; i < spokes; i++) {
    const a = rotAngle + (i / spokes) * Math.PI * 2;
    const nx = x + Math.round(Math.cos(a) * (r - 1));
    const ny = y + Math.round(Math.sin(a) * (r - 1));
    if (i % 2 === 0) {
      const mx = x + Math.round(Math.cos(a + 0.24) * (r * 0.62));
      const my = y + Math.round(Math.sin(a + 0.24) * (r * 0.62));
      fillPixelEllipse(ctx, mx, my, Math.max(3, Math.round(r * 0.22)), Math.max(3, Math.round(r * 0.22)), accentCol);
    }
    drawPixelLine(ctx, x, y, nx, ny, rimCol, 1);
  }

  // Outer painted floral ring dots
  for (let i = 0; i < spokes; i++) {
    const a = rotAngle + ((i + 0.5) / spokes) * Math.PI * 2;
    const dx = x + Math.round(Math.cos(a) * (r - 3));
    const dy = y + Math.round(Math.sin(a) * (r - 3));
    rect(ctx, dx - 1, dy - 1, 2, 2, '#fffbeb');
  }

  // Oiled-wood center hub cap (rokuro)
  fillPixelEllipse(ctx, x, y, 5, 5, '#24110b');
  fillPixelEllipse(ctx, x, y, 4, 4, '#fef3c7');
  fillPixelEllipse(ctx, x, y, 2, 2, '#78350f');
}

/** Landmark 3: Umbrella Artisan Booth (`umbrellaStall`) */
function drawUmbrellaArtisanStall(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
): void {
  const ux = 732;
  const uy = 388;
  const bw = 132;

  // Stone paving plinth under booth
  drawFieldstoneWall(ctx, ux, uy + 118, bw, 12, '#78716c', '#1c1917', 16, 10, 103, true);

  // Open cedar timber artisan booth frame & back lattice display wall
  drawWoodPlanks(ctx, ux + 8, uy + 24, bw - 16, 94, '#5e351e', '#1f0d07', true, 16, 107);
  // Cedar structural posts
  drawBevelPanel(ctx, ux + 6, uy + 22, 9, 98, '#4a2414', '#1f0d07', 2);
  drawBevelPanel(ctx, ux + bw - 15, uy + 22, 9, 98, '#4a2414', '#1f0d07', 2);
  // Horizontal bamboo display rack rails
  drawBevelPanel(ctx, ux + 6, uy + 30, bw - 12, 6, '#a16207', '#24110b', 1);
  drawBevelPanel(ctx, ux + 10, uy + 74, bw - 20, 5, '#854d0e', '#24110b', 1);

  // Pitched dark-slate Kawara shingle booth awning roof!
  drawKawaraRoof(ctx, ux + bw / 2, uy - 6, uy + 26, 40, 74, '#3d3345', '#2e2636', '#17121c', '#fb7185', 111, 10);

  // 3 Detailed Multi-Ribbed Rotating Wagasa Oil-Paper Umbrellas!
  drawHiResWagasaUmbrella(ctx, ux + 34, uy + 52, 21, '#dc2626', '#fca5a5', '#fef3c7', t * 0.55);
  drawHiResWagasaUmbrella(ctx, ux + 72, uy + 44, 19, '#f59e0b', '#fef08a', '#fffbeb', -t * 0.45 + 1.2);
  drawHiResWagasaUmbrella(ctx, ux + 104, uy + 62, 20, '#2563eb', '#93c5fd', '#eff6ff', t * 0.62 + 2.4);

  // Artisan Cedar Worktable with Wooden Paint Jars, Brushes & Folded Washi Paper!
  drawBevelPanel(ctx, ux + 16, uy + 92, 74, 28, '#78350f', '#210e06', 2);
  drawBevelPanel(ctx, ux + 12, uy + 88, 82, 8, '#92400e', '#210e06', 2);
  rect(ctx, ux + 14, uy + 90, 78, 2, '#d97706');

  // 3 colorful wooden lacquer paint jars (crimson, gold, indigo)
  const jars: readonly [number, string, string][] = [
    [ux + 20, '#dc2626', '#fca5a5'],
    [ux + 34, '#eab308', '#fef08a'],
    [ux + 48, '#2563eb', '#93c5fd'],
  ];
  for (const [jx, jCol, jHi] of jars) {
    drawBevelPanel(ctx, jx, uy + 79, 10, 10, '#78350f', '#210e06', 1);
    rect(ctx, jx + 1, uy + 79, 8, 4, jCol);
    rect(ctx, jx + 2, uy + 79, 4, 2, jHi);
    // Bamboo brush poking out of paint jar!
    drawPixelLine(ctx, jx + 5, uy + 79, jx + 8, uy + 72, '#a16207', 2);
  }
  // Folded cream washi paper stack on right of worktable
  drawBevelPanel(ctx, ux + 64, uy + 81, 20, 8, '#fef3c7', '#451a03', 1);
  hline(ctx, ux + 66, ux + 82, uy + 84, '#d6c5a0');
  hline(ctx, ux + 66, ux + 82, uy + 86, '#d6c5a0');

  // Hanging rose-crimson paper lantern at booth eave
  const sw = Math.round(Math.sin(t * 2.4) * 2.2);
  rect(ctx, ux + bw - 14, uy + 24, 2, 10, '#24110b');
  drawHiResChochinLantern(ctx, ux + bw - 13 + sw, uy + 34, 12, 16, '#f43f5e', '#fef08a', skyMode, '#fb7185', true);

  if (hovered) {
    drawPixelGlow(ctx, ux + bw / 2, uy + 62, 76, '#fb7185', 0.24, 3);
  }
}

/** Landmark 4: Shrine Ema Wish Rack (`emaRack`) */
function drawEmaPrayerRack(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean,
  emaWishElapsedSec: number | null
): void {
  const cx = 952;
  const baseY = 516;
  const isWishing = emaWishElapsedSec !== null && emaWishElapsedSec >= 0 && emaWishElapsedSec < 2.0;

  // Carved mossy granite stone plinth base
  drawFieldstoneWall(ctx, cx - 54, baseY - 12, 108, 14, '#7d7574', '#1c1917', 22, 10, 127, true);
  drawBevelPanel(ctx, cx - 56, baseY - 16, 112, 6, '#968f8a', '#1c1917', 1);

  // Vermilion-stained cedar shrine posts & 3 horizontal hanging rails
  drawBevelPanel(ctx, cx - 46, baseY - 126, 10, 112, '#8c2318', '#240b09', 2);
  drawBevelPanel(ctx, cx + 36, baseY - 126, 10, 112, '#8c2318', '#240b09', 2);
  rect(ctx, cx - 44, baseY - 124, 2, 108, '#dc2626');
  rect(ctx, cx + 38, baseY - 124, 2, 108, '#dc2626');
  // Top structural beam
  drawBevelPanel(ctx, cx - 52, baseY - 124, 104, 8, '#7c2d12', '#240b09', 2);

  for (const ry of [baseY - 100, baseY - 72, baseY - 44]) {
    drawBevelPanel(ctx, cx - 40, ry, 80, 5, '#5c2406', '#210e06', 1);
  }

  // Carved Cedar-Shingle Shrine Awning Roof with Gold Crest Ridge!
  drawKawaraRoof(
    ctx,
    cx,
    baseY - 154,
    baseY - 118,
    24,
    60,
    '#7f1d1d',
    '#661616',
    '#240808',
    '#facc15',
    137,
    10
  );

  // 3 Rows × 5 Columns of Detailed Hanging Cream Pentagon Ema Prayer Plaques!
  const wishBoost = isWishing ? 2.4 * (1 - (emaWishElapsedSec ?? 0) / 2.0) : 0;
  for (let row = 0; row < 3; row++) {
    const ry = baseY - 94 + row * 28;
    for (let col = 0; col < 5; col++) {
      const ex = cx - 34 + col * 16;
      const flutter = Math.round(
        Math.sin(t * (3.2 + wishBoost * 2.5) + row * 1.4 + col * 0.9) * (1.4 + wishBoost * 1.6)
      );
      const px0 = ex + flutter;
      // Crimson silk hanging cord tied to rail
      rect(ctx, ex + 4, ry - 5, 2, 6, '#ef4444');
      px(ctx, ex + 3, ry - 4, '#dc2626');
      px(ctx, ex + 6, ry - 4, '#dc2626');

      // Pentagon wooden Ema plaque (pointed roof shape!)
      rect(ctx, px0 + 2, ry - 1, 6, 2, '#78350f');
      rect(ctx, px0 + 1, ry, 8, 2, '#78350f');
      rect(ctx, px0 - 1, ry + 2, 12, 14, '#78350f');
      // Warm cream hinoki wood face
      rect(ctx, px0 + 2, ry + 1, 6, 2, '#fef3c7');
      rect(ctx, px0 + 1, ry + 3, 8, 11, '#fef3c7');
      rect(ctx, px0 + 1, ry + 3, 2, 10, '#fffbeb');
      // Painted mini crimson shrine motif + black ink calligraphy strokes!
      rect(ctx, px0 + 3, ry + 4, 4, 2, '#dc2626');
      rect(ctx, px0 + 2, ry + 8, 6, 1, '#451a03');
      rect(ctx, px0 + 3, ry + 10, 4, 1, '#451a03');
      rect(ctx, px0 + 4, ry + 12, 3, 1, '#78350f');
    }
  }

  // Golden wish aura when newly hung or at dusk/night
  if (isWishing || skyMode !== 'day') {
    drawPixelGlow(
      ctx,
      cx,
      baseY - 72,
      isWishing ? 72 : 44,
      '#fde047',
      isWishing ? 0.44 : 0.18,
      3
    );
  }
  if (hovered) {
    drawPixelGlow(ctx, cx, baseY - 74, 72, '#fde047', 0.24, 3);
  }
}

/**
 * Landmark 5: Grand Torii, Mossy Stone Steps & Stone Lanterns (`lanternParadeGate`)
 * - Before Clear (!mapleParadeCleared): Darkened weathered crimson-black Torii timber with fluttering
 *   parchment sealing talismans (`封`), creeping dark indigo-purple spectral mist, 5 eerie bobbing
 *   pale-blue/emerald foxfire wisps (`鬼火`) & sinister dim blood-red flickering lanterns.
 * - After Clear (mapleParadeCleared): Gleaming freshly-lacquered vibrant vermilion Torii with shining
 *   brass-gold caps, clean golden-hemp `shimenawa` + crisp pure-white `shide`, warm joyful golden-amber
 *   festival lanterns & drifting golden maple motes!
 */
function drawLanternParadeToriiGate(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean,
  mapleParadeCleared = false
): void {
  const gx = 1144;
  const baseY = 518;

  // --- A. Mossy Forested Shrine Hill Slope & Distant Secondary Torii ---
  const hillCol = !mapleParadeCleared
    ? '#241322'
    : skyMode === 'night'
      ? '#261421'
      : skyMode === 'sunset'
        ? '#592d27'
        : '#633c2e';
  const hillTop = shadeHex(hillCol, 0.2);
  for (let py0 = 384; py0 <= baseY; py0 += 2) {
    const frac = (py0 - 384) / (baseY - 384);
    const leftX = Math.round(1054 - frac * 24);
    rect(ctx, leftX, py0, HIRES_W - leftX, 2, py0 < 406 ? hillTop : hillCol);
  }
  // Notched pixel mossy tufts on hill slope (zero flat ovals)
  const hillMossMid = mapleParadeCleared ? '#3f632e' : '#1f362e';
  const hillMossDark = shadeHex(hillMossMid, -0.32);
  const hillMossHi = shadeHex(hillMossMid, 0.28);
  for (let i = 0; i < 14; i++) {
    const mx = 1044 + Math.floor(hash2d(i, 151) * 210);
    const my = 402 + Math.floor(hash2d(i, 157) * 96);
    drawPixelMossTuft(ctx, mx, my, 14, 5, hillMossDark, hillMossMid, hillMossHi, i * 17 + 5);
  }

  // Distant smaller secondary Torii arch further up the mystic path (atmospheric depth!)
  const secBase = mapleParadeCleared ? '#dc2626' : '#4a1118';
  const secBeam = mapleParadeCleared ? '#ef4444' : '#58151c';
  const secOut = mapleParadeCleared ? '#2b090b' : '#140407';
  drawBevelPanel(ctx, gx - 32, 344, 8, 62, secBase, secOut, 1);
  drawBevelPanel(ctx, gx + 24, 344, 8, 62, secBase, secOut, 1);
  drawBevelPanel(ctx, gx - 44, 336, 88, 9, secBeam, secOut, 1);
  drawBevelPanel(ctx, gx - 38, 352, 76, 6, secBase, secOut, 1);

  // --- B. Authentic Carved Granite Shrine Staircase (Cheek Walls, Plinths, Mortar Joints & Moss) ---
  const stoneOut = '#1c1917';
  const treadBase = mapleParadeCleared ? '#9a918a' : '#635b69';
  const treadHi = mapleParadeCleared ? '#d6cfc7' : '#8e8696';
  const treadMid = mapleParadeCleared ? '#877f78' : '#544d59';
  const riserCol = mapleParadeCleared ? '#5c544f' : '#37323d';
  const riserDeep = mapleParadeCleared ? '#3d3733' : '#242029';
  const cheekCap = mapleParadeCleared ? '#aba29b' : '#716878';
  const cheekSide = mapleParadeCleared ? '#6b635d' : '#423c47';
  const stairMossMid = mapleParadeCleared ? '#4d7c3f' : '#1e3a38';
  const stairMossDark = shadeHex(stairMossMid, -0.34);
  const stairMossHi = shadeHex(stairMossMid, 0.28);

  // Draw from top step (st = 7) down to bottom step (st = 0) so cheek walls & treads layer naturally!
  for (let st = 7; st >= 0; st--) {
    const sw = 92 - st * 6;
    const sy = baseY - 8 - st * 12;
    const lx = gx - Math.floor(sw / 2);
    const rx = lx + sw;
    const cheekW = 10;

    // Subtle hillside shadow cast beside cheek walls
    ctx.save();
    try {
    ctx.globalAlpha = 0.28;
    rect(ctx, lx - cheekW - 3, sy + 2, 4, 12, '#120d0c');
    rect(ctx, rx + cheekW - 1, sy + 2, 4, 12, '#120d0c');
    } finally {
      ctx.restore();
    }

    // Flanking carved stone cheek walls / curbs (left & right stepped wing blocks)
    for (const side of [-1, 1]) {
      const cx0 = side < 0 ? lx - cheekW : rx;
      // Outer curb block with mortar seam & sunlit capstone bevel
      rect(ctx, cx0 - 1, sy - 3, cheekW + 2, 16, stoneOut);
      rect(ctx, cx0, sy - 2, cheekW, 4, cheekCap);
      rect(ctx, cx0 + 1, sy - 2, cheekW - 2, 1, treadHi);
      rect(ctx, cx0, sy + 2, cheekW, 10, cheekSide);
      // Inner cheek shadow facing the stair treads
      rect(ctx, side < 0 ? cx0 + cheekW - 2 : cx0, sy + 2, 2, 10, riserDeep);
      // Horizontal stone course mortar notch on cheek wall
      rect(ctx, cx0, sy + 7, cheekW, 1, riserDeep);
    }

    // Main granite step block: sunlit flat tread (5px) + overhanging nosing shadow + deep vertical riser (7px)
    rect(ctx, lx - 1, sy, sw + 2, 13, stoneOut);
    // Sunlit top tread surface
    rect(ctx, lx, sy + 1, sw, 4, treadBase);
    rect(ctx, lx + 1, sy + 1, sw - 2, 2, treadHi);
    rect(ctx, lx, sy + 4, sw, 1, treadMid);
    // Deep vertical shadowed riser with crisp overhanging nosing cast shadow!
    rect(ctx, lx, sy + 5, sw, 7, riserCol);
    rect(ctx, lx, sy + 5, sw, 2, riserDeep);
    // Slight weathered bottom bevel on riser
    rect(ctx, lx + 1, sy + 11, sw - 2, 1, shadeHex(riserCol, -0.18));

    // Staggered carved stone block vertical mortar joints across both tread and riser
    const jointCount = sw >= 74 ? 3 : 2;
    for (let j = 1; j <= jointCount; j++) {
      const jitter = Math.round((hash2d(st * 13 + j, 77) - 0.5) * 6);
      const jx = lx + Math.round((sw * j) / (jointCount + 1)) + jitter;
      if (jx > lx + 4 && jx < rx - 4) {
        rect(ctx, jx, sy + 1, 1, 4, riserCol);
        rect(ctx, jx + 1, sy + 1, 1, 3, treadHi);
        rect(ctx, jx, sy + 5, 2, 7, riserDeep);
      }
    }

    // Subtle chiseled granite grain flecks on tread
    if (st % 2 === 0) {
      rect(ctx, lx + 8, sy + 2, 6, 1, treadMid);
      rect(ctx, rx - 16, sy + 3, 5, 1, riserCol);
    }

    // Creeping notched pixel moss clusters tucked into stair cheek crevices & riser corners
    if (st % 2 === 0) {
      drawPixelMossTuft(ctx, lx + 6, sy + 9, 10, 4, stairMossDark, stairMossMid, stairMossHi, st * 11 + 3);
      rect(ctx, lx - 5, sy - 2, 5, 2, stairMossMid);
      px(ctx, lx - 4, sy - 2, stairMossHi);
    } else {
      drawPixelMossTuft(ctx, rx - 6, sy + 9, 10, 4, stairMossDark, stairMossMid, stairMossHi, st * 11 + 9);
      rect(ctx, rx + 2, sy - 2, 5, 2, stairMossMid);
      px(ctx, rx + 3, sy - 2, stairMossHi);
    }

    // Fallen crimson & amber maple leaves resting naturally in stair corners!
    if (st === 1 || st === 3 || st === 6) {
      const leafX = st === 3 ? rx - 14 : lx + 14 + st * 2;
      drawHiResMapleLeaf(
        ctx,
        leafX,
        sy + 2,
        mapleParadeCleared ? (st === 3 ? '#f59e0b' : '#dc2626') : '#991b1b',
        mapleParadeCleared ? (st === 3 ? '#fef08a' : '#fca5a5') : '#f87171',
        1,
        st % 2 === 0 ? 1 : -1
      );
    }
  }

  // Sculpted Granite Guardian Plinth Blocks anchoring the left & right foot of the shrine staircase!
  for (const side of [-1, 1]) {
    const px0 = side < 0 ? gx - 62 : gx + 46;
    const py0 = baseY - 14;
    // Plinth drop shadow on flagstones
    ctx.save();
    try {
    ctx.globalAlpha = 0.34;
    rect(ctx, px0 - 2, py0 + 18, 20, 4, '#120d0c');
    } finally {
      ctx.restore();
    }
    // Molded pedestal base
    drawBevelPanel(ctx, px0 - 2, py0 + 12, 20, 7, cheekSide, stoneOut, 1);
    // Main carved granite plinth body with recessed decorative frame
    drawBevelPanel(ctx, px0, py0, 16, 14, treadBase, stoneOut, 2);
    rect(ctx, px0 + 3, py0 + 4, 10, 6, riserCol);
    rect(ctx, px0 + 4, py0 + 5, 8, 4, cheekSide);
    // Overhanging beveled plinth capstone
    drawBevelPanel(ctx, px0 - 2, py0 - 4, 20, 5, cheekCap, stoneOut, 1);
    rect(ctx, px0, py0 - 3, 16, 2, treadHi);
    // Tiny moss tuft & fallen maple leaf hugging the plinth foot
    drawPixelMossTuft(ctx, px0 + (side < 0 ? 3 : 13), py0 + 17, 10, 4, stairMossDark, stairMossMid, stairMossHi, side < 0 ? 301 : 307);
    if (side > 0) {
      drawHiResMapleLeaf(ctx, px0 + 6, py0 - 3, '#ea580c', '#fed7aa', 1, 0);
    }
  }

  // Archway interior aura (creeping dark indigo-purple mist & blood-crimson haze when cursed vs warm golden radiance when cleared)
  if (mapleParadeCleared) {
    drawPixelGlow(
      ctx,
      gx,
      420,
      skyMode === 'night' ? 86 : 58,
      '#fbbf24',
      (skyMode === 'night' ? 0.38 : 0.22) + 0.05 * Math.sin(t * 2.4),
      4
    );
  } else {
    drawPixelGlow(
      ctx,
      gx,
      430,
      88,
      '#312e81',
      0.42 + 0.08 * Math.sin(t * 1.9),
      4
    );
    drawPixelGlow(
      ctx,
      gx,
      392,
      54,
      '#991b1b',
      0.24 + 0.08 * Math.sin(t * 4.2),
      3
    );
  }

  // --- C. GRAND LAYERED MYŌJIN TORII GATE (hx = 1044..1244, hy = 236..518) ---
  // Modular HD Cursed vs Purified Torii Sprite (keeps live mossy hill, stone steps & stone lanterns!)
  const hdToriiDrawn = drawModularSpriteBottom(
    ctx,
    'buildings',
    mapleParadeCleared ? 'landmark_torii_purified' : 'landmark_torii_cursed',
    gx,
    498,
    244,
    268
  );
  if (!hdToriiDrawn) {
  const toriiBase = mapleParadeCleared ? '#dc2626' : '#58151c';
  const toriiHi = mapleParadeCleared ? '#f97316' : '#7c1d27';
  const toriiHi2 = mapleParadeCleared ? '#fca5a5' : '#8c2832';
  const toriiSh = mapleParadeCleared ? '#991b1b' : '#2c0910';
  const toriiOut = mapleParadeCleared ? '#2b090b' : '#140306';

  // Heavy dark-granite Nemaki pillar bases
  drawBevelPanel(ctx, gx - 72, baseY - 36, 26, 36, mapleParadeCleared ? '#292524' : '#18151c', '#090707', 2);
  drawBevelPanel(ctx, gx + 46, baseY - 36, 26, 36, mapleParadeCleared ? '#292524' : '#18151c', '#090707', 2);
  rect(ctx, gx - 68, baseY - 32, 6, 28, mapleParadeCleared ? '#57534e' : '#322d3a');
  rect(ctx, gx + 50, baseY - 32, 6, 28, mapleParadeCleared ? '#57534e' : '#322d3a');
  // Brass-gold Nemaki collar trim when purified!
  if (mapleParadeCleared) {
    rect(ctx, gx - 72, baseY - 38, 26, 4, '#d97706');
    rect(ctx, gx - 70, baseY - 38, 22, 2, '#fef08a');
    rect(ctx, gx + 46, baseY - 38, 26, 4, '#d97706');
    rect(ctx, gx + 48, baseY - 38, 22, 2, '#fef08a');
  }

  // Tall twin beveled pillars (hashira)
  drawBevelPanel(ctx, gx - 68, 268, 19, 218, toriiBase, toriiOut, 2);
  drawBevelPanel(ctx, gx + 49, 268, 19, 218, toriiBase, toriiOut, 2);
  // Cylindrical lacquer highlight streaks down pillars
  rect(ctx, gx - 63, 272, 4, 210, toriiHi);
  rect(ctx, gx - 63, 272, 2, 210, toriiHi2);
  rect(ctx, gx + 54, 272, 4, 210, toriiHi);
  rect(ctx, gx + 54, 272, 2, 210, toriiHi2);
  // Deep weathered dark-crimson cracks & soot streaks on cursed pillars!
  if (!mapleParadeCleared) {
    rect(ctx, gx - 54, 274, 4, 208, toriiSh);
    rect(ctx, gx + 63, 274, 4, 208, toriiSh);
    rect(ctx, gx - 65, 344, 13, 3, '#2c0910');
    rect(ctx, gx - 61, 412, 3, 26, '#1c0509');
    rect(ctx, gx + 55, 360, 3, 28, '#1c0509');
    rect(ctx, gx + 52, 434, 12, 3, '#2c0910');
    // Pasted parchment sealing talisman strips slapped directly onto both cursed pillars!
    for (const [tx, ty] of [
      [gx - 66, 378],
      [gx + 52, 388],
    ] as const) {
      rect(ctx, tx - 1, ty - 1, 13, 26, '#291508');
      rect(ctx, tx, ty, 11, 24, '#efe4c6');
      rect(ctx, tx + 1, ty + 1, 9, 22, '#f8efd8');
      // Crimson `封` ink brush glyph on pillar talisman
      rect(ctx, tx + 3, ty + 4, 5, 2, '#b91c1c');
      rect(ctx, tx + 4, ty + 6, 3, 9, '#dc2626');
      rect(ctx, tx + 2, ty + 10, 7, 2, '#b91c1c');
      rect(ctx, tx + 3, ty + 16, 5, 2, '#991b1b');
      rect(ctx, tx + 4, ty + 19, 3, 2, '#dc2626');
    }
  }

  // Pillar top collar rings (daiwa): gleaming brass-gold caps when purified vs tarnished dark iron when cursed
  if (mapleParadeCleared) {
    drawBevelPanel(ctx, gx - 70, 272, 23, 8, '#d97706', '#451a03', 1);
    rect(ctx, gx - 68, 273, 19, 3, '#fef08a');
    drawBevelPanel(ctx, gx + 47, 272, 23, 8, '#d97706', '#451a03', 1);
    rect(ctx, gx + 49, 273, 19, 3, '#fef08a');
  } else {
    drawBevelPanel(ctx, gx - 70, 272, 23, 8, '#140f17', '#090707', 1);
    drawBevelPanel(ctx, gx + 47, 272, 23, 8, '#140f17', '#090707', 1);
  }

  // Lower horizontal Nuki tie-beam with protruding end wedges (kusabi)
  drawBevelPanel(ctx, gx - 88, 294, 176, 15, toriiBase, toriiOut, 2);
  rect(ctx, gx - 84, 296, 168, 3, toriiHi2);
  if (!mapleParadeCleared) {
    rect(ctx, gx - 84, 304, 168, 3, toriiSh);
  }
  if (mapleParadeCleared) {
    // Shining brass-gold beam end-caps!
    drawBevelPanel(ctx, gx - 93, 296, 10, 11, '#d97706', '#451a03', 1);
    rect(ctx, gx - 91, 297, 6, 3, '#fef08a');
    drawBevelPanel(ctx, gx + 83, 296, 10, 11, '#d97706', '#451a03', 1);
    rect(ctx, gx + 85, 297, 6, 3, '#fef08a');
  } else {
    drawBevelPanel(ctx, gx - 92, 297, 8, 9, '#1c1518', '#090707', 1);
    drawBevelPanel(ctx, gx + 84, 297, 8, 9, '#1c1518', '#090707', 1);
  }

  // Center Shrine Tablet (Gakuzuka)
  drawBevelPanel(ctx, gx - 16, 270, 32, 39, '#1c1917', '#090707', 2);
  rect(ctx, gx - 13, 273, 26, 33, mapleParadeCleared ? '#eab308' : '#4a1118');
  rect(ctx, gx - 11, 275, 22, 29, mapleParadeCleared ? '#1f1618' : '#14070b');
  if (mapleParadeCleared) {
    // Gleaming golden shrine calligraphy strokes
    rect(ctx, gx - 3, 279, 6, 4, '#fef08a');
    rect(ctx, gx - 1, 283, 2, 16, '#facc15');
    rect(ctx, gx - 5, 287, 10, 2, '#fef08a');
    rect(ctx, gx - 4, 293, 8, 2, '#fef08a');
    rect(ctx, gx - 6, 299, 12, 2, '#facc15');
  } else {
    // Eerie crimson sealed calligraphy strokes
    rect(ctx, gx - 3, 279, 6, 4, '#f87171');
    rect(ctx, gx - 1, 283, 2, 16, '#dc2626');
    rect(ctx, gx - 5, 287, 10, 2, '#ef4444');
    rect(ctx, gx - 4, 293, 8, 2, '#ef4444');
    rect(ctx, gx - 6, 299, 12, 2, '#b91c1c');
  }

  // Sweeping Curved Upturned Upper Kasagi Crossbeam with Cap!
  const kHalfW = 104;
  for (let dx = -kHalfW; dx <= kHalfW; dx += 2) {
    const u = Math.abs(dx) / kHalfW;
    const lift = Math.round(u * u * 18);
    const topY = 258 - lift;
    // Top cap (kasagi) + shining brass-gold upturned wing caps when purified!
    if (mapleParadeCleared && u > 0.86) {
      rect(ctx, gx + dx, topY - 2, 2, 12, '#92400e');
      rect(ctx, gx + dx, topY, 2, 7, '#facc15');
      rect(ctx, gx + dx, topY, 2, 3, '#fef9c3');
    } else {
      rect(ctx, gx + dx, topY - 2, 2, 12, mapleParadeCleared ? '#1c1520' : '#0d0912');
      rect(ctx, gx + dx, topY, 2, 5, mapleParadeCleared ? '#3b3042' : '#241a2e');
      if (u > 0.78) {
        rect(ctx, gx + dx, topY, 2, 2, mapleParadeCleared ? '#facc15' : '#433552');
      }
    }
    // Lower shimaki beam following exact curve
    const redW = u < 0.94 ? 14 : 10;
    rect(ctx, gx + dx, topY + 10, 2, redW, toriiOut);
    rect(ctx, gx + dx, topY + 11, 2, redW - 3, toriiBase);
    rect(ctx, gx + dx, topY + 11, 2, 3, toriiHi);
  }

  // --- D. Crossbeam Adornments: Sealing Talismans (`封`) when Cursed vs Golden Shimenawa + White Shide when Cleared ---
  const ropeSpan = 54;
  if (mapleParadeCleared) {
    // Clean Braided Golden-Hemp Sacred Shimenawa Rope!
    for (let dx = -ropeSpan; dx <= ropeSpan; dx += 3) {
      const u = dx / ropeSpan;
      const sag = Math.round((1 - u * u) * 18);
      const thick = Math.max(4, Math.round(9 - Math.abs(u) * 4));
      const ry = 312 + sag;
      rect(ctx, gx + dx, ry - 1, 4, thick + 2, '#5c2d08');
      rect(ctx, gx + dx, ry, 4, thick, '#ca8a04');
      const twist = (Math.floor((dx + ropeSpan) / 3) % 2) * 2;
      rect(ctx, gx + dx, ry + twist, 3, 2, '#fde047');
      px(ctx, gx + dx + 1, ry + twist, '#fef9c3');
    }
    // 4 Fluttering Crisp Pure-White Zigzag Shide Paper Streamers!
    for (let s = 0; s < 4; s++) {
      const sx = gx - 30 + s * 20;
      const sy = 324 + (s === 1 || s === 2 ? 6 : 0);
      const sw = Math.round(Math.sin(t * 3.8 + s * 1.1) * 2.5);
      rect(ctx, sx - 1 + Math.round(sw * 0.3), sy, 7, 7, '#94a3b8');
      rect(ctx, sx + Math.round(sw * 0.3), sy, 5, 6, '#ffffff');
      rect(ctx, sx + 2 + Math.round(sw * 0.7), sy + 6, 7, 7, '#94a3b8');
      rect(ctx, sx + 3 + Math.round(sw * 0.7), sy + 6, 5, 6, '#ffffff');
      rect(ctx, sx + sw, sy + 12, 7, 7, '#94a3b8');
      rect(ctx, sx + 1 + sw, sy + 12, 5, 6, '#f8fafc');
    }
  } else {
    // Frayed weathered dark cord strung under cursed crossbeam
    for (let dx = -ropeSpan; dx <= ropeSpan; dx += 3) {
      const u = dx / ropeSpan;
      const sag = Math.round((1 - u * u) * 15);
      const ry = 310 + sag;
      rect(ctx, gx + dx, ry, 4, 4, '#241815');
      rect(ctx, gx + dx, ry + 1, 3, 2, '#4a3730');
    }
    // 5 Fluttering Pale Parchment Sealing Talismans (`封`) Hanging Under the Crossbeam!
    for (let s = 0; s < 5; s++) {
      const tx = gx - 42 + s * 20;
      const u = (tx - gx) / ropeSpan;
      const ty = 313 + Math.round((1 - u * u) * 15);
      const flutter = Math.round(Math.sin(t * 4.6 + s * 1.25) * 3.2);
      // Hanging cord knot
      rect(ctx, tx + 3, ty - 2, 2, 4, '#291508');
      // Fluttering two-segment parchment paper strip
      const topX = tx + Math.round(flutter * 0.35);
      const botX = tx + flutter;
      rect(ctx, topX - 1, ty + 1, 10, 14, '#362115');
      rect(ctx, topX, ty + 2, 8, 12, '#efe3c2');
      rect(ctx, botX - 1, ty + 14, 10, 13, '#362115');
      rect(ctx, botX, ty + 14, 8, 11, '#e5d3a8');
      // Crimson `封` talisman seal stamp & brush strokes
      rect(ctx, topX + 2, ty + 4, 4, 2, '#b91c1c');
      rect(ctx, topX + 3, ty + 6, 2, 7, '#dc2626');
      rect(ctx, topX + 1, ty + 9, 6, 2, '#dc2626');
      rect(ctx, botX + 2, ty + 16, 4, 2, '#b91c1c');
      rect(ctx, botX + 3, ty + 19, 2, 4, '#991b1b');
    }
  }
  }

  // --- E. Twin Carved Stone Tōrō Lanterns & Swaying Torii Chōchin Lanterns ---
  drawHiResStoneToro(ctx, gx - 88, baseY - 2, 0.92, t, skyMode, 21, !mapleParadeCleared);
  drawHiResStoneToro(ctx, gx + 88, baseY - 2, 0.92, t, skyMode, 37, !mapleParadeCleared);

  for (const side of [-1, 1]) {
    const ax = gx + side * 74;
    const sw = Math.round(Math.sin(t * 2.5 + side) * 2.6);
    rect(ctx, ax - 1, 309, 2, 14, '#1f1621');
    if (mapleParadeCleared) {
      // Warm joyful golden-amber festival lanterns!
      drawHiResChochinLantern(ctx, ax + sw, 323, 15, 20, '#ea580c', '#fef08a', skyMode, '#fbbf24', true);
    } else {
      // Sinister dim blood-red flickering lanterns!
      const redFlick = Math.sin(t * 10.5 + side * 2.1) > -0.45;
      drawHiResChochinLantern(
        ctx,
        ax + sw,
        323,
        15,
        20,
        '#7f1d1d',
        redFlick ? '#ef4444' : '#991b1b',
        skyMode,
        '#ef4444',
        true
      );
    }
  }

  // --- F. Before Clear: Creeping Dark Indigo-Purple Spectral Mist + 5 Eerie Foxfire Wisps (`鬼火`) ---
  //        After Clear: Drifting Golden Maple Motes & Joyful Golden Sparkles (ZERO mist, ZERO wisps!)
  if (!mapleParadeCleared) {
    // Creeping dark indigo-purple spectral mist pooling beneath the torii arch & steps
    for (let m = 0; m < 10; m++) {
      const drift = Math.sin(t * (0.65 + (m % 3) * 0.22) + m * 1.35) * 18;
      const mx = gx - 96 + m * 22 + drift;
      const my = baseY - 8 - (m % 3) * 11;
      const rx = 28 + (m % 4) * 10;
      const ry = 8 + (m % 2) * 4;
      ctx.save();
      try {
      ctx.globalAlpha = m % 2 === 0 ? 0.36 : 0.28;
      fillPixelEllipse(ctx, mx, my, rx, ry, m % 3 === 0 ? '#312e81' : m % 3 === 1 ? '#1e1b4b' : '#4c1d95');
      } finally {
        ctx.restore();
      }
    }

    // 5 Eerie Bobbing Pale-Blue / Emerald Foxfire Wisps (`鬼火`) hovering around Torii pillars & stone tōrō!
    const wisps: readonly { ox: number; oy: number; phase: number; emerald: boolean }[] = [
      { ox: gx - 88, oy: 438, phase: 0.2, emerald: true },
      { ox: gx - 54, oy: 368, phase: 1.5, emerald: false },
      { ox: gx + 4, oy: 394, phase: 2.8, emerald: true },
      { ox: gx + 58, oy: 356, phase: 4.1, emerald: false },
      { ox: gx + 92, oy: 444, phase: 5.3, emerald: true },
    ];
    for (const w of wisps) {
      const wx = Math.round(w.ox + Math.sin(t * 1.45 + w.phase) * 10);
      const wy = Math.round(w.oy + Math.cos(t * 2.2 + w.phase) * 9);
      const pulse = 0.65 + 0.35 * Math.sin(t * 5.2 + w.phase * 2);
      const outerCol = w.emerald ? '#34d399' : '#38bdf8';
      const midCol = w.emerald ? '#a7f3d0' : '#bae6fd';
      drawPixelGlow(ctx, wx, wy, Math.round(20 * pulse), outerCol, 0.42 * pulse, 3);
      // Tapered floating ghost-flame droplet silhouette (pixel-crisp!)
      const tipSway = Math.round(Math.sin(t * 7.5 + w.phase) * 1.8);
      fillPixelEllipse(ctx, wx, wy, 5, 6, outerCol);
      fillPixelEllipse(ctx, wx, wy, 3, 4, midCol);
      rect(ctx, wx - 1 + tipSway, wy - 9, 3, 4, outerCol);
      rect(ctx, wx + tipSway, wy - 12, 2, 3, midCol);
      rect(ctx, wx - 1, wy - 1, 2, 3, '#ecfeff');
    }
  } else {
    // Drifting golden maple motes & joyful shrine sparkles around the purified Grand Torii!
    for (let f = 0; f < 12; f++) {
      const ang = t * (0.75 + (f % 3) * 0.25) + f * 1.05;
      const fx = Math.round(gx + Math.cos(ang) * (38 + (f % 4) * 18));
      const fy = Math.round(372 + Math.sin(ang * 1.3 + f) * 56);
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 3.8 + f * 2.1));
      if (f % 3 === 0) {
        drawHiResMapleLeaf(ctx, fx, fy, '#f59e0b', '#fef08a', 1, Math.sin(t * 3 + f));
      } else {
        drawPixelGlow(ctx, fx, fy, 11, '#fde047', 0.44 * pulse, 2);
        ctx.save();
        try {
        ctx.globalAlpha = pulse;
        rect(ctx, fx - 1, fy - 1, 3, 3, '#fef9c3');
        } finally {
          ctx.restore();
        }
      }
    }
  }

  if (hovered) {
    drawPixelGlow(ctx, gx, 374, 112, mapleParadeCleared ? '#fbbf24' : '#ef4444', 0.24, 3);
  }
}

/** Overhead Swaying Crimson Paper Lantern Garlands Spanning the Ancient Lane */
function drawLanternGarlands(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode): void {
  const spans: readonly { x1: number; y1: number; x2: number; y2: number; count: number; sag: number }[] = [
    { x1: 224, y1: 384, x2: 274, y2: 392, count: 2, sag: 12 },
    { x1: 438, y1: 394, x2: 544, y2: 504, count: 4, sag: 20 },
    { x1: 724, y1: 504, x2: 900, y2: 392, count: 4, sag: 20 },
    { x1: 998, y1: 384, x2: 1072, y2: 316, count: 3, sag: 16 },
  ];

  for (let s = 0; s < spans.length; s++) {
    const sp = spans[s]!;
    const midX = (sp.x1 + sp.x2) / 2;
    const midY = (sp.y1 + sp.y2) / 2 + sp.sag;

    // Crisp pixel catenary cord (segmented integer Bresenham lines — zero anti-aliased strokes)
    const segs = 12;
    let prevX = sp.x1;
    let prevY = sp.y1;
    for (let k = 1; k <= segs; k++) {
      const u = k / segs;
      const inv = 1 - u;
      const nx = inv * inv * sp.x1 + 2 * inv * u * midX + u * u * sp.x2;
      const ny = inv * inv * sp.y1 + 2 * inv * u * midY + u * u * sp.y2;
      drawPixelLine(ctx, prevX, prevY, nx, ny, '#291512', 2);
      prevX = nx;
      prevY = ny;
    }

    for (let i = 1; i <= sp.count; i++) {
      const u = i / (sp.count + 1);
      const inv = 1 - u;
      const lx = inv * inv * sp.x1 + 2 * inv * u * midX + u * u * sp.x2;
      const ly = inv * inv * sp.y1 + 2 * inv * u * midY + u * u * sp.y2;
      const sway = Math.round(Math.sin(t * 2.6 + s * 1.5 + i * 0.9) * 2.0);
      drawHiResChochinLantern(ctx, lx + sway, ly + 2, 10, 14, '#dc2626', '#fef08a', skyMode, '#fb923c', false);
    }
  }
}

// ============================================================================
// 8. TRUE 72×96 OFFSCREEN-CACHED KOI-DENSITY MAPLE TOWN NPCs (ZERO BOXY HEADS!)
//    5-tone hue-shifted ramps + sculpted species anatomy + crisp 1px #21130d outline
//    1) 赤狐巫女「绯樱」 (Fox Miko with chihaya, hakama & golden kagura bell wand)
//    2) 柴犬鲷鱼烧师傅「团子丸」 (Shiba Inu with hachimaki headband & crimson happi)
//    3) 浣熊纸伞匠「油纸君」 (Masked Raccoon with striped tail, samue apron & brush)
// ============================================================================

const NPC_SPRITE_W = 72;
const NPC_SPRITE_H = 96;
const NPC_WORLD_W = 36;
const NPC_WORLD_H = 48;
const NPC_OUTLINE = '#21130d';

const mapleNpcSpriteCache = new Map<string, HTMLCanvasElement>();

function releaseMapleNpcCachePrefix(prefix: string): void {
  if (mapleNpcSpriteCache.size === 0) return;
  for (const [k, canvas] of mapleNpcSpriteCache) {
    if (k.startsWith(prefix)) {
      canvas.width = 0;
      canvas.height = 0;
      mapleNpcSpriteCache.delete(k);
    }
  }
}

interface ColorRamp {
  hi2: string;
  hi: string;
  base: string;
  sh: string;
  sh2: string;
}

function rgbToHex(r: number, g: number, b: number): string {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${cl(r).toString(16).padStart(2, '0')}${cl(g).toString(16).padStart(2, '0')}${cl(b).toString(16).padStart(2, '0')}`;
}

function makeRamp(hex: string): ColorRamp {
  const [r, g, b] = hexToRgb(hex);
  const lift = (f: number, warm: number) =>
    rgbToHex(
      r + (255 - r) * f + warm,
      g + (255 - g) * f + warm * 0.4,
      b + (255 - b) * (f * 0.88)
    );
  const drop = (f: number, cool: number) =>
    rgbToHex(
      r * (1 - f) - cool * 0.5,
      g * (1 - f) - cool * 0.2,
      b * (1 - f) + cool * 0.7
    );
  return {
    hi2: lift(0.42, 6),
    hi: lift(0.22, 4),
    base: hex,
    sh: drop(0.22, 7),
    sh2: drop(0.42, 11),
  };
}

function fillSculptedShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yTop: number,
  yBot: number,
  halfWidthFn: (t: number) => number,
  ramp: ColorRamp,
  options?: { highlightRows?: number; shadowRows?: number; rimLeftHi?: boolean }
): void {
  const h = Math.max(1, yBot - yTop);
  const hiRows = options?.highlightRows ?? 3;
  const shRows = options?.shadowRows ?? 3;
  const rimLeftHi = options?.rimLeftHi ?? true;

  for (let y = yTop; y <= yBot; y++) {
    const t = (y - yTop) / h;
    const hw = Math.round(halfWidthFn(t));
    if (hw <= 0) continue;
    const lx = cx - hw;
    const rx = cx + hw - 1;
    hline(ctx, lx, rx, y, ramp.base);
    if (y - yTop < hiRows && hw >= 3) {
      const inset = y === yTop ? 1 : 2;
      hline(ctx, lx + inset, rx - inset - 1, y, y === yTop ? ramp.hi2 : ramp.hi);
    }
    if (rimLeftHi && hw >= 4 && t > 0.12 && t < 0.78) {
      px(ctx, lx + 1, y, ramp.hi);
    }
    if (hw >= 4 && t > 0.14) {
      px(ctx, rx, y, ramp.sh);
      if (hw >= 7 && t > 0.28) px(ctx, rx - 1, y, ramp.sh);
    }
    if (yBot - y < shRows && hw >= 2) {
      const col = y === yBot ? ramp.sh2 : ramp.sh;
      hline(ctx, lx + 1, rx - 1, y, col);
    }
  }
}

function applyPixelOutline(src: HTMLCanvasElement, outlineHex = NPC_OUTLINE): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    src.width = 0;
    src.height = 0;
    return null;
  }
  const w = src.width;
  const h = src.height;
  if (w <= 0 || h <= 0) {
    src.width = 0;
    src.height = 0;
    return null;
  }
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  const sCtx = src.getContext('2d');
  if (!oCtx || !sCtx) {
    out.width = 0;
    out.height = 0;
    src.width = 0;
    src.height = 0;
    return null;
  }
  let sData: Uint8ClampedArray;
  try {
    sData = sCtx.getImageData(0, 0, w, h).data;
  } catch {
    out.width = 0;
    out.height = 0;
    src.width = 0;
    src.height = 0;
    return null;
  }
  const [or, og, ob] = hexToRgb(outlineHex);
  const dImg = oCtx.createImageData(w, h);
  const dData = dImg.data;

  const isOpaque = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return (sData[(y * w + x) * 4 + 3] ?? 0) > 128;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (isOpaque(x, y)) {
        dData[i] = sData[i]!;
        dData[i + 1] = sData[i + 1]!;
        dData[i + 2] = sData[i + 2]!;
        dData[i + 3] = sData[i + 3]!;
      } else if (
        isOpaque(x - 1, y) ||
        isOpaque(x + 1, y) ||
        isOpaque(x, y - 1) ||
        isOpaque(x, y + 1)
      ) {
        dData[i] = or;
        dData[i + 1] = og;
        dData[i + 2] = ob;
        dData[i + 3] = 255;
      }
    }
  }
  oCtx.putImageData(dImg, 0, 0);
  src.width = 0;
  src.height = 0;
  return out;
}

function createRawSpriteCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const raw = document.createElement('canvas');
  raw.width = NPC_SPRITE_W;
  raw.height = NPC_SPRITE_H;
  const c = raw.getContext('2d');
  if (!c) {
    raw.width = 0;
    raw.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;
  return [raw, c];
}

/**
 * NPC #1 Sprite Builder (72×96): 赤狐巫女「绯樱」
 * Sculpted red fox head, cream cheeks, fluffy white-tipped fox tail, crisp white chihaya top,
 * pleated crimson hakama & shimmering golden kagura bell wand!
 */
function buildFoxMikoSprite(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const key = `maple_foxmiko72_f${frame}_${blink ? 'b' : 'o'}`;
  const cached = mapleNpcSpriteCache.get(key);
  if (cached) return cached;

  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const tailSway = frame === 1 ? -2 : 1;
  const wandLift = frame === 1 ? -2 : 0;

  const fur = makeRamp('#e04f1b');
  const cream = makeRamp('#fff7ed');
  const chihaya = makeRamp('#f8fafc');
  const hakama = makeRamp('#dc2626');
  const gold = makeRamp('#f59e0b');

  // 1. Lush swirling white-tipped crimson-orange fox tail behind hakama!
  const ty = 67 + bobY + tailSway;
  fillPixelEllipse(c, cx - 14, 70 + bobY, 10, 6, fur.sh);
  fillPixelEllipse(c, cx - 21, ty - 2, 11, 7, fur.base);
  fillPixelEllipse(c, cx - 19, ty - 6, 8, 4, fur.hi);
  rect(c, cx - 22, ty - 8, 6, 2, fur.hi2);
  fillPixelEllipse(c, cx - 27, ty - 6, 5, 6, cream.base);
  fillPixelEllipse(c, cx - 29, ty - 9, 4, 3, '#ffffff');
  rect(c, cx - 23, ty - 8, 3, 2, cream.base);
  rect(c, cx - 23, ty - 4, 3, 2, cream.sh);

  // 2. White tabi socks & crimson-strap wooden shrine zōri sandals
  for (const lx of [cx - 7, cx + 2]) {
    rect(c, lx, 83, 6, 4, '#ffffff');
    rect(c, lx + 1, 86, 4, 1, '#e2e8f0');
    rect(c, lx - 1, 87, 8, 3, '#d6b98c');
    hline(c, lx - 1, lx + 6, 89, '#78350f');
    rect(c, lx + 2, 85, 3, 2, '#dc2626'); // red hanao thong strap
  }

  // 3. Pleated Crimson Miko Hakama Skirt (绯红巫女袴)
  const torsoTop = 47 + bobY;
  const waistY = 60 + bobY;
  const hemBot = 84 + bobY;
  fillSculptedShape(
    c,
    cx,
    waistY,
    hemBot,
    (t) => 9.5 + t * 4.8,
    hakama,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: true }
  );
  // Crisp vertical hakama pleats
  rect(c, cx - 5, waistY + 2, 1, hemBot - waistY - 3, hakama.sh2);
  rect(c, cx, waistY + 2, 1, hemBot - waistY - 3, hakama.sh2);
  rect(c, cx + 5, waistY + 2, 1, hemBot - waistY - 3, hakama.sh2);
  rect(c, cx - 4, waistY + 3, 1, hemBot - waistY - 5, hakama.hi);
  rect(c, cx + 1, waistY + 3, 1, hemBot - waistY - 5, hakama.hi);
  // Wide hakama waist obi sash & white-and-gold shrine bow tie
  rect(c, cx - 10, waistY - 1, 20, 4, hakama.sh);
  hline(c, cx - 9, cx + 8, waistY - 1, hakama.hi2);
  rect(c, cx - 2, waistY, 5, 3, '#ffffff');
  rect(c, cx - 1, waistY + 3, 2, 5, '#fef08a');
  rect(c, cx + 2, waistY + 3, 2, 4, '#ffffff');

  // 4. Crisp Snow-White Chihaya / Kosode Top & Flowing Draped Sleeves!
  rect(c, cx - 3, torsoTop - 3, 6, 4, cream.base);
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    waistY,
    (t) => 9.2 + Math.sin(t * Math.PI) * 0.8,
    chihaya,
    { highlightRows: 2, shadowRows: 1, rimLeftHi: true }
  );
  // Crimson overlapping V-collar & gold shrine chest cord
  drawPixelLine(c, cx - 5, torsoTop, cx + 1, torsoTop + 9, '#dc2626', 2);
  drawPixelLine(c, cx + 5, torsoTop, cx + 1, torsoTop + 8, '#ef4444', 2);
  rect(c, cx - 2, torsoTop + 8, 5, 2, '#facc15');
  rect(c, cx, torsoTop + 10, 2, 3, '#dc2626');

  // Left graceful hanging white kimono sleeve with crimson cuff trim
  rect(c, cx - 14, torsoTop + 2, 6, 17, chihaya.base);
  rect(c, cx - 14, torsoTop + 2, 2, 15, '#ffffff');
  rect(c, cx - 14, torsoTop + 17, 6, 2, '#dc2626');
  rect(c, cx - 12, torsoTop + 13, 3, 3, cream.base);

  // Right raised sleeve holding her shimmering Golden Kagura Bell Wand (神乐金铃)!
  drawPixelLine(c, cx + 8, torsoTop + 5, cx + 14, torsoTop + 2 + wandLift, chihaya.base, 5);
  rect(c, cx + 9, torsoTop + 5, 6, 10, chihaya.sh); // Hanging sleeve drape
  hline(c, cx + 9, cx + 14, torsoTop + 14, '#dc2626');
  fillPixelEllipse(c, cx + 16, torsoTop + 2 + wandLift, 3, 2, cream.base);

  // Golden Kagura Suzu Bell Wand
  const wx = cx + 18;
  const wy = torsoTop - 2 + wandLift;
  rect(c, wx, wy - 6, 2, 18, '#92400e'); // lacquered wooden wand handle
  // 3-tier golden bell cluster
  fillPixelEllipse(ctxOr(c), wx + 1, wy - 8, 6, 4, gold.sh);
  fillPixelEllipse(ctxOr(c), wx + 1, wy - 9, 5, 3, gold.base);
  rect(c, wx - 2, wy - 13, 6, 5, gold.hi);
  rect(c, wx - 1, wy - 15, 4, 3, '#fef08a');
  px(c, wx, wy - 13, '#ffffff');
  px(c, wx - 2, wy - 9, '#fef9c3');
  px(c, wx + 3, wy - 9, '#fef9c3');
  // Fluttering crimson & white silk shrine ribbons hanging from the bells!
  rect(c, wx - 3, wy - 4, 2, 11, '#ef4444');
  rect(c, wx + 3, wy - 4, 2, 10, '#ffffff');
  rect(c, wx - 4, wy + 5, 2, 4, '#dc2626');
  rect(c, wx + 4, wy + 4, 2, 4, '#e2e8f0');

  // 5. Tall Pointed Dark-Tipped Fox Ears + Crimson Mizuhiki Hair Ribbon!
  const headTop = 21 + bobY;
  const headBot = 44 + bobY;
  const headCx = cx + 1;

  for (let row = 0; row < 16; row++) {
    const y = headTop - 14 + row;
    const w = Math.max(2, Math.round(2 + (row / 15) * 9));
    const lx = headCx - 13 + Math.round((row / 15) * 3);
    rect(c, lx, y, w, 1, row < 4 ? '#1e293b' : row < 6 ? fur.sh2 : fur.base);
    if (row >= 5 && row < 14) px(c, lx, y, fur.hi);
    if (row >= 6 && w >= 5) rect(c, lx + 2, y, w - 4, 1, row > 11 ? '#ffffff' : '#fecdd3');

    const rx = headCx + 4 + Math.round((1 - row / 15) * 3);
    rect(c, rx, y, Math.max(2, w - 1), 1, row < 4 ? '#1e293b' : row < 6 ? fur.sh2 : fur.base);
    if (row >= 6 && w >= 5) rect(c, rx + 1, y, w - 4, 1, row > 11 ? '#ffffff' : '#fecdd3');
  }

  // Sculpted V-shaped Graceful Fox Head
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.3) return 12.6 * (0.58 + (t / 0.3) * 0.32);
      if (t < 0.62) return 12.6 * (0.9 + ((t - 0.3) / 0.32) * 0.14);
      return 12.6 * (1.04 * (1 - ((t - 0.62) / 0.38) * 0.68));
    },
    fur,
    { highlightRows: 3, shadowRows: 2, rimLeftHi: true }
  );

  // Fluffy snow-cream fox cheek flares & slender muzzle
  rect(c, headCx - 16, headTop + 11, 8, 4, cream.base);
  rect(c, headCx - 18, headTop + 12, 5, 2, '#ffffff');
  rect(c, headCx - 14, headTop + 15, 7, 3, cream.base);
  fillSculptedShape(
    c,
    headCx + 1,
    headTop + 14,
    headBot,
    (t) => Math.max(3, 12.0 * (1 - t * 0.65)),
    cream,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );

  const snoutY = headTop + 12;
  rect(c, headCx + 7, snoutY, 9, 3, fur.base);
  rect(c, headCx + 6, snoutY + 3, 12, 4, '#ffffff');
  rect(c, headCx + 15, snoutY + 1, 4, 3, '#1c1917');
  px(c, headCx + 16, snoutY + 1, '#78716c');
  // Gentle serene shrine maiden smile
  hline(c, headCx + 9, headCx + 14, snoutY + 6, '#9f1239');
  px(c, headCx + 8, snoutY + 5, '#9f1239');
  px(c, headCx + 15, snoutY + 5, '#9f1239');

  // Expressive Golden-Amber Fox Eyes with natural blink
  const eyeY = headTop + 9;
  if (blink) {
    hline(c, headCx - 5, headCx - 1, eyeY + 2, NPC_OUTLINE);
    px(c, headCx - 6, eyeY + 1, NPC_OUTLINE);
    hline(c, headCx + 5, headCx + 8, eyeY + 2, NPC_OUTLINE);
    px(c, headCx + 9, eyeY + 1, NPC_OUTLINE);
  } else {
    rect(c, headCx - 5, eyeY, 4, 5, '#1c120c');
    hline(c, headCx - 7, headCx - 1, eyeY, '#1c120c');
    rect(c, headCx - 4, eyeY + 3, 3, 2, '#f59e0b');
    rect(c, headCx - 3, eyeY + 4, 2, 1, '#fde047');
    rect(c, headCx - 5, eyeY + 1, 2, 2, '#ffffff');

    rect(c, headCx + 5, eyeY, 3, 5, '#1c120c');
    hline(c, headCx + 5, headCx + 9, eyeY, '#1c120c');
    rect(c, headCx + 5, eyeY + 3, 3, 2, '#f59e0b');
    rect(c, headCx + 6, eyeY + 4, 2, 1, '#fde047');
    rect(c, headCx + 5, eyeY + 1, 2, 2, '#ffffff');
  }
  rect(c, headCx - 8, eyeY + 5, 3, 2, '#fda4af');
  rect(c, headCx + 7, eyeY + 5, 2, 2, '#fda4af');

  // Crimson-and-Gold Shrine Hair Ribbon (水引红丝带) perched between ears
  rect(c, headCx - 5, headTop - 3, 10, 4, '#dc2626');
  rect(c, headCx - 4, headTop - 3, 8, 2, '#f87171');
  rect(c, headCx - 1, headTop - 4, 3, 5, '#facc15');
  px(c, headCx, headTop - 3, '#fef9c3');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  if (!outlined) return null;
  mapleNpcSpriteCache.set(key, outlined);
  return outlined;
}

function ctxOr(c: CanvasRenderingContext2D): CanvasRenderingContext2D {
  return c;
}

/**
 * NPC #2 Sprite Builder (72×96): 柴犬鲷鱼烧师傅「团子丸」
 * Cheerful plush Shiba Inu with white twisted hachimaki headband, expressive maro eyebrows & smile,
 * crimson festival happi coat, holding a spatula flipping a golden taiyaki!
 */
function buildShibaChefSprite(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const key = `maple_shibachef72_f${frame}_${blink ? 'b' : 'o'}`;
  const cached = mapleNpcSpriteCache.get(key);
  if (cached) return cached;

  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const flipLift = frame === 1 ? -3 : 1;

  const fur = makeRamp('#df8220');
  const cream = makeRamp('#fff7ed');
  const happi = makeRamp('#dc2626');
  const obi = makeRamp('#1e293b');
  const band = makeRamp('#f8fafc');

  // 1. Broad cheerful torso in Crimson Festival Happi Coat (朱红祭典法披)
  const torsoTop = 49 + bobY;
  const torsoBot = 77 + bobY;
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 13.5 + Math.sin(t * Math.PI) * 1.4,
    happi,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Crisp white festival collar lapels & snowy Shiba chest ruff!
  drawPixelLine(c, cx - 6, torsoTop, cx, torsoTop + 11, '#ffffff', 3);
  drawPixelLine(c, cx + 6, torsoTop, cx, torsoTop + 11, '#f1f5f9', 3);
  fillPixelEllipse(c, cx, torsoTop + 4, 5, 4, '#ffffff');
  // Gold festive wave trim dots on happi coat
  rect(c, cx - 10, torsoTop + 8, 4, 2, '#fde047');
  rect(c, cx + 7, torsoTop + 8, 4, 2, '#fde047');
  // Dark indigo obi sash around waist
  rect(c, cx - 13, torsoTop + 15, 26, 5, obi.base);
  hline(c, cx - 12, cx + 11, torsoTop + 15, obi.hi);

  // 2. Arms: Left paw holding steel spatula flipping a sizzling golden Taiyaki!
  drawPixelLine(c, cx - 11, torsoTop + 5, cx - 17, torsoTop + 3 + flipLift, happi.base, 6);
  rect(c, cx - 17, torsoTop + 2 + flipLift, 3, 5, '#ffffff'); // Rolled white sleeve cuff
  fillPixelEllipse(c, cx - 20, torsoTop + 3 + flipLift, 4, 3, cream.base);
  // Steel turner spatula + sizzling golden taiyaki fish!
  drawPixelLine(c, cx - 22, torsoTop + 3 + flipLift, cx - 29, torsoTop - 1 + flipLift, '#94a3b8', 2);
  rect(ctxOr(c), cx - 32, torsoTop - 3 + flipLift, 6, 4, '#cbd5e1');
  // Tiny crispy golden taiyaki balanced on spatula!
  rect(c, cx - 32, torsoTop - 7 + flipLift, 7, 4, '#d97706');
  rect(c, cx - 31, torsoTop - 6 + flipLift, 5, 2, '#fde047');

  // Right cheerful waving/counter arm
  rect(c, cx + 11, torsoTop + 3, 6, 12, happi.base);
  rect(c, cx + 11, torsoTop + 12, 6, 2, '#ffffff');
  fillPixelEllipse(c, cx + 14, torsoTop + 16, 4, 3, cream.base);

  // 3. Perky Triangular Shiba Inu Ears & Plush Rounded Shiba Head!
  const headTop = 23 + bobY;
  const headBot = 49 + bobY;
  const headCx = cx;

  // Left & right pointed Shiba ears
  for (let row = 0; row < 15; row++) {
    const y = headTop - 12 + row;
    const t = row / 14;
    const w = Math.max(3, Math.round(3 + t * 9));
    const lx = headCx - 16 + Math.round(t * 2);
    rect(c, lx, y, w, 1, row < 3 ? fur.hi : fur.base);
    if (row >= 4 && w >= 6) rect(c, lx + 2, y, w - 4, 1, '#fef3c7');

    const rx = headCx + 16 - w - Math.round(t * 2);
    rect(c, rx, y, w, 1, row < 3 ? fur.hi : fur.base);
    if (row >= 4 && w >= 6) rect(c, rx + 2, y, w - 4, 1, '#fef3c7');
  }

  // Sculpted plush Shiba cheeks & dome head
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.3) return 15.8 * (0.64 + (t / 0.3) * 0.3);
      if (t < 0.68) return 15.8 * (0.94 + ((t - 0.3) / 0.38) * 0.12);
      return 15.8 * (1.06 * (1 - ((t - 0.68) / 0.32) * 0.42));
    },
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Signature plush cream Shiba cheeks & muzzle mask (urajiro!)
  fillSculptedShape(
    c,
    headCx,
    headTop + 12,
    headBot,
    (t) => Math.max(5, 14.5 * (1 - t * 0.38)),
    cream,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );
  // Fluffy side cheek tufts
  rect(c, headCx - 17, headTop + 14, 4, 4, cream.base);
  rect(c, headCx + 13, headTop + 14, 4, 4, cream.base);
  // Center blaze bridge up forehead
  rect(c, headCx - 2, headTop + 8, 4, 6, cream.base);

  // Iconic Cream Shiba "Maro" Eyebrow Dots!
  rect(c, headCx - 7, headTop + 7, 3, 2, '#fff7ed');
  rect(c, headCx + 4, headTop + 7, 3, 2, '#fff7ed');

  // Joyful Shiba Eyes (happy smiling arcs on frame 1 or blink, bright dark eyes on frame 0)
  const eyeY = headTop + 10;
  if (blink || frame === 1) {
    // Cheerful `^ ^` Shiba chef smile!
    hline(c, headCx - 8, headCx - 4, eyeY + 2, '#1c1410');
    px(c, headCx - 7, eyeY + 1, '#1c1410');
    px(c, headCx - 5, eyeY + 1, '#1c1410');
    hline(c, headCx + 4, headCx + 8, eyeY + 2, '#1c1410');
    px(c, headCx + 5, eyeY + 1, '#1c1410');
    px(c, headCx + 7, eyeY + 1, '#1c1410');
  } else {
    rect(c, headCx - 8, eyeY, 4, 5, '#1c1410');
    rect(c, headCx - 7, eyeY + 3, 3, 2, '#78350f');
    rect(c, headCx - 8, eyeY + 1, 2, 2, '#ffffff');
    rect(c, headCx + 4, eyeY, 4, 5, '#1c1410');
    rect(c, headCx + 5, eyeY + 3, 3, 2, '#78350f');
    rect(c, headCx + 4, eyeY + 1, 2, 2, '#ffffff');
  }

  // Cute glossy black Shiba button nose, rosy cheeks & joyful open smile!
  rect(c, headCx - 2, headTop + 14, 5, 3, '#1c1917');
  px(c, headCx - 1, headTop + 14, '#71717a');
  rect(c, headCx - 12, headTop + 15, 4, 2, '#fda4af');
  rect(c, headCx + 8, headTop + 15, 4, 2, '#fda4af');
  hline(c, headCx - 4, headCx + 4, headTop + 19, '#573014');
  rect(c, headCx - 2, headTop + 20, 5, 3, '#fb7185'); // happy pink tongue!
  rect(c, headCx - 1, headTop + 20, 3, 1, '#fda4af');

  // 4. SIGNATURE TWISTED WHITE CHEF HACHIMAKI HEADBAND (扭结白布头带)!
  rect(c, headCx - 15, headTop + 2, 30, 5, band.base);
  hline(c, headCx - 14, headCx + 13, headTop + 2, '#ffffff');
  hline(c, headCx - 14, headCx + 13, headTop + 6, band.sh);
  // Diagonal twisted cloth rope creases
  for (let hx = -11; hx <= 11; hx += 6) {
    drawPixelLine(c, headCx + hx, headTop + 2, headCx + hx + 2, headTop + 6, '#cbd5e1', 1);
  }
  // Crimson-accented knot & fluttering tails on right temple!
  rect(c, headCx + 13, headTop + 1, 5, 5, '#ffffff');
  rect(c, headCx + 17, headTop + 3, 4, 4, band.hi);
  rect(c, headCx + 19, headTop + 6, 3, 4, '#dc2626');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  if (!outlined) return null;
  mapleNpcSpriteCache.set(key, outlined);
  return outlined;
}

/**
 * NPC #3 Sprite Builder (72×96): 浣熊纸伞匠「油纸君」
 * Masked silver-taupe raccoon with bushy striped tail, indigo artisan samue apron,
 * paintbrush in right paw & wooden paint palette in left paw!
 */
function buildRaccoonArtisanSprite(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const key = `maple_raccoon72_f${frame}_${blink ? 'b' : 'o'}`;
  const cached = mapleNpcSpriteCache.get(key);
  if (cached) return cached;

  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const tailSway = frame === 1 ? -2 : 1;
  const brushMove = frame === 1 ? -2 : 1;

  const fur = makeRamp('#857f7a');
  const dark = makeRamp('#27272a');
  const indigo = makeRamp('#1e3a8a');
  const tunic = makeRamp('#f5ebd6');
  const wood = makeRamp('#92400e');

  // 1. SIGNATURE BUSHY RINGED STRIPED RACCOON TAIL (环纹浣熊尾)!
  const ty = 66 + bobY + tailSway;
  fillPixelEllipse(c, cx - 14, 69 + bobY, 10, 6, fur.base);
  fillPixelEllipse(c, cx - 21, ty - 2, 11, 7, fur.base);
  fillPixelEllipse(c, cx - 26, ty - 6, 7, 6, dark.base);
  // Alternating dark charcoal rings & silvery fluff bands
  rect(c, cx - 15, ty - 2, 3, 10, dark.base);
  rect(c, cx - 21, ty - 7, 3, 11, dark.base);
  rect(c, cx - 27, ty - 10, 3, 9, dark.sh2);
  rect(c, cx - 18, ty - 5, 3, 3, fur.hi2);
  rect(c, cx - 24, ty - 8, 3, 3, fur.hi2);

  // 2. Indigo artisan trousers & traditional wooden geta sandals
  for (const lx of [cx - 7, cx + 2]) {
    rect(c, lx, 72, 6, 11, indigo.sh);
    rect(c, lx + 1, 72, 2, 10, indigo.base);
    // White socks & wooden two-tooth geta
    rect(c, lx, 82, 6, 3, '#f8fafc');
    rect(c, lx - 1, 85, 8, 2, wood.base);
    hline(c, lx - 1, lx + 6, 85, wood.hi);
    rect(c, lx, 87, 2, 2, wood.sh2);
    rect(c, lx + 4, 87, 2, 2, wood.sh2);
    rect(c, lx + 2, 83, 2, 2, '#1e3a8a'); // indigo strap
  }

  // 3. Cream Linen Samue Work Tunic + Rich Indigo Artisan Apron (蓝染匠人围裙)!
  const torsoTop = 48 + bobY;
  const torsoBot = 74 + bobY;
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 10.6 + Math.sin(t * Math.PI) * 1.0,
    tunic,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Indigo crossed samue collar & artisan apron bib
  drawPixelLine(c, cx - 5, torsoTop, cx + 1, torsoTop + 8, indigo.base, 2);
  drawPixelLine(c, cx + 5, torsoTop, cx + 1, torsoTop + 8, indigo.hi, 2);

  // Indigo apron straps, waist sash & lower apron with tool pocket
  rect(c, cx - 7, torsoTop + 1, 2, 9, indigo.base);
  rect(c, cx + 5, torsoTop + 1, 2, 9, indigo.base);
  fillSculptedShape(
    c,
    cx,
    torsoTop + 8,
    torsoBot + 2,
    (t) => 9.8 + t * 1.4,
    indigo,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: true }
  );
  // Light sky-indigo woven waist tie sash
  rect(c, cx - 10, torsoTop + 14, 20, 3, '#60a5fa');
  hline(c, cx - 9, cx + 8, torsoTop + 14, '#bfdbfe');
  // Front artisan apron pocket with tiny tucked brush & rag
  rect(c, cx - 5, torsoTop + 18, 10, 6, indigo.sh2);
  rect(c, cx - 4, torsoTop + 19, 8, 4, indigo.hi);
  rect(c, cx - 2, torsoTop + 16, 2, 3, '#ef4444'); // red paint cloth corner

  // 4. Arms: Wooden Artist Palette in left paw + Lacquer Paintbrush in right paw!
  // Left arm holding oval wooden palette with crimson, gold & indigo paint blobs!
  rect(c, cx - 14, torsoTop + 3, 5, 9, tunic.base);
  rect(c, cx - 14, torsoTop + 11, 5, 4, dark.base);
  fillPixelEllipse(c, cx - 17, torsoTop + 14, 7, 5, wood.base);
  fillPixelEllipse(c, cx - 18, torsoTop + 13, 5, 3, wood.hi);
  rect(c, cx - 21, torsoTop + 12, 3, 2, '#ef4444'); // crimson lacquer dab
  rect(c, cx - 17, torsoTop + 11, 3, 2, '#facc15'); // gold paint dab
  rect(c, cx - 14, torsoTop + 13, 2, 2, '#3b82f6'); // indigo dab

  // Right arm holding bamboo brush dabbing crimson lacquer!
  drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop + 3 + brushMove, tunic.base, 5);
  fillPixelEllipse(c, cx + 17, torsoTop + 4 + brushMove, 3, 3, dark.base);
  drawPixelLine(c, cx + 18, torsoTop + 4 + brushMove, cx + 25, torsoTop - 4 + brushMove, '#a16207', 2);
  rect(c, cx + 24, torsoTop - 7 + brushMove, 4, 4, '#ef4444'); // bright crimson brush tip!
  px(c, cx + 26, torsoTop - 7 + brushMove, '#fca5a5');

  // 5. Rounded White-Rimmed Raccoon Ears, Wide Fluffy Head & ICONIC BANDIT MASK!
  const headTop = 24 + bobY;
  const headBot = 47 + bobY;
  const headCx = cx + 1;

  // Rounded dark-backed white-trimmed ears
  fillPixelEllipse(c, headCx - 12, headTop + 1, 5, 5, dark.base);
  fillPixelEllipse(c, headCx - 12, headTop + 1, 3, 3, '#f1f5f9');
  fillPixelEllipse(c, headCx + 10, headTop + 1, 5, 5, dark.base);
  fillPixelEllipse(c, headCx + 10, headTop + 1, 3, 3, '#f1f5f9');

  // Sculpted wide-cheeked diamond raccoon head
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.35) return 14.2 * (0.62 + (t / 0.35) * 0.32);
      if (t < 0.65) return 14.2 * (0.94 + ((t - 0.35) / 0.3) * 0.14);
      return 14.2 * (1.08 * (1 - ((t - 0.65) / 0.35) * 0.58));
    },
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Snowy cheek flares & brow highlights framing the dark mask
  rect(c, headCx - 16, headTop + 11, 7, 5, '#f8fafc');
  rect(c, headCx + 10, headTop + 11, 6, 5, '#f8fafc');
  hline(c, headCx - 10, headCx - 3, headTop + 6, '#f8fafc');
  hline(c, headCx + 3, headCx + 9, headTop + 6, '#f8fafc');

  // ICONIC CHARCOAL-BLACK RACCOON BANDIT EYE MASK!
  fillPixelEllipse(c, headCx - 6, headTop + 11, 6, 4, dark.base);
  fillPixelEllipse(c, headCx + 6, headTop + 11, 6, 4, dark.base);
  rect(c, headCx - 3, headTop + 9, 6, 4, dark.sh);

  // Sparkling expressive eyes inside bandit mask
  const eyeY = headTop + 9;
  if (blink) {
    hline(c, headCx - 8, headCx - 4, eyeY + 2, '#f8fafc');
    hline(c, headCx + 4, headCx + 8, eyeY + 2, '#f8fafc');
  } else {
    rect(c, headCx - 7, eyeY, 4, 4, '#ffffff');
    rect(c, headCx - 6, eyeY + 1, 2, 3, '#1c1917');
    px(c, headCx - 7, eyeY, '#ffffff');

    rect(c, headCx + 4, eyeY, 4, 4, '#ffffff');
    rect(c, headCx + 5, eyeY + 1, 2, 3, '#1c1917');
    px(c, headCx + 4, eyeY, '#ffffff');
  }

  // Crisp snowy muzzle, dark raccoon nose & pleased artisan smile
  fillPixelEllipse(c, headCx + 2, headTop + 17, 7, 4, '#ffffff');
  rect(c, headCx + 2, headTop + 14, 4, 3, '#18181b');
  px(c, headCx + 3, headTop + 14, '#71717a');
  hline(c, headCx, headCx + 6, headTop + 19, '#573014');
  px(c, headCx + 7, headTop + 18, '#573014');

  // Indigo artisan hachimaki headband knotted cleanly across brow!
  rect(c, headCx - 13, headTop + 2, 26, 3, indigo.base);
  hline(c, headCx - 12, headCx + 11, headTop + 2, '#60a5fa');
  rect(c, headCx - 15, headTop + 3, 3, 4, indigo.hi);

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  if (!outlined) return null;
  mapleNpcSpriteCache.set(key, outlined);
  return outlined;
}

/** Draws cached 72×96 Shiba Chef 「团子丸」 in hi-res 1280×720 space inside Taiyaki Stall */
function drawCachedShibaChefHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  t: number
): void {
  if (typeof document === 'undefined') return;
  if (drawNb3Sprite(ctx, 'outer_shiba_chef', cx, footY + 22, {
    facing: 'right',
    timeMs: t * 1000,
    scale: 1.5,
    drawShadow: false,
  })) {
    releaseMapleNpcCachePrefix('maple_shibachef72_');
    return;
  }
  const frame: 0 | 1 = Math.floor(t * 2.1) % 2 === 0 ? 0 : 1;
  const blink = ((t * 1000 + 800) % 3700) > 3540;
  const sprite = buildShibaChefSprite(frame, blink);
  if (!sprite) return;
  ctx.drawImage(
    sprite,
    Math.round(cx - NPC_SPRITE_W / 2),
    Math.round(footY - NPC_SPRITE_H + 6),
    NPC_SPRITE_W,
    NPC_SPRITE_H
  );
}

/** NPC #1: 赤狐巫女「绯樱」 — 72×96 Offscreen-Cached Koi-Density Sprite beside Grand Torii */
export function drawNPC_FoxMiko(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rawT: number,
  skyMode: SkyMode
): void {
  if (typeof document === 'undefined') return;
  const t = Number.isFinite(rawT) ? Math.max(0, rawT) : 0;
  const frame: 0 | 1 = Math.floor(t * 1.7) % 2 === 0 ? 0 : 1;
  const blink = ((t * 1000 + 2100) % 3900) > 3740;
  const drawX = Math.round(x);
  const drawY = Math.round(y);

  // Crisp pixel ground contact shadow
  ctx.fillStyle = 'rgba(20, 10, 12, 0.30)';
  ctx.fillRect(drawX - 10, drawY - 2, 20, 4);
  ctx.fillRect(drawX - 8, drawY - 3, 16, 6);

  if (!drawNb3Sprite(ctx, 'mystery_fox_miko', drawX, drawY, { facing: 'left', moving: false, timeMs: t * 1000, scale: 1.0, drawShadow: false })) {
    const sprite = buildFoxMikoSprite(frame, blink);
    if (sprite) {
      // Draw native 72×96 sprite into exact 36×48 world footprint!
      ctx.save();
      try {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        sprite,
        Math.round(drawX - NPC_WORLD_W / 2),
        Math.round(drawY - NPC_WORLD_H + 3),
        NPC_WORLD_W,
        NPC_WORLD_H
      );
      } finally {
        ctx.restore();
      }
    }
  } else {
    releaseMapleNpcCachePrefix('maple_foxmiko72_');
  }

  // Warm shimmering pixel aura around her Golden Kagura Bell Wand!
  beginHiRes(ctx);
  try {
  const wandLift = frame === 1 ? -2 : 0;
  drawPixelGlow(
    ctx,
    drawX * 2 + 19,
    drawY * 2 - 58 + wandLift,
    skyMode === 'night' ? 28 : 18,
    '#fde047',
    skyMode === 'night' ? 0.34 : 0.18,
    3
  );
  } finally {
    endHiRes(ctx);
  }
}

/** NPC #3: 浣熊纸伞匠「油纸君」 — 72×96 Offscreen-Cached Koi-Density Sprite beside Umbrella Booth */
export function drawNPC_RaccoonArtisan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rawT: number
): void {
  if (typeof document === 'undefined') return;
  const t = Number.isFinite(rawT) ? Math.max(0, rawT) : 0;
  const frame: 0 | 1 = Math.floor(t * 2.0 + 0.5) % 2 === 0 ? 0 : 1;
  const blink = ((t * 1000 + 1350) % 3650) > 3490;
  const drawX = Math.round(x);
  const drawY = Math.round(y);

  // Crisp pixel ground contact shadow
  ctx.fillStyle = 'rgba(20, 10, 12, 0.28)';
  ctx.fillRect(drawX - 10, drawY - 2, 20, 4);
  ctx.fillRect(drawX - 8, drawY - 3, 16, 6);

  if (!drawNb3Sprite(ctx, 'outer_raccoon_artisan', drawX, drawY, { facing: 'left', moving: false, timeMs: t * 1000, scale: 1.0, drawShadow: false })) {
    const sprite = buildRaccoonArtisanSprite(frame, blink);
    if (sprite) {
      // Flip left so his crimson paintbrush reaches naturally toward the umbrella booth!
      ctx.save();
      try {
      ctx.imageSmoothingEnabled = false;
      ctx.translate(Math.round(drawX + NPC_WORLD_W / 2), Math.round(drawY - NPC_WORLD_H + 3));
      ctx.scale(-1, 1);
      ctx.drawImage(sprite, 0, 0, NPC_WORLD_W, NPC_WORLD_H);
      } finally {
        ctx.restore();
      }
    }
  } else {
    releaseMapleNpcCachePrefix('maple_raccoon72_');
  }
}

// ============================================================================
// 9. Y-Sortable Interactive Props (Native 1280×720 Stool & Red-Cloth Chaya Bench)
// ============================================================================

/** Cozy beveled cedar stool with quilted crimson zabuton cushion (x=210, y=272) */
export function drawMapleTaiyakiStool(ctx: CanvasRenderingContext2D, highlighted: boolean): void {
  beginHiRes(ctx);
  try {
  const cx = 420;
  const y = 524;
  ctx.save();
  try {
  ctx.globalAlpha = 0.28;
  fillPixelEllipse(ctx, cx, y + 7, 15, 4, '#1a0a0c');
  } finally {
    ctx.restore();
  }

  // Beveled cedar stool legs & stretcher
  drawBevelPanel(ctx, cx - 12, y - 2, 5, 12, '#6e3b1b', '#210e06', 1);
  drawBevelPanel(ctx, cx + 7, y - 2, 5, 12, '#6e3b1b', '#210e06', 1);
  rect(ctx, cx - 8, y + 3, 16, 3, '#4a2410');
  // Stool seat plank
  drawBevelPanel(ctx, cx - 15, y - 7, 30, 7, '#92400e', highlighted ? '#fef08a' : '#210e06', 2);
  // Plush crimson quilted zabuton cushion + gold corner tassels
  drawBevelPanel(ctx, cx - 12, y - 11, 24, 6, '#dc2626', '#2b090b', 1);
  rect(ctx, cx - 10, y - 10, 18, 2, '#fca5a5');
  px(ctx, cx - 12, y - 6, '#facc15');
  px(ctx, cx + 11, y - 6, '#facc15');
  } finally {
    endHiRes(ctx);
  }
}

/** Traditional red-cloth Chaya viewing bench overlooking the Koi Stream & Bridge (x=222, y=316) */
export function drawMapleViewingBench(ctx: CanvasRenderingContext2D, highlighted: boolean): void {
  beginHiRes(ctx);
  try {
  const cx = 444;
  const y = 632;

  // Ground shadow
  ctx.save();
  try {
  ctx.globalAlpha = 0.28;
  fillPixelEllipse(ctx, cx, y + 8, 44, 6, '#1a0a0c');
  } finally {
    ctx.restore();
  }

  // Dark lacquered cedar legs & cross-brace
  drawBevelPanel(ctx, cx - 37, y - 14, 7, 24, '#4a2311', '#1c0c06', 2);
  drawBevelPanel(ctx, cx + 30, y - 14, 7, 24, '#4a2311', '#1c0c06', 2);
  rect(ctx, cx - 30, y + 2, 60, 4, '#36180a');

  // Heavy beveled cedar bench frame
  drawBevelPanel(
    ctx,
    cx - 43,
    y - 19,
    86,
    17,
    '#78350f',
    highlighted ? '#fef08a' : '#210e06',
    2
  );

  // Iconic traditional Crimson Chaya Felt Cloth (毛氈) draped with gold fringe!
  rect(ctx, cx - 39, y - 17, 78, 13, '#b91c1c');
  rect(ctx, cx - 37, y - 17, 74, 4, '#ef4444');
  rect(ctx, cx - 37, y - 17, 74, 2, '#f87171');
  rect(ctx, cx - 39, y - 6, 78, 3, '#7f1d1d');
  // Subtle gold brocade border along cloth overhang
  for (let gx = cx - 37; gx < cx + 37; gx += 6) {
    rect(ctx, gx, y - 4, 3, 2, '#facc15');
  }
  // Tiny fallen golden maple leaf resting on right end of crimson cloth
  drawHiResMapleLeaf(ctx, cx + 23, y - 13, '#f59e0b', '#fef08a', 1);
  } finally {
    endHiRes(ctx);
  }
}

// Aliases for complete cross-reference compatibility
export const drawMapleTeaStool = drawMapleTaiyakiStool;
export const drawMapleBench = drawMapleViewingBench;

// ============================================================================
// 10. Drifting Multi-Depth Crimson/Amber/Gold Maple Leaves, Sky Shimmer & Lantern Halos
//     (Strictly ZERO shadowBlur, pure integer-pixel snapping, ZERO per-frame allocations)
// ============================================================================

const MAPLE_FAR_LEAF_COLORS: readonly string[] = ['#dc2626', '#ea580c', '#f59e0b', '#ef4444'];
const MAPLE_FAR_LEAF_HIS: readonly string[] = ['#f87171', '#fb923c', '#fde047', '#fca5a5'];

const MAPLE_FG_LEAF_PAIRS: readonly (readonly [string, string])[] = [
  ['#dc2626', '#fca5a5'],
  ['#ea580c', '#fdba74'],
  ['#f59e0b', '#fef08a'],
  ['#b91c1c', '#f87171'],
  ['#d97706', '#fde68a'],
];

const MAPLE_MOTE_COLORS: readonly string[] = ['#fef08a', '#fb923c', '#fdba74'];

interface MapleLeafSeed {
  readonly x0: number;
  readonly y0: number;
  readonly speedY: number;
  readonly speedX: number;
  readonly swayAmp: number;
  readonly swayFreq: number;
  readonly phase: number;
  readonly colIdx: number;
  readonly size: number;
  readonly gustWeight: number;
}

const MAPLE_FAR_LEAF_SEEDS: readonly MapleLeafSeed[] = Array.from({ length: 28 }, (_, i) => ({
  x0: hash2d(i, 503) * HIRES_W,
  y0: hash2d(i, 521) * 490,
  speedY: 16 + hash2d(i, 509) * 16,
  speedX: 18 + hash2d(i, 541) * 10,
  swayAmp: 18 + hash2d(i, 547) * 14,
  swayFreq: 1.15 + hash2d(i, 557) * 0.55,
  phase: i * 1.5,
  colIdx: i % 4,
  size: i % 3 === 0 ? 2 : 1,
  gustWeight: 0.45 + hash2d(i, 563) * 0.25,
}));

const MAPLE_MID_HD_LEAF_SEEDS: readonly MapleLeafSeed[] = Array.from({ length: 20 }, (_, i) => ({
  x0: hash2d(i, 571) * MAPLE_W,
  y0: hash2d(i, 577) * 290,
  speedY: 11 + hash2d(i, 587) * 11,
  speedX: 13 + hash2d(i, 593) * 9,
  swayAmp: 12 + hash2d(i, 599) * 10,
  swayFreq: 1.35 + hash2d(i, 601) * 0.65,
  phase: i * 1.63 + 0.4,
  colIdx: i % 5,
  size: i % 3 === 0 ? 2 : 1,
  gustWeight: 0.72 + hash2d(i, 605) * 0.28,
}));

const MAPLE_FG_LEAF_SEEDS: readonly MapleLeafSeed[] = Array.from({ length: 28 }, (_, i) => ({
  x0: hash2d(i, 607) * HIRES_W,
  y0: hash2d(i, 619) * HIRES_H,
  speedY: 24 + hash2d(i, 613) * 24,
  speedX: 26 + hash2d(i, 631) * 14,
  swayAmp: 24 + hash2d(i, 641) * 18,
  swayFreq: 1.7 + hash2d(i, 643) * 0.85,
  phase: i * 1.72,
  colIdx: i % 5,
  size: i % 3 === 0 ? 2 : 1,
  gustWeight: 0.95 + hash2d(i, 647) * 0.35,
}));

interface MapleMoteSeed {
  readonly x0: number;
  readonly y0: number;
  readonly phase: number;
  readonly colIdx: number;
  readonly isCross: boolean;
}

const MAPLE_MOTE_SEEDS: readonly MapleMoteSeed[] = Array.from({ length: 24 }, (_, m) => ({
  x0: hash2d(m, 701) * HIRES_W,
  y0: hash2d(m, 709) * 380,
  phase: m * 2.1,
  colIdx: m % 3,
  isCross: m % 5 === 0,
}));

interface MapleLanternHaloDef {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly outerCol: string;
  readonly midCol: string;
  readonly coreCol: string;
  readonly weight: number;
  readonly phase: number;
}

const MAPLE_HD_LANTERN_POOLS_PURIFIED: readonly MapleLanternHaloDef[] = [
  // Maple Station eaves & warm ticket window
  { x: 82, y: 214, rx: 32, ry: 20, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.82, phase: 0.4 },
  // Taiyaki & Matcha Stall eaves paper lanterns + counter warm spill
  { x: 138, y: 198, rx: 22, ry: 16, outerCol: '#f97316', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.9, phase: 1.1 },
  { x: 218, y: 198, rx: 22, ry: 16, outerCol: '#f97316', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.9, phase: 2.3 },
  { x: 178, y: 226, rx: 36, ry: 22, outerCol: '#f59e0b', midCol: '#fde047', coreCol: '#fef9c3', weight: 0.92, phase: 1.7 },
  // Stone tōrō lanterns along flagstone wall promenade
  { x: 156, y: 294, rx: 26, ry: 14, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.88, phase: 2.9 },
  { x: 438, y: 294, rx: 26, ry: 14, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.88, phase: 3.6 },
  // Vermilion Drum Bridge flanking lanterns
  { x: 272, y: 256, rx: 22, ry: 15, outerCol: '#fb923c', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.84, phase: 4.1 },
  { x: 364, y: 256, rx: 22, ry: 15, outerCol: '#fb923c', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.84, phase: 4.8 },
  // Umbrella Stall & Ema Prayer Rack shrine eaves
  { x: 398, y: 206, rx: 26, ry: 17, outerCol: '#f97316', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.82, phase: 5.2 },
  { x: 479, y: 206, rx: 26, ry: 17, outerCol: '#f59e0b', midCol: '#fde047', coreCol: '#fef9c3', weight: 0.88, phase: 5.9 },
  // Grand Shrine Torii overhanging paper lanterns (purified warm gold!)
  { x: 540, y: 168, rx: 26, ry: 18, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.96, phase: 6.4 },
  { x: 604, y: 168, rx: 26, ry: 18, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.96, phase: 7.1 },
  { x: 572, y: 204, rx: 40, ry: 24, outerCol: '#f97316', midCol: '#fde047', coreCol: '#fffbeb', weight: 0.9, phase: 7.7 },
];

const MAPLE_HD_LANTERN_POOLS_CURSED: readonly MapleLanternHaloDef[] = [
  ...MAPLE_HD_LANTERN_POOLS_PURIFIED.slice(0, 10),
  // Grand Shrine Torii overhanging crimson-amber spirit lanterns (cursed state!)
  { x: 540, y: 168, rx: 26, ry: 18, outerCol: '#ef4444', midCol: '#fb923c', coreCol: '#fde68a', weight: 0.96, phase: 6.4 },
  { x: 604, y: 168, rx: 26, ry: 18, outerCol: '#ef4444', midCol: '#fb923c', coreCol: '#fde68a', weight: 0.96, phase: 7.1 },
  { x: 572, y: 204, rx: 38, ry: 24, outerCol: '#dc2626', midCol: '#f97316', coreCol: '#fef08a', weight: 0.86, phase: 7.7 },
];

interface MapleSkyLanternSpark {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly phase: number;
}

const MAPLE_TWILIGHT_SKY_LANTERNS: readonly MapleSkyLanternSpark[] = [
  { x: 176, y: 18, r: 10, phase: 0.3 },
  { x: 206, y: 36, r: 9, phase: 1.4 },
  { x: 299, y: 8, r: 9, phase: 2.2 },
  { x: 252, y: 66, r: 11, phase: 3.1 },
  { x: 306, y: 76, r: 12, phase: 4.0 },
  { x: 358, y: 92, r: 10, phase: 4.9 },
  { x: 496, y: 94, r: 10, phase: 5.7 },
  { x: 578, y: 34, r: 11, phase: 6.5 },
];

const MAPLE_TWILIGHT_SHIMMER_SPARKS: readonly (readonly [number, number, number])[] = Array.from(
  { length: 18 },
  (_, i) => [
    Math.round(24 + hash2d(i, 733) * (MAPLE_W - 48)),
    Math.round(10 + hash2d(i, 739) * 86),
    i * 1.93,
  ] as const
);

const MAPLE_HD_BG_TREES: readonly (readonly [number, number, number, { phase: number; swayAmp: number; flipX: boolean }])[] = [
  [24, 217, 90, { phase: 0.2, swayAmp: 0.034, flipX: false }],
  [121, 215, 80, { phase: 1.3, swayAmp: 0.034, flipX: true }],
  [246, 222, 95, { phase: 2.4, swayAmp: 0.034, flipX: false }],
  [361, 215, 82, { phase: 3.3, swayAmp: 0.034, flipX: true }],
  [508, 214, 88, { phase: 4.1, swayAmp: 0.034, flipX: false }],
  [622, 206, 92, { phase: 5.0, swayAmp: 0.034, flipX: true }],
];

const MAPLE_HD_STEAM_NORMAL = [
  { x: 26, y: 207, spreadX: 4, riseH: 22, count: 3, color: '#f8fafc', speed: 0.00042 },
] as const;
const MAPLE_HD_STEAM_EXPRESS = [
  { x: 26, y: 207, spreadX: 4, riseH: 22, count: 3, color: '#e879f9', speed: 0.00042 },
] as const;
const MAPLE_HD_STEAM_CURSED = [
  { x: 26, y: 207, spreadX: 4, riseH: 22, count: 3, color: '#c084fc', speed: 0.00042 },
] as const;

const MAPLE_SHIBA_DRAW_OPTS = {
  facing: 'right' as const,
  moving: false,
  timeMs: 0,
  scale: 0.72,
  drawShadow: false,
  entityKey: 'maple_shiba_chef',
};

const MAPLE_LIVE_OPTS_PURIFIED = { cursed: false } as const;
const MAPLE_LIVE_OPTS_CURSED = { cursed: true } as const;

const MAPLE_HD_CREEK_UPPER_RECT = {
  x: 286,
  y: 206,
  w: 60,
  h: 38,
  archetype: 'pond' as const,
  swashHeight: 0,
  pxSize: 2,
  flowDir: 0 as const,
};

const MAPLE_HD_CREEK_LOWER_RECT = {
  x: 286,
  y: 308,
  w: 60,
  h: 48,
  archetype: 'pond' as const,
  swashHeight: 0,
  pxSize: 2,
  flowDir: 0 as const,
};

/** Stepped pixel koi creek ripples strictly inside stone embankments above & below the vermilion drum bridge */
function drawMapleCreekWaterRipples(
  ctx: CanvasRenderingContext2D,
  waterTimeSec: number,
  skyMode: SkyMode
): void {
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = skyMode === 'night' ? 0.65 : 0.82;
  drawSteppedPixelWaterSurface(ctx, MAPLE_HD_CREEK_UPPER_RECT, waterTimeSec);
  drawSteppedPixelWaterSurface(ctx, MAPLE_HD_CREEK_LOWER_RECT, waterTimeSec);
  } finally {
    ctx.restore();
  }
}

/** Crisp stepped-pixel elliptical halo (3 integer-snapped bands, zero shadowBlur, zero allocations) */
function drawSteppedPixelHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  outerCol: string,
  midCol: string,
  coreCol: string,
  intensity: number
): void {
  if (intensity <= 0.005 || rx <= 2 || ry <= 2) return;
  const icx = Math.round(cx);
  const icy = Math.round(cy);

  // Band 1: Outer warm diffused pixel halo (2px vertical scanline steps)
  ctx.globalAlpha = intensity * 0.14;
  ctx.fillStyle = outerCol;
  const irx1 = Math.round(rx);
  const iry1 = Math.round(ry);
  const ry1Sq = iry1 * iry1 + 0.4;
  for (let dy = -iry1; dy <= iry1; dy += 2) {
    const t = 1 - (dy * dy) / ry1Sq;
    if (t <= 0) continue;
    const span = (Math.round(irx1 * Math.sqrt(t)) >> 1) << 1;
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 2);
  }

  // Band 2: Mid golden lantern halo
  ctx.globalAlpha = intensity * 0.2;
  ctx.fillStyle = midCol;
  const irx2 = Math.max(2, Math.round(rx * 0.62));
  const iry2 = Math.max(2, Math.round(ry * 0.62));
  const ry2Sq = iry2 * iry2 + 0.4;
  for (let dy = -iry2; dy <= iry2; dy += 2) {
    const t = 1 - (dy * dy) / ry2Sq;
    if (t <= 0) continue;
    const span = (Math.round(irx2 * Math.sqrt(t)) >> 1) << 1;
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 2);
  }

  // Band 3: Bright paper-lantern core bloom
  ctx.globalAlpha = intensity * 0.24;
  ctx.fillStyle = coreCol;
  const irx3 = Math.max(2, Math.round(rx * 0.3));
  const iry3 = Math.max(2, Math.round(ry * 0.3));
  const ry3Sq = iry3 * iry3 + 0.4;
  for (let dy = -iry3; dy <= iry3; dy += 2) {
    const t = 1 - (dy * dy) / ry3Sq;
    if (t <= 0) continue;
    const span = Math.max(2, Math.round(irx3 * Math.sqrt(t)));
    ctx.fillRect(icx - span, icy + dy, span * 2, 2);
  }
}

/** Subtle warm autumn twilight sky shimmer strictly in the upper sky behind trees & roofs */
function drawMapleTwilightSkyShimmer(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode
): void {
  const skyStrength = skyMode === 'sunset' ? 1.0 : skyMode === 'night' ? 0.78 : 0.3;
  ctx.save();
  try {
  ctx.globalCompositeOperation = 'lighter';

  // 1. Subtle warm horizontal twilight horizon shimmer bands (y = 66..114, strictly sky band)
  const waveA = 0.72 + 0.28 * Math.sin(t * 0.75);
  const waveB = 0.72 + 0.28 * Math.sin(t * 0.62 + 1.8);
  ctx.fillStyle = skyMode === 'night' ? '#f59e0b' : '#fb923c';
  ctx.globalAlpha = 0.048 * skyStrength * waveA;
  ctx.fillRect(140, 88, 360, 10);
  ctx.fillStyle = '#fde68a';
  ctx.globalAlpha = 0.055 * skyStrength * waveB;
  ctx.fillRect(216, 98, 208, 12);
  // Subtle warm breathing aura around the autumn twilight sun/moon disc at (320, 102)
  drawSteppedPixelHalo(ctx, 320, 102, 54, 24, '#fb923c', '#fbbf24', '#fef08a', 0.34 * skyStrength * waveA);

  // 2. Pulsing warm stepped-pixel halos around rising sky lanterns in the twilight sky
  if (skyMode !== 'day') {
    for (let i = 0; i < MAPLE_TWILIGHT_SKY_LANTERNS.length; i++) {
      const ln = MAPLE_TWILIGHT_SKY_LANTERNS[i]!;
      const pulse = 0.8 + 0.2 * Math.sin(t * 2.4 + ln.phase);
      const ly = Math.round(ln.y + Math.sin(t * 0.9 + ln.phase) * 1.2);
      drawSteppedPixelHalo(
        ctx,
        ln.x,
        ly,
        ln.r,
        ln.r,
        '#f97316',
        '#fbbf24',
        '#fef08a',
        0.52 * skyStrength * pulse
      );
    }
  }

  // 3. Delicate twinkling twilight sky shimmer motes (strictly upper sky y = 10..96)
  for (let i = 0; i < MAPLE_TWILIGHT_SHIMMER_SPARKS.length; i++) {
    const sp = MAPLE_TWILIGHT_SHIMMER_SPARKS[i]!;
    const tw = Math.sin(t * 2.2 + sp[2]);
    if (tw <= 0.38) continue;
    ctx.globalAlpha = (tw - 0.38) * 0.62 * skyStrength;
    ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#fed7aa';
    ctx.fillRect(sp[0], sp[1], 1, 1);
    if (tw > 0.78) {
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(sp[0] - 1, sp[1], 3, 1);
      ctx.fillRect(sp[0], sp[1] - 1, 1, 3);
    }
  }

  } finally {
    ctx.restore();
  }
}

/** Warm paper-lantern golden stepped-pixel halo pools along shrine, eaves, bridge & tōrō at dusk/night */
function drawMapleEavesLanternPools(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  mapleParadeCleared: boolean
): void {
  const modeStrength = skyMode === 'night' ? 0.94 : skyMode === 'sunset' ? 0.64 : 0.14;
  const pools = mapleParadeCleared ? MAPLE_HD_LANTERN_POOLS_PURIFIED : MAPLE_HD_LANTERN_POOLS_CURSED;
  ctx.save();
  try {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < pools.length; i++) {
    const p = pools[i]!;
    const flicker = 0.88 + 0.12 * Math.sin(t * 3.1 + p.phase) + 0.04 * Math.sin(t * 7.3 + p.phase * 1.7);
    drawSteppedPixelHalo(
      ctx,
      p.x,
      p.y,
      p.rx,
      p.ry,
      p.outerCol,
      p.midCol,
      p.coreCol,
      modeStrength * p.weight * flicker
    );
  }
  } finally {
    ctx.restore();
  }
}

/** Mid-depth integer-pixel drifting crimson/amber/gold maple leaves with gentle wind-gust sine sway */
function drawMidHdMapleLeavesLayer(ctx: CanvasRenderingContext2D, t: number): void {
  const windGust = Math.sin(t * 0.42) * 16 + Math.sin(t * 1.07 + 0.8) * 6;
  for (let i = 0; i < MAPLE_MID_HD_LEAF_SEEDS.length; i++) {
    const lf = MAPLE_MID_HD_LEAF_SEEDS[i]!;
    const rawX = lf.x0 - t * lf.speedX + windGust * lf.gustWeight + Math.sin(t * lf.swayFreq + lf.phase) * lf.swayAmp;
    const x = Math.round(((rawX % MAPLE_W) + MAPLE_W) % MAPLE_W);
    const y = Math.round((lf.y0 + t * lf.speedY) % 296);
    const pair = MAPLE_FG_LEAF_PAIRS[lf.colIdx]!;
    const flip = Math.sin(t * 3.2 + lf.phase) > 0;
    if (lf.size === 2) {
      ctx.fillStyle = pair[0];
      ctx.fillRect(x, y, 3, 2);
      ctx.fillRect(x + (flip ? 1 : 0), y - 1, 2, 1);
      ctx.fillStyle = pair[1];
      ctx.fillRect(x + 1, y, 1, 1);
    } else {
      ctx.fillStyle = pair[0];
      ctx.fillRect(x, y, 2, 1);
      ctx.fillStyle = pair[1];
      ctx.fillRect(x + (flip ? 1 : 0), y - 1, 1, 1);
    }
  }
}

function drawFarMapleLeavesLayer(ctx: CanvasRenderingContext2D, t: number): void {
  const windGust = Math.sin(t * 0.42) * 28 + Math.sin(t * 1.07 + 0.8) * 10;
  for (let i = 0; i < MAPLE_FAR_LEAF_SEEDS.length; i++) {
    const lf = MAPLE_FAR_LEAF_SEEDS[i]!;
    const rawX = lf.x0 - t * lf.speedX + windGust * lf.gustWeight + Math.sin(t * lf.swayFreq + lf.phase) * lf.swayAmp;
    const x = Math.round(((rawX % HIRES_W) + HIRES_W) % HIRES_W);
    const y = Math.round((lf.y0 + t * lf.speedY) % 490);
    rect(ctx, x, y, 4, 3, MAPLE_FAR_LEAF_COLORS[lf.colIdx]!);
    px(ctx, x + 1, y - 1, MAPLE_FAR_LEAF_HIS[lf.colIdx]!);
  }
}

let lastMapleSceneUsedHd = false;

export function renderMapleForegroundParticles(
  ctx: CanvasRenderingContext2D,
  rawTimeMs: number,
  skyMode: SkyMode,
  burstLeaves?: readonly MapleBurstLeaf[],
  drawParticles = true
): void {
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const t = timeMs / 1000;
  const fxT = isPixelcoreReducedMotion() ? 0 : t;
  const windGust = Math.sin(fxT * 0.42) * 34 + Math.sin(fxT * 1.07 + 0.8) * 12;
  beginHiRes(ctx);
  try {
    // Foreground corner autumn maples drawn AFTER actors so characters never walk in front of south-rooted trunks
    if (!lastMapleSceneUsedHd) {
      drawAutumnMapleTreeHiRes(ctx, 18, 696, 0.82, fxT, 8.2, skyMode, 'scarlet');
      drawAutumnMapleTreeHiRes(ctx, 1262, 692, 0.86, fxT, 9.4, skyMode, 'amber');
    }

    if (!drawParticles) {
      return;
    }

    // Foreground swirling crimson, amber & gold 5-lobe pixel maple leaves (zero per-frame allocs!)
    for (let i = 0; i < MAPLE_FG_LEAF_SEEDS.length; i++) {
      const lf = MAPLE_FG_LEAF_SEEDS[i]!;
      const rawX = lf.x0 - fxT * lf.speedX + windGust * lf.gustWeight + Math.sin(fxT * lf.swayFreq + lf.phase) * lf.swayAmp;
      const x = Math.round(((rawX % HIRES_W) + HIRES_W) % HIRES_W);
      const y = Math.round((lf.y0 + fxT * lf.speedY) % HIRES_H);
      const tilt = Math.sin(fxT * 3.6 + lf.phase);
      const pair = MAPLE_FG_LEAF_PAIRS[lf.colIdx]!;
      drawHiResMapleLeaf(ctx, x, y, pair[0], pair[1], lf.size === 2 ? 1.5 : 1, tilt);
    }

    // Interactive 24-leaf tree-shake maple shower!
    if (burstLeaves && burstLeaves.length > 0) {
      ctx.save();
      try {
        for (let i = 0; i < burstLeaves.length; i++) {
          const lf = burstLeaves[i]!;
          const p = Math.min(1, lf.life / lf.maxLife);
          const alpha = Math.max(0, 1 - p * p);
          ctx.globalAlpha = alpha;
          const tilt = Math.sin(fxT * 5.2 + lf.phase);
          drawHiResMapleLeaf(ctx, lf.x * 2, lf.y * 2, lf.color, lf.hiColor, Math.max(1, lf.size), tilt);
        }
      } finally {
        ctx.restore();
      }
    }

    // Warm golden lantern motes & autumn fireflies drifting over the bridge & courtyard
    const moteCount = skyMode === 'night' ? 24 : skyMode === 'sunset' ? 16 : 8;
    ctx.save();
    try {
      for (let m = 0; m < moteCount; m++) {
        const mt = MAPLE_MOTE_SEEDS[m]!;
        const mx = Math.round((((mt.x0 + Math.sin(fxT * 0.8 + mt.phase) * 26) % HIRES_W) + HIRES_W) % HIRES_W);
        const my = Math.round(310 + (((mt.y0 - fxT * 10) % 380) + 380) % 380);
        const tw = 0.25 + 0.75 * Math.abs(Math.sin(fxT * 3.6 + mt.phase * 1.19));
        const col = MAPLE_MOTE_COLORS[mt.colIdx]!;
        ctx.globalAlpha = tw * 0.86;
        rect(ctx, mx, my, 3, 3, col);
        if (mt.isCross && tw > 0.74) {
          rect(ctx, mx - 3, my + 1, 9, 1, col);
          rect(ctx, mx + 1, my - 3, 1, 9, col);
        }
      }
    } finally {
      ctx.restore();
    }
  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// 11. Main Backdrop Scene Renderer (640×360 Logical Canvas -> Native 1280×720)
// ============================================================================

/** Lightweight stepped-pixel interactive feedback for the Ema Prayer Rack on the HD backdrop branch */
function drawMapleHdEmaFeedback(
  ctx: CanvasRenderingContext2D,
  emaWishElapsedSec: number | null,
  hovered: boolean,
  reducedMotion: boolean
): void {
  const isWishing =
    emaWishElapsedSec !== null && emaWishElapsedSec >= 0 && emaWishElapsedSec < 2.0;
  if (!isWishing && !hovered) return;

  const cx = 479;
  const cy = 216;
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;

  if (hovered) {
    ctx.globalCompositeOperation = 'lighter';
    drawSteppedPixelHalo(ctx, cx, cy, 34, 34, '#f59e0b', '#fde047', '#fef9c3', 0.44);
    ctx.globalCompositeOperation = 'source-over';
  }

  if (isWishing && emaWishElapsedSec !== null) {
    const p = Math.min(1, emaWishElapsedSec / 2.0);
    const fade = Math.max(0, 1 - p);
    ctx.globalCompositeOperation = 'lighter';
    drawSteppedPixelHalo(
      ctx,
      cx,
      cy,
      Math.round(30 + (reducedMotion ? 8 : p * 18)),
      Math.round(28 + (reducedMotion ? 8 : p * 16)),
      '#f59e0b',
      '#fde047',
      '#fffbeb',
      0.78 * fade
    );
    ctx.globalCompositeOperation = 'source-over';

    // Rising golden wish sparkles & prayer motes ascending from the ema rack
    const riseP = reducedMotion ? 0.35 : p;
    for (let i = 0; i < 14; i++) {
      const delay = hash2d(i, 709) * 0.28;
      const lp = Math.max(0, Math.min(1, (riseP - delay) / (1 - delay)));
      if (lp <= 0) continue;
      const spreadX = (hash2d(i, 719) - 0.5) * 44;
      const sx = Math.round(cx + spreadX + (reducedMotion ? 0 : Math.sin(lp * 7 + i * 1.7) * 4));
      const sy = Math.round(cy + 14 - lp * 46);
      const a = reducedMotion ? 0.72 * fade : Math.sin(lp * Math.PI) * 0.94;
      ctx.globalAlpha = a;
      ctx.fillStyle = i % 3 === 0 ? '#fffbeb' : i % 2 === 0 ? '#fde047' : '#fb923c';
      ctx.fillRect(sx, sy, 2, 2);
      if (i % 3 === 0 && a > 0.45) {
        ctx.fillRect(sx - 1, sy, 4, 1);
        ctx.fillRect(sx, sy - 1, 1, 4);
      }
    }
  }

  } finally {
    ctx.restore();
  }
}

export interface RenderMapleLightingParams {
  timeMs: number;
  skyMode: SkyMode;
  mapleParadeCleared?: boolean;
  reducedMotion?: boolean;
}

export interface RenderMapleSceneParams extends RenderMapleLightingParams {
  hoveredId: string | null;
  emaWishElapsedSec: number | null;
  skipLighting?: boolean;
}

/**
 * Pixelcore 2D Autumn Lantern Lighting Pass (640×360 logical space).
 * Call AFTER drawing Y-sorted actors + foreground maples so characters are illuminated
 * authentically at sunset/night and warm lantern pools sit properly in both HD & fallback modes.
 */
export function renderMapleLightingPass(
  ctx: CanvasRenderingContext2D,
  params: RenderMapleLightingParams
): void {
  const { timeMs: rawTimeMs, skyMode } = params;
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const mapleParadeCleared = Boolean(params.mapleParadeCleared);
  const reducedMotion = params.reducedMotion ?? isPixelcoreReducedMotion();
  const t = timeMs / 1000;
  const fxT = reducedMotion ? 0 : t;
  const isDay = skyMode === 'day';
  const isSunset = skyMode === 'sunset';
  const poolScale = isDay ? 0.26 : isSunset ? 0.78 : 1.0;
  const shaftRgb = isDay ? '255, 226, 156' : isSunset ? '255, 162, 92' : '168, 206, 255';
  const streamSpecRgb = isDay ? '255, 232, 168' : isSunset ? '255, 168, 92' : '255, 152, 84';
  const skyDrift1 = Math.sin(fxT * 0.55) * 8;
  const skyDrift2 = Math.cos(fxT * 0.48 + 1.4) * 10;

  const maplePools: NonNullable<PixelcoreLightingPreset['pools']> = [
    // Vermilion drum bridge lanterns flanking the koi stream
    { x: 282, y: 256, radius: 54, rgb: '255, 134, 68', intensity: 0.34 * poolScale, aspect: 0.78, flicker: 0.08, seed: 501 },
    { x: 352, y: 256, radius: 54, rgb: '255, 134, 68', intensity: 0.34 * poolScale, aspect: 0.78, flicker: 0.08, seed: 502 },
    // Taiyaki & matcha stall warm counter + patio floor pool
    { x: 180, y: 222, radius: 62, rgb: '255, 186, 92', intensity: 0.3 * poolScale, aspect: 0.76, flicker: 0.05, seed: 503 },
    { x: 180, y: 266, radius: 68, rgb: '255, 182, 96', intensity: 0.18 * poolScale, aspect: 0.34, seed: 504 },
    // Station, umbrella stall, ema rack & grand crimson Torii lantern pools
    { x: 62, y: 212, radius: 54, rgb: '255, 184, 96', intensity: 0.24 * poolScale, aspect: 0.74, flicker: 0.04, seed: 505 },
    { x: 400, y: 232, radius: 50, rgb: '255, 174, 88', intensity: 0.25 * poolScale, aspect: 0.76, flicker: 0.05, seed: 506 },
    { x: 476, y: 222, radius: 48, rgb: '255, 198, 108', intensity: 0.24 * poolScale, aspect: 0.76, flicker: 0.04, seed: 507 },
    // Grand Torii lantern pool: sinister blood-red flicker when cursed vs warm joyful golden-amber when purified!
    mapleParadeCleared
      ? { x: 570, y: 196, radius: 74, rgb: '255, 202, 110', intensity: 0.36 * Math.max(0.35, poolScale), aspect: 0.78, flicker: 0.06, seed: 508 }
      : { x: 570, y: 196, radius: 68, rgb: '239, 68, 68', intensity: 0.34 * Math.max(0.45, poolScale), aspect: 0.78, flicker: 0.16, seed: 508 },
    ...(!mapleParadeCleared
      ? [
          {
            x: 572,
            y: 244,
            radius: 54,
            rgb: '72, 224, 186',
            intensity: 0.16 * Math.max(0.42, poolScale),
            aspect: 0.42,
            flicker: 0.14,
            seed: 520,
          },
        ]
      : []),
    // Carved stone tōrō lanterns along flagstone street (1280x720 ÷ 2)
    { x: 124, y: 258, radius: 38, rgb: '255, 194, 102', intensity: 0.24 * poolScale, aspect: 0.64, flicker: 0.07, seed: 509 },
    { x: 156, y: 300, radius: 40, rgb: '255, 188, 96', intensity: 0.24 * poolScale, aspect: 0.64, flicker: 0.07, seed: 510 },
    { x: 438, y: 299, radius: 38, rgb: '255, 194, 102', intensity: 0.24 * poolScale, aspect: 0.64, flicker: 0.07, seed: 511 },
  ];

  if (!isDay) {
    // Rising drifting paper sky-lantern glow pools across twilight/night autumn sky
    maplePools.push(
      { x: 144 + skyDrift1, y: 74, radius: 44, rgb: '255, 184, 86', intensity: isSunset ? 0.16 : 0.24, aspect: 0.86, flicker: 0.06, seed: 512 },
      { x: 324 + skyDrift2, y: 58, radius: 48, rgb: '255, 194, 96', intensity: isSunset ? 0.18 : 0.26, aspect: 0.86, flicker: 0.06, seed: 513 },
      { x: 492 - skyDrift1, y: 82, radius: 44, rgb: '255, 168, 82', intensity: isSunset ? 0.16 : 0.24, aspect: 0.86, flicker: 0.06, seed: 514 }
    );
  }

  const mapleLighting: PixelcoreLightingPreset = {
    ambientRgb: isSunset ? '44, 16, 36' : '16, 12, 34',
    ambientAlpha: isDay ? 0 : isSunset ? 0.08 : 0.15,
    edgeVignetteAlpha: isDay ? 0 : isSunset ? 0.09 : 0.14,
    gradeRgb: isSunset ? '255, 152, 86' : undefined,
    gradeAlpha: isSunset ? 0.04 : 0,
    shafts: [
      {
        x: 94,
        y: 16,
        width: 68,
        slantX: 52,
        height: 254,
        rgb: shaftRgb,
        alpha: isDay ? 0.09 : isSunset ? 0.11 : 0.09,
        floorLanding: true,
        motes: 6,
        seed: 515,
      },
      {
        x: 376,
        y: 14,
        width: 74,
        slantX: 46,
        height: 260,
        rgb: shaftRgb,
        alpha: isDay ? 0.095 : isSunset ? 0.12 : 0.095,
        floorLanding: true,
        motes: 6,
        seed: 516,
      },
    ],
    pools: maplePools,
    speculars: [
      // Koi stream river specular reflection above & beneath vermilion drum bridge
      { x: 316, y: 262, width: 46, height: 12, rgb: streamSpecRgb, alpha: isDay ? 0.16 : 0.24, seed: 517 },
      { x: 316, y: 312, width: 54, height: 18, rgb: streamSpecRgb, alpha: isDay ? 0.18 : 0.26, seed: 518 },
      { x: 318, y: 338, width: 44, height: 12, rgb: '255, 206, 124', alpha: isDay ? 0.14 : 0.22, seed: 519 },
    ],
    framing: lastMapleSceneUsedHd ? 'none' : 'maple_twigs',
    framingColor: isDay ? '#361414' : '#140b18',
  };
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;
  applyMapleLighting(ctx, t, mapleLighting, reducedMotion);
  } finally {
    ctx.restore();
  }
}

export function renderMapleTownScene(
  ctx: CanvasRenderingContext2D,
  params: RenderMapleSceneParams
): void {
  const { timeMs: rawTimeMs, skyMode, hoveredId, emaWishElapsedSec } = params;
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const mapleParadeCleared = Boolean(params.mapleParadeCleared);
  const reducedMotion = params.reducedMotion ?? isPixelcoreReducedMotion();
  const mapleSceneId = mapleParadeCleared ? 'outer_maple' : 'outer_maple_cursed';
  const t = timeMs / 1000;
  const fxT = reducedMotion ? 0 : t;
  const fxTimeMs = reducedMotion ? 0 : timeMs;
  if (drawHdSceneBackdrop(ctx, mapleSceneId, MAPLE_W, MAPLE_H, skyMode)) {
    lastMapleSceneUsedHd = true;
    // === TRUE MULTI-LAYER SCENE GRAPH ON ZERO-STRUCTURE MAPLE CLEAN PLATE ===
    // L0.5: Subtle warm autumn twilight sky shimmer & rising sky-lantern halos strictly behind trees/roofs
    drawMapleTwilightSkyShimmer(ctx, fxT, skyMode);

    // L0.6: Stepped pixel koi creek ripples strictly inside stone embankments above & below drum bridge
    //       (rendered immediately over the clean plate and strictly BEFORE trees, buildings, eaves lantern pools & leaves!)
    drawMapleCreekWaterRipples(ctx, fxT, skyMode);

    // L1a: Independent swaying crimson autumn maple trees (ZERO background drag!)
    for (let i = 0; i < MAPLE_HD_BG_TREES.length; i++) {
      const tr = MAPLE_HD_BG_TREES[i]!;
      drawSwayingIndependentTree(ctx, 'props', 'nature_maple_tree', tr[0], tr[1], tr[2], tr[2], fxTimeMs, tr[3]);
    }

    // L1b: Canonical 3-livery parked express train flush on LOWER front steel rail (behind Maple Station!)
    const trainVis = resolveCanonicalTrainVisuals(skyMode);
    drawModularSpriteBottom(ctx, 'buildings', trainVis.car, 17, 249, 73, 49);
    const steamSrc =
      trainVis.variant === 'k404_cursed'
        ? MAPLE_HD_STEAM_CURSED
        : trainVis.variant === 'k404_express'
          ? MAPLE_HD_STEAM_EXPRESS
          : MAPLE_HD_STEAM_NORMAL;
    drawRisingSteamPlumes(ctx, steamSrc, fxTimeMs);

    // L2: Independent Buildings, Stalls & Swappable Cursed/Purified Grand Torii Gate!
    drawModularSpriteBottom(ctx, 'buildings', 'bld_maple_station', 82, 256, 98, 99);
    drawModularSpriteBottom(ctx, 'buildings', 'bld_taiyaki_stall', 178, 256, 120, 97);
    // Shiba Chef visibly serving inside the warm golden Taiyaki stall window!
    ctx.save();
    try {
    ctx.beginPath();
    ctx.rect(139, 206, 78, 26);
    ctx.clip();
    MAPLE_SHIBA_DRAW_OPTS.timeMs = fxTimeMs;
    if (drawNb3Sprite(ctx, 'outer_shiba_chef', 178, 248, MAPLE_SHIBA_DRAW_OPTS)) {
      releaseMapleNpcCachePrefix('maple_shibachef72_');
    }
    } finally {
      ctx.restore();
    }

    drawModularSpriteBottom(ctx, 'buildings', 'bld_umbrella_stall', 398, 256, 94, 86);
    drawModularSpriteBottom(ctx, 'buildings', 'bld_ema_rack', 479, 256, 81, 86);
    drawMapleHdEmaFeedback(ctx, emaWishElapsedSec, hoveredId === 'emaRack', reducedMotion);
    drawModularSpriteBottom(
      ctx,
      'buildings',
      mapleParadeCleared ? 'landmark_torii_purified' : 'landmark_torii_cursed',
      572,
      258,
      125,
      145
    );

    // L3: Warm paper-lantern golden stepped-pixel halo pools along shrine, eaves, bridge & stone tōrō!
    drawMapleEavesLanternPools(ctx, fxT, skyMode, mapleParadeCleared);

    // L4: Koi stream sparkles & mid-depth wind-swayed autumn maple leaves!
    drawHdSceneLiveMotion(
      ctx,
      mapleSceneId,
      fxTimeMs,
      skyMode,
      mapleParadeCleared ? MAPLE_LIVE_OPTS_PURIFIED : MAPLE_LIVE_OPTS_CURSED
    );
    if (loadGameSettings().weatherParticlesEnabled) {
      drawMidHdMapleLeavesLayer(ctx, fxT);
    }
    if (!params.skipLighting) {
      renderMapleLightingPass(ctx, params);
    }
    return;
  }

  lastMapleSceneUsedHd = false;
  beginHiRes(ctx);
  try {

  // 1. Native 1280×720 Bayer-Dithered Autumn Sky, Sculpted Clouds, Sun/Moon & Rising Sky Lanterns
  drawAutumnSkyAndLanterns(ctx, fxT, skyMode);

  // 2. Faceted Autumn Mountains, Distant 5-Tier Wooden Pagoda & Crimson/Gold Treeline Silhouette
  drawAutumnHillsAndTreeline(ctx, fxT, skyMode);

  // 3. Far drifting maple leaves behind trees & curved roofs
  if (loadGameSettings().weatherParticlesEnabled) {
    drawFarMapleLeavesLayer(ctx, fxT);
  }

  // 4. Continuous Mossy Flagstone Street, Koi Stream, Animated Pixel Koi & Vermilion Drum Bridge Back
  drawTerrainStreamAndBridgeBack(ctx, fxT, skyMode);

  // 4b. Stepped pixel koi creek ripples right over the stream plate & strictly before trees/lanterns
  } finally {
    endHiRes(ctx);
  }
  drawMapleCreekWaterRipples(ctx, fxT, skyMode);
  beginHiRes(ctx);
  try {

  // 5. Lush Sculpted Multi-Puff Autumn Maple Trees Framing Hills, Riverbanks & Shrines
  const bgMaples: readonly [number, number, number, number, 'crimson' | 'amber' | 'scarlet'][] = [
    [42, 412, 1.04, 0.3, 'crimson'],
    [244, 414, 1.12, 1.4, 'amber'],
    [496, 424, 1.24, 2.5, 'crimson'],
    [544, 408, 0.92, 3.2, 'scarlet'],
    [718, 412, 1.04, 4.1, 'amber'],
    [876, 414, 0.96, 5.0, 'crimson'],
    [1028, 412, 1.15, 5.9, 'scarlet'],
    [1246, 416, 1.08, 6.8, 'crimson'],
  ];
  for (const [mx, my, sc, sd, vr] of bgMaples) {
    drawAutumnMapleTreeHiRes(ctx, mx, my, sc, fxT, sd, skyMode, vr);
  }

  // 6. Hand-Crafted 1280×720 Eastern Autumn Town Buildings & Sacred Landmarks
  drawMapleStation(ctx, fxT, skyMode, hoveredId === 'mapleStation');
  drawTaiyakiMatchaStall(ctx, fxT, skyMode, hoveredId === 'taiyakiStall');
  drawUmbrellaArtisanStall(ctx, fxT, skyMode, hoveredId === 'umbrellaStall');
  drawEmaPrayerRack(ctx, fxT, skyMode, hoveredId === 'emaRack', emaWishElapsedSec);
  drawLanternParadeToriiGate(ctx, fxT, skyMode, hoveredId === 'lanternParadeGate', mapleParadeCleared);

  // 7. Overhead Swaying Crimson Paper Lantern Garlands
  drawLanternGarlands(ctx, fxT, skyMode);

  // 8. Warm Glowing Carved Stone Tōrō Garden Lanterns Lining the Flagstone Street!
  const toroSpots: readonly [number, number, number][] = [
    [248, 536, 0.88],
    [312, 620, 0.94],
    [876, 618, 0.88],
  ];
  for (let i = 0; i < toroSpots.length; i++) {
    const [lx, ly, sc] = toroSpots[i]!;
    drawHiResStoneToro(ctx, lx, ly, sc, fxT, skyMode, i * 19 + 5);
  }

  } finally {
    endHiRes(ctx);
  }

  // 10. Optional inline lighting pass when caller does not invoke renderMapleLightingPass post-actors
  if (!params.skipLighting) {
    renderMapleLightingPass(ctx, params);
  }
}

export function disposeMapleTownSceneCaches(): void {
  disposeFoliageCache();
  disposeSteppedWaterCache();
  disposePixelcoreLightingResources();
  if (mapleNpcSpriteCache.size > 0) {
    for (const canvas of mapleNpcSpriteCache.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    mapleNpcSpriteCache.clear();
  }
}
