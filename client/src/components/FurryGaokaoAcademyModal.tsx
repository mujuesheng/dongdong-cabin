import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import 'katex/dist/katex.min.css';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Lightbulb,
  ListTree,
  RotateCcw,
  Scissors,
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
import { isElementTopmostDialog, subscribeVisibleDialogs } from '../lib/externalDialogTracker';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { GaokaoRichText } from './GaokaoRichText';
import { GaokaoCheatCardBanner, GaokaoDeepExplanationCard } from './GaokaoStudyWidgets';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { PixelUiIcon } from './PixelUiIcons';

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

const SUBJECT_FULL_SCORE: Readonly<Record<GaokaoSubjectId, number>> = {
  math: 150,
  physics: 100,
  chemistry: 100,
  biology: 100,
  english: 150,
  chinese: 150,
};

const RAW_EMOJI_RE =
  /[\u{1F300}-\u{1FAFF}\u{23F0}-\u{23FF}\u{2600}-\u{27BF}\u{2B50}\uFE0F\u200D]/gu;

function cleanUiCopy(text: string): string {
  return text
    .replace(RAW_EMOJI_RE, (ch) => (ch === '★' || ch === '✦' || ch === '✓' ? ch : ''))
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// ============================================================================
// Persistent Save State & Economy Constants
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
type DifficultyFilter = 0 | 1 | 2 | 3;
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
  dailyReviewXpQuestionIds: string[];
  dailyRewardClaimedDate: string;
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

const VALID_CHAPTER_IDS = new Set<string>(
  SUBJECT_LIST.flatMap((s) => s.chapters.map((c) => c.id)),
);
const VALID_QUESTION_IDS = new Set<string>(GAOKAO_QUIZ_BANK.map((q) => q.id));

const getMonoNow = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

function sanitizeDateKey(value: unknown): string {
  return typeof value === 'string' && DATE_KEY_RE.test(value) ? value : '';
}

function isSameOrFutureDate(storedDate: string | undefined, todayKey: string): boolean {
  return Boolean(storedDate && DATE_KEY_RE.test(storedDate) && storedDate >= todayKey);
}

function maxDateKey(storedDate: string | undefined, todayKey: string): string {
  return storedDate && DATE_KEY_RE.test(storedDate) && storedDate > todayKey
    ? storedDate
    : todayKey;
}

function canClaimDailyReward(lastClaimDate: string | undefined, todayKey: string): boolean {
  const validLast = sanitizeDateKey(lastClaimDate);
  return !validLast || todayKey > validLast;
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayRewardedRuns(s: GaokaoAcademySave): number {
  return isSameOrFutureDate(s.dailyDate, getTodayKey()) ? s.dailyRewardedRunCount : 0;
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
    dailyReviewXpQuestionIds: [],
    dailyRewardClaimedDate: '',
  };
}

function loadSave(): GaokaoAcademySave {
  const base = createDefaultSave();
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsedRaw: unknown = JSON.parse(raw);
    if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) return base;
    const parsed = parsedRaw as Partial<GaokaoAcademySave>;
    const today = getTodayKey();
    const storedDailyDate = sanitizeDateKey(parsed.dailyDate);
    const keepDaily = isSameOrFutureDate(storedDailyDate, today);

    const sanitizeIdList = (val: unknown, validSet?: ReadonlySet<string>): string[] => {
      if (!Array.isArray(val)) return [];
      const seen = new Set<string>();
      const out: string[] = [];
      for (const item of val) {
        if (
          typeof item === 'string' &&
          item.length > 0 &&
          (!validSet || validSet.has(item)) &&
          !seen.has(item)
        ) {
          seen.add(item);
          out.push(item);
        }
      }
      return out;
    };
    const clampNonNegInt = (val: unknown): number =>
      typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;

    const streak = clampNonNegInt(parsed.streak);
    const bestStreak = Math.max(streak, clampNonNegInt(parsed.bestStreak));

    return {
      readChapterIds: sanitizeIdList(parsed.readChapterIds, VALID_CHAPTER_IDS),
      masteredQuestionIds: sanitizeIdList(parsed.masteredQuestionIds, VALID_QUESTION_IDS),
      wrongQuestionIds: sanitizeIdList(parsed.wrongQuestionIds, VALID_QUESTION_IDS),
      claimedChapterChestIds: sanitizeIdList(parsed.claimedChapterChestIds, VALID_CHAPTER_IDS),
      xp: clampNonNegInt(parsed.xp),
      streak,
      bestStreak,
      bossesDefeated: clampNonNegInt(parsed.bossesDefeated),
      blitzCompleted: clampNonNegInt(parsed.blitzCompleted),
      chosenPlan:
        parsed.chosenPlan === 'plan30' ||
        parsed.chosenPlan === 'plan60' ||
        parsed.chosenPlan === 'plan90'
          ? parsed.chosenPlan
          : 'plan30',
      dailyDate: maxDateKey(storedDailyDate, today),
      dailyReadCount: keepDaily ? clampNonNegInt(parsed.dailyReadCount) : 0,
      dailyQuizCount: keepDaily ? clampNonNegInt(parsed.dailyQuizCount) : 0,
      dailyReviewCount: keepDaily ? clampNonNegInt(parsed.dailyReviewCount) : 0,
      dailyRewardedRunCount: keepDaily ? clampNonNegInt(parsed.dailyRewardedRunCount) : 0,
      dailyReviewXpQuestionIds: keepDaily
        ? sanitizeIdList(parsed.dailyReviewXpQuestionIds, VALID_QUESTION_IDS)
        : [],
      dailyRewardClaimedDate: sanitizeDateKey(parsed.dailyRewardClaimedDate),
    };
  } catch {
    return base;
  }
}

function persistSave(save: GaokaoAcademySave): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    storage.setItem(STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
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

function difficultyText(d: 1 | 2 | 3): string {
  if (d === 1) return '基础';
  if (d === 2) return '母题';
  return '拔高';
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
    const full = SUBJECT_FULL_SCORE[sub.id];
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
  if (pool.length === 0) {
    pool = exactAll;
  }

  const sampled =
    deckMode === 'unmastered'
      ? [
          ...shuffle(pool.filter((q) => !masteredIds.has(q.id))),
          ...shuffle(pool.filter((q) => masteredIds.has(q.id))),
        ].slice(0, 8)
      : shuffle(pool).slice(0, 8);
  return sampled.sort((a, b) => a.difficulty - b.difficulty);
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

  // Study Workspace State (Option 1: default collapsed drawer + warm-paper 2-col split)
  const [selectedSubjectId, setSelectedSubjectId] = useState<GaokaoSubjectId>('math');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('math-01');
  const [viewMode, setViewMode] = useState<StudyViewMode>('split');
  const [mobilePane, setMobilePane] = useState<'lesson' | 'quiz'>('lesson');
  const [chapterDrawerOpen, setChapterDrawerOpen] = useState<boolean>(false);
  const [quizCheatCardOpen, setQuizCheatCardOpen] = useState<boolean>(false);
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>(0);
  const [deckFilterMode, setDeckFilterMode] = useState<DeckFilterMode>('unmastered');

  // Chapter Practice State
  const [battleDeck, setBattleDeck] = useState<GaokaoQuestion[]>([]);
  const [battleIdx, setBattleIdx] = useState<number>(0);
  const [bossHp, setBossHp] = useState<number>(5);
  const [bossMaxHp, setBossMaxHp] = useState<number>(5);
  const [battleCombo, setBattleCombo] = useState<number>(0);
  const [battleCorrect, setBattleCorrect] = useState<number>(0);
  const [battleAttempted, setBattleAttempted] = useState<number>(0);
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
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Blitz 6-Subject Gauntlet State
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

  // Wrong-Answer Review State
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
  const battleSettledRef = useRef<boolean>(false);
  const battleAnsweredRef = useRef<boolean>(false);
  const pendingBossKillRef = useRef<{ correct: number; isCrit: boolean } | null>(null);
  const blitzSettledRef = useRef<boolean>(false);
  const blitzAnsweredRef = useRef<boolean>(false);
  const wrongAnsweredRef = useRef<boolean>(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const chapterDrawerRef = useRef<HTMLDivElement | null>(null);
  const backdropPointerDownRef = useRef<boolean>(false);
  const modeTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const lessonScrollRef = useRef<HTMLDivElement | null>(null);
  const quizScrollRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const updateSave = useCallback((updater: (prev: GaokaoAcademySave) => GaokaoAcademySave) => {
    const prev = saveRef.current;
    const today = getTodayKey();
    const keepDaily = isSameOrFutureDate(prev.dailyDate, today);
    const base: GaokaoAcademySave = keepDaily
      ? {
          ...prev,
          dailyDate: maxDateKey(prev.dailyDate, today),
        }
      : {
          ...prev,
          dailyDate: maxDateKey(prev.dailyDate, today),
          dailyReadCount: 0,
          dailyQuizCount: 0,
          dailyReviewCount: 0,
          dailyRewardedRunCount: 0,
          dailyReviewXpQuestionIds: [],
        };
    const next = updater(base);
    saveRef.current = next;
    if (!persistSave(next)) {
      showToast('本地存档写入失败，当前学习进度未能保存，请检查浏览器存储空间');
    }
    setSave(next);
  }, [showToast]);

  const commitRewardedSave = useCallback(
    (
      updater: (prev: GaokaoAcademySave) => GaokaoAcademySave,
      coinsToAdd: number,
    ): { ok: boolean; coins: number; appliedDelta: number } => {
      const prev = saveRef.current;
      const today = getTodayKey();
      const keepDaily = isSameOrFutureDate(prev.dailyDate, today);
      const base: GaokaoAcademySave = keepDaily
        ? {
            ...prev,
            dailyDate: maxDateKey(prev.dailyDate, today),
          }
        : {
            ...prev,
            dailyDate: maxDateKey(prev.dailyDate, today),
            dailyReadCount: 0,
            dailyQuizCount: 0,
            dailyReviewCount: 0,
            dailyRewardedRunCount: 0,
            dailyReviewXpQuestionIds: [],
          };
      const next = updater(base);
      if (!persistSave(next)) {
        showToast('本地存档写入失败，蜜罐币奖励未发放，请检查浏览器存储空间');
        return { ok: false, coins: getTownHoneyCoins(), appliedDelta: 0 };
      }
      saveRef.current = next;
      setSave(next);

      if (coinsToAdd > 0) {
        const credit = tryAddTownHoneyCoins(coinsToAdd, { skipArcadeMultiplier: true });
        if (!credit.ok) {
          saveRef.current = prev;
          persistSave(prev);
          setSave(prev);
          showToast('全镇钱包写入失败，本次进度与奖励已回滚，请检查浏览器存储空间');
          return { ok: false, coins: credit.coins, appliedDelta: 0 };
        }
        setCoins(credit.coins);
        return credit;
      }

      return { ok: true, coins: getTownHoneyCoins(), appliedDelta: 0 };
    },
    [showToast],
  );

  const settlePendingBossKill = useCallback(
    (showSummary: boolean) => {
      const pending = pendingBossKillRef.current;
      if (!pending || battleSettledRef.current) return false;
      battleSettledRef.current = true;
      pendingBossKillRef.current = null;
      const canEarnRunReward =
        pending.correct > 0 && getTodayRewardedRuns(saveRef.current) < DAILY_REWARDED_RUN_CAP;
      const reward = canEarnRunReward
        ? Math.min(36, 18 + pending.correct * 3 + (pending.isCrit ? 6 : 0))
        : 0;
      const bonusXp = canEarnRunReward ? 35 : 0;
      const res = commitRewardedSave(
        (prev) => ({
          ...prev,
          xp: prev.xp + bonusXp,
          bossesDefeated: prev.bossesDefeated + 1,
          dailyQuizCount: prev.dailyQuizCount + 1,
          dailyRewardedRunCount: canEarnRunReward
            ? prev.dailyRewardedRunCount + 1
            : prev.dailyRewardedRunCount,
        }),
        reward,
      );
      if (!res.ok) {
        battleSettledRef.current = false;
        pendingBossKillRef.current = pending;
        return false;
      }
      if (showSummary) {
        setBattleVictoryCoins(res.appliedDelta);
        setBattleVictoryXp(bonusXp);
        setBattleBossDefeated(true);
        setBattleRewardCapped(!canEarnRunReward);
        if (victoryTimerRef.current !== null) {
          window.clearTimeout(victoryTimerRef.current);
        }
        victoryTimerRef.current = window.setTimeout(() => {
          koiRef.current?.victoryShower(0.65, 0.35, 36);
          victoryTimerRef.current = null;
        }, 120);
      }
      return true;
    },
    [commitRewardedSave],
  );
  const settlePendingBossKillRef = useRef(settlePendingBossKill);
  settlePendingBossKillRef.current = settlePendingBossKill;

  const handleRequestClose = useCallback(() => {
    settlePendingBossKill(false);
    onClose();
  }, [onClose, settlePendingBossKill]);

  const initChapterBattle = useCallback(
    (
      subjectId: GaokaoSubjectId,
      chapterId: string,
      masteredIds?: Set<string>,
      diffFilter: DifficultyFilter = 0,
      deckMode: DeckFilterMode = 'unmastered',
    ) => {
      settlePendingBossKill(false);
      const mSet = masteredIds ?? new Set(saveRef.current.masteredQuestionIds);
      const deck = buildChapterBattleDeck(subjectId, chapterId, mSet, diffFilter, deckMode);
      const hp = Math.min(8, Math.max(4, deck.length));
      battleSettledRef.current = false;
      battleAnsweredRef.current = false;
      pendingBossKillRef.current = null;
      setBattleDeck(deck);
      setBattleIdx(0);
      setBossHp(hp);
      setBossMaxHp(hp);
      setBattleCombo(0);
      setBattleCorrect(0);
      setBattleAttempted(0);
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
    [settlePendingBossKill],
  );

  // Sync wallet & save on open + live coin updates; reset transient Blitz / Wrong-Battle state on close/reopen
  const blitzPausedAtRef = useRef<number | null>(null);
  const selectedSubjectIdRef = useRef<GaokaoSubjectId>(selectedSubjectId);
  selectedSubjectIdRef.current = selectedSubjectId;
  const selectedChapterIdRef = useRef<string>(selectedChapterId);
  selectedChapterIdRef.current = selectedChapterId;
  const difficultyFilterRef = useRef<DifficultyFilter>(difficultyFilter);
  difficultyFilterRef.current = difficultyFilter;
  const deckFilterModeRef = useRef<DeckFilterMode>(deckFilterMode);
  deckFilterModeRef.current = deckFilterMode;

  useEffect(() => {
    battleAnsweredRef.current = false;
    blitzSettledRef.current = false;
    blitzAnsweredRef.current = false;
    wrongAnsweredRef.current = false;
    blitzPausedAtRef.current = null;
    setBlitzPhase('ready');
    setBlitzStartTs(0);
    setBlitzElapsedSec(0);
    setBlitzSelectedOpt(null);
    setWrongBattleActive(false);
    setWrongBattleSelected(null);
    if (!open) {
      settlePendingBossKill(false);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
        victoryTimerRef.current = null;
      }
      setToastMsg(null);
      setChapterDrawerOpen(false);
      setQuizCheatCardOpen(false);
      return;
    }
    pendingBossKillRef.current = null;
    battleSettledRef.current = false;
    const loaded = loadSave();
    saveRef.current = loaded;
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
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key === null ||
        ev.key === STORAGE_KEY ||
        ev.key === 'furry_town_active_slot_v1'
      ) {
        const reloaded = loadSave();
        saveRef.current = reloaded;
        setSave(reloaded);
      }
      if (
        ev.key === null ||
        ev.key === 'dongdong_lying_flat_v1' ||
        ev.key === 'dongdong_town_meta_v1' ||
        ev.key === 'dongdong_town_honey_coins_v1' ||
        ev.key === 'furry_town_active_slot_v1'
      ) {
        setCoins(getTownHoneyCoins());
      }
    };
    const onSaveSlotChanged = () => {
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
        victoryTimerRef.current = null;
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setToastMsg(null);
      setChapterDrawerOpen(false);
      setQuizCheatCardOpen(false);
      // Clear pending settlement BEFORE reloading so previous slot's victory is never written into the new slot
      pendingBossKillRef.current = null;
      battleSettledRef.current = false;
      battleAnsweredRef.current = false;
      blitzSettledRef.current = false;
      blitzAnsweredRef.current = false;
      wrongAnsweredRef.current = false;
      blitzPausedAtRef.current = null;
      setBlitzPhase('ready');
      setBlitzDeck([]);
      setBlitzIdx(0);
      setBlitzStartTs(0);
      setBlitzElapsedSec(0);
      setBlitzSelectedOpt(null);
      setBlitzInstantBonus(null);
      setWrongBattleActive(false);
      setWrongBattleDeck([]);
      setWrongBattleIdx(0);
      setWrongBattleSelected(null);
      setWrongBattleBonus(null);
      setWrongBattleHint(false);
      setWrongBattleCleared(0);
      const reloaded = loadSave();
      saveRef.current = reloaded;
      setSave(reloaded);
      setCoins(getTownHoneyCoins());
      setSessionAnswered(0);
      setSessionCorrect(0);
      initChapterBattle(
        selectedSubjectIdRef.current,
        selectedChapterIdRef.current,
        new Set(reloaded.masteredQuestionIds),
        difficultyFilterRef.current,
        deckFilterModeRef.current,
      );
    };
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
      window.removeEventListener('storage', onStorage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    return () => {
      settlePendingBossKillRef.current(false);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
        victoryTimerRef.current = null;
      }
    };
  }, []);

  // Pause Blitz timer when leaving Blitz tab, hidden/blurred, or occluded by another dialog, and shift blitzStartTs on return
  useEffect(() => {
    if (!open || blitzPhase !== 'playing') {
      blitzPausedAtRef.current = null;
      return;
    }
    if (activeTab !== 'blitz') {
      if (blitzPausedAtRef.current === null) {
        blitzPausedAtRef.current = getMonoNow();
      }
      return;
    }
    let effectiveStartTs = blitzStartTs;
    let windowBlurred = typeof document !== 'undefined' ? !document.hasFocus() : false;

    const isBlocked = () =>
      (typeof document !== 'undefined' && document.hidden) ||
      windowBlurred ||
      (Boolean(modalRef.current) && !isElementTopmostDialog(modalRef.current));

    const pauseClock = () => {
      if (blitzPausedAtRef.current === null) {
        blitzPausedAtRef.current = getMonoNow();
      }
    };

    const resumeClock = () => {
      if (isBlocked()) return;
      if (blitzPausedAtRef.current !== null) {
        const pausedMs = Math.max(0, getMonoNow() - blitzPausedAtRef.current);
        blitzPausedAtRef.current = null;
        if (pausedMs > 0) {
          effectiveStartTs += pausedMs;
          setBlitzStartTs(effectiveStartTs);
        }
      }
      setBlitzElapsedSec(Math.max(0, Math.floor((getMonoNow() - effectiveStartTs) / 1000)));
    };

    const syncClockPauseState = () => {
      if (isBlocked()) {
        pauseClock();
      } else {
        resumeClock();
      }
    };

    syncClockPauseState();

    const handleVisibilityChange = () => {
      syncClockPauseState();
    };
    const handleWindowBlur = () => {
      windowBlurred = true;
      pauseClock();
    };
    const handleWindowFocus = () => {
      windowBlurred = false;
      syncClockPauseState();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    const unsubscribeDialogs = subscribeVisibleDialogs(syncClockPauseState);
    const id = window.setInterval(() => {
      if (isBlocked()) {
        pauseClock();
        return;
      }
      if (blitzPausedAtRef.current !== null) {
        resumeClock();
        return;
      }
      setBlitzElapsedSec(Math.max(0, Math.floor((getMonoNow() - effectiveStartTs) / 1000)));
    }, 500);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      unsubscribeDialogs();
      window.clearInterval(id);
    };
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

  const currentChapterDiffCounts = useMemo(() => {
    const counts: Record<DifficultyFilter, number> = {
      0: currentChapterAllQuestions.length,
      1: 0,
      2: 0,
      3: 0,
    };
    for (const q of currentChapterAllQuestions) {
      counts[q.difficulty] += 1;
    }
    return counts;
  }, [currentChapterAllQuestions]);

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

      // Synchronously persist claim & credit wallet transactionally to prevent double-claim
      const res = commitRewardedSave(
        (prev) => ({
          ...prev,
          xp: prev.xp + CHAPTER_CHEST_XP,
          claimedChapterChestIds: prev.claimedChapterChestIds.includes(chapId)
            ? prev.claimedChapterChestIds
            : [...prev.claimedChapterChestIds, chapId],
        }),
        CHAPTER_CHEST_COINS,
      );
      if (!res.ok) return;
      soundEngine.playSecretUnlock();
      koiRef.current?.victoryShower(0.5, 0.35, 52);
      showToast(`章节满星宝箱已领取：+${res.appliedDelta} 蜜罐币 · +${CHAPTER_CHEST_XP} XP`);
    },
    [chapterQuestionsMap, commitRewardedSave, showToast],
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
        setWrongBattleActive(false);
        setActiveTab('study');
        setMobilePane('lesson');
        setViewMode((prev) => (prev === 'quiz' ? 'split' : prev));
        setQuizCheatCardOpen(false);
      }
      const nextChapterQs = chapterQuestionsMap.get(chapId) ?? [];
      const nextDiffFilter: DifficultyFilter =
        difficultyFilter !== 0 && !nextChapterQs.some((q) => q.difficulty === difficultyFilter)
          ? 0
          : difficultyFilter;
      if (nextDiffFilter !== difficultyFilter) {
        setDifficultyFilter(nextDiffFilter);
      }
      initChapterBattle(subId, chapId, masteredSet, nextDiffFilter, deckFilterMode);
      lessonScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [chapterQuestionsMap, deckFilterMode, difficultyFilter, initChapterBattle, masteredSet],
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
    const chapId = currentChapter.id;
    const alreadyRead = saveRef.current.readChapterIds.includes(chapId);
    const today = getTodayKey();
    const effectiveDailyRead = isSameOrFutureDate(saveRef.current.dailyDate, today)
      ? saveRef.current.dailyReadCount
      : 0;
    if (!alreadyRead) {
      // Synchronously persist lesson check-in & credit wallet transactionally
      const res = commitRewardedSave(
        (prev) => ({
          ...prev,
          readChapterIds: prev.readChapterIds.includes(chapId)
            ? prev.readChapterIds
            : [...prev.readChapterIds, chapId],
          xp: prev.xp + LESSON_CHECKIN_XP,
          dailyReadCount: prev.dailyReadCount + 1,
        }),
        LESSON_CHECKIN_COINS,
      );
      if (!res.ok) return;
      soundEngine.playSecretUnlock();
      koiRef.current?.burst(0.35, 0.72, '#1e6b52', {
        count: 18,
        kind: 'starGlint',
        withPaw: false,
      });
      showToast(`讲义已打卡：+${res.appliedDelta} 蜜罐币 · +${LESSON_CHECKIN_XP} XP`);
    } else if (effectiveDailyRead < 1) {
      updateSave((prev) => ({
        ...prev,
        dailyReadCount: Math.max(1, prev.dailyReadCount),
      }));
      soundEngine.playClick();
      showToast('今日讲义复习打卡已完成（第 1 步 ✓）');
    } else {
      soundEngine.playClick();
    }
    setMobilePane('quiz');
    if (viewMode === 'lesson') {
      setViewMode('split');
    }
  }, [commitRewardedSave, currentChapter.id, showToast, updateSave, viewMode]);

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
  // Chapter Quiz Logic
  // ============================================================================

  const currentBattleQuestion = battleDeck[battleIdx] ?? null;
  const isBattleFinished = battleVictoryCoins !== null;

  const handleBattleAnswer = useCallback(
    (optIdx: number) => {
      if (
        !currentBattleQuestion ||
        battleSelectedOpt !== null ||
        battleAnsweredRef.current ||
        isBattleFinished
      ) {
        return;
      }
      battleAnsweredRef.current = true;
      const isCorrect = optIdx === currentBattleQuestion.correctIndex;
      setBattleSelectedOpt(optIdx);
      setBattleAttempted((n) => n + 1);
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

        // Persist mastery transactionally with coin payout to prevent double-claim
        if (isNewMastery) {
          const reward = getFirstMasteryReward(currentBattleQuestion.difficulty);
          const instantCoins = reward.coins;
          const instantXp = reward.xp + (isCrit ? 5 : 0);
          const res = commitRewardedSave(
            (prev) => {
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
            },
            instantCoins,
          );
          if (res.ok && res.appliedDelta > 0) {
            setBattleInstantBonus({ coins: res.appliedDelta, xp: instantXp });
          } else {
            setBattleInstantBonus(null);
          }
        } else {
          updateSave((prev) => {
            const canGrantRepeat =
              !prev.dailyReviewXpQuestionIds.includes(currentBattleQuestion.id);
            const repeatXp =
              canGrantRepeat && getTodayRewardedRuns(prev) < DAILY_REWARDED_RUN_CAP
                ? isCrit
                  ? 10
                  : 6
                : 0;
            const nextStreak = canGrantRepeat ? prev.streak + 1 : prev.streak;
            return {
              ...prev,
              xp: prev.xp + repeatXp,
              streak: nextStreak,
              bestStreak: Math.max(prev.bestStreak, nextStreak),
              dailyReviewXpQuestionIds: canGrantRepeat
                ? [...prev.dailyReviewXpQuestionIds, currentBattleQuestion.id]
                : prev.dailyReviewXpQuestionIds,
              wrongQuestionIds: prev.wrongQuestionIds.filter(
                (id) => id !== currentBattleQuestion.id,
              ),
            };
          });
          setBattleInstantBonus(null);
        }

        if (isCrit) {
          soundEngine.playSecretUnlock();
        } else {
          soundEngine.playHeal();
        }

        if (nextHp <= 0 && !battleSettledRef.current) {
          // Defer round summary & reward claim to handleBattleNext (or close/switch)
          // so the player can read GaokaoDeepExplanationCard for the killing-blow question.
          pendingBossKillRef.current = { correct: nextCorrect, isCrit };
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
      commitRewardedSave,
      currentBattleQuestion,
      isBattleFinished,
      updateSave,
    ],
  );

  const handleBattleNext = useCallback(() => {
    if (
      isBattleFinished ||
      battleSettledRef.current ||
      battleSelectedOpt === null ||
      !battleAnsweredRef.current
    ) {
      return;
    }
    battleAnsweredRef.current = false;
    soundEngine.playClick();
    if (bossHp <= 0 || pendingBossKillRef.current) {
      if (!pendingBossKillRef.current) {
        pendingBossKillRef.current = { correct: battleCorrect, isCrit: battleCombo >= 3 };
      }
      if (!settlePendingBossKill(true)) {
        battleAnsweredRef.current = true;
      }
      return;
    }
    const nextIdx = battleIdx + 1;
    if (nextIdx >= battleDeck.length) {
      if (bossHp > 0) {
        battleSettledRef.current = true;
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

        let paidCoins = 0;
        if (defeated || canEarnReward) {
          const res = commitRewardedSave(
            (prev) => ({
              ...prev,
              xp: prev.xp + bonusXp,
              bossesDefeated: defeated ? prev.bossesDefeated + 1 : prev.bossesDefeated,
              dailyQuizCount: defeated ? prev.dailyQuizCount + 1 : prev.dailyQuizCount,
              dailyRewardedRunCount: canEarnReward
                ? prev.dailyRewardedRunCount + 1
                : prev.dailyRewardedRunCount,
            }),
            reward,
          );
          if (!res.ok) {
            battleSettledRef.current = false;
            battleAnsweredRef.current = true;
            return;
          }
          paidCoins = res.appliedDelta;
        }

        setBattleVictoryCoins(paidCoins);
        setBattleVictoryXp(bonusXp);
        setBattleBossDefeated(defeated);
        setBattleRewardCapped(battleCorrect > 0 && !underDailyCap);

        if (defeated) {
          setBossHp(0);
          koiRef.current?.victoryShower(0.65, 0.35, 32);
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
  }, [
    battleCombo,
    battleCorrect,
    battleDeck.length,
    battleIdx,
    battleSelectedOpt,
    bossHp,
    commitRewardedSave,
    isBattleFinished,
    settlePendingBossKill,
  ]);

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
    blitzSettledRef.current = false;
    blitzAnsweredRef.current = false;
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
    blitzPausedAtRef.current = null;
    setBlitzStartTs(getMonoNow());
    setBlitzElapsedSec(0);
    setBlitzRewardCoins(0);
    setBlitzRewardXp(0);
    setBlitzRewardCapped(false);
    setBlitzPhase('playing');
  }, [masteredSet]);

  const currentBlitzQ = blitzDeck[blitzIdx] ?? null;

  const handleBlitzAnswer = useCallback(
    (optIdx: number) => {
      if (!currentBlitzQ || blitzSelectedOpt !== null || blitzAnsweredRef.current) return;
      blitzAnsweredRef.current = true;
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
        const firstMasteryReward = isNewMastery
          ? getFirstMasteryReward(currentBlitzQ.difficulty)
          : null;

        if (firstMasteryReward) {
          const res = commitRewardedSave(
            (prev) => {
              const fresh = !prev.masteredQuestionIds.includes(currentBlitzQ.id);
              return {
                ...prev,
                xp: prev.xp + firstMasteryReward.xp,
                streak: prev.streak + 1,
                bestStreak: Math.max(prev.bestStreak, prev.streak + 1),
                masteredQuestionIds: fresh
                  ? [...prev.masteredQuestionIds, currentBlitzQ.id]
                  : prev.masteredQuestionIds,
                wrongQuestionIds: prev.wrongQuestionIds.filter((id) => id !== currentBlitzQ.id),
              };
            },
            firstMasteryReward.coins,
          );
          if (res.ok && res.appliedDelta > 0) {
            setBlitzInstantBonus({ coins: res.appliedDelta, xp: firstMasteryReward.xp });
          } else {
            setBlitzInstantBonus(null);
          }
        } else {
          updateSave((prev) => {
            const canGrantRepeat =
              !prev.dailyReviewXpQuestionIds.includes(currentBlitzQ.id);
            const repeatXp =
              canGrantRepeat && getTodayRewardedRuns(prev) < DAILY_REWARDED_RUN_CAP
                ? 10
                : 0;
            const nextStreak = canGrantRepeat ? prev.streak + 1 : prev.streak;
            return {
              ...prev,
              xp: prev.xp + repeatXp,
              streak: nextStreak,
              bestStreak: Math.max(prev.bestStreak, nextStreak),
              dailyReviewXpQuestionIds: canGrantRepeat
                ? [...prev.dailyReviewXpQuestionIds, currentBlitzQ.id]
                : prev.dailyReviewXpQuestionIds,
              wrongQuestionIds: prev.wrongQuestionIds.filter((id) => id !== currentBlitzQ.id),
            };
          });
          setBlitzInstantBonus(null);
        }

        if (nextCombo >= 3) soundEngine.playSecretUnlock();
        else soundEngine.playHeal();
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
    [blitzCombo, blitzSelectedOpt, commitRewardedSave, currentBlitzQ, updateSave],
  );

  const handleBlitzNext = useCallback(() => {
    if (blitzSettledRef.current || blitzSelectedOpt === null || !blitzAnsweredRef.current) return;
    blitzAnsweredRef.current = false;
    soundEngine.playClick();
    if (blitzIdx + 1 >= blitzDeck.length) {
      blitzSettledRef.current = true;
      const monoNow = getMonoNow();
      const pausedMs =
        blitzPausedAtRef.current !== null ? Math.max(0, monoNow - blitzPausedAtRef.current) : 0;
      blitzPausedAtRef.current = null;
      const elapsed = Math.max(1, Math.floor((monoNow - blitzStartTs - pausedMs) / 1000));
      setBlitzElapsedSec(elapsed);
      const total = Math.max(1, blitzDeck.length);
      const accuracy = blitzCorrect / total;
      const underDailyCap = getTodayRewardedRuns(saveRef.current) < DAILY_REWARDED_RUN_CAP;
      const canEarnReward = blitzCorrect > 0 && underDailyCap;
      const speedBonus = accuracy >= 0.6 ? (elapsed <= 120 ? 12 : elapsed <= 240 ? 6 : 0) : 0;
      const baseClear = accuracy >= 0.5 ? 15 : 0;
      const reward = canEarnReward ? baseClear + blitzCorrect * 4 + speedBonus : 0;
      const bonusXp = canEarnReward ? (accuracy >= 0.5 ? 45 : blitzCorrect * 8) : 0;
      let paidCoins = 0;
      if (blitzCorrect > 0) {
        const res = commitRewardedSave(
          (prev) => ({
            ...prev,
            xp: prev.xp + bonusXp,
            blitzCompleted: accuracy >= 0.5 ? prev.blitzCompleted + 1 : prev.blitzCompleted,
            dailyQuizCount: accuracy >= 0.5 ? prev.dailyQuizCount + 1 : prev.dailyQuizCount,
            dailyReviewCount: accuracy >= 0.5 ? prev.dailyReviewCount + 1 : prev.dailyReviewCount,
            dailyRewardedRunCount: canEarnReward
              ? prev.dailyRewardedRunCount + 1
              : prev.dailyRewardedRunCount,
          }),
          reward,
        );
        if (!res.ok) {
          blitzSettledRef.current = false;
          blitzAnsweredRef.current = true;
          return;
        }
        paidCoins = res.appliedDelta;
      }
      setBlitzRewardCoins(paidCoins);
      setBlitzRewardXp(bonusXp);
      setBlitzRewardCapped(blitzCorrect > 0 && !underDailyCap);
      setBlitzPhase('done');
      if (accuracy >= 0.5) {
        koiRef.current?.victoryShower(0.5, 0.35, 36);
      }
      return;
    }
    setBlitzIdx(blitzIdx + 1);
    setBlitzSelectedOpt(null);
    setBlitzInstantBonus(null);
    setBlitzEliminated([]);
    setBlitzShowHint(false);
  }, [blitzCorrect, blitzDeck.length, blitzIdx, blitzSelectedOpt, blitzStartTs, commitRewardedSave]);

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
  // Wrong Question Review Logic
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
      wrongAnsweredRef.current = false;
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
      if (!currentWrongQ || wrongBattleSelected !== null || wrongAnsweredRef.current) return;
      wrongAnsweredRef.current = true;
      setWrongBattleSelected(optIdx);
      const isCorrect = optIdx === currentWrongQ.correctIndex;
      setSessionAnswered((n) => n + 1);
      if (isCorrect) setSessionCorrect((n) => n + 1);
      if (isCorrect) {
        const isFirstMastery = !saveRef.current.masteredQuestionIds.includes(currentWrongQ.id);
        const reward = isFirstMastery ? getFirstMasteryReward(currentWrongQ.difficulty) : null;
        if (reward) {
          const res = commitRewardedSave(
            (prev) => {
              const fresh = !prev.masteredQuestionIds.includes(currentWrongQ.id);
              return {
                ...prev,
                xp: prev.xp + reward.xp,
                dailyReviewCount: prev.dailyReviewCount + 1,
                wrongQuestionIds: prev.wrongQuestionIds.filter((id) => id !== currentWrongQ.id),
                masteredQuestionIds: fresh
                  ? [...prev.masteredQuestionIds, currentWrongQ.id]
                  : prev.masteredQuestionIds,
              };
            },
            reward.coins,
          );
          if (res.ok) {
            soundEngine.playSecretUnlock();
            setWrongBattleBonus(
              res.appliedDelta > 0 ? { coins: res.appliedDelta, xp: reward.xp } : null,
            );
            setWrongBattleCleared((c) => c + 1);
          } else {
            setWrongBattleBonus(null);
          }
        } else {
          soundEngine.playSecretUnlock();
          updateSave((prev) => {
            const fresh = !prev.masteredQuestionIds.includes(currentWrongQ.id);
            const canGrantRepeatXp =
              getTodayRewardedRuns(prev) < DAILY_REWARDED_RUN_CAP &&
              !prev.dailyReviewXpQuestionIds.includes(currentWrongQ.id);
            const xpGain = canGrantRepeatXp ? 6 : 0;
            return {
              ...prev,
              xp: prev.xp + xpGain,
              dailyReviewCount: prev.dailyReviewCount + 1,
              dailyReviewXpQuestionIds: canGrantRepeatXp
                ? [...prev.dailyReviewXpQuestionIds, currentWrongQ.id]
                : prev.dailyReviewXpQuestionIds,
              wrongQuestionIds: prev.wrongQuestionIds.filter((id) => id !== currentWrongQ.id),
              masteredQuestionIds: fresh
                ? [...prev.masteredQuestionIds, currentWrongQ.id]
                : prev.masteredQuestionIds,
            };
          });
          setWrongBattleBonus(null);
          setWrongBattleCleared((c) => c + 1);
        }
      } else {
        setWrongBattleBonus(null);
        soundEngine.playHurt();
      }
    },
    [commitRewardedSave, currentWrongQ, updateSave, wrongBattleSelected],
  );

  const handleWrongBattleNext = useCallback(() => {
    if (wrongBattleSelected === null || !wrongAnsweredRef.current) return;
    wrongAnsweredRef.current = false;
    soundEngine.playClick();
    if (wrongBattleIdx + 1 >= wrongBattleDeck.length) {
      setWrongBattleActive(false);
      setWrongBattleBonus(null);
      if (wrongBattleCleared > 0) {
        showToast(`错题订正完成，共移出 ${wrongBattleCleared} 题`);
      }
      return;
    }
    setWrongBattleIdx(wrongBattleIdx + 1);
    setWrongBattleSelected(null);
    setWrongBattleBonus(null);
    setWrongBattleHint(false);
  }, [showToast, wrongBattleCleared, wrongBattleDeck.length, wrongBattleIdx, wrongBattleSelected]);

  // Daily 3-Step Check-in Claim
  const todayKey = getTodayKey();
  const isSameDay = isSameOrFutureDate(save.dailyDate, todayKey);
  const effectiveDailyReadCount = isSameDay ? save.dailyReadCount : 0;
  const effectiveDailyQuizCount = isSameDay ? save.dailyQuizCount : 0;
  const effectiveDailyReviewCount = isSameDay ? save.dailyReviewCount : 0;
  const dailyReadDone = isSameDay && save.dailyReadCount >= 1;
  const dailyQuizDone = isSameDay && save.dailyQuizCount >= 1;
  const dailyReviewDone = isSameDay && save.dailyReviewCount >= 1;
  const dailyAllDone = dailyReadDone && dailyQuizDone && dailyReviewDone;
  const dailyClaimed = !canClaimDailyReward(save.dailyRewardClaimedDate, todayKey);

  const handleClaimDailyReward = useCallback(() => {
    const s = saveRef.current;
    const today = getTodayKey();
    const sameDay = isSameOrFutureDate(s.dailyDate, today);
    const canClaim =
      sameDay &&
      s.dailyReadCount >= 1 &&
      s.dailyQuizCount >= 1 &&
      s.dailyReviewCount >= 1 &&
      canClaimDailyReward(s.dailyRewardClaimedDate, today);
    if (!canClaim) return;

    // Synchronously persist daily chest claim & credit wallet transactionally
    const res = commitRewardedSave(
      (prev) => ({
        ...prev,
        xp: prev.xp + DAILY_CHEST_XP,
        dailyRewardClaimedDate: maxDateKey(prev.dailyRewardClaimedDate, today),
      }),
      DAILY_CHEST_COINS,
    );
    if (!res.ok) return;
    soundEngine.playSecretUnlock();
    koiRef.current?.victoryShower(0.5, 0.35, 44);
    showToast(`今日打卡宝箱已领取：+${res.appliedDelta} 蜜罐币 · +${DAILY_CHEST_XP} XP`);
  }, [commitRewardedSave, showToast]);

  const keyDownStateRef = useRef({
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
    mobilePane,
    handleRequestClose,
    quizCheatCardOpen,
    viewMode,
    wrongBattleActive,
    wrongBattleSelected,
  });
  keyDownStateRef.current = {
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
    mobilePane,
    handleRequestClose,
    quizCheatCardOpen,
    viewMode,
    wrongBattleActive,
    wrongBattleSelected,
  };

  // Keyboard Shortcuts (bubble phase + canonical topmost dialog guard)
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const s = keyDownStateRef.current;
      const ownDialog =
        modalRef.current?.closest<HTMLElement>('[role="dialog"]') ?? modalRef.current;
      const activeOwnedDialog =
        s.chapterDrawerOpen && chapterDrawerRef.current ? chapterDrawerRef.current : ownDialog;
      if (!isElementTopmostDialog(activeOwnedDialog)) return;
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
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.repeat) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (inInput) {
          e.preventDefault();
          e.stopPropagation();
          active?.blur();
          return;
        }
        if (s.chapterDrawerOpen) {
          e.preventDefault();
          e.stopPropagation();
          setChapterDrawerOpen(false);
          soundEngine.playClick();
          return;
        }
        if (s.activeTab === 'study' && s.viewMode === 'quiz' && s.quizCheatCardOpen) {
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
        s.handleRequestClose();
        return;
      }

      if (inInput || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

      const key = e.key.toLowerCase();
      let optIdx: number | null = null;
      if (key === '1' || key === 'a') optIdx = 0;
      else if (key === '2' || key === 'b') optIdx = 1;
      else if (key === '3' || key === 'c') optIdx = 2;
      else if (key === '4' || key === 'd') optIdx = 3;

      if (
        s.activeTab === 'study' &&
        s.currentBattleQuestion &&
        !s.isBattleFinished &&
        !s.chapterDrawerOpen &&
        s.viewMode !== 'lesson' &&
        (window.innerWidth >= 1024 || s.mobilePane === 'quiz')
      ) {
        if (optIdx !== null && s.battleSelectedOpt === null && !s.battleEliminated.includes(optIdx)) {
          e.preventDefault();
          s.handleBattleAnswer(optIdx);
        } else if (e.key === 'Enter' && s.battleSelectedOpt !== null) {
          if (target?.closest('button, a[href], summary, [role="button"], [role="tab"]')) return;
          e.preventDefault();
          s.handleBattleNext();
        }
      } else if (s.activeTab === 'blitz' && s.blitzPhase === 'playing' && s.currentBlitzQ) {
        if (optIdx !== null && s.blitzSelectedOpt === null && !s.blitzEliminated.includes(optIdx)) {
          e.preventDefault();
          s.handleBlitzAnswer(optIdx);
        } else if (e.key === 'Enter' && s.blitzSelectedOpt !== null) {
          if (target?.closest('button, a[href], summary, [role="button"], [role="tab"]')) return;
          e.preventDefault();
          s.handleBlitzNext();
        }
      } else if (s.activeTab === 'wrong' && s.wrongBattleActive && s.currentWrongQ) {
        if (optIdx !== null && s.wrongBattleSelected === null) {
          e.preventDefault();
          s.handleWrongBattleAnswer(optIdx);
        } else if (e.key === 'Enter' && s.wrongBattleSelected !== null) {
          if (target?.closest('button, a[href], summary, [role="button"], [role="tab"]')) return;
          e.preventDefault();
          s.handleWrongBattleNext();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (activeTab !== 'study' || viewMode !== 'quiz') {
      setQuizCheatCardOpen(false);
    }
  }, [activeTab, viewMode]);

  if (!open) return null;

  const selectedPlan =
    GAOKAO_STUDY_PLANS.find((p) => p.id === save.chosenPlan) ?? GAOKAO_STUDY_PLANS[0];
  const sessionAccuracyPct =
    sessionAnswered > 0 ? Math.round((sessionCorrect / sessionAnswered) * 100) : 0;
  const currentChapIdx = currentSubject.chapters.findIndex((c) => c.id === currentChapter.id);

  const studyGridClass = viewMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1';
  const showLessonDesktop = viewMode === 'split' || viewMode === 'lesson';
  const showQuizDesktop = viewMode === 'split' || viewMode === 'quiz';
  const deckProgressPct =
    battleDeck.length > 0
      ? Math.round((Math.min(battleIdx + (battleSelectedOpt !== null ? 1 : 0), battleDeck.length) / battleDeck.length) * 100)
      : 0;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-[76] flex items-center justify-center bg-[#18120c]/75 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        backdropPointerDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose =
          e.target === e.currentTarget &&
          backdropPointerDownRef.current &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
        backdropPointerDownRef.current = false;
        if (shouldClose) {
          soundEngine.playClick();
          handleRequestClose();
        }
      }}
    >
      <style>{`
        @keyframes gkPopIn {
          0% { transform: translateY(4px); opacity: 0; }
          100% { transform: translateY(0); opacity: 1; }
        }
        .gk-pop { animation: gkPopIn 180ms ease-out; }
        @media (prefers-reduced-motion: reduce) {
          .gk-pop { animation: none !important; }
        }
      `}</style>

      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="高考六科通关学院"
        data-esc-substate={
          activeTab === 'study' && viewMode === 'quiz' && quizCheatCardOpen ? 'true' : undefined
        }
        className="px-modal relative h-[min(96dvh,800px)] max-h-full w-full max-w-[1220px] !bg-[#f8f3e8] !text-[#1f1b16] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
        onClick={(e) => e.stopPropagation()}
      >
        <KoiParticleOverlay ref={koiRef} />

        {/* Calm Editorial Toast */}
        {toastMsg && (() => {
          const isErr = /失败|回滚|错误/.test(toastMsg);
          return (
            <div
              role={isErr ? 'alert' : 'status'}
              aria-live={isErr ? 'assertive' : 'polite'}
              className="editorial-surface pointer-events-none absolute top-12 left-1/2 z-50 -translate-x-1/2 border border-[#1e6b52] bg-[#1e6b52] px-4 py-1.5 text-xs font-medium text-[#faf6ee] shadow-md gk-pop"
            >
              {toastMsg}
            </div>
          );
        })()}

        {/* ==================== HANDCRAFTED OAK HEADER (Game World Identity) ==================== */}
        <div className="px-modal-head flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3.5 py-1.5 sm:px-4 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-0.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <PixelUiIcon name="books" size={18} />
            <h2 className="min-w-0 truncate text-xs sm:text-sm font-black tracking-wide text-[var(--px-head-fg)]">
              高考六科通关学院
            </h2>
            <span
              className="hidden sm:inline-flex shrink-0 items-center text-[11px] font-bold text-[#f6e6c4]/90 tabular-nums"
              title={`${character.nickname} · XP ${save.xp} · 本次正确 ${sessionCorrect}/${sessionAnswered} (${sessionAccuracyPct}%) · 最高连胜 ${save.bestStreak}`}
            >
              Lv.{levelInfo.level} {levelInfo.title} · {save.masteredQuestionIds.length}/{GAOKAO_QUIZ_BANK.length} 题
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className="hidden md:inline-flex shrink-0 items-center text-[11px] font-bold text-[#fde6a8] tabular-nums"
              title={`已读 ${save.readChapterIds.length}/${CURRICULUM.totalChapters} 讲 · 已掌握 ${save.masteredQuestionIds.length}/${GAOKAO_QUIZ_BANK.length} 题`}
            >
              预估 {scoreEstimate.total} / 750
            </span>
            <span className="px-plate shrink-0 whitespace-nowrap text-[11px] tabular-nums">
              <PixelUiIcon name="honey" size={13} />
              <span>{coins}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                handleRequestClose();
              }}
              className="px-close shrink-0"
              aria-label="关闭学院"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ==================== EDITORIAL SURFACE (WARM PAPER WORKSPACE) ==================== */}
        <div className="editorial-surface min-h-0 flex-1 flex flex-col overflow-hidden bg-[#f8f3e8] text-[#1f1b16]">
          {/* ROW 2: Clean Underline Mode Tabs + Quiet View Switcher */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] bg-[#f1eadc] px-2.5 sm:px-4">
            <div
              role="tablist"
              aria-label="高考学院模式切换"
              onKeyDown={(e) => {
                if (e.repeat || e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.altKey || e.ctrlKey || e.metaKey) return;
                const modeTabIds = ['study', 'plan', 'blitz', 'wrong'] as const;
                const focusedIdx = modeTabRefs.current.findIndex((btn) => btn === e.target);
                const curIdx =
                  focusedIdx >= 0 ? focusedIdx : modeTabIds.findIndex((id) => id === activeTab);
                if (curIdx < 0) return;
                let nextIdx: number | null = null;
                if (e.key === 'ArrowRight') {
                  nextIdx = (curIdx + 1) % modeTabIds.length;
                } else if (e.key === 'ArrowLeft') {
                  nextIdx = (curIdx - 1 + modeTabIds.length) % modeTabIds.length;
                } else if (e.key === 'Home') {
                  nextIdx = 0;
                } else if (e.key === 'End') {
                  nextIdx = modeTabIds.length - 1;
                }
                if (nextIdx === null) return;
                e.preventDefault();
                e.stopPropagation();
                const nextId = modeTabIds[nextIdx];
                if (!nextId) return;
                soundEngine.playClick();
                if (nextId !== 'study' && settlePendingBossKill(false)) {
                  initChapterBattle(
                    selectedSubjectId,
                    selectedChapterId,
                    new Set(saveRef.current.masteredQuestionIds),
                    difficultyFilter,
                    deckFilterMode,
                  );
                }
                setActiveTab(nextId);
                setChapterDrawerOpen(false);
                setQuizCheatCardOpen(false);
                if (nextId !== 'wrong') setWrongBattleActive(false);
                modeTabRefs.current[nextIdx]?.focus({ preventScroll: true });
              }}
              className="flex items-center gap-2.5 sm:gap-5 overflow-x-auto"
            >
              {(
                [
                  { id: 'study', label: '边学边刷', meta: `${GAOKAO_QUIZ_BANK.length}题` },
                  {
                    id: 'plan',
                    label: '学习方案',
                    meta: dailyAllDone && !dailyClaimed ? '可领奖' : undefined,
                  },
                  { id: 'blitz', label: '六科闪电战' },
                  {
                    id: 'wrong',
                    label: '错题本',
                    meta: wrongQuestions.length > 0 ? `${wrongQuestions.length}` : undefined,
                  },
                ] as const
              ).map((tab, idx) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`gaokao-tab-${tab.id}`}
                    ref={(el) => {
                      modeTabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls={active ? `gaokao-panel-${tab.id}` : undefined}
                    tabIndex={active ? 0 : -1}
                    data-active={active ? 'true' : undefined}
                    onClick={() => {
                      soundEngine.playClick();
                      if (tab.id !== 'study' && settlePendingBossKill(false)) {
                        initChapterBattle(
                          selectedSubjectId,
                          selectedChapterId,
                          new Set(saveRef.current.masteredQuestionIds),
                          difficultyFilter,
                          deckFilterMode,
                        );
                      }
                      setActiveTab(tab.id);
                      setChapterDrawerOpen(false);
                      setQuizCheatCardOpen(false);
                      if (tab.id !== 'wrong') setWrongBattleActive(false);
                    }}
                    className={`shrink-0 inline-flex items-center gap-1.5 border-b-2 py-2 text-xs sm:text-[13px] transition-colors cursor-pointer [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[11px] ${
                      active
                        ? 'border-[#1e6b52] font-semibold text-[#1e6b52]'
                        : 'border-transparent font-medium text-[#5c5346] hover:text-[#1f1b16]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {'meta' in tab && tab.meta && (
                      <span
                        className={`text-[11px] tabular-nums ${
                          tab.id === 'wrong'
                            ? 'text-[#b83b3b] font-semibold'
                            : tab.id === 'plan'
                              ? 'text-[#8c5a14] font-semibold'
                              : 'text-[#8a7f6f]'
                        }`}
                      >
                        {tab.meta}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {activeTab === 'study' && (
              <div className="hidden lg:inline-flex items-center gap-1 py-1 text-xs">
                {(
                  [
                    { id: 'split', label: '分屏', icon: Columns2 },
                    { id: 'lesson', label: '讲义', icon: BookOpen },
                    { id: 'quiz', label: '刷题', icon: Swords },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = viewMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        soundEngine.playClick();
                        setViewMode(mode.id);
                        if (mode.id !== 'quiz') setQuizCheatCardOpen(false);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1e6b52] text-[#faf6ee] font-semibold'
                          : 'text-[#5c5346] hover:bg-[#e7dfd0] hover:text-[#1f1b16] font-medium'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* ============================================================== */}
          {/* TAB 1: 边学边刷 (WARM EDITORIAL DESK · 2-COL SPLIT DEFAULT)     */}
          {/* ============================================================== */}
          {activeTab === 'study' && (
            <div
              role="tabpanel"
              id="gaokao-panel-study"
              aria-labelledby="gaokao-tab-study"
              className="min-h-0 flex-1 flex flex-col overflow-hidden relative"
            >
              {/* Subject Underline Strip + Collapsible Chapter Picker */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] bg-[#f8f3e8] px-4 py-1.5 [@media(max-height:480px)_and_(max-width:519px)]:px-2.5 [@media(max-height:480px)_and_(max-width:519px)]:py-1 [@media(max-height:480px)_and_(max-width:519px)]:gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:flex-nowrap [@media(max-height:480px)_and_(min-width:520px)]:items-center [@media(max-height:480px)_and_(min-width:520px)]:gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:py-0.5 [@media(max-height:480px)_and_(min-width:520px)]:px-2">
                <div className="no-scrollbar grid w-full grid-cols-3 gap-1 min-[480px]:grid-cols-6 lg:flex lg:w-auto lg:min-w-0 lg:flex-1 lg:flex-nowrap lg:items-center lg:gap-2 lg:overflow-x-auto [@media(max-height:480px)_and_(min-width:520px)]:flex [@media(max-height:480px)_and_(min-width:520px)]:w-auto [@media(max-height:480px)_and_(min-width:520px)]:shrink-0 [@media(max-height:480px)_and_(min-width:520px)]:gap-0.5">
                  {SUBJECT_LIST.map((sub) => {
                    const active = sub.id === selectedSubjectId;
                    const subQs = GAOKAO_QUESTIONS_BY_SUBJECT[sub.id];
                    const masteredN = subQs.filter((q) => masteredSet.has(q.id)).length;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSelectSubject(sub.id)}
                        className={`shrink-0 inline-flex items-baseline justify-center gap-1 px-1.5 py-0.5 text-[11px] sm:px-2 sm:text-xs lg:gap-1.5 lg:px-2.5 lg:py-1 lg:text-[13px] [@media(max-height:480px)_and_(min-width:520px)]:px-1.5 [@media(max-height:480px)_and_(min-width:520px)]:py-0.5 [@media(max-height:480px)_and_(min-width:520px)]:text-[11px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#e6f2ec] text-[#175440] font-semibold'
                            : 'text-[#5c5346] hover:bg-[#efe8da] hover:text-[#1f1b16] font-medium'
                        }`}
                      >
                        <span>{sub.name}</span>
                        <span className="text-[11px] tabular-nums opacity-75 [@media(max-height:480px)_and_(max-width:767px)]:hidden">
                          {masteredN}/{subQs.length}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Chapter Drawer Trigger + Prev/Next + Mobile Toggle */}
                <div className="flex w-full min-w-0 items-center gap-1.5 lg:w-auto lg:shrink-0 [@media(max-height:480px)_and_(min-width:520px)]:w-auto [@media(max-height:480px)_and_(min-width:520px)]:flex-1 [@media(max-height:480px)_and_(min-width:520px)]:min-w-0">
                  <button
                    type="button"
                    aria-expanded={chapterDrawerOpen}
                    onClick={() => {
                      soundEngine.playClick();
                      setChapterDrawerOpen((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer min-w-0 flex-1 lg:flex-none lg:max-w-[290px] [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:text-[11px] ${
                      chapterDrawerOpen
                        ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                        : 'border-[#d8cebc] bg-[#fffdf8] text-[#2a251f] hover:border-[#1e6b52]'
                    }`}
                    title="展开/收起全部章节目录"
                  >
                    <ListTree className="h-3.5 w-3.5 shrink-0 text-[#1e6b52]" />
                    <span className="truncate tabular-nums">
                      {String(currentChapter.order).padStart(2, '0')} {currentChapter.shortTitle}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-[#786c5c] transition-transform ${
                        chapterDrawerOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <div className="hidden sm:inline-flex [@media(max-height:480px)]:hidden items-center border border-[#d8cebc] bg-[#fffdf8]">
                    <button
                      type="button"
                      disabled={currentChapIdx <= 0}
                      onClick={handleGoPrevChapter}
                      className="px-1.5 py-1 text-[#5c5346] hover:bg-[#f1eadc] hover:text-[#1f1b16] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                      title="上一讲"
                      aria-label="上一讲"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleGoNextChapter}
                      className="border-l border-[#d8cebc] px-1.5 py-1 text-[#5c5346] hover:bg-[#f1eadc] hover:text-[#1f1b16] cursor-pointer"
                      title="下一讲"
                      aria-label="下一讲"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Mobile 2-Pane Switcher */}
                  <div className="inline-flex lg:hidden border border-[#d8cebc] bg-[#fffdf8] shrink-0 text-xs [@media(max-height:480px)]:text-[11px]">
                    <button
                      type="button"
                      aria-pressed={mobilePane === 'lesson'}
                      onClick={() => {
                        soundEngine.playClick();
                        setMobilePane('lesson');
                      }}
                      className={`px-2.5 py-1 font-medium cursor-pointer [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:text-[11px] ${
                        mobilePane === 'lesson'
                          ? 'bg-[#1e6b52] text-[#faf6ee]'
                          : 'text-[#5c5346]'
                      }`}
                    >
                      讲义
                    </button>
                    <button
                      type="button"
                      aria-pressed={mobilePane === 'quiz'}
                      onClick={() => {
                        soundEngine.playClick();
                        setMobilePane('quiz');
                      }}
                      className={`px-2.5 py-1 font-medium cursor-pointer [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:text-[11px] ${
                        mobilePane === 'quiz'
                          ? 'bg-[#1e6b52] text-[#faf6ee]'
                          : 'text-[#5c5346]'
                      }`}
                    >
                      刷题
                    </button>
                  </div>
                </div>
              </div>

              {/* Collapsible Chapter Directory Sheet */}
              {chapterDrawerOpen && (
                <div
                  ref={chapterDrawerRef}
                  role="dialog"
                  aria-modal="false"
                  aria-label="章节目录"
                  className="shrink-0 max-h-[58%] overflow-y-auto border-b border-[#cfc4b0] bg-[#f4eee2] px-4 py-3.5 shadow-md z-30 gk-pop"
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[#1f1b16]">
                      {currentSubject.name}目录 · 共 {currentSubject.chapters.length} 讲
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setChapterDrawerOpen(false);
                      }}
                      className="text-xs text-[#5c5346] hover:text-[#1f1b16] cursor-pointer"
                    >
                      收起 (Esc)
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
                          className={`flex flex-col gap-1.5 border px-3 py-2 text-left transition-colors cursor-pointer ${
                            isSel
                              ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                              : 'border-[#dfd6c5] bg-[#fffdf8] text-[#2a251f] hover:border-[#b5a78f]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-medium">
                            <span className="truncate tabular-nums">
                              <span className="text-[#8a7f6f] mr-1.5">
                                {String(ch.order).padStart(2, '0')}
                              </span>
                              {ch.shortTitle}
                            </span>
                            {chestReady ? (
                              <span className="shrink-0 text-[11px] font-semibold text-[#8c5a14]">
                                可领+35币
                              </span>
                            ) : isRead && allMastered ? (
                              <span className="shrink-0 text-[11px] font-semibold text-[#1e6b52]">
                                满星
                              </span>
                            ) : isRead ? (
                              <span className="shrink-0 text-[11px] text-[#786c5c]">已读</span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] tabular-nums text-[#786c5c]">
                            <div className="h-1 flex-1 bg-[#e5ddd0] overflow-hidden">
                              <div
                                className="h-full bg-[#1e6b52] transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span>
                              {masteredN}/{chQs.length}题
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Main Workspace: Clean Editorial 2-Column Split / Focus Lesson / Focus Quiz */}
              <div className={`min-h-0 flex-1 grid ${studyGridClass} overflow-hidden`}>
                {/* LEFT PANE: Editorial Textbook Lesson + Master Cheat Sheet */}
                <section
                  ref={lessonScrollRef}
                  className={`min-h-0 min-w-0 flex-1 overflow-y-auto bg-[#f8f3e8] px-4 py-4 sm:px-6 sm:py-5 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1.5 ${
                    viewMode === 'split' ? 'lg:border-r lg:border-[#dfd6c5]' : ''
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
                  <div
                    className={
                      viewMode === 'lesson'
                        ? 'mx-auto max-w-3xl space-y-5 [@media(max-height:480px)]:space-y-2'
                        : 'space-y-5 [@media(max-height:480px)]:space-y-2'
                    }
                  >
                    {/* Clean Editorial Chapter Header (Zero Colored Box Wrapper) */}
                    <header className="border-b border-[#dfd6c5] pb-3.5 [@media(max-height:480px)]:pb-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#786c5c]">
                        <span>
                          {currentSubject.name} · 第 {String(currentChapter.order).padStart(2, '0')} 讲
                        </span>
                        {isCurrentChapterRead ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#1e6b52]">
                            <Check className="h-3.5 w-3.5" /> 已打卡
                          </span>
                        ) : (
                          <span className="font-medium text-[#8c5a14]">
                            学完打卡 +{LESSON_CHECKIN_COINS} 蜜罐币
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-lg sm:text-[19px] font-bold tracking-tight text-[#1f1b16] leading-snug [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:text-sm">
                        {currentChapter.title}
                      </h3>
                      {currentChapter.goal && (
                        <p className="mt-1 text-[13px] text-[#5c5346] leading-relaxed [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:text-[11px] [@media(max-height:480px)]:line-clamp-1">
                          {currentChapter.goal}
                        </p>
                      )}
                    </header>

                    {/* Structured Master-Teacher Cheat Card (Editorial Hairline Sheet) */}
                    {currentCheatCard && (
                      <GaokaoCheatCardBanner
                        key={currentCheatCard.chapterId}
                        card={currentCheatCard}
                        defaultExpanded={true}
                      />
                    )}

                    {/* Clean Textbook Markdown Body with KaTeX */}
                    <article className="overflow-x-auto max-w-full space-y-3 text-[14px] leading-[1.8] text-[#2a251f]">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm, remarkMath]}
                        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
                        components={{
                          h1: ({ children }) => (
                            <h1 className="mt-5 mb-2 border-b border-[#dfd6c5] pb-1.5 text-[17px] font-bold text-[#1f1b16]">
                              {children}
                            </h1>
                          ),
                          h2: ({ children }) => (
                            <h2 className="mt-6 mb-2 border-l-[3px] border-[#1e6b52] pl-3 text-[15px] font-bold text-[#1f1b16]">
                              {children}
                            </h2>
                          ),
                          h3: ({ children }) => (
                            <h3 className="mt-4 mb-1.5 text-[14px] font-bold text-[#1e6b52]">
                              {children}
                            </h3>
                          ),
                          p: ({ children }) => (
                            <p className="my-2 leading-[1.8] text-[#2a251f]">{children}</p>
                          ),
                          blockquote: ({ children }) => (
                            <blockquote className="my-3 border-l-[3px] border-[#b59c72] bg-[#f2ece0] px-3.5 py-2.5 text-[13px] text-[#3a3126]">
                              {children}
                            </blockquote>
                          ),
                          ul: ({ children }) => (
                            <ul className="my-2 list-disc space-y-1.5 pl-5 text-[#2a251f]">
                              {children}
                            </ul>
                          ),
                          ol: ({ children }) => (
                            <ol className="my-2 list-decimal space-y-1.5 pl-5 text-[#2a251f]">
                              {children}
                            </ol>
                          ),
                          li: ({ children }) => <li className="leading-[1.75]">{children}</li>,
                          strong: ({ children }) => (
                            <strong className="font-semibold text-[#1f1b16]">{children}</strong>
                          ),
                          hr: () => <hr className="my-5 border-[#e3dac9]" />,
                          code: ({ children }) => (
                            <code className="border border-[#dfd6c5] bg-[#f1eadc] px-1.5 py-0.5 font-mono text-[12px] text-[#175440]">
                              {children}
                            </code>
                          ),
                          pre: ({ children }) => (
                            <pre className="my-3 overflow-x-auto border border-[#dfd6c5] bg-[#f1eadc] p-3 text-xs text-[#231f1a]">
                              {children}
                            </pre>
                          ),
                          table: ({ children }) => (
                            <div className="my-3 overflow-x-auto border border-[#dfd6c5]">
                              <table className="w-full border-collapse text-xs">{children}</table>
                            </div>
                          ),
                          thead: ({ children }) => (
                            <thead className="bg-[#efe8da] text-[#1f1b16]">{children}</thead>
                          ),
                          th: ({ children }) => (
                            <th className="border border-[#dfd6c5] px-3 py-1.5 text-left font-semibold">
                              {children}
                            </th>
                          ),
                          td: ({ children }) => (
                            <td className="border border-[#dfd6c5] px-3 py-1.5 text-[#2a251f]">
                              {children}
                            </td>
                          ),
                        }}
                      >
                        {currentChapter.markdown}
                      </ReactMarkdown>
                    </article>

                    {/* Clean Lesson Footer CTA */}
                    <footer className="mt-6 border-t border-[#dfd6c5] pt-4 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCheckInLesson}
                          className="inline-flex items-center gap-1.5 bg-[#1e6b52] hover:bg-[#175440] text-[#faf6ee] px-4 py-2 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {isCurrentChapterRead
                              ? '讲义已打卡 · 前往刷题'
                              : `学完打卡 · +${LESSON_CHECKIN_COINS} 蜜罐币 & +${LESSON_CHECKIN_XP} XP`}
                          </span>
                        </button>
                        {canClaimCurrentChapterChest && (
                          <button
                            type="button"
                            onClick={() => handleClaimChapterChest(currentChapter.id)}
                            className="inline-flex items-center gap-1.5 border border-[#8c5a14] bg-[#f6ebd4] hover:bg-[#efe0be] px-3.5 py-2 text-xs font-semibold text-[#6e450d] transition-colors cursor-pointer"
                          >
                            <Trophy className="h-3.5 w-3.5" />
                            <span>领取本章满星宝箱 +{CHAPTER_CHEST_COINS} 币</span>
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleGoNextChapter}
                        className="inline-flex items-center gap-1 border border-[#cfc4b0] bg-[#fffdf8] hover:border-[#1e6b52] px-3.5 py-2 text-xs font-medium text-[#2a251f] transition-colors cursor-pointer"
                      >
                        <span>下一讲</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </footer>
                  </div>
                </section>

                {/* RIGHT PANE: Calm, Focused Practice Workbook with Sticky Answer Action Footer */}
                <section
                  className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#faf6ee] ${
                    mobilePane === 'quiz'
                      ? showQuizDesktop
                        ? 'flex'
                        : 'flex lg:hidden'
                      : showQuizDesktop
                        ? 'hidden lg:flex'
                        : 'hidden'
                  }`}
                >
                  <div
                    ref={quizScrollRef}
                    className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-3.5 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1.5"
                  >
                    <div className={`${viewMode === 'quiz' ? 'mx-auto max-w-3xl' : ''} space-y-3 [@media(max-height:480px)]:space-y-2`}>
                      {/* Ultra-Clean Progress & Filter Bar (Zero Boss Banner Clutter) */}
                      <div className="border-b border-[#dfd6c5] pb-2 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-3">
                          <span className="font-semibold text-[#1f1b16] tabular-nums">
                            第 {Math.min(battleIdx + 1, Math.max(1, battleDeck.length))} /{' '}
                            {Math.max(1, battleDeck.length)} 题
                          </span>
                          <div className="h-1.5 w-24 sm:w-32 bg-[#e5ddd0] overflow-hidden">
                            <div
                              className="h-full bg-[#1e6b52] transition-all duration-300"
                              style={{ width: `${deckProgressPct}%` }}
                            />
                          </div>
                          {battleCombo >= 2 && (
                            <span className="font-semibold text-[#8c5a14] tabular-nums">
                              {battleCombo} 连对
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5 text-[#5c5346] tabular-nums">
                          <span>
                            本章已掌握 <strong className="text-[#1f1b16]">{currentChapterMasteredCount}</strong>/
                            {currentChapterAllQuestions.length}
                          </span>
                          {canClaimCurrentChapterChest && (
                            <button
                              type="button"
                              onClick={() => handleClaimChapterChest(currentChapter.id)}
                              className="border border-[#8c5a14] bg-[#f6ebd4] px-2 py-0.5 text-[11px] font-semibold text-[#6e450d] hover:bg-[#efe0be] cursor-pointer"
                            >
                              领满星 +{CHAPTER_CHEST_COINS}币
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Quiet Inline Filters */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1">
                          {(
                            [
                              { v: 0 as DifficultyFilter, label: '全部' },
                              { v: 1 as DifficultyFilter, label: '基础' },
                              { v: 2 as DifficultyFilter, label: '母题' },
                              { v: 3 as DifficultyFilter, label: '拔高' },
                            ] as const
                          ).map((f) => {
                            const count = currentChapterDiffCounts[f.v];
                            const isDisabled = f.v !== 0 && count === 0;
                            return (
                              <button
                                key={f.v}
                                type="button"
                                disabled={isDisabled}
                                onClick={() => {
                                  if (!isDisabled) handleChangeDifficultyFilter(f.v);
                                }}
                                title={
                                  isDisabled
                                    ? `本节暂无${f.label}题`
                                    : `${f.label}（${count} 题）`
                                }
                                className={`px-2 py-0.5 transition-colors tabular-nums ${
                                  difficultyFilter === f.v
                                    ? 'bg-[#1e6b52] text-[#faf6ee] font-semibold cursor-pointer'
                                    : isDisabled
                                      ? 'text-[#b2a796] opacity-55 cursor-not-allowed'
                                      : 'text-[#6b6052] hover:bg-[#ece4d5] hover:text-[#1f1b16] cursor-pointer'
                                }`}
                              >
                                {f.label}
                                {f.v !== 0 ? `(${count})` : ''}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-3 text-[12px]">
                          <button
                            type="button"
                            onClick={() =>
                              handleChangeDeckFilterMode(
                                deckFilterMode === 'unmastered' ? 'all' : 'unmastered',
                              )
                            }
                            className="text-[#5c5346] hover:text-[#1e6b52] font-medium cursor-pointer"
                          >
                            {deckFilterMode === 'unmastered' ? '模式：未掌握优先' : '模式：全题轮刷'}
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
                            className="inline-flex items-center gap-1 text-[#5c5346] hover:text-[#1f1b16] cursor-pointer"
                            title="重新抽取本节题目"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>换一批</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Focus Quiz Mode Optional Cheat Sheet */}
                    {viewMode === 'quiz' && quizCheatCardOpen && currentCheatCard && (
                      <GaokaoCheatCardBanner
                        card={currentCheatCard}
                        defaultExpanded={true}
                        compact={true}
                      />
                    )}

                    {/* ROUND SUMMARY CARD */}
                    {isBattleFinished ? (
                      <div className="border border-[#d8cebc] bg-[#fffdf8] p-6 text-center space-y-4 gk-pop">
                        <div className="text-xs font-semibold tracking-wider text-[#1e6b52]">
                          {battleBossDefeated ? `本轮通过 · ${currentBoss.title}` : '本轮练习完成'}
                        </div>
                        <h4 className="text-xl font-bold text-[#1f1b16] tabular-nums">
                          答对 {battleCorrect} /{' '}
                          {Math.max(
                            1,
                            battleAttempted || Math.min(battleIdx + 1, battleDeck.length),
                          )}{' '}
                          题
                        </h4>
                        <p className="text-xs text-[#5c5346] leading-relaxed tabular-nums">
                          本章累计掌握 {currentChapterMasteredCount} / {currentChapterAllQuestions.length} 题
                          {battleRewardCapped
                            ? ` · 今日 ${DAILY_REWARDED_RUN_CAP} 轮通关奖励已满，首次攻克新题仍即时发奖`
                            : ''}
                        </p>
                        <div className="inline-flex items-center gap-4 border-y border-[#e5ddd0] py-2 px-5 text-sm font-semibold tabular-nums">
                          <span className="inline-flex items-center gap-1 text-[#8c5a14]">
                            <span>通关 +{battleVictoryCoins}</span>
                            <PixelUiIcon name="honey" size={14} />
                          </span>
                          <span className="text-[#1e6b52]">+{battleVictoryXp} XP</span>
                        </div>
                        {canClaimCurrentChapterChest && (
                          <div>
                            <button
                              type="button"
                              onClick={() => handleClaimChapterChest(currentChapter.id)}
                              className="inline-flex items-center gap-1.5 border border-[#8c5a14] bg-[#f6ebd4] hover:bg-[#efe0be] px-5 py-2 text-xs font-semibold text-[#6e450d] cursor-pointer"
                            >
                              <Trophy className="h-4 w-4" />
                              <span>
                                领取本章满星宝箱（+{CHAPTER_CHEST_COINS} 蜜罐币 · +{CHAPTER_CHEST_XP} XP）
                              </span>
                            </button>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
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
                            className="border border-[#cfc4b0] bg-[#fffdf8] hover:border-[#1e6b52] px-4 py-2 text-xs font-medium text-[#2a251f] cursor-pointer"
                          >
                            再刷一轮本节题
                          </button>
                          <button
                            type="button"
                            onClick={handleGoNextChapter}
                            className="inline-flex items-center gap-1 bg-[#1e6b52] hover:bg-[#175440] px-4 py-2 text-xs font-semibold text-[#faf6ee] cursor-pointer"
                          >
                            <span>下一讲</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : currentBattleQuestion ? (
                      /* CLEAN QUESTION WORKBOOK AREA */
                      <div className="space-y-3 gk-pop" key={currentBattleQuestion.id}>
                        {/* Metadata Line + Question Prompt */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-[#6b6052]">
                              <strong className="font-semibold text-[#1e6b52]">
                                {difficultyText(currentBattleQuestion.difficulty)}
                              </strong>
                              <span className="mx-1.5 text-[#c5b9a5]">·</span>
                              <span>
                                <GaokaoRichText text={currentBattleQuestion.topic} />
                              </span>
                            </span>
                            {masteredSet.has(currentBattleQuestion.id) ? (
                              <span className="text-xs font-medium text-[#1e6b52]">已掌握</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#8c5a14] tabular-nums">
                                <span>
                                  首通 +{getFirstMasteryReward(currentBattleQuestion.difficulty).coins}
                                </span>
                                <PixelUiIcon name="honey" size={11} />
                              </span>
                            )}
                          </div>

                          <div className="overflow-x-auto max-w-full text-[15px] font-semibold leading-[1.75] text-[#1f1b16]">
                            <GaokaoRichText text={currentBattleQuestion.prompt} />
                          </div>

                          {/* Quiet Helper Actions */}
                          <div className="flex flex-wrap items-center gap-4 pt-0.5 text-xs">
                            <button
                              type="button"
                              aria-expanded={battleShowHint}
                              onClick={() => {
                                soundEngine.playClick();
                                setBattleShowHint((v) => !v);
                              }}
                              className="inline-flex items-center gap-1 text-[#6b6052] hover:text-[#1e6b52] font-medium transition-colors cursor-pointer"
                            >
                              <Lightbulb className="h-3.5 w-3.5" />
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
                              className="inline-flex items-center gap-1 text-[#6b6052] hover:text-[#1e6b52] disabled:opacity-40 font-medium transition-colors cursor-pointer disabled:cursor-not-allowed tabular-nums"
                            >
                              <Scissors className="h-3.5 w-3.5" />
                              <span>排除两项 ({battleFiftyLeft})</span>
                            </button>

                            {viewMode === 'quiz' && currentCheatCard && (
                              <button
                                type="button"
                                aria-expanded={quizCheatCardOpen}
                                onClick={() => {
                                  soundEngine.playClick();
                                  setQuizCheatCardOpen((v) => !v);
                                }}
                                className="inline-flex items-center gap-1 text-[#1e6b52] hover:underline font-medium cursor-pointer"
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                                <span>{quizCheatCardOpen ? '收起速查卡' : '本章速查卡'}</span>
                              </button>
                            )}
                          </div>

                          {battleShowHint && (
                            <div className="overflow-x-auto max-w-full border-l-2 border-[#b59c72] bg-[#f2ece0] px-3.5 py-2 text-[13px] leading-relaxed text-[#3a3126] gk-pop">
                              <span className="font-semibold text-[#8c5a14] mr-1.5">思路：</span>
                              <GaokaoRichText text={currentBattleQuestion.metaphorHint} />
                            </div>
                          )}
                        </div>

                        {/* 4 Clean Tactile Paper Options */}
                        <div className="space-y-1.5">
                          {currentBattleQuestion.options.map((opt, idx) => {
                            const isEliminated = battleEliminated.includes(idx);
                            const revealed = battleSelectedOpt !== null;
                            const isCorrectOpt = idx === currentBattleQuestion.correctIndex;
                            const isSelected = battleSelectedOpt === idx;

                            let cardCls =
                              'border-[#d8cebc] bg-[#fffdf8] hover:border-[#1e6b52] hover:bg-[#f3f8f5] text-[#1f1b16] cursor-pointer';
                            let letterCls =
                              'border-[#cfc4b0] bg-[#f4eee2] text-[#4a4237]';

                            if (isEliminated && !revealed) {
                              cardCls =
                                'border-[#e5ddd0] bg-[#f3ede2] text-[#a39887] line-through opacity-55 cursor-not-allowed';
                              letterCls = 'border-[#dfd6c5] bg-[#ece5d8] text-[#a39887]';
                            } else if (revealed) {
                              if (isCorrectOpt) {
                                cardCls =
                                  'border-[#1e6b52] bg-[#e6f2ec] text-[#175440] cursor-default';
                                letterCls = 'border-[#1e6b52] bg-[#1e6b52] text-[#faf6ee]';
                              } else if (isSelected) {
                                cardCls =
                                  'border-[#b83b3b] bg-[#fbeceb] text-[#8f2d2d] cursor-default';
                                letterCls = 'border-[#b83b3b] bg-[#b83b3b] text-[#faf6ee]';
                              } else {
                                cardCls =
                                  'border-[#e5ddd0] bg-[#f6f1e7] text-[#8a7f6f] cursor-default';
                                letterCls = 'border-[#dfd6c5] bg-[#efe8da] text-[#9b907f]';
                              }
                            }

                            return (
                              <button
                                key={`${currentBattleQuestion.id}-${idx}`}
                                type="button"
                                disabled={revealed || isEliminated}
                                onClick={() => handleBattleAnswer(idx)}
                                className={`w-full flex items-start gap-2.5 border px-3 py-2 text-left transition-colors ${cardCls}`}
                              >
                                <span
                                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border text-xs font-semibold ${letterCls}`}
                                >
                                  {OPTION_LETTERS[idx]}
                                </span>
                                <span className="min-w-0 flex-1 overflow-x-auto text-[13.5px] leading-snug">
                                  <GaokaoRichText text={opt} />
                                </span>
                                {revealed && isCorrectOpt && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1e6b52] mt-0.5" />
                                )}
                                {revealed && isSelected && !isCorrectOpt && (
                                  <XCircle className="h-4 w-4 shrink-0 text-[#b83b3b] mt-0.5" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {/* Editorial 4-Part Deep Explanation */}
                        {battleSelectedOpt !== null && (
                          <GaokaoDeepExplanationCard
                            question={currentBattleQuestion}
                            isCorrect={battleSelectedOpt === currentBattleQuestion.correctIndex}
                            firstMasteryBonus={battleInstantBonus}
                            onJumpToLesson={() => {
                              setMobilePane('lesson');
                              if (viewMode === 'quiz') {
                                setViewMode('split');
                                setQuizCheatCardOpen(false);
                              }
                              lessonScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            onNext={handleBattleNext}
                            nextLabel={
                              bossHp <= 0 || battleIdx + 1 >= battleDeck.length
                                ? '结算本轮'
                                : '下一题 →'
                            }
                            hintFooter="1-4 作答 · Enter 下一题"
                          />
                        )}
                      </div>
                    ) : null}
                    </div>
                  </div>

                  {/* Sticky Compact Result & Next-Question Footer (always reachable at 1280×720) */}
                  {!isBattleFinished && currentBattleQuestion && battleSelectedOpt !== null && (
                    <div
                      className={`shrink-0 flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 sm:px-5 gk-pop ${
                        battleSelectedOpt === currentBattleQuestion.correctIndex
                          ? 'border-[#c4dfd1] bg-[#e6f2ec] text-[#175440]'
                          : 'border-[#e8c6c3] bg-[#fbeceb] text-[#8f2d2d]'
                      }`}
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold">
                        {battleSelectedOpt === currentBattleQuestion.correctIndex ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1e6b52]" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-[#b83b3b]" />
                        )}
                        <span>
                          {battleSelectedOpt === currentBattleQuestion.correctIndex
                            ? `回答正确 · 答案 ${OPTION_LETTERS[currentBattleQuestion.correctIndex]}`
                            : `回答有误 · 正确答案 ${OPTION_LETTERS[currentBattleQuestion.correctIndex]}`}
                        </span>
                        {battleSelectedOpt === currentBattleQuestion.correctIndex &&
                          battleInstantBonus && (
                            <span className="inline-flex items-center gap-0.5 text-[#8c5a14] tabular-nums">
                              <span>+{battleInstantBonus.coins}</span>
                              <PixelUiIcon name="honey" size={11} />
                            </span>
                          )}
                      </div>

                      <button
                        type="button"
                        onClick={handleBattleNext}
                        className="shrink-0 inline-flex items-center gap-1 bg-[#1e6b52] hover:bg-[#175440] active:translate-y-px text-[#faf6ee] px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <span>
                          {bossHp <= 0 || battleIdx + 1 >= battleDeck.length
                            ? '结算本轮'
                            : '下一题 →'}
                        </span>
                      </button>
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: 学习方案 (WARM EDITORIAL PLANNER)                        */}
          {/* ============================================================== */}
          {activeTab === 'plan' && (
            <div
              role="tabpanel"
              id="gaokao-panel-plan"
              aria-labelledby="gaokao-tab-plan"
              className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 space-y-5 gk-pop"
            >
              {/* Daily 3-Step Check-in Bar */}
              <div className="border border-[#d8cebc] bg-[#fffdf8] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <h3 className="text-[15px] font-bold text-[#1f1b16]">
                      今日三步打卡 · +{DAILY_CHEST_COINS} 蜜罐币 &amp; +{DAILY_CHEST_XP} XP
                    </h3>
                    <p className="mt-0.5 text-xs text-[#6b6052]">
                      首读讲义 +{LESSON_CHECKIN_COINS} 币 · 首通新题即时 +4~8 币 · 章节满星 +{CHAPTER_CHEST_COINS} 币 · 每日悬赏 {DAILY_REWARDED_RUN_CAP} 轮
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!dailyAllDone || dailyClaimed}
                    onClick={handleClaimDailyReward}
                    className={`shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold transition-colors ${
                      dailyClaimed
                        ? 'border border-[#c4dfd1] bg-[#e6f2ec] text-[#175440] cursor-default'
                        : dailyAllDone
                          ? 'bg-[#1e6b52] hover:bg-[#175440] text-[#faf6ee] cursor-pointer'
                          : 'border border-[#dfd6c5] bg-[#f1eadc] text-[#8a7f6f] cursor-not-allowed'
                    }`}
                  >
                    <Award className="h-3.5 w-3.5" />
                    <span className="tabular-nums">
                      {dailyClaimed
                        ? '今日宝箱已领取'
                        : dailyAllDone
                          ? `领取 +${DAILY_CHEST_COINS} 蜜罐币`
                          : `已完成 ${[dailyReadDone, dailyQuizDone, dailyReviewDone].filter(Boolean).length}/3`}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      done: dailyReadDone,
                      label: '1. 学完并打卡 1 节讲义',
                      count: `${effectiveDailyReadCount}/1`,
                      action: () => setActiveTab('study'),
                    },
                    {
                      done: dailyQuizDone,
                      label: '2. 完成 1 轮章节刷题或闪电战',
                      count: `${effectiveDailyQuizCount}/1`,
                      action: () => {
                        setActiveTab('study');
                        setMobilePane('quiz');
                      },
                    },
                    {
                      done: dailyReviewDone,
                      label: '3. 订正 1 道错题或完成闪电战',
                      count: `${effectiveDailyReviewCount}/1`,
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
                      className={`flex items-center justify-between gap-2 border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                        item.done
                          ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                          : 'border-[#dfd6c5] bg-[#faf6ee] text-[#2a251f] hover:border-[#1e6b52]'
                      }`}
                    >
                      <span className="font-medium">{item.label}</span>
                      <span className="shrink-0 text-[11px] font-semibold tabular-nums">
                        {item.done ? '已完成' : item.count}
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
                      className={`flex flex-col justify-between border p-3.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#1e6b52] bg-[#e6f2ec]'
                          : 'border-[#dfd6c5] bg-[#fffdf8] hover:border-[#b5a78f]'
                      }`}
                    >
                      <div>
                        <div className="text-[11px] font-semibold text-[#1e6b52]">
                          {cleanUiCopy(plan.badge)}
                        </div>
                        <h4 className="mt-1 text-sm font-bold text-[#1f1b16]">{plan.title}</h4>
                        <p className="mt-1 text-xs text-[#5c5346]">{plan.subtitle}</p>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-[#dfd6c5] pt-2 text-[11px] text-[#5c5346]">
                        <span>{plan.dailyHours}</span>
                        <span className={active ? 'font-semibold text-[#1e6b52]' : ''}>
                          {active ? '当前采用' : '切换'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Daily Routine & Phases */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="border border-[#dfd6c5] bg-[#fffdf8] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-[#1f1b16]">
                      每日作息安排（{selectedPlan.dailyHours}）
                    </h4>
                    <span className="text-xs font-medium text-[#1e6b52]">
                      {selectedPlan.targetScore}
                    </span>
                  </div>
                  <p className="border-l-2 border-[#1e6b52] bg-[#f2ece0] px-3 py-2 text-xs leading-relaxed text-[#2a251f]">
                    {selectedPlan.summary}
                  </p>
                  <div className="divide-y divide-[#ebe3d5]">
                    {selectedPlan.dailyBlocks.map((b, i) => (
                      <div key={i} className="py-2.5 first:pt-1 last:pb-0">
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#1f1b16]">
                          <span>{cleanUiCopy(b.time)}</span>
                          <span className="text-[#1e6b52]">{b.activity}</span>
                        </div>
                        <p className="mt-1 text-xs text-[#5c5346] leading-relaxed">
                          {cleanUiCopy(b.tip)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-[#dfd6c5] bg-[#fffdf8] p-4 space-y-3">
                  <h4 className="text-sm font-bold text-[#1f1b16]">阶段推进路线</h4>
                  <div className="divide-y divide-[#ebe3d5]">
                    {selectedPlan.phases.map((ph, i) => (
                      <div key={i} className="py-2.5 first:pt-1 last:pb-0 space-y-1">
                        <div className="text-xs font-bold text-[#1f1b16]">{ph.stage}</div>
                        <p className="text-xs text-[#3a3126] leading-relaxed">
                          <span className="font-semibold text-[#5c5346]">重点：</span>
                          {ph.focus}
                        </p>
                        <p className="text-xs font-medium text-[#1e6b52]">
                          目标：{ph.milestone}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 6-Subject ROI Cards */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-[#1f1b16]">六科提分优先级与直达章节</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {selectedPlan.subjectMilestones.map((m) => {
                    const sub = SUBJECT_BY_ID[m.subjectId];
                    const subQs = GAOKAO_QUESTIONS_BY_SUBJECT[m.subjectId];
                    const masteredN = subQs.filter((q) => masteredSet.has(q.id)).length;
                    const curEst = scoreEstimate.bySubject[m.subjectId];
                    const pct = Math.min(100, Math.round((curEst / m.targetScore) * 100));
                    return (
                      <div
                        key={m.subjectId}
                        className="border border-[#dfd6c5] bg-[#fffdf8] p-3.5 flex flex-col justify-between space-y-2.5"
                      >
                        <div>
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-bold text-[#1f1b16]">
                              {m.name}
                              <span className="ml-1.5 text-[11px] font-normal text-[#786c5c] tabular-nums">
                                {masteredN}/{subQs.length}题
                              </span>
                            </span>
                            <span className="text-[11px] font-semibold text-[#1e6b52]">
                              {m.roiLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#5c5346] leading-relaxed">{m.roiNote}</p>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-[#5c5346] tabular-nums">
                            <span>
                              预估 <strong className="text-[#1f1b16]">{curEst}</strong> / 目标{' '}
                              {m.targetScore}
                            </span>
                            <span className="font-semibold text-[#1e6b52]">{pct}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-[#e5ddd0] overflow-hidden">
                            <div
                              className="h-full bg-[#1e6b52]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {m.priorityChapters.slice(0, 3).map((cid) => {
                              const chap = sub.chapters.find((c) => c.id === cid);
                              if (!chap) return null;
                              return (
                                <button
                                  key={cid}
                                  type="button"
                                  onClick={() => handleSelectChapter(m.subjectId, cid, true)}
                                  className="border border-[#dfd6c5] bg-[#f8f3e8] hover:border-[#1e6b52] px-2 py-0.5 text-[11px] text-[#2a251f] hover:text-[#1e6b52] transition-colors cursor-pointer"
                                >
                                  {chap.shortTitle.slice(0, 10)}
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
          {/* TAB 3: 六科闪电战 (CLEAN EDITORIAL TIMED QUIZ)                  */}
          {/* ============================================================== */}
          {activeTab === 'blitz' && (
            <div
              role="tabpanel"
              id="gaokao-panel-blitz"
              aria-labelledby="gaokao-tab-blitz"
              className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 gk-pop"
            >
              {blitzPhase === 'ready' && (
                <div className="mx-auto max-w-2xl border border-[#d8cebc] bg-[#fffdf8] p-6 text-center space-y-4">
                  <div className="text-xs font-semibold tracking-wider text-[#1e6b52]">
                    5 分钟限时综合热身
                  </div>
                  <h3 className="text-xl font-bold text-[#1f1b16]">六科全能闪电战</h3>
                  <p className="text-[13px] text-[#5c5346] leading-relaxed">
                    每轮从数、物、化、生、英、语（{GAOKAO_QUIZ_BANK.length} 题母题库）各抽 1 道未掌握题目，首通即时发奖 +4~8 蜜罐币，完赛再享极速加成。
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                    {SUBJECT_LIST.map((sub) => (
                      <div
                        key={sub.id}
                        className="border border-[#e3dac9] bg-[#f8f3e8] py-2 px-1 text-center"
                      >
                        <div className="text-xs font-semibold text-[#1f1b16]">{sub.name}</div>
                        <div className="mt-0.5 text-[11px] text-[#786c5c] tabular-nums">
                          {GAOKAO_QUESTIONS_BY_SUBJECT[sub.id].length}题
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="text-xs text-[#6b6052] tabular-nums">
                    已完成 {save.blitzCompleted} 轮 · 今日悬赏剩余{' '}
                    <strong className="text-[#1e6b52]">
                      {Math.max(0, DAILY_REWARDED_RUN_CAP - getTodayRewardedRuns(save))}/
                      {DAILY_REWARDED_RUN_CAP}
                    </strong>{' '}
                    轮
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={startBlitz}
                      className="inline-flex items-center gap-1.5 bg-[#1e6b52] hover:bg-[#175440] text-[#faf6ee] px-6 py-2.5 text-sm font-semibold transition-colors cursor-pointer"
                    >
                      <Zap className="h-4 w-4" />
                      <span>开始六科闪电战</span>
                    </button>
                  </div>
                </div>
              )}

              {blitzPhase === 'playing' && currentBlitzQ && (
                <div className="mx-auto max-w-3xl space-y-4 gk-pop" key={currentBlitzQ.id}>
                  {/* Clean Progress Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-3 text-xs">
                    <div className="flex items-center gap-1.5">
                      {blitzDeck.map((q, i) => (
                        <span
                          key={q.id}
                          className={`px-2 py-0.5 border text-[11px] font-medium ${
                            i === blitzIdx
                              ? 'border-[#1e6b52] bg-[#1e6b52] text-[#faf6ee]'
                              : i < blitzIdx
                                ? 'border-[#c4dfd1] bg-[#e6f2ec] text-[#175440]'
                                : 'border-[#dfd6c5] bg-[#fffdf8] text-[#8a7f6f]'
                          }`}
                        >
                          {SUBJECT_BY_ID[q.subjectId].name}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-3 text-[#5c5346] font-semibold tabular-nums">
                      <span>用时 {blitzElapsedSec}s</span>
                      <span>得分 {blitzScore}</span>
                      {blitzCombo >= 2 && <span className="text-[#8c5a14]">{blitzCombo} 连对</span>}
                    </div>
                  </div>

                  {/* Prompt */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#6b6052]">
                        <strong className="font-semibold text-[#1e6b52]">
                          {SUBJECT_BY_ID[currentBlitzQ.subjectId].name}
                        </strong>
                        <span className="mx-1.5 text-[#c5b9a5]">·</span>
                        <span>{difficultyText(currentBlitzQ.difficulty)}</span>
                      </span>
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          aria-expanded={blitzShowHint}
                          onClick={() => {
                            soundEngine.playClick();
                            setBlitzShowHint((v) => !v);
                          }}
                          className="text-[#6b6052] hover:text-[#1e6b52] font-medium cursor-pointer"
                        >
                          {blitzShowHint ? '收起提示' : '思路提示'}
                        </button>
                        <button
                          type="button"
                          disabled={
                            blitzFiftyLeft <= 0 ||
                            blitzSelectedOpt !== null ||
                            blitzEliminated.length > 0
                          }
                          onClick={handleBlitzFifty}
                          className="text-[#6b6052] hover:text-[#1e6b52] disabled:opacity-40 font-medium cursor-pointer disabled:cursor-not-allowed tabular-nums"
                        >
                          排除两项 ({blitzFiftyLeft})
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto max-w-full text-[15px] font-semibold leading-[1.75] text-[#1f1b16]">
                      <GaokaoRichText text={currentBlitzQ.prompt} />
                    </div>

                    {blitzShowHint && (
                      <div className="overflow-x-auto max-w-full border-l-2 border-[#b59c72] bg-[#f2ece0] px-3.5 py-2 text-[13px] text-[#3a3126]">
                        <span className="font-semibold text-[#8c5a14] mr-1.5">思路：</span>
                        <GaokaoRichText text={currentBlitzQ.metaphorHint} />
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
                        'border-[#d8cebc] bg-[#fffdf8] hover:border-[#1e6b52] text-[#1f1b16] cursor-pointer';
                      if (isElim && !rev) {
                        cls =
                          'border-[#e5ddd0] bg-[#f3ede2] text-[#a39887] line-through opacity-55 cursor-not-allowed';
                      } else if (rev) {
                        cls = isCor
                          ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                          : isSel
                            ? 'border-[#b83b3b] bg-[#fbeceb] text-[#8f2d2d]'
                            : 'border-[#e5ddd0] bg-[#f6f1e7] text-[#8a7f6f]';
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={rev || isElim}
                          onClick={() => handleBlitzAnswer(idx)}
                          className={`flex items-start gap-2.5 border p-3 text-left transition-colors ${cls}`}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center border border-current/25 text-xs font-semibold">
                            {OPTION_LETTERS[idx]}
                          </span>
                          <span className="min-w-0 flex-1 overflow-x-auto text-[13.5px] leading-relaxed">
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
                      nextLabel={blitzIdx + 1 >= blitzDeck.length ? '结算本轮' : '下一科 →'}
                      hintFooter="按 Enter 下一题"
                    />
                  )}
                </div>
              )}

              {blitzPhase === 'done' && (
                <div className="mx-auto max-w-xl border border-[#d8cebc] bg-[#fffdf8] p-6 text-center space-y-4 gk-pop">
                  <div className="text-xs font-semibold text-[#1e6b52]">闪电战结算</div>
                  <h3 className="text-xl font-bold text-[#1f1b16]">
                    答对 {blitzCorrect} / {blitzDeck.length} 题
                  </h3>
                  {(blitzCorrect === 0 || blitzRewardCapped) && (
                    <p className="text-xs text-[#6b6052]">
                      {blitzCorrect === 0
                        ? '本轮暂无答对题目，建议先回到边学边刷巩固基础'
                        : `今日 ${DAILY_REWARDED_RUN_CAP} 次通关悬赏已满，首通新题仍即时发奖`}
                    </p>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
                    <div className="border border-[#e3dac9] bg-[#f8f3e8] p-2.5">
                      <div className="text-[11px] text-[#786c5c]">正确率</div>
                      <div className="text-base font-bold text-[#1e6b52]">
                        {Math.round((blitzCorrect / Math.max(1, blitzDeck.length)) * 100)}%
                      </div>
                    </div>
                    <div className="border border-[#e3dac9] bg-[#f8f3e8] p-2.5">
                      <div className="text-[11px] text-[#786c5c]">得分</div>
                      <div className="text-base font-bold text-[#1f1b16]">{blitzScore}</div>
                    </div>
                    <div className="border border-[#e3dac9] bg-[#f8f3e8] p-2.5">
                      <div className="text-[11px] text-[#786c5c]">最高连对</div>
                      <div className="text-base font-bold text-[#8c5a14]">{blitzMaxCombo}</div>
                    </div>
                    <div className="border border-[#e3dac9] bg-[#f8f3e8] p-2.5">
                      <div className="text-[11px] text-[#786c5c]">用时</div>
                      <div className="text-base font-bold text-[#1f1b16]">{blitzElapsedSec}s</div>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-4 border-y border-[#e5ddd0] py-2 px-5 text-sm font-semibold tabular-nums">
                    <span className="inline-flex items-center gap-1 text-[#8c5a14]">
                      <span>+{blitzRewardCoins}</span>
                      <PixelUiIcon name="honey" size={14} />
                    </span>
                    <span className="text-[#1e6b52]">+{blitzRewardXp} XP</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={startBlitz}
                      className="inline-flex items-center gap-1.5 bg-[#1e6b52] hover:bg-[#175440] text-[#faf6ee] px-5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>再来一轮</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('study')}
                      className="border border-[#cfc4b0] bg-[#fffdf8] hover:border-[#1e6b52] px-4 py-2 text-xs font-medium text-[#2a251f] cursor-pointer"
                    >
                      返回边学边刷
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 4: 错题本 (CLEAN EDITORIAL REVIEW)                          */}
          {/* ============================================================== */}
          {activeTab === 'wrong' && (
            <div
              role="tabpanel"
              id="gaokao-panel-wrong"
              aria-labelledby="gaokao-tab-wrong"
              className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 space-y-4 gk-pop"
            >
              {wrongBattleActive && currentWrongQ ? (
                <div className="mx-auto max-w-3xl space-y-4 gk-pop" key={currentWrongQ.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-3 text-xs">
                    <span className="font-semibold text-[#1f1b16] tabular-nums">
                      错题订正 · 第 {wrongBattleIdx + 1} / {wrongBattleDeck.length} 题（已订正 {wrongBattleCleared} 题）
                    </span>
                    <button
                      type="button"
                      onClick={() => setWrongBattleActive(false)}
                      className="text-[#5c5346] hover:text-[#1f1b16] cursor-pointer"
                    >
                      返回列表
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#6b6052]">
                        <strong className="font-semibold text-[#1e6b52]">
                          {SUBJECT_BY_ID[currentWrongQ.subjectId].name}
                        </strong>
                        <span className="mx-1.5 text-[#c5b9a5]">·</span>
                        <span>
                          <GaokaoRichText text={currentWrongQ.topic} />
                        </span>
                      </span>
                      <button
                        type="button"
                        aria-expanded={wrongBattleHint}
                        onClick={() => {
                          soundEngine.playClick();
                          setWrongBattleHint((v) => !v);
                        }}
                        className="text-[#6b6052] hover:text-[#1e6b52] font-medium cursor-pointer"
                      >
                        {wrongBattleHint ? '收起提示' : '思路提示'}
                      </button>
                    </div>
                    <div className="overflow-x-auto max-w-full text-[15px] font-semibold text-[#1f1b16] leading-[1.75]">
                      <GaokaoRichText text={currentWrongQ.prompt} />
                    </div>
                    {wrongBattleHint && (
                      <div className="overflow-x-auto max-w-full border-l-2 border-[#b59c72] bg-[#f2ece0] px-3.5 py-2 text-[13px] text-[#3a3126]">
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
                        'border-[#d8cebc] bg-[#fffdf8] hover:border-[#1e6b52] text-[#1f1b16] cursor-pointer';
                      if (rev) {
                        cls = isCor
                          ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                          : isSel
                            ? 'border-[#b83b3b] bg-[#fbeceb] text-[#8f2d2d]'
                            : 'border-[#e5ddd0] bg-[#f6f1e7] text-[#8a7f6f]';
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={rev}
                          onClick={() => handleWrongBattleAnswer(idx)}
                          className={`flex items-start gap-2.5 border p-3 text-left transition-colors ${cls}`}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center border border-current/25 text-xs font-semibold">
                            {OPTION_LETTERS[idx]}
                          </span>
                          <span className="min-w-0 flex-1 overflow-x-auto text-[13.5px] leading-relaxed">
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
                        wrongBattleIdx + 1 >= wrongBattleDeck.length ? '完成订正' : '下一题 →'
                      }
                      hintFooter="答对即移出错题本 · Enter 下一题"
                    />
                  )}
                </div>
              ) : wrongQuestions.length === 0 ? (
                <div className="mx-auto max-w-lg border border-[#d8cebc] bg-[#fffdf8] p-6 text-center space-y-3">
                  <h3 className="text-base font-bold text-[#1f1b16]">错题本暂无未订正题目</h3>
                  <p className="text-xs text-[#5c5346] leading-relaxed">
                    在「边学边刷」或「六科闪电战」中做错的题会自动收录到这里，附带四段式精析与原讲义直达链接。
                  </p>
                  <div className="flex justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('study')}
                      className="bg-[#1e6b52] hover:bg-[#175440] text-[#faf6ee] px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      去边学边刷
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('blitz');
                        startBlitz();
                      }}
                      className="border border-[#cfc4b0] bg-[#fffdf8] hover:border-[#1e6b52] px-4 py-2 text-xs font-medium text-[#2a251f] cursor-pointer"
                    >
                      开启闪电战
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border border-[#d8cebc] bg-[#fffdf8] p-4">
                    <div>
                      <h3 className="text-[15px] font-bold text-[#1f1b16] tabular-nums">
                        待订正错题（{wrongQuestions.length} 题）
                      </h3>
                      <p className="mt-0.5 text-xs text-[#5c5346]">
                        答对后自动移出错题本，首次掌握该题即时发放 +4~8 蜜罐币。
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startWrongBattle()}
                      className="inline-flex items-center justify-center gap-1.5 bg-[#1e6b52] hover:bg-[#175440] text-[#faf6ee] px-4 py-2 text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <Swords className="h-3.5 w-3.5" />
                      <span>全部开始订正</span>
                    </button>
                  </div>

                  {wrongGroupedBySubject.map(({ subject, questions }) => (
                    <div key={subject.id} className="space-y-2">
                      <div className="flex items-center justify-between border-b border-[#dfd6c5] pb-1.5">
                        <span className="text-sm font-bold text-[#1f1b16] tabular-nums">
                          {subject.name}（{questions.length} 题）
                        </span>
                        <button
                          type="button"
                          onClick={() => startWrongBattle(questions)}
                          className="text-xs font-medium text-[#1e6b52] hover:underline cursor-pointer"
                        >
                          专攻本学科 →
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {questions.map((q) => (
                          <div
                            key={q.id}
                            className="min-w-0 border border-[#dfd6c5] bg-[#fffdf8] p-3.5 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-[#786c5c]">
                              <span className="min-w-0 flex-1 overflow-x-auto max-w-full font-medium text-[#1e6b52]">
                                <GaokaoRichText text={q.modelTag} />
                              </span>
                              <span className="shrink-0">{difficultyText(q.difficulty)}</span>
                            </div>
                            <div className="overflow-x-auto max-w-full text-[13px] font-medium text-[#1f1b16] leading-relaxed">
                              <GaokaoRichText text={q.prompt} />
                            </div>
                            <div className="overflow-x-auto max-w-full border-l-2 border-[#1e6b52] pl-2.5 text-xs text-[#3a3126] leading-relaxed">
                              <GaokaoRichText text={q.takeaway} />
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                              <button
                                type="button"
                                onClick={() => handleSelectChapter(q.subjectId, q.chapterId, true)}
                                className="text-[#5c5346] hover:text-[#1e6b52] cursor-pointer"
                              >
                                回看讲义
                              </button>
                              <button
                                type="button"
                                onClick={() => startWrongBattle([q])}
                                className="font-semibold text-[#1e6b52] hover:underline cursor-pointer"
                              >
                                单题重做 →
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
