/**
 * 🏝️ 《珊瑚珍珠岛》 (Coral Pearl Island)
 * Koi-Density Micro-Pixel Tropical Lagoon Island Renderer, Collision Map,
 * Hotspots, Swaying Coconut Palms, Bioluminescent Tide, Leaping Tropical Fish,
 * Spectral Clipper Pier & 3 Strictly Exclusive Coral Island NPCs.
 *
 * Logical resolution: 640x360 (rendered at 2x native 1280x720 crisp HiDPI pixel art).
 * Pure crisp pixel geometry & layered translucent alpha glows only.
 */

import type { SkyMode } from '../components/PixelCabinExterior';
import type { ZoneCollisionMap } from './collision';
import { hash2d } from './pixelRenderer';

export const CORAL_W = 640;
export const CORAL_H = 360;

// ============================================================================
// 1. Hotspots, Exclusive Tropical NPC Lore & Cozy Island Data (Zero Spoilers)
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
    emoji: '🚢',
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
    emoji: '🥥',
    label: '彩羽椰汁吧 · 彩羽',
    shortLabel: '彩羽椰汁吧',
    subLabel: '品冰镇椰汁 +10🍯',
    accent: '#fb923c',
    x: 126,
    y: 160,
    w: 108,
    h: 108,
    walkX: 214,
    walkY: 282,
    tagX: 178,
    tagY: 146,
  },
  {
    id: 'beachBench',
    emoji: '🪑',
    label: '棕榈沙滩椅',
    shortLabel: '棕榈沙滩椅',
    subLabel: '椰林听涛小憩 · 轻摇椰树',
    accent: '#fbbf24',
    x: 242,
    y: 294,
    w: 50,
    h: 32,
    walkX: 266,
    walkY: 326,
    tagX: 266,
    tagY: 282,
  },
  {
    id: 'pearlArch',
    emoji: '🦪',
    label: '巨型珍珠贝壳拱门',
    shortLabel: '珍珠贝壳门',
    subLabel: '唤醒星海珍珠微光 ✨',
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
    emoji: '⛵',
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
    // Striped palm beach lounge bench backrest footprint (approach comfortably from south y=326)
    { x: 246, y: 304, w: 42, h: 12 },
    // Giant Iridescent Pearl Clam Arch coral plinth
    { x: 356, y: 248, w: 56, h: 12 },
    // Old Sea-Turtle Shipwright 「青壳」 workbench plinth beside pier
    { x: 464, y: 254, w: 18, h: 14 },
  ],
  walkableOverrides: [
    // Left Coral Sailboat Dock timber walkway
    { x: 18, y: 258, w: 96, h: 42 },
    // Main Coral Sand Beach promenade
    { x: 110, y: 262, w: 356, h: 78 },
    // Right Moonlit Clipper Pier boardwalk
    { x: 480, y: 262, w: 142, h: 46 },
  ],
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
    emoji: '🥥',
    name: '海风冰镇青椰特调',
    desc: '现开鲜嫩青椰加入碎冰与微咸珊瑚海盐奶盖，一口清甜透凉！',
    quote: '彩羽晃着彩色羽冠咯咯笑：“嘎哈！刚从棕榈树摘下来的青椰，清甜解暑第一名！”',
  },
  {
    id: 'hibiscus_coral_fizz',
    emoji: '🌺',
    name: '扶桑珊瑚气泡蜜饮',
    desc: '岛上扶桑花瓣冷泡出的瑰红果露，点缀薄荷叶与晶莹气泡。',
    quote: '彩羽甩出一道花式摇壶：“看这抹珊瑚晚霞般的色泽，连泡泡跃出水面都要偷看！”',
  },
  {
    id: 'starlight_pineapple',
    emoji: '🍍',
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
    emoji: '🧭',
    name: '黄铜贝母航海罗盘',
    desc: '以老船木与珍珠贝母镶嵌的精密罗盘，潮汐起落间指针微泛幽蓝萤光。',
    accent: '#22d3ee',
  },
  {
    id: 'driftwood_lantern',
    emoji: '🏮',
    name: '防风海铜船首提灯',
    desc: '青壳亲手敲打铜壳制成的防风船灯，哪怕海雾浓重也能稳稳照亮航道。',
    accent: '#fbbf24',
  },
  {
    id: 'coral_clipper_hull',
    emoji: '⛵',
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
    emoji: '🦜',
    accent: '#f97316',
    intro: '身披绯红、金黄与蔚蓝华丽羽衣、穿着热带碎花背心的元气金刚鹦鹉，在茅草竹吧台后调制全岛最受欢迎的冰镇椰汁！',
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
    emoji: '🐢',
    accent: '#10b981',
    intro: '戴着圆框黄铜老花镜、背着翡翠纹龟甲、手握小木槌的儒雅海龟老匠人，守在珊瑚栈桥边细心检修每一块船木。',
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
    emoji: '🐬',
    accent: '#38bdf8',
    intro: '通体粉蓝透亮、总爱在翡翠珊瑚泻湖里欢快跃出水面溅起晶莹水花的活泼小海豚，对岛上每一处暗礁与荧光浪都了如指掌！',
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
// 2. Crisp Micro-Pixel Drawing Helpers (Layered Alpha Only)
// ============================================================================

function fillR(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, Math.round(w * 2) / 2, Math.round(h * 2) / 2);
}

function drawLayeredHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  maxR: number,
  rgb: string,
  peakAlpha: number,
  rings = 4
) {
  for (let i = rings; i >= 1; i--) {
    const frac = i / rings;
    const r = maxR * frac;
    const a = peakAlpha * (1 - frac * 0.68) * (1 / rings) * 2.1;
    ctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBevelBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  hi: string,
  sh: string,
  outline = '#1c1917'
) {
  fillR(ctx, x, y, w, h, outline);
  if (w > 2 && h > 2) {
    fillR(ctx, x + 1, y + 1, w - 2, h - 2, base);
    fillR(ctx, x + 1, y + 1, w - 2, 1.5, hi);
    fillR(ctx, x + 1, y + 1, 1.5, h - 2, hi);
    fillR(ctx, x + 1, y + h - 2.5, w - 2, 1.5, sh);
    fillR(ctx, x + w - 2.5, y + 1, 1.5, h - 2, sh);
  }
}

function drawPixelHibiscusPetal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
  hiColor: string,
  tilt: number
) {
  const x = Math.round(cx * 2) / 2;
  const y = Math.round(cy * 2) / 2;
  const s = Math.max(1, size);
  const dx = tilt > 0.25 ? 0.5 : tilt < -0.25 ? -0.5 : 0;
  fillR(ctx, x - s, y - s * 0.4, s * 2 + 0.5, s * 1.4, color);
  fillR(ctx, x - s * 0.4 + dx, y - s, s * 1.4, s * 2 + 0.5, color);
  fillR(ctx, x - s * 0.3, y - s * 0.3, s * 0.9, s * 0.9, hiColor);
}

function drawPixelSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
) {
  const x = Math.round(cx * 2) / 2;
  const y = Math.round(cy * 2) / 2;
  fillR(ctx, x - r, y, r * 2 + 0.8, 0.9, color);
  fillR(ctx, x, y - r, 0.9, r * 2 + 0.8, color);
  fillR(ctx, x - 0.3, y - 0.3, 1.4, 1.4, '#ffffff');
}

// ============================================================================
// 3. Stepped Tropical Skies, Celestial Bodies & Drifting Seagulls
// ============================================================================

function drawTropicalSkyAndSeagulls(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode) {
  // 1. Stepped tropical sky bands: day 碧海晴空 / sunset 珊瑚晚霞 / night 荧光星海
  const bands: readonly { y: number; h: number; color: string }[] =
    skyMode === 'day'
      ? [
          { y: 0, h: 28, color: '#0284c7' },
          { y: 28, h: 30, color: '#0ea5e9' },
          { y: 58, h: 32, color: '#38bdf8' },
          { y: 90, h: 32, color: '#7dd3fc' },
          { y: 122, h: 36, color: '#cffafe' },
        ]
      : skyMode === 'sunset'
        ? [
            { y: 0, h: 26, color: '#311042' },
            { y: 26, h: 28, color: '#701a4e' },
            { y: 54, h: 30, color: '#be185d' },
            { y: 84, h: 34, color: '#f97316' },
            { y: 118, h: 40, color: '#fdba74' },
          ]
        : [
            { y: 0, h: 28, color: '#03071e' },
            { y: 28, h: 32, color: '#071330' },
            { y: 60, h: 32, color: '#0b2247' },
            { y: 92, h: 32, color: '#0e345c' },
            { y: 124, h: 34, color: '#114b6e' },
          ];

  for (const b of bands) {
    fillR(ctx, 0, b.y, CORAL_W, b.h, b.color);
  }

  // 2. Twinkling tropical stars & Milky Way pearl shimmer at night / sunset
  if (skyMode !== 'day') {
    const starCount = skyMode === 'night' ? 92 : 30;
    for (let i = 0; i < starCount; i++) {
      const sx = Math.floor(hash2d(i, 19) * CORAL_W);
      const sy = Math.floor(hash2d(i, 41) * (skyMode === 'night' ? 128 : 68));
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (1.5 + (i % 4) * 0.55) + i * 2.1));
      const a = (skyMode === 'night' ? 0.92 : 0.52) * tw;
      const col =
        i % 7 === 0
          ? `rgba(103, 232, 249, ${a.toFixed(2)})`
          : i % 5 === 0
            ? `rgba(254, 240, 138, ${a.toFixed(2)})`
            : `rgba(240, 249, 255, ${a.toFixed(2)})`;
      const sz = i % 10 === 0 ? 1.8 : 1;
      fillR(ctx, sx, sy, sz, sz, col);
      if (i % 14 === 0 && tw > 0.78) {
        fillR(ctx, sx - 1.5, sy, 4, 0.8, col);
        fillR(ctx, sx, sy - 1.5, 0.8, 4, col);
      }
    }
  }

  // 3. Soft drifting tropical trade-wind clouds
  const cloudMain =
    skyMode === 'day'
      ? 'rgba(255, 255, 255, 0.72)'
      : skyMode === 'sunset'
        ? 'rgba(254, 215, 170, 0.48)'
        : 'rgba(56, 189, 248, 0.16)';
  const cloudShade =
    skyMode === 'day'
      ? 'rgba(186, 230, 253, 0.52)'
      : skyMode === 'sunset'
        ? 'rgba(244, 114, 182, 0.32)'
        : 'rgba(14, 116, 144, 0.14)';

  for (let c = 0; c < 6; c++) {
    const cx = ((hash2d(c, 53) * CORAL_W + t * (4.2 + c * 0.65)) % (CORAL_W + 100)) - 50;
    const cy = 20 + c * 15;
    const cw = 36 + (c % 3) * 18;
    fillR(ctx, cx + 2, cy + 3, cw - 4, 2.5, cloudShade);
    fillR(ctx, cx, cy, cw, 4.5, cloudMain);
    fillR(ctx, cx + 6, cy - 3.5, cw - 14, 4, cloudMain);
    fillR(ctx, cx + 12, cy - 6, Math.max(8, cw - 26), 3, cloudMain);
  }

  // 4. Celestial body: Radiant Tropical Sun / Coral Sunset / Luminous Pearl Moon
  if (skyMode === 'day') {
    drawLayeredHalo(ctx, 312, 46, 44, '254, 240, 138', 0.42, 4);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(312, 46, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(312, 46, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (skyMode === 'sunset') {
    drawLayeredHalo(ctx, 316, 122, 62, '251, 113, 133', 0.44, 4);
    drawLayeredHalo(ctx, 316, 122, 38, '253, 186, 116', 0.48, 3);
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(316, 122, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(316, 122, 12, 0, Math.PI * 2);
    ctx.fill();
  } else {
    drawLayeredHalo(ctx, 304, 46, 42, '103, 232, 249', 0.34, 4);
    drawLayeredHalo(ctx, 304, 46, 22, '224, 242, 254', 0.42, 3);
    ctx.fillStyle = '#f0f9ff';
    ctx.beginPath();
    ctx.arc(304, 46, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.arc(301, 44, 2.5, 0, Math.PI * 2);
    ctx.arc(308, 49, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Drifting tropical seagulls flapping smoothly across the sky!
  const gullCount = skyMode === 'night' ? 3 : 6;
  const gullColor =
    skyMode === 'day' ? '#ffffff' : skyMode === 'sunset' ? '#fef3c7' : '#bae6fd';
  const gullWingTip =
    skyMode === 'day' ? '#64748b' : skyMode === 'sunset' ? '#9f1239' : '#38bdf8';

  for (let g = 0; g < gullCount; g++) {
    const dir = g % 2 === 0 ? 1 : -1;
    const speed = 11 + (g % 3) * 4.5;
    const rawX = hash2d(g, 101) * (CORAL_W + 80) + t * speed * dir;
    const gx = ((rawX % (CORAL_W + 80)) + (CORAL_W + 80)) % (CORAL_W + 80) - 40;
    const gy = 30 + (g % 4) * 19 + Math.sin(t * 2.1 + g * 1.8) * 5;
    const flap = Math.sin(t * 5.8 + g * 2.3);
    const wingLift = flap * 2.8;

    // Crisp micro-pixel seagull silhouette
    fillR(ctx, gx - 1, gy, 3, 1.5, gullColor);
    fillR(ctx, gx - 4.5, gy - 1.5 + wingLift * 0.5, 3.5, 1.4, gullColor);
    fillR(ctx, gx + 2, gy - 1.5 + wingLift * 0.5, 3.5, 1.4, gullColor);
    fillR(ctx, gx - 6.5, gy - 2.2 + wingLift, 2.5, 1.2, gullWingTip);
    fillR(ctx, gx + 5, gy - 2.2 + wingLift, 2.5, 1.2, gullWingTip);
  }
}

// ============================================================================
// 4. Turquoise Coral Lagoon, Distant Atolls, Leaping Fish & Bioluminescent Tide
// ============================================================================

function drawDistantIsletsAndLagoon(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode) {
  // 1. Open ocean horizon (y: 136..170)
  const deepSea =
    skyMode === 'day' ? '#0284c7' : skyMode === 'sunset' ? '#4c1d59' : '#08203e';
  const midSea =
    skyMode === 'day' ? '#06b6d4' : skyMode === 'sunset' ? '#9d174d' : '#0c3b5e';
  const lagoonTurq =
    skyMode === 'day' ? '#14b8a6' : skyMode === 'sunset' ? '#0f766e' : '#0d4f6b';
  const shallowAqua =
    skyMode === 'day' ? '#5eead4' : skyMode === 'sunset' ? '#2dd4bf' : '#0891b2';

  fillR(ctx, 0, 136, CORAL_W, 30, deepSea);
  fillR(ctx, 0, 158, CORAL_W, 34, midSea);
  fillR(ctx, 0, 186, CORAL_W, 42, lagoonTurq);
  fillR(ctx, 0, 220, CORAL_W, 30, shallowAqua);

  // Sun / Moon reflection shimmer column on the tropical sea
  const reflX = skyMode === 'sunset' ? 316 : skyMode === 'night' ? 304 : 312;
  const reflCol =
    skyMode === 'day'
      ? 'rgba(255, 255, 255, 0.34)'
      : skyMode === 'sunset'
        ? 'rgba(253, 186, 116, 0.44)'
        : 'rgba(186, 230, 253, 0.34)';
  for (let ry = 140; ry < 224; ry += 5) {
    const spread = 14 + (ry - 140) * 0.42;
    const wave = Math.sin(t * 2.6 + ry * 0.25) * 4;
    fillR(ctx, reflX - spread / 2 + wave, ry, spread, 2, reflCol);
  }

  // 2. Distant coral atoll silhouettes on the left & right horizon
  const isletCol =
    skyMode === 'day' ? '#0d9488' : skyMode === 'sunset' ? '#4a154b' : '#081b33';
  const isletSand =
    skyMode === 'day' ? '#fde68a' : skyMode === 'sunset' ? '#fb923c' : '#164e63';

  // Left distant coral islet (x: 56..158)
  ctx.fillStyle = isletCol;
  ctx.beginPath();
  ctx.moveTo(52, 148);
  ctx.quadraticCurveTo(96, 124, 156, 148);
  ctx.closePath();
  ctx.fill();
  fillR(ctx, 64, 145, 82, 3, isletSand);

  // Right distant volcanic pearl atoll (x: 420..526)
  ctx.fillStyle = isletCol;
  ctx.beginPath();
  ctx.moveTo(416, 148);
  ctx.quadraticCurveTo(468, 118, 524, 148);
  ctx.closePath();
  ctx.fill();
  fillR(ctx, 428, 145, 84, 3, isletSand);

  // 3. Underwater coral reef silhouettes peeking through the translucent turquoise lagoon!
  const coralPink = skyMode === 'night' ? '#831843' : '#f472b6';
  const coralOrange = skyMode === 'night' ? '#7c2d12' : '#fb923c';
  const coralViolet = skyMode === 'night' ? '#4c1d95' : '#a78bfa';

  const reefSpots: readonly [number, number, string][] = [
    [122, 224, coralPink],
    [258, 212, coralOrange],
    [288, 228, coralViolet],
    [352, 218, coralPink],
    [442, 220, coralOrange],
    [478, 212, coralViolet],
  ];
  for (let i = 0; i < reefSpots.length; i++) {
    const [rx, ry, col] = reefSpots[i];
    ctx.fillStyle = col;
    ctx.globalAlpha = skyMode === 'night' ? 0.55 : 0.42;
    fillR(ctx, rx - 5, ry, 10, 4, col);
    fillR(ctx, rx - 3, ry - 4, 2.5, 5, col);
    fillR(ctx, rx + 1, ry - 5, 2.5, 6, col);
    fillR(ctx, rx + 4, ry - 2.5, 2, 3.5, col);
    ctx.globalAlpha = 1;
  }

  // 4. Shimmering animated turquoise lagoon waves!
  const waveHi =
    skyMode === 'day'
      ? 'rgba(240, 253, 250, 0.55)'
      : skyMode === 'sunset'
        ? 'rgba(254, 215, 170, 0.42)'
        : 'rgba(103, 232, 249, 0.38)';
  for (let w = 0; w < 28; w++) {
    const wy = 160 + (w % 7) * 11 + Math.floor(w / 14) * 3;
    const baseX = hash2d(w, 137) * CORAL_W;
    const wx = (baseX + Math.sin(t * 1.45 + w * 0.9) * 14 + CORAL_W) % CORAL_W;
    const ww = 12 + (w % 4) * 5;
    fillR(ctx, wx, wy, ww, 1.5, waveHi);
  }

  // 5. Leaping Tropical Fish arcing joyfully out of the turquoise lagoon!
  const fishArcs = [
    { cx: 266, baseY: 204, period: 4.8, offset: 0.4, body: '#f97316', stripe: '#ffffff', dir: 1 },
    { cx: 438, baseY: 196, period: 5.6, offset: 2.7, body: '#38bdf8', stripe: '#fde047', dir: -1 },
    { cx: 118, baseY: 198, period: 6.2, offset: 4.1, body: '#fb7185', stripe: '#fef08a', dir: 1 },
  ];
  for (const fish of fishArcs) {
    const cyc = ((t + fish.offset) % fish.period) / fish.period;
    if (cyc < 0.28) {
      const p = cyc / 0.28; // 0..1 during leap
      const fx = fish.cx + (p - 0.5) * 28 * fish.dir;
      const fy = fish.baseY - Math.sin(p * Math.PI) * 18;
      // Crisp tropical clownfish / tang silhouette
      fillR(ctx, fx - 3, fy - 1.5, 6, 3, fish.body);
      fillR(ctx, fx - 0.5, fy - 1.5, 1.8, 3, fish.stripe);
      fillR(ctx, fx - (fish.dir > 0 ? 5 : -3), fy - 1.2, 2.2, 2.4, fish.body);
      // Tiny splash ring at takeoff & landing
      if (p < 0.22 || p > 0.78) {
        const rx = p < 0.22 ? fish.cx - 14 * fish.dir : fish.cx + 14 * fish.dir;
        const rAlpha = p < 0.22 ? 1 - p / 0.22 : (p - 0.78) / 0.22;
        ctx.strokeStyle = `rgba(240, 253, 250, ${(0.7 * (1 - Math.abs(rAlpha - 0.5))).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(rx, fish.baseY + 1, 6, 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // 6. EXCLUSIVE NPC #3: 珊瑚海豚向导「泡泡」 (🐬) leaping & splashing in the lagoon!
  drawNPC_DolphinGuide(ctx, 318, 218, t, skyMode);

  // 7. Curved Cream-Gold Coral Sand Beach & Rolling Foamy Tide Line!
  const sandMain =
    skyMode === 'day' ? '#fde68a' : skyMode === 'sunset' ? '#eab38c' : '#4a5568';
  const sandWarm =
    skyMode === 'day' ? '#fef3c7' : skyMode === 'sunset' ? '#f5cba7' : '#64748b';
  const sandWet =
    skyMode === 'day' ? '#d4a373' : skyMode === 'sunset' ? '#b87654' : '#334155';
  const sandDeep =
    skyMode === 'day' ? '#e7c27d' : skyMode === 'sunset' ? '#c98a63' : '#3e4c5e';

  // Tide wash undulation
  const tideShift = Math.sin(t * 1.9) * 3.2;

  // Wet sand shoreline curve
  ctx.fillStyle = sandWet;
  ctx.beginPath();
  ctx.moveTo(0, 244 + tideShift * 0.4);
  ctx.quadraticCurveTo(160, 236 + tideShift * 0.6, 320, 246 + tideShift * 0.5);
  ctx.quadraticCurveTo(480, 254 + tideShift * 0.4, 640, 242 + tideShift * 0.5);
  ctx.lineTo(640, CORAL_H);
  ctx.lineTo(0, CORAL_H);
  ctx.closePath();
  ctx.fill();

  // Warm cream-gold dry beach sand
  ctx.fillStyle = sandMain;
  ctx.beginPath();
  ctx.moveTo(0, 254);
  ctx.quadraticCurveTo(160, 246, 320, 256);
  ctx.quadraticCurveTo(480, 264, 640, 252);
  ctx.lineTo(640, CORAL_H);
  ctx.lineTo(0, CORAL_H);
  ctx.closePath();
  ctx.fill();

  // Sunlit bright coral-sand promenade strip
  fillR(ctx, 0, 266, CORAL_W, 56, sandWarm);
  fillR(ctx, 0, 322, CORAL_W, 38, sandDeep);

  // Rolling white seafoam lace along the tide curve
  for (let x = 0; x < CORAL_W; x += 6) {
    const u = x / CORAL_W;
    const baseCurve =
      244 + Math.sin(u * Math.PI * 2 + 0.4) * 5.5 + Math.sin(t * 2.1 + x * 0.05) * 2.4 + tideShift * 0.4;
    const foamColor =
      skyMode === 'night'
        ? 'rgba(103, 232, 249, 0.72)'
        : skyMode === 'sunset'
          ? 'rgba(255, 237, 213, 0.82)'
          : 'rgba(255, 255, 255, 0.86)';
    fillR(ctx, x, baseCurve, 6.5, 2.2, foamColor);
    fillR(ctx, x + 1, baseCurve - 2, 4, 1.5, skyMode === 'night' ? 'rgba(34, 211, 238, 0.48)' : 'rgba(207, 250, 254, 0.48)');
  }

  // === ✨ GLOWING CYAN BIOLUMINESCENT SEA-PLANKTON SPARKLES ALONG THE NIGHT TIDE! ===
  if (skyMode === 'night' || skyMode === 'sunset') {
    const bioCount = skyMode === 'night' ? 56 : 18;
    const bioStrength = skyMode === 'night' ? 1.0 : 0.45;
    for (let b = 0; b < bioCount; b++) {
      const bx = hash2d(b, 263) * (CORAL_W - 12) + 6;
      const u = bx / CORAL_W;
      const tideY =
        244 + Math.sin(u * Math.PI * 2 + 0.4) * 5.5 + (hash2d(b, 271) - 0.5) * 14 + tideShift * 0.35;
      const pulse = 0.22 + 0.78 * Math.abs(Math.sin(t * (2.6 + (b % 5) * 0.5) + b * 1.9));
      const a = pulse * bioStrength;
      if (b % 3 === 0) {
        drawLayeredHalo(ctx, bx, tideY, skyMode === 'night' ? 8.5 : 5, '34, 211, 238', 0.42 * a, 3);
      }
      fillR(
        ctx,
        bx - 0.8,
        tideY - 0.8,
        b % 4 === 0 ? 2.2 : 1.5,
        b % 4 === 0 ? 2.2 : 1.5,
        b % 5 === 0
          ? `rgba(165, 243, 252, ${a.toFixed(2)})`
          : `rgba(34, 211, 238, ${a.toFixed(2)})`
      );
      if (skyMode === 'night' && b % 8 === 0 && pulse > 0.75) {
        drawPixelSparkle(ctx, bx, tideY, 2.2, '#67e8f9');
      }
    }
  }

  // 8. Weathered Driftwood Sand Boardwalk & Scattered Seashells / Starfish on the Beach
  const plankBase = skyMode === 'night' ? '#4b5563' : '#c29568';
  const plankHi = skyMode === 'night' ? '#6b7280' : '#e0b88a';
  const plankSh = skyMode === 'night' ? '#334155' : '#8c6239';

  for (let px = 112; px < 476; px += 14) {
    const jitter = (hash2d(px, 311) - 0.5) * 2.5;
    fillR(ctx, px, 276 + jitter, 11, 22, plankSh);
    fillR(ctx, px + 0.5, 276.5 + jitter, 10, 20, plankBase);
    fillR(ctx, px + 1, 277 + jitter, 9, 2, plankHi);
  }

  // Scattered pastel pink seashells, golden conchs & coral starfish along the beach!
  const shellPalette = ['#f9a8d4', '#fda4af', '#fef08a', '#bae6fd', '#fdba74'];
  for (let s = 0; s < 32; s++) {
    const sx = 24 + Math.floor(hash2d(s, 331) * (CORAL_W - 48));
    const sy = 258 + Math.floor(hash2d(s, 337) * 90);
    if (sy > 272 && sy < 304 && sx > 108 && sx < 480) continue; // keep boardwalk clean
    const col = shellPalette[s % shellPalette.length];
    if (s % 5 === 0) {
      // Tiny coral starfish!
      fillR(ctx, sx - 2, sy, 5, 1.5, '#fb7185');
      fillR(ctx, sx, sy - 2, 1.5, 5, '#fb7185');
      fillR(ctx, sx, sy, 1.2, 1.2, '#fef08a');
    } else {
      fillR(ctx, sx, sy, 3, 2, col);
      fillR(ctx, sx + 0.5, sy - 0.8, 2, 1, '#ffffff');
    }
  }
}

// ============================================================================
// 5. Swaying Curved Coconut Palm Trees with Hanging Coconuts & Hibiscus Blooms
// ============================================================================

function drawCurvedCoconutPalm(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  height: number,
  lean: number,
  scale: number,
  t: number,
  seed: number,
  skyMode: SkyMode
) {
  const sway = Math.sin(t * 1.65 + seed) * 2.4 * scale;

  // Soft ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(baseX + lean * 0.25, baseY + 1.5, 14 * scale, 3.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Segmented curved tropical palm trunk
  const steps = 11;
  let tipX = baseX;
  let tipY = baseY;
  const barkDark = skyMode === 'night' ? '#3f2e24' : '#784828';
  const barkMid = skyMode === 'night' ? '#574032' : '#a16236';
  const barkHi = skyMode === 'night' ? '#705442' : '#c98753';

  for (let i = 0; i < steps; i++) {
    const u = i / (steps - 1);
    const sx = baseX + Math.pow(u, 1.35) * lean + u * u * sway;
    const sy = baseY - u * height;
    const w = (5.8 - u * 2.4) * scale;
    const segH = (height / steps) + 1.6;
    fillR(ctx, sx - w / 2, sy - segH, w, segH, i % 2 === 0 ? barkMid : barkDark);
    fillR(ctx, sx - w / 2 + 0.8, sy - segH, Math.max(1, w * 0.35), segH, barkHi);
    if (i === steps - 1) {
      tipX = sx;
      tipY = sy - segH + 1;
    }
  }

  // Cluster of 3 ripe brown/green coconuts tucked right beneath the fronds!
  const cocoCol = skyMode === 'night' ? '#4d321c' : '#713f12';
  const cocoHi = skyMode === 'night' ? '#78502e' : '#a16207';
  const cocoOffsets = [
    [-3.2, 2.5],
    [1.8, 3.2],
    [-0.6, 5.2],
  ];
  for (const [ox, oy] of cocoOffsets) {
    fillR(ctx, tipX + ox * scale, tipY + oy * scale, 3.4 * scale, 3.4 * scale, cocoCol);
    fillR(ctx, tipX + (ox + 0.6) * scale, tipY + (oy + 0.5) * scale, 1.4 * scale, 1.2 * scale, cocoHi);
  }

  // Lush arching tropical palm fronds fanning out in 6 directions!
  const frondDark = skyMode === 'night' ? '#064e3b' : '#15803d';
  const frondMid = skyMode === 'night' ? '#047857' : '#22c55e';
  const frondHi = skyMode === 'night' ? '#10b981' : '#86efac';

  const fronds = [
    { dx: -24, dy: -6, droop: 14 },
    { dx: -18, dy: -16, droop: 8 },
    { dx: -4, dy: -20, droop: 5 },
    { dx: 12, dy: -17, droop: 8 },
    { dx: 24, dy: -8, droop: 13 },
    { dx: 18, dy: 4, droop: 16 },
  ];

  for (let f = 0; f < fronds.length; f++) {
    const fr = fronds[f];
    const fSway = Math.sin(t * 2.1 + seed + f * 0.7) * 1.8 * scale;
    const ex = tipX + fr.dx * scale + fSway;
    const ey = tipY + (fr.dy + fr.droop) * scale;
    const mx = tipX + fr.dx * 0.55 * scale + fSway * 0.5;
    const my = tipY + fr.dy * 0.85 * scale - 4 * scale;

    // Draw frond as crisp arched pixel-stepped leaflets
    const segs = 7;
    for (let k = 1; k <= segs; k++) {
      const p = k / segs;
      const inv = 1 - p;
      const lx = inv * inv * tipX + 2 * inv * p * mx + p * p * ex;
      const ly = inv * inv * tipY + 2 * inv * p * my + p * p * ey;
      const leafW = (5.2 - p * 2.6) * scale;
      const leafH = (4.2 - p * 1.6) * scale;
      fillR(ctx, lx - leafW / 2, ly - 0.5, leafW, leafH, frondDark);
      fillR(ctx, lx - leafW / 2, ly - 1.5, leafW * 0.85, leafH * 0.75, frondMid);
      if (k <= 4) {
        fillR(ctx, lx - leafW * 0.3, ly - 2, leafW * 0.55, 1.5 * scale, frondHi);
      }
    }
  }

  // Tiny pink tropical hibiscus flowers nestled near the palm base!
  fillR(ctx, baseX - 7 * scale, baseY - 3, 4, 3, '#16a34a');
  fillR(ctx, baseX + 4 * scale, baseY - 3, 5, 3, '#15803d');
  fillR(ctx, baseX - 6 * scale, baseY - 4.5, 2.5, 2.5, '#f472b6');
  fillR(ctx, baseX + 5.5 * scale, baseY - 4, 2.5, 2.5, '#fb7185');
}

// ============================================================================
// 6. Coral Island Landmarks & Interactive Structures
// ============================================================================

/** Landmark #1: 🚢 珊瑚帆船码头 (Coral Sailboat Dock returning to Seaside Town) */
function drawCoralSailboatDock(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
) {
  const bob = Math.sin(t * 2.2) * 2.1;

  // Bobbing white-and-coral coastal sailboat moored at the left pier!
  const bx = 42;
  const by = 222 + bob;
  // Water reflection & gentle ripples under sailboat hull
  fillR(ctx, bx - 22, 229, 46, 3, 'rgba(255, 255, 255, 0.38)');
  // Hull
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(bx - 24, by - 2);
  ctx.lineTo(bx + 24, by - 2);
  ctx.lineTo(bx + 17, by + 9);
  ctx.lineTo(bx - 18, by + 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.moveTo(bx - 22, by - 1);
  ctx.lineTo(bx + 22, by - 1);
  ctx.lineTo(bx + 16, by + 6);
  ctx.lineTo(bx - 17, by + 6);
  ctx.closePath();
  ctx.fill();
  // Coral stripe along sailboat hull
  fillR(ctx, bx - 19, by + 2.5, 38, 2.5, '#fb7185');
  fillR(ctx, bx - 15, by + 5.5, 30, 2, '#0284c7');

  // Wooden mast & billowing cream-turquoise triangular sail!
  fillR(ctx, bx - 1, by - 44, 2.5, 44, '#78350f');
  const sailBillow = Math.sin(t * 2.4) * 2.2;
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.moveTo(bx + 1.5, by - 41);
  ctx.quadraticCurveTo(bx + 20 + sailBillow, by - 24, bx + 20, by - 8);
  ctx.lineTo(bx + 1.5, by - 8);
  ctx.closePath();
  ctx.fill();
  // Coral & aqua sail stripes
  fillR(ctx, bx + 2, by - 22, 13, 3, '#fb7185');
  fillR(ctx, bx + 2, by - 15, 16, 2.5, '#38bdf8');
  // Jib sail on left
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(bx - 1, by - 36);
  ctx.lineTo(bx - 16, by - 8);
  ctx.lineTo(bx - 1, by - 8);
  ctx.closePath();
  ctx.fill();
  // Fluttering coral pennant at masthead
  fillR(ctx, bx - 8 - sailBillow * 0.4, by - 44, 8, 3, '#f43f5e');

  // Timber dock pilings & weathered cedar deck (x: 16..112, y: 234..260)
  for (const px of [20, 48, 76, 102]) {
    drawBevelBox(ctx, px, 232, 6, 32, '#784828', '#b07448', '#4a2a14', '#1c1917');
    fillR(ctx, px - 0.5, 230, 7, 2.5, '#d6a77a');
  }
  drawBevelBox(ctx, 14, 240, 98, 18, '#a16236', '#d69e6a', '#6b3e1f', '#291508');
  for (let dx = 22; dx < 108; dx += 10) {
    fillR(ctx, dx, 242, 1, 14, '#5c3419');
  }
  // White & red lifebuoy ring hung on dock piling + mooring rope
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(88, 250, 4.5, 0, Math.PI * 2);
  ctx.stroke();
  fillR(ctx, 86.5, 245, 3, 1.5, '#ffffff');
  fillR(ctx, 86.5, 253.5, 3, 1.5, '#ffffff');

  // Warm brass dock lantern post welcoming arrivals
  fillR(ctx, 103, 206, 3, 36, '#5c3419');
  fillR(ctx, 97, 208, 12, 2.5, '#784828');
  const lSway = Math.sin(t * 2.5) * 1.1;
  drawBevelBox(ctx, 95.5 + lSway, 211, 6, 8, '#fde047', '#ffffff', '#f59e0b', '#291508');
  drawLayeredHalo(
    ctx,
    98.5 + lSway,
    215,
    skyMode === 'night' ? 22 : 12,
    '253, 224, 71',
    skyMode === 'night' ? 0.42 : 0.2,
    3
  );

  if (hovered) {
    drawLayeredHalo(ctx, 62, 214, 48, '56, 189, 248', 0.24, 3);
  }
}

/** Landmark #2: 🥥 彩羽椰汁吧 (Thatched Bamboo Tiki Bar + Exclusive Parrot NPC 「彩羽」!) */
function drawCoconutTikiBar(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
) {
  const bx = 132;
  const by = 180;

  // Bamboo structural posts & warm glowing tiki bar back wall
  drawBevelBox(ctx, bx + 4, by + 18, 84, 54, '#713f12', '#a16207', '#422006', '#1c1006');
  // Warm interior bamboo slat wall
  drawBevelBox(
    ctx,
    bx + 10,
    by + 24,
    72,
    28,
    skyMode === 'night' ? '#fef08a' : '#fde68a',
    '#fffbeb',
    '#f59e0b',
    '#422006'
  );
  for (let gx = bx + 18; gx < bx + 80; gx += 8) {
    fillR(ctx, gx, by + 25, 1, 26, 'rgba(146, 64, 14, 0.24)');
  }
  // Tropical drink bottles & colorful shells on back shelf
  fillR(ctx, bx + 14, by + 31, 64, 2, '#92400e');
  const bottleCols = ['#38bdf8', '#f472b6', '#4ade80', '#fb923c', '#facc15'];
  for (let i = 0; i < 5; i++) {
    fillR(ctx, bx + 16 + i * 12, by + 25, 4, 6, bottleCols[i]);
    fillR(ctx, bx + 17 + i * 12, by + 23.5, 2, 2, '#fffbeb');
  }

  drawLayeredHalo(
    ctx,
    bx + 46,
    by + 40,
    skyMode === 'night' ? 42 : 22,
    '251, 191, 36',
    skyMode === 'night' ? 0.36 : 0.16,
    4
  );

  // === EXCLUSIVE NPC #1: 热带鹦鹉调饮师「彩羽」 (🦜) SHAKING CHILLED COCONUT JUICE! ===
  drawNPC_ParrotBartender(ctx, bx + 46, by + 51, t);

  // Woven Bamboo Bar Counter Front + Fresh Coconuts with Striped Straws!
  drawBevelBox(ctx, bx + 4, by + 50, 84, 22, '#a16207', '#eab308', '#713f12', '#291508');
  // Crisp vertical bamboo stalks texture across counter front
  for (let sx = bx + 8; sx < bx + 84; sx += 6) {
    fillR(ctx, sx, by + 52, 4, 18, '#ca8a04');
    fillR(ctx, sx + 1, by + 52, 1.5, 18, '#fde047');
    fillR(ctx, sx, by + 60, 4, 1, '#713f12'); // bamboo node ring
  }
  // Bamboo counter top rail
  drawBevelBox(ctx, bx + 2, by + 47, 88, 5, '#b45309', '#f59e0b', '#78350f', '#291508');

  // Fresh green & brown coconuts with striped umbrellas & pineapple on the counter!
  // Green coconut #1
  fillR(ctx, bx + 12, by + 41, 7, 7, '#16a34a');
  fillR(ctx, bx + 13.5, by + 42, 3, 2, '#86efac');
  fillR(ctx, bx + 16, by + 37, 1.4, 5, '#fb7185'); // pink straw
  // Ripe coconut #2
  fillR(ctx, bx + 24, by + 42, 6.5, 6, '#713f12');
  fillR(ctx, bx + 25, by + 42.5, 2.5, 2, '#a16207');
  fillR(ctx, bx + 28, by + 38, 1.4, 5, '#38bdf8'); // turquoise straw
  // Tropical golden pineapple on right of bar
  fillR(ctx, bx + 68, by + 40, 7, 8, '#eab308');
  fillR(ctx, bx + 69.5, by + 42, 4, 4, '#ca8a04');
  fillR(ctx, bx + 69, by + 36, 5, 4, '#22c55e');

  // Lush Thatched Palm-Frond Tiki Roof with scalloped straw fringe!
  ctx.fillStyle = '#713f12';
  ctx.beginPath();
  ctx.moveTo(bx - 12, by + 20);
  ctx.quadraticCurveTo(bx + 18, by + 2, bx + 46, by - 10);
  ctx.quadraticCurveTo(bx + 74, by + 2, bx + 104, by + 20);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ca8a04';
  ctx.beginPath();
  ctx.moveTo(bx - 8, by + 18);
  ctx.quadraticCurveTo(bx + 18, by + 4, bx + 46, by - 6);
  ctx.quadraticCurveTo(bx + 74, by + 4, bx + 100, by + 18);
  ctx.closePath();
  ctx.fill();

  // Golden thatch straw streaks & scalloped roof edge
  for (let tx = bx - 6; tx < bx + 98; tx += 7) {
    fillR(ctx, tx, by + 15, 5, 5, tx % 14 === 0 ? '#eab308' : '#a16207');
    fillR(ctx, tx + 1, by + 16, 2, 3, '#fef08a');
  }
  // Wooden surfboard-style tiki sign on roof peak decorated with hibiscus!
  drawBevelBox(ctx, bx + 28, by + 2, 36, 10, '#0f766e', '#2dd4bf', '#115e59', '#134e4a');
  fillR(ctx, bx + 33, by + 5.5, 26, 3, '#fef08a');
  fillR(ctx, bx + 25, by + 4, 4, 4, '#f472b6'); // pink hibiscus accent
  fillR(ctx, bx + 63, by + 4, 4, 4, '#fb923c'); // coral hibiscus accent

  // Hanging colorful tropical lanterns strung under the thatched eaves!
  const lanternColors: readonly [string, string, string][] = [
    ['#f43f5e', '#fecdd3', '244, 63, 94'],
    ['#06b6d4', '#cffafe', '6, 182, 212'],
    ['#f59e0b', '#fef08a', '245, 158, 11'],
    ['#ec4899', '#fbcfe8', '236, 72, 153'],
    ['#10b981', '#a7f3d0', '16, 185, 129'],
  ];
  for (let i = 0; i < lanternColors.length; i++) {
    const [baseC, coreC, rgb] = lanternColors[i];
    const lx = bx + 4 + i * 21;
    const sw = Math.sin(t * 2.8 + i * 1.1) * 1.4;
    fillR(ctx, lx, by + 19, 1, 5, '#291508');
    drawBevelBox(ctx, lx - 3 + sw, by + 23, 6, 7, baseC, coreC, '#291508', '#1c1006');
    fillR(ctx, lx - 1.2 + sw, by + 25, 2.5, 3, '#ffffff');
    drawLayeredHalo(
      ctx,
      lx + sw,
      by + 26.5,
      skyMode === 'night' ? 16 : 9,
      rgb,
      skyMode === 'night' ? 0.36 : 0.18,
      2
    );
  }

  // Side bamboo cocktail table with chilled coconut drink (x: 226, y: 248)
  drawBevelBox(ctx, 224, 248, 12, 14, '#854d0e', '#ca8a04', '#422006', '#291508');
  drawBevelBox(ctx, 221, 245, 18, 4, '#a16207', '#eab308', '#713f12', '#291508');
  fillR(ctx, 226, 239, 5.5, 6, '#16a34a'); // chilled coconut
  fillR(ctx, 229, 236, 1.2, 4, '#f472b6'); // straw

  if (hovered) {
    drawLayeredHalo(ctx, bx + 46, by + 34, 50, '251, 146, 60', 0.24, 3);
  }
}

/** Landmark #4: 🦪 巨型珍珠贝壳拱门 (Iridescent Pink-Pearl Giant Clam Shrine Arch) */
function drawPearlClamArch(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean,
  pearlGlowElapsedSec: number | null
) {
  const cx = 384;
  const baseY = 256;
  const isBursting =
    pearlGlowElapsedSec !== null && pearlGlowElapsedSec >= 0 && pearlGlowElapsedSec < 2.2;
  const burstBoost = isBursting ? 1 - (pearlGlowElapsedSec ?? 0) / 2.2 : 0;

  // Coral-limestone shrine base steps
  drawBevelBox(ctx, cx - 34, baseY - 6, 68, 7, '#e2e8f0', '#ffffff', '#94a3b8', '#475569');
  drawBevelBox(ctx, cx - 28, baseY - 12, 56, 6, '#fbcfe8', '#fff1f2', '#f472b6', '#831843');

  // Iridescent pink-lavender outer clam arch ring!
  const pulse = 0.88 + 0.12 * Math.sin(t * 2.8);
  drawLayeredHalo(
    ctx,
    cx,
    baseY - 46,
    (isBursting ? 54 : skyMode === 'night' ? 42 : 28) * pulse,
    '244, 114, 182',
    (isBursting ? 0.44 : skyMode === 'night' ? 0.34 : 0.18) + burstBoost * 0.18,
    4
  );

  // Scalloped giant fluted pearl shell arch ribs (fanning 7 scalloped lobes!)
  const lobes = 7;
  for (let i = 0; i < lobes; i++) {
    const ang = Math.PI + (i / (lobes - 1)) * Math.PI;
    const lx = cx + Math.cos(ang) * 32;
    const ly = baseY - 42 + Math.sin(ang) * 38;
    // Outer pink-coral shell rim
    ctx.fillStyle = '#9d174d';
    ctx.beginPath();
    ctx.arc(lx, ly, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i % 2 === 0 ? '#f9a8d4' : '#fbcfe8';
    ctx.beginPath();
    ctx.arc(lx, ly, 10.8, 0, Math.PI * 2);
    ctx.fill();
    // Iridescent cyan-lavender mother-of-pearl inner sheen!
    ctx.fillStyle = i % 2 === 0 ? '#e0f2fe' : '#fef3c7';
    ctx.beginPath();
    ctx.arc(lx, ly + 1.5, 6.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Carved coral pillars framing the open pearlescent archway
  drawBevelBox(ctx, cx - 32, baseY - 46, 10, 36, '#f472b6', '#fbcfe8', '#be185d', '#500724');
  drawBevelBox(ctx, cx + 22, baseY - 46, 10, 36, '#f472b6', '#fbcfe8', '#be185d', '#500724');
  // Small glowing sea-coral branches sprouting from pillar bases
  fillR(ctx, cx - 38, baseY - 18, 6, 12, '#fb7185');
  fillR(ctx, cx - 40, baseY - 22, 3, 6, '#fda4af');
  fillR(ctx, cx + 32, baseY - 18, 6, 12, '#38bdf8');
  fillR(ctx, cx + 36, baseY - 22, 3, 6, '#bae6fd');

  // Floating luminous Giant Starlight Pearl hovering inside the clam shrine arch!
  const pearlY = baseY - 48 + Math.sin(t * 2.4) * 3.2;
  drawLayeredHalo(
    ctx,
    cx,
    pearlY,
    (isBursting ? 28 : 18) * pulse,
    '254, 240, 138',
    (isBursting ? 0.56 : 0.36) + burstBoost * 0.2,
    4
  );
  // Pearl outline + iridescent gradient spheres
  ctx.fillStyle = '#9d174d';
  ctx.beginPath();
  ctx.arc(cx, pearlY, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fdf2f8';
  ctx.beginPath();
  ctx.arc(cx, pearlY, 9.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cffafe';
  ctx.beginPath();
  ctx.arc(cx + 1.8, pearlY + 2, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 3, pearlY - 3, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Orbiting golden & cyan pearl dust sparkles around the shrine arch!
  const dustCount = isBursting ? 12 : 6;
  for (let d = 0; d < dustCount; d++) {
    const a = t * (isBursting ? 2.6 : 1.15) + (d / dustCount) * Math.PI * 2;
    const rad = isBursting ? 20 + burstBoost * 18 : 18 + (d % 2) * 8;
    const dx = cx + Math.cos(a) * rad;
    const dy = pearlY + Math.sin(a) * (rad * 0.72);
    const col = d % 2 === 0 ? '#fde047' : '#67e8f9';
    drawPixelSparkle(ctx, dx, dy, isBursting ? 2.4 : 1.6, col);
  }

  if (hovered) {
    drawLayeredHalo(ctx, cx, baseY - 42, 46, '244, 114, 182', 0.26, 3);
  }
}

/** Landmark #5: ⛵ 星潮幽灵帆船栈桥 (Weathered Moonlit Clipper Ship with Spectral Cyan Sails!) */
function drawGhostShipPier(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
) {
  const shipBob = Math.sin(t * 1.75) * 2.4;
  const sx = 574;
  const sy = 210 + shipBob;

  // Ethereal cyan sea mist & moonlit aura swirling around the moored spectral clipper!
  drawLayeredHalo(
    ctx,
    sx - 6,
    178,
    skyMode === 'night' ? 68 : 48,
    '34, 211, 238',
    (skyMode === 'night' ? 0.34 : 0.2) + 0.06 * Math.sin(t * 2.4),
    4
  );

  // Spectral reflection shimmering across the dark turquoise water beneath the hull
  for (let ry = 224; ry < 248; ry += 4) {
    const wShift = Math.sin(t * 2.4 + ry * 0.3) * 4;
    fillR(
      ctx,
      sx - 44 + wShift,
      ry,
      78,
      2,
      skyMode === 'night' ? 'rgba(34, 211, 238, 0.26)' : 'rgba(56, 189, 248, 0.2)'
    );
  }

  // === WEATHERED MOONLIT CLIPPER SHIP HULL ===
  // Bowsprit jutting forward-left with glowing spectral bow lantern!
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx - 38, sy - 6);
  ctx.lineTo(sx - 68, sy - 20);
  ctx.stroke();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(sx - 38, sy - 7);
  ctx.lineTo(sx - 67, sy - 21);
  ctx.stroke();

  // Glowing spectral cyan-gold bow lantern hanging from the bowsprit!
  const bowSway = Math.sin(t * 3.1) * 1.6;
  const blx = sx - 65 + bowSway;
  const bly = sy - 13;
  fillR(ctx, sx - 65, sy - 19, 1, 6, '#94a3b8');
  drawLayeredHalo(
    ctx,
    blx,
    bly + 3,
    skyMode === 'night' ? 22 : 14,
    '103, 232, 249',
    skyMode === 'night' ? 0.52 : 0.32,
    4
  );
  drawBevelBox(ctx, blx - 3, bly, 6, 7.5, '#22d3ee', '#ecfeff', '#0e7490', '#0f172a');
  fillR(ctx, blx - 1.2, bly + 2, 2.5, 3.5, '#fef08a');

  // Weathered dark oak hull with stern cabin & gleaming cyan portholes
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(sx - 44, sy - 10);
  ctx.lineTo(sx + 48, sy - 18);
  ctx.lineTo(sx + 54, sy + 10);
  ctx.lineTo(sx - 32, sy + 14);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(sx - 41, sy - 8);
  ctx.lineTo(sx + 46, sy - 15);
  ctx.lineTo(sx + 50, sy + 7);
  ctx.lineTo(sx - 30, sy + 11);
  ctx.closePath();
  ctx.fill();

  // Weathered wood plank trim & brass filigree strip along hull
  fillR(ctx, sx - 36, sy - 4, 82, 2.5, '#475569');
  fillR(ctx, sx - 33, sy + 2, 79, 2, '#94a3b8');
  // Glowing cyan-gold stern cabin windows & portholes!
  for (const px of [sx - 20, sx - 6, sx + 8]) {
    fillR(ctx, px, sy - 1, 4.5, 4.5, '#0f172a');
    fillR(ctx, px + 0.8, sy - 0.2, 3, 3, '#67e8f9');
  }
  // Raised stern captain's cabin with lantern-lit transom windows
  drawBevelBox(ctx, sx + 22, sy - 26, 26, 14, '#1e293b', '#475569', '#0f172a', '#020617');
  fillR(ctx, sx + 26, sy - 22, 6, 6, '#67e8f9');
  fillR(ctx, sx + 36, sy - 22, 6, 6, '#fde047');
  drawLayeredHalo(ctx, sx + 34, sy - 19, 14, '103, 232, 249', skyMode === 'night' ? 0.34 : 0.18, 3);

  // === THREE TALL MASTS WITH GENTLY BILLOWING SPECTRAL CYAN SAILS! ===
  const masts = [
    { mx: sx - 24, topY: sy - 74, w: 22, h: 48, phase: 0.4 },
    { mx: sx + 2, topY: sy - 94, w: 30, h: 64, phase: 1.3 },
    { mx: sx + 28, topY: sy - 76, w: 20, h: 44, phase: 2.2 },
  ];

  for (const m of masts) {
    // Tall timber mast & cross-yardarms
    fillR(ctx, m.mx - 1.5, m.topY, 3, sy - m.topY - 8, '#1e293b');
    fillR(ctx, m.mx - 0.5, m.topY, 1.2, sy - m.topY - 8, '#64748b');
    fillR(ctx, m.mx - m.w * 0.55, m.topY + 10, m.w * 1.1, 2.5, '#334155');
    fillR(ctx, m.mx - m.w * 0.45, m.topY + m.h * 0.56, m.w * 0.9, 2, '#334155');

    // Gently billowing translucent spectral cyan sails!
    const billow = 4.5 + Math.sin(t * 2.1 + m.phase) * 2.6;
    const sailTop = m.topY + 12;
    const sailBot = m.topY + m.h;

    ctx.fillStyle =
      skyMode === 'night'
        ? 'rgba(34, 211, 238, 0.44)'
        : skyMode === 'sunset'
          ? 'rgba(103, 232, 249, 0.52)'
          : 'rgba(165, 243, 252, 0.62)';
    ctx.beginPath();
    ctx.moveTo(m.mx - m.w * 0.48, sailTop);
    ctx.lineTo(m.mx + m.w * 0.48, sailTop);
    ctx.quadraticCurveTo(m.mx + m.w * 0.52 - billow, (sailTop + sailBot) / 2, m.mx + m.w * 0.44, sailBot);
    ctx.lineTo(m.mx - m.w * 0.44, sailBot);
    ctx.quadraticCurveTo(m.mx - m.w * 0.52 - billow, (sailTop + sailBot) / 2, m.mx - m.w * 0.48, sailTop);
    ctx.closePath();
    ctx.fill();

    // Inner bright ghostly pearl-cyan sheen across billowing sail belly
    ctx.fillStyle = 'rgba(236, 254, 255, 0.46)';
    ctx.beginPath();
    ctx.moveTo(m.mx - m.w * 0.25, sailTop + 4);
    ctx.lineTo(m.mx + m.w * 0.22, sailTop + 4);
    ctx.quadraticCurveTo(m.mx - billow * 0.8, (sailTop + sailBot) / 2, m.mx + m.w * 0.18, sailBot - 6);
    ctx.lineTo(m.mx - m.w * 0.22, sailBot - 6);
    ctx.closePath();
    ctx.fill();

    // Subtle spectral compass-star crest on the grand center mainsail!
    if (m.w >= 28) {
      drawPixelSparkle(ctx, m.mx - billow * 0.35, (sailTop + sailBot) / 2, 4.2, '#e0f2fe');
    }

    // Fluttering spectral pennant at mast top
    const penWave = Math.sin(t * 4.2 + m.phase) * 1.5;
    fillR(ctx, m.mx - 11, m.topY + 1 + penWave * 0.5, 11, 2.5, '#22d3ee');
    fillR(ctx, m.mx - 14, m.topY + 2 + penWave, 4, 1.5, '#a5f3fc');
  }

  // === RIGHT CORAL CLIPPER PIER BOARDWALK (x: 478..632, y: 244..274) ===
  for (const px of [486, 518, 550, 582, 614]) {
    drawBevelBox(ctx, px, 236, 6, 32, '#475569', '#94a3b8', '#1e293b', '#0f172a');
  }
  drawBevelBox(ctx, 480, 246, 150, 18, '#64748b', '#cbd5e1', '#334155', '#0f172a');
  for (let dx = 490; dx < 626; dx += 10) {
    fillR(ctx, dx, 248, 1, 14, '#1e293b');
  }
  // Wooden boarding gangplank leading toward the clipper ship
  drawBevelBox(ctx, 540, 224, 16, 24, '#784828', '#b07448', '#4a2a14', '#1c1917');
  // Mooring rope connecting pier bollard to ship hull
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(520, 240);
  ctx.quadraticCurveTo(532, 246, 544, sy + 6);
  ctx.stroke();

  // Drifting cyan spectral motes dancing around the ghost clipper!
  for (let f = 0; f < 9; f++) {
    const ang = t * (0.8 + (f % 3) * 0.28) + f * 1.2;
    const fx = sx - 8 + Math.cos(ang) * (24 + (f % 4) * 10);
    const fy = 176 + Math.sin(ang * 1.25 + f) * 32;
    const pulse = 0.28 + 0.72 * Math.abs(Math.sin(t * 3.5 + f * 2.1));
    drawLayeredHalo(ctx, fx, fy, 5, '34, 211, 238', 0.45 * pulse, 2);
    fillR(ctx, fx - 0.7, fy - 0.7, 1.6, 1.6, `rgba(236, 254, 255, ${pulse.toFixed(2)})`);
  }

  if (hovered) {
    drawLayeredHalo(ctx, sx - 10, 188, 62, '34, 211, 238', 0.26, 3);
  }
}

// ============================================================================
// 7. Strictly Exclusive Coral Island NPCs (NEVER in Dongdong, Seaside, Aurora, or Maple!)
//    1) 热带鹦鹉调饮师「彩羽」 (🦜 Scarlet-gold-blue macaw parrot in tropical floral vest)
//    2) 海龟老船匠「青壳」 (🐢 Wise emerald sea-turtle artisan with spectacles & wooden mallet)
//    3) 珊瑚海豚向导「泡泡」 (🐬 Cheerful pastel-blue dolphin leaping & splashing in lagoon)
// ============================================================================

/** Exclusive NPC #1: 热带鹦鹉调饮师「彩羽」 (🦜) — behind the Bamboo Tiki Bar */
function drawNPC_ParrotBartender(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number) {
  const bob = Math.sin(t * 3.4) * 0.7;
  const shake = Math.sin(t * 8.5) * 2.2;
  const rx = Math.round(cx);
  const ry = Math.round(cy + bob);

  // Tropical floral hibiscus bartender vest (turquoise with bright pink/gold blossoms!)
  drawBevelBox(ctx, rx - 7, ry - 9, 14, 9, '#0891b2', '#22d3ee', '#155e75', '#0f172a');
  fillR(ctx, rx - 5, ry - 7.5, 2.5, 2.5, '#f472b6'); // pink floral vest bloom
  fillR(ctx, rx + 2.5, ry - 5.5, 2.5, 2.5, '#fde047'); // golden floral bloom
  fillR(ctx, rx - 1, ry - 8.5, 2, 7.5, '#fffbeb'); // crisp shirt placket

  // Vibrant scarlet macaw wings peeking out in gold & cobalt blue!
  fillR(ctx, rx - 9.5, ry - 8.5, 3, 7, '#f59e0b');
  fillR(ctx, rx - 9.5, ry - 4.5, 3, 3, '#2563eb');
  fillR(ctx, rx + 6.5, ry - 8.5, 3, 7, '#f59e0b');
  fillR(ctx, rx + 6.5, ry - 4.5, 3, 3, '#2563eb');

  // Scarlet Macaw Parrot Head + Vibrant Gold-Blue Crown Tuft!
  drawBevelBox(ctx, rx - 6.5, ry - 20, 13, 11, '#dc2626', '#f87171', '#991b1b', '#450a0a');
  // Feather crest tuft on top of head (scarlet + gold + azure!)
  fillR(ctx, rx - 3.5, ry - 24, 2.5, 4, '#ef4444');
  fillR(ctx, rx - 0.8, ry - 25.5, 2.5, 5.5, '#facc15');
  fillR(ctx, rx + 2, ry - 23.5, 2.5, 3.5, '#38bdf8');

  // Iconic white macaw eye patches & bright cheerful eyes
  fillR(ctx, rx - 5.5, ry - 17, 4.5, 4, '#ffffff');
  fillR(ctx, rx + 1, ry - 17, 4.5, 4, '#ffffff');
  fillR(ctx, rx - 3.8, ry - 16, 1.8, 1.8, '#0f172a');
  fillR(ctx, rx + 2.2, ry - 16, 1.8, 1.8, '#0f172a');
  fillR(ctx, rx - 3.4, ry - 16, 0.8, 0.8, '#ffffff');
  fillR(ctx, rx + 2.6, ry - 16, 0.8, 0.8, '#ffffff');

  // Curved golden-ivory macaw beak
  fillR(ctx, rx - 2, ry - 13.5, 4, 3, '#fef08a');
  fillR(ctx, rx - 1.5, ry - 11.5, 3, 2, '#f59e0b');
  fillR(ctx, rx - 0.8, ry - 10, 1.6, 1.2, '#78350f');

  // Wing holding a gleaming silver cocktail shaker shaking chilled coconut juice!
  const shX = rx + 9.5;
  const shY = ry - 13 + shake;
  fillR(ctx, shX - 2, shY, 4.5, 7, '#cbd5e1');
  fillR(ctx, shX - 1.5, shY - 1.5, 3.5, 2, '#f8fafc');
  fillR(ctx, shX - 1, shY + 1, 1.5, 5, '#ffffff');
  // Tiny ice sparkle when shaking!
  if (Math.abs(shake) > 1.5) {
    fillR(ctx, shX + 3, shY - 2, 1.5, 1.5, '#a5f3fc');
  }
}

/** Exclusive NPC #2: 海龟老船匠「青壳」 (🐢) — wise emerald sea-turtle artisan inspecting pier */
export function drawNPC_TurtleShipwright(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  skyMode: SkyMode
) {
  const bob = Math.sin(t * 2.0) * 0.45;
  const tap = Math.max(0, Math.sin(t * 4.4)) * 2.2;
  const rx = Math.round(x);
  const ry = Math.round(y + bob);

  // Soft sand shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 11, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sturdy emerald turtle feet / boots
  fillR(ctx, rx - 5, ry - 3, 4, 3, '#15803d');
  fillR(ctx, rx + 1.5, ry - 3, 4, 3, '#15803d');
  fillR(ctx, rx - 5, ry - 1.2, 4, 1.2, '#78350f');
  fillR(ctx, rx + 1.5, ry - 1.2, 4, 1.2, '#78350f');

  // Iconic Domed Emerald Hex-Pattern Sea-Turtle Shell behind his back!
  ctx.fillStyle = '#064e3b';
  ctx.beginPath();
  ctx.ellipse(rx - 4, ry - 13, 9, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#059669';
  ctx.beginPath();
  ctx.ellipse(rx - 4.5, ry - 13.5, 7.5, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Golden-amber shell rim & hexagonal scute highlights
  fillR(ctx, rx - 9.5, ry - 17, 4, 3, '#34d399');
  fillR(ctx, rx - 8.5, ry - 12, 4.5, 3, '#10b981');
  fillR(ctx, rx - 10, ry - 8, 5, 2, '#d97706');

  // Weathered canvas shipwright apron & cream sea-belly plastron
  drawBevelBox(ctx, rx - 5.5, ry - 18, 12, 15, '#fef3c7', '#ffffff', '#d6b478', '#3b2410');
  drawBevelBox(ctx, rx - 4.5, ry - 15, 10, 11, '#78350f', '#b45309', '#451a03', '#291508');
  fillR(ctx, rx - 2.5, ry - 10, 6, 4, '#92400e'); // tool pocket

  // Wise Sea-Turtle Head with Brass Spectacles & Captain's Cap!
  drawBevelBox(ctx, rx - 5, ry - 29, 12.5, 11, '#10b981', '#6ee7b7', '#047857', '#064e3b');
  // Sailor-shipwright flat cap
  fillR(ctx, rx - 6, ry - 32, 14, 3.5, '#1e3a8a');
  fillR(ctx, rx - 4, ry - 33, 10, 2, '#3b82f6');
  fillR(ctx, rx + 5, ry - 29.5, 4.5, 1.5, '#0f172a'); // cap visor
  fillR(ctx, rx - 0.5, ry - 32, 3, 1.5, '#fde047'); // tiny brass anchor badge

  // Gleaming round golden spectacles!
  fillR(ctx, rx - 2.5, ry - 25.5, 4, 3.5, '#f59e0b');
  fillR(ctx, rx - 1.8, ry - 24.8, 2.5, 2.2, '#e0f2fe');
  fillR(ctx, rx - 1, ry - 24.2, 1.2, 1.2, '#0f172a');
  fillR(ctx, rx + 2.5, ry - 25.5, 4, 3.5, '#f59e0b');
  fillR(ctx, rx + 3.2, ry - 24.8, 2.5, 2.2, '#e0f2fe');
  fillR(ctx, rx + 4, ry - 24.2, 1.2, 1.2, '#0f172a');
  fillR(ctx, rx + 1.5, ry - 24, 1, 1, '#f59e0b'); // bridge
  // Gentle wise smile & tiny white chin tuft
  fillR(ctx, rx + 0.5, ry - 20.5, 4, 1.2, '#064e3b');
  fillR(ctx, rx + 1, ry - 19.2, 3.5, 1.5, '#f8fafc');

  // Holding wooden carpenter's mallet tapping gently!
  fillR(ctx, rx + 6.5, ry - 14 - tap * 0.4, 3.5, 2.5, '#10b981');
  fillR(ctx, rx + 9.5, ry - 19 - tap, 1.8, 8, '#b45309'); // mallet handle
  drawBevelBox(ctx, rx + 7.5, ry - 22 - tap, 6, 4, '#d97706', '#fde047', '#78350f', '#291508');

  if (skyMode === 'night') {
    // Subtle cyan reflection on spectacles at night
    drawLayeredHalo(ctx, rx + 2, ry - 24, 10, '103, 232, 249', 0.16, 2);
  }
}

/** Exclusive NPC #3: 珊瑚海豚向导「泡泡」 (🐬) — leaping & splashing joyfully in turquoise lagoon */
function drawNPC_DolphinGuide(
  ctx: CanvasRenderingContext2D,
  cx: number,
  waterY: number,
  t: number,
  skyMode: SkyMode
) {
  // Joyful periodic arc leap out of the turquoise lagoon!
  const cycle = (t * 0.42) % 1; // ~2.4s loop
  const isLeaping = cycle < 0.58;

  if (isLeaping) {
    const p = cycle / 0.58; // 0..1 across jump
    const dx = cx - 18 + p * 36;
    const dy = waterY - Math.sin(p * Math.PI) * 24;
    const pitch = (0.5 - p) * 0.9; // tilts upward on rise, downward on dive

    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(-pitch);

    // Sleek pastel-blue dolphin body & pearl-white belly!
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.ellipse(0, -0.4, 10.8, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft pearl-white dolphin belly
    ctx.fillStyle = '#f0f9ff';
    ctx.beginPath();
    ctx.ellipse(1, 2.2, 7.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute rounded snout / rostrum
    fillR(ctx, 9.5, -1, 5.5, 2.6, '#7dd3fc');
    fillR(ctx, 10, 0.8, 4.5, 1.2, '#e0f2fe');

    // Graceful curved dorsal fin
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-2, -4.5);
    ctx.quadraticCurveTo(-4, -10.5, 2, -5.2);
    ctx.closePath();
    ctx.fill();

    // Swept pectoral flipper & forked tail flukes!
    fillR(ctx, 1, 2.5, 4, 2.8, '#38bdf8');
    fillR(ctx, -14, -3.5, 4.5, 2.5, '#38bdf8');
    fillR(ctx, -14, 1, 4.5, 2.5, '#38bdf8');

    // Cheerful sparkling dolphin eye & pink cheek blush
    fillR(ctx, 6.5, -1.6, 1.6, 1.6, '#0f172a');
    fillR(ctx, 7, -1.6, 0.7, 0.7, '#ffffff');
    fillR(ctx, 5.2, 0.5, 1.8, 1, '#fda4af');

    ctx.restore();

    // Sparkling water splash droplets & concentric foam rings on takeoff / splashdown!
    const splashNear = p < 0.22 || p > 0.78;
    if (splashNear) {
      const sx = p < 0.22 ? cx - 18 : cx + 18;
      const sp = p < 0.22 ? p / 0.22 : (p - 0.78) / 0.22;
      ctx.strokeStyle =
        skyMode === 'night'
          ? `rgba(103, 232, 249, ${(0.85 * (1 - sp)).toFixed(2)})`
          : `rgba(255, 255, 255, ${(0.88 * (1 - sp)).toFixed(2)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(sx, waterY + 2, 5 + sp * 14, 2 + sp * 4, 0, 0, Math.PI * 2);
      ctx.stroke();

      for (let d = 0; d < 5; d++) {
        const ang = -Math.PI * 0.2 - (d / 4) * Math.PI * 0.6;
        const dropX = sx + Math.cos(ang) * (4 + sp * 12);
        const dropY = waterY + Math.sin(ang) * (6 + sp * 10) + sp * sp * 8;
        fillR(ctx, dropX, dropY, 1.8, 1.8, skyMode === 'night' ? '#67e8f9' : '#ffffff');
      }
    }
  } else {
    // Between leaps: 「泡泡」 bobs happily at the surface waving her dorsal fin & blowing bubbles!
    const bobY = waterY + Math.sin(t * 5) * 1.5;
    ctx.strokeStyle = 'rgba(240, 253, 250, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, waterY + 2, 11, 3.2, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.arc(cx, bobY, 6.5, Math.PI, 0);
    ctx.fill();
    fillR(ctx, cx + 2, bobY - 3.5, 1.5, 1.5, '#0f172a');
    fillR(ctx, cx + 5.5, bobY - 2, 4, 2, '#bae6fd');
    // Tiny rising playful bubble above 「泡泡」
    const bubP = (cycle - 0.58) / 0.42;
    fillR(ctx, cx + 8, bobY - 5 - bubP * 10, 2.2, 2.2, 'rgba(224, 242, 254, 0.85)');
  }
}

// ============================================================================
// 8. Y-Sortable Interactive Props (Bamboo Barstool, Striped Beach Lounge Bench)
// ============================================================================

/** Cozy woven bamboo barstool beside 「彩羽椰汁吧」 (x=214, y=272) */
export function drawCoralBambooStool(ctx: CanvasRenderingContext2D, highlighted: boolean) {
  const x = 214;
  const y = 272;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.fillRect(x - 7, y + 3, 14, 3);
  fillR(ctx, x - 5, y, 2, 5.5, '#713f12');
  fillR(ctx, x + 3, y, 2, 5.5, '#713f12');
  fillR(ctx, x - 4, y + 2, 8, 1.2, '#ca8a04');
  fillR(ctx, x - 7, y - 3.5, 14, 4.5, highlighted ? '#fef08a' : '#422006');
  fillR(ctx, x - 6, y - 2.5, 12, 2.5, '#eab308');
  fillR(ctx, x - 5, y - 3.5, 10, 2, '#06b6d4'); // turquoise tropical seat cushion!
  fillR(ctx, x - 4, y - 3.5, 6, 1, '#a5f3fc');
}

/** Cozy coral-and-cream striped wooden beach lounge bench under palms (x=266, y=314) */
export function drawCoralBeachBench(ctx: CanvasRenderingContext2D, highlighted: boolean) {
  const cx = 266;
  const y = 314;

  // Soft sand shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.fillRect(cx - 22, y + 3, 44, 4);

  // Driftwood bench legs
  fillR(ctx, cx - 19, y - 7, 3, 12, '#784828');
  fillR(ctx, cx + 16, y - 7, 3, 12, '#784828');

  // Wooden slatted beach lounge frame
  drawBevelBox(
    ctx,
    cx - 22,
    y - 10,
    44,
    9,
    '#b07448',
    highlighted ? '#fef08a' : '#e0b88a',
    '#6b3e1f',
    '#291508'
  );
  // Coral & cream striped resort beach towel cushion draped across seat!
  for (let i = 0; i < 6; i++) {
    const sx = cx - 19 + i * 6.3;
    fillR(ctx, sx, y - 9, 6.4, 7, i % 2 === 0 ? '#fb7185' : '#fffbeb');
    fillR(ctx, sx, y - 9, 6.4, 1.8, i % 2 === 0 ? '#fda4af' : '#ffffff');
  }
  // Cute tropical straw sunhat resting on the left corner of the bench
  fillR(ctx, cx - 18, y - 11.5, 9, 2.5, '#fde047');
  fillR(ctx, cx - 16, y - 13.5, 5, 2.5, '#facc15');
  fillR(ctx, cx - 16, y - 12, 5, 1, '#f43f5e');
}

// ============================================================================
// 9. Foreground Drifting Pink Hibiscus Petals, Tropical Sparkles & Tree Shower
// ============================================================================

export function renderCoralForegroundParticles(
  ctx: CanvasRenderingContext2D,
  timeMs: number,
  skyMode: SkyMode,
  burstPetals?: readonly CoralBurstPetal[]
) {
  const t = timeMs / 1000;

  // 1. Ambient drifting pink hibiscus petals & sea-breeze blossoms!
  const petalPairs: readonly [string, string][] = [
    ['#f472b6', '#fbcfe8'],
    ['#fb7185', '#ffe4e6'],
    ['#ec4899', '#f9a8d4'],
    ['#fda4af', '#fff1f2'],
  ];
  for (let i = 0; i < 20; i++) {
    const seedX = hash2d(i, 641) * CORAL_W;
    const speedY = 10 + hash2d(i, 647) * 11;
    const x = (seedX - t * 14 + Math.sin(t * 2.0 + i * 1.6) * 18 + CORAL_W * 6) % CORAL_W;
    const y = (hash2d(i, 653) * CORAL_H + t * speedY) % CORAL_H;
    const tilt = Math.sin(t * 3.5 + i * 2.1);
    const [col, hi] = petalPairs[i % petalPairs.length];
    drawPixelHibiscusPetal(ctx, x, y, i % 3 === 0 ? 1.5 : 1.1, col, hi, tilt);
  }

  // 2. Interactive palm-shake hibiscus petals & golden tropical sparkles!
  if (burstPetals && burstPetals.length > 0) {
    for (const pt of burstPetals) {
      const p = Math.min(1, pt.life / pt.maxLife);
      const alpha = Math.max(0, 1 - p * p);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (pt.isSparkle) {
        drawPixelSparkle(ctx, pt.x, pt.y, pt.size + 0.6, pt.color);
      } else {
        const tilt = Math.sin(t * 5.2 + pt.phase);
        drawPixelHibiscusPetal(ctx, pt.x, pt.y, pt.size, pt.color, pt.hiColor, tilt);
      }
      ctx.restore();
    }
  }

  // 3. Floating bioluminescent sea-mist motes & golden island fireflies
  const moteCount = skyMode === 'night' ? 26 : skyMode === 'sunset' ? 16 : 10;
  for (let m = 0; m < moteCount; m++) {
    const mx = (hash2d(m, 719) * CORAL_W + Math.sin(t * 0.85 + m * 2.1) * 16 + CORAL_W) % CORAL_W;
    const my = 152 + ((hash2d(m, 727) * 196 - t * 5.6 + 196) % 196);
    const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * 3.6 + m * 2.4));
    const col =
      skyMode === 'night'
        ? m % 2 === 0
          ? `rgba(34, 211, 238, ${(tw * 0.88).toFixed(2)})`
          : `rgba(165, 243, 252, ${(tw * 0.82).toFixed(2)})`
        : m % 2 === 0
          ? `rgba(254, 240, 138, ${(tw * 0.78).toFixed(2)})`
          : `rgba(251, 113, 133, ${(tw * 0.72).toFixed(2)})`;
    fillR(ctx, mx, my, 1.6, 1.6, col);
    if (m % 5 === 0 && tw > 0.76) {
      fillR(ctx, mx - 1.5, my, 4, 0.8, col);
      fillR(ctx, mx + 0.3, my - 1.5, 0.8, 4, col);
    }
  }
}

// ============================================================================
// 10. Main Backdrop Scene Renderer (640x360 Logical Canvas)
// ============================================================================

export interface RenderCoralSceneParams {
  timeMs: number;
  skyMode: SkyMode;
  hoveredId: string | null;
  pearlGlowElapsedSec: number | null;
}

export function renderCoralIslandScene(
  ctx: CanvasRenderingContext2D,
  params: RenderCoralSceneParams
): void {
  const { timeMs, skyMode, hoveredId, pearlGlowElapsedSec } = params;
  const t = timeMs / 1000;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Dynamic Tropical Sky (碧海晴空 / 珊瑚晚霞 / 荧光星海) & Drifting Seagulls
  drawTropicalSkyAndSeagulls(ctx, t, skyMode);

  // 2. Distant Coral Atolls, Shimmering Turquoise Lagoon, Leaping Fish, Dolphin 「泡泡」 & Bioluminescent Tide
  drawDistantIsletsAndLagoon(ctx, t, skyMode);

  // 3. Swaying Curved Coconut Palm Trees framing the beach & lagoon!
  const bgPalms: readonly [number, number, number, number, number, number][] = [
    [118, 254, 72, -16, 0.96, 0.4],
    [252, 260, 82, 18, 1.08, 1.5],
    [282, 258, 66, -12, 0.88, 2.7],
    [438, 256, 76, 15, 0.98, 3.8],
    [464, 254, 62, -10, 0.84, 5.1],
  ];
  for (const [px, py, h, lean, sc, sd] of bgPalms) {
    drawCurvedCoconutPalm(ctx, px, py, h, lean, sc, t, sd, skyMode);
  }

  // 4. Five Signature Coral Pearl Island Interactive Landmarks!
  drawCoralSailboatDock(ctx, t, skyMode, hoveredId === 'coralDock');
  drawCoconutTikiBar(ctx, t, skyMode, hoveredId === 'coconutBar');
  drawPearlClamArch(ctx, t, skyMode, hoveredId === 'pearlArch', pearlGlowElapsedSec);
  drawGhostShipPier(ctx, t, skyMode, hoveredId === 'ghostShipPier');

  // 5. Warm Tropical Bamboo Tiki Torch Posts lining the boardwalk!
  const torchSpots: readonly [number, number][] = [
    [122, 268],
    [332, 268],
    [454, 268],
  ];
  for (let i = 0; i < torchSpots.length; i++) {
    const [tx, ty] = torchSpots[i];
    const fl = 0.88 + 0.12 * Math.sin(t * 6.2 + i * 2.1);
    fillR(ctx, tx - 1, ty - 22, 2.5, 22, '#713f12');
    fillR(ctx, tx - 2.5, ty - 26, 5.5, 5, '#a16207');
    // Flickering warm flame crown
    fillR(ctx, tx - 2, ty - 30, 4.5, 4.5, '#f97316');
    fillR(ctx, tx - 1.2, ty - 31.5, 2.6, 3.5, '#fef08a');
    drawLayeredHalo(
      ctx,
      tx,
      ty - 28,
      (skyMode === 'night' ? 24 : 13) * fl,
      '251, 146, 60',
      (skyMode === 'night' ? 0.38 : 0.2) * fl,
      4
    );
    if (skyMode !== 'day') {
      ctx.fillStyle = `rgba(253, 186, 116, ${((skyMode === 'night' ? 0.14 : 0.08) * fl).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(tx, ty + 1, 13, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 6. Foreground corner curved palm fronds for cozy cinematic framing
  drawCurvedCoconutPalm(ctx, 10, 354, 62, 18, 0.82, t, 7.2, skyMode);
  drawCurvedCoconutPalm(ctx, 632, 354, 64, -18, 0.84, t, 8.6, skyMode);

  ctx.restore();
}
