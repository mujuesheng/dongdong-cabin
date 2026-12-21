import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  Flame,
  Lightbulb,
  Menu,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Swords,
  Terminal,
  Trophy,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import { type CharacterConfig } from '../lib/character';
import {
  LEETCODE_CATEGORIES,
  LEETCODE_HOT_100,
  type LeetCodeCategoryId,
  type LeetCodeDifficulty,
  type LeetCodeProblem,
} from '../lib/leetcodeHot100Bank';
import {
  hasConfiguredAiKey,
  reviewLeetCodeSolution,
  runLeetCodeJS,
  type AiCodeReviewResult,
  type CodeLanguage,
  type JudgeResult,
} from '../lib/leetcodeRunner';
import { soundEngine } from '../lib/sound';
import { addTownHoneyCoins, getTownHoneyCoins } from '../lib/townEconomy';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface FurryLeetCode100ModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

interface LC100SaveData {
  solvedIds: number[];
  starredIds: number[];
  drafts: Record<string, string>; // key: `${id}:${lang}`
  lastProblemId?: number;
  acStreak?: number;
  bestAcStreak?: number;
  lastAcProblemId?: number;
  lastDailyAcDate?: string;
  repeatAcDate?: string;
  repeatAcCount?: number;
  reviewedIds?: number[];
}

interface CoinRewardItem {
  label: string;
  amount: number;
}

interface CoinRewardBreakdown {
  total: number;
  items: CoinRewardItem[];
}

interface AlgoBossMeta {
  readonly name: string;
  readonly icon: PixelUiIconName;
  readonly tagline: string;
  readonly barGradient: string;
  readonly badgeCls: string;
}

type StatusFilter = 'all' | 'todo' | 'solved' | 'starred';
type MobilePane = 'problem' | 'editor';

const STORAGE_KEY = 'dongdong_lc100_save_v1';

const DIFF_REWARD: Record<LeetCodeDifficulty, number> = {
  easy: 12,
  medium: 22,
  hard: 36,
};

const REPEAT_AC_DAILY_LIMIT = 10;
const REPEAT_AC_COIN = 3;
const DAILY_AC_CHECKIN_COIN = 15;
const AI_REVIEW_BONUS_COIN = 2;

const ALGO_BOSS_MAP: Readonly<Record<LeetCodeCategoryId, AlgoBossMeta>> = {
  hash: {
    name: '哈希表幻影',
    icon: 'cube3d',
    tagline: '用 O(1) 哈希映射锁定它的真身！',
    barGradient: 'from-cyan-400 via-sky-400 to-blue-400',
    badgeCls: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200',
  },
  'two-pointers': {
    name: '双指针剑客',
    icon: 'sword',
    tagline: '左右指针夹击破防，一剑封喉！',
    barGradient: 'from-emerald-400 via-teal-400 to-cyan-400',
    badgeCls: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
  },
  'sliding-window': {
    name: '滑窗迷宫兽',
    icon: 'compass',
    tagline: '精准扩张收缩窗口，把复杂度压到 O(n)！',
    barGradient: 'from-sky-400 via-indigo-400 to-violet-400',
    badgeCls: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
  },
  substring: {
    name: '前缀和切片魔',
    icon: 'notes',
    tagline: '前缀和配单调队列，瞬间切开子串护甲！',
    barGradient: 'from-violet-400 via-purple-400 to-fuchsia-400',
    badgeCls: 'border-violet-400/50 bg-violet-500/15 text-violet-200',
  },
  array: {
    name: '区间吞噬泰坦',
    icon: 'shield',
    tagline: '区间排序合并与原地标记克制它的重甲！',
    barGradient: 'from-amber-400 via-orange-400 to-yellow-300',
    badgeCls: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  },
  matrix: {
    name: '螺旋矩阵魔方',
    icon: 'cube3d',
    tagline: '严控四边界与原地转置，拆解它的阵型！',
    barGradient: 'from-blue-400 via-cyan-400 to-teal-300',
    badgeCls: 'border-blue-400/50 bg-blue-500/15 text-blue-200',
  },
  'linked-list': {
    name: '链表蛇妖',
    icon: 'dungeon',
    tagline: '哑节点配快慢指针，绝不迷失在环路里！',
    barGradient: 'from-lime-400 via-emerald-400 to-green-400',
    badgeCls: 'border-lime-400/50 bg-lime-500/15 text-lime-200',
  },
  'binary-tree': {
    name: '二叉树树精',
    icon: 'spring',
    tagline: '前中后序递归与层序 BFS 直捣树心！',
    barGradient: 'from-green-400 via-emerald-400 to-teal-400',
    badgeCls: 'border-green-400/50 bg-green-500/15 text-green-200',
  },
  graph: {
    name: '图论暗影蛛',
    icon: 'map',
    tagline: 'DFS 染色与拓扑入度斩断暗影蛛网！',
    barGradient: 'from-fuchsia-400 via-purple-400 to-indigo-400',
    badgeCls: 'border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-200',
  },
  backtracking: {
    name: '回溯九尾狐',
    icon: 'paw',
    tagline: '做好路径选择与剪枝，看穿它的九尾分身！',
    barGradient: 'from-rose-400 via-orange-400 to-amber-300',
    badgeCls: 'border-rose-400/50 bg-rose-500/15 text-rose-200',
  },
  'binary-search': {
    name: '二分狙击手',
    icon: 'bow',
    tagline: '盯紧开闭区间边界，O(log n) 精准反杀！',
    barGradient: 'from-red-400 via-rose-400 to-amber-400',
    badgeCls: 'border-red-400/50 bg-red-500/15 text-red-200',
  },
  stack: {
    name: '单调栈魔像',
    icon: 'hall',
    tagline: '善用栈顶单调性，一层层推倒高塔！',
    barGradient: 'from-indigo-400 via-blue-400 to-cyan-400',
    badgeCls: 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200',
  },
  heap: {
    name: '对顶堆狮鹫',
    icon: 'crown',
    tagline: '优先队列维护 Top-K，压制空中霸主！',
    barGradient: 'from-yellow-400 via-amber-400 to-orange-400',
    badgeCls: 'border-yellow-400/50 bg-yellow-500/15 text-yellow-200',
  },
  'greedy-dp': {
    name: '动态规划终焉龙',
    icon: 'skull',
    tagline: '列出状态转移方程，一击贯穿终焉龙鳞！',
    barGradient: 'from-rose-500 via-fuchsia-500 to-amber-400',
    badgeCls: 'border-rose-400/55 bg-rose-500/15 text-rose-200',
  },
  'multi-dp-trick': {
    name: '位运算虚空领主',
    icon: 'wand',
    tagline: '二维 DP 与异或位技巧可撕裂虚空结界！',
    barGradient: 'from-purple-500 via-indigo-400 to-cyan-400',
    badgeCls: 'border-purple-400/55 bg-purple-500/15 text-purple-200',
  },
};

function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getGeekRank(easyDone: number, medDone: number, hardDone: number): {
  level: number;
  title: string;
  icon: PixelUiIconName;
  badgeCls: string;
} {
  const totalDone = easyDone + medDone + hardDone;
  const xp = easyDone * 12 + medDone * 24 + hardDone * 40;
  const level = Math.max(1, Math.floor(xp / 45) + 1);
  if (totalDone >= 65) {
    return {
      level,
      title: '红名战神',
      icon: 'crown',
      badgeCls: 'border-rose-400/70 bg-rose-500/20 text-rose-100',
    };
  }
  if (totalDone >= 30) {
    return {
      level,
      title: '刷题达人',
      icon: 'sparkle',
      badgeCls: 'border-amber-400/65 bg-amber-500/20 text-amber-100',
    };
  }
  if (totalDone >= 10) {
    return {
      level,
      title: '算法学徒',
      icon: 'settings',
      badgeCls: 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100',
    };
  }
  return {
    level,
    title: '编程萌新',
    icon: 'star',
    badgeCls: 'border-emerald-400/55 bg-emerald-500/15 text-emerald-100',
  };
}

const DIFF_META: Record<
  LeetCodeDifficulty,
  { label: string; badgeCls: string; textCls: string }
> = {
  easy: {
    label: '简单',
    badgeCls: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
    textCls: 'text-emerald-300',
  },
  medium: {
    label: '中等',
    badgeCls: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
    textCls: 'text-amber-300',
  },
  hard: {
    label: '困难',
    badgeCls: 'border-rose-400/50 bg-rose-500/15 text-rose-300',
    textCls: 'text-rose-300',
  },
};

const LANG_OPTIONS: ReadonlyArray<{ id: CodeLanguage; label: string; shortLabel: string }> = [
  { id: 'js', label: 'JavaScript (在线判题)', shortLabel: 'JS · 判题' },
  { id: 'cpp', label: 'C++ (参考练习)', shortLabel: 'C++' },
  { id: 'py', label: 'Python (参考练习)', shortLabel: 'Python' },
];

function loadSave(): LC100SaveData {
  const empty: LC100SaveData = {
    solvedIds: [],
    starredIds: [],
    drafts: {},
    acStreak: 0,
    bestAcStreak: 0,
    repeatAcCount: 0,
    reviewedIds: [],
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<LC100SaveData>;
    return {
      solvedIds: Array.isArray(parsed.solvedIds)
        ? parsed.solvedIds.filter((x): x is number => typeof x === 'number')
        : [],
      starredIds: Array.isArray(parsed.starredIds)
        ? parsed.starredIds.filter((x): x is number => typeof x === 'number')
        : [],
      drafts: parsed.drafts && typeof parsed.drafts === 'object' ? parsed.drafts : {},
      lastProblemId: typeof parsed.lastProblemId === 'number' ? parsed.lastProblemId : undefined,
      acStreak:
        typeof parsed.acStreak === 'number' && Number.isFinite(parsed.acStreak)
          ? parsed.acStreak
          : 0,
      bestAcStreak:
        typeof parsed.bestAcStreak === 'number' && Number.isFinite(parsed.bestAcStreak)
          ? parsed.bestAcStreak
          : 0,
      lastAcProblemId:
        typeof parsed.lastAcProblemId === 'number' ? parsed.lastAcProblemId : undefined,
      lastDailyAcDate:
        typeof parsed.lastDailyAcDate === 'string' ? parsed.lastDailyAcDate : undefined,
      repeatAcDate: typeof parsed.repeatAcDate === 'string' ? parsed.repeatAcDate : undefined,
      repeatAcCount:
        typeof parsed.repeatAcCount === 'number' && Number.isFinite(parsed.repeatAcCount)
          ? parsed.repeatAcCount
          : 0,
      reviewedIds: Array.isArray(parsed.reviewedIds)
        ? parsed.reviewedIds.filter((x): x is number => typeof x === 'number')
        : [],
    };
  } catch {
    return empty;
  }
}

function persistSave(data: LC100SaveData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function draftKey(problemId: number, lang: CodeLanguage): string {
  return `${problemId}:${lang}`;
}

export function FurryLeetCode100Modal({
  open,
  character,
  onClose,
}: FurryLeetCode100ModalProps) {
  const [save, setSave] = useState<LC100SaveData>(() => loadSave());
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());

  const [selectedId, setSelectedId] = useState<number>(() => {
    const initial = loadSave().lastProblemId;
    if (initial && LEETCODE_HOT_100.some((p) => p.id === initial)) return initial;
    return LEETCODE_HOT_100[0].id;
  });
  const [language, setLanguage] = useState<CodeLanguage>('js');
  const [solutionLang, setSolutionLang] = useState<CodeLanguage>('js');

  // Filters
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | LeetCodeCategoryId>('all');
  const [diffFilter, setDiffFilter] = useState<'all' | LeetCodeDifficulty>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // UI toggles
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [mobilePane, setMobilePane] = useState<MobilePane>('problem');
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [copiedSolution, setCopiedSolution] = useState(false);

  // Judge & AI Review state
  const [running, setRunning] = useState(false);
  const [judgeResult, setJudgeResult] = useState<JudgeResult | null>(null);
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const [acCoinReward, setAcCoinReward] = useState<CoinRewardBreakdown | null>(null);
  const [reviewCoinReward, setReviewCoinReward] = useState<number | null>(null);
  const [lastCoachEvent, setLastCoachEvent] = useState<'idle' | 'judge' | 'review'>('idle');
  const [nonJsNotice, setNonJsNotice] = useState(false);

  const [reviewing, setReviewing] = useState(false);
  const [aiReview, setAiReview] = useState<AiCodeReviewResult | null>(null);
  const [sessionAttempts, setSessionAttempts] = useState(0);
  const [sessionAcCount, setSessionAcCount] = useState(0);

  const saveRef = useRef(save);
  saveRef.current = save;
  const modalRef = useRef<HTMLDivElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const copyResetTimerRef = useRef<number | null>(null);
  const caretRafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const activeSubmissionSeqRef = useRef(0);

  const solvedSet = useMemo(() => new Set(save.solvedIds), [save.solvedIds]);
  const starredSet = useMemo(() => new Set(save.starredIds), [save.starredIds]);

  const currentProblem: LeetCodeProblem = useMemo(
    () => LEETCODE_HOT_100.find((p) => p.id === selectedId) ?? LEETCODE_HOT_100[0],
    [selectedId],
  );

  const currentCode = useMemo(() => {
    const key = draftKey(currentProblem.id, language);
    return save.drafts[key] !== undefined ? save.drafts[key] : currentProblem.starterCode[language];
  }, [save.drafts, currentProblem, language]);

  // Overall progress breakdown
  const stats = useMemo(() => {
    let easyTotal = 0, easyDone = 0;
    let medTotal = 0, medDone = 0;
    let hardTotal = 0, hardDone = 0;
    for (const p of LEETCODE_HOT_100) {
      const done = solvedSet.has(p.id);
      if (p.difficulty === 'easy') { easyTotal++; if (done) easyDone++; }
      else if (p.difficulty === 'medium') { medTotal++; if (done) medDone++; }
      else { hardTotal++; if (done) hardDone++; }
    }
    return {
      totalDone: solvedSet.size,
      total: LEETCODE_HOT_100.length,
      easyTotal, easyDone,
      medTotal, medDone,
      hardTotal, hardDone,
    };
  }, [solvedSet]);

  const filteredProblems = useMemo(() => {
    const q = searchText.trim().toLowerCase().replace(/^#/, '');
    return LEETCODE_HOT_100.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (diffFilter !== 'all' && p.difficulty !== diffFilter) return false;
      if (statusFilter === 'solved' && !solvedSet.has(p.id)) return false;
      if (statusFilter === 'todo' && solvedSet.has(p.id)) return false;
      if (statusFilter === 'starred' && !starredSet.has(p.id)) return false;
      if (q) {
        const hitId = String(p.id).includes(q);
        const hitZh = p.title.toLowerCase().includes(q);
        const hitEn = p.enTitle.toLowerCase().includes(q);
        const hitCat = p.categoryName.toLowerCase().includes(q);
        if (!hitId && !hitZh && !hitEn && !hitCat) return false;
      }
      return true;
    });
  }, [searchText, categoryFilter, diffFilter, statusFilter, solvedSet, starredSet]);

  const currentIdxInFiltered = useMemo(
    () => filteredProblems.findIndex((p) => p.id === currentProblem.id),
    [filteredProblems, currentProblem.id],
  );

  const geekRank = useMemo(
    () => getGeekRank(stats.easyDone, stats.medDone, stats.hardDone),
    [stats.easyDone, stats.medDone, stats.hardDone],
  );

  const acStreak = save.acStreak ?? 0;

  const categorySolvedStats = useMemo(() => {
    const map: Record<string, { done: number; total: number }> = {};
    for (const p of LEETCODE_HOT_100) {
      if (!map[p.categoryId]) map[p.categoryId] = { done: 0, total: 0 };
      map[p.categoryId].total++;
      if (solvedSet.has(p.id)) map[p.categoryId].done++;
    }
    return map;
  }, [solvedSet]);

  // Sync coins & reset session stats when opened; invalidate in-flight async submissions on close
  useEffect(() => {
    if (open) {
      setHoneyCoins(getTownHoneyCoins());
      setSessionAttempts(0);
      setSessionAcCount(0);
    } else {
      activeSubmissionSeqRef.current += 1;
      setRunning(false);
      setReviewing(false);
    }
  }, [open]);

  // Clean up timers & rAF on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
      if (caretRafRef.current !== null) {
        window.cancelAnimationFrame(caretRafRef.current);
        caretRafRef.current = null;
      }
    };
  }, []);

  // Persist save state
  useEffect(() => {
    persistSave(save);
  }, [save]);

  const selectProblem = useCallback((id: number) => {
    soundEngine.playClick();
    activeSubmissionSeqRef.current += 1;
    setRunning(false);
    setReviewing(false);
    setSelectedId(id);
    setShowHint(false);
    setShowSolution(false);
    setJudgeResult(null);
    setSelectedCaseIdx(0);
    setAcCoinReward(null);
    setReviewCoinReward(null);
    setLastCoachEvent('idle');
    setAiReview(null);
    setNonJsNotice(false);
    setSidebarOpenMobile(false);
    setSave((prev) => ({ ...prev, lastProblemId: id }));
  }, []);

  const updateCode = useCallback(
    (nextCode: string) => {
      const key = draftKey(currentProblem.id, language);
      setSave((prev) => ({
        ...prev,
        drafts: { ...prev.drafts, [key]: nextCode },
      }));
    },
    [currentProblem.id, language],
  );

  const toggleStar = useCallback((id: number) => {
    soundEngine.playClick();
    setSave((prev) => {
      const exists = prev.starredIds.includes(id);
      return {
        ...prev,
        starredIds: exists ? prev.starredIds.filter((x) => x !== id) : [...prev.starredIds, id],
      };
    });
  }, []);

  const handleResetTemplate = useCallback(() => {
    soundEngine.playClick();
    const key = draftKey(currentProblem.id, language);
    setSave((prev) => {
      const nextDrafts = { ...prev.drafts };
      delete nextDrafts[key];
      return { ...prev, drafts: nextDrafts };
    });
    setJudgeResult(null);
    setAiReview(null);
    setAcCoinReward(null);
    setReviewCoinReward(null);
    setLastCoachEvent('idle');
  }, [currentProblem.id, language]);

  const handleFillSolution = useCallback(() => {
    soundEngine.playClick();
    updateCode(currentProblem.solution[language]);
    setAcCoinReward(null);
  }, [currentProblem, language, updateCode]);

  const handleRunJudge = useCallback(async () => {
    if (running) return;
    if (language !== 'js') {
      soundEngine.playClick();
      setNonJsNotice(true);
      return;
    }
    const seq = ++activeSubmissionSeqRef.current;
    setReviewing(false);
    setNonJsNotice(false);
    setRunning(true);
    setAcCoinReward(null);
    soundEngine.playClick();

    try {
      const result = await runLeetCodeJS(currentProblem, currentCode);
      if (!mountedRef.current || seq !== activeSubmissionSeqRef.current) return;
      setJudgeResult(result);
      setLastCoachEvent('judge');
      setSessionAttempts((n) => n + 1);
      if (result.status === 'AC') {
        setSessionAcCount((n) => n + 1);
      }
      const firstFail = result.cases.findIndex((c) => !c.passed);
      setSelectedCaseIdx(firstFail >= 0 ? firstFail : 0);

      const prev = saveRef.current;
      const todayKey = getLocalDateKey();
      const prevRepeatCount = prev.repeatAcDate === todayKey ? (prev.repeatAcCount ?? 0) : 0;

      if (result.status === 'AC') {
        soundEngine.playSecretUnlock();
        koiRef.current?.victoryShower(0.5, 0.25, 44, true);

        const isFirstAc = !prev.solvedIds.includes(currentProblem.id);
        const isDistinctFromPrevAc = prev.lastAcProblemId !== currentProblem.id;
        let nextStreak = prev.acStreak ?? 0;
        let nextBestStreak = prev.bestAcStreak ?? 0;
        if (isFirstAc || isDistinctFromPrevAc) {
          nextStreak = nextStreak + 1;
          nextBestStreak = Math.max(nextBestStreak, nextStreak);
        }

        const rewardItems: CoinRewardItem[] = [];
        let nextRepeatDate = prev.repeatAcDate === todayKey ? todayKey : prev.repeatAcDate;
        let nextRepeatCount = prevRepeatCount;
        let nextDailyDate = prev.lastDailyAcDate;

        if (isFirstAc) {
          rewardItems.push({
            label: `首次 AC (${DIFF_META[currentProblem.difficulty].label})`,
            amount: DIFF_REWARD[currentProblem.difficulty],
          });
        } else if (prevRepeatCount < REPEAT_AC_DAILY_LIMIT) {
          nextRepeatDate = todayKey;
          nextRepeatCount = prevRepeatCount + 1;
          rewardItems.push({
            label: `复刷巩固 (${nextRepeatCount}/${REPEAT_AC_DAILY_LIMIT})`,
            amount: REPEAT_AC_COIN,
          });
        }

        if (
          nextStreak >= 2 &&
          (isFirstAc || (isDistinctFromPrevAc && prevRepeatCount < REPEAT_AC_DAILY_LIMIT))
        ) {
          const streakCoin = 4 * Math.min(nextStreak, 6);
          rewardItems.push({
            label: `✦ ${nextStreak}连胜加成`,
            amount: streakCoin,
          });
        }

        if (prev.lastDailyAcDate !== todayKey) {
          nextDailyDate = todayKey;
          rewardItems.push({
            label: '每日首 AC 打卡',
            amount: DAILY_AC_CHECKIN_COIN,
          });
        }

        const nextSave: LC100SaveData = {
          ...prev,
          solvedIds: isFirstAc ? [...prev.solvedIds, currentProblem.id] : prev.solvedIds,
          acStreak: nextStreak,
          bestAcStreak: nextBestStreak,
          lastAcProblemId: currentProblem.id,
          lastDailyAcDate: nextDailyDate,
          repeatAcDate: nextRepeatDate,
          repeatAcCount: nextRepeatCount,
        };
        saveRef.current = nextSave;
        setSave(nextSave);

        const totalEarned = rewardItems.reduce((sum, item) => sum + item.amount, 0);
        if (totalEarned > 0) {
          const updatedCoins = addTownHoneyCoins(totalEarned);
          setHoneyCoins(updatedCoins);
          setAcCoinReward({ total: totalEarned, items: rewardItems });
        }
      } else {
        soundEngine.playHurt();
        if ((prev.acStreak ?? 0) !== 0) {
          const nextSave: LC100SaveData = {
            ...prev,
            acStreak: 0,
          };
          saveRef.current = nextSave;
          setSave(nextSave);
        }
      }
    } finally {
      if (mountedRef.current && seq === activeSubmissionSeqRef.current) {
        setRunning(false);
      }
    }
  }, [running, language, currentProblem, currentCode]);

  const handleAiReview = useCallback(async () => {
    if (reviewing) return;
    const seq = ++activeSubmissionSeqRef.current;
    setRunning(false);
    soundEngine.playClick();
    setReviewing(true);
    setReviewCoinReward(null);
    try {
      const review = await reviewLeetCodeSolution(
        currentProblem,
        language,
        currentCode,
        language === 'js' ? judgeResult : null,
      );
      if (!mountedRef.current || seq !== activeSubmissionSeqRef.current) return;
      setAiReview(review);
      setLastCoachEvent('review');

      const prev = saveRef.current;
      const prevReviewed = prev.reviewedIds ?? [];
      if (!prevReviewed.includes(currentProblem.id)) {
        const nextSave: LC100SaveData = {
          ...prev,
          reviewedIds: [...prevReviewed, currentProblem.id],
        };
        saveRef.current = nextSave;
        setSave(nextSave);
        const updatedCoins = addTownHoneyCoins(AI_REVIEW_BONUS_COIN);
        setHoneyCoins(updatedCoins);
        setReviewCoinReward(AI_REVIEW_BONUS_COIN);
        soundEngine.playHeal();
      }
    } finally {
      if (mountedRef.current && seq === activeSubmissionSeqRef.current) {
        setReviewing(false);
      }
    }
  }, [reviewing, currentProblem, language, currentCode, judgeResult]);

  const handleCopySolution = useCallback(() => {
    const txt = currentProblem.solution[solutionLang];
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(txt).catch(() => {});
    }
    setCopiedSolution(true);
    soundEngine.playClick();
    if (copyResetTimerRef.current !== null) {
      window.clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = window.setTimeout(() => {
      setCopiedSolution(false);
      copyResetTimerRef.current = null;
    }, 1600);
  }, [currentProblem, solutionLang]);

  const handleEditorKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRunJudge();
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        const ta = e.currentTarget;
        const start = ta.selectionStart;
        const end = ta.selectionEnd;
        const updated = currentCode.slice(0, start) + '  ' + currentCode.slice(end);
        updateCode(updated);
        if (caretRafRef.current !== null) {
          window.cancelAnimationFrame(caretRafRef.current);
        }
        caretRafRef.current = window.requestAnimationFrame(() => {
          caretRafRef.current = null;
          if (editorRef.current) {
            editorRef.current.selectionStart = start + 2;
            editorRef.current.selectionEnd = start + 2;
          }
        });
      }
    },
    [currentCode, updateCode, handleRunJudge],
  );

  // Fullscreen-first Escape handling (respects IME composition & editable inputs)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.key !== 'Escape') return;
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
      if (isEditable(target) || isEditable(active)) {
        e.preventDefault();
        active?.blur();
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
      if (sidebarOpenMobile) {
        e.preventDefault();
        e.stopPropagation();
        setSidebarOpenMobile(false);
        soundEngine.playClick();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundEngine.playClick();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, sidebarOpenMobile]);

  if (!open) return null;

  const diffMeta = DIFF_META[currentProblem.difficulty];
  const isSolved = solvedSet.has(currentProblem.id);
  const isStarred = starredSet.has(currentProblem.id);
  const activeCase = judgeResult?.cases[selectedCaseIdx] ?? judgeResult?.cases[0] ?? null;

  const algoBoss = ALGO_BOSS_MAP[currentProblem.categoryId];
  const catStats = categorySolvedStats[currentProblem.categoryId] ?? { done: 0, total: 0 };
  const bossHp = judgeResult
    ? judgeResult.status === 'AC'
      ? 0
      : Math.max(
          0,
          Math.round((1 - judgeResult.passedCount / Math.max(1, judgeResult.totalCount)) * 100),
        )
    : isSolved
      ? 0
      : 100;
  const bossDamage = 100 - bossHp;
  const bossInstantKill = judgeResult !== null && judgeResult.status === 'AC';
  const sessionAcRatePct =
    sessionAttempts > 0 ? Math.round((sessionAcCount / sessionAttempts) * 100) : 0;

  const coachState = (() => {
    if (running) {
      return {
        text: '沙箱正在高速跑完所有测试用例，马上揭晓 Boss 战果哟～',
        cls: 'border-cyan-400/45 bg-cyan-500/12 text-cyan-100',
      };
    }
    if (reviewing) {
      return {
        text: '小福瑞正在逐行审阅你的代码风格、边界处理与复杂度～',
        cls: 'border-amber-400/45 bg-amber-500/12 text-amber-100',
      };
    }
    if (lastCoachEvent === 'review' && aiReview) {
      const bonusNote = reviewCoinReward ? `（AI 点评首领 +${reviewCoinReward} 蜜罐币已入账！）` : '';
      return aiReview.score >= 85
        ? {
            text: `代码漂亮得像教科书！AI 评分 ${aiReview.score} 分，大厂面试稳稳拿捏～✦${bonusNote}`,
            cls: 'border-amber-300/60 bg-amber-400/15 text-amber-100',
          }
        : {
            text: `AI 点评已送达（${aiReview.score} 分）！照着下方优化建议打磨一下更惊艳～${bonusNote}`,
            cls: 'border-indigo-400/50 bg-indigo-500/15 text-indigo-100',
          };
    }
    if (judgeResult) {
      if (judgeResult.status === 'AC') {
        const ms = Math.max(1, judgeResult.runtimeMs);
        return {
          text: `太强啦！${ms}ms 秒杀！算法之神降临！${acStreak >= 2 ? `★ 已达成 ${acStreak} 连胜！` : '继续向下一只 Boss 进发吧～'}`,
          cls: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100',
        };
      }
      if (judgeResult.status === 'TLE') {
        return {
          text: '超时啦！试试哈希表或双指针把 O(n²) 降到 O(n) 吧！',
          cls: 'border-amber-400/55 bg-amber-500/15 text-amber-100',
        };
      }
      if (judgeResult.status === 'RE') {
        return {
          text: `运行报错啦～检查下空指针、数组越界或者入口名 ${currentProblem.funcName} 有没有拼错哦！`,
          cls: 'border-rose-400/50 bg-rose-500/15 text-rose-100',
        };
      }
      return {
        text: `已经过了 ${judgeResult.passedCount}/${judgeResult.totalCount} 组用例啦！仔细瞅瞅边界条件或空数组～`,
        cls: 'border-rose-400/45 bg-rose-500/12 text-rose-100',
      };
    }
    if (nonJsNotice) {
      return {
        text: 'C++/Python 练习也能点「AI 代码点评」领 +2 蜜罐币奖励哦，或者切回 JS 秒跑沙箱！',
        cls: 'border-amber-400/45 bg-amber-500/12 text-amber-100',
      };
    }
    if (showHint) {
      return {
        text: '顺着算法思路提示选对数据结构，这只 Boss 的弱点马上就暴露啦～',
        cls: 'border-amber-400/45 bg-amber-500/10 text-amber-100',
      };
    }
    return {
      text: `◆ 「${algoBoss.name}」正在守关！${algoBoss.tagline}`,
      cls: 'border-cyan-400/35 bg-cyan-500/10 text-slate-200',
    };
  })();

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0c1022]">
      {/* Search + Filters */}
      <div className="space-y-1.5 border-b-2 border-[var(--px-ink)] p-2.5 [[data-px-fullscreen=true]_&]:space-y-2 [[data-px-fullscreen=true]_&]:p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="搜索 #题号 / 标题 / 专题..."
            className="w-full border-2 border-slate-700 bg-slate-900 py-1 pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none [[data-px-fullscreen=true]_&]:py-1.5"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Category Select */}
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | LeetCodeCategoryId)}
          className="w-full border-2 border-slate-700 bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-200 focus:border-cyan-400 focus:outline-none [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-1.5"
        >
          <option value="all">◆ 全部分类（15 大专题 · 100 题）</option>
          {LEETCODE_CATEGORIES.map((cat) => {
            const totalInCat = LEETCODE_HOT_100.filter((p) => p.categoryId === cat.id).length;
            const doneInCat = LEETCODE_HOT_100.filter(
              (p) => p.categoryId === cat.id && solvedSet.has(p.id),
            ).length;
            return (
              <option key={cat.id} value={cat.id}>
                ◆ {cat.name} ({doneInCat}/{totalInCat})
              </option>
            );
          })}
        </select>

        {/* Difficulty Pills */}
        <div className="grid grid-cols-4 gap-1">
          {(['all', 'easy', 'medium', 'hard'] as const).map((d) => {
            const active = diffFilter === d;
            const label = d === 'all' ? '全部' : DIFF_META[d].label;
            return (
              <button
                key={d}
                type="button"
                onClick={() => setDiffFilter(d)}
                className={`border px-1.5 py-0.5 text-[11px] font-bold transition cursor-pointer [[data-px-fullscreen=true]_&]:py-1 ${
                  active
                    ? 'border-cyan-400 bg-[#0d2a3d] text-cyan-200'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Status Pills */}
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'all', label: '全部' },
              { id: 'todo', label: '未通过' },
              { id: 'solved', label: '已通过' },
              { id: 'starred', label: '收藏' },
            ] as const
          ).map((s) => {
            const active = statusFilter === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatusFilter(s.id)}
                className={`border px-1.5 py-0.5 text-[11px] font-bold transition cursor-pointer [[data-px-fullscreen=true]_&]:py-1 ${
                  active
                    ? 'border-amber-400 bg-[#362208] text-amber-200'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] tabular-nums text-slate-400">
          <span>筛选结果：{filteredProblems.length} / 100 题</span>
          <span>收藏：{save.starredIds.length} 题</span>
        </div>
      </div>

      {/* Problem List */}
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5 space-y-1 [[data-px-fullscreen=true]_&]:p-2">
        {filteredProblems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center text-xs text-slate-500">
            <PixelUiIcon name="paw" size={16} />
            <span>没有匹配条件的题目，试着清空筛选条件吧</span>
          </div>
        ) : (
          filteredProblems.map((p) => {
            const active = p.id === currentProblem.id;
            const done = solvedSet.has(p.id);
            const star = starredSet.has(p.id);
            const dm = DIFF_META[p.difficulty];
            return (
              <div
                key={p.id}
                className={`group flex items-center gap-1.5 border-2 px-2 py-1 transition [[data-px-fullscreen=true]_&]:py-1.5 ${
                  active
                    ? 'border-cyan-400 bg-[#0d2a3d] text-white'
                    : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700 hover:bg-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectProblem(p.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                >
                  <span className="shrink-0">
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <span className="inline-block h-3.5 w-3.5 border-2 border-slate-600" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold tabular-nums text-slate-400">
                        #{p.id}
                      </span>
                      <span className="truncate text-xs font-bold">{p.title}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
                      <span className={`font-bold ${dm.textCls}`}>{dm.label}</span>
                      <span className="text-slate-500">·</span>
                      <span className="truncate text-slate-400">{p.categoryName}</span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleStar(p.id);
                  }}
                  title={star ? '取消收藏' : '收藏本题'}
                  className={`shrink-0 p-1 transition cursor-pointer ${
                    star
                      ? 'text-amber-300'
                      : 'text-slate-600 opacity-70 hover:text-amber-200 group-hover:opacity-100'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${star ? 'fill-amber-300' : ''}`} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div
      data-px-theme="arcade"
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#0b0a16]/88 p-2 sm:p-2.5 [@media(max-height:540px)]:p-1"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="力扣热题 100 · 在线刷题与自动判题工坊"
        className="px-modal relative h-[min(95dvh,760px)] max-h-[96dvh] w-full max-w-[1440px] bg-[#0b0f1e] text-slate-100"
      >
        <KoiParticleOverlay ref={koiRef} zIndexClass="z-50" />

        {/* ==================== TOP BAR (COMPACT SINGLE-LINE) ==================== */}
        <div className="px-modal-head flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3 py-1.5 sm:px-3.5 [[data-px-fullscreen=true]_&]:px-4 [[data-px-fullscreen=true]_&]:py-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpenMobile((v) => !v)}
              className="px-btn px-btn-icon shrink-0 inline-flex lg:hidden"
              title="切换题单侧栏"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)]">
              <PixelUiIcon name="keyboard" size={15} />
            </div>
            <h2
              className="min-w-0 truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-[15px]"
              title="力扣热题 100 · 在线刷题与自动判题工坊"
            >
              力扣热题 100
            </h2>
            <span className="hidden md:inline-flex shrink-0 items-center gap-1.5 border border-cyan-400/40 bg-slate-950/75 px-2 py-0.5 text-[10px] font-extrabold tabular-nums text-cyan-200 whitespace-nowrap">
              <span>
                已通 {stats.totalDone}/{stats.total}
              </span>
              <span className="hidden xl:inline text-slate-600">|</span>
              <span className="hidden xl:inline text-emerald-300">简 {stats.easyDone}/{stats.easyTotal}</span>
              <span className="hidden xl:inline text-amber-300">中 {stats.medDone}/{stats.medTotal}</span>
              <span className="hidden xl:inline text-rose-300">难 {stats.hardDone}/{stats.hardTotal}</span>
            </span>
            <span className="px-badge hidden 2xl:inline-flex [[data-px-fullscreen=true]_&]:xl:inline-flex shrink-0 items-center gap-1 text-[10px] whitespace-nowrap">
              <PixelUiIcon name="paw" size={12} />
              <span>{character.nickname || '算法挑战者'}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Session AC Accuracy Badge */}
            <span
              className="px-plate hidden lg:inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] text-emerald-200 tabular-nums"
              title={`本次打开工坊运行判题 ${sessionAttempts} 次，通过 AC ${sessionAcCount} 次（通过率 ${sessionAcRatePct}%）`}
            >
              <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-300" />
              <span>
                本次正确 {sessionAcCount}/{sessionAttempts} · {sessionAcRatePct}%
              </span>
            </span>

            {/* Geek Rank & AC Streak Pill */}
            <div
              className={`inline-flex shrink-0 items-center gap-1.5 border-2 px-2 py-0.5 text-[11px] font-black tabular-nums whitespace-nowrap ${geekRank.badgeCls}`}
              title={`极客段位：Lv.${geekRank.level} ${geekRank.title} · 历史最高 AC 连胜 ${save.bestAcStreak ?? 0} 题`}
            >
              <PixelUiIcon name={geekRank.icon} size={13} />
              <span className="hidden sm:inline">
                Lv.{geekRank.level} {geekRank.title}
              </span>
              <span className="hidden sm:inline text-white/30">|</span>
              <span className="inline-flex items-center gap-0.5 text-amber-200">
                <Flame className="h-3 w-3 text-orange-400" />
                {acStreak}连胜
              </span>
            </div>

            {/* Overall mini progress bar in fullscreen or wide displays */}
            <div className="hidden [[data-px-fullscreen=true]_&]:xl:flex shrink-0 items-center gap-2 border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5">
              <div className="px-bar h-2 w-20">
                <div
                  className="px-bar-fill bg-gradient-to-r from-emerald-400 via-cyan-400 to-amber-300 transition-all duration-300"
                  style={{ width: `${Math.round((stats.totalDone / stats.total) * 100)}%` }}
                />
              </div>
              <span className="text-[11px] font-extrabold text-cyan-200 tabular-nums">
                {Math.round((stats.totalDone / stats.total) * 100)}%
              </span>
            </div>

            <span
              className="px-plate inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-amber-200 whitespace-nowrap"
              title="首次 AC：简单 +12 / 中等 +22 / 困难 +36 蜜罐币 · 连胜 +4~24 · 每日首AC +15 · 复刷 +3 · AI点评 +2"
            >
              <PixelUiIcon name="honey" size={13} />
              <span>{honeyCoins}</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-close shrink-0"
              title="关闭 (Esc)"
              aria-label="关闭力扣热题 100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ==================== MOBILE WORKSPACE TABS (< 1024px) ==================== */}
        <div className="flex lg:hidden items-center justify-between border-b-2 border-[var(--px-ink)] bg-[#0e1326] px-3 py-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMobilePane('problem')}
              className={`px-btn text-xs ${mobilePane === 'problem' ? 'px-btn-accent' : ''}`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              题目与题解
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('editor')}
              className={`px-btn text-xs ${mobilePane === 'editor' ? 'px-btn-accent' : ''}`}
            >
              <Code2 className="h-3.5 w-3.5" />
              代码与判题
            </button>
          </div>
          <span className="text-[11px] font-bold text-slate-400 truncate max-w-[140px]">
            #{currentProblem.id} {currentProblem.title}
          </span>
        </div>

        {/* ==================== MAIN BODY ==================== */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* Desktop Left Sidebar */}
          <aside className="hidden lg:flex w-64 xl:w-[272px] [[data-px-fullscreen=true]_&]:w-72 [[data-px-fullscreen=true]_&]:xl:w-80 shrink-0 flex-col border-r-2 border-[var(--px-ink)]">
            {sidebarContent}
          </aside>

          {/* Mobile Drawer Sidebar */}
          {sidebarOpenMobile && (
            <div className="absolute inset-0 z-40 flex lg:hidden">
              <div className="flex h-full w-72 max-w-[85vw] flex-col border-r-2 border-cyan-400 bg-[#0c1022] shadow-[6px_0_0_rgba(0,0,0,0.75)]">
                <div className="flex items-center justify-between border-b-2 border-[var(--px-ink)] px-3 py-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-cyan-200">
                    <PixelUiIcon name="books" size={14} />
                    <span>热题 100 题单</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSidebarOpenMobile(false)}
                    className="px-close h-6 w-6"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="min-h-0 flex-1">{sidebarContent}</div>
              </div>
              <div
                className="flex-1 bg-black/75"
                onClick={() => setSidebarOpenMobile(false)}
              />
            </div>
          )}

          {/* Right Split Workspace */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Compact Algorithm Topic Boss HP Bar + Furry Code Coach Strip */}
            <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[#111936] px-2.5 py-1.5 space-y-1 [[data-px-fullscreen=true]_&]:px-4 [[data-px-fullscreen=true]_&]:py-2 [[data-px-fullscreen=true]_&]:space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-6 w-6 [[data-px-fullscreen=true]_&]:h-7 [[data-px-fullscreen=true]_&]:w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-slate-950">
                    <PixelUiIcon name={algoBoss.icon} size={15} />
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    <span className="text-xs sm:text-sm font-black text-white truncate">
                      {algoBoss.name}
                    </span>
                    <span
                      className={`border px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${algoBoss.badgeCls}`}
                    >
                      {currentProblem.categoryName} {catStats.done}/{catStats.total}
                    </span>
                    {judgeResult !== null ? (
                      bossInstantKill ? (
                        <span className="inline-flex items-center gap-1 border border-amber-300 bg-[#362208] px-2 py-0.5 text-[10px] font-black text-amber-200 animate-pulse">
                          <PixelUiIcon name="sparkle" size={11} />
                          <span>AC 秒杀 Boss！</span>
                        </span>
                      ) : bossDamage > 0 ? (
                        <span className="inline-flex items-center gap-1 border border-sky-400 bg-[#0d2438] px-2 py-0.5 text-[10px] font-black tabular-nums text-sky-200">
                          <PixelUiIcon name="sword" size={11} />
                          <span>造成 {bossDamage} 伤害！</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 border border-rose-400 bg-[#361119] px-2 py-0.5 text-[10px] font-bold text-rose-200">
                          <PixelUiIcon name="shield" size={11} />
                          <span>Boss 护盾完好</span>
                        </span>
                      )
                    ) : isSolved ? (
                      <span className="inline-flex items-center gap-1 border border-emerald-400/60 bg-emerald-950 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                        <Swords className="h-2.5 w-2.5" /> 本题已讨伐
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Boss HP Bar */}
                <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[195px] [[data-px-fullscreen=true]_&]:sm:min-w-[240px]">
                  <span className="text-[10px] font-black uppercase tracking-wider text-rose-300 shrink-0">
                    BOSS HP
                  </span>
                  <div className="px-bar relative h-2.5 flex-1">
                    <div
                      className={`px-bar-fill bg-gradient-to-r transition-all duration-500 ${
                        bossHp === 0
                          ? 'from-amber-300 via-yellow-300 to-emerald-300'
                          : algoBoss.barGradient
                      }`}
                      style={{ width: `${bossHp}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] font-black tabular-nums text-cyan-200 shrink-0 w-[48px] text-right">
                    {bossHp}/100
                  </span>
                </div>
              </div>

              {/* Encouraging Furry Code Coach Bubble */}
              <div
                className={`flex items-center gap-2 border-2 px-2 py-0.5 text-[11px] font-semibold transition-colors [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-1 ${coachState.cls}`}
              >
                <span className="inline-flex shrink-0 items-center gap-1 border border-[var(--px-ink)] bg-slate-950 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                  <PixelUiIcon name="paw" size={11} />
                  <span>陪学小福瑞</span>
                </span>
                <span className="truncate">{coachState.text}</span>
              </div>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* ---------- LEFT PANE: Problem Statement + Hint + 3-Lang Solution ---------- */}
            <section
              className={`${
                mobilePane === 'problem' ? 'flex' : 'hidden'
              } lg:flex lg:col-span-5 min-h-0 flex-col border-r-2 border-[var(--px-ink)] bg-[#0e1326]`}
            >
              {/* Problem Sub-header */}
              <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] px-3 py-1.5 [[data-px-fullscreen=true]_&]:px-4 [[data-px-fullscreen=true]_&]:py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-black tabular-nums text-cyan-300">
                      #{currentProblem.id}
                    </span>
                    <h3 className="text-sm sm:text-base font-black text-white truncate">
                      {currentProblem.title}
                    </h3>
                    {isSolved && (
                      <span className="inline-flex items-center gap-0.5 border border-emerald-400/60 bg-emerald-950 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> 已 AC
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 flex-wrap text-[11px]">
                    <span className="text-slate-400 font-medium">{currentProblem.enTitle}</span>
                    <span className={`border px-1.5 py-0.2 text-[10px] font-bold ${diffMeta.badgeCls}`}>
                      {diffMeta.label}
                    </span>
                    <span className="border border-indigo-400/50 bg-indigo-950 px-1.5 py-0.2 text-[10px] font-bold text-indigo-200">
                      {currentProblem.categoryName}
                    </span>
                    <span className="inline-flex items-center gap-0.5 border border-amber-400/50 bg-[#2b1a08] px-1.5 py-0.2 text-[10px] font-bold tabular-nums text-amber-200">
                      {isSolved ? (
                        '✓ 已领赏金'
                      ) : (
                        <>
                          <span>首通 +{DIFF_REWARD[currentProblem.difficulty]}</span>
                          <PixelUiIcon name="honey" size={11} />
                        </>
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleStar(currentProblem.id)}
                    className={`border-2 p-1.5 transition cursor-pointer ${
                      isStarred
                        ? 'border-amber-400 bg-[#362208] text-amber-300'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-amber-200'
                    }`}
                    title={isStarred ? '取消收藏' : '收藏题目'}
                  >
                    <Star className={`h-3.5 w-3.5 ${isStarred ? 'fill-amber-300' : ''}`} />
                  </button>
                  <button
                    type="button"
                    disabled={currentIdxInFiltered <= 0}
                    onClick={() => {
                      if (currentIdxInFiltered > 0) {
                        selectProblem(filteredProblems[currentIdxInFiltered - 1].id);
                      }
                    }}
                    className="border-2 border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-slate-500 disabled:opacity-35 cursor-pointer"
                    title="上一题"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      currentIdxInFiltered < 0 ||
                      currentIdxInFiltered >= filteredProblems.length - 1
                    }
                    onClick={() => {
                      if (
                        currentIdxInFiltered >= 0 &&
                        currentIdxInFiltered < filteredProblems.length - 1
                      ) {
                        selectProblem(filteredProblems[currentIdxInFiltered + 1].id);
                      }
                    }}
                    className="border-2 border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-slate-500 disabled:opacity-35 cursor-pointer"
                    title="下一题"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Problem Content */}
              <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-2.5 [[data-px-fullscreen=true]_&]:p-4 [[data-px-fullscreen=true]_&]:space-y-4">
                {/* Statement */}
                <div className="border-2 border-slate-800 bg-slate-900 p-2.5 [[data-px-fullscreen=true]_&]:p-3.5">
                  <div className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-cyan-300">
                    <PixelUiIcon name="notes" size={13} />
                    <span>题目描述</span>
                  </div>
                  <p className="whitespace-pre-line text-xs sm:text-[13px] leading-relaxed text-slate-200 [[data-px-fullscreen=true]_&]:text-sm">
                    {currentProblem.statement}
                  </p>
                </div>

                {/* Examples */}
                <div className="space-y-1.5 [[data-px-fullscreen=true]_&]:space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    <PixelUiIcon name="star" size={12} />
                    <span>示例 ({currentProblem.examples.length})</span>
                  </div>
                  {currentProblem.examples.map((ex, idx) => (
                    <div
                      key={idx}
                      className="border-2 border-slate-800 bg-slate-950 p-2.5 font-mono text-xs space-y-1 [[data-px-fullscreen=true]_&]:p-3"
                    >
                      <div className="text-[10px] font-sans font-bold text-slate-400">
                        示例 {idx + 1}
                      </div>
                      <div className="text-slate-200 break-all">
                        <span className="font-bold text-sky-300">输入：</span>
                        {ex.input}
                      </div>
                      <div className="text-emerald-300 break-all">
                        <span className="font-bold text-emerald-400">输出：</span>
                        {ex.output}
                      </div>
                      {ex.explanation && (
                        <div className="font-sans text-[11px] text-slate-400 pt-0.5">
                          <span className="font-bold text-slate-300">解释：</span>
                          {ex.explanation}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Collapsible Hint */}
                <div className="border-2 border-amber-400/50 bg-[#24170a] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setShowHint((v) => !v);
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-extrabold text-amber-200 hover:bg-[#30200d] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Lightbulb className="h-3.5 w-3.5 text-amber-300" />
                      算法思路提示（卡壳时点开）
                    </span>
                    {showHint ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                  {showHint && (
                    <div className="border-t border-amber-400/30 px-3.5 py-2.5 text-xs leading-relaxed text-amber-100/90">
                      {currentProblem.hint}
                    </div>
                  )}
                </div>

                {/* Collapsible 3-Language Official Solution */}
                <div className="border-2 border-indigo-400/50 bg-[#14122e] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setShowSolution((v) => !v);
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-extrabold text-indigo-200 hover:bg-[#1d1942] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5 text-indigo-300" />
                      三语言官方题解 (JS / C++ / Python)
                    </span>
                    {showSolution ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                  {showSolution && (
                    <div className="border-t border-indigo-400/30 p-3.5 space-y-2.5">
                      <p className="text-xs leading-relaxed text-slate-200">
                        <strong className="text-indigo-300">核心思路：</strong>
                        {currentProblem.solution.approach}
                      </p>
                      <div className="inline-flex items-center gap-1 border border-cyan-400/50 bg-cyan-950 px-2 py-0.5 text-[11px] font-bold text-cyan-200">
                        <PixelUiIcon name="clock" size={12} />
                        <span>{currentProblem.solution.complexity}</span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1">
                          {(['js', 'cpp', 'py'] as const).map((lang) => (
                            <button
                              key={lang}
                              type="button"
                              onClick={() => setSolutionLang(lang)}
                              className={`border px-2 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                                solutionLang === lang
                                  ? 'border-indigo-300 bg-indigo-900 text-white'
                                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {lang === 'js' ? 'JavaScript' : lang === 'cpp' ? 'C++' : 'Python'}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={handleCopySolution}
                          className="inline-flex items-center gap-1 border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-slate-300 hover:border-indigo-400 hover:text-white cursor-pointer"
                        >
                          {copiedSolution ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" /> 已复制
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> 复制代码
                            </>
                          )}
                        </button>
                      </div>

                      <pre className="max-h-56 overflow-auto border-2 border-slate-800 bg-[#080c17] p-2.5 font-mono text-[11px] leading-relaxed text-slate-200 [[data-px-fullscreen=true]_&]:max-h-96 [[data-px-fullscreen=true]_&]:p-3">
                        <code>{currentProblem.solution[solutionLang]}</code>
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* ---------- RIGHT PANE: Code Editor + Judge Results + AI Code Review ---------- */}
            <section
              className={`${
                mobilePane === 'editor' ? 'flex' : 'hidden'
              } lg:flex lg:col-span-7 min-h-0 flex-col bg-[#090d1a]`}
            >
              {/* Editor Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b-2 border-[var(--px-ink)] bg-[#0d1224] px-2.5 py-1.5 [[data-px-fullscreen=true]_&]:gap-2 [[data-px-fullscreen=true]_&]:px-3.5 [[data-px-fullscreen=true]_&]:py-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <select
                    value={language}
                    onChange={(e) => {
                      const next = e.target.value as CodeLanguage;
                      setLanguage(next);
                      setSolutionLang(next);
                      setNonJsNotice(false);
                    }}
                    className="border-2 border-cyan-400/60 bg-slate-900 px-2.5 py-1 text-xs font-extrabold text-cyan-200 focus:border-cyan-300 focus:outline-none"
                  >
                    {LANG_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleResetTemplate}
                    className="px-btn text-xs"
                    title="重置为初始函数模板"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">重置模板</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleFillSolution}
                    className="px-btn text-xs"
                    title="快速填入当前语言官方参考题解，便于学习或自测"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>填入参考题解</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={reviewing}
                    onClick={handleAiReview}
                    className="px-btn text-xs disabled:opacity-50"
                    title={
                      hasConfiguredAiKey()
                        ? '已检测到共享 AI Key，将调用大模型深度点评'
                        : '离线本地启发式点评（在吉米多维奇中配置 Key 后自动升级为大模型）'
                    }
                  >
                    <Bot className="h-3.5 w-3.5" />
                    <span>{reviewing ? '点评中...' : 'AI 代码点评'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={running}
                    onClick={handleRunJudge}
                    className="px-btn px-btn-accent text-xs disabled:opacity-50"
                    title="在独立 Web Worker 沙箱中运行全部测试用例 (Ctrl+Enter)"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{running ? '判题中...' : '运行判题'}</span>
                    <span className="hidden xl:inline bg-slate-950/20 px-1 text-[10px]">
                      Ctrl+↵
                    </span>
                  </button>
                </div>
              </div>

              {/* Code Textarea */}
              <div className="relative flex min-h-[140px] [@media(max-height:540px)]:min-h-[100px] [[data-px-fullscreen=true]_&]:min-h-[260px] flex-1 flex-col overflow-hidden">
                <textarea
                  ref={editorRef}
                  value={currentCode}
                  onChange={(e) => updateCode(e.target.value)}
                  onKeyDown={handleEditorKeyDown}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  className="h-full w-full flex-1 resize-none bg-[#070a14] p-3 [@media(max-height:540px)]:p-2 [[data-px-fullscreen=true]_&]:p-4 [[data-px-fullscreen=true]_&]:text-sm font-mono text-xs sm:text-[13px] leading-relaxed text-emerald-100 placeholder:text-slate-600 focus:outline-none"
                  placeholder="// 在此编写你的算法实现，支持 Tab 2 空格缩进、Ctrl+Enter 一键判题..."
                />
                <div className="flex items-center justify-between border-t border-slate-800/80 bg-[#0b0f1f] px-3 py-1 text-[10px] tabular-nums text-slate-400">
                  <span>
                    函数/类入口：<code className="text-cyan-300">{currentProblem.funcName}</code> ·
                    测试用例数：<strong className="text-slate-200">{currentProblem.testCases.length}</strong>
                  </span>
                  <span>Tab = 2空格 · 沙箱限时 2000ms</span>
                </div>
              </div>

              {/* Bottom Panel: Non-JS notice / Judge Result / AI Review */}
              <div className="max-h-[44%] min-h-[130px] [@media(max-height:540px)]:min-h-[105px] [[data-px-fullscreen=true]_&]:max-h-[48%] [[data-px-fullscreen=true]_&]:min-h-[190px] overflow-y-auto border-t-2 border-[var(--px-ink)] bg-[#0c1021] p-2.5 [@media(max-height:540px)]:p-2 [[data-px-fullscreen=true]_&]:p-3.5 space-y-2">
                {nonJsNotice && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-amber-400/60 bg-[#2b1a08] px-3 py-2 text-xs text-amber-100">
                    <span className="inline-flex items-center gap-1.5 flex-wrap">
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>
                        浏览器纯前端沙箱原生执行 <strong>JavaScript</strong> 自动判题；当前为{' '}
                        <strong>{language === 'cpp' ? 'C++' : 'Python'}</strong> 练习模式，可点右上角{' '}
                        <strong>「AI 代码点评」</strong> 获得即时批改，或切换 JS 运行实测！
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setLanguage('js');
                        setNonJsNotice(false);
                      }}
                      className="px-btn px-btn-accent px-2.5 py-1 text-[11px]"
                    >
                      切回 JS 判题
                    </button>
                  </div>
                )}

                {/* Judge Result Panel */}
                {judgeResult ? (
                  <div className="space-y-2">
                    {/* Verdict Header */}
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 border-2 px-3 py-2 ${
                        judgeResult.status === 'AC'
                          ? 'border-emerald-400 bg-[#0d2b22] text-emerald-200'
                          : judgeResult.status === 'TLE'
                            ? 'border-amber-400 bg-[#2b1a08] text-amber-200'
                            : 'border-rose-400 bg-[#361119] text-rose-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        {judgeResult.status === 'AC' ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                        ) : (
                          <XCircle className="h-4 w-4 text-rose-300" />
                        )}
                        <span className="text-xs sm:text-sm font-black">
                          {judgeResult.status === 'AC'
                            ? 'Accepted · 全部通过！'
                            : judgeResult.status === 'WA'
                              ? 'Wrong Answer · 解答错误'
                              : judgeResult.status === 'TLE'
                                ? 'Time Limit Exceeded · 执行超时'
                                : 'Runtime Error · 运行时错误'}
                        </span>
                        <span className="bg-slate-950/60 px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
                          {judgeResult.passedCount} / {judgeResult.totalCount} 用例通过
                        </span>
                        <span className="inline-flex items-center gap-1 bg-slate-950/60 px-1.5 py-0.5 text-[11px] font-mono tabular-nums">
                          <PixelUiIcon name="clock" size={12} />
                          <span>{judgeResult.runtimeMs} ms</span>
                        </span>
                      </div>

                      {acCoinReward !== null && acCoinReward.total > 0 && (
                        <div className="w-full mt-1 border-2 border-amber-300 bg-[#362208] px-3 py-1.5 text-amber-100 tabular-nums">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-100">
                              <Trophy className="h-3.5 w-3.5 text-amber-300 animate-bounce" />
                              <span className="inline-flex items-center gap-1">
                                +{acCoinReward.total} <PixelUiIcon name="honey" size={13} /> 已存入全镇钱包！
                              </span>
                            </span>
                            <span className="px-plate inline-flex items-center gap-1 text-[10px] text-amber-200">
                              <span>全镇余额：{honeyCoins}</span>
                              <PixelUiIcon name="honey" size={11} />
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {acCoinReward.items.map((item, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 border border-amber-300/60 bg-slate-950 px-2 py-0.5 text-[10px] font-extrabold text-amber-200"
                              >
                                <span>{item.label}</span>
                                <span className="inline-flex items-center gap-0.5 text-yellow-300">
                                  +{item.amount}
                                  <PixelUiIcon name="honey" size={11} />
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Case Selector Tabs */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {judgeResult.cases.map((c, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedCaseIdx(idx)}
                          className={`inline-flex items-center gap-1 border-2 px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                            selectedCaseIdx === idx
                              ? c.passed
                                ? 'border-emerald-400 bg-[#0d2b22] text-emerald-200'
                                : 'border-rose-400 bg-[#361119] text-rose-200'
                              : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full px-keep-circle ${
                              c.passed ? 'bg-emerald-400' : 'bg-rose-400'
                            }`}
                          />
                          <span className="tabular-nums">用例 {idx + 1}</span>
                        </button>
                      ))}
                    </div>

                    {/* Active Case Detail */}
                    {activeCase && (
                      <div className="border-2 border-slate-800 bg-[#070b15] p-3 font-mono text-[11px] space-y-2">
                        <div>
                          <div className="font-sans text-[10px] font-bold text-slate-400 mb-0.5">
                            输入 (Input)
                          </div>
                          <div className="border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-slate-200 break-all">
                            {activeCase.input}
                          </div>
                        </div>

                        {activeCase.error ? (
                          <div>
                            <div className="font-sans text-[10px] font-bold text-rose-400 mb-0.5">
                              错误信息 (Error)
                            </div>
                            <div className="border border-rose-500/50 bg-rose-950 px-2.5 py-1.5 text-rose-200 break-all whitespace-pre-wrap">
                              {activeCase.error}
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <div className="font-sans text-[10px] font-bold text-emerald-400 mb-0.5">
                                期望输出 (Expected)
                              </div>
                              <div className="border border-emerald-500/40 bg-emerald-950/60 px-2.5 py-1.5 text-emerald-200 break-all">
                                {activeCase.expected}
                              </div>
                            </div>
                            <div>
                              <div
                                className={`font-sans text-[10px] font-bold mb-0.5 ${
                                  activeCase.passed ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                你的输出 (Actual)
                              </div>
                              <div
                                className={`border px-2.5 py-1.5 break-all ${
                                  activeCase.passed
                                    ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200'
                                    : 'border-rose-500/50 bg-rose-950/70 text-rose-200'
                                }`}
                              >
                                {activeCase.actual}
                              </div>
                            </div>
                          </div>
                        )}

                        {activeCase.stdout && (
                          <div>
                            <div className="font-sans text-[10px] font-bold text-cyan-400 mb-0.5 flex items-center gap-1">
                              <Terminal className="h-3 w-3" /> 控制台输出 (console.log)
                            </div>
                            <pre className="border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-cyan-200 whitespace-pre-wrap break-all">
                              {activeCase.stdout}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-800 bg-slate-950 py-4 text-center [[data-px-fullscreen=true]_&]:py-7">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300">
                      <PixelUiIcon name="play" size={13} />
                      <span>
                        写好代码后点击「运行判题」或按{' '}
                        <kbd className="border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                          Ctrl + Enter
                        </kbd>
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      全部测试在独立 Web Worker 沙箱内运行（支持 console.log 调试与 2000ms 死循环保护）
                    </p>
                  </div>
                )}

                {/* AI Code Review Panel */}
                {aiReview && (
                  <div className="border-2 border-amber-400/65 bg-[#1b1526] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Bot className="h-4 w-4 text-amber-300" />
                        <span className="text-xs font-black text-amber-200">
                          {aiReview.mode === 'ai' ? 'AI 大模型深度代码评审' : '本地智能代码点评'}
                        </span>
                        <span className="border border-amber-300 bg-[#362208] px-2 py-0.5 text-[11px] font-black tabular-nums text-amber-200">
                          综合评分 {aiReview.score} / 100
                        </span>
                        {reviewCoinReward !== null && reviewCoinReward > 0 && (
                          <span className="inline-flex items-center gap-1 border border-amber-300 bg-[#362208] px-2 py-0.5 text-[10px] font-black tabular-nums text-amber-100">
                            <Sparkles className="h-3 w-3 text-amber-300" />
                            <span>AI 点评奖励 +{reviewCoinReward}</span>
                            <PixelUiIcon name="honey" size={11} />
                            <span>已存入全镇钱包！</span>
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setAiReview(null)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <p className="text-xs text-slate-200 leading-relaxed">{aiReview.summary}</p>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-200">
                      <PixelUiIcon name="clock" size={12} />
                      <span>复杂度评估：{aiReview.complexity}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div className="border border-emerald-500/40 bg-emerald-950/45 p-2 space-y-1">
                        <div className="inline-flex items-center gap-1 font-bold text-emerald-300">
                          <PixelUiIcon name="sparkle" size={12} />
                          <span>亮点</span>
                        </div>
                        {aiReview.strengths.map((s, i) => (
                          <div key={i} className="text-slate-200">
                            • {s}
                          </div>
                        ))}
                      </div>
                      <div className="border border-amber-500/40 bg-amber-950/45 p-2 space-y-1">
                        <div className="inline-flex items-center gap-1 font-bold text-amber-300">
                          <PixelUiIcon name="settings" size={12} />
                          <span>建议</span>
                        </div>
                        {aiReview.suggestions.map((s, i) => (
                          <div key={i} className="text-slate-200">
                            • {s}
                          </div>
                        ))}
                      </div>
                    </div>

                    {aiReview.note && (
                      <div className="text-[10px] text-slate-400">{aiReview.note}</div>
                    )}
                  </div>
                )}
              </div>
            </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
