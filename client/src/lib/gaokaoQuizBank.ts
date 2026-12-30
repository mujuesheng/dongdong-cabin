// ============================================================================
// 《高考突击 · 六科零基础趣味通关学院》核心题库聚合、名师速查卡、Boss与学习方案
// 100% 离线可用 · 613 道六科母题精选题库 + 85 张全章节名师方法论速查卡
// 按学科独立分包（math/physics/chemistry/biology/english/chinese），零空壳章节
// ============================================================================

import { BIOLOGY_CHEAT_CARDS, BIOLOGY_QUESTIONS } from './gaokao/biologyBank';
import { CHEMISTRY_CHEAT_CARDS, CHEMISTRY_QUESTIONS } from './gaokao/chemistryBank';
import { CHINESE_CHEAT_CARDS, CHINESE_QUESTIONS } from './gaokao/chineseBank';
import { ENGLISH_CHEAT_CARDS, ENGLISH_QUESTIONS } from './gaokao/englishBank';
import { MATH_CHEAT_CARDS, MATH_QUESTIONS } from './gaokao/mathBank';
import { PHYSICS_CHEAT_CARDS, PHYSICS_QUESTIONS } from './gaokao/physicsBank';
import type {
  ChapterCheatCard,
  GaokaoQuestion,
  GaokaoStudyPlan,
  GaokaoSubjectId,
  StudyPhase,
  StudyRoutineBlock,
  SubjectBoss,
  SubjectRoiMilestone,
} from './gaokao/types';

export type {
  ChapterCheatCard,
  GaokaoQuestion,
  GaokaoStudyPlan,
  GaokaoSubjectId,
  StudyPhase,
  StudyRoutineBlock,
  SubjectBoss,
  SubjectRoiMilestone,
};

export const SUBJECT_BOSSES: Readonly<Record<GaokaoSubjectId, SubjectBoss>> = {
  math: {
    subjectId: 'math',
    name: '集合史莱姆王',
    title: '数学 · 一数母题试炼',
    emoji: '★',
    accentColor: '#38bdf8',
    badgeClass: 'border-sky-400/60 bg-sky-500/15 text-sky-200',
    maxHp: 5,
    taunt: '先翻译条件再套母题模型，看看前八题和大题稳不稳！',
    defeatLine: '公式与二级结论全拿捏，数学基础盘稳了！',
  },
  physics: {
    subjectId: 'physics',
    name: '牛顿苹果魔像',
    title: '物理 · 黄夫人模型试炼',
    emoji: '★',
    accentColor: '#a78bfa',
    badgeClass: 'border-violet-400/60 bg-violet-500/15 text-violet-200',
    maxHp: 5,
    taunt: '先画受力与运动过程，再选牛二、动能还是动量！',
    defeatLine: '物理模型与临界判据全看穿，实验计算都能稳拿分！',
  },
  chemistry: {
    subjectId: 'chemistry',
    name: '氧化还原焰灵',
    title: '化学 · 一化守恒试炼',
    emoji: '★',
    accentColor: '#34d399',
    badgeClass: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200',
    maxHp: 5,
    taunt: '升失氧降得还，价类二维图加三大守恒来破阵！',
    defeatLine: '守恒配平与实验流程全打通，化学选择题手到擒来！',
  },
  biology: {
    subjectId: 'biology',
    name: '染色体双螺旋兽',
    title: '生物 · 一生精析试炼',
    emoji: '★',
    accentColor: '#4ade80',
    badgeClass: 'border-green-400/60 bg-green-500/15 text-green-200',
    maxHp: 5,
    taunt: '紧扣教材黑体字与对照逻辑，小心偷换概念陷阱！',
    defeatLine: '概念辨析、遗传推演与实验大题全吃透，生物稳冲高分！',
  },
  english: {
    subjectId: 'english',
    name: '完形迷雾狐',
    title: '英语 · 语境模型试炼',
    emoji: '★',
    accentColor: '#fbbf24',
    badgeClass: 'border-amber-400/60 bg-amber-500/15 text-amber-200',
    maxHp: 5,
    taunt: '长难句先抓主干，阅读找同义替换，完形看复现线索！',
    defeatLine: '熟词生义、语填与阅读逻辑全拿捏，英语高分稳了！',
  },
  chinese: {
    subjectId: 'chinese',
    name: '文言卷轴幽灵',
    title: '语文 · 踩分模板试炼',
    emoji: '★',
    accentColor: '#fb7185',
    badgeClass: 'border-rose-400/60 bg-rose-500/15 text-rose-200',
    maxHp: 5,
    taunt: '名句易错字、文言实虚词与现代文设误陷阱，接招吧！',
    defeatLine: '客观排错稳如泰山，主观踩点条理清晰，语文 105+ 冲鸭！',
  },
};

export const COACH_REACTIONS = {
  idle: [
    '先看顶部「名师速查卡」抓模型，再直接开刷本节母题，每首通 1 道新题即时发蜜罐币！',
    '遇到卡壳就点「提示」或切到左侧讲义对照，把四段式详解里的避坑点看透才算真掌握。',
    '按「未掌握优先」刷满当前章节全部题目，还能额外领取 +35 蜜罐币章节满星宝箱！',
  ],
  correct: [
    '精准命中！看看下方 3 秒口诀，把这类母题彻底焊进肌肉记忆里！',
    '思路很顺！新题首通奖励已即时入账，趁热打铁继续连击！',
    '稳稳拿分！考场上遇到同类变式直接套模型秒杀。',
  ],
  combo: [
    '连击暴击！伤害翻倍，这节核心模型已经被你彻底拿捏了！',
    '连续命中触发暴击！保持节奏，直奔本节满星宝箱！',
    '学神附体！连击暴击双倍破盾，刷题效率拉满！',
  ],
  wrong: [
    '没关系，现在踩坑比考场踩坑值 100 倍！已自动收入「错题急救本」，先看下方逐项排错。',
    '这道题的干扰项正是高考高频坑点，顺着下方分步推导过一遍立刻通透！',
    '点开左侧「名师速查卡」或「回看讲义」，把漏掉的边界条件补齐就能反杀！',
  ],
  victory: [
    '本轮试炼通关！战利品已入账，继续攻克剩余未掌握题即可解锁章节满星宝箱！',
    '大获全胜！这一节的核心考点已经稳稳收入囊中，继续向下一讲进发！',
  ],
  hintUsed: [
    '已展开口诀提示！顺着核心模型条件一步步推，答案马上浮现。',
    '先看模型思路再排错，学会方法比蒙对更值钱！',
  ],
} as const;

// ============================================================================
// 六科零基础学习方案：30天保底及格 / 60天稳步提分 / 90天系统通关
// ============================================================================

const BASE_ROI_MILESTONES_30: readonly SubjectRoiMilestone[] = [
  {
    subjectId: 'biology',
    name: '生物',
    emoji: '✦',
    fullScore: 100,
    passScore: 60,
    targetScore: 68,
    roiRank: 1,
    roiLabel: 'ROI #1 · 提分最快',
    roiNote: '理科里的“小文科”！紧扣一生教材黑体字与实验对照逻辑，30天从零冲 65~72 分最容易。',
    priorityChapters: ['biology-01', 'biology-02', 'biology-03', 'biology-05', 'biology-08'],
  },
  {
    subjectId: 'chinese',
    name: '语文',
    emoji: '✦',
    fullScore: 150,
    passScore: 90,
    targetScore: 98,
    roiRank: 2,
    roiLabel: 'ROI #2 · 稳拿底盘',
    roiNote: '默写6分+语用基础+现代文踩分模板+不跑题议论文（45+），保底直接过百！',
    priorityChapters: ['chinese-01', 'chinese-02', 'chinese-03', 'chinese-07'],
  },
  {
    subjectId: 'english',
    name: '英语',
    emoji: '✦',
    fullScore: 150,
    passScore: 90,
    targetScore: 92,
    roiRank: 3,
    roiLabel: 'ROI #3 · 高频词速成',
    roiNote: '死磕高频词群+阅读AB篇同义替换定位+应用文模板，零基础也能快速过及格线。',
    priorityChapters: ['english-01', 'english-03', 'english-04', 'english-07'],
  },
  {
    subjectId: 'chemistry',
    name: '化学',
    emoji: '✦',
    fullScore: 100,
    passScore: 60,
    targetScore: 62,
    roiRank: 4,
    roiLabel: 'ROI #4 · 套路固定',
    roiNote: '用一化价类二维图+守恒思维打通物质的量、氧化还原、离子共存与平衡电化学，选择题稳拿大半！',
    priorityChapters: ['chemistry-01', 'chemistry-02', 'chemistry-04', 'chemistry-05'],
  },
  {
    subjectId: 'math',
    name: '数学',
    emoji: '✦',
    fullScore: 150,
    passScore: 90,
    targetScore: 85,
    roiRank: 5,
    roiLabel: 'ROI #5 · 抓前8单选',
    roiNote: '用一数母题模型死守单选1~8（集合/复数/向量/三角/数列）+解答第15~17题第一问，坚决不恋战压轴难题！',
    priorityChapters: ['math-01', 'math-02', 'math-03', 'math-04', 'math-07'],
  },
  {
    subjectId: 'physics',
    name: '物理',
    emoji: '✦',
    fullScore: 100,
    passScore: 60,
    targetScore: 55,
    roiRank: 6,
    roiLabel: 'ROI #6 · 模型拿步骤分',
    roiNote: '先拿热学+近代物理+光学机械波送分块！再用黄夫人力学模型吃透受力分析、动能定理与实验模板。',
    priorityChapters: ['physics-09', 'physics-01', 'physics-02', 'physics-03'],
  },
];

export const GAOKAO_STUDY_PLANS: readonly GaokaoStudyPlan[] = [
  {
    id: 'plan30',
    title: '30天 · 保底及格突击计划',
    subtitle: '零基础急救版 · 只抓最肥的送分题与核心母题',
    badge: '30天急救 · 0 → 450+',
    targetScore: '450 ~ 470 分（六科及格线）',
    dailyHours: '每天 2.5 ~ 3 小时',
    accentBorder: 'border-rose-400/60',
    accentBg: 'bg-rose-500/12',
    accentText: 'text-rose-200',
    summary:
      '战略核心：“抓大放小，先拿提分性价比最高的生物/语文/英语/化学基础，数学死守一数前8单选+解答前3题第一问，物理先拿热光原+力学公式分！”',
    dailyBlocks: [
      {
        time: '早间 30 分钟',
        activity: '语文名句默写 + 英语高频词/语法速查卡',
        tip: '大声读出速查卡里的易错字和熟词生义，每天刷透 10 道 ★ 基础题！',
      },
      {
        time: '午间 45 分钟',
        activity: '生物 / 化学 1 讲名师讲义 + 拿满该讲题库宝箱',
        tip: '生物化学投入产出比最高，每刷透 1 讲直接领 +35 蜜罐币满星宝箱。',
      },
      {
        time: '晚间 60 分钟',
        activity: '数学一数前8题专项 或 黄夫人基础力学 + 闪电战',
        tip: '筛选「★ 送分必拿」和「未掌握优先」，把核心母题一题题啃穿。',
      },
      {
        time: '睡前 15 分钟',
        activity: '清空「错题急救本」里的 5 道错题',
        tip: '只看四段式详解里的「避坑点」与「3秒口诀」，大脑睡梦中自动巩固！',
      },
    ],
    phases: [
      {
        stage: '第 1~10 天 · 破冰拿送分',
        focus: '数学1~4讲 + 生物1~4讲 + 语文默写 + 英语核心词',
        milestone: '突破零基础恐惧，预估总分达到 340+',
      },
      {
        stage: '第 11~20 天 · 稳拿基础盘',
        focus: '化学1~6讲 + 物理送分模块(热/光/近代/力学基础) + 英语阅读定位',
        milestone: '六科送分题基本不丢，预估总分突破 410+',
      },
      {
        stage: '第 21~30 天 · 错题清零冲及格',
        focus: '猛刷「错题急救本」+ 每天 2 轮「5分钟六科闪电战」+ 作文/应用文模板',
        milestone: '稳稳冲过 450+ 及格线，考场敢写敢拿分！',
      },
    ],
    subjectMilestones: BASE_ROI_MILESTONES_30,
  },
  {
    id: 'plan60',
    title: '60天 · 稳步提分进阶计划',
    subtitle: '夯实六科主干 · 向 520+ 本科稳录线迈进',
    badge: '60天稳进 · 0 → 520+',
    targetScore: '515 ~ 540 分（稳过本科线）',
    dailyHours: '每天 3 ~ 3.5 小时',
    accentBorder: 'border-amber-400/60',
    accentBg: 'bg-amber-500/12',
    accentText: 'text-amber-200',
    summary:
      '战略核心：“前30天过完六科核心讲义与★基础题，后30天专攻★★母题稳拿（数学立几/概率/数列、物理电路磁场实验、化学平衡电化学、英语七选五/完形）！”',
    dailyBlocks: [
      {
        time: '早间 35 分钟',
        activity: '语文古诗文/文言实词 + 英语阅读/七选五技巧',
        tip: '每天刷完 1 个语文/英语专题小节，积累 3 个高频坑点与同义替换。',
      },
      {
        time: '午间 50 分钟',
        activity: '精读 1~2 讲速查卡与讲义 + 攻克全部 ★★ 母题',
        tip: '按 ROI 顺序推进：生物 → 化学 → 英语 → 语文 → 数学 → 物理。',
      },
      {
        time: '晚间 75 分钟',
        activity: '数理中档大题模板 + 专题错题复盘',
        tip: '对照四段式详解的分步推导，把解题步骤规范化，稳拿过程分。',
      },
      {
        time: '睡前 20 分钟',
        activity: '2 轮「5分钟六科闪电战」+ 错题消灭战',
        tip: '保持六科手感不冷，每首通 1 道新题即时涨蜜罐币与 XP！',
      },
    ],
    phases: [
      {
        stage: '第 1~20 天 · 全科地基筑牢',
        focus: '完成六科核心 45 讲阅读与 ★ 送分题 100% 掌握',
        milestone: '消除知识盲区，预估总分稳上 435+',
      },
      {
        stage: '第 21~45 天 · 中档母题发力期',
        focus: '攻克 ★★ 母题：生物遗传调节、化学平衡电化学、物理电磁力学、数学数列立几概率',
        milestone: '600+ 题库掌握率突破 55%，预估总分突破 495+',
      },
      {
        stage: '第 46~60 天 · 模板提速冲 525',
        focus: '打磨语英写作模板 + 大题得分套路 + 错题本二次清零',
        milestone: '总分稳站 520 ~ 540 分，稳健跨过本科线！',
      },
    ],
    subjectMilestones: BASE_ROI_MILESTONES_30.map((m) => ({
      ...m,
      targetScore:
        m.subjectId === 'math'
          ? 98
          : m.subjectId === 'physics'
            ? 66
            : m.subjectId === 'chemistry'
              ? 72
              : m.subjectId === 'biology'
                ? 76
                : m.subjectId === 'english'
                  ? 103
                  : 105,
    })),
  },
  {
    id: 'plan90',
    title: '90天 · 六科系统通关计划',
    subtitle: '全85讲吃透 + 613道母题全星征服 · 冲刺 580+',
    badge: '90天通关 · 0 → 580+',
    targetScore: '565 ~ 600 分（冲刺优质一本）',
    dailyHours: '每天 3.5 ~ 4 小时',
    accentBorder: 'border-emerald-400/60',
    accentBg: 'bg-emerald-500/12',
    accentText: 'text-emerald-200',
    summary:
      '战略核心：“三轮闭环复习！一轮85讲名师速查卡+讲义全通关、二轮613题逐章清空拿满85个章节宝箱、三轮★★★拔高与全科闪电战提速！”',
    dailyBlocks: [
      {
        time: '早间 40 分钟',
        activity: '语文全题型踩分模板 + 英语阅读/读后续写微描写',
        tip: '把语文作文分论点和英语读后续写金句练成考场肌肉记忆。',
      },
      {
        time: '上午/午间 60 分钟',
        activity: '数理化生精学 2 讲 + 章节题库 100% 满星通关',
        tip: '不仅选出答案，更要合上解析能复述「模型归类 + 排错依据」。',
      },
      {
        time: '晚间 80 分钟',
        activity: '★★★ 冲刺拔高题 + 数学训练卷 1~5 与实验/大题专题',
        tip: '专攻圆锥曲线、导数含参、电磁复合场、工艺流程与遗传实验大题。',
      },
      {
        time: '睡前 20 分钟',
        activity: '全科闪电战冲连击 + 错题急救本彻底清零',
        tip: '保持连胜火苗，攒 XP 一路冲到「Lv.20 星穹状元」！',
      },
    ],
    phases: [
      {
        stage: '第 1~35 天 · 一轮全 85 讲扫盲',
        focus: '逐科读完 85 讲大白话讲义与名师速查卡，建立六科完整知识地图',
        milestone: '85 讲全通，预估总分 470+',
      },
      {
        stage: '第 36~70 天 · 二轮 613 题全征服',
        focus: '逐章清空全部 ★ / ★★ / ★★★ 题库，拿下章节满星宝箱并复盘错题',
        milestone: '613 题掌握率 > 85%，预估总分 545+',
      },
      {
        stage: '第 71~90 天 · 三轮模拟冲刺 580+',
        focus: '攻克数学 5 套训练卷与理化生实验大题 + 限时闪电战提速',
        milestone: '从零基础华丽逆袭 580+，自信走进考场！',
      },
    ],
    subjectMilestones: BASE_ROI_MILESTONES_30.map((m) => ({
      ...m,
      targetScore:
        m.subjectId === 'math'
          ? 115
          : m.subjectId === 'physics'
            ? 78
            : m.subjectId === 'chemistry'
              ? 82
              : m.subjectId === 'biology'
                ? 86
                : m.subjectId === 'english'
                  ? 118
                  : 115,
    })),
  },
];

// ============================================================================
// 全 6 科题库 & 全 85 讲名师速查卡统一聚合导出
// ============================================================================

export const GAOKAO_QUIZ_BANK: readonly GaokaoQuestion[] = [
  ...MATH_QUESTIONS,
  ...PHYSICS_QUESTIONS,
  ...CHEMISTRY_QUESTIONS,
  ...BIOLOGY_QUESTIONS,
  ...ENGLISH_QUESTIONS,
  ...CHINESE_QUESTIONS,
];

export const GAOKAO_QUESTIONS_BY_SUBJECT: Readonly<
  Record<GaokaoSubjectId, readonly GaokaoQuestion[]>
> = {
  math: MATH_QUESTIONS,
  physics: PHYSICS_QUESTIONS,
  chemistry: CHEMISTRY_QUESTIONS,
  biology: BIOLOGY_QUESTIONS,
  english: ENGLISH_QUESTIONS,
  chinese: CHINESE_QUESTIONS,
};

export const GAOKAO_CHEAT_CARDS: readonly ChapterCheatCard[] = [
  ...MATH_CHEAT_CARDS,
  ...PHYSICS_CHEAT_CARDS,
  ...CHEMISTRY_CHEAT_CARDS,
  ...BIOLOGY_CHEAT_CARDS,
  ...ENGLISH_CHEAT_CARDS,
  ...CHINESE_CHEAT_CARDS,
];

export const GAOKAO_CHEAT_CARDS_BY_CHAPTER: Readonly<Record<string, ChapterCheatCard>> =
  GAOKAO_CHEAT_CARDS.reduce(
    (acc, card) => {
      acc[card.chapterId] = card;
      return acc;
    },
    Object.create(null) as Record<string, ChapterCheatCard>,
  );

export function getChapterCheatCard(chapterId: string): ChapterCheatCard | null {
  return Object.prototype.hasOwnProperty.call(GAOKAO_CHEAT_CARDS_BY_CHAPTER, chapterId)
    ? GAOKAO_CHEAT_CARDS_BY_CHAPTER[chapterId]
    : null;
}

export function getQuestionsForChapter(
  subjectId: GaokaoSubjectId,
  chapterId: string,
): GaokaoQuestion[] {
  const pool = Object.prototype.hasOwnProperty.call(
    GAOKAO_QUESTIONS_BY_SUBJECT,
    subjectId,
  )
    ? GAOKAO_QUESTIONS_BY_SUBJECT[subjectId]
    : [];
  if (pool.length === 0) return [];
  const exact = pool.filter((q) => q.chapterId === chapterId);
  if (exact.length > 0) return exact;
  return [...pool].sort((a, b) => a.difficulty - b.difficulty);
}

/** 首次攻克新题的即时高额收益（按难度分档，不受每日轮次上限限制） */
export function getFirstMasteryReward(difficulty: 1 | 2 | 3): {
  coins: number;
  xp: number;
} {
  if (difficulty === 1) return { coins: 4, xp: 15 };
  if (difficulty === 2) return { coins: 6, xp: 22 };
  return { coins: 8, xp: 30 };
}

export function getGaokaoLevelInfo(xp: number): {
  level: number;
  title: string;
  currentLevelXp: number;
  nextLevelXp: number;
  pct: number;
} {
  const LEVELS: readonly { minXp: number; title: string }[] = [
    { minXp: 0, title: '萌新觉醒' },
    { minXp: 80, title: '识字学童' },
    { minXp: 180, title: '送分猎手' },
    { minXp: 320, title: '基础稳健' },
    { minXp: 500, title: '口诀达人' },
    { minXp: 720, title: '刷题骑士' },
    { minXp: 980, title: '六科新锐' },
    { minXp: 1300, title: '及格先锋' },
    { minXp: 1680, title: '稳步提分' },
    { minXp: 2150, title: '本科冲锋' },
    { minXp: 2700, title: '错题克星' },
    { minXp: 3350, title: '母题大师' },
    { minXp: 4100, title: '黑马逆袭' },
    { minXp: 4950, title: '全科统帅' },
    { minXp: 5900, title: '星穹学霸' },
    { minXp: 7000, title: '高考战神' },
    { minXp: 8300, title: '清北预备' },
    { minXp: 9800, title: '六科宗师' },
    { minXp: 11600, title: '满星传奇' },
    { minXp: 13800, title: '星穹状元' },
  ];

  const safeXp = typeof xp === 'number' && Number.isFinite(xp) ? Math.max(0, xp) : 0;

  let idx = 0;
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (safeXp >= LEVELS[i].minXp) {
      idx = i;
      break;
    }
  }
  const curMin = LEVELS[idx].minXp;
  const nextMin = idx + 1 < LEVELS.length ? LEVELS[idx + 1].minXp : curMin + 2000;
  const span = Math.max(1, nextMin - curMin);
  const pct =
    idx === LEVELS.length - 1
      ? 100
      : Math.max(0, Math.min(100, Math.round(((safeXp - curMin) / span) * 100)));

  return {
    level: idx + 1,
    title: LEVELS[idx].title,
    currentLevelXp: Math.max(0, safeXp - curMin),
    nextLevelXp: span,
    pct,
  };
}
