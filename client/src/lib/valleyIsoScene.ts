/**
 * 🏞️ 「东东绒谷 · 2.5D 全景无缝大镇」 (Seamless 2.5D Oblique Open-World Valley)
 *
 * World Size: 1600×1040 (rendered through a smooth integer-snapped 640×360 camera
 * onto a native 1280×720 HiDPI pixel-art canvas).
 *
 * 6 Interconnected Open-World Districts (Zero Screen-Cut Transitions):
 *   1. 中心 · 东东的小屋 (Cabin Courtyard, Spawn 800, 485)
 *   2. 西北 · 像素农场   (Pixel Farm: Red Barn, Rotating Windmill, Strawberry/Flower Beds)
 *   3. 西南 · 绒溪鱼塘   (Jade Creek Lagoon, Wooden Pier, Koi & Lotuses)
 *   4. 东北 · 樱花温泉山谷 (Plunging Cliff Waterfall, Taihu Islet, Rotenburo Onsen, Campfire)
 *   5. 中南 · 东东森林车站 (Blue-Shingle Forest Station & Parked K404 Express)
 *   6. 东南 · 福瑞夜市广场 (Fox Ramen, Gacha Boutique, Neon Arcade, Star Fountain, 404 Zoo Arch)
 *
 * Strictly pure integer pixel-art rendering: ZERO ctx.shadowBlur, ZERO ctx.strokeRect.
 */

import type { RectBox, ZoneCollisionMap } from './collision';
import type { SceneSkyMode } from './newOutdoorScenes';
import {
  drawFloatingSakeTray,
  drawGraniteBoulder,
  drawHiResArcadeStallLandmark,
  drawHiResGachaStallLandmark,
  drawHiResRamenStallLandmark,
  drawOnsenRubberDuck,
} from './newOutdoorScenes';
import {
  drawHiResBarnLandmark,
  drawHiResCabinLandmark,
  drawHiResCropBedsLandmark,
  drawHiResForestStationLandmark,
  drawHiResK404TrainLandmark,
  drawHiResMailboxLandmark,
  drawHiResWindmillLandmark,
  drawKoiWishingFountain,
  drawKoiWoodBench,
} from './hiResOutdoorProps';
import { hash2d, px, rect, shadeHex } from './pixelRenderer';
import { drawTownNpc, type TownNpcId, type TownNpcRuntime } from './townNpcs';
import type { TownSeason } from './townSeason';
import {
  drawIsoArchBridgeBack,
  drawIsoArchBridgeFront,
  drawIsoBambooGrove,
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
  drawIsoOutlineBox,
  drawIsoPixelLine,
  drawIsoRoadsideShrine,
  drawIsoSteppingStone,
  drawIsoStoneToro,
  drawIsoWaterfallCascade,
  drawIsoWaterfallIslet,
  drawIsoWildflowerClump,
  fillIsoEllipse,
  getIsoPalette,
  type IsoBridgeSpec,
  type IsoPalette,
  type IsoPoint,
  type IsoRenderItem,
  type IsoTreeSpecies,
} from './isoPixelAtlas';

export const VALLEY_WORLD_W = 1600;
export const VALLEY_WORLD_H = 1040;
export const VALLEY_VIEW_W = 640;
export const VALLEY_VIEW_H = 360;

export const VALLEY_SPAWN_X = 800;
export const VALLEY_SPAWN_Y = 485;

// ============================================================================
// 1. Districts, Landmarks (Hotspots) & 6 Cheerful Valley NPCs
// ============================================================================

export type ValleyDistrictId =
  | 'cabin'
  | 'farm'
  | 'pond'
  | 'onsen'
  | 'station'
  | 'market';

export interface ValleyDistrictMeta {
  readonly id: ValleyDistrictId;
  readonly emoji: string;
  readonly label: string;
  readonly badge: string;
  readonly cx: number;
  readonly cy: number;
  readonly accent: string;
}

export const VALLEY_DISTRICTS: readonly ValleyDistrictMeta[] = [
  { id: 'cabin', emoji: '🏡', label: '小屋庭院', badge: '🏡 小屋庭院', cx: 800, cy: 420, accent: '#f59e0b' },
  { id: 'farm', emoji: '🌾', label: '像素农场', badge: '🌾 像素农场', cx: 320, cy: 330, accent: '#eab308' },
  { id: 'pond', emoji: '🎣', label: '绒溪鱼塘', badge: '🎣 绒溪鱼塘', cx: 340, cy: 740, accent: '#0ea5e9' },
  { id: 'onsen', emoji: '♨️', label: '樱花温泉', badge: '♨️ 樱花温泉', cx: 1280, cy: 290, accent: '#ec4899' },
  { id: 'station', emoji: '🚂', label: '森林车站', badge: '🚂 森林车站', cx: 790, cy: 810, accent: '#3b82f6' },
  { id: 'market', emoji: '🏮', label: '福瑞夜市', badge: '🏮 福瑞夜市', cx: 1300, cy: 740, accent: '#ef4444' },
];

export function detectValleyDistrict(x: number, y: number): ValleyDistrictMeta {
  if (x < 590 && y < 560) return VALLEY_DISTRICTS[1]; // farm
  if (x < 590 && y >= 560) return VALLEY_DISTRICTS[2]; // pond
  if (x >= 1045 && y < 515) return VALLEY_DISTRICTS[3]; // onsen
  if (x >= 1055 && y >= 515) return VALLEY_DISTRICTS[5]; // market
  if (y >= 625) return VALLEY_DISTRICTS[4]; // station
  return VALLEY_DISTRICTS[0]; // cabin
}

export type ValleyHotspotId =
  | 'cabin_home'
  | 'cabin_notice'
  | 'cabin_shrine'
  | 'farm_barn'
  | 'farm_windmill'
  | 'farm_crops'
  | 'pond_pier'
  | 'onsen_pool'
  | 'onsen_campfire'
  | 'forest_station'
  | 'market_ramen'
  | 'market_gacha'
  | 'market_arcade'
  | 'market_fountain'
  | 'market_zoo';

export interface ValleyHotspotDef {
  readonly id: ValleyHotspotId;
  readonly district: ValleyDistrictId;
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

export const VALLEY_HOTSPOTS: readonly ValleyHotspotDef[] = [
  // 1. 中心 · 东东的小屋
  {
    id: 'cabin_home',
    district: 'cabin',
    emoji: '🏡',
    label: '东东的小屋',
    shortLabel: '东东的小屋',
    subLabel: '推门进入一楼客厅',
    accent: '#f59e0b',
    x: 696,
    y: 266,
    w: 208,
    h: 164,
    walkX: 800,
    walkY: 454,
    tagX: 800,
    tagY: 258,
  },
  {
    id: 'cabin_notice',
    district: 'cabin',
    emoji: '📋',
    label: '绒谷公告栏',
    shortLabel: '公告栏',
    subLabel: '查看今日绒谷快讯',
    accent: '#d97706',
    x: 646,
    y: 418,
    w: 48,
    h: 46,
    walkX: 670,
    walkY: 478,
    tagX: 670,
    tagY: 410,
  },
  {
    id: 'cabin_shrine',
    district: 'cabin',
    emoji: '⛩️',
    label: '道旁祈愿古祠',
    shortLabel: '道旁古祠',
    subLabel: '摇铃祈福 +5🍯',
    accent: '#fbbf24',
    x: 932,
    y: 384,
    w: 48,
    h: 52,
    walkX: 956,
    walkY: 454,
    tagX: 956,
    tagY: 376,
  },
  // 2. 西北 · 像素农场
  {
    id: 'farm_barn',
    district: 'farm',
    emoji: '🐄',
    label: '农场红谷仓',
    shortLabel: '红谷仓',
    subLabel: '进入谷仓逗奶牛绵羊',
    accent: '#dc2626',
    x: 144,
    y: 184,
    w: 142,
    h: 142,
    walkX: 215,
    walkY: 344,
    tagX: 215,
    tagY: 176,
  },
  {
    id: 'farm_windmill',
    district: 'farm',
    emoji: '⚙️',
    label: '旋转风车塔',
    shortLabel: '风车塔',
    subLabel: '进入风车齿轮工坊',
    accent: '#d97706',
    x: 420,
    y: 152,
    w: 92,
    h: 170,
    walkX: 465,
    walkY: 340,
    tagX: 465,
    tagY: 146,
  },
  {
    id: 'farm_crops',
    district: 'farm',
    emoji: '🍓',
    label: '草莓繁花农田',
    shortLabel: '草莓花田',
    subLabel: '照料农田 / 前往经典农场',
    accent: '#16a34a',
    x: 162,
    y: 370,
    w: 232,
    h: 92,
    walkX: 280,
    walkY: 476,
    tagX: 278,
    tagY: 362,
  },
  // 3. 西南 · 绒溪鱼塘
  {
    id: 'pond_pier',
    district: 'pond',
    emoji: '🎣',
    label: '绒溪木栈钓台',
    shortLabel: '绒溪垂钓',
    subLabel: '甩竿垂钓锦鲤 / 经典鱼塘',
    accent: '#0284c7',
    x: 326,
    y: 694,
    w: 152,
    h: 52,
    walkX: 360,
    walkY: 720,
    tagX: 396,
    tagY: 686,
  },
  // 4. 东北 · 樱花温泉山谷
  {
    id: 'onsen_pool',
    district: 'onsen',
    emoji: '♨️',
    label: '飞瀑露天樱花温泉',
    shortLabel: '樱花温泉',
    subLabel: '惬意泡泉 +10🍯 / 经典温泉',
    accent: '#ec4899',
    x: 1172,
    y: 196,
    w: 218,
    h: 126,
    walkX: 1245,
    walkY: 344,
    tagX: 1280,
    tagY: 190,
  },
  {
    id: 'onsen_campfire',
    district: 'onsen',
    emoji: '🔥',
    label: '温泉林间篝火',
    shortLabel: '林间篝火',
    subLabel: '烤棉花糖暖手手',
    accent: '#f97316',
    x: 1384,
    y: 342,
    w: 52,
    h: 46,
    walkX: 1370,
    walkY: 388,
    tagX: 1410,
    tagY: 334,
  },
  // 5. 中南 · 东东森林车站
  {
    id: 'forest_station',
    district: 'station',
    emoji: '🚂',
    label: '东东森林车站 · K404',
    shortLabel: '森林车站',
    subLabel: '登上 K404 列车 / 经典车站',
    accent: '#2563eb',
    x: 664,
    y: 710,
    w: 162,
    h: 128,
    walkX: 742,
    walkY: 852,
    tagX: 744,
    tagY: 702,
  },
  // 6. 东南 · 福瑞夜市广场
  {
    id: 'market_ramen',
    district: 'market',
    emoji: '🍜',
    label: '狐狸拉面奶茶摊',
    shortLabel: '狐狸拉面',
    subLabel: '进店嗦热腾腾豚骨面',
    accent: '#ef4444',
    x: 1108,
    y: 582,
    w: 118,
    h: 112,
    walkX: 1168,
    walkY: 710,
    tagX: 1168,
    tagY: 574,
  },
  {
    id: 'market_gacha',
    district: 'market',
    emoji: '🎁',
    label: '星光扭蛋精品铺',
    shortLabel: '扭蛋机',
    subLabel: '抽取收藏像素扭蛋',
    accent: '#f59e0b',
    x: 1262,
    y: 578,
    w: 108,
    h: 114,
    walkX: 1318,
    walkY: 710,
    tagX: 1316,
    tagY: 570,
  },
  {
    id: 'market_arcade',
    district: 'market',
    emoji: '🕹️',
    label: '霓虹像素街机亭',
    shortLabel: '霓虹街机',
    subLabel: '地牢冒险 / 猛鬼宿舍 / 游艺厅',
    accent: '#a855f7',
    x: 1398,
    y: 586,
    w: 112,
    h: 114,
    walkX: 1452,
    walkY: 718,
    tagX: 1454,
    tagY: 578,
  },
  {
    id: 'market_fountain',
    district: 'market',
    emoji: '⛲',
    label: '星愿喷泉',
    shortLabel: '星愿喷泉',
    subLabel: '抛一枚幸运币许愿 ✨',
    accent: '#38bdf8',
    x: 1224,
    y: 786,
    w: 72,
    h: 54,
    walkX: 1260,
    walkY: 780,
    tagX: 1260,
    tagY: 774,
  },
  {
    id: 'market_zoo',
    district: 'market',
    emoji: '🦁',
    label: '404 星海动物园正门',
    shortLabel: '404动物园',
    subLabel: '前往 404 动物园广场',
    accent: '#eab308',
    x: 1394,
    y: 774,
    w: 112,
    h: 122,
    walkX: 1450,
    walkY: 878,
    tagX: 1450,
    tagY: 766,
  },
];

export type ValleyNpcId = 'adong' | 'maidou' | 'laomu' | 'hongye' | 'wangcai' | 'lingdu';

export interface ValleyNpcDef {
  readonly id: ValleyNpcId;
  readonly name: string;
  readonly title: string;
  readonly emoji: string;
  readonly district: ValleyDistrictId;
  readonly homeX: number;
  readonly homeY: number;
  readonly patrolDx: number;
  readonly furColor: string;
  readonly furLight: string;
  readonly outfitColor: string;
  readonly accentColor: string;
  readonly species: 'fox' | 'corgi' | 'beaver' | 'redfox' | 'shiba' | 'leopard';
  readonly quotes: readonly string[];
}

export const VALLEY_NPCS: readonly ValleyNpcDef[] = [
  {
    id: 'adong',
    name: '阿东',
    title: '绒谷小屋主人',
    emoji: '🦊',
    district: 'cabin',
    homeX: 848,
    homeY: 468,
    patrolDx: 28,
    furColor: '#ea580c',
    furLight: '#fed7aa',
    outfitColor: '#15803d',
    accentColor: '#fde047',
    species: 'fox',
    quotes: [
      '欢迎回到东东绒谷！从门口这座石拱桥出发，不用切屏就能一路逛遍农场、鱼塘、飞瀑温泉、车站和夜市哟！',
      '门口的道旁古祠每天都可以摇铃祈福，旁边公告栏也贴着今天的新鲜事～',
      '随时推开木门回小屋客厅换装潢，或者点击右上角切换昼夜与四季风光！',
    ],
  },
  {
    id: 'maidou',
    name: '麦兜',
    title: '像素农场小管家',
    emoji: '🐶',
    district: 'farm',
    homeX: 332,
    homeY: 344,
    patrolDx: 32,
    furColor: '#d97706',
    furLight: '#fef3c7',
    outfitColor: '#2563eb',
    accentColor: '#f59e0b',
    species: 'corgi',
    quotes: [
      '汪！红谷仓里的奶糖大婶刚挤好鲜奶，风车塔里的风伯也在磨新收的小麦呢！',
      '南边田垄里种满了红彤彤的草莓和向日葵，风一吹整个山谷都是甜甜的果香～',
      '想体验精细种植和自动洒水器，点草莓花田就能直达经典像素农场！',
    ],
  },
  {
    id: 'laomu',
    name: '老木',
    title: '绒溪钓翁',
    emoji: '🦫',
    district: 'pond',
    homeX: 486,
    homeY: 758,
    patrolDx: 22,
    furColor: '#78350f',
    furLight: '#d6a97a',
    outfitColor: '#0369a1',
    accentColor: '#fde047',
    species: 'beaver',
    quotes: [
      '嘿哟～东北飞瀑流下来的翡翠溪水一路汇进这片莲花鱼塘，水底的黄金锦鲤肥得直吐泡泡！',
      '走上这座木栈钓台甩一竿吧，运气好还能钓到星光锦鲤和漂流瓶呢！',
      '黄昏时候坐在柳树旁听水声，比什么都治愈。',
    ],
  },
  {
    id: 'hongye',
    name: '红叶',
    title: '樱花温泉女将',
    emoji: '🦊',
    district: 'onsen',
    homeX: 1296,
    homeY: 362,
    patrolDx: 26,
    furColor: '#b91c1c',
    furLight: '#ffedd5',
    outfitColor: '#db2777',
    accentColor: '#fbcfe8',
    species: 'redfox',
    quotes: [
      '欢迎光临樱花飞瀑温泉！听见竹筒惊鹿「咚」的一声了吗？泉水正是最舒服的 41 度呢～',
      '走近温泉池点一下就能直接入池泡汤，泡完还能去东边篝火烤颗棉花糖！',
      '池心那块太湖石小岛上的小石灯，一到晚上就会倒映在水面，美极了。',
    ],
  },
  {
    id: 'wangcai',
    name: '旺财',
    title: '森林车站站长',
    emoji: '🐕',
    district: 'station',
    homeX: 704,
    homeY: 856,
    patrolDx: 28,
    furColor: '#c27829',
    furLight: '#fef3c7',
    outfitColor: '#1d4ed8',
    accentColor: '#facc15',
    species: 'shiba',
    quotes: [
      '哔哔——！K404 列车正停靠在东东森林车站南线站台，车票已备好，随时发车！',
      '跨过北边那座朱栏石拱桥就能直回小屋庭院，往东走几步便是热闹的福瑞夜市啦。',
      '如果想坐跨海观光专列去海滨镇、极光雪松镇或赤枫古镇，打开世界地图也能一键直达！',
    ],
  },
  {
    id: 'lingdu',
    name: '零度',
    title: '夜市霓虹玩家',
    emoji: '🐆',
    district: 'market',
    homeX: 1218,
    homeY: 742,
    patrolDx: 30,
    furColor: '#94a3b8',
    furLight: '#f1f5f9',
    outfitColor: '#6d28d9',
    accentColor: '#22d3ee',
    species: 'leopard',
    quotes: [
      '哟！福瑞夜市全天营业：西边是阿焰的狐狸拉面摊，中间有收藏扭蛋机，东边霓虹亭直通地牢与宿舍战局！',
      '顺路往星愿喷泉里丢枚幸运币吧，水花冲天的时候拍照超级出片！',
      '东南角那座金色门楼通往 404 星海动物园广场，听说藏着不少有趣的秘密规则哦～',
    ],
  },
];

// ============================================================================
// 2. Geometry Spine: Meandering Jade Creek, Diagonal Arch Bridge & Footbridge
// ============================================================================

export const VALLEY_CREEK_POINTS: readonly IsoPoint[] = [
  { x: 1190, y: 292 }, // Clean SW spillway exiting NE Rotenburo Onsen Pool
  { x: 1152, y: 314 },
  { x: 1098, y: 356 },
  { x: 1020, y: 445 }, // East Timber/Stone Footbridge crosses here
  { x: 945, y: 535 },
  { x: 810, y: 562 },
  { x: 655, y: 580 }, // Central Hero Diagonal Stone Arch Bridge crosses here
  { x: 540, y: 622 },
  { x: 430, y: 668 },
  { x: 315, y: 745 }, // Merges into SW Koi Pond Lagoon
];

/** Central Hero 2.5D Diagonal Carved Stone & Vermilion-Railing Arch Bridge */
export const VALLEY_CENTRAL_BRIDGE: IsoBridgeSpec = {
  cx: 655,
  cy: 580,
  halfLen: 66,
  halfWid: 26,
  dirX: 0.68,
  dirY: 0.73,
};

/** East Stone-and-Timber Creek Footbridge connecting Cabin East -> Onsen & Market */
export const VALLEY_EAST_BRIDGE: IsoBridgeSpec = {
  cx: 1020,
  cy: 445,
  halfLen: 52,
  halfWid: 22,
  dirX: 0.92,
  dirY: 0.39,
};

/** Build densely overlapping RectBox strips along a polyline so water never leaks! */
function buildPolylineBlockedBoxes(
  points: readonly IsoPoint[],
  halfW: number,
  halfH: number
): RectBox[] {
  const boxes: RectBox[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(2, Math.ceil(dist / 16));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = a.x + (b.x - a.x) * t;
      const cy = a.y + (b.y - a.y) * t;
      boxes.push({
        x: Math.round(cx - halfW),
        y: Math.round(cy - halfH),
        w: Math.round(halfW * 2),
        h: Math.round(halfH * 2),
      });
    }
  }
  return boxes;
}

/** Build overlapping RectBox corridor along any IsoBridgeSpec so A* glides across diagonally! */
function buildBridgeWalkableOverrides(spec: IsoBridgeSpec): RectBox[] {
  const rawDx = spec.dirX ?? 0.87;
  const rawDy = spec.dirY ?? 0.49;
  const len = Math.hypot(rawDx, rawDy) || 1;
  const ux = rawDx / len;
  const uy = rawDy / len;
  const boxes: RectBox[] = [];
  const steps = 11;
  for (let i = 0; i <= steps; i++) {
    const u = -1.12 + (2.24 * i) / steps;
    const cx = spec.cx + ux * (u * spec.halfLen);
    const cy = spec.cy + uy * (u * spec.halfLen);
    boxes.push({
      x: Math.round(cx - 22),
      y: Math.round(cy - 18),
      w: 44,
      h: 36,
    });
  }
  return boxes;
}

// ============================================================================
// 3. Complete 1600×1040 Collision Map (cellSize = 12)
// ============================================================================

export const VALLEY_ISO_COLLISION: ZoneCollisionMap = {
  bounds: { x: 48, y: 140, w: 1504, h: 848 },
  blocked: [
    // Northern mountain cliff rim behind NE Onsen
    { x: 1090, y: 60, w: 460, h: 146 },
    // NE Rotenburo Onsen Pool & surrounding granite boulders
    { x: 1170, y: 200, w: 222, h: 120 },
    // Meandering Jade Creek channel (overridden cleanly at both bridges!)
    ...buildPolylineBlockedBoxes(VALLEY_CREEK_POINTS, 22, 16),
    // SW Koi Pond Lagoon water body (overridden cleanly at Wooden Fishing Pier!)
    { x: 122, y: 658, w: 344, h: 214 },
    { x: 104, y: 710, w: 72, h: 130 },
    // 1. Cabin District
    { x: 706, y: 318, w: 188, h: 108 }, // Dongdong's Cabin (2× Museum-Grade)
    { x: 904, y: 418, w: 22, h: 20 }, // Red Mailbox (2× Museum-Grade)
    { x: 902, y: 446, w: 42, h: 16 }, // Park Bench (2× Koi-Density)
    { x: 650, y: 440, w: 40, h: 22 }, // Notice Board
    { x: 938, y: 402, w: 36, h: 30 }, // Roadside Shrine
    // 2. Farm District
    { x: 148, y: 215, w: 134, h: 108 }, // Red Barn
    { x: 432, y: 244, w: 66, h: 74 }, // Rotating Windmill Tower
    { x: 162, y: 374, w: 230, h: 82 }, // Raised Tilled Strawberry & Flower Beds
    { x: 104, y: 316, w: 28, h: 22 }, // Hay Bales
    // 3. Pond Bank Props
    { x: 144, y: 636, w: 28, h: 24 }, // Weeping Willow trunk
    { x: 480, y: 786, w: 38, h: 16 }, // Pond Viewing Bench
    // 4. Onsen Props
    { x: 1392, y: 354, w: 36, h: 28 }, // Campfire ring
    { x: 1308, y: 388, w: 36, h: 16 }, // Onsen Bench
    // 5. Forest Station & Southern Railway Tracks
    { x: 658, y: 740, w: 212, h: 92 }, // Cobalt-Tiled Forest Station Pavilion + Red Vending Machine
    { x: 560, y: 876, w: 520, h: 108 }, // Southern Railway Line + K404 Express
    // 6. Night Market District
    { x: 1086, y: 604, w: 144, h: 88 }, // Fox Ramen & Boba Stall
    { x: 1254, y: 602, w: 124, h: 86 }, // Furry Gacha Boutique
    { x: 1396, y: 608, w: 144, h: 88 }, // Neon Pixel Arcade Pavilion
    { x: 1228, y: 800, w: 64, h: 36 }, // Star Wishing Fountain basin
    { x: 1398, y: 848, w: 22, h: 48 }, // 404 Zoo Archway Left Pillar
    { x: 1480, y: 848, w: 22, h: 48 }, // 404 Zoo Archway Right Pillar
  ],
  walkableOverrides: [
    // Central Hero Diagonal Stone Arch Bridge (NW -> SE across Jade Creek!)
    ...buildBridgeWalkableOverrides(VALLEY_CENTRAL_BRIDGE),
    // East Stone-and-Timber Footbridge (Cabin East -> Onsen & Market!)
    ...buildBridgeWalkableOverrides(VALLEY_EAST_BRIDGE),
    // SW 2.5D Wooden Fishing Pier extending cleanly out over Koi Pond Lagoon!
    { x: 332, y: 704, w: 158, h: 34 },
  ],
};

// ============================================================================
// 4. Road Polylines, Trees, Bamboo Groves & Decorative Props
// ============================================================================

const VALLEY_ROADS: ReadonlyArray<{ points: readonly IsoPoint[]; halfW: number; seed: number; stones: boolean }> = [
  // Grand Village Loop: Cabin Plaza -> Farm -> Central Bridge NW
  {
    points: [
      { x: 800, y: 462 },
      { x: 735, y: 472 },
      { x: 640, y: 468 },
      { x: 520, y: 412 },
      { x: 465, y: 344 },
      { x: 338, y: 344 },
      { x: 215, y: 348 },
    ],
    halfW: 24,
    seed: 11,
    stones: true,
  },
  // Farm South to Central Bridge NW
  {
    points: [
      { x: 280, y: 478 },
      { x: 430, y: 484 },
      { x: 540, y: 492 },
      { x: 608, y: 528 },
    ],
    halfW: 22,
    seed: 12,
    stones: true,
  },
  // Cabin Spawn directly down to Central Bridge NW
  {
    points: [
      { x: 800, y: 485 },
      { x: 724, y: 496 },
      { x: 646, y: 512 },
      { x: 610, y: 532 },
    ],
    halfW: 24,
    seed: 13,
    stones: true,
  },
  // Central Bridge SE -> SW Pond Pier & Southern Pond Promenade
  {
    points: [
      { x: 702, y: 630 },
      { x: 630, y: 676 },
      { x: 544, y: 714 },
      { x: 476, y: 722 },
    ],
    halfW: 22,
    seed: 14,
    stones: true,
  },
  // Central Bridge SE -> Forest Station Platform -> East to Market
  {
    points: [
      { x: 702, y: 630 },
      { x: 728, y: 686 },
      { x: 638, y: 760 },
      { x: 646, y: 842 },
      { x: 742, y: 852 },
      { x: 910, y: 848 },
      { x: 1085, y: 822 },
      { x: 1210, y: 782 },
    ],
    halfW: 22,
    seed: 15,
    stones: true,
  },
  // Cabin East -> East Footbridge -> Onsen Terrace & Campfire
  {
    points: [
      { x: 800, y: 485 },
      { x: 902, y: 476 },
      { x: 970, y: 452 },
      { x: 1072, y: 434 },
      { x: 1148, y: 386 },
      { x: 1235, y: 350 },
      { x: 1345, y: 366 },
      { x: 1388, y: 382 },
    ],
    halfW: 22,
    seed: 16,
    stones: true,
  },
  // East Footbridge -> South-East Market Plaza & 404 Zoo Archway
  {
    points: [
      { x: 1072, y: 454 },
      { x: 1086, y: 556 },
      { x: 1096, y: 678 },
      { x: 1172, y: 724 },
      { x: 1264, y: 764 },
      { x: 1385, y: 758 },
      { x: 1450, y: 724 },
    ],
    halfW: 24,
    seed: 17,
    stones: true,
  },
  // Market Plaza -> 404 Starlight Zoo Archway
  {
    points: [
      { x: 1264, y: 764 },
      { x: 1352, y: 824 },
      { x: 1450, y: 874 },
    ],
    halfW: 20,
    seed: 18,
    stones: true,
  },
];

interface TreePlacement {
  readonly x: number;
  readonly y: number;
  readonly species: IsoTreeSpecies;
  readonly scale: number;
  readonly seed: number;
}

const VALLEY_TREES: readonly TreePlacement[] = [
  // Cabin Courtyard framing (visible on spawn — spacious clearance around 2× Dongdong Cabin!)
  { x: 644, y: 386, species: 'sakura_blossom', scale: 1.05, seed: 101 },
  { x: 616, y: 318, species: 'golden_ginkgo', scale: 0.96, seed: 102 },
  { x: 944, y: 366, species: 'jade_pine', scale: 1.08, seed: 103 },
  { x: 992, y: 320, species: 'sakura_blossom', scale: 0.94, seed: 104 },
  { x: 706, y: 256, species: 'golden_ginkgo', scale: 0.92, seed: 105 },
  { x: 896, y: 252, species: 'jade_pine', scale: 0.96, seed: 106 },
  { x: 576, y: 446, species: 'crimson_maple', scale: 0.9, seed: 107 },
  // Farm framing
  { x: 112, y: 224, species: 'golden_ginkgo', scale: 1.08, seed: 201 },
  { x: 356, y: 226, species: 'emerald_oak', scale: 1.02, seed: 202 },
  { x: 544, y: 266, species: 'golden_ginkgo', scale: 1.04, seed: 203 },
  { x: 106, y: 454, species: 'emerald_oak', scale: 0.98, seed: 204 },
  { x: 526, y: 548, species: 'crimson_maple', scale: 0.88, seed: 205 },
  // Pond Lagoon framing
  { x: 158, y: 650, species: 'emerald_oak', scale: 1.18, seed: 301 }, // lush weeping lakeside canopy
  { x: 96, y: 748, species: 'jade_pine', scale: 1.0, seed: 302 },
  { x: 136, y: 920, species: 'sakura_blossom', scale: 0.96, seed: 303 },
  { x: 342, y: 938, species: 'golden_ginkgo', scale: 0.94, seed: 304 },
  { x: 554, y: 842, species: 'crimson_maple', scale: 0.95, seed: 305 },
  // Onsen Waterfall Valley framing
  { x: 1134, y: 214, species: 'crimson_maple', scale: 1.08, seed: 401 },
  { x: 1120, y: 312, species: 'sakura_blossom', scale: 0.96, seed: 402 },
  { x: 1456, y: 228, species: 'crimson_maple', scale: 1.1, seed: 403 },
  { x: 1492, y: 326, species: 'sakura_blossom', scale: 1.02, seed: 404 },
  { x: 1196, y: 162, species: 'jade_pine', scale: 0.92, seed: 405 },
  { x: 1364, y: 158, species: 'sakura_blossom', scale: 0.95, seed: 406 },
  { x: 1478, y: 454, species: 'golden_ginkgo', scale: 0.92, seed: 407 },
  // Station & Creek South framing
  { x: 618, y: 696, species: 'jade_pine', scale: 0.96, seed: 501 },
  { x: 866, y: 692, species: 'crimson_maple', scale: 0.98, seed: 502 },
  { x: 962, y: 672, species: 'golden_ginkgo', scale: 0.94, seed: 503 },
  { x: 1034, y: 734, species: 'jade_pine', scale: 0.92, seed: 504 },
  // Market Plaza perimeter
  { x: 1084, y: 618, species: 'sakura_blossom', scale: 0.92, seed: 601 },
  { x: 1536, y: 632, species: 'crimson_maple', scale: 0.96, seed: 602 },
  { x: 1138, y: 924, species: 'golden_ginkgo', scale: 0.98, seed: 603 },
  { x: 1336, y: 944, species: 'sakura_blossom', scale: 0.94, seed: 604 },
  { x: 1536, y: 896, species: 'jade_pine', scale: 0.96, seed: 605 },
];

const VALLEY_BAMBOO: ReadonlyArray<{ x: number; y: number; stalks: number; h: number; seed: number }> = [
  { x: 1388, y: 196, stalks: 6, h: 48, seed: 71 },
  { x: 1482, y: 416, stalks: 5, h: 44, seed: 72 },
  { x: 1072, y: 316, stalks: 5, h: 42, seed: 73 },
  { x: 472, y: 882, stalks: 6, h: 44, seed: 74 },
  { x: 224, y: 926, stalks: 5, h: 40, seed: 75 },
  { x: 992, y: 598, stalks: 4, h: 38, seed: 76 },
  { x: 576, y: 244, stalks: 4, h: 38, seed: 77 },
];

const VALLEY_TORO_LANTERNS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 742, y: 448 },
  { x: 856, y: 448 },
  { x: 990, y: 416 },
  { x: 1168, y: 332 },
  { x: 1364, y: 336 },
  { x: 504, y: 700 },
  { x: 1138, y: 734 },
  { x: 1378, y: 834 },
];

const VALLEY_LAMP_POSTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 618, y: 486 },
  { x: 744, y: 636 },
  { x: 636, y: 836 },
  { x: 874, y: 832 },
  { x: 1094, y: 744 },
  { x: 1234, y: 694 },
  { x: 1382, y: 696 },
  { x: 1320, y: 844 },
  { x: 392, y: 332 },
];

// ============================================================================
// 5. Offscreen Static Terrain Cache (1600×1040, keyed by skyMode + season)
// ============================================================================

interface TerrainCache {
  key: string;
  canvas: HTMLCanvasElement;
}

let terrainCache: TerrainCache | null = null;

function buildTerrainCanvas(skyMode: SceneSkyMode, season: TownSeason): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = VALLEY_WORLD_W;
  canvas.height = VALLEY_WORLD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = false;
  const pal = getIsoPalette(skyMode, season);

  // 1. Lush undulating pixel meadow base
  drawIsoMeadowBase(ctx, VALLEY_WORLD_W, VALLEY_WORLD_H, pal, 42);

  // 2. Northern cliff terrace & stepped dry-stone embankments framing NE Onsen
  drawIsoDryStoneEmbankment(ctx, 1086, 128, 1524, 128, 5, 11, season, skyMode, false);
  drawIsoDryStoneEmbankment(ctx, 1084, 178, 1188, 224, 3, 12, season, skyMode, true);
  drawIsoDryStoneEmbankment(ctx, 1384, 214, 1516, 198, 3, 13, season, skyMode, true);

  // 3. Static water bodies: Meandering Jade Creek FIRST, then SW Koi Pond Lagoon & NE Rotenburo Onsen Pool ON TOP!
  // Meandering Jade Creek connecting NE Onsen Spillway -> Central Bridge -> SW Pond Lagoon
  drawIsoJadeCreekStatic(ctx, VALLEY_CREEK_POINTS, 23, pal, 7);

  // SW Koi Pond Lagoon
  fillIsoEllipse(ctx, 295, 765, 170, 108, '#09323e');
  fillIsoEllipse(ctx, 195, 792, 86, 68, '#09323e');
  fillIsoEllipse(ctx, 295, 765, 164, 103, pal.waterDeep);
  fillIsoEllipse(ctx, 195, 792, 80, 62, pal.waterDeep);
  fillIsoEllipse(ctx, 295, 766, 148, 90, pal.waterMid);
  fillIsoEllipse(ctx, 200, 792, 68, 50, pal.waterMid);
  fillIsoEllipse(ctx, 292, 764, 110, 62, pal.waterHi);
  // Shoreline foam pixels along upper lagoon edge
  for (let i = 0; i < 18; i++) {
    const ang = Math.PI * 0.95 + (i / 17) * Math.PI * 1.1;
    const fx = 295 + Math.cos(ang) * 156;
    const fy = 765 + Math.sin(ang) * 96;
    rect(ctx, fx, fy, 6, 1, pal.waterFoam);
  }

  // NE Rotenburo Onsen Pool (vivid turquoise mineral spring cleanly layered ABOVE creek spillway!)
  const onsenDeep = skyMode === 'night' ? '#0c4a6e' : '#0891b2';
  const onsenMid = skyMode === 'night' ? '#0e7490' : '#22d3ee';
  const onsenHi = skyMode === 'night' ? '#38bdf8' : '#a5f3fc';
  fillIsoEllipse(ctx, 1280, 262, 112, 59, '#083344');
  fillIsoEllipse(ctx, 1280, 262, 106, 55, onsenDeep);
  fillIsoEllipse(ctx, 1280, 263, 94, 46, onsenMid);
  fillIsoEllipse(ctx, 1278, 260, 72, 32, onsenHi);
  // Crisp foaming mineral rim along the upper onsen edge & SW spillway
  for (let i = 0; i < 14; i++) {
    const ang = Math.PI * 1.05 + (i / 13) * Math.PI * 0.9;
    rect(ctx, 1280 + Math.cos(ang) * 98, 262 + Math.sin(ang) * 49, 5, 1, pal.waterFoam);
  }
  rect(ctx, 1184, 286, 12, 2, pal.waterFoam);
  rect(ctx, 1180, 290, 9, 2, '#99f6e4');

  // Dry-stone embankments hugging key scenic creek & pond banks
  drawIsoDryStoneEmbankment(ctx, 738, 526, 922, 512, 2, 21, season, skyMode, true);
  drawIsoDryStoneEmbankment(ctx, 456, 626, 578, 576, 2, 22, season, skyMode, true);
  drawIsoDryStoneEmbankment(ctx, 176, 650, 396, 646, 2, 23, season, skyMode, true);

  // Faceted granite boulders framing the Rotenburo Onsen rim
  const onsenRocks: ReadonlyArray<readonly [number, number, number, number, string, boolean]> = [
    [1164, 222, 28, 22, '#6b6560', true],
    [1156, 258, 30, 22, '#57534e', true],
    [1174, 294, 28, 20, '#78716c', false],
    [1202, 304, 26, 18, '#64686d', true],
    [1346, 298, 30, 20, '#6b6560', true],
    [1370, 268, 28, 22, '#57534e', false],
    [1366, 226, 30, 22, '#78716c', true],
    [1336, 198, 28, 20, '#64686d', true],
  ];
  for (let i = 0; i < onsenRocks.length; i++) {
    const [rx, ry, rw, rh, col, mossy] = onsenRocks[i];
    drawGraniteBoulder(ctx, rx, ry, rw, rh, col, mossy, true, 510 + i, season, skyMode);
  }

  // 4. Warm Hinoki Wooden Terrace Deck south of Onsen Pool
  drawIsoOutlineBox(ctx, 1188, 326, 178, 38, shadeHex('#b57c4a', skyMode === 'night' ? -0.32 : 0), '#2b180e');
  for (let py = 330; py < 362; py += 6) {
    rect(ctx, 1190, py, 174, 1, shadeHex('#784724', skyMode === 'night' ? -0.3 : 0));
  }
  for (let px0 = 1216; px0 < 1360; px0 += 28) {
    rect(ctx, px0, 328, 1, 34, shadeHex('#8c552c', skyMode === 'night' ? -0.3 : 0));
  }

  // 5. Meandering Warm Ochre Dirt Roads + Weathered Flagstones
  for (const road of VALLEY_ROADS) {
    drawIsoOchrePath(ctx, road.points, road.halfW, pal, road.seed, road.stones);
  }

  // Central Cabin Courtyard Organic Flagstone Hub (irregular mossy lobes merging seamlessly into paths!)
  const cabinLobes: ReadonlyArray<readonly [number, number, number, number]> = [
    [800, 468, 86, 40],
    [742, 474, 48, 26],
    [856, 470, 50, 26],
    [796, 494, 54, 24],
    [784, 448, 52, 22],
  ];
  for (const [lx, ly, lrx, lry] of cabinLobes) {
    fillIsoEllipse(ctx, lx, ly, lrx + 4, lry + 3, pal.grassDeep);
  }
  for (const [lx, ly, lrx, lry] of cabinLobes) {
    fillIsoEllipse(ctx, lx, ly, lrx, lry, pal.ochreDark);
  }
  for (const [lx, ly, lrx, lry] of cabinLobes) {
    fillIsoEllipse(ctx, lx, ly - 1, Math.max(8, lrx - 4), Math.max(5, lry - 3), pal.ochreBase);
  }
  for (const [lx, ly, lrx, lry] of cabinLobes) {
    fillIsoEllipse(ctx, lx, ly - 1, Math.max(6, Math.round(lrx * 0.72)), Math.max(4, Math.round(lry * 0.68)), pal.ochreHi);
  }
  // Ragged mossy grass tufts & pebbles biting naturally into the courtyard perimeter
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const wob = 0.88 + hash2d(i, 911) * 0.24;
    const ex = Math.round(800 + Math.cos(ang) * 84 * wob);
    const ey = Math.round(470 + Math.sin(ang) * 40 * wob);
    rect(ctx, ex, ey, 3, 2, i % 2 === 0 ? pal.grassMid : pal.grassDeep);
    px(ctx, ex + 1, ey - 1, pal.grassHi);
  }
  for (let i = 0; i < 30; i++) {
    const gx = 720 + Math.round(hash2d(i, 921) * 160);
    const gy = 442 + Math.round(hash2d(i, 922) * 62);
    rect(ctx, gx, gy, 2, 1, i % 3 === 0 ? pal.stoneMid : pal.ochreDark);
  }
  const spawnStones: ReadonlyArray<readonly [number, number, number, number]> = [
    [762, 458, 22, 13],
    [800, 452, 25, 14],
    [838, 460, 21, 13],
    [734, 478, 20, 12],
    [776, 478, 23, 13],
    [818, 480, 22, 13],
    [856, 476, 20, 12],
    [758, 496, 19, 11],
    [798, 498, 23, 12],
    [836, 494, 18, 11],
  ];
  for (let i = 0; i < spawnStones.length; i++) {
    const [sx, sy, sw, sh] = spawnStones[i];
    drawIsoSteppingStone(ctx, sx, sy, sw, sh, pal, 900 + i);
  }

  // Festive Paved Night Market Plaza around Star Wishing Fountain (1260, 780) with organic mossy rim
  const marketLobes: ReadonlyArray<readonly [number, number, number, number]> = [
    [1290, 766, 166, 88],
    [1178, 742, 74, 44],
    [1404, 746, 76, 46],
    [1284, 820, 96, 44],
  ];
  for (const [lx, ly, lrx, lry] of marketLobes) {
    fillIsoEllipse(ctx, lx, ly, lrx + 4, lry + 3, pal.grassDeep);
  }
  for (const [lx, ly, lrx, lry] of marketLobes) {
    fillIsoEllipse(ctx, lx, ly, lrx, lry, pal.ochreDark);
  }
  for (const [lx, ly, lrx, lry] of marketLobes) {
    fillIsoEllipse(ctx, lx, ly - 1, lrx - 5, lry - 4, pal.ochreBase);
  }
  for (const [lx, ly, lrx, lry] of marketLobes) {
    fillIsoEllipse(ctx, lx, ly - 1, Math.round(lrx * 0.78), Math.round(lry * 0.76), pal.ochreHi);
  }
  for (let gx = 1168; gx <= 1412; gx += 34) {
    for (let gy = 716; gy <= 846; gy += 24) {
      const dist = Math.hypot((gx - 1290) / 145, (gy - 766) / 80);
      if (dist < 0.94 && Math.hypot(gx - 1260, gy - 818) > 42) {
        drawIsoSteppingStone(ctx, gx + ((gy / 24) % 2) * 14, gy, 22, 13, pal, gx * 7 + gy);
      }
    }
  }

  // 6. Southern Railway Line (Ballast, Timber Sleepers & Gleaming Steel Rails)
  const railDim = skyMode === 'night' ? -0.28 : 0;
  rect(ctx, 560, 886, 520, 56, shadeHex('#645c54', railDim));
  rect(ctx, 560, 890, 520, 48, shadeHex('#78716c', railDim));
  for (let gx = 564; gx < 1076; gx += 7) {
    const gy = 892 + Math.round(hash2d(gx, 99) * 42);
    rect(ctx, gx, gy, 2, 1, shadeHex('#a8a29e', railDim));
  }
  for (let sx = 568; sx < 1074; sx += 16) {
    drawIsoOutlineBox(ctx, sx, 896, 7, 36, shadeHex('#5c3820', railDim), '#23140b');
    rect(ctx, sx + 1, 897, 2, 34, shadeHex('#855231', railDim));
  }
  // Twin steel rails
  rect(ctx, 560, 902, 520, 4, '#27272a');
  rect(ctx, 560, 903, 520, 2, shadeHex('#cbd5e1', railDim));
  rect(ctx, 560, 924, 520, 4, '#27272a');
  rect(ctx, 560, 925, 520, 2, shadeHex('#cbd5e1', railDim));
  // Concrete Station Platform Edge
  drawIsoOutlineBox(ctx, 644, 834, 344, 46, pal.stoneMid, '#2a221b');
  rect(ctx, 646, 836, 340, 38, pal.stoneHi);
  rect(ctx, 646, 870, 340, 4, '#eab308'); // yellow safety tactile line!
  for (let tx = 656; tx < 980; tx += 22) {
    rect(ctx, tx, 836, 1, 34, pal.stoneMid);
  }

  // 7. Ground Micro-Ecology: Wildflowers, Ferns & Fallen Leaves
  const flowerColors =
    season === 'autumn'
      ? ['#f97316', '#facc15', '#ef4444', '#fb923c']
      : season === 'winter'
      ? ['#e0f2fe', '#bae6fd', '#f8fafc', '#cbd5e1']
      : ['#f472b6', '#fde047', '#ffffff', '#60a5fa', '#fb923c'];

  for (let i = 0; i < 68; i++) {
    const fx = 76 + Math.round(hash2d(i, 311) * (VALLEY_WORLD_W - 152));
    const fy = 160 + Math.round(hash2d(i, 312) * (VALLEY_WORLD_H - 220));
    // Skip main pond water, onsen pool, and railway
    if (fx > 120 && fx < 470 && fy > 650 && fy < 880) continue;
    if (fx > 1160 && fx < 1395 && fy > 195 && fy < 330) continue;
    if (fx > 555 && fx < 1085 && fy > 875 && fy < 965) continue;
    if (i % 2 === 0) {
      drawIsoWildflowerClump(ctx, fx, fy, flowerColors[i % flowerColors.length], '#fef08a', i + 1);
    } else {
      drawIsoFernTuft(ctx, fx, fy, i + 1, skyMode);
    }
  }

  // Scattered fallen blossoms / autumn leaves under hero trees
  const leafColors =
    season === 'spring'
      ? ['#f9a8d4', '#fbcfe8', '#f472b6']
      : season === 'winter'
      ? ['#e2e8f0', '#f8fafc', '#bae6fd']
      : ['#dc2626', '#f97316', '#facc15', '#ef4444'];
  for (let i = 0; i < VALLEY_TREES.length; i++) {
    const tr = VALLEY_TREES[i];
    if (tr.species !== 'jade_pine') {
      drawIsoFallenLeaves(ctx, tr.x, tr.y + 4, 8, 36, leafColors, 800 + i);
    }
  }

  return canvas;
}

function getValleyTerrainCanvas(skyMode: SceneSkyMode, season: TownSeason): HTMLCanvasElement {
  const key = `${skyMode}_${season}`;
  if (terrainCache && terrainCache.key === key) {
    return terrainCache.canvas;
  }
  const canvas = buildTerrainCanvas(skyMode, season);
  terrainCache = { key, canvas };
  return canvas;
}

// ============================================================================
// 6. Handcrafted 2.5D Oblique Buildings, Stalls, Props & 6 Valley NPCs
// ============================================================================

/** District 3: 2.5D Wooden Fishing Pier over SW Koi Pond */
function drawIsoPondPier(
  ctx: CanvasRenderingContext2D,
  skyMode: SceneSkyMode,
  timeMs: number,
  hovered: boolean
): void {
  const dim = skyMode === 'night' ? -0.28 : 0;
  const x = 330;
  const y = 702;
  const w = 148;
  const h = 36;

  // Timber support pilings submerged into jade water with lapping foam rings
  for (let px0 = x + 6; px0 <= x + w - 12; px0 += 28) {
    drawIsoOutlineBox(ctx, px0, y + h - 4, 7, 16, shadeHex('#5c3820', dim), '#1c1009');
    rect(ctx, px0 - 3, y + h + 9, 13, 2, '#e6fffe');
  }
  // Pier deck planks
  drawIsoOutlineBox(ctx, x, y, w, h, shadeHex('#a86e3b', dim), '#24140a');
  for (let px0 = x + 8; px0 < x + w - 4; px0 += 8) {
    rect(ctx, px0, y + 2, 1, h - 4, shadeHex('#6b3f1e', dim));
    rect(ctx, px0 + 1, y + 2, 3, h - 6, shadeHex('#c78b52', dim));
  }
  // Corner mooring bollards & coiled fishing bucket at pier tip
  drawIsoOutlineBox(ctx, x + 2, y - 6, 7, 11, shadeHex('#6b3e21', dim), '#1f120a');
  drawIsoOutlineBox(ctx, x + 2, y + h - 8, 7, 11, shadeHex('#6b3e21', dim), '#1f120a');
  // Red-and-white floating bobber gently bobbing just west of the pier!
  const bobY = Math.round(Math.sin(timeMs * 0.004) * 2);
  fillIsoEllipse(ctx, x - 22, y + 18 + bobY, 8, 4, '#ccfbf1');
  rect(ctx, x - 24, y + 14 + bobY, 4, 3, '#ef4444');
  rect(ctx, x - 24, y + 17 + bobY, 4, 2, '#ffffff');
  if (hovered) {
    rect(ctx, x + 4, y - 3, w - 8, 2, '#fde047');
  }
}

/** District 4: Animated Bamboo Shishi-Odoshi & Cozy Campfire */
function drawIsoShishiOdoshi(ctx: CanvasRenderingContext2D, cx: number, cy: number, timeMs: number): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const cycle = (timeMs % 4200) / 4200;
  const tipped = cycle > 0.78 && cycle < 0.92;
  // Twin forked bamboo supports
  drawIsoOutlineBox(ctx, ix - 8, iy - 12, 4, 16, '#4d7c23', '#16280d');
  drawIsoOutlineBox(ctx, ix + 4, iy - 12, 4, 16, '#4d7c23', '#16280d');
  // Rocking bamboo spout tube
  const x0 = ix - 14;
  const y0 = tipped ? iy - 13 : iy - 7;
  const x1 = ix + 15;
  const y1 = tipped ? iy - 4 : iy - 14;
  drawIsoPixelLine(ctx, x0, y0, x1, y1, 5, '#16280d');
  drawIsoPixelLine(ctx, x0, y0, x1, y1, 3, '#84cc16');
  // Pouring water stream when tipped!
  if (tipped) {
    rect(ctx, x1 - 1, y1 + 2, 3, 14, '#67e8f9');
    fillIsoEllipse(ctx, x1, y1 + 16, 7, 3, '#ffffff');
  }
}

function drawIsoCampfire(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  skyMode: SceneSkyMode,
  timeMs: number,
  hovered: boolean
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const t = timeMs * 0.008;

  // Warm ambient firelight glow pool
  ctx.save();
  ctx.globalAlpha = skyMode === 'night' ? 0.34 : skyMode === 'sunset' ? 0.22 : 0.12;
  fillIsoEllipse(ctx, ix, iy, 46, 26, '#fb923c');
  ctx.restore();

  // Stone ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sx = ix + Math.round(Math.cos(a) * 14);
    const sy = iy + Math.round(Math.sin(a) * 8);
    drawIsoOutlineBox(ctx, sx - 4, sy - 3, 8, 6, i % 2 === 0 ? '#9ca3af' : '#78716c', '#1f1916');
  }
  // Crossed cedar logs
  drawIsoPixelLine(ctx, ix - 9, iy + 2, ix + 9, iy - 3, 4, '#451a03');
  drawIsoPixelLine(ctx, ix - 8, iy - 3, ix + 8, iy + 2, 4, '#78350f');
  // Flickering layered pixel flames
  const fh = 12 + Math.round(Math.sin(t) * 3);
  fillIsoEllipse(ctx, ix, iy - 4, 8, 6, '#ea580c');
  rect(ctx, ix - 5, iy - fh, 10, fh - 2, '#f97316');
  rect(ctx, ix - 3, iy - fh + 2, 6, fh - 5, '#facc15');
  rect(ctx, ix - 1, iy - fh + 5, 3, Math.max(3, fh - 8), '#fef9c3');
  // Rising glowing embers
  for (let e = 0; e < 4; e++) {
    const prog = ((timeMs * 0.001 + e * 0.25) % 1);
    const ex = ix + Math.round(Math.sin(prog * 8 + e * 2) * 8);
    const ey = iy - 10 - Math.round(prog * 28);
    rect(ctx, ex, ey, 2, 2, e % 2 === 0 ? '#fde047' : '#fb923c');
  }
  if (hovered) {
    rect(ctx, ix - 12, iy - 22, 24, 2, '#fde047');
  }
}

/** District 6E: 404 Starlight Zoo Archway */
function drawIsoZooArchway(
  ctx: CanvasRenderingContext2D,
  skyMode: SceneSkyMode,
  timeMs: number,
  hovered: boolean
): void {
  const x = 1398;
  const baseY = 894;
  const w = 104;
  const dim = skyMode === 'night' ? -0.2 : 0;

  // Twin carved stone gate pillars
  drawIsoOutlineBox(ctx, x, baseY - 62, 22, 62, shadeHex('#d6cbb8', dim), '#261d15');
  rect(ctx, x + 2, baseY - 60, 8, 58, shadeHex('#efe6d5', dim));
  drawIsoOutlineBox(ctx, x + w - 22, baseY - 62, 22, 62, shadeHex('#d6cbb8', dim), '#261d15');
  rect(ctx, x + w - 20, baseY - 60, 8, 58, shadeHex('#efe6d5', dim));

  // Ornate wrought-iron & starlight arch lintel spanning overhead
  drawIsoOutlineBox(ctx, x - 4, baseY - 82, w + 8, 22, '#1e1b4b', '#09090b');
  rect(ctx, x, baseY - 78, w, 14, '#312e81');
  // Golden "404" banner accent & glowing star crest
  rect(ctx, x + 20, baseY - 74, w - 40, 6, '#facc15');
  const tw = Math.sin(timeMs * 0.005) > 0;
  drawIsoOutlineBox(ctx, x + w * 0.5 - 10, baseY - 96, 20, 16, tw ? '#fef08a' : '#f59e0b', '#1e1b4b');

  // Pillar-top glowing orb lanterns
  for (const lx of [x + 11, x + w - 11]) {
    drawIsoOutlineBox(ctx, lx - 5, baseY - 72, 10, 10, '#fde047', '#261d15');
    if (skyMode !== 'day') {
      ctx.save();
      ctx.globalAlpha = 0.25;
      fillIsoEllipse(ctx, lx, baseY - 67, 16, 12, '#fde047');
      ctx.restore();
    }
  }
  if (hovered) {
    rect(ctx, x + 16, baseY - 100, w - 32, 2, '#fde047');
  }
}

const VALLEY_TO_TOWN_NPC_ID: Record<ValleyNpcId, TownNpcId> = {
  adong: 'fox_shopkeeper',
  maidou: 'corgi_farmer',
  laomu: 'beaver_angler',
  hongye: 'redfox_okami',
  wangcai: 'corgi_instructor',
  lingdu: 'snowleopard_gamer',
};

/** Unified High-Res 72×96 Koi-Density Furry Pixel Art for all 6 Valley NPCs (matching townNpcs.ts!) */
export function drawValleyIsoNpc(
  ctx: CanvasRenderingContext2D,
  npc: ValleyNpcDef,
  x: number,
  y: number,
  facing: 'left' | 'right',
  moving: boolean,
  timeMs: number,
  highlighted: boolean
): void {
  const townId = VALLEY_TO_TOWN_NPC_ID[npc.id];
  const runtime: TownNpcRuntime = {
    id: townId,
    name: npc.name,
    emoji: npc.emoji,
    title: npc.title,
    zone: 'yard',
    x,
    y,
    facing,
    walkPhase: moving ? (timeMs * 0.008) % 4 : 0,
    homeX: npc.homeX,
    minX: npc.homeX - npc.patrolDx,
    maxX: npc.homeX + npc.patrolDx,
    speed: 24,
    dir: facing === 'right' ? 1 : -1,
    pauseTimer: moving ? 0 : 1,
    greeting: npc.quotes[0] ?? '',
  };
  drawTownNpc(ctx, runtime, timeMs, highlighted, true);
}

// ============================================================================
// 7. Swimming Koi Fish & Rising Onsen Steam & Seasonal Atmospheric Particles
// ============================================================================

function drawPondKoiAndLotuses(
  ctx: CanvasRenderingContext2D,
  timeMs: number
): void {
  const t = timeMs * 0.001;
  // 4 swimming golden/vermilion koi inside the SW Koi Pond Lagoon
  const kois: ReadonlyArray<{ cx: number; cy: number; rx: number; ry: number; speed: number; col: string; phase: number }> = [
    { cx: 265, cy: 760, rx: 52, ry: 28, speed: 0.48, col: '#f97316', phase: 0 },
    { cx: 315, cy: 802, rx: 46, ry: 24, speed: -0.42, col: '#ef4444', phase: 1.8 },
    { cx: 220, cy: 790, rx: 38, ry: 22, speed: 0.55, col: '#facc15', phase: 3.1 },
    { cx: 368, cy: 774, rx: 34, ry: 18, speed: -0.5, col: '#fb7185', phase: 4.5 },
  ];
  for (const k of kois) {
    const a = t * k.speed + k.phase;
    const kx = Math.round(k.cx + Math.cos(a) * k.rx);
    const ky = Math.round(k.cy + Math.sin(a) * k.ry);
    const dx = -Math.sin(a) * Math.sign(k.speed);
    // Subtle dark submerged fish silhouette + bright koi back
    ctx.save();
    ctx.globalAlpha = 0.85;
    rect(ctx, kx - 4, ky - 2, 8, 4, k.col);
    rect(ctx, kx + (dx > 0 ? -7 : 4), ky - 1, 3, 2, '#fef3c7'); // tail flick
    px(ctx, kx + (dx > 0 ? 1 : -2), ky - 1, '#ffffff');
    ctx.restore();
  }

  // 5 blooming lotus & lily pad clusters
  const lotuses: ReadonlyArray<readonly [number, number, number, boolean]> = [
    [224, 714, 1, true],
    [186, 774, 2, false],
    [292, 826, 3, true],
    [384, 796, 4, true],
    [254, 766, 5, false],
  ];
  for (const [lx, ly, seed, flower] of lotuses) {
    drawIsoLotusCluster(ctx, lx, ly, timeMs, seed, flower);
  }
}

function drawOnsenSteamPuffs(ctx: CanvasRenderingContext2D, timeMs: number): void {
  const t = timeMs * 0.001;
  for (let i = 0; i < 8; i++) {
    const prog = (t * 0.36 + i * 0.125) % 1;
    const sx = 1214 + (i * 21) + Math.sin(prog * 5 + i) * 7;
    const sy = 286 - prog * 44;
    const r = 6 + Math.round(Math.sin(prog * Math.PI) * 7);
    ctx.save();
    ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.36;
    fillIsoEllipse(ctx, sx, sy, r, Math.max(3, Math.round(r * 0.6)), '#ffffff');
    ctx.restore();
  }
}

function drawSeasonalParticles(
  ctx: CanvasRenderingContext2D,
  camX: number,
  camY: number,
  skyMode: SceneSkyMode,
  season: TownSeason,
  timeMs: number
): void {
  const t = timeMs * 0.001;
  const count = 22;
  for (let i = 0; i < count; i++) {
    const seedX = hash2d(i, 701) * VALLEY_VIEW_W;
    const seedY = hash2d(i, 702) * VALLEY_VIEW_H;
    if (season === 'summer' && skyMode === 'night') {
      // Glowing summer fireflies
      const fx = (seedX + Math.sin(t * 0.9 + i * 2.1) * 28 + VALLEY_VIEW_W) % VALLEY_VIEW_W;
      const fy = (seedY + Math.cos(t * 0.7 + i * 1.7) * 20 + VALLEY_VIEW_H) % VALLEY_VIEW_H;
      const glow = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.4 + i));
      ctx.save();
      ctx.globalAlpha = glow * 0.32;
      fillIsoEllipse(ctx, fx, fy, 6, 6, '#bef264');
      ctx.globalAlpha = glow;
      rect(ctx, fx, fy, 2, 2, '#fef08a');
      ctx.restore();
    } else if (season === 'winter') {
      // Drifting pixel snowflakes
      const fx = (seedX + t * 14 + Math.sin(t * 1.6 + i) * 14 + VALLEY_VIEW_W * 4) % VALLEY_VIEW_W;
      const fy = (seedY + t * 26 + VALLEY_VIEW_H * 4) % VALLEY_VIEW_H;
      rect(ctx, fx, fy, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1, '#f8fafc');
    } else if (season === 'autumn') {
      // Floating crimson/gold maple leaves
      const fx = (seedX - t * 18 + Math.sin(t * 1.9 + i) * 18 + VALLEY_VIEW_W * 4) % VALLEY_VIEW_W;
      const fy = (seedY + t * 22 + VALLEY_VIEW_H * 4) % VALLEY_VIEW_H;
      const col = i % 3 === 0 ? '#ef4444' : i % 3 === 1 ? '#f97316' : '#facc15';
      rect(ctx, fx, fy, 3, 2, col);
    } else {
      // Spring sakura petals (shifted gently by camera parallax so they feel organic)
      const fx = (seedX - camX * 0.15 - t * 16 + Math.sin(t * 1.8 + i) * 16 + VALLEY_VIEW_W * 8) % VALLEY_VIEW_W;
      const fy = (seedY - camY * 0.15 + t * 19 + VALLEY_VIEW_H * 8) % VALLEY_VIEW_H;
      rect(ctx, fx, fy, 2, 2, i % 2 === 0 ? '#fbcfe8' : '#f9a8d4');
    }
  }
}

// ============================================================================
// 8. Main Frame Renderer (60fps Camera-Clipped + True Y-Sorted 2.5D Depth!)
// ============================================================================

export interface ValleyIsoRenderState {
  readonly camX: number;
  readonly camY: number;
  readonly skyMode: SceneSkyMode;
  readonly season: TownSeason;
  readonly timeMs: number;
  readonly hoveredId: string | null;
  readonly dynamicActors: readonly IsoRenderItem[];
  readonly renderVfx?: (ctx: CanvasRenderingContext2D) => void;
}

export function renderValleyIsoScene(
  ctx: CanvasRenderingContext2D,
  state: ValleyIsoRenderState
): void {
  const { camX, camY, skyMode, season, timeMs, hoveredId, dynamicActors, renderVfx } = state;
  const ix = Math.round(camX);
  const iy = Math.round(camY);
  const pal: IsoPalette = getIsoPalette(skyMode, season);

  // 1. Single GPU blit of the 1600×1040 cached static terrain clipped to the 640×360 camera!
  const terrain = getValleyTerrainCanvas(skyMode, season);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(terrain, ix, iy, VALLEY_VIEW_W, VALLEY_VIEW_H, 0, 0, VALLEY_VIEW_W, VALLEY_VIEW_H);

  // 2. Enter world-space coordinates shifted by (-ix, -iy)
  ctx.save();
  ctx.translate(-ix, -iy);

  // View culling margins in world coordinates
  const minX = ix - 160;
  const maxX = ix + VALLEY_VIEW_W + 160;
  const minY = iy - 180;
  const maxY = iy + VALLEY_VIEW_H + 180;
  const inView = (x: number, y: number, pad = 0) =>
    x >= minX - pad && x <= maxX + pad && y >= minY - pad && y <= maxY + pad;

  // 3. Under-Actor Animated Water Layer (Creek streaks, Koi Pond, Waterfall, Bridges Back, Pier)
  drawIsoJadeCreekAnimated(ctx, VALLEY_CREEK_POINTS, 23, pal, timeMs, 7);

  if (inView(300, 760, 180)) {
    drawPondKoiAndLotuses(ctx, timeMs);
    drawIsoPondPier(ctx, skyMode, timeMs, hoveredId === 'pond_pier');
  }

  if (inView(1280, 230, 180)) {
    drawIsoWaterfallCascade(ctx, 1230, 98, 68, 126, pal, timeMs, season, skyMode);
    drawIsoWaterfallIslet(ctx, 1320, 250, pal, skyMode, timeMs, season);
    // Floating 2× Koi-density Onsen Rubber Duck & Floating Hinoki Sake Tray inside mineral bath!
    ctx.save();
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;
    drawOnsenRubberDuck(ctx, 2448, 548, timeMs);
    drawFloatingSakeTray(ctx, 2556, 566, timeMs, season);
    ctx.restore();
    drawIsoShishiOdoshi(ctx, 1202, 234, timeMs);
    drawOnsenSteamPuffs(ctx, timeMs);
  }

  if (inView(VALLEY_EAST_BRIDGE.cx, VALLEY_EAST_BRIDGE.cy, 80)) {
    drawIsoArchBridgeBack(ctx, VALLEY_EAST_BRIDGE, skyMode, timeMs);
  }
  if (inView(VALLEY_CENTRAL_BRIDGE.cx, VALLEY_CENTRAL_BRIDGE.cy, 90)) {
    drawIsoArchBridgeBack(ctx, VALLEY_CENTRAL_BRIDGE, skyMode, timeMs);
  }

  // 4. Build True Y-Sorted 2.5D Render Queue!
  const items: IsoRenderItem[] = [...dynamicActors];

  // Front railings of both bridges (drawn OVER actors crossing the bridge deck!)
  if (inView(VALLEY_CENTRAL_BRIDGE.cx, VALLEY_CENTRAL_BRIDGE.cy, 90)) {
    items.push({
      sortY: VALLEY_CENTRAL_BRIDGE.cy + 36,
      draw: (c) => drawIsoArchBridgeFront(c, VALLEY_CENTRAL_BRIDGE, skyMode, timeMs),
    });
  }
  if (inView(VALLEY_EAST_BRIDGE.cx, VALLEY_EAST_BRIDGE.cy, 80)) {
    items.push({
      sortY: VALLEY_EAST_BRIDGE.cy + 28,
      draw: (c) => drawIsoArchBridgeFront(c, VALLEY_EAST_BRIDGE, skyMode, timeMs),
    });
  }

  // District 1: 2× Museum-Grade Dongdong Cabin, Red Mailbox, Koi Park Bench, Notice Board, Roadside Shrine
  if (inView(800, 380, 160)) {
    items.push({
      sortY: 424,
      draw: (c) =>
        drawHiResCabinLandmark(c, 800, 424, skyMode, season, timeMs, '东东的小屋', hoveredId === 'cabin_home', 0.45),
    });
  }
  if (inView(912, 434)) {
    items.push({ sortY: 436, draw: (c) => drawHiResMailboxLandmark(c, 912, 436, season, 0.48) });
  }
  if (inView(922, 456)) {
    items.push({ sortY: 458, draw: (c) => drawKoiWoodBench(c, 922, 458, 'park') });
  }
  if (inView(670, 456)) {
    items.push({ sortY: 458, draw: (c) => drawIsoNoticeBoard(c, 670, 456) });
  }
  if (inView(956, 424)) {
    items.push({ sortY: 430, draw: (c) => drawIsoRoadsideShrine(c, 956, 424, skyMode, timeMs) });
  }

  // District 2: 2× Museum-Grade Gambrel Red Barn, Dutch Stone Windmill, Raised Crop Beds (with Scarecrow & Hen!)
  if (inView(216, 270, 140)) {
    items.push({
      sortY: 322,
      draw: (c) => drawHiResBarnLandmark(c, 216, 322, season, timeMs, 0.48),
    });
  }
  if (inView(465, 250, 140)) {
    items.push({
      sortY: 318,
      draw: (c) => drawHiResWindmillLandmark(c, 465, 318, season, timeMs, 0.48),
    });
  }
  if (inView(280, 415, 160)) {
    items.push({
      sortY: 456,
      draw: (c) => drawHiResCropBedsLandmark(c, 280, 456, season, timeMs, [3, 3, 2, 3, 2, 3], 0.48),
    });
  }

  // District 3: 2× Koi-Density Dock Viewing Bench
  if (inView(498, 798)) {
    items.push({ sortY: 800, draw: (c) => drawKoiWoodBench(c, 498, 800, 'dock') });
  }

  // District 4: 2× Koi-Density Hinoki Onsen Bench & Campfire
  if (inView(1326, 398)) {
    items.push({ sortY: 400, draw: (c) => drawKoiWoodBench(c, 1326, 400, 'onsen') });
  }
  if (inView(1410, 368)) {
    items.push({
      sortY: 374,
      draw: (c) => drawIsoCampfire(c, 1410, 368, skyMode, timeMs, hoveredId === 'onsen_campfire'),
    });
  }

  // District 5: 2× Museum-Grade Cobalt-Tiled Forest Station Pavilion (with Owl Agent 阿彻 & Red Vending!) + K404 Express
  if (inView(758, 780, 160)) {
    items.push({
      sortY: 832,
      draw: (c) => drawHiResForestStationLandmark(c, 758, 832, skyMode, season, timeMs, 0.44),
    });
  }
  if (inView(890, 890, 180)) {
    items.push({
      sortY: 930,
      draw: (c) => drawHiResK404TrainLandmark(c, 772, 930, skyMode, timeMs, 0.48),
    });
  }

  // District 6: 2× Museum-Grade Night Market Trio (Fox Ramen + Gacha Boutique + Neon Arcade), Koi Wishing Fountain & 404 Zoo Gate
  if (inView(1156, 646, 130)) {
    items.push({
      sortY: 692,
      draw: (c) => drawHiResRamenStallLandmark(c, 1156, 692, skyMode, season, timeMs, 0.44),
    });
  }
  if (inView(1314, 642, 130)) {
    items.push({
      sortY: 688,
      draw: (c) => drawHiResGachaStallLandmark(c, 1314, 688, skyMode, season, timeMs, hoveredId === 'market_gacha', 0.44),
    });
  }
  if (inView(1466, 650, 130)) {
    items.push({
      sortY: 694,
      draw: (c) => drawHiResArcadeStallLandmark(c, 1466, 694, skyMode, season, timeMs, 0.44),
    });
  }
  if (inView(1260, 818, 90)) {
    items.push({
      sortY: 826,
      draw: (c) => drawKoiWishingFountain(c, 1260, 826, timeMs / 1000),
    });
  }
  if (inView(1450, 860, 90)) {
    items.push({
      sortY: 894,
      draw: (c) => drawIsoZooArchway(c, skyMode, timeMs, hoveredId === 'market_zoo'),
    });
  }

  // Stone Tōrō Lanterns & Timber Hanging Lamp Posts
  for (const t of VALLEY_TORO_LANTERNS) {
    if (inView(t.x, t.y)) {
      items.push({ sortY: t.y, draw: (c) => drawIsoStoneToro(c, t.x, t.y, skyMode, timeMs) });
    }
  }
  for (const lp of VALLEY_LAMP_POSTS) {
    if (inView(lp.x, lp.y)) {
      items.push({ sortY: lp.y, draw: (c) => drawIsoHangingLampPost(c, lp.x, lp.y, skyMode, timeMs) });
    }
  }

  // Hero Trees & Swaying Bamboo Groves
  for (const tr of VALLEY_TREES) {
    if (inView(tr.x, tr.y, 40)) {
      items.push({
        sortY: tr.y,
        draw: (c) => drawIsoHeroTree(c, tr.x, tr.y, tr.species, tr.scale, tr.seed, skyMode),
      });
    }
  }
  for (const bm of VALLEY_BAMBOO) {
    if (inView(bm.x, bm.y, 24)) {
      items.push({
        sortY: bm.y,
        draw: (c) => drawIsoBambooGrove(c, bm.x, bm.y, bm.stalks, bm.h, timeMs, bm.seed, skyMode),
      });
    }
  }

  // Sort strictly by ground-anchor Y (painter's algorithm for authentic 2.5D occlusion)
  items.sort((a, b) => a.sortY - b.sortY);
  for (let i = 0; i < items.length; i++) {
    items[i].draw(ctx);
  }

  // 5. World-space interaction VFX (hearts, bell waves, coin toss arcs, feedback pills)
  if (renderVfx) {
    renderVfx(ctx);
  }

  ctx.restore();

  // 6. Screen-space seasonal atmospheric particles (petals / leaves / snowflakes / fireflies)
  drawSeasonalParticles(ctx, ix, iy, skyMode, season, timeMs);

  // 7. Gentle Sunset / Night atmosphere wash
  if (pal.ambientAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = pal.ambientAlpha;
    ctx.fillStyle = pal.ambientOverlay;
    ctx.fillRect(0, 0, VALLEY_VIEW_W, VALLEY_VIEW_H);
    ctx.restore();
  }
}
