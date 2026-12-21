import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { addTownHoneyCoins, getTownHoneyCoins } from '../lib/townEconomy';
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
  readonly barGradient: string;
  readonly badgeCls: string;
}

const CHAPTER_BOSS_MAP: Readonly<Record<DemidovichChapterId, ChapterBossMeta>> = {
  ch1: {
    name: 'ε-δ 极限史莱姆王',
    icon: 'sparkle',
    tagline: '用严密 ε-δ 语言击碎它的弹性护盾！',
    barGradient: 'from-emerald-400 via-teal-400 to-cyan-400',
    badgeCls: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
  },
  ch2: {
    name: '莱布尼茨求导魔像',
    icon: 'shield',
    tagline: '链式法则与高阶导数是它的致命弱点！',
    barGradient: 'from-sky-400 via-blue-400 to-indigo-400',
    badgeCls: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
  },
  ch3: {
    name: '洛必达法则古龙',
    icon: 'skull',
    tagline: '泰勒展开与中值定理可破除古龙结界！',
    barGradient: 'from-amber-400 via-orange-400 to-rose-400',
    badgeCls: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  },
  ch4: {
    name: '换元积分巨兽',
    icon: 'dungeon',
    tagline: '分部积分配三角代换，别忘了尾巴 + C！',
    barGradient: 'from-violet-400 via-purple-400 to-fuchsia-400',
    badgeCls: 'border-violet-400/50 bg-violet-500/15 text-violet-200',
  },
  ch5: {
    name: '黎曼和星穹兽',
    icon: 'star',
    tagline: '牛顿-莱布尼茨公式直击星穹核心！',
    barGradient: 'from-indigo-400 via-sky-400 to-cyan-300',
    badgeCls: 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200',
  },
  ch6: {
    name: '拉格朗日偏导蛛',
    icon: 'map',
    tagline: '多元全微分与隐函数求导斩断蛛网！',
    barGradient: 'from-fuchsia-400 via-pink-400 to-rose-400',
    badgeCls: 'border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-200',
  },
  ch7: {
    name: '格林散度风暴灵',
    icon: 'rain',
    tagline: '重积分换序与场论定理平息风暴！',
    barGradient: 'from-teal-400 via-cyan-400 to-sky-400',
    badgeCls: 'border-teal-400/50 bg-teal-500/15 text-teal-200',
  },
  ch8: {
    name: '傅里叶级数幻影',
    icon: 'wand',
    tagline: '审敛判别法与幂级数展开驱散幻影！',
    barGradient: 'from-rose-400 via-amber-400 to-yellow-300',
    badgeCls: 'border-rose-400/50 bg-rose-500/15 text-rose-200',
  },
};

const REPEAT_PRACTICE_DAILY_LIMIT = 10;
const REPEAT_PRACTICE_COIN = 4;
const S_GRADE_BONUS_COIN = 10;
const DAILY_CHECKIN_BONUS_COIN = 15;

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
      badgeCls: 'border-amber-300/70 bg-amber-500/20 text-amber-100',
    };
  }
  if (passedCount >= 16) {
    return {
      level,
      title: '积分骑士',
      icon: 'sword',
      badgeCls: 'border-violet-400/60 bg-violet-500/20 text-violet-100',
    };
  }
  if (passedCount >= 5) {
    return {
      level,
      title: '极限猎手',
      icon: 'bow',
      badgeCls: 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100',
    };
  }
  return {
    level,
    title: '微积分萌新',
    icon: 'star',
    badgeCls: 'border-emerald-400/55 bg-emerald-500/15 text-emerald-100',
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

function loadProgressSave(): DemidovichProgressSave {
  const empty: DemidovichProgressSave = {
    records: {},
    drafts: {},
    streak: 0,
    bestStreak: 0,
    repeatPracticeCount: 0,
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<DemidovichProgressSave>;
    return {
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
      drafts: parsed.drafts && typeof parsed.drafts === 'object' ? parsed.drafts : {},
      streak: typeof parsed.streak === 'number' && Number.isFinite(parsed.streak) ? parsed.streak : 0,
      bestStreak:
        typeof parsed.bestStreak === 'number' && Number.isFinite(parsed.bestStreak)
          ? parsed.bestStreak
          : 0,
      lastPassedProblemId:
        typeof parsed.lastPassedProblemId === 'string' ? parsed.lastPassedProblemId : undefined,
      lastDailyCheckinDate:
        typeof parsed.lastDailyCheckinDate === 'string' ? parsed.lastDailyCheckinDate : undefined,
      repeatPracticeDate:
        typeof parsed.repeatPracticeDate === 'string' ? parsed.repeatPracticeDate : undefined,
      repeatPracticeCount:
        typeof parsed.repeatPracticeCount === 'number' && Number.isFinite(parsed.repeatPracticeCount)
          ? parsed.repeatPracticeCount
          : 0,
    };
  } catch {
    return empty;
  }
}

function saveProgressSave(data: DemidovichProgressSave): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore restricted storage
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
      return 'border-amber-300 bg-amber-400/20 text-amber-200';
    case 'A':
      return 'border-emerald-400 bg-emerald-500/20 text-emerald-200';
    case 'B':
      return 'border-sky-400 bg-sky-500/20 text-sky-200';
    case 'C':
      return 'border-violet-400 bg-violet-500/20 text-violet-200';
    default:
      return 'border-rose-400 bg-rose-500/20 text-rose-200';
  }
}

function kindLabel(kind: DemidovichProblem['kind']): { text: string; cls: string } {
  if (kind === 'proof') {
    return {
      text: '证明题',
      cls: 'border-violet-400/45 bg-violet-500/15 text-violet-200',
    };
  }
  if (kind === 'mixed') {
    return {
      text: '综合题',
      cls: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200',
    };
  }
  return {
    text: '计算题',
    cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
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
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedId, setSelectedId] = useState<string>(DEMIDOVICH_PROBLEMS[0].id);

  // Workspace state
  const [editorMode, setEditorMode] = useState<EditorViewMode>('split');
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [grading, setGrading] = useState(false);
  const [report, setReport] = useState<DemidovichGradeReport | null>(null);
  const [coinReward, setCoinReward] = useState<CoinRewardBreakdown | null>(null);
  const [sessionGraded, setSessionGraded] = useState(0);
  const [sessionPassed, setSessionPassed] = useState(0);

  const progressRef = useRef(progress);
  progressRef.current = progress;
  const modalRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const celebrateCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlePoolRef = useRef<KoiParticle[]>([]);
  const rafRef = useRef<number | null>(null);
  const caretRafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const activeSubmissionSeqRef = useRef(0);

  useEffect(() => {
    if (open) {
      setHoneyCoins(getTownHoneyCoins());
      setSessionGraded(0);
      setSessionPassed(0);
    } else {
      activeSubmissionSeqRef.current += 1;
      setGrading(false);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        particlePoolRef.current = [];
      }
    }
  }, [open]);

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
    emitKoiBurst(pool, w * 0.28, h * 0.35, '#fbbf24', { count: 16, speed: 160, withPaw: true });
    emitKoiBurst(pool, w * 0.72, h * 0.35, '#38bdf8', { count: 16, speed: 160, withPaw: true });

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
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (caretRafRef.current !== null) {
        window.cancelAnimationFrame(caretRafRef.current);
        caretRafRef.current = null;
      }
    };
  }, []);

  const currentProblem = useMemo(
    () => DEMIDOVICH_PROBLEMS.find((p) => p.id === selectedId) ?? DEMIDOVICH_PROBLEMS[0],
    [selectedId]
  );

  const currentDraft = progress.drafts[currentProblem.id] ?? '';

  const updateDraft = useCallback(
    (nextText: string) => {
      setProgress((prev) => {
        const next: DemidovichProgressSave = {
          ...prev,
          drafts: { ...prev.drafts, [currentProblem.id]: nextText },
        };
        saveProgressSave(next);
        return next;
      });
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

  const selectProblem = useCallback((id: string) => {
    soundEngine.playClick();
    activeSubmissionSeqRef.current += 1;
    setGrading(false);
    setSelectedId(id);
    setShowHint(false);
    setShowSolution(false);
    setReport(null);
    setCoinReward(null);
  }, []);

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
    if (grading) return;
    const seq = ++activeSubmissionSeqRef.current;
    soundEngine.playClick();
    setGrading(true);
    setCoinReward(null);
    try {
      const res = await gradeDemidovichSubmission(currentProblem, currentDraft, aiConfig);
      if (!mountedRef.current || seq !== activeSubmissionSeqRef.current) return;
      setReport(res);
      setSessionGraded((n) => n + 1);
      if (res.passed) {
        setSessionPassed((n) => n + 1);
      }

      const prev = progressRef.current;
      const old = prev.records[currentProblem.id];
      const todayKey = getLocalDateKey();
      const prevRepeatCount = prev.repeatPracticeDate === todayKey ? (prev.repeatPracticeCount ?? 0) : 0;

      const rewardItems: CoinRewardItem[] = [];
      let nextStreak = prev.streak ?? 0;
      let nextBestStreak = prev.bestStreak ?? 0;
      let nextLastPassedId = prev.lastPassedProblemId;
      let nextDailyDate = prev.lastDailyCheckinDate;
      let nextRepeatDate = prev.repeatPracticeDate === todayKey ? todayKey : prev.repeatPracticeDate;
      let nextRepeatCount = prevRepeatCount;

      const isFirstPass = res.passed && !old?.rewarded;
      const isNewSGrade = res.passed && res.totalScore >= 90 && !old?.sBonusClaimed;

      if (res.passed) {
        const isDistinctFromPrevPass = prev.lastPassedProblemId !== currentProblem.id;
        if (isFirstPass || isDistinctFromPrevPass) {
          nextStreak = (prev.streak ?? 0) + 1;
          nextBestStreak = Math.max(nextBestStreak, nextStreak);
        }
        nextLastPassedId = currentProblem.id;

        if (isFirstPass) {
          rewardItems.push({
            label: `首通 ★${currentProblem.difficulty}`,
            amount: rewardCoinsForDifficulty(currentProblem.difficulty),
          });
        } else if (prevRepeatCount < REPEAT_PRACTICE_DAILY_LIMIT) {
          nextRepeatDate = todayKey;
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

        if (nextStreak >= 2 && (isFirstPass || (isDistinctFromPrevPass && prevRepeatCount < REPEAT_PRACTICE_DAILY_LIMIT))) {
          const streakCoin = 5 * Math.min(nextStreak, 6);
          rewardItems.push({
            label: `✦ ${nextStreak}连胜加成`,
            amount: streakCoin,
          });
        }

        if (prev.lastDailyCheckinDate !== todayKey) {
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
      };
      progressRef.current = nextSave;
      saveProgressSave(nextSave);
      setProgress(nextSave);

      const totalEarned = rewardItems.reduce((sum, item) => sum + item.amount, 0);
      if (totalEarned > 0) {
        const updatedCoins = addTownHoneyCoins(totalEarned);
        setHoneyCoins(updatedCoins);
        setCoinReward({ total: totalEarned, items: rewardItems });
      }

      if (res.totalScore >= 85) {
        soundEngine.playSecretUnlock();
        triggerCelebration();
      } else if (res.passed) {
        soundEngine.playHeal();
      } else {
        soundEngine.playHit();
      }
    } finally {
      if (mountedRef.current && seq === activeSubmissionSeqRef.current) {
        setGrading(false);
      }
    }
  }, [grading, currentProblem, currentDraft, aiConfig, triggerCelebration]);

  // Ctrl+Enter / Cmd+Enter shortcut to grade & Fullscreen-first Escape handling
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleGrade();
        return;
      }
      if (e.key === 'Escape') {
        if (settingsOpen) {
          e.preventDefault();
          e.stopPropagation();
          setSettingsOpen(false);
          soundEngine.playClick();
          return;
        }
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
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleGrade, settingsOpen, onClose]);

  // Memoized KaTeX HTML renderings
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
        text: '正在逐行推演你的 LaTeX 公式与步骤，马上揭晓 Boss 战果哟～',
        cls: 'border-cyan-400/45 bg-cyan-500/12 text-cyan-100',
      };
    }
    if (report) {
      if (report.constantCMissing) {
        return {
          text: '差点满分啦！不定积分尾巴别忘了加 + C 呀～补上马上暴击斩杀！',
          cls: 'border-amber-400/55 bg-amber-500/15 text-amber-100',
        };
      }
      if (report.grade === 'S') {
        return {
          text: `太神啦！S 级 ${report.totalScore} 分暴击斩杀「${chapterBoss.name}」！数学分析之神降临～✦`,
          cls: 'border-amber-300/65 bg-amber-400/15 text-amber-100',
        };
      }
      if (report.grade === 'A') {
        return {
          text: `超棒！A 级高分通关！推导清晰漂亮，继续把连胜叠上去吧～★`,
          cls: 'border-emerald-400/55 bg-emerald-500/15 text-emerald-100',
        };
      }
      if (report.totalScore < 60) {
        return {
          text: '别怕！点一下提示或者套个模板，小福瑞陪你一起拆解！',
          cls: 'border-rose-400/45 bg-rose-500/12 text-rose-100',
        };
      }
      return {
        text: '稳稳过关啦！看看评分清单补全细节，下次直接冲 S 级满分领 +10 蜜罐币奖励～',
        cls: 'border-sky-400/45 bg-sky-500/12 text-sky-100',
      };
    }
    if (livePreview.errors.length > 0) {
      return {
        text: '咦，公式里好像少了个花括号或 $ 符号，检查一下马上就排版整齐啦～',
        cls: 'border-rose-400/45 bg-rose-500/10 text-rose-100',
      };
    }
    if (showHint) {
      return {
        text: '看完思路提示是不是有灵感啦？把关键推导式子写出来，按 Ctrl+Enter 发起攻击！',
        cls: 'border-amber-400/45 bg-amber-500/10 text-amber-100',
      };
    }
    if (currentDraft.trim().length >= 20) {
      return {
        text: '写得超认真！公式越来越工整啦，准备好就按 Ctrl+Enter 暴击 Boss 吧～✦',
        cls: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100',
      };
    }
    if (currentDraft.trim().length > 0) {
      return {
        text: '开笔大吉！一步步推导，记得最后用 \\boxed{} 框出最终结论哦～',
        cls: 'border-indigo-400/45 bg-indigo-500/10 text-indigo-100',
      };
    }
    return {
      text: `◆ 「${chapterBoss.name}」挡在前方！${chapterBoss.tagline}`,
      cls: 'border-indigo-400/40 bg-indigo-500/10 text-slate-200',
    };
  })();

  return (
    <div
      data-px-theme="arcade"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0b0a16]/88 p-2 sm:p-2.5 [@media(max-height:540px)]:p-1"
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
        aria-label="吉米多维奇数学分析 · LaTeX 答题与 AI 自动评阅"
        className="px-modal relative h-[min(95dvh,760px)] max-h-[96dvh] w-full max-w-[1360px] bg-[#0b1020] text-slate-100"
      >
        {/* Koi-particle celebration overlay */}
        <canvas
          ref={celebrateCanvasRef}
          data-webgl2-ignore="true"
          className="pointer-events-none absolute inset-0 z-40 h-full w-full"
        />

        {/* ============================ TOP HEADER (COMPACT SINGLE-LINE) ============================ */}
        <div className="px-modal-head relative z-20 flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3 py-1.5 sm:px-3.5 [[data-px-fullscreen=true]_&]:px-4 [[data-px-fullscreen=true]_&]:py-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSidebarOpen((v) => !v);
              }}
              className="px-btn px-btn-icon shrink-0"
              title={sidebarOpen ? '收起题库侧栏' : '展开题库侧栏'}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </button>
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)]">
              <PixelUiIcon name="book" size={15} />
            </div>
            <h2
              className="min-w-0 truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-[15px]"
              title="吉米多维奇数学分析 · LaTeX 答题与 AI 自动评阅"
            >
              吉米多维奇数学分析
            </h2>
            <span className="hidden md:inline-flex shrink-0 items-center gap-1 border border-emerald-400/40 bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold tabular-nums text-slate-200 whitespace-nowrap">
              <span>已通</span>
              <strong className="text-emerald-300">{totalPassedCount}</strong>
              <span>/{DEMIDOVICH_PROBLEMS.length}</span>
            </span>
            <span className="hidden xl:inline-flex [[data-px-fullscreen=true]_&]:lg:inline-flex shrink-0 items-center gap-1 border border-amber-400/35 bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap">
              {aiConfig.mode === 'ai'
                ? `✦ ${AI_PROVIDER_PRESETS[aiConfig.provider].label}`
                : '◆ 本地符号引擎'}
            </span>
            <span className="px-badge hidden 2xl:inline-flex [[data-px-fullscreen=true]_&]:xl:inline-flex shrink-0 items-center gap-1 text-[10px] whitespace-nowrap">
              <PixelUiIcon name="paw" size={12} />
              <span>{character.nickname || '东东'}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Session Grading Accuracy Badge */}
            <span
              className="px-plate hidden lg:inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] text-emerald-200 tabular-nums"
              title={`本次数分自习提交评阅 ${sessionGraded} 次，通过 ${sessionPassed} 次（通过率 ${sessionPassRatePct}%）`}
            >
              <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-300" />
              <span>
                本次正确 {sessionPassed}/{sessionGraded} · {sessionPassRatePct}%
              </span>
            </span>

            {/* Student Math Rank & Streak Pill */}
            <div
              className={`inline-flex shrink-0 items-center gap-1.5 border-2 px-2 py-0.5 text-[11px] font-black tabular-nums whitespace-nowrap ${mathRank.badgeCls}`}
              title={`数学分析段位：Lv.${mathRank.level} ${mathRank.title} · 历史最高连胜 ${progress.bestStreak ?? 0} 题`}
            >
              <PixelUiIcon name={mathRank.icon} size={13} />
              <span className="hidden sm:inline">
                Lv.{mathRank.level} {mathRank.title}
              </span>
              <span className="hidden sm:inline text-white/30">|</span>
              <span className="inline-flex items-center gap-0.5 text-amber-200">
                <Flame className="h-3 w-3 text-orange-400" />
                {currentStreak}连胜
              </span>
            </div>

            {/* Honey Coins Badge */}
            <div
              className="px-plate inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-amber-200 whitespace-nowrap"
              title="首通 +15~35 蜜罐币 · S级 +10 · 连胜 +5~30 · 每日首通 +15 · 复习 +4"
            >
              <PixelUiIcon name="honey" size={13} />
              <span>{honeyCoins}</span>
            </div>

            {/* AI Engine Settings Trigger */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSettingsOpen((v) => !v);
                }}
                className={`px-btn shrink-0 text-xs whitespace-nowrap ${settingsOpen || aiConfig.mode === 'ai' ? 'px-btn-accent' : ''}`}
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">AI 引擎</span>
              </button>

              {settingsOpen && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="AI 引擎设置"
                  data-no-fullscreen="true"
                  className="px-modal absolute right-0 top-10 z-50 flex max-h-[min(80dvh,490px)] w-[330px] sm:w-[370px] flex-col bg-[#0f162b] p-4"
                >
                  <div className="flex shrink-0 items-center justify-between mb-3">
                    <div className="flex items-center gap-1.5 text-xs font-black text-cyan-200">
                      <Bot className="h-4 w-4" />
                      <span>AI 评阅引擎设置</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(false)}
                      aria-label="关闭 AI 引擎设置"
                      className="px-close h-6 w-6"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
                  {/* Mode Switch */}
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    <button
                      type="button"
                      onClick={() => updateAiConfig({ mode: 'local' })}
                      className={`border-2 p-2.5 text-left transition cursor-pointer ${
                        aiConfig.mode === 'local'
                          ? 'border-emerald-400 bg-[#0d2b22] text-emerald-100'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center gap-1 text-xs font-extrabold">
                        <Cpu className="h-3.5 w-3.5 text-emerald-300" />
                        <span>本地数学引擎</span>
                      </div>
                      <p className="mt-1 text-[10px] leading-snug opacity-80">
                        免费免配置 · 12点符号数值等价检验 · 纯静态可用
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateAiConfig({ mode: 'ai' })}
                      className={`border-2 p-2.5 text-left transition cursor-pointer ${
                        aiConfig.mode === 'ai'
                          ? 'border-cyan-400 bg-[#0d2a3d] text-cyan-100'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center gap-1 text-xs font-extrabold">
                        <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                        <span>大模型 AI 评阅</span>
                      </div>
                      <p className="mt-1 text-[10px] leading-snug opacity-80">
                        DeepSeek / OpenAI / Gemini 深度证明批改（失败自动回退本地）
                      </p>
                    </button>
                  </div>

                  {aiConfig.mode === 'ai' && (
                    <div className="space-y-2.5 border-t border-slate-800 pt-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          模型服务商预设
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(Object.keys(AI_PROVIDER_PRESETS) as AiProviderId[]).map((pid) => (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => handleSelectProvider(pid)}
                              className={`border-2 px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                                aiConfig.provider === pid
                                  ? 'border-cyan-400 bg-[#0d2a3d] text-cyan-100'
                                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              {AI_PROVIDER_PRESETS[pid].label}
                            </button>
                          ))}
                        </div>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {AI_PROVIDER_PRESETS[aiConfig.provider].hint}
                        </p>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          API Key（仅保存在本地浏览器 localStorage）
                        </label>
                        <input
                          type="password"
                          value={aiConfig.apiKey}
                          onChange={(e) => updateAiConfig({ apiKey: e.target.value })}
                          placeholder="sk-... 或 AIza..."
                          className="w-full border-2 border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-400"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            API Base URL
                          </label>
                          <input
                            type="text"
                            value={aiConfig.baseUrl}
                            onChange={(e) => updateAiConfig({ baseUrl: e.target.value })}
                            className="w-full border-2 border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-200 outline-none focus:border-cyan-400"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            Model 名称
                          </label>
                          <input
                            type="text"
                            value={aiConfig.model}
                            onChange={(e) => updateAiConfig({ model: e.target.value })}
                            className="w-full border-2 border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-200 outline-none focus:border-cyan-400"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                  </div>

                  <div className="mt-3 flex shrink-0 items-center justify-between border-t border-slate-800 pt-2.5 text-[10px] text-slate-400">
                    <span>配置自动保存于本地</span>
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(false)}
                      className="px-btn px-btn-accent px-2.5 py-1 text-[11px]"
                    >
                      完成
                    </button>
                  </div>
                </div>
              )}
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

        {/* ============================ MAIN BODY ============================ */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* ---------------- LEFT SIDEBAR: PROBLEM NAVIGATOR ---------------- */}
          {sidebarOpen && (
            <aside className="flex w-[264px] xl:w-[288px] [[data-px-fullscreen=true]_&]:w-[310px] [[data-px-fullscreen=true]_&]:xl:w-[340px] shrink-0 flex-col border-r-2 border-[var(--px-ink)] bg-[#0e1427]">
              {/* Search + Filters */}
              <div className="space-y-1.5 border-b-2 border-[var(--px-ink)] p-2.5 [[data-px-fullscreen=true]_&]:space-y-2 [[data-px-fullscreen=true]_&]:p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜题号 № / 标题 / 考点标签..."
                    className="w-full border-2 border-slate-700 bg-slate-950 py-1 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-amber-400 [[data-px-fullscreen=true]_&]:py-1.5"
                  />
                </div>

                {/* Chapter Tabs */}
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedChapter('all');
                    }}
                    className={`border px-2 py-0.5 text-[10px] font-bold tabular-nums transition cursor-pointer ${
                      selectedChapter === 'all'
                        ? 'border-amber-400 bg-[#362208] text-amber-200'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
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
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedChapter(ch.id);
                        }}
                        title={`${ch.name}：${ch.subtitle}`}
                        className={`border px-1.5 py-0.5 text-[10px] font-bold tabular-nums transition cursor-pointer ${
                          active
                            ? 'border-amber-400 bg-[#362208] text-amber-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        第{ch.index}章{' '}
                        <span className={st.passed === st.total ? 'text-emerald-300' : 'opacity-70'}>
                          {st.passed}/{st.total}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Status + Difficulty Row */}
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['all', '全部'],
                        ['todo', '未做'],
                        ['passed', '已通'],
                        ['wrong', '错题本'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setStatusFilter(id)}
                        className={`px-1.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                          statusFilter === id
                            ? 'bg-indigo-950 text-indigo-200 border border-indigo-400'
                            : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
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
                    className="border-2 border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 outline-none"
                    aria-label="筛选难度"
                  >
                    <option value={0}>全难度</option>
                    <option value={1}>★1 基础</option>
                    <option value={2}>★2 标准</option>
                    <option value={3}>★3 进阶</option>
                    <option value={4}>★4 竞赛</option>
                    <option value={5}>★5 大师</option>
                  </select>
                </div>
              </div>

              {/* Scrollable Problem List */}
              <div className="flex-1 overflow-y-auto p-1.5 space-y-1 [[data-px-fullscreen=true]_&]:p-2 [[data-px-fullscreen=true]_&]:space-y-1.5">
                {filteredProblems.length === 0 ? (
                  <div className="border-2 border-slate-800 bg-slate-900 p-4 text-center text-xs text-slate-400">
                    当前筛选条件下没有题目，试试清空搜索词或切换筛选状态。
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
                        className={`w-full border-2 p-2 text-left transition cursor-pointer [[data-px-fullscreen=true]_&]:p-2.5 ${
                          active
                            ? 'border-amber-400 bg-[#2b1a08]'
                            : 'border-slate-800 bg-slate-900 hover:border-slate-600 hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mono text-[11px] font-black tabular-nums text-amber-300">
                            {p.number}
                          </span>
                          <div className="flex items-center gap-1 tabular-nums">
                            {rec?.passed ? (
                              <span className="inline-flex items-center gap-0.5 bg-emerald-950 border border-emerald-400/60 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-200">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                {rec.bestScore}分
                              </span>
                            ) : rec ? (
                              <span className="inline-flex items-center gap-0.5 bg-rose-950 border border-rose-400/60 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-200">
                                错题 {rec.lastScore}分
                              </span>
                            ) : null}
                            <span className="text-[10px] text-amber-400/90">
                              {'★'.repeat(p.difficulty)}
                            </span>
                          </div>
                        </div>
                        <div className="mt-1 text-xs font-bold text-slate-100 line-clamp-1">
                          {p.title}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                          <span className="truncate">{p.chapterName}</span>
                          <span className="shrink-0 text-slate-500">
                            {p.kind === 'proof' ? '证明' : p.kind === 'mixed' ? '综合' : '计算'}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>
          )}

          {/* ---------------- RIGHT WORKSPACE ---------------- */}
          <main className="flex-1 overflow-y-auto p-2.5 sm:p-3 [@media(max-height:540px)]:p-2 space-y-2.5 [@media(max-height:540px)]:space-y-2 [[data-px-fullscreen=true]_&]:p-4 [[data-px-fullscreen=true]_&]:space-y-3.5 bg-[#0b1020]">
            {/* 0. Chapter Calculus Boss HP Bar + Furry Study Coach */}
            <section className="px-card px-3 py-1.5 space-y-1 [[data-px-fullscreen=true]_&]:px-4 [[data-px-fullscreen=true]_&]:py-2.5 [[data-px-fullscreen=true]_&]:space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-6 w-6 [[data-px-fullscreen=true]_&]:h-7 [[data-px-fullscreen=true]_&]:w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-slate-950">
                    <PixelUiIcon name={chapterBoss.icon} size={15} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs sm:text-sm font-black text-white truncate">
                        {chapterBoss.name}
                      </span>
                      <span
                        className={`border px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${chapterBoss.badgeCls}`}
                      >
                        本章讨伐 {chapterProgress.passed}/{chapterProgress.total}
                      </span>
                      {report !== null ? (
                        bossCritKill ? (
                          <span className="inline-flex items-center gap-1 border border-amber-300 bg-[#362208] px-2 py-0.5 text-[10px] font-black text-amber-200 animate-pulse">
                            <PixelUiIcon name="sword" size={11} />
                            <span>暴击斩杀！</span>
                          </span>
                        ) : report.totalScore > 0 ? (
                          <span className="inline-flex items-center gap-1 border border-sky-400 bg-[#0d2438] px-2 py-0.5 text-[10px] font-black tabular-nums text-sky-200">
                            <PixelUiIcon name="sparkle" size={11} />
                            <span>造成 {report.totalScore} 伤害！</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 border border-rose-400 bg-[#361119] px-2 py-0.5 text-[10px] font-bold text-rose-200">
                            <PixelUiIcon name="shield" size={11} />
                            <span>Boss 护盾未破</span>
                          </span>
                        )
                      ) : currentRecord?.passed ? (
                        <span className="inline-flex items-center gap-1 border border-emerald-400/60 bg-emerald-950 px-2 py-0.5 text-[10px] font-bold tabular-nums text-emerald-200">
                          <Swords className="h-2.5 w-2.5" /> 历史最高伤害 {currentRecord.bestScore}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* Boss HP Gauge */}
                <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[200px] [[data-px-fullscreen=true]_&]:sm:min-w-[240px]">
                  <span className="text-[10px] font-black uppercase tracking-wider text-rose-300 shrink-0">
                    BOSS HP
                  </span>
                  <div className="px-bar relative h-2.5 flex-1">
                    <div
                      className={`px-bar-fill bg-gradient-to-r transition-all duration-500 ${
                        bossHp <= 15
                          ? 'from-amber-300 via-yellow-300 to-emerald-300'
                          : chapterBoss.barGradient
                      }`}
                      style={{ width: `${bossHp}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] font-black tabular-nums text-amber-200 shrink-0 w-[52px] text-right">
                    {bossHp}/100
                  </span>
                </div>
              </div>

              {/* Encouraging Furry Study Coach Bubble */}
              <div
                className={`flex items-center gap-2 border-2 px-2 py-1 text-[11px] sm:text-xs font-semibold transition-colors [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-1.5 ${coachState.cls}`}
              >
                <span className="inline-flex shrink-0 items-center gap-1 border border-[var(--px-ink)] bg-slate-950 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                  <PixelUiIcon name="paw" size={11} />
                  <span>陪学小福瑞</span>
                </span>
                <span className="truncate">{coachState.text}</span>
              </div>
            </section>

            {/* 1. Problem Statement Card */}
            <section className="px-card bg-[#11172e] p-3 [[data-px-fullscreen=true]_&]:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="border-2 border-amber-400/75 bg-[#362208] px-2 py-0.5 font-mono text-xs font-black tabular-nums text-amber-200">
                    {currentProblem.number}
                  </span>
                  <span className="border border-indigo-400/60 bg-indigo-950 px-2 py-0.5 text-[11px] font-bold text-indigo-200">
                    {currentProblem.chapterName}
                  </span>
                  <span className={`border px-2 py-0.5 text-[11px] font-bold ${kMeta.cls}`}>
                    {kMeta.text}
                  </span>
                  <span
                    className="inline-flex items-center gap-0.5 border border-amber-400/50 bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-amber-300"
                    title={`难度 ${currentProblem.difficulty}/5 · 首通奖励 +${rewardCoinsForDifficulty(currentProblem.difficulty)} 蜜罐币`}
                  >
                    {Array.from({ length: currentProblem.difficulty }).map((_, i) => (
                      <Star key={i} className="h-3 w-3 fill-amber-300 text-amber-300" />
                    ))}
                    <span className="ml-1 inline-flex items-center gap-0.5 text-[10px] tabular-nums text-amber-200/90">
                      +{rewardCoinsForDifficulty(currentProblem.difficulty)}
                      <PixelUiIcon name="honey" size={11} />
                    </span>
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStepProblem(-1)}
                    className="px-btn text-[11px]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>上一题</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepProblem(1)}
                    className="px-btn text-[11px]"
                  >
                    <span>下一题</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <h3 className="text-sm sm:text-base [[data-px-fullscreen=true]_&]:text-lg font-black text-white mb-1.5 flex items-center gap-2 flex-wrap">
                <span>{currentProblem.title}</span>
                {currentRecord?.passed && (
                  <span className="inline-flex items-center gap-1 bg-emerald-950 border border-emerald-400 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-emerald-200">
                    <CheckCircle2 className="h-3 w-3" /> 已通关（最高 {currentRecord.bestScore} 分）
                  </span>
                )}
              </h3>

              {/* KaTeX Rendered Problem Statement */}
              <div
                className="border-2 border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm sm:text-[15px] leading-relaxed text-slate-100 [[data-px-fullscreen=true]_&]:px-4 [[data-px-fullscreen=true]_&]:py-3.5"
                dangerouslySetInnerHTML={{ __html: statementRendered.html }}
              />

              {/* Tags + Hint Toggle */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 [[data-px-fullscreen=true]_&]:mt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {currentProblem.tags.map((tag) => (
                    <span
                      key={tag}
                      className="border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowHint((v) => !v);
                  }}
                  className={`px-btn text-xs ${showHint ? 'px-btn-accent' : ''}`}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>{showHint ? '隐藏思路提示' : '查看思路提示'}</span>
                </button>
              </div>

              {showHint && (
                <div className="mt-2.5 border-2 border-amber-400/60 bg-[#2b1a08] px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed text-amber-100">
                  <div className="font-extrabold text-amber-300 mb-1 flex items-center gap-1">
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>解题点拨：</span>
                  </div>
                  <div dangerouslySetInnerHTML={{ __html: hintRendered.html }} />
                </div>
              )}
            </section>

            {/* 2. LaTeX Quick Formula Keypad + Editor + Real-time Preview */}
            <section className="px-card bg-[#10172c] p-2.5 sm:p-3 space-y-2 [[data-px-fullscreen=true]_&]:p-4 [[data-px-fullscreen=true]_&]:space-y-2.5">
              {/* Toolbar Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black text-sky-200 flex items-center gap-1.5">
                    <FileCode2 className="h-4 w-4 text-sky-300" />
                    <span>LaTeX 答题区（支持 `$...$` 行内与 `$$...$$` 居中公式）</span>
                  </span>

                  {/* Live KaTeX Syntax Status */}
                  {currentDraft.trim().length > 0 &&
                    (livePreview.errors.length === 0 ? (
                      <span className="inline-flex items-center gap-1 border border-emerald-400/60 bg-emerald-950 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                        <CheckCircle2 className="h-3 w-3" /> KaTeX 语法正常
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 border border-rose-400/60 bg-rose-950 px-2 py-0.5 text-[10px] font-bold tabular-nums text-rose-200"
                        title={livePreview.errors[0]}
                      >
                        <AlertCircle className="h-3 w-3" /> {livePreview.errors.length} 处公式语法待修正
                      </span>
                    ))}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      updateDraft(buildAnswerTemplate(currentProblem));
                    }}
                    className="inline-flex items-center gap-1 border-2 border-indigo-400/70 bg-indigo-950 px-2 py-1 text-[11px] font-bold text-indigo-200 hover:brightness-115 cursor-pointer"
                  >
                    <Wand2 className="h-3 w-3" />
                    <span>插入标准答题模板</span>
                  </button>

                  {currentDraft.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        updateDraft('');
                      }}
                      className="inline-flex items-center gap-1 border-2 border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-400 hover:border-rose-400 hover:text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>清空</span>
                    </button>
                  )}

                  {/* View Mode Switcher */}
                  <div className="inline-flex border-2 border-slate-700 bg-slate-950 p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setEditorMode('split')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 cursor-pointer ${
                        editorMode === 'split'
                          ? 'bg-[#362208] text-amber-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Columns2 className="h-3 w-3" />
                      <span>分栏</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode('edit')}
                      className={`px-2 py-0.5 cursor-pointer ${
                        editorMode === 'edit'
                          ? 'bg-[#362208] text-amber-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode('preview')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 cursor-pointer ${
                        editorMode === 'preview'
                          ? 'bg-[#362208] text-amber-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      <span>预览</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 24-Key LaTeX Quick Formula Keypad */}
              <div className="flex flex-wrap gap-1 border-2 border-slate-800 bg-slate-950 p-1.5 [[data-px-fullscreen=true]_&]:p-2">
                {LATEX_SNIPPETS.map((sn) => (
                  <button
                    key={sn.label}
                    type="button"
                    onClick={() => insertSnippet(sn)}
                    title={sn.title}
                    className="border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-200 hover:border-amber-400 hover:bg-[#362208] hover:text-amber-200 transition cursor-pointer [[data-px-fullscreen=true]_&]:px-2 [[data-px-fullscreen=true]_&]:py-1"
                  >
                    {sn.label}
                  </button>
                ))}
              </div>

              {/* Split Editor + Live KaTeX Preview */}
              <div
                className={`grid gap-2.5 [[data-px-fullscreen=true]_&]:gap-4 ${
                  editorMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {editorMode !== 'preview' && (
                  <div className="flex flex-col">
                    <textarea
                      ref={textareaRef}
                      value={currentDraft}
                      onChange={(e) => updateDraft(e.target.value)}
                      rows={6}
                      spellCheck={false}
                      placeholder={
                        currentProblem.kind === 'proof'
                          ? '在此输入你的证明步骤与 LaTeX 公式（例如：设 $g(x)=...$，由罗尔定理得...）'
                          : '在此输入你的推导步骤与最终结论（建议用 \\boxed{...} 框出最终结果，例如：$$\\lim_{x\\to 0}... = \\boxed{\\frac{1}{2}}$$）'
                      }
                      className="min-h-[150px] [@media(max-height:540px)]:min-h-[110px] [[data-px-fullscreen=true]_&]:min-h-[280px] [[data-px-fullscreen=true]_&]:text-sm w-full flex-1 resize-y border-2 border-slate-700 bg-slate-950 p-2.5 sm:p-3 font-mono text-xs sm:text-[13px] leading-relaxed text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-400"
                    />
                  </div>
                )}

                {editorMode !== 'edit' && (
                  <div className="flex flex-col min-h-[150px] [@media(max-height:540px)]:min-h-[110px] [[data-px-fullscreen=true]_&]:min-h-[280px] border-2 border-slate-700 bg-[#0c1226] p-2.5 sm:p-3">
                    <div className="mb-1.5 flex items-center justify-between border-b border-slate-800 pb-1 text-[10px] font-bold text-slate-400">
                      <span>实时 KaTeX 渲染预览</span>
                      <span>
                        {livePreview.errors.length === 0 ? '实时同步中' : '发现公式语法异常'}
                      </span>
                    </div>
                    {currentDraft.trim().length === 0 ? (
                      <div className="flex flex-1 items-center justify-center text-xs text-slate-500">
                        在左侧输入 LaTeX 或点击上方快捷公式按键，此处将实时渲染数学排版 ✦
                      </div>
                    ) : (
                      <div
                        className="flex-1 overflow-x-auto text-sm leading-relaxed text-slate-100"
                        dangerouslySetInnerHTML={{ __html: livePreview.html }}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={grading}
                    onClick={() => void handleGrade()}
                    className="px-btn px-btn-accent disabled:opacity-60 px-3.5 py-1.5 text-xs sm:text-sm [[data-px-fullscreen=true]_&]:px-4 [[data-px-fullscreen=true]_&]:py-2"
                  >
                    <Bot className="h-4 w-4" />
                    <span>{grading ? 'AI 正在深度评阅中...' : 'AI 自动评阅'}</span>
                    <span className="hidden sm:inline bg-slate-950/20 px-1.5 py-0.5 text-[10px] font-bold">
                      Ctrl+Enter
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setShowSolution((v) => !v);
                    }}
                    className={`px-btn px-3 py-1.5 text-xs [[data-px-fullscreen=true]_&]:px-3.5 [[data-px-fullscreen=true]_&]:py-2 ${showSolution ? 'px-btn-accent' : ''}`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{showSolution ? '收起标准分步解析' : '查看标准分步解析'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleStepProblem(1)}
                  className="px-btn px-3 py-1.5 text-xs [[data-px-fullscreen=true]_&]:px-3.5 [[data-px-fullscreen=true]_&]:py-2"
                >
                  <span>挑战下一题</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </section>

            {/* 3. AI Grading Report Card */}
            {report && (
              <section
                className={`border-2 p-3 sm:p-4 space-y-3 ${
                  report.passed
                    ? 'border-emerald-400 bg-[#0d1f26]'
                    : 'border-amber-400 bg-[#1f1924]'
                }`}
              >
                {/* Golden Honey Coin Reward Breakdown Banner */}
                {coinReward !== null && coinReward.total > 0 && (
                  <div className="border-2 border-amber-300 bg-[#362208] px-3.5 py-2.5 tabular-nums">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black text-amber-100">
                        <Trophy className="h-4 w-4 text-amber-300 animate-bounce" />
                        <span className="inline-flex items-center gap-1">
                          +{coinReward.total} <PixelUiIcon name="honey" size={13} /> 已存入全镇钱包！
                        </span>
                      </span>
                      <span className="px-plate inline-flex items-center gap-1 text-[11px] text-amber-200">
                        <span>全镇余额：{honeyCoins}</span>
                        <PixelUiIcon name="honey" size={12} />
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {coinReward.items.map((item, idx) => (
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

                {/* Score Ring + Verdict + Mode Badge */}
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
                          stroke="rgba(148,163,184,0.2)"
                          strokeWidth="7"
                        />
                        <circle
                          cx="40"
                          cy="40"
                          r="34"
                          fill="none"
                          stroke={
                            report.totalScore >= 85
                              ? '#fbbf24'
                              : report.passed
                                ? '#34d399'
                                : '#f87171'
                          }
                          strokeWidth="7"
                          strokeLinecap="round"
                          strokeDasharray={`${scoreStrokeDash} 214`}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center tabular-nums">
                        <span className="text-xl font-black text-white tabular-nums">
                          {report.totalScore}
                        </span>
                        <span className="text-[9px] font-bold text-slate-400">/ 100</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`border-2 px-2 py-0.5 text-xs font-black ${gradeBadgeStyle(report.grade)}`}
                        >
                          {report.grade} 级
                        </span>
                        <span className="text-sm sm:text-base font-black text-white">
                          {report.verdictTitle}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-200/90">{report.summary}</p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {report.aiNote && (
                          <span className="inline-flex items-center gap-1 border border-cyan-400/50 bg-cyan-950 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                            <Sparkles className="h-3 w-3" />
                            <span>{report.aiNote}</span>
                          </span>
                        )}

                        {report.finalAnswerMatched === true && !report.constantCMissing && (
                          <span className="inline-flex items-center gap-1 border border-emerald-400/60 bg-emerald-950 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                            <CheckCircle2 className="h-3 w-3" /> 符号数值等价检验通过
                          </span>
                        )}
                        {report.finalAnswerMatched === true && report.constantCMissing && (
                          <span className="inline-flex items-center gap-1 border border-amber-400/60 bg-amber-950 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            <AlertCircle className="h-3 w-3" /> 原函数等价，但遗漏 + C（-5分）
                          </span>
                        )}
                        {report.finalAnswerMatched === false && (
                          <span className="inline-flex items-center gap-1 border border-rose-400/60 bg-rose-950 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                            <XCircle className="h-3 w-3" /> 最终结论与标准解不等价
                          </span>
                        )}
                        {report.finalAnswerMatched === null && (
                          <span className="inline-flex items-center gap-1 border border-violet-400/60 bg-violet-950 px-2 py-0.5 text-[10px] font-bold text-violet-200">
                            证明/分析题 · 按步骤细则评阅
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4-Dimension Breakdown Bars */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      { label: '思路方法', val: report.breakdown.method, max: 25, bar: 'bg-sky-400' },
                      { label: '关键步骤', val: report.breakdown.steps, max: 30, bar: 'bg-indigo-400' },
                      { label: '结论正确性', val: report.breakdown.answer, max: 35, bar: 'bg-emerald-400' },
                      { label: 'LaTeX 规范', val: report.breakdown.latex, max: 10, bar: 'bg-amber-400' },
                    ] as const
                  ).map((dim) => (
                    <div
                      key={dim.label}
                      className="border-2 border-slate-800 bg-slate-950 p-2.5"
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-slate-300">{dim.label}</span>
                        <span className="text-white tabular-nums">
                          {dim.val}/{dim.max}
                        </span>
                      </div>
                      <div className="px-bar mt-1.5 h-2 w-full">
                        <div
                          className={`px-bar-fill transition-all duration-300 ${dim.bar}`}
                          style={{ width: `${Math.round((dim.val / dim.max) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Step-by-Step Rubric Checklist + Suggestions */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="border-2 border-slate-800 bg-slate-950 p-3 space-y-1.5">
                    <div className="mb-1 inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-200">
                      <PixelUiIcon name="notes" size={13} />
                      <span>关键步骤评分清单</span>
                    </div>
                    {report.stepResults.map((sr, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs"
                      >
                        {sr.hit ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        )}
                        <div className="min-w-0">
                          <div className={sr.hit ? 'font-bold text-emerald-100' : 'font-bold text-slate-200'}>
                            {sr.label}
                          </div>
                          {sr.tip && (
                            <div className="text-[11px] text-slate-400 mt-0.5">{sr.tip}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-2 border-slate-800 bg-slate-950 p-3 space-y-1.5">
                    <div className="mb-1 inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>教授改进建议</span>
                    </div>
                    <ul className="space-y-1.5 text-xs leading-relaxed text-slate-200">
                      {report.suggestions.map((sug, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-1.5 border border-slate-800 bg-slate-900 px-2.5 py-1.5"
                        >
                          <span className="text-amber-300 font-black">•</span>
                          <span>{sug}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            )}

            {/* 4. Official Step-by-Step Solution Drawer */}
            {showSolution && (
              <section className="border-2 border-emerald-400 bg-[#0d1c23] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/30 pb-2">
                  <div className="flex items-center gap-2 text-sm font-black text-emerald-200">
                    <BookOpen className="h-4 w-4 text-emerald-300" />
                    <span>标准分步解析 · {currentProblem.number}</span>
                  </div>
                  <div className="flex items-center gap-2 border-2 border-emerald-400/60 bg-emerald-950 px-3 py-1 text-xs">
                    <span className="font-bold text-emerald-300">标准结论：</span>
                    <span
                      className="text-white"
                      dangerouslySetInnerHTML={{ __html: answerRendered.html }}
                    />
                  </div>
                </div>

                <div
                  className="text-xs sm:text-[14px] leading-relaxed text-slate-100"
                  dangerouslySetInnerHTML={{ __html: solutionRendered.html }}
                />
              </section>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
