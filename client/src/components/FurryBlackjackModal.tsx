import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  HelpCircle,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { type CharacterConfig } from '../lib/character';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { StorySpeakerPortrait, resolvePlayerPortraitSpeakerId } from './PixelPortrait';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';

// ============================================================================
// 1. Types & Constants
// ============================================================================

export interface FurryBlackjackModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

type Suit = '♠' | '♥' | '♣' | '♦';
type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

interface PlayingCard {
  uid: string;
  suit: Suit;
  rank: Rank;
  isRed: boolean;
}

type GamePhase = 'betting' | 'player_turn' | 'dealer_turn' | 'settled';

type OutcomeKind =
  | 'blackjack'
  | 'win'
  | 'dealer_bust'
  | 'push'
  | 'bust'
  | 'lose'
  | 'dealer_blackjack';

type DealerMood =
  | 'welcome'
  | 'dealing'
  | 'thinking'
  | 'impressed'
  | 'sweating'
  | 'happy'
  | 'blackjack'
  | 'sympathy';

interface HandEval {
  total: number;
  lowTotal: number;
  soft: boolean;
  isBlackjack: boolean;
  isBust: boolean;
}

interface BlackjackPersistentStats {
  currentStreak: number;
  bestStreak: number;
  handsWon: number;
  handsPlayed: number;
  blackjacks: number;
  allTimeNetProfit: number;
}

interface RoundOutcome {
  kind: OutcomeKind;
  icon: PixelUiIconName;
  title: string;
  subtitle: string;
  netDelta: number;
  payout: number;
  isPractice: boolean;
}

const STORAGE_KEY = 'dongdong_blackjack_best_v1';
const DECK_COUNT = 6;
const FULL_SHOE_SIZE = DECK_COUNT * 52; // 312 cards
const RESHUFFLE_THRESHOLD = 45;

const STAKE_OPTIONS: readonly { amount: number; label: string; tag: string }[] = [
  { amount: 0, label: '免费练习局', tag: '0 蜜罐币' },
  { amount: 10, label: '茶点小注', tag: '10 蜜罐币' },
  { amount: 25, label: '雅座中注', tag: '25 蜜罐币' },
  { amount: 50, label: '掌柜大注', tag: '50 蜜罐币' },
];

const SUITS: readonly Suit[] = ['♠', '♥', '♣', '♦'];
const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const DEFAULT_STATS: BlackjackPersistentStats = {
  currentStreak: 0,
  bestStreak: 0,
  handsWon: 0,
  handsPlayed: 0,
  blackjacks: 0,
  allTimeNetProfit: 0,
};

// ============================================================================
// 2. Shoe, Card Evaluation & Storage Helpers
// ============================================================================

let cardSerialCounter = 0;

function createShuffledShoe(): PlayingCard[] {
  const shoe: PlayingCard[] = [];
  for (let d = 0; d < DECK_COUNT; d++) {
    for (const suit of SUITS) {
      const isRed = suit === '♥' || suit === '♦';
      for (const rank of RANKS) {
        cardSerialCounter += 1;
        shoe.push({
          uid: `c-${d}-${suit}-${rank}-${cardSerialCounter}`,
          suit,
          rank,
          isRed,
        });
      }
    }
  }
  // Fisher-Yates shuffle
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = shoe[i];
    shoe[i] = shoe[j];
    shoe[j] = tmp;
  }
  return shoe;
}

function getCardBaseValue(rank: Rank): number {
  if (rank === 'A') return 1;
  if (rank === 'J' || rank === 'Q' || rank === 'K') return 10;
  return parseInt(rank, 10);
}

function evaluateHand(cards: readonly PlayingCard[]): HandEval {
  let lowTotal = 0;
  let aceCount = 0;
  for (const card of cards) {
    if (card.rank === 'A') {
      aceCount += 1;
      lowTotal += 1;
    } else {
      lowTotal += getCardBaseValue(card.rank);
    }
  }
  let total = lowTotal;
  let soft = false;
  if (aceCount > 0 && lowTotal + 10 <= 21) {
    total = lowTotal + 10;
    soft = true;
  }
  return {
    total,
    lowTotal,
    soft,
    isBlackjack: cards.length === 2 && total === 21,
    isBust: total > 21,
  };
}

function formatHandScore(evalResult: HandEval, cardCount: number): string {
  if (cardCount === 0) return '—';
  if (evalResult.isBlackjack) return '21 ★ BJ';
  if (evalResult.isBust) return `爆牌 ${evalResult.total}`;
  if (evalResult.soft && evalResult.total < 21) {
    return `${evalResult.lowTotal} / ${evalResult.total}`;
  }
  return `${evalResult.total}`;
}

function formatDealerHiddenScore(upCard: PlayingCard | undefined): string {
  if (!upCard) return '—';
  if (upCard.rank === 'A') return '1 / 11 + ?';
  return `${getCardBaseValue(upCard.rank)} + ?`;
}

function loadStats(): BlackjackPersistentStats {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_STATS };
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_STATS };
    }
    const obj = parsed as Record<string, unknown>;
    const getOwn = (key: string) =>
      Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
    const toNonNeg = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
    const toInt = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : 0;
    return {
      currentStreak: toNonNeg(getOwn('currentStreak')),
      bestStreak: toNonNeg(getOwn('bestStreak')),
      handsWon: toNonNeg(getOwn('handsWon')),
      handsPlayed: toNonNeg(getOwn('handsPlayed')),
      blackjacks: toNonNeg(getOwn('blackjacks')),
      allTimeNetProfit: toInt(getOwn('allTimeNetProfit')),
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

function saveStats(stats: BlackjackPersistentStats): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    return true;
  } catch {
    // Ignore restricted storage
    return false;
  }
}

function pickLine(lines: readonly string[]): string {
  return lines[Math.floor(Math.random() * lines.length)];
}

// ============================================================================
// 3. Adorable Dealer Reactions (狐狸荷官阿东)
// ============================================================================

const DEALER_LINES = {
  welcome: [
    `欢迎光临${EDITION.isPureGame ? '福瑞茶馆' : '东东茶馆'}！选好注码，阿东这就给你切牌～`,
    '热茶刚沏好，毛茸茸牌桌已就位！要来一局 21 点吗？',
    '不管带没带蜜罐币，都可以选免费练习局找找手感哦！',
  ],
  reshuffle: [
    '牌靴余牌不足 45 张啦！阿东唰唰洗好全新 6 副牌，好运重新开始！',
    '耳尖一抖——全新 6 副牌靴洗牌完成，茶馆好运加满！',
  ],
  dealNormal: [
    '发牌完毕！尾巴轻轻一甩，这手牌你要加牌还是稳稳停牌呢？',
    '两张好牌落桌！仔细看看我的明牌再做决定哦～',
    '牌局开始！茶香袅袅，祝你离 21 点刚刚好！',
  ],
  dealPractice: [
    '免费练习局开打！零风险练牌技，阿东也会认真发牌的！',
    '轻松练习局～试试算软牌和双倍下注的手感吧！',
  ],
  playerHitSafe: [
    '漂亮地补到一张安全牌！还要继续冒险吗？',
    '嗯哼～稳稳接住！阿东的耳朵都竖起来看你下一手啦。',
    '手气不错嘛，离 21 点又近了一步！',
  ],
  playerHit21: [
    '哇哦！刚好凑齐 21 点！阿东压力山大，赶紧看看我的暗牌！',
    '精准 21 点！看阿东能不能顶住这波攻势～',
  ],
  playerDouble: [
    '哇！气势十足的双倍下注！只能再补一张，成败在此一举！',
    '豪气冲天！阿东把筹码堆叠好，送上这关键一张牌！',
  ],
  playerStand: [
    '稳健停牌！接下来轮到阿东翻开底牌，17 点前必须补牌哦～',
    '收到！阿东亮出暗牌，看看茶馆的幸运女神偏向谁！',
  ],
  playerBlackjack: [
    '天哪！！天生 21 点 BLACKJACK！金色大奖 1.5 倍净赚奉上，太欧啦！',
    '两张直出 21 点！阿东尾巴都摇成螺旋桨啦，恭喜喜提黄金大捷！',
  ],
  dealerBlackjack: [
    '哎呀不好意思～阿东恰好翻出天生 21 点，这局先收茶钱啦！',
    '阿东手气突然爆棚出了 Blackjack！喝口热茶，下局赢回来！',
  ],
  playerBust: [
    '哎呀超过 21 点爆牌啦！别灰心，摸摸头再来一把～',
    '贪心了一小步结果爆牌咯，茶馆里胜败乃常事，下局稳住！',
  ],
  dealerBust: [
    '呜哇！阿东补过头爆牌啦！恭喜你稳稳收走蜜罐币！',
    '阿东手抖补爆了！尾巴垂下来了，快把奖励拿走吧～',
  ],
  playerWin: [
    '点数压制！你赢啦，阿东心服口服地奉上蜂蜜筹码！',
    '好精准的判断！这手牌打得真漂亮，恭喜获胜！',
  ],
  dealerWin: [
    '险胜一点点！阿东的茶馆守擂成功，再来挑战一次吧？',
    '这局阿东点数略高一筹～调整好心态，下一把翻盘！',
  ],
  push: [
    '竟然完全平局！原注完整退还，咱们势均力敌呀～',
    '默契十足的平手！筹码原封不动还给你，继续切磋！',
  ],
} as const;

// ============================================================================
// 4. Pixel Art Sub-Components (Zero shadowBlur, Crisp SVG & Borders)
// ============================================================================

function FoxDealerAvatar({ mood }: { mood: DealerMood }) {
  const eyeStyle = (() => {
    switch (mood) {
      case 'happy':
      case 'blackjack':
        return 'arc';
      case 'sweating':
        return 'wide';
      case 'sympathy':
        return 'soft';
      default:
        return 'normal';
    }
  })();

  const mouthPath = (() => {
    switch (mood) {
      case 'blackjack':
      case 'happy':
        return 'M19 25 Q24 29 29 25';
      case 'sweating':
        return 'M21 26 Q24 24 27 26';
      case 'impressed':
        return 'M22 25 A2 2 0 1 0 26 25 A2 2 0 1 0 22 25';
      case 'sympathy':
        return 'M20 26 Q24 25 28 26';
      default:
        return 'M20 25 Q24 27.5 28 25';
    }
  })();

  return (
    <div className="relative shrink-0 w-16 h-16 bg-gradient-to-b from-[#1f4d3b] to-[#113125] border-2 border-[#f59e0b] flex items-center justify-center overflow-hidden">
      <svg viewBox="0 0 48 48" className="w-15 h-15" aria-hidden="true">
        {/* Emerald tea-house vest shoulders */}
        <rect x="10" y="34" width="28" height="14" rx="4" fill="#065f46" />
        <rect x="19" y="34" width="10" height="14" fill="#fef3c7" />
        {/* Golden bow-tie */}
        <polygon points="24,37 18,34 18,40" fill="#f59e0b" />
        <polygon points="24,37 30,34 30,40" fill="#f59e0b" />
        <circle cx="24" cy="37" r="1.8" fill="#fef08a" />

        {/* Fox ears */}
        <polygon points="10,19 14,5 21,15" fill="#ea580c" />
        <polygon points="12.5,17 14.5,8.5 18.8,15" fill="#fff7ed" />
        <polygon points="38,19 34,5 27,15" fill="#ea580c" />
        <polygon points="35.5,17 33.5,8.5 29.2,15" fill="#fff7ed" />

        {/* Dealer emerald visor hat */}
        <rect x="15" y="10" width="18" height="4" rx="1.5" fill="#10b981" />
        <rect x="13" y="13" width="22" height="2.5" rx="1" fill="#059669" />
        <rect x="21" y="11" width="6" height="2" fill="#fde047" />

        {/* Fox head */}
        <rect x="11" y="14" width="26" height="19" rx="8" fill="#ea580c" />
        {/* Fluffy white cheeks & muzzle */}
        <path d="M11 24 Q17 20 24 23 Q31 20 37 24 L37 28 Q37 33 24 33 Q11 33 11 28 Z" fill="#fff7ed" />

        {/* Eyes */}
        {eyeStyle === 'arc' ? (
          <>
            <path d="M16 21 Q18.5 18 21 21" fill="none" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M27 21 Q29.5 18 32 21" fill="none" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
          </>
        ) : eyeStyle === 'wide' ? (
          <>
            <circle cx="18.5" cy="20.5" r="2.7" fill="#ffffff" stroke="#1e293b" strokeWidth="1.2" />
            <circle cx="18.5" cy="20.5" r="1.3" fill="#1e293b" />
            <circle cx="29.5" cy="20.5" r="2.7" fill="#ffffff" stroke="#1e293b" strokeWidth="1.2" />
            <circle cx="29.5" cy="20.5" r="1.3" fill="#1e293b" />
            {/* Sweat drop */}
            <path d="M35 16 Q37 19 35 21 Q33 19 35 16 Z" fill="#38bdf8" />
          </>
        ) : (
          <>
            <circle cx="18.5" cy="20.5" r="2" fill="#1e293b" />
            <circle cx="17.8" cy="19.8" r="0.7" fill="#ffffff" />
            <circle cx="29.5" cy="20.5" r="2" fill="#1e293b" />
            <circle cx="28.8" cy="19.8" r="0.7" fill="#ffffff" />
          </>
        )}

        {/* Blush */}
        <ellipse cx="15" cy="24" rx="2" ry="1.1" fill="#fb7185" opacity="0.55" />
        <ellipse cx="33" cy="24" rx="2" ry="1.1" fill="#fb7185" opacity="0.55" />

        {/* Nose & mouth */}
        <polygon points="22.5,23 25.5,23 24,24.8" fill="#1e293b" />
        <path d={mouthPath} fill="none" stroke="#7c2d12" strokeWidth="1.6" strokeLinecap="round" />

        {/* Sparkle on Blackjack */}
        {mood === 'blackjack' && (
          <>
            <circle cx="7" cy="9" r="2" fill="#fde047" />
            <circle cx="41" cy="10" r="1.8" fill="#fde047" />
          </>
        )}
      </svg>
      <span className="absolute bottom-0.5 right-0.5 text-[10px] font-bold px-1 bg-[#451a03] text-[#fde047] border border-[#f59e0b]/70 leading-tight">
        荷官
      </span>
    </div>
  );
}

function PixelPlayingCard({
  card,
  hidden = false,
  index,
  highlightGold = false,
  handSize = 2,
}: {
  card: PlayingCard;
  hidden?: boolean;
  index: number;
  highlightGold?: boolean;
  handSize?: number;
}) {
  const overlapClass =
    index === 0
      ? ''
      : handSize >= 5
        ? '-ml-9 sm:-ml-4'
        : handSize === 4
          ? '-ml-7 sm:-ml-3'
          : '-ml-3 sm:-ml-2';

  if (hidden) {
    return (
      <div
        className={`${overlapClass} relative w-[74px] h-[106px] sm:w-[82px] sm:h-[116px] [@media(max-height:480px)]:w-[50px] [@media(max-height:480px)]:h-[66px] border-2 border-[#fde047] bg-[#7c1d26] p-1 [@media(max-height:480px)]:p-0.5 select-none shrink-0 transition-transform duration-200 hover:-translate-y-0.5`}
        style={{ zIndex: index + 1 }}
        aria-label="暗牌"
      >
        <div className="w-full h-full border border-[#f59e0b]/80 bg-[#5c121a] relative overflow-hidden flex items-center justify-center">
          {/* Golden diamond pixel lattice */}
          <svg viewBox="0 0 64 96" className="absolute inset-0 w-full h-full opacity-45" aria-hidden="true">
            <pattern id="furryCardLattice" width="12" height="12" patternUnits="userSpaceOnUse">
              <path d="M6 0 L12 6 L6 12 L0 6 Z" fill="none" stroke="#fbbf24" strokeWidth="1" />
            </pattern>
            <rect width="64" height="96" fill="url(#furryCardLattice)" />
          </svg>
          {/* Central golden furry paw medallion */}
          <div className="relative z-10 w-10 h-10 [@media(max-height:480px)]:w-7 [@media(max-height:480px)]:h-7 rounded-full px-keep-circle bg-[#451a03]/95 border-2 border-[#fbbf24] flex items-center justify-center">
            <svg viewBox="0 0 32 32" className="w-6 h-6 [@media(max-height:480px)]:w-4 [@media(max-height:480px)]:h-4" aria-hidden="true">
              {/* Cute pixel paw */}
              <ellipse cx="16" cy="19.5" rx="5.5" ry="4.5" fill="#fde047" />
              <circle cx="9.5" cy="13.5" r="2.3" fill="#fde047" />
              <circle cx="13.8" cy="10.5" r="2.3" fill="#fde047" />
              <circle cx="18.2" cy="10.5" r="2.3" fill="#fde047" />
              <circle cx="22.5" cy="13.5" r="2.3" fill="#fde047" />
            </svg>
          </div>
          <span className="absolute top-1 left-1.5 [@media(max-height:480px)]:top-0.5 [@media(max-height:480px)]:left-1 text-[10px] [@media(max-height:480px)]:text-[10px] text-[#fde047] font-bold">✦</span>
          <span className="absolute bottom-1 right-1.5 [@media(max-height:480px)]:bottom-0.5 [@media(max-height:480px)]:right-1 text-[10px] [@media(max-height:480px)]:text-[10px] text-[#fde047] font-bold">✦</span>
        </div>
      </div>
    );
  }

  const inkColor = card.isRed ? 'text-[#dc2626]' : 'text-[#1e293b]';
  const subtleTint = card.isRed ? 'border-[#fecaca]' : 'border-[#cbd5e1]';
  const courtBadge =
    card.rank === 'K' ? (
      <PixelUiIcon name="crown" size={11} />
    ) : card.rank === 'Q' ? (
      <PixelUiIcon name="spring" size={11} />
    ) : card.rank === 'J' ? (
      <PixelUiIcon name="sword" size={11} />
    ) : card.rank === 'A' ? (
      '✦'
    ) : null;

  return (
    <div
      className={`${overlapClass} relative w-[74px] h-[106px] sm:w-[82px] sm:h-[116px] [@media(max-height:480px)]:w-[50px] [@media(max-height:480px)]:h-[66px] border-2 ${
        highlightGold ? 'border-[#fbbf24] ring-2 ring-[#fde047]/60' : 'border-[#d6c5a3]'
      } bg-[#fffdf7] p-1 [@media(max-height:480px)]:p-0.5 select-none shrink-0 transition-transform duration-200 hover:-translate-y-1`}
      style={{
        zIndex: index + 1,
        boxShadow: '2px 3px 0px rgba(7, 24, 18, 0.55)',
      }}
    >
      <div className={`w-full h-full border ${subtleTint} relative flex flex-col justify-between p-1 [@media(max-height:480px)]:p-0.5`}>
        {/* Top-left rank & suit */}
        <div className={`flex flex-col items-center leading-none self-start ${inkColor}`}>
          <span className="text-sm sm:text-[15px] [@media(max-height:480px)]:text-[11px] font-black tracking-tight">{card.rank}</span>
          <span className="text-xs [@media(max-height:480px)]:text-[10px] leading-none mt-0.5 [@media(max-height:480px)]:mt-0">{card.suit}</span>
        </div>

        {/* Center crisp emblem */}
        <div className={`absolute inset-0 flex flex-col items-center justify-center pointer-events-none ${inkColor}`}>
          {courtBadge && (
            <span className="text-[11px] [@media(max-height:480px)]:hidden leading-none mb-0.5 opacity-90">{courtBadge}</span>
          )}
          <span className={`${card.rank === 'A' ? 'text-3xl [@media(max-height:480px)]:text-xl' : 'text-2xl [@media(max-height:480px)]:text-lg'} leading-none`}>
            {card.suit}
          </span>
          {(card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') && (
            <span className="text-[10px] [@media(max-height:480px)]:text-[10px] font-black tracking-wider mt-0.5 [@media(max-height:480px)]:mt-0 opacity-75">
              {card.rank === 'K' ? 'KING' : card.rank === 'Q' ? 'QUEEN' : 'JACK'}
            </span>
          )}
        </div>

        {/* Bottom-right mirrored rank & suit */}
        <div className={`flex flex-col items-center leading-none self-end rotate-180 ${inkColor}`}>
          <span className="text-sm sm:text-[15px] [@media(max-height:480px)]:text-[11px] font-black tracking-tight">{card.rank}</span>
          <span className="text-xs [@media(max-height:480px)]:text-[10px] leading-none mt-0.5 [@media(max-height:480px)]:mt-0">{card.suit}</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. Main Modal Component
// ============================================================================

export function FurryBlackjackModal({ open, character, onClose }: FurryBlackjackModalProps) {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const confirmExitRef = useRef<HTMLDivElement | null>(null);
  const continueBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const wasConfirmExitOpenRef = useRef<boolean>(false);
  const dealBtnRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const backdropDownRef = useRef<boolean>(false);
  const shoeRef = useRef<PlayingCard[]>(createShuffledShoe());
  const timersRef = useRef<number[]>([]);
  const reshuffleTimerRef = useRef<number | null>(null);
  const pendingDealerActionRef = useRef<(() => void) | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const lastDealTsRef = useRef<number>(0);
  const settledAtRef = useRef<number>(0);
  const actionLockedRef = useRef<boolean>(false);
  const roundRef = useRef<{
    phase: GamePhase;
    activeBet: number;
    playerHand: PlayingCard[];
    dealerHand: PlayingCard[];
    pendingResolution: boolean;
  }>({
    phase: 'betting',
    activeBet: 0,
    playerHand: [],
    dealerHand: [],
    pendingResolution: false,
  });

  const [shoeRemaining, setShoeRemaining] = useState<number>(() => shoeRef.current.length);
  const [reshuffleFlash, setReshuffleFlash] = useState<boolean>(false);

  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [selectedStake, setSelectedStake] = useState<number>(() => {
    const bal = getTownHoneyCoins();
    return bal >= 10 ? 10 : 0;
  });
  const [activeBet, setActiveBet] = useState<number>(0);
  const [isDoubled, setIsDoubled] = useState<boolean>(false);

  const [phase, setPhase] = useState<GamePhase>('betting');
  const [dealerHand, setDealerHand] = useState<PlayingCard[]>([]);
  const [playerHand, setPlayerHand] = useState<PlayingCard[]>([]);
  const [holeRevealed, setHoleRevealed] = useState<boolean>(false);

  const [dealerMood, setDealerMood] = useState<DealerMood>('welcome');
  const [dealerLine, setDealerLine] = useState<string>(() => pickLine(DEALER_LINES.welcome));
  const [outcome, setOutcome] = useState<RoundOutcome | null>(null);

  const [stats, setStats] = useState<BlackjackPersistentStats>(() => loadStats());
  const [sessionNetProfit, setSessionNetProfit] = useState<number>(0);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [confirmExit, setConfirmExit] = useState<boolean>(false);
  const [isEnvPaused, setIsEnvPaused] = useState<boolean>(false);

  const isPaused = isEnvPaused || confirmExit || showRules;
  const isPausedRef = useRef<boolean>(isPaused);
  isPausedRef.current = isPaused;

  const playerDisplayName = character.nickname?.trim() || '小镇访客';

  const clearScheduledTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const clearReshuffleTimer = useCallback(() => {
    if (reshuffleTimerRef.current !== null) {
      window.clearTimeout(reshuffleTimerRef.current);
      reshuffleTimerRef.current = null;
    }
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const scheduleDealerStep = useCallback(
    (fn: () => void, ms: number) => {
      pendingDealerActionRef.current = fn;
      if (isPausedRef.current) return;
      scheduleTimeout(() => {
        if (isPausedRef.current) return;
        if (pendingDealerActionRef.current === fn) {
          pendingDealerActionRef.current = null;
        }
        fn();
      }, ms);
    },
    [scheduleTimeout]
  );

  const flashReshuffleNotice = useCallback(
    (ms: number) => {
      clearReshuffleTimer();
      setReshuffleFlash(true);
      reshuffleTimerRef.current = window.setTimeout(() => {
        reshuffleTimerRef.current = null;
        setReshuffleFlash(false);
      }, ms);
    },
    [clearReshuffleTimer]
  );

  // Credits Blackjack payout at exact table odds with skipArcadeMultiplier: true
  // so arcade bonus multipliers cannot turn wagered Blackjack into a +EV coin printer.
  const creditBlackjackPayout = useCallback(
    (payout: number): { ok: boolean; coinsAfter: number; actualPayout: number } => {
      if (payout <= 0) {
        return { ok: true, coinsAfter: getTownHoneyCoins(), actualPayout: 0 };
      }
      const credit = tryAddTownHoneyCoins(payout, { skipArcadeMultiplier: true });
      return {
        ok: credit.ok,
        coinsAfter: credit.coins,
        actualPayout: credit.ok ? credit.appliedDelta : 0,
      };
    },
    []
  );

  // Deterministically settle any pending/in-flight round when closing or unmounting so
  // wagered coins and winnings are never lost and reopening never softlocks.
  const settlePendingRoundSilently = useCallback(
    (isUnmounting: boolean) => {
      clearScheduledTimers();
      clearReshuffleTimer();
      pendingDealerActionRef.current = null;
      const pending = roundRef.current;
      const shouldSettle =
        pending.phase === 'dealer_turn' ||
        pending.pendingResolution ||
        (isUnmounting && pending.phase === 'player_turn' && pending.activeBet > 0);
      if (!shouldSettle) {
        return;
      }

      const totalWager = pending.activeBet;
      const pHand = [...pending.playerHand];
      const dHand = [...pending.dealerHand];

      // Guard synchronously so each round settles at most once even if close + unmount both fire.
      actionLockedRef.current = false;
      roundRef.current = {
        phase: 'betting',
        activeBet: 0,
        playerHand: [],
        dealerHand: [],
        pendingResolution: false,
      };

      const pEval = evaluateHand(pHand);
      let dEval = evaluateHand(dHand);

      let kind: OutcomeKind;
      if (pEval.isBust) {
        kind = 'bust';
      } else if (pHand.length === 2 && dHand.length === 2 && (pEval.isBlackjack || dEval.isBlackjack)) {
        if (pEval.isBlackjack && dEval.isBlackjack) {
          kind = 'push';
        } else if (pEval.isBlackjack) {
          kind = 'blackjack';
        } else {
          kind = 'dealer_blackjack';
        }
      } else {
        while (dEval.total < 17) {
          if (shoeRef.current.length === 0) {
            shoeRef.current = createShuffledShoe();
          }
          dHand.push(shoeRef.current.pop()!);
          dEval = evaluateHand(dHand);
        }
        if (dEval.isBust) {
          kind = 'dealer_bust';
        } else if (pEval.total > dEval.total) {
          kind = 'win';
        } else if (pEval.total < dEval.total) {
          kind = 'lose';
        } else {
          kind = 'push';
        }
      }

      const isPractice = totalWager === 0;
      let payout = 0;
      let isWin = false;
      let isPush = false;
      let isNaturalBJ = false;

      if (kind === 'blackjack') {
        isWin = true;
        isNaturalBJ = true;
        const profit = isPractice ? 0 : Math.ceil(totalWager * 1.5);
        payout = isPractice ? 0 : totalWager + profit;
      } else if (kind === 'win' || kind === 'dealer_bust') {
        isWin = true;
        payout = isPractice ? 0 : totalWager * 2;
      } else if (kind === 'push') {
        isPush = true;
        payout = isPractice ? 0 : totalWager;
      } else {
        payout = 0;
      }

      const { ok: payoutOk, coinsAfter: updatedCoins, actualPayout } = creditBlackjackPayout(payout);
      const netDelta = isPractice ? 0 : actualPayout - totalWager;

      let nextStats: BlackjackPersistentStats | null = null;
      let statsSaved = true;
      if (payoutOk) {
        const prevStats = loadStats();
        const nextStreak = isWin ? prevStats.currentStreak + 1 : isPush ? prevStats.currentStreak : 0;
        const candidateStats: BlackjackPersistentStats = {
          currentStreak: nextStreak,
          bestStreak: Math.max(prevStats.bestStreak, nextStreak),
          handsWon: prevStats.handsWon + (isWin ? 1 : 0),
          handsPlayed: prevStats.handsPlayed + 1,
          blackjacks: prevStats.blackjacks + (isNaturalBJ ? 1 : 0),
          allTimeNetProfit: prevStats.allTimeNetProfit + netDelta,
        };
        statsSaved = saveStats(candidateStats);
        nextStats = statsSaved ? candidateStats : prevStats;
      }

      if (isUnmounting) {
        return;
      }

      setShoeRemaining(shoeRef.current.length);
      setCoins(updatedCoins);
      if (payoutOk && netDelta !== 0) {
        setSessionNetProfit((prev) => prev + netDelta);
      }
      if (nextStats) {
        setStats(nextStats);
      }
      setActiveBet(0);
      setIsDoubled(false);
      setPhase('betting');
      setConfirmExit(false);
      setDealerHand([]);
      setPlayerHand([]);
      setHoleRevealed(false);
      setOutcome(null);
      if (!payoutOk) {
        setDealerMood('sympathy');
        setDealerLine('哎呀，茶馆账本写入失败，上一局派彩未能保存，请检查浏览器存储空间！');
      } else if (!statsSaved) {
        setDealerMood('sympathy');
        setDealerLine('上一局已结算，但战绩存档写入失败，请检查浏览器存储空间！');
      } else {
        setDealerMood('welcome');
        setDealerLine(pickLine(DEALER_LINES.welcome));
      }
    },
    [clearScheduledTimers, clearReshuffleTimer, creditBlackjackPayout]
  );

  const settlePendingRoundSilentlyRef = useRef(settlePendingRoundSilently);
  settlePendingRoundSilentlyRef.current = settlePendingRoundSilently;

  // Ensure direct unmount (e.g. closing via FurryArcadeHubModal) settles pending rounds cleanly
  useEffect(() => {
    return () => {
      settlePendingRoundSilentlyRef.current(true);
    };
  }, []);

  // Sync wallet balance when modal opens or town coins change elsewhere;
  // if closed mid-resolution (dealer_turn or pending Natural BJ / Double settle),
  // deterministically settle silently and reset table to 'betting' so reopening never softlocks.
  useEffect(() => {
    backdropDownRef.current = false;
    if (!open) {
      setConfirmExit(false);
      settlePendingRoundSilently(false);
      return;
    }
    const freshCoins = getTownHoneyCoins();
    setCoins(freshCoins);
    setSelectedStake((prev) => (prev > freshCoins ? (freshCoins >= 10 ? 10 : 0) : prev));
    setStats(loadStats());

    const handleCoinsChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<number>).detail;
      if (typeof detail === 'number' && Number.isFinite(detail)) {
        setCoins(detail);
      } else {
        setCoins(getTownHoneyCoins());
      }
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key === null || ev.key === STORAGE_KEY) {
        setStats(loadStats());
      }
      if (ev.key === null || ev.key === 'dongdong_lying_flat_v1') {
        const syncedCoins = getTownHoneyCoins();
        setCoins(syncedCoins);
        setSelectedStake((prev) => (prev > syncedCoins ? (syncedCoins >= 10 ? 10 : 0) : prev));
      }
    };
    window.addEventListener('dongdong:coins-changed', handleCoinsChanged);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('dongdong:coins-changed', handleCoinsChanged);
      window.removeEventListener('storage', handleStorage);
      clearScheduledTimers();
      clearReshuffleTimer();
    };
  }, [open, clearScheduledTimers, clearReshuffleTimer, settlePendingRoundSilently]);

  // Track environment pause state (hidden tab, blurred window, or occlusion by another blocking dialog)
  useEffect(() => {
    if (!open || typeof document === 'undefined') {
      setIsEnvPaused(false);
      return;
    }
    let windowBlurred = false;
    const syncEnvPaused = () => {
      const occluded = isElementOccludedByBlockingDialog(modalRef.current);
      setIsEnvPaused(document.hidden || windowBlurred || occluded);
    };
    const handleBlur = () => {
      windowBlurred = true;
      syncEnvPaused();
    };
    const handleFocus = () => {
      windowBlurred = false;
      syncEnvPaused();
    };
    syncEnvPaused();
    document.addEventListener('visibilitychange', syncEnvPaused);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    const unsubDialogs = subscribeVisibleDialogs(syncEnvPaused);
    return () => {
      document.removeEventListener('visibilitychange', syncEnvPaused);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      unsubDialogs();
    };
  }, [open]);

  // Reload persistent stats, wallet coins, and reset any stale in-flight round cleanly on save-slot switch
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      clearScheduledTimers();
      clearReshuffleTimer();
      pendingDealerActionRef.current = null;
      actionLockedRef.current = false;
      roundRef.current = {
        phase: 'betting',
        activeBet: 0,
        playerHand: [],
        dealerHand: [],
        pendingResolution: false,
      };
      shoeRef.current = createShuffledShoe();
      setShoeRemaining(shoeRef.current.length);
      setReshuffleFlash(false);

      const freshCoins = getTownHoneyCoins();
      setCoins(freshCoins);
      setSelectedStake((prev) => (prev > freshCoins ? (freshCoins >= 10 ? 10 : 0) : prev));
      setStats(loadStats());
      setSessionNetProfit(0);
      setActiveBet(0);
      setIsDoubled(false);
      setPhase('betting');
      setConfirmExit(false);
      setDealerHand([]);
      setPlayerHand([]);
      setHoleRevealed(false);
      setOutcome(null);
      setDealerMood('welcome');
      setDealerLine(pickLine(DEALER_LINES.welcome));
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, [clearScheduledTimers, clearReshuffleTimer]);

  // Draw one card from shoe
  const drawCard = useCallback((): PlayingCard => {
    if (shoeRef.current.length === 0) {
      shoeRef.current = createShuffledShoe();
    }
    const card = shoeRef.current.pop()!;
    setShoeRemaining(shoeRef.current.length);
    return card;
  }, []);

  // Settle round, update coins, persistent stats, and dealer reactions
  const settleRound = useCallback(
    (
      kind: OutcomeKind,
      betAmount: number,
      pEval: HandEval,
      dEval: HandEval
    ) => {
      actionLockedRef.current = false;
      pendingDealerActionRef.current = null;
      settledAtRef.current = performance.now();
      roundRef.current = {
        phase: 'settled',
        activeBet: 0,
        playerHand: [],
        dealerHand: [],
        pendingResolution: false,
      };
      setHoleRevealed(true);
      setPhase('settled');
      setConfirmExit(false);

      const isPractice = betAmount === 0;
      let payout = 0;
      let isWin = false;
      let isPush = false;
      let isNaturalBJ = false;

      if (kind === 'blackjack') {
        isWin = true;
        isNaturalBJ = true;
        // Authentic 3:2 payout (1.5x net profit, rounded up to whole Honey Coin in player's favor)
        const profit = isPractice ? 0 : Math.ceil(betAmount * 1.5);
        payout = isPractice ? 0 : betAmount + profit;
      } else if (kind === 'win' || kind === 'dealer_bust') {
        isWin = true;
        payout = isPractice ? 0 : betAmount * 2;
      } else if (kind === 'push') {
        isPush = true;
        payout = isPractice ? 0 : betAmount;
      } else {
        payout = 0;
      }

      const { ok: payoutOk, coinsAfter: updatedCoins, actualPayout } = creditBlackjackPayout(payout);
      const netDelta = isPractice ? 0 : actualPayout - betAmount;
      const signedNetDelta = netDelta >= 0 ? `+${netDelta}` : `${netDelta}`;
      setCoins(updatedCoins);

      let statsSaved = true;
      if (payoutOk) {
        if (netDelta !== 0) {
          setSessionNetProfit((prev) => prev + netDelta);
        }

        // Persist stats to localStorage by merging into fresh storage state
        const prev = loadStats();
        const nextStreak = isWin ? prev.currentStreak + 1 : isPush ? prev.currentStreak : 0;
        const next: BlackjackPersistentStats = {
          currentStreak: nextStreak,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          handsWon: prev.handsWon + (isWin ? 1 : 0),
          handsPlayed: prev.handsPlayed + 1,
          blackjacks: prev.blackjacks + (isNaturalBJ ? 1 : 0),
          allTimeNetProfit: prev.allTimeNetProfit + netDelta,
        };
        statsSaved = saveStats(next);
        setStats(statsSaved ? next : prev);
      }

      // Audio & Dealer reaction + Outcome banner copy
      let icon: PixelUiIconName = 'paw';
      let title = '';
      let subtitle = '';
      if (kind === 'blackjack') {
        soundEngine.playSecretUnlock();
        koiRef.current?.victoryShower(0.5, 0.7, 30);
        koiRef.current?.burst(0.5, 0.45, '#facc15', { count: 18, kind: 'goldCoin', withPaw: true });
        setDealerMood('blackjack');
        setDealerLine(pickLine(DEALER_LINES.playerBlackjack));
        icon = 'sparkle';
        title = '天生 21 点 · BLACKJACK!';
        subtitle = isPractice
          ? '练习局也打出完美 3:2 大捷！手气旺到发烫！'
          : `黄金 1.5× 净赚 ${signedNetDelta} 蜜罐币（返还 ${actualPayout} 蜜罐币）`;
      } else if (kind === 'dealer_bust') {
        soundEngine.playHeal();
        koiRef.current?.burst(0.5, 0.5, '#facc15', { count: 16, kind: 'goldCoin', withPaw: true });
        setDealerMood('sweating');
        setDealerLine(pickLine(DEALER_LINES.dealerBust));
        icon = 'trophy';
        title = '荷官爆牌 · 你赢啦！';
        subtitle = isPractice
          ? `你 ${pEval.total} 点 vs 阿东爆牌 ${dEval.total} 点（练习局）`
          : `阿东爆牌 ${dEval.total} 点 · 净赚 ${signedNetDelta} 蜜罐币`;
      } else if (kind === 'win') {
        soundEngine.playHeal();
        koiRef.current?.burst(0.5, 0.5, '#facc15', { count: 16, kind: 'goldCoin', withPaw: true });
        setDealerMood('impressed');
        setDealerLine(pickLine(DEALER_LINES.playerWin));
        icon = 'crown';
        title = '点数致胜 · 恭喜获胜！';
        subtitle = isPractice
          ? `你 ${pEval.total} 点 击败 阿东 ${dEval.total} 点（练习局）`
          : `你 ${pEval.total} 点 > 阿东 ${dEval.total} 点 · 净赚 ${signedNetDelta} 蜜罐币`;
      } else if (kind === 'push') {
        soundEngine.playLampSwitch(true);
        setDealerMood('thinking');
        setDealerLine(pickLine(DEALER_LINES.push));
        icon = 'shield';
        title = '平局 · 退还筹码';
        subtitle = isPractice
          ? `双方同为 ${pEval.total} 点（练习局）`
          : `双方同为 ${pEval.total} 点 · 原注 ${actualPayout} 蜜罐币已退还`;
      } else if (kind === 'bust') {
        soundEngine.playHurt();
        koiRef.current?.explosion(0.5, 0.58, '#ef4444', 0.85);
        setDealerMood('sympathy');
        setDealerLine(pickLine(DEALER_LINES.playerBust));
        icon = 'warning';
        title = '超过 21 点 · 爆牌了';
        subtitle = isPractice
          ? `手牌 ${pEval.total} 点爆牌（免费练习无损失）`
          : `手牌 ${pEval.total} 点爆牌 · 损失 ${betAmount} 蜜罐币`;
      } else if (kind === 'dealer_blackjack') {
        soundEngine.playHurt();
        setDealerMood('happy');
        setDealerLine(pickLine(DEALER_LINES.dealerBlackjack));
        icon = 'paw';
        title = '阿东天生 21 点';
        subtitle = isPractice
          ? `阿东翻出 Blackjack（免费练习无损失）`
          : `阿东天生 21 点 · 损失 ${betAmount} 蜜罐币`;
      } else {
        soundEngine.playHurt();
        setDealerMood('happy');
        setDealerLine(pickLine(DEALER_LINES.dealerWin));
        icon = 'paw';
        title = '阿东点数略高';
        subtitle = isPractice
          ? `阿东 ${dEval.total} 点 > 你 ${pEval.total} 点（练习局）`
          : `阿东 ${dEval.total} 点 > 你 ${pEval.total} 点 · 损失 ${betAmount} 蜜罐币`;
      }

      if (!payoutOk) {
        soundEngine.playHurt();
        setDealerMood('sympathy');
        setDealerLine('哎呀，茶馆账本写入失败，本局派彩未能入账，请检查浏览器存储空间！');
        icon = 'warning';
        subtitle = '存档写入失败，本局派彩未能入账，请检查浏览器存储空间';
      } else if (!statsSaved) {
        setDealerLine('本局派彩已完成，但茶馆战绩存档写入失败，请检查浏览器存储空间！');
        subtitle = `${subtitle}（存储空间不足，战绩未保存）`;
      }

      setOutcome({
        kind,
        icon,
        title,
        subtitle,
        netDelta: payoutOk ? netDelta : 0,
        payout: payoutOk ? actualPayout : 0,
        isPractice,
      });
    },
    [creditBlackjackPayout]
  );

  // Run Dealer Turn: flip hole card, draw to 17 (stands on all 17s), then settle
  const runDealerTurn = useCallback(
    (finalPlayerCards: PlayingCard[], currentDealerCards: PlayingCard[], betAmount: number) => {
      clearScheduledTimers();
      actionLockedRef.current = true;
      roundRef.current = {
        phase: 'dealer_turn',
        activeBet: betAmount,
        playerHand: finalPlayerCards,
        dealerHand: currentDealerCards,
        pendingResolution: true,
      };
      setPhase('dealer_turn');
      setHoleRevealed(true);
      soundEngine.playDash();

      const pEval = evaluateHand(finalPlayerCards);
      let workingDealer = [...currentDealerCards];

      const stepDealer = () => {
        const dEval = evaluateHand(workingDealer);
        // Authentic rule: dealer draws to 17, stands on all 17s (both hard and soft 17)
        if (dEval.total < 17) {
          const nextCard = drawCard();
          workingDealer = [...workingDealer, nextCard];
          roundRef.current.dealerHand = workingDealer;
          setDealerHand(workingDealer);
          soundEngine.playClick();
          const updatedEval = evaluateHand(workingDealer);
          if (updatedEval.total < 17) {
            setDealerMood('thinking');
          } else if (updatedEval.isBust) {
            setDealerMood('sweating');
          }
          scheduleDealerStep(stepDealer, 420);
        } else {
          // Compare hands
          if (dEval.isBust) {
            settleRound('dealer_bust', betAmount, pEval, dEval);
          } else if (pEval.total > dEval.total) {
            settleRound('win', betAmount, pEval, dEval);
          } else if (pEval.total < dEval.total) {
            settleRound('lose', betAmount, pEval, dEval);
          } else {
            settleRound('push', betAmount, pEval, dEval);
          }
        }
      };

      scheduleDealerStep(stepDealer, 420);
    },
    [clearScheduledTimers, drawCard, scheduleDealerStep, settleRound]
  );

  // Pause dealer timers while hidden/blurred/occluded/confirmExit/showRules and resume cleanly on unpause
  useEffect(() => {
    if (!open) {
      pendingDealerActionRef.current = null;
      return;
    }
    if (isPaused) {
      clearScheduledTimers();
      return;
    }
    if (roundRef.current.phase === 'dealer_turn' && timersRef.current.length === 0) {
      const pendingFn = pendingDealerActionRef.current;
      if (pendingFn) {
        scheduleDealerStep(pendingFn, 420);
      } else {
        runDealerTurn(
          roundRef.current.playerHand,
          roundRef.current.dealerHand,
          roundRef.current.activeBet
        );
      }
    }
  }, [open, isPaused, clearScheduledTimers, scheduleDealerStep, runDealerTurn]);

  // Deal a new hand
  const handleDeal = useCallback(() => {
    if (
      (phase !== 'betting' && phase !== 'settled') ||
      (roundRef.current.phase !== 'betting' && roundRef.current.phase !== 'settled') ||
      actionLockedRef.current
    ) {
      return;
    }
    // Synchronously transition phase before deducting stake so rapid double-clicks cannot double-charge
    const prevPhase = roundRef.current.phase;
    roundRef.current.phase = 'player_turn';
    clearScheduledTimers();

    const currentBalance = getTownHoneyCoins();
    setCoins(currentBalance);

    // Ensure stake is affordable; if user has insufficient coins, gently drop to 0 (practice)
    let betToUse = selectedStake;
    if (betToUse > currentBalance) {
      betToUse = 0;
      setSelectedStake(0);
    }

    // Deduct upfront stake if paid (abort cleanly if localStorage persistence fails)
    if (betToUse > 0) {
      const spend = tryAddTownHoneyCoins(-betToUse);
      if (!spend.ok) {
        roundRef.current.phase = prevPhase;
        setCoins(spend.coins);
        soundEngine.playHurt();
        setDealerMood('sympathy');
        setDealerLine('哎呀，茶馆账本写入失败，这次下注已取消，请稍后再试！');
        return;
      }
      setCoins(spend.coins);
    }

    // Auto-reshuffle 6-deck shoe cleanly when < 45 cards remain
    let didReshuffle = false;
    if (shoeRef.current.length < RESHUFFLE_THRESHOLD) {
      shoeRef.current = createShuffledShoe();
      setShoeRemaining(shoeRef.current.length);
      didReshuffle = true;
      flashReshuffleNotice(2200);
      soundEngine.playLampSwitch(true);
    }

    soundEngine.playClick();
    lastDealTsRef.current = performance.now();
    setActiveBet(betToUse);
    setIsDoubled(false);
    setOutcome(null);
    setHoleRevealed(false);

    // Deal standard order: P1, D1, P2, D2
    const p1 = drawCard();
    const d1 = drawCard();
    const p2 = drawCard();
    const d2 = drawCard();
    const nextPlayerHand = [p1, p2];
    const nextDealerHand = [d1, d2];

    setPlayerHand(nextPlayerHand);
    setDealerHand(nextDealerHand);

    const pEval = evaluateHand(nextPlayerHand);
    const dEval = evaluateHand(nextDealerHand);

    // Immediate Natural 21 check (Player BJ / Dealer BJ / Both BJ)
    if (pEval.isBlackjack || dEval.isBlackjack) {
      actionLockedRef.current = true;
      roundRef.current = {
        phase: 'dealer_turn',
        activeBet: betToUse,
        playerHand: nextPlayerHand,
        dealerHand: nextDealerHand,
        pendingResolution: true,
      };
      setPhase('dealer_turn');
      setDealerMood('impressed');
      setDealerLine(
        pEval.isBlackjack
          ? '哇！你起手就是 21 点！快让阿东看看底牌……'
          : '嗯？阿东感觉底牌有点特别，先亮出来看看……'
      );
      scheduleDealerStep(() => {
        if (pEval.isBlackjack && dEval.isBlackjack) {
          settleRound('push', betToUse, pEval, dEval);
        } else if (pEval.isBlackjack) {
          settleRound('blackjack', betToUse, pEval, dEval);
        } else {
          settleRound('dealer_blackjack', betToUse, pEval, dEval);
        }
      }, 420);
      return;
    }

    actionLockedRef.current = false;
    roundRef.current = {
      phase: 'player_turn',
      activeBet: betToUse,
      playerHand: nextPlayerHand,
      dealerHand: nextDealerHand,
      pendingResolution: false,
    };
    setPhase('player_turn');
    setDealerMood('dealing');
    if (didReshuffle) {
      setDealerLine(pickLine(DEALER_LINES.reshuffle));
    } else if (betToUse === 0) {
      setDealerLine(pickLine(DEALER_LINES.dealPractice));
    } else {
      setDealerLine(pickLine(DEALER_LINES.dealNormal));
    }
  }, [phase, selectedStake, clearScheduledTimers, drawCard, flashReshuffleNotice, scheduleDealerStep, settleRound]);

  // Player Hit (H)
  const handleHit = useCallback(() => {
    if (roundRef.current.phase !== 'player_turn' || actionLockedRef.current) return;
    soundEngine.playClick();
    koiRef.current?.burst(0.5, 0.68, '#38bdf8', { count: 8, kind: 'starGlint' });

    const currentBet = roundRef.current.activeBet;
    const currentDealerHand = roundRef.current.dealerHand;
    const newCard = drawCard();
    const nextHand = [...roundRef.current.playerHand, newCard];
    roundRef.current.playerHand = nextHand;
    setPlayerHand(nextHand);

    const pEval = evaluateHand(nextHand);
    const dEval = evaluateHand(currentDealerHand);

    if (pEval.isBust) {
      actionLockedRef.current = true;
      roundRef.current.phase = 'settled';
      roundRef.current.pendingResolution = false;
      settleRound('bust', currentBet, pEval, dEval);
    } else if (pEval.total === 21) {
      actionLockedRef.current = true;
      roundRef.current = {
        phase: 'dealer_turn',
        activeBet: currentBet,
        playerHand: nextHand,
        dealerHand: currentDealerHand,
        pendingResolution: true,
      };
      setPhase('dealer_turn');
      setDealerMood('sweating');
      setDealerLine(pickLine(DEALER_LINES.playerHit21));
      scheduleDealerStep(() => {
        runDealerTurn(nextHand, currentDealerHand, currentBet);
      }, 360);
    } else {
      setDealerMood('thinking');
      setDealerLine(pickLine(DEALER_LINES.playerHitSafe));
    }
  }, [drawCard, settleRound, scheduleDealerStep, runDealerTurn]);

  // Player Stand (S)
  const handleStand = useCallback(() => {
    if (roundRef.current.phase !== 'player_turn' || actionLockedRef.current) return;
    actionLockedRef.current = true;
    const currentBet = roundRef.current.activeBet;
    const currentPlayerHand = roundRef.current.playerHand;
    const currentDealerHand = roundRef.current.dealerHand;
    roundRef.current = {
      phase: 'dealer_turn',
      activeBet: currentBet,
      playerHand: currentPlayerHand,
      dealerHand: currentDealerHand,
      pendingResolution: true,
    };
    soundEngine.playLampSwitch(true);
    setDealerMood('thinking');
    setDealerLine(pickLine(DEALER_LINES.playerStand));
    runDealerTurn(currentPlayerHand, currentDealerHand, currentBet);
  }, [runDealerTurn]);

  // Player Double Down (D) — only on initial 2-card hand if balance allows
  const canDoubleDown =
    phase === 'player_turn' &&
    playerHand.length === 2 &&
    (activeBet === 0 || coins >= activeBet);

  const handleDoubleDown = useCallback(() => {
    if (roundRef.current.phase !== 'player_turn' || actionLockedRef.current) return;
    const currentBet = roundRef.current.activeBet;
    const currentPlayerHand = roundRef.current.playerHand;
    const currentDealerHand = roundRef.current.dealerHand;
    if (currentPlayerHand.length !== 2) return;

    actionLockedRef.current = true;
    let nextBet = currentBet;
    if (currentBet > 0) {
      const currentBalance = getTownHoneyCoins();
      if (currentBalance < currentBet) {
        actionLockedRef.current = false;
        setCoins(currentBalance);
        return;
      }
      const spend = tryAddTownHoneyCoins(-currentBet);
      if (!spend.ok) {
        actionLockedRef.current = false;
        setCoins(spend.coins);
        soundEngine.playHurt();
        setDealerMood('sympathy');
        setDealerLine('哎呀，账本写入失败，双倍下注未生效，可以继续要牌或停牌！');
        return;
      }
      setCoins(spend.coins);
      nextBet = currentBet * 2;
      setActiveBet(nextBet);
    }

    const extraCard = drawCard();
    const nextHand = [...currentPlayerHand, extraCard];
    roundRef.current = {
      phase: 'dealer_turn',
      activeBet: nextBet,
      playerHand: nextHand,
      dealerHand: currentDealerHand,
      pendingResolution: true,
    };

    setPhase('dealer_turn');
    setIsDoubled(true);
    setPlayerHand(nextHand);
    soundEngine.playDash();
    koiRef.current?.burst(0.5, 0.68, '#facc15', { count: 12, kind: 'starGlint', withPaw: true });
    setDealerMood('impressed');
    setDealerLine(pickLine(DEALER_LINES.playerDouble));

    const pEval = evaluateHand(nextHand);
    const dEval = evaluateHand(currentDealerHand);

    if (pEval.isBust) {
      scheduleDealerStep(() => {
        roundRef.current.phase = 'settled';
        roundRef.current.pendingResolution = false;
        settleRound('bust', nextBet, pEval, dEval);
      }, 360);
    } else {
      scheduleDealerStep(() => {
        runDealerTurn(nextHand, currentDealerHand, nextBet);
      }, 420);
    }
  }, [drawCard, scheduleDealerStep, settleRound, runDealerTurn]);

  const handleSelectStake = useCallback(
    (amount: number) => {
      if (phase === 'player_turn' || phase === 'dealer_turn') return;
      if (amount > coins) return;
      soundEngine.playClick();
      setSelectedStake(amount);
    },
    [phase, coins]
  );

  const handleManualReshuffle = useCallback(() => {
    if (phase === 'player_turn' || phase === 'dealer_turn') return;
    shoeRef.current = createShuffledShoe();
    setShoeRemaining(shoeRef.current.length);
    flashReshuffleNotice(1800);
    soundEngine.playLampSwitch(true);
    setDealerMood('welcome');
    setDealerLine('牌靴已全新洗牌完毕！312 张牌整整齐齐，随时开局～');
  }, [phase, flashReshuffleNotice]);

  useEffect(() => {
    if (phase === 'betting' || phase === 'settled') {
      setConfirmExit(false);
    }
  }, [phase]);

  const hasActivePaidRound = useCallback(
    () =>
      roundRef.current.activeBet > 0 &&
      (roundRef.current.phase === 'player_turn' || roundRef.current.phase === 'dealer_turn'),
    []
  );

  const handleRequestClose = useCallback(() => {
    soundEngine.playClick();
    if (hasActivePaidRound()) {
      setConfirmExit(true);
      return;
    }
    setConfirmExit(false);
    onCloseRef.current();
  }, [hasActivePaidRound]);

  const handleConfirmExit = useCallback(() => {
    soundEngine.playClick();
    setConfirmExit(false);
    onCloseRef.current();
  }, []);

  // Ref focus handoff for confirmExit bar: focus "继续本局" on open, restore previous focus on dismiss
  useEffect(() => {
    if (confirmExit) {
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
  }, [confirmExit, open]);

  // Ref focus handoff when round settles (player_turn buttons unmounted during dealer_turn)
  useEffect(() => {
    if (!open || phase !== 'settled' || confirmExit || showRules) return;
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
        dealBtnRef.current && dealBtnRef.current.isConnected && !dealBtnRef.current.disabled
          ? dealBtnRef.current
          : modalEl;
      if (target && target.isConnected) {
        target.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, phase, confirmExit, showRules]);

  const keydownStateRef = useRef({
    showRules,
    confirmExit,
    phase,
    coins,
    canDoubleDown,
    handleHit,
    handleStand,
    handleDoubleDown,
    handleDeal,
    handleSelectStake,
    handleManualReshuffle,
    handleRequestClose,
  });
  keydownStateRef.current = {
    showRules,
    confirmExit,
    phase,
    coins,
    canDoubleDown,
    handleHit,
    handleStand,
    handleDoubleDown,
    handleDeal,
    handleSelectStake,
    handleManualReshuffle,
    handleRequestClose,
  };

  // Guarded keyboard shortcuts: Fullscreen-first Esc, H/Space Hit, S Stand, D Double, Space/Enter Deal, 1-4 Stake, R Reshuffle
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const {
        showRules,
        confirmExit,
        phase,
        coins,
        canDoubleDown,
        handleHit,
        handleStand,
        handleDoubleDown,
        handleDeal,
        handleSelectStake,
        handleManualReshuffle,
        handleRequestClose,
      } = keydownStateRef.current;
      const topmostTarget =
        confirmExit && confirmExitRef.current ? confirmExitRef.current : modalRef.current;
      if (!isElementTopmostDialog(topmostTarget)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (confirmExit) {
          soundEngine.playClick();
          setConfirmExit(false);
          return;
        }
        if (showRules) {
          soundEngine.playClick();
          setShowRules(false);
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        handleRequestClose();
        return;
      }

      if (showRules || confirmExit) return;

      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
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

      const isInteractiveControl = Boolean(target?.closest?.('button, a, [role="button"]'));
      const lower = e.key.toLowerCase();
      if (phase === 'player_turn') {
        if (e.code === 'KeyH' || lower === 'h') {
          e.preventDefault();
          handleHit();
        } else if (e.code === 'Space') {
          if (isInteractiveControl) return;
          e.preventDefault();
          if (performance.now() - lastDealTsRef.current >= 250) {
            handleHit();
          }
        } else if (e.code === 'KeyS' || lower === 's') {
          e.preventDefault();
          handleStand();
        } else if ((e.code === 'KeyD' || lower === 'd') && canDoubleDown) {
          e.preventDefault();
          handleDoubleDown();
        }
      } else if (phase === 'betting' || phase === 'settled') {
        if (e.code === 'Space' || e.key === 'Enter') {
          if (isInteractiveControl) return;
          e.preventDefault();
          if (phase === 'settled' && performance.now() - settledAtRef.current < 600) {
            return;
          }
          handleDeal();
        } else if (e.code === 'KeyR' || lower === 'r') {
          e.preventDefault();
          handleManualReshuffle();
        } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
          const opt = STAKE_OPTIONS[Number(e.key) - 1];
          if (opt && opt.amount <= coins) {
            e.preventDefault();
            handleSelectStake(opt.amount);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const playerEval = useMemo(() => evaluateHand(playerHand), [playerHand]);
  const dealerEval = useMemo(() => evaluateHand(dealerHand), [dealerHand]);

  if (!open) return null;

  const isRoundActive = phase === 'player_turn' || phase === 'dealer_turn';
  const showBlackjackGold = outcome?.kind === 'blackjack';
  const isWinOutcome =
    outcome?.kind === 'blackjack' || outcome?.kind === 'win' || outcome?.kind === 'dealer_bust';
  const isPushOutcome = outcome?.kind === 'push';

  return (
    <div
      data-px-theme="manor-purified"
      className="safe-modal-pad [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))] fixed inset-0 z-50 flex items-center justify-center bg-[#0b0a16]/88"
      role="dialog"
      aria-modal="true"
      aria-label="福瑞幸运 21 点 · 小镇茶馆牌局"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          startedOnBackdrop &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          handleRequestClose();
        }
      }}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        data-esc-substate={showRules || confirmExit ? 'true' : undefined}
        className="px-modal relative w-full max-w-4xl h-[min(95dvh,760px)] max-h-full [@media(max-height:480px)]:h-full bg-[#2a150a] text-[#fef3c7] outline-none"
      >
        <KoiParticleOverlay ref={koiRef} />
        {/* ================================================================ */}
        {/* 1. Cozy Tea-House Top Header Bar                                 */}
        {/* ================================================================ */}
        <header className="px-modal-head shrink-0 flex-nowrap items-center justify-between gap-1 px-2.5 py-1.5 sm:gap-1.5 sm:px-3.5 [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-0.5">
          <div className="flex min-w-0 items-center gap-2 [@media(max-height:480px)]:gap-1.5">
            <PixelArcadeCartridgeIcon id="blackjack" size={24} className="!h-7 !w-7 [@media(max-height:480px)]:!h-5 [@media(max-height:480px)]:!w-5 shrink-0" />
            <h2 className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap text-sm sm:text-base [@media(max-height:480px)]:text-xs font-black tracking-wide text-[var(--px-head-fg)]">
              <span className="truncate">福瑞幸运 21 点</span>
              <span className="hidden lg:inline shrink-0 text-xs font-bold opacity-85">
                · 小镇茶馆牌局
              </span>
            </h2>
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-1 whitespace-nowrap sm:gap-1.5">
            {/* Consecutive Win Streak Badge */}
            <div
              className={`px-plate hidden shrink-0 items-center gap-1 px-2 py-0.5 text-xs font-black whitespace-nowrap sm:inline-flex [@media(max-height:480px)]:inline-flex [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:text-[10px] ${
                stats.currentStreak >= 2
                  ? 'border-yellow-300 bg-gradient-to-r from-amber-500/35 via-yellow-400/30 to-amber-500/35 text-yellow-200 shadow-[0_0_0_1px_rgba(253,224,71,0.45)]'
                  : 'text-[#fdba74]/90'
              }`}
              title={`历史最高连胜：${stats.bestStreak} 局`}
            >
              <Flame
                className={`w-3.5 h-3.5 ${
                  stats.currentStreak >= 2 ? 'text-[#fde047]' : 'text-[#fb923c]/75'
                }`}
              />
              <span>连胜 ×{stats.currentStreak}</span>
            </div>

            {/* 6-Deck Shoe Counter Pill */}
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleManualReshuffle();
              }}
              disabled={isRoundActive}
              title={isRoundActive ? '牌局进行中不可洗牌' : '点击或按 [R] 手动重洗 6 副牌靴'}
              className={`px-btn hidden shrink-0 px-2 py-1 text-xs disabled:opacity-60 sm:inline-flex ${reshuffleFlash ? 'px-btn-accent' : ''}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                牌靴 {shoeRemaining}/{FULL_SHOE_SIZE}
              </span>
            </button>

            {/* Unified Honey Coin Balance Pill */}
            <div className="px-plate inline-flex shrink-0 items-center gap-1 px-2 py-0.5 text-xs text-[#fde047]">
              <PixelUiIcon name="honey" size={14} />
              <span>{coins}</span>
            </div>

            {/* Rules Popover Toggle */}
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                soundEngine.playClick();
                setShowRules((v) => !v);
              }}
              className={`px-btn px-btn-icon shrink-0 ${showRules ? 'px-btn-accent' : ''}`}
              title="查看 21 点茶馆规则"
              aria-label="规则说明"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={handleRequestClose}
              className="px-close shrink-0"
              title="离开牌桌 (Esc)"
              aria-label="关闭"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Paid Mid-Round Exit Confirmation Bar */}
        {confirmExit && (
          <div
            ref={confirmExitRef}
            role="alertdialog"
            aria-label="确认退出牌局"
            data-esc-substate="true"
            className="relative z-30 shrink-0 flex flex-wrap items-center justify-between gap-2 border-b-2 border-amber-400/80 bg-[#33130e] px-4 py-2 text-xs text-amber-50"
          >
            <div className="flex min-w-0 items-center gap-2">
              <PixelUiIcon name="warning" size={16} className="shrink-0" />
              <span className="font-bold leading-snug">
                当前有 <span className="text-amber-300 tabular-nums">{activeBet}</span> 蜜罐币正在牌局中，确定要离开牌桌吗？
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                ref={continueBtnRef}
                type="button"
                onClick={(e) => {
                  if (e.detail > 0) e.currentTarget.blur();
                  soundEngine.playClick();
                  setConfirmExit(false);
                }}
                className="px-btn px-btn-accent whitespace-nowrap text-xs"
              >
                继续本局
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="px-btn whitespace-nowrap border-rose-400/70 bg-rose-950/80 text-xs text-rose-100 hover:bg-rose-900/90"
              >
                确认退出
              </button>
            </div>
          </div>
        )}

        {/* Compact Rules Overlay Drawer */}
        {showRules && (
          <div className="shrink-0 px-4 py-2 bg-[#1c2e26] border-b-2 border-[var(--px-ink)] text-xs text-[#d1fae5] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <strong className="text-[#fde047]">目标：</strong>点数尽量接近 21 但不超过 21（爆牌即输）。
              </span>
              <span>
                <strong className="text-[#fde047]">牌面：</strong>A 可算 1 或 11，J/Q/K 均算 10。
              </span>
              <span>
                <strong className="text-[#fde047]">赔率：</strong>普通赢 +1×，天生 21 点 +1.5×，平局退原注。
              </span>
              <span>
                <strong className="text-[#fde047]">庄家：</strong>16 点及以下必补，17 点（含软 17）必停。
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                setShowRules(false);
              }}
              className="text-[11px] font-bold px-2 py-0.5 border border-[#34d399] bg-[#065f46] text-[#a7f3d0] hover:bg-[#047857] cursor-pointer"
            >
              知道了
            </button>
          </div>
        )}

        {/* ================================================================ */}
        {/* 2. Emerald-Felt Stardew Tea-House Blackjack Table                */}
        {/* ================================================================ */}
        <main className="flex-1 min-h-0 overflow-y-auto p-2 sm:p-2.5 [@media(max-height:480px)]:p-1 bg-[#361a0c] [[data-px-fullscreen=true]_&]:p-4">
          <div
            className="w-full min-h-full border-4 border-[#92400e] relative flex flex-col justify-between [@media(max-height:480px)_and_(min-width:500px)]:grid [@media(max-height:480px)_and_(min-width:500px)]:grid-cols-2 [@media(max-height:480px)_and_(min-width:500px)]:gap-2 [@media(max-height:480px)_and_(min-width:500px)]:items-start px-3 py-2 sm:px-4 sm:py-2.5 [@media(max-height:480px)]:border-2 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 [[data-px-fullscreen=true]_&]:mx-auto [[data-px-fullscreen=true]_&]:max-w-5xl [[data-px-fullscreen=true]_&]:px-8 [[data-px-fullscreen=true]_&]:py-5 overflow-x-hidden shadow-[inset_0_0_0_2px_#221308]"
            style={{
              background:
                'radial-gradient(ellipse at 50% 42%, #196b4d 0%, #0f4c36 58%, #093022 100%)',
            }}
          >
            {/* Decorative Gold Felt Inner Trim */}
            <div className="pointer-events-none absolute inset-2 [@media(max-height:480px)]:inset-1 border-2 border-[#fbbf24]/25" />

            {/* -------------------------------------------------------------- */}
            {/* Top Zone: Dealer 狐狸荷官阿东 & Dealer Cards                     */}
            {/* -------------------------------------------------------------- */}
            <section className="relative z-10 flex flex-col sm:flex-row [@media(max-height:480px)_and_(min-width:500px)]:flex-col items-center justify-between gap-3 [@media(max-height:480px)]:gap-1">
              {/* Dealer Portrait + Live Speech Bubble */}
              <div className="flex items-center gap-2.5 [@media(max-height:480px)]:gap-1.5 w-full sm:w-auto sm:max-w-[46%] [@media(max-height:480px)_and_(min-width:500px)]:w-full [@media(max-height:480px)_and_(min-width:500px)]:max-w-none">
                <StorySpeakerPortrait
                  speakerId="adong"
                  speakerName="狐狸荷官阿东"
                  dialogueText={dealerLine}
                  size="sm"
                  tone="amber"
                  className="[@media(max-height:480px)]:!w-8 [@media(max-height:480px)]:!h-8"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-1 [@media(max-height:480px)]:mb-0.5">
                    <span className="text-xs [@media(max-height:480px)]:text-[11px] font-black text-[#fde047]">狐狸荷官阿东</span>
                    <span className="text-[10px] [@media(max-height:480px)]:text-[10px] px-1.5 py-0.5 [@media(max-height:480px)]:py-0 bg-[#064e3b] text-[#6ee7b7] border border-[#10b981]/50 font-bold">
                      17 点停牌
                    </span>
                  </div>
                  <div className="relative bg-[#fffbeb] text-[#451a03] px-2.5 py-1.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 text-xs [@media(max-height:480px)]:text-[11px] font-bold leading-snug [@media(max-height:480px)]:leading-tight [@media(max-height:480px)]:truncate border-2 border-[#2a170b] shadow-[2px_2px_0_rgba(0,0,0,0.45)]">
                    {dealerLine}
                  </div>
                </div>
              </div>

              {/* Dealer Cards & Score Pill */}
              <div className="flex max-w-full flex-col sm:flex-row items-center gap-1.5 sm:gap-3 [@media(max-height:480px)]:gap-1">
                <div className="flex flex-row sm:flex-col items-center sm:items-end gap-1.5 sm:gap-1 [@media(max-height:480px)]:gap-0.5">
                  <span className="text-[11px] [@media(max-height:480px)]:text-[10px] font-bold text-[#a7f3d0]/90">荷官手牌</span>
                  <span
                    className={`px-2.5 py-0.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0 text-xs [@media(max-height:480px)]:text-[11px] font-black border-2 whitespace-nowrap ${
                      holeRevealed && dealerEval.isBust
                        ? 'bg-[#7f1d1d] text-[#fecaca] border-[#f87171]'
                        : holeRevealed && dealerEval.isBlackjack
                          ? 'bg-[#78350f] text-[#fde047] border-[#fbbf24]'
                          : 'bg-[#063626] text-[#ecfdf5] border-[#34d399]/60'
                    }`}
                  >
                    {dealerHand.length === 0
                      ? '等待发牌'
                      : holeRevealed
                        ? formatHandScore(dealerEval, dealerHand.length)
                        : formatDealerHiddenScore(dealerHand[0])}
                  </span>
                </div>

                <div className="flex max-w-full items-center min-h-[108px] sm:min-h-[118px] [@media(max-height:480px)]:min-h-[68px] min-w-[144px] [@media(max-height:480px)]:min-w-[106px] justify-center">
                  {dealerHand.length === 0 ? (
                    <div className="flex items-center gap-2 [@media(max-height:480px)]:gap-1.5">
                      <div className="w-[74px] h-[106px] sm:w-[82px] sm:h-[116px] [@media(max-height:480px)]:w-[50px] [@media(max-height:480px)]:h-[66px] border-2 border-dashed border-[#6ee7b7]/40 bg-[#063626]/55 flex items-center justify-center text-[#6ee7b7]/55 text-xs [@media(max-height:480px)]:text-[10px] font-bold">
                        暗牌位
                      </div>
                      <div className="w-[74px] h-[106px] sm:w-[82px] sm:h-[116px] [@media(max-height:480px)]:w-[50px] [@media(max-height:480px)]:h-[66px] border-2 border-dashed border-[#6ee7b7]/40 bg-[#063626]/55 flex items-center justify-center text-[#6ee7b7]/55 text-xs [@media(max-height:480px)]:text-[10px] font-bold">
                        明牌位
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center">
                      {dealerHand.map((card, idx) => (
                        <PixelPlayingCard
                          key={card.uid}
                          card={card}
                          hidden={idx === 1 && !holeRevealed}
                          index={idx}
                          handSize={dealerHand.length}
                          highlightGold={holeRevealed && dealerEval.isBlackjack}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* -------------------------------------------------------------- */}
            {/* Center Ribbon: Outcome Banner or Tea-House Felt Inscription    */}
            {/* -------------------------------------------------------------- */}
            <section className="relative z-10 my-1 [@media(max-height:480px)]:my-0.5 [@media(max-height:480px)_and_(min-width:500px)]:col-span-2 [@media(max-height:480px)_and_(min-width:500px)]:order-last flex items-center justify-center min-h-[46px] [@media(max-height:480px)]:min-h-[24px]">
              {outcome ? (
                <div
                  role="status"
                  aria-live="polite"
                  className={`w-full max-w-xl border-2 px-3.5 py-1.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-0.5 text-center transition-all shadow-[3px_3px_0_rgba(0,0,0,0.55)] ${
                    showBlackjackGold
                      ? 'bg-gradient-to-r from-[#78350f] via-[#b45309] to-[#78350f] border-[#fde047] text-[#fef9c3]'
                      : isWinOutcome
                        ? 'bg-[#065f46] border-[#6ee7b7] text-[#ecfdf5]'
                        : isPushOutcome
                          ? 'bg-[#1e3a5f] border-[#93c5fd] text-[#e0f2fe]'
                          : 'bg-[#5c161e] border-[#fda4af] text-[#ffe4e6]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-center gap-1.5 text-sm sm:text-base [@media(max-height:480px)]:text-xs font-black tracking-wide">
                    <PixelUiIcon name={outcome.icon} size={16} />
                    <span>{outcome.title}</span>
                    {showBlackjackGold && <Sparkles className="w-4 h-4 text-[#fde047]" />}
                    {isWinOutcome && stats.currentStreak >= 2 && (
                      <span className="inline-flex items-center gap-0.5 border border-yellow-200 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-2 py-0.5 text-[11px] font-black text-[#2a150a] shadow-[2px_2px_0_0_rgba(0,0,0,0.45)]">
                        <Flame className="w-3 h-3" />
                        <span>连胜 ×{stats.currentStreak}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs [@media(max-height:480px)]:text-[10.5px] font-bold opacity-95 mt-0.5 [@media(max-height:480px)]:mt-0">{outcome.subtitle}</p>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center select-none">
                  <div className="px-4 py-1 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-0.5 border-2 border-[#fbbf24]/45 bg-[#063626] text-[11px] sm:text-xs [@media(max-height:480px)]:text-[10px] font-black tracking-widest text-[#fde68a]/90">
                    ✦ BLACKJACK PAYS 3 TO 2 · 庄家逢 17 停牌 ✦
                  </div>
                  {reshuffleFlash && (
                    <span className="mt-1 [@media(max-height:480px)]:mt-0.5 inline-flex items-center gap-1 text-[11px] [@media(max-height:480px)]:text-[10px] font-bold text-[#fde047]">
                      <RotateCcw className="w-3 h-3" />
                      <span>牌靴已自动重洗（312 张全新 6 副牌）</span>
                    </span>
                  )}
                </div>
              )}
            </section>

            {/* -------------------------------------------------------------- */}
            {/* Bottom Zone: Player Hand, Score & Active Bet Chip Stack        */}
            {/* -------------------------------------------------------------- */}
            <section className="relative z-10 flex flex-col sm:flex-row [@media(max-height:480px)_and_(min-width:500px)]:flex-col items-center justify-between gap-3 [@media(max-height:480px)]:gap-1">
              {/* Player Identity & Bet Chip Pill */}
              <div className="flex items-center gap-2.5 [@media(max-height:480px)]:gap-1.5">
                <StorySpeakerPortrait
                  speakerId={(() => {
                    const resolved = resolvePlayerPortraitSpeakerId(character.species);
                    return resolved === 'adong' ? 'dongdong' : resolved;
                  })()}
                  speakerName={playerDisplayName}
                  size="sm"
                  tone="amber"
                  className="[@media(max-height:480px)]:!w-8 [@media(max-height:480px)]:!h-8"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs sm:text-sm [@media(max-height:480px)]:text-xs font-black text-[#fef3c7] max-w-[140px] truncate">
                      {playerDisplayName}
                    </span>
                    {isDoubled && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-black px-1.5 py-0.5 bg-[#f59e0b] text-[#2a150a]">
                        <Zap className="w-2.5 h-2.5" />
                        <span>双倍</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1 [@media(max-height:480px)]:mt-0.5">
                    <span className="inline-flex items-center gap-1 text-[11px] [@media(max-height:480px)]:text-[10px] font-bold px-2 py-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0 bg-[#451a03] border-2 border-[#f59e0b]/80 text-[#fde047]">
                      <span>
                        {phase === 'betting'
                          ? selectedStake === 0
                            ? '本局：免费练习 (0'
                            : `准备下注：${selectedStake}`
                          : activeBet === 0
                            ? '本局：免费练习 (0'
                            : `当前注码：${activeBet}`}
                      </span>
                      <PixelUiIcon name="honey" size={11} />
                      {(phase === 'betting' ? selectedStake === 0 : activeBet === 0) && <span>)</span>}
                    </span>
                  </div>
                </div>
              </div>

              {/* Player Cards & Soft/Hard Score Badge */}
              <div className="flex max-w-full flex-col sm:flex-row items-center gap-1.5 sm:gap-3 [@media(max-height:480px)]:gap-1">
                <div className="flex max-w-full items-center min-h-[108px] sm:min-h-[118px] [@media(max-height:480px)]:min-h-[68px] min-w-[144px] [@media(max-height:480px)]:min-w-[106px] justify-center">
                  {playerHand.length === 0 ? (
                    <div className="flex items-center gap-2 [@media(max-height:480px)]:gap-1.5">
                      <div className="w-[74px] h-[106px] sm:w-[82px] sm:h-[116px] [@media(max-height:480px)]:w-[50px] [@media(max-height:480px)]:h-[66px] border-2 border-dashed border-[#fde68a]/40 bg-[#063626]/55 flex items-center justify-center text-[#fde68a]/55 text-xs [@media(max-height:480px)]:text-[10px] font-bold">
                        你的牌
                      </div>
                      <div className="w-[74px] h-[106px] sm:w-[82px] sm:h-[116px] [@media(max-height:480px)]:w-[50px] [@media(max-height:480px)]:h-[66px] border-2 border-dashed border-[#fde68a]/40 bg-[#063626]/55 flex items-center justify-center text-[#fde68a]/55 text-xs [@media(max-height:480px)]:text-[10px] font-bold">
                        你的牌
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center">
                      {playerHand.map((card, idx) => (
                        <PixelPlayingCard
                          key={card.uid}
                          card={card}
                          index={idx}
                          handSize={playerHand.length}
                          highlightGold={showBlackjackGold || playerEval.total === 21}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-row sm:flex-col items-center sm:items-start gap-1.5 sm:gap-1 [@media(max-height:480px)]:gap-0.5">
                  <span className="text-[11px] [@media(max-height:480px)]:text-[10px] font-bold text-[#fde68a]/90">你的点数</span>
                  <span
                    className={`px-2.5 py-0.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0 text-xs sm:text-sm [@media(max-height:480px)]:text-[11px] font-black border-2 whitespace-nowrap ${
                      playerHand.length === 0
                        ? 'bg-[#063626] text-[#a7f3d0] border-[#34d399]/50'
                        : playerEval.isBust
                          ? 'bg-[#7f1d1d] text-[#fecaca] border-[#f87171]'
                          : playerEval.isBlackjack
                            ? 'bg-[#b45309] text-[#fef08a] border-[#fde047]'
                            : playerEval.total === 21
                              ? 'bg-[#065f46] text-[#6ee7b7] border-[#34d399]'
                              : 'bg-[#1c1917] text-[#fef3c7] border-[#fbbf24]/80'
                    }`}
                  >
                    {playerHand.length === 0
                      ? '准备就绪'
                      : formatHandScore(playerEval, playerHand.length)}
                  </span>
                </div>
              </div>
            </section>
          </div>
        </main>

        {/* ================================================================ */}
        {/* 3. Ante Selector & Blackjack Action Dock                         */}
        {/* ================================================================ */}
        <section className="shrink-0 px-3.5 py-2 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 bg-[#3b1c0e] border-t-2 border-[var(--px-ink)]">
          {phase === 'player_turn' ? (
            <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-2.5 [@media(max-height:480px)]:gap-1.5">
              <button
                type="button"
                onClick={handleHit}
                className="sm:flex-1 sm:min-w-[140px] sm:max-w-[220px] py-2 px-1.5 sm:px-4 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:text-xs border-2 border-[#34d399] bg-gradient-to-b from-[#10b981] to-[#059669] hover:from-[#34d399] hover:to-[#10b981] text-[#022c22] font-black text-xs sm:text-sm flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap shadow-[0_3px_0_#022c22] transition-transform active:translate-y-0.5 cursor-pointer"
              >
                <PixelUiIcon name="sparkle" size={14} />
                <span>
                  要牌<span className="hidden sm:inline"> (Hit)</span>
                </span>
                <kbd className="hidden md:inline [@media(pointer:coarse)]:hidden text-[10px] px-1.5 py-0.5 bg-[#022c22]/20 font-mono">H / Space</kbd>
              </button>

              <button
                type="button"
                onClick={handleStand}
                className="sm:flex-1 sm:min-w-[140px] sm:max-w-[220px] py-2 px-1.5 sm:px-4 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:text-xs border-2 border-[#fbbf24] bg-gradient-to-b from-[#f59e0b] to-[#d97706] hover:from-[#fbbf24] hover:to-[#f59e0b] text-[#2a150a] font-black text-xs sm:text-sm flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap shadow-[0_3px_0_#2a150a] transition-transform active:translate-y-0.5 cursor-pointer"
              >
                <PixelUiIcon name="shield" size={14} />
                <span>
                  停牌<span className="hidden sm:inline"> (Stand)</span>
                </span>
                <kbd className="hidden md:inline [@media(pointer:coarse)]:hidden text-[10px] px-1.5 py-0.5 bg-[#2a150a]/20 font-mono">S</kbd>
              </button>

              <button
                type="button"
                onClick={handleDoubleDown}
                disabled={!canDoubleDown}
                title={
                  playerHand.length !== 2
                    ? '仅限起手两张牌时双倍下注'
                    : activeBet > 0 && coins < activeBet
                      ? `蜜罐币不足（需要额外 ${activeBet} 蜜罐币）`
                      : '注码翻倍，仅补 1 张牌后自动停牌'
                }
                className="sm:flex-1 sm:min-w-[160px] sm:max-w-[240px] py-2 px-1.5 sm:px-4 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:text-xs border-2 border-[#c084fc] bg-gradient-to-b from-[#9333ea] to-[#7e22ce] hover:from-[#a855f7] hover:to-[#9333ea] disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap shadow-[0_3px_0_#2e1065] transition-transform active:translate-y-0.5 cursor-pointer"
              >
                <Zap className="w-4 h-4 text-[#fde047]" />
                <span>双倍下注</span>
                <kbd className="hidden md:inline [@media(pointer:coarse)]:hidden text-[10px] px-1.5 py-0.5 bg-black/25 font-mono">D</kbd>
              </button>
            </div>
          ) : phase === 'dealer_turn' ? (
            <div className="py-2 [@media(max-height:480px)]:py-1 flex items-center justify-center gap-2 text-sm [@media(max-height:480px)]:text-xs font-black text-[#fde047]">
              <PixelUiIcon name="sparkle" size={16} className="animate-bounce" />
              <span>狐狸荷官阿东正在亮牌补牌中，请稍候…</span>
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2.5 [@media(max-height:480px)]:gap-1.5">
              {/* Friendly Ante Pills */}
              <div className="grid w-full grid-cols-4 gap-1 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-1.5">
                <span className="hidden sm:inline text-xs [@media(max-height:480px)]:text-[11px] font-bold text-[#fcd34d] mr-1">选择注码：</span>
                {STAKE_OPTIONS.map((opt) => {
                  const affordable = opt.amount <= coins;
                  const active = selectedStake === opt.amount;
                  return (
                    <button
                      key={opt.amount}
                      type="button"
                      disabled={!affordable}
                      onClick={(e) => {
                        if (e.detail > 0) e.currentTarget.blur();
                        handleSelectStake(opt.amount);
                      }}
                      className={`px-1.5 sm:px-2.5 py-1.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 border-2 text-xs [@media(max-height:480px)]:text-[11px] font-black transition-all flex items-center justify-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-[#f59e0b] text-[#2a150a] border-[#fef08a]'
                          : affordable
                            ? 'bg-[#2a150a] text-[#fde68a] border-[#92400e] hover:border-[#f59e0b] hover:bg-[#451a03]'
                            : 'bg-[#1f1008] text-[#78716c] border-[#442514] opacity-50 cursor-not-allowed'
                      }`}
                    >
                      <span>
                        {opt.amount === 0 ? (
                          <>
                            <span className="sm:hidden">免费</span>
                            <span className="hidden sm:inline">{opt.label}</span>
                          </>
                        ) : (
                          opt.amount
                        )}
                      </span>
                      <PixelUiIcon name="honey" size={11} />
                    </button>
                  );
                })}
              </div>

              {/* Deal / Next Hand Button */}
              <button
                ref={dealBtnRef}
                type="button"
                onClick={handleDeal}
                className="w-full justify-center sm:w-auto px-5 py-2 [@media(max-height:480px)]:px-3.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-xs border-2 border-[#fef08a] bg-gradient-to-b from-[#fbbf24] to-[#d97706] hover:from-[#fde047] hover:to-[#f59e0b] text-[#2a150a] font-black text-sm flex items-center gap-2 shadow-[0_3px_0_#2a150a] transition-transform active:translate-y-0.5 cursor-pointer"
              >
                <PixelUiIcon name="star" size={14} />
                <span>{phase === 'settled' ? '再来一局' : '发牌开局'}</span>
                <kbd className="hidden md:inline [@media(pointer:coarse)]:hidden text-[10px] px-1.5 py-0.5 bg-[#2a150a]/20 font-mono">
                  Space
                </kbd>
              </button>
            </div>
          )}
        </section>

        {/* ================================================================ */}
        {/* 4. Live Session Ledger, Streak Tracker & Keyboard Legend         */}
        {/* ================================================================ */}
        <footer className="shrink-0 px-3.5 py-1.5 bg-[#231107] border-t border-[#78350f] flex flex-wrap items-center justify-between gap-2 text-xs [@media(max-height:480px)]:hidden">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-bold">
            <span
              className={`flex items-center gap-1 ${
                stats.currentStreak >= 2 ? 'text-[#fde047]' : 'text-[#fb923c]'
              }`}
              title={`历史最高连胜：${stats.bestStreak}`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>
                连胜 <strong className="text-[#fde047]">×{stats.currentStreak}</strong>
                <span className="text-[10px] text-[#fdba74]/75 ml-1">(最高 ×{stats.bestStreak})</span>
              </span>
            </span>

            <span className="flex items-center gap-1 text-[#6ee7b7]">
              <Trophy className="w-3.5 h-3.5" />
              <span>
                胜场 <strong className="text-white">{stats.handsWon}</strong>
                <span className="text-[10px] text-[#a7f3d0]/70 ml-0.5">/{stats.handsPlayed}</span>
              </span>
            </span>

            <span className="flex items-center gap-1 text-[#fde047]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                天生 21 点 <strong>{stats.blackjacks}</strong>
              </span>
            </span>

            <span className="flex items-center gap-1 text-[#fcd34d]">
              <span>本场盈亏：</span>
              <strong
                className={`inline-flex items-center gap-1 ${
                  sessionNetProfit > 0
                    ? 'text-[#4ade80]'
                    : sessionNetProfit < 0
                      ? 'text-[#fb7185]'
                      : 'text-[#e7e5e4]'
                }`}
              >
                <span>{sessionNetProfit > 0 ? `+${sessionNetProfit}` : sessionNetProfit}</span>
                <PixelUiIcon name="honey" size={12} />
              </strong>
            </span>
          </div>

          <div className="hidden md:flex [@media(pointer:coarse)]:hidden items-center gap-2 text-[11px] text-[#d6b99c]/80 font-mono">
            <span>[H/Space]要牌</span>
            <span>[S]停牌</span>
            <span>[D]双倍</span>
            <span>[Space]发牌</span>
            <span>[1-4]注码</span>
            <span>[Esc]退出</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default FurryBlackjackModal;
