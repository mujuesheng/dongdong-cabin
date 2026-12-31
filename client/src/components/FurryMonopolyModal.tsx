import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Coins,
  Crown,
  Dice5,
  FastForward,
  Info,
  RotateCcw,
  ScrollText,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { type CharacterConfig } from '../lib/character';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { StorySpeakerPortrait, resolvePlayerPortraitSpeakerId } from './PixelPortrait';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';

export interface FurryMonopolyModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

// ---------------------------------------------------------------------------
// 1. Types & Constants
// ---------------------------------------------------------------------------

type DifficultyId = 'easy' | 'classic' | 'tycoon';
type TileKind = 'start' | 'property' | 'fate' | 'chance' | 'rest';
type PlayerId = 'player' | 'fox' | 'corgi';
type DistrictId =
  | 'special'
  | 'lakeside'
  | 'station'
  | 'sakura'
  | 'nightmarket'
  | 'garden'
  | 'cyber'
  | 'royal';

interface DifficultyMeta {
  readonly id: DifficultyId;
  readonly label: string;
  readonly badge: string;
  readonly icon: PixelUiIconName;
  readonly rounds: number;
  readonly rewardHoney: number;
  readonly playerStartCash: number;
  readonly aiStartCash: number;
  readonly aiReserve: number;
  readonly desc: string;
}

interface BoardTileDef {
  readonly index: number;
  readonly row: number; // 0..5 in 6x6 grid
  readonly col: number; // 0..5 in 6x6 grid
  readonly name: string;
  readonly shortName: string;
  readonly compactName: string;
  readonly icon: PixelUiIconName;
  readonly kind: TileKind;
  readonly district: DistrictId;
  readonly bandColor: string;
  readonly tileBg: string;
  readonly price?: number;
  readonly rents?: readonly [number, number, number]; // Lv1, Lv2, Lv3
  readonly upgradeCosts?: readonly [number, number]; // Lv1->2, Lv2->3
  readonly isLandmark?: boolean;
  readonly subtitle?: string;
}

interface PropertyState {
  ownerId: PlayerId;
  level: 1 | 2 | 3;
}

interface PlayerState {
  readonly id: PlayerId;
  readonly name: string;
  readonly shortTag: string;
  readonly icon: PixelUiIconName;
  readonly isAI: boolean;
  readonly color: string;
  readonly ringClass: string;
  readonly badgeBg: string;
  readonly personality: 'human' | 'aggressive' | 'builder';
  pos: number;
  cash: number;
  bankrupt: boolean;
  bankruptOrder: number;
}

interface LogEntry {
  readonly id: number;
  readonly round: number;
  readonly icon: PixelUiIconName;
  readonly text: string;
  readonly tone: 'neutral' | 'good' | 'bad' | 'event' | 'gold';
}

interface PendingDecision {
  readonly type: 'buy' | 'upgrade';
  readonly tileIndex: number;
  readonly cost: number;
  readonly nextLevel: 1 | 2 | 3;
  readonly currentRent: number;
  readonly nextRent: number;
}

interface EventBanner {
  readonly id: number;
  readonly icon: PixelUiIconName;
  readonly title: string;
  readonly subtitle: string;
  readonly tone: 'gold' | 'emerald' | 'rose' | 'violet' | 'sky';
}

interface MonopolySaveData {
  wins: number;
  gamesPlayed: number;
  bestNetWorth: number;
}

interface FateChanceCard {
  readonly id: string;
  readonly deck: 'fate' | 'chance';
  readonly icon: PixelUiIconName;
  readonly title: string;
  readonly desc: string;
  readonly effect:
    | { kind: 'cash'; delta: number }
    | { kind: 'perProperty'; deltaPerProp: number; minAbs: number; maxAbs: number }
    | { kind: 'collectFromRivals'; amount: number }
    | { kind: 'teleport'; targetTile: number; bonus: number }
    | { kind: 'moveBack'; steps: number }
    | { kind: 'extraTurn' };
}

type MatchPhase =
  | 'lobby'
  | 'ready_roll'
  | 'rolling'
  | 'moving'
  | 'decision'
  | 'resolving'
  | 'gameover';

interface MonopolyGameState {
  phase: MatchPhase;
  difficulty: DifficultyId;
  round: number;
  maxRounds: number;
  turnIndex: number; // 0..2
  diceValue: number;
  extraTurnQueued: boolean;
  players: PlayerState[];
  properties: Record<number, PropertyState>;
  pendingDecision: PendingDecision | null;
  pendingTargetTile?: number | null;
  pendingPassStartBonus?: boolean;
  banner: EventBanner | null;
  logs: LogEntry[];
  bankruptCounter: number;
  rewardEarned: number;
  rewardStorageFailed?: boolean;
  placement: number; // 1 | 2 | 3
}

const STORAGE_KEY = 'dongdong_monopoly_best_v1';
const SPEED_STORAGE_KEY = 'dongdong_monopoly_speed_v1';
const LEVEL_LABELS: Readonly<Record<1 | 2 | 3, string>> = {
  1: 'Lv.1 小摊',
  2: 'Lv.2 精品店',
  3: 'Lv.3 地标大厦',
};
const LEVEL_STARS: Readonly<Record<1 | 2 | 3, string>> = {
  1: '★',
  2: '★★',
  3: '★★★',
};

const DIFFICULTIES: readonly DifficultyMeta[] = [
  {
    id: 'easy',
    label: '轻松街区',
    badge: '12回合 · +35 蜜罐币',
    icon: 'spring',
    rounds: 12,
    rewardHoney: 35,
    playerStartCash: 1450,
    aiStartCash: 1250,
    aiReserve: 210,
    desc: '开局资金充裕，轻松环游买地收租！',
  },
  {
    id: 'classic',
    label: '经典商战',
    badge: '16回合 · +60 蜜罐币',
    icon: 'trophy',
    rounds: 16,
    rewardHoney: 60,
    playerStartCash: 1300,
    aiStartCash: 1300,
    aiReserve: 120,
    desc: '公平起跑，与阿东和柯基教官斗智斗勇！',
  },
  {
    id: 'tycoon',
    label: '大亨争霸',
    badge: '20回合 · +100 蜜罐币',
    icon: 'crown',
    rounds: 20,
    rewardHoney: 100,
    playerStartCash: 1200,
    aiStartCash: 1380,
    aiReserve: 60,
    desc: '高强度满级地标对决，夺冠赢丰厚蜜罐币！',
  },
] as const;

const BOARD_TILES: readonly BoardTileDef[] = [
  // Top Row (Left -> Right): 0..5
  {
    index: 0,
    row: 0,
    col: 0,
    name: '起点小屋',
    shortName: '起点小屋',
    compactName: '起点',
    icon: 'door',
    kind: 'start',
    district: 'special',
    bandColor: '#f59e0b',
    tileBg: 'from-[#3a2514] to-[#1b1224]',
    subtitle: '经过/抵达 +300',
  },
  {
    index: 1,
    row: 0,
    col: 1,
    name: '绒溪鱼塘',
    shortName: '绒溪鱼塘',
    compactName: '鱼塘',
    icon: 'rain',
    kind: 'property',
    district: 'lakeside',
    bandColor: '#10b981',
    tileBg: 'from-[#1f2c24] to-[#1b1224]',
    price: 140,
    rents: [35, 80, 150],
    upgradeCosts: [90, 130],
  },
  {
    index: 2,
    row: 0,
    col: 2,
    name: '像素农场',
    shortName: '像素农场',
    compactName: '农场',
    icon: 'sun',
    kind: 'property',
    district: 'lakeside',
    bandColor: '#10b981',
    tileBg: 'from-[#1f2c24] to-[#1b1224]',
    price: 160,
    rents: [40, 90, 170],
    upgradeCosts: [100, 140],
  },
  {
    index: 3,
    row: 0,
    col: 3,
    name: '命运卡',
    shortName: '命运卡',
    compactName: '命运',
    icon: 'fortune',
    kind: 'fate',
    district: 'special',
    bandColor: '#a855f7',
    tileBg: 'from-[#2d1e36] to-[#1b1224]',
    subtitle: '小镇奇遇',
  },
  {
    index: 4,
    row: 0,
    col: 4,
    name: '森林车站',
    shortName: '森林车站',
    compactName: '车站',
    icon: 'map',
    kind: 'property',
    district: 'station',
    bandColor: '#0ea5e9',
    tileBg: 'from-[#1e2733] to-[#1b1224]',
    price: 200,
    rents: [55, 115, 210],
    upgradeCosts: [130, 180],
    isLandmark: true,
    subtitle: '地标联运',
  },
  {
    index: 5,
    row: 0,
    col: 5,
    name: '樱花温泉',
    shortName: '樱花温泉',
    compactName: '温泉',
    icon: 'spring',
    kind: 'property',
    district: 'sakura',
    bandColor: '#ec4899',
    tileBg: 'from-[#331d29] to-[#1b1224]',
    price: 220,
    rents: [55, 125, 230],
    upgradeCosts: [140, 200],
  },
  // Right Column (Top -> Bottom): 6..9
  {
    index: 6,
    row: 1,
    col: 5,
    name: '草莓甜品屋',
    shortName: '草莓甜品',
    compactName: '甜品屋',
    icon: 'summer',
    kind: 'property',
    district: 'sakura',
    bandColor: '#ec4899',
    tileBg: 'from-[#331d29] to-[#1b1224]',
    price: 240,
    rents: [60, 135, 250],
    upgradeCosts: [150, 210],
  },
  {
    index: 7,
    row: 2,
    col: 5,
    name: '机会卡',
    shortName: '机会卡',
    compactName: '机会',
    icon: 'sparkle',
    kind: 'chance',
    district: 'special',
    bandColor: '#22c55e',
    tileBg: 'from-[#1f2d22] to-[#1b1224]',
    subtitle: '幸运商机',
  },
  {
    index: 8,
    row: 3,
    col: 5,
    name: '蓝熊猫拉面馆',
    shortName: '蓝熊猫面馆',
    compactName: '拉面馆',
    icon: 'honey',
    kind: 'property',
    district: 'nightmarket',
    bandColor: '#f97316',
    tileBg: 'from-[#362216] to-[#1b1224]',
    price: 260,
    rents: [65, 145, 270],
    upgradeCosts: [160, 230],
  },
  {
    index: 9,
    row: 4,
    col: 5,
    name: '夜市扭蛋屋',
    shortName: '夜市扭蛋',
    compactName: '扭蛋屋',
    icon: 'arcade',
    kind: 'property',
    district: 'nightmarket',
    bandColor: '#f97316',
    tileBg: 'from-[#362216] to-[#1b1224]',
    price: 280,
    rents: [70, 155, 290],
    upgradeCosts: [180, 250],
  },
  // Bottom Row (Right -> Left): 10..15
  {
    index: 10,
    row: 5,
    col: 5,
    name: '温泉休息亭',
    shortName: '温泉亭',
    compactName: '休息亭',
    icon: 'sunset',
    kind: 'rest',
    district: 'special',
    bandColor: '#14b8a6',
    tileBg: 'from-[#1d2c2b] to-[#1b1224]',
    subtitle: '热茶 +100',
  },
  {
    index: 11,
    row: 5,
    col: 4,
    name: '星穹茶室',
    shortName: '星穹茶室',
    compactName: '茶室',
    icon: 'decor',
    kind: 'property',
    district: 'garden',
    bandColor: '#84cc16',
    tileBg: 'from-[#282d1b] to-[#1b1224]',
    price: 300,
    rents: [75, 165, 310],
    upgradeCosts: [190, 260],
  },
  {
    index: 12,
    row: 5,
    col: 3,
    name: '八音盒工坊',
    shortName: '八音工坊',
    compactName: '八音盒',
    icon: 'musicbox',
    kind: 'property',
    district: 'garden',
    bandColor: '#84cc16',
    tileBg: 'from-[#282d1b] to-[#1b1224]',
    price: 320,
    rents: [80, 180, 335],
    upgradeCosts: [200, 280],
  },
  {
    index: 13,
    row: 5,
    col: 2,
    name: '命运卡',
    shortName: '命运卡',
    compactName: '命运',
    icon: 'fortune',
    kind: 'fate',
    district: 'special',
    bandColor: '#a855f7',
    tileBg: 'from-[#2d1e36] to-[#1b1224]',
    subtitle: '小镇奇遇',
  },
  {
    index: 14,
    row: 5,
    col: 1,
    name: '地牢秘境门',
    shortName: '地牢秘境',
    compactName: '秘境门',
    icon: 'sword',
    kind: 'property',
    district: 'cyber',
    bandColor: '#8b5cf6',
    tileBg: 'from-[#291e38] to-[#1b1224]',
    price: 360,
    rents: [90, 200, 375],
    upgradeCosts: [220, 310],
    isLandmark: true,
    subtitle: '秘境地标',
  },
  {
    index: 15,
    row: 5,
    col: 0,
    name: '午夜404塔',
    shortName: '午夜404',
    compactName: '404塔',
    icon: 'star',
    kind: 'property',
    district: 'cyber',
    bandColor: '#8b5cf6',
    tileBg: 'from-[#291e38] to-[#1b1224]',
    price: 380,
    rents: [95, 215, 400],
    upgradeCosts: [240, 330],
  },
  // Left Column (Bottom -> Top): 16..19
  {
    index: 16,
    row: 4,
    col: 0,
    name: '赛博电竞馆',
    shortName: '赛博电竞',
    compactName: '电竞馆',
    icon: 'gamepad',
    kind: 'property',
    district: 'cyber',
    bandColor: '#8b5cf6',
    tileBg: 'from-[#291e38] to-[#1b1224]',
    price: 400,
    rents: [105, 230, 430],
    upgradeCosts: [250, 350],
  },
  {
    index: 17,
    row: 3,
    col: 0,
    name: '机会卡',
    shortName: '机会卡',
    compactName: '机会',
    icon: 'sparkle',
    kind: 'chance',
    district: 'special',
    bandColor: '#22c55e',
    tileBg: 'from-[#1f2d22] to-[#1b1224]',
    subtitle: '幸运商机',
  },
  {
    index: 18,
    row: 2,
    col: 0,
    name: '星穹观星台',
    shortName: '观星台',
    compactName: '观星台',
    icon: 'compass',
    kind: 'property',
    district: 'royal',
    bandColor: '#eab308',
    tileBg: 'from-[#3a2a15] to-[#1b1224]',
    price: 440,
    rents: [115, 260, 480],
    upgradeCosts: [280, 380],
    isLandmark: true,
    subtitle: '星穹地标',
  },
  {
    index: 19,
    row: 1,
    col: 0,
    name: EDITION.isPureGame ? '福瑞黄金城堡' : '东东黄金城堡',
    shortName: '黄金城堡',
    compactName: '金城堡',
    icon: 'crown',
    kind: 'property',
    district: 'royal',
    bandColor: '#eab308',
    tileBg: 'from-[#422f14] to-[#24161a]',
    price: 500,
    rents: [145, 320, 580],
    upgradeCosts: [320, 440],
    isLandmark: true,
    subtitle: '至尊地标',
  },
] as const;

const FATE_CARDS: readonly FateChanceCard[] = [
  {
    id: 'fate_fish',
    deck: 'fate',
    icon: 'rain',
    title: '绒溪锦鲤大丰收',
    desc: '帮鱼塘捞起稀世锦鲤，获得小镇奖金 +180 金币！',
    effect: { kind: 'cash', delta: 180 },
  },
  {
    id: 'fate_ramen',
    deck: 'fate',
    icon: 'honey',
    title: '拉面馆试吃官',
    desc: '写下满分像素美食点评，收到稿费 +130 金币！',
    effect: { kind: 'cash', delta: 130 },
  },
  {
    id: 'fate_mayor',
    deck: 'fate',
    icon: 'chest',
    title: EDITION.isPureGame ? '小镇镇长分红' : '东东镇长分红',
    desc: '小镇年度盈余普发福利，领取 +150 金币！',
    effect: { kind: 'cash', delta: 150 },
  },
  {
    id: 'fate_cat',
    deck: 'fate',
    icon: 'paw',
    title: '小橘打翻蜜糖罐',
    desc: '买一罐新蜂蜜赔给老板，支出 -90 金币。',
    effect: { kind: 'cash', delta: -90 },
  },
  {
    id: 'fate_repair',
    deck: 'fate',
    icon: 'settings',
    title: '店铺春季翻新',
    desc: '每处名下店铺缴纳维护费 35 金币（最少 60，最高 160）。',
    effect: { kind: 'perProperty', deltaPerProp: -35, minAbs: 60, maxAbs: 160 },
  },
  {
    id: 'fate_train',
    deck: 'fate',
    icon: 'map',
    title: '森林快车直达起点',
    desc: '搭乘蒸汽小火车直奔起点小屋，立领 +300 金币！',
    effect: { kind: 'teleport', targetTile: 0, bonus: 300 },
  },
  {
    id: 'fate_404',
    deck: 'fate',
    icon: 'skull',
    title: '午夜404小小恶作剧',
    desc: '像素路标被调皮幽灵转反了，后退 2 格！',
    effect: { kind: 'moveBack', steps: 2 },
  },
  {
    id: 'fate_festival',
    deck: 'fate',
    icon: 'firework',
    title: '夜市摊主联欢',
    desc: '你主持小镇夜市抽奖，每位对手为你捧场 +60 金币！',
    effect: { kind: 'collectFromRivals', amount: 60 },
  },
];

const CHANCE_CARDS: readonly FateChanceCard[] = [
  {
    id: 'chance_gacha',
    deck: 'chance',
    icon: 'treasure',
    title: '扭蛋抽出隐藏款！',
    desc: '收藏家高价求购多出的手办，大赚 +220 金币！',
    effect: { kind: 'cash', delta: 220 },
  },
  {
    id: 'chance_double',
    deck: 'chance',
    icon: 'sparkle',
    title: '幸运连击骰子！',
    desc: '福瑞欧气爆发！本回合结束后额外再掷一次骰子！',
    effect: { kind: 'extraTurn' },
  },
  {
    id: 'chance_award',
    deck: 'chance',
    icon: 'trophy',
    title: '金牌店主表彰',
    desc: '名下每处地产获颁 +55 金币补贴（保底 +100，上限 +280）！',
    effect: { kind: 'perProperty', deltaPerProp: 55, minAbs: 100, maxAbs: 280 },
  },
  {
    id: 'chance_onsen',
    deck: 'chance',
    icon: 'sunset',
    title: '温泉贵宾接送券',
    desc: '免费专车直达温泉休息亭，品尝热茶 +120 金币！',
    effect: { kind: 'teleport', targetTile: 10, bonus: 120 },
  },
  {
    id: 'chance_berry',
    deck: 'chance',
    icon: 'summer',
    title: '草莓圣代爆单',
    desc: '限定甜品登上小镇热搜，进账 +160 金币！',
    effect: { kind: 'cash', delta: 160 },
  },
  {
    id: 'chance_tax',
    deck: 'chance',
    icon: 'coin',
    title: '繁华街区灯饰费',
    desc: '为夜市点亮暖黄霓虹彩灯，捐助 -110 金币。',
    effect: { kind: 'cash', delta: -110 },
  },
  {
    id: 'chance_redpacket',
    deck: 'chance',
    icon: 'mail',
    title: '毛茸茸邻里红包',
    desc: '每位活跃对手向你发送开业祝贺红包 +70 金币！',
    effect: { kind: 'collectFromRivals', amount: 70 },
  },
  {
    id: 'chance_castle',
    deck: 'chance',
    icon: 'crown',
    title: '星穹快线·黄金城堡',
    desc: `获得贵宾邀请函，立刻瞬移至 ${EDITION.isPureGame ? '福瑞黄金城堡' : '东东黄金城堡'} 并触发地块！`,
    effect: { kind: 'teleport', targetTile: 19, bonus: 0 },
  },
];

// ---------------------------------------------------------------------------
// 2. Pure Helpers & Persistence
// ---------------------------------------------------------------------------

function loadMonopolySave(): MonopolySaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { wins: 0, gamesPlayed: 0, bestNetWorth: 0 };
    const parsed = JSON.parse(raw) as Partial<MonopolySaveData> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { wins: 0, gamesPlayed: 0, bestNetWorth: 0 };
    }
    return {
      wins: typeof parsed.wins === 'number' && Number.isFinite(parsed.wins) ? Math.max(0, Math.floor(parsed.wins)) : 0,
      gamesPlayed:
        typeof parsed.gamesPlayed === 'number' && Number.isFinite(parsed.gamesPlayed)
          ? Math.max(0, Math.floor(parsed.gamesPlayed))
          : 0,
      bestNetWorth:
        typeof parsed.bestNetWorth === 'number' && Number.isFinite(parsed.bestNetWorth)
          ? Math.max(0, Math.floor(parsed.bestNetWorth))
          : 0,
    };
  } catch {
    return { wins: 0, gamesPlayed: 0, bestNetWorth: 0 };
  }
}

function saveMonopolySave(data: MonopolySaveData): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:achievement-check'));
      } catch {}
    }
    return true;
  } catch {
    // ignore quota errors
    return false;
  }
}

function loadMonopolyFastMode(): boolean {
  try {
    return window.localStorage.getItem(SPEED_STORAGE_KEY) === '2x';
  } catch {
    return false;
  }
}

function saveMonopolyFastMode(fast: boolean): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(SPEED_STORAGE_KEY, fast ? '2x' : '1x');
    return true;
  } catch {
    // ignore quota errors
    return false;
  }
}

function getDifficultyMeta(id: DifficultyId): DifficultyMeta {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
}

function getPropertyInvestedValue(tile: BoardTileDef, level: 1 | 2 | 3): number {
  const base = tile.price ?? 0;
  const up1 = tile.upgradeCosts?.[0] ?? 0;
  const up2 = tile.upgradeCosts?.[1] ?? 0;
  if (level === 1) return base;
  if (level === 2) return base + up1;
  return base + up1 + up2;
}

function getPlayerPropertyValue(
  playerId: PlayerId,
  properties: Record<number, PropertyState>
): number {
  let total = 0;
  for (const [idxStr, prop] of Object.entries(properties)) {
    if (prop.ownerId !== playerId) continue;
    const tile = BOARD_TILES[Number(idxStr)];
    if (!tile) continue;
    total += getPropertyInvestedValue(tile, prop.level);
  }
  return total;
}

function getPlayerPropertyCount(
  playerId: PlayerId,
  properties: Record<number, PropertyState>
): number {
  let count = 0;
  for (const prop of Object.values(properties)) {
    if (prop.ownerId === playerId) count++;
  }
  return count;
}

function getPlayerNetWorth(
  player: PlayerState,
  properties: Record<number, PropertyState>
): number {
  if (player.bankrupt) return 0;
  return player.cash + getPlayerPropertyValue(player.id, properties);
}

function computeTileRent(
  tile: BoardTileDef,
  level: 1 | 2 | 3,
  ownerId: PlayerId,
  properties: Record<number, PropertyState>
): { rent: number; bonusLabel: string | null } {
  if (!tile.rents) return { rent: 0, bonusLabel: null };
  const base = tile.rents[level - 1];

  // Station / Landmark synergy: owning multiple landmarks boosts rent!
  if (tile.isLandmark) {
    let ownedLandmarks = 0;
    for (const t of BOARD_TILES) {
      if (t.isLandmark && properties[t.index]?.ownerId === ownerId) {
        ownedLandmarks++;
      }
    }
    if (ownedLandmarks >= 2) {
      const mult = 1 + (ownedLandmarks - 1) * 0.4;
      return {
        rent: Math.round((base * mult) / 5) * 5,
        bonusLabel: `地标联运×${ownedLandmarks}`,
      };
    }
  }

  // District monopoly synergy (+25% if owning all tiles in the same district)
  if (tile.district !== 'special' && tile.district !== 'station') {
    const districtTiles = BOARD_TILES.filter((t) => t.district === tile.district);
    if (
      districtTiles.length >= 2 &&
      districtTiles.every((t) => properties[t.index]?.ownerId === ownerId)
    ) {
      return {
        rent: Math.round((base * 1.25) / 5) * 5,
        bonusLabel: '同街区垄断+25%',
      };
    }
  }

  return { rent: base, bonusLabel: null };
}

function getSortedRankings(
  players: PlayerState[],
  properties: Record<number, PropertyState>
): PlayerState[] {
  return [...players].sort((a, b) => {
    if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
    if (a.bankrupt && b.bankrupt) return b.bankruptOrder - a.bankruptOrder;
    const nwDiff = getPlayerNetWorth(b, properties) - getPlayerNetWorth(a, properties);
    if (nwDiff !== 0) return nwDiff;
    return b.cash - a.cash;
  });
}

function createInitialPlayers(
  character: CharacterConfig,
  difficulty: DifficultyId
): PlayerState[] {
  const meta = getDifficultyMeta(difficulty);
  const shortNick = (character.nickname || '小镇旅人').slice(0, 10);

  return [
    {
      id: 'player',
      name: shortNick,
      shortTag: '你',
      icon: 'paw',
      isAI: false,
      color: '#10b981',
      ringClass: 'ring-emerald-400',
      badgeBg: 'bg-emerald-500',
      personality: 'human',
      pos: 0,
      cash: meta.playerStartCash,
      bankrupt: false,
      bankruptOrder: 0,
    },
    {
      id: 'fox',
      name: '赤狐阿东',
      shortTag: '狐',
      icon: 'star',
      isAI: true,
      color: '#f97316',
      ringClass: 'ring-orange-400',
      badgeBg: 'bg-orange-500',
      personality: 'aggressive',
      pos: 0,
      cash: meta.aiStartCash,
      bankrupt: false,
      bankruptOrder: 0,
    },
    {
      id: 'corgi',
      name: '柯基教官',
      shortTag: '柴',
      icon: 'shield',
      isAI: true,
      color: '#a855f7',
      ringClass: 'ring-purple-400',
      badgeBg: 'bg-purple-500',
      personality: 'builder',
      pos: 0,
      cash: meta.aiStartCash,
      bankrupt: false,
      bankruptOrder: 0,
    },
  ];
}

function createLobbyState(
  character: CharacterConfig,
  difficulty: DifficultyId
): MonopolyGameState {
  const meta = getDifficultyMeta(difficulty);
  return {
    phase: 'lobby',
    difficulty,
    round: 1,
    maxRounds: meta.rounds,
    turnIndex: 0,
    diceValue: 6,
    extraTurnQueued: false,
    players: createInitialPlayers(character, difficulty),
    properties: {},
    pendingDecision: null,
    pendingTargetTile: null,
    pendingPassStartBonus: false,
    banner: null,
    logs: [
      {
        id: 1,
        round: 1,
        icon: 'sparkle',
        text: `欢迎来到${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}环游记！选择难度开始福瑞大富翁对决吧~`,
        tone: 'gold',
      },
    ],
    bankruptCounter: 0,
    rewardEarned: 0,
    placement: 1,
  };
}

// Pixel dice pip matrix (3x3 indices 0..8)
const DICE_PIPS: Readonly<Record<number, readonly number[]>> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function PixelDice({
  value,
  rolling,
  fast = false,
}: {
  value: number;
  rolling: boolean;
  fast?: boolean;
}) {
  const pips = DICE_PIPS[value] ?? DICE_PIPS[6];
  return (
    <div
      className={`relative grid grid-cols-3 grid-rows-3 gap-1 p-2 w-14 h-14 [@media(max-height:480px)_and_(min-width:480px)]:w-10 [@media(max-height:480px)_and_(min-width:480px)]:h-10 [@media(max-height:480px)_and_(min-width:480px)]:p-1.5 [@media(max-height:480px)_and_(max-width:479px)]:w-8 [@media(max-height:480px)_and_(max-width:479px)]:h-8 [@media(max-height:480px)_and_(max-width:479px)]:p-1 [@media(max-height:480px)]:gap-0.5 border-2 border-[#2a170b] bg-gradient-to-br from-amber-50 to-amber-200 shadow-[3px_3px_0_rgba(0,0,0,0.65)] select-none ${
        rolling ? (fast ? 'fmp-dice-tumble-fast' : 'fmp-dice-tumble') : 'fmp-dice-settle'
      }`}
    >
      {Array.from({ length: 9 }).map((_, idx) => {
        const active = pips.includes(idx);
        const isCenterRed = value === 1 && idx === 4;
        return (
          <div key={idx} className="flex items-center justify-center">
            {active && (
              <span
                className={`block rounded-full px-keep-circle ${
                  isCenterRed
                    ? 'w-3 h-3 [@media(max-height:480px)_and_(min-width:480px)]:w-2 [@media(max-height:480px)_and_(min-width:480px)]:h-2 [@media(max-height:480px)_and_(max-width:479px)]:w-1.5 [@media(max-height:480px)_and_(max-width:479px)]:h-1.5 bg-rose-600'
                    : 'w-2.5 h-2.5 [@media(max-height:480px)_and_(min-width:480px)]:w-2 [@media(max-height:480px)_and_(min-width:480px)]:h-2 [@media(max-height:480px)_and_(max-width:479px)]:w-1.5 [@media(max-height:480px)_and_(max-width:479px)]:h-1.5 bg-[#24140b]'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Main Component
// ---------------------------------------------------------------------------

function isCoarseOrCompactViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 768 ||
    Boolean(window.matchMedia?.('(pointer: coarse)').matches)
  );
}

let suspendedMonopolyState: MonopolyGameState | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('furrytown:save-slot-changed', () => {
    suspendedMonopolyState = null;
  });
}

export function FurryMonopolyModal({
  open,
  character,
  onClose,
}: FurryMonopolyModalProps) {
  const [game, setGame] = useState<MonopolyGameState>(() =>
    suspendedMonopolyState &&
    suspendedMonopolyState.phase !== 'lobby' &&
    suspendedMonopolyState.phase !== 'gameover'
      ? suspendedMonopolyState
      : createLobbyState(character, 'classic')
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>(() => game.difficulty);
  const [fastMode, setFastMode] = useState<boolean>(() => loadMonopolyFastMode());
  const [honeyCoins, setHoneyCoins] = useState(() => getTownHoneyCoins());
  const [saveData, setSaveData] = useState<MonopolySaveData>(() => loadMonopolySave());
  const [inspectedTile, setInspectedTile] = useState<number | null>(null);

  // Authoritative refs for race-free async turn orchestration
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const gameoverOverlayRef = useRef<HTMLDivElement | null>(null);
  const gameoverCtaRef = useRef<HTMLButtonElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const rightSidebarRef = useRef<HTMLDivElement | null>(null);
  const boardStageRef = useRef<HTMLDivElement | null>(null);
  const [boardSide, setBoardSide] = useState<number | null>(null);
  const [isShortPortrait, setIsShortPortrait] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 480 && window.innerHeight <= 520
  );
  const [isCompactBoard, setIsCompactBoard] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 ||
        (window.innerWidth >= 480 && window.innerWidth < 1024 && window.innerHeight <= 520))
  );
  const wasOpenRef = useRef(false);
  const characterRef = useRef(character);
  const selectedDifficultyRef = useRef(selectedDifficulty);
  characterRef.current = character;
  selectedDifficultyRef.current = selectedDifficulty;
  const stateRef = useRef<MonopolyGameState>(game);
  const fastModeRef = useRef(fastMode);
  const runIdRef = useRef(0);
  const logIdRef = useRef(Math.max(2, ...game.logs.map((l) => l.id + 1)));
  const bannerIdRef = useRef((game.banner?.id ?? 0) + 1);
  const rewardGrantedRef = useRef(false);
  const timersRef = useRef<Set<number>>(new Set());
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  useEffect(() => {
    fastModeRef.current = fastMode;
  }, [fastMode]);

  // Preserve ongoing Monopoly match across ArcadeHub unmount/remount
  useEffect(() => {
    return () => {
      const cur = stateRef.current;
      if (cur.phase !== 'lobby' && cur.phase !== 'gameover') {
        suspendedMonopolyState = cur;
      } else {
        suspendedMonopolyState = null;
      }
    };
  }, []);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current.clear();
  }, []);

  const schedule = useCallback((fn: () => void, delayMs: number, expectedRunId: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      if (runIdRef.current !== expectedRunId) return;
      fn();
    }, delayMs);
    timersRef.current.add(id);
  }, []);

  const commitState = useCallback(
    (updater: (prev: MonopolyGameState) => MonopolyGameState) => {
      const next = updater(stateRef.current);
      stateRef.current = next;
      setGame(next);
      return next;
    },
    []
  );

  const pushLogEntry = useCallback(
    (
      logs: LogEntry[],
      round: number,
      icon: PixelUiIconName,
      text: string,
      tone: LogEntry['tone'] = 'neutral'
    ): LogEntry[] => {
      const entry: LogEntry = {
        id: logIdRef.current++,
        round,
        icon,
        text,
        tone,
      };
      return [entry, ...logs].slice(0, 32);
    },
    []
  );

  const makeBanner = useCallback(
    (
      icon: PixelUiIconName,
      title: string,
      subtitle: string,
      tone: EventBanner['tone']
    ): EventBanner => ({
      id: bannerIdRef.current++,
      icon,
      title,
      subtitle,
      tone,
    }),
    []
  );

  const toggleFastMode = useCallback(() => {
    soundEngine.playClick();
    const next = !fastModeRef.current;
    fastModeRef.current = next;
    const saved = saveMonopolyFastMode(next);
    setFastMode(next);
    if (!saved) {
      commitState((prev) => ({
        ...prev,
        banner: makeBanner(
          'warning',
          '存储空间不足',
          '倍速偏好未能持久化，仅本局生效',
          'rose'
        ),
      }));
    }
  }, [commitState, makeBanner]);

  // Forward refs for recovering interrupted turn animations on modal reopen
  const advanceTurnRef = useRef<(runId: number) => void>(() => {});
  const resolveLandingRef = useRef<(runId: number, tileIndex: number, fromCardTeleport?: boolean) => void>(() => {});

  const resetScrollRafRef = useRef<number | null>(null);

  const resetSplitScrollTop = useCallback(() => {
    if (splitContainerRef.current) {
      splitContainerRef.current.scrollTop = 0;
    }
    if (rightSidebarRef.current) {
      rightSidebarRef.current.scrollTop = 0;
    }
    if (resetScrollRafRef.current !== null) {
      window.cancelAnimationFrame(resetScrollRafRef.current);
      resetScrollRafRef.current = null;
    }
    resetScrollRafRef.current = window.requestAnimationFrame(() => {
      resetScrollRafRef.current = null;
      if (splitContainerRef.current) {
        splitContainerRef.current.scrollTop = 0;
      }
      if (rightSidebarRef.current) {
        rightSidebarRef.current.scrollTop = 0;
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (resetScrollRafRef.current !== null) {
        window.cancelAnimationFrame(resetScrollRafRef.current);
        resetScrollRafRef.current = null;
      }
    };
  }, []);

  const recoverInterruptedTurn = useCallback(() => {
    const cur = stateRef.current;
    if (
      cur.phase === 'rolling' ||
      cur.phase === 'moving' ||
      cur.phase === 'resolving'
    ) {
      const resumeRunId = ++runIdRef.current;
      clearAllTimers();
      const activePlayer = cur.players[cur.turnIndex];
      if (!activePlayer || activePlayer.bankrupt) {
        advanceTurnRef.current(resumeRunId);
      } else if (
        cur.pendingTargetTile !== null &&
        cur.pendingTargetTile !== undefined
      ) {
        const targetTile = cur.pendingTargetTile;
        const applyPassStart = Boolean(cur.pendingPassStartBonus);
        commitState((prev) => {
          const nextPlayers = prev.players.map((p, idx) =>
            idx === prev.turnIndex
              ? {
                  ...p,
                  pos: targetTile,
                  cash: p.cash + (applyPassStart ? 300 : 0),
                }
              : p
          );
          return {
            ...prev,
            players: nextPlayers,
            pendingTargetTile: null,
            pendingPassStartBonus: false,
            logs: applyPassStart
              ? pushLogEntry(
                  prev.logs,
                  prev.round,
                  'door',
                  `${activePlayer.name} 经过起点小屋，领取 +300 金币津贴！`,
                  'good'
                )
              : prev.logs,
          };
        });
        resolveLandingRef.current(resumeRunId, targetTile, false);
      } else if (cur.phase === 'resolving') {
        advanceTurnRef.current(resumeRunId);
      } else if (cur.phase === 'moving') {
        resolveLandingRef.current(resumeRunId, activePlayer.pos, false);
      } else {
        // Interrupted mid-roll before movement started: restore ready_roll cleanly
        commitState((prev) => ({
          ...prev,
          phase: 'ready_roll',
          pendingDecision: null,
          banner: activePlayer.isAI
            ? makeBanner(
                activePlayer.icon,
                `继续 ${activePlayer.name} 的回合`,
                `第 ${prev.round}/${prev.maxRounds} 回合 · 正在重新掷骰...`,
                'sky'
              )
            : makeBanner(
                activePlayer.icon,
                '欢迎回到棋盘！轮到你掷骰',
                `第 ${prev.round}/${prev.maxRounds} 回合 · ${
                  isCoarseOrCompactViewport() ? '点击下方按钮掷骰子' : '点击掷骰子（或按空格键）'
                }`,
                'emerald'
              ),
        }));
        if (activePlayer.isAI) {
          schedule(
            () => executeRollRef.current(resumeRunId),
            fastModeRef.current ? 225 : 450,
            resumeRunId
          );
        }
      }
    } else if (
      cur.phase === 'ready_roll' &&
      cur.players[cur.turnIndex]?.isAI
    ) {
      const resumeRunId = ++runIdRef.current;
      clearAllTimers();
      schedule(
        () => executeRollRef.current(resumeRunId),
        fastModeRef.current ? 225 : 450,
        resumeRunId
      );
    }
  }, [clearAllTimers, commitState, makeBanner, pushLogEntry, schedule]);

  // Sync wallet, character, and recover any interrupted animation strictly on open transitions
  useEffect(() => {
    backdropDownRef.current = false;
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = open;
    if (open && !wasOpen) {
      setHoneyCoins(getTownHoneyCoins());
      setSaveData(loadMonopolySave());
      resetSplitScrollTop();
      window.requestAnimationFrame(() => {
        modalRef.current?.focus({ preventScroll: true });
      });
      const cur = stateRef.current;
      if (cur.phase === 'lobby') {
        const synced = createLobbyState(characterRef.current, selectedDifficultyRef.current);
        stateRef.current = synced;
        setGame(synced);
      } else {
        recoverInterruptedTurn();
      }
    } else if (!open && wasOpen) {
      runIdRef.current += 1;
      clearAllTimers();
    }
  }, [open, clearAllTimers, recoverInterruptedTurn, resetSplitScrollTop]);

  // Unified pause/resume on tab hidden, window blur, or occlusion by another blocking dialog
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    let windowBlurred = false;
    let wasBlocked = false;

    const isBlocked = () =>
      document.hidden ||
      windowBlurred ||
      isElementOccludedByBlockingDialog(modalRef.current);

    const syncPauseState = () => {
      const blocked = isBlocked();
      if (blocked) {
        if (!wasBlocked) {
          wasBlocked = true;
          runIdRef.current += 1;
          clearAllTimers();
        }
      } else if (wasBlocked) {
        wasBlocked = false;
        recoverInterruptedTurn();
      }
    };

    const handleWindowBlur = () => {
      windowBlurred = true;
      syncPauseState();
    };
    const handleWindowFocus = () => {
      windowBlurred = false;
      syncPauseState();
    };

    syncPauseState();
    document.addEventListener('visibilitychange', syncPauseState);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    const unsubDialogs = subscribeVisibleDialogs(syncPauseState);
    return () => {
      document.removeEventListener('visibilitychange', syncPauseState);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      unsubDialogs();
    };
  }, [open, clearAllTimers, recoverInterruptedTurn]);

  // Cross-tab storage sync for stats, speed preference, and Honey Coins while open
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key === null || ev.key === STORAGE_KEY) {
        setSaveData(loadMonopolySave());
      }
      if (ev.key === null || ev.key === SPEED_STORAGE_KEY) {
        const nextFast = loadMonopolyFastMode();
        fastModeRef.current = nextFast;
        setFastMode(nextFast);
      }
      if (ev.key === null || ev.key === 'dongdong_lying_flat_v1') {
        setHoneyCoins(getTownHoneyCoins());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
    };
  }, [open]);

  // Keep lobby preview synced when character or difficulty changes while idle in lobby
  useEffect(() => {
    if (!open) return;
    if (stateRef.current.phase === 'lobby') {
      const synced = createLobbyState(character, selectedDifficulty);
      stateRef.current = synced;
      setGame(synced);
    }
  }, [open, character, selectedDifficulty]);

  // Reset active board & reload wallet/save unconditionally when active save slot changes (even when closed)
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      runIdRef.current += 1;
      clearAllTimers();
      rewardGrantedRef.current = false;
      suspendedMonopolyState = null;
      setHoneyCoins(getTownHoneyCoins());
      setSaveData(loadMonopolySave());
      const nextFast = loadMonopolyFastMode();
      fastModeRef.current = nextFast;
      setFastMode(nextFast);
      setInspectedTile(null);
      const freshLobby = createLobbyState(characterRef.current, selectedDifficultyRef.current);
      stateRef.current = freshLobby;
      setGame(freshLobby);
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, [clearAllTimers]);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      clearAllTimers();
    };
  }, [clearAllTimers]);

  // Keep square board explicitly sized from stage dimensions (both normal modal & fullscreen)
  const measureBoardSize = useCallback(() => {
    const stage = boardStageRef.current;
    if (!stage) return;
    const w = Math.floor(stage.clientWidth);
    const h = Math.floor(stage.clientHeight);
    if (w <= 0 && h <= 0) return;
    const vw = typeof window !== 'undefined' ? window.innerWidth : w;
    const vh = typeof window !== 'undefined' ? window.innerHeight : h;
    const isShortLandscape = vw >= 480 && vh <= 520;
    const shortPortrait = vw < 480 && vh <= 520;
    let clamped: number;
    if (shortPortrait) {
      const splitH = Math.floor(splitContainerRef.current?.clientHeight ?? 0);
      clamped = Math.max(168, Math.min(186, splitH > 0 ? Math.floor(splitH * 0.49) : 178));
    } else if (isShortLandscape) {
      if (w <= 0 || h <= 0) return;
      clamped = Math.max(180, Math.min(w, h) - 2);
    } else if (vw >= 640) {
      if (w <= 0 || h <= 0) return;
      clamped = Math.max(240, Math.min(w, h) - 2);
    } else {
      const splitH = Math.floor(splitContainerRef.current?.clientHeight ?? 0);
      clamped =
        w > 0 ? Math.max(220, Math.min(w, splitH > 260 ? splitH - 190 : 320)) : 220;
    }
    const compact = vw < 900 || clamped < 460;
    if (!compact && splitContainerRef.current && splitContainerRef.current.scrollTop !== 0) {
      splitContainerRef.current.scrollTop = 0;
    }
    setIsShortPortrait((prev) => (prev === shortPortrait ? prev : shortPortrait));
    setIsCompactBoard((prev) => (prev === compact ? prev : compact));
    setBoardSide((prev) => (prev === clamped ? prev : clamped));
  }, []);

  useEffect(() => {
    if (!open) return;
    const stage = boardStageRef.current;
    if (!stage) return;

    measureBoardSize();
    const ro = new ResizeObserver(() => measureBoardSize());
    ro.observe(stage);
    if (splitContainerRef.current) {
      ro.observe(splitContainerRef.current);
    }
    if (modalRef.current) {
      ro.observe(modalRef.current);
    }
    window.addEventListener('resize', measureBoardSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureBoardSize);
    };
  }, [open, measureBoardSize]);

  useEffect(() => {
    if (!open) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        measureBoardSize();
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [open, isCompactBoard, measureBoardSize]);

  useEffect(() => {
    if (!open || game.phase !== 'gameover') return;
    const rafId = window.requestAnimationFrame(() => {
      const modalEl = modalRef.current;
      const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
      if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) return;
      const active = document.activeElement;
      const dropped =
        !active ||
        active === document.body ||
        active === document.documentElement ||
        !active.isConnected ||
        (active instanceof HTMLButtonElement && active.disabled);
      if (!dropped) return;
      const target =
        gameoverCtaRef.current &&
        gameoverCtaRef.current.isConnected &&
        !gameoverCtaRef.current.disabled
          ? gameoverCtaRef.current
          : modalEl;
      if (target && target.isConnected) {
        target.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, game.phase]);

  // Fullscreen-first ESC handler
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        const modalEl = modalRef.current;
        if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalEl.removeAttribute('data-px-fullscreen');
          const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        if (inspectedTile !== null) {
          setInspectedTile(null);
          return;
        }
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, inspectedTile]);

  // Helper: settle cash deduction with automatic property liquidation if needed
  const applyCashCharge = useCallback(
    (
      players: PlayerState[],
      properties: Record<number, PropertyState>,
      payerIdx: number,
      amount: number,
      recipientIdx: number | null,
      round: number,
      logs: LogEntry[],
      bankruptCounter: number
    ): {
      players: PlayerState[];
      properties: Record<number, PropertyState>;
      logs: LogEntry[];
      bankruptCounter: number;
      actuallyPaid: number;
      wentBankrupt: boolean;
    } => {
      const nextPlayers = players.map((p) => ({ ...p }));
      const nextProps: Record<number, PropertyState> = { ...properties };
      let nextLogs = logs;
      let nextBankruptCounter = bankruptCounter;
      const payer = nextPlayers[payerIdx];

      // Auto-liquidate lowest-value properties at 65% if cash is short
      while (payer.cash < amount) {
        const ownedIndices = Object.entries(nextProps)
          .filter(([, prop]) => prop.ownerId === payer.id)
          .map(([idxStr, prop]) => ({
            index: Number(idxStr),
            val: getPropertyInvestedValue(BOARD_TILES[Number(idxStr)], prop.level),
          }))
          .sort((a, b) => a.val - b.val);

        if (ownedIndices.length === 0) break;
        const sell = ownedIndices[0];
        const refund = Math.max(50, Math.round((sell.val * 0.65) / 10) * 10);
        delete nextProps[sell.index];
        payer.cash += refund;
        nextLogs = pushLogEntry(
          nextLogs,
          round,
          'coin',
          `${payer.name} 变卖 ${BOARD_TILES[sell.index].name} 筹款 +${refund}`,
          'bad'
        );
      }

      if (payer.cash >= amount) {
        payer.cash -= amount;
        if (recipientIdx !== null && !nextPlayers[recipientIdx].bankrupt) {
          nextPlayers[recipientIdx].cash += amount;
        }
        return {
          players: nextPlayers,
          properties: nextProps,
          logs: nextLogs,
          bankruptCounter: nextBankruptCounter,
          actuallyPaid: amount,
          wentBankrupt: false,
        };
      }

      // Bankrupt!
      const remaining = Math.max(0, payer.cash);
      payer.cash = 0;
      payer.bankrupt = true;
      nextBankruptCounter += 1;
      payer.bankruptOrder = nextBankruptCounter;
      if (recipientIdx !== null && !nextPlayers[recipientIdx].bankrupt) {
        nextPlayers[recipientIdx].cash += remaining;
      }
      nextLogs = pushLogEntry(
        nextLogs,
        round,
        'skull',
        `${payer.name} 资金链断裂，遗憾破产退场！`,
        'bad'
      );

      return {
        players: nextPlayers,
        properties: nextProps,
        logs: nextLogs,
        bankruptCounter: nextBankruptCounter,
        actuallyPaid: remaining,
        wentBankrupt: true,
      };
    },
    [pushLogEntry]
  );

  // Finalize game, grant Honey Coins once, save best stats
  const gameOverAtPerfMsRef = useRef<number>(0);

  const finishMatch = useCallback(
    (reasonText: string) => {
      const current = stateRef.current;
      const rankings = getSortedRankings(current.players, current.properties);
      const placement = rankings.findIndex((p) => p.id === 'player') + 1;
      const diffMeta = getDifficultyMeta(current.difficulty);
      const mult = placement === 1 ? 1 : placement === 2 ? 0.5 : 0.25;
      const reward = Math.max(5, Math.round(diffMeta.rewardHoney * mult));

      const human = current.players.find((p) => p.id === 'player')!;
      const humanNetWorth = getPlayerNetWorth(human, current.properties);

      let earned = current.rewardEarned;
      let storageFailed = Boolean(current.rewardStorageFailed);
      let statsSaveFailed = false;

      if (!rewardGrantedRef.current) {
        const credit = tryAddTownHoneyCoins(reward);
        setHoneyCoins(credit.coins);
        if (credit.ok) {
          rewardGrantedRef.current = true;
          earned = credit.appliedDelta;
          storageFailed = false;

          const prevSave = loadMonopolySave();
          const nextSave: MonopolySaveData = {
            wins: prevSave.wins + (placement === 1 ? 1 : 0),
            gamesPlayed: prevSave.gamesPlayed + 1,
            bestNetWorth: Math.max(prevSave.bestNetWorth, humanNetWorth),
          };
          if (saveMonopolySave(nextSave)) {
            setSaveData(nextSave);
          } else {
            setSaveData(prevSave);
            statsSaveFailed = true;
          }
        } else {
          rewardGrantedRef.current = false;
          earned = 0;
          storageFailed = true;
        }
      }

      if (placement === 1) {
        soundEngine.playSecretUnlock();
        koiRef.current?.victoryShower(0.5, 0.72, 36);
      } else {
        soundEngine.playDoorOpen();
      }

      gameOverAtPerfMsRef.current = performance.now();

      const statsFailSuffix = statsSaveFailed ? '（存储空间不足，战绩存档未能保存）' : '';
      const rewardSubtitle = storageFailed
        ? `${reasonText} · 本地存档写入失败，奖励暂未入账`
        : earned > 0
          ? `${reasonText} · 获得 +${earned} 蜜罐币${statsFailSuffix}`
          : `${reasonText} · 蜜罐钱包已达上限${statsFailSuffix}`;

      const rewardLogText = storageFailed
        ? `${reasonText}！你获得第 ${placement} 名（本地存档写入失败，蜜罐币暂未入账）。`
        : earned > 0
          ? `${reasonText}！你获得第 ${placement} 名，奖励 +${earned} 蜜罐币！${statsFailSuffix}`
          : `${reasonText}！你获得第 ${placement} 名（蜜罐钱包已达上限）。${statsFailSuffix}`;

      commitState((prev) => ({
        ...prev,
        phase: 'gameover',
        pendingDecision: null,
        rewardEarned: earned,
        rewardStorageFailed: storageFailed,
        placement,
        banner: makeBanner(
          placement === 1 ? 'trophy' : 'star',
          placement === 1 ? `恭喜荣登${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}首富！` : `环游赛结束 · 第 ${placement} 名`,
          rewardSubtitle,
          storageFailed || statsSaveFailed ? 'rose' : placement === 1 ? 'gold' : 'sky'
        ),
        logs: pushLogEntry(
          prev.logs,
          prev.round,
          'trophy',
          rewardLogText,
          storageFailed || statsSaveFailed ? 'bad' : 'gold'
        ),
      }));
    },
    [commitState, makeBanner, pushLogEntry]
  );

  // Forward ref to break circular dependency between advanceTurn <-> startRoll
  const executeRollRef = useRef<(runId: number) => void>(() => {});

  const advanceTurn = useCallback(
    (runId: number) => {
      const cur = stateRef.current;
      if (cur.phase === 'gameover' || cur.phase === 'lobby') return;

      const human = cur.players[0];
      const aliveCount = cur.players.filter((p) => !p.bankrupt).length;

      if (human.bankrupt) {
        finishMatch('你的资金耗尽');
        return;
      }
      if (aliveCount <= 1) {
        finishMatch('对手全部破产，独占小镇');
        return;
      }

      // Check extra turn from chance card
      if (cur.extraTurnQueued && !cur.players[cur.turnIndex].bankrupt) {
        const activePlayer = cur.players[cur.turnIndex];
        commitState((prev) => ({
          ...prev,
          extraTurnQueued: false,
          pendingDecision: null,
          phase: 'ready_roll',
          banner: makeBanner(
            'sparkle',
            `${activePlayer.name} 额外连掷！`,
            activePlayer.isAI ? '对手准备再次掷骰...' : '幸运连击生效，点击再掷一次！',
            'violet'
          ),
        }));

        if (activePlayer.isAI) {
          schedule(
            () => executeRollRef.current(runId),
            fastModeRef.current ? 240 : 520,
            runId
          );
        }
        return;
      }

      // Advance to next non-bankrupt player
      let nextIdx = cur.turnIndex;
      let nextRound = cur.round;
      for (let step = 0; step < cur.players.length; step++) {
        nextIdx = (nextIdx + 1) % cur.players.length;
        if (nextIdx === 0) {
          nextRound += 1;
        }
        if (!cur.players[nextIdx].bankrupt) break;
      }

      if (nextRound > cur.maxRounds) {
        finishMatch(`完成全部 ${cur.maxRounds} 回合商战`);
        return;
      }

      const nextPlayer = cur.players[nextIdx];
      commitState((prev) => ({
        ...prev,
        round: nextRound,
        turnIndex: nextIdx,
        pendingDecision: null,
        phase: 'ready_roll',
        banner: nextPlayer.isAI
          ? makeBanner(
              nextPlayer.icon,
              `轮到 ${nextPlayer.name}`,
              `第 ${nextRound}/${prev.maxRounds} 回合 · 正在思考并掷骰...`,
              'sky'
            )
          : makeBanner(
              nextPlayer.icon,
              '轮到你的回合啦！',
              `第 ${nextRound}/${prev.maxRounds} 回合 · ${
                isCoarseOrCompactViewport() ? '点击下方按钮掷骰子' : '点击掷骰子（或按空格键）'
              }`,
              'emerald'
            ),
      }));

      if (nextPlayer.isAI) {
        schedule(
          () => executeRollRef.current(runId),
          fastModeRef.current ? 240 : 540,
          runId
        );
      }
    },
    [commitState, finishMatch, makeBanner, schedule]
  );

  advanceTurnRef.current = advanceTurn;

  // Resolve landing on any tile (recursive-safe for teleport / moveBack)
  const resolveLanding = useCallback(
    (runId: number, tileIndex: number, fromCardTeleport = false) => {
      const cur = stateRef.current;
      if (cur.pendingTargetTile != null || cur.pendingPassStartBonus) {
        commitState((prev) => ({
          ...prev,
          pendingTargetTile: null,
          pendingPassStartBonus: false,
        }));
      }
      const playerIdx = cur.turnIndex;
      const activePlayer = cur.players[playerIdx];
      const tile = BOARD_TILES[tileIndex];
      const pauseMs = fastModeRef.current ? 320 : 680;

      // 1. Start tile
      if (tile.kind === 'start') {
        soundEngine.playHeal();
        commitState((prev) => ({
          ...prev,
          phase: 'resolving',
          banner: makeBanner(
            'door',
            `${activePlayer.name} 停在起点小屋！`,
            '温馨补给站：已领取 +300 金币环游津贴',
            'gold'
          ),
          logs: fromCardTeleport
            ? prev.logs
            : pushLogEntry(
                prev.logs,
                prev.round,
                'door',
                `${activePlayer.name} 恰好抵达起点小屋，元气满满！`,
                'good'
              ),
        }));
        schedule(() => advanceTurn(runId), pauseMs, runId);
        return;
      }

      // 2. Cozy Hot Spring Rest tile
      if (tile.kind === 'rest') {
        soundEngine.playHeal();
        koiRef.current?.burst(0.5, 0.48, '#f472b6', { count: 14, kind: 'petal', withPaw: true });
        commitState((prev) => {
          const nextPlayers = prev.players.map((p, idx) =>
            idx === playerIdx ? { ...p, cash: p.cash + 100 } : p
          );
          return {
            ...prev,
            phase: 'resolving',
            players: nextPlayers,
            banner: makeBanner(
              'sunset',
              `${activePlayer.name} · 温泉休息亭`,
              '免费泡汤品热茶，收获茶歇补贴 +100 金币！',
              'emerald'
            ),
            logs: pushLogEntry(
              prev.logs,
              prev.round,
              'sunset',
              `${activePlayer.name} 在温泉休息亭惬意喝茶 +100 金币`,
              'good'
            ),
          };
        });
        schedule(() => advanceTurn(runId), pauseMs, runId);
        return;
      }

      // 3. Fate or Chance Card
      if (tile.kind === 'fate' || tile.kind === 'chance') {
        const deck = tile.kind === 'fate' ? FATE_CARDS : CHANCE_CARDS;
        const card = deck[Math.floor(Math.random() * deck.length)];
        soundEngine.playDoorOpen();

        if (card.effect.kind === 'cash') {
          const delta = card.effect.delta;
          if (delta >= 0) {
            koiRef.current?.burst(0.5, 0.48, '#f472b6', { count: 14, kind: 'petal', withPaw: true });
            commitState((prev) => {
              const nextPlayers = prev.players.map((p, idx) =>
                idx === playerIdx ? { ...p, cash: p.cash + delta } : p
              );
              return {
                ...prev,
                phase: 'resolving',
                players: nextPlayers,
                banner: makeBanner(
                  card.icon,
                  `${tile.kind === 'fate' ? '◆ 命运卡' : '✦ 机会卡'} · ${card.title}`,
                  card.desc,
                  'gold'
                ),
                logs: pushLogEntry(
                  prev.logs,
                  prev.round,
                  card.icon,
                  `${activePlayer.name} 抽到「${card.title}」+${delta} 金币`,
                  'event'
                ),
              };
            });
          } else {
            const cost = Math.abs(delta);
            koiRef.current?.burst(0.5, 0.5, '#f59e0b', { count: 10, kind: 'ember' });
            commitState((prev) => {
              const settled = applyCashCharge(
                prev.players,
                prev.properties,
                playerIdx,
                cost,
                null,
                prev.round,
                prev.logs,
                prev.bankruptCounter
              );
              return {
                ...prev,
                phase: 'resolving',
                players: settled.players,
                properties: settled.properties,
                bankruptCounter: settled.bankruptCounter,
                banner: makeBanner(
                  card.icon,
                  `${tile.kind === 'fate' ? '◆ 命运卡' : '✦ 机会卡'} · ${card.title}`,
                  card.desc,
                  'rose'
                ),
                logs: pushLogEntry(
                  settled.logs,
                  prev.round,
                  card.icon,
                  `${activePlayer.name} 抽到「${card.title}」-${settled.actuallyPaid} 金币`,
                  'bad'
                ),
              };
            });
          }
          schedule(() => advanceTurn(runId), fastModeRef.current ? 460 : 980, runId);
          return;
        }

        if (card.effect.kind === 'perProperty') {
          const propCount = getPlayerPropertyCount(activePlayer.id, cur.properties);
          const raw = propCount * Math.abs(card.effect.deltaPerProp);
          const amt = Math.min(card.effect.maxAbs, Math.max(card.effect.minAbs, raw));
          const isPositive = card.effect.deltaPerProp >= 0;

          if (isPositive) {
            koiRef.current?.burst(0.5, 0.48, '#f472b6', { count: 14, kind: 'petal', withPaw: true });
            commitState((prev) => {
              const nextPlayers = prev.players.map((p, idx) =>
                idx === playerIdx ? { ...p, cash: p.cash + amt } : p
              );
              return {
                ...prev,
                phase: 'resolving',
                players: nextPlayers,
                banner: makeBanner(
                  card.icon,
                  `✦ 机会卡 · ${card.title}`,
                  `名下 ${propCount} 处地产共获补贴 +${amt} 金币！`,
                  'gold'
                ),
                logs: pushLogEntry(
                  prev.logs,
                  prev.round,
                  card.icon,
                  `${activePlayer.name} 获颁店主补贴 +${amt} 金币`,
                  'good'
                ),
              };
            });
          } else {
            koiRef.current?.burst(0.5, 0.5, '#f59e0b', { count: 10, kind: 'ember' });
            commitState((prev) => {
              const settled = applyCashCharge(
                prev.players,
                prev.properties,
                playerIdx,
                amt,
                null,
                prev.round,
                prev.logs,
                prev.bankruptCounter
              );
              return {
                ...prev,
                phase: 'resolving',
                players: settled.players,
                properties: settled.properties,
                bankruptCounter: settled.bankruptCounter,
                banner: makeBanner(
                  card.icon,
                  `◆ 命运卡 · ${card.title}`,
                  `名下 ${propCount} 处地产共缴维护费 -${amt} 金币`,
                  'rose'
                ),
                logs: pushLogEntry(
                  settled.logs,
                  prev.round,
                  card.icon,
                  `${activePlayer.name} 支付店铺翻新费 -${settled.actuallyPaid} 金币`,
                  'bad'
                ),
              };
            });
          }
          schedule(() => advanceTurn(runId), fastModeRef.current ? 460 : 980, runId);
          return;
        }

        if (card.effect.kind === 'collectFromRivals') {
          const perRival = card.effect.amount;
          koiRef.current?.burst(0.5, 0.48, '#f472b6', { count: 14, kind: 'petal', withPaw: true });
          commitState((prev) => {
            let playersWork = prev.players;
            let propsWork = prev.properties;
            let logsWork = prev.logs;
            let bcWork = prev.bankruptCounter;
            let totalGain = 0;

            for (let i = 0; i < playersWork.length; i++) {
              if (i === playerIdx || playersWork[i].bankrupt) continue;
              const settled = applyCashCharge(
                playersWork,
                propsWork,
                i,
                perRival,
                playerIdx,
                prev.round,
                logsWork,
                bcWork
              );
              playersWork = settled.players;
              propsWork = settled.properties;
              logsWork = settled.logs;
              bcWork = settled.bankruptCounter;
              totalGain += settled.actuallyPaid;
            }

            return {
              ...prev,
              phase: 'resolving',
              players: playersWork,
              properties: propsWork,
              bankruptCounter: bcWork,
              banner: makeBanner(
                card.icon,
                `${tile.kind === 'fate' ? '◆ 命运卡' : '✦ 机会卡'} · ${card.title}`,
                `向活跃对手共募集 +${totalGain} 金币！`,
                'gold'
              ),
              logs: pushLogEntry(
                logsWork,
                prev.round,
                card.icon,
                `${activePlayer.name} 抽到「${card.title}」共收 +${totalGain} 金币`,
                'event'
              ),
            };
          });
          schedule(() => advanceTurn(runId), fastModeRef.current ? 460 : 980, runId);
          return;
        }

        if (card.effect.kind === 'extraTurn') {
          soundEngine.playSecretUnlock();
          koiRef.current?.burst(0.5, 0.48, '#f472b6', { count: 14, kind: 'petal', withPaw: true });
          commitState((prev) => ({
            ...prev,
            phase: 'resolving',
            extraTurnQueued: true,
            banner: makeBanner(
              card.icon,
              `✦ 机会卡 · ${card.title}`,
              card.desc,
              'violet'
            ),
            logs: pushLogEntry(
              prev.logs,
              prev.round,
              card.icon,
              `${activePlayer.name} 触发「幸运连击骰子」，获得额外回合！`,
              'gold'
            ),
          }));
          schedule(() => advanceTurn(runId), fastModeRef.current ? 420 : 880, runId);
          return;
        }

        if (card.effect.kind === 'moveBack') {
          const steps = card.effect.steps;
          const nextPos = (tileIndex - steps + BOARD_TILES.length) % BOARD_TILES.length;
          koiRef.current?.burst(0.5, 0.5, '#f59e0b', { count: 10, kind: 'ember' });
          commitState((prev) => {
            const nextPlayers = prev.players.map((p, idx) =>
              idx === playerIdx ? { ...p, pos: nextPos } : p
            );
            return {
              ...prev,
              phase: 'resolving',
              players: nextPlayers,
              pendingTargetTile: nextPos,
              pendingPassStartBonus: false,
              banner: makeBanner(
                card.icon,
                `◆ 命运卡 · ${card.title}`,
                `倒退至 ${BOARD_TILES[nextPos].name}！`,
                'violet'
              ),
              logs: pushLogEntry(
                prev.logs,
                prev.round,
                card.icon,
                `${activePlayer.name} 抽到「${card.title}」后退至 ${BOARD_TILES[nextPos].name}`,
                'event'
              ),
            };
          });
          schedule(
            () => resolveLanding(runId, nextPos, true),
            fastModeRef.current ? 400 : 820,
            runId
          );
          return;
        }

        if (card.effect.kind === 'teleport') {
          const targetTile = card.effect.targetTile;
          const bonus = card.effect.bonus;
          koiRef.current?.burst(0.5, 0.48, '#f472b6', { count: 14, kind: 'petal', withPaw: true });
          commitState((prev) => {
            const nextPlayers = prev.players.map((p, idx) =>
              idx === playerIdx ? { ...p, pos: targetTile, cash: p.cash + bonus } : p
            );
            return {
              ...prev,
              phase: 'resolving',
              players: nextPlayers,
              pendingTargetTile: targetTile === 19 ? targetTile : null,
              pendingPassStartBonus: false,
              banner: makeBanner(
                card.icon,
                `${tile.kind === 'fate' ? '◆ 命运卡' : '✦ 机会卡'} · ${card.title}`,
                card.desc,
                'gold'
              ),
              logs: pushLogEntry(
                prev.logs,
                prev.round,
                card.icon,
                `${activePlayer.name} 瞬移至 ${BOARD_TILES[targetTile].name}${
                  bonus > 0 ? ` (+${bonus} 金币)` : ''
                }`,
                'event'
              ),
            };
          });
          if (targetTile === 19) {
            schedule(
              () => resolveLanding(runId, targetTile, true),
              fastModeRef.current ? 420 : 860,
              runId
            );
          } else {
            schedule(() => advanceTurn(runId), fastModeRef.current ? 450 : 920, runId);
          }
          return;
        }
      }

      // 4. Property Tile
      const existingProp = cur.properties[tileIndex];
      const price = tile.price ?? 200;

      // 4a. Unowned property
      if (!existingProp) {
        if (!activePlayer.isAI) {
          if (activePlayer.cash >= price) {
            const rent1 = tile.rents?.[0] ?? 40;
            commitState((prev) => ({
              ...prev,
              phase: 'decision',
              pendingDecision: {
                type: 'buy',
                tileIndex,
                cost: price,
                nextLevel: 1,
                currentRent: 0,
                nextRent: rent1,
              },
              banner: makeBanner(
                tile.icon,
                `发现空置地产：${tile.name}`,
                `售价 ${price} 金币 · 基础租金 ${rent1} 金币`,
                'emerald'
              ),
            }));
            return;
          }
          commitState((prev) => ({
            ...prev,
            phase: 'resolving',
            banner: makeBanner(
              tile.icon,
              `路过 ${tile.name}`,
              `售价 ${price} 金币，当前现金不足（${activePlayer.cash}）`,
              'sky'
            ),
            logs: pushLogEntry(
              prev.logs,
              prev.round,
              'paw',
              `${activePlayer.name} 路过 ${tile.name}（现金不足暂未购买）`,
              'neutral'
            ),
          }));
          schedule(() => advanceTurn(runId), pauseMs, runId);
          return;
        }

        // AI buy decision
        const diffMeta = getDifficultyMeta(cur.difficulty);
        const reserve =
          activePlayer.personality === 'aggressive'
            ? Math.max(40, diffMeta.aiReserve - 30)
            : diffMeta.aiReserve + 15;
        const wantsToBuy =
          activePlayer.cash >= price &&
          (activePlayer.cash - price >= reserve ||
            Boolean(tile.isLandmark && activePlayer.cash >= price + 30));

        if (wantsToBuy) {
          soundEngine.playClick();
          koiRef.current?.burst(0.5, 0.48, '#facc15', { count: 15, kind: 'goldCoin', withPaw: true });
          commitState((prev) => {
            const nextPlayers = prev.players.map((p, idx) =>
              idx === playerIdx ? { ...p, cash: p.cash - price } : p
            );
            const nextProps: Record<number, PropertyState> = {
              ...prev.properties,
              [tileIndex]: { ownerId: activePlayer.id, level: 1 },
            };
            return {
              ...prev,
              phase: 'resolving',
              players: nextPlayers,
              properties: nextProps,
              banner: makeBanner(
                tile.icon,
                `${activePlayer.name} 购入 ${tile.name}！`,
                `花费 ${price} 金币 · 建起 Lv.1 小摊`,
                'sky'
              ),
              logs: pushLogEntry(
                prev.logs,
                prev.round,
                'hall',
                `${activePlayer.name} 花费 ${price} 购入 ${tile.name}`,
                'neutral'
              ),
            };
          });
        } else {
          commitState((prev) => ({
            ...prev,
            phase: 'resolving',
            banner: makeBanner(
              tile.icon,
              `${activePlayer.name} 路过 ${tile.name}`,
              '保留流动资金，暂不购入',
              'sky'
            ),
            logs: pushLogEntry(
              prev.logs,
              prev.round,
              'paw',
              `${activePlayer.name} 路过 ${tile.name} 未出手`,
              'neutral'
            ),
          }));
        }
        schedule(() => advanceTurn(runId), pauseMs, runId);
        return;
      }

      // 4b. Own property -> Upgrade or max-level bonus
      if (existingProp.ownerId === activePlayer.id) {
        if (existingProp.level < 3) {
          const nextLevel = (existingProp.level + 1) as 2 | 3;
          const upCost = tile.upgradeCosts?.[existingProp.level - 1] ?? 140;
          const curRentInfo = computeTileRent(tile, existingProp.level, activePlayer.id, cur.properties);
          const nextRentInfo = computeTileRent(tile, nextLevel, activePlayer.id, cur.properties);

          if (!activePlayer.isAI) {
            if (activePlayer.cash >= upCost) {
              commitState((prev) => ({
                ...prev,
                phase: 'decision',
                pendingDecision: {
                  type: 'upgrade',
                  tileIndex,
                  cost: upCost,
                  nextLevel,
                  currentRent: curRentInfo.rent,
                  nextRent: nextRentInfo.rent,
                },
                banner: makeBanner(
                  tile.icon,
                  `可升级：${tile.name} → ${LEVEL_LABELS[nextLevel]}`,
                  `升级费 ${upCost} · 租金 ${curRentInfo.rent} → ${nextRentInfo.rent}`,
                  'gold'
                ),
              }));
              return;
            }
            commitState((prev) => ({
              ...prev,
              phase: 'resolving',
              banner: makeBanner(
                tile.icon,
                `巡视自家 ${tile.name}`,
                `升级需 ${upCost} 金币，现金暂不足`,
                'sky'
              ),
            }));
            schedule(() => advanceTurn(runId), pauseMs, runId);
            return;
          }

          // AI upgrade decision
          const diffMeta = getDifficultyMeta(cur.difficulty);
          const upReserve =
            activePlayer.personality === 'builder'
              ? Math.max(40, diffMeta.aiReserve - 35)
              : diffMeta.aiReserve + 20;
          if (activePlayer.cash >= upCost + upReserve) {
            soundEngine.playHeal();
            koiRef.current?.burst(0.5, 0.48, '#facc15', { count: 15, kind: 'goldCoin', withPaw: true });
            commitState((prev) => {
              const nextPlayers = prev.players.map((p, idx) =>
                idx === playerIdx ? { ...p, cash: p.cash - upCost } : p
              );
              const nextProps: Record<number, PropertyState> = {
                ...prev.properties,
                [tileIndex]: { ownerId: activePlayer.id, level: nextLevel },
              };
              return {
                ...prev,
                phase: 'resolving',
                players: nextPlayers,
                properties: nextProps,
                banner: makeBanner(
                  'star',
                  `${activePlayer.name} 升级 ${tile.name}！`,
                  `进阶为 ${LEVEL_LABELS[nextLevel]}（租金跃升至 ${nextRentInfo.rent}）`,
                  'violet'
                ),
                logs: pushLogEntry(
                  prev.logs,
                  prev.round,
                  'star',
                  `${activePlayer.name} 升级 ${tile.name} 至 ${LEVEL_LABELS[nextLevel]}`,
                  'event'
                ),
              };
            });
          } else {
            commitState((prev) => ({
              ...prev,
              phase: 'resolving',
              banner: makeBanner(
                tile.icon,
                `${activePlayer.name} 巡视自家 ${tile.name}`,
                '生意兴隆，暂不扩建',
                'sky'
              ),
            }));
          }
          schedule(() => advanceTurn(runId), pauseMs, runId);
          return;
        }

        // Already Lv.3! Cozy fan tip +40
        soundEngine.playHeal();
        commitState((prev) => {
          const nextPlayers = prev.players.map((p, idx) =>
            idx === playerIdx ? { ...p, cash: p.cash + 40 } : p
          );
          return {
            ...prev,
            phase: 'resolving',
            players: nextPlayers,
            banner: makeBanner(
              'crown',
              `${activePlayer.name} 巡视满级地标 ${tile.name}`,
              '人气爆棚！收获游客打赏 +40 金币',
              'gold'
            ),
            logs: pushLogEntry(
              prev.logs,
              prev.round,
              'crown',
              `${activePlayer.name} 巡视满级 ${tile.name}，获打赏 +40`,
              'good'
            ),
          };
        });
        schedule(() => advanceTurn(runId), pauseMs, runId);
        return;
      }

      // 4c. Rival's property -> Pay rent!
      const ownerIdx = cur.players.findIndex((p) => p.id === existingProp.ownerId);
      const owner = cur.players[ownerIdx];
      const { rent, bonusLabel } = computeTileRent(
        tile,
        existingProp.level,
        existingProp.ownerId,
        cur.properties
      );

      if (activePlayer.id === 'player') {
        soundEngine.playHurt();
        koiRef.current?.burst(0.5, 0.5, '#f59e0b', { count: 10, kind: 'ember' });
      } else if (owner.id === 'player') {
        soundEngine.playSecretUnlock();
        koiRef.current?.burst(0.5, 0.48, '#facc15', { count: 15, kind: 'goldCoin', withPaw: true });
      } else {
        soundEngine.playHit();
        koiRef.current?.burst(0.5, 0.48, '#facc15', { count: 10, kind: 'goldCoin' });
      }

      commitState((prev) => {
        const settled = applyCashCharge(
          prev.players,
          prev.properties,
          playerIdx,
          rent,
          ownerIdx,
          prev.round,
          prev.logs,
          prev.bankruptCounter
        );
        return {
          ...prev,
          phase: 'resolving',
          players: settled.players,
          properties: settled.properties,
          bankruptCounter: settled.bankruptCounter,
          banner: makeBanner(
            'coin',
            `${activePlayer.name} 向 ${owner.name} 支付租金`,
            `${tile.name} (${LEVEL_LABELS[existingProp.level]}${
              bonusLabel ? ` · ${bonusLabel}` : ''
            }) -${settled.actuallyPaid} 金币`,
            activePlayer.id === 'player' ? 'rose' : owner.id === 'player' ? 'emerald' : 'sky'
          ),
          logs: pushLogEntry(
            settled.logs,
            prev.round,
            'coin',
            `${activePlayer.name} 在 ${tile.name} 向 ${owner.name} 付租 ${settled.actuallyPaid} 金币`,
            activePlayer.id === 'player' ? 'bad' : owner.id === 'player' ? 'good' : 'neutral'
          ),
        };
      });

      schedule(() => advanceTurn(runId), fastModeRef.current ? 420 : 880, runId);
    },
    [advanceTurn, applyCashCharge, commitState, makeBanner, pushLogEntry, schedule]
  );

  resolveLandingRef.current = resolveLanding;

  // Execute Dice Roll + Step-by-step piece hopping
  const executeRoll = useCallback(
    (runId: number) => {
      const cur = stateRef.current;
      if (cur.phase !== 'ready_roll') return;
      const playerIdx = cur.turnIndex;
      const activePlayer = cur.players[playerIdx];

      soundEngine.playClick();
      koiRef.current?.burst(0.5, 0.5, '#38bdf8', { count: 9, kind: 'starGlint' });
      const finalRoll = 1 + Math.floor(Math.random() * 6);

      commitState((prev) => ({
        ...prev,
        phase: 'rolling',
        pendingDecision: null,
        banner: makeBanner(
          'sparkle',
          `${activePlayer.name} 掷出骰子！`,
          '像素骰子飞速旋转中...',
          'sky'
        ),
      }));

      // Tumble dice frames (exact 2× speedup in fast mode)
      const tumbleSteps = fastModeRef.current ? 3 : 6;
      const tumbleInterval = fastModeRef.current ? 35 : 70;

      for (let i = 0; i < tumbleSteps; i++) {
        schedule(
          () => {
            soundEngine.playClick();
            commitState((prev) => ({
              ...prev,
              diceValue: 1 + ((prev.diceValue + Math.floor(Math.random() * 5)) % 6),
            }));
          },
          i * tumbleInterval,
          runId
        );
      }

      // Land on final dice face and hop step-by-step
      const settleDelay = tumbleSteps * tumbleInterval + (fastModeRef.current ? 20 : 40);
      schedule(
        () => {
          const startPos = stateRef.current.players[playerIdx].pos;
          const finalTargetTile = (startPos + finalRoll) % BOARD_TILES.length;
          const willPassStart = startPos + finalRoll >= BOARD_TILES.length;

          commitState((prev) => ({
            ...prev,
            phase: 'moving',
            diceValue: finalRoll,
            pendingTargetTile: finalTargetTile,
            pendingPassStartBonus: willPassStart,
            banner: makeBanner(
              'star',
              `${activePlayer.name} 掷出了 ${finalRoll} 点！`,
              `向前跳跃 ${finalRoll} 格...`,
              'gold'
            ),
          }));

          const hopMs = fastModeRef.current
            ? activePlayer.isAI
              ? 55
              : 72
            : activePlayer.isAI
              ? 110
              : 145;
          let simulatedPos = startPos;

          for (let step = 1; step <= finalRoll; step++) {
            simulatedPos = (simulatedPos + 1) % BOARD_TILES.length;
            const targetPos = simulatedPos;
            const passedStart = targetPos === 0;

            schedule(
              () => {
                if (passedStart) {
                  soundEngine.playHeal();
                } else {
                  soundEngine.playJump();
                }
                commitState((prev) => {
                  const nextPlayers = prev.players.map((p, idx) =>
                    idx === playerIdx
                      ? {
                          ...p,
                          pos: targetPos,
                          cash: p.cash + (passedStart ? 300 : 0),
                        }
                      : p
                  );
                  return {
                    ...prev,
                    players: nextPlayers,
                    pendingPassStartBonus: passedStart ? false : prev.pendingPassStartBonus,
                    logs: passedStart
                      ? pushLogEntry(
                          prev.logs,
                          prev.round,
                          'door',
                          `${activePlayer.name} 经过起点小屋，领取 +300 金币津贴！`,
                          'good'
                        )
                      : prev.logs,
                  };
                });
              },
              step * hopMs,
              runId
            );
          }

          schedule(
            () => resolveLanding(runId, simulatedPos, false),
            finalRoll * hopMs + (fastModeRef.current ? 95 : 190),
            runId
          );
        },
        settleDelay,
        runId
      );
    },
    [commitState, makeBanner, pushLogEntry, resolveLanding, schedule]
  );

  executeRollRef.current = executeRoll;

  // Human decision actions: Buy / Upgrade / Skip
  const handleConfirmDecision = useCallback(() => {
    const cur = stateRef.current;
    if (cur.phase !== 'decision' || !cur.pendingDecision) return;
    const dec = cur.pendingDecision;
    const tile = BOARD_TILES[dec.tileIndex];
    const playerIdx = cur.turnIndex;
    const player = cur.players[playerIdx];
    if (player.cash < dec.cost) return;

    const runId = runIdRef.current;
    if (dec.type === 'buy') {
      soundEngine.playSecretUnlock();
    } else {
      soundEngine.playHeal();
    }
    koiRef.current?.burst(0.5, 0.48, '#facc15', { count: 15, kind: 'goldCoin', withPaw: true });

    commitState((prev) => {
      const nextPlayers = prev.players.map((p, idx) =>
        idx === playerIdx ? { ...p, cash: p.cash - dec.cost } : p
      );
      const nextProps: Record<number, PropertyState> = {
        ...prev.properties,
        [dec.tileIndex]: { ownerId: player.id, level: dec.nextLevel },
      };
      return {
        ...prev,
        phase: 'resolving',
        pendingDecision: null,
        players: nextPlayers,
        properties: nextProps,
        banner: makeBanner(
          dec.type === 'buy' ? 'trophy' : 'star',
          dec.type === 'buy'
            ? `成功买下 ${tile.name}！`
            : `升级成功 · ${LEVEL_LABELS[dec.nextLevel]}！`,
          `花费 ${dec.cost} 金币 · 过路费升至 ${dec.nextRent} 金币`,
          'emerald'
        ),
        logs: pushLogEntry(
          prev.logs,
          prev.round,
          dec.type === 'buy' ? 'hall' : 'star',
          dec.type === 'buy'
            ? `${player.name} 花费 ${dec.cost} 买下 ${tile.name}！`
            : `${player.name} 花费 ${dec.cost} 将 ${tile.name} 升至 ${LEVEL_LABELS[dec.nextLevel]}！`,
          'good'
        ),
      };
    });

    schedule(() => advanceTurn(runId), fastModeRef.current ? 280 : 560, runId);
  }, [advanceTurn, commitState, makeBanner, pushLogEntry, schedule]);

  const handleSkipDecision = useCallback(() => {
    const cur = stateRef.current;
    if (cur.phase !== 'decision' || !cur.pendingDecision) return;
    const dec = cur.pendingDecision;
    const tile = BOARD_TILES[dec.tileIndex];
    const player = cur.players[cur.turnIndex];
    const runId = runIdRef.current;
    soundEngine.playClick();

    commitState((prev) => ({
      ...prev,
      phase: 'resolving',
      pendingDecision: null,
      banner: makeBanner(
        'paw',
        dec.type === 'buy' ? `放弃购买 ${tile.name}` : `暂不升级 ${tile.name}`,
        '保留现金，等待更好商机',
        'sky'
      ),
      logs: pushLogEntry(
        prev.logs,
        prev.round,
        'paw',
        `${player.name} 选择跳过 ${tile.name}`,
        'neutral'
      ),
    }));

    schedule(() => advanceTurn(runId), fastModeRef.current ? 210 : 420, runId);
  }, [advanceTurn, commitState, makeBanner, pushLogEntry, schedule]);

  // Start / Restart Match
  const startNewGame = useCallback(
    (diffId: DifficultyId) => {
      runIdRef.current += 1;
      clearAllTimers();
      rewardGrantedRef.current = false;
      gameOverAtPerfMsRef.current = 0;
      setSelectedDifficulty(diffId);
      setInspectedTile(null);
      soundEngine.playDoorOpen();

      const meta = getDifficultyMeta(diffId);
      const players = createInitialPlayers(character, diffId);
      const fresh: MonopolyGameState = {
        phase: 'ready_roll',
        difficulty: diffId,
        round: 1,
        maxRounds: meta.rounds,
        turnIndex: 0,
        diceValue: 6,
        extraTurnQueued: false,
        players,
        properties: {},
        pendingDecision: null,
        pendingTargetTile: null,
        pendingPassStartBonus: false,
        banner: makeBanner(
          players[0].icon,
          '比赛开始！轮到你先手掷骰',
          `${meta.label}（${meta.rounds} 回合）· ${
            isCoarseOrCompactViewport() ? '点击下方按钮掷骰子' : '点击掷骰子或按空格键'
          }`,
          'emerald'
        ),
        logs: [
          {
            id: logIdRef.current++,
            round: 1,
            icon: 'firework',
            text: `开始「${meta.label}」对局（${meta.rounds} 回合），祝你成为${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}首富！`,
            tone: 'gold',
          },
        ],
        bankruptCounter: 0,
        rewardEarned: 0,
        placement: 1,
      };
      stateRef.current = fresh;
      setGame(fresh);
      resetSplitScrollTop();
    },
    [character, clearAllTimers, makeBanner, resetSplitScrollTop]
  );

  const returnToLobby = useCallback(() => {
    runIdRef.current += 1;
    clearAllTimers();
    rewardGrantedRef.current = false;
    gameOverAtPerfMsRef.current = 0;
    setInspectedTile(null);
    soundEngine.playClick();
    const lobby = createLobbyState(character, selectedDifficulty);
    stateRef.current = lobby;
    setGame(lobby);
    resetSplitScrollTop();
  }, [character, clearAllTimers, resetSplitScrollTop, selectedDifficulty]);

  // Spacebar / Enter / F shortcuts for snappy human turns, Lobby start & Game Over replay
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'KeyF' || e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (!e.repeat) {
          toggleFastMode();
        }
        return;
      }
      const cur = stateRef.current;
      const isInsideModal = Boolean(modalRef.current && target && modalRef.current.contains(target));
      const isInteractiveInModal =
        isInsideModal &&
        Boolean(target?.closest?.('button, a[href], summary, [role="button"], [role="tab"]'));
      const isSpaceOrEnter = e.code === 'Space' || e.key === ' ' || e.key === 'Enter';

      if (cur.phase === 'lobby' && isSpaceOrEnter) {
        if (isInteractiveInModal) return;
        e.preventDefault();
        if (!e.repeat) {
          startNewGame(selectedDifficulty);
        }
        return;
      }
      if (cur.phase === 'gameover' && isSpaceOrEnter) {
        if (isInteractiveInModal) return;
        e.preventDefault();
        if (!e.repeat && performance.now() - gameOverAtPerfMsRef.current >= 650) {
          startNewGame(cur.difficulty);
        }
        return;
      }
      if (cur.phase === 'ready_roll' && cur.turnIndex === 0 && isSpaceOrEnter) {
        if (isInteractiveInModal) return;
        e.preventDefault();
        if (!e.repeat) {
          executeRoll(runIdRef.current);
        }
      } else if (cur.phase === 'decision' && cur.pendingDecision) {
        if (e.key === 'Enter' && isInteractiveInModal) {
          return;
        }
        if ((e.key === 'Enter' || e.key.toLowerCase() === 'b') && !e.repeat) {
          e.preventDefault();
          handleConfirmDecision();
        } else if (e.key.toLowerCase() === 's' && !e.repeat) {
          e.preventDefault();
          handleSkipDecision();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    open,
    executeRoll,
    handleConfirmDecision,
    handleSkipDecision,
    selectedDifficulty,
    startNewGame,
    toggleFastMode,
  ]);

  const rankings = useMemo(
    () => getSortedRankings(game.players, game.properties),
    [game.players, game.properties]
  );
  const maxLedgerNetWorth = useMemo(() => {
    let best = 1;
    for (const p of rankings) {
      const nw = getPlayerNetWorth(p, game.properties);
      if (nw > best) best = nw;
    }
    return best;
  }, [rankings, game.properties]);

  const currentPlayer = game.players[game.turnIndex];
  const isHumanRollReady = game.phase === 'ready_roll' && !currentPlayer.isAI;
  const isCompactCourtyard = boardSide !== null && boardSide < 600;
  const inspectedTileDef = inspectedTile !== null ? BOARD_TILES[inspectedTile] : null;
  const inspectedProp = inspectedTile !== null ? game.properties[inspectedTile] : undefined;

  if (!open) return null;

  const courtyardControls =
    game.phase === 'lobby' ? (
      <div
        className={`flex ${isCompactBoard ? 'h-auto' : 'my-auto'} flex-col justify-center gap-1.5`}
      >
        <div className="shrink-0 text-center">
          <div
            className={`fmp-compact-badge px-badge items-center gap-1 text-[10px] ${
              isCompactCourtyard ? 'hidden' : 'inline-flex'
            }`}
          >
            <Sparkles className="w-3 h-3" /> {EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}大富翁巡回赛
          </div>
          <h3 className="mt-0.5 text-xs sm:text-[13px] font-extrabold leading-tight text-amber-100">
            选择赛制 · 开启环游之旅
          </h3>
          <p
            className={`fmp-compact-badge mt-0.5 flex-wrap items-center justify-center gap-1 text-[10px] leading-tight text-slate-300 ${
              isCompactCourtyard ? 'hidden' : 'flex'
            }`}
          >
            <span>与</span>
            <span className="inline-flex items-center gap-0.5 font-bold text-amber-200">
              <StorySpeakerPortrait speakerId="adong" speakerName="赤狐阿东" size="xs" tone="amber" />
              <span>赤狐阿东</span>
            </span>
            <span>&amp;</span>
            <span className="inline-flex items-center gap-0.5 font-bold text-amber-200">
              <StorySpeakerPortrait speakerId="wangcai" speakerName="柯基教官" size="xs" tone="amber" />
              <span>柯基教官</span>
            </span>
            <span>竞逐首富领蜜罐币！</span>
          </p>
        </div>

        <div className="flex flex-col gap-1">
          {DIFFICULTIES.map((diff) => {
            const active = selectedDifficulty === diff.id;
            return (
              <button
                key={diff.id}
                type="button"
                onClick={(e) => {
                  if (e.detail > 0) e.currentTarget.blur();
                  soundEngine.playClick();
                  setSelectedDifficulty(diff.id);
                }}
                className={`flex items-center justify-between gap-1 border-2 px-1.5 py-1 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-amber-300 bg-[#35220e] text-amber-50'
                    : 'border-[var(--px-ink)] bg-[#19122e] text-slate-300 hover:border-amber-400/60'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center border border-amber-400/40 bg-[#120d22]">
                    <PixelUiIcon name={diff.icon} size={13} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold leading-tight truncate">
                      {diff.label}
                    </div>
                    <div
                      className={`fmp-diff-desc text-[10px] leading-tight text-slate-300/85 truncate ${
                        isCompactCourtyard ? 'hidden' : ''
                      }`}
                    >
                      {diff.desc}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 inline-flex items-center gap-0.5 border border-amber-300/60 bg-amber-950 px-1 py-0.5 text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
                  <span>{diff.rounds}回·+{diff.rewardHoney}</span>
                  <PixelUiIcon name="honey" size={10} />
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => startNewGame(selectedDifficulty)}
          className="w-full min-h-[30px] shrink-0 flex items-center justify-center gap-1 border-2 border-amber-200 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 px-2 py-1 text-xs font-black text-[#1e1008] whitespace-nowrap hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer shadow-[3px_3px_0_var(--px-ink)]"
        >
          <Dice5 className="w-3.5 h-3.5 shrink-0" />
          <span>
            立即出发
            <span className="hidden sm:inline"> · 开始环游！</span>
            <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (Space)</span>
          </span>
        </button>
      </div>
    ) : game.phase === 'gameover' ? (
      /* Game Over Podium Inside Courtyard */
      <div
        ref={gameoverOverlayRef}
        className={`flex ${isCompactBoard ? 'h-auto' : 'min-h-full'} flex-col justify-between gap-1`}
      >
        <div className="shrink-0 text-center">
          <div className="flex items-center justify-center gap-1.5">
            <div className="inline-flex h-7 w-7 shrink-0 items-center justify-center border-2 border-amber-300 bg-[#362208]">
              <PixelUiIcon name={game.placement === 1 ? 'trophy' : 'star'} size={18} />
            </div>
            <h3 className="text-xs sm:text-sm font-black leading-tight text-amber-100">
              {game.placement === 1
                ? `${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}首富诞生！`
                : `环游商战结算 · 第 ${game.placement} 名`}
            </h3>
          </div>
          <div
            role={game.rewardStorageFailed ? 'alert' : 'status'}
            aria-live="polite"
            className={`mt-1 inline-flex items-center gap-1 border-2 px-2.5 py-0.5 text-[11px] font-extrabold ${
              game.rewardStorageFailed
                ? 'border-rose-400 bg-[#3a1218] text-rose-200'
                : 'border-amber-300 bg-[#362208] text-amber-200'
            }`}
          >
            <PixelUiIcon name="honey" size={12} />
            <span>
              {game.rewardStorageFailed
                ? '本地存档写入失败，奖励未入账'
                : `结算奖励 +${game.rewardEarned} 蜜罐币`}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          {rankings.map((p, idx) => {
            const propVal = getPlayerPropertyValue(p.id, game.properties);
            const netWorth = getPlayerNetWorth(p, game.properties);
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-1.5 border-2 px-2 py-0.5 ${
                  idx === 0
                    ? 'border-amber-300 bg-[#33200a]'
                    : 'border-[var(--px-ink)] bg-[#19122e]'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="inline-flex items-center justify-center text-xs font-black w-5 shrink-0 text-amber-200">
                    {idx === 0 ? <PixelUiIcon name="crown" size={13} /> : `#${idx + 1}`}
                  </span>
                  <span
                    style={{ backgroundColor: p.color }}
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full px-keep-circle border border-white text-[10px] font-black text-[#1e1008]"
                  >
                    {p.shortTag}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold leading-tight text-amber-50 truncate">
                      {p.name} {p.id === 'player' ? '(你)' : ''}
                    </div>
                    <div className="text-[10px] leading-tight text-amber-200/75 truncate">
                      {p.bankrupt ? '已破产退场' : `现金 ¥${p.cash} · 地产 ¥${propVal}`}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] font-black text-amber-200">总资产 ¥{netWorth}</div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-1.5">
          <button
            ref={gameoverCtaRef}
            type="button"
            onClick={() => startNewGame(game.difficulty)}
            className="flex items-center justify-center gap-1 border-2 border-amber-200 bg-gradient-to-r from-amber-500 to-orange-500 py-1.5 text-xs font-black text-[#1e1008] hover:brightness-110 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              再来一局
              <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (Space)</span>
            </span>
          </button>
          <button type="button" onClick={returnToLobby} className="px-btn py-1.5 text-xs">
            <span>切换赛制</span>
          </button>
        </div>
      </div>
    ) : (
      /* Active Match Courtyard */
      <div
        className={`flex flex-col justify-between ${isCompactBoard ? 'h-auto' : 'h-full'} gap-1.5`}
      >
        {/* Top Turn Status + Round Bar */}
        <div
          className={`flex items-center justify-between gap-2 border-2 border-[var(--px-ink)] bg-[#120d24] px-2.5 py-1.5 ${
            isCompactBoard ? '[@media(max-height:480px)]:hidden' : ''
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              style={{ backgroundColor: currentPlayer.color }}
              className="flex h-6 w-6 items-center justify-center rounded-full px-keep-circle border border-white text-[11px] font-black text-[#0f172a] shrink-0"
            >
              {currentPlayer.shortTag}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-amber-100 truncate">
                {currentPlayer.isAI ? `${currentPlayer.name} 回合` : '你的回合'}
              </div>
              <div className="text-[10px] text-slate-400">
                第 {game.round} / {game.maxRounds} 回合
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[10px] text-slate-400">进度</div>
            <div className="px-bar w-20 h-2 mt-0.5">
              <div
                className="px-bar-fill bg-gradient-to-r from-emerald-400 to-amber-400 transition-all"
                style={{
                  width: `${Math.min(100, Math.round((game.round / game.maxRounds) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Center Dynamic Stage: Decision Card OR Dice + Event Banner */}
        {game.phase === 'decision' && game.pendingDecision ? (
          (() => {
            const dec = game.pendingDecision;
            const tile = BOARD_TILES[dec.tileIndex];
            return (
              <div className="flex-1 flex flex-col justify-between border-2 border-emerald-400 bg-gradient-to-b from-[#0b2b22] to-[#0e1526] p-2.5">
                <div className="flex items-start gap-2">
                  <span className="flex h-9 w-9 items-center justify-center border-2 border-amber-300/70 bg-[#1b1224] shrink-0">
                    <PixelUiIcon name={tile.icon} size={22} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-black text-amber-100">{tile.name}</span>
                      <span className="bg-emerald-950 border border-emerald-300/70 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                        {dec.type === 'buy'
                          ? '购地建摊'
                          : `升至 ${LEVEL_LABELS[dec.nextLevel]}`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-300 leading-snug">
                      {tile.isLandmark
                        ? '★ 地标建筑：拥有多处地标享联运租金加成！'
                        : '集齐同色街区可享 +25% 垄断租金加成！'}
                    </p>
                  </div>
                </div>

                {/* Rent Tier Preview */}
                {tile.rents && (
                  <div className="grid grid-cols-3 gap-1 my-1.5 text-center">
                    {([1, 2, 3] as const).map((lv) => {
                      const highlight = lv === dec.nextLevel;
                      return (
                        <div
                          key={lv}
                          className={`border-2 px-1 py-1 ${
                            highlight
                              ? 'border-amber-300 bg-[#362208] text-amber-100'
                              : 'border-[var(--px-ink)] bg-[#141026] text-slate-400'
                          }`}
                        >
                          <div className="text-[10px] font-bold">
                            {LEVEL_STARS[lv]} Lv.{lv}
                          </div>
                          <div className="text-xs font-black">租 ¥{tile.rents![lv - 1]}</div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleConfirmDecision}
                    className="flex items-center justify-center gap-1 border-2 border-emerald-200 bg-gradient-to-r from-emerald-500 to-teal-500 py-2 text-xs font-black text-[#1e1008] hover:brightness-110 cursor-pointer"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>
                      {dec.type === 'buy' ? '买下' : '升级'} (-¥{dec.cost})
                    </span>
                  </button>
                  <button type="button" onClick={handleSkipDecision} className="px-btn py-2 text-xs">
                    暂不需要
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (S)</span>
                  </button>
                </div>
              </div>
            );
          })()
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-2.5 border-2 border-[var(--px-ink)] bg-[#120d24] px-2.5 py-2 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 text-center">
            {/* Event / Status Banner */}
            {game.banner && (
              <div
                className={`w-full border-2 px-2.5 py-1.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 text-center ${
                  game.banner.tone === 'gold'
                    ? 'border-amber-300 bg-[#33200a] text-amber-100'
                    : game.banner.tone === 'emerald'
                      ? 'border-emerald-300 bg-[#0d2e24] text-emerald-100'
                      : game.banner.tone === 'rose'
                        ? 'border-rose-400 bg-[#361119] text-rose-100'
                        : game.banner.tone === 'violet'
                          ? 'border-violet-400 bg-[#26123d] text-violet-100'
                          : 'border-sky-400 bg-[#0e2438] text-sky-100'
                }`}
              >
                <div className="flex items-center justify-center gap-1.5 text-xs sm:text-sm font-extrabold leading-tight">
                  <PixelUiIcon name={game.banner.icon} size={14} />
                  <span>{game.banner.title}</span>
                </div>
                <div className="mt-0.5 text-[10px] sm:text-[11px] opacity-90 leading-snug [@media(max-height:480px)_and_(min-width:480px)]:truncate [@media(max-height:480px)_and_(max-width:479px)]:hidden">
                  {isCompactBoard
                    ? game.banner.subtitle.replace(/（或按空格键）|或按空格键/g, '')
                    : game.banner.subtitle}
                </div>
              </div>
            )}

            {/* Pixel Dice + Roll CTA */}
            <div className="flex items-center justify-center gap-3 [@media(max-height:480px)_and_(max-width:479px)]:gap-2">
              <PixelDice value={game.diceValue} rolling={game.phase === 'rolling'} fast={fastMode} />
              <div className="flex flex-col items-start gap-1">
                <button
                  type="button"
                  disabled={!isHumanRollReady}
                  onClick={() => executeRoll(runIdRef.current)}
                  className={`flex items-center gap-1.5 border-2 px-4 py-2 [@media(max-height:480px)_and_(min-width:480px)]:px-3 [@media(max-height:480px)_and_(min-width:480px)]:py-1.5 [@media(max-height:480px)_and_(max-width:479px)]:px-3 [@media(max-height:480px)_and_(max-width:479px)]:py-1 text-xs sm:text-sm font-black transition-all ${
                    isHumanRollReady
                      ? 'border-amber-200 bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 text-[#1e1008] hover:brightness-110 active:scale-95 cursor-pointer shadow-[3px_3px_0_var(--px-ink)]'
                      : 'border-[#3d293e] bg-[#1b1224] text-amber-200/55 cursor-not-allowed'
                  }`}
                >
                  <Dice5 className="w-4 h-4" />
                  <span>
                    {isHumanRollReady
                      ? '掷骰子！'
                      : game.phase === 'rolling'
                        ? '掷骰中...'
                        : game.phase === 'moving'
                          ? '前进中...'
                          : '对手行动中'}
                  </span>
                </button>
                {isHumanRollReady ? (
                  <span className="hidden md:inline [@media(pointer:coarse)]:hidden text-[10px] text-slate-400">
                    快捷键 Space / Enter
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400 [@media(max-height:480px)_and_(max-width:479px)]:hidden">点击任意格子可查看地产详情</span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Bottom Courtyard Inspector / Tip Strip */}
        {inspectedTileDef ? (
          <div className="flex items-center justify-between gap-2 border-2 border-sky-400/70 bg-[#0e2438] px-2.5 py-1.5 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <PixelUiIcon name={inspectedTileDef.icon} size={16} />
              <div className="min-w-0">
                <div className="font-extrabold text-sky-100 truncate">
                  #{inspectedTileDef.index} {inspectedTileDef.name}
                  {inspectedProp
                    ? ` · ${
                        game.players.find((p) => p.id === inspectedProp.ownerId)?.shortTag ?? ''
                      }${LEVEL_LABELS[inspectedProp.level]}`
                    : ''}
                </div>
                <div className="text-[10px] text-sky-200/85 truncate">
                  {inspectedTileDef.kind === 'property' && inspectedTileDef.rents
                    ? `购¥${inspectedTileDef.price} · 租 ${inspectedTileDef.rents.join('/')}`
                    : inspectedTileDef.subtitle ?? '小镇特色地块'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInspectedTile(null)}
              className="text-sky-300 hover:text-white shrink-0 cursor-pointer"
              aria-label="关闭地块信息"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1.5 border-2 border-[var(--px-ink)] bg-[#140e26] px-2 py-1 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)_and_(max-width:479px)]:hidden text-[10px] text-slate-300">
            <span className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
              <Info className="w-3 h-3 text-amber-300 shrink-0" />
              <span className="truncate">起点+300 · 温泉+100 · 地标联运</span>
            </span>
            <span className="shrink-0 whitespace-nowrap text-amber-200 font-bold">
              现金 ¥{game.players[0].cash}
            </span>
          </div>
        )}
      </div>
    );

  return (
    <div
      data-px-theme="arcade"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#0b0a16]/88 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose =
          backdropDownRef.current &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
        backdropDownRef.current = false;
        if (shouldClose) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      <style>{`
        @keyframes fmpDiceTumble {
          0% { transform: rotate(-10deg) scale(1.06); }
          33% { transform: rotate(12deg) scale(0.95); }
          66% { transform: rotate(-8deg) scale(1.08); }
          100% { transform: rotate(10deg) scale(1.0); }
        }
        @keyframes fmpDiceSettle {
          0% { transform: scale(1.18); }
          100% { transform: scale(1); }
        }
        @keyframes fmpPawnHop {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
        .fmp-dice-tumble {
          animation: fmpDiceTumble 150ms linear infinite;
        }
        .fmp-dice-tumble-fast {
          animation: fmpDiceTumble 80ms linear infinite;
        }
        .fmp-dice-settle {
          animation: fmpDiceSettle 200ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .fmp-pawn-active {
          animation: fmpPawnHop 580ms ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .fmp-dice-tumble,
          .fmp-dice-tumble-fast,
          .fmp-dice-settle,
          .fmp-pawn-active {
            animation: none !important;
          }
        }
        @media (max-height: 820px) {
          .fmp-courtyard {
            padding: 0.375rem !important;
          }
          .fmp-compact-badge {
            display: none !important;
          }
          .fmp-diff-desc {
            display: none !important;
          }
        }
      `}</style>

      <div
        ref={modalRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`福瑞大富翁·${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}环游记`}
        className="px-modal relative w-full max-w-5xl h-[min(95dvh,760px)] max-h-full [@media(max-height:480px)]:h-full text-amber-50 focus:outline-none"
      >
        <KoiParticleOverlay ref={koiRef} />
        {/* Top Compact Single-Line Header Bar */}
        <div className="px-modal-head flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 [@media(max-height:480px)]:py-0.5 sm:gap-2 sm:px-3 [[data-px-fullscreen=true]_&]:px-4 [[data-px-fullscreen=true]_&]:py-2">
          <div className="flex items-center gap-2 min-w-0">
            <PixelArcadeCartridgeIcon id="monopoly" size={24} className="!h-6 !w-6 shrink-0 sm:!h-8 sm:!w-8" />
            <div className="min-w-0 flex items-center gap-2 flex-nowrap">
              <h2 className="text-sm sm:text-base font-extrabold tracking-wide text-[var(--px-head-fg)] truncate">
                福瑞大富翁
                <span className="hidden sm:inline">
                  {' '}· {EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}环游记
                </span>
              </h2>
              {game.phase !== 'lobby' && (
                <span className="px-badge hidden md:inline-flex items-center gap-1 text-[11px] shrink-0 whitespace-nowrap">
                  第 {game.round}/{game.maxRounds} 回合
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                toggleFastMode();
              }}
              aria-label={fastMode ? '当前 2× 极速，点击切换 1× 标准' : '当前 1× 标准，点击切换 2× 极速'}
              className={`px-btn text-[11px] whitespace-nowrap max-sm:!px-1.5 ${fastMode ? 'px-btn-accent' : ''}`}
              title="回合加速开关：切换 1× / 2× 对手与骰子速度 (快捷键 F)"
            >
              <FastForward className="w-3.5 h-3.5 shrink-0" />
              <span>
                {fastMode ? '2×' : '1×'}
                <span className="hidden sm:inline"> {fastMode ? '极速' : '标准'}</span>
              </span>
            </button>

            <div
              className="px-plate hidden sm:inline-flex items-center gap-1 text-xs text-amber-200 whitespace-nowrap"
              title="小镇统一蜜罐币余额"
            >
              <PixelUiIcon name="honey" size={13} />
              <span className="tabular-nums">{honeyCoins}</span>
            </div>

            <div className="px-plate hidden sm:inline-flex items-center gap-1 text-[11px] text-violet-100 whitespace-nowrap">
              <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="tabular-nums">
                {saveData.wins}胜 · 最高¥{saveData.bestNetWorth}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              title="关闭 (ESC)"
              aria-label="关闭福瑞大富翁"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Compact Net Worth & Property Count Overview Bar */}
        <div
          className="shrink-0 grid grid-cols-3 gap-1.5 border-b-2 border-[var(--px-ink)] bg-[#140e24] px-2.5 py-1 [@media(max-height:480px)_and_(min-width:480px)]:py-0.5 [@media(max-height:480px)_and_(max-width:479px)]:py-0 sm:px-3 [[data-px-fullscreen=true]_&]:gap-2.5 [[data-px-fullscreen=true]_&]:px-4 [[data-px-fullscreen=true]_&]:py-1.5"
          aria-label="地产资产概览条"
        >
          {rankings.map((p, rankIdx) => {
            const propCount = getPlayerPropertyCount(p.id, game.properties);
            const netWorth = getPlayerNetWorth(p, game.properties);
            const isLeader = rankIdx === 0 && !p.bankrupt;
            const isTurn =
              game.phase !== 'lobby' &&
              game.phase !== 'gameover' &&
              game.players[game.turnIndex]?.id === p.id;
            const barPct = p.bankrupt
              ? 0
              : Math.max(8, Math.round((netWorth / maxLedgerNetWorth) * 100));

            return (
              <div
                key={p.id}
                style={{
                  borderColor: isTurn
                    ? p.color
                    : isLeader
                      ? 'rgba(251,191,36,0.65)'
                      : 'rgba(71,85,105,0.55)',
                }}
                className={`relative overflow-hidden border px-2 py-0.5 [@media(max-height:480px)_and_(min-width:480px)]:px-1.5 [@media(max-height:480px)_and_(max-width:479px)]:px-1.5 [@media(max-height:480px)_and_(max-width:479px)]:py-0 transition-colors ${
                  p.bankrupt
                    ? 'bg-[#100b1d] opacity-55'
                    : isTurn
                      ? 'bg-[#261645]'
                      : 'bg-[#18112e]'
                }`}
              >
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-1.5 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:items-center [@media(max-height:480px)]:justify-between [@media(max-height:480px)]:gap-1 min-w-0 text-[10px] sm:text-[11px]">
                  <div className="flex items-center gap-1 min-w-0">
                    {isLeader ? (
                      <Crown className="w-3 h-3 text-amber-300 shrink-0" />
                    ) : (
                      <span className="text-[10px] font-black text-slate-400 shrink-0">
                        #{rankIdx + 1}
                      </span>
                    )}
                    <span
                      style={{ backgroundColor: p.color }}
                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full px-keep-circle border border-white/80 text-[10px] font-black text-[#1e1008]"
                    >
                      {p.shortTag}
                    </span>
                    <span className="font-extrabold text-amber-50 truncate [@media(max-height:480px)_and_(max-width:479px)]:hidden">
                      {p.name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end [@media(max-height:480px)]:justify-end gap-1.5 [@media(max-height:480px)_and_(max-width:479px)]:gap-1 shrink-0 tabular-nums">
                    <span className="hidden md:inline text-[10px] font-bold text-emerald-300">
                      现¥{p.cash}
                    </span>
                    <span className="inline-flex items-center gap-0.5 bg-[#1b1224] border border-amber-400/35 px-1 py-0 text-[10px] font-extrabold text-amber-200">
                      <Building2 className="w-2.5 h-2.5 shrink-0" />
                      <span>{propCount}</span>
                    </span>
                    <span className="font-black text-amber-200">
                      {p.bankrupt ? (
                        '破产'
                      ) : (
                        <>
                          <span className="hidden sm:inline">总</span>¥{netWorth}
                        </>
                      )}
                    </span>
                  </div>
                </div>
                <div className="mt-0.5 h-1 [@media(max-height:480px)_and_(min-width:480px)]:h-0.5 [@media(max-height:480px)_and_(max-width:479px)]:hidden w-full bg-[#1b1224] overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{ width: `${barPct}%`, backgroundColor: p.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Main Content Split: Square 6x6 Perimeter Board + Right Info Sidebar */}
        <div
          ref={splitContainerRef}
          className="flex-1 min-h-0 flex flex-col sm:flex-row [@media(max-height:520px)_and_(min-width:480px)]:flex-row gap-2 p-2 sm:p-2.5 [@media(min-height:481px)_and_(max-height:520px)_and_(min-width:480px)]:gap-1.5 [@media(min-height:481px)_and_(max-height:520px)_and_(min-width:480px)]:p-1.5 [@media(max-height:480px)_and_(min-width:480px)]:p-1 [@media(max-height:480px)_and_(max-width:479px)]:px-2.5 [@media(max-height:480px)_and_(max-width:479px)]:py-1 [@media(max-height:480px)]:gap-1 overflow-y-auto sm:overflow-hidden [@media(max-height:520px)_and_(min-width:480px)]:overflow-hidden [[data-px-fullscreen=true]_&]:gap-3 [[data-px-fullscreen=true]_&]:p-3"
        >
          {/* Left: 20-Tile Square Ring Board */}
          <div
            ref={boardStageRef}
            className="shrink-0 sm:shrink sm:flex-1 [@media(max-height:520px)_and_(min-width:480px)]:shrink [@media(max-height:520px)_and_(min-width:480px)]:flex-1 min-w-0 sm:min-h-0 [@media(max-height:520px)_and_(min-width:480px)]:min-h-0 flex items-center justify-center overflow-hidden"
          >
            <div
              className={`relative grid grid-cols-6 grid-rows-6 gap-0.5 p-1 sm:gap-1 sm:p-1.5 [@media(max-height:520px)]:gap-0.5 [@media(max-height:520px)]:p-0.5 overflow-hidden box-border ${
                isShortPortrait
                  ? 'min-w-0 w-full'
                  : 'aspect-square w-[min(100%,540px)] min-w-[220px] min-h-[220px] sm:min-w-[240px] sm:min-h-[240px] [@media(max-height:520px)]:min-w-[180px] [@media(max-height:520px)]:min-h-[180px]'
              } shrink-0 border-2 border-[var(--px-ink)] bg-[#1b1224] shadow-[inset_0_0_0_2px_var(--px-frame)]`}
              style={
                boardSide
                  ? isShortPortrait
                    ? { width: '100%', height: `${boardSide}px` }
                    : { width: `${boardSide}px`, height: `${boardSide}px` }
                  : undefined
              }
            >
              {/* 20 Perimeter Tiles */}
              {BOARD_TILES.map((tile) => {
                const prop = game.properties[tile.index];
                const owner = prop
                  ? game.players.find((p) => p.id === prop.ownerId)
                  : undefined;
                const playersHere = game.players.filter(
                  (p) => !p.bankrupt && p.pos === tile.index
                );
                const isActiveTarget =
                  game.phase !== 'lobby' && currentPlayer.pos === tile.index;
                const isInspected = inspectedTile === tile.index;
                const rentInfo =
                  prop && tile.kind === 'property'
                    ? computeTileRent(tile, prop.level, prop.ownerId, game.properties)
                    : null;

                return (
                  <button
                    key={tile.index}
                    type="button"
                    onClick={(e) => {
                      if (e.detail > 0) e.currentTarget.blur();
                      soundEngine.playClick();
                      setInspectedTile((prev) => (prev === tile.index ? null : tile.index));
                    }}
                    style={{
                      gridRow: tile.row + 1,
                      gridColumn: tile.col + 1,
                      borderColor: isActiveTarget
                        ? '#fbbf24'
                        : isInspected
                          ? '#38bdf8'
                          : owner
                            ? owner.color
                            : 'rgba(148,163,184,0.28)',
                    }}
                    className={`relative flex min-w-0 min-h-0 flex-col justify-between overflow-hidden bg-gradient-to-b ${tile.tileBg} ${
                      isShortPortrait
                        ? 'border p-0'
                        : 'border-2 p-[1px] sm:p-1 [@media(max-height:520px)]:p-[1px]'
                    } text-left transition-transform hover:brightness-110 cursor-pointer select-none ${
                      isActiveTarget ? 'ring-2 ring-amber-300/80 z-10' : ''
                    }`}
                  >
                    {isShortPortrait ? (
                      <>
                        {/* 2px District / Ownership Top Accent Band */}
                        <div
                          className="h-[2px] w-full shrink-0"
                          style={{
                            backgroundColor: owner ? owner.color : tile.bandColor,
                          }}
                        />
                        {/* Compact Row 1: Pawns (when occupied) + Tile Name */}
                        <div className="flex w-full min-w-0 items-center justify-center gap-0.5 px-0.5 leading-none">
                          {playersHere.length > 0 && (
                            <div className="flex shrink-0 items-center -space-x-1">
                              {playersHere.map((p) => {
                                const isTurn =
                                  game.phase !== 'lobby' &&
                                  game.players[game.turnIndex]?.id === p.id;
                                return (
                                  <span
                                    key={p.id}
                                    style={{ backgroundColor: p.color }}
                                    className={`flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-full px-keep-circle border border-white text-[10px] font-black leading-none text-[#0f172a] ${
                                      isTurn ? 'fmp-pawn-active z-20' : 'opacity-95'
                                    }`}
                                    title={p.name}
                                  />
                                );
                              })}
                            </div>
                          )}
                          <span className="min-w-0 truncate text-[10px] font-extrabold leading-none tracking-tight text-amber-50">
                            {tile.compactName}
                          </span>
                        </div>
                        {/* Compact Row 2: Price / Owner+Rent / Compact Special Label */}
                        <div className="flex w-full min-w-0 items-center justify-center px-0.5 pb-[1px] leading-none">
                          {tile.kind === 'property' ? (
                            <span
                              className={`max-w-full truncate px-0.5 text-[10px] font-extrabold leading-none tabular-nums ${
                                rentInfo
                                  ? 'bg-[#362208] text-amber-200'
                                  : 'text-amber-100/90'
                              }`}
                            >
                              {rentInfo && owner
                                ? `${owner.shortTag}¥${rentInfo.rent}`
                                : `¥${tile.price}`}
                            </span>
                          ) : (
                            <span className="max-w-full truncate text-[10px] font-bold leading-none text-amber-200/90 whitespace-nowrap">
                              {tile.kind === 'start'
                                ? '+300'
                                : tile.kind === 'fate'
                                  ? '命运'
                                  : tile.kind === 'chance'
                                    ? '机会'
                                    : '+100'}
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Top District / Ownership Strip */}
                        <div
                          className="flex items-center justify-between gap-0.5 px-0.5 py-0 sm:px-1 sm:py-0.5 [@media(max-height:520px)]:px-0.5 [@media(max-height:520px)]:py-0 text-[10px] font-extrabold leading-none"
                          style={{
                            backgroundColor: owner ? owner.color : `${tile.bandColor}38`,
                            color: owner ? '#1e1008' : '#fef3c7',
                          }}
                        >
                          <span className="truncate">
                            {owner
                              ? `${owner.shortTag}${LEVEL_STARS[prop!.level]}`
                              : tile.isLandmark
                                ? '★地标'
                                : tile.kind === 'property'
                                  ? '空地'
                                  : tile.kind === 'start'
                                    ? 'GO!'
                                    : tile.kind === 'rest'
                                      ? '休整'
                                      : '事件'}
                          </span>
                          {!isCompactBoard && (
                            <span className="hidden sm:inline opacity-75 shrink-0">#{tile.index}</span>
                          )}
                        </div>

                        {/* Center Pixel Icon & Tile Name (when players occupy tile, tokens sit in top icon slot so title stays 100% readable!) */}
                        <div className="flex w-full min-w-0 flex-col items-center justify-center text-center my-auto px-0">
                          {playersHere.length > 0 ? (
                            <div className="flex items-center justify-center -space-x-1 sm:space-x-0 sm:gap-0.5 [@media(max-height:520px)]:-space-x-1 [@media(max-height:520px)]:gap-0 min-h-[12px] sm:min-h-[18px] [@media(max-height:520px)]:min-h-[12px]">
                              {playersHere.map((p) => {
                                const isTurn =
                                  game.phase !== 'lobby' &&
                                  game.players[game.turnIndex]?.id === p.id;
                                return (
                                  <span
                                    key={p.id}
                                    style={{ backgroundColor: p.color }}
                                    className={`flex h-3 w-3 sm:h-4 sm:w-4 [@media(max-height:520px)]:h-3 [@media(max-height:520px)]:w-3 items-center justify-center rounded-full px-keep-circle border border-white text-[10px] font-black leading-none text-[#0f172a] shadow-sm ${
                                      isTurn ? 'fmp-pawn-active scale-110 z-20' : 'opacity-95'
                                    }`}
                                    title={p.name}
                                  >
                                    {p.shortTag}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <PixelUiIcon
                              name={tile.icon}
                              size={15}
                              className="max-sm:!h-3 max-sm:!w-3 [@media(max-height:520px)]:!h-3 [@media(max-height:520px)]:!w-3"
                            />
                          )}
                          <span className="mt-0 sm:mt-0.5 [@media(max-height:520px)]:mt-0 max-w-full truncate px-0.5 text-[10px] leading-[1.05] font-extrabold tracking-tight text-amber-50">
                            {isCompactBoard ? (
                              tile.compactName
                            ) : (
                              <>
                                <span className="sm:hidden">{tile.compactName}</span>
                                <span className="hidden sm:inline">{tile.shortName}</span>
                              </>
                            )}
                          </span>
                        </div>

                        {/* Bottom Price / Rent Pill */}
                        <div className="flex items-center justify-center">
                          {tile.kind === 'property' ? (
                            <span
                              className={`px-0.5 py-0 text-[10px] leading-[1.05] sm:px-1 sm:py-0.5 [@media(max-height:520px)]:px-0.5 [@media(max-height:520px)]:py-0 font-extrabold ${
                                rentInfo
                                  ? 'bg-[#362208] text-amber-200 border border-amber-300/50'
                                  : 'bg-[var(--px-bg-2)] text-amber-100/90 border border-amber-800/55'
                              }`}
                            >
                              {rentInfo ? `租¥${rentInfo.rent}` : `¥${tile.price}`}
                            </span>
                          ) : (
                            <span className="max-w-full truncate bg-[var(--px-bg-2)] px-0.5 py-0 text-[10px] leading-[1.05] sm:px-1 sm:py-0.5 [@media(max-height:520px)]:px-0.5 [@media(max-height:520px)]:py-0 font-bold text-amber-200/90 whitespace-nowrap">
                              {tile.kind === 'start' ? (
                                <>
                                  {!isCompactBoard && (
                                    <span className="hidden sm:inline [@media(max-height:520px)]:hidden">
                                      经过
                                    </span>
                                  )}
                                  +300
                                </>
                              ) : (
                                tile.subtitle
                              )}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </button>
                );
              })}

              {/* Center 4x4 Courtyard */}
              <div
                style={{ gridRow: '2 / 6', gridColumn: '2 / 6' }}
                className={`fmp-courtyard relative flex flex-col justify-between overflow-x-hidden overflow-y-auto border-2 border-[var(--px-frame-hi)] bg-gradient-to-br from-[#2a1b2e] via-[#1b1224] to-[#261816] ${
                  isCompactCourtyard ? 'p-1.5' : 'p-1.5 sm:p-2'
                }`}
              >
                {!isCompactBoard ? (
                  courtyardControls
                ) : game.phase === 'lobby' ? (
                  <div className="pointer-events-none flex h-full select-none flex-col items-center justify-center gap-1 px-1 text-center">
                    <div className="inline-flex h-7 w-7 items-center justify-center border-2 border-amber-300/70 bg-[#362208]">
                      <PixelUiIcon name="crown" size={16} />
                    </div>
                    <div className="text-[11px] font-black leading-tight text-amber-100">
                      {EDITION.isPureGame ? '福瑞大富翁' : '东东大富翁'}
                    </div>
                    <div className="text-[10px] font-bold leading-snug text-amber-200/80">
                      <span className="hidden sm:inline [@media(max-height:520px)_and_(min-width:480px)]:inline">
                        在右侧选赛制出发 →
                      </span>
                      <span className="inline sm:hidden [@media(max-height:520px)_and_(min-width:480px)]:hidden">
                        在下方选赛制出发 ↓
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="pointer-events-none flex h-full select-none flex-col items-center justify-center gap-1.5 px-1 text-center">
                    <div className="inline-flex items-center gap-1 border border-amber-300/60 bg-[#120d24]/90 px-1.5 py-0.5">
                      <span
                        style={{ backgroundColor: currentPlayer.color }}
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full px-keep-circle border border-white text-[10px] font-black text-[#0f172a]"
                      >
                        {currentPlayer.shortTag}
                      </span>
                      <span className="max-w-[84px] truncate text-[10px] font-extrabold text-amber-100">
                        {game.phase === 'gameover'
                          ? `第 ${game.placement} 名`
                          : currentPlayer.isAI
                            ? currentPlayer.name
                            : '你的回合'}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] font-black text-slate-300 tabular-nums">
                      R{game.round}/{game.maxRounds}
                    </div>
                    <div className="inline-flex items-center gap-1 border border-amber-400/70 bg-[#362208] px-2 py-0.5 text-[10px] font-black text-amber-200">
                      <Dice5 className="h-3 w-3 shrink-0" />
                      <span className="tabular-nums">{game.diceValue} 点</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Compact Courtyard Controls Card (full width, zero vertical clipping) */}
          {isCompactBoard && (
            <div className="px-card shrink-0 p-2 [@media(max-height:480px)]:p-1 flex flex-col gap-1.5 [@media(max-height:480px)]:gap-1 sm:hidden [@media(max-height:520px)_and_(min-width:480px)]:hidden">
              {courtyardControls}
            </div>
          )}

          {/* Right Sidebar: Tycoon Standings + Live Town Event Log */}
          <div
            ref={rightSidebarRef}
            className="w-full sm:w-[236px] md:w-[260px] lg:w-[276px] [[data-px-fullscreen=true]_&]:lg:w-[320px] [@media(max-height:520px)_and_(min-width:480px)_and_(max-width:639px)]:w-[min(280px,52%)] sm:overflow-y-auto [@media(max-height:520px)_and_(min-width:480px)]:overflow-y-auto shrink-0 flex flex-col gap-1.5 [[data-px-fullscreen=true]_&]:gap-2.5 min-h-0"
          >
            {/* Compact Courtyard Controls inside right scrollable column on short landscape / compact desktop */}
            {isCompactBoard && (
              <div className="px-card hidden shrink-0 p-2 flex-col gap-1.5 sm:flex [@media(max-height:520px)_and_(min-width:480px)]:flex">
                {courtyardControls}
              </div>
            )}
            {/* 3 Tycoon Cards */}
            <div className="px-card p-1.5 [[data-px-fullscreen=true]_&]:p-2 flex flex-col gap-1 [[data-px-fullscreen=true]_&]:gap-1.5 shrink-0">
              <div className="flex items-center justify-between px-0.5">
                <span className="flex items-center gap-1 text-xs font-extrabold text-amber-200">
                  <Crown className="w-3.5 h-3.5 text-amber-300" />
                  大亨资产榜
                </span>
                <span className="text-[10px] text-slate-400">现金 + 地产估值</span>
              </div>

              {rankings.map((p, rankIdx) => {
                const isTurn =
                  game.phase !== 'lobby' &&
                  game.phase !== 'gameover' &&
                  game.players[game.turnIndex]?.id === p.id;
                const propCount = getPlayerPropertyCount(p.id, game.properties);
                const propVal = getPlayerPropertyValue(p.id, game.properties);
                const netWorth = getPlayerNetWorth(p, game.properties);

                return (
                  <div
                    key={p.id}
                    style={{
                      borderColor: isTurn ? p.color : 'rgba(71,85,105,0.65)',
                    }}
                    className={`border-2 px-2 py-1 [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-1.5 transition-all ${
                      p.bankrupt
                        ? 'bg-[#120d22] opacity-55'
                        : isTurn
                          ? 'bg-[#261645]'
                          : 'bg-[#160f2b]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <StorySpeakerPortrait
                          speakerId={
                            p.id === 'fox'
                              ? 'adong'
                              : p.id === 'corgi'
                                ? 'wangcai'
                                : resolvePlayerPortraitSpeakerId(character.species)
                          }
                          speakerName={p.name}
                          size="xs"
                          tone="amber"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="text-xs font-extrabold text-amber-50 truncate">
                              {p.name}
                            </span>
                            {p.id === 'player' && (
                              <span className="bg-emerald-950 border border-emerald-400/50 px-1 text-[10px] font-bold text-emerald-200 shrink-0">
                                你
                              </span>
                            )}
                            {isTurn && (
                              <span className="bg-amber-950 border border-amber-400/60 px-1 text-[10px] font-bold text-amber-200 shrink-0">
                                行动中
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {p.bankrupt
                              ? '已破产'
                              : `位置：${BOARD_TILES[p.pos].shortName}`}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-black text-amber-200 shrink-0">
                        #{rankIdx + 1}
                      </span>
                    </div>

                    <div className="mt-1 grid grid-cols-3 gap-1 border border-[var(--px-ink)] bg-[#1b1224] px-1.5 py-0.5 [[data-px-fullscreen=true]_&]:py-1 text-center tabular-nums">
                      <div>
                        <div className="text-[10px] text-amber-200/70">现金</div>
                        <div className="text-[11px] font-extrabold text-emerald-300">
                          ¥{p.cash}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-amber-200/70">地产({propCount})</div>
                        <div className="text-[11px] font-extrabold text-sky-300">
                          ¥{propVal}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-amber-200/70">总资产</div>
                        <div className="text-[11px] font-black text-amber-200">
                          ¥{netWorth}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Live Event Feed Log */}
            <div className="px-card flex-1 min-h-[120px] p-1.5 [[data-px-fullscreen=true]_&]:p-2 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-800 shrink-0">
                <span className="flex items-center gap-1 text-xs font-extrabold text-amber-200">
                  <ScrollText className="w-3.5 h-3.5 text-amber-300" />
                  小镇实时播报
                </span>
                <span className="flex items-center gap-0.5 text-[10px] text-slate-400">
                  <Coins className="w-3 h-3 text-amber-300" />
                  净资产定胜负
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto mt-1.5 space-y-1 pr-0.5">
                {game.logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`border px-2 py-1 text-[11px] leading-snug ${
                      entry.tone === 'gold'
                        ? 'border-amber-400/50 bg-[#2c1c08] text-amber-100'
                        : entry.tone === 'good'
                          ? 'border-emerald-400/45 bg-[#0c261d] text-emerald-100'
                          : entry.tone === 'bad'
                            ? 'border-rose-400/45 bg-[#2e1017] text-rose-100'
                            : entry.tone === 'event'
                              ? 'border-violet-400/45 bg-[#221138] text-violet-100'
                              : 'border-slate-800 bg-[#140e26] text-slate-200'
                    }`}
                  >
                    <span className="mr-1 text-[10px] text-slate-400 font-bold">
                      R{entry.round}
                    </span>
                    <PixelUiIcon name={entry.icon} size={11} className="mr-1" />
                    <span>{entry.text}</span>
                  </div>
                ))}
              </div>

              {/* Bottom Quick Controls */}
              <div className="mt-2 pt-1.5 border-t border-slate-800 flex items-center justify-between gap-1.5 shrink-0">
                {game.phase !== 'lobby' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => startNewGame(game.difficulty)}
                      className="px-btn px-btn-accent flex-1 py-1 text-[11px]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      重开本局
                    </button>
                    <button
                      type="button"
                      onClick={returnToLobby}
                      className="px-btn flex-1 py-1 text-[11px]"
                    >
                      <Zap className="w-3 h-3" />
                      切换难度
                    </button>
                  </>
                ) : (
                  <div className="w-full text-center text-[10px] text-slate-400">
                    第 1 名全额蜜罐币 · 第 2 名 50% · 第 3 名 25%
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
