/**
 * 《珊瑚珍珠岛》 (Coral Pearl Island)
 * Native 1280×720 Koi-Density Hand-Crafted Pixel Art Renderer, Collision Map,
 * Hotspots, Bayer-Dithered Tropical Skies, Layered Coral Reef Lagoon,
 * Driftwood Beach Boardwalk, Swaying Sculpted Coconut Palms,
 * Bioluminescent Plankton Tide, Starlight Ghost Clipper Pier &
 * 3 Exclusive 72×96 Offscreen-Cached Koi-Density Coral Island NPCs.
 *
 * Logical resolution: 640×360 (rendered at 2x native 1280×720 crisp integer pixel art).
 * Strictly ZERO `ctx.shadowBlur` and ZERO `strokeRect`.
 */

import type { SkyMode } from '../components/PixelCabinExterior';
import { drawHdSceneBackdrop } from './hdSceneBackdrop';
import {
  drawHdSceneLiveMotion,
  drawIndependentBobbingBoat,
  drawSwayingIndependentTree,
} from './hdSceneLiveMotion';
import { drawModularSpriteBottom } from './modularHdSprites';
import {
  disposeSteppedWaterCache,
  drawSteppedPixelWaterSurface,
} from './steppedPixelWater';
import type { ZoneCollisionMap } from './collision';
import { hash2d, hexToRgb, shadeHex } from './pixelRenderer';
import { drawNb3Sprite } from './nb3SpriteEngine';
import {
  applyPixelcoreSceneLighting,
  disposePixelcoreLightingResources,
  isPixelcoreReducedMotion,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';

function applyCoralLighting(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  preset: PixelcoreLightingPreset,
  reducedMotion: boolean
): void {
  if (!reducedMotion) {
    applyPixelcoreSceneLighting(ctx, CORAL_W, CORAL_H, timeSec, preset);
    return;
  }
  const calmPreset: PixelcoreLightingPreset = preset.pools
    ? {
        ...preset,
        pools: preset.pools.map((pool) => (pool.flicker ? { ...pool, flicker: 0 } : pool)),
      }
    : preset;
  applyPixelcoreSceneLighting(ctx, CORAL_W, CORAL_H, 0, calmPreset);
}
import { drawGraniteBoulder } from './newOutdoorScenes';

export const CORAL_W = 640;
export const CORAL_H = 360;

const HIRES_W = 1280;
const HIRES_H = 720;

const NPC_SPRITE_W = 72;
const NPC_SPRITE_H = 96;
const NPC_WORLD_W = 36;
const NPC_WORLD_H = 48;
const NPC_OUTLINE = '#21130d';

// ============================================================================
// 1. Hotspots, Exclusive Tropical NPC Lore & Cozy Island Data (100% Compatible)
// ============================================================================

export type CoralHotspotId =
  | 'coralDock'
  | 'coconutBar'
  | 'beachBench'
  | 'pearlArch'
  | 'ghostShipPier';

export interface CoralHotspotDef {
  readonly id: CoralHotspotId;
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

export const CORAL_HOTSPOTS: readonly CoralHotspotDef[] = [
  {
    id: 'coralDock',
    emoji: '►',
    label: '珊瑚帆船码头',
    shortLabel: '帆船码头',
    subLabel: '乘海风帆船回海滨小镇',
    accent: '#38bdf8',
    x: 6,
    y: 162,
    w: 108,
    h: 98,
    walkX: 74,
    walkY: 278,
    tagX: 60,
    tagY: 148,
  },
  {
    id: 'coconutBar',
    emoji: '◆',
    label: '彩羽椰汁吧 · 彩羽',
    shortLabel: '彩羽椰汁吧',
    subLabel: '品冰镇椰汁 +10 蜜罐币',
    accent: '#fb923c',
    x: 126,
    y: 160,
    w: 108,
    h: 108,
    walkX: 214,
    walkY: 286,
    tagX: 178,
    tagY: 146,
  },
  {
    id: 'beachBench',
    emoji: '◎',
    label: '棕榈沙滩椅',
    shortLabel: '棕榈沙滩椅',
    subLabel: '椰林听涛小憩 · 轻摇椰树',
    accent: '#fbbf24',
    x: 242,
    y: 294,
    w: 50,
    h: 32,
    walkX: 266,
    walkY: 328,
    tagX: 266,
    tagY: 282,
  },
  {
    id: 'pearlArch',
    emoji: '◈',
    label: '巨型珍珠贝壳拱门',
    shortLabel: '珍珠贝壳门',
    subLabel: '唤醒星海珍珠微光',
    accent: '#f472b6',
    x: 344,
    y: 156,
    w: 80,
    h: 104,
    walkX: 384,
    walkY: 278,
    tagX: 384,
    tagY: 144,
  },
  {
    id: 'ghostShipPier',
    emoji: '✦',
    label: '星潮幽灵帆船栈桥 · 青壳',
    shortLabel: '幽灵帆船桥',
    subLabel: '登船《星潮幽灵船》',
    accent: '#22d3ee',
    x: 492,
    y: 98,
    w: 140,
    h: 166,
    walkX: 554,
    walkY: 278,
    tagX: 562,
    tagY: 86,
  },
];

export const CORAL_COLLISION: ZoneCollisionMap = {
  bounds: { x: 14, y: 254, w: 612, h: 94 },
  blocked: [
    // Left Coral Sailboat Dock pier edge
    { x: 14, y: 252, w: 99, h: 10 },
    // Far-left shoreline & foreground corner reef rocks
    { x: 14, y: 256, w: 21, h: 19 },
    { x: 14, y: 334, w: 42, h: 16 },
    // Rope Segment 1 + Palm #1 + Tiki Torch #1
    { x: 110, y: 254, w: 23, h: 21 },
    // Bamboo barstool beside Coconut Tiki Bar
    { x: 206, y: 266, w: 16, h: 11 },
    // Tiki woven bamboo side cocktail table (sealed to barstool & Rope Segment 2)
    { x: 220, y: 252, w: 16, h: 14 },
    // Rope Segment 2 + Palms #2/#3 + mid-lagoon reef rock + Tiki Torch #2
    { x: 234, y: 252, w: 102, h: 23 },
    // Full-width striped palm beach lounge bench
    { x: 242, y: 303, w: 48, h: 16 },
    // Giant Iridescent Pearl Clam Arch full limestone & rose-marble steps
    { x: 348, y: 248, w: 72, h: 15 },
    // Rope Segment 3 + Palms #4/#5 + Tiki Torch #3 + Turtle Shipwright「青壳」
    { x: 428, y: 252, w: 56, h: 23 },
    // Ghost Ship Pier timber deck
    { x: 480, y: 248, w: 146, h: 19 },
    // Far-right shoreline & foreground corner reef rocks
    { x: 610, y: 262, w: 18, h: 18 },
    { x: 589, y: 333, w: 39, h: 17 },
  ],
  walkableOverrides: [],
};

export interface CoralCoconutDrink {
  readonly id: string;
  readonly emoji: string;
  readonly name: string;
  readonly desc: string;
  readonly quote: string;
}

export const CORAL_COCONUT_MENU: readonly CoralCoconutDrink[] = [
  {
    id: 'chilled_emerald_coco',
    emoji: '◆',
    name: '海风冰镇青椰特调',
    desc: '现开鲜嫩青椰加入碎冰与微咸珊瑚海盐奶盖，一口清甜透凉！',
    quote: '彩羽晃着彩色羽冠咯咯笑：“嘎哈！刚从棕榈树摘下来的青椰，清甜解暑第一名！”',
  },
  {
    id: 'hibiscus_coral_fizz',
    emoji: '✦',
    name: '扶桑珊瑚气泡蜜饮',
    desc: '岛上扶桑花瓣冷泡出的瑰红果露，点缀薄荷叶与晶莹气泡。',
    quote: '彩羽甩出一道花式摇壶：“看这抹珊瑚晚霞般的色泽，连泡泡跃出水面都要偷看！”',
  },
  {
    id: 'starlight_pineapple',
    emoji: '★',
    name: '星潮凤梨百香果昔',
    desc: '热带金凤梨配百香果与椰浆冰沙，顶上插着迷你纸伞与糖渍菠萝片。',
    quote: '彩羽眨眨亮晶晶的小眼：“青壳老爷子修完栈桥，最爱端着这杯看荧光潮汐啦！”',
  },
];

export const CORAL_PEARL_BLESSINGS: readonly string[] = [
  '珍珠贝壳洒下星海微光：愿你的每一段旅途都如碧海晴空般明朗辽阔！',
  '虹彩珍珠轻轻共鸣：今晚的荧光潮汐，会为你捎来一份闪亮的海洋好运。',
  '珊瑚贝拱门泛起柔粉金芒：海风吹散所有疲惫，只留下温暖与自由。',
  '星海珍珠尘随浪花起舞：勇敢扬帆吧，未知的海域藏着最美的星辰！',
  '贝壳中传来清越潮声：温柔与奇遇正随着涨潮，悄然游向你的身边。',
];

export interface CoralShipwrightCraft {
  readonly id: string;
  readonly emoji: string;
  readonly name: string;
  readonly desc: string;
  readonly accent: string;
}

export const CORAL_SHIPWRIGHT_CRAFTS: readonly CoralShipwrightCraft[] = [
  {
    id: 'pearl_compass_model',
    emoji: '◈',
    name: '黄铜贝母航海罗盘',
    desc: '以老船木与珍珠贝母镶嵌的精密罗盘，潮汐起落间指针微泛幽蓝萤光。',
    accent: '#22d3ee',
  },
  {
    id: 'driftwood_lantern',
    emoji: '✦',
    name: '防风海铜船首提灯',
    desc: '青壳亲手敲打铜壳制成的防风船灯，哪怕海雾浓重也能稳稳照亮航道。',
    accent: '#fbbf24',
  },
  {
    id: 'coral_clipper_hull',
    emoji: '►',
    name: '珊瑚橡木古帆船微雕',
    desc: '按栈桥旁那艘神秘古帆船比例微缩的木雕，每一根桅杆都打磨得光滑温润。',
    accent: '#38bdf8',
  },
];

export interface CoralNpcProfile {
  readonly id: 'parrot_bartender' | 'turtle_shipwright' | 'dolphin_guide';
  readonly name: string;
  readonly title: string;
  readonly emoji: string;
  readonly accent: string;
  readonly intro: string;
  readonly quotes: readonly string[];
}

export const CORAL_NPCS: Readonly<Record<CoralNpcProfile['id'], CoralNpcProfile>> = {
  parrot_bartender: {
    id: 'parrot_bartender',
    name: '彩羽',
    title: '热带鹦鹉调饮师',
    emoji: '★',
    accent: '#f97316',
    intro:
      '身披绯红、金黄与蔚蓝华丽羽衣、穿着热带碎花背心的元气金刚鹦鹉，在茅草竹吧台后调制全岛最受欢迎的冰镇椰汁！',
    quotes: [
      '嘎哈哈！欢迎光临彩羽椰汁吧！坐上竹高脚凳喝杯冰镇青椰，每天前两杯还送 10 枚蜜罐币哟！',
      '听见摇壶里冰块叮当作响了吗？海风配扶桑花气泡蜜饮，烦心事全都会化成泡泡飞走！',
      '傍晚珊瑚晚霞洒在泻湖上时，记得来棕榈沙滩椅坐坐，摇一摇椰子树会落下满天扶桑花瓣呢！',
    ],
  },
  turtle_shipwright: {
    id: 'turtle_shipwright',
    name: '青壳',
    title: '海龟老船匠',
    emoji: '◆',
    accent: '#10b981',
    intro:
      '戴着圆框黄铜老花镜、背着翡翠纹龟甲、手握小木槌的儒雅海龟老匠人，守在珊瑚栈桥边细心检修每一块船木。',
    quotes: [
      '唔……这块老橡木还结实得很。年轻时我修过七片海的帆船，最让人着迷的还是眼前这艘月下古帆船。',
      '每逢荧光星海涨潮，栈桥边那艘幽灵帆船的青蓝帆影便会轻轻鼓起，仿佛在等待懂得倾听海潮的旅人。',
      '别急着赶路，孩子。先在珍珠贝壳拱门前许个海风心愿，准备好罗盘再登船也不迟。',
    ],
  },
  dolphin_guide: {
    id: 'dolphin_guide',
    name: '泡泡',
    title: '珊瑚海豚向导',
    emoji: '✦',
    accent: '#38bdf8',
    intro:
      '通体粉蓝透亮、总爱在翡翠珊瑚泻湖里欢快跃出水面溅起晶莹水花的活泼小海豚，对岛上每一处暗礁与荧光浪都了如指掌！',
    quotes: [
      '咿呀～！水花溅到你脚边啦！你看泻湖底下的小丑鱼和粉红海扇珊瑚，今天都在闪闪发光呢！',
      '悄悄告诉你，切换成「荧光星海」夜色时，整条珊瑚海岸线都会亮起会呼吸的青蓝色荧光海藻哦！',
      '珍珠贝壳拱门每次洒下星海微光，我都能听见海浪里像风铃一样清脆的回音，超神奇的！',
    ],
  },
};

export interface CoralBurstPetal {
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
  isSparkle: boolean;
}

// ============================================================================
// 2. Native 1280×720 Pixel Art Primitives & Color Ramps (Zero Blur / StrokeRect)
// ============================================================================

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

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

function beginHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;
}

function endHiRes(ctx: CanvasRenderingContext2D): void {
  ctx.restore();
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), rw, rh);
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

function drawPixelEllipseRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  thickness: number,
  color: string
): void {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.round(rx);
  const iry = Math.round(ry);
  const innerRx = Math.max(0, irx - thickness);
  const innerRy = Math.max(0, iry - thickness);
  for (let dy = -iry; dy <= iry; dy++) {
    const outerT = 1 - (dy * dy) / (iry * iry + 0.35);
    if (outerT <= 0) continue;
    const oSpan = Math.round(irx * Math.sqrt(outerT));
    if (oSpan <= 0) continue;
    const innerT = innerRy > 0 ? 1 - (dy * dy) / (innerRy * innerRy + 0.35) : -1;
    if (innerT <= 0 || innerRx <= 0) {
      ctx.fillRect(icx - oSpan, icy + dy, oSpan * 2, 1);
    } else {
      const iSpan = Math.round(innerRx * Math.sqrt(innerT));
      const sideW = Math.max(1, oSpan - iSpan);
      ctx.fillRect(icx - oSpan, icy + dy, sideW, 1);
      ctx.fillRect(icx + iSpan, icy + dy, sideW, 1);
    }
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
  for (let steps = 0; steps < 2400; steps++) {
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

function drawPixelQuadCurve(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 2,
  steps = 16
): void {
  let px0 = x0;
  let py0 = y0;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const inv = 1 - u;
    const nx = inv * inv * x0 + 2 * inv * u * cx + u * u * x1;
    const ny = inv * inv * y0 + 2 * inv * u * cy + u * u * y1;
    drawPixelLine(ctx, px0, py0, nx, ny, color, thickness);
    px0 = nx;
    py0 = ny;
  }
}

function fillPixelPolygon(
  ctx: CanvasRenderingContext2D,
  pts: readonly (readonly [number, number])[],
  color: string
): void {
  if (pts.length < 3) return;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of pts) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const yStart = Math.floor(minY);
  const yEnd = Math.ceil(maxY);
  ctx.fillStyle = color;
  const xs: number[] = [];
  for (let y = yStart; y <= yEnd; y++) {
    xs.length = 0;
    const sy = y + 0.5;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i]!;
      const [x2, y2] = pts[(i + 1) % pts.length]!;
      if ((y1 <= sy && y2 > sy) || (y2 <= sy && y1 > sy)) {
        xs.push(x1 + ((sy - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const lx = Math.round(xs[i]!);
      const rx = Math.round(xs[i + 1]!);
      if (rx > lx) {
        ctx.fillRect(lx, y, rx - lx, 1);
      }
    }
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
  const hi = shadeHex(base, 0.24);
  const sh = shadeHex(base, -0.26);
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

function drawPixelGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  maxAlpha = 0.26,
  rings = 4
): void {
  ctx.save();
  try {
  for (let i = rings; i >= 1; i--) {
    const frac = i / rings;
    ctx.globalAlpha = maxAlpha * (1 - frac * 0.68) * 0.58;
    fillPixelEllipse(ctx, cx, cy, Math.round(radius * frac), Math.round(radius * frac), color);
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
  const seamCol = shadeHex(base, -0.38);
  const hiCol = shadeHex(base, 0.2);
  const grainCol = shadeHex(base, -0.15);

  rect(ctx, rx, ry, rw, rh, outline);
  if (vertical) {
    for (let px0 = rx + 2; px0 < rx + rw - 2; px0 += plankSize) {
      const pw = Math.min(plankSize, rx + rw - 2 - px0);
      if (pw <= 1) break;
      const idx = Math.floor((px0 - rx) / plankSize);
      const toneShift = (hash2d(idx, seed) - 0.5) * 0.18;
      const pCol = shadeHex(base, toneShift);
      rect(ctx, px0, ry + 2, pw, rh - 4, pCol);
      rect(ctx, px0, ry + 2, 2, rh - 4, shadeHex(pCol, 0.16));
      if (pw > 3) {
        rect(ctx, px0 + pw - 2, ry + 2, 2, rh - 4, seamCol);
      }
      for (let g = 0; g < 3; g++) {
        const gy = ry + 6 + Math.floor(hash2d(idx * 7 + g, seed + 11) * Math.max(4, rh - 18));
        const gl = 6 + Math.floor(hash2d(idx * 3 + g, seed + 23) * 14);
        const gx = px0 + 2 + Math.floor(hash2d(idx + g, seed + 37) * Math.max(1, pw - 5));
        rect(ctx, gx, gy, 1, Math.min(gl, ry + rh - 5 - gy), grainCol);
      }
      // Iron nail heads
      rect(ctx, px0 + Math.floor(pw / 2) - 1, ry + 5, 2, 2, seamCol);
      rect(ctx, px0 + Math.floor(pw / 2) - 1, ry + rh - 7, 2, 2, seamCol);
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

function drawPixelSparkleHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const ir = Math.max(2, Math.round(r));
  rect(ctx, x - ir, y - 1, ir * 2 + 1, 2, color);
  rect(ctx, x - 1, y - ir, 2, ir * 2 + 1, color);
  rect(ctx, x - 1, y - 1, 2, 2, '#ffffff');
}

function drawPixelHibiscusHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  petalCol: string,
  hiCol: string,
  scale = 1
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const s = Math.max(1, Math.round(scale));
  const dark = shadeHex(petalCol, -0.35);
  // Crisp 5-petal tropical hibiscus blossom
  rect(ctx, x - 4 * s, y - 2 * s, 9 * s, 4 * s, dark);
  rect(ctx, x - 2 * s, y - 4 * s, 5 * s, 9 * s, dark);
  rect(ctx, x - 3 * s, y - 2 * s, 7 * s, 4 * s, petalCol);
  rect(ctx, x - 2 * s, y - 3 * s, 4 * s, 7 * s, petalCol);
  rect(ctx, x - 2 * s, y - 2 * s, 2 * s, 2 * s, hiCol);
  rect(ctx, x + 1 * s, y - 2 * s, 2 * s, 2 * s, hiCol);
  rect(ctx, x - 1 * s, y - 1 * s, 2 * s, 2 * s, '#fef08a');
  px(ctx, x, y, '#f59e0b');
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

// ============================================================================
// 3. Cached 1280×720 Bayer-Dithered Sky, Horizon Volcanic Atolls & Coral Seabed
// ============================================================================

const backdropCache = new Map<SkyMode, HTMLCanvasElement>();

function drawBayerDitherBand(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  height: number,
  colorA: string,
  colorB: string,
  pixelStep = 2
): void {
  for (let y = 0; y < height; y += pixelStep) {
    const ratio = y / Math.max(1, height - pixelStep);
    const by = (y / pixelStep) & 3;
    for (let x = 0; x < HIRES_W; x += pixelStep) {
      const bx = (x / pixelStep) & 3;
      const thresh = BAYER4[by]![bx]! / 16;
      ctx.fillStyle = ratio > thresh ? colorB : colorA;
      ctx.fillRect(x, yStart + y, pixelStep, pixelStep);
    }
  }
}

function drawVolcanicIslandSilhouette(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  width: number,
  peakH: number,
  skyMode: SkyMode,
  seed: number,
  hasTwinPeak: boolean
): void {
  const colDeep = skyMode === 'day' ? '#0f766e' : skyMode === 'sunset' ? '#4a1942' : '#081f38';
  const colMid = skyMode === 'day' ? '#149a89' : skyMode === 'sunset' ? '#6d2552' : '#0d2e4d';
  const colLit = skyMode === 'day' ? '#34d399' : skyMode === 'sunset' ? '#c2415c' : '#164e63';
  const sandCol = skyMode === 'day' ? '#fde68a' : skyMode === 'sunset' ? '#fb923c' : '#164e63';
  const hazeCol =
    skyMode === 'day'
      ? 'rgba(207, 250, 254, 0.35)'
      : skyMode === 'sunset'
        ? 'rgba(253, 186, 116, 0.32)'
        : 'rgba(14, 116, 144, 0.22)';

  for (let dx = 0; dx < width; dx += 2) {
    const u = dx / width;
    // Main volcanic ridge
    let h = Math.sin(u * Math.PI) * peakH;
    // Slight caldera dip near peak or twin volcanic shoulder
    if (hasTwinPeak) {
      h =
        Math.pow(Math.sin(u * Math.PI), 0.85) * peakH * 0.72 +
        Math.exp(-Math.pow((u - 0.34) * 5.2, 2)) * peakH * 0.56 +
        Math.exp(-Math.pow((u - 0.68) * 6.0, 2)) * peakH * 0.4;
    } else {
      h =
        Math.pow(Math.sin(u * Math.PI), 0.9) * peakH * 0.75 +
        Math.exp(-Math.pow((u - 0.45) * 4.5, 2)) * peakH * 0.44;
    }
    const ridgeNoise = (hash2d(dx + seed, 17) - 0.5) * 4;
    const colH = Math.max(0, Math.round(h + ridgeNoise));
    if (colH <= 1) continue;

    const x = Math.round(baseX + dx);
    const topY = Math.round(baseY - colH);
    // Deep emerald/plum mountain body
    rect(ctx, x, topY, 2, colH, colDeep);
    // Mid-slope foliage band
    if (colH > 8) {
      rect(ctx, x, topY + 2, 2, Math.floor(colH * 0.65), colMid);
    }
    // Sunlit left/crest rim
    if (u < 0.54 && colH > 5) {
      rect(ctx, x, topY, 2, Math.min(6, Math.floor(colH * 0.32)), colLit);
    }
    // Tiny distant tropical tree silhouettes along lower shoulders
    if ((u > 0.14 && u < 0.28) || (u > 0.72 && u < 0.86)) {
      if (dx % 12 === 0 && colH > 4) {
        rect(ctx, x, topY - 4, 2, 4, colDeep);
        rect(ctx, x - 3, topY - 6, 8, 2, colDeep);
      }
    }
  }

  // Sandy coral cove shoreline strip & horizon mist
  rect(ctx, baseX + Math.round(width * 0.08), baseY - 3, Math.round(width * 0.84), 3, sandCol);
  rect(ctx, baseX + Math.round(width * 0.04), baseY - 5, Math.round(width * 0.92), 2, hazeCol);
}

function getStaticCoralBackdrop(skyMode: SkyMode): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = backdropCache.get(skyMode);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = HIRES_W;
  canvas.height = HIRES_H;
  const c = canvas.getContext('2d');
  if (!c) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;

  // 1. 6-Band Bayer 4×4 Ordered-Dithered Tropical Sky (y: 0..280)
  const skyColors: readonly string[] =
    skyMode === 'day'
      ? ['#0284c7', '#0ea5e9', '#38bdf8', '#7dd3fc', '#bae6fd', '#e0f7fa']
      : skyMode === 'sunset'
        ? ['#240b36', '#5e174b', '#a81d52', '#e04f3e', '#fb923c', '#fde68a']
        : ['#020617', '#06132d', '#0b2247', '#0f345d', '#11486b', '#155e75'];

  const skyBandH = 48;
  for (let i = 0; i < skyColors.length - 1; i++) {
    drawBayerDitherBand(c, i * skyBandH, skyBandH, skyColors[i]!, skyColors[i + 1]!, 2);
  }
  rect(c, 0, (skyColors.length - 1) * skyBandH, HIRES_W, 48, skyColors[skyColors.length - 1]!);

  // Subtle night Milky Way pearl nebula dust band
  if (skyMode === 'night') {
    for (let i = 0; i < 180; i++) {
      const u = hash2d(i, 71);
      const nx = Math.round(140 + u * 1000);
      const ny = Math.round(170 - u * 135 + (hash2d(i, 73) - 0.5) * 56);
      const nr = 6 + Math.floor(hash2d(i, 79) * 14);
      c.save();
      try {
      c.globalAlpha = 0.045;
      fillPixelEllipse(c, nx, ny, nr, Math.round(nr * 0.55), i % 3 === 0 ? '#67e8f9' : '#c084fc');
      } finally {
        c.restore();
      }
    }
  }

  // 2. Layered Tropical Ocean & Coral Reef Lagoon (y: 274..520) with Bayer dithering!
  const seaColors: readonly string[] =
    skyMode === 'day'
      ? ['#0369a1', '#0284c7', '#06b6d4', '#14b8a6', '#2dd4bf', '#67e8f9']
      : skyMode === 'sunset'
        ? ['#3b154c', '#6b1d57', '#9d2b57', '#186b73', '#1d938f', '#5eead4']
        : ['#041329', '#08203e', '#0a3354', '#0c4a66', '#0e6178', '#117a8c'];

  const seaBands: readonly [number, number, string, string][] = [
    [274, 34, seaColors[0]!, seaColors[1]!],
    [308, 42, seaColors[1]!, seaColors[2]!],
    [350, 48, seaColors[2]!, seaColors[3]!],
    [398, 52, seaColors[3]!, seaColors[4]!],
    [450, 58, seaColors[4]!, seaColors[5]!],
  ];
  for (const [sy, sh, colA, colB] of seaBands) {
    drawBayerDitherBand(c, sy, sh, colA, colB, 2);
  }
  rect(c, 0, 504, HIRES_W, 40, seaColors[5]!);

  // Subtle emerald reef patches under the translucent turquoise lagoon
  const reefPatchCol =
    skyMode === 'day' ? '#0d9488' : skyMode === 'sunset' ? '#0f5c59' : '#083a4f';
  const reefBrightCol =
    skyMode === 'day' ? '#2dd4bf' : skyMode === 'sunset' ? '#247f78' : '#0e586e';
  const reefZones: readonly [number, number, number, number][] = [
    [230, 442, 72, 22],
    [495, 424, 88, 26],
    [710, 434, 82, 24],
    [915, 426, 76, 22],
  ];
  for (const [rx, ry, rrx, rry] of reefZones) {
    c.save();
    try {
    c.globalAlpha = 0.34;
    fillPixelEllipse(c, rx, ry, rrx, rry, reefPatchCol);
    fillPixelEllipse(c, rx - 8, ry - 4, Math.round(rrx * 0.65), Math.round(rry * 0.6), reefBrightCol);
    } finally {
      c.restore();
    }
  }

  // 3. Distant Volcanic Emerald Islands along the horizon (y=286)
  drawVolcanicIslandSilhouette(c, 84, 288, 224, 54, skyMode, 11, false);
  drawVolcanicIslandSilhouette(c, 818, 288, 256, 66, skyMode, 37, true);
  // Tiny far distant islet at center-left
  drawVolcanicIslandSilhouette(c, 424, 286, 88, 18, skyMode, 61, false);

  // Crisp horizon gleam line
  rect(
    c,
    0,
    286,
    HIRES_W,
    2,
    skyMode === 'day'
      ? 'rgba(224, 242, 254, 0.55)'
      : skyMode === 'sunset'
        ? 'rgba(254, 215, 170, 0.55)'
        : 'rgba(103, 232, 249, 0.24)'
  );

  backdropCache.set(skyMode, canvas);
  return canvas;
}

// ============================================================================
// 4. Sculpted Tropical Clouds, Celestial Bodies & Multi-Frame Pixel Seagulls
// ============================================================================

function drawSculptedTropicalCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  skyMode: SkyMode
): void {
  const cTop = skyMode === 'day' ? '#ffffff' : skyMode === 'sunset' ? '#fef3c7' : '#38bdf8';
  const cMid = skyMode === 'day' ? '#f0f9ff' : skyMode === 'sunset' ? '#fdba74' : '#1e4b75';
  const cSh = skyMode === 'day' ? '#bae6fd' : skyMode === 'sunset' ? '#f472b6' : '#0f2c4d';
  const cDeep = skyMode === 'day' ? '#7dd3fc' : skyMode === 'sunset' ? '#9d174d' : '#091b33';
  const alpha = skyMode === 'night' ? 0.36 : skyMode === 'sunset' ? 0.88 : 0.94;

  ctx.save();
  try {
  ctx.globalAlpha = alpha;
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  const s = scale;

  const puffs: readonly [number, number, number, number][] = [
    [-34, 6, 22, 11],
    [-16, -2, 28, 16],
    [8, -6, 30, 18],
    [30, 2, 24, 13],
    [46, 8, 16, 9],
    [-46, 10, 14, 8],
  ];

  // Underside cool shadow base
  for (const [ox, oy, rx, ry] of puffs) {
    fillPixelEllipse(ctx, x0 + ox * s, y0 + (oy + 5) * s, rx * s, ry * 0.72 * s, cDeep);
  }
  // Soft mid-shadow belly
  for (const [ox, oy, rx, ry] of puffs) {
    fillPixelEllipse(ctx, x0 + ox * s, y0 + (oy + 2) * s, rx * s, ry * 0.86 * s, cSh);
  }
  // Fluffy cloud body
  for (const [ox, oy, rx, ry] of puffs) {
    fillPixelEllipse(ctx, x0 + ox * s, y0 + oy * s, rx * s, ry * s, cMid);
  }
  // Bright sunlit top ridges
  for (const [ox, oy, rx, ry] of puffs) {
    fillPixelEllipse(
      ctx,
      x0 + (ox - 2) * s,
      y0 + (oy - 3) * s,
      rx * 0.72 * s,
      ry * 0.54 * s,
      cTop
    );
  }
  } finally {
    ctx.restore();
  }
}

function drawPixelSeagull(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  frame: number,
  dir: number,
  skyMode: SkyMode
): void {
  const gx = Math.round(x);
  const gy = Math.round(y);
  const body = skyMode === 'day' ? '#ffffff' : skyMode === 'sunset' ? '#fef3c7' : '#bae6fd';
  const shade = skyMode === 'day' ? '#cbd5e1' : skyMode === 'sunset' ? '#fca5a5' : '#38bdf8';
  const tip = skyMode === 'day' ? '#334155' : skyMode === 'sunset' ? '#881337' : '#0c4a6e';
  const beak = '#f97316';

  // Body & head
  rect(ctx, gx - 4, gy, 8, 3, body);
  rect(ctx, gx - 3, gy + 2, 6, 1, shade);
  // Head & tiny orange beak facing flight direction
  rect(ctx, gx + (dir > 0 ? 3 : -6), gy - 1, 3, 2, body);
  rect(ctx, gx + (dir > 0 ? 6 : -8), gy, 2, 1, beak);
  // Tail fan
  rect(ctx, gx + (dir > 0 ? -7 : 4), gy + 1, 3, 2, shade);

  // 4-frame smooth crisp pixel wing flap poses
  if (frame === 0) {
    // High upstroke (graceful V)
    drawPixelLine(ctx, gx - 2, gy, gx - 9, gy - 7, body, 2);
    drawPixelLine(ctx, gx + 2, gy, gx + 9, gy - 7, body, 2);
    rect(ctx, gx - 12, gy - 9, 4, 2, tip);
    rect(ctx, gx + 9, gy - 9, 4, 2, tip);
  } else if (frame === 1) {
    // Broad level glide
    rect(ctx, gx - 11, gy - 2, 9, 2, body);
    rect(ctx, gx + 3, gy - 2, 9, 2, body);
    rect(ctx, gx - 10, gy, 7, 1, shade);
    rect(ctx, gx + 4, gy, 7, 1, shade);
    rect(ctx, gx - 14, gy - 1, 4, 2, tip);
    rect(ctx, gx + 11, gy - 1, 4, 2, tip);
  } else if (frame === 2) {
    // Mid downstroke
    drawPixelLine(ctx, gx - 2, gy, gx - 10, gy + 3, body, 2);
    drawPixelLine(ctx, gx + 2, gy, gx + 10, gy + 3, body, 2);
    rect(ctx, gx - 13, gy + 3, 4, 2, tip);
    rect(ctx, gx + 10, gy + 3, 4, 2, tip);
  } else {
    // Deep downstroke
    drawPixelLine(ctx, gx - 2, gy + 1, gx - 8, gy + 6, shade, 2);
    drawPixelLine(ctx, gx + 2, gy + 1, gx + 8, gy + 6, shade, 2);
    rect(ctx, gx - 10, gy + 6, 3, 2, tip);
    rect(ctx, gx + 8, gy + 6, 3, 2, tip);
  }
}

function drawSkyDynamicElements(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode): void {
  // 1. Twinkling pixel stars for night & sunset
  if (skyMode !== 'day') {
    const count = skyMode === 'night' ? 110 : 34;
    for (let i = 0; i < count; i++) {
      const sx = Math.floor(hash2d(i, 19) * HIRES_W);
      const sy = Math.floor(hash2d(i, 41) * (skyMode === 'night' ? 256 : 138));
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (1.5 + (i % 4) * 0.55) + i * 2.1));
      const a = (skyMode === 'night' ? 0.95 : 0.56) * tw;
      const col =
        i % 7 === 0
          ? `rgba(103, 232, 249, ${a.toFixed(2)})`
          : i % 5 === 0
            ? `rgba(254, 240, 138, ${a.toFixed(2)})`
            : `rgba(240, 249, 255, ${a.toFixed(2)})`;
      const sz = i % 9 === 0 ? 3 : 2;
      rect(ctx, sx, sy, sz, sz, col);
      if (i % 13 === 0 && tw > 0.72) {
        rect(ctx, sx - 3, sy, 8, 2, col);
        rect(ctx, sx, sy - 3, 2, 8, col);
      }
    }
  }

  // 2. Crisp Pixel Celestial Body (Sun / Coral Sunset / Cratered Pearl Moon)
  if (skyMode === 'day') {
    const sx = 624;
    const sy = 90;
    drawPixelGlow(ctx, sx, sy, 92, '#fef08a', 0.44, 5);
    fillPixelEllipse(ctx, sx, sy, 28, 28, '#fde047');
    fillPixelEllipse(ctx, sx, sy, 22, 22, '#fef9c3');
    fillPixelEllipse(ctx, sx - 4, sy - 4, 14, 14, '#ffffff');
    // Stepped rotating sunbeams
    for (let r = 0; r < 8; r++) {
      const ang = (r / 8) * Math.PI * 2 + t * 0.14;
      const rx0 = sx + Math.cos(ang) * 34;
      const ry0 = sy + Math.sin(ang) * 34;
      const rx1 = sx + Math.cos(ang) * 44;
      const ry1 = sy + Math.sin(ang) * 44;
      drawPixelLine(ctx, rx0, ry0, rx1, ry1, 'rgba(254, 240, 138, 0.72)', 2);
    }
  } else if (skyMode === 'sunset') {
    const sx = 632;
    const sy = 236;
    drawPixelGlow(ctx, sx, sy, 132, '#fb7185', 0.44, 5);
    drawPixelGlow(ctx, sx, sy, 78, '#fdba74', 0.5, 4);
    fillPixelEllipse(ctx, sx, sy, 36, 36, '#f97316');
    fillPixelEllipse(ctx, sx, sy - 3, 28, 28, '#fbbf24');
    fillPixelEllipse(ctx, sx, sy - 7, 19, 18, '#fef08a');
    // Subtle pixel scanline sunset bands slicing lower disk
    rect(ctx, sx - 36, sy + 12, 72, 3, '#ea580c');
    rect(ctx, sx - 32, sy + 20, 64, 4, '#be185d');
  } else {
    const mx = 608;
    const my = 88;
    drawPixelGlow(ctx, mx, my, 86, '#67e8f9', 0.36, 5);
    drawPixelGlow(ctx, mx, my, 46, '#e0f2fe', 0.42, 3);
    fillPixelEllipse(ctx, mx, my, 24, 24, '#bae6fd');
    fillPixelEllipse(ctx, mx - 2, my - 2, 22, 22, '#f0f9ff');
    fillPixelEllipse(ctx, mx - 5, my - 5, 14, 14, '#ffffff');
    // Pixel moon craters
    fillPixelEllipse(ctx, mx - 7, my - 4, 5, 4, '#bae6fd');
    fillPixelEllipse(ctx, mx + 7, my + 6, 4, 4, '#93c5fd');
    fillPixelEllipse(ctx, mx + 4, my - 8, 3, 2, '#cbd5e1');
  }

  // 3. Drifting 3-Tone Sculpted Tropical Cumulus Clouds
  const clouds: readonly [number, number, number, number][] = [
    [0.06, 62, 1.15, 7.5],
    [0.29, 98, 0.92, 6.0],
    [0.54, 52, 1.25, 8.8],
    [0.77, 110, 0.85, 5.4],
    [0.92, 74, 1.05, 7.0],
  ];
  for (let i = 0; i < clouds.length; i++) {
    const [uX, cy, sc, spd] = clouds[i]!;
    const cx = ((uX * HIRES_W + t * spd) % (HIRES_W + 240)) - 120;
    drawSculptedTropicalCloud(ctx, cx, cy, sc, skyMode);
  }

  // 4. Gliding Multi-Frame White Pixel Seagulls
  const gullCount = skyMode === 'night' ? 3 : 6;
  for (let g = 0; g < gullCount; g++) {
    const dir = g % 2 === 0 ? 1 : -1;
    const speed = 22 + (g % 3) * 9;
    const rawX = hash2d(g, 101) * (HIRES_W + 160) + t * speed * dir;
    const gx = (((rawX % (HIRES_W + 160)) + (HIRES_W + 160)) % (HIRES_W + 160)) - 80;
    const gy = 56 + (g % 4) * 36 + Math.sin(t * 2.1 + g * 1.8) * 10;
    const frame = Math.floor(t * 5.6 + g * 1.7) & 3;
    drawPixelSeagull(ctx, gx, gy, frame, dir, skyMode);
  }
}

// ============================================================================
// 5. Coral Reef Lagoon Details, Leaping Fish, Golden Beach & Driftwood Boardwalk
// ============================================================================

function drawUnderwaterCoralAndFish(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode): void {
  // 1. Sun / Sunset / Moon shimmering reflection column on the lagoon
  const reflX = skyMode === 'sunset' ? 632 : skyMode === 'night' ? 608 : 624;
  const reflCol =
    skyMode === 'day'
      ? 'rgba(255, 255, 255, 0.36)'
      : skyMode === 'sunset'
        ? 'rgba(253, 186, 116, 0.46)'
        : 'rgba(186, 230, 253, 0.34)';
  for (let ry = 290; ry < 454; ry += 8) {
    const spread = 24 + (ry - 290) * 0.48;
    const wave = Math.sin(t * 2.5 + ry * 0.14) * 8;
    rect(ctx, reflX - spread / 2 + wave, ry, spread, 3, reflCol);
    if (ry % 16 === 0) {
      rect(ctx, reflX - spread * 0.25 - wave * 0.5, ry + 3, spread * 0.5, 2, reflCol);
    }
  }

  // 2. Visible Underwater Pixel Coral Fans, Staghorn Corals & Submerged Starfish!
  const coralPink = skyMode === 'night' ? '#9d174d' : '#f472b6';
  const coralPinkHi = skyMode === 'night' ? '#ec4899' : '#fbcfe8';
  const coralOrange = skyMode === 'night' ? '#9a3412' : '#fb923c';
  const coralOrangeHi = skyMode === 'night' ? '#f97316' : '#fed7aa';
  const coralViolet = skyMode === 'night' ? '#5b21b6' : '#a78bfa';
  const coralVioletHi = skyMode === 'night' ? '#8b5cf6' : '#ddd6fe';

  const coralSpots: readonly [number, number, string, string, number][] = [
    [232, 444, coralPink, coralPinkHi, 0],
    [486, 422, coralOrange, coralOrangeHi, 1],
    [548, 452, coralViolet, coralVioletHi, 2],
    [704, 434, coralPink, coralPinkHi, 0],
    [884, 438, coralOrange, coralOrangeHi, 1],
    [946, 418, coralViolet, coralVioletHi, 2],
  ];

  ctx.save();
  try {
  ctx.globalAlpha = skyMode === 'night' ? 0.56 : 0.48;
  for (let i = 0; i < coralSpots.length; i++) {
    const [rx, ry, col, hi, kind] = coralSpots[i]!;
    const sway = Math.round(Math.sin(t * 1.8 + i * 1.4) * 1.5);
    if (kind === 0) {
      // Fanning pixel sea-fan coral
      rect(ctx, rx - 10, ry, 20, 6, col);
      rect(ctx, rx - 8 + sway, ry - 10, 4, 12, col);
      rect(ctx, rx - 2 + sway, ry - 14, 4, 16, col);
      rect(ctx, rx + 4 + sway, ry - 11, 4, 13, col);
      rect(ctx, rx - 12 + sway, ry - 7, 4, 8, hi);
      rect(ctx, rx + 9 + sway, ry - 6, 4, 7, hi);
      rect(ctx, rx - 2 + sway, ry - 15, 4, 3, hi);
    } else if (kind === 1) {
      // Branching staghorn coral cluster
      rect(ctx, rx - 12, ry, 24, 5, col);
      drawPixelLine(ctx, rx - 4, ry, rx - 11 + sway, ry - 13, col, 3);
      drawPixelLine(ctx, rx, ry, rx + sway, ry - 16, col, 3);
      drawPixelLine(ctx, rx + 5, ry, rx + 12 + sway, ry - 11, col, 3);
      rect(ctx, rx - 12 + sway, ry - 14, 3, 3, hi);
      rect(ctx, rx - 1 + sway, ry - 17, 3, 3, hi);
      rect(ctx, rx + 11 + sway, ry - 12, 3, 3, hi);
    } else {
      // Underwater sea-anemone & submerged starfish
      fillPixelEllipse(ctx, rx, ry, 10, 5, col);
      for (let k = -3; k <= 3; k++) {
        rect(ctx, rx + k * 3 + sway, ry - 8 + Math.abs(k), 2, 7, hi);
      }
      // Tiny submerged golden starfish beside it
      rect(ctx, rx + 16, ry + 4, 8, 2, '#fbbf24');
      rect(ctx, rx + 19, ry + 1, 2, 8, '#fbbf24');
    }
  }
  } finally {
    ctx.restore();
  }

  // 3. Shimmering animated pixel wavelets across the lagoon
  const waveHi =
    skyMode === 'day'
      ? 'rgba(240, 253, 250, 0.58)'
      : skyMode === 'sunset'
        ? 'rgba(254, 215, 170, 0.46)'
        : 'rgba(103, 232, 249, 0.42)';
  const waveSh =
    skyMode === 'day'
      ? 'rgba(13, 148, 136, 0.28)'
      : skyMode === 'sunset'
        ? 'rgba(88, 28, 135, 0.22)'
        : 'rgba(8, 47, 73, 0.35)';

  for (let w = 0; w < 38; w++) {
    const wy = 304 + (w % 9) * 20 + Math.floor(w / 19) * 6;
    const baseX = hash2d(w, 137) * HIRES_W;
    const wx = (baseX + Math.sin(t * 1.45 + w * 0.9) * 26 + HIRES_W) % HIRES_W;
    const ww = 22 + (w % 4) * 10;
    rect(ctx, wx + 2, wy + 2, ww, 2, waveSh);
    rect(ctx, wx, wy, ww, 2, waveHi);
    rect(ctx, wx + 4, wy - 2, Math.max(6, ww - 10), 2, waveHi);
  }

  // 4. Leaping Tropical Fish (Clownfish & Royal Blue Tangs) with crisp pixel splash rings!
  const fishArcs = [
    { cx: 528, baseY: 408, period: 4.8, offset: 0.4, body: '#f97316', stripe: '#ffffff', fin: '#ea580c', dir: 1 },
    { cx: 876, baseY: 392, period: 5.6, offset: 2.7, body: '#38bdf8', stripe: '#fde047', fin: '#0284c7', dir: -1 },
    { cx: 236, baseY: 398, period: 6.2, offset: 4.1, body: '#fb7185', stripe: '#fef08a', fin: '#e11d48', dir: 1 },
  ];
  for (const fish of fishArcs) {
    const cyc = ((t + fish.offset) % fish.period) / fish.period;
    if (cyc < 0.28) {
      const p = cyc / 0.28;
      const fx = Math.round(fish.cx + (p - 0.5) * 58 * fish.dir);
      const fy = Math.round(fish.baseY - Math.sin(p * Math.PI) * 38);
      // Crisp pixel outline + tropical clownfish body
      fillPixelEllipse(ctx, fx, fy, 8, 5, '#21130d');
      fillPixelEllipse(ctx, fx, fy, 7, 4, fish.body);
      rect(ctx, fx - 1, fy - 3, 3, 6, fish.stripe);
      // Tail fin
      const tx = fish.dir > 0 ? fx - 9 : fx + 6;
      rect(ctx, tx, fy - 3, 4, 6, fish.fin);
      px(ctx, fish.dir > 0 ? fx + 3 : fx - 4, fy - 1, '#0f172a');
      // Splash ripple ring on takeoff / splashdown
      if (p < 0.24 || p > 0.76) {
        const rx = p < 0.24 ? fish.cx - 28 * fish.dir : fish.cx + 28 * fish.dir;
        const sp = p < 0.24 ? p / 0.24 : (p - 0.76) / 0.24;
        const ringAlpha = (0.78 * (1 - Math.abs(sp - 0.5))).toFixed(2);
        drawPixelEllipseRing(
          ctx,
          rx,
          fish.baseY + 2,
          8 + sp * 12,
          3 + sp * 4,
          2,
          `rgba(240, 253, 250, ${ringAlpha})`
        );
      }
    }
  }
}

function shorelineYHiRes(x: number, tideShift: number): number {
  const u = x / HIRES_W;
  return (
    486 +
    Math.sin(u * Math.PI * 2 + 0.4) * 11 +
    Math.sin(u * Math.PI * 6 + 1.1) * 4 +
    tideShift
  );
}

const beachDuneCache = new Map<SkyMode, HTMLCanvasElement>();

function getStaticBeachDunesLayer(skyMode: SkyMode): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const existing = beachDuneCache.get(skyMode);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = HIRES_W;
  canvas.height = HIRES_H;
  const c = canvas.getContext('2d');
  if (!c) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;

  const sandMain = skyMode === 'day' ? '#fce09b' : skyMode === 'sunset' ? '#ebb486' : '#4a5c73';
  const sandBright = skyMode === 'day' ? '#fef3c7' : skyMode === 'sunset' ? '#f7cfa6' : '#5c6f87';
  const sandDuneSh = skyMode === 'day' ? '#e0b06e' : skyMode === 'sunset' ? '#be7b54' : '#364559';
  const sandDuneDeep = shadeHex(sandDuneSh, -0.14);
  const grainDark = shadeHex(sandMain, -0.14);
  const grainHi = shadeHex(sandBright, 0.24);

  // 1. Organic stepped wavy sand contour fields with 4×4 Bayer-dithered transitions (ZERO straight horizontal cuts!)
  const step = 2;
  for (let x = 0; x < HIRES_W; x += step) {
    const dryY = Math.round(shorelineYHiRes(x, 0) + 18);
    const u = x / HIRES_W;

    // Gentle rolling sunlit beach berm (upper crest & lower wave trough)
    const bermTop =
      522 +
      Math.sin(u * Math.PI * 3.1 + 0.35) * 10 +
      Math.sin(u * Math.PI * 7.2 + 1.4) * 4;
    const bermBot =
      614 +
      Math.sin(u * Math.PI * 2.6 + 1.8) * 14 +
      Math.cos(u * Math.PI * 6.4 + 0.5) * 5;
    // Rolling foreground dune shadow contour
    const duneShTop =
      656 +
      Math.sin(u * Math.PI * 3.4 - 0.6) * 13 +
      Math.cos(u * Math.PI * 8.1 + 0.9) * 5;
    const duneDeepTop = duneShTop + 28 + Math.sin(u * Math.PI * 4.2 + 2.1) * 7;

    const startY = Math.max(480, Math.floor(dryY / step) * step);
    const bx = (x / step) & 3;

    for (let y = startY; y < HIRES_H; y += step) {
      const by = (y / step) & 3;
      const thresh = BAYER4[by]![bx]! / 16;

      let col = sandMain;

      // Upper sunlit sand berm with 14px Bayer-dithered top & 16px Bayer-dithered bottom edges
      if (y >= bermTop - 12 && y <= bermBot + 14) {
        const tTop = Math.max(0, Math.min(1, (y - (bermTop - 12)) / 14));
        const tBot = Math.max(0, Math.min(1, (bermBot + 14 - y) / 16));
        const brightMix = Math.min(tTop, tBot);
        if (brightMix > thresh) {
          col = sandBright;
        }
      }

      // Lower foreground shaded sand dunes with 16px Bayer-dithered transition
      if (y >= duneShTop - 14) {
        const shMix = Math.max(0, Math.min(1, (y - (duneShTop - 14)) / 16));
        if (shMix > thresh) {
          col = sandDuneSh;
        }
      }
      if (y >= duneDeepTop - 10) {
        const deepMix = Math.max(0, Math.min(1, (y - (duneDeepTop - 10)) / 14));
        if (deepMix > thresh) {
          col = sandDuneDeep;
        }
      }

      c.fillStyle = col;
      c.fillRect(x, y, step, step);
    }

    // Subtle sunlit wind-swept dune crest highlight along the rolling berm ridge
    const crestY = Math.round((bermTop + 14) / 2) * 2;
    if ((x & 7) < 6) {
      rect(c, x, crestY, 2, 2, grainHi);
    }
  }

  // 2. Subtle wind-blown sand ripples & sparkling mineral grains
  for (let g = 0; g < 185; g++) {
    const gx = Math.floor(hash2d(g, 401) * HIRES_W);
    const gy = 516 + Math.floor(hash2d(g, 409) * 196);
    if (g % 3 === 0) {
      const len = 10 + (g % 4) * 4;
      rect(c, gx, gy, len, 2, grainDark);
      rect(c, gx + 2, gy - 2, Math.max(4, len - 3), 2, grainHi);
    } else {
      rect(c, gx, gy, 2, 2, g % 2 === 0 ? grainDark : grainHi);
    }
  }

  // 3. Delicate tiny seashells & coral shell shards tucked along the wavy sand ridges
  const tinyShellCols = ['#fbcfe8', '#fef08a', '#bae6fd', '#fed7aa', '#fff1f2'];
  for (let s = 0; s < 26; s++) {
    const sx = 24 + Math.floor(hash2d(s, 701) * (HIRES_W - 48));
    const sy = 514 + Math.floor(hash2d(s, 709) * 192);
    if (sy > 540 && sy < 610 && sx > 210 && sx < 974) continue;
    const sc = tinyShellCols[s % tinyShellCols.length]!;
    const sOut = shadeHex(sc, -0.45);
    if (s % 2 === 0) {
      // Miniature ribbed scallop shell
      rect(c, sx - 3, sy - 1, 7, 4, sOut);
      rect(c, sx - 2, sy - 1, 5, 3, sc);
      rect(c, sx - 1, sy - 2, 3, 2, '#ffffff');
      px(c, sx, sy + 1, sOut);
    } else {
      // Miniature spiral pearl turret shell
      rect(c, sx - 3, sy, 6, 3, sOut);
      rect(c, sx - 2, sy, 4, 2, sc);
      px(c, sx + 2, sy + 1, '#ffffff');
    }
  }

  // 4. Sculpted Coastal Reef Rocks tucked naturally at the beach edges & lagoon margin!
  const reefRocks: ReadonlyArray<readonly [number, number, number, number, string, boolean, boolean, number]> = [
    // Far-left shoreline & foreground edge rocks
    [4, 512, 46, 30, '#857d75', true, true, 13],
    [36, 526, 32, 22, '#968c82', false, true, 21],
    [38, 668, 44, 30, '#78716c', false, false, 33],
    [76, 682, 34, 24, '#8f867d', false, false, 41],
    // Scenic mid-lagoon shoreline reef rock outcrop (between Tiki Bar & Pearl Arch, behind boardwalk)
    [544, 496, 42, 26, '#7a736c', true, true, 53],
    [578, 504, 32, 20, '#8c8379', true, true, 61],
    // Far-right shoreline & foreground edge rocks
    [1220, 528, 48, 30, '#7c756e', true, true, 73],
    [1178, 666, 48, 32, '#736d68', false, false, 83],
    [1218, 680, 36, 24, '#8c847b', false, false, 97],
  ];
  for (const [rx, ry, rw, rh, rCol, mossy, wet, seed] of reefRocks) {
    // Soft grounded sand shadow under each reef rock
    c.save();
    try {
    c.globalAlpha = 0.22;
    rect(c, rx + 4, ry + rh - 2, rw - 6, 4, '#241810');
    } finally {
      c.restore();
    }
    drawGraniteBoulder(c, rx, ry, rw, rh, rCol, mossy, wet, seed, 'summer', skyMode);
  }

  beachDuneCache.set(skyMode, canvas);
  return canvas;
}

function drawBeachSandAndBoardwalk(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode): void {
  const sandWet = skyMode === 'day' ? '#c9935b' : skyMode === 'sunset' ? '#a66444' : '#2c3d52';
  const sandDamp = skyMode === 'day' ? '#e5b878' : skyMode === 'sunset' ? '#c9845d' : '#3a4c63';
  const sandMain = skyMode === 'day' ? '#fce09b' : skyMode === 'sunset' ? '#ebb486' : '#4a5c73';
  const sandBright = skyMode === 'day' ? '#fef3c7' : skyMode === 'sunset' ? '#f7cfa6' : '#5c6f87';

  const tideShift = Math.sin(t * 1.9) * 6;

  // 1. Animated Scalloped Wet-Sand & Damp Shoreline Strip (pixel-stepped columns!)
  for (let x = 0; x < HIRES_W; x += 2) {
    const sy = Math.round(shorelineYHiRes(x, tideShift * 0.45));
    const dryY = Math.round(shorelineYHiRes(x, 0) + 22);
    rect(ctx, x, sy, 2, Math.max(12, dryY - sy), sandWet);
    rect(ctx, x, sy + 10, 2, Math.max(8, dryY - (sy + 10)), sandDamp);
  }

  // Blit cached Bayer-dithered stepped sand dunes, wind ripples, tiny shells & coastal reef rocks!
  const dunes = getStaticBeachDunesLayer(skyMode);
  if (dunes) {
    ctx.drawImage(dunes, 0, 0, HIRES_W, HIRES_H);
  }

  // 2. Rhythmic Curling White Seafoam Lace + Bioluminescent Cyan Night Plankton Tide!
  const foamMain =
    skyMode === 'night'
      ? 'rgba(103, 232, 249, 0.82)'
      : skyMode === 'sunset'
        ? 'rgba(255, 237, 213, 0.88)'
        : 'rgba(255, 255, 255, 0.92)';
  const foamBack =
    skyMode === 'night'
      ? 'rgba(34, 211, 238, 0.5)'
      : skyMode === 'sunset'
        ? 'rgba(253, 186, 116, 0.48)'
        : 'rgba(207, 250, 254, 0.56)';

  for (let x = 0; x < HIRES_W; x += 6) {
    const waveOffset = Math.sin(t * 2.2 + x * 0.024) * 5;
    const fy = Math.round(shorelineYHiRes(x, tideShift * 0.55) + waveOffset);
    // Outer scalloped surf curl
    rect(ctx, x, fy, 8, 4, foamMain);
    rect(ctx, x + 2, fy - 4, 6, 3, foamBack);
    // Secondary trailing lacy tide foam
    const backY = fy - 12 + Math.round(Math.sin(t * 1.7 + x * 0.04) * 3);
    if ((x / 6) % 2 === 0) {
      rect(ctx, x + 1, backY, 6, 2, foamBack);
    }
  }

  // Bioluminescent glowing cyan plankton along the scalloped wet-sand shoreline at night & sunset!
  if (skyMode === 'night' || skyMode === 'sunset') {
    const bioCount = skyMode === 'night' ? 76 : 24;
    const strength = skyMode === 'night' ? 1.0 : 0.46;
    for (let b = 0; b < bioCount; b++) {
      const bx = Math.round(12 + hash2d(b, 263) * (HIRES_W - 24));
      const baseY = shorelineYHiRes(bx, tideShift * 0.45);
      const by = Math.round(baseY + (hash2d(b, 271) - 0.35) * 26);
      const pulse = 0.25 + 0.75 * Math.abs(Math.sin(t * (2.5 + (b % 5) * 0.45) + b * 1.9));
      const a = pulse * strength;
      if (b % 3 === 0) {
        drawPixelGlow(
          ctx,
          bx,
          by,
          skyMode === 'night' ? 16 : 9,
          b % 6 === 0 ? '#67e8f9' : '#22d3ee',
          0.42 * a,
          3
        );
      }
      const sz = b % 4 === 0 ? 4 : 3;
      rect(
        ctx,
        bx - 1,
        by - 1,
        sz,
        sz,
        b % 5 === 0
          ? `rgba(207, 250, 254, ${a.toFixed(2)})`
          : `rgba(34, 211, 238, ${a.toFixed(2)})`
      );
      if (skyMode === 'night' && b % 8 === 0 && pulse > 0.72) {
        drawPixelSparkleHiRes(ctx, bx, by, 4, '#a5f3fc');
      }
    }
  }

  // 3. CONTINUOUS TEXTURED DRIFTWOOD-PLANK BEACH BOARDWALK (x: 216..968, y: 546..604)
  const bwX = 216;
  const bwY = 548;
  const bwW = 752;
  const bwH = 54;
  const plankBase = skyMode === 'night' ? '#526075' : '#c69363';
  const plankOutline = skyMode === 'night' ? '#18212f' : '#3d2210';
  const railTimber = skyMode === 'night' ? '#435066' : '#9c683c';

  // Soft cast drop shadow beneath boardwalk into golden sand
  ctx.save();
  try {
  ctx.globalAlpha = 0.28;
  rect(ctx, bwX - 4, bwY + bwH - 2, bwW + 8, 8, '#1e120a');
  } finally {
    ctx.restore();
  }

  // Horizontal outer timber curbs framing the continuous driftwood walkway
  drawBevelPanel(ctx, bwX - 2, bwY - 4, bwW + 4, 8, railTimber, plankOutline, 2);
  drawBevelPanel(ctx, bwX - 2, bwY + bwH - 4, bwW + 4, 8, railTimber, plankOutline, 2);

  // Continuous beveled vertical driftwood planks with woodgrain & nail heads
  drawWoodPlanks(ctx, bwX, bwY + 2, bwW, bwH - 4, plankBase, plankOutline, true, 16, 47);

  // Organic wind-blown sand drifts hugging corners of the boardwalk for grounded realism
  for (let sd = 0; sd < 10; sd++) {
    const sx = bwX + 26 + sd * 74 + Math.round((hash2d(sd, 521) - 0.5) * 18);
    fillPixelEllipse(ctx, sx, bwY + bwH + 2, 16 + (sd % 3) * 6, 5, sandBright);
    fillPixelEllipse(ctx, sx + 12, bwY - 2, 12 + (sd % 2) * 5, 4, sandMain);
  }

  // Rope-Post Railings along the scenic seaside north border of the boardwalk
  // (Gaps kept clear in front of Tiki Bar x:260..464 and Pearl Arch x:690..844!)
  const ropeSegments: readonly (readonly number[])[] = [
    [224, 260],
    [474, 536, 598, 660],
    [862, 916, 962],
  ];
  const ropeCol = skyMode === 'night' ? '#94a3b8' : '#e6c590';
  const ropeSh = skyMode === 'night' ? '#475569' : '#9c733d';
  const postBase = skyMode === 'night' ? '#475569' : '#8c562c';

  for (const seg of ropeSegments) {
    // Draw sagging catenary hemp ropes first (behind posts)
    for (let i = 0; i < seg.length - 1; i++) {
      const x1 = seg[i]!;
      const x2 = seg[i + 1]!;
      const midX = (x1 + x2) / 2;
      drawPixelQuadCurve(ctx, x1, bwY - 17, midX, bwY - 6, x2, bwY - 17, '#23140e', 4, 14);
      drawPixelQuadCurve(ctx, x1, bwY - 17, midX, bwY - 7, x2, bwY - 17, ropeSh, 2, 14);
      drawPixelQuadCurve(ctx, x1, bwY - 18, midX, bwY - 8, x2, bwY - 18, ropeCol, 2, 14);
    }
    // Weathered wooden bollards with coiled rope collars
    for (const px0 of seg) {
      drawBevelPanel(ctx, px0 - 5, bwY - 26, 10, 28, postBase, '#21130d', 2);
      // Rounded weathered cap
      rect(ctx, px0 - 6, bwY - 28, 12, 4, '#21130d');
      rect(ctx, px0 - 4, bwY - 27, 8, 2, shadeHex(postBase, 0.28));
      // Hemp rope wrap around neck
      rect(ctx, px0 - 6, bwY - 19, 12, 4, ropeSh);
      rect(ctx, px0 - 5, bwY - 19, 10, 2, ropeCol);
    }
  }

  // 4. Scattered Starfish, Colorful Seashells, Spiral Conchs & Smooth Beach Pebbles!
  const shellPalette = ['#f9a8d4', '#fda4af', '#fef08a', '#bae6fd', '#fdba74', '#e9d5ff'];
  for (let s = 0; s < 42; s++) {
    const sx = 36 + Math.floor(hash2d(s, 331) * (HIRES_W - 72));
    const sy = 516 + Math.floor(hash2d(s, 337) * 184);
    // Keep the driftwood boardwalk clean
    if (sy > 538 && sy < 612 && sx > 208 && sx < 976) continue;

    if (s % 6 === 0) {
      // Detailed 5-arm pixel coral starfish!
      const starCol = s % 12 === 0 ? '#fb7185' : '#f97316';
      const starHi = s % 12 === 0 ? '#fecdd3' : '#fed7aa';
      const starOut = '#451a03';
      rect(ctx, sx - 6, sy - 1, 13, 4, starOut);
      rect(ctx, sx - 2, sy - 6, 5, 13, starOut);
      rect(ctx, sx - 5, sy, 11, 2, starCol);
      rect(ctx, sx - 1, sy - 5, 3, 11, starCol);
      rect(ctx, sx - 4, sy + 3, 3, 3, starCol);
      rect(ctx, sx + 2, sy + 3, 3, 3, starCol);
      rect(ctx, sx - 1, sy - 1, 3, 3, starHi);
      px(ctx, sx, sy, '#fef08a');
    } else if (s % 5 === 0) {
      // Smooth speckled tropical beach pebbles
      fillPixelEllipse(ctx, sx, sy, 5, 3, '#475569');
      fillPixelEllipse(ctx, sx, sy, 4, 2, '#94a3b8');
      rect(ctx, sx - 2, sy - 1, 3, 1, '#e2e8f0');
    } else {
      // Scalloped seashell / spiral conch
      const col = shellPalette[s % shellPalette.length]!;
      const sh = shadeHex(col, -0.35);
      rect(ctx, sx - 4, sy - 2, 8, 5, sh);
      rect(ctx, sx - 3, sy - 1, 6, 3, col);
      rect(ctx, sx - 2, sy - 2, 4, 2, '#ffffff');
      px(ctx, sx, sy, sh);
    }
  }
}

// ============================================================================
// 6. Sculpted Native 1280×720 Coconut Palms (Segmented Bark, Coconuts, Feathery Fronds)
// ============================================================================

/** Crisp angled, tapering pointed pixel palm leaflet blade (replaces stiff vertical blocks!) */
function drawAngledPalmLeaflet(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  baseWidth: number,
  outCol: string,
  fillCol: string,
  hiCol?: string
): void {
  const len = Math.hypot(dx, dy);
  const steps = Math.max(3, Math.round(len / 2));
  const droopCurve = Math.max(1.5, len * 0.16);

  // Pass 1: crisp 1px dark silhouette envelope tapering cleanly to a sharp tip
  for (let s = 0; s <= steps; s++) {
    const u = s / steps;
    const x = Math.round(ox + dx * u);
    const y = Math.round(oy + dy * u + u * u * droopCurve);
    const w = Math.max(1, Math.round(baseWidth * (1 - u * 0.85)));
    rect(ctx, x - Math.floor(w / 2) - 1, y - 1, w + 2, 3, outCol);
  }

  // Pass 2: inner colored blade + sunlit ridge along upper base
  for (let s = 0; s <= steps; s++) {
    const u = s / steps;
    const x = Math.round(ox + dx * u);
    const y = Math.round(oy + dy * u + u * u * droopCurve);
    const w = Math.max(1, Math.round(baseWidth * (1 - u * 0.85)));
    rect(ctx, x - Math.floor(w / 2), y, w, 2, fillCol);
    if (hiCol && u < 0.55) {
      rect(ctx, x - Math.floor(w / 2), y, Math.max(1, Math.ceil(w * 0.55)), 1, hiCol);
    }
  }
}

/** Crisp jagged/serrated pixel tropical fern fan at palm roots (ZERO smooth ovals!) */
function drawJaggedTropicalFern(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  scale: number,
  skyMode: SkyMode
): void {
  const out = '#082615';
  const deep = skyMode === 'night' ? '#064e3b' : '#14532d';
  const mid = skyMode === 'night' ? '#059669' : '#16a34a';
  const hi = skyMode === 'night' ? '#34d399' : '#4ade80';

  const blades: readonly { dx: number; dy: number; arch: number; bright: boolean }[] = [
    { dx: -24, dy: -6, arch: -5, bright: false },
    { dx: -18, dy: -16, arch: -6, bright: true },
    { dx: -9, dy: -20, arch: -4, bright: true },
    { dx: 8, dy: -20, arch: -4, bright: true },
    { dx: 18, dy: -15, arch: -6, bright: true },
    { dx: 25, dy: -5, arch: -5, bright: false },
  ];

  for (const bl of blades) {
    const ex = bx + bl.dx * scale;
    const ey = by + bl.dy * scale;
    const mx = bx + bl.dx * 0.52 * scale;
    const my = by + (bl.dy * 0.62 + bl.arch) * scale;
    const segs = 7;

    for (let k = 1; k <= segs; k++) {
      const p = k / segs;
      const inv = 1 - p;
      const lx = Math.round(inv * inv * bx + 2 * inv * p * mx + p * p * ex);
      const ly = Math.round(inv * inv * by + 2 * inv * p * my + p * p * ey);
      // Alternating notched pinnae serrations tapering cleanly to pointed tip
      const notch = Math.max(1, Math.round((1 - p * 0.78) * 5.2 * scale));
      const side = bl.dx < 0 ? -1 : 1;
      const fill = bl.bright ? (p > 0.35 ? mid : deep) : deep;

      // Dark outline + jagged toothed blade cluster
      rect(ctx, lx - 2, ly - notch - 1, 5, notch + 3, out);
      rect(ctx, lx - 1, ly - notch, 3, notch + 1, fill);
      // Outward serrated fern tooth
      if (k >= 2 && k <= segs - 1) {
        rect(ctx, lx + side * 2, ly - Math.max(1, notch - 1), 2, 2, out);
        px(ctx, lx + side * 2, ly - Math.max(1, notch - 1), bl.bright ? hi : mid);
      }
      if (bl.bright && p < 0.75) {
        rect(ctx, lx - 1, ly - notch, 2, 1, hi);
      }
    }
  }
}

function drawCurvedCoconutPalmHiRes(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  height: number,
  lean: number,
  scale: number,
  t: number,
  seed: number,
  skyMode: SkyMode
): void {
  const sway = Math.sin(t * 1.65 + seed) * 5.2 * scale;

  // Dappled swaying palm-frond cast shadow on golden sand
  ctx.save();
  try {
  ctx.globalAlpha = 0.23;
  const shX = Math.round(baseX + lean * 0.34 + sway * 0.35);
  fillPixelEllipse(ctx, shX, baseY + 4, Math.round(35 * scale), Math.round(9 * scale), '#1e120a');
  fillPixelEllipse(ctx, shX - Math.round(18 * scale), baseY + 3, Math.round(14 * scale), Math.round(4 * scale), '#1e120a');
  fillPixelEllipse(ctx, shX + Math.round(19 * scale), baseY + 5, Math.round(15 * scale), Math.round(4 * scale), '#1e120a');
  } finally {
    ctx.restore();
  }

  const hdPalmSz = Math.round(height * 1.48);
  if (drawModularSpriteBottom(ctx, 'props', 'nature_coral_palm', Math.round(baseX + lean * 0.15 + sway * 0.2), baseY + 5, hdPalmSz, hdPalmSz, { flipX: lean < 0 })) {
    return;
  }

  // 1. Smooth curved, tapered, ringed coconut palm trunk (2px vertical precision — zero blocky stair-steps!)
  const barkOut = '#23140e';
  const barkDeep = skyMode === 'night' ? '#33231b' : '#573119';
  const barkMid = skyMode === 'night' ? '#4d372a' : '#8c532b';
  const barkHi = skyMode === 'night' ? '#6c4f3d' : '#c07e48';
  const barkSpec = skyMode === 'night' ? '#876753' : '#e6ae75';

  const ih = Math.max(24, Math.round(height));
  const ringPitch = Math.max(7, Math.round(10.5 * scale));
  let tipX = baseX;
  let tipY = baseY - ih;

  for (let py = 0; py <= ih; py += 2) {
    const u = py / ih;
    const sx = baseX + Math.pow(u, 1.38) * lean + u * u * sway;
    const sy = baseY - py;
    // Gentle root flare at bottom (u < 0.14) tapering smoothly upward to slender crown neck
    const rootFlare = u < 0.15 ? Math.pow((0.15 - u) / 0.15, 2) * 4.5 * scale : 0;
    const ringPhase = (py % ringPitch) / ringPitch;
    // Subtle natural organic ring ridge without blocky overhang
    const ringRidge = ringPhase < 0.24 ? 0.9 * scale : 0;
    const w = Math.max(5, Math.round((13.2 - u * 5.8) * scale + rootFlare + ringRidge));
    const lx = Math.round(sx - w / 2);

    // Crisp outer silhouette outline
    rect(ctx, lx - 2, sy - 2, w + 4, 2, barkOut);

    // Subtle dark palm bark ring crease every ringPitch px
    const isCrease = ringPhase >= 0.82;
    const isRingLit = ringPhase < 0.28;

    if (isCrease) {
      rect(ctx, lx, sy - 2, w, 2, barkOut);
      rect(ctx, lx + 1, sy - 2, Math.max(2, Math.round(w * 0.45)), 1, barkDeep);
    } else {
      // Deep shadow side (right)
      rect(ctx, lx, sy - 2, w, 2, barkDeep);
      // Warm midtone bark cylinder
      const midW = Math.max(2, Math.round(w * 0.72));
      rect(ctx, lx, sy - 2, midW, 2, barkMid);
      // Sunlit left bark curve
      const hiW = Math.max(2, Math.round(w * 0.38));
      rect(ctx, lx + 1, sy - 2, hiW, 2, barkHi);
      // Sunlit upper lip on each bark ring
      if (isRingLit && w >= 6) {
        rect(ctx, lx + 1, sy - 2, Math.max(2, Math.round(w * 0.24)), 2, barkSpec);
      }
    }

    if (py >= ih - 2) {
      tipX = sx;
      tipY = sy - 2;
    }
  }

  // 2. Graceful arching tapered palm fronds with angled pointed pixel leaflets & swaying tips!
  const frondOut = '#082615';
  const frondDeep = skyMode === 'night' ? '#064e3b' : '#14532d';
  const frondMid = skyMode === 'night' ? '#059669' : '#16a34a';
  const frondHi = skyMode === 'night' ? '#10b981' : '#4ade80';
  const frondSpec = skyMode === 'night' ? '#6ee7b7' : '#d9f99d';
  const ribCol = skyMode === 'night' ? '#34d399' : '#bef264';

  const fronds: readonly { dx: number; dy: number; droop: number; lift: number; upper: boolean }[] = [
    { dx: -64, dy: -8, droop: 34, lift: 18, upper: false },
    { dx: -52, dy: -36, droop: 24, lift: 16, upper: true },
    { dx: -22, dy: -52, droop: 14, lift: 12, upper: true },
    { dx: 18, dy: -52, droop: 16, lift: 12, upper: true },
    { dx: 50, dy: -36, droop: 26, lift: 16, upper: true },
    { dx: 64, dy: -10, droop: 34, lift: 18, upper: false },
    { dx: -36, dy: 12, droop: 32, lift: 14, upper: false },
    { dx: 38, dy: 12, droop: 32, lift: 14, upper: false },
  ];

  const drawFrond = (f: number) => {
    const fr = fronds[f]!;
    const dir = fr.dx >= 0 ? 1 : -1;
    const tipSway = Math.sin(t * 2.05 + seed + f * 0.92) * 5.2 * scale;
    const ex = tipX + fr.dx * scale + tipSway;
    const ey = tipY + (fr.dy + fr.droop) * scale + Math.cos(t * 1.7 + f) * 1.6 * scale;
    const mx = tipX + fr.dx * 0.54 * scale + tipSway * 0.45;
    const my = tipY + fr.dy * 0.82 * scale - fr.lift * scale;

    const segs = 13;
    const spinePts: Array<{ x: number; y: number; tx: number; ty: number }> = [];

    for (let k = 0; k <= segs; k++) {
      const p = k / segs;
      const inv = 1 - p;
      const lx = inv * inv * tipX + 2 * inv * p * mx + p * p * ex;
      const ly = inv * inv * tipY + 2 * inv * p * my + p * p * ey;
      // Analytical tangent of quadratic Bézier curve
      const dtx = 2 * inv * (mx - tipX) + 2 * p * (ex - mx);
      const dty = 2 * inv * (my - tipY) + 2 * p * (ey - my);
      const tLen = Math.max(0.001, Math.hypot(dtx, dty));
      spinePts.push({ x: lx, y: ly, tx: dtx / tLen, ty: dty / tLen });
    }

    // Draw angled, gracefully drooping pointed leaflets sweeping along the frond arch!
    for (let k = 1; k <= segs; k++) {
      const p = k / segs;
      const pt = spinePts[k]!;
      // Envelope: longest near middle (p~0.38), gracefully tapering to sharp swaying tip!
      const envelope = Math.sin(Math.pow(p, 0.78) * Math.PI * 0.96);
      const leafLen = Math.max(4, (16.5 * envelope + 2.5 * (1 - p)) * scale);
      const leafW = Math.max(2, (3.6 - p * 1.6) * scale);

      // Lower drooping leaflet angled forward along the frond sweep + gravity
      const lowDx = (pt.tx * 0.58 + dir * 0.22) * leafLen;
      const lowDy = Math.max(0.55, pt.ty * 0.48 + 0.78) * leafLen;
      const lowFill = p < 0.48 ? frondMid : frondDeep;
      const lowHi = fr.upper && p < 0.62 ? frondHi : undefined;
      drawAngledPalmLeaflet(ctx, pt.x, pt.y, lowDx, lowDy, leafW, frondOut, lowFill, lowHi);

      // Sunlit upper feather leaflet fanning slightly upward/outward on top of arch
      if (k >= 2 && k <= segs - 1) {
        const upLen = leafLen * (fr.upper ? 0.62 : 0.46);
        const upDx = (pt.tx * 0.72 + dir * 0.14) * upLen;
        const upDy = (pt.ty * 0.45 - 0.56) * upLen;
        drawAngledPalmLeaflet(
          ctx,
          pt.x,
          pt.y - 1,
          upDx,
          upDy,
          Math.max(1.5, leafW * 0.8),
          frondOut,
          p < 0.55 ? frondHi : frondMid,
          p < 0.45 ? frondSpec : frondHi
        );
      }
    }

    // Crisp tapered sunlit central rachis stem running cleanly to the swaying tip!
    for (let k = 0; k < segs; k++) {
      const a = spinePts[k]!;
      const b = spinePts[k + 1]!;
      const p = k / segs;
      const thick = p < 0.45 ? 3 : p < 0.8 ? 2 : 1;
      drawPixelLine(ctx, a.x, a.y, b.x, b.y, p < 0.68 ? ribCol : frondHi, thick);
    }
  };

  // Back fronds drawn behind coconuts
  drawFrond(0);
  drawFrond(1);
  drawFrond(2);
  drawFrond(3);

  // Woven fibrous palm crown-husk collar anchoring fronds & coconuts naturally
  const colW = Math.max(8, Math.round(13 * scale));
  const colH = Math.max(6, Math.round(9 * scale));
  rect(ctx, Math.round(tipX - colW / 2) - 1, Math.round(tipY - 2), colW + 2, colH + 2, barkOut);
  rect(ctx, Math.round(tipX - colW / 2), Math.round(tipY - 1), colW, colH, barkDeep);
  rect(ctx, Math.round(tipX - colW / 2) + 1, Math.round(tipY), Math.max(3, Math.round(colW * 0.45)), Math.max(2, colH - 2), barkMid);
  rect(ctx, Math.round(tipX - colW / 2) + 2, Math.round(tipY + 1), Math.max(2, Math.round(colW * 0.22)), 2, barkHi);

  // Cluster of 4 shaded ripe brown & emerald coconuts nestled beneath the crown!
  const cocoOut = '#23140e';
  const cocoDeep = skyMode === 'night' ? '#3b2413' : '#592e10';
  const cocoMid = skyMode === 'night' ? '#5c3a21' : '#854d0e';
  const cocoHi = skyMode === 'night' ? '#7c5333' : '#ca8a04';
  const cocoOffsets: readonly [number, number, boolean][] = [
    [-7, 4, false],
    [5, 5, false],
    [-1, 9, true],
    [8, 10, true],
  ];
  for (const [ox, oy, isGreen] of cocoOffsets) {
    const cx0 = tipX + ox * scale;
    const cy0 = tipY + oy * scale;
    const r = Math.max(3, Math.round(5.2 * scale));
    fillPixelEllipse(ctx, cx0, cy0, r + 1, r + 1, cocoOut);
    fillPixelEllipse(ctx, cx0, cy0, r, r, isGreen ? '#15803d' : cocoDeep);
    fillPixelEllipse(ctx, cx0 - 1, cy0 - 1, r - 1, r - 1, isGreen ? '#22c55e' : cocoMid);
    rect(ctx, cx0 - 2, cy0 - 2, 2, 2, isGreen ? '#86efac' : cocoHi);
  }

  // Front fronds arching gracefully forward
  drawFrond(4);
  drawFrond(5);
  drawFrond(6);
  drawFrond(7);

  // 3. Crisp jagged pixel tropical fern leaves & hibiscus blossoms at palm base!
  drawJaggedTropicalFern(ctx, baseX, baseY - 1, scale, skyMode);
  drawPixelHibiscusHiRes(ctx, baseX - 13 * scale, baseY - 6, '#f472b6', '#fbcfe8', 1);
  drawPixelHibiscusHiRes(ctx, baseX + 13 * scale, baseY - 6, '#fb7185', '#fecdd3', 1);
}

// ============================================================================
// 7. Hand-Crafted 1280×720 Landmarks (Sailboat Dock, Tiki Bar, Pearl Shrine, Clipper)
// ============================================================================

/** Landmark #1: 珊瑚帆船码头 (Coral Sailboat Return Dock & Striped Coastal Sloop) */
function drawCoralSailboatDockHiRes(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
): void {
  const bob = Math.round(Math.sin(t * 2.2) * 4.2);
  const bx = 84;
  const by = 442 + bob;

  // Water reflection & rhythmic pixel ripples under coastal sloop
  const ripW = 54 + Math.round(Math.sin(t * 2.8) * 6);
  rect(ctx, bx - ripW, 458, ripW * 2, 3, 'rgba(255, 255, 255, 0.42)');
  rect(ctx, bx - ripW + 14, 464, (ripW - 14) * 2, 2, 'rgba(207, 250, 254, 0.34)');

  // === DETAILED STRIPED-SAIL COASTAL SLOOP ===
  const sailBillow = Math.round(Math.sin(t * 2.4) * 4.5);

  // Wooden mast, cross-boom & stay rigging lines
  drawPixelLine(ctx, bx - 1, by - 88, bx - 46, by - 4, '#475569', 2);
  drawPixelLine(ctx, bx + 2, by - 88, bx + 44, by - 4, '#475569', 2);
  drawBevelPanel(ctx, bx - 3, by - 92, 6, 92, '#854d0e', '#23140e', 1);
  drawBevelPanel(ctx, bx + 2, by - 19, 44, 5, '#78350f', '#23140e', 1);

  // Billowing cream-and-coral striped mainsail (pixel-stepped polygon!)
  const mainSailPts: [number, number][] = [
    [bx + 3, by - 86],
    [bx + 26 + sailBillow * 0.6, by - 58],
    [bx + 44 + sailBillow, by - 20],
    [bx + 3, by - 20],
  ];
  fillPixelPolygon(ctx, mainSailPts, '#334155'); // Crisp outer edge
  const mainInnerPts: [number, number][] = [
    [bx + 5, by - 82],
    [bx + 24 + sailBillow * 0.6, by - 56],
    [bx + 41 + sailBillow, by - 22],
    [bx + 5, by - 22],
  ];
  fillPixelPolygon(ctx, mainInnerPts, '#fffbeb');
  // Sail depth folds & signature coral/aqua resort stripes
  rect(ctx, bx + 5, by - 48, 25 + Math.round(sailBillow * 0.5), 7, '#fb7185');
  rect(ctx, bx + 5, by - 48, 25 + Math.round(sailBillow * 0.5), 2, '#fda4af');
  rect(ctx, bx + 5, by - 35, 32 + Math.round(sailBillow * 0.7), 6, '#38bdf8');
  rect(ctx, bx + 5, by - 35, 32 + Math.round(sailBillow * 0.7), 2, '#bae6fd');
  // Soft shadow crease near mast
  rect(ctx, bx + 5, by - 78, 3, 56, 'rgba(148, 163, 184, 0.32)');

  // Jib sail on bow side
  const jibPts: [number, number][] = [
    [bx - 3, by - 76],
    [bx - 36 + sailBillow * 0.4, by - 16],
    [bx - 3, by - 16],
  ];
  fillPixelPolygon(ctx, jibPts, '#334155');
  fillPixelPolygon(
    ctx,
    [
      [bx - 5, by - 70],
      [bx - 32 + sailBillow * 0.4, by - 18],
      [bx - 5, by - 18],
    ],
    '#fef3c7'
  );
  // Fluttering coral masthead pennant
  const penY = by - 91;
  rect(ctx, bx - 18 - Math.round(sailBillow * 0.4), penY, 16, 5, '#e11d48');
  rect(ctx, bx - 16 - Math.round(sailBillow * 0.4), penY, 12, 2, '#fda4af');

  // Detailed pixel-stepped boat hull with plank seams, mahogany gunwale & brass portholes
  const hullOut: [number, number][] = [
    [bx - 50, by - 6],
    [bx + 50, by - 6],
    [bx + 36, by + 18],
    [bx - 38, by + 18],
  ];
  fillPixelPolygon(ctx, hullOut, '#1e293b');
  const hullIn: [number, number][] = [
    [bx - 46, by - 3],
    [bx + 46, by - 3],
    [bx + 33, by + 14],
    [bx - 35, by + 14],
  ];
  fillPixelPolygon(ctx, hullIn, '#fffbeb');
  // Mahogany gunwale trim
  rect(ctx, bx - 48, by - 6, 96, 5, '#78350f');
  rect(ctx, bx - 46, by - 5, 92, 2, '#d97706');
  // Coral & deep-ocean waterline racing stripes
  rect(ctx, bx - 40, by + 4, 80, 5, '#fb7185');
  rect(ctx, bx - 38, by + 4, 76, 2, '#fecdd3');
  rect(ctx, bx - 36, by + 10, 72, 5, '#0284c7');
  // Brass cabin portholes
  for (const px0 of [bx - 22, bx, bx + 22]) {
    fillPixelEllipse(ctx, px0, by + 1, 4, 4, '#92400e');
    fillPixelEllipse(ctx, px0, by + 1, 3, 3, '#fde047');
    px(ctx, px0 - 1, by, '#ffffff');
  }

  // === BEVELED WOODEN PIER WITH PILINGS, CRATES, LIFEBUOY & HARBOR LANTERN ===
  // Sturdy cedar pilings with barnacle/waterline stains
  for (const px0 of [36, 94, 152, 206]) {
    drawBevelPanel(ctx, px0, 462, 14, 66, '#784828', '#23140e', 2);
    // Waterline algae & barnacle ring
    rect(ctx, px0 + 2, 514, 10, 6, '#0f766e');
    rect(ctx, px0 + 3, 516, 3, 2, '#cbd5e1');
    rect(ctx, px0 + 8, 518, 3, 2, '#cbd5e1');
    // Rounded piling top cap
    drawBevelPanel(ctx, px0 - 2, 456, 18, 8, '#c69363', '#23140e', 2);
  }

  // Main beveled cedar pier deck (x: 26..226, y: 478..518)
  drawWoodPlanks(ctx, 26, 478, 200, 38, '#a86a3a', '#23140e', true, 16, 13);
  // Horizontal pier beam edge
  drawBevelPanel(ctx, 26, 512, 200, 8, '#784828', '#23140e', 2);

  // Wooden coastal cargo crates stacked on left corner of pier
  drawBevelPanel(ctx, 38, 454, 24, 24, '#b87a44', '#23140e', 2);
  drawPixelLine(ctx, 41, 457, 59, 475, '#784828', 2);
  drawPixelLine(ctx, 59, 457, 41, 475, '#784828', 2);
  drawBevelPanel(ctx, 44, 438, 18, 17, '#c98e54', '#23140e', 2);
  rect(ctx, 48, 445, 10, 3, '#784828');

  // Coiled mooring rope & iron cleat tying the sloop to the dock
  drawPixelQuadCurve(ctx, 132, 450, 154, 470, 160, 464, '#d6b478', 3, 12);
  fillPixelEllipse(ctx, 160, 486, 8, 4, '#8c6239');
  fillPixelEllipse(ctx, 160, 485, 6, 3, '#e6c590');
  fillPixelEllipse(ctx, 160, 485, 2, 1, '#5c3419');

  // Crisp pixel red-and-white striped lifebuoy hung on front piling!
  const lbX = 176;
  const lbY = 500;
  drawPixelEllipseRing(ctx, lbX, lbY, 12, 12, 5, '#23140e');
  drawPixelEllipseRing(ctx, lbX, lbY, 11, 11, 4, '#ef4444');
  // 4 crisp white lifebuoy quadrants
  rect(ctx, lbX - 3, lbY - 11, 6, 4, '#ffffff');
  rect(ctx, lbX - 3, lbY + 7, 6, 4, '#ffffff');
  rect(ctx, lbX - 11, lbY - 3, 4, 6, '#ffffff');
  rect(ctx, lbX + 7, lbY - 3, 4, 6, '#ffffff');

  // Warm brass harbor lantern post welcoming island travelers
  drawBevelPanel(ctx, 206, 408, 7, 74, '#6b3e1f', '#23140e', 2);
  drawBevelPanel(ctx, 192, 412, 26, 6, '#854d0e', '#23140e', 2);
  const lSway = Math.round(Math.sin(t * 2.5) * 2);
  rect(ctx, 197, 418, 2, 6, '#23140e');
  drawBevelPanel(ctx, 190 + lSway, 424, 16, 18, '#facc15', '#23140e', 2);
  rect(ctx, 194 + lSway, 428, 8, 10, '#fef9c3');
  rect(ctx, 196 + lSway, 430, 4, 6, '#ffffff');
  // Lantern copper cap
  rect(ctx, 188 + lSway, 421, 20, 4, '#92400e');
  drawPixelGlow(
    ctx,
    198 + lSway,
    433,
    skyMode === 'night' ? 48 : 26,
    '#fde047',
    skyMode === 'night' ? 0.44 : 0.22,
    4
  );

  if (hovered) {
    drawPixelGlow(ctx, 124, 430, 96, '#38bdf8', 0.24, 3);
  }
}

/** Landmark #2: 彩羽椰汁吧 (Layered Thatched Bamboo Tiki Bar + 72×96 Parrot 「彩羽」!) */
function drawCoconutTikiBarHiRes(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
): void {
  const bx = 262;
  const by = 358;

  // Cast warm sand shadow beneath tiki bar
  ctx.save();
  try {
  ctx.globalAlpha = 0.26;
  fillPixelEllipse(ctx, bx + 92, by + 150, 96, 14, '#1e120a');
  } finally {
    ctx.restore();
  }

  // Outer bamboo frame & cozy sunlit interior wall
  drawBevelPanel(ctx, bx + 8, by + 34, 168, 112, '#6b3e1f', '#21130d', 2);

  // Warm illuminated interior bamboo slat backdrop
  const wallCol = skyMode === 'night' ? '#fef08a' : '#fde68a';
  drawBevelPanel(ctx, bx + 18, by + 44, 148, 60, wallCol, '#422006', 2);
  for (let gx = bx + 30; gx < bx + 162; gx += 12) {
    rect(ctx, gx, by + 46, 2, 56, 'rgba(146, 64, 14, 0.22)');
  }

  // Wooden back bar shelf holding bottles, pineapples & coconuts!
  drawBevelPanel(ctx, bx + 24, by + 62, 136, 6, '#92400e', '#23140e', 1);
  const bottleCols = ['#38bdf8', '#f472b6', '#4ade80', '#fb923c', '#facc15', '#a78bfa'];
  for (let i = 0; i < bottleCols.length; i++) {
    const btx = bx + 30 + i * 21;
    // Glass bottle with cork & white highlight
    rect(ctx, btx, by + 48, 9, 14, '#23140e');
    rect(ctx, btx + 1, by + 50, 7, 11, bottleCols[i]!);
    rect(ctx, btx + 2, by + 51, 2, 8, '#ffffff');
    rect(ctx, btx + 2, by + 45, 5, 4, '#23140e');
    rect(ctx, btx + 3, by + 46, 3, 2, '#d6a77a');
  }

  // Warm interior tiki lamp glow
  drawPixelGlow(
    ctx,
    bx + 92,
    by + 80,
    skyMode === 'night' ? 84 : 44,
    '#fbbf24',
    skyMode === 'night' ? 0.36 : 0.16,
    4
  );

  // === EXCLUSIVE NPC #1: 72×96 KOI-DENSITY PARROT BARTENDER 「彩羽」 ===
  // Rendered at exact 1:1 native 1280×720 pixel crispness behind the bamboo bar counter!
  drawNPC_ParrotBartenderHiRes(ctx, bx + 92, by + 114, t);

  // Thick structural corner bamboo wall poles with hemp twine lashings
  for (const poleX of [bx + 8, bx + 164]) {
    drawBevelPanel(ctx, poleX, by + 34, 12, 112, '#ca8a04', '#23140e', 2);
    rect(ctx, poleX + 3, by + 36, 3, 108, '#fde047');
    for (let ny = by + 50; ny < by + 140; ny += 24) {
      rect(ctx, poleX, ny, 12, 3, '#713f12');
      rect(ctx, poleX + 1, ny + 3, 10, 2, '#fef08a');
    }
    // Crossed hemp lashings near eaves
    drawPixelLine(ctx, poleX - 2, by + 40, poleX + 13, by + 50, '#d6b478', 2);
    drawPixelLine(ctx, poleX + 13, by + 40, poleX - 2, by + 50, '#d6b478', 2);
  }

  // === WOVEN BAMBOO BAR COUNTER FRONT ===
  drawBevelPanel(ctx, bx + 8, by + 100, 168, 46, '#854d0e', '#23140e', 2);
  // Individual vertical bamboo culms with node rings & specular highlights
  for (let sx = bx + 14; sx < bx + 168; sx += 10) {
    rect(ctx, sx, by + 104, 8, 38, '#a16207');
    rect(ctx, sx + 1, by + 104, 4, 38, '#eab308');
    rect(ctx, sx + 2, by + 104, 2, 38, '#fef08a');
    rect(ctx, sx, by + 122, 8, 2, '#713f12'); // node ring
    rect(ctx, sx + 8, by + 104, 2, 38, '#422006');
  }
  // Horizontal woven hemp twine straps across bamboo counter
  rect(ctx, bx + 10, by + 112, 164, 4, '#d6b478');
  rect(ctx, bx + 10, by + 115, 164, 2, '#784828');
  rect(ctx, bx + 10, by + 132, 164, 4, '#d6b478');
  rect(ctx, bx + 10, by + 135, 164, 2, '#784828');

  // Polished tropical hardwood bar counter top
  drawBevelPanel(ctx, bx + 2, by + 94, 180, 10, '#b45309', '#23140e', 2);
  rect(ctx, bx + 6, by + 96, 172, 2, '#fbbf24');

  // Fresh green & brown coconuts with striped straws, paper umbrella & golden pineapple!
  // Green coconut #1
  fillPixelEllipse(ctx, bx + 32, by + 88, 9, 8, '#23140e');
  fillPixelEllipse(ctx, bx + 32, by + 88, 7, 6, '#15803d');
  fillPixelEllipse(ctx, bx + 30, by + 86, 4, 3, '#4ade80');
  drawPixelLine(ctx, bx + 34, by + 84, bx + 39, by + 74, '#fb7185', 2);
  px(ctx, bx + 36, by + 79, '#ffffff');
  // Brown coconut #2 with mini cocktail umbrella
  fillPixelEllipse(ctx, bx + 54, by + 89, 8, 7, '#23140e');
  fillPixelEllipse(ctx, bx + 54, by + 89, 6, 5, '#713f12');
  fillPixelEllipse(ctx, bx + 52, by + 87, 3, 2, '#ca8a04');
  drawPixelLine(ctx, bx + 56, by + 85, bx + 60, by + 75, '#38bdf8', 2);
  fillPixelPolygon(
    ctx,
    [
      [bx + 54, by + 75],
      [bx + 67, by + 77],
      [bx + 61, by + 70],
    ],
    '#f472b6'
  );
  // Golden tropical pineapple on right of bar
  fillPixelEllipse(ctx, bx + 144, by + 86, 9, 10, '#23140e');
  fillPixelEllipse(ctx, bx + 144, by + 86, 7, 8, '#eab308');
  rect(ctx, bx + 141, by + 83, 2, 2, '#ca8a04');
  rect(ctx, bx + 145, by + 87, 2, 2, '#ca8a04');
  rect(ctx, bx + 140, by + 81, 3, 3, '#fef08a');
  // Spiky green pineapple crown
  drawPixelLine(ctx, bx + 144, by + 77, bx + 138, by + 69, '#16a34a', 2);
  drawPixelLine(ctx, bx + 144, by + 77, bx + 144, by + 66, '#22c55e', 2);
  drawPixelLine(ctx, bx + 144, by + 77, bx + 150, by + 69, '#16a34a', 2);

  // === LAYERED WOVEN GOLDEN PALM-THATCH ROOF WITH OVERHANGING STRAW FRINGE ===
  // Crossed bamboo apex rafters poking above thatch peak
  drawPixelLine(ctx, bx + 78, by - 26, bx + 106, by - 4, '#78350f', 4);
  drawPixelLine(ctx, bx + 106, by - 26, bx + 78, by - 4, '#78350f', 4);

  // 4 layered overlapping golden thatch courses (crisp pixel roof silhouette!)
  const roofTiers: readonly { y: number; halfW: number; h: number }[] = [
    { y: by - 16, halfW: 38, h: 14 },
    { y: by - 4, halfW: 66, h: 16 },
    { y: by + 10, halfW: 92, h: 16 },
    { y: by + 24, halfW: 112, h: 18 },
  ];
  const rCenterX = bx + 92;

  for (let ti = 0; ti < roofTiers.length; ti++) {
    const tier = roofTiers[ti]!;
    const lx = rCenterX - tier.halfW;
    const w = tier.halfW * 2;
    // Crisp dark eaves shadow lip
    rect(ctx, lx - 2, tier.y - 2, w + 4, tier.h + 4, '#291508');
    // Individual vertical golden straw thatch tufts across the course!
    for (let tx = lx; tx < lx + w; tx += 8) {
      const tw = Math.min(7, lx + w - tx);
      const hVal = hash2d(tx, ti * 13 + 7);
      const base = hVal > 0.65 ? '#eab308' : hVal > 0.3 ? '#ca8a04' : '#a16207';
      const hi = shadeHex(base, 0.28);
      const sh = shadeHex(base, -0.32);
      const overhang = (Math.floor(tx / 8) + ti) % 2 === 0 ? 4 : 1;

      rect(ctx, tx, tier.y, tw, tier.h + overhang, base);
      rect(ctx, tx + 1, tier.y, Math.max(2, tw - 3), 4, hi);
      rect(ctx, tx + 2, tier.y + 4, 2, tier.h - 4, '#fef08a');
      rect(ctx, tx + tw - 1, tier.y, 2, tier.h + overhang, sh);
      // Scalloped fringe bottom shadow tip
      rect(ctx, tx, tier.y + tier.h + overhang, tw, 2, '#422006');
    }
  }

  // Carved Surfboard-Style Tiki Sign on Roof Front + Hibiscus Accents!
  drawBevelPanel(ctx, bx + 52, by + 4, 80, 22, '#0f766e', '#134e4a', 2);
  rect(ctx, bx + 58, by + 10, 68, 10, '#115e59');
  // Pixel carved emblem lettering & wave motifs
  rect(ctx, bx + 64, by + 13, 14, 4, '#fef08a');
  rect(ctx, bx + 84, by + 13, 18, 4, '#fde047');
  rect(ctx, bx + 108, by + 13, 12, 4, '#fef08a');
  drawPixelHibiscusHiRes(ctx, bx + 50, by + 14, '#f472b6', '#fbcfe8', 1);
  drawPixelHibiscusHiRes(ctx, bx + 134, by + 14, '#fb923c', '#fed7aa', 1);

  // Warm Glowing Colorful Tropical Fairy Bulbs strung under the thatched eaves!
  const fairyBulbs: readonly [string, string][] = [
    ['#f43f5e', '#fecdd3'],
    ['#06b6d4', '#cffafe'],
    ['#f59e0b', '#fef08a'],
    ['#ec4899', '#fbcfe8'],
    ['#10b981', '#a7f3d0'],
    ['#fb923c', '#ffedd5'],
  ];
  drawPixelQuadCurve(ctx, bx - 10, by + 42, bx + 92, by + 50, bx + 194, by + 42, '#291508', 2, 18);
  for (let i = 0; i < fairyBulbs.length; i++) {
    const [baseC, coreC] = fairyBulbs[i]!;
    const lx = bx + 6 + i * 34;
    const sw = Math.round(Math.sin(t * 2.8 + i * 1.1) * 2.5);
    rect(ctx, lx, by + 43, 2, 7, '#291508');
    drawBevelPanel(ctx, lx - 5 + sw, by + 49, 12, 13, baseC, '#21130d', 2);
    rect(ctx, lx - 2 + sw, by + 52, 6, 6, coreC);
    rect(ctx, lx - 1 + sw, by + 53, 3, 3, '#ffffff');
    drawPixelGlow(
      ctx,
      lx + 1 + sw,
      by + 55,
      skyMode === 'night' ? 32 : 18,
      baseC,
      skyMode === 'night' ? 0.42 : 0.22,
      3
    );
  }

  // Side woven bamboo cocktail table with chilled coconut drink (world x: 226, y: 248 → hiRes x: 452, y: 496)
  drawBevelPanel(ctx, 446, 496, 26, 28, '#854d0e', '#23140e', 2);
  rect(ctx, 452, 498, 4, 24, '#ca8a04');
  rect(ctx, 462, 498, 4, 24, '#ca8a04');
  drawBevelPanel(ctx, 440, 488, 38, 10, '#a16207', '#23140e', 2);
  rect(ctx, 444, 490, 30, 2, '#fde047');
  // Chilled coconut on side table
  fillPixelEllipse(ctx, 459, 482, 7, 6, '#23140e');
  fillPixelEllipse(ctx, 459, 482, 5, 5, '#16a34a');
  rect(ctx, 456, 479, 3, 2, '#86efac');
  drawPixelLine(ctx, 461, 478, 465, 470, '#f472b6', 2);

  if (hovered) {
    drawPixelGlow(ctx, bx + 92, by + 72, 104, '#fb923c', 0.24, 3);
  }
}

let pearlClamFanCache: HTMLCanvasElement | null = null;

/** Offscreen-cached sculpted fluted iridescent scallop-shell fan arch (2px pixel crispness, ZERO circular blobs!) */
function getPearlClamFanSprite(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (pearlClamFanCache) return pearlClamFanCache;

  const w = 186;
  const h = 114;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  if (!c) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;

  const ox = Math.floor(w / 2); // 93
  const oy = h - 12; // 102 (springing line of arch)
  const lobes = 9;
  const step = 2;

  const insideMask = (
    px0: number,
    py0: number
  ): { inShell: boolean; normR: number; flutePhase: number; ribIdx: number; angFrac: number } => {
    const dx = px0 - ox;
    const dy = py0 - oy;
    if (dy > 4) return { inShell: false, normR: 0, flutePhase: 0, ribIdx: 0, angFrac: 0 };

    const rxIn = 44;
    const ryIn = 46;
    const rInEll = Math.hypot(dx / rxIn, dy / ryIn);
    if (rInEll < 1.0) return { inShell: false, normR: 0, flutePhase: 0, ribIdx: 0, angFrac: 0 };

    // Angle along upper semicircle: 0 = left springing, 0.5 = crown apex, 1 = right springing
    const ang = Math.atan2(dy, dx);
    const angFrac = Math.max(0, Math.min(1, (ang + Math.PI) / Math.PI));

    // 9 fluted scallop lobes fanning symmetrically with an elevated keystone crown
    const lobeCoord = angFrac * lobes;
    const ribIdx = Math.min(lobes - 1, Math.floor(lobeCoord));
    const localU = lobeCoord - ribIdx;
    const scallopWave = Math.sin(localU * Math.PI);
    const crownBoost = Math.pow(Math.sin(angFrac * Math.PI), 2) * 8;

    const rxOut = 72 + scallopWave * 10 + crownBoost * 0.4;
    const ryOut = 72 + scallopWave * 10 + crownBoost;
    const rOutEll = Math.hypot(dx / rxOut, dy / ryOut);

    if (rOutEll > 1.0) return { inShell: false, normR: 0, flutePhase: 0, ribIdx, angFrac };

    const rActual = Math.hypot(dx, dy);
    const dirX = dx / Math.max(0.001, rActual);
    const dirY = dy / Math.max(0.001, rActual);
    const innerDist = 1 / Math.hypot(dirX / rxIn, dirY / ryIn);
    const outerDist = 1 / Math.hypot(dirX / rxOut, dirY / ryOut);
    const normR = Math.max(0, Math.min(1, (rActual - innerDist) / Math.max(1, outerDist - innerDist)));

    return { inShell: true, normR, flutePhase: localU, ribIdx, angFrac };
  };

  // Pass 1: crisp dark plum-rose pixel outline around entire scalloped shell fan
  for (let y = 2; y < h - 2; y += step) {
    for (let x = 2; x < w - 2; x += step) {
      const m = insideMask(x, y);
      if (m.inShell) continue;
      if (
        insideMask(x - step, y).inShell ||
        insideMask(x + step, y).inShell ||
        insideMask(x, y - step).inShell ||
        insideMask(x, y + step).inShell
      ) {
        rect(c, x, y, step, step, '#500724');
      }
    }
  }

  // Pass 2: pearlescent rose → lavender → cream → aqua radial flute shading + concentric growth ridges!
  for (let y = 2; y < h - 2; y += step) {
    for (let x = 2; x < w - 2; x += step) {
      const m = insideMask(x, y);
      if (!m.inShell) continue;

      const { normR, flutePhase, ribIdx, angFrac } = m;
      const bx = (x / step) & 3;
      const by = (y / step) & 3;
      const bayer = BAYER4[by]![bx]! / 16;

      const ribHeight = Math.sin(flutePhase * Math.PI);
      const lightShift = Math.sin(Math.max(0, Math.min(1, flutePhase - 0.12)) * Math.PI);
      const growthBand = Math.sin(normR * Math.PI * 5.0) * 0.08;

      let col: string;
      if (normR < 0.14) {
        // Sculpted gilded rose-gold & pearl inner arch molding rim
        col = normR < 0.06 ? '#be185d' : (x + y) % 8 === 0 ? '#fef9c3' : '#fde68a';
      } else if (flutePhase < 0.11 || flutePhase > 0.89) {
        // Deep carved radial flute valley groove
        col = normR > 0.72 ? '#9d174d' : '#be185d';
      } else if (normR > 0.87) {
        // Sunlit fluted scalloped lip edge
        col = ribHeight > 0.6 ? '#fff1f2' : '#f9a8d4';
      } else {
        // Iridescent rose-lavender-cream-aqua pearlescent shading along each fluted rib
        const lum =
          lightShift * 0.68 +
          (1 - normR) * 0.24 +
          growthBand +
          (angFrac < 0.55 ? 0.06 : -0.05);
        const altIridescent = ribIdx % 3;
        if (lum > 0.82 + bayer * 0.08) {
          col = '#ffffff';
        } else if (lum > 0.68 + bayer * 0.1) {
          col = altIridescent === 0 ? '#fff1f2' : altIridescent === 1 ? '#fef9c3' : '#ecfeff';
        } else if (lum > 0.54 + bayer * 0.12) {
          col = altIridescent === 0 ? '#fbcfe8' : altIridescent === 1 ? '#f3e8ff' : '#cffafe';
        } else if (lum > 0.38 + bayer * 0.12) {
          col = altIridescent === 1 ? '#e9d5ff' : '#f9a8d4';
        } else if (lum > 0.24) {
          col = '#f472b6';
        } else {
          col = '#db2777';
        }
      }

      rect(c, x, y, step, step, col);
    }
  }

  // Pass 3: Delicate embossed pearl bead studs seated along the inner gilded arch rim!
  for (let b = 0; b <= 8; b++) {
    const a = Math.PI + (b / 8) * Math.PI;
    const px0 = Math.round(ox + Math.cos(a) * 47);
    const py0 = Math.round(oy + Math.sin(a) * 49);
    rect(c, px0 - 2, py0 - 2, 5, 5, '#831843');
    rect(c, px0 - 1, py0 - 1, 3, 3, '#fdf2f8');
    px(c, px0 - 1, py0 - 1, '#ffffff');
  }

  pearlClamFanCache = canvas;
  return canvas;
}

/** Sculpted Golden Sea-Star Crown Crest perched atop the Pearl Clam Arch keystone */
function drawGoldenSeaStarCrestHiRes(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const out = '#451a03';
  const darkGold = '#b45309';
  const midGold = '#f59e0b';
  const hiGold = '#fde047';
  const spec = '#fef9c3';

  // Flanking ornamental pearl beads on either side of the crown base
  for (const side of [-1, 1]) {
    rect(ctx, x + side * 14 - 3, y + 4, 6, 6, '#500724');
    rect(ctx, x + side * 14 - 2, y + 5, 4, 4, '#fbcfe8');
    px(ctx, x + side * 14 - 1, y + 5, '#ffffff');
  }

  // 5-pointed sculpted golden sea-star crown silhouette (crisp pixel outline)
  rect(ctx, x - 3, y - 13, 7, 12, out);
  rect(ctx, x - 2, y - 16, 5, 4, out);
  rect(ctx, x - 14, y - 4, 29, 7, out);
  rect(ctx, x - 11, y - 6, 23, 5, out);
  rect(ctx, x - 10, y + 2, 8, 9, out);
  rect(ctx, x + 3, y + 2, 8, 9, out);
  rect(ctx, x - 6, y + 1, 13, 6, out);

  // Burnished gold body fill
  rect(ctx, x - 2, y - 12, 5, 11, midGold);
  rect(ctx, x - 1, y - 14, 3, 4, hiGold);
  rect(ctx, x - 12, y - 3, 25, 5, midGold);
  rect(ctx, x - 10, y - 4, 21, 3, hiGold);
  rect(ctx, x - 8, y + 2, 6, 7, darkGold);
  rect(ctx, x + 3, y + 2, 6, 7, darkGold);
  rect(ctx, x - 7, y + 2, 5, 5, midGold);
  rect(ctx, x + 3, y + 2, 5, 5, midGold);
  rect(ctx, x - 5, y - 2, 11, 7, midGold);
  // Sunlit top-left specular bevels on crown arms
  rect(ctx, x - 1, y - 13, 2, 6, spec);
  rect(ctx, x - 11, y - 3, 7, 2, spec);
  rect(ctx, x + 4, y - 3, 6, 2, hiGold);

  // Gleaming turquoise-pearl cabochon gem set in center of sea-star crown
  rect(ctx, x - 3, y - 2, 7, 7, '#831843');
  rect(ctx, x - 2, y - 1, 5, 5, '#22d3ee');
  rect(ctx, x - 2, y - 1, 3, 3, '#a5f3fc');
  px(ctx, x - 1, y - 1, '#ffffff');
}

/** Landmark #4: 巨型珍珠贝壳拱门 (Sculpted Fluted Scallop-Shell Arch, Coral Pillars, Sea-Star Crown & Floating Pearl) */
function drawPearlClamArchHiRes(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean,
  pearlGlowElapsedSec: number | null
): void {
  const cx = 768;
  const baseY = 512;
  const isBursting =
    pearlGlowElapsedSec !== null && pearlGlowElapsedSec >= 0 && pearlGlowElapsedSec < 2.2;
  const burstBoost = isBursting ? 1 - (pearlGlowElapsedSec ?? 0) / 2.2 : 0;
  const pulse = 0.88 + 0.12 * Math.sin(t * 2.8);

  // Soft ground shadow under coral plinth
  ctx.save();
  try {
  ctx.globalAlpha = 0.25;
  fillPixelEllipse(ctx, cx, baseY + 4, 78, 12, '#1e120a');
  } finally {
    ctx.restore();
  }

  // Radiant rose-pearl ambient aura
  drawPixelGlow(
    ctx,
    cx,
    baseY - 92,
    (isBursting ? 116 : skyMode === 'night' ? 88 : 58) * pulse,
    '#f472b6',
    (isBursting ? 0.44 : skyMode === 'night' ? 0.34 : 0.18) + burstBoost * 0.2,
    5
  );

  // Sculpted coral-reef limestone & rose-marble plinth steps
  drawBevelPanel(ctx, cx - 72, baseY - 12, 144, 14, '#cbd5e1', '#334155', 2);
  rect(ctx, cx - 66, baseY - 10, 132, 3, '#ffffff');
  drawBevelPanel(ctx, cx - 60, baseY - 24, 120, 13, '#fbcfe8', '#500724', 2);
  rect(ctx, cx - 54, baseY - 22, 108, 3, '#fff1f2');
  rect(ctx, cx - 22, baseY - 22, 2, 10, '#be185d');
  rect(ctx, cx + 20, baseY - 22, 2, 10, '#be185d');

  // Sculpted Fluted Iridescent Scallop-Shell Fan Arch (carved radial ribs, rose-lavender-cream-aqua nacre!)
  const fanSprite = getPearlClamFanSprite();
  if (fanSprite) {
    ctx.drawImage(fanSprite, cx - Math.floor(fanSprite.width / 2), baseY - 190);
  }

  // Sculpted Fluted Coral Shrine Pillars with Molded Pedestals & Flared Volute Capitals
  for (const side of [-1, 1]) {
    const px0 = side < 0 ? cx - 66 : cx + 44;
    // Lower tiered coral pedestal plinth
    drawBevelPanel(ctx, px0 - 4, baseY - 29, 30, 9, '#f9a8d4', '#500724', 2);
    rect(ctx, px0 - 2, baseY - 27, 26, 2, '#fff1f2');
    // Main deeply fluted coral-rose column shaft
    drawBevelPanel(ctx, px0, baseY - 90, 22, 63, '#f472b6', '#500724', 2);
    // Crisp 4-flute vertical carved relief (sunlit cream → lavender → shadow rose)
    rect(ctx, px0 + 3, baseY - 87, 3, 57, '#fff1f2');
    rect(ctx, px0 + 6, baseY - 87, 2, 57, '#be185d');
    rect(ctx, px0 + 8, baseY - 87, 4, 57, '#f3e8ff');
    rect(ctx, px0 + 12, baseY - 87, 2, 57, '#be185d');
    rect(ctx, px0 + 14, baseY - 87, 4, 57, '#fbcfe8');
    rect(ctx, px0 + 18, baseY - 87, 2, 57, '#9d174d');
    // Ornate golden necking collar ring
    rect(ctx, px0 - 1, baseY - 86, 24, 4, '#500724');
    rect(ctx, px0, baseY - 85, 22, 2, '#fde047');
    // Flared sculpted shell-scroll plinth capital supporting the clam arch springing!
    drawBevelPanel(ctx, px0 - 5, baseY - 97, 32, 10, '#fbcfe8', '#500724', 2);
    rect(ctx, px0 - 3, baseY - 95, 28, 3, '#ffffff');
    // Scroll volute accents at capital corners
    rect(ctx, px0 - 6, baseY - 93, 5, 5, '#500724');
    rect(ctx, px0 - 5, baseY - 92, 3, 3, '#f3e8ff');
    rect(ctx, px0 + 23, baseY - 93, 5, 5, '#500724');
    rect(ctx, px0 + 24, baseY - 92, 3, 3, '#f3e8ff');
    // Tiny pearl cabochon centered on capital
    rect(ctx, px0 + 9, baseY - 93, 4, 4, '#cffafe');
    px(ctx, px0 + 10, baseY - 93, '#ffffff');
  }

  // Golden Sea-Star Crown Crest crowning the apex of the fluted scallop arch!
  drawGoldenSeaStarCrestHiRes(ctx, cx, baseY - 180);

  // Glowing sea-anemones & branching coral tufts sprouting around plinth!
  const anSway = Math.round(Math.sin(t * 2.6) * 2);
  // Left coral & pink anemone
  drawPixelLine(ctx, cx - 72, baseY - 12, cx - 80 + anSway, baseY - 38, '#fb7185', 4);
  drawPixelLine(ctx, cx - 76, baseY - 24, cx - 88 + anSway, baseY - 32, '#fda4af', 3);
  drawPixelLine(ctx, cx - 72, baseY - 22, cx - 64 + anSway, baseY - 34, '#f43f5e', 3);
  fillPixelEllipse(ctx, cx - 60, baseY - 14, 10, 6, '#ec4899');
  rect(ctx, cx - 66 + anSway, baseY - 22, 3, 7, '#fbcfe8');
  rect(ctx, cx - 60 + anSway, baseY - 24, 3, 9, '#fef08a');
  rect(ctx, cx - 54 + anSway, baseY - 22, 3, 7, '#fbcfe8');
  // Right turquoise coral & glowing aqua anemone
  drawPixelLine(ctx, cx + 72, baseY - 12, cx + 80 - anSway, baseY - 38, '#06b6d4', 4);
  drawPixelLine(ctx, cx + 76, baseY - 24, cx + 88 - anSway, baseY - 32, '#67e8f9', 3);
  drawPixelLine(ctx, cx + 72, baseY - 22, cx + 64 - anSway, baseY - 34, '#0891b2', 3);
  fillPixelEllipse(ctx, cx + 60, baseY - 14, 10, 6, '#0ea5e9');
  rect(ctx, cx + 54 - anSway, baseY - 22, 3, 7, '#a5f3fc');
  rect(ctx, cx + 60 - anSway, baseY - 24, 3, 9, '#fef08a');
  rect(ctx, cx + 66 - anSway, baseY - 22, 3, 7, '#a5f3fc');

  // === SOFTLY GLOWING SUSPENDED CENTRAL STARLIGHT PEARL ===
  const pearlY = Math.round(baseY - 92 + Math.sin(t * 2.4) * 5.5);
  // Delicate golden filigree light-thread suspending the pearl from the inner arch keystone
  for (let ty = baseY - 134; ty < pearlY - 21; ty += 4) {
    rect(ctx, cx - 1, ty, 2, 2, ty % 8 === 0 ? '#fef9c3' : '#fde047');
  }
  drawPixelGlow(
    ctx,
    cx,
    pearlY,
    (isBursting ? 64 : 42) * pulse,
    '#fef08a',
    (isBursting ? 0.56 : 0.36) + burstBoost * 0.22,
    4
  );

  // Expanding prism resonance ring when awakened
  if (isBursting) {
    const ringR = Math.round(24 + (1 - burstBoost) * 62);
    drawPixelEllipseRing(
      ctx,
      cx,
      pearlY,
      ringR,
      ringR,
      3,
      `rgba(254, 240, 138, ${(burstBoost * 0.85).toFixed(2)})`
    );
  }

  // 5-tone iridescent pixel pearl sphere with gilded pearl crown cap
  rect(ctx, cx - 4, pearlY - 23, 9, 4, '#500724');
  rect(ctx, cx - 3, pearlY - 22, 7, 2, '#facc15');
  fillPixelEllipse(ctx, cx, pearlY, 20, 20, '#831843');
  fillPixelEllipse(ctx, cx, pearlY, 17, 17, '#f9a8d4');
  fillPixelEllipse(ctx, cx - 1, pearlY - 1, 15, 15, '#fdf2f8');
  fillPixelEllipse(ctx, cx + 4, pearlY + 5, 9, 8, '#cffafe'); // aqua bottom reflection
  fillPixelEllipse(ctx, cx - 5, pearlY - 5, 7, 6, '#ffffff'); // crisp nacre highlight
  rect(ctx, cx - 8, pearlY - 8, 4, 4, '#ffffff');

  // Orbiting golden & cyan prism sparkles around the starlight pearl!
  const dustCount = isBursting ? 14 : 7;
  for (let d = 0; d < dustCount; d++) {
    const a = t * (isBursting ? 2.6 : 1.15) + (d / dustCount) * Math.PI * 2;
    const rad = isBursting ? 42 + burstBoost * 34 : 36 + (d % 2) * 16;
    const dx = cx + Math.cos(a) * rad;
    const dy = pearlY + Math.sin(a) * (rad * 0.72);
    const col = d % 3 === 0 ? '#fde047' : d % 3 === 1 ? '#67e8f9' : '#f9a8d4';
    drawPixelSparkleHiRes(ctx, dx, dy, isBursting ? 5 : 3.5, col);
  }

  if (hovered) {
    drawPixelGlow(ctx, cx, baseY - 84, 96, '#f472b6', 0.26, 3);
  }
}

/**
 * Landmark #5: 星潮幽灵帆船栈桥 (`ghostShipPier`)
 * - Before Clear (!ghostShipCleared): Charred obsidian-slate phantom clipper with eerie glowing cyan
 *   hull cracks, ragged torn spectral pale teal-green sails with jagged holes & tattered edges,
 *   thick ghostly blue-green sea-mist blanketing waterline & pier, and bobbing spectral teal/violet lanterns!
 * - After Clear (ghostShipCleared): Gleaming varnished mahogany & burnished-gold tall ship with
 *   intact billowing cream-white sails emblazoned with a golden star-compass crest, warm amber cabin
 *   portholes, golden brass deck lanterns, colorful festive masthead pennants & sparkling golden-turquoise
 *   lagoon reflections with ZERO ghost mist!
 */
function drawGhostShipPierHiRes(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean,
  ghostShipCleared = false
): void {
  const shipBob = Math.round(Math.sin(t * 1.75) * 4.8);
  const sx = 1148;
  const sy = 420 + shipBob;

  // Ambient aura behind the vessel (eerie ghostly teal-violet haze vs warm golden coastal sun-glint)
  if (!ghostShipCleared) {
    drawPixelGlow(
      ctx,
      sx - 12,
      352,
      skyMode === 'night' ? 148 : 108,
      '#2dd4bf',
      (skyMode === 'night' ? 0.36 : 0.24) + 0.06 * Math.sin(t * 2.4),
      5
    );
    drawPixelGlow(
      ctx,
      sx + 58,
      382,
      74,
      '#a78bfa',
      0.2 + 0.05 * Math.cos(t * 3.1),
      3
    );
  } else {
    drawPixelGlow(
      ctx,
      sx - 8,
      344,
      skyMode === 'night' ? 118 : 88,
      '#fde047',
      (skyMode === 'night' ? 0.28 : 0.18) + 0.04 * Math.sin(t * 2.0),
      4
    );
  }

  // Water reflections below the hull (eerie ghostly cyan vs sparkling golden-turquoise lagoon reflections!)
  for (let ry = 446; ry < 496; ry += 7) {
    const wShift = Math.round(Math.sin(t * 2.4 + ry * 0.16) * 8);
    if (!ghostShipCleared) {
      rect(
        ctx,
        sx - 92 + wShift,
        ry,
        160,
        3,
        skyMode === 'night' ? 'rgba(56, 232, 210, 0.30)' : 'rgba(45, 212, 191, 0.24)'
      );
    } else {
      const isGoldRow = Math.floor((ry - 446) / 7) % 2 === 0;
      rect(
        ctx,
        sx - 94 + wShift,
        ry,
        164,
        3,
        isGoldRow ? 'rgba(253, 224, 71, 0.34)' : 'rgba(56, 189, 248, 0.34)'
      );
      if (isGoldRow) {
        rect(ctx, sx - 52 + wShift, ry, 28, 2, 'rgba(255, 251, 235, 0.52)');
        rect(ctx, sx + 14 + wShift, ry, 22, 2, 'rgba(254, 240, 138, 0.48)');
      }
    }
  }

  // Back ghostly blue-green sea-mist layer hugging the phantom waterline when CURSED
  if (!ghostShipCleared) {
    for (let m = 0; m < 7; m++) {
      const drift = Math.sin(t * (0.6 + (m % 3) * 0.2) + m * 1.4) * 20;
      const mx = sx - 110 + m * 36 + drift;
      const my = 446 + (m % 3) * 8;
      ctx.save();
      try {
      ctx.globalAlpha = m % 2 === 0 ? 0.34 : 0.26;
      fillPixelEllipse(ctx, mx, my, 38 + (m % 3) * 12, 11 + (m % 2) * 4, m % 2 === 0 ? '#14b8a6' : '#0f766e');
      } finally {
        ctx.restore();
      }
    }
  }

  // === CARVED BOWSPRIT & HANGING BOW LANTERN ===
  // Modular HD Cursed vs Purified Ghost Ship Sprite (bobs gently on live waves behind pier!)
  const hdShipDrawn = drawModularSpriteBottom(
    ctx,
    'buildings',
    ghostShipCleared ? 'landmark_ghostship_purified' : 'landmark_ghostship_cursed',
    sx,
    sy + 48,
    274,
    254
  );
  if (!hdShipDrawn) {
  drawPixelLine(ctx, sx - 76, sy - 12, sx - 138, sy - 42, ghostShipCleared ? '#431407' : '#020617', 7);
  drawPixelLine(ctx, sx - 76, sy - 13, sx - 136, sy - 43, ghostShipCleared ? '#9a3412' : '#1e293b', 4);
  drawPixelLine(ctx, sx - 78, sy - 15, sx - 135, sy - 44, ghostShipCleared ? '#fbbf24' : '#475569', 2);
  // Golden figurehead crest at bow base when PURIFIED!
  if (ghostShipCleared) {
    fillPixelEllipse(ctx, sx - 86, sy - 15, 7, 5, '#d97706');
    fillPixelEllipse(ctx, sx - 87, sy - 16, 4, 3, '#fef08a');
  }
  // Bowsprit bobstay rigging
  drawPixelLine(ctx, sx - 130, sy - 39, sx - 74, sy + 8, ghostShipCleared ? '#92400e' : '#334155', 2);
  drawPixelLine(
    ctx,
    sx - 132,
    sy - 40,
    sx - 48,
    sy - 144,
    ghostShipCleared ? 'rgba(253, 224, 71, 0.52)' : 'rgba(148, 163, 184, 0.55)',
    2
  );

  // Hanging bow lantern (eerie flickering spectral teal vs warm gleaming brass gold)
  const bowSway = Math.round(Math.sin(t * 3.1) * 3);
  const blx = sx - 132 + bowSway;
  const bly = sy - 26;
  rect(ctx, sx - 132, sy - 40, 2, 14, ghostShipCleared ? '#d97706' : '#64748b');
  if (!ghostShipCleared) {
    const spectralFlick = 0.65 + 0.35 * Math.sin(t * 9.6);
    drawPixelGlow(
      ctx,
      blx,
      bly + 8,
      Math.round((skyMode === 'night' ? 50 : 34) * spectralFlick),
      '#38e8d2',
      (skyMode === 'night' ? 0.54 : 0.36) * spectralFlick,
      4
    );
    drawBevelPanel(ctx, blx - 6, bly, 12, 16, '#14b8a6', '#020617', 2);
    rect(ctx, blx - 3, bly + 4, 6, 8, '#5eead4');
    rect(ctx, blx - 1, bly + 6, 2, 4, '#ecfeff');
  } else {
    drawPixelGlow(
      ctx,
      blx,
      bly + 8,
      skyMode === 'night' ? 46 : 30,
      '#fbbf24',
      skyMode === 'night' ? 0.52 : 0.32,
      4
    );
    drawBevelPanel(ctx, blx - 6, bly, 12, 16, '#d97706', '#431407', 2);
    rect(ctx, blx - 3, bly + 4, 6, 8, '#fde047');
    rect(ctx, blx - 1, bly + 6, 2, 4, '#ffffff');
  }

  // === THREE TALL MASTS, RIGGING RATLINES & SAILS ===
  const masts = [
    { mx: sx - 48, topY: sy - 150, w: 46, h: 98, phase: 0.4, penCol: '#ef4444', penHi: '#fca5a5' },
    { mx: sx + 4, topY: sy - 190, w: 62, h: 130, phase: 1.3, penCol: '#fbbf24', penHi: '#fef9c3' },
    { mx: sx + 56, topY: sy - 154, w: 42, h: 90, phase: 2.2, penCol: '#0ea5e9', penHi: '#bae6fd' },
  ];

  // Festive colorful maritime bunting strung between the 3 masts when PURIFIED!
  if (ghostShipCleared) {
    const festCols = ['#ef4444', '#fbbf24', '#38bdf8', '#34d399', '#f472b6', '#fffbeb'];
    const pairs: readonly [number, number, number, number][] = [
      [sx - 48, sy - 144, sx + 4, sy - 182],
      [sx + 4, sy - 182, sx + 56, sy - 148],
    ];
    for (let pIdx = 0; pIdx < pairs.length; pIdx++) {
      const [x1, y1, x2, y2] = pairs[pIdx]!;
      drawPixelLine(ctx, x1, y1, x2, y2, 'rgba(253, 224, 71, 0.65)', 1);
      for (let f = 1; f <= 5; f++) {
        const u = f / 6;
        const fx = Math.round(x1 + (x2 - x1) * u);
        const fy = Math.round(y1 + (y2 - y1) * u + Math.sin(u * Math.PI) * 8);
        const fl = Math.round(Math.sin(t * 5.8 + f + pIdx * 2) * 2);
        fillPixelPolygon(
          ctx,
          [
            [fx - 3, fy],
            [fx + 4, fy],
            [fx + fl, fy + 8],
          ],
          festCols[(f + pIdx * 3) % festCols.length]!
        );
      }
    }
  }

  for (const m of masts) {
    // Shroud & ratline ladder rigging descending to hull
    const rigCol = ghostShipCleared ? 'rgba(146, 64, 14, 0.72)' : 'rgba(51, 65, 85, 0.75)';
    drawPixelLine(ctx, m.mx, m.topY + 26, m.mx - 18, sy - 18, rigCol, 2);
    drawPixelLine(ctx, m.mx, m.topY + 26, m.mx + 18, sy - 18, rigCol, 2);
    for (let rly = m.topY + 46; rly < sy - 24; rly += 10) {
      const frac = (rly - (m.topY + 26)) / Math.max(1, sy - 18 - (m.topY + 26));
      const halfSpan = Math.round(frac * 16);
      if (halfSpan > 2) {
        rect(
          ctx,
          m.mx - halfSpan,
          rly,
          halfSpan * 2,
          1,
          ghostShipCleared ? 'rgba(180, 83, 9, 0.58)' : 'rgba(100, 116, 139, 0.58)'
        );
      }
    }

    // Tall tapered timber mast + crow's nest + yardarms
    const mastBase = ghostShipCleared ? '#7c2d12' : '#1e293b';
    const mastHi = ghostShipCleared ? '#c2410c' : '#475569';
    const mastOut = ghostShipCleared ? '#431407' : '#020617';
    drawBevelPanel(ctx, m.mx - 3, m.topY, 7, sy - m.topY - 14, mastBase, mastOut, 1);
    rect(ctx, m.mx - 1, m.topY + 2, 2, sy - m.topY - 18, mastHi);
    // Crow's nest lookout basket
    drawBevelPanel(ctx, m.mx - 9, m.topY + 14, 19, 8, ghostShipCleared ? '#9a3412' : '#334155', mastOut, 2);
    if (ghostShipCleared) {
      rect(ctx, m.mx - 7, m.topY + 15, 15, 2, '#fbbf24');
    }
    // Upper & lower cross yardarms
    drawBevelPanel(ctx, m.mx - m.w * 0.56, m.topY + 22, m.w * 1.12, 5, ghostShipCleared ? '#9a3412' : '#334155', mastOut, 1);
    drawBevelPanel(
      ctx,
      m.mx - m.w * 0.48,
      m.topY + m.h * 0.56,
      m.w * 0.96,
      5,
      ghostShipCleared ? '#9a3412' : '#334155',
      mastOut,
      1
    );

    const billow = Math.round(9 + Math.sin(t * 2.1 + m.phase) * 5.2);
    const sailTop = m.topY + 26;
    const sailBot = m.topY + m.h;
    const sailMid = Math.round((sailTop + sailBot) / 2);

    if (!ghostShipCleared) {
      // === BEFORE CLEAR: Ragged, Torn Spectral Pale Teal-Green Glowing Sails with Jagged Holes & Tattered Edges! ===
      const sailBaseCol =
        skyMode === 'night'
          ? 'rgba(56, 232, 210, 0.48)'
          : skyMode === 'sunset'
            ? 'rgba(94, 234, 212, 0.54)'
            : 'rgba(153, 246, 228, 0.62)';
      const sailEdgeCol = 'rgba(13, 148, 136, 0.78)';
      const tat1 = Math.round(Math.sin(t * 4.4 + m.phase) * 4);
      const tat2 = Math.round(Math.cos(t * 5.1 + m.phase * 1.5) * 4);
      // Tattered polygon with jagged shredded bottom hem!
      const raggedPts: [number, number][] = [
        [m.mx - m.w * 0.48, sailTop],
        [m.mx + m.w * 0.48, sailTop],
        [m.mx + m.w * 0.52 - billow, sailMid],
        [m.mx + m.w * 0.42, sailBot - 8],
        [m.mx + m.w * 0.32 + tat1, sailBot + 5],
        [m.mx + m.w * 0.18, sailBot - 16],
        [m.mx + m.w * 0.04 + tat2, sailBot + 7],
        [m.mx - m.w * 0.14, sailBot - 14],
        [m.mx - m.w * 0.28 + tat1, sailBot + 4],
        [m.mx - m.w * 0.44, sailBot - 10],
        [m.mx - m.w * 0.52 - billow, sailMid],
      ];
      fillPixelPolygon(ctx, raggedPts, sailBaseCol);
      drawPixelLine(ctx, m.mx - m.w * 0.48, sailTop, m.mx - m.w * 0.52 - billow, sailMid, sailEdgeCol, 2);
      drawPixelLine(ctx, m.mx + m.w * 0.48, sailTop, m.mx + m.w * 0.52 - billow, sailMid, sailEdgeCol, 2);

      // Eerie pale-teal ghostly highlight veins inside torn sail
      const innerPts: [number, number][] = [
        [m.mx - m.w * 0.22, sailTop + 8],
        [m.mx + m.w * 0.2, sailTop + 8],
        [m.mx + m.w * 0.12 - billow * 0.85, sailMid],
        [m.mx + m.w * 0.14, sailBot - 22],
        [m.mx - m.w * 0.18, sailBot - 22],
        [m.mx - m.w * 0.26 - billow * 0.85, sailMid],
      ];
      fillPixelPolygon(ctx, innerPts, 'rgba(204, 251, 241, 0.36)');

      // Jagged dark tear holes & ripped claw-slits punched through the spectral sail!
      const holeCol = skyMode === 'night' ? '#071426' : skyMode === 'sunset' ? '#3b2442' : '#164e63';
      const h1x = Math.round(m.mx - billow * 0.5 - m.w * 0.14);
      const h1y = sailTop + Math.round(m.h * 0.28);
      fillPixelPolygon(
        ctx,
        [
          [h1x - 5, h1y - 4],
          [h1x + 7, h1y - 2],
          [h1x + 3, h1y + 8],
          [h1x - 7, h1y + 5],
        ],
        holeCol
      );
      drawPixelLine(ctx, h1x - 5, h1y - 4, h1x + 7, h1y - 2, '#99f6e4', 1);

      const h2x = Math.round(m.mx - billow * 0.4 + m.w * 0.16);
      const h2y = sailTop + Math.round(m.h * 0.56);
      fillPixelPolygon(
        ctx,
        [
          [h2x - 6, h2y - 3],
          [h2x + 5, h2y - 6],
          [h2x + 8, h2y + 5],
          [h2x - 4, h2y + 7],
        ],
        holeCol
      );
      drawPixelLine(ctx, h2x - 6, h2y - 3, h2x + 5, h2y - 6, '#5eead4', 1);

      // Ragged split spectral teal/violet masthead pennant
      const penWave = Math.round(Math.sin(t * 4.8 + m.phase) * 3.5);
      rect(ctx, m.mx - 22, m.topY + 2 + Math.round(penWave * 0.5), 20, 4, '#2dd4bf');
      rect(ctx, m.mx - 31, m.topY + 1 + penWave, 10, 2, '#a78bfa');
      rect(ctx, m.mx - 29, m.topY + 5 + penWave, 9, 2, '#5eead4');
    } else {
      // === AFTER CLEAR: Crisp, Intact, Billowing Cream-White Sails with Golden Star-Compass Crest! ===
      const sailPts: [number, number][] = [
        [m.mx - m.w * 0.48, sailTop],
        [m.mx + m.w * 0.48, sailTop],
        [m.mx + m.w * 0.52 - billow, sailMid],
        [m.mx + m.w * 0.44, sailBot],
        [m.mx - m.w * 0.44, sailBot],
        [m.mx - m.w * 0.52 - billow, sailMid],
      ];
      fillPixelPolygon(ctx, sailPts, '#fef3c7');
      // Crisp stitched brown/gold sail hems
      drawPixelLine(ctx, m.mx - m.w * 0.48, sailTop, m.mx - m.w * 0.52 - billow, sailMid, '#92400e', 2);
      drawPixelLine(ctx, m.mx - m.w * 0.52 - billow, sailMid, m.mx - m.w * 0.44, sailBot, '#92400e', 2);
      drawPixelLine(ctx, m.mx + m.w * 0.48, sailTop, m.mx + m.w * 0.52 - billow, sailMid, '#92400e', 2);
      drawPixelLine(ctx, m.mx + m.w * 0.52 - billow, sailMid, m.mx + m.w * 0.44, sailBot, '#92400e', 2);
      drawPixelLine(ctx, m.mx - m.w * 0.44, sailBot, m.mx + m.w * 0.44, sailBot, '#d97706', 2);

      // Sunlit cream-white billowing sail belly highlight!
      const innerPts: [number, number][] = [
        [m.mx - m.w * 0.28, sailTop + 6],
        [m.mx + m.w * 0.24, sailTop + 6],
        [m.mx + m.w * 0.16 - billow * 0.85, sailMid],
        [m.mx + m.w * 0.2, sailBot - 8],
        [m.mx - m.w * 0.24, sailBot - 8],
        [m.mx - m.w * 0.32 - billow * 0.85, sailMid],
      ];
      fillPixelPolygon(ctx, innerPts, '#fffbeb');

      // Subtle vertical stitched canvas panel seams
      drawPixelLine(ctx, m.mx - m.w * 0.18, sailTop + 4, m.mx - m.w * 0.18 - billow * 0.4, sailBot - 4, 'rgba(180, 83, 9, 0.20)', 1);
      drawPixelLine(ctx, m.mx + m.w * 0.18, sailTop + 4, m.mx + m.w * 0.18 - billow * 0.4, sailBot - 4, 'rgba(180, 83, 9, 0.20)', 1);

      // Gleaming Golden Star-Compass Crest emblazoned on the grand center mainsail!
      if (m.w >= 58) {
        const ccx = Math.round(m.mx - billow * 0.42);
        const ccy = sailMid;
        drawPixelEllipseRing(ctx, ccx, ccy, 15, 15, 2, '#d97706');
        drawPixelEllipseRing(ctx, ccx, ccy, 12, 12, 1, '#fbbf24');
        // Diagonal golden compass points
        drawPixelLine(ctx, ccx - 9, ccy - 9, ccx + 9, ccy + 9, '#d97706', 2);
        drawPixelLine(ctx, ccx + 9, ccy - 9, ccx - 9, ccy + 9, '#d97706', 2);
        // Primary cardinal golden star-compass rays
        rect(ctx, ccx - 14, ccy - 1, 29, 3, '#f59e0b');
        rect(ctx, ccx - 1, ccy - 14, 3, 29, '#f59e0b');
        rect(ctx, ccx - 10, ccy - 1, 21, 2, '#fde047');
        rect(ctx, ccx - 1, ccy - 10, 2, 21, '#fde047');
        fillPixelEllipse(ctx, ccx, ccy, 4, 4, '#d97706');
        rect(ctx, ccx - 2, ccy - 2, 4, 4, '#fffbeb');
      }

      // Cheerful colorful maritime masthead pennant fluttering brightly!
      const penWave = Math.round(Math.sin(t * 4.4 + m.phase) * 3);
      fillPixelPolygon(
        ctx,
        [
          [m.mx, m.topY],
          [m.mx - 28, m.topY + 4 + penWave],
          [m.mx, m.topY + 9],
        ],
        m.penCol
      );
      rect(ctx, m.mx - 14, m.topY + 2 + Math.round(penWave * 0.4), 12, 2, m.penHi);
    }
  }

  // === SAILING SHIP HULL (Charred Obsidian + Glowing Cyan Cracks vs Varnished Mahogany + Burnished Gold) ===
  const hullOutPts: [number, number][] = [
    [sx - 90, sy - 20],
    [sx + 96, sy - 36],
    [sx + 108, sy + 20],
    [sx - 66, sy + 28],
  ];
  fillPixelPolygon(ctx, hullOutPts, ghostShipCleared ? '#431407' : '#020617');
  const hullMidPts: [number, number][] = [
    [sx - 84, sy - 16],
    [sx + 92, sy - 30],
    [sx + 102, sy + 16],
    [sx - 62, sy + 24],
  ];
  fillPixelPolygon(ctx, hullMidPts, ghostShipCleared ? '#7c2d12' : '#1e293b');

  if (!ghostShipCleared) {
    // Charred obsidian-slate upper shadow band & plank seams
    const hullDarkPts: [number, number][] = [
      [sx - 80, sy - 14],
      [sx + 90, sy - 27],
      [sx + 96, sy - 4],
      [sx - 72, sy + 4],
    ];
    fillPixelPolygon(ctx, hullDarkPts, '#0f172a');
    drawPixelLine(ctx, sx - 80, sy - 10, sx + 94, sy - 20, '#020617', 2);
    drawPixelLine(ctx, sx - 76, sy - 2, sx + 96, sy - 10, '#334155', 2);
    drawPixelLine(ctx, sx - 72, sy + 6, sx + 98, sy, '#0f172a', 2);
    drawPixelLine(ctx, sx - 68, sy + 14, sx + 100, sy + 10, '#2dd4bf', 2); // ghostly teal waterline
    // Tarnished dark-slate gunwale rail
    drawPixelLine(ctx, sx - 86, sy - 18, sx + 94, sy - 33, '#334155', 3);
    drawPixelLine(ctx, sx - 86, sy - 19, sx + 94, sy - 34, '#64748b', 1);

    // EERIE GLOWING CYAN HULL CRACKS fracturing across the charred phantom planking!
    const crackGlow = 0.72 + 0.28 * Math.sin(t * 3.8);
    const crackCol = crackGlow > 0.85 ? '#a5f3fc' : '#22d3ee';
    drawPixelLine(ctx, sx - 60, sy - 6, sx - 48, sy + 6, crackCol, 2);
    drawPixelLine(ctx, sx - 48, sy + 6, sx - 36, sy + 16, '#38e8d2', 2);
    drawPixelLine(ctx, sx - 10, sy - 14, sx - 2, sy + 2, crackCol, 2);
    drawPixelLine(ctx, sx - 2, sy + 2, sx + 10, sy + 12, '#38e8d2', 2);
    drawPixelLine(ctx, sx + 28, sy - 18, sx + 38, sy - 4, crackCol, 2);
    drawPixelLine(ctx, sx + 38, sy - 4, sx + 30, sy + 10, '#38e8d2', 2);
    drawPixelLine(ctx, sx + 66, sy - 12, sx + 78, sy + 6, crackCol, 2);

    // Haunted dim glowing spectral cyan portholes
    for (const px0 of [sx - 44, sx - 16, sx + 12, sx + 40]) {
      fillPixelEllipse(ctx, px0, sy + 1, 6, 6, '#020617');
      fillPixelEllipse(ctx, px0, sy + 1, 4, 4, '#14b8a6');
      rect(ctx, px0 - 1, sy, 2, 2, '#99f6e4');
    }

    // Haunted dark stern captain's quarters with eerie teal/violet transom windows
    drawBevelPanel(ctx, sx + 44, sy - 54, 54, 30, '#0f172a', '#020617', 2);
    drawBevelPanel(ctx, sx + 40, sy - 58, 62, 6, '#1e293b', '#020617', 2);
    for (let w = 0; w < 3; w++) {
      const wx = sx + 50 + w * 16;
      rect(ctx, wx, sy - 46, 12, 14, '#020617');
      rect(ctx, wx + 1, sy - 45, 10, 12, w === 1 ? '#a78bfa' : '#38e8d2');
      rect(ctx, wx + 5, sy - 45, 2, 12, '#0f172a');
      rect(ctx, wx + 1, sy - 40, 10, 2, '#0f172a');
    }
    drawPixelGlow(ctx, sx + 72, sy - 39, 36, '#38e8d2', skyMode === 'night' ? 0.4 : 0.26, 3);

    // Eerie bobbing spectral teal/violet stern lantern!
    const sternSway = Math.round(Math.sin(t * 3.4 + 1.2) * 3);
    const slx = sx + 104 + sternSway;
    const sly = sy - 46;
    drawPixelLine(ctx, sx + 96, sy - 56, sx + 104, sy - 56, '#334155', 3);
    rect(ctx, sx + 103, sy - 56, 2, 10, '#64748b');
    drawPixelGlow(ctx, slx, sly + 8, 34, '#a78bfa', 0.42, 3);
    drawPixelGlow(ctx, slx, sly + 8, 22, '#38e8d2', 0.48, 2);
    drawBevelPanel(ctx, slx - 5, sly, 11, 15, '#2dd4bf', '#020617', 2);
    rect(ctx, slx - 2, sly + 4, 5, 7, '#ddd6fe');
    rect(ctx, slx - 1, sly + 6, 3, 3, '#ffffff');
  } else {
    // Gleaming warm varnished mahogany upper bevel & individual rich timber planks!
    const hullWarmPts: [number, number][] = [
      [sx - 82, sy - 14],
      [sx + 90, sy - 27],
      [sx + 96, sy - 2],
      [sx - 72, sy + 6],
    ];
    fillPixelPolygon(ctx, hullWarmPts, '#9a3412');
    drawPixelLine(ctx, sx - 80, sy - 10, sx + 94, sy - 20, '#7c2d12', 2);
    drawPixelLine(ctx, sx - 76, sy - 2, sx + 96, sy - 10, '#c2410c', 2);
    drawPixelLine(ctx, sx - 72, sy + 6, sx + 98, sy, '#7c2d12', 2);
    // Burnished-gold lower hull stripe + turquoise-lit waterline
    drawPixelLine(ctx, sx - 70, sy + 12, sx + 100, sy + 7, '#fbbf24', 2);
    drawPixelLine(ctx, sx - 68, sy + 16, sx + 101, sy + 12, '#fde047', 1);
    // Gleaming burnished-gold gunwale rail trim!
    drawPixelLine(ctx, sx - 86, sy - 18, sx + 94, sy - 33, '#d97706', 4);
    drawPixelLine(ctx, sx - 86, sy - 19, sx + 94, sy - 34, '#fbbf24', 2);
    drawPixelLine(ctx, sx - 86, sy - 20, sx + 94, sy - 35, '#fef08a', 1);

    // Warm inviting amber brass-rimmed cabin portholes!
    for (const px0 of [sx - 44, sx - 16, sx + 12, sx + 40]) {
      fillPixelEllipse(ctx, px0, sy + 1, 6, 6, '#92400e');
      fillPixelEllipse(ctx, px0, sy + 1, 5, 5, '#fbbf24');
      fillPixelEllipse(ctx, px0, sy + 1, 3, 3, '#fef08a');
      px(ctx, px0 - 1, sy, '#ffffff');
    }

    // Ornate varnished mahogany stern captain's quarters with burnished-gold cornice & warm amber windows!
    drawBevelPanel(ctx, sx + 44, sy - 54, 54, 30, '#7c2d12', '#431407', 2);
    drawBevelPanel(ctx, sx + 40, sy - 58, 62, 6, '#d97706', '#431407', 2);
    rect(ctx, sx + 43, sy - 57, 56, 2, '#fef08a');
    for (let w = 0; w < 3; w++) {
      const wx = sx + 50 + w * 16;
      rect(ctx, wx, sy - 46, 12, 14, '#78350f');
      rect(ctx, wx + 1, sy - 45, 10, 12, '#fde047');
      rect(ctx, wx + 2, sy - 44, 8, 5, '#fffbeb');
      rect(ctx, wx + 5, sy - 45, 2, 12, '#92400e');
      rect(ctx, wx + 1, sy - 40, 10, 2, '#92400e');
    }
    drawPixelGlow(ctx, sx + 72, sy - 39, 38, '#fbbf24', skyMode === 'night' ? 0.42 : 0.24, 3);

    // Gleaming golden brass stern deck lantern!
    const sternSway = Math.round(Math.sin(t * 2.6 + 1.2) * 2);
    const slx = sx + 104 + sternSway;
    const sly = sy - 46;
    drawPixelLine(ctx, sx + 96, sy - 56, sx + 104, sy - 56, '#d97706', 3);
    rect(ctx, sx + 103, sy - 56, 2, 10, '#fbbf24');
    drawPixelGlow(ctx, slx, sly + 8, 36, '#fbbf24', skyMode === 'night' ? 0.48 : 0.28, 3);
    drawBevelPanel(ctx, slx - 5, sly, 11, 15, '#d97706', '#431407', 2);
    rect(ctx, slx - 2, sly + 4, 5, 7, '#fef08a');
    rect(ctx, slx - 1, sly + 6, 3, 3, '#ffffff');
  }
  }

  // === CORAL PIER, BOLLARDS & GANGPLANK (Weathered Ghostly Slate vs Warm Golden Cedar) ===
  for (const px0 of [972, 1036, 1100, 1164, 1228]) {
    drawBevelPanel(
      ctx,
      px0,
      472,
      14,
      66,
      ghostShipCleared ? '#784828' : '#334155',
      ghostShipCleared ? '#23140e' : '#0f172a',
      2
    );
    // Waterline algae & barnacles near water base
    rect(ctx, px0 + 2, 520, 10, 8, '#0f766e');
    rect(ctx, px0 + 3, 522, 3, 2, '#cbd5e1');
    rect(ctx, px0 + 8, 525, 3, 2, '#94a3b8');
    // Bollard cap
    drawBevelPanel(
      ctx,
      px0 - 2,
      466,
      18,
      8,
      ghostShipCleared ? '#c69363' : '#64748b',
      ghostShipCleared ? '#23140e' : '#0f172a',
      2
    );
    rect(ctx, px0 + 1, 468, 12, 2, ghostShipCleared ? '#fde047' : '#5eead4');
  }

  // Planked pier deck (x: 960..1262, y: 492..530)
  drawWoodPlanks(
    ctx,
    960,
    492,
    302,
    36,
    ghostShipCleared ? '#a86a3a' : '#475569',
    ghostShipCleared ? '#23140e' : '#0f172a',
    true,
    16,
    89
  );
  drawBevelPanel(
    ctx,
    960,
    526,
    302,
    7,
    ghostShipCleared ? '#784828' : '#1e293b',
    ghostShipCleared ? '#23140e' : '#0f172a',
    2
  );

  // Sturdy wooden boarding gangplank with cross-cleats leading to the ship
  drawWoodPlanks(
    ctx,
    1080,
    448,
    34,
    48,
    ghostShipCleared ? '#9a5b2c' : '#52525b',
    ghostShipCleared ? '#23140e' : '#0f172a',
    false,
    10,
    91
  );

  // Coiled anchor rope beside brass bollard + mooring line to ship hull
  drawPixelQuadCurve(
    ctx,
    1044,
    476,
    1068,
    492,
    1088,
    sy + 12,
    ghostShipCleared ? '#e6c590' : '#94a3b8',
    3,
    14
  );
  fillPixelEllipse(ctx, 1014, 502, 11, 6, ghostShipCleared ? '#784828' : '#334155');
  fillPixelEllipse(ctx, 1014, 500, 9, 4, '#d6b478');
  fillPixelEllipse(ctx, 1014, 500, 4, 2, '#784828');

  // Foreground Atmosphere: Thick Ghostly Blue-Green Sea-Mist Blanketing Pier & Waterline vs Sparkling Golden Motes!
  if (!ghostShipCleared) {
    // Thick ghostly blue-green sea-mist rolling across the pier & waterline
    for (let m = 0; m < 10; m++) {
      const drift = Math.sin(t * (0.7 + (m % 3) * 0.25) + m * 1.25) * 22;
      const mx = 966 + m * 32 + drift;
      const my = 492 + (m % 3) * 14;
      const rx = 34 + (m % 4) * 12;
      const ry = 10 + (m % 2) * 5;
      ctx.save();
      try {
      ctx.globalAlpha = m % 2 === 0 ? 0.34 : 0.26;
      fillPixelEllipse(
        ctx,
        mx,
        my,
        rx,
        ry,
        m % 3 === 0 ? '#5eead4' : m % 3 === 1 ? '#14b8a6' : '#0d9488'
      );
      } finally {
        ctx.restore();
      }
    }
    // Eerie spectral teal & violet motes orbiting the phantom clipper
    for (let f = 0; f < 11; f++) {
      const ang = t * (0.8 + (f % 3) * 0.28) + f * 1.2;
      const fx = sx - 16 + Math.cos(ang) * (48 + (f % 4) * 22);
      const fy = 352 + Math.sin(ang * 1.25 + f) * 66;
      const pulse = 0.28 + 0.72 * Math.abs(Math.sin(t * 3.5 + f * 2.1));
      const col = f % 3 === 0 ? '#a78bfa' : '#38e8d2';
      drawPixelGlow(ctx, fx, fy, 11, col, 0.46 * pulse, 2);
      rect(ctx, fx - 1, fy - 1, 3, 3, f % 3 === 0 ? '#ede9fe' : '#ccfbf1');
    }
  } else {
    // Cheerful sparkling golden-starlight lagoon glints dancing around the restored tall ship (ZERO ghost mist!)
    for (let f = 0; f < 9; f++) {
      const ang = t * (0.65 + (f % 3) * 0.2) + f * 1.3;
      const fx = sx - 10 + Math.cos(ang) * (54 + (f % 3) * 22);
      const fy = 346 + Math.sin(ang * 1.15 + f) * 64;
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 3.6 + f * 2.0));
      if (pulse > 0.62) {
        drawPixelSparkleHiRes(ctx, fx, fy, f % 2 === 0 ? 4.5 : 3.2, f % 3 === 0 ? '#38bdf8' : '#fde047');
      }
    }
  }

  if (hovered) {
    drawPixelGlow(ctx, sx - 20, 376, 128, ghostShipCleared ? '#fbbf24' : '#38e8d2', 0.26, 3);
  }
}

// ============================================================================
// 8. TRUE 72×96 Offscreen-Cached Koi-Density Exclusive Coral Island NPCs
//    (5-Tone Color Ramps + Sculpted Anatomy + Crisp 1px `#21130d` Pixel Outlines!)
//    1) 热带鹦鹉调饮师「彩羽」 (Scarlet-gold-azure macaw in floral vest)
//    2) 海龟老船匠「青壳」 (Wise emerald sea-turtle with hex shell, specs & mallet)
//    3) 珊瑚海豚向导「泡泡」 (Sleek pastel-azure dolphin leaping & splashing)
// ============================================================================

const coralNpcCache = new Map<string, HTMLCanvasElement>();

function releaseCoralNpcCachePrefix(prefix: string): void {
  if (coralNpcCache.size === 0) return;
  for (const [k, canvas] of coralNpcCache) {
    if (k.startsWith(prefix)) {
      canvas.width = 0;
      canvas.height = 0;
      coralNpcCache.delete(k);
    }
  }
}

function releaseFallbackBackdropCaches(): void {
  if (backdropCache.size > 0) {
    for (const canvas of backdropCache.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    backdropCache.clear();
  }
  if (beachDuneCache.size > 0) {
    for (const canvas of beachDuneCache.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    beachDuneCache.clear();
  }
  if (pearlClamFanCache) {
    pearlClamFanCache.width = 0;
    pearlClamFanCache.height = 0;
    pearlClamFanCache = null;
  }
}

function createRawNpcCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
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

// ----------------------------------------------------------------------------
// NPC #1: 热带鹦鹉调饮师「彩羽」 (72×96 Offscreen-Cached Koi-Density Sprite)
// ----------------------------------------------------------------------------
type ParrotPose = 'shake0' | 'shake1' | 'shake2' | 'shake3';

function buildParrotBartenderSprite(pose: ParrotPose, blink: boolean): HTMLCanvasElement | null {
  const key = `coral_parrot72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = coralNpcCache.get(key);
  if (cached) return cached;

  const rawPair = createRawNpcCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 35;
  const bobY = pose === 'shake1' || pose === 'shake3' ? -1 : 0;
  const shakeOffset =
    pose === 'shake0' ? -4 : pose === 'shake1' ? 0 : pose === 'shake2' ? 4 : -1;

  const scarlet = makeRamp('#dc2626');
  const gold = makeRamp('#f59e0b');
  const azure = makeRamp('#0284c7');
  const vest = makeRamp('#0891b2');
  const linen = makeRamp('#fffbeb');
  const beak = makeRamp('#facc15');
  const silver = makeRamp('#cbd5e1');

  // 1. Vibrant Scarlet-Gold-Azure Macaw Tail Feathers peeking behind lower back
  drawPixelLine(c, cx - 10, 68 + bobY, cx - 22, 86 + bobY, scarlet.sh, 5);
  drawPixelLine(c, cx - 10, 70 + bobY, cx - 19, 88 + bobY, azure.base, 4);
  drawPixelLine(c, cx - 12, 68 + bobY, cx - 17, 83 + bobY, gold.hi, 2);

  // 2. Sculpted Parrot Torso in Tropical Floral Bartender Vest!
  const torsoTop = 48 + bobY;
  const torsoBot = 76 + bobY;
  // Crisp white collar & scarlet neck plumage
  rect(c, cx - 5, torsoTop - 4, 10, 6, scarlet.base);
  rect(c, cx - 4, torsoTop - 3, 4, 4, scarlet.hi);

  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 10.5 + Math.sin(t * Math.PI) * 1.6,
    vest,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Crisp open-collar tropical shirt placket & coconut buttons
  rect(c, cx - 2, torsoTop + 1, 5, 25, linen.base);
  rect(c, cx - 2, torsoTop + 1, 1, 25, linen.hi2);
  rect(c, cx + 2, torsoTop + 1, 1, 25, linen.sh);
  rect(c, cx, torsoTop + 6, 2, 2, '#92400e');
  rect(c, cx, torsoTop + 13, 2, 2, '#92400e');
  rect(c, cx, torsoTop + 20, 2, 2, '#92400e');

  // Vibrant tropical hibiscus floral pattern printed on vest!
  rect(c, cx - 8, torsoTop + 5, 4, 4, '#f472b6');
  px(c, cx - 7, torsoTop + 6, '#fef08a');
  rect(c, cx + 4, torsoTop + 10, 4, 4, '#fde047');
  px(c, cx + 5, torsoTop + 11, '#fb7185');
  rect(c, cx - 7, torsoTop + 16, 4, 3, '#4ade80');
  rect(c, cx + 5, torsoTop + 18, 3, 3, '#f472b6');

  // 3. Layered Scarlet-Gold-Cobalt Macaw Wings!
  // Left wing tucked energetically at hip
  fillSculptedShape(c, cx - 12, torsoTop + 3, torsoTop + 13, (t) => 3.5 + t * 1.2, scarlet, {
    highlightRows: 2,
    shadowRows: 1,
  });
  fillSculptedShape(c, cx - 13, torsoTop + 11, torsoTop + 19, (t) => 4.2 - t * 0.6, gold, {
    highlightRows: 1,
    shadowRows: 1,
  });
  fillSculptedShape(c, cx - 13, torsoTop + 18, torsoTop + 26, (t) => 3.8 * (1 - t * 0.5), azure, {
    highlightRows: 1,
    shadowRows: 2,
  });

  // Right wing raised & shaking a frosted coconut cocktail shaker!
  const shX = cx + 17;
  const shY = torsoTop + 2 + shakeOffset;
  drawPixelLine(c, cx + 9, torsoTop + 6, shX - 2, shY + 5, scarlet.base, 6);
  drawPixelLine(c, cx + 9, torsoTop + 4, shX - 3, shY + 3, scarlet.hi, 3);
  drawPixelLine(c, cx + 11, torsoTop + 8, shX - 1, shY + 7, gold.base, 3);
  rect(c, shX - 4, shY + 4, 4, 4, azure.base);

  // Frosted chilled coconut cocktail cup / silver shaker with striped straw & frost sparkles!
  fillPixelEllipse(c, shX + 1, shY + 2, 6, 7, '#592e10');
  fillPixelEllipse(c, shX + 1, shY + 2, 5, 6, '#15803d'); // fresh green chilled coconut!
  fillPixelEllipse(c, shX, shY, 3, 4, '#4ade80');
  // Frosted white sea-salt cream cap + silver shaker lid glint
  rect(c, shX - 4, shY - 5, 10, 4, silver.hi2);
  hline(c, shX - 3, shX + 4, shY - 6, '#ffffff');
  hline(c, shX - 4, shX + 5, shY - 2, silver.sh);
  // Pink-and-white striped straw sticking out
  drawPixelLine(c, shX + 2, shY - 6, shX + 6, shY - 13, '#fb7185', 2);
  px(c, shX + 4, shY - 9, '#ffffff');
  if (Math.abs(shakeOffset) >= 3) {
    // Ice mist sparkle dots
    rect(c, shX + 7, shY - 3, 2, 2, '#a5f3fc');
    rect(c, shX - 6, shY - 8, 2, 2, '#fef08a');
  }

  // 4. Vibrant 3-Color Macaw Feather Crest Crown (Scarlet + Gold + Azure!)
  const headTop = 21 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;
  drawPixelLine(c, headCx - 5, headTop + 2, headCx - 11, headTop - 9, scarlet.base, 4);
  drawPixelLine(c, headCx - 5, headTop + 1, headCx - 10, headTop - 9, scarlet.hi2, 2);
  drawPixelLine(c, headCx - 1, headTop + 1, headCx - 2, headTop - 12, gold.base, 4);
  drawPixelLine(c, headCx - 1, headTop, headCx - 2, headTop - 12, gold.hi2, 2);
  drawPixelLine(c, headCx + 4, headTop + 2, headCx + 9, headTop - 8, azure.base, 4);
  drawPixelLine(c, headCx + 4, headTop + 1, headCx + 8, headTop - 8, azure.hi2, 2);

  // 5. Sculpted Rounded Scarlet Macaw Head (ZERO boxy rectangle!)
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      const dome = Math.sin(t * Math.PI);
      return 13.5 * (0.56 + dome * 0.48);
    },
    scarlet,
    { highlightRows: 3, shadowRows: 2, rimLeftHi: true }
  );
  // Soft cheek feather tufts
  rect(c, headCx - 15, headTop + 12, 4, 3, scarlet.hi);
  rect(c, headCx - 14, headTop + 15, 4, 3, scarlet.base);
  rect(c, headCx + 11, headTop + 13, 4, 3, scarlet.sh);

  // Iconic sculpted snowy-white Macaw facial eye patches with fine red feather ticks!
  fillPixelEllipse(c, headCx - 6, headTop + 12, 6, 5, '#ffffff');
  fillPixelEllipse(c, headCx + 6, headTop + 12, 6, 5, '#ffffff');
  hline(c, headCx - 10, headCx - 4, headTop + 15, '#fecdd3');
  hline(c, headCx + 4, headCx + 10, headTop + 15, '#fecdd3');

  // Expressive sparkling avian eyes (with natural curved happy blink!)
  const eyeY = headTop + 9;
  if (blink) {
    hline(c, headCx - 8, headCx - 4, eyeY + 3, NPC_OUTLINE);
    px(c, headCx - 9, eyeY + 4, NPC_OUTLINE);
    px(c, headCx - 3, eyeY + 4, NPC_OUTLINE);
    hline(c, headCx + 4, headCx + 8, eyeY + 3, NPC_OUTLINE);
    px(c, headCx + 3, eyeY + 4, NPC_OUTLINE);
    px(c, headCx + 9, eyeY + 4, NPC_OUTLINE);
  } else {
    // Left eye
    rect(c, headCx - 8, eyeY, 4, 5, '#1c120c');
    rect(c, headCx - 7, eyeY + 3, 3, 2, '#f59e0b');
    rect(c, headCx - 8, eyeY + 1, 2, 2, '#ffffff');
    px(c, headCx - 5, eyeY + 3, '#fef9c3');
    // Right eye
    rect(c, headCx + 4, eyeY, 4, 5, '#1c120c');
    rect(c, headCx + 4, eyeY + 3, 3, 2, '#f59e0b');
    rect(c, headCx + 4, eyeY + 1, 2, 2, '#ffffff');
    px(c, headCx + 7, eyeY + 3, '#fef9c3');
  }
  // Rosy coral cheek blush accents
  rect(c, headCx - 11, eyeY + 6, 3, 2, '#fda4af');
  rect(c, headCx + 8, eyeY + 6, 3, 2, '#fda4af');

  // Sculpted Curved Hooked Ivory-Gold Macaw Beak!
  fillSculptedShape(
    c,
    headCx,
    headTop + 14,
    headTop + 21,
    (t) => 5.5 * (1 - t * 0.72),
    beak,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Hooked dark curved beak tip & lower charcoal mandible
  rect(c, headCx - 2, headTop + 21, 4, 3, '#451a03');
  rect(c, headCx - 1, headTop + 23, 2, 2, '#1c1917');
  rect(c, headCx - 3, headTop + 15, 2, 2, '#ffffff'); // glossy beak highlight

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  if (!outlined) return null;
  coralNpcCache.set(key, outlined);
  return outlined;
}

function drawNPC_ParrotBartenderHiRes(
  ctx: CanvasRenderingContext2D,
  hiX: number,
  hiY: number,
  t: number
): void {
  const poses: readonly ParrotPose[] = ['shake0', 'shake1', 'shake2', 'shake3'];
  const pose = poses[Math.floor(t * 7.2) & 3]!;
  const blink = (t * 1000) % 3900 > 3740;

  // Clip cleanly at the bar counter top so 「彩羽」 stands naturally behind the bar!
  ctx.save();
  try {
  ctx.beginPath();
  ctx.rect(hiX - 48, hiY - 102, 96, 86);
  ctx.clip();
  if (!drawNb3Sprite(ctx, 'outer_parrot_bartender', hiX, hiY + 12, {
    facing: 'right',
    timeMs: t * 1000,
    scale: 1.9,
    drawShadow: false,
  })) {
    const sprite = buildParrotBartenderSprite(pose, blink);
    if (sprite) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        sprite,
        Math.round(hiX - NPC_SPRITE_W / 2),
        Math.round(hiY - NPC_SPRITE_H + 14),
        NPC_SPRITE_W,
        NPC_SPRITE_H
      );
    }
  } else {
    releaseCoralNpcCachePrefix('coral_parrot72_');
  }
  } finally {
    ctx.restore();
  }
}

// ----------------------------------------------------------------------------
// NPC #2: 海龟老船匠「青壳」 (72×96 Offscreen-Cached Koi-Density Sprite)
// ----------------------------------------------------------------------------
type TurtlePose = 'tap0' | 'tap1' | 'idle0' | 'idle1';

function buildTurtleShipwrightSprite(pose: TurtlePose, blink: boolean): HTMLCanvasElement | null {
  const key = `coral_turtle72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = coralNpcCache.get(key);
  if (cached) return cached;

  const rawPair = createRawNpcCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const cx = 38;
  const bobY = pose === 'tap1' || pose === 'idle1' ? -1 : 0;
  const tapLift = pose === 'tap1' ? -6 : pose === 'tap0' ? 1 : -2;

  const skin = makeRamp('#10b981');
  const shell = makeRamp('#059669');
  const rim = makeRamp('#d97706');
  const belly = makeRamp('#fef3c7');
  const apron = makeRamp('#854d0e');
  const cap = makeRamp('#1e3a8a');
  const boot = makeRamp('#5c3419');
  const wood = makeRamp('#b45309');

  // 1. Iconic Domed Hexagonal-Patterned Emerald Sea-Turtle Shell behind back!
  const shCx = cx - 11;
  const shCy = 59 + bobY;
  fillPixelEllipse(c, shCx, shCy, 17, 20, shell.sh2);
  fillPixelEllipse(c, shCx - 1, shCy - 1, 15, 18, shell.base);
  fillPixelEllipse(c, shCx - 3, shCy - 4, 11, 12, shell.hi);
  // Crisp hexagonal scute plates across the emerald shell dome!
  const scutes: readonly [number, number, number, number][] = [
    [-7, -11, 6, 5],
    [-1, -13, 6, 5],
    [-10, -4, 6, 6],
    [-3, -5, 7, 6],
    [-9, 4, 6, 5],
    [-2, 3, 6, 5],
  ];
  for (const [ox, oy, sw, sh] of scutes) {
    rect(c, shCx + ox, shCy + oy, sw, sh, shell.sh2);
    rect(c, shCx + ox + 1, shCy + oy + 1, sw - 2, sh - 2, shell.hi);
    px(c, shCx + ox + 1, shCy + oy + 1, shell.hi2);
  }
  // Golden-amber marginal shell rim border
  drawPixelQuadCurve(c, shCx - 12, shCy + 15, shCx - 2, shCy + 20, shCx + 6, shCy + 14, rim.base, 3, 10);
  drawPixelQuadCurve(c, shCx - 12, shCy + 14, shCx - 2, shCy + 18, shCx + 5, shCy + 13, rim.hi2, 1, 10);

  // Cute tiny emerald turtle tail peeking beneath shell
  fillPixelEllipse(c, shCx - 14, shCy + 14, 4, 3, skin.sh);
  px(c, shCx - 15, shCy + 13, skin.hi);

  // 2. Sturdy Turtle Legs & Weathered Shipwright Leather Work Boots (ending at y=89)
  const drawTurtleLeg = (lx: number, isFront: boolean) => {
    const legTop = 73 + bobY;
    rect(c, lx, legTop, 7, 8, isFront ? skin.base : skin.sh);
    rect(c, lx + 1, legTop, 2, 7, isFront ? skin.hi : skin.base);
    // Leather boat-builder boot with brass cuff
    const bx = lx - 1;
    const by = 80;
    rect(c, bx, by, 9, 9, boot.base);
    rect(c, bx + 8, by + 4, 3, 5, boot.base);
    hline(c, bx, bx + 8, by, '#d97706');
    rect(c, bx + 1, by + 2, 3, 4, boot.hi);
    rect(c, bx, by + 8, 11, 2, '#2a1206');
  };
  drawTurtleLeg(cx - 8, false);
  drawTurtleLeg(cx + 2, true);

  // 3. Sculpted Plastron Belly & Leather Shipwright Tool Apron
  const torsoTop = 48 + bobY;
  const torsoBot = 75 + bobY;
  // Turtle neck with subtle skin creases
  rect(c, cx - 4, torsoTop - 5, 8, 7, skin.base);
  rect(c, cx - 3, torsoTop - 4, 3, 5, skin.hi);
  hline(c, cx - 3, cx + 3, torsoTop - 2, skin.sh);

  // Cream turtle belly plastron
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 10.2 + Math.sin(t * Math.PI) * 1.6,
    belly,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Heavy leather shipwright apron with straps, brass buckles & tool pocket!
  rect(c, cx - 6, torsoTop, 2, 8, apron.base);
  rect(c, cx + 5, torsoTop, 2, 8, apron.base);
  rect(c, cx - 6, torsoTop + 5, 2, 2, '#facc15');
  rect(c, cx + 5, torsoTop + 5, 2, 2, '#facc15');
  fillSculptedShape(
    c,
    cx,
    torsoTop + 6,
    torsoBot,
    (t) => 9.5 + t * 1.4,
    apron,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: true }
  );
  // Leather tool belt & brass buckle
  rect(c, cx - 10, torsoTop + 14, 20, 3, apron.sh2);
  rect(c, cx - 2, torsoTop + 14, 5, 3, '#facc15');
  px(c, cx, torsoTop + 15, '#78350f');
  // Front tool pocket holding a wooden ruler & brass divider!
  rect(c, cx - 5, torsoTop + 18, 10, 7, apron.sh);
  rect(c, cx - 4, torsoTop + 19, 8, 5, apron.base);
  rect(c, cx - 3, torsoTop + 15, 2, 4, '#fde047'); // ruler peeking out
  rect(c, cx + 1, torsoTop + 16, 2, 3, '#cbd5e1'); // caliper peeking out

  // 4. Arms: Left hand resting comfortably, Right hand tapping a wooden shipwright mallet!
  rect(c, cx - 12, torsoTop + 4, 5, 11, skin.sh);
  rect(c, cx - 11, torsoTop + 4, 2, 9, skin.base);
  fillPixelEllipse(c, cx - 10, torsoTop + 16, 3, 3, skin.base);

  // Right arm holding detailed wooden shipwright mallet
  const handX = cx + 14;
  const handY = torsoTop + 10 + Math.round(tapLift * 0.4);
  drawPixelLine(c, cx + 8, torsoTop + 6, handX, handY, skin.base, 5);
  drawPixelLine(c, cx + 8, torsoTop + 5, handX - 1, handY - 1, skin.hi, 2);
  fillPixelEllipse(c, handX + 1, handY, 3, 3, skin.hi);

  // Wooden shipwright mallet (handle + beveled oak head + brass band!)
  const mx = handX + 3;
  const my = handY - 10 + tapLift;
  drawPixelLine(c, handX + 1, handY + 2, mx, my + 2, wood.base, 3);
  drawPixelLine(c, handX + 1, handY + 1, mx, my + 2, wood.hi, 1);
  // Mallet head
  rect(c, mx - 5, my - 5, 11, 7, wood.sh2);
  rect(c, mx - 4, my - 4, 9, 5, wood.base);
  hline(c, mx - 4, mx + 4, my - 4, wood.hi2);
  rect(c, mx - 1, my - 4, 3, 5, '#facc15'); // brass collar band

  // 5. Wise Sculpted Sea-Turtle Head with Brass Spectacles & Sailor-Shipwright Cap!
  const headTop = 21 + bobY;
  const headBot = 44 + bobY;
  const headCx = cx + 2;

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.35) return 11.5 * (0.64 + (t / 0.35) * 0.34);
      if (t < 0.72) return 12.2;
      const u = (t - 0.72) / 0.28;
      return 12.2 * (1 - u * 0.38);
    },
    skin,
    { highlightRows: 3, shadowRows: 2, rimLeftHi: true }
  );
  // Gentle protruding wise turtle muzzle to the right
  fillPixelEllipse(c, headCx + 10, headTop + 15, 6, 5, skin.base);
  rect(c, headCx + 8, headTop + 11, 6, 2, skin.hi);
  // Gentle wise smile & snowy white elder chin tuft!
  hline(c, headCx + 5, headCx + 13, headTop + 17, skin.sh2);
  px(c, headCx + 4, headTop + 16, skin.sh2);
  fillPixelEllipse(c, headCx + 7, headTop + 21, 5, 3, '#f8fafc');
  rect(c, headCx + 5, headTop + 20, 5, 2, '#ffffff');
  // Subtle turtle temple scales
  rect(c, headCx - 8, headTop + 13, 3, 2, skin.hi);
  rect(c, headCx - 6, headTop + 17, 2, 2, skin.sh);

  // Gleaming Round Brass Spectacles & Kind Sparkling Eyes!
  const eyeY = headTop + 8;
  // Left spectacle frame + lens
  drawPixelEllipseRing(c, headCx - 2, eyeY + 2, 4, 4, 1, '#f59e0b');
  fillPixelEllipse(c, headCx - 2, eyeY + 2, 3, 3, '#e0f2fe');
  // Right spectacle frame + lens
  drawPixelEllipseRing(c, headCx + 8, eyeY + 2, 4, 4, 1, '#f59e0b');
  fillPixelEllipse(c, headCx + 8, eyeY + 2, 3, 3, '#e0f2fe');
  // Brass bridge & temple arm
  rect(c, headCx + 2, eyeY + 2, 2, 1, '#f59e0b');
  hline(c, headCx - 10, headCx - 6, eyeY + 2, '#d97706');

  if (blink) {
    hline(c, headCx - 4, headCx, eyeY + 2, NPC_OUTLINE);
    hline(c, headCx + 6, headCx + 10, eyeY + 2, NPC_OUTLINE);
  } else {
    rect(c, headCx - 3, eyeY + 1, 2, 3, '#1c120c');
    px(c, headCx - 3, eyeY + 1, '#ffffff');
    rect(c, headCx + 7, eyeY + 1, 2, 3, '#1c120c');
    px(c, headCx + 7, eyeY + 1, '#ffffff');
  }
  // Rosy friendly cheek dot
  rect(c, headCx - 6, eyeY + 6, 3, 2, '#fda4af');

  // Jaunty Navy Sailor-Shipwright Flat Cap with Brass Anchor Badge & Glossy Visor!
  fillSculptedShape(
    c,
    headCx,
    headTop - 7,
    headTop + 3,
    (t) => 13.8 * (0.68 + Math.sin(t * Math.PI) * 0.34),
    cap,
    { highlightRows: 2, shadowRows: 1, rimLeftHi: true }
  );
  // Crisp gold braid hatband & anchor badge
  hline(c, headCx - 12, headCx + 12, headTop + 2, '#facc15');
  rect(c, headCx + 1, headTop - 3, 4, 4, '#fde047');
  px(c, headCx + 2, headTop - 2, '#92400e');
  // Glossy dark cap visor jutting right
  rect(c, headCx + 6, headTop + 2, 12, 3, '#0f172a');
  hline(c, headCx + 8, headCx + 16, headTop + 2, '#475569');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  if (!outlined) return null;
  coralNpcCache.set(key, outlined);
  return outlined;
}

/** Exclusive NPC #2: 海龟老船匠「青壳」 — 72×96 Koi-Density sprite rendered at 36×48 world footprint */
export function drawNPC_TurtleShipwright(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rawT: number,
  skyMode: SkyMode
): void {
  const t = Number.isFinite(rawT) ? Math.max(0, rawT) : 0;
  const tapCycle = Math.floor(t * 2.6) % 4;
  const pose: TurtlePose =
    tapCycle === 0 ? 'tap0' : tapCycle === 1 ? 'tap1' : tapCycle === 2 ? 'idle0' : 'idle1';
  const blink = (t * 1000 + 850) % 4100 > 3940;

  const drawX = Math.round(x);
  const drawY = Math.round(y);

  // Crisp pixel sand contact shadow
  ctx.fillStyle = 'rgba(20, 12, 8, 0.30)';
  ctx.fillRect(drawX - 11, drawY - 2, 22, 4);
  ctx.fillRect(drawX - 9, drawY - 3, 18, 6);

  if (!drawNb3Sprite(ctx, 'outer_turtle_shipwright', drawX, drawY, { facing: 'left', moving: false, timeMs: t * 1000, scale: 1.0, drawShadow: false })) {
    const sprite = buildTurtleShipwrightSprite(pose, blink);
    if (sprite) {
      // Draw native 72×96 crisp sprite into exact 36×48 world footprint (1:1 density on 1280×720!)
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
    releaseCoralNpcCachePrefix('coral_turtle72_');
  }

  // Subtle moonlight glint on spectacles at night
  if (skyMode === 'night') {
    beginHiRes(ctx);
    try {
    drawPixelGlow(ctx, drawX * 2 + 4, drawY * 2 - 58, 16, '#67e8f9', 0.2, 2);
    } finally {
      endHiRes(ctx);
    }
  }
}

// ----------------------------------------------------------------------------
// NPC #3: 珊瑚海豚向导「泡泡」 (72×96 Offscreen-Cached Koi-Density Sprite)
// ----------------------------------------------------------------------------
type DolphinPose = 'leap_rise' | 'leap_crest' | 'leap_dive' | 'surface0' | 'surface1';

function buildDolphinGuideSprite(pose: DolphinPose, blink: boolean): HTMLCanvasElement | null {
  const key = `coral_dolphin72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = coralNpcCache.get(key);
  if (cached) return cached;

  const rawPair = createRawNpcCanvas();
  if (!rawPair) return null;
  const [raw, c] = rawPair;
  const azure = makeRamp('#38bdf8');
  const pastel = makeRamp('#7dd3fc');
  const belly = makeRamp('#f0f9ff');
  const finCol = makeRamp('#0ea5e9');

  if (pose === 'surface0' || pose === 'surface1') {
    // Cheerful 「泡泡」 poking sculpted head & waving flipper above turquoise water!
    const cx = 36;
    const bob = pose === 'surface1' ? -2 : 0;
    const headTop = 36 + bob;
    const headBot = 66 + bob;

    // Graceful curved dorsal fin peeking behind
    fillPixelPolygon(
      c,
      [
        [cx - 12, headTop + 14],
        [cx - 21, headTop - 1],
        [cx - 8, headTop + 5],
        [cx - 4, headTop + 18],
      ],
      finCol.base
    );
    drawPixelLine(c, cx - 18, headTop + 1, cx - 11, headTop + 12, finCol.hi2, 2);

    // Sculpted domed dolphin head & upper torso rising out of lagoon
    fillSculptedShape(
      c,
      cx,
      headTop,
      headBot,
      (t) => 14.5 * (0.48 + Math.sin(t * Math.PI * 0.85) * 0.56),
      pastel,
      { highlightRows: 3, shadowRows: 2, rimLeftHi: true }
    );
    // Pearl-white throat & belly patch
    fillSculptedShape(
      c,
      cx + 4,
      headTop + 14,
      headBot,
      (t) => 8.5 * (0.6 + t * 0.4),
      belly,
      { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
    );

    // Sculpted adorable bottlenose rostrum (snout) pointing right!
    fillPixelEllipse(c, cx + 16, headTop + 15, 9, 4, pastel.base);
    hline(c, cx + 10, cx + 22, headTop + 12, pastel.hi2);
    fillPixelEllipse(c, cx + 16, headTop + 17, 7, 2, belly.base);
    // Joyful dolphin smile line
    hline(c, cx + 10, cx + 20, headTop + 16, '#0369a1');
    px(c, cx + 9, headTop + 15, '#0369a1');

    // Playful pectoral flipper waving happily
    const flY = headTop + 21 + (pose === 'surface1' ? -3 : 0);
    drawPixelLine(c, cx - 6, headTop + 24, cx - 17, flY, finCol.base, 5);
    drawPixelLine(c, cx - 6, headTop + 23, cx - 16, flY - 1, finCol.hi, 2);

    // Expressive sparkling dolphin eye & coral-pink cheek blush
    const ey = headTop + 9;
    if (blink) {
      hline(c, cx + 4, cx + 8, ey + 2, NPC_OUTLINE);
      px(c, cx + 3, ey + 3, NPC_OUTLINE);
      px(c, cx + 9, ey + 3, NPC_OUTLINE);
    } else {
      rect(c, cx + 4, ey, 4, 5, '#0f172a');
      rect(c, cx + 5, ey + 3, 3, 2, '#0284c7');
      rect(c, cx + 4, ey + 1, 2, 2, '#ffffff');
      px(c, cx + 7, ey + 4, '#e0f2fe');
    }
    rect(c, cx + 2, ey + 6, 4, 2, '#fda4af');
  } else {
    // Graceful Mid-Air Arc Leap Poses (leap_rise / leap_crest / leap_dive) — ZERO blurry rotation!
    const tilt = pose === 'leap_rise' ? -1 : pose === 'leap_dive' ? 1 : 0;
    const cx = 36;
    const cy = 48;

    // 1. Sleek curved hydrodynamic dolphin spine (from tail fluke to nose!)
    const segs = 15;
    for (let i = 0; i < segs; i++) {
      const u = i / (segs - 1); // 0 = tail base, 1 = forehead
      const bx = cx - 22 + u * 40;
      const arch = -Math.sin(u * Math.PI) * 9;
      const slope = (u - 0.5) * tilt * 18;
      const by = cy + arch + slope;
      const rad = Math.max(3, Math.round(3.5 + Math.sin(Math.pow(u, 0.72) * Math.PI) * 7.8));

      fillPixelEllipse(c, bx, by, rad, Math.max(3, Math.round(rad * 0.84)), azure.sh);
      fillPixelEllipse(c, bx, by - 1, rad - 1, Math.max(2, Math.round(rad * 0.72)), pastel.base);
      if (u > 0.2 && u < 0.92) {
        // Sunlit top dorsal gleam
        rect(c, bx - 2, by - Math.round(rad * 0.7), 5, 2, pastel.hi2);
      }
      if (u > 0.35 && u < 0.95) {
        // Pearl-white underbelly contour
        fillPixelEllipse(
          c,
          bx + 1,
          by + Math.round(rad * 0.42),
          Math.max(2, Math.round(rad * 0.75)),
          Math.max(2, Math.round(rad * 0.4)),
          belly.base
        );
      }
    }

    // 2. Sculpted Curved Twin-Lobed Tail Flukes!
    const tx = cx - 23;
    const ty = cy - 0.5 * tilt * 18;
    fillPixelPolygon(
      c,
      [
        [tx + 3, ty],
        [tx - 9, ty - 11 - tilt * 3],
        [tx - 3, ty - 2],
        [tx - 10, ty + 8 - tilt * 2],
      ],
      finCol.base
    );
    drawPixelLine(c, tx + 1, ty - 1, tx - 7, ty - 9 - tilt * 3, finCol.hi2, 2);
    drawPixelLine(c, tx + 1, ty + 1, tx - 8, ty + 6 - tilt * 2, finCol.hi, 2);

    // 3. Swept Graceful Curved Dorsal Fin!
    const dfx = cx - 2;
    const dfy = cy - 12;
    fillPixelPolygon(
      c,
      [
        [dfx - 5, dfy + 5],
        [dfx - 9 - tilt * 3, dfy - 9],
        [dfx + 5, dfy + 3],
      ],
      finCol.base
    );
    drawPixelLine(c, dfx - 7 - tilt * 2, dfy - 7, dfx + 2, dfy + 2, finCol.hi2, 2);

    // 4. Swept Pectoral Flipper
    const pfx = cx + 4;
    const pfy = cy + 3 + tilt * 3;
    fillPixelPolygon(
      c,
      [
        [pfx - 2, pfy],
        [pfx - 8, pfy + 11],
        [pfx + 5, pfy + 3],
      ],
      finCol.base
    );
    drawPixelLine(c, pfx - 1, pfy + 1, pfx - 6, pfy + 9, finCol.hi, 2);

    // 5. Sculpted Bottlenose Rostrum (Snout), Sparkling Eye & Rosy Cheek!
    const nx = cx + 21;
    const ny = cy + 0.5 * tilt * 18 - 1;
    fillPixelEllipse(c, nx + 5, ny + tilt * 2, 7, 3, pastel.base);
    hline(c, nx + 1, nx + 10, ny - 2 + tilt * 2, pastel.hi2);
    hline(c, nx + 2, nx + 9, ny + 2 + tilt * 2, belly.base);
    // Joyful smile
    hline(c, nx - 1, nx + 7, ny + 1 + tilt * 2, '#0369a1');

    // Expressive sparkling eye
    const ex = cx + 13;
    const ey = cy + 0.35 * tilt * 18 - 6;
    if (blink) {
      hline(c, ex - 1, ex + 3, ey + 2, NPC_OUTLINE);
    } else {
      rect(c, ex, ey, 4, 4, '#0f172a');
      rect(c, ex + 1, ey + 2, 2, 2, '#0284c7');
      rect(c, ex, ey, 2, 2, '#ffffff');
    }
    rect(c, ex - 2, ey + 5, 3, 2, '#fda4af');
  }

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  if (!outlined) return null;
  coralNpcCache.set(key, outlined);
  return outlined;
}

/** Exclusive NPC #3: 珊瑚海豚向导「泡泡」 — 72×96 Koi-Density sprite leaping & splashing in lagoon */
export function drawNPC_DolphinGuide(
  ctx: CanvasRenderingContext2D,
  cx: number,
  waterY: number,
  rawT: number,
  skyMode: SkyMode
): void {
  const t = Number.isFinite(rawT) ? Math.max(0, rawT) : 0;
  const cycle = (t * 0.42) % 1; // ~2.4s playful arc loop
  const isLeaping = cycle < 0.58;
  const blink = (t * 1000 + 1600) % 3600 > 3440;

  if (isLeaping) {
    const p = cycle / 0.58; // 0..1 across graceful arc
    const dx = cx - 19 + p * 38;
    const dy = waterY - Math.sin(p * Math.PI) * 26;
    const pose: DolphinPose = p < 0.34 ? 'leap_rise' : p < 0.66 ? 'leap_crest' : 'leap_dive';
    const sprite = buildDolphinGuideSprite(pose, blink);

    if (sprite) {
      // Draw razor-sharp 72×96 offscreen sprite at 1:1 native pixel density (36×48 world)
      ctx.save();
      try {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        sprite,
        Math.round(dx - NPC_WORLD_W / 2),
        Math.round(dy - NPC_WORLD_H / 2),
        NPC_WORLD_W,
        NPC_WORLD_H
      );
      } finally {
        ctx.restore();
      }
    }

    // Crisp 1280×720 pixel concentric foam rings & water-droplet arcs on takeoff / splashdown!
    const splashNear = p < 0.24 || p > 0.76;
    if (splashNear) {
      beginHiRes(ctx);
      try {
      const sx = Math.round((p < 0.24 ? cx - 19 : cx + 19) * 2);
      const sy = Math.round(waterY * 2 + 4);
      const sp = p < 0.24 ? p / 0.24 : (p - 0.76) / 0.24;
      const ringCol =
        skyMode === 'night'
          ? `rgba(103, 232, 249, ${(0.88 * (1 - sp)).toFixed(2)})`
          : `rgba(255, 255, 255, ${(0.92 * (1 - sp)).toFixed(2)})`;
      drawPixelEllipseRing(ctx, sx, sy, 10 + sp * 28, 4 + sp * 8, 2, ringCol);
      drawPixelEllipseRing(ctx, sx, sy, 5 + sp * 16, 2 + sp * 4, 2, ringCol);

      // Arcing crisp pixel water droplets
      for (let d = 0; d < 7; d++) {
        const ang = -Math.PI * 0.16 - (d / 6) * Math.PI * 0.68;
        const dropX = sx + Math.cos(ang) * (8 + sp * 28);
        const dropY = sy + Math.sin(ang) * (12 + sp * 24) + sp * sp * 18;
        rect(
          ctx,
          dropX - 1,
          dropY - 1,
          d % 2 === 0 ? 4 : 3,
          d % 2 === 0 ? 4 : 3,
          skyMode === 'night' ? '#67e8f9' : '#ffffff'
        );
        px(ctx, dropX, dropY, '#bae6fd');
      }
      } finally {
        endHiRes(ctx);
      }
    }
  } else {
    // Between leaps: 「泡泡」 bobs happily at the surface waving her flipper & blowing bubbles!
    const surfPhase = (cycle - 0.58) / 0.42;
    const pose: DolphinPose = Math.floor(t * 4.5) % 2 === 0 ? 'surface0' : 'surface1';
    const sprite = buildDolphinGuideSprite(pose, blink);

    // Draw surface ripple ring behind/around dolphin
    const hx = Math.round(cx * 2);
    const hy = Math.round(waterY * 2 + 4);
    const rippleCol =
      skyMode === 'night' ? 'rgba(103, 232, 249, 0.72)' : 'rgba(240, 253, 250, 0.78)';
    beginHiRes(ctx);
    try {
      drawPixelEllipseRing(ctx, hx, hy, 24 + Math.sin(t * 4) * 3, 7, 2, rippleCol);
    } finally {
      endHiRes(ctx);
    }

    if (sprite) {
      // Clip bottom cleanly at the turquoise waterline so she emerges naturally from the sea!
      ctx.save();
      try {
      ctx.beginPath();
      ctx.rect(cx - 24, waterY - 36, 48, 39);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        sprite,
        Math.round(cx - NPC_WORLD_W / 2),
        Math.round(waterY - 30),
        NPC_WORLD_W,
        NPC_WORLD_H
      );
      } finally {
        ctx.restore();
      }
    }

    // Sparkling rising bubbles & water rim splash
    beginHiRes(ctx);
    try {
    rect(ctx, hx - 16, hy - 1, 32, 3, rippleCol);
    const b1Y = hy - 18 - surfPhase * 24;
    const b2Y = hy - 10 - surfPhase * 18;
    drawPixelEllipseRing(ctx, hx + 20, b1Y, 4, 4, 1, '#e0f2fe');
    px(ctx, hx + 19, b1Y - 1, '#ffffff');
    drawPixelEllipseRing(ctx, hx + 26, b2Y, 3, 3, 1, '#bae6fd');
    } finally {
      endHiRes(ctx);
    }
  }
}

// ============================================================================
// 9. Y-Sortable Native 1280×720 Props (Bamboo Barstool, Striped Beach Lounge Bench)
// ============================================================================

/** Cozy woven bamboo barstool beside 「彩羽椰汁吧」 (x=214, y=272) */
export function drawCoralBambooStool(ctx: CanvasRenderingContext2D, highlighted: boolean): void {
  beginHiRes(ctx);
  try {
  const x = 428;
  const y = 544;

  // Ground shadow
  ctx.save();
  try {
  ctx.globalAlpha = 0.26;
  fillPixelEllipse(ctx, x, y + 9, 15, 4, '#1e120a');
  } finally {
    ctx.restore();
  }

  // Splayed bamboo legs with hemp cross-lashing footrest
  drawPixelLine(ctx, x - 9, y - 2, x - 12, y + 10, '#23140e', 5);
  drawPixelLine(ctx, x - 9, y - 2, x - 12, y + 10, '#a16207', 3);
  drawPixelLine(ctx, x + 9, y - 2, x + 12, y + 10, '#23140e', 5);
  drawPixelLine(ctx, x + 9, y - 2, x + 12, y + 10, '#a16207', 3);
  // Bamboo footrest rung & lashings
  drawBevelPanel(ctx, x - 11, y + 3, 22, 4, '#ca8a04', '#23140e', 1);
  rect(ctx, x - 11, y + 3, 3, 4, '#d6b478');
  rect(ctx, x + 8, y + 3, 3, 4, '#d6b478');

  // Woven golden bamboo seat rim
  drawBevelPanel(
    ctx,
    x - 15,
    y - 8,
    30,
    9,
    '#eab308',
    highlighted ? '#fef08a' : '#23140e',
    2
  );
  // Plump turquoise tropical seat cushion
  drawBevelPanel(ctx, x - 12, y - 11, 24, 6, '#06b6d4', '#164e63', 1);
  rect(ctx, x - 9, y - 10, 14, 2, '#a5f3fc');

  } finally {
    endHiRes(ctx);
  }
}

/** Alias kept for full compatibility */
export const drawCoralBarStool = drawCoralBambooStool;

/** Cozy coral-and-cream striped wooden beach lounge bench under palms (x=266, y=314) */
export function drawCoralBeachBench(ctx: CanvasRenderingContext2D, highlighted: boolean): void {
  beginHiRes(ctx);
  try {
  const cx = 532;
  const y = 628;

  // Soft sand shadow
  ctx.save();
  try {
  ctx.globalAlpha = 0.26;
  fillPixelEllipse(ctx, cx, y + 9, 48, 7, '#1e120a');
  } finally {
    ctx.restore();
  }

  // Driftwood bench legs & cross brace
  drawBevelPanel(ctx, cx - 40, y - 16, 8, 25, '#784828', '#23140e', 2);
  drawBevelPanel(ctx, cx + 32, y - 16, 8, 25, '#784828', '#23140e', 2);
  drawBevelPanel(ctx, cx - 34, y - 2, 68, 5, '#8c562c', '#23140e', 1);

  // Slatted driftwood lounge frame
  drawBevelPanel(
    ctx,
    cx - 46,
    y - 22,
    92,
    19,
    '#b87a44',
    highlighted ? '#fef08a' : '#23140e',
    2
  );
  // Armrest caps
  drawBevelPanel(ctx, cx - 48, y - 24, 8, 12, '#c69363', '#23140e', 2);
  drawBevelPanel(ctx, cx + 40, y - 24, 8, 12, '#c69363', '#23140e', 2);

  // Coral-and-cream resort striped quilted beach cushion draped over slats!
  for (let i = 0; i < 6; i++) {
    const sx = cx - 39 + i * 13;
    const isCoral = i % 2 === 0;
    rect(ctx, sx, y - 20, 13, 15, isCoral ? '#fb7185' : '#fffbeb');
    rect(ctx, sx, y - 20, 13, 4, isCoral ? '#fda4af' : '#ffffff');
    rect(ctx, sx, y - 7, 13, 2, isCoral ? '#e11d48' : '#e2e8f0');
    rect(ctx, sx + 12, y - 20, 1, 15, 'rgba(69, 26, 3, 0.22)');
  }

  // Woven golden straw sunhat with crimson ribbon & tiny hibiscus resting on left corner!
  fillPixelEllipse(ctx, cx - 28, y - 22, 13, 4, '#23140e');
  fillPixelEllipse(ctx, cx - 28, y - 22, 11, 3, '#fde047');
  fillPixelEllipse(ctx, cx - 28, y - 25, 7, 4, '#23140e');
  fillPixelEllipse(ctx, cx - 28, y - 25, 6, 3, '#facc15');
  rect(ctx, cx - 33, y - 24, 10, 2, '#f43f5e');
  px(ctx, cx - 24, y - 25, '#fbcfe8');

  } finally {
    endHiRes(ctx);
  }
}

// ============================================================================
// 10. Warm Carved Bamboo Tiki Torches Flanking the Boardwalk
// ============================================================================

function drawTikiTorchHiRes(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  t: number,
  index: number,
  skyMode: SkyMode
): void {
  const fl = 0.88 + 0.12 * Math.sin(t * 6.4 + index * 2.1);
  const flameShift = Math.round(Math.sin(t * 9.5 + index * 1.7) * 1.5);

  // Cast shadow & warm torchlight sand pool
  ctx.save();
  try {
  ctx.globalAlpha = 0.26;
  fillPixelEllipse(ctx, tx, ty + 2, 10, 3, '#1e120a');
  } finally {
    ctx.restore();
  }
  if (skyMode !== 'day') {
    ctx.save();
    try {
    ctx.globalAlpha = (skyMode === 'night' ? 0.18 : 0.1) * fl;
    fillPixelEllipse(ctx, tx, ty + 2, 28, 8, '#fdba74');
    } finally {
      ctx.restore();
    }
  }

  // Bamboo torch pole with node rings
  drawBevelPanel(ctx, tx - 3, ty - 46, 7, 47, '#854d0e', '#23140e', 1);
  rect(ctx, tx - 1, ty - 44, 2, 43, '#ca8a04');
  rect(ctx, tx - 3, ty - 30, 7, 2, '#422006');
  rect(ctx, tx - 3, ty - 16, 7, 2, '#422006');

  // Woven bamboo torch basket cup & hemp lashing
  drawBevelPanel(ctx, tx - 7, ty - 56, 15, 12, '#a16207', '#23140e', 2);
  rect(ctx, tx - 5, ty - 54, 11, 2, '#fde047');
  rect(ctx, tx - 6, ty - 47, 13, 3, '#d6b478');

  // Animated multi-tone pixel flame crown!
  fillPixelEllipse(ctx, tx + flameShift * 0.5, ty - 60, 6, 7, '#ea580c');
  fillPixelEllipse(ctx, tx + flameShift, ty - 62, 5, 6, '#f97316');
  fillPixelEllipse(ctx, tx + flameShift, ty - 61, 3, 4, '#fde047');
  rect(ctx, tx - 1 + flameShift, ty - 62, 2, 3, '#ffffff');
  // Rising ember spark
  const emY = ty - 68 - Math.floor((t * 24 + index * 9) % 14);
  rect(ctx, tx + flameShift * 2, emY, 2, 2, '#fef08a');

  drawPixelGlow(
    ctx,
    tx,
    ty - 60,
    (skyMode === 'night' ? 52 : 28) * fl,
    '#fb923c',
    (skyMode === 'night' ? 0.42 : 0.22) * fl,
    4
  );
}

// ============================================================================
// 11. Foreground Drifting Pink Hibiscus Petals, Tropical Sparkles & Tree Shower
// ============================================================================

function drawPixelHibiscusPetalHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
  hiColor: string,
  tilt: number
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const s = Math.max(2, Math.round(size * 2));
  const dx = tilt > 0.25 ? 1 : tilt < -0.25 ? -1 : 0;
  rect(ctx, x - s, y - Math.floor(s * 0.4), s * 2 + 1, Math.max(2, Math.round(s * 1.4)), color);
  rect(ctx, x - Math.floor(s * 0.4) + dx, y - s, Math.max(2, Math.round(s * 1.4)), s * 2 + 1, color);
  rect(ctx, x - Math.floor(s * 0.3), y - Math.floor(s * 0.3), Math.max(1, s), Math.max(1, s), hiColor);
}

// Hoisted module-level tables for Coral Island atmospheric lighting & particles
// (Strictly ZERO shadowBlur, pure integer-pixel snapping, ZERO per-frame allocations)

const CORAL_PETAL_PAIRS: readonly (readonly [string, string])[] = [
  ['#f472b6', '#fbcfe8'],
  ['#fb7185', '#ffe4e6'],
  ['#ec4899', '#f9a8d4'],
  ['#fda4af', '#fff1f2'],
];

interface CoralPetalSeed {
  readonly x0: number;
  readonly y0: number;
  readonly speedY: number;
  readonly speedX: number;
  readonly swayAmp: number;
  readonly phase: number;
  readonly colIdx: number;
  readonly size: number;
}

const CORAL_PETAL_SEEDS: readonly CoralPetalSeed[] = Array.from({ length: 22 }, (_, i) => ({
  x0: hash2d(i, 641) * HIRES_W,
  y0: hash2d(i, 653) * HIRES_H,
  speedY: 20 + hash2d(i, 647) * 22,
  speedX: 24 + hash2d(i, 659) * 10,
  swayAmp: 28 + hash2d(i, 661) * 14,
  phase: i * 1.6,
  colIdx: i % 4,
  size: i % 3 === 0 ? 1.6 : 1.15,
}));

interface CoralFireflySeed {
  readonly x0: number;
  readonly y0: number;
  readonly phase: number;
  readonly speed: number;
  readonly isWarm: boolean;
  readonly isCross: boolean;
}

const CORAL_FIREFLY_SEEDS: readonly CoralFireflySeed[] = Array.from({ length: 28 }, (_, m) => ({
  x0: hash2d(m, 719) * HIRES_W,
  y0: hash2d(m, 727) * 260,
  phase: m * 2.1,
  speed: 2.6 + hash2d(m, 733) * 1.6,
  isWarm: m % 3 !== 2,
  isCross: m % 5 === 0,
}));

interface CoralOceanGlintSeed {
  readonly x: number;
  readonly y: number;
  readonly speed: number;
  readonly phase: number;
  readonly isSunPath: boolean;
  readonly isLarge: boolean;
}

// 36 crisp tropical ocean diamond sun-glints strictly inside y = 162..216 (below horizon & behind palms!)
const CORAL_OCEAN_GLINT_SEEDS: readonly CoralOceanGlintSeed[] = Array.from({ length: 36 }, (_, i) => {
  const isSunPath = i < 16;
  const x = isSunPath
    ? Math.round(274 + hash2d(i, 809) * 94)
    : Math.round(18 + hash2d(i, 811) * (CORAL_W - 36));
  const y = isSunPath
    ? Math.round(162 + hash2d(i, 821) * 52)
    : Math.round(164 + hash2d(i, 823) * 50);
  return {
    x,
    y,
    speed: 2.2 + hash2d(i, 827) * 2.1,
    phase: i * 1.73,
    isSunPath,
    isLarge: isSunPath ? i % 2 === 0 : i % 3 === 0,
  };
});

interface CoralPearlMoteSeed {
  readonly x: number;
  readonly y: number;
  readonly phase: number;
  readonly speed: number;
  readonly colIdx: number;
}

const CORAL_PEARL_MOTE_COLORS: readonly string[] = ['#fffbeb', '#fbcfe8', '#a5f3fc', '#fde68a'];

// 12 delicate pearlescent shimmer motes tracing the Pearl Gate Arch rim (cx=384, cy=206)
const CORAL_PEARL_ARCH_MOTES: readonly CoralPearlMoteSeed[] = Array.from({ length: 12 }, (_, i) => {
  const ang = -Math.PI * 0.92 + (i / 11) * Math.PI * 1.84;
  const rx = 34 + (i % 3) * 4;
  const ry = 36 + ((i + 1) % 3) * 4;
  return {
    x: Math.round(384 + Math.cos(ang) * rx),
    y: Math.round(204 + Math.sin(ang) * ry),
    phase: i * 1.47,
    speed: 2.0 + (i % 4) * 0.45,
    colIdx: i % 4,
  };
});

interface CoralLanternPoolDef {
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

const CORAL_EVENING_POOLS_PURIFIED: readonly CoralLanternPoolDef[] = [
  // Sailboat dock hanging brass lantern
  { x: 99, y: 214, rx: 22, ry: 16, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.84, phase: 0.4 },
  // Boardwalk tiki torch #1 + warm sand spill
  { x: 122, y: 236, rx: 22, ry: 16, outerCol: '#f97316', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.88, phase: 1.2 },
  { x: 122, y: 266, rx: 28, ry: 10, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.56, phase: 1.2 },
  // Coconut Tiki Bar cozy thatch eaves & counter glow + warm sand patio spill
  { x: 177, y: 218, rx: 36, ry: 22, outerCol: '#f97316', midCol: '#fbbf24', coreCol: '#fef9c3', weight: 0.92, phase: 2.1 },
  { x: 177, y: 266, rx: 44, ry: 13, outerCol: '#f59e0b', midCol: '#fde047', coreCol: '#fef9c3', weight: 0.62, phase: 2.1 },
  // Boardwalk tiki torch #2 + warm sand spill
  { x: 332, y: 236, rx: 22, ry: 16, outerCol: '#f97316', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.88, phase: 3.1 },
  { x: 332, y: 266, rx: 28, ry: 10, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.56, phase: 3.1 },
  // Boardwalk tiki torch #3 + warm sand spill
  { x: 454, y: 236, rx: 22, ry: 16, outerCol: '#f97316', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.88, phase: 4.0 },
  { x: 454, y: 266, rx: 28, ry: 10, outerCol: '#f59e0b', midCol: '#fbbf24', coreCol: '#fef08a', weight: 0.56, phase: 4.0 },
  // Restored Golden Galleon warm deck lantern glow (additive halo only; ship coordinates untouched!)
  { x: 563, y: 186, rx: 38, ry: 22, outerCol: '#f59e0b', midCol: '#fde047', coreCol: '#fffbeb', weight: 0.78, phase: 4.9 },
];

const CORAL_EVENING_POOLS_CURSED: readonly CoralLanternPoolDef[] = [
  ...CORAL_EVENING_POOLS_PURIFIED.slice(0, 9),
  // Ghost Ship spectral cyan deck lantern glow (additive halo only; ship coordinates untouched!)
  { x: 563, y: 186, rx: 38, ry: 22, outerCol: '#06b6d4', midCol: '#22d3ee', coreCol: '#a5f3fc', weight: 0.8, phase: 4.9 },
];

const CORAL_HD_WATER_RECT = {
  x: 0,
  y: 160,
  w: CORAL_W,
  h: 66,
  archetype: 'coral' as const,
  swashHeight: 7,
  pxSize: 2,
  flowDir: 1 as const,
};

const CORAL_LIVE_OPTS_PURIFIED = { cursed: false } as const;
const CORAL_LIVE_OPTS_CURSED = { cursed: true } as const;

// Exact boat/ship configs hoisted to module level (100% identical coordinates & waterline clips!)
const CORAL_SAILBOAT_OPTS_PURIFIED = {
  phase: 0.4,
  bobAmp: 1.6,
  tiltAmp: 0.02,
  clipBottomY: 224,
  waterlineY: 224,
  foamWidth: 48,
  foamColor: 'rgba(224, 247, 255, 0.72)',
} as const;

const CORAL_SAILBOAT_OPTS_CURSED = {
  phase: 0.4,
  bobAmp: 1.6,
  tiltAmp: 0.02,
  clipBottomY: 224,
  waterlineY: 224,
  foamWidth: 48,
  foamColor: 'rgba(103, 232, 249, 0.64)',
} as const;

const CORAL_GHOSTSHIP_OPTS_PURIFIED = {
  phase: 2.1,
  bobAmp: 1.8,
  tiltAmp: 0.014,
  clipBottomY: 231,
  waterlineY: 231,
  foamWidth: 116,
  foamColor: 'rgba(224, 247, 255, 0.78)',
} as const;

const CORAL_GHOSTSHIP_OPTS_CURSED = {
  phase: 2.1,
  bobAmp: 1.8,
  tiltAmp: 0.014,
  clipBottomY: 231,
  waterlineY: 231,
  foamWidth: 116,
  foamColor: 'rgba(103, 232, 249, 0.74)',
} as const;

const CORAL_PALM_MID_1 = { phase: 0.3, swayAmp: 0.04 } as const;
const CORAL_PALM_MID_2 = { phase: 1.6, swayAmp: 0.042, flipX: true } as const;
const CORAL_PALM_MID_3 = { phase: 2.9, swayAmp: 0.04 } as const;
const CORAL_PALM_FG_LEFT = { phase: 0.9, swayAmp: 0.038 } as const;
const CORAL_PALM_FG_RIGHT = { phase: 2.3, swayAmp: 0.038, flipX: true } as const;

const CORAL_PARROT_DRAW_OPTS = {
  facing: 'right' as const,
  moving: false,
  timeMs: 0,
  scale: 0.72,
  drawShadow: false,
  entityKey: 'coral_parrot_bartender',
};

/** Stepped-pixel 3-band elliptical halo (zero shadowBlur, integer snapped, zero allocs) */
function drawCoralSteppedHalo(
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
 * Crisp tropical sun-sparkle diamond glints rendered STRICTLY inside L0.5 ocean water band
 * (below horizon islands y=162..216, strictly BEHIND all boats and coconut palm trunks/canopies!).
 */
function drawCoralOceanSunDiamondGlints(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  ghostShipCleared: boolean
): void {
  const isDay = skyMode === 'day';
  const isSunset = skyMode === 'sunset';
  const armCol = isDay
    ? '#fef9c3'
    : isSunset
      ? '#fde68a'
      : ghostShipCleared
        ? '#bae6fd'
        : '#67e8f9';
  const coreCol = isDay ? '#ffffff' : isSunset ? '#fffbeb' : '#e0f2fe';
  const strength = isDay ? 1.0 : isSunset ? 0.85 : 0.62;

  ctx.save();
  try {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < CORAL_OCEAN_GLINT_SEEDS.length; i++) {
    const gl = CORAL_OCEAN_GLINT_SEEDS[i]!;
    const tw = Math.sin(t * gl.speed + gl.phase);
    if (tw <= 0.44) continue;

    const drift = Math.round(Math.sin(t * 1.15 + gl.phase) * 2);
    const gx = gl.x + drift;
    const gy = gl.y;
    const intensity = Math.min(1, (tw - 0.44) / 0.56) * strength;

    if (tw > 0.72 && (gl.isLarge || isDay)) {
      // Crisp 4-point pixel diamond star glint on sparkling tropical water!
      const arm = tw > 0.88 && gl.isSunPath ? 3 : 2;
      ctx.globalAlpha = intensity * 0.78;
      ctx.fillStyle = armCol;
      ctx.fillRect(gx - arm, gy, arm * 2 + 1, 1);
      ctx.fillRect(gx, gy - arm, 1, arm * 2 + 1);
      if (arm === 3) {
        ctx.fillRect(gx - 1, gy - 1, 3, 3);
      }
      ctx.globalAlpha = Math.min(1, intensity * 0.96);
      ctx.fillStyle = coreCol;
      ctx.fillRect(gx, gy, 1, 1);
    } else {
      // Crisp horizontal sunlit wavelet diamond micro-glint
      ctx.globalAlpha = intensity * 0.72;
      ctx.fillStyle = armCol;
      ctx.fillRect(gx - 1, gy, 3, 1);
      ctx.globalAlpha = intensity * 0.9;
      ctx.fillStyle = coreCol;
      ctx.fillRect(gx, gy, 1, 1);
    }
  }
  } finally {
    ctx.restore();
  }
}

/** Subtle warm pearlescent shimmer around the Pearl Gate Arch (cx=384, cy=206) */
function drawPearlArchShimmer(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  pearlGlowElapsedSec: number | null
): void {
  const boost = pearlGlowElapsedSec !== null && pearlGlowElapsedSec < 5 ? 1.45 : 1.0;
  const baseStrength = (skyMode === 'day' ? 0.34 : skyMode === 'sunset' ? 0.58 : 0.72) * boost;
  const breathe = 0.86 + 0.14 * Math.sin(t * 2.1);

  ctx.save();
  try {
  ctx.globalCompositeOperation = 'lighter';

  // Soft warm ivory / rose-pearl stepped-pixel glow centered on the pearl arch crest
  drawCoralSteppedHalo(
    ctx,
    384,
    204,
    40,
    38,
    '#fbcfe8',
    '#fde68a',
    '#fffbeb',
    Math.min(1.0, baseStrength * 0.52 * breathe)
  );

  // Delicate twinkling integer-pixel pearlescent diamond motes hugging the clam-arch contour
  for (let i = 0; i < CORAL_PEARL_ARCH_MOTES.length; i++) {
    const mt = CORAL_PEARL_ARCH_MOTES[i]!;
    const tw = Math.sin(t * mt.speed + mt.phase);
    if (tw <= 0.32) continue;
    const mx = mt.x;
    const my = Math.round(mt.y + Math.sin(t * 1.4 + mt.phase) * 1.5);
    const alpha = Math.min(0.95, (tw - 0.32) * 1.15 * baseStrength);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = CORAL_PEARL_MOTE_COLORS[mt.colIdx]!;
    ctx.fillRect(mx, my, 1, 1);
    if (tw > 0.74) {
      ctx.fillRect(mx - 1, my, 3, 1);
      ctx.fillRect(mx, my - 1, 1, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx, my, 1, 1);
    }
  }

  } finally {
    ctx.restore();
  }
}

/** Gentle evening warm lantern & tiki-torch stepped-pixel pools on boardwalk & sand */
function drawCoralEveningLanternPools(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  ghostShipCleared: boolean
): void {
  if (skyMode === 'day') return;
  const modeStrength = skyMode === 'night' ? 0.9 : 0.56;
  const pools = ghostShipCleared ? CORAL_EVENING_POOLS_PURIFIED : CORAL_EVENING_POOLS_CURSED;

  ctx.save();
  try {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < pools.length; i++) {
    const p = pools[i]!;
    const flicker = 0.88 + 0.12 * Math.sin(t * 4.2 + p.phase) + 0.04 * Math.sin(t * 8.6 + p.phase * 1.4);
    drawCoralSteppedHalo(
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

let lastCoralSceneUsedHd = false;

export function renderCoralForegroundParticles(
  ctx: CanvasRenderingContext2D,
  rawTimeMs: number,
  skyMode: SkyMode,
  burstPetals?: readonly CoralBurstPetal[],
  drawParticles = true
): void {
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const t = timeMs / 1000;
  const fxT = isPixelcoreReducedMotion() ? 0 : t;
  const seaBreeze = Math.sin(fxT * 0.45) * 20;

  // 0. Foreground corner coconut palms drawn AFTER actors so characters never walk in front of south-rooted trunks
  if (lastCoralSceneUsedHd) {
    const fxTimeMs = isPixelcoreReducedMotion() ? 0 : timeMs;
    drawSwayingIndependentTree(ctx, 'props', 'nature_coral_palm', 22, 357, 88, 97, fxTimeMs, CORAL_PALM_FG_LEFT);
    drawSwayingIndependentTree(ctx, 'props', 'nature_coral_palm', 618, 357, 88, 97, fxTimeMs, CORAL_PALM_FG_RIGHT);
  }

  beginHiRes(ctx);
  try {
    if (!lastCoralSceneUsedHd) {
      drawCurvedCoconutPalmHiRes(ctx, 20, 708, 128, 36, 0.84, fxT, 7.2, skyMode);
      drawCurvedCoconutPalmHiRes(ctx, 1264, 708, 132, -36, 0.86, fxT, 8.6, skyMode);
    }

    if (!drawParticles) {
      return;
    }

    // 1. Ambient drifting pink hibiscus petals & sea-breeze blossoms (zero per-frame allocs!)
    for (let i = 0; i < CORAL_PETAL_SEEDS.length; i++) {
      const pt = CORAL_PETAL_SEEDS[i]!;
      const rawX = pt.x0 - fxT * pt.speedX + seaBreeze + Math.sin(fxT * 2.0 + pt.phase) * pt.swayAmp;
      const x = Math.round(((rawX % HIRES_W) + HIRES_W) % HIRES_W);
      const y = Math.round((pt.y0 + fxT * pt.speedY) % HIRES_H);
      const tilt = Math.sin(fxT * 3.5 + pt.phase * 1.3);
      const pair = CORAL_PETAL_PAIRS[pt.colIdx]!;
      drawPixelHibiscusPetalHiRes(ctx, x, y, pt.size, pair[0], pair[1], tilt);
    }

    // 2. Interactive palm-shake hibiscus petals & golden tropical sparkles!
    if (burstPetals && burstPetals.length > 0) {
      ctx.save();
      try {
        for (let i = 0; i < burstPetals.length; i++) {
          const pt = burstPetals[i]!;
          const p = Math.min(1, pt.life / pt.maxLife);
          const alpha = Math.max(0, 1 - p * p);
          ctx.globalAlpha = alpha;
          if (pt.isSparkle) {
            drawPixelSparkleHiRes(ctx, pt.x * 2, pt.y * 2, (pt.size + 0.6) * 2, pt.color);
          } else {
            const tilt = Math.sin(fxT * 5.2 + pt.phase);
            drawPixelHibiscusPetalHiRes(ctx, pt.x * 2, pt.y * 2, pt.size, pt.color, pt.hiColor, tilt);
          }
        }
      } finally {
        ctx.restore();
      }
    }

    // 3. Gentle evening beach-fireflies & bioluminescent sea-mist motes (zero string allocs!)
    const moteCount = skyMode === 'night' ? 28 : skyMode === 'sunset' ? 18 : 8;
    ctx.save();
    try {
      for (let m = 0; m < moteCount; m++) {
        const mt = CORAL_FIREFLY_SEEDS[m]!;
        const rawX = mt.x0 + Math.sin(fxT * 0.82 + mt.phase) * 32;
        const mx = Math.round(((rawX % HIRES_W) + HIRES_W) % HIRES_W);
        const my = Math.round(448 + (((mt.y0 - fxT * 9.5) % 260) + 260) % 260);
        const tw = 0.22 + 0.78 * Math.abs(Math.sin(fxT * mt.speed + mt.phase * 1.14));

        // Warm golden beach-fireflies at sunset/night + subtle bioluminescent aqua sea-mist sparkles
        const col =
          skyMode === 'night'
            ? mt.isWarm
              ? '#fef08a'
              : '#67e8f9'
            : skyMode === 'sunset'
              ? mt.isWarm
                ? '#fde047'
                : '#fdba74'
              : mt.isWarm
                ? '#fef08a'
                : '#fbcfe8';

        // Subtle stepped warm halo around peaking evening beach-fireflies
        if (skyMode !== 'day' && tw > 0.62) {
          ctx.globalAlpha = (tw - 0.5) * 0.36;
          rect(ctx, mx - 3, my - 3, 9, 9, mt.isWarm ? '#fbbf24' : '#22d3ee');
        }

        ctx.globalAlpha = tw * (skyMode === 'day' ? 0.65 : 0.88);
        rect(ctx, mx, my, 3, 3, col);
        if (mt.isCross && tw > 0.76) {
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
// 12. Main Backdrop Scene Renderer (640×360 Logical Canvas -> 1280×720 Native)
// ============================================================================

export interface RenderCoralLightingParams {
  timeMs: number;
  skyMode: SkyMode;
  pearlGlowElapsedSec: number | null;
  ghostShipCleared?: boolean;
  reducedMotion?: boolean;
}

export interface RenderCoralSceneParams extends RenderCoralLightingParams {
  hoveredId: string | null;
  skipLighting?: boolean;
}

/**
 * Pixelcore 2D Tropical Lagoon Lighting Pass (640×360 logical space).
 * Call AFTER drawing Y-sorted actors + foreground palms so characters are illuminated
 * authentically at sunset/night and tiki-torch / pearl / bioluminescent pools sit properly.
 */
export function renderCoralLightingPass(
  ctx: CanvasRenderingContext2D,
  params: RenderCoralLightingParams
): void {
  const { timeMs: rawTimeMs, skyMode, pearlGlowElapsedSec } = params;
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const ghostShipCleared = Boolean(params.ghostShipCleared);
  const reducedMotion = params.reducedMotion ?? isPixelcoreReducedMotion();
  const t = timeMs / 1000;
  const isDay = skyMode === 'day';
  const isSunset = skyMode === 'sunset';
  const poolScale = isDay ? 0.24 : isSunset ? 0.74 : 1.0;
  const pearlBoost = pearlGlowElapsedSec !== null ? 1.35 : 1.0;
  const lagoonSpecRgb = isDay ? '210, 250, 255' : isSunset ? '255, 192, 138' : '74, 238, 252';

  const coralPools: NonNullable<PixelcoreLightingPreset['pools']> = [
    // Warm carved bamboo tiki torches lining the boardwalk (1280x720 ÷ 2)
    { x: 122, y: 256, radius: 52, rgb: '255, 166, 74', intensity: 0.32 * poolScale, aspect: 0.74, flicker: 0.1, seed: 601 },
    { x: 332, y: 256, radius: 54, rgb: '255, 166, 74', intensity: 0.32 * poolScale, aspect: 0.74, flicker: 0.1, seed: 602 },
    { x: 454, y: 256, radius: 52, rgb: '255, 166, 74', intensity: 0.32 * poolScale, aspect: 0.74, flicker: 0.1, seed: 603 },
    // Coconut Tiki Bar warm counter glow & sand patio spill
    { x: 178, y: 218, radius: 64, rgb: '255, 190, 94', intensity: 0.3 * poolScale, aspect: 0.78, flicker: 0.05, seed: 604 },
    { x: 178, y: 268, radius: 70, rgb: '255, 196, 108', intensity: 0.18 * poolScale, aspect: 0.34, seed: 605 },
    // Sailboat dock lantern, Pearl Clam Arch luminescence & Ghost Clipper spectral pier glow
    { x: 60, y: 214, radius: 52, rgb: '255, 202, 114', intensity: 0.24 * poolScale, aspect: 0.74, flicker: 0.04, seed: 606 },
    {
      x: 384,
      y: 212,
      radius: 58,
      rgb: isDay ? '255, 230, 196' : '168, 232, 255',
      intensity: Math.min(0.42, 0.26 * poolScale * pearlBoost),
      aspect: 0.78,
      flicker: 0.04,
      seed: 607,
    },
    // Ghost Clipper spectral lanterns (corrupted) vs Restored Golden Tall Ship brass deck lanterns (purified)
    ghostShipCleared
      ? { x: 562, y: 186, radius: 74, rgb: '255, 206, 112', intensity: 0.34 * Math.max(0.35, poolScale), aspect: 0.78, flicker: 0.05, seed: 608 }
      : { x: 562, y: 186, radius: 72, rgb: '56, 232, 210', intensity: 0.34 * Math.max(0.45, poolScale), aspect: 0.76, flicker: 0.15, seed: 608 },
    ghostShipCleared
      ? { x: 604, y: 192, radius: 46, rgb: '255, 214, 128', intensity: 0.24 * Math.max(0.35, poolScale), aspect: 0.76, flicker: 0.04, seed: 620 }
      : { x: 604, y: 194, radius: 46, rgb: '167, 139, 250', intensity: 0.22 * Math.max(0.4, poolScale), aspect: 0.74, flicker: 0.15, seed: 620 },
  ];

  if (!isDay) {
    // Bioluminescent cyan night-tide surf pools glowing along the wet coral shoreline!
    const bioScale = isSunset ? 0.45 : 1.0;
    coralPools.push(
      { x: 168, y: 244, radius: 64, rgb: '42, 232, 248', intensity: 0.22 * bioScale, aspect: 0.32, flicker: 0.05, seed: 609 },
      { x: 286, y: 248, radius: 72, rgb: '56, 240, 252', intensity: 0.24 * bioScale, aspect: 0.32, flicker: 0.05, seed: 610 },
      { x: 408, y: 244, radius: 68, rgb: '42, 232, 248', intensity: 0.22 * bioScale, aspect: 0.32, flicker: 0.05, seed: 611 },
      { x: 526, y: 246, radius: 62, rgb: '56, 240, 252', intensity: 0.22 * bioScale, aspect: 0.32, flicker: 0.05, seed: 612 }
    );
  }

  const coralLighting: PixelcoreLightingPreset = {
    ambientRgb: isSunset ? '44, 18, 46' : '8, 18, 42',
    ambientAlpha: isDay ? 0 : isSunset ? 0.08 : 0.15,
    edgeVignetteAlpha: isDay ? 0 : isSunset ? 0.09 : 0.14,
    gradeRgb: isSunset ? '255, 166, 108' : undefined,
    gradeAlpha: isSunset ? 0.035 : 0,
    shafts: isDay
      ? [
          {
            x: 196,
            y: 12,
            width: 80,
            slantX: 62,
            height: 240,
            rgb: '255, 242, 188',
            alpha: 0.09,
            floorLanding: false,
            motes: 5,
            seed: 613,
          },
          {
            x: 416,
            y: 10,
            width: 74,
            slantX: 52,
            height: 232,
            rgb: '255, 244, 198',
            alpha: 0.08,
            floorLanding: false,
            motes: 5,
            seed: 614,
          },
        ]
      : isSunset
        ? [
            {
              x: 224,
              y: 18,
              width: 86,
              slantX: 66,
              height: 236,
              rgb: '255, 184, 122',
              alpha: 0.11,
              floorLanding: false,
              motes: 6,
              seed: 615,
            },
          ]
        : [
            {
              x: 274,
              y: 16,
              width: 78,
              slantX: 44,
              height: 234,
              rgb: '126, 224, 255',
              alpha: 0.11,
              floorLanding: false,
              motes: 7,
              seed: 616,
            },
          ],
    pools: coralPools,
    speculars: [
      // Turquoise / sunset / bioluminescent lagoon water specular bounce streaks
      { x: 164, y: 196, width: 92, height: 18, rgb: lagoonSpecRgb, alpha: isDay ? 0.18 : 0.24, seed: 617 },
      { x: 324, y: 208, width: 118, height: 20, rgb: lagoonSpecRgb, alpha: isDay ? 0.2 : 0.26, seed: 618 },
      { x: 468, y: 196, width: 88, height: 16, rgb: lagoonSpecRgb, alpha: isDay ? 0.17 : 0.24, seed: 619 },
    ],
    framing: 'none',
  };
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;
  applyCoralLighting(ctx, t, coralLighting, reducedMotion);
  } finally {
    ctx.restore();
  }
}

export function renderCoralIslandScene(
  ctx: CanvasRenderingContext2D,
  params: RenderCoralSceneParams
): void {
  const { timeMs: rawTimeMs, skyMode, hoveredId, pearlGlowElapsedSec } = params;
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;
  const ghostShipCleared = Boolean(params.ghostShipCleared);
  const reducedMotion = params.reducedMotion ?? isPixelcoreReducedMotion();
  const t = timeMs / 1000;
  const fxT = reducedMotion ? 0 : t;
  const fxTimeMs = reducedMotion ? 0 : timeMs;
  const coralSceneId = ghostShipCleared ? 'outer_coral' : 'outer_coral_cursed';
  if (drawHdSceneBackdrop(ctx, coralSceneId, CORAL_W, CORAL_H, skyMode)) {
    lastCoralSceneUsedHd = true;
    releaseFallbackBackdropCaches();
    // === TRUE MULTI-LAYER SCENE GRAPH ON ZERO-STRUCTURE CORAL CLEAN PLATE ===
    // L0.5: 7-FPS stepped pixel coral lagoon surf & shimmering water/sun diamond glints rendered STRICTLY UNDER
    //       all boats, coconut palms, Tiki Bar, Pearl Arch, and Dolphin (zero water-bleed over foreground!).
    ctx.save();
    try {
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = skyMode === 'night' ? 0.78 : 0.92;
    ctx.beginPath();
    // Open lagoon water below distant horizon islands (y=160..222) + center beach shoreline swash (y=222..226)
    ctx.rect(0, 160, CORAL_W, 62);
    ctx.rect(110, 222, 368, 4);
    ctx.clip();
    drawSteppedPixelWaterSurface(ctx, CORAL_HD_WATER_RECT, fxT);
    drawHdSceneLiveMotion(
      ctx,
      coralSceneId,
      fxTimeMs,
      skyMode,
      ghostShipCleared ? CORAL_LIVE_OPTS_PURIFIED : CORAL_LIVE_OPTS_CURSED
    );
    drawCoralOceanSunDiamondGlints(ctx, fxT, skyMode, ghostShipCleared);
    } finally {
      ctx.restore();
    }

    // L1: True alpha-isolated independent bobbing Left Sailboat & Right Ghost Ship / Purified Galleon!
    drawIndependentBobbingBoat(
      ctx,
      'prop_coral_sailboat',
      45,
      232,
      66,
      62,
      fxTimeMs,
      ghostShipCleared ? CORAL_SAILBOAT_OPTS_PURIFIED : CORAL_SAILBOAT_OPTS_CURSED
    );
    // Raised proud hull waterline (3px keel draft instead of 16px) aligned flush with the grey
    // gangplank staircase top (y=231) so all 3 lower cabin windows, lanterns & figurehead float proudly!
    drawIndependentBobbingBoat(
      ctx,
      ghostShipCleared ? 'landmark_ghostship_purified' : 'landmark_ghostship_cursed',
      563,
      234,
      142,
      116,
      fxTimeMs,
      ghostShipCleared ? CORAL_GHOSTSHIP_OPTS_PURIFIED : CORAL_GHOSTSHIP_OPTS_CURSED
    );

    // L2a: Live Lagoon Dolphin Guide 泡泡 + 3 Independent Swaying Midground Coconut Palms!
    drawNPC_DolphinGuide(ctx, 318, 218, fxT, skyMode);
    drawSwayingIndependentTree(ctx, 'props', 'nature_coral_palm', 100, 256, 105, 105, fxTimeMs, CORAL_PALM_MID_1);
    drawSwayingIndependentTree(ctx, 'props', 'nature_coral_palm', 266, 261, 112, 112, fxTimeMs, CORAL_PALM_MID_2);
    drawSwayingIndependentTree(ctx, 'props', 'nature_coral_palm', 449, 258, 108, 108, fxTimeMs, CORAL_PALM_MID_3);

    // L2b: Independent Coconut Tiki Bar (+ Parrot Bartender!) & Independent Transparent Pearl-Clam Arch!
    drawModularSpriteBottom(ctx, 'buildings', 'bld_coral_tiki_bar', 177, 258, 126, 105);
    ctx.save();
    try {
    ctx.beginPath();
    ctx.rect(141, 202, 72, 28);
    ctx.clip();
    CORAL_PARROT_DRAW_OPTS.timeMs = fxTimeMs;
    if (drawNb3Sprite(ctx, 'outer_parrot_bartender', 177, 246, CORAL_PARROT_DRAW_OPTS)) {
      releaseCoralNpcCachePrefix('coral_parrot72_');
    }
    } finally {
      ctx.restore();
    }

    drawModularSpriteBottom(ctx, 'buildings', 'bld_coral_pearl_arch', 384, 262, 98, 112);

    // L2.5: Subtle warm pearlescent shimmer around Pearl Gate Arch & evening warm lantern/tiki pools
    drawPearlArchShimmer(ctx, fxT, skyMode, pearlGlowElapsedSec);
    drawCoralEveningLanternPools(ctx, fxT, skyMode, ghostShipCleared);
    if (!params.skipLighting) {
      renderCoralLightingPass(ctx, params);
    }
    return;
  }

  lastCoralSceneUsedHd = false;
  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;

  // --- PHASE 1: Native 1280×720 Sky, Horizon Islands, Lagoon Reefs & Fish ---
  beginHiRes(ctx);
  try {

  // 1. Cached Bayer 4×4 Dithered Tropical Sky, Distant Volcanic Atolls & Layered Coral Sea
  const backdrop = getStaticCoralBackdrop(skyMode);
  if (backdrop) {
    ctx.drawImage(backdrop, 0, 0, HIRES_W, HIRES_H);
  }

  // 2. Twinkling Stars, Celestial Sun/Moon, 3-Tone Sculpted Clouds & Multi-Frame Seagulls
  drawSkyDynamicElements(ctx, t, skyMode);

  // 3. Underwater Coral Fans, Shimmering Wavelets & Leaping Tropical Fish
  drawUnderwaterCoralAndFish(ctx, t, skyMode);

  } finally {
    endHiRes(ctx);
  }

  // --- PHASE 2: Exclusive NPC #3: 72×96 Koi-Density Dolphin Guide 「泡泡」 ---
  drawNPC_DolphinGuide(ctx, 318, 218, t, skyMode);

  // --- PHASE 3: Native 1280×720 Shoreline, Boardwalk, Palms, Landmarks & Torches ---
  beginHiRes(ctx);
  try {

  // 4. Scalloped Wet-Sand Shoreline, Curling Seafoam, Night Bioluminescent Plankton,
  //    Golden Sand Dunes & Continuous Driftwood-Plank Beach Boardwalk with Rope Railings!
  drawBeachSandAndBoardwalk(ctx, t, skyMode);

  // 5. Swaying Sculpted Pixel Coconut Palms framing the lagoon & beach!
  const bgPalms: readonly [number, number, number, number, number, number][] = [
    [234, 512, 148, -32, 0.96, 0.4],
    [504, 522, 168, 36, 1.08, 1.5],
    [564, 518, 134, -24, 0.88, 2.7],
    [876, 514, 154, 30, 0.98, 3.8],
    [928, 510, 126, -20, 0.84, 5.1],
  ];
  for (const [px0, py0, h, lean, sc, sd] of bgPalms) {
    drawCurvedCoconutPalmHiRes(ctx, px0, py0, h, lean, sc, t, sd, skyMode);
  }

  // 6. Four Signature Coral Pearl Island Landmarks (Bench & Barstool are Y-sorted in TSX!)
  drawCoralSailboatDockHiRes(ctx, fxT, skyMode, hoveredId === 'coralDock');
  drawCoconutTikiBarHiRes(ctx, fxT, skyMode, hoveredId === 'coconutBar');
  drawPearlClamArchHiRes(ctx, fxT, skyMode, hoveredId === 'pearlArch', pearlGlowElapsedSec);
  drawGhostShipPierHiRes(ctx, fxT, skyMode, hoveredId === 'ghostShipPier', ghostShipCleared);

  // 7. Warm Carved Bamboo Tiki Torches lining the beach boardwalk!
  const torchSpots: readonly [number, number][] = [
    [244, 538],
    [664, 538],
    [908, 538],
  ];
  for (let i = 0; i < torchSpots.length; i++) {
    const [tx, ty] = torchSpots[i]!;
    drawTikiTorchHiRes(ctx, tx, ty, fxT, i, skyMode);
  }

  } finally {
    endHiRes(ctx);
  }

  // 9. Optional inline lighting pass when caller does not invoke renderCoralLightingPass post-actors
  if (!params.skipLighting) {
    renderCoralLightingPass(ctx, params);
  }

  } finally {
    ctx.restore();
  }
}

export function disposeCoralIslandSceneCaches(): void {
  releaseFallbackBackdropCaches();
  disposeSteppedWaterCache();
  disposePixelcoreLightingResources();
  if (coralNpcCache.size > 0) {
    for (const canvas of coralNpcCache.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    coralNpcCache.clear();
  }
}
