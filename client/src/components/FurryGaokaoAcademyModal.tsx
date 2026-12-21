import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Flame,
  GraduationCap,
  Lightbulb,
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
  COACH_REACTIONS,
  GAOKAO_QUESTIONS_BY_SUBJECT,
  GAOKAO_QUIZ_BANK,
  GAOKAO_STUDY_PLANS,
  SUBJECT_BOSSES,
  getGaokaoLevelInfo,
  type GaokaoQuestion,
  type GaokaoSubjectId,
} from '../lib/gaokaoQuizBank';
import { soundEngine } from '../lib/sound';
import { addTownHoneyCoins, getTownHoneyCoins } from '../lib/townEconomy';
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
// Persistent Save State
// ============================================================================

const STORAGE_KEY = 'dongdong_gaokao_academy_v1';
const DAILY_REWARDED_RUN_CAP = 5;
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

type AcademyTab = 'study' | 'plan' | 'blitz' | 'wrong';
type StudyMobilePane = 'lesson' | 'quiz';

interface GaokaoAcademySave {
  readChapterIds: string[];
  masteredQuestionIds: string[];
  wrongQuestionIds: string[];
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
        sameDay && typeof parsed.dailyRewardedRunCount === 'number' && Number.isFinite(parsed.dailyRewardedRunCount)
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
      cls: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
    };
  }
  if (d === 2) {
    return {
      label: '★★ 基础稳拿',
      cls: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    };
  }
  return {
    label: '★★★ 冲刺加分',
    cls: 'border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-200',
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
    const base = Math.round(full * 0.28); // Zero-foundation starting floor (~210/750)
    const readCount = sub.chapters.filter((c) => readSet.has(c.id)).length;
    const subQs = GAOKAO_QUESTIONS_BY_SUBJECT[sub.id];
    const masteredCount = subQs.filter((q) => masteredSet.has(q.id)).length;

    const readRatio = sub.chapters.length > 0 ? readCount / sub.chapters.length : 0;
    const quizRatio = subQs.length > 0 ? masteredCount / subQs.length : 0;
    // Reading chapters + mastering questions smoothly brings score from floor to ~88% of full score
    const gain = Math.round(full * 0.6 * (readRatio * 0.42 + quizRatio * 0.58));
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
): GaokaoQuestion[] {
  const exact = GAOKAO_QUESTIONS_BY_SUBJECT[subjectId].filter((q) => q.chapterId === chapterId);
  const subjectAll = GAOKAO_QUESTIONS_BY_SUBJECT[subjectId];

  // Prioritize unmastered exact-chapter questions sorted by difficulty 1 -> 3
  const sortBeginnerFirst = (list: readonly GaokaoQuestion[]) =>
    [...list].sort((a, b) => {
      const am = masteredIds.has(a.id) ? 1 : 0;
      const bm = masteredIds.has(b.id) ? 1 : 0;
      if (am !== bm) return am - bm;
      return a.difficulty - b.difficulty;
    });

  const orderedExact = sortBeginnerFirst(exact);
  if (orderedExact.length >= 4) {
    return orderedExact.slice(0, 6);
  }
  // Supplement with beginner-friendly questions from the same subject so every battle has 4~5 questions
  const used = new Set(orderedExact.map((q) => q.id));
  const extras = sortBeginnerFirst(subjectAll.filter((q) => !used.has(q.id)));
  return [...orderedExact, ...extras].slice(0, 5);
}

function buildBlitzDeck(masteredIds: Set<string>): GaokaoQuestion[] {
  const deck: GaokaoQuestion[] = [];
  for (const sub of SUBJECT_LIST) {
    const qs = GAOKAO_QUESTIONS_BY_SUBJECT[sub.id];
    // Bias toward ★ / ★★ beginner-friendly questions first
    const beginnerUnmastered = qs.filter((q) => q.difficulty <= 2 && !masteredIds.has(q.id));
    const beginnerAny = qs.filter((q) => q.difficulty <= 2);
    const pool =
      beginnerUnmastered.length > 0
        ? beginnerUnmastered
        : beginnerAny.length > 0
          ? beginnerAny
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

  // Study + RPG Quiz state
  const [selectedSubjectId, setSelectedSubjectId] = useState<GaokaoSubjectId>('math');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('math-01');
  const [mobilePane, setMobilePane] = useState<StudyMobilePane>('lesson');
  const [chapterDrawerOpen, setChapterDrawerOpen] = useState<boolean>(false);

  // Chapter Monster Battle state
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
  const [battleVictoryCoins, setBattleVictoryCoins] = useState<number | null>(null);
  const [battleVictoryXp, setBattleVictoryXp] = useState<number>(0);
  const [battleBossDefeated, setBattleBossDefeated] = useState<boolean>(false);
  const [battleRewardCapped, setBattleRewardCapped] = useState<boolean>(false);
  const [bossHitPulse, setBossHitPulse] = useState<boolean>(false);
  const [coachSpeech, setCoachSpeech] = useState<string>(() => cleanUiCopy(COACH_REACTIONS.idle[0]));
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
  const [wrongBattleFirstMastery, setWrongBattleFirstMastery] = useState<boolean>(false);
  const [wrongBattleHint, setWrongBattleHint] = useState<boolean>(false);
  const [wrongBattleCleared, setWrongBattleCleared] = useState<number>(0);

  // Session accuracy tracking (resets each time modal opens)
  const [sessionAnswered, setSessionAnswered] = useState<number>(0);
  const [sessionCorrect, setSessionCorrect] = useState<number>(0);

  const saveRef = useRef<GaokaoAcademySave>(save);
  saveRef.current = save;
  const modalRef = useRef<HTMLDivElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const lessonScrollRef = useRef<HTMLDivElement | null>(null);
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
    }, 2600);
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
    (subjectId: GaokaoSubjectId, chapterId: string, masteredIds?: Set<string>) => {
      const mSet = masteredIds ?? new Set(loadSave().masteredQuestionIds);
      const deck = buildChapterBattleDeck(subjectId, chapterId, mSet);
      const hp = Math.min(6, Math.max(4, deck.length));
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
      setBattleVictoryCoins(null);
      setBattleVictoryXp(0);
      setBattleBossDefeated(false);
      setBattleRewardCapped(false);
      setCoachSpeech(cleanUiCopy(pickRandom(COACH_REACTIONS.idle)));
    },
    [],
  );

  // Sync wallet & save when opened
  useEffect(() => {
    if (!open) return;
    const loaded = loadSave();
    setSave(loaded);
    setCoins(getTownHoneyCoins());
    setSessionAnswered(0);
    setSessionCorrect(0);
    initChapterBattle(selectedSubjectId, selectedChapterId, new Set(loaded.masteredQuestionIds));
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

  const readChapterSet = useMemo(() => new Set(save.readChapterIds), [save.readChapterIds]);
  const masteredSet = useMemo(
    () => new Set(save.masteredQuestionIds),
    [save.masteredQuestionIds],
  );
  const levelInfo = useMemo(() => getGaokaoLevelInfo(save.xp), [save.xp]);
  const scoreEstimate = useMemo(() => estimateGaokaoScore(save), [save]);
  const currentBoss = SUBJECT_BOSSES[selectedSubjectId];

  const handleSelectSubject = useCallback(
    (subId: GaokaoSubjectId) => {
      soundEngine.playClick();
      const sub = SUBJECT_BY_ID[subId];
      // Default to first unread lesson (order >= 1) or chapter 0
      const firstLesson =
        sub.chapters.find((c) => c.order >= 1 && !readChapterSet.has(c.id)) ??
        sub.chapters[1] ??
        sub.chapters[0];
      setSelectedSubjectId(subId);
      setSelectedChapterId(firstLesson.id);
      setChapterDrawerOpen(false);
      initChapterBattle(subId, firstLesson.id, masteredSet);
      lessonScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [initChapterBattle, masteredSet, readChapterSet],
  );

  const handleSelectChapter = useCallback(
    (subId: GaokaoSubjectId, chapId: string, switchToLesson = false) => {
      soundEngine.playClick();
      setSelectedSubjectId(subId);
      setSelectedChapterId(chapId);
      setChapterDrawerOpen(false);
      if (switchToLesson) {
        setActiveTab('study');
        setMobilePane('lesson');
      }
      initChapterBattle(subId, chapId, masteredSet);
      lessonScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [initChapterBattle, masteredSet],
  );

  const handleCheckInLesson = useCallback(() => {
    const alreadyRead = readChapterSet.has(currentChapter.id);
    if (!alreadyRead) {
      soundEngine.playSecretUnlock();
      const updatedCoins = addTownHoneyCoins(5);
      setCoins(updatedCoins);
      updateSave((prev) => ({
        ...prev,
        readChapterIds: prev.readChapterIds.includes(currentChapter.id)
          ? prev.readChapterIds
          : [...prev.readChapterIds, currentChapter.id],
        xp: prev.xp + 15,
        dailyReadCount: prev.dailyReadCount + 1,
      }));
      koiRef.current?.burst(0.35, 0.72, '#34d399', {
        count: 26,
        kind: 'starGlint',
        withPaw: true,
      });
      showToast('✓ 本节大白话讲义打卡成功！+15 XP  +5 蜜罐币');
    } else {
      soundEngine.playClick();
    }
    setMobilePane('quiz');
  }, [currentChapter.id, readChapterSet, showToast, updateSave]);

  const handleGoNextChapter = useCallback(() => {
    const idx = currentSubject.chapters.findIndex((c) => c.id === currentChapter.id);
    const nextChap = currentSubject.chapters[idx + 1];
    if (nextChap) {
      handleSelectChapter(currentSubject.id, nextChap.id, true);
    } else {
      const subIdx = SUBJECT_LIST.findIndex((s) => s.id === currentSubject.id);
      const nextSub = SUBJECT_LIST[(subIdx + 1) % SUBJECT_LIST.length];
      handleSelectSubject(nextSub.id);
    }
  }, [currentChapter.id, currentSubject, handleSelectChapter, handleSelectSubject]);

  // ============================================================================
  // Chapter RPG Quiz Logic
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

        if (isCrit) {
          soundEngine.playSecretUnlock();
          koiRef.current?.electricHit(0.72, 0.32, currentBoss.accentColor, 24);
          koiRef.current?.burst(0.72, 0.36, '#fbbf24', {
            count: 22,
            kind: 'goldCoin',
            withPaw: true,
          });
          setCoachSpeech(cleanUiCopy(pickRandom(COACH_REACTIONS.combo)));
        } else {
          soundEngine.playHeal();
          koiRef.current?.burst(0.72, 0.45, '#34d399', {
            count: 20,
            kind: 'starGlint',
            withPaw: true,
          });
          setCoachSpeech(cleanUiCopy(pickRandom(COACH_REACTIONS.correct)));
        }

        const xpGain = isCrit ? 15 : 10;
        updateSave((prev) => {
          const isNewMastery = !prev.masteredQuestionIds.includes(currentBattleQuestion.id);
          const grantPerQXp = isNewMastery || prev.dailyRewardedRunCount < DAILY_REWARDED_RUN_CAP;
          return {
            ...prev,
            xp: prev.xp + (grantPerQXp ? xpGain : 0),
            streak: prev.streak + 1,
            bestStreak: Math.max(prev.bestStreak, prev.streak + 1),
            masteredQuestionIds: isNewMastery
              ? [...prev.masteredQuestionIds, currentBattleQuestion.id]
              : prev.masteredQuestionIds,
            wrongQuestionIds: prev.wrongQuestionIds.filter(
              (id) => id !== currentBattleQuestion.id,
            ),
          };
        });

        if (nextHp <= 0) {
          // Monster Defeated!
          const canEarnRunReward =
            nextCorrect > 0 && getTodayRewardedRuns(saveRef.current) < DAILY_REWARDED_RUN_CAP;
          const reward = canEarnRunReward
            ? Math.min(30, 15 + nextCorrect * 2 + (isCrit ? 5 : 0))
            : 0;
          const bonusXp = canEarnRunReward ? 25 : 0;
          if (reward > 0) {
            const updated = addTownHoneyCoins(reward);
            setCoins(updated);
          }
          setBattleVictoryCoins(reward);
          setBattleVictoryXp(bonusXp);
          setBattleBossDefeated(true);
          setBattleRewardCapped(!canEarnRunReward);
          setCoachSpeech(cleanUiCopy(pickRandom(COACH_REACTIONS.victory)));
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
        setCoachSpeech(cleanUiCopy(pickRandom(COACH_REACTIONS.wrong)));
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
      // Finished all questions in deck — require accuracy >= 50% for Boss victory, battleCorrect > 0 for any coins
      if (bossHp > 0) {
        const total = Math.max(1, battleDeck.length);
        const accuracy = battleCorrect / total;
        const defeated = accuracy >= 0.5;
        const underDailyCap = getTodayRewardedRuns(saveRef.current) < DAILY_REWARDED_RUN_CAP;
        const canEarnReward = battleCorrect > 0 && underDailyCap;
        const reward = canEarnReward
          ? defeated
            ? Math.min(28, 10 + battleCorrect * 3)
            : battleCorrect * 2
          : 0;
        const bonusXp = canEarnReward ? (defeated ? 20 : battleCorrect * 4) : 0;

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
          setCoachSpeech(cleanUiCopy(pickRandom(COACH_REACTIONS.victory)));
        } else {
          setCoachSpeech(
            battleCorrect === 0
              ? '本轮 0 题答对，怪物毫发无损！先回左侧看一遍大白话讲义再来反杀吧！'
              : '正确率未达 50%，怪物趁机溜走啦！复盘错题后再来一轮就能讨伐成功！',
          );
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
    setBattleEliminated([]);
    setBattleShowHint(false);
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
    setCoachSpeech('咔嚓！已帮你剪掉两个错误选项，剩下二选一超轻松！');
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
          const isNewMastery = !prev.masteredQuestionIds.includes(currentBlitzQ.id);
          const grantPerQXp = isNewMastery || prev.dailyRewardedRunCount < DAILY_REWARDED_RUN_CAP;
          return {
            ...prev,
            xp: prev.xp + (grantPerQXp ? 12 : 0),
            streak: prev.streak + 1,
            bestStreak: Math.max(prev.bestStreak, prev.streak + 1),
            masteredQuestionIds: isNewMastery
              ? [...prev.masteredQuestionIds, currentBlitzQ.id]
              : prev.masteredQuestionIds,
            wrongQuestionIds: prev.wrongQuestionIds.filter((id) => id !== currentBlitzQ.id),
          };
        });
      } else {
        soundEngine.playHurt();
        setBlitzCombo(0);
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
      const speedBonus = accuracy >= 0.6 ? (elapsed <= 90 ? 8 : elapsed <= 180 ? 4 : 0) : 0;
      const baseClear = accuracy >= 0.5 ? 10 : 0;
      const reward = canEarnReward ? baseClear + blitzCorrect * 3 + speedBonus : 0;
      const bonusXp = canEarnReward ? (accuracy >= 0.5 ? 30 : blitzCorrect * 5) : 0;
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
    setBlitzEliminated([]);
    setBlitzShowHint(false);
  }, [blitzCorrect, blitzDeck.length, blitzIdx, blitzStartTs, updateSave]);

  const handleBlitzFifty = useCallback(() => {
    if (!currentBlitzQ || blitzSelectedOpt !== null || blitzFiftyLeft <= 0 || blitzEliminated.length > 0) {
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
      setWrongBattleFirstMastery(false);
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
        setWrongBattleFirstMastery(isFirstMastery);
        if (isFirstMastery) {
          const updated = addTownHoneyCoins(3);
          setCoins(updated);
        }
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
            xp: prev.xp + (fresh ? 12 : 0),
            dailyReviewCount: prev.dailyReviewCount + 1,
            wrongQuestionIds: prev.wrongQuestionIds.filter((id) => id !== currentWrongQ.id),
            masteredQuestionIds: fresh
              ? [...prev.masteredQuestionIds, currentWrongQ.id]
              : prev.masteredQuestionIds,
          };
        });
      } else {
        setWrongBattleFirstMastery(false);
        soundEngine.playHurt();
      }
    },
    [currentWrongQ, updateSave, wrongBattleSelected],
  );

  const handleWrongBattleNext = useCallback(() => {
    soundEngine.playClick();
    if (wrongBattleIdx + 1 >= wrongBattleDeck.length) {
      setWrongBattleActive(false);
      setWrongBattleFirstMastery(false);
      if (wrongBattleCleared > 0) {
        koiRef.current?.victoryShower(0.5, 0.4, 48);
        showToast(`★ 错题消灭战完成！共消灭 ${wrongBattleCleared} 道错题！`);
      }
      return;
    }
    setWrongBattleIdx((i) => i + 1);
    setWrongBattleSelected(null);
    setWrongBattleFirstMastery(false);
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
    const updated = addTownHoneyCoins(25);
    setCoins(updated);
    updateSave((prev) => ({
      ...prev,
      xp: prev.xp + 40,
      dailyRewardClaimedDate: getTodayKey(),
    }));
    koiRef.current?.victoryShower(0.5, 0.35, 60);
    showToast('★ 今日三步学习打卡宝箱已领取！+25 蜜罐币  +40 XP');
  }, [dailyAllDone, dailyClaimed, showToast, updateSave]);

  // Keyboard shortcuts (Fullscreen-first Esc close, 1-4 / A-D answer, Enter next)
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

      if (inInput || e.ctrlKey || e.metaKey || e.altKey) return;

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
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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
    wrongBattleActive,
    wrongBattleSelected,
  ]);

  if (!open) return null;

  const selectedPlan =
    GAOKAO_STUDY_PLANS.find((p) => p.id === save.chosenPlan) ?? GAOKAO_STUDY_PLANS[0];
  const sessionAccuracyPct =
    sessionAnswered > 0 ? Math.round((sessionCorrect / sessionAnswered) * 100) : 0;
  const chapterQuestionCounts = new Map<string, number>();
  for (const q of GAOKAO_QUIZ_BANK) {
    chapterQuestionCounts.set(q.chapterId, (chapterQuestionCounts.get(q.chapterId) ?? 0) + 1);
  }

  return (
    <div
      data-px-theme="school"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0b0a16]/88 p-2 sm:p-3"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      <style>{`
        @keyframes gkPopIn {
          0% { transform: translateY(6px) scale(0.985); opacity: 0; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        @keyframes gkBossShake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-6px) rotate(-2deg); }
          50% { transform: translateX(6px) rotate(2deg); }
          75% { transform: translateX(-4px); }
        }
        .gk-pop { animation: gkPopIn 220ms cubic-bezier(0.22, 1, 0.36, 1); }
        .gk-boss-shake { animation: gkBossShake 340ms ease-in-out; }
      `}</style>

      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="高考突击·六科零基础趣味通关学院"
        className="px-modal relative h-[min(95dvh,760px)] max-h-[96dvh] w-full max-w-6xl bg-[#0c1222] text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <KoiParticleOverlay ref={koiRef} />

        {/* Toast Banner */}
        {toastMsg && (
          <div className="pointer-events-none absolute top-12 left-1/2 z-50 -translate-x-1/2 inline-flex items-center gap-1.5 border-2 border-emerald-300 bg-emerald-950 px-3.5 py-1.5 text-xs font-extrabold text-emerald-100 shadow-[3px_3px_0_rgba(0,0,0,0.75)] gk-pop">
            <PixelUiIcon name="sparkle" size={14} />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* ==================== COMPACT SINGLE-LINE TOP BAR ==================== */}
        <div className="px-modal-head flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)]">
              <PixelUiIcon name="books" size={16} />
            </div>
            <h2 className="min-w-0 truncate text-xs sm:text-sm font-black tracking-wide text-[var(--px-head-fg)]">
              高考突击 · 六科零基础学院
            </h2>
            <span className="px-badge hidden sm:inline-flex shrink-0 items-center whitespace-nowrap text-[10px] tabular-nums">
              Lv.{levelInfo.level} {levelInfo.title}
            </span>
            <span
              className="hidden xl:inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[10px] font-bold text-amber-100/85 tabular-nums"
              title={`${character.nickname} · XP ${save.xp}`}
            >
              <span className="px-bar inline-block h-2 w-20">
                <span
                  className="px-bar-fill block bg-gradient-to-r from-emerald-400 to-cyan-300 transition-all duration-300"
                  style={{ width: `${levelInfo.pct}%` }}
                />
              </span>
              <span>
                {save.readChapterIds.length}/{CURRICULUM.totalChapters}讲 · {save.masteredQuestionIds.length}/{GAOKAO_QUIZ_BANK.length}题
              </span>
            </span>
          </div>

          {/* Right HUD Pills */}
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className="px-plate hidden lg:inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] text-emerald-200 tabular-nums"
              title={`本次打开学院累计作答 ${sessionAnswered} 题，答对 ${sessionCorrect} 题（正确率 ${sessionAccuracyPct}%）`}
            >
              <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-300" />
              <span>
                本次正确 {sessionCorrect}/{sessionAnswered} · {sessionAccuracyPct}%
              </span>
            </span>
            <span
              className="px-plate shrink-0 whitespace-nowrap text-[11px] text-orange-200 tabular-nums"
              title={`${character.nickname} · 历史最高连胜：${save.bestStreak}`}
            >
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              <span>{save.streak}</span>
            </span>
            <span
              className="px-plate hidden sm:inline-flex shrink-0 whitespace-nowrap text-[11px] text-cyan-200 tabular-nums"
              title="根据你已学讲义和掌握真题动态估算的当前总分"
            >
              <GraduationCap className="h-3.5 w-3.5 text-cyan-300" />
              <span>预估 {scoreEstimate.total}/750</span>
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

        {/* 4 Main Mode Tabs Bar */}
        <div
          role="tablist"
          aria-label="高考学院模式切换"
          className="shrink-0 flex items-center gap-1.5 overflow-x-auto border-b-2 border-[var(--px-ink)] bg-[#131d33] px-3 py-1.5 sm:px-4"
        >
          {(
            [
              { id: 'study', iconName: 'books' as PixelUiIconName, label: '边学边刷', badge: '主线' },
              {
                id: 'plan',
                iconName: 'map' as PixelUiIconName,
                label: '六科学习方案',
                badge: dailyAllDone && !dailyClaimed ? '可领奖!' : undefined,
              },
              { id: 'blitz', iconName: 'sparkle' as PixelUiIconName, label: '5分钟六科闪电战', badge: '6科连闯' },
              {
                id: 'wrong',
                iconName: 'heart' as PixelUiIconName,
                label: '错题急救本',
                badge: wrongQuestions.length > 0 ? `${wrongQuestions.length}题` : '已清空',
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

        {/* ==================== BODY CONTENT ==================== */}
        <div className="min-h-0 flex-1 overflow-hidden flex flex-col">
          {/* ============================================================== */}
          {/* TAB 1: 边学边刷 (DEFAULT HERO MODE)                            */}
          {/* ============================================================== */}
          {activeTab === 'study' && (
            <div className="min-h-0 flex-1 flex flex-col overflow-hidden">
              {/* 6-Subject Switcher Strip */}
              <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto border-b-2 border-[var(--px-ink)] bg-[#0f172a] px-3 py-1.5 [[data-px-fullscreen=true]_&]:py-2">
                {SUBJECT_LIST.map((sub) => {
                  const st = SUBJECT_STYLE[sub.id];
                  const active = sub.id === selectedSubjectId;
                  const doneCount = sub.chapters.filter((c) => readChapterSet.has(c.id)).length;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => handleSelectSubject(sub.id)}
                      className={`shrink-0 inline-flex items-center gap-1.5 border-2 px-2.5 py-1 text-xs font-extrabold transition-all cursor-pointer [[data-px-fullscreen=true]_&]:py-1.5 ${
                        active
                          ? `${st.border} ${st.activeBg} ${st.text} ring-1 ring-inset ring-white/15`
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
                      }`}
                    >
                      <PixelUiIcon name={SUBJECT_ICON_MAP[sub.id]} size={13} />
                      <span>{sub.name}</span>
                      <span className="bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-300">
                        {doneCount}/{sub.chapters.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Mobile / Tablet Chapter Picker + Lesson/Quiz Switcher */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-slate-900 px-3 py-1.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setChapterDrawerOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 border-2 border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-100 max-w-[58%] truncate cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                  <span className="truncate">{currentChapter.shortTitle}</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </button>

                <div className="inline-flex border-2 border-slate-700 bg-slate-950 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMobilePane('lesson');
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-black transition cursor-pointer ${
                      mobilePane === 'lesson'
                        ? 'bg-emerald-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <PixelUiIcon name="books" size={12} />
                    <span>大白话讲义</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMobilePane('quiz');
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-black transition cursor-pointer ${
                      mobilePane === 'quiz'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <PixelUiIcon name="sword" size={12} />
                    <span>闯关刷题</span>
                  </button>
                </div>
              </div>

              {/* Mobile Collapsible Chapter Drawer */}
              {chapterDrawerOpen && (
                <div className="shrink-0 max-h-56 overflow-y-auto border-b-2 border-emerald-400 bg-[#0b1324] p-2 lg:hidden gk-pop">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {currentSubject.chapters.map((ch) => {
                      const isSel = ch.id === currentChapter.id;
                      const isDone = readChapterSet.has(ch.id);
                      const qCount = chapterQuestionCounts.get(ch.id) ?? 0;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => handleSelectChapter(currentSubject.id, ch.id)}
                          className={`flex items-center justify-between gap-2 border-2 px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                            isSel
                              ? 'border-emerald-400 bg-[#0d2b22] text-emerald-100 font-black'
                              : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <span className="truncate tabular-nums">
                            {String(ch.order).padStart(2, '0')} {ch.shortTitle}
                          </span>
                          <span className="shrink-0 flex items-center gap-1 text-[10px] tabular-nums">
                            {qCount > 0 && (
                              <span className="bg-[#362208] px-1 text-amber-200">
                                {qCount}题
                              </span>
                            )}
                            {isDone && <span className="text-emerald-300">✓</span>}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Main 3-Column Desktop Layout (Sidebar + Lesson Pane + RPG Quiz Pane) */}
              <div className="min-h-0 flex-1 grid grid-cols-1 lg:grid-cols-[216px_minmax(0,1.12fr)_minmax(0,1fr)] [[data-px-fullscreen=true]_&]:lg:grid-cols-[252px_minmax(0,1.25fr)_minmax(0,1fr)] overflow-hidden">
                {/* LEFT SIDEBAR: Chapters (Desktop Only) */}
                <aside className="hidden lg:flex flex-col min-h-0 border-r-2 border-[var(--px-ink)] bg-[#0a101f]">
                  <div className="shrink-0 border-b-2 border-[var(--px-ink)] px-3 py-2">
                    <div className="text-xs font-black text-slate-100 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5">
                        <PixelUiIcon name={SUBJECT_ICON_MAP[currentSubject.id]} size={13} />
                        <span>{currentSubject.name}目录</span>
                      </span>
                      <span className="text-[10px] font-bold tabular-nums text-emerald-300">
                        {currentSubject.chapters.length} 讲
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-400 leading-snug">
                      {currentSubject.targetScore}
                    </p>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto p-1.5 space-y-1">
                    {currentSubject.chapters.map((ch) => {
                      const isSel = ch.id === currentChapter.id;
                      const isDone = readChapterSet.has(ch.id);
                      const qCount = chapterQuestionCounts.get(ch.id) ?? 0;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => handleSelectChapter(currentSubject.id, ch.id)}
                          className={`w-full flex items-start justify-between gap-1.5 border-2 px-2 py-1.5 text-left transition cursor-pointer ${
                            isSel
                              ? 'border-emerald-400 bg-[#0d2b22] text-emerald-100'
                              : 'border-slate-800/80 bg-slate-900 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 text-[11px] font-bold leading-snug">
                              <span className="shrink-0 text-[10px] font-black tabular-nums text-slate-400">
                                {String(ch.order).padStart(2, '0')}
                              </span>
                              <span className="truncate">{ch.shortTitle}</span>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 text-[10px] tabular-nums">
                              {isDone ? (
                                <span className="text-emerald-300 font-bold">✓ 已学</span>
                              ) : (
                                <span className="text-slate-500">待学习</span>
                              )}
                              {qCount > 0 && (
                                <span className="inline-flex items-center gap-0.5 bg-[#362208] px-1 text-amber-300 font-bold">
                                  <PixelUiIcon name="sword" size={10} />
                                  <span>{qCount}题</span>
                                </span>
                              )}
                            </div>
                          </div>
                          {isSel && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-emerald-300 mt-0.5" />}
                        </button>
                      );
                    })}
                  </div>
                </aside>

                {/* CENTER PANE: Plain-Chinese Markdown Lesson */}
                <section
                  ref={lessonScrollRef}
                  className={`min-h-0 flex-1 overflow-y-auto border-r-2 border-[var(--px-ink)] bg-[#0d1426] p-3 sm:p-4 [[data-px-fullscreen=true]_&]:p-5 ${
                    mobilePane === 'lesson' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  {/* Lesson Header Banner */}
                  <div className="mb-3 border-2 border-emerald-400/60 bg-[#0f2424] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 border border-emerald-400/60 bg-emerald-950 px-2.5 py-0.5 text-[10px] font-black text-emerald-200">
                        <PixelUiIcon name={SUBJECT_ICON_MAP[currentSubject.id]} size={12} />
                        <span>
                          {currentSubject.name} · {currentSubject.examTag}
                        </span>
                      </span>
                      {readChapterSet.has(currentChapter.id) ? (
                        <span className="inline-flex items-center gap-1 border border-emerald-400/50 bg-emerald-950 px-2.5 py-0.5 text-[10px] font-black text-emerald-200">
                          <CheckCircle2 className="h-3 w-3" /> 已学打卡
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 border border-amber-400/50 bg-[#362208] px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                          <span>读完底部打卡 +15 XP & +5</span>
                          <PixelUiIcon name="honey" size={11} />
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-sm sm:text-base font-black text-white leading-snug [[data-px-fullscreen=true]_&]:text-lg">
                      {currentChapter.title}
                    </h3>
                    {currentChapter.target && (
                      <p className="mt-1 flex items-start gap-1 text-xs text-sky-200/90 leading-relaxed">
                        <PixelUiIcon name="compass" size={12} className="mt-0.5" />
                        <span>{currentChapter.target}</span>
                      </p>
                    )}
                    {currentChapter.goal && (
                      <p className="mt-0.5 flex items-start gap-1 text-xs text-amber-200/90 leading-relaxed">
                        <PixelUiIcon name="trophy" size={12} className="mt-0.5" />
                        <span>{currentChapter.goal}</span>
                      </p>
                    )}
                  </div>

                  {/* Clean Rendered Markdown */}
                  <article className="space-y-3 text-[13px] sm:text-sm leading-relaxed text-slate-200">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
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
                          <p className="my-2 leading-relaxed text-slate-200/95">{children}</p>
                        ),
                        blockquote: ({ children }) => (
                          <blockquote className="my-3 border-2 border-amber-400/50 bg-[#24170a] px-3.5 py-2.5 text-xs sm:text-[13px] text-amber-100/95">
                            {children}
                          </blockquote>
                        ),
                        ul: ({ children }) => (
                          <ul className="my-2 list-disc space-y-1 pl-5 text-slate-200">{children}</ul>
                        ),
                        ol: ({ children }) => (
                          <ol className="my-2 list-decimal space-y-1 pl-5 text-slate-200">{children}</ol>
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

                  {/* Bottom Prominent Lesson Check-in CTA */}
                  <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border-2 border-emerald-400/75 bg-[#0e2624] p-3">
                    <button
                      type="button"
                      onClick={handleCheckInLesson}
                      className="px-btn px-btn-accent flex-1 py-2 text-xs sm:text-sm"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        {readChapterSet.has(currentChapter.id)
                          ? '本节已打卡 · 立刻去闯关刷题'
                          : '听懂这节啦！打卡领 +15 XP 并去刷题'}
                      </span>
                      <PixelUiIcon name="sword" size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={handleGoNextChapter}
                      className="px-btn shrink-0 px-3.5 py-2 text-xs"
                    >
                      <span>下一讲</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </section>

                {/* RIGHT PANE: Interactive RPG Monster Quiz */}
                <section
                  className={`min-h-0 flex-1 overflow-y-auto bg-[#0a1120] p-2.5 sm:p-3 space-y-2 [[data-px-fullscreen=true]_&]:p-4 [[data-px-fullscreen=true]_&]:space-y-3 ${
                    mobilePane === 'quiz' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  {/* Cute Chapter Study Monster Banner + HP Bar */}
                  <div
                    className={`border-2 p-2.5 [[data-px-fullscreen=true]_&]:p-3 transition-all ${currentBoss.badgeClass} ${
                      bossHitPulse ? 'gk-boss-shake ring-2 ring-amber-300' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-slate-950 [[data-px-fullscreen=true]_&]:h-11 [[data-px-fullscreen=true]_&]:w-11">
                          <PixelUiIcon name={BOSS_ICON_MAP[selectedSubjectId]} size={20} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs sm:text-sm font-black text-white truncate">
                              {currentBoss.name}
                            </span>
                            <span className="border border-white/20 bg-slate-950 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                              {currentBoss.title}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-200/85 line-clamp-1">
                            {isBattleFinished ? currentBoss.defeatLine : currentBoss.taunt}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="text-[10px] font-bold text-slate-300">怪物血量</div>
                        <div className="inline-flex items-center gap-1 text-xs sm:text-sm font-black tabular-nums text-rose-300">
                          <PixelUiIcon name="heart" size={13} />
                          <span>
                            {bossHp} / {bossMaxHp}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Live Monster HP Bar */}
                    <div className="px-bar mt-2 h-2.5 w-full">
                      <div
                        className="px-bar-fill bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300 transition-all duration-300"
                        style={{
                          width: `${Math.max(0, Math.round((bossHp / Math.max(1, bossMaxHp)) * 100))}%`,
                        }}
                      />
                    </div>

                    {/* Battle Status Row */}
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-bold tabular-nums text-slate-200">
                        <PixelUiIcon name="sword" size={12} />
                        <span>
                          第 {Math.min(battleIdx + 1, Math.max(1, battleDeck.length))} /{' '}
                          {Math.max(1, battleDeck.length)} 题
                        </span>
                      </span>
                      <div className="flex items-center gap-2">
                        {battleCombo >= 2 && (
                          <span className="inline-flex items-center gap-1 bg-[#362208] border border-orange-400 px-1.5 py-0.5 text-[10px] font-black tabular-nums text-orange-200">
                            <PixelUiIcon name="firework" size={11} />
                            <span>
                              {battleCombo} 连击{battleCombo >= 3 ? ' · 暴击×2伤!' : ''}
                            </span>
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            initChapterBattle(selectedSubjectId, selectedChapterId, masteredSet);
                          }}
                          className="inline-flex items-center gap-1 border border-white/25 bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
                          title="重新抽本节练习题"
                        >
                          <RotateCcw className="h-3 w-3" /> 换题重打
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Furry Coach Speech Bubble */}
                  <div className="flex items-start gap-2 border-2 border-amber-400/50 bg-[#24170a] px-2.5 py-1.5 text-[11px] sm:text-xs text-amber-100">
                    <PixelUiIcon name="pet" size={15} className="mt-0.5" />
                    <p className="leading-snug">{cleanUiCopy(coachSpeech)}</p>
                  </div>

                  {/* VICTORY / ROUND RESULT CARD */}
                  {isBattleFinished ? (
                    <div
                      className={`border-2 p-4 text-center space-y-2.5 gk-pop ${
                        battleBossDefeated
                          ? 'border-emerald-400 bg-[#0d2622]'
                          : 'border-amber-400 bg-[#24170a]'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <PixelUiIcon name={battleBossDefeated ? 'trophy' : 'shield'} size={28} />
                        <PixelUiIcon name={battleBossDefeated ? 'firework' : 'books'} size={24} />
                        <PixelUiIcon name={BOSS_ICON_MAP[selectedSubjectId]} size={28} />
                      </div>
                      <h4
                        className={`text-base sm:text-lg font-black ${
                          battleBossDefeated ? 'text-emerald-200' : 'text-amber-200'
                        }`}
                      >
                        {battleBossDefeated
                          ? `讨伐成功！${currentBoss.name} 已被击退！`
                          : `本轮挑战结束！${currentBoss.name} 尚未击退`}
                      </h4>
                      <p className="text-xs text-slate-200 leading-relaxed tabular-nums">
                        本轮答对 <strong className="text-emerald-300">{battleCorrect}</strong> /{' '}
                        {Math.max(1, battleDeck.length)} 题
                        {battleCorrect === 0
                          ? '（0% 正确率不发放奖励，先回看左侧讲义再来挑战吧！）'
                          : !battleBossDefeated
                            ? '（正确率达到 50% 即可击退怪物，继续加油！）'
                            : battleRewardCapped
                              ? `（今日 ${DAILY_REWARDED_RUN_CAP} 次悬赏已领满，可继续无限自由刷题！）`
                              : '，章节考点稳稳拿捏！战利品已存入你的钱包：'}
                      </p>
                      <div className="inline-flex items-center gap-3 border-2 border-amber-400 bg-slate-950 px-4 py-1.5 text-sm font-black tabular-nums">
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <span>+{battleVictoryCoins}</span>
                          <PixelUiIcon name="honey" size={14} />
                          <span>蜜罐币</span>
                        </span>
                        <span className="text-cyan-300">+{battleVictoryXp} XP</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playDoorOpen();
                            initChapterBattle(selectedSubjectId, selectedChapterId, masteredSet);
                          }}
                          className="px-btn px-3.5 py-2 text-xs"
                        >
                          <Swords className="h-3.5 w-3.5 text-amber-300" />
                          再刷一轮巩固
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
                    /* ACTIVE QUESTION CARD */
                    <div className="space-y-2 [[data-px-fullscreen=true]_&]:space-y-2.5 gk-pop" key={currentBattleQuestion.id}>
                      <div className="border-2 border-slate-700 bg-slate-900 p-2.5 sm:p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`border px-2 py-0.5 text-[10px] font-black ${
                                difficultyBadge(currentBattleQuestion.difficulty).cls
                              }`}
                            >
                              {difficultyBadge(currentBattleQuestion.difficulty).label}
                            </span>
                            <span className="border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                              {currentBattleQuestion.topic}
                            </span>
                          </div>
                          <span className="text-[10px] font-bold text-slate-300">
                            {masteredSet.has(currentBattleQuestion.id) ? '★ 已掌握' : '✦ 待攻克'}
                          </span>
                        </div>

                        <p className="text-xs sm:text-sm font-bold leading-relaxed text-white [[data-px-fullscreen=true]_&]:text-[15px]">
                          {currentBattleQuestion.prompt}
                        </p>

                        {/* Beginner Helper Buttons Row */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setBattleShowHint((v) => !v);
                              if (!battleShowHint) {
                                setCoachSpeech(cleanUiCopy(pickRandom(COACH_REACTIONS.hintUsed)));
                              }
                            }}
                            className="inline-flex items-center gap-1 border-2 border-amber-400/60 bg-[#362208] hover:brightness-115 px-2 py-1 text-[11px] font-bold text-amber-200 transition cursor-pointer"
                          >
                            <Lightbulb className="h-3.5 w-3.5 text-amber-300" />
                            <span>
                              {battleShowHint ? '收起大白话提示' : '不会？免费看大白话口诀提示'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={
                              battleFiftyLeft <= 0 ||
                              battleSelectedOpt !== null ||
                              battleEliminated.length > 0
                            }
                            onClick={handleBattleFiftyFifty}
                            className={`inline-flex items-center gap-1 border-2 px-2 py-1 text-[11px] font-bold transition ${
                              battleFiftyLeft > 0 &&
                              battleSelectedOpt === null &&
                              battleEliminated.length === 0
                                ? 'border-cyan-400/70 bg-[#0d2a3d] text-cyan-200 hover:brightness-115 cursor-pointer'
                                : 'border-slate-800 bg-slate-900 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <Scissors className="h-3 w-3" />
                            <span className="tabular-nums">排除两错项 ({battleFiftyLeft})</span>
                          </button>
                        </div>

                        {battleShowHint && (
                          <div className="flex items-start gap-1.5 border-2 border-amber-400/60 bg-[#2b1a08] px-2.5 py-1.5 text-xs leading-relaxed text-amber-100 gk-pop">
                            <PixelUiIcon name="guide" size={14} className="mt-0.5" />
                            <span>
                              <strong className="text-amber-300">大白话口诀提示：</strong>
                              {currentBattleQuestion.metaphorHint}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* 4 Touch-Friendly Option Cards */}
                      <div className="grid grid-cols-1 gap-1.5 [[data-px-fullscreen=true]_&]:gap-2">
                        {currentBattleQuestion.options.map((opt, idx) => {
                          const isEliminated = battleEliminated.includes(idx);
                          const revealed = battleSelectedOpt !== null;
                          const isCorrectOpt = idx === currentBattleQuestion.correctIndex;
                          const isSelected = battleSelectedOpt === idx;

                          let btnCls =
                            'border-slate-700 bg-slate-900 hover:border-emerald-400 hover:bg-slate-800 text-slate-100 cursor-pointer';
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
                              btnCls = 'border-rose-400 bg-[#361119] text-rose-100 cursor-default';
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
                              className={`flex items-start gap-2 border-2 px-2.5 py-2 text-left transition-all [[data-px-fullscreen=true]_&]:px-3 [[data-px-fullscreen=true]_&]:py-2.5 ${btnCls}`}
                            >
                              <span
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border-2 text-[11px] font-black [[data-px-fullscreen=true]_&]:h-6 [[data-px-fullscreen=true]_&]:w-6 [[data-px-fullscreen=true]_&]:text-xs ${badgeCls}`}
                              >
                                {OPTION_LETTERS[idx]}
                              </span>
                              <span className="flex-1 text-xs sm:text-[13px] font-semibold leading-snug">
                                {opt}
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

                      {/* Instant Friendly Explanation */}
                      {battleSelectedOpt !== null && (
                        <div
                          className={`border-2 p-2.5 space-y-2 gk-pop ${
                            battleSelectedOpt === currentBattleQuestion.correctIndex
                              ? 'border-emerald-400 bg-[#0d2b22]'
                              : 'border-rose-400 bg-[#361119]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span
                              className={`text-xs font-black ${
                                battleSelectedOpt === currentBattleQuestion.correctIndex
                                  ? 'text-emerald-200'
                                  : 'text-rose-200'
                              }`}
                            >
                              {battleSelectedOpt === currentBattleQuestion.correctIndex
                                ? '✓ 精准命中！怪物掉血啦！'
                                : `× 差一点点！正确答案是 ${OPTION_LETTERS[currentBattleQuestion.correctIndex]}（已自动收入错题急救本）`}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-slate-100">
                            <strong className="inline-flex items-center gap-1 text-amber-300 mr-1">
                              <PixelUiIcon name="books" size={12} />
                              <span>大白话精析：</span>
                            </strong>
                            {currentBattleQuestion.explanation}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            {battleSelectedOpt !== currentBattleQuestion.correctIndex ? (
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectChapter(
                                    currentBattleQuestion.subjectId,
                                    currentBattleQuestion.chapterId,
                                    true,
                                  );
                                }}
                                className="inline-flex items-center gap-1 border-2 border-sky-400/60 bg-[#0e263b] hover:brightness-115 px-2.5 py-1 text-[11px] font-bold text-sky-200 cursor-pointer"
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                                <span>回到对应讲义看看</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-emerald-300/90 font-bold">
                                按 Enter 快速下一题
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={handleBattleNext}
                              className="px-btn px-btn-accent px-3.5 py-1.5 text-xs"
                            >
                              <span>
                                {battleIdx + 1 >= battleDeck.length
                                  ? '结算本轮战利品 ★'
                                  : '下一题 →'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null}
                </section>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: 六科学习方案                                              */}
          {/* ============================================================== */}
          {activeTab === 'plan' && (
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 [[data-px-fullscreen=true]_&]:p-5 space-y-3.5 gk-pop">
              {/* Daily 3-Step Check-in Treasure Tracker */}
              <div className="border-2 border-amber-400/75 bg-[#1b1a29] p-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-black text-amber-200">
                        <PixelUiIcon name="clock" size={16} />
                        <span>今日三步零基础打卡任务</span>
                      </span>
                      <span className="inline-flex items-center gap-1 bg-[#362208] border border-amber-400/60 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        <span>每天可领 +25</span>
                        <PixelUiIcon name="honey" size={11} />
                        <span>&amp; +40 XP</span>
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      不用熬夜死磕！每天只要轻松完成这 3 件小事，分数就会肉眼可见往上蹿！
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
                          ? '领取今日 +25 蜜罐币宝箱'
                          : `已完成 ${[dailyReadDone, dailyQuizDone, dailyReviewDone].filter(Boolean).length}/3`}
                    </span>
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      done: dailyReadDone,
                      label: '1. 读懂并打卡 1 节大白话讲义',
                      count: `今日 ${save.dailyReadCount}/1`,
                      action: () => setActiveTab('study'),
                    },
                    {
                      done: dailyQuizDone,
                      label: '2. 打败 1 只章节小怪或完成闪电战',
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
                      className={`flex flex-col justify-between border-2 p-3 text-left transition cursor-pointer ${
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

              {/* Active Plan Summary + Daily Routine & Phases */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="border-2 border-slate-700 bg-slate-900 p-3.5 space-y-2.5">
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
                      <div
                        key={i}
                        className="border-2 border-slate-800 bg-slate-950 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-black text-white">
                          <span className="inline-flex items-center gap-1">
                            <PixelUiIcon name="clock" size={11} />
                            <span>{cleanUiCopy(b.time)}</span>
                          </span>
                          <span className="text-amber-200">{b.activity}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400 leading-snug">{cleanUiCopy(b.tip)}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-2 border-slate-700 bg-slate-900 p-3.5 space-y-2.5">
                  <h4 className="inline-flex items-center gap-1.5 text-sm font-black text-sky-200">
                    <PixelUiIcon name="map" size={14} />
                    <span>阶段通关路线图（0 → 450 及格线 → 550+）</span>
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
                    <span>六科零基础“提分性价比（Score-ROI）”排行榜</span>
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    点任意优先章节，直接跳进大白话讲义开啃！
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {selectedPlan.subjectMilestones.map((m) => {
                    const st = SUBJECT_STYLE[m.subjectId];
                    const sub = SUBJECT_BY_ID[m.subjectId];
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
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 [[data-px-fullscreen=true]_&]:p-6 gk-pop">
              {blitzPhase === 'ready' && (
                <div className="mx-auto max-w-2xl [[data-px-fullscreen=true]_&]:max-w-3xl border-2 border-amber-400 bg-[#1a1829] p-5 text-center space-y-3.5 shadow-[4px_4px_0_rgba(0,0,0,0.65)]">
                  <div className="flex items-center justify-center gap-3">
                    <PixelUiIcon name="sparkle" size={28} />
                    <PixelUiIcon name="books" size={32} />
                    <PixelUiIcon name="firework" size={28} />
                  </div>
                  <h3 className="text-lg sm:text-xl font-black text-amber-200">
                    5 分钟 · 六科全能闪电战
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    每轮从 <strong className="text-emerald-300">数·物·化·生·英·语</strong>{' '}
                    各随机抽取 1 道零基础高性价比送分/基础题（共 6 题）！连续答对叠加{' '}
                    <strong className="text-orange-300">★ ×1.0 → ×2.5 连击倍率</strong>，
                    3 分钟内完赛额外触发 <strong className="text-cyan-300">极速宝箱加成</strong>！
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                    {SUBJECT_LIST.map((sub) => (
                      <div
                        key={sub.id}
                        className="border-2 border-slate-700 bg-slate-950 py-2 px-1 text-center flex flex-col items-center gap-1"
                      >
                        <PixelUiIcon name={SUBJECT_ICON_MAP[sub.id]} size={20} />
                        <div className="text-[11px] font-black text-slate-200">
                          {sub.name}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="inline-flex items-center justify-center gap-1 text-xs text-slate-400 tabular-nums flex-wrap">
                    <span>
                      累计已完成闪电战：<strong className="text-amber-300">{save.blitzCompleted}</strong>{' '}
                      轮 · 今日悬赏剩余{' '}
                      <strong className="text-emerald-300">
                        {Math.max(0, DAILY_REWARDED_RUN_CAP - getTodayRewardedRuns(save))}/{DAILY_REWARDED_RUN_CAP}
                      </strong>{' '}
                      轮 · 正确率≥60%可触发极速加成
                    </span>
                    <PixelUiIcon name="honey" size={13} />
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
                <div className="mx-auto max-w-3xl [[data-px-fullscreen=true]_&]:max-w-4xl space-y-2.5 [[data-px-fullscreen=true]_&]:space-y-3 gk-pop" key={currentBlitzQ.id}>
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
                  <div className="border-2 border-slate-700 bg-slate-900 p-3.5 [[data-px-fullscreen=true]_&]:p-4 space-y-2.5">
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
                          className="inline-flex items-center gap-1 border-2 border-amber-400/60 bg-[#362208] px-2.5 py-1 text-[11px] font-bold text-amber-200 cursor-pointer"
                        >
                          <PixelUiIcon name="guide" size={12} />
                          <span>{blitzShowHint ? '收起提示' : '免费看口诀'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={
                            blitzFiftyLeft <= 0 ||
                            blitzSelectedOpt !== null ||
                            blitzEliminated.length > 0
                          }
                          onClick={handleBlitzFifty}
                          className={`inline-flex items-center gap-1 border-2 px-2.5 py-1 text-[11px] font-bold ${
                            blitzFiftyLeft > 0 &&
                            blitzSelectedOpt === null &&
                            blitzEliminated.length === 0
                              ? 'border-cyan-400/70 bg-[#0d2a3d] text-cyan-200 cursor-pointer'
                              : 'border-slate-800 bg-slate-900 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <Scissors className="h-3 w-3" />
                          <span className="tabular-nums">50/50 ({blitzFiftyLeft})</span>
                        </button>
                      </div>
                    </div>

                    <h4 className="text-sm sm:text-base font-bold leading-relaxed text-white">
                      {currentBlitzQ.prompt}
                    </h4>

                    {blitzShowHint && (
                      <div className="flex items-start gap-1.5 border-2 border-amber-400/60 bg-[#2b1a08] px-3 py-2 text-xs text-amber-100">
                        <PixelUiIcon name="guide" size={13} className="mt-0.5" />
                        <span>
                          <strong className="text-amber-300">大白话提示：</strong>
                          {currentBlitzQ.metaphorHint}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Options */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 [[data-px-fullscreen=true]_&]:gap-3">
                    {currentBlitzQ.options.map((opt, idx) => {
                      const isElim = blitzEliminated.includes(idx);
                      const rev = blitzSelectedOpt !== null;
                      const isCor = idx === currentBlitzQ.correctIndex;
                      const isSel = blitzSelectedOpt === idx;
                      let cls =
                        'border-slate-700 bg-slate-900 hover:border-amber-400 text-slate-100 cursor-pointer';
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
                          className={`flex items-start gap-2.5 border-2 p-2.5 [[data-px-fullscreen=true]_&]:p-3.5 text-left transition ${cls}`}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-white/20 bg-slate-950 text-xs font-black">
                            {OPTION_LETTERS[idx]}
                          </span>
                          <span className="text-xs sm:text-[13px] font-semibold leading-relaxed">
                            {opt}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {blitzSelectedOpt !== null && (
                    <div className="border-2 border-emerald-400/65 bg-slate-900 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 gk-pop">
                      <p className="text-xs leading-relaxed text-slate-200 flex-1">
                        <strong className="inline-flex items-center gap-1 text-amber-300 mr-1">
                          <PixelUiIcon name="books" size={12} />
                          <span>速记解析：</span>
                        </strong>
                        {currentBlitzQ.explanation}
                      </p>
                      <button
                        type="button"
                        onClick={handleBlitzNext}
                        className="px-btn px-btn-accent shrink-0 px-4 py-2 text-xs"
                      >
                        {blitzIdx + 1 >= blitzDeck.length ? '开启战利品宝箱 ★' : '下一科 →'}
                      </button>
                    </div>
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
                        ? '本轮 0 题答对不发放悬赏，先去「边学边刷」或「错题急救本」热身吧！'
                        : `今日 ${DAILY_REWARDED_RUN_CAP} 次悬赏奖励已领满，可继续无限自由练习刷题！`}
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
                      再来一轮闪电战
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
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 [[data-px-fullscreen=true]_&]:p-6 space-y-3.5 gk-pop">
              {wrongBattleActive && currentWrongQ ? (
                /* INSTANT WRONG-QUESTION ELIMINATION BATTLE */
                <div className="mx-auto max-w-3xl [[data-px-fullscreen=true]_&]:max-w-4xl space-y-2.5 [[data-px-fullscreen=true]_&]:space-y-3 gk-pop" key={currentWrongQ.id}>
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

                  <div className="border-2 border-slate-700 bg-slate-900 p-3.5 [[data-px-fullscreen=true]_&]:p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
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
                        className="inline-flex items-center gap-1 border-2 border-amber-400/60 bg-[#362208] px-2.5 py-1 text-[11px] font-bold text-amber-200 cursor-pointer"
                      >
                        <PixelUiIcon name="guide" size={12} />
                        <span>{wrongBattleHint ? '收起提示' : '看大白话提示'}</span>
                      </button>
                    </div>
                    <p className="text-sm sm:text-base font-bold text-white leading-relaxed">
                      {currentWrongQ.prompt}
                    </p>
                    {wrongBattleHint && (
                      <div className="flex items-start gap-1.5 border-2 border-amber-400/60 bg-[#2b1a08] px-3 py-2 text-xs text-amber-100">
                        <PixelUiIcon name="guide" size={13} className="mt-0.5" />
                        <span>{currentWrongQ.metaphorHint}</span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 [[data-px-fullscreen=true]_&]:gap-3">
                    {currentWrongQ.options.map((opt, idx) => {
                      const rev = wrongBattleSelected !== null;
                      const isCor = idx === currentWrongQ.correctIndex;
                      const isSel = wrongBattleSelected === idx;
                      let cls =
                        'border-slate-700 bg-slate-900 hover:border-emerald-400 text-slate-100 cursor-pointer';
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
                          className={`flex items-start gap-2.5 border-2 p-2.5 [[data-px-fullscreen=true]_&]:p-3.5 text-left transition ${cls}`}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-white/20 bg-slate-950 text-xs font-black">
                            {OPTION_LETTERS[idx]}
                          </span>
                          <span className="text-xs sm:text-[13px] font-semibold leading-relaxed">
                            {opt}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {wrongBattleSelected !== null && (
                    <div className="border-2 border-emerald-400/65 bg-slate-900 p-3 space-y-2 gk-pop">
                      <div className="text-xs font-black text-emerald-200">
                        {wrongBattleSelected === currentWrongQ.correctIndex
                          ? wrongBattleFirstMastery
                            ? '✓ 啪！这道错题已被成功消灭，从错题本永久移除！+3 蜜罐币 +12 XP'
                            : '✓ 啪！这道错题已被成功消灭，从错题本永久移除！（本题首通奖励已领，本次巩固不重复发奖）'
                          : `× 还没彻底拿下，先保留在错题本里！正确答案：${OPTION_LETTERS[currentWrongQ.correctIndex]}`}
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">
                        {currentWrongQ.explanation}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectChapter(
                              currentWrongQ.subjectId,
                              currentWrongQ.chapterId,
                              true,
                            )
                          }
                          className="inline-flex items-center gap-1 border-2 border-sky-400/60 bg-[#0e263b] px-3 py-1.5 text-xs font-bold text-sky-200 cursor-pointer"
                        >
                          <PixelUiIcon name="books" size={13} />
                          <span>去看本节大白话讲义</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleWrongBattleNext}
                          className="px-btn px-btn-accent px-4 py-2 text-xs"
                        >
                          {wrongBattleIdx + 1 >= wrongBattleDeck.length
                            ? '完成消灭战 ★'
                            : '下一道错题 →'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : wrongQuestions.length === 0 ? (
                /* EMPTY STATE */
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
                    只要你在「边学边刷」或「六科闪电战」中做错任何题，小福瑞助教都会自动帮你收进这里，附带大白话口诀和一键回看讲义！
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
                /* WRONG QUESTION LIST GROUPED BY SUBJECT */
                <div className="space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-2 border-rose-400/70 bg-[#24131c] p-3.5">
                    <div>
                      <h3 className="inline-flex items-center gap-1.5 text-base font-black tabular-nums text-rose-200">
                        <PixelUiIcon name="heart" size={16} />
                        <span>错题急救本（待消灭 {wrongQuestions.length} 题）</span>
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-300">
                        错题就是高考前最值钱的提分矿！在「错题消灭战」里答对一次即可永久移除并赢 +3 蜜罐币！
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
                          <span className={`inline-flex items-center gap-1.5 text-sm font-black tabular-nums ${st.text}`}>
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
                            <PixelUiIcon name="sword" size={12} />
                            <span>只消灭{subject.name}错题</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {questions.map((q) => (
                            <div
                              key={q.id}
                              className="border-2 border-slate-700 bg-slate-900 p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                                  考点：{q.topic}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectChapter(q.subjectId, q.chapterId, true)
                                  }
                                  className="inline-flex items-center gap-1 border border-sky-400/60 bg-[#0e263b] hover:brightness-115 px-2 py-0.5 text-[10px] font-bold text-sky-200 cursor-pointer"
                                >
                                  <BookOpen className="h-3 w-3" />
                                  看对应讲义
                                </button>
                              </div>
                              <p className="text-xs sm:text-[13px] font-bold text-white leading-snug">
                                {q.prompt}
                              </p>
                              <div className="text-xs font-extrabold text-emerald-300">
                                ✓ 正确答案：{OPTION_LETTERS[q.correctIndex]}.{' '}
                                {q.options[q.correctIndex]}
                              </div>
                              <p className="flex items-start gap-1 border border-amber-400/40 bg-[#24170a] px-2.5 py-1.5 text-[11px] text-amber-100 leading-relaxed">
                                <PixelUiIcon name="guide" size={12} className="mt-0.5" />
                                <span>
                                  <strong className="text-amber-300">口诀：</strong>
                                  {q.metaphorHint}
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-300 leading-relaxed">
                                {q.explanation}
                              </p>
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

        {/* Footer Micro-Tip Bar (Desktop Only) */}
        <div className="hidden sm:flex shrink-0 items-center justify-between border-t-2 border-[var(--px-ink)] bg-[#080d1a] px-4 py-1.5 text-[10px] text-slate-400 [@media(max-height:540px)]:hidden">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-emerald-400" />
            <span>
              100% 离线内置 6 科 85 讲大白话讲义 + 180 道零基础渐进真题 · 进度自动本地保存
            </span>
          </span>
          <span>快捷键：1-4 / A-D 答题 · Enter 下一题 · Esc 返回</span>
        </div>
      </div>
    </div>
  );
}
