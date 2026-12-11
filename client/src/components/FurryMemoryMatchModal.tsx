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
import { SPECIES_OPTIONS, type CharacterConfig } from '../lib/character';
import { soundEngine } from '../lib/sound';
import { addTownHoneyCoins, getTownHoneyCoins } from '../lib/townEconomy';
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
  readonly emoji: string;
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
  readonly cardBackGlyph: string;
  readonly activeTabClass: string;
  readonly boardTintClass: string;
}

interface CardThemeDef {
  readonly id: string;
  readonly emoji: string;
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
}

interface ComboFeedback {
  id: number;
  emoji: string;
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
    emoji: '🌱',
    cols: 4,
    rows: 3,
    pairs: 6,
    baseReward: 20,
    threeStarMoves: 9,
    twoStarMoves: 13,
    threeStarSec: 35,
    twoStarSec: 60,
    cardBackFrom: '#1f4e3d',
    cardBackTo: '#133128',
    cardBackBorder: '#34d399',
    cardBackGlyph: '🌿',
    activeTabClass:
      'border-emerald-300 bg-gradient-to-b from-emerald-400/90 to-emerald-600/90 text-slate-950',
    boardTintClass: 'from-emerald-950/55 via-slate-950/60 to-teal-950/55 border-emerald-400/35',
  },
  {
    id: 'forest',
    label: '森林探险',
    shortLabel: '4×4 (8对)',
    emoji: '🌲',
    cols: 4,
    rows: 4,
    pairs: 8,
    baseReward: 38,
    threeStarMoves: 13,
    twoStarMoves: 18,
    threeStarSec: 55,
    twoStarSec: 90,
    cardBackFrom: '#164e63',
    cardBackTo: '#0f293a',
    cardBackBorder: '#38bdf8',
    cardBackGlyph: '🐾',
    activeTabClass:
      'border-sky-300 bg-gradient-to-b from-sky-400/90 to-cyan-600/90 text-slate-950',
    boardTintClass: 'from-cyan-950/55 via-slate-950/60 to-sky-950/55 border-sky-400/35',
  },
  {
    id: 'starry',
    label: '星夜秘境',
    shortLabel: '6×4 (12对)',
    emoji: '🌌',
    cols: 6,
    rows: 4,
    pairs: 12,
    baseReward: 65,
    threeStarMoves: 21,
    twoStarMoves: 29,
    threeStarSec: 95,
    twoStarSec: 150,
    cardBackFrom: '#3b1d6b',
    cardBackTo: '#1f103d',
    cardBackBorder: '#c084fc',
    cardBackGlyph: '✦',
    activeTabClass:
      'border-fuchsia-300 bg-gradient-to-b from-violet-400/90 to-fuchsia-600/90 text-white',
    boardTintClass: 'from-violet-950/55 via-slate-950/65 to-fuchsia-950/50 border-violet-400/40',
  },
  {
    id: 'abyss',
    label: '深渊记忆王',
    shortLabel: '6×6 (18对)',
    emoji: '👑',
    cols: 6,
    rows: 6,
    pairs: 18,
    baseReward: 110,
    threeStarMoves: 34,
    twoStarMoves: 46,
    threeStarSec: 165,
    twoStarSec: 250,
    cardBackFrom: '#581c3a',
    cardBackTo: '#290d1f',
    cardBackBorder: '#fbbf24',
    cardBackGlyph: '👑',
    activeTabClass:
      'border-amber-300 bg-gradient-to-b from-amber-400/95 to-rose-600/95 text-slate-950',
    boardTintClass: 'from-rose-950/55 via-slate-950/65 to-amber-950/45 border-amber-400/45',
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
    emoji: '🦊',
    label: '东东赤狐',
    accent: '#fb923c',
    bgFrom: '#fff1e6',
    bgTo: '#fdba74',
    border: '#ea580c',
    text: '#7c2d12',
    tag: '萌宠',
  },
  {
    id: 'corgi_coach',
    emoji: '🐶',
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
    emoji: '🐱',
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
    emoji: '🐰',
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
    emoji: '🐼',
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
    emoji: '🐺',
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
    emoji: '🐤',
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
    emoji: '🐉',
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
    emoji: '🍓',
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
    emoji: '🍯',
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
    emoji: '🌸',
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
    emoji: '🏮',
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
    emoji: '🚂',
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
    emoji: '⚔️',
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
    emoji: '👻',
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
    emoji: '🍜',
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
    emoji: '🔭',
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
    emoji: '🎁',
    label: '限定扭蛋',
    accent: '#e879f9',
    bgFrom: '#fae8ff',
    bgTo: '#f0abfc',
    border: '#c026d3',
    text: '#701a75',
    tag: '限定',
  },
] as const;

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
  if (!raw || typeof raw !== 'object') return createEmptyRecord();
  const obj = raw as Record<string, unknown>;
  const bestTimeSec =
    typeof obj.bestTimeSec === 'number' && Number.isFinite(obj.bestTimeSec) && obj.bestTimeSec >= 0
      ? Math.floor(obj.bestTimeSec)
      : null;
  const bestMoves =
    typeof obj.bestMoves === 'number' && Number.isFinite(obj.bestMoves) && obj.bestMoves > 0
      ? Math.floor(obj.bestMoves)
      : null;
  const rawStars = typeof obj.bestStars === 'number' ? Math.floor(obj.bestStars) : 0;
  const bestStars = (rawStars >= 3 ? 3 : rawStars === 2 ? 2 : rawStars === 1 ? 1 : 0) as
    | 0
    | 1
    | 2
    | 3;
  const clears =
    typeof obj.clears === 'number' && Number.isFinite(obj.clears) && obj.clears >= 0
      ? Math.floor(obj.clears)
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
    if (!parsed || typeof parsed !== 'object') return createDefaultSave();
    const obj = parsed as Record<string, unknown>;
    const rawRecs =
      obj.records && typeof obj.records === 'object'
        ? (obj.records as Record<string, unknown>)
        : {};
    return {
      records: {
        cozy: sanitizeRecord(rawRecs.cozy),
        forest: sanitizeRecord(rawRecs.forest),
        starry: sanitizeRecord(rawRecs.starry),
        abyss: sanitizeRecord(rawRecs.abyss),
      },
      totalClears:
        typeof obj.totalClears === 'number' && Number.isFinite(obj.totalClears) && obj.totalClears >= 0
          ? Math.floor(obj.totalClears)
          : 0,
      bestStreak:
        typeof obj.bestStreak === 'number' && Number.isFinite(obj.bestStreak) && obj.bestStreak >= 0
          ? Math.floor(obj.bestStreak)
          : 0,
    };
  } catch {
    return createDefaultSave();
  }
}

function saveMemoryBestSave(data: MemoryBestSave): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore private mode / quota errors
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
  const [difficultyId, setDifficultyId] = useState<DifficultyId>('cozy');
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
  const peekTimerRef = useRef<number | null>(null);
  const peekCountdownRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const matchPulseTimerRef = useRef<number | null>(null);
  const feedbackSeqRef = useRef(0);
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
    (emoji: string, text: string, subtext: string, tone: 'gold' | 'violet' | 'cyan') => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      feedbackSeqRef.current += 1;
      setFeedback({
        id: feedbackSeqRef.current,
        emoji,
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
      const cfg = DIFFICULTY_MAP[targetDiffId];
      setDifficultyId(targetDiffId);
      setCards(buildDeck(cfg));
      setStatus('ready');
      setSelectedUids([]);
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

  // Sync wallet & clean up timers safely when modal opens/closes
  useEffect(() => {
    if (open) {
      setHoneyCoins(getTownHoneyCoins());
      setBestSave(loadMemoryBestSave());
    } else {
      clearPendingTimers();
      setIsPeeking(false);
      setPeekMsLeft(0);
      setIsBusy(false);
      setMismatchUids((prevMismatch) => {
        if (prevMismatch.length > 0) {
          setCards((prevCards) =>
            prevCards.map((c) =>
              prevMismatch.includes(c.uid) && !c.matched ? { ...c, flipped: false } : c
            )
          );
          setSelectedUids([]);
        }
        return [];
      });
    }
  }, [open, clearPendingTimers]);

  useEffect(() => clearPendingTimers, [clearPendingTimers]);

  // Game clock ticking only while playing
  useEffect(() => {
    if (!open || status !== 'playing') return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, status]);

  const handleActivatePeek = useCallback(() => {
    if (status === 'won' || isBusy || isPeeking || peekCharges <= 0) return;

    soundEngine.playDoorOpen();
    if (status === 'ready') {
      setStatus('playing');
    }
    setPeekCharges((c) => Math.max(0, c - 1));
    setIsPeeking(true);
    setPeekMsLeft(PEEK_DURATION_MS);
    koiRef.current?.electricHit(0.38, 0.54, '#38bdf8', 10);
    showFeedback('👁️', '星光透视发动！', '全牌显形 1.5 秒，快记下配对位置', 'cyan');

    const startedAt = Date.now();
    if (peekCountdownRef.current !== null) {
      window.clearInterval(peekCountdownRef.current);
    }
    peekCountdownRef.current = window.setInterval(() => {
      const rem = Math.max(0, PEEK_DURATION_MS - (Date.now() - startedAt));
      setPeekMsLeft(rem);
      if (rem <= 0 && peekCountdownRef.current !== null) {
        window.clearInterval(peekCountdownRef.current);
        peekCountdownRef.current = null;
      }
    }, 80);

    if (peekTimerRef.current !== null) {
      window.clearTimeout(peekTimerRef.current);
    }
    peekTimerRef.current = window.setTimeout(() => {
      setIsPeeking(false);
      setPeekMsLeft(0);
      if (peekCountdownRef.current !== null) {
        window.clearInterval(peekCountdownRef.current);
        peekCountdownRef.current = null;
      }
      peekTimerRef.current = null;
    }, PEEK_DURATION_MS);
  }, [status, isBusy, isPeeking, peekCharges, showFeedback]);

  // Keyboard shortcuts: ESC closes modal, P triggers Peek Vision, R restarts board
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        onClose();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const key = e.key.toLowerCase();
      if (key === 'p' || key === ' ') {
        if (peekCharges > 0 && !isPeeking && !isBusy && status !== 'won') {
          e.preventDefault();
          handleActivatePeek();
        }
      } else if (key === 'r') {
        e.preventDefault();
        soundEngine.playClick();
        startBoard(difficultyId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, peekCharges, isPeeking, isBusy, status, handleActivatePeek, startBoard, difficultyId]);

  const handleCardClick = useCallback(
    (cardUid: string) => {
      if (status === 'won' || isBusy || isPeeking) return;

      const target = cards.find((c) => c.uid === cardUid);
      if (!target || target.matched || target.flipped) return;
      if (selectedUids.includes(cardUid)) return;

      if (status === 'ready') {
        setStatus('playing');
      }

      soundEngine.playClick();

      // Flip this card face-up
      const flippedCards = cards.map((c) =>
        c.uid === cardUid ? { ...c, flipped: true } : c
      );
      setCards(flippedCards);

      // First card of the pair
      if (selectedUids.length === 0) {
        setSelectedUids([cardUid]);
        return;
      }

      // Second card of the pair
      const firstUid = selectedUids[0];
      const firstCard = flippedCards.find((c) => c.uid === firstUid);
      if (!firstCard) {
        setSelectedUids([cardUid]);
        return;
      }

      const nextMoves = moves + 1;
      setMoves(nextMoves);

      if (firstCard.themeId === target.themeId) {
        // MATCH!
        const nextStreak = streak + 1;
        const nextMaxStreak = Math.max(maxStreak, nextStreak);
        const mult = computeComboMultiplier(nextStreak);
        const gainedPoints = Math.round(100 * mult);
        const nextScore = score + gainedPoints;
        const nextMatchedPairs = matchedPairs + 1;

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

        const updatedDeck = flippedCards.map((c) =>
          c.uid === firstUid || c.uid === cardUid
            ? { ...c, flipped: true, matched: true, justMatched: true }
            : { ...c, justMatched: false }
        );
        setCards(updatedDeck);

        if (matchPulseTimerRef.current !== null) {
          window.clearTimeout(matchPulseTimerRef.current);
        }
        matchPulseTimerRef.current = window.setTimeout(() => {
          setCards((prev) => prev.map((c) => (c.justMatched ? { ...c, justMatched: false } : c)));
          matchPulseTimerRef.current = null;
        }, 700);

        if (nextMatchedPairs >= difficulty.pairs) {
          // BOARD CLEARED!
          soundEngine.playSecretUnlock();
          setStatus('won');
          koiRef.current?.victoryShower(0.32, 0.72, 28);
          koiRef.current?.victoryShower(0.55, 0.68, 32);

          const stars = computeStarRating(difficulty, nextMoves, elapsedSec);
          const baseCoins = difficulty.baseReward;
          const starBonusCoins = stars === 3 ? 12 : stars === 2 ? 5 : 0;
          const streakBonusCoins = nextMaxStreak >= 2 ? Math.min(20, nextMaxStreak * 2) : 0;
          const totalCoins = baseCoins + starBonusCoins + streakBonusCoins;
          const nextWallet = addTownHoneyCoins(totalCoins);
          setHoneyCoins(nextWallet);

          // Persist best record
          const prevSave = loadMemoryBestSave();
          const prevRec = prevSave.records[difficulty.id];
          const isNewBestTime =
            prevRec.bestTimeSec === null || elapsedSec < prevRec.bestTimeSec;
          const isNewBestStars = stars > prevRec.bestStars;
          const nextRec: DifficultyRecord = {
            bestTimeSec:
              prevRec.bestTimeSec === null
                ? elapsedSec
                : Math.min(prevRec.bestTimeSec, elapsedSec),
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
          saveMemoryBestSave(nextSave);
          setBestSave(nextSave);

          setVictory({
            difficulty,
            elapsedSec,
            moves: nextMoves,
            maxStreak: nextMaxStreak,
            score: nextScore,
            stars,
            baseCoins,
            starBonusCoins,
            streakBonusCoins,
            totalCoins,
            isNewBestTime,
            isNewBestStars,
          });
        } else {
          if (nextStreak >= 3) {
            soundEngine.playHeal();
            showFeedback(
              target.theme.emoji,
              `${nextStreak} 连击 · ×${mult.toFixed(1)}！`,
              `${target.theme.label} 配对成功 +${gainedPoints} 分`,
              'violet'
            );
          } else if (nextStreak === 2) {
            soundEngine.playHeal();
            showFeedback(
              target.theme.emoji,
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
        setStreak(0);
        setSelectedUids([firstUid, cardUid]);
        setMismatchUids([firstUid, cardUid]);
        setIsBusy(true);
        soundEngine.playHit();
        emitCardBurst(firstUid, '#94a3b8', { kind: 'ember', count: 6, speed: 68 });
        emitCardBurst(cardUid, '#94a3b8', { kind: 'ember', count: 6, speed: 68 });

        mismatchTimerRef.current = window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c) =>
              c.uid === firstUid || c.uid === cardUid ? { ...c, flipped: false } : c
            )
          );
          setSelectedUids([]);
          setMismatchUids([]);
          setIsBusy(false);
          mismatchTimerRef.current = null;
        }, MISMATCH_DELAY_MS);
      }
    },
    [
      status,
      isBusy,
      isPeeking,
      cards,
      selectedUids,
      moves,
      streak,
      maxStreak,
      score,
      matchedPairs,
      difficulty,
      elapsedSec,
      emitCardBurst,
      showFeedback,
    ]
  );

  const playerSpecies = useMemo(
    () => SPECIES_OPTIONS.find((s) => s.id === character.species) ?? SPECIES_OPTIONS[1],
    [character.species]
  );

  const currentRecord = bestSave.records[difficultyId];
  const progressPct = Math.round((matchedPairs / difficulty.pairs) * 100);
  const currentComboMult = computeComboMultiplier(streak);
  const liveProjectedStars = useMemo(
    () => computeStarRating(difficulty, Math.max(moves, difficulty.pairs), elapsedSec),
    [difficulty, moves, elapsedSec]
  );

  // Adaptive card sizing tuned so every difficulty (including 6×6) fits inside 1280×800 without scroll
  const cardLayout = useMemo(() => {
    switch (difficultyId) {
      case 'cozy':
        return {
          gridClass: 'grid-cols-4 gap-2.5 sm:gap-3',
          maxWidthClass: 'max-w-[540px]',
          heightClass: 'h-[118px] sm:h-[138px]',
          emojiClass: 'text-4xl sm:text-5xl',
          labelClass: 'text-xs sm:text-[13px]',
          showTag: true,
        };
      case 'forest':
        return {
          gridClass: 'grid-cols-4 gap-2 sm:gap-2.5',
          maxWidthClass: 'max-w-[520px]',
          heightClass: 'h-[98px] sm:h-[116px]',
          emojiClass: 'text-3xl sm:text-4xl',
          labelClass: 'text-[11px] sm:text-xs',
          showTag: true,
        };
      case 'starry':
        return {
          gridClass: 'grid-cols-6 gap-1.5 sm:gap-2',
          maxWidthClass: 'max-w-[590px]',
          heightClass: 'h-[96px] sm:h-[112px]',
          emojiClass: 'text-2xl sm:text-3xl',
          labelClass: 'text-[10px] sm:text-[11px]',
          showTag: false,
        };
      case 'abyss':
        return {
          gridClass: 'grid-cols-6 gap-1.5',
          maxWidthClass: 'max-w-[580px]',
          heightClass: 'h-[72px] sm:h-[82px]',
          emojiClass: 'text-xl sm:text-2xl',
          labelClass: 'text-[9px] sm:text-[10px]',
          showTag: false,
        };
    }
  }, [difficultyId]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 backdrop-blur-sm p-2 sm:p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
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
      `}</style>

      <div
        role="dialog"
        aria-modal="true"
        aria-label="福瑞像素记忆翻牌大挑战"
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden rounded-2xl border-2 border-amber-400/80 bg-gradient-to-br from-[#23152a] via-[#181326] to-[#121a2a] text-amber-50 shadow-2xl"
      >
        <KoiParticleOverlay ref={koiRef} />
        {/* Floating Combo / Skill Toast */}
        {feedback && (
          <div
            key={feedback.id}
            className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3"
          >
            <div
              className={`fmm-toast-in flex items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold shadow-lg ${
                feedback.tone === 'cyan'
                  ? 'border-cyan-300/90 bg-gradient-to-r from-cyan-950/95 via-sky-950/95 to-indigo-950/95 text-cyan-100'
                  : feedback.tone === 'violet'
                    ? 'border-fuchsia-300/90 bg-gradient-to-r from-violet-950/95 via-fuchsia-950/95 to-amber-950/95 text-amber-100'
                    : 'border-amber-300/90 bg-gradient-to-r from-[#3f2209]/95 to-[#2b1538]/95 text-amber-100'
              }`}
            >
              <span className="text-base leading-none">{feedback.emoji}</span>
              <span>{feedback.text}</span>
              <span className="hidden sm:inline text-[11px] font-semibold opacity-85">
                · {feedback.subtext}
              </span>
            </div>
          </div>
        )}

        {/* Top Header Bar */}
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2 border-b border-amber-400/35 bg-gradient-to-r from-[#351b38]/95 via-[#241638]/95 to-[#18223a]/95 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-amber-300/75 bg-gradient-to-br from-fuchsia-500/30 to-amber-500/30 text-xl shrink-0">
              🃏
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base md:text-lg font-extrabold tracking-wide text-amber-100 truncate">
                  福瑞像素记忆翻牌大挑战
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-fuchsia-300/50 bg-fuchsia-500/15 px-2 py-0.5 text-[11px] font-bold text-fuchsia-200">
                  <Sparkles className="w-3 h-3" /> 18 组福瑞与小镇图鉴
                </span>
              </div>
              <p className="text-[11px] text-amber-200/75 truncate">
                {playerSpecies.emoji} {character.nickname} · 连击翻倍加分 · 通关赢取小镇统一蜜罐币
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="flex items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-950/75 px-2.5 py-1 text-xs sm:text-sm font-extrabold text-amber-200"
              title="小镇统一蜜罐币余额"
            >
              <span>🍯</span>
              <span>{honeyCoins}</span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 rounded-xl border border-violet-400/45 bg-violet-950/65 px-2.5 py-1 text-xs font-bold text-violet-100">
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              <span>通关 {bestSave.totalClears} 次</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-300/45 bg-slate-900/75 text-amber-100 hover:bg-rose-600/85 hover:border-rose-300 transition-colors cursor-pointer"
              title="关闭 (ESC)"
              aria-label="关闭福瑞像素记忆翻牌大挑战"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Difficulty Selector Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 px-3 sm:px-4 py-2 border-b border-white/10 bg-slate-950/45 shrink-0">
          {DIFFICULTIES.map((diff) => {
            const active = diff.id === difficultyId;
            const rec = bestSave.records[diff.id];
            return (
              <button
                key={diff.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  startBoard(diff.id);
                }}
                className={`group flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-left transition-all cursor-pointer ${
                  active
                    ? `${diff.activeTabClass} shadow-md`
                    : 'border-white/15 bg-slate-900/70 text-slate-200 hover:border-amber-300/50 hover:bg-slate-800/80'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-xs font-extrabold truncate">
                    <span>{diff.emoji}</span>
                    <span className="truncate">{diff.label}</span>
                  </div>
                  <div
                    className={`text-[10px] font-bold truncate ${
                      active ? 'opacity-90' : 'text-slate-400'
                    }`}
                  >
                    {diff.shortLabel} · +{diff.baseReward} 🍯
                  </div>
                </div>
                <div className="flex flex-col items-end shrink-0">
                  <div className="flex items-center gap-0.5 text-[10px] leading-none">
                    {[1, 2, 3].map((s) => (
                      <span
                        key={s}
                        className={
                          rec.bestStars >= s
                            ? active
                              ? 'text-amber-950'
                              : 'text-amber-300'
                            : active
                              ? 'opacity-30'
                              : 'text-slate-600'
                        }
                      >
                        ★
                      </span>
                    ))}
                  </div>
                  {rec.bestTimeSec !== null && (
                    <span
                      className={`text-[9px] font-mono font-bold mt-0.5 ${
                        active ? 'opacity-85' : 'text-slate-400'
                      }`}
                    >
                      {formatTime(rec.bestTimeSec)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Main Content Area: Board (left) + Control & Stats Sidebar (right) */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-3 p-3 sm:p-3.5 overflow-y-auto md:overflow-hidden">
          {/* Card Board Arena */}
          <div
            className={`relative flex-1 min-w-0 flex flex-col items-center justify-center rounded-2xl border bg-gradient-to-br p-2.5 sm:p-3 ${difficulty.boardTintClass}`}
          >
            {/* Peek Active Banner */}
            {isPeeking && (
              <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full border border-cyan-300/85 bg-cyan-950/90 px-3 py-0.5 text-[11px] font-extrabold text-cyan-100">
                <Eye className="w-3.5 h-3.5 text-cyan-300" />
                <span>星光透视中 {(peekMsLeft / 1000).toFixed(1)}s</span>
              </div>
            )}

            {/* 3D Memory Grid */}
            <div className={`w-full ${cardLayout.maxWidthClass} grid ${cardLayout.gridClass}`}>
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
                        className="fmm-card-face flex flex-col items-center justify-center rounded-xl border-2 transition-transform duration-150 group-hover:scale-[1.03] group-active:scale-[0.97] overflow-hidden"
                        style={{
                          background: `linear-gradient(145deg, ${difficulty.cardBackFrom} 0%, ${difficulty.cardBackTo} 100%)`,
                          borderColor: difficulty.cardBackBorder,
                        }}
                      >
                        {/* Subtle Pixel-Tile Pattern Overlay */}
                        <div
                          className="pointer-events-none absolute inset-1 rounded-lg border border-white/15 opacity-80"
                          style={{
                            backgroundImage:
                              'radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)',
                            backgroundSize: '8px 8px',
                          }}
                        />
                        <span
                          className={`relative z-10 leading-none drop-shadow ${
                            difficultyId === 'abyss' ? 'text-lg' : 'text-2xl'
                          }`}
                        >
                          {difficulty.cardBackGlyph}
                        </span>
                        {difficultyId !== 'abyss' && (
                          <span className="relative z-10 mt-1 text-[9px] font-extrabold tracking-widest uppercase text-white/65">
                            FURRY
                          </span>
                        )}
                      </div>

                      {/* CARD FRONT (Revealed) */}
                      <div
                        className={`fmm-card-face fmm-card-front flex flex-col items-center justify-center rounded-xl border-2 overflow-hidden px-1 ${
                          card.matched
                            ? 'ring-2 ring-amber-300/95 ring-offset-1 ring-offset-slate-950'
                            : isMismatch
                              ? 'ring-2 ring-rose-400'
                              : isPeekRevealed
                                ? 'fmm-peek-ring ring-2 ring-cyan-300/90'
                                : ''
                        }`}
                        style={{
                          background: `linear-gradient(155deg, ${card.theme.bgFrom} 0%, ${card.theme.bgTo} 100%)`,
                          borderColor: card.matched
                            ? '#fbbf24'
                            : isMismatch
                              ? '#fb7185'
                              : isPeekRevealed
                                ? '#38bdf8'
                                : card.theme.border,
                        }}
                      >
                        {/* Golden Shimmer Sheen on Matched Cards */}
                        {card.matched && (
                          <>
                            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
                              <div
                                className="fmm-gold-sheen absolute inset-y-0 w-1/2"
                                style={{
                                  background:
                                    'linear-gradient(90deg, transparent, rgba(254,240,138,0.68), transparent)',
                                }}
                              />
                            </div>
                            <span className="pointer-events-none absolute top-0.5 right-1 text-[10px] leading-none">
                              ✨
                            </span>
                          </>
                        )}

                        {cardLayout.showTag && (
                          <span
                            className="pointer-events-none absolute top-1 left-1 rounded px-1 py-0.5 text-[9px] font-extrabold leading-none"
                            style={{
                              backgroundColor: 'rgba(255,255,255,0.65)',
                              color: card.theme.text,
                            }}
                          >
                            {card.theme.tag}
                          </span>
                        )}

                        <span className={`relative z-10 leading-none ${cardLayout.emojiClass}`}>
                          {card.theme.emoji}
                        </span>
                        <span
                          className={`relative z-10 mt-1 font-extrabold leading-tight text-center truncate max-w-full px-0.5 ${cardLayout.labelClass}`}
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

            {/* Victory Celebration Overlay */}
            {victory && (
              <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-slate-950/82 backdrop-blur-[3px] p-3">
                <div className="fmm-toast-in w-full max-w-md rounded-2xl border-2 border-amber-300/90 bg-gradient-to-b from-[#2e1a3a] via-[#1e1530] to-[#151828] p-4 sm:p-5 text-center shadow-2xl">
                  <div className="flex items-center justify-center gap-1.5 text-2xl sm:text-3xl mb-1">
                    {[1, 2, 3].map((s) => (
                      <span
                        key={s}
                        className={
                          victory.stars >= s
                            ? 'text-amber-300 scale-110 transition-transform'
                            : 'text-slate-600'
                        }
                      >
                        ⭐
                      </span>
                    ))}
                  </div>
                  <h3 className="text-lg sm:text-xl font-extrabold text-amber-100">
                    {victory.difficulty.emoji} {victory.difficulty.label} · 记忆通关！
                  </h3>
                  <p className="text-xs text-amber-200/80 mt-0.5">
                    {victory.stars === 3
                      ? '超凡像素记忆力！满分三星收入囊中！'
                      : victory.stars === 2
                        ? '表现出色！再快一点就能冲刺三星啦！'
                        : '顺利通关！多用连击可赢更高积分与星级！'}
                  </p>

                  {/* Stats Summary Grid */}
                  <div className="grid grid-cols-3 gap-2 mt-3">
                    <div className="rounded-xl border border-white/15 bg-slate-900/75 px-2 py-2">
                      <div className="text-[10px] text-slate-400 font-semibold">通关用时</div>
                      <div className="text-sm font-extrabold font-mono text-sky-200">
                        {formatTime(victory.elapsedSec)}
                      </div>
                      {victory.isNewBestTime && (
                        <div className="text-[9px] font-bold text-emerald-300">新纪录!</div>
                      )}
                    </div>
                    <div className="rounded-xl border border-white/15 bg-slate-900/75 px-2 py-2">
                      <div className="text-[10px] text-slate-400 font-semibold">翻牌步数</div>
                      <div className="text-sm font-extrabold font-mono text-amber-200">
                        {victory.moves} 步
                      </div>
                      <div className="text-[9px] text-slate-400">
                        最高 {victory.maxStreak} 连击
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-slate-900/75 px-2 py-2">
                      <div className="text-[10px] text-slate-400 font-semibold">本局总分</div>
                      <div className="text-sm font-extrabold font-mono text-fuchsia-200">
                        {victory.score}
                      </div>
                      {victory.isNewBestStars && (
                        <div className="text-[9px] font-bold text-amber-300">星级提升!</div>
                      )}
                    </div>
                  </div>

                  {/* Honey Coin Reward Breakdown */}
                  <div className="mt-3 rounded-xl border border-amber-400/50 bg-amber-950/45 px-3 py-2.5 text-left text-xs space-y-1">
                    <div className="flex items-center justify-between text-amber-100/90">
                      <span>基础通关奖励</span>
                      <span className="font-bold text-amber-200">+{victory.baseCoins} 🍯</span>
                    </div>
                    {victory.starBonusCoins > 0 && (
                      <div className="flex items-center justify-between text-amber-100/90">
                        <span>{victory.stars} 星效率加成</span>
                        <span className="font-bold text-amber-200">
                          +{victory.starBonusCoins} 🍯
                        </span>
                      </div>
                    )}
                    {victory.streakBonusCoins > 0 && (
                      <div className="flex items-center justify-between text-amber-100/90">
                        <span>{victory.maxStreak} 连击倍率奖励</span>
                        <span className="font-bold text-amber-200">
                          +{victory.streakBonusCoins} 🍯
                        </span>
                      </div>
                    )}
                    <div className="pt-1 border-t border-amber-300/30 flex items-center justify-between font-extrabold text-sm text-amber-200">
                      <span>已存入小镇钱包</span>
                      <span>+{victory.totalCoins} 🍯</span>
                    </div>
                  </div>

                  {/* Next Actions */}
                  <div className="mt-3.5 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        startBoard(difficultyId);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300/75 bg-gradient-to-b from-amber-400 to-amber-600 px-3 py-2 text-xs sm:text-sm font-extrabold text-slate-950 hover:brightness-110 transition cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      再来一局
                    </button>
                    {difficultyId !== 'abyss' && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          const nextOrder: DifficultyId[] = ['cozy', 'forest', 'starry', 'abyss'];
                          const nextIdx = nextOrder.indexOf(difficultyId) + 1;
                          startBoard(nextOrder[Math.min(nextIdx, nextOrder.length - 1)]);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-fuchsia-300/75 bg-gradient-to-b from-violet-500 to-fuchsia-600 px-3 py-2 text-xs sm:text-sm font-extrabold text-white hover:brightness-110 transition cursor-pointer"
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

          {/* Right HUD & Skill Panel */}
          <div className="w-full md:w-[238px] shrink-0 flex flex-col gap-2.5">
            {/* Live Match Stats */}
            <div className="rounded-2xl border border-white/12 bg-slate-900/70 p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-sky-400/25 bg-sky-950/35 px-2.5 py-2">
                  <div className="flex items-center gap-1 text-[10px] font-bold text-sky-300/85">
                    <Clock className="w-3 h-3" /> 用时
                  </div>
                  <div className="text-base font-extrabold font-mono text-sky-100 mt-0.5">
                    {formatTime(elapsedSec)}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-400/25 bg-amber-950/35 px-2.5 py-2">
                  <div className="flex items-center gap-1 text-[10px] font-bold text-amber-300/85">
                    <Zap className="w-3 h-3" /> 翻牌步数
                  </div>
                  <div className="text-base font-extrabold font-mono text-amber-100 mt-0.5">
                    {moves}
                  </div>
                </div>
              </div>

              {/* Pair Progress Bar */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-200 mb-1">
                  <span>已配对进度</span>
                  <span className="font-mono text-emerald-300">
                    {matchedPairs} / {difficulty.pairs} 对
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden border border-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-fuchsia-400 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Combo Streak & Score */}
              <div className="flex items-center justify-between rounded-xl border border-fuchsia-400/30 bg-fuchsia-950/35 px-2.5 py-2">
                <div>
                  <div className="flex items-center gap-1 text-[10px] font-bold text-fuchsia-200/85">
                    <Flame className="w-3 h-3 text-orange-400" /> 连击倍率
                  </div>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span
                      className={`text-base font-extrabold font-mono ${
                        streak >= 2 ? 'text-amber-300' : 'text-slate-300'
                      }`}
                    >
                      {streak > 0 ? `${streak} 连击` : '待触发'}
                    </span>
                    <span className="text-[11px] font-extrabold text-fuchsia-300">
                      ×{currentComboMult.toFixed(1)}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold text-slate-400">当前积分</div>
                  <div className="text-base font-extrabold font-mono text-amber-100">{score}</div>
                </div>
              </div>
            </div>

            {/* Peek Vision Skill Card */}
            <div className="rounded-2xl border border-cyan-400/35 bg-gradient-to-b from-cyan-950/45 to-indigo-950/45 p-3">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-cyan-100">
                  <span>👁️</span>
                  <span>星光透视技能</span>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    peekCharges > 0
                      ? 'bg-cyan-400/25 border border-cyan-300/60 text-cyan-200'
                      : 'bg-slate-800 border border-slate-600 text-slate-400'
                  }`}
                >
                  剩余 {peekCharges} 次
                </span>
              </div>
              <p className="text-[11px] text-cyan-100/75 leading-relaxed mb-2">
                短暂翻开全部未配对卡牌 <span className="font-bold text-cyan-200">1.5 秒</span>
                ，每局免费 1 次（快捷键 <kbd className="rounded bg-slate-800 px-1 text-[10px]">P</kbd>）。
              </p>
              <button
                type="button"
                disabled={peekCharges <= 0 || isPeeking || isBusy || status === 'won'}
                onClick={handleActivatePeek}
                className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                  isPeeking
                    ? 'border-cyan-300 bg-cyan-500/30 text-cyan-100'
                    : peekCharges > 0 && status !== 'won'
                      ? 'border-cyan-300/80 bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 hover:brightness-110'
                      : 'border-slate-700 bg-slate-800/70 text-slate-500 cursor-not-allowed'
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
            <div className="rounded-2xl border border-white/12 bg-slate-900/70 p-3 space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 font-extrabold text-amber-200">
                  <Star className="w-3.5 h-3.5 text-amber-300" />
                  三星评分目标
                </span>
                <span className="text-xs leading-none">
                  {[1, 2, 3].map((s) => (
                    <span
                      key={s}
                      className={liveProjectedStars >= s ? 'text-amber-300' : 'text-slate-600'}
                    >
                      ★
                    </span>
                  ))}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>⭐⭐⭐ 条件</span>
                <span className="font-mono font-bold text-amber-200">
                  ≤{difficulty.threeStarMoves}步 · ≤{formatTime(difficulty.threeStarSec)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>⭐⭐ 条件</span>
                <span className="font-mono">
                  ≤{difficulty.twoStarMoves}步 · ≤{formatTime(difficulty.twoStarSec)}
                </span>
              </div>

              <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                <span className="text-slate-400">本难度最佳</span>
                <span className="font-mono font-bold text-emerald-300">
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
                onClick={() => {
                  soundEngine.playClick();
                  startBoard(difficultyId);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-500/20 px-3 py-2 text-xs font-extrabold text-amber-100 hover:bg-amber-500/30 transition cursor-pointer"
                title="重新洗牌 (快捷键 R)"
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
                className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-slate-800/80 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 transition cursor-pointer"
              >
                返回
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
