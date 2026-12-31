import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Crown,
  Eye,
  Flame,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { type CharacterConfig } from '../lib/character';
import { soundEngine } from '../lib/sound';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { EDITION } from '../lib/editionConfig';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

export interface FurryMemoryMatchModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

type DifficultyId = 'cozy' | 'forest' | 'starry' | 'abyss';
type GameStatus = 'ready' | 'playing' | 'won';

interface DifficultyConfig {
  readonly id: DifficultyId;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: PixelUiIconName;
  readonly cols: number;
  readonly rows: number;
  readonly pairs: number;
  readonly baseReward: number;
  readonly threeStarMoves: number;
  readonly twoStarMoves: number;
  readonly threeStarSec: number;
  readonly twoStarSec: number;
  readonly cardBackFrom: string;
  readonly cardBackTo: string;
  readonly cardBackBorder: string;
  readonly cardBackIcon: PixelUiIconName;
  readonly activeTabClass: string;
  readonly boardTintClass: string;
}

interface CardThemeDef {
  readonly id: string;
  readonly label: string;
  readonly accent: string;
  readonly bgFrom: string;
  readonly bgTo: string;
  readonly border: string;
  readonly text: string;
  readonly tag: string;
}

interface MemoryCard {
  readonly uid: string;
  readonly themeId: string;
  readonly theme: CardThemeDef;
  flipped: boolean;
  matched: boolean;
  justMatched: boolean;
}

interface DifficultyRecord {
  bestTimeSec: number | null;
  bestMoves: number | null;
  bestStars: 0 | 1 | 2 | 3;
  clears: number;
}

interface MemoryBestSave {
  records: Record<DifficultyId, DifficultyRecord>;
  totalClears: number;
  bestStreak: number;
}

interface VictorySummary {
  difficulty: DifficultyConfig;
  elapsedSec: number;
  moves: number;
  maxStreak: number;
  score: number;
  stars: 1 | 2 | 3;
  baseCoins: number;
  starBonusCoins: number;
  streakBonusCoins: number;
  totalCoins: number;
  isNewBestTime: boolean;
  isNewBestStars: boolean;
  coinSaveFailed?: boolean;
}

interface ComboFeedback {
  id: number;
  icon: PixelUiIconName;
  text: string;
  subtext: string;
  tone: 'gold' | 'violet' | 'cyan';
}

const STORAGE_KEY = 'dongdong_memory_best_v1';
const PEEK_DURATION_MS = 1500;
const MISMATCH_DELAY_MS = 640;

const DIFFICULTIES: readonly DifficultyConfig[] = [
  {
    id: 'cozy',
    label: '萌新花田',
    shortLabel: '4×3 (6对)',
    icon: 'spring',
    cols: 4,
    rows: 3,
    pairs: 6,
    baseReward: 20,
    threeStarMoves: 9,
    twoStarMoves: 13,
    threeStarSec: 35,
    twoStarSec: 60,
    cardBackFrom: '#2f6b4f',
    cardBackTo: '#1c4432',
    cardBackBorder: '#7bbf9b',
    cardBackIcon: 'spring',
    activeTabClass:
      'border-[#2a170b] bg-[#d6f0de] text-[#14532d]',
    boardTintClass: 'bg-[#ecdbb9] border-[#b88246]',
  },
  {
    id: 'forest',
    label: '森林探险',
    shortLabel: '4×4 (8对)',
    icon: 'compass',
    cols: 4,
    rows: 4,
    pairs: 8,
    baseReward: 38,
    threeStarMoves: 13,
    twoStarMoves: 18,
    threeStarSec: 55,
    twoStarSec: 90,
    cardBackFrom: '#6e4526',
    cardBackTo: '#472a15',
    cardBackBorder: '#d9a45b',
    cardBackIcon: 'paw',
    activeTabClass:
      'border-[#2a170b] bg-[#f8d47c] text-[#351b09]',
    boardTintClass: 'bg-[#e8d4ae] border-[#a9743b]',
  },
  {
    id: 'starry',
    label: '星夜秘境',
    shortLabel: '6×4 (12对)',
    icon: 'star',
    cols: 6,
    rows: 4,
    pairs: 12,
    baseReward: 65,
    threeStarMoves: 21,
    twoStarMoves: 29,
    threeStarSec: 95,
    twoStarSec: 150,
    cardBackFrom: '#5b3922',
    cardBackTo: '#382012',
    cardBackBorder: '#e7a93b',
    cardBackIcon: 'sparkle',
    activeTabClass:
      'border-[#2a170b] bg-[#fde68a] text-[#451a03]',
    boardTintClass: 'bg-[#e5cfa6] border-[#9a6630]',
  },
  {
    id: 'abyss',
    label: '深渊记忆王',
    shortLabel: '6×6 (18对)',
    icon: 'crown',
    cols: 6,
    rows: 6,
    pairs: 18,
    baseReward: 110,
    threeStarMoves: 34,
    twoStarMoves: 46,
    threeStarSec: 165,
    twoStarSec: 250,
    cardBackFrom: '#752f24',
    cardBackTo: '#4a1b14',
    cardBackBorder: '#f0b84c',
    cardBackIcon: 'crown',
    activeTabClass:
      'border-[#2a170b] bg-[#fed7aa] text-[#7c2d12]',
    boardTintClass: 'bg-[#e2c99d] border-[#8c5a28]',
  },
] as const;

const DIFFICULTY_MAP: Readonly<Record<DifficultyId, DifficultyConfig>> = {
  cozy: DIFFICULTIES[0],
  forest: DIFFICULTIES[1],
  starry: DIFFICULTIES[2],
  abyss: DIFFICULTIES[3],
};

const CARD_THEMES: readonly CardThemeDef[] = [
  {
    id: 'dongdong_fox',
    label: EDITION.isPureGame ? '绒谷赤狐' : '东东赤狐',
    accent: '#fb923c',
    bgFrom: '#fff1e6',
    bgTo: '#fdba74',
    border: '#ea580c',
    text: '#7c2d12',
    tag: '萌宠',
  },
  {
    id: 'corgi_coach',
    label: '柯基教官',
    accent: '#f59e0b',
    bgFrom: '#fef3c7',
    bgTo: '#fcd34d',
    border: '#d97706',
    text: '#78350f',
    tag: '萌宠',
  },
  {
    id: 'orange_cat',
    label: '橘猫学徒',
    accent: '#f97316',
    bgFrom: '#ffedd5',
    bgTo: '#fca5a5',
    border: '#dc2626',
    text: '#7f1d1d',
    tag: '萌宠',
  },
  {
    id: 'moon_bunny',
    label: '月兔甜心',
    accent: '#f472b6',
    bgFrom: '#fce7f3',
    bgTo: '#f9a8d4',
    border: '#db2777',
    text: '#831843',
    tag: '萌宠',
  },
  {
    id: 'bamboo_panda',
    label: '竹林熊猫',
    accent: '#34d399',
    bgFrom: '#ecfdf5',
    bgTo: '#6ee7b7',
    border: '#059669',
    text: '#064e3b',
    tag: '萌宠',
  },
  {
    id: 'aurora_wolf',
    label: '极光雪狼',
    accent: '#38bdf8',
    bgFrom: '#e0f2fe',
    bgTo: '#7dd3fc',
    border: '#0284c7',
    text: '#0c4a6e',
    tag: '萌宠',
  },
  {
    id: 'onsen_duck',
    label: '温泉小鸭',
    accent: '#facc15',
    bgFrom: '#fefce8',
    bgTo: '#fde047',
    border: '#ca8a04',
    text: '#713f12',
    tag: '萌宠',
  },
  {
    id: 'stardust_dragon',
    label: '星辰幼龙',
    accent: '#2dd4bf',
    bgFrom: '#ccfbf1',
    bgTo: '#5eead4',
    border: '#0d9488',
    text: '#134e4a',
    tag: '神兽',
  },
  {
    id: 'sweet_strawberry',
    label: '甜草莓',
    accent: '#fb7185',
    bgFrom: '#ffe4e6',
    bgTo: '#fda4af',
    border: '#e11d48',
    text: '#881337',
    tag: '农场',
  },
  {
    id: 'honey_pot',
    label: '黄金蜜罐',
    accent: '#fbbf24',
    bgFrom: '#fffbeb',
    bgTo: '#fbbf24',
    border: '#b45309',
    text: '#78350f',
    tag: '货币',
  },
  {
    id: 'sakura_petal',
    label: '樱花瓣',
    accent: '#f9a8d4',
    bgFrom: '#fdf2f8',
    bgTo: '#fbcfe8',
    border: '#ec4899',
    text: '#9d174d',
    tag: '风景',
  },
  {
    id: 'night_lantern',
    label: '夜市灯笼',
    accent: '#ef4444',
    bgFrom: '#fef2f2',
    bgTo: '#f87171',
    border: '#b91c1c',
    text: '#7f1d1d',
    tag: '夜市',
  },
  {
    id: 'forest_train',
    label: '森林列车',
    accent: '#84cc16',
    bgFrom: '#f7fee7',
    bgTo: '#bef264',
    border: '#4d7c0f',
    text: '#365314',
    tag: '小镇',
  },
  {
    id: 'zenith_blade',
    label: '万刃狐鸣',
    accent: '#818cf8',
    bgFrom: '#eef2ff',
    bgTo: '#a5b4fc',
    border: '#4f46e5',
    text: '#312e81',
    tag: '传说',
  },
  {
    id: 'chibi_hunter',
    label: '萌化猎梦',
    accent: '#c084fc',
    bgFrom: '#f3e8ff',
    bgTo: '#d8b4fe',
    border: '#9333ea',
    text: '#581c87',
    tag: '彩蛋',
  },
  {
    id: 'tonkotsu_ramen',
    label: '豚骨拉面',
    accent: '#fb923c',
    bgFrom: '#fff7ed',
    bgTo: '#fed7aa',
    border: '#c2410c',
    text: '#7c2d12',
    tag: '美食',
  },
  {
    id: 'star_telescope',
    label: '星穹望远镜',
    accent: '#60a5fa',
    bgFrom: '#eff6ff',
    bgTo: '#93c5fd',
    border: '#2563eb',
    text: '#1e3a8a',
    tag: '天文',
  },
  {
    id: 'limited_gacha',
    label: '限定扭蛋',
    accent: '#e879f9',
    bgFrom: '#fae8ff',
    bgTo: '#f0abfc',
    border: '#c026d3',
    text: '#701a75',
    tag: '限定',
  },
] as const;

/** Handcrafted 16x16 integer-grid pixel art sprites for all 18 Memory Match cards */
function MemoryCardPixelSprite({ id, className }: { id: string; className: string }) {
  const renderArt = () => {
    switch (id) {
      case 'dongdong_fox':
        return (
          <>
            <rect x="2" y="2" width="4" height="5" fill="#2a170b" />
            <rect x="10" y="2" width="4" height="5" fill="#2a170b" />
            <rect x="3" y="3" width="2" height="3" fill="#fb923c" />
            <rect x="11" y="3" width="2" height="3" fill="#fb923c" />
            <rect x="2" y="6" width="12" height="7" fill="#2a170b" />
            <rect x="4" y="12" width="8" height="2" fill="#2a170b" />
            <rect x="3" y="6" width="10" height="5" fill="#ea580c" />
            <rect x="3" y="10" width="4" height="2" fill="#fff7ed" />
            <rect x="9" y="10" width="4" height="2" fill="#fff7ed" />
            <rect x="5" y="11" width="6" height="2" fill="#fff7ed" />
            <rect x="5" y="8" width="2" height="2" fill="#2a170b" />
            <rect x="9" y="8" width="2" height="2" fill="#2a170b" />
            <rect x="7" y="11" width="2" height="1" fill="#2a170b" />
          </>
        );
      case 'corgi_coach':
        return (
          <>
            <rect x="2" y="1" width="4" height="5" fill="#2a170b" />
            <rect x="10" y="1" width="4" height="5" fill="#2a170b" />
            <rect x="3" y="2" width="2" height="3" fill="#f59e0b" />
            <rect x="11" y="2" width="2" height="3" fill="#f59e0b" />
            <rect x="2" y="5" width="12" height="9" fill="#2a170b" />
            <rect x="3" y="6" width="10" height="7" fill="#f59e0b" />
            <rect x="6" y="6" width="4" height="7" fill="#fffbeb" />
            <rect x="4" y="10" width="8" height="3" fill="#fffbeb" />
            <rect x="5" y="8" width="2" height="2" fill="#2a170b" />
            <rect x="9" y="8" width="2" height="2" fill="#2a170b" />
            <rect x="7" y="10" width="2" height="1" fill="#2a170b" />
            <rect x="7" y="12" width="2" height="1" fill="#fb7185" />
          </>
        );
      case 'orange_cat':
        return (
          <>
            <rect x="2" y="2" width="3" height="4" fill="#2a170b" />
            <rect x="11" y="2" width="3" height="4" fill="#2a170b" />
            <rect x="3" y="3" width="1" height="2" fill="#fda4af" />
            <rect x="12" y="3" width="1" height="2" fill="#fda4af" />
            <rect x="2" y="5" width="12" height="9" fill="#2a170b" />
            <rect x="3" y="6" width="10" height="7" fill="#fb923c" />
            <rect x="7" y="6" width="2" height="2" fill="#c2410c" />
            <rect x="4" y="8" width="2" height="2" fill="#15803d" />
            <rect x="10" y="8" width="2" height="2" fill="#15803d" />
            <rect x="7" y="10" width="2" height="1" fill="#fb7185" />
            <rect x="1" y="9" width="2" height="1" fill="#2a170b" />
            <rect x="13" y="9" width="2" height="1" fill="#2a170b" />
          </>
        );
      case 'moon_bunny':
        return (
          <>
            <rect x="4" y="1" width="3" height="6" fill="#2a170b" />
            <rect x="9" y="1" width="3" height="6" fill="#2a170b" />
            <rect x="5" y="2" width="1" height="4" fill="#f9a8d4" />
            <rect x="10" y="2" width="1" height="4" fill="#f9a8d4" />
            <rect x="3" y="6" width="10" height="8" fill="#2a170b" />
            <rect x="4" y="7" width="8" height="6" fill="#fff1f2" />
            <rect x="5" y="9" width="2" height="2" fill="#be185d" />
            <rect x="9" y="9" width="2" height="2" fill="#be185d" />
            <rect x="7" y="11" width="2" height="1" fill="#f472b6" />
          </>
        );
      case 'bamboo_panda':
        return (
          <>
            <rect x="2" y="2" width="4" height="4" fill="#1e293b" />
            <rect x="10" y="2" width="4" height="4" fill="#1e293b" />
            <rect x="2" y="5" width="12" height="9" fill="#1e293b" />
            <rect x="3" y="6" width="10" height="7" fill="#f8fafc" />
            <rect x="4" y="8" width="3" height="3" fill="#1e293b" />
            <rect x="9" y="8" width="3" height="3" fill="#1e293b" />
            <rect x="5" y="9" width="1" height="1" fill="#ffffff" />
            <rect x="10" y="9" width="1" height="1" fill="#ffffff" />
            <rect x="7" y="11" width="2" height="1" fill="#1e293b" />
            <rect x="13" y="10" width="2" height="4" fill="#10b981" />
          </>
        );
      case 'aurora_wolf':
        return (
          <>
            <rect x="2" y="1" width="4" height="5" fill="#0f172a" />
            <rect x="10" y="1" width="4" height="5" fill="#0f172a" />
            <rect x="3" y="2" width="2" height="3" fill="#7dd3fc" />
            <rect x="11" y="2" width="2" height="3" fill="#7dd3fc" />
            <rect x="2" y="5" width="12" height="9" fill="#0f172a" />
            <rect x="3" y="6" width="10" height="7" fill="#38bdf8" />
            <rect x="4" y="9" width="8" height="4" fill="#f0f9ff" />
            <rect x="5" y="7" width="2" height="2" fill="#fef08a" />
            <rect x="9" y="7" width="2" height="2" fill="#fef08a" />
            <rect x="7" y="10" width="2" height="2" fill="#0f172a" />
          </>
        );
      case 'onsen_duck':
        return (
          <>
            <rect x="4" y="3" width="8" height="10" fill="#2a170b" />
            <rect x="3" y="5" width="10" height="7" fill="#2a170b" />
            <rect x="5" y="4" width="6" height="8" fill="#facc15" />
            <rect x="4" y="6" width="8" height="5" fill="#fde047" />
            <rect x="5" y="7" width="2" height="2" fill="#2a170b" />
            <rect x="9" y="7" width="2" height="2" fill="#2a170b" />
            <rect x="6" y="9" width="4" height="2" fill="#f97316" />
            <rect x="5" y="2" width="6" height="2" fill="#ffffff" />
          </>
        );
      case 'stardust_dragon':
        return (
          <>
            <rect x="2" y="2" width="3" height="3" fill="#facc15" />
            <rect x="11" y="2" width="3" height="3" fill="#facc15" />
            <rect x="3" y="4" width="10" height="10" fill="#134e4a" />
            <rect x="4" y="5" width="8" height="8" fill="#14b8a6" />
            <rect x="5" y="7" width="2" height="2" fill="#fef08a" />
            <rect x="9" y="7" width="2" height="2" fill="#fef08a" />
            <rect x="6" y="10" width="4" height="2" fill="#99f6e4" />
            <rect x="7" y="2" width="2" height="3" fill="#fde047" />
          </>
        );
      case 'sweet_strawberry':
        return (
          <>
            <rect x="5" y="2" width="6" height="3" fill="#15803d" />
            <rect x="7" y="1" width="2" height="2" fill="#22c55e" />
            <rect x="3" y="5" width="10" height="6" fill="#2a170b" />
            <rect x="4" y="11" width="8" height="2" fill="#2a170b" />
            <rect x="6" y="13" width="4" height="2" fill="#2a170b" />
            <rect x="4" y="5" width="8" height="6" fill="#ef4444" />
            <rect x="5" y="11" width="6" height="2" fill="#dc2626" />
            <rect x="6" y="6" width="1" height="1" fill="#fef08a" />
            <rect x="10" y="7" width="1" height="1" fill="#fef08a" />
            <rect x="8" y="9" width="1" height="1" fill="#fef08a" />
            <rect x="6" y="10" width="1" height="1" fill="#fef08a" />
          </>
        );
      case 'honey_pot':
        return (
          <>
            <rect x="4" y="2" width="8" height="3" fill="#2a170b" />
            <rect x="5" y="3" width="6" height="1" fill="#92400e" />
            <rect x="3" y="5" width="10" height="9" fill="#2a170b" />
            <rect x="4" y="6" width="8" height="7" fill="#f59e0b" />
            <rect x="4" y="6" width="8" height="3" fill="#fde047" />
            <rect x="5" y="7" width="2" height="2" fill="#fffbeb" />
            <rect x="6" y="10" width="4" height="2" fill="#b45309" />
          </>
        );
      case 'sakura_petal':
        return (
          <>
            <rect x="6" y="1" width="4" height="14" fill="#2a170b" />
            <rect x="1" y="6" width="14" height="4" fill="#2a170b" />
            <rect x="4" y="4" width="8" height="8" fill="#2a170b" />
            <rect x="7" y="2" width="2" height="12" fill="#f9a8d4" />
            <rect x="2" y="7" width="12" height="2" fill="#f9a8d4" />
            <rect x="5" y="5" width="6" height="6" fill="#fbcfe8" />
            <rect x="7" y="7" width="2" height="2" fill="#facc15" />
          </>
        );
      case 'night_lantern':
        return (
          <>
            <rect x="6" y="1" width="4" height="2" fill="#2a170b" />
            <rect x="4" y="3" width="8" height="9" fill="#2a170b" />
            <rect x="3" y="5" width="10" height="5" fill="#2a170b" />
            <rect x="5" y="4" width="6" height="7" fill="#ef4444" />
            <rect x="4" y="5" width="8" height="5" fill="#f87171" />
            <rect x="6" y="5" width="4" height="5" fill="#fef08a" />
            <rect x="6" y="12" width="4" height="2" fill="#f59e0b" />
            <rect x="7" y="14" width="2" height="1" fill="#ef4444" />
          </>
        );
      case 'forest_train':
        return (
          <>
            <rect x="2" y="4" width="4" height="4" fill="#2a170b" />
            <rect x="3" y="2" width="2" height="2" fill="#e2e8f0" />
            <rect x="2" y="6" width="12" height="6" fill="#2a170b" />
            <rect x="8" y="3" width="6" height="9" fill="#2a170b" />
            <rect x="3" y="7" width="10" height="4" fill="#65a30d" />
            <rect x="9" y="4" width="4" height="4" fill="#bef264" />
            <rect x="10" y="5" width="2" height="2" fill="#38bdf8" />
            <rect x="4" y="12" width="3" height="2" fill="#2a170b" />
            <rect x="10" y="12" width="3" height="2" fill="#2a170b" />
          </>
        );
      case 'zenith_blade':
        return (
          <>
            <rect x="10" y="1" width="5" height="5" fill="#1e1b4b" />
            <rect x="8" y="3" width="5" height="5" fill="#1e1b4b" />
            <rect x="6" y="5" width="5" height="5" fill="#1e1b4b" />
            <rect x="11" y="2" width="3" height="2" fill="#e0e7ff" />
            <rect x="9" y="4" width="2" height="2" fill="#818cf8" />
            <rect x="7" y="6" width="2" height="2" fill="#6366f1" />
            <rect x="3" y="8" width="5" height="5" fill="#1e1b4b" />
            <rect x="4" y="9" width="3" height="2" fill="#facc15" />
            <rect x="2" y="12" width="3" height="3" fill="#1e1b4b" />
            <rect x="3" y="13" width="1" height="1" fill="#fde047" />
          </>
        );
      case 'chibi_hunter':
        return (
          <>
            <rect x="4" y="2" width="8" height="11" fill="#2e1065" />
            <rect x="3" y="4" width="10" height="9" fill="#2e1065" />
            <rect x="5" y="3" width="6" height="9" fill="#f3e8ff" />
            <rect x="4" y="5" width="8" height="7" fill="#e9d5ff" />
            <rect x="5" y="6" width="2" height="2" fill="#581c87" />
            <rect x="9" y="6" width="2" height="2" fill="#581c87" />
            <rect x="4" y="12" width="2" height="2" fill="#d8b4fe" />
            <rect x="7" y="12" width="2" height="2" fill="#d8b4fe" />
            <rect x="10" y="12" width="2" height="2" fill="#d8b4fe" />
          </>
        );
      case 'tonkotsu_ramen':
        return (
          <>
            <rect x="4" y="2" width="1" height="3" fill="#e2e8f0" />
            <rect x="8" y="1" width="1" height="4" fill="#e2e8f0" />
            <rect x="11" y="2" width="1" height="3" fill="#e2e8f0" />
            <rect x="2" y="6" width="12" height="7" fill="#2a170b" />
            <rect x="4" y="13" width="8" height="2" fill="#2a170b" />
            <rect x="3" y="7" width="10" height="2" fill="#fef08a" />
            <rect x="4" y="6" width="3" height="2" fill="#f97316" />
            <rect x="9" y="6" width="3" height="2" fill="#ffffff" />
            <rect x="3" y="9" width="10" height="3" fill="#dc2626" />
          </>
        );
      case 'star_telescope':
        return (
          <>
            <rect x="2" y="5" width="12" height="4" fill="#1e3a8a" />
            <rect x="3" y="6" width="9" height="2" fill="#60a5fa" />
            <rect x="11" y="4" width="3" height="6" fill="#1e3a8a" />
            <rect x="12" y="5" width="1" height="4" fill="#fde047" />
            <rect x="7" y="9" width="2" height="5" fill="#1e3a8a" />
            <rect x="4" y="12" width="3" height="2" fill="#3b82f6" />
            <rect x="9" y="12" width="3" height="2" fill="#3b82f6" />
            <rect x="12" y="1" width="2" height="2" fill="#fef08a" />
          </>
        );
      default:
        // limited_gacha
        return (
          <>
            <rect x="4" y="2" width="8" height="12" fill="#4a044e" />
            <rect x="3" y="4" width="10" height="8" fill="#4a044e" />
            <rect x="4" y="4" width="8" height="4" fill="#e879f9" />
            <rect x="4" y="8" width="8" height="4" fill="#fdf4ff" />
            <rect x="3" y="7" width="10" height="2" fill="#4a044e" />
            <rect x="7" y="7" width="2" height="2" fill="#fde047" />
            <rect x="5" y="4" width="2" height="2" fill="#fae8ff" />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`pointer-events-none shrink-0 ${className}`}
    >
      {renderArt()}
    </svg>
  );
}

function createEmptyRecord(): DifficultyRecord {
  return {
    bestTimeSec: null,
    bestMoves: null,
    bestStars: 0,
    clears: 0,
  };
}

function createDefaultSave(): MemoryBestSave {
  return {
    records: {
      cozy: createEmptyRecord(),
      forest: createEmptyRecord(),
      starry: createEmptyRecord(),
      abyss: createEmptyRecord(),
    },
    totalClears: 0,
    bestStreak: 0,
  };
}

function sanitizeRecord(raw: unknown): DifficultyRecord {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return createEmptyRecord();
  const obj = raw as Record<string, unknown>;
  const getOwn = (key: string) =>
    Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
  const rawBestTimeSec = getOwn('bestTimeSec');
  const rawBestMoves = getOwn('bestMoves');
  const rawBestStars = getOwn('bestStars');
  const rawClears = getOwn('clears');
  const bestTimeSec =
    typeof rawBestTimeSec === 'number' && Number.isFinite(rawBestTimeSec) && rawBestTimeSec >= 0
      ? Math.floor(rawBestTimeSec)
      : null;
  const bestMoves =
    typeof rawBestMoves === 'number' && Number.isFinite(rawBestMoves) && rawBestMoves > 0
      ? Math.floor(rawBestMoves)
      : null;
  const rawStars =
    typeof rawBestStars === 'number' && Number.isFinite(rawBestStars)
      ? Math.floor(rawBestStars)
      : 0;
  const bestStars = (rawStars >= 3 ? 3 : rawStars === 2 ? 2 : rawStars === 1 ? 1 : 0) as
    | 0
    | 1
    | 2
    | 3;
  const clears =
    typeof rawClears === 'number' && Number.isFinite(rawClears) && rawClears >= 0
      ? Math.floor(rawClears)
      : 0;
  return { bestTimeSec, bestMoves, bestStars, clears };
}

function loadMemoryBestSave(): MemoryBestSave {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultSave();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return createDefaultSave();
    const obj = parsed as Record<string, unknown>;
    const getOwn = (rec: Record<string, unknown>, key: string) =>
      Object.prototype.hasOwnProperty.call(rec, key) ? rec[key] : undefined;
    const rawRecordsVal = getOwn(obj, 'records');
    const rawRecs =
      rawRecordsVal && typeof rawRecordsVal === 'object' && !Array.isArray(rawRecordsVal)
        ? (rawRecordsVal as Record<string, unknown>)
        : {};
    const rawTotalClears = getOwn(obj, 'totalClears');
    const rawBestStreak = getOwn(obj, 'bestStreak');
    return {
      records: {
        cozy: sanitizeRecord(getOwn(rawRecs, 'cozy')),
        forest: sanitizeRecord(getOwn(rawRecs, 'forest')),
        starry: sanitizeRecord(getOwn(rawRecs, 'starry')),
        abyss: sanitizeRecord(getOwn(rawRecs, 'abyss')),
      },
      totalClears:
        typeof rawTotalClears === 'number' &&
        Number.isFinite(rawTotalClears) &&
        rawTotalClears >= 0
          ? Math.floor(rawTotalClears)
          : 0,
      bestStreak:
        typeof rawBestStreak === 'number' && Number.isFinite(rawBestStreak) && rawBestStreak >= 0
          ? Math.floor(rawBestStreak)
          : 0,
    };
  } catch {
    return createDefaultSave();
  }
}

function saveMemoryBestSave(data: MemoryBestSave): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    // Ignore private mode / quota errors
    return false;
  }
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildDeck(diff: DifficultyConfig): MemoryCard[] {
  const chosenThemes = shuffleArray(CARD_THEMES).slice(0, diff.pairs);
  const deck: MemoryCard[] = [];
  chosenThemes.forEach((theme, idx) => {
    deck.push({
      uid: `${theme.id}-a-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      themeId: theme.id,
      theme,
      flipped: false,
      matched: false,
      justMatched: false,
    });
    deck.push({
      uid: `${theme.id}-b-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      themeId: theme.id,
      theme,
      flipped: false,
      matched: false,
      justMatched: false,
    });
  });
  return shuffleArray(deck);
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function computeStarRating(diff: DifficultyConfig, moves: number, elapsedSec: number): 1 | 2 | 3 {
  if (moves <= diff.threeStarMoves && elapsedSec <= diff.threeStarSec) return 3;
  if (moves <= diff.twoStarMoves && elapsedSec <= diff.twoStarSec) return 2;
  return 1;
}

function computeComboMultiplier(streak: number): number {
  if (streak <= 1) return 1;
  return Math.min(4, 1 + (streak - 1) * 0.5);
}

export function FurryMemoryMatchModal({ open, character, onClose }: FurryMemoryMatchModalProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const victoryOverlayRef = useRef<HTMLDivElement | null>(null);
  const victoryCtaRef = useRef<HTMLButtonElement | null>(null);
  const [difficultyId, setDifficultyId] = useState<DifficultyId>('cozy');
  const difficultyIdRef = useRef<DifficultyId>(difficultyId);
  difficultyIdRef.current = difficultyId;
  const difficulty = DIFFICULTY_MAP[difficultyId];

  const [cards, setCards] = useState<MemoryCard[]>(() => buildDeck(DIFFICULTY_MAP.cozy));
  const [status, setStatus] = useState<GameStatus>('ready');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [mismatchUids, setMismatchUids] = useState<string[]>([]);
  const [isBusy, setIsBusy] = useState(false);

  const [moves, setMoves] = useState(0);
  const [matchedPairs, setMatchedPairs] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [score, setScore] = useState(0);

  const [peekCharges, setPeekCharges] = useState(1);
  const [isPeeking, setIsPeeking] = useState(false);
  const [peekMsLeft, setPeekMsLeft] = useState(0);

  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [bestSave, setBestSave] = useState<MemoryBestSave>(() => loadMemoryBestSave());
  const [victory, setVictory] = useState<VictorySummary | null>(null);
  const [feedback, setFeedback] = useState<ComboFeedback | null>(null);

  const mismatchTimerRef = useRef<number | null>(null);
  const mismatchUidsRef = useRef<string[]>([]);
  const busyRef = useRef<boolean>(false);
  const selectedUidsRef = useRef<string[]>([]);
  const cardsRef = useRef<MemoryCard[]>(cards);
  const movesRef = useRef<number>(0);
  const streakRef = useRef<number>(0);
  const maxStreakRef = useRef<number>(0);
  const scoreRef = useRef<number>(0);
  const peekTimerRef = useRef<number | null>(null);
  const peekCountdownRef = useRef<number | null>(null);
  const peekActiveRef = useRef<boolean>(false);
  const peekEndsAtRef = useRef<number | null>(null);
  const peekRemainingMsRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const matchPulseTimerRef = useRef<number | null>(null);
  const feedbackSeqRef = useRef(0);
  const victorySettledRef = useRef(false);
  const isPausedRef = useRef<boolean>(typeof document !== 'undefined' ? document.hidden : false);
  const elapsedBeforePauseMsRef = useRef<number>(0);
  const activeStartPerfRef = useRef<number | null>(null);
  const [isClockPaused, setIsClockPaused] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const cardElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());

  const emitCardBurst = useCallback(
    (
      uid: string,
      color: string,
      opts: { count?: number; speed?: number; kind?: 'petal' | 'goldCoin' | 'ember' | 'starGlint'; withPaw?: boolean }
    ) => {
      const el = cardElsRef.current.get(uid);
      if (el) {
        const rect = el.getBoundingClientRect();
        koiRef.current?.burstAtClientPoint(
          rect.left + rect.width * 0.5,
          rect.top + rect.height * 0.5,
          color,
          opts
        );
      } else {
        koiRef.current?.burst(0.38, 0.54, color, opts);
      }
    },
    []
  );

  const clearPendingTimers = useCallback(() => {
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
    if (peekTimerRef.current !== null) {
      window.clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
    if (peekCountdownRef.current !== null) {
      window.clearInterval(peekCountdownRef.current);
      peekCountdownRef.current = null;
    }
    peekActiveRef.current = false;
    peekEndsAtRef.current = null;
    peekRemainingMsRef.current = null;
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    if (matchPulseTimerRef.current !== null) {
      window.clearTimeout(matchPulseTimerRef.current);
      matchPulseTimerRef.current = null;
    }
  }, []);

  const showFeedback = useCallback(
    (icon: PixelUiIconName, text: string, subtext: string, tone: 'gold' | 'violet' | 'cyan') => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      feedbackSeqRef.current += 1;
      setFeedback({
        id: feedbackSeqRef.current,
        icon,
        text,
        subtext,
        tone,
      });
      feedbackTimerRef.current = window.setTimeout(() => {
        setFeedback(null);
        feedbackTimerRef.current = null;
      }, 1350);
    },
    []
  );

  const startBoard = useCallback(
    (targetDiffId: DifficultyId) => {
      clearPendingTimers();
      victorySettledRef.current = false;
      const cfg = DIFFICULTY_MAP[targetDiffId];
      const freshDeck = buildDeck(cfg);
      cardsRef.current = freshDeck;
      selectedUidsRef.current = [];
      busyRef.current = false;
      movesRef.current = 0;
      streakRef.current = 0;
      maxStreakRef.current = 0;
      scoreRef.current = 0;
      elapsedBeforePauseMsRef.current = 0;
      activeStartPerfRef.current = null;
      setDifficultyId(targetDiffId);
      setCards(freshDeck);
      setStatus('ready');
      setSelectedUids([]);
      mismatchUidsRef.current = [];
      setMismatchUids([]);
      setIsBusy(false);
      setMoves(0);
      setMatchedPairs(0);
      setElapsedSec(0);
      setStreak(0);
      setMaxStreak(0);
      setScore(0);
      setPeekCharges(1);
      setIsPeeking(false);
      setPeekMsLeft(0);
      setVictory(null);
      setFeedback(null);
    },
    [clearPendingTimers]
  );

  // Always reset board & reload records when active save slot changes (even while modal is closed)
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      clearPendingTimers();
      setHoneyCoins(getTownHoneyCoins());
      setBestSave(loadMemoryBestSave());
      startBoard(difficultyIdRef.current);
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, [clearPendingTimers, startBoard]);

  // Sync wallet & clean up timers safely when modal opens/closes; refresh across tabs while open
  useEffect(() => {
    if (open) {
      setHoneyCoins(getTownHoneyCoins());
      setBestSave(loadMemoryBestSave());
      const onStorage = (ev: StorageEvent) => {
        if (ev.storageArea !== window.localStorage) return;
        if (ev.key === null || ev.key === STORAGE_KEY) {
          setBestSave(loadMemoryBestSave());
        }
        if (ev.key === null || ev.key === 'dongdong_lying_flat_v1') {
          setHoneyCoins(getTownHoneyCoins());
        }
      };
      window.addEventListener('storage', onStorage);
      return () => {
        window.removeEventListener('storage', onStorage);
      };
    } else {
      clearPendingTimers();
      setIsPeeking(false);
      setPeekMsLeft(0);
      busyRef.current = false;
      setIsBusy(false);
      const pendingMismatch = mismatchUidsRef.current;
      if (pendingMismatch.length > 0) {
        mismatchUidsRef.current = [];
        setMismatchUids([]);
        const resetCards = cardsRef.current.map((c) =>
          pendingMismatch.includes(c.uid) && !c.matched ? { ...c, flipped: false } : c
        );
        cardsRef.current = resetCards;
        setCards(resetCards);
        selectedUidsRef.current = [];
        setSelectedUids([]);
      }
    }
  }, [open, clearPendingTimers, startBoard]);

  useEffect(() => clearPendingTimers, [clearPendingTimers]);

  const finishPeek = useCallback(() => {
    if (peekTimerRef.current !== null) {
      window.clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
    if (peekCountdownRef.current !== null) {
      window.clearInterval(peekCountdownRef.current);
      peekCountdownRef.current = null;
    }
    peekActiveRef.current = false;
    peekEndsAtRef.current = null;
    peekRemainingMsRef.current = null;
    busyRef.current = false;
    setIsPeeking(false);
    setPeekMsLeft(0);
  }, []);

  const startPeekTimers = useCallback(
    (durationMs: number) => {
      if (peekTimerRef.current !== null) {
        window.clearTimeout(peekTimerRef.current);
        peekTimerRef.current = null;
      }
      if (peekCountdownRef.current !== null) {
        window.clearInterval(peekCountdownRef.current);
        peekCountdownRef.current = null;
      }
      const safeMs = Math.max(0, Math.round(durationMs));
      if (safeMs <= 0) {
        finishPeek();
        return;
      }
      peekActiveRef.current = true;
      const endsAt = performance.now() + safeMs;
      peekEndsAtRef.current = endsAt;
      peekRemainingMsRef.current = null;
      setPeekMsLeft(safeMs);

      peekCountdownRef.current = window.setInterval(() => {
        if (peekEndsAtRef.current === null) return;
        const rem = Math.max(0, peekEndsAtRef.current - performance.now());
        setPeekMsLeft(rem);
        if (rem <= 0 && peekCountdownRef.current !== null) {
          window.clearInterval(peekCountdownRef.current);
          peekCountdownRef.current = null;
        }
      }, 80);

      peekTimerRef.current = window.setTimeout(() => {
        finishPeek();
      }, safeMs);
    },
    [finishPeek]
  );

  const pausePeekIfActive = useCallback(() => {
    if (!peekActiveRef.current || peekEndsAtRef.current === null) return;
    const rem = Math.max(0, peekEndsAtRef.current - performance.now());
    peekRemainingMsRef.current = rem;
    peekEndsAtRef.current = null;
    setPeekMsLeft(rem);
    if (peekTimerRef.current !== null) {
      window.clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
    if (peekCountdownRef.current !== null) {
      window.clearInterval(peekCountdownRef.current);
      peekCountdownRef.current = null;
    }
  }, []);

  const resumePeekIfPaused = useCallback(() => {
    if (!peekActiveRef.current || peekRemainingMsRef.current === null) return;
    const rem = peekRemainingMsRef.current;
    peekRemainingMsRef.current = null;
    startPeekTimers(rem);
  }, [startPeekTimers]);

  const getElapsedMs = useCallback((): number => {
    const base = elapsedBeforePauseMsRef.current;
    if (activeStartPerfRef.current === null) return base;
    return base + Math.max(0, performance.now() - activeStartPerfRef.current);
  }, []);

  const commitActiveElapsed = useCallback((): number => {
    if (activeStartPerfRef.current !== null) {
      elapsedBeforePauseMsRef.current += Math.max(0, performance.now() - activeStartPerfRef.current);
      activeStartPerfRef.current = null;
    }
    return elapsedBeforePauseMsRef.current;
  }, []);

  // Pause elapsed time & active peek timer on tab hidden, window blur, or occlusion by another dialog without double-pausing
  useEffect(() => {
    if (!open || status !== 'playing') {
      isPausedRef.current = typeof document !== 'undefined' ? document.hidden : false;
      setIsClockPaused(isPausedRef.current);
      return;
    }

    let windowBlurred = false;
    const isOccluded = (): boolean => {
      const ownDialog =
        modalRef.current?.closest<HTMLElement>('[role="dialog"]') ?? modalRef.current;
      return isElementOccludedByBlockingDialog(ownDialog);
    };
    const isBlocked = (): boolean => document.hidden || windowBlurred || isOccluded();

    const pauseAll = () => {
      if (isPausedRef.current) return;
      isPausedRef.current = true;
      const committedMs = commitActiveElapsed();
      const committedSec = Math.floor(committedMs / 1000);
      setElapsedSec((prev) => (prev === committedSec ? prev : committedSec));
      setIsClockPaused(true);
      pausePeekIfActive();
    };

    const resumeAll = () => {
      if (isBlocked()) return;
      if (!isPausedRef.current) return;
      isPausedRef.current = false;
      setIsClockPaused(false);
      resumePeekIfPaused();
    };

    const syncPauseState = () => {
      if (isBlocked()) {
        pauseAll();
      } else {
        resumeAll();
      }
    };

    const handleVisibilityChange = () => syncPauseState();
    const handleWindowBlur = () => {
      windowBlurred = true;
      pauseAll();
    };
    const handleWindowFocus = () => {
      windowBlurred = false;
      syncPauseState();
    };

    if (isBlocked()) {
      pauseAll();
    } else {
      isPausedRef.current = false;
      setIsClockPaused(false);
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    const unsubDialogs = subscribeVisibleDialogs(syncPauseState);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      unsubDialogs();
    };
  }, [open, status, commitActiveElapsed, pausePeekIfActive, resumePeekIfPaused]);

  // Monotonic performance.now() game clock ticking only while playing and active (not hidden / blurred)
  useEffect(() => {
    if (!open || status !== 'playing' || isClockPaused) return;
    if (activeStartPerfRef.current === null) {
      activeStartPerfRef.current = performance.now();
    }
    const syncDisplay = () => {
      const sec = Math.floor(getElapsedMs() / 1000);
      setElapsedSec((prev) => (prev === sec ? prev : sec));
    };
    syncDisplay();
    const timer = window.setInterval(syncDisplay, 150);
    return () => {
      window.clearInterval(timer);
      const totalMs = commitActiveElapsed();
      const sec = Math.floor(totalMs / 1000);
      setElapsedSec((prev) => (prev === sec ? prev : sec));
    };
  }, [open, status, isClockPaused, getElapsedMs, commitActiveElapsed]);

  const handleActivatePeek = useCallback(() => {
    if (status === 'won' || busyRef.current || isBusy || isPeeking || peekCharges <= 0) return;

    busyRef.current = true;
    soundEngine.playDoorOpen();
    if (status === 'ready') {
      if (activeStartPerfRef.current === null && !isPausedRef.current) {
        activeStartPerfRef.current = performance.now();
      }
      setStatus('playing');
    }
    setPeekCharges((c) => Math.max(0, c - 1));
    setIsPeeking(true);
    koiRef.current?.electricHit(0.38, 0.54, '#38bdf8', 10);
    showFeedback('sparkle', '星光透视发动！', '全牌显形 1.5 秒，快记下配对位置', 'cyan');

    startPeekTimers(PEEK_DURATION_MS);
  }, [status, isBusy, isPeeking, peekCharges, showFeedback, startPeekTimers]);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  useEffect(() => {
    if (!open || !victory) return;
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
        victoryCtaRef.current &&
        victoryCtaRef.current.isConnected &&
        !victoryCtaRef.current.disabled
          ? victoryCtaRef.current
          : modalEl;
      if (target && target.isConnected) {
        target.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, victory]);

  const keydownStateRef = useRef({
    peekCharges,
    isPeeking,
    isBusy,
    status,
    handleActivatePeek,
    startBoard,
    difficultyId,
  });
  keydownStateRef.current = {
    peekCharges,
    isPeeking,
    isBusy,
    status,
    handleActivatePeek,
    startBoard,
    difficultyId,
  };

  // Keyboard shortcuts: Fullscreen-first ESC, P/Space triggers Peek Vision, R restarts when not mid-run (Shift+R mid-run)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const ownDialog =
        modalRef.current?.closest<HTMLElement>('[role="dialog"]') ?? modalRef.current;
      if (!isElementTopmostDialog(ownDialog)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const {
        peekCharges,
        isPeeking,
        isBusy,
        status,
        handleActivatePeek,
        startBoard,
        difficultyId,
      } = keydownStateRef.current;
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
        onCloseRef.current();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || targetEl?.isContentEditable) {
        return;
      }
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === 'p' || key === ' ') {
        const focusedBtn = targetEl?.closest?.('button, a, [role="button"]');
        if (key === ' ' && focusedBtn) {
          return;
        }
        if (peekCharges > 0 && !isPeeking && !isBusy && status !== 'won') {
          e.preventDefault();
          handleActivatePeek();
        }
      } else if (e.code === 'KeyR' || key === 'r') {
        if (status !== 'playing' || e.shiftKey) {
          e.preventDefault();
          soundEngine.playClick();
          startBoard(difficultyId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleCardClick = useCallback(
    (cardUid: string) => {
      if (status === 'won' || busyRef.current || isBusy || isPeeking) return;

      const currentCards = cardsRef.current;
      const currentSelected = selectedUidsRef.current;
      const target = currentCards.find((c) => c.uid === cardUid);
      if (!target || target.matched || target.flipped) return;
      if (currentSelected.includes(cardUid)) return;

      if (status === 'ready') {
        if (activeStartPerfRef.current === null && !isPausedRef.current) {
          activeStartPerfRef.current = performance.now();
        }
        setStatus('playing');
      }

      soundEngine.playClick();

      // Flip this card face-up
      const flippedCards = currentCards.map((c) =>
        c.uid === cardUid ? { ...c, flipped: true } : c
      );
      cardsRef.current = flippedCards;
      setCards(flippedCards);

      // First card of the pair
      if (currentSelected.length === 0) {
        selectedUidsRef.current = [cardUid];
        setSelectedUids([cardUid]);
        return;
      }

      // Second card of the pair — synchronously lock before resolution
      const firstUid = currentSelected[0];
      const firstCard = flippedCards.find((c) => c.uid === firstUid);
      if (!firstCard) {
        selectedUidsRef.current = [cardUid];
        setSelectedUids([cardUid]);
        return;
      }

      busyRef.current = true;

      const nextMoves = movesRef.current + 1;
      movesRef.current = nextMoves;
      setMoves(nextMoves);

      if (firstCard.themeId === target.themeId) {
        // MATCH!
        const nextStreak = streakRef.current + 1;
        streakRef.current = nextStreak;
        const nextMaxStreak = Math.max(maxStreakRef.current, nextStreak);
        maxStreakRef.current = nextMaxStreak;
        const mult = computeComboMultiplier(nextStreak);
        const gainedPoints = Math.round(100 * mult);
        const nextScore = scoreRef.current + gainedPoints;
        scoreRef.current = nextScore;

        const updatedDeck = flippedCards.map((c) =>
          c.uid === firstUid || c.uid === cardUid
            ? { ...c, flipped: true, matched: true, justMatched: true }
            : { ...c, justMatched: false }
        );
        const nextMatchedPairs = updatedDeck.filter((c) => c.matched).length / 2;
        cardsRef.current = updatedDeck;
        selectedUidsRef.current = [];
        setCards(updatedDeck);

        setStreak(nextStreak);
        setMaxStreak(nextMaxStreak);
        setScore(nextScore);
        setMatchedPairs(nextMatchedPairs);
        setSelectedUids([]);

        // Koi-fish micro-pixel match bursts at both matched cards
        emitCardBurst(firstUid, target.theme.accent, {
          kind: 'petal',
          count: 14,
          speed: 125,
          withPaw: true,
        });
        emitCardBurst(cardUid, target.theme.accent, {
          kind: 'petal',
          count: 14,
          speed: 125,
          withPaw: true,
        });
        if (nextStreak >= 2) {
          emitCardBurst(cardUid, '#facc15', {
            kind: 'goldCoin',
            count: Math.min(20, 10 + nextStreak * 2),
            speed: 150,
            withPaw: true,
          });
        }

        if (matchPulseTimerRef.current !== null) {
          window.clearTimeout(matchPulseTimerRef.current);
        }
        matchPulseTimerRef.current = window.setTimeout(() => {
          const clearedPulse = cardsRef.current.map((c) =>
            c.justMatched ? { ...c, justMatched: false } : c
          );
          cardsRef.current = clearedPulse;
          setCards(clearedPulse);
          matchPulseTimerRef.current = null;
        }, 700);

        if (nextMatchedPairs >= difficulty.pairs) {
          if (victorySettledRef.current) return;
          victorySettledRef.current = true;
          // BOARD CLEARED! Keep busyRef locked until next startBoard
          const finalElapsedMs = commitActiveElapsed();
          const finalElapsedSec = Math.floor(finalElapsedMs / 1000);
          setElapsedSec(finalElapsedSec);
          setStatus('won');

          const stars = computeStarRating(difficulty, nextMoves, finalElapsedSec);
          const baseCoins = difficulty.baseReward;
          const starBonusCoins = stars === 3 ? 12 : stars === 2 ? 5 : 0;
          const streakBonusCoins = nextMaxStreak >= 2 ? Math.min(20, nextMaxStreak * 2) : 0;
          const totalCoins = baseCoins + starBonusCoins + streakBonusCoins;

          const prevSave = loadMemoryBestSave();
          const prevRec = prevSave.records[difficulty.id];
          const computedNewBestTime =
            prevRec.bestTimeSec === null || finalElapsedSec < prevRec.bestTimeSec;
          const computedNewBestStars = stars > prevRec.bestStars;
          const nextRec: DifficultyRecord = {
            bestTimeSec:
              prevRec.bestTimeSec === null
                ? finalElapsedSec
                : Math.min(prevRec.bestTimeSec, finalElapsedSec),
            bestMoves:
              prevRec.bestMoves === null ? nextMoves : Math.min(prevRec.bestMoves, nextMoves),
            bestStars: Math.max(prevRec.bestStars, stars) as 0 | 1 | 2 | 3,
            clears: prevRec.clears + 1,
          };
          const nextSave: MemoryBestSave = {
            records: {
              ...prevSave.records,
              [difficulty.id]: nextRec,
            },
            totalClears: prevSave.totalClears + 1,
            bestStreak: Math.max(prevSave.bestStreak, nextMaxStreak),
          };

          const bestSaved = saveMemoryBestSave(nextSave);
          let rewardOk = false;
          let awardedCoins = 0;
          let isNewBestTime = false;
          let isNewBestStars = false;

          if (bestSaved) {
            const credit = tryAddTownHoneyCoins(totalCoins);
            setHoneyCoins(credit.coins);
            if (credit.ok) {
              rewardOk = true;
              awardedCoins = credit.appliedDelta;
              isNewBestTime = computedNewBestTime;
              isNewBestStars = computedNewBestStars;
              setBestSave(nextSave);
              soundEngine.playSecretUnlock();
              koiRef.current?.victoryShower(0.32, 0.72, 28);
              koiRef.current?.victoryShower(0.55, 0.68, 32);
            } else {
              saveMemoryBestSave(prevSave);
              setBestSave(prevSave);
              soundEngine.playHurt();
              showFeedback('warning', '存档写入失败', '蜜罐币未能入账，请检查浏览器存储空间', 'gold');
            }
          } else {
            soundEngine.playHurt();
            showFeedback('warning', '存档写入失败', '战绩与蜜罐币未能入账，请检查浏览器存储空间', 'gold');
          }

          setVictory({
            difficulty,
            elapsedSec: finalElapsedSec,
            moves: nextMoves,
            maxStreak: nextMaxStreak,
            score: nextScore,
            stars,
            baseCoins,
            starBonusCoins,
            streakBonusCoins,
            totalCoins: rewardOk ? awardedCoins : 0,
            isNewBestTime,
            isNewBestStars,
            coinSaveFailed: !rewardOk,
          });
        } else {
          busyRef.current = false;
          if (nextStreak >= 3) {
            soundEngine.playHeal();
            showFeedback(
              'firework',
              `${nextStreak} 连击 · ×${mult.toFixed(1)}！`,
              `${target.theme.label} 配对成功 +${gainedPoints} 分`,
              'violet'
            );
          } else if (nextStreak === 2) {
            soundEngine.playHeal();
            showFeedback(
              'star',
              `2 连击 · ×${mult.toFixed(1)}`,
              `${target.theme.label} 配对成功 +${gainedPoints} 分`,
              'gold'
            );
          } else {
            soundEngine.playJump();
          }
        }
      } else {
        // MISMATCH
        streakRef.current = 0;
        setStreak(0);
        selectedUidsRef.current = [firstUid, cardUid];
        setSelectedUids([firstUid, cardUid]);
        mismatchUidsRef.current = [firstUid, cardUid];
        setMismatchUids([firstUid, cardUid]);
        setIsBusy(true);
        soundEngine.playHit();
        emitCardBurst(firstUid, '#94a3b8', { kind: 'ember', count: 6, speed: 68 });
        emitCardBurst(cardUid, '#94a3b8', { kind: 'ember', count: 6, speed: 68 });

        if (mismatchTimerRef.current !== null) {
          window.clearTimeout(mismatchTimerRef.current);
          mismatchTimerRef.current = null;
        }
        mismatchTimerRef.current = window.setTimeout(() => {
          const flippedBack = cardsRef.current.map((c) =>
            (c.uid === firstUid || c.uid === cardUid) && !c.matched
              ? { ...c, flipped: false }
              : c
          );
          cardsRef.current = flippedBack;
          setCards(flippedBack);
          selectedUidsRef.current = [];
          setSelectedUids([]);
          mismatchUidsRef.current = [];
          setMismatchUids([]);
          busyRef.current = false;
          setIsBusy(false);
          mismatchTimerRef.current = null;
        }, MISMATCH_DELAY_MS);
      }
    },
    [
      status,
      isBusy,
      isPeeking,
      difficulty,
      commitActiveElapsed,
      emitCardBurst,
      showFeedback,
    ]
  );

  const currentRecord = bestSave.records[difficultyId];
  const progressPct = Math.round((matchedPairs / difficulty.pairs) * 100);
  const currentComboMult = computeComboMultiplier(streak);
  const liveProjectedStars = useMemo(
    () => computeStarRating(difficulty, Math.max(moves, difficulty.pairs), elapsedSec),
    [difficulty, moves, elapsedSec]
  );

  // Adaptive card sizing tuned so every difficulty (including 6×6) fits inside 1280×610, 1024×600, and 812×375 without clipping
  const cardLayout = useMemo(() => {
    switch (difficultyId) {
      case 'cozy':
        return {
          gridClass: 'grid-cols-4 gap-2 sm:gap-2.5 [@media(max-height:480px)]:!gap-1',
          maxWidthClass: 'max-w-[540px]',
          heightClass:
            'h-[104px] sm:h-[118px] [@media(min-height:481px)_and_(max-height:640px)]:!h-[102px] [@media(max-height:480px)]:!h-[64px]',
          spriteClass:
            'w-11 h-11 sm:w-12 sm:h-12 [@media(max-height:480px)]:!w-7 [@media(max-height:480px)]:!h-7',
          labelClass: 'text-xs sm:text-[13px] [@media(max-height:480px)]:!text-[10px]',
          showTag: true,
        };
      case 'forest':
        return {
          gridClass: 'grid-cols-4 gap-2 [@media(max-height:480px)]:!gap-1',
          maxWidthClass: 'max-w-[520px]',
          heightClass:
            'h-[86px] sm:h-[96px] [@media(min-height:481px)_and_(max-height:640px)]:!h-[74px] [@media(max-height:480px)]:!h-[46px]',
          spriteClass:
            'w-9 h-9 sm:w-10 sm:h-10 [@media(min-height:481px)_and_(max-height:640px)]:!w-8 [@media(min-height:481px)_and_(max-height:640px)]:!h-8 [@media(max-height:480px)]:!w-6 [@media(max-height:480px)]:!h-6',
          labelClass: 'text-[11px] sm:text-xs [@media(max-height:480px)]:!text-[10px]',
          showTag: true,
        };
      case 'starry':
        return {
          gridClass: 'grid-cols-6 gap-1.5 sm:gap-2 [@media(max-height:480px)]:!gap-1',
          maxWidthClass: 'max-w-[590px]',
          heightClass:
            'h-[84px] sm:h-[94px] [@media(min-height:481px)_and_(max-height:640px)]:!h-[74px] [@media(max-height:480px)]:!h-[46px]',
          spriteClass:
            'w-8 h-8 sm:w-9 sm:h-9 [@media(min-height:481px)_and_(max-height:640px)]:!w-7 [@media(min-height:481px)_and_(max-height:640px)]:!h-7 [@media(max-height:480px)]:!w-6 [@media(max-height:480px)]:!h-6',
          labelClass: 'text-[11px] [@media(max-height:480px)]:!text-[10px]',
          showTag: false,
        };
      case 'abyss':
        return {
          gridClass: 'grid-cols-6 gap-1.5 [@media(max-height:480px)]:!gap-1',
          maxWidthClass: 'max-w-[580px]',
          heightClass:
            'h-[60px] sm:h-[68px] [@media(min-height:641px)_and_(max-height:660px)]:!h-[56px] [@media(min-height:481px)_and_(max-height:640px)]:!h-[52px] [@media(max-height:480px)]:!h-[34px]',
          spriteClass:
            'w-6 h-6 sm:w-7 sm:h-7 [@media(min-height:481px)_and_(max-height:640px)]:!w-5 [@media(min-height:481px)_and_(max-height:640px)]:!h-5 [@media(max-height:480px)]:!w-4 [@media(max-height:480px)]:!h-4',
          labelClass:
            'text-[11px] [@media(min-height:481px)_and_(max-height:640px)]:!text-[10px] [@media(max-height:480px)]:!text-[10px] [@media(max-height:480px)]:!leading-none',
          showTag: false,
        };
    }
  }, [difficultyId]);

  if (!open) return null;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#18120c]/75 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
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
        .fmm-card-scene {
          perspective: 920px;
        }
        .fmm-card-inner {
          position: relative;
          width: 100%;
          height: 100%;
          transform-style: preserve-3d;
          transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .fmm-card-inner.is-flipped {
          transform: rotateY(180deg);
        }
        .fmm-card-face {
          position: absolute;
          inset: 0;
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
        }
        .fmm-card-front {
          transform: rotateY(180deg);
        }
        @keyframes fmmMismatchShake {
          0%, 100% { transform: translateX(0); }
          18% { transform: translateX(-6px) rotate(-1.6deg); }
          38% { transform: translateX(6px) rotate(1.6deg); }
          58% { transform: translateX(-4px) rotate(-1deg); }
          78% { transform: translateX(4px) rotate(1deg); }
        }
        @keyframes fmmMatchPop {
          0% { transform: scale(1); }
          45% { transform: scale(1.07); }
          100% { transform: scale(1); }
        }
        @keyframes fmmGoldSheen {
          0% { transform: translateX(-140%) skewX(-24deg); opacity: 0; }
          35% { opacity: 0.72; }
          100% { transform: translateX(220%) skewX(-24deg); opacity: 0; }
        }
        @keyframes fmmToastIn {
          0% { transform: translateY(8px) scale(0.92); opacity: 0; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        @keyframes fmmPeekPulse {
          0%, 100% { opacity: 0.55; }
          50% { opacity: 0.95; }
        }
        .fmm-mismatch {
          animation: fmmMismatchShake 360ms ease-in-out;
        }
        .fmm-match-pop {
          animation: fmmMatchPop 380ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .fmm-gold-sheen {
          animation: fmmGoldSheen 2.4s ease-in-out infinite;
        }
        .fmm-toast-in {
          animation: fmmToastIn 180ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .fmm-peek-ring {
          animation: fmmPeekPulse 600ms ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .fmm-mismatch,
          .fmm-match-pop,
          .fmm-gold-sheen,
          .fmm-toast-in,
          .fmm-peek-ring {
            animation: none !important;
          }
          .fmm-card-inner {
            transition: none !important;
          }
        }
      `}</style>

      <div
        ref={modalRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="福瑞像素记忆翻牌大挑战"
        className="px-modal relative w-full max-w-4xl h-[min(94dvh,720px)] max-h-full [@media(max-height:480px)]:h-full text-[var(--px-fg)] outline-none"
      >
        <KoiParticleOverlay ref={koiRef} />
        {/* Floating Combo / Skill Toast */}
        {feedback && (
          <div
            key={feedback.id}
            role={feedback.icon === 'warning' ? 'alert' : 'status'}
            aria-live={feedback.icon === 'warning' ? 'assertive' : 'polite'}
            className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3"
          >
            <div
              className={`fmm-toast-in flex items-center gap-2 border-2 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold shadow-[3px_3px_0_rgba(42,23,11,0.55)] ${
                feedback.tone === 'cyan'
                  ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#14532d]'
                  : feedback.tone === 'violet'
                    ? 'border-[#b45309] bg-[#fef3c7] text-[#78350f]'
                    : 'border-[#6b3d1e] bg-[#fff6e0] text-[#3b210e]'
              }`}
            >
              <PixelUiIcon name={feedback.icon} size={15} />
              <span>{feedback.text}</span>
              <span className="hidden sm:inline text-[11px] font-semibold opacity-90">
                · {feedback.subtext}
              </span>
            </div>
          </div>
        )}

        {/* Top Header Bar */}
        <div className="px-modal-head flex-nowrap items-center justify-between gap-1.5 px-2 py-1.5 sm:gap-2 sm:px-4 sm:py-2 [@media(max-height:480px)]:!py-1">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <PixelArcadeCartridgeIcon id="memory" size={24} className="!h-5 !w-5 shrink-0 sm:!h-7 sm:!w-7" />
            <div className="min-w-0 flex items-center gap-2 flex-nowrap">
              <h2 className="text-[13px] tracking-normal sm:text-base sm:tracking-wide font-extrabold text-[var(--px-head-fg)] truncate whitespace-nowrap">
                福瑞像素记忆翻牌大挑战
              </h2>
              <span className="px-badge hidden sm:inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px]">
                <Sparkles className="w-3 h-3" /> 18 组福瑞与小镇图鉴
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 whitespace-nowrap">
            <div
              className="px-plate hidden sm:inline-flex text-xs sm:text-sm text-[#fde59c]"
              title="小镇统一蜜罐币余额"
            >
              <PixelUiIcon name="honey" size={14} />
              <span>{honeyCoins}</span>
            </div>
            <div className="px-plate hidden sm:inline-flex text-xs text-[#fff3d1]">
              <Trophy className="w-3.5 h-3.5 text-[#f6cf70]" />
              <span>通关 {bestSave.totalClears} 次</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              title="关闭 (ESC)"
              aria-label="关闭福瑞像素记忆翻牌大挑战"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Difficulty Selector Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-1.5 [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)]:!py-1 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] shrink-0">
          {DIFFICULTIES.map((diff) => {
            const active = diff.id === difficultyId;
            const rec = bestSave.records[diff.id];
            return (
              <button
                key={diff.id}
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  soundEngine.playClick();
                  startBoard(diff.id);
                }}
                className={`group flex min-w-0 flex-col justify-between gap-0.5 border-2 px-1.5 sm:px-2 py-1 [@media(max-height:480px)]:!min-h-[28px] [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:justify-center text-left transition-all cursor-pointer ${
                  active
                    ? `${diff.activeTabClass} shadow-[2px_2px_0_var(--px-ink)]`
                    : 'border-[var(--px-card-border)] bg-[var(--px-card-bg)] text-[#3b210e] hover:border-[#6b3d1e]'
                }`}
              >
                <div className="flex w-full min-w-0 items-center justify-between gap-1">
                  <div className="flex min-w-0 items-center gap-1 text-xs font-extrabold">
                    <PixelUiIcon name={diff.icon} size={13} className="shrink-0" />
                    <span className="truncate">{diff.label}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5 text-[10px] leading-none [@media(max-height:480px)]:hidden">
                    {[1, 2, 3].map((s) => (
                      <span
                        key={s}
                        className={
                          rec.bestStars >= s
                            ? active
                              ? 'text-[#92400e]'
                              : 'text-[#d97706]'
                            : active
                              ? 'opacity-30'
                              : 'text-[#c9b492]'
                        }
                      >
                        ★
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex w-full flex-wrap items-center justify-between gap-x-1 gap-y-0.5 [@media(max-height:480px)]:hidden">
                  <span
                    className={`text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${
                      active ? 'opacity-90' : 'text-[#754a26]'
                    }`}
                  >
                    {diff.shortLabel}
                    {rec.bestTimeSec !== null ? ` · ${formatTime(rec.bestTimeSec)}` : ''}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap border px-1 py-[1px] text-[10px] sm:text-[11px] font-extrabold leading-tight tabular-nums ${
                      active
                        ? 'border-[#2a170b]/40 bg-[#fff8e6]/80 text-[#6e3b09]'
                        : 'border-[#c89957] bg-[#fff5db] text-[#8c5210]'
                    }`}
                  >
                    <span>+{diff.baseReward}</span>
                    <PixelUiIcon name="honey" size={11} className="shrink-0" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Main Content Area: Board (left) + Control & Stats Sidebar (right) */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-2 p-2 sm:p-2.5 [@media(max-height:480px)]:!gap-1.5 [@media(max-height:480px)]:!p-1 overflow-y-auto md:overflow-hidden">
          {/* Card Board Arena */}
          <div
            className={`relative flex-1 shrink-0 md:shrink min-w-0 md:min-h-0 md:overflow-y-auto flex flex-col items-center border-2 p-2 sm:p-2.5 [@media(max-height:480px)]:!p-1 ${difficulty.boardTintClass}`}
          >
            {/* Peek Active Banner */}
            {isPeeking && (
              <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 border-2 border-[#1e6b52] bg-[#e6f2ec] px-3 py-0.5 text-[11px] font-extrabold text-[#14532d]">
                <Eye className="w-3.5 h-3.5 text-[#1e6b52]" />
                <span className="tabular-nums">星光透视中 {(peekMsLeft / 1000).toFixed(1)}s</span>
              </div>
            )}

            {/* 3D Memory Grid */}
            <div className={`w-full ${cardLayout.maxWidthClass} grid ${cardLayout.gridClass} my-auto`}>
              {cards.map((card) => {
                const isFaceUp = card.flipped || card.matched || isPeeking;
                const isMismatch = mismatchUids.includes(card.uid);
                const isPeekRevealed = isPeeking && !card.flipped && !card.matched;

                return (
                  <button
                    key={card.uid}
                    ref={(el) => {
                      if (el) {
                        cardElsRef.current.set(card.uid, el);
                      } else {
                        cardElsRef.current.delete(card.uid);
                      }
                    }}
                    type="button"
                    disabled={card.matched || isBusy || isPeeking || status === 'won'}
                    onClick={() => handleCardClick(card.uid)}
                    aria-label={isFaceUp ? `${card.theme.label}` : '未翻开的像素卡牌'}
                    className={`fmm-card-scene group relative w-full ${cardLayout.heightClass} select-none focus:outline-none ${
                      card.matched || isBusy || isPeeking || status === 'won'
                        ? 'cursor-default'
                        : 'cursor-pointer'
                    } ${isMismatch ? 'fmm-mismatch' : ''} ${card.justMatched ? 'fmm-match-pop' : ''}`}
                  >
                    <div className={`fmm-card-inner ${isFaceUp ? 'is-flipped' : ''}`}>
                      {/* CARD BACK (Unflipped) */}
                      <div
                        className="fmm-card-face flex flex-col items-center justify-center border-2 transition-transform duration-150 group-hover:scale-[1.03] group-active:scale-[0.97] overflow-hidden"
                        style={{
                          background: `linear-gradient(145deg, ${difficulty.cardBackFrom} 0%, ${difficulty.cardBackTo} 100%)`,
                          borderColor: difficulty.cardBackBorder,
                        }}
                      >
                        {/* Subtle Pixel-Tile Pattern Overlay */}
                        <div
                          className="pointer-events-none absolute inset-1 border border-amber-100/20 opacity-80"
                          style={{
                            backgroundImage:
                              'radial-gradient(rgba(255,243,209,0.18) 1px, transparent 1px)',
                            backgroundSize: '8px 8px',
                          }}
                        />
                        <PixelUiIcon
                          name={difficulty.cardBackIcon}
                          size={difficultyId === 'abyss' ? 18 : 24}
                          className="relative z-10 drop-shadow"
                        />
                        {difficultyId !== 'abyss' && (
                          <span className="relative z-10 mt-1 text-[11px] font-extrabold tracking-widest uppercase text-[#fff3d1]/80 [@media(max-height:480px)]:hidden">
                            FURRY
                          </span>
                        )}
                      </div>

                      {/* CARD FRONT (Revealed) */}
                      <div
                        className={`fmm-card-face fmm-card-front flex flex-col items-center justify-center border-2 overflow-hidden px-1 ${
                          card.matched
                            ? 'ring-2 ring-[#b45309] ring-offset-1 ring-offset-[#e8d4ae]'
                            : isMismatch
                              ? 'ring-2 ring-[#b83b3b]'
                              : isPeekRevealed
                                ? 'fmm-peek-ring ring-2 ring-[#1e6b52]'
                                : ''
                        }`}
                        style={{
                          background: `linear-gradient(155deg, ${card.theme.bgFrom} 0%, ${card.theme.bgTo} 100%)`,
                          borderColor: card.matched
                            ? '#b45309'
                            : isMismatch
                              ? '#b83b3b'
                              : isPeekRevealed
                                ? '#1e6b52'
                                : card.theme.border,
                        }}
                      >
                        {/* Golden Shimmer Sheen on Matched Cards */}
                        {card.matched && (
                          <>
                            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                              <div
                                className="fmm-gold-sheen absolute inset-y-0 w-1/2"
                                style={{
                                  background:
                                    'linear-gradient(90deg, transparent, rgba(254,240,138,0.68), transparent)',
                                }}
                              />
                            </div>
                            <PixelUiIcon
                              name="sparkle"
                              size={11}
                              className="pointer-events-none absolute top-0.5 right-1"
                            />
                          </>
                        )}

                        {cardLayout.showTag && (
                          <span
                            className="pointer-events-none absolute top-1 left-1 px-1 py-0.5 text-[11px] font-extrabold leading-none [@media(max-height:480px)]:hidden"
                            style={{
                              backgroundColor: 'rgba(255,255,255,0.72)',
                              color: card.theme.text,
                            }}
                          >
                            {card.theme.tag}
                          </span>
                        )}

                        <MemoryCardPixelSprite
                          id={card.theme.id}
                          className={`relative z-10 ${cardLayout.spriteClass}`}
                        />
                        <span
                          className={`relative z-10 mt-1 [@media(max-height:480px)]:mt-0 font-extrabold leading-tight text-center truncate max-w-full px-0.5 ${cardLayout.labelClass}`}
                          style={{ color: card.theme.text }}
                        >
                          {card.theme.label}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right HUD & Skill Panel */}
          <div className="w-full md:w-[238px] md:min-h-0 md:overflow-y-auto shrink-0 flex flex-col gap-2">
            {/* Live Match Stats */}
            <div className="px-card p-2.5 space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                <div className="border-2 border-[var(--px-card-border)] bg-[var(--px-bg)] px-2 py-1.5">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-[#754a26]">
                    <Clock className="w-3 h-3 text-[#1e6b52]" /> 用时
                  </div>
                  <div className="text-sm font-extrabold font-mono text-[#3b210e] mt-0.5 tabular-nums">
                    {formatTime(elapsedSec)}
                  </div>
                </div>
                <div className="border-2 border-[var(--px-card-border)] bg-[var(--px-bg)] px-2 py-1.5">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-[#754a26]">
                    <Zap className="w-3 h-3 text-[#b45309]" /> 翻牌步数
                  </div>
                  <div className="text-sm font-extrabold font-mono text-[#3b210e] mt-0.5 tabular-nums">
                    {moves}
                  </div>
                </div>
              </div>

              {/* Pair Progress Bar */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-[#3b210e] mb-1">
                  <span>已配对进度</span>
                  <span className="font-mono text-[#1e6b52] tabular-nums">
                    {matchedPairs} / {difficulty.pairs} 对
                  </span>
                </div>
                <div className="px-bar h-2.5 w-full">
                  <div
                    className="px-bar-fill bg-[#1e6b52] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Combo Streak & Score */}
              <div className="flex items-center justify-between border-2 border-[#b88246] bg-[#fef3c7] px-2 py-1.5">
                <div>
                  <div className="flex items-center gap-1 text-[11px] font-bold text-[#8c5a14]">
                    <Flame className="w-3 h-3 text-[#c2410c]" /> 连击倍率
                  </div>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span
                      className={`text-sm font-extrabold font-mono ${
                        streak >= 2 ? 'text-[#9a3412]' : 'text-[#5c361a]'
                      }`}
                    >
                      {streak > 0 ? `${streak} 连击` : '待触发'}
                    </span>
                    <span className="text-[11px] font-extrabold text-[#b45309]">
                      ×{currentComboMult.toFixed(1)}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-bold text-[#754a26]">当前积分</div>
                  <div className="text-base font-extrabold font-mono text-[#3b210e] tabular-nums">
                    {score}
                  </div>
                </div>
              </div>
            </div>

            {/* Peek Vision Skill Card */}
            <div className="px-card p-2.5">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#3b210e]">
                  <Eye className="w-3.5 h-3.5 text-[#1e6b52]" />
                  <span>星光透视技能</span>
                </div>
                <span
                  className={`px-2 py-0.5 text-[11px] font-extrabold border ${
                    peekCharges > 0
                      ? 'bg-[#e6f2ec] border-[#1e6b52] text-[#14532d]'
                      : 'bg-[#e9ce9c] border-[#ba8447] text-[#754a26]'
                  }`}
                >
                  剩余 {peekCharges} 次
                </span>
              </div>
              <p className="text-[11px] text-[#5c361a] leading-snug mb-1.5">
                短暂翻开全部未配对卡牌 <span className="font-bold text-[#1e6b52]">1.5 秒</span>
                ，每局免费 1 次
                <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                  （快捷键{' '}
                  <kbd className="border border-[#b88246] bg-[#f6e6c4] px-1 text-[11px] font-bold text-[#3b210e]">
                    P
                  </kbd>
                  ）
                </span>
                。
              </p>
              <button
                type="button"
                disabled={peekCharges <= 0 || isPeeking || isBusy || status === 'won'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleActivatePeek();
                }}
                className={`px-btn w-full py-1.5 text-xs tabular-nums ${
                  isPeeking
                    ? '!bg-[#e6f2ec] !text-[#14532d]'
                    : peekCharges > 0 && status !== 'won'
                      ? 'px-btn-accent'
                      : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                {isPeeking
                  ? `透视生效中 (${(peekMsLeft / 1000).toFixed(1)}s)`
                  : peekCharges > 0
                    ? '发动星光透视 (免费)'
                    : '本局透视已使用'}
              </button>
            </div>

            {/* Star Target & Difficulty Best Record */}
            <div className="px-card p-2.5 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 font-extrabold text-[#3b210e]">
                  <Star className="w-3.5 h-3.5 text-[#d97706]" />
                  三星评分目标
                </span>
                <span className="text-xs leading-none">
                  {[1, 2, 3].map((s) => (
                    <span
                      key={s}
                      className={liveProjectedStars >= s ? 'text-[#d97706]' : 'text-[#c9b492]'}
                    >
                      ★
                    </span>
                  ))}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#5c361a]">
                <span className="inline-flex items-center gap-0.5">
                  <PixelUiIcon name="star" size={11} />
                  <PixelUiIcon name="star" size={11} />
                  <PixelUiIcon name="star" size={11} />
                  <span className="ml-1">条件</span>
                </span>
                <span className="font-mono font-bold text-[#8c5a14]">
                  ≤{difficulty.threeStarMoves}步 · ≤{formatTime(difficulty.threeStarSec)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#754a26]">
                <span className="inline-flex items-center gap-0.5">
                  <PixelUiIcon name="star" size={11} />
                  <PixelUiIcon name="star" size={11} />
                  <span className="ml-1">条件</span>
                </span>
                <span className="font-mono">
                  ≤{difficulty.twoStarMoves}步 · ≤{formatTime(difficulty.twoStarSec)}
                </span>
              </div>

              <div className="pt-2 border-t border-[#d8be92] flex items-center justify-between">
                <span className="text-[#754a26]">本难度最佳</span>
                <span className="font-mono font-bold text-[#1e6b52]">
                  {currentRecord.bestTimeSec !== null
                    ? `${formatTime(currentRecord.bestTimeSec)} / ${currentRecord.bestMoves}步`
                    : '尚未通关'}
                </span>
              </div>
            </div>

            {/* Bottom Action Buttons */}
            <div className="mt-auto flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  soundEngine.playClick();
                  startBoard(difficultyId);
                }}
                className="px-btn px-btn-accent flex-1 py-2 text-xs"
                title="重新洗牌 (进行中按 Shift+R，结算后按 R)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重新洗牌
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onClose();
                }}
                className="px-btn py-2 text-xs"
              >
                返回
              </button>
            </div>
          </div>
        </div>

        {/* Victory Celebration Overlay (hoisted to outer modalRef so cozy 4x3 never clips on mobile) */}
        {victory && (
          <div className="absolute inset-0 z-30 flex items-start sm:items-center justify-center overflow-y-auto bg-[#18120c]/75 p-3">
            <div
              ref={victoryOverlayRef}
              className="px-modal fmm-toast-in my-auto w-full max-w-md p-4 sm:p-5 text-center text-[#3b210e]"
            >
              <div className="flex items-center justify-center gap-1.5 mb-1">
                {[1, 2, 3].map((s) => (
                  <PixelUiIcon
                    key={s}
                    name="star"
                    size={26}
                    className={
                      victory.stars >= s
                        ? 'scale-110 transition-transform'
                        : 'opacity-25 grayscale'
                    }
                  />
                ))}
              </div>
              <h3 className="flex items-center justify-center gap-1.5 text-lg sm:text-xl font-extrabold text-[#3b210e]">
                <PixelUiIcon name={victory.difficulty.icon} size={18} />
                <span>{victory.difficulty.label} · 记忆通关！</span>
              </h3>
              <p className="text-xs text-[#754a26] mt-0.5">
                {victory.stars === 3
                  ? '超凡像素记忆力！满分三星收入囊中！'
                  : victory.stars === 2
                    ? '表现出色！再快一点就能冲刺三星啦！'
                    : '顺利通关！多用连击可赢更高积分与星级！'}
              </p>

              {/* Stats Summary Grid */}
              <div className="grid grid-cols-3 gap-2 mt-3">
                <div className="px-card px-2 py-2">
                  <div className="text-[11px] text-[#754a26] font-semibold">通关用时</div>
                  <div className="text-sm font-extrabold font-mono text-[#1e6b52]">
                    {formatTime(victory.elapsedSec)}
                  </div>
                  {victory.isNewBestTime && (
                    <div className="text-[11px] font-bold text-[#15803d]">新纪录!</div>
                  )}
                </div>
                <div className="px-card px-2 py-2">
                  <div className="text-[11px] text-[#754a26] font-semibold">翻牌步数</div>
                  <div className="text-sm font-extrabold font-mono text-[#8c5a14]">
                    {victory.moves} 步
                  </div>
                  <div className="text-[11px] text-[#754a26]">
                    最高 {victory.maxStreak} 连击
                  </div>
                </div>
                <div className="px-card px-2 py-2">
                  <div className="text-[11px] text-[#754a26] font-semibold">本局总分</div>
                  <div className="text-sm font-extrabold font-mono text-[#9a3412]">
                    {victory.score}
                  </div>
                  {victory.isNewBestStars && (
                    <div className="text-[11px] font-bold text-[#b45309]">星级提升!</div>
                  )}
                </div>
              </div>

              {/* Honey Coin Reward Breakdown */}
              <div className="mt-3 border-2 border-[#b88246] bg-[#fef3c7] px-3 py-2.5 text-left text-xs space-y-1 text-[#451a03]">
                <div className="flex items-center justify-between">
                  <span>基础通关奖励</span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#8c5a14]">
                    <span>+{victory.baseCoins}</span>
                    <PixelUiIcon name="honey" size={12} />
                  </span>
                </div>
                {victory.starBonusCoins > 0 && (
                  <div className="flex items-center justify-between">
                    <span>{victory.stars} 星效率加成</span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#8c5a14]">
                      <span>+{victory.starBonusCoins}</span>
                      <PixelUiIcon name="honey" size={12} />
                    </span>
                  </div>
                )}
                {victory.streakBonusCoins > 0 && (
                  <div className="flex items-center justify-between">
                    <span>{victory.maxStreak} 连击倍率奖励</span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#8c5a14]">
                      <span>+{victory.streakBonusCoins}</span>
                      <PixelUiIcon name="honey" size={12} />
                    </span>
                  </div>
                )}
                <div
                  role={victory.coinSaveFailed ? 'alert' : 'status'}
                  aria-live={victory.coinSaveFailed ? 'assertive' : 'polite'}
                  className="pt-1 border-t border-[#d4a36a] flex items-center justify-between font-extrabold text-sm text-[#6e450d]"
                >
                  <span>
                    {victory.coinSaveFailed ? '存档写入失败（未入账）' : '已存入小镇钱包'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span>{victory.coinSaveFailed ? '+0' : `+${victory.totalCoins}`}</span>
                    <PixelUiIcon name="honey" size={14} />
                  </span>
                </div>
              </div>

              {/* Next Actions */}
              <div className="mt-3.5 flex items-center justify-center gap-2">
                <button
                  ref={difficultyId === 'abyss' ? victoryCtaRef : undefined}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    startBoard(difficultyId);
                  }}
                  className="px-btn flex-1 py-2 text-xs sm:text-sm"
                >
                  <RotateCcw className="w-4 h-4" />
                  再来一局
                </button>
                {difficultyId !== 'abyss' && (
                  <button
                    ref={victoryCtaRef}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      const nextOrder: DifficultyId[] = ['cozy', 'forest', 'starry', 'abyss'];
                      const nextIdx = nextOrder.indexOf(difficultyId) + 1;
                      startBoard(nextOrder[Math.min(nextIdx, nextOrder.length - 1)]);
                    }}
                    className="px-btn px-btn-accent flex-1 py-2 text-xs sm:text-sm"
                  >
                    <Crown className="w-4 h-4" />
                    挑战下一难度
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
