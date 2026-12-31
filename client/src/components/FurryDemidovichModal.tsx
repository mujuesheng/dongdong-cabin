import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import 'katex/dist/katex.min.css';
import {
  AlertCircle,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Cpu,
  Eye,
  FileCode2,
  Flame,
  HelpCircle,
  Lightbulb,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings2,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Trophy,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import type { CharacterConfig } from '../lib/character';
import { EDITION } from '../lib/editionConfig';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import {
  DEMIDOVICH_CHAPTERS,
  DEMIDOVICH_PROBLEMS,
  type DemidovichChapterId,
  type DemidovichProblem,
} from '../lib/demidovichBank';
import {
  AI_PROVIDER_PRESETS,
  gradeDemidovichSubmission,
  loadAiGraderConfig,
  renderMixedLatexToHtml,
  renderPureLatexToHtml,
  saveAiGraderConfig,
  type AiGraderConfig,
  type AiProviderId,
  type DemidovichGradeReport,
} from '../lib/demidovichGrader';
import {
  emitKoiBurst,
  emitKoiVictoryShower,
  renderKoiParticles,
  updateKoiParticles,
  type KoiParticle,
} from '../lib/koiParticleEngine';
import { soundEngine } from '../lib/sound';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface FurryDemidovichModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

interface ProblemRecord {
  bestScore: number;
  lastScore: number;
  passed: boolean;
  rewarded: boolean;
  sBonusClaimed?: boolean;
  attempts: number;
  updatedAt: number;
}

interface DemidovichProgressSave {
  records: Record<string, ProblemRecord>;
  drafts: Record<string, string>;
  streak?: number;
  bestStreak?: number;
  lastPassedProblemId?: string;
  lastDailyCheckinDate?: string;
  repeatPracticeDate?: string;
  repeatPracticeCount?: number;
  dailySolvedDate?: string;
  dailySolvedProblemIds?: string[];
}

interface CoinRewardItem {
  label: string;
  amount: number;
}

interface CoinRewardBreakdown {
  total: number;
  items: CoinRewardItem[];
}

interface ChapterBossMeta {
  readonly name: string;
  readonly icon: PixelUiIconName;
  readonly tagline: string;
  readonly barColor: string;
  readonly badgeCls: string;
}

const CHAPTER_BOSS_MAP: Readonly<Record<DemidovichChapterId, ChapterBossMeta>> = {
  ch1: {
    name: 'ε-δ 极限史莱姆王',
    icon: 'sparkle',
    tagline: '以严密 ε-δ 语言破除极限屏障。',
    barColor: 'bg-[#1e6b52]',
    badgeCls: 'border-[#a9cfc0] bg-[#e6f2ec] text-[#175440]',
  },
  ch2: {
    name: '莱布尼茨求导魔像',
    icon: 'shield',
    tagline: '链式法则与高阶求导是破题关键。',
    barColor: 'bg-[#3c526b]',
    badgeCls: 'border-[#c2d0de] bg-[#eaf0f6] text-[#283a4e]',
  },
  ch3: {
    name: '洛必达法则古龙',
    icon: 'skull',
    tagline: '泰勒展开与中值定理可化解未定式。',
    barColor: 'bg-[#8c5a14]',
    badgeCls: 'border-[#d6b981] bg-[#f6ebd4] text-[#6e450d]',
  },
  ch4: {
    name: '换元积分巨兽',
    icon: 'dungeon',
    tagline: '分部积分与三角代换并举，别忘不定积分常数 + C。',
    barColor: 'bg-[#5c4b7d]',
    badgeCls: 'border-[#cbc1dc] bg-[#f1edf7] text-[#453661]',
  },
  ch5: {
    name: '黎曼和星穹兽',
    icon: 'star',
    tagline: '牛顿-莱布尼茨公式与对称性直击定积分核心。',
    barColor: 'bg-[#1e6b52]',
    badgeCls: 'border-[#a9cfc0] bg-[#e6f2ec] text-[#175440]',
  },
  ch6: {
    name: '拉格朗日偏导蛛',
    icon: 'map',
    tagline: '多元全微分与隐函数求导理清偏导脉络。',
    barColor: 'bg-[#8c5a14]',
    badgeCls: 'border-[#d6b981] bg-[#f6ebd4] text-[#6e450d]',
  },
  ch7: {
    name: '格林散度风暴灵',
    icon: 'rain',
    tagline: '重积分换序与场论定理化繁为简。',
    barColor: 'bg-[#3c526b]',
    badgeCls: 'border-[#c2d0de] bg-[#eaf0f6] text-[#283a4e]',
  },
  ch8: {
    name: '傅里叶级数幻影',
    icon: 'wand',
    tagline: '审敛判别法与幂级数展开收束无穷项。',
    barColor: 'bg-[#9b4438]',
    badgeCls: 'border-[#ddb0b0] bg-[#fbeeed] text-[#8c2626]',
  },
};

const REPEAT_PRACTICE_DAILY_LIMIT = 10;
const REPEAT_PRACTICE_COIN = 4;
const S_GRADE_BONUS_COIN = 10;
const DAILY_CHECKIN_BONUS_COIN = 15;

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_DEMIDOVICH_IDS = new Set<string>(DEMIDOVICH_PROBLEMS.map((p) => p.id));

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

function getStudentMathRank(passedCount: number, totalScoreSum: number): {
  level: number;
  title: string;
  icon: PixelUiIconName;
  badgeCls: string;
} {
  const level = Math.max(1, Math.floor(totalScoreSum / 140) + 1);
  if (passedCount >= 35) {
    return {
      level,
      title: '级数宗师',
      icon: 'crown',
      badgeCls: 'text-[#fde6a8]',
    };
  }
  if (passedCount >= 16) {
    return {
      level,
      title: '积分骑士',
      icon: 'sword',
      badgeCls: 'text-[#f6e6c4]',
    };
  }
  if (passedCount >= 5) {
    return {
      level,
      title: '极限猎手',
      icon: 'bow',
      badgeCls: 'text-[#f6e6c4]',
    };
  }
  return {
    level,
    title: '微积分萌新',
    icon: 'star',
    badgeCls: 'text-[#f6e6c4]',
  };
}

const PROGRESS_STORAGE_KEY = 'dongdong_demidovich_progress_v1';

type StatusFilter = 'all' | 'todo' | 'passed' | 'wrong';
type EditorViewMode = 'split' | 'edit' | 'preview';

interface LatexSnippet {
  readonly label: string;
  readonly insert: string;
  readonly cursorBack: number;
  readonly title: string;
}

const LATEX_SNIPPETS: readonly LatexSnippet[] = [
  { label: 'a/b', insert: '\\frac{}{}', cursorBack: 3, title: '分式 \\frac{}{}' },
  { label: 'lim', insert: '\\lim_{x\\to 0}', cursorBack: 0, title: '极限 \\lim_{x\\to 0}' },
  { label: '∫', insert: '\\int_{a}^{b}', cursorBack: 0, title: '定积分 \\int_{a}^{b}' },
  { label: '∑', insert: '\\sum_{n=1}^{\\infty}', cursorBack: 0, title: '级数求和 \\sum_{n=1}^{\\infty}' },
  { label: '√', insert: '\\sqrt{}', cursorBack: 1, title: '根号 \\sqrt{}' },
  { label: 'ln', insert: '\\ln()', cursorBack: 1, title: '自然对数 \\ln()' },
  { label: 'eˣ', insert: 'e^{}', cursorBack: 1, title: '指数函数 e^{}' },
  { label: 'sin', insert: '\\sin ', cursorBack: 0, title: '正弦 \\sin' },
  { label: 'cos', insert: '\\cos ', cursorBack: 0, title: '余弦 \\cos' },
  { label: 'arctan', insert: '\\arctan ', cursorBack: 0, title: '反正切 \\arctan' },
  { label: '∞', insert: '\\infty', cursorBack: 0, title: '无穷大 \\infty' },
  { label: 'π', insert: '\\pi', cursorBack: 0, title: '圆周率 \\pi' },
  { label: '≤', insert: '\\le ', cursorBack: 0, title: '小于等于 \\le' },
  { label: '≥', insert: '\\ge ', cursorBack: 0, title: '大于等于 \\ge' },
  { label: '≠', insert: '\\neq ', cursorBack: 0, title: '不等于 \\neq' },
  { label: '∀', insert: '\\forall ', cursorBack: 0, title: '任意 \\forall' },
  { label: '∃', insert: '\\exists ', cursorBack: 0, title: '存在 \\exists' },
  { label: 'ε', insert: '\\varepsilon', cursorBack: 0, title: 'ε \\varepsilon' },
  { label: 'δ', insert: '\\delta', cursorBack: 0, title: 'δ \\delta' },
  { label: '⇒', insert: '\\Rightarrow ', cursorBack: 0, title: '推出 \\Rightarrow' },
  { label: '+ C', insert: ' + C', cursorBack: 0, title: '不定积分常数 + C' },
  { label: 'boxed', insert: '\\boxed{}', cursorBack: 1, title: '最终答案框 \\boxed{}' },
  { label: '∂', insert: '\\partial ', cursorBack: 0, title: '偏导符号 \\partial' },
  { label: '$$', insert: '\n$$\n\n$$\n', cursorBack: 4, title: '居中公式块 $$...$$' },
];

const DANGEROUS_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function loadProgressSave(): DemidovichProgressSave {
  const empty: DemidovichProgressSave = {
    records: {},
    drafts: {},
    streak: 0,
    bestStreak: 0,
    repeatPracticeCount: 0,
    dailySolvedProblemIds: [],
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return empty;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return empty;
    const obj = parsed as Partial<Record<keyof DemidovichProgressSave, unknown>>;

    const clampNonNegInt = (v: unknown): number =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
    const clampScore = (v: unknown): number =>
      typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0;

    const cleanRecords: Record<string, ProblemRecord> = {};
    if (obj.records && typeof obj.records === 'object' && !Array.isArray(obj.records)) {
      const rawRecords = obj.records as Record<string, unknown>;
      for (const key of Object.keys(rawRecords)) {
        if (
          DANGEROUS_RECORD_KEYS.has(key) ||
          !Object.prototype.hasOwnProperty.call(rawRecords, key) ||
          !VALID_DEMIDOVICH_IDS.has(key)
        ) {
          continue;
        }
        const entry = rawRecords[key];
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const rec = entry as Record<string, unknown>;
        cleanRecords[key] = {
          bestScore: clampScore(rec.bestScore),
          lastScore: clampScore(rec.lastScore),
          passed: rec.passed === true,
          rewarded: rec.rewarded === true,
          ...(typeof rec.sBonusClaimed === 'boolean' ? { sBonusClaimed: rec.sBonusClaimed } : {}),
          attempts: clampNonNegInt(rec.attempts),
          updatedAt: clampNonNegInt(rec.updatedAt),
        };
      }
    }

    const cleanDrafts: Record<string, string> = {};
    if (obj.drafts && typeof obj.drafts === 'object' && !Array.isArray(obj.drafts)) {
      const rawDrafts = obj.drafts as Record<string, unknown>;
      for (const key of Object.keys(rawDrafts)) {
        if (DANGEROUS_RECORD_KEYS.has(key) || !Object.prototype.hasOwnProperty.call(rawDrafts, key)) {
          continue;
        }
        const val = rawDrafts[key];
        if (typeof val === 'string') {
          cleanDrafts[key] = val;
        }
      }
    }

    const streak = clampNonNegInt(obj.streak);
    const bestStreak = Math.max(streak, clampNonNegInt(obj.bestStreak));
    const cleanDailySolvedIds: string[] = [];
    if (Array.isArray(obj.dailySolvedProblemIds)) {
      const seen = new Set<string>();
      for (const item of obj.dailySolvedProblemIds) {
        if (typeof item === 'string' && VALID_DEMIDOVICH_IDS.has(item) && !seen.has(item)) {
          seen.add(item);
          cleanDailySolvedIds.push(item);
        }
      }
    }

    return {
      records: cleanRecords,
      drafts: cleanDrafts,
      streak,
      bestStreak,
      lastPassedProblemId:
        typeof obj.lastPassedProblemId === 'string' &&
        VALID_DEMIDOVICH_IDS.has(obj.lastPassedProblemId)
          ? obj.lastPassedProblemId
          : undefined,
      lastDailyCheckinDate: sanitizeDateKey(obj.lastDailyCheckinDate) || undefined,
      repeatPracticeDate: sanitizeDateKey(obj.repeatPracticeDate) || undefined,
      repeatPracticeCount: clampNonNegInt(obj.repeatPracticeCount),
      dailySolvedDate: sanitizeDateKey(obj.dailySolvedDate) || undefined,
      dailySolvedProblemIds: cleanDailySolvedIds,
    };
  } catch {
    return empty;
  }
}

function saveProgressSave(data: DemidovichProgressSave): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function rewardCoinsForDifficulty(diff: DemidovichProblem['difficulty']): number {
  const map: Record<DemidovichProblem['difficulty'], number> = {
    1: 15,
    2: 20,
    3: 25,
    4: 30,
    5: 35,
  };
  return map[diff];
}

function buildAnswerTemplate(problem: DemidovichProblem): string {
  if (problem.kind === 'proof') {
    return `证明：构造辅助函数或选取定理条件如下：\n$$\n\\text{设 } ...\n$$\n验证连续性 / 可导性 / 边界条件，应用相应中值定理或判别法可得：\n$$\n...\n$$\n综上得证。`;
  }
  const constHint = problem.evalSpec?.upToConstant ? ' + C' : '';
  return `解：由题意进行化简与推导：\n$$\n\\text{原式} = ...\n$$\n故最终结果为：\n$$\n\\boxed{${constHint ? '...' + constHint : '...'}}\n$$`;
}

function gradeBadgeStyle(grade: DemidovichGradeReport['grade']): string {
  switch (grade) {
    case 'S':
      return 'border-[#c4973b] bg-[#f6ebd4] text-[#6e450d]';
    case 'A':
      return 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]';
    case 'B':
      return 'border-[#3c526b] bg-[#eaf0f6] text-[#283a4e]';
    case 'C':
      return 'border-[#8a7f6f] bg-[#efe8da] text-[#4a4237]';
    default:
      return 'border-[#c86b6b] bg-[#fbeeed] text-[#8c2626]';
  }
}

function kindLabel(kind: DemidovichProblem['kind']): { text: string; cls: string } {
  if (kind === 'proof') {
    return {
      text: '证明题',
      cls: 'border-[#c2d0de] bg-[#eaf0f6] text-[#283a4e]',
    };
  }
  if (kind === 'mixed') {
    return {
      text: '综合题',
      cls: 'border-[#d6b981] bg-[#f6ebd4] text-[#6e450d]',
    };
  }
  return {
    text: '计算题',
    cls: 'border-[#a9cfc0] bg-[#e6f2ec] text-[#175440]',
  };
}

export function FurryDemidovichModal({ open, character, onClose }: FurryDemidovichModalProps) {
  const [progress, setProgress] = useState<DemidovichProgressSave>(() => loadProgressSave());
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [aiConfig, setAiConfig] = useState<AiGraderConfig>(() => loadAiGraderConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Filters & navigation
  const [selectedChapter, setSelectedChapter] = useState<'all' | DemidovichChapterId>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDesktopViewport, setIsDesktopViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [selectedId, setSelectedId] = useState<string>(DEMIDOVICH_PROBLEMS[0].id);

  // Workspace state
  const [editorMode, setEditorMode] = useState<EditorViewMode>('split');
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [grading, setGrading] = useState(false);
  const [report, setReport] = useState<DemidovichGradeReport | null>(null);
  const [coinReward, setCoinReward] = useState<CoinRewardBreakdown | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [sessionGraded, setSessionGraded] = useState(0);
  const [sessionPassed, setSessionPassed] = useState(0);

  const progressRef = useRef(progress);
  progressRef.current = progress;
  const modalRef = useRef<HTMLDivElement | null>(null);
  const settingsDialogRef = useRef<HTMLDivElement | null>(null);
  const sidebarDialogRef = useRef<HTMLElement | null>(null);
  const backdropPointerDownRef = useRef(false);
  const settingsBackdropDownRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const celebrateCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlePoolRef = useRef<KoiParticle[]>([]);
  const rafRef = useRef<number | null>(null);
  const caretRafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const activeSubmissionSeqRef = useRef(0);
  const gradingRef = useRef(false);
  const gradeAbortRef = useRef<AbortController | null>(null);

  const abortGrading = useCallback(() => {
    if (gradeAbortRef.current) {
      gradeAbortRef.current.abort();
      gradeAbortRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (open) {
      const loadedProgress = loadProgressSave();
      progressRef.current = loadedProgress;
      setProgress(loadedProgress);
      setAiConfig(loadAiGraderConfig());
      setHoneyCoins(getTownHoneyCoins());
      setReport(null);
      setCoinReward(null);
      setShowHint(false);
      setShowSolution(false);
      setStorageError(null);
      setSessionGraded(0);
      setSessionPassed(0);
      const onCoinsChanged = () => setHoneyCoins(getTownHoneyCoins());
      const onStorage = (ev: StorageEvent) => {
        try {
          if (ev.storageArea !== window.localStorage) return;
        } catch {
          return;
        }
        if (
          ev.key === null ||
          ev.key === PROGRESS_STORAGE_KEY ||
          ev.key === 'furry_town_active_slot_v1'
        ) {
          const reloaded = loadProgressSave();
          progressRef.current = reloaded;
          setProgress(reloaded);
        }
        if (ev.key === null || ev.key === 'dongdong_demidovich_ai_cfg_v1') {
          setAiConfig(loadAiGraderConfig());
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
        abortGrading();
        activeSubmissionSeqRef.current += 1;
        gradingRef.current = false;
        setGrading(false);
        setSettingsOpen(false);
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          setSidebarOpen(false);
        }
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        if (caretRafRef.current !== null) {
          window.cancelAnimationFrame(caretRafRef.current);
          caretRafRef.current = null;
        }
        particlePoolRef.current = [];
        const celebrateCanvas = celebrateCanvasRef.current;
        if (celebrateCanvas && celebrateCanvas.width > 0 && celebrateCanvas.height > 0) {
          const ctx = celebrateCanvas.getContext('2d');
          ctx?.clearRect(0, 0, celebrateCanvas.width, celebrateCanvas.height);
        }
        const reloaded = loadProgressSave();
        progressRef.current = reloaded;
        setProgress(reloaded);
        setHoneyCoins(getTownHoneyCoins());
        setSelectedChapter('all');
        setDifficultyFilter(0);
        setStatusFilter('all');
        setSearchQuery('');
        setReport(null);
        setCoinReward(null);
        setShowHint(false);
        setShowSolution(false);
        setStorageError(null);
        setSessionGraded(0);
        setSessionPassed(0);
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
      abortGrading();
      activeSubmissionSeqRef.current += 1;
      gradingRef.current = false;
      setGrading(false);
      setReport(null);
      setCoinReward(null);
      setShowHint(false);
      setShowSolution(false);
      setSettingsOpen(false);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        particlePoolRef.current = [];
      }
      if (caretRafRef.current !== null) {
        window.cancelAnimationFrame(caretRafRef.current);
        caretRafRef.current = null;
      }
    }
  }, [open, abortGrading]);

  // Koi-particle celebration animation loop (crisp micro-pixel rendering)
  const triggerCelebration = useCallback(() => {
    const canvas = celebrateCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(240, Math.round(rect.height));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const pool = particlePoolRef.current;
    emitKoiVictoryShower(pool, w * 0.5, h * 0.42, 34);
    emitKoiBurst(pool, w * 0.28, h * 0.35, '#8c5a14', { count: 16, speed: 160, withPaw: true });
    emitKoiBurst(pool, w * 0.72, h * 0.35, '#1e6b52', { count: 16, speed: 160, withPaw: true });

    if (rafRef.current !== null) return;
    let lastTs = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      updateKoiParticles(pool, dt);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        renderKoiParticles(ctx, pool, now);
      }
      if (pool.length > 0) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = window.requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortGrading();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (caretRafRef.current !== null) {
        window.cancelAnimationFrame(caretRafRef.current);
        caretRafRef.current = null;
      }
    };
  }, [abortGrading]);

  const currentProblem = useMemo(
    () => DEMIDOVICH_PROBLEMS.find((p) => p.id === selectedId) ?? DEMIDOVICH_PROBLEMS[0],
    [selectedId]
  );

  const currentDraft = progress.drafts[currentProblem.id] ?? '';

  const updateDraft = useCallback(
    (nextText: string) => {
      const prev = progressRef.current;
      const next: DemidovichProgressSave = {
        ...prev,
        drafts: { ...prev.drafts, [currentProblem.id]: nextText },
      };
      progressRef.current = next;
      setProgress(next);
      if (!saveProgressSave(next)) {
        setStorageError('本地存档写入失败，当前答题草稿未能持久化，请检查浏览器存储空间');
      } else {
        setStorageError((cur) => (cur && cur.includes('草稿') ? null : cur));
      }
    },
    [currentProblem.id]
  );

  const filteredProblems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return DEMIDOVICH_PROBLEMS.filter((p) => {
      if (selectedChapter !== 'all' && p.chapterId !== selectedChapter) return false;
      if (difficultyFilter !== 0 && p.difficulty !== difficultyFilter) return false;
      const rec = progress.records[p.id];
      if (statusFilter === 'todo' && rec) return false;
      if (statusFilter === 'passed' && !rec?.passed) return false;
      if (statusFilter === 'wrong' && (!rec || rec.passed)) return false;
      if (q) {
        const haystack = `${p.number} ${p.title} ${p.chapterName} ${p.tags.join(' ')}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [selectedChapter, difficultyFilter, statusFilter, searchQuery, progress.records]);

  const totalPassedCount = useMemo(
    () => DEMIDOVICH_PROBLEMS.filter((p) => progress.records[p.id]?.passed).length,
    [progress.records]
  );

  const totalPassedScoreSum = useMemo(
    () =>
      DEMIDOVICH_PROBLEMS.reduce((sum, p) => {
        const rec = progress.records[p.id];
        return sum + (rec?.passed ? Math.max(60, rec.bestScore) : 0);
      }, 0),
    [progress.records]
  );

  const mathRank = useMemo(
    () => getStudentMathRank(totalPassedCount, totalPassedScoreSum),
    [totalPassedCount, totalPassedScoreSum]
  );

  const currentStreak = progress.streak ?? 0;

  const chapterPassCounts = useMemo(() => {
    const counts: Record<DemidovichChapterId, { passed: number; total: number }> = {
      ch1: { passed: 0, total: 0 },
      ch2: { passed: 0, total: 0 },
      ch3: { passed: 0, total: 0 },
      ch4: { passed: 0, total: 0 },
      ch5: { passed: 0, total: 0 },
      ch6: { passed: 0, total: 0 },
      ch7: { passed: 0, total: 0 },
      ch8: { passed: 0, total: 0 },
    };
    for (const p of DEMIDOVICH_PROBLEMS) {
      counts[p.chapterId].total++;
      if (progress.records[p.id]?.passed) {
        counts[p.chapterId].passed++;
      }
    }
    return counts;
  }, [progress.records]);

  const selectProblem = useCallback(
    (id: string) => {
      soundEngine.playClick();
      abortGrading();
      activeSubmissionSeqRef.current += 1;
      gradingRef.current = false;
      setGrading(false);
      setSelectedId(id);
      setShowHint(false);
      setShowSolution(false);
      setReport(null);
      setCoinReward(null);
      setStorageError(null);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    },
    [abortGrading]
  );

  const handleStepProblem = useCallback(
    (delta: 1 | -1) => {
      const list = filteredProblems.length > 0 ? filteredProblems : DEMIDOVICH_PROBLEMS;
      const idx = list.findIndex((p) => p.id === currentProblem.id);
      const nextIdx = idx === -1 ? 0 : (idx + delta + list.length) % list.length;
      selectProblem(list[nextIdx].id);
    },
    [filteredProblems, currentProblem.id, selectProblem]
  );

  const insertSnippet = useCallback(
    (snippet: LatexSnippet) => {
      soundEngine.playClick();
      const el = textareaRef.current;
      const current = currentDraft;
      if (!el) {
        updateDraft(current + snippet.insert);
        return;
      }
      const start = el.selectionStart ?? current.length;
      const end = el.selectionEnd ?? current.length;
      const next = current.slice(0, start) + snippet.insert + current.slice(end);
      updateDraft(next);
      const nextCaret = start + snippet.insert.length - snippet.cursorBack;
      if (caretRafRef.current !== null) {
        window.cancelAnimationFrame(caretRafRef.current);
      }
      caretRafRef.current = window.requestAnimationFrame(() => {
        caretRafRef.current = null;
        el.focus();
        el.setSelectionRange(nextCaret, nextCaret);
      });
    },
    [currentDraft, updateDraft]
  );

  const handleGrade = useCallback(async () => {
    if (gradingRef.current || grading) return;
    abortGrading();
    const controller = new AbortController();
    gradeAbortRef.current = controller;
    gradingRef.current = true;
    const seq = ++activeSubmissionSeqRef.current;
    soundEngine.playClick();
    setGrading(true);
    setCoinReward(null);
    setStorageError(null);
    try {
      const res = await gradeDemidovichSubmission(
        currentProblem,
        currentDraft,
        aiConfig,
        controller.signal
      );
      if (!mountedRef.current || seq !== activeSubmissionSeqRef.current) return;
      setReport(res);
      setSessionGraded((n) => n + 1);

      const prev = progressRef.current;
      const old = prev.records[currentProblem.id];
      const todayKey = getLocalDateKey();
      const keepRepeat = isSameOrFutureDate(prev.repeatPracticeDate, todayKey);
      const prevRepeatCount = keepRepeat ? (prev.repeatPracticeCount ?? 0) : 0;
      const keepDailySolved = isSameOrFutureDate(prev.dailySolvedDate, todayKey);
      const prevDailySolvedIds =
        keepDailySolved && Array.isArray(prev.dailySolvedProblemIds)
          ? prev.dailySolvedProblemIds
          : [];

      const rewardItems: CoinRewardItem[] = [];
      let nextStreak = prev.streak ?? 0;
      let nextBestStreak = Math.max(nextStreak, prev.bestStreak ?? 0);
      let nextLastPassedId = prev.lastPassedProblemId;
      let nextDailyDate = sanitizeDateKey(prev.lastDailyCheckinDate) || undefined;
      let nextRepeatDate = keepRepeat
        ? maxDateKey(prev.repeatPracticeDate, todayKey)
        : sanitizeDateKey(prev.repeatPracticeDate) || undefined;
      let nextRepeatCount = prevRepeatCount;
      let nextDailySolvedDate = keepDailySolved
        ? maxDateKey(prev.dailySolvedDate, todayKey)
        : sanitizeDateKey(prev.dailySolvedDate) || undefined;
      let nextDailySolvedIds = prevDailySolvedIds;

      const isFirstPass = res.passed && !old?.rewarded;
      const isNewSGrade = res.passed && res.totalScore >= 90 && !old?.sBonusClaimed;

      if (res.passed) {
        const isNewDailySolve = !prevDailySolvedIds.includes(currentProblem.id);
        if (isFirstPass || isNewDailySolve) {
          nextStreak = (prev.streak ?? 0) + 1;
          nextBestStreak = Math.max(nextBestStreak, nextStreak);
        }
        nextLastPassedId = currentProblem.id;
        nextDailySolvedDate = maxDateKey(prev.dailySolvedDate, todayKey);
        if (isNewDailySolve) {
          nextDailySolvedIds = [...prevDailySolvedIds, currentProblem.id];
        }

        if (isFirstPass) {
          rewardItems.push({
            label: `首通 ★${currentProblem.difficulty}`,
            amount: rewardCoinsForDifficulty(currentProblem.difficulty),
          });
        } else if (prevRepeatCount < REPEAT_PRACTICE_DAILY_LIMIT) {
          nextRepeatDate = maxDateKey(prev.repeatPracticeDate, todayKey);
          nextRepeatCount = prevRepeatCount + 1;
          rewardItems.push({
            label: `复习练习 (${nextRepeatCount}/${REPEAT_PRACTICE_DAILY_LIMIT})`,
            amount: REPEAT_PRACTICE_COIN,
          });
        }

        if (isNewSGrade) {
          rewardItems.push({
            label: 'S级满分奖励',
            amount: S_GRADE_BONUS_COIN,
          });
        }

        if (
          nextStreak >= 2 &&
          (isFirstPass || (isNewDailySolve && prevRepeatCount < REPEAT_PRACTICE_DAILY_LIMIT))
        ) {
          const streakCoin = 5 * Math.min(nextStreak, 6);
          rewardItems.push({
            label: `✦ ${nextStreak}连胜加成`,
            amount: streakCoin,
          });
        }

        if (canClaimDailyReward(prev.lastDailyCheckinDate, todayKey)) {
          nextDailyDate = todayKey;
          rewardItems.push({
            label: '每日首通打卡',
            amount: DAILY_CHECKIN_BONUS_COIN,
          });
        }
      } else {
        nextStreak = 0;
      }

      const passedNow = res.passed || Boolean(old?.passed);
      const nextRec: ProblemRecord = {
        bestScore: Math.max(old?.bestScore ?? 0, res.totalScore),
        lastScore: res.totalScore,
        passed: passedNow,
        rewarded: Boolean(old?.rewarded || isFirstPass),
        sBonusClaimed: Boolean(old?.sBonusClaimed || isNewSGrade),
        attempts: (old?.attempts ?? 0) + 1,
        updatedAt: Date.now(),
      };
      const nextSave: DemidovichProgressSave = {
        ...prev,
        records: { ...prev.records, [currentProblem.id]: nextRec },
        streak: nextStreak,
        bestStreak: nextBestStreak,
        lastPassedProblemId: nextLastPassedId,
        lastDailyCheckinDate: nextDailyDate,
        repeatPracticeDate: nextRepeatDate,
        repeatPracticeCount: nextRepeatCount,
        dailySolvedDate: nextDailySolvedDate,
        dailySolvedProblemIds: nextDailySolvedIds,
      };
      const totalEarned = rewardItems.reduce((sum, item) => sum + item.amount, 0);
      let persistedOk = false;
      if (!saveProgressSave(nextSave)) {
        progressRef.current = prev;
        setProgress(prev);
        setStorageError(
          totalEarned > 0
            ? '本地存档写入失败，蜜罐币奖励未发放，请检查浏览器存储空间'
            : '本地存档写入失败，本次作答记录未能保存，请检查浏览器存储空间'
        );
      } else {
        progressRef.current = nextSave;
        setProgress(nextSave);
        if (totalEarned > 0) {
          const credit = tryAddTownHoneyCoins(totalEarned, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            progressRef.current = prev;
            saveProgressSave(prev);
            setProgress(prev);
            setHoneyCoins(credit.coins);
            setStorageError('全镇钱包写入失败，本次通关进度与蜜罐币奖励已回滚，请检查浏览器存储空间');
          } else {
            setHoneyCoins(credit.coins);
            setCoinReward({ total: credit.appliedDelta, items: rewardItems });
            setStorageError(null);
            persistedOk = true;
          }
        } else {
          setStorageError(null);
          persistedOk = true;
        }
      }

      if (!persistedOk) {
        soundEngine.playHurt();
      } else {
        if (res.passed) {
          setSessionPassed((n) => n + 1);
        }
        if (res.totalScore >= 85) {
          soundEngine.playSecretUnlock();
          triggerCelebration();
        } else if (res.passed) {
          soundEngine.playHeal();
        } else {
          soundEngine.playHit();
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      if (mountedRef.current && seq === activeSubmissionSeqRef.current) {
        soundEngine.playHit();
      }
    } finally {
      if (gradeAbortRef.current === controller) {
        gradeAbortRef.current = null;
      }
      if (seq === activeSubmissionSeqRef.current) {
        gradingRef.current = false;
        if (mountedRef.current) {
          setGrading(false);
        }
      }
    }
  }, [grading, currentProblem, currentDraft, aiConfig, triggerCelebration, abortGrading]);

  // Sync mobile/desktop drawer state across the 1024px breakpoint
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      const desktop = window.innerWidth >= 1024;
      setIsDesktopViewport((prev) => {
        if (prev !== desktop) {
          setSidebarOpen(desktop);
        }
        return desktop;
      });
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open]);

  const keyDownStateRef = useRef({
    handleGrade,
    onClose,
    settingsOpen,
    sidebarOpen,
    isDesktopViewport,
  });
  keyDownStateRef.current = {
    handleGrade,
    onClose,
    settingsOpen,
    sidebarOpen,
    isDesktopViewport,
  };

  // Ctrl+Enter / Cmd+Enter shortcut to grade & Fullscreen-first Escape handling
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const {
        handleGrade: latestHandleGrade,
        onClose: latestOnClose,
        settingsOpen: latestSettingsOpen,
        sidebarOpen: latestSidebarOpen,
        isDesktopViewport: latestIsDesktopViewport,
      } = keyDownStateRef.current;
      const ownDialog =
        modalRef.current?.closest<HTMLElement>('[role="dialog"]') ?? modalRef.current;
      const activeOwnedDialog =
        (latestSettingsOpen ? settingsDialogRef.current : null) ??
        (!latestIsDesktopViewport && latestSidebarOpen ? sidebarDialogRef.current : null) ??
        ownDialog;
      if (!isElementTopmostDialog(activeOwnedDialog)) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === 'Enter') {
        if (e.repeat || latestSettingsOpen || (!latestIsDesktopViewport && latestSidebarOpen)) return;
        e.preventDefault();
        void latestHandleGrade();
        return;
      }
      if (e.key === 'Escape') {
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
                el.isContentEditable)
          );
        if (isEditable(target) || isEditable(active)) {
          e.preventDefault();
          e.stopPropagation();
          active?.blur();
          return;
        }
        if (latestSettingsOpen) {
          e.preventDefault();
          e.stopPropagation();
          setSettingsOpen(false);
          soundEngine.playClick();
          return;
        }
        if (latestSidebarOpen && typeof window !== 'undefined' && window.innerWidth < 1024) {
          e.preventDefault();
          e.stopPropagation();
          setSidebarOpen(false);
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
        latestOnClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // Memoized KaTeX HTML renderings (including inline-math problem titles)
  const problemTitleHtmlMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of DEMIDOVICH_PROBLEMS) {
      if (p.title.includes('$')) {
        map.set(p.id, renderMixedLatexToHtml(p.title).html);
      }
    }
    return map;
  }, []);
  const currentTitleHtml = problemTitleHtmlMap.get(currentProblem.id) ?? null;

  const statementRendered = useMemo(
    () => renderMixedLatexToHtml(currentProblem.statementLatex),
    [currentProblem.statementLatex]
  );
  const hintRendered = useMemo(
    () => renderMixedLatexToHtml(currentProblem.hintLatex),
    [currentProblem.hintLatex]
  );
  const solutionRendered = useMemo(
    () => renderMixedLatexToHtml(currentProblem.solutionLatex),
    [currentProblem.solutionLatex]
  );
  const answerRendered = useMemo(
    () => renderPureLatexToHtml(currentProblem.answerLatex, false),
    [currentProblem.answerLatex]
  );
  const livePreview = useMemo(() => renderMixedLatexToHtml(currentDraft), [currentDraft]);
  const reportRendered = useMemo(() => {
    if (!report) return null;
    return {
      stepResults: report.stepResults.map((sr) => ({
        hit: sr.hit,
        labelHtml: renderMixedLatexToHtml(sr.label).html,
        tipHtml: sr.tip ? renderMixedLatexToHtml(sr.tip).html : '',
      })),
      suggestionsHtml: report.suggestions.map((sug) => renderMixedLatexToHtml(sug).html),
    };
  }, [report]);

  const updateAiConfig = (patch: Partial<AiGraderConfig>) => {
    setAiConfig((prev) => {
      const next = { ...prev, ...patch };
      saveAiGraderConfig(next);
      return next;
    });
  };

  const handleSelectProvider = (provider: AiProviderId) => {
    const preset = AI_PROVIDER_PRESETS[provider];
    updateAiConfig({
      provider,
      baseUrl: preset.baseUrl,
      model: preset.model,
    });
  };

  if (!open) return null;

  const kMeta = kindLabel(currentProblem.kind);
  const currentRecord = progress.records[currentProblem.id];
  const scoreStrokeDash = report ? Math.round((report.totalScore / 100) * 213.6) : 0;

  const chapterBoss = CHAPTER_BOSS_MAP[currentProblem.chapterId];
  const chapterProgress = chapterPassCounts[currentProblem.chapterId];
  const activeDamage = report ? report.totalScore : currentRecord?.passed ? currentRecord.bestScore : 0;
  const bossHp = Math.max(0, 100 - activeDamage);
  const bossCritKill = report !== null && report.totalScore >= 85;
  const sessionPassRatePct =
    sessionGraded > 0 ? Math.round((sessionPassed / sessionGraded) * 100) : 0;

  const coachState = (() => {
    if (grading) {
      return {
        text: '正在逐行推演你的 LaTeX 公式与步骤，稍候呈现评阅结果。',
        cls: 'border-l-[#3c526b] bg-[#f1eadc] text-[#2a251f]',
      };
    }
    if (report) {
      if (report.constantCMissing) {
        return {
          text: '原函数已等价，仅遗漏不定积分常数 + C，补上即可拿到满分。',
          cls: 'border-l-[#8c5a14] bg-[#f6ebd4]/70 text-[#4a3512]',
        };
      }
      if (report.grade === 'S') {
        return {
          text: `S 级 ${report.totalScore} 分，顺利攻克「${chapterBoss.name}」，推导严密工整。`,
          cls: 'border-l-[#8c5a14] bg-[#f6ebd4]/70 text-[#4a3512]',
        };
      }
      if (report.grade === 'A') {
        return {
          text: 'A 级高分通过，推导过程清晰准确，可继续巩固连胜。',
          cls: 'border-l-[#1e6b52] bg-[#e6f2ec]/75 text-[#175440]',
        };
      }
      if (report.totalScore < 60) {
        return {
          text: '暂未通过。可先查看思路提示或插入标准答题模板，逐步拆解。',
          cls: 'border-l-[#b83b3b] bg-[#fbeeed]/75 text-[#6b2020]',
        };
      }
      return {
        text: '本题已通过。对照评分清单补齐细节，可冲击 S 级额外 +10 蜜罐币。',
        cls: 'border-l-[#1e6b52] bg-[#e6f2ec]/65 text-[#175440]',
      };
    }
    if (livePreview.errors.length > 0) {
      return {
        text: '公式中存在未闭合的花括号或 $ 符号，修正后即可正常排版。',
        cls: 'border-l-[#b83b3b] bg-[#fbeeed]/75 text-[#6b2020]',
      };
    }
    if (showHint) {
      return {
        text: '结合上方解题点拨写出关键步骤，按 Ctrl+Enter 提交评阅。',
        cls: 'border-l-[#8c5a14] bg-[#f6ebd4]/65 text-[#4a3512]',
      };
    }
    if (currentDraft.trim().length >= 20) {
      return {
        text: '推导已具雏形，完成后可按 Ctrl+Enter 提交自动评阅。',
        cls: 'border-l-[#1e6b52] bg-[#e6f2ec]/60 text-[#175440]',
      };
    }
    if (currentDraft.trim().length > 0) {
      return {
        text: '已开笔作答，建议在末行使用 \\boxed{} 标出最终结论。',
        cls: 'border-l-[#3c526b] bg-[#f1eadc] text-[#2a251f]',
      };
    }
    return {
      text: `当前课题「${chapterBoss.name}」：${chapterBoss.tagline}`,
      cls: 'border-l-[#1e6b52] bg-[#f1eadc] text-[#4a4237]',
    };
  })();

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-[74] flex items-center justify-center bg-[#18120c]/75 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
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
          onClose();
        }
      }}
    >
      <style>{`
        .editorial-surface .demi-mono {
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace !important;
        }
        .editorial-surface .demi-katex-sheet .bg-rose-950\\/50,
        .editorial-surface .demi-katex-sheet .bg-rose-950\\/60 {
          background-color: #fbeeed !important;
          border-color: #ddb0b0 !important;
          color: #8c2626 !important;
        }
        .editorial-surface .demi-katex-sheet .text-rose-200,
        .editorial-surface .demi-katex-sheet .text-rose-300 {
          color: #9e3030 !important;
        }
        .editorial-surface .demi-katex-inline .katex {
          font-size: 0.96em;
        }
      `}</style>

      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="吉米多维奇数学分析 · LaTeX 答题与 AI 自动评阅"
        className="px-modal relative h-[min(95dvh,780px)] max-h-full [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full w-full max-w-[1360px] !bg-[#f8f3e8] !text-[#1f1b16]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Koi-particle celebration overlay */}
        <canvas
          ref={celebrateCanvasRef}
          data-webgl2-ignore="true"
          className="pointer-events-none absolute inset-0 z-40 h-full w-full"
        />

        {/* ============================ HANDCRAFTED OAK HEADER ============================ */}
        <div className="px-modal-head relative z-50 flex shrink-0 flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 [@media(max-height:480px)]:py-0.5 sm:gap-2 sm:px-4 [[data-px-fullscreen=true]_&]:lg:px-4 [[data-px-fullscreen=true]_&]:lg:py-2">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-expanded={sidebarOpen}
              onClick={() => {
                soundEngine.playClick();
                setSidebarOpen((v) => !v);
              }}
              className="px-btn px-btn-icon shrink-0"
              title={sidebarOpen ? '收起题库目录' : '展开题库目录'}
              aria-label={sidebarOpen ? '收起题库目录' : '展开题库目录'}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </button>
            <PixelUiIcon name="book" size={17} className="hidden max-sm:hidden sm:inline-block" />
            <h2
              className="min-w-0 truncate text-xs sm:text-sm font-black tracking-wide text-[var(--px-head-fg)]"
              title="吉米多维奇数学分析 · LaTeX 答题与 AI 自动评阅"
            >
              吉米多维奇数学分析
            </h2>
            <span
              className={`hidden md:inline-flex shrink-0 items-center gap-1.5 text-[11px] font-bold tabular-nums whitespace-nowrap ${mathRank.badgeCls}`}
              title={`${EDITION.isPureGame && (!character.nickname || character.nickname === '东东') ? '福瑞旅人' : character.nickname || '东东'} · 数学分析段位 Lv.${mathRank.level} ${mathRank.title} · 历史最高连胜 ${progress.bestStreak ?? 0} 题`}
            >
              <span>
                已通 {totalPassedCount}/{DEMIDOVICH_PROBLEMS.length}
              </span>
              <span className="opacity-45">·</span>
              <span>
                Lv.{mathRank.level} {mathRank.title}
              </span>
            </span>
            <span className="hidden xl:inline-flex [[data-px-fullscreen=true]_&]:lg:inline-flex shrink-0 items-center text-[11px] font-bold text-[#f6e6c4]/80 whitespace-nowrap">
              · {aiConfig.mode === 'ai' ? AI_PROVIDER_PRESETS[aiConfig.provider].label : '本地符号引擎'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Session Grading Accuracy */}
            <span
              className="hidden lg:inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-bold text-[#f6e6c4]/90 tabular-nums"
              title={`本次数分自习提交评阅 ${sessionGraded} 次，通过 ${sessionPassed} 次（通过率 ${sessionPassRatePct}%）`}
            >
              <span>
                本次 {sessionPassed}/{sessionGraded} ({sessionPassRatePct}%)
              </span>
            </span>

            {/* Streak */}
            <span
              className="hidden sm:inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-bold text-[#fde6a8] tabular-nums"
              title={`当前连胜 ${currentStreak} 题 · 历史最高 ${progress.bestStreak ?? 0} 题`}
            >
              <Flame className="h-3.5 w-3.5 text-[#f6c453]" />
              <span>{currentStreak}连胜</span>
            </span>

            {/* Honey Coins Plate */}
            <div
              className="px-plate hidden sm:inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums whitespace-nowrap"
              title="首通 +15~35 蜜罐币 · S级 +10 · 连胜 +5~30 · 每日首通 +15 · 复习 +4"
            >
              <PixelUiIcon name="honey" size={13} />
              <span>{honeyCoins}</span>
            </div>

            {/* AI Engine Settings Trigger */}
            <div className="relative shrink-0">
              <button
                type="button"
                aria-expanded={settingsOpen}
                onClick={() => {
                  soundEngine.playClick();
                  if (!settingsOpen && !isDesktopViewport) {
                    setSidebarOpen(false);
                  }
                  setSettingsOpen((v) => !v);
                }}
                aria-label="AI 引擎设置"
                title="AI 引擎设置"
                className={`px-btn shrink-0 text-xs whitespace-nowrap max-sm:w-[28px] max-sm:!px-0 ${settingsOpen || aiConfig.mode === 'ai' ? 'px-btn-accent' : ''}`}
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">AI 引擎</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-close shrink-0"
              title="关闭 (Esc)"
              aria-label="关闭吉米多维奇数学分析"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ============================ EDITORIAL PAPER WORKSPACE ============================ */}
        <div className="editorial-surface relative flex flex-1 min-h-0 overflow-hidden bg-[#f8f3e8] text-[#1f1b16]">
          {/* ---------------- LEFT SIDEBAR: PRINTED PROBLEM INDEX ---------------- */}
          {sidebarOpen && (
            <div
              className="absolute inset-0 z-40 flex lg:static lg:inset-auto lg:z-auto lg:shrink-0"
              onMouseDown={(e) => {
                if (e.button === 0 && e.target === e.currentTarget) {
                  setSidebarOpen(false);
                }
              }}
            >
              <aside
                ref={sidebarDialogRef}
                role={!isDesktopViewport ? 'dialog' : undefined}
                aria-modal={!isDesktopViewport ? true : undefined}
                aria-label={!isDesktopViewport ? '吉米多维奇题单' : undefined}
                className="flex h-full w-[268px] max-w-[85vw] xl:w-[296px] [[data-px-fullscreen=true]_&]:lg:w-[316px] [[data-px-fullscreen=true]_&]:xl:w-[344px] shrink-0 flex-col border-r border-[#dfd6c5] bg-[#f1eadc] shadow-lg lg:shadow-none [@media(max-height:500px)]:overflow-y-auto"
              >
                <div className="flex shrink-0 items-center justify-between border-b border-[#dfd6c5] bg-[#e9e0cf] px-3 py-2 lg:hidden">
                  <span className="text-xs font-bold text-[#1f1b16]">吉米多维奇题单</span>
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(false)}
                    className="p-1 text-[#5c5346] hover:text-[#1f1b16] cursor-pointer"
                    aria-label="关闭题单侧栏"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {/* Search + Filters */}
              <div className="shrink-0 space-y-2 border-b border-[#dfd6c5] p-2.5 [[data-px-fullscreen=true]_&]:lg:space-y-2.5 [[data-px-fullscreen=true]_&]:lg:p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#786c5c]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="搜索吉米多维奇题目"
                    placeholder="搜题号 № / 标题 / 考点标签..."
                    className="w-full border border-[#d8cebc] bg-[#fffdf8] py-1.5 pl-8 pr-2.5 text-xs text-[#1f1b16] placeholder:text-[#8a7f6f] outline-none focus:border-[#1e6b52]"
                  />
                </div>

                {/* Chapter Tabs */}
                <div className="no-scrollbar flex flex-wrap gap-1 [@media(max-height:500px)]:flex-nowrap [@media(max-height:500px)]:overflow-x-auto">
                  <button
                    type="button"
                    aria-pressed={selectedChapter === 'all'}
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedChapter('all');
                    }}
                    className={`shrink-0 border px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                      selectedChapter === 'all'
                        ? 'border-[#1e6b52] bg-[#1e6b52] font-semibold text-[#faf6ee]'
                        : 'border-[#d8cebc] bg-[#fffdf8] text-[#4a4237] hover:border-[#1e6b52] hover:text-[#1f1b16]'
                    }`}
                  >
                    全部 {DEMIDOVICH_PROBLEMS.length}
                  </button>
                  {DEMIDOVICH_CHAPTERS.map((ch) => {
                    const st = chapterPassCounts[ch.id];
                    const active = selectedChapter === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedChapter(ch.id);
                        }}
                        title={`${ch.name}：${ch.subtitle}`}
                        className={`shrink-0 border px-1.5 py-0.5 text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                          active
                            ? 'border-[#1e6b52] bg-[#1e6b52] font-semibold text-[#faf6ee]'
                            : 'border-[#d8cebc] bg-[#fffdf8] text-[#4a4237] hover:border-[#1e6b52] hover:text-[#1f1b16]'
                        }`}
                      >
                        第{ch.index}章{' '}
                        <span
                          className={
                            active
                              ? 'opacity-90'
                              : st.passed === st.total
                                ? 'font-semibold text-[#1e6b52]'
                                : 'text-[#786c5c]'
                          }
                        >
                          {st.passed}/{st.total}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Status + Difficulty Row */}
                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['all', '全部'],
                        ['todo', '未做'],
                        ['passed', '已通'],
                        ['wrong', '错题'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={statusFilter === id}
                        onClick={() => setStatusFilter(id)}
                        className={`px-1.5 py-0.5 text-[11px] transition-colors cursor-pointer ${
                          statusFilter === id
                            ? 'bg-[#e6f2ec] font-semibold text-[#175440]'
                            : 'font-medium text-[#5c5346] hover:bg-[#e5ddd0] hover:text-[#1f1b16]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <select
                    value={difficultyFilter}
                    onChange={(e) =>
                      setDifficultyFilter(Number(e.target.value) as 0 | 1 | 2 | 3 | 4 | 5)
                    }
                    className="border border-[#d8cebc] bg-[#fffdf8] px-1.5 py-0.5 text-[11px] font-medium text-[#2a251f] outline-none focus:border-[#1e6b52]"
                    aria-label="筛选难度"
                  >
                    <option value={0} className="bg-[#fffdf8] text-[#1f1b16]">全难度</option>
                    <option value={1} className="bg-[#fffdf8] text-[#1f1b16]">★1 基础</option>
                    <option value={2} className="bg-[#fffdf8] text-[#1f1b16]">★2 标准</option>
                    <option value={3} className="bg-[#fffdf8] text-[#1f1b16]">★3 进阶</option>
                    <option value={4} className="bg-[#fffdf8] text-[#1f1b16]">★4 竞赛</option>
                    <option value={5} className="bg-[#fffdf8] text-[#1f1b16]">★5 大师</option>
                  </select>
                </div>
              </div>

              {/* Scrollable Problem Index List */}
              <div className="flex-1 overflow-y-auto divide-y divide-[#e5ddd0] [@media(max-height:500px)]:flex-none [@media(max-height:500px)]:overflow-visible">
                {filteredProblems.length === 0 ? (
                  <div className="p-5 text-center text-xs leading-relaxed text-[#786c5c]">
                    当前筛选条件下没有题目，可清空搜索词或切换筛选状态。
                  </div>
                ) : (
                  filteredProblems.map((p) => {
                    const active = p.id === currentProblem.id;
                    const rec = progress.records[p.id];
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => selectProblem(p.id)}
                        className={`w-full border-l-[3px] px-3 py-2.5 text-left transition-colors cursor-pointer [[data-px-fullscreen=true]_&]:lg:px-3.5 [[data-px-fullscreen=true]_&]:lg:py-3 ${
                          active
                            ? 'border-l-[#1e6b52] bg-[#fffdf8]'
                            : 'border-l-transparent bg-[#f1eadc] hover:bg-[#f8f3e8]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="demi-mono text-[11px] font-bold tabular-nums text-[#8c5a14]">
                            {p.number}
                          </span>
                          <div className="flex items-center gap-2 tabular-nums">
                            {rec?.passed ? (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#1e6b52]">
                                <CheckCircle2 className="h-3 w-3" />
                                {rec.bestScore}分
                              </span>
                            ) : rec ? (
                              <span className="text-[11px] font-semibold text-[#b83b3b]">
                                错题 {rec.lastScore}分
                              </span>
                            ) : null}
                            <span className="text-[11px] text-[#8c5a14]">
                              {'★'.repeat(p.difficulty)}
                            </span>
                          </div>
                        </div>
                        <div
                          className={`demi-katex-inline mt-1 text-[13px] leading-snug line-clamp-2 ${
                            active ? 'font-bold text-[#1f1b16]' : 'font-medium text-[#2a251f]'
                          }`}
                        >
                          {problemTitleHtmlMap.has(p.id) ? (
                            <span
                              dangerouslySetInnerHTML={{
                                __html: problemTitleHtmlMap.get(p.id)!,
                              }}
                            />
                          ) : (
                            p.title
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-[#786c5c]">
                          <span className="truncate">{p.chapterName}</span>
                          <span className="shrink-0">
                            {p.kind === 'proof' ? '证明' : p.kind === 'mixed' ? '综合' : '计算'}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
              </aside>
              <button
                type="button"
                aria-label="关闭题单抽屉背景"
                className="flex-1 bg-[#18120c]/55 cursor-pointer lg:hidden"
                onClick={() => setSidebarOpen(false)}
              />
            </div>
          )}

          {/* ---------------- RIGHT WORKSPACE: PRINTED MATH ANALYSIS WORKBOOK ---------------- */}
          <main className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-[#f8f3e8] px-4 py-2.5 sm:[@media(min-height:541px)]:px-5 sm:[@media(min-height:681px)]:py-3 [@media(max-height:540px)]:px-3 [@media(max-height:680px)]:py-2 space-y-3 [@media(max-height:680px)]:space-y-2 [[data-px-fullscreen=true]_&]:lg:px-8 [[data-px-fullscreen=true]_&]:lg:py-5 [[data-px-fullscreen=true]_&]:lg:space-y-5">
            {/* 0. Compact Chapter Challenge Progress Strip + Study Note */}
            <section className="border-b border-[#dfd6c5] pb-2.5 [@media(max-height:480px)]:pb-1.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <PixelUiIcon name={chapterBoss.icon} size={16} />
                  <span className="text-xs sm:text-[13px] font-bold text-[#1f1b16] truncate">
                    {chapterBoss.name}
                  </span>
                  <span
                    className={`border px-2 py-0.5 text-[11px] font-medium tabular-nums ${chapterBoss.badgeCls}`}
                  >
                    本章进度 {chapterProgress.passed}/{chapterProgress.total}
                  </span>
                  {report !== null ? (
                    bossCritKill ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8c5a14]">
                        <PixelUiIcon name="sword" size={12} />
                        <span>高分攻克</span>
                      </span>
                    ) : report.totalScore > 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-[#1e6b52]">
                        <PixelUiIcon name="sparkle" size={12} />
                        <span>本次得分 {report.totalScore}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#b83b3b]">
                        <PixelUiIcon name="shield" size={12} />
                        <span>暂未得分</span>
                      </span>
                    )
                  ) : currentRecord?.passed ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-[#1e6b52]">
                      <Swords className="h-3 w-3" /> 历史最高 {currentRecord.bestScore} 分
                    </span>
                  ) : null}
                </div>

                {/* Boss HP / Resistance Gauge */}
                <div className="flex items-center gap-2.5 w-full sm:w-auto sm:min-w-[210px] [[data-px-fullscreen=true]_&]:lg:min-w-[250px]">
                  <span className="text-[11px] font-semibold tracking-wide text-[#5c5346] shrink-0">
                    BOSS HP
                  </span>
                  <div className="h-1.5 flex-1 bg-[#e5ddd0] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        bossHp <= 15 ? 'bg-[#8c5a14]' : chapterBoss.barColor
                      }`}
                      style={{ width: `${bossHp}%` }}
                    />
                  </div>
                  <span className="demi-mono text-[11px] font-bold tabular-nums text-[#5c5346] shrink-0 w-[48px] text-right">
                    {bossHp}/100
                  </span>
                </div>
              </div>

              {/* Calm Editorial Study Coach Note */}
              <div
                className={`flex [@media(max-height:680px)]:hidden items-start gap-2 border-l-[3px] px-3 py-1.5 text-xs leading-snug transition-colors ${coachState.cls}`}
              >
                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#5c5346]">
                  <PixelUiIcon name="paw" size={12} />
                  <span>陪学小福瑞：</span>
                </span>
                <span className="min-w-0 flex-1 break-words">{coachState.text}</span>
              </div>
            </section>

            {/* 1. Problem Statement Section */}
            <section className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="demi-mono border border-[#d6b981] bg-[#f6ebd4] px-2 py-0.5 font-bold tabular-nums text-[#6e450d]">
                    {currentProblem.number}
                  </span>
                  <span className="font-medium text-[#5c5346]">{currentProblem.chapterName}</span>
                  <span className="text-[#c5b9a5]">·</span>
                  <span className={`border px-2 py-0.5 text-[11px] font-semibold ${kMeta.cls}`}>
                    {kMeta.text}
                  </span>
                  <span
                    className="inline-flex items-center gap-0.5 text-[#8c5a14]"
                    title={`难度 ${currentProblem.difficulty}/5 · 首通奖励 +${rewardCoinsForDifficulty(currentProblem.difficulty)} 蜜罐币`}
                  >
                    {Array.from({ length: currentProblem.difficulty }).map((_, i) => (
                      <Star key={i} className="h-3 w-3 fill-[#c48d2c] text-[#8c5a14]" />
                    ))}
                    <span className="ml-1 inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums text-[#8c5a14]">
                      +{rewardCoinsForDifficulty(currentProblem.difficulty)}
                      <PixelUiIcon name="honey" size={11} />
                    </span>
                  </span>
                </div>

                <div className="inline-flex items-center border border-[#d8cebc] bg-[#fffdf8]">
                  <button
                    type="button"
                    onClick={() => handleStepProblem(-1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#4a4237] hover:bg-[#f1eadc] hover:text-[#1f1b16] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>上一题</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepProblem(1)}
                    className="inline-flex items-center gap-1 border-l border-[#d8cebc] px-2.5 py-1 text-xs font-medium text-[#4a4237] hover:bg-[#f1eadc] hover:text-[#1f1b16] transition-colors cursor-pointer"
                  >
                    <span>下一题</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <h3 className="demi-katex-inline flex items-center gap-2.5 flex-wrap text-base sm:text-[17px] [[data-px-fullscreen=true]_&]:lg:text-xl font-bold tracking-tight text-[#1f1b16]">
                {currentTitleHtml ? (
                  <span dangerouslySetInnerHTML={{ __html: currentTitleHtml }} />
                ) : (
                  <span>{currentProblem.title}</span>
                )}
                {currentRecord?.passed && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-[#1e6b52]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> 已通关（最高 {currentRecord.bestScore} 分）
                  </span>
                )}
              </h3>

              {/* KaTeX Rendered Problem Statement */}
              <div
                className="demi-katex-sheet overflow-x-auto border border-[#dfd6c5] bg-[#fffdf8] px-3.5 py-2.5 text-[14.5px] leading-[1.75] text-[#1f1b16] [[data-px-fullscreen=true]_&]:lg:px-5 [[data-px-fullscreen=true]_&]:lg:py-4"
                dangerouslySetInnerHTML={{ __html: statementRendered.html }}
              />

              {/* Tags + Hint Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#786c5c]">
                  {currentProblem.tags.map((tag) => (
                    <span key={tag} className="font-medium">
                      #{tag}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  aria-expanded={showHint}
                  onClick={() => {
                    soundEngine.playClick();
                    setShowHint((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    showHint
                      ? 'border-[#8c5a14] bg-[#f6ebd4] text-[#6e450d]'
                      : 'border-[#d8cebc] bg-[#fffdf8] text-[#4a4237] hover:border-[#8c5a14] hover:text-[#6e450d]'
                  }`}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>{showHint ? '隐藏思路提示' : '查看思路提示'}</span>
                </button>
              </div>

              {showHint && (
                <div className="demi-katex-sheet overflow-x-auto border-l-[3px] border-[#8c5a14] bg-[#f6ebd4]/65 px-4 py-3 text-[13px] leading-[1.8] text-[#2a251f]">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#6e450d]">
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>解题点拨</span>
                  </div>
                  <div dangerouslySetInnerHTML={{ __html: hintRendered.html }} />
                </div>
              )}
            </section>

            {/* 2. LaTeX Quick Formula Keypad + Editor + Real-time Preview */}
            <section className="border-t border-[#dfd6c5] pt-2.5 space-y-2">
              {/* Toolbar Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="flex items-center gap-1.5 text-[13px] font-bold text-[#1f1b16]">
                    <FileCode2 className="h-4 w-4 text-[#1e6b52]" />
                    <span>LaTeX 答题区</span>
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs text-[#786c5c]">
                    <span>支持</span>
                    <code className="demi-mono border border-[#dfd6c5] bg-[#f1eadc] px-1 text-[11px] font-medium text-[#2a251f]">
                      $...$
                    </code>
                    <span>行内与</span>
                    <code className="demi-mono border border-[#dfd6c5] bg-[#f1eadc] px-1 text-[11px] font-medium text-[#2a251f]">
                      $$...$$
                    </code>
                    <span>居中公式</span>
                  </span>

                  {/* Live KaTeX Syntax Status */}
                  {currentDraft.trim().length > 0 &&
                    (livePreview.errors.length === 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1e6b52]">
                        <CheckCircle2 className="h-3.5 w-3.5" /> KaTeX 语法正常
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-[#b83b3b]"
                        title={livePreview.errors[0]}
                      >
                        <AlertCircle className="h-3.5 w-3.5" /> {livePreview.errors.length} 处公式语法待修正
                      </span>
                    ))}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      abortGrading();
                      activeSubmissionSeqRef.current += 1;
                      gradingRef.current = false;
                      setGrading(false);
                      setReport(null);
                      setCoinReward(null);
                      updateDraft(buildAnswerTemplate(currentProblem));
                    }}
                    className="inline-flex items-center gap-1.5 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1 text-xs font-medium text-[#2a251f] hover:border-[#1e6b52] hover:text-[#175440] transition-colors cursor-pointer"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-[#1e6b52]" />
                    <span>插入标准答题模板</span>
                  </button>

                  {currentDraft.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        abortGrading();
                        activeSubmissionSeqRef.current += 1;
                        gradingRef.current = false;
                        setGrading(false);
                        setReport(null);
                        setCoinReward(null);
                        updateDraft('');
                        textareaRef.current?.focus();
                      }}
                      className="inline-flex items-center gap-1 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1 text-xs font-medium text-[#5c5346] hover:border-[#b83b3b] hover:text-[#b83b3b] transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>清空</span>
                    </button>
                  )}

                  {/* View Mode Switcher */}
                  <div
                    role="group"
                    aria-label="编辑视图切换"
                    className="inline-flex border border-[#d8cebc] bg-[#fffdf8] text-xs"
                  >
                    <button
                      type="button"
                      aria-pressed={editorMode === 'split'}
                      onClick={() => setEditorMode('split')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                        editorMode === 'split'
                          ? 'bg-[#1e6b52] font-semibold text-[#faf6ee]'
                          : 'text-[#5c5346] hover:bg-[#f1eadc] hover:text-[#1f1b16]'
                      }`}
                    >
                      <Columns2 className="h-3.5 w-3.5" />
                      <span>分栏</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={editorMode === 'edit'}
                      onClick={() => setEditorMode('edit')}
                      className={`border-l border-[#d8cebc] px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                        editorMode === 'edit'
                          ? 'bg-[#1e6b52] font-semibold text-[#faf6ee]'
                          : 'text-[#5c5346] hover:bg-[#f1eadc] hover:text-[#1f1b16]'
                      }`}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      aria-pressed={editorMode === 'preview'}
                      onClick={() => setEditorMode('preview')}
                      className={`inline-flex items-center gap-1 border-l border-[#d8cebc] px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                        editorMode === 'preview'
                          ? 'bg-[#1e6b52] font-semibold text-[#faf6ee]'
                          : 'text-[#5c5346] hover:bg-[#f1eadc] hover:text-[#1f1b16]'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>预览</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 24-Key Tactile Cream LaTeX Formula Keypad */}
              <div className="no-scrollbar flex flex-nowrap overflow-x-auto lg:flex-wrap lg:overflow-visible gap-1 border border-[#dfd6c5] bg-[#f1eadc] p-1.5 [[data-px-fullscreen=true]_&]:lg:gap-1.5 [[data-px-fullscreen=true]_&]:lg:p-2.5">
                {LATEX_SNIPPETS.map((sn) => (
                  <button
                    key={sn.label}
                    type="button"
                    onClick={() => insertSnippet(sn)}
                    title={sn.title}
                    className="demi-mono shrink-0 border border-[#d8cebc] border-b-2 border-b-[#c5b69d] bg-[#fffdf8] px-1.5 py-0.5 text-xs font-semibold text-[#1f1b16] hover:border-[#1e6b52] hover:bg-[#e6f2ec] hover:text-[#175440] active:translate-y-[1px] transition-colors cursor-pointer [[data-px-fullscreen=true]_&]:lg:px-2.5 [[data-px-fullscreen=true]_&]:lg:py-1"
                  >
                    {sn.label}
                  </button>
                ))}
              </div>

              {/* Split Editor + Live KaTeX Preview Paper Panes */}
              <div
                className={`grid gap-2.5 [[data-px-fullscreen=true]_&]:lg:gap-4 ${
                  editorMode === 'split' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {editorMode !== 'preview' && (
                  <div className="flex min-w-0 flex-col border border-[#d8cebc] bg-[#fffdf8] focus-within:border-[#1e6b52] transition-colors">
                    <div className="flex items-center justify-between border-b border-[#ebe3d4] bg-[#faf6ee] px-3 py-1 text-[11px] font-medium text-[#786c5c]">
                      <span>LaTeX 源码编辑</span>
                      <span className="tabular-nums">{currentDraft.length} 字符</span>
                    </div>
                    <textarea
                      ref={textareaRef}
                      value={currentDraft}
                      onChange={(e) => updateDraft(e.target.value)}
                      aria-label="LaTeX 答题编辑器"
                      rows={4}
                      spellCheck={false}
                      placeholder={
                        currentProblem.kind === 'proof'
                          ? '在此输入你的证明步骤与 LaTeX 公式（例如：设 $g(x)=...$，由罗尔定理得...）'
                          : '在此输入你的推导步骤与最终结论（建议用 \\boxed{...} 框出最终结果，例如：$$\\lim_{x\\to 0}... = \\boxed{\\frac{1}{2}}$$）'
                      }
                      className="demi-mono min-h-[84px] sm:[@media(min-height:481px)]:min-h-[104px] [@media(max-height:480px)]:min-h-[68px] [[data-px-fullscreen=true]_&]:lg:min-h-[260px] [[data-px-fullscreen=true]_&]:lg:text-sm w-full flex-1 resize-y bg-[#fffdf8] p-2.5 sm:p-3 text-[13px] leading-[1.7] text-[#1f1b16] placeholder:text-[#8a7f6f] outline-none"
                    />
                  </div>
                )}

                {editorMode !== 'edit' && (
                  <div className="flex min-w-0 flex-col min-h-[84px] sm:[@media(min-height:481px)]:min-h-[104px] [@media(max-height:480px)]:min-h-[68px] [[data-px-fullscreen=true]_&]:lg:min-h-[260px] border border-[#d8cebc] bg-[#fffdf8]">
                    <div className="flex items-center justify-between border-b border-[#ebe3d4] bg-[#faf6ee] px-3 py-1 text-[11px] font-medium text-[#786c5c]">
                      <span>实时 KaTeX 渲染预览</span>
                      <span
                        className={
                          livePreview.errors.length === 0 ? 'text-[#1e6b52]' : 'text-[#b83b3b] font-semibold'
                        }
                      >
                        {livePreview.errors.length === 0 ? '实时同步中' : '发现公式语法异常'}
                      </span>
                    </div>
                    {currentDraft.trim().length === 0 ? (
                      <div className="flex flex-1 items-center justify-center p-3 text-center text-xs text-[#8a7f6f]">
                        在左侧输入 LaTeX 或点击上方公式按键，此处将实时渲染排版。
                      </div>
                    ) : (
                      <div
                        className="demi-katex-sheet flex-1 overflow-x-auto p-3 text-[14px] leading-[1.8] text-[#1f1b16]"
                        dangerouslySetInnerHTML={{ __html: livePreview.html }}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Action Row */}
              <div className="sticky bottom-0 z-10 -mx-4 sm:[@media(min-height:541px)]:-mx-5 [@media(max-height:540px)]:-mx-3 [[data-px-fullscreen=true]_&]:lg:-mx-8 border-t border-[#dfd6c5] bg-[#f8f3e8]/96 px-4 py-1.5 sm:[@media(min-height:541px)]:px-5 [@media(max-height:540px)]:px-3 [[data-px-fullscreen=true]_&]:lg:px-8 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    disabled={grading}
                    onClick={() => void handleGrade()}
                    className="inline-flex items-center gap-2 bg-[#1e6b52] hover:bg-[#175440] disabled:opacity-55 px-4 py-1.5 text-xs sm:text-[13px] font-semibold text-[#faf6ee] transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Bot className="h-4 w-4" />
                    <span>{grading ? '正在评阅中...' : 'AI 自动评阅'}</span>
                    <span className="hidden sm:inline border border-[#faf6ee]/30 px-1.5 py-0.5 text-[11px] font-medium opacity-90">
                      Ctrl+Enter
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-expanded={showSolution}
                    onClick={() => {
                      soundEngine.playClick();
                      setShowSolution((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1.5 border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      showSolution
                        ? 'border-[#1e6b52] bg-[#e6f2ec] font-semibold text-[#175440]'
                        : 'border-[#d8cebc] bg-[#fffdf8] text-[#2a251f] hover:border-[#1e6b52] hover:text-[#175440]'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{showSolution ? '收起标准分步解析' : '查看标准分步解析'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleStepProblem(1)}
                  className="inline-flex items-center gap-1 border border-[#d8cebc] bg-[#fffdf8] px-3.5 py-1.5 text-xs font-medium text-[#2a251f] hover:border-[#1e6b52] hover:text-[#175440] transition-colors cursor-pointer"
                >
                  <span>挑战下一题</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </section>

            {storageError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 border border-[#c86b6b] bg-[#fbeeed] px-3.5 py-2.5 text-xs font-medium text-[#8c2626]"
              >
                <span className="inline-flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{storageError}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setStorageError(null)}
                  className="shrink-0 text-[#8c2626] hover:opacity-75 cursor-pointer"
                  aria-label="关闭存储提示"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* 3. AI Grading Report Card */}
            {report && (
              <section
                className={`border bg-[#fffdf8] p-4 sm:p-5 space-y-4 ${
                  report.passed ? 'border-[#1e6b52]/65' : 'border-[#c86b6b]/75'
                }`}
              >

                {/* Honey Coin Reward Breakdown Banner */}
                {coinReward !== null && coinReward.total > 0 && (
                  <div className="border border-[#d6b981] bg-[#f6ebd4] px-4 py-3 tabular-nums">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs sm:text-[13px] font-bold text-[#6e450d]">
                        <Trophy className="h-4 w-4 text-[#8c5a14]" />
                        <span className="inline-flex items-center gap-1">
                          获得 +{coinReward.total} <PixelUiIcon name="honey" size={13} /> 已存入全镇钱包
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#6e450d]">
                        <span>全镇余额：{honeyCoins}</span>
                        <PixelUiIcon name="honey" size={12} />
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {coinReward.items.map((item, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 border border-[#dfc89b] bg-[#fffdf8] px-2 py-0.5 text-[11px] font-medium text-[#5c4218]"
                        >
                          <span>{item.label}</span>
                          <span className="inline-flex items-center gap-0.5 font-semibold text-[#8c5a14]">
                            +{item.amount}
                            <PixelUiIcon name="honey" size={11} />
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Score Ring + Verdict + Equivalence Status */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    {/* Circular Score Gauge */}
                    <div className="relative h-20 w-20 shrink-0">
                      <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
                        <circle
                          cx="40"
                          cy="40"
                          r="34"
                          fill="none"
                          stroke="#e5ddd0"
                          strokeWidth="6"
                        />
                        <circle
                          cx="40"
                          cy="40"
                          r="34"
                          fill="none"
                          stroke={
                            report.totalScore >= 85
                              ? '#8c5a14'
                              : report.passed
                                ? '#1e6b52'
                                : '#b83b3b'
                          }
                          strokeWidth="6"
                          strokeLinecap="round"
                          strokeDasharray={`${scoreStrokeDash} 214`}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center tabular-nums">
                        <span className="text-xl font-bold text-[#1f1b16] tabular-nums">
                          {report.totalScore}
                        </span>
                        <span className="text-[11px] font-medium text-[#786c5c]">/ 100</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`border px-2 py-0.5 text-xs font-bold ${gradeBadgeStyle(report.grade)}`}
                        >
                          {report.grade} 级
                        </span>
                        <span className="text-sm sm:text-base font-bold text-[#1f1b16]">
                          {report.verdictTitle}
                        </span>
                      </div>
                      <p className="text-[13px] leading-relaxed text-[#4a4237]">{report.summary}</p>
                      <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
                        {report.aiNote && (
                          <span className="inline-flex items-center gap-1 font-medium text-[#3c526b]">
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>{report.aiNote}</span>
                          </span>
                        )}

                        {report.finalAnswerMatched === true && !report.constantCMissing && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#1e6b52]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> 符号数值等价检验通过
                          </span>
                        )}
                        {report.finalAnswerMatched === true && report.constantCMissing && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#8c5a14]">
                            <AlertCircle className="h-3.5 w-3.5" /> 原函数等价，遗漏 + C（-5分）
                          </span>
                        )}
                        {report.finalAnswerMatched === false && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#b83b3b]">
                            <XCircle className="h-3.5 w-3.5" /> 最终结论与标准解不等价
                          </span>
                        )}
                        {report.finalAnswerMatched === null && (
                          <span className="font-medium text-[#5c5346]">
                            证明/分析题 · 按步骤细则评阅
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4-Dimension Breakdown Bars */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 border-y border-[#ebe3d4] py-3">
                  {(
                    [
                      { label: '思路方法', val: report.breakdown.method, max: 25, bar: 'bg-[#3c526b]' },
                      { label: '关键步骤', val: report.breakdown.steps, max: 30, bar: 'bg-[#1e6b52]' },
                      { label: '结论正确性', val: report.breakdown.answer, max: 35, bar: 'bg-[#1e6b52]' },
                      { label: 'LaTeX 规范', val: report.breakdown.latex, max: 10, bar: 'bg-[#8c5a14]' },
                    ] as const
                  ).map((dim) => (
                    <div key={dim.label} className="space-y-1.5 px-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#5c5346]">{dim.label}</span>
                        <span className="font-bold text-[#1f1b16] tabular-nums">
                          {dim.val}/{dim.max}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[#e5ddd0] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${dim.bar}`}
                          style={{ width: `${Math.round((dim.val / dim.max) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Step-by-Step Rubric Checklist + Suggestions */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1f1b16]">
                      <PixelUiIcon name="notes" size={13} />
                      <span>关键步骤评分清单</span>
                    </div>
                    <div className="divide-y divide-[#ebe3d4] border-t border-[#ebe3d4]">
                      {(reportRendered?.stepResults ?? []).map((sr, idx) => (
                        <div key={idx} className="flex items-start gap-2 py-2 text-xs">
                          {sr.hit ? (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1e6b52]" />
                          ) : (
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8c5a14]" />
                          )}
                          <div className="min-w-0 flex-1 overflow-x-auto">
                            <div
                              className={
                                sr.hit ? 'font-semibold text-[#175440]' : 'font-semibold text-[#1f1b16]'
                              }
                            >
                              <span
                                className="demi-katex-inline"
                                dangerouslySetInnerHTML={{ __html: sr.labelHtml }}
                              />
                            </div>
                            {sr.tipHtml && (
                              <div className="mt-0.5 text-[11px] leading-relaxed text-[#5c5346]">
                                <span
                                  className="demi-katex-inline"
                                  dangerouslySetInnerHTML={{ __html: sr.tipHtml }}
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 lg:border-l lg:border-[#ebe3d4] lg:pl-5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6e450d]">
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>教授改进建议</span>
                    </div>
                    <ul className="divide-y divide-[#ebe3d4] border-t border-[#ebe3d4] text-xs leading-relaxed text-[#2a251f]">
                      {(reportRendered?.suggestionsHtml ?? []).map((sugHtml, idx) => (
                        <li key={idx} className="flex items-start gap-2 py-2">
                          <span className="shrink-0 font-bold text-[#8c5a14]">•</span>
                          <span
                            className="demi-katex-inline min-w-0 flex-1 overflow-x-auto"
                            dangerouslySetInnerHTML={{ __html: sugHtml }}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            )}

            {/* 4. Official Step-by-Step Solution Sheet */}
            {showSolution && (
              <section className="border border-[#a9cfc0] bg-[#fffdf8] p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-2.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#175440]">
                    <BookOpen className="h-4 w-4 text-[#1e6b52]" />
                    <span>标准分步解析 · {currentProblem.number}</span>
                  </div>
                  <div className="demi-katex-sheet flex max-w-full items-center gap-2 overflow-x-auto border border-[#a9cfc0] bg-[#e6f2ec] px-3 py-1 text-xs">
                    <span className="shrink-0 font-semibold text-[#175440]">标准结论：</span>
                    <span
                      className="text-[#1f1b16]"
                      dangerouslySetInnerHTML={{ __html: answerRendered.html }}
                    />
                  </div>
                </div>

                <div
                  className="demi-katex-sheet overflow-x-auto text-[14px] leading-[1.85] text-[#1f1b16]"
                  dangerouslySetInnerHTML={{ __html: solutionRendered.html }}
                />
              </section>
            )}
          </main>
        </div>

        {/* AI Engine Settings Modal-Root Overlay (centered & unclipped on all viewports) */}
        {settingsOpen && (
          <div
            data-no-fullscreen="true"
            className="absolute inset-0 z-50 flex items-center justify-center bg-[#18120c]/45 p-2 sm:p-4"
            onMouseDown={(e) => {
              settingsBackdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
            }}
            onClick={(e) => {
              e.stopPropagation();
              const shouldClose = settingsBackdropDownRef.current && e.target === e.currentTarget;
              settingsBackdropDownRef.current = false;
              if (shouldClose) {
                soundEngine.playClick();
                setSettingsOpen(false);
              }
            }}
          >
            <div
              ref={settingsDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="AI 引擎设置"
              data-no-fullscreen="true"
              className="editorial-surface flex max-h-full w-full max-w-[376px] flex-col border border-[#b5a78f] bg-[#fffdf8] p-4 text-[#1f1b16] shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex shrink-0 items-center justify-between border-b border-[#e5ddd0] pb-2.5">
                <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#1f1b16]">
                  <Bot className="h-4 w-4 text-[#1e6b52]" />
                  <span>AI 评阅引擎设置</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="关闭 AI 引擎设置"
                  className="flex h-6 w-6 items-center justify-center border border-[#d8cebc] bg-[#f8f3e8] text-[#5c5346] hover:border-[#1e6b52] hover:text-[#1f1b16] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
                {/* Mode Switch */}
                <div className="mb-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={aiConfig.mode === 'local'}
                    onClick={() => updateAiConfig({ mode: 'local' })}
                    className={`border p-2.5 text-left transition-colors cursor-pointer ${
                      aiConfig.mode === 'local'
                        ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                        : 'border-[#d8cebc] bg-[#f8f3e8] text-[#4a4237] hover:border-[#1e6b52]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Cpu className="h-3.5 w-3.5 text-[#1e6b52]" />
                      <span>本地数学引擎</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#5c5346]">
                      免配置离线可用，12 点符号数值等价检验
                    </p>
                  </button>

                  <button
                    type="button"
                    aria-pressed={aiConfig.mode === 'ai'}
                    onClick={() => updateAiConfig({ mode: 'ai' })}
                    className={`border p-2.5 text-left transition-colors cursor-pointer ${
                      aiConfig.mode === 'ai'
                        ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                        : 'border-[#d8cebc] bg-[#f8f3e8] text-[#4a4237] hover:border-[#1e6b52]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Sparkles className="h-3.5 w-3.5 text-[#8c5a14]" />
                      <span>大模型 AI 评阅</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#5c5346]">
                      DeepSeek / OpenAI / Gemini 深度证明批改（失败回退本地）
                    </p>
                  </button>
                </div>

                {aiConfig.mode === 'ai' && (
                  <div className="space-y-3 border-t border-[#e5ddd0] pt-3">
                    <div>
                      <div
                        id="demidovich-ai-provider-label"
                        className="mb-1.5 block text-xs font-semibold text-[#2a251f]"
                      >
                        模型服务商预设
                      </div>
                      <div
                        role="group"
                        aria-labelledby="demidovich-ai-provider-label"
                        className="grid grid-cols-2 gap-1.5"
                      >
                        {(Object.keys(AI_PROVIDER_PRESETS) as AiProviderId[]).map((pid) => (
                          <button
                            key={pid}
                            type="button"
                            aria-pressed={aiConfig.provider === pid}
                            onClick={() => handleSelectProvider(pid)}
                            className={`border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                              aiConfig.provider === pid
                                ? 'border-[#1e6b52] bg-[#e6f2ec] font-semibold text-[#175440]'
                                : 'border-[#d8cebc] bg-[#f8f3e8] text-[#4a4237] hover:border-[#1e6b52]'
                            }`}
                          >
                            {AI_PROVIDER_PRESETS[pid].label}
                          </button>
                        ))}
                      </div>
                      <p className="mt-1.5 text-[11px] text-[#786c5c]">
                        {AI_PROVIDER_PRESETS[aiConfig.provider].hint}
                      </p>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label
                          htmlFor="demidovich-ai-apikey"
                          className="block text-xs font-semibold text-[#2a251f]"
                        >
                          API Key（仅保存在本地浏览器 localStorage）
                        </label>
                        <button
                          type="button"
                          onClick={() => updateAiConfig({ apiKey: '' })}
                          disabled={!aiConfig.apiKey}
                          className="shrink-0 border border-[#cfc4b0] bg-[#f8f3e8] px-1.5 py-0.5 text-[10px] font-semibold text-[#5c5346] transition-colors hover:border-[#b83b3b] hover:text-[#8c2626] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                        >
                          清空密钥
                        </button>
                      </div>
                      <input
                        id="demidovich-ai-apikey"
                        type="password"
                        autoComplete="new-password"
                        spellCheck={false}
                        value={aiConfig.apiKey}
                        onChange={(e) => updateAiConfig({ apiKey: e.target.value })}
                        placeholder="sk-... 或 AIza..."
                        className="demi-mono w-full border border-[#cfc4b0] bg-[#fffdf8] px-2.5 py-1.5 text-xs text-[#1f1b16] placeholder:text-[#8a7f6f] outline-none focus:border-[#1e6b52]"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      <div>
                        <label
                          htmlFor="demidovich-ai-baseurl"
                          className="mb-1 block text-xs font-semibold text-[#2a251f]"
                        >
                          API Base URL
                        </label>
                        <input
                          id="demidovich-ai-baseurl"
                          type="text"
                          value={aiConfig.baseUrl}
                          onChange={(e) => updateAiConfig({ baseUrl: e.target.value })}
                          className="demi-mono w-full border border-[#cfc4b0] bg-[#fffdf8] px-2.5 py-1.5 text-[11px] text-[#1f1b16] outline-none focus:border-[#1e6b52]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="demidovich-ai-model"
                          className="mb-1 block text-xs font-semibold text-[#2a251f]"
                        >
                          Model 名称
                        </label>
                        <input
                          id="demidovich-ai-model"
                          type="text"
                          value={aiConfig.model}
                          onChange={(e) => updateAiConfig({ model: e.target.value })}
                          className="demi-mono w-full border border-[#cfc4b0] bg-[#fffdf8] px-2.5 py-1.5 text-[11px] text-[#1f1b16] outline-none focus:border-[#1e6b52]"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-3 flex shrink-0 items-center justify-between border-t border-[#e5ddd0] pt-2.5 text-[11px] text-[#786c5c]">
                <span>配置自动保存于本地</span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="bg-[#1e6b52] px-3 py-1 text-xs font-semibold text-[#faf6ee] hover:bg-[#175440] transition-colors cursor-pointer"
                >
                  完成
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
