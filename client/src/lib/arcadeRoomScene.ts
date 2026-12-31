import { bevelRect, hash2d, shadeHex } from './pixelRenderer';
import { drawHdSceneBackdrop } from './hdSceneBackdrop';
import { drawModularSpriteBottom } from './modularHdSprites';
import { EDITION } from './editionConfig';
import {
  getCanonicalArcadeRosterIds,
  getDailyFeaturedArcadeId,
  getLocalArcadeDateStr,
} from './arcadeMeta';

export const ARCADE_W = 1280;
export const ARCADE_H = 720;

export type ArcadeStationAction =
  | 'dungeon'
  | 'dorm'
  | 'skyrunner3d'
  | 'racer'
  | 'pinball'
  | 'rhythm'
  | 'pacman'
  | 'breakout'
  | 'tetris'
  | 'whack'
  | 'archery'
  | 'cards_picker'
  | 'board_picker'
  | 'demidovich'
  | 'leetcode100'
  | 'csquiz'
  | 'hub'
  | 'trophy_kiosk'
  | 'exit_loft';

export interface ArcadeStationPickerOption {
  gameId: string;
  emoji: string;
  title: string;
  tag: string;
  accent: string;
}

export interface ArcadeStationDef {
  id: string;
  label: string;
  shortLabel: string;
  subLabel: string;
  emoji: string;
  x: number;
  y: number;
  w: number;
  h: number;
  walkX: number;
  walkY: number;
  action: ArcadeStationAction;
  accent: string;
  tier: 'back' | 'mid' | 'front';
  pickerOptions?: readonly ArcadeStationPickerOption[];
}

export const ARCADE_STATIONS: readonly ArcadeStationDef[] = [
  // ================= TIER A: BACK WALL GRAND ARCADE GALLERY =================
  {
    id: 'exit_loft',
    label: '返回二楼阁楼',
    shortLabel: '回阁楼',
    subLabel: '回到温馨像素木屋二楼',
    emoji: '◄',
    x: 18,
    y: 124,
    w: 92,
    h: 142,
    walkX: 74,
    walkY: 298,
    action: 'exit_loft',
    accent: '#fbbf24',
    tier: 'back',
  },
  {
    id: 'dungeon',
    label: '地牢冒险传送门',
    shortLabel: '地牢冒险',
    subLabel: '5大职业 · 24生态肉鸽地牢',
    emoji: '★',
    x: 118,
    y: 120,
    w: 108,
    h: 146,
    walkX: 172,
    walkY: 298,
    action: 'dungeon',
    accent: '#38bdf8',
    tier: 'back',
  },
  {
    id: 'pacman',
    label: '恐怖吃豆人街机',
    shortLabel: '吃豆人',
    subLabel: '192射线实时光追手电迷宫',
    emoji: '◈',
    x: 236,
    y: 132,
    w: 94,
    h: 134,
    walkX: 283,
    walkY: 298,
    action: 'pacman',
    accent: '#facc15',
    tier: 'back',
  },
  {
    id: 'breakout',
    label: '打砖块 / 太空侵略者',
    shortLabel: '砖块·侵略者',
    subLabel: '双联经典街机 · 点击挑选',
    emoji: '◆',
    x: 340,
    y: 132,
    w: 142,
    h: 134,
    walkX: 411,
    walkY: 298,
    action: 'breakout',
    accent: '#f472b6',
    tier: 'back',
    pickerOptions: [
      { gameId: 'breakout', emoji: '◆', title: '霓虹像素打砖块', tag: '6道具·Boss墙', accent: '#f472b6' },
      { gameId: 'galaga', emoji: '✦', title: '星穹太空侵略者', tag: '5波舰队弹幕', accent: '#38bdf8' },
    ],
  },
  {
    id: 'hub_kiosk',
    label: `全部${EDITION.hasStudyFeatures ? 29 : 25}款总目录机`,
    shortLabel: `${EDITION.hasStudyFeatures ? 29 : 25}款总目录`,
    subLabel: `一键浏览${EDITION.isPureGame ? '全镇' : '全站'}${EDITION.hasStudyFeatures ? 29 : 25}款完整游戏`,
    emoji: '★',
    x: 494,
    y: 122,
    w: 116,
    h: 146,
    walkX: 552,
    walkY: 298,
    action: 'hub',
    accent: '#fde047',
    tier: 'back',
  },
  {
    id: 'tetris',
    label: '俄罗斯方块 / 贪吃蛇',
    shortLabel: '方块·贪吃蛇',
    subLabel: '双联街机 · 点击挑选',
    emoji: '◇',
    x: 622,
    y: 132,
    w: 142,
    h: 134,
    walkX: 693,
    walkY: 298,
    action: 'tetris',
    accent: '#a78bfa',
    tier: 'back',
    pickerOptions: [
      { gameId: 'tetris', emoji: '◇', title: '霓虹像素俄罗斯方块', tag: '7-Bag · SRS踢墙', accent: '#a78bfa' },
      { gameId: 'neonsnake', emoji: '►', title: '霓虹星穹贪吃蛇', tag: '虫洞传送狂飙', accent: '#34d399' },
    ],
  },
  {
    id: 'whack',
    label: '打地鼠 / 泡泡龙',
    shortLabel: '地鼠·泡泡龙',
    subLabel: '双联嘉年华机台 · 点击挑选',
    emoji: '◆',
    x: 776,
    y: 132,
    w: 146,
    h: 134,
    walkX: 849,
    walkY: 298,
    action: 'whack',
    accent: '#fb923c',
    tier: 'back',
    pickerOptions: [
      { gameId: 'whack', emoji: '◆', title: '福瑞像素疾风打地鼠', tag: '键盘9键疾风敲', accent: '#fb923c' },
      { gameId: 'bubble', emoji: '◎', title: '福瑞星光泡泡龙', tag: '折射弹射连消', accent: '#f472b6' },
    ],
  },
  {
    id: 'rhythm',
    label: '音乐节奏打歌机',
    shortLabel: '节奏音游',
    subLabel: 'D/F/J/K 四轨实声合成音游',
    emoji: '♪',
    x: 934,
    y: 124,
    w: 112,
    h: 152,
    walkX: 990,
    walkY: 304,
    action: 'rhythm',
    accent: '#ec4899',
    tier: 'back',
  },
  {
    id: 'archery',
    label: '森林射箭靶机',
    shortLabel: '森林射箭',
    subLabel: '真实风力与重力抛物线射箭',
    emoji: '►',
    x: 1054,
    y: 128,
    w: 96,
    h: 138,
    walkX: 1102,
    walkY: 298,
    action: 'archery',
    accent: '#84cc16',
    tier: 'back',
  },
  {
    id: 'dorm',
    label: '猛鬼宿舍404门',
    shortLabel: '猛鬼宿舍',
    subLabel: '躺平发育塔防 / 化身猎梦者',
    emoji: '✧',
    x: 1158,
    y: 120,
    w: 104,
    h: 148,
    walkX: 1204,
    walkY: 298,
    action: 'dorm',
    accent: '#c084fc',
    tier: 'back',
  },

  // ================= TIER B: CENTRAL FLOOR SHOWPIECE ISLANDS =================
  {
    id: 'racer',
    label: 'OutRun 赛车座舱',
    shortLabel: '极速赛车',
    subLabel: '伪3D日落海滨氮气漂移竞速',
    emoji: '►',
    x: 78,
    y: 360,
    w: 196,
    h: 132,
    walkX: 176,
    walkY: 516,
    action: 'racer',
    accent: '#ef4444',
    tier: 'mid',
  },
  {
    id: 'skyrunner3d',
    label: '3D 天空跑酷舱',
    shortLabel: '3D跑酷',
    subLabel: 'Three.js 实时 WebGL 3D 滑翔',
    emoji: '✦',
    x: 332,
    y: 354,
    w: 168,
    h: 138,
    walkX: 416,
    walkY: 516,
    action: 'skyrunner3d',
    accent: '#22d3ee',
    tier: 'mid',
  },
  {
    id: 'pinball',
    label: '霓虹弹珠台',
    shortLabel: '霓虹弹珠',
    subLabel: '4倍子步高精度3球狂欢弹珠',
    emoji: '◉',
    x: 562,
    y: 358,
    w: 174,
    h: 134,
    walkX: 649,
    walkY: 516,
    action: 'pinball',
    accent: '#38bdf8',
    tier: 'mid',
  },
  {
    id: 'cards_table',
    label: '酒馆牌桌 (3款)',
    shortLabel: '酒馆牌桌',
    subLabel: '斗地主 · 21点 · 骗子酒馆',
    emoji: '◈',
    x: 792,
    y: 362,
    w: 184,
    h: 130,
    walkX: 884,
    walkY: 516,
    action: 'cards_picker',
    accent: '#10b981',
    tier: 'mid',
    pickerOptions: [
      { gameId: 'landlord', emoji: '◈', title: '福瑞欢乐斗地主', tag: '54张全牌型AI', accent: '#34d399' },
      { gameId: 'blackjack', emoji: '◆', title: '福瑞幸运 21 点', tag: '狐狸荷官2.5×', accent: '#10b981' },
      { gameId: 'liarsBar', emoji: '★', title: '福瑞骗子酒馆', tag: '虚张声势抓谎', accent: '#fbbf24' },
    ],
  },
  {
    id: 'board_table',
    label: '桌游雅座 (7款)',
    shortLabel: '桌游雅座',
    subLabel: '大富翁 · 麻将 · 五子棋 · 扫雷 · 2048等',
    emoji: '❖',
    x: 1020,
    y: 362,
    w: 196,
    h: 130,
    walkX: 1118,
    walkY: 516,
    action: 'board_picker',
    accent: '#f59e0b',
    tier: 'mid',
    pickerOptions: [
      { gameId: 'monopoly', emoji: '❖', title: '福瑞大富翁·小镇环游', tag: '20格收租大亨', accent: '#facc15' },
      { gameId: 'mahjong', emoji: '◇', title: '福瑞麻将连连看', tag: '上海立体玉牌', accent: '#2dd4bf' },
      { gameId: 'gomoku', emoji: '◉', title: '福瑞星辰五子棋', tag: '15×15棋圣AI', accent: '#f59e0b' },
      { gameId: 'minesweeper', emoji: '[!]', title: '福瑞像素扫雷', tag: '雷达快开冲榜', accent: '#38bdf8' },
      { gameId: 'furry2048', emoji: '★', title: '福瑞萌宠 2048', tag: '11阶进化合成', accent: '#fb923c' },
      { gameId: 'memory', emoji: '◈', title: '记忆翻牌大挑战', tag: '3D立体透视', accent: '#fb7185' },
      { gameId: 'cipher', emoji: '✦', title: '星穹机关密室金库', tag: '6室硬核解谜', accent: '#c084fc' },
    ],
  },

  // ================= TIER C: COZY GEEK & SCHOLAR STUDY LOUNGE =================
  {
    id: 'demidovich',
    label: '吉米多维奇数学桌',
    shortLabel: '吉米多维奇',
    subLabel: 'LaTeX实时排版 · AI自动评阅',
    emoji: '◇',
    x: 112,
    y: 556,
    w: 280,
    h: 128,
    walkX: 252,
    walkY: 536,
    action: 'demidovich',
    accent: '#34d399',
    tier: 'front',
  },
  {
    id: 'leetcode100',
    label: '力扣热题 100 编程台',
    shortLabel: '力扣热题100',
    subLabel: '100道经典真题 · 在线运行判题',
    emoji: '◆',
    x: 492,
    y: 556,
    w: 300,
    h: 128,
    walkX: 642,
    walkY: 536,
    action: 'leetcode100',
    accent: '#38bdf8',
    tier: 'front',
  },
  {
    id: 'csquiz',
    label: '计科 · 高考六科自习台',
    shortLabel: '计科·高考六科',
    subLabel: '高考六科85讲+613题 · 计科10科擂台',
    emoji: '★',
    x: 892,
    y: 556,
    w: 268,
    h: 128,
    walkX: 1026,
    walkY: 536,
    action: 'csquiz',
    accent: '#f43f5e',
    tier: 'front',
    pickerOptions: [
      { gameId: 'gaokao', emoji: '★', title: '高考六科零基础学院', tag: '85讲+613题精讲', accent: '#34d399' },
      { gameId: 'csquiz', emoji: '◆', title: '计科知识竞答擂台', tag: '10科100题', accent: '#f43f5e' },
    ],
  },
];

// ============================================================================
// Crisp Zero-ShadowBlur Micro-Pixel Helpers (Native 1280x720)
// ============================================================================

function pRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  alpha = 1
): void {
  if (w <= 0 || h <= 0 || alpha <= 0) return;
  if (alpha < 1) {
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * alpha;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    ctx.globalAlpha = prev;
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
}

function pLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  size = 1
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
  ctx.fillStyle = color;
  for (;;) {
    ctx.fillRect(ix0, iy0, size, size);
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

function pEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  alpha = 1
): void {
  if (rx <= 0 || ry <= 0 || alpha <= 0) return;
  const prev = ctx.globalAlpha;
  if (alpha < 1) ctx.globalAlpha = prev * alpha;
  ctx.fillStyle = color;
  const iry = Math.round(ry);
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  for (let dy = -iry; dy <= iry; dy++) {
    const t = dy / ry;
    const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 1);
  }
  if (alpha < 1) ctx.globalAlpha = prev;
}

function pSparkle4(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  outerCol: string,
  coreCol: string,
  alpha = 1
): void {
  if (alpha <= 0.04) return;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  pRect(ctx, icx - r, icy, r * 2 + 1, 1, outerCol, alpha * 0.85);
  pRect(ctx, icx, icy - r, 1, r * 2 + 1, outerCol, alpha * 0.85);
  if (r >= 3) {
    pRect(ctx, icx - 1, icy - 1, 3, 3, outerCol, alpha * 0.55);
  }
  pRect(ctx, icx, icy, 1, 1, coreCol, alpha);
}

/** Crisp CRT floor reflection bands (pure integer-pixel layered translucent rects, zero shadowBlur, zero allocations) */
function drawFloorReflection(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  intensity = 0.22,
  flicker = 1
): void {
  const eff = intensity * flicker;
  if (eff <= 0.01 || w <= 0 || h <= 0) return;
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);

  // Broad soft floor wash
  pRect(ctx, ix - 4, iy, iw + 8, ih + 4, color, eff * 0.28);

  // Discrete horizontal integer-pixel CRT scan reflection bands stepping down across the floor
  const bandStep = ih >= 14 ? 4 : 3;
  const maxBands = ih >= 18 ? 4 : 3;
  for (let b = 0; b < maxBands; b++) {
    const by = iy + 1 + b * bandStep;
    if (by >= iy + ih + 2) break;
    const inset = b * 4;
    const bw = iw - inset * 2;
    if (bw <= 4) break;
    const falloff = 1 - b * 0.22;
    pRect(ctx, ix + inset, by, bw, 2, color, eff * 0.62 * falloff);
    if (b < 2 && bw > 12) {
      pRect(ctx, ix + inset + 4, by, bw - 8, 1, '#ffffff', eff * 0.22 * falloff);
    }
  }
}

/** Selection bracket frame when a station is hovered or nearby (pure integer pixels, zero shadowBlur) */
function drawStationHighlight(
  ctx: CanvasRenderingContext2D,
  st: ArcadeStationDef,
  timeSec: number,
  reducedMotion = false
): void {
  const pulse = reducedMotion ? 0.86 : 0.62 + 0.38 * Math.sin(timeSec * 6.5);
  const c = st.accent;
  const sx = Math.round(st.x);
  const sy = Math.round(st.y);
  const sw = Math.round(st.w);
  const sh = Math.round(st.h);
  // Soft translucent border aura (no shadowBlur!)
  pRect(ctx, sx - 3, sy - 3, sw + 6, sh + 6, c, 0.12 * pulse);
  // Crisp corner L-brackets
  const arm = 12;
  const x0 = sx - 3;
  const y0 = sy - 3;
  const x1 = sx + sw + 3;
  const y1 = sy + sh + 3;
  // Top-left
  pRect(ctx, x0, y0, arm, 2, c, 0.95);
  pRect(ctx, x0, y0, 2, arm, c, 0.95);
  // Top-right
  pRect(ctx, x1 - arm, y0, arm, 2, c, 0.95);
  pRect(ctx, x1 - 2, y0, 2, arm, c, 0.95);
  // Bottom-left
  pRect(ctx, x0, y1 - 2, arm, 2, c, 0.95);
  pRect(ctx, x0, y1 - arm, 2, arm, c, 0.95);
  // Bottom-right
  pRect(ctx, x1 - arm, y1 - 2, arm, 2, c, 0.95);
  pRect(ctx, x1 - 2, y1 - arm, 2, arm, c, 0.95);
  // Inner specular pip at each corner
  pRect(ctx, x0 + 1, y0 + 1, 2, 2, '#ffffff', 0.9 * pulse);
  pRect(ctx, x1 - 3, y0 + 1, 2, 2, '#ffffff', 0.9 * pulse);
  pRect(ctx, x0 + 1, y1 - 3, 2, 2, '#ffffff', 0.9 * pulse);
  pRect(ctx, x1 - 3, y1 - 3, 2, 2, '#ffffff', 0.9 * pulse);
}

// ============================================================================
// Daily Featured Cabinet Rotation (Synced with Canonical ArcadeMeta Daily Pick)
// ============================================================================

const ARCADE_GAME_TO_STATION_ID: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const st of ARCADE_STATIONS) {
    if (st.id === 'exit_loft' || st.id === 'hub_kiosk') continue;
    if (
      !EDITION.hasStudyFeatures &&
      (st.id === 'demidovich' || st.id === 'leetcode100' || st.id === 'csquiz')
    ) {
      continue;
    }
    if (st.pickerOptions && st.pickerOptions.length > 0) {
      for (const opt of st.pickerOptions) {
        map.set(opt.gameId, st.id);
      }
    }
    if (!map.has(st.id)) {
      map.set(st.id, st.id);
    }
  }
  return map;
})();

function mapArcadeGameIdToStationId(gameId: string): string {
  if (!gameId) return 'hub_kiosk';
  return ARCADE_GAME_TO_STATION_ID.get(gameId) ?? 'hub_kiosk';
}

let cachedFeaturedDayStamp = -1;
let cachedFeaturedStationId = 'hub_kiosk';
let lastFeaturedCheckMs = 0;

/**
 * Deterministic daily featured arcade station ID mapped directly from the canonical
 * `getDailyFeaturedArcadeId` roster pick so the Hall crown, Hub modal, and Daily News
 * always highlight the exact same game.
 */
export function getDailyFeaturedArcadeStationId(date?: Date): string {
  const roster = getCanonicalArcadeRosterIds(!EDITION.hasStudyFeatures);
  if (date) {
    const featuredGameId = getDailyFeaturedArcadeId(roster, getLocalArcadeDateStr(date));
    return mapArcadeGameIdToStationId(featuredGameId);
  }
  const nowMs = Date.now();
  if (cachedFeaturedDayStamp === -1 || nowMs - lastFeaturedCheckMs > 60_000) {
    lastFeaturedCheckMs = nowMs;
    const d = new Date(nowMs);
    const stamp = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    if (stamp !== cachedFeaturedDayStamp) {
      cachedFeaturedDayStamp = stamp;
      const featuredGameId = getDailyFeaturedArcadeId(roster, getLocalArcadeDateStr(d));
      cachedFeaturedStationId = mapArcadeGameIdToStationId(featuredGameId);
    }
  }
  return cachedFeaturedStationId;
}

/** Subtle golden featured-cabinet crown & stepped-pixel halo indicator (zero shadowBlur, zero alloc) */
function drawFeaturedCabinetCrown(
  ctx: CanvasRenderingContext2D,
  st: ArcadeStationDef,
  timeSec: number,
  reducedMotion: boolean
): void {
  const pulse = reducedMotion ? 0.85 : 0.68 + 0.32 * Math.sin(timeSec * 3.8);
  const bob = reducedMotion ? 0 : Math.round(Math.sin(timeSec * 3.0));
  const sx = Math.round(st.x);
  const sy = Math.round(st.y);
  const sw = Math.round(st.w);
  const sh = Math.round(st.h);

  // Subtle golden top crest shimmer + corner pips framing the featured cabinet
  pRect(ctx, sx + 4, sy - 2, sw - 8, 2, '#fde047', 0.45 * pulse);
  pRect(ctx, sx + 10, sy - 2, Math.max(4, sw - 20), 1, '#ffffff', 0.4 * pulse);
  pRect(ctx, sx - 2, sy - 2, 4, 2, '#f59e0b', 0.82);
  pRect(ctx, sx - 2, sy - 2, 2, 4, '#f59e0b', 0.82);
  pRect(ctx, sx + sw - 2, sy - 2, 4, 2, '#f59e0b', 0.82);
  pRect(ctx, sx + sw, sy - 2, 2, 4, '#f59e0b', 0.82);
  // Subtle warm golden floor halo accent beneath featured cabinet
  pRect(ctx, sx + 8, sy + sh - 2, sw - 16, 2, '#fde047', 0.34 * pulse);

  // Position crown cleanly above back-wall cabinets, or perched on top-right corner for mid/front islands so it never collides with centered SVG nameplates
  const cx = st.tier === 'back' ? Math.round(sx + sw / 2) : Math.round(sx + sw - 15);
  const cy = (st.tier === 'back' ? Math.max(14, sy - 13) : Math.max(14, sy - 8)) + bob;

  // Layered stepped-pixel golden halo behind crown (no shadowBlur!)
  pRect(ctx, cx - 12, cy - 3, 24, 14, '#f59e0b', 0.14 * pulse);
  pRect(ctx, cx - 9, cy - 1, 18, 10, '#fde047', 0.24 * pulse);

  // Handcrafted 13x9 integer-pixel golden crown
  const ox = cx - 6;
  const oy = cy;
  // Dark bronze outline
  pRect(ctx, ox, oy + 2, 13, 7, '#451a03');
  pRect(ctx, ox + 1, oy + 1, 3, 2, '#451a03');
  pRect(ctx, ox + 5, oy, 3, 3, '#451a03');
  pRect(ctx, ox + 9, oy + 1, 3, 2, '#451a03');
  // Gold crown body & prongs
  pRect(ctx, ox + 1, oy + 3, 11, 5, '#f59e0b');
  pRect(ctx, ox + 2, oy + 2, 1, 2, '#fde047');
  pRect(ctx, ox + 6, oy + 1, 1, 3, '#fde047');
  pRect(ctx, ox + 10, oy + 2, 1, 2, '#fde047');
  // Bright gold band & specular pixels
  pRect(ctx, ox + 2, oy + 4, 9, 2, '#fde047');
  pRect(ctx, ox + 6, oy + 1, 1, 1, '#ffffff');
  pRect(ctx, ox + 2, oy + 2, 1, 1, '#ffffff', 0.85);
  // Crown base jewels
  pRect(ctx, ox + 2, oy + 6, 9, 1, '#b45309');
  pRect(ctx, ox + 6, oy + 5, 1, 2, '#f43f5e');
  pRect(ctx, ox + 3, oy + 5, 1, 1, '#38bdf8');
  pRect(ctx, ox + 9, oy + 5, 1, 1, '#38bdf8');

  // Flanking golden pixel sparkles
  const sp1 = reducedMotion ? 0.55 : 0.45 + 0.45 * Math.sin(timeSec * 5.2);
  const sp2 = reducedMotion ? 0.45 : 0.45 + 0.45 * Math.cos(timeSec * 5.2);
  pSparkle4(ctx, ox - 4, oy + 2, 2, '#fde047', '#ffffff', sp1);
  pSparkle4(ctx, ox + 16, oy + 1, 2, '#fde047', '#ffffff', sp2);
}

// ============================================================================
// Offscreen Static Architectural Backdrop Cache (1280x720) — Blazing 60fps!
// ============================================================================

let cachedStaticBackdrop: HTMLCanvasElement | null = null;

export function disposeArcadeRoomSceneCache(): void {
  if (cachedStaticBackdrop) {
    cachedStaticBackdrop.width = 0;
    cachedStaticBackdrop.height = 0;
    cachedStaticBackdrop = null;
  }
}

function buildStaticArcadeBackdrop(): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = ARCADE_W;
  c.height = ARCADE_H;
  const ctx = c.getContext('2d');
  if (!ctx) {
    c.width = 0;
    c.height = 0;
    return null;
  }
  ctx.imageSmoothingEnabled = false;

  // 1. Coffered Dark Walnut Ceiling (y: 0..42)
  pRect(ctx, 0, 0, ARCADE_W, 42, '#1d1218');
  for (let x = 0; x < ARCADE_W; x += 64) {
    bevelRect(ctx, x, 0, 64, 34, '#2a1a1f', '#120a0e');
    pRect(ctx, x + 6, 5, 52, 20, '#22141a');
    pRect(ctx, x + 7, 6, 50, 1, '#3d252b');
    // Brass corner rivets
    pRect(ctx, x + 3, 3, 2, 2, '#d97706');
    pRect(ctx, x + 59, 3, 2, 2, '#d97706');
  }
  // Ceiling crown molding
  pRect(ctx, 0, 34, ARCADE_W, 4, '#4c2c1d');
  pRect(ctx, 0, 35, ARCADE_W, 1, '#854d2b');
  pRect(ctx, 0, 38, ARCADE_W, 4, '#140c10');

  // 2. Warm Paneled Walnut Upper Back Wall (y: 42..252)
  pRect(ctx, 0, 42, ARCADE_W, 210, '#2b1b20');
  // Vertical walnut wall panels with subtle per-plank grain
  for (let x = 0; x < ARCADE_W; x += 24) {
    const tone = (hash2d(x, 7) - 0.5) * 0.08;
    const base = shadeHex('#362123', tone);
    pRect(ctx, x, 42, 23, 210, base);
    pRect(ctx, x + 23, 42, 1, 210, '#1a0e12');
    pRect(ctx, x + 1, 42, 1, 210, shadeHex(base, 0.1));
    // Wood grain micro-streaks
    for (let gy = 48; gy < 246; gy += 14) {
      if (hash2d(x, gy) > 0.55) {
        pRect(ctx, x + 4 + Math.floor(hash2d(x + 3, gy) * 14), gy, 1, 6, shadeHex(base, -0.14));
      }
    }
  }
  // Recessed wainscoting rail & lower dark mahogany dado (y: 170..252)
  pRect(ctx, 0, 168, ARCADE_W, 6, '#5c3724');
  pRect(ctx, 0, 169, ARCADE_W, 1, '#a16236');
  pRect(ctx, 0, 174, ARCADE_W, 78, '#241418');
  for (let x = 8; x < ARCADE_W; x += 48) {
    bevelRect(ctx, x, 180, 40, 62, '#2d1a1e', '#160c0f');
    pRect(ctx, x + 4, 184, 32, 54, '#261519');
    pRect(ctx, x + 5, 185, 30, 1, '#44282b');
  }
  // Baseboard molding (y: 244..252)
  pRect(ctx, 0, 244, ARCADE_W, 8, '#4a2b1c');
  pRect(ctx, 0, 245, ARCADE_W, 1, '#8c5330');
  pRect(ctx, 0, 251, ARCADE_W, 2, '#120a0d');

  // 3. Left Plushie & Ticket Redemption Glass Showcase (x: 112..318, y: 42..112)
  bevelRect(ctx, 112, 42, 206, 70, '#4a2b1c', '#160c0e');
  pRect(ctx, 118, 48, 194, 58, '#17142b');
  // Warm cream inner shelf backlight
  pRect(ctx, 120, 50, 190, 54, '#241d42');
  // Two oak shelves inside glass case
  pRect(ctx, 120, 76, 190, 3, '#7c4a26');
  pRect(ctx, 120, 76, 190, 1, '#b97a46');
  pRect(ctx, 120, 100, 190, 3, '#7c4a26');
  // Top shelf plushies: pixel Fox, Shiba, Cat, Bunny, Bear!
  const drawMiniPlush = (px: number, py: number, body: string, belly: string, earCol: string) => {
    pRect(ctx, px + 1, py - 12, 3, 4, earCol);
    pRect(ctx, px + 8, py - 12, 3, 4, earCol);
    pRect(ctx, px, py - 9, 12, 9, body);
    pRect(ctx, px + 2, py - 4, 8, 4, belly);
    pRect(ctx, px + 3, py - 7, 2, 2, '#111827');
    pRect(ctx, px + 7, py - 7, 2, 2, '#111827');
    pRect(ctx, px + 5, py - 5, 2, 1, '#f43f5e');
  };
  drawMiniPlush(128, 76, '#f97316', '#fef3c7', '#ea580c'); // Fox
  drawMiniPlush(152, 76, '#f59e0b', '#fffbeb', '#d97706'); // Shiba
  drawMiniPlush(176, 76, '#f472b6', '#fdf2f8', '#ec4899'); // Sakura Cat
  drawMiniPlush(200, 76, '#e2e8f0', '#ffffff', '#fbcfe8'); // Bunny
  drawMiniPlush(224, 76, '#38bdf8', '#e0f2fe', '#0284c7'); // Starry Wolf
  // Ticket rolls & Gacha capsules on top right + lower shelf
  const capCols = ['#f43f5e', '#38bdf8', '#facc15', '#34d399', '#a855f7', '#fb923c'];
  for (let i = 0; i < 6; i++) {
    const cx = 250 + i * 10;
    pRect(ctx, cx, 67, 7, 4, capCols[i]);
    pRect(ctx, cx, 71, 7, 4, '#f8fafc');
    pRect(ctx, cx + 1, 68, 2, 1, '#ffffff');
  }
  // Bottom shelf: red/gold ticket rolls, pixel joystick plush, golden star pillow
  for (let t = 0; t < 4; t++) {
    const tx = 126 + t * 20;
    bevelRect(ctx, tx, 84, 15, 16, t % 2 === 0 ? '#ef4444' : '#f59e0b', '#2b1008');
    pRect(ctx, tx + 3, 88, 9, 2, '#fef08a');
    pRect(ctx, tx + 3, 92, 9, 2, '#fef08a');
  }
  // Miniature glass trophy & pixel star cushion
  pRect(ctx, 214, 83, 18, 17, '#facc15');
  pRect(ctx, 216, 85, 14, 13, '#fef08a');
  pRect(ctx, 219, 89, 2, 2, '#451a03');
  pRect(ctx, 225, 89, 2, 2, '#451a03');
  // Plushie heart & mini claw grabber prop
  pRect(ctx, 244, 84, 24, 16, '#ec4899');
  pRect(ctx, 246, 86, 20, 12, '#f9a8d4');
  pRect(ctx, 278, 82, 26, 18, '#312e81');
  pRect(ctx, 280, 84, 22, 14, '#6366f1');
  pRect(ctx, 284, 87, 14, 8, '#38bdf8');
  // Diagonal crisp 1px glass showcase reflections
  pLine(ctx, 130, 50, 118, 62, '#e0f2fe', 1);
  pLine(ctx, 142, 50, 118, 74, '#bae6fd', 1);
  pLine(ctx, 290, 50, 242, 98, '#e0f2fe', 1);

  // 4. Right Pixel Trophy & Retro Cartridge Showcase (x: 962..1168, y: 42..112)
  bevelRect(ctx, 962, 42, 206, 70, '#4a2b1c', '#160c0e');
  pRect(ctx, 968, 48, 194, 58, '#18142b');
  pRect(ctx, 970, 50, 190, 54, '#211c3a');
  pRect(ctx, 970, 76, 190, 3, '#7c4a26');
  pRect(ctx, 970, 76, 190, 1, '#b97a46');
  pRect(ctx, 970, 100, 190, 3, '#7c4a26');
  // Golden & silver trophy cups on top shelf
  const trophyCols = ['#facc15', '#cbd5e1', '#fb923c', '#facc15', '#38bdf8', '#facc15'];
  for (let i = 0; i < 6; i++) {
    const tx = 980 + i * 28;
    const tc = trophyCols[i];
    pRect(ctx, tx + 3, 72, 10, 4, '#593318'); // wood base
    pRect(ctx, tx + 6, 67, 4, 5, shadeHex(tc, -0.2)); // stem
    pRect(ctx, tx + 2, 57, 12, 10, tc); // cup
    pRect(ctx, tx, 59, 2, 5, tc); // left handle
    pRect(ctx, tx + 14, 59, 2, 5, tc); // right handle
    pRect(ctx, tx + 4, 58, 2, 6, '#ffffff', 0.7); // specular
  }
  // Retro game cartridges & mini CRT monitor on bottom shelf
  const cartCols = ['#ef4444', '#3b82f6', '#22c55e', '#a855f7', '#f59e0b', '#ec4899', '#14b8a6', '#eab308'];
  for (let i = 0; i < 8; i++) {
    const cx = 978 + i * 16;
    bevelRect(ctx, cx, 83, 13, 17, cartCols[i], '#140c18');
    pRect(ctx, cx + 2, 86, 9, 6, '#f8fafc');
    pRect(ctx, cx + 3, 88, 7, 2, shadeHex(cartCols[i], -0.25));
  }
  // Framed HI-SCORE mini LED plaque on right of bottom shelf
  bevelRect(ctx, 1110, 82, 46, 18, '#0f172a', '#38bdf8');
  pRect(ctx, 1113, 85, 40, 12, '#020617');
  // Glass sheen lines
  pLine(ctx, 982, 50, 968, 64, '#e0f2fe', 1);
  pLine(ctx, 1140, 50, 1094, 96, '#bae6fd', 1);

  // 5. Polished Honey-Oak Floor Perimeter (y: 252..720)
  pRect(ctx, 0, 252, ARCADE_W, ARCADE_H - 252, '#7d4d2a');
  // Horizontal oak floorboards with authentic seams & specular plank sheen
  for (let y = 252; y < ARCADE_H; y += 14) {
    const plankTone = (hash2d(3, y) - 0.5) * 0.1;
    const base = shadeHex('#8b5732', plankTone);
    pRect(ctx, 0, y, ARCADE_W, 13, base);
    pRect(ctx, 0, y, ARCADE_W, 1, shadeHex(base, 0.14));
    pRect(ctx, 0, y + 13, ARCADE_W, 1, '#4c2b15');
    // Staggered vertical plank joints & tiny dark nail dots
    const offset = ((y / 14) % 2) * 44;
    for (let x = offset; x < ARCADE_W; x += 88) {
      pRect(ctx, x, y, 1, 14, '#4c2b15');
      pRect(ctx, x + 3, y + 3, 1, 1, '#3b1f0e');
      pRect(ctx, x + 3, y + 10, 1, 1, '#3b1f0e');
    }
  }

  // 6. Checkered Deep-Indigo & Gold Starlight Woven Arcade Carpet (x: 56..1224, y: 278..686)
  // Brass bevel carpet trim border
  bevelRect(ctx, 52, 274, 1176, 416, '#b4782b', '#2b1608');
  pRect(ctx, 56, 278, 1168, 408, '#171433');

  // Woven checkerboard tiles (24x24) with subtle pixel diamond motif + starlight flecks
  const tileSize = 24;
  for (let cy = 278; cy < 686; cy += tileSize) {
    const row = Math.floor((cy - 278) / tileSize);
    const th = Math.min(tileSize, 686 - cy);
    for (let cx = 56; cx < 1224; cx += tileSize) {
      const col = Math.floor((cx - 56) / tileSize);
      const tw = Math.min(tileSize, 1224 - cx);
      const isAlt = (row + col) % 2 === 0;
      const base = isAlt ? '#1a163d' : '#211c4c';
      pRect(ctx, cx, cy, tw, th, base);

      // Subtle woven fabric cross-hatch inside tile
      if (tw >= 16 && th >= 16) {
        pRect(ctx, cx + 1, cy + 1, tw - 2, 1, isAlt ? '#241f52' : '#2b2560');
        // Tiny woven gold/cyan starlight diamond at tile center
        const midX = cx + Math.floor(tw / 2);
        const midY = cy + Math.floor(th / 2);
        const h = hash2d(col * 17, row * 31);
        if (h > 0.72) {
          pRect(ctx, midX, midY - 2, 1, 5, '#facc15', 0.42);
          pRect(ctx, midX - 2, midY, 5, 1, '#facc15', 0.42);
          pRect(ctx, midX, midY, 1, 1, '#fef08a', 0.75);
        } else if (h > 0.48) {
          pRect(ctx, midX, midY, 2, 2, '#38bdf8', 0.34);
          pRect(ctx, midX - 4, midY + 4, 1, 1, '#f472b6', 0.4);
        } else if (h > 0.24) {
          pRect(ctx, midX + 3, midY - 3, 2, 1, '#a78bfa', 0.32);
          pRect(ctx, midX - 3, midY + 2, 1, 2, '#fbbf24', 0.28);
        }
      }
    }
  }

  // Ornate inner gold-woven carpet runway border framing the walkways
  pRect(ctx, 64, 286, 1152, 2, '#d97706', 0.65);
  pRect(ctx, 64, 676, 1152, 2, '#d97706', 0.65);
  pRect(ctx, 64, 286, 2, 392, '#d97706', 0.65);
  pRect(ctx, 1214, 286, 2, 392, '#d97706', 0.65);
  // Decorative corner gold rosettes on carpet
  const corners = [
    [68, 290],
    [1202, 290],
    [68, 664],
    [1202, 664],
  ];
  for (const [rx, ry] of corners) {
    pRect(ctx, rx, ry, 10, 10, '#f59e0b', 0.55);
    pRect(ctx, rx + 2, ry + 2, 6, 6, '#1a163d');
    pRect(ctx, rx + 4, ry + 4, 2, 2, '#fef08a');
  }

  // Subtle cozy study-lounge timber rail accents flanking bottom lounge zone
  pRect(ctx, 88, 550, 1104, 2, '#f59e0b', 0.28);
  pRect(ctx, 88, 552, 1104, 1, '#38bdf8', 0.2);

  return c;
}

// ============================================================================
// Animated Overhead Architecture (Marquee, Neon Molding, Lanterns, Sparkles)
// ============================================================================

const MOLDING_SEG_COLORS = ['#22d3ee', '#f472b6', '#fbbf24', '#a78bfa'] as const;
const MARQUEE_BULB_COLS = ['#fef08a', '#38bdf8', '#f472b6', '#facc15'] as const;
const HANGING_LANTERNS = [
  { x: 64, col: '#fbbf24', core: '#fef9c3', ph: 0.0 },
  { x: 328, col: '#f472b6', core: '#fdf2f8', ph: 1.4 },
  { x: 952, col: '#38bdf8', core: '#e0f2fe', ph: 2.7 },
  { x: 1216, col: '#fbbf24', core: '#fef9c3', ph: 4.1 },
] as const;

const BREAKOUT_BRICK_COLS = ['#f43f5e', '#fb923c', '#facc15', '#34d399', '#38bdf8'] as const;
const HUB_CROWN_COLS = ['#fde047', '#38bdf8', '#f472b6', '#4ade80'] as const;
const HUB_TILE_COLS = ['#38bdf8', '#f472b6', '#facc15', '#34d399', '#a78bfa', '#fb923c'] as const;
const TETRIS_STACK_COLS = ['#22d3ee', '#f472b6', '#facc15', '#fb923c', '#a855f7', '#4ade80'] as const;
const SNAKE_PATH_PTS: readonly (readonly [number, number])[] = [
  [8, 10], [14, 10], [20, 10], [26, 10], [32, 10], [38, 10],
  [38, 16], [38, 22], [38, 28], [32, 28], [26, 28], [20, 28],
  [14, 28], [8, 28], [8, 22], [8, 16],
];
const WHACK_HOLE_OFFSETS: readonly (readonly [number, number])[] = [
  [14, 60],
  [30, 72],
  [46, 60],
];
const BUBBLE_CLUSTER_COLS = ['#f472b6', '#38bdf8', '#facc15', '#a78bfa', '#34d399'] as const;
const RHYTHM_SPEAKER_Y_OFFSETS = [34, 60, 84] as const;
const RHYTHM_LANE_COLS = ['#f472b6', '#38bdf8', '#facc15', '#4ade80'] as const;
const RHYTHM_PAD_OFFSETS: readonly (readonly [number, number, string])[] = [
  [14, 6, '#f472b6'],
  [38, 11, '#38bdf8'],
  [62, 3, '#facc15'],
  [84, 6, '#4ade80'],
];
const DORM_BAR_Y_OFFSETS = [30, 84, 124] as const;
const PINBALL_BUMPER_OFFSETS: readonly (readonly [number, number, string])[] = [
  [48, 56, '#22d3ee'],
  [86, 52, '#facc15'],
  [124, 58, '#f472b6'],
];
const CARDS_FAN_OFFSETS: readonly { readonly dx: number; readonly dy: number; readonly pip: string }[] = [
  { dx: -24, dy: -6, pip: '#ef4444' },
  { dx: -12, dy: -10, pip: '#0f172a' },
  { dx: 0, dy: -8, pip: '#ef4444' },
  { dx: 12, dy: -4, pip: '#0f172a' },
];
const POKER_CHIP_STACKS: readonly { readonly dx: number; readonly dy: number; readonly col: string; readonly h: number }[] = [
  { dx: -44, dy: 0, col: '#ef4444', h: 10 },
  { dx: -34, dy: 4, col: '#38bdf8', h: 7 },
  { dx: 34, dy: 2, col: '#facc15', h: 12 },
];
const LEETCODE_CODE_COLS = ['#38bdf8', '#f472b6', '#facc15', '#4ade80', '#c084fc'] as const;
const LEETCODE_RGB_COLS = ['#ef4444', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#a855f7', '#ec4899'] as const;

interface BackCabinetReflectionDef {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly color: string;
  readonly baseIntensity: number;
  readonly phase: number;
  readonly rate: number;
}

const BACK_CABINET_FLOOR_REFLECTIONS: readonly BackCabinetReflectionDef[] = [
  { x: 26, y: 265, w: 76, h: 16, color: '#fbbf24', baseIntensity: 0.22, phase: 0.2, rate: 2.4 }, // exit_loft warm stairs
  { x: 126, y: 265, w: 92, h: 20, color: '#38bdf8', baseIntensity: 0.28, phase: 0.9, rate: 3.6 }, // dungeon portal
  { x: 244, y: 265, w: 78, h: 16, color: '#facc15', baseIntensity: 0.25, phase: 1.7, rate: 4.8 }, // pacman CRT
  { x: 344, y: 265, w: 60, h: 16, color: '#f472b6', baseIntensity: 0.25, phase: 2.3, rate: 5.2 }, // breakout CRT
  { x: 418, y: 265, w: 60, h: 16, color: '#38bdf8', baseIntensity: 0.25, phase: 3.1, rate: 4.5 }, // galaga CRT
  { x: 498, y: 266, w: 108, h: 20, color: '#fde047', baseIntensity: 0.27, phase: 3.9, rate: 3.9 }, // hub kiosk
  { x: 626, y: 265, w: 60, h: 16, color: '#a78bfa', baseIntensity: 0.25, phase: 4.6, rate: 5.0 }, // tetris CRT
  { x: 700, y: 265, w: 60, h: 16, color: '#34d399', baseIntensity: 0.25, phase: 5.2, rate: 4.3 }, // snake CRT
  { x: 780, y: 265, w: 62, h: 16, color: '#fb923c', baseIntensity: 0.24, phase: 0.6, rate: 3.8 }, // whack carnival
  { x: 856, y: 265, w: 62, h: 16, color: '#f472b6', baseIntensity: 0.25, phase: 1.4, rate: 4.6 }, // bubble CRT
  { x: 938, y: 266, w: 104, h: 20, color: '#ec4899', baseIntensity: 0.28, phase: 2.1, rate: 7.4 }, // rhythm dance pad
  { x: 1062, y: 265, w: 80, h: 15, color: '#84cc16', baseIntensity: 0.19, phase: 2.9, rate: 2.8 }, // archery booth
  { x: 1166, y: 265, w: 88, h: 18, color: '#a855f7', baseIntensity: 0.27, phase: 4.1, rate: 6.2 }, // dorm 404 door
];

/** Subtle animated CRT floor reflection bands cast beneath back-wall cabinets onto oak & carpet edge (zero alloc) */
function drawBackWallFloorReflections(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  reducedMotion: boolean
): void {
  for (let i = 0; i < BACK_CABINET_FLOOR_REFLECTIONS.length; i++) {
    const r = BACK_CABINET_FLOOR_REFLECTIONS[i]!;
    // Gentle stepped CRT luminance flicker (or calm steady sheen when reducedMotion)
    const crtFlicker = reducedMotion
      ? 0.86
      : 0.8 + 0.14 * Math.sin(timeSec * r.rate + r.phase) + 0.06 * Math.sin(timeSec * (r.rate * 2.7) + r.phase * 1.9);
    drawFloorReflection(ctx, r.x, r.y, r.w, r.h, r.color, r.baseIntensity, crtFlicker);
  }
}

/** Crisp stepped-pixel neon marquee chase lights + fascia pulse bar (layered cleanly over BOTH HD & procedural backdrops!) */
function drawArcadeMarqueeChaseOverlay(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  reducedMotion: boolean
): void {
  const mx = 342;
  const my = 12;
  const mw = 596;
  const mh = 72;
  const step = reducedMotion ? 0 : Math.floor(timeSec * 6);
  const fasciaShift = reducedMotion ? 0 : Math.floor(timeSec * 4);

  // 1. Top & bottom marquee perimeter clockwise stepped-pixel chase bulbs
  let idx = 0;
  for (let bx = mx + 8; bx <= mx + mw - 12; bx += 16) {
    const topState = (idx + step) & 3;
    const botState = (((idx - step) % 4) + 4) & 3;
    const colTop = MARQUEE_BULB_COLS[(idx + (step >> 1)) & 3]!;
    const colBot = MARQUEE_BULB_COLS[(idx + ((step >> 1) + 2)) & 3]!;

    if (topState === 0) {
      pRect(ctx, bx - 2, my + 3, 8, 8, colTop, 0.2);
      pRect(ctx, bx, my + 5, 4, 4, colTop, 0.92);
      pRect(ctx, bx + 1, my + 6, 2, 2, '#ffffff', 0.95);
    } else if (topState === 1) {
      pRect(ctx, bx, my + 5, 4, 4, colTop, 0.42);
    }

    if (botState === 0) {
      pRect(ctx, bx - 2, my + mh - 11, 8, 8, colBot, 0.2);
      pRect(ctx, bx, my + mh - 9, 4, 4, colBot, 0.92);
      pRect(ctx, bx + 1, my + mh - 8, 2, 2, '#ffffff', 0.95);
    } else if (botState === 1) {
      pRect(ctx, bx, my + mh - 9, 4, 4, colBot, 0.42);
    }
    idx++;
  }

  // Left & right vertical marquee chase bulbs
  let vIdx = 0;
  for (let by = my + 18; by <= my + mh - 20; by += 14) {
    const leftLit = (((vIdx - step) % 3) + 3) % 3 === 0;
    const rightLit = (vIdx + step) % 3 === 0;
    if (leftLit) {
      pRect(ctx, mx + 3, by - 2, 8, 8, '#fde047', 0.18);
      pRect(ctx, mx + 5, by, 4, 4, '#fde047', 0.9);
      pRect(ctx, mx + 6, by + 1, 2, 2, '#ffffff', 0.9);
    }
    if (rightLit) {
      pRect(ctx, mx + mw - 11, by - 2, 8, 8, '#38bdf8', 0.18);
      pRect(ctx, mx + mw - 9, by, 4, 4, '#38bdf8', 0.9);
      pRect(ctx, mx + mw - 8, by + 1, 2, 2, '#ffffff', 0.9);
    }
    vIdx++;
  }

  // 2. Full-width arcade neon fascia chase bar (y = 113..116)
  for (let seg = 0; seg < 40; seg++) {
    const sx = seg * 32;
    const col = MOLDING_SEG_COLORS[(seg + fasciaShift) & 3]!;
    const wave = (((seg - fasciaShift) % 8) + 8) & 7;
    if (wave === 0) {
      pRect(ctx, sx, 111, 30, 7, col, 0.16);
      pRect(ctx, sx + 1, 113, 28, 2, col, 0.78);
      pRect(ctx, sx + 6, 113, 18, 1, '#ffffff', 0.72);
    } else if (wave === 1) {
      pRect(ctx, sx + 2, 113, 26, 2, col, 0.36);
      pRect(ctx, sx + 8, 113, 14, 1, '#ffffff', 0.32);
    } else {
      pRect(ctx, sx + 2, 113, 26, 2, col, 0.14);
    }
  }

  // 3. Gentle warm breath halo on the 4 hanging starlight lanterns
  for (let i = 0; i < HANGING_LANTERNS.length; i++) {
    const l = HANGING_LANTERNS[i]!;
    const lp = reducedMotion ? 0.8 : 0.65 + 0.35 * Math.sin(timeSec * 3.1 + l.ph);
    pRect(ctx, l.x - 18, 44, 36, 36, l.col, 0.08 * lp);
    pRect(ctx, l.x - 10, 50, 20, 22, l.core, 0.12 * lp);
  }
}

function drawNeonWallMolding(ctx: CanvasRenderingContext2D, timeSec: number): void {
  const shift = Math.floor(timeSec * 3.5);
  // Upper molding tube along y = 114
  pRect(ctx, 0, 113, ARCADE_W, 4, '#140c18');
  for (let x = 0; x < ARCADE_W; x += 32) {
    const col = MOLDING_SEG_COLORS[(Math.floor(x / 32) + shift) % MOLDING_SEG_COLORS.length]!;
    pRect(ctx, x, 114, 30, 2, col, 0.92);
    pRect(ctx, x + 2, 114, 26, 1, '#ffffff', 0.55);
    // Ambient soft neon spill onto walnut wall (translucent rect, zero shadowBlur)
    pRect(ctx, x, 110, 30, 10, col, 0.14);
  }
  // Lower chair-rail subtle gold-cyan LED accent along y = 171
  pRect(ctx, 0, 171, ARCADE_W, 2, '#f59e0b', 0.45);
  for (let x = 14; x < ARCADE_W; x += 64) {
    const p = 0.5 + 0.5 * Math.sin(timeSec * 3 + x * 0.04);
    pRect(ctx, x, 171, 20, 2, '#38bdf8', 0.35 + 0.4 * p);
  }
}

function drawArcadeMarqueeBanner(ctx: CanvasRenderingContext2D, timeSec: number): void {
  const mx = 342;
  const my = 12;
  const mw = 596;
  const mh = 72;

  // Ambient marquee glow cast on upper wall (pure layered rects)
  pRect(ctx, mx - 14, my - 4, mw + 28, mh + 20, '#a855f7', 0.12);
  pRect(ctx, mx - 8, my + 2, mw + 16, mh + 10, '#38bdf8', 0.1);

  // Ornate brass & obsidian frame
  bevelRect(ctx, mx, my, mw, mh, '#7c3e1d', '#12080d');
  bevelRect(ctx, mx + 4, my + 4, mw - 8, mh - 8, '#b45309', '#2b1206');
  pRect(ctx, mx + 10, my + 10, mw - 20, mh - 20, '#120c2b');
  // Subtle indigo scanline interior
  for (let sy = my + 12; sy < my + mh - 10; sy += 3) {
    pRect(ctx, mx + 10, sy, mw - 20, 1, '#1e1648');
  }

  // Chasing warm gold / cyan / sakura pixel marquee bulbs around perimeter
  const bulbPhase = Math.floor(timeSec * 6);
  for (let bx = mx + 8; bx <= mx + mw - 12; bx += 14) {
    const idx = Math.floor((bx - mx) / 14);
    const on = (idx + bulbPhase) % 3 !== 0;
    const col = MARQUEE_BULB_COLS[(idx + Math.floor(bulbPhase / 2)) % MARQUEE_BULB_COLS.length]!;
    // Top row
    pRect(ctx, bx, my + 5, 4, 4, on ? col : '#451a03');
    if (on) pRect(ctx, bx + 1, my + 6, 2, 2, '#ffffff');
    // Bottom row
    pRect(ctx, bx, my + mh - 9, 4, 4, on ? col : '#451a03');
    if (on) pRect(ctx, bx + 1, my + mh - 8, 2, 2, '#ffffff');
  }
  for (let by = my + 16; by <= my + mh - 20; by += 12) {
    const on = (Math.floor(by / 12) + bulbPhase) % 2 === 0;
    pRect(ctx, mx + 5, by, 4, 4, on ? '#fef08a' : '#451a03');
    pRect(ctx, mx + mw - 9, by, 4, 4, on ? '#38bdf8' : '#451a03');
  }

  // Left pixel fox-ear emblem + joystick badge
  const lx = mx + 24;
  const ly = my + 24;
  pRect(ctx, lx + 2, ly - 5, 4, 6, '#f97316');
  pRect(ctx, lx + 14, ly - 5, 4, 6, '#f97316');
  pRect(ctx, lx, ly, 20, 16, '#fb923c');
  pRect(ctx, lx + 3, ly + 8, 14, 7, '#fef3c7');
  pRect(ctx, lx + 4, ly + 4, 3, 3, '#0f172a');
  pRect(ctx, lx + 13, ly + 4, 3, 3, '#0f172a');
  pRect(ctx, lx + 9, ly + 9, 2, 2, '#f43f5e');

  // Right pixel arcade joystick emblem
  const rx = mx + mw - 46;
  const ry = my + 22;
  pRect(ctx, rx + 2, ry + 14, 18, 6, '#334155');
  pRect(ctx, rx + 4, ry + 15, 14, 2, '#94a3b8');
  pRect(ctx, rx + 9, ry + 6, 3, 9, '#cbd5e1');
  pRect(ctx, rx + 6, ry, 9, 8, '#ef4444');
  pRect(ctx, rx + 8, ry + 1, 3, 2, '#fecaca');

  // Crisp glowing marquee lettering (English top + Chinese main title)
  ctx.save();
  try {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const shimmer = 0.85 + 0.15 * Math.sin(timeSec * 5);
  const mcx = Math.round(mx + mw / 2);

  const gameCount = EDITION.hasStudyFeatures ? 29 : 25;
  const marqueeEnTitle = EDITION.isPureGame
    ? `★  FURRY PIXEL ARCADE  ·  ${gameCount} GAMES  ★`
    : `★  DONGDONG PIXEL ARCADE  ·  ${gameCount} GAMES  ★`;
  const marqueeZhTitle = EDITION.isPureGame ? '福 瑞 像 素 游 艺 厅' : '东 东 像 素 游 艺 厅';

  ctx.font = '900 11px "Courier New", monospace';
  ctx.fillStyle = '#082f49';
  ctx.fillText(marqueeEnTitle, mcx + 1, my + 26);
  ctx.globalAlpha = shimmer;
  ctx.fillStyle = '#67e8f9';
  ctx.fillText(marqueeEnTitle, mcx, my + 25);
  ctx.globalAlpha = 1;

  ctx.font = '900 22px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillStyle = '#3b0764';
  ctx.fillText(marqueeZhTitle, mcx + 2, my + 48);
  ctx.fillStyle = '#fde047';
  ctx.fillText(marqueeZhTitle, mcx, my + 46);
  } finally {
    ctx.restore();
  }
}

function drawHangingStarlightLanterns(ctx: CanvasRenderingContext2D, timeSec: number): void {
  for (let i = 0; i < HANGING_LANTERNS.length; i++) {
    const l = HANGING_LANTERNS[i]!;
    const sway = Math.round(Math.sin(timeSec * 1.6 + l.ph) * 2);
    const pulse = 0.72 + 0.28 * Math.sin(timeSec * 3.2 + l.ph);
    const lx = l.x + sway;
    // Brass chain from ceiling
    for (let cy = 0; cy < 48; cy += 4) {
      pRect(ctx, l.x + Math.round((cy / 48) * sway), cy, 2, 3, cy % 8 === 0 ? '#d97706' : '#92400e');
    }
    // Translucent ambient light halo (pure layered rects, zero shadowBlur)
    pRect(ctx, lx - 24, 42, 48, 44, l.col, 0.1 * pulse);
    pRect(ctx, lx - 16, 48, 32, 32, l.col, 0.18 * pulse);
    // Top cap & bottom tassel
    bevelRect(ctx, lx - 8, 46, 16, 5, '#78350f', '#1c0c06');
    bevelRect(ctx, lx - 10, 51, 20, 22, l.col, '#3b1c0b');
    pRect(ctx, lx - 6, 54, 12, 16, l.core, 0.92);
    // Lattice ribs on lantern glass
    pRect(ctx, lx - 1, 51, 2, 22, '#78350f');
    pRect(ctx, lx - 10, 61, 20, 2, '#78350f');
    bevelRect(ctx, lx - 7, 73, 14, 4, '#78350f', '#1c0c06');
    pRect(ctx, lx - 1, 77, 2, 8, '#ef4444');
    pRect(ctx, lx - 2, 85, 4, 3, '#facc15');
  }
}

// ============================================================================
// Hand-Sculpted Miniature Stations — Tier A (Back Wall)
// ============================================================================

function drawExitLoftStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const warmPulse = 0.8 + 0.2 * Math.sin(timeSec * 2.6);

  // Warm golden spill onto oak floor
  drawFloorReflection(ctx, x + 8, y + h - 4, w - 16, 16, '#fbbf24', 0.26 * warmPulse);

  // Outer carved timber doorframe
  bevelRect(ctx, x, y + 8, w, h - 8, '#6b3e1f', '#1a0c06');
  bevelRect(ctx, x + 6, y + 14, w - 12, h - 14, '#8b5a2b', '#2b1408');

  // Glowing golden stairwell opening inside arch
  pRect(ctx, x + 12, y + 22, w - 24, h - 22, '#2d1c10');
  pRect(ctx, x + 14, y + 24, w - 28, 36, '#fde68a', 0.35 * warmPulse);

  // Ascending warm wooden staircase steps
  for (let s = 0; s < 6; s++) {
    const sy = y + h - 14 - s * 14;
    const indent = s * 2;
    const sw = w - 28 - indent * 2;
    const stepCol = shadeHex('#b97a45', s * 0.06);
    bevelRect(ctx, x + 14 + indent, sy, sw, 12, stepCol, '#3b1d0c');
    pRect(ctx, x + 16 + indent, sy + 2, sw - 4, 2, '#fef08a', 0.45 * warmPulse);
  }
  // Brass handrail on left side
  pLine(ctx, x + 15, y + h - 16, x + 26, y + 52, '#facc15', 2);

  // Glowing overhead EXIT / LOFT plaque
  bevelRect(ctx, x + 10, y, w - 20, 18, '#451a03', '#facc15');
  pRect(ctx, x + 13, y + 3, w - 26, 12, '#1c0f06');
  ctx.save();
  try {
  ctx.font = '900 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.fillText('↑ LOFT', Math.round(x + w / 2), Math.round(y + 12));
  } finally {
    ctx.restore();
  }
}

function drawDungeonPortalStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const cx = x + w / 2;
  const cy = y + 84;
  const pulse = 0.72 + 0.28 * Math.sin(timeSec * 3.8);

  // Mystical cyan-violet spill onto floor
  drawFloorReflection(ctx, x + 6, y + h - 4, w - 12, 18, '#38bdf8', 0.3 * pulse);
  drawFloorReflection(ctx, x + 18, y + h - 2, w - 36, 12, '#a855f7', 0.26 * pulse);

  // Stone base plinth
  bevelRect(ctx, x + 2, y + h - 14, w - 4, 14, '#475569', '#0f172a');

  // Rune-carved obsidian stone arch pillars
  bevelRect(ctx, x + 6, y + 26, 20, h - 40, '#334155', '#0f172a');
  bevelRect(ctx, x + w - 26, y + 26, 20, h - 40, '#334155', '#0f172a');
  bevelRect(ctx, x + 4, y + 14, w - 8, 22, '#3b4a62', '#0f172a');

  // Glowing carved cyan runes along pillars
  for (let ry = y + 38; ry < y + h - 24; ry += 18) {
    const rp = 0.5 + 0.5 * Math.sin(timeSec * 4 + ry * 0.15);
    pRect(ctx, x + 12, ry, 7, 8, '#38bdf8', 0.45 + 0.5 * rp);
    pRect(ctx, x + 14, ry + 2, 3, 4, '#e0f2fe', 0.8 * rp);
    pRect(ctx, x + w - 19, ry, 7, 8, '#a855f7', 0.45 + 0.5 * rp);
    pRect(ctx, x + w - 17, ry + 2, 3, 4, '#f3e8ff', 0.8 * rp);
  }
  // Mossy pixel accents
  pRect(ctx, x + 8, y + 26, 10, 4, '#22c55e', 0.7);
  pRect(ctx, x + w - 22, y + 18, 12, 3, '#16a34a', 0.75);

  // Swirling cyan-purple dimensional vortex inside arch
  pRect(ctx, x + 26, y + 36, w - 52, h - 50, '#090720');
  pEllipse(ctx, cx, cy, 26, 44, '#312e81', 0.85);
  pEllipse(ctx, cx, cy, 20, 34, '#6d28d9', 0.85);
  pEllipse(ctx, cx, cy, 13, 22, '#0284c7', 0.9);
  pEllipse(ctx, cx, cy, 7, 12, '#67e8f9', 0.95);
  pEllipse(ctx, cx, cy, 3, 5, '#ffffff', 0.95);

  // Orbiting pixel vortex motes
  for (let i = 0; i < 10; i++) {
    const a = timeSec * 2.8 + i * (Math.PI / 5);
    const rFactor = 0.45 + 0.5 * ((i % 3) / 2);
    const mx = cx + Math.cos(a) * 20 * rFactor;
    const my = cy + Math.sin(a) * 34 * rFactor;
    pRect(ctx, mx - 1, my - 1, 3, 3, i % 2 === 0 ? '#67e8f9' : '#e879f9', 0.9);
  }

  // Crossed glowing pixel swords crowning the keystone!
  pLine(ctx, cx - 18, y + 22, cx + 18, y + 2, '#e0f2fe', 3);
  pLine(ctx, cx + 18, y + 22, cx - 18, y + 2, '#fde047', 3);
  pRect(ctx, cx - 4, y + 9, 8, 8, '#38bdf8');
  pRect(ctx, cx - 2, y + 11, 4, 4, '#ffffff');
}

function drawPacmanStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  drawFloorReflection(ctx, x + 8, y + h - 4, w - 16, 14, '#facc15', 0.24);

  // Classic midnight-blue upright cabinet
  bevelRect(ctx, x + 4, y, w - 8, h, '#1e3a8a', '#0a1026');
  // Side yellow racing trim
  pRect(ctx, x + 6, y + 10, 3, h - 18, '#facc15');
  pRect(ctx, x + w - 9, y + 10, 3, h - 18, '#facc15');

  // Top marquee header
  bevelRect(ctx, x + 10, y + 5, w - 20, 18, '#facc15', '#1e1b4b');
  pRect(ctx, x + 13, y + 8, w - 26, 12, '#0f172a');
  ctx.save();
  try {
  ctx.font = '900 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047';
  ctx.fillText('PAC-GHOST', Math.round(x + w / 2), Math.round(y + 17));
  } finally {
    ctx.restore();
  }

  // CRT Screen bezel & live animated maze attract-mode
  const sx = x + 12;
  const sy = y + 28;
  const sw = w - 24;
  const sh = 50;
  bevelRect(ctx, sx - 2, sy - 2, sw + 4, sh + 4, '#0f172a', '#020617');
  pRect(ctx, sx, sy, sw, sh, '#020617');
  // Maze walls (neon blue)
  pRect(ctx, sx + 2, sy + 2, sw - 4, 2, '#2563eb');
  pRect(ctx, sx + 2, sy + sh - 4, sw - 4, 2, '#2563eb');
  pRect(ctx, sx + 10, sy + 11, 16, 4, '#2563eb');
  pRect(ctx, sx + sw - 26, sy + 11, 16, 4, '#2563eb');
  pRect(ctx, sx + 18, sy + 33, sw - 36, 4, '#2563eb');
  // Pellet dots
  for (let px = sx + 8; px < sx + sw - 6; px += 8) {
    pRect(ctx, px, sy + 23, 2, 2, '#fef08a');
  }
  // Animated chomping Pac-sprite & chasing ghost
  const pacProg = (timeSec * 0.42) % 1;
  const pacX = sx + 6 + Math.round(pacProg * (sw - 22));
  const pacY = sy + 20;
  pRect(ctx, pacX, pacY, 8, 8, '#facc15');
  pRect(ctx, pacX + 1, pacY - 1, 6, 10, '#facc15');
  // Chomping mouth cutout
  if (Math.floor(timeSec * 10) % 2 === 0) {
    pRect(ctx, pacX + 5, pacY + 2, 4, 4, '#020617');
  }
  // Chasing crimson & cyan pixel ghosts
  const g1x = sx + 6 + Math.round(((pacProg + 0.72) % 1) * (sw - 22));
  pRect(ctx, g1x, pacY, 8, 8, '#ef4444');
  pRect(ctx, g1x + 1, pacY + 2, 2, 2, '#ffffff');
  pRect(ctx, g1x + 5, pacY + 2, 2, 2, '#ffffff');
  const g2x = sx + 6 + Math.round(((pacProg + 0.5) % 1) * (sw - 22));
  pRect(ctx, g2x, sy + 39, 7, 7, '#22d3ee');
  pRect(ctx, g2x + 1, sy + 41, 2, 2, '#ffffff');
  // Subtle diagonal CRT glass glint
  pLine(ctx, sx + 3, sy + 9, sx + 9, sy + 3, '#93c5fd', 1);

  // Sloped control deck: ball-top joystick + blinking arcade buttons
  bevelRect(ctx, x + 8, y + 82, w - 16, 16, '#1e293b', '#020617');
  pRect(ctx, x + 22, y + 83, 2, 7, '#cbd5e1');
  pRect(ctx, x + 19, y + 79, 8, 6, '#ef4444');
  const blink = Math.floor(timeSec * 4) % 2 === 0;
  pRect(ctx, x + 46, y + 87, 6, 4, blink ? '#facc15' : '#ca8a04');
  pRect(ctx, x + 56, y + 87, 6, 4, !blink ? '#38bdf8' : '#0284c7');
  pRect(ctx, x + 66, y + 87, 6, 4, '#f43f5e');

  // Lower coin door
  bevelRect(ctx, x + 24, y + 104, w - 48, 22, '#0f172a', '#334155');
  pRect(ctx, x + 31, y + 110, 7, 9, '#ef4444', 0.85);
  pRect(ctx, x + w - 38, y + 110, 7, 9, '#f59e0b', 0.85);
}

function drawTwinBreakoutGalagaStation(
  ctx: CanvasRenderingContext2D,
  st: ArcadeStationDef,
  timeSec: number
): void {
  const { x, y, h } = st;
  const cw = 68;

  // --- LEFT CABINET: Breakout (Magenta/Cyan) ---
  drawFloorReflection(ctx, x + 4, y + h - 4, cw - 8, 14, '#f472b6', 0.24);
  bevelRect(ctx, x, y, cw, h, '#831843', '#1f0816');
  pRect(ctx, x + 2, y + 8, 2, h - 14, '#f472b6');
  bevelRect(ctx, x + 6, y + 5, cw - 12, 16, '#ec4899', '#1f0816');
  pRect(ctx, x + 9, y + 8, cw - 18, 10, '#0f172a');
  pRect(ctx, x + 12, y + 11, 10, 4, '#f43f5e');
  pRect(ctx, x + 24, y + 11, 10, 4, '#facc15');
  pRect(ctx, x + 36, y + 11, 10, 4, '#22d3ee');
  pRect(ctx, x + 48, y + 11, 8, 4, '#4ade80');

  // Breakout screen
  const bx = x + 8;
  const by = y + 26;
  const bw = cw - 16;
  const bh = 50;
  bevelRect(ctx, bx - 2, by - 2, bw + 4, bh + 4, '#0f172a', '#020617');
  pRect(ctx, bx, by, bw, bh, '#050816');
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      // One brick disappears cyclically for live break feel
      if (row === 3 && col === Math.floor(timeSec * 2) % 5) continue;
      pRect(ctx, bx + 3 + col * 9, by + 4 + row * 5, 8, 4, BREAKOUT_BRICK_COLS[(row + col) % BREAKOUT_BRICK_COLS.length]!);
    }
  }
  const padX = bx + 8 + Math.round((0.5 + 0.5 * Math.sin(timeSec * 3.1)) * (bw - 30));
  pRect(ctx, padX, by + bh - 7, 16, 3, '#38bdf8');
  pRect(ctx, padX + 2, by + bh - 7, 12, 1, '#ffffff');
  // Bouncing pixel ball
  const ballT = (timeSec * 1.4) % 2;
  const ballTri = ballT < 1 ? ballT : 2 - ballT;
  const ballX = bx + 6 + Math.round(((timeSec * 26) % (bw - 14)));
  const ballY = by + 24 + Math.round(ballTri * (bh - 34));
  pRect(ctx, ballX, ballY, 3, 3, '#ffffff');
  // Controls & coin door
  bevelRect(ctx, x + 4, y + 80, cw - 8, 15, '#1e293b', '#020617');
  pRect(ctx, x + 16, y + 84, 14, 4, '#22d3ee'); // rotary spinner
  pRect(ctx, x + 44, y + 84, 6, 4, '#f472b6');
  bevelRect(ctx, x + 16, y + 102, cw - 32, 22, '#0f172a', '#475569');

  // --- RIGHT CABINET: Space Invaders / Galaga (Indigo/Cyan) ---
  const rx = x + cw + 6;
  drawFloorReflection(ctx, rx + 4, y + h - 4, cw - 8, 14, '#38bdf8', 0.24);
  bevelRect(ctx, rx, y, cw, h, '#1e1b4b', '#09071a');
  pRect(ctx, rx + cw - 4, y + 8, 2, h - 14, '#38bdf8');
  bevelRect(ctx, rx + 6, y + 5, cw - 12, 16, '#0284c7', '#082f49');
  pRect(ctx, rx + 9, y + 8, cw - 18, 10, '#020617');
  pRect(ctx, rx + 15, y + 11, 38, 4, '#38bdf8');

  const gx = rx + 8;
  const gy = y + 26;
  bevelRect(ctx, gx - 2, gy - 2, bw + 4, bh + 4, '#0f172a', '#020617');
  pRect(ctx, gx, gy, bw, bh, '#020617');
  // Marching pixel invaders (2-frame step)
  const stepX = Math.round(Math.sin(timeSec * 2.4) * 5);
  const frame2 = Math.floor(timeSec * 3.5) % 2;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const ix = gx + 7 + col * 10 + stepX;
      const iy = gy + 6 + row * 11;
      const ic = row === 0 ? '#a855f7' : '#4ade80';
      pRect(ctx, ix + 1, iy, 5, 4, ic);
      pRect(ctx, ix, iy + (frame2 ? 2 : 1), 7, 2, ic);
      pRect(ctx, ix + 2, iy + 1, 1, 1, '#020617');
      pRect(ctx, ix + 4, iy + 1, 1, 1, '#020617');
    }
  }
  // Player starfighter & rising laser bolt
  const shipX = gx + Math.floor(bw / 2) + Math.round(Math.cos(timeSec * 2.1) * 14);
  pRect(ctx, shipX - 4, gy + bh - 8, 9, 4, '#e0f2fe');
  pRect(ctx, shipX - 1, gy + bh - 11, 3, 3, '#38bdf8');
  const laserY = gy + bh - 14 - Math.round(((timeSec * 44) % 30));
  pRect(ctx, shipX, laserY, 2, 5, '#fef08a');
  // Controls & coin door
  bevelRect(ctx, rx + 4, y + 80, cw - 8, 15, '#1e293b', '#020617');
  pRect(ctx, rx + 14, y + 78, 6, 6, '#38bdf8');
  pRect(ctx, rx + 40, y + 84, 6, 4, '#ef4444');
  pRect(ctx, rx + 49, y + 84, 6, 4, '#facc15');
  bevelRect(ctx, rx + 16, y + 102, cw - 32, 22, '#0f172a', '#475569');
}

function drawHubKioskStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const cx = x + w / 2;
  const pulse = 0.7 + 0.3 * Math.sin(timeSec * 4.2);

  // Rainbow-gold hero reflection on carpet
  drawFloorReflection(ctx, x - 4, y + h - 4, w + 8, 18, '#facc15', 0.28 * pulse);
  drawFloorReflection(ctx, x + 12, y + h - 2, w - 24, 12, '#38bdf8', 0.24 * pulse);

  // Crown LED arch topper
  bevelRect(ctx, x + 12, y, w - 24, 16, '#f59e0b', '#3b1506');
  for (let i = 0; i < 6; i++) {
    const col = HUB_CROWN_COLS[(i + Math.floor(timeSec * 5)) % HUB_CROWN_COLS.length]!;
    pRect(ctx, x + 18 + i * 14, y + 5, 8, 6, col);
    pRect(ctx, x + 20 + i * 14, y + 6, 4, 2, '#ffffff', 0.8);
  }

  // Main golden-edged royal indigo kiosk chassis
  bevelRect(ctx, x, y + 14, w, h - 14, '#312e81', '#0f0c29');
  pRect(ctx, x + 3, y + 17, 3, h - 20, '#facc15');
  pRect(ctx, x + w - 6, y + 17, 3, h - 20, '#facc15');

  // Wide glowing 29-Game Catalog Monitor
  const sx = x + 12;
  const sy = y + 24;
  const sw = w - 24;
  const sh = 56;
  bevelRect(ctx, sx - 2, sy - 2, sw + 4, sh + 4, '#f59e0b', '#1e1b4b');
  pRect(ctx, sx, sy, sw, sh, '#090d24');
  // Animated grid of tiny colorful pixel game tiles
  const activeTile = Math.floor(timeSec * 3.2) % 8;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const idx = r * 4 + c;
      const tx = sx + 6 + c * 21;
      const ty = sy + 20 + r * 16;
      const isLit = idx === activeTile;
      const tileCol = HUB_TILE_COLS[idx % HUB_TILE_COLS.length]!;
      pRect(ctx, tx, ty, 17, 12, isLit ? '#ffffff' : tileCol, isLit ? 0.95 : 0.72);
      pRect(ctx, tx + 2, ty + 2, 13, 8, '#0f172a');
      pRect(ctx, tx + 4, ty + 4, 9, 4, tileCol);
    }
  }
  ctx.save();
  try {
  ctx.font = '900 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047';
  ctx.fillText(`${EDITION.hasStudyFeatures ? 29 : 25} GAMES HUB`, Math.round(cx), Math.round(sy + 13));
  } finally {
    ctx.restore();
  }

  // Sloped twin-joystick console & honey-coin dispenser
  bevelRect(ctx, x + 6, y + 86, w - 12, 18, '#1e293b', '#020617');
  pRect(ctx, x + 22, y + 83, 7, 6, '#f43f5e');
  pRect(ctx, x + 25, y + 89, 2, 6, '#e2e8f0');
  pRect(ctx, x + w - 29, y + 83, 7, 6, '#38bdf8');
  pRect(ctx, x + w - 26, y + 89, 2, 6, '#e2e8f0');
  pRect(ctx, cx - 10, y + 91, 20, 7, '#facc15');
  pRect(ctx, cx - 7, y + 93, 14, 3, '#78350f');

  // Illuminated honey-token slot & plush paw logo on front panel
  bevelRect(ctx, x + 22, y + 110, w - 44, 28, '#1e1b4b', '#6366f1');
  pRect(ctx, cx - 14, y + 116, 28, 16, '#0f172a');
  pRect(ctx, cx - 8, y + 120, 16, 8, '#f59e0b', 0.75 + 0.25 * pulse);
  pRect(ctx, cx - 4, y + 122, 8, 4, '#fef08a');
}

function drawTwinTetrisSnakeStation(
  ctx: CanvasRenderingContext2D,
  st: ArcadeStationDef,
  timeSec: number
): void {
  const { x, y, h } = st;
  const cw = 68;
  const bw = cw - 16;
  const bh = 50;

  // --- LEFT CABINET: Tetris (Violet) ---
  drawFloorReflection(ctx, x + 4, y + h - 4, cw - 8, 14, '#a78bfa', 0.24);
  bevelRect(ctx, x, y, cw, h, '#4c1d95', '#170730');
  pRect(ctx, x + 2, y + 8, 2, h - 14, '#c084fc');
  bevelRect(ctx, x + 6, y + 5, cw - 12, 16, '#7c3aed', '#1e0b3b');
  pRect(ctx, x + 12, y + 10, 8, 6, '#22d3ee');
  pRect(ctx, x + 22, y + 10, 12, 6, '#facc15');
  pRect(ctx, x + 36, y + 10, 8, 6, '#f472b6');
  pRect(ctx, x + 46, y + 10, 10, 6, '#4ade80');

  const tx = x + 8;
  const ty = y + 26;
  bevelRect(ctx, tx - 2, ty - 2, bw + 4, bh + 4, '#0f172a', '#020617');
  pRect(ctx, tx, ty, bw, bh, '#09061a');
  // Bottom stacked tetromino blocks
  for (let c = 0; c < 6; c++) {
    pRect(ctx, tx + 2 + c * 8, ty + bh - 8, 7, 6, TETRIS_STACK_COLS[c]!);
    if (c !== 3) pRect(ctx, tx + 2 + c * 8, ty + bh - 15, 7, 6, TETRIS_STACK_COLS[(c + 2) % 6]!);
  }
  // Animated falling T-piece
  const dropY = ty + 3 + Math.round(((timeSec * 16) % 24));
  pRect(ctx, tx + 18, dropY, 21, 6, '#22d3ee');
  pRect(ctx, tx + 25, dropY + 6, 7, 6, '#22d3ee');
  bevelRect(ctx, x + 4, y + 80, cw - 8, 15, '#1e293b', '#020617');
  pRect(ctx, x + 14, y + 78, 6, 6, '#c084fc');
  pRect(ctx, x + 42, y + 84, 6, 4, '#22d3ee');
  pRect(ctx, x + 51, y + 84, 6, 4, '#facc15');
  bevelRect(ctx, x + 16, y + 102, cw - 32, 22, '#0f172a', '#475569');

  // --- RIGHT CABINET: Neon Snake (Emerald) ---
  const rx = x + cw + 6;
  drawFloorReflection(ctx, rx + 4, y + h - 4, cw - 8, 14, '#34d399', 0.24);
  bevelRect(ctx, rx, y, cw, h, '#065f46', '#022c22');
  pRect(ctx, rx + cw - 4, y + 8, 2, h - 14, '#34d399');
  bevelRect(ctx, rx + 6, y + 5, cw - 12, 16, '#10b981', '#022c22');
  pRect(ctx, rx + 11, y + 9, cw - 22, 8, '#022c22');
  pRect(ctx, rx + 14, y + 11, 36, 4, '#34d399');

  const nx = rx + 8;
  const ny = y + 26;
  bevelRect(ctx, nx - 2, ny - 2, bw + 4, bh + 4, '#0f172a', '#020617');
  pRect(ctx, nx, ny, bw, bh, '#031510');
  // Slithering neon green snake path
  const safeTimeSec = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
  const phase = Math.floor(safeTimeSec * 6);
  for (let s = 0; s < 6; s++) {
    const idx = (((phase + s) % SNAKE_PATH_PTS.length) + SNAKE_PATH_PTS.length) % SNAKE_PATH_PTS.length;
    const pt = SNAKE_PATH_PTS[idx];
    if (!pt) continue;
    pRect(ctx, nx + pt[0], ny + pt[1], 5, 5, s === 5 ? '#a7f3d0' : '#22c55e');
  }
  // Twinkling ruby apple
  const appleBlink = Math.floor(safeTimeSec * 5) % 2 === 0;
  pRect(ctx, nx + 24, ny + 38, 6, 6, appleBlink ? '#f43f5e' : '#fb7185');
  pRect(ctx, nx + 26, ny + 36, 2, 2, '#4ade80');
  bevelRect(ctx, rx + 4, y + 80, cw - 8, 15, '#1e293b', '#020617');
  pRect(ctx, rx + 14, y + 78, 6, 6, '#34d399');
  pRect(ctx, rx + 42, y + 84, 6, 4, '#4ade80');
  pRect(ctx, rx + 51, y + 84, 6, 4, '#f43f5e');
  bevelRect(ctx, rx + 16, y + 102, cw - 32, 22, '#0f172a', '#475569');
}

function drawTwinWhackBubbleStation(
  ctx: CanvasRenderingContext2D,
  st: ArcadeStationDef,
  timeSec: number
): void {
  const { x, y, h } = st;
  const cw = 70;

  // --- LEFT CABINET: Whack-a-Mole (Warm Amber Carnival) ---
  drawFloorReflection(ctx, x + 4, y + h - 4, cw - 8, 14, '#fb923c', 0.24);
  bevelRect(ctx, x, y + 8, cw, h - 8, '#b45309', '#3b1506');
  // Red-gold carnival canopy header
  for (let i = 0; i < 7; i++) {
    pRect(ctx, x + i * 10, y, 10, 14, i % 2 === 0 ? '#ef4444' : '#fef08a');
  }
  pRect(ctx, x, y + 14, cw, 2, '#451a03');
  // Scoreboard backplate
  bevelRect(ctx, x + 6, y + 18, cw - 12, 24, '#451a03', '#1c0c04');
  pRect(ctx, x + 10, y + 22, cw - 20, 16, '#140804');
  ctx.save();
  try {
  ctx.font = '900 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('WHACK!', Math.round(x + cw / 2), Math.round(y + 33));
  } finally {
    ctx.restore();
  }

  // Sloped emerald meadow whack deck with 3 holes + popping pixel fox-mole!
  bevelRect(ctx, x + 4, y + 48, cw - 8, 42, '#15803d', '#14532d');
  const activeHole = Math.floor(timeSec * 2.2) % 3;
  const popProgress = Math.sin(((timeSec * 2.2) % 1) * Math.PI);
  for (let i = 0; i < WHACK_HOLE_OFFSETS.length; i++) {
    const hole = WHACK_HOLE_OFFSETS[i]!;
    const hx = x + hole[0];
    const hy = y + hole[1];
    pRect(ctx, hx, hy + 6, 12, 6, '#1c1917');
    if (i === activeHole) {
      const rise = Math.round(popProgress * 10);
      pRect(ctx, hx + 1, hy + 6 - rise, 10, rise + 2, '#f97316');
      pRect(ctx, hx + 1, hy + 3 - rise, 3, 3, '#ea580c'); // fox ears
      pRect(ctx, hx + 8, hy + 3 - rise, 3, 3, '#ea580c');
      pRect(ctx, hx + 3, hy + 7 - rise, 2, 2, '#0f172a'); // eyes
      pRect(ctx, hx + 7, hy + 7 - rise, 2, 2, '#0f172a');
    }
  }
  // Hanging toy hammer on side hook
  pRect(ctx, x + cw - 11, y + 92, 3, 18, '#fef08a');
  pRect(ctx, x + cw - 16, y + 108, 12, 8, '#ef4444');
  bevelRect(ctx, x + 12, y + 96, 36, 26, '#78350f', '#291002');

  // --- RIGHT CABINET: Bubble Shooter (Pastel Sakura/Sky) ---
  const rx = x + cw + 6;
  drawFloorReflection(ctx, rx + 4, y + h - 4, cw - 8, 14, '#f472b6', 0.24);
  bevelRect(ctx, rx, y, cw, h, '#be185d', '#3b0724');
  pRect(ctx, rx + cw - 4, y + 8, 2, h - 14, '#7dd3fc');
  bevelRect(ctx, rx + 6, y + 5, cw - 12, 16, '#38bdf8', '#0c4a6e');
  pRect(ctx, rx + 10, y + 9, cw - 20, 8, '#fdf2f8');
  pRect(ctx, rx + 14, y + 11, 6, 4, '#f472b6');
  pRect(ctx, rx + 24, y + 11, 6, 4, '#facc15');
  pRect(ctx, rx + 34, y + 11, 6, 4, '#38bdf8');
  pRect(ctx, rx + 44, y + 11, 6, 4, '#4ade80');

  const bx = rx + 8;
  const by = y + 26;
  const bw = cw - 16;
  const bh = 50;
  bevelRect(ctx, bx - 2, by - 2, bw + 4, bh + 4, '#1e1b4b', '#09071a');
  pRect(ctx, bx, by, bw, bh, '#0f172a');
  // Clustered hexagon starlight bubbles
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const ox = bx + 4 + col * 9 + (row % 2) * 4;
      const oy = by + 4 + row * 7;
      if (ox + 6 > bx + bw) continue;
      pRect(ctx, ox, oy, 7, 6, BUBBLE_CLUSTER_COLS[(row * 2 + col) % BUBBLE_CLUSTER_COLS.length]!);
      pRect(ctx, ox + 1, oy + 1, 2, 2, '#ffffff', 0.85);
    }
  }
  // Flying pearl bubble from bottom cannon
  const shotT = (timeSec * 0.9) % 1;
  const shotX = bx + bw / 2 + Math.sin(timeSec * 2) * 10 * shotT;
  const shotY = by + bh - 10 - shotT * 24;
  pRect(ctx, shotX - 3, shotY - 3, 6, 6, '#f472b6');
  pRect(ctx, shotX - 2, shotY - 2, 2, 2, '#ffffff');
  // Cannon base
  pRect(ctx, bx + bw / 2 - 6, by + bh - 7, 12, 6, '#e2e8f0');
  bevelRect(ctx, rx + 4, y + 80, cw - 8, 15, '#1e293b', '#020617');
  pRect(ctx, rx + 26, y + 84, 16, 5, '#f472b6');
  bevelRect(ctx, rx + 16, y + 102, cw - 32, 22, '#0f172a', '#475569');
}

function drawRhythmStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const beat = Math.abs(Math.sin(timeSec * Math.PI * 3.7)); // thumping 112 BPM beat

  // Floor neon dance pad glow
  drawFloorReflection(ctx, x - 4, y + h - 22, w + 8, 28, '#ec4899', 0.25 + 0.12 * beat);

  // Tall stereo cabinet body
  bevelRect(ctx, x + 6, y, w - 12, h - 24, '#1e1b4b', '#09071a');
  // Side pulsing bass speaker towers
  bevelRect(ctx, x, y + 16, 18, 86, '#0f172a', '#ec4899');
  bevelRect(ctx, x + w - 18, y + 16, 18, 86, '#0f172a', '#22d3ee');
  const coneR = beat > 0.65 ? 5 : 4;
  for (let i = 0; i < RHYTHM_SPEAKER_Y_OFFSETS.length; i++) {
    const sy = y + RHYTHM_SPEAKER_Y_OFFSETS[i]!;
    pEllipse(ctx, x + 9, sy, coneR + 1, coneR + 1, '#ec4899', 0.85);
    pEllipse(ctx, x + 9, sy, coneR - 1, coneR - 1, '#1e1b4b');
    pEllipse(ctx, x + w - 9, sy, coneR + 1, coneR + 1, '#22d3ee', 0.85);
    pEllipse(ctx, x + w - 9, sy, coneR - 1, coneR - 1, '#1e1b4b');
  }

  // Top marquee header
  bevelRect(ctx, x + 16, y + 4, w - 32, 16, '#db2777', '#3b0724');
  ctx.save();
  try {
  ctx.font = '900 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.fillText('BEAT FURRY', Math.round(x + w / 2), Math.round(y + 15));
  } finally {
    ctx.restore();
  }

  // 4-lane vertical falling rhythm note screen
  const sx = x + 22;
  const sy = y + 24;
  const sw = w - 44;
  const sh = 62;
  pRect(ctx, sx, sy, sw, sh, '#050816');
  const laneW = Math.floor(sw / 4);
  for (let l = 0; l < 4; l++) {
    const lx = sx + l * laneW;
    const laneCol = RHYTHM_LANE_COLS[l]!;
    pRect(ctx, lx, sy, 1, sh, '#1e293b');
    // Receptor bar near bottom
    pRect(ctx, lx + 2, sy + sh - 10, laneW - 3, 5, laneCol, 0.45);
    // Falling notes
    for (let n = 0; n < 2; n++) {
      const ny = sy + Math.round(((timeSec * 42 + l * 19 + n * 31) % (sh - 10)));
      pRect(ctx, lx + 2, ny, laneW - 3, 5, laneCol);
      pRect(ctx, lx + 3, ny + 1, laneW - 5, 2, '#ffffff', 0.85);
    }
  }

  // Illuminated 4-arrow metal dance pad extending onto carpet!
  const py = y + h - 24;
  bevelRect(ctx, x + 4, py, w - 8, 24, '#334155', '#0f172a');
  const activePad = Math.floor(timeSec * 4) % 4;
  for (let i = 0; i < RHYTHM_PAD_OFFSETS.length; i++) {
    const pad = RHYTHM_PAD_OFFSETS[i]!;
    const px = x + pad[0];
    const ppy = py + pad[1];
    const col = pad[2];
    const lit = i === activePad;
    pRect(ctx, px, ppy, 16, 10, lit ? col : shadeHex(col, -0.55));
    if (lit) pRect(ctx, px + 3, ppy + 2, 10, 6, '#ffffff', 0.75);
  }
}

function drawArcheryStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  drawFloorReflection(ctx, x + 8, y + h - 4, w - 16, 14, '#84cc16', 0.2);

  // Warm forest-timber booth frame with leafy pixel canopy
  bevelRect(ctx, x + 2, y + 6, w - 4, h - 6, '#6b3e1f', '#231107');
  pRect(ctx, x + 8, y + 18, w - 16, 72, '#143220');
  // Green canopy trim on top
  for (let gx = x; gx < x + w - 4; gx += 12) {
    pRect(ctx, gx, y + 2, 10, 10, gx % 24 === 0 ? '#22c55e' : '#16a34a');
    pRect(ctx, gx + 2, y + 3, 4, 3, '#86efac');
  }

  // Concentric red-white-gold pixel bullseye target!
  const tcx = x + w / 2 + 8;
  const tcy = y + 52;
  pEllipse(ctx, tcx, tcy, 22, 22, '#f8fafc');
  pEllipse(ctx, tcx, tcy, 17, 17, '#ef4444');
  pEllipse(ctx, tcx, tcy, 12, 12, '#f8fafc');
  pEllipse(ctx, tcx, tcy, 7, 7, '#ef4444');
  pEllipse(ctx, tcx, tcy, 3, 3, '#facc15');

  // Animated feathered arrow hitting target
  const shot = (timeSec * 0.8) % 1;
  if (shot < 0.35) {
    const prog = shot / 0.35;
    const ax = x + 14 + prog * (tcx - x - 14);
    const ay = y + 76 - prog * (y + 76 - tcy);
    pLine(ctx, ax - 10, ay + 6, ax, ay, '#fef08a', 2);
  } else {
    // Embedded arrow quivering in bullseye + gold hit sparkle
    const vib = shot < 0.55 ? Math.round(Math.sin(timeSec * 60) * 1) : 0;
    pLine(ctx, tcx, tcy, tcx - 14, tcy + 8 + vib, '#fde047', 2);
    pRect(ctx, tcx - 16, tcy + 7 + vib, 4, 4, '#ef4444');
    if (shot < 0.55) {
      pSparkle4(ctx, tcx, tcy, 5, '#fde047', '#ffffff', 1 - (shot - 0.35) / 0.2);
    }
  }

  // Miniature wooden bow rack on the left counter
  bevelRect(ctx, x + 6, y + 92, w - 12, 12, '#8b5a2b', '#2b1408');
  pLine(ctx, x + 15, y + 40, x + 11, y + 60, '#d97706', 2);
  pLine(ctx, x + 11, y + 60, x + 15, y + 80, '#d97706', 2);
  pLine(ctx, x + 15, y + 40, x + 15, y + 80, '#e2e8f0', 1);
  // Quiver full of feathered arrows
  bevelRect(ctx, x + 14, y + 106, 16, 24, '#78350f', '#291002');
  pRect(ctx, x + 16, y + 101, 2, 6, '#ef4444');
  pRect(ctx, x + 21, y + 100, 2, 7, '#38bdf8');
  pRect(ctx, x + 26, y + 102, 2, 5, '#facc15');
}

function drawDorm404Station(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const flicker = Math.sin(timeSec * 19) * Math.sin(timeSec * 7.3) > -0.65 ? 1 : 0.25;
  const pulse = 0.6 + 0.4 * Math.sin(timeSec * 3.1);

  // Eerie violet & crimson light leaking onto the floor
  drawFloorReflection(ctx, x + 4, y + h - 4, w - 8, 18, '#a855f7', 0.3 * pulse);
  drawFloorReflection(ctx, x + 14, y + h - 2, w - 28, 10, '#f43f5e', 0.28 * pulse);

  // Heavy obsidian iron doorframe
  bevelRect(ctx, x + 4, y + 8, w - 8, h - 8, '#1e1b4b', '#090414');
  // Iron-bolted dark steel security door slab
  bevelRect(ctx, x + 12, y + 16, w - 24, h - 18, '#1e293b', '#020617');
  pRect(ctx, x + 16, y + 20, w - 32, h - 26, '#14192b');
  // Steel reinforcement bars & bolts
  for (let i = 0; i < DORM_BAR_Y_OFFSETS.length; i++) {
    const by = y + DORM_BAR_Y_OFFSETS[i]!;
    pRect(ctx, x + 14, by, w - 28, 6, '#334155');
    pRect(ctx, x + 16, by + 2, 2, 2, '#94a3b8');
    pRect(ctx, x + w - 18, by + 2, 2, 2, '#94a3b8');
  }
  // Peephole with eerie glowing red eye glint
  pRect(ctx, x + w / 2 - 4, y + 54, 8, 8, '#020617');
  pRect(ctx, x + w / 2 - 2, y + 56, 4, 4, '#f43f5e', 0.45 + 0.55 * pulse);

  // Flickering yellow 404 metal plaque above door
  bevelRect(ctx, x + 22, y + 2, w - 44, 18, '#451a03', '#facc15');
  pRect(ctx, x + 25, y + 5, w - 50, 12, '#1c1008');
  ctx.save();
  try {
  ctx.font = '900 11px monospace';
  ctx.textAlign = 'center';
  ctx.globalAlpha = flicker;
  ctx.fillStyle = '#fef08a';
  ctx.fillText('404', Math.round(x + w / 2), Math.round(y + 15));
  } finally {
    ctx.restore();
  }

  // Heavy padlock & handle
  pRect(ctx, x + 20, y + 96, 8, 12, '#f59e0b');
  pRect(ctx, x + 22, y + 100, 4, 6, '#78350f');

  // Sweeping pale flashlight beam across the 404 door (pure crisp pixel triangles/rects)
  const sweep = Math.sin(timeSec * 1.4) * 24;
  for (let row = 0; row < 48; row += 4) {
    const spread = 8 + row * 0.55;
    const bx = x + w / 2 + sweep * (row / 48) - spread / 2;
    pRect(ctx, bx, y + 36 + row * 2, spread, 4, '#fef9c3', 0.11 * flicker);
  }
}

// ============================================================================
// Hand-Sculpted Miniature Stations — Tier B (Central Floor Islands)
// ============================================================================

function drawRacerCockpitStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const crtFlicker = 0.84 + 0.16 * Math.sin(timeSec * 5.6 + 0.7);
  // Floor contact shadow & crimson-sunset floor reflection bands
  pEllipse(ctx, x + w / 2, y + h - 8, w / 2 - 4, 16, '#090616', 0.55);
  drawFloorReflection(ctx, x + 18, y + h - 10, w - 36, 16, '#ef4444', 0.25, crtFlicker);

  // Twin rear spoiler wing on left/rear of cockpit
  bevelRect(ctx, x + 8, y + 22, 16, 48, '#b91c1c', '#3b0707');
  pRect(ctx, x + 10, y + 26, 4, 40, '#fca5a5', 0.5);
  bevelRect(ctx, x + 4, y + 16, 26, 10, '#dc2626', '#3b0707');

  // Sculpted crimson racing chassis body
  bevelRect(ctx, x + 16, y + 58, w - 28, 54, '#dc2626', '#450a0a');
  pRect(ctx, x + 22, y + 62, w - 42, 6, '#f87171'); // glossy top specular ridge
  // Checkered racing stripe along side flank
  for (let i = 0; i < 12; i++) {
    pRect(ctx, x + 24 + i * 12, y + 92, 6, 6, i % 2 === 0 ? '#ffffff' : '#0f172a');
    pRect(ctx, x + 30 + i * 12, y + 98, 6, 6, i % 2 === 0 ? '#0f172a' : '#ffffff');
  }
  // Rear wheel & front fender accent
  pEllipse(ctx, x + 48, y + 112, 16, 10, '#1e293b');
  pEllipse(ctx, x + 48, y + 112, 8, 5, '#94a3b8');
  pEllipse(ctx, x + w - 42, y + 112, 16, 10, '#1e293b');
  pEllipse(ctx, x + w - 42, y + 112, 8, 5, '#94a3b8');

  // Sculpted crimson & charcoal bucket racing seat + headrest
  bevelRect(ctx, x + 28, y + 24, 34, 52, '#1e293b', '#020617');
  pRect(ctx, x + 32, y + 28, 22, 42, '#ef4444');
  pRect(ctx, x + 35, y + 32, 16, 10, '#facc15', 0.8); // racing harness accent
  bevelRect(ctx, x + 44, y + 66, 36, 16, '#334155', '#020617');

  // Steering wheel & red gear shifter
  pLine(ctx, x + 86, y + 50, x + 98, y + 64, '#94a3b8', 3);
  pEllipse(ctx, x + 86, y + 48, 9, 12, '#0f172a');
  pEllipse(ctx, x + 86, y + 48, 5, 7, '#475569');
  pRect(ctx, x + 76, y + 62, 3, 10, '#cbd5e1');
  pRect(ctx, x + 74, y + 58, 7, 5, '#ef4444');

  // Front OutRun CRT Hood & Live Scrolling Sunset Pixel Highway!
  bevelRect(ctx, x + 102, y + 8, 82, 74, '#991b1b', '#2b0606');
  bevelRect(ctx, x + 106, y + 12, 74, 14, '#f59e0b', '#451a03');
  ctx.save();
  try {
  ctx.font = '900 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1e1b4b';
  ctx.fillText('OUTRUN GT', Math.round(x + 143), Math.round(y + 22));
  } finally {
    ctx.restore();
  }

  const sx = x + 108;
  const sy = y + 30;
  const sw = 70;
  const sh = 46;
  // Sunset horizon sky bands
  pRect(ctx, sx, sy, sw, 10, '#4c1d95');
  pRect(ctx, sx, sy + 10, sw, 8, '#db2777');
  pRect(ctx, sx, sy + 18, sw, 6, '#fb923c');
  // Retro striped sun disc
  pEllipse(ctx, sx + sw / 2, sy + 19, 10, 8, '#fde047');
  pRect(ctx, sx + sw / 2 - 10, sy + 20, 20, 1, '#fb923c');
  // Ground & perspective scrolling highway
  pRect(ctx, sx, sy + 24, sw, 22, '#065f46');
  const curve = Math.sin(timeSec * 1.8) * 10;
  const stripePhase = Math.floor(timeSec * 12);
  for (let row = 0; row < 22; row += 2) {
    const t = row / 22;
    const roadW = 10 + t * 44;
    const cx = sx + sw / 2 + curve * (1 - t) * (1 - t);
    pRect(ctx, cx - roadW / 2 - 3, sy + 24 + row, roadW + 6, 2, (row / 2 + stripePhase) % 2 === 0 ? '#ef4444' : '#ffffff');
    pRect(ctx, cx - roadW / 2, sy + 24 + row, roadW, 2, '#334155');
    if ((Math.floor(row / 3) + stripePhase) % 2 === 0) {
      pRect(ctx, cx - 1, sy + 24 + row, 2, 2, '#fef08a');
    }
  }
  // Tiny red sports car rear on highway
  pRect(ctx, sx + sw / 2 - 6, sy + 37, 12, 6, '#ef4444');
  pRect(ctx, sx + sw / 2 - 4, sy + 35, 8, 3, '#bae6fd');
  pRect(ctx, sx + sw / 2 - 5, sy + 39, 3, 2, '#fde047');
  pRect(ctx, sx + sw / 2 + 2, sy + 39, 3, 2, '#fde047');
}

function drawSkyRunner3DStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const cx = x + w / 2;
  const pulse = 0.72 + 0.28 * Math.sin(timeSec * 3.6);

  // Holographic cyan platform reflection
  pEllipse(ctx, cx, y + h - 10, 74, 20, '#090720', 0.55);
  drawFloorReflection(ctx, x + 16, y + h - 14, w - 32, 18, '#22d3ee', 0.3 * pulse);

  // Brushed-titanium octagonal holo-deck base
  pEllipse(ctx, cx, y + h - 18, 70, 22, '#334155');
  pEllipse(ctx, cx, y + h - 22, 68, 20, '#475569');
  pEllipse(ctx, cx, y + h - 22, 56, 15, '#0f172a');
  pEllipse(ctx, cx, y + h - 22, 50, 12, '#22d3ee', 0.35 + 0.25 * pulse);

  // Towering glowing cyan-violet Holographic Sci-Fi Ring Arch!
  const rcy = y + 62;
  for (let deg = 0; deg < 360; deg += 4) {
    const rad = (deg * Math.PI) / 180;
    const px = cx + Math.cos(rad) * 58;
    const py = rcy + Math.sin(rad) * 52;
    if (py > y + h - 24) continue;
    const isOuter = deg % 16 === 0;
    pRect(ctx, px - 3, py - 3, 6, 6, '#1e1b4b');
    pRect(ctx, px - 2, py - 2, 4, 4, isOuter ? '#e879f9' : '#22d3ee');
    if (deg % 24 === 0) pRect(ctx, px - 1, py - 1, 2, 2, '#ffffff');
  }

  // Translucent cyan holographic projection curtain inside ring
  pEllipse(ctx, cx, rcy + 4, 44, 38, '#0ea5e9', 0.16);
  // Floating pixel clouds drifting inside holo-ring
  const c1x = cx - 26 + Math.round(Math.sin(timeSec * 1.3) * 10);
  pRect(ctx, c1x, rcy - 20, 22, 6, '#e0f2fe', 0.9);
  pRect(ctx, c1x + 4, rcy - 24, 14, 5, '#ffffff', 0.95);
  const c2x = cx + 8 + Math.round(Math.cos(timeSec * 1.1) * 10);
  pRect(ctx, c2x, rcy - 8, 20, 5, '#bae6fd', 0.85);
  pRect(ctx, c2x + 4, rcy - 12, 11, 4, '#ffffff', 0.9);

  // Bobbing Neon Hoverboard suspended in mid-air!
  const bob = Math.round(Math.sin(timeSec * 3.8) * 5);
  const hy = rcy + 16 + bob;
  // Energy thruster glow under hoverboard
  pEllipse(ctx, cx, hy + 10, 20, 4, '#22d3ee', 0.45 * pulse);
  // Hoverboard deck (sleek angled cyan/magenta/gold)
  bevelRect(ctx, cx - 26, hy, 52, 9, '#0284c7', '#082f49');
  pRect(ctx, cx - 22, hy + 2, 44, 3, '#67e8f9');
  pRect(ctx, cx - 10, hy + 1, 20, 5, '#ec4899');
  pRect(ctx, cx - 4, hy + 2, 8, 3, '#fef08a');

  // Floating 3D holographic sparkles
  for (let i = 0; i < 6; i++) {
    const a = timeSec * 1.8 + i * 1.05;
    const sx = cx + Math.cos(a) * 38;
    const sy = rcy + Math.sin(a * 1.4) * 26;
    pSparkle4(ctx, sx, sy, 3, i % 2 === 0 ? '#67e8f9' : '#f0abfc', '#ffffff', 0.9);
  }
}

function drawPinballStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const pulse = 0.65 + 0.35 * Math.sin(timeSec * 5.2);

  pEllipse(ctx, x + w / 2, y + h - 6, w / 2 - 8, 12, '#090616', 0.5);
  drawFloorReflection(ctx, x + 16, y + h - 10, w - 32, 16, '#38bdf8', 0.26 * pulse);

  // 4 chrome tubular legs
  pRect(ctx, x + 20, y + 86, 5, 42, '#94a3b8');
  pRect(ctx, x + 22, y + 86, 2, 42, '#f8fafc');
  pRect(ctx, x + w - 25, y + 86, 5, 42, '#94a3b8');
  pRect(ctx, x + w - 23, y + 86, 2, 42, '#f8fafc');
  pRect(ctx, x + 36, y + 72, 4, 44, '#64748b');
  pRect(ctx, x + w - 40, y + 72, 4, 44, '#64748b');

  // Tall backlit Pinball Backbox
  bevelRect(ctx, x + 16, y, w - 32, 42, '#312e81', '#09071a');
  pRect(ctx, x + 22, y + 5, w - 44, 30, '#1e1b4b');
  // Neon stars & score inside backbox
  pRect(ctx, x + 26, y + 9, w - 52, 10, '#020617');
  ctx.save();
  try {
  ctx.font = '900 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#67e8f9';
  ctx.fillText('STAR PINBALL', Math.round(x + w / 2), Math.round(y + 17));
  ctx.fillStyle = '#fde047';
  ctx.fillText('884,200', Math.round(x + w / 2), Math.round(y + 30));
  } finally {
    ctx.restore();
  }

  // Slanted Pinball Cabinet Body & Playfield Glass
  bevelRect(ctx, x + 8, y + 40, w - 16, 56, '#0c4a6e', '#082f49');
  pRect(ctx, x + 12, y + 44, w - 24, 42, '#0f172a');
  // Side cabinet lightning art trim
  pRect(ctx, x + 10, y + 88, w - 20, 6, '#38bdf8');
  pRect(ctx, x + 14, y + 90, w - 28, 2, '#f472b6');

  // Glowing cyan, gold & pink pop-bumpers on playfield
  for (let i = 0; i < PINBALL_BUMPER_OFFSETS.length; i++) {
    const b = PINBALL_BUMPER_OFFSETS[i]!;
    const bx = x + b[0];
    const by = y + b[1];
    const col = b[2];
    const lit = Math.floor(timeSec * 5 + i) % 3 === 0;
    pEllipse(ctx, bx, by, 9, 6, lit ? '#ffffff' : col);
    pEllipse(ctx, bx, by, 5, 3, col);
  }
  // Animated dual flippers near bottom of playfield
  const flipL = Math.floor(timeSec * 3.2) % 4 === 0 ? -5 : 3;
  const flipR = Math.floor(timeSec * 3.2 + 2) % 4 === 0 ? -5 : 3;
  pLine(ctx, x + 48, y + 76, x + 76, y + 79 + flipL, '#facc15', 3);
  pLine(ctx, x + w - 48, y + 76, x + w - 76, y + 79 + flipR, '#facc15', 3);

  // Live bouncing silver pinball + cyan spark trail!
  const bt = timeSec * 2.4;
  const ballX = x + 30 + Math.round((0.5 + 0.45 * Math.sin(bt * 1.7)) * (w - 60));
  const ballY = y + 48 + Math.round((0.5 + 0.42 * Math.cos(bt * 2.3)) * 28);
  pRect(ctx, ballX - 4, ballY - 2, 2, 2, '#38bdf8', 0.6);
  pRect(ctx, ballX - 2, ballY - 1, 5, 5, '#e2e8f0');
  pRect(ctx, ballX - 1, ballY, 2, 2, '#ffffff');

  // Plunger knob on front-right
  pRect(ctx, x + w - 18, y + 90, 8, 6, '#ef4444');
  // Diagonal crisp 1px glass reflection streaks
  pLine(ctx, x + 22, y + 46, x + 46, y + 84, '#e0f2fe', 1);
  pLine(ctx, x + 114, y + 46, x + 138, y + 84, '#bae6fd', 1);
}

function drawCardsTableStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const cx = x + w / 2;
  const cy = y + 66;
  const lampPulse = 0.85 + 0.15 * Math.sin(timeSec * 3);

  // Cozy warm pool & table contact shadow
  pEllipse(ctx, cx, y + h - 8, 76, 18, '#090616', 0.5);
  drawFloorReflection(ctx, x + 28, y + h - 12, w - 56, 14, '#10b981', 0.18);

  // Two plush oak tavern stools flanking the card table
  for (let side = 0; side < 2; side++) {
    const sx = side === 0 ? x + 14 : x + w - 14;
    pRect(ctx, sx - 6, y + 76, 3, 30, '#593318');
    pRect(ctx, sx + 3, y + 76, 3, 30, '#593318');
    pEllipse(ctx, sx, y + 74, 14, 8, '#7c2d12');
    pEllipse(ctx, sx, y + 72, 12, 6, '#dc2626');
    pEllipse(ctx, sx - 2, y + 71, 6, 3, '#f87171', 0.6);
  }

  // Carved pedestal table legs
  bevelRect(ctx, cx - 16, y + 86, 32, 30, '#593318', '#231006');
  bevelRect(ctx, cx - 34, y + 110, 68, 10, '#6b3e1f', '#231006');

  // Octagonal Mahogany Rim & Plush Emerald Baize Felt!
  pEllipse(ctx, cx, cy + 8, 76, 34, '#3b1c0c');
  pEllipse(ctx, cx, cy, 76, 34, '#78350f');
  pEllipse(ctx, cx, cy, 72, 30, '#b45309');
  pEllipse(ctx, cx, cy, 66, 26, '#065f46');
  pEllipse(ctx, cx, cy - 1, 60, 22, '#047857');
  // Gold stitched felt ring
  pEllipse(ctx, cx, cy - 1, 46, 15, '#10b981', 0.45);
  pEllipse(ctx, cx, cy - 1, 44, 13, '#047857');

  // Fanned pixel playing cards with crimson hearts & black spades
  for (let i = 0; i < CARDS_FAN_OFFSETS.length; i++) {
    const c = CARDS_FAN_OFFSETS[i]!;
    bevelRect(ctx, cx + c.dx, cy + c.dy, 11, 15, '#ffffff', '#334155');
    pRect(ctx, cx + c.dx + 3, cy + c.dy + 4, 4, 4, c.pip);
    pRect(ctx, cx + c.dx + 4, cy + c.dy + 9, 2, 2, c.pip);
  }

  // Stacked poker chip towers (red, cyan, gold)
  for (let i = 0; i < POKER_CHIP_STACKS.length; i++) {
    const s = POKER_CHIP_STACKS[i]!;
    for (let k = 0; k < s.h; k += 2) {
      pRect(ctx, cx + s.dx, cy + s.dy - k, 8, 2, k % 4 === 0 ? s.col : '#ffffff');
    }
  }

  // Warm Brass Banker's Lamp perched on top edge of table
  pRect(ctx, cx - 5, y + 26, 10, 4, '#d97706');
  pRect(ctx, cx - 1, y + 12, 3, 15, '#f59e0b');
  bevelRect(ctx, cx - 16, y + 4, 32, 11, '#10b981', '#064e3b');
  pRect(ctx, cx - 12, y + 6, 24, 3, '#6ee7b7');
  // Warm golden pool cast across cards
  pEllipse(ctx, cx, cy - 2, 34, 14, '#fef08a', 0.16 * lampPulse);
}

function drawBoardTableStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const cx = x + w / 2;
  const cy = y + 64;

  pEllipse(ctx, cx, y + h - 8, 82, 16, '#090616', 0.5);
  drawFloorReflection(ctx, x + 22, y + h - 12, w - 44, 14, '#f59e0b', 0.18);

  // Two velvet cushioned lounge stools
  for (let side = 0; side < 2; side++) {
    const sx = side === 0 ? x + 12 : x + w - 12;
    pRect(ctx, sx - 5, y + 78, 3, 28, '#593318');
    pRect(ctx, sx + 2, y + 78, 3, 28, '#593318');
    pEllipse(ctx, sx, y + 75, 12, 7, '#4c1d95');
    pEllipse(ctx, sx, y + 73, 10, 5, '#7c3aed');
  }

  // Carved mahogany legs
  bevelRect(ctx, x + 28, y + 86, 10, 32, '#593318', '#231006');
  bevelRect(ctx, x + w - 38, y + 86, 10, 32, '#593318', '#231006');

  // Carved rectangular mahogany lounge table top
  bevelRect(ctx, x + 16, y + 36, w - 32, 56, '#7c3e1d', '#291002');
  pRect(ctx, x + 20, y + 40, w - 40, 48, '#9a5229');
  pRect(ctx, x + 22, y + 42, w - 44, 2, '#c87d4b');

  // Left: Miniature Goban / Five-in-a-Row Board with black & white stones
  bevelRect(ctx, x + 26, y + 46, 46, 36, '#eab308', '#451a03');
  for (let gx = x + 31; gx <= x + 67; gx += 6) pRect(ctx, gx, y + 50, 1, 28, '#78350f');
  for (let gy = y + 50; gy <= y + 78; gy += 6) pRect(ctx, x + 31, gy, 36, 1, '#78350f');
  // Tiny Go stones
  pRect(ctx, x + 36, y + 55, 4, 4, '#0f172a');
  pRect(ctx, x + 42, y + 61, 4, 4, '#ffffff');
  pRect(ctx, x + 48, y + 61, 4, 4, '#0f172a');
  pRect(ctx, x + 54, y + 55, 4, 4, '#ffffff');
  pRect(ctx, x + 42, y + 55, 4, 4, '#0f172a');

  // Center: Stacked Ivory & Jade Mahjong Tiles!
  for (let m = 0; m < 4; m++) {
    const mx = x + 80 + m * 10;
    bevelRect(ctx, mx, y + 48, 9, 13, '#fefce8', '#334155');
    pRect(ctx, mx + 1, y + 59, 7, 2, '#10b981'); // jade back
    pRect(ctx, mx + 3, y + 51, 3, 4, m % 2 === 0 ? '#dc2626' : '#059669');
  }
  for (let m = 0; m < 3; m++) {
    const mx = x + 85 + m * 10;
    bevelRect(ctx, mx, y + 66, 9, 13, '#fefce8', '#334155');
    pRect(ctx, mx + 1, y + 77, 7, 2, '#10b981');
    pRect(ctx, mx + 3, y + 69, 3, 4, '#2563eb');
  }

  // Right: Tiny Monopoly Houses, Hotel & Animated Tumbling Pixel Dice!
  bevelRect(ctx, x + 126, y + 46, 42, 36, '#dcfce7', '#14532d');
  // Red hotel & green houses
  pRect(ctx, x + 131, y + 52, 10, 8, '#ef4444');
  pRect(ctx, x + 133, y + 50, 6, 2, '#fca5a5');
  pRect(ctx, x + 145, y + 54, 7, 6, '#22c55e');
  pRect(ctx, x + 155, y + 54, 7, 6, '#22c55e');
  // Tiny animated glinting dice
  const dGlint = Math.floor(timeSec * 3) % 2 === 0;
  bevelRect(ctx, x + 134, y + 66, 10, 10, '#ffffff', '#334155');
  pRect(ctx, x + 136, y + 68, 2, 2, '#ef4444');
  pRect(ctx, x + 140, y + 72, 2, 2, '#ef4444');
  bevelRect(ctx, x + 148, y + 68, 10, 10, '#ffffff', '#334155');
  pRect(ctx, x + 152, y + 72, 2, 2, dGlint ? '#0f172a' : '#ef4444');

  // Warm overhead hanging tea-lounge lantern glow hint
  pEllipse(ctx, cx, cy, 42, 14, '#fef08a', 0.11);
}

// ============================================================================
// Hand-Sculpted Miniature Stations — Tier C (Lower Geek & Scholar Lounge)
// ============================================================================

function drawDemidovichDeskStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const lampPulse = 0.85 + 0.15 * Math.sin(timeSec * 2.5);

  pRect(ctx, x + 6, y + h - 8, w - 12, 12, '#090616', 0.48);

  // Dark-green Slate Chalkboard standing behind oak desk
  bevelRect(ctx, x + 22, y + 2, 178, 66, '#78350f', '#291002');
  pRect(ctx, x + 28, y + 8, 166, 54, '#133a2a');
  pRect(ctx, x + 30, y + 10, 162, 50, '#184734');

  // Crisp 1px-2px Pixel Calculus Formulas drawn directly in chalk!
  // Integral symbol ∫
  pRect(ctx, x + 44, y + 16, 4, 2, '#f8fafc');
  pRect(ctx, x + 42, y + 18, 2, 24, '#f8fafc');
  pRect(ctx, x + 38, y + 42, 4, 2, '#f8fafc');
  // Fraction & dx
  pRect(ctx, x + 52, y + 26, 22, 2, '#fde047');
  pRect(ctx, x + 55, y + 19, 14, 4, '#bae6fd');
  pRect(ctx, x + 53, y + 31, 18, 4, '#f8fafc');
  // Sigma ∑ symbol
  pRect(ctx, x + 90, y + 16, 16, 2, '#fef08a');
  pLine(ctx, x + 90, y + 18, x + 98, y + 28, '#fef08a', 2);
  pLine(ctx, x + 98, y + 28, x + 90, y + 38, '#fef08a', 2);
  pRect(ctx, x + 90, y + 38, 16, 2, '#fef08a');
  // Animated chalk writing cursor & infinity ∞
  const chalkBlink = Math.floor(timeSec * 3) % 2 === 0;
  pRect(ctx, x + 114, y + 24, 24, 2, '#e2e8f0');
  pRect(ctx, x + 114, y + 30, 18, 2, '#93c5fd');
  // Pixel ∞
  pRect(ctx, x + 148, y + 22, 8, 8, '#f472b6');
  pRect(ctx, x + 150, y + 24, 4, 4, '#184734');
  pRect(ctx, x + 156, y + 22, 8, 8, '#f472b6');
  pRect(ctx, x + 158, y + 24, 4, 4, '#184734');
  if (chalkBlink) pRect(ctx, x + 170, y + 26, 6, 2, '#ffffff');
  // Chalk tray with white & yellow chalk sticks
  bevelRect(ctx, x + 26, y + 62, 170, 6, '#92400e', '#3b1506');
  pRect(ctx, x + 46, y + 60, 12, 3, '#ffffff');
  pRect(ctx, x + 64, y + 60, 10, 3, '#fde047');
  pRect(ctx, x + 158, y + 58, 18, 5, '#451a03'); // felt eraser

  // Cozy Scholar Oak Desk Body
  bevelRect(ctx, x + 4, y + 68, w - 8, 56, '#7c4a26', '#291002');
  pRect(ctx, x + 8, y + 72, w - 16, 14, '#a16236');
  pRect(ctx, x + 10, y + 73, w - 20, 2, '#d99a64');
  // Desk drawers with brass handles
  bevelRect(ctx, x + 14, y + 90, 74, 26, '#6b3e1f', '#291002');
  pRect(ctx, x + 44, y + 100, 14, 4, '#facc15');
  bevelRect(ctx, x + w - 88, y + 90, 74, 26, '#6b3e1f', '#291002');
  pRect(ctx, x + w - 58, y + 100, 14, 4, '#facc15');
  // Center knee space shadow
  pRect(ctx, x + 94, y + 90, w - 188, 30, '#2a160c');

  // Thick Stacked Calculus Volumes (Demidovich Red/Navy/Gold Tomes!)
  bevelRect(ctx, x + 16, y + 54, 46, 10, '#991b1b', '#2b0606');
  pRect(ctx, x + 20, y + 57, 38, 2, '#fef08a');
  bevelRect(ctx, x + 20, y + 45, 42, 10, '#1e3a8a', '#0a1026');
  pRect(ctx, x + 24, y + 48, 34, 2, '#fde047');

  // Warm Brass Banker's Scholar Lamp on Right Edge of Desk
  pRect(ctx, x + 224, y + 66, 22, 6, '#d97706');
  pRect(ctx, x + 233, y + 36, 4, 30, '#f59e0b');
  bevelRect(ctx, x + 214, y + 24, 42, 16, '#15803d', '#052e16');
  pRect(ctx, x + 218, y + 27, 34, 4, '#86efac');
  // Warm golden lamp light wash over desk notebook
  pEllipse(ctx, x + 230, y + 72, 46, 16, '#fef08a', 0.2 * lampPulse);

  // Open parchment notebook & feather quill
  bevelRect(ctx, x + 116, y + 66, 54, 16, '#fffbeb', '#593318');
  pRect(ctx, x + 142, y + 68, 2, 12, '#cbd5e1');
  pLine(ctx, x + 178, y + 72, x + 190, y + 54, '#f8fafc', 2);
}

function drawLeetCodeDeskStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const cx = x + w / 2;
  const monitorFlicker = 0.85 + 0.15 * Math.sin(timeSec * 4.4 + 1.1);

  pRect(ctx, x + 6, y + h - 8, w - 12, 12, '#090616', 0.52);
  drawFloorReflection(ctx, x + 22, y + h - 10, w - 44, 14, '#38bdf8', 0.2, monitorFlicker);

  // Dark Carbon-Steel Geek Battlestation Desk
  bevelRect(ctx, x + 4, y + 68, w - 8, 56, '#1e293b', '#020617');
  pRect(ctx, x + 8, y + 71, w - 16, 14, '#334155');
  // Cyan/violet RGB desk edge underglow strip
  pRect(ctx, x + 8, y + 85, w - 16, 2, '#38bdf8');
  pRect(ctx, x + 8, y + 87, w - 16, 5, '#38bdf8', 0.16);

  // Monitor Dual Arm Stands
  pRect(ctx, x + 78, y + 54, 10, 18, '#475569');
  pRect(ctx, x + 210, y + 54, 10, 18, '#475569');

  // --- LEFT MONITOR: LeetCode Hot 100 Dark-Mode Editor with Live Scrolling Code ---
  const m1x = x + 20;
  const m1y = y + 4;
  const mw = 122;
  const mh = 56;
  bevelRect(ctx, m1x, m1y, mw, mh, '#0f172a', '#38bdf8');
  pRect(ctx, m1x + 4, m1y + 4, mw - 8, mh - 8, '#0b1020');
  // Top editor tab bar
  pRect(ctx, m1x + 4, m1y + 4, mw - 8, 8, '#1e293b');
  pRect(ctx, m1x + 8, m1y + 6, 4, 4, '#ef4444');
  pRect(ctx, m1x + 14, m1y + 6, 4, 4, '#facc15');
  pRect(ctx, m1x + 20, m1y + 6, 4, 4, '#22c55e');
  // Live scrolling syntax-colored pixel code lines
  const scrollRow = Math.floor(timeSec * 2.8);
  for (let row = 0; row < 7; row++) {
    const ry = m1y + 16 + row * 5;
    const indent = ((row + scrollRow) % 3) * 8;
    const seg1 = 14 + (((row + scrollRow) * 11) % 24);
    const seg2 = 16 + (((row + scrollRow) * 17) % 32);
    pRect(ctx, m1x + 10 + indent, ry, seg1, 3, LEETCODE_CODE_COLS[(row + scrollRow) % LEETCODE_CODE_COLS.length]!);
    pRect(ctx, m1x + 14 + indent + seg1, ry, Math.min(seg2, mw - 30 - indent - seg1), 3, '#cbd5e1', 0.78);
  }

  // --- RIGHT MONITOR: Test Cases + Glowing AC ✓ Badge ---
  const m2x = x + 156;
  bevelRect(ctx, m2x, m1y, mw, mh, '#0f172a', '#22c55e');
  pRect(ctx, m2x + 4, m1y + 4, mw - 8, mh - 8, '#0b1020');
  pRect(ctx, m2x + 4, m1y + 4, mw - 8, 8, '#1e293b');
  ctx.save();
  try {
  ctx.font = '900 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#4ade80';
  ctx.fillText('HOT 100 · AC ✓', Math.round(m2x + mw / 2), Math.round(m1y + 24));
  } finally {
    ctx.restore();
  }
  // Animated runtime benchmark bars
  const barPulse = 0.7 + 0.3 * Math.sin(timeSec * 4);
  pRect(ctx, m2x + 14, m1y + 32, 92, 6, '#1e293b');
  pRect(ctx, m2x + 14, m1y + 32, 78, 6, '#22c55e', barPulse);
  pRect(ctx, m2x + 14, m1y + 42, 92, 6, '#1e293b');
  pRect(ctx, m2x + 14, m1y + 42, 62, 6, '#38bdf8', 0.9);

  // Animated Rainbow RGB Mechanical Keyboard!
  bevelRect(ctx, cx - 54, y + 66, 86, 16, '#0f172a', '#475569');
  const rgbStep = Math.floor(timeSec * 6);
  for (let k = 0; k < 12; k++) {
    const kx = Math.round(cx - 50 + k * 6.5);
    const col = LEETCODE_RGB_COLS[(k + rgbStep) % LEETCODE_RGB_COLS.length]!;
    pRect(ctx, kx, y + 70, 5, 3, col);
    pRect(ctx, kx, y + 75, 5, 3, LEETCODE_RGB_COLS[(k + 2 + rgbStep) % LEETCODE_RGB_COLS.length]!);
  }
  // Gaming mouse on glowing pad
  bevelRect(ctx, cx + 44, y + 66, 26, 16, '#1e1b4b', '#38bdf8');
  pRect(ctx, cx + 53, y + 70, 8, 10, '#e2e8f0');
  pRect(ctx, cx + 56, y + 71, 2, 4, '#22d3ee');

  // Steaming Coffee Mug on Left Corner of Desk!
  bevelRect(ctx, x + 24, y + 64, 14, 14, '#f8fafc', '#475569');
  pRect(ctx, x + 38, y + 67, 4, 8, '#f8fafc');
  pRect(ctx, x + 26, y + 65, 10, 3, '#78350f');
  for (let s = 0; s < 3; s++) {
    const sp = (timeSec * 0.9 + s * 0.33) % 1;
    const sx = x + 28 + s * 3 + Math.round(Math.sin(sp * 6) * 2);
    const sy = y + 62 - Math.round(sp * 14);
    pRect(ctx, sx, sy, 2, 3, '#ffffff', Math.sin(sp * Math.PI) * 0.85);
  }

  // PC Tower with RGB Fans tucked on right underside
  bevelRect(ctx, x + w - 58, y + 90, 40, 30, '#0f172a', '#334155');
  pEllipse(ctx, x + w - 38, y + 100, 6, 6, '#38bdf8', 0.85);
  pEllipse(ctx, x + w - 38, y + 112, 6, 6, '#ec4899', 0.85);
}

function drawCSQuizPodiumStation(ctx: CanvasRenderingContext2D, st: ArcadeStationDef, timeSec: number): void {
  const { x, y, w, h } = st;
  const cx = x + w / 2;
  const buzzPulse = 0.65 + 0.35 * Math.sin(timeSec * 5.8);

  pRect(ctx, x + 10, y + h - 8, w - 20, 12, '#090616', 0.5);
  drawFloorReflection(ctx, x + 22, y + h - 10, w - 44, 14, '#f43f5e', 0.22 * buzzPulse);

  // Illuminated Quiz Show Lectern Body
  bevelRect(ctx, x + 16, y + 48, w - 32, 74, '#3b1f18', '#140907');
  pRect(ctx, x + 22, y + 54, w - 44, 62, '#1e1b4b');
  // Glowing cyan/rose neon trim strips on podium front
  pRect(ctx, x + 24, y + 56, w - 48, 3, '#38bdf8');
  pRect(ctx, x + 24, y + 111, w - 48, 3, '#f43f5e');

  // Front LED Quiz Scoreboard Display
  bevelRect(ctx, x + 46, y + 66, w - 92, 36, '#020617', '#6366f1');
  ctx.save();
  try {
  ctx.font = '900 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#67e8f9';
  ctx.fillText('CS QUIZ ARENA', Math.round(cx), Math.round(y + 81));
  ctx.fillStyle = '#fde047';
  ctx.fillText('100 QUESTIONS ★', Math.round(cx), Math.round(y + 95));
  } finally {
    ctx.restore();
  }

  // Slanted Walnut Podium Countertop
  bevelRect(ctx, x + 8, y + 36, w - 16, 18, '#7c4a26', '#291002');
  pRect(ctx, x + 12, y + 39, w - 24, 4, '#c87d4b');

  // Left: Stacked CS Textbooks (OS / NET / C++)
  bevelRect(ctx, x + 22, y + 26, 48, 12, '#1d4ed8', '#0f172a');
  pRect(ctx, x + 26, y + 30, 40, 2, '#bfdbfe');
  bevelRect(ctx, x + 26, y + 16, 44, 11, '#047857', '#022c22');
  pRect(ctx, x + 30, y + 20, 36, 2, '#a7f3d0');

  // Center: BIG Glowing Red Quiz Buzzer Button!
  // Base ring
  pEllipse(ctx, cx, y + 36, 24, 10, '#334155');
  pEllipse(ctx, cx, y + 34, 20, 8, '#0f172a');
  // Red dome
  pEllipse(ctx, cx, y + 27, 17, 10, '#dc2626');
  pEllipse(ctx, cx, y + 24, 14, 7, '#ef4444');
  pEllipse(ctx, cx - 4, y + 22, 6, 3, '#fecaca', 0.85);
  // Translucent pulsing buzzer aura (no shadowBlur!)
  pEllipse(ctx, cx, y + 26, 24, 14, '#f43f5e', 0.22 * buzzPulse);

  // Right: Gleaming Golden Championship Pixel Trophy Cup!
  const tx = x + w - 62;
  bevelRect(ctx, tx + 6, y + 30, 22, 8, '#451a03', '#1c0c04');
  pRect(ctx, tx + 13, y + 22, 8, 9, '#d97706');
  bevelRect(ctx, tx + 5, y + 6, 24, 18, '#facc15', '#78350f');
  pRect(ctx, tx, y + 9, 5, 10, '#f59e0b');
  pRect(ctx, tx + 29, y + 9, 5, 10, '#f59e0b');
  pRect(ctx, tx + 9, y + 9, 4, 11, '#fef9c3', 0.85);
  pSparkle4(ctx, tx + 26, y + 6, 4, '#fde047', '#ffffff', buzzPulse);
}

// ============================================================================
// Station Dispatch
// ============================================================================

function drawStationById(
  ctx: CanvasRenderingContext2D,
  st: ArcadeStationDef,
  timeSec: number,
  isHovered: boolean,
  isFeatured: boolean,
  reducedMotion: boolean
): void {
  switch (st.id) {
    case 'exit_loft':
      drawExitLoftStation(ctx, st, timeSec);
      break;
    case 'dungeon':
      drawDungeonPortalStation(ctx, st, timeSec);
      break;
    case 'pacman':
      drawPacmanStation(ctx, st, timeSec);
      break;
    case 'breakout':
      drawTwinBreakoutGalagaStation(ctx, st, timeSec);
      break;
    case 'hub_kiosk':
      drawHubKioskStation(ctx, st, timeSec);
      break;
    case 'tetris':
      drawTwinTetrisSnakeStation(ctx, st, timeSec);
      break;
    case 'whack':
      drawTwinWhackBubbleStation(ctx, st, timeSec);
      break;
    case 'rhythm':
      drawRhythmStation(ctx, st, timeSec);
      break;
    case 'archery':
      drawArcheryStation(ctx, st, timeSec);
      break;
    case 'dorm':
      drawDorm404Station(ctx, st, timeSec);
      break;
    case 'racer':
      drawRacerCockpitStation(ctx, st, timeSec);
      break;
    case 'skyrunner3d':
      drawSkyRunner3DStation(ctx, st, timeSec);
      break;
    case 'pinball':
      drawPinballStation(ctx, st, timeSec);
      break;
    case 'cards_table':
      drawCardsTableStation(ctx, st, timeSec);
      break;
    case 'board_table':
      drawBoardTableStation(ctx, st, timeSec);
      break;
    case 'demidovich':
      drawDemidovichDeskStation(ctx, st, timeSec);
      break;
    case 'leetcode100':
      drawLeetCodeDeskStation(ctx, st, timeSec);
      break;
    case 'csquiz':
      drawCSQuizPodiumStation(ctx, st, timeSec);
      break;
  }

  if (isFeatured) {
    drawFeaturedCabinetCrown(ctx, st, timeSec, reducedMotion);
  }
  if (isHovered) {
    drawStationHighlight(ctx, st, timeSec, reducedMotion);
  }
}

// Animated ceiling prism sparkle dots & drifting ambient upper-marquee neon dust motes (pre-allocated, zero per-frame alloc)
const CEILING_PRISMS = Array.from({ length: 20 }, (_, i) => ({
  x: 42 + Math.round(hash2d(i, 91) * 1196),
  y: 16 + Math.round(hash2d(i, 92) * 96),
  phase: hash2d(i, 93) * Math.PI * 2,
  speed: 1.5 + hash2d(i, 94) * 2.0,
  col: (['#fef08a', '#67e8f9', '#f9a8d4', '#c4b5fd'] as const)[i % 4]!,
}));

const UPPER_NEON_DUST_MOTES = Array.from({ length: 30 }, (_, i) => ({
  baseX: 32 + Math.round(hash2d(i, 121) * 1216),
  baseY: 14 + Math.round(hash2d(i, 122) * 108),
  riseSpeed: 3.5 + hash2d(i, 123) * 5.5,
  swayAmp: 2 + Math.round(hash2d(i, 124) * 5),
  swaySpeed: 0.6 + hash2d(i, 125) * 0.9,
  phase: hash2d(i, 126) * Math.PI * 2,
  size: i % 3 === 0 ? 2 : 1,
  col: (['#fde047', '#67e8f9', '#f9a8d4', '#c4b5fd', '#ffffff'] as const)[i % 5]!,
}));

function drawAmbientMarqueeAtmosphere(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  reducedMotion: boolean
): void {
  // 1. Subtle floating pixel dust motes catching neon glow strictly in the upper marquee/fascia zone (y: 12..126)
  for (let i = 0; i < UPPER_NEON_DUST_MOTES.length; i++) {
    const m = UPPER_NEON_DUST_MOTES[i]!;
    if (reducedMotion) {
      if (i % 2 !== 0) continue;
      pRect(ctx, m.baseX, m.baseY, m.size, m.size, m.col, 0.28);
      continue;
    }
    const span = 112;
    const rawY = m.baseY - timeSec * m.riseSpeed;
    const wrappedOffset = (((rawY - 12) % span) + span) % span;
    const my = Math.round(12 + wrappedOffset);
    const mx = Math.round(m.baseX + Math.sin(timeSec * m.swaySpeed + m.phase) * m.swayAmp);
    // Soft fade near top/bottom edges of the upper neon zone so motes never pop in/out abruptly
    const edgeFade = Math.min(1, Math.min((my - 10) / 16, (126 - my) / 18));
    const shimmer = 0.55 + 0.45 * Math.sin(timeSec * 2.2 + m.phase);
    const alpha = 0.16 + 0.3 * shimmer * edgeFade;
    if (alpha > 0.08) {
      pRect(ctx, mx, my, m.size, m.size, m.col, alpha);
    }
  }

  // 2. Refined upper ceiling prism sparkles (strictly above cabinet labels)
  for (let i = 0; i < CEILING_PRISMS.length; i++) {
    const p = CEILING_PRISMS[i]!;
    if (reducedMotion) {
      if (i % 3 !== 0) continue;
      pSparkle4(ctx, p.x, p.y, 2, p.col, '#ffffff', 0.32);
      continue;
    }
    const twinkle = Math.max(0, Math.sin(timeSec * p.speed + p.phase));
    if (twinkle < 0.32) continue;
    const dx = Math.round(Math.sin(timeSec * 0.7 + p.phase) * 3);
    pSparkle4(ctx, p.x + dx, p.y, twinkle > 0.8 ? 3 : 2, p.col, '#ffffff', twinkle * 0.62);
  }
}

// ============================================================================
// Public Master Scene Renderer (1280x720, Strictly ZERO ctx.shadowBlur!)
// ============================================================================

export type ArcadeDepthLayer = 'upper' | 'mid' | 'lower';

const BACK_STATIONS = ARCADE_STATIONS.filter((s) => s.tier === 'back');
const MID_STATIONS = ARCADE_STATIONS.filter((s) => s.tier === 'mid');
const FRONT_STATIONS = ARCADE_STATIONS.filter(
  (s) =>
    s.tier === 'front' &&
    (EDITION.hasStudyFeatures ||
      (s.id !== 'demidovich' && s.id !== 'leetcode100' && s.id !== 'csquiz'))
);

export const ARCADE_TROPHY_KIOSK_STATION: ArcadeStationDef = {
  id: 'champion_trophy_kiosk',
  label: '星穹霓虹冠军奖杯台',
  shortLabel: '冠军奖杯台',
  subLabel: '全游艺厅+15%币 · 每日领幸运代币',
  emoji: '',
  x: 1162,
  y: 494,
  w: 88,
  h: 176,
  walkX: 1162,
  walkY: 536,
  action: 'trophy_kiosk',
  accent: '#fde047',
  tier: 'front',
};

function drawChampionTrophyKioskLandmark(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  hovered: boolean,
  reducedMotion: boolean
): void {
  const cx = 1206;
  const bottomY = 670;
  const pulse = reducedMotion ? 0.9 : 0.84 + 0.16 * Math.sin(timeSec * 3.1);

  // Grounded integer-pixel carpet shadow + layered CRT/neon floor halo (zero radialGradient, zero shadowBlur)
  pEllipse(ctx, cx, bottomY - 2, 42, 11, '#0a0618', 0.52);
  drawFloorReflection(ctx, cx - 36, bottomY - 10, 72, 16, '#22d3ee', hovered ? 0.34 : 0.22, pulse);
  pEllipse(ctx, cx, bottomY - 6, 30, 8, '#fde047', hovered ? 0.24 : 0.14 * pulse);

  // Stepped integer-pixel top starlight neon crown aura (zero radialGradient allocation)
  const crownOuterR = hovered ? 46 : 36;
  pEllipse(ctx, cx, bottomY - 154, crownOuterR, Math.round(crownOuterR * 0.72), '#22d3ee', hovered ? 0.18 : 0.11 * pulse);
  pEllipse(ctx, cx, bottomY - 154, Math.round(crownOuterR * 0.62), Math.round(crownOuterR * 0.48), '#fef08a', hovered ? 0.3 : 0.2 * pulse);

  // Handcrafted HD pixel-art Champion Trophy & Prize Kiosk (120x240 -> 88x176 fits cleanly in lower-right honor corner)
  const drawn = drawModularSpriteBottom(
    ctx,
    'props',
    'prop_landmark_arcade_trophy_kiosk',
    cx,
    bottomY,
    88,
    176
  );
  if (!drawn) {
    bevelRect(ctx, cx - 34, bottomY - 62, 68, 60, '#312e81', '#09090b');
    bevelRect(ctx, cx - 28, bottomY - 146, 56, 86, '#38bdf8', '#b45309');
  }

  // Orbiting crisp pixel sparkles around the golden champion trophy & star crown
  const tw = reducedMotion ? 0.5 : Math.sin(timeSec * 4.4);
  if (tw > 0.1 || hovered) {
    pSparkle4(ctx, cx - 30, bottomY - 122, 3, '#67e8f9', '#ffffff', hovered ? 0.95 : 0.78);
    pSparkle4(ctx, cx + 30, bottomY - 138, 3, '#fde047', '#ffffff', hovered ? 0.95 : 0.78);
  }
  if (hovered) {
    drawStationHighlight(ctx, ARCADE_TROPHY_KIOSK_STATION, timeSec, reducedMotion);
  }
}

export function renderArcadeHallScene(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  hoveredId: string | null,
  _playerPos?: { x: number; y: number } | null,
  renderDepthEntities?: (layer: ArcadeDepthLayer) => void,
  showTrophyKiosk = false,
  reducedMotion = false
): void {
  const safeTimeSec = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;

  const featuredId = getDailyFeaturedArcadeStationId();
  const hdArcadeDrawn = drawHdSceneBackdrop(ctx, 'outer_arcade', ARCADE_W, ARCADE_H, 'night', { isIndoor: true });

  if (!hdArcadeDrawn) {
    if (!cachedStaticBackdrop) {
      cachedStaticBackdrop = buildStaticArcadeBackdrop();
    }
    if (cachedStaticBackdrop) {
      ctx.drawImage(cachedStaticBackdrop, 0, 0);
    }

    // Animated neon wall molding, marquee banner & hanging starlight lanterns (already painted in HD outer_arcade!)
    const fxTimeSec = reducedMotion ? 0 : safeTimeSec;
    drawNeonWallMolding(ctx, fxTimeSec);
    drawArcadeMarqueeBanner(ctx, fxTimeSec);
    drawHangingStarlightLanterns(ctx, fxTimeSec);

    // Tier A: Back wall grand arcade gallery (already painted in HD outer_arcade!)
    for (let i = 0; i < BACK_STATIONS.length; i++) {
      const st = BACK_STATIONS[i]!;
      drawStationById(ctx, st, safeTimeSec, hoveredId === st.id, featuredId === st.id, reducedMotion);
    }
  } else {
    disposeArcadeRoomSceneCache();

    // Live CRT floor reflection bands cast beneath back-wall cabinets on the HD backdrop
    drawBackWallFloorReflections(ctx, safeTimeSec, reducedMotion);

    // Golden featured-cabinet crown + crisp integer-pixel hover highlight on HD back-wall cabinets
    for (let i = 0; i < BACK_STATIONS.length; i++) {
      const st = BACK_STATIONS[i]!;
      if (featuredId === st.id) {
        drawFeaturedCabinetCrown(ctx, st, safeTimeSec, reducedMotion);
      }
      if (hoveredId === st.id) {
        drawStationHighlight(ctx, st, safeTimeSec, reducedMotion);
      }
    }
  }

  // Animated stepped-pixel neon marquee chase lights + fascia pulse bar (active on BOTH HD & procedural backdrops!)
  drawArcadeMarqueeChaseOverlay(ctx, safeTimeSec, reducedMotion);

  // Entities standing in upper aisle (y < 448)
  if (renderDepthEntities) {
    renderDepthEntities('upper');
  }

  // Tier B: Central floor showpiece islands
  for (let i = 0; i < MID_STATIONS.length; i++) {
    const st = MID_STATIONS[i]!;
    drawStationById(ctx, st, safeTimeSec, hoveredId === st.id, featuredId === st.id, reducedMotion);
  }

  // Entities standing in middle aisle (448 <= y < 632)
  if (renderDepthEntities) {
    renderDepthEntities('mid');
  }

  // Tier C: Lower scholar & geek study lounge + Built Arcade Champion Trophy Kiosk in honor corner
  for (let i = 0; i < FRONT_STATIONS.length; i++) {
    const st = FRONT_STATIONS[i]!;
    drawStationById(ctx, st, safeTimeSec, hoveredId === st.id, featuredId === st.id, reducedMotion);
  }
  if (showTrophyKiosk) {
    drawChampionTrophyKioskLandmark(ctx, safeTimeSec, hoveredId === ARCADE_TROPHY_KIOSK_STATION.id, reducedMotion);
  }

  // Entities standing in bottom edge (y >= 632)
  if (renderDepthEntities) {
    renderDepthEntities('lower');
  }

  // Upper marquee pixel dust motes & ceiling prism sparkle atmosphere overlay
  drawAmbientMarqueeAtmosphere(ctx, safeTimeSec, reducedMotion);
}
