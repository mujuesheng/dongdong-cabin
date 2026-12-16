import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, RotateCw, Sparkles, Star, X } from 'lucide-react';
import { soundEngine } from '../lib/sound';
import { addTownHoneyCoins, getTownHoneyCoins } from '../lib/townEconomy';
import {
  drawPixelfxEffect,
  type PixelfxEffectEntity,
} from '../lib/pixelfxKineticVfx';

// ---------------------------------------------------------------------------
// 1. Types & Constants
// ---------------------------------------------------------------------------

export interface DailyFortuneModalProps {
  open: boolean;
  onClose: () => void;
}

export type FortuneTier = 'supreme' | 'great' | 'good' | 'cozy';

export interface FortuneSlip {
  readonly id: string;
  readonly number: string;
  readonly tier: FortuneTier;
  readonly tierLabel: string;
  readonly title: string;
  readonly yi: string;
  readonly ji: string;
  readonly luckyColor: {
    readonly name: string;
    readonly hex: string;
  };
  readonly message: string;
}

interface DailyFortuneStorageState {
  lastFreeDate: string | null;
  lastFreeSpinDate: string | null;
  streakDays: number;
  todayLot: FortuneSlip | null;
  totalSpins: number;
}

interface WheelWedge {
  readonly id: string;
  readonly shortLabel: string;
  readonly fullLabel: string;
  readonly coins: number;
  readonly weight: number;
  readonly bgColor: string;
  readonly rimColor: string;
  readonly textColor: string;
  readonly isJackpot?: boolean;
}

interface PixelConfetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  isStar: boolean;
}

interface PendingSpin {
  startAngle: number;
  targetAngle: number;
  startTime: number;
  durationMs: number;
  winner: WheelWedge;
  winnerIndex: number;
}

export const DAILY_FORTUNE_STORAGE_KEY = 'dongdong_daily_fortune_v1';
const BASE_CHECKIN_REWARD = 20;
const STREAK_BONUS_PER_DAY = 5;
const MAX_STREAK_BONUS_DAYS = 5;
const EXTRA_SPIN_COST = 18;
const WHEEL_SIZE = 300;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const WHEEL_OUTER_RADIUS = 126;
const WHEEL_INNER_RADIUS = 114;
const TWO_PI = Math.PI * 2;

const TIER_STYLES: Readonly<
  Record<
    FortuneTier,
    {
      badgeBg: string;
      badgeText: string;
      badgeBorder: string;
      cardBorder: string;
      headerGrad: string;
      accent: string;
    }
  >
> = {
  supreme: {
    badgeBg: '#fef08a',
    badgeText: '#78350f',
    badgeBorder: '#d97706',
    cardBorder: '#d97706',
    headerGrad: 'linear-gradient(135deg, #fde047 0%, #f59e0b 55%, #d97706 100%)',
    accent: '#b45309',
  },
  great: {
    badgeBg: '#fecdd3',
    badgeText: '#881337',
    badgeBorder: '#e11d48',
    cardBorder: '#e11d48',
    headerGrad: 'linear-gradient(135deg, #fda4af 0%, #f43f5e 60%, #be123c 100%)',
    accent: '#be123c',
  },
  good: {
    badgeBg: '#bbf7d0',
    badgeText: '#14532d',
    badgeBorder: '#16a34a',
    cardBorder: '#16a34a',
    headerGrad: 'linear-gradient(135deg, #86efac 0%, #22c55e 60%, #15803d 100%)',
    accent: '#15803d',
  },
  cozy: {
    badgeBg: '#bae6fd',
    badgeText: '#0c4a6e',
    badgeBorder: '#0284c7',
    cardBorder: '#0284c7',
    headerGrad: 'linear-gradient(135deg, #7dd3fc 0%, #0ea5e9 60%, #0369a1 100%)',
    accent: '#0369a1',
  },
};

// ---------------------------------------------------------------------------
// 2. 20 Curated Cozy Chinese Programmer / Student / Furry Fortune Slips
// ---------------------------------------------------------------------------

const FORTUNE_SLIPS: readonly FortuneSlip[] = [
  // 🌟 欧皇上上签 (4)
  {
    id: 'supreme_01',
    number: '第一签',
    tier: 'supreme',
    tierLabel: '🌟 欧皇上上签',
    title: '一次编译零报错',
    yi: '宜刷一道动态规划、宜去樱花温泉泡汤',
    ji: '忌通宵改Bug不备份、忌在骗子酒馆硬刚',
    luckyColor: { name: '蜜糖琥珀金', hex: '#f59e0b' },
    message: '今天你的灵感像满级绒谷灵泉一样涌出，写代码与复习都会顺到像开了加速Buff！',
  },
  {
    id: 'supreme_02',
    number: '第二签',
    tier: 'supreme',
    tierLabel: '🌟 欧皇上上签',
    title: '锦鲤跃出像素湖',
    yi: '宜去湖边甩两竿、宜去风语酒馆转扭蛋试手气',
    ji: '忌自我内耗、忌把未保存的文档随手关掉',
    luckyColor: { name: '星穹灿金色', hex: '#eab308' },
    message: '隐藏款与传说鱼都在悄悄向你招手，今天敢于迈出的那一步会有意外惊喜哦！',
  },
  {
    id: 'supreme_03',
    number: '第三签',
    tier: 'supreme',
    tierLabel: '🌟 欧皇上上签',
    title: '福狐衔来满分卷',
    yi: '宜攻克最难的实验/大作业、宜奖励自己一杯热奶茶',
    ji: '忌拖延到死线前十分钟、忌空腹熬夜肝代码',
    luckyColor: { name: '晚霞绯红', hex: '#ef4444' },
    message: '东东小屋的福瑞小狐狸为你盖上欧皇印章：难题终会迎刃而解，安心往前冲吧！',
  },
  {
    id: 'supreme_04',
    number: '第四签',
    tier: 'supreme',
    tierLabel: '🌟 欧皇上上签',
    title: '双倍幸运星降临',
    yi: '宜分享一个酷炫作品、宜给农场金南瓜浇浇水',
    ji: '忌在生产环境盲改配置、忌忘记伸懒腰喝温水',
    luckyColor: { name: '极光紫晶', hex: '#8b5cf6' },
    message: '你积累的每一次认真思考都在今天连成星河，保持松弛感就是最好的好运催化剂！',
  },

  // ✨ 福瑞大吉 (6)
  {
    id: 'great_01',
    number: '第五签',
    tier: 'great',
    tierLabel: '✨ 福瑞大吉',
    title: '柴犬叼来好消息',
    yi: '宜整理笔记做复盘、宜和朋友来局像素五子棋',
    ji: '忌边吃泡面边敲键盘、忌对一道题死磕两小时不歇',
    luckyColor: { name: '柴柴烤吐司', hex: '#d97706' },
    message: '摇着卷尾巴的小柴犬告诉你：先完成再完美，今天每走一小步都很值得鼓掌！',
  },
  {
    id: 'great_02',
    number: '第六签',
    tier: 'great',
    tierLabel: '✨ 福瑞大吉',
    title: '樱花汤泉暖意浓',
    yi: '宜听轻音乐写文档、宜去露天温泉看一场星云',
    ji: '忌熬夜刷短视频到两点、忌给变量乱起名字 a1/a2',
    luckyColor: { name: '汤泉樱花粉', hex: '#f472b6' },
    message: '疲惫时记得把自己泡进温柔的时光里，慢下来不是落后，是在偷偷蓄满大招能量！',
  },
  {
    id: 'great_03',
    number: '第七签',
    tier: 'great',
    tierLabel: '✨ 福瑞大吉',
    title: '柯基踏雪寻新芽',
    yi: '宜拆解大任务成小清单、宜去空洞地牢刷两把金币',
    ji: '忌一口气同时开十个分支、忌在没写注释前就重构',
    luckyColor: { name: '春芽嫩绿', hex: '#22c55e' },
    message: '短腿小柯基也能翻过整座山坡，只要按自己的节奏踏踏实实往前跑就好啦！',
  },
  {
    id: 'great_04',
    number: '第八签',
    tier: 'great',
    tierLabel: '✨ 福瑞大吉',
    title: '夜宵拉面加溏心',
    yi: '宜和同好交流新想法、宜早早提交一份清爽的Commit',
    ji: '忌忘了 git pull 就强推、忌在群里立太夸张的Flag',
    luckyColor: { name: '暖灯橘红', hex: '#f97316' },
    message: '生活就像夜市那碗热气腾腾的豚骨拉面，认真对待当下，就会尝到满满的幸福感！',
  },
  {
    id: 'great_05',
    number: '第九签',
    tier: 'great',
    tierLabel: '✨ 福瑞大吉',
    title: '猫咪踩奶出奇迹',
    yi: '宜优化一段旧代码、宜在小屋听黑胶唱片发会儿呆',
    ji: '忌盲目照搬看不懂的脚本、忌把咖啡当水喝一整天',
    luckyColor: { name: '奶油杏色', hex: '#fbbf24' },
    message: '呼噜呼噜的小猫正趴在你的键盘旁守护你，今天卡壳的地方很快就会灵光乍现！',
  },
  {
    id: 'great_06',
    number: '第十签',
    tier: 'great',
    tierLabel: '✨ 福瑞大吉',
    title: '银狼踏月见星光',
    yi: '宜静心学一个新框架、宜把桌面与书桌收拾得干干净净',
    ji: '忌被旁人进度带乱节奏、忌跳过边界条件测试用例',
    luckyColor: { name: '霜月湛蓝', hex: '#38bdf8' },
    message: '静水深流，独行亦从容。你默默打磨的真本事，终会在关键时刻闪耀全场！',
  },

  // 🍀 顺心小吉 (5)
  {
    id: 'good_01',
    number: '第十一签',
    tier: 'good',
    tierLabel: '🍀 顺心小吉',
    title: '微风拂过草莓田',
    yi: '宜收割成熟作物种新苗、宜给未来的自己写条便签',
    ji: '忌急于求成一口吃成胖子、忌忘记保存游戏存档',
    luckyColor: { name: '森林抹茶绿', hex: '#10b981' },
    message: '风和日丽的一天，没有惊涛骇浪反而是最舒服的节奏，安安心心收获日常小确幸吧！',
  },
  {
    id: 'good_02',
    number: '第十二签',
    tier: 'good',
    tierLabel: '🍀 顺心小吉',
    title: '像素火车准点发',
    yi: '宜按计划推进课业/项目、宜傍晚出门散步吹吹晚风',
    ji: '忌临时推翻已经跑通的方案、忌在困意来袭时硬撑',
    luckyColor: { name: '青瓷薄荷', hex: '#14b8a6' },
    message: '呜呜——东东森林号准时发车！按部就班的每一天，都在稳稳把你载向理想的下一站。',
  },
  {
    id: 'good_03',
    number: '第十三签',
    tier: 'good',
    tierLabel: '🍀 顺心小吉',
    title: '清茶半盏解千愁',
    yi: '宜读十页好书或技术博客、宜去像素电玩厅放松五分钟',
    ji: '忌在心情烦躁时冲动删代码、忌久坐超过两小时不动',
    luckyColor: { name: '竹影青翠', hex: '#65a30d' },
    message: '遇到小报错别着急上火，先喝口水深呼吸，回头再看一眼说不定只是少了个分号！',
  },
  {
    id: 'good_04',
    number: '第十四签',
    tier: 'good',
    tierLabel: '🍀 顺心小吉',
    title: '向日葵面向暖阳',
    yi: '宜主动请教不懂的问题、宜夸夸认真努力的自己',
    ji: '忌把所有压力自己扛、忌把简单逻辑写得过度复杂',
    luckyColor: { name: '向日葵明黄', hex: '#facc15' },
    message: '像农场里的向日葵一样面向阳光吧，善意与好运总会向乐观的小家伙悄悄靠近！',
  },
  {
    id: 'good_05',
    number: '第十五签',
    tier: 'good',
    tierLabel: '🍀 顺心小吉',
    title: '萤火点亮石板路',
    yi: '宜睡前翻看成就殿堂进度、宜提前准备明天的日程',
    ji: '忌反复纠结已经过去的小失误、忌睡前喝冰美式',
    luckyColor: { name: '萤火浅青', hex: '#34d399' },
    message: '微小的光汇聚起来也能照亮整条归途，今晚也请好好休息，明天继续元气满满！',
  },

  // 🐾 萌爪中吉 (5)
  {
    id: 'cozy_01',
    number: '第十六签',
    tier: 'cozy',
    tierLabel: '🐾 萌爪中吉',
    title: '毛绒软垫护膝暖',
    yi: '宜给电脑清理一下缓存、宜来一局躺平发育守住铁门',
    ji: '忌不看报错日志就乱改代码、忌忘记添衣着凉',
    luckyColor: { name: '云朵天蓝', hex: '#60a5fa' },
    message: '软乎乎的小肉垫为你挡住今日小烦恼，稳扎稳打就是最可靠的通关秘籍！',
  },
  {
    id: 'cozy_02',
    number: '第十七签',
    tier: 'cozy',
    tierLabel: '🐾 萌爪中吉',
    title: '团子小兔藏糖果',
    yi: '宜把复杂任务拆成三个迷你目标、宜吃颗甜滋滋的糖',
    ji: '忌盲目跟风内卷、忌在低电量时忘记插充电器',
    luckyColor: { name: '紫藤淡韵', hex: '#a78bfa' },
    message: '小兔子偷偷在口袋里给你塞了一颗能量糖：偶尔摸鱼充会儿电，也是努力的一部分呀！',
  },
  {
    id: 'cozy_03',
    number: '第十八签',
    tier: 'cozy',
    tierLabel: '🐾 萌爪中吉',
    title: '蜜罐熊熊慢摇扇',
    yi: '宜备份重要学习资料、宜逛逛东东小屋的各个角落',
    ji: '忌三心二意频繁切窗口、忌饿着肚子写算法题',
    luckyColor: { name: '焦糖奶茶', hex: '#b45309' },
    message: '别催自己跑得太急，熊熊说慢慢熬出来的蜂蜜才最香甜，你已经做得很棒啦！',
  },
  {
    id: 'cozy_04',
    number: '第十九签',
    tier: 'cozy',
    tierLabel: '🐾 萌爪中吉',
    title: '雨打屋檐听白噪',
    yi: '宜戴上耳机专注番茄钟、宜把灵感草图先随手记下来',
    ji: '忌对完美主义过度执着、忌忽略身体发出的困倦信号',
    luckyColor: { name: '雨雾靛蓝', hex: '#6366f1' },
    message: '窗外不论晴雨，小屋里的暖黄台灯永远为你亮着，安心做你喜欢的事就很好！',
  },
  {
    id: 'cozy_05',
    number: '第二十签',
    tier: 'cozy',
    tierLabel: '🐾 萌爪中吉',
    title: '小鸭浮水悠然行',
    yi: '宜回顾本周完成的小成就、宜给好友发个可爱表情包',
    ji: '忌深夜胡思乱想、忌把未测试的改动留在最后一天',
    luckyColor: { name: '湖水蔚蓝', hex: '#0ea5e9' },
    message: '水面看似悠闲自在，水下小脚蹼正稳稳划动——你的每一份默默坚持终有回响！',
  },
] as const;

// ---------------------------------------------------------------------------
// 3. 8 Stardew-Wood / Gem Lucky Wheel Wedges (Expected Value ≈ 21.6 🍯)
// ---------------------------------------------------------------------------

const WHEEL_WEDGES: readonly WheelWedge[] = [
  {
    id: 'w_15',
    shortLabel: '+15🍯',
    fullLabel: '+15 🍯 蜜罐币',
    coins: 15,
    weight: 19,
    bgColor: '#f59e0b',
    rimColor: '#fde68a',
    textColor: '#451a03',
  },
  {
    id: 'w_25',
    shortLabel: '+25🍯',
    fullLabel: '+25 🍯 翡翠赏金',
    coins: 25,
    weight: 12,
    bgColor: '#10b981',
    rimColor: '#a7f3d0',
    textColor: '#022c22',
  },
  {
    id: 'w_10',
    shortLabel: '+10🍯',
    fullLabel: '+10 🍯 暖木小奖',
    coins: 10,
    weight: 19,
    bgColor: '#c27849',
    rimColor: '#fed7aa',
    textColor: '#3d1c0a',
  },
  {
    id: 'w_40',
    shortLabel: '+40🍯',
    fullLabel: '+40 🍯 蓝宝石礼',
    coins: 40,
    weight: 7,
    bgColor: '#2563eb',
    rimColor: '#bfdbfe',
    textColor: '#eff6ff',
  },
  {
    id: 'w_20',
    shortLabel: '+20🍯',
    fullLabel: '+20 🍯 樱花蜜糖',
    coins: 20,
    weight: 15,
    bgColor: '#e11d48',
    rimColor: '#fecdd3',
    textColor: '#fff1f2',
  },
  {
    id: 'w_60',
    shortLabel: '+60🍯',
    fullLabel: '+60 🍯 紫晶大礼!',
    coins: 60,
    weight: 5,
    bgColor: '#7c3aed',
    rimColor: '#ddd6fe',
    textColor: '#faf5ff',
  },
  {
    id: 'w_12',
    shortLabel: '+12🍯',
    fullLabel: '+12 🍯 青苔幸运',
    coins: 12,
    weight: 20,
    bgColor: '#65a30d',
    rimColor: '#d9f99d',
    textColor: '#1a2e05',
  },
  {
    id: 'w_88',
    shortLabel: '👑+88',
    fullLabel: '👑 +88🍯 大奖!',
    coins: 88,
    weight: 3,
    bgColor: '#b91c1c',
    rimColor: '#fde047',
    textColor: '#fef08a',
    isJackpot: true,
  },
] as const;

const SLICE_ARC = TWO_PI / WHEEL_WEDGES.length;

const CONFETTI_COLORS = [
  '#fde047',
  '#f59e0b',
  '#f43f5e',
  '#38bdf8',
  '#34d399',
  '#c084fc',
  '#ffffff',
];

// ---------------------------------------------------------------------------
// 4. Local Date & Storage Helpers
// ---------------------------------------------------------------------------

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayDateStr(): string {
  return formatLocalDate(new Date());
}

function getYesterdayDateStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return formatLocalDate(d);
}

function normalizeAngle(rad: number): number {
  const mod = rad % TWO_PI;
  return mod < 0 ? mod + TWO_PI : mod;
}

function findSlipById(id: unknown): FortuneSlip | null {
  if (typeof id !== 'string') return null;
  return FORTUNE_SLIPS.find((s) => s.id === id) ?? null;
}

function sanitizeStoredSlip(value: unknown): FortuneSlip | null {
  if (!value || typeof value !== 'object') return null;
  const obj = value as Record<string, unknown>;
  const matched = findSlipById(obj.id);
  if (matched) return matched;
  return null;
}

function loadDailyFortuneState(): DailyFortuneStorageState {
  const fallback: DailyFortuneStorageState = {
    lastFreeDate: null,
    lastFreeSpinDate: null,
    streakDays: 0,
    todayLot: null,
    totalSpins: 0,
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(DAILY_FORTUNE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const obj = parsed as Record<string, unknown>;
    const lastFreeDate =
      typeof obj.lastFreeDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.lastFreeDate)
        ? obj.lastFreeDate
        : null;
    const lastFreeSpinDate =
      typeof obj.lastFreeSpinDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(obj.lastFreeSpinDate)
        ? obj.lastFreeSpinDate
        : null;
    const streakDays =
      typeof obj.streakDays === 'number' && Number.isFinite(obj.streakDays)
        ? Math.max(0, Math.floor(obj.streakDays))
        : 0;
    const totalSpins =
      typeof obj.totalSpins === 'number' && Number.isFinite(obj.totalSpins)
        ? Math.max(0, Math.floor(obj.totalSpins))
        : 0;
    const todayLot = sanitizeStoredSlip(obj.todayLot);
    return {
      lastFreeDate,
      lastFreeSpinDate,
      streakDays,
      todayLot,
      totalSpins,
    };
  } catch {
    return fallback;
  }
}

function saveDailyFortuneState(state: DailyFortuneStorageState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(DAILY_FORTUNE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-browsing errors cleanly
  }
}

/**
 * Returns `true` when either today's free daily fortune draw OR today's free
 * daily lucky wheel spin has not been used yet, so the HUD can display a
 * subtle golden sparkle indicator.
 */
export function hasDailyFortuneAvailable(): boolean {
  const today = getTodayDateStr();
  const state = loadDailyFortuneState();
  return state.lastFreeDate !== today || state.lastFreeSpinDate !== today;
}

function spendTownHoneyCoinsLocal(cost: number): { ok: boolean; coinsLeft: number } {
  const safeCost = Math.max(0, Math.floor(cost));
  const current = getTownHoneyCoins();
  if (current < safeCost) {
    return { ok: false, coinsLeft: current };
  }
  const coinsLeft = addTownHoneyCoins(-safeCost);
  return { ok: true, coinsLeft };
}

function pickWeightedWedge(): { wedge: WheelWedge; index: number } {
  const totalWeight = WHEEL_WEDGES.reduce((sum, w) => sum + w.weight, 0);
  let r = Math.random() * totalWeight;
  for (let i = 0; i < WHEEL_WEDGES.length; i++) {
    r -= WHEEL_WEDGES[i].weight;
    if (r <= 0) {
      return { wedge: WHEEL_WEDGES[i], index: i };
    }
  }
  return { wedge: WHEEL_WEDGES[0], index: 0 };
}

function pickRandomFortuneSlip(): FortuneSlip {
  // Gently weighted so supreme slips feel exciting (~16%) while every slip is reachable
  const roll = Math.random();
  let pool: readonly FortuneSlip[];
  if (roll < 0.16) {
    pool = FORTUNE_SLIPS.filter((s) => s.tier === 'supreme');
  } else if (roll < 0.48) {
    pool = FORTUNE_SLIPS.filter((s) => s.tier === 'great');
  } else if (roll < 0.74) {
    pool = FORTUNE_SLIPS.filter((s) => s.tier === 'good');
  } else {
    pool = FORTUNE_SLIPS.filter((s) => s.tier === 'cozy');
  }
  const target = pool.length > 0 ? pool : FORTUNE_SLIPS;
  return target[Math.floor(Math.random() * target.length)];
}

// ---------------------------------------------------------------------------
// 5. Crisp Pixel Bamboo Cylinder SVG (Left Panel)
// ---------------------------------------------------------------------------

function PixelBambooCylinder({
  isShaking,
  hasDrawnToday,
  poppedStickColor,
}: {
  isShaking: boolean;
  hasDrawnToday: boolean;
  poppedStickColor: string;
}) {
  return (
    <div className="relative flex items-center justify-center select-none">
      <svg
        width="148"
        height="156"
        viewBox="0 0 148 156"
        className={`pixel-art overflow-visible ${
          isShaking ? 'fortune-bamboo-shake' : ''
        }`}
        aria-hidden="true"
      >
        {/* Soft Warm Ground Oval */}
        <ellipse cx="74" cy="144" rx="44" ry="8" fill="#593318" opacity="0.28" />

        {/* Peeking Fortune Sticks inside Cylinder */}
        <g>
          <rect
            x="49"
            y="24"
            width="7"
            height="46"
            rx="1"
            fill="#f6d38b"
            stroke="#593318"
            strokeWidth="2"
            transform="rotate(-11 52 54)"
          />
          <rect
            x="50"
            y="25"
            width="5"
            height="9"
            fill="#dc2626"
            transform="rotate(-11 52 54)"
          />

          <rect
            x="61"
            y="18"
            width="7"
            height="50"
            rx="1"
            fill="#fde68a"
            stroke="#593318"
            strokeWidth="2"
            transform="rotate(-4 64 54)"
          />
          <rect
            x="62"
            y="19"
            width="5"
            height="9"
            fill="#ef4444"
            transform="rotate(-4 64 54)"
          />

          {/* Highlighted Popped-Out Fortune Stick */}
          <g
            style={{
              transform: hasDrawnToday
                ? 'translateY(-12px)'
                : isShaking
                  ? 'translateY(-6px)'
                  : 'translateY(0px)',
              transition: 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <rect
              x="71"
              y="12"
              width="8"
              height="56"
              rx="1"
              fill="#fef08a"
              stroke="#593318"
              strokeWidth="2"
            />
            <rect x="72" y="13" width="6" height="10" fill={poppedStickColor} />
            <rect x="74" y="27" width="2" height="14" fill="#92400e" />
          </g>

          <rect
            x="82"
            y="20"
            width="7"
            height="48"
            rx="1"
            fill="#f6d38b"
            stroke="#593318"
            strokeWidth="2"
            transform="rotate(5 85 54)"
          />
          <rect
            x="83"
            y="21"
            width="5"
            height="9"
            fill="#dc2626"
            transform="rotate(5 85 54)"
          />

          <rect
            x="92"
            y="26"
            width="7"
            height="44"
            rx="1"
            fill="#eab664"
            stroke="#593318"
            strokeWidth="2"
            transform="rotate(12 95 54)"
          />
          <rect
            x="93"
            y="27"
            width="5"
            height="9"
            fill="#ef4444"
            transform="rotate(12 95 54)"
          />
        </g>

        {/* Cylinder Top Rim Back & Interior Opening */}
        <ellipse
          cx="74"
          cy="56"
          rx="34"
          ry="10"
          fill="#3d1f0e"
          stroke="#593318"
          strokeWidth="3"
        />

        {/* Bamboo Cylinder Body */}
        <path
          d="M40 56 L44 134 C44 140 104 140 104 134 L108 56 Z"
          fill="#c48a47"
          stroke="#593318"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Bamboo Highlight & Shadow Vertical Strips */}
        <path d="M46 60 L49 132 L57 134 L55 60 Z" fill="#e5b36d" />
        <path d="M90 60 L88 134 L98 132 L101 60 Z" fill="#9c622a" />

        {/* Bamboo Segment Rings */}
        <path
          d="M41 78 Q74 86 107 78"
          fill="none"
          stroke="#593318"
          strokeWidth="3"
        />
        <path
          d="M42 81 Q74 89 106 81"
          fill="none"
          stroke="#f3cf8e"
          strokeWidth="2"
        />
        <path
          d="M43 118 Q74 126 105 118"
          fill="none"
          stroke="#593318"
          strokeWidth="3"
        />

        {/* Cylinder Front Rim Lip */}
        <path
          d="M40 56 Q74 67 108 56"
          fill="none"
          stroke="#f6d38b"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M40 56 Q74 67 108 56"
          fill="none"
          stroke="#593318"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Festive Crimson Fortune Plaque */}
        <rect
          x="59"
          y="85"
          width="30"
          height="30"
          rx="4"
          fill="#b91c1c"
          stroke="#fde047"
          strokeWidth="2.5"
        />
        <text
          x="74"
          y="106"
          textAnchor="middle"
          fontSize="18"
          fontWeight="900"
          fill="#fef08a"
        >
          签
        </text>

        {/* Lucky Red Ribbon & Gold Tassel */}
        <rect
          x="41"
          y="69"
          width="66"
          height="7"
          rx="2"
          fill="#dc2626"
          stroke="#593318"
          strokeWidth="2"
        />
        <circle
          cx="104"
          cy="73"
          r="5"
          fill="#fde047"
          stroke="#593318"
          strokeWidth="2"
        />
        <rect
          x="102"
          y="78"
          width="4"
          height="16"
          rx="1"
          fill="#ef4444"
          stroke="#593318"
          strokeWidth="1.5"
        />
        <rect x="101" y="92" width="6" height="6" rx="1" fill="#fde047" />

        {/* Cute Pixel Sparkles */}
        <g fill="#fde047">
          <rect x="24" y="34" width="4" height="4" />
          <rect x="22" y="36" width="8" height="2" />
          <rect x="25" y="31" width="2" height="10" />

          <rect x="120" y="26" width="4" height="4" />
          <rect x="118" y="28" width="8" height="2" />
          <rect x="121" y="23" width="2" height="10" />
        </g>
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Zero-Blur Crisp Canvas Wheel Renderer
// ---------------------------------------------------------------------------

function drawPixelStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  const s = Math.max(2, Math.round(size));
  ctx.fillStyle = '#3d2210';
  ctx.fillRect(sx - s, sy - 1, s * 2 + 2, 4);
  ctx.fillRect(sx - 1, sy - s, 4, s * 2 + 2);
  ctx.fillStyle = color;
  ctx.fillRect(sx - s + 1, sy, s * 2, 2);
  ctx.fillRect(sx, sy - s + 1, 2, s * 2);
}

function renderLuckyWheelCanvas(
  ctx: CanvasRenderingContext2D,
  wheelAngle: number,
  flapperAngle: number,
  highlightWedgeIdx: number | null,
  now: number,
  confetti: readonly PixelConfetti[],
  vfxList: readonly PixelfxEffectEntity[]
) {
  ctx.clearRect(0, 0, WHEEL_SIZE, WHEEL_SIZE);
  ctx.imageSmoothingEnabled = false;

  const cx = WHEEL_CENTER;
  const cy = WHEEL_CENTER + 4;

  // 1. Ground pedestal shadow (crisp flat ellipse, no blur)
  ctx.fillStyle = 'rgba(40, 20, 8, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + WHEEL_OUTER_RADIUS + 8, 74, 9, 0, 0, TWO_PI);
  ctx.fill();

  // 2. Wooden Stand Base behind lower rim
  ctx.fillStyle = '#4a2511';
  ctx.fillRect(cx - 46, cy + WHEEL_OUTER_RADIUS - 12, 92, 18);
  ctx.fillStyle = '#783f1d';
  ctx.fillRect(cx - 42, cy + WHEEL_OUTER_RADIUS - 10, 84, 12);
  ctx.fillStyle = '#d99b26';
  ctx.fillRect(cx - 34, cy + WHEEL_OUTER_RADIUS - 6, 68, 4);

  // 3. Outer Dark Mahogany & Golden Brass Wheel Frame
  ctx.beginPath();
  ctx.arc(cx, cy, WHEEL_OUTER_RADIUS + 4, 0, TWO_PI);
  ctx.fillStyle = '#3d1c0a';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, WHEEL_OUTER_RADIUS, 0, TWO_PI);
  ctx.fillStyle = '#7c441e';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, WHEEL_OUTER_RADIUS - 4, 0, TWO_PI);
  ctx.strokeStyle = '#d99b26';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 4. 8 Colored Stardew-Wood / Gem Wedges
  for (let i = 0; i < WHEEL_WEDGES.length; i++) {
    const wedge = WHEEL_WEDGES[i];
    const a0 = wheelAngle + i * SLICE_ARC;
    const a1 = a0 + SLICE_ARC;
    const mid = (a0 + a1) / 2;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, WHEEL_INNER_RADIUS, a0, a1);
    ctx.closePath();
    ctx.fillStyle = wedge.bgColor;
    ctx.fill();

    // Inner decorative accent arc near outer edge of wedge
    ctx.beginPath();
    ctx.arc(cx, cy, WHEEL_INNER_RADIUS - 6, a0 + 0.04, a1 - 0.04);
    ctx.strokeStyle = wedge.rimColor;
    ctx.lineWidth = wedge.isJackpot ? 5 : 3;
    ctx.stroke();

    // Crisp flashing celebration overlay on winning wedge
    if (highlightWedgeIdx === i && Math.floor(now / 150) % 2 === 0) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, WHEEL_INNER_RADIUS, a0, a1);
      ctx.closePath();
      ctx.fillStyle = 'rgba(254, 249, 195, 0.34)';
      ctx.fill();
    }

    // Crisp wooden spoke divider
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(
      cx + Math.cos(a0) * WHEEL_INNER_RADIUS,
      cy + Math.sin(a0) * WHEEL_INNER_RADIUS
    );
    ctx.strokeStyle = '#3d1c0a';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Wedge prize label rotated neatly along radial midline
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(mid);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = wedge.isJackpot
      ? '900 13px "Inter", "Microsoft YaHei", sans-serif'
      : '800 13px "Inter", "Microsoft YaHei", sans-serif';

    // Crisp 1px dark outline behind text for high readability
    ctx.fillStyle = wedge.isJackpot ? '#450a0a' : 'rgba(255,255,255,0.28)';
    ctx.fillText(wedge.shortLabel, WHEEL_INNER_RADIUS - 14 + 1, 1);

    ctx.fillStyle = wedge.textColor;
    ctx.fillText(wedge.shortLabel, WHEEL_INNER_RADIUS - 14, 0);

    // Subtle pixel gem/dot closer to center hub
    ctx.fillStyle = wedge.rimColor;
    ctx.fillRect(34, -2, 5, 4);
    ctx.restore();
  }

  // Inner wood border around wedges
  ctx.beginPath();
  ctx.arc(cx, cy, WHEEL_INNER_RADIUS, 0, TWO_PI);
  ctx.strokeStyle = '#3d1c0a';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 5. 16 Brass Studs around the Outer Wooden Rim (rotate with wheel!)
  const studCount = 16;
  const studRadius = (WHEEL_OUTER_RADIUS + WHEEL_INNER_RADIUS) / 2;
  for (let s = 0; s < studCount; s++) {
    const a = wheelAngle + (s / studCount) * TWO_PI;
    const sx = cx + Math.cos(a) * studRadius;
    const sy = cy + Math.sin(a) * studRadius;

    ctx.beginPath();
    ctx.arc(sx, sy, 4.2, 0, TWO_PI);
    ctx.fillStyle = '#3d1c0a';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, TWO_PI);
    ctx.fillStyle = s % 2 === 0 ? '#fde047' : '#f59e0b';
    ctx.fill();

    // Crisp pixel specular dot
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(sx - 1.5), Math.round(sy - 1.5), 2, 2);
  }

  // 6. Center Stardew Brass & Wood Hub Cap
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, TWO_PI);
  ctx.fillStyle = '#3d1c0a';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 21, 0, TWO_PI);
  ctx.fillStyle = '#d99b26';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, TWO_PI);
  ctx.fillStyle = '#593318';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, TWO_PI);
  ctx.fillStyle = '#fde047';
  ctx.fill();

  // Center Honey Drop / Star Icon
  ctx.fillStyle = '#92400e';
  ctx.font = '900 14px "Inter", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', cx, cy + 1);

  // 7. Top Wooden Pointer Flapper (ticks dynamically when studs pass!)
  const pivotX = cx;
  const pivotY = 14;

  // Wooden mounting bracket at 12 o'clock
  ctx.fillStyle = '#3d1c0a';
  ctx.fillRect(pivotX - 16, 2, 32, 16);
  ctx.fillStyle = '#7c441e';
  ctx.fillRect(pivotX - 14, 4, 28, 12);
  ctx.fillStyle = '#d99b26';
  ctx.fillRect(pivotX - 12, 6, 24, 3);

  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(flapperAngle);

  // Pointer triangular wooden & crimson tongue
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.lineTo(10, -2);
  ctx.lineTo(4, 24);
  ctx.lineTo(0, 31);
  ctx.lineTo(-4, 24);
  ctx.closePath();
  ctx.fillStyle = '#3d1c0a';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.lineTo(7, 0);
  ctx.lineTo(2.5, 22);
  ctx.lineTo(0, 27);
  ctx.lineTo(-2.5, 22);
  ctx.closePath();
  ctx.fillStyle = '#dc2626';
  ctx.fill();

  // Golden center stripe on pointer
  ctx.fillStyle = '#fde047';
  ctx.fillRect(-1.5, 4, 3, 15);

  // Brass pivot rivet
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, TWO_PI);
  ctx.fillStyle = '#3d1c0a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, TWO_PI);
  ctx.fillStyle = '#fde047';
  ctx.fill();

  ctx.restore();

  // 8. Crisp Pixelfx Kinetic Bursts (zero blur)
  for (let i = 0; i < vfxList.length; i++) {
    drawPixelfxEffect(ctx, vfxList[i], now);
  }

  // 9. Crisp Pixel Confetti Squares & Stars
  for (let i = 0; i < confetti.length; i++) {
    const p = confetti[i];
    if (p.life <= 0) continue;
    if (p.isStar) {
      drawPixelStar(ctx, p.x, p.y, p.size, p.color);
    } else {
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      ctx.fillStyle = '#3d1c0a';
      ctx.fillRect(px - 1, py - 1, p.size + 2, p.size + 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(px, py, p.size, p.size);
    }
  }
}

// ---------------------------------------------------------------------------
// 7. Main Modal Component
// ---------------------------------------------------------------------------

export function DailyFortuneModal({ open, onClose }: DailyFortuneModalProps) {
  const [fortuneState, setFortuneState] = useState<DailyFortuneStorageState>(() =>
    loadDailyFortuneState()
  );
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [isShaking, setIsShaking] = useState(false);
  const [checkInRewardFlash, setCheckInRewardFlash] = useState<{
    base: number;
    bonus: number;
    total: number;
  } | null>(null);

  const [isSpinning, setIsSpinning] = useState(false);
  const [lastWheelWin, setLastWheelWin] = useState<{
    wedge: WheelWedge;
    wasFree: boolean;
  } | null>(null);
  const [wheelNotice, setWheelNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const rattleTimersRef = useRef<number[]>([]);
  const noticeTimerRef = useRef<number | null>(null);

  const wheelAngleRef = useRef<number>(0);
  const flapperAngleRef = useRef<number>(0);
  const lastTickWedgeRef = useRef<number>(-1);
  const lastTickSoundAtRef = useRef<number>(0);
  const highlightWedgeRef = useRef<number | null>(null);
  const highlightUntilRef = useRef<number>(0);
  const pendingSpinRef = useRef<PendingSpin | null>(null);
  const pendingSpinWasFreeRef = useRef<boolean>(false);
  const confettiRef = useRef<PixelConfetti[]>([]);
  const vfxRef = useRef<PixelfxEffectEntity[]>([]);
  const lastFrameTimeRef = useRef<number>(0);

  const todayStr = getTodayDateStr();
  const hasDrawnToday =
    fortuneState.lastFreeDate === todayStr && fortuneState.todayLot !== null;
  const hasFreeSpinToday = fortuneState.lastFreeSpinDate !== todayStr;

  const effectiveStreakPreview = useMemo(() => {
    if (fortuneState.lastFreeDate === todayStr) {
      return Math.max(1, fortuneState.streakDays);
    }
    if (fortuneState.lastFreeDate === getYesterdayDateStr()) {
      return fortuneState.streakDays;
    }
    return 0;
  }, [fortuneState.lastFreeDate, fortuneState.streakDays, todayStr]);

  const showNotice = useCallback((msg: string) => {
    setWheelNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setWheelNotice(null);
      noticeTimerRef.current = null;
    }, 2600);
  }, []);

  const spawnCelebrationBurst = useCallback((isBigWin: boolean, isJackpot: boolean) => {
    const count = isJackpot ? 56 : isBigWin ? 40 : 28;
    const spawned: PixelConfetti[] = [];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * TWO_PI;
      const spd = (isJackpot ? 115 : 85) + Math.random() * 140;
      spawned.push({
        x: WHEEL_CENTER + (Math.random() - 0.5) * 18,
        y: WHEEL_CENTER + (Math.random() - 0.5) * 18,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: i % 3 === 0 ? 4 : 3,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: 0.9 + Math.random() * 0.65,
        maxLife: 1.55,
        isStar: i % 4 === 0,
      });
    }
    confettiRef.current = [...confettiRef.current, ...spawned];

    const newVfx: PixelfxEffectEntity[] = [
      {
        kind: 'magicNova',
        x: WHEEL_CENTER,
        y: WHEEL_CENTER + 4,
        angle: 0,
        colorOuter: isJackpot ? '#ef4444' : '#f59e0b',
        colorCore: '#fef08a',
        scale: isJackpot ? 1.75 : isBigWin ? 1.45 : 1.15,
        life: 0.62,
        maxLife: 0.62,
        seed: Math.random(),
      },
    ];
    if (isJackpot || isBigWin) {
      newVfx.push({
        kind: 'critImpact',
        x: WHEEL_CENTER,
        y: 36,
        angle: Math.PI / 4,
        colorOuter: '#f59e0b',
        colorCore: '#fef08a',
        scale: isJackpot ? 1.5 : 1.15,
        life: 0.48,
        maxLife: 0.48,
        seed: Math.random(),
      });
    }
    vfxRef.current = [...vfxRef.current, ...newVfx];
  }, []);

  const settlePendingSpin = useCallback(
    (playAudioAndFx: boolean) => {
      const spin = pendingSpinRef.current;
      if (!spin) return;
      pendingSpinRef.current = null;
      wheelAngleRef.current = normalizeAngle(spin.targetAngle);

      const updatedCoins = addTownHoneyCoins(spin.winner.coins);
      const latest = loadDailyFortuneState();
      const nextState: DailyFortuneStorageState = {
        ...latest,
        totalSpins: latest.totalSpins + 1,
      };
      saveDailyFortuneState(nextState);

      if (playAudioAndFx) {
        setFortuneState(nextState);
        setHoneyCoins(updatedCoins);
        setIsSpinning(false);
        setLastWheelWin({
          wedge: spin.winner,
          wasFree: pendingSpinWasFreeRef.current,
        });
        highlightWedgeRef.current = spin.winnerIndex;
        highlightUntilRef.current = performance.now() + 2600;

        const isJackpot = Boolean(spin.winner.isJackpot);
        const isBigWin = spin.winner.coins >= 40;
        spawnCelebrationBurst(isBigWin, isJackpot);

        if (isJackpot || isBigWin) {
          soundEngine.playSecretUnlock();
        } else {
          soundEngine.playHeal();
        }
      }
    },
    [spawnCelebrationBurst]
  );

  const clearAllTimers = useCallback(() => {
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (rattleTimersRef.current.length > 0) {
      for (const id of rattleTimersRef.current) {
        window.clearTimeout(id);
      }
      rattleTimersRef.current = [];
    }
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
  }, []);

  // Sync live state whenever modal opens; clear transient timers/state on close
  useEffect(() => {
    if (!open) {
      clearAllTimers();
      setIsShaking(false);
      setWheelNotice(null);
      return;
    }
    setFortuneState(loadDailyFortuneState());
    setHoneyCoins(getTownHoneyCoins());
    setCheckInRewardFlash(null);
    setWheelNotice(null);
    const onStorage = () => {
      setFortuneState(loadDailyFortuneState());
      setHoneyCoins(getTownHoneyCoins());
    };
    const onCoinsChanged = () => {
      setHoneyCoins(getTownHoneyCoins());
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      clearAllTimers();
    };
  }, [open, clearAllTimers]);

  // ESC key dismissal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Canvas requestAnimationFrame loop (active only while open, cleaned up cleanly)
  useEffect(() => {
    if (!open) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (pendingSpinRef.current) {
        settlePendingSpin(false);
      }
      setIsSpinning(false);
      confettiRef.current = [];
      vfxRef.current = [];
      highlightWedgeRef.current = null;
      return;
    }

    lastFrameTimeRef.current = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTimeRef.current) / 1000));
      lastFrameTimeRef.current = now;

      // Update active spin physics (cubic ease-out)
      const spin = pendingSpinRef.current;
      if (spin) {
        const elapsed = now - spin.startTime;
        const progress = Math.min(1, Math.max(0, elapsed / spin.durationMs));
        const eased = 1 - Math.pow(1 - progress, 3);
        const currentAngle =
          spin.startAngle + (spin.targetAngle - spin.startAngle) * eased;
        wheelAngleRef.current = currentAngle;

        // Detect wedge boundary passing top pointer (-PI / 2) for rhythmic flapper tick
        const rel = normalizeAngle(-Math.PI / 2 - currentAngle);
        const currentWedge = Math.floor(rel / SLICE_ARC) % WHEEL_WEDGES.length;
        if (currentWedge !== lastTickWedgeRef.current) {
          lastTickWedgeRef.current = currentWedge;
          flapperAngleRef.current = -0.44;
          if (now - lastTickSoundAtRef.current >= 32) {
            lastTickSoundAtRef.current = now;
            soundEngine.playLampSwitch(currentWedge % 2 === 0);
          }
        }

        if (progress >= 1) {
          settlePendingSpin(true);
        }
      }

      // Spring-return flapper toward 0
      if (Math.abs(flapperAngleRef.current) > 0.004) {
        flapperAngleRef.current *= Math.pow(0.0008, dt);
      } else {
        flapperAngleRef.current = 0;
      }

      // Update confetti particles
      if (confettiRef.current.length > 0) {
        const alive: PixelConfetti[] = [];
        for (let i = 0; i < confettiRef.current.length; i++) {
          const p = confettiRef.current[i];
          p.life -= dt;
          if (p.life <= 0) continue;
          p.vy += 260 * dt;
          p.vx *= Math.pow(0.42, dt);
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          alive.push(p);
        }
        confettiRef.current = alive;
      }

      // Update Pixelfx kinetic bursts
      if (vfxRef.current.length > 0) {
        const aliveVfx: PixelfxEffectEntity[] = [];
        for (let i = 0; i < vfxRef.current.length; i++) {
          const fx = vfxRef.current[i];
          fx.life -= dt;
          if (fx.life > 0) aliveVfx.push(fx);
        }
        vfxRef.current = aliveVfx;
      }

      const activeHighlight =
        highlightWedgeRef.current !== null && now < highlightUntilRef.current
          ? highlightWedgeRef.current
          : null;

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderLuckyWheelCanvas(
            ctx,
            wheelAngleRef.current,
            flapperAngleRef.current,
            activeHighlight,
            now,
            confettiRef.current,
            vfxRef.current
          );
        }
      }

      rafRef.current = window.requestAnimationFrame(loop);
    };

    rafRef.current = window.requestAnimationFrame(loop);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (pendingSpinRef.current) {
        settlePendingSpin(false);
      }
    };
  }, [open, settlePendingSpin]);

  // Cleanup timers and RAF on unmount
  useEffect(() => {
    return () => {
      clearAllTimers();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [clearAllTimers]);

  // Draw Today's Free Fortune Slip
  const handleDrawDailyFortune = useCallback(() => {
    if (isShaking || hasDrawnToday) return;
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    for (const id of rattleTimersRef.current) {
      window.clearTimeout(id);
    }
    rattleTimersRef.current = [];

    setIsShaking(true);
    soundEngine.playSlash();

    // Subtle secondary rattle ticks mid-shake
    const t1 = window.setTimeout(() => {
      soundEngine.playLampSwitch(true);
    }, 210);
    const t2 = window.setTimeout(() => {
      soundEngine.playLampSwitch(false);
    }, 420);
    rattleTimersRef.current = [t1, t2];

    shakeTimerRef.current = window.setTimeout(() => {
      rattleTimersRef.current = [];
      const today = getTodayDateStr();
      const yesterday = getYesterdayDateStr();
      const current = loadDailyFortuneState();

      const nextStreak =
        current.lastFreeDate === yesterday
          ? current.streakDays + 1
          : current.lastFreeDate === today
            ? Math.max(1, current.streakDays)
            : 1;

      const slip = pickRandomFortuneSlip();
      const streakBonus =
        STREAK_BONUS_PER_DAY * Math.min(nextStreak, MAX_STREAK_BONUS_DAYS);
      const totalReward = BASE_CHECKIN_REWARD + streakBonus;

      const updatedCoins = addTownHoneyCoins(totalReward);
      const nextState: DailyFortuneStorageState = {
        ...current,
        lastFreeDate: today,
        streakDays: nextStreak,
        todayLot: slip,
      };
      saveDailyFortuneState(nextState);

      setFortuneState(nextState);
      setHoneyCoins(updatedCoins);
      setCheckInRewardFlash({
        base: BASE_CHECKIN_REWARD,
        bonus: streakBonus,
        total: totalReward,
      });
      setIsShaking(false);
      soundEngine.playSecretUnlock();
      shakeTimerRef.current = null;
    }, 680);
  }, [hasDrawnToday, isShaking]);

  // Spin the Lucky Wheel (Free once daily, then 18 🍯 per extra spin)
  const handleSpinWheel = useCallback(() => {
    if (isSpinning || pendingSpinRef.current) return;

    const today = getTodayDateStr();
    const current = loadDailyFortuneState();
    const isFree = current.lastFreeSpinDate !== today;

    if (isFree) {
      const nextState: DailyFortuneStorageState = {
        ...current,
        lastFreeSpinDate: today,
      };
      saveDailyFortuneState(nextState);
      setFortuneState(nextState);
    } else {
      const spendRes = spendTownHoneyCoinsLocal(EXTRA_SPIN_COST);
      if (!spendRes.ok) {
        soundEngine.playHurt();
        showNotice(`蜜罐币不足！需要 ${EXTRA_SPIN_COST} 🍯（当前 ${spendRes.coinsLeft} 🍯）`);
        return;
      }
      setHoneyCoins(spendRes.coinsLeft);
    }

    soundEngine.playClick();
    const { wedge, index } = pickWeightedWedge();
    const startAngle = normalizeAngle(wheelAngleRef.current);
    // Small natural offset within ±30% of slice so pointer stops authentically inside winning wedge
    const jitter = (Math.random() - 0.5) * SLICE_ARC * 0.6;
    const desiredMod = normalizeAngle(-Math.PI / 2 - (index + 0.5) * SLICE_ARC + jitter);
    const delta = normalizeAngle(desiredMod - startAngle);
    const extraTurns = 5 + Math.floor(Math.random() * 2);
    const targetAngle = startAngle + extraTurns * TWO_PI + delta;

    pendingSpinWasFreeRef.current = isFree;
    highlightWedgeRef.current = null;
    lastTickWedgeRef.current = -1;
    pendingSpinRef.current = {
      startAngle,
      targetAngle,
      startTime: performance.now(),
      durationMs: 3600 + Math.floor(Math.random() * 450),
      winner: wedge,
      winnerIndex: index,
    };
    setIsSpinning(true);
    setWheelNotice(null);
  }, [isSpinning, showNotice]);

  if (!open) return null;

  const activeSlip = hasDrawnToday ? fortuneState.todayLot : null;
  const activeTierStyle = activeSlip ? TIER_STYLES[activeSlip.tier] : null;
  const canAffordExtraSpin = honeyCoins >= EXTRA_SPIN_COST;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="东东小屋 · 每日像素签筒与幸运大转盘"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      <style>{`
        @keyframes fortuneBambooShake {
          0%, 100% { transform: rotate(0deg) translate(0, 0); }
          15% { transform: rotate(-10deg) translate(-3px, -2px); }
          30% { transform: rotate(10deg) translate(3px, -3px); }
          45% { transform: rotate(-8deg) translate(-2px, 1px); }
          60% { transform: rotate(8deg) translate(2px, -2px); }
          75% { transform: rotate(-5deg) translate(-1px, 0); }
          90% { transform: rotate(4deg) translate(1px, -1px); }
        }
        .fortune-bamboo-shake {
          transform-origin: bottom center;
          animation: fortuneBambooShake 0.34s ease-in-out infinite;
        }
      `}</style>

      {/* Cozy Stardew Wooden Shrine & Carnival Outer Frame */}
      <div
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden border-[4px] border-[#d99b26]"
        style={{
          background:
            'linear-gradient(180deg, #522816 0%, #3d1c0e 16%, #2e150b 100%)',
          boxShadow:
            '0 24px 64px rgba(0, 0, 0, 0.72), inset 0 0 0 2px rgba(254, 240, 138, 0.32)',
        }}
      >
        {/* Decorative Brass Corner Rivets */}
        <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />

        {/* ==================== Header ==================== */}
        <div
          className="relative px-4 sm:px-5 py-3 border-b-2 border-[#b4741a]/75 shrink-0"
          style={{
            background:
              'linear-gradient(135deg, #642f19 0%, #492010 55%, #37160b 100%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-[#fde047] via-[#f59e0b] to-[#b45309] border-2 border-[#fef08a] text-xl shrink-0">
                🎋
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-black tracking-wide text-[#fef3c7]">
                    东东小屋 · 每日像素签筒与幸运大转盘
                  </h2>
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#fbbf24]/20 text-[#fde68a] border border-[#fbbf24]/50">
                    <Sparkles className="w-3 h-3" />
                    每日福运
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-[#e7cba1] mt-0.5">
                  每日免费摇一支像素灵签领连签蜜罐币，再转一发幸运转盘试试欧气！
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Streak Pill */}
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#451a03]/80 border border-[#f97316]/60 text-xs font-extrabold text-[#fed7aa]">
                <Flame className="w-3.5 h-3.5 text-[#fb923c]" />
                <span>连签 {effectiveStreakPreview} 天</span>
              </div>

              {/* Unified Honey Coin Wallet */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#fef3c7] border-2 border-[#78350f] text-xs sm:text-sm font-black text-[#451a03]">
                <span>🍯</span>
                <span className="tabular-nums">{honeyCoins}</span>
              </div>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onClose();
                }}
                aria-label="关闭每日签筒与幸运转盘"
                className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#7c2d12] hover:bg-[#9a3412] text-[#fef3c7] border-2 border-[#d97706] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* ==================== Two-Column Cozy Content ==================== */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4 items-stretch">
            {/* ---------- LEFT PANEL: Daily Pixel Fortune Slip ---------- */}
            <section className="stardew-wood min-w-0 rounded-xl p-3.5 sm:p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#c89454]/70">
                  <div className="flex items-center gap-1.5">
                    <span className="text-lg">🎋</span>
                    <h3 className="text-sm sm:text-base font-black text-[#3d2210]">
                      每日福瑞像素签筒
                    </h3>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                      hasDrawnToday
                        ? 'bg-[#dcfce7] text-[#166534] border-[#86efac]'
                        : 'bg-[#fef08a] text-[#854d0e] border-[#eab308]'
                    }`}
                  >
                    {hasDrawnToday ? '✓ 今日已签到' : '🎁 免费 1 次'}
                  </span>
                </div>

                {/* 5-Day Streak Bonus Bar */}
                <div className="mt-2.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#fff8e7]/80 border border-[#c89454]/70">
                  <span className="text-[11px] font-bold text-[#6b3e1e]">
                    签到奖励：+20🍯 + 连签加成
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((day) => {
                      const lit = effectiveStreakPreview >= day;
                      return (
                        <span
                          key={day}
                          title={`连续第 ${day} 天：额外 +${day * STREAK_BONUS_PER_DAY}🍯`}
                          className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black border ${
                            lit
                              ? 'bg-[#f59e0b] text-[#fffbeb] border-[#92400e]'
                              : 'bg-[#f3e1bd] text-[#926139] border-[#cfa368]'
                          }`}
                        >
                          {day}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Cylinder or Revealed Fortune Slip */}
                {!activeSlip ? (
                  <div className="mt-3 flex flex-col items-center justify-center py-3 px-3 rounded-xl bg-[#fff8e7]/75 border-2 border-dashed border-[#c89454]">
                    <PixelBambooCylinder
                      isShaking={isShaking}
                      hasDrawnToday={false}
                      poppedStickColor="#dc2626"
                    />
                    <p className="mt-2 text-xs sm:text-sm font-bold text-[#593318] text-center">
                      {isShaking
                        ? '咔嗒咔嗒……竹签正在跳动，福运即将揭晓！'
                        : '轻摇像素竹签筒，抽取今日专属福瑞灵签'}
                    </p>
                    <p className="mt-1 text-[11px] text-[#85522a] text-center">
                      含 20 支定制程序员 / 学生 / 福瑞暖心签，抽签即领蜜罐币！
                    </p>
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-2.5">
                    {/* Compact Top Cylinder + Reward Banner */}
                    <div className="flex items-center gap-3 px-2.5 py-2 rounded-xl bg-[#fff8e7]/80 border border-[#c89454]">
                      <div className="w-16 h-16 shrink-0 flex items-center justify-center overflow-hidden">
                        <div className="scale-[0.44] origin-center">
                          <PixelBambooCylinder
                            isShaking={false}
                            hasDrawnToday={true}
                            poppedStickColor={activeSlip.luckyColor.hex}
                          />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-black border"
                            style={{
                              backgroundColor: activeTierStyle?.badgeBg,
                              color: activeTierStyle?.badgeText,
                              borderColor: activeTierStyle?.badgeBorder,
                            }}
                          >
                            {activeSlip.tierLabel}
                          </span>
                          <span className="text-[11px] font-bold text-[#7c4a21]">
                            {activeSlip.number} · {todayStr}
                          </span>
                        </div>
                        <div className="mt-0.5 text-base font-black text-[#3d2210] truncate">
                          「{activeSlip.title}」
                        </div>
                      </div>
                    </div>

                    {/* Fortune Parchment Slip Details */}
                    <div
                      className="rounded-xl overflow-hidden border-2 bg-[#fffdf5]"
                      style={{
                        borderColor: activeTierStyle?.cardBorder ?? '#b45309',
                      }}
                    >
                      <div
                        className="px-3 py-1.5 flex items-center justify-between text-xs font-black text-[#fffbeb]"
                        style={{
                          background: activeTierStyle?.headerGrad,
                        }}
                      >
                        <span>📜 今日像素运势详签</span>
                        <span className="inline-flex items-center gap-1.5 bg-black/20 px-2 py-0.5 rounded-full text-[11px]">
                          <span
                            className="w-2.5 h-2.5 rounded-sm border border-white/80 inline-block"
                            style={{ backgroundColor: activeSlip.luckyColor.hex }}
                          />
                          幸运色：{activeSlip.luckyColor.name}
                        </span>
                      </div>

                      <div className="p-3 space-y-2 text-xs">
                        {/* 宜 */}
                        <div className="flex items-start gap-2 rounded-lg bg-[#ecfdf5] border border-[#86efac] px-2.5 py-1.5">
                          <span className="shrink-0 w-5 h-5 rounded-md bg-[#16a34a] text-white font-black flex items-center justify-center text-[11px]">
                            宜
                          </span>
                          <p className="text-[#14532d] font-bold leading-snug pt-0.5">
                            {activeSlip.yi}
                          </p>
                        </div>

                        {/* 忌 */}
                        <div className="flex items-start gap-2 rounded-lg bg-[#fff1f2] border border-[#fda4af] px-2.5 py-1.5">
                          <span className="shrink-0 w-5 h-5 rounded-md bg-[#e11d48] text-white font-black flex items-center justify-center text-[11px]">
                            忌
                          </span>
                          <p className="text-[#881337] font-bold leading-snug pt-0.5">
                            {activeSlip.ji}
                          </p>
                        </div>

                        {/* 今日暖心寄语 */}
                        <div className="rounded-lg bg-[#fef9c3]/70 border border-[#eab308]/60 px-2.5 py-2">
                          <div className="text-[11px] font-black text-[#92400e] mb-0.5">
                            💌 今日暖心寄语
                          </div>
                          <p className="text-[#451a03] font-medium leading-relaxed">
                            {activeSlip.message}
                          </p>
                        </div>
                      </div>
                    </div>

                    {checkInRewardFlash && (
                      <div className="flex flex-wrap items-center justify-between gap-1 px-3 py-1.5 rounded-lg bg-[#fef08a] border-2 border-[#d97706] text-xs font-black text-[#78350f]">
                        <span>🎉 每日签到奖励已入账！</span>
                        <span>
                          +{checkInRewardFlash.base}🍯 基础 + {checkInRewardFlash.bonus}🍯 连签 ={' '}
                          <span className="text-[#b91c1c]">+{checkInRewardFlash.total}🍯</span>
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Draw Action Footer */}
              <div className="pt-1">
                {!hasDrawnToday ? (
                  <button
                    type="button"
                    disabled={isShaking}
                    onClick={handleDrawDailyFortune}
                    className="stardew-btn w-full py-2.5 px-4 rounded-xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {isShaking
                        ? '正在摇晃像素签筒...'
                        : `摇一摇抽今日免费签（领 +${
                            BASE_CHECKIN_REWARD +
                            STREAK_BONUS_PER_DAY *
                              Math.min(effectiveStreakPreview + 1, MAX_STREAK_BONUS_DAYS)
                          } 🍯）`}
                    </span>
                  </button>
                ) : (
                  <div className="w-full py-2 px-3 rounded-xl bg-[#e6c790] border-2 border-[#a8753c] text-center text-xs font-extrabold text-[#593318]">
                    🌙 今日灵签已珍藏，明天 00:00 刷新新一支签并续写连签！
                  </div>
                )}
              </div>
            </section>

            {/* ---------- RIGHT PANEL: Pixel Lucky Wheel ---------- */}
            <section className="stardew-wood min-w-0 rounded-xl p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#c89454]/70">
                  <div className="flex items-center gap-1.5">
                    <span className="text-lg">🎡</span>
                    <h3 className="text-sm sm:text-base font-black text-[#3d2210]">
                      像素幸运大转盘
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#fff8e7] text-[#6b3e1e] border border-[#c89454]">
                      累计 {fortuneState.totalSpins} 转
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                        hasFreeSpinToday
                          ? 'bg-[#dcfce7] text-[#166534] border-[#22c55e]'
                          : 'bg-[#fde68a] text-[#78350f] border-[#d97706]'
                      }`}
                    >
                      {hasFreeSpinToday ? '🎁 免费 1 转' : `${EXTRA_SPIN_COST}🍯 / 转`}
                    </span>
                  </div>
                </div>

                {/* Crisp 300×300 Zero-Blur Canvas Wheel */}
                <div className="mt-2 flex flex-col items-center justify-center">
                  <div className="relative max-w-full rounded-2xl p-1.5 bg-[#451e0f]/90 border-2 border-[#8c5228]">
                    <canvas
                      ref={canvasRef}
                      width={WHEEL_SIZE}
                      height={WHEEL_SIZE}
                      className="block w-[240px] h-[240px] sm:w-[256px] sm:h-[256px] lg:w-[280px] lg:h-[280px] max-w-full aspect-square pixel-art"
                    />
                  </div>
                </div>

                {/* Result Banner / Friendly Info */}
                <div className="mt-2 min-h-[38px] flex items-center justify-center">
                  {wheelNotice ? (
                    <div className="w-full px-3 py-1.5 rounded-lg bg-[#fee2e2] border border-[#ef4444] text-xs font-black text-[#991b1b] text-center">
                      {wheelNotice}
                    </div>
                  ) : lastWheelWin ? (
                    <div
                      className={`w-full px-3 py-1.5 rounded-lg border-2 text-xs font-black text-center flex items-center justify-center gap-1.5 ${
                        lastWheelWin.wedge.isJackpot
                          ? 'bg-[#fef08a] border-[#dc2626] text-[#991b1b]'
                          : 'bg-[#ecfdf5] border-[#16a34a] text-[#14532d]'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>
                        {lastWheelWin.wasFree ? '每日免费转盘命中：' : '幸运加转命中：'}
                        {lastWheelWin.wedge.fullLabel}！
                      </span>
                    </div>
                  ) : (
                    <div className="w-full px-3 py-1.5 rounded-lg bg-[#fff8e7]/80 border border-[#c89454]/80 text-[11px] font-bold text-[#6b3e1e] text-center">
                      含 8 格蜜罐宝藏 · 最高 <span className="text-[#b91c1c] font-black">👑 +88🍯 大奖</span> · 每日赠送 1 次免费转盘
                    </div>
                  )}
                </div>
              </div>

              {/* Spin Button */}
              <div className="pt-1">
                <button
                  type="button"
                  disabled={isSpinning || (!hasFreeSpinToday && !canAffordExtraSpin)}
                  onClick={handleSpinWheel}
                  className={`stardew-btn w-full py-2.5 px-4 rounded-xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                    hasFreeSpinToday
                      ? '!bg-gradient-to-b !from-[#86efac] !to-[#22c55e] !text-[#052e16]'
                      : ''
                  }`}
                >
                  <RotateCw
                    className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {isSpinning
                      ? '幸运转盘飞速旋转中...'
                      : hasFreeSpinToday
                        ? '🎡 免费转动今日幸运大转盘！'
                        : canAffordExtraSpin
                          ? `🎡 花费 ${EXTRA_SPIN_COST} 🍯 再转一次（试试手气！）`
                          : `蜜罐币不足（需要 ${EXTRA_SPIN_COST} 🍯）`}
                  </span>
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
