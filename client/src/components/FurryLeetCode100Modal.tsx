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
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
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
  dailySolvedDate?: string;
  dailySolvedProblemIds?: number[];
  reviewedIds?: number[];
  assistedProblemIds?: number[];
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
}

type StatusFilter = 'all' | 'todo' | 'solved' | 'starred';
type MobilePane = 'problem' | 'editor';

const STORAGE_KEY = 'dongdong_lc100_save_v1';

const LC_MAXIMIZE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';

const LC_MINIMIZE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';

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
    tagline: '用 O(1) 哈希映射快速锁定目标位置。',
  },
  'two-pointers': {
    name: '双指针剑客',
    icon: 'sword',
    tagline: '左右指针相向收缩，在线性时间内收束解空间。',
  },
  'sliding-window': {
    name: '滑窗迷宫兽',
    icon: 'compass',
    tagline: '精准维护窗口扩张与收缩，将复杂度压到 O(n)。',
  },
  substring: {
    name: '前缀和切片魔',
    icon: 'notes',
    tagline: '前缀和配单调队列，高效切分连续子串区间。',
  },
  array: {
    name: '区间吞噬泰坦',
    icon: 'shield',
    tagline: '结合区间排序合并与原地标记，稳妥处理数组边界。',
  },
  matrix: {
    name: '螺旋矩阵魔方',
    icon: 'cube3d',
    tagline: '严控四条边界与原地转置，有序拆解矩阵结构。',
  },
  'linked-list': {
    name: '链表蛇妖',
    icon: 'dungeon',
    tagline: '善用哑节点与快慢指针，避免断链与环路陷阱。',
  },
  'binary-tree': {
    name: '二叉树树精',
    icon: 'spring',
    tagline: '以前中后序递归与层序 BFS 梳理树形子问题。',
  },
  graph: {
    name: '图论暗影蛛',
    icon: 'map',
    tagline: '借助 DFS 染色与拓扑入度厘清图的依赖关系。',
  },
  backtracking: {
    name: '回溯九尾狐',
    icon: 'paw',
    tagline: '清晰记录路径选择、撤销与剪枝，避免重复分支。',
  },
  'binary-search': {
    name: '二分狙击手',
    icon: 'bow',
    tagline: '明确开闭区间不变量，在 O(log n) 内收敛答案。',
  },
  stack: {
    name: '单调栈魔像',
    icon: 'hall',
    tagline: '利用栈顶单调性，一次遍历求解最近极值。',
  },
  heap: {
    name: '对顶堆狮鹫',
    icon: 'crown',
    tagline: '使用优先队列动态维护 Top-K 与中位数。',
  },
  'greedy-dp': {
    name: '动态规划终焉龙',
    icon: 'skull',
    tagline: '先定义清晰的状态与转移方程，再优化空间开销。',
  },
  'multi-dp-trick': {
    name: '位运算虚空领主',
    icon: 'wand',
    tagline: '结合二维 DP 与异或位运算，拆解多维状态难题。',
  },
};

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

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
} {
  const totalDone = easyDone + medDone + hardDone;
  const xp = easyDone * 12 + medDone * 24 + hardDone * 40;
  const level = Math.max(1, Math.floor(xp / 45) + 1);
  if (totalDone >= 65) {
    return {
      level,
      title: '红名战神',
      icon: 'crown',
    };
  }
  if (totalDone >= 30) {
    return {
      level,
      title: '刷题达人',
      icon: 'sparkle',
    };
  }
  if (totalDone >= 10) {
    return {
      level,
      title: '算法学徒',
      icon: 'settings',
    };
  }
  return {
    level,
    title: '编程萌新',
    icon: 'star',
  };
}

const DIFF_META: Record<
  LeetCodeDifficulty,
  { label: string; badgeCls: string; textCls: string }
> = {
  easy: {
    label: '简单',
    badgeCls: 'border-[#c4dfd1] bg-[#e6f2ec] text-[#175440]',
    textCls: 'text-[#1e6b52]',
  },
  medium: {
    label: '中等',
    badgeCls: 'border-[#e0cba3] bg-[#f6ebd4] text-[#6e450d]',
    textCls: 'text-[#8c5a14]',
  },
  hard: {
    label: '困难',
    badgeCls: 'border-[#e5b8b6] bg-[#fbeceb] text-[#8f2d2d]',
    textCls: 'text-[#b83b3b]',
  },
};

const LANG_OPTIONS: ReadonlyArray<{ id: CodeLanguage; label: string; shortLabel: string }> = [
  { id: 'js', label: 'JavaScript (在线判题)', shortLabel: 'JS · 判题' },
  { id: 'cpp', label: 'C++ (参考练习)', shortLabel: 'C++' },
  { id: 'py', label: 'Python (参考练习)', shortLabel: 'Python' },
];

const VALID_LC_IDS = new Set<number>(LEETCODE_HOT_100.map((p) => p.id));
const DANGEROUS_DRAFT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeAssistedProblemIds(val: unknown): number[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const item of val) {
    let id: number | null = null;
    if (typeof item === 'number' && Number.isInteger(item)) {
      id = item;
    } else if (typeof item === 'string' && /^\d+$/.test(item.trim())) {
      id = Number.parseInt(item.trim(), 10);
    }
    if (id !== null && VALID_LC_IDS.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function normalizeCodeForComparison(code: string, language: CodeLanguage): string {
  if (!code) return '';
  let stripped = '';
  let i = 0;
  const len = code.length;
  let quote: string | null = null;
  const isCStyle = language === 'js' || language === 'cpp';
  const isPython = language === 'py';
  while (i < len) {
    const ch = code[i];
    const next = i + 1 < len ? code[i + 1] : '';
    if (quote !== null) {
      stripped += ch;
      if (ch === '\\' && i + 1 < len) {
        stripped += next;
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }
    if (ch === "'" || ch === '"' || (language === 'js' && ch === '`')) {
      quote = ch;
      stripped += ch;
      i += 1;
      continue;
    }
    if (isCStyle && ch === '/' && next === '/') {
      i += 2;
      while (i < len && code[i] !== '\n') i += 1;
      continue;
    }
    if (isCStyle && ch === '/' && next === '*') {
      i += 2;
      while (i + 1 < len && !(code[i] === '*' && code[i + 1] === '/')) i += 1;
      i = i + 1 < len ? i + 2 : len;
      stripped += ' ';
      continue;
    }
    if (isPython && ch === '#') {
      i += 1;
      while (i < len && code[i] !== '\n') i += 1;
      continue;
    }
    stripped += ch;
    i += 1;
  }
  return stripped.replace(/\r\n?/g, '\n').replace(/\s+/g, ' ').trim();
}

function loadSave(): LC100SaveData {
  const empty: LC100SaveData = {
    solvedIds: [],
    starredIds: [],
    drafts: {},
    acStreak: 0,
    bestAcStreak: 0,
    repeatAcCount: 0,
    dailySolvedProblemIds: [],
    reviewedIds: [],
    assistedProblemIds: [],
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return empty;
    const obj = parsed as Partial<Record<keyof LC100SaveData, unknown>>;

    const clampNonNegInt = (v: unknown): number =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;

    const sanitizeIdList = (val: unknown): number[] => {
      if (!Array.isArray(val)) return [];
      const seen = new Set<number>();
      const out: number[] = [];
      for (const item of val) {
        if (
          typeof item === 'number' &&
          Number.isInteger(item) &&
          VALID_LC_IDS.has(item) &&
          !seen.has(item)
        ) {
          seen.add(item);
          out.push(item);
        }
      }
      return out;
    };

    const cleanDrafts: Record<string, string> = {};
    if (obj.drafts && typeof obj.drafts === 'object' && !Array.isArray(obj.drafts)) {
      const rawDrafts = obj.drafts as Record<string, unknown>;
      for (const key of Object.keys(rawDrafts)) {
        if (DANGEROUS_DRAFT_KEYS.has(key) || !Object.prototype.hasOwnProperty.call(rawDrafts, key)) {
          continue;
        }
        const val = rawDrafts[key];
        if (typeof val === 'string') {
          cleanDrafts[key] = val;
        }
      }
    }

    const acStreak = clampNonNegInt(obj.acStreak);
    const bestAcStreak = Math.max(acStreak, clampNonNegInt(obj.bestAcStreak));

    return {
      solvedIds: sanitizeIdList(obj.solvedIds),
      starredIds: sanitizeIdList(obj.starredIds),
      drafts: cleanDrafts,
      lastProblemId:
        typeof obj.lastProblemId === 'number' &&
        Number.isInteger(obj.lastProblemId) &&
        VALID_LC_IDS.has(obj.lastProblemId)
          ? obj.lastProblemId
          : undefined,
      acStreak,
      bestAcStreak,
      lastAcProblemId:
        typeof obj.lastAcProblemId === 'number' &&
        Number.isInteger(obj.lastAcProblemId) &&
        VALID_LC_IDS.has(obj.lastAcProblemId)
          ? obj.lastAcProblemId
          : undefined,
      lastDailyAcDate: sanitizeDateKey(obj.lastDailyAcDate) || undefined,
      repeatAcDate: sanitizeDateKey(obj.repeatAcDate) || undefined,
      repeatAcCount: clampNonNegInt(obj.repeatAcCount),
      dailySolvedDate: sanitizeDateKey(obj.dailySolvedDate) || undefined,
      dailySolvedProblemIds: sanitizeIdList(obj.dailySolvedProblemIds),
      reviewedIds: sanitizeIdList(obj.reviewedIds),
      assistedProblemIds: sanitizeAssistedProblemIds(obj.assistedProblemIds),
    };
  } catch {
    return empty;
  }
}

function persistSave(data: LC100SaveData): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    const sanitized: LC100SaveData = {
      ...data,
      assistedProblemIds: sanitizeAssistedProblemIds(data.assistedProblemIds),
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    return true;
  } catch {
    return false;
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
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Judge & AI Review state
  const [running, setRunning] = useState(false);
  const [judgeResult, setJudgeResult] = useState<JudgeResult | null>(null);
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const [acCoinReward, setAcCoinReward] = useState<CoinRewardBreakdown | null>(null);
  const [assistedAcNotice, setAssistedAcNotice] = useState<string | null>(null);
  const [reviewCoinReward, setReviewCoinReward] = useState<number | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [lastCoachEvent, setLastCoachEvent] = useState<'idle' | 'judge' | 'review'>('idle');
  const [nonJsNotice, setNonJsNotice] = useState(false);

  const [reviewing, setReviewing] = useState(false);
  const [aiReview, setAiReview] = useState<AiCodeReviewResult | null>(null);
  const [sessionAttempts, setSessionAttempts] = useState(0);
  const [sessionAcCount, setSessionAcCount] = useState(0);

  const saveRef = useRef(save);
  saveRef.current = save;
  const lastPersistedSaveRef = useRef<LC100SaveData>(save);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const copyResetTimerRef = useRef<number | null>(null);
  const caretRafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const openRef = useRef(open);
  openRef.current = open;
  const copySeqRef = useRef(0);
  const judgeSeqRef = useRef(0);
  const reviewSeqRef = useRef(0);
  const judgeAbortRef = useRef<AbortController | null>(null);
  const reviewAbortRef = useRef<AbortController | null>(null);
  const runningRef = useRef(false);
  const reviewingRef = useRef(false);

  const resetCopyAndCaret = useCallback(() => {
    copySeqRef.current += 1;
    if (copyResetTimerRef.current !== null) {
      window.clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = null;
    }
    if (caretRafRef.current !== null) {
      window.cancelAnimationFrame(caretRafRef.current);
      caretRafRef.current = null;
    }
    setCopiedSolution(false);
  }, []);

  const abortJudge = useCallback(() => {
    if (judgeAbortRef.current) {
      judgeAbortRef.current.abort();
      judgeAbortRef.current = null;
    }
  }, []);

  const abortReview = useCallback(() => {
    if (reviewAbortRef.current) {
      reviewAbortRef.current.abort();
      reviewAbortRef.current = null;
    }
  }, []);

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

  // Sync coins, reload latest localStorage save & reset session stats when opened;
  // abort and invalidate in-flight async submissions on close
  useEffect(() => {
    openRef.current = open;
    if (open) {
      const loaded = loadSave();
      saveRef.current = loaded;
      lastPersistedSaveRef.current = loaded;
      setSave(loaded);
      setSelectedId(loaded.lastProblemId ?? LEETCODE_HOT_100[0].id);
      setShowHint(false);
      setShowSolution(false);
      setHoneyCoins(getTownHoneyCoins());
      setJudgeResult(null);
      setSelectedCaseIdx(0);
      setAcCoinReward(null);
      setAssistedAcNotice(null);
      setAiReview(null);
      setReviewCoinReward(null);
      setNonJsNotice(false);
      setLastCoachEvent('idle');
      setStorageError(null);
      setSessionAttempts(0);
      setSessionAcCount(0);
      setSidebarOpenMobile(false);
      setIsFullscreen(modalRef.current?.getAttribute('data-px-fullscreen') === 'true');
      const onCoinsChanged = () => setHoneyCoins(getTownHoneyCoins());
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
          lastPersistedSaveRef.current = reloaded;
          setSave(reloaded);
        }
        if (
          ev.key === null ||
          ev.key === 'dongdong_lying_flat_v1' ||
          ev.key === 'dongdong_town_meta_v1' ||
          ev.key === 'dongdong_town_honey_coins_v1' ||
          ev.key === 'furry_town_active_slot_v1'
        ) {
          setHoneyCoins(getTownHoneyCoins());
        }
      };
      const onSaveSlotChanged = () => {
        abortJudge();
        abortReview();
        judgeSeqRef.current += 1;
        reviewSeqRef.current += 1;
        resetCopyAndCaret();
        runningRef.current = false;
        reviewingRef.current = false;
        setRunning(false);
        setReviewing(false);
        const reloaded = loadSave();
        saveRef.current = reloaded;
        lastPersistedSaveRef.current = reloaded;
        setSave(reloaded);
        setSelectedId(reloaded.lastProblemId ?? LEETCODE_HOT_100[0].id);
        setShowHint(false);
        setShowSolution(false);
        setHoneyCoins(getTownHoneyCoins());
        setJudgeResult(null);
        setSelectedCaseIdx(0);
        setAcCoinReward(null);
        setAssistedAcNotice(null);
        setAiReview(null);
        setReviewCoinReward(null);
        setStorageError(null);
        setNonJsNotice(false);
        setLastCoachEvent('idle');
        setSessionAttempts(0);
        setSessionAcCount(0);
        setSidebarOpenMobile(false);
      };
      window.addEventListener('dongdong:coins-changed', onCoinsChanged);
      window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
      window.addEventListener('storage', onStorage);
      return () => {
        window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
        window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
        window.removeEventListener('storage', onStorage);
      };
    } else {
      abortJudge();
      abortReview();
      judgeSeqRef.current += 1;
      reviewSeqRef.current += 1;
      resetCopyAndCaret();
      runningRef.current = false;
      reviewingRef.current = false;
      setRunning(false);
      setReviewing(false);
      setJudgeResult(null);
      setSelectedCaseIdx(0);
      setAcCoinReward(null);
      setAssistedAcNotice(null);
      setAiReview(null);
      setReviewCoinReward(null);
      setNonJsNotice(false);
      setLastCoachEvent('idle');
      setSidebarOpenMobile(false);
      setIsFullscreen(false);
    }
  }, [open, abortJudge, abortReview, resetCopyAndCaret]);

  // Keep built-in Fullscreen button state in sync with Alt+Enter / Escape / enhancer toggles
  useEffect(() => {
    if (!open) return;
    const modal = modalRef.current;
    if (!modal || typeof MutationObserver === 'undefined') return;
    const sync = () => setIsFullscreen(modal.getAttribute('data-px-fullscreen') === 'true');
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(modal, { attributes: true, attributeFilter: ['data-px-fullscreen'] });
    return () => mo.disconnect();
  }, [open]);

  const toggleModalFullscreen = useCallback(() => {
    const modal = modalRef.current;
    if (!modal) return;
    const next = modal.getAttribute('data-px-fullscreen') !== 'true';
    if (next) {
      modal.setAttribute('data-px-fullscreen', 'true');
    } else {
      modal.removeAttribute('data-px-fullscreen');
    }
    setIsFullscreen(next);
    soundEngine.playClick();
    window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }, []);

  // Auto-close mobile overlay drawer if viewport widens to desktop lg breakpoint
  useEffect(() => {
    if (!sidebarOpenMobile) return;
    const onResize = () => {
      if (window.innerWidth >= 1024) {
        setSidebarOpenMobile(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [sidebarOpenMobile]);

  // Clean up timers, rAF & in-flight judge/review requests on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      copySeqRef.current += 1;
      abortJudge();
      abortReview();
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
      if (caretRafRef.current !== null) {
        window.cancelAnimationFrame(caretRafRef.current);
        caretRafRef.current = null;
      }
    };
  }, [abortJudge, abortReview]);

  // Persist save state (skip states already persisted or rolled back synchronously)
  useEffect(() => {
    if (save === lastPersistedSaveRef.current) return;
    if (persistSave(save)) {
      lastPersistedSaveRef.current = save;
    } else {
      setStorageError('本地存档写入失败，草稿或进度未能保存，请检查浏览器存储空间');
      soundEngine.playHurt();
    }
  }, [save]);

  const handleLanguageChange = useCallback(
    (next: CodeLanguage) => {
      abortJudge();
      abortReview();
      judgeSeqRef.current += 1;
      reviewSeqRef.current += 1;
      resetCopyAndCaret();
      runningRef.current = false;
      reviewingRef.current = false;
      setRunning(false);
      setReviewing(false);
      setLanguage(next);
      setSolutionLang(next);
      setJudgeResult(null);
      setAcCoinReward(null);
      setAssistedAcNotice(null);
      setAiReview(null);
      setReviewCoinReward(null);
      setStorageError(null);
      setNonJsNotice(false);
      setLastCoachEvent('idle');
    },
    [abortJudge, abortReview, resetCopyAndCaret],
  );

  const handleSolutionLangChange = useCallback(
    (next: CodeLanguage) => {
      resetCopyAndCaret();
      setSolutionLang(next);
    },
    [resetCopyAndCaret],
  );

  const selectProblem = useCallback(
    (id: number) => {
      soundEngine.playClick();
      abortJudge();
      abortReview();
      judgeSeqRef.current += 1;
      reviewSeqRef.current += 1;
      resetCopyAndCaret();
      runningRef.current = false;
      reviewingRef.current = false;
      setRunning(false);
      setReviewing(false);
      setSelectedId(id);
      setShowHint(false);
      setShowSolution(false);
      setJudgeResult(null);
      setSelectedCaseIdx(0);
      setAcCoinReward(null);
      setAssistedAcNotice(null);
      setReviewCoinReward(null);
      setStorageError(null);
      setLastCoachEvent('idle');
      setAiReview(null);
      setNonJsNotice(false);
      setSidebarOpenMobile(false);
      setSave((prev) => ({ ...prev, lastProblemId: id }));
    },
    [abortJudge, abortReview, resetCopyAndCaret],
  );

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
    abortJudge();
    abortReview();
    judgeSeqRef.current += 1;
    reviewSeqRef.current += 1;
    runningRef.current = false;
    reviewingRef.current = false;
    setRunning(false);
    setReviewing(false);
    const key = draftKey(currentProblem.id, language);
    setSave((prev) => {
      const nextDrafts = { ...prev.drafts };
      delete nextDrafts[key];
      return { ...prev, drafts: nextDrafts };
    });
    setJudgeResult(null);
    setAiReview(null);
    setAcCoinReward(null);
    setAssistedAcNotice(null);
    setReviewCoinReward(null);
    setStorageError(null);
    setLastCoachEvent('idle');
  }, [currentProblem.id, language, abortJudge, abortReview]);

  const handleFillSolution = useCallback(() => {
    soundEngine.playClick();
    abortJudge();
    abortReview();
    judgeSeqRef.current += 1;
    reviewSeqRef.current += 1;
    runningRef.current = false;
    reviewingRef.current = false;
    setRunning(false);
    setReviewing(false);
    const prev = saveRef.current;
    const key = draftKey(currentProblem.id, language);
    const prevAssisted = sanitizeAssistedProblemIds(prev.assistedProblemIds);
    const nextAssisted = prevAssisted.includes(currentProblem.id)
      ? prevAssisted
      : [...prevAssisted, currentProblem.id];
    const nextSave: LC100SaveData = {
      ...prev,
      drafts: { ...prev.drafts, [key]: currentProblem.solution[language] },
      assistedProblemIds: nextAssisted,
    };
    saveRef.current = nextSave;
    if (persistSave(nextSave)) {
      lastPersistedSaveRef.current = nextSave;
      setStorageError(null);
    } else {
      setStorageError('本地存档写入失败，参考题解草稿未能保存，请检查浏览器存储空间');
      soundEngine.playHurt();
    }
    setSave(nextSave);
    setJudgeResult(null);
    setAiReview(null);
    setAcCoinReward(null);
    setAssistedAcNotice(null);
    setReviewCoinReward(null);
    setLastCoachEvent('idle');
  }, [currentProblem, language, abortJudge, abortReview]);

  const handleRunJudge = useCallback(async () => {
    if (runningRef.current || running) return;
    if (language !== 'js') {
      soundEngine.playClick();
      setNonJsNotice(true);
      return;
    }
    abortJudge();
    const controller = new AbortController();
    judgeAbortRef.current = controller;
    const seq = ++judgeSeqRef.current;
    runningRef.current = true;
    setNonJsNotice(false);
    setRunning(true);
    setAcCoinReward(null);
    setAssistedAcNotice(null);
    setStorageError(null);
    soundEngine.playClick();

    try {
      const result = await runLeetCodeJS(currentProblem, currentCode, controller.signal);
      if (!mountedRef.current || seq !== judgeSeqRef.current) return;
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
      const keepRepeat = isSameOrFutureDate(prev.repeatAcDate, todayKey);
      const prevRepeatCount = keepRepeat ? (prev.repeatAcCount ?? 0) : 0;

      if (result.status === 'AC') {
        soundEngine.playSecretUnlock();
        koiRef.current?.victoryShower(0.5, 0.25, 44, true);

        const isFirstAc = !prev.solvedIds.includes(currentProblem.id);
        const assistedIds = sanitizeAssistedProblemIds(prev.assistedProblemIds);
        const isSolutionAssisted =
          assistedIds.includes(currentProblem.id) ||
          normalizeCodeForComparison(currentCode, language) ===
            normalizeCodeForComparison(currentProblem.solution[language], language);

        if (isSolutionAssisted) {
          const nextAssistedIds = assistedIds.includes(currentProblem.id)
            ? assistedIds
            : [...assistedIds, currentProblem.id];
          const nextSave: LC100SaveData = {
            ...prev,
            solvedIds: isFirstAc ? [...prev.solvedIds, currentProblem.id] : prev.solvedIds,
            lastAcProblemId: currentProblem.id,
            assistedProblemIds: nextAssistedIds,
          };
          if (!persistSave(nextSave)) {
            saveRef.current = prev;
            lastPersistedSaveRef.current = prev;
            setSave(prev);
            setStorageError('本地存档写入失败，本次 AC 记录未能保存，请检查浏览器存储空间');
          } else {
            saveRef.current = nextSave;
            lastPersistedSaveRef.current = nextSave;
            setSave(nextSave);
            setAcCoinReward(null);
            setAssistedAcNotice('参考题解验收通过（学习进度已记录，不发放蜜罐币）');
            setStorageError(null);
          }
          return;
        }

        const keepDailySolved = isSameOrFutureDate(prev.dailySolvedDate, todayKey);
        const prevDailySolvedIds =
          keepDailySolved && Array.isArray(prev.dailySolvedProblemIds)
            ? prev.dailySolvedProblemIds
            : [];
        const isNewDailySolve = !prevDailySolvedIds.includes(currentProblem.id);
        const nextDailySolvedIds = isNewDailySolve
          ? [...prevDailySolvedIds, currentProblem.id]
          : prevDailySolvedIds;
        let nextStreak = prev.acStreak ?? 0;
        let nextBestStreak = Math.max(nextStreak, prev.bestAcStreak ?? 0);
        if (isFirstAc || isNewDailySolve) {
          nextStreak = nextStreak + 1;
          nextBestStreak = Math.max(nextBestStreak, nextStreak);
        }

        const rewardItems: CoinRewardItem[] = [];
        let nextRepeatDate = keepRepeat
          ? maxDateKey(prev.repeatAcDate, todayKey)
          : sanitizeDateKey(prev.repeatAcDate) || undefined;
        let nextRepeatCount = prevRepeatCount;
        let nextDailyDate = sanitizeDateKey(prev.lastDailyAcDate) || undefined;

        if (isFirstAc) {
          rewardItems.push({
            label: `首次 AC (${DIFF_META[currentProblem.difficulty].label})`,
            amount: DIFF_REWARD[currentProblem.difficulty],
          });
        } else if (prevRepeatCount < REPEAT_AC_DAILY_LIMIT) {
          nextRepeatDate = maxDateKey(prev.repeatAcDate, todayKey);
          nextRepeatCount = prevRepeatCount + 1;
          rewardItems.push({
            label: `复刷巩固 (${nextRepeatCount}/${REPEAT_AC_DAILY_LIMIT})`,
            amount: REPEAT_AC_COIN,
          });
        }

        if (
          nextStreak >= 2 &&
          (isFirstAc || (isNewDailySolve && prevRepeatCount < REPEAT_AC_DAILY_LIMIT))
        ) {
          const streakCoin = 4 * Math.min(nextStreak, 6);
          rewardItems.push({
            label: `${nextStreak} 连胜加成`,
            amount: streakCoin,
          });
        }

        if (canClaimDailyReward(prev.lastDailyAcDate, todayKey)) {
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
          dailySolvedDate: maxDateKey(prev.dailySolvedDate, todayKey),
          dailySolvedProblemIds: nextDailySolvedIds,
        };
        const totalEarned = rewardItems.reduce((sum, item) => sum + item.amount, 0);
        if (!persistSave(nextSave)) {
          saveRef.current = prev;
          lastPersistedSaveRef.current = prev;
          setSave(prev);
          setStorageError(
            totalEarned > 0
              ? '本地存档写入失败，AC 蜜罐币奖励未发放，请检查浏览器存储空间'
              : '本地存档写入失败，本次 AC 记录未能保存，请检查浏览器存储空间',
          );
        } else if (totalEarned > 0) {
          const credit = tryAddTownHoneyCoins(totalEarned, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            saveRef.current = prev;
            persistSave(prev);
            lastPersistedSaveRef.current = prev;
            setSave(prev);
            setHoneyCoins(credit.coins);
            setStorageError('全镇钱包写入失败，本次 AC 进度与蜜罐币奖励已回滚，请检查浏览器存储空间');
          } else {
            saveRef.current = nextSave;
            lastPersistedSaveRef.current = nextSave;
            setSave(nextSave);
            setHoneyCoins(credit.coins);
            setAcCoinReward({ total: credit.appliedDelta, items: rewardItems });
            setStorageError(null);
          }
        } else {
          saveRef.current = nextSave;
          lastPersistedSaveRef.current = nextSave;
          setSave(nextSave);
          setStorageError(null);
        }
      } else {
        soundEngine.playHurt();
        if ((prev.acStreak ?? 0) !== 0) {
          const nextSave: LC100SaveData = {
            ...prev,
            acStreak: 0,
          };
          if (persistSave(nextSave)) {
            saveRef.current = nextSave;
            lastPersistedSaveRef.current = nextSave;
            setSave(nextSave);
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      if (mountedRef.current && seq === judgeSeqRef.current) {
        soundEngine.playHurt();
      }
    } finally {
      if (judgeAbortRef.current === controller) {
        judgeAbortRef.current = null;
      }
      if (seq === judgeSeqRef.current) {
        runningRef.current = false;
        if (mountedRef.current) {
          setRunning(false);
        }
      }
    }
  }, [running, language, currentProblem, currentCode, abortJudge]);

  const handleAiReview = useCallback(async () => {
    if (reviewingRef.current || reviewing) return;
    abortReview();
    const controller = new AbortController();
    reviewAbortRef.current = controller;
    const seq = ++reviewSeqRef.current;
    reviewingRef.current = true;
    soundEngine.playClick();
    setReviewing(true);
    setReviewCoinReward(null);
    setStorageError(null);
    try {
      const review = await reviewLeetCodeSolution(
        currentProblem,
        language,
        currentCode,
        language === 'js' ? judgeResult : null,
        controller.signal,
      );
      if (!mountedRef.current || seq !== reviewSeqRef.current) return;
      setAiReview(review);
      setLastCoachEvent('review');

      const prev = saveRef.current;
      const prevReviewed = prev.reviewedIds ?? [];
      const normalizedCurrent = normalizeCodeForComparison(currentCode, language);
      const normalizedStarter = normalizeCodeForComparison(
        currentProblem.starterCode[language],
        language,
      );
      const normalizedSolution = normalizeCodeForComparison(
        currentProblem.solution[language],
        language,
      );
      const isAssistedProblem = sanitizeAssistedProblemIds(prev.assistedProblemIds).includes(
        currentProblem.id,
      );
      const hasCustomCode =
        normalizedCurrent.length > 0 &&
        normalizedCurrent !== normalizedStarter &&
        normalizedCurrent !== normalizedSolution &&
        !isAssistedProblem;
      if (
        !prevReviewed.includes(currentProblem.id) &&
        review.score >= 40 &&
        hasCustomCode
      ) {
        const nextSave: LC100SaveData = {
          ...prev,
          reviewedIds: [...prevReviewed, currentProblem.id],
        };
        if (!persistSave(nextSave)) {
          saveRef.current = prev;
          lastPersistedSaveRef.current = prev;
          setSave(prev);
          setStorageError('本地存档写入失败，AI 点评蜜罐币奖励未发放，请检查浏览器存储空间');
        } else {
          const credit = tryAddTownHoneyCoins(AI_REVIEW_BONUS_COIN, {
            skipArcadeMultiplier: true,
          });
          if (!credit.ok) {
            saveRef.current = prev;
            persistSave(prev);
            lastPersistedSaveRef.current = prev;
            setSave(prev);
            setHoneyCoins(credit.coins);
            setStorageError('全镇钱包写入失败，AI 点评进度与蜜罐币奖励已回滚，请检查浏览器存储空间');
          } else {
            saveRef.current = nextSave;
            lastPersistedSaveRef.current = nextSave;
            setSave(nextSave);
            setHoneyCoins(credit.coins);
            setReviewCoinReward(credit.appliedDelta);
            setStorageError(null);
            soundEngine.playHeal();
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      if (mountedRef.current && seq === reviewSeqRef.current) {
        soundEngine.playHurt();
      }
    } finally {
      if (reviewAbortRef.current === controller) {
        reviewAbortRef.current = null;
      }
      if (seq === reviewSeqRef.current) {
        reviewingRef.current = false;
        if (mountedRef.current) {
          setReviewing(false);
        }
      }
    }
  }, [reviewing, currentProblem, language, currentCode, judgeResult, abortReview]);

  const handleCopySolution = useCallback(async () => {
    const seq = ++copySeqRef.current;
    if (copyResetTimerRef.current !== null) {
      window.clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = null;
    }
    const txt = currentProblem.solution[solutionLang];
    let copied = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(txt);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!mountedRef.current || !openRef.current || seq !== copySeqRef.current) return;
    if (!copied && typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      try {
        ta.focus();
        ta.select();
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      } finally {
        document.body.removeChild(ta);
      }
    }
    if (!mountedRef.current || !openRef.current || seq !== copySeqRef.current) return;
    if (!copied) {
      soundEngine.playHurt();
      return;
    }
    setCopiedSolution(true);
    soundEngine.playClick();
    if (copyResetTimerRef.current !== null) {
      window.clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current && openRef.current && seq === copySeqRef.current) {
        setCopiedSolution(false);
      }
      copyResetTimerRef.current = null;
    }, 1600);
  }, [currentProblem, solutionLang]);

  const handleEditorKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (e.repeat) return;
        e.preventDefault();
        void handleRunJudge();
        return;
      }
      if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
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

  // Fullscreen-first Escape handling (canonical topmost dialog guard, IME & editable inputs)
  useEffect(() => {
    if (!open) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const ownDialog =
        modalRef.current?.closest<HTMLElement>('[role="dialog"]') ?? modalRef.current;
      const activeOwnedDialog =
        sidebarOpenMobile && mobileDrawerRef.current ? mobileDrawerRef.current : ownDialog;
      if (!isElementTopmostDialog(activeOwnedDialog)) return;
      if (e.key !== 'Escape') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.repeat) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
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
        e.stopPropagation();
        active?.blur();
        return;
      }
      if (sidebarOpenMobile) {
        e.preventDefault();
        e.stopPropagation();
        setSidebarOpenMobile(false);
        soundEngine.playClick();
        return;
      }
      if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        modalRef.current.removeAttribute('data-px-fullscreen');
        setIsFullscreen(false);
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
        text: '沙箱正在运行全部测试用例，稍候显示判题结果。',
        cls: 'border-[#1e6b52] bg-[#eef5f1] text-[#175440]',
      };
    }
    if (reviewing) {
      return {
        text: '正在逐行审阅代码风格、边界处理与复杂度。',
        cls: 'border-[#8c5a14] bg-[#f6ebd4]/70 text-[#6e450d]',
      };
    }
    if (lastCoachEvent === 'review' && aiReview) {
      const bonusNote = reviewCoinReward ? `（首次点评 +${reviewCoinReward} 蜜罐币已入账）` : '';
      return aiReview.score >= 85
        ? {
            text: `代码清晰规范，AI 评分 ${aiReview.score} 分，面试表现稳健。${bonusNote}`,
            cls: 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]',
          }
        : {
            text: `AI 点评已生成（${aiReview.score} 分），可结合下方建议继续优化。${bonusNote}`,
            cls: 'border-[#8c5a14] bg-[#f6ebd4]/70 text-[#6e450d]',
          };
    }
    if (judgeResult) {
      if (judgeResult.status === 'AC') {
        if (assistedAcNotice) {
          return {
            text: assistedAcNotice,
            cls: 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]',
          };
        }
        const ms = Math.max(1, judgeResult.runtimeMs);
        return {
          text: `全部用例通过，耗时 ${ms}ms。${acStreak >= 2 ? `当前已达成 ${acStreak} 连胜。` : '可以继续挑战下一题。'}`,
          cls: 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]',
        };
      }
      if (judgeResult.status === 'TLE') {
        return {
          text: '执行超时，建议尝试哈希表或双指针将复杂度优化至 O(n)。',
          cls: 'border-[#8c5a14] bg-[#f6ebd4]/70 text-[#6e450d]',
        };
      }
      if (judgeResult.status === 'RE') {
        return {
          text: `运行报错，请检查空值边界、数组越界或入口名 ${currentProblem.funcName} 是否拼写一致。`,
          cls: 'border-[#b83b3b] bg-[#fbeceb] text-[#8f2d2d]',
        };
      }
      return {
        text: `已通过 ${judgeResult.passedCount}/${judgeResult.totalCount} 组用例，请排查边界条件或空输入。`,
        cls: 'border-[#b83b3b] bg-[#fbeceb] text-[#8f2d2d]',
      };
    }
    if (nonJsNotice) {
      return {
        text: 'C++ / Python 练习模式支持「AI 代码点评」（首次 +2 蜜罐币），或切回 JS 运行沙箱判题。',
        cls: 'border-[#8c5a14] bg-[#f6ebd4]/70 text-[#6e450d]',
      };
    }
    if (showHint) {
      return {
        text: '可顺着思路提示选定合适的数据结构，再逐步补全边界处理。',
        cls: 'border-[#b59c72] bg-[#f2ece0] text-[#3a3126]',
      };
    }
    return {
      text: `${algoBoss.name} · ${algoBoss.tagline}`,
      cls: 'border-[#cfc4b0] bg-[#f8f3e8] text-[#5c5346]',
    };
  })();

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#f4eee2] [@media(max-height:500px)]:overflow-y-auto">
      {/* Search + Filters */}
      <div className="shrink-0 space-y-2 border-b border-[#dfd6c5] p-2.5 [[data-px-fullscreen=true]_&]:lg:p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a7f6f]" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            aria-label="搜索力扣热题"
            placeholder="搜索 #题号 / 标题 / 专题..."
            className="w-full border border-[#d8cebc] bg-[#fffdf8] py-1.5 pl-8 pr-7 text-xs text-[#1f1b16] placeholder:text-[#8a7f6f] focus:border-[#1e6b52] focus:outline-none"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              aria-label="清空搜索"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8a7f6f] hover:text-[#1f1b16] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Category Select */}
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | LeetCodeCategoryId)}
          aria-label="按算法专题筛选题目"
          className="w-full border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1.5 text-xs font-medium text-[#1f1b16] focus:border-[#1e6b52] focus:outline-none"
        >
          <option value="all" className="bg-[#fffdf8] text-[#1f1b16]">全部分类（15 大专题 · 100 题）</option>
          {LEETCODE_CATEGORIES.map((cat) => {
            const totalInCat = LEETCODE_HOT_100.filter((p) => p.categoryId === cat.id).length;
            const doneInCat = LEETCODE_HOT_100.filter(
              (p) => p.categoryId === cat.id && solvedSet.has(p.id),
            ).length;
            return (
              <option key={cat.id} value={cat.id} className="bg-[#fffdf8] text-[#1f1b16]">
                {cat.name} ({doneInCat}/{totalInCat})
              </option>
            );
          })}
        </select>

        {/* Difficulty Filters */}
        <div className="grid grid-cols-4 gap-1">
          {(['all', 'easy', 'medium', 'hard'] as const).map((d) => {
            const active = diffFilter === d;
            const label = d === 'all' ? '全部' : DIFF_META[d].label;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={active}
                onClick={() => setDiffFilter(d)}
                className={`border px-1.5 py-1 text-[11px] transition-colors cursor-pointer ${
                  active
                    ? 'border-[#1e6b52] bg-[#1e6b52] font-semibold text-[#faf6ee]'
                    : 'border-[#dfd6c5] bg-[#fffdf8] font-medium text-[#5c5346] hover:border-[#b5a78f] hover:text-[#1f1b16]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Status Filters */}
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
                aria-pressed={active}
                onClick={() => setStatusFilter(s.id)}
                className={`border px-1.5 py-1 text-[11px] transition-colors cursor-pointer ${
                  active
                    ? 'border-[#8c5a14] bg-[#f6ebd4] font-semibold text-[#6e450d]'
                    : 'border-[#dfd6c5] bg-[#fffdf8] font-medium text-[#5c5346] hover:border-[#b5a78f] hover:text-[#1f1b16]'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] tabular-nums text-[#786c5c]">
          <span>筛选：{filteredProblems.length} / 100 题</span>
          <span>收藏：{save.starredIds.length} 题</span>
        </div>
      </div>

      {/* Problem List */}
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5 space-y-0.5 [[data-px-fullscreen=true]_&]:lg:p-2 [@media(max-height:500px)]:flex-none [@media(max-height:500px)]:overflow-visible">
        {filteredProblems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center text-xs text-[#786c5c]">
            <PixelUiIcon name="paw" size={16} />
            <span>没有匹配条件的题目，请清空或放宽筛选条件。</span>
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
                className={`group flex items-center gap-1.5 border px-2 py-1.5 transition-colors ${
                  active
                    ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                    : 'border-transparent bg-transparent text-[#1f1b16] hover:border-[#dfd6c5] hover:bg-[#fffdf8]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectProblem(p.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                >
                  <span className="shrink-0">
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#1e6b52]" />
                    ) : (
                      <span className="inline-block h-3.5 w-3.5 border border-[#cfc4b0] bg-[#fffdf8]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-medium tabular-nums text-[#786c5c]">
                        #{p.id}
                      </span>
                      <span className="truncate text-xs font-semibold">{p.title}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                      <span className={`font-medium ${dm.textCls}`}>{dm.label}</span>
                      <span className="text-[#c5b9a5]">·</span>
                      <span className="truncate text-[#786c5c]">{p.categoryName}</span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleStar(p.id);
                  }}
                  aria-label="收藏本题"
                  aria-pressed={star}
                  title={star ? '取消收藏' : '收藏本题'}
                  className={`shrink-0 p-1 transition-colors cursor-pointer ${
                    star
                      ? 'text-[#8c5a14]'
                      : 'text-[#b5a78f] opacity-70 hover:text-[#8c5a14] group-hover:opacity-100'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${star ? 'fill-[#d4973b] text-[#8c5a14]' : ''}`} />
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
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-[75] flex items-center justify-center bg-[#18120c]/75 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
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
        .editorial-surface textarea.lc-code-editor {
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace !important;
        }
      `}</style>

      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="力扣热题 100 · 在线刷题与自动判题工坊"
        className="px-modal relative h-[min(95dvh,760px)] max-h-full w-full max-w-[1440px] !bg-[#f8f3e8] !text-[#1f1b16] [@media(max-height:480px)]:h-full"
        onClick={(e) => e.stopPropagation()}
      >
        <KoiParticleOverlay ref={koiRef} zIndexClass="z-50" />

        {/* ==================== HANDCRAFTED OAK HEADER (Game World Identity) ==================== */}
        <div className="px-modal-head relative z-20 flex shrink-0 flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-4 [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-1 [[data-px-fullscreen=true]_&]:lg:py-2">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpenMobile((v) => !v)}
              aria-label="切换题单侧栏"
              aria-expanded={sidebarOpenMobile}
              className="px-btn px-btn-icon shrink-0 inline-flex lg:hidden"
              title="切换题单侧栏"
            >
              <Menu className="h-4 w-4" />
            </button>
            <PixelUiIcon name="keyboard" size={17} className="hidden max-sm:hidden sm:inline-block" />
            <h2
              className="min-w-0 truncate text-xs sm:text-sm font-black tracking-wide text-[var(--px-head-fg)]"
              title="力扣热题 100 · 在线刷题与自动判题工坊"
            >
              力扣热题 100
            </h2>
            <span className="hidden md:inline-flex shrink-0 items-center gap-1.5 text-[11px] font-bold tabular-nums text-[#f6e6c4]/90 whitespace-nowrap">
              <span>
                已通 {stats.totalDone}/{stats.total}
              </span>
              <span className="hidden xl:inline text-[#f6e6c4]/40">·</span>
              <span className="hidden xl:inline">
                简 {stats.easyDone}/{stats.easyTotal}
              </span>
              <span className="hidden xl:inline">
                中 {stats.medDone}/{stats.medTotal}
              </span>
              <span className="hidden xl:inline">
                难 {stats.hardDone}/{stats.hardTotal}
              </span>
            </span>
            <span className="hidden 2xl:inline-flex [[data-px-fullscreen=true]_&]:xl:inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#f6e6c4]/80 whitespace-nowrap">
              <PixelUiIcon name="paw" size={12} />
              <span>{character.nickname || '算法挑战者'}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Session AC Accuracy */}
            <span
              className="hidden lg:inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-bold text-[#f6e6c4]/90 tabular-nums"
              title={`本次打开工坊运行判题 ${sessionAttempts} 次，通过 AC ${sessionAcCount} 次（通过率 ${sessionAcRatePct}%）`}
            >
              <CheckCircle2 className="h-3 w-3 shrink-0 text-[#cde7d8]" />
              <span className="tabular-nums">
                本次 {sessionAcCount}/{sessionAttempts} · {sessionAcRatePct}%
              </span>
            </span>

            {/* Geek Rank & AC Streak */}
            <div
              className="hidden sm:inline-flex shrink-0 items-center gap-1.5 text-[11px] font-bold tabular-nums text-[#fde6a8] whitespace-nowrap"
              title={`极客段位：Lv.${geekRank.level} ${geekRank.title} · 历史最高 AC 连胜 ${save.bestAcStreak ?? 0} 题`}
            >
              <PixelUiIcon name={geekRank.icon} size={13} />
              <span className="hidden sm:inline">
                Lv.{geekRank.level} {geekRank.title}
              </span>
              <span className="hidden sm:inline text-[#f6e6c4]/40">·</span>
              <span className="inline-flex items-center gap-0.5">
                <Flame className="h-3 w-3 text-[#f6c478]" />
                {acStreak}连胜
              </span>
            </div>

            {/* Overall mini progress bar in fullscreen */}
            <div className="hidden [[data-px-fullscreen=true]_&]:xl:flex shrink-0 items-center gap-2">
              <div className="h-1.5 w-20 bg-[#2a1c10]/55 overflow-hidden">
                <div
                  className="h-full bg-[#e8c589] transition-all duration-300"
                  style={{ width: `${Math.round((stats.totalDone / stats.total) * 100)}%` }}
                />
              </div>
              <span className="text-[11px] font-bold text-[#fde6a8] tabular-nums">
                {Math.round((stats.totalDone / stats.total) * 100)}%
              </span>
            </div>

            <span
              className="px-plate inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums whitespace-nowrap"
              title="首次 AC：简单 +12 / 中等 +22 / 困难 +36 蜜罐币 · 连胜 +4~24 · 每日首AC +15 · 复刷 +3 · AI点评 +2"
            >
              <PixelUiIcon name="honey" size={13} />
              <span>{honeyCoins}</span>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleModalFullscreen();
              }}
              className="px-fullscreen-btn"
              data-px-fs-icon={isFullscreen ? 'min' : 'max'}
              aria-label="全屏模式"
              aria-pressed={isFullscreen}
              title={
                isFullscreen
                  ? '退出全屏 · 恢复窗口 (Alt+Enter)'
                  : '全屏游玩 / 放大窗口 (Alt+Enter)'
              }
              dangerouslySetInnerHTML={{
                __html: isFullscreen ? LC_MINIMIZE_SVG : LC_MAXIMIZE_SVG,
              }}
            />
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

        {/* ==================== EDITORIAL SURFACE (WARM PAPER CODING NOTEBOOK) ==================== */}
        <div className="editorial-surface min-h-0 flex-1 flex flex-col overflow-hidden bg-[#f8f3e8] text-[#1f1b16]">
          {/* ==================== MOBILE WORKSPACE TABS (< 1024px) ==================== */}
          <div
            className="flex lg:hidden shrink-0 items-center justify-between gap-2 border-b border-[#dfd6c5] bg-[#f1eadc] px-3 py-1.5 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5"
            onClick={() => {
              if (sidebarOpenMobile) setSidebarOpenMobile(false);
            }}
          >
            <div className="inline-flex border border-[#d8cebc] bg-[#fffdf8] text-xs [@media(max-height:480px)]:text-[11px]">
              <button
                type="button"
                aria-pressed={mobilePane === 'problem'}
                onClick={(e) => {
                  e.stopPropagation();
                  setMobilePane('problem');
                  setSidebarOpenMobile(false);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 font-medium transition-colors cursor-pointer [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 ${
                  mobilePane === 'problem'
                    ? 'bg-[#1e6b52] text-[#faf6ee]'
                    : 'text-[#5c5346] hover:text-[#1f1b16]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5 [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-3" />
                题目与题解
              </button>
              <button
                type="button"
                aria-pressed={mobilePane === 'editor'}
                onClick={(e) => {
                  e.stopPropagation();
                  setMobilePane('editor');
                  setSidebarOpenMobile(false);
                }}
                className={`inline-flex items-center gap-1 border-l border-[#d8cebc] px-2.5 py-1 font-medium transition-colors cursor-pointer [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 ${
                  mobilePane === 'editor'
                    ? 'bg-[#1e6b52] text-[#faf6ee]'
                    : 'text-[#5c5346] hover:text-[#1f1b16]'
                }`}
              >
                <Code2 className="h-3.5 w-3.5 [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-3" />
                代码与判题
              </button>
            </div>
            <span className="text-[11px] font-medium text-[#5c5346] truncate max-w-[150px] tabular-nums">
              #{currentProblem.id} {currentProblem.title}
            </span>
          </div>

          {/* ==================== MAIN BODY ==================== */}
          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            {/* Desktop Left Sidebar */}
            <aside className="hidden lg:flex w-64 xl:w-[272px] [[data-px-fullscreen=true]_&]:lg:w-72 [[data-px-fullscreen=true]_&]:xl:w-80 shrink-0 flex-col border-r border-[#dfd6c5]">
              {sidebarContent}
            </aside>

            {/* Mobile Drawer Sidebar */}
            {sidebarOpenMobile && (
              <div
                className="absolute inset-0 z-40 flex lg:hidden"
                onMouseDown={(e) => {
                  if (e.button === 0 && e.target === e.currentTarget) {
                    setSidebarOpenMobile(false);
                  }
                }}
              >
                <div
                  ref={mobileDrawerRef}
                  role="dialog"
                  aria-modal="true"
                  aria-label="热题 100 题单"
                  className="flex h-full w-72 max-w-[85vw] flex-col border-r border-[#cfc4b0] bg-[#f4eee2] shadow-lg"
                >
                  <div className="flex shrink-0 items-center justify-between border-b border-[#dfd6c5] bg-[#ede5d5] px-3 py-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1f1b16]">
                      <PixelUiIcon name="books" size={14} />
                      <span>热题 100 题单</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSidebarOpenMobile(false)}
                      className="p-1 text-[#5c5346] hover:text-[#1f1b16] cursor-pointer"
                      aria-label="关闭题单侧栏"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="min-h-0 flex-1">{sidebarContent}</div>
                </div>
                <button
                  type="button"
                  aria-label="关闭题单抽屉背景"
                  className="flex-1 bg-[#18120c]/55 cursor-pointer"
                  onClick={() => setSidebarOpenMobile(false)}
                />
              </div>
            )}

            {/* Right Split Workspace */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              {/* Quiet Topic Progress & Coach Strip */}
              <div className="shrink-0 border-b border-[#dfd6c5] bg-[#f1eadc] px-3.5 py-2 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:space-y-0.5 space-y-1.5 [[data-px-fullscreen=true]_&]:lg:px-4">
                <div className="flex flex-wrap items-center justify-between gap-2 [@media(max-height:480px)]:flex-nowrap [@media(max-height:480px)]:gap-1.5">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap [@media(max-height:480px)]:flex-nowrap [@media(max-height:480px)]:gap-1.5">
                    <PixelUiIcon name={algoBoss.icon} size={15} />
                    <span className="text-xs sm:text-[13px] font-bold text-[#1f1b16] truncate [@media(max-height:480px)]:text-[11px]">
                      {algoBoss.name}
                    </span>
                    <span className="text-[11px] text-[#786c5c] tabular-nums [@media(max-height:480px)]:hidden">
                      {currentProblem.categoryName} · {catStats.done}/{catStats.total}
                    </span>
                    {judgeResult !== null ? (
                      bossInstantKill ? (
                        <span className="text-[11px] font-semibold text-[#1e6b52]">
                          AC 通关
                        </span>
                      ) : bossDamage > 0 ? (
                        <span className="text-[11px] font-semibold tabular-nums text-[#8c5a14]">
                          已通过 {bossDamage}%
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-[#b83b3b]">
                          待攻克
                        </span>
                      )
                    ) : isSolved ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1e6b52]">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>本题已通过</span>
                      </span>
                    ) : null}
                  </div>

                  {/* Clean Hairline Progress Bar */}
                  <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[190px] [@media(max-height:480px)]:w-auto [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:min-w-[120px] [@media(max-height:480px)]:gap-1 [[data-px-fullscreen=true]_&]:lg:min-w-[230px]">
                    <span className="text-[11px] font-medium text-[#786c5c] shrink-0">
                      守关 HP
                    </span>
                    <div className="h-1.5 flex-1 bg-[#e2d8c7] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 ${
                          bossHp === 0
                            ? 'bg-[#1e6b52]'
                            : bossHp < 100
                              ? 'bg-[#8c5a14]'
                              : 'bg-[#b83b3b]'
                        }`}
                        style={{ width: `${bossHp}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-[#5c5346] shrink-0 w-[46px] text-right">
                      {bossHp}/100
                    </span>
                  </div>
                </div>

                {/* Quiet Editorial Coach Note */}
                <div
                  className={`flex items-start gap-1.5 border-l-2 px-2.5 py-1 text-xs leading-snug transition-colors [@media(max-height:500px)]:hidden ${coachState.cls}`}
                >
                  <span className="shrink-0 font-semibold">陪学提示：</span>
                  <span className="min-w-0 flex-1 break-words line-clamp-2" title={coachState.text}>
                    {coachState.text}
                  </span>
                </div>
              </div>

              <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12 overflow-hidden">
                {/* ---------- LEFT PANE: Problem Statement + Hint + 3-Lang Solution ---------- */}
                <section
                  className={`${
                    mobilePane === 'problem' ? 'flex' : 'hidden'
                  } lg:flex lg:col-span-5 min-h-0 min-w-0 flex-col border-r border-[#dfd6c5] bg-[#f8f3e8]`}
                >
                  {/* Problem Sub-header */}
                  <div className="flex items-start justify-between gap-2 border-b border-[#dfd6c5] px-4 py-2.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:gap-1.5 [[data-px-fullscreen=true]_&]:lg:px-5 [[data-px-fullscreen=true]_&]:lg:py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap [@media(max-height:480px)]:gap-1.5">
                        <span className="font-mono text-xs font-semibold tabular-nums text-[#786c5c] [@media(max-height:480px)]:text-[11px]">
                          #{currentProblem.id}
                        </span>
                        <h3 className="text-[15px] sm:text-base font-bold text-[#1f1b16] truncate [@media(max-height:480px)]:text-xs">
                          {currentProblem.title}
                        </h3>
                        {isSolved && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#1e6b52]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> 已 AC
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-2 flex-wrap text-xs text-[#6b6052] [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:text-[11px]">
                        <span className="font-medium">{currentProblem.enTitle}</span>
                        <span className="text-[#c5b9a5]">·</span>
                        <span
                          className={`border px-1.5 py-0.5 text-[11px] font-medium ${diffMeta.badgeCls}`}
                        >
                          {diffMeta.label}
                        </span>
                        <span className="text-[#c5b9a5]">·</span>
                        <span>{currentProblem.categoryName}</span>
                        <span className="text-[#c5b9a5]">·</span>
                        {isSolved ? (
                          <span className="font-medium text-[#1e6b52]">已领赏金</span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 font-medium tabular-nums text-[#8c5a14]">
                            <span>首通 +{DIFF_REWARD[currentProblem.difficulty]}</span>
                            <PixelUiIcon name="honey" size={11} />
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleStar(currentProblem.id)}
                        aria-label="收藏本题"
                        aria-pressed={isStarred}
                        className={`border p-1.5 transition-colors cursor-pointer ${
                          isStarred
                            ? 'border-[#d9c193] bg-[#f6ebd4] text-[#8c5a14]'
                            : 'border-[#d8cebc] bg-[#fffdf8] text-[#786c5c] hover:border-[#8c5a14] hover:text-[#8c5a14]'
                        }`}
                        title={isStarred ? '取消收藏' : '收藏题目'}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${isStarred ? 'fill-[#d4973b] text-[#8c5a14]' : ''}`}
                        />
                      </button>
                      <div className="inline-flex items-center border border-[#d8cebc] bg-[#fffdf8]">
                        <button
                          type="button"
                          disabled={currentIdxInFiltered <= 0}
                          onClick={() => {
                            if (currentIdxInFiltered > 0) {
                              selectProblem(filteredProblems[currentIdxInFiltered - 1].id);
                            }
                          }}
                          className="p-1.5 text-[#5c5346] hover:bg-[#f1eadc] hover:text-[#1f1b16] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                          aria-label="上一题"
                          title="上一题"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={
                            filteredProblems.length === 0 ||
                            (currentIdxInFiltered >= 0 &&
                              currentIdxInFiltered >= filteredProblems.length - 1)
                          }
                          onClick={() => {
                            if (currentIdxInFiltered < 0 && filteredProblems.length > 0) {
                              selectProblem(filteredProblems[0].id);
                            } else if (
                              currentIdxInFiltered >= 0 &&
                              currentIdxInFiltered < filteredProblems.length - 1
                            ) {
                              selectProblem(filteredProblems[currentIdxInFiltered + 1].id);
                            }
                          }}
                          className="border-l border-[#d8cebc] p-1.5 text-[#5c5346] hover:bg-[#f1eadc] hover:text-[#1f1b16] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                          aria-label="下一题"
                          title="下一题"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Scrollable Problem Content */}
                  <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 space-y-4 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-2 [@media(max-height:480px)]:space-y-2.5 [[data-px-fullscreen=true]_&]:lg:px-5 [[data-px-fullscreen=true]_&]:lg:py-4">
                    {/* Statement (directly on warm cream paper) */}
                    <div>
                      <div className="mb-2 border-l-[3px] border-[#1e6b52] pl-2.5 text-xs font-bold text-[#1f1b16]">
                        题目描述
                      </div>
                      <p className="whitespace-pre-line text-[13px] leading-[1.75] text-[#2a251f] [[data-px-fullscreen=true]_&]:lg:text-sm">
                        {currentProblem.statement}
                      </p>
                    </div>

                    {/* Examples */}
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#5c5346]">
                        示例 ({currentProblem.examples.length})
                      </div>
                      {currentProblem.examples.map((ex, idx) => (
                        <div
                          key={idx}
                          className="border border-[#dfd6c5] bg-[#fffdf8] p-3 font-mono text-xs space-y-1"
                        >
                          <div className="font-sans text-[11px] font-semibold text-[#786c5c]">
                            示例 {idx + 1}
                          </div>
                          <div className="text-[#1f1b16] break-all">
                            <span className="font-sans font-semibold text-[#5c5346]">输入：</span>
                            {ex.input}
                          </div>
                          <div className="text-[#175440] break-all">
                            <span className="font-sans font-semibold text-[#1e6b52]">输出：</span>
                            {ex.output}
                          </div>
                          {ex.explanation && (
                            <div className="font-sans text-xs text-[#5c5346] pt-0.5 leading-relaxed">
                              <span className="font-semibold text-[#3a3126]">解释：</span>
                              {ex.explanation}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Collapsible Hint */}
                    <div className="border border-[#d9c193] bg-[#faf4e6] overflow-hidden">
                      <button
                        type="button"
                        aria-expanded={showHint}
                        onClick={() => {
                          soundEngine.playClick();
                          setShowHint((v) => !v);
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-[#6e450d] hover:bg-[#f5ead2] transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Lightbulb className="h-3.5 w-3.5 text-[#8c5a14]" />
                          算法思路提示（卡壳时点开）
                        </span>
                        {showHint ? (
                          <ChevronUp className="h-4 w-4 text-[#8c5a14]" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-[#8c5a14]" />
                        )}
                      </button>
                      {showHint && (
                        <div className="border-t border-[#e5d4b1] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#3a3126]">
                          {currentProblem.hint}
                        </div>
                      )}
                    </div>

                    {/* Collapsible 3-Language Official Solution */}
                    <div className="border border-[#d8cebc] bg-[#fffdf8] overflow-hidden">
                      <button
                        type="button"
                        aria-expanded={showSolution}
                        onClick={() => {
                          soundEngine.playClick();
                          setShowSolution((v) => !v);
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-[#1f1b16] hover:bg-[#f4eee2] transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <BookOpen className="h-3.5 w-3.5 text-[#1e6b52]" />
                          三语言官方题解 (JS / C++ / Python)
                        </span>
                        {showSolution ? (
                          <ChevronUp className="h-4 w-4 text-[#786c5c]" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-[#786c5c]" />
                        )}
                      </button>
                      {showSolution && (
                        <div className="border-t border-[#dfd6c5] bg-[#faf6ee] p-3.5 space-y-3">
                          <p className="text-[13px] leading-relaxed text-[#2a251f]">
                            <strong className="font-semibold text-[#1f1b16]">核心思路：</strong>
                            {currentProblem.solution.approach}
                          </p>
                          <div className="inline-flex items-center gap-1.5 border border-[#c4dfd1] bg-[#e6f2ec] px-2 py-0.5 text-[11px] font-medium text-[#175440]">
                            <PixelUiIcon name="clock" size={12} />
                            <span>{currentProblem.solution.complexity}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <div className="flex items-center gap-1">
                              {(['js', 'cpp', 'py'] as const).map((lang) => (
                                <button
                                  key={lang}
                                  type="button"
                                  onClick={() => handleSolutionLangChange(lang)}
                                  className={`border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                                    solutionLang === lang
                                      ? 'border-[#1e6b52] bg-[#1e6b52] font-semibold text-[#faf6ee]'
                                      : 'border-[#d8cebc] bg-[#fffdf8] font-medium text-[#5c5346] hover:border-[#1e6b52] hover:text-[#1f1b16]'
                                  }`}
                                >
                                  {lang === 'js' ? 'JavaScript' : lang === 'cpp' ? 'C++' : 'Python'}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopySolution()}
                              className="inline-flex items-center gap-1 border border-[#cfc4b0] bg-[#fffdf8] px-2.5 py-1 text-[11px] font-medium text-[#2a251f] hover:border-[#1e6b52] transition-colors cursor-pointer"
                            >
                              {copiedSolution ? (
                                <>
                                  <Check className="h-3 w-3 text-[#1e6b52]" /> 已复制
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" /> 复制代码
                                </>
                              )}
                            </button>
                          </div>

                          <pre className="max-h-60 overflow-auto border border-[#3d372f] bg-[#1f1d1a] p-3 font-mono text-xs leading-relaxed text-[#f4efe6] [[data-px-fullscreen=true]_&]:lg:max-h-96">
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
                  } lg:flex lg:col-span-7 min-h-0 min-w-0 flex-col bg-[#f8f3e8] [@media(max-height:500px)]:overflow-y-auto`}
                >
                  {/* Editor Toolbar */}
                  <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] bg-[#f1eadc] px-3 py-2 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 [[data-px-fullscreen=true]_&]:lg:px-4">
                    <div className="flex items-center gap-1.5 flex-wrap [@media(max-height:480px)]:gap-1">
                      <select
                        value={language}
                        onChange={(e) => handleLanguageChange(e.target.value as CodeLanguage)}
                        aria-label="选择编程语言"
                        className="border border-[#cfc4b0] bg-[#fffdf8] px-2.5 py-1 text-xs font-semibold text-[#1f1b16] focus:border-[#1e6b52] focus:outline-none [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px]"
                      >
                        {LANG_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id} className="bg-[#fffdf8] text-[#1f1b16]">
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={handleResetTemplate}
                        aria-label="重置为初始函数模板"
                        className="inline-flex items-center gap-1 border border-[#cfc4b0] bg-[#fffdf8] hover:border-[#1e6b52] px-2.5 py-1 text-xs font-medium text-[#2a251f] transition-colors cursor-pointer [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px]"
                        title="重置为初始函数模板"
                      >
                        <RotateCcw className="h-3.5 w-3.5 [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-3" />
                        <span className="hidden sm:inline">重置模板</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleFillSolution}
                        className="inline-flex items-center gap-1 border border-[#cfc4b0] bg-[#fffdf8] hover:border-[#1e6b52] px-2.5 py-1 text-xs font-medium text-[#2a251f] transition-colors cursor-pointer [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px]"
                        title="快速填入当前语言官方参考题解，便于学习或自测"
                      >
                        <Wand2 className="h-3.5 w-3.5 [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-3" />
                        <span>填入参考题解</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 [@media(max-height:480px)]:gap-1">
                      <button
                        type="button"
                        disabled={reviewing}
                        onClick={handleAiReview}
                        className="inline-flex items-center gap-1.5 border border-[#8c5a14]/60 bg-[#f6ebd4] hover:bg-[#efe0be] px-3 py-1 text-xs font-semibold text-[#6e450d] transition-colors disabled:opacity-50 cursor-pointer [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px]"
                        title={
                          hasConfiguredAiKey()
                            ? '已检测到共享 AI Key，将调用大模型深度点评'
                            : '离线本地启发式点评（在吉米多维奇中配置 Key 后自动升级为大模型）'
                        }
                      >
                        <Bot className="h-3.5 w-3.5 [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-3" />
                        <span>{reviewing ? '点评中...' : 'AI 代码点评'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={running}
                        onClick={handleRunJudge}
                        className="inline-flex items-center gap-1.5 bg-[#1e6b52] hover:bg-[#175440] px-3.5 py-1 text-xs font-semibold text-[#faf6ee] transition-colors disabled:opacity-50 cursor-pointer [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px]"
                        title="在独立 Web Worker 沙箱中运行全部测试用例 (Ctrl+Enter)"
                      >
                        <Play className="h-3.5 w-3.5 fill-current [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-3" />
                        <span>{running ? '判题中...' : '运行判题'}</span>
                        <span className="hidden xl:inline text-[11px] opacity-80">Ctrl+↵</span>
                      </button>
                    </div>
                  </div>

                  {/* Warm-Charcoal Code Editor */}
                  <div className="relative flex min-h-[145px] [@media(min-height:481px)_and_(max-height:540px)]:min-h-[100px] [@media(max-height:480px)]:min-h-[76px] [@media(max-height:480px)]:flex-none [@media(max-height:480px)]:h-[118px] [[data-px-fullscreen=true]_&]:lg:min-h-[260px] flex-1 flex-col overflow-hidden border-b border-[#3d372f] bg-[#1f1d1a]">
                    <textarea
                      ref={editorRef}
                      value={currentCode}
                      onChange={(e) => updateCode(e.target.value)}
                      onKeyDown={handleEditorKeyDown}
                      aria-label="算法代码编辑器"
                      spellCheck={false}
                      autoCapitalize="off"
                      autoComplete="off"
                      autoCorrect="off"
                      className="lc-code-editor h-full w-full flex-1 resize-none border-0 bg-[#1f1d1a] p-3.5 [@media(min-height:481px)_and_(max-height:540px)]:p-2.5 [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)]:leading-snug [[data-px-fullscreen=true]_&]:lg:p-4 [[data-px-fullscreen=true]_&]:lg:text-sm font-mono text-xs sm:text-[13px] leading-relaxed text-[#f4efe6] placeholder:text-[#8b8275] focus:outline-none"
                      placeholder="// 在此编写你的算法实现，支持 Tab 2 空格缩进、Ctrl+Enter 一键判题..."
                    />
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[#3d372f] bg-[#26231f] px-3.5 py-1.5 text-[11px] tabular-nums text-[#b8ae9e] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px]">
                      <span className="min-w-0 break-all">
                        函数/类入口：<code className="font-mono text-[#e8c589]">{currentProblem.funcName}</code> ·
                        测试用例数：<strong className="text-[#f4efe6]">{currentProblem.testCases.length}</strong>
                      </span>
                      <span className="shrink-0">Tab 缩进 · Esc 退出编辑 · 限时 2000ms</span>
                    </div>
                  </div>

                  {/* Bottom Panel: Non-JS notice / Judge Result / AI Review */}
                  <div className="max-h-[45%] min-h-[135px] [@media(min-height:481px)_and_(max-height:540px)]:min-h-[105px] [@media(min-height:481px)_and_(max-height:540px)]:p-2 [@media(max-height:480px)]:min-h-[72px] [@media(max-height:480px)]:max-h-none [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:overflow-visible [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)]:space-y-1.5 [[data-px-fullscreen=true]_&]:lg:max-h-[48%] [[data-px-fullscreen=true]_&]:lg:min-h-[195px] overflow-y-auto bg-[#faf6ee] p-3 [[data-px-fullscreen=true]_&]:lg:p-4 space-y-2.5">
                    {nonJsNotice && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#d9c193] bg-[#f6ebd4] px-3 py-2 text-xs text-[#57360a]">
                        <span className="inline-flex items-center gap-1.5 flex-wrap">
                          <PixelUiIcon name="sparkle" size={13} />
                          <span>
                            浏览器纯前端沙箱原生执行 <strong>JavaScript</strong> 自动判题；当前为{' '}
                            <strong>{language === 'cpp' ? 'C++' : 'Python'}</strong> 练习模式，可点右上角{' '}
                            <strong>「AI 代码点评」</strong> 获得即时批改，或切换 JS 运行实测。
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleLanguageChange('js')}
                          className="bg-[#1e6b52] hover:bg-[#175440] px-3 py-1 text-xs font-semibold text-[#faf6ee] transition-colors cursor-pointer"
                        >
                          切回 JS 判题
                        </button>
                      </div>
                    )}

                    {/* Judge Result Panel */}
                    {judgeResult ? (
                      <div className="space-y-2.5">
                        {/* Verdict Header */}
                        <div
                          className={`border border-l-[3px] px-3.5 py-2.5 ${
                            judgeResult.status === 'AC'
                              ? 'border-[#c4dfd1] border-l-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                              : judgeResult.status === 'TLE'
                                ? 'border-[#d9c193] border-l-[#8c5a14] bg-[#f6ebd4] text-[#6e450d]'
                                : 'border-[#e5b8b6] border-l-[#b83b3b] bg-[#fbeceb] text-[#8f2d2d]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              {judgeResult.status === 'AC' ? (
                                <CheckCircle2 className="h-4 w-4 text-[#1e6b52]" />
                              ) : (
                                <XCircle
                                  className={`h-4 w-4 ${
                                    judgeResult.status === 'TLE'
                                      ? 'text-[#8c5a14]'
                                      : 'text-[#b83b3b]'
                                  }`}
                                />
                              )}
                              <span className="text-xs sm:text-sm font-bold">
                                {judgeResult.status === 'AC'
                                  ? 'Accepted · 全部通过'
                                  : judgeResult.status === 'WA'
                                    ? 'Wrong Answer · 解答错误'
                                    : judgeResult.status === 'TLE'
                                      ? 'Time Limit Exceeded · 执行超时'
                                      : 'Runtime Error · 运行时错误'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5 text-xs font-medium tabular-nums">
                              <span>
                                {judgeResult.passedCount} / {judgeResult.totalCount} 用例通过
                              </span>
                              <span className="opacity-40">·</span>
                              <span className="inline-flex items-center gap-1 font-mono">
                                <PixelUiIcon name="clock" size={12} />
                                <span>{judgeResult.runtimeMs} ms</span>
                              </span>
                            </div>
                          </div>

                          {storageError && (
                            <div className="mt-2 flex items-center justify-between gap-2 border border-[#e0b8b5] bg-[#fbeceb] px-2.5 py-1.5 text-xs font-medium text-[#8f2d2d]">
                              <span>{storageError}</span>
                              <button
                                type="button"
                                onClick={() => setStorageError(null)}
                                className="shrink-0 text-[#8f2d2d] hover:opacity-75 cursor-pointer"
                                aria-label="关闭存储提示"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}

                          {assistedAcNotice && (
                            <div className="mt-2 border-t border-[#c4dfd1] pt-2 text-xs font-medium text-[#175440]">
                              {assistedAcNotice}
                            </div>
                          )}

                          {acCoinReward !== null && acCoinReward.total > 0 && (
                            <div className="mt-2 border-t border-[#c4dfd1] pt-2 space-y-1 text-xs tabular-nums text-[#6e450d]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 font-semibold">
                                  <Trophy className="h-3.5 w-3.5 text-[#8c5a14]" />
                                  <span className="inline-flex items-center gap-1">
                                    +{acCoinReward.total} <PixelUiIcon name="honey" size={12} /> 已存入全镇钱包
                                  </span>
                                </span>
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5c5346]">
                                  <span>全镇余额：{honeyCoins}</span>
                                  <PixelUiIcon name="honey" size={11} />
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5c5346]">
                                {acCoinReward.items.map((item, idx) => (
                                  <span key={idx} className="inline-flex items-center gap-1">
                                    <span>{item.label}</span>
                                    <span className="font-semibold text-[#8c5a14]">
                                      +{item.amount}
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
                              className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                                selectedCaseIdx === idx
                                  ? c.passed
                                    ? 'border-[#1e6b52] bg-[#e6f2ec] font-semibold text-[#175440]'
                                    : 'border-[#b83b3b] bg-[#fbeceb] font-semibold text-[#8f2d2d]'
                                  : 'border-[#dfd6c5] bg-[#fffdf8] font-medium text-[#5c5346] hover:border-[#b5a78f] hover:text-[#1f1b16]'
                              }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full px-keep-circle ${
                                  c.passed ? 'bg-[#1e6b52]' : 'bg-[#b83b3b]'
                                }`}
                              />
                              <span className="tabular-nums">用例 {idx + 1}</span>
                            </button>
                          ))}
                        </div>

                        {/* Active Case Detail */}
                        {activeCase && (
                          <div className="border border-[#dfd6c5] bg-[#fffdf8] p-3 font-mono text-xs space-y-2.5">
                            <div>
                              <div className="font-sans text-[11px] font-semibold text-[#6b6052] mb-1">
                                输入 (Input)
                              </div>
                              <div className="border border-[#e5ddd0] bg-[#faf6ee] px-2.5 py-1.5 text-[#1f1b16] break-all">
                                {activeCase.input}
                              </div>
                            </div>

                            {activeCase.error ? (
                              <div>
                                <div className="font-sans text-[11px] font-semibold text-[#b83b3b] mb-1">
                                  错误信息 (Error)
                                </div>
                                <div className="border border-[#e5b8b6] bg-[#fbeceb] px-2.5 py-1.5 text-[#8f2d2d] break-all whitespace-pre-wrap">
                                  {activeCase.error}
                                </div>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                  <div className="font-sans text-[11px] font-semibold text-[#1e6b52] mb-1">
                                    期望输出 (Expected)
                                  </div>
                                  <div className="border border-[#c4dfd1] bg-[#eef6f2] px-2.5 py-1.5 text-[#175440] break-all">
                                    {activeCase.expected}
                                  </div>
                                </div>
                                <div>
                                  <div
                                    className={`font-sans text-[11px] font-semibold mb-1 ${
                                      activeCase.passed ? 'text-[#1e6b52]' : 'text-[#b83b3b]'
                                    }`}
                                  >
                                    你的输出 (Actual)
                                  </div>
                                  <div
                                    className={`border px-2.5 py-1.5 break-all ${
                                      activeCase.passed
                                        ? 'border-[#c4dfd1] bg-[#eef6f2] text-[#175440]'
                                        : 'border-[#e5b8b6] bg-[#fbeceb] text-[#8f2d2d]'
                                    }`}
                                  >
                                    {activeCase.actual}
                                  </div>
                                </div>
                              </div>
                            )}

                            {activeCase.stdout && (
                              <div>
                                <div className="font-sans text-[11px] font-semibold text-[#5c5346] mb-1 flex items-center gap-1">
                                  <Terminal className="h-3 w-3" /> 控制台输出 (console.log)
                                </div>
                                <pre className="border border-[#3d372f] bg-[#1f1d1a] px-2.5 py-1.5 font-mono text-[#f4efe6] whitespace-pre-wrap break-all">
                                  {activeCase.stdout}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center border border-dashed border-[#cfc4b0] bg-[#fffdf8] py-4 text-center [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-2 [[data-px-fullscreen=true]_&]:lg:py-7">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2a251f]">
                          <PixelUiIcon name="play" size={13} />
                          <span>
                            写好代码后点击「运行判题」或按{' '}
                            <kbd className="border border-[#cfc4b0] bg-[#f1eadc] px-1.5 py-0.5 font-mono text-[11px] text-[#1f1b16]">
                              Ctrl + Enter
                            </kbd>
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#786c5c]">
                          全部测试在独立 Web Worker 沙箱内运行（支持 console.log 调试与 2000ms 死循环保护）
                        </p>
                      </div>
                    )}

                    {/* AI Code Review Panel */}
                    {aiReview && (
                      <div className="border border-[#d8cebc] border-l-[3px] border-l-[#8c5a14] bg-[#fffdf8] p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Bot className="h-4 w-4 text-[#8c5a14]" />
                            <span className="text-xs font-bold text-[#1f1b16]">
                              {aiReview.mode === 'ai' ? 'AI 大模型深度代码评审' : '本地智能代码点评'}
                            </span>
                            <span className="border border-[#e0cba3] bg-[#f6ebd4] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#6e450d]">
                              综合评分 {aiReview.score} / 100
                            </span>
                            {reviewCoinReward !== null && reviewCoinReward > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-[#8c5a14]">
                                <Sparkles className="h-3 w-3" />
                                <span>AI 点评奖励 +{reviewCoinReward}</span>
                                <PixelUiIcon name="honey" size={11} />
                                <span>已存入全镇钱包</span>
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setAiReview(null)}
                            className="text-[#786c5c] hover:text-[#1f1b16] cursor-pointer"
                            aria-label="收起代码点评"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {storageError && !judgeResult && (
                          <div className="flex items-center justify-between gap-2 border border-[#e0b8b5] bg-[#fbeceb] px-2.5 py-1.5 text-xs font-medium text-[#8f2d2d]">
                            <span>{storageError}</span>
                            <button
                              type="button"
                              onClick={() => setStorageError(null)}
                              className="shrink-0 text-[#8f2d2d] hover:opacity-75 cursor-pointer"
                              aria-label="关闭存储提示"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        <p className="text-xs text-[#2a251f] leading-relaxed">{aiReview.summary}</p>
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#1e6b52]">
                          <PixelUiIcon name="clock" size={12} />
                          <span>复杂度评估：{aiReview.complexity}</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div className="border border-[#c4dfd1] bg-[#eef6f2] p-2.5 space-y-1">
                            <div className="inline-flex items-center gap-1 font-semibold text-[#175440]">
                              <PixelUiIcon name="sparkle" size={12} />
                              <span>亮点</span>
                            </div>
                            {aiReview.strengths.map((s, i) => (
                              <div key={i} className="text-[#2a251f] leading-relaxed">
                                • {s}
                              </div>
                            ))}
                          </div>
                          <div className="border border-[#e0cba3] bg-[#faf4e6] p-2.5 space-y-1">
                            <div className="inline-flex items-center gap-1 font-semibold text-[#6e450d]">
                              <PixelUiIcon name="settings" size={12} />
                              <span>建议</span>
                            </div>
                            {aiReview.suggestions.map((s, i) => (
                              <div key={i} className="text-[#2a251f] leading-relaxed">
                                • {s}
                              </div>
                            ))}
                          </div>
                        </div>

                        {aiReview.note && (
                          <div className="text-[11px] text-[#786c5c]">{aiReview.note}</div>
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
    </div>
  );
}
