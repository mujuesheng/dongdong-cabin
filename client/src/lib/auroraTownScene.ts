/**
 * ◆ 《极光雪松镇》 (Aurora Pine Town)
 * Koi-Density 1280×720 Native Hi-Res Pixel Art Renderer, Collision Map,
 * Interactive Landmarks & 72×96 Offscreen-Cached Exclusive Alpine NPCs.
 *
 * Logical world coordinates: 640×360 (rendered at 2× native 1280×720 crisp integer pixel art).
 * Strictly ZERO `ctx.shadowBlur` and ZERO `ctx.strokeRect` — pure crisp pixel geometry,
 * Bayer 4×4 ordered dithering, beveled masonry/timber/shingles, and layered translucent glows.
 */

import type { SkyMode } from '../components/PixelCabinExterior';
import { drawHdSceneBackdrop } from './hdSceneBackdrop';
import {
  drawRisingSteamPlumes,
  drawSwayingIndependentTree,
  drawWaterSparkles,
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
  applyPixelcoreSceneLighting,
  disposePixelcoreLightingResources,
  isPixelcoreReducedMotion,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';

function applyAuroraLighting(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  preset: PixelcoreLightingPreset,
  reducedMotion: boolean
): void {
  if (!reducedMotion) {
    applyPixelcoreSceneLighting(ctx, AURORA_W, AURORA_H, timeSec, preset);
    return;
  }
  const calmPreset: PixelcoreLightingPreset = preset.pools
    ? {
        ...preset,
        pools: preset.pools.map((pool) => (pool.flicker ? { ...pool, flicker: 0 } : pool)),
      }
    : preset;
  applyPixelcoreSceneLighting(ctx, AURORA_W, AURORA_H, 0, calmPreset);
}
import { drawGraniteBoulder } from './newOutdoorScenes';
import {
  disposeFoliageCache,
  drawCachedStylizedConifer,
} from './pixelFoliageEngine';
import { EDITION } from './editionConfig';

export const AURORA_W = 640;
export const AURORA_H = 360;

const HIRES_W = 1280;
const HIRES_H = 720;

// ============================================================================
// 1. Hotspots, Collision Map & Cozy Alpine Lore (100% Compatible with PixelAuroraTown)
// ============================================================================

export type AuroraHotspotId =
  | 'auroraStation'
  | 'cocoaStall'
  | 'snowman'
  | 'iceBench'
  | 'frozenLake'
  | 'auroraBell'
  | 'snowstormManor'
  | 'cloudObservatory';

export interface AuroraHotspotDef {
  readonly id: AuroraHotspotId;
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

export const AURORA_HOTSPOTS: readonly AuroraHotspotDef[] = [
  {
    id: 'auroraStation',
    emoji: '◆',
    label: '极光雪岭车站',
    shortLabel: '雪岭车站',
    subLabel: EDITION.isPureGame ? '乘雪国列车回福瑞镇' : '乘雪国列车回东东镇',
    accent: '#38bdf8',
    x: 10,
    y: 158,
    w: 112,
    h: 102,
    walkX: 74,
    walkY: 274,
    tagX: 66,
    tagY: 146,
  },
  {
    id: 'cocoaStall',
    emoji: '◆',
    label: '霜糖热可可木屋 · 霜糖',
    shortLabel: '热可可屋',
    subLabel: '坐木凳品热可可 +10 蜜罐币',
    accent: '#fb7185',
    x: 132,
    y: 170,
    w: 106,
    h: 102,
    walkX: 214,
    walkY: 283,
    tagX: 184,
    tagY: 156,
  },
  {
    id: 'snowman',
    emoji: '◆',
    label: '红围巾小雪人',
    shortLabel: '围巾雪人',
    subLabel: '轻拍雪人飘落雪花',
    accent: '#f472b6',
    x: 238,
    y: 282,
    w: 32,
    h: 42,
    walkX: 254,
    walkY: 332,
    tagX: 254,
    tagY: 268,
  },
  {
    id: 'frozenLake',
    emoji: '◆',
    label: '星光冰湖 · 圆滚滚',
    shortLabel: '星光冰湖',
    subLabel: '企鹅滑冰教练驻守',
    accent: '#2dd4bf',
    x: 266,
    y: 208,
    w: 134,
    h: 64,
    walkX: 374,
    walkY: 292,
    tagX: 334,
    tagY: 196,
  },
  {
    id: 'iceBench',
    emoji: '◆',
    label: '冰湖畔极光长椅',
    shortLabel: '湖畔长椅',
    subLabel: '落座赏极光 · 堆小雪人',
    accent: '#67e8f9',
    x: 294,
    y: 296,
    w: 48,
    h: 26,
    walkX: 318,
    walkY: 326,
    tagX: 318,
    tagY: 284,
  },
  {
    id: 'auroraBell',
    emoji: '◆',
    label: '雪松祈愿钟楼 · 冰岩',
    shortLabel: '祈愿钟楼',
    subLabel: '敲响雪松铜钟祈福',
    accent: '#fde047',
    x: 420,
    y: 112,
    w: 78,
    h: 150,
    walkX: 454,
    walkY: 276,
    tagX: 456,
    tagY: 98,
  },
  {
    id: 'snowstormManor',
    emoji: '◆',
    label: '暴风雪山庄古堡大门',
    shortLabel: '雪松古堡',
    subLabel: '进入《雪松古堡密室录》',
    accent: '#c084fc',
    x: 508,
    y: 102,
    w: 122,
    h: 156,
    walkX: 556,
    walkY: 278,
    tagX: 568,
    tagY: 88,
  },
  {
    id: 'cloudObservatory',
    emoji: '✦',
    label: '云钟天文馆',
    shortLabel: '云钟天文馆 · 缆车站',
    subLabel: '搭乘星轨缆车登上云端天文馆',
    accent: '#38bdf8',
    x: 528,
    y: 284,
    w: 52,
    h: 52,
    walkX: 536,
    walkY: 336,
    tagX: 554,
    tagY: 272,
  },
];

export const AURORA_COLLISION: ZoneCollisionMap = {
  bounds: { x: 16, y: 256, w: 608, h: 92 },
  blocked: [
    // Alpine station platform & stone entrance steps lip
    { x: 16, y: 254, w: 108, h: 6 },
    // Street Lamp #1 (station east edge)
    { x: 122, y: 256, w: 10, h: 13 },
    // Street Lamp #2 (cocoa promenade south)
    { x: 191, y: 302, w: 10, h: 10 },
    // Cocoa wooden stool
    { x: 208, y: 262, w: 16, h: 12 },
    // Cocoa barrel table seamlessly sealed to lake notch
    { x: 224, y: 254, w: 30, h: 15 },
    // Starlight Frozen Lake & twin timber lakeside lantern posts (trimmed bottom to y=276)
    { x: 254, y: 214, w: 156, h: 62 },
    // Snowman snow-mound footprint (+16px south)
    { x: 244, y: 302, w: 20, h: 16 },
    // Full-width lakeside cedar bench (+16px south)
    { x: 296, y: 302, w: 44, h: 14 },
    // Street Lamp #3 (belltower west)
    { x: 437, y: 256, w: 10, h: 9 },
    // Polar Bear Ranger「冰岩」plinth
    { x: 478, y: 254, w: 22, h: 14 },
    // Manor cliff boulders & entrance steps lip
    { x: 500, y: 254, w: 124, h: 7 },
    // Street Lamp #4 (manor west approach)
    { x: 528, y: 256, w: 10, h: 9 },
    // Cloud Observatory Starlight Cable-Car Station plinth (East Starlight Ridge)
    { x: 534, y: 318, w: 40, h: 16 },
  ],
  walkableOverrides: [],
};

export interface AuroraCocoaTreat {
  readonly id: string;
  readonly emoji: string;
  readonly name: string;
  readonly desc: string;
  readonly quote: string;
}

export const AURORA_COCOA_MENU: readonly AuroraCocoaTreat[] = [
  {
    id: 'marshmallow_cocoa',
    emoji: '◆',
    name: '雪顶棉花糖热可可',
    desc: '手煮醇厚可可配烤软云朵棉花糖与肉桂粉，捧在手心瞬间回暖。',
    quote: '霜糖摇着蓬松白尾笑道：“刚煮好的一锅热可可，趁极光最亮时慢喝哟～”',
  },
  {
    id: 'cranberry_latte',
    emoji: '◆',
    name: '霜莓奶盖可可饮',
    desc: '北境雪蔓越莓果酱点缀绵密海盐奶盖，酸甜与可可香层层绽放。',
    quote: '霜糖整理好奶油色围巾：“这是雪松镇限定款，连冰岩巡逻完都要来一杯！”',
  },
  {
    id: 'ginger_honey_milk',
    emoji: '◆',
    name: '松针蜂蜜热牛奶',
    desc: '微甜姜汁与林间蜂蜜慢炖鲜奶，暖意一路蔓延到指尖。',
    quote: '霜糖递来木杯：“喝完再去星光冰湖看圆滚滚表演转圈吧！”',
  },
];

export const AURORA_BELL_BLESSINGS: readonly string[] = [
  '极光在钟声中泛起翡翠涟漪：愿你的每一次出发，都有暖灯照亮前路。',
  '檐下积雪簌簌化作星尘：一份意外的小惊喜正穿过松林向你奔来。',
  '雪松铜钟回荡山谷：慢下来喝杯热可可，好灵感会在静谧处悄然降临。',
  '星光与雪瓣同频闪烁：你用心守护的热爱，终将开出最灿烂的冬日之花。',
  '远峰传来清脆回音：今天特别适合结交新朋友，或开启一场酣畅推理！',
];

export interface AuroraNpcProfile {
  readonly id: 'frost_fox' | 'polar_ranger' | 'penguin_coach' | 'xiaoyu';
  readonly name: string;
  readonly title: string;
  readonly emoji: string;
  readonly accent: string;
  readonly intro: string;
  readonly quotes: readonly string[];
}

export const AURORA_NPCS: Readonly<Record<AuroraNpcProfile['id'], AuroraNpcProfile>> = {
  frost_fox: {
    id: 'frost_fox',
    name: '霜糖',
    title: '雪狐店主',
    emoji: '◆',
    accent: '#fb7185',
    intro: '身穿浆果红针织毛衣与奶油色围巾的雪白狐狸，经营着镇上最温暖的热可可木屋。',
    quotes: [
      '欢迎来到极光雪松镇！外面风雪凉，先坐木凳喝杯热可可暖暖手吧～',
      '傍晚和深夜抬头看天空，翡翠与紫罗兰色的极光帷幕最迷人啦！',
      '每天来木屋喝前两杯热可可，还能收获镇里的 10 枚蜜罐币暖心补贴哦！',
    ],
  },
  polar_ranger: {
    id: 'polar_ranger',
    name: '冰岩',
    title: '北极熊守望',
    emoji: '◆',
    accent: '#60a5fa',
    intro: '身披海军蓝毛领巡林大衣、手提黄铜暖灯的高大北极熊，常年守望雪松祈愿钟楼与山岭安宁。',
    quotes: [
      '呼哈哈，风雪越大，钟楼的灯火就越要亮堂。试试敲响祈愿铜钟吧！',
      '东北方雪岭上是古旧的雪松古堡，风雪夜常有离奇谜题传闻，想去探访的话记得带好胆量！',
      '只要有我冰岩提灯巡逻，雪松镇的每一条雪道都平平安安。',
    ],
  },
  penguin_coach: {
    id: 'penguin_coach',
    name: '圆滚滚',
    title: '企鹅滑冰教练',
    emoji: '◆',
    accent: '#2dd4bf',
    intro: '戴着条纹针织冷帽、挂着亮银哨子的圆润帝企鹅，每天在星光冰湖带领大家练习花滑旋转！',
    quotes: [
      '哔——！膝盖微曲、抬头望极光，跟着星光冰面的弧线滑出一个大圆弧！',
      '滑累了就去湖畔长椅坐一坐，还可以顺手在雪地里堆一只迷你小雪人哦！',
      '极光倒映在冰湖上的时候，连我圆滚滚都能连转三个漂亮的冰上陀螺呢！',
    ],
  },
  xiaoyu: {
    id: 'xiaoyu',
    name: '霜翼旅者·萧羽',
    title: EDITION.isPureGame ? '极光雪镇 & 福瑞小镇漫游旅客' : '极光雪镇 & 东东小镇漫游旅客',
    emoji: '◆',
    accent: '#7dd3fc',
    intro: EDITION.isPureGame
      ? '拥有一对冰蓝渐变羽翼与深蓝小龙角的雪白霜翼旅客，喜欢在极光雪镇看雪赏极光，也会经常飞去福瑞小镇四处闲逛。'
      : '拥有一对冰蓝渐变羽翼与深蓝小龙角的雪白霜翼旅客，喜欢在极光雪镇看雪赏极光，也会经常飞去东东的小镇四处闲逛。',
    quotes: [
      '你好呀～极光雪镇的冰风吹在羽毛上特别清爽。我正沿着雪松湖边慢慢散步看极光呢，你也来这儿喝杯热可可吗？',
      EDITION.isPureGame
        ? '我平时在极光雪镇和福瑞小镇之间随心旅行——雪镇安静治愈，福瑞小镇烟火气暖烘烘的，两边我都超喜欢！'
        : '我平时在极光雪镇和东东的小镇之间随心旅行——雪镇安静治愈，东东小镇烟火气暖烘烘的，两边我都超喜欢！',
      '在魔法穿衣镜里选「霜翼幻兽·萧羽」，就能换上我的 7 套霜蓝羽翼装束一起去雪镇和小镇探险哦～',
      '旅途不必赶路，吹吹雪风、听听钟声、去风语酒馆歇歇翅膀，每一站都是好风景。',
    ],
  },
};

// ============================================================================
// 2. Native 1280×720 Koi-Density Pixel Art Primitives (Zero Blur, Zero strokeRect)
// ============================================================================

const BAYER4: readonly (readonly number[])[] = [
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
  const ry2 = iry * iry + 0.35;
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
    ctx.fillRect(rx + border, ry + border, 2, Math.max(1, rh - border * 2 - 2));
    ctx.fillStyle = sh;
    ctx.fillRect(rx + border, ry + rh - border - 2, rw - border * 2, 2);
    ctx.fillRect(rx + rw - border - 2, ry + border + 2, 2, Math.max(1, rh - border * 2 - 2));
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
  radiusX: number,
  color: string,
  maxAlpha = 0.26,
  radiusY = radiusX,
  rings = 4
): void {
  ctx.save();
  try {
  for (let i = rings; i >= 1; i--) {
    const frac = i / rings;
    ctx.globalAlpha = maxAlpha * (1 - frac * 0.72) * 0.62;
    fillPixelEllipse(ctx, cx, cy, Math.round(radiusX * frac), Math.round(radiusY * frac), color);
  }
  } finally {
    ctx.restore();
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
  const hiCol = shadeHex(base, 0.18);
  const grainCol = shadeHex(base, -0.15);

  rect(ctx, rx, ry, rw, rh, outline);
  if (vertical) {
    for (let px0 = rx + 2; px0 < rx + rw - 2; px0 += plankSize) {
      const pw = Math.min(plankSize, rx + rw - 2 - px0);
      if (pw <= 1) break;
      const idx = Math.floor((px0 - rx) / plankSize);
      const toneShift = (hash2d(idx, seed) - 0.5) * 0.16;
      const pCol = shadeHex(base, toneShift);
      rect(ctx, px0, ry + 2, pw, rh - 4, pCol);
      rect(ctx, px0, ry + 2, 1, rh - 4, shadeHex(pCol, 0.15));
      if (pw > 3) rect(ctx, px0 + pw - 1, ry + 2, 1, rh - 4, seamCol);
      for (let g = 0; g < 3; g++) {
        const gy = ry + 5 + Math.floor(hash2d(idx * 7 + g, seed + 11) * Math.max(4, rh - 14));
        const gl = 5 + Math.floor(hash2d(idx * 3 + g, seed + 23) * 12);
        const gx = px0 + 2 + Math.floor(hash2d(idx + g, seed + 37) * Math.max(1, pw - 4));
        rect(ctx, gx, gy, 1, Math.min(gl, ry + rh - 4 - gy), grainCol);
      }
      px(ctx, px0 + Math.floor(pw / 2), ry + 5, seamCol);
      px(ctx, px0 + Math.floor(pw / 2), ry + rh - 6, seamCol);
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
      if (ph > 3) rect(ctx, rx + 2, py0 + ph - 2, rw - 4, 2, seamCol);
      for (let g = 0; g < 3; g++) {
        const gx = rx + 6 + Math.floor(hash2d(g * 13 + idx, seed + 17) * Math.max(6, rw - 20));
        const gl = 8 + Math.floor(hash2d(g * 5 + idx, seed + 41) * 16);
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
  addFrost = true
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
      const cw = Math.max(7, stoneW + jitterW);
      const drawX = Math.max(rx + 2, sx);
      const drawRight = Math.min(rx + rw - 2, sx + cw - 2);
      const drawW = drawRight - drawX;
      if (drawW > 3) {
        const n = hash2d(col * 11 + seed, row * 17 + 3);
        const sCol = shadeHex(base, (n - 0.5) * 0.28);
        const hi = shadeHex(sCol, 0.24);
        const shCol = shadeHex(sCol, -0.26);
        rect(ctx, drawX, sy, drawW, sh, sCol);
        rect(ctx, drawX + 1, sy, Math.max(1, drawW - 2), 2, hi);
        rect(ctx, drawX, sy + 1, 1, Math.max(1, sh - 2), hi);
        rect(ctx, drawX + 1, sy + sh - 2, Math.max(1, drawW - 2), 2, shCol);
        rect(ctx, drawX + drawW - 1, sy + 1, 1, Math.max(1, sh - 2), shCol);
        if (addFrost && n > 0.8 && row === 0) {
          rect(ctx, drawX + 1, sy, Math.min(7, drawW - 2), 2, '#e0f2fe');
          px(ctx, drawX + 2, sy, '#ffffff');
        }
      }
      sx += cw;
      col++;
    }
    row++;
  }
}

function drawShingledRoofRow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colA: string,
  colB: string,
  outline: string,
  tileW: number,
  rowIndex: number
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 2) return;
  rect(ctx, rx - 2, ry - 1, rw + 4, rh + 3, outline);
  const offset = (rowIndex % 2) * Math.floor(tileW / 2);
  for (let tx = rx - offset; tx < rx + rw; tx += tileW) {
    const lx = Math.max(rx, tx);
    const rxEnd = Math.min(rx + rw, tx + tileW - 1);
    const tw = rxEnd - lx;
    if (tw <= 2) continue;
    const hVal = hash2d(tx + rowIndex * 19, rowIndex * 7 + 5);
    const base = (rowIndex + Math.floor(tx / tileW)) % 2 === 0 ? colA : colB;
    const finalCol = shadeHex(base, (hVal - 0.5) * 0.14);
    const hi = shadeHex(finalCol, 0.24);
    const sh = shadeHex(finalCol, -0.28);

    rect(ctx, lx, ry, tw, rh - 1, finalCol);
    if (tw > 4) {
      rect(ctx, lx + 1, ry + rh - 1, tw - 2, 2, sh);
      rect(ctx, lx + 2, ry + rh, tw - 4, 1, outline);
    }
    rect(ctx, lx + 1, ry, Math.max(1, tw - 2), 2, hi);
    rect(ctx, lx + tw - 1, ry + 1, 1, Math.max(1, rh - 2), sh);
  }
}

function drawSnowBlanketStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  skyMode: SkyMode = 'day'
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.max(4, Math.round(h));
  if (rw <= 2) return;
  const out = skyMode === 'night' ? '#2c4666' : skyMode === 'sunset' ? '#634d73' : '#4b6d8f';
  const mid = skyMode === 'night' ? '#b8d4ee' : skyMode === 'sunset' ? '#f5d9e8' : '#dceeff';
  const hi = skyMode === 'night' ? '#e2f1ff' : skyMode === 'sunset' ? '#fff4f8' : '#ffffff';
  const sh = skyMode === 'night' ? '#7b9fc4' : skyMode === 'sunset' ? '#c9a6c4' : '#a4c6e4';

  rect(ctx, rx - 1, ry - 1, rw + 2, rh + 2, out);
  rect(ctx, rx, ry, rw, rh, mid);
  rect(ctx, rx, ry, rw, Math.max(2, Math.floor(rh * 0.52)), hi);
  rect(ctx, rx, ry + rh - 2, rw, 2, sh);

  for (let px0 = rx + 6; px0 < rx + rw - 4; px0 += 11) {
    const n = hash2d(px0, seed);
    const pr = 3 + Math.floor(n * 4);
    const py0 = ry + rh - 1 + (n > 0.55 ? 2 : 0);
    fillPixelEllipse(ctx, px0, py0 + 1, pr + 1, Math.max(2, Math.floor(pr * 0.55)) + 1, out);
    fillPixelEllipse(ctx, px0, py0, pr, Math.max(2, Math.floor(pr * 0.55)), mid);
    fillPixelEllipse(ctx, px0 - 1, py0 - 1, Math.max(2, pr - 2), Math.max(1, Math.floor(pr * 0.35)), hi);
  }
}

function drawIcicleFringe(
  ctx: CanvasRenderingContext2D,
  xStart: number,
  xEnd: number,
  y: number,
  step: number,
  seed: number
): void {
  for (let ix = Math.round(xStart); ix <= Math.round(xEnd); ix += step) {
    const n = hash2d(ix, seed);
    if (n < 0.22) continue;
    const len = 5 + Math.floor(n * 11);
    const iy = Math.round(y);
    rect(ctx, ix - 2, iy, 5, 2, '#67b7e8');
    rect(ctx, ix - 1, iy, 3, Math.max(2, Math.floor(len * 0.56)), '#e0f2fe');
    rect(ctx, ix, iy, 2, len, '#bae6fd');
    rect(ctx, ix, iy + len - 2, 1, 2, '#38bdf8');
    px(ctx, ix - 1, iy + 1, '#ffffff');
    px(ctx, ix, iy + 3, '#ffffff');
  }
}

// ============================================================================
// 3. 72×96 Offscreen-Cached Koi-Density Alpine NPC Sprite Baker (townNpcs.ts Quality!)
// ============================================================================

const NPC_SPRITE_W = 72;
const NPC_SPRITE_H = 96;
const NPC_WORLD_W = 36;
const NPC_WORLD_H = 48;
const NPC_OUTLINE = '#21130d';

interface ColorRamp {
  hi2: string;
  hi: string;
  base: string;
  sh: string;
  sh2: string;
}

function makeRamp(hex: string): ColorRamp {
  const [r, g, b] = hexToRgb(hex);
  const toHex = (vr: number, vg: number, vb: number) =>
    `#${Math.max(0, Math.min(255, Math.round(vr))).toString(16).padStart(2, '0')}${Math.max(0, Math.min(255, Math.round(vg))).toString(16).padStart(2, '0')}${Math.max(0, Math.min(255, Math.round(vb))).toString(16).padStart(2, '0')}`;
  const lift = (f: number, warm: number) =>
    toHex(r + (255 - r) * f + warm, g + (255 - g) * f + warm * 0.6, b + (255 - b) * f * 0.85);
  const drop = (f: number, cool: number) =>
    toHex(r * (1 - f) - cool * 0.4, g * (1 - f) - cool * 0.25, b * (1 - f) + cool * 0.45);
  return {
    hi2: lift(0.42, 5),
    hi: lift(0.22, 3),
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

const auroraNpcSpriteCache = new Map<string, HTMLCanvasElement>();

function releaseAuroraNpcCachePrefix(prefix: string): void {
  if (auroraNpcSpriteCache.size === 0) return;
  for (const [k, canvas] of auroraNpcSpriteCache) {
    if (k.startsWith(prefix)) {
      canvas.width = 0;
      canvas.height = 0;
      auroraNpcSpriteCache.delete(k);
    }
  }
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

// --- 3A. 雪狐店主「霜糖」 (72×96 Offscreen Koi-Density Sprite) ---
function getFrostFoxSprite(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const key = `frost_fox_${frame}_${blink ? 'b' : 'o'}`;
  const cached = auroraNpcSpriteCache.get(key);
  if (cached) return cached;

  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bob = frame === 1 ? -1 : 0;

  const snowFur = makeRamp('#f0f6fc');
  const berry = makeRamp('#be123c');
  const cream = makeRamp('#fef3c7');
  const apron = makeRamp('#fff7ed');
  const cocoa = makeRamp('#78350f');

  // 1. Lush fluffy snow-white fox plume tail peeking behind left shoulder
  const ty = 60 + bob;
  fillPixelEllipse(c, cx - 15, ty + 2, 11, 8, snowFur.sh);
  fillPixelEllipse(c, cx - 18, ty - 2, 10, 8, snowFur.base);
  fillPixelEllipse(c, cx - 20, ty - 5, 8, 5, '#ffffff');
  rect(c, cx - 27, ty - 9, 5, 4, '#ffffff');
  rect(c, cx - 22, ty + 3, 7, 2, '#cbd5e1');

  // 2. Berry-red cable-knit sweater torso + snowflake knit motif + cream apron
  const torsoTop = 47 + bob;
  const torsoBot = 76 + bob;
  rect(c, cx - 3, torsoTop - 4, 6, 5, snowFur.base);
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 10.2 + Math.sin(t * Math.PI) * 1.4, berry, {
    highlightRows: 2,
    shadowRows: 2,
    rimLeftHi: true,
  });
  // Cable-knit vertical cream ribs & tiny Nordic snowflake dots on sweater
  for (const kx of [cx - 6, cx - 1, cx + 4]) {
    rect(c, kx, torsoTop + 5, 2, 16, berry.hi);
    px(c, kx, torsoTop + 8, '#fda4af');
    px(c, kx, torsoTop + 14, '#fda4af');
  }
  // White cozy apron bib
  rect(c, cx - 6, torsoTop + 14, 12, 14, apron.base);
  hline(c, cx - 6, cx + 5, torsoTop + 14, '#ffffff');
  rect(c, cx - 5, torsoTop + 16, 10, 1, '#e2d3bd');

  // 3. Cozy wrapped cream wool scarf with golden tassel fringe
  rect(c, cx - 10, torsoTop - 1, 20, 6, cream.base);
  hline(c, cx - 9, cx + 8, torsoTop - 1, '#ffffff');
  hline(c, cx - 9, cx + 8, torsoTop + 4, cream.sh);
  // Scarf knit stripe accent & trailing end
  rect(c, cx - 7, torsoTop + 1, 14, 1, '#fb7185');
  rect(c, cx + 4, torsoTop + 4, 5, 9, cream.base);
  rect(c, cx + 5, torsoTop + 4, 2, 8, '#ffffff');
  rect(c, cx + 4, torsoTop + 12, 5, 2, '#f59e0b');

  // 4. Arms & paw holding a steaming ceramic cocoa mug + stirring spoon!
  // Left arm holding mug near counter
  rect(c, cx - 13, torsoTop + 4, 5, 11, berry.base);
  rect(c, cx - 13, torsoTop + 4, 2, 9, berry.hi);
  rect(c, cx - 13, torsoTop + 13, 5, 3, cream.base); // knit cuff
  fillPixelEllipse(c, cx - 10, torsoTop + 17, 3, 3, '#ffffff');
  // Right arm cheerfully stirring / raising warm mug!
  const stirY = frame === 1 ? -2 : 0;
  drawPixelLine(c, cx + 9, torsoTop + 5, cx + 14, torsoTop + 10 + stirY, berry.base, 5);
  drawPixelLine(c, cx + 9, torsoTop + 4, cx + 13, torsoTop + 9 + stirY, berry.hi, 2);
  rect(c, cx + 12, torsoTop + 9 + stirY, 4, 3, cream.base);
  fillPixelEllipse(c, cx + 16, torsoTop + 11 + stirY, 3, 3, '#ffffff');
  // Ceramic berry-red mug with frothy marshmallow top held in paw!
  const mx = cx + 15;
  const my = torsoTop + 4 + stirY;
  rect(c, mx, my, 8, 8, '#e11d48');
  rect(c, mx + 1, my + 1, 2, 6, '#fda4af');
  rect(c, mx + 7, my + 2, 2, 4, '#be123c');
  rect(c, mx + 1, my - 1, 6, 2, '#ffffff'); // marshmallows
  px(c, mx + 2, my - 2, '#fffbeb');
  px(c, mx + 5, my - 2, '#fde68a');
  px(c, mx + 3, my + 1, cocoa.base);

  // 5. Tall pointed snow-white fox ears with soft sakura-pink inner fur & frost tufts!
  const headTop = 21 + bob;
  const headBot = 45 + bob;
  const headCx = cx;

  // Left fox ear
  for (let row = 0; row < 17; row++) {
    const y = headTop - 15 + row;
    const w = Math.max(2, Math.round(2 + (row / 16) * 10));
    const x = headCx - 15 + Math.round((row / 16) * 3);
    const col = row < 3 ? '#94a3b8' : snowFur.base;
    rect(c, x, y, w, 1, col);
    if (row >= 3 && row < 15) px(c, x, y, '#ffffff');
    if (row >= 5 && w >= 5) {
      rect(c, x + 3, y, Math.max(2, w - 5), 1, row > 11 ? '#fbcfe8' : '#f9a8d4');
    }
  }
  rect(c, headCx - 10, headTop - 2, 3, 2, '#ffffff');

  // Right fox ear
  for (let row = 0; row < 17; row++) {
    const y = headTop - 15 + row;
    const w = Math.max(2, Math.round(2 + (row / 16) * 10));
    const x = headCx + 4 + Math.round((1 - row / 16) * 3);
    const col = row < 3 ? '#94a3b8' : snowFur.base;
    rect(c, x, y, w, 1, col);
    if (row >= 3 && row < 15) px(c, x + w - 1, y, snowFur.sh);
    if (row >= 5 && w >= 5) {
      rect(c, x + 2, y, Math.max(2, w - 5), 1, row > 11 ? '#fbcfe8' : '#f9a8d4');
    }
  }
  rect(c, headCx + 7, headTop - 2, 3, 2, '#ffffff');

  // 6. Sculpted V-shaped snow-fox head + fluffy cheek tufts + cute muzzle
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.3) return 13.5 * (0.58 + (t / 0.3) * 0.32);
      if (t < 0.64) return 13.5 * (0.9 + ((t - 0.3) / 0.34) * 0.16);
      const u = (t - 0.64) / 0.36;
      return 13.5 * (1.06 * (1 - u * 0.64));
    },
    snowFur,
    { highlightRows: 4, shadowRows: 2, rimLeftHi: true }
  );
  // Fluffy forehead tuft
  rect(c, headCx - 4, headTop - 2, 8, 3, '#ffffff');
  rect(c, headCx - 2, headTop - 3, 4, 2, '#ffffff');
  // Fluffy symmetrical cheek fur tufts
  rect(c, headCx - 16, headTop + 12, 5, 4, '#ffffff');
  rect(c, headCx - 18, headTop + 13, 3, 2, '#ffffff');
  rect(c, headCx + 11, headTop + 12, 5, 4, snowFur.base);
  rect(c, headCx + 15, headTop + 13, 3, 2, '#ffffff');

  // Soft snow-white muzzle & dainty rose-dark nose + happy smile
  fillPixelEllipse(c, headCx, headTop + 17, 6, 4, '#ffffff');
  rect(c, headCx - 2, headTop + 15, 4, 2, '#334155');
  px(c, headCx - 1, headTop + 15, '#94a3b8');
  px(c, headCx, headTop + 17, '#334155');
  hline(c, headCx - 3, headCx + 2, headTop + 19, '#be123c');
  px(c, headCx - 4, headTop + 18, '#be123c');
  px(c, headCx + 3, headTop + 18, '#be123c');

  // 7. Expressive sparkling ruby-amber anime/furry eyes with crisp white catchlights & rosy blush!
  const eyeY = headTop + 8;
  if (blink) {
    hline(c, headCx - 8, headCx - 4, eyeY + 3, NPC_OUTLINE);
    px(c, headCx - 9, eyeY + 4, NPC_OUTLINE);
    px(c, headCx - 3, eyeY + 4, NPC_OUTLINE);
    hline(c, headCx + 4, headCx + 8, eyeY + 3, NPC_OUTLINE);
    px(c, headCx + 3, eyeY + 4, NPC_OUTLINE);
    px(c, headCx + 9, eyeY + 4, NPC_OUTLINE);
  } else {
    // Left eye
    rect(c, headCx - 8, eyeY, 4, 6, '#1e1018');
    hline(c, headCx - 9, headCx - 4, eyeY, '#1e1018');
    rect(c, headCx - 7, eyeY + 3, 3, 3, '#e11d48');
    rect(c, headCx - 7, eyeY + 4, 2, 2, '#fb7185');
    rect(c, headCx - 8, eyeY + 1, 2, 2, '#ffffff');
    px(c, headCx - 5, eyeY + 4, '#fff1f2');
    // Right eye
    rect(c, headCx + 4, eyeY, 4, 6, '#1e1018');
    hline(c, headCx + 4, headCx + 9, eyeY, '#1e1018');
    rect(c, headCx + 4, eyeY + 3, 3, 3, '#e11d48');
    rect(c, headCx + 5, eyeY + 4, 2, 2, '#fb7185');
    rect(c, headCx + 4, eyeY + 1, 2, 2, '#ffffff');
    px(c, headCx + 7, eyeY + 4, '#fff1f2');
  }
  // Rosy warm winter blush cheeks
  rect(c, headCx - 11, eyeY + 6, 4, 2, '#fda4af');
  rect(c, headCx + 7, eyeY + 6, 4, 2, '#fda4af');
  px(c, headCx - 10, eyeY + 6, '#fecdd3');
  px(c, headCx + 8, eyeY + 6, '#fecdd3');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  if (!outlined) return null;
  auroraNpcSpriteCache.set(key, outlined);
  return outlined;
}

// --- 3B. 北极熊守望「冰岩」 (72×96 Offscreen Koi-Density Sprite) ---
function getPolarRangerSprite(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const key = `polar_ranger_${frame}_${blink ? 'b' : 'o'}`;
  const cached = auroraNpcSpriteCache.get(key);
  if (cached) return cached;

  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 33;
  const bob = frame === 1 ? -1 : 0;

  const bearFur = makeRamp('#edf4fc');
  const coat = makeRamp('#1e3a5f');
  const fleece = makeRamp('#f8fafc');
  const leather = makeRamp('#78350f');
  const boot = makeRamp('#3d2010');
  const gold = makeRamp('#f59e0b');

  // 1. Sturdy fur-trimmed winter ranger boots & dark trousers (feet end at y=89)
  const drawBearLeg = (lx: number) => {
    rect(c, lx, 72, 8, 9, '#17253d');
    rect(c, lx + 1, 72, 2, 8, '#284066');
    // Fur cuff & rugged leather snow boot
    rect(c, lx - 1, 79, 10, 3, fleece.base);
    hline(c, lx - 1, lx + 8, 79, '#ffffff');
    rect(c, lx - 1, 82, 10, 7, boot.base);
    rect(c, lx + 1, 83, 4, 3, boot.hi);
    rect(c, lx - 1, 88, 11, 2, '#1c0e06');
  };
  drawBearLeg(cx - 10);
  drawBearLeg(cx + 2);

  // 2. Broad, cozy navy alpine ranger greatcoat with plush white fleece collar, hem & gold buttons
  const torsoTop = 44 + bob;
  const torsoBot = 75 + bob;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 12.6 + Math.sin(t * Math.PI) * 2.2, coat, {
    highlightRows: 2,
    shadowRows: 2,
    rimLeftHi: true,
  });
  // Coat lapels & front seam
  rect(c, cx - 1, torsoTop + 5, 2, 26, coat.sh2);
  // Plush snow-white fur trim hem along bottom of greatcoat
  rect(c, cx - 13, torsoBot - 4, 26, 5, fleece.base);
  hline(c, cx - 12, cx + 11, torsoBot - 4, '#ffffff');
  hline(c, cx - 12, cx + 11, torsoBot, fleece.sh);
  // Thick fur shawl collar around broad shoulders
  fillPixelEllipse(c, cx, torsoTop + 2, 13, 5, fleece.base);
  fillPixelEllipse(c, cx - 2, torsoTop + 1, 10, 3, '#ffffff');
  // Sturdy brown leather belt with gleaming brass buckle
  rect(c, cx - 14, torsoTop + 17, 28, 4, leather.base);
  hline(c, cx - 13, cx + 12, torsoTop + 17, leather.hi);
  rect(c, cx - 3, torsoTop + 16, 6, 6, gold.sh);
  rect(c, cx - 2, torsoTop + 17, 4, 4, gold.hi);
  px(c, cx - 1, torsoTop + 18, '#fef9c3');
  // Double-breasted polished brass coat buttons
  for (const by of [torsoTop + 8, torsoTop + 13, torsoTop + 23]) {
    rect(c, cx - 5, by, 2, 2, gold.hi);
    rect(c, cx + 3, by, 2, 2, gold.hi);
  }

  // 3. Left resting arm + Right outstretched arm holding glowing brass ranger lantern!
  rect(c, cx - 17, torsoTop + 4, 6, 16, coat.base);
  rect(c, cx - 17, torsoTop + 4, 2, 14, coat.hi);
  rect(c, cx - 17, torsoTop + 17, 6, 3, fleece.base);
  fillPixelEllipse(c, cx - 14, torsoTop + 22, 4, 3, bearFur.base);
  px(c, cx - 15, torsoTop + 21, '#ffffff');

  // Right outstretched arm & white polar bear paw holding brass lantern hook
  const armLift = frame === 1 ? -1 : 0;
  drawPixelLine(c, cx + 12, torsoTop + 7, cx + 21, torsoTop + 9 + armLift, coat.base, 6);
  drawPixelLine(c, cx + 12, torsoTop + 5, cx + 20, torsoTop + 7 + armLift, coat.hi, 2);
  rect(c, cx + 19, torsoTop + 6 + armLift, 3, 6, fleece.base);
  fillPixelEllipse(c, cx + 24, torsoTop + 9 + armLift, 4, 3, '#ffffff');

  // Hanging ornate brass lantern right in his paw (cx+26, y=56..70)
  const lx = cx + 26;
  const ly = torsoTop + 13 + armLift;
  rect(c, lx - 1, ly - 3, 2, 4, '#5c3317'); // handle
  rect(c, lx - 5, ly, 10, 3, '#b45309'); // lantern roof
  rect(c, lx - 3, ly - 1, 6, 2, '#f59e0b');
  rect(c, lx - 4, ly + 3, 8, 9, '#fef08a'); // glowing glass core
  rect(c, lx - 2, ly + 4, 4, 6, '#ffffff'); // bright flame core
  rect(c, lx - 4, ly + 3, 1, 9, '#78350f'); // cage bars
  rect(c, lx + 3, ly + 3, 1, 9, '#78350f');
  rect(c, lx - 5, ly + 12, 10, 3, '#92400e'); // lantern base

  // 4. Broad sculpted Polar Bear Head, plush rounded bear ears & warm oval snout!
  const headTop = 18 + bob;
  const headBot = 45 + bob;
  // Plush rounded polar bear ears
  fillPixelEllipse(c, cx - 12, headTop + 3, 5, 5, bearFur.base);
  fillPixelEllipse(c, cx - 13, headTop + 2, 3, 3, '#ffffff');
  fillPixelEllipse(c, cx - 12, headTop + 4, 2, 2, '#cbd5e1');
  fillPixelEllipse(c, cx + 12, headTop + 3, 5, 5, bearFur.base);
  fillPixelEllipse(c, cx + 11, headTop + 2, 3, 3, '#ffffff');
  fillPixelEllipse(c, cx + 12, headTop + 4, 2, 2, '#cbd5e1');

  // Sculpted broad bear head
  fillSculptedShape(
    c,
    cx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.25) return 14.5 * (0.68 + (t / 0.25) * 0.28);
      if (t < 0.72) return 14.5 * (0.96 + Math.sin(((t - 0.25) / 0.47) * Math.PI) * 0.1);
      const u = (t - 0.72) / 0.28;
      return 14.5 * (0.96 * (1 - u * 0.36));
    },
    bearFur,
    { highlightRows: 4, shadowRows: 2, rimLeftHi: true }
  );

  // Ranger badge cap emblem / soft brow tufts
  rect(c, cx - 7, headTop + 6, 4, 2, '#94a3b8');
  rect(c, cx + 4, headTop + 6, 4, 2, '#94a3b8');

  // Gentle warm eyes with crisp white catchlights
  const eyeY = headTop + 10;
  if (blink) {
    hline(c, cx - 8, cx - 5, eyeY + 2, NPC_OUTLINE);
    hline(c, cx + 5, cx + 8, eyeY + 2, NPC_OUTLINE);
  } else {
    rect(c, cx - 8, eyeY, 4, 4, '#0f172a');
    px(c, cx - 8, eyeY, '#ffffff');
    px(c, cx - 6, eyeY + 3, '#38bdf8');
    rect(c, cx + 4, eyeY, 4, 4, '#0f172a');
    px(c, cx + 4, eyeY, '#ffffff');
    px(c, cx + 6, eyeY + 3, '#38bdf8');
  }
  // Warm rosy cheeks
  rect(c, cx - 12, eyeY + 4, 3, 2, '#fbcfe8');
  rect(c, cx + 9, eyeY + 4, 3, 2, '#fbcfe8');

  // Sculpted oval polar bear snout, glossy dark bear nose & friendly smile!
  fillPixelEllipse(c, cx, headTop + 18, 7, 5, '#dce8f5');
  fillPixelEllipse(c, cx - 1, headTop + 17, 6, 4, '#ffffff');
  // Oval shiny bear nose
  fillPixelEllipse(c, cx, headTop + 15, 4, 3, '#1e293b');
  rect(c, cx - 2, headTop + 14, 2, 1, '#94a3b8');
  // Warm bear smile
  rect(c, cx, headTop + 18, 1, 3, '#334155');
  hline(c, cx - 3, cx + 3, headTop + 21, '#334155');
  px(c, cx - 4, headTop + 20, '#334155');
  px(c, cx + 4, headTop + 20, '#334155');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  if (!outlined) return null;
  auroraNpcSpriteCache.set(key, outlined);
  return outlined;
}

// --- 3C. 企鹅滑冰教练「圆滚滚」 (72×96 Offscreen Koi-Density Sprite) ---
function getPenguinCoachSprite(frame: 0 | 1, blink: boolean): HTMLCanvasElement | null {
  const key = `penguin_coach_${frame}_${blink ? 'b' : 'o'}`;
  const cached = auroraNpcSpriteCache.get(key);
  if (cached) return cached;

  const rawPair = createRawSpriteCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 36;
  const bob = frame === 1 ? -2 : 0;

  const slate = makeRamp('#1e293b');
  const belly = makeRamp('#f8fafc');
  const beak = makeRamp('#f97316');
  const teal = makeRamp('#0d9488');
  const crimson = makeRamp('#e11d48');

  // 1. Orange webbed feet + gleaming silver ice-skate boots & blades!
  const lFootY = frame === 1 ? 82 : 84;
  const rFootY = frame === 1 ? 84 : 82;
  const drawSkateFoot = (fx: number, fy: number) => {
    rect(c, fx - 4, fy, 9, 4, beak.base);
    hline(c, fx - 3, fx + 4, fy, beak.hi);
    // Silver skate blade stanchions + polished curved runner
    rect(c, fx - 2, fy + 4, 2, 2, '#94a3b8');
    rect(c, fx + 2, fy + 4, 2, 2, '#94a3b8');
    rect(c, fx - 6, fy + 6, 13, 2, '#cbd5e1');
    hline(c, fx - 5, fx + 7, fy + 6, '#ffffff');
    px(c, fx + 7, fy + 5, '#ffffff');
  };
  drawSkateFoot(cx - 7, lFootY);
  drawSkateFoot(cx + 7, rFootY);

  // 2. Plump round sculpted Emperor Penguin body (teardrop silhouette!)
  const bodyTop = 44 + bob;
  const bodyBot = 83 + bob;
  fillSculptedShape(
    c,
    cx,
    bodyTop,
    bodyBot,
    (t) => {
      if (t < 0.25) return 15.5 * (0.68 + (t / 0.25) * 0.26);
      if (t < 0.72) return 15.5 * (0.94 + Math.sin(((t - 0.25) / 0.47) * Math.PI) * 0.14);
      const u = (t - 0.72) / 0.28;
      return 15.5 * (0.94 * (1 - u * 0.46));
    },
    slate,
    { highlightRows: 2, shadowRows: 3, rimLeftHi: true }
  );

  // Soft snow-white plump belly with warm golden-cream emperor chest gradient!
  fillSculptedShape(
    c,
    cx + 1,
    bodyTop + 4,
    bodyBot - 3,
    (t) => {
      const s = Math.sin(t * Math.PI);
      return Math.max(4, 11.2 * Math.pow(s, 0.55));
    },
    belly,
    { highlightRows: 3, shadowRows: 2, rimLeftHi: false }
  );
  // Warm golden emperor chest tint
  fillPixelEllipse(c, cx + 1, bodyTop + 9, 8, 4, '#fef08a');
  fillPixelEllipse(c, cx + 1, bodyTop + 11, 7, 3, '#fef9c3');

  // 3. Expressive flapping penguin flippers!
  const flapUp = frame === 1 ? -5 : 3;
  drawPixelLine(c, cx - 14, bodyTop + 10, cx - 23, bodyTop + 16 + flapUp, slate.base, 6);
  drawPixelLine(c, cx - 14, bodyTop + 9, cx - 22, bodyTop + 14 + flapUp, slate.hi, 2);
  drawPixelLine(c, cx + 14, bodyTop + 10, cx + 23, bodyTop + 14 - flapUp, slate.base, 6);
  drawPixelLine(c, cx + 14, bodyTop + 9, cx + 22, bodyTop + 12 - flapUp, slate.hi, 2);

  // 4. Sculpted Emperor Penguin head with golden ear patches, bright beak & sparkling eyes!
  const headTop = 24 + bob;
  const headBot = 48 + bob;
  fillSculptedShape(
    c,
    cx,
    headTop,
    headBot,
    (t) => 12.2 * Math.sin(Math.min(1, Math.max(0.08, t)) * Math.PI * 0.88 + 0.12),
    slate,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Vibrant golden-amber emperor cheek/ear patches
  fillPixelEllipse(c, cx - 8, headTop + 15, 4, 5, '#f59e0b');
  fillPixelEllipse(c, cx - 8, headTop + 14, 3, 3, '#fde047');
  fillPixelEllipse(c, cx + 9, headTop + 15, 4, 5, '#f59e0b');
  fillPixelEllipse(c, cx + 9, headTop + 14, 3, 3, '#fde047');

  // Expressive sparkling eyes with double catchlights!
  const eyeY = headTop + 10;
  if (blink) {
    hline(c, cx - 7, cx - 3, eyeY + 2, '#ffffff');
    hline(c, cx + 4, cx + 8, eyeY + 2, '#ffffff');
  } else {
    fillPixelEllipse(c, cx - 5, eyeY + 2, 3, 3, '#020617');
    rect(c, cx - 6, eyeY, 2, 2, '#ffffff');
    px(c, cx - 4, eyeY + 3, '#67e8f9');
    fillPixelEllipse(c, cx + 6, eyeY + 2, 3, 3, '#020617');
    rect(c, cx + 5, eyeY, 2, 2, '#ffffff');
    px(c, cx + 7, eyeY + 3, '#67e8f9');
  }

  // Sculpted bright orange penguin beak pointing cheerily forward
  fillPixelEllipse(c, cx + 1, headTop + 16, 5, 3, beak.base);
  rect(c, cx - 2, headTop + 14, 6, 2, beak.hi);
  rect(c, cx - 1, headTop + 17, 5, 2, beak.sh);
  px(c, cx, headTop + 14, '#fef08a');

  // 5. Cozy crimson knit scarf wrapped around neck + fluttering tail!
  rect(c, cx - 12, bodyTop + 1, 24, 5, crimson.base);
  hline(c, cx - 11, cx + 10, bodyTop + 1, crimson.hi);
  hline(c, cx - 11, cx + 10, bodyTop + 5, crimson.sh);
  // Fluttering scarf tail streaming back
  const sf = frame === 1 ? -2 : 0;
  rect(c, cx - 18, bodyTop + 3 + sf, 8, 5, crimson.base);
  rect(c, cx - 22, bodyTop + 5 + sf, 6, 4, crimson.sh);
  rect(c, cx - 17, bodyTop + 4 + sf, 5, 1, '#fef08a');

  // 6. Shiny silver coach whistle dangling on bright red lanyard!
  drawPixelLine(c, cx - 4, bodyTop + 5, cx + 1, bodyTop + 14, '#ef4444', 1);
  drawPixelLine(c, cx + 6, bodyTop + 5, cx + 2, bodyTop + 14, '#ef4444', 1);
  rect(c, cx - 2, bodyTop + 13, 7, 4, '#94a3b8');
  rect(c, cx - 1, bodyTop + 13, 5, 2, '#e2e8f0');
  px(c, cx, bodyTop + 13, '#ffffff');
  px(c, cx + 4, bodyTop + 15, '#334155');

  // 7. Teal & Crimson Striped Knit Beanie with fluffy bouncing white pom-pom!
  fillSculptedShape(
    c,
    cx,
    headTop - 9,
    headTop + 7,
    (t) => 13.4 * Math.pow(Math.sin(Math.min(1, t * 0.85 + 0.15) * Math.PI * 0.65), 0.72),
    teal,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Festive crimson & cream knit stripes across beanie
  rect(c, cx - 11, headTop - 2, 22, 3, crimson.base);
  hline(c, cx - 10, cx + 9, headTop - 2, crimson.hi);
  rect(c, cx - 13, headTop + 3, 26, 4, teal.hi);
  // Ribbed knit beanie brim notches
  for (let rx0 = cx - 11; rx0 <= cx + 10; rx0 += 4) {
    rect(c, rx0, headTop + 3, 1, 4, teal.sh);
  }
  // Fluffy snow-white pom-pom on top!
  fillPixelEllipse(c, cx, headTop - 11, 5, 4, '#e2e8f0');
  fillPixelEllipse(c, cx - 1, headTop - 12, 4, 3, '#ffffff');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  if (!outlined) return null;
  auroraNpcSpriteCache.set(key, outlined);
  return outlined;
}

// ============================================================================
// 4. Cached Static Hi-Res Sky (Bayer 4×4 Dither), Faceted Peaks & Pine Ridge
// ============================================================================

const skyBackdropCache = new Map<SkyMode, HTMLCanvasElement>();
const terrainBackdropCache = new Map<SkyMode, HTMLCanvasElement>();

function releaseFallbackBackdropCaches(): void {
  if (skyBackdropCache.size > 0) {
    for (const canvas of skyBackdropCache.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    skyBackdropCache.clear();
  }
  if (terrainBackdropCache.size > 0) {
    for (const canvas of terrainBackdropCache.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    terrainBackdropCache.clear();
  }
}

function drawBayerSkyBand(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  height: number,
  colorA: string,
  colorB: string
): void {
  for (let y = 0; y < height; y += 2) {
    const ratio = y / Math.max(1, height - 2);
    const by = (y >> 1) & 3;
    for (let x = 0; x < HIRES_W; x += 2) {
      const thresh = BAYER4[by][(x >> 1) & 3] / 16;
      ctx.fillStyle = ratio > thresh ? colorB : colorA;
      ctx.fillRect(x, yStart + y, 2, 2);
    }
  }
}

function getSkyAndMountainCache(skyMode: SkyMode): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = skyBackdropCache.get(skyMode);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = HIRES_W;
  canvas.height = 410;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  ctx.imageSmoothingEnabled = false;

  // 1. Multi-step Bayer 4×4 Ordered Dithered Alpine Sky
  const stops =
    skyMode === 'day'
      ? ['#1d4f8a', '#3574b5', '#5ea1d9', '#94ccf0', '#cdeafd', '#e6f5ff']
      : skyMode === 'sunset'
        ? ['#0f1030', '#241a52', '#52296d', '#984073', '#d97673', '#f7b28b']
        : ['#040818', '#08112b', '#0f1e45', '#173061', '#1f447a', '#2a568f'];

  const bandHeights = [66, 68, 70, 74, 72];
  let curY = 0;
  for (let i = 0; i < bandHeights.length; i++) {
    drawBayerSkyBand(ctx, curY, bandHeights[i], stops[i], stops[i + 1]);
    curY += bandHeights[i];
  }
  rect(ctx, 0, curY, HIRES_W, 410 - curY, stops[stops.length - 1]);

  skyBackdropCache.set(skyMode, canvas);
  return canvas;
}

function drawSculptedPixelCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  skyMode: SkyMode
): void {
  const shCol = skyMode === 'night' ? '#21365e' : skyMode === 'sunset' ? '#9e5d84' : '#a7c6e3';
  const midCol = skyMode === 'night' ? '#365282' : skyMode === 'sunset' ? '#e59fb5' : '#dbeeff';
  const litCol = skyMode === 'night' ? '#5878ab' : skyMode === 'sunset' ? '#fde2d8' : '#f8fcff';
  const hiCol = skyMode === 'night' ? '#7a9bcc' : skyMode === 'sunset' ? '#fff4eb' : '#ffffff';

  const puffs: readonly [number, number, number, number][] = [
    [-28, 6, 18, 9],
    [28, 7, 18, 9],
    [-14, 2, 24, 12],
    [14, 3, 22, 11],
    [0, -4, 26, 14],
    [-8, -9, 16, 10],
    [10, -7, 15, 9],
  ];

  ctx.save();
  try {
  ctx.globalAlpha = skyMode === 'night' ? 0.55 : skyMode === 'sunset' ? 0.85 : 0.92;
  for (const [ox, oy, rx, ry] of puffs) {
    fillPixelEllipse(ctx, cx + ox * scale, cy + oy * scale + 5 * scale, rx * scale, ry * scale, shCol);
  }
  for (const [ox, oy, rx, ry] of puffs) {
    fillPixelEllipse(ctx, cx + ox * scale, cy + oy * scale + 2 * scale, rx * scale, ry * scale, midCol);
  }
  for (const [ox, oy, rx, ry] of puffs) {
    fillPixelEllipse(ctx, cx + ox * scale, cy + oy * scale, rx * scale * 0.94, ry * scale * 0.88, litCol);
    fillPixelEllipse(
      ctx,
      cx + ox * scale - 2 * scale,
      cy + oy * scale - 2 * scale,
      rx * scale * 0.6,
      ry * scale * 0.45,
      hiCol
    );
  }
  } finally {
    ctx.restore();
  }
}

function drawFacetedMountainsAndPineRidge(ctx: CanvasRenderingContext2D, skyMode: SkyMode, t: number): void {
  const farCol = skyMode === 'night' ? '#132447' : skyMode === 'sunset' ? '#4d3266' : '#7ba6cf';
  const mLit = skyMode === 'night' ? '#253f6e' : skyMode === 'sunset' ? '#784e87' : '#6f9ec9';
  const mSh = skyMode === 'night' ? '#112142' : skyMode === 'sunset' ? '#3d2554' : '#4a77a3';
  const mDeep = skyMode === 'night' ? '#0b1730' : skyMode === 'sunset' ? '#29173b' : '#365e87';
  const snowLit = skyMode === 'night' ? '#b8d7f5' : skyMode === 'sunset' ? '#fde2da' : '#ffffff';
  const snowSh = skyMode === 'night' ? '#6b8eb8' : skyMode === 'sunset' ? '#c293ba' : '#bfdcf5';

  // Far misty glacier backdrop range
  for (let x = 0; x < HIRES_W; x += 4) {
    const ridge =
      238 -
      Math.sin(x * 0.0055 + 0.9) * 42 -
      Math.sin(x * 0.014 + 2.2) * 18 -
      Math.abs(Math.sin(x * 0.009)) * 18;
    const ry = Math.round(ridge);
    rect(ctx, x, ry, 4, 360 - ry, farCol);
  }

  // Primary faceted craggy alpine peaks with sunlit vs shaded ice faces
  const peaks = [
    { cx: 112, topY: 162, halfW: 196, snowLine: 266 },
    { cx: 368, topY: 136, halfW: 230, snowLine: 256 },
    { cx: 648, topY: 158, halfW: 220, snowLine: 264 },
    { cx: 924, topY: 130, halfW: 235, snowLine: 252 },
    { cx: 1188, topY: 152, halfW: 210, snowLine: 260 },
  ];

  for (const pk of peaks) {
    const xStart = Math.max(0, pk.cx - pk.halfW);
    const xEnd = Math.min(HIRES_W, pk.cx + pk.halfW);
    for (let x = xStart; x < xEnd; x += 2) {
      const dist = Math.abs(x - pk.cx) / pk.halfW;
      const crag =
        Math.sin(x * 0.044 + pk.cx) * 7 +
        Math.sin(x * 0.105 + pk.topY) * 3 +
        (hash2d(x, pk.cx) - 0.5) * 2;
      const yTop = Math.round(pk.topY + Math.pow(dist, 0.9) * (358 - pk.topY) + crag * dist);
      if (yTop >= 358) continue;

      const spineX = pk.cx + Math.round(Math.sin((yTop - pk.topY) * 0.032 + pk.cx) * 16);
      const isLit = x < spineX;
      rect(ctx, x, yTop, 2, 360 - yTop, isLit ? mLit : mSh);

      // Rocky crag facets
      if (isLit && hash2d(x >> 2, yTop >> 3) > 0.68) {
        rect(ctx, x, yTop + 10, 2, 22, mSh);
      } else if (!isLit && hash2d(x >> 2, yTop >> 3) > 0.68) {
        rect(ctx, x, yTop + 12, 2, 20, mDeep);
      }

      // Jagged glacial snow cap following ridge contours
      const snowEdge =
        pk.snowLine + Math.round(Math.sin(x * 0.075) * 14 + Math.cos(x * 0.18) * 6);
      if (yTop < snowEdge) {
        const snowH = Math.min(snowEdge - yTop, 358 - yTop);
        rect(ctx, x, yTop, 2, snowH, isLit ? snowLit : snowSh);
      }
    }
  }

  // Soft drifting alpine valley mist hovering at the mountain feet
  ctx.save();
  try {
  const mistCol = skyMode === 'night' ? '#36527d' : skyMode === 'sunset' ? '#fbcfe8' : '#e0f2fe';
  const mistDrift = Math.round(Math.sin(t * 0.35) * 22);
  ctx.globalAlpha = skyMode === 'night' ? 0.16 : 0.28;
  rect(ctx, 0, 296, HIRES_W, 30, mistCol);
  ctx.globalAlpha = skyMode === 'night' ? 0.12 : 0.2;
  for (let i = 0; i < 9; i++) {
    const mx = ((i * 168 + mistDrift + HIRES_W) % (HIRES_W + 160)) - 80;
    fillPixelEllipse(ctx, mx, 312 + (i % 3) * 8, 92, 12, mistCol);
  }
  } finally {
    ctx.restore();
  }

  // Rolling snow-blanketed foothill silhouette
  const hillBack = skyMode === 'night' ? '#385880' : skyMode === 'sunset' ? '#8c6996' : '#c6def2';
  for (let x = 0; x < HIRES_W; x += 4) {
    const hy = Math.round(318 - Math.sin(x * 0.008 + 0.5) * 16 - Math.sin(x * 0.022) * 6);
    rect(ctx, x, hy, 4, 360 - hy, hillBack);
  }

  // Continuous distant snow-dusted spruce pine forest silhouette ridge (y = 290..356)
  const spruceMid = skyMode === 'night' ? '#122c38' : skyMode === 'sunset' ? '#243a4d' : '#244d52';
  const spruceDeep = skyMode === 'night' ? '#0a1c26' : skyMode === 'sunset' ? '#162638' : '#16353a';
  const capMid = skyMode === 'night' ? '#8cb2d9' : skyMode === 'sunset' ? '#e8c4db' : '#d8ecfc';
  const capHi = skyMode === 'night' ? '#c2dff7' : skyMode === 'sunset' ? '#fff0f5' : '#ffffff';

  for (let tx = 4; tx < HIRES_W; tx += 10) {
    const n = hash2d(tx, 77);
    const baseRidge = 342 - Math.sin(tx * 0.009 + 1.8) * 12 - Math.sin(tx * 0.028) * 5;
    const treeH = 20 + Math.floor(n * 22);
    const topY = Math.round(baseRidge - treeH);
    for (let dy = 0; dy < treeH + 14; dy += 2) {
      const progress = dy / Math.max(1, treeH);
      const notch = dy % 6 === 0 ? -2 : 0;
      const halfW = Math.max(1, Math.round(progress * 7.8) + notch);
      rect(ctx, tx - halfW, topY + dy, halfW * 2, 2, dy > treeH - 4 ? spruceDeep : spruceMid);
      if (dy < treeH * 0.44 || (dy % 6 === 2 && dy < treeH - 2)) {
        rect(ctx, tx - halfW, topY + dy, Math.max(2, halfW * 2 - 1), 2, capMid);
        rect(ctx, tx - halfW, topY + dy, Math.max(1, halfW), 2, capHi);
      }
    }
  }
  // Forest treeline dark base border
  for (let x = 0; x < HIRES_W; x += 4) {
    const fy = Math.round(344 - Math.sin(x * 0.013) * 4);
    rect(ctx, x, fy, 4, 356 - fy, spruceDeep);
  }
}

function drawAuroraSkyAndPeaks(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode): void {
  // 1. Blit cached Bayer 4×4 ordered dithered sky
  const skyCache = getSkyAndMountainCache(skyMode);
  if (skyCache) {
    ctx.drawImage(skyCache, 0, 0);
  }

  // 2. Twinkling northern stars (vivid at night, emerging at sunset)
  if (skyMode !== 'day') {
    const starCount = skyMode === 'night' ? 110 : 48;
    for (let i = 0; i < starCount; i++) {
      const sx = Math.floor(hash2d(i, 19) * HIRES_W);
      const sy = Math.floor(hash2d(i, 41) * (skyMode === 'night' ? 236 : 148));
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (1.8 + (i % 4) * 0.7) + i * 2.1));
      const a = (skyMode === 'night' ? 0.94 : 0.6) * tw;
      const col =
        i % 7 === 0
          ? `rgba(167, 243, 208, ${a.toFixed(2)})`
          : i % 5 === 0
            ? `rgba(216, 180, 254, ${a.toFixed(2)})`
            : `rgba(248, 250, 252, ${a.toFixed(2)})`;
      const sz = i % 11 === 0 ? 3 : 2;
      rect(ctx, sx, sy, sz, sz, col);
      if (i % 13 === 0 && tw > 0.76) {
        rect(ctx, sx - 3, sy + 1, 9, 1, col);
        rect(ctx, sx + 1, sy - 3, 1, 9, col);
      }
    }
  }

  // 3. Celestial Body (Pixel Winter Sun / Alpenglow Sun / Arctic Crescent Moon)
  if (skyMode === 'day') {
    drawPixelGlow(ctx, 592, 92, 68, '#fffbeb', 0.42, 68, 4);
    fillPixelEllipse(ctx, 592, 92, 18, 18, '#fef3c7');
    fillPixelEllipse(ctx, 592, 92, 13, 13, '#ffffff');
  } else if (skyMode === 'sunset') {
    drawPixelGlow(ctx, 624, 212, 86, '#fdba74', 0.38, 86, 4);
    fillPixelEllipse(ctx, 624, 212, 24, 24, '#fed7aa');
    fillPixelEllipse(ctx, 624, 212, 17, 17, '#fff7ed');
  } else {
    drawPixelGlow(ctx, 1032, 74, 52, '#bae6fd', 0.3, 52, 4);
    fillPixelEllipse(ctx, 1032, 74, 18, 18, '#f8fafc');
    fillPixelEllipse(ctx, 1041, 69, 15, 15, '#08112b');
    px(ctx, 1020, 70, '#ffffff');
    px(ctx, 1022, 80, '#e0f2fe');
  }

  // 4. Shimmering Pixel Aurora Borealis Curtains (crisp 4px vertical columns!)
  const auroraIntensity = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.8 : 0.24;
  const ribbons = [
    { xStart: 40, xEnd: 948, baseY: 94, amp1: 28, amp2: 14, speed: 0.72, colHeight: 92, phase: 0.0 },
    { xStart: 310, xEnd: 1246, baseY: 66, amp1: 24, amp2: 12, speed: 0.56, colHeight: 78, phase: 2.35 },
  ] as const;

  for (let r = 0; r < ribbons.length; r++) {
    const rb = ribbons[r];
    for (let x = rb.xStart; x <= rb.xEnd; x += 6) {
      const u = (x - rb.xStart) / (rb.xEnd - rb.xStart);
      const edgeFade = Math.sin(u * Math.PI);
      const wave =
        Math.sin(u * 6.8 - t * rb.speed + rb.phase) * rb.amp1 +
        Math.sin(u * 13.5 + t * (rb.speed * 1.45) + rb.phase * 1.7) * rb.amp2;
      const shimmer = 0.55 + 0.45 * Math.sin(x * 0.07 - t * 2.8 + r * 1.9);
      const bottomY = Math.round(rb.baseY + wave + Math.sin(u * 3.2) * 14);
      const h = Math.round(rb.colHeight * (0.68 + 0.36 * shimmer) * (0.45 + 0.55 * edgeFade));
      const alphaScale = auroraIntensity * edgeFade * (0.44 + 0.56 * shimmer);
      if (alphaScale < 0.03) continue;

      const emeraldH = Math.max(6, Math.round(h * 0.28));
      const tealH = Math.max(6, Math.round(h * 0.28));
      const violetH = Math.max(6, Math.round(h * 0.28));
      const roseH = Math.max(4, Math.round(h * 0.16));

      rect(ctx, x, bottomY - emeraldH, 4, emeraldH, `rgba(52, 211, 153, ${(0.46 * alphaScale).toFixed(3)})`);
      rect(ctx, x, bottomY - 6, 4, 6, `rgba(167, 243, 208, ${(0.66 * alphaScale).toFixed(3)})`);
      rect(
        ctx,
        x,
        bottomY - emeraldH - tealH,
        4,
        tealH,
        `rgba(45, 212, 191, ${(0.36 * alphaScale).toFixed(3)})`
      );
      rect(
        ctx,
        x,
        bottomY - emeraldH - tealH - violetH,
        4,
        violetH,
        `rgba(168, 85, 247, ${(0.32 * alphaScale).toFixed(3)})`
      );
      rect(
        ctx,
        x,
        bottomY - emeraldH - tealH - violetH - roseH,
        4,
        roseH,
        `rgba(244, 114, 182, ${(0.22 * alphaScale).toFixed(3)})`
      );
    }
  }

  // 5. Drifting Sculpted Multi-Tone Pixel Clouds
  const cloudDrift = t * 5.2;
  drawSculptedPixelCloud(ctx, ((170 + cloudDrift) % 1460) - 90, 86, 1.55, skyMode);
  drawSculptedPixelCloud(ctx, ((560 + cloudDrift * 0.72) % 1460) - 90, 122, 1.35, skyMode);
  drawSculptedPixelCloud(ctx, ((980 + cloudDrift * 0.88) % 1460) - 90, 96, 1.48, skyMode);

  // 6. Faceted Alpine Peaks & Snow-Dusted Pine Silhouette Ridge
  drawFacetedMountainsAndPineRidge(ctx, skyMode, t);
}

// ============================================================================
// 5. Rich Multi-Tone Snowdrifts, Continuous Cobblestone Promenade & Ice Lake
// ============================================================================

function getPromenadeCenterY(hx: number): number {
  // Smooth continuous cobblestone promenade curve in 1280×720:
  // Station -> Cocoa Patio -> dips south around Frozen Lake & Bench -> Bell Tower & Manor Plaza
  const dip =
    hx > 430 && hx < 850 ? Math.sin(((hx - 430) / 420) * Math.PI) * 70 : 0;
  return 562 + dip + Math.sin(hx * 0.011) * 4;
}

function getTerrainCache(skyMode: SkyMode): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = terrainBackdropCache.get(skyMode);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = HIRES_W;
  canvas.height = HIRES_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  ctx.imageSmoothingEnabled = false;

  const snowHi = skyMode === 'night' ? '#cce2f7' : skyMode === 'sunset' ? '#fff0f5' : '#ffffff';
  const snowLit = skyMode === 'night' ? '#b1cde8' : skyMode === 'sunset' ? '#f6dce9' : '#eef6ff';
  const snowMid = skyMode === 'night' ? '#8eb1d6' : skyMode === 'sunset' ? '#debdd4' : '#d8ebfa';
  const snowSh = skyMode === 'night' ? '#6a8eb8' : skyMode === 'sunset' ? '#bc94b6' : '#c5dcf0';
  const snowDeep = skyMode === 'night' ? '#4d6f99' : skyMode === 'sunset' ? '#98729a' : '#9fc2e3';

  // 1. Layered Rolling Contour Snowfields (y = 342..720) — ZERO flat white!
  rect(ctx, 0, 342, HIRES_W, 378, snowLit);
  for (let x = 0; x < HIRES_W; x += 4) {
    const yBand1 = Math.round(410 + Math.sin(x * 0.006) * 14 + Math.sin(x * 0.019) * 5);
    rect(ctx, x, 342, 4, yBand1 - 342, snowMid);
    const yBand2 = Math.round(498 + Math.sin(x * 0.007 + 2.0) * 14);
    rect(ctx, x, yBand2, 4, HIRES_H - yBand2, snowLit);
    const yBand3 = Math.round(646 + Math.sin(x * 0.009 + 1.1) * 10);
    rect(ctx, x, yBand3, 4, HIRES_H - yBand3, snowMid);
    const yBand4 = Math.round(690 + Math.sin(x * 0.012 + 3.2) * 7);
    rect(ctx, x, yBand4, 4, HIRES_H - yBand4, snowSh);
  }

  // Soft sculpted snowdrift mounds across foothills & plaza
  for (let i = 0; i < 68; i++) {
    const px0 = Math.floor(hash2d(i, 401) * HIRES_W);
    const py0 = 356 + Math.floor(hash2d(i, 402) * 354);
    const rw = 20 + Math.floor(hash2d(i, 403) * 38);
    const rh = 5 + Math.floor(hash2d(i, 404) * 7);
    fillPixelEllipse(ctx, px0, py0 + 3, rw, rh, snowSh);
    fillPixelEllipse(ctx, px0 - 2, py0, rw - 2, Math.max(3, rh - 1), py0 < 520 ? snowLit : snowHi);
  }

  // Horizon snow-covered alpine pine hedgerow bushes along y=344..358
  for (let hx = 12; hx < HIRES_W; hx += 24) {
    const n = hash2d(hx, 303);
    const hr = 8 + Math.floor(n * 7);
    const bushDark = skyMode === 'night' ? '#132a36' : '#1b3e42';
    const bushMid = skyMode === 'night' ? '#1e424e' : '#2a5e5c';
    fillPixelEllipse(ctx, hx, 352, hr + 3, Math.round(hr * 0.6), bushDark);
    fillPixelEllipse(ctx, hx - 1, 350, hr, Math.round(hr * 0.52), bushMid);
    fillPixelEllipse(ctx, hx - 1, 347, Math.round(hr * 0.85), Math.round(hr * 0.38), snowMid);
    fillPixelEllipse(ctx, hx - 2, 346, Math.round(hr * 0.65), Math.round(hr * 0.25), snowHi);
  }

  // 2. Continuous Snow-Bordered Alpine Cobblestone Promenade (x = 18..1262)
  const curbOut = skyMode === 'night' ? '#1d2b45' : '#3a4a63';
  const mortarCol = skyMode === 'night' ? '#2c3d59' : skyMode === 'sunset' ? '#5e4f69' : '#64748b';
  const bedBase = skyMode === 'night' ? '#435573' : skyMode === 'sunset' ? '#7b6882' : '#8596ab';
  const stoneTones =
    skyMode === 'night'
      ? ['#546887', '#617799', '#4a5d7a', '#6d83a6']
      : skyMode === 'sunset'
        ? ['#9a859e', '#ad96ad', '#85718c', '#bfa7b8']
        : ['#a8b6c7', '#bcc8d6', '#94a4b8', '#cbd5e1'];

  // Continuous recessed stone roadbed with organic stone curb borders
  for (let x = 18; x < HIRES_W - 18; x += 4) {
    const cy = Math.round(getPromenadeCenterY(x));
    const halfH = 26 + Math.round(Math.sin(x * 0.017) * 2);
    // Soft snowbank shadow bordering road edges
    rect(ctx, x, cy - halfH - 5, 4, 5, snowDeep);
    rect(ctx, x, cy + halfH, 4, 6, snowDeep);
    // Crisp dark curbstone outline & mortar bed
    rect(ctx, x, cy - halfH - 2, 4, halfH * 2 + 4, curbOut);
    rect(ctx, x, cy - halfH, 4, halfH * 2, mortarCol);
    rect(ctx, x, cy - halfH + 3, 4, halfH * 2 - 6, bedBase);
  }

  // Tightly fitted individual beveled cobblestone courses (3 staggered rows!)
  for (let row = 0; row < 3; row++) {
    const rowOffY = -17 + row * 13;
    const xOffset = row % 2 === 0 ? 0 : 11;
    for (let sx = 24 + xOffset; sx < HIRES_W - 36; sx += 22) {
      const n = hash2d(sx + row * 31, 811 + row * 17);
      const sw = 17 + Math.floor(n * 4);
      const sh = 10 + Math.floor(hash2d(sx, 829 + row) * 2);
      const cy = Math.round(getPromenadeCenterY(sx + sw / 2)) + rowOffY;
      const tone = stoneTones[Math.floor(n * stoneTones.length) % stoneTones.length];
      const hi = shadeHex(tone, 0.24);
      const shCol = shadeHex(tone, -0.26);

      fillRoundedPixelRect(ctx, sx, cy, sw, sh, 2, curbOut);
      fillRoundedPixelRect(ctx, sx + 1, cy + 1, sw - 2, sh - 2, 1, tone);
      rect(ctx, sx + 2, cy + 1, Math.max(2, sw - 5), 2, hi);
      rect(ctx, sx + 2, cy + sh - 2, Math.max(2, sw - 4), 1, shCol);
      // Occasional frosted snow fleck wedged between stones
      if (n > 0.72) {
        rect(ctx, sx + sw - 4, cy + 1, 3, 2, snowHi);
      }
    }
  }

  // Spur cobblestone walkway up to Cocoa Chalet porch (x=310..420) & Bell/Manor plaza (x=880..1180)
  for (let wy = 516; wy <= 556; wy += 12) {
    for (let wx = 316; wx <= 426; wx += 22) {
      const tone = stoneTones[(wx + wy) % stoneTones.length];
      fillRoundedPixelRect(ctx, wx + (wy % 24 === 0 ? 0 : 8), wy, 18, 9, 2, curbOut);
      fillRoundedPixelRect(ctx, wx + (wy % 24 === 0 ? 1 : 9), wy + 1, 16, 7, 1, tone);
      rect(ctx, wx + (wy % 24 === 0 ? 2 : 10), wy + 1, 12, 2, shadeHex(tone, 0.22));
    }
  }
  for (let wy = 516; wy <= 552; wy += 12) {
    for (let wx = 878; wx <= 1172; wx += 24) {
      if (wx > 966 && wx < 1074) continue;
      const tone = stoneTones[(wx + wy) % stoneTones.length];
      fillRoundedPixelRect(ctx, wx + (wy % 24 === 0 ? 0 : 9), wy, 19, 9, 2, curbOut);
      fillRoundedPixelRect(ctx, wx + (wy % 24 === 0 ? 1 : 10), wy + 1, 17, 7, 1, tone);
      rect(ctx, wx + (wy % 24 === 0 ? 2 : 11), wy + 1, 13, 2, shadeHex(tone, 0.22));
    }
  }

  // Overhanging sculpted snowdrifts softly hugging both verges of the cobblestone road!
  for (let vx = 22; vx < HIRES_W - 22; vx += 18) {
    const n = hash2d(vx, 955);
    const cy = Math.round(getPromenadeCenterY(vx));
    const halfH = 26 + Math.round(Math.sin(vx * 0.017) * 2);
    const dr = 6 + Math.floor(n * 6);
    fillPixelEllipse(ctx, vx, cy - halfH - 1, dr, 4, snowSh);
    fillPixelEllipse(ctx, vx - 1, cy - halfH - 2, dr - 1, 3, snowHi);
    fillPixelEllipse(ctx, vx + 4, cy + halfH + 2, dr + 1, 4, snowSh);
    fillPixelEllipse(ctx, vx + 3, cy + halfH + 1, dr - 1, 3, snowHi);
  }

  // 3. Frosted winter sedge grass tufts & snow-dusted holly berry shrubs across the snow!
  for (let i = 0; i < 48; i++) {
    const gx = 20 + Math.floor(hash2d(i, 719) * (HIRES_W - 40));
    const gy = 382 + Math.floor(hash2d(i, 720) * 320);
    const roadY = getPromenadeCenterY(gx);
    if (Math.abs(gy - roadY) < 38) continue;
    if (gx > 500 && gx < 830 && gy > 420 && gy < 564) continue;
    const stemDark = skyMode === 'night' ? '#334d66' : '#536d85';
    const stemLit = skyMode === 'night' ? '#587899' : '#85a3bd';
    rect(ctx, gx - 2, gy - 5, 1, 6, stemDark);
    rect(ctx, gx, gy - 7, 2, 8, stemLit);
    rect(ctx, gx + 3, gy - 4, 1, 5, stemDark);
    px(ctx, gx, gy - 8, snowHi);
    px(ctx, gx - 2, gy - 6, snowHi);
  }

  // Evergreen snow-capped holly shrubs with bright crimson berries!
  const hollySpots: readonly [number, number][] = [
    [136, 536],
    [258, 524],
    [474, 540],
    [492, 656],
    [826, 536],
    [844, 650],
    [1010, 526],
    [1224, 532],
    [194, 678],
    [1086, 682],
  ];
  for (let i = 0; i < hollySpots.length; i++) {
    const [bx, by] = hollySpots[i];
    fillPixelEllipse(ctx, bx, by + 5, 15, 5, snowDeep);
    fillPixelEllipse(ctx, bx, by, 14, 10, '#0d2621');
    fillPixelEllipse(ctx, bx, by - 1, 12, 8, '#17473e');
    fillPixelEllipse(ctx, bx - 3, by - 3, 8, 5, '#256b5a');
    // Snow pillow on top of shrub
    fillPixelEllipse(ctx, bx - 1, by - 6, 10, 4, snowMid);
    fillPixelEllipse(ctx, bx - 2, by - 7, 7, 3, snowHi);
    // Bright crimson holly berries
    rect(ctx, bx - 5, by, 3, 3, '#dc2626');
    px(ctx, bx - 5, by, '#fca5a5');
    rect(ctx, bx + 2, by + 1, 3, 3, '#e11d48');
    px(ctx, bx + 2, by + 1, '#fecdd3');
    rect(ctx, bx + 6, by - 2, 2, 2, '#dc2626');
  }

  terrainBackdropCache.set(skyMode, canvas);
  return canvas;
}

function drawAlpineSplitRailFence(
  ctx: CanvasRenderingContext2D,
  xStart: number,
  xEnd: number,
  yBase: number,
  t: number,
  skyMode: SkyMode,
  seed: number
): void {
  const yTop = yBase - 26;
  // Ground shadow
  ctx.save();
  try {
  ctx.globalAlpha = 0.24;
  rect(ctx, xStart - 2, yBase - 1, xEnd - xStart + 4, 5, '#274261');
  } finally {
    ctx.restore();
  }

  // Horizontal beveled split-rails
  drawBevelPanel(ctx, xStart, yTop + 6, xEnd - xStart, 6, '#7a4927', '#23140e', 1);
  drawBevelPanel(ctx, xStart, yTop + 16, xEnd - xStart, 6, '#6e4021', '#23140e', 1);
  // Crisp snow strip resting along top rail
  rect(ctx, xStart + 2, yTop + 4, xEnd - xStart - 4, 3, '#dceeff');
  rect(ctx, xStart + 3, yTop + 4, xEnd - xStart - 6, 1, '#ffffff');

  // Vertical fence posts with snow caps & warm twinkling fairy bulbs strung between posts!
  const posts: number[] = [];
  for (let px0 = xStart; px0 <= xEnd - 8; px0 += 36) {
    posts.push(px0);
    drawBevelPanel(ctx, px0, yTop, 10, 28, '#87512b', '#23140e', 2);
    fillPixelEllipse(ctx, px0 + 5, yTop - 1, 7, 3, '#dceeff');
    fillPixelEllipse(ctx, px0 + 4, yTop - 2, 5, 2, '#ffffff');
  }
  // Festooned dark wire + glowing warm golden/aqua fairy bulbs!
  for (let i = 0; i < posts.length - 1; i++) {
    const p0 = posts[i] + 5;
    const p1 = posts[i + 1] + 5;
    const mid = Math.round((p0 + p1) / 2);
    drawPixelLine(ctx, p0, yTop + 5, mid, yTop + 12, '#1e293b', 1);
    drawPixelLine(ctx, mid, yTop + 12, p1, yTop + 5, '#1e293b', 1);

    const bulbCoords: [number, number][] = [
      [Math.round(p0 + (p1 - p0) * 0.28), yTop + 9],
      [mid, yTop + 12],
      [Math.round(p0 + (p1 - p0) * 0.72), yTop + 9],
    ];
    bulbCoords.forEach(([bx, by], bi) => {
      const pulse = 0.65 + 0.35 * Math.sin(t * 3.4 + i * 1.7 + bi * 2.1 + seed);
      const col = (i + bi) % 3 === 0 ? '#67e8f9' : '#fde047';
      drawPixelGlow(
        ctx,
        bx,
        by,
        skyMode === 'night' ? 11 : 7,
        col,
        (skyMode === 'night' ? 0.36 : 0.2) * pulse,
        11,
        3
      );
      rect(ctx, bx - 1, by - 1, 3, 3, col);
      px(ctx, bx, by - 1, '#ffffff');
    });
  }
}

function drawBoulderRimmedCrystalLake(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
): void {
  const lcx = 664;
  const lcy = 492;
  const lrx = 142;
  const lry = 52;

  const snowMid = skyMode === 'night' ? '#8eb1d6' : skyMode === 'sunset' ? '#debdd4' : '#d8ebfa';
  const snowHi = skyMode === 'night' ? '#cce2f7' : skyMode === 'sunset' ? '#fff0f5' : '#ffffff';

  // 1. Recessed snowy shoreline depression & dark frozen ice lip
  fillPixelEllipse(ctx, lcx, lcy + 4, lrx + 12, lry + 10, skyMode === 'night' ? '#4d6f99' : '#9fc2e3');
  fillPixelEllipse(ctx, lcx, lcy + 1, lrx + 5, lry + 5, '#132a47');
  if (hovered) {
    fillPixelEllipse(ctx, lcx, lcy, lrx + 4, lry + 4, '#fde047');
  }

  // 2. Layered Translucent Deep-Teal Crystal Ice Basin (pure pixel scanlines!)
  const iceOuter = skyMode === 'night' ? '#123e61' : skyMode === 'sunset' ? '#2c5882' : '#3589ba';
  const iceMid = skyMode === 'night' ? '#1c5c85' : skyMode === 'sunset' ? '#4578a6' : '#58b0de';
  const iceCore = skyMode === 'night' ? '#277ba3' : skyMode === 'sunset' ? '#689cc4' : '#8fd3f4';
  const iceSpec = skyMode === 'night' ? '#4ca3c7' : skyMode === 'sunset' ? '#9bc5e0' : '#bae6fd';

  fillPixelEllipse(ctx, lcx, lcy, lrx, lry, iceOuter);
  fillPixelEllipse(ctx, lcx - 3, lcy - 2, Math.round(lrx * 0.9), Math.round(lry * 0.86), iceMid);
  fillPixelEllipse(ctx, lcx - 8, lcy - 4, Math.round(lrx * 0.74), Math.round(lry * 0.68), iceCore);
  fillPixelEllipse(ctx, lcx - 18, lcy - 8, Math.round(lrx * 0.44), Math.round(lry * 0.36), iceSpec);

  // 3. Buried Glowing Starlight Crystals shimmering beneath the translucent ice!
  const crystals: readonly [number, number, string][] = [
    [lcx - 74, lcy + 10, '#67e8f9'],
    [lcx - 24, lcy - 18, '#a7f3d0'],
    [lcx + 36, lcy + 16, '#c4b5fd'],
    [lcx + 84, lcy - 8, '#67e8f9'],
    [lcx - 4, lcy + 22, '#a7f3d0'],
  ];
  crystals.forEach(([cx0, cy0, col], ci) => {
    const pulse = 0.45 + 0.55 * Math.sin(t * 2.8 + ci * 1.6);
    drawPixelGlow(ctx, cx0, cy0, 16, col, 0.24 * pulse, 9, 3);
    rect(ctx, cx0 - 2, cy0 - 1, 5, 3, col);
    rect(ctx, cx0 - 1, cy0 - 3, 3, 7, col);
    px(ctx, cx0, cy0, '#ffffff');
  });

  // 4. Shimmering Emerald-Violet Aurora Reflections rippled across the ice surface!
  const reflAlpha = skyMode === 'night' ? 0.34 : skyMode === 'sunset' ? 0.26 : 0.14;
  for (let rx0 = lcx - 108; rx0 <= lcx + 108; rx0 += 12) {
    const nx = (rx0 - lcx) / lrx;
    const maxDy = Math.sqrt(Math.max(0, 1 - nx * nx)) * (lry - 14);
    if (maxDy < 6) continue;
    const wave = Math.round(Math.sin(rx0 * 0.045 - t * 1.45) * Math.min(10, maxDy * 0.45));
    rect(ctx, rx0, lcy - 14 + wave, 8, 12, `rgba(52, 211, 153, ${reflAlpha.toFixed(2)})`);
    rect(ctx, rx0 + 4, lcy - 2 + Math.round(wave * 0.7), 8, 10, `rgba(192, 132, 252, ${(reflAlpha * 0.85).toFixed(2)})`);
  }

  // 5. Crisp Diagonal White Specular Crystal Shine Streaks & Delicate Ice Cracks
  const shineStreaks: readonly [number, number, number][] = [
    [lcx - 86, lcy + 8, 28],
    [lcx - 74, lcy + 14, 18],
    [lcx - 16, lcy - 12, 34],
    [lcx + 42, lcy + 4, 26],
    [lcx + 56, lcy + 10, 14],
  ];
  ctx.save();
  try {
  ctx.globalAlpha = 0.48;
  for (const [sx, sy, len] of shineStreaks) {
    drawPixelLine(ctx, sx, sy, sx + len, sy - Math.round(len * 0.55), '#ffffff', 2);
  }
  ctx.globalAlpha = 0.32;
  // Crisp hairline dark-teal ice fractures & figure-skate swirls
  drawPixelLine(ctx, lcx - 52, lcy - 26, lcx - 30, lcy - 12, '#0c2d48', 1);
  drawPixelLine(ctx, lcx - 30, lcy - 12, lcx - 40, lcy + 4, '#0c2d48', 1);
  drawPixelLine(ctx, lcx + 68, lcy - 18, lcx + 90, lcy - 2, '#0c2d48', 1);
  } finally {
    ctx.restore();
  }

  // Animated twinkling starlight skating glints!
  for (let s = 0; s < 10; s++) {
    const ang = t * (0.85 + (s % 3) * 0.22) + s * 0.72;
    const radX = 30 + (s % 4) * 24;
    const radY = 10 + (s % 3) * 9;
    const sx = Math.round(lcx + Math.cos(ang) * radX);
    const sy = Math.round(lcy + Math.sin(ang) * radY);
    const pulse = 0.3 + 0.7 * Math.abs(Math.sin(t * 4.0 + s * 1.9));
    if (pulse < 0.5) continue;
    const col = s % 2 === 0 ? '#ffffff' : '#a7f3d0';
    rect(ctx, sx - 3, sy, 7, 1, col);
    rect(ctx, sx, sy - 3, 1, 7, col);
  }

  // 6. Sculpted Faceted Snow-Capped Alpine Granite Boulders & Winter Cattail Reeds rimming the shore!
  const drawSnowBoulder = (bx: number, by: number, rx: number, ry: number, seed: number) => {
    const sBase = skyMode === 'night' ? '#475975' : skyMode === 'sunset' ? '#636d85' : '#6b7d94';
    const bw = Math.max(16, Math.round(rx * 2.2));
    const bh = Math.max(14, Math.round(ry * 2.15));
    drawGraniteBoulder(
      ctx,
      Math.round(bx - bw * 0.5),
      Math.round(by - bh * 0.52),
      bw,
      bh,
      sBase,
      hash2d(bx, seed) > 0.42,
      true,
      seed,
      'winter',
      skyMode
    );
  };

  // Back/side boulders along shoreline
  const boulders: readonly [number, number, number, number][] = [
    [lcx - 134, lcy - 14, 18, 12],
    [lcx - 114, lcy - 32, 14, 10],
    [lcx - 74, lcy - 46, 20, 12],
    [lcx - 42, lcy - 52, 13, 9],
    [lcx + 56, lcy - 48, 19, 11],
    [lcx + 96, lcy - 36, 15, 10],
    [lcx + 132, lcy - 16, 19, 13],
    [lcx + 142, lcy + 8, 15, 10],
    [lcx - 140, lcy + 14, 16, 10],
    [lcx - 112, lcy + 34, 14, 9],
    [lcx + 108, lcy + 34, 16, 10],
  ];
  boulders.forEach(([bx, by, rx, ry], bi) => drawSnowBoulder(bx, by, rx, ry, 200 + bi));

  // Winter cattail reeds with snow tufts swaying lightly on west & east shore!
  const reedClusters: readonly [number, number][] = [
    [lcx - 144, lcy - 2],
    [lcx - 126, lcy + 26],
    [lcx + 136, lcy - 24],
    [lcx + 124, lcy + 24],
  ];
  reedClusters.forEach(([rx0, ry0], ri) => {
    const sw = Math.round(Math.sin(t * 2.1 + ri * 1.4) * 1.5);
    for (let r = -1; r <= 1; r++) {
      const bx = rx0 + r * 5;
      const h = 16 + (r === 0 ? 6 : 0);
      drawPixelLine(ctx, bx, ry0, bx + sw, ry0 - h, '#3d544c', 2);
      // Cattail velvety head with tiny white frost cap
      rect(ctx, bx + sw - 2, ry0 - h + 2, 4, 6, '#5c3317');
      rect(ctx, bx + sw - 1, ry0 - h + 1, 2, 2, '#ffffff');
    }
  });

  // Twin Warm Timber Lakeside Lantern Posts (west & east shore)
  for (const [lx, ly] of [
    [lcx - 150, lcy + 22],
    [lcx + 150, lcy + 18],
  ]) {
    drawBevelPanel(ctx, lx - 3, ly - 32, 6, 34, '#6b3e1f', '#23140e', 1);
    drawBevelPanel(ctx, lx - 6, ly - 38, 12, 8, '#fde047', '#23140e', 2);
    rect(ctx, lx - 3, ly - 36, 6, 4, '#ffffff');
    drawSnowBlanketStrip(ctx, lx - 7, ly - 42, 14, 4, lx, skyMode);
    drawPixelGlow(ctx, lx, ly - 34, skyMode === 'night' ? 32 : 20, '#fde047', skyMode === 'night' ? 0.36 : 0.2, 32, 4);
  }
}

// ============================================================================
// 6. Sculpted Pixel Spruce Pines (Feathery 4-Tone Boughs + Heavy Snow Pillows!)
// ============================================================================

function drawHiResSprucePine(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  scale: number,
  t: number,
  seed: number,
  skyMode: SkyMode
): void {
  const x = Math.round(cx);
  const y = Math.round(groundY);
  const sway = Math.round(Math.sin(t * 1.25 + seed) * 1.4 * scale);

  // Cast snow shadow
  ctx.save();
  try {
  ctx.globalAlpha = 0.26;
  fillPixelEllipse(ctx, x + 3, y + 3, Math.round(31 * scale), Math.round(8 * scale), '#1b3452');
  } finally {
    ctx.restore();
  }

  const hdPineSz = Math.round(138 * scale);
  if (drawModularSpriteBottom(ctx, 'props', 'nature_snow_pine', x + Math.round(sway * 0.3), y + 4, hdPineSz, hdPineSz, { flipX: seed % 2 === 1 })) {
    return;
  }

  // Gnarled textured bark trunk + stepped irregular snow drifts banked around roots
  const trunkH = Math.round(30 * scale);
  const trunkW = Math.max(6, Math.round(11 * scale));
  const halfT = Math.floor(trunkW / 2);
  rect(ctx, x - halfT - 2, y - trunkH, trunkW + 4, trunkH + 2, '#1e110a');
  for (let ty = y - trunkH; ty <= y; ty += 2) {
    rect(ctx, x - halfT, ty, trunkW, 2, '#5c361e');
    rect(ctx, x - halfT, ty, Math.max(2, Math.floor(trunkW * 0.36)), 2, '#825030');
    if (hash2d(ty, seed) > 0.62) {
      rect(ctx, x + 1, ty, 2, 2, '#3d2213');
    }
  }
  const snowSh = skyMode === 'night' ? '#6c8fb8' : skyMode === 'sunset' ? '#b89ab5' : '#9dc2e6';
  const snowMid = skyMode === 'night' ? '#a6c6e6' : skyMode === 'sunset' ? '#eccce0' : '#dbeafe';
  const snowHi = skyMode === 'night' ? '#d4e8fa' : skyMode === 'sunset' ? '#fff2f7' : '#ffffff';

  // Irregular stepped root snow banks (no uniform ovals)
  const driftL = Math.round(15 * scale);
  const driftR = Math.round(14 * scale);
  rect(ctx, x - driftL, y - 1, driftL + driftR, 4, snowSh);
  rect(ctx, x - driftL + 2, y - 3, Math.round(13 * scale), 4, snowMid);
  rect(ctx, x - driftL + 4, y - 4, Math.round(8 * scale), 2, snowHi);
  rect(ctx, x + 2, y - 2, Math.round(10 * scale), 3, snowMid);
  rect(ctx, x + 3, y - 3, Math.round(6 * scale), 1, snowHi);

  // 3D-Lit Volumetric Alpine Spruce with Contoured 3-Tone Snow Pillows & 3-Layer Wind Sway!
  const sprucePalette =
    skyMode === 'night'
      ? {
          deep: '#0a1e25',
          shadow: '#0f2c36',
          mid: '#18424d',
          light: '#245e69',
          spec: '#4a8b94',
          outline: '#07141a',
        }
      : skyMode === 'sunset'
        ? {
            deep: '#122630',
            shadow: '#1a3642',
            mid: '#254d59',
            light: '#376c78',
            spec: '#689ea6',
            outline: '#0b1821',
          }
        : {
            deep: '#0c2828',
            shadow: '#133d3a',
            mid: '#1e5852',
            light: '#2f7a70',
            spec: '#5ea89a',
            outline: '#071618',
          };

  drawCachedStylizedConifer(ctx, {
    cx: x,
    groundY: y + Math.round(6 * scale),
    scale: scale * 0.65,
    seed: Math.round(seed * 19),
    palette: sprucePalette,
    snow: { shadow: snowSh, mid: snowMid, hi: snowHi },
    skipTrunk: true,
    barkColor: '#5c361e',
    swayX: sway,
    windPhase: t,
  });
}

// ============================================================================
// 7. Four Hand-Crafted 1280×720 Alpine Landmarks
// ============================================================================

/** LANDMARK 1: 极光雪岭车站 (Alpine Railway Station & Northern Express Locomotive) */
function drawHiResAuroraStation(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
): void {
  // 1. Crushed-stone ballast rail embankment & timber sleepers (x: 0..244, y: 444..476)
  drawFieldstoneWall(ctx, 0, 448, 244, 24, '#5a687a', '#1e293b', 14, 8, 12, true);
  for (let tx = 8; tx < 236; tx += 18) {
    drawBevelPanel(ctx, tx, 450, 8, 20, '#5c381f', '#23140e', 1);
  }
  // Gleaming parallel steel rails with snow highlights
  rect(ctx, 0, 452, 242, 4, '#475569');
  rect(ctx, 0, 452, 242, 2, '#e2e8f0');
  rect(ctx, 0, 464, 242, 4, '#334155');
  rect(ctx, 0, 464, 242, 2, '#cbd5e1');

  // 2. Detailed Snow-Topped Northern Express Alpine Locomotive (x: 0..144, y: 374..456)
  // Heavy iron wheel undercarriage & connecting rod
  rect(ctx, 4, 442, 134, 12, '#0f172a');
  for (const wx of [22, 54, 86, 118]) {
    fillPixelEllipse(ctx, wx, 450, 9, 9, '#1e293b');
    fillPixelEllipse(ctx, wx, 450, 6, 6, '#991b1b');
    fillPixelEllipse(ctx, wx, 450, 3, 3, '#cbd5e1');
  }
  rect(ctx, 20, 449, 100, 3, '#94a3b8');

  // Locomotive riveted emerald-spruce body & brass boiler front
  drawBevelPanel(ctx, 0, 384, 132, 60, '#0f4c5c', '#0b1824', 2);
  // Subtle riveted panels & warm golden trim stripe
  for (let rx0 = 10; rx0 < 126; rx0 += 28) {
    rect(ctx, rx0, 388, 2, 52, '#08323d');
  }
  rect(ctx, 2, 424, 128, 6, '#b45309');
  rect(ctx, 2, 425, 128, 3, '#fbbf24');
  // Forward cowcatcher snowplow & locomotive nose cap
  drawBevelPanel(ctx, 126, 392, 14, 48, '#1e293b', '#090d16', 2);
  drawBevelPanel(ctx, 132, 434, 14, 16, '#475569', '#090d16', 2);
  // Smokestack & brass steam dome on roof + animated layered pixel steam puffs!
  drawBevelPanel(ctx, 104, 362, 16, 22, '#1e293b', '#090d16', 2);
  drawBevelPanel(ctx, 100, 358, 24, 6, '#b45309', '#090d16', 1);
  drawBevelPanel(ctx, 74, 370, 18, 14, '#d97706', '#23140e', 2);
  for (let s = 0; s < 5; s++) {
    const p = (t * 0.55 + s * 0.2) % 1;
    const sx = Math.round(112 + p * 36 + Math.sin(t * 2.2 + s * 1.4) * 6);
    const sy = Math.round(354 - p * 44);
    const sr = Math.round(6 + p * 9);
    ctx.save();
    try {
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.68;
    fillPixelEllipse(ctx, sx + 2, sy + 2, sr, Math.round(sr * 0.78), '#cbd5e1');
    fillPixelEllipse(ctx, sx, sy, sr, Math.round(sr * 0.75), '#ffffff');
    } finally {
      ctx.restore();
    }
  }

  // Three warm glowing paned passenger windows with curtains & mullions
  for (const wx of [14, 48, 82]) {
    drawBevelPanel(ctx, wx, 396, 24, 22, '#451a03', '#140a04', 2);
    rect(ctx, wx + 3, 399, 18, 16, '#fef08a');
    rect(ctx, wx + 4, 400, 16, 7, '#fffbeb');
    rect(ctx, wx + 3, 399, 4, 9, '#be123c'); // tiny burgundy curtain
    rect(ctx, wx + 17, 399, 4, 9, '#be123c');
    rect(ctx, wx + 11, 399, 2, 16, '#5c2b0a'); // vertical mullion
    drawPixelLine(ctx, wx + 5, 412, wx + 10, 404, '#ffffff', 1);
    if (skyMode !== 'day') {
      drawPixelGlow(ctx, wx + 12, 407, 24, '#fef08a', 0.24, 20, 3);
    }
  }
  // Thick snow pillow crowning locomotive roof
  drawSnowBlanketStrip(ctx, 2, 378, 126, 8, 111, skyMode);

  // Bright brass headlamp casting warm golden beam forward!
  drawBevelPanel(ctx, 134, 410, 10, 12, '#f59e0b', '#23140e', 2);
  rect(ctx, 138, 412, 4, 8, '#ffffff');
  drawPixelGlow(ctx, 152, 416, skyMode === 'night' ? 42 : 24, '#fef08a', skyMode === 'night' ? 0.36 : 0.2, 22, 4);

  // 3. Stone-and-Timber Alpine Station Platform & Shingled Waiting Shelter (x: 34..246, y: 332..514)
  // Cast ground shadow
  ctx.save();
  try {
  ctx.globalAlpha = 0.28;
  fillRoundedPixelRect(ctx, 30, 506, 220, 14, 4, '#1b3452');
  } finally {
    ctx.restore();
  }

  // Fieldstone masonry platform base + beveled wooden deck planks
  drawFieldstoneWall(ctx, 36, 488, 208, 24, '#7d8a9c', '#1e293b', 18, 10, 33, true);
  drawWoodPlanks(ctx, 32, 470, 216, 20, '#96613a', '#23140e', false, 6, 39);
  // Snow tufts along platform corners
  fillPixelEllipse(ctx, 44, 471, 14, 4, '#ffffff');
  fillPixelEllipse(ctx, 232, 471, 14, 4, '#ffffff');
  // Carved Stone Cheek Walls + 3-Tier Snow-Dusted Alpine Station Entrance Steps (x: 110..194, y: 486..516)
  // Soft stair cast shadow onto snow promenade
  ctx.save();
  try {
  ctx.globalAlpha = 0.28;
  rect(ctx, 108, 514, 90, 5, '#1b3452');
  } finally {
    ctx.restore();
  }
  // 3 Graduated stone-rimmed timber treads with bright nosing, cast riser shadows & snow-dusted corners
  const stSteps: readonly { x: number; y: number; w: number; h: number; base: string; hi: string }[] = [
    { x: 124, y: 488, w: 56, h: 9, base: '#96613a', hi: '#c98e59' },
    { x: 120, y: 496, w: 64, h: 10, base: '#a36b3e', hi: '#d69c65' },
    { x: 116, y: 505, w: 72, h: 10, base: '#b07645', hi: '#e2aa73' },
  ];
  for (let si = 0; si < stSteps.length; si++) {
    const st = stSteps[si]!;
    drawBevelPanel(ctx, st.x, st.y, st.w, st.h, st.base, '#23140e', 2);
    // Sunlit tread nosing lip
    rect(ctx, st.x + 2, st.y + 2, st.w - 4, 2, st.hi);
    // Deep cast riser shadow directly below the overhanging tread lip
    rect(ctx, st.x + 2, st.y + 5, st.w - 4, 2, '#3d2211');
    rect(ctx, st.x + 2, st.y + 7, st.w - 4, 1, '#59331a');
    // Subtle vertical plank join notches
    rect(ctx, st.x + Math.floor(st.w * 0.35), st.y + 2, 1, 3, '#6b3e1f');
    rect(ctx, st.x + Math.floor(st.w * 0.68), st.y + 2, 1, 3, '#6b3e1f');
    // Crisp snow-dusted outer corners on each tread!
    rect(ctx, st.x + 2, st.y + 2, 11, 3, '#dbeafe');
    rect(ctx, st.x + 3, st.y + 2, 8, 2, '#ffffff');
    rect(ctx, st.x + st.w - 13, st.y + 2, 11, 3, '#dbeafe');
    rect(ctx, st.x + st.w - 11, st.y + 2, 8, 2, '#ffffff');
  }
  // Flanking carved fieldstone cheek walls with beveled capstones & snow caps
  for (const cx0 of [110, 182]) {
    drawFieldstoneWall(ctx, cx0, 486, 12, 29, '#7d8a9c', '#1e293b', 10, 9, cx0 + 7, true);
    drawBevelPanel(ctx, cx0 - 2, 484, 16, 6, '#94a3b8', '#1e293b', 1);
    drawSnowBlanketStrip(ctx, cx0 - 2, 480, 16, 5, cx0 + 13, skyMode);
    // Stepped lower cheek nose at promenade edge
    drawBevelPanel(ctx, cx0 - 1, 505, 14, 10, '#7d8a9c', '#1e293b', 1);
    rect(ctx, cx0 + 1, 504, 10, 2, '#ffffff');
  }

  // Cozy glowing paned ticket/waiting booth tucked on platform (x: 138..214, y: 392..470)
  drawWoodPlanks(ctx, 136, 392, 80, 78, '#7d4a26', '#23140e', true, 10, 47);
  // Warm glowing paned waiting window
  drawBevelPanel(ctx, 150, 410, 48, 34, '#451a03', '#23140e', 2);
  rect(ctx, 154, 414, 40, 26, skyMode === 'night' ? '#fde047' : '#fef08a');
  rect(ctx, 156, 416, 36, 12, '#fffbeb');
  rect(ctx, 173, 414, 2, 26, '#5c2b0a');
  rect(ctx, 154, 426, 40, 2, '#5c2b0a');
  drawPixelLine(ctx, 158, 436, 168, 420, '#ffffff', 1);
  drawPixelGlow(ctx, 174, 427, skyMode === 'night' ? 38 : 22, '#fef08a', skyMode === 'night' ? 0.3 : 0.16, 30, 3);
  // Vintage brass departure board beside booth window
  drawBevelPanel(ctx, 202, 414, 18, 26, '#14243b', '#23140e', 2);
  rect(ctx, 205, 419, 12, 2, '#fef08a');
  rect(ctx, 205, 424, 10, 2, '#67e8f9');
  rect(ctx, 205, 429, 12, 2, '#f8fafc');
  rect(ctx, 205, 434, 8, 2, '#fda4af');

  // Heavy carved canopy timber posts with diagonal knee-braces
  drawBevelPanel(ctx, 118, 386, 12, 86, '#5e351a', '#23140e', 2);
  drawBevelPanel(ctx, 224, 386, 12, 86, '#5e351a', '#23140e', 2);
  drawPixelLine(ctx, 129, 404, 142, 390, '#4a2812', 4);
  drawPixelLine(ctx, 224, 404, 210, 390, '#4a2812', 4);

  // Steep pitched slate-shingled shelter roof (layered shingle rows + thick snow + icicles!)
  const roofRows = 6;
  for (let r = 0; r < roofRows; r++) {
    const rw = 152 - r * 22;
    const rx = Math.round(177 - rw / 2);
    const ry = 382 - r * 10;
    drawShingledRoofRow(ctx, rx, ry, rw, 11, '#264366', '#1c324f', '#121c2e', 14, r);
    drawSnowBlanketStrip(ctx, rx + 2, ry - 1, rw - 4, r === 0 ? 8 : 7, 150 + r * 13, skyMode);
  }
  drawBevelPanel(ctx, 154, 326, 46, 8, '#385c87', '#121c2e', 2);
  drawSnowBlanketStrip(ctx, 152, 322, 50, 6, 160, skyMode);
  drawIcicleFringe(ctx, 104, 250, 393, 14, 171);

  // Golden alpine station clock mounted in gable + warm brass canopy lantern
  fillPixelEllipse(ctx, 177, 366, 11, 11, '#23140e');
  fillPixelEllipse(ctx, 177, 366, 9, 9, '#d97706');
  fillPixelEllipse(ctx, 177, 366, 7, 7, '#fffbeb');
  rect(ctx, 176, 361, 2, 6, '#1e293b');
  rect(ctx, 177, 365, 5, 2, '#1e293b');

  // Swaying station platform brass lantern
  const lSwing = Math.round(Math.sin(t * 2.5) * 2);
  rect(ctx, 229, 392, 2, 12, '#1e293b');
  drawBevelPanel(ctx, 224 + lSwing, 404, 12, 14, '#fde047', '#23140e', 2);
  rect(ctx, 227 + lSwing, 407, 6, 8, '#ffffff');
  drawPixelGlow(ctx, 230 + lSwing, 411, skyMode === 'night' ? 42 : 26, '#fde047', skyMode === 'night' ? 0.38 : 0.22, 42, 4);

  if (hovered) {
    drawPixelGlow(ctx, 138, 430, 96, '#38bdf8', 0.22, 72, 3);
  }
}

/** LANDMARK 2: 霜糖热可可木屋 (Hot Cocoa Timber Chalet + 72×96 雪狐店主「霜糖」) */
function drawHiResCocoaChalet(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
): void {
  const sx = 276;
  const sy = 368;
  const wallW = 172;
  const wallH = 120;

  // 1. Soft ground contact shadow
  ctx.save();
  try {
  ctx.globalAlpha = 0.28;
  fillRoundedPixelRect(ctx, sx - 12, sy + 136, wallW + 24, 16, 6, '#1b3452');
  } finally {
    ctx.restore();
  }

  // 2. Mortared Fieldstone Chimney + Snow Cap + Billowing Layered Pixel Smoke!
  drawFieldstoneWall(ctx, sx + 128, sy - 38, 28, 62, '#7b6b6b', '#23140e', 12, 8, 51, false);
  drawBevelPanel(ctx, sx + 124, sy - 46, 36, 10, '#574747', '#23140e', 2);
  drawSnowBlanketStrip(ctx, sx + 124, sy - 50, 36, 6, 52, skyMode);

  for (let k = 0; k < 5; k++) {
    const p = (t * 0.4 + k * 0.2) % 1;
    const cx0 = Math.round(sx + 142 + p * 34 + Math.sin(t * 1.9 + k * 1.5) * 6);
    const cy0 = Math.round(sy - 54 - p * 54);
    const rx0 = Math.round(6 + p * 11);
    const ry0 = Math.round(5 + p * 8);
    ctx.save();
    try {
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.68;
    fillPixelEllipse(ctx, cx0 + 2, cy0 + 2, rx0, ry0, '#cbd5e1');
    fillPixelEllipse(ctx, cx0, cy0, rx0, ry0, '#f8fafc');
    fillPixelEllipse(ctx, cx0 - 2, cy0 - 2, Math.max(3, Math.round(rx0 * 0.6)), Math.max(2, Math.round(ry0 * 0.55)), '#ffffff');
    } finally {
      ctx.restore();
    }
  }

  // 3. Horizontal Beveled Honey-Cedar Chinked Log Cabin Walls + Stone Foundation
  rect(ctx, sx - 2, sy + 20, wallW + 4, wallH + 4, '#23140e');
  const logH = 12;
  for (let ly = sy + 22; ly < sy + 120; ly += logH) {
    const idx = Math.floor((ly - (sy + 22)) / logH);
    const tone = shadeHex('#b87940', (hash2d(idx, 55) - 0.5) * 0.14);
    const hi = shadeHex(tone, 0.24);
    const sh = shadeHex(tone, -0.26);
    const deep = shadeHex(tone, -0.4);
    rect(ctx, sx, ly, wallW, 2, '#e8dac2'); // cream mortar chinking
    rect(ctx, sx, ly + 2, wallW, logH - 2, tone);
    rect(ctx, sx, ly + 2, wallW, 2, hi);
    rect(ctx, sx, ly + logH - 3, wallW, 2, sh);
    rect(ctx, sx, ly + logH - 1, wallW, 1, deep);
    for (let g = 0; g < 3; g++) {
      const gx = sx + 10 + Math.floor(hash2d(idx * 9 + g, 67) * (wallW - 32));
      rect(ctx, gx, ly + 5, 14, 1, sh);
    }
  }
  // Sculpted fieldstone foundation base
  drawFieldstoneWall(ctx, sx - 2, sy + 120, wallW + 4, 24, '#7d8594', '#23140e', 16, 10, 61, true);

  // Corner mortise timber pillars & protruding log-end notches
  for (const cx0 of [sx - 6, sx + wallW - 8]) {
    drawWoodPlanks(ctx, cx0, sy + 22, 14, 120, '#6e3d1e', '#23140e', true, 6, cx0);
    for (let ly = sy + 28; ly < sy + 114; ly += 24) {
      const endX = cx0 < sx + 50 ? cx0 - 6 : cx0 + 14;
      drawBevelPanel(ctx, endX, ly, 6, 9, '#8c532b', '#23140e', 1);
    }
  }

  // Stacked firewood bundle nestled against left chalet wall!
  drawBevelPanel(ctx, sx - 24, sy + 112, 20, 30, '#4a2812', '#23140e', 2);
  for (let fy = sy + 118; fy <= sy + 134; fy += 8) {
    for (let fx = sx - 20; fx <= sx - 10; fx += 7) {
      fillPixelEllipse(ctx, fx, fy, 3, 3, '#c98d52');
      px(ctx, fx, fy, '#78350f');
    }
  }
  drawSnowBlanketStrip(ctx, sx - 26, sy + 107, 24, 5, 62, skyMode);

  // 4. Warm Glowing Interior Serving Window Bay + Cocoa Shelves + 72×96 雪狐店主「霜糖」!
  const winX = sx + 18;
  const winY = sy + 48;
  const winW = 136;
  const winH = 54;
  drawBevelPanel(ctx, winX - 4, winY - 4, winW + 8, winH + 8, '#542c14', '#23140e', 2);
  // Warm candlelit chalet interior backdrop
  rect(ctx, winX, winY, winW, winH, '#5c2d12');
  rect(ctx, winX + 2, winY + 2, winW - 4, winH - 4, '#9a4f1b');
  rect(ctx, winX + 4, winY + 4, winW - 8, winH - 12, '#d98a2b');
  rect(ctx, winX + 8, winY + 6, winW - 16, 26, '#fde68a');
  // Interior wooden cocoa shelf with colorful cocoa tins & ceramic jars!
  rect(ctx, winX + 6, winY + 22, winW - 12, 3, '#542c14');
  const tinCols = ['#e11d48', '#0d9488', '#f59e0b', '#e11d48', '#38bdf8'];
  tinCols.forEach((tc, ti) => {
    const tx = winX + 12 + ti * 24;
    if (ti === 2) return; // leave center clear for Shuangtang!
    drawBevelPanel(ctx, tx, winY + 10, 12, 12, tc, '#23140e', 1);
    rect(ctx, tx + 2, winY + 13, 8, 3, '#fffbeb');
  });

  // Warm radial hearth light spilling out onto the snow!
  drawPixelGlow(
    ctx,
    sx + wallW / 2,
    winY + 26,
    skyMode === 'night' ? 86 : 54,
    '#fde047',
    skyMode === 'night' ? 0.34 : 0.18,
    58,
    4
  );

  // === EXCLUSIVE NPC #1: 雪狐店主「霜糖」 (72×96 Koi-Density Sprite inside chalet window!) ===
  const foxFrame: 0 | 1 = Math.floor(t * 2.2) % 2 === 0 ? 0 : 1;
  const foxBlink = ((t * 1000) % 3800) > 3640;
  const foxSprite = getFrostFoxSprite(foxFrame, foxBlink);
  if (foxSprite) {
    ctx.save();
    try {
    ctx.beginPath();
    ctx.rect(winX, winY - 2, winW, winH + 4);
    ctx.clip();
    const foxBob = Math.round(Math.sin(t * 2.8) * 1.2);
    ctx.drawImage(foxSprite, Math.round(sx + wallW / 2 - 36), Math.round(winY - 12 + foxBob), 72, 96);
    } finally {
      ctx.restore();
    }
  }

  // Beveled Oak Serving Counter Sill + Copper Kettle & Marshmallow Mug
  drawBevelPanel(ctx, sx + 10, winY + winH - 2, wallW - 20, 12, '#a16207', '#23140e', 2);
  rect(ctx, sx + 14, winY + winH, wallW - 28, 3, '#fbbf24');
  // Gleaming copper cocoa kettle on left of sill
  drawBevelPanel(ctx, sx + 22, winY + winH - 16, 16, 14, '#d97706', '#23140e', 2);
  rect(ctx, sx + 25, winY + winH - 13, 5, 6, '#fef08a');
  drawBevelPanel(ctx, sx + 26, winY + winH - 20, 8, 4, '#92400e', '#23140e', 1);
  // Marshmallow cocoa mug on right of sill
  drawBevelPanel(ctx, sx + 126, winY + winH - 13, 12, 11, '#e11d48', '#23140e', 2);
  rect(ctx, sx + 128, winY + winH - 15, 8, 3, '#ffffff');
  // Animated pixel steam wisps curling from kettle & mug!
  for (let st = 0; st < 3; st++) {
    const sp = (t * 0.85 + st * 0.33) % 1;
    const stx = Math.round(sx + 30 + Math.sin(t * 3.2 + st * 2) * 4);
    const sty = Math.round(winY + winH - 22 - sp * 28);
    rect(ctx, stx, sty, 4, 4, `rgba(255, 255, 255, ${(0.78 * (1 - sp)).toFixed(2)})`);
    const stx2 = Math.round(sx + 132 + Math.cos(t * 3.0 + st * 2) * 3);
    const sty2 = Math.round(winY + winH - 18 - sp * 22);
    rect(ctx, stx2, sty2, 3, 3, `rgba(255, 255, 255, ${(0.72 * (1 - sp)).toFixed(2)})`);
  }

  // 5. Berry-Red & Cream Scalloped Festive Striped Awning
  drawBevelPanel(ctx, sx + 6, sy + 26, wallW - 12, 22, '#be123c', '#2b0d14', 2);
  for (let ax = sx + 8; ax < sx + wallW - 16; ax += 20) {
    rect(ctx, ax, sy + 28, 10, 18, '#fff7ed');
    rect(ctx, ax, sy + 28, 10, 3, '#ffffff');
    // Scalloped bottom valance tabs
    fillPixelEllipse(ctx, ax + 5, sy + 48, 5, 4, '#2b0d14');
    fillPixelEllipse(ctx, ax + 5, sy + 47, 4, 3, '#fff7ed');
    fillPixelEllipse(ctx, ax + 15, sy + 48, 5, 4, '#2b0d14');
    fillPixelEllipse(ctx, ax + 15, sy + 47, 4, 3, '#be123c');
  }

  // 6. Authentic Scalloped Burgundy-and-Oak Shingled Chalet Roof + Thick Snow + Crystal Icicles!
  const cRoofRows = 7;
  for (let r = 0; r < cRoofRows; r++) {
    const rw = 216 - r * 26;
    const rx = Math.round(sx + wallW / 2 - rw / 2);
    const ry = sy + 18 - r * 10;
    drawShingledRoofRow(ctx, rx, ry, rw, 11, '#a61c3c', '#871530', '#23140e', 16, r);
    drawSnowBlanketStrip(ctx, rx + 2, ry - 1, rw - 4, r === 0 ? 9 : 8, 210 + r * 17, skyMode);
  }
  // Carved oak gable ridge cap & chalet cocoa emblem
  drawBevelPanel(ctx, sx + 56, sy - 48, 60, 10, '#b83b56', '#23140e', 2);
  drawSnowBlanketStrip(ctx, sx + 54, sy - 53, 64, 7, 220, skyMode);
  // Overhanging eaves rafters + sparkling crystal icicles!
  for (let ex = sx - 16; ex <= sx + wallW + 10; ex += 18) {
    drawBevelPanel(ctx, ex, sy + 27, 6, 7, '#5c3318', '#23140e', 1);
  }
  drawIcicleFringe(ctx, sx - 18, sx + wallW + 16, sy + 30, 14, 231);

  // 7. Twin Swaying Warm Brass Eaves Lanterns!
  for (let side = 0; side < 2; side++) {
    const anchorX = side === 0 ? sx + 4 : sx + wallW - 4;
    const sw = Math.round(Math.sin(t * 2.6 + side * 1.4) * 3);
    const lx = anchorX + sw;
    const ly = sy + 44;
    rect(ctx, anchorX, sy + 30, 2, 14, '#1e293b');
    drawBevelPanel(ctx, lx - 5, ly, 10, 13, '#fde047', '#23140e', 2);
    rect(ctx, lx - 2, ly + 3, 4, 7, '#ffffff');
    drawPixelGlow(ctx, lx, ly + 6, skyMode === 'night' ? 38 : 24, '#fbbf24', skyMode === 'night' ? 0.38 : 0.2, 38, 4);
  }

  // 8. Cozy Banded Oak Barrel Table beside Chalet (right side, x=458..490, y=496..534)
  fillPixelEllipse(ctx, 472, 534, 16, 4, 'rgba(15, 29, 54, 0.28)');
  drawWoodPlanks(ctx, 460, 504, 24, 28, '#854d0e', '#23140e', true, 6, 73);
  rect(ctx, 462, 511, 20, 3, '#334155');
  rect(ctx, 462, 522, 20, 3, '#334155');
  drawBevelPanel(ctx, 454, 498, 36, 8, '#b45309', '#23140e', 2);
  // Candle & warm cocoa cup on barrel table
  drawBevelPanel(ctx, 462, 488, 7, 10, '#e11d48', '#23140e', 1);
  rect(ctx, 464, 487, 3, 2, '#ffffff');
  rect(ctx, 476, 488, 5, 10, '#fffbeb');
  rect(ctx, 477, 484, 3, 4, '#fde047');
  drawPixelGlow(ctx, 478, 486, 18, '#fde047', skyMode === 'night' ? 0.34 : 0.18, 18, 3);

  if (hovered) {
    drawPixelGlow(ctx, sx + wallW / 2, sy + 64, 98, '#fb7185', 0.22, 76, 3);
  }
}

/** LANDMARK 3: 雪松祈愿钟楼 (Alpine Bell Tower with Swinging Gilded Bronze Bell) */
function drawHiResBellTower(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean,
  bellRingElapsedSec: number | null
): void {
  const cx = 908;
  const baseY = 512;
  const isRinging = bellRingElapsedSec !== null && bellRingElapsedSec >= 0 && bellRingElapsedSec < 2.2;

  // 1. Ground contact shadow
  ctx.save();
  try {
  ctx.globalAlpha = 0.28;
  fillRoundedPixelRect(ctx, cx - 60, baseY - 4, 120, 16, 6, '#1b3452');
  } finally {
    ctx.restore();
  }

  // Modular HD Aurora Belltower Sprite (keeps live ringing snow cascade & hover aura!)
  if (drawModularSpriteBottom(ctx, 'buildings', 'prop_aurora_belltower', cx, baseY + 4, 158, 318)) {
    if (isRinging && bellRingElapsedSec !== null) {
      const p = Math.min(1, bellRingElapsedSec / 1.45);
      for (let i = 0; i < 20; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const spread = 16 + hash2d(i, 401) * 44;
        const delay = hash2d(i, 409) * 0.28;
        const lp = Math.max(0, Math.min(1, (p - delay) / (1 - delay)));
        if (lp <= 0) continue;
        const sx = Math.round(cx + side * (spread + lp * 22) + Math.sin(lp * 8 + i) * 6);
        const sy = Math.round(baseY - 212 + lp * lp * 194);
        const sz = Math.max(2, Math.round((1 - lp * 0.4) * (i % 3 === 0 ? 7 : 5)));
        rect(ctx, sx, sy, sz, sz, `rgba(248, 250, 252, ${(0.92 * (1 - lp)).toFixed(2)})`);
      }
    }
    if (hovered) {
      drawPixelGlow(ctx, cx, baseY - 150, 88, '#fde047', 0.22, 110, 3);
    }
    return;
  }

  // 2. Stacked Fieldstone Masonry Plinth Base + Arched Oak Door (y: 462..512)
  drawFieldstoneWall(ctx, cx - 54, baseY - 50, 108, 52, '#738296', '#1e293b', 18, 12, 81, true);
  drawBevelPanel(ctx, cx - 58, baseY - 56, 116, 8, '#94a3b8', '#1e293b', 2);
  drawSnowBlanketStrip(ctx, cx - 58, baseY - 60, 116, 6, 82, skyMode);

  // Recessed arched oak door with iron hinges & warm glowing peephole
  fillPixelEllipse(ctx, cx, baseY - 22, 18, 18, '#1e293b');
  rect(ctx, cx - 18, baseY - 22, 36, 22, '#1e293b');
  fillPixelEllipse(ctx, cx, baseY - 21, 14, 14, '#78350f');
  drawWoodPlanks(ctx, cx - 14, baseY - 22, 28, 22, '#7c431e', '#23140e', true, 7, 83);
  // Iron strap hinges & glowing amber lancet glass in door
  rect(ctx, cx - 12, baseY - 14, 8, 2, '#1e293b');
  rect(ctx, cx - 12, baseY - 6, 8, 2, '#1e293b');
  drawBevelPanel(ctx, cx - 5, baseY - 28, 10, 10, '#fde047', '#23140e', 2);
  drawPixelGlow(ctx, cx, baseY - 22, 28, '#fde047', skyMode === 'night' ? 0.3 : 0.16, 22, 3);

  // 3. Beveled Cedar Timber Tower Shaft + Mullioned Glow Window + Balcony Rail (y: 360..458)
  drawWoodPlanks(ctx, cx - 40, baseY - 152, 80, 98, '#854e27', '#23140e', true, 10, 87);
  // Corner carved timber pilasters & alpine X-bracing
  drawBevelPanel(ctx, cx - 42, baseY - 154, 10, 100, '#5e3418', '#23140e', 2);
  drawBevelPanel(ctx, cx + 32, baseY - 154, 10, 100, '#5e3418', '#23140e', 2);
  drawPixelLine(ctx, cx - 32, baseY - 60, cx + 32, baseY - 94, '#4f2a12', 4);
  drawPixelLine(ctx, cx + 32, baseY - 60, cx - 32, baseY - 94, '#4f2a12', 4);

  // Warm mullioned gothic-framed window in mid-shaft
  drawBevelPanel(ctx, cx - 14, baseY - 134, 28, 38, '#4a2610', '#23140e', 2);
  rect(ctx, cx - 10, baseY - 130, 20, 30, '#fef08a');
  rect(ctx, cx - 8, baseY - 128, 16, 13, '#fffbeb');
  rect(ctx, cx - 1, baseY - 130, 2, 30, '#5c2b0a');
  rect(ctx, cx - 10, baseY - 116, 20, 2, '#5c2b0a');
  drawPixelLine(ctx, cx - 7, baseY - 106, cx + 3, baseY - 124, '#ffffff', 1);
  if (skyMode !== 'day') {
    drawPixelGlow(ctx, cx, baseY - 115, 34, '#fef08a', 0.28, 34, 3);
  }

  // Overhanging wooden belfry balcony & snow-dusted railing!
  drawBevelPanel(ctx, cx - 48, baseY - 158, 96, 10, '#633719', '#23140e', 2);
  // Balcony balustrade posts
  for (let bx = cx - 44; bx <= cx + 40; bx += 12) {
    rect(ctx, bx, baseY - 170, 4, 12, '#4a2610');
    rect(ctx, bx + 1, baseY - 170, 2, 12, '#8c532b');
  }
  drawBevelPanel(ctx, cx - 48, baseY - 174, 96, 5, '#7c4824', '#23140e', 1);
  drawSnowBlanketStrip(ctx, cx - 48, baseY - 178, 96, 5, 89, skyMode);

  // 4. Open Timber Belfry Chamber & Detailed Swinging Gilded Bronze Bell! (y: 298..354)
  rect(ctx, cx - 34, baseY - 216, 68, 60, '#101b30');
  drawBevelPanel(ctx, cx - 40, baseY - 218, 10, 62, '#693b1c', '#23140e', 2);
  drawBevelPanel(ctx, cx + 30, baseY - 218, 10, 62, '#693b1c', '#23140e', 2);
  // Warm golden belfry glow
  drawPixelGlow(
    ctx,
    cx,
    baseY - 186,
    isRinging ? 54 : 34,
    '#fde047',
    isRinging ? 0.46 : skyMode === 'night' ? 0.3 : 0.16,
    42,
    4
  );

  // Swinging Gilded Bronze Bell (multi-tone sculpted gold/amber/cream shading!)
  const swingAmp = isRinging ? Math.max(2, 11 * (1 - (bellRingElapsedSec ?? 0) / 2.2)) : 1.5;
  const swingFreq = isRinging ? 15.5 : 1.9;
  const swing = Math.sin(t * swingFreq) * swingAmp;
  const bellX = Math.round(cx + swing);
  const bellY = baseY - 202;

  // Heavy crossbeam & iron yoke
  drawBevelPanel(ctx, cx - 32, baseY - 214, 64, 8, '#4a240e', '#23140e', 2);
  drawBevelPanel(ctx, cx - 4, baseY - 210, 8, 10, '#334155', '#0f172a', 1);

  // Sculpted bronze bell silhouette with flared lip & specular shine
  fillPixelEllipse(ctx, bellX, bellY + 6, 13, 8, '#451a03');
  rect(ctx, bellX - 13, bellY + 6, 26, 16, '#451a03');
  rect(ctx, bellX - 17, bellY + 20, 34, 8, '#451a03');
  // Inner gilded bronze fill
  fillPixelEllipse(ctx, bellX, bellY + 7, 11, 6, '#d97706');
  rect(ctx, bellX - 11, bellY + 7, 22, 14, '#f59e0b');
  rect(ctx, bellX - 15, bellY + 21, 30, 5, '#fbbf24');
  // Gleaming vertical specular highlight + decorative bronze band
  rect(ctx, bellX - 7, bellY + 5, 5, 19, '#fef08a');
  rect(ctx, bellX - 6, bellY + 6, 2, 16, '#ffffff');
  rect(ctx, bellX - 12, bellY + 18, 24, 2, '#b45309');
  // Swinging clapper
  fillPixelEllipse(ctx, bellX + Math.round(swing * 0.45), bellY + 28, 4, 4, '#451a03');
  fillPixelEllipse(ctx, bellX + Math.round(swing * 0.45) - 1, bellY + 27, 2, 2, '#b45309');

  // 5. Pitched Slate-Shingled Steeple Roof + Snow Drift + Icicles + Golden Weather-Cross!
  const steepleRows = 8;
  for (let r = 0; r < steepleRows; r++) {
    const rw = 114 - r * 13;
    const rx = Math.round(cx - rw / 2);
    const ry = baseY - 222 - r * 10;
    drawShingledRoofRow(ctx, rx, ry, rw, 11, '#274066', '#1c304f', '#0f1829', 12, r);
    drawSnowBlanketStrip(ctx, rx + 1, ry - 1, rw - 2, r === 0 ? 8 : 6, 310 + r * 11, skyMode);
  }
  drawIcicleFringe(ctx, cx - 54, cx + 54, baseY - 210, 12, 321);

  // Gleaming golden weather-cross / snowflake spire finial
  const finY = baseY - 318;
  rect(ctx, cx - 2, finY, 4, 22, '#b45309');
  rect(ctx, cx - 1, finY, 2, 20, '#fde047');
  rect(ctx, cx - 9, finY + 6, 18, 4, '#b45309');
  rect(ctx, cx - 8, finY + 7, 16, 2, '#fef08a');
  fillPixelEllipse(ctx, cx, finY + 8, 4, 4, '#fbbf24');
  rect(ctx, cx - 1, finY + 6, 2, 2, '#ffffff');

  // Cascading snow puffs tumbling down from the bell tower eaves when rung!
  if (isRinging && bellRingElapsedSec !== null) {
    const p = Math.min(1, bellRingElapsedSec / 1.45);
    for (let i = 0; i < 20; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spread = 16 + hash2d(i, 401) * 44;
      const delay = hash2d(i, 409) * 0.28;
      const lp = Math.max(0, Math.min(1, (p - delay) / (1 - delay)));
      if (lp <= 0) continue;
      const sx = Math.round(cx + side * (spread + lp * 22) + Math.sin(lp * 8 + i) * 6);
      const sy = Math.round(baseY - 212 + lp * lp * 194);
      const sz = Math.max(2, Math.round((1 - lp * 0.4) * (i % 3 === 0 ? 7 : 5)));
      rect(ctx, sx, sy, sz, sz, `rgba(248, 250, 252, ${(0.92 * (1 - lp)).toFixed(2)})`);
    }
  }

  if (hovered) {
    drawPixelGlow(ctx, cx, baseY - 150, 88, '#fde047', 0.22, 110, 3);
  }
}

/** LANDMARK 4: 暴风雪山庄古堡大门 (Snowstorm Manor — Corrupted Gothic vs Purified Alpine Villa) */
function drawHiResSnowstormManor(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean,
  manorCleared = false
): void {
  const mx = 1136;

  if (!manorCleared) {
    // ========================================================================
    // BEFORE CLEAR: 未净化 · 阴暗压抑诡异 (Corrupted Gothic Snowstorm Manor)
    // ========================================================================
    // 1. Dark Brooding Basalt-Violet Cliff Pedestal with Jagged Faceted Cliff Rock Buttresses & Snow Drifts (x: 994..1280, y: 418..520)
    drawFieldstoneWall(ctx, 1024, 424, 256, 94, '#1b182e', '#0a0814', 24, 14, 91, false);
    // Vertical cliff rock buttress piers & dark basalt fracture crags breaking the rectangular wall
    for (const bx0 of [1034, 1072, 1196, 1244]) {
      drawBevelPanel(ctx, bx0, 424, 16, 92, '#24203b', '#0a0814', 2);
      rect(ctx, bx0 + 2, 428, 3, 84, '#363157');
      rect(ctx, bx0 + 11, 428, 3, 84, '#110f21');
    }
    // Frosted gloomy slate snow crust along cliff ledge
    rect(ctx, 1020, 418, 260, 10, '#141226');
    rect(ctx, 1022, 419, 256, 6, '#393654');
    rect(ctx, 1024, 419, 252, 2, '#64618a');
    // Jagged faceted dark-basalt cliff rock buttress clusters flanking left slope, cliff base & right edge!
    const darkCliffBoulders: readonly [number, number, number, number, string, number][] = [
      [992, 474, 46, 44, '#24203b', 801],
      [1014, 452, 38, 36, '#2b2645', 802],
      [1028, 488, 38, 30, '#1e1a33', 803],
      [1058, 494, 34, 24, '#26223d', 804],
      [1202, 492, 38, 26, '#24203b', 805],
      [1234, 472, 44, 46, '#1c1830', 806],
    ];
    for (const [rx, ry, rw, rh, col, bSeed] of darkCliffBoulders) {
      drawGraniteBoulder(ctx, rx, ry, rw, rh, col, false, false, bSeed, 'winter', 'night');
    }
    // Wind-carved chilled snow drifts banked along cliff foot
    drawSnowBlanketStrip(ctx, 992, 510, 82, 8, 811, 'night');
    drawSnowBlanketStrip(ctx, 1200, 510, 78, 8, 812, 'night');

    // Modular HD Cursed Snowstorm Manor (keeps live cliff pedestal, blizzard mist & circling ravens!)
    if (drawModularSpriteBottom(ctx, 'buildings', 'landmark_manor_cursed', mx + 2, 496, 268, 272)) {
      for (let m = 0; m < 7; m++) {
        const p = (t * (0.18 + (m % 3) * 0.06) + m * 0.16) % 1;
        const wx = Math.round(1012 + p * 244);
        const wy = Math.round(484 + (m % 3) * 11 + Math.sin(t * 1.4 + m * 2.1) * 4);
        const env = Math.sin(p * Math.PI);
        const mw = 34 + (m % 3) * 18;
        ctx.save();
        try {
        ctx.globalAlpha = 0.44 * env;
        fillPixelEllipse(ctx, wx, wy, mw, 7 + (m % 2) * 3, m % 2 === 0 ? '#4c1d95' : '#3b0764');
        fillPixelEllipse(ctx, wx + 6, wy - 2, Math.round(mw * 0.65), 4, '#7e22ce');
        } finally {
          ctx.restore();
        }
      }
      if (hovered) {
        drawPixelGlow(ctx, mx + 2, 380, 114, '#c084fc', 0.26, 128, 3);
      }
      return;
    }

    const stoneMain = '#252338';
    const stoneDark = '#181629';
    const spireA = '#1c1a33';
    const spireB = '#121024';

    // Helper for jagged dark frost-icicles under eaves
    const drawDarkIcicles = (xStart: number, xEnd: number, y: number, seed: number) => {
      for (let ix = xStart; ix <= xEnd; ix += 7) {
        const n = hash2d(ix, seed);
        if (n < 0.16) continue;
        const len = 7 + Math.floor(n * 12);
        rect(ctx, ix - 2, y, 5, 2, '#312b52');
        rect(ctx, ix - 1, y, 3, Math.max(3, Math.floor(len * 0.62)), '#4c4472');
        rect(ctx, ix, y, 2, len, '#7c6ca8');
        rect(ctx, ix, y + len - 2, 1, 2, '#c4b5fd');
      }
    };

    // 2. Twin Brooding Charcoal-Violet Gothic Battlement Turrets
    for (const tx of [mx - 78, mx + 40]) {
      drawFieldstoneWall(ctx, tx, 286, 40, 214, stoneMain, '#0b0916', 16, 10, tx, false);
      for (let qy = 294; qy < 490; qy += 20) {
        drawBevelPanel(ctx, tx - 2, qy, 8, 10, '#302c48', '#0b0916', 1);
        drawBevelPanel(ctx, tx + 34, qy + 10, 8, 10, stoneDark, '#0b0916', 1);
      }

      // Corbeled dark parapet & jagged dark icicles
      drawBevelPanel(ctx, tx - 6, 276, 52, 12, stoneDark, '#090714', 2);
      drawDarkIcicles(tx - 4, tx + 42, 288, tx + 31);
      for (let c = 0; c < 3; c++) {
        drawBevelPanel(ctx, tx - 5 + c * 18, 264, 14, 14, '#2c2842', '#090714', 2);
        rect(ctx, tx - 4 + c * 18, 262, 12, 3, '#4f4c70');
      }

      // Steep dark slate spire + jagged icicle fringe + gothic iron spike finial
      for (let r = 0; r < 6; r++) {
        const rw = 48 - r * 7;
        const rx = Math.round(tx + 20 - rw / 2);
        const ry = 256 - r * 9;
        drawShingledRoofRow(ctx, rx, ry, rw, 10, spireA, spireB, '#070612', 10, r);
        rect(ctx, rx, ry, Math.max(3, Math.round(rw * 0.28)), 2, '#47436b');
      }
      rect(ctx, tx + 19, 190, 2, 20, '#64748b');
      rect(ctx, tx + 15, 197, 10, 2, '#475569');
      px(ctx, tx + 19, 188, '#c084fc');

      // Shuttered upper turret lancet window with eerie flickering crimson-violet glow
      const winFlicker = 0.62 + 0.38 * Math.sin(t * 7.8 + tx * 0.3) * Math.cos(t * 3.1 + tx);
      const eerieCol = winFlicker > 0.72 ? '#e11d48' : '#a855f7';
      const eerieCore = winFlicker > 0.72 ? '#fda4af' : '#e879f9';
      fillPixelEllipse(ctx, tx + 20, 326, 8, 8, '#090714');
      rect(ctx, tx + 12, 326, 16, 28, '#090714');
      fillPixelEllipse(ctx, tx + 20, 326, 5, 5, eerieCol);
      rect(ctx, tx + 15, 326, 10, 24, eerieCol);
      rect(ctx, tx + 17, 328, 6, 18, eerieCore);
      // Heavy slanted wooden shutters + iron bars across glass
      rect(ctx, tx + 10, 325, 4, 28, '#141122');
      rect(ctx, tx + 26, 325, 4, 28, '#141122');
      for (let sy = 330; sy <= 348; sy += 4) {
        rect(ctx, tx + 14, sy, 12, 2, '#110e1f');
      }
      rect(ctx, tx + 19, 321, 2, 30, '#090714');
      drawPixelGlow(ctx, tx + 20, 336, 30, eerieCol, 0.34 * winFlicker, 30, 4);
    }

    // 3. Central Dark Gothic Gatehouse Facade (x: mx-40..mx+44, y: 318..500)
    drawFieldstoneWall(ctx, mx - 40, 318, 84, 182, stoneMain, '#0b0916', 18, 12, 109, false);
    drawBevelPanel(ctx, mx - 42, 310, 88, 10, stoneDark, '#080612', 2);
    drawDarkIcicles(mx - 38, mx + 40, 320, 505);
    for (let c = 0; c < 4; c++) {
      drawBevelPanel(ctx, mx - 38 + c * 22, 298, 14, 14, '#2a2640', '#080612', 2);
      rect(ctx, mx - 37 + c * 22, 296, 12, 3, '#474368');
    }

    // 4. Pulsing Purple Cursed Attic Orb / Crystal in Gothic Rose Niche!
    const rcx = mx + 2;
    const rcy = 362;
    const orbPulse = 0.72 + 0.28 * Math.sin(t * 3.8);
    fillPixelEllipse(ctx, rcx, rcy, 23, 23, '#090714');
    fillPixelEllipse(ctx, rcx, rcy, 19, 19, '#1f1138');
    fillPixelEllipse(ctx, rcx, rcy, 15, 15, '#4c1d95');
    // Pulsing cursed violet-crimson crystal facet core
    fillPixelEllipse(ctx, rcx, rcy, Math.round(11 + orbPulse * 2), Math.round(11 + orbPulse * 2), '#9333ea');
    fillPixelEllipse(ctx, rcx, rcy, 8, 8, '#c026d3');
    fillPixelEllipse(ctx, rcx, rcy - 1, 5, 5, orbPulse > 0.88 ? '#fda4af' : '#e879f9');
    rect(ctx, rcx - 2, rcy - 3, 4, 4, '#fae8ff');
    // Jagged dark iron lattice cage over the cursed orb
    rect(ctx, rcx - 1, rcy - 19, 2, 38, '#140c26');
    rect(ctx, rcx - 19, rcy - 1, 38, 2, '#140c26');
    drawPixelLine(ctx, rcx - 13, rcy - 13, rcx + 13, rcy + 13, '#140c26', 2);
    drawPixelLine(ctx, rcx + 13, rcy - 13, rcx - 13, rcy + 13, '#140c26', 2);
    // Pulsing eerie violet & crimson arcane aura
    drawPixelGlow(ctx, rcx, rcy, Math.round(48 + orbPulse * 12), '#a855f7', 0.42 * orbPulse, 48, 4);
    drawPixelGlow(ctx, rcx, rcy, Math.round(28 + orbPulse * 6), '#e11d48', 0.22 * orbPulse, 28, 3);

    // 5. Sinister Dark-Barred Iron Portcullis Gate Closed Tight!
    fillPixelEllipse(ctx, mx + 2, 444, 34, 34, '#121020');
    rect(ctx, mx - 32, 444, 68, 56, '#121020');
    fillPixelEllipse(ctx, mx + 2, 444, 28, 28, '#07050f');
    rect(ctx, mx - 26, 444, 56, 56, '#07050f');
    // Faint ominous crimson-violet abyssal seep behind closed bars
    drawPixelGlow(
      ctx,
      mx + 2,
      468,
      32,
      '#9333ea',
      0.24 + 0.08 * Math.sin(t * 4.5),
      28,
      4
    );
    drawPixelGlow(
      ctx,
      mx + 2,
      476,
      20,
      '#dc2626',
      0.16 + 0.08 * Math.cos(t * 5.7),
      18,
      3
    );
    // Heavy closed iron portcullis bars + iron lockplate + sharp bottom spikes
    for (let gx = mx - 22; gx <= mx + 26; gx += 6) {
      rect(ctx, gx, 417, 3, 82, '#1e1b2e');
      rect(ctx, gx, 417, 1, 82, '#474363');
      rect(ctx, gx + 1, 496, 1, 4, '#64618a');
    }
    for (const gy of [436, 456, 474, 490]) {
      rect(ctx, mx - 26, gy, 56, 3, '#1e1b2e');
      rect(ctx, mx - 26, gy, 56, 1, '#474363');
    }
    // Dark iron seal lock in center of portcullis
    drawBevelPanel(ctx, mx - 4, 460, 12, 14, '#27233a', '#090714', 2);
    rect(ctx, mx, 465, 4, 5, '#e11d48');

    // Carved Gothic Basalt Cheek Walls + 3-Tier Snow-Dusted Manor Steps with Cast Riser Shadows
    ctx.save();
    try {
    ctx.globalAlpha = 0.34;
    rect(ctx, mx - 56, 516, 116, 5, '#07050f');
    } finally {
      ctx.restore();
    }
    const darkSteps: readonly { x: number; y: number; w: number; h: number; base: string; hi: string }[] = [
      { x: mx - 36, y: 492, w: 76, h: 9, base: '#302d47', hi: '#565278' },
      { x: mx - 42, y: 500, w: 88, h: 9, base: '#3a3654', hi: '#645f8a' },
      { x: mx - 48, y: 508, w: 100, h: 10, base: '#454061', hi: '#746f9c' },
    ];
    for (const st of darkSteps) {
      drawBevelPanel(ctx, st.x, st.y, st.w, st.h, st.base, '#0b0916', 2);
      rect(ctx, st.x + 2, st.y + 2, st.w - 4, 2, st.hi);
      // Cast riser shadow below overhanging nosing
      rect(ctx, st.x + 2, st.y + 5, st.w - 4, 2, '#131124');
      // Subtle cut-stone block joints
      rect(ctx, st.x + Math.floor(st.w * 0.3), st.y + 2, 1, st.h - 4, '#1b182e');
      rect(ctx, st.x + Math.floor(st.w * 0.7), st.y + 2, 1, st.h - 4, '#1b182e');
      // Frosted snow dusting clinging to outer tread edges
      rect(ctx, st.x + 2, st.y + 2, 16, 2, '#6c6894');
      rect(ctx, st.x + 3, st.y + 2, 10, 1, '#a5a1cc');
      rect(ctx, st.x + st.w - 18, st.y + 2, 16, 2, '#6c6894');
      rect(ctx, st.x + st.w - 13, st.y + 2, 10, 1, '#a5a1cc');
    }
    // Flanking carved gothic stone cheek walls
    for (const cx0 of [mx - 54, mx + 44]) {
      drawFieldstoneWall(ctx, cx0, 488, 14, 29, '#2b2740', '#090714', 10, 9, cx0 + 19, false);
      drawBevelPanel(ctx, cx0 - 2, 485, 18, 6, '#3d3859', '#090714', 1);
      rect(ctx, cx0, 484, 14, 2, '#7c78a3');
      drawBevelPanel(ctx, cx0 - 1, 506, 16, 11, '#322e4a', '#090714', 1);
      rect(ctx, cx0 + 1, 505, 12, 2, '#8b87b5');
    }

    // 6. Twin Eerie Cursed Violet-Crimson Flame Braziers
    for (let side = 0; side < 2; side++) {
      const fx = side === 0 ? mx - 52 : mx + 56;
      const fy = 456;
      const fl = Math.sin(t * 15 + side * 2.4);
      drawBevelPanel(ctx, fx - 5, fy + 26, 10, 28, '#191728', '#070610', 2);
      drawBevelPanel(ctx, fx - 8, fy + 48, 16, 8, '#252338', '#070610', 2);
      drawBevelPanel(ctx, fx - 9, fy + 16, 18, 12, '#252338', '#070610', 2);
      rect(ctx, fx - 6, fy + 14, 12, 4, '#581c87');

      drawPixelGlow(ctx, fx, fy + 4, 44 + fl * 4, '#a855f7', 0.36, 44, 4);
      drawPixelGlow(ctx, fx, fy + 2, 22 + fl * 3, '#e11d48', 0.24, 22, 3);
      fillPixelEllipse(ctx, fx, fy + 8, 7, 7, '#6b21a8');
      fillPixelEllipse(ctx, fx + Math.round(fl * 2), fy + 2, 5, 7, '#c026d3');
      fillPixelEllipse(ctx, fx + Math.round(fl * 2.5), fy - 1, 3, 5, '#f43f5e');
      rect(ctx, fx + Math.round(fl * 2) - 1, fy - 5, 2, 4, '#f5d0fe');

      for (let e = 0; e < 4; e++) {
        const ep = (t * 0.95 + e * 0.25 + side * 0.4) % 1;
        const ex = Math.round(fx + Math.sin(ep * 9 + e * 2) * 8);
        const ey = Math.round(fy - 4 - ep * 36);
        rect(ctx, ex, ey, 2, 2, ep < 0.5 ? '#e879f9' : '#f43f5e');
      }
    }

    // 7. Creeping Ominous Dark-Purple Blizzard Mist Wisps rolling across the manor base!
    for (let m = 0; m < 7; m++) {
      const p = (t * (0.18 + (m % 3) * 0.06) + m * 0.16) % 1;
      const wx = Math.round(1012 + p * 244);
      const wy = Math.round(484 + (m % 3) * 11 + Math.sin(t * 1.4 + m * 2.1) * 4);
      const env = Math.sin(p * Math.PI);
      const mw = 34 + (m % 3) * 18;
      ctx.save();
      try {
      ctx.globalAlpha = 0.44 * env;
      fillPixelEllipse(ctx, wx, wy, mw, 7 + (m % 2) * 3, m % 2 === 0 ? '#4c1d95' : '#3b0764');
      fillPixelEllipse(ctx, wx + 6, wy - 2, Math.round(mw * 0.65), 4, '#7e22ce');
      } finally {
        ctx.restore();
      }
    }
    // Sweeping chill blizzard gusts across battlements
    for (let w = 0; w < 6; w++) {
      const p = (t * (0.55 + (w % 3) * 0.16) + w * 0.19) % 1;
      const wx = Math.round(1010 + p * 260);
      const wy = Math.round(264 + w * 36 + Math.sin(p * Math.PI * 2 + w) * 12);
      const env = Math.sin(p * Math.PI);
      rect(ctx, wx, wy, 28 + (w % 3) * 12, 2, `rgba(196, 181, 253, ${(0.44 * env).toFixed(2)})`);
    }

    // 8. 3 Tiny Dark Crow/Raven Silhouettes circling slowly above the roof turrets!
    for (let r = 0; r < 3; r++) {
      const ang = t * (0.58 + r * 0.14) + r * 2.15;
      const rx = Math.round(mx + Math.cos(ang) * (76 + r * 18));
      const ry = Math.round(196 + r * 14 + Math.sin(ang) * 18);
      const flap = Math.sin(t * 9.5 + r * 2.3) > 0 ? -2 : 2;
      // Crisp tiny pixel raven silhouette (body + flapping wings)
      rect(ctx, rx - 2, ry, 5, 2, '#090714');
      rect(ctx, rx - 6, ry + flap, 4, 2, '#141126');
      rect(ctx, rx + 3, ry + flap, 4, 2, '#141126');
      px(ctx, rx - 7, ry + flap + (flap < 0 ? -1 : 1), '#090714');
      px(ctx, rx + 7, ry + flap + (flap < 0 ? -1 : 1), '#090714');
      px(ctx, rx, ry, '#312e81');
    }

    if (hovered) {
      drawPixelGlow(ctx, mx + 2, 380, 114, '#c084fc', 0.26, 128, 3);
    }
    return;
  }

  // ==========================================================================
  // AFTER CLEAR: 已净化 · 明亮温馨正常 (Purified Warm Alpine Villa!)
  // ==========================================================================
  // 1. Warm Sunlit Alpine Cliff Pedestal with Jagged Faceted Cliff Rock Buttresses & Crisp Snow Drifts
  const cliffBase = skyMode === 'night' ? '#635a50' : '#857868';
  drawFieldstoneWall(ctx, 1024, 424, 256, 94, cliffBase, '#3d342c', 24, 14, 91, true);
  // Chiseled warm-stone cliff buttress ribs along pedestal face
  for (const bx0 of [1034, 1072, 1196, 1244]) {
    drawBevelPanel(ctx, bx0, 424, 16, 92, shadeHex(cliffBase, 0.08), '#3d342c', 2);
    rect(ctx, bx0 + 2, 428, 3, 84, shadeHex(cliffBase, 0.28));
    rect(ctx, bx0 + 11, 428, 3, 84, shadeHex(cliffBase, -0.24));
  }
  drawSnowBlanketStrip(ctx, 1020, 418, 260, 11, 92, skyMode);
  // Jagged faceted warm-alpine cliff rock buttress boulders flanking the wall + banked snow drifts!
  const warmCliffBoulders: readonly [number, number, number, number, string, number][] = [
    [992, 474, 46, 44, cliffBase, 821],
    [1014, 452, 38, 36, shadeHex(cliffBase, 0.1), 822],
    [1028, 488, 38, 30, shadeHex(cliffBase, -0.12), 823],
    [1058, 494, 34, 24, cliffBase, 824],
    [1202, 492, 38, 26, cliffBase, 825],
    [1234, 472, 44, 46, shadeHex(cliffBase, -0.14), 826],
  ];
  for (const [rx, ry, rw, rh, col, bSeed] of warmCliffBoulders) {
    drawGraniteBoulder(ctx, rx, ry, rw, rh, col, true, false, bSeed, 'winter', skyMode);
  }
  drawSnowBlanketStrip(ctx, 992, 510, 82, 8, 831, skyMode);
  drawSnowBlanketStrip(ctx, 1200, 510, 78, 8, 832, skyMode);

  // Modular HD Purified Alpine Villa Manor (keeps warm cliff pedestal, porch glow & hover aura!)
  if (drawModularSpriteBottom(ctx, 'buildings', 'landmark_manor_purified', mx + 2, 496, 268, 272)) {
    drawPixelGlow(ctx, mx + 2, 466, 56, '#fde047', 0.3 + 0.04 * Math.sin(t * 3.4), 38, 4);
    if (hovered) {
      drawPixelGlow(ctx, mx + 2, 380, 114, '#fde047', 0.24, 128, 3);
    }
    return;
  }

  const stoneMain = skyMode === 'night' ? '#c2b097' : '#ddd0bc';
  const stoneWarm = skyMode === 'night' ? '#a8947b' : '#c2b097';
  const roofA = '#3b5978';
  const roofB = '#2f4863';
  const cedarTrim = '#8f5426';
  const cedarHi = '#c27a3e';

  // 2. Cozy Stone Chimney on Right Roof with Gently Curling White Woodsmoke Puffs!
  const chX = mx + 22;
  drawFieldstoneWall(ctx, chX, 262, 22, 48, stoneWarm, '#5c4b3b', 10, 8, 777, false);
  drawBevelPanel(ctx, chX - 3, 258, 28, 6, '#e7dcc8', '#4a3b2c', 1);
  drawSnowBlanketStrip(ctx, chX - 2, 254, 14, 4, 778, skyMode);
  // Gently curling white woodsmoke puffs rising warmly into the alpine air
  for (let s = 0; s < 6; s++) {
    const sp = (t * 0.24 + s / 6) % 1;
    const sx = Math.round(chX + 12 + Math.sin(sp * 5.2 + s) * 10 + sp * 18);
    const sy = Math.round(250 - sp * 74);
    const sr = Math.round(4 + sp * 8);
    const alpha = Math.sin(sp * Math.PI) * 0.62;
    ctx.save();
    try {
    ctx.globalAlpha = alpha;
    fillPixelEllipse(ctx, sx, sy, sr, Math.max(3, Math.round(sr * 0.72)), '#fffdf7');
    fillPixelEllipse(ctx, sx - 1, sy - 1, Math.max(2, sr - 2), Math.max(2, Math.round(sr * 0.48)), '#ffffff');
    } finally {
      ctx.restore();
    }
  }

  // 3. Twin Warm Cream-Sandstone & Honey-Cedar Alpine Villa Turrets
  for (const tx of [mx - 78, mx + 40]) {
    drawFieldstoneWall(ctx, tx, 286, 40, 214, stoneMain, '#6b5b49', 16, 10, tx, true);
    // Warm cream sandstone corner quoins
    for (let qy = 294; qy < 490; qy += 20) {
      drawBevelPanel(ctx, tx - 2, qy, 8, 10, '#efe6d5', '#5c4b3b', 1);
      drawBevelPanel(ctx, tx + 34, qy + 10, 8, 10, stoneWarm, '#5c4b3b', 1);
    }
    // Honey-cedar alpine half-timber cornice bands
    drawBevelPanel(ctx, tx - 6, 276, 52, 12, cedarTrim, '#3b2110', 2);
    rect(ctx, tx - 4, 278, 48, 2, cedarHi);
    for (let c = 0; c < 3; c++) {
      drawBevelPanel(ctx, tx - 5 + c * 18, 264, 14, 14, '#e5d9c5', '#5c4b3b', 2);
      drawSnowBlanketStrip(ctx, tx - 5 + c * 18, 259, 14, 6, tx + c * 7, skyMode);
    }

    // Warm slate-blue snow-dusted roofs with thick crisp white snow caps!
    for (let r = 0; r < 6; r++) {
      const rw = 48 - r * 7;
      const rx = Math.round(tx + 20 - rw / 2);
      const ry = 256 - r * 9;
      drawShingledRoofRow(ctx, rx, ry, rw, 10, roofA, roofB, '#1d2f42', 10, r);
      // Thick crisp white alpine snow cap along spire slope
      rect(ctx, rx, ry, Math.max(5, Math.round(rw * 0.62)), 5, '#dbeafe');
      rect(ctx, rx, ry, Math.max(4, Math.round(rw * 0.5)), 3, '#ffffff');
    }
    // Warm golden brass finial spire
    rect(ctx, tx + 19, 194, 2, 16, '#d97706');
    rect(ctx, tx + 16, 199, 8, 2, '#fbbf24');
    rect(ctx, tx + 18, 192, 4, 4, '#fef08a');

    // Bright cozy golden-amber sunlit/hearth-lit windows with warm red curtains!
    fillPixelEllipse(ctx, tx + 20, 326, 8, 8, '#5c3416');
    rect(ctx, tx + 12, 326, 16, 28, '#5c3416');
    fillPixelEllipse(ctx, tx + 20, 326, 6, 6, '#fef9c3');
    rect(ctx, tx + 14, 326, 12, 24, '#fef08a');
    rect(ctx, tx + 16, 330, 8, 18, '#fde047');
    // Warm cozy crimson curtains tucked at sides of window
    rect(ctx, tx + 14, 326, 3, 18, '#b91c1c');
    rect(ctx, tx + 23, 326, 3, 18, '#b91c1c');
    px(ctx, tx + 16, 336, '#fbbf24');
    px(ctx, tx + 23, 336, '#fbbf24');
    // Warm cedar window mullions + snow-dusted sill
    rect(ctx, tx + 19, 321, 2, 29, '#7c431c');
    rect(ctx, tx + 14, 337, 12, 2, '#7c431c');
    drawBevelPanel(ctx, tx + 10, 353, 20, 5, '#8f5426', '#3b2110', 1);
    rect(ctx, tx + 12, 352, 16, 2, '#ffffff');
    drawPixelGlow(ctx, tx + 20, 336, skyMode === 'night' ? 36 : 22, '#fde047', skyMode === 'night' ? 0.36 : 0.2, 36, 4);
  }

  // 4. Central Warm Cream-Sandstone & Cedar Alpine Lodge Facade (x: mx-40..mx+44, y: 318..500)
  drawFieldstoneWall(ctx, mx - 40, 318, 84, 182, stoneMain, '#6b5b49', 18, 12, 109, true);
  // Honey-cedar timber trim framing the upper gable facade
  drawBevelPanel(ctx, mx - 42, 310, 88, 10, cedarTrim, '#3b2110', 2);
  rect(ctx, mx - 40, 312, 84, 2, cedarHi);
  for (let c = 0; c < 4; c++) {
    drawBevelPanel(ctx, mx - 38 + c * 22, 298, 14, 14, '#e5d9c5', '#5c4b3b', 2);
    drawSnowBlanketStrip(ctx, mx - 38 + c * 22, 293, 14, 6, 400 + c, skyMode);
  }

  // 5. Bright Golden Sunlit Alpine Rose Window (Zero Cursed Orb!)
  const rcx = mx + 2;
  const rcy = 358;
  fillPixelEllipse(ctx, rcx, rcy, 21, 21, '#5c3416');
  fillPixelEllipse(ctx, rcx, rcy, 18, 18, '#b46e34');
  fillPixelEllipse(ctx, rcx, rcy, 15, 15, '#fde047');
  fillPixelEllipse(ctx, rcx, rcy, 11, 11, '#fef08a');
  fillPixelEllipse(ctx, rcx, rcy, 6, 6, '#fffbeb');
  // Warm amber-cedar cross tracery
  rect(ctx, rcx - 1, rcy - 16, 2, 32, '#7c431c');
  rect(ctx, rcx - 16, rcy - 1, 32, 2, '#7c431c');
  drawPixelGlow(ctx, rcx, rcy, skyMode === 'night' ? 46 : 28, '#fde047', skyMode === 'night' ? 0.36 : 0.2, 46, 4);

  // 6. Festive Warm String Fairy-Lights draped across the eaves & archway!
  const fairyCols = ['#fef08a', '#fb923c', '#fda4af', '#fde047', '#fffbeb'];
  for (let i = 0; i <= 14; i++) {
    const frac = i / 14;
    const fx = Math.round(mx - 74 + frac * 152);
    const sag = Math.round(Math.sin(frac * Math.PI) * 14);
    const fy = 321 + sag;
    if (i < 14) {
      const nFrac = (i + 1) / 14;
      const nfx = Math.round(mx - 74 + nFrac * 152);
      const nfy = 321 + Math.round(Math.sin(nFrac * Math.PI) * 14);
      drawPixelLine(ctx, fx, fy, nfx, nfy, '#422006', 1);
    }
    const tw = 0.72 + 0.28 * Math.sin(t * 4.5 + i * 1.3);
    const col = fairyCols[i % fairyCols.length]!;
    rect(ctx, fx - 2, fy + 1, 4, 4, col);
    px(ctx, fx - 1, fy + 2, '#ffffff');
    if (tw > 0.8) {
      drawPixelGlow(ctx, fx, fy + 2, 10, col, 0.26, 10, 2);
    }
  }

  // 7. Raised/Open Welcoming Warm Oak Double Doors with Golden Porch Light Spill!
  fillPixelEllipse(ctx, mx + 2, 444, 34, 34, '#8f5426');
  rect(ctx, mx - 32, 444, 68, 56, '#8f5426');
  fillPixelEllipse(ctx, mx + 2, 444, 30, 30, '#e8dcc8');
  rect(ctx, mx - 28, 444, 60, 56, '#e8dcc8');
  // Radiant cozy hearth-lit foyer interior!
  fillPixelEllipse(ctx, mx + 2, 444, 25, 25, '#fb923c');
  rect(ctx, mx - 23, 444, 50, 56, '#f59e0b');
  fillPixelEllipse(ctx, mx + 2, 446, 19, 19, '#fde047');
  rect(ctx, mx - 17, 446, 38, 54, '#fef08a');
  rect(ctx, mx - 10, 452, 24, 48, '#fffbeb');

  // Open warm oak double doors swung invitingly to the left & right!
  drawBevelPanel(ctx, mx - 27, 442, 13, 56, '#854d0e', '#3b2110', 2);
  rect(ctx, mx - 24, 448, 7, 18, '#a16207');
  rect(ctx, mx - 24, 470, 7, 22, '#a16207');
  rect(ctx, mx - 17, 470, 2, 4, '#fde047'); // brass door handle
  drawBevelPanel(ctx, mx + 18, 442, 13, 56, '#854d0e', '#3b2110', 2);
  rect(ctx, mx + 21, 448, 7, 18, '#a16207');
  rect(ctx, mx + 21, 470, 7, 22, '#a16207');
  rect(ctx, mx + 19, 470, 2, 4, '#fde047'); // brass door handle

  // Festive Evergreen Pine Wreath with Holly Berries & Gold Bow centered above the open archway!
  const wrX = mx + 2;
  const wrY = 408;
  fillPixelEllipse(ctx, wrX, wrY, 12, 12, '#14532d');
  fillPixelEllipse(ctx, wrX, wrY, 10, 10, '#16a34a');
  fillPixelEllipse(ctx, wrX - 1, wrY - 1, 8, 8, '#22c55e');
  fillPixelEllipse(ctx, wrX, wrY, 5, 5, '#e8dcc8');
  // Red holly berries & festive crimson bow
  px(ctx, wrX - 7, wrY - 3, '#ef4444');
  px(ctx, wrX + 7, wrY - 3, '#ef4444');
  px(ctx, wrX - 5, wrY + 6, '#ef4444');
  px(ctx, wrX + 5, wrY + 6, '#ef4444');
  rect(ctx, wrX - 5, wrY - 11, 10, 4, '#dc2626');
  rect(ctx, wrX - 2, wrY - 10, 4, 3, '#fde047');

  // Golden Porch Light Spill cascading down Carved Sandstone Cheek Walls & 3-Tier Snow-Dusted Manor Steps!
  drawPixelGlow(ctx, mx + 2, 476, 52, '#fde047', 0.34 + 0.04 * Math.sin(t * 3.4), 38, 4);
  ctx.save();
  try {
  ctx.globalAlpha = 0.26;
  rect(ctx, mx - 56, 516, 116, 5, '#1b3452');
  } finally {
    ctx.restore();
  }
  const warmSteps: readonly { x: number; y: number; w: number; h: number; base: string; hi: string; spillW: number }[] = [
    { x: mx - 36, y: 492, w: 76, h: 9, base: '#ccbba2', hi: '#f2e8d8', spillW: 36 },
    { x: mx - 42, y: 500, w: 88, h: 9, base: '#d9cab4', hi: '#faf3e6', spillW: 48 },
    { x: mx - 48, y: 508, w: 100, h: 10, base: '#e5d9c5', hi: '#ffffff', spillW: 60 },
  ];
  for (const st of warmSteps) {
    drawBevelPanel(ctx, st.x, st.y, st.w, st.h, st.base, '#5c4b3b', 2);
    rect(ctx, st.x + 2, st.y + 2, st.w - 4, 2, st.hi);
    // Crisp cast riser shadow beneath each step nosing
    rect(ctx, st.x + 2, st.y + 5, st.w - 4, 2, '#7d6b58');
    // Subtle sandstone masonry seams
    rect(ctx, st.x + Math.floor(st.w * 0.3), st.y + 2, 1, st.h - 4, '#9c8a75');
    rect(ctx, st.x + Math.floor(st.w * 0.7), st.y + 2, 1, st.h - 4, '#9c8a75');
    // Warm golden porch light spill across center of each tread
    ctx.save();
    try {
    ctx.globalAlpha = 0.38;
    rect(ctx, Math.round(mx + 2 - st.spillW / 2), st.y + 2, st.spillW, st.h - 4, '#fef08a');
    } finally {
      ctx.restore();
    }
    // Crisp snow dusting banked along outer tread corners
    rect(ctx, st.x + 2, st.y + 2, 15, 3, '#dbeafe');
    rect(ctx, st.x + 3, st.y + 2, 11, 2, '#ffffff');
    rect(ctx, st.x + st.w - 17, st.y + 2, 15, 3, '#dbeafe');
    rect(ctx, st.x + st.w - 14, st.y + 2, 11, 2, '#ffffff');
  }
  // Flanking carved sandstone cheek walls with snow-capped molding
  for (const cx0 of [mx - 54, mx + 44]) {
    drawFieldstoneWall(ctx, cx0, 488, 14, 29, stoneWarm, '#5c4b3b', 10, 9, cx0 + 23, true);
    drawBevelPanel(ctx, cx0 - 2, 485, 18, 6, '#e5d9c5', '#5c4b3b', 1);
    drawSnowBlanketStrip(ctx, cx0 - 2, 480, 18, 5, cx0 + 31, skyMode);
    drawBevelPanel(ctx, cx0 - 1, 506, 16, 11, '#d6c6ae', '#5c4b3b', 1);
    rect(ctx, cx0 + 1, 505, 12, 3, '#ffffff');
  }

  // 8. Twin Warm Golden Alpine Porch Lantern Pillars (replacing dark iron braziers!)
  for (let side = 0; side < 2; side++) {
    const fx = side === 0 ? mx - 52 : mx + 56;
    const fy = 456;
    const shimmer = 0.9 + 0.1 * Math.sin(t * 4.6 + side * 1.7);
    drawBevelPanel(ctx, fx - 5, fy + 24, 10, 30, '#7c431c', '#3b2110', 2);
    drawBevelPanel(ctx, fx - 8, fy + 48, 16, 8, '#c2b097', '#5c4b3b', 2);
    // Warm golden glass porch lantern housing + snow puff cap
    drawBevelPanel(ctx, fx - 8, fy + 8, 16, 16, '#fde047', '#5c3416', 2);
    rect(ctx, fx - 4, fy + 12, 8, 8, '#fffbeb');
    drawBevelPanel(ctx, fx - 10, fy + 4, 20, 5, '#3b5978', '#1d2f42', 1);
    fillPixelEllipse(ctx, fx, fy + 3, 8, 3, '#ffffff');
    drawPixelGlow(
      ctx,
      fx,
      fy + 14,
      (skyMode === 'night' ? 46 : 30) * shimmer,
      '#fde047',
      (skyMode === 'night' ? 0.42 : 0.24) * shimmer,
      46,
      4
    );
  }

  if (hovered) {
    drawPixelGlow(ctx, mx + 2, 380, 114, '#fde047', 0.24, 128, 3);
  }
}

/** Ornate Wrought-Iron & Timber Alpine Street Lanterns with Warm Cobblestone Light Pools */
function drawHiResAlpineStreetLamp(
  ctx: CanvasRenderingContext2D,
  lx: number,
  ly: number,
  t: number,
  skyMode: SkyMode,
  idx: number
): void {
  const shimmer = 0.88 + 0.12 * Math.sin(t * 4.6 + idx * 1.9);

  // Cast warm golden lantern light pool onto the cobblestone promenade & snow!
  drawPixelGlow(
    ctx,
    lx,
    ly + 4,
    skyMode === 'night' ? 48 : 28,
    '#fef08a',
    (skyMode === 'night' ? 0.22 : 0.1) * shimmer,
    14,
    3
  );

  // Contact shadow & wrought-iron plinth base
  fillPixelEllipse(ctx, lx, ly + 2, 9, 3, 'rgba(15, 29, 54, 0.3)');
  drawBevelPanel(ctx, lx - 6, ly - 8, 12, 10, '#334155', '#0f172a', 2);
  // Tall wrought-iron lamppost shaft + curved bracket
  rect(ctx, lx - 3, ly - 48, 6, 42, '#0f172a');
  rect(ctx, lx - 2, ly - 48, 3, 42, '#475569');
  rect(ctx, lx - 2, ly - 48, 1, 42, '#94a3b8');
  rect(ctx, lx - 7, ly - 42, 14, 3, '#1e293b');
  // Glowing glass lantern housing
  drawBevelPanel(ctx, lx - 7, ly - 60, 14, 15, shimmer > 0.94 ? '#fef9c3' : '#fde047', '#23140e', 2);
  rect(ctx, lx - 3, ly - 56, 6, 7, '#ffffff');
  // Peaked iron lamp cap + cute little snow puff on top!
  drawBevelPanel(ctx, lx - 9, ly - 64, 18, 5, '#1e293b', '#090d16', 1);
  fillPixelEllipse(ctx, lx, ly - 66, 8, 3, '#dbeafe');
  fillPixelEllipse(ctx, lx - 1, ly - 67, 6, 2, '#ffffff');

  // Radiant layered pixel halo
  drawPixelGlow(
    ctx,
    lx,
    ly - 52,
    (skyMode === 'night' ? 46 : 28) * shimmer,
    '#fde047',
    (skyMode === 'night' ? 0.38 : 0.2) * shimmer,
    46,
    4
  );
}

// ============================================================================
// 8. Exported Exclusive Outdoor NPCs (True 72×96 Offscreen-Cached Koi-Density!)
// ============================================================================

/** NPC #2: 北极熊守望「冰岩」 — 72×96 Cached Sprite guarding Alpine Bell Tower */
export function drawNPC_PolarRanger(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rawT: number,
  skyMode: SkyMode
): void {
  const t = Number.isFinite(rawT) ? Math.max(0, rawT) : 0;
  const frame: 0 | 1 = Math.floor(t * 1.6) % 2 === 0 ? 0 : 1;
  const blink = ((t * 1000 + 800) % 4100) > 3940;
  const drawX = Math.round(x);
  const drawY = Math.round(y);

  // Crisp pixel ground shadow
  ctx.fillStyle = 'rgba(15, 29, 54, 0.28)';
  ctx.fillRect(drawX - 11, drawY - 2, 22, 4);
  ctx.fillRect(drawX - 9, drawY - 3, 18, 6);

  if (!drawNb3Sprite(ctx, 'outer_polar_ranger', drawX, drawY, { facing: 'left', moving: false, timeMs: t * 1000, scale: 1.0, drawShadow: false })) {
    const sprite = getPolarRangerSprite(frame, blink);
    if (sprite) {
      // Blit native 72×96 crisp hi-res sprite into exact 36×48 world footprint
      ctx.save();
      try {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        sprite,
        Math.round(drawX - NPC_WORLD_W / 2),
        Math.round(drawY - NPC_WORLD_H + 4),
        NPC_WORLD_W,
        NPC_WORLD_H
      );
      } finally {
        ctx.restore();
      }
    }
  } else {
    releaseAuroraNpcCachePrefix('polar_ranger_');
  }

  // Dynamic live warm glow halo emanating from his held brass lantern!
  beginHiRes(ctx);
  try {
  const lanternX = Math.round(x * 2 + 23);
  const lanternY = Math.round(y * 2 - 22 + (frame === 1 ? -1 : 0));
  const pulse = 0.9 + 0.1 * Math.sin(t * 4.5);
  drawPixelGlow(
    ctx,
    lanternX,
    lanternY,
    (skyMode === 'night' ? 44 : 28) * pulse,
    '#fde047',
    (skyMode === 'night' ? 0.42 : 0.22) * pulse,
    44,
    4
  );
  } finally {
    endHiRes(ctx);
  }
}

/** NPC #3: 企鹅滑冰教练「圆滚滚」 — 72×96 Cached Sprite gliding on Starlight Frozen Lake */
export function drawNPC_PenguinCoach(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  rawT: number
): void {
  const t = Number.isFinite(rawT) ? Math.max(0, rawT) : 0;
  // Smooth cheerful figure-eight skating glide across the Starlight Frozen Lake!
  const gx = baseX + Math.sin(t * 0.95) * 18;
  const gy = baseY + Math.sin(t * 1.9) * 3.8;
  const vx = Math.cos(t * 0.95);
  const facingLeft = vx < 0;
  const frame: 0 | 1 = Math.floor(t * 3.8) % 2 === 0 ? 0 : 1;
  const blink = ((t * 1000 + 1900) % 3600) > 3440;

  const drawX = Math.round(gx);
  const drawY = Math.round(gy);

  // Ice contact shadow & sparkling pixel ice-skate spray trail behind blades!
  beginHiRes(ctx);
  try {
  const hx = Math.round(gx * 2);
  const hy = Math.round(gy * 2);
  const trailDir = facingLeft ? 1 : -1;

  ctx.save();
  try {
  ctx.globalAlpha = 0.26;
  fillPixelEllipse(ctx, hx, hy + 2, 18, 5, '#0c223e');
  } finally {
    ctx.restore();
  }

  // Crisp sparkling pixel ice-spray crystals kicked up by skates
  for (let i = 0; i < 6; i++) {
    const p = (t * 2.8 + i * 0.17) % 1;
    const sx = Math.round(hx + trailDir * (10 + p * 26));
    const sy = Math.round(hy + 2 - Math.sin(p * Math.PI) * 9 + (i % 2) * 3);
    const col = i % 2 === 0 ? '#ffffff' : '#a7f3d0';
    rect(ctx, sx, sy, p < 0.5 ? 3 : 2, p < 0.5 ? 3 : 2, col);
  }
  rect(ctx, hx + trailDir * 14, hy + 2, 12, 2, 'rgba(255, 255, 255, 0.65)');
  rect(ctx, hx + trailDir * 28, hy + 3, 8, 2, 'rgba(167, 243, 208, 0.55)');
  } finally {
    endHiRes(ctx);
  }

  // Blit native 72×96 crisp hi-res sprite (flipping smoothly with skate glide direction!)
  if (drawNb3Sprite(ctx, 'outer_penguin_coach', gx, gy + 2, {
    facing: facingLeft ? 'left' : 'right',
    moving: true,
    timeMs: t * 1000,
    drawShadow: false,
    entityKey: 'outer_penguin_coach',
  })) {
    releaseAuroraNpcCachePrefix('penguin_coach_');
    return;
  }
  const sprite = getPenguinCoachSprite(frame, blink);
  if (!sprite) return;
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;
  if (facingLeft) {
    ctx.translate(Math.round(drawX + NPC_WORLD_W / 2), Math.round(drawY - NPC_WORLD_H + 5));
    ctx.scale(-1, 1);
    ctx.drawImage(sprite, 0, 0, NPC_WORLD_W, NPC_WORLD_H);
  } else {
    ctx.drawImage(
      sprite,
      Math.round(drawX - NPC_WORLD_W / 2),
      Math.round(drawY - NPC_WORLD_H + 5),
      NPC_WORLD_W,
      NPC_WORLD_H
    );
  }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 9. Y-Sortable 1280×720 Interactive Props (Cocoa Stool, Cedar Bench, Snowman)
// ============================================================================

/** Cozy snow-dusted wooden stool with berry wool cushion (logical x=216, y=268) */
export function drawAuroraCocoaStool(ctx: CanvasRenderingContext2D, highlighted: boolean): void {
  beginHiRes(ctx);
  try {
  const cx = 216 * 2;
  const y = 260 * 2;

  fillPixelEllipse(ctx, cx, y + 8, 16, 5, 'rgba(15, 29, 54, 0.28)');
  // Turned cedar timber legs & footrest stretcher
  drawBevelPanel(ctx, cx - 11, y - 2, 5, 12, '#6b3a19', '#23140e', 1);
  drawBevelPanel(ctx, cx + 6, y - 2, 5, 12, '#6b3a19', '#23140e', 1);
  rect(ctx, cx - 8, y + 3, 16, 3, '#4a2610');
  // Beveled cedar stool top rim + plush berry-red knit wool cushion!
  drawBevelPanel(ctx, cx - 14, y - 8, 28, 7, '#a16207', highlighted ? '#fef08a' : '#23140e', 2);
  fillRoundedPixelRect(ctx, cx - 12, y - 12, 24, 6, 2, '#be123c');
  rect(ctx, cx - 10, y - 11, 20, 2, '#fb7185');
  rect(ctx, cx - 8, y - 11, 12, 1, '#ffe4e6');
  // Knit stitch dots on wool cushion
  px(ctx, cx - 6, y - 9, '#fda4af');
  px(ctx, cx, y - 9, '#fda4af');
  px(ctx, cx + 6, y - 9, '#fda4af');
  } finally {
    endHiRes(ctx);
  }
}

/** Beveled cedar alpine lakeside bench with wrought-iron legs & snow tufts (logical x=318, y=310) */
export function drawAuroraLakesideBench(ctx: CanvasRenderingContext2D, highlighted: boolean): void {
  beginHiRes(ctx);
  try {
  const cx = 318 * 2;
  const y = 310 * 2;
  const out = highlighted ? '#fde047' : '#23140e';

  // Soft snow contact shadow
  fillPixelEllipse(ctx, cx, y + 9, 44, 7, 'rgba(15, 29, 54, 0.28)');

  // Ornate wrought-iron scrolled legs & armrests
  for (const lx of [cx - 38, cx + 32]) {
    drawBevelPanel(ctx, lx, y - 18, 6, 28, '#1e293b', '#090d16', 1);
    rect(ctx, lx + 1, y - 16, 2, 24, '#475569');
    // Curved armrest scroll
    drawBevelPanel(ctx, lx - 2, y - 16, 10, 4, '#334155', '#090d16', 1);
  }

  // Two beveled honey-cedar backrest slats with visible woodgrain & brass bolts!
  drawBevelPanel(ctx, cx - 42, y - 28, 84, 9, '#8f4f22', out, 2);
  rect(ctx, cx - 38, y - 24, 24, 1, '#613314');
  rect(ctx, cx + 8, y - 24, 26, 1, '#613314');
  drawBevelPanel(ctx, cx - 42, y - 18, 84, 8, '#7c431c', out, 2);
  // Brass rivets securing backrest to iron uprights
  rect(ctx, cx - 36, y - 25, 2, 2, '#facc15');
  rect(ctx, cx + 34, y - 25, 2, 2, '#facc15');

  // Thick beveled cedar bench seat plank
  drawBevelPanel(ctx, cx - 44, y - 8, 88, 10, '#ad642b', out, 2);
  rect(ctx, cx - 40, y - 6, 80, 2, '#d98a45');
  rect(ctx, cx - 34, y - 3, 28, 1, '#6e3a16');
  rect(ctx, cx + 10, y - 3, 24, 1, '#6e3a16');

  // Fresh snow tufts resting delicately on top corners of backrest
  fillPixelEllipse(ctx, cx - 28, y - 29, 13, 3, '#dbeafe');
  fillPixelEllipse(ctx, cx - 29, y - 30, 10, 2, '#ffffff');
  fillPixelEllipse(ctx, cx + 26, y - 29, 12, 3, '#dbeafe');
  fillPixelEllipse(ctx, cx + 25, y - 30, 9, 2, '#ffffff');
  } finally {
    endHiRes(ctx);
  }
}

/** Sculpted 3-Tier Shaded Pixel Snowman with Top Hat, Holly Sprig & Fluttering Knit Scarf (logical x=254, y=314) */
export function drawAuroraSnowman(
  ctx: CanvasRenderingContext2D,
  rawT: number,
  highlighted: boolean
): void {
  const t = Number.isFinite(rawT) ? Math.max(0, rawT) : 0;
  beginHiRes(ctx);
  try {
  const cx = 254 * 2;
  const y = 314 * 2;
  const wind1 = Math.round(Math.sin(t * 4.8) * 3.2);
  const wind2 = Math.round(Math.sin(t * 4.8 - 0.9) * 4.2);
  const outlineCol = highlighted ? '#f472b6' : '#4a6b8a';

  // Soft snow shadow
  ctx.save();
  try {
  ctx.globalAlpha = 0.26;
  fillPixelEllipse(ctx, cx + 2, y + 3, 22, 6, '#274261');
  } finally {
    ctx.restore();
  }

  // Tier 1: Plump base snowball (3-tone shaded snow)
  fillPixelEllipse(ctx, cx, y - 12, 20, 15, outlineCol);
  fillPixelEllipse(ctx, cx, y - 12, 18, 13, '#c8dff5');
  fillPixelEllipse(ctx, cx - 2, y - 14, 15, 10, '#eef6ff');
  fillPixelEllipse(ctx, cx - 5, y - 16, 8, 5, '#ffffff');

  // Tier 2: Mid chest snowball + coal vest buttons
  fillPixelEllipse(ctx, cx, y - 30, 15, 12, outlineCol);
  fillPixelEllipse(ctx, cx, y - 30, 13, 10, '#d2e7fa');
  fillPixelEllipse(ctx, cx - 2, y - 32, 10, 7, '#ffffff');
  rect(ctx, cx - 2, y - 33, 3, 3, '#1e293b');
  px(ctx, cx - 2, y - 33, '#64748b');
  rect(ctx, cx - 2, y - 26, 3, 3, '#1e293b');
  px(ctx, cx - 2, y - 26, '#64748b');
  rect(ctx, cx - 2, y - 14, 3, 3, '#1e293b');

  // Forked wooden twig arms
  drawPixelLine(ctx, cx - 13, y - 31, cx - 28, y - 40, '#5c3317', 2);
  drawPixelLine(ctx, cx - 23, y - 37, cx - 27, y - 44, '#5c3317', 2);
  drawPixelLine(ctx, cx + 13, y - 31, cx + 28, y - 39, '#5c3317', 2);
  drawPixelLine(ctx, cx + 23, y - 36, cx + 27, y - 43, '#5c3317', 2);

  // Tier 3: Sculpted head snowball
  fillPixelEllipse(ctx, cx, y - 47, 13, 11, outlineCol);
  fillPixelEllipse(ctx, cx, y - 47, 11, 9, '#d8ecfc');
  fillPixelEllipse(ctx, cx - 2, y - 49, 8, 6, '#ffffff');

  // Fluttering crimson-and-gold knit scarf wrapped around neck!
  drawBevelPanel(ctx, cx - 13, y - 40, 26, 7, '#dc2626', '#7f1d1d', 1);
  rect(ctx, cx - 8, y - 39, 3, 5, '#fde047');
  rect(ctx, cx + 4, y - 39, 3, 5, '#fde047');
  // Animated multi-segment scarf tail fluttering in the breeze
  rect(ctx, cx + 10, y - 38 + Math.round(wind1 * 0.3), 10, 6, '#7f1d1d');
  rect(ctx, cx + 11, y - 37 + Math.round(wind1 * 0.3), 8, 4, '#ef4444');
  rect(ctx, cx + 18, y - 37 + Math.round(wind2 * 0.5), 10, 5, '#7f1d1d');
  rect(ctx, cx + 19, y - 36 + Math.round(wind2 * 0.5), 8, 3, '#dc2626');
  rect(ctx, cx + 26, y - 36 + Math.round(wind2 * 0.7), 4, 4, '#fde047'); // golden tassel!

  // Coal bead eyes with catchlights, rosy cheeks, pebble smile & bright sculpted carrot nose!
  rect(ctx, cx - 6, y - 51, 3, 3, '#0f172a');
  px(ctx, cx - 6, y - 51, '#ffffff');
  rect(ctx, cx + 3, y - 51, 3, 3, '#0f172a');
  px(ctx, cx + 3, y - 51, '#ffffff');
  rect(ctx, cx - 9, y - 47, 3, 2, '#fda4af');
  rect(ctx, cx + 6, y - 47, 3, 2, '#fda4af');
  // Sculpted carrot nose
  rect(ctx, cx - 1, y - 48, 10, 4, '#9a3412');
  rect(ctx, cx, y - 47, 8, 2, '#f97316');
  rect(ctx, cx, y - 47, 5, 1, '#fdba74');
  // Coal pebble smile
  px(ctx, cx - 4, y - 43, '#1e293b');
  px(ctx, cx - 1, y - 42, '#1e293b');
  px(ctx, cx + 2, y - 42, '#1e293b');
  px(ctx, cx + 5, y - 43, '#1e293b');

  // Woven charcoal top-hat with crimson ribbon, holly sprig & cute snow puff!
  drawBevelPanel(ctx, cx - 14, y - 59, 28, 5, '#1e293b', '#09090b', 1);
  drawBevelPanel(ctx, cx - 9, y - 73, 18, 15, '#273449', '#09090b', 2);
  rect(ctx, cx - 7, y - 62, 14, 3, '#dc2626');
  // Tiny green holly leaf & crimson berry sprig tucked in hatband!
  rect(ctx, cx + 4, y - 65, 5, 3, '#15803d');
  px(ctx, cx + 6, y - 66, '#4ade80');
  rect(ctx, cx + 4, y - 62, 3, 3, '#ef4444');
  px(ctx, cx + 4, y - 62, '#fecaca');
  // Snow puff on top-hat crown
  fillPixelEllipse(ctx, cx - 2, y - 74, 7, 3, '#dbeafe');
  fillPixelEllipse(ctx, cx - 3, y - 75, 5, 2, '#ffffff');
  } finally {
    endHiRes(ctx);
  }
}

/**
 * Ornate Brass-and-Oak Celestial Cable-Car Gate Archway (`cloud_observatory` physical entry).
 * Drawn in native 1280×720 hi-res integer pixels (strictly ZERO shadowBlur, ZERO strokeRect).
 */
export function drawAuroraCloudCableStation(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rawFxSec: number,
  skyMode: SkyMode,
  hovered: boolean,
  cleared: boolean
): void {
  const fxSec = Number.isFinite(rawFxSec) ? Math.max(0, rawFxSec) : 0;
  beginHiRes(ctx);
  try {
    const cx = Math.round(x * 2);
    const by = Math.round(y * 2);
    const isDay = skyMode === 'day';
    const glowScale = isDay ? 0.45 : skyMode === 'sunset' ? 0.85 : 1.0;
    const outline = hovered ? (cleared ? '#fef08a' : '#67e8f9') : '#1c1917';
    const starCol = cleared ? '#fde047' : '#38bdf8';
    const starCore = cleared ? '#fffbeb' : '#e0f2fe';

    // 1. Ascending cyan/gold starlight sky-cable lines climbing into the upper-right clouds
    const cableEndX = cx + 196;
    const cableEndY = by - 360;
    drawPixelLine(ctx, cx - 10, by - 92, cableEndX - 16, cableEndY, '#1e293b', 3);
    drawPixelLine(ctx, cx - 10, by - 93, cableEndX - 16, cableEndY - 1, '#94a3b8', 1);
    drawPixelLine(ctx, cx + 10, by - 92, cableEndX + 4, cableEndY, '#334155', 2);
    drawPixelLine(ctx, cx + 10, by - 93, cableEndX + 4, cableEndY - 1, '#d97706', 1);

    // Animated starlight energy pulses gliding upward along the sky-cable
    for (let i = 0; i < 4; i++) {
      const p = ((fxSec * (cleared ? 0.28 : 0.16) + i * 0.25) % 1 + 1) % 1;
      const sx = Math.round(cx + 10 + (cableEndX + 4 - (cx + 10)) * p);
      const sy = Math.round(by - 92 + (cableEndY - (by - 92)) * p);
      rect(ctx, sx - 2, sy - 2, 4, 4, starCol);
      rect(ctx, sx - 1, sy - 1, 2, 2, starCore);
    }

    // 2. Ground snow contact shadow & beveled frost-stone plinth
    ctx.save();
    try {
    ctx.globalAlpha = 0.3;
    fillPixelEllipse(ctx, cx, by + 3, 46, 8, '#0c223e');
    } finally {
      ctx.restore();
    }

    drawBevelPanel(ctx, cx - 42, by - 11, 84, 13, '#475569', outline, 2);
    rect(ctx, cx - 38, by - 8, 76, 3, '#64748b');
    // Mortar brick seams & front stone landing step
    rect(ctx, cx - 18, by - 9, 2, 9, '#334155');
    rect(ctx, cx + 16, by - 9, 2, 9, '#334155');
    drawBevelPanel(ctx, cx - 22, by - 5, 44, 7, '#64748b', '#1e293b', 1);
    rect(ctx, cx - 20, by - 4, 40, 2, '#94a3b8');

    // 3. Recessed twilight archway interior & ascending starlight mist
    rect(ctx, cx - 24, by - 72, 48, 63, '#0b1528');
    rect(ctx, cx - 20, by - 68, 40, 58, cleared ? '#172554' : '#0c1c36');
    // Subtle arched inner celestial starfield & brass platform rail inside gate
    const mistAlpha = (0.28 + Math.sin(fxSec * 2.4) * 0.08) * glowScale;
    ctx.save();
    try {
    ctx.globalCompositeOperation = 'lighter';
    drawAuroraSteppedHalo(
      ctx,
      cx,
      by - 38,
      20,
      28,
      cleared ? '#f59e0b' : '#0284c7',
      starCol,
      starCore,
      mistAlpha + (hovered ? 0.22 : 0)
    );
    } finally {
      ctx.restore();
    }
    // Twinkling starlight motes floating inside the cable portal
    for (let m = 0; m < 5; m++) {
      const mp = ((fxSec * 0.42 + m * 0.21) % 1 + 1) % 1;
      const mx = Math.round(cx - 14 + ((m * 13) % 28));
      const my = Math.round(by - 14 - mp * 48);
      rect(ctx, mx, my, 2, 2, m % 2 === 0 ? starCore : starCol);
    }
    // Inner brass turnstile bar
    rect(ctx, cx - 20, by - 22, 12, 3, '#b45309');
    rect(ctx, cx - 20, by - 22, 12, 1, '#fde047');
    rect(ctx, cx + 8, by - 22, 12, 3, '#b45309');
    rect(ctx, cx + 8, by - 22, 12, 1, '#fde047');

    // 4. Twin ornate oak-and-brass archway pillars
    for (const px0 of [cx - 36, cx + 22]) {
      drawBevelPanel(ctx, px0, by - 76, 14, 67, '#6b3a19', outline, 2);
      // Oak grain streaks
      rect(ctx, px0 + 4, by - 70, 2, 54, '#4a2610');
      rect(ctx, px0 + 9, by - 66, 1, 48, '#8f4f22');
      // Hammered brass base collar, mid band & capital trim
      drawBevelPanel(ctx, px0 - 2, by - 18, 18, 8, '#b45309', '#291508', 1);
      rect(ctx, px0, by - 17, 14, 2, '#fde047');
      drawBevelPanel(ctx, px0 - 1, by - 46, 16, 6, '#b45309', '#291508', 1);
      rect(ctx, px0 + 1, by - 45, 12, 2, '#facc15');
      drawBevelPanel(ctx, px0 - 2, by - 76, 18, 7, '#d97706', '#291508', 1);
      rect(ctx, px0, by - 75, 14, 2, '#fef08a');
    }

    // 5. Overhead brass pulley sheaves & snow-dusted celestial gable pediment
    for (const sx of [cx - 10, cx + 10]) {
      fillPixelEllipse(ctx, sx, by - 92, 6, 6, '#451a03');
      fillPixelEllipse(ctx, sx, by - 92, 4, 4, '#d97706');
      rect(ctx, sx - 1, by - 93, 2, 2, '#fef08a');
    }

    // Pediment cedar cornice & stepped triangular gable roof
    drawBevelPanel(ctx, cx - 42, by - 82, 84, 11, '#7c431c', outline, 2);
    rect(ctx, cx - 38, by - 79, 76, 2, '#f59e0b');
    rect(ctx, cx - 36, by - 75, 72, 2, '#fef08a');

    // Stepped dark-slate & cedar gable roof rising behind the brass crest
    for (let step = 0; step < 6; step++) {
      const rw = 82 - step * 11;
      const ry = by - 85 - step * 3;
      rect(ctx, cx - Math.round(rw / 2), ry, rw, 4, '#1e293b');
      rect(ctx, cx - Math.round(rw / 2) + 2, ry + 1, Math.max(2, rw - 4), 2, '#334155');
    }

    // Fluffy 3-tone snow cap blanketing the gable eaves + hanging frost icicles
    fillPixelEllipse(ctx, cx - 24, by - 86, 18, 4, '#c8dff5');
    fillPixelEllipse(ctx, cx - 25, by - 87, 15, 3, '#ffffff');
    fillPixelEllipse(ctx, cx + 24, by - 86, 18, 4, '#c8dff5');
    fillPixelEllipse(ctx, cx + 23, by - 87, 15, 3, '#ffffff');
    fillPixelEllipse(ctx, cx, by - 99, 14, 4, '#dbeafe');
    fillPixelEllipse(ctx, cx, by - 100, 10, 2, '#ffffff');
    // Tiny crystal icicles on the left & right roof eaves
    for (const ix of [cx - 38, cx - 30, cx + 28, cx + 36]) {
      rect(ctx, ix, by - 71, 2, 5, '#bae6fd');
      px(ctx, ix, by - 66, '#ffffff');
    }

    // 6. Spinning brass clockwork crest centered on the pediment
    const gearCx = cx;
    const gearCy = by - 84;
    const gearAngle = fxSec * (cleared ? 1.8 : 0.45);
    fillPixelEllipse(ctx, gearCx, gearCy, 11, 11, '#291508');
    // 8 rotating brass gear teeth snapped to integer pixels
    for (let tIdx = 0; tIdx < 8; tIdx++) {
      const a = gearAngle + (tIdx * Math.PI) / 4;
      const tx = Math.round(gearCx + Math.cos(a) * 10);
      const ty = Math.round(gearCy + Math.sin(a) * 10);
      rect(ctx, tx - 2, ty - 2, 4, 4, '#f59e0b');
      px(ctx, tx - 1, ty - 1, '#fef08a');
    }
    fillPixelEllipse(ctx, gearCx, gearCy, 8, 8, '#d97706');
    fillPixelEllipse(ctx, gearCx, gearCy, 6, 6, '#1e293b');
    // Clockwork hands & luminous celestial crystal core
    const handX = Math.round(gearCx + Math.cos(gearAngle * 1.5) * 4);
    const handY = Math.round(gearCy + Math.sin(gearAngle * 1.5) * 4);
    drawPixelLine(ctx, gearCx, gearCy, handX, handY, '#fef08a', 2);
    rect(ctx, gearCx - 2, gearCy - 2, 4, 4, starCol);
    rect(ctx, gearCx - 1, gearCy - 1, 2, 2, starCore);

    // 7. Warm glowing wrought-iron hanging lantern on the west pillar bracket
    const lanX = cx - 44;
    const lanY = by - 56;
    const lanSway = Math.round(Math.sin(fxSec * 2.2) * 1.2);
    rect(ctx, cx - 46, by - 64, 12, 3, '#1e293b');
    rect(ctx, lanX - 1, by - 62, 2, 5, '#475569');
    // Lantern brass hood & amber glass core
    rect(ctx, lanX - 4 + lanSway, lanY - 1, 8, 3, '#291508');
    rect(ctx, lanX - 3 + lanSway, lanY, 6, 2, '#d97706');
    rect(ctx, lanX - 4 + lanSway, lanY + 2, 8, 9, '#291508');
    rect(ctx, lanX - 3 + lanSway, lanY + 3, 6, 7, '#f59e0b');
    rect(ctx, lanX - 2 + lanSway, lanY + 4, 4, 5, '#fef08a');
    rect(ctx, lanX - 1 + lanSway, lanY + 5, 2, 3, '#ffffff');
    rect(ctx, lanX - 3 + lanSway, lanY + 11, 6, 2, '#451a03');

    // Stepped-pixel warm lantern glow + hover starlight halo (strictly zero shadowBlur)
    ctx.save();
    try {
    ctx.globalCompositeOperation = 'lighter';
    drawAuroraSteppedHalo(
      ctx,
      lanX + lanSway,
      lanY + 6,
      18,
      16,
      '#f97316',
      '#fbbf24',
      '#fef9c3',
      (0.55 + Math.sin(fxSec * 4.5) * 0.08) * glowScale
    );
    if (hovered) {
      drawAuroraSteppedHalo(
        ctx,
        cx,
        by - 52,
        48,
        56,
        cleared ? '#f59e0b' : '#0284c7',
        starCol,
        starCore,
        0.44
      );
    }
    } finally {
      ctx.restore();
    }

    // Snowdrifts tucked neatly around the left & right plinth bases
    fillPixelEllipse(ctx, cx - 36, by + 1, 12, 4, '#dbeafe');
    fillPixelEllipse(ctx, cx - 37, by, 9, 2, '#ffffff');
    fillPixelEllipse(ctx, cx + 36, by + 1, 11, 4, '#dbeafe');
    fillPixelEllipse(ctx, cx + 35, by, 8, 2, '#ffffff');
  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// 10. Layered Stepped-Pixel Aurora Curtains, Multi-Depth Snowfall & Hearth Glows
//     (Strictly ZERO shadowBlur, pure integer-pixel snapping, ZERO per-frame allocations)
// ============================================================================

interface AuroraColumnSeed {
  readonly x: number;
  readonly jitter: number;
  readonly hMod: number;
}

const AURORA_CURTAIN_COLS: readonly AuroraColumnSeed[] = Array.from({ length: 160 }, (_, i) => ({
  x: i * 4,
  jitter: hash2d(i, 419) * Math.PI * 2,
  hMod: 0.78 + hash2d(i, 421) * 0.44,
}));

interface AuroraSnowSeed {
  readonly x0: number;
  readonly y0: number;
  readonly speedY: number;
  readonly driftX: number;
  readonly swayAmp: number;
  readonly swayFreq: number;
  readonly phase: number;
  readonly isBright: boolean;
  readonly isCrystal: boolean;
}

const AURORA_FAR_SNOW_SEEDS: readonly AuroraSnowSeed[] = Array.from({ length: 48 }, (_, i) => ({
  x0: hash2d(i, 501) * AURORA_W,
  y0: hash2d(i, 521) * 280,
  speedY: 11 + hash2d(i, 509) * 10,
  driftX: 5 + hash2d(i, 523) * 4,
  swayAmp: 6 + hash2d(i, 541) * 6,
  swayFreq: 0.9 + hash2d(i, 547) * 0.5,
  phase: i * 1.37,
  isBright: i % 3 === 0,
  isCrystal: false,
}));

const AURORA_MID_SNOW_SEEDS: readonly AuroraSnowSeed[] = Array.from({ length: 24 }, (_, i) => ({
  x0: hash2d(i, 563) * AURORA_W,
  y0: hash2d(i, 569) * AURORA_H,
  speedY: 17 + hash2d(i, 571) * 12,
  driftX: 8 + hash2d(i, 577) * 5,
  swayAmp: 8 + hash2d(i, 587) * 7,
  swayFreq: 1.2 + hash2d(i, 593) * 0.6,
  phase: i * 1.53 + 0.6,
  isBright: i % 2 === 0,
  isCrystal: false,
}));

const AURORA_NEAR_SNOW_SEEDS: readonly AuroraSnowSeed[] = Array.from({ length: 26 }, (_, i) => ({
  x0: hash2d(i, 601) * AURORA_W,
  y0: hash2d(i, 613) * AURORA_H,
  speedY: 22 + hash2d(i, 607) * 16,
  driftX: 11 + hash2d(i, 617) * 7,
  swayAmp: 10 + hash2d(i, 619) * 9,
  swayFreq: 1.45 + hash2d(i, 631) * 0.7,
  phase: i * 1.71,
  isBright: i % 2 === 0,
  isCrystal: i % 5 === 0,
}));

interface AuroraMoteSeed {
  readonly x0: number;
  readonly y0: number;
  readonly phase: number;
  readonly colIdx: number;
  readonly isCross: boolean;
}

const AURORA_MOTE_COLORS: readonly string[] = ['#a7f3d0', '#bae6fd', '#fef08a'];
const AURORA_MOTE_ALPHAS: readonly number[] = [0.82, 0.85, 0.75];

const AURORA_MOTE_SEEDS: readonly AuroraMoteSeed[] = Array.from({ length: 28 }, (_, m) => ({
  x0: hash2d(m, 701) * AURORA_W,
  y0: hash2d(m, 709) * 190,
  phase: m * 2.1,
  colIdx: m % 3,
  isCross: m % 5 === 0,
}));

interface AuroraHearthPoolDef {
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

const AURORA_HEARTH_POOLS_PURIFIED: readonly AuroraHearthPoolDef[] = [
  // Aurora Station glowing cabin windows + warm snow pool beneath eaves
  { x: 72, y: 224, rx: 18, ry: 14, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.82, phase: 0.4 },
  { x: 104, y: 224, rx: 18, ry: 14, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.82, phase: 1.1 },
  { x: 88, y: 258, rx: 38, ry: 12, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.72, phase: 0.8 },
  // Cocoa Chalet warm hearth windows + rich amber snow-patio spill beneath eaves
  { x: 158, y: 222, rx: 20, ry: 16, outerCol: '#f97316', midCol: '#fbbf24', coreCol: '#fef9c3', weight: 0.94, phase: 1.9 },
  { x: 204, y: 222, rx: 20, ry: 16, outerCol: '#f97316', midCol: '#fbbf24', coreCol: '#fef9c3', weight: 0.94, phase: 2.6 },
  { x: 181, y: 261, rx: 48, ry: 15, outerCol: '#f59e0b', midCol: '#fde047', coreCol: '#fef9c3', weight: 0.84, phase: 2.2 },
  // Promenade streetlamp warm snow pool
  { x: 195, y: 290, rx: 28, ry: 10, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.76, phase: 3.3 },
  // Pine Belltower golden belfry lantern + snow base glow
  { x: 454, y: 152, rx: 24, ry: 18, outerCol: '#f59e0b', midCol: '#fde047', coreCol: '#fffbeb', weight: 0.9, phase: 4.1 },
  { x: 454, y: 259, rx: 32, ry: 11, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.68, phase: 4.7 },
  // Snowstorm Manor warm purified hearth windows + snow steps glow
  { x: 546, y: 214, rx: 18, ry: 16, outerCol: '#f97316', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.88, phase: 5.3 },
  { x: 571, y: 222, rx: 24, ry: 18, outerCol: '#f59e0b', midCol: '#fde047', coreCol: '#fffbeb', weight: 0.92, phase: 5.9 },
  { x: 596, y: 214, rx: 18, ry: 16, outerCol: '#f97316', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.88, phase: 6.4 },
  { x: 571, y: 261, rx: 48, ry: 14, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.78, phase: 6.0 },
];

const AURORA_HEARTH_POOLS_CURSED: readonly AuroraHearthPoolDef[] = [
  ...AURORA_HEARTH_POOLS_PURIFIED.slice(0, 9),
  // Cursed Snowstorm Manor windows: eerie frost-violet & faint amber lantern glow
  { x: 546, y: 214, rx: 18, ry: 16, outerCol: '#7c3aed', midCol: '#a855f7', coreCol: '#e9d5ff', weight: 0.84, phase: 5.3 },
  { x: 571, y: 222, rx: 24, ry: 18, outerCol: '#9333ea', midCol: '#c084fc', coreCol: '#f3e8ff', weight: 0.86, phase: 5.9 },
  { x: 596, y: 214, rx: 18, ry: 16, outerCol: '#7c3aed', midCol: '#a855f7', coreCol: '#e9d5ff', weight: 0.84, phase: 6.4 },
  { x: 571, y: 261, rx: 46, ry: 13, outerCol: '#6d28d9', midCol: '#a855f7', coreCol: '#ddd6fe', weight: 0.64, phase: 6.0 },
];

const AURORA_HD_BG_PINES: readonly (readonly [number, number, number, { phase: number; swayAmp: number; flipX: boolean }])[] = [
  [20, 212, 75, { phase: 0.3, swayAmp: 0.028, flipX: false }],
  [128, 211, 70, { phase: 1.4, swayAmp: 0.028, flipX: true }],
  [248, 211, 70, { phase: 2.3, swayAmp: 0.028, flipX: false }],
  [403, 212, 75, { phase: 3.1, swayAmp: 0.028, flipX: true }],
  [500, 214, 78, { phase: 4.2, swayAmp: 0.028, flipX: false }],
];

const AURORA_HD_FG_PINE_LEFT = { phase: 0.9, swayAmp: 0.03 } as const;
const AURORA_HD_FG_PINE_RIGHT = { phase: 2.6, swayAmp: 0.03, flipX: true } as const;

const AURORA_HD_TRAIN_STEAM_NORMAL = [
  { x: 30, y: 193, spreadX: 4, riseH: 22, count: 3, color: '#f8fafc', speed: 0.00042 },
] as const;
const AURORA_HD_TRAIN_STEAM_EXPRESS = [
  { x: 30, y: 193, spreadX: 4, riseH: 22, count: 3, color: '#e879f9', speed: 0.00042 },
] as const;
const AURORA_HD_TRAIN_STEAM_CURSED = [
  { x: 30, y: 193, spreadX: 4, riseH: 22, count: 3, color: '#c084fc', speed: 0.00042 },
] as const;

const AURORA_HD_CHIMNEY_STEAM = [
  { x: 212, y: 148, spreadX: 8, riseH: 40, count: 5, color: '#e2e8f0' },
] as const;

const AURORA_HD_LAKE_SPARKLE_BOX = { x: 266, y: 218, w: 120, h: 44 } as const;

const AURORA_HD_LAKE_WATER_RECT = {
  x: 272,
  y: 224,
  w: 112,
  h: 36,
  archetype: 'onsen' as const,
  swashHeight: 0,
  pxSize: 2,
  flowDir: 0 as const,
};

/** Stepped pixel aurora icy lake shimmer strictly clipped inside the crystal ice basin */
function drawAuroraIceLakeRipples(
  ctx: CanvasRenderingContext2D,
  waterTimeSec: number,
  skyMode: SkyMode
): void {
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = skyMode === 'night' ? 0.55 : 0.45;
  ctx.beginPath();
  ctx.ellipse(328, 242, 56, 18, 0, 0, Math.PI * 2);
  ctx.clip();
  drawSteppedPixelWaterSurface(ctx, AURORA_HD_LAKE_WATER_RECT, waterTimeSec);
  } finally {
    ctx.restore();
  }
}

/** Stepped-pixel 3-band elliptical hearth glow pool (zero shadowBlur, integer snapped, zero allocs) */
function drawAuroraSteppedHalo(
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

  ctx.globalAlpha = intensity * 0.14;
  ctx.fillStyle = outerCol;
  const irx1 = Math.round(rx);
  const iry1 = Math.round(ry);
  const ry1Sq = iry1 * iry1 + 0.4;
  for (let dy = -iry1; dy <= iry1; dy += 2) {
    const u = 1 - (dy * dy) / ry1Sq;
    if (u <= 0) continue;
    const span = (Math.round(irx1 * Math.sqrt(u)) >> 1) << 1;
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 2);
  }

  ctx.globalAlpha = intensity * 0.2;
  ctx.fillStyle = midCol;
  const irx2 = Math.max(2, Math.round(rx * 0.62));
  const iry2 = Math.max(2, Math.round(ry * 0.62));
  const ry2Sq = iry2 * iry2 + 0.4;
  for (let dy = -iry2; dy <= iry2; dy += 2) {
    const u = 1 - (dy * dy) / ry2Sq;
    if (u <= 0) continue;
    const span = (Math.round(irx2 * Math.sqrt(u)) >> 1) << 1;
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 2);
  }

  ctx.globalAlpha = intensity * 0.24;
  ctx.fillStyle = coreCol;
  const irx3 = Math.max(2, Math.round(rx * 0.3));
  const iry3 = Math.max(2, Math.round(ry * 0.3));
  const ry3Sq = iry3 * iry3 + 0.4;
  for (let dy = -iry3; dy <= iry3; dy += 2) {
    const u = 1 - (dy * dy) / ry3Sq;
    if (u <= 0) continue;
    const span = Math.max(2, Math.round(irx3 * Math.sqrt(u)));
    ctx.fillRect(icx - span, icy + dy, span * 2, 2);
  }
}

/**
 * Layered stepped-pixel dancing aurora ribbon curtains with vertical pixel shimmer columns
 * in emerald, cyan & violet strictly across the upper sky (y = 0..108, behind mountains/buildings).
 */
function drawSteppedAuroraCurtains(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode
): void {
  const strength = skyMode === 'night' ? 0.72 : skyMode === 'sunset' ? 0.44 : 0.14;
  ctx.save();
  try {
  ctx.globalCompositeOperation = 'lighter';

  // 3 depth-layered undulating aurora ribbon curtains (Violet back -> Cyan mid -> Emerald front)
  for (let i = 0; i < AURORA_CURTAIN_COLS.length; i++) {
    const col = AURORA_CURTAIN_COLS[i]!;
    const x = col.x;

    // Curtain 0 (Back wide violet ribbon)
    const vWave = Math.sin(x * 0.011 + t * 0.42) * 11 + Math.cos(x * 0.023 - t * 0.28) * 5;
    const vShim = 0.55 + 0.45 * Math.sin(x * 0.032 - t * 1.15 + col.jitter);
    if (vShim > 0.22) {
      const botY = ((48 + vWave) | 0) & ~1;
      const h = (((26 + 18 * col.hMod * vShim) | 0) & ~1);
      const topY = Math.max(0, botY - h);
      const drawH = botY - topY;
      if (drawH >= 6) {
        const segTop = (drawH * 0.48) | 0;
        ctx.fillStyle = '#7c3aed';
        ctx.globalAlpha = 0.09 * strength * vShim;
        ctx.fillRect(x, topY, 4, segTop);
        ctx.fillStyle = '#a855f7';
        ctx.globalAlpha = 0.14 * strength * vShim;
        ctx.fillRect(x, topY + segTop, 4, drawH - segTop);
        ctx.fillStyle = '#c084fc';
        ctx.globalAlpha = 0.18 * strength * vShim;
        ctx.fillRect(x, botY - 4, 4, 4);
      }
    }

    // Curtain 1 (Mid swaying cyan ribbon)
    const cWave = Math.sin(x * 0.015 - t * 0.55 + 1.2) * 13 + Math.sin(x * 0.031 + t * 0.36) * 5;
    const cShim = 0.5 + 0.5 * Math.sin(x * 0.041 + t * 1.45 + col.jitter);
    if (cShim > 0.24) {
      const botY = ((64 + cWave) | 0) & ~1;
      const h = (((24 + 20 * col.hMod * cShim) | 0) & ~1);
      const topY = Math.max(2, botY - h);
      const drawH = botY - topY;
      if (drawH >= 6) {
        const segTop = (drawH * 0.45) | 0;
        ctx.fillStyle = '#0891b2';
        ctx.globalAlpha = 0.1 * strength * cShim;
        ctx.fillRect(x, topY, 4, segTop);
        ctx.fillStyle = '#22d3ee';
        ctx.globalAlpha = 0.15 * strength * cShim;
        ctx.fillRect(x, topY + segTop, 4, drawH - segTop);
        ctx.fillStyle = '#67e8f9';
        ctx.globalAlpha = 0.22 * strength * cShim;
        ctx.fillRect(x, botY - 4, 4, 4);
      }
    }

    // Curtain 2 (Front bright dancing emerald/mint curtain + vertical shimmer ray columns)
    const eWave = Math.sin(x * 0.018 + t * 0.68 + 2.4) * 14 + Math.cos(x * 0.037 - t * 0.44) * 6;
    const eShim = 0.5 + 0.5 * Math.sin(x * 0.048 - t * 1.75 + col.jitter * 0.8);
    if (eShim > 0.25) {
      const botY = Math.min(104, ((76 + eWave) | 0) & ~1);
      const h = (((22 + 22 * col.hMod * eShim) | 0) & ~1);
      const topY = Math.max(4, botY - h);
      const drawH = botY - topY;
      if (drawH >= 6) {
        const segTop = (drawH * 0.42) | 0;
        ctx.fillStyle = '#059669';
        ctx.globalAlpha = 0.11 * strength * eShim;
        ctx.fillRect(x, topY, 4, segTop);
        ctx.fillStyle = '#34d399';
        ctx.globalAlpha = 0.18 * strength * eShim;
        ctx.fillRect(x, topY + segTop, 4, drawH - segTop);
        ctx.fillStyle = '#a7f3d0';
        ctx.globalAlpha = 0.26 * strength * eShim;
        ctx.fillRect(x, botY - 4, 4, 4);

        // Crisp 2px vertical ionized shimmer ray shooting up from brightest folds
        if (eShim > 0.74) {
          const rayX = x + ((i & 1) << 1);
          const rayH = Math.max(8, ((drawH * 0.85) | 0) & ~1);
          ctx.fillStyle = i % 3 === 0 ? '#e9d5ff' : i % 2 === 0 ? '#a7f3d0' : '#bae6fd';
          ctx.globalAlpha = 0.28 * strength * (eShim - 0.5);
          ctx.fillRect(rayX, Math.max(2, botY - rayH), 2, rayH);
        }
      }
    }
  }

  } finally {
    ctx.restore();
  }
}

/** Warm amber cabin-window & snow-eave hearth glow pools beneath alpine eaves */
function drawAuroraCabinHearthPools(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  manorCleared: boolean
): void {
  const modeStrength = skyMode === 'night' ? 0.96 : skyMode === 'sunset' ? 0.7 : 0.24;
  const pools = manorCleared ? AURORA_HEARTH_POOLS_PURIFIED : AURORA_HEARTH_POOLS_CURSED;
  ctx.save();
  try {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < pools.length; i++) {
    const p = pools[i]!;
    const hearthPulse = 0.9 + 0.1 * Math.sin(t * 2.8 + p.phase) + 0.04 * Math.sin(t * 6.4 + p.phase * 1.5);
    drawAuroraSteppedHalo(
      ctx,
      p.x,
      p.y,
      p.rx,
      p.ry,
      p.outerCol,
      p.midCol,
      p.coreCol,
      modeStrength * p.weight * hearthPulse
    );
  }
  } finally {
    ctx.restore();
  }
}

/** Crisp far 1×1 integer-pixel snowfall (logical 640×360 space, zero per-frame allocs) */
function drawFarHdSnowLayer(ctx: CanvasRenderingContext2D, t: number): void {
  const windGust = Math.sin(t * 0.38) * 10;
  ctx.save();
  try {
  for (let i = 0; i < AURORA_FAR_SNOW_SEEDS.length; i++) {
    const sf = AURORA_FAR_SNOW_SEEDS[i]!;
    const rawX = sf.x0 + t * sf.driftX + windGust * 0.5 + Math.sin(t * sf.swayFreq + sf.phase) * sf.swayAmp;
    const x = Math.round(((rawX % AURORA_W) + AURORA_W) % AURORA_W);
    const y = Math.round((sf.y0 + t * sf.speedY) % 286);
    ctx.globalAlpha = sf.isBright ? 0.68 : 0.48;
    ctx.fillStyle = sf.isBright ? '#f0f9ff' : '#dbeafe';
    ctx.fillRect(x, y, 1, 1);
  }
  } finally {
    ctx.restore();
  }
}

function drawFarSnowLayer(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.save();
  try {
  ctx.fillStyle = '#e2f2ff';
  ctx.globalAlpha = 0.56;
  for (let i = 0; i < AURORA_FAR_SNOW_SEEDS.length; i++) {
    const sf = AURORA_FAR_SNOW_SEEDS[i]!;
    const rawX = sf.x0 * 2 + t * sf.driftX * 2 + Math.sin(t * sf.swayFreq + sf.phase) * sf.swayAmp * 2;
    const x = Math.round(((rawX % HIRES_W) + HIRES_W) % HIRES_W);
    const y = Math.round((sf.y0 * 1.8 + t * sf.speedY * 2) % 510);
    ctx.fillRect(x, y, 2, 2);
  }
  } finally {
    ctx.restore();
  }
}

let lastAuroraSceneUsedHd = false;

export function renderAuroraForegroundParticles(
  ctx: CanvasRenderingContext2D,
  rawTimeMs: number,
  skyMode: SkyMode,
  drawParticles = true
): void {
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const t = timeMs / 1000;
  const fxT = isPixelcoreReducedMotion() ? 0 : t;
  const windGust = Math.sin(fxT * 0.38) * 14 + Math.sin(fxT * 0.92 + 1.1) * 5;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 0. Foreground corner snow pines drawn AFTER actors so characters never walk in front of south-rooted trunks
    if (lastAuroraSceneUsedHd) {
      const fxTimeMs = isPixelcoreReducedMotion() ? 0 : timeMs;
      drawSwayingIndependentTree(ctx, 'props', 'nature_snow_pine', 16, 359, 65, 75, fxTimeMs, AURORA_HD_FG_PINE_LEFT);
      drawSwayingIndependentTree(ctx, 'props', 'nature_snow_pine', 623, 359, 65, 75, fxTimeMs, AURORA_HD_FG_PINE_RIGHT);
    } else {
      beginHiRes(ctx);
      try {
        drawHiResSprucePine(ctx, 18, 692, 0.86, fxT, 8.1, skyMode);
        drawHiResSprucePine(ctx, 1262, 688, 0.88, fxT, 9.3, skyMode);
      } finally {
        endHiRes(ctx);
      }
    }

    if (!drawParticles) {
      return;
    }

    // 1. Mid-depth crisp 1×1 integer-pixel snowflakes
    for (let i = 0; i < AURORA_MID_SNOW_SEEDS.length; i++) {
      const sf = AURORA_MID_SNOW_SEEDS[i]!;
      const rawX = sf.x0 + fxT * sf.driftX + windGust * 0.72 + Math.sin(fxT * sf.swayFreq + sf.phase) * sf.swayAmp;
      const x = Math.round(((rawX % AURORA_W) + AURORA_W) % AURORA_W);
      const y = Math.round((sf.y0 + fxT * sf.speedY) % AURORA_H);
      ctx.globalAlpha = sf.isBright ? 0.84 : 0.64;
      ctx.fillStyle = sf.isBright ? '#ffffff' : '#e0f2fe';
      ctx.fillRect(x, y, 1, 1);
    }

    // 2. Near-depth crisp 2×2 integer-pixel snowflakes & tiny crystal frost glints
    for (let i = 0; i < AURORA_NEAR_SNOW_SEEDS.length; i++) {
      const sf = AURORA_NEAR_SNOW_SEEDS[i]!;
      const rawX = sf.x0 + fxT * sf.driftX + windGust + Math.sin(fxT * sf.swayFreq + sf.phase) * sf.swayAmp;
      const x = Math.round(((rawX % AURORA_W) + AURORA_W) % AURORA_W);
      const y = Math.round((sf.y0 + fxT * sf.speedY) % AURORA_H);
      ctx.globalAlpha = sf.isBright ? 0.92 : 0.78;
      ctx.fillStyle = sf.isBright ? '#ffffff' : '#f0f9ff';
      ctx.fillRect(x, y, 2, 2);
      if (sf.isCrystal) {
        ctx.globalAlpha = 0.52;
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(x - 1, y, 1, 1);
        ctx.fillRect(x + 2, y + 1, 1, 1);
      }
    }

    // 3. Glittering aurora frost dust motes drifting across the plaza & lake (zero string allocs!)
    const moteCount = skyMode === 'night' ? 28 : 18;
    for (let m = 0; m < moteCount; m++) {
      const mt = AURORA_MOTE_SEEDS[m]!;
      const rawX = mt.x0 + Math.sin(fxT * 0.7 + mt.phase) * 13;
      const mx = Math.round(((rawX % AURORA_W) + AURORA_W) % AURORA_W);
      const my = Math.round(150 + (((mt.y0 - fxT * 4.5) % 190) + 190) % 190);
      const tw = 0.25 + 0.75 * Math.abs(Math.sin(fxT * 3.4 + mt.phase * 1.1));
      ctx.globalAlpha = tw * AURORA_MOTE_ALPHAS[mt.colIdx]!;
      ctx.fillStyle = AURORA_MOTE_COLORS[mt.colIdx]!;
      ctx.fillRect(mx, my, 2, 2);
      if (mt.isCross && tw > 0.74) {
        ctx.fillRect(mx - 1, my, 4, 1);
        ctx.fillRect(mx, my - 1, 1, 4);
      }
    }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 11. Main Backdrop Scene Renderer (Native 1280×720 Koi-Density Pipeline)
// ============================================================================

/** Lightweight stepped-pixel interactive feedback for the Aurora Belltower on the HD backdrop branch */
function drawAuroraHdBellFeedback(
  ctx: CanvasRenderingContext2D,
  bellRingElapsedSec: number | null,
  hovered: boolean,
  reducedMotion: boolean
): void {
  const isRinging =
    bellRingElapsedSec !== null && bellRingElapsedSec >= 0 && bellRingElapsedSec < 2.2;
  if (!isRinging && !hovered) return;

  const cx = 454;
  const belfryY = 160;
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;

  if (hovered) {
    ctx.globalCompositeOperation = 'lighter';
    drawAuroraSteppedHalo(ctx, cx, 186, 40, 56, '#f59e0b', '#fde047', '#fef9c3', 0.42);
    ctx.globalCompositeOperation = 'source-over';
  }

  if (isRinging && bellRingElapsedSec !== null) {
    const p = Math.min(1, bellRingElapsedSec / 1.45);
    const fade = Math.max(0, 1 - bellRingElapsedSec / 2.2);
    ctx.globalCompositeOperation = 'lighter';
    drawAuroraSteppedHalo(
      ctx,
      cx,
      belfryY,
      Math.round(28 + (reducedMotion ? 8 : p * 18)),
      Math.round(24 + (reducedMotion ? 6 : p * 14)),
      '#f59e0b',
      '#fde047',
      '#ffffff',
      0.72 * fade
    );
    ctx.globalCompositeOperation = 'source-over';

    // Stepped-pixel cascading snow puffs tumbling down from the belltower eaves
    const snowP = reducedMotion ? 0.38 : p;
    for (let i = 0; i < 18; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spread = 8 + hash2d(i, 401) * 22;
      const delay = hash2d(i, 409) * 0.28;
      const lp = Math.max(0, Math.min(1, (snowP - delay) / (1 - delay)));
      if (lp <= 0) continue;
      const sx = Math.round(cx + side * (spread + lp * 12) + (reducedMotion ? 0 : Math.sin(lp * 8 + i) * 3));
      const sy = Math.round(belfryY - 6 + lp * lp * 96);
      const sz = Math.max(2, Math.round((1 - lp * 0.4) * (i % 3 === 0 ? 4 : 3)));
      ctx.globalAlpha = (reducedMotion ? 0.72 * fade : 0.92 * (1 - lp));
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#e0f2fe';
      ctx.fillRect(sx, sy, sz, sz);
    }
  }

  } finally {
    ctx.restore();
  }
}

export interface RenderAuroraLightingParams {
  timeMs: number;
  skyMode: SkyMode;
  manorCleared?: boolean;
  reducedMotion?: boolean;
}

export interface RenderAuroraSceneParams extends RenderAuroraLightingParams {
  hoveredId: string | null;
  bellRingElapsedSec: number | null;
  skipLighting?: boolean;
}

/**
 * Pixelcore 2D Alpine Lighting Pass (640×360 logical space).
 * Call AFTER drawing Y-sorted actors + foreground pines so characters are illuminated
 * authentically at sunset/night and hearth/lantern/aurora pools sit properly in both HD & fallback modes.
 */
export function renderAuroraLightingPass(
  ctx: CanvasRenderingContext2D,
  params: RenderAuroraLightingParams
): void {
  const { timeMs: rawTimeMs, skyMode, manorCleared = false } = params;
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const reducedMotion = params.reducedMotion ?? isPixelcoreReducedMotion();
  const t = timeMs / 1000;
  const isDay = skyMode === 'day';
  const isSunset = skyMode === 'sunset';
  const poolScale = isDay ? 0.26 : isSunset ? 0.76 : 1.0;
  const auroraLighting: PixelcoreLightingPreset = {
    ambientRgb: isSunset ? '34, 18, 52' : '10, 18, 42',
    ambientAlpha: isDay ? 0 : isSunset ? 0.08 : 0.14,
    edgeVignetteAlpha: isDay ? 0 : isSunset ? 0.09 : 0.14,
    gradeRgb: isDay ? undefined : isSunset ? '176, 134, 246' : '72, 232, 198',
    gradeAlpha: isDay ? 0 : isSunset ? 0.03 : 0.04,
    shafts: isDay
      ? [
          {
            x: 266,
            y: 16,
            width: 82,
            slantX: 38,
            height: 222,
            rgb: '220, 246, 255',
            alpha: 0.085,
            floorLanding: false,
            motes: 5,
            seed: 401,
          },
        ]
      : [
          {
            x: 256,
            y: 14,
            width: 84,
            slantX: 32,
            height: 226,
            rgb: '86, 246, 204',
            alpha: isSunset ? 0.1 : 0.14,
            floorLanding: true,
            motes: 7,
            seed: 402,
          },
          {
            x: 374,
            y: 18,
            width: 68,
            slantX: -24,
            height: 218,
            rgb: '112, 214, 255',
            alpha: isSunset ? 0.085 : 0.12,
            floorLanding: false,
            motes: 6,
            seed: 403,
          },
        ],
    pools: [
      // Cocoa Chalet warm amber windows & snow-patio floor spill
      { x: 184, y: 222, radius: 64, rgb: '255, 188, 94', intensity: 0.32 * poolScale, aspect: 0.78, flicker: 0.06, seed: 404 },
      { x: 184, y: 266, radius: 74, rgb: '255, 194, 106', intensity: 0.2 * poolScale, aspect: 0.34, flicker: 0.05, seed: 405 },
      // Pine Belltower belfry golden lantern & snow plaza pool
      { x: 458, y: 172, radius: 58, rgb: '255, 206, 108', intensity: 0.3 * poolScale, aspect: 0.82, flicker: 0.05, seed: 406 },
      { x: 458, y: 256, radius: 64, rgb: '255, 198, 104', intensity: 0.18 * poolScale, aspect: 0.36, seed: 407 },
      // Snowstorm Manor light pools (corrupted violet/crimson flicker vs purified warm golden hearth!)
      ...(manorCleared
        ? [
            { x: 568, y: 202, radius: 72, rgb: '255, 204, 112', intensity: (isDay ? 0.16 : 0.34) * Math.max(0.55, poolScale), aspect: 0.82, flicker: 0.06, seed: 408 },
            { x: 568, y: 252, radius: 74, rgb: '255, 204, 112', intensity: (isDay ? 0.12 : 0.22) * Math.max(0.5, poolScale), aspect: 0.36, flicker: 0.06, seed: 418 },
          ]
        : [
            { x: 568, y: 184, radius: 72, rgb: '168, 85, 247', intensity: isDay ? 0.16 : 0.34, aspect: 0.84, flicker: 0.16, seed: 408 },
            { x: 568, y: 226, radius: 58, rgb: '220, 68, 92', intensity: isDay ? 0.12 : 0.24, aspect: 0.68, flicker: 0.16, seed: 418 },
          ]),
      { x: 66, y: 212, radius: 56, rgb: '255, 200, 112', intensity: 0.24 * poolScale, aspect: 0.74, flicker: 0.03, seed: 409 },
      // Four alpine cobblestone promenade street lamps (1280x720 ÷ 2)
      { x: 127, y: 258, radius: 36, rgb: '255, 206, 118', intensity: 0.22 * poolScale, aspect: 0.62, flicker: 0.05, seed: 410 },
      { x: 196, y: 299, radius: 36, rgb: '255, 206, 118', intensity: 0.22 * poolScale, aspect: 0.62, flicker: 0.05, seed: 411 },
      { x: 442, y: 254, radius: 36, rgb: '255, 206, 118', intensity: 0.22 * poolScale, aspect: 0.62, flicker: 0.05, seed: 412 },
      { x: 533, y: 253, radius: 36, rgb: '255, 206, 118', intensity: 0.22 * poolScale, aspect: 0.62, flicker: 0.05, seed: 413 },
      // East Starlight Ridge: Cloud Observatory Starlight Cable-Car Station lantern & archway spill
      { x: 554, y: 312, radius: 44, rgb: '125, 211, 252', intensity: 0.24 * poolScale, aspect: 0.72, flicker: 0.05, seed: 416 },
    ],
    speculars: [
      // Starlight frozen ice-rink specular shimmer reflecting aurora & sky
      {
        x: 332,
        y: 230,
        width: 96,
        height: 20,
        rgb: isDay ? '230, 248, 255' : '118, 248, 224',
        alpha: isDay ? 0.18 : 0.25,
        seed: 414,
      },
      {
        x: 338,
        y: 252,
        width: 76,
        height: 14,
        rgb: isDay ? '255, 250, 224' : '152, 226, 255',
        alpha: isDay ? 0.15 : 0.22,
        seed: 415,
      },
    ],
    framing: 'none',
  };
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;
  applyAuroraLighting(ctx, t, auroraLighting, reducedMotion);
  } finally {
    ctx.restore();
  }
}

export function renderAuroraTownScene(
  ctx: CanvasRenderingContext2D,
  params: RenderAuroraSceneParams
): void {
  const { timeMs: rawTimeMs, skyMode, hoveredId, bellRingElapsedSec, manorCleared = false } = params;
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const reducedMotion = params.reducedMotion ?? isPixelcoreReducedMotion();
  const auroraSceneId = manorCleared ? 'outer_aurora' : 'outer_aurora_cursed';
  const t = timeMs / 1000;
  const fxT = reducedMotion ? 0 : t;
  const fxTimeMs = reducedMotion ? 0 : timeMs;
  if (drawHdSceneBackdrop(ctx, auroraSceneId, AURORA_W, AURORA_H, skyMode)) {
    lastAuroraSceneUsedHd = true;
    releaseFallbackBackdropCaches();
    // === TRUE MULTI-LAYER SCENE GRAPH ON ZERO-STRUCTURE AURORA CLEAN PLATE ===
    // L0.5: Layered stepped-pixel dancing aurora ribbon curtains with vertical shimmer columns (upper sky!)
    drawSteppedAuroraCurtains(ctx, fxT, skyMode);

    // L0.6: Stepped pixel aurora icy lake shimmer strictly inside the crystal ice basin
    //       (rendered immediately over the clean plate and strictly BEFORE pines, buildings, hearth pools & snow!)
    drawAuroraIceLakeRipples(ctx, fxT, skyMode);

    // L1a: Independent swaying background snow-pine trees (rooted at trunk bottom, ZERO background drag!)
    for (let i = 0; i < AURORA_HD_BG_PINES.length; i++) {
      const pn = AURORA_HD_BG_PINES[i]!;
      drawSwayingIndependentTree(ctx, 'props', 'nature_snow_pine', pn[0], pn[1], pn[2], pn[2], fxTimeMs, pn[3]);
    }

    // L1b: Canonical 3-livery parked express train flush on LOWER front snowy steel rail (behind Aurora Station!)
    const trainVis = resolveCanonicalTrainVisuals(skyMode);
    drawModularSpriteBottom(ctx, 'buildings', trainVis.car, 19, 235, 73, 49);
    const trainSteam =
      trainVis.variant === 'k404_cursed'
        ? AURORA_HD_TRAIN_STEAM_CURSED
        : trainVis.variant === 'k404_express'
          ? AURORA_HD_TRAIN_STEAM_EXPRESS
          : AURORA_HD_TRAIN_STEAM_NORMAL;
    drawRisingSteamPlumes(ctx, trainSteam, fxTimeMs);

    // L2: Independent Buildings & Swappable Cursed/Purified Snowstorm Manor!
    drawModularSpriteBottom(ctx, 'buildings', 'bld_aurora_station', 88, 260, 91, 107);
    drawModularSpriteBottom(ctx, 'buildings', 'bld_cocoa_chalet', 181, 261, 118, 112);
    drawModularSpriteBottom(ctx, 'buildings', 'prop_aurora_belltower', 454, 261, 80, 172);
    drawAuroraHdBellFeedback(ctx, bellRingElapsedSec, hoveredId === 'auroraBell', reducedMotion);
    drawModularSpriteBottom(
      ctx,
      'buildings',
      manorCleared ? 'landmark_manor_purified' : 'landmark_manor_cursed',
      571,
      262,
      130,
      168
    );

    // L2.5: Warm amber cabin-window hearth glow pools on the snow beneath eaves + chimney steam + lake glints
    drawAuroraCabinHearthPools(ctx, fxT, skyMode, manorCleared);
    drawRisingSteamPlumes(ctx, AURORA_HD_CHIMNEY_STEAM, fxTimeMs);
    drawWaterSparkles(ctx, AURORA_HD_LAKE_SPARKLE_BOX, 12, fxTimeMs, '#bae6fd', 91);
    if (loadGameSettings().weatherParticlesEnabled) {
      drawFarHdSnowLayer(ctx, fxT);
    }
    if (!params.skipLighting) {
      renderAuroraLightingPass(ctx, params);
    }
    return;
  }

  lastAuroraSceneUsedHd = false;
  beginHiRes(ctx);
  try {

  // 1. Bayer 4×4 Dithered Alpine Sky, Stars, Aurora Borealis, Pixel Clouds, Faceted Peaks & Pine Ridge
  drawAuroraSkyAndPeaks(ctx, fxT, skyMode);

  // 2. Far snowfall drifting gently behind buildings & pines
  if (loadGameSettings().weatherParticlesEnabled) {
    drawFarSnowLayer(ctx, fxT);
  }

  // 3. Cached Multi-Tone Sculpted Snowdrifts, Holly Shrubs & Continuous Cobblestone Promenade
  const terrain = getTerrainCache(skyMode);
  if (terrain) {
    ctx.drawImage(terrain, 0, 0);
  }

  // Animated twinkling ice-blue frost glints across the snowfield!
  for (let i = 0; i < 46; i++) {
    const fx = 16 + Math.floor(hash2d(i, 611) * (HIRES_W - 32));
    const fy = 368 + Math.floor(hash2d(i, 612) * 336);
    if (Math.abs(fy - getPromenadeCenterY(fx)) < 32) continue;
    if (fx > 510 && fx < 820 && fy > 430 && fy < 556) continue;
    const gl = Math.sin(fxT * 2.5 + i * 1.9);
    if (gl > 0.45) {
      rect(ctx, fx, fy, 2, 2, '#ffffff');
      if (i % 3 === 0) {
        px(ctx, fx - 1, fy, '#bae6fd');
        px(ctx, fx + 2, fy, '#bae6fd');
      }
    }
  }

  // 4. Wooden Split-Rail Alpine Fences with Snow Caps & Twinkling Fairy Bulbs!
  drawAlpineSplitRailFence(ctx, 456, 536, 424, fxT, skyMode, 11);
  drawAlpineSplitRailFence(ctx, 780, 860, 424, fxT, skyMode, 29);

  // 5. Boulder-Rimmed Crystal Ice Lake with Aurora Reflections & Buried Starlight Crystals
  drawBoulderRimmedCrystalLake(ctx, fxT, skyMode, hoveredId === 'frozenLake');

  // 5b. Stepped pixel icy lake shimmer right over the lake basin & strictly before trees/buildings/lamps
  } finally {
    endHiRes(ctx);
  }
  drawAuroraIceLakeRipples(ctx, fxT, skyMode);
  beginHiRes(ctx);
  try {

  // 6. Background Sculpted Pixel Spruce Pines framing the alpine town
  const bgPines: readonly [number, number, number, number][] = [
    [34, 404, 1.05, 0.2],
    [86, 390, 0.88, 1.1],
    [252, 412, 1.18, 2.0],
    [492, 408, 1.12, 3.1],
    [548, 392, 0.86, 4.2],
    [790, 400, 1.08, 5.0],
    [838, 416, 0.94, 5.8],
    [1008, 418, 1.15, 6.4],
    [1248, 406, 1.04, 7.2],
  ];
  for (const [px0, py0, sc, sd] of bgPines) {
    drawHiResSprucePine(ctx, px0, py0, sc, fxT, sd, skyMode);
  }

  // 7. Four Hand-Crafted 1280×720 Alpine Landmarks (Station, Cocoa Chalet, Bell Tower, Manor)
  drawHiResAuroraStation(ctx, fxT, skyMode, hoveredId === 'auroraStation');
  drawHiResCocoaChalet(ctx, fxT, skyMode, hoveredId === 'cocoaStall');
  drawHiResBellTower(ctx, fxT, skyMode, hoveredId === 'auroraBell', bellRingElapsedSec);
  drawHiResSnowstormManor(ctx, fxT, skyMode, hoveredId === 'snowstormManor', manorCleared);

  // 8. Ornate Alpine Street Lanterns casting warm light pools onto the cobblestone promenade
  const lampSpots: readonly [number, number][] = [
    [254, 534],
    [392, 616],
    [884, 526],
    [1066, 524],
  ];
  lampSpots.forEach(([lx, ly], i) => drawHiResAlpineStreetLamp(ctx, lx, ly, fxT, skyMode, i));

  } finally {
    endHiRes(ctx);
  }

  // 10. Optional inline lighting pass when caller does not invoke renderAuroraLightingPass post-actors
  if (!params.skipLighting) {
    renderAuroraLightingPass(ctx, params);
  }
}

export function disposeAuroraTownSceneCaches(): void {
  releaseFallbackBackdropCaches();
  disposeFoliageCache();
  disposeSteppedWaterCache();
  disposePixelcoreLightingResources();
  if (auroraNpcSpriteCache.size > 0) {
    for (const canvas of auroraNpcSpriteCache.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    auroraNpcSpriteCache.clear();
  }
}
