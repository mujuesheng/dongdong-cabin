import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import 'katex/dist/katex.min.css';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Flame,
  GraduationCap,
  Lightbulb,
  ListTree,
  RotateCcw,
  Scissors,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import gaokaoCurriculumRaw from '../data/gaokaoCurriculum.json';
import { type CharacterConfig } from '../lib/character';
import {
  GAOKAO_QUESTIONS_BY_SUBJECT,
  GAOKAO_QUIZ_BANK,
  GAOKAO_STUDY_PLANS,
  SUBJECT_BOSSES,
  getChapterCheatCard,
  getFirstMasteryReward,
  getGaokaoLevelInfo,
  type GaokaoQuestion,
  type GaokaoSubjectId,
} from '../lib/gaokaoQuizBank';
import { soundEngine } from '../lib/sound';
import { addTownHoneyCoins, getTownHoneyCoins } from '../lib/townEconomy';
import { GaokaoRichText } from './GaokaoRichText';
import { GaokaoCheatCardBanner, GaokaoDeepExplanationCard } from './GaokaoStudyWidgets';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

// ============================================================================
// Curriculum JSON Types
// ============================================================================

interface CurriculumChapter {
  id: string;
  order: number;
  filename: string;
  shortTitle: string;
  title: string;
  target: string;
  goal: string;
  kind: string;
  markdown: string;
}

interface CurriculumSubject {
  id: GaokaoSubjectId;
  name: string;
  examTag: string;
  emoji: string;
  color: string;
  targetScore: string;
  slogan: string;
  chapterCount: number;
  chapters: CurriculumChapter[];
}

interface GaokaoCurriculumData {
  generatedAt: string;
  totalSubjects: number;
  totalChapters: number;
  subjects: CurriculumSubject[];
}

const CURRICULUM = gaokaoCurriculumRaw as unknown as GaokaoCurriculumData;

const SUBJECT_LIST: readonly CurriculumSubject[] = CURRICULUM.subjects;
const SUBJECT_BY_ID: Readonly<Record<GaokaoSubjectId, CurriculumSubject>> =
  SUBJECT_LIST.reduce(
    (acc, s) => {
      acc[s.id] = s;
      return acc;
    },
    {} as Record<GaokaoSubjectId, CurriculumSubject>,
  );

const SUBJECT_ICON_MAP: Readonly<Record<GaokaoSubjectId, PixelUiIconName>> = {
  math: 'cube3d',
  physics: 'sparkle',
  chemistry: 'wand',
  biology: 'spring',
  english: 'notes',
  chinese: 'book',
};

const BOSS_ICON_MAP: Readonly<Record<GaokaoSubjectId, PixelUiIconName>> = {
  math: 'crown',
  physics: 'shield',
  chemistry: 'firework',
  biology: 'dungeon',
  english: 'paw',
  chinese: 'skull',
};

const RAW_EMOJI_RE =
  /[\u{1F300}-\u{1FAFF}\u{23F0}-\u{23FF}\u{2600}-\u{27BF}\u{2B50}\uFE0F\u200D]/gu;

function cleanUiCopy(text: string): string {
  return text
    .replace(RAW_EMOJI_RE, (ch) => (ch === '★' || ch === '✦' || ch === '✓' ? ch : ''))
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const SUBJECT_STYLE: Readonly<
  Record<
    GaokaoSubjectId,
    {
      border: string;
      activeBg: string;
      pillBg: string;
      text: string;
      bar: string;
      fullScore: number;
    }
  >
> = {
  math: {
    border: 'border-sky-400/60',
    activeBg: 'bg-sky-500/20',
    pillBg: 'bg-sky-500/15',
    text: 'text-sky-200',
    bar: 'bg-sky-400',
    fullScore: 150,
  },
  physics: {
    border: 'border-violet-400/60',
    activeBg: 'bg-violet-500/20',
    pillBg: 'bg-violet-500/15',
    text: 'text-violet-200',
    bar: 'bg-violet-400',
    fullScore: 100,
  },
  chemistry: {
    border: 'border-emerald-400/60',
    activeBg: 'bg-emerald-500/20',
    pillBg: 'bg-emerald-500/15',
    text: 'text-emerald-200',
    bar: 'bg-emerald-400',
    fullScore: 100,
  },
  biology: {
    border: 'border-green-400/60',
    activeBg: 'bg-green-500/20',
    pillBg: 'bg-green-500/15',
    text: 'text-green-200',
    bar: 'bg-green-400',
    fullScore: 100,
  },
  english: {
    border: 'border-amber-400/60',
    activeBg: 'bg-amber-500/20',
    pillBg: 'bg-amber-500/15',
    text: 'text-amber-200',
    bar: 'bg-amber-400',
    fullScore: 150,
  },
  chinese: {
    border: 'border-rose-400/60',
    activeBg: 'bg-rose-500/20',
    pillBg: 'bg-rose-500/15',
    text: 'text-rose-200',
    bar: 'bg-rose-400',
    fullScore: 150,
  },
};

// ============================================================================
// Persistent Save State & Economy Constants (High-ROI Loop)
// ============================================================================

const STORAGE_KEY = 'dongdong_gaokao_academy_v1';
const DAILY_REWARDED_RUN_CAP = 12;
const LESSON_CHECKIN_COINS = 15;
const LESSON_CHECKIN_XP = 35;
const CHAPTER_CHEST_COINS = 35;
const CHAPTER_CHEST_XP = 80;
const DAILY_CHEST_COINS = 60;
const DAILY_CHEST_XP = 100;
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

type AcademyTab = 'study' | 'plan' | 'blitz' | 'wrong';
type StudyViewMode = 'split' | 'lesson' | 'quiz';
type DifficultyFilter = 0 | 1 | 2 | 3; // 0 = all
type DeckFilterMode = 'unmastered' | 'all';

interface GaokaoAcademySave {
  readChapterIds: string[];
  masteredQuestionIds: string[];
  wrongQuestionIds: string[];
  claimedChapterChestIds: string[];
  xp: number;
  streak: number;
  bestStreak: number;
  bossesDefeated: number;
  blitzCompleted: number;
  chosenPlan: 'plan30' | 'plan60' | 'plan90';
  dailyDate: string;
  dailyReadCount: number;
  dailyQuizCount: number;
  dailyReviewCount: number;
  dailyRewardedRunCount: number;
  dailyRewardClaimedDate: string;
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayRewardedRuns(s: GaokaoAcademySave): number {
  return s.dailyDate === getTodayKey() ? s.dailyRewardedRunCount : 0;
}

function createDefaultSave(): GaokaoAcademySave {
  return {
    readChapterIds: [],
    masteredQuestionIds: [],
    wrongQuestionIds: [],
    claimedChapterChestIds: [],
    xp: 0,
    streak: 0,
    bestStreak: 0,
    bossesDefeated: 0,
    blitzCompleted: 0,
    chosenPlan: 'plan30',
    dailyDate: getTodayKey(),
    dailyReadCount: 0,
    dailyQuizCount: 0,
    dailyReviewCount: 0,
    dailyRewardedRunCount: 0,
    dailyRewardClaimedDate: '',
  };
}

function loadSave(): GaokaoAcademySave {
  const base = createDefaultSave();
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<GaokaoAcademySave>;
    const today = getTodayKey();
    const sameDay = parsed.dailyDate === today;
    return {
      readChapterIds: Array.isArray(parsed.readChapterIds) ? parsed.readChapterIds : [],
      masteredQuestionIds: Array.isArray(parsed.masteredQuestionIds)
        ? parsed.masteredQuestionIds
        : [],
      wrongQuestionIds: Array.isArray(parsed.wrongQuestionIds) ? parsed.wrongQuestionIds : [],
      claimedChapterChestIds: Array.isArray(parsed.claimedChapterChestIds)
        ? parsed.claimedChapterChestIds
        : [],
      xp: typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, parsed.xp) : 0,
      streak: typeof parsed.streak === 'number' ? Math.max(0, parsed.streak) : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? Math.max(0, parsed.bestStreak) : 0,
      bossesDefeated:
        typeof parsed.bossesDefeated === 'number' ? Math.max(0, parsed.bossesDefeated) : 0,
      blitzCompleted:
        typeof parsed.blitzCompleted === 'number' ? Math.max(0, parsed.blitzCompleted) : 0,
      chosenPlan:
        parsed.chosenPlan === 'plan30' ||
        parsed.chosenPlan === 'plan60' ||
        parsed.chosenPlan === 'plan90'
          ? parsed.chosenPlan
          : 'plan30',
      dailyDate: today,
      dailyReadCount: sameDay && typeof parsed.dailyReadCount === 'number' ? parsed.dailyReadCount : 0,
      dailyQuizCount: sameDay && typeof parsed.dailyQuizCount === 'number' ? parsed.dailyQuizCount : 0,
      dailyReviewCount:
        sameDay && typeof parsed.dailyReviewCount === 'number' ? parsed.dailyReviewCount : 0,
      dailyRewardedRunCount:
        sameDay &&
        typeof parsed.dailyRewardedRunCount === 'number' &&
        Number.isFinite(parsed.dailyRewardedRunCount)
          ? Math.max(0, Math.floor(parsed.dailyRewardedRunCount))
          : 0,
      dailyRewardClaimedDate:
        typeof parsed.dailyRewardClaimedDate === 'string' ? parsed.dailyRewardClaimedDate : '',
    };
  } catch {
    return base;
  }
}

function persistSave(save: GaokaoAcademySave): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore restricted storage
  }
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function difficultyBadge(d: 1 | 2 | 3): { label: string; cls: string } {
  if (d === 1) {
    return {
      label: '★ 送分必拿',
      cls: 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200',
    };
  }
  if (d === 2) {
    return {
      label: '★★ 母题稳拿',
      cls: 'border-amber-400/55 bg-amber-500/15 text-amber-200',
    };
  }
  return {
    label: '★★★ 冲刺拔高',
    cls: 'border-fuchsia-400/55 bg-fuchsia-500/15 text-fuchsia-200',
  };
}

function estimateGaokaoScore(save: GaokaoAcademySave): {
  total: number;
  bySubject: Record<GaokaoSubjectId, number>;
} {
  const readSet = new Set(save.readChapterIds);
  const masteredSet = new Set(save.masteredQuestionIds);
  const bySubject = {} as Record<GaokaoSubjectId, number>;
  let total = 0;

  for (const sub of SUBJECT_LIST) {
    const full = SUBJECT_STYLE[sub.id].fullScore;
    const base = Math.round(full * 0.28);
    const readCount = sub.chapters.filter((c) => readSet.has(c.id)).length;
    const subQs = GAOKAO_QUESTIONS_BY_SUBJECT[sub.id];
    const masteredCount = subQs.filter((q) => masteredSet.has(q.id)).length;

    const readRatio = sub.chapters.length > 0 ? readCount / sub.chapters.length : 0;
    const quizRatio = subQs.length > 0 ? masteredCount / subQs.length : 0;
    const gain = Math.round(full * 0.64 * (readRatio * 0.35 + quizRatio * 0.65));
    const est = Math.min(full, base + gain);
    bySubject[sub.id] = est;
    total += est;
  }

  return { total, bySubject };
}

function buildChapterBattleDeck(
  subjectId: GaokaoSubjectId,
  chapterId: string,
  masteredIds: Set<string>,
  diffFilter: DifficultyFilter = 0,
  deckMode: DeckFilterMode = 'unmastered',
): GaokaoQuestion[] {
  const exactAll = GAOKAO_QUESTIONS_BY_SUBJECT[subjectId].filter((q) => q.chapterId === chapterId);
  let pool = diffFilter === 0 ? exactAll : exactAll.filter((q) => q.difficulty === diffFilter);
  // If difficulty filter yields 0 in this chapter, fall back to all questions in this chapter
  if (pool.length === 0) {
    pool = exactAll;
  }

  const sortOrder = (list: readonly GaokaoQuestion[]) =>
    [...list].sort((a, b) => {
      if (deckMode === 'unmastered') {
        const am = masteredIds.has(a.id) ? 1 : 0;
        const bm = masteredIds.has(b.id) ? 1 : 0;
        if (am !== bm) return am - bm;
      }
      return a.difficulty - b.difficulty;
    });

  const ordered = sortOrder(pool);
  // Up to 8 questions per chapter battle deck (covers every chapter cleanly without overwhelming)
  return ordered.slice(0, 8);
}

function buildBlitzDeck(masteredIds: Set<string>): GaokaoQuestion[] {
  const deck: GaokaoQuestion[] = [];
  for (const sub of SUBJECT_LIST) {
    const qs = GAOKAO_QUESTIONS_BY_SUBJECT[sub.id];
    const unmastered = qs.filter((q) => !masteredIds.has(q.id));
    const beginnerUnmastered = unmastered.filter((q) => q.difficulty <= 2);
    const pool =
      beginnerUnmastered.length > 0
        ? beginnerUnmastered
        : unmastered.length > 0
          ? unmastered
          : qs;
    deck.push(pickRandom(pool));
  }
  return shuffle(deck);
}

// ============================================================================
// Component Props & Main Component
// ============================================================================

export interface FurryGaokaoAcademyModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

export function FurryGaokaoAcademyModal({
  open,
  character,
  onClose,
}: FurryGaokaoAcademyModalProps) {
  const [save, setSave] = useState<GaokaoAcademySave>(() => loadSave());
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [activeTab, setActiveTab] = useState<AcademyTab>('study');

  // Study View & Chapter Drawer state (Option 1: default collapsed drawer + crisp split view)
  const [selectedSubjectId, setSelectedSubjectId] = useState<GaokaoSubjectId>('math');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('math-01');
  const [viewMode, setViewMode] = useState<StudyViewMode>('split');
  const [mobilePane, setMobilePane] = useState<'lesson' | 'quiz'>('lesson');
  const [chapterDrawerOpen, setChapterDrawerOpen] = useState<boolean>(false);
  const [quizCheatCardOpen, setQuizCheatCardOpen] = useState<boolean>(false);
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>(0);
  const [deckFilterMode, setDeckFilterMode] = useState<DeckFilterMode>('unmastered');

  // Chapter Battle state
  const [battleDeck, setBattleDeck] = useState<GaokaoQuestion[]>([]);
  const [battleIdx, setBattleIdx] = useState<number>(0);
  const [bossHp, setBossHp] = useState<number>(5);
  const [bossMaxHp, setBossMaxHp] = useState<number>(5);
  const [battleCombo, setBattleCombo] = useState<number>(0);
  const [battleCorrect, setBattleCorrect] = useState<number>(0);
  const [battleFiftyLeft, setBattleFiftyLeft] = useState<number>(2);
  const [battleEliminated, setBattleEliminated] = useState<number[]>([]);
  const [battleShowHint, setBattleShowHint] = useState<boolean>(false);
  const [battleSelectedOpt, setBattleSelectedOpt] = useState<number | null>(null);
  const [battleInstantBonus, setBattleInstantBonus] = useState<{ coins: number; xp: number } | null>(
    null,
  );
  const [battleVictoryCoins, setBattleVictoryCoins] = useState<number | null>(null);
  const [battleVictoryXp, setBattleVictoryXp] = useState<number>(0);
  const [battleBossDefeated, setBattleBossDefeated] = useState<boolean>(false);
  const [battleRewardCapped, setBattleRewardCapped] = useState<boolean>(false);
  const [bossHitPulse, setBossHitPulse] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Blitz 6-Subject Gauntlet state
  const [blitzPhase, setBlitzPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [blitzDeck, setBlitzDeck] = useState<GaokaoQuestion[]>([]);
  const [blitzIdx, setBlitzIdx] = useState<number>(0);
  const [blitzCombo, setBlitzCombo] = useState<number>(0);
  const [blitzMaxCombo, setBlitzMaxCombo] = useState<number>(0);
  const [blitzScore, setBlitzScore] = useState<number>(0);
  const [blitzCorrect, setBlitzCorrect] = useState<number>(0);
  const [blitzFiftyLeft, setBlitzFiftyLeft] = useState<number>(2);
  const [blitzEliminated, setBlitzEliminated] = useState<number[]>([]);
  const [blitzShowHint, setBlitzShowHint] = useState<boolean>(false);
  const [blitzSelectedOpt, setBlitzSelectedOpt] = useState<number | null>(null);
  const [blitzInstantBonus, setBlitzInstantBonus] = useState<{ coins: number; xp: number } | null>(
    null,
  );
  const [blitzStartTs, setBlitzStartTs] = useState<number>(0);
  const [blitzElapsedSec, setBlitzElapsedSec] = useState<number>(0);
  const [blitzRewardCoins, setBlitzRewardCoins] = useState<number>(0);
  const [blitzRewardXp, setBlitzRewardXp] = useState<number>(0);
  const [blitzRewardCapped, setBlitzRewardCapped] = useState<boolean>(false);

  // Wrong-Answer Rescue Battle state
  const [wrongBattleActive, setWrongBattleActive] = useState<boolean>(false);
  const [wrongBattleDeck, setWrongBattleDeck] = useState<GaokaoQuestion[]>([]);
  const [wrongBattleIdx, setWrongBattleIdx] = useState<number>(0);
  const [wrongBattleSelected, setWrongBattleSelected] = useState<number | null>(null);
  const [wrongBattleBonus, setWrongBattleBonus] = useState<{ coins: number; xp: number } | null>(
    null,
  );
  const [wrongBattleHint, setWrongBattleHint] = useState<boolean>(false);
  const [wrongBattleCleared, setWrongBattleCleared] = useState<number>(0);

  // Session accuracy tracking
  const [sessionAnswered, setSessionAnswered] = useState<number>(0);
  const [sessionCorrect, setSessionCorrect] = useState<number>(0);

  const saveRef = useRef<GaokaoAcademySave>(save);
  saveRef.current = save;
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropPointerDownRef = useRef<boolean>(false);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const lessonScrollRef = useRef<HTMLDivElement | null>(null);
  const quizScrollRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const bossHitTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  const updateSave = useCallback((updater: (prev: GaokaoAcademySave) => GaokaoAcademySave) => {
    setSave((prev) => {
      const today = getTodayKey();
      const base: GaokaoAcademySave =
        prev.dailyDate === today
          ? prev
          : {
              ...prev,
              dailyDate: today,
              dailyReadCount: 0,
              dailyQuizCount: 0,
              dailyReviewCount: 0,
              dailyRewardedRunCount: 0,
            };
      const next = updater(base);
      saveRef.current = next;
      persistSave(next);
      return next;
    });
  }, []);

  const initChapterBattle = useCallback(
    (
      subjectId: GaokaoSubjectId,
      chapterId: string,
      masteredIds?: Set<string>,
      diffFilter: DifficultyFilter = 0,
      deckMode: DeckFilterMode = 'unmastered',
    ) => {
      const mSet = masteredIds ?? new Set(saveRef.current.masteredQuestionIds);
      const deck = buildChapterBattleDeck(subjectId, chapterId, mSet, diffFilter, deckMode);
      const hp = Math.min(8, Math.max(4, deck.length));
      setBattleDeck(deck);
      setBattleIdx(0);
      setBossHp(hp);
      setBossMaxHp(hp);
      setBattleCombo(0);
      setBattleCorrect(0);
      setBattleFiftyLeft(2);
      setBattleEliminated([]);
      setBattleShowHint(false);
      setBattleSelectedOpt(null);
      setBattleInstantBonus(null);
      setBattleVictoryCoins(null);
      setBattleVictoryXp(0);
      setBattleBossDefeated(false);
      setBattleRewardCapped(false);
      quizScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  // Sync wallet & save when opened + subscribe to live coins event
  useEffect(() => {
    if (!open) return;
    const loaded = loadSave();
    setSave(loaded);
    setCoins(getTownHoneyCoins());
    setSessionAnswered(0);
    setSessionCorrect(0);
    initChapterBattle(
      selectedSubjectId,
      selectedChapterId,
      new Set(loaded.masteredQuestionIds),
      difficultyFilter,
      deckFilterMode,
    );
    const onCoinsChanged = () => setCoins(getTownHoneyCoins());
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    return () => window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Clean up all timers on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (bossHitTimerRef.current !== null) {
        window.clearTimeout(bossHitTimerRef.current);
        bossHitTimerRef.current = null;
      }
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
        victoryTimerRef.current = null;
      }
    };
  }, []);

  // Blitz live elapsed timer
  useEffect(() => {
    if (!open || activeTab !== 'blitz' || blitzPhase !== 'playing') return;
    const id = window.setInterval(() => {
      setBlitzElapsedSec(Math.floor((Date.now() - blitzStartTs) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [open, activeTab, blitzPhase, blitzStartTs]);

  const currentSubject = SUBJECT_BY_ID[selectedSubjectId] ?? SUBJECT_LIST[0];
  const currentChapter = useMemo(() => {
    return (
      currentSubject.chapters.find((c) => c.id === selectedChapterId) ??
      currentSubject.chapters[0]
    );
  }, [currentSubject, selectedChapterId]);
  const currentCheatCard = useMemo(
    () => getChapterCheatCard(currentChapter.id),
    [currentChapter.id],
  );

  const readChapterSet = useMemo(() => new Set(save.readChapterIds), [save.readChapterIds]);
  const masteredSet = useMemo(
    () => new Set(save.masteredQuestionIds),
    [save.masteredQuestionIds],
  );
  const claimedChestSet = useMemo(
    () => new Set(save.claimedChapterChestIds),
    [save.claimedChapterChestIds],
  );
  const levelInfo = useMemo(() => getGaokaoLevelInfo(save.xp), [save.xp]);
  const scoreEstimate = useMemo(() => estimateGaokaoScore(save), [save]);
  const currentBoss = SUBJECT_BOSSES[selectedSubjectId];

  const chapterQuestionsMap = useMemo(() => {
    const map = new Map<string, GaokaoQuestion[]>();
    for (const q of GAOKAO_QUIZ_BANK) {
      const list = map.get(q.chapterId);
      if (list) list.push(q);
      else map.set(q.chapterId, [q]);
    }
    return map;
  }, []);

  const currentChapterAllQuestions = useMemo(
    () => chapterQuestionsMap.get(currentChapter.id) ?? [],
    [chapterQuestionsMap, currentChapter.id],
  );

  const currentChapterMasteredCount = useMemo(
    () => currentChapterAllQuestions.filter((q) => masteredSet.has(q.id)).length,
    [currentChapterAllQuestions, masteredSet],
  );

  const isCurrentChapterRead = readChapterSet.has(currentChapter.id);
  const isCurrentChapterAllMastered =
    currentChapterAllQuestions.length > 0 &&
    currentChapterMasteredCount >= currentChapterAllQuestions.length;
  const isCurrentChapterChestClaimed = claimedChestSet.has(currentChapter.id);
  const canClaimCurrentChapterChest =
    isCurrentChapterRead && isCurrentChapterAllMastered && !isCurrentChapterChestClaimed;

  const handleClaimChapterChest = useCallback(
    (chapId: string) => {
      const chQs = chapterQuestionsMap.get(chapId) ?? [];
      const s = saveRef.current;
      const isRead = s.readChapterIds.includes(chapId);
      const mSet = new Set(s.masteredQuestionIds);
      const allDone = chQs.length > 0 && chQs.every((q) => mSet.has(q.id));
      if (!isRead || !allDone || s.claimedChapterChestIds.includes(chapId)) return;

      soundEngine.playSecretUnlock();
      const updated = addTownHoneyCoins(CHAPTER_CHEST_COINS);
      setCoins(updated);
      updateSave((prev) => ({
        ...prev,
        xp: prev.xp + CHAPTER_CHEST_XP,
        claimedChapterChestIds: prev.claimedChapterChestIds.includes(chapId)
          ? prev.claimedChapterChestIds
          : [...prev.claimedChapterChestIds, chapId],
      }));
      koiRef.current?.victoryShower(0.5, 0.35, 68);
      showToast(`★ 章节满星通关宝箱已开启！+${CHAPTER_CHEST_COINS} 蜜罐币  +${CHAPTER_CHEST_XP} XP`);
    },
    [chapterQuestionsMap, showToast, updateSave],
  );

  const handleSelectSubject = useCallback(
    (subId: GaokaoSubjectId) => {
      soundEngine.playClick();
      const sub = SUBJECT_BY_ID[subId];
      const firstLesson =
        sub.chapters.find((c) => c.order >= 1 && !readChapterSet.has(c.id)) ??
        sub.chapters[1] ??
        sub.chapters[0];
      setSelectedSubjectId(subId);
      setSelectedChapterId(firstLesson.id);
      setChapterDrawerOpen(false);
      setDifficultyFilter(0);
      initChapterBattle(subId, firstLesson.id, masteredSet, 0, deckFilterMode);
      lessonScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [deckFilterMode, initChapterBattle, masteredSet, readChapterSet],
  );

  const handleSelectChapter = useCallback(
    (subId: GaokaoSubjectId, chapId: string, focusLesson = false) => {
      soundEngine.playClick();
      setSelectedSubjectId(subId);
      setSelectedChapterId(chapId);
      setChapterDrawerOpen(false);
      if (focusLesson) {
        setActiveTab('study');
        setMobilePane('lesson');
        setViewMode((prev) => (prev === 'quiz' ? 'split' : prev));
      }
      initChapterBattle(subId, chapId, masteredSet, difficultyFilter, deckFilterMode);
      lessonScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [deckFilterMode, difficultyFilter, initChapterBattle, masteredSet],
  );

  const handleChangeDifficultyFilter = useCallback(
    (nextDiff: DifficultyFilter) => {
      soundEngine.playClick();
      setDifficultyFilter(nextDiff);
      initChapterBattle(
        selectedSubjectId,
        selectedChapterId,
        masteredSet,
        nextDiff,
        deckFilterMode,
      );
    },
    [deckFilterMode, initChapterBattle, masteredSet, selectedChapterId, selectedSubjectId],
  );

  const handleChangeDeckFilterMode = useCallback(
    (nextMode: DeckFilterMode) => {
      soundEngine.playClick();
      setDeckFilterMode(nextMode);
      initChapterBattle(
        selectedSubjectId,
        selectedChapterId,
        masteredSet,
        difficultyFilter,
        nextMode,
      );
    },
    [difficultyFilter, initChapterBattle, masteredSet, selectedChapterId, selectedSubjectId],
  );

  const handleCheckInLesson = useCallback(() => {
    const alreadyRead = readChapterSet.has(currentChapter.id);
    if (!alreadyRead) {
      soundEngine.playSecretUnlock();
      const updatedCoins = addTownHoneyCoins(LESSON_CHECKIN_COINS);
      setCoins(updatedCoins);
      updateSave((prev) => ({
        ...prev,
        readChapterIds: prev.readChapterIds.includes(currentChapter.id)
          ? prev.readChapterIds
          : [...prev.readChapterIds, currentChapter.id],
        xp: prev.xp + LESSON_CHECKIN_XP,
        dailyReadCount: prev.dailyReadCount + 1,
      }));
      koiRef.current?.burst(0.35, 0.72, '#34d399', {
        count: 28,
        kind: 'starGlint',
        withPaw: true,
      });
      showToast(
        `✓ 本节讲义学完打卡！+${LESSON_CHECKIN_COINS} 蜜罐币  +${LESSON_CHECKIN_XP} XP`,
      );
    } else {
      soundEngine.playClick();
    }
    setMobilePane('quiz');
    if (viewMode === 'lesson') {
      setViewMode('split');
    }
  }, [currentChapter.id, readChapterSet, showToast, updateSave, viewMode]);

  const handleGoPrevChapter = useCallback(() => {
    const idx = currentSubject.chapters.findIndex((c) => c.id === currentChapter.id);
    if (idx > 0) {
      handleSelectChapter(currentSubject.id, currentSubject.chapters[idx - 1].id);
    }
  }, [currentChapter.id, currentSubject, handleSelectChapter]);

  const handleGoNextChapter = useCallback(() => {
    const idx = currentSubject.chapters.findIndex((c) => c.id === currentChapter.id);
    const nextChap = currentSubject.chapters[idx + 1];
    if (nextChap) {
      handleSelectChapter(currentSubject.id, nextChap.id);
    } else {
      const subIdx = SUBJECT_LIST.findIndex((s) => s.id === currentSubject.id);
      const nextSub = SUBJECT_LIST[(subIdx + 1) % SUBJECT_LIST.length];
      handleSelectSubject(nextSub.id);
    }
  }, [currentChapter.id, currentSubject, handleSelectChapter, handleSelectSubject]);

  // ============================================================================
  // Chapter Quiz Logic (Instant High-ROI First-Mastery Reward!)
  // ============================================================================

  const currentBattleQuestion = battleDeck[battleIdx] ?? null;
  const isBattleFinished = battleVictoryCoins !== null;

  const handleBattleAnswer = useCallback(
    (optIdx: number) => {
      if (!currentBattleQuestion || battleSelectedOpt !== null || isBattleFinished) return;
      const isCorrect = optIdx === currentBattleQuestion.correctIndex;
      setBattleSelectedOpt(optIdx);
      setSessionAnswered((n) => n + 1);
      if (isCorrect) setSessionCorrect((n) => n + 1);

      if (isCorrect) {
        const nextCombo = battleCombo + 1;
        const isCrit = nextCombo >= 3;
        const dmg = isCrit ? 2 : 1;
        const nextHp = Math.max(0, bossHp - dmg);
        const nextCorrect = battleCorrect + 1;
        const isNewMastery = !saveRef.current.masteredQuestionIds.includes(
          currentBattleQuestion.id,
        );

        setBattleCombo(nextCombo);
        setBattleCorrect(nextCorrect);
        setBossHp(nextHp);
        setBossHitPulse(true);
        if (bossHitTimerRef.current !== null) {
          window.clearTimeout(bossHitTimerRef.current);
        }
        bossHitTimerRef.current = window.setTimeout(() => {
          setBossHitPulse(false);
          bossHitTimerRef.current = null;
        }, 380);

        // Instant first-mastery reward (anti-exploit safe: 1-time per unique question ID!)
        let instantCoins = 0;
        let instantXp = 0;
        if (isNewMastery) {
          const reward = getFirstMasteryReward(currentBattleQuestion.difficulty);
          instantCoins = reward.coins;
          instantXp = reward.xp + (isCrit ? 5 : 0);
          const updated = addTownHoneyCoins(instantCoins);
          setCoins(updated);
          setBattleInstantBonus({ coins: instantCoins, xp: instantXp });
        } else {
          instantXp =
            getTodayRewardedRuns(saveRef.current) < DAILY_REWARDED_RUN_CAP
              ? isCrit
                ? 10
                : 6
              : 0;
          setBattleInstantBonus(null);
        }

        if (isCrit) {
          soundEngine.playSecretUnlock();
          koiRef.current?.electricHit(0.72, 0.32, currentBoss.accentColor, 24);
          koiRef.current?.burst(0.72, 0.36, '#fbbf24', {
            count: 20,
            kind: 'goldCoin',
            withPaw: true,
          });
        } else {
          soundEngine.playHeal();
          koiRef.current?.burst(0.72, 0.45, '#34d399', {
            count: 18,
            kind: 'starGlint',
            withPaw: true,
          });
        }

        updateSave((prev) => {
          const fresh = !prev.masteredQuestionIds.includes(currentBattleQuestion.id);
          return {
            ...prev,
            xp: prev.xp + instantXp,
            streak: prev.streak + 1,
            bestStreak: Math.max(prev.bestStreak, prev.streak + 1),
            masteredQuestionIds: fresh
              ? [...prev.masteredQuestionIds, currentBattleQuestion.id]
              : prev.masteredQuestionIds,
            wrongQuestionIds: prev.wrongQuestionIds.filter(
              (id) => id !== currentBattleQuestion.id,
            ),
          };
        });

        if (nextHp <= 0) {
          const canEarnRunReward =
            nextCorrect > 0 && getTodayRewardedRuns(saveRef.current) < DAILY_REWARDED_RUN_CAP;
          const reward = canEarnRunReward
            ? Math.min(36, 18 + nextCorrect * 3 + (isCrit ? 6 : 0))
            : 0;
          const bonusXp = canEarnRunReward ? 35 : 0;
          if (reward > 0) {
            const updated = addTownHoneyCoins(reward);
            setCoins(updated);
          }
          setBattleVictoryCoins(reward);
          setBattleVictoryXp(bonusXp);
          setBattleBossDefeated(true);
          setBattleRewardCapped(!canEarnRunReward);
          updateSave((prev) => ({
            ...prev,
            xp: prev.xp + bonusXp,
            bossesDefeated: prev.bossesDefeated + 1,
            dailyQuizCount: prev.dailyQuizCount + 1,
            dailyRewardedRunCount: canEarnRunReward
              ? prev.dailyRewardedRunCount + 1
              : prev.dailyRewardedRunCount,
          }));
          if (victoryTimerRef.current !== null) {
            window.clearTimeout(victoryTimerRef.current);
          }
          victoryTimerRef.current = window.setTimeout(() => {
            koiRef.current?.victoryShower(0.65, 0.35, 56);
            victoryTimerRef.current = null;
          }, 120);
        }
      } else {
        soundEngine.playHurt();
        setBattleCombo(0);
        setBattleInstantBonus(null);
        updateSave((prev) => ({
          ...prev,
          streak: 0,
          wrongQuestionIds: prev.wrongQuestionIds.includes(currentBattleQuestion.id)
            ? prev.wrongQuestionIds
            : [...prev.wrongQuestionIds, currentBattleQuestion.id],
        }));
      }
    },
    [
      battleCombo,
      battleCorrect,
      battleSelectedOpt,
      bossHp,
      currentBattleQuestion,
      currentBoss.accentColor,
      isBattleFinished,
      updateSave,
    ],
  );

  const handleBattleNext = useCallback(() => {
    if (isBattleFinished) return;
    soundEngine.playClick();
    const nextIdx = battleIdx + 1;
    if (nextIdx >= battleDeck.length) {
      if (bossHp > 0) {
        const total = Math.max(1, battleDeck.length);
        const accuracy = battleCorrect / total;
        const defeated = accuracy >= 0.5;
        const underDailyCap = getTodayRewardedRuns(saveRef.current) < DAILY_REWARDED_RUN_CAP;
        const canEarnReward = battleCorrect > 0 && underDailyCap;
        const reward = canEarnReward
          ? defeated
            ? Math.min(34, 14 + battleCorrect * 3)
            : battleCorrect * 3
          : 0;
        const bonusXp = canEarnReward ? (defeated ? 30 : battleCorrect * 6) : 0;

        if (reward > 0) {
          const updated = addTownHoneyCoins(reward);
          setCoins(updated);
        }
        setBattleVictoryCoins(reward);
        setBattleVictoryXp(bonusXp);
        setBattleBossDefeated(defeated);
        setBattleRewardCapped(battleCorrect > 0 && !underDailyCap);

        if (defeated) {
          setBossHp(0);
          koiRef.current?.victoryShower(0.65, 0.35, 48);
        }

        if (defeated || canEarnReward) {
          updateSave((prev) => ({
            ...prev,
            xp: prev.xp + bonusXp,
            bossesDefeated: defeated ? prev.bossesDefeated + 1 : prev.bossesDefeated,
            dailyQuizCount: defeated ? prev.dailyQuizCount + 1 : prev.dailyQuizCount,
            dailyRewardedRunCount: canEarnReward
              ? prev.dailyRewardedRunCount + 1
              : prev.dailyRewardedRunCount,
          }));
        }
      }
      return;
    }
    setBattleIdx(nextIdx);
    setBattleSelectedOpt(null);
    setBattleInstantBonus(null);
    setBattleEliminated([]);
    setBattleShowHint(false);
    quizScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [battleCorrect, battleDeck.length, battleIdx, bossHp, isBattleFinished, updateSave]);

  const handleBattleFiftyFifty = useCallback(() => {
    if (
      !currentBattleQuestion ||
      battleSelectedOpt !== null ||
      battleFiftyLeft <= 0 ||
      battleEliminated.length > 0
    ) {
      return;
    }
    soundEngine.playClick();
    const wrongIndices = [0, 1, 2, 3].filter((i) => i !== currentBattleQuestion.correctIndex);
    const toRemove = shuffle(wrongIndices).slice(0, 2);
    setBattleEliminated(toRemove);
    setBattleFiftyLeft((n) => n - 1);
  }, [battleEliminated.length, battleFiftyLeft, battleSelectedOpt, currentBattleQuestion]);

  // ============================================================================
  // 5-Minute 6-Subject Blitz Logic
  // ============================================================================

  const startBlitz = useCallback(() => {
    soundEngine.playDoorOpen();
    const deck = buildBlitzDeck(masteredSet);
    setBlitzDeck(deck);
    setBlitzIdx(0);
    setBlitzCombo(0);
    setBlitzMaxCombo(0);
    setBlitzScore(0);
    setBlitzCorrect(0);
    setBlitzFiftyLeft(2);
    setBlitzEliminated([]);
    setBlitzShowHint(false);
    setBlitzSelectedOpt(null);
    setBlitzInstantBonus(null);
    setBlitzStartTs(Date.now());
    setBlitzElapsedSec(0);
    setBlitzRewardCoins(0);
    setBlitzRewardXp(0);
    setBlitzRewardCapped(false);
    setBlitzPhase('playing');
  }, [masteredSet]);

  const currentBlitzQ = blitzDeck[blitzIdx] ?? null;

  const handleBlitzAnswer = useCallback(
    (optIdx: number) => {
      if (!currentBlitzQ || blitzSelectedOpt !== null) return;
      const isCorrect = optIdx === currentBlitzQ.correctIndex;
      setBlitzSelectedOpt(optIdx);
      setSessionAnswered((n) => n + 1);
      if (isCorrect) setSessionCorrect((n) => n + 1);

      if (isCorrect) {
        const nextCombo = blitzCombo + 1;
        const mult = Math.min(2.5, 1 + (nextCombo - 1) * 0.25);
        const pts = Math.round(100 * mult);
        setBlitzCombo(nextCombo);
        setBlitzMaxCombo((m) => Math.max(m, nextCombo));
        setBlitzScore((s) => s + pts);
        setBlitzCorrect((c) => c + 1);

        const isNewMastery = !saveRef.current.masteredQuestionIds.includes(currentBlitzQ.id);
        let instantXp = 0;
        if (isNewMastery) {
          const reward = getFirstMasteryReward(currentBlitzQ.difficulty);
          const updated = addTownHoneyCoins(reward.coins);
          setCoins(updated);
          instantXp = reward.xp;
          setBlitzInstantBonus(reward);
        } else {
          instantXp =
            getTodayRewardedRuns(saveRef.current) < DAILY_REWARDED_RUN_CAP ? 10 : 0;
          setBlitzInstantBonus(null);
        }

        if (nextCombo >= 3) {
          soundEngine.playSecretUnlock();
          koiRef.current?.electricHit(0.5, 0.4, '#fbbf24', 24);
        } else {
          soundEngine.playHeal();
          koiRef.current?.burst(0.5, 0.45, '#34d399', {
            count: 20,
            kind: 'starGlint',
            withPaw: true,
          });
        }

        updateSave((prev) => {
          const fresh = !prev.masteredQuestionIds.includes(currentBlitzQ.id);
          return {
            ...prev,
            xp: prev.xp + instantXp,
            streak: prev.streak + 1,
            bestStreak: Math.max(prev.bestStreak, prev.streak + 1),
            masteredQuestionIds: fresh
              ? [...prev.masteredQuestionIds, currentBlitzQ.id]
              : prev.masteredQuestionIds,
            wrongQuestionIds: prev.wrongQuestionIds.filter((id) => id !== currentBlitzQ.id),
          };
        });
      } else {
        soundEngine.playHurt();
        setBlitzCombo(0);
        setBlitzInstantBonus(null);
        updateSave((prev) => ({
          ...prev,
          streak: 0,
          wrongQuestionIds: prev.wrongQuestionIds.includes(currentBlitzQ.id)
            ? prev.wrongQuestionIds
            : [...prev.wrongQuestionIds, currentBlitzQ.id],
        }));
      }
    },
    [blitzCombo, blitzSelectedOpt, currentBlitzQ, updateSave],
  );

  const handleBlitzNext = useCallback(() => {
    soundEngine.playClick();
    if (blitzIdx + 1 >= blitzDeck.length) {
      const elapsed = Math.max(1, Math.floor((Date.now() - blitzStartTs) / 1000));
      setBlitzElapsedSec(elapsed);
      const total = Math.max(1, blitzDeck.length);
      const accuracy = blitzCorrect / total;
      const underDailyCap = getTodayRewardedRuns(saveRef.current) < DAILY_REWARDED_RUN_CAP;
      const canEarnReward = blitzCorrect > 0 && underDailyCap;
      const speedBonus = accuracy >= 0.6 ? (elapsed <= 120 ? 12 : elapsed <= 240 ? 6 : 0) : 0;
      const baseClear = accuracy >= 0.5 ? 15 : 0;
      const reward = canEarnReward ? baseClear + blitzCorrect * 4 + speedBonus : 0;
      const bonusXp = canEarnReward ? (accuracy >= 0.5 ? 45 : blitzCorrect * 8) : 0;
      if (reward > 0) {
        const updated = addTownHoneyCoins(reward);
        setCoins(updated);
      }
      setBlitzRewardCoins(reward);
      setBlitzRewardXp(bonusXp);
      setBlitzRewardCapped(blitzCorrect > 0 && !underDailyCap);
      setBlitzPhase('done');
      if (blitzCorrect > 0) {
        updateSave((prev) => ({
          ...prev,
          xp: prev.xp + bonusXp,
          blitzCompleted: accuracy >= 0.5 ? prev.blitzCompleted + 1 : prev.blitzCompleted,
          dailyQuizCount: accuracy >= 0.5 ? prev.dailyQuizCount + 1 : prev.dailyQuizCount,
          dailyReviewCount: accuracy >= 0.5 ? prev.dailyReviewCount + 1 : prev.dailyReviewCount,
          dailyRewardedRunCount: canEarnReward
            ? prev.dailyRewardedRunCount + 1
            : prev.dailyRewardedRunCount,
        }));
      }
      if (accuracy >= 0.5) {
        koiRef.current?.victoryShower(0.5, 0.35, 64);
      }
      return;
    }
    setBlitzIdx((i) => i + 1);
    setBlitzSelectedOpt(null);
    setBlitzInstantBonus(null);
    setBlitzEliminated([]);
    setBlitzShowHint(false);
  }, [blitzCorrect, blitzDeck.length, blitzIdx, blitzStartTs, updateSave]);

  const handleBlitzFifty = useCallback(() => {
    if (
      !currentBlitzQ ||
      blitzSelectedOpt !== null ||
      blitzFiftyLeft <= 0 ||
      blitzEliminated.length > 0
    ) {
      return;
    }
    soundEngine.playClick();
    const wrongIndices = [0, 1, 2, 3].filter((i) => i !== currentBlitzQ.correctIndex);
    setBlitzEliminated(shuffle(wrongIndices).slice(0, 2));
    setBlitzFiftyLeft((n) => n - 1);
  }, [blitzEliminated.length, blitzFiftyLeft, blitzSelectedOpt, currentBlitzQ]);

  // ============================================================================
  // Wrong Question Rescue Bank Logic
  // ============================================================================

  const wrongQuestions = useMemo(() => {
    const idSet = new Set(save.wrongQuestionIds);
    return GAOKAO_QUIZ_BANK.filter((q) => idSet.has(q.id));
  }, [save.wrongQuestionIds]);

  const wrongGroupedBySubject = useMemo(() => {
    return SUBJECT_LIST.map((sub) => ({
      subject: sub,
      questions: wrongQuestions.filter((q) => q.subjectId === sub.id),
    })).filter((g) => g.questions.length > 0);
  }, [wrongQuestions]);

  const startWrongBattle = useCallback(
    (subset?: GaokaoQuestion[]) => {
      const source = subset && subset.length > 0 ? subset : wrongQuestions;
      if (source.length === 0) return;
      soundEngine.playDoorOpen();
      setWrongBattleDeck(shuffle(source));
      setWrongBattleIdx(0);
      setWrongBattleSelected(null);
      setWrongBattleBonus(null);
      setWrongBattleHint(false);
      setWrongBattleCleared(0);
      setWrongBattleActive(true);
    },
    [wrongQuestions],
  );

  const currentWrongQ = wrongBattleDeck[wrongBattleIdx] ?? null;

  const handleWrongBattleAnswer = useCallback(
    (optIdx: number) => {
      if (!currentWrongQ || wrongBattleSelected !== null) return;
      setWrongBattleSelected(optIdx);
      const isCorrect = optIdx === currentWrongQ.correctIndex;
      setSessionAnswered((n) => n + 1);
      if (isCorrect) setSessionCorrect((n) => n + 1);
      if (isCorrect) {
        soundEngine.playSecretUnlock();
        const isFirstMastery = !saveRef.current.masteredQuestionIds.includes(currentWrongQ.id);
        let reward: { coins: number; xp: number } | null = null;
        if (isFirstMastery) {
          reward = getFirstMasteryReward(currentWrongQ.difficulty);
          const updated = addTownHoneyCoins(reward.coins);
          setCoins(updated);
        }
        setWrongBattleBonus(reward);
        setWrongBattleCleared((c) => c + 1);
        koiRef.current?.burst(0.5, 0.45, '#34d399', {
          count: 26,
          kind: 'pawPrint',
          withPaw: true,
        });
        updateSave((prev) => {
          const fresh = !prev.masteredQuestionIds.includes(currentWrongQ.id);
          return {
            ...prev,
            xp: prev.xp + (reward ? reward.xp : 6),
            dailyReviewCount: prev.dailyReviewCount + 1,
            wrongQuestionIds: prev.wrongQuestionIds.filter((id) => id !== currentWrongQ.id),
            masteredQuestionIds: fresh
              ? [...prev.masteredQuestionIds, currentWrongQ.id]
              : prev.masteredQuestionIds,
          };
        });
      } else {
        setWrongBattleBonus(null);
        soundEngine.playHurt();
      }
    },
    [currentWrongQ, updateSave, wrongBattleSelected],
  );

  const handleWrongBattleNext = useCallback(() => {
    soundEngine.playClick();
    if (wrongBattleIdx + 1 >= wrongBattleDeck.length) {
      setWrongBattleActive(false);
      setWrongBattleBonus(null);
      if (wrongBattleCleared > 0) {
        koiRef.current?.victoryShower(0.5, 0.4, 48);
        showToast(`★ 错题消灭战完成！共消灭 ${wrongBattleCleared} 道错题！`);
      }
      return;
    }
    setWrongBattleIdx((i) => i + 1);
    setWrongBattleSelected(null);
    setWrongBattleBonus(null);
    setWrongBattleHint(false);
  }, [showToast, wrongBattleCleared, wrongBattleDeck.length, wrongBattleIdx]);

  // Daily 3-Step Check-in Claim
  const todayKey = getTodayKey();
  const dailyReadDone = save.dailyReadCount >= 1;
  const dailyQuizDone = save.dailyQuizCount >= 1;
  const dailyReviewDone = save.dailyReviewCount >= 1;
  const dailyAllDone = dailyReadDone && dailyQuizDone && dailyReviewDone;
  const dailyClaimed = save.dailyRewardClaimedDate === todayKey;

  const handleClaimDailyReward = useCallback(() => {
    if (!dailyAllDone || dailyClaimed) return;
    soundEngine.playSecretUnlock();
    const updated = addTownHoneyCoins(DAILY_CHEST_COINS);
    setCoins(updated);
    updateSave((prev) => ({
      ...prev,
      xp: prev.xp + DAILY_CHEST_XP,
      dailyRewardClaimedDate: getTodayKey(),
    }));
    koiRef.current?.victoryShower(0.5, 0.35, 64);
    showToast(`★ 今日三步打卡宝箱已领取！+${DAILY_CHEST_COINS} 蜜罐币  +${DAILY_CHEST_XP} XP`);
  }, [dailyAllDone, dailyClaimed, showToast, updateSave]);

  // Capture-phase Keyboard Shortcuts (IME-safe, drawer/fullscreen-first Escape, 1-4 / A-D / Enter)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const target = e.target as HTMLElement | null;
      const active = document.activeElement as HTMLElement | null;
      const isEditable = (el: HTMLElement | null) =>
        Boolean(
          el &&
            (el.tagName === 'INPUT' ||
              el.tagName === 'TEXTAREA' ||
              el.tagName === 'SELECT' ||
              el.isContentEditable),
        );
      const inInput = isEditable(target) || isEditable(active);

      if (e.key === 'Escape') {
        if (inInput) {
          e.preventDefault();
          e.stopPropagation();
          active?.blur();
          return;
        }
        if (chapterDrawerOpen) {
          e.preventDefault();
          e.stopPropagation();
          setChapterDrawerOpen(false);
          soundEngine.playClick();
          return;
        }
        if (quizCheatCardOpen) {
          e.preventDefault();
          e.stopPropagation();
          setQuizCheatCardOpen(false);
          soundEngine.playClick();
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onClose();
        return;
      }

      if (inInput || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

      const key = e.key.toLowerCase();
      let optIdx: number | null = null;
      if (key === '1' || key === 'a') optIdx = 0;
      else if (key === '2' || key === 'b') optIdx = 1;
      else if (key === '3' || key === 'c') optIdx = 2;
      else if (key === '4' || key === 'd') optIdx = 3;

      if (activeTab === 'study' && currentBattleQuestion && !isBattleFinished) {
        if (optIdx !== null && battleSelectedOpt === null && !battleEliminated.includes(optIdx)) {
          e.preventDefault();
          handleBattleAnswer(optIdx);
        } else if (e.key === 'Enter' && battleSelectedOpt !== null) {
          e.preventDefault();
          handleBattleNext();
        }
      } else if (activeTab === 'blitz' && blitzPhase === 'playing' && currentBlitzQ) {
        if (optIdx !== null && blitzSelectedOpt === null && !blitzEliminated.includes(optIdx)) {
          e.preventDefault();
          handleBlitzAnswer(optIdx);
        } else if (e.key === 'Enter' && blitzSelectedOpt !== null) {
          e.preventDefault();
          handleBlitzNext();
        }
      } else if (activeTab === 'wrong' && wrongBattleActive && currentWrongQ) {
        if (optIdx !== null && wrongBattleSelected === null) {
          e.preventDefault();
          handleWrongBattleAnswer(optIdx);
        } else if (e.key === 'Enter' && wrongBattleSelected !== null) {
          e.preventDefault();
          handleWrongBattleNext();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    activeTab,
    battleEliminated,
    battleSelectedOpt,
    blitzEliminated,
    blitzPhase,
    blitzSelectedOpt,
    chapterDrawerOpen,
    currentBattleQuestion,
    currentBlitzQ,
    currentWrongQ,
    handleBattleAnswer,
    handleBattleNext,
    handleBlitzAnswer,
    handleBlitzNext,
    handleWrongBattleAnswer,
    handleWrongBattleNext,
    isBattleFinished,
    onClose,
    open,
    quizCheatCardOpen,
    wrongBattleActive,
    wrongBattleSelected,
  ]);

  if (!open) return null;

  const selectedPlan =
    GAOKAO_STUDY_PLANS.find((p) => p.id === save.chosenPlan) ?? GAOKAO_STUDY_PLANS[0];
  const sessionAccuracyPct =
    sessionAnswered > 0 ? Math.round((sessionCorrect / sessionAnswered) * 100) : 0;
  const currentChapIdx = currentSubject.chapters.findIndex((c) => c.id === currentChapter.id);

  // Determine desktop grid layout based on chosen viewMode (Option 1: default 2-col split, no 3-col squeeze)
  const studyGridClass =
    viewMode === 'split'
      ? 'grid-cols-1 lg:grid-cols-2'
      : 'grid-cols-1';

  const showLessonDesktop = viewMode === 'split' || viewMode === 'lesson';
  const showQuizDesktop = viewMode === 'split' || viewMode === 'quiz';

  return (
    <div
      data-px-theme="school"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0b0a16]/88 p-1.5 sm:p-3"
      onMouseDown={(e) => {
        backdropPointerDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && backdropPointerDownRef.current) {
          soundEngine.playClick();
          onClose();
        }
        backdropPointerDownRef.current = false;
      }}
    >
      <style>{`
        @keyframes gkPopIn {
          0% { transform: translateY(5px) scale(0.99); opacity: 0; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        @keyframes gkBossShake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          50% { transform: translateX(5px); }
          75% { transform: translateX(-3px); }
        }
        .gk-pop { animation: gkPopIn 200ms cubic-bezier(0.22, 1, 0.36, 1); }
        .gk-boss-shake { animation: gkBossShake 300ms ease-in-out; }
        .gk-modal .katex { font-size: 1.03em; color: #e2f2ff; }
        .gk-modal .katex-display { margin: 0.6em 0; overflow-x: auto; overflow-y: hidden; }
      `}</style>

      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="高考突击·六科零基础通关学院"
        className="px-modal gk-modal relative h-[min(96dvh,800px)] max-h-[96dvh] w-full max-w-[1220px] bg-[#0c1222] text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <KoiParticleOverlay ref={koiRef} />

        {/* Toast Banner */}
        {toastMsg && (
          <div className="pointer-events-none absolute top-11 left-1/2 z-50 -translate-x-1/2 inline-flex items-center gap-1.5 border-2 border-emerald-300 bg-emerald-950 px-3.5 py-1.5 text-xs font-extrabold text-emerald-100 shadow-[3px_3px_0_rgba(0,0,0,0.75)] gk-pop">
            <PixelUiIcon name="sparkle" size={14} />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* ==================== ROW 1: CLEAN COMPACT HEADER ==================== */}
        <div className="px-modal-head flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)]">
              <PixelUiIcon name="books" size={16} />
            </div>
            <h2 className="min-w-0 truncate text-xs sm:text-sm font-black tracking-wide text-[var(--px-head-fg)]">
              高考突击 · 六科通关学院
            </h2>
            <span
              className="px-badge hidden sm:inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[10px] tabular-nums"
              title={`${character.nickname} · XP ${save.xp} · 本次正确 ${sessionCorrect}/${sessionAnswered} (${sessionAccuracyPct}%) · 历史最高连胜 ${save.bestStreak}`}
            >
              <span>
                Lv.{levelInfo.level} {levelInfo.title}
              </span>
              <span className="opacity-75">·</span>
              <span>
                {save.masteredQuestionIds.length}/{GAOKAO_QUIZ_BANK.length}题
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className="px-plate hidden md:inline-flex shrink-0 whitespace-nowrap text-[11px] text-cyan-200 tabular-nums"
              title={`已读 ${save.readChapterIds.length}/${CURRICULUM.totalChapters} 讲 · 已掌握 ${save.masteredQuestionIds.length}/${GAOKAO_QUIZ_BANK.length} 题`}
            >
              <GraduationCap className="h-3.5 w-3.5 text-cyan-300" />
              <span>预估 {scoreEstimate.total}/750</span>
            </span>
            <span
              className="px-plate shrink-0 whitespace-nowrap text-[11px] text-orange-200 tabular-nums"
              title={`当前连胜 ${save.streak} · 历史最高 ${save.bestStreak}`}
            >
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              <span>{save.streak}</span>
            </span>
            <span className="px-plate shrink-0 whitespace-nowrap text-[11px] text-amber-200 tabular-nums">
              <PixelUiIcon name="honey" size={13} />
              <span>{coins}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close shrink-0"
              aria-label="关闭学院"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ==================== ROW 2: UNIFIED MODE & VIEW SWITCHER ==================== */}
        <div
          role="tablist"
          aria-label="高考学院模式切换"
          className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-[#131d33] px-3 py-1.5 sm:px-4"
        >
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'study', iconName: 'books' as PixelUiIconName, label: '边学边刷', badge: `${GAOKAO_QUIZ_BANK.length}题` },
                {
                  id: 'plan',
                  iconName: 'map' as PixelUiIconName,
                  label: '学习方案',
                  badge: dailyAllDone && !dailyClaimed ? '领+60币!' : undefined,
                },
                { id: 'blitz', iconName: 'sparkle' as PixelUiIconName, label: '六科闪电战', badge: '6科连闯' },
                {
                  id: 'wrong',
                  iconName: 'heart' as PixelUiIconName,
                  label: '错题本',
                  badge: wrongQuestions.length > 0 ? `${wrongQuestions.length}` : '0',
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveTab(tab.id);
                    setChapterDrawerOpen(false);
                    if (tab.id !== 'wrong') setWrongBattleActive(false);
                  }}
                  className="px-tab shrink-0 py-1 text-[11px]"
                  data-active={active ? 'true' : undefined}
                >
                  <PixelUiIcon name={tab.iconName} size={13} />
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums border border-[var(--px-ink)] ${
                        tab.id === 'wrong' && wrongQuestions.length > 0
                          ? 'bg-rose-900 text-rose-100'
                          : tab.id === 'plan' && dailyAllDone && !dailyClaimed
                            ? 'bg-amber-400 text-slate-950 animate-pulse'
                            : 'bg-black/30 text-inherit'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Desktop 3-View Toggle (Split Default / Focus Lesson / Focus Quiz) */}
          {activeTab === 'study' && (
            <div className="hidden lg:inline-flex items-center border-2 border-slate-700 bg-slate-950 p-0.5 shrink-0">
              {(
                [
                  { id: 'split', label: '双栏分屏', icon: Columns2 },
                  { id: 'lesson', label: '专注讲义', icon: BookOpen },
                  { id: 'quiz', label: '专注刷题', icon: Swords },
                ] as const
              ).map((mode) => {
                const Icon = mode.icon;
                const active = viewMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setViewMode(mode.id);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-black transition cursor-pointer ${
                      active
                        ? 'bg-emerald-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ==================== BODY CONTENT ==================== */}
        <div className="min-h-0 flex-1 overflow-hidden flex flex-col">
          {/* ============================================================== */}
          {/* TAB 1: 边学边刷 (DECLUTTERED 2-COLUMN SPLIT + COLLAPSIBLE DRAWER) */}
          {/* ============================================================== */}
          {activeTab === 'study' && (
            <div className="min-h-0 flex-1 flex flex-col overflow-hidden relative">
              {/* Subject Pills + Collapsible Chapter Selector Strip */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-[#0f172a] px-3 py-1.5">
                {/* 6 Subjects */}
                <div className="flex items-center gap-1 overflow-x-auto">
                  {SUBJECT_LIST.map((sub) => {
                    const st = SUBJECT_STYLE[sub.id];
                    const active = sub.id === selectedSubjectId;
                    const subQs = GAOKAO_QUESTIONS_BY_SUBJECT[sub.id];
                    const masteredN = subQs.filter((q) => masteredSet.has(q.id)).length;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => handleSelectSubject(sub.id)}
                        className={`shrink-0 inline-flex items-center gap-1 border-2 px-2 py-1 text-xs font-extrabold transition cursor-pointer ${
                          active
                            ? `${st.border} ${st.activeBg} ${st.text}`
                            : 'border-slate-700/80 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        <PixelUiIcon name={SUBJECT_ICON_MAP[sub.id]} size={12} />
                        <span>{sub.name}</span>
                        <span className="bg-slate-950/70 px-1 text-[10px] font-bold tabular-nums text-slate-300">
                          {masteredN}/{subQs.length}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Chapter Drawer Trigger + Prev/Next + Mobile Pane Toggle */}
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setChapterDrawerOpen((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1.5 border-2 px-2.5 py-1 text-xs font-extrabold transition cursor-pointer max-w-[240px] sm:max-w-[300px] ${
                      chapterDrawerOpen
                        ? 'border-emerald-400 bg-[#0d2b22] text-emerald-100'
                        : 'border-slate-600 bg-slate-800/90 text-slate-100 hover:border-emerald-400'
                    }`}
                    title="展开/收起全部章节目录"
                  >
                    <ListTree className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                    <span className="truncate tabular-nums">
                      {String(currentChapter.order).padStart(2, '0')} {currentChapter.shortTitle}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-slate-300 transition-transform ${
                        chapterDrawerOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <div className="hidden sm:inline-flex items-center">
                    <button
                      type="button"
                      disabled={currentChapIdx <= 0}
                      onClick={handleGoPrevChapter}
                      className="border-2 border-slate-700 bg-slate-900 px-1.5 py-1 text-slate-300 hover:border-slate-500 hover:text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                      title="上一讲"
                      aria-label="上一讲"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleGoNextChapter}
                      className="border-2 border-l-0 border-slate-700 bg-slate-900 px-1.5 py-1 text-slate-300 hover:border-slate-500 hover:text-white cursor-pointer"
                      title="下一讲"
                      aria-label="下一讲"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Mobile 2-Pane Switcher */}
                  <div className="inline-flex lg:hidden border-2 border-slate-700 bg-slate-950 p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setMobilePane('lesson');
                      }}
                      className={`px-2 py-0.5 text-[11px] font-black cursor-pointer ${
                        mobilePane === 'lesson'
                          ? 'bg-emerald-400 text-slate-950'
                          : 'text-slate-300'
                      }`}
                    >
                      讲义
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setMobilePane('quiz');
                      }}
                      className={`px-2 py-0.5 text-[11px] font-black cursor-pointer ${
                        mobilePane === 'quiz'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300'
                      }`}
                    >
                      刷题
                    </button>
                  </div>
                </div>
              </div>

              {/* Collapsible Chapter Directory Overlay Drawer (Desktop & Mobile) */}
              {chapterDrawerOpen && (
                <div className="shrink-0 max-h-[55%] overflow-y-auto border-b-2 border-emerald-400 bg-[#0b1324] p-3 shadow-[0_12px_28px_rgba(0,0,0,0.75)] z-30 gk-pop">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-black text-emerald-200">
                      <PixelUiIcon name={SUBJECT_ICON_MAP[currentSubject.id]} size={14} />
                      <span>
                        {currentSubject.name}全目录（共 {currentSubject.chapters.length} 讲 · 每讲均配速查卡与专属母题）
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setChapterDrawerOpen(false);
                      }}
                      className="text-[11px] font-bold text-slate-300 hover:text-white border border-slate-700 bg-slate-900 px-2 py-0.5 cursor-pointer"
                    >
                      收起目录 (Esc)
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {currentSubject.chapters.map((ch) => {
                      const isSel = ch.id === currentChapter.id;
                      const isRead = readChapterSet.has(ch.id);
                      const chQs = chapterQuestionsMap.get(ch.id) ?? [];
                      const masteredN = chQs.filter((q) => masteredSet.has(q.id)).length;
                      const allMastered = chQs.length > 0 && masteredN >= chQs.length;
                      const chestReady = isRead && allMastered && !claimedChestSet.has(ch.id);
                      const pct =
                        chQs.length > 0 ? Math.round((masteredN / chQs.length) * 100) : 0;

                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => handleSelectChapter(currentSubject.id, ch.id)}
                          className={`flex flex-col gap-1.5 border-2 px-2.5 py-2 text-left transition cursor-pointer ${
                            isSel
                              ? 'border-emerald-400 bg-[#0d2b22] text-emerald-100'
                              : 'border-slate-800 bg-slate-900/90 text-slate-200 hover:border-slate-500'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5 text-xs font-bold">
                            <span className="truncate tabular-nums">
                              <span className="text-slate-400 mr-1">
                                {String(ch.order).padStart(2, '0')}
                              </span>
                              {ch.shortTitle}
                            </span>
                            {chestReady ? (
                              <span className="shrink-0 bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 animate-pulse">
                                领+35币
                              </span>
                            ) : isRead && allMastered ? (
                              <span className="shrink-0 text-[10px] font-black text-emerald-300">
                                ★ 满星
                              </span>
                            ) : isRead ? (
                              <span className="shrink-0 text-[10px] font-bold text-sky-300">
                                已读
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-2 text-[10px] tabular-nums">
                            <div className="h-1.5 flex-1 bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-emerald-400 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-slate-300 font-bold shrink-0">
                              {masteredN}/{chQs.length}题
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Main Clean Workspace: Spacious 2-Col Split (Default) / Focus Lesson / Focus Quiz */}
              <div className={`min-h-0 flex-1 grid ${studyGridClass} overflow-hidden`}>
                {/* LEFT PANE: Master Cheat Card + Clean KaTeX Lesson */}
                <section
                  ref={lessonScrollRef}
                  className={`min-h-0 flex-1 overflow-y-auto bg-[#0d1426] p-3.5 sm:p-5 space-y-4 ${
                    viewMode === 'split' ? 'lg:border-r-2 lg:border-[var(--px-ink)]' : ''
                  } ${
                    mobilePane === 'lesson'
                      ? showLessonDesktop
                        ? 'block'
                        : 'block lg:hidden'
                      : showLessonDesktop
                        ? 'hidden lg:block'
                        : 'hidden'
                  }`}
                >
                  <div className={viewMode === 'lesson' ? 'mx-auto max-w-3xl space-y-4' : 'space-y-4'}>
                    {/* Compact Lesson Header */}
                    <div className="border-2 border-emerald-400/55 bg-[#0f2424] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 border border-emerald-400/60 bg-emerald-950 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                          <PixelUiIcon name={SUBJECT_ICON_MAP[currentSubject.id]} size={12} />
                          <span>
                            {currentSubject.name} · 第 {String(currentChapter.order).padStart(2, '0')} 讲
                          </span>
                        </span>
                        {isCurrentChapterRead ? (
                          <span className="inline-flex items-center gap-1 border border-emerald-400/50 bg-emerald-950 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                            <CheckCircle2 className="h-3 w-3" /> 讲义已打卡
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 border border-amber-400/55 bg-[#362208] px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            <span>读完打卡 +{LESSON_CHECKIN_COINS}</span>
                            <PixelUiIcon name="honey" size={11} />
                            <span>&amp; +{LESSON_CHECKIN_XP} XP</span>
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 text-base sm:text-lg font-black text-white leading-snug">
                        {currentChapter.title}
                      </h3>
                      {currentChapter.goal && (
                        <p className="mt-1 text-xs text-amber-200/90 leading-relaxed">
                          {currentChapter.goal}
                        </p>
                      )}
                    </div>

                    {/* Master-Teacher Structured Cheat Card (一数 / 黄夫人 / 一化 / 一生) */}
                    {currentCheatCard && (
                      <GaokaoCheatCardBanner
                        key={currentCheatCard.chapterId}
                        card={currentCheatCard}
                        defaultExpanded={true}
                      />
                    )}

                    {/* Clean Rendered Markdown with KaTeX Support */}
                    <article className="space-y-3 text-[13.5px] sm:text-sm leading-7 text-slate-200">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm, remarkMath]}
                        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
                        components={{
                          h1: ({ children }) => (
                            <h1 className="mt-4 mb-2 border-b-2 border-emerald-500/40 pb-1.5 text-lg font-black text-emerald-200">
                              {children}
                            </h1>
                          ),
                          h2: ({ children }) => (
                            <h2 className="mt-5 mb-2 flex items-center gap-1.5 border-l-4 border-emerald-400 bg-emerald-950/60 px-3 py-1.5 text-sm sm:text-base font-black text-emerald-100">
                              {children}
                            </h2>
                          ),
                          h3: ({ children }) => (
                            <h3 className="mt-4 mb-1.5 text-sm font-extrabold text-amber-200">
                              {children}
                            </h3>
                          ),
                          p: ({ children }) => (
                            <p className="my-2 leading-7 text-slate-200/95">{children}</p>
                          ),
                          blockquote: ({ children }) => (
                            <blockquote className="my-3 border-2 border-amber-400/50 bg-[#24170a] px-3.5 py-2.5 text-xs sm:text-[13px] text-amber-100/95">
                              {children}
                            </blockquote>
                          ),
                          ul: ({ children }) => (
                            <ul className="my-2 list-disc space-y-1.5 pl-5 text-slate-200">
                              {children}
                            </ul>
                          ),
                          ol: ({ children }) => (
                            <ol className="my-2 list-decimal space-y-1.5 pl-5 text-slate-200">
                              {children}
                            </ol>
                          ),
                          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                          strong: ({ children }) => (
                            <strong className="font-extrabold text-amber-200">{children}</strong>
                          ),
                          hr: () => <hr className="my-4 border-slate-700/70" />,
                          code: ({ children }) => (
                            <code className="border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-cyan-200">
                              {children}
                            </code>
                          ),
                          pre: ({ children }) => (
                            <pre className="my-3 overflow-x-auto border-2 border-slate-700 bg-slate-950 p-3 text-xs text-cyan-100">
                              {children}
                            </pre>
                          ),
                          table: ({ children }) => (
                            <div className="my-3 overflow-x-auto border-2 border-slate-700">
                              <table className="w-full border-collapse text-xs">{children}</table>
                            </div>
                          ),
                          thead: ({ children }) => (
                            <thead className="bg-slate-800 text-emerald-200">{children}</thead>
                          ),
                          th: ({ children }) => (
                            <th className="border border-slate-700 px-2.5 py-1.5 text-left font-extrabold">
                              {children}
                            </th>
                          ),
                          td: ({ children }) => (
                            <td className="border border-slate-700 px-2.5 py-1.5 text-slate-200">
                              {children}
                            </td>
                          ),
                        }}
                      >
                        {currentChapter.markdown}
                      </ReactMarkdown>
                    </article>

                    {/* Bottom Lesson Check-in & Chapter Mastery CTA */}
                    <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border-2 border-emerald-400/70 bg-[#0e2624] p-3">
                      <button
                        type="button"
                        onClick={handleCheckInLesson}
                        className="px-btn px-btn-accent flex-1 py-2 text-xs sm:text-sm"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>
                          {isCurrentChapterRead
                            ? '本节讲义已打卡 · 去刷本节母题'
                            : `学完这讲！领 +${LESSON_CHECKIN_COINS} 蜜罐币 & +${LESSON_CHECKIN_XP} XP`}
                        </span>
                      </button>
                      {canClaimCurrentChapterChest && (
                        <button
                          type="button"
                          onClick={() => handleClaimChapterChest(currentChapter.id)}
                          className="inline-flex items-center justify-center gap-1.5 border-2 border-amber-300 bg-gradient-to-r from-amber-400 to-yellow-300 px-3.5 py-2 text-xs font-black text-slate-950 animate-pulse cursor-pointer"
                        >
                          <Trophy className="h-3.5 w-3.5" />
                          <span>领满星宝箱 +{CHAPTER_CHEST_COINS}币</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleGoNextChapter}
                        className="px-btn shrink-0 px-3.5 py-2 text-xs"
                      >
                        <span>下一讲</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </section>

                {/* RIGHT PANE: Spacious, Distraction-Free Master Quiz Workspace */}
                <section
                  ref={quizScrollRef}
                  className={`min-h-0 flex-1 overflow-y-auto bg-[#0a1120] p-3.5 sm:p-5 ${
                    mobilePane === 'quiz'
                      ? showQuizDesktop
                        ? 'block'
                        : 'block lg:hidden'
                      : showQuizDesktop
                        ? 'hidden lg:block'
                        : 'hidden'
                  }`}
                >
                  <div
                    className={`${
                      viewMode === 'quiz' ? 'mx-auto max-w-3xl' : ''
                    } space-y-3`}
                  >
                    {/* Slim Unified Boss HP + Chapter Mastery + Filter Strip (Replaces Bulky Boss Card + Coach Bubble) */}
                    <div
                      className={`border-2 border-slate-700/90 bg-[#10192d] p-2.5 space-y-2 transition-all ${
                        bossHitPulse ? 'gk-boss-shake border-amber-300' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-white/20 bg-slate-950">
                            <PixelUiIcon name={BOSS_ICON_MAP[selectedSubjectId]} size={15} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-black text-white">
                              <span className="truncate">{currentBoss.name}</span>
                              <span className="text-[10px] font-bold tabular-nums text-rose-300">
                                HP {bossHp}/{bossMaxHp}
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-28 sm:w-36 bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300 transition-all duration-300"
                                style={{
                                  width: `${Math.max(
                                    0,
                                    Math.round((bossHp / Math.max(1, bossMaxHp)) * 100),
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-extrabold tabular-nums text-slate-200">
                            第 {Math.min(battleIdx + 1, Math.max(1, battleDeck.length))}/
                            {Math.max(1, battleDeck.length)} 题
                          </span>
                          {battleCombo >= 2 && (
                            <span className="border border-orange-400 bg-[#362208] px-1.5 py-0.5 text-[10px] font-black tabular-nums text-orange-200">
                              {battleCombo}连击{battleCombo >= 3 ? ' ×2伤' : ''}
                            </span>
                          )}
                          <span
                            className="border border-emerald-400/50 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-black tabular-nums text-emerald-200"
                            title="学完本节讲义且掌握本章全部题目可领 +35 蜜罐币满星宝箱"
                          >
                            本章 {currentChapterMasteredCount}/{currentChapterAllQuestions.length} 题
                          </span>
                          {canClaimCurrentChapterChest && (
                            <button
                              type="button"
                              onClick={() => handleClaimChapterChest(currentChapter.id)}
                              className="inline-flex items-center gap-1 border border-amber-300 bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 animate-pulse cursor-pointer"
                            >
                              <Trophy className="h-3 w-3" />
                              <span>领满星 +{CHAPTER_CHEST_COINS}币</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Compact Filter Row */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-800 pt-2">
                        <div className="flex items-center gap-1 flex-wrap">
                          {(
                            [
                              { v: 0 as DifficultyFilter, label: '全难度' },
                              { v: 1 as DifficultyFilter, label: '★基础' },
                              { v: 2 as DifficultyFilter, label: '★★母题' },
                              { v: 3 as DifficultyFilter, label: '★★★拔高' },
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.v}
                              type="button"
                              onClick={() => handleChangeDifficultyFilter(f.v)}
                              className={`border px-2 py-0.5 text-[10px] font-extrabold transition cursor-pointer ${
                                difficultyFilter === f.v
                                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleChangeDeckFilterMode(
                                deckFilterMode === 'unmastered' ? 'all' : 'unmastered',
                              )
                            }
                            className={`border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                              deckFilterMode === 'unmastered'
                                ? 'border-amber-400/60 bg-[#362208] text-amber-200'
                                : 'border-slate-700 bg-slate-900 text-slate-300'
                            }`}
                          >
                            {deckFilterMode === 'unmastered' ? '未掌握优先' : '全题轮刷'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              initChapterBattle(
                                selectedSubjectId,
                                selectedChapterId,
                                masteredSet,
                                difficultyFilter,
                                deckFilterMode,
                              );
                            }}
                            className="inline-flex items-center gap-1 border border-slate-600 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:border-slate-400 cursor-pointer"
                            title="重新抽取本节题目"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>重抽</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Optional Inline Quick Cheat Card inside Focus Quiz View */}
                    {viewMode === 'quiz' && quizCheatCardOpen && currentCheatCard && (
                      <GaokaoCheatCardBanner
                        card={currentCheatCard}
                        defaultExpanded={true}
                        compact={true}
                      />
                    )}

                    {/* VICTORY / ROUND RESULT CARD */}
                    {isBattleFinished ? (
                      <div
                        className={`border-2 p-5 text-center space-y-3 gk-pop ${
                          battleBossDefeated
                            ? 'border-emerald-400 bg-[#0d2622]'
                            : 'border-amber-400 bg-[#24170a]'
                        }`}
                      >
                        <div className="flex items-center justify-center gap-2.5">
                          <PixelUiIcon
                            name={battleBossDefeated ? 'trophy' : 'shield'}
                            size={28}
                          />
                          <PixelUiIcon
                            name={BOSS_ICON_MAP[selectedSubjectId]}
                            size={28}
                          />
                        </div>
                        <h4
                          className={`text-base sm:text-lg font-black ${
                            battleBossDefeated ? 'text-emerald-200' : 'text-amber-200'
                          }`}
                        >
                          {battleBossDefeated
                            ? `讨伐成功！${currentBoss.name} 已被击退！`
                            : `本轮试炼结束！${currentBoss.name} 尚未击退`}
                        </h4>
                        <p className="text-xs text-slate-200 leading-relaxed tabular-nums">
                          本轮答对{' '}
                          <strong className="text-emerald-300">{battleCorrect}</strong> /{' '}
                          {Math.max(1, battleDeck.length)} 题 · 本章累计掌握{' '}
                          <strong className="text-amber-200">
                            {currentChapterMasteredCount}/{currentChapterAllQuestions.length}
                          </strong>{' '}
                          题
                          {battleRewardCapped
                            ? `（今日 ${DAILY_REWARDED_RUN_CAP} 轮通关悬赏已满，首次攻克新题仍即时发奖！）`
                            : ''}
                        </p>
                        <div className="inline-flex items-center gap-3 border-2 border-amber-400 bg-slate-950 px-4 py-2 text-sm font-black tabular-nums">
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <span>通关 +{battleVictoryCoins}</span>
                            <PixelUiIcon name="honey" size={14} />
                            <span>蜜罐币</span>
                          </span>
                          <span className="text-cyan-300">+{battleVictoryXp} XP</span>
                        </div>
                        {canClaimCurrentChapterChest && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => handleClaimChapterChest(currentChapter.id)}
                              className="inline-flex items-center gap-1.5 border-2 border-amber-300 bg-gradient-to-r from-amber-400 to-yellow-300 px-5 py-2 text-xs font-black text-slate-950 animate-pulse cursor-pointer"
                            >
                              <Trophy className="h-4 w-4" />
                              <span>
                                领取本章满星通关宝箱 (+{CHAPTER_CHEST_COINS} 蜜罐币 +{CHAPTER_CHEST_XP} XP)
                              </span>
                            </button>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playDoorOpen();
                              initChapterBattle(
                                selectedSubjectId,
                                selectedChapterId,
                                masteredSet,
                                difficultyFilter,
                                deckFilterMode,
                              );
                            }}
                            className="px-btn px-4 py-2 text-xs"
                          >
                            <Swords className="h-3.5 w-3.5 text-amber-300" />
                            <span>再刷一轮本节题</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleGoNextChapter}
                            className="px-btn px-btn-accent px-4 py-2 text-xs"
                          >
                            <span>进入下一讲继续冲</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : currentBattleQuestion ? (
                      /* ACTIVE SPACIOUS QUESTION WORKSPACE */
                      <div className="space-y-3 gk-pop" key={currentBattleQuestion.id}>
                        {/* Question Card */}
                        <div className="border-2 border-slate-700 bg-[#111a2e] p-3.5 sm:p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`border px-2 py-0.5 text-[10px] font-black ${
                                  difficultyBadge(currentBattleQuestion.difficulty).cls
                                }`}
                              >
                                {difficultyBadge(currentBattleQuestion.difficulty).label}
                              </span>
                              <span className="border border-sky-400/40 bg-sky-950/70 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                                {currentBattleQuestion.topic}
                              </span>
                            </div>
                            {masteredSet.has(currentBattleQuestion.id) ? (
                              <span className="text-[11px] font-black text-emerald-300">
                                ★ 已掌握
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 border border-amber-400/60 bg-[#362208] px-2 py-0.5 text-[10px] font-black text-amber-200 tabular-nums">
                                <span>
                                  首通 +{getFirstMasteryReward(currentBattleQuestion.difficulty).coins}
                                </span>
                                <PixelUiIcon name="honey" size={11} />
                              </span>
                            )}
                          </div>

                          <div className="text-[13.5px] sm:text-[15px] font-bold leading-relaxed text-white">
                            <GaokaoRichText text={currentBattleQuestion.prompt} />
                          </div>

                          {/* Clean Helper Row */}
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playClick();
                                setBattleShowHint((v) => !v);
                              }}
                              className="inline-flex items-center gap-1 border border-amber-400/60 bg-[#362208] hover:brightness-115 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition cursor-pointer"
                            >
                              <Lightbulb className="h-3.5 w-3.5 text-amber-300" />
                              <span>{battleShowHint ? '收起提示' : '思路提示'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={
                                battleFiftyLeft <= 0 ||
                                battleSelectedOpt !== null ||
                                battleEliminated.length > 0
                              }
                              onClick={handleBattleFiftyFifty}
                              className={`inline-flex items-center gap-1 border px-2.5 py-1 text-[11px] font-bold transition ${
                                battleFiftyLeft > 0 &&
                                battleSelectedOpt === null &&
                                battleEliminated.length === 0
                                  ? 'border-cyan-400/70 bg-[#0d2a3d] text-cyan-200 hover:brightness-115 cursor-pointer'
                                  : 'border-slate-800 bg-slate-900 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              <Scissors className="h-3 w-3" />
                              <span className="tabular-nums">排错×2 ({battleFiftyLeft})</span>
                            </button>

                            {viewMode === 'quiz' && currentCheatCard && (
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playClick();
                                  setQuizCheatCardOpen((v) => !v);
                                }}
                                className="inline-flex items-center gap-1 border border-violet-400/60 bg-[#231938] hover:brightness-115 px-2.5 py-1 text-[11px] font-bold text-violet-200 cursor-pointer"
                              >
                                <Sparkles className="h-3 w-3" />
                                <span>{quizCheatCardOpen ? '收起速查卡' : '本章速查卡'}</span>
                              </button>
                            )}
                          </div>

                          {battleShowHint && (
                            <div className="flex items-start gap-2 border border-amber-400/55 bg-[#2b1a08] px-3 py-2 text-xs leading-relaxed text-amber-100 gk-pop">
                              <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-300 mt-0.5" />
                              <span>
                                <strong className="text-amber-300">大白话提示：</strong>
                                <GaokaoRichText text={currentBattleQuestion.metaphorHint} />
                              </span>
                            </div>
                          )}
                        </div>

                        {/* 4 Spacious Option Cards */}
                        <div className="grid grid-cols-1 gap-2">
                          {currentBattleQuestion.options.map((opt, idx) => {
                            const isEliminated = battleEliminated.includes(idx);
                            const revealed = battleSelectedOpt !== null;
                            const isCorrectOpt = idx === currentBattleQuestion.correctIndex;
                            const isSelected = battleSelectedOpt === idx;

                            let btnCls =
                              'border-slate-700 bg-[#10182b] hover:border-emerald-400 hover:bg-[#16223a] text-slate-100 cursor-pointer';
                            let badgeCls = 'border-slate-600 bg-slate-800 text-slate-200';

                            if (isEliminated && !revealed) {
                              btnCls =
                                'border-slate-800 bg-slate-950 text-slate-600 line-through opacity-45 cursor-not-allowed';
                              badgeCls = 'border-slate-800 bg-slate-900 text-slate-600';
                            } else if (revealed) {
                              if (isCorrectOpt) {
                                btnCls =
                                  'border-emerald-400 bg-[#0d2b22] text-emerald-100 cursor-default';
                                badgeCls = 'border-emerald-400 bg-emerald-400 text-slate-950';
                              } else if (isSelected) {
                                btnCls =
                                  'border-rose-400 bg-[#361119] text-rose-100 cursor-default';
                                badgeCls = 'border-rose-400 bg-rose-400 text-slate-950';
                              } else {
                                btnCls =
                                  'border-slate-800 bg-slate-900/70 text-slate-500 cursor-default';
                                badgeCls = 'border-slate-800 bg-slate-900 text-slate-600';
                              }
                            }

                            return (
                              <button
                                key={`${currentBattleQuestion.id}-${idx}`}
                                type="button"
                                disabled={revealed || isEliminated}
                                onClick={() => handleBattleAnswer(idx)}
                                className={`flex items-start gap-2.5 border-2 px-3 py-2.5 text-left transition-all ${btnCls}`}
                              >
                                <span
                                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border-2 text-xs font-black ${badgeCls}`}
                                >
                                  {OPTION_LETTERS[idx]}
                                </span>
                                <span className="flex-1 text-xs sm:text-[13.5px] font-semibold leading-relaxed">
                                  <GaokaoRichText text={opt} />
                                </span>
                                {revealed && isCorrectOpt && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                                )}
                                {revealed && isSelected && !isCorrectOpt && (
                                  <XCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {/* 4-Part Master-Teacher Deep Explanation */}
                        {battleSelectedOpt !== null && (
                          <GaokaoDeepExplanationCard
                            question={currentBattleQuestion}
                            isCorrect={battleSelectedOpt === currentBattleQuestion.correctIndex}
                            firstMasteryBonus={battleInstantBonus}
                            onJumpToLesson={() => {
                              setMobilePane('lesson');
                              if (viewMode === 'quiz') setViewMode('split');
                              lessonScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            onNext={handleBattleNext}
                            nextLabel={
                              battleIdx + 1 >= battleDeck.length
                                ? '结算本轮战利品 ★'
                                : '下一题 →'
                            }
                            hintFooter="按 Enter 快速下一题 · 1-4 / A-D 快捷作答"
                          />
                        )}
                      </div>
                    ) : null}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: 六科学习方案                                              */}
          {/* ============================================================== */}
          {activeTab === 'plan' && (
            <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4 gk-pop">
              {/* Daily 3-Step Check-in Treasure Tracker */}
              <div className="border-2 border-amber-400/75 bg-[#1b1a29] p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-black text-amber-200">
                        <PixelUiIcon name="clock" size={16} />
                        <span>今日三步打卡宝箱（收益全面升级）</span>
                      </span>
                      <span className="inline-flex items-center gap-1 bg-[#362208] border border-amber-400/60 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        <span>每天可领 +{DAILY_CHEST_COINS}</span>
                        <PixelUiIcon name="honey" size={11} />
                        <span>&amp; +{DAILY_CHEST_XP} XP</span>
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      首读讲义 +{LESSON_CHECKIN_COINS} 币 · 首通新题即时 +4~8 币 · 章节满星 +{CHAPTER_CHEST_COINS} 币 · 每日悬赏上限 {DAILY_REWARDED_RUN_CAP} 轮！
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!dailyAllDone || dailyClaimed}
                    onClick={handleClaimDailyReward}
                    className={`shrink-0 inline-flex items-center justify-center gap-1.5 border-2 px-4 py-2 text-xs font-black transition ${
                      dailyClaimed
                        ? 'border-emerald-400/60 bg-emerald-950 text-emerald-300 cursor-default'
                        : dailyAllDone
                          ? 'border-amber-200 bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 hover:from-amber-300 hover:to-yellow-200 cursor-pointer animate-pulse'
                          : 'border-slate-700 bg-slate-800 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Award className="h-4 w-4" />
                    <span className="tabular-nums">
                      {dailyClaimed
                        ? '✓ 今日宝箱已领取'
                        : dailyAllDone
                          ? `领取今日 +${DAILY_CHEST_COINS} 蜜罐币宝箱`
                          : `已完成 ${[dailyReadDone, dailyQuizDone, dailyReviewDone].filter(Boolean).length}/3`}
                    </span>
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      done: dailyReadDone,
                      label: '1. 学完并打卡 1 节讲义与速查卡',
                      count: `今日 ${save.dailyReadCount}/1`,
                      action: () => setActiveTab('study'),
                    },
                    {
                      done: dailyQuizDone,
                      label: '2. 击退 1 只章节小怪或完成闪电战',
                      count: `今日 ${save.dailyQuizCount}/1`,
                      action: () => {
                        setActiveTab('study');
                        setMobilePane('quiz');
                      },
                    },
                    {
                      done: dailyReviewDone,
                      label: '3. 消灭 1 道错题或完成 1 轮闪电战',
                      count: `今日 ${save.dailyReviewCount}/1`,
                      action: () => setActiveTab(wrongQuestions.length > 0 ? 'wrong' : 'blitz'),
                    },
                  ].map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        item.action();
                      }}
                      className={`flex items-center justify-between gap-2 border-2 px-3 py-2 text-left text-xs transition cursor-pointer ${
                        item.done
                          ? 'border-emerald-400 bg-[#0d2b22] text-emerald-100'
                          : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400'
                      }`}
                    >
                      <span className="font-bold">{item.label}</span>
                      <span
                        className={`shrink-0 px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                          item.done
                            ? 'bg-emerald-950 text-emerald-200'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {item.done ? '✓ 完成' : item.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 30 / 60 / 90 Day Plan Selector */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {GAOKAO_STUDY_PLANS.map((plan) => {
                  const active = plan.id === selectedPlan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        updateSave((prev) => ({ ...prev, chosenPlan: plan.id }));
                      }}
                      className={`flex flex-col justify-between border-2 p-3.5 text-left transition cursor-pointer ${
                        active
                          ? `${plan.accentBorder} ${plan.accentBg} ring-1 ring-inset ring-white/15`
                          : 'border-slate-800 bg-slate-900 hover:border-slate-600'
                      }`}
                    >
                      <div>
                        <span className="inline-flex items-center gap-1 border border-amber-400/40 bg-slate-950 px-2 py-0.5 text-[10px] font-black text-amber-200">
                          <PixelUiIcon name="star" size={11} />
                          <span>{cleanUiCopy(plan.badge)}</span>
                        </span>
                        <h3 className="mt-2 text-sm font-black text-white">{plan.title}</h3>
                        <p className="mt-1 text-[11px] text-slate-300">{plan.subtitle}</p>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] font-bold">
                        <span className={plan.accentText}>{plan.dailyHours}</span>
                        <span className="text-slate-200">{active ? '✓ 当前采用' : '点击切换'}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Plan Daily Routine & Phases */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="border-2 border-slate-700 bg-slate-900 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="inline-flex items-center gap-1.5 text-sm font-black text-emerald-200">
                      <PixelUiIcon name="clock" size={14} />
                      <span>每日黄金作息块（{selectedPlan.dailyHours}）</span>
                    </h4>
                    <span className="text-[11px] font-bold text-amber-300">
                      目标：{selectedPlan.targetScore}
                    </span>
                  </div>
                  <p className="border-2 border-emerald-400/45 bg-[#0d2b22] p-2.5 text-xs leading-relaxed text-emerald-100">
                    {selectedPlan.summary}
                  </p>
                  <div className="space-y-2">
                    {selectedPlan.dailyBlocks.map((b, i) => (
                      <div key={i} className="border-2 border-slate-800 bg-slate-950 p-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-black text-white">
                          <span className="inline-flex items-center gap-1">
                            <PixelUiIcon name="clock" size={11} />
                            <span>{cleanUiCopy(b.time)}</span>
                          </span>
                          <span className="text-amber-200">{b.activity}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400 leading-snug">
                          {cleanUiCopy(b.tip)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-2 border-slate-700 bg-slate-900 p-4 space-y-2.5">
                  <h4 className="inline-flex items-center gap-1.5 text-sm font-black text-sky-200">
                    <PixelUiIcon name="map" size={14} />
                    <span>阶段通关路线图（0 → 450 及格线 → 580+）</span>
                  </h4>
                  <div className="space-y-2">
                    {selectedPlan.phases.map((ph, i) => (
                      <div
                        key={i}
                        className="border-2 border-slate-700 bg-slate-950 p-2.5 space-y-1"
                      >
                        <div className="text-xs font-black text-amber-200">{ph.stage}</div>
                        <p className="text-xs text-slate-200 leading-relaxed">
                          <strong className="text-sky-300">重点：</strong>
                          {ph.focus}
                        </p>
                        <p className="inline-flex items-center gap-1 text-[11px] text-emerald-300 font-bold">
                          <PixelUiIcon name="compass" size={11} />
                          <span>阶段成果：{ph.milestone}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 6-Subject Score-ROI Ranking Cards */}
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="inline-flex items-center gap-1.5 text-sm font-black text-white">
                    <PixelUiIcon name="trophy" size={15} />
                    <span>六科“提分性价比（Score-ROI）”排行榜与直达入口</span>
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    点任意优先章节，直接跳进名师速查卡与母题库！
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {selectedPlan.subjectMilestones.map((m) => {
                    const st = SUBJECT_STYLE[m.subjectId];
                    const sub = SUBJECT_BY_ID[m.subjectId];
                    const subQs = GAOKAO_QUESTIONS_BY_SUBJECT[m.subjectId];
                    const masteredN = subQs.filter((q) => masteredSet.has(q.id)).length;
                    const curEst = scoreEstimate.bySubject[m.subjectId];
                    const pct = Math.min(100, Math.round((curEst / m.targetScore) * 100));
                    return (
                      <div
                        key={m.subjectId}
                        className={`border-2 ${st.border} bg-slate-900 p-3 flex flex-col justify-between space-y-2`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-black text-white">
                              <PixelUiIcon name={SUBJECT_ICON_MAP[m.subjectId]} size={15} />
                              <span>{m.name}</span>
                              <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                                ({masteredN}/{subQs.length}题)
                              </span>
                            </span>
                            <span
                              className={`border border-white/15 px-2 py-0.5 text-[10px] font-black ${st.pillBg} ${st.text}`}
                            >
                              {m.roiLabel}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[11px] text-slate-300 leading-relaxed">
                            {m.roiNote}
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] tabular-nums">
                            <span className="text-slate-400">
                              预估 <strong className="text-white">{curEst}</strong> / 目标{' '}
                              <strong className={st.text}>{m.targetScore}</strong>（满分{m.fullScore}）
                            </span>
                            <span className="font-black text-emerald-300">{pct}%</span>
                          </div>
                          <div className="px-bar h-2 w-full">
                            <div
                              className={`px-bar-fill ${st.bar}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex flex-wrap gap-1 pt-1">
                            {m.priorityChapters.slice(0, 3).map((cid) => {
                              const chap = sub.chapters.find((c) => c.id === cid);
                              if (!chap) return null;
                              return (
                                <button
                                  key={cid}
                                  type="button"
                                  onClick={() => handleSelectChapter(m.subjectId, cid, true)}
                                  className="inline-flex items-center gap-1 border border-slate-700 bg-slate-950 hover:border-emerald-400 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:text-emerald-200 transition cursor-pointer"
                                >
                                  <PixelUiIcon name="book" size={10} />
                                  <span>{chap.shortTitle.slice(0, 10)}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: 5分钟六科闪电战                                           */}
          {/* ============================================================== */}
          {activeTab === 'blitz' && (
            <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-5 gk-pop">
              {blitzPhase === 'ready' && (
                <div className="mx-auto max-w-2xl border-2 border-amber-400 bg-[#1a1829] p-5 text-center space-y-3.5 shadow-[4px_4px_0_rgba(0,0,0,0.65)]">
                  <div className="flex items-center justify-center gap-3">
                    <PixelUiIcon name="sparkle" size={28} />
                    <PixelUiIcon name="books" size={32} />
                    <PixelUiIcon name="firework" size={28} />
                  </div>
                  <h3 className="text-lg sm:text-xl font-black text-amber-200">
                    5 分钟 · 六科全能闪电战
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    每轮从 <strong className="text-emerald-300">数·物·化·生·英·语（{GAOKAO_QUIZ_BANK.length} 题母题库）</strong>{' '}
                    各抽 1 道未掌握高价值母题！每首通 1 题即时奖 +4~8 蜜罐币，完赛再享{' '}
                    <strong className="text-cyan-300">极速宝箱加成（最高 +51 币）</strong>！
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                    {SUBJECT_LIST.map((sub) => (
                      <div
                        key={sub.id}
                        className="border-2 border-slate-700 bg-slate-950 py-2 px-1 text-center flex flex-col items-center gap-1"
                      >
                        <PixelUiIcon name={SUBJECT_ICON_MAP[sub.id]} size={20} />
                        <div className="text-[11px] font-black text-slate-200">{sub.name}</div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {GAOKAO_QUESTIONS_BY_SUBJECT[sub.id].length}题
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="inline-flex items-center justify-center gap-1 text-xs text-slate-400 tabular-nums flex-wrap">
                    <span>
                      已完成闪电战：<strong className="text-amber-300">{save.blitzCompleted}</strong>{' '}
                      轮 · 今日悬赏剩余{' '}
                      <strong className="text-emerald-300">
                        {Math.max(0, DAILY_REWARDED_RUN_CAP - getTodayRewardedRuns(save))}/
                        {DAILY_REWARDED_RUN_CAP}
                      </strong>{' '}
                      轮
                    </span>
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={startBlitz}
                      className="px-btn px-btn-accent px-7 py-2.5 text-sm"
                    >
                      <Zap className="h-4 w-4" />
                      <span>立刻开启 6 科闪电战！</span>
                    </button>
                  </div>
                </div>
              )}

              {blitzPhase === 'playing' && currentBlitzQ && (
                <div className="mx-auto max-w-3xl space-y-3 gk-pop" key={currentBlitzQ.id}>
                  {/* Blitz HUD */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-amber-400/60 bg-slate-900 px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      {blitzDeck.map((q, i) => {
                        const sub = SUBJECT_BY_ID[q.subjectId];
                        return (
                          <span
                            key={q.id}
                            className={`flex h-7 w-7 items-center justify-center border-2 transition ${
                              i === blitzIdx
                                ? 'border-amber-300 bg-[#362208] scale-110'
                                : i < blitzIdx
                                  ? 'border-emerald-400 bg-[#0d2b22] opacity-80'
                                  : 'border-slate-700 bg-slate-800 opacity-50'
                            }`}
                            title={sub.name}
                          >
                            <PixelUiIcon name={SUBJECT_ICON_MAP[sub.id]} size={15} />
                          </span>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2 text-xs font-black tabular-nums">
                      <span className="px-plate text-cyan-200 tabular-nums">
                        <PixelUiIcon name="clock" size={13} />
                        <span>{blitzElapsedSec}s</span>
                      </span>
                      <span className="px-plate text-amber-200 tabular-nums">
                        <Trophy className="h-3.5 w-3.5 text-amber-300" />
                        <span>{blitzScore}</span>
                      </span>
                      <span className="px-plate text-orange-200 tabular-nums">
                        <PixelUiIcon name="firework" size={13} />
                        <span>{blitzCombo}连</span>
                      </span>
                    </div>
                  </div>

                  {/* Question Box */}
                  <div className="border-2 border-slate-700 bg-[#111a2e] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 border-2 px-2 py-0.5 text-xs font-black ${
                            SUBJECT_STYLE[currentBlitzQ.subjectId].border
                          } ${SUBJECT_STYLE[currentBlitzQ.subjectId].pillBg} ${
                            SUBJECT_STYLE[currentBlitzQ.subjectId].text
                          }`}
                        >
                          <PixelUiIcon name={SUBJECT_ICON_MAP[currentBlitzQ.subjectId]} size={13} />
                          <span>{SUBJECT_BY_ID[currentBlitzQ.subjectId].name}</span>
                        </span>
                        <span
                          className={`border px-2 py-0.5 text-[10px] font-black ${
                            difficultyBadge(currentBlitzQ.difficulty).cls
                          }`}
                        >
                          {difficultyBadge(currentBlitzQ.difficulty).label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setBlitzShowHint((v) => !v);
                          }}
                          className="inline-flex items-center gap-1 border border-amber-400/60 bg-[#362208] px-2.5 py-1 text-[11px] font-bold text-amber-200 cursor-pointer"
                        >
                          <Lightbulb className="h-3 w-3" />
                          <span>{blitzShowHint ? '收起提示' : '思路提示'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={
                            blitzFiftyLeft <= 0 ||
                            blitzSelectedOpt !== null ||
                            blitzEliminated.length > 0
                          }
                          onClick={handleBlitzFifty}
                          className={`inline-flex items-center gap-1 border px-2.5 py-1 text-[11px] font-bold ${
                            blitzFiftyLeft > 0 &&
                            blitzSelectedOpt === null &&
                            blitzEliminated.length === 0
                              ? 'border-cyan-400/70 bg-[#0d2a3d] text-cyan-200 cursor-pointer'
                              : 'border-slate-800 bg-slate-900 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <Scissors className="h-3 w-3" />
                          <span className="tabular-nums">排错×2 ({blitzFiftyLeft})</span>
                        </button>
                      </div>
                    </div>

                    <div className="text-sm sm:text-base font-bold leading-relaxed text-white">
                      <GaokaoRichText text={currentBlitzQ.prompt} />
                    </div>

                    {blitzShowHint && (
                      <div className="flex items-start gap-2 border border-amber-400/60 bg-[#2b1a08] px-3 py-2 text-xs text-amber-100">
                        <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-300 mt-0.5" />
                        <span>
                          <strong className="text-amber-300">思路提示：</strong>
                          <GaokaoRichText text={currentBlitzQ.metaphorHint} />
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Options */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {currentBlitzQ.options.map((opt, idx) => {
                      const isElim = blitzEliminated.includes(idx);
                      const rev = blitzSelectedOpt !== null;
                      const isCor = idx === currentBlitzQ.correctIndex;
                      const isSel = blitzSelectedOpt === idx;
                      let cls =
                        'border-slate-700 bg-[#10182b] hover:border-amber-400 text-slate-100 cursor-pointer';
                      if (isElim && !rev) {
                        cls =
                          'border-slate-800 bg-slate-950 text-slate-600 line-through opacity-45 cursor-not-allowed';
                      } else if (rev) {
                        cls = isCor
                          ? 'border-emerald-400 bg-[#0d2b22] text-emerald-100'
                          : isSel
                            ? 'border-rose-400 bg-[#361119] text-rose-100'
                            : 'border-slate-800 bg-slate-900/70 text-slate-500';
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={rev || isElim}
                          onClick={() => handleBlitzAnswer(idx)}
                          className={`flex items-start gap-2.5 border-2 p-3 text-left transition ${cls}`}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-white/20 bg-slate-950 text-xs font-black">
                            {OPTION_LETTERS[idx]}
                          </span>
                          <span className="text-xs sm:text-[13.5px] font-semibold leading-relaxed">
                            <GaokaoRichText text={opt} />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {blitzSelectedOpt !== null && (
                    <GaokaoDeepExplanationCard
                      question={currentBlitzQ}
                      isCorrect={blitzSelectedOpt === currentBlitzQ.correctIndex}
                      firstMasteryBonus={blitzInstantBonus}
                      onJumpToLesson={() =>
                        handleSelectChapter(currentBlitzQ.subjectId, currentBlitzQ.chapterId, true)
                      }
                      onNext={handleBlitzNext}
                      nextLabel={
                        blitzIdx + 1 >= blitzDeck.length ? '开启战利品宝箱 ★' : '下一科 →'
                      }
                      hintFooter="按 Enter 快速下一题"
                    />
                  )}
                </div>
              )}

              {blitzPhase === 'done' && (
                <div className="mx-auto max-w-xl border-2 border-emerald-400 bg-[#0d2424] p-5 text-center space-y-3.5 gk-pop">
                  <div className="flex items-center justify-center gap-3">
                    <PixelUiIcon name="trophy" size={28} />
                    <PixelUiIcon name="sparkle" size={28} />
                    <PixelUiIcon name="chest" size={28} />
                  </div>
                  <h3 className="text-xl font-black text-emerald-200">
                    {blitzCorrect / Math.max(1, blitzDeck.length) >= 0.5
                      ? '六科闪电战通关！宝箱已开启！'
                      : '六科闪电战结束！复盘后再冲一次！'}
                  </h3>
                  {(blitzCorrect === 0 || blitzRewardCapped) && (
                    <p className="text-xs font-bold text-amber-200">
                      {blitzCorrect === 0
                        ? '本轮 0 题答对不发放通关悬赏，先去「边学边刷」热身吧！'
                        : `今日 ${DAILY_REWARDED_RUN_CAP} 次通关悬赏已满，首次攻克新题仍即时发奖！`}
                    </p>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
                    <div className="border-2 border-slate-700 bg-slate-950 p-2.5">
                      <div className="text-[10px] text-slate-400">答对题数</div>
                      <div className="text-lg font-black text-emerald-300">
                        {blitzCorrect} / {blitzDeck.length}
                      </div>
                    </div>
                    <div className="border-2 border-slate-700 bg-slate-950 p-2.5">
                      <div className="text-[10px] text-slate-400">闪电得分</div>
                      <div className="text-lg font-black text-amber-300">{blitzScore}</div>
                    </div>
                    <div className="border-2 border-slate-700 bg-slate-950 p-2.5">
                      <div className="text-[10px] text-slate-400">最高连击</div>
                      <div className="text-lg font-black text-orange-300">★ {blitzMaxCombo}</div>
                    </div>
                    <div className="border-2 border-slate-700 bg-slate-950 p-2.5">
                      <div className="text-[10px] text-slate-400">总用时</div>
                      <div className="text-lg font-black text-cyan-300">{blitzElapsedSec}s</div>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-3 border-2 border-amber-400 bg-[#362208] px-5 py-2 text-sm font-black tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-amber-200">
                      <PixelUiIcon name="chest" size={15} />
                      <span>+{blitzRewardCoins}</span>
                      <PixelUiIcon name="honey" size={14} />
                      <span>蜜罐币</span>
                    </span>
                    <span className="text-cyan-200">+{blitzRewardXp} XP</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={startBlitz}
                      className="px-btn px-btn-accent px-5 py-2 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>再来一轮闪电战</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('study')}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      回到边学边刷
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 4: 错题急救本                                               */}
          {/* ============================================================== */}
          {activeTab === 'wrong' && (
            <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5 gk-pop">
              {wrongBattleActive && currentWrongQ ? (
                <div className="mx-auto max-w-3xl space-y-3 gk-pop" key={currentWrongQ.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-rose-400/75 bg-[#361119] px-3.5 py-2">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-rose-300" />
                      <span className="text-sm font-black tabular-nums text-rose-100">
                        错题消灭战 · 第 {wrongBattleIdx + 1} / {wrongBattleDeck.length} 题
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="border border-emerald-400/60 bg-emerald-950 px-2.5 py-0.5 text-[11px] font-black tabular-nums text-emerald-200">
                        已消灭 {wrongBattleCleared} 题
                      </span>
                      <button
                        type="button"
                        onClick={() => setWrongBattleActive(false)}
                        className="px-btn text-[11px]"
                      >
                        返回列表
                      </button>
                    </div>
                  </div>

                  <div className="border-2 border-slate-700 bg-[#111a2e] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-200">
                        <PixelUiIcon name={SUBJECT_ICON_MAP[currentWrongQ.subjectId]} size={14} />
                        <span>
                          {SUBJECT_BY_ID[currentWrongQ.subjectId].name} · {currentWrongQ.topic}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setWrongBattleHint((v) => !v);
                        }}
                        className="inline-flex items-center gap-1 border border-amber-400/60 bg-[#362208] px-2.5 py-1 text-[11px] font-bold text-amber-200 cursor-pointer"
                      >
                        <Lightbulb className="h-3 w-3" />
                        <span>{wrongBattleHint ? '收起提示' : '思路提示'}</span>
                      </button>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-white leading-relaxed">
                      <GaokaoRichText text={currentWrongQ.prompt} />
                    </div>
                    {wrongBattleHint && (
                      <div className="flex items-start gap-2 border border-amber-400/60 bg-[#2b1a08] px-3 py-2 text-xs text-amber-100">
                        <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-300 mt-0.5" />
                        <GaokaoRichText text={currentWrongQ.metaphorHint} />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {currentWrongQ.options.map((opt, idx) => {
                      const rev = wrongBattleSelected !== null;
                      const isCor = idx === currentWrongQ.correctIndex;
                      const isSel = wrongBattleSelected === idx;
                      let cls =
                        'border-slate-700 bg-[#10182b] hover:border-emerald-400 text-slate-100 cursor-pointer';
                      if (rev) {
                        cls = isCor
                          ? 'border-emerald-400 bg-[#0d2b22] text-emerald-100'
                          : isSel
                            ? 'border-rose-400 bg-[#361119] text-rose-100'
                            : 'border-slate-800 bg-slate-900/70 text-slate-500';
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={rev}
                          onClick={() => handleWrongBattleAnswer(idx)}
                          className={`flex items-start gap-2.5 border-2 p-3 text-left transition ${cls}`}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-white/20 bg-slate-950 text-xs font-black">
                            {OPTION_LETTERS[idx]}
                          </span>
                          <span className="text-xs sm:text-[13.5px] font-semibold leading-relaxed">
                            <GaokaoRichText text={opt} />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {wrongBattleSelected !== null && (
                    <GaokaoDeepExplanationCard
                      question={currentWrongQ}
                      isCorrect={wrongBattleSelected === currentWrongQ.correctIndex}
                      firstMasteryBonus={wrongBattleBonus}
                      onJumpToLesson={() =>
                        handleSelectChapter(
                          currentWrongQ.subjectId,
                          currentWrongQ.chapterId,
                          true,
                        )
                      }
                      onNext={handleWrongBattleNext}
                      nextLabel={
                        wrongBattleIdx + 1 >= wrongBattleDeck.length
                          ? '完成消灭战 ★'
                          : '下一道错题 →'
                      }
                      hintFooter="答对即永久移出错题本 · 按 Enter 下一题"
                    />
                  )}
                </div>
              ) : wrongQuestions.length === 0 ? (
                <div className="mx-auto max-w-lg border-2 border-emerald-400/65 bg-[#0d2424] p-6 text-center space-y-3">
                  <div className="flex items-center justify-center gap-3">
                    <PixelUiIcon name="sparkle" size={26} />
                    <PixelUiIcon name="pet" size={30} />
                    <PixelUiIcon name="trophy" size={26} />
                  </div>
                  <h3 className="text-lg font-black text-emerald-200">
                    错题急救本干干净净！0 道未解决错题！
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    只要在「边学边刷」或「六科闪电战」中做错任何题，系统都会自动收进这里，附带名师四段式详解与一键回看讲义！
                  </p>
                  <div className="flex justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('study')}
                      className="px-btn px-btn-accent px-4 py-2 text-xs"
                    >
                      去边学边刷闯关
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('blitz');
                        startBlitz();
                      }}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>来一局闪电战</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-2 border-rose-400/70 bg-[#24131c] p-3.5">
                    <div>
                      <h3 className="inline-flex items-center gap-1.5 text-base font-black tabular-nums text-rose-200">
                        <PixelUiIcon name="heart" size={16} />
                        <span>错题急救本（待消灭 {wrongQuestions.length} 题）</span>
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-300">
                        攻克错题永久移出错题本，首次掌握该题即时发放 +4~8 蜜罐币！
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startWrongBattle()}
                      className="px-btn px-btn-accent shrink-0 px-4 py-2 text-xs"
                    >
                      <Swords className="h-4 w-4" />
                      <span>一键开启错题消灭战</span>
                    </button>
                  </div>

                  {wrongGroupedBySubject.map(({ subject, questions }) => {
                    const st = SUBJECT_STYLE[subject.id];
                    return (
                      <div key={subject.id} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span
                            className={`inline-flex items-center gap-1.5 text-sm font-black tabular-nums ${st.text}`}
                          >
                            <PixelUiIcon name={SUBJECT_ICON_MAP[subject.id]} size={15} />
                            <span>
                              {subject.name}（{questions.length} 题）
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => startWrongBattle(questions)}
                            className="inline-flex items-center gap-1 border-2 border-amber-400/60 bg-[#362208] hover:brightness-115 px-2.5 py-1 text-[11px] font-bold text-amber-200 cursor-pointer"
                          >
                            <Swords className="h-3 w-3" />
                            <span>专攻本学科错题</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {questions.map((q) => (
                            <div
                              key={q.id}
                              className="border-2 border-slate-700 bg-slate-900 p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="border border-sky-400/40 bg-sky-950/70 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                                  {q.modelTag}
                                </span>
                                <span
                                  className={`border px-1.5 py-0.5 text-[10px] font-black ${
                                    difficultyBadge(q.difficulty).cls
                                  }`}
                                >
                                  {difficultyBadge(q.difficulty).label}
                                </span>
                              </div>
                              <div className="text-xs font-bold text-white leading-relaxed">
                                <GaokaoRichText text={q.prompt} />
                              </div>
                              <div className="text-[11px] text-emerald-200 bg-[#0d2420] border border-emerald-400/35 px-2.5 py-1.5 leading-relaxed">
                                <strong>口诀：</strong>
                                <GaokaoRichText text={q.takeaway} />
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleSelectChapter(q.subjectId, q.chapterId, true)}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:underline cursor-pointer"
                                >
                                  <BookOpen className="h-3 w-3" />
                                  <span>回看本节讲义</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startWrongBattle([q])}
                                  className="inline-flex items-center gap-1 border border-emerald-400/60 bg-emerald-950 px-2.5 py-1 text-[11px] font-black text-emerald-200 hover:brightness-115 cursor-pointer"
                                >
                                  <Swords className="h-3 w-3" />
                                  <span>单题重做</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
