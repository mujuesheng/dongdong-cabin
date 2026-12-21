// ============================================================================
// 《高考突击 · 六科零基础趣味通关学院》核心类型定义
// 覆盖 6 科 × 全 85 讲（0 空壳）· 名师方法论速查卡 + 四段式深度详解
// ============================================================================

export type GaokaoSubjectId =
  | 'math'
  | 'physics'
  | 'chemistry'
  | 'biology'
  | 'english'
  | 'chinese';

export interface GaokaoQuestion {
  readonly id: string;
  readonly subjectId: GaokaoSubjectId;
  readonly chapterId: string;
  readonly topic: string;
  readonly difficulty: 1 | 2 | 3; // 1=★送分必拿, 2=★★母题稳拿, 3=★★★冲刺拔高
  readonly prompt: string;
  readonly options: readonly [string, string, string, string];
  readonly correctIndex: 0 | 1 | 2 | 3;
  readonly metaphorHint: string;
  readonly explanation: string;
  /** 名师模型 / 考点归类标签（如：一数母题 · 集合数轴法 / 黄夫人模型 · 整体隔离法） */
  readonly modelTag: string;
  /** 分步推导路径（2-4步，支持行内 $...$ KaTeX 公式） */
  readonly steps: readonly string[];
  /** 逐项排错与高考高频挖坑点 */
  readonly pitfalls: string;
  /** 3 秒秒杀口诀 / 二级结论 */
  readonly takeaway: string;
}

export interface ChapterCheatCard {
  readonly chapterId: string;
  readonly subjectId: GaokaoSubjectId;
  /** 名师方法论流派标签（如：一数 · 母题模型精讲 / 黄夫人 · 受力与过程建模） */
  readonly teacherStyle: string;
  /** 一句话抓核心本质 */
  readonly coreIdea: string;
  /** 核心公式 / 解题通法 / 二级结论（支持 $...$ KaTeX 公式） */
  readonly keyFormulas: readonly string[];
  /** 高考高频踩坑与避坑清单 */
  readonly commonTraps: readonly string[];
  /** 3 秒必背口诀 */
  readonly memoryChant: string;
}

export interface SubjectBoss {
  readonly subjectId: GaokaoSubjectId;
  readonly name: string;
  readonly title: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly badgeClass: string;
  readonly maxHp: number;
  readonly taunt: string;
  readonly defeatLine: string;
}

export interface StudyRoutineBlock {
  readonly time: string;
  readonly activity: string;
  readonly tip: string;
}

export interface StudyPhase {
  readonly stage: string;
  readonly focus: string;
  readonly milestone: string;
}

export interface SubjectRoiMilestone {
  readonly subjectId: GaokaoSubjectId;
  readonly name: string;
  readonly emoji: string;
  readonly fullScore: number;
  readonly passScore: number;
  readonly targetScore: number;
  readonly roiRank: number;
  readonly roiLabel: string;
  readonly roiNote: string;
  readonly priorityChapters: readonly string[];
}

export interface GaokaoStudyPlan {
  readonly id: 'plan30' | 'plan60' | 'plan90';
  readonly title: string;
  readonly subtitle: string;
  readonly badge: string;
  readonly targetScore: string;
  readonly dailyHours: string;
  readonly accentBorder: string;
  readonly accentBg: string;
  readonly accentText: string;
  readonly summary: string;
  readonly dailyBlocks: readonly StudyRoutineBlock[];
  readonly phases: readonly StudyPhase[];
  readonly subjectMilestones: readonly SubjectRoiMilestone[];
}
