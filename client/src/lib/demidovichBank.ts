/**
 * Curated 60-Problem Classic Bank from 《吉米多维奇数学分析习题集》
 * Covering all 8 Chapters / Volumes with verified KaTeX expressions,
 * symbolic-numeric evaluation specs, step rubrics, and full official solutions.
 */

export type DemidovichChapterId =
  | 'ch1'
  | 'ch2'
  | 'ch3'
  | 'ch4'
  | 'ch5'
  | 'ch6'
  | 'ch7'
  | 'ch8';

export interface DemidovichChapter {
  readonly id: DemidovichChapterId;
  readonly index: number;
  readonly name: string;
  readonly shortName: string;
  readonly subtitle: string;
  readonly emoji: string;
  readonly accent: string;
}

export interface DemidovichEvalSpec {
  readonly expr: string;
  readonly vars: readonly string[];
  readonly domain: Readonly<Record<string, readonly [number, number]>>;
  readonly upToConstant?: boolean;
}

export interface DemidovichKeyStep {
  readonly label: string;
  readonly patterns: readonly string[];
  readonly weight: number;
}

export interface DemidovichProblem {
  readonly id: string;
  readonly number: string;
  readonly chapterId: DemidovichChapterId;
  readonly chapterName: string;
  readonly title: string;
  readonly difficulty: 1 | 2 | 3 | 4 | 5;
  readonly kind: 'compute' | 'proof' | 'mixed';
  readonly tags: readonly string[];
  readonly statementLatex: string;
  readonly hintLatex: string;
  readonly answerLatex: string;
  readonly evalSpec?: DemidovichEvalSpec;
  readonly keySteps: readonly DemidovichKeyStep[];
  readonly solutionLatex: string;
}

export const DEMIDOVICH_CHAPTERS: readonly DemidovichChapter[] = [
  {
    id: 'ch1',
    index: 1,
    name: '第1章 函数与极限',
    shortName: '函数与极限',
    subtitle: '数列极限 · Stolz · 夹逼 · 重要极限 · 连续性',
    emoji: '∞',
    accent: 'sky',
  },
  {
    id: 'ch2',
    index: 2,
    name: '第2章 导数与微分',
    shortName: '导数与微分',
    subtitle: '复合求导 · 隐函数 · 参数二阶导 · 莱布尼茨',
    emoji: '∂',
    accent: 'violet',
  },
  {
    id: 'ch3',
    index: 3,
    name: '第3章 微分中值定理与泰勒公式',
    shortName: '中值与泰勒',
    subtitle: '罗尔 · 拉格朗日 · 柯西 · 洛必达 · 麦克劳林',
    emoji: 'Δ',
    accent: 'amber',
  },
  {
    id: 'ch4',
    index: 4,
    name: '第4章 不定积分',
    shortName: '不定积分',
    subtitle: '凑微分 · 三角换元 · 分部积分 · 有理与欧拉代换',
    emoji: '∫',
    accent: 'emerald',
  },
  {
    id: 'ch5',
    index: 5,
    name: '第5章 定积分与反常积分',
    shortName: '定积分与广义',
    subtitle: '黎曼和 · 区间再现 · 变上限 · 瑕积分与敛散',
    emoji: '∮',
    accent: 'cyan',
  },
  {
    id: 'ch6',
    index: 6,
    name: '第6章 多元函数微分学',
    shortName: '多元微分学',
    subtitle: '偏导 · 全微分 · 链式法则 · 隐函数 · 拉格朗日乘数',
    emoji: '∇',
    accent: 'rose',
  },
  {
    id: 'ch7',
    index: 7,
    name: '第7章 重积分与曲线曲面积分',
    shortName: '重积分与场论',
    subtitle: '交换次序 · 极/球坐标 · 格林公式 · 高斯散度',
    emoji: '∬',
    accent: 'fuchsia',
  },
  {
    id: 'ch8',
    index: 8,
    name: '第8章 级数与含参变量积分',
    shortName: '级数与含参积分',
    subtitle: '比值/交错判别 · 幂级数求和 · 傅里叶 · 含参求导',
    emoji: '∑',
    accent: 'indigo',
  },
] as const;

export const DEMIDOVICH_PROBLEMS: readonly DemidovichProblem[] = [
  // =========================================================================
  // 第1章 函数与极限 (10题)
  // =========================================================================
  {
    id: 'dem-0053',
    number: '№ 53',
    chapterId: 'ch1',
    chapterName: '第1章 函数与极限',
    title: '有理分式数列极限',
    difficulty: 1,
    kind: 'compute',
    tags: ['数列极限', '最高次项', '代数化简'],
    statementLatex:
      '求数列极限：$$\\lim_{n\\to\\infty}\\frac{(n+1)^3-(n-1)^3}{(n+1)^2+(n-1)^2}$$',
    hintLatex: '展开分子与分母中的完全立方和完全平方，消去奇数次项后同除以最高次幂 $n^2$。',
    answerLatex: '3',
    evalSpec: { expr: '3', vars: [], domain: {} },
    keySteps: [
      { label: '展开并化简分子分母', patterns: ['6n^2', '2n^2', '展开', '化简'], weight: 0.5 },
      { label: '分子分母同除最高次幂取极限', patterns: ['n^2', '1/n', '最高次', 'lim'], weight: 0.5 },
    ],
    solutionLatex:
      '展开分子与分母：\n$$(n+1)^3-(n-1)^3 = (n^3+3n^2+3n+1)-(n^3-3n^2+3n-1) = 6n^2+2$$\n$$(n+1)^2+(n-1)^2 = (n^2+2n+1)+(n^2-2n+1) = 2n^2+2$$\n分子分母同除以 $n^2$，得：\n$$\\lim_{n\\to\\infty}\\frac{6+\\frac{2}{n^2}}{2+\\frac{2}{n^2}} = \\frac{6}{2} = 3$$',
  },
  {
    id: 'dem-0074',
    number: '№ 74',
    chapterId: 'ch1',
    chapterName: '第1章 函数与极限',
    title: 'Stolz 定理求平方和极限',
    difficulty: 2,
    kind: 'compute',
    tags: ['Stolz定理', '数列极限', '幂和公式'],
    statementLatex:
      '求数列极限：$$\\lim_{n\\to\\infty}\\frac{1^2+2^2+\\cdots+n^2}{n^3}$$',
    hintLatex: '可用 $\\frac{\\infty}{\\infty}$ 型 Stolz 定理差分相除，或直接代入自然数平方和公式 $\\frac{n(n+1)(2n+1)}{6}$。',
    answerLatex: '\\frac{1}{3}',
    evalSpec: { expr: '1/3', vars: [], domain: {} },
    keySteps: [
      { label: '应用 Stolz 定理或平方和公式', patterns: ['stolz', '施托尔茨', '2n+1', 'n(n+1)', '差分', 'n^3-(n-1)^3'], weight: 0.55 },
      { label: '比较最高次系数得极限', patterns: ['3n^2', '6n^3', '1/3', '\\frac{1}{3}'], weight: 0.45 },
    ],
    solutionLatex:
      '方法一（Stolz 定理）：分母 $b_n = n^3$ 严格单调递增且趋于 $+\\infty$，故\n$$\\lim_{n\\to\\infty}\\frac{1^2+2^2+\\cdots+n^2}{n^3} = \\lim_{n\\to\\infty}\\frac{n^2}{n^3-(n-1)^3} = \\lim_{n\\to\\infty}\\frac{n^2}{3n^2-3n+1} = \\frac{1}{3}$$\n方法二（求和公式）：$1^2+\\cdots+n^2 = \\frac{n(n+1)(2n+1)}{6}$，故极限为 $\\frac{2}{6} = \\frac{1}{3}$。',
  },
  {
    id: 'dem-0086',
    number: '№ 86',
    chapterId: 'ch1',
    chapterName: '第1章 函数与极限',
    title: '夹逼准则求根式和极限',
    difficulty: 2,
    kind: 'compute',
    tags: ['夹逼准则', '放缩', '数列极限'],
    statementLatex:
      '利用夹逼准则求极限：$$\\lim_{n\\to\\infty}\\left(\\frac{1}{\\sqrt{n^2+1}}+\\frac{1}{\\sqrt{n^2+2}}+\\cdots+\\frac{1}{\\sqrt{n^2+n}}\\right)$$',
    hintLatex: '将每一项的分母分别放大为 $\\sqrt{n^2+n}$、缩小为 $\\sqrt{n^2+1}$，再对两端取极限。',
    answerLatex: '1',
    evalSpec: { expr: '1', vars: [], domain: {} },
    keySteps: [
      { label: '构造上下界不等式放缩', patterns: ['\\le', '<=', '放缩', 'n^2+n', 'n^2+1'], weight: 0.55 },
      { label: '应用夹逼准则得出极限', patterns: ['夹逼', '迫敛', '两边', 'squeeze', '=1', '= 1'], weight: 0.45 },
    ],
    solutionLatex:
      '记所求和式为 $x_n$，注意到共有 $n$ 项，最大项为 $\\frac{1}{\\sqrt{n^2+1}}$，最小项为 $\\frac{1}{\\sqrt{n^2+n}}$，于是\n$$\\frac{n}{\\sqrt{n^2+n}} \\le x_n \\le \\frac{n}{\\sqrt{n^2+1}}$$\n两边分别取极限：\n$$\\lim_{n\\to\\infty}\\frac{n}{\\sqrt{n^2+n}} = \\lim_{n\\to\\infty}\\frac{1}{\\sqrt{1+\\frac{1}{n}}} = 1,\\quad \\lim_{n\\to\\infty}\\frac{n}{\\sqrt{n^2+1}} = 1$$\n由夹逼准则得 $\\lim_{n\\to\\infty} x_n = 1$。',
  },
  {
    id: 'dem-0451',
    number: '№ 451',
    chapterId: 'ch1',
    chapterName: '第1章 函数与极限',
    title: '无理分式换元消零因子',
    difficulty: 2,
    kind: 'compute',
    tags: ['函数极限', '换元法', '因式分解'],
    statementLatex:
      '求函数极限：$$\\lim_{x\\to 1}\\frac{\\sqrt[3]{x}-1}{\\sqrt{x}-1}$$',
    hintLatex: '令 $x = t^6$（取 $2$ 与 $3$ 的最小公倍数），即可把根式全部化为多项式因式分解。',
    answerLatex: '\\frac{2}{3}',
    evalSpec: { expr: '2/3', vars: [], domain: {} },
    keySteps: [
      { label: '作换元 $x=t^6$ 或分子分母有理化', patterns: ['t^6', '换元', '洛必达', '因式分解', '有理化'], weight: 0.5 },
      { label: '约去零因子 $(t-1)$ 并代值', patterns: ['t-1', 't+1', 't^2+t+1', '2/3', '\\frac{2}{3}'], weight: 0.5 },
    ],
    solutionLatex:
      '令 $x = t^6$，当 $x \\to 1$ 时 $t \\to 1$，则\n$$\\lim_{x\\to 1}\\frac{\\sqrt[3]{x}-1}{\\sqrt{x}-1} = \\lim_{t\\to 1}\\frac{t^2-1}{t^3-1} = \\lim_{t\\to 1}\\frac{(t-1)(t+1)}{(t-1)(t^2+t+1)} = \\lim_{t\\to 1}\\frac{t+1}{t^2+t+1} = \\frac{2}{3}$$',
  },
  {
    id: 'dem-0473',
    number: '№ 473',
    chapterId: 'ch1',
    chapterName: '第1章 函数与极限',
    title: '第一重要极限与半角公式',
    difficulty: 1,
    kind: 'compute',
    tags: ['重要极限', '三角恒等式', '等价无穷小'],
    statementLatex:
      '求函数极限：$$\\lim_{x\\to 0}\\frac{1-\\cos x}{x^2}$$',
    hintLatex: '利用半角公式 $1-\\cos x = 2\\sin^2\\frac{x}{2}$，结合第一重要极限 $\\lim_{u\\to 0}\\frac{\\sin u}{u} = 1$。',
    answerLatex: '\\frac{1}{2}',
    evalSpec: { expr: '1/2', vars: [], domain: {} },
    keySteps: [
      { label: '三角恒等变形或等价无穷小', patterns: ['\\sin', '半角', '1+\\cos', '洛必达', '等价'], weight: 0.5 },
      { label: '应用第一重要极限求值', patterns: ['1/2', '\\frac{1}{2}', '0.5'], weight: 0.5 },
    ],
    solutionLatex:
      '由半角公式 $1-\\cos x = 2\\sin^2\\frac{x}{2}$，有\n$$\\lim_{x\\to 0}\\frac{1-\\cos x}{x^2} = \\lim_{x\\to 0}\\frac{2\\sin^2\\frac{x}{2}}{4\\left(\\frac{x}{2}\\right)^2} = \\frac{1}{2}\\left(\\lim_{x\\to 0}\\frac{\\sin\\frac{x}{2}}{\\frac{x}{2}}\\right)^2 = \\frac{1}{2}$$',
  },
  {
    id: 'dem-0496',
    number: '№ 496',
    chapterId: 'ch1',
    chapterName: '第1章 函数与极限',
    title: '经典 $1^\\infty$ 型幂指函数极限',
    difficulty: 3,
    kind: 'compute',
    tags: ['1^∞型', '对数化', '泰勒展开'],
    statementLatex:
      '求幂指函数极限：$$\\lim_{x\\to 0}\\left(\\frac{\\sin x}{x}\\right)^{\\frac{1}{x^2}}$$',
    hintLatex: '先取自然对数化为 $\\exp\\left(\\lim_{x\\to 0}\\frac{1}{x^2}\\ln\\frac{\\sin x}{x}\\right)$，再利用 $\\ln(1+u)\\sim u$ 与 $\\sin x = x - \\frac{x^3}{6} + o(x^3)$。',
    answerLatex: 'e^{-\\frac{1}{6}}',
    evalSpec: { expr: 'exp(-1/6)', vars: [], domain: {} },
    keySteps: [
      { label: '取对数化为指数型 $e^{\\lim \\dots}$', patterns: ['\\ln', 'exp', 'e^{', '1^\\infty', '对数'], weight: 0.35 },
      { label: '化简为 $\\lim_{x\\to 0}\\frac{\\sin x - x}{x^3}$', patterns: ['\\sin x - x', '\\sin x-x', 'x^3', '等价'], weight: 0.35 },
      { label: '求出指数极限 $-1/6$ 并还原', patterns: ['-1/6', '-\\frac{1}{6}', 'e^{-'], weight: 0.3 },
    ],
    solutionLatex:
      '这是 $1^\\infty$ 型未定式。令原极限为 $L$，取对数：\n$$\\ln L = \\lim_{x\\to 0}\\frac{\\ln\\left(1+\\frac{\\sin x - x}{x}\\right)}{x^2} = \\lim_{x\\to 0}\\frac{\\sin x - x}{x^3}$$\n利用泰勒展开 $\\sin x = x - \\frac{x^3}{6} + o(x^3)$（或洛必达法则两次），得\n$$\\ln L = \\lim_{x\\to 0}\\frac{-\\frac{x^3}{6}+o(x^3)}{x^3} = -\\frac{1}{6}$$\n因此 $L = e^{-\\frac{1}{6}}$。',
  },
  {
    id: 'dem-0515',
    number: '№ 515',
    chapterId: 'ch1',
    chapterName: '第1章 函数与极限',
    title: '第二重要极限含参推广',
    difficulty: 2,
    kind: 'compute',
    tags: ['第二重要极限', '含参极限', '1^∞型'],
    statementLatex:
      '求含参数 $a$ 的极限：$$\\lim_{x\\to\\infty}\\left(\\frac{x+a}{x-a}\\right)^x$$',
    hintLatex: '将底数拆为 $1 + \\frac{2a}{x-a}$，再凑出标准形式 $\\left(1 + \\frac{1}{u}\\right)^u \\to e$。',
    answerLatex: 'e^{2a}',
    evalSpec: { expr: 'exp(2*a)', vars: ['a'], domain: { a: [-2, 2] } },
    keySteps: [
      { label: '分离常数写成 $1 + \\frac{2a}{x-a}$', patterns: ['2a', 'x-a', '1+', '对数', '\\ln'], weight: 0.5 },
      { label: '应用第二重要极限得出 $e^{2a}$', patterns: ['e^{2a}', 'exp(2a)', '第二重要'], weight: 0.5 },
    ],
    solutionLatex:
      '将底数改写为 $1 + \\frac{2a}{x-a}$，则\n$$\\lim_{x\\to\\infty}\\left(\\frac{x+a}{x-a}\\right)^x = \\lim_{x\\to\\infty}\\left[\\left(1+\\frac{2a}{x-a}\\right)^{\\frac{x-a}{2a}}\\right]^{\\frac{2ax}{x-a}}$$\n当 $x\\to\\infty$ 时，中括号内趋于 $e$，指数 $\\frac{2ax}{x-a} \\to 2a$，故原极限为 $e^{2a}$。',
  },
  {
    id: 'dem-0538',
    number: '№ 538',
    chapterId: 'ch1',
    chapterName: '第1章 函数与极限',
    title: '对数与三角混合无穷小展开',
    difficulty: 3,
    kind: 'compute',
    tags: ['泰勒展开', '等价无穷小', '高阶无穷小'],
    statementLatex:
      '求函数极限：$$\\lim_{x\\to 0}\\frac{\\ln(1+\\tan x)-\\sin x}{x^2}$$',
    hintLatex: '注意分子是相减形式不能随意单步替换！需将 $\\ln(1+\\tan x)$ 展开到 $x^2$ 阶：$\\tan x - \\frac{1}{2}\\tan^2 x + o(x^2)$。',
    answerLatex: '-\\frac{1}{2}',
    evalSpec: { expr: '-1/2', vars: [], domain: {} },
    keySteps: [
      { label: '展开 $\\ln(1+\\tan x)$ 至 $x^2$ 阶或使用洛必达', patterns: ['\\tan^2', 'x^2/2', '\\frac{x^2}{2}', '洛必达', '泰勒', '展开'], weight: 0.55 },
      { label: '消去一次项 $x$ 并计算系数', patterns: ['-1/2', '-\\frac{1}{2}', '-0.5'], weight: 0.45 },
    ],
    solutionLatex:
      '当 $x\\to 0$ 时，$\\tan x = x + o(x^2)$，$\\sin x = x + o(x^2)$，而\n$$\\ln(1+\\tan x) = \\tan x - \\frac{1}{2}\\tan^2 x + o(x^2) = x - \\frac{1}{2}x^2 + o(x^2)$$\n于是\n$$\\lim_{x\\to 0}\\frac{\\ln(1+\\tan x)-\\sin x}{x^2} = \\lim_{x\\to 0}\\frac{-\\frac{1}{2}x^2 + o(x^2)}{x^2} = -\\frac{1}{2}$$',
  },
  {
    id: 'dem-0564',
    number: '№ 564',
    chapterId: 'ch1',
    chapterName: '第1章 函数与极限',
    title: '指数差等价无穷小极限',
    difficulty: 2,
    kind: 'compute',
    tags: ['指数极限', '等价无穷小', '对数'],
    statementLatex:
      '设 $a>0, b>0$，求极限：$$\\lim_{x\\to 0}\\frac{a^x - b^x}{x}$$',
    hintLatex: '拆分为 $\\frac{a^x - 1}{x} - \\frac{b^x - 1}{x}$，利用 $c^x - 1 \\sim x\\ln c$（$x\\to 0$）。',
    answerLatex: '\\ln\\frac{a}{b}',
    evalSpec: { expr: 'ln(a/b)', vars: ['a', 'b'], domain: { a: [0.5, 4], b: [0.5, 4] } },
    keySteps: [
      { label: '拆项为 $(a^x-1)-(b^x-1)$ 或洛必达求导', patterns: ['a^x-1', 'a^x - 1', 'e^{x\\ln', '洛必达', '等价'], weight: 0.5 },
      { label: '合并对数差得 $\\ln\\frac{a}{b}$', patterns: ['\\ln a', '\\ln b', '\\ln\\frac{a}{b}', '\\ln(a/b)'], weight: 0.5 },
    ],
    solutionLatex:
      '加减 $1$ 拆项：\n$$\\lim_{x\\to 0}\\frac{a^x - b^x}{x} = \\lim_{x\\to 0}\\frac{a^x - 1}{x} - \\lim_{x\\to 0}\\frac{b^x - 1}{x} = \\ln a - \\ln b = \\ln\\frac{a}{b}$$',
  },
  {
    id: 'dem-0679',
    number: '№ 679',
    chapterId: 'ch1',
    chapterName: '第1章 函数与极限',
    title: '闭区间连续函数水平弦定理',
    difficulty: 3,
    kind: 'proof',
    tags: ['连续性', '零点定理', '介值定理', '证明题'],
    statementLatex:
      '设函数 $f(x)$ 在闭区间 $[0, 1]$ 上连续，且 $f(0) = f(1)$。证明：至少存在一点 $\\xi \\in \\left[0, \\frac{1}{2}\\right]$，使得 $$f(\\xi) = f\\left(\\xi + \\frac{1}{2}\\right)$$',
    hintLatex: '构造辅助函数 $g(x) = f\\left(x + \\frac{1}{2}\\right) - f(x)$，考察 $g(0)$ 与 $g\\left(\\frac{1}{2}\\right)$ 的符号关系。',
    answerLatex: '\\text{令 } g(x)=f(x+\\frac{1}{2})-f(x),\\ g(0)+g(\\frac{1}{2})=0',
    keySteps: [
      { label: '构造连续辅助函数 $g(x)=f(x+\\frac{1}{2})-f(x)$', patterns: ['g(x)', 'h(x)', 'F(x)', 'f(x+\\frac{1}{2})', 'f(x+1/2)', '辅助函数'], weight: 0.35 },
      { label: '验证端点和 $g(0)+g(\\frac{1}{2})=0$ 或异号', patterns: ['g(0)', 'g(\\frac{1}{2})', 'g(1/2)', 'f(0)=f(1)', 'f(1)-f(0)', '异号', '\\le 0', '<= 0'], weight: 0.35 },
      { label: '应用闭区间连续函数零点/介值定理得出结论', patterns: ['零点', '介值', '连续', '\\xi', '存在'], weight: 0.3 },
    ],
    solutionLatex:
      '证明：构造辅助函数\n$$g(x) = f\\left(x + \\frac{1}{2}\\right) - f(x),\\quad x \\in \\left[0, \\frac{1}{2}\\right]$$\n由于 $f(x)$ 在 $[0, 1]$ 上连续，故 $g(x)$ 在 $\\left[0, \\frac{1}{2}\\right]$ 上连续。计算端点值之和：\n$$g(0) + g\\left(\\frac{1}{2}\\right) = \\left[f\\left(\\frac{1}{2}\\right) - f(0)\\right] + \\left[f(1) - f\\left(\\frac{1}{2}\\right)\\right] = f(1) - f(0) = 0$$\n由此可知 $g(0) = -g\\left(\\frac{1}{2}\\right)$，从而 $g(0)\\cdot g\\left(\\frac{1}{2}\\right) \\le 0$。\n若 $g(0) = 0$，取 $\\xi = 0$ 即满足题意；否则 $g(0)$ 与 $g\\left(\\frac{1}{2}\\right)$ 异号，由闭区间连续函数的零点存在定理，必存在 $\\xi \\in \\left(0, \\frac{1}{2}\\right)$ 使得 $g(\\xi) = 0$，即 $f(\\xi) = f\\left(\\xi + \\frac{1}{2}\\right)$。证毕。',
  },

  // =========================================================================
  // 第2章 导数与微分 (8题)
  // =========================================================================
  {
    id: 'dem-0865',
    number: '№ 865',
    chapterId: 'ch2',
    chapterName: '第2章 导数与微分',
    title: '反双曲正弦型复合函数求导',
    difficulty: 2,
    kind: 'compute',
    tags: ['复合求导', '对数函数', '根式化简'],
    statementLatex:
      '求函数 $y = \\ln\\left(x + \\sqrt{x^2 + a^2}\\right)$（$a > 0$）的一阶导数 $y\'$。',
    hintLatex: '按链式法则求导后，把分子通分即可与分母 $x + \\sqrt{x^2+a^2}$ 完美约去！',
    answerLatex: '\\frac{1}{\\sqrt{x^2+a^2}}',
    evalSpec: { expr: '1/sqrt(x^2 + a^2)', vars: ['x', 'a'], domain: { x: [-3, 3], a: [0.5, 3] } },
    keySteps: [
      { label: '应用对数与根式链式法则', patterns: ['\\frac{1}{x+', '链式', '\\sqrt{x^2+a^2}', '2x'], weight: 0.5 },
      { label: '通分约去公因式 $x+\\sqrt{x^2+a^2}$', patterns: ['通分', '约', '\\frac{1}{\\sqrt{x^2+a^2}}', '1/\\sqrt'], weight: 0.5 },
    ],
    solutionLatex:
      '由复合函数链式求导法则：\n$$y\' = \\frac{1}{x+\\sqrt{x^2+a^2}} \\cdot \\left(1 + \\frac{2x}{2\\sqrt{x^2+a^2}}\\right) = \\frac{1}{x+\\sqrt{x^2+a^2}} \\cdot \\frac{\\sqrt{x^2+a^2}+x}{\\sqrt{x^2+a^2}} = \\frac{1}{\\sqrt{x^2+a^2}}$$',
  },
  {
    id: 'dem-0952',
    number: '№ 952',
    chapterId: 'ch2',
    chapterName: '第2章 导数与微分',
    title: '幂指函数对数求导法',
    difficulty: 1,
    kind: 'compute',
    tags: ['对数求导', '幂指函数', '一阶导数'],
    statementLatex:
      '求幂指函数 $y = x^x$（$x > 0$）的导数 $y\'$。',
    hintLatex: '两边同时取自然对数得 $\\ln y = x\\ln x$，再对 $x$ 隐函数求导（或改写为 $e^{x\\ln x}$）。',
    answerLatex: 'x^x(\\ln x + 1)',
    evalSpec: { expr: 'x^x * (ln(x) + 1)', vars: ['x'], domain: { x: [0.3, 3] } },
    keySteps: [
      { label: '取对数 $\\ln y = x\\ln x$ 或化为 $e^{x\\ln x}$', patterns: ['\\ln y', 'e^{x\\ln x}', '取对数', '对数求导'], weight: 0.5 },
      { label: '乘积法则求导并回代 $y=x^x$', patterns: ['\\ln x', 'x^x', '+1', '+ 1'], weight: 0.5 },
    ],
    solutionLatex:
      '两边取自然对数得 $\\ln y = x\\ln x$。两边对 $x$ 求导：\n$$\\frac{y\'}{y} = \\ln x + x \\cdot \\frac{1}{x} = \\ln x + 1$$\n故 $y\' = x^x(\\ln x + 1)$。',
  },
  {
    id: 'dem-1031',
    number: '№ 1031',
    chapterId: 'ch2',
    chapterName: '第2章 导数与微分',
    title: '笛卡尔叶形线隐函数求导',
    difficulty: 2,
    kind: 'compute',
    tags: ['隐函数求导', '笛卡尔叶形线', '乘积法则'],
    statementLatex:
      '设笛卡尔叶形线方程 $x^3 + y^3 - 3axy = 0$ 确定隐函数 $y = y(x)$，求导数 $\\frac{dy}{dx}$。',
    hintLatex: '方程两边对 $x$ 求导，将 $y$ 视为 $x$ 的函数，注意 $3axy$ 需用乘积求导法则。',
    answerLatex: '\\frac{ay - x^2}{y^2 - ax}',
    evalSpec: {
      expr: '(a*y - x^2)/(y^2 - a*x)',
      vars: ['x', 'y', 'a'],
      domain: { x: [1.5, 3], y: [2.5, 4], a: [0.5, 1.2] },
    },
    keySteps: [
      { label: '方程两边对 $x$ 逐项求导', patterns: ['3x^2', '3y^2', 'y\'', '\\frac{dy}{dx}'], weight: 0.5 },
      { label: '合并含 $y\'$ 项并解出表达式', patterns: ['ay-x^2', 'ay - x^2', 'y^2-ax', 'y^2 - ax', 'x^2-ay'], weight: 0.5 },
    ],
    solutionLatex:
      '方程两边对 $x$ 求导：\n$$3x^2 + 3y^2 y\' - 3a(y + xy\') = 0$$\n约去公因子 $3$ 并整理含 $y\'$ 的项：\n$$(y^2 - ax)y\' = ay - x^2 \\implies \\frac{dy}{dx} = \\frac{ay - x^2}{y^2 - ax}$$',
  },
  {
    id: 'dem-1054',
    number: '№ 1054',
    chapterId: 'ch2',
    chapterName: '第2章 导数与微分',
    title: '摆线参数方程二阶导数',
    difficulty: 3,
    kind: 'compute',
    tags: ['参数方程', '二阶导数', '摆线'],
    statementLatex:
      '已知摆线参数方程 $x = a(t - \\sin t),\\ y = a(1 - \\cos t)$（$a>0,\\ t\\in(0,2\\pi)$），求二阶导数 $\\frac{d^2y}{dx^2}$。',
    hintLatex: '先求 $y\'_x = \\frac{y\'_t}{x\'_t} = \\cot\\frac{t}{2}$，再记住二阶导数公式 $\\frac{d^2y}{dx^2} = \\frac{d(y\'_x)/dt}{dx/dt}$。',
    answerLatex: '-\\frac{1}{a(1-\\cos t)^2}',
    evalSpec: { expr: '-1/(a*(1-cos(t))^2)', vars: ['a', 't'], domain: { a: [0.5, 3], t: [0.6, 5.6] } },
    keySteps: [
      { label: '求出参数一阶导数 $y\'_x = \\frac{\\sin t}{1-\\cos t}$', patterns: ['1-\\cos t', '\\cot', 'dy/dx', '\\frac{dy}{dx}'], weight: 0.45 },
      { label: '对 $y\'_x$ 再次对 $t$ 求导并除以 $x\'_t$', patterns: ['d^2y', 'x\'_t', 'dx/dt', '\\sin^4', '(1-\\cos t)^2'], weight: 0.55 },
    ],
    solutionLatex:
      '先求一阶导数：\n$$\\frac{dx}{dt} = a(1-\\cos t),\\quad \\frac{dy}{dt} = a\\sin t \\implies \\frac{dy}{dx} = \\frac{\\sin t}{1-\\cos t} = \\cot\\frac{t}{2}$$\n再对 $t$ 求导并除以 $\\frac{dx}{dt}$：\n$$\\frac{d^2y}{dx^2} = \\frac{\\frac{d}{dt}\\left(\\cot\\frac{t}{2}\\right)}{a(1-\\cos t)} = \\frac{-\\frac{1}{2\\sin^2(t/2)}}{2a\\sin^2(t/2)} = -\\frac{1}{4a\\sin^4\\frac{t}{2}} = -\\frac{1}{a(1-\\cos t)^2}$$',
  },
  {
    id: 'dem-1126',
    number: '№ 1126',
    chapterId: 'ch2',
    chapterName: '第2章 导数与微分',
    title: '三角降幂求 $n$ 阶高阶导数',
    difficulty: 2,
    kind: 'compute',
    tags: ['高阶导数', '降幂公式', '三角函数'],
    statementLatex:
      '求函数 $y = \\sin^2 x$ 的 $n$ 阶导数 $y^{(n)}$（$n \\ge 1$）。',
    hintLatex: '先用二倍角降幂公式 $\\sin^2 x = \\frac{1 - \\cos 2x}{2}$，再套用 $(\\cos kx)^{(n)} = k^n\\cos\\left(kx + \\frac{n\\pi}{2}\\right)$。',
    answerLatex: '-2^{n-1}\\cos\\left(2x + \\frac{n\\pi}{2}\\right)',
    evalSpec: { expr: '-2^(n-1)*cos(2*x + n*pi/2)', vars: ['x', 'n'], domain: { x: [-2, 2], n: [1, 5] } },
    keySteps: [
      { label: '利用降幂公式化为 $\\frac{1-\\cos 2x}{2}$', patterns: ['\\cos 2x', 'cos(2x)', '降幂', '倍角'], weight: 0.5 },
      { label: '套用余弦 $n$ 阶导数通项公式', patterns: ['2^{n-1}', 'n\\pi', '\\frac{n\\pi}{2}', 'n*pi/2'], weight: 0.5 },
    ],
    solutionLatex:
      '利用二倍角降幂公式：$y = \\sin^2 x = \\frac{1 - \\cos 2x}{2}$。\n对 $n \\ge 1$，常数项求导为 $0$，而 $(\\cos 2x)^{(n)} = 2^n \\cos\\left(2x + \\frac{n\\pi}{2}\\right)$，因此\n$$y^{(n)} = -\\frac{1}{2} \\cdot 2^n \\cos\\left(2x + \\frac{n\\pi}{2}\\right) = -2^{n-1}\\cos\\left(2x + \\frac{n\\pi}{2}\\right)$$',
  },
  {
    id: 'dem-1152',
    number: '№ 1152',
    chapterId: 'ch2',
    chapterName: '第2章 导数与微分',
    title: '莱布尼茨公式求乘积 $n$ 阶导数',
    difficulty: 3,
    kind: 'compute',
    tags: ['莱布尼茨公式', '高阶导数', '指数乘多项式'],
    statementLatex:
      '利用莱布尼茨公式求 $y = x^2 e^{2x}$ 的 $n$ 阶导数 $y^{(n)}$（$n \\ge 2$）。',
    hintLatex: '取 $u = e^{2x},\\ v = x^2$，因为 $v^{(k)} = 0$（$k \\ge 3$），莱布尼茨展开只有前 3 项！',
    answerLatex: '2^{n-2}e^{2x}\\left(4x^2 + 4nx + n(n-1)\\right)',
    evalSpec: {
      expr: '2^(n-2)*exp(2*x)*(4*x^2 + 4*n*x + n*(n-1))',
      vars: ['x', 'n'],
      domain: { x: [-1.5, 1.5], n: [2, 6] },
    },
    keySteps: [
      { label: '写出莱布尼茨展开前 3 项', patterns: ['莱布尼茨', 'leibniz', 'C_n', '\\binom', 'n(n-1)'], weight: 0.5 },
      { label: '提取公因式 $2^{n-2}e^{2x}$ 并整理', patterns: ['e^{2x}', '4x^2', '4nx', '2^n'], weight: 0.5 },
    ],
    solutionLatex:
      '设 $u = e^{2x},\\ v = x^2$，有 $u^{(k)} = 2^k e^{2x}$，$v\' = 2x$，$v\'\' = 2$，$v^{(k)} = 0$（$k \\ge 3$）。\n由莱布尼茨公式：\n$$y^{(n)} = u^{(n)}v + n u^{(n-1)}v\' + \\frac{n(n-1)}{2}u^{(n-2)}v\'\'$$\n$$= 2^n e^{2x}x^2 + n\\cdot 2^{n-1}e^{2x}(2x) + \\frac{n(n-1)}{2}\\cdot 2^{n-2}e^{2x}\\cdot 2$$\n$$= 2^{n-2}e^{2x}\\left(4x^2 + 4nx + n(n-1)\\right)$$',
  },
  {
    id: 'dem-1096',
    number: '№ 1096',
    chapterId: 'ch2',
    chapterName: '第2章 导数与微分',
    title: '一阶微分线性近似计算',
    difficulty: 1,
    kind: 'compute',
    tags: ['微分近似', '线性化', '导数应用'],
    statementLatex:
      '利用一阶微分公式 $f(x_0+\\Delta x) \\approx f(x_0) + f\'(x_0)\\Delta x$，求 $\\sqrt[3]{1.03}$ 的一阶线性近似值。',
    hintLatex: '取 $f(x) = x^{1/3},\\ x_0 = 1,\\ \\Delta x = 0.03$。',
    answerLatex: '1.01',
    evalSpec: { expr: '1.01', vars: [], domain: {} },
    keySteps: [
      { label: '选取基准点 $x_0=1,\\ \\Delta x=0.03$ 并求导', patterns: ['x_0', '0.03', '1/3', '\\frac{1}{3}'], weight: 0.5 },
      { label: '代入线性近似公式计算结果', patterns: ['1.01', 'f\'(1)', '近似'], weight: 0.5 },
    ],
    solutionLatex:
      '令 $f(x) = x^{\\frac{1}{3}}$，则 $f\'(x) = \\frac{1}{3}x^{-\\frac{2}{3}}$。\n取 $x_0 = 1,\\ \\Delta x = 0.03$，有 $f(1) = 1,\\ f\'(1) = \\frac{1}{3}$，故\n$$\\sqrt[3]{1.03} \\approx 1 + \\frac{1}{3} \\times 0.03 = 1.01$$',
  },
  {
    id: 'dem-1011',
    number: '№ 1011',
    chapterId: 'ch2',
    chapterName: '第2章 导数与微分',
    title: '可导但导函数不连续的经典反例',
    difficulty: 3,
    kind: 'mixed',
    tags: ['导数定义', '导函数连续性', '经典反例'],
    statementLatex:
      '设函数 $$f(x)=\\begin{cases}x^2\\sin\\dfrac{1}{x}, & x\\neq 0,\\\\ 0, & x=0.\\end{cases}$$ 求 $f\'(0)$，并判断导函数 $f\'(x)$ 在 $x=0$ 处是否连续。',
    hintLatex: '$f\'(0)$ 必须用导数定义求极限；$x\\neq 0$ 时用乘积法则求 $f\'(x)$，再考察 $\\lim_{x\\to 0} f\'(x)$ 是否存在。',
    answerLatex: 'f\'(0)=0,\\ \\text{且 } f\'(x) \\text{ 在 } x=0 \\text{ 处不连续}',
    keySteps: [
      { label: '用导数定义求出 $f\'(0)=0$', patterns: ['f\'(0)', '\\frac{f(x)-f(0)}{x}', 'x\\sin', '=0', '= 0'], weight: 0.35 },
      { label: '求出 $x\\neq 0$ 时 $f\'(x)=2x\\sin\\frac{1}{x}-\\cos\\frac{1}{x}$', patterns: ['2x\\sin', '\\cos\\frac{1}{x}', 'cos(1/x)'], weight: 0.35 },
      { label: '指出 $\\lim_{x\\to 0}f\'(x)$ 不存在故不连续', patterns: ['不连续', '不存在', '振荡', '震荡'], weight: 0.3 },
    ],
    solutionLatex:
      '（1）由导数定义：\n$$f\'(0) = \\lim_{x\\to 0}\\frac{f(x)-f(0)}{x} = \\lim_{x\\to 0}\\frac{x^2\\sin\\frac{1}{x}}{x} = \\lim_{x\\to 0}x\\sin\\frac{1}{x} = 0$$\n（因为 $|\\sin\\frac{1}{x}| \\le 1$ 有界，乘以无穷小 $x$ 极限为 $0$）。\n（2）当 $x\\neq 0$ 时，由求导法则得\n$$f\'(x) = 2x\\sin\\frac{1}{x} - \\cos\\frac{1}{x}$$\n当 $x\\to 0$ 时，$2x\\sin\\frac{1}{x}\\to 0$，但 $\\cos\\frac{1}{x}$ 在 $[-1,1]$ 间剧烈振荡、极限不存在，故 $\\lim_{x\\to 0}f\'(x)$ 不存在，因此 $f\'(x)$ 在 $x=0$ 处不连续。',
  },

  // =========================================================================
  // 第3章 微分中值定理与泰勒公式 (8题)
  // =========================================================================
  {
    id: 'dem-1261',
    number: '№ 1261',
    chapterId: 'ch3',
    chapterName: '第3章 微分中值定理与泰勒公式',
    title: '罗尔定理指数辅助函数构造',
    difficulty: 2,
    kind: 'proof',
    tags: ['罗尔定理', '辅助函数', '证明题'],
    statementLatex:
      '设 $f(x)$ 在 $[a, b]$ 上连续，在 $(a, b)$ 内可导，且 $f(a) = f(b) = 0$。证明：至少存在一点 $\\xi \\in (a, b)$，使得 $$f\'(\\xi) + f(\\xi) = 0$$',
    hintLatex: '观察待证式 $f\' + f = 0$ 的积分因子为 $e^x$，构造 $F(x) = e^x f(x)$ 验证罗尔定理条件。',
    answerLatex: '\\text{构造 } F(x)=e^x f(x)\\text{，应用罗尔定理}',
    keySteps: [
      { label: '构造辅助函数 $F(x) = e^x f(x)$', patterns: ['e^x', 'F(x)', 'g(x)', '辅助函数'], weight: 0.4 },
      { label: '验证 $F(a)=F(b)=0$ 及连续可导性', patterns: ['F(a)', 'F(b)', '连续', '可导'], weight: 0.3 },
      { label: '应用罗尔定理并消去 $e^\\xi > 0$', patterns: ['罗尔', 'rolle', 'f\'(\\xi)', 'e^\\xi'], weight: 0.3 },
    ],
    solutionLatex:
      '证明：构造辅助函数 $F(x) = e^x f(x)$。\n因为 $f(x)$ 与 $e^x$ 在 $[a,b]$ 上连续、在 $(a,b)$ 内可导，故 $F(x)$ 也满足相应连续与可导性，且\n$$F(a) = e^a f(a) = 0 = e^b f(b) = F(b)$$\n由罗尔中值定理，存在 $\\xi \\in (a,b)$ 使得 $F\'(\\xi) = 0$，即\n$$e^\\xi\\left(f\'(\\xi) + f(\\xi)\\right) = 0$$\n因为 $e^\\xi > 0$，故 $f\'(\\xi) + f(\\xi) = 0$。证毕。',
  },
  {
    id: 'dem-1278',
    number: '№ 1278',
    chapterId: 'ch3',
    chapterName: '第3章 微分中值定理与泰勒公式',
    title: '拉格朗日中值定理证对数双边不等式',
    difficulty: 2,
    kind: 'proof',
    tags: ['拉格朗日中值定理', '不等式证明', '对数估计'],
    statementLatex:
      '证明：对任意 $x > 0$，恒有经典对数双边不等式 $$\\frac{x}{1+x} < \\ln(1+x) < x$$',
    hintLatex: '对 $f(t) = \\ln(1+t)$ 在闭区间 $[0, x]$ 上应用拉格朗日中值定理，再由 $0 < \\xi < x$ 放缩导数值 $\\frac{1}{1+\\xi}$。',
    answerLatex:
      '\\text{对 } \\ln(1+t) \\text{ 在 } [0,x] \\text{ 用拉格朗日中值定理，得 } \\ln(1+x)=\\frac{x}{1+\\xi}\\ (0<\\xi<x)\\text{，放缩得 } \\frac{x}{1+x}<\\ln(1+x)<x',
    keySteps: [
      { label: '选取 $f(t)=\\ln(1+t)$ 并在 $[0,x]$ 应用拉格朗日中值定理', patterns: ['拉格朗日', 'lagrange', '\\ln(1+t)', '[0,x]', '[0, x]', '单调'], weight: 0.45 },
      { label: '得出 $\\ln(1+x) = \\frac{x}{1+\\xi}$ ($0<\\xi<x$)', patterns: ['1+\\xi', '\\xi', 'f\'('], weight: 0.3 },
      { label: '由 $0<\\xi<x$ 放缩得到双边严格不等式', patterns: ['\\frac{x}{1+x}', 'x/(1+x)', '<', '放缩'], weight: 0.25 },
    ],
    solutionLatex:
      '证明：令 $f(t) = \\ln(1+t)$，对任意 $x > 0$，$f(t)$ 在 $[0, x]$ 上连续，在 $(0, x)$ 内可导，且 $f\'(t) = \\frac{1}{1+t}$。\n由拉格朗日中值定理，存在 $\\xi \\in (0, x)$ 使得\n$$\\ln(1+x) - \\ln 1 = f\'(\\xi)(x - 0) = \\frac{x}{1+\\xi}$$\n因为 $0 < \\xi < x$，有 $1 < 1+\\xi < 1+x$，取倒数并同乘 $x > 0$ 得\n$$\\frac{x}{1+x} < \\frac{x}{1+\\xi} < x \\implies \\frac{x}{1+x} < \\ln(1+x) < x$$\n证毕。',
  },
  {
    id: 'dem-1295',
    number: '№ 1295',
    chapterId: 'ch3',
    chapterName: '第3章 微分中值定理与泰勒公式',
    title: '柯西中值定理经典恒等式',
    difficulty: 3,
    kind: 'proof',
    tags: ['柯西中值定理', '证明题', '对数函数'],
    statementLatex:
      '设 $f(x)$ 在 $[a, b]$（$0 < a < b$）上连续，在 $(a, b)$ 内可导。证明：存在 $\\xi \\in (a, b)$，使得 $$\\frac{f(b)-f(a)}{\\ln b - \\ln a} = \\xi f\'(\\xi)$$',
    hintLatex: '令 $g(x) = \\ln x$，检查 $g\'(x) = \\frac{1}{x} \\neq 0$，直接对 $f(x)$ 与 $g(x)$ 应用柯西中值定理。',
    answerLatex: '\\text{对 } f(x) \\text{ 与 } g(x)=\\ln x \\text{ 应用柯西中值定理}',
    keySteps: [
      { label: '引入辅助函数 $g(x)=\\ln x$ 并验证 $g\'(x)\\neq 0$', patterns: ['g(x)', '\\ln x', '1/x', '\\frac{1}{x}'], weight: 0.4 },
      { label: '应用柯西中值定理写出比值式', patterns: ['柯西', 'cauchy', 'f\'(\\xi)', 'g\'(\\xi)'], weight: 0.4 },
      { label: '化简 $\\frac{f\'(\\xi)}{1/\\xi} = \\xi f\'(\\xi)$ 得证', patterns: ['\\xi f\'(\\xi)', '得证', '证毕'], weight: 0.2 },
    ],
    solutionLatex:
      '证明：取 $g(x) = \\ln x$。因 $0 < a < b$，$f(x)$ 与 $g(x)$ 均在 $[a, b]$ 上连续，在 $(a, b)$ 内可导，且对任意 $x \\in (a,b)$ 有 $g\'(x) = \\frac{1}{x} \\neq 0$。\n由柯西中值定理，存在 $\\xi \\in (a, b)$ 使得\n$$\\frac{f(b)-f(a)}{g(b)-g(a)} = \\frac{f\'(\\xi)}{g\'(\\xi)} \\implies \\frac{f(b)-f(a)}{\\ln b - \\ln a} = \\frac{f\'(\\xi)}{1/\\xi} = \\xi f\'(\\xi)$$\n证毕。',
  },
  {
    id: 'dem-1326',
    number: '№ 1326',
    chapterId: 'ch3',
    chapterName: '第3章 微分中值定理与泰勒公式',
    title: '洛必达法则求三阶 $0/0$ 极限',
    difficulty: 1,
    kind: 'compute',
    tags: ['洛必达法则', '泰勒公式', '0/0型'],
    statementLatex:
      '求极限：$$\\lim_{x\\to 0}\\frac{x - \\sin x}{x^3}$$',
    hintLatex: '连续应用洛必达法则，或直接代入 $\\sin x = x - \\frac{x^3}{6} + o(x^3)$。',
    answerLatex: '\\frac{1}{6}',
    evalSpec: { expr: '1/6', vars: [], domain: {} },
    keySteps: [
      { label: '应用洛必达法则或麦克劳林展开', patterns: ['洛必达', '泰勒', '1-\\cos', 'x^3/6', '\\frac{x^3}{6}'], weight: 0.55 },
      { label: '求得极限值为 $\\frac{1}{6}$', patterns: ['1/6', '\\frac{1}{6}'], weight: 0.45 },
    ],
    solutionLatex:
      '该极限为 $\\frac{0}{0}$ 型，由洛必达法则：\n$$\\lim_{x\\to 0}\\frac{x-\\sin x}{x^3} = \\lim_{x\\to 0}\\frac{1-\\cos x}{3x^2} = \\lim_{x\\to 0}\\frac{\\sin x}{6x} = \\frac{1}{6}$$',
  },
  {
    id: 'dem-1358',
    number: '№ 1358',
    chapterId: 'ch3',
    chapterName: '第3章 微分中值定理与泰勒公式',
    title: '$0^0$ 型右极限 $x^x$',
    difficulty: 2,
    kind: 'compute',
    tags: ['0^0型', '洛必达法则', '幂指函数'],
    statementLatex:
      '求右极限：$$\\lim_{x\\to 0^+} x^x$$',
    hintLatex: '化为 $e^{\\lim_{x\\to 0^+} x\\ln x}$，再把 $x\\ln x$ 写成 $\\frac{\\ln x}{1/x}$ 后使用洛必达法则。',
    answerLatex: '1',
    evalSpec: { expr: '1', vars: [], domain: {} },
    keySteps: [
      { label: '改写为 $e^{x\\ln x}$ 并将 $x\\ln x$ 化为 $\\frac{\\ln x}{1/x}$', patterns: ['x\\ln x', '1/x', '\\frac{\\ln x}', 'e^{'], weight: 0.55 },
      { label: '由洛必达法则得指数极限 $0$，还原得 $e^0=1$', patterns: ['洛必达', 'e^0', '=1', '= 1'], weight: 0.45 },
    ],
    solutionLatex:
      '令 $L = \\lim_{x\\to 0^+} x^x$，取对数后化为 $\\frac{\\infty}{\\infty}$ 型：\n$$\\ln L = \\lim_{x\\to 0^+} x\\ln x = \\lim_{x\\to 0^+}\\frac{\\ln x}{1/x} = \\lim_{x\\to 0^+}\\frac{1/x}{-1/x^2} = \\lim_{x\\to 0^+}(-x) = 0$$\n因此 $L = e^0 = 1$。',
  },
  {
    id: 'dem-1379',
    number: '№ 1379',
    chapterId: 'ch3',
    chapterName: '第3章 微分中值定理与泰勒公式',
    title: '麦克劳林展开求 $\\tan x - \\sin x$ 极限',
    difficulty: 2,
    kind: 'compute',
    tags: ['麦克劳林展开', '三角函数', '无穷小阶'],
    statementLatex:
      '求极限：$$\\lim_{x\\to 0}\\frac{\\tan x - \\sin x}{x^3}$$',
    hintLatex: '将 $\\tan x = x + \\frac{x^3}{3} + o(x^3)$ 与 $\\sin x = x - \\frac{x^3}{6} + o(x^3)$ 代入，或提取 $\\tan x(1-\\cos x)$！',
    answerLatex: '\\frac{1}{2}',
    evalSpec: { expr: '1/2', vars: [], domain: {} },
    keySteps: [
      { label: '提取 $\\tan x(1-\\cos x)$ 或三阶泰勒展开', patterns: ['1-\\cos', 'x^3/3', '\\frac{x^3}{3}', '泰勒', '麦克劳林', '洛必达'], weight: 0.55 },
      { label: '化简求得极限 $\\frac{1}{2}$', patterns: ['1/2', '\\frac{1}{2}', '0.5'], weight: 0.45 },
    ],
    solutionLatex:
      '方法一（因式分解）：$\\tan x - \\sin x = \\tan x(1-\\cos x)$，于是\n$$\\lim_{x\\to 0}\\frac{\\tan x(1-\\cos x)}{x^3} = \\lim_{x\\to 0}\\frac{\\tan x}{x}\\cdot\\frac{1-\\cos x}{x^2} = 1 \\cdot \\frac{1}{2} = \\frac{1}{2}$$\n方法二（泰勒展开）：$\\tan x - \\sin x = \\left(x + \\frac{x^3}{3}\\right) - \\left(x - \\frac{x^3}{6}\\right) + o(x^3) = \\frac{1}{2}x^3 + o(x^3)$，故极限为 $\\frac{1}{2}$。',
  },
  {
    id: 'dem-1396',
    number: '№ 1396',
    chapterId: 'ch3',
    chapterName: '第3章 微分中值定理与泰勒公式',
    title: '$\\ln(1+x)$ 的四阶麦克劳林多项式',
    difficulty: 2,
    kind: 'compute',
    tags: ['麦克劳林公式', '泰勒多项式', '对数展开'],
    statementLatex:
      '写出函数 $f(x) = \\ln(1+x)$ 在 $x = 0$ 处的 $4$ 阶麦克劳林多项式 $P_4(x)$（不含 $o(x^4)$ 余项）。',
    hintLatex: '计算 $f^{(k)}(0) = (-1)^{k-1}(k-1)!$，再除以 $k!$ 即得第 $k$ 项系数 $\\frac{(-1)^{k-1}}{k}$。',
    answerLatex: 'x - \\frac{x^2}{2} + \\frac{x^3}{3} - \\frac{x^4}{4}',
    evalSpec: { expr: 'x - x^2/2 + x^3/3 - x^4/4', vars: ['x'], domain: { x: [-0.8, 0.8] } },
    keySteps: [
      { label: '计算各阶导数 $f^{(k)}(0)$ 或逐项积分 $\\frac{1}{1+t}$', patterns: ['f\'', 'f\'\'', '1/(1+x)', '\\frac{1}{1+t}', '导数', '麦克劳林'], weight: 0.5 },
      { label: '写出前四项交错多项式', patterns: ['x^2', 'x^3', 'x^4'], weight: 0.5 },
    ],
    solutionLatex:
      '由 $f^{(k)}(x) = \\frac{(-1)^{k-1}(k-1)!}{(1+x)^k}$ 可得 $f(0) = 0,\\ f\'(0)=1,\\ f\'\'(0)=-1,\\ f\'\'\'(0)=2,\\ f^{(4)}(0)=-6$。\n代入麦克劳林公式 $\\sum_{k=1}^{4}\\frac{f^{(k)}(0)}{k!}x^k$ 得：\n$$P_4(x) = x - \\frac{x^2}{2} + \\frac{x^3}{3} - \\frac{x^4}{4}$$',
  },
  {
    id: 'dem-1463',
    number: '№ 1463',
    chapterId: 'ch3',
    chapterName: '第3章 微分中值定理与泰勒公式',
    title: '函数凹凸性与算术-几何平均不等式',
    difficulty: 3,
    kind: 'proof',
    tags: ['凹凸性', '琴生不等式', 'AM-GM'],
    statementLatex:
      '利用函数 $f(x) = \\ln x$ 在 $(0, +\\infty)$ 上的凹凸性，证明对任意 $a > 0,\\ b > 0$，有 $$\\sqrt{ab} \\le \\frac{a+b}{2}$$',
    hintLatex: '求二阶导数 $f\'\'(x) = -\\frac{1}{x^2} < 0$ 判定 $f(x)$ 严格上凸（凹函数），再应用琴生不等式 $f\\left(\\frac{a+b}{2}\\right) \\ge \\frac{f(a)+f(b)}{2}$。',
    answerLatex: '\\text{由 } (\\ln x)\'\'=-\\frac{1}{x^2}<0 \\text{ 与琴生不等式得证}',
    keySteps: [
      { label: '求二阶导数 $f\'\'(x) = -\\frac{1}{x^2} < 0$ 判定凹凸性', patterns: ['f\'\'', '-\\frac{1}{x^2}', '-1/x^2', '凸', '凹'], weight: 0.45 },
      { label: '应用琴生不等式得 $\\ln\\frac{a+b}{2} \\ge \\frac{\\ln a + \\ln b}{2}$', patterns: ['琴生', 'jensen', '\\ln\\frac{a+b}{2}', '\\frac{\\ln a', '\\ge', '>='], weight: 0.35 },
      { label: '利用 $\\ln$ 单调递增去掉对数得证', patterns: ['单调', '\\sqrt{ab}', '得证', '证毕'], weight: 0.2 },
    ],
    solutionLatex:
      '证明：令 $f(x) = \\ln x$（$x > 0$），则 $f\'(x) = \\frac{1}{x}$，二阶导数为\n$$f\'\'(x) = -\\frac{1}{x^2} < 0$$\n因此 $f(x) = \\ln x$ 在 $(0,+\\infty)$ 上严格上凸（即凹函数）。由琴生不等式，对任意 $a>0, b>0$ 有\n$$\\ln\\frac{a+b}{2} \\ge \\frac{\\ln a + \\ln b}{2} = \\ln\\sqrt{ab}$$\n由于自然对数函数严格单调递增，两边取指数即得 $\\sqrt{ab} \\le \\frac{a+b}{2}$。证毕。',
  },

  // =========================================================================
  // 第4章 不定积分 (10题)
  // =========================================================================
  {
    id: 'dem-1662',
    number: '№ 1662',
    chapterId: 'ch4',
    chapterName: '第4章 不定积分',
    title: '第一类换元（凑微分）求对数积分',
    difficulty: 1,
    kind: 'compute',
    tags: ['不定积分', '凑微分', '对数函数'],
    statementLatex:
      '计算不定积分：$$\\int \\frac{x}{1+x^2}\\,dx$$',
    hintLatex: '将分子 $x\\,dx$ 凑微分为 $\\frac{1}{2}\\,d(1+x^2)$。',
    answerLatex: '\\frac{1}{2}\\ln(1+x^2) + C',
    evalSpec: { expr: '0.5*ln(1+x^2)', vars: ['x'], domain: { x: [-3, 3] }, upToConstant: true },
    keySteps: [
      { label: '凑微分 $x\\,dx = \\frac{1}{2}d(1+x^2)$', patterns: ['d(1+x^2)', 'd(x^2', 'u=1+x^2', 't=1+x^2', '凑微分'], weight: 0.5 },
      { label: '积分并保留任意常数 $+C$', patterns: ['\\ln(1+x^2)', '+c', '+ c'], weight: 0.5 },
    ],
    solutionLatex:
      '将 $x\\,dx$ 凑微分：\n$$\\int \\frac{x}{1+x^2}\\,dx = \\frac{1}{2}\\int \\frac{d(1+x^2)}{1+x^2} = \\frac{1}{2}\\ln(1+x^2) + C$$',
  },
  {
    id: 'dem-1689',
    number: '№ 1689',
    chapterId: 'ch4',
    chapterName: '第4章 不定积分',
    title: '指数凑微分与反正切积分',
    difficulty: 2,
    kind: 'compute',
    tags: ['凑微分', '反正切', '指数函数'],
    statementLatex:
      '计算不定积分：$$\\int \\frac{e^x}{1+e^{2x}}\\,dx$$',
    hintLatex: '令 $u = e^x$，则 $du = e^x\\,dx$，原积分立刻化为 $\\int \\frac{du}{1+u^2}$。',
    answerLatex: '\\arctan(e^x) + C',
    evalSpec: { expr: 'arctan(exp(x))', vars: ['x'], domain: { x: [-2, 2] }, upToConstant: true },
    keySteps: [
      { label: '令 $u = e^x$ 或凑微分 $d(e^x)$', patterns: ['d(e^x)', 'u=e^x', 't=e^x', '换元', '凑微分'], weight: 0.5 },
      { label: '套用反正切积分公式并加 $+C$', patterns: ['\\arctan', 'atan', '+c', '+ c'], weight: 0.5 },
    ],
    solutionLatex:
      '凑微分 $e^x\\,dx = d(e^x)$：\n$$\\int \\frac{e^x}{1+(e^x)^2}\\,dx = \\int \\frac{d(e^x)}{1+(e^x)^2} = \\arctan(e^x) + C$$',
  },
  {
    id: 'dem-1742',
    number: '№ 1742',
    chapterId: 'ch4',
    chapterName: '第4章 不定积分',
    title: '第二类三角换元求反正弦积分',
    difficulty: 2,
    kind: 'compute',
    tags: ['三角换元', '无理函数', '反正弦'],
    statementLatex:
      '设 $a > 0,\\ |x| < a$，计算不定积分：$$\\int \\frac{dx}{\\sqrt{a^2 - x^2}}$$',
    hintLatex: '作三角代换 $x = a\\sin t$（$t \\in (-\\frac{\\pi}{2}, \\frac{\\pi}{2})$），则 $\\sqrt{a^2-x^2} = a\\cos t$。',
    answerLatex: '\\arcsin\\frac{x}{a} + C',
    evalSpec: {
      expr: 'arcsin(x/a)',
      vars: ['x', 'a'],
      domain: { x: [-0.8, 0.8], a: [1.2, 3] },
      upToConstant: true,
    },
    keySteps: [
      { label: '作代换 $x = a\\sin t$ 或提取 $a$ 凑微分', patterns: ['a\\sin', 'x/a', '\\frac{x}{a}', '换元'], weight: 0.5 },
      { label: '积分回代得 $\\arcsin\\frac{x}{a} + C$', patterns: ['\\arcsin', 'asin', '+c', '+ c'], weight: 0.5 },
    ],
    solutionLatex:
      '令 $x = a\\sin t$，$t \\in (-\\frac{\\pi}{2}, \\frac{\\pi}{2})$，则 $dx = a\\cos t\\,dt$，$\\sqrt{a^2-x^2} = a\\cos t$：\n$$\\int \\frac{a\\cos t\\,dt}{a\\cos t} = \\int dt = t + C = \\arcsin\\frac{x}{a} + C$$',
  },
  {
    id: 'dem-1791',
    number: '№ 1791',
    chapterId: 'ch4',
    chapterName: '第4章 不定积分',
    title: '对数函数分部积分法',
    difficulty: 1,
    kind: 'compute',
    tags: ['分部积分', '对数函数', '基础必会'],
    statementLatex:
      '计算不定积分（$x > 0$）：$$\\int \\ln x\\,dx$$',
    hintLatex: '取 $u = \\ln x,\\ dv = dx$，套用分部积分公式 $\\int u\\,dv = uv - \\int v\\,du$。',
    answerLatex: 'x\\ln x - x + C',
    evalSpec: { expr: 'x*ln(x) - x', vars: ['x'], domain: { x: [0.3, 4] }, upToConstant: true },
    keySteps: [
      { label: '设 $u=\\ln x,\\ dv=dx$ 应用分部积分', patterns: ['分部', 'x\\ln x', 'd(\\ln x)'], weight: 0.55 },
      { label: '计算剩余积分 $-\\int dx$ 并加 $+C$', patterns: ['-x', '- x', '+c', '+ c'], weight: 0.45 },
    ],
    solutionLatex:
      '利用分部积分法：\n$$\\int \\ln x\\,dx = x\\ln x - \\int x\\,d(\\ln x) = x\\ln x - \\int x\\cdot\\frac{1}{x}\\,dx = x\\ln x - x + C$$',
  },
  {
    id: 'dem-1806',
    number: '№ 1806',
    chapterId: 'ch4',
    chapterName: '第4章 不定积分',
    title: '循环分部积分经典题',
    difficulty: 3,
    kind: 'compute',
    tags: ['分部积分', '循环回归', '指数乘三角'],
    statementLatex:
      '计算不定积分：$$\\int e^x \\sin x\\,dx$$',
    hintLatex: '连续做两次分部积分（保持把 $e^x\\,dx = d(e^x)$），使右侧再次出现原积分 $I$，再移项解方程！',
    answerLatex: '\\frac{1}{2}e^x(\\sin x - \\cos x) + C',
    evalSpec: { expr: '0.5*exp(x)*(sin(x) - cos(x))', vars: ['x'], domain: { x: [-1.5, 1.5] }, upToConstant: true },
    keySteps: [
      { label: '第一次分部积分得 $e^x\\sin x - \\int e^x\\cos x\\,dx$', patterns: ['分部', 'e^x\\cos', 'd(e^x)', 'cos x'], weight: 0.4 },
      { label: '第二次分部积分出现 $-I$ 并移项求解 $2I$', patterns: ['2i', '移项', '循环', '\\sin x - \\cos x', 'sin x-cos x'], weight: 0.6 },
    ],
    solutionLatex:
      '记 $I = \\int e^x\\sin x\\,dx$，连续两次分部积分：\n$$I = \\int \\sin x\\,d(e^x) = e^x\\sin x - \\int e^x\\cos x\\,dx$$\n$$= e^x\\sin x - \\left(e^x\\cos x + \\int e^x\\sin x\\,dx\\right) = e^x(\\sin x - \\cos x) - I$$\n移项得 $2I = e^x(\\sin x - \\cos x) + 2C$，故\n$$I = \\frac{1}{2}e^x(\\sin x - \\cos x) + C$$',
  },
  {
    id: 'dem-1835',
    number: '№ 1835',
    chapterId: 'ch4',
    chapterName: '第4章 不定积分',
    title: '反正切函数分部积分',
    difficulty: 2,
    kind: 'compute',
    tags: ['分部积分', '反三角函数', '凑微分'],
    statementLatex:
      '计算不定积分：$$\\int \\arctan x\\,dx$$',
    hintLatex: '令 $u = \\arctan x,\\ dv = dx$ 分部积分，剩余积分 $\\int \\frac{x}{1+x^2}\\,dx$ 用凑微分处理。',
    answerLatex: 'x\\arctan x - \\frac{1}{2}\\ln(1+x^2) + C',
    evalSpec: { expr: 'x*arctan(x) - 0.5*ln(1+x^2)', vars: ['x'], domain: { x: [-2.5, 2.5] }, upToConstant: true },
    keySteps: [
      { label: '分部积分得 $x\\arctan x - \\int \\frac{x}{1+x^2}\\,dx$', patterns: ['分部', 'x\\arctan', '1+x^2'], weight: 0.55 },
      { label: '凑微分求出对数项并加 $+C$', patterns: ['\\ln(1+x^2)', '1/2', '\\frac{1}{2}'], weight: 0.45 },
    ],
    solutionLatex:
      '由分部积分法：\n$$\\int \\arctan x\\,dx = x\\arctan x - \\int \\frac{x}{1+x^2}\\,dx = x\\arctan x - \\frac{1}{2}\\ln(1+x^2) + C$$',
  },
  {
    id: 'dem-1867',
    number: '№ 1867',
    chapterId: 'ch4',
    chapterName: '第4章 不定积分',
    title: '有理分式部分分式分解',
    difficulty: 2,
    kind: 'compute',
    tags: ['有理函数', '部分分式', '对数合并'],
    statementLatex:
      '计算不定积分（$x > 1$）：$$\\int \\frac{dx}{x^2 - 1}$$',
    hintLatex: '裂项分解：$\\frac{1}{x^2-1} = \\frac{1}{2}\\left(\\frac{1}{x-1} - \\frac{1}{x+1}\\right)$。',
    answerLatex: '\\frac{1}{2}\\ln\\frac{x-1}{x+1} + C',
    evalSpec: { expr: '0.5*ln((x-1)/(x+1))', vars: ['x'], domain: { x: [1.5, 5] }, upToConstant: true },
    keySteps: [
      { label: '裂项分解 $\\frac{1}{x-1}-\\frac{1}{x+1}$', patterns: ['x-1', 'x+1', '裂项', '部分分式'], weight: 0.55 },
      { label: '逐项积分并合并对数加 $+C$', patterns: ['\\ln', '1/2', '\\frac{1}{2}'], weight: 0.45 },
    ],
    solutionLatex:
      '部分分式分解：\n$$\\frac{1}{x^2-1} = \\frac{1}{2}\\left(\\frac{1}{x-1} - \\frac{1}{x+1}\\right)$$\n在 $x > 1$ 上积分得：\n$$\\int \\frac{dx}{x^2-1} = \\frac{1}{2}\\left(\\ln(x-1) - \\ln(x+1)\\right) + C = \\frac{1}{2}\\ln\\frac{x-1}{x+1} + C$$',
  },
  {
    id: 'dem-1926',
    number: '№ 1926',
    chapterId: 'ch4',
    chapterName: '第4章 不定积分',
    title: '根式去根号换元积分',
    difficulty: 2,
    kind: 'compute',
    tags: ['根式换元', '分离常数', '不定积分'],
    statementLatex:
      '计算不定积分（$x > 0$）：$$\\int \\frac{dx}{1 + \\sqrt{x}}$$',
    hintLatex: '令 $t = \\sqrt{x}$，则 $x = t^2,\\ dx = 2t\\,dt$，随后对 $\\frac{2t}{1+t}$ 分离常数。',
    answerLatex: '2\\sqrt{x} - 2\\ln(1+\\sqrt{x}) + C',
    evalSpec: { expr: '2*sqrt(x) - 2*ln(1+sqrt(x))', vars: ['x'], domain: { x: [0.3, 5] }, upToConstant: true },
    keySteps: [
      { label: '令 $t=\\sqrt{x}$ 得 $\\int \\frac{2t}{1+t}\\,dt$', patterns: ['t=\\sqrt{x}', 'u=\\sqrt{x}', '2t', '换元'], weight: 0.5 },
      { label: '分离常数积分并回代 $\\sqrt{x}$', patterns: ['2\\sqrt{x}', '\\ln(1+\\sqrt{x})', '1+t'], weight: 0.5 },
    ],
    solutionLatex:
      '令 $t = \\sqrt{x}$（$t > 0$），则 $x = t^2,\\ dx = 2t\\,dt$：\n$$\\int \\frac{dx}{1+\\sqrt{x}} = \\int \\frac{2t}{1+t}\\,dt = 2\\int \\left(1 - \\frac{1}{1+t}\\right)dt = 2t - 2\\ln(1+t) + C$$\n回代 $t = \\sqrt{x}$ 得 $2\\sqrt{x} - 2\\ln(1+\\sqrt{x}) + C$。',
  },
  {
    id: 'dem-1991',
    number: '№ 1991',
    chapterId: 'ch4',
    chapterName: '第4章 不定积分',
    title: '正割函数 $\\sec x$ 经典积分',
    difficulty: 3,
    kind: 'compute',
    tags: ['三角积分', '正割', '万能代换'],
    statementLatex:
      '计算不定积分（$x \\in \\left(-\\frac{\\pi}{2}, \\frac{\\pi}{2}\\right)$）：$$\\int \\frac{dx}{\\cos x}$$',
    hintLatex: '分子分母同乘 $\\cos x$ 化为 $\\int \\frac{d(\\sin x)}{1-\\sin^2 x}$，或同乘 $\\sec x + \\tan x$ 直接凑微分！',
    answerLatex: '\\ln|\\sec x + \\tan x| + C',
    evalSpec: {
      expr: 'ln(abs(1/cos(x) + tan(x)))',
      vars: ['x'],
      domain: { x: [-1.1, 1.1] },
      upToConstant: true,
    },
    keySteps: [
      { label: '同乘 $\\cos x$ 化有理分式或同乘 $\\sec x+\\tan x$', patterns: ['\\sec x', '1-\\sin^2', '\\tan', '万能代换'], weight: 0.55 },
      { label: '积分得对数形式结果并加 $+C$', patterns: ['\\ln', '+c', '+ c'], weight: 0.45 },
    ],
    solutionLatex:
      '分子分母同乘 $\\sec x + \\tan x$：\n$$\\int \\sec x\\,dx = \\int \\frac{\\sec^2 x + \\sec x\\tan x}{\\sec x + \\tan x}\\,dx = \\int \\frac{d(\\sec x + \\tan x)}{\\sec x + \\tan x} = \\ln|\\sec x + \\tan x| + C$$\n（也可同乘 $\\cos x$ 得等价结果 $\\frac{1}{2}\\ln\\frac{1+\\sin x}{1-\\sin x} + C$）。',
  },
  {
    id: 'dem-1954',
    number: '№ 1954',
    chapterId: 'ch4',
    chapterName: '第4章 不定积分',
    title: '欧拉第一代换求无理根式积分',
    difficulty: 3,
    kind: 'compute',
    tags: ['欧拉代换', '无理积分', '反双曲正弦'],
    statementLatex:
      '利用欧拉代换（或三角/双曲代换）计算不定积分：$$\\int \\frac{dx}{\\sqrt{x^2 + 1}}$$',
    hintLatex: '欧拉第一代换：令 $t = x + \\sqrt{x^2+1}$，验证 $\\frac{dt}{t} = \\frac{dx}{\\sqrt{x^2+1}}$！',
    answerLatex: '\\ln\\left(x + \\sqrt{x^2+1}\\right) + C',
    evalSpec: { expr: 'ln(x + sqrt(x^2 + 1))', vars: ['x'], domain: { x: [-2.5, 2.5] }, upToConstant: true },
    keySteps: [
      { label: '使用欧拉代换 $t=x+\\sqrt{x^2+1}$ 或 $x=\\tan u$', patterns: ['欧拉', 't=x+', 'x=\\tan', 'x=\\sinh', '\\sec'], weight: 0.55 },
      { label: '化简积分得 $\\ln(x+\\sqrt{x^2+1})+C$', patterns: ['\\ln', '\\sqrt{x^2+1}', 'arsinh'], weight: 0.45 },
    ],
    solutionLatex:
      '采用欧拉第一代换，令 $t = x + \\sqrt{x^2+1} > 0$，两边微分：\n$$dt = \\left(1 + \\frac{x}{\\sqrt{x^2+1}}\\right)dx = \\frac{x+\\sqrt{x^2+1}}{\\sqrt{x^2+1}}\\,dx = \\frac{t}{\\sqrt{x^2+1}}\\,dx$$\n故 $\\frac{dx}{\\sqrt{x^2+1}} = \\frac{dt}{t}$，直接积分得：\n$$\\int \\frac{dx}{\\sqrt{x^2+1}} = \\int \\frac{dt}{t} = \\ln t + C = \\ln\\left(x + \\sqrt{x^2+1}\\right) + C$$',
  },

  // =========================================================================
  // 第5章 定积分与反常积分 (8题)
  // =========================================================================
  {
    id: 'dem-2195',
    number: '№ 2195',
    chapterId: 'ch5',
    chapterName: '第5章 定积分与反常积分',
    title: '黎曼和化定积分求数列极限',
    difficulty: 2,
    kind: 'compute',
    tags: ['定积分定义', '黎曼和', '数列极限'],
    statementLatex:
      '利用定积分的定义求极限：$$\\lim_{n\\to\\infty}\\left(\\frac{1}{n+1}+\\frac{1}{n+2}+\\cdots+\\frac{1}{2n}\\right)$$',
    hintLatex: '提取 $\\frac{1}{n}$ 写成 $\\frac{1}{n}\\sum_{k=1}^{n}\\frac{1}{1+\\frac{k}{n}}$，对应区间 $[0,1]$ 上函数 $\\frac{1}{1+x}$ 的积分。',
    answerLatex: '\\ln 2',
    evalSpec: { expr: 'ln(2)', vars: [], domain: {} },
    keySteps: [
      { label: '提取 $\\frac{1}{n}$ 化为黎曼和 $\\frac{1}{n}\\sum_{k=1}^n\\frac{1}{1+k/n}$', patterns: ['\\frac{1}{n}', '1/n', 'k/n', '\\frac{k}{n}', '黎曼和'], weight: 0.5 },
      { label: '转化为 $\\int_0^1 \\frac{dx}{1+x}$ 并算得 $\\ln 2$', patterns: ['\\int_0^1', '1+x', '\\ln 2', 'ln(2)'], weight: 0.5 },
    ],
    solutionLatex:
      '将和式提取 $\\frac{1}{n}$ 化为 $[0,1]$ 等分黎曼和：\n$$\\lim_{n\\to\\infty}\\frac{1}{n}\\sum_{k=1}^{n}\\frac{1}{1+\\frac{k}{n}} = \\int_0^1 \\frac{dx}{1+x} = \\Big[\\ln(1+x)\\Big]_0^1 = \\ln 2$$',
  },
  {
    id: 'dem-2231',
    number: '№ 2231',
    chapterId: 'ch5',
    chapterName: '第5章 定积分与反常积分',
    title: '变上限积分复合求导',
    difficulty: 2,
    kind: 'compute',
    tags: ['变上限积分', '微积分基本定理', '链式法则'],
    statementLatex:
      '设 $F(x) = \\int_0^{x^2} \\sin(t^2)\\,dt$，求导数 $F\'(x)$。',
    hintLatex: '将上限 $u = x^2$ 代入被积函数，再乘以上限的导数 $u\' = 2x$。',
    answerLatex: '2x\\sin(x^4)',
    evalSpec: { expr: '2*x*sin(x^4)', vars: ['x'], domain: { x: [-1.5, 1.5] } },
    keySteps: [
      { label: '将被积变量 $t$ 替换为上限 $x^2$ 得 $\\sin(x^4)$', patterns: ['x^4', '(x^2)^2', '变上限'], weight: 0.5 },
      { label: '乘以上限导数 $2x$', patterns: ['2x', '链式'], weight: 0.5 },
    ],
    solutionLatex:
      '由微积分基本定理与复合函数链式求导法则：\n$$F\'(x) = \\sin\\left((x^2)^2\\right) \\cdot (x^2)\' = 2x\\sin(x^4)$$',
  },
  {
    id: 'dem-2258',
    number: '№ 2258',
    chapterId: 'ch5',
    chapterName: '第5章 定积分与反常积分',
    title: '区间再现（King 公式）定积分',
    difficulty: 2,
    kind: 'compute',
    tags: ['区间再现', '对称换元', '定积分'],
    statementLatex:
      '计算定积分：$$\\int_0^{\\frac{\\pi}{2}} \\frac{\\sin x}{\\sin x + \\cos x}\\,dx$$',
    hintLatex: '令 $t = \\frac{\\pi}{2} - x$，原积分 $I$ 变为 $\\int_0^{\\pi/2}\\frac{\\cos t}{\\cos t+\\sin t}\\,dt$，与原式相加得 $2I$！',
    answerLatex: '\\frac{\\pi}{4}',
    evalSpec: { expr: 'pi/4', vars: [], domain: {} },
    keySteps: [
      { label: '作区间再现换元 $x = \\frac{\\pi}{2} - t$', patterns: ['\\frac{\\pi}{2}-', 'pi/2-', '区间再现', '对称'], weight: 0.5 },
      { label: '两式相加得 $2I = \\frac{\\pi}{2}$ 从而 $I = \\frac{\\pi}{4}$', patterns: ['2i', '\\frac{\\pi}{4}', 'pi/4'], weight: 0.5 },
    ],
    solutionLatex:
      '记原积分为 $I$，令 $x = \\frac{\\pi}{2} - t$，则\n$$I = \\int_0^{\\frac{\\pi}{2}} \\frac{\\cos t}{\\cos t + \\sin t}\\,dt = \\int_0^{\\frac{\\pi}{2}} \\frac{\\cos x}{\\sin x + \\cos x}\\,dx$$\n两式相加：\n$$2I = \\int_0^{\\frac{\\pi}{2}} \\frac{\\sin x + \\cos x}{\\sin x + \\cos x}\\,dx = \\int_0^{\\frac{\\pi}{2}} 1\\,dx = \\frac{\\pi}{2} \\implies I = \\frac{\\pi}{4}$$',
  },
  {
    id: 'dem-2274',
    number: '№ 2274',
    chapterId: 'ch5',
    chapterName: '第5章 定积分与反常积分',
    title: '消去 $x$ 因子的对称定积分',
    difficulty: 3,
    kind: 'compute',
    tags: ['对称换元', '定积分', '反正切'],
    statementLatex:
      '计算定积分：$$\\int_0^{\\pi} \\frac{x\\sin x}{1+\\cos^2 x}\\,dx$$',
    hintLatex: '令 $t = \\pi - x$ 消去分子中的 $x$，化为 $\\frac{\\pi}{2}\\int_0^\\pi \\frac{\\sin x}{1+\\cos^2 x}\\,dx$，再凑微分 $d(\\cos x)$。',
    answerLatex: '\\frac{\\pi^2}{4}',
    evalSpec: { expr: 'pi^2/4', vars: [], domain: {} },
    keySteps: [
      { label: '换元 $x=\\pi-t$ 消去 $x$ 得 $I = \\frac{\\pi}{2}\\int_0^\\pi \\frac{\\sin x}{1+\\cos^2 x}\\,dx$', patterns: ['\\pi-t', 'pi-t', '\\pi-x', '2i', '对称'], weight: 0.5 },
      { label: '凑微分 $d(\\cos x)$ 算出反正切边界值', patterns: ['\\arctan', 'd(\\cos', '\\pi^2/4', '\\frac{\\pi^2}{4}'], weight: 0.5 },
    ],
    solutionLatex:
      '记原积分为 $I$，作换元 $x = \\pi - t$，因 $\\sin(\\pi-t)=\\sin t,\\ \\cos^2(\\pi-t)=\\cos^2 t$，有\n$$I = \\int_0^\\pi \\frac{(\\pi-t)\\sin t}{1+\\cos^2 t}\\,dt = \\pi\\int_0^\\pi \\frac{\\sin x}{1+\\cos^2 x}\\,dx - I$$\n故\n$$I = \\frac{\\pi}{2}\\int_0^\\pi \\frac{-d(\\cos x)}{1+\\cos^2 x} = \\frac{\\pi}{2}\\Big[-\\arctan(\\cos x)\\Big]_0^\\pi = \\frac{\\pi}{2}\\left(\\frac{\\pi}{4} + \\frac{\\pi}{4}\\right) = \\frac{\\pi^2}{4}$$',
  },
  {
    id: 'dem-2316',
    number: '№ 2316',
    chapterId: 'ch5',
    chapterName: '第5章 定积分与反常积分',
    title: '沃利斯（点火）公式求高次三角定积分',
    difficulty: 2,
    kind: 'compute',
    tags: ['沃利斯公式', '点火公式', '降幂'],
    statementLatex:
      '计算定积分：$$\\int_0^{\\frac{\\pi}{2}} \\sin^4 x\\,dx$$',
    hintLatex: '直接使用 Wallis 点火公式 $\\int_0^{\\pi/2}\\sin^n x\\,dx = \\frac{n-1}{n}\\cdot\\frac{n-3}{n-2}\\cdots\\frac{1}{2}\\cdot\\frac{\\pi}{2}$（$n$ 为偶数），或连续两次降幂。',
    answerLatex: '\\frac{3\\pi}{16}',
    evalSpec: { expr: '3*pi/16', vars: [], domain: {} },
    keySteps: [
      { label: '应用 Wallis 递推/点火公式或二倍角降幂', patterns: ['wallis', '沃利斯', '点火', '3/4', '\\frac{3}{4}', '\\cos 2x'], weight: 0.55 },
      { label: '求得精确结果 $\\frac{3\\pi}{16}$', patterns: ['3\\pi/16', '\\frac{3\\pi}{16}', '3*pi/16'], weight: 0.45 },
    ],
    solutionLatex:
      '由 Wallis（点火）公式，因为 $n=4$ 为偶数：\n$$\\int_0^{\\frac{\\pi}{2}} \\sin^4 x\\,dx = \\frac{3}{4} \\cdot \\frac{1}{2} \\cdot \\frac{\\pi}{2} = \\frac{3\\pi}{16}$$',
  },
  {
    id: 'dem-2348',
    number: '№ 2348',
    chapterId: 'ch5',
    chapterName: '第5章 定积分与反常积分',
    title: '无穷区间衰减振荡反常积分',
    difficulty: 3,
    kind: 'compute',
    tags: ['反常积分', '分部积分', '拉普拉斯变换'],
    statementLatex:
      '计算无穷区间反常积分：$$\\int_0^{+\\infty} e^{-x}\\cos x\\,dx$$',
    hintLatex: '用两次分部积分求原函数 $\\frac{1}{2}e^{-x}(\\sin x - \\cos x)$，再取 $b\\to +\\infty$ 的极限（注意 $e^{-b}\\to 0$）。',
    answerLatex: '\\frac{1}{2}',
    evalSpec: { expr: '1/2', vars: [], domain: {} },
    keySteps: [
      { label: '分部积分求出原函数或复指数积分', patterns: ['分部', '\\sin x', 'e^{(-1+i)', '2i'], weight: 0.55 },
      { label: '代入上下限 $0$ 与 $+\\infty$ 求极限得 $\\frac{1}{2}$', patterns: ['+\\infty', 'e^{-b}', '1/2', '\\frac{1}{2}'], weight: 0.45 },
    ],
    solutionLatex:
      '先求不定积分（两次分部积分）：\n$$\\int e^{-x}\\cos x\\,dx = \\frac{1}{2}e^{-x}(\\sin x - \\cos x) + C$$\n代入反常积分上下限：\n$$\\int_0^{+\\infty} e^{-x}\\cos x\\,dx = \\lim_{b\\to+\\infty}\\left[\\frac{1}{2}e^{-b}(\\sin b - \\cos b) - \\frac{1}{2}(0 - 1)\\right] = 0 + \\frac{1}{2} = \\frac{1}{2}$$',
  },
  {
    id: 'dem-2365',
    number: '№ 2365',
    chapterId: 'ch5',
    chapterName: '第5章 定积分与反常积分',
    title: '第二类瑕积分计算',
    difficulty: 1,
    kind: 'compute',
    tags: ['瑕积分', '无界反常积分', '反正弦'],
    statementLatex:
      '计算无界函数的反常积分（瑕积分）：$$\\int_0^1 \\frac{dx}{\\sqrt{1-x^2}}$$',
    hintLatex: '$x=1$ 为瑕点，按定义化为 $\\lim_{\\varepsilon\\to 0^+}\\int_0^{1-\\varepsilon}\\frac{dx}{\\sqrt{1-x^2}}$。',
    answerLatex: '\\frac{\\pi}{2}',
    evalSpec: { expr: 'pi/2', vars: [], domain: {} },
    keySteps: [
      { label: '指出瑕点 $x=1$ 并写出原函数 $\\arcsin x$', patterns: ['\\arcsin', '瑕点', '\\varepsilon', '1-'], weight: 0.55 },
      { label: '取左极限得 $\\frac{\\pi}{2}$', patterns: ['\\frac{\\pi}{2}', 'pi/2'], weight: 0.45 },
    ],
    solutionLatex:
      '$x = 1$ 为被积函数的无界瑕点。由瑕积分定义：\n$$\\int_0^1 \\frac{dx}{\\sqrt{1-x^2}} = \\lim_{\\varepsilon\\to 0^+}\\int_0^{1-\\varepsilon}\\frac{dx}{\\sqrt{1-x^2}} = \\lim_{\\varepsilon\\to 0^+}\\arcsin(1-\\varepsilon) = \\frac{\\pi}{2}$$',
  },
  {
    id: 'dem-2392',
    number: '№ 2392',
    chapterId: 'ch5',
    chapterName: '第5章 定积分与反常积分',
    title: '狄利克雷积分的条件收敛证明',
    difficulty: 4,
    kind: 'proof',
    tags: ['狄利克雷判别法', '条件收敛', '反常积分', '证明题'],
    statementLatex:
      '证明反常积分 $$\\int_1^{+\\infty} \\frac{\\sin x}{x}\\,dx$$ 条件收敛（即收敛，但非绝对收敛）。',
    hintLatex: '收敛性可用分部积分（或狄利克雷判别法）；非绝对收敛可用放缩 $\\frac{|\\sin x|}{x} \\ge \\frac{\\sin^2 x}{x} = \\frac{1-\\cos 2x}{2x}$！',
    answerLatex: '\\text{分部积分/狄利克雷证收敛，}\\frac{|\\sin x|}{x}\\ge\\frac{1-\\cos 2x}{2x}\\text{ 证非绝对收敛}',
    keySteps: [
      { label: '用狄利克雷判别法或分部积分证明收敛', patterns: ['狄利克雷', 'dirichlet', '分部积分', '\\frac{\\cos x}{x^2}', '有界', '单调'], weight: 0.45 },
      { label: '放缩 $|\\sin x| \\ge \\sin^2 x = \\frac{1-\\cos 2x}{2}$ 或分段估计', patterns: ['\\sin^2', '1-\\cos 2x', '2x', 'k\\pi', '调和'], weight: 0.35 },
      { label: '由 $\\int_1^{+\\infty}\\frac{dx}{2x}$ 发散得出条件收敛', patterns: ['发散', '条件收敛', '非绝对收敛', '不绝对收敛'], weight: 0.2 },
    ],
    solutionLatex:
      '证明：（1）收敛性：因为 $\\left|\\int_1^A \\sin x\\,dx\\right| = |\\cos 1 - \\cos A| \\le 2$ 一致有界，且 $\\frac{1}{x}$ 在 $[1,+\\infty)$ 上单调递减趋于 $0$，由狄利克雷判别法（或一次分部积分化为绝对收敛积分 $\\int_1^{+\\infty}\\frac{\\cos x}{x^2}\\,dx$），原积分收敛。\n（2）非绝对收敛性：因为 $|\\sin x| \\le 1$，有 $|\\sin x| \\ge \\sin^2 x = \\frac{1-\\cos 2x}{2}$，故\n$$\\frac{|\\sin x|}{x} \\ge \\frac{1}{2x} - \\frac{\\cos 2x}{2x}$$\n已知 $\\int_1^{+\\infty}\\frac{\\cos 2x}{2x}\\,dx$ 收敛而 $\\int_1^{+\\infty}\\frac{1}{2x}\\,dx = +\\infty$ 发散，故 $\\int_1^{+\\infty}\\frac{|\\sin x|}{x}\\,dx$ 发散。综上，原积分条件收敛。证毕。',
  },

  // =========================================================================
  // 第6章 多元函数微分学 (6题)
  // =========================================================================
  {
    id: 'dem-3214',
    number: '№ 3214',
    chapterId: 'ch6',
    chapterName: '第6章 多元函数微分学',
    title: '二元幂指函数偏导数',
    difficulty: 1,
    kind: 'compute',
    tags: ['偏导数', '多元函数', '幂函数'],
    statementLatex:
      '设 $z = x^y$（$x > 0$），求偏导数 $\\frac{\\partial z}{\\partial x}$。',
    hintLatex: '对 $x$ 求偏导时，将 $y$ 视作常数，按幂函数求导公式处理即可。',
    answerLatex: 'y x^{y-1}',
    evalSpec: { expr: 'y * x^(y-1)', vars: ['x', 'y'], domain: { x: [0.5, 3], y: [-1.5, 2.5] } },
    keySteps: [
      { label: '固定 $y$ 为常数，对底数 $x$ 按幂函数求导', patterns: ['常数', 'y-1', '\\partial'], weight: 1 },
    ],
    solutionLatex:
      '求 $\\frac{\\partial z}{\\partial x}$ 时将 $y$ 视为常数，由幂函数求导公式直接得：\n$$\\frac{\\partial z}{\\partial x} = y x^{y-1}$$',
  },
  {
    id: 'dem-3241',
    number: '№ 3241',
    chapterId: 'ch6',
    chapterName: '第6章 多元函数微分学',
    title: '极角函数偏导数与全微分',
    difficulty: 2,
    kind: 'compute',
    tags: ['偏导数', '全微分', '反正切'],
    statementLatex:
      '设 $z = \\arctan\\frac{y}{x}$（$x > 0$），求偏导数 $\\frac{\\partial z}{\\partial y}$。',
    hintLatex: '固定 $x$ 为常数，对 $y$ 使用链式法则并化简分式 $\\frac{1}{1+(y/x)^2}\\cdot\\frac{1}{x}$。',
    answerLatex: '\\frac{x}{x^2 + y^2}',
    evalSpec: { expr: 'x/(x^2 + y^2)', vars: ['x', 'y'], domain: { x: [0.5, 3], y: [-2, 2] } },
    keySteps: [
      { label: '对 $\\arctan(y/x)$ 沿 $y$ 方向链式求导', patterns: ['1+(y/x)^2', 'y^2/x^2', '\\frac{1}{x}', '链式'], weight: 0.5 },
      { label: '分子分母同乘 $x^2$ 化简', patterns: ['x^2+y^2', 'x^2 + y^2'], weight: 0.5 },
    ],
    solutionLatex:
      '固定 $x$，对 $y$ 求偏导：\n$$\\frac{\\partial z}{\\partial y} = \\frac{1}{1 + \\left(\\frac{y}{x}\\right)^2} \\cdot \\frac{1}{x} = \\frac{x^2}{x^2+y^2}\\cdot\\frac{1}{x} = \\frac{x}{x^2+y^2}$$',
  },
  {
    id: 'dem-3294',
    number: '№ 3294',
    chapterId: 'ch6',
    chapterName: '第6章 多元函数微分学',
    title: '二元复合函数链式法则',
    difficulty: 2,
    kind: 'compute',
    tags: ['链式法则', '复合偏导', '变量代换'],
    statementLatex:
      '设 $z = u^2 + v^2$，其中 $u = x^2 - y^2,\\ v = 2xy$，利用多元复合函数链式法则求 $\\frac{\\partial z}{\\partial x}$。',
    hintLatex: '计算 $\\frac{\\partial z}{\\partial x} = \\frac{\\partial z}{\\partial u}\\frac{\\partial u}{\\partial x} + \\frac{\\partial z}{\\partial v}\\frac{\\partial v}{\\partial x}$ 并合并同类项。',
    answerLatex: '4x(x^2 + y^2)',
    evalSpec: { expr: '4*x*(x^2 + y^2)', vars: ['x', 'y'], domain: { x: [-2, 2], y: [-2, 2] } },
    keySteps: [
      { label: '写出链式法则展开 $\\frac{\\partial z}{\\partial u}\\frac{\\partial u}{\\partial x} + \\frac{\\partial z}{\\partial v}\\frac{\\partial v}{\\partial x}$', patterns: ['\\partial u', '\\partial v', '2u', '2v', '链式', '(x^2+y^2)^2'], weight: 0.5 },
      { label: '回代 $u, v$ 并化简得 $4x(x^2+y^2)$', patterns: ['4x^3', '4x(x^2+y^2)', '4xy^2'], weight: 0.5 },
    ],
    solutionLatex:
      '由链式法则：\n$$\\frac{\\partial z}{\\partial x} = 2u \\cdot (2x) + 2v \\cdot (2y) = 4x(x^2 - y^2) + 4y(2xy) = 4x^3 + 4xy^2 = 4x(x^2 + y^2)$$\n（也可先注意到 $u^2+v^2 = (x^2+y^2)^2$，直接求导得 $4x(x^2+y^2)$）。',
  },
  {
    id: 'dem-3386',
    number: '№ 3386',
    chapterId: 'ch6',
    chapterName: '第6章 多元函数微分学',
    title: '球面方程的隐函数偏导',
    difficulty: 2,
    kind: 'compute',
    tags: ['隐函数求导', '球面', '偏导数'],
    statementLatex:
      '设球面方程 $x^2 + y^2 + z^2 = R^2$（$z > 0$）确定隐函数 $z = z(x, y)$，求偏导数 $\\frac{\\partial z}{\\partial x}$（用 $x, z$ 表示）。',
    hintLatex: '令 $F(x,y,z) = x^2+y^2+z^2-R^2$，由隐函数求导公式 $\\frac{\\partial z}{\\partial x} = -\\frac{F_x}{F_z}$。',
    answerLatex: '-\\frac{x}{z}',
    evalSpec: { expr: '-x/z', vars: ['x', 'z'], domain: { x: [-2, 2], z: [0.5, 3] } },
    keySteps: [
      { label: '方程两边对 $x$ 求偏导或用 $-F_x/F_z$', patterns: ['2x', '2z', 'F_x', 'F_z', '隐函数'], weight: 0.5 },
      { label: '解得 $\\frac{\\partial z}{\\partial x} = -\\frac{x}{z}$', patterns: ['-x/z', '-\\frac{x}{z}'], weight: 0.5 },
    ],
    solutionLatex:
      '令 $F(x,y,z) = x^2+y^2+z^2-R^2$，则 $F_x = 2x,\\ F_z = 2z \\neq 0$。\n由隐函数偏导公式：\n$$\\frac{\\partial z}{\\partial x} = -\\frac{F_x}{F_z} = -\\frac{2x}{2z} = -\\frac{x}{z}$$',
  },
  {
    id: 'dem-3654',
    number: '№ 3654',
    chapterId: 'ch6',
    chapterName: '第6章 多元函数微分学',
    title: '二元函数无条件极值与 Hessian 判别',
    difficulty: 3,
    kind: 'compute',
    tags: ['二元极值', '驻点', 'Hessian矩阵'],
    statementLatex:
      '求二元函数 $f(x, y) = x^3 + y^3 - 3xy$ 的极小值。',
    hintLatex: '先令 $f_x = f_y = 0$ 解出驻点 $(0,0)$ 和 $(1,1)$，再用二阶判别式 $AC - B^2$ 检验哪一点为极小值点。',
    answerLatex: '-1',
    evalSpec: { expr: '-1', vars: [], domain: {} },
    keySteps: [
      { label: '令一阶偏导为零求出驻点 $(0,0)$ 与 $(1,1)$', patterns: ['3x^2-3y', '3x^2 - 3y', '(1,1)', '(1, 1)', '驻点'], weight: 0.45 },
      { label: '计算 Hessian 判别式 $AC-B^2 = 27 > 0,\\ A=6>0$', patterns: ['hessian', 'ac-b^2', 'f_{xx}', '6x', '27'], weight: 0.35 },
      { label: '代回驻点求得极小值 $-1$', patterns: ['-1', 'f(1,1)'], weight: 0.2 },
    ],
    solutionLatex:
      '求一阶偏导并令其为零：\n$$\\begin{cases}f_x = 3x^2 - 3y = 0,\\\\ f_y = 3y^2 - 3x = 0.\\end{cases}$$\n解得驻点 $P_1(0,0)$ 和 $P_2(1,1)$。\n求二阶偏导：$A = f_{xx} = 6x,\\ B = f_{xy} = -3,\\ C = f_{yy} = 6y$。\n在 $(0,0)$ 处 $AC-B^2 = -9 < 0$（鞍点）；在 $(1,1)$ 处 $A=6>0$ 且 $AC-B^2 = 36-9 = 27 > 0$，故 $(1,1)$ 为极小值点，极小值为 $f(1,1) = 1 + 1 - 3 = -1$。',
  },
  {
    id: 'dem-3682',
    number: '№ 3682',
    chapterId: 'ch6',
    chapterName: '第6章 多元函数微分学',
    title: '拉格朗日乘数法求条件极值',
    difficulty: 2,
    kind: 'compute',
    tags: ['拉格朗日乘数法', '条件极值', '优化'],
    statementLatex:
      '在约束条件 $x + y = a$（$a>0,\\ x>0,\\ y>0$）下，用拉格朗日乘数法求 $f(x, y) = xy$ 的最大值。',
    hintLatex: '构造拉格朗日函数 $L(x, y, \\lambda) = xy + \\lambda(x + y - a)$，令三个偏导数为零。',
    answerLatex: '\\frac{a^2}{4}',
    evalSpec: { expr: 'a^2/4', vars: ['a'], domain: { a: [0.5, 4] } },
    keySteps: [
      { label: '构造拉格朗日函数 $L(x,y,\\lambda) = xy + \\lambda(x+y-a)$', patterns: ['\\lambda', '拉格朗日', 'L('], weight: 0.45 },
      { label: '解得驻点 $x = y = \\frac{a}{2}$ 并求出最大值 $\\frac{a^2}{4}$', patterns: ['a/2', '\\frac{a}{2}', 'a^2/4', '\\frac{a^2}{4}'], weight: 0.55 },
    ],
    solutionLatex:
      '构造拉格朗日函数 $L(x,y,\\lambda) = xy + \\lambda(x+y-a)$，令各偏导为零：\n$$L_x = y + \\lambda = 0,\\quad L_y = x + \\lambda = 0,\\quad L_\\lambda = x+y-a = 0$$\n解得 $x = y = \\frac{a}{2}$，由题意知此驻点唯一且边界趋于 $0$，故最大值为 $f\\left(\\frac{a}{2}, \\frac{a}{2}\\right) = \\frac{a^2}{4}$。',
  },

  // =========================================================================
  // 第7章 重积分与曲线曲面积分 (5题)
  // =========================================================================
  {
    id: 'dem-3912',
    number: '№ 3912',
    chapterId: 'ch7',
    chapterName: '第7章 重积分与曲线曲面积分',
    title: '交换积分次序求非初等原函数积分',
    difficulty: 3,
    kind: 'compute',
    tags: ['二重积分', '交换积分次序', '高斯函数'],
    statementLatex:
      '通过交换积分次序计算累次积分：$$\\int_0^1 dy \\int_y^1 e^{-x^2}\\,dx$$',
    hintLatex: '积分区域为 $0 \\le y \\le x \\le 1$，交换后变为 $\\int_0^1 dx \\int_0^x e^{-x^2}\\,dy = \\int_0^1 x e^{-x^2}\\,dx$！',
    answerLatex: '\\frac{1 - e^{-1}}{2}',
    evalSpec: { expr: '(1 - exp(-1))/2', vars: [], domain: {} },
    keySteps: [
      { label: '改写区域 $0 \\le y \\le x \\le 1$ 并交换积分次序', patterns: ['\\int_0^1', '\\int_0^x', '交换', '0\\le y\\le x'], weight: 0.55 },
      { label: '计算 $\\int_0^1 x e^{-x^2}\\,dx = \\frac{1-e^{-1}}{2}$', patterns: ['xe^{-x^2}', 'x e^{-x^2}', 'e^{-1}', '1/e'], weight: 0.45 },
    ],
    solutionLatex:
      '原积分区域为 $D = \\{(x,y) : 0 \\le y \\le 1,\\ y \\le x \\le 1\\} = \\{(x,y) : 0 \\le x \\le 1,\\ 0 \\le y \\le x\\}$。\n交换积分次序：\n$$\\int_0^1 dx \\int_0^x e^{-x^2}\\,dy = \\int_0^1 x e^{-x^2}\\,dx = \\left[-\\frac{1}{2}e^{-x^2}\\right]_0^1 = \\frac{1 - e^{-1}}{2}$$',
  },
  {
    id: 'dem-3948',
    number: '№ 3948',
    chapterId: 'ch7',
    chapterName: '第7章 重积分与曲线曲面积分',
    title: '极坐标计算圆域高斯二重积分',
    difficulty: 2,
    kind: 'compute',
    tags: ['二重积分', '极坐标', '雅可比行列式'],
    statementLatex:
      '利用极坐标计算二重积分（$R > 0$）：$$\\iint_{x^2+y^2 \\le R^2} e^{-(x^2+y^2)}\\,dx\\,dy$$',
    hintLatex: '极坐标代换 $x=r\\cos\\theta,\\ y=r\\sin\\theta$，别忘了面积微元 $dx\\,dy = r\\,dr\\,d\\theta$！',
    answerLatex: '\\pi\\left(1 - e^{-R^2}\\right)',
    evalSpec: { expr: 'pi*(1 - exp(-R^2))', vars: ['R'], domain: { R: [0.5, 2.5] } },
    keySteps: [
      { label: '极坐标变换并带入雅可比因子 $r\\,dr\\,d\\theta$', patterns: ['r\\,dr', 'r dr', 'e^{-r^2}', '2\\pi', '极坐标'], weight: 0.55 },
      { label: '凑微分积分得 $\\pi(1-e^{-R^2})$', patterns: ['e^{-R^2}', '1-e^{-R^2}', '\\pi'], weight: 0.45 },
    ],
    solutionLatex:
      '作极坐标变换 $x = r\\cos\\theta,\\ y = r\\sin\\theta$，区域变为 $0 \\le \\theta \\le 2\\pi,\\ 0 \\le r \\le R$：\n$$\\int_0^{2\\pi} d\\theta \\int_0^R e^{-r^2} r\\,dr = 2\\pi \\cdot \\left[-\\frac{1}{2}e^{-r^2}\\right]_0^R = \\pi\\left(1 - e^{-R^2}\\right)$$',
  },
  {
    id: 'dem-4096',
    number: '№ 4096',
    chapterId: 'ch7',
    chapterName: '第7章 重积分与曲线曲面积分',
    title: '球坐标计算球体转动惯量型三重积分',
    difficulty: 3,
    kind: 'compute',
    tags: ['三重积分', '球坐标', '雅可比行列式'],
    statementLatex:
      '利用球坐标计算三重积分（$R > 0$）：$$\\iiint_{x^2+y^2+z^2 \\le R^2} (x^2+y^2+z^2)\\,dx\\,dy\\,dz$$',
    hintLatex: '球坐标体积微元为 $r^2\\sin\\varphi\\,dr\\,d\\varphi\\,d\\theta$，被积函数 $x^2+y^2+z^2 = r^2$，故径向积分为 $\\int_0^R r^4\\,dr$。',
    answerLatex: '\\frac{4\\pi R^5}{5}',
    evalSpec: { expr: '4*pi*R^5/5', vars: ['R'], domain: { R: [0.5, 2.5] } },
    keySteps: [
      { label: '写出球坐标体积元 $r^2\\sin\\varphi\\,dr\\,d\\varphi\\,d\\theta$', patterns: ['r^2\\sin', 'r^4', '球坐标', '4\\pi'], weight: 0.55 },
      { label: '分离变量积分得 $\\frac{4\\pi R^5}{5}$', patterns: ['R^5', '4\\pi', '/5', '\\frac{4'], weight: 0.45 },
    ],
    solutionLatex:
      '采用球坐标：$0 \\le \\theta \\le 2\\pi,\\ 0 \\le \\varphi \\le \\pi,\\ 0 \\le r \\le R$，体积微元 $dV = r^2\\sin\\varphi\\,dr\\,d\\varphi\\,d\\theta$：\n$$\\int_0^{2\\pi} d\\theta \\int_0^\\pi \\sin\\varphi\\,d\\varphi \\int_0^R r^2 \\cdot r^2\\,dr = 2\\pi \\cdot 2 \\cdot \\frac{R^5}{5} = \\frac{4\\pi R^5}{5}$$',
  },
  {
    id: 'dem-4261',
    number: '№ 4261',
    chapterId: 'ch7',
    chapterName: '第7章 重积分与曲线曲面积分',
    title: '格林公式与平面区域面积积分',
    difficulty: 2,
    kind: 'compute',
    tags: ['格林公式', '第二类曲线积分', '闭曲线'],
    statementLatex:
      '设 $L$ 为正向（逆时针）单位圆周 $x^2 + y^2 = 1$，利用格林公式计算曲线积分：$$\\oint_L (-y\\,dx + x\\,dy)$$',
    hintLatex: '取 $P = -y,\\ Q = x$，则 $\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y} = 2$，转化为单位圆盘上的二重积分。',
    answerLatex: '2\\pi',
    evalSpec: { expr: '2*pi', vars: [], domain: {} },
    keySteps: [
      { label: '计算偏导差 $\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y} = 2$', patterns: ['格林', 'green', '1-(-1)', '=2', '= 2', '\\partial Q'], weight: 0.55 },
      { label: '乘以单位圆面积 $\\pi$ 得 $2\\pi$', patterns: ['2\\pi', '2pi', '2*pi'], weight: 0.45 },
    ],
    solutionLatex:
      '令 $P(x,y) = -y,\\ Q(x,y) = x$，则 $\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y} = 1 - (-1) = 2$。\n由格林公式（$D$ 为单位圆盘 $x^2+y^2 \\le 1$）：\n$$\\oint_L (-y\\,dx + x\\,dy) = \\iint_D 2\\,dx\\,dy = 2 \\cdot \\pi\\cdot 1^2 = 2\\pi$$',
  },
  {
    id: 'dem-4374',
    number: '№ 4374',
    chapterId: 'ch7',
    chapterName: '第7章 重积分与曲线曲面积分',
    title: '高斯散度公式计算球面通量',
    difficulty: 3,
    kind: 'compute',
    tags: ['高斯公式', '曲面积分', '向量场通量'],
    statementLatex:
      '设 $\\Sigma$ 为球面 $x^2 + y^2 + z^2 = R^2$（$R > 0$）的外侧，利用高斯公式计算第二类曲面积分：$$\\iint_\\Sigma (x\\,dy\\,dz + y\\,dz\\,dx + z\\,dx\\,dy)$$',
    hintLatex: '向量场 $\\mathbf{F}=(x,y,z)$ 的散度 $\\nabla\\cdot\\mathbf{F} = 1+1+1 = 3$，积分立刻化为球体积的 $3$ 倍！',
    answerLatex: '4\\pi R^3',
    evalSpec: { expr: '4*pi*R^3', vars: ['R'], domain: { R: [0.5, 2.5] } },
    keySteps: [
      { label: '计算散度 $P_x + Q_y + R_z = 3$ 并应用高斯公式', patterns: ['高斯', 'gauss', '散度', '1+1+1', '=3', '= 3'], weight: 0.55 },
      { label: '代入球体积 $\\frac{4}{3}\\pi R^3$ 得出 $4\\pi R^3$', patterns: ['\\frac{4}{3}', '4/3', '4\\pi R^3', 'R^3'], weight: 0.45 },
    ],
    solutionLatex:
      '令 $P=x,\\ Q=y,\\ R_z\\text{ 对应 }z$，则散度 $\\frac{\\partial P}{\\partial x} + \\frac{\\partial Q}{\\partial y} + \\frac{\\partial z}{\\partial z} = 1 + 1 + 1 = 3$。\n由高斯公式（$\\Omega$ 为球体 $x^2+y^2+z^2 \\le R^2$）：\n$$\\iint_\\Sigma (x\\,dy\\,dz + y\\,dz\\,dx + z\\,dx\\,dy) = \\iiint_\\Omega 3\\,dV = 3 \\cdot \\frac{4}{3}\\pi R^3 = 4\\pi R^3$$',
  },

  // =========================================================================
  // 第8章 级数与含参变量积分 (5题)
  // =========================================================================
  {
    id: 'dem-2576',
    number: '№ 2576',
    chapterId: 'ch8',
    chapterName: '第8章 级数与含参变量积分',
    title: '正项级数达朗贝尔比值判别法',
    difficulty: 2,
    kind: 'mixed',
    tags: ['正项级数', '比值判别法', '阶乘'],
    statementLatex:
      '判断正项级数 $$\\sum_{n=1}^{\\infty} \\frac{n!}{n^n}$$ 的敛散性，并写出严格推导过程。',
    hintLatex: '计算相邻项比值 $\\frac{u_{n+1}}{u_n} = \\frac{1}{(1+1/n)^n}$，求其极限并与 $1$ 比较。',
    answerLatex: '\\text{收敛（比值极限 } \\frac{1}{e} < 1 \\text{）}',
    keySteps: [
      { label: '计算比值 $\\frac{u_{n+1}}{u_n} = \\left(\\frac{n}{n+1}\\right)^n$', patterns: ['u_{n+1}', 'a_{n+1}', '比值', '达朗贝尔', 'n+1'], weight: 0.4 },
      { label: '求出比值极限 $\\frac{1}{e}$', patterns: ['1/e', '\\frac{1}{e}', 'e^{-1}'], weight: 0.35 },
      { label: '由 $\\frac{1}{e} < 1$ 得出级数收敛', patterns: ['<1', '< 1', '收敛'], weight: 0.25 },
    ],
    solutionLatex:
      '记通项 $u_n = \\frac{n!}{n^n} > 0$，应用达朗贝尔比值判别法：\n$$\\lim_{n\\to\\infty}\\frac{u_{n+1}}{u_n} = \\lim_{n\\to\\infty}\\frac{(n+1)!}{(n+1)^{n+1}}\\cdot\\frac{n^n}{n!} = \\lim_{n\\to\\infty}\\left(\\frac{n}{n+1}\\right)^n = \\lim_{n\\to\\infty}\\frac{1}{\\left(1+\\frac{1}{n}\\right)^n} = \\frac{1}{e}$$\n由于 $\\frac{1}{e} < 1$，故原级数收敛。',
  },
  {
    id: 'dem-2678',
    number: '№ 2678',
    chapterId: 'ch8',
    chapterName: '第8章 级数与含参变量积分',
    title: '交错调和级数的条件收敛性',
    difficulty: 2,
    kind: 'mixed',
    tags: ['交错级数', '莱布尼茨判别法', '条件收敛'],
    statementLatex:
      '判别交错级数 $$\\sum_{n=1}^{\\infty} \\frac{(-1)^{n-1}}{n}$$ 是绝对收敛、条件收敛还是发散，并说明理由。',
    hintLatex: '先用莱布尼茨判别法检验原级数收敛，再指出加绝对值后的调和级数 $\\sum\\frac{1}{n}$ 发散。',
    answerLatex: '\\text{条件收敛}',
    keySteps: [
      { label: '由 $\\frac{1}{n}$ 单调递减趋于 $0$ 及莱布尼茨判别法证原级数收敛', patterns: ['莱布尼茨', 'leibniz', '单调', '递减', '趋于0', '收敛'], weight: 0.45 },
      { label: '指出绝对值级数 $\\sum \\frac{1}{n}$ 为调和级数发散', patterns: ['调和', '发散', 'p=1', '绝对值'], weight: 0.35 },
      { label: '得出条件收敛结论', patterns: ['条件收敛'], weight: 0.2 },
    ],
    solutionLatex:
      '（1）记 $u_n = \\frac{1}{n}$，显然 $u_n > 0$，单调递减且 $\\lim_{n\\to\\infty} u_n = 0$，由莱布尼茨判别法知原交错级数收敛。\n（2）对其各项取绝对值得调和级数 $\\sum_{n=1}^{\\infty}\\frac{1}{n}$，它是 $p=1$ 的 $p$-级数，发散。\n因此，原级数条件收敛。',
  },
  {
    id: 'dem-2868',
    number: '№ 2868',
    chapterId: 'ch8',
    chapterName: '第8章 级数与含参变量积分',
    title: '幂级数逐项求导求精确和函数',
    difficulty: 2,
    kind: 'compute',
    tags: ['幂级数', '逐项求导', '和函数'],
    statementLatex:
      '求幂级数 $$S(x) = \\sum_{n=1}^{\\infty} n x^{n-1}$$ 在收敛区间 $(-1, 1)$ 内的和函数表达式。',
    hintLatex: '注意到 $n x^{n-1} = (x^n)\'$，在 $(-1, 1)$ 内对几何级数 $\\sum_{n=0}^{\\infty} x^n = \\frac{1}{1-x}$ 逐项求导！',
    answerLatex: '\\frac{1}{(1-x)^2}',
    evalSpec: { expr: '1/(1-x)^2', vars: ['x'], domain: { x: [-0.7, 0.7] } },
    keySteps: [
      { label: '利用几何级数 $\\sum x^n = \\frac{1}{1-x}$', patterns: ['1/(1-x)', '\\frac{1}{1-x}', '几何', '等比'], weight: 0.5 },
      { label: '在 $(-1,1)$ 内逐项求导得 $\\frac{1}{(1-x)^2}$', patterns: ['逐项求导', '求导', '(1-x)^2'], weight: 0.5 },
    ],
    solutionLatex:
      '当 $|x| < 1$ 时，几何级数 $\\sum_{n=0}^{\\infty} x^n = \\frac{1}{1-x}$ 一致收敛于任意闭子区间，可逐项求导：\n$$S(x) = \\sum_{n=1}^{\\infty} n x^{n-1} = \\frac{d}{dx}\\left(\\sum_{n=0}^{\\infty} x^n\\right) = \\frac{d}{dx}\\left(\\frac{1}{1-x}\\right) = \\frac{1}{(1-x)^2}$$',
  },
  {
    id: 'dem-2956',
    number: '№ 2956',
    chapterId: 'ch8',
    chapterName: '第8章 级数与含参变量积分',
    title: '傅里叶级数妙解巴塞尔问题',
    difficulty: 4,
    kind: 'compute',
    tags: ['傅里叶级数', '巴塞尔问题', '数项级数求和'],
    statementLatex:
      '已知 $f(x) = x^2$ 在 $[-\\pi, \\pi]$ 上按周期 $2\\pi$ 延拓的傅里叶级数为 $$x^2 = \\frac{\\pi^2}{3} + 4\\sum_{n=1}^{\\infty}\\frac{(-1)^n}{n^2}\\cos(nx),\\quad x\\in[-\\pi, \\pi]$$ 据此求数项级数 $$\\sum_{n=1}^{\\infty}\\frac{1}{n^2}$$ 的精确和。',
    hintLatex: '将 $x = \\pi$ 代入傅里叶级数，利用 $\\cos(n\\pi) = (-1)^n$ 使 $(-1)^n\\cos(n\\pi) = 1$！',
    answerLatex: '\\frac{\\pi^2}{6}',
    evalSpec: { expr: 'pi^2/6', vars: [], domain: {} },
    keySteps: [
      { label: '令 $x = \\pi$ 并利用 $\\cos(n\\pi) = (-1)^n$', patterns: ['x=\\pi', 'x = \\pi', '\\cos(n\\pi)', '(-1)^n'], weight: 0.5 },
      { label: '移项解得 $\\sum_{n=1}^{\\infty}\\frac{1}{n^2} = \\frac{\\pi^2}{6}$', patterns: ['\\frac{2\\pi^2}{3}', '2\\pi^2/3', '\\frac{\\pi^2}{6}', 'pi^2/6'], weight: 0.5 },
    ],
    solutionLatex:
      '因为 $f(x)=x^2$ 在 $x=\\pi$ 处连续且 $f(\\pi)=f(-\\pi)=\\pi^2$，将 $x=\\pi$ 代入傅里叶展开式，注意到 $\\cos(n\\pi) = (-1)^n$：\n$$\\pi^2 = \\frac{\\pi^2}{3} + 4\\sum_{n=1}^{\\infty}\\frac{(-1)^n(-1)^n}{n^2} = \\frac{\\pi^2}{3} + 4\\sum_{n=1}^{\\infty}\\frac{1}{n^2}$$\n移项整理得 $4\\sum_{n=1}^{\\infty}\\frac{1}{n^2} = \\frac{2\\pi^2}{3}$，故\n$$\\sum_{n=1}^{\\infty}\\frac{1}{n^2} = \\frac{\\pi^2}{6}$$',
  },
  {
    id: 'dem-3792',
    number: '№ 3792',
    chapterId: 'ch8',
    chapterName: '第8章 级数与含参变量积分',
    title: '含参变量积分求导法（费曼技巧）',
    difficulty: 5,
    kind: 'compute',
    tags: ['含参变量积分', '积分号下求导', '费曼技巧'],
    statementLatex:
      '利用含参变量积分求导法，计算积分（$a > -1$）：$$I(a) = \\int_0^1 \\frac{x^a - 1}{\\ln x}\\,dx$$',
    hintLatex: '在积分号下对参数 $a$ 求导：$\\frac{\\partial}{\\partial a}(x^a) = x^a \\ln x$，分母的 $\\ln x$ 瞬间消去！再结合初值 $I(0) = 0$ 积分还原。',
    answerLatex: '\\ln(a + 1)',
    evalSpec: { expr: 'ln(a + 1)', vars: ['a'], domain: { a: [-0.5, 4] } },
    keySteps: [
      { label: '对参数 $a$ 在积分号下求导得 $I\'(a) = \\int_0^1 x^a\\,dx$', patterns: ['I\'(a)', 'x^a\\ln x', '积分号下求导', '对a求导', '对 a 求导', '\\int_0^1 x^a'], weight: 0.45 },
      { label: '算出 $I\'(a) = \\frac{1}{a+1}$ 并结合初值 $I(0)=0$', patterns: ['1/(a+1)', '\\frac{1}{a+1}', 'I(0)=0', 'I(0) = 0'], weight: 0.35 },
      { label: '积分还原得到 $I(a) = \\ln(a+1)$', patterns: ['\\ln(a+1)', '\\ln(1+a)'], weight: 0.2 },
    ],
    solutionLatex:
      '对参数 $a > -1$ 在积分号下求导（该含参积分在任意闭子区间上一致收敛）：\n$$I\'(a) = \\int_0^1 \\frac{x^a \\ln x}{\\ln x}\\,dx = \\int_0^1 x^a\\,dx = \\left[\\frac{x^{a+1}}{a+1}\\right]_0^1 = \\frac{1}{a+1}$$\n两边对 $a$ 积分得 $I(a) = \\ln(a+1) + C$。注意到 $I(0) = \\int_0^1 0\\,dx = 0$，故 $C = 0$，因此\n$$I(a) = \\ln(a+1)$$',
  },
];

export const DEMIDOVICH_PROBLEM_MAP: Readonly<Record<string, DemidovichProblem>> =
  Object.fromEntries(DEMIDOVICH_PROBLEMS.map((p) => [p.id, p]));
