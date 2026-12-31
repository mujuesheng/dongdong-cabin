import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  Flame,
  HelpCircle,
  History,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { CharacterConfig } from '../lib/character';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { StorySpeakerPortrait, resolvePlayerPortraitSpeakerId } from './PixelPortrait';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';

export interface FurryLiarsBarModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

type DifficultyId = 'beginner' | 'veteran' | 'master';
type CardRank = 'A' | 'K' | 'Q' | 'JOKER';
type TargetRank = 'A' | 'K' | 'Q';
type GamePhase = 'lobby' | 'round_intro' | 'playing' | 'revealing' | 'roulette' | 'match_over';

interface DeckCard {
  id: string;
  rank: CardRank;
}

interface TableDifficultyConfig {
  id: DifficultyId;
  title: string;
  subtitle: string;
  badge: string;
  entryFee: number;
  winReward: number;
  stars: number;
  accentFrom: string;
  accentTo: string;
  borderColor: string;
  glowColor: string;
  description: string;
  bluffTellChance: number; // Chance AI leaks sweat drop when bluffing
  falseTellChance: number; // Chance AI fakes a sweat drop on honest play (mind game)
  aiSmartness: number; // 0..1
}

interface SeatState {
  index: number;
  id: string;
  name: string;
  shortName: string;
  isPlayer: boolean;
  persona: 'player' | 'fox' | 'corgi' | 'wolf';
  accentColor: string;
  hand: DeckCard[];
  chambersUsed: number; // 0..6
  eliminated: boolean;
  bubble: string | null;
  bubbleTone: 'neutral' | 'bold' | 'panic' | 'win' | 'splat';
  showSweatTell: boolean;
}

interface TablePlay {
  seatIndex: number;
  cards: DeckCard[];
  claimedCount: number;
  wasBluff: boolean;
}

interface ChallengeRevealState {
  challengerIdx: number;
  accusedIdx: number;
  cards: DeckCard[];
  wasBluff: boolean;
  loserIdx: number;
}

interface RouletteState {
  targetSeatIdx: number;
  chamberBefore: number;
  spinning: boolean;
  hit: boolean | null;
}

interface MatchStats {
  roundsPlayed: number;
  bluffsCaught: number;
  luckyDodges: number;
  bluffsSucceeded: number;
}

interface LiarsBarPersistentStats {
  wins: number;
  matchesPlayed: number;
  bestProfit: number;
}

const LIARS_BAR_STATS_STORAGE_KEY = 'dongdong_liars_bar_stats_v1';

const DEFAULT_LIARS_BAR_STATS: LiarsBarPersistentStats = {
  wins: 0,
  matchesPlayed: 0,
  bestProfit: 0,
};

function loadLiarsBarStats(): LiarsBarPersistentStats {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_LIARS_BAR_STATS };
    }
    const raw = window.localStorage.getItem(LIARS_BAR_STATS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LIARS_BAR_STATS };
    const parsed = JSON.parse(raw) as Partial<LiarsBarPersistentStats> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_LIARS_BAR_STATS };
    }
    const toNonNeg = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
    return {
      wins: toNonNeg(parsed.wins),
      matchesPlayed: toNonNeg(parsed.matchesPlayed),
      bestProfit: toNonNeg(parsed.bestProfit),
    };
  } catch {
    return { ...DEFAULT_LIARS_BAR_STATS };
  }
}

function saveLiarsBarStats(stats: LiarsBarPersistentStats): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(LIARS_BAR_STATS_STORAGE_KEY, JSON.stringify(stats));
    return true;
  } catch {
    // Ignore private-mode / quota errors
    return false;
  }
}

interface TableHistoryItem {
  id: number;
  round: number;
  kind: 'play' | 'challenge_win' | 'challenge_fail' | 'roulette_safe' | 'roulette_hit';
  actorName: string;
  summary: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  rot: number;
  vrot: number;
  shape: 'rect' | 'circle' | 'star';
}

const TABLES: readonly TableDifficultyConfig[] = [
  {
    id: 'beginner',
    title: '新手酒桌',
    subtitle: '微醺暖灯 · 轻松摸鱼',
    badge: '入门推荐',
    entryFee: 10,
    winReward: 35,
    stars: 1,
    accentFrom: '#3d2415',
    accentTo: '#24140c',
    borderColor: '#d97706',
    glowColor: 'rgba(245, 158, 11, 0.28)',
    description: '友好的福瑞牌友！AI 说谎时经常会露怯冒出冷汗破绽，适合熟悉抓谎节奏。',
    bluffTellChance: 0.72,
    falseTellChance: 0.06,
    aiSmartness: 0.3,
  },
  {
    id: 'veteran',
    title: '老千包间',
    subtitle: '烛影摇曳 · 虚实难辨',
    badge: '进阶博弈',
    entryFee: 25,
    winReward: 85,
    stars: 2,
    accentFrom: '#3b1c22',
    accentTo: '#1f0e13',
    borderColor: '#f43f5e',
    glowColor: 'rgba(244, 63, 94, 0.3)',
    description: '狡猾牌手懂得混搭真假牌并暗中记牌，大胆甩出多张牌极易招来精准抓谎！',
    bluffTellChance: 0.2,
    falseTellChance: 0.14,
    aiSmartness: 0.68,
  },
  {
    id: 'master',
    title: '暗影赌王厅',
    subtitle: '高额盲注 · 巅峰心理战',
    badge: '高额回报',
    entryFee: 50,
    winReward: 180,
    stars: 3,
    accentFrom: '#2c193d',
    accentTo: '#140b21',
    borderColor: '#c084fc',
    glowColor: 'rgba(192, 132, 252, 0.34)',
    description: '冷血算牌大师坐镇！毫无破绽的扑克脸与高压心理博弈，胜者独享丰厚蜜罐大奖！',
    bluffTellChance: 0.0,
    falseTellChance: 0.18,
    aiSmartness: 0.94,
  },
] as const;

const AI_RIVALS = [
  {
    id: 'ai_fox',
    name: '狡黠白狐·玲珑',
    shortName: '白狐·玲珑',
    persona: 'fox' as const,
    accentColor: '#fb923c',
  },
  {
    id: 'ai_corgi',
    name: '憨厚柯基·阿黄',
    shortName: '柯基·阿黄',
    persona: 'corgi' as const,
    accentColor: '#facc15',
  },
  {
    id: 'ai_wolf',
    name: '冷静灰狼·凛风',
    shortName: '灰狼·凛风',
    persona: 'wolf' as const,
    accentColor: '#60a5fa',
  },
];

const TARGET_RANK_META: Record<
  TargetRank,
  { label: string; title: string; symbol: string; icon: PixelUiIconName; color: string; bg: string; border: string }
> = {
  A: {
    label: 'A',
    title: '黑桃 A 牌局',
    symbol: '▲',
    icon: 'star',
    color: '#fda4af',
    bg: 'rgba(136, 19, 55, 0.45)',
    border: '#fb7185',
  },
  K: {
    label: 'K',
    title: '皇冠 K 牌局',
    symbol: '★',
    icon: 'crown',
    color: '#fde047',
    bg: 'rgba(120, 53, 15, 0.48)',
    border: '#fbbf24',
  },
  Q: {
    label: 'Q',
    title: '玫瑰 Q 牌局',
    symbol: '◆',
    icon: 'spring',
    color: '#e9d5ff',
    bg: 'rgba(88, 28, 135, 0.45)',
    border: '#c084fc',
  },
};

function createShuffledDeck(roundSeed: number): DeckCard[] {
  const ranks: CardRank[] = [
    'A', 'A', 'A', 'A', 'A', 'A',
    'K', 'K', 'K', 'K', 'K', 'K',
    'Q', 'Q', 'Q', 'Q', 'Q', 'Q',
    'JOKER', 'JOKER',
  ];
  // Fisher-Yates shuffle
  for (let i = ranks.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ranks[i], ranks[j]] = [ranks[j], ranks[i]];
  }
  return ranks.map((rank, idx) => ({
    id: `r${roundSeed}_c${idx}_${rank}`,
    rank,
  }));
}

function pickRandomTargetRank(prev?: TargetRank | null): TargetRank {
  const pool: TargetRank[] = ['A', 'K', 'Q'];
  // Slightly prefer switching rank for freshness
  if (prev && Math.random() < 0.72) {
    const others = pool.filter((r) => r !== prev);
    return others[Math.floor(Math.random() * others.length)];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

function isCardValidForTarget(card: DeckCard, target: TargetRank): boolean {
  return card.rank === target || card.rank === 'JOKER';
}

function pickLine(lines: readonly string[]): string {
  return lines[Math.floor(Math.random() * lines.length)];
}

function getNextAliveSeatWithCards(seats: SeatState[], fromIdx: number): number | null {
  for (let step = 1; step <= seats.length; step++) {
    const idx = (fromIdx + step) % seats.length;
    if (!seats[idx].eliminated && seats[idx].hand.length > 0) {
      return idx;
    }
  }
  return null;
}

function getNextAliveSeat(seats: SeatState[], fromIdx: number): number {
  for (let step = 1; step <= seats.length; step++) {
    const idx = (fromIdx + step) % seats.length;
    if (!seats[idx].eliminated) return idx;
  }
  return 0;
}

/** Flickering pixel wax candle SVG */
function PixelCandle({ className = '' }: { className?: string }) {
  return (
    <svg
      width="24"
      height="36"
      viewBox="0 0 16 24"
      className={`pixel-art pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      {/* Warm outer glow */}
      <circle cx="8" cy="6" r="6" fill="#fbbf24" opacity="0.22" />
      {/* Flickering flame */}
      <g className="anim-flame">
        <rect x="7" y="2" width="2" height="5" fill="#fef08a" />
        <rect x="6" y="4" width="4" height="4" fill="#f59e0b" />
        <rect x="7" y="5" width="2" height="2" fill="#fffbeb" />
      </g>
      {/* Wick */}
      <rect x="7" y="8" width="1" height="2" fill="#292524" />
      {/* Wax body */}
      <rect x="5" y="10" width="6" height="11" fill="#fef3c7" />
      <rect x="5" y="10" width="2" height="11" fill="#fde68a" />
      <rect x="10" y="11" width="1" height="4" fill="#fffbeb" />
      {/* Brass holder */}
      <rect x="3" y="21" width="10" height="2" fill="#b45309" />
      <rect x="4" y="20" width="8" height="1" fill="#f59e0b" />
    </svg>
  );
}

/** 6-Chamber Cream-Pie Roulette Cylinder SVG */
function CreamPieRouletteWheel({
  chambersUsed,
  spinning,
  hit,
}: {
  chambersUsed: number;
  spinning: boolean;
  hit: boolean | null;
}) {
  const slots = [0, 1, 2, 3, 4, 5];
  const radius = 34;

  return (
    <div className="relative flex items-center justify-center">
      {/* Dramatic outer glow */}
      <div
        className={`absolute inset-0 rounded-full px-keep-circle blur-xl transition-all duration-300 ${
          hit === true
            ? 'bg-rose-500/45 scale-125'
            : hit === false
              ? 'bg-emerald-400/35 scale-110'
              : 'bg-amber-500/30'
        }`}
      />
      <svg
        width="124"
        height="124"
        viewBox="0 0 120 120"
        className={`relative z-10 drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)] ${
          spinning ? 'liars-roulette-spin' : ''
        }`}
        aria-hidden="true"
      >
        {/* Brass cylinder casing */}
        <circle cx="60" cy="60" r="54" fill="#3b2214" stroke="#f59e0b" strokeWidth="4" />
        <circle cx="60" cy="60" r="48" fill="#1e120b" stroke="#92400e" strokeWidth="2" />

        {/* 6 chambers */}
        {slots.map((slot) => {
          const angle = (slot * 60 - 90) * (Math.PI / 180);
          const cx = 60 + Math.cos(angle) * radius;
          const cy = 60 + Math.sin(angle) * radius;
          const isSpent = slot < chambersUsed;
          const isCurrentHitSlot = !spinning && hit === true && slot === chambersUsed - 1;

          return (
            <g key={slot}>
              <circle
                cx={cx}
                cy={cy}
                r="11.5"
                fill={
                  isCurrentHitSlot
                    ? '#fef08a'
                    : isSpent
                      ? '#451a03'
                      : '#29170f'
                }
                stroke={
                  isCurrentHitSlot
                    ? '#fb7185'
                    : isSpent
                      ? '#78350f'
                      : '#d97706'
                }
                strokeWidth="2.5"
              />
              {isCurrentHitSlot ? (
                <text
                  x={cx}
                  y={cy + 4.5}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="900"
                  fill="#fde047"
                >
                  ★
                </text>
              ) : isSpent ? (
                <path
                  d={`M ${cx - 4} ${cy - 4} L ${cx + 4} ${cy + 4} M ${cx + 4} ${cy - 4} L ${cx - 4} ${cy + 4}`}
                  stroke="#a16207"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              ) : (
                <circle cx={cx} cy={cy} r="3.2" fill="#f59e0b" opacity="0.55" />
              )}
            </g>
          );
        })}

        {/* Center hub */}
        <circle cx="60" cy="60" r="15" fill="#78350f" stroke="#fbbf24" strokeWidth="2.5" />
        <text x="60" y="65" textAnchor="middle" fontSize="13" fontWeight="900" fill="#fef3c7">
          {spinning ? '✦' : hit === true ? '×' : hit === false ? '✓' : '◆'}
        </text>
      </svg>
      {/* Top pointer */}
      <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 text-amber-300 text-sm drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]">
        ▼
      </div>
    </div>
  );
}

/** Crisp pixel-art Spade emblem (replaces raw OS suit emoji) */
function PixelSpadeGlyph({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      className="pixel-art shrink-0 select-none"
      aria-hidden="true"
    >
      <rect x="5" y="1" width="2" height="1" fill="currentColor" />
      <rect x="4" y="2" width="4" height="1" fill="currentColor" />
      <rect x="3" y="3" width="6" height="1" fill="currentColor" />
      <rect x="2" y="4" width="8" height="2" fill="currentColor" />
      <rect x="1" y="5" width="10" height="2" fill="currentColor" />
      <rect x="2" y="7" width="3" height="1" fill="currentColor" />
      <rect x="7" y="7" width="3" height="1" fill="currentColor" />
      <rect x="5" y="7" width="2" height="3" fill="currentColor" />
      <rect x="3" y="10" width="6" height="1" fill="currentColor" />
    </svg>
  );
}

/** Stylized Tavern Playing Card */
function TavernPlayingCard({
  card,
  faceDown = false,
  selected = false,
  targetRank,
  showHint = false,
  revealStatus,
  size = 'md',
  disabled = false,
  onClick,
}: {
  card?: DeckCard;
  faceDown?: boolean;
  selected?: boolean;
  targetRank?: TargetRank;
  showHint?: boolean;
  revealStatus?: 'valid' | 'bluff' | null;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  onClick?: () => void;
}) {
  const sizeClass =
    size === 'sm'
      ? 'w-11 h-16 text-xs'
      : size === 'lg'
        ? 'w-[50px] h-[66px] sm:w-[56px] sm:h-[78px] [@media(min-height:381px)_and_(max-height:480px)]:w-[44px] [@media(min-height:381px)_and_(max-height:480px)]:h-[58px] [@media(max-height:380px)]:w-[36px] [@media(max-height:380px)]:h-[46px] [[data-px-fullscreen=true]_&]:lg:w-20 [[data-px-fullscreen=true]_&]:lg:h-28 text-xs sm:text-sm [@media(max-height:480px)]:text-[10px] [[data-px-fullscreen=true]_&]:lg:text-base'
        : 'w-14 h-[80px] sm:w-[58px] sm:h-[84px] [@media(min-height:381px)_and_(max-height:480px)]:w-[42px] [@media(min-height:381px)_and_(max-height:480px)]:h-[56px] [@media(max-height:380px)]:w-[30px] [@media(max-height:380px)]:h-[40px] [[data-px-fullscreen=true]_&]:lg:w-16 [[data-px-fullscreen=true]_&]:lg:h-24 text-xs sm:text-sm [@media(max-height:480px)]:text-[10px]';

  if (faceDown || !card) {
    return (
      <div
        className={`${sizeClass} relative shrink-0 select-none border-2 border-amber-500/70 bg-gradient-to-br from-[#5c1a24] via-[#3c1018] to-[#24090f] shadow-[3px_3px_0_rgba(0,0,0,0.6)] flex items-center justify-center overflow-hidden`}
      >
        <div className="absolute inset-1 border border-amber-400/35 pointer-events-none" />
        <div className="flex flex-col items-center justify-center opacity-85">
          <PixelUiIcon name="paw" size={size === 'sm' ? 14 : 18} className="[@media(max-height:380px)]:!h-3 [@media(max-height:380px)]:!w-3" />
          {size !== 'sm' && (
            <span className="text-[10px] font-bold tracking-widest [@media(max-height:380px)]:tracking-normal text-amber-300/80 uppercase mt-0.5 [@media(max-height:380px)]:mt-0">
              LIAR
            </span>
          )}
        </div>
      </div>
    );
  }

  const isJoker = card.rank === 'JOKER';
  const isValid = targetRank ? isCardValidForTarget(card, targetRank) : false;

  const rankStyle = isJoker
    ? {
        bg: 'from-amber-100 via-yellow-50 to-amber-200',
        text: 'text-amber-900',
        icon: 'sparkle' as PixelUiIconName,
        isSpade: false,
        corner: '★',
        tag: '王牌通配',
      }
    : card.rank === 'A'
      ? {
          bg: 'from-[#fff8ef] to-[#fde8d7]',
          text: 'text-rose-800',
          icon: null as PixelUiIconName | null,
          isSpade: true,
          corner: 'A',
          tag: 'A 牌',
        }
      : card.rank === 'K'
        ? {
            bg: 'from-[#fffbeb] to-[#fef0c7]',
            text: 'text-amber-800',
            icon: 'crown' as PixelUiIconName,
            isSpade: false,
            corner: 'K',
            tag: 'K 牌',
          }
        : {
            bg: 'from-[#fdf4ff] to-[#f3e8ff]',
            text: 'text-purple-800',
            icon: 'spring' as PixelUiIconName,
            isSpade: false,
            corner: 'Q',
            tag: 'Q 牌',
          };

  const borderClasses =
    revealStatus === 'bluff'
      ? 'border-rose-500 ring-2 ring-rose-500/80 shadow-[0_0_18px_rgba(244,63,94,0.65)]'
      : revealStatus === 'valid'
        ? 'border-emerald-400 ring-2 ring-emerald-400/75 shadow-[0_0_16px_rgba(52,211,153,0.55)]'
        : selected
          ? 'border-amber-400 ring-2 ring-amber-300/80 -translate-y-2.5 shadow-[0_10px_18px_rgba(251,191,36,0.38)]'
          : 'border-[#c89d66] hover:border-amber-300 hover:-translate-y-1 shadow-[0_5px_12px_rgba(0,0,0,0.45)]';

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      disabled={onClick ? disabled : undefined}
      onClick={onClick}
      className={`${sizeClass} ${borderClasses} relative shrink-0 select-none border-2 bg-gradient-to-b ${rankStyle.bg} transition-all duration-150 flex flex-col items-center justify-between p-1 [@media(max-height:480px)]:p-0.5 [[data-px-fullscreen=true]_&]:p-1.5 ${
        onClick && !disabled ? 'cursor-pointer' : 'cursor-default'
      } ${disabled && onClick ? 'opacity-65' : ''}`}
    >
      {/* Top-left rank */}
      <div className={`w-full flex items-center justify-between leading-none font-black ${rankStyle.text}`}>
        <span className={size === 'lg' ? 'text-xs [@media(max-height:480px)]:text-[10px] [[data-px-fullscreen=true]_&]:text-sm' : 'text-[11px] [@media(max-height:480px)]:text-[10px]'}>{rankStyle.corner}</span>
        {showHint && targetRank && (
          <span
            className={`w-2 h-2 [@media(max-height:480px)]:w-1.5 [@media(max-height:480px)]:h-1.5 rounded-full px-keep-circle ${
              isValid ? 'bg-emerald-500' : 'bg-stone-300'
            }`}
            title={isValid ? '符合目标牌' : '非目标牌（打出即吹牛）'}
          />
        )}
      </div>

      {/* Center emblem */}
      <div className={`flex flex-col items-center justify-center my-auto ${rankStyle.text}`}>
        {rankStyle.icon ? (
          <PixelUiIcon name={rankStyle.icon} size={size === 'lg' ? 18 : 13} className="[@media(max-height:480px)]:!h-3 [@media(max-height:480px)]:!w-3" />
        ) : rankStyle.isSpade ? (
          <PixelSpadeGlyph size={size === 'lg' ? 18 : 13} />
        ) : null}
        <span
          className={`font-black tracking-tight leading-none mt-0.5 [@media(max-height:480px)]:mt-0 ${rankStyle.text} ${
            size === 'lg' ? 'text-[11px] sm:text-xs [@media(max-height:480px)]:text-[10px] [[data-px-fullscreen=true]_&]:text-sm' : 'text-[10px]'
          }`}
        >
          {isJoker ? 'JOKER' : card.rank}
        </span>
      </div>

      {/* Bottom status / corner */}
      <div className="w-full flex items-center justify-center">
        {revealStatus === 'bluff' ? (
          <span className="px-1 py-0.5 [@media(max-height:480px)]:px-0.5 [@media(max-height:480px)]:py-0 bg-rose-600 text-white text-[10px] font-bold leading-none">
            × 假牌
          </span>
        ) : revealStatus === 'valid' ? (
          <span className="px-1 py-0.5 [@media(max-height:480px)]:px-0.5 [@media(max-height:480px)]:py-0 bg-emerald-600 text-white text-[10px] font-bold leading-none">
            ✓ 真牌
          </span>
        ) : size === 'lg' && targetRank ? (
          <span
            className={`px-1.5 py-0.5 [@media(max-height:480px)]:px-0.5 [@media(max-height:480px)]:py-0 text-[10px] font-bold leading-none ${
              isJoker
                ? 'bg-amber-700 text-amber-50'
                : isValid
                  ? 'bg-emerald-600/90 text-white'
                  : 'bg-stone-700/15 text-stone-600'
            }`}
          >
            {isJoker ? '通配' : isValid ? '目标牌' : '虚牌'}
          </span>
        ) : (
          <span className={`text-[10px] font-bold opacity-60 ${rankStyle.text}`}>
            {rankStyle.corner}
          </span>
        )}
      </div>

      {selected && (
        <div className="absolute -top-2 -right-2 w-5 h-5 bg-amber-400 border-2 border-[#2b170e] text-[#2b170e] flex items-center justify-center text-[10px] font-black shadow-[2px_2px_0_#2b170e]">
          ✓
        </div>
      )}
    </Tag>
  );
}

/** Seat panel for AI opponents */
function RivalSeatPanel({
  seat,
  isTurn,
  isAccused,
  isRouletteTarget,
  position,
  compact = false,
}: {
  seat: SeatState;
  isTurn: boolean;
  isAccused: boolean;
  isRouletteTarget: boolean;
  position: 'left' | 'top' | 'right';
  compact?: boolean;
}) {
  const bubbleColor =
    seat.bubbleTone === 'splat'
      ? 'bg-rose-950/95 border-rose-400 text-rose-100'
      : seat.bubbleTone === 'panic'
        ? 'bg-amber-950/95 border-amber-400 text-amber-100'
        : seat.bubbleTone === 'bold'
          ? 'bg-orange-950/95 border-orange-400 text-orange-100'
          : seat.bubbleTone === 'win'
            ? 'bg-emerald-950/95 border-emerald-400 text-emerald-100'
            : 'bg-[#2a1810]/95 border-amber-600/60 text-amber-100';

  return (
    <div
      className={`relative flex min-w-0 ${
        compact
          ? 'w-full flex-col items-stretch'
          : position === 'top'
            ? 'flex-col sm:flex-row-reverse sm:items-center sm:gap-2 items-center'
            : 'flex-col items-center'
      } transition-all duration-200 ${
        seat.eliminated ? 'opacity-55 grayscale-[0.45]' : ''
      }`}
    >
      {/* Speech / Reaction Bubble (wide desktop floats outside card; compact 3-col strip embeds neatly inside card below!) */}
      {!compact && seat.bubble && (
        <div
          className={`z-20 max-w-[180px] sm:max-w-[210px] px-2 py-0.5 border-2 text-[11px] font-semibold leading-snug text-center shadow-[3px_3px_0_rgba(0,0,0,0.65)] ${
            position === 'top' ? 'mb-1 sm:mb-0' : isTurn ? 'mb-2.5' : 'mb-1'
          } liars-pop-in ${bubbleColor}`}
        >
          {seat.bubble}
        </div>
      )}

      {/* Seat Card */}
      <div
        className={`relative min-w-0 ${
          compact
            ? 'w-full px-1.5 py-1 [@media(max-height:480px)]:px-1 [@media(min-height:381px)_and_(max-height:480px)]:py-0.5 [@media(max-height:380px)]:py-[1px]'
            : position === 'top'
              ? 'w-full sm:w-auto sm:min-w-[184px] md:min-w-[206px] px-2 py-1'
              : 'w-full lg:w-[178px] [[data-px-fullscreen=true]_&]:lg:w-[196px] px-2 py-1'
        } border-2 transition-all duration-200 ${
          isRouletteTarget
            ? 'border-rose-400 bg-[#3a1219] shadow-[4px_4px_0_rgba(0,0,0,0.75)]'
            : isTurn
              ? 'border-amber-300 bg-[#3a2013] shadow-[4px_4px_0_rgba(0,0,0,0.75)]'
              : isAccused
                ? 'border-orange-400/90 bg-[#331b12] shadow-[3px_3px_0_rgba(0,0,0,0.7)]'
                : 'border-amber-900/80 bg-[#23130c] shadow-[3px_3px_0_rgba(0,0,0,0.65)]'
        }`}
      >
        {/* Beginner Bluff Tell Sweat Drop (contained inside upper-right corner so scroll never clips it) */}
        {seat.showSweatTell && !seat.eliminated && (
          <div
            className="absolute top-0.5 right-0.5 z-20 w-5 h-5 bg-sky-950 border border-sky-300 flex items-center justify-center shadow-[1px_1px_0_rgba(0,0,0,0.7)] animate-bounce"
            title="似乎有点心虚冒冷汗…"
          >
            <PixelUiIcon name="rain" size={12} />
          </div>
        )}

        {compact ? (
          <div className="[@media(max-height:380px)]:flex [@media(max-height:380px)]:items-center [@media(max-height:380px)]:justify-between [@media(max-height:380px)]:gap-1">
            {/* Row 1: Compact Avatar + Full 5-Char Name (zero clipping) */}
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 [@media(max-height:380px)]:flex-1">
              <div className="relative shrink-0">
                <StorySpeakerPortrait
                  speakerId={
                    seat.persona === 'fox'
                      ? 'xueyin'
                      : seat.persona === 'corgi'
                        ? 'wangcai'
                        : 'huijue'
                  }
                  speakerName={seat.shortName}
                  size="xs"
                  tone="amber"
                  className="!h-6 !w-6 sm:!h-10 sm:!w-10 [@media(min-height:381px)_and_(max-height:480px)]:!h-5 [@media(min-height:381px)_and_(max-height:480px)]:!w-5 [@media(max-height:380px)]:!h-[18px] [@media(max-height:380px)]:!w-[18px]"
                />
                {seat.eliminated && (
                  <span
                    className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5 sm:h-4 sm:w-4 items-center justify-center border border-[#281308] bg-rose-700 text-[10px] font-black text-white"
                    title="已被奶油派淘汰"
                  >
                    ×
                  </span>
                )}
              </div>
              <span className="min-w-0 flex-1 text-[10.5px] sm:text-xs [@media(max-height:380px)]:text-[10px] font-extrabold leading-tight text-amber-100 whitespace-nowrap truncate">
                {seat.shortName}
              </span>
              {isTurn && !seat.eliminated && (
                <span className="hidden [@media(min-height:381px)_and_(max-height:480px)]:inline-block shrink-0 px-1 py-[1px] border border-[#2b150a] bg-amber-400 text-[#2b150a] text-[10px] font-black leading-none whitespace-nowrap">
                  思考中…
                </span>
              )}
            </div>

            {/* Row 2: Full-Width Compact Stats Strip (inline right-aligned at <=380px) */}
            <div className="mt-1 [@media(min-height:381px)_and_(max-height:480px)]:mt-0.5 [@media(max-height:380px)]:mt-0 [@media(max-height:380px)]:shrink-0 flex items-center justify-between gap-1 text-[10px] whitespace-nowrap">
              <div className="flex items-center gap-1 [@media(max-height:380px)]:gap-0.5 min-w-0">
                {seat.eliminated ? (
                  <span className="text-rose-300 font-bold whitespace-nowrap">已出局</span>
                ) : seat.hand.length === 0 ? (
                  <span className="text-emerald-300 font-bold whitespace-nowrap">
                    <span className="hidden sm:inline">✦ </span>已出完
                  </span>
                ) : (
                  <span className="text-amber-200/90 font-semibold whitespace-nowrap shrink-0">
                    <span className="hidden sm:inline">◆ </span>
                    {seat.hand.length}张
                  </span>
                )}
                <span className="text-amber-500/70 shrink-0">·</span>
                <span
                  className={`font-bold whitespace-nowrap shrink-0 ${
                    seat.chambersUsed >= 4
                      ? 'text-rose-400'
                      : seat.chambersUsed >= 2
                        ? 'text-amber-300'
                        : 'text-stone-300'
                  }`}
                >
                  <span className="hidden sm:inline">轮盘 </span>
                  {seat.chambersUsed}/6
                </span>
              </div>
              {isTurn && !seat.eliminated && (
                <span className="hidden sm:inline-block [@media(max-height:480px)]:!hidden shrink-0 px-1 py-[1px] border border-[#2b150a] bg-amber-400 text-[#2b150a] text-[10px] font-black leading-none whitespace-nowrap">
                  思考中…
                </span>
              )}
            </div>
            {isTurn && !seat.eliminated && (
              <div className="mt-0.5 sm:hidden [@media(max-height:480px)]:hidden text-center border border-[#2b150a] bg-amber-400 text-[#2b150a] text-[10px] font-black leading-tight whitespace-nowrap">
                思考中…
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            {/* Avatar */}
            <div className="relative shrink-0">
              <StorySpeakerPortrait
                speakerId={
                  seat.persona === 'fox'
                    ? 'xueyin'
                    : seat.persona === 'corgi'
                      ? 'wangcai'
                      : 'huijue'
                }
                speakerName={seat.shortName}
                size="xs"
                tone="amber"
              />
              {seat.eliminated && (
                <span
                  className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center border border-[#281308] bg-rose-700 text-[10px] font-black text-white"
                  title="已被奶油派淘汰"
                >
                  ×
                </span>
              )}
            </div>

            {/* Info */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1 min-w-0">
                <span className="text-[11px] sm:text-xs font-extrabold text-amber-100 truncate">
                  {seat.shortName}
                </span>
                {isTurn && !seat.eliminated && (
                  <span className="shrink-0 px-1 py-[1px] border border-[#2b150a] bg-amber-400 text-[#2b150a] text-[10px] font-black leading-none whitespace-nowrap">
                    思考中…
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 mt-0.5 text-[10px] whitespace-nowrap">
                {seat.eliminated ? (
                  <span className="text-rose-300 font-bold whitespace-nowrap">已出局</span>
                ) : seat.hand.length === 0 ? (
                  <span className="text-emerald-300 font-bold whitespace-nowrap">✦ 已出完</span>
                ) : (
                  <span className="text-amber-200/90 font-semibold whitespace-nowrap shrink-0">
                    ◆ {seat.hand.length}张
                  </span>
                )}
                <span className="text-amber-500/70 shrink-0">·</span>
                <span
                  className={`font-bold whitespace-nowrap shrink-0 ${
                    seat.chambersUsed >= 4
                      ? 'text-rose-400'
                      : seat.chambersUsed >= 2
                        ? 'text-amber-300'
                        : 'text-stone-300'
                  }`}
                >
                  轮盘 {seat.chambersUsed}/6
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Mini card fan + 6-chamber pips */}
        <div className="mt-1 flex items-center justify-between gap-1 [@media(max-height:480px)]:hidden">
          {/* Mini card silhouettes */}
          <div className="flex items-center -space-x-1.5 h-4">
            {!seat.eliminated &&
              Array.from({ length: seat.hand.length }).map((_, i) => (
                <div
                  key={i}
                  className="w-2.5 h-3.5 border border-amber-400/70 bg-gradient-to-b from-[#6b1d28] to-[#360d14] shadow-sm"
                />
              ))}
          </div>

          {/* 6-chamber dots */}
          <div
            className="flex items-center gap-0.5"
            title={`奶油轮盘已转 ${seat.chambersUsed}/6 格`}
          >
            {Array.from({ length: 6 }).map((_, i) => (
              <span
                key={i}
                className={`w-1.5 h-1.5 rounded-full px-keep-circle ${
                  i < seat.chambersUsed
                    ? seat.eliminated && i === seat.chambersUsed - 1
                      ? 'bg-rose-400'
                      : 'bg-amber-400'
                    : 'bg-stone-700'
                }`}
              />
            ))}
          </div>
        </div>

        {compact && seat.bubble ? (
          <div
            title={seat.bubble}
            className={`mt-1 [@media(max-height:480px)]:mt-0.5 [@media(max-height:380px)]:hidden truncate border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${bubbleColor}`}
          >
            {seat.bubble}
          </div>
        ) : (
          !compact &&
          position === 'top' &&
          isAccused &&
          !seat.eliminated && (
            <div className="mt-1 text-center text-[10px] font-bold text-orange-300">
              ▲ 刚刚扣牌出牌
            </div>
          )
        )}
      </div>
    </div>
  );
}

/** Ambient Tavern Embers + Action Burst Particle Canvas */
function TavernParticleLayer({
  burstSignal,
}: {
  burstSignal: { id: number; type: 'confetti' | 'pie' | 'sparkle' | 'puff' } | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const lastSignalIdRef = useRef<number>(0);
  const logicalSizeRef = useRef<{ w: number; h: number }>({ w: 320, h: 240 });

  useEffect(() => {
    if (!burstSignal || burstSignal.id === lastSignalIdRef.current) return;
    lastSignalIdRef.current = burstSignal.id;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w: cssW, h: cssH } = logicalSizeRef.current;
    const cx = cssW / 2;
    const cy = cssH * 0.44;

    const spawn = (count: number, factory: (i: number) => Particle) => {
      for (let i = 0; i < count; i++) {
        particlesRef.current.push(factory(i));
      }
    };

    if (burstSignal.type === 'confetti') {
      const colors = ['#fbbf24', '#f43f5e', '#34d399', '#38bdf8', '#c084fc', '#fef08a'];
      spawn(72, () => {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.5 + Math.random() * 6.5;
        return {
          x: cx + (Math.random() - 0.5) * 80,
          y: cy + (Math.random() - 0.5) * 40,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3.2,
          size: 5 + Math.random() * 6,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1,
          life: 0,
          maxLife: 70 + Math.random() * 55,
          gravity: 0.11,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.28,
          shape: Math.random() < 0.35 ? 'star' : 'rect',
        };
      });
    } else if (burstSignal.type === 'pie') {
      const colors = ['#fffbeb', '#fef3c7', '#ffffff', '#fde68a', '#fb7185', '#fbbf24'];
      spawn(54, () => {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.2 + Math.random() * 6.2;
        return {
          x: cx + (Math.random() - 0.5) * 30,
          y: cy + (Math.random() - 0.5) * 20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2.2,
          size: 5 + Math.random() * 8,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1,
          life: 0,
          maxLife: 55 + Math.random() * 40,
          gravity: 0.14,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 0.2,
          shape: Math.random() < 0.72 ? 'circle' : 'rect',
        };
      });
    } else if (burstSignal.type === 'sparkle') {
      const colors = ['#fde047', '#fbbf24', '#34d399', '#fffbeb'];
      spawn(36, () => {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.8 + Math.random() * 4.5;
        return {
          x: cx + (Math.random() - 0.5) * 40,
          y: cy + (Math.random() - 0.5) * 24,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.4,
          size: 4 + Math.random() * 5,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1,
          life: 0,
          maxLife: 40 + Math.random() * 28,
          gravity: 0.05,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 0.22,
          shape: 'star',
        };
      });
    } else if (burstSignal.type === 'puff') {
      spawn(22, () => {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.1 + Math.random() * 2.6;
        return {
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.6,
          size: 6 + Math.random() * 8,
          color: '#e7e5e4',
          alpha: 0.85,
          life: 0,
          maxLife: 34 + Math.random() * 22,
          gravity: -0.02,
          rot: 0,
          vrot: 0,
          shape: 'circle',
        };
      });
    }
  }, [burstSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const modalEl = canvas.closest<HTMLElement>(
      '.px-modal, [role="dialog"], [role="alertdialog"], [aria-modal="true"]'
    );
    const isOccluded = () => isElementOccludedByBlockingDialog(modalEl);

    let rafId = 0;
    let disposed = false;
    let occluded = isOccluded();
    let cssW = 320;
    let cssH = 240;
    const syncCanvasMetrics = (measureRect: boolean) => {
      if (measureRect) {
        const rect = canvas.getBoundingClientRect();
        cssW = Math.max(320, Math.floor(rect.width));
        cssH = Math.max(240, Math.floor(rect.height));
        logicalSizeRef.current = { w: cssW, h: cssH };
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const nextW = Math.max(1, Math.round(cssW * dpr));
      const nextH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      return { nextW, nextH };
    };
    const resize = () => {
      syncCanvasMetrics(true);
    };
    resize();
    window.addEventListener('resize', resize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
    resizeObserver?.observe(canvas);

    // Subtle floating candle embers
    const embers = Array.from({ length: 18 }, () => ({
      x: Math.random() * cssW,
      y: Math.random() * cssH,
      r: 1.1 + Math.random() * 1.9,
      vy: -(0.2 + Math.random() * 0.45),
      phase: Math.random() * Math.PI * 2,
    }));

    let lastTs = performance.now();
    const loop = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || occluded) return;

      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      const step = dt * 60;

      const { nextW, nextH } = syncCanvasMetrics(false);
      ctx.setTransform(nextW / cssW, 0, 0, nextH / cssH, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      // Draw gentle tavern embers
      for (const e of embers) {
        e.y += e.vy * step;
        e.phase += 0.03 * step;
        e.x += Math.sin(e.phase) * 0.28 * step;
        if (e.y < -6) {
          e.y = cssH + 6;
          e.x = Math.random() * cssW;
        }
        const a = 0.2 + 0.25 * (0.5 + 0.5 * Math.sin(e.phase * 1.6));
        ctx.fillStyle = `rgba(251, 191, 36, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Update & draw burst particles
      const arr = particlesRef.current;
      const pDrag = Math.pow(0.985, step);
      for (let i = arr.length - 1; i >= 0; i--) {
        const p = arr[i];
        p.life += step;
        if (p.life >= p.maxLife) {
          arr.splice(i, 1);
          continue;
        }
        p.vx *= pDrag;
        p.vy += p.gravity * step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.rot += p.vrot * step;
        const t = p.life / p.maxLife;
        const alpha = p.alpha * (1 - t);

        ctx.save();
        try {
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;

          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.shape === 'star') {
            ctx.beginPath();
            for (let s = 0; s < 4; s++) {
              const a1 = (s * Math.PI) / 2;
              const a2 = a1 + Math.PI / 4;
              const r1 = p.size * 0.7;
              const r2 = p.size * 0.26;
              if (s === 0) ctx.moveTo(Math.cos(a1) * r1, Math.sin(a1) * r1);
              else ctx.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1);
              ctx.lineTo(Math.cos(a2) * r2, Math.sin(a2) * r2);
            }
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillRect(-p.size * 0.5, -p.size * 0.32, p.size, p.size * 0.64);
          }
        } finally {
          ctx.restore();
        }
      }

      if (!disposed && !document.hidden && !occluded) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const startLoop = () => {
      if (disposed || document.hidden || occluded || rafId !== 0) return;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(loop);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const syncLoopState = () => {
      occluded = isOccluded();
      if (document.hidden || occluded) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', syncLoopState);
    const unsubDialogs = subscribeVisibleDialogs(syncLoopState);
    syncLoopState();
    return () => {
      disposed = true;
      stopLoop();
      document.removeEventListener('visibilitychange', syncLoopState);
      unsubDialogs();
      window.removeEventListener('resize', resize);
      resizeObserver?.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-webgl2-ignore="true"
      className="pointer-events-none absolute inset-0 z-30 h-full w-full"
      aria-hidden="true"
    />
  );
}

export function FurryLiarsBarModal({ open, character, onClose }: FurryLiarsBarModalProps) {
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [selectedTableId, setSelectedTableId] = useState<DifficultyId>('beginner');
  const [isFreePractice, setIsFreePractice] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [confirmExitTarget, setConfirmExitTarget] = useState<'close' | 'lobby' | null>(null);
  const [isOccluded, setIsOccluded] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [isBlurred, setIsBlurred] = useState(false);

  const isPaused = isOccluded || isHidden || isBlurred || confirmExitTarget !== null || showRules;
  const isPausedRef = useRef<boolean>(isPaused);
  isPausedRef.current = isPaused;

  const [roundNumber, setRoundNumber] = useState(1);
  const [targetRank, setTargetRank] = useState<TargetRank>('K');
  const [seats, setSeats] = useState<SeatState[]>([]);
  const [currentTurn, setCurrentTurn] = useState<number>(0);
  const [lastPlay, setLastPlay] = useState<TablePlay | null>(null);
  const [totalPlayedThisRound, setTotalPlayedThisRound] = useState(0);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);

  const [challengeState, setChallengeState] = useState<ChallengeRevealState | null>(null);
  const [rouletteState, setRouletteState] = useState<RouletteState | null>(null);
  const [isAutoResolving, setIsAutoResolving] = useState(false);
  const [tableNotice, setTableNotice] = useState<string>('欢迎来到福瑞骗子酒馆！选一张赌桌坐下吧~');
  const [tableHistory, setTableHistory] = useState<TableHistoryItem[]>([]);
  const [matchWinnerIdx, setMatchWinnerIdx] = useState<number | null>(null);
  const [rewardJustWon, setRewardJustWon] = useState<number>(0);
  const [stats, setStats] = useState<MatchStats>({
    roundsPlayed: 0,
    bluffsCaught: 0,
    luckyDodges: 0,
    bluffsSucceeded: 0,
  });

  // Persistent career stats + live session summary in lobby
  const [careerStats, setCareerStats] = useState<LiarsBarPersistentStats>(() =>
    loadLiarsBarStats()
  );
  const [sessionWins, setSessionWins] = useState(0);
  const [sessionProfit, setSessionProfit] = useState(0);

  // Particle burst trigger
  const [burstSignal, setBurstSignal] = useState<{
    id: number;
    type: 'confetti' | 'pie' | 'sparkle' | 'puff';
  } | null>(null);

  // Timers & session guard to prevent stale async callbacks
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const continueBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const wasConfirmExitOpenRef = useRef<boolean>(false);
  const matchOverOverlayRef = useRef<HTMLDivElement | null>(null);
  const matchOverCtaRef = useRef<HTMLButtonElement | null>(null);
  const matchOverLobbyBtnRef = useRef<HTMLButtonElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const historyIdRef = useRef(1);
  const managedTimersRef = useRef<
    Map<
      number,
      {
        timeoutId: number | null;
        fn: () => void;
        token: number;
        remainingMs: number;
        startedAt: number | null;
      }
    >
  >(new Map());
  const nextManagedTimerIdRef = useRef(1);
  const matchTokenRef = useRef(0);
  const winSettledRef = useRef(false);
  const matchStatsRecordedRef = useRef(false);
  const statsSaveFailedRef = useRef(false);
  const entryCostPaidRef = useRef(0);
  const winPayoutRef = useRef(0);
  const phaseRef = useRef<GamePhase>(phase);
  const seatsRef = useRef<SeatState[]>(seats);
  const currentTurnRef = useRef<number>(currentTurn);
  const lastPlayRef = useRef<TablePlay | null>(lastPlay);
  const targetRankRef = useRef<TargetRank>(targetRank);
  const roundNumberRef = useRef<number>(roundNumber);
  const totalPlayedRef = useRef<number>(totalPlayedThisRound);
  const isFreePracticeRef = useRef<boolean>(isFreePractice);

  const setPhaseSync = useCallback((next: GamePhase) => {
    phaseRef.current = next;
    setPhase(next);
    if (next === 'lobby' || next === 'match_over') {
      setConfirmExitTarget(null);
    }
  }, []);

  seatsRef.current = seats;
  currentTurnRef.current = currentTurn;
  lastPlayRef.current = lastPlay;
  targetRankRef.current = targetRank;
  roundNumberRef.current = roundNumber;
  totalPlayedRef.current = totalPlayedThisRound;
  isFreePracticeRef.current = isFreePractice;

  const activeTable = useMemo(
    () => TABLES.find((t) => t.id === selectedTableId) ?? TABLES[0],
    [selectedTableId]
  );
  const activeTableRef = useRef(activeTable);
  activeTableRef.current = activeTable;

  const clearAllTimers = useCallback(() => {
    for (const entry of managedTimersRef.current.values()) {
      if (entry.timeoutId !== null) {
        window.clearTimeout(entry.timeoutId);
      }
    }
    managedTimersRef.current.clear();
  }, []);

  const cancelManagedTimer = useCallback((id: number) => {
    const entry = managedTimersRef.current.get(id);
    if (!entry) return;
    if (entry.timeoutId !== null) {
      window.clearTimeout(entry.timeoutId);
    }
    managedTimersRef.current.delete(id);
  }, []);

  const startManagedTimer = useCallback((id: number) => {
    const entry = managedTimersRef.current.get(id);
    if (!entry || entry.timeoutId !== null) return;
    if (entry.token !== matchTokenRef.current) {
      managedTimersRef.current.delete(id);
      return;
    }
    entry.startedAt = performance.now();
    entry.timeoutId = window.setTimeout(() => {
      const latest = managedTimersRef.current.get(id);
      if (!latest) return;
      managedTimersRef.current.delete(id);
      if (matchTokenRef.current !== latest.token) return;
      latest.fn();
    }, Math.max(0, entry.remainingMs));
  }, []);

  const scheduleTimeout = useCallback(
    (fn: () => void, ms: number) => {
      const id = nextManagedTimerIdRef.current++;
      const entry = {
        timeoutId: null as number | null,
        fn,
        token: matchTokenRef.current,
        remainingMs: Math.max(0, ms),
        startedAt: null as number | null,
      };
      managedTimersRef.current.set(id, entry);
      if (!isPausedRef.current) {
        startManagedTimer(id);
      }
      return id;
    },
    [startManagedTimer]
  );

  const triggerBurst = useCallback((type: 'confetti' | 'pie' | 'sparkle' | 'puff') => {
    setBurstSignal({ id: Date.now() + Math.random(), type });
  }, []);

  const pushHistory = useCallback((entry: Omit<TableHistoryItem, 'id'>) => {
    setTableHistory((prev) => [{ ...entry, id: historyIdRef.current++ }, ...prev].slice(0, 5));
  }, []);

  // Sync coins & reset cleanly when opening/closing
  useEffect(() => {
    if (open) {
      setCoins(getTownHoneyCoins());
      setCareerStats(loadLiarsBarStats());
      setPhaseSync('lobby');
      setShowRules(false);
      setConfirmExitTarget(null);
      setChallengeState(null);
      setRouletteState(null);
      setIsAutoResolving(false);
      setSelectedCardIds([]);
      setTableHistory([]);
      clearAllTimers();
      matchTokenRef.current += 1;
      winSettledRef.current = false;
      matchStatsRecordedRef.current = false;
      statsSaveFailedRef.current = false;
      entryCostPaidRef.current = 0;
      winPayoutRef.current = 0;
      currentTurnRef.current = 0;
    } else {
      setConfirmExitTarget(null);
      clearAllTimers();
      matchTokenRef.current += 1;
    }
  }, [open, clearAllTimers, setPhaseSync]);

  // Unconditionally reload wallet & career stats and reset active match cleanly on save-slot switch (even when closed)
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      clearAllTimers();
      matchTokenRef.current += 1;
      winSettledRef.current = false;
      matchStatsRecordedRef.current = false;
      statsSaveFailedRef.current = false;
      entryCostPaidRef.current = 0;
      winPayoutRef.current = 0;
      seatsRef.current = [];
      lastPlayRef.current = null;
      currentTurnRef.current = 0;
      setCoins(getTownHoneyCoins());
      setCareerStats(loadLiarsBarStats());
      setSessionWins(0);
      setSessionProfit(0);
      setPhaseSync('lobby');
      setShowRules(false);
      setConfirmExitTarget(null);
      setChallengeState(null);
      setRouletteState(null);
      setIsAutoResolving(false);
      setSelectedCardIds([]);
      setSeats([]);
      setLastPlay(null);
      setCurrentTurn(0);
      setTableHistory([]);
      setMatchWinnerIdx(null);
      setRewardJustWon(0);
      setTableNotice('已切换存档槽位，已返回牌桌大厅并刷新账本与战绩！');
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, [clearAllTimers, setPhaseSync]);

  // Track hidden tab, window blur, and blocking dialog occlusion while open
  useEffect(() => {
    if (!open) {
      setIsOccluded(false);
      setIsHidden(false);
      setIsBlurred(false);
      return;
    }
    const syncOccluded = () => {
      setIsOccluded(isElementOccludedByBlockingDialog(modalRef.current));
    };
    const syncVisibility = () => {
      setIsHidden(typeof document !== 'undefined' ? document.hidden : false);
    };
    const handleBlur = () => setIsBlurred(true);
    const handleFocus = () => setIsBlurred(false);

    syncOccluded();
    syncVisibility();
    const unsubscribe = subscribeVisibleDialogs(syncOccluded);
    document.addEventListener('visibilitychange', syncVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', syncVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, [open]);

  // Pause & resume all pending scheduled phase transitions (round_intro, revealing, roulette, forced showdown)
  useEffect(() => {
    if (!open) return;
    if (isPaused) {
      const now = performance.now();
      for (const entry of managedTimersRef.current.values()) {
        if (entry.timeoutId !== null) {
          window.clearTimeout(entry.timeoutId);
          entry.timeoutId = null;
          if (entry.startedAt !== null) {
            entry.remainingMs = Math.max(0, entry.remainingMs - (now - entry.startedAt));
            entry.startedAt = null;
          }
        }
      }
      return;
    }
    for (const id of Array.from(managedTimersRef.current.keys())) {
      startManagedTimer(id);
    }
  }, [open, isPaused, startManagedTimer]);

  // Cross-tab storage sync for career stats and Honey Coins while open
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key === null || ev.key === LIARS_BAR_STATS_STORAGE_KEY) {
        setCareerStats(loadLiarsBarStats());
      }
      if (ev.key === null || ev.key === 'dongdong_lying_flat_v1') {
        setCoins(getTownHoneyCoins());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
    };
  }, [open]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  // Ref focus handoff for confirmExitTarget bar: focus "继续对局" on open, restore previous focus on dismiss
  useEffect(() => {
    if (confirmExitTarget !== null) {
      wasConfirmExitOpenRef.current = true;
      const activeEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (activeEl && activeEl !== continueBtnRef.current) {
        prevFocusRef.current = activeEl;
      }
      const rafId = window.requestAnimationFrame(() => {
        continueBtnRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(rafId);
    } else if (wasConfirmExitOpenRef.current) {
      wasConfirmExitOpenRef.current = false;
      const prevEl = prevFocusRef.current;
      prevFocusRef.current = null;
      if (open && prevEl && prevEl.isConnected) {
        prevEl.focus();
      }
    }
  }, [confirmExitTarget, open]);

  // Ref focus handoff when match_over overlay appears
  useEffect(() => {
    if (!open || phase !== 'match_over' || confirmExitTarget !== null || showRules) return;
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
        matchOverCtaRef.current &&
        matchOverCtaRef.current.isConnected &&
        !matchOverCtaRef.current.disabled
          ? matchOverCtaRef.current
          : matchOverLobbyBtnRef.current &&
              matchOverLobbyBtnRef.current.isConnected &&
              !matchOverLobbyBtnRef.current.disabled
            ? matchOverLobbyBtnRef.current
            : modalEl;
      if (target && target.isConnected) {
        target.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, phase, confirmExitTarget, showRules]);

  // Rules-first & Fullscreen-first Escape handler
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (confirmExitTarget !== null) {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playClick();
          setConfirmExitTarget(null);
          return;
        }
        if (showRules) {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playClick();
          setShowRules(false);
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
        if (
          phaseRef.current !== 'lobby' &&
          phaseRef.current !== 'match_over' &&
          !isFreePracticeRef.current
        ) {
          setConfirmExitTarget('close');
          return;
        }
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, showRules, confirmExitTarget]);

  const buildInitialSeats = useCallback((): SeatState[] => {
    const playerName = character.nickname?.trim() || '小镇旅人';
    return [
      {
        index: 0,
        id: 'player',
        name: playerName,
        shortName: playerName,
        isPlayer: true,
        persona: 'player',
        accentColor: '#fbbf24',
        hand: [],
        chambersUsed: 0,
        eliminated: false,
        bubble: null,
        bubbleTone: 'neutral',
        showSweatTell: false,
      },
      ...AI_RIVALS.map((ai, i) => ({
        index: i + 1,
        id: ai.id,
        name: ai.name,
        shortName: ai.shortName,
        isPlayer: false,
        persona: ai.persona,
        accentColor: ai.accentColor,
        hand: [],
        chambersUsed: 0,
        eliminated: false,
        bubble: null,
        bubbleTone: 'neutral' as const,
        showSweatTell: false,
      })),
    ];
  }, [character.nickname]);

  /** Starts a fresh round: draws Target Card, deals 5 cards to every surviving seat */
  const startNewRound = useCallback(
    (baseSeats: SeatState[], nextRoundNum: number, starterIdx: number, prevTarget: TargetRank | null) => {
      const aliveSeats = baseSeats.filter((s) => !s.eliminated);
      if (aliveSeats.length <= 1) return;

      const nextTarget = pickRandomTargetRank(prevTarget);
      const deck = createShuffledDeck(nextRoundNum * 100 + Math.floor(Math.random() * 99));
      let cursor = 0;

      const dealtSeats = baseSeats.map((s) => {
        if (s.eliminated) {
          return {
            ...s,
            hand: [],
            bubble: null,
            showSweatTell: false,
          };
        }
        const rawHand = deck.slice(cursor, cursor + 5);
        cursor += 5;
        // Sort player hand so Target cards & Jokers appear neatly on the left
        const hand = s.isPlayer
          ? [...rawHand].sort((a, b) => {
              const score = (c: DeckCard) =>
                c.rank === nextTarget ? 0 : c.rank === 'JOKER' ? 1 : c.rank === 'A' ? 2 : c.rank === 'K' ? 3 : 4;
              return score(a) - score(b);
            })
          : rawHand;
        return {
          ...s,
          hand,
          bubble: null,
          bubbleTone: 'neutral' as const,
          showSweatTell: false,
        };
      });

      const resolvedStarter = dealtSeats[starterIdx]?.eliminated
        ? getNextAliveSeat(dealtSeats, starterIdx)
        : starterIdx;

      seatsRef.current = dealtSeats;
      lastPlayRef.current = null;
      targetRankRef.current = nextTarget;
      roundNumberRef.current = nextRoundNum;
      totalPlayedRef.current = 0;
      currentTurnRef.current = resolvedStarter;

      setRoundNumber(nextRoundNum);
      setTargetRank(nextTarget);
      setSeats(dealtSeats);
      setLastPlay(null);
      setTotalPlayedThisRound(0);
      setSelectedCardIds([]);
      setChallengeState(null);
      setRouletteState(null);
      setIsAutoResolving(false);
      setCurrentTurn(resolvedStarter);
      setPhaseSync('round_intro');
      setStats((prev) => ({ ...prev, roundsPlayed: prev.roundsPlayed + 1 }));

      const meta = TARGET_RANK_META[nextTarget];
      setTableNotice(
        `第 ${nextRoundNum} 轮发牌！本轮目标牌：${meta.symbol} ${meta.label}（★ 王牌 Joker 通配）`
      );
      soundEngine.playDoorOpen();

      scheduleTimeout(() => {
        setPhaseSync('playing');
        const starterName = dealtSeats[resolvedStarter]?.shortName ?? '你';
        setTableNotice(
          resolvedStarter === 0
            ? `轮到你先手出牌！请扣下 1~3 张牌，宣称它们全是『${nextTarget}』。`
            : `本轮由 ${starterName} 先手出牌，注意观察表情变化…`
        );
      }, 1150);
    },
    [scheduleTimeout, setPhaseSync]
  );

  /** Enter a selected table from the lobby */
  const handleStartMatch = useCallback(
    (tableId: DifficultyId, freeMode = false) => {
      // Synchronous guard prevents rapid double-click on lobby table / "再来一局" from deducting entryFee twice
      const prevPhase = phaseRef.current;
      if (prevPhase !== 'lobby' && prevPhase !== 'match_over') return;

      const table = TABLES.find((t) => t.id === tableId) ?? TABLES[0];
      const currentCoins = getTownHoneyCoins();

      if (!freeMode && currentCoins < table.entryFee) {
        soundEngine.playHurt();
        setTableNotice(`蜜罐币不足！${table.title} 需要 ${table.entryFee} 蜜罐币。`);
        return;
      }

      phaseRef.current = 'round_intro';

      let actualEntrySpent = 0;
      if (!freeMode) {
        const spend = tryAddTownHoneyCoins(-table.entryFee);
        if (!spend.ok) {
          phaseRef.current = prevPhase;
          soundEngine.playHurt();
          setCoins(spend.coins);
          setTableNotice('账本写入失败，入座扣费已取消，请稍后重试！');
          return;
        }
        actualEntrySpent = Math.max(0, currentCoins - spend.coins);
        setCoins(spend.coins);
        setSessionProfit((p) => p - actualEntrySpent);
      } else {
        setCoins(currentCoins);
      }

      clearAllTimers();
      matchTokenRef.current += 1;
      winSettledRef.current = false;
      matchStatsRecordedRef.current = false;
      statsSaveFailedRef.current = false;
      entryCostPaidRef.current = actualEntrySpent;
      winPayoutRef.current = 0;

      setSelectedTableId(tableId);
      setIsFreePractice(freeMode);
      setMatchWinnerIdx(null);
      setRewardJustWon(0);
      setTableHistory([]);
      setStats({
        roundsPlayed: 0,
        bluffsCaught: 0,
        luckyDodges: 0,
        bluffsSucceeded: 0,
      });

      const initialSeats = buildInitialSeats();
      // Start Round 1 with Player or a random AI (65% player starts for immediate action!)
      const firstStarter = Math.random() < 0.65 ? 0 : 1 + Math.floor(Math.random() * 3);
      startNewRound(initialSeats, 1, firstStarter, null);
    },
    [buildInitialSeats, clearAllTimers, startNewRound]
  );

  /** Spin the 6-Chamber Cream-Pie Roulette for the challenge loser */
  const triggerRoulette = useCallback(
    (loserIdx: number) => {
      const currentSeats = seatsRef.current;
      const targetSeat = currentSeats[loserIdx];
      if (!targetSeat || targetSeat.eliminated) return;

      const chamberBefore = targetSeat.chambersUsed;
      const remainingChambers = Math.max(1, 6 - chamberBefore);
      const hitChance = 1 / remainingChambers;
      const isHit = Math.random() < hitChance;

      setPhaseSync('roulette');
      setRouletteState({
        targetSeatIdx: loserIdx,
        chamberBefore,
        spinning: true,
        hit: null,
      });

      setSeats((prev) =>
        prev.map((s) =>
          s.index === loserIdx
            ? {
                ...s,
                showSweatTell: false,
                bubble: s.isPlayer ? '心跳加速！转起奶油轮盘…' : '呜哇…千万别中奶油派！',
                bubbleTone: 'panic',
              }
            : { ...s, showSweatTell: false }
        )
      );

      setTableNotice(
        `◆ ${targetSeat.shortName} 站上奶油派轮盘！（当前弹仓 ${chamberBefore + 1}/6，命中率 ${Math.round(hitChance * 100)}%）`
      );

      // Rhythmic ticking clicks during the 900ms spin
      const tickDelays = [80, 210, 350, 510, 690];
      tickDelays.forEach((d) => {
        scheduleTimeout(() => {
          soundEngine.playLampSwitch(d % 2 === 0);
        }, d);
      });

      // Resolve after dramatic 900ms spin
      scheduleTimeout(() => {
        const nextChambers = Math.min(6, chamberBefore + 1);
        setRouletteState({
          targetSeatIdx: loserIdx,
          chamberBefore: nextChambers,
          spinning: false,
          hit: isHit,
        });

        const updatedSeats: SeatState[] = seatsRef.current.map((s) => {
          if (s.index !== loserIdx) return s;
          if (isHit) {
            return {
              ...s,
              chambersUsed: nextChambers,
              eliminated: true,
              bubble: s.isPlayer
                ? '× 呜啊！满脸都是草莓奶油！'
                : pickLine([
                    '× 噗哈！满脸都是奶油啦！',
                    '× 呜呜…我认输，先去洗把脸！',
                    '× 居然真是这一格！甘拜下风！',
                  ]),
              bubbleTone: 'splat',
            };
          }
          return {
            ...s,
            chambersUsed: nextChambers,
            bubble: s.isPlayer
              ? '✦ 呼——空弹！惊险逃过一劫！'
              : pickLine([
                  '✦ 咔哒！空弹！我命真大！',
                  '✦ 哇哈！吓死本毛绒绒了！',
                  '✦ 侥幸逃过一劫，下一轮小心了！',
                ]),
            bubbleTone: 'win',
          };
        });

        setSeats(updatedSeats);

        if (isHit) {
          soundEngine.playHit();
          soundEngine.playHurt();
          triggerBurst('pie');
          koiRef.current?.explosion(0.5, 0.48, '#ef4444', 1.2);
          setTableNotice(`× 砰！${targetSeat.shortName} 糊了一脸奶油派，淘汰出局！`);
          pushHistory({
            round: roundNumberRef.current,
            kind: 'roulette_hit',
            actorName: targetSeat.shortName,
            summary: `中派淘汰(${nextChambers}/6)`,
          });
        } else {
          soundEngine.playJump();
          soundEngine.playHeal();
          triggerBurst('puff');
          koiRef.current?.burst(0.5, 0.5, '#34d399', { count: 12, kind: 'starGlint', withPaw: true });
          setTableNotice(`✦ 咔哒——空弹！${targetSeat.shortName} 惊险逃过一劫！（${nextChambers}/6）`);
          pushHistory({
            round: roundNumberRef.current,
            kind: 'roulette_safe',
            actorName: targetSeat.shortName,
            summary: `空弹逃生(${nextChambers}/6)`,
          });
          if (loserIdx === 0) {
            setStats((prev) => ({ ...prev, luckyDodges: prev.luckyDodges + 1 }));
          }
        }

        const settlePlayerWin = (): number => {
          if (winSettledRef.current) return winPayoutRef.current;
          winSettledRef.current = true;
          const table = activeTableRef.current;
          const prize = isFreePracticeRef.current ? 0 : table.winReward;
          let actualPayout = 0;
          if (prize > 0) {
            const credit = tryAddTownHoneyCoins(prize, { skipArcadeMultiplier: true });
            if (!credit.ok) {
              winSettledRef.current = false;
              setCoins(credit.coins);
              setTableNotice('× 账本写入失败，胜利蜜罐币暂未入账，请释放存储空间后重试！');
              return 0;
            }
            actualPayout = credit.appliedDelta;
            setCoins(credit.coins);
            setSessionProfit((p) => p + actualPayout);
          }
          winPayoutRef.current = actualPayout;
          setSessionWins((w) => w + 1);
          setRewardJustWon(actualPayout);
          if (!matchStatsRecordedRef.current) {
            matchStatsRecordedRef.current = true;
            const netMatchProfit = Math.max(0, actualPayout - entryCostPaidRef.current);
            const prevCareer = loadLiarsBarStats();
            const nextCareer: LiarsBarPersistentStats = {
              wins: prevCareer.wins + 1,
              matchesPlayed: prevCareer.matchesPlayed + 1,
              bestProfit: Math.max(prevCareer.bestProfit, netMatchProfit),
            };
            if (saveLiarsBarStats(nextCareer)) {
              statsSaveFailedRef.current = false;
              setCareerStats(nextCareer);
            } else {
              statsSaveFailedRef.current = true;
              setCareerStats(prevCareer);
              setTableNotice('存储空间不足，酒馆战绩存档未能保存，请检查浏览器存储空间！');
            }
          }
          return actualPayout;
        };

        const recordPlayerDefeat = () => {
          if (matchStatsRecordedRef.current) return;
          matchStatsRecordedRef.current = true;
          const prevCareer = loadLiarsBarStats();
          const nextCareer: LiarsBarPersistentStats = {
            wins: prevCareer.wins,
            matchesPlayed: prevCareer.matchesPlayed + 1,
            bestProfit: prevCareer.bestProfit,
          };
          if (saveLiarsBarStats(nextCareer)) {
            statsSaveFailedRef.current = false;
            setCareerStats(nextCareer);
          } else {
            statsSaveFailedRef.current = true;
            setCareerStats(prevCareer);
            setTableNotice('存储空间不足，酒馆战绩存档未能保存，请检查浏览器存储空间！');
          }
        };

        // Settle player victory/defeat synchronously on elimination so closing during
        // the 1650ms celebration delay never forfeits earned Honey Coins or stats.
        const aliveNow = updatedSeats.filter((s) => !s.eliminated);
        if (updatedSeats[0].eliminated) {
          recordPlayerDefeat();
        } else if (aliveNow.length <= 1) {
          settlePlayerWin();
        }

        // Wait 1.65s then check victory/defeat or deal next round
        scheduleTimeout(() => {
          const alive = updatedSeats.filter((s) => !s.eliminated);
          const playerAlive = !updatedSeats[0].eliminated;

          if (!playerAlive) {
            recordPlayerDefeat();
            setMatchWinnerIdx(alive[0]?.index ?? 1);
            setRewardJustWon(0);
            setPhaseSync('match_over');
            setTableNotice(
              statsSaveFailedRef.current
                ? '× 你糊了一脸甜丝丝的奶油派！（存储空间不足，酒馆战绩未能保存）'
                : '× 你糊了一脸甜丝丝的奶油派！擦干净脸再来复仇吧！'
            );
            return;
          }

          if (alive.length <= 1) {
            // Player is the Last Furry Standing!
            const actualPayout = settlePlayerWin();
            const payoutFailed = !isFreePracticeRef.current && !winSettledRef.current;
            const statsWarn = statsSaveFailedRef.current ? '（存储空间不足，酒馆战绩未能保存）' : '';
            setMatchWinnerIdx(0);
            setPhaseSync('match_over');
            soundEngine.playSecretUnlock();
            triggerBurst('confetti');
            koiRef.current?.victoryShower(0.5, 0.7, 32);
            setTableNotice(
              payoutFailed
                ? '× 账本写入失败，胜利蜜罐币暂未入账，请释放存储空间后重试！'
                : actualPayout > 0
                ? `★ 大获全胜！你是最后的幸存福瑞，赢得 ${actualPayout} 蜜罐币！${statsWarn}`
                : `★ 大获全胜！你是免费体验桌的最终赢家！${statsWarn}`
            );
            return;
          }

          const nextStarter = isHit ? getNextAliveSeat(updatedSeats, loserIdx) : loserIdx;
          startNewRound(
            updatedSeats,
            roundNumberRef.current + 1,
            nextStarter,
            targetRankRef.current
          );
        }, 1650);
      }, 900);
    },
    [pushHistory, scheduleTimeout, setPhaseSync, startNewRound, triggerBurst]
  );

  /** Challenge resolution: flip the previous face-down play and decide who spins roulette */
  const resolveChallenge = useCallback(
    (challengerIdx: number, isForcedShowdown = false) => {
      const play = lastPlayRef.current;
      const currentSeats = seatsRef.current;
      if (!play) return;
      if (phaseRef.current !== 'playing' || play.seatIndex === challengerIdx) return;

      const accusedIdx = play.seatIndex;
      const challenger = currentSeats[challengerIdx];
      const accused = currentSeats[accusedIdx];
      if (!challenger || !accused) return;

      const wasBluff = play.wasBluff;
      const loserIdx = wasBluff ? accusedIdx : challengerIdx;

      soundEngine.playDash();
      koiRef.current?.electricHit(0.5, 0.45, '#f43f5e', 10);
      setIsAutoResolving(false);
      setPhaseSync('revealing');
      setSelectedCardIds([]);
      setChallengeState({
        challengerIdx,
        accusedIdx,
        cards: play.cards,
        wasBluff,
        loserIdx,
      });

      if (challengerIdx === 0 && wasBluff) {
        setStats((prev) => ({ ...prev, bluffsCaught: prev.bluffsCaught + 1 }));
      }

      setSeats((prev) =>
        prev.map((s) => {
          if (s.index === challengerIdx) {
            return {
              ...s,
              showSweatTell: false,
              bubble: isForcedShowdown
                ? '▲ 牌局尾声！直接翻牌摊牌！'
                : '▲ 抓谎！LIAR！翻牌验货！',
              bubbleTone: 'bold',
            };
          }
          if (s.index === accusedIdx) {
            return {
              ...s,
              showSweatTell: false,
              bubble: wasBluff
                ? pickLine(['糟糕…被看穿了！', '哎呀！露馅啦！', '切，算你眼尖…'])
                : pickLine(['哼哼，货真价实！', '真金不怕火炼！', '抓错人咯，准备转轮盘吧！']),
              bubbleTone: wasBluff ? 'panic' : 'win',
            };
          }
          return { ...s, showSweatTell: false };
        })
      );

      if (wasBluff) {
        soundEngine.playSecretUnlock();
        triggerBurst('sparkle');
        setTableNotice(
          `★ 抓谎成功！${accused.shortName} 果然藏了假牌！${accused.shortName} 必须转动奶油派轮盘！`
        );
        pushHistory({
          round: roundNumberRef.current,
          kind: 'challenge_win',
          actorName: challenger.shortName,
          summary: `抓谎${accused.shortName}✓`,
        });
      } else {
        soundEngine.playHurt();
        setTableNotice(
          `× 冤枉好人！${accused.shortName} 出的全是真牌！抓错人的 ${challenger.shortName} 必须转轮盘！`
        );
        pushHistory({
          round: roundNumberRef.current,
          kind: 'challenge_fail',
          actorName: challenger.shortName,
          summary: `误抓${accused.shortName}×`,
        });
      }

      scheduleTimeout(() => {
        triggerRoulette(loserIdx);
      }, 1850);
    },
    [pushHistory, scheduleTimeout, triggerBurst, triggerRoulette]
  );

  /** Commit a face-down play (from Player or AI) */
  const executePlayCards = useCallback(
    (seatIdx: number, cardsToPlay: DeckCard[]) => {
      if (phaseRef.current !== 'playing' || currentTurnRef.current !== seatIdx) return;
      if (cardsToPlay.length < 1 || cardsToPlay.length > 3) return;
      const currentTarget = targetRankRef.current;
      const currentSeats = seatsRef.current;
      const actor = currentSeats[seatIdx];
      if (!actor || actor.eliminated) return;

      const playIds = new Set(cardsToPlay.map((c) => c.id));
      const wasBluff = cardsToPlay.some((c) => !isCardValidForTarget(c, currentTarget));
      const tableCfg = activeTableRef.current;

      // Determine if an AI leaks a bluff tell (sweat drop)
      let showSweatTell = false;
      if (!actor.isPlayer) {
        if (wasBluff) {
          const tellBonus = actor.persona === 'corgi' ? 0.12 : actor.persona === 'wolf' ? -0.1 : 0;
          showSweatTell = Math.random() < Math.max(0, tableCfg.bluffTellChance + tellBonus);
        } else {
          showSweatTell = Math.random() < tableCfg.falseTellChance;
        }
      }

      // Speech bubble banter
      const claimText = `${cardsToPlay.length} 张『${currentTarget}』`;
      let bubbleText = `我扣下 ${claimText}！`;
      if (!actor.isPlayer) {
        if (showSweatTell && tableCfg.id === 'beginner' && wasBluff) {
          bubbleText = pickLine([
            `呃…这 ${claimText} 绝对是真的啦…`,
            `嗯哼！${claimText}，别盯着我看呀…`,
            `我发誓这 ${claimText} 没掺假…`,
          ]);
        } else if (actor.persona === 'fox') {
          bubbleText = pickLine([
            `咯咯，轻轻放下 ${claimText}~`,
            `优雅扣牌：${claimText}，敢不敢信我？`,
            `${claimText}，信狐狸者得永生哦~`,
          ]);
        } else if (actor.persona === 'corgi') {
          bubbleText = pickLine([
            `汪！稳稳出 ${claimText}！`,
            `阿黄诚实打牌，${claimText}！`,
            `嘿咻！扣下 ${claimText}！`,
          ]);
        } else {
          bubbleText = pickLine([
            `冷静落子：${claimText}。`,
            `${claimText}。你要质疑吗？`,
            `无懈可击的 ${claimText}。`,
          ]);
        }
      }

      if (seatIdx !== 0 && lastPlayRef.current?.seatIndex === 0 && lastPlayRef.current.wasBluff) {
        setStats((prev) => ({ ...prev, bluffsSucceeded: prev.bluffsSucceeded + 1 }));
      }

      const nextSeats = currentSeats.map((s) => {
        if (s.index !== seatIdx) {
          return { ...s, showSweatTell: false };
        }
        return {
          ...s,
          hand: s.hand.filter((c) => !playIds.has(c.id)),
          bubble: bubbleText,
          bubbleTone: 'neutral' as const,
          showSweatTell,
        };
      });

      const nextPlay: TablePlay = {
        seatIndex: seatIdx,
        cards: cardsToPlay,
        claimedCount: cardsToPlay.length,
        wasBluff,
      };

      const aliveWithCards = nextSeats.filter((s) => !s.eliminated && s.hand.length > 0);
      const nextTurnIdx = getNextAliveSeatWithCards(nextSeats, seatIdx);
      const isForced =
        aliveWithCards.length === 0 || nextTurnIdx === null || nextTurnIdx === seatIdx;

      soundEngine.playSlash();
      seatsRef.current = nextSeats;
      lastPlayRef.current = nextPlay;
      currentTurnRef.current = isForced ? -1 : nextTurnIdx;
      setSeats(nextSeats);
      setLastPlay(nextPlay);
      setTotalPlayedThisRound((c) => c + cardsToPlay.length);
      setSelectedCardIds([]);
      pushHistory({
        round: roundNumberRef.current,
        kind: 'play',
        actorName: actor.shortName,
        summary: `扣${cardsToPlay.length}张『${currentTarget}』`,
      });

      // Edge-case safety: if nobody has cards left or only the actor itself somehow has cards left
      if (isForced) {
        const autoChallenger = getNextAliveSeat(nextSeats, seatIdx);
        setCurrentTurn(-1);
        setIsAutoResolving(true);
        setTableNotice(
          `${actor.shortName} 扣下了 ${claimText}！全桌已无余牌，立即自动翻牌结算！`
        );
        scheduleTimeout(() => {
          resolveChallenge(autoChallenger, true);
        }, 650);
        return;
      }

      setCurrentTurn(nextTurnIdx);

      const isNextForcedChallenge =
        aliveWithCards.length === 1 && aliveWithCards[0].index === nextTurnIdx;

      if (nextTurnIdx === 0) {
        setTableNotice(
          isNextForcedChallenge
            ? `${actor.shortName} 出完了手牌并宣称 ${claimText}！场上只剩你有牌，必须点击『抓谎！』摊牌！`
            : `${actor.shortName} 扣下了 ${claimText}！轮到你：选择出牌，或按『抓谎！』揭穿 TA！`
        );
      } else {
        const nextSeat = nextSeats[nextTurnIdx];
        setTableNotice(
          isNextForcedChallenge
            ? `${actor.shortName} 出完了手牌！轮到最后持牌的 ${nextSeat.shortName} 强制摊牌…`
            : `${actor.shortName} 扣下了 ${claimText}，轮到 ${nextSeat.shortName} 行动…`
        );
      }
    },
    [pushHistory, resolveChallenge, scheduleTimeout]
  );

  /** AI Turn Decision Effect */
  useEffect(() => {
    if (!open || phase !== 'playing' || isAutoResolving || isPaused) return;
    if (currentTurn === 0) return;

    const seat = seats[currentTurn];
    if (!seat || seat.eliminated || seat.hand.length === 0) return;

    const aliveWithCards = seats.filter((s) => !s.eliminated && s.hand.length > 0);
    const mustChallenge =
      lastPlay !== null &&
      aliveWithCards.length === 1 &&
      aliveWithCards[0].index === currentTurn;

    const thinkMs = mustChallenge ? 950 : 980 + Math.floor(Math.random() * 480);

    const timerId = scheduleTimeout(() => {
      const latestSeats = seatsRef.current;
      const ai = latestSeats[currentTurn];
      const latestPlay = lastPlayRef.current;
      const curTarget = targetRankRef.current;
      const cfg = activeTableRef.current;
      if (!ai || ai.eliminated) return;

      // Forced challenge when all other alive players have 0 cards left
      if (mustChallenge && latestPlay) {
        resolveChallenge(currentTurn, true);
        return;
      }

      // 1. Evaluate whether AI should call LIAR on latestPlay
      if (latestPlay && latestPlay.seatIndex !== currentTurn) {
        const aiValidCards = ai.hand.filter((c) => isCardValidForTarget(c, curTarget));
        const accusedSeat = latestSeats[latestPlay.seatIndex];

        // Total real cards in a 20-card deck for any target = 6 target + 2 jokers = 8
        const knownValidInMyHand = aiValidCards.length;
        const impliedTotalClaimed = totalPlayedRef.current + knownValidInMyHand;

        let callProb = 0.08;

        // Multi-card plays draw heavier suspicion
        if (latestPlay.claimedCount === 2) callProb += 0.12 + cfg.aiSmartness * 0.1;
        if (latestPlay.claimedCount === 3) callProb += 0.28 + cfg.aiSmartness * 0.26;

        // If accused just emptied their hand on a play, higher tension to check!
        if (accusedSeat && accusedSeat.hand.length === 0) {
          callProb += 0.16 + cfg.aiSmartness * 0.14;
        }

        // Card-counting deduction (stronger on veteran & master!)
        if (impliedTotalClaimed > 8) {
          callProb += 0.25 + cfg.aiSmartness * 0.48;
        } else if (impliedTotalClaimed >= 7) {
          callProb += cfg.aiSmartness * 0.22;
        }

        // Persona modifiers
        if (ai.persona === 'wolf') callProb += 0.08;
        if (ai.persona === 'corgi') callProb -= 0.05;

        // Self-preservation when AI has few chambers left
        if (ai.chambersUsed >= 4 && impliedTotalClaimed <= 8) {
          callProb *= 0.72;
        }

        // In beginner mode, cap aggressive calling so player gets fun turns
        if (cfg.id === 'beginner') {
          callProb = Math.min(callProb, 0.48);
        } else {
          callProb = Math.min(callProb, 0.88);
        }

        if (Math.random() < callProb) {
          resolveChallenge(currentTurn, false);
          return;
        }
      }

      // 2. Otherwise AI selects 1..3 cards to play
      const validCards = ai.hand.filter((c) => isCardValidForTarget(c, curTarget));
      const junkCards = ai.hand.filter((c) => !isCardValidForTarget(c, curTarget));

      let chosen: DeckCard[] = [];

      // Strategic bluff probability even when holding valid cards
      const baseVoluntaryBluff =
        cfg.id === 'beginner'
          ? 0.14
          : cfg.id === 'veteran'
            ? 0.28
            : 0.36;
      const personaBluffMod =
        ai.persona === 'fox' ? 0.1 : ai.persona === 'corgi' ? -0.08 : 0.02;
      const voluntaryBluffChance = Math.max(0.05, baseVoluntaryBluff + personaBluffMod);

      if (validCards.length > 0 && (junkCards.length === 0 || Math.random() > voluntaryBluffChance)) {
        // Honest play: play 1 or 2 valid cards (rarely 3 if holding 3+)
        const maxHonest = Math.min(3, validCards.length);
        let count = 1;
        if (maxHonest >= 2 && Math.random() < (cfg.aiSmartness > 0.5 ? 0.45 : 0.35)) {
          count = 2;
        }
        if (maxHonest === 3 && Math.random() < 0.18) {
          count = 3;
        }
        chosen = validCards.slice(0, count);
      } else if (junkCards.length > 0) {
        // Bluff play!
        // Veteran/Master may mix 1 valid + 1 junk or drop 1-2 junk; Beginner drops 1-2 junk
        const mixPlay =
          validCards.length > 0 &&
          cfg.aiSmartness >= 0.6 &&
          Math.random() < 0.38;
        if (mixPlay) {
          chosen = [validCards[0], junkCards[0]];
        } else {
          const maxBluff = Math.min(3, junkCards.length);
          let count = 1;
          if (maxBluff >= 2 && Math.random() < 0.42) count = 2;
          if (maxBluff === 3 && Math.random() < (cfg.id === 'master' ? 0.18 : 0.1)) count = 3;
          chosen = junkCards.slice(0, count);
        }
      } else {
        // Fallback safety
        chosen = ai.hand.slice(0, 1);
      }

      executePlayCards(currentTurn, chosen);
    }, thinkMs);

    return () => {
      cancelManagedTimer(timerId);
    };
  }, [open, phase, isAutoResolving, isPaused, currentTurn, seats, lastPlay, scheduleTimeout, cancelManagedTimer, resolveChallenge, executePlayCards]);

  // Derived player turn flags
  const playerSeat = seats[0];
  const aliveWithCards = useMemo(
    () => seats.filter((s) => !s.eliminated && s.hand.length > 0),
    [seats]
  );
  const isPlayerTurn =
    phase === 'playing' &&
    !isAutoResolving &&
    currentTurn === 0 &&
    Boolean(playerSeat && !playerSeat.eliminated);
  const playerMustChallenge =
    isPlayerTurn &&
    lastPlay !== null &&
    aliveWithCards.length === 1 &&
    aliveWithCards[0].index === 0;
  const canPlayerChallenge = isPlayerTurn && lastPlay !== null && lastPlay.seatIndex !== 0;

  const selectedCards = useMemo(() => {
    if (!playerSeat) return [];
    const idSet = new Set(selectedCardIds);
    return playerSeat.hand.filter((c) => idSet.has(c.id));
  }, [playerSeat, selectedCardIds]);

  const selectedPlayIsBluff = useMemo(() => {
    if (selectedCards.length === 0) return false;
    return selectedCards.some((c) => !isCardValidForTarget(c, targetRank));
  }, [selectedCards, targetRank]);

  const remainingCardsInHands = useMemo(
    () => seats.reduce((sum, s) => sum + (s.eliminated ? 0 : s.hand.length), 0),
    [seats]
  );

  const playerValidCardsCount = useMemo(
    () => (playerSeat ? playerSeat.hand.filter((c) => isCardValidForTarget(c, targetRank)).length : 0),
    [playerSeat, targetRank]
  );

  const overMaxTruthAlert = totalPlayedThisRound + playerValidCardsCount > 8;

  const toggleCardSelection = (cardId: string) => {
    if (!isPlayerTurn || playerMustChallenge) return;
    soundEngine.playClick();
    setSelectedCardIds((prev) => {
      if (prev.includes(cardId)) {
        return prev.filter((id) => id !== cardId);
      }
      if (prev.length >= 3) {
        // Replace oldest selected card for smooth ergonomics
        return [...prev.slice(1), cardId];
      }
      return [...prev, cardId];
    });
  };

  const handlePlayerPlay = () => {
    if (!isPlayerTurn || playerMustChallenge || selectedCards.length === 0) return;
    executePlayCards(0, selectedCards);
  };

  const handlePlayerChallenge = () => {
    if (!canPlayerChallenge) return;
    resolveChallenge(0, playerMustChallenge);
  };

  const performBackToLobby = () => {
    soundEngine.playClick();
    clearAllTimers();
    matchTokenRef.current += 1;
    setConfirmExitTarget(null);
    setCoins(getTownHoneyCoins());
    setPhaseSync('lobby');
    setChallengeState(null);
    setRouletteState(null);
    setIsAutoResolving(false);
    setSelectedCardIds([]);
    setTableHistory([]);
  };

  const handleBackToLobby = () => {
    if (
      phaseRef.current !== 'lobby' &&
      phaseRef.current !== 'match_over' &&
      !isFreePracticeRef.current
    ) {
      soundEngine.playClick();
      setConfirmExitTarget('lobby');
      return;
    }
    performBackToLobby();
  };

  const handleRequestClose = () => {
    soundEngine.playClick();
    if (
      phaseRef.current !== 'lobby' &&
      phaseRef.current !== 'match_over' &&
      !isFreePracticeRef.current
    ) {
      setConfirmExitTarget('close');
      return;
    }
    clearAllTimers();
    matchTokenRef.current += 1;
    onClose();
  };

  const handleConfirmExit = () => {
    const target = confirmExitTarget;
    setConfirmExitTarget(null);
    if (target === 'lobby') {
      performBackToLobby();
    } else if (target === 'close') {
      soundEngine.playClick();
      clearAllTimers();
      matchTokenRef.current += 1;
      onClose();
    }
  };

  if (!open) return null;

  const targetMeta = TARGET_RANK_META[targetRank];
  const lastActor = lastPlay ? seats[lastPlay.seatIndex] : null;

  return (
    <div
      data-px-theme="manor-purified"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#0b0a16]/88 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      role="dialog"
      aria-modal="true"
      aria-label="福瑞骗子酒馆"
    >
      {/* Inline scoped keyframes for roulette spin & card reveals */}
      <style>{`
        @keyframes liarsRouletteSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(1080deg); }
        }
        @keyframes liarsPopIn {
          0% { opacity: 0; transform: scale(0.86) translateY(6px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes liarsCandleGlow {
          0%, 100% { opacity: 0.72; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.06); }
        }
        .liars-roulette-spin {
          animation: liarsRouletteSpin 0.9s cubic-bezier(0.18, 0.82, 0.25, 1) forwards;
        }
        .liars-pop-in {
          animation: liarsPopIn 0.22s ease-out forwards;
        }
        .liars-candle-glow {
          animation: liarsCandleGlow 2.4s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .liars-roulette-spin,
          .liars-pop-in,
          .liars-candle-glow {
            animation: none !important;
          }
        }
      `}</style>

      {/* Main Dark-Wood Candlelit Tavern Frame */}
      <div
        ref={modalRef}
        tabIndex={-1}
        data-esc-substate={confirmExitTarget !== null || showRules ? 'true' : undefined}
        className="px-modal relative w-full max-w-5xl h-[min(96dvh,780px)] sm:h-[min(95dvh,760px)] max-h-full bg-gradient-to-b from-[#23120b] via-[#1a0d08] to-[#120805] text-amber-50 outline-none [@media(max-height:480px)]:!h-full"
      >
        {/* Flickering ambient warm candlelight radial */}
        <div
          className="pointer-events-none absolute inset-0 liars-candle-glow"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(251, 191, 36, 0.16) 0%, rgba(217, 119, 6, 0.06) 44%, transparent 72%)',
          }}
        />

        {/* Particle Canvas Layer */}
        <TavernParticleLayer burstSignal={burstSignal} />
        <KoiParticleOverlay ref={koiRef} />

        {/* Single-Line Header Bar */}
        <div className="px-modal-head relative z-20 flex-nowrap items-center justify-between gap-1 px-2.5 py-1.5 sm:gap-2 sm:px-4 [@media(min-height:381px)_and_(max-height:480px)]:py-0.5 [@media(max-height:380px)]:!py-0 [[data-px-fullscreen=true]_&]:px-5 [[data-px-fullscreen=true]_&]:py-2">
          <div className="flex items-center gap-2 min-w-0">
            <PixelArcadeCartridgeIcon id="liarsBar" size={24} className="!h-6 !w-6 shrink-0 sm:!h-8 sm:!w-8" />
            <div className="min-w-0 flex items-center gap-2 flex-nowrap">
              <h2 className="text-sm sm:text-base font-black tracking-wide text-[var(--px-head-fg)] truncate">
                福瑞骗子酒馆
              </h2>
              <span className="px-badge hidden sm:inline-flex text-[10px] shrink-0 whitespace-nowrap">
                LIAR&apos;S DECK
              </span>
              {phase !== 'lobby' && (
                <span className="px-plate hidden md:inline-flex text-[11px] shrink-0 whitespace-nowrap">
                  {activeTable.title}
                  {isFreePractice ? ' · 免费练习' : ''}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0 flex-nowrap">
            {/* Honey Coin Wallet */}
            <div
              className={`px-plate items-center gap-1.5 text-sm text-amber-300 whitespace-nowrap ${
                phase !== 'lobby' ? 'hidden sm:inline-flex' : 'inline-flex'
              }`}
            >
              <PixelUiIcon name="honey" size={14} />
              <span className="text-sm font-black tabular-nums">{coins}</span>
            </div>

            {/* Rules Toggle */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setShowRules((v) => !v);
              }}
              aria-label="查看牌桌规则"
              aria-pressed={showRules}
              className={`px-btn px-btn-icon [@media(max-height:380px)]:!h-6 [@media(max-height:380px)]:!w-6 [@media(max-height:380px)]:!min-h-0 ${showRules ? 'px-btn-accent' : ''}`}
              title="查看牌桌规则"
            >
              <HelpCircle className="w-4 h-4 [@media(max-height:380px)]:w-3.5 [@media(max-height:380px)]:h-3.5" />
            </button>

            {phase !== 'lobby' && (
              <button
                type="button"
                onClick={handleBackToLobby}
                className="px-btn text-xs whitespace-nowrap max-sm:!px-1.5 max-sm:text-[11px] [@media(max-height:380px)]:!h-6 [@media(max-height:380px)]:!min-h-0 [@media(max-height:380px)]:!py-0"
                title="返回大厅选桌"
              >
                大厅
              </button>
            )}

            <button
              type="button"
              onClick={handleRequestClose}
              className="px-close [@media(max-height:380px)]:!h-6 [@media(max-height:380px)]:!w-6 [@media(max-height:380px)]:!min-h-0"
              aria-label="关闭酒馆"
              title="关闭 (Esc)"
            >
              <X className="w-4 h-4 [@media(max-height:380px)]:w-3.5 [@media(max-height:380px)]:h-3.5" />
            </button>
          </div>
        </div>

        {/* Paid Mid-Match Exit Confirmation Bar */}
        {confirmExitTarget !== null && (
          <div
            role="alert"
            className="relative z-30 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#33130e] border-b-2 border-amber-400/80 text-xs text-amber-50 liars-pop-in"
          >
            <div className="flex items-center gap-2 min-w-0">
              <PixelUiIcon name="warning" size={16} className="shrink-0" />
              <span className="font-bold leading-snug">
                对局进行中，现在退出将直接放弃已缴纳的{' '}
                <span className="text-amber-300 tabular-nums">
                  {entryCostPaidRef.current > 0 ? entryCostPaidRef.current : activeTable.entryFee}
                </span>{' '}
                蜜罐币入场费，确定要退出吗？
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                ref={continueBtnRef}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setConfirmExitTarget(null);
                }}
                className="px-btn px-btn-accent text-xs whitespace-nowrap"
              >
                继续对局
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="px-btn text-xs whitespace-nowrap border-rose-400/70 bg-rose-950/80 text-rose-100 hover:bg-rose-900/90"
              >
                {confirmExitTarget === 'lobby' ? '确认放弃并返回' : '确认放弃并关闭'}
              </button>
            </div>
          </div>
        )}

        {/* Collapsible Quick Rules Drawer */}
        {showRules && (
          <div className="relative z-20 px-4 py-2.5 bg-[#24130b] border-b-2 border-[var(--px-ink)] text-xs text-amber-100/90 grid grid-cols-1 sm:grid-cols-3 gap-2 liars-pop-in">
            <div className="px-card bg-[#180c07] p-2">
              <div className="flex items-center gap-1 font-bold text-amber-300 mb-1">
                <PixelUiIcon name="star" size={12} />
                <span>20张牌 &amp; 目标牌</span>
              </div>
              <p className="leading-relaxed text-amber-100/80">
                牌堆共 20 张：6张A、6张K、6张Q 与 2张 <span className="text-fuchsia-300 font-bold">Joker 王牌</span>（可通配任意目标牌）。每轮随机指定 A/K/Q 为目标牌，每人发 5 张。
              </p>
            </div>
            <div className="px-card bg-[#180c07] p-2">
              <div className="flex items-center gap-1 font-bold text-amber-300 mb-1">
                <PixelUiIcon name="sparkle" size={12} />
                <span>扣牌吹牛 vs 抓谎</span>
              </div>
              <p className="leading-relaxed text-amber-100/80">
                轮到你时，可扣下 1~3 张牌并宣称全是目标牌（允许说谎！）；也可直接喊 <span className="text-rose-300 font-bold">▲ 抓谎！(LIAR!)</span> 翻验上家的牌。抓对则上家受罚，抓错则自己受罚！
              </p>
            </div>
            <div className="px-card bg-[#180c07] p-2">
              <div className="flex items-center gap-1 font-bold text-amber-300 mb-1">
                <PixelUiIcon name="warning" size={12} />
                <span>6格奶油派轮盘</span>
              </div>
              <p className="leading-relaxed text-amber-100/80">
                输掉对质者转动专属 6 格玩具奶油轮盘（空弹推进 1/6→6/6，命中率逐步攀升！）。空弹惊险过关并重发新局；中弹糊一脸奶油淘汰，最后幸存者独揽大奖！
              </p>
            </div>
          </div>
        )}

        {/* Body Content */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto">
          {phase === 'lobby' ? (
            /* ========================= TAVERN LOBBY ========================= */
            <div className="p-2.5 sm:p-3 flex flex-col gap-2.5 [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)]:gap-1.5 [[data-px-fullscreen=true]_&]:mx-auto [[data-px-fullscreen=true]_&]:max-w-6xl [[data-px-fullscreen=true]_&]:p-5 [[data-px-fullscreen=true]_&]:gap-4">
              {/* Atmospheric Hero Banner */}
              <div className="px-card relative overflow-hidden bg-gradient-to-r from-[#2e170d] via-[#3d1e10] to-[#2a140b] p-2.5 sm:p-3 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 [[data-px-fullscreen=true]_&]:p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 [@media(max-height:480px)_and_(min-width:480px)]:flex-row [@media(max-height:480px)]:items-center [@media(max-height:480px)]:gap-2">
                  <div className="flex items-start gap-3 [@media(max-height:480px)]:min-w-0 [@media(max-height:480px)]:items-center [@media(max-height:480px)]:gap-2">
                    <div className="flex items-center gap-2 shrink-0 mt-0.5 [@media(max-height:480px)]:mt-0">
                      <PixelArcadeCartridgeIcon id="liarsBar" size={32} className="[@media(max-height:480px)]:!h-6 [@media(max-height:480px)]:!w-6" />
                      <PixelCandle className="shrink-0 [@media(max-height:480px)]:hidden" />
                    </div>
                    <div className="min-w-0">
                      <div className="px-badge inline-flex items-center gap-1.5 text-[11px] mb-1.5 [@media(max-height:480px)]:hidden">
                        <Flame className="w-3.5 h-3.5 text-orange-400" />
                        烛光微醺 · 桌游心理战
                      </div>
                      <h3 className="text-lg sm:text-xl font-black text-amber-50 [@media(max-height:480px)]:truncate [@media(max-height:480px)]:text-sm">
                        欢迎入座，{character.nickname || '小镇旅人'}！今晚想挑战哪一桌？
                      </h3>
                      <p className="text-xs sm:text-sm text-amber-200/80 mt-1 [@media(max-height:480px)]:hidden">
                        与 <span className="text-orange-300 font-bold">白狐·玲珑</span>、
                        <span className="text-yellow-300 font-bold">柯基·阿黄</span>、
                        <span className="text-sky-300 font-bold">灰狼·凛风</span> 同桌斗智斗勇，看穿虚实，赢走满罐蜜罐币！
                      </p>
                    </div>
                  </div>

                  {/* Persistent career + session mini scoreboard */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 bg-[#1a0d08] border-2 border-amber-700/80 px-3.5 py-2.5 [@media(max-height:480px)_and_(min-width:480px)]:flex-row [@media(max-height:480px)]:items-center [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1">
                    <div className="text-[11px] text-amber-300/80 font-semibold [@media(max-height:480px)]:text-[10px]">
                      酒馆战绩{careerStats.matchesPlayed > 0 ? ` · ${careerStats.matchesPlayed} 局` : ''}
                    </div>
                    <div className="flex items-center gap-3 text-xs font-bold [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:text-[11px]">
                      <span
                        className="inline-flex items-center gap-1 text-amber-200"
                        title={`本场胜 ${sessionWins} 局 · 生涯总胜 ${careerStats.wins} 局`}
                      >
                        <PixelUiIcon name="trophy" size={13} />
                        <span>胜 {careerStats.wins} 局</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 ${
                          sessionProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                        title={careerStats.bestProfit > 0 ? `单局最高净赚 +${careerStats.bestProfit}` : undefined}
                      >
                        <span>{sessionProfit >= 0 ? `+${sessionProfit}` : sessionProfit}</span>
                        <PixelUiIcon name="honey" size={12} />
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Fallback Free Practice Banner if coins < 10 (hoisted above 3-table grid for short/narrow screens) */}
              {coins < 10 && (
                <div className="border-2 border-amber-600/70 bg-[#2a1508] px-2.5 py-1.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 flex flex-col min-[480px]:flex-row items-center justify-between gap-1.5">
                  <div className="inline-flex items-center gap-1.5 text-[11px] [@media(max-height:480px)]:text-[10px] text-amber-200">
                    <PixelUiIcon name="coin" size={14} className="shrink-0" />
                    <span>钱包暂时少于 10 蜜罐币？可以去小镇钓鱼/种田赚取蜜罐币，或先体验一局老板赞助的免费练习桌！</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      handleStartMatch('beginner', true);
                    }}
                    className="px-btn px-btn-accent shrink-0 text-[11px] [@media(max-height:480px)]:!min-h-[24px] [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:text-[10px]"
                  >
                    <PixelUiIcon name="play" size={12} />
                    <span>开启免费练习桌（0 蜜罐币）</span>
                  </button>
                </div>
              )}

              {/* 3 Progressive Difficulty Tables */}
              <div className="grid grid-cols-1 min-[520px]:grid-cols-3 gap-2.5 md:gap-3 [@media(max-height:480px)]:gap-1.5">
                {TABLES.map((table) => {
                  const canAfford = coins >= table.entryFee;
                  const netProfit = table.winReward - table.entryFee;

                  return (
                    <div
                      key={table.id}
                      className="group relative flex flex-col justify-between border-2 p-3 transition-all duration-200 hover:-translate-y-1 [@media(max-height:480px)]:p-2"
                      style={{
                        background: `linear-gradient(160deg, ${table.accentFrom} 0%, ${table.accentTo} 100%)`,
                        borderColor: table.borderColor,
                        boxShadow: '4px 4px 0 rgba(10, 6, 4, 0.72)',
                      }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2 [@media(max-height:480px)]:mb-1">
                          <span
                            className="px-2 py-0.5 text-[10px] font-black tracking-wide bg-black/50 border-2"
                            style={{ borderColor: table.borderColor, color: '#fef3c7' }}
                          >
                            {table.badge}
                          </span>
                          <span className="text-xs tracking-widest text-amber-300">
                            {'★'.repeat(table.stars)}
                            <span className="opacity-30">{'★'.repeat(3 - table.stars)}</span>
                          </span>
                        </div>

                        <h4 className="text-lg font-black text-amber-50 [@media(max-height:480px)]:text-sm">{table.title}</h4>
                        <p className="text-[11px] font-semibold text-amber-300/80 mb-2.5 [@media(max-height:480px)]:hidden">
                          {table.subtitle}
                        </p>

                        <p className="text-xs text-amber-100/85 leading-snug min-h-[42px] [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:line-clamp-2 [@media(max-height:480px)]:text-[10.5px]">
                          {table.description}
                        </p>

                        {/* Entry & Reward Pills */}
                        <div className="mt-2.5 grid grid-cols-2 gap-2 bg-black/45 border-2 border-white/15 p-2 [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-1">
                          <div>
                            <div className="text-[10px] text-amber-200/65">入场盲注</div>
                            <div className="inline-flex items-center gap-1 text-sm font-black text-amber-200 mt-0.5 [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:text-xs">
                              <span>{table.entryFee}</span>
                              <PixelUiIcon name="honey" size={12} />
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-amber-200/65">夺冠奖励</div>
                            <div className="inline-flex items-center gap-1 text-sm font-black text-emerald-300 mt-0.5 [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:text-xs">
                              <span>{table.winReward}</span>
                              <PixelUiIcon name="honey" size={12} />
                              <span className="hidden md:inline text-[10px] font-bold text-emerald-400/80 ml-0.5">
                                (净+{netProfit})
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => {
                          soundEngine.playClick();
                          handleStartMatch(table.id, false);
                        }}
                        className={`mt-3 w-full py-2 px-3 font-black text-sm border-2 transition cursor-pointer flex items-center justify-center gap-1.5 [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-xs ${
                          canAfford
                            ? 'bg-gradient-to-b from-amber-300 to-amber-500 hover:from-amber-200 hover:to-amber-400 text-[#281308] border-[#593318] shadow-[0_3px_0_#593318] active:translate-y-0.5'
                            : 'bg-stone-800 text-stone-400 border-stone-700 cursor-not-allowed'
                        }`}
                      >
                        {canAfford ? (
                          <>
                            <span>入座开局</span>
                            <span className="inline-flex items-center gap-0.5 text-xs opacity-85">
                              <span>(-{table.entryFee}</span>
                              <PixelUiIcon name="honey" size={11} />
                              <span>)</span>
                            </span>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <span>
                              <span className="hidden md:inline">蜜罐币</span>不足（需 {table.entryFee}
                            </span>
                            <PixelUiIcon name="honey" size={11} />
                            <span>）</span>
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Rival Cast Showcase */}
              <div className="border-2 border-amber-900/80 bg-[#1a0d08] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200/80 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[11px]">
                <span className="font-bold text-amber-300">常驻酒馆牌友：</span>
                <div className="flex flex-wrap items-center gap-4 [@media(max-height:480px)]:gap-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <StorySpeakerPortrait speakerId="xueyin" speakerName="白狐·玲珑" size="xs" tone="amber" />
                    <span><b>白狐·玲珑</b>（爱耍小心机）</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <StorySpeakerPortrait speakerId="wangcai" speakerName="柯基·阿黄" size="xs" tone="amber" />
                    <span><b>柯基·阿黄</b>（憨厚爱脸红）</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <StorySpeakerPortrait speakerId="huijue" speakerName="灰狼·凛风" size="xs" tone="amber" />
                    <span><b>灰狼·凛风</b>（冷静善抓谎）</span>
                  </span>
                </div>
              </div>
            </div>
          ) : (
            /* ========================= ACTIVE TAVERN TABLE ========================= */
            <div className="p-2 [@media(min-height:381px)_and_(max-height:480px)]:p-1 [@media(min-height:381px)_and_(max-height:480px)]:gap-1 [@media(max-height:380px)]:p-0.5 [@media(max-height:380px)]:gap-0.5 [[data-px-fullscreen=true]_&]:lg:p-3.5 flex flex-col gap-1.5 [[data-px-fullscreen=true]_&]:lg:gap-2.5 min-h-full">
              {/* Top Seat: Corgi (seat 2) on wide desktop; compact 3-seat rival strip below lg so entire table fits above the fold! */}
              <div className="hidden lg:flex justify-center shrink-0">
                {seats[2] && (
                  <RivalSeatPanel
                    seat={seats[2]}
                    isTurn={phase === 'playing' && currentTurn === 2}
                    isAccused={lastPlay?.seatIndex === 2}
                    isRouletteTarget={phase === 'roulette' && rouletteState?.targetSeatIdx === 2}
                    position="top"
                  />
                )}
              </div>

              {/* Compact 3-rival single row below lg (bubbles embed cleanly inside each card — zero seat overlap!) */}
              <div className="grid lg:hidden grid-cols-3 gap-1.5 [@media(max-height:380px)]:gap-1 shrink-0">
                {[1, 2, 3].map((idx) =>
                  seats[idx] ? (
                    <RivalSeatPanel
                      key={idx}
                      seat={seats[idx]}
                      isTurn={phase === 'playing' && currentTurn === idx}
                      isAccused={lastPlay?.seatIndex === idx}
                      isRouletteTarget={phase === 'roulette' && rouletteState?.targetSeatIdx === idx}
                      position={idx === 1 ? 'left' : idx === 3 ? 'right' : 'top'}
                      compact
                    />
                  ) : null
                )}
              </div>

              {/* Middle Row: Left Seat (Fox, seat 1) + Center Felt Table + Right Seat (Wolf, seat 3) */}
              <div className="grid grid-cols-1 lg:grid-cols-[184px_1fr_184px] [[data-px-fullscreen=true]_&]:lg:grid-cols-[204px_1fr_204px] items-center gap-2 [[data-px-fullscreen=true]_&]:gap-4 flex-1 min-h-0">
                {/* Left Seat (Desktop left) */}
                <div className="hidden lg:flex justify-center">
                  {seats[1] && (
                    <RivalSeatPanel
                      seat={seats[1]}
                      isTurn={phase === 'playing' && currentTurn === 1}
                      isAccused={lastPlay?.seatIndex === 1}
                      isRouletteTarget={phase === 'roulette' && rouletteState?.targetSeatIdx === 1}
                      position="left"
                    />
                  )}
                </div>

                {/* CENTER CANDLELIT FELT TABLE */}
                <div className="relative overflow-hidden border-[4px] [@media(max-height:480px)]:border-2 border-[#6b3c1e] bg-gradient-to-b from-[#173f2d] via-[#123324] to-[#0d241a] p-1.5 sm:p-2 [@media(min-height:381px)_and_(max-height:480px)]:p-1 [@media(max-height:380px)]:p-0.5 [[data-px-fullscreen=true]_&]:lg:p-3.5 w-full h-full min-h-[112px] sm:min-h-[144px] [@media(max-height:480px)]:min-h-0 flex flex-col items-center justify-between gap-1 [@media(max-height:480px)]:gap-0.5 shadow-[inset_0_0_0_2px_#2a170b,4px_4px_0_rgba(0,0,0,0.65)]">
                  {/* Decorative Inner Gold Trim */}
                  <div className="pointer-events-none absolute inset-1.5 [@media(max-height:480px)]:inset-0.5 border-2 border-amber-400/25" />

                  {/* Corner Candles */}
                  <PixelCandle className="hidden sm:block [@media(max-height:480px)]:!hidden pointer-events-none absolute top-1 left-1.5 scale-75 opacity-85" />
                  <PixelCandle className="hidden sm:block [@media(max-height:480px)]:!hidden pointer-events-none absolute top-1 right-1.5 scale-75 opacity-85" />

                  {/* Top Plaque: Round + Remaining Cards Cue + Target Card + Pot */}
                  <div className="relative z-10 shrink-0 w-full flex flex-wrap items-center justify-between gap-1 sm:gap-1.5 px-1.5 sm:px-5 [@media(max-height:480px)]:px-1 [@media(max-height:380px)]:py-0">
                    <div
                      className={`px-plate inline-flex items-center gap-1.5 text-[11px] [@media(max-height:380px)]:!py-0 [@media(max-height:380px)]:text-[10px] tabular-nums whitespace-nowrap ${
                        overMaxTruthAlert ? 'text-rose-200 border-rose-400/70' : 'text-amber-200'
                      }`}
                      title="本轮20张牌中含6张目标牌+2张王牌（真牌上限8张）"
                    >
                      <span>第 {roundNumber} 轮</span>
                      <span className="opacity-50">·</span>
                      <span>已出 {totalPlayedThisRound}</span>
                      <span className="opacity-50">/</span>
                      <span className="text-sky-200 font-extrabold">余牌 {remainingCardsInHands}</span>
                      {overMaxTruthAlert && (
                        <span className="bg-rose-700/90 px-1 py-0 text-[10px] font-black text-white">
                          超真牌上限!
                        </span>
                      )}
                    </div>

                    {/* Prominent Target Rank Banner */}
                    <div
                      className="flex items-center gap-1.5 px-2.5 py-0.5 [@media(max-height:380px)]:px-1.5 [@media(max-height:380px)]:py-0 border-2 shadow-[3px_3px_0_rgba(0,0,0,0.65)] shrink-0"
                      style={{
                        background: targetMeta.bg,
                        borderColor: targetMeta.border,
                      }}
                    >
                      <PixelUiIcon name={targetMeta.icon} size={15} />
                      <div className="leading-tight">
                        <div className="text-[10px] uppercase tracking-wider text-amber-200/80 font-bold leading-none [@media(max-height:480px)]:hidden">
                          本轮目标牌
                        </div>
                        <div
                          className="text-xs sm:text-sm font-black leading-tight"
                          style={{ color: targetMeta.color }}
                        >
                          {targetMeta.title}
                        </div>
                      </div>
                    </div>

                    <div className="px-plate inline-flex items-center gap-1 text-[11px] [@media(max-height:380px)]:!py-0 [@media(max-height:380px)]:text-[10px] text-emerald-300 whitespace-nowrap">
                      <PixelUiIcon name="trophy" size={12} />
                      <span>奖池 {isFreePractice ? '0' : activeTable.winReward}</span>
                      <PixelUiIcon name="honey" size={11} />
                    </div>
                  </div>

                  {/* Center Stage: Round Intro / Table Pile / Reveal / Roulette / Match Over */}
                  <div className="relative z-10 min-h-0 flex-1 w-full flex flex-col items-center justify-center py-0.5 [@media(max-height:380px)]:py-0">
                    {phase === 'round_intro' && (
                      <div className="flex flex-col items-center gap-1.5 liars-pop-in">
                        <div className="flex h-10 w-10 items-center justify-center border-2 border-[#1c1018] bg-[#381c10] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                          <PixelUiIcon
                            name={targetMeta.icon}
                            size={24}
                          />
                        </div>
                        <div className="text-base sm:text-lg font-black text-amber-200">
                          第 {roundNumber} 轮 · {targetMeta.title}
                        </div>
                        <div className="text-xs text-amber-100/80">
                          洗牌发牌中… 2张 ★ Joker 王牌可当作任意目标牌！
                        </div>
                      </div>
                    )}

                    {phase === 'playing' && (
                      <div className="flex flex-col [@media(max-height:380px)]:flex-row items-center gap-2 [@media(max-height:380px)]:gap-1.5">
                        {lastPlay && lastActor ? (
                          <>
                            <div className="text-xs [@media(max-height:380px)]:text-[10.5px] font-bold text-amber-200 bg-[#0b1b14] px-3 py-0.5 [@media(max-height:380px)]:px-2 border-2 border-amber-500/50">
                              {lastActor.shortName} 扣下了{' '}
                              <span className="text-amber-300 font-black">
                                {lastPlay.claimedCount} 张『{targetRank}』
                              </span>
                            </div>
                            <div className="flex items-center justify-center gap-2 [@media(max-height:380px)]:gap-1 liars-pop-in">
                              {lastPlay.cards.map((c) => (
                                <TavernPlayingCard key={c.id} faceDown size="md" />
                              ))}
                            </div>
                          </>
                        ) : (
                          <div className="flex flex-col [@media(max-height:380px)]:flex-row items-center gap-1 [@media(max-height:380px)]:gap-1.5 text-amber-200/75">
                            <div className="w-13 h-18 [@media(min-height:381px)_and_(max-height:480px)]:w-10 [@media(min-height:381px)_and_(max-height:480px)]:h-12 [@media(max-height:380px)]:w-7 [@media(max-height:380px)]:h-9 border-2 border-dashed border-amber-400/45 flex items-center justify-center bg-black/25">
                              <PixelUiIcon name="sparkle" size={20} className="[@media(max-height:380px)]:!h-3.5 [@media(max-height:380px)]:!w-3.5" />
                            </div>
                            <span className="text-xs [@media(max-height:480px)]:text-[10px] font-semibold">
                              牌桌空置，等待先手扣牌…
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {phase === 'revealing' && challengeState && (
                      <div className="flex flex-col items-center gap-2.5 py-1 liars-pop-in">
                        <div
                          className={`relative z-10 inline-flex items-center gap-1.5 px-3 py-0.5 text-xs sm:text-sm font-black border-2 shadow-[3px_3px_0_rgba(0,0,0,0.65)] ${
                            challengeState.wasBluff
                              ? 'bg-emerald-700 border-emerald-300 text-white'
                              : 'bg-rose-700 border-rose-300 text-white'
                          }`}
                        >
                          <PixelUiIcon name={challengeState.wasBluff ? 'check' : 'warning'} size={14} />
                          <span>
                            {challengeState.wasBluff
                              ? `抓谎成功！${seats[challengeState.accusedIdx]?.shortName} 在吹牛！`
                              : `居然全是真牌！${seats[challengeState.challengerIdx]?.shortName} 冤枉好人！`}
                          </span>
                        </div>
                        <div className="flex items-center justify-center gap-2">
                          {challengeState.cards.map((card) => {
                            const valid = isCardValidForTarget(card, targetRank);
                            return (
                              <TavernPlayingCard
                                key={card.id}
                                card={card}
                                targetRank={targetRank}
                                revealStatus={valid ? 'valid' : 'bluff'}
                                size="md"
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {phase === 'roulette' && rouletteState && (
                      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 liars-pop-in">
                        <CreamPieRouletteWheel
                          chambersUsed={rouletteState.chamberBefore}
                          spinning={rouletteState.spinning}
                          hit={rouletteState.hit}
                        />
                        <div className="text-center sm:text-left max-w-[240px]">
                          <div className="inline-flex items-center gap-1 text-xs font-bold text-amber-300/90">
                            <PixelUiIcon name="warning" size={12} />
                            <span>6格奶油派安全轮盘</span>
                          </div>
                          <div className="text-base sm:text-lg font-black text-amber-50 mt-0.5">
                            {seats[rouletteState.targetSeatIdx]?.shortName}
                          </div>
                          <div
                            className={`mt-1 text-xs sm:text-sm font-black px-2.5 py-0.5 inline-flex items-center gap-1 border-2 ${
                              rouletteState.spinning
                                ? 'bg-amber-950 border-amber-400 text-amber-200'
                                : rouletteState.hit
                                  ? 'bg-rose-700 border-rose-300 text-white'
                                  : 'bg-emerald-700 border-emerald-300 text-emerald-50'
                            }`}
                          >
                            {rouletteState.spinning ? (
                              <span>轮盘飞转中……咔哒咔哒！</span>
                            ) : rouletteState.hit ? (
                              <>
                                <PixelUiIcon name="skull" size={13} />
                                <span>砰！糊了一脸奶油派，淘汰！</span>
                              </>
                            ) : (
                              <>
                                <PixelUiIcon name="check" size={13} />
                                <span>空弹！惊险逃过一劫！</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {phase === 'match_over' && (
                      <div
                        ref={matchOverOverlayRef}
                        className="flex flex-col items-center text-center gap-2 liars-pop-in px-2"
                      >
                        <div className="flex items-center gap-2 text-lg sm:text-xl font-black">
                          {matchWinnerIdx === 0 ? (
                            <>
                              <span className="flex h-10 w-10 items-center justify-center border-2 border-[#1c1018] bg-[#36200b] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                                <PixelUiIcon name="trophy" size={24} />
                              </span>
                              <span className="text-amber-200">酒馆大赢家！</span>
                            </>
                          ) : (
                            <>
                              <span className="flex h-10 w-10 items-center justify-center border-2 border-[#1c1018] bg-[#3a1220] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                                <PixelUiIcon name="skull" size={24} />
                              </span>
                              <span className="text-rose-200">满脸奶油遗憾出局</span>
                            </>
                          )}
                        </div>

                        {matchWinnerIdx === 0 && rewardJustWon > 0 && (
                          <div className="px-3 py-0.5 bg-amber-950 border-2 border-amber-300 text-amber-200 text-sm font-black flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            <span>已获得 +{rewardJustWon}</span>
                            <PixelUiIcon name="honey" size={12} />
                            <span>蜜罐币！</span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-amber-100/85">
                          <span className="px-plate">
                            存活 {stats.roundsPlayed} 轮
                          </span>
                          <span className="px-plate">
                            成功抓谎 {stats.bluffsCaught} 次
                          </span>
                          <span className="px-plate">
                            轮盘逃生 {stats.luckyDodges} 次
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-2 mt-0.5">
                          <button
                            ref={matchOverCtaRef}
                            type="button"
                            disabled={!isFreePractice && coins < activeTable.entryFee}
                            onClick={() => {
                              soundEngine.playClick();
                              handleStartMatch(activeTable.id, isFreePractice);
                            }}
                            className={`px-3.5 py-1.5 font-black text-xs sm:text-sm border-2 flex items-center gap-1.5 cursor-pointer transition ${
                              isFreePractice || coins >= activeTable.entryFee
                                ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#281308] border-[#593318] shadow-[0_3px_0_#593318] hover:brightness-105'
                                : 'bg-stone-800 text-stone-400 border-stone-700 cursor-not-allowed'
                            }`}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span className="inline-flex items-center gap-0.5">
                              <span>再来一局</span>
                              {isFreePractice ? (
                                <span>(免费)</span>
                              ) : (
                                <>
                                  <span>(-{activeTable.entryFee}</span>
                                  <PixelUiIcon name="honey" size={11} />
                                  <span>)</span>
                                </>
                              )}
                            </span>
                          </button>

                          <button
                            ref={matchOverLobbyBtnRef}
                            type="button"
                            onClick={handleBackToLobby}
                            className="px-btn text-xs sm:text-sm"
                          >
                            切换牌桌
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Bottom Live Tavern Narration Strip */}
                  <div className="relative z-10 shrink-0 w-full bg-[#0a1912] border-2 border-amber-500/40 px-2.5 py-1 [@media(max-height:480px)]:px-1.5 [@media(min-height:381px)_and_(max-height:480px)]:py-0.5 [@media(max-height:380px)]:!py-0 text-center text-[11px] [@media(max-height:480px)]:text-[10px] font-semibold leading-snug [@media(max-height:480px)]:leading-tight [@media(max-height:480px)]:truncate text-amber-100">
                    {tableNotice}
                  </div>
                </div>

                {/* Right Seat: Wolf (seat 3) on desktop */}
                <div className="hidden lg:flex justify-center">
                  {seats[3] && (
                    <RivalSeatPanel
                      seat={seats[3]}
                      isTurn={phase === 'playing' && currentTurn === 3}
                      isAccused={lastPlay?.seatIndex === 3}
                      isRouletteTarget={phase === 'roulette' && rouletteState?.targetSeatIdx === 3}
                      position="right"
                    />
                  )}
                </div>
              </div>

              {/* Compact Recent Table History Strip (Last 5 Actions) + Remaining Cards Cue */}
              <div
                className="shrink-0 flex items-center justify-between gap-2 border-2 border-amber-900/80 bg-[#180c07] px-2.5 py-1 text-[10px] sm:text-[11px] [@media(max-height:480px)]:hidden [[data-px-fullscreen=true]_&]:lg:px-3.5 [[data-px-fullscreen=true]_&]:lg:py-1.5"
                aria-label="本局出牌与质疑记录"
              >
                <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                  <span className="inline-flex items-center gap-1 font-extrabold text-amber-300 shrink-0 whitespace-nowrap">
                    <History className="w-3.5 h-3.5 shrink-0" />
                    <span>出牌记录</span>
                  </span>
                  {tableHistory.length === 0 ? (
                    <span className="text-amber-200/55 italic whitespace-nowrap">
                      等待本局首次扣牌或质疑…
                    </span>
                  ) : (
                    <div className="flex items-center gap-1 flex-nowrap min-w-0 overflow-hidden">
                      {tableHistory.map((item, idx) => {
                        const chipTone =
                          item.kind === 'challenge_win'
                            ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-200'
                            : item.kind === 'challenge_fail'
                              ? 'border-rose-400/70 bg-rose-950/90 text-rose-200'
                              : item.kind === 'roulette_hit'
                                ? 'border-rose-500/80 bg-[#3c0f19] text-rose-100'
                                : item.kind === 'roulette_safe'
                                  ? 'border-sky-400/60 bg-sky-950/80 text-sky-200'
                                  : idx === 0
                                    ? 'border-amber-400/75 bg-[#331b0e] text-amber-100'
                                    : 'border-amber-900/70 bg-[#23120b] text-amber-200/85';
                        return (
                          <span
                            key={item.id}
                            className={`${idx >= 2 ? 'hidden lg:inline-flex' : 'inline-flex'} items-center gap-1 border px-1.5 py-0.5 font-bold whitespace-nowrap shrink-0 ${chipTone}`}
                          >
                            <span className="opacity-65 text-[10px]">R{item.round}</span>
                            <span>{item.actorName}</span>
                            <span className="opacity-95">{item.summary}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="hidden md:flex items-center gap-1.5 shrink-0 whitespace-nowrap tabular-nums">
                  <span className="border border-sky-500/40 bg-sky-950/70 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                    在手余牌 {remainingCardsInHands} 张
                  </span>
                  <span
                    className={`border px-1.5 py-0.5 text-[10px] font-bold ${
                      overMaxTruthAlert
                        ? 'border-rose-400/80 bg-rose-950/90 text-rose-200'
                        : 'border-emerald-500/40 bg-emerald-950/70 text-emerald-200'
                    }`}
                    title="20张牌堆中目标牌6张 + Joker 2张 = 共8张真牌"
                  >
                    手持真牌 {playerValidCardsCount}/8
                  </span>
                </div>
              </div>

              {/* ========================= PLAYER HAND & CONTROLS ========================= */}
              {playerSeat && (
                <div
                  className={`relative shrink-0 border-2 px-2 py-1 sm:px-2.5 sm:py-1.5 [@media(max-height:480px)]:px-1.5 [@media(min-height:381px)_and_(max-height:480px)]:py-1 [@media(max-height:380px)]:py-0.5 [[data-px-fullscreen=true]_&]:lg:px-4 [[data-px-fullscreen=true]_&]:lg:py-2.5 transition-all duration-200 ${
                    isPlayerTurn
                      ? 'border-amber-400 bg-gradient-to-b from-[#341c10] to-[#221109] shadow-[4px_4px_0_rgba(0,0,0,0.65)]'
                      : 'border-amber-900/80 bg-[#1e100a]'
                  }`}
                >
                  {/* Player Header Row */}
                  <div className="flex flex-wrap [@media(max-height:380px)]:flex-nowrap items-center justify-between gap-1 sm:gap-2 mb-0.5 sm:mb-1 [@media(min-height:381px)_and_(max-height:480px)]:mb-0.5 [@media(max-height:380px)]:mb-0 [[data-px-fullscreen=true]_&]:lg:mb-2">
                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                      <StorySpeakerPortrait
                        speakerId={resolvePlayerPortraitSpeakerId(character.species)}
                        speakerName={playerSeat.shortName}
                        size="xs"
                        tone="amber"
                        className="!h-6 !w-6 sm:!h-10 sm:!w-10 [@media(max-height:480px)]:!h-5 [@media(max-height:480px)]:!w-5"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                          <span className="text-xs sm:text-sm font-black text-amber-100 whitespace-nowrap shrink-0">
                            {playerSeat.shortName}（你）
                          </span>
                          {isPlayerTurn && (
                            <span className="px-1.5 sm:px-2 py-0.5 border border-[#281308] bg-amber-400 text-[#281308] text-[10px] font-black whitespace-nowrap shrink-0">
                              轮到你行动！
                            </span>
                          )}
                          {playerSeat.hand.length === 0 && !playerSeat.eliminated && phase === 'playing' && (
                            <span className="px-2 py-0.5 bg-emerald-950 border border-emerald-400/60 text-emerald-300 text-[10px] font-bold whitespace-nowrap shrink-0">
                              ✦ 手牌已出完（本轮安全）
                            </span>
                          )}
                          {playerMustChallenge ? (
                            <span className="hidden [@media(max-height:380px)]:inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-300 truncate min-w-0">
                              <PixelUiIcon name="warning" size={10} />
                              <span className="truncate">请直接抓谎！</span>
                            </span>
                          ) : isPlayerTurn && selectedCards.length > 0 ? (
                            <span
                              className={`hidden [@media(max-height:380px)]:inline-block text-[10px] font-bold truncate min-w-0 ${
                                selectedPlayIsBluff ? 'text-orange-300' : 'text-emerald-300'
                              }`}
                            >
                              {selectedPlayIsBluff
                                ? `◆ 选${selectedCards.length}张(含虚牌)`
                                : `✓ 选${selectedCards.length}张(真牌)`}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Player's 6-Chamber Roulette Status */}
                    <div className="flex items-center gap-2 text-[11px] sm:text-xs shrink-0">
                      {playerSeat.bubble && (
                        <span className="hidden sm:inline-block px-2 py-0.5 bg-amber-950 border border-amber-500/60 text-amber-200 font-semibold">
                          {playerSeat.bubble}
                        </span>
                      )}
                      <div className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-0.5 bg-[#120905] border-2 border-amber-700/70 whitespace-nowrap shrink-0">
                        <span className="text-amber-300 font-bold whitespace-nowrap">
                          你的轮盘 {playerSeat.chambersUsed}/6
                        </span>
                        <div className="flex items-center gap-0.5">
                          {Array.from({ length: 6 }).map((_, i) => (
                            <span
                              key={i}
                              className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full px-keep-circle ${
                                i < playerSeat.chambersUsed ? 'bg-rose-400' : 'bg-stone-700'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Player Cards + Action Buttons */}
                  <div className="flex flex-col sm:flex-row [@media(max-height:480px)_and_(min-width:480px)]:flex-row items-center justify-between gap-1.5 sm:gap-2 [@media(max-height:480px)]:gap-1 [[data-px-fullscreen=true]_&]:lg:gap-3">
                    {/* Hand Cards (single horizontal row on 640px+ so 5th card never wraps & clips CTA buttons!) */}
                    <div className="flex items-end justify-center flex-wrap sm:flex-nowrap [@media(max-height:480px)_and_(min-width:480px)]:flex-nowrap gap-1 sm:gap-1.5 min-h-[68px] sm:min-h-[82px] [@media(min-height:381px)_and_(max-height:480px)]:min-h-[52px] [@media(max-height:380px)]:min-h-[46px] [[data-px-fullscreen=true]_&]:lg:min-h-[112px] pt-0.5 sm:pt-1 [@media(max-height:480px)]:pt-0">
                      {playerSeat.hand.length > 0 ? (
                        playerSeat.hand.map((card) => (
                          <TavernPlayingCard
                            key={card.id}
                            card={card}
                            targetRank={targetRank}
                            showHint={activeTable.id === 'beginner'}
                            selected={selectedCardIds.includes(card.id)}
                            disabled={!isPlayerTurn || playerMustChallenge}
                            size="lg"
                            onClick={() => toggleCardSelection(card.id)}
                          />
                        ))
                      ) : (
                        <div className="text-xs text-amber-200/70 italic py-4 [@media(max-height:480px)]:py-1">
                          {playerSeat.eliminated
                            ? '× 你已被奶油派淘汰出局…'
                            : '✦ 你已清空手牌，静候其他牌友对决！'}
                        </div>
                      )}
                    </div>

                    {/* Action Controls */}
                    <div className="w-full sm:w-[244px] md:w-[280px] [@media(max-height:480px)_and_(min-width:480px)]:w-[168px] flex flex-col gap-1 [@media(max-height:380px)]:gap-0.5 shrink-0">
                      {/* Hint for selected cards (inline in header at <=380px so selecting adds 0px height) */}
                      <div className="text-[11px] [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:leading-tight text-center min-h-[16px] [@media(max-height:480px)]:min-h-0 [@media(max-height:380px)]:hidden">
                        {playerMustChallenge ? (
                          <span className="inline-flex items-center gap-1 text-rose-300 font-bold">
                            <PixelUiIcon name="warning" size={12} />
                            <span>其他幸存者已出完牌，请直接点击『抓谎！』摊牌！</span>
                          </span>
                        ) : isPlayerTurn && selectedCards.length > 0 ? (
                          selectedPlayIsBluff ? (
                            <span className="text-orange-300 font-bold">
                              ◆ 已选 {selectedCards.length} 张（含虚牌 — 正在吹牛宣称全是『{targetRank}』！）
                            </span>
                          ) : (
                            <span className="text-emerald-300 font-bold">
                              ✓ 已选 {selectedCards.length} 张（100% 诚实真牌『{targetRank}』！）
                            </span>
                          )
                        ) : isPlayerTurn ? (
                          <span className="text-amber-200/75">
                            点击<span className="sm:hidden">上方</span>
                            <span className="hidden sm:inline">左侧</span> 1~3 张手牌扣牌出牌，或质疑上家
                          </span>
                        ) : (
                          <span className="text-amber-200/60">
                            等待其他福瑞牌友行动…
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-col sm:gap-1 [@media(max-height:480px)_and_(min-width:480px)]:flex [@media(max-height:480px)_and_(min-width:480px)]:flex-col [@media(min-height:381px)_and_(max-height:480px)]:gap-1 [@media(max-height:380px)]:gap-0.5">
                        {/* Play Face-down Button */}
                        <button
                          type="button"
                          disabled={!isPlayerTurn || playerMustChallenge || selectedCards.length === 0}
                          onClick={handlePlayerPlay}
                          className={`w-full py-1.5 [@media(min-height:381px)_and_(max-height:480px)]:py-1 [@media(min-height:381px)_and_(max-height:480px)]:text-[11px] [@media(max-height:380px)]:py-0.5 [@media(max-height:380px)]:text-[10.5px] [@media(max-height:380px)]:leading-tight [[data-px-fullscreen=true]_&]:lg:py-2 px-2 sm:px-2.5 font-black text-xs border-2 transition flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap ${
                            isPlayerTurn && !playerMustChallenge && selectedCards.length > 0
                              ? 'bg-gradient-to-b from-amber-300 to-amber-500 hover:from-amber-200 hover:to-amber-400 text-[#281308] border-[#593318] shadow-[0_3px_0_#593318] active:translate-y-0.5 cursor-pointer'
                              : 'bg-stone-800 text-stone-400 border-stone-700 cursor-not-allowed'
                          }`}
                        >
                          <PixelUiIcon name="play" size={13} />
                          <span className="truncate sm:hidden">
                            扣牌出牌 ({targetRank})
                          </span>
                          <span className="hidden truncate sm:inline">
                            扣牌出牌（宣称全是『{targetRank}』）
                          </span>
                        </button>

                        {/* Call LIAR Button */}
                        <button
                          type="button"
                          disabled={!canPlayerChallenge}
                          onClick={handlePlayerChallenge}
                          className={`w-full py-1.5 [@media(min-height:381px)_and_(max-height:480px)]:py-1 [@media(min-height:381px)_and_(max-height:480px)]:text-[11px] [@media(max-height:380px)]:py-0.5 [@media(max-height:380px)]:text-[10.5px] [@media(max-height:380px)]:leading-tight [[data-px-fullscreen=true]_&]:lg:py-2 px-2 sm:px-2.5 font-black text-xs border-2 transition flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap ${
                            canPlayerChallenge
                              ? `bg-gradient-to-b from-rose-500 to-red-700 hover:from-rose-400 hover:to-red-600 text-white border-rose-300/80 shadow-[0_3px_0_#4c0519] active:translate-y-0.5 cursor-pointer ${
                                  playerMustChallenge ? 'ring-2 ring-rose-300' : ''
                                }`
                              : 'bg-stone-900 text-stone-500 border-stone-800 cursor-not-allowed'
                          }`}
                        >
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate sm:hidden">抓谎！(LIAR!)</span>
                          <span className="hidden truncate sm:inline">
                            抓谎！(LIAR!)
                            {lastActor && canPlayerChallenge ? ` · ${lastActor.shortName}` : ''}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Subtle Footer */}
        <div className="relative z-10 hidden shrink-0 px-4 py-1 border-t border-amber-900/50 bg-[#140a06] sm:flex items-center justify-between text-[11px] text-amber-300/65 [@media(max-height:480px)]:!hidden">
          <span className="flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5 text-amber-400/80" />
            <span>福瑞骗子酒馆 · 趣味软弹奶油派版（无暴力，纯欢脱）</span>
          </span>
          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">按 ESC 可随时离开酒馆</span>
        </div>
      </div>
    </div>
  );
}
