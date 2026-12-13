/**
 * 🍁 《赤枫古镇》 (Maple Lantern Town — 2.5D Oblique Seamless Scrolling World)
 * 1280×840 Seamless 2.5D Handcrafted Pixel-Art Eastern Autumn Town with 640×360 Smooth-Follow
 * Camera (rendered at 2× native 1280×720 crisp integer pixel art).
 *
 * Strictly ZERO `ctx.shadowBlur`, ZERO `ctx.strokeRect`, pure integer pixel geometry & layered alpha halos.
 */

import type { SkyMode } from '../components/PixelCabinExterior';
import type { ZoneCollisionMap } from './collision';
import { hash2d, hexToRgb, px, rect, shadeHex } from './pixelRenderer';
import {
  applyPixelcoreSceneLighting,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';
import { drawGraniteBoulder } from './newOutdoorScenes';
import {
  drawIsoArchBridgeBack,
  drawIsoArchBridgeFront,
  drawIsoBambooGrove,
  drawIsoCarvedBench,
  drawIsoCastShadow,
  drawIsoDryStoneEmbankment,
  drawIsoFallenLeaves,
  drawIsoFernTuft,
  drawIsoHangingLampPost,
  drawIsoHeroTree,
  drawIsoJadeCreekAnimated,
  drawIsoJadeCreekStatic,
  drawIsoLotusCluster,
  drawIsoMeadowBase,
  drawIsoNoticeBoard,
  drawIsoOchrePath,
  drawIsoRoadsideShrine,
  drawIsoStoneToro,
  drawIsoWaterfallCascade,
  drawIsoWaterfallIslet,
  drawIsoWildflowerClump,
  fillIsoEllipse,
  getIsoPalette,
  type IsoBridgeSpec,
  type IsoPoint,
  type IsoRenderItem,
  type IsoTreeSpecies,
} from './isoPixelAtlas';

// Logical camera viewport (16:9, rendered 2× to 1280×720 native buffer)
export const MAPLE_W = 640;
export const MAPLE_H = 360;

// Seamless 2.5D world dimensions
export const MAPLE_WORLD_W = 1280;
export const MAPLE_WORLD_H = 840;

// Key 2.5D World Anchors
export const MAPLE_SPAWN = { x: 540, y: 395 } as const;
export const MAPLE_FOX_MIKO_POS = { x: 1092, y: 468 } as const;
export const MAPLE_RACCOON_POS = { x: 902, y: 562 } as const;
export const MAPLE_TAIYAKI_STOOL_POS = { x: 342, y: 634 } as const;
export const MAPLE_BENCH_POS = { x: 980, y: 610 } as const;

export const MAPLE_BRIDGE_SPEC: IsoBridgeSpec = {
  cx: 620,
  cy: 440,
  halfLen: 108,
  halfWid: 36,
  dirX: 0.86,
  dirY: 0.51,
};

export const MAPLE_BRIDGE_FRONT_SORT_Y = 472;

// ============================================================================
// 1. Hotspots, Exclusive NPC Lore & Cozy Eastern Autumn Data (Zero Spoilers)
// ============================================================================

export type MapleHotspotId =
  | 'mapleStation'
  | 'taiyakiStall'
  | 'mapleBench'
  | 'umbrellaStall'
  | 'emaRack'
  | 'lanternParadeGate'
  | 'roadsideShrine'
  | 'noticeBoard';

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
    id: 'roadsideShrine',
    emoji: '⛩️',
    label: '竹林古石龛',
    shortLabel: '古石龛',
    subLabel: '上香祈福 · 领秋日祝福 ✨',
    accent: '#fde047',
    x: 142,
    y: 196,
    w: 56,
    h: 60,
    walkX: 196,
    walkY: 274,
    tagX: 170,
    tagY: 184,
  },
  {
    id: 'mapleStation',
    emoji: '🚉',
    label: '赤枫古巷车站',
    shortLabel: '古巷车站',
    subLabel: '乘秋枫列车回东东镇',
    accent: '#fb923c',
    x: 158,
    y: 344,
    w: 144,
    h: 96,
    walkX: 230,
    walkY: 458,
    tagX: 230,
    tagY: 332,
  },
  {
    id: 'taiyakiStall',
    emoji: '🍡',
    label: '团子丸鲷鱼烧抹茶摊 · 团子丸',
    shortLabel: '鲷鱼烧摊',
    subLabel: '品热抹茶鲷鱼烧 +10🍯',
    accent: '#f43f5e',
    x: 252,
    y: 534,
    w: 118,
    h: 104,
    walkX: 342,
    walkY: 650,
    tagX: 310,
    tagY: 522,
  },
  {
    id: 'umbrellaStall',
    emoji: '☂️',
    label: '油纸伞小摊 · 油纸君',
    shortLabel: '油纸伞摊',
    subLabel: '彩绘红枫油纸伞工坊',
    accent: '#fb7185',
    x: 822,
    y: 490,
    w: 84,
    h: 74,
    walkX: 860,
    walkY: 576,
    tagX: 860,
    tagY: 478,
  },
  {
    id: 'mapleBench',
    emoji: '🪑',
    label: '红叶茶亭木长椅',
    shortLabel: '红叶长椅',
    subLabel: '广场赏枫小坐 · 轻摇红枫',
    accent: '#fbbf24',
    x: 954,
    y: 584,
    w: 52,
    h: 36,
    walkX: 980,
    walkY: 632,
    tagX: 980,
    tagY: 572,
  },
  {
    id: 'noticeBoard',
    emoji: '📋',
    label: '赤枫古镇告示栏',
    shortLabel: '古镇告示',
    subLabel: '查看秋日灯会与古镇趣闻',
    accent: '#fdba74',
    x: 1038,
    y: 580,
    w: 54,
    h: 48,
    walkX: 1065,
    walkY: 642,
    tagX: 1065,
    tagY: 568,
  },
  {
    id: 'emaRack',
    emoji: '🎋',
    label: '古社绘马祈愿架',
    shortLabel: '绘马祈愿',
    subLabel: '挂上心愿绘马祈福 ✨',
    accent: '#fde047',
    x: 956,
    y: 364,
    w: 68,
    h: 82,
    walkX: 990,
    walkY: 462,
    tagX: 990,
    tagY: 352,
  },
  {
    id: 'lanternParadeGate',
    emoji: '🏮',
    label: '赤枫百鬼夜行鸟居门 · 绯樱',
    shortLabel: '百鬼鸟居',
    subLabel: '进入《赤枫百鬼夜行》',
    accent: '#ef4444',
    x: 1110,
    y: 312,
    w: 114,
    h: 138,
    walkX: 1165,
    walkY: 468,
    tagX: 1165,
    tagY: 300,
  },
];

// ============================================================================
// 2. 1280×840 2.5D Collision Map (Jade Creek + Waterfall Pool + Diagonal Bridge)
// ============================================================================

export const MAPLE_COLLISION: ZoneCollisionMap = {
  bounds: { x: 48, y: 120, w: 1184, h: 680 },
  blocked: [
    // NE Plunging Cliff & Upper Mountain Wall
    { x: 760, y: 120, w: 472, h: 112 },
    // NE Emerald Waterfall Plunge Pool & Taihu Scholar-Rock Islet
    { x: 800, y: 204, w: 232, h: 106 },

    // Meandering Diagonal Jade Koi Creek (8 cleanly overlapping axis-aligned segments, NE -> SW)
    { x: 750, y: 278, w: 122, h: 74 },
    { x: 675, y: 334, w: 116, h: 76 },
    { x: 582, y: 392, w: 118, h: 98 },
    { x: 512, y: 472, w: 106, h: 98 },
    { x: 446, y: 552, w: 102, h: 102 },
    { x: 356, y: 638, w: 120, h: 96 },
    { x: 185, y: 716, w: 210, h: 86 },
    { x: 48, y: 760, w: 180, h: 50 },

    // NW Bamboo Grove & Roadside Curved-Eave Stone Shrine (170, 240)
    { x: 82, y: 182, w: 62, h: 114 },
    { x: 146, y: 204, w: 48, h: 44 },
    // NW Jade Mountain Pine trunk (270, 290)
    { x: 258, y: 274, w: 24, h: 20 },

    // Ancient Alley Station (230, 430) & West Railway Track
    { x: 48, y: 356, w: 118, h: 64 },
    { x: 162, y: 364, w: 136, h: 74 },

    // SW Taiyaki Tea House (310, 620) & Cedar Stool (342, 634)
    { x: 254, y: 554, w: 114, h: 66 },
    { x: 332, y: 626, w: 20, h: 14 },

    // Bridge SW Blazing Crimson Maple trunk (465, 555)
    { x: 453, y: 540, w: 24, h: 18 },

    // SE Umbrella Artisan Stall (860, 560) & Raccoon Artisan 「油纸君」 (902, 562)
    // Ends at y=554 so (860, 560) directly in front is 100% walkable!
    { x: 824, y: 502, w: 72, h: 52 },
    { x: 894, y: 548, w: 20, h: 18 },

    // SE Carved Park Bench (980, 610) & Angled Town Notice Board (1065, 620)
    { x: 958, y: 596, w: 44, h: 20 },
    { x: 1044, y: 598, w: 42, h: 24 },
    // SE Hanging Lamp Post (1140, 720) & Mid-South Lamp Post (885, 682)
    { x: 1132, y: 710, w: 16, h: 14 },
    { x: 877, y: 672, w: 16, h: 14 },

    // Ema Wish Pavilion (990, 440)
    { x: 958, y: 390, w: 64, h: 50 },

    // Far-East Grand Vermilion Torii Sanctuary (1165, 440) & Fox Miko 「绯樱」 (1092, 468)
    // Leaves (1120, 440) open & directly walkable right in front of the Torii courtyard!
    { x: 1128, y: 340, w: 94, h: 78 },
    { x: 1126, y: 416, w: 18, h: 20 },
    { x: 1192, y: 416, w: 18, h: 20 },
    { x: 1082, y: 454, w: 20, h: 16 },

    // Stone Tōrō Lanterns along paths
    { x: 498, y: 348, w: 14, h: 14 },
    { x: 725, y: 506, w: 14, h: 14 },
    { x: 797, y: 460, w: 14, h: 14 },
    { x: 321, y: 426, w: 14, h: 14 },
    { x: 411, y: 624, w: 14, h: 14 },
    { x: 1055, y: 424, w: 14, h: 14 },

    // Perimeter Hero Tree Trunks
    { x: 1056, y: 250, w: 28, h: 20 }, // Waterfall Golden Ginkgo (1070, 265)
    { x: 503, y: 242, w: 24, h: 18 },  // North Crimson Maple (515, 255)
    { x: 736, y: 262, w: 24, h: 18 },  // North-Creek Golden Ginkgo (748, 275)
    { x: 158, y: 626, w: 24, h: 18 },  // SW Crimson Maple (170, 640)
    { x: 768, y: 712, w: 24, h: 18 },  // South-Center Golden Ginkgo (780, 725)
    { x: 1158, y: 612, w: 24, h: 18 }, // SE Crimson Maple (1170, 625)
    { x: 1172, y: 262, w: 24, h: 18 }, // NE Jade Pine (1185, 275)
    { x: 92, y: 472, w: 24, h: 18 },   // West Station Crimson Maple (105, 485)
    { x: 973, y: 752, w: 24, h: 18 },  // SE Corner Crimson Maple (985, 765)
  ],
  walkableOverrides: [
    // Diagonal Carved Stone & Vermilion-Railing Arch Bridge deck (4 generously overlapping boxes!)
    { x: 500, y: 368, w: 82, h: 48 },
    { x: 548, y: 392, w: 84, h: 50 },
    { x: 602, y: 420, w: 84, h: 50 },
    { x: 654, y: 448, w: 86, h: 52 },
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

export const MAPLE_SHRINE_BLESSINGS: readonly string[] = [
  '青苔石龛轻烟袅袅：竹风拂袖，愿你旅途平安顺遂、心情常晴！',
  '古龛烛火微微一跳：翠竹与赤枫记下了你的心意，今秋必有暖心小惊喜。',
  '苍松落针轻响：山泉澄澈如镜，愿烦恼随溪水流去，只留温暖与自在。',
];

export const MAPLE_NOTICE_BULLETINS: readonly string[] = [
  '📋 【赤枫秋日灯会】暮色降临后，溪畔朱红石桥与天灯准时点亮，欢迎前往东侧高台赏灯！',
  '📋 【团子丸茶屋新味】西南岸鲷鱼烧茶屋新到丹波秋栗红豆馅，每日前两份享 +10🍯 秋日补贴！',
  '📋 【油纸君手绘伞展】东南广场油纸伞工坊展出「朱砂醉枫」「月影金杏」「靛青锦鲤」三款名伞。',
  '📋 【绯樱巫女温馨提示】东北飞瀑潭边青苔湿滑请勿涉水，东侧古鸟居后流传百鬼夜行传说，入内前请先整衣静心。',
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
// 3. Hi-Res 2× Pixel Art Primitives (Zero shadowBlur, Zero strokeRect)
// ============================================================================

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
  for (let i = rings; i >= 1; i--) {
    const frac = i / rings;
    ctx.globalAlpha = maxAlpha * (1 - frac * 0.68) * (2.0 / rings);
    fillPixelEllipse(ctx, cx, cy, Math.round(radius * frac), Math.round(radius * frac), color);
  }
  ctx.restore();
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

  for (let dy = 0; dy <= totalH + 2; dy++) {
    const u = dy / Math.max(1, totalH);
    const curve = u * u * eaveFlare;
    const hw = Math.round(topHalfW + (botHalfW - topHalfW) * u + curve);
    rect(ctx, Math.round(cx - hw - 3), Math.round(topY + dy - 1), hw * 2 + 6, 2, outline);
  }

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

      rect(ctx, tx, ry, tw, rh, tCol);
      rect(ctx, tx + 1, ry, Math.max(2, Math.floor(tw * 0.36)), rh - 1, hi);
      rect(ctx, tx + tw - 1, ry, 1, rh, sh);
      rect(ctx, tx, ry + rh - 2, tw, 2, sh);
      if (isBottomRow && tw >= 5) {
        fillPixelEllipse(ctx, tx + Math.floor(tw / 2), ry + rh, 3, 2, outline);
        fillPixelEllipse(ctx, tx + Math.floor(tw / 2), ry + rh - 1, 2, 2, shadeHex(tCol, 0.18));
        px(ctx, tx + Math.floor(tw / 2), ry + rh - 1, ridgeCol);
      }
    }
  }

  for (const side of [-1, 1]) {
    const ex = Math.round(cx + side * (botHalfW + eaveFlare));
    const ey = Math.round(bottomY - 3);
    rect(ctx, ex + (side < 0 ? -7 : 0), ey - 4, 7, 5, outline);
    rect(ctx, ex + (side < 0 ? -6 : 1), ey - 3, 5, 3, shadeHex(tileColA, 0.2));
    px(ctx, ex + (side < 0 ? -6 : 5), ey - 4, ridgeCol);
  }

  const rx = Math.round(cx - topHalfW - 4);
  const rw = Math.round(topHalfW * 2 + 8);
  drawBevelPanel(ctx, rx, Math.round(topY - 5), rw, 8, shadeHex(tileColA, -0.15), outline, 2);
  rect(ctx, rx + 3, Math.round(topY - 4), rw - 6, 2, ridgeCol);
  drawBevelPanel(ctx, rx - 4, Math.round(topY - 9), 8, 12, shadeHex(tileColA, 0.05), outline, 2);
  rect(ctx, rx - 2, Math.round(topY - 7), 4, 3, ridgeCol);
  drawBevelPanel(ctx, rx + rw - 4, Math.round(topY - 9), 8, 12, shadeHex(tileColA, 0.05), outline, 2);
  rect(ctx, rx + rw - 2, Math.round(topY - 7), 4, 3, ridgeCol);
}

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
  rect(ctx, x - 2 * s, y, 5 * s, s, color);
  rect(ctx, x - s + dx, y - 2 * s, 3 * s, 4 * s, color);
  rect(ctx, x + dx, y - 3 * s, s, 5 * s, color);
  rect(ctx, x - s, y - s, 2 * s, s, hiColor);
  px(ctx, x + dx, y - 2 * s, hiColor);
  px(ctx, x - dx, y + 2 * s, '#451a03');
}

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

  rect(ctx, x - Math.max(3, hw - 2), y, Math.max(6, w - 4), 3, '#1e1010');
  rect(ctx, x - Math.max(3, hw - 2), y + h - 3, Math.max(6, w - 4), 3, '#1e1010');
  fillRoundedPixelRect(ctx, x - hw - 1, y + 2, w + 2, h - 4, 3, '#260a0c');
  fillRoundedPixelRect(ctx, x - hw, y + 3, w, h - 6, 2, bodyCol);
  fillRoundedPixelRect(
    ctx,
    x - Math.max(2, hw - 2),
    y + 5,
    Math.max(4, w - 4),
    Math.max(4, h - 10),
    2,
    coreCol
  );
  rect(ctx, x - 1, y + Math.floor(h * 0.38), 3, Math.max(2, Math.floor(h * 0.25)), '#fffbeb');
  const ribCol = shadeHex(bodyCol, -0.35);
  for (let ry = y + 6; ry < y + h - 5; ry += 4) {
    hline(ctx, x - hw + 1, x + hw - 1, ry, ribCol);
  }
  if (withTassel) {
    rect(ctx, x - 1, y + h, 2, 4, '#f59e0b');
    px(ctx, x, y + h + 4, '#fde047');
  }
}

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

  ctx.save();
  ctx.globalAlpha = 0.3;
  fillPixelEllipse(ctx, x + 2, y + 2, Math.round(16 * s), Math.round(4 * s), '#140c10');
  ctx.restore();

  if (skyMode !== 'day' || cursed) {
    ctx.save();
    ctx.globalAlpha = (cursed ? 0.22 : skyMode === 'night' ? 0.18 : 0.11) * flicker;
    fillPixelEllipse(ctx, x, y + 3, Math.round(32 * s), Math.round(9 * s), cursed ? '#ef4444' : '#fde047');
    ctx.restore();
  }

  drawBevelPanel(ctx, x - Math.round(11 * s), y - Math.round(7 * s), Math.round(22 * s), Math.round(8 * s), stBase, out, 2);
  rect(ctx, x - Math.round(9 * s), y - Math.round(2 * s), Math.round(6 * s), 2, cursed ? '#1e3a3a' : '#4d7c3f');
  rect(ctx, x + Math.round(4 * s), y - Math.round(7 * s), Math.round(5 * s), 2, cursed ? '#2d5a58' : '#65a34e');

  const postW = Math.round(10 * s);
  const postH = Math.round(22 * s);
  drawBevelPanel(ctx, x - Math.floor(postW / 2), y - Math.round(7 * s) - postH, postW, postH + 1, stBase, out, 2);
  rect(ctx, x - Math.floor(postW / 2) + 2, y - Math.round(5 * s) - postH, 2, postH - 3, stHi);

  const midY = y - Math.round(7 * s) - postH;
  drawBevelPanel(ctx, x - Math.round(11 * s), midY - Math.round(6 * s), Math.round(22 * s), Math.round(7 * s), stBase, out, 2);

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
  rect(ctx, x - Math.floor(boxW / 2), boxY, 3, boxH, stBase);
  rect(ctx, x + Math.floor(boxW / 2) - 3, boxY, 3, boxH, stSh);
  rect(ctx, x - 1, boxY + 2, 2, boxH - 4, stSh);

  const capY = boxY - Math.round(8 * s);
  for (let dy = 0; dy < Math.round(9 * s); dy++) {
    const frac = dy / Math.max(1, Math.round(8 * s));
    const hw = Math.round((5 + frac * 11) * s);
    rect(ctx, x - hw - 2, capY + dy, hw * 2 + 4, 1, out);
    rect(ctx, x - hw, capY + dy, hw * 2, 1, dy < 3 ? stHi : dy > Math.round(6 * s) ? stSh : stBase);
  }
  rect(ctx, x - Math.round(10 * s), capY + Math.round(5 * s), Math.round(5 * s), 2, cursed ? '#1e3a3a' : '#65a34e');
  if (seed % 2 === 0 && !cursed) {
    drawHiResMapleLeaf(ctx, x + Math.round(7 * s), capY + Math.round(5 * s), '#ef4444', '#fca5a5', 1);
  }
  rect(ctx, x - 3, capY - 5, 6, 5, out);
  rect(ctx, x - 2, capY - 4, 4, 3, stHi);
  px(ctx, x, capY - 6, out);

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

  rect(ctx, ix - hw + 2, iy, iw - 4, Math.max(2, ih - 1), darkCol);
  rect(ctx, ix - hw, iy + 1, iw, Math.max(2, ih - 2), darkCol);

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
  const peakX = ix - Math.floor(hw * 0.4) + Math.floor(hash2d(seed, 47) * Math.max(2, hw));
  rect(ctx, peakX, iy - 2, 3, 2, midCol);
  px(ctx, peakX + 1, iy - 2, hiCol);
}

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

  ctx.save();
  ctx.globalAlpha = 0.24;
  hline(ctx, x - 10, x + 10, y - 6, '#e0f2fe');
  hline(ctx, x - 10, x + 10, y + 6, '#e0f2fe');
  rect(ctx, x - 12, y - 4, 2, 8, '#e0f2fe');
  rect(ctx, x + 11, y - 4, 2, 8, '#e0f2fe');
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.26;
  fillPixelEllipse(ctx, x, y + 3, 9, 4, '#082030');
  ctx.restore();

  const tailX = x - dir * 9;
  rect(ctx, tailX - (dir > 0 ? 5 : 0), y - 3 + tw, 5, 6, finCol);
  rect(ctx, tailX - (dir > 0 ? 7 : -2), y - 4 + tw, 3, 3, finCol);
  rect(ctx, tailX - (dir > 0 ? 7 : -2), y + 1 + tw, 3, 3, finCol);

  rect(ctx, x + dir * 1, y - 5, 4, 2, finCol);
  rect(ctx, x + dir * 1, y + 3, 4, 2, finCol);

  fillPixelEllipse(ctx, x, y, 8, 4, out);
  fillPixelEllipse(ctx, x, y, 7, 3, bodyCol);
  rect(ctx, x - 3, y - 2, 5, 4, spotCol);
  rect(ctx, x + dir * 2, y - 2, 3, 2, shadeHex(bodyCol, 0.28));
  rect(ctx, x + dir * 5, y - 2, 3, 4, bodyCol);
  px(ctx, x + dir * 6, y - 1, '#0f172a');
}

// ============================================================================
// 4. 2.5D Static Ground Cache (1280×840 per skyMode + mapleParadeCleared)
// ============================================================================

const MAPLE_CREEK_POINTS: readonly IsoPoint[] = [
  { x: 935, y: 205 },
  { x: 855, y: 265 },
  { x: 765, y: 335 },
  { x: 690, y: 392 },
  { x: 620, y: 440 },
  { x: 555, y: 515 },
  { x: 495, y: 600 },
  { x: 410, y: 695 },
  { x: 285, y: 765 },
  { x: 120, y: 810 },
  { x: 40, y: 855 },
];

const mapleGroundCache = new Map<string, HTMLCanvasElement>();

function buildMapleGroundCanvas(skyMode: SkyMode, mapleParadeCleared: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = MAPLE_WORLD_W;
  canvas.height = MAPLE_WORLD_H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const pal = getIsoPalette(skyMode, 'autumn');

  // 1. Lush Textured Autumn Meadow Base
  drawIsoMeadowBase(ctx, MAPLE_WORLD_W, MAPLE_WORLD_H, pal, 42);

  // 2. NE Craggy Granite Waterfall Cliff Plateau (x: 770..1280, y: 0..205)
  const cliffGround = shadeHex('#425924', skyMode === 'night' ? -0.34 : 0);
  fillIsoEllipse(ctx, 1020, 62, 270, 88, cliffGround);
  drawIsoDryStoneEmbankment(ctx, 775, 118, 882, 168, 4, 71, 'autumn', skyMode, true);
  drawIsoDryStoneEmbankment(ctx, 995, 168, 1265, 145, 4, 73, 'autumn', skyMode, true);
  drawIsoDryStoneEmbankment(ctx, 785, 46, 1255, 58, 3, 75, 'autumn', skyMode, false);
  // Mossy cliff boulders crowning the waterfall lip
  drawGraniteBoulder(ctx, 840, 26, 48, 34, '#64686d', true, false, 701, 'autumn', skyMode);
  drawGraniteBoulder(ctx, 992, 24, 52, 36, '#6b6560', true, false, 702, 'autumn', skyMode);
  drawGraniteBoulder(ctx, 1082, 92, 46, 30, '#57534e', true, false, 703, 'autumn', skyMode);
  drawGraniteBoulder(ctx, 782, 108, 42, 30, '#6b6560', true, false, 704, 'autumn', skyMode);

  // 3. Emerald Waterfall Plunge Pool (centered at 920, 238)
  fillIsoEllipse(ctx, 920, 240, 114, 68, '#09323e');
  fillIsoEllipse(ctx, 920, 240, 108, 63, pal.waterDeep);
  fillIsoEllipse(ctx, 920, 242, 96, 54, pal.waterMid);
  fillIsoEllipse(ctx, 920, 240, 74, 38, pal.waterHi);
  // Crisp waterfall plunge pool shoreline foam highlights
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const fx = Math.round(920 + Math.cos(ang) * 98);
    const fy = Math.round(240 + Math.sin(ang) * 56);
    rect(ctx, fx - 3, fy, 6, 1, pal.waterFoam);
  }

  // 4. Meandering Diagonal Jade Koi Creek (NE Plunge Pool -> Bridge -> SW corner)
  drawIsoJadeCreekStatic(ctx, MAPLE_CREEK_POINTS, 40, pal, 7);

  // 5. Stepped Mossy Dry-Stone River Embankments Flanking Both Banks (Leaving Bridge Approaches Open!)
  // NW Upper Bank (NE waterfall edge -> NW bridge abutment)
  drawIsoDryStoneEmbankment(ctx, 810, 208, 725, 290, 2, 101, 'autumn', skyMode, true);
  drawIsoDryStoneEmbankment(ctx, 725, 290, 622, 368, 2, 102, 'autumn', skyMode, true);
  // SW Lower Bank (below NW bridge -> Taiyaki overlook -> SW corner)
  drawIsoDryStoneEmbankment(ctx, 510, 488, 444, 578, 2, 103, 'autumn', skyMode, true);
  drawIsoDryStoneEmbankment(ctx, 444, 578, 355, 672, 2, 104, 'autumn', skyMode, true);
  drawIsoDryStoneEmbankment(ctx, 355, 672, 170, 760, 2, 105, 'autumn', skyMode, true);
  // SE Upper Bank (Waterfall east basin -> SE bridge abutment)
  drawIsoDryStoneEmbankment(ctx, 1022, 265, 868, 345, 2, 106, 'autumn', skyMode, true);
  drawIsoDryStoneEmbankment(ctx, 868, 345, 738, 424, 2, 107, 'autumn', skyMode, true);
  // SE Lower Bank (below SE bridge -> SE square edge -> south edge)
  drawIsoDryStoneEmbankment(ctx, 646, 514, 558, 616, 2, 108, 'autumn', skyMode, true);
  drawIsoDryStoneEmbankment(ctx, 558, 616, 448, 730, 2, 109, 'autumn', skyMode, true);
  drawIsoDryStoneEmbankment(ctx, 448, 730, 265, 816, 2, 110, 'autumn', skyMode, true);

  // 6. West-Edge Railway Gravel Ballast & Timber Tracks Feeding Ancient Alley Station
  rect(ctx, 0, 382, 245, 22, '#3a2c27');
  for (let gx = 4; gx < 240; gx += 5) {
    px(ctx, gx, 385 + (gx % 5), '#5e4c45');
    px(ctx, gx + 2, 398 - (gx % 4), '#4c3c36');
  }
  for (let tx = 4; tx < 236; tx += 12) {
    rect(ctx, tx, 384, 5, 18, '#4a2b18');
    rect(ctx, tx + 1, 385, 3, 16, '#6e4326');
  }
  rect(ctx, 0, 387, 240, 2, '#94a3b8');
  rect(ctx, 0, 389, 240, 1, '#334155');
  rect(ctx, 0, 397, 240, 2, '#94a3b8');
  rect(ctx, 0, 399, 240, 1, '#334155');

  // 7. Far-East Elevated Sanctuary Stone Courtyard Paving (around Grand Torii 1165, 440)
  const terraceOuter = mapleParadeCleared ? pal.stoneDark : '#2b2538';
  const terraceInner = mapleParadeCleared ? pal.stoneMid : '#433b52';
  const terraceHi = mapleParadeCleared ? pal.stoneHi : '#5b516e';
  fillIsoEllipse(ctx, 1160, 446, 86, 56, terraceOuter);
  fillIsoEllipse(ctx, 1160, 444, 80, 50, terraceInner);
  fillIsoEllipse(ctx, 1156, 442, 66, 38, terraceHi);
  // Subtle paving seam grid on sanctuary apron
  for (let sy = 414; sy <= 480; sy += 12) {
    rect(ctx, 1098, sy, 124, 1, terraceOuter);
  }
  for (let sx = 1106; sx <= 1216; sx += 18) {
    rect(ctx, sx, 412, 1, 70, terraceOuter);
  }

  // 8. Warm Ochre Dirt Roads + Irregular Stepping Flagstones Connecting Every Landmark!
  // A) West Boulevard: Station -> NW Bridge Approach
  drawIsoOchrePath(
    ctx,
    [
      { x: 205, y: 462 },
      { x: 345, y: 458 },
      { x: 455, y: 422 },
      { x: 528, y: 392 },
    ],
    26,
    pal,
    11,
    true
  );

  // B) NW Pilgrimage Spur: Main Blvd -> Jade Pine -> Roadside Stone Shrine
  drawIsoOchrePath(
    ctx,
    [
      { x: 350, y: 452 },
      { x: 325, y: 365 },
      { x: 256, y: 308 },
      { x: 196, y: 274 },
    ],
    19,
    pal,
    12,
    true
  );

  // C) SW Taiyaki Tea House Lane: Main Blvd -> Taiyaki Tea House -> Riverside Overlook
  drawIsoOchrePath(
    ctx,
    [
      { x: 350, y: 462 },
      { x: 348, y: 556 },
      { x: 342, y: 650 },
      { x: 392, y: 678 },
    ],
    22,
    pal,
    13,
    true
  );

  // D) SE Village Square Promenade: SE Bridge -> Umbrella Stall -> Bench -> Notice Board -> SE Lamp
  drawIsoOchrePath(
    ctx,
    [
      { x: 706, y: 488 },
      { x: 785, y: 546 },
      { x: 866, y: 584 },
      { x: 975, y: 634 },
      { x: 1068, y: 646 },
      { x: 1126, y: 706 },
    ],
    27,
    pal,
    14,
    true
  );

  // E) East Sanctuary Pilgrimage Avenue: SE Bridge -> Ema Pavilion -> Fox Miko -> Grand Torii
  drawIsoOchrePath(
    ctx,
    [
      { x: 785, y: 544 },
      { x: 892, y: 496 },
      { x: 990, y: 468 },
      { x: 1094, y: 482 },
      { x: 1164, y: 468 },
    ],
    23,
    pal,
    15,
    true
  );

  // F) NE Waterfall Basin Viewing Trail
  drawIsoOchrePath(
    ctx,
    [
      { x: 892, y: 496 },
      { x: 865, y: 410 },
      { x: 955, y: 352 },
      { x: 1025, y: 332 },
    ],
    18,
    pal,
    16,
    true
  );

  // 9. High-Density Autumn Micro-Ecology: Fallen Maple/Ginkgo Carpets, Wildflowers & Ferns!
  const crimsonLeaves = ['#b91c1c', '#dc2626', '#ef4444', '#ea580c'];
  const goldLeaves = ['#d97706', '#f59e0b', '#fbbf24', '#ea580c'];
  const leafSpots: readonly [number, number, number, number, readonly string[], number][] = [
    [465, 560, 26, 48, crimsonLeaves, 201],
    [515, 260, 22, 42, crimsonLeaves, 202],
    [748, 282, 22, 40, goldLeaves, 203],
    [1070, 272, 28, 48, goldLeaves, 204],
    [170, 646, 20, 42, crimsonLeaves, 205],
    [780, 730, 24, 46, goldLeaves, 206],
    [1170, 632, 24, 46, crimsonLeaves, 207],
    [985, 768, 20, 40, crimsonLeaves, 208],
    [535, 398, 16, 36, crimsonLeaves, 209],
    [720, 494, 16, 36, goldLeaves, 210],
    [1140, 478, 18, 42, crimsonLeaves, 211],
  ];
  for (const [lx, ly, cnt, rad, cols, sd] of leafSpots) {
    drawIsoFallenLeaves(ctx, lx, ly, cnt, rad, cols, sd);
  }

  // Moist riverbank & waterfall ferns
  const fernSpots: readonly [number, number][] = [
    [820, 312],
    [852, 338],
    [998, 318],
    [1044, 304],
    [758, 398],
    [526, 514],
    [474, 594],
    [418, 650],
    [322, 728],
    [608, 570],
    [536, 656],
    [152, 278],
    [224, 244],
    [306, 294],
    [122, 318],
  ];
  for (let i = 0; i < fernSpots.length; i++) {
    const [fx, fy] = fernSpots[i]!;
    drawIsoFernTuft(ctx, fx, fy, 300 + i, skyMode);
  }

  // Cheerful autumn wildflowers (cosmos pink, marigold orange, cream asters)
  const flowerSpots: readonly [number, number, string, string][] = [
    [438, 376, '#f97316', '#fef08a'],
    [486, 330, '#fb7185', '#fef9c3'],
    [292, 326, '#fbbf24', '#fffbeb'],
    [242, 540, '#f472b6', '#fef08a'],
    [420, 560, '#f97316', '#fef08a'],
    [742, 578, '#fbbf24', '#fffbeb'],
    [818, 646, '#f472b6', '#fef08a'],
    [934, 678, '#f97316', '#fef08a'],
    [1036, 692, '#fb7185', '#fef9c3'],
    [1108, 564, '#fbbf24', '#fffbeb'],
    [920, 412, '#f97316', '#fef08a'],
    [1028, 374, '#f472b6', '#fef08a'],
    [664, 636, '#fbbf24', '#fffbeb'],
    [622, 720, '#f97316', '#fef08a'],
  ];
  for (let i = 0; i < flowerSpots.length; i++) {
    const [fx, fy, pCol, cCol] = flowerSpots[i]!;
    drawIsoWildflowerClump(ctx, fx, fy, pCol, cCol, 400 + i);
  }

  // Scenic mossy accent boulders near banks & trails
  drawGraniteBoulder(ctx, 414, 492, 22, 16, '#6b6560', true, false, 601, 'autumn', skyMode);
  drawGraniteBoulder(ctx, 682, 558, 24, 17, '#64686d', true, false, 602, 'autumn', skyMode);
  drawGraniteBoulder(ctx, 1020, 308, 26, 18, '#78716c', true, true, 603, 'autumn', skyMode);
  drawGraniteBoulder(ctx, 182, 314, 20, 14, '#6b6560', true, false, 604, 'autumn', skyMode);
  drawGraniteBoulder(ctx, 1188, 696, 26, 18, '#64686d', true, false, 605, 'autumn', skyMode);

  return canvas;
}

function getMapleGroundCache(skyMode: SkyMode, mapleParadeCleared: boolean): HTMLCanvasElement {
  const key = `${skyMode}_${mapleParadeCleared ? '1' : '0'}`;
  const cached = mapleGroundCache.get(key);
  if (cached) return cached;
  const built = buildMapleGroundCanvas(skyMode, mapleParadeCleared);
  mapleGroundCache.set(key, built);
  return built;
}

// ============================================================================
// 5. Hand-Crafted Landmark Renderers (Placed at 2.5D World Anchors)
// ============================================================================

/** Landmark 1: Ancient Alley Station (`mapleStation`) at (worldX, worldY) */
function drawMapleStationAt(
  ctx: CanvasRenderingContext2D,
  worldX: number,
  worldY: number,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
): void {
  drawIsoCastShadow(ctx, worldX + 4, worldY + 4, 68, 22, 0.3);

  ctx.save();
  // Map original hi-res anchor (128, 516) directly onto (worldX, worldY)
  ctx.translate(Math.round(worldX), Math.round(worldY));
  ctx.scale(0.5, 0.5);
  ctx.translate(-128, -516);
  ctx.imageSmoothingEnabled = false;

  // Autumn Crimson & Gold Express Carriage (hx: 2..130, hy: 382..454)
  rect(ctx, 8, 444, 114, 9, '#1e1b24');
  for (const wx of [24, 52, 86, 112]) {
    fillPixelEllipse(ctx, wx, 451, 7, 7, '#0f172a');
    fillPixelEllipse(ctx, wx, 451, 5, 5, '#475569');
    fillPixelEllipse(ctx, wx, 451, 2, 2, '#facc15');
  }
  drawBevelPanel(ctx, 4, 382, 122, 10, '#332933', '#140c10', 2);
  rect(ctx, 8, 384, 114, 3, '#5c4d5c');
  for (const vx of [24, 62, 98]) {
    drawBevelPanel(ctx, vx, 376, 12, 7, '#473c47', '#140c10', 1);
  }
  drawBevelPanel(ctx, 2, 390, 126, 56, '#881337', '#1c070c', 2);
  rect(ctx, 4, 392, 122, 4, '#be123c');
  rect(ctx, 4, 424, 122, 6, '#b45309');
  rect(ctx, 4, 425, 122, 3, '#fbbf24');
  rect(ctx, 4, 434, 122, 10, '#660e29');

  for (const wx of [16, 48, 80]) {
    drawBevelPanel(ctx, wx, 399, 24, 21, '#fef08a', '#2b130a', 2);
    rect(ctx, wx + 2, 401, 20, 6, '#fffbeb');
    rect(ctx, wx + 2, 414, 20, 4, '#f59e0b');
    rect(ctx, wx + 11, 401, 2, 17, '#78350f');
    rect(ctx, wx + 2, 401, 4, 14, '#be123c');
    rect(ctx, wx + 18, 401, 4, 14, '#be123c');
    if (skyMode !== 'day') {
      drawPixelGlow(ctx, wx + 12, 410, 26, '#fef08a', 0.24, 2);
    }
  }

  drawBevelPanel(ctx, 122, 424, 9, 10, '#facc15', '#24110b', 1);
  rect(ctx, 124, 426, 5, 6, '#fffbeb');
  drawPixelGlow(ctx, 130, 429, 28, '#fef08a', skyMode === 'night' ? 0.44 : 0.24, 3);

  for (let s = 0; s < 4; s++) {
    const p = (t * 0.55 + s * 0.25) % 1;
    const sx = Math.round(108 + p * 26 + Math.sin(t * 2 + s) * 4);
    const sy = Math.round(376 - p * 36);
    const r = Math.round(4 + p * 7);
    ctx.save();
    ctx.globalAlpha = 0.54 * (1 - p);
    fillPixelEllipse(ctx, sx, sy, r, Math.max(3, Math.round(r * 0.72)), '#fff7ed');
    ctx.restore();
  }

  // Cedar Timber Platform Deck & Fieldstone Foundation
  drawFieldstoneWall(ctx, 32, 492, 200, 22, '#7d7574', '#241d1f', 18, 12, 19, true);
  drawWoodPlanks(ctx, 30, 470, 204, 24, '#87512b', '#241209', false, 6, 33);

  const stepOut = '#241209';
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
    rect(ctx, sx - 1, sy, sw + 2, 11, stepOut);
    rect(ctx, sx, sy + 1, sw, 4, treadCol);
    rect(ctx, sx + 1, sy + 1, sw - 2, 1, treadHi);
    rect(ctx, sx, sy + 4, sw, 1, treadLip);
    rect(ctx, sx + 10 + si * 4, sy + 2, 14, 1, treadLip);
    px(ctx, sx + 4, sy + 2, stepOut);
    px(ctx, sx + sw - 5, sy + 2, stepOut);
    rect(ctx, sx + 1, sy + 5, sw - 2, 5, riserCol);
    rect(ctx, sx + 1, sy + 5, sw - 2, 2, riserDeep);
  }

  for (const side of [-1, 1]) {
    for (let si = 0; si < 3; si++) {
      const sy = 484 + si * 10;
      const sx = side < 0 ? 116 - si * 2 : 176 + si * 2;
      drawBevelPanel(ctx, sx, sy, 8, 12, '#693a1d', stepOut, 1);
      rect(ctx, sx + 1, sy + 1, 6, 2, '#9c5f35');
      px(ctx, sx + 3, sy + 6, '#1f1714');
      px(ctx, sx + 4, sy + 6, '#94a3b8');
    }
  }
  drawHiResMapleLeaf(ctx, 134, 508, '#ea580c', '#fed7aa', 1, 1);

  // Traditional Timber Shelter Frame & Curved Kawara Roof
  drawWoodPlanks(ctx, 124, 394, 92, 78, '#66381e', '#241209', true, 12, 51);
  drawBevelPanel(ctx, 140, 412, 34, 24, '#fef3c7', '#241209', 2);
  rect(ctx, 144, 417, 14, 3, '#b91c1c');
  rect(ctx, 144, 423, 24, 2, '#78350f');
  rect(ctx, 144, 428, 20, 2, '#78350f');
  drawBevelPanel(ctx, 182, 414, 22, 26, '#fde68a', '#241209', 2);
  rect(ctx, 184, 416, 18, 22, '#fffbeb');
  rect(ctx, 192, 416, 2, 22, '#92400e');
  rect(ctx, 184, 426, 18, 2, '#92400e');

  drawBevelPanel(ctx, 118, 384, 10, 90, '#592b16', '#1f0d07', 2);
  drawBevelPanel(ctx, 214, 384, 10, 90, '#592b16', '#1f0d07', 2);
  drawPixelLine(ctx, 128, 404, 142, 390, '#4a2312', 4);
  drawPixelLine(ctx, 214, 404, 200, 390, '#4a2312', 4);

  drawKawaraRoof(ctx, 171, 336, 388, 36, 70, '#3d3547', '#322b3b', '#19141f', '#eab308', 17, 12);
  drawHiResMapleLeaf(ctx, 128, 372, '#dc2626', '#fca5a5', 1);
  drawHiResMapleLeaf(ctx, 194, 362, '#f97316', '#fed7aa', 1);
  drawHiResMapleLeaf(ctx, 218, 378, '#f59e0b', '#fef08a', 1);

  drawBevelPanel(ctx, 136, 388, 70, 22, '#3b1c12', '#140805', 2);
  rect(ctx, 138, 390, 66, 2, '#d97706');
  rect(ctx, 138, 406, 66, 2, '#d97706');
  rect(ctx, 148, 395, 10, 8, '#fef08a');
  rect(ctx, 151, 397, 4, 4, '#3b1c12');
  rect(ctx, 166, 395, 10, 8, '#fde047');
  rect(ctx, 169, 397, 4, 2, '#3b1c12');
  rect(ctx, 184, 395, 10, 8, '#fef08a');
  rect(ctx, 187, 398, 4, 2, '#3b1c12');

  const sw = Math.round(Math.sin(t * 2.5) * 2.5);
  rect(ctx, 220, 386, 2, 12, '#1f1621');
  drawHiResChochinLantern(ctx, 221 + sw, 398, 13, 18, '#dc2626', '#fef08a', skyMode, '#fb923c', true);

  if (hovered) {
    drawPixelGlow(ctx, 132, 428, 92, '#fb923c', 0.24, 3);
  }
  ctx.restore();
}

/** Landmark 2: SW Taiyaki & Matcha Tea House (`taiyakiStall`) + Shiba Chef 「团子丸」 */
function drawTaiyakiMatchaStallAt(
  ctx: CanvasRenderingContext2D,
  worldX: number,
  worldY: number,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
): void {
  drawIsoCastShadow(ctx, worldX + 6, worldY + 4, 58, 18, 0.3);

  ctx.save();
  // Map original hi-res anchor (360, 518) onto (worldX, worldY)
  ctx.translate(Math.round(worldX), Math.round(worldY));
  ctx.scale(0.5, 0.5);
  ctx.translate(-360, -518);
  ctx.imageSmoothingEnabled = false;

  const sx = 264;
  const sy = 368;
  const stallW = 172;

  drawFieldstoneWall(ctx, sx - 2, sy + 132, stallW + 4, 16, '#78716c', '#1c1917', 16, 12, 61, true);
  drawWoodPlanks(ctx, sx, sy + 28, stallW, 106, '#61331d', '#1c0c06', true, 14, 71);
  drawBevelPanel(ctx, sx, sy + 26, 12, 108, '#4a2414', '#1c0c06', 2);
  drawBevelPanel(ctx, sx + stallW - 12, sy + 26, 12, 108, '#4a2414', '#1c0c06', 2);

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
  for (let gx = winX + 24; gx < winX + winW - 6; gx += 24) {
    rect(ctx, gx, winY + 2, 2, winH - 4, 'rgba(146, 64, 14, 0.34)');
  }
  rect(ctx, winX + 2, winY + 22, winW - 4, 2, 'rgba(146, 64, 14, 0.28)');
  rect(ctx, winX + 2, winY + 40, winW - 4, 2, 'rgba(146, 64, 14, 0.28)');

  drawPixelGlow(
    ctx,
    sx + stallW / 2,
    winY + winH * 0.5,
    skyMode === 'night' ? 78 : 48,
    '#fbbf24',
    skyMode === 'night' ? 0.32 : 0.16,
    4
  );

  // Exclusive NPC #2: 72×96 Offscreen-Cached Shiba Chef 「团子丸」
  ctx.save();
  ctx.beginPath();
  ctx.rect(winX + 2, winY - 12, winW - 4, winH + 10);
  ctx.clip();
  drawCachedShibaChefHiRes(ctx, sx + 86, sy + 114, t);
  ctx.restore();

  drawWoodPlanks(ctx, sx + 12, sy + 102, stallW - 24, 30, '#783f22', '#210e06', false, 8, 79);
  for (let px0 = sx + 22; px0 < sx + stallW - 22; px0 += 20) {
    rect(ctx, px0, sy + 106, 2, 22, '#451f0e');
  }
  drawBevelPanel(ctx, sx + 6, sy + 94, stallW - 12, 12, '#9a4f22', '#210e06', 2);
  rect(ctx, sx + 8, sy + 96, stallW - 16, 3, '#d98445');

  // Cast-iron Taiyaki griddle & sizzling golden taiyaki
  drawBevelPanel(ctx, sx + 18, sy + 82, 50, 14, '#334155', '#0f172a', 2);
  rect(ctx, sx + 22, sy + 91, 42, 3, '#ea580c');
  rect(ctx, sx + 28, sy + 91, 30, 2, '#facc15');
  for (let tk = 0; tk < 3; tk++) {
    const tx = sx + 23 + tk * 14;
    const ty = sy + 84;
    rect(ctx, tx, ty, 11, 6, '#92400e');
    rect(ctx, tx + 1, ty + 1, 8, 4, '#d97706');
    rect(ctx, tx + 2, ty + 1, 5, 2, '#fbbf24');
    rect(ctx, tx + 9, ty, 2, 2, '#d97706');
    rect(ctx, tx + 9, ty + 4, 2, 2, '#d97706');
    px(ctx, tx + 2, ty + 2, '#451a03');
  }

  // Stacked matcha chawan & bamboo whisk
  drawBevelPanel(ctx, sx + 114, sy + 84, 16, 11, '#292524', '#0c0a09', 1);
  rect(ctx, sx + 116, sy + 86, 12, 3, '#57534e');
  drawBevelPanel(ctx, sx + 122, sy + 82, 18, 12, '#1e293b', '#090d16', 1);
  rect(ctx, sx + 124, sy + 82, 14, 4, '#22c55e');
  rect(ctx, sx + 126, sy + 82, 8, 2, '#86efac');
  rect(ctx, sx + 144, sy + 80, 6, 14, '#78350f');
  rect(ctx, sx + 145, sy + 81, 4, 12, '#fcd34d');
  rect(ctx, sx + 146, sy + 83, 1, 6, '#b45309');
  rect(ctx, sx + 148, sy + 83, 1, 6, '#b45309');

  // Fragrant rising steam curls
  for (let st = 0; st < 5; st++) {
    const sp = (t * 0.9 + st * 0.2) % 1;
    const stx = Math.round(sx + 28 + (st % 3) * 14 + Math.sin(t * 3.8 + st * 2) * 4);
    const sty = Math.round(sy + 78 - sp * 32);
    ctx.save();
    ctx.globalAlpha = 0.72 * (1 - sp);
    rect(ctx, stx, sty, 4, 4, '#fffbeb');
    rect(ctx, stx + 2, sty - 3, 3, 3, '#ffffff');
    ctx.restore();
  }
  for (let st = 0; st < 2; st++) {
    const sp = (t * 0.78 + st * 0.5) % 1;
    const stx = Math.round(sx + 130 + Math.cos(t * 3.2 + st * 2) * 3);
    const sty = Math.round(sy + 78 - sp * 26);
    ctx.save();
    ctx.globalAlpha = 0.7 * (1 - sp);
    rect(ctx, stx, sty, 3, 3, '#ffffff');
    ctx.restore();
  }

  // Fluttering crimson noren curtains
  for (let n = 0; n < 5; n++) {
    const nx = sx + 14 + n * 30;
    const sway = Math.round(Math.sin(t * 3.0 + n * 0.75) * 2.2);
    const nw = 26;
    const nh = 22;
    const ny = sy + 28;
    rect(ctx, nx - 1 + Math.round(sway * 0.3), ny, nw + 2, nh + 2, '#3b090c');
    rect(ctx, nx + Math.round(sway * 0.3), ny + 1, nw, nh, '#b91c1c');
    rect(ctx, nx + 2 + Math.round(sway * 0.3), ny + 1, nw - 4, nh - 3, '#dc2626');
    rect(ctx, nx + 2 + Math.round(sway * 0.3), ny + 1, nw - 4, 2, '#f87171');
    const ecx = nx + Math.floor(nw / 2) + Math.round(sway * 0.45);
    const ecy = ny + 11;
    fillPixelEllipse(ctx, ecx, ecy, 6, 5, '#fef3c7');
    rect(ctx, ecx - 3, ecy - 2, 2, 2, '#dc2626');
    rect(ctx, ecx + 1, ecy - 2, 2, 2, '#dc2626');
    rect(ctx, ecx - 2, ecy, 4, 3, '#dc2626');
    px(ctx, ecx, ecy + 1, '#fef3c7');
  }
  rect(ctx, sx + 10, sy + 26, stallW - 20, 4, '#24110b');
  rect(ctx, sx + 12, sy + 27, stallW - 24, 2, '#a16207');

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
  drawHiResMapleLeaf(ctx, sx + 24, sy + 14, '#ef4444', '#fca5a5', 1);
  drawHiResMapleLeaf(ctx, sx + 136, sy + 10, '#f59e0b', '#fef08a', 1);

  for (let side = 0; side < 2; side++) {
    const ax = side === 0 ? sx - 2 : sx + stallW + 2;
    const sw = Math.round(Math.sin(t * 2.7 + side * 1.6) * 2.5);
    rect(ctx, ax - 1, sy + 28, 2, 10, '#1f1621');
    drawHiResChochinLantern(ctx, ax + sw, sy + 38, 13, 18, '#ef4444', '#fef08a', skyMode, '#fb923c', true);
  }

  // Side cedar tea table with matcha teapot
  drawBevelPanel(ctx, 444, 502, 28, 24, '#78350f', '#210e06', 2);
  drawBevelPanel(ctx, 438, 494, 40, 10, '#92400e', '#210e06', 2);
  rect(ctx, 440, 496, 36, 2, '#d97706');
  fillRoundedPixelRect(ctx, 446, 484, 12, 10, 3, '#14532d');
  fillRoundedPixelRect(ctx, 447, 485, 10, 8, 2, '#16a34a');
  rect(ctx, 449, 486, 4, 2, '#86efac');
  rect(ctx, 457, 487, 4, 2, '#15803d');
  rect(ctx, 444, 488, 3, 2, '#15803d');
  rect(ctx, 464, 487, 7, 7, '#292524');
  rect(ctx, 465, 488, 5, 5, '#fef3c7');
  rect(ctx, 466, 488, 3, 2, '#4ade80');

  if (hovered) {
    drawPixelGlow(ctx, sx + stallW / 2, sy + 64, 96, '#f43f5e', 0.24, 3);
  }
  ctx.restore();
}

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

  drawPixelLine(ctx, x, y, x + Math.round(r * 0.7), y + Math.round(r * 1.15), '#3b1b0a', 5);
  drawPixelLine(ctx, x, y, x + Math.round(r * 0.7), y + Math.round(r * 1.15), '#92400e', 3);

  fillPixelEllipse(ctx, x, y, r + 2, r + 2, '#24110b');
  fillPixelEllipse(ctx, x, y, r, r, baseCol);
  fillPixelEllipse(ctx, x - 2, y - 2, Math.round(r * 0.85), Math.round(r * 0.85), shadeHex(baseCol, 0.14));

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

  for (let i = 0; i < spokes; i++) {
    const a = rotAngle + ((i + 0.5) / spokes) * Math.PI * 2;
    const dx = x + Math.round(Math.cos(a) * (r - 3));
    const dy = y + Math.round(Math.sin(a) * (r - 3));
    rect(ctx, dx - 1, dy - 1, 2, 2, '#fffbeb');
  }

  fillPixelEllipse(ctx, x, y, 5, 5, '#24110b');
  fillPixelEllipse(ctx, x, y, 4, 4, '#fef3c7');
  fillPixelEllipse(ctx, x, y, 2, 2, '#78350f');
}

/** Landmark 3: SE Umbrella Artisan Booth (`umbrellaStall`) */
function drawUmbrellaArtisanStallAt(
  ctx: CanvasRenderingContext2D,
  worldX: number,
  worldY: number,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
): void {
  drawIsoCastShadow(ctx, worldX + 4, worldY + 4, 40, 14, 0.28);

  ctx.save();
  // Map original hi-res anchor (798, 518) onto (worldX, worldY)
  ctx.translate(Math.round(worldX), Math.round(worldY));
  ctx.scale(0.5, 0.5);
  ctx.translate(-798, -518);
  ctx.imageSmoothingEnabled = false;

  const ux = 732;
  const uy = 388;
  const bw = 132;

  drawFieldstoneWall(ctx, ux, uy + 118, bw, 12, '#78716c', '#1c1917', 16, 10, 103, true);
  drawWoodPlanks(ctx, ux + 8, uy + 24, bw - 16, 94, '#5e351e', '#1f0d07', true, 16, 107);
  drawBevelPanel(ctx, ux + 6, uy + 22, 9, 98, '#4a2414', '#1f0d07', 2);
  drawBevelPanel(ctx, ux + bw - 15, uy + 22, 9, 98, '#4a2414', '#1f0d07', 2);
  drawBevelPanel(ctx, ux + 6, uy + 30, bw - 12, 6, '#a16207', '#24110b', 1);
  drawBevelPanel(ctx, ux + 10, uy + 74, bw - 20, 5, '#854d0e', '#24110b', 1);

  drawKawaraRoof(ctx, ux + bw / 2, uy - 6, uy + 26, 40, 74, '#3d3345', '#2e2636', '#17121c', '#fb7185', 111, 10);

  drawHiResWagasaUmbrella(ctx, ux + 34, uy + 52, 21, '#dc2626', '#fca5a5', '#fef3c7', t * 0.55);
  drawHiResWagasaUmbrella(ctx, ux + 72, uy + 44, 19, '#f59e0b', '#fef08a', '#fffbeb', -t * 0.45 + 1.2);
  drawHiResWagasaUmbrella(ctx, ux + 104, uy + 62, 20, '#2563eb', '#93c5fd', '#eff6ff', t * 0.62 + 2.4);

  drawBevelPanel(ctx, ux + 16, uy + 92, 74, 28, '#78350f', '#210e06', 2);
  drawBevelPanel(ctx, ux + 12, uy + 88, 82, 8, '#92400e', '#210e06', 2);
  rect(ctx, ux + 14, uy + 90, 78, 2, '#d97706');

  const jars: readonly [number, string, string][] = [
    [ux + 20, '#dc2626', '#fca5a5'],
    [ux + 34, '#eab308', '#fef08a'],
    [ux + 48, '#2563eb', '#93c5fd'],
  ];
  for (const [jx, jCol, jHi] of jars) {
    drawBevelPanel(ctx, jx, uy + 79, 10, 10, '#78350f', '#210e06', 1);
    rect(ctx, jx + 1, uy + 79, 8, 4, jCol);
    rect(ctx, jx + 2, uy + 79, 4, 2, jHi);
    drawPixelLine(ctx, jx + 5, uy + 79, jx + 8, uy + 72, '#a16207', 2);
  }
  drawBevelPanel(ctx, ux + 64, uy + 81, 20, 8, '#fef3c7', '#451a03', 1);
  hline(ctx, ux + 66, ux + 82, uy + 84, '#d6c5a0');
  hline(ctx, ux + 66, ux + 82, uy + 86, '#d6c5a0');

  const sw = Math.round(Math.sin(t * 2.4) * 2.2);
  rect(ctx, ux + bw - 14, uy + 24, 2, 10, '#24110b');
  drawHiResChochinLantern(ctx, ux + bw - 13 + sw, uy + 34, 12, 16, '#f43f5e', '#fef08a', skyMode, '#fb7185', true);

  if (hovered) {
    drawPixelGlow(ctx, ux + bw / 2, uy + 62, 76, '#fb7185', 0.24, 3);
  }
  ctx.restore();
}

/** Landmark 4: Shrine Ema Wish Pavilion (`emaRack`) */
function drawEmaPrayerRackAt(
  ctx: CanvasRenderingContext2D,
  worldX: number,
  worldY: number,
  t: number,
  skyMode: SkyMode,
  hovered: boolean,
  emaWishElapsedSec: number | null
): void {
  drawIsoCastShadow(ctx, worldX + 4, worldY + 4, 34, 12, 0.28);

  ctx.save();
  // Map original hi-res anchor (952, 516) onto (worldX, worldY)
  ctx.translate(Math.round(worldX), Math.round(worldY));
  ctx.scale(0.5, 0.5);
  ctx.translate(-952, -516);
  ctx.imageSmoothingEnabled = false;

  const cx = 952;
  const baseY = 516;
  const isWishing = emaWishElapsedSec !== null && emaWishElapsedSec >= 0 && emaWishElapsedSec < 2.0;

  drawFieldstoneWall(ctx, cx - 54, baseY - 12, 108, 14, '#7d7574', '#1c1917', 22, 10, 127, true);
  drawBevelPanel(ctx, cx - 56, baseY - 16, 112, 6, '#968f8a', '#1c1917', 1);

  drawBevelPanel(ctx, cx - 46, baseY - 126, 10, 112, '#8c2318', '#240b09', 2);
  drawBevelPanel(ctx, cx + 36, baseY - 126, 10, 112, '#8c2318', '#240b09', 2);
  rect(ctx, cx - 44, baseY - 124, 2, 108, '#dc2626');
  rect(ctx, cx + 38, baseY - 124, 2, 108, '#dc2626');
  drawBevelPanel(ctx, cx - 52, baseY - 124, 104, 8, '#7c2d12', '#240b09', 2);

  for (const ry of [baseY - 100, baseY - 72, baseY - 44]) {
    drawBevelPanel(ctx, cx - 40, ry, 80, 5, '#5c2406', '#210e06', 1);
  }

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

  const wishBoost = isWishing ? 2.4 * (1 - (emaWishElapsedSec ?? 0) / 2.0) : 0;
  for (let row = 0; row < 3; row++) {
    const ry = baseY - 94 + row * 28;
    for (let col = 0; col < 5; col++) {
      const ex = cx - 34 + col * 16;
      const flutter = Math.round(
        Math.sin(t * (3.2 + wishBoost * 2.5) + row * 1.4 + col * 0.9) * (1.4 + wishBoost * 1.6)
      );
      const px0 = ex + flutter;
      rect(ctx, ex + 4, ry - 5, 2, 6, '#ef4444');
      px(ctx, ex + 3, ry - 4, '#dc2626');
      px(ctx, ex + 6, ry - 4, '#dc2626');

      rect(ctx, px0 + 2, ry - 1, 6, 2, '#78350f');
      rect(ctx, px0 + 1, ry, 8, 2, '#78350f');
      rect(ctx, px0 - 1, ry + 2, 12, 14, '#78350f');
      rect(ctx, px0 + 2, ry + 1, 6, 2, '#fef3c7');
      rect(ctx, px0 + 1, ry + 3, 8, 11, '#fef3c7');
      rect(ctx, px0 + 1, ry + 3, 2, 10, '#fffbeb');
      rect(ctx, px0 + 3, ry + 4, 4, 2, '#dc2626');
      rect(ctx, px0 + 2, ry + 8, 6, 1, '#451a03');
      rect(ctx, px0 + 3, ry + 10, 4, 1, '#451a03');
      rect(ctx, px0 + 4, ry + 12, 3, 1, '#78350f');
    }
  }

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
  ctx.restore();
}

/**
 * Landmark 5: Far-East Elevated Sanctuary Grand Vermilion Torii (`lanternParadeGate`)
 * Preserves 100% of Purified vs Corrupted visuals!
 */
function drawLanternParadeToriiGateAt(
  ctx: CanvasRenderingContext2D,
  worldX: number,
  worldY: number,
  t: number,
  skyMode: SkyMode,
  hovered: boolean,
  mapleParadeCleared: boolean
): void {
  drawIsoCastShadow(ctx, worldX + 4, worldY + 4, 62, 20, 0.34);

  ctx.save();
  // Map original hi-res anchor (1144, 518) onto (worldX, worldY)
  ctx.translate(Math.round(worldX), Math.round(worldY));
  ctx.scale(0.5, 0.5);
  ctx.translate(-1144, -518);
  ctx.imageSmoothingEnabled = false;

  const gx = 1144;
  const baseY = 518;

  // Compact 2.5D Oblique Sanctuary Mound behind the carved granite staircase (seamlessly blends with meadow!)
  const moundCol = !mapleParadeCleared
    ? '#251526'
    : skyMode === 'night'
      ? '#23321d'
      : skyMode === 'sunset'
        ? '#4c4c24'
        : '#3d6322';
  const moundHi = shadeHex(moundCol, 0.22);
  fillPixelEllipse(ctx, gx, baseY - 52, 114, 58, '#1b1414');
  fillPixelEllipse(ctx, gx, baseY - 52, 110, 54, moundCol);
  fillPixelEllipse(ctx, gx - 8, baseY - 64, 84, 36, moundHi);

  const hillMossMid = mapleParadeCleared ? '#4d7c3f' : '#1f362e';
  const hillMossDark = shadeHex(hillMossMid, -0.32);
  const hillMossHi = shadeHex(hillMossMid, 0.28);
  for (let i = 0; i < 8; i++) {
    const mx = gx - 84 + Math.floor(hash2d(i, 151) * 168);
    const my = 418 + Math.floor(hash2d(i, 157) * 68);
    drawPixelMossTuft(ctx, mx, my, 14, 5, hillMossDark, hillMossMid, hillMossHi, i * 17 + 5);
  }

  // Secondary inner shrine Torii up the granite steps
  const secBase = mapleParadeCleared ? '#dc2626' : '#4a1118';
  const secBeam = mapleParadeCleared ? '#ef4444' : '#58151c';
  const secOut = mapleParadeCleared ? '#2b090b' : '#140407';
  drawBevelPanel(ctx, gx - 32, 344, 8, 62, secBase, secOut, 1);
  drawBevelPanel(ctx, gx + 24, 344, 8, 62, secBase, secOut, 1);
  drawBevelPanel(ctx, gx - 44, 336, 88, 9, secBeam, secOut, 1);
  drawBevelPanel(ctx, gx - 38, 352, 76, 6, secBase, secOut, 1);

  // Carved Granite Shrine Staircase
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

  for (let st = 7; st >= 0; st--) {
    const sw = 92 - st * 6;
    const sy = baseY - 8 - st * 12;
    const lx = gx - Math.floor(sw / 2);
    const rx = lx + sw;
    const cheekW = 10;

    for (const side of [-1, 1]) {
      const cx0 = side < 0 ? lx - cheekW : rx;
      rect(ctx, cx0 - 1, sy - 3, cheekW + 2, 16, stoneOut);
      rect(ctx, cx0, sy - 2, cheekW, 4, cheekCap);
      rect(ctx, cx0 + 1, sy - 2, cheekW - 2, 1, treadHi);
      rect(ctx, cx0, sy + 2, cheekW, 10, cheekSide);
      rect(ctx, side < 0 ? cx0 + cheekW - 2 : cx0, sy + 2, 2, 10, riserDeep);
      rect(ctx, cx0, sy + 7, cheekW, 1, riserDeep);
    }

    rect(ctx, lx - 1, sy, sw + 2, 13, stoneOut);
    rect(ctx, lx, sy + 1, sw, 4, treadBase);
    rect(ctx, lx + 1, sy + 1, sw - 2, 2, treadHi);
    rect(ctx, lx, sy + 4, sw, 1, treadMid);
    rect(ctx, lx, sy + 5, sw, 7, riserCol);
    rect(ctx, lx, sy + 5, sw, 2, riserDeep);
    rect(ctx, lx + 1, sy + 11, sw - 2, 1, shadeHex(riserCol, -0.18));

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

    if (st % 2 === 0) {
      drawPixelMossTuft(ctx, lx + 6, sy + 9, 10, 4, stairMossDark, stairMossMid, stairMossHi, st * 11 + 3);
    } else {
      drawPixelMossTuft(ctx, rx - 6, sy + 9, 10, 4, stairMossDark, stairMossMid, stairMossHi, st * 11 + 9);
    }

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

  // Granite Guardian Plinth Blocks
  for (const side of [-1, 1]) {
    const px0 = side < 0 ? gx - 62 : gx + 46;
    const py0 = baseY - 14;
    drawBevelPanel(ctx, px0 - 2, py0 + 12, 20, 7, cheekSide, stoneOut, 1);
    drawBevelPanel(ctx, px0, py0, 16, 14, treadBase, stoneOut, 2);
    rect(ctx, px0 + 3, py0 + 4, 10, 6, riserCol);
    rect(ctx, px0 + 4, py0 + 5, 8, 4, cheekSide);
    drawBevelPanel(ctx, px0 - 2, py0 - 4, 20, 5, cheekCap, stoneOut, 1);
    rect(ctx, px0, py0 - 3, 16, 2, treadHi);
    drawPixelMossTuft(ctx, px0 + (side < 0 ? 3 : 13), py0 + 17, 10, 4, stairMossDark, stairMossMid, stairMossHi, side < 0 ? 301 : 307);
    if (side > 0) {
      drawHiResMapleLeaf(ctx, px0 + 6, py0 - 3, '#ea580c', '#fed7aa', 1, 0);
    }
  }

  // Archway Aura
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
    drawPixelGlow(ctx, gx, 430, 88, '#312e81', 0.42 + 0.08 * Math.sin(t * 1.9), 4);
    drawPixelGlow(ctx, gx, 392, 54, '#991b1b', 0.24 + 0.08 * Math.sin(t * 4.2), 3);
  }

  // Grand Myōjin Torii Gate
  const toriiBase = mapleParadeCleared ? '#dc2626' : '#58151c';
  const toriiHi = mapleParadeCleared ? '#f97316' : '#7c1d27';
  const toriiHi2 = mapleParadeCleared ? '#fca5a5' : '#8c2832';
  const toriiSh = mapleParadeCleared ? '#991b1b' : '#2c0910';
  const toriiOut = mapleParadeCleared ? '#2b090b' : '#140306';

  drawBevelPanel(ctx, gx - 72, baseY - 36, 26, 36, mapleParadeCleared ? '#292524' : '#18151c', '#090707', 2);
  drawBevelPanel(ctx, gx + 46, baseY - 36, 26, 36, mapleParadeCleared ? '#292524' : '#18151c', '#090707', 2);
  rect(ctx, gx - 68, baseY - 32, 6, 28, mapleParadeCleared ? '#57534e' : '#322d3a');
  rect(ctx, gx + 50, baseY - 32, 6, 28, mapleParadeCleared ? '#57534e' : '#322d3a');
  if (mapleParadeCleared) {
    rect(ctx, gx - 72, baseY - 38, 26, 4, '#d97706');
    rect(ctx, gx - 70, baseY - 38, 22, 2, '#fef08a');
    rect(ctx, gx + 46, baseY - 38, 26, 4, '#d97706');
    rect(ctx, gx + 48, baseY - 38, 22, 2, '#fef08a');
  }

  drawBevelPanel(ctx, gx - 68, 268, 19, 218, toriiBase, toriiOut, 2);
  drawBevelPanel(ctx, gx + 49, 268, 19, 218, toriiBase, toriiOut, 2);
  rect(ctx, gx - 63, 272, 4, 210, toriiHi);
  rect(ctx, gx - 63, 272, 2, 210, toriiHi2);
  rect(ctx, gx + 54, 272, 4, 210, toriiHi);
  rect(ctx, gx + 54, 272, 2, 210, toriiHi2);

  if (!mapleParadeCleared) {
    rect(ctx, gx - 54, 274, 4, 208, toriiSh);
    rect(ctx, gx + 63, 274, 4, 208, toriiSh);
    rect(ctx, gx - 65, 344, 13, 3, '#2c0910');
    rect(ctx, gx - 61, 412, 3, 26, '#1c0509');
    rect(ctx, gx + 55, 360, 3, 28, '#1c0509');
    rect(ctx, gx + 52, 434, 12, 3, '#2c0910');
    for (const [tx, ty] of [
      [gx - 66, 378],
      [gx + 52, 388],
    ] as const) {
      rect(ctx, tx - 1, ty - 1, 13, 26, '#291508');
      rect(ctx, tx, ty, 11, 24, '#efe4c6');
      rect(ctx, tx + 1, ty + 1, 9, 22, '#f8efd8');
      rect(ctx, tx + 3, ty + 4, 5, 2, '#b91c1c');
      rect(ctx, tx + 4, ty + 6, 3, 9, '#dc2626');
      rect(ctx, tx + 2, ty + 10, 7, 2, '#b91c1c');
      rect(ctx, tx + 3, ty + 16, 5, 2, '#991b1b');
      rect(ctx, tx + 4, ty + 19, 3, 2, '#dc2626');
    }
  }

  if (mapleParadeCleared) {
    drawBevelPanel(ctx, gx - 70, 272, 23, 8, '#d97706', '#451a03', 1);
    rect(ctx, gx - 68, 273, 19, 3, '#fef08a');
    drawBevelPanel(ctx, gx + 47, 272, 23, 8, '#d97706', '#451a03', 1);
    rect(ctx, gx + 49, 273, 19, 3, '#fef08a');
  } else {
    drawBevelPanel(ctx, gx - 70, 272, 23, 8, '#140f17', '#090707', 1);
    drawBevelPanel(ctx, gx + 47, 272, 23, 8, '#140f17', '#090707', 1);
  }

  drawBevelPanel(ctx, gx - 88, 294, 176, 15, toriiBase, toriiOut, 2);
  rect(ctx, gx - 84, 296, 168, 3, toriiHi2);
  if (!mapleParadeCleared) {
    rect(ctx, gx - 84, 304, 168, 3, toriiSh);
  }
  if (mapleParadeCleared) {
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
    rect(ctx, gx - 3, 279, 6, 4, '#fef08a');
    rect(ctx, gx - 1, 283, 2, 16, '#facc15');
    rect(ctx, gx - 5, 287, 10, 2, '#fef08a');
    rect(ctx, gx - 4, 293, 8, 2, '#fef08a');
    rect(ctx, gx - 6, 299, 12, 2, '#facc15');
  } else {
    rect(ctx, gx - 3, 279, 6, 4, '#f87171');
    rect(ctx, gx - 1, 283, 2, 16, '#dc2626');
    rect(ctx, gx - 5, 287, 10, 2, '#ef4444');
    rect(ctx, gx - 4, 293, 8, 2, '#ef4444');
    rect(ctx, gx - 6, 299, 12, 2, '#b91c1c');
  }

  // Sweeping Curved Upper Kasagi Crossbeam
  const kHalfW = 104;
  for (let dx = -kHalfW; dx <= kHalfW; dx += 2) {
    const u = Math.abs(dx) / kHalfW;
    const lift = Math.round(u * u * 18);
    const topY = 258 - lift;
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
    const redW = u < 0.94 ? 14 : 10;
    rect(ctx, gx + dx, topY + 10, 2, redW, toriiOut);
    rect(ctx, gx + dx, topY + 11, 2, redW - 3, toriiBase);
    rect(ctx, gx + dx, topY + 11, 2, 3, toriiHi);
  }

  // Shimenawa + Shide (Purified) vs Sealing Talismans (Corrupted)
  const ropeSpan = 54;
  if (mapleParadeCleared) {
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
    for (let dx = -ropeSpan; dx <= ropeSpan; dx += 3) {
      const u = dx / ropeSpan;
      const sag = Math.round((1 - u * u) * 15);
      const ry = 310 + sag;
      rect(ctx, gx + dx, ry, 4, 4, '#241815');
      rect(ctx, gx + dx, ry + 1, 3, 2, '#4a3730');
    }
    for (let s = 0; s < 5; s++) {
      const tx = gx - 42 + s * 20;
      const u = (tx - gx) / ropeSpan;
      const ty = 313 + Math.round((1 - u * u) * 15);
      const flutter = Math.round(Math.sin(t * 4.6 + s * 1.25) * 3.2);
      rect(ctx, tx + 3, ty - 2, 2, 4, '#291508');
      const topX = tx + Math.round(flutter * 0.35);
      const botX = tx + flutter;
      rect(ctx, topX - 1, ty + 1, 10, 14, '#362115');
      rect(ctx, topX, ty + 2, 8, 12, '#efe3c2');
      rect(ctx, botX - 1, ty + 14, 10, 13, '#362115');
      rect(ctx, botX, ty + 14, 8, 11, '#e5d3a8');
      rect(ctx, topX + 2, ty + 4, 4, 2, '#b91c1c');
      rect(ctx, topX + 3, ty + 6, 2, 7, '#dc2626');
      rect(ctx, topX + 1, ty + 9, 6, 2, '#dc2626');
      rect(ctx, botX + 2, ty + 16, 4, 2, '#b91c1c');
      rect(ctx, botX + 3, ty + 19, 2, 4, '#991b1b');
    }
  }

  // Twin Guardian Stone Tōrō & Hanging Torii Lanterns
  drawHiResStoneToro(ctx, gx - 88, baseY - 2, 0.92, t, skyMode, 21, !mapleParadeCleared);
  drawHiResStoneToro(ctx, gx + 88, baseY - 2, 0.92, t, skyMode, 37, !mapleParadeCleared);

  for (const side of [-1, 1]) {
    const ax = gx + side * 74;
    const sw = Math.round(Math.sin(t * 2.5 + side) * 2.6);
    rect(ctx, ax - 1, 309, 2, 14, '#1f1621');
    if (mapleParadeCleared) {
      drawHiResChochinLantern(ctx, ax + sw, 323, 15, 20, '#ea580c', '#fef08a', skyMode, '#fbbf24', true);
    } else {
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

  // Spectral Mist + Foxfire Wisps (`鬼火`) vs Purified Golden Sparkles
  if (!mapleParadeCleared) {
    for (let m = 0; m < 10; m++) {
      const drift = Math.sin(t * (0.65 + (m % 3) * 0.22) + m * 1.35) * 18;
      const mx = gx - 96 + m * 22 + drift;
      const my = baseY - 8 - (m % 3) * 11;
      const rx = 28 + (m % 4) * 10;
      const ry = 8 + (m % 2) * 4;
      ctx.save();
      ctx.globalAlpha = m % 2 === 0 ? 0.36 : 0.28;
      fillPixelEllipse(ctx, mx, my, rx, ry, m % 3 === 0 ? '#312e81' : m % 3 === 1 ? '#1e1b4b' : '#4c1d95');
      ctx.restore();
    }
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
      const tipSway = Math.round(Math.sin(t * 7.5 + w.phase) * 1.8);
      fillPixelEllipse(ctx, wx, wy, 5, 6, outerCol);
      fillPixelEllipse(ctx, wx, wy, 3, 4, midCol);
      rect(ctx, wx - 1 + tipSway, wy - 9, 3, 4, outerCol);
      rect(ctx, wx + tipSway, wy - 12, 2, 3, midCol);
      rect(ctx, wx - 1, wy - 1, 2, 3, '#ecfeff');
    }
  } else {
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
        ctx.globalAlpha = pulse;
        rect(ctx, fx - 1, fy - 1, 3, 3, '#fef9c3');
        ctx.restore();
      }
    }
  }

  if (hovered) {
    drawPixelGlow(ctx, gx, 374, 112, mapleParadeCleared ? '#fbbf24' : '#ef4444', 0.24, 3);
  }
  ctx.restore();
}

// ============================================================================
// 6. 72×96 Offscreen-Cached Koi-Density Exclusive Autumn NPCs (Preserved!)
// ============================================================================

const NPC_SPRITE_W = 72;
const NPC_SPRITE_H = 96;
const NPC_WORLD_W = 36;
const NPC_WORLD_H = 48;
const NPC_OUTLINE = '#21130d';

const mapleNpcSpriteCache = new Map<string, HTMLCanvasElement>();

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

function applyPixelOutline(src: HTMLCanvasElement, outlineHex = NPC_OUTLINE): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const sCtx = src.getContext('2d')!;
  const sData = sCtx.getImageData(0, 0, w, h).data;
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
  return out;
}

function createRawSpriteCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const raw = document.createElement('canvas');
  raw.width = NPC_SPRITE_W;
  raw.height = NPC_SPRITE_H;
  const c = raw.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  return [raw, c];
}

function buildFoxMikoSprite(frame: 0 | 1, blink: boolean): HTMLCanvasElement {
  const key = `maple_foxmiko72_f${frame}_${blink ? 'b' : 'o'}`;
  const cached = mapleNpcSpriteCache.get(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const tailSway = frame === 1 ? -2 : 1;
  const wandLift = frame === 1 ? -2 : 0;

  const fur = makeRamp('#e04f1b');
  const cream = makeRamp('#fff7ed');
  const chihaya = makeRamp('#f8fafc');
  const hakama = makeRamp('#dc2626');
  const gold = makeRamp('#f59e0b');

  const ty = 67 + bobY + tailSway;
  fillPixelEllipse(c, cx - 14, 70 + bobY, 10, 6, fur.sh);
  fillPixelEllipse(c, cx - 21, ty - 2, 11, 7, fur.base);
  fillPixelEllipse(c, cx - 19, ty - 6, 8, 4, fur.hi);
  rect(c, cx - 22, ty - 8, 6, 2, fur.hi2);
  fillPixelEllipse(c, cx - 27, ty - 6, 5, 6, cream.base);
  fillPixelEllipse(c, cx - 29, ty - 9, 4, 3, '#ffffff');
  rect(c, cx - 23, ty - 8, 3, 2, cream.base);
  rect(c, cx - 23, ty - 4, 3, 2, cream.sh);

  for (const lx of [cx - 7, cx + 2]) {
    rect(c, lx, 83, 6, 4, '#ffffff');
    rect(c, lx + 1, 86, 4, 1, '#e2e8f0');
    rect(c, lx - 1, 87, 8, 3, '#d6b98c');
    hline(c, lx - 1, lx + 6, 89, '#78350f');
    rect(c, lx + 2, 85, 3, 2, '#dc2626');
  }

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
  rect(c, cx - 5, waistY + 2, 1, hemBot - waistY - 3, hakama.sh2);
  rect(c, cx, waistY + 2, 1, hemBot - waistY - 3, hakama.sh2);
  rect(c, cx + 5, waistY + 2, 1, hemBot - waistY - 3, hakama.sh2);
  rect(c, cx - 4, waistY + 3, 1, hemBot - waistY - 5, hakama.hi);
  rect(c, cx + 1, waistY + 3, 1, hemBot - waistY - 5, hakama.hi);
  rect(c, cx - 10, waistY - 1, 20, 4, hakama.sh);
  hline(c, cx - 9, cx + 8, waistY - 1, hakama.hi2);
  rect(c, cx - 2, waistY, 5, 3, '#ffffff');
  rect(c, cx - 1, waistY + 3, 2, 5, '#fef08a');
  rect(c, cx + 2, waistY + 3, 2, 4, '#ffffff');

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
  drawPixelLine(c, cx - 5, torsoTop, cx + 1, torsoTop + 9, '#dc2626', 2);
  drawPixelLine(c, cx + 5, torsoTop, cx + 1, torsoTop + 8, '#ef4444', 2);
  rect(c, cx - 2, torsoTop + 8, 5, 2, '#facc15');
  rect(c, cx, torsoTop + 10, 2, 3, '#dc2626');

  rect(c, cx - 14, torsoTop + 2, 6, 17, chihaya.base);
  rect(c, cx - 14, torsoTop + 2, 2, 15, '#ffffff');
  rect(c, cx - 14, torsoTop + 17, 6, 2, '#dc2626');
  rect(c, cx - 12, torsoTop + 13, 3, 3, cream.base);

  drawPixelLine(c, cx + 8, torsoTop + 5, cx + 14, torsoTop + 2 + wandLift, chihaya.base, 5);
  rect(c, cx + 9, torsoTop + 5, 6, 10, chihaya.sh);
  hline(c, cx + 9, cx + 14, torsoTop + 14, '#dc2626');
  fillPixelEllipse(c, cx + 16, torsoTop + 2 + wandLift, 3, 2, cream.base);

  const wx = cx + 18;
  const wy = torsoTop - 2 + wandLift;
  rect(c, wx, wy - 6, 2, 18, '#92400e');
  fillPixelEllipse(c, wx + 1, wy - 8, 6, 4, gold.sh);
  fillPixelEllipse(c, wx + 1, wy - 9, 5, 3, gold.base);
  rect(c, wx - 2, wy - 13, 6, 5, gold.hi);
  rect(c, wx - 1, wy - 15, 4, 3, '#fef08a');
  px(c, wx, wy - 13, '#ffffff');
  px(c, wx - 2, wy - 9, '#fef9c3');
  px(c, wx + 3, wy - 9, '#fef9c3');
  rect(c, wx - 3, wy - 4, 2, 11, '#ef4444');
  rect(c, wx + 3, wy - 4, 2, 10, '#ffffff');
  rect(c, wx - 4, wy + 5, 2, 4, '#dc2626');
  rect(c, wx + 4, wy + 4, 2, 4, '#e2e8f0');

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
  hline(c, headCx + 9, headCx + 14, snoutY + 6, '#9f1239');
  px(c, headCx + 8, snoutY + 5, '#9f1239');
  px(c, headCx + 15, snoutY + 5, '#9f1239');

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

  rect(c, headCx - 5, headTop - 3, 10, 4, '#dc2626');
  rect(c, headCx - 4, headTop - 3, 8, 2, '#f87171');
  rect(c, headCx - 1, headTop - 4, 3, 5, '#facc15');
  px(c, headCx, headTop - 3, '#fef9c3');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  mapleNpcSpriteCache.set(key, outlined);
  return outlined;
}

function buildShibaChefSprite(frame: 0 | 1, blink: boolean): HTMLCanvasElement {
  const key = `maple_shibachef72_f${frame}_${blink ? 'b' : 'o'}`;
  const cached = mapleNpcSpriteCache.get(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const flipLift = frame === 1 ? -3 : 1;

  const fur = makeRamp('#df8220');
  const cream = makeRamp('#fff7ed');
  const happi = makeRamp('#dc2626');
  const obi = makeRamp('#1e293b');
  const band = makeRamp('#f8fafc');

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
  drawPixelLine(c, cx - 6, torsoTop, cx, torsoTop + 11, '#ffffff', 3);
  drawPixelLine(c, cx + 6, torsoTop, cx, torsoTop + 11, '#f1f5f9', 3);
  fillPixelEllipse(c, cx, torsoTop + 4, 5, 4, '#ffffff');
  rect(c, cx - 10, torsoTop + 8, 4, 2, '#fde047');
  rect(c, cx + 7, torsoTop + 8, 4, 2, '#fde047');
  rect(c, cx - 13, torsoTop + 15, 26, 5, obi.base);
  hline(c, cx - 12, cx + 11, torsoTop + 15, obi.hi);

  drawPixelLine(c, cx - 11, torsoTop + 5, cx - 17, torsoTop + 3 + flipLift, happi.base, 6);
  rect(c, cx - 17, torsoTop + 2 + flipLift, 3, 5, '#ffffff');
  fillPixelEllipse(c, cx - 20, torsoTop + 3 + flipLift, 4, 3, cream.base);
  drawPixelLine(c, cx - 22, torsoTop + 3 + flipLift, cx - 29, torsoTop - 1 + flipLift, '#94a3b8', 2);
  rect(c, cx - 32, torsoTop - 3 + flipLift, 6, 4, '#cbd5e1');
  rect(c, cx - 32, torsoTop - 7 + flipLift, 7, 4, '#d97706');
  rect(c, cx - 31, torsoTop - 6 + flipLift, 5, 2, '#fde047');

  rect(c, cx + 11, torsoTop + 3, 6, 12, happi.base);
  rect(c, cx + 11, torsoTop + 12, 6, 2, '#ffffff');
  fillPixelEllipse(c, cx + 14, torsoTop + 16, 4, 3, cream.base);

  const headTop = 23 + bobY;
  const headBot = 49 + bobY;
  const headCx = cx;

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

  fillSculptedShape(
    c,
    headCx,
    headTop + 12,
    headBot,
    (t) => Math.max(5, 14.5 * (1 - t * 0.38)),
    cream,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );
  rect(c, headCx - 17, headTop + 14, 4, 4, cream.base);
  rect(c, headCx + 13, headTop + 14, 4, 4, cream.base);
  rect(c, headCx - 2, headTop + 8, 4, 6, cream.base);

  rect(c, headCx - 7, headTop + 7, 3, 2, '#fff7ed');
  rect(c, headCx + 4, headTop + 7, 3, 2, '#fff7ed');

  const eyeY = headTop + 10;
  if (blink || frame === 1) {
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

  rect(c, headCx - 2, headTop + 14, 5, 3, '#1c1917');
  px(c, headCx - 1, headTop + 14, '#71717a');
  rect(c, headCx - 12, headTop + 15, 4, 2, '#fda4af');
  rect(c, headCx + 8, headTop + 15, 4, 2, '#fda4af');
  hline(c, headCx - 4, headCx + 4, headTop + 19, '#573014');
  rect(c, headCx - 2, headTop + 20, 5, 3, '#fb7185');
  rect(c, headCx - 1, headTop + 20, 3, 1, '#fda4af');

  rect(c, headCx - 15, headTop + 2, 30, 5, band.base);
  hline(c, headCx - 14, headCx + 13, headTop + 2, '#ffffff');
  hline(c, headCx - 14, headCx + 13, headTop + 6, band.sh);
  for (let hx = -11; hx <= 11; hx += 6) {
    drawPixelLine(c, headCx + hx, headTop + 2, headCx + hx + 2, headTop + 6, '#cbd5e1', 1);
  }
  rect(c, headCx + 13, headTop + 1, 5, 5, '#ffffff');
  rect(c, headCx + 17, headTop + 3, 4, 4, band.hi);
  rect(c, headCx + 19, headTop + 6, 3, 4, '#dc2626');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  mapleNpcSpriteCache.set(key, outlined);
  return outlined;
}

function buildRaccoonArtisanSprite(frame: 0 | 1, blink: boolean): HTMLCanvasElement {
  const key = `maple_raccoon72_f${frame}_${blink ? 'b' : 'o'}`;
  const cached = mapleNpcSpriteCache.get(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  const cx = 36;
  const bobY = frame === 1 ? -1 : 0;
  const tailSway = frame === 1 ? -2 : 1;
  const brushMove = frame === 1 ? -2 : 1;

  const fur = makeRamp('#857f7a');
  const dark = makeRamp('#27272a');
  const indigo = makeRamp('#1e3a8a');
  const tunic = makeRamp('#f5ebd6');
  const wood = makeRamp('#92400e');

  const ty = 66 + bobY + tailSway;
  fillPixelEllipse(c, cx - 14, 69 + bobY, 10, 6, fur.base);
  fillPixelEllipse(c, cx - 21, ty - 2, 11, 7, fur.base);
  fillPixelEllipse(c, cx - 26, ty - 6, 7, 6, dark.base);
  rect(c, cx - 15, ty - 2, 3, 10, dark.base);
  rect(c, cx - 21, ty - 7, 3, 11, dark.base);
  rect(c, cx - 27, ty - 10, 3, 9, dark.sh2);
  rect(c, cx - 18, ty - 5, 3, 3, fur.hi2);
  rect(c, cx - 24, ty - 8, 3, 3, fur.hi2);

  for (const lx of [cx - 7, cx + 2]) {
    rect(c, lx, 72, 6, 11, indigo.sh);
    rect(c, lx + 1, 72, 2, 10, indigo.base);
    rect(c, lx, 82, 6, 3, '#f8fafc');
    rect(c, lx - 1, 85, 8, 2, wood.base);
    hline(c, lx - 1, lx + 6, 85, wood.hi);
    rect(c, lx, 87, 2, 2, wood.sh2);
    rect(c, lx + 4, 87, 2, 2, wood.sh2);
    rect(c, lx + 2, 83, 2, 2, '#1e3a8a');
  }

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
  drawPixelLine(c, cx - 5, torsoTop, cx + 1, torsoTop + 8, indigo.base, 2);
  drawPixelLine(c, cx + 5, torsoTop, cx + 1, torsoTop + 8, indigo.hi, 2);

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
  rect(c, cx - 10, torsoTop + 14, 20, 3, '#60a5fa');
  hline(c, cx - 9, cx + 8, torsoTop + 14, '#bfdbfe');
  rect(c, cx - 5, torsoTop + 18, 10, 6, indigo.sh2);
  rect(c, cx - 4, torsoTop + 19, 8, 4, indigo.hi);
  rect(c, cx - 2, torsoTop + 16, 2, 3, '#ef4444');

  rect(c, cx - 14, torsoTop + 3, 5, 9, tunic.base);
  rect(c, cx - 14, torsoTop + 11, 5, 4, dark.base);
  fillPixelEllipse(c, cx - 17, torsoTop + 14, 7, 5, wood.base);
  fillPixelEllipse(c, cx - 18, torsoTop + 13, 5, 3, wood.hi);
  rect(c, cx - 21, torsoTop + 12, 3, 2, '#ef4444');
  rect(c, cx - 17, torsoTop + 11, 3, 2, '#facc15');
  rect(c, cx - 14, torsoTop + 13, 2, 2, '#3b82f6');

  drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop + 3 + brushMove, tunic.base, 5);
  fillPixelEllipse(c, cx + 17, torsoTop + 4 + brushMove, 3, 3, dark.base);
  drawPixelLine(c, cx + 18, torsoTop + 4 + brushMove, cx + 25, torsoTop - 4 + brushMove, '#a16207', 2);
  rect(c, cx + 24, torsoTop - 7 + brushMove, 4, 4, '#ef4444');
  px(c, cx + 26, torsoTop - 7 + brushMove, '#fca5a5');

  const headTop = 24 + bobY;
  const headBot = 47 + bobY;
  const headCx = cx + 1;

  fillPixelEllipse(c, headCx - 12, headTop + 1, 5, 5, dark.base);
  fillPixelEllipse(c, headCx - 12, headTop + 1, 3, 3, '#f1f5f9');
  fillPixelEllipse(c, headCx + 10, headTop + 1, 5, 5, dark.base);
  fillPixelEllipse(c, headCx + 10, headTop + 1, 3, 3, '#f1f5f9');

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

  rect(c, headCx - 16, headTop + 11, 7, 5, '#f8fafc');
  rect(c, headCx + 10, headTop + 11, 6, 5, '#f8fafc');
  hline(c, headCx - 10, headCx - 3, headTop + 6, '#f8fafc');
  hline(c, headCx + 3, headCx + 9, headTop + 6, '#f8fafc');

  fillPixelEllipse(c, headCx - 6, headTop + 11, 6, 4, dark.base);
  fillPixelEllipse(c, headCx + 6, headTop + 11, 6, 4, dark.base);
  rect(c, headCx - 3, headTop + 9, 6, 4, dark.sh);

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

  fillPixelEllipse(c, headCx + 2, headTop + 17, 7, 4, '#ffffff');
  rect(c, headCx + 2, headTop + 14, 4, 3, '#18181b');
  px(c, headCx + 3, headTop + 14, '#71717a');
  hline(c, headCx, headCx + 6, headTop + 19, '#573014');
  px(c, headCx + 7, headTop + 18, '#573014');

  rect(c, headCx - 13, headTop + 2, 26, 3, indigo.base);
  hline(c, headCx - 12, headCx + 11, headTop + 2, '#60a5fa');
  rect(c, headCx - 15, headTop + 3, 3, 4, indigo.hi);

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  mapleNpcSpriteCache.set(key, outlined);
  return outlined;
}

function drawCachedShibaChefHiRes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  t: number
): void {
  if (typeof document === 'undefined') return;
  const frame: 0 | 1 = Math.floor(t * 2.1) % 2 === 0 ? 0 : 1;
  const blink = ((t * 1000 + 800) % 3700) > 3540;
  const sprite = buildShibaChefSprite(frame, blink);
  ctx.drawImage(
    sprite,
    Math.round(cx - NPC_SPRITE_W / 2),
    Math.round(footY - NPC_SPRITE_H + 6),
    NPC_SPRITE_W,
    NPC_SPRITE_H
  );
}

/** NPC #1: 赤狐巫女「绯樱」 (🦊) — 72×96 Offscreen-Cached Koi-Density Sprite */
export function drawNPC_FoxMiko(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  skyMode: SkyMode
): void {
  if (typeof document === 'undefined') return;
  const frame: 0 | 1 = Math.floor(t * 1.7) % 2 === 0 ? 0 : 1;
  const blink = ((t * 1000 + 2100) % 3900) > 3740;
  const sprite = buildFoxMikoSprite(frame, blink);
  const drawX = Math.round(x);
  const drawY = Math.round(y);

  ctx.fillStyle = 'rgba(20, 10, 12, 0.30)';
  ctx.fillRect(drawX - 10, drawY - 2, 20, 4);
  ctx.fillRect(drawX - 8, drawY - 3, 16, 6);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    sprite,
    Math.round(drawX - NPC_WORLD_W / 2),
    Math.round(drawY - NPC_WORLD_H + 3),
    NPC_WORLD_W,
    NPC_WORLD_H
  );
  ctx.restore();

  beginHiRes(ctx);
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
  endHiRes(ctx);
}

/** NPC #3: 浣熊纸伞匠「油纸君」 (🦝) — 72×96 Offscreen-Cached Koi-Density Sprite */
export function drawNPC_RaccoonArtisan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number
): void {
  if (typeof document === 'undefined') return;
  const frame: 0 | 1 = Math.floor(t * 2.0 + 0.5) % 2 === 0 ? 0 : 1;
  const blink = ((t * 1000 + 1350) % 3650) > 3490;
  const sprite = buildRaccoonArtisanSprite(frame, blink);
  const drawX = Math.round(x);
  const drawY = Math.round(y);

  ctx.fillStyle = 'rgba(20, 10, 12, 0.28)';
  ctx.fillRect(drawX - 10, drawY - 2, 20, 4);
  ctx.fillRect(drawX - 8, drawY - 3, 16, 6);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(drawX + NPC_WORLD_W / 2), Math.round(drawY - NPC_WORLD_H + 3));
  ctx.scale(-1, 1);
  ctx.drawImage(sprite, 0, 0, NPC_WORLD_W, NPC_WORLD_H);
  ctx.restore();
}

// ============================================================================
// 7. Preserved Interactive Prop Exports (Updated to 2.5D World Anchors)
// ============================================================================

/** Front balustrade of the 2.5D Diagonal Carved Stone & Vermilion Arch Bridge */
export function drawMapleBridgeFrontRail(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode
): void {
  drawIsoArchBridgeFront(ctx, MAPLE_BRIDGE_SPEC, skyMode, t * 1000);
}

/** Cozy beveled cedar stool with quilted crimson zabuton cushion */
export function drawMapleTaiyakiStool(
  ctx: CanvasRenderingContext2D,
  highlighted: boolean,
  worldX = MAPLE_TAIYAKI_STOOL_POS.x,
  worldY = MAPLE_TAIYAKI_STOOL_POS.y
): void {
  beginHiRes(ctx);
  const cx = Math.round(worldX * 2);
  const y = Math.round(worldY * 2);
  ctx.save();
  ctx.globalAlpha = 0.28;
  fillPixelEllipse(ctx, cx, y + 7, 15, 4, '#1a0a0c');
  ctx.restore();

  drawBevelPanel(ctx, cx - 12, y - 2, 5, 12, '#6e3b1b', '#210e06', 1);
  drawBevelPanel(ctx, cx + 7, y - 2, 5, 12, '#6e3b1b', '#210e06', 1);
  rect(ctx, cx - 8, y + 3, 16, 3, '#4a2410');
  drawBevelPanel(ctx, cx - 15, y - 7, 30, 7, '#92400e', highlighted ? '#fef08a' : '#210e06', 2);
  drawBevelPanel(ctx, cx - 12, y - 11, 24, 6, '#dc2626', '#2b090b', 1);
  rect(ctx, cx - 10, y - 10, 18, 2, '#fca5a5');
  px(ctx, cx - 12, y - 6, '#facc15');
  px(ctx, cx + 11, y - 6, '#facc15');
  endHiRes(ctx);
}

/** Carved 2.5D park viewing bench in SE Village Square */
export function drawMapleViewingBench(
  ctx: CanvasRenderingContext2D,
  highlighted: boolean,
  worldX = MAPLE_BENCH_POS.x,
  worldY = MAPLE_BENCH_POS.y
): void {
  drawIsoCarvedBench(ctx, worldX, worldY);
  if (highlighted) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    fillIsoEllipse(ctx, worldX, worldY - 6, 22, 10, '#fde047');
    ctx.restore();
  }
}

export const drawMapleTeaStool = drawMapleTaiyakiStool;
export const drawMapleBench = drawMapleViewingBench;

// ============================================================================
// 8. Foreground Drifting Maple Leaves, Floating Sky Lanterns & Fireflies
// ============================================================================

function drawWorldSkyLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
  phase: number,
  skyMode: SkyMode
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const w = Math.max(5, Math.round(8 * scale));
  const h = Math.max(7, Math.round(11 * scale));
  const hw = Math.floor(w / 2);
  const flick = 0.8 + 0.2 * Math.sin(t * 4.5 + phase);
  const alpha = skyMode === 'night' ? 0.92 : skyMode === 'sunset' ? 0.78 : 0.45;

  ctx.save();
  ctx.globalAlpha = alpha * 0.28 * flick;
  fillIsoEllipse(ctx, ix, iy, Math.round(w * 1.9), Math.round(h * 1.4), '#fbbf24');
  ctx.globalAlpha = alpha;
  rect(ctx, ix - hw, iy - Math.floor(h / 2), w, h, '#9a3412');
  rect(ctx, ix - hw + 1, iy - Math.floor(h / 2) + 1, Math.max(2, w - 2), Math.max(3, h - 2), '#fb923c');
  rect(ctx, ix - Math.max(1, hw - 2), iy - Math.floor(h / 2) + 2, Math.max(2, w - 4), Math.max(2, h - 4), '#fef08a');
  px(ctx, ix, iy + 1, '#ffffff');
  ctx.restore();
}

export function renderMapleForegroundParticles(
  ctx: CanvasRenderingContext2D,
  timeMs: number,
  skyMode: SkyMode,
  burstLeaves?: readonly MapleBurstLeaf[],
  camX = 0,
  camY = 0,
  mapleParadeCleared = false
): void {
  const t = timeMs / 1000;
  const viewLeft = camX - 40;
  const viewRight = camX + MAPLE_W + 40;
  const viewTop = camY - 40;
  const viewBottom = camY + MAPLE_H + 40;

  // 1. Drifting crimson, scarlet & golden 5-lobe maple leaves across the 1280×840 world
  const fgPairs: readonly [string, string][] = [
    ['#dc2626', '#fca5a5'],
    ['#ea580c', '#fdba74'],
    ['#f59e0b', '#fef08a'],
    ['#b91c1c', '#f87171'],
  ];
  beginHiRes(ctx);
  for (let i = 0; i < 52; i++) {
    const wx = ((hash2d(i, 607) * MAPLE_WORLD_W - t * 18 + Math.sin(t * 2.0 + i * 1.7) * 20) % MAPLE_WORLD_W + MAPLE_WORLD_W) % MAPLE_WORLD_W;
    const wy = ((hash2d(i, 619) * MAPLE_WORLD_H + t * (14 + hash2d(i, 613) * 14)) % MAPLE_WORLD_H + MAPLE_WORLD_H) % MAPLE_WORLD_H;
    if (wx < viewLeft || wx > viewRight || wy < viewTop || wy > viewBottom) continue;
    const tilt = Math.sin(t * 3.8 + i * 2.2);
    const [col, hi] = fgPairs[i % fgPairs.length]!;
    drawHiResMapleLeaf(ctx, wx * 2, wy * 2, col, hi, i % 3 === 0 ? 1.4 : 1, tilt);
  }

  // 2. Interactive 24-leaf tree-shake maple leaf burst shower
  if (burstLeaves && burstLeaves.length > 0) {
    for (const lf of burstLeaves) {
      const p = Math.min(1, lf.life / lf.maxLife);
      const alpha = Math.max(0, 1 - p * p);
      ctx.save();
      ctx.globalAlpha = alpha;
      const tilt = Math.sin(t * 5.2 + lf.phase);
      drawHiResMapleLeaf(ctx, lf.x * 2, lf.y * 2, lf.color, lf.hiColor, Math.max(1, lf.size), tilt);
      ctx.restore();
    }
  }
  endHiRes(ctx);

  // 3. Gently rising warm floating sky lanterns (extra luminous at dusk/night or when sanctuary purified)
  const skyLanternCount = skyMode === 'night' ? 14 : skyMode === 'sunset' ? 10 : mapleParadeCleared ? 6 : 4;
  for (let l = 0; l < skyLanternCount; l++) {
    const lx =
      ((hash2d(l, 733) * MAPLE_WORLD_W + Math.sin(t * 0.45 + l * 1.9) * 28) % MAPLE_WORLD_W + MAPLE_WORLD_W) %
      MAPLE_WORLD_W;
    const ly =
      ((hash2d(l, 743) * MAPLE_WORLD_H - t * (10 + (l % 3) * 3)) % MAPLE_WORLD_H + MAPLE_WORLD_H) %
      MAPLE_WORLD_H;
    if (lx < viewLeft || lx > viewRight || ly < viewTop || ly > viewBottom) continue;
    drawWorldSkyLantern(ctx, lx, ly, 0.78 + (l % 3) * 0.16, t, l * 1.3, skyMode);
  }

  // 4. Warm amber fireflies & lantern motes hovering above creek & plazas
  const moteCount = skyMode === 'night' ? 38 : skyMode === 'sunset' ? 24 : 14;
  for (let m = 0; m < moteCount; m++) {
    const mx =
      ((hash2d(m, 701) * MAPLE_WORLD_W + Math.sin(t * 0.8 + m * 2.1) * 18) % MAPLE_WORLD_W + MAPLE_WORLD_W) %
      MAPLE_WORLD_W;
    const my =
      ((hash2d(m, 709) * MAPLE_WORLD_H - t * 6) % MAPLE_WORLD_H + MAPLE_WORLD_H) %
      MAPLE_WORLD_H;
    if (mx < viewLeft || mx > viewRight || my < viewTop || my > viewBottom) continue;
    const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * 3.6 + m * 2.5));
    const col = m % 3 === 0 ? '#fef08a' : m % 3 === 1 ? '#fb923c' : '#fdba74';
    ctx.save();
    ctx.globalAlpha = tw * 0.86;
    rect(ctx, mx, my, 2, 2, col);
    if (m % 5 === 0 && tw > 0.74) {
      rect(ctx, mx - 2, my, 6, 1, col);
      rect(ctx, mx, my - 2, 1, 6, col);
    }
    ctx.restore();
  }
}

// ============================================================================
// 9. Static World Prop Lists (Hero Trees, Bamboo Groves, Lanterns, Koi, Lotuses)
// ============================================================================

const HERO_TREES: readonly {
  x: number;
  y: number;
  species: IsoTreeSpecies;
  scale: number;
  seed: number;
}[] = [
  // NW Grove & Shrine Framing
  { x: 140, y: 148, species: 'jade_pine', scale: 1.05, seed: 11 },
  { x: 270, y: 290, species: 'jade_pine', scale: 1.15, seed: 12 },
  { x: 365, y: 158, species: 'crimson_maple', scale: 1.02, seed: 13 },
  // North-Center & Waterfall Basin Framing
  { x: 515, y: 255, species: 'crimson_maple', scale: 1.12, seed: 14 },
  { x: 635, y: 152, species: 'golden_ginkgo', scale: 1.04, seed: 15 },
  { x: 748, y: 275, species: 'golden_ginkgo', scale: 1.06, seed: 16 },
  { x: 1070, y: 265, species: 'golden_ginkgo', scale: 1.24, seed: 17 },
  { x: 1185, y: 275, species: 'jade_pine', scale: 1.12, seed: 18 },
  // Central Bridge Flank & West Lane
  { x: 105, y: 485, species: 'crimson_maple', scale: 1.02, seed: 19 },
  { x: 465, y: 555, species: 'crimson_maple', scale: 1.22, seed: 20 },
  // SW Tea House & Creek Bend
  { x: 170, y: 640, species: 'crimson_maple', scale: 1.1, seed: 21 },
  { x: 225, y: 755, species: 'golden_ginkgo', scale: 0.98, seed: 22 },
  // SE Village Square & Far-East Sanctuary
  { x: 780, y: 725, species: 'golden_ginkgo', scale: 1.14, seed: 23 },
  { x: 985, y: 765, species: 'crimson_maple', scale: 1.06, seed: 24 },
  { x: 1170, y: 625, species: 'crimson_maple', scale: 1.18, seed: 25 },
  { x: 1228, y: 495, species: 'crimson_maple', scale: 1.04, seed: 26 },
];

const BAMBOO_GROVES: readonly { x: number; y: number; stalks: number; h: number; seed: number }[] = [
  { x: 108, y: 222, stalks: 7, h: 66, seed: 31 },
  { x: 132, y: 284, stalks: 6, h: 58, seed: 32 },
  { x: 208, y: 188, stalks: 5, h: 54, seed: 33 },
  { x: 814, y: 192, stalks: 5, h: 52, seed: 34 },
  { x: 1034, y: 196, stalks: 5, h: 52, seed: 35 },
  { x: 1236, y: 362, stalks: 6, h: 60, seed: 36 },
];

const STONE_TORO_SPOTS: readonly { x: number; y: number; scale: number }[] = [
  { x: 505, y: 356, scale: 0.92 },  // Bridge NW approach
  { x: 732, y: 514, scale: 0.94 },  // Bridge SE approach
  { x: 804, y: 468, scale: 0.88 },  // Waterfall trail lantern
  { x: 328, y: 434, scale: 0.9 },   // Station plaza lantern
  { x: 418, y: 632, scale: 0.9 },   // Taiyaki riverside lantern
  { x: 1062, y: 432, scale: 0.9 },  // Sanctuary entrance lantern
];

const HANGING_LAMP_SPOTS: readonly { x: number; y: number }[] = [
  { x: 1140, y: 720 },
  { x: 885, y: 682 },
];

const LOTUS_SPOTS: readonly { x: number; y: number; seed: number; withFlower: boolean }[] = [
  { x: 846, y: 256, seed: 1, withFlower: true },
  { x: 970, y: 268, seed: 2, withFlower: true },
  { x: 938, y: 222, seed: 3, withFlower: false },
  { x: 774, y: 344, seed: 4, withFlower: true },
  { x: 512, y: 576, seed: 5, withFlower: true },
  { x: 368, y: 716, seed: 6, withFlower: true },
  { x: 235, y: 778, seed: 7, withFlower: false },
];

const KOI_SWIMMERS: readonly {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  speed: number;
  phase: number;
  body: string;
  spot: string;
  fin: string;
}[] = [
  { cx: 888, cy: 234, rx: 32, ry: 12, speed: 0.55, phase: 0.2, body: '#f97316', spot: '#fff7ed', fin: '#fdba74' },
  { cx: 954, cy: 250, rx: 28, ry: 10, speed: -0.48, phase: 2.1, body: '#ef4444', spot: '#fef08a', fin: '#fca5a5' },
  { cx: 742, cy: 356, rx: 24, ry: 12, speed: 0.62, phase: 1.0, body: '#f59e0b', spot: '#ffffff', fin: '#fde047' },
  { cx: 556, cy: 522, rx: 22, ry: 14, speed: -0.52, phase: 3.4, body: '#ea580c', spot: '#fffbeb', fin: '#fdba74' },
  { cx: 472, cy: 626, rx: 24, ry: 14, speed: 0.58, phase: 4.7, body: '#dc2626', spot: '#fef3c7', fin: '#fca5a5' },
  { cx: 312, cy: 748, rx: 28, ry: 10, speed: -0.5, phase: 5.5, body: '#fb923c', spot: '#ffffff', fin: '#fde047' },
];

// ============================================================================
// 10. Main 2.5D Oblique Seamless World Scene Renderer
// ============================================================================

export interface RenderMapleSceneParams {
  timeMs: number;
  skyMode: SkyMode;
  hoveredId: string | null;
  emaWishElapsedSec: number | null;
  mapleParadeCleared?: boolean;
  /** Camera top-left in 1280×840 world coordinates */
  camX?: number;
  camY?: number;
  /** Additional Y-sorted actors (Player, Pet, etc.) merged natively into world depth sort */
  extraItems?: readonly IsoRenderItem[];
  /** Currently active prop id (e.g. 'taiyakiStall' or 'mapleBench') for subtle highlight */
  activePropId?: string | null;
  /** Tree-shake burst maple leaves */
  burstLeaves?: readonly MapleBurstLeaf[];
  /** Optional world-space VFX hook rendered above particles before viewport lighting pass */
  onRenderWorldVfx?: (ctx: CanvasRenderingContext2D) => void;
}

export function renderMapleTownScene(
  ctx: CanvasRenderingContext2D,
  params: RenderMapleSceneParams
): void {
  const { timeMs, skyMode, hoveredId, emaWishElapsedSec } = params;
  const mapleParadeCleared = Boolean(params.mapleParadeCleared);
  const activePropId = params.activePropId ?? null;
  const t = timeMs / 1000;
  const camX = Math.round(params.camX ?? Math.max(0, MAPLE_SPAWN.x - MAPLE_W * 0.5));
  const camY = Math.round(params.camY ?? Math.max(0, MAPLE_SPAWN.y - MAPLE_H * 0.5));
  const pal = getIsoPalette(skyMode, 'autumn');

  // Frustum bounds for fast culling of offscreen entities
  const cullLeft = camX - 160;
  const cullRight = camX + MAPLE_W + 160;
  const cullTop = camY - 180;
  const cullBottom = camY + MAPLE_H + 180;
  const inView = (x: number, y: number): boolean =>
    x >= cullLeft && x <= cullRight && y >= cullTop && y <= cullBottom;

  // --- WORLD-SPACE PASS (translated by -camX, -camY) ---
  ctx.save();
  ctx.translate(-camX, -camY);

  // 1. Blit offscreen cached 1280×840 static meadow, creek bed, stone embankments, ochre roads & flagstones
  if (typeof document !== 'undefined') {
    const ground = getMapleGroundCache(skyMode, mapleParadeCleared);
    ctx.drawImage(ground, 0, 0);
  }

  // 2. Animated Jade Creek Sparkles, Swimming Pixel Koi Fish & Floating Pink Lotuses
  drawIsoJadeCreekAnimated(ctx, MAPLE_CREEK_POINTS, 38, pal, timeMs, 7);

  beginHiRes(ctx);
  for (const koi of KOI_SWIMMERS) {
    const ang = t * koi.speed + koi.phase;
    const kx = koi.cx + Math.cos(ang) * koi.rx;
    const ky = koi.cy + Math.sin(ang) * koi.ry;
    if (!inView(kx, ky)) continue;
    const vx = -Math.sin(ang) * koi.speed * koi.rx;
    const tailWag = Math.sin(t * 7.2 + koi.phase) * 2.2;
    drawHiResKoiFish(ctx, kx * 2, ky * 2, vx >= 0, tailWag, koi.body, koi.spot, koi.fin);
  }
  endHiRes(ctx);

  for (const lt of LOTUS_SPOTS) {
    if (!inView(lt.x, lt.y)) continue;
    drawIsoLotusCluster(ctx, lt.x, lt.y, timeMs, lt.seed, lt.withFlower);
  }

  // 3. Dramatic NE Plunging Cliff Waterfall pouring into the Emerald Basin
  if (inView(938, 130)) {
    drawIsoWaterfallCascade(ctx, 882, 42, 112, 158, pal, timeMs, 'autumn', skyMode);
  }

  // 4. Diagonal Carved Stone & Vermilion-Railing Arch Bridge — BACK HALF (under actors!)
  drawIsoArchBridgeBack(ctx, MAPLE_BRIDGE_SPEC, skyMode, timeMs);

  // 5. True 2.5D Y-Sorted Depth Render Queue
  const queue: IsoRenderItem[] = [];

  // Mossy Taihu Scholar-Rock & Mini-Lantern Islet inside Waterfall Plunge Pool
  if (inView(895, 275)) {
    queue.push({
      sortY: 280,
      draw: (c) => drawIsoWaterfallIslet(c, 895, 275, pal, skyMode, timeMs, 'autumn'),
    });
  }

  // NW Roadside Curved-Eave Stone Shrine (170, 240)
  if (inView(170, 240)) {
    queue.push({
      sortY: 248,
      draw: (c) => {
        drawIsoRoadsideShrine(c, 170, 240, skyMode, timeMs);
        if (hoveredId === 'roadsideShrine') {
          c.save();
          c.globalAlpha = 0.24;
          fillIsoEllipse(c, 170, 224, 28, 22, '#fde047');
          c.restore();
        }
      },
    });
  }

  // Bamboo Groves
  for (const bg of BAMBOO_GROVES) {
    if (!inView(bg.x, bg.y)) continue;
    queue.push({
      sortY: bg.y,
      draw: (c) => drawIsoBambooGrove(c, bg.x, bg.y, bg.stalks, bg.h, timeMs, bg.seed, skyMode),
    });
  }

  // Hero Trees (Crimson Maples, Golden Ginkgos, Jade Mountain Pines)
  for (const tr of HERO_TREES) {
    if (!inView(tr.x, tr.y)) continue;
    queue.push({
      sortY: tr.y,
      draw: (c) => drawIsoHeroTree(c, tr.x, tr.y, tr.species, tr.scale, tr.seed, skyMode),
    });
  }

  // Ancient Alley Station (230, 430)
  if (inView(230, 430)) {
    queue.push({
      sortY: 430,
      draw: (c) => drawMapleStationAt(c, 230, 430, t, skyMode, hoveredId === 'mapleStation'),
    });
  }

  // Ema Wish Pavilion (990, 440)
  if (inView(990, 440)) {
    queue.push({
      sortY: 440,
      draw: (c) =>
        drawEmaPrayerRackAt(c, 990, 440, t, skyMode, hoveredId === 'emaRack', emaWishElapsedSec),
    });
  }

  // Far-East Grand Vermilion Torii Sanctuary (1165, 440)
  if (inView(1165, 440)) {
    queue.push({
      sortY: 436,
      draw: (c) =>
        drawLanternParadeToriiGateAt(
          c,
          1165,
          440,
          t,
          skyMode,
          hoveredId === 'lanternParadeGate',
          mapleParadeCleared
        ),
    });
  }

  // Diagonal Arch Bridge FRONT Vermilion Balustrade (sortY = 472 -> actors on bridge stand behind front rail!)
  queue.push({
    sortY: MAPLE_BRIDGE_FRONT_SORT_Y,
    draw: (c) => drawIsoArchBridgeFront(c, MAPLE_BRIDGE_SPEC, skyMode, timeMs),
  });

  // Exclusive NPC #1: Fox Miko 「绯樱」 (1092, 468)
  if (inView(MAPLE_FOX_MIKO_POS.x, MAPLE_FOX_MIKO_POS.y)) {
    queue.push({
      sortY: MAPLE_FOX_MIKO_POS.y,
      draw: (c) => drawNPC_FoxMiko(c, MAPLE_FOX_MIKO_POS.x, MAPLE_FOX_MIKO_POS.y, t, skyMode),
    });
  }

  // SE Umbrella Artisan Stall (860, 554)
  if (inView(860, 554)) {
    queue.push({
      sortY: 554,
      draw: (c) => drawUmbrellaArtisanStallAt(c, 860, 554, t, skyMode, hoveredId === 'umbrellaStall'),
    });
  }

  // Exclusive NPC #3: Raccoon Artisan 「油纸君」 (902, 562)
  if (inView(MAPLE_RACCOON_POS.x, MAPLE_RACCOON_POS.y)) {
    queue.push({
      sortY: MAPLE_RACCOON_POS.y,
      draw: (c) => drawNPC_RaccoonArtisan(c, MAPLE_RACCOON_POS.x, MAPLE_RACCOON_POS.y, t),
    });
  }

  // SE Carved Park Bench (980, 610)
  if (inView(MAPLE_BENCH_POS.x, MAPLE_BENCH_POS.y)) {
    queue.push({
      sortY: MAPLE_BENCH_POS.y,
      draw: (c) =>
        drawMapleViewingBench(
          c,
          hoveredId === 'mapleBench' || activePropId === 'mapleBench',
          MAPLE_BENCH_POS.x,
          MAPLE_BENCH_POS.y
        ),
    });
  }

  // SE Angled Wooden Town Notice Board (1065, 620)
  if (inView(1065, 620)) {
    queue.push({
      sortY: 620,
      draw: (c) => {
        drawIsoNoticeBoard(c, 1065, 620);
        if (hoveredId === 'noticeBoard') {
          c.save();
          c.globalAlpha = 0.24;
          fillIsoEllipse(c, 1065, 606, 24, 16, '#fdba74');
          c.restore();
        }
      },
    });
  }

  // SW Taiyaki Tea House (310, 618) & Cedar Stool (342, 634)
  if (inView(310, 618)) {
    queue.push({
      sortY: 618,
      draw: (c) => drawTaiyakiMatchaStallAt(c, 310, 618, t, skyMode, hoveredId === 'taiyakiStall'),
    });
  }
  if (inView(MAPLE_TAIYAKI_STOOL_POS.x, MAPLE_TAIYAKI_STOOL_POS.y)) {
    queue.push({
      sortY: MAPLE_TAIYAKI_STOOL_POS.y,
      draw: (c) =>
        drawMapleTaiyakiStool(
          c,
          hoveredId === 'taiyakiStall' || activePropId === 'taiyakiStall',
          MAPLE_TAIYAKI_STOOL_POS.x,
          MAPLE_TAIYAKI_STOOL_POS.y
        ),
    });
  }

  // Carved Stone Tōrō Lanterns
  for (const lt of STONE_TORO_SPOTS) {
    if (!inView(lt.x, lt.y)) continue;
    queue.push({
      sortY: lt.y,
      draw: (c) => drawIsoStoneToro(c, lt.x, lt.y, skyMode, timeMs, lt.scale),
    });
  }

  // Hanging Timber Lantern Posts
  for (const hp of HANGING_LAMP_SPOTS) {
    if (!inView(hp.x, hp.y)) continue;
    queue.push({
      sortY: hp.y,
      draw: (c) => drawIsoHangingLampPost(c, hp.x, hp.y, skyMode, timeMs),
    });
  }

  // Merge Player, Pet & any dynamic actors into true 2.5D depth sort!
  if (params.extraItems) {
    for (const item of params.extraItems) {
      queue.push(item);
    }
  }

  queue.sort((a, b) => a.sortY - b.sortY);
  for (const item of queue) {
    item.draw(ctx);
  }

  // 6. Foreground World-Space Autumn Leaves, Tree-Shake Shower, Sky Lanterns & Fireflies
  renderMapleForegroundParticles(
    ctx,
    timeMs,
    skyMode,
    params.burstLeaves,
    camX,
    camY,
    mapleParadeCleared
  );

  // 7. World-Space Interaction VFX (spark bursts, bell waves, feedback pills)
  params.onRenderWorldVfx?.(ctx);

  ctx.restore();

  // --- VIEWPORT-SPACE PIXELCORE 2D LIGHTING POST-PASS (640×360) ---
  const isDay = skyMode === 'day';
  const isSunset = skyMode === 'sunset';
  const poolScale = isDay ? 0.22 : isSunset ? 0.76 : 1.0;
  const shaftRgb = isDay ? '255, 226, 156' : isSunset ? '255, 162, 92' : '168, 206, 255';

  // Project all world lantern pools into viewport space
  const worldPools: Array<{
    wx: number;
    wy: number;
    radius: number;
    rgb: string;
    intensity: number;
    aspect: number;
    flicker?: number;
    seed: number;
  }> = [
    // Diagonal Arch Bridge end lantern posts
    { wx: 520, wy: 382, radius: 52, rgb: '255, 164, 82', intensity: 0.34 * poolScale, aspect: 0.72, flicker: 0.07, seed: 501 },
    { wx: 702, wy: 488, radius: 52, rgb: '255, 164, 82', intensity: 0.34 * poolScale, aspect: 0.72, flicker: 0.07, seed: 502 },
    // Roadside Shrine candle & Waterfall Islet mini lantern
    { wx: 170, wy: 230, radius: 42, rgb: '255, 206, 112', intensity: 0.26 * poolScale, aspect: 0.72, flicker: 0.08, seed: 503 },
    { wx: 910, wy: 266, radius: 38, rgb: '255, 212, 128', intensity: 0.24 * poolScale, aspect: 0.68, flicker: 0.06, seed: 504 },
    // Ancient Alley Station, Taiyaki Tea House, Umbrella Stall & Ema Pavilion
    { wx: 235, wy: 394, radius: 60, rgb: '255, 190, 96', intensity: 0.28 * poolScale, aspect: 0.74, flicker: 0.05, seed: 505 },
    { wx: 310, wy: 578, radius: 66, rgb: '255, 186, 92', intensity: 0.34 * poolScale, aspect: 0.74, flicker: 0.06, seed: 506 },
    { wx: 862, wy: 524, radius: 54, rgb: '255, 174, 96', intensity: 0.28 * poolScale, aspect: 0.74, flicker: 0.05, seed: 507 },
    { wx: 990, wy: 404, radius: 48, rgb: '255, 202, 112', intensity: 0.24 * poolScale, aspect: 0.76, flicker: 0.05, seed: 508 },
    // Hanging Lantern Posts
    { wx: 1156, wy: 694, radius: 54, rgb: '255, 198, 96', intensity: 0.36 * poolScale, aspect: 0.72, flicker: 0.07, seed: 509 },
    { wx: 901, wy: 656, radius: 52, rgb: '255, 198, 96', intensity: 0.34 * poolScale, aspect: 0.72, flicker: 0.07, seed: 510 },
    // Grand Torii Sanctuary: purified golden radiance vs corrupted blood-red & emerald foxfire glow!
    mapleParadeCleared
      ? { wx: 1165, wy: 382, radius: 82, rgb: '255, 204, 112', intensity: 0.38 * Math.max(0.35, poolScale), aspect: 0.78, flicker: 0.06, seed: 511 }
      : { wx: 1165, wy: 382, radius: 74, rgb: '239, 68, 68', intensity: 0.34 * Math.max(0.45, poolScale), aspect: 0.78, flicker: 0.16, seed: 511 },
    ...(!mapleParadeCleared
      ? [{ wx: 1165, wy: 428, radius: 58, rgb: '72, 224, 186', intensity: 0.18 * Math.max(0.42, poolScale), aspect: 0.45, flicker: 0.14, seed: 512 }]
      : []),
    // Stone Tōrō Garden Lanterns
    ...STONE_TORO_SPOTS.map((s, idx) => ({
      wx: s.x,
      wy: s.y - 22,
      radius: 40,
      rgb: '255, 196, 102',
      intensity: 0.26 * poolScale,
      aspect: 0.68,
      flicker: 0.07,
      seed: 520 + idx,
    })),
  ];

  const visiblePools: NonNullable<PixelcoreLightingPreset['pools']> = [];
  for (const p of worldPools) {
    const sx = p.wx - camX;
    const sy = p.wy - camY;
    if (sx < -p.radius || sx > MAPLE_W + p.radius || sy < -p.radius || sy > MAPLE_H + p.radius) {
      continue;
    }
    visiblePools.push({
      x: sx,
      y: sy,
      radius: p.radius,
      rgb: p.rgb,
      intensity: p.intensity,
      aspect: p.aspect,
      flicker: p.flicker,
      seed: p.seed,
    });
  }

  const mapleLighting: PixelcoreLightingPreset = {
    ambientRgb: isSunset ? '48, 18, 34' : '14, 14, 36',
    ambientAlpha: isDay ? 0 : isSunset ? 0.08 : 0.16,
    edgeVignetteAlpha: isDay ? 0.03 : isSunset ? 0.09 : 0.15,
    gradeRgb: isSunset ? '255, 152, 86' : undefined,
    gradeAlpha: isSunset ? 0.05 : 0,
    shafts: [
      {
        x: 96,
        y: 0,
        width: 72,
        slantX: 54,
        height: 268,
        rgb: shaftRgb,
        alpha: isDay ? 0.085 : isSunset ? 0.105 : 0.08,
        floorLanding: true,
        motes: 5,
        seed: 515,
      },
      {
        x: 410,
        y: 0,
        width: 78,
        slantX: 48,
        height: 274,
        rgb: shaftRgb,
        alpha: isDay ? 0.09 : isSunset ? 0.11 : 0.085,
        floorLanding: true,
        motes: 5,
        seed: 516,
      },
    ],
    pools: visiblePools,
    framing: 'maple_twigs',
    framingColor: isDay ? '#361414' : '#140b18',
  };

  applyPixelcoreSceneLighting(ctx, MAPLE_W, MAPLE_H, t, mapleLighting);
}
