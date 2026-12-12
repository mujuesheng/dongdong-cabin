/**
 * 📘 Walkable Koi-Fish-Density Overworld Story Landmark Plazas for 《东东的小屋》
 *
 * 3 Ultra-Detailed 640x360 (rendered at 2x native 1280x720) Story Plazas:
 *  - `school`    🏫 绒谷第一学园（枫影古巷学园镇） — 《重启高三》银耳雪狐「苏晴」
 *  - `zhaosheng` 🏢 昭盛绒光集团大楼（绒海市金融港） — 《真假千金》优雅黑豹总裁「沈昭宁」
 *  - `fortress`  🏚️ 雾岭三层老宅堡垒（雾岭云杉荒原） — 《末世重生》热血柴犬「林越」& 白眉老柴爷爷
 *
 * Performance rule: STRICTLY ZERO canvas blur! All glows, spotlights, rift
 * auras, and window reflections use crisp layered translucent alpha polygons &
 * micro-pixel stipples for silky 60fps on desktop, tablet, and mobile.
 */

import type { CharacterConfig, PetConfig } from './character';
import type { ZoneCollisionMap } from './collision';
import type { SkyMode } from '../components/PixelCabinExterior';
import type { TownSeason } from './townSeason';
import { drawWorldCharacter, drawWorldPet, hash2d } from './pixelRenderer';
import {
  drawInteractiveWorldCharacter,
  type WorldPlayerActionState,
} from './worldInteractions';
import { drawPetSpeechBubble } from './petEmotes';
import { drawPlayerEmote, type ActivePlayerEmote } from './playerEmotes';
import {
  applyPixelcoreSceneLighting,
  type PixelcoreLightingPreset,
} from './pixelcoreLighting2D';

export type StoryLandmarkZone = 'school' | 'zhaosheng' | 'fortress';

export const LANDMARK_W = 640;
export const LANDMARK_H = 360;

// ============================================================================
// 1. Landmark Metadata, Hotspots & Collision Maps
// ============================================================================

export interface LandmarkHotspotDef {
  readonly id: string;
  readonly emoji: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly subLabel: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tagX: number;
  readonly tagY: number;
  readonly walkX: number;
  readonly walkY: number;
  readonly accent: string;
}

export interface LandmarkMeta {
  readonly id: StoryLandmarkZone;
  readonly name: string;
  readonly shortName: string;
  readonly regionName: string;
  readonly emoji: string;
  readonly bgHex: string;
  readonly borderClass: string;
  readonly accentHex: string;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly petSpawnX: number;
  readonly petSpawnY: number;
  readonly walkFloorMinY: number;
  readonly petLines: readonly string[];
  readonly welcomeToast: string;
}

export const STORY_LANDMARK_META: Readonly<Record<StoryLandmarkZone, LandmarkMeta>> = {
  school: {
    id: 'school',
    name: '绒谷第一学园',
    shortName: '第一学园',
    regionName: '枫影古巷学园镇',
    emoji: '🏫',
    bgHex: '#181422',
    borderClass: 'md:border-amber-800/75',
    accentHex: '#38bdf8',
    spawnX: 112,
    spawnY: 306,
    petSpawnX: 84,
    petSpawnY: 312,
    walkFloorMinY: 234,
    petLines: [
      '狐狸姐姐旁边的蓝光书页好神奇！📘',
      '距高考还有30天，主人也要加油呀～',
      '钟楼报时叮当响，好好听！🔔',
      '光荣榜上金闪闪的，好想上榜呀✨',
      '枫影古巷的风里有淡淡粉笔香～',
    ],
    welcomeToast: '🏫 抵达「绒谷第一学园」！去找银耳雪狐「苏晴」开启《重启高三》剧情副本吧📘',
  },
  zhaosheng: {
    id: 'zhaosheng',
    name: '昭盛绒光集团大楼',
    shortName: '昭盛集团',
    regionName: '绒海市金融港',
    emoji: '🏢',
    bgHex: '#100c1e',
    borderClass: 'md:border-violet-700/75',
    accentHex: '#c084fc',
    spawnX: 102,
    spawnY: 308,
    petSpawnX: 74,
    petSpawnY: 314,
    walkFloorMinY: 238,
    petLines: [
      '黑豹姐姐穿风衣也太飒了吧！🐆✨',
      '星光喷泉的水花亮晶晶的～⛲',
      '那辆紫金专车可以蹭一下副驾吗🚗',
      'Z-CAPITAL +404%！好厉害的数字！',
      '金融港的夜景像星河洒在大楼上🌃',
    ],
    welcomeToast: '🏢 抵达「昭盛绒光集团大楼」！优雅黑豹总裁「沈昭宁」正在星光广场等候👑',
  },
  fortress: {
    id: 'fortress',
    name: '雾岭三层老宅堡垒',
    shortName: '雾岭老宅',
    regionName: '雾岭云杉荒原',
    emoji: '🏚️',
    bgHex: '#111a24',
    borderClass: 'md:border-amber-700/75',
    accentHex: '#f59e0b',
    spawnX: 118,
    spawnY: 312,
    petSpawnX: 90,
    petSpawnY: 316,
    walkFloorMinY: 242,
    petLines: [
      '柴犬哥哥和老柴爷爷好有安全感！🐕',
      '物资箱里是不是藏着肉罐头呀🍖',
      '屋顶上种的小白菜在晒太阳能呢☀️',
      '这扇焊死的铁门看起来超级结实🛡️',
      '烟囱飘着暖呼呼的柴火香～🔥',
    ],
    welcomeToast: '🏚️ 抵达「雾岭三层老宅堡垒」！快找柴犬「林越」与爷爷查看末世囤货清单🛡️',
  },
};

export const STORY_LANDMARK_HOTSPOTS: Readonly<Record<StoryLandmarkZone, readonly LandmarkHotspotDef[]>> = {
  school: [
    {
      id: 'back_map',
      emoji: '🚏',
      label: '校门公交站牌',
      shortLabel: '公交站',
      subLabel: '世界地图 / 回小屋',
      x: 18,
      y: 214,
      w: 58,
      h: 74,
      tagX: 52,
      tagY: 204,
      walkX: 64,
      walkY: 288,
      accent: '#fbbf24',
    },
    {
      id: 'countdown_board',
      emoji: '📋',
      label: '高考倒计时牌',
      shortLabel: '倒计时牌',
      subLabel: '每日励志打卡 +8🍯',
      x: 102,
      y: 196,
      w: 76,
      h: 64,
      tagX: 140,
      tagY: 185,
      walkX: 144,
      walkY: 270,
      accent: '#fb923c',
    },
    {
      id: 'honor_roll',
      emoji: '🏆',
      label: '学园光荣榜',
      shortLabel: '光荣榜',
      subLabel: '查看通关状态与状元匾',
      x: 244,
      y: 186,
      w: 94,
      h: 62,
      tagX: 291,
      tagY: 174,
      walkX: 292,
      walkY: 258,
      accent: '#fde047',
    },
    {
      id: 'campusBell',
      emoji: '🔔',
      label: '学园黄铜钟亭',
      shortLabel: '黄铜钟',
      subLabel: '敲响下课黄铜钟',
      x: 356,
      y: 204,
      w: 40,
      h: 50,
      tagX: 376,
      tagY: 192,
      walkX: 374,
      walkY: 266,
      accent: '#fde047',
    },
    {
      id: 'story_npc',
      emoji: '🦊',
      label: '苏晴 · 剧情副本',
      shortLabel: '苏晴 📘',
      subLabel: '开启《重启高三》11幕副本',
      x: 398,
      y: 204,
      w: 104,
      h: 82,
      tagX: 448,
      tagY: 192,
      walkX: 404,
      walkY: 288,
      accent: '#38bdf8',
    },
    {
      id: 'campusBench',
      emoji: '🪑',
      label: '校园樱花长椅',
      shortLabel: '樱花长椅',
      subLabel: '落座小憩 · 摇落樱花瓣',
      x: 540,
      y: 256,
      w: 66,
      h: 34,
      tagX: 574,
      tagY: 240,
      walkX: 574,
      walkY: 290,
      accent: '#f9a8d4',
    },
  ],
  zhaosheng: [
    {
      id: 'plazaBench',
      emoji: '🪑',
      label: '大理石广场长椅',
      shortLabel: '广场长椅',
      subLabel: '悠闲落座 · 欣赏金融港',
      x: 54,
      y: 258,
      w: 64,
      h: 32,
      tagX: 86,
      tagY: 244,
      walkX: 88,
      walkY: 294,
      accent: '#e2e8f0',
    },
    {
      id: 'tower_lobby',
      emoji: '📊',
      label: '昭盛股权公示屏',
      shortLabel: '股权大厅',
      subLabel: '查看商战背景线索',
      x: 84,
      y: 176,
      w: 92,
      h: 72,
      tagX: 130,
      tagY: 166,
      walkX: 130,
      walkY: 258,
      accent: '#38bdf8',
    },
    {
      id: 'fountain',
      emoji: '⛲',
      label: '昭盛星晶喷泉',
      shortLabel: '星晶喷泉',
      subLabel: '抛许愿金币 · 每日 +10🍯',
      x: 218,
      y: 222,
      w: 108,
      h: 64,
      tagX: 272,
      tagY: 208,
      walkX: 246,
      walkY: 294,
      accent: '#67e8f9',
    },
    {
      id: 'story_npc',
      emoji: '🐆',
      label: '沈昭宁 · 剧情副本',
      shortLabel: '沈昭宁 👑',
      subLabel: '《真假千金》预告档案',
      x: 386,
      y: 202,
      w: 106,
      h: 82,
      tagX: 438,
      tagY: 190,
      walkX: 392,
      walkY: 286,
      accent: '#c084fc',
    },
    {
      id: 'luxury_car',
      emoji: '🚗',
      label: '星穹总裁专车',
      shortLabel: '星穹专车',
      subLabel: '趣味互动 · 检视豪车',
      x: 500,
      y: 256,
      w: 124,
      h: 62,
      tagX: 562,
      tagY: 244,
      walkX: 492,
      walkY: 308,
      accent: '#fbbf24',
    },
  ],
  fortress: [
    {
      id: 'gate_barricade',
      emoji: '🚪',
      label: '焊死钢铁大门',
      shortLabel: '钢铁大门',
      subLabel: '查看堡垒防御值',
      x: 16,
      y: 204,
      w: 68,
      h: 80,
      tagX: 56,
      tagY: 192,
      walkX: 88,
      walkY: 290,
      accent: '#94a3b8',
    },
    {
      id: 'supply_crates',
      emoji: '📦',
      label: '72小时物资囤积箱',
      shortLabel: '物资囤积箱',
      subLabel: '每日清点物资 +10🍯',
      x: 112,
      y: 244,
      w: 84,
      h: 58,
      tagX: 154,
      tagY: 232,
      walkX: 198,
      walkY: 292,
      accent: '#fbbf24',
    },
    {
      id: 'solar_garden',
      emoji: '🌱',
      label: '屋顶太阳能菜园',
      shortLabel: '太阳能菜园',
      subLabel: '检查光伏板与水培菜圃',
      x: 224,
      y: 122,
      w: 118,
      h: 120,
      tagX: 282,
      tagY: 112,
      walkX: 282,
      walkY: 264,
      accent: '#4ade80',
    },
    {
      id: 'story_npc',
      emoji: '🐕',
      label: '林越与爷爷 · 剧情副本',
      shortLabel: '林越&爷爷 🛡️',
      subLabel: '《末世重生》囤货档案',
      x: 374,
      y: 204,
      w: 128,
      h: 82,
      tagX: 438,
      tagY: 192,
      walkX: 372,
      walkY: 290,
      accent: '#f59e0b',
    },
    {
      id: 'fortressCampfire',
      emoji: '🔥',
      label: '户外铁桶篝火',
      shortLabel: '铁桶篝火',
      subLabel: '蹲下烤手取暖 · 添柴火',
      x: 516,
      y: 264,
      w: 52,
      h: 46,
      tagX: 542,
      tagY: 252,
      walkX: 516,
      walkY: 294,
      accent: '#fb923c',
    },
  ],
};

export const STORY_LANDMARK_COLLISIONS: Readonly<Record<StoryLandmarkZone, ZoneCollisionMap>> = {
  school: {
    bounds: { x: 18, y: 244, w: 604, h: 102 },
    blocked: [
      // Bus stop post on far left
      { x: 24, y: 242, w: 30, h: 30 },
      // Countdown board wooden base
      { x: 112, y: 242, w: 58, h: 16 },
      // Honor roll showcase base
      { x: 256, y: 240, w: 72, h: 12 },
      // Campus brass bell pavilion base
      { x: 364, y: 240, w: 24, h: 12 },
      // Su Qing + Sapphire Storybook Rift footprint
      { x: 422, y: 252, w: 68, h: 24 },
      // Right maple planter + sakura bench
      { x: 544, y: 244, w: 68, h: 34 },
    ],
  },
  zhaosheng: {
    bounds: { x: 18, y: 248, w: 604, h: 98 },
    blocked: [
      // Left marble plaza bench
      { x: 60, y: 266, w: 54, h: 16 },
      // Tiered Starlight Crystal Fountain basin (walk all the way around!)
      { x: 224, y: 250, w: 96, h: 34 },
      // Shen Zhaoning + Violet-Gold Rift footprint
      { x: 406, y: 252, w: 78, h: 24 },
      // Parked Executive Starlight Sedan
      { x: 506, y: 274, w: 114, h: 36 },
    ],
  },
  fortress: {
    bounds: { x: 22, y: 252, w: 598, h: 94 },
    blocked: [
      // Steel barricade gate & sandbags on far left
      { x: 18, y: 248, w: 52, h: 34 },
      // Stacked 72-hour supply crates
      { x: 114, y: 256, w: 74, h: 36 },
      // Lin Yue, Grandpa Shiba & Amber Rift footprint
      { x: 386, y: 254, w: 104, h: 24 },
      // Outdoor steel drum campfire
      { x: 528, y: 280, w: 26, h: 18 },
      // Right firewood & snowdrift pile
      { x: 548, y: 252, w: 72, h: 32 },
    ],
  },
};

// ============================================================================
// 2. Shared Micro-Pixel Primitives (Pure Layered Alpha, Zero Blur!)
// ============================================================================

function fillR(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawBevelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  hi: string,
  sh: string,
  outline = '#1c120c'
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = outline;
  ctx.fillRect(rx, ry, rw, rh);
  if (rw > 2 && rh > 2) {
    ctx.fillStyle = fill;
    ctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);
    ctx.fillStyle = hi;
    ctx.fillRect(rx + 1, ry + 1, rw - 2, 1);
    ctx.fillRect(rx + 1, ry + 1, 1, rh - 3);
    ctx.fillStyle = sh;
    ctx.fillRect(rx + 1, ry + rh - 2, rw - 2, 1);
    ctx.fillRect(rx + rw - 2, ry + 2, 1, rh - 3);
  }
}

/**
 * Layered translucent alpha halo for lamps, portals, fountains, and windows.
 */
function drawLayeredHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rgb: string,
  maxAlpha: number,
  rings = 3
) {
  for (let i = rings; i >= 1; i--) {
    const r = (radius * i) / rings;
    const alpha = maxAlpha * (1 - (i - 1) / (rings + 0.4)) * 0.52;
    ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

interface SeasonPalette {
  foliageDark: string;
  foliageMid: string;
  foliageLight: string;
  foliageHighlight: string;
  grassBase: string;
  grassLight: string;
  grassDark: string;
  particleColors: readonly string[];
  snowCap: boolean;
}

function getSeasonPalette(season: TownSeason, skyMode: SkyMode): SeasonPalette {
  const night = skyMode === 'night';
  const sunset = skyMode === 'sunset';
  if (season === 'spring') {
    return {
      foliageDark: night ? '#6b274b' : sunset ? '#b5456c' : '#db5b89',
      foliageMid: night ? '#9d3e6e' : sunset ? '#e8799d' : '#f472b6',
      foliageLight: night ? '#c26996' : '#fbcfe8',
      foliageHighlight: night ? '#e8a8c8' : '#fff1f5',
      grassBase: night ? '#1c4232' : sunset ? '#4e773e' : '#539447',
      grassLight: night ? '#275742' : sunset ? '#759c4d' : '#74b857',
      grassDark: night ? '#132e23' : '#3a6e34',
      particleColors: ['#fbcfe8', '#f9a8d4', '#fff1f2'],
      snowCap: false,
    };
  }
  if (season === 'summer') {
    return {
      foliageDark: night ? '#103528' : sunset ? '#1e5838' : '#1b5e38',
      foliageMid: night ? '#1a523c' : sunset ? '#2e7d47' : '#2f8a4c',
      foliageLight: night ? '#2a7554' : sunset ? '#6ba353' : '#52b862',
      foliageHighlight: night ? '#489970' : '#a7e887',
      grassBase: night ? '#153b2c' : sunset ? '#487539' : '#438f44',
      grassLight: night ? '#215440' : sunset ? '#6b9a49' : '#65b856',
      grassDark: night ? '#0e281d' : '#2e6830',
      particleColors: night ? ['#fef08a', '#bef264', '#fde047'] : ['#d9f99d', '#fef9c3', '#bbf7d0'],
      snowCap: false,
    };
  }
  if (season === 'autumn') {
    return {
      foliageDark: night ? '#5c1d18' : '#991b1b',
      foliageMid: night ? '#8f301e' : '#dc2626',
      foliageLight: night ? '#ba5a25' : '#f97316',
      foliageHighlight: night ? '#d98b32' : '#fbbf24',
      grassBase: night ? '#3c3420' : sunset ? '#8c6932' : '#947838',
      grassLight: night ? '#54482a' : '#b89444',
      grassDark: night ? '#292214' : '#6e5624',
      particleColors: ['#ef4444', '#f97316', '#fbbf24'],
      snowCap: false,
    };
  }
  // winter
  return {
    foliageDark: night ? '#273a4f' : '#475e75',
    foliageMid: night ? '#3f5a75' : '#6f8aa6',
    foliageLight: night ? '#7f9cb8' : '#cbd5e1',
    foliageHighlight: night ? '#cbd5e1' : '#f8fafc',
    grassBase: night ? '#6f859e' : sunset ? '#c8c0cf' : '#dbe6f2',
    grassLight: night ? '#94acc4' : '#f1f5f9',
    grassDark: night ? '#4f657d' : '#b5c7db',
    particleColors: ['#ffffff', '#e0f2fe', '#bae6fd'],
    snowCap: true,
  };
}

function drawSharedSky(
  ctx: CanvasRenderingContext2D,
  skyMode: SkyMode,
  timeMs: number,
  horizonY: number,
  tint: 'school' | 'zhaosheng' | 'fortress'
) {
  const grad = ctx.createLinearGradient(0, 0, 0, horizonY);
  if (skyMode === 'day') {
    if (tint === 'zhaosheng') {
      grad.addColorStop(0, '#1e4fa3');
      grad.addColorStop(0.55, '#4b92e3');
      grad.addColorStop(1, '#c4e4ff');
    } else if (tint === 'fortress') {
      grad.addColorStop(0, '#366291');
      grad.addColorStop(0.55, '#72a1c9');
      grad.addColorStop(1, '#d8ebf7');
    } else {
      grad.addColorStop(0, '#2b70c9');
      grad.addColorStop(0.55, '#68b4f2');
      grad.addColorStop(1, '#d8f0ff');
    }
  } else if (skyMode === 'sunset') {
    if (tint === 'zhaosheng') {
      grad.addColorStop(0, '#28154a');
      grad.addColorStop(0.42, '#7e2a6b');
      grad.addColorStop(0.78, '#ea5858');
      grad.addColorStop(1, '#fcd38d');
    } else {
      grad.addColorStop(0, '#362359');
      grad.addColorStop(0.45, '#a63e5c');
      grad.addColorStop(0.78, '#f07c4f');
      grad.addColorStop(1, '#fde08d');
    }
  } else {
    if (tint === 'zhaosheng') {
      grad.addColorStop(0, '#070616');
      grad.addColorStop(0.55, '#151238');
      grad.addColorStop(1, '#2a1f52');
    } else if (tint === 'fortress') {
      grad.addColorStop(0, '#07101f');
      grad.addColorStop(0.55, '#122642');
      grad.addColorStop(1, '#1e3a59');
    } else {
      grad.addColorStop(0, '#0b1026');
      grad.addColorStop(0.55, '#1a244f');
      grad.addColorStop(1, '#2d3b6e');
    }
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LANDMARK_W, horizonY + 8);

  // Stars & crescent moon at night
  if (skyMode === 'night') {
    for (let i = 0; i < 64; i++) {
      const sx = Math.floor(hash2d(i, 11) * LANDMARK_W);
      const sy = Math.floor(hash2d(i, 19) * (horizonY - 24));
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(timeMs * 0.0022 + i * 1.37));
      const sz = i % 7 === 0 ? 2 : 1;
      ctx.fillStyle = `rgba(254, 249, 195, ${twinkle.toFixed(2)})`;
      ctx.fillRect(sx, sy, sz, sz);
    }
    // Moon
    const mx = tint === 'zhaosheng' ? 520 : 492;
    const my = 44;
    drawLayeredHalo(ctx, mx, my, 28, '254, 243, 199', 0.25, 3);
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(mx, my, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tint === 'zhaosheng' ? '#0c0a24' : '#0f1838';
    ctx.beginPath();
    ctx.arc(mx + 5, my - 3, 10, 0, Math.PI * 2);
    ctx.fill();
  } else if (skyMode === 'sunset') {
    const sx = tint === 'zhaosheng' ? 496 : 482;
    const sy = 96;
    drawLayeredHalo(ctx, sx, sy, 44, '253, 186, 116', 0.35, 4);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(sx, sy, 15, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sx = tint === 'fortress' ? 524 : 504;
    const sy = 44;
    drawLayeredHalo(ctx, sx, sy, 34, '254, 249, 195', 0.32, 3);
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(sx, sy, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft pixel clouds drifting gently
  const cloudColor =
    skyMode === 'night'
      ? 'rgba(71, 85, 130, 0.34)'
      : skyMode === 'sunset'
      ? 'rgba(253, 186, 140, 0.56)'
      : 'rgba(255, 255, 255, 0.84)';
  const cloudShade =
    skyMode === 'night'
      ? 'rgba(42, 52, 92, 0.38)'
      : skyMode === 'sunset'
      ? 'rgba(217, 119, 110, 0.48)'
      : 'rgba(203, 224, 245, 0.65)';

  for (let c = 0; c < 5; c++) {
    const speed = 0.004 + (c % 3) * 0.002;
    const cx = ((hash2d(c, 31) * 700 + timeMs * speed) % (LANDMARK_W + 110)) - 60;
    const cy = 26 + c * 17 + Math.sin(timeMs * 0.0005 + c) * 2;
    const cw = 42 + (c % 3) * 18;
    fillR(ctx, cx + 2, cy + 5, cw - 4, 6, cloudShade);
    fillR(ctx, cx, cy + 3, cw, 5, cloudColor);
    fillR(ctx, cx + 6, cy - 1, cw - 14, 5, cloudColor);
    fillR(ctx, cx + 12, cy - 4, Math.max(10, cw - 28), 4, cloudColor);
  }
}

function drawSeasonalParticles(
  ctx: CanvasRenderingContext2D,
  season: TownSeason,
  skyMode: SkyMode,
  timeMs: number
) {
  const pal = getSeasonPalette(season, skyMode);
  const count = season === 'winter' ? 42 : 24;
  for (let i = 0; i < count; i++) {
    const seedX = hash2d(i, 701) * LANDMARK_W;
    const seedY = hash2d(i, 709) * LANDMARK_H;
    const col = pal.particleColors[i % pal.particleColors.length];
    if (season === 'summer' && skyMode === 'night') {
      // Gentle fireflies drifting over plaza
      const fx = (seedX + Math.sin(timeMs * 0.001 + i) * 24 + LANDMARK_W) % LANDMARK_W;
      const fy = 140 + ((seedY + Math.cos(timeMs * 0.0014 + i * 2) * 16) % 200);
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(timeMs * 0.004 + i * 1.7));
      ctx.fillStyle = `rgba(254, 240, 138, ${(pulse * 0.35).toFixed(2)})`;
      ctx.fillRect(Math.round(fx - 2), Math.round(fy - 2), 5, 5);
      ctx.fillStyle = `rgba(254, 249, 195, ${pulse.toFixed(2)})`;
      ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
    } else if (season === 'winter') {
      const fallSpeed = 0.018 + (i % 4) * 0.005;
      const fx = (seedX + Math.sin(timeMs * 0.0012 + i) * 18 + timeMs * 0.006) % LANDMARK_W;
      const fy = (seedY + timeMs * fallSpeed) % LANDMARK_H;
      const sz = i % 5 === 0 ? 2 : 1.5;
      fillR(ctx, fx, fy, sz, sz, col);
    } else {
      // Drifting sakura petals / autumn maple leaves / summer motes
      const fallSpeed = 0.012 + (i % 3) * 0.004;
      const drift = Math.sin(timeMs * 0.0018 + i * 1.3) * 22;
      const fx = (seedX + timeMs * 0.014 + drift) % LANDMARK_W;
      const fy = (seedY + timeMs * fallSpeed) % LANDMARK_H;
      const w = season === 'autumn' ? 3 : 2;
      const h = 2;
      fillR(ctx, fx, fy, w, h, col);
      if (season === 'autumn' && i % 2 === 0) {
        fillR(ctx, fx + 1, fy - 1, 1, 1, '#fef08a');
      }
    }
  }
}

/**
 * Lush layered Koi-density pixel tree (adapts to spring cherry, summer lush, autumn maple, winter snow).
 */
function drawSeasonalTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number,
  pal: SeasonPalette,
  timeMs: number,
  seed: number
) {
  const sway = Math.sin(timeMs * 0.0018 + seed) * 1.4 * scale;
  const trunkW = Math.max(5, Math.round(7 * scale));
  const trunkH = Math.round(28 * scale);

  // Ground shadow
  ctx.fillStyle = 'rgba(18, 12, 10, 0.24)';
  ctx.fillRect(Math.round(cx - 16 * scale), Math.round(baseY - 3), Math.round(32 * scale), 6);

  // Bark trunk with wood grain
  drawBevelPanel(
    ctx,
    cx - trunkW / 2,
    baseY - trunkH,
    trunkW,
    trunkH,
    '#6b4226',
    '#8c5a37',
    '#472a16',
    '#24140a'
  );
  // Branches
  fillR(ctx, cx - trunkW / 2 - 4 * scale, baseY - trunkH + 4, 5 * scale, 3, '#57351e');
  fillR(ctx, cx + trunkW / 2 - 1, baseY - trunkH + 6, 5 * scale, 3, '#57351e');

  // Layered canopy clusters (back-to-front for lush volumetric depth)
  const clusters: [number, number, number][] = [
    [-13 * scale + sway * 0.5, -trunkH - 4 * scale, 13 * scale],
    [13 * scale + sway * 0.5, -trunkH - 2 * scale, 12 * scale],
    [0 + sway, -trunkH - 14 * scale, 16 * scale],
    [-9 * scale + sway * 0.8, -trunkH - 11 * scale, 12 * scale],
    [10 * scale + sway * 0.8, -trunkH - 10 * scale, 12 * scale],
  ];

  // Outline silhouette
  ctx.fillStyle = '#1d1216';
  for (const [ox, oy, r] of clusters) {
    ctx.beginPath();
    ctx.arc(cx + ox, baseY + oy, r + 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Dark base foliage
  ctx.fillStyle = pal.foliageDark;
  for (const [ox, oy, r] of clusters) {
    ctx.beginPath();
    ctx.arc(cx + ox, baseY + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Mid foliage shifted slightly up
  ctx.fillStyle = pal.foliageMid;
  for (const [ox, oy, r] of clusters) {
    ctx.beginPath();
    ctx.arc(cx + ox - 0.5, baseY + oy - 2 * scale, r * 0.84, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bright sunlit leaf clusters
  ctx.fillStyle = pal.foliageLight;
  for (let i = 0; i < clusters.length; i++) {
    const [ox, oy, r] = clusters[i];
    ctx.beginPath();
    ctx.arc(cx + ox - 2 * scale, baseY + oy - 4.2 * scale, r * 0.56, 0, Math.PI * 2);
    ctx.fill();
  }
  // Micro-pixel highlights / snow dusting
  for (let i = 0; i < 16; i++) {
    const px = cx + (hash2d(seed + i, 17) - 0.5) * 34 * scale + sway * 0.7;
    const py = baseY - trunkH - 4 * scale - hash2d(seed + i, 29) * 20 * scale;
    fillR(ctx, px, py, 2, 1.5, pal.snowCap ? '#f8fafc' : pal.foliageHighlight);
  }
}

/**
 * Shimmering Transmigration Storybook Anomaly Rift (Sapphire / Violet-Gold / Amber).
 * Pure layered polygons + orbiting micro-pixel pages, crisp 60fps zero blur!
 */
function drawStorybookRift(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  timeMs: number,
  theme: 'sapphire' | 'violet' | 'amber',
  highlighted: boolean
) {
  const pulse = 0.86 + 0.14 * Math.sin(timeMs * 0.0045);
  const floatY = Math.sin(timeMs * 0.0032) * 3.5;
  const centerY = groundY - 26 + floatY;

  const palette =
    theme === 'sapphire'
      ? {
          rgb: '56, 189, 248',
          outer: '#1d4ed8',
          mid: '#38bdf8',
          core: '#e0f2fe',
          bookCover: '#1e3a8a',
          bookTrim: '#fde047',
          spark: '#fef08a',
        }
      : theme === 'violet'
      ? {
          rgb: '192, 132, 252',
          outer: '#6b21a8',
          mid: '#c084fc',
          core: '#fae8ff',
          bookCover: '#4c1d95',
          bookTrim: '#fbbf24',
          spark: '#fef08a',
        }
      : {
          rgb: '245, 158, 11',
          outer: '#b45309',
          mid: '#f59e0b',
          core: '#fef3c7',
          bookCover: '#78350f',
          bookTrim: '#34d399',
          spark: '#fef08a',
        };

  // Ground magic rune ring
  ctx.fillStyle = `rgba(${palette.rgb}, ${(highlighted ? 0.34 : 0.22).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(cx, groundY, 20 * pulse, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(${palette.rgb}, 0.72)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, groundY, 15 * pulse, 4, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Vertical rift light column (layered translucent alpha)
  const beamW = highlighted ? 16 : 12;
  ctx.fillStyle = `rgba(${palette.rgb}, ${(highlighted ? 0.22 : 0.14).toFixed(2)})`;
  ctx.fillRect(Math.round(cx - beamW), Math.round(groundY - 56), beamW * 2, 56);
  ctx.fillStyle = `rgba(${palette.rgb}, 0.24)`;
  ctx.fillRect(Math.round(cx - beamW * 0.5), Math.round(groundY - 52), beamW, 52);

  // Layered circular aura behind floating storybook
  drawLayeredHalo(ctx, cx, centerY, highlighted ? 26 : 21, palette.rgb, highlighted ? 0.45 : 0.32, 4);

  // Diamond rift tear silhouette
  ctx.fillStyle = palette.outer;
  ctx.beginPath();
  ctx.moveTo(cx, centerY - 19 * pulse);
  ctx.lineTo(cx + 12 * pulse, centerY);
  ctx.lineTo(cx, centerY + 19 * pulse);
  ctx.lineTo(cx - 12 * pulse, centerY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette.mid;
  ctx.beginPath();
  ctx.moveTo(cx, centerY - 14 * pulse);
  ctx.lineTo(cx + 8 * pulse, centerY);
  ctx.lineTo(cx, centerY + 14 * pulse);
  ctx.lineTo(cx - 8 * pulse, centerY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette.core;
  ctx.beginPath();
  ctx.moveTo(cx, centerY - 8 * pulse);
  ctx.lineTo(cx + 4 * pulse, centerY);
  ctx.lineTo(cx, centerY + 8 * pulse);
  ctx.lineTo(cx - 4 * pulse, centerY);
  ctx.closePath();
  ctx.fill();

  // Floating open pixel storybook right in front of the rift!
  const bx = Math.round(cx - 9);
  const by = Math.round(centerY - 5);
  // Book cover back
  drawBevelPanel(ctx, bx - 1, by + 2, 20, 11, palette.bookCover, palette.bookTrim, '#111827', '#0f172a');
  // Open left & right parchment pages
  fillR(ctx, bx + 1, by + 1, 8, 9, '#fffbeb');
  fillR(ctx, bx + 10, by + 1, 8, 9, '#fef3c7');
  fillR(ctx, bx + 9, by + 2, 1, 8, '#b45309'); // spine fold
  // Tiny text lines on pages
  fillR(ctx, bx + 2, by + 3, 5, 1, palette.outer);
  fillR(ctx, bx + 2, by + 5, 6, 1, '#94a3b8');
  fillR(ctx, bx + 2, by + 7, 4, 1, '#94a3b8');
  fillR(ctx, bx + 11, by + 3, 5, 1, palette.outer);
  fillR(ctx, bx + 11, by + 5, 6, 1, '#94a3b8');
  fillR(ctx, bx + 11, by + 7, 5, 1, palette.bookTrim);

  // Orbiting glowing parchment pages & pixel sparkles
  for (let i = 0; i < 6; i++) {
    const ang = timeMs * 0.0022 + (i * Math.PI * 2) / 6;
    const ox = cx + Math.cos(ang) * 18;
    const oy = centerY + Math.sin(ang) * 11 - ((timeMs * 0.015 + i * 7) % 14) + 5;
    if (i % 2 === 0) {
      // Fluttering tiny glowing page
      fillR(ctx, ox - 2, oy - 1.5, 4, 3, '#fffbeb');
      fillR(ctx, ox - 1, oy - 0.5, 2, 1, palette.mid);
    } else {
      // Twinkling starlight diamond
      fillR(ctx, ox, oy, 2, 2, palette.spark);
      fillR(ctx, ox + 0.5, oy - 1, 1, 4, palette.core);
    }
  }
}

// ============================================================================
// 3. Hi-Res 72×96 Unified Furry NPC Sprites (matching protagonist pixel art)
//    All 8 outdoor hub NPCs render via `drawWorldCharacter` (`hiResCharacterSprites.ts`)
//    with bespoke CharacterConfigs + crisp pixel props & floating quest cues.
//      - 苏晴 = 银耳雪狐 🦊
//      - 沈昭宁 = 黑豹千金 🐆
//      - 林越 = 德牧少年 🐺  &  林爷爷 = 银毛老柴 🐻
// ============================================================================

const NPC_CONFIG_SUQING: CharacterConfig = {
  nickname: '苏晴',
  mode: 'procedural',
  species: 'fox',
  hairStyle: 'twintails',
  hairColor: '#f1f5f9',
  skinColor: '#e0f2fe',
  outfitStyle: 'sweater',
  outfitColor: '#1e3a8a',
  pantsColor: '#172554',
  accessory: 'bow',
};

const NPC_CONFIG_STUDENT_WANDERER: CharacterConfig = {
  nickname: '校园同学',
  mode: 'procedural',
  species: 'cat',
  hairStyle: 'short',
  hairColor: '#f59e0b',
  skinColor: '#fffbeb',
  outfitStyle: 'sweater',
  outfitColor: '#1e3a5f',
  pantsColor: '#334155',
  accessory: 'none',
};

const NPC_CONFIG_SCHOOL_BUNNY: CharacterConfig = {
  nickname: '棉棉',
  mode: 'procedural',
  species: 'bunny',
  hairStyle: 'bob',
  hairColor: '#fffbeb',
  skinColor: '#fbcfe8',
  outfitStyle: 'sweater',
  outfitColor: '#f9a8d4',
  pantsColor: '#1e3a5f',
  accessory: 'bow',
};

const NPC_CONFIG_SCHOOL_SQUIRREL: CharacterConfig = {
  nickname: '栗子',
  mode: 'procedural',
  species: 'fox',
  hairStyle: 'short',
  hairColor: '#c2410c',
  skinColor: '#ffedd5',
  outfitStyle: 'hoodie',
  outfitColor: '#1e3a5f',
  pantsColor: '#334155',
  accessory: 'scarf',
};

const NPC_CONFIG_FERRET_TECHNICIAN: CharacterConfig = {
  nickname: '阿扳',
  mode: 'procedural',
  species: 'wolf',
  hairStyle: 'short',
  hairColor: '#f5e6cc',
  skinColor: '#fffbeb',
  outfitStyle: 'cyber',
  outfitColor: '#5c3a21',
  pantsColor: '#1e293b',
  accessory: 'goggles',
};

const NPC_CONFIG_SHEN_ZHAONING: CharacterConfig = {
  nickname: '沈昭宁',
  mode: 'procedural',
  species: 'cat',
  hairStyle: 'twintails',
  hairColor: '#1e1b2e',
  skinColor: '#475569',
  outfitStyle: 'cloak',
  outfitColor: '#312e81',
  pantsColor: '#0f172a',
  accessory: 'crown',
};

const NPC_CONFIG_LIN_YUE: CharacterConfig = {
  nickname: '林越',
  mode: 'procedural',
  species: 'wolf',
  hairStyle: 'short',
  hairColor: '#92400e',
  skinColor: '#fde68a',
  outfitStyle: 'hoodie',
  outfitColor: '#0f766e',
  pantsColor: '#1e293b',
  accessory: 'scarf',
};

const NPC_CONFIG_GRANDPA_SHIBA: CharacterConfig = {
  nickname: '林爷爷',
  mode: 'procedural',
  species: 'bear',
  hairStyle: 'short',
  hairColor: '#d6d3d1',
  skinColor: '#f5f5f4',
  outfitStyle: 'sweater',
  outfitColor: '#78350f',
  pantsColor: '#292524',
  accessory: 'glasses',
};

/** 银耳雪狐「苏晴」— 绒谷第一学园高三学霸主角 */
function drawNPC_SuQing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeMs: number,
  highlighted: boolean
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const floatOff = Math.round(Math.sin(timeMs * 0.0042) * 1);

  // Subtle golden + sapphire ground aura & ripple ring beneath 苏晴 (zero blur!)
  const ripPhase = (timeMs * 0.0016) % 1;
  const ripA = (1 - ripPhase) * (highlighted ? 0.62 : 0.36);
  ctx.fillStyle = highlighted ? 'rgba(253, 224, 71, 0.22)' : 'rgba(253, 224, 71, 0.12)';
  ctx.beginPath();
  ctx.ellipse(x, y + 0.5, 13.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(253, 224, 71, ${(highlighted ? 0.85 : 0.45).toFixed(2)})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, y + 0.5, 12.5, 3.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(125, 211, 252, ${ripA.toFixed(2)})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, y + 0.5, 10 + ripPhase * 9, 2.8 + ripPhase * 2.4, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (highlighted) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x, y + 0.5, 15.5, 4.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Unified 72×96 hi-res protagonist-style snow-fox sprite
  drawWorldCharacter(ctx, x, y, NPC_CONFIG_SUQING, 'left', false, timeMs, false);

  // Held glowing sapphire notebook / mock exam prop beside her front paw
  drawBevelPanel(ctx, rx - 14, ry - 21 + floatOff, 7, 8, '#2563eb', '#93c5fd', '#1e3a8a', '#21130d');
  fillR(ctx, rx - 12, ry - 19 + floatOff, 3, 4, '#fef9c3');

  // Floating blue-and-gold quest exclamation/book cue cleanly above her head
  const badgeY = ry - 54 + Math.round(Math.sin(timeMs * 0.005) * 1.5);
  drawBevelPanel(ctx, rx - 5, badgeY, 10, 9, '#1d4ed8', '#93c5fd', '#1e3a8a', '#0f172a');
  fillR(ctx, rx - 1, badgeY + 2, 2, 3, '#fef08a');
  fillR(ctx, rx - 1, badgeY + 6, 2, 1.5, '#fef08a');
}

/** 校园漫步兽人同学 (Warm Calico/Orange-Cream Student Cat in Academy Sweater) */
function drawNPC_StudentWanderer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: 'left' | 'right',
  timeMs: number
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const stepBob = Math.floor(timeMs / 130) % 2 === 1 ? -1 : 0;

  // Leather school backpack tucked neatly behind back before character sprite
  const bagX = facing === 'right' ? rx - 11 : rx + 6;
  drawBevelPanel(ctx, bagX, ry - 21 + stepBob, 5, 9, '#92400e', '#d97706', '#451a03', '#21130d');
  fillR(ctx, bagX + 1, ry - 18 + stepBob, 3, 2, '#fde68a');

  // Full 4-frame hi-res 72×96 walking animation matching player protagonist
  drawWorldCharacter(ctx, x, y, NPC_CONFIG_STUDENT_WANDERER, facing, true, timeMs, false);
}

/** 学园专属背景学生 1：雪兔学妹「棉棉」— 公告栏旁聊天 */
function drawNPC_SchoolBunny(ctx: CanvasRenderingContext2D, x: number, y: number, timeMs: number) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const bob = Math.sin(timeMs * 0.0046) > 0.35 ? -1 : 0;

  drawWorldCharacter(ctx, x, y, NPC_CONFIG_SCHOOL_BUNNY, 'right', false, timeMs, false);

  // Held pastel mint study notebook prop
  drawBevelPanel(ctx, rx + 8, ry - 18 + bob, 5, 6, '#34d399', '#a7f3d0', '#065f46', '#21130d');
  fillR(ctx, rx + 9.5, ry - 16.5 + bob, 2, 2.5, '#fef9c3');
}

/** 学园专属背景学生 2：赤松鼠学长「栗子」— 公告栏旁热聊 */
function drawNPC_SchoolSquirrel(ctx: CanvasRenderingContext2D, x: number, y: number, timeMs: number) {
  const rx = Math.round(x);
  const ry = Math.round(y);

  drawWorldCharacter(ctx, x, y, NPC_CONFIG_SCHOOL_SQUIRREL, 'left', false, timeMs, false);

  // Tiny animated alternating pixel chat-dots speech bubble between the two students
  const chatPhase = Math.floor(timeMs / 550) % 4;
  if (chatPhase < 3) {
    const bx = rx - 17;
    const by = ry - 48 + Math.round(Math.sin(timeMs * 0.005) * 1);
    drawBevelPanel(ctx, bx, by, 14, 8, '#ffffff', '#ffffff', '#cbd5e1', '#334155');
    for (let d = 0; d < 3; d++) {
      fillR(ctx, bx + 3 + d * 3.5, by + 3.5, 1.8, 1.8, d === chatPhase ? '#38bdf8' : '#94a3b8');
    }
  }
}

/** 雾岭堡垒专属动画 NPC：物资雪貂技师「阿扳」— 戴赛博护目镜检修太阳能控制台 */
function drawNPC_FerretTechnician(ctx: CanvasRenderingContext2D, x: number, y: number, timeMs: number) {
  const tapCycle = (timeMs * 0.0022) % 3.2;
  const tapping = tapCycle < 0.7;
  const armLift = tapping ? Math.sin((tapCycle / 0.7) * Math.PI * 2) * 3 : Math.sin(timeMs * 0.003) * 0.6;
  const rx = Math.round(x);
  const ry = Math.round(y);

  drawWorldCharacter(ctx, x, y, NPC_CONFIG_FERRET_TECHNICIAN, 'left', false, timeMs, false);

  // Gleaming steel wrench inspecting solar power console + diagnostic sparks
  const wx = rx - 14;
  const wy = ry - 20 - Math.round(armLift);
  fillR(ctx, wx, wy, 2.5, 8, '#cbd5e1');
  fillR(ctx, wx + 0.5, wy + 1, 1, 6, '#f8fafc');
  fillR(ctx, wx - 1.5, wy - 2.5, 5.5, 3, '#94a3b8');
  fillR(ctx, wx, wy - 2.5, 2, 1.5, '#0f172a');
  if (tapping && Math.sin(timeMs * 0.04) > 0.35) {
    fillR(ctx, wx - 3, wy - 3, 2, 2, '#fef08a');
    fillR(ctx, wx - 5, wy - 1, 1.5, 1.5, '#38bdf8');
  }
}

/** 优雅黑豹千金「沈昭宁」— 昭盛绒光集团大楼 */
function drawNPC_ShenZhaoning(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeMs: number,
  highlighted: boolean
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const floatOff = Math.round(Math.sin(timeMs * 0.0036) * 1);

  if (highlighted) {
    ctx.fillStyle = 'rgba(192, 132, 252, 0.16)';
    ctx.beginPath();
    ctx.ellipse(x, y + 0.5, 15, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.92)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x, y + 0.5, 15.5, 4.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawWorldCharacter(ctx, x, y, NPC_CONFIG_SHEN_ZHAONING, 'left', false, timeMs, false);

  // Glowing Equity Tablet held beside her left paw
  drawBevelPanel(ctx, rx - 15, ry - 22 + floatOff, 8, 9, '#0f172a', '#67e8f9', '#020617', '#38bdf8');
  fillR(ctx, rx - 13.5, ry - 20 + floatOff, 5, 1.5, '#34d399');
  fillR(ctx, rx - 13.5, ry - 17.5 + floatOff, 4, 1.5, '#fde047');
  fillR(ctx, rx - 13.5, ry - 15.5 + floatOff, 5, 1.5, '#c084fc');
  drawLayeredHalo(ctx, rx - 11, ry - 17.5 + floatOff, 8, '56, 189, 248', 0.25, 2);

  // Floating violet-gold crown quest badge cleanly above her head
  const badgeY = ry - 54 + Math.round(Math.sin(timeMs * 0.0046) * 1.5);
  drawBevelPanel(ctx, rx - 5, badgeY, 10, 9, '#6b21a8', '#e9d5ff', '#3b0764', '#090612');
  fillR(ctx, rx - 3, badgeY + 5, 6, 2, '#fde047');
  fillR(ctx, rx - 3, badgeY + 3, 1.5, 2, '#fde047');
  fillR(ctx, rx - 0.5, badgeY + 2, 1.5, 3, '#fde047');
  fillR(ctx, rx + 2, badgeY + 3, 1.5, 2, '#fde047');
}

/** 德牧少年「林越」— 雾岭三层老宅堡垒 */
function drawNPC_LinYue(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeMs: number,
  highlighted: boolean
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const floatOff = Math.round(Math.sin(timeMs * 0.0048) * 0.8);

  if (highlighted) {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.beginPath();
    ctx.ellipse(x + 14, y + 0.5, 28, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.92)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x + 14, y + 0.5, 28.5, 6.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawWorldCharacter(ctx, x, y, NPC_CONFIG_LIN_YUE, 'left', false, timeMs, false);

  // Rolled fortress blueprint tucked neatly at his side
  drawBevelPanel(ctx, rx - 14, ry - 21 + floatOff, 5, 9, '#38bdf8', '#e0f2fe', '#0369a1', '#21130d');
  fillR(ctx, rx - 13, ry - 18 + floatOff, 3, 1, '#f8fafc');
  fillR(ctx, rx - 13, ry - 15 + floatOff, 3, 1, '#f8fafc');

  // Floating amber shield quest emblem cleanly above Lin Yue
  const badgeY = ry - 55 + Math.round(Math.sin(timeMs * 0.0048) * 1.5);
  drawBevelPanel(ctx, rx - 5, badgeY, 10, 9, '#b45309', '#fef08a', '#78350f', '#291508');
  fillR(ctx, rx - 2, badgeY + 2, 4, 4, '#fde047');
  fillR(ctx, rx - 1, badgeY + 6, 2, 1.5, '#fde047');
}

/** 银毛老柴「林爷爷」— 退伍老工兵，堡垒守望者 */
function drawNPC_GrandpaShiba(ctx: CanvasRenderingContext2D, x: number, y: number, timeMs: number) {
  const rx = Math.round(x);
  const ry = Math.round(y);

  drawWorldCharacter(ctx, x, y, NPC_CONFIG_GRANDPA_SHIBA, 'left', false, timeMs, false);

  // Carved wooden walking cane planted beside his right paw
  fillR(ctx, rx + 12, ry - 19, 2.5, 19, '#5c341a');
  fillR(ctx, rx + 12, ry - 19, 1, 18, '#92400e');
  drawBevelPanel(ctx, rx + 10.5, ry - 21, 5.5, 3, '#b45309', '#fde68a', '#451a03', '#21130d');
}

// ============================================================================
// 4. Scene 1: 🏫 绒谷第一学园（枫影古巷学园镇）
// ============================================================================

function renderSchoolPlaza(
  ctx: CanvasRenderingContext2D,
  params: StoryLandmarkRenderParams
) {
  const { timeMs, skyMode, season, hoveredId, gaokaoCleared } = params;
  const pal = getSeasonPalette(season, skyMode);
  const night = skyMode === 'night';
  const sunset = skyMode === 'sunset';

  drawSharedSky(ctx, skyMode, timeMs, 196, 'school');

  // Distant maple-alley town hills & tiled roofs silhouette
  ctx.fillStyle = night ? '#1c2440' : sunset ? '#7c3f58' : '#7ea89a';
  ctx.beginPath();
  ctx.moveTo(0, 196);
  ctx.quadraticCurveTo(110, 146, 230, 174);
  ctx.quadraticCurveTo(370, 134, 500, 166);
  ctx.quadraticCurveTo(580, 148, 640, 172);
  ctx.lineTo(640, 210);
  ctx.lineTo(0, 210);
  ctx.closePath();
  ctx.fill();

  // Distant academy wing buildings flanking left & right
  const brickBase = night ? '#592929' : sunset ? '#a8473e' : '#b84b40';
  const brickLight = night ? '#733838' : sunset ? '#c9624f' : '#d46355';
  const brickDark = night ? '#3b1919' : '#7d2e27';
  const stoneBase = night ? '#8a8275' : sunset ? '#e8cfa9' : '#efe3cc';
  const stoneLight = night ? '#a69e8f' : '#fff7e6';
  const stoneDark = night ? '#5e584e' : '#bfb093';
  const roofCol = night ? '#1d2b40' : sunset ? '#3d3952' : '#2f455c';
  const winGlow = night ? '#fde047' : sunset ? '#fdba74' : '#bae6fd';

  // Left Classroom Wing
  drawBevelPanel(ctx, 22, 114, 152, 92, brickBase, brickLight, brickDark, '#241010');
  // Pitched slate roof
  ctx.fillStyle = roofCol;
  ctx.beginPath();
  ctx.moveTo(14, 116);
  ctx.lineTo(98, 86);
  ctx.lineTo(182, 116);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#181e2c';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (pal.snowCap) {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(18, 115);
    ctx.lineTo(98, 87);
    ctx.lineTo(178, 115);
    ctx.lineTo(170, 115);
    ctx.lineTo(98, 92);
    ctx.lineTo(26, 115);
    ctx.closePath();
    ctx.fill();
  }
  // Stone cornice & arched classroom windows
  fillR(ctx, 22, 116, 152, 5, stoneBase);
  for (let i = 0; i < 4; i++) {
    const wx = 34 + i * 33;
    drawBevelPanel(ctx, wx, 130, 22, 28, winGlow, '#ffffff', '#64748b', '#241410');
    fillR(ctx, wx + 10, 131, 2, 26, stoneBase);
    fillR(ctx, wx + 1, 143, 20, 2, stoneBase);
    if (night) drawLayeredHalo(ctx, wx + 11, 144, 14, '253, 224, 71', 0.18, 2);
  }

  // Right Library Wing
  drawBevelPanel(ctx, 466, 114, 152, 92, brickBase, brickLight, brickDark, '#241010');
  ctx.fillStyle = roofCol;
  ctx.beginPath();
  ctx.moveTo(458, 116);
  ctx.lineTo(542, 86);
  ctx.lineTo(626, 116);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#181e2c';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (pal.snowCap) {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(462, 115);
    ctx.lineTo(542, 87);
    ctx.lineTo(622, 115);
    ctx.lineTo(614, 115);
    ctx.lineTo(542, 92);
    ctx.lineTo(470, 115);
    ctx.closePath();
    ctx.fill();
  }
  fillR(ctx, 466, 116, 152, 5, stoneBase);
  for (let i = 0; i < 4; i++) {
    const wx = 478 + i * 33;
    drawBevelPanel(ctx, wx, 130, 22, 28, winGlow, '#ffffff', '#64748b', '#241410');
    fillR(ctx, wx + 10, 131, 2, 26, stoneBase);
    fillR(ctx, wx + 1, 143, 20, 2, stoneBase);
    if (night) drawLayeredHalo(ctx, wx + 11, 144, 14, '253, 224, 71', 0.18, 2);
  }

  // === CENTERPIECE: CLASSICAL RED-BRICK & CREAM-STONE ACADEMY ARCHWAY + GILDED CLOCKTOWER ===
  // Clocktower shaft
  drawBevelPanel(ctx, 272, 34, 96, 98, brickBase, brickLight, brickDark, '#241010');
  // Subtle brick mortar courses
  for (let by = 40; by < 126; by += 7) {
    fillR(ctx, 274, by, 92, 1, 'rgba(30,12,10,0.22)');
  }
  // Cream stone corner quoins on clocktower
  for (let qy = 38; qy < 124; qy += 10) {
    fillR(ctx, 273, qy, 7, 5, stoneBase);
    fillR(ctx, 360, qy, 7, 5, stoneBase);
  }
  // Steep gilded spire roof
  ctx.fillStyle = roofCol;
  ctx.beginPath();
  ctx.moveTo(264, 38);
  ctx.lineTo(320, 6);
  ctx.lineTo(376, 38);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#181e2c';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Golden finial spire + animated warm brass glint
  fillR(ctx, 319, 0, 2, 10, '#fbbf24');
  fillR(ctx, 317, 4, 6, 2, '#fef08a');
  const spireGlint = Math.sin(timeMs * 0.0042);
  if (spireGlint > 0.35) {
    const ga = ((spireGlint - 0.35) / 0.65) * 0.9;
    ctx.fillStyle = `rgba(255, 251, 235, ${ga.toFixed(2)})`;
    ctx.fillRect(317, 2, 6, 1);
    ctx.fillRect(319, 0, 2, 5);
  }

  // Illuminated Gilded Clock Face!
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.arc(320, 74, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(320, 74, 19.5, 0, Math.PI * 2);
  ctx.fill();
  // Warm clocktower brass bezel glint (slow orbiting specular highlight!)
  const brassAng = -Math.PI * 0.72 + Math.sin(timeMs * 0.0014) * 0.45;
  const bgx = 320 + Math.cos(brassAng) * 19;
  const bgy = 74 + Math.sin(brassAng) * 19;
  fillR(ctx, bgx - 1.5, bgy - 0.5, 4, 1.5, '#fffbeb');
  fillR(ctx, bgx - 0.5, bgy - 1.5, 1.5, 4, '#fef08a');
  if (skyMode !== 'night') {
    drawLayeredHalo(ctx, bgx, bgy, 6, '254, 240, 138', 0.28, 2);
  }
  ctx.fillStyle = night ? '#fef9c3' : '#fffdf5';
  ctx.beginPath();
  ctx.arc(320, 74, 16.5, 0, Math.PI * 2);
  ctx.fill();
  if (night) {
    drawLayeredHalo(ctx, 320, 74, 28, '254, 240, 138', 0.28, 3);
  } else if (sunset) {
    drawLayeredHalo(ctx, 320, 74, 24, '253, 186, 116', 0.16, 2);
  }
  // Clock hour ticks + moving hands
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2;
    fillR(ctx, 320 + Math.cos(a) * 13.5 - 0.5, 74 + Math.sin(a) * 13.5 - 0.5, 1.5, 1.5, '#1e293b');
  }
  const minAng = (timeMs * 0.00018) % (Math.PI * 2);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(320, 74);
  ctx.lineTo(320 + Math.cos(-Math.PI / 3) * 8, 74 + Math.sin(-Math.PI / 3) * 8);
  ctx.stroke();
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(320, 74);
  ctx.lineTo(320 + Math.cos(minAng) * 12, 74 + Math.sin(minAng) * 12);
  ctx.stroke();
  fillR(ctx, 319, 73, 2, 2, '#dc2626');

  // Grand Classical Archway Base
  drawBevelPanel(ctx, 184, 114, 272, 118, stoneBase, stoneLight, stoneDark, '#2b2016');
  // Recessed archway tunnel opening
  drawBevelPanel(ctx, 250, 152, 140, 80, night ? '#111827' : '#334155', '#1e293b', '#0f172a', '#1e1610');
  // Warm interior courtyard glow behind archway
  fillR(ctx, 256, 158, 128, 72, night ? '#1e293b' : sunset ? '#d98a5b' : '#94b8c9');

  // === INVITING 教学楼大门 (Openable Double Glass Teaching Building Entrance with Golden Welcome Shimmer!) ===
  {
    const doorPulse = 0.78 + 0.22 * Math.sin(timeMs * 0.0036);
    const dx = 284;
    const dy = 166;
    const dw = 72;
    const dh = 64;
    // Soft breathing golden welcome shimmer halo framing the openable double glass doors
    drawLayeredHalo(ctx, 320, 200, 34, '254, 240, 138', (night ? 0.34 : 0.22) * doorPulse, 3);
    // Warm mahogany door casing & arched glass transom fanlight above
    drawBevelPanel(ctx, dx, dy, dw, dh, '#5c2e16', '#9a5832', '#36190b', '#1c0e06');
    fillR(ctx, dx + 5, dy + 4, dw - 10, 10, night ? '#fde047' : '#fef3c7');
    fillR(ctx, dx + 7, dy + 5, dw - 14, 6, '#fffbeb');
    for (let tx = dx + 16; tx < dx + dw - 10; tx += 12) {
      fillR(ctx, tx, dy + 4, 1.5, 10, '#5c2e16');
    }
    // Left & Right double glass entrance leaves
    for (let leaf = 0; leaf < 2; leaf++) {
      const lx = dx + 5 + leaf * 32;
      drawBevelPanel(ctx, lx, dy + 17, 30, 44, '#7c3f1d', '#b5673a', '#45200e', '#241008');
      // Translucent sunlit interior glass pane
      fillR(ctx, lx + 3, dy + 20, 24, 28, night ? '#fde68a' : sunset ? '#fed7aa' : '#e0f2fe');
      fillR(ctx, lx + 4, dy + 21, 22, 24, night ? '#fef9c3' : '#f0f9ff');
      // Crisp diagonal glass specular shimmer sweep
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.35 + 0.2 * doorPulse).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(lx + 6, dy + 21);
      ctx.lineTo(lx + 13, dy + 21);
      ctx.lineTo(lx + 7, dy + 45);
      ctx.lineTo(lx + 4, dy + 45);
      ctx.closePath();
      ctx.fill();
      // Gleaming brass vertical push handles at center seam
      const hx = leaf === 0 ? lx + 25 : lx + 3;
      fillR(ctx, hx, dy + 31, 2, 11, '#fbbf24');
      fillR(ctx, hx, dy + 32, 1, 9, '#fef9c3');
    }
    // Warm golden welcome light spill across the ceremonial stone entrance threshold
    ctx.fillStyle = `rgba(254, 240, 138, ${((night ? 0.26 : 0.18) * doorPulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(dx + 4, 230);
    ctx.lineTo(dx + dw - 4, 230);
    ctx.lineTo(dx + dw + 14, 242);
    ctx.lineTo(dx - 14, 242);
    ctx.closePath();
    ctx.fill();
    // Subtle floating golden enter-chevron cue right below the archway plaque
    const chevY = 158 + Math.sin(timeMs * 0.0044) * 1.3;
    fillR(ctx, 316, chevY, 8, 1.3, '#fef08a');
    fillR(ctx, 317.5, chevY + 1.3, 5, 1.3, '#fde047');
    fillR(ctx, 319, chevY + 2.6, 2, 1.3, '#f59e0b');
  }

  // Decorative wrought-iron school gate open wings
  for (let gx = 258; gx <= 278; gx += 5) {
    fillR(ctx, gx, 162, 1.5, 68, '#1e293b');
  }
  for (let gx = 362; gx <= 382; gx += 5) {
    fillR(ctx, gx, 162, 1.5, 68, '#1e293b');
  }

  // Fluttering Crimson-and-Gold School Gate Ceremonial Ribbon Banners flanking the archway pillars!
  for (let side = 0; side < 2; side++) {
    const bx = side === 0 ? 228 : 400;
    const by = 154;
    // Gold brass hanging bar
    fillR(ctx, bx - 2, by - 2, 16, 3, '#f59e0b');
    fillR(ctx, bx - 1, by - 2, 14, 1.2, '#fef08a');
    // Multi-segment rippling crimson silk banner
    for (let seg = 0; seg < 8; seg++) {
      const wave = Math.sin(timeMs * 0.0052 - seg * 0.65 + side * 1.8) * (0.6 + seg * 0.25);
      const sx = bx + wave;
      const sy = by + 1 + seg * 7.5;
      fillR(ctx, sx, sy, 12, 8, '#b91c1c');
      fillR(ctx, sx + 1, sy, 10, 7.5, '#dc2626');
      // Gold vertical border stripes & tiny calligraphy/crest dashes
      fillR(ctx, sx + 1, sy, 1.2, 8, '#fbbf24');
      fillR(ctx, sx + 9.8, sy, 1.2, 8, '#fbbf24');
      if (seg >= 1 && seg <= 5) {
        fillR(ctx, sx + 4, sy + 2, 4, 2, '#fef08a');
      }
    }
    // Swallowtail gold tassel bottom
    const tailWave = Math.sin(timeMs * 0.0052 - 5.2 + side * 1.8) * 2.6;
    fillR(ctx, bx + 1 + tailWave, by + 61, 4, 4, '#facc15');
    fillR(ctx, bx + 7 + tailWave, by + 61, 4, 4, '#facc15');
  }
  // Ornate gilded plaque: 「绒谷第一学园」
  drawBevelPanel(ctx, 224, 122, 192, 24, '#24140d', '#fde047', '#78350f', '#fbbf24');
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 11px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦ 绒谷第一学园 ✦', 320, 138);
  ctx.textAlign = 'left';

  // Fluttering Academy Pennants strung across the archway!
  const pennantColors = ['#ef4444', '#38bdf8', '#fbbf24', '#34d399', '#f472b6'];
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(148, 128);
  ctx.quadraticCurveTo(320, 152, 492, 128);
  ctx.stroke();
  for (let p = 0; p < 11; p++) {
    const t = (p + 0.5) / 11;
    const px = 148 + t * 344;
    const py = 128 + 4 * t * (1 - t) * 18;
    const flutter = Math.sin(timeMs * 0.006 + p * 0.9) * 2;
    ctx.fillStyle = pennantColors[p % pennantColors.length];
    ctx.beginPath();
    ctx.moveTo(px - 5, py);
    ctx.lineTo(px + 5, py);
    ctx.lineTo(px + flutter, py + 11);
    ctx.closePath();
    ctx.fill();
  }

  // Low perimeter academy brick wall with wrought-iron railings
  drawBevelPanel(ctx, 0, 198, 186, 36, brickBase, brickLight, brickDark, '#241010');
  drawBevelPanel(ctx, 454, 198, 186, 36, brickBase, brickLight, brickDark, '#241010');
  fillR(ctx, 0, 196, 186, 5, stoneBase);
  fillR(ctx, 454, 196, 186, 5, stoneBase);

  // Lush seasonal trees framing both sides of the campus courtyard
  drawSeasonalTree(ctx, 76, 224, 1.05, pal, timeMs, 11);
  drawSeasonalTree(ctx, 192, 226, 0.88, pal, timeMs, 23);
  drawSeasonalTree(ctx, 456, 226, 0.88, pal, timeMs, 37);
  drawSeasonalTree(ctx, 578, 228, 1.12, pal, timeMs, 51);

  // === COURTYARD STONE PAVING & WALKABLE PLAZA GROUND (y = 232..360) ===
  fillR(ctx, 0, 232, LANDMARK_W, 128, pal.grassBase);
  // Warm cream-cobblestone courtyard plaza
  const stoneTileBase = night ? '#575b6e' : sunset ? '#cbb092' : '#d6cbb8';
  const stoneTileAlt = night ? '#4b4f61' : sunset ? '#ba9d7f' : '#c7baa4';
  const stoneGrout = night ? '#333645' : '#8c7e6a';
  fillR(ctx, 0, 236, LANDMARK_W, 116, stoneTileBase);
  // Brick-pattern courtyard cobbles (zero flicker via hash2d)
  for (let row = 0; row < 10; row++) {
    const ty = 238 + row * 12;
    fillR(ctx, 0, ty, LANDMARK_W, 1, stoneGrout);
    const offset = (row % 2) * 14;
    for (let col = -1; col < 24; col++) {
      const tx = col * 28 + offset;
      const h = hash2d(col + 10, row + 30);
      if (h > 0.55) {
        fillR(ctx, tx + 1, ty + 1, 26, 10, stoneTileAlt);
      }
      fillR(ctx, tx, ty, 1, 12, stoneGrout);
      // Occasional fallen seasonal petals/leaves on stone
      if (h < 0.14) {
        fillR(ctx, tx + 8, ty + 5, 2, 2, pal.particleColors[col & 1]);
      }
    }
  }
  // Center red-stone academy ceremonial walkway leading out from the gate
  drawBevelPanel(ctx, 266, 234, 108, 126, night ? '#5e3b45' : '#b8685a', '#d98878', '#7d3f36', '#4a2520');
  for (let y = 242; y < 358; y += 14) {
    fillR(ctx, 270, y, 100, 1, 'rgba(35,16,12,0.28)');
  }
  // Lower curb grass strip
  fillR(ctx, 0, 348, LANDMARK_W, 12, pal.grassDark);
  fillR(ctx, 0, 348, LANDMARK_W, 3, pal.grassLight);

  // === HOTSPOT PROP 1: 🚏 校门公交站牌 (Left, x=38, y=224..274) ===
  const busHighlight = hoveredId === 'back_map';
  fillR(ctx, 37, 224, 4, 48, '#475569');
  drawBevelPanel(
    ctx,
    24,
    218,
    34,
    24,
    '#0284c7',
    busHighlight ? '#fef08a' : '#7dd3fc',
    '#0369a1',
    busHighlight ? '#fef08a' : '#0f172a'
  );
  fillR(ctx, 28, 223, 26, 7, '#f8fafc');
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 6px monospace';
  ctx.fillText('BUS 404', 29, 228.5);
  fillR(ctx, 28, 233, 26, 5, '#fbbf24');
  // Bus stop wooden bench
  drawBevelPanel(ctx, 44, 256, 28, 10, '#92400e', '#d97706', '#451a03', '#241208');

  // === HOTSPOT PROP 2: 📋 "距高考仅剩 30 天" Countdown Board (x=108..174, y=200..256) ===
  const cdHighlight = hoveredId === 'countdown_board';
  // Twin wooden posts & pitched shelter roof
  fillR(ctx, 114, 238, 5, 18, '#5c341a');
  fillR(ctx, 163, 238, 5, 18, '#5c341a');
  drawBevelPanel(
    ctx,
    106,
    202,
    70,
    40,
    '#7c2d12',
    cdHighlight ? '#fef08a' : '#ea580c',
    '#431407',
    cdHighlight ? '#fef08a' : '#241008'
  );
  // Crisp blackboard / red-banner interior
  fillR(ctx, 110, 206, 62, 32, '#1e293b');
  fillR(ctx, 110, 206, 62, 9, '#dc2626');
  ctx.fillStyle = '#fef9c3';
  ctx.font = 'bold 6.5px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('距高考仅剩', 141, 213);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('30天', 141, 230);
  ctx.textAlign = 'left';
  // Tiny roof eaves
  drawBevelPanel(ctx, 102, 197, 78, 6, '#991b1b', '#f87171', '#450a0a', '#240b0b');

  // === HOTSPOT PROP 3: 🏆 学园光荣榜 Glass Display Case (x=254..332, y=194..248) ===
  const hrHighlight = hoveredId === 'honor_roll';
  fillR(ctx, 260, 236, 4, 14, '#5c341a');
  fillR(ctx, 320, 236, 4, 14, '#5c341a');
  drawBevelPanel(
    ctx,
    252,
    194,
    80,
    44,
    '#78350f',
    hrHighlight ? '#fef08a' : '#d97706',
    '#451a03',
    hrHighlight ? '#fef08a' : '#211007'
  );
  // Velvet board inside glass case
  fillR(ctx, 256, 198, 72, 36, gaokaoCleared ? '#7f1d1d' : '#1e3a5f');
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 6.5px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★ 学园光荣榜 ★', 292, 206);
  if (gaokaoCleared) {
    // Gleaming golden 723 plaque!
    drawBevelPanel(ctx, 264, 210, 56, 19, '#b45309', '#fef08a', '#78350f', '#fde047');
    ctx.fillStyle = '#fef9c3';
    ctx.font = 'bold 8px monospace';
    ctx.fillText('🏆 723 状元', 292, 222);
    // Sparkles on cleared board
    if (Math.floor(timeMs / 250) % 2 === 0) {
      fillR(ctx, 266, 212, 2, 2, '#ffffff');
      fillR(ctx, 316, 224, 2, 2, '#ffffff');
    }
  } else {
    // Three student honor portraits
    for (let k = 0; k < 3; k++) {
      fillR(ctx, 262 + k * 21, 211, 16, 18, '#fef3c7');
      fillR(ctx, 265 + k * 21, 214, 10, 8, '#cbd5e1');
      fillR(ctx, 264 + k * 21, 224, 12, 2, '#64748b');
    }
  }
  ctx.textAlign = 'left';
  // Glass sheen diagonal stripe
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(266, 198);
  ctx.lineTo(278, 198);
  ctx.lineTo(262, 234);
  ctx.lineTo(256, 234);
  ctx.closePath();
  ctx.fill();

  // Campus Victorian Streetlamps (glow warmly at sunset/night)
  for (const lx of [214, 526]) {
    fillR(ctx, lx - 1, 186, 3, 56, '#1e293b');
    fillR(ctx, lx - 4, 238, 9, 4, '#334155');
    drawBevelPanel(ctx, lx - 5, 174, 11, 12, night || sunset ? '#fef08a' : '#e0f2fe', '#ffffff', '#d97706', '#1e293b');
    if (night || sunset) {
      drawLayeredHalo(ctx, lx, 180, night ? 28 : 18, '254, 240, 138', night ? 0.32 : 0.18, 3);
    }
  }

  // Right courtyard flowerbed
  drawBevelPanel(ctx, 548, 244, 62, 18, brickBase, brickLight, brickDark, '#241010');
  fillR(ctx, 552, 246, 54, 8, pal.grassLight);
  for (let fx = 556; fx < 602; fx += 9) {
    fillR(ctx, fx, 247, 3, 3, pal.particleColors[fx % pal.particleColors.length]);
  }

  // === NEW PHYSICAL PROP: 🔔 学园黄铜钟亭 (x=364..388, y=206..250) ===
  const bellHl = hoveredId === 'campusBell';
  const bellSwinging = params.playerAction?.propId === 'campusBell';
  const bellSwing = bellSwinging
    ? Math.sin(timeMs * 0.028) * 3.8
    : Math.sin(timeMs * 0.0024) * 0.6;
  const drawCampusBell = () => {
    // Ground shadow
    ctx.fillStyle = 'rgba(18, 12, 10, 0.26)';
    ctx.fillRect(362, 248, 28, 4);
    // Twin redwood timber posts & crossbeam
    drawBevelPanel(ctx, 365, 212, 4, 38, '#7c2d12', '#c2410c', '#431407', '#241008');
    drawBevelPanel(ctx, 383, 212, 4, 38, '#7c2d12', '#c2410c', '#431407', '#241008');
    // Miniature pitched belfry eave roof
    drawBevelPanel(
      ctx,
      361,
      207,
      30,
      7,
      '#991b1b',
      bellHl ? '#fef08a' : '#f87171',
      '#450a0a',
      bellHl ? '#fef08a' : '#240b0b'
    );
    fillR(ctx, 364, 214, 24, 3, '#5c341a');
    // Hanging brass bell (swings vigorously when rung!)
    const bx = Math.round(376 + bellSwing);
    const by = 221;
    fillR(ctx, 375, 216, 2, 5, '#475569'); // iron hanger
    // Bell crown & flared skirt
    drawBevelPanel(ctx, bx - 4, by, 8, 4, '#d97706', '#fef08a', '#92400e', '#451a03');
    drawBevelPanel(ctx, bx - 6, by + 3, 12, 7, '#f59e0b', '#fef9c3', '#b45309', '#451a03');
    fillR(ctx, bx - 7, by + 9, 14, 2, '#fbbf24');
    // Specular brass glint
    fillR(ctx, bx - 3, by + 4, 2, 4, '#fffbeb');
    // Swinging clapper + pull rope
    fillR(ctx, bx - 1 + Math.round(bellSwing * 0.4), by + 11, 2, 2.5, '#78350f');
    fillR(ctx, 380, 224, 1.5, 19, '#e7c589');
    fillR(ctx, 379, 242, 3.5, 3, '#dc2626'); // red tassel handle
    if (bellSwinging || bellHl) {
      drawLayeredHalo(ctx, bx, by + 6, 14, '253, 224, 71', bellSwinging ? 0.42 : 0.22, 3);
    }
  };

  // === NEW PHYSICAL PROP: 🪑 校园樱花长椅 (x=548..600, y=262..280) ===
  const benchHl = hoveredId === 'campusBench';
  const drawCampusBench = () => {
    // Soft ground shadow
    ctx.fillStyle = 'rgba(18, 12, 10, 0.28)';
    ctx.fillRect(547, 277, 54, 4);
    // Cast-iron legs & ornate armrests
    fillR(ctx, 550, 266, 3, 14, '#1e293b');
    fillR(ctx, 595, 266, 3, 14, '#1e293b');
    // Warm cedar slatted backrest
    drawBevelPanel(
      ctx,
      548,
      260,
      52,
      8,
      '#9a5b2c',
      benchHl ? '#fef08a' : '#d98a4a',
      '#613617',
      benchHl ? '#fef08a' : '#261409'
    );
    fillR(ctx, 550, 263.5, 48, 1, '#5c3114');
    // Seat plank
    drawBevelPanel(
      ctx,
      547,
      269,
      54,
      6,
      '#b56c35',
      benchHl ? '#fef08a' : '#e69f60',
      '#73401c',
      benchHl ? '#fef08a' : '#261409'
    );
    // Cast-iron armrest caps
    fillR(ctx, 547, 266, 4, 4, '#334155');
    fillR(ctx, 597, 266, 4, 4, '#334155');
    // Resting fallen sakura petals on bench corner
    fillR(ctx, 554, 270, 3, 2, '#fbcfe8');
    fillR(ctx, 590, 271, 2, 2, '#f9a8d4');
  };

  // === Y-SORTED ACTORS (Player, Pet, Background School Students, Sparrows, Wandering Student, Su Qing + Sapphire Rift, Bell, Bench) ===
  const studentPhase = (timeMs * 0.018) % 240;
  const studentDir: 'left' | 'right' = studentPhase < 120 ? 'right' : 'left';
  const studentX = studentDir === 'right' ? 168 + studentPhase : 168 + (240 - studentPhase);
  const studentY = 264;

  // Chirping pixel sparrows hopping near the school perimeter brick fence!
  const drawSchoolFenceSparrows = () => {
    const sparrows = [
      { bx: 94, by: 237, ph: 0.4, dir: 1 },
      { bx: 184, by: 237, ph: 2.3, dir: -1 },
      { bx: 504, by: 237, ph: 4.1, dir: -1 },
    ] as const;
    for (let i = 0; i < sparrows.length; i++) {
      const sp = sparrows[i];
      const cyc = ((timeMs * 0.001) + sp.ph) % 3.8;
      const hopping = cyc < 0.42;
      const chirping = cyc > 1.8 && cyc < 2.45;
      const hopY = hopping ? -Math.sin((cyc / 0.42) * Math.PI) * 5.5 : 0;
      const hopX = Math.sin(timeMs * 0.0005 + sp.ph) * 11;
      const sx = Math.round(sp.bx + hopX);
      const sy = Math.round(sp.by + hopY);
      const d = sp.dir;
      // Tiny ground shadow
      ctx.fillStyle = 'rgba(20, 12, 8, 0.25)';
      ctx.fillRect(sx - 3, sp.by + 2, 7, 1.5);
      // Legs, tail & plump brown-cream sparrow body
      fillR(ctx, sx - 1, sy + 1, 1, 2, '#78350f');
      fillR(ctx, sx + 1, sy + 1, 1, 2, '#78350f');
      fillR(ctx, sx - d * 4, sy - 1.5, 3, 1.5, '#573620');
      fillR(ctx, sx - 2.5, sy - 2.5, 5.5, 3.5, '#8c5a35');
      fillR(ctx, sx - 1.5, sy - 0.5, 3.5, 1.5, '#f5e6d3');
      // Head & chirping beak
      const hx = sx + d * 2;
      fillR(ctx, hx - 1.5, sy - 4.5, 3.5, 3, '#8c5a35');
      fillR(ctx, hx + (d > 0 ? 0.5 : -1), sy - 3.5, 1, 1, '#09090b');
      fillR(ctx, hx + (d > 0 ? 2 : -2.5), sy - 3, 1.8, chirping ? 1.5 : 1, '#facc15');
      if (chirping) {
        const np = (cyc - 1.8) / 0.65;
        fillR(ctx, hx + d * (4 + np * 5), sy - 6 - np * 6, 1.5, 1.5, '#fef08a');
        fillR(ctx, hx + d * (5 + np * 5), sy - 8 - np * 6, 1, 3, '#fef08a');
      }
    }
  };

  const activeAction = params.playerAction ?? null;
  const playerSortY = activeAction ? activeAction.y : params.playerY;

  const drawables: { y: number; draw: () => void }[] = [
    { y: 238, draw: drawSchoolFenceSparrows },
    { y: 250, draw: drawCampusBell },
    {
      y: 251,
      draw: () => drawNPC_SchoolBunny(ctx, 196, 251, timeMs),
    },
    {
      y: 252,
      draw: () => drawNPC_SchoolSquirrel(ctx, 218, 252, timeMs),
    },
    { y: 276, draw: drawCampusBench },
    {
      y: studentY,
      draw: () => drawNPC_StudentWanderer(ctx, studentX, studentY, studentDir, timeMs),
    },
    {
      y: 266,
      draw: () => drawStorybookRift(ctx, 472, 266, timeMs, 'sapphire', hoveredId === 'story_npc'),
    },
    {
      y: 270,
      draw: () => drawNPC_SuQing(ctx, 434, 270, timeMs, hoveredId === 'story_npc'),
    },
    {
      y: params.petY,
      draw: () => {
        drawWorldPet(ctx, params.petX, params.petY, params.pet, params.petFacing, params.petState, timeMs);
        if (params.petBubbleText) {
          drawPetSpeechBubble(ctx, params.petX, params.petY, params.petBubbleText, timeMs, true);
        }
      },
    },
    {
      y: playerSortY,
      draw: () => {
        drawInteractiveWorldCharacter(
          ctx,
          params.playerX,
          params.playerY,
          params.character,
          params.playerFacing,
          params.playerMoving,
          timeMs,
          activeAction
        );
        if (params.activeEmote) {
          const ex = activeAction ? activeAction.x : params.playerX;
          const ey = activeAction ? activeAction.y : params.playerY;
          drawPlayerEmote(ctx, ex, ey, params.activeEmote, timeMs);
        }
      },
    },
  ];
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  drawSeasonalParticles(ctx, season, skyMode, timeMs);

  // Subtle sunlit golden light shafts & floating dust motes across courtyard during day/sunset
  if (!night) {
    const shaftRgb = sunset ? '253, 186, 116' : '254, 243, 199';
    const shaftAlpha = sunset ? 0.095 : 0.068;
    const shafts: [number, number, number][] = [
      [118, 56, 78],
      [294, 72, 92],
      [486, 60, 82],
    ];
    for (let s = 0; s < shafts.length; s++) {
      const [topX, topW, slant] = shafts[s];
      const breathe = 0.85 + 0.15 * Math.sin(timeMs * 0.0011 + s * 1.9);
      ctx.fillStyle = `rgba(${shaftRgb}, ${(shaftAlpha * breathe).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(topX, 0);
      ctx.lineTo(topX + topW, 0);
      ctx.lineTo(topX + topW - slant, 336);
      ctx.lineTo(topX - slant, 336);
      ctx.closePath();
      ctx.fill();
    }
    // Warm sunlit golden dust motes lazily bobbing in the courtyard shafts
    for (let m = 0; m < 18; m++) {
      const mx = (hash2d(m, 811) * LANDMARK_W + Math.sin(timeMs * 0.0009 + m * 1.4) * 14 + LANDMARK_W) % LANDMARK_W;
      const my = 72 + ((hash2d(m, 823) * 250 - timeMs * 0.0045 + 25000) % 250);
      const pulse = 0.3 + 0.7 * Math.abs(Math.sin(timeMs * 0.0028 + m * 2.1));
      ctx.fillStyle = `rgba(${shaftRgb}, ${(pulse * 0.65).toFixed(2)})`;
      ctx.fillRect(Math.round(mx), Math.round(my), m % 4 === 0 ? 2 : 1, m % 4 === 0 ? 2 : 1);
    }
  }

  // Drifting soft cherry/maple petals & sunlit fluffy dandelion seed motes breezing across the academy courtyard!
  const petalPal =
    season === 'autumn'
      ? ['#ef4444', '#f97316', '#fbbf24']
      : season === 'winter'
      ? ['#fce7f3', '#e0f2fe', '#fbcfe8']
      : ['#fbcfe8', '#f9a8d4', '#fff1f2'];
  for (let p = 0; p < 22; p++) {
    const speedX = 0.016 + (p % 4) * 0.004;
    const speedY = 0.008 + (p % 3) * 0.003;
    const px = ((hash2d(p, 853) * LANDMARK_W + timeMs * speedX + Math.sin(timeMs * 0.0021 + p) * 16) % (LANDMARK_W + 16)) - 8;
    const py = 96 + ((hash2d(p, 859) * 248 + timeMs * speedY) % 248);
    const col = petalPal[p % petalPal.length];
    const flip = Math.sin(timeMs * 0.005 + p * 1.7) > 0;
    fillR(ctx, px, py, flip ? 3 : 2, flip ? 1.5 : 2, col);
    if (p % 3 === 0) {
      fillR(ctx, px + 1, py - 1, 1, 1, '#ffffff');
    }
  }
  // Sunlit fluffy dandelion motes floating lazily through the academy breeze (non-winter)
  if (season !== 'winter') {
    for (let d = 0; d < 12; d++) {
      const dx = ((hash2d(d, 871) * LANDMARK_W + timeMs * (0.011 + (d % 3) * 0.003)) % (LANDMARK_W + 24)) - 12;
      const dy = 112 + hash2d(d, 877) * 212 + Math.sin(timeMs * 0.0016 + d * 2.1) * 10;
      const tilt = Math.sin(timeMs * 0.0024 + d) > 0 ? 0.5 : -0.5;
      const da = night ? 0.45 : 0.85;
      fillR(ctx, dx - 1.5 + tilt, dy - 2, 3.5, 1, `rgba(255, 255, 255, ${da})`);
      fillR(ctx, dx - 0.5 + tilt, dy - 3, 2, 1, `rgba(254, 249, 195, ${da})`);
      fillR(ctx, dx, dy - 1, 0.9, 2.2, `rgba(226, 232, 240, ${da})`);
      fillR(ctx, dx, dy + 1.2, 1, 1, `rgba(180, 83, 9, ${da})`);
    }
  }

  // Pixelcore 2D Campus Lighting, Volumetric Shafts, Crevice Occlusion & Foliage Bough Framing
  const timeSec = timeMs * 0.001;
  const schoolLighting: PixelcoreLightingPreset = night
    ? {
        ambientRgb: '12, 16, 38',
        ambientAlpha: 0.14,
        edgeVignetteAlpha: 0.16,
        edgeVignetteRgb: '10, 11, 26',
        crevices: [
          { y: 232, x0: 0, x1: LANDMARK_W, thickness: 3, alpha: 0.36 },
          { y: 198, x0: 0, x1: 186, thickness: 2, alpha: 0.24 },
          { y: 198, x0: 454, x1: LANDMARK_W, thickness: 2, alpha: 0.24 },
        ],
        shafts: [
          {
            x: 194,
            y: 0,
            width: 68,
            slantX: -86,
            height: 306,
            rgb: '166, 208, 255',
            alpha: 0.095,
            floorLanding: true,
            motes: 7,
            seed: 101.1,
          },
          {
            x: 416,
            y: 0,
            width: 58,
            slantX: -72,
            height: 294,
            rgb: '166, 208, 255',
            alpha: 0.075,
            floorLanding: true,
            motes: 5,
            seed: 101.2,
          },
        ],
        pools: [
          // Illuminated gilded clocktower & welcoming double-glass teaching hall entrance
          { x: 320, y: 74, radius: 52, rgb: '255, 218, 122', intensity: 0.28, aspect: 0.95, flicker: 0.03, seed: 1 },
          { x: 320, y: 206, radius: 74, rgb: '255, 206, 108', intensity: 0.26, aspect: 0.72, flicker: 0.04, seed: 2 },
          { x: 320, y: 244, radius: 84, rgb: '255, 200, 102', intensity: 0.18, aspect: 0.34, flicker: 0.04, seed: 3 },
          // Flanking Victorian campus streetlamps & warm cobblestone pools
          { x: 214, y: 180, radius: 46, rgb: '255, 212, 112', intensity: 0.26, aspect: 0.85, flicker: 0.05, seed: 4 },
          { x: 214, y: 246, radius: 54, rgb: '255, 198, 96', intensity: 0.17, aspect: 0.34, flicker: 0.05, seed: 5 },
          { x: 526, y: 180, radius: 46, rgb: '255, 212, 112', intensity: 0.26, aspect: 0.85, flicker: 0.05, seed: 6 },
          { x: 526, y: 246, radius: 54, rgb: '255, 198, 96', intensity: 0.17, aspect: 0.34, flicker: 0.05, seed: 7 },
          // Sapphire storybook rift accent beside Su Qing
          { x: 472, y: 260, radius: 44, rgb: '88, 196, 255', intensity: 0.20, aspect: 0.65, flicker: 0.06, seed: 8 },
        ],
        speculars: [
          { x: 320, y: 256, width: 76, height: 16, rgb: '255, 224, 148', alpha: 0.14, seed: 11 },
          { x: 214, y: 254, width: 44, height: 12, rgb: '255, 212, 128', alpha: 0.11, seed: 12 },
          { x: 526, y: 254, width: 44, height: 12, rgb: '255, 212, 128', alpha: 0.11, seed: 13 },
        ],
        framing: 'foliage_boughs',
        framingColor: '#0c1022',
      }
    : sunset
      ? {
          ambientRgb: '36, 18, 42',
          ambientAlpha: 0.08,
          edgeVignetteAlpha: 0.11,
          edgeVignetteRgb: '24, 12, 30',
          crevices: [{ y: 232, x0: 0, x1: LANDMARK_W, thickness: 3, alpha: 0.28 }],
          shafts: [
            {
              x: 138,
              y: 0,
              width: 72,
              slantX: -82,
              height: 312,
              rgb: '255, 196, 124',
              alpha: 0.10,
              floorLanding: true,
              motes: 7,
              seed: 102.1,
            },
            {
              x: 382,
              y: 0,
              width: 76,
              slantX: -90,
              height: 308,
              rgb: '255, 206, 134',
              alpha: 0.095,
              floorLanding: true,
              motes: 6,
              seed: 102.2,
            },
          ],
          pools: [
            { x: 320, y: 74, radius: 42, rgb: '255, 210, 128', intensity: 0.20, aspect: 0.95, seed: 1 },
            { x: 320, y: 212, radius: 64, rgb: '255, 202, 116', intensity: 0.20, aspect: 0.65, seed: 2 },
            { x: 214, y: 180, radius: 36, rgb: '255, 212, 118', intensity: 0.18, aspect: 0.85, flicker: 0.04, seed: 4 },
            { x: 526, y: 180, radius: 36, rgb: '255, 212, 118', intensity: 0.18, aspect: 0.85, flicker: 0.04, seed: 6 },
          ],
          speculars: [
            { x: 320, y: 262, width: 70, height: 14, rgb: '255, 216, 148', alpha: 0.12, seed: 14 },
          ],
          framing: 'foliage_boughs',
          framingColor: '#1b0f1e',
        }
      : {
          ambientAlpha: 0.0,
          edgeVignetteAlpha: 0.05,
          edgeVignetteRgb: '18, 16, 28',
          crevices: [{ y: 232, x0: 0, x1: LANDMARK_W, thickness: 3, alpha: 0.22 }],
          shafts: [
            {
              x: 248,
              y: 0,
              width: 82,
              slantX: -88,
              height: 312,
              rgb: '255, 242, 196',
              alpha: 0.075,
              floorLanding: true,
              motes: 7,
              seed: 103.1,
            },
            {
              x: 472,
              y: 0,
              width: 64,
              slantX: -76,
              height: 300,
              rgb: '255, 244, 204',
              alpha: 0.065,
              floorLanding: true,
              motes: 5,
              seed: 103.2,
            },
          ],
          pools: [
            { x: 320, y: 74, radius: 34, rgb: '255, 242, 186', intensity: 0.10, aspect: 0.95, seed: 1 },
            { x: 320, y: 214, radius: 56, rgb: '255, 236, 178', intensity: 0.11, aspect: 0.56, seed: 2 },
          ],
          framing: 'foliage_boughs',
          framingColor: '#131b1a',
        };

  applyPixelcoreSceneLighting(ctx, LANDMARK_W, LANDMARK_H, timeSec, schoolLighting);
}

// ============================================================================
// 5. Scene 2: 🏢 昭盛绒光集团大楼（绒海市金融港）
// ============================================================================

function renderZhaoshengPlaza(
  ctx: CanvasRenderingContext2D,
  params: StoryLandmarkRenderParams
) {
  const { timeMs, skyMode, season, hoveredId } = params;
  const pal = getSeasonPalette(season, skyMode);
  const night = skyMode === 'night';
  const sunset = skyMode === 'sunset';

  drawSharedSky(ctx, skyMode, timeMs, 212, 'zhaosheng');

  // Distant Financial Harbor skyline towers
  const bgTowers: [number, number, number, number][] = [
    [6, 86, 46, 134],
    [56, 62, 54, 158],
    [118, 96, 48, 124],
    [474, 72, 52, 148],
    [532, 48, 56, 172],
    [594, 88, 44, 132],
  ];
  for (let i = 0; i < bgTowers.length; i++) {
    const [tx, ty, tw, th] = bgTowers[i];
    const col = night ? '#151936' : sunset ? '#4c2d5e' : '#4a6b94';
    const hi = night ? '#272f5c' : sunset ? '#7c4375' : '#6f95bf';
    drawBevelPanel(ctx, tx, ty, tw, th, col, hi, '#0b0d1f', '#0a0c1c');
    // Lit office window grids
    for (let wy = ty + 8; wy < ty + th - 14; wy += 9) {
      for (let wx = tx + 6; wx < tx + tw - 8; wx += 9) {
        const lit = hash2d(wx + i * 7, wy) > (night ? 0.35 : 0.62);
        if (lit) {
          fillR(ctx, wx, wy, 5, 4, night ? '#fde68a' : sunset ? '#fed7aa' : '#e0f2fe');
        }
      }
    }
    // Rooftop communication spires & subtle rotating golden harbor beacon glints at sunset/night
    const spireX = tx + Math.round(tw * 0.5);
    fillR(ctx, spireX, ty - 10, 1.5, 10, night ? '#334155' : '#64748b');
    if (night || sunset) {
      const rot = Math.sin(timeMs * 0.0028 + i * 1.35);
      const beaconAlpha = 0.25 + Math.max(0, rot) * 0.75;
      drawLayeredHalo(ctx, spireX + 0.5, ty - 10, 8 + Math.max(0, rot) * 7, '253, 224, 71', beaconAlpha * (night ? 0.42 : 0.28), 3);
      fillR(ctx, spireX - 0.5, ty - 11, 2.5, 2.5, '#fef08a');
      if (rot > 0.55) {
        // Crisp rotating golden lighthouse-like glint arms
        const glintLen = 5 + (rot - 0.55) * 14;
        ctx.fillStyle = `rgba(254, 249, 195, ${((rot - 0.55) * 1.8).toFixed(2)})`;
        ctx.fillRect(Math.round(spireX - glintLen), Math.round(ty - 10.5), Math.round(glintLen * 2 + 1), 1);
        ctx.fillRect(Math.round(spireX), Math.round(ty - 10 - glintLen * 0.6), 1, Math.round(glintLen * 1.2 + 1));
      }
    }
  }

  // Distant gliding pixel car headlights & ruby taillights streaking along the Financial Harbor skyline avenue!
  {
    const aveY = 216;
    fillR(ctx, 0, aveY - 2, 166, 16, night ? '#0b0e1e' : '#263147');
    fillR(ctx, 474, aveY - 2, 166, 16, night ? '#0b0e1e' : '#263147');
    fillR(ctx, 0, aveY + 5, 166, 1, 'rgba(250, 204, 21, 0.35)');
    fillR(ctx, 474, aveY + 5, 166, 1, 'rgba(250, 204, 21, 0.35)');
    for (let c = 0; c < 10; c++) {
      const goingRight = c % 2 === 0;
      const laneY = goingRight ? aveY + 1.5 : aveY + 8.5;
      const speed = 0.042 + (c % 3) * 0.014;
      const rawX = goingRight
        ? (hash2d(c, 927) * 680 + timeMs * speed) % 680 - 20
        : 660 - ((hash2d(c, 929) * 680 + timeMs * speed) % 680);
      // Only visible on open skyline avenue left & right of central skyscraper
      if (rawX > 162 && rawX < 476) continue;
      const bodyCol = c % 3 === 0 ? '#475569' : '#334155';
      fillR(ctx, rawX - 3, laneY - 1, 6, 2.5, bodyCol);
      if (goingRight) {
        // Warm golden-white headlight + motion light streak
        fillR(ctx, rawX + 2.5, laneY - 0.5, 2, 1.5, '#fef9c3');
        fillR(ctx, rawX + 4.5, laneY - 0.5, 9, 1.5, night ? 'rgba(254, 240, 138, 0.42)' : 'rgba(255, 251, 235, 0.25)');
        fillR(ctx, rawX - 3.5, laneY - 0.3, 1.5, 1.2, '#f43f5e');
      } else {
        // Ruby-red taillight + trailing neon streak
        fillR(ctx, rawX - 3.5, laneY - 0.5, 2, 1.5, '#fef9c3');
        fillR(ctx, rawX + 2.5, laneY - 0.5, 2, 1.5, '#f43f5e');
        fillR(ctx, rawX + 4.5, laneY - 0.3, 10, 1.3, night ? 'rgba(244, 63, 94, 0.46)' : 'rgba(244, 63, 94, 0.24)');
      }
    }
  }

  // === CENTERPIECE: OBSIDIAN-GLASS & BURNISHED-GOLD ZHAOSHENG SKYSCRAPER ===
  const towerX = 166;
  const towerW = 308;
  // Upper obsidian glass curtain wall rising off the top edge
  drawBevelPanel(
    ctx,
    towerX,
    0,
    towerW,
    240,
    night ? '#0e1126' : sunset ? '#231a3d' : '#1a2744',
    night ? '#2c3563' : '#3d5885',
    '#070814',
    '#05060f'
  );
  // Diagonal glass reflection sheen bands (Koi-density specular glass!)
  ctx.fillStyle = night
    ? 'rgba(192, 132, 252, 0.08)'
    : sunset
    ? 'rgba(253, 186, 116, 0.14)'
    : 'rgba(186, 230, 253, 0.16)';
  ctx.beginPath();
  ctx.moveTo(212, 0);
  ctx.lineTo(254, 0);
  ctx.lineTo(186, 180);
  ctx.lineTo(168, 180);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(390, 0);
  ctx.lineTo(422, 0);
  ctx.lineTo(352, 180);
  ctx.lineTo(324, 180);
  ctx.closePath();
  ctx.fill();

  // Burnished-gold vertical Art-Deco pilasters
  for (const gx of [170, 224, 412, 468]) {
    fillR(ctx, gx, 0, 5, 236, '#b45309');
    fillR(ctx, gx + 1, 0, 2, 236, '#fde047');
  }
  // Luminous skyscraper floor window bays
  for (let row = 0; row < 8; row++) {
    const wy = 8 + row * 16;
    for (let col = 0; col < 11; col++) {
      const wx = 182 + col * 25;
      if (wx >= 220 && wx <= 228) continue;
      if (wx >= 408 && wx <= 416) continue;
      const lit = hash2d(col + 3, row + 7) > (night ? 0.25 : 0.48);
      fillR(
        ctx,
        wx,
        wy,
        18,
        9,
        lit
          ? night
            ? 'rgba(254, 240, 138, 0.72)'
            : sunset
            ? 'rgba(253, 186, 116, 0.62)'
            : 'rgba(186, 230, 253, 0.56)'
          : 'rgba(15, 23, 42, 0.72)'
      );
    }
  }
  // Dual animated diagonal specular light sweeps shimmering smoothly across the skyscraper's glass curtain wall!
  const facadeSweepX = 176 + ((timeMs * 0.028) % 340);
  const facadeSweep2X = 176 + (((timeMs * 0.028) + 170) % 340);
  ctx.save();
  ctx.beginPath();
  ctx.rect(towerX + 2, 0, towerW - 4, 172);
  ctx.clip();
  // Primary wide silver-gold specular sweep
  ctx.fillStyle = night
    ? 'rgba(254, 240, 138, 0.12)'
    : sunset
    ? 'rgba(254, 215, 170, 0.17)'
    : 'rgba(224, 242, 254, 0.22)';
  ctx.beginPath();
  ctx.moveTo(facadeSweepX, 0);
  ctx.lineTo(facadeSweepX + 24, 0);
  ctx.lineTo(facadeSweepX - 42, 172);
  ctx.lineTo(facadeSweepX - 66, 172);
  ctx.closePath();
  ctx.fill();
  // Crisp leading edge specular highlight line
  ctx.fillStyle = night ? 'rgba(255, 251, 235, 0.22)' : 'rgba(255, 255, 255, 0.36)';
  ctx.beginPath();
  ctx.moveTo(facadeSweepX + 18, 0);
  ctx.lineTo(facadeSweepX + 23, 0);
  ctx.lineTo(facadeSweepX - 43, 172);
  ctx.lineTo(facadeSweepX - 48, 172);
  ctx.closePath();
  ctx.fill();
  // Secondary sleek cyan-violet glass sweep
  ctx.fillStyle = night ? 'rgba(165, 243, 252, 0.11)' : 'rgba(186, 230, 253, 0.14)';
  ctx.beginPath();
  ctx.moveTo(facadeSweep2X, 0);
  ctx.lineTo(facadeSweep2X + 12, 0);
  ctx.lineTo(facadeSweep2X - 54, 172);
  ctx.lineTo(facadeSweep2X - 66, 172);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  for (let s = 0; s < 22; s++) {
    const sx = 178 + Math.floor(hash2d(s, 911) * 284);
    const sy = 6 + Math.floor(hash2d(s, 919) * 120);
    const tw = Math.sin(timeMs * 0.0038 + s * 2.13);
    if (tw > 0.48) {
      const a = ((tw - 0.48) / 0.52) * (night ? 0.85 : 0.68);
      const col = s % 3 === 0 ? `rgba(254, 240, 138, ${a.toFixed(2)})` : s % 3 === 1 ? `rgba(224, 242, 254, ${a.toFixed(2)})` : `rgba(233, 213, 255, ${a.toFixed(2)})`;
      fillR(ctx, sx, sy, 1.5, 1.5, col);
      if (tw > 0.82) {
        fillR(ctx, sx - 1.5, sy, 4.5, 1, col);
        fillR(ctx, sx, sy - 1.5, 1, 4.5, col);
      }
    }
  }

  // Grand Golden Corporate Crest Banner: `昭盛集团 · ZHAOSHENG`
  drawBevelPanel(ctx, 210, 132, 220, 28, '#120a24', '#fef08a', '#92400e', '#f59e0b');
  if (night || sunset) {
    drawLayeredHalo(ctx, 320, 146, 46, '245, 158, 11', 0.22, 3);
  }
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('👑 昭盛集团 · ZHAOSHENG', 320, 150);
  ctx.textAlign = 'left';

  // Inviting Glowing Revolving Glass Atrium Lobby Entrance (旋转玻璃大门, center of building facade)
  const lobbyPulse = 0.8 + 0.2 * Math.sin(timeMs * 0.0038);
  drawBevelPanel(ctx, 256, 174, 128, 66, '#0f172a', '#fde047', '#020617', '#d97706');
  // Illuminated gold canopy fascia ("LOBBY")
  drawBevelPanel(ctx, 286, 165, 68, 12, '#1e1b4b', '#fef08a', '#92400e', '#f59e0b');
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 6.5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('✦ LOBBY ✦', 320, 173.5);
  ctx.textAlign = 'left';
  // Warm golden lobby interior glow
  fillR(ctx, 262, 180, 116, 56, night ? '#422006' : '#78350f');
  fillR(ctx, 272, 186, 96, 48, night ? '#b45309' : '#d97706');
  fillR(ctx, 286, 190, 68, 42, '#f59e0b');
  // Animated revolving glass door blades with specular shimmer!
  const doorPhase = (timeMs * 0.0022) % Math.PI;
  const bladeOff = Math.cos(doorPhase) * 24;
  fillR(ctx, 320 - 28, 186, 56, 48, 'rgba(186, 230, 253, 0.3)');
  fillR(ctx, 320 + bladeOff - 1.5, 186, 3, 48, '#fde047');
  fillR(ctx, 320 - bladeOff - 1.5, 186, 3, 48, '#e0f2fe');
  fillR(ctx, 318.5, 186, 3, 48, '#f59e0b');
  // Warm inviting entrance halo + pulsing welcome threshold cue
  drawLayeredHalo(ctx, 320, 212, night ? 44 : 30, '253, 224, 71', (night ? 0.32 : 0.18) * lobbyPulse, 4);
  const lobChevY = 179 + Math.sin(timeMs * 0.0046) * 1.2;
  fillR(ctx, 316, lobChevY, 8, 1.3, '#fef9c3');
  fillR(ctx, 317.5, lobChevY + 1.3, 5, 1.3, '#fde047');
  fillR(ctx, 319, lobChevY + 2.6, 2, 1.3, '#f59e0b');

  // Fluttering Navy-Gold Corporate Plaza Flags flanking the Zhaosheng Skyscraper!
  const flagPoles = [
    { x: 152, h: 72, ph: 0.0 },
    { x: 484, h: 72, ph: 1.6 },
    { x: 506, h: 64, ph: 3.1 },
    { x: 528, h: 58, ph: 4.4 },
  ] as const;
  for (let i = 0; i < flagPoles.length; i++) {
    const fp = flagPoles[i];
    const topY = 238 - fp.h;
    // Polished chrome flagpole + gold finial orb
    fillR(ctx, fp.x, topY, 2, fp.h, '#94a3b8');
    fillR(ctx, fp.x, topY, 1, fp.h, '#f8fafc');
    fillR(ctx, fp.x - 1, topY - 2, 4, 3, '#fde047');
    // Smoothly rippling navy-and-gold corporate banner flag
    for (let seg = 0; seg < 6; seg++) {
      const wave = Math.sin(timeMs * 0.0062 - seg * 0.65 + fp.ph) * (0.7 + seg * 0.32);
      const fx = fp.x + 2 + seg * 3.2;
      const fy = topY + 2 + wave;
      fillR(ctx, fx, fy, 3.6, 11, '#1e3a8a');
      fillR(ctx, fx, fy, 3.6, 2, '#f59e0b'); // top gold trim
      fillR(ctx, fx, fy + 9, 3.6, 2, '#f59e0b'); // bottom gold trim
      if (seg === 2 || seg === 3) {
        fillR(ctx, fx, fy + 4.5, 3, 2, '#fef08a'); // golden corporate crest bar
      }
    }
  }

  // === HOTSPOT PROP 1: 📊 Financial Ticker Billboard (`Z-CAPITAL +404%`) on Left Facade ===
  const lobbyHl = hoveredId === 'tower_lobby';
  drawBevelPanel(
    ctx,
    78,
    176,
    98,
    58,
    '#090d1f',
    lobbyHl ? '#fef08a' : '#38bdf8',
    '#020617',
    lobbyHl ? '#fef08a' : '#0284c7'
  );
  fillR(ctx, 83, 181, 88, 13, '#1e1b4b');
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 7.5px monospace';
  ctx.fillText('Z-CAPITAL +404%', 86, 190);
  // Animated miniature candlestick equity chart
  const bars = [10, 14, 12, 18, 22, 19, 27, 30];
  for (let b = 0; b < bars.length; b++) {
    const pulse = Math.sin(timeMs * 0.004 + b) * 1.5;
    const bh = bars[b] + pulse;
    const bx = 86 + b * 10;
    fillR(ctx, bx, 228 - bh, 6, bh, b >= 5 ? '#34d399' : b === 2 ? '#f43f5e' : '#38bdf8');
  }
  if (night) drawLayeredHalo(ctx, 127, 205, 32, '56, 189, 248', 0.16, 2);

  // Ornamental seasonal plaza trees in marble planters
  drawSeasonalTree(ctx, 44, 232, 0.85, pal, timeMs, 101);
  drawSeasonalTree(ctx, 594, 232, 0.85, pal, timeMs, 109);
  drawBevelPanel(ctx, 26, 226, 36, 16, '#e2e8f0', '#ffffff', '#94a3b8', '#334155');
  drawBevelPanel(ctx, 576, 226, 36, 16, '#e2e8f0', '#ffffff', '#94a3b8', '#334155');

  // === POLISHED MARBLE STARLIGHT PLAZA GROUND (y = 238..360) ===
  const marbleA = night ? '#262b42' : sunset ? '#b8a9bd' : '#dbe3ed';
  const marbleB = night ? '#1f2338' : sunset ? '#a493ab' : '#c7d3e3';
  const marbleLine = night ? '#3c4366' : '#94a3b8';
  fillR(ctx, 0, 238, LANDMARK_W, 122, marbleA);
  // Checkerboard marble plaza tiles + subtle shimmering specular reflections
  for (let row = 0; row < 9; row++) {
    const ty = 240 + row * 14;
    fillR(ctx, 0, ty, LANDMARK_W, 1, marbleLine);
    for (let col = 0; col < 22; col++) {
      const tx = col * 30;
      if ((row + col) % 2 === 0) {
        fillR(ctx, tx + 1, ty + 1, 28, 12, marbleB);
      }
      fillR(ctx, tx, ty, 1, 14, marbleLine);
      // Shimmering specular marble reflection pulse on alternating polished tiles
      const tileWave = Math.sin(timeMs * 0.0022 + col * 0.62 + row * 0.95);
      if (tileWave > 0.62) {
        const sa = ((tileWave - 0.62) / 0.38) * (night ? 0.22 : 0.28);
        fillR(
          ctx,
          tx + 3,
          ty + 2,
          12,
          2,
          night
            ? `rgba(192, 132, 252, ${sa.toFixed(2)})`
            : sunset
            ? `rgba(254, 240, 138, ${sa.toFixed(2)})`
            : `rgba(255, 255, 255, ${sa.toFixed(2)})`
        );
      }
    }
  }
  // Subtle polished marble specular reflection streaks from lobby & starlight fountain
  const lobbyReflA = night ? 0.14 : sunset ? 0.11 : 0.08;
  fillR(ctx, 276, 252, 88, 6, `rgba(254, 240, 138, ${lobbyReflA.toFixed(2)})`);
  fillR(ctx, 290, 258, 60, 4, `rgba(253, 224, 71, ${(lobbyReflA * 0.7).toFixed(2)})`);
  for (let g = 0; g < 16; g++) {
    const gx = 16 + Math.floor(hash2d(g, 941) * 608);
    const gy = 244 + Math.floor(hash2d(g, 947) * 108);
    const spark = Math.sin(timeMs * 0.0044 + g * 1.9);
    if (spark > 0.65) {
      const a = ((spark - 0.65) / 0.35) * 0.85;
      fillR(ctx, gx, gy, 2, 1, `rgba(255, 255, 255, ${a.toFixed(2)})`);
      fillR(ctx, gx + 0.5, gy - 1, 1, 3, `rgba(224, 242, 254, ${(a * 0.8).toFixed(2)})`);
    }
  }
  // Plush crimson-and-gold entrance welcome carpet right outside the revolving doors (stops cleanly before fountain!)
  drawBevelPanel(ctx, 294, 239, 52, 12, '#7f1d1d', '#b91c1c', '#450a0a', '#d97706');
  fillR(ctx, 298, 242, 44, 6, '#991b1b');
  fillR(ctx, 296, 240, 48, 1, '#fde047');
  fillR(ctx, 296, 249, 48, 1, '#fde047');
  if (pal.snowCap) {
    // Frosty snowdrifts along plaza corners
    fillR(ctx, 0, 238, 70, 6, '#f8fafc');
    fillR(ctx, 560, 238, 80, 6, '#f8fafc');
  }

  // === HOTSPOT PROP 2: ⛲ 昭盛星晶喷泉 (Gleaming Koi-Density Star-Crystal Fountain, ZERO blur!) ===
  const drawFountain = () => {
    const fHl = hoveredId === 'fountain';
    const fx = 272;
    const fy = 266;
    const prismBob = Math.sin(timeMs * 0.0042) * 2.2;
    // Soft marble reflection shadow
    ctx.fillStyle = 'rgba(12, 16, 36, 0.32)';
    ctx.beginPath();
    ctx.ellipse(fx, fy + 9, 51, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    // Outer burnished-gold & obsidian-marble octagonal stepped rim
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(fx, fy + 6, 49, 16.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fHl ? '#fef08a' : '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(fx, fy + 4, 47, 14.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Gilded inlay ring around marble lip
    ctx.strokeStyle = fHl ? '#fef9c3' : '#f59e0b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(fx, fy + 4, 43.5, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Sparkling star-crystal turquoise basin water with shimmering depth bands
    ctx.fillStyle = night ? '#0c4a6e' : '#0284c7';
    ctx.beginPath();
    ctx.ellipse(fx, fy + 4, 41, 11.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = night ? '#0284c7' : '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(fx, fy + 3.5, 34, 8.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#67e8f9';
    ctx.beginPath();
    ctx.ellipse(fx, fy + 3, 25, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Shimmering sunken wishing coins glittering on the pool floor
    for (let c = 0; c < 6; c++) {
      const ca = c * 1.1 + 0.3;
      const cx0 = fx + Math.cos(ca) * (16 + (c % 2) * 11);
      const cy0 = fy + 4 + Math.sin(ca) * 5;
      const gl = Math.sin(timeMs * 0.005 + c * 2) > 0.3;
      fillR(ctx, cx0, cy0, 2, 1.5, gl ? '#fef9c3' : '#f59e0b');
    }
    // Layered translucent star-crystal glow (zero blur!)
    drawLayeredHalo(ctx, fx, fy - 4, night ? 40 : 28, '103, 232, 249', night ? 0.3 : 0.16, 4);

    // Center tiered marble-and-gold pedestal with crystal water flutes
    drawBevelPanel(ctx, fx - 10, fy - 18, 20, 22, '#f1f5f9', '#ffffff', '#94a3b8', '#1e293b');
    fillR(ctx, fx - 9, fy - 18, 18, 2, '#fbbf24');
    // Lower crystal bowl
    drawBevelPanel(ctx, fx - 21, fy - 23, 42, 7, '#e2e8f0', '#ffffff', '#94a3b8', '#334155');
    fillR(ctx, fx - 18, fy - 22, 36, 2.5, '#67e8f9');
    // Upper slender gilded column & bowl
    drawBevelPanel(ctx, fx - 6, fy - 37, 12, 14, '#f8fafc', '#ffffff', '#94a3b8', '#334155');
    drawBevelPanel(ctx, fx - 12, fy - 39, 24, 5, '#fef3c7', '#ffffff', '#d97706', '#78350f');
    fillR(ctx, fx - 10, fy - 38, 20, 2, '#a5f3fc');

    // Floating Faceted Sapphire-Gold Star Crystal Spire above fountain!
    const cryY = Math.round(fy - 49 + prismBob);
    drawLayeredHalo(ctx, fx, cryY, 16, '253, 224, 71', 0.34, 3);
    drawLayeredHalo(ctx, fx, cryY, 12, '103, 232, 249', 0.38, 2);
    // Faceted crystal diamond
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(fx, cryY - 9);
    ctx.lineTo(fx + 6.5, cryY);
    ctx.lineTo(fx, cryY + 8);
    ctx.lineTo(fx - 6.5, cryY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#67e8f9';
    ctx.beginPath();
    ctx.moveTo(fx, cryY - 8);
    ctx.lineTo(fx - 5, cryY);
    ctx.lineTo(fx, cryY + 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.moveTo(fx, cryY - 5);
    ctx.lineTo(fx + 2.5, cryY - 1);
    ctx.lineTo(fx, cryY + 2);
    ctx.lineTo(fx - 2.5, cryY - 1);
    ctx.closePath();
    ctx.fill();
    // Gold orbiting crown ring around crystal
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(fx, cryY + 1, 9, 2.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Multi-tier sparkling water curtain arcs!
    for (let s = 0; s < 14; s++) {
      const side = s < 7 ? -1 : 1;
      const tier = s % 2;
      const t = ((timeMs * 0.0024 + (s % 7) * 0.14) % 1);
      const ax = fx + side * ((tier === 0 ? 4 : 11) + t * (tier === 0 ? 31 : 22));
      const ay = (tier === 0 ? fy - 38 : fy - 22) + t * t * (tier === 0 ? 44 : 28) - (1 - t) * 7;
      fillR(ctx, ax, ay, 2.5, 2.5, t > 0.72 ? '#ffffff' : tier === 0 ? '#a5f3fc' : '#67e8f9');
    }
    // Dual expanding foam splash rings on water surface
    for (let r = 0; r < 2; r++) {
      const rPulse = 10 + ((timeMs * 0.015 + r * 14) % 28);
      ctx.strokeStyle = `rgba(224, 242, 254, ${(0.65 - (rPulse - 10) / 48).toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(fx, fy + 4, rPulse, rPulse * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Animated rising crystal-gold fountain mist puffs & sparkling starlight droplets!
    for (let mp0 = 0; mp0 < 6; mp0++) {
      const p = (timeMs * 0.00055 + mp0 / 6) % 1;
      const mx = fx + Math.sin(timeMs * 0.002 + mp0 * 1.9) * 24;
      const my = fy - 4 - p * 46;
      const ma = Math.sin(p * Math.PI) * 0.22;
      ctx.fillStyle = mp0 % 2 === 0 ? `rgba(165, 243, 252, ${ma.toFixed(3)})` : `rgba(254, 240, 138, ${(ma * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(mx, my, 10 + p * 8, 3.5 + p * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let m = 0; m < 20; m++) {
      const mp = (timeMs * 0.00095 + m / 20) % 1;
      const spreadX = (hash2d(m, 967) - 0.5) * 74;
      const mx = fx + spreadX + Math.sin(timeMs * 0.003 + m * 1.7) * 3.5;
      const my = fy + 2 - mp * 54;
      const ma = Math.sin(mp * Math.PI) * 0.92;
      const mCol =
        m % 3 === 0
          ? `rgba(255, 255, 255, ${ma.toFixed(2)})`
          : m % 3 === 1
          ? `rgba(165, 243, 252, ${ma.toFixed(2)})`
          : `rgba(254, 240, 138, ${(ma * 0.94).toFixed(2)})`;
      fillR(ctx, mx, my, 1.5, 1.5, mCol);
      if (m % 3 === 0 && ma > 0.5) {
        fillR(ctx, mx - 1.5, my, 4, 0.8, mCol);
        fillR(ctx, mx + 0.2, my - 1.5, 0.8, 4, mCol);
      }
    }
  };

  // === NEW PHYSICAL PROP: 🪑 大理石广场长椅 (Polished Marble & Burnished Gold Bench, x=62..114, y=264..282) ===
  const drawPlazaBench = () => {
    const bHl = hoveredId === 'plazaBench';
    // Subtle ground shadow
    ctx.fillStyle = 'rgba(15, 18, 40, 0.28)';
    ctx.fillRect(61, 278, 54, 4);
    // Sculpted white marble pedestals
    drawBevelPanel(ctx, 66, 272, 8, 8, '#cbd5e1', '#f8fafc', '#64748b', '#1e293b');
    drawBevelPanel(ctx, 102, 272, 8, 8, '#cbd5e1', '#f8fafc', '#64748b', '#1e293b');
    // Polished marble backrest with gold trim
    drawBevelPanel(
      ctx,
      62,
      260,
      52,
      7,
      '#e2e8f0',
      bHl ? '#fef08a' : '#ffffff',
      '#94a3b8',
      bHl ? '#fef08a' : '#334155'
    );
    fillR(ctx, 64, 261, 48, 1.5, '#fbbf24');
    // Polished marble seat slab with burnished gold edge
    drawBevelPanel(
      ctx,
      60,
      268,
      56,
      6,
      '#f1f5f9',
      bHl ? '#fef08a' : '#ffffff',
      '#94a3b8',
      bHl ? '#fef08a' : '#1e293b'
    );
    fillR(ctx, 62, 272, 52, 1.2, '#f59e0b');
  };

  // === HOTSPOT PROP 3: 🚗 Sleek Purple-Gold Executive Starlight Sedan (x=510..616, y=274..308) ===
  const drawLuxurySedan = () => {
    const cHl = hoveredId === 'luxury_car';
    const cx = 508;
    const cy = 276;
    // Soft car shadow
    ctx.fillStyle = 'rgba(10, 8, 20, 0.42)';
    ctx.fillRect(cx + 4, cy + 25, 104, 7);
    // Lower executive body (deep amethyst-obsidian with gold trim)
    drawBevelPanel(
      ctx,
      cx + 2,
      cy + 10,
      108,
      17,
      '#2e1065',
      cHl ? '#fef08a' : '#7c3aed',
      '#13062b',
      cHl ? '#fef08a' : '#090414'
    );
    // Sleek coupe roofline & tinted windshield
    ctx.fillStyle = '#090414';
    ctx.beginPath();
    ctx.moveTo(cx + 20, cy + 12);
    ctx.lineTo(cx + 36, cy - 2);
    ctx.lineTo(cx + 82, cy - 2);
    ctx.lineTo(cx + 96, cy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3b0764';
    ctx.beginPath();
    ctx.moveTo(cx + 22, cy + 11);
    ctx.lineTo(cx + 37, cy);
    ctx.lineTo(cx + 80, cy);
    ctx.lineTo(cx + 93, cy + 11);
    ctx.closePath();
    ctx.fill();
    // Tinted glass cabin windows
    fillR(ctx, cx + 36, cy + 2, 22, 8, '#38bdf8');
    fillR(ctx, cx + 61, cy + 2, 20, 8, '#0ea5e9');
    fillR(ctx, cx + 38, cy + 3, 6, 3, '#e0f2fe'); // glass glint
    // Burnished-gold body beltline stripe
    fillR(ctx, cx + 4, cy + 17, 104, 2, '#fbbf24');
    fillR(ctx, cx + 4, cy + 17, 104, 1, '#fef08a');
    // Glowing LED headlights (facing left toward plaza)
    fillR(ctx, cx + 2, cy + 13, 5, 4, '#fef9c3');
    if (night || sunset) {
      ctx.fillStyle = 'rgba(254, 249, 195, 0.18)';
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy + 13);
      ctx.lineTo(cx - 34, cy + 6);
      ctx.lineTo(cx - 34, cy + 24);
      ctx.lineTo(cx + 2, cy + 17);
      ctx.closePath();
      ctx.fill();
    }
    // Ruby taillights
    fillR(ctx, cx + 105, cy + 13, 4, 4, '#f43f5e');
    // Gold alloy wheels
    for (const wx of [cx + 24, cx + 88]) {
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(wx, cy + 25, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(wx, cy + 25, 4.5, 0, Math.PI * 2);
      ctx.fill();
      fillR(ctx, wx - 1, cy + 24, 2, 2, '#1e1b4b');
    }
  };

  // === Y-SORTED PLAZA OBJECTS & ACTORS ===
  const activeAction = params.playerAction ?? null;
  const playerSortY = activeAction ? activeAction.y : params.playerY;

  const drawables: { y: number; draw: () => void }[] = [
    { y: 274, draw: drawFountain },
    { y: 275, draw: drawPlazaBench },
    {
      y: 266,
      draw: () => drawStorybookRift(ctx, 468, 266, timeMs, 'violet', hoveredId === 'story_npc'),
    },
    {
      y: 270,
      draw: () => drawNPC_ShenZhaoning(ctx, 424, 270, timeMs, hoveredId === 'story_npc'),
    },
    { y: 304, draw: drawLuxurySedan },
    {
      y: params.petY,
      draw: () => {
        drawWorldPet(ctx, params.petX, params.petY, params.pet, params.petFacing, params.petState, timeMs);
        if (params.petBubbleText) {
          drawPetSpeechBubble(ctx, params.petX, params.petY, params.petBubbleText, timeMs, true);
        }
      },
    },
    {
      y: playerSortY,
      draw: () => {
        drawInteractiveWorldCharacter(
          ctx,
          params.playerX,
          params.playerY,
          params.character,
          params.playerFacing,
          params.playerMoving,
          timeMs,
          activeAction
        );
        if (params.activeEmote) {
          const ex = activeAction ? activeAction.x : params.playerX;
          const ey = activeAction ? activeAction.y : params.playerY;
          drawPlayerEmote(ctx, ex, ey, params.activeEmote, timeMs);
        }
      },
    },
  ];
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  drawSeasonalParticles(ctx, season, skyMode, timeMs);

  // Pixelcore 2D Executive Plaza Lighting: Purple-Gold Marble Speculars, Lobby Pools & Fountain Shimmer
  const timeSec = timeMs * 0.001;
  const zhaoshengLighting: PixelcoreLightingPreset = night
    ? {
        ambientRgb: '14, 10, 34',
        ambientAlpha: 0.14,
        edgeVignetteAlpha: 0.16,
        edgeVignetteRgb: '10, 8, 24',
        crevices: [{ y: 238, x0: 0, x1: LANDMARK_W, thickness: 3, alpha: 0.38 }],
        shafts: [
          {
            x: 186,
            y: 0,
            width: 70,
            slantX: -72,
            height: 312,
            rgb: '196, 168, 255',
            alpha: 0.085,
            floorLanding: true,
            motes: 7,
            seed: 201.1,
          },
          {
            x: 382,
            y: 0,
            width: 64,
            slantX: -66,
            height: 304,
            rgb: '255, 224, 144',
            alpha: 0.08,
            floorLanding: true,
            motes: 6,
            seed: 201.2,
          },
        ],
        pools: [
          // Illuminated revolving glass atrium lobby + corporate crest gold pools
          { x: 320, y: 206, radius: 82, rgb: '255, 214, 104', intensity: 0.30, aspect: 0.66, flicker: 0.03, seed: 21 },
          { x: 320, y: 248, radius: 96, rgb: '255, 206, 98', intensity: 0.22, aspect: 0.32, flicker: 0.03, seed: 22 },
          { x: 320, y: 146, radius: 74, rgb: '255, 198, 86', intensity: 0.18, aspect: 0.36, seed: 23 },
          // Star-Crystal Fountain turquoise & gold shimmer
          { x: 272, y: 244, radius: 72, rgb: '103, 232, 249', intensity: 0.26, aspect: 0.52, flicker: 0.05, seed: 24 },
          { x: 272, y: 218, radius: 34, rgb: '254, 232, 128', intensity: 0.22, aspect: 0.85, flicker: 0.04, seed: 25 },
          // Ticker billboard cyan glow & violet rift accent & sedan headlights
          { x: 127, y: 205, radius: 56, rgb: '56, 189, 248', intensity: 0.18, aspect: 0.65, seed: 26 },
          { x: 468, y: 260, radius: 46, rgb: '192, 132, 252', intensity: 0.20, aspect: 0.65, flicker: 0.05, seed: 27 },
          { x: 486, y: 294, radius: 44, rgb: '255, 242, 178', intensity: 0.18, aspect: 0.36, seed: 28 },
        ],
        speculars: [
          { x: 320, y: 256, width: 102, height: 18, rgb: '255, 224, 122', alpha: 0.18, seed: 31 },
          { x: 272, y: 286, width: 88, height: 18, rgb: '103, 232, 249', alpha: 0.16, seed: 32 },
          { x: 154, y: 272, width: 78, height: 16, rgb: '192, 132, 252', alpha: 0.14, seed: 33 },
          { x: 454, y: 296, width: 84, height: 18, rgb: '216, 168, 255', alpha: 0.14, seed: 34 },
          { x: 326, y: 318, width: 112, height: 18, rgb: '255, 218, 134', alpha: 0.13, seed: 35 },
        ],
        framing: 'none',
      }
    : sunset
      ? {
          ambientRgb: '34, 14, 44',
          ambientAlpha: 0.08,
          edgeVignetteAlpha: 0.11,
          edgeVignetteRgb: '20, 10, 30',
          crevices: [{ y: 238, x0: 0, x1: LANDMARK_W, thickness: 3, alpha: 0.28 }],
          shafts: [
            {
              x: 204,
              y: 0,
              width: 78,
              slantX: -78,
              height: 312,
              rgb: '255, 190, 128',
              alpha: 0.095,
              floorLanding: true,
              motes: 7,
              seed: 202.1,
            },
          ],
          pools: [
            { x: 320, y: 208, radius: 74, rgb: '255, 212, 114', intensity: 0.22, aspect: 0.64, seed: 21 },
            { x: 272, y: 244, radius: 64, rgb: '103, 232, 249', intensity: 0.20, aspect: 0.52, seed: 24 },
            { x: 468, y: 260, radius: 38, rgb: '192, 132, 252', intensity: 0.15, aspect: 0.65, seed: 27 },
          ],
          speculars: [
            { x: 320, y: 260, width: 96, height: 16, rgb: '255, 216, 136', alpha: 0.16, seed: 31 },
            { x: 272, y: 288, width: 82, height: 16, rgb: '148, 236, 255', alpha: 0.14, seed: 32 },
            { x: 452, y: 294, width: 78, height: 14, rgb: '216, 168, 255', alpha: 0.12, seed: 34 },
          ],
          framing: 'none',
        }
      : {
          ambientAlpha: 0.0,
          edgeVignetteAlpha: 0.05,
          edgeVignetteRgb: '14, 16, 34',
          crevices: [{ y: 238, x0: 0, x1: LANDMARK_W, thickness: 3, alpha: 0.22 }],
          shafts: [
            {
              x: 232,
              y: 0,
              width: 82,
              slantX: -72,
              height: 308,
              rgb: '234, 246, 255',
              alpha: 0.075,
              floorLanding: true,
              motes: 6,
              seed: 203.1,
            },
          ],
          pools: [
            { x: 320, y: 210, radius: 64, rgb: '255, 228, 148', intensity: 0.13, aspect: 0.58, seed: 21 },
            { x: 272, y: 244, radius: 58, rgb: '103, 232, 249', intensity: 0.14, aspect: 0.5, seed: 24 },
          ],
          speculars: [
            { x: 320, y: 262, width: 88, height: 14, rgb: '255, 244, 206', alpha: 0.13, seed: 31 },
            { x: 272, y: 288, width: 76, height: 14, rgb: '165, 243, 252', alpha: 0.13, seed: 32 },
            { x: 460, y: 296, width: 72, height: 14, rgb: '233, 213, 255', alpha: 0.10, seed: 34 },
          ],
          framing: 'none',
        };

  applyPixelcoreSceneLighting(ctx, LANDMARK_W, LANDMARK_H, timeSec, zhaoshengLighting);
}

// ============================================================================
// 6. Scene 3: 🏚️ 雾岭三层老宅堡垒（雾岭云杉荒原）
// ============================================================================

function drawSpruceTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number,
  snowHeavy: boolean,
  night: boolean
) {
  const dark = night ? '#0e2923' : '#1b4a3c';
  const mid = night ? '#184237' : '#2a6b54';
  fillR(ctx, cx - 2.5 * scale, baseY - 10 * scale, 5 * scale, 11 * scale, '#4a2c18');
  for (let tier = 0; tier < 3; tier++) {
    const ty = baseY - (10 + tier * 11) * scale;
    const halfW = (15 - tier * 3.5) * scale;
    const h = 15 * scale;
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(cx, ty - h);
    ctx.lineTo(cx - halfW, ty);
    ctx.lineTo(cx + halfW, ty);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.moveTo(cx, ty - h);
    ctx.lineTo(cx - halfW * 0.65, ty - 2);
    ctx.lineTo(cx + halfW * 0.4, ty - 2);
    ctx.closePath();
    ctx.fill();
    if (snowHeavy) {
      ctx.fillStyle = night ? '#cbd5e1' : '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(cx, ty - h);
      ctx.lineTo(cx - halfW * 0.55, ty - h * 0.45);
      ctx.lineTo(cx + halfW * 0.55, ty - h * 0.45);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function renderFortressPlaza(
  ctx: CanvasRenderingContext2D,
  params: StoryLandmarkRenderParams
) {
  const { timeMs, skyMode, season, hoveredId } = params;
  const pal = getSeasonPalette(season, skyMode);
  const night = skyMode === 'night';
  const sunset = skyMode === 'sunset';
  const alpineSnow = season === 'winter' || season === 'spring';

  drawSharedSky(ctx, skyMode, timeMs, 246, 'fortress');

  // Continuous misty alpine slope bridging mountain horizon (y=204) to courtyard gravel (y=244) — prevents any unpainted gap!
  fillR(ctx, 0, 204, LANDMARK_W, 42, night ? '#1d2d3d' : sunset ? '#4e425e' : '#5e7a82');
  fillR(ctx, 0, 218, LANDMARK_W, 28, alpineSnow ? (night ? '#3d5168' : '#b8cadb') : night ? '#26363c' : '#55695b');

  // Distant Storm-Cloud Silhouettes with occasional subtle sheet-lightning rim shimmer along the alpine sky!
  {
    const stormCyc = (timeMs * 0.001) % 7.5;
    const lightningFlash =
      stormCyc > 5.8 && stormCyc < 6.25
        ? Math.sin(((stormCyc - 5.8) / 0.45) * Math.PI) * (night ? 0.65 : 0.35)
        : 0;
    const stormCol = night ? 'rgba(15, 23, 42, 0.72)' : sunset ? 'rgba(49, 34, 68, 0.52)' : 'rgba(51, 71, 96, 0.42)';
    const stormEdge =
      lightningFlash > 0.05
        ? `rgba(186, 230, 253, ${(0.25 + lightningFlash * 0.65).toFixed(2)})`
        : night
        ? 'rgba(71, 85, 105, 0.35)'
        : 'rgba(148, 163, 184, 0.38)';
    for (let sc = 0; sc < 4; sc++) {
      const sx = ((hash2d(sc, 773) * 720 + timeMs * (0.003 + sc * 0.0008)) % (LANDMARK_W + 140)) - 70;
      const sy = 16 + sc * 13;
      const sw = 88 + (sc % 2) * 36;
      fillR(ctx, sx, sy + 6, sw, 11, stormCol);
      fillR(ctx, sx + 12, sy, sw - 26, 9, stormCol);
      fillR(ctx, sx + 22, sy - 4, Math.max(24, sw - 48), 6, stormCol);
      fillR(ctx, sx + 10, sy + 15, sw - 20, 2, stormEdge);
      if (lightningFlash > 0.25 && sc === 1) {
        drawLayeredHalo(ctx, sx + sw * 0.5, sy + 10, 32, '186, 230, 253', lightningFlash * 0.45, 3);
      }
    }
  }

  // Dramatic Snowy Spruce Mountain Peaks across the horizon
  const peaks: [number, number, number, number][] = [
    [-20, 210, 124, 62],
    [76, 210, 224, 48],
    [354, 210, 496, 54],
    [452, 210, 610, 74],
  ];
  for (const [x1, baseY, peakX, peakY] of peaks) {
    const x2 = peakX + (peakX - x1);
    ctx.fillStyle = night ? '#1b2b42' : sunset ? '#5c4b6e' : '#587494';
    ctx.beginPath();
    ctx.moveTo(x1, baseY);
    ctx.lineTo(peakX, peakY);
    ctx.lineTo(x2, baseY);
    ctx.closePath();
    ctx.fill();
    // Sunlit mountain ridge face
    ctx.fillStyle = night ? '#273c59' : sunset ? '#8c607c' : '#7999bd';
    ctx.beginPath();
    ctx.moveTo(peakX, peakY);
    ctx.lineTo(peakX + (x2 - peakX) * 0.45, baseY);
    ctx.lineTo(x2, baseY);
    ctx.closePath();
    ctx.fill();
    // Permanent alpine snowcap on peaks!
    ctx.fillStyle = night ? '#cbd5e1' : sunset ? '#fde2d0' : '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(peakX, peakY);
    ctx.lineTo(peakX - 28, peakY + 34);
    ctx.lineTo(peakX - 8, peakY + 26);
    ctx.lineTo(peakX + 6, peakY + 36);
    ctx.lineTo(peakX + 26, peakY + 32);
    ctx.closePath();
    ctx.fill();
  }

  // Rolling evergreen spruce treeline behind homestead
  for (const [tx, ty, sc] of [
    [28, 220, 1.1],
    [66, 214, 0.95],
    [104, 218, 1.0],
    [146, 216, 0.9],
    [474, 216, 0.92],
    [516, 220, 1.05],
    [560, 218, 1.15],
    [608, 222, 1.1],
  ] as const) {
    drawSpruceTree(ctx, tx, ty, sc, alpineSnow, night);
  }

  // === CENTERPIECE: FORTIFIED 3-STORY TIMBER & FIELDSTONE HOMESTEAD FORTRESS ===
  const hx = 178;
  const hw = 216;
  // Warm chimney + gentle cozy curling stove smoke puffs rising into mountain sky!
  drawBevelPanel(ctx, hx + 168, 42, 22, 54, '#64748b', '#94a3b8', '#334155', '#1e293b');
  drawBevelPanel(ctx, hx + 165, 39, 28, 5, '#475569', '#cbd5e1', '#1e293b', '#0f172a');
  if (night || sunset) {
    // Subtle cozy stove hearth warmth glowing faintly at chimney lip
    drawLayeredHalo(ctx, hx + 179, 39, 10, '251, 146, 60', night ? 0.34 : 0.2, 2);
  }
  for (let s = 0; s < 9; s++) {
    const p = ((timeMs * 0.00042 + s / 9) % 1);
    const curl = Math.sin(p * 7.5 + s * 1.1) * (4 + p * 7);
    const sx = hx + 179 + curl + p * 22;
    const sy = 37 - p * 46;
    const sr = 3.2 + p * 7.5;
    const a = Math.sin(p * Math.PI) * 0.56;
    // Soft shaded lower belly + cozy cream-white upper puff
    ctx.fillStyle = `rgba(148, 163, 184, ${(a * 0.72).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx + 1, sy + 1.2, sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(248, 250, 252, ${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 0.88, 0, Math.PI * 2);
    ctx.fill();
    if (p < 0.28 && (night || sunset)) {
      // Tiny cozy floating hearth ember spark near chimney mouth
      fillR(ctx, sx + Math.sin(s * 3) * 2, sy, 1.5, 1.5, '#fdba74');
    }
  }

  // 3rd Story Rooftop Deck: Solar Panels + Lush Raised Vegetable Planters!
  const sgHl = hoveredId === 'solar_garden';
  // Rooftop safety railing
  fillR(ctx, hx - 4, 84, hw + 8, 4, sgHl ? '#fef08a' : '#475569');
  for (let rx = hx; rx <= hx + hw; rx += 16) {
    fillR(ctx, rx, 70, 2, 16, '#334155');
  }
  fillR(ctx, hx - 4, 70, hw + 8, 2, '#64748b');

  // Glowing Photovoltaic Solar Panel Array (Left half of rooftop)
  for (let p = 0; p < 3; p++) {
    const px = hx + 8 + p * 32;
    drawBevelPanel(
      ctx,
      px,
      62,
      28,
      20,
      '#1e3a8a',
      sgHl ? '#fef08a' : '#60a5fa',
      '#0f172a',
      sgHl ? '#fef08a' : '#94a3b8'
    );
    // Solar cell grid lines
    fillR(ctx, px + 9, 63, 1, 18, '#38bdf8');
    fillR(ctx, px + 18, 63, 1, 18, '#38bdf8');
    fillR(ctx, px + 1, 71, 26, 1, '#38bdf8');
    // Crisp animated diagonal solar-panel sheen glint + charge indicator LED
    const sheenPhase = ((timeMs * 0.00065 + p * 0.24) % 1.4);
    if (sheenPhase < 0.9) {
      const gx = px + 2 + sheenPhase * 20;
      const sheenA = Math.sin((sheenPhase / 0.9) * Math.PI) * (night ? 0.35 : 0.72);
      ctx.fillStyle = `rgba(224, 242, 254, ${sheenA.toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(gx, 63);
      ctx.lineTo(Math.min(px + 27, gx + 4.5), 63);
      ctx.lineTo(Math.max(px + 1, gx - 3.5), 81);
      ctx.lineTo(Math.max(px + 1, gx - 8), 81);
      ctx.closePath();
      ctx.fill();
    }
    if (!night) {
      fillR(ctx, px + 3, 65, 5, 1.5, '#e0f2fe');
      const starPulse = Math.sin(timeMs * 0.004 + p * 2.1);
      if (starPulse > 0.65) {
        fillR(ctx, px + 5, 64, 1, 4, '#ffffff');
        fillR(ctx, px + 3.5, 65.5, 4, 1, '#ffffff');
      }
    }
    // Tiny green photovoltaic charging LED on bottom corner of panel
    const ledOn = Math.sin(timeMs * 0.005 + p * 1.4) > -0.3;
    fillR(ctx, px + 24, 78, 2, 2, ledOn ? '#4ade80' : '#14532d');
  }
  // Rooftop Raised Vegetable Planters (Right half of rooftop: lush greens & cherry tomatoes!)
  drawBevelPanel(ctx, hx + 108, 72, 54, 12, '#78350f', '#b45309', '#451a03', '#241008');
  for (let v = 0; v < 5; v++) {
    const vx = hx + 114 + v * 10;
    fillR(ctx, vx, 65, 7, 7, '#16a34a');
    fillR(ctx, vx + 1, 64, 5, 4, '#4ade80');
    if (v % 2 === 1) {
      fillR(ctx, vx + 2, 66, 2, 2, '#ef4444'); // ripe cherry tomato!
    }
  }

  // Continuously Rotating Roof Radar Dish with Pulsing Emerald Sonar Wave Arc! (x=hx+194, y=64)
  {
    const rdx = hx + 198;
    const rdy = 62;
    const sweepAng = Math.sin(timeMs * 0.0014) * 0.72; // smooth continuous sweep left <-> right
    // Steel tripod mast on rooftop edge
    fillR(ctx, rdx - 1, rdy + 6, 3, 18, '#475569');
    fillR(ctx, rdx - 5, rdy + 20, 11, 3, '#334155');
    // Rotating parabolic pixel radar dish tilted along sweepAng
    ctx.save();
    ctx.translate(rdx, rdy + 5);
    ctx.rotate(sweepAng * 0.55 - 0.35);
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(0, 0, 11, Math.PI * 0.75, Math.PI * 1.85);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(0, -1, 9.5, Math.PI * 0.8, Math.PI * 1.8);
    ctx.closePath();
    ctx.fill();
    // Receiver feed horn & blinking red transceiver tip
    fillR(ctx, -1, -12, 2, 11, '#64748b');
    const blinkTip = Math.sin(timeMs * 0.008) > 0;
    fillR(ctx, -1.5, -14, 3, 3, blinkTip ? '#34d399' : '#059669');
    ctx.restore();
    // Pulsing expanding emerald sonar scan wave arcs radiating from radar horn!
    const emitX = rdx + Math.sin(sweepAng * 0.55 - 0.35) * 11;
    const emitY = rdy - 6;
    const sonarAng = -Math.PI * 0.5 + (sweepAng * 0.55 - 0.35);
    for (let w = 0; w < 3; w++) {
      const sp = (timeMs * 0.00085 + w * 0.333) % 1;
      const rad = 8 + sp * 38;
      const alpha = (1 - sp) * (night ? 0.82 : 0.62);
      ctx.strokeStyle = `rgba(52, 211, 153, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(emitX, emitY, rad, sonarAng - 0.45, sonarAng + 0.45);
      ctx.stroke();
    }
    if (night) {
      drawLayeredHalo(ctx, emitX, emitY, 10, '52, 211, 153', 0.25, 2);
    }
  }

  // 3rd Floor Timber Cabin Level (y=86..136)
  drawBevelPanel(ctx, hx, 86, hw, 50, '#7c4a26', '#a86b3d', '#4f2c14', '#241208');
  for (let ty = 94; ty < 134; ty += 8) {
    fillR(ctx, hx + 2, ty, hw - 4, 1, 'rgba(30,14,6,0.34)');
  }
  // 2nd Floor Reinforced Timber-Steel Level (y=136..188)
  drawBevelPanel(ctx, hx - 4, 136, hw + 8, 52, '#6b3e20', '#965c33', '#422410', '#1f0f06');
  // Steel reinforcement I-beam band between floors
  drawBevelPanel(ctx, hx - 6, 133, hw + 12, 6, '#475569', '#94a3b8', '#1e293b', '#0f172a');
  // 1st Floor Heavy Fieldstone Bunker Foundation (y=188..244)
  drawBevelPanel(ctx, hx - 6, 188, hw + 12, 56, '#64748b', '#94a3b8', '#334155', '#1e293b');
  for (let sy = 194; sy < 242; sy += 10) {
    fillR(ctx, hx - 4, sy, hw + 8, 1, '#334155');
    const rowParity = Math.floor((sy - 194) / 10) % 2;
    for (let sx = hx + rowParity * 12; sx < hx + hw; sx += 24) {
      fillR(ctx, sx, sy, 1, 10, '#334155');
    }
  }

  // Welded Iron-Shuttered Warm Glowing Windows across all 3 stories!
  const winGlow = night ? '#fde047' : sunset ? '#fdba74' : '#fef3c7';
  const windowPositions: [number, number][] = [
    [hx + 22, 98],
    [hx + 88, 98],
    [hx + 154, 98],
    [hx + 22, 148],
    [hx + 88, 148],
    [hx + 154, 148],
    [hx + 22, 200],
    [hx + 154, 200],
  ];
  for (const [wx, wy] of windowPositions) {
    // Warm lit glass
    drawBevelPanel(ctx, wx, wy, 34, 24, winGlow, '#ffffff', '#b45309', '#1e293b');
    // Welded iron security bars & side steel shutters!
    fillR(ctx, wx - 6, wy, 6, 24, '#334155');
    fillR(ctx, wx + 34, wy, 6, 24, '#334155');
    fillR(ctx, wx + 10, wy + 1, 2, 22, '#1e293b');
    fillR(ctx, wx + 22, wy + 1, 2, 22, '#1e293b');
    fillR(ctx, wx + 1, wy + 11, 32, 2, '#1e293b');
    if (night || sunset) {
      drawLayeredHalo(ctx, wx + 17, wy + 12, 18, '253, 224, 71', night ? 0.24 : 0.14, 2);
    }
  }

  // Heavy Reinforced Blast Front Door (1st floor center)
  drawBevelPanel(ctx, hx + 86, 196, 44, 48, '#334155', '#64748b', '#0f172a', '#020617');
  fillR(ctx, hx + 90, 200, 36, 40, '#475569');
  // Rivets & X-brace steel weld
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(hx + 92, 202);
  ctx.lineTo(hx + 124, 238);
  ctx.moveTo(hx + 124, 202);
  ctx.lineTo(hx + 92, 238);
  ctx.stroke();
  fillR(ctx, hx + 118, 220, 4, 4, '#fbbf24'); // lock wheel

  // Side inspection ladder up to rooftop solar garden
  fillR(ctx, hx + 66, 86, 2, 158, '#475569');
  fillR(ctx, hx + 76, 86, 2, 158, '#475569');
  for (let ly = 94; ly < 240; ly += 10) {
    fillR(ctx, hx + 68, ly, 8, 2, '#94a3b8');
  }

  // ⚡ Wall-mounted Photovoltaic Storage Control Box beside ladder (x=222..242, y=210..236)
  drawBevelPanel(
    ctx,
    hx + 44,
    210,
    20,
    26,
    '#334155',
    sgHl ? '#fef08a' : '#64748b',
    '#0f172a',
    sgHl ? '#38bdf8' : '#020617'
  );
  fillR(ctx, hx + 47, 213, 14, 8, '#082f49'); // telemetry LCD screen
  // Animated live solar power telemetry bars inside LCD
  for (let tb = 0; tb < 4; tb++) {
    const th = 2 + Math.round((0.5 + 0.5 * Math.sin(timeMs * 0.006 + tb * 1.4)) * 4);
    fillR(ctx, hx + 48.5 + tb * 3, 220 - th, 2, th, tb === 3 ? '#facc15' : '#38bdf8');
  }
  // Bank of 6 asynchronous blinking emerald-green & amber telemetry status LEDs!
  for (let li = 0; li < 6; li++) {
    const lx = hx + 47.5 + (li % 3) * 4.5;
    const ly = li < 3 ? 223 : 227;
    const ledWave = Math.sin(timeMs * (0.005 + li * 0.0014) + li * 1.7);
    const isGreen = li % 2 === 0;
    const on = ledWave > -0.15;
    fillR(
      ctx,
      lx,
      ly,
      2.5,
      2,
      isGreen ? (on ? '#4ade80' : '#14532d') : on ? '#fbbf24' : '#78350f'
    );
  }
  fillR(ctx, hx + 48, 231, 6, 2.5, '#facc15'); // high-voltage label plate
  fillR(ctx, hx + 56, 231, 4, 2.5, '#ef4444'); // breaker switch
  // Armored conduit cable climbing up toward rooftop solar array
  fillR(ctx, hx + 60, 134, 2, 76, '#1e293b');
  drawLayeredHalo(ctx, hx + 54, 220, night ? 14 : 9, '52, 211, 153', night ? 0.28 : 0.16, 2);

  // === COURTYARD SNOWY-GRAVEL COMPOUND GROUND (y = 242..360) ===
  const groundBase = season === 'winter' ? (night ? '#5a708a' : '#cfdce8') : night ? '#333b42' : '#78716c';
  const groundLight = season === 'winter' ? (night ? '#7a92ad' : '#eef5fc') : night ? '#48525c' : '#a8a29e';
  fillR(ctx, 0, 242, LANDMARK_W, 118, groundBase);
  // Textured gravel / packed snow courtyard path
  for (let i = 0; i < 120; i++) {
    const gx = Math.floor(hash2d(i, 401) * LANDMARK_W);
    const gy = 246 + Math.floor(hash2d(i, 409) * 108);
    fillR(ctx, gx, gy, 4 + (i % 5), 2, i % 2 === 0 ? groundLight : 'rgba(15, 23, 42, 0.16)');
  }
  // Wooden boardwalk planks leading to fortress door
  for (let py = 246; py < 344; py += 9) {
    drawBevelPanel(ctx, 266, py, 44, 7, '#784826', '#9c6238', '#4a2a14', '#241308');
  }
  // Soft warm amber window light spill onto the front courtyard snow/cobbles at sunset/night!
  if (night || sunset) {
    const spillFlicker = 0.92 + 0.08 * Math.sin(timeMs * 0.0052);
    const baseSpillA = (night ? 0.24 : 0.14) * spillFlicker;
    for (const wx of [hx + 22, hx + 154]) {
      // Outer soft amber trapezoid spilled diagonally across courtyard snow/cobbles
      ctx.fillStyle = `rgba(251, 191, 36, ${(baseSpillA * 0.65).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(wx + 2, 242);
      ctx.lineTo(wx + 32, 242);
      ctx.lineTo(wx + 50, 294);
      ctx.lineTo(wx - 16, 294);
      ctx.closePath();
      ctx.fill();
      // Inner brighter hearth-amber light core right below window sill
      ctx.fillStyle = `rgba(254, 240, 138, ${baseSpillA.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(wx + 6, 242);
      ctx.lineTo(wx + 28, 242);
      ctx.lineTo(wx + 39, 276);
      ctx.lineTo(wx - 5, 276);
      ctx.closePath();
      ctx.fill();
      // Subtle twinkling snow-crystal amber catchlights inside the window light pool
      for (let c = 0; c < 4; c++) {
        const cx0 = wx - 4 + c * 13 + Math.sin(c * 2.3) * 3;
        const cy0 = 250 + (c % 2) * 14;
        fillR(ctx, cx0, cy0, 2, 1.5, 'rgba(255, 251, 235, 0.55)');
      }
    }
    // Subtle warm floodlight spill on left gravel near steel barricade gate
    ctx.fillStyle = `rgba(254, 240, 138, ${(night ? 0.14 : 0.08).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(24, 276);
    ctx.lineTo(64, 276);
    ctx.lineTo(94, 314);
    ctx.lineTo(14, 314);
    ctx.closePath();
    ctx.fill();
  }
  // Perimeter barbed/steel fence posts on far right + firewood pile
  drawBevelPanel(ctx, 552, 250, 62, 24, '#78350f', '#b45309', '#451a03', '#241008');
  for (let fx = 556; fx < 608; fx += 8) {
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(fx + 3, 258, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(fx + 3, 266, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // === HOTSPOT PROP 1: 🚪 焊死钢铁大门 (Fortified Barricade Gate on Far Left) ===
  const gateHl = hoveredId === 'gate_barricade';
  drawBevelPanel(
    ctx,
    14,
    208,
    54,
    72,
    '#334155',
    gateHl ? '#fef08a' : '#94a3b8',
    '#0f172a',
    gateHl ? '#fef08a' : '#020617'
  );
  // Yellow-black hazard stripes across steel gate
  for (let hs = 0; hs < 6; hs++) {
    fillR(ctx, 18 + hs * 8, 240, 5, 8, hs % 2 === 0 ? '#facc15' : '#0f172a');
  }
  // Steel weld bars & mounted floodlight (double-layer fortified steel gate)
  fillR(ctx, 20, 224, 42, 4, '#64748b');
  fillR(ctx, 20, 224, 42, 1, '#cbd5e1');
  fillR(ctx, 20, 260, 42, 4, '#64748b');
  fillR(ctx, 20, 260, 42, 1, '#cbd5e1');
  // Subtle metallic specular sheen & Grandpa's fresh weld-seam glints on double-layer gate!
  const steelSweep = ((timeMs * 0.025) % 44);
  if (steelSweep < 38) {
    fillR(ctx, 20 + steelSweep, 224, 4, 2, '#f8fafc');
    fillR(ctx, 58 - steelSweep, 260, 4, 2, '#f8fafc');
  }
  // Occasional crisp warm welding-spark / metallic rivet glints along steel joints
  const sparkCycle = (timeMs * 0.0018) % 3.2;
  if (sparkCycle < 0.65) {
    const sp = sparkCycle / 0.65;
    const sx0 = 26 + Math.floor((timeMs / 1800) % 3) * 14;
    const sy0 = Math.floor((timeMs / 1800) % 2) === 0 ? 226 : 262;
    drawLayeredHalo(ctx, sx0, sy0, 7 * (1 - sp * 0.4), '251, 146, 60', (1 - sp) * 0.55, 2);
    fillR(ctx, sx0 - 1, sy0 - 1, 2.5, 2.5, '#fffbeb');
    // 3 tiny flying golden-orange metallic weld sparks
    for (let k = 0; k < 3; k++) {
      const ang = -0.5 + k * 0.85;
      const dist = sp * (9 + k * 3);
      const px0 = sx0 + Math.cos(ang) * dist;
      const py0 = sy0 + Math.sin(ang) * dist + sp * sp * 8;
      fillR(ctx, px0, py0, 1.5, 1.5, k === 1 ? '#fef08a' : '#fb923c');
    }
  }
  fillR(ctx, 36, 202, 10, 6, '#fef08a');
  if (night || sunset) {
    drawLayeredHalo(ctx, 41, 205, 22, '254, 240, 138', 0.28, 3);
  }
  // Sandbag barricade at base
  for (let sb = 0; sb < 3; sb++) {
    drawBevelPanel(ctx, 16 + sb * 16, 274, 16, 8, '#a8916c', '#d6c3a1', '#6b5a40', '#292014');
  }

  // === HOTSPOT PROP 2: 📦 72小时物资囤积箱 (Canned Food / Water / Medkits) ===
  const drawSupplyCrates = () => {
    const crHl = hoveredId === 'supply_crates';
    // Base large wooden supply crate
    drawBevelPanel(
      ctx,
      116,
      260,
      44,
      30,
      '#92400e',
      crHl ? '#fef08a' : '#d97706',
      '#451a03',
      crHl ? '#fef08a' : '#241008'
    );
    fillR(ctx, 120, 272, 36, 2, '#451a03');
    // Bottled water blue 6-pack crate beside it
    drawBevelPanel(ctx, 160, 266, 28, 24, '#0284c7', '#7dd3fc', '#075985', '#0f172a');
    for (let w = 0; w < 3; w++) {
      fillR(ctx, 164 + w * 7, 269, 5, 10, '#e0f2fe');
      fillR(ctx, 165 + w * 7, 267, 3, 2, '#0ea5e9');
    }
    // White-red Medical First-Aid Kit stacked on top!
    drawBevelPanel(ctx, 122, 244, 24, 16, '#f8fafc', '#ffffff', '#cbd5e1', '#1e293b');
    fillR(ctx, 132, 247, 4, 10, '#ef4444');
    fillR(ctx, 129, 250, 10, 4, '#ef4444');
    // Canned food tins stacked next to medkit
    for (let c = 0; c < 3; c++) {
      drawBevelPanel(ctx, 148 + c * 6, 251, 6, 9, '#f59e0b', '#fef08a', '#b45309', '#291508');
    }
  };

  // === NEW PHYSICAL PROP: 🔥 户外铁桶篝火 (Outdoor Steel Campfire Drum, cx=540, baseY=294, ZERO blur!) ===
  const drawCampfireDrum = () => {
    const cfHl = hoveredId === 'fortressCampfire';
    const fx = 540;
    const fy = 294;
    const flicker = 0.85 + 0.15 * Math.sin(timeMs * 0.012);
    // Warm hearth ground light pool (pure layered translucent alpha)
    drawLayeredHalo(ctx, fx, fy - 12, night ? 36 : 24, '251, 146, 60', (night ? 0.36 : 0.2) * flicker, 4);
    ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
    ctx.beginPath();
    ctx.ellipse(fx, fy + 2, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rusty iron barrel body
    drawBevelPanel(
      ctx,
      fx - 10,
      fy - 20,
      20,
      21,
      '#57534e',
      cfHl ? '#fef08a' : '#a8a29e',
      '#292524',
      cfHl ? '#fef08a' : '#1c1917'
    );
    // Weathered rust bands & iron ribs
    fillR(ctx, fx - 9, fy - 14, 18, 2, '#7c2d12');
    fillR(ctx, fx - 9, fy - 6, 18, 2, '#7c2d12');
    // Glowing air-intake vent slots showing red-hot embers inside!
    fillR(ctx, fx - 6, fy - 11, 3, 3, '#f97316');
    fillR(ctx, fx - 1, fy - 11, 3, 3, '#facc15');
    fillR(ctx, fx + 4, fy - 11, 3, 3, '#f97316');
    // Charred firewood logs poking out the top rim
    fillR(ctx, fx - 8, fy - 22, 7, 3, '#451a03');
    fillR(ctx, fx + 2, fy - 23, 7, 3, '#451a03');
    // Crackling multi-layer pixel flames (zero blur!)
    const f1 = Math.round(Math.sin(timeMs * 0.014) * 2.5);
    const f2 = Math.round(Math.cos(timeMs * 0.018 + 1.2) * 2.2);
    fillR(ctx, fx - 7, fy - 28 + f1 * 0.4, 14, 8, '#ea580c');
    fillR(ctx, fx - 5 + f1 * 0.4, fy - 33, 10, 9, '#f97316');
    fillR(ctx, fx - 3 + f2 * 0.4, fy - 36 - Math.abs(f1), 6, 9, '#facc15');
    fillR(ctx, fx - 2, fy - 30, 4, 6, '#fffbeb');
    // Rich drifting glowing orange embers & soft silver ash motes rising from the steel oil-drum campfire!
    for (let e = 0; e < 14; e++) {
      const ep = ((timeMs * (0.00068 + (e % 4) * 0.00014) + e / 14) % 1);
      const ex = fx + Math.sin(timeMs * 0.0042 + e * 2.1) * (5 + ep * 12) + ep * 8;
      const ey = fy - 24 - ep * (34 + (e % 3) * 14);
      const ea = Math.sin(ep * Math.PI);
      const col =
        ep < 0.3
          ? `rgba(254, 240, 138, ${ea.toFixed(2)})`
          : ep < 0.68
          ? `rgba(251, 146, 60, ${ea.toFixed(2)})`
          : `rgba(239, 68, 68, ${(ea * 0.85).toFixed(2)})`;
      fillR(ctx, ex, ey, ep < 0.45 ? 1.8 : 1.3, ep < 0.45 ? 1.8 : 1.3, col);
    }
    // Floating warm gray-silver ash motes drifting gently higher on the thermal draft
    for (let a0 = 0; a0 < 8; a0++) {
      const ap = ((timeMs * 0.00046 + a0 / 8) % 1);
      const ax = fx + Math.cos(timeMs * 0.0028 + a0 * 1.9) * (8 + ap * 14) + ap * 14;
      const ay = fy - 32 - ap * 54;
      const aa = Math.sin(ap * Math.PI) * 0.6;
      fillR(ctx, ax, ay, 1.5, 1.2, `rgba(203, 213, 225, ${aa.toFixed(2)})`);
    }
    // Cozy cut pine log stool beside the fire drum
    drawBevelPanel(ctx, fx - 24, fy - 7, 11, 8, '#78350f', '#b45309', '#451a03', '#241008');
    fillR(ctx, fx - 23, fy - 6, 9, 2, '#fde68a');
  };

  // === Y-SORTED FORTRESS ACTORS & PROPS ===
  const activeAction = params.playerAction ?? null;
  const playerSortY = activeAction ? activeAction.y : params.playerY;

  const drawables: { y: number; draw: () => void }[] = [
    {
      y: 256,
      draw: () => drawNPC_FerretTechnician(ctx, 248, 256, timeMs),
    },
    { y: 288, draw: drawSupplyCrates },
    { y: 292, draw: drawCampfireDrum },
    {
      y: 266,
      draw: () => drawStorybookRift(ctx, 476, 266, timeMs, 'amber', hoveredId === 'story_npc'),
    },
    {
      y: 270,
      draw: () => drawNPC_GrandpaShiba(ctx, 434, 270, timeMs),
    },
    {
      y: 273,
      draw: () => drawNPC_LinYue(ctx, 400, 273, timeMs, hoveredId === 'story_npc'),
    },
    {
      y: params.petY,
      draw: () => {
        drawWorldPet(ctx, params.petX, params.petY, params.pet, params.petFacing, params.petState, timeMs);
        if (params.petBubbleText) {
          drawPetSpeechBubble(ctx, params.petX, params.petY, params.petBubbleText, timeMs, true);
        }
      },
    },
    {
      y: playerSortY,
      draw: () => {
        drawInteractiveWorldCharacter(
          ctx,
          params.playerX,
          params.playerY,
          params.character,
          params.playerFacing,
          params.playerMoving,
          timeMs,
          activeAction
        );
        if (params.activeEmote) {
          const ex = activeAction ? activeAction.x : params.playerX;
          const ey = activeAction ? activeAction.y : params.playerY;
          drawPlayerEmote(ctx, ex, ey, params.activeEmote, timeMs);
        }
      },
    },
  ];
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  drawSeasonalParticles(ctx, season, skyMode, timeMs);

  // Pixelcore 2D Alpine Fortress Lighting: Hearth-Window Pools, Oil-Drum Campfire, Shafts & Timber Eaves
  const timeSec = timeMs * 0.001;
  const fortressLighting: PixelcoreLightingPreset = night
    ? {
        ambientRgb: '10, 16, 34',
        ambientAlpha: 0.16,
        edgeVignetteAlpha: 0.18,
        edgeVignetteRgb: '8, 12, 24',
        crevices: [
          { y: 242, x0: 0, x1: LANDMARK_W, thickness: 3, alpha: 0.40 },
          { y: 188, x0: hx - 6, x1: hx + hw + 6, thickness: 2, alpha: 0.28 },
        ],
        shafts: [
          {
            x: 422,
            y: 0,
            width: 68,
            slantX: -94,
            height: 312,
            rgb: '176, 218, 255',
            alpha: 0.095,
            floorLanding: true,
            motes: 8,
            seed: 301.1,
          },
          {
            x: 96,
            y: 0,
            width: 56,
            slantX: -62,
            height: 298,
            rgb: '168, 210, 255',
            alpha: 0.07,
            floorLanding: true,
            motes: 5,
            seed: 301.2,
          },
        ],
        pools: [
          // Cozy amber hearth-window spill pools onto alpine snow/courtyard
          { x: hx + 39, y: 214, radius: 46, rgb: '255, 198, 92', intensity: 0.24, aspect: 0.8, flicker: 0.05, seed: 41 },
          { x: hx + 39, y: 254, radius: 58, rgb: '255, 190, 84', intensity: 0.20, aspect: 0.36, flicker: 0.06, seed: 42 },
          { x: hx + 171, y: 214, radius: 46, rgb: '255, 198, 92', intensity: 0.24, aspect: 0.8, flicker: 0.05, seed: 43 },
          { x: hx + 171, y: 254, radius: 58, rgb: '255, 190, 84', intensity: 0.20, aspect: 0.36, flicker: 0.06, seed: 44 },
          { x: hx + 106, y: 158, radius: 64, rgb: '255, 202, 98', intensity: 0.16, aspect: 0.65, flicker: 0.04, seed: 45 },
          // Crackling oil-drum campfire warm pool with authentic fire flicker (0.12)
          { x: 540, y: 274, radius: 74, rgb: '255, 148, 64', intensity: 0.34, aspect: 0.65, flicker: 0.12, seed: 46 },
          { x: 540, y: 298, radius: 64, rgb: '255, 178, 86', intensity: 0.22, aspect: 0.34, flicker: 0.12, seed: 47 },
          // Steel barricade gate floodlight pool
          { x: 44, y: 222, radius: 52, rgb: '255, 224, 134', intensity: 0.20, aspect: 0.75, flicker: 0.03, seed: 48 },
        ],
        speculars: [
          { x: 540, y: 304, width: 64, height: 14, rgb: '255, 174, 92', alpha: 0.16, seed: 51 },
          { x: hx + 39, y: 266, width: 48, height: 12, rgb: '255, 212, 128', alpha: 0.13, seed: 52 },
          { x: hx + 171, y: 266, width: 48, height: 12, rgb: '255, 212, 128', alpha: 0.13, seed: 53 },
        ],
        framing: 'timber_eaves',
        framingColor: '#0e0b16',
      }
    : sunset
      ? {
          ambientRgb: '34, 18, 40',
          ambientAlpha: 0.09,
          edgeVignetteAlpha: 0.12,
          edgeVignetteRgb: '20, 12, 26',
          crevices: [{ y: 242, x0: 0, x1: LANDMARK_W, thickness: 3, alpha: 0.30 }],
          shafts: [
            {
              x: 394,
              y: 0,
              width: 76,
              slantX: -92,
              height: 312,
              rgb: '255, 190, 122',
              alpha: 0.10,
              floorLanding: true,
              motes: 7,
              seed: 302.1,
            },
          ],
          pools: [
            { x: hx + 39, y: 252, radius: 52, rgb: '255, 194, 92', intensity: 0.17, aspect: 0.38, flicker: 0.05, seed: 42 },
            { x: hx + 171, y: 252, radius: 52, rgb: '255, 194, 92', intensity: 0.17, aspect: 0.38, flicker: 0.05, seed: 44 },
            { x: 540, y: 274, radius: 66, rgb: '255, 148, 64', intensity: 0.28, aspect: 0.65, flicker: 0.12, seed: 46 },
            { x: 44, y: 222, radius: 42, rgb: '255, 220, 132', intensity: 0.14, aspect: 0.75, seed: 48 },
          ],
          speculars: [
            { x: 540, y: 304, width: 58, height: 12, rgb: '255, 184, 104', alpha: 0.14, seed: 51 },
          ],
          framing: 'timber_eaves',
          framingColor: '#1a1018',
        }
      : {
          ambientAlpha: 0.0,
          edgeVignetteAlpha: 0.05,
          edgeVignetteRgb: '14, 18, 28',
          crevices: [{ y: 242, x0: 0, x1: LANDMARK_W, thickness: 3, alpha: 0.22 }],
          shafts: [
            {
              x: 368,
              y: 0,
              width: 82,
              slantX: -88,
              height: 310,
              rgb: '255, 246, 214',
              alpha: 0.08,
              floorLanding: true,
              motes: 7,
              seed: 303.1,
            },
          ],
          pools: [
            { x: 540, y: 274, radius: 56, rgb: '255, 156, 72', intensity: 0.18, aspect: 0.65, flicker: 0.12, seed: 46 },
            { x: hx + 39, y: 214, radius: 34, rgb: '255, 224, 142', intensity: 0.09, aspect: 0.8, seed: 41 },
            { x: hx + 171, y: 214, radius: 34, rgb: '255, 224, 142', intensity: 0.09, aspect: 0.8, seed: 43 },
          ],
          framing: 'timber_eaves',
          framingColor: '#18141c',
        };

  applyPixelcoreSceneLighting(ctx, LANDMARK_W, LANDMARK_H, timeSec, fortressLighting);
}

// ============================================================================
// 7. Unified Scene Dispatcher
// ============================================================================

export interface StoryLandmarkRenderParams {
  landmark: StoryLandmarkZone;
  timeMs: number;
  skyMode: SkyMode;
  season: TownSeason;
  playerX: number;
  playerY: number;
  playerFacing: 'left' | 'right';
  playerMoving: boolean;
  character: CharacterConfig;
  petX: number;
  petY: number;
  petFacing: 'left' | 'right';
  petState: 'idle' | 'walking' | 'sleeping' | 'happy';
  pet: PetConfig;
  petBubbleText: string | null;
  activeEmote: ActivePlayerEmote | null;
  hoveredId: string | null;
  gaokaoCleared: boolean;
  playerAction?: WorldPlayerActionState | null;
}

export function renderStoryLandmarkScene(
  ctx: CanvasRenderingContext2D,
  params: StoryLandmarkRenderParams
): void {
  ctx.save();
  ctx.clearRect(0, 0, LANDMARK_W, LANDMARK_H);
  ctx.imageSmoothingEnabled = false;
  if (params.landmark === 'school') {
    renderSchoolPlaza(ctx, params);
  } else if (params.landmark === 'zhaosheng') {
    renderZhaoshengPlaza(ctx, params);
  } else {
    renderFortressPlaza(ctx, params);
  }
  ctx.restore();
}
