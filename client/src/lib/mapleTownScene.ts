/**
 * 🍁 《赤枫古镇》 (Maple Lantern Town)
 * Koi-Density Micro-Pixel Eastern Autumn Lantern Town Renderer, Collision Map,
 * Hotspots, Sky Lanterns, Koi Reflection Stream & 3 Strictly Exclusive Autumn NPCs.
 *
 * Logical resolution: 640x360 (rendered at 2x native 1280x720 crisp HiDPI pixel art).
 * Pure crisp pixel geometry & layered translucent alpha glows only.
 */

import type { SkyMode } from '../components/PixelCabinExterior';
import type { ZoneCollisionMap } from './collision';
import { hash2d } from './pixelRenderer';

export const MAPLE_W = 640;
export const MAPLE_H = 360;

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
    emoji: '🚉',
    label: '赤枫古巷车站',
    shortLabel: '古巷车站',
    subLabel: '乘秋枫列车回东东镇',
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
    emoji: '🍡',
    label: '团子丸鲷鱼烧抹茶摊 · 团子丸',
    shortLabel: '鲷鱼烧摊',
    subLabel: '品热抹茶鲷鱼烧 +10🍯',
    accent: '#f43f5e',
    x: 128,
    y: 168,
    w: 104,
    h: 108,
    walkX: 210,
    walkY: 282,
    tagX: 180,
    tagY: 156,
  },
  {
    id: 'mapleBench',
    emoji: '🪑',
    label: '红叶茶亭木长椅',
    shortLabel: '红叶长椅',
    subLabel: '桥畔赏枫听溪 · 轻摇红枫',
    accent: '#fbbf24',
    x: 222,
    y: 298,
    w: 46,
    h: 30,
    walkX: 244,
    walkY: 326,
    tagX: 244,
    tagY: 286,
  },
  {
    id: 'umbrellaStall',
    emoji: '☂️',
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
    emoji: '🎋',
    label: '古社绘马祈愿架',
    shortLabel: '绘马祈愿',
    subLabel: '挂上心愿绘马祈福 ✨',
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
    emoji: '🏮',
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
    // Sparkling Autumn Koi Reflection Stream (crossed via the Vermilion Drum Bridge!)
    { x: 284, y: 250, w: 66, h: 110 },
    // Maple Tea Bench backrest footprint (approach comfortably from south side y=326)
    { x: 226, y: 306, w: 36, h: 12 },
    // Umbrella Artisan Rack small base
    { x: 374, y: 254, w: 46, h: 10 },
    // Shrine Maiden Fox 「绯樱」 plinth
    { x: 512, y: 256, w: 16, h: 12 },
  ],
  walkableOverrides: [
    // Arched Vermilion Wooden Drum Bridge over the Koi Stream!
    { x: 274, y: 272, w: 86, h: 30 },
    // Left bank stone promenade (Station -> Taiyaki Stall -> Bridge)
    { x: 20, y: 266, w: 256, h: 38 },
    // Right bank stone plaza (Bridge -> Umbrella Stall -> Ema Rack -> Grand Torii)
    { x: 356, y: 268, w: 260, h: 66 },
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
    emoji: '🐟',
    name: '红豆栗蓉脆皮鲷鱼烧',
    desc: '铁模现烤的焦香脆皮包裹绵密丹波红豆与秋栗，从鱼尾吃到鱼头都满馅！',
    quote: '团子丸挥着铁铲笑道：“汪！刚出炉最酥脆，小心烫嘴哟～”',
  },
  {
    id: 'uji_matcha_bowl',
    emoji: '🍵',
    name: '石臼现点手打热抹茶',
    desc: '茶筅打出翠绿细腻泡沫，淡淡海苔清香与甘甜回韵，最配红豆鲷鱼烧。',
    quote: '团子丸扶正白布头带：“秋风微凉，喝一口热抹茶，赏枫更有滋味！”',
  },
  {
    id: 'maple_dango',
    emoji: '🍡',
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
    emoji: '🍁',
    name: '朱砂醉枫二十四骨伞',
    desc: '手刷桐油泛着柔亮琥珀光，伞面绘满随雨滴晕开的层叠红枫。',
    palette: '#dc2626',
  },
  {
    id: 'golden_ginkgo',
    emoji: '🌙',
    name: '月影金杏竹骨油纸伞',
    desc: '明黄与绛紫交织的秋夜色调，伞骨轻盈，撑开如同一轮秋月。',
    palette: '#f59e0b',
  },
  {
    id: 'indigo_koi',
    emoji: '🎏',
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
    emoji: '🦊',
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
    emoji: '🐕',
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
    emoji: '🦝',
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
  outline = '#24110b'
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

function drawPixelMapleLeaf(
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
  // Crisp 5-lobe micro-pixel autumn maple leaf silhouette
  fillR(ctx, x - s, y, s * 2 + 1, s, color);
  fillR(ctx, x + dx, y - s, s, s * 2 + 1, color);
  fillR(ctx, x - s * 0.5, y - s * 0.5, s, s, hiColor);
}

// ============================================================================
// 3. Dynamic Autumn Sky, Crescent Moon / Warm Sun & Rising Sky Lanterns (天灯)
// ============================================================================

function drawAutumnSkyAndLanterns(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode) {
  // 1. Stepped crisp Eastern autumn sky gradient bands
  const bands: readonly { y: number; h: number; color: string }[] =
    skyMode === 'day'
      ? [
          { y: 0, h: 28, color: '#2c5a8a' },
          { y: 28, h: 30, color: '#4d82ad' },
          { y: 58, h: 34, color: '#86adc4' },
          { y: 92, h: 36, color: '#e6be9a' },
          { y: 128, h: 48, color: '#fae0be' },
        ]
      : skyMode === 'sunset'
        ? [
            { y: 0, h: 26, color: '#241236' },
            { y: 26, h: 28, color: '#4f1d47' },
            { y: 54, h: 32, color: '#992b41' },
            { y: 86, h: 38, color: '#d95b38' },
            { y: 124, h: 52, color: '#f6a756' },
          ]
        : [
            { y: 0, h: 28, color: '#0c081a' },
            { y: 28, h: 32, color: '#17102e' },
            { y: 60, h: 34, color: '#27173f' },
            { y: 94, h: 36, color: '#3b1c40' },
            { y: 130, h: 46, color: '#4f243b' },
          ];

  for (const b of bands) {
    fillR(ctx, 0, b.y, MAPLE_W, b.h, b.color);
  }

  // 2. Twinkling warm autumn stars (vivid at night, emerging at sunset)
  if (skyMode !== 'day') {
    const starCount = skyMode === 'night' ? 84 : 34;
    for (let i = 0; i < starCount; i++) {
      const sx = Math.floor(hash2d(i, 23) * MAPLE_W);
      const sy = Math.floor(hash2d(i, 47) * (skyMode === 'night' ? 122 : 74));
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (1.6 + (i % 4) * 0.6) + i * 2.3));
      const a = (skyMode === 'night' ? 0.9 : 0.56) * tw;
      const col =
        i % 6 === 0
          ? `rgba(254, 240, 138, ${a.toFixed(2)})`
          : i % 5 === 0
            ? `rgba(253, 186, 116, ${a.toFixed(2)})`
            : `rgba(255, 247, 237, ${a.toFixed(2)})`;
      const sz = i % 11 === 0 ? 1.8 : 1;
      fillR(ctx, sx, sy, sz, sz, col);
      if (i % 15 === 0 && tw > 0.78) {
        fillR(ctx, sx - 1.5, sy, 4, 0.8, col);
        fillR(ctx, sx, sy - 1.5, 0.8, 4, col);
      }
    }
  }

  // 3. Soft drifting autumn cloud wisps
  const cloudCol =
    skyMode === 'day'
      ? 'rgba(255, 247, 237, 0.55)'
      : skyMode === 'sunset'
        ? 'rgba(254, 215, 170, 0.36)'
        : 'rgba(136, 74, 112, 0.22)';
  for (let c = 0; c < 5; c++) {
    const cx = ((hash2d(c, 31) * MAPLE_W + t * (3.2 + c * 0.6)) % (MAPLE_W + 90)) - 45;
    const cy = 22 + c * 17;
    const cw = 34 + (c % 3) * 16;
    fillR(ctx, cx, cy, cw, 4, cloudCol);
    fillR(ctx, cx + 6, cy - 3, cw - 12, 3, cloudCol);
  }

  // 4. Celestial body: Warm Autumn Sun / Persimmon Sunset / Glowing Crescent Moon
  if (skyMode === 'day') {
    drawLayeredHalo(ctx, 316, 50, 40, '254, 240, 138', 0.4, 4);
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(316, 50, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(316, 50, 8.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (skyMode === 'sunset') {
    drawLayeredHalo(ctx, 320, 108, 54, '251, 146, 60', 0.42, 4);
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(320, 108, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(320, 108, 11.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    drawLayeredHalo(ctx, 296, 42, 32, '254, 240, 138', 0.34, 4);
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(296, 42, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#150f2b';
    ctx.beginPath();
    ctx.arc(301, 39, 9.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Rising Glowing Sky Lanterns (天灯) floating peacefully upward!
  const lanternCount = skyMode === 'night' ? 18 : skyMode === 'sunset' ? 13 : 5;
  for (let i = 0; i < lanternCount; i++) {
    const seedX = hash2d(i, 83) * (MAPLE_W - 40) + 20;
    const riseSpeed = 5.5 + hash2d(i, 89) * 6.5;
    const cycleH = 165;
    const rawY = hash2d(i, 97) * cycleH - t * riseSpeed;
    const ly = ((rawY % cycleH) + cycleH) % cycleH - 12;
    const swayX = Math.sin(t * (0.9 + (i % 3) * 0.3) + i * 1.9) * 10;
    const lx = seedX + swayX;
    const scale = i % 3 === 0 ? 1.15 : i % 3 === 1 ? 0.85 : 0.62;
    const flicker = 0.84 + 0.16 * Math.sin(t * 5.2 + i * 2.7);
    const fadeTop = Math.max(0, Math.min(1, (ly + 10) / 28));
    const fadeBot = Math.max(0, Math.min(1, (150 - ly) / 28));
    const env = fadeTop * fadeBot;
    if (env <= 0.04) continue;

    const haloAlpha = (skyMode === 'night' ? 0.42 : skyMode === 'sunset' ? 0.32 : 0.14) * env * flicker;
    drawLayeredHalo(ctx, lx, ly, 12 * scale, '251, 146, 60', haloAlpha, 3);

    const w = 4.6 * scale;
    const h = 6.2 * scale;
    // Warm crimson-amber rice-paper sky lantern body
    fillR(ctx, lx - w / 2, ly - h / 2, w, h, `rgba(234, 88, 12, ${(0.88 * env).toFixed(2)})`);
    fillR(
      ctx,
      lx - w * 0.36,
      ly - h * 0.32,
      w * 0.72,
      h * 0.66,
      `rgba(251, 191, 36, ${(0.94 * env).toFixed(2)})`
    );
    // Bright warm candle core at bottom rim
    fillR(
      ctx,
      lx - w * 0.22,
      ly + h * 0.1,
      w * 0.44,
      h * 0.28,
      `rgba(254, 249, 195, ${(0.96 * env * flicker).toFixed(2)})`
    );
    fillR(ctx, lx - w * 0.3, ly + h * 0.46, w * 0.6, 0.9, `rgba(120, 53, 15, ${(0.8 * env).toFixed(2)})`);
  }
}

// ============================================================================
// 4. Layered Crimson & Amber Autumn Hills + Distant Pagoda Silhouettes
// ============================================================================

function drawAutumnHills(ctx: CanvasRenderingContext2D, skyMode: SkyMode) {
  // Far misty autumn mountains
  const farHill = skyMode === 'day' ? '#9e6872' : skyMode === 'sunset' ? '#702741' : '#2a1636';
  const farLit = skyMode === 'day' ? '#c98878' : skyMode === 'sunset' ? '#a63a47' : '#3d1e42';

  ctx.fillStyle = farHill;
  ctx.beginPath();
  ctx.moveTo(0, 182);
  ctx.lineTo(0, 128);
  ctx.quadraticCurveTo(85, 86, 178, 124);
  ctx.quadraticCurveTo(272, 74, 370, 126);
  ctx.quadraticCurveTo(474, 72, 566, 108);
  ctx.quadraticCurveTo(612, 92, 640, 114);
  ctx.lineTo(640, 182);
  ctx.closePath();
  ctx.fill();

  // Warm sunlit/lantern-lit mountain ridge crests
  ctx.fillStyle = farLit;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.quadraticCurveTo(85, 86, 178, 124);
  ctx.quadraticCurveTo(272, 74, 370, 126);
  ctx.quadraticCurveTo(474, 72, 566, 108);
  ctx.lineTo(566, 116);
  ctx.quadraticCurveTo(474, 84, 370, 134);
  ctx.quadraticCurveTo(272, 86, 178, 132);
  ctx.quadraticCurveTo(85, 96, 0, 136);
  ctx.closePath();
  ctx.fill();

  // Distant poetic 3-tier pagoda silhouette perched on far left-center hill (x=236, y=94)
  const pagCol = skyMode === 'day' ? '#5c3342' : skyMode === 'sunset' ? '#3d142c' : '#160b24';
  fillR(ctx, 235, 76, 2, 7, pagCol);
  for (let tier = 0; tier < 3; tier++) {
    const ty = 83 + tier * 6;
    const tw = 10 + tier * 4;
    fillR(ctx, 236 - tw / 2, ty, tw, 2.5, pagCol);
    fillR(ctx, 236 - (tw - 4) / 2, ty + 2, tw - 4, 4, pagCol);
    // Tiny warm glowing pagoda window
    fillR(ctx, 235, ty + 3, 2, 2, '#fde047');
  }

  // Midground vibrant crimson & amber maple foothills!
  const midCrimson = skyMode === 'day' ? '#b83c2c' : skyMode === 'sunset' ? '#8f2222' : '#3d1522';
  const midAmber = skyMode === 'day' ? '#d97724' : skyMode === 'sunset' ? '#c24d22' : '#572226';
  const midGold = skyMode === 'day' ? '#eab308' : skyMode === 'sunset' ? '#e58325' : '#6e3429';

  ctx.fillStyle = midCrimson;
  ctx.beginPath();
  ctx.moveTo(0, 190);
  ctx.lineTo(0, 148);
  ctx.quadraticCurveTo(70, 122, 152, 152);
  ctx.quadraticCurveTo(246, 126, 318, 158);
  ctx.quadraticCurveTo(418, 124, 514, 142);
  ctx.quadraticCurveTo(582, 114, 640, 136);
  ctx.lineTo(640, 190);
  ctx.closePath();
  ctx.fill();

  // Layered autumn foliage scallops (scarlet, burnt orange & golden maple clusters) along midground hills
  for (let i = 0; i < 30; i++) {
    const fx = i * 22 + 8;
    const hillY =
      146 +
      Math.sin(i * 0.65) * 10 +
      (fx > 490 ? -14 : 0);
    const rad = 11 + (i % 3) * 4;
    ctx.fillStyle = i % 3 === 0 ? midAmber : i % 3 === 1 ? midCrimson : midGold;
    ctx.beginPath();
    ctx.arc(fx, hillY, rad, Math.PI, 0);
    ctx.fill();
  }
}

function drawAutumnMapleTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  scale: number,
  t: number,
  seed: number,
  skyMode: SkyMode,
  variant: 'crimson' | 'amber' | 'scarlet' = 'crimson'
) {
  const sway = Math.sin(t * 1.45 + seed) * 1.4 * scale;
  const trunkW = Math.max(3, Math.round(5 * scale));
  const trunkH = Math.max(12, Math.round(22 * scale));

  // Soft ground shadow
  ctx.fillStyle = 'rgba(26, 10, 12, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x, baseY + 1, 13 * scale, 3.2 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Graceful curved dark-bark maple trunk & twin branches
  fillR(ctx, x - trunkW / 2, baseY - trunkH, trunkW, trunkH, '#3b1d12');
  fillR(ctx, x - trunkW / 2 + 1, baseY - trunkH, Math.max(1, trunkW * 0.35), trunkH, '#613320');
  // Left & right boughs
  fillR(ctx, x - 9 * scale, baseY - trunkH + 3 * scale, 9 * scale, 2.5 * scale, '#3b1d12');
  fillR(ctx, x + 1 * scale, baseY - trunkH + 1 * scale, 9 * scale, 2.5 * scale, '#3b1d12');

  // Rich multi-layered autumn maple foliage palette
  let darkC = '#6e141a';
  let midC = '#b91c1c';
  let hiC = '#ef4444';
  let tipC = '#fb923c';
  if (variant === 'amber') {
    darkC = '#7c2d12';
    midC = '#c2410c';
    hiC = '#f59e0b';
    tipC = '#fde047';
  } else if (variant === 'scarlet') {
    darkC = '#7f1d1d';
    midC = '#dc2626';
    hiC = '#f97316';
    tipC = '#fbbf24';
  }
  if (skyMode === 'night') {
    darkC = variant === 'amber' ? '#451a0a' : '#3d0c14';
    midC = variant === 'amber' ? '#853114' : '#7a1622';
    hiC = variant === 'amber' ? '#c25918' : '#b8252a';
    tipC = variant === 'amber' ? '#e59a32' : '#e05338';
  }

  const puffs = [
    { ox: -13, oy: -20, rx: 11, ry: 7.5 },
    { ox: 12, oy: -22, rx: 12, ry: 8 },
    { ox: -4, oy: -29, rx: 13, ry: 8.5 },
    { ox: 7, oy: -31, rx: 10, ry: 7 },
    { ox: 0, oy: -36, rx: 10.5, ry: 6.5 },
  ];

  // Dark lower canopy depth
  ctx.fillStyle = darkC;
  for (const p of puffs) {
    ctx.beginPath();
    ctx.ellipse(x + p.ox * scale + sway * 0.6, baseY + (p.oy + 2) * scale, p.rx * scale, p.ry * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Mid scarlet-crimson canopy mass
  ctx.fillStyle = midC;
  for (const p of puffs) {
    ctx.beginPath();
    ctx.ellipse(x + p.ox * scale + sway * 0.85, baseY + p.oy * scale, p.rx * 0.9 * scale, p.ry * 0.85 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bright sunlit / lantern-lit upper crown clusters
  ctx.fillStyle = hiC;
  for (const p of puffs) {
    ctx.beginPath();
    ctx.ellipse(
      x + (p.ox - 1.5) * scale + sway,
      baseY + (p.oy - 2.2) * scale,
      p.rx * 0.65 * scale,
      p.ry * 0.56 * scale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  // Crisp golden-amber autumn leaf flecks on crown edge
  for (let k = 0; k < 7; k++) {
    const lx = x + (hash2d(k, Math.round(seed * 17)) - 0.5) * 32 * scale + sway;
    const ly = baseY - (20 + hash2d(k, Math.round(seed * 31)) * 20) * scale;
    fillR(ctx, lx, ly, 2.2 * scale, 1.5 * scale, tipC);
  }
}

// ============================================================================
// 5. Autumn Flagstone Ground, Reflection Stream, Animated Koi & Drum Bridge
// ============================================================================

function drawTerrainStreamAndBridgeBack(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode
) {
  // Upper autumn earth & mossy temple terrace (y: 174..258)
  const terraceTop = skyMode === 'night' ? '#4a302d' : skyMode === 'sunset' ? '#854c3b' : '#9c6b4e';
  const terraceMid = skyMode === 'night' ? '#362122' : skyMode === 'sunset' ? '#63372d' : '#7a523b';
  fillR(ctx, 0, 176, MAPLE_W, 84, terraceMid);
  fillR(ctx, 0, 176, MAPLE_W, 18, terraceTop);

  // Main cobblestone autumn town courtyard (y: 252..360)
  const groundMain = skyMode === 'night' ? '#47363c' : skyMode === 'sunset' ? '#7d574b' : '#b89474';
  const groundWarm = skyMode === 'night' ? '#594246' : skyMode === 'sunset' ? '#966854' : '#cca886';
  const groundEdge = skyMode === 'night' ? '#33242b' : skyMode === 'sunset' ? '#5e3d37' : '#947255';
  fillR(ctx, 0, 252, MAPLE_W, 108, groundMain);
  fillR(ctx, 0, 252, MAPLE_W, 12, groundEdge);
  fillR(ctx, 0, 266, MAPLE_W, 56, groundWarm);

  // Traditional warm slate flagstones across the ancient lane (left & right of stream)
  const stoneBase = skyMode === 'night' ? '#524452' : skyMode === 'sunset' ? '#8a6864' : '#a89688';
  const stoneHi = skyMode === 'night' ? '#6e5c6b' : skyMode === 'sunset' ? '#b08b82' : '#d1c2b4';
  const stoneGap = skyMode === 'night' ? '#2c202b' : skyMode === 'sunset' ? '#4f3533' : '#6e5c50';

  for (let row = 0; row < 3; row++) {
    const py = 272 + row * 12;
    for (let px = 18; px < 614; px += 17) {
      if (px > 268 && px < 358) continue; // leave channel for stream & drum bridge
      const off = (row % 2) * 8;
      const w = 13 + Math.floor(hash2d(px, row * 19 + 7) * 3);
      fillR(ctx, px + off, py, w, 9, stoneGap);
      fillR(ctx, px + off + 0.5, py + 0.5, w - 1, 7.5, stoneBase);
      fillR(ctx, px + off + 1, py + 1, w - 3, 1.5, stoneHi);
    }
  }

  // Scattered fallen crimson & golden maple leaves carpeting the cobblestones!
  const leafPalette = ['#dc2626', '#ef4444', '#f97316', '#f59e0b', '#fbbf24'];
  for (let i = 0; i < 68; i++) {
    const lx = 14 + Math.floor(hash2d(i, 127) * (MAPLE_W - 28));
    if (lx > 278 && lx < 354) continue;
    const ly = 258 + Math.floor(hash2d(i, 131) * 96);
    const col = leafPalette[i % leafPalette.length];
    fillR(ctx, lx, ly, 2.5, 1.5, col);
    if (i % 3 === 0) {
      fillR(ctx, lx + 1, ly - 0.8, 1.5, 2.5, col);
    }
  }

  // === 🌊 SPARKLING AUTUMN REFLECTION STREAM (x: 286..348, y: 186..360) ===
  const stX = 286;
  const stW = 62;

  // Stone river embankment walls on both sides of the stream
  for (let sy = 188; sy < 360; sy += 10) {
    fillR(ctx, stX - 5, sy, 6, 9, '#3f3438');
    fillR(ctx, stX - 4, sy + 1, 4, 7, '#78686c');
    fillR(ctx, stX + stW - 1, sy, 6, 9, '#3f3438');
    fillR(ctx, stX + stW, sy + 1, 4, 7, '#78686c');
  }

  // Deep reflective autumn water body
  const waterDeep = skyMode === 'night' ? '#141b36' : skyMode === 'sunset' ? '#3a223b' : '#255c78';
  const waterMid = skyMode === 'night' ? '#1e2c52' : skyMode === 'sunset' ? '#593048' : '#377e9e';
  fillR(ctx, stX, 188, stW, 172, waterDeep);
  fillR(ctx, stX + 5, 188, stW - 10, 172, waterMid);

  // Shimmering autumn maple & lantern reflections rippling down the water!
  for (let ry = 192; ry < 356; ry += 6) {
    const wave = Math.sin(t * 2.4 + ry * 0.16) * 4;
    const isCrimson = ry % 18 === 0;
    const isGold = ry % 12 === 0;
    const col = isCrimson
      ? skyMode === 'night'
        ? 'rgba(220, 38, 38, 0.24)'
        : 'rgba(239, 68, 68, 0.30)'
      : isGold
        ? 'rgba(251, 191, 36, 0.28)'
        : 'rgba(254, 243, 199, 0.16)';
    fillR(ctx, stX + 10 + wave, ry, 28 + (ry % 11), 2, col);
  }

  // === 🐠 TINY ANIMATED ORANGE, GOLD & CALICO KOI SWIMMING BENEATH THE STREAM! ===
  const koiList = [
    { cx: 316, cy: 234, rx: 16, ry: 12, spd: 0.9, phase: 0.2, body: '#f97316', fin: '#fef08a', spot: '#ffffff' },
    { cx: 320, cy: 252, rx: 14, ry: 8, spd: -0.78, phase: 2.1, body: '#fbbf24', fin: '#fef9c3', spot: '#ef4444' },
    { cx: 312, cy: 324, rx: 17, ry: 13, spd: 0.85, phase: 1.4, body: '#ef4444', fin: '#fed7aa', spot: '#ffffff' },
    { cx: 322, cy: 338, rx: 15, ry: 10, spd: -0.95, phase: 4.0, body: '#fb923c', fin: '#fffbeb', spot: '#dc2626' },
    { cx: 317, cy: 210, rx: 13, ry: 7, spd: 0.72, phase: 3.1, body: '#f59e0b', fin: '#fef08a', spot: '#ffffff' },
  ];

  for (const koi of koiList) {
    const ang = t * koi.spd + koi.phase;
    const kx = koi.cx + Math.cos(ang) * koi.rx;
    const ky = koi.cy + Math.sin(ang) * koi.ry;
    const dirX = -Math.sin(ang) * koi.spd;
    const facingR = dirX >= 0;
    const tailWag = Math.sin(t * 9.5 + koi.phase) * 1.5;

    // Subtle underwater ripple ring around swimming koi
    ctx.strokeStyle = 'rgba(255, 247, 237, 0.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(kx, ky, 6.5, 2.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Koi body & fluttering caudal fin
    const bx = Math.round(kx * 2) / 2;
    const by = Math.round(ky * 2) / 2;
    fillR(ctx, bx - 3, by - 1.5, 6, 3, koi.body);
    fillR(ctx, bx - 1, by - 1, 2.5, 2, koi.spot);
    if (facingR) {
      fillR(ctx, bx - 5.5, by - 1.5 + tailWag * 0.5, 3, 3, koi.fin);
      fillR(ctx, bx + 2.5, by - 1, 1.5, 2, koi.body);
    } else {
      fillR(ctx, bx + 2.5, by - 1.5 + tailWag * 0.5, 3, 3, koi.fin);
      fillR(ctx, bx - 4, by - 1, 1.5, 2, koi.body);
    }
  }

  // Drifting fallen maple leaves floating downstream on the water
  for (let fl = 0; fl < 6; fl++) {
    const fy = 192 + ((hash2d(fl, 211) * 164 + t * 8.5) % 164);
    const fx = stX + 10 + hash2d(fl, 223) * (stW - 20) + Math.sin(t * 2 + fl) * 3;
    fillR(ctx, fx, fy, 2.5, 1.5, fl % 2 === 0 ? '#ef4444' : '#f59e0b');
  }

  // === 🌉 ARCHED VERMILION WOODEN DRUM BRIDGE (Deck + Back Railing, x: 270..364, y: 266..304) ===
  // Bridge shadow cast across water beneath the arch
  fillR(ctx, stX, 294, stW, 12, 'rgba(12, 8, 22, 0.36)');

  // Arched dark cedar under-beam & arched planks
  for (let bx = 272; bx <= 360; bx += 4) {
    const u = (bx - 272) / 88;
    const archLift = Math.sin(u * Math.PI) * 7.5;
    const deckY = 274 - archLift;
    // Bridge plank column
    fillR(ctx, bx, deckY, 3.5, 28, (Math.floor(bx / 4) % 2 === 0) ? '#8f5129' : '#a15d30');
    fillR(ctx, bx, deckY, 3.5, 2, '#d48c50'); // sunlit upper plank bevel
    fillR(ctx, bx, deckY + 26, 3.5, 3.5, '#592d14'); // lower arch timber trim
  }

  // Back Vermilion Railing (drawn BEFORE characters so players stand in front of it!)
  for (let bx = 272; bx <= 360; bx += 4) {
    const u = (bx - 272) / 88;
    const archLift = Math.sin(u * Math.PI) * 7.5;
    const railTop = 262 - archLift;
    fillR(ctx, bx, railTop, 4.2, 2.5, '#dc2626');
    fillR(ctx, bx, railTop, 4.2, 0.9, '#fca5a5');
    fillR(ctx, bx, railTop + 5, 4.2, 2, '#991b1b');
  }
  // Back vermilion posts & gleaming golden giboshi finials
  for (const px of [272, 294, 316, 338, 360]) {
    const u = (px - 272) / 88;
    const archLift = Math.sin(u * Math.PI) * 7.5;
    const postY = 259 - archLift;
    fillR(ctx, px - 1.5, postY, 3.5, 16, '#b91c1c');
    fillR(ctx, px - 0.5, postY, 1.5, 16, '#ef4444');
    // Golden brass giboshi finial cap
    fillR(ctx, px - 2, postY - 3, 4.5, 3.5, '#f59e0b');
    fillR(ctx, px - 1, postY - 4.5, 2.5, 2, '#fef08a');
  }
}

/** Y-sortable Front Vermilion Railing of the Arched Drum Bridge (drawn at y=304) */
export function drawMapleBridgeFrontRail(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode
) {
  for (let bx = 272; bx <= 360; bx += 4) {
    const u = (bx - 272) / 88;
    const archLift = Math.sin(u * Math.PI) * 7.5;
    const railTop = 290 - archLift;
    fillR(ctx, bx, railTop, 4.2, 2.8, '#dc2626');
    fillR(ctx, bx, railTop, 4.2, 1, '#fca5a5');
    fillR(ctx, bx, railTop + 5.5, 4.2, 2.2, '#991b1b');
  }
  for (const px of [272, 294, 316, 338, 360]) {
    const u = (px - 272) / 88;
    const archLift = Math.sin(u * Math.PI) * 7.5;
    const postY = 287 - archLift;
    fillR(ctx, px - 1.5, postY, 3.8, 16, '#991b1b');
    fillR(ctx, px - 0.5, postY, 1.6, 15, '#ef4444');
    fillR(ctx, px - 2, postY - 3, 4.8, 3.5, '#d97706');
    fillR(ctx, px - 1, postY - 4.5, 2.6, 2, '#fef08a');
  }
  // Twin glowing bridge-post paper lanterns on the center posts!
  const glowR = skyMode === 'night' ? 18 : skyMode === 'sunset' ? 14 : 9;
  const glowA = skyMode === 'night' ? 0.36 : skyMode === 'sunset' ? 0.26 : 0.14;
  const pulse = 0.9 + 0.1 * Math.sin(t * 4.1);
  for (const lx of [272, 360]) {
    drawLayeredHalo(ctx, lx, 281, glowR * pulse, '251, 146, 60', glowA, 3);
    fillR(ctx, lx - 2.5, 278, 5, 6, '#dc2626');
    fillR(ctx, lx - 1.5, 279, 3, 4, '#fef08a');
  }
}

// ============================================================================
// 6. Eastern Autumn Buildings & Landmarks
// ============================================================================

function drawMapleStation(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
) {
  // Timber rail tracks entering from left (x: 0..114, y: 224..236)
  fillR(ctx, 0, 224, 114, 12, '#3b2b28');
  for (let tx = 4; tx < 110; tx += 9) {
    fillR(ctx, tx, 225, 4, 10, '#633c24');
  }
  fillR(ctx, 0, 226, 112, 1.5, '#cbd5e1');
  fillR(ctx, 0, 232, 112, 1.5, '#94a3b8');

  // Autumn Crimson & Gold Express Carriage waiting at platform (x: 2..66, y: 194..226)
  drawBevelBox(ctx, 2, 194, 62, 30, '#881337', '#e11d48', '#4c0519', '#1c0a0d');
  fillR(ctx, 2, 212, 62, 3, '#f59e0b');
  for (const wx of [10, 26, 42]) {
    drawBevelBox(ctx, wx, 200, 11, 10, '#fef08a', '#ffffff', '#f59e0b', '#2b130a');
    if (skyMode !== 'day') {
      drawLayeredHalo(ctx, wx + 5.5, 205, 11, '254, 240, 138', 0.26, 2);
    }
  }
  // Gently drifting steam puffs from autumn train
  for (let s = 0; s < 3; s++) {
    const p = (t * 0.6 + s * 0.33) % 1;
    const sx = 54 + p * 12 + Math.sin(t * 2 + s) * 2;
    const sy = 188 - p * 18;
    ctx.fillStyle = `rgba(255, 247, 237, ${(0.5 * (1 - p)).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2 + p * 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Warm golden train headlight
  fillR(ctx, 62, 214, 3, 4, '#fef9c3');
  drawLayeredHalo(ctx, 64, 216, 12, '254, 240, 138', skyMode === 'night' ? 0.4 : 0.22, 3);

  // Cedar timber platform deck & steps
  drawBevelBox(ctx, 16, 236, 100, 18, '#7c4a26', '#b87642', '#4d2b14', '#241209');
  for (let px = 22; px < 112; px += 12) {
    fillR(ctx, px, 238, 1, 14, '#522e16');
  }
  drawBevelBox(ctx, 62, 250, 26, 6, '#965c32', '#cc8d56', '#5e361a', '#241209');

  // Traditional timber shelter posts & curved dark-slate kawara tiled roof!
  fillR(ctx, 60, 190, 4, 46, '#4a2314');
  fillR(ctx, 108, 190, 4, 46, '#4a2314');

  // Swept Eastern eaves roof
  ctx.fillStyle = '#1f1a24';
  ctx.beginPath();
  ctx.moveTo(46, 193);
  ctx.quadraticCurveTo(64, 182, 86, 168);
  ctx.quadraticCurveTo(108, 182, 126, 193);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3b3345';
  ctx.beginPath();
  ctx.moveTo(50, 192);
  ctx.quadraticCurveTo(66, 182, 86, 171);
  ctx.quadraticCurveTo(106, 182, 122, 192);
  ctx.closePath();
  ctx.fill();
  // Fallen crimson maple leaves resting on the tiled eaves
  fillR(ctx, 62, 184, 5, 2.5, '#dc2626');
  fillR(ctx, 94, 180, 6, 2.5, '#f97316');
  fillR(ctx, 108, 187, 4, 2, '#fbbf24');

  // Wooden station plaque signboard & glowing hanging red paper lantern
  drawBevelBox(ctx, 68, 194, 36, 12, '#3b1c12', '#d97706', '#210e08', '#140805');
  fillR(ctx, 73, 198.5, 26, 3, '#fef08a');
  const swing = Math.sin(t * 2.5) * 1.4;
  fillR(ctx, 110, 193, 1, 6, '#1f1a24');
  drawBevelBox(ctx, 107.5 + swing, 199, 5.5, 7, '#dc2626', '#fca5a5', '#991b1b', '#2b0d0e');
  fillR(ctx, 109 + swing, 201, 2.5, 3, '#fef08a');
  drawLayeredHalo(ctx, 110 + swing, 202.5, skyMode === 'night' ? 20 : 12, '251, 146, 60', skyMode === 'night' ? 0.38 : 0.2, 3);

  if (hovered) {
    drawLayeredHalo(ctx, 66, 214, 48, '251, 146, 60', 0.22, 3);
  }
}

function drawTaiyakiMatchaStall(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
) {
  const sx = 132;
  const sy = 184;

  // Traditional dark-cedar Yatai food stall frame & warm lit interior
  drawBevelBox(ctx, sx, sy + 14, 86, 56, '#5c301c', '#8f5132', '#381b0e', '#1c0c06');
  // Warm paper-shoji glowing interior backdrop
  drawBevelBox(
    ctx,
    sx + 8,
    sy + 26,
    70,
    26,
    skyMode === 'night' ? '#fef08a' : '#fde68a',
    '#fffbeb',
    '#f59e0b',
    '#3b1b0a'
  );
  // Subtle wood lattice inside shoji back wall
  for (let gx = sx + 22; gx < sx + 74; gx += 14) {
    fillR(ctx, gx, sy + 27, 1, 24, 'rgba(146, 64, 14, 0.32)');
  }
  drawLayeredHalo(
    ctx,
    sx + 43,
    sy + 40,
    skyMode === 'night' ? 40 : 24,
    '251, 191, 36',
    skyMode === 'night' ? 0.34 : 0.18,
    4
  );

  // === EXCLUSIVE NPC #2: 柴犬鲷鱼烧师傅「团子丸」 (🐕) BEHIND THE TAIYAKI GRIDDLE! ===
  drawNPC_ShibaChef(ctx, sx + 43, sy + 49, t);

  // Wooden counter sill + sizzling cast-iron taiyaki griddle + matcha bowl!
  drawBevelBox(ctx, sx + 4, sy + 48, 78, 6, '#92400e', '#d97706', '#5c2406', '#210e06');
  // Cast-iron Taiyaki griddle (left side of counter)
  drawBevelBox(ctx, sx + 10, sy + 43, 24, 6, '#334155', '#64748b', '#0f172a', '#090d16');
  // 3 tiny golden fish-shaped taiyaki cakes sizzling on griddle!
  for (let tk = 0; tk < 3; tk++) {
    const tx = sx + 13 + tk * 7;
    fillR(ctx, tx, sy + 44, 5, 3, '#d97706');
    fillR(ctx, tx + 1, sy + 44, 3, 2, '#fbbf24');
  }
  // Steaming ceramic matcha bowl & bamboo whisk (right side of counter)
  fillR(ctx, sx + 62, sy + 43, 7, 5, '#1e293b');
  fillR(ctx, sx + 63, sy + 43, 5, 2, '#4ade80'); // vibrant green matcha foam!
  fillR(ctx, sx + 71, sy + 42, 2.5, 6, '#fcd34d'); // bamboo chasen whisk

  // Rising fragrant steam curls from sizzling taiyaki griddle & hot matcha!
  for (let st = 0; st < 4; st++) {
    const sp = (t * 0.95 + st * 0.25) % 1;
    const stx = sx + 16 + (st % 2) * 10 + Math.sin(t * 3.8 + st * 2) * 2;
    const sty = sy + 41 - sp * 16;
    fillR(ctx, stx, sty, 2, 2, `rgba(255, 251, 235, ${(0.76 * (1 - sp)).toFixed(2)})`);
  }
  for (let st = 0; st < 2; st++) {
    const sp = (t * 0.8 + st * 0.5) % 1;
    const stx = sx + 65 + Math.cos(t * 3.2 + st * 2) * 1.5;
    const sty = sy + 41 - sp * 13;
    fillR(ctx, stx, sty, 1.5, 1.5, `rgba(255, 255, 255, ${(0.72 * (1 - sp)).toFixed(2)})`);
  }

  // Swaying Crimson Noren Curtains (5 split cloth panels fluttering gently!)
  for (let n = 0; n < 5; n++) {
    const nx = sx + 6 + n * 15;
    const sway = Math.sin(t * 3.1 + n * 0.75) * 1.3;
    fillR(ctx, nx + sway * 0.4, sy + 18, 13, 12, '#991b1b');
    fillR(ctx, nx + 1 + sway * 0.4, sy + 18, 11, 10.5, '#dc2626');
    // Cream traditional crest emblem on each noren panel
    fillR(ctx, nx + 4 + sway * 0.5, sy + 21, 5, 4.5, '#fef3c7');
    fillR(ctx, nx + 5.5 + sway * 0.5, sy + 22.5, 2, 1.5, '#dc2626');
  }

  // Sweeping kawara tiled stall roof with golden ridge cap
  ctx.fillStyle = '#1f1621';
  ctx.beginPath();
  ctx.moveTo(sx - 10, sy + 18);
  ctx.quadraticCurveTo(sx + 16, sy + 4, sx + 43, sy - 6);
  ctx.quadraticCurveTo(sx + 70, sy + 4, sx + 96, sy + 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3b2838';
  ctx.beginPath();
  ctx.moveTo(sx - 6, sy + 17);
  ctx.quadraticCurveTo(sx + 16, sy + 6, sx + 43, sy - 3);
  ctx.quadraticCurveTo(sx + 70, sy + 6, sx + 92, sy + 17);
  ctx.closePath();
  ctx.fill();
  // Golden ridge bar + scattered red maple leaves on eaves
  fillR(ctx, sx + 22, sy - 4, 42, 2.5, '#d97706');
  fillR(ctx, sx + 12, sy + 10, 5, 2.5, '#ef4444');
  fillR(ctx, sx + 68, sy + 9, 5, 2.5, '#f59e0b');

  // Swaying glowing crimson paper lanterns hanging from both stall corners!
  for (let side = 0; side < 2; side++) {
    const ax = side === 0 ? sx - 1 : sx + 87;
    const sw = Math.sin(t * 2.7 + side * 1.6) * 1.8;
    const lx = ax + sw;
    const ly = sy + 23;
    fillR(ctx, ax, sy + 17, 1, 6, '#1f1621');
    drawBevelBox(ctx, lx - 3, ly, 6, 8, '#ef4444', '#fca5a5', '#991b1b', '#2b0b0c');
    fillR(ctx, lx - 1.5, ly + 2, 3, 4, '#fef08a');
    drawLayeredHalo(
      ctx,
      lx,
      ly + 4,
      skyMode === 'night' ? 20 : 12,
      '251, 146, 60',
      skyMode === 'night' ? 0.4 : 0.22,
      3
    );
  }

  // Side wooden tea table with matcha teapot (x: 224, y: 256)
  drawBevelBox(ctx, 222, 250, 14, 14, '#78350f', '#b45309', '#451a03', '#210e06');
  drawBevelBox(ctx, 219, 247, 20, 4, '#92400e', '#d97706', '#5c2406', '#210e06');
  fillR(ctx, 224, 243, 5, 4, '#15803d'); // matcha teapot
  fillR(ctx, 232, 244, 3, 3, '#fef3c7'); // cup

  if (hovered) {
    drawLayeredHalo(ctx, sx + 43, sy + 32, 48, '244, 63, 94', 0.22, 3);
  }
}

function drawWagasaUmbrella(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  baseCol: string,
  accentCol: string,
  rotAngle: number
) {
  // Subtle rotating oil-paper wagasa umbrella top viewed slightly tilted!
  ctx.fillStyle = '#24110b';
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 1.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = baseCol;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Rotating bamboo spoke ribs & floral accent wedges
  const spokes = 8;
  for (let i = 0; i < spokes; i++) {
    const a = rotAngle + (i / spokes) * Math.PI * 2;
    const nx = cx + Math.cos(a) * radius;
    const ny = cy + Math.sin(a) * radius;
    if (i % 2 === 0) {
      ctx.fillStyle = accentCol;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius - 0.6, a, a + (Math.PI * 2) / spokes * 0.45);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 247, 237, 0.55)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(nx, ny);
    ctx.stroke();
  }
  // Center oiled-wood hub cap
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.arc(cx, cy, 1.1, 0, Math.PI * 2);
  ctx.fill();
}

function drawUmbrellaArtisanStall(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
) {
  const ux = 368;
  const uy = 200;

  // Bamboo display rack backdrop
  fillR(ctx, ux + 4, uy + 8, 3, 50, '#713f12');
  fillR(ctx, ux + 56, uy + 8, 3, 50, '#713f12');
  fillR(ctx, ux + 2, uy + 10, 60, 3, '#a16207');
  fillR(ctx, ux + 4, uy + 34, 56, 2.5, '#854d0e');

  // 3 colorful rotating wagasa oil-paper umbrellas displayed on the bamboo rack!
  drawWagasaUmbrella(ctx, ux + 16, uy + 22, 11, '#dc2626', '#fca5a5', t * 0.55);
  drawWagasaUmbrella(ctx, ux + 36, uy + 17, 10, '#f59e0b', '#fef08a', -t * 0.45 + 1.2);
  drawWagasaUmbrella(ctx, ux + 50, uy + 28, 10.5, '#2563eb', '#93c5fd', t * 0.62 + 2.4);

  // Small artisan worktable with crimson paint bowl & bamboo brush
  drawBevelBox(ctx, ux + 8, uy + 44, 34, 14, '#78350f', '#b45309', '#451a03', '#210e06');
  fillR(ctx, ux + 12, uy + 42, 6, 3, '#dc2626'); // vermilion lacquer dish
  fillR(ctx, ux + 21, uy + 42, 5, 3, '#fbbf24'); // gold leaf dish
  fillR(ctx, ux + 30, uy + 40, 8, 5, '#fef3c7'); // folded washi paper

  // Warm paper lantern hanging on the umbrella rack
  const sw = Math.sin(t * 2.4) * 1.2;
  fillR(ctx, ux + 57, uy + 12, 1, 5, '#24110b');
  drawBevelBox(ctx, ux + 54.5 + sw, uy + 17, 5.5, 7, '#f43f5e', '#fecdd3', '#9f1239', '#2b0b0c');
  fillR(ctx, ux + 56 + sw, uy + 19, 2.5, 3, '#fef08a');
  drawLayeredHalo(
    ctx,
    ux + 57 + sw,
    uy + 20.5,
    skyMode === 'night' ? 18 : 11,
    '251, 113, 133',
    skyMode === 'night' ? 0.34 : 0.18,
    3
  );

  if (hovered) {
    drawLayeredHalo(ctx, ux + 32, uy + 30, 38, '251, 113, 133', 0.24, 3);
  }
}

function drawEmaPrayerRack(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean,
  emaWishElapsedSec: number | null
) {
  const cx = 476;
  const baseY = 258;
  const isWishing = emaWishElapsedSec !== null && emaWishElapsedSec >= 0 && emaWishElapsedSec < 2.0;

  // Stone base plinth
  drawBevelBox(ctx, cx - 26, baseY - 6, 52, 6, '#78716c', '#a8a29e', '#44403c', '#1c1917');

  // Vermilion-stained cedar posts & horizontal hanging rails
  fillR(ctx, cx - 22, baseY - 64, 4, 58, '#7c2d12');
  fillR(ctx, cx + 18, baseY - 64, 4, 58, '#7c2d12');
  fillR(ctx, cx - 21, baseY - 64, 1.5, 58, '#c2410c');
  fillR(ctx, cx + 19, baseY - 64, 1.5, 58, '#c2410c');
  for (const ry of [baseY - 50, baseY - 36, baseY - 22]) {
    fillR(ctx, cx - 20, ry, 40, 2, '#5c2406');
  }

  // Sloped cedar shingle shrine awning roof
  ctx.fillStyle = '#24110b';
  ctx.beginPath();
  ctx.moveTo(cx - 29, baseY - 58);
  ctx.lineTo(cx, baseY - 76);
  ctx.lineTo(cx + 29, baseY - 58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath();
  ctx.moveTo(cx - 26, baseY - 59);
  ctx.lineTo(cx, baseY - 73);
  ctx.lineTo(cx + 26, baseY - 59);
  ctx.closePath();
  ctx.fill();
  fillR(ctx, cx - 10, baseY - 75, 20, 2.5, '#f59e0b'); // golden shrine crest ridge

  // Rows of fluttering cream wooden Ema prayer plaques & crimson ribbons!
  const wishBoost = isWishing ? 2.4 * (1 - (emaWishElapsedSec ?? 0) / 2.0) : 0;
  for (let row = 0; row < 3; row++) {
    const ry = baseY - 48 + row * 14;
    for (let col = 0; col < 5; col++) {
      const ex = cx - 16 + col * 8;
      const flutter = Math.sin(t * (3.2 + wishBoost * 2.5) + row * 1.4 + col * 0.9) * (0.9 + wishBoost);
      // Red ribbon string
      fillR(ctx, ex + 1.5, ry - 2, 1, 2.5, '#ef4444');
      // Pentagon cream wooden ema plaque
      fillR(ctx, ex - 0.5 + flutter, ry, 5.5, 7.5, '#92400e');
      fillR(ctx, ex + flutter, ry + 0.5, 4.5, 6.5, '#fef3c7');
      fillR(ctx, ex + 1 + flutter, ry + 2, 2.5, 1, '#dc2626'); // tiny painted red stamp
      fillR(ctx, ex + 1 + flutter, ry + 4, 2, 1, '#78350f'); // ink wish stroke
    }
  }

  // Golden wish glow when newly hung or at night
  if (isWishing || skyMode !== 'day') {
    drawLayeredHalo(
      ctx,
      cx,
      baseY - 36,
      isWishing ? 36 : 22,
      '253, 224, 71',
      isWishing ? 0.44 : 0.2,
      3
    );
  }
  if (hovered) {
    drawLayeredHalo(ctx, cx, baseY - 38, 36, '253, 224, 71', 0.24, 3);
  }
}

function drawLanternParadeToriiGate(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
) {
  const gx = 572;
  const baseY = 258;

  // Autumn mossy hill terrace & ascending stone shrine steps behind the Grand Torii!
  ctx.fillStyle = skyMode === 'night' ? '#2c1724' : '#63382c';
  ctx.beginPath();
  ctx.moveTo(516, baseY);
  ctx.lineTo(528, 198);
  ctx.lineTo(634, 192);
  ctx.lineTo(640, baseY);
  ctx.closePath();
  ctx.fill();

  // Distant smaller red secondary Torii arch further up the mystic path (layered depth!)
  fillR(ctx, gx - 16, 174, 4, 32, '#991b1b');
  fillR(ctx, gx + 12, 174, 4, 32, '#991b1b');
  fillR(ctx, gx - 22, 170, 44, 4, '#b91c1c');
  fillR(ctx, gx - 19, 178, 38, 3, '#991b1b');

  // Ascending stone shrine staircase
  for (let st = 0; st < 7; st++) {
    const sw = 44 - st * 3;
    const sy = baseY - 4 - st * 6.5;
    drawBevelBox(ctx, gx - sw / 2, sy, sw, 6, '#78716c', '#d6d3d1', '#44403c', '#1c1917');
  }

  // Enigmatic warm amber lantern mist glowing softly through the archway!
  drawLayeredHalo(
    ctx,
    gx,
    212,
    skyMode === 'night' ? 38 : 26,
    '251, 146, 60',
    (skyMode === 'night' ? 0.34 : 0.2) + 0.06 * Math.sin(t * 2.8),
    4
  );

  // === GRAND VERMILION TORII GATE (x: 526..618, y: 112..256) ===
  // Black granite Nemaki pillar bases
  drawBevelBox(ctx, gx - 35, baseY - 18, 12, 18, '#292524', '#57534e', '#0c0a09', '#090707');
  drawBevelBox(ctx, gx + 23, baseY - 18, 12, 18, '#292524', '#57534e', '#0c0a09', '#090707');

  // Tall twin vermilion lacquer pillars
  drawBevelBox(ctx, gx - 33, 134, 9, 108, '#dc2626', '#f87171', '#991b1b', '#2b090b');
  drawBevelBox(ctx, gx + 24, 134, 9, 108, '#dc2626', '#f87171', '#991b1b', '#2b090b');

  // Lower horizontal Nuki tie-beam
  drawBevelBox(ctx, gx - 42, 148, 84, 7, '#dc2626', '#fca5a5', '#991b1b', '#2b090b');
  // Center ornate black-and-gold shrine tablet (Gakuzuka)
  drawBevelBox(ctx, gx - 7, 136, 14, 18, '#1c1917', '#57534e', '#090707', '#000000');
  fillR(ctx, gx - 4, 139, 8, 12, '#292524');
  fillR(ctx, gx - 1.5, 141, 3, 8, '#fde047'); // golden calligraphy gleam

  // Swept curved upper Kasagi lintel with dark tiled cap!
  ctx.fillStyle = '#1f1621';
  ctx.beginPath();
  ctx.moveTo(gx - 50, 124);
  ctx.quadraticCurveTo(gx, 134, gx + 50, 124);
  ctx.lineTo(gx + 48, 133);
  ctx.quadraticCurveTo(gx, 140, gx - 48, 133);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(gx - 47, 129);
  ctx.quadraticCurveTo(gx, 137, gx + 47, 129);
  ctx.lineTo(gx + 44, 137);
  ctx.quadraticCurveTo(gx, 143, gx - 44, 137);
  ctx.closePath();
  ctx.fill();

  // Golden braided Shimenawa sacred rope + 4 fluttering white zigzag Shide paper streamers!
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(gx - 26, 156);
  ctx.quadraticCurveTo(gx, 166, gx + 26, 156);
  ctx.stroke();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(gx - 25, 155.5);
  ctx.quadraticCurveTo(gx, 165, gx + 25, 155.5);
  ctx.stroke();
  for (let s = 0; s < 4; s++) {
    const sx = gx - 15 + s * 10;
    const sy = 160 + (s === 1 || s === 2 ? 3 : 0);
    const sw = Math.sin(t * 3.8 + s * 1.1) * 1.4;
    fillR(ctx, sx + sw * 0.4, sy, 2.5, 3, '#fffbeb');
    fillR(ctx, sx + 1 + sw * 0.8, sy + 3, 2.5, 3, '#f8fafc');
    fillR(ctx, sx + sw, sy + 6, 2.5, 3, '#e2e8f0');
  }

  // Twin glowing carved Stone Lanterns (Tōrō) flanking the Torii steps!
  for (const side of [-1, 1]) {
    const lx = gx + side * 44;
    const ly = baseY - 2;
    drawBevelBox(ctx, lx - 5, ly - 5, 10, 5, '#78716c', '#a8a29e', '#44403c', '#1c1917');
    fillR(ctx, lx - 2.5, ly - 17, 5, 12, '#78716c');
    drawBevelBox(ctx, lx - 4.5, ly - 24, 9, 7, '#fef08a', '#ffffff', '#f59e0b', '#292524');
    // Curved lantern cap
    fillR(ctx, lx - 6.5, ly - 27, 13, 3.5, '#57534e');
    fillR(ctx, lx - 2, ly - 29.5, 4, 2.5, '#a8a29e');
    drawLayeredHalo(
      ctx,
      lx,
      ly - 20,
      skyMode === 'night' ? 22 : 13,
      '251, 191, 36',
      skyMode === 'night' ? 0.42 : 0.24,
      3
    );
  }

  // Swaying twin crimson paper lanterns hung beneath the Torii beam
  for (const side of [-1, 1]) {
    const ax = gx + side * 36;
    const sw = Math.sin(t * 2.5 + side) * 1.5;
    fillR(ctx, ax, 155, 1, 7, '#1f1621');
    drawBevelBox(ctx, ax - 3.5 + sw, 162, 7, 9, '#ef4444', '#fca5a5', '#991b1b', '#2b090b');
    fillR(ctx, ax - 1.5 + sw, 164.5, 3, 4, '#fef08a');
    drawLayeredHalo(
      ctx,
      ax + sw,
      166.5,
      skyMode === 'night' ? 20 : 12,
      '239, 68, 68',
      skyMode === 'night' ? 0.38 : 0.2,
      3
    );
  }

  // Mysterious warm amber fireflies shimmering around the Grand Torii!
  for (let f = 0; f < 9; f++) {
    const ang = t * (0.75 + (f % 3) * 0.25) + f * 1.1;
    const fx = gx + Math.cos(ang) * (20 + (f % 4) * 9);
    const fy = 186 + Math.sin(ang * 1.3 + f) * 28;
    const pulse = 0.25 + 0.75 * Math.abs(Math.sin(t * 3.8 + f * 2.1));
    drawLayeredHalo(ctx, fx, fy, 4.5, '253, 224, 71', 0.45 * pulse, 2);
    fillR(ctx, fx - 0.7, fy - 0.7, 1.5, 1.5, `rgba(254, 249, 195, ${pulse.toFixed(2)})`);
  }

  if (hovered) {
    drawLayeredHalo(ctx, gx, 186, 56, '239, 68, 68', 0.24, 3);
  }
}

/** Swaying festoon strings of glowing crimson paper lanterns spanning the town! */
function drawLanternGarlands(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode) {
  const spans: readonly { x1: number; y1: number; x2: number; y2: number; count: number; sag: number }[] = [
    { x1: 112, y1: 192, x2: 138, y2: 196, count: 2, sag: 6 },
    { x1: 222, y1: 196, x2: 274, y2: 252, count: 4, sag: 10 },
    { x1: 360, y1: 252, x2: 450, y2: 196, count: 4, sag: 10 },
    { x1: 500, y1: 192, x2: 536, y2: 158, count: 3, sag: 8 },
  ];

  const glowR = skyMode === 'night' ? 14 : skyMode === 'sunset' ? 10 : 6;
  const glowA = skyMode === 'night' ? 0.32 : skyMode === 'sunset' ? 0.22 : 0.1;

  for (let s = 0; s < spans.length; s++) {
    const sp = spans[s];
    const midX = (sp.x1 + sp.x2) / 2;
    const midY = (sp.y1 + sp.y2) / 2 + sp.sag;

    ctx.strokeStyle = '#291512';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sp.x1, sp.y1);
    ctx.quadraticCurveTo(midX, midY, sp.x2, sp.y2);
    ctx.stroke();

    for (let i = 1; i <= sp.count; i++) {
      const u = i / (sp.count + 1);
      const inv = 1 - u;
      const lx = inv * inv * sp.x1 + 2 * inv * u * midX + u * u * sp.x2;
      const ly = inv * inv * sp.y1 + 2 * inv * u * midY + u * u * sp.y2;
      const sway = Math.sin(t * 2.6 + s * 1.5 + i * 0.9) * 1.1;

      drawLayeredHalo(ctx, lx + sway, ly + 4.5, glowR, '251, 146, 60', glowA, 2);
      fillR(ctx, lx + sway - 2.2, ly + 1, 4.5, 6, '#dc2626');
      fillR(ctx, lx + sway - 1.2, ly + 2.2, 2.5, 3.5, '#fef08a');
      fillR(ctx, lx + sway - 1.5, ly + 0.5, 3, 1, '#1f1621');
      fillR(ctx, lx + sway - 1.5, ly + 6.8, 3, 1, '#1f1621');
    }
  }
}

// ============================================================================
// 7. Strictly Exclusive Maple Town NPCs (NEVER in Dongdong, Seaside, or Aurora!)
//    1) 赤狐巫女「绯樱」 (🦊 Red-and-white shrine maiden fox with golden bell wand)
//    2) 柴犬鲷鱼烧师傅「团子丸」 (🐕 Shiba in white headband & crimson happi coat)
//    3) 浣熊纸伞匠「油纸君」 (🦝 Masked raccoon in indigo apron painting wagasa)
// ============================================================================

/** NPC #2: 柴犬鲷鱼烧师傅「团子丸」 (🐕) — flipping hot taiyaki inside the stall */
function drawNPC_ShibaChef(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number) {
  const bob = Math.sin(t * 3.1) * 0.6;
  const flip = Math.sin(t * 5.2) * 2.0;
  const rx = Math.round(cx);
  const ry = Math.round(cy + bob);

  // Crimson festival happi coat with white collar lapels
  drawBevelBox(ctx, rx - 7, ry - 9, 14, 9, '#b91c1c', '#ef4444', '#7f1d1d', '#2b090b');
  fillR(ctx, rx - 2.5, ry - 9, 2, 7, '#fffbeb');
  fillR(ctx, rx + 0.5, ry - 9, 2, 7, '#fffbeb');
  fillR(ctx, rx - 6, ry - 4, 12, 2, '#1e293b'); // dark obi sash

  // Warm golden-tan Shiba Inu head with cream cheeks & perky pointed ears!
  drawBevelBox(ctx, rx - 6.5, ry - 20.5, 13, 11.5, '#d97706', '#f59e0b', '#b45309', '#3b1b0a');
  // Cream shiba cheek & muzzle markings
  fillR(ctx, rx - 5.5, ry - 14.5, 11, 5, '#fef3c7');
  fillR(ctx, rx - 3, ry - 16, 6, 2, '#fef3c7');
  // Pointed shiba ears
  fillR(ctx, rx - 6.5, ry - 24.5, 4, 4.5, '#b45309');
  fillR(ctx, rx - 5.5, ry - 23.5, 2.5, 3.5, '#f59e0b');
  fillR(ctx, rx - 5, ry - 22.5, 1.5, 2, '#fef3c7');
  fillR(ctx, rx + 2.5, ry - 24.5, 4, 4.5, '#b45309');
  fillR(ctx, rx + 3, ry - 23.5, 2.5, 3.5, '#f59e0b');
  fillR(ctx, rx + 3.5, ry - 22.5, 1.5, 2, '#fef3c7');

  // White twisted chef hachimaki headband across forehead!
  fillR(ctx, rx - 7, ry - 20, 14, 2.5, '#ffffff');
  fillR(ctx, rx - 4, ry - 20, 2, 2.5, '#e2e8f0');
  fillR(ctx, rx + 2, ry - 20, 2, 2.5, '#e2e8f0');
  fillR(ctx, rx + 6.5, ry - 19.5, 2.5, 3, '#ffffff'); // knotted tail

  // Happy smiling shiba eyes, eyebrows & cute dark button nose
  fillR(ctx, rx - 4, ry - 17, 1.8, 1.2, '#fef3c7'); // shiba maro eyebrows!
  fillR(ctx, rx + 2.2, ry - 17, 1.8, 1.2, '#fef3c7');
  fillR(ctx, rx - 4, ry - 15.2, 2, 1.4, '#1c1917');
  fillR(ctx, rx + 2, ry - 15.2, 2, 1.4, '#1c1917');
  fillR(ctx, rx - 1, ry - 13.5, 2, 1.5, '#1c1917');
  fillR(ctx, rx - 5, ry - 13, 1.8, 1, '#fda4af');
  fillR(ctx, rx + 3.2, ry - 13, 1.8, 1, '#fda4af');

  // Paw flipping a hot golden taiyaki with a tiny turner spatula!
  fillR(ctx, rx - 9.5, ry - 8 + flip * 0.4, 3.5, 2.5, '#fef3c7');
  fillR(ctx, rx - 13, ry - 9.5 + flip * 0.6, 4.5, 1.5, '#94a3b8');
}

/** NPC #1: 赤狐巫女「绯樱」 (🦊) — standing beside the Grand Vermilion Torii with golden bell wand */
export function drawNPC_FoxMiko(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  skyMode: SkyMode
) {
  const bob = Math.sin(t * 2.3) * 0.55;
  const wandSway = Math.sin(t * 3.4) * 1.3;
  const rx = Math.round(x);
  const ry = Math.round(y + bob);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(26, 10, 12, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 10, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fluffy crimson-and-cream fox tail swaying gracefully behind hakama!
  const tailWag = Math.sin(t * 2.8) * 1.6;
  fillR(ctx, rx - 12 + tailWag * 0.4, ry - 14, 7, 8, '#c2410c');
  fillR(ctx, rx - 11 + tailWag * 0.4, ry - 15, 6, 6, '#ea580c');
  fillR(ctx, rx - 13 + tailWag * 0.6, ry - 16, 4, 4, '#fffbeb'); // cream tail tip

  // White tabi socks & red-strap shrine zori sandals
  fillR(ctx, rx - 4.5, ry - 3, 3.5, 3, '#fffbeb');
  fillR(ctx, rx + 1, ry - 3, 3.5, 3, '#fffbeb');
  fillR(ctx, rx - 4.5, ry - 1, 3.5, 1.2, '#dc2626');
  fillR(ctx, rx + 1, ry - 1, 3.5, 1.2, '#dc2626');

  // Scarlet-red Miko Hakama pleated skirt
  drawBevelBox(ctx, rx - 7.5, ry - 14, 15, 11.5, '#dc2626', '#f87171', '#991b1b', '#2b090b');
  fillR(ctx, rx - 2.5, ry - 13, 1, 9.5, '#991b1b');
  fillR(ctx, rx + 1.5, ry - 13, 1, 9.5, '#991b1b');

  // Crisp snow-white Miko kimono upper sleeves & red collar trim
  drawBevelBox(ctx, rx - 8, ry - 22, 16, 9, '#fffbeb', '#ffffff', '#e2e8f0', '#2b090b');
  fillR(ctx, rx - 3, ry - 21.5, 6, 2, '#dc2626');
  fillR(ctx, rx - 1, ry - 19.5, 2, 5, '#dc2626'); // red chest ribbon tie

  // Graceful Red Fox head with cream cheeks, tall dark-tipped ears & red shrine ribbon!
  drawBevelBox(ctx, rx - 6.5, ry - 32.5, 13, 10.5, '#ea580c', '#fb923c', '#c2410c', '#3b1508');
  fillR(ctx, rx - 5.5, ry - 26, 11, 4, '#fff7ed'); // cream fox cheeks
  // Pointed tall fox ears
  fillR(ctx, rx - 6.5, ry - 38, 4, 6, '#451a03');
  fillR(ctx, rx - 5.5, ry - 36.5, 2.5, 4.5, '#ea580c');
  fillR(ctx, rx - 5, ry - 35.5, 1.5, 3, '#fecdd3');
  fillR(ctx, rx + 2.5, ry - 38, 4, 6, '#451a03');
  fillR(ctx, rx + 3, ry - 36.5, 2.5, 4.5, '#ea580c');
  fillR(ctx, rx + 3.5, ry - 35.5, 1.5, 3, '#fecdd3');
  // Crimson hair ribbon behind ears
  fillR(ctx, rx - 3, ry - 33.5, 6, 2, '#ef4444');
  fillR(ctx, rx - 1, ry - 34, 2, 2.5, '#fde047');

  // Serene warm fox eyes & delicate nose
  fillR(ctx, rx - 4, ry - 28.5, 1.8, 1.8, '#1c1917');
  fillR(ctx, rx + 2.2, ry - 28.5, 1.8, 1.8, '#1c1917');
  fillR(ctx, rx - 5, ry - 26.5, 1.8, 1, '#fda4af');
  fillR(ctx, rx + 3.2, ry - 26.5, 1.8, 1, '#fda4af');
  fillR(ctx, rx - 0.8, ry - 26.2, 1.8, 1.2, '#291508');

  // Holding her shimmering Golden Kagura Bell Wand (神乐金铃)!
  const wx = rx + 9.5 + wandSway * 0.5;
  const wy = ry - 20;
  fillR(ctx, rx + 7, ry - 18, 3.5, 2.5, '#fffbeb');
  fillR(ctx, wx - 0.5, wy - 7, 1.5, 13, '#92400e'); // wooden handle
  // Golden bell tier cluster
  fillR(ctx, wx - 2.5, wy - 10, 5.5, 4.5, '#f59e0b');
  fillR(ctx, wx - 1.5, wy - 12, 3.5, 2.5, '#fde047');
  fillR(ctx, wx - 1, wy - 9, 2, 2, '#ffffff');
  // Red & white fluttering silk ribbons beneath the golden bells
  fillR(ctx, wx - 2, wy - 5.5, 1.5, 5, '#ef4444');
  fillR(ctx, wx + 1, wy - 5.5, 1.5, 5, '#fffbeb');
  drawLayeredHalo(
    ctx,
    wx,
    wy - 9,
    skyMode === 'night' ? 14 : 9,
    '253, 224, 71',
    skyMode === 'night' ? 0.36 : 0.2,
    3
  );
}

/** NPC #3: 浣熊纸伞匠「油纸君」 (🦝) — masked raccoon in indigo apron painting crimson wagasa */
export function drawNPC_RaccoonArtisan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number
) {
  const bob = Math.sin(t * 2.6 + 0.8) * 0.5;
  const paintStroke = Math.sin(t * 5.0) * 1.8;
  const rx = Math.round(x);
  const ry = Math.round(y + bob);

  // Ground shadow
  ctx.fillStyle = 'rgba(26, 10, 12, 0.26)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 9.5, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ringed fluffy raccoon tail peeking out behind apron!
  fillR(ctx, rx + 6, ry - 10, 7, 5, '#64748b');
  fillR(ctx, rx + 8, ry - 10, 2, 5, '#1e293b');
  fillR(ctx, rx + 11, ry - 10, 2, 5, '#1e293b');

  // Wooden geta artisan sandals
  fillR(ctx, rx - 4.5, ry - 3, 3.5, 3, '#78350f');
  fillR(ctx, rx + 1, ry - 3, 3.5, 3, '#78350f');

  // Cream linen work tunic + Indigo artisan apron (蓝染匠人围裙)!
  drawBevelBox(ctx, rx - 7, ry - 17, 14, 14, '#1e3a8a', '#3b82f6', '#172554', '#0f172a');
  fillR(ctx, rx - 6, ry - 17, 12, 3, '#fef3c7'); // collar
  fillR(ctx, rx - 4.5, ry - 12, 9, 1.5, '#93c5fd'); // apron waist tie
  fillR(ctx, rx - 3, ry - 9, 6, 4, '#1d4ed8'); // front artisan tool pocket

  // Clever masked raccoon head with rounded ears & dark bandit eye mask!
  drawBevelBox(ctx, rx - 6.5, ry - 27.5, 13, 10.5, '#94a3b8', '#cbd5e1', '#64748b', '#1e293b');
  // Rounded raccoon ears
  fillR(ctx, rx - 7, ry - 30, 3.5, 3.5, '#475569');
  fillR(ctx, rx - 6, ry - 29, 2, 2, '#e2e8f0');
  fillR(ctx, rx + 3.5, ry - 30, 3.5, 3.5, '#475569');
  fillR(ctx, rx + 4, ry - 29, 2, 2, '#e2e8f0');
  // Iconic dark raccoon eye mask & white snout
  fillR(ctx, rx - 5.5, ry - 24, 11, 3.5, '#1e293b');
  fillR(ctx, rx - 3.5, ry - 23.2, 1.6, 1.6, '#ffffff');
  fillR(ctx, rx + 2, ry - 23.2, 1.6, 1.6, '#ffffff');
  fillR(ctx, rx - 2.5, ry - 20.5, 5, 3, '#f8fafc');
  fillR(ctx, rx - 1, ry - 20.5, 2, 1.5, '#0f172a');

  // Painting brush paw dabbing crimson lacquer onto a resting wagasa umbrella!
  fillR(ctx, rx - 10, ry - 13 + paintStroke * 0.4, 4, 2.5, '#64748b');
  fillR(ctx, rx - 14, ry - 14 + paintStroke * 0.7, 5, 1.5, '#78350f');
  fillR(ctx, rx - 15, ry - 14.5 + paintStroke * 0.7, 2, 2, '#ef4444'); // crimson brush tip!
}

// ============================================================================
// 8. Y-Sortable Interactive Props (Taiyaki Stool, Maple Tea Bench)
// ============================================================================

/** Cozy cedar stool with crimson cushion at Taiyaki Stall (x=210, y=272) */
export function drawMapleTaiyakiStool(ctx: CanvasRenderingContext2D, highlighted: boolean) {
  const x = 210;
  const y = 272;
  ctx.fillStyle = 'rgba(26, 10, 12, 0.28)';
  ctx.fillRect(x - 7, y + 3, 14, 3);
  fillR(ctx, x - 5, y, 2, 5, '#3b1b0a');
  fillR(ctx, x + 3, y, 2, 5, '#3b1b0a');
  fillR(ctx, x - 4, y + 2, 8, 1, '#78350f');
  fillR(ctx, x - 7, y - 3, 14, 4, highlighted ? '#fef08a' : '#24110b');
  fillR(ctx, x - 6, y - 2, 12, 2, '#92400e');
  fillR(ctx, x - 5, y - 3, 10, 2, '#dc2626');
  fillR(ctx, x - 4, y - 3, 6, 1, '#fca5a5');
}

/** Traditional red-cloth Chaya viewing bench overlooking the Koi Stream & Bridge (x=244, y=316) */
export function drawMapleViewingBench(ctx: CanvasRenderingContext2D, highlighted: boolean) {
  const cx = 244;
  const y = 316;
  ctx.fillStyle = 'rgba(26, 10, 12, 0.28)';
  ctx.fillRect(cx - 21, y + 3, 42, 4);

  // Dark lacquered cedar legs
  fillR(ctx, cx - 18, y - 7, 3, 12, '#291508');
  fillR(ctx, cx + 15, y - 7, 3, 12, '#291508');

  // Wooden bench frame
  drawBevelBox(
    ctx,
    cx - 21,
    y - 9,
    42,
    8,
    '#78350f',
    highlighted ? '#fef08a' : '#b45309',
    '#451a03',
    '#210e06'
  );
  // Iconic traditional crimson Chaya felt cloth draped across the bench!
  fillR(ctx, cx - 19, y - 8, 38, 6.5, '#b91c1c');
  fillR(ctx, cx - 18, y - 8, 36, 2, '#ef4444');
  fillR(ctx, cx - 19, y - 2, 38, 2, '#991b1b');
  // Tiny fallen golden maple leaf on the right end of the crimson cloth
  fillR(ctx, cx + 11, y - 6.5, 3, 2, '#fbbf24');
}

// ============================================================================
// 9. Drifting Layered Crimson & Gold Maple Leaves + Tree-Shake Shower
// ============================================================================

function drawFarMapleLeavesLayer(ctx: CanvasRenderingContext2D, t: number) {
  const colors = ['#dc2626', '#ea580c', '#f59e0b', '#ef4444'];
  for (let i = 0; i < 24; i++) {
    const seedX = hash2d(i, 503) * MAPLE_W;
    const speedY = 9 + hash2d(i, 509) * 9;
    const x = (seedX - t * 11 + Math.sin(t * 1.4 + i * 1.5) * 14 + MAPLE_W * 4) % MAPLE_W;
    const y = (hash2d(i, 521) * 250 + t * speedY) % 250;
    const col = colors[i % colors.length];
    fillR(ctx, x, y, 2, 1.5, col);
  }
}

export function renderMapleForegroundParticles(
  ctx: CanvasRenderingContext2D,
  timeMs: number,
  skyMode: SkyMode,
  burstLeaves?: readonly MapleBurstLeaf[]
) {
  const t = timeMs / 1000;

  // Foreground swirling crimson, scarlet & gold maple leaves!
  const fgPairs: readonly [string, string][] = [
    ['#dc2626', '#fca5a5'],
    ['#ea580c', '#fdba74'],
    ['#f59e0b', '#fef08a'],
    ['#b91c1c', '#f87171'],
  ];
  for (let i = 0; i < 26; i++) {
    const seedX = hash2d(i, 607) * MAPLE_W;
    const speedY = 14 + hash2d(i, 613) * 14;
    const x = (seedX - t * 16 + Math.sin(t * 2.1 + i * 1.7) * 18 + MAPLE_W * 6) % MAPLE_W;
    const y = (hash2d(i, 619) * MAPLE_H + t * speedY) % MAPLE_H;
    const tilt = Math.sin(t * 3.8 + i * 2.2);
    const [col, hi] = fgPairs[i % fgPairs.length];
    drawPixelMapleLeaf(ctx, x, y, i % 3 === 0 ? 1.5 : 1.1, col, hi, tilt);
  }

  // Interactive 24-leaf tree-shake maple shower!
  if (burstLeaves && burstLeaves.length > 0) {
    for (const lf of burstLeaves) {
      const p = Math.min(1, lf.life / lf.maxLife);
      const alpha = Math.max(0, 1 - p * p);
      ctx.save();
      ctx.globalAlpha = alpha;
      const tilt = Math.sin(t * 5.2 + lf.phase);
      drawPixelMapleLeaf(ctx, lf.x, lf.y, lf.size, lf.color, lf.hiColor, tilt);
      ctx.restore();
    }
  }

  // Warm golden lantern motes & autumn fireflies drifting over the bridge & courtyard
  const moteCount = skyMode === 'night' ? 22 : skyMode === 'sunset' ? 16 : 8;
  for (let m = 0; m < moteCount; m++) {
    const mx = (hash2d(m, 701) * MAPLE_W + Math.sin(t * 0.8 + m * 2.1) * 14 + MAPLE_W) % MAPLE_W;
    const my = 156 + ((hash2d(m, 709) * 190 - t * 5.2 + 190) % 190);
    const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * 3.6 + m * 2.5));
    const col =
      m % 3 === 0
        ? `rgba(254, 240, 138, ${(tw * 0.85).toFixed(2)})`
        : m % 3 === 1
          ? `rgba(251, 146, 60, ${(tw * 0.78).toFixed(2)})`
          : `rgba(253, 186, 116, ${(tw * 0.74).toFixed(2)})`;
    fillR(ctx, mx, my, 1.5, 1.5, col);
    if (m % 5 === 0 && tw > 0.76) {
      fillR(ctx, mx - 1.5, my, 4, 0.8, col);
      fillR(ctx, mx + 0.3, my - 1.5, 0.8, 4, col);
    }
  }
}

// ============================================================================
// 10. Main Backdrop Scene Renderer (640x360 Logical Canvas)
// ============================================================================

export interface RenderMapleSceneParams {
  timeMs: number;
  skyMode: SkyMode;
  hoveredId: string | null;
  emaWishElapsedSec: number | null;
}

export function renderMapleTownScene(
  ctx: CanvasRenderingContext2D,
  params: RenderMapleSceneParams
): void {
  const { timeMs, skyMode, hoveredId, emaWishElapsedSec } = params;
  const t = timeMs / 1000;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Dynamic Eastern Autumn Sky, Crescent Moon / Sun & Rising Sky Lanterns
  drawAutumnSkyAndLanterns(ctx, t, skyMode);

  // 2. Layered Crimson & Amber Autumn Hills + Distant Pagoda
  drawAutumnHills(ctx, skyMode);

  // 3. Far drifting maple leaves behind trees & roofs
  drawFarMapleLeavesLayer(ctx, t);

  // 4. Cobblestone Ground, Sparkling Koi Reflection Stream & Arched Vermilion Bridge (back)
  drawTerrainStreamAndBridgeBack(ctx, t, skyMode);

  // 5. Lush Swaying Autumn Maple Trees framing the hills, riverbanks & shrines
  const bgMaples: readonly [number, number, number, number, 'crimson' | 'amber' | 'scarlet'][] = [
    [22, 206, 1.05, 0.3, 'crimson'],
    [122, 206, 1.12, 1.4, 'amber'],
    [248, 212, 1.24, 2.5, 'crimson'],
    [274, 204, 0.92, 3.2, 'scarlet'],
    [358, 206, 1.04, 4.1, 'amber'],
    [438, 208, 0.96, 5.0, 'crimson'],
    [514, 206, 1.15, 5.9, 'scarlet'],
    [624, 208, 1.08, 6.8, 'crimson'],
  ];
  for (const [mx, my, sc, sd, vr] of bgMaples) {
    drawAutumnMapleTree(ctx, mx, my, sc, t, sd, skyMode, vr);
  }

  // 6. Eastern Autumn Town Buildings & Sacred Landmarks
  drawMapleStation(ctx, t, skyMode, hoveredId === 'mapleStation');
  drawTaiyakiMatchaStall(ctx, t, skyMode, hoveredId === 'taiyakiStall');
  drawUmbrellaArtisanStall(ctx, t, skyMode, hoveredId === 'umbrellaStall');
  drawEmaPrayerRack(ctx, t, skyMode, hoveredId === 'emaRack', emaWishElapsedSec);
  drawLanternParadeToriiGate(ctx, t, skyMode, hoveredId === 'lanternParadeGate');

  // 7. Overhead Swaying Crimson Paper Lantern Garlands
  drawLanternGarlands(ctx, t, skyMode);

  // 8. Warm Autumn Wooden Street Lantern Posts along the courtyard
  const postSpots: readonly [number, number][] = [
    [124, 268],
    [264, 294],
    [440, 272],
  ];
  for (let i = 0; i < postSpots.length; i++) {
    const [lx, ly] = postSpots[i];
    const shimmer = 0.88 + 0.12 * Math.sin(t * 4.5 + i * 1.8);
    fillR(ctx, lx - 1, ly - 22, 2.5, 22, '#3b1b0a');
    fillR(ctx, lx - 3, ly - 2, 6, 2.5, '#57534e');
    drawBevelBox(
      ctx,
      lx - 3.5,
      ly - 29,
      7,
      7.5,
      shimmer > 0.94 ? '#fef9c3' : '#fde047',
      '#ffffff',
      '#f59e0b',
      '#24110b'
    );
    fillR(ctx, lx - 5, ly - 31, 10, 2.5, '#7f1d1d'); // tiny crimson roof cap
    drawLayeredHalo(
      ctx,
      lx,
      ly - 25,
      (skyMode === 'night' ? 24 : 14) * shimmer,
      '251, 191, 36',
      (skyMode === 'night' ? 0.36 : 0.2) * shimmer,
      4
    );
    if (skyMode !== 'day') {
      ctx.fillStyle = `rgba(254, 240, 138, ${((skyMode === 'night' ? 0.14 : 0.08) * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(lx, ly + 1, 14, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 9. Foreground corner autumn maple framing (depth without blocking paths)
  drawAutumnMapleTree(ctx, 8, 348, 0.84, t, 8.2, skyMode, 'scarlet');
  drawAutumnMapleTree(ctx, 632, 346, 0.88, t, 9.4, skyMode, 'amber');

  ctx.restore();
}
