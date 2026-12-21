// ============================================================================
// 《高考突击 · 六科零基础趣味通关学院》数学专库（B站一数 · 母题模型精讲范式）
// 覆盖新高考 II 卷全部 23 讲（math-00 ~ math-22，0 空壳）
// - 23 张名师方法论速查卡（MATH_CHEAT_CARDS）
// - 107 道分级精选母题与真题变式（math-q01 ~ math-q107，完整保留 30 道历史 ID）
// ============================================================================

import type { ChapterCheatCard, GaokaoQuestion } from './types';

export const MATH_CHEAT_CARDS: readonly ChapterCheatCard[] = [
  {
    chapterId: 'math-00',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '零基础冲刺 90 分的核心不是攻克压轴，而是吃透“8+3+3+5”新结构，用母题通法稳拿前 5 道单选、第 12 题填空、多选保底分与解答题 15—17 题。',
    keyFormulas: [
      '试卷结构：$8\\times 5 + 3\\times 6 + 3\\times 5 + (13+15+15+17+17) = 150$ 分',
      '多选部分分：正确答案有 $2$ 个时选对 $1$ 个得 $3$ 分；有 $3$ 个时选对 $1$ 个得 $2$ 分、选对 $2$ 个得 $4$ 分',
      '及格得分账：$25\\text{（单1-5）}+5\\text{（填12）}+6\\text{（多选保底）}+35\\text{（解15-17）}+19\\text{（中档+大题第1问）}=90$ 分',
      '选填提速四法：直接通法、特值代换、数形结合、逆向排除',
    ],
    commonTraps: [
      '按题号死磕单选第 8 题或多选第 11 题，导致后面会做的解答题 15—17 题没时间写',
      '多选题拿不准仍强行多选一项，一旦选错直接从部分分跌为 $0$ 分',
      '只看不算，把“看懂解析”当成“考场会算”，在简单移项和符号处丢送分',
    ],
    memoryChant: '送分题一分不丢，多选题宁缺毋滥，大题先拿前三道，压轴只啃第一问！',
  },
  {
    chapterId: 'math-01',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '集合题本质是“先化简代表元素，再用数轴或韦恩图做交并补”，重点把方程解集、不等式区间与离散整数集翻译清楚。',
    keyFormulas: [
      '集合三运算：$A\\cap B$ 取公共部分，$A\\cup B$ 合并去重，$\\complement_U A$ 为全集扣去 $A$',
      '子集计数：含 $n$ 个元素的集合，子集 $2^n$ 个，真子集 $2^n-1$ 个，非空真子集 $2^n-2$ 个',
      '一元二次不等式：$(x-x_1)(x-x_2)<0\\,(x_1<x_2) \\Rightarrow x_1<x<x_2$（小于取中间，大于取两边）',
      '含参包含关系：$A\\subseteq B$ 时必须先讨论 $A=\\varnothing$ 是否成立',
    ],
    commonTraps: [
      '把交集 $\\cap$ 和并集 $\\cup$ 看反，或并集忘记元素互异性重复书写',
      '连续区间不画数轴导致端点空心/实心（是否取等号）判断失误',
      '看错代表元素类型，混淆数集 $\\{x\\mid y=x^2\\}$、值域 $\\{y\\mid y=x^2\\}$ 与点集 $\\{(x,y)\\mid y=x^2\\}$',
    ],
    memoryChant: '描述先化简，区间画数轴；交取重叠并全包，含参莫忘空集坑！',
  },
  {
    chapterId: 'math-02',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '复数全章围绕标准形式 $z=a+bi\\,(a,b\\in\\mathbb{R})$ 展开，一切乘除运算先化标准型，再读取实部、虚部、共轭、模长与象限。',
    keyFormulas: [
      '核心铁律：$i^2=-1$，周期规律 $i^{4k+1}=i,\\; i^{4k+2}=-1,\\; i^{4k+3}=-i,\\; i^{4k}=1$',
      '分母实数化：$\\frac{c+di}{a+bi}=\\frac{(c+di)(a-bi)}{a^2+b^2}$（上下同乘分母共轭）',
      '共轭与模长：$\\bar{z}=a-bi$，$|z|=\\sqrt{a^2+b^2}$，且 $z\\cdot\\bar{z}=|z|^2=a^2+b^2$',
      '模长运算法则：$|z_1 z_2|=|z_1||z_2|$，$|\\frac{z_1}{z_2}|=\\frac{|z_1|}{|z_2|}$（求模不必硬算除法）',
    ],
    commonTraps: [
      '把复数 $a+bi$ 的虚部错答成 $bi$——虚部永远是实数系数 $b$，不带 $i$',
      '求模长忘记开根号，或错把 $|a+bi|$ 算成 $|a|+|b|$',
      '判断纯虚数只令实部 $a=0$，忘记补充检验虚部 $b\\neq 0$',
    ],
    memoryChant: '见 $i$ 方换负一，除法乘共轭；虚部不带 $i$，求模勾股算！',
  },
  {
    chapterId: 'math-03',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '平面向量有“坐标法”和“基底/平方法”两条主线：给坐标直接套点乘与交叉相乘，给模长和夹角立刻平方展开求数量积。',
    keyFormulas: [
      '数量积双公式：$\\vec{a}\\cdot\\vec{b}=|\\vec{a}||\\vec{b}|\\cos\\theta=x_1x_2+y_1y_2$',
      '垂直与平行：$\\vec{a}\\perp\\vec{b}\\Leftrightarrow x_1x_2+y_1y_2=0$；$\\vec{a}\\parallel\\vec{b}\\Leftrightarrow x_1y_2-x_2y_1=0$',
      '模长平方法：$|\\vec{a}\\pm\\vec{b}|=\\sqrt{|\\vec{a}|^2\\pm 2\\vec{a}\\cdot\\vec{b}+|\\vec{b}|^2}$',
      '夹角公式：$\\cos\\theta=\\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{a}||\\vec{b}|}$，投影向量在 $\\vec{b}$ 上为 $\\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{b}|^2}\\vec{b}$',
    ],
    commonTraps: [
      '垂直公式与平行公式记反：记住“垂直点乘零，平行交叉等”',
      '把向量点乘结果写成坐标形式，忘记数量积是一个实数标量',
      '夹角为钝角只写 $\\vec{a}\\cdot\\vec{b}<0$，忘记剔除两向量反向共线（$\\theta=180^\\circ$）',
    ],
    memoryChant: '垂直点乘等于零，平行交叉乘相等；遇模平方找点乘，建系坐标最省心！',
  },
  {
    chapterId: 'math-04',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '三角函数抓“三类变换+五点图像”：同角关系定符号、诱导公式降角名、二倍角与辅助角化一型，平移伸缩牢记只针对自变量 $x$。',
    keyFormulas: [
      '同角基本关系：$\\sin^2\\alpha+\\cos^2\\alpha=1$，$\\tan\\alpha=\\frac{\\sin\\alpha}{\\cos\\alpha}$',
      '二倍角公式：$\\sin 2\\alpha=2\\sin\\alpha\\cos\\alpha$，$\\cos 2\\alpha=2\\cos^2\\alpha-1=1-2\\sin^2\\alpha$',
      '周期与平移：$y=A\\sin(\\omega x+\\varphi)$ 的周期 $T=\\frac{2\\pi}{|\\omega|}$；左右平移 $\\Delta$ 是把 $x$ 换为 $x\\pm\\Delta$',
      '辅助角公式：$a\\sin x+b\\cos x=\\sqrt{a^2+b^2}\\sin(x+\\varphi)$，其中 $\\tan\\varphi=\\frac{b}{a}$',
    ],
    commonTraps: [
      '图像平移未提取系数 $\\omega$，把 $y=\\sin 2x$ 右移 $\\frac{\\pi}{6}$ 错写成 $\\sin(2x-\\frac{\\pi}{6})$',
      '知 $\\sin\\alpha$ 求 $\\cos\\alpha$ 时不看角所在象限，漏掉负号',
      '忽略正切函数周期为 $T=\\frac{\\pi}{|\\omega|}$ 而误套 $\\frac{2\\pi}{|\\omega|}$',
    ],
    memoryChant: '左加右减只改 $x$，先提系数别偷懒；奇变偶不变，符号看象限！',
  },
  {
    chapterId: 'math-05',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '圆锥曲线小题核心是“看标准型定焦点、用 $a,b,c$ 三角关系算离心率、用定义转化焦半径”，三种曲线对比记忆绝不混淆。',
    keyFormulas: [
      '椭圆（$a$ 最大）：$a^2=b^2+c^2$，离心率 $e=\\frac{c}{a}=\\sqrt{1-\\frac{b^2}{a^2}}\\in(0,1)$',
      '双曲线（$c$ 最大）：$c^2=a^2+b^2$，离心率 $e=\\frac{c}{a}=\\sqrt{1+\\frac{b^2}{a^2}}>1$',
      '双曲线渐近线：将标准方程右边的 $1$ 改为 $0$ 即可，如 $\\frac{x^2}{a^2}-\\frac{y^2}{b^2}=0\\Rightarrow y=\\pm\\frac{b}{a}x$',
      '抛物线 $y^2=2px\\,(p>0)$：焦点 $(\\frac{p}{2},0)$，准线 $x=-\\frac{p}{2}$，焦半径 $|PF|=x_0+\\frac{p}{2}$',
    ],
    commonTraps: [
      '混淆椭圆 $c^2=a^2-b^2$ 与双曲线 $c^2=a^2+b^2$ 的加减号',
      '双曲线焦点在 $y$ 轴时，渐近线错写成 $y=\\pm\\frac{b}{a}x$（正确应令右边为 $0$ 解得 $y=\\pm\\frac{a}{b}x$）',
      '求抛物线焦点把一次项系数除以 $2$ 而非除以 $4$，或把焦点落在错误的坐标轴上',
    ],
    memoryChant: '椭圆减双曲加，渐近令零秒解它；抛物一次除以四，谁是一次焦点趴！',
  },
  {
    chapterId: 'math-06',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '立体几何小题主打“公式速算+外接球模型+位置关系辨析”：柱锥台球体积牢记系数，长方体/墙角型外接球直接补形算体对角线。',
    keyFormulas: [
      '球体双公式：$S_{\\text{球}}=4\\pi R^2$，$V_{\\text{球}}=\\frac{4}{3}\\pi R^3$',
      '柱锥台体积：$V_{\\text{柱}}=Sh$，$V_{\\text{锥}}=\\frac{1}{3}Sh$，$V_{\\text{台}}=\\frac{1}{3}(S_1+\\sqrt{S_1S_2}+S_2)h$',
      '长方体与墙角模型外接球：$(2R)^2=a^2+b^2+c^2$（三条两两垂直的棱直接平方和）',
      '圆锥侧面积：$S_{\\text{侧}}=\\pi r l$（$l=\\sqrt{r^2+h^2}$ 为母线长，非高 $h$）',
    ],
    commonTraps: [
      '求锥体体积忘记乘 $\\frac{1}{3}$，或把圆锥母线 $l$ 与高 $h$ 混用',
      '线面垂直判定误以为垂直于两条平行直线即可，必须强调“两条相交直线”',
      '把平面几何的传递性硬搬到空间，如误以为“$a\\perp c, b\\perp c \\Rightarrow a\\parallel b$”',
    ],
    memoryChant: '柱底高锥三分一，球面四派方体三；墙角补成长方体，对角线长即直径！',
  },
  {
    chapterId: 'math-07',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '数列解题分“基本量通法（列 $a_1,d$ 或 $a_1,q$ 方程组）”与“下标和二级性质”两招，看见 $a_m+a_n$ 或 $a_m a_n$ 先查下标和是否相等。',
    keyFormulas: [
      '等差通项与求和：$a_n=a_1+(n-1)d$，$S_n=\\frac{n(a_1+a_n)}{2}=na_1+\\frac{n(n-1)}{2}d$',
      '等差下标和性质：若 $m+n=p+q$，则 $a_m+a_n=a_p+a_q$；奇数项和 $S_{2k-1}=(2k-1)a_k$',
      '等比通项与求和：$a_n=a_1 q^{n-1}$，$S_n=\\frac{a_1(1-q^n)}{1-q}\\,(q\\neq 1)$，当 $q=1$ 时 $S_n=na_1$',
      '等比下标和性质：若 $m+n=p+q$，则 $a_m a_n=a_p a_q$；已知 $S_n$ 求 $a_n$ 必验 $n=1$',
    ],
    commonTraps: [
      '等比数列求和不分类讨论 $q=1$，直接套分式导致失分',
      '等比中项求 $a_3=\\pm\\sqrt{a_2a_4}$ 时忽略奇数项同号或“各项为正”的符号约束',
      '由 $a_n=S_n-S_{n-1}$ 求通项时忘记验证 $n=1$ 时 $a_1=S_1$ 是否满足统一表达式',
    ],
    memoryChant: '基本量保底不慌，下标和秒杀奇项；等比求和先看 $1$，知和求项验首项！',
  },
  {
    chapterId: 'math-08',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '函数与导数基础小题紧抓“四性质+指对幂比大小+基本求导”：一切函数先看定义域，比大小先找中间量 $0$ 和 $1$，对称周期用括号运算翻译。',
    keyFormulas: [
      '定义域三铁律：分母 $\\neq 0$，偶次根号下 $\\ge 0$，对数真数 $>0$',
      '常见求导：$(x^n)\'=nx^{n-1}$，$(\\ln x)\'=\\frac{1}{x}$，$(e^x)\'=e^x$，$(\\sin x)\'=\\cos x$，$(\\cos x)\'=-\\sin x$',
      '奇偶对称转化：偶函数 $f(-x)=f(x)$，奇函数 $f(-x)=-f(x)$（在 $0$ 处有定义则 $f(0)=0$）',
      '指对幂比大小：先划分区间 $( -\\infty, 0 )$、$(0,1)$、$(1,+\\infty)$，同区间再构造函数单调性',
    ],
    commonTraps: [
      '讨论单调性或奇偶性之前忘记先求定义域（定义域不关于原点对称直接非奇非偶）',
      '误把 $(\\cos x)\'$ 写成 $\\sin x$（漏负号），或复合求导忘记乘内层导数',
      '对数函数底数 $0<a<1$ 时单调递减，解不等式忘记变号',
    ],
    memoryChant: '函数首看定义域，比大小先卡零和一；奇偶周期凑括号，幂指对导要背熟！',
  },
  {
    chapterId: 'math-09',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '多选题（每题 6 分）执行“稳拿部分分，绝不赌错项”策略，重点排查统计变换、复数反例、函数对称周期、立体几何定理与圆锥曲线二级结论。',
    keyFormulas: [
      '样本线性变换：若 $y_i=ax_i+b$，则 $\\bar{y}=a\\bar{x}+b$，$s_y^2=a^2 s_x^2$，$s_y=|a|s_x$',
      '对称与周期翻译：$f(a-x)=f(a+x)\\Rightarrow$ 对称轴 $x=a$；$f(a-x)+f(a+x)=2b\\Rightarrow$ 对称中心 $(a,b)$',
      '双曲线焦点到渐近线距离恒等于虚半轴长 $b$，垂足到原点距离恒等于实半轴长 $a$',
      '复数排错常用反例：$z_1=1,\\; z_2=i$（击破 $z_1^2+z_2^2=0$ 和 $z^2=|z|^2$ 两大伪命题）',
    ],
    commonTraps: [
      '方差线性变换漏平方，把 $y_i=2x_i+1$ 的方差错算为 $2s_x^2$ 或 $2s_x^2+1$',
      '把 $f(2-x)=f(x)$ 的对称轴误看成 $x=2$（正确是括号相加除以 $2$，即 $x=1$）',
      '空间线面命题凭直觉想象而不画正方体模型举反例',
    ],
    memoryChant: '多选稳字排第一，方差乘系要平方；复数反例请出 $i$，线面反例画正方！',
  },
  {
    chapterId: 'math-10',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '填空题（12—14 题）无选项提示，第 12、13 题必须拿下：聚焦二项式通项、切线斜率、基本不等式“1 的代换”、外接球与焦点弦五大高频模型。',
    keyFormulas: [
      '二项式通项：$T_{r+1}=\\mathrm{C}_n^r a^{n-r} b^r$（注意是第 $r+1$ 项）',
      '切线方程：在点 $(x_0,f(x_0))$ 处的切线为 $y-f(x_0)=f\'(x_0)(x-x_0)$',
      '基本不等式“1 的代换”：$(ax+by)\\left(\\frac{m}{x}+\\frac{n}{y}\\right)=am+bn+\\frac{anx}{y}+\\frac{bmy}{x}\\ge (\\sqrt{am}+\\sqrt{bn})^2$',
      '抛物线焦点弦二级结论：过焦点倾斜角为 $\\theta$ 的弦长 $|AB|=\\frac{2p}{\\sin^2\\theta}$',
    ],
    commonTraps: [
      '混淆“在点 $P$ 处的切线”（$P$ 为切点）与“过点 $P$ 的切线”（需另设切点）',
      '使用基本不等式忘记检验“一正、二定、三相等”的取等条件',
      '二项式展开中漏带括号内常数项的负号或系数次幂',
    ],
    memoryChant: '切线区分在和过，不等式乘一检取等；二项通项防符号，焦点弦长除正弦方！',
  },
  {
    chapterId: 'math-11',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '解答题第 15 题（13 分）是全场最稳大题，遵循“边角齐次用正弦互化、二次齐次或两边夹角用余弦定理、求最值联立基本不等式”三板斧。',
    keyFormulas: [
      '正弦定理与边角互化：$\\frac{a}{\\sin A}=\\frac{b}{\\sin B}=\\frac{c}{\\sin C}=2R\\Rightarrow a=2R\\sin A$',
      '余弦定理：$\\cos A=\\frac{b^2+c^2-a^2}{2bc}$，$a^2=b^2+c^2-2bc\\cos A$',
      '三角形面积公式：$S=\\frac{1}{2}ab\\sin C=\\frac{1}{2}bc\\sin A=\\frac{1}{2}ac\\sin B$',
      '定角对定边求最值：$a^2=b^2+c^2-2bc\\cos A\\ge 2bc(1-\\cos A)$，求 $bc$ 或 $b+c$ 上界',
    ],
    commonTraps: [
      '用正弦定理边化角时非齐次式直接替换（如把 $a^2+b=c$ 错换成 $\\sin^2 A+\\sin B=\\sin C$）',
      '三角形内角范围是 $(0,\\pi)$，约去 $\\sin C$ 前忘记声明 $\\sin C>0$，或求角漏判钝角/锐角限制',
      '面积公式忘记乘 $\\frac{1}{2}$，导致周长或面积翻倍出错',
    ],
    memoryChant: '齐次边角正弦换，平方交叉余弦算；面积别忘二分一，最值不等式来拦！',
  },
  {
    chapterId: 'math-12',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '解答题第 16 题（15 分）固定“第 1 问几何证明 + 第 2 问建系向量算角”，只要坐标写对、法向量验算归零，即可稳拿 12—15 分。',
    keyFormulas: [
      '法向量求法：设 $\\vec{n}=(x,y,z)$，解 $\\vec{n}\\cdot\\vec{u}=0$ 与 $\\vec{n}\\cdot\\vec{v}=0$，赋值后必代回验算',
      '线面角 $\\theta\\in[0,\\frac{\\pi}{2}]$：$\\sin\\theta=|\\cos\\langle\\vec{a},\\vec{n}\\rangle|=\\frac{|\\vec{a}\\cdot\\vec{n}|}{|\\vec{a}||\\vec{n}|}$（注意是 $\\sin$！）',
      '二面角余弦与正弦：$|\\cos\\theta|=\\frac{|\\vec{n_1}\\cdot\\vec{n_2}|}{|\\vec{n_1}||\\vec{n_2}|}$，$\\sin\\theta=\\sqrt{1-\\cos^2\\theta}$',
      '点到面距离：$d=\\frac{|\\overrightarrow{PA}\\cdot\\vec{n}|}{|\\vec{n}|}$，或等体积法 $V_{A-PBC}=V_{P-ABC}$',
    ],
    commonTraps: [
      '建系前未证明三条坐标轴两两垂直，直接建系会被扣步骤分',
      '把线面角的正弦公式误当成余弦公式，算得 $\\frac{1}{2}$ 错答成 $60^\\circ$（应为 $30^\\circ$）',
      '二面角求余弦值时不结合图形判断锐钝角，直接照抄法向量夹角的负值',
    ],
    memoryChant: '先证垂直再建系，法向算完必验零；线面角算正弦值，二面锐钝看图形！',
  },
  {
    chapterId: 'math-13',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '解答题第 17 题（15 分）重审题建模与清晰列式：先判断是有放回（二项分布）还是不放回（超几何分布），再列分布列检验概率和为 $1$ 后算期望。',
    keyFormulas: [
      '条件概率与全概率：$P(B\\mid A)=\\frac{P(AB)}{P(A)}$，$P(B)=\\sum P(A_i)P(B\\mid A_i)$',
      '二项分布 $X\\sim B(n,p)$：$P(X=k)=\\mathrm{C}_n^k p^k(1-p)^{n-k}$，$E(X)=np$，$D(X)=np(1-p)$',
      '超几何分布：$P(X=k)=\\frac{\\mathrm{C}_M^k \\mathrm{C}_{N-M}^{n-k}}{\\mathrm{C}_N^n}$，$E(X)=n\\cdot\\frac{M}{N}$',
      '分布列期望与方差：$E(X)=\\sum x_i p_i$，$D(X)=\\sum (x_i-E(X))^2 p_i = E(X^2)-[E(X)]^2$',
    ],
    commonTraps: [
      '把不放回抽样错按二项分布计算，或把有放回抽样误套超几何公式',
      '列完分布列忘记检验所有概率相加是否等于 $1$，漏算某一种分类情况',
      '条件概率分母用错总样本空间，未按给定条件缩小样本空间',
    ],
    memoryChant: '放回二项不放超，条件概率缩分母；列完分布验和一，期望相乘再相加！',
  },
  {
    chapterId: 'math-14',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '解答题第 18 题（17 分）保底拿第 1 问求标准方程（5—6 分），冲刺第 2 问执行“设线—联立—判别式—韦达定理—弦长/斜率翻译”五步流水线。',
    keyFormulas: [
      '防漏斜率设线法：过 $x$ 轴定点 $(t,0)$ 优先设 $x=my+t$（自动覆盖斜率不存在，仅需验水平线）',
      '弦长通式：$|AB|=\\sqrt{1+k^2}|x_1-x_2|=\\sqrt{1+k^2}\\sqrt{(x_1+x_2)^2-4x_1x_2}$',
      '椭圆点差法二级结论：弦 $AB$ 中点为 $M$，则 $k_{AB}\\cdot k_{OM}=-\\frac{b^2}{a^2}$',
      '双曲线点差法二级结论：弦 $AB$ 中点为 $M$，则 $k_{AB}\\cdot k_{OM}=\\frac{b^2}{a^2}$',
    ],
    commonTraps: [
      '设 $y=kx+m$ 忘记单独讨论斜率 $k$ 不存在的情况导致扣分',
      '联立方程后直接写韦达定理，忘记验证判别式 $\\Delta>0$ 保证有两个不同交点',
      '计算弦长漏乘 $\\sqrt{1+k^2}$（或用 $x=my+t$ 时漏乘 $\\sqrt{1+m^2}$）',
    ],
    memoryChant: '第一问方程稳拿分，联立先判大零根；韦达代换弦长式，中点弦请点差神！',
  },
  {
    chapterId: 'math-15',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '解答题第 19 题（17 分）稳拿第 1 问切线与单调区间（5—6 分），第 2 问按“定义域—求导通分—看分子零点—含参分类讨论/分离参数”层层推进。',
    keyFormulas: [
      '求导运算法则：$(uv)\'=u\'v+uv\'$，$\\left(\\frac{u}{v}\\right)\'=\\frac{u\'v-uv\'}{v^2}$，$[f(g(x))]\'=f\'(g(x))g\'(x)$',
      '常见压轴导数构造：$(xe^x)\'=(x+1)e^x$，$\\left(\\frac{e^x}{x}\\right)\'=\\frac{(x-1)e^x}{x^2}$',
      '恒成立转化：$a\\le f(x)$ 恒成立 $\\Leftrightarrow a\\le f(x)_{\\min}$；$a\\ge f(x)$ 恒成立 $\\Leftrightarrow a\\ge f(x)_{\\max}$',
      '常用切线放缩：$e^x\\ge x+1$（$x=0$ 取等），$\\ln x\\le x-1$（$x=1$ 取等）',
    ],
    commonTraps: [
      '含 $\\ln x$ 时忘记先标定义域 $(0,+\\infty)$，把单调区间写成 $(-\\infty,1)$',
      '把 $f\'(x_0)=0$ 直接当成极值点，忘记检验 $x_0$ 两侧导数是否异号',
      '分离参数两边同除以含 $x$ 的式子时，忘记判断该因式的正负号是否需要改变不等号方向',
    ],
    memoryChant: '导数先定定义域，求导通分看分子；极值必验左右号，恒成立转最值吃！',
  },
  {
    chapterId: 'math-16',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '从“单点听懂”过渡到“120 分钟实战拿分”，核心在于建立限时节奏感、善用选填特值排除法，并把解答题步骤写成阅卷老师一眼给分的踩分模板。',
    keyFormulas: [
      '时间红线：选填 14 题控制在 $45\\sim 55$ 分钟，解答 5 题留足 $65\\sim 75$ 分钟',
      '特值秒杀原则：抽象等差数列取常数列，抽象三角形取等边三角形，抽象对称函数取 $x^2$ 或 $x$',
      '图像识别三步：一看定义域奇偶性，二看特殊点正负号，三看 $x\\to\\pm\\infty$ 极限趋势',
      '大题踩分策略：公式独立成行、建系说明垂直、联立写明 $\\Delta>0$ 与韦达表达式',
    ],
    commonTraps: [
      '在一道 5 分选择卡壳超过 4 分钟，直接拖垮后面 30 分中档解答题的节奏',
      '考场上只写最终答案不写关键公式，结果算错一步导致整问 0 分',
      '刷套卷不对表计时、不做考后复盘，反复在同类基础计算中丢分',
    ],
    memoryChant: '选填五十钟收口，卡壳三分钟先走；特值排除提速度，大题公式步步留！',
  },
  {
    chapterId: 'math-17',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '错题本不是抄题本，而是“病历本”：只记录反复踩雷的高频母题，写明“卡壳在哪一句话 + 一数通法归类 + 边界避坑”，一道错题做对三遍胜过十道新题。',
    keyFormulas: [
      '四大头号易错边界：①集合 $A\\subseteq B$ 忘空集 $\\varnothing$；②对数/根号忘定义域优先',
      '四大头号易错边界：③等比求和忘分类 $q=1$；④法向量余弦忘按锐钝角定正负',
      '错题复盘五要素：考点标签 + 错因定位 + 关键条件翻译 + 正确步骤 + 变式自测',
      '间隔重刷节律：当天重做 $\\to$ 第 3 天闭卷重做 $\\to$ 第 7 天限时复核',
    ],
    commonTraps: [
      '把错因笼统归结为“粗心马虎”，不精准定位是公式记反、移项变号还是边界漏讨论',
      '只抄原题和标准答案，从不自己遮住解析独立再算一遍',
      '连压轴第 19 题最后一步也花一小时摘抄，忽视了前 100 分高频基础错题',
    ],
    memoryChant: '空集定义域和 $q=1$，法向锐钝别大意；错题三刷才算过，精准定坑提分急！',
  },
  {
    chapterId: 'math-18',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '训练卷 1 对标 2024 新高考 II 卷命题风向：开篇复数模长与集合送分稳健，向量结合垂直平方转化、等差数列基本量方程组与三角恒等平方法高频出现。',
    keyFormulas: [
      '复数模长速算：$|-1-i|=\\sqrt{(-1)^2+(-1)^2}=\\sqrt{2}$',
      '向量垂直转点乘：$(\\vec{b}-2\\vec{a})\\perp\\vec{b}\\Rightarrow 2\\vec{a}\\cdot\\vec{b}=|\\vec{b}|^2$',
      '等差基本量双方程：把已知项统一化成 $a_1$ 与 $d$，消元后代入 $S_n=na_1+\\frac{n(n-1)}{2}d$',
      '和积转化公式：$(\\sin\\alpha+\\cos\\alpha)^2=1+\\sin 2\\alpha$',
    ],
    commonTraps: [
      '向量展开 $|\\vec{a}+2\\vec{b}|^2$ 漏掉交叉项系数 $4$ 或漏平方得 $2|\\vec{b}|^2$',
      '解等差方程组算对 $a_1,d$ 后，求 $S_{10}$ 时把 $\\frac{10\\times 9}{2}=45$ 错算成 $50$',
      '由 $(\\sin\\alpha+\\cos\\alpha)^2=\\frac{1}{4}$ 移项忘记把 $1$ 减过去导致符号出错',
    ],
    memoryChant: '垂直先转数量积，等差统一首项差；正余和差一平方，二倍正弦立马拿！',
  },
  {
    chapterId: 'math-19',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '训练卷 2 对标 2023 新高考 II 卷风格：重抓集合含参互异性检验、奇偶函数乘积判定、旋转体侧面展开图弧长转化与直线截圆弦长几何法。',
    keyFormulas: [
      '集合含参检验：解出参数后必须代回检验互异性与包含关系是否同时成立',
      '奇偶乘积口诀：奇$\\times$奇$=$偶，偶$\\times$偶$=$偶，奇$\\times$偶$=$奇',
      '圆锥侧面展开为半圆：弧长 $\\pi l=2\\pi r\\Rightarrow l=2r$（母线长等于底面直径）',
      '直线截圆弦长：$|AB|=2\\sqrt{r^2-d^2}$，其中 $d=\\frac{|Ax_0+By_0+C|}{\\sqrt{A^2+B^2}}$',
    ],
    commonTraps: [
      '集合含参求出两个候选值后未代回验证，选进不满足包含关系的增根',
      '算直线与圆弦长忘记乘 $2$（只算了半弦长 $\\sqrt{r^2-d^2}$）',
      '记错经典奇函数 $\\ln\\frac{2x-1}{2x+1}$ 的奇偶性，盲目代入特殊值算错符号',
    ],
    memoryChant: '含参集合必代回，奇奇相乘得偶归；半圆展锥母二半，圆弦勾股再乘二！',
  },
  {
    chapterId: 'math-20',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '训练卷 3 对标 2022 新高考 II 卷风格：聚焦绝对值不等式化区间、排列组合相邻捆绑法、向量角平分线菱形几何意义与等比数列整体消元技巧。',
    keyFormulas: [
      '绝对值不等式：$|x-a|\\le r\\Leftrightarrow a-r\\le x\\le a+r$',
      '相邻捆绑法：先将相邻 $k$ 人捆成 1 个整体全排列，再乘内部全排列 $\\mathrm{A}_k^k$',
      '等角向量关系：$\\langle\\vec{a},\\vec{c}\\rangle=\\langle\\vec{b},\\vec{c}\\rangle\\Leftrightarrow \\frac{\\vec{a}\\cdot\\vec{c}}{|\\vec{a}|}=\\frac{\\vec{b}\\cdot\\vec{c}}{|\\vec{b}|}$',
      '等比整体消元：利用 $1-q^3=(1-q)(1+q+q^2)$ 与 $a_1+a_2+a_3$ 整体作商求公比 $q$',
    ],
    commonTraps: [
      '捆绑法只算整体排列，忘记乘上捆绑内部的互换排列数',
      '解 $|x-1|\\le 1$ 漏掉左端边界条件，只写成 $x\\le 2$',
      '等比数列硬展开高次方程不提取公因式 $1+q+q^2$，导致计算崩溃',
    ],
    memoryChant: '绝对小于夹中间，捆绑别忘内部换；等角单位向量加，等比作商巧化简！',
  },
  {
    chapterId: 'math-21',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '训练卷 4 对标 2021 新高考 II 卷风格：紧盯复数除法定位象限、正四棱台体积套公式、充要条件“小推大”集合法则与指对数基础化简运算。',
    keyFormulas: [
      '复数象限判定：先分母实数化得 $a+bi$，再据点 $(a,b)$ 正负定象限',
      '台体体积公式：$V=\\frac{1}{3}(S_1+\\sqrt{S_1 S_2}+S_2)h$（正四棱台 $S_1=a^2, S_2=b^2$）',
      '充分必要口诀：小范围 $\\Rightarrow$ 大范围（前者范围更小，则为充分不必要条件）',
      '指对恒等式：$\\log_a a^m=m$，$a^{\\frac{m}{n}}=\\sqrt[n]{a^m}$，$\\lg 10^k=k$',
    ],
    commonTraps: [
      '充要条件把“谁推谁”方向读反，误将必要不充分选成充分不必要',
      '棱台体积公式把中间项 $\\sqrt{S_1 S_2}$ 错写成 $\\frac{S_1+S_2}{2}$ 或直接漏写',
      '复数除法展开 $(2-i)(1+3i)$ 时把 $-3i^2$ 算成 $-3$ 而非 $+3$',
    ],
    memoryChant: '小推大是充不必要，台体中间根号积；复数乘完换 $i$ 方，指对化底变常数！',
  },
  {
    chapterId: 'math-22',
    subjectId: 'math',
    teacherStyle: '一数 · 母题模型精讲',
    coreIdea:
      '训练卷 5 对标 2020 新高考 II 卷与统考压阵热身：串联二倍角余弦降幂、圆的切线长直角三角形模型、零点存在定理与新教材必考的第 $p$ 百分位数计算。',
    keyFormulas: [
      '二倍角余弦只用 $\\cos$：$\\cos 2\\alpha=2\\cos^2\\alpha-1$',
      '圆外一点切线长：$|PA|=\\sqrt{|PO|^2-r^2}$（切点半径垂直切线构成直角三角形）',
      '零点存在定理：连续函数在 $(a,b)$ 上若 $f(a)\\cdot f(b)<0$，则必存在零点（单调时唯一）',
      '第 $p$ 百分位数：排序后算 $i=n\\cdot p\\%$，非整数向上取整，整数取第 $i$ 项与第 $i+1$ 项均值',
    ],
    commonTraps: [
      '计算百分位数时未先从小到大排序，或 $n\\cdot p\\%$ 为整数时直接取第 $i$ 项而忘取均值',
      '切线长公式错把减号写成加号，算成 $\\sqrt{|PO|^2+r^2}$',
      '把 $\\cos 2\\alpha=2\\cos^2\\alpha-1$ 记反成 $1-2\\cos^2\\alpha$ 导致正负号完全相反',
    ],
    memoryChant: '余弦倍角二方减一，切线勾股斜边心；零点异号卡区间，百分整均非整进！',
  },
];

export const MATH_QUESTIONS: readonly GaokaoQuestion[] = [
  // ==========================================================================
  // 历史 30 道核心母题升级版（完整保留 math-q01 ~ math-q30 原始 ID 与章节归属）
  // ==========================================================================

  // math-01 集合（历史 4 题）
  {
    id: 'math-q01',
    subjectId: 'math',
    chapterId: 'math-01',
    topic: '集合交集 ∩',
    difficulty: 1,
    prompt: '已知集合 A = {1, 2, 3, 4}，B = {3, 4, 5}，则 A ∩ B 等于？',
    options: ['{3, 4}', '{1, 2, 3, 4, 5}', '{1, 2}', '{5}'],
    correctIndex: 0,
    metaphorHint: '把 ∩ 想成一顶向下扣的小帽子，只留下两个盒子里“共同都有”的公共好友！',
    explanation:
      '集合 $A=\\{1,2,3,4\\}$ 与 $B=\\{3,4,5\\}$ 均为有限列举集，交集 $A\\cap B$ 取两个集合中同时出现的公共元素，逐一比对仅有 $3$ 和 $4$，故 $A\\cap B=\\{3,4\\}$。',
    modelTag: '一数母题 · 列举法集合交集',
    steps: [
      '第一步：明确交集符号 $\\cap$ 的翻译——“既属于 $A$ 又属于 $B$”的公共元素集合。',
      '第二步：拿元素较少的 $B=\\{3,4,5\\}$ 逐个去 $A=\\{1,2,3,4\\}$ 中核对：$3\\in A$、$4\\in A$、$5\\notin A$。',
      '第三步：汇总共有元素，得 $A\\cap B=\\{3,4\\}$，对应选项 A。',
    ],
    pitfalls:
      '选项 B 是并集 $A\\cup B$，把交集看成并集是第 1 题最常见失误；选项 C 是差集 $A\\setminus B$，选项 D 是 $B\\setminus A$，均不符合“共同元素”的定义。',
    takeaway: '交集 $\\cap$ 越交越少，用小集合去大集合里逐个打勾最不易漏。',
  },
  {
    id: 'math-q02',
    subjectId: 'math',
    chapterId: 'math-01',
    topic: '集合并集 ∪',
    difficulty: 1,
    prompt: '已知集合 A = {1, 3}，B = {2, 3, 4}，则 A ∪ B 等于？',
    options: ['{3}', '{1, 2, 3, 4}', '{1, 2, 4}', '{1, 3, 3, 2, 4}'],
    correctIndex: 1,
    metaphorHint: '把 ∪ 想成一只朝上张开的大碗，把两个盒子里的东西全倒进来，重复的只写一次！',
    explanation:
      '并集 $A\\cup B$ 表示属于 $A$ 或属于 $B$ 的所有元素合并而成的集合，同时必须满足集合元素的互异性，重复出现的 $3$ 只能保留一次，因此结果为 $\\{1,2,3,4\\}$。',
    modelTag: '一数母题 · 列举法集合并集与互异性',
    steps: [
      '第一步：明确并集符号 $\\cup$ 的翻译——把 $A$ 和 $B$ 的全部元素合并到一起。',
      '第二步：合并 $A=\\{1,3\\}$ 与 $B=\\{2,3,4\\}$ 的元素得到 $1,2,3,3,4$。',
      '第三步：根据集合互异性删去重复的 $3$，整理得 $A\\cup B=\\{1,2,3,4\\}$，选 B。',
    ],
    pitfalls:
      '选项 A 是交集 $A\\cap B$；选项 C 错把公共元素 $3$ 剔除了；选项 D 违背了集合元素的互异性（同一个集合中不能写两个 $3$）。',
    takeaway: '并集 $\\cup$ 像大碗，全部装进再查重，互异性铁律不能破。',
  },
  {
    id: 'math-q03',
    subjectId: 'math',
    chapterId: 'math-01',
    topic: '集合补集',
    difficulty: 1,
    prompt: '已知全集 U = {1, 2, 3, 4, 5}，集合 A = {1, 3, 5}，则 A 在 U 中的补集 ∁_U A 等于？',
    options: ['{1, 3, 5}', '{2, 4}', '{1, 2, 3, 4, 5}', '{2, 3, 4}'],
    correctIndex: 1,
    metaphorHint: '全集 U 是全班名单，补集就是把 A 的人划掉后，“剩下没被点名”的人！',
    explanation:
      '补集 $\\complement_U A=\\{x\\mid x\\in U\\text{ 且 }x\\notin A\\}$。从全集 $U=\\{1,2,3,4,5\\}$ 中剔除 $A=\\{1,3,5\\}$ 里的全部元素后，剩余元素为 $\\{2,4\\}$。',
    modelTag: '一数母题 · 有限全集求补集',
    steps: [
      '第一步：写出全集 $U=\\{1,2,3,4,5\\}$ 作为底池。',
      '第二步：在 $U$ 中依次划掉属于 $A$ 的元素 $1,3,5$。',
      '第三步：读取剩余元素 $\\{2,4\\}$，即为 $\\complement_U A$，选 B。',
    ],
    pitfalls:
      '选项 A 是集合 $A$ 本身，方向求反；选项 C 是全集 $U$；选项 D 忘记把 $A$ 中的 $3$ 划掉，做题时务必逐项划除避免漏删。',
    takeaway: '补集就是全集减自己，算完用 $A\\cup(\\complement_U A)=U$ 反向验算。',
  },
  {
    id: 'math-q04',
    subjectId: 'math',
    chapterId: 'math-01',
    topic: '子集个数公式',
    difficulty: 2,
    prompt: '集合 M = {a, b, c} 共有多少个子集（包含空集和它本身）？',
    options: ['3 个', '6 个', '8 个', '9 个'],
    correctIndex: 2,
    metaphorHint: '每个元素出门时都有 2 种选择（去或不去），3 个元素就是 2 × 2 × 2！',
    explanation:
      '含 $n$ 个不同元素的有限集，每个元素都有“选入”与“不选入”$2$ 种独立选择，由分步乘法计数原理共有 $2^n$ 个子集。本题 $n=3$，故子集个数为 $2^3=8$。',
    modelTag: '一数母题 · 有限集子集计数模型',
    steps: [
      '第一步：数清集合 $M=\\{a,b,c\\}$ 的元素个数 $n=3$（确认元素互异）。',
      '第二步：套用子集个数公式 $2^n$，代入 $n=3$ 得 $2^3=8$。',
      '第三步：核对题目问法是“子集”而非“真子集”（真子集需减 $1$ 得 $7$），故直接选 C。',
    ],
    pitfalls:
      '选项 A 把元素个数当子集数；选项 B 错算成 $2\\times 3=6$；选项 D 把底数与指数颠倒算成 $3^2=9$。审题时还要盯紧是否带“真”“非空”二字。',
    takeaway: '$n$ 个元素子集 $2^n$，真子集减 $1$，非空真子集减 $2$。',
  },

  // math-02 复数（历史 4 题）
  {
    id: 'math-q05',
    subjectId: 'math',
    chapterId: 'math-02',
    topic: '虚数单位 i² = -1',
    difficulty: 1,
    prompt: '在复数范围内，已知 i 是虚数单位，则 i(1 + i) 化简后等于？',
    options: ['1 + i', '-1 + i', '1 - i', '-1 - i'],
    correctIndex: 1,
    metaphorHint: '先把括号像初中一样乘开，记住全场唯一铁律：见到 i² 立刻换成 -1！',
    explanation:
      '按多项式分配律展开得 $i(1+i)=i+i^2$，再利用虚数单位定义 $i^2=-1$ 代换并按“实部在前、虚部在后”的标准形式整理，得 $-1+i$。',
    modelTag: '一数母题 · 复数乘法与 i 方代换',
    steps: [
      '第一步：利用乘法分配律展开括号：$i(1+i)=i\\cdot 1 + i\\cdot i = i + i^2$。',
      '第二步：用核心定义 $i^2=-1$ 替换，得 $i + (-1)$。',
      '第三步：写成标准型 $a+bi$，即 $-1+i$，选 B。',
    ],
    pitfalls:
      '选项 A 错把 $i^2$ 当成 $+1$；选项 C 不仅把 $i^2$ 算成 $+1$ 还变错虚部符号；选项 D 错把 $+i$ 写成了 $-i$。记住 $i^2=-1$ 是复数唯一变号来源。',
    takeaway: '复数展开如多项式，见 $i^2$ 立即换 $-1$，标准型实前虚后。',
  },
  {
    id: 'math-q06',
    subjectId: 'math',
    chapterId: 'math-02',
    topic: '共轭复数',
    difficulty: 1,
    prompt: '若复数 z = 3 - 4i，则它的共轭复数 z̄ 等于？',
    options: ['3 + 4i', '-3 - 4i', '-3 + 4i', '4 - 3i'],
    correctIndex: 0,
    metaphorHint: '共轭复数就像照镜子：实数部分不动，只把带 i 的那一项“变正负号”！',
    explanation:
      '复数 $z=a+bi\\,(a,b\\in\\mathbb{R})$ 的共轭复数为 $\\bar{z}=a-bi$，即保持实部不变、仅将虚部变为相反数。故 $z=3-4i$ 的共轭复数为 $3+4i$。',
    modelTag: '一数母题 · 共轭复数定义',
    steps: [
      '第一步：识别标准型 $z=3-4i$ 的实部 $a=3$、虚部 $b=-4$。',
      '第二步：实部保持 $3$ 不动，虚部 $-4$ 取相反数变为 $+4$。',
      '第三步：拼回标准型得 $\\bar{z}=3+4i$，对应选项 A。',
    ],
    pitfalls:
      '选项 B 只变了实部符号；选项 C 把实部虚部全变号求成了相反数 $-z$；选项 D 错把实部与虚部互换位置。几何上共轭就是关于实轴（$x$ 轴）对称。',
    takeaway: '共轭复数看实轴对称：实部岿然不动，虚部正负翻转。',
  },
  {
    id: 'math-q07',
    subjectId: 'math',
    chapterId: 'math-02',
    topic: '复数的模 |z|',
    difficulty: 1,
    prompt: '复数 z = 3 + 4i 的模 |z| 等于？',
    options: ['7', '5', '25', '√7'],
    correctIndex: 1,
    metaphorHint: '复数的模就是直角三角形的斜边长！“勾三股四弦五”还记得吗？',
    explanation:
      '复数 $z=a+bi\\,(a,b\\in\\mathbb{R})$ 在复平面对应点 $(a,b)$ 到原点的距离称为模，公式为 $|z|=\\sqrt{a^2+b^2}$。代入 $a=3,b=4$ 得 $|3+4i|=\\sqrt{3^2+4^2}=5$。',
    modelTag: '一数母题 · 复数模长勾股计算',
    steps: [
      '第一步：提取复数 $z=3+4i$ 的实部 $a=3$ 与虚部 $b=4$（切勿带 $i$）。',
      '第二步：代入模长公式 $|z|=\\sqrt{a^2+b^2}=\\sqrt{3^2+4^2}=\\sqrt{25}$。',
      '第三步：开算术平方根得 $5$，对应选项 B。',
    ],
    pitfalls:
      '选项 A 误把模长算成 $3+4=7$；选项 C 算出 $3^2+4^2=25$ 后忘记开根号；选项 D 误套成 $\\sqrt{3+4}$。牢记模长永远是非负实数且对应勾股斜边。',
    takeaway: '复数求模不带 $i$，实虚平方相加再开方，熟记 $(3,4,5)$ 勾股组。',
  },
  {
    id: 'math-q08',
    subjectId: 'math',
    chapterId: 'math-02',
    topic: '复数除法分母实数化',
    difficulty: 2,
    prompt: '复数 2 / (1 - i) 化简后等于？',
    options: ['1 - i', '1 + i', '2 + 2i', '-1 + i'],
    correctIndex: 1,
    metaphorHint: '分母讨厌带 i！上下同时乘以分母的共轭复数 (1 + i)，分母就会变成 1² + 1² = 2！',
    explanation:
      '复数除法通法为分子分母同乘分母的共轭复数 $1+i$，使分母化为实数 $(1-i)(1+i)=1^2+1^2=2$，与分子系数 $2$ 约分即得 $1+i$。',
    modelTag: '一数母题 · 复数除法分母实数化',
    steps: [
      '第一步：写出分母 $1-i$ 的共轭复数 $1+i$，分子分母同乘 $1+i$：$\\frac{2(1+i)}{(1-i)(1+i)}$。',
      '第二步：套用共轭相乘二级结论 $(a-bi)(a+bi)=a^2+b^2$，得母为 $1^2+1^2=2$。',
      '第三步：分子分母约去公因数 $2$，得 $1+i$，选 B。',
    ],
    pitfalls:
      '选项 A 上下乘错成了 $1-i$；选项 C 忘记把分母化出来的 $2$ 约掉；选项 D 把 $(1-i)(1+i)$ 错算成 $1-1=0$ 或符号写反。切记共轭相乘是平方和而非平方差。',
    takeaway: '分母见 $a+bi$ 上下乘 $a-bi$，分母秒变 $a^2+b^2$。',
  },

  // math-03 平面向量（历史 4 题）
  {
    id: 'math-q09',
    subjectId: 'math',
    chapterId: 'math-03',
    topic: '向量坐标加法',
    difficulty: 1,
    prompt: '已知平面向量 a = (2, 1)，b = (-1, 3)，则向量 a + b 的坐标是？',
    options: ['(1, 4)', '(3, -2)', '(-2, 3)', '(1, 2)'],
    correctIndex: 0,
    metaphorHint: '向量坐标相加就像算两笔账：横坐标加横坐标，纵坐标加纵坐标，各找各妈！',
    explanation:
      '平面向量坐标加减法遵循对应分量分别运算的原则：$\\vec{a}+\\vec{b}=(x_1+x_2,\\,y_1+y_2)=(2-1,\\,1+3)=(1,4)$，结果仍为向量坐标。',
    modelTag: '一数母题 · 向量坐标线性运算',
    steps: [
      '第一步：对应提取横坐标 $x_1=2, x_2=-1$ 与纵坐标 $y_1=1, y_2=3$。',
      '第二步：横加横得 $2+(-1)=1$，纵加纵得 $1+3=4$。',
      '第三步：写出向量坐标结果 $(1,4)$，选 A。',
    ],
    pitfalls:
      '选项 B 算成了减法 $\\vec{a}-\\vec{b}=(3,-2)$；选项 C 错把对应坐标相乘了；选项 D 纵坐标错算成 $3-1=2$。加法运算尤其要看清负号。',
    takeaway: '向量加减各找各分量：横对横加减，纵对纵加减。',
  },
  {
    id: 'math-q10',
    subjectId: 'math',
    chapterId: 'math-03',
    topic: '向量数量积（点乘）',
    difficulty: 1,
    prompt: '已知向量 a = (2, -1)，b = (3, 4)，则它们的数量积 a · b 等于？',
    options: ['(6, -4)', '2', '10', '-2'],
    correctIndex: 1,
    metaphorHint: '点乘结果是一个普通数字（不是坐标）！横乘横 + 纵乘纵，加起来完事！',
    explanation:
      '向量的数量积坐标公式为 $\\vec{a}\\cdot\\vec{b}=x_1x_2+y_1y_2$，结果是一个实数标量而非向量。代入坐标得 $2\\times 3+(-1)\\times 4=6-4=2$。',
    modelTag: '一数母题 · 向量数量积坐标运算',
    steps: [
      '第一步：套用坐标点乘公式 $\\vec{a}\\cdot\\vec{b}=x_1x_2+y_1y_2$。',
      '第二步：代入 $x_1=2,y_1=-1,x_2=3,y_2=4$，得 $2\\times 3+(-1)\\times 4=6-4$。',
      '第三步：计算最终标量结果为 $2$，对应选项 B。',
    ],
    pitfalls:
      '选项 A 把点乘写成了坐标形式，混淆了向量与标量的本质区别；选项 C 漏掉 $-1$ 的负号算成 $6+4=10$；选项 D 减反了顺序得 $-2$。',
    takeaway: '数量积得数是实数，横乘横加纵乘纵，负号必须带括号。',
  },
  {
    id: 'math-q11',
    subjectId: 'math',
    chapterId: 'math-03',
    topic: '向量垂直条件',
    difficulty: 2,
    prompt: '已知向量 a = (2, x)，b = (3, -6)，若 a ⊥ b（两向量垂直），则 x 等于？',
    options: ['1', '-1', '4', '-4'],
    correctIndex: 0,
    metaphorHint: '两个向量垂直（夹角90°），它们的点乘一定等于 0！列个小学方程就能解出 x！',
    explanation:
      '两非零向量垂直的充要条件是数量积为零，即 $\\vec{a}\\perp\\vec{b}\\Leftrightarrow x_1x_2+y_1y_2=0$。代入坐标列方程 $2\\times 3+x(-6)=0$，解得 $x=1$。',
    modelTag: '一数母题 · 向量垂直求参数',
    steps: [
      '第一步：翻译几何条件 $\\vec{a}\\perp\\vec{b}$ 为代数方程 $\\vec{a}\\cdot\\vec{b}=0$。',
      '第二步：用坐标公式展开：$2\\times 3 + x\\times(-6)=0$，化简得 $6-6x=0$。',
      '第三步：移项求解得 $x=1$，选 A。',
    ],
    pitfalls:
      '选项 B 移项符号算错；选项 C、D 把垂直公式与平行公式 $x_1y_2=x_2y_1$ 搞混（用平行算出 $x=-4$）。牢记垂直看点乘、平行看交叉。',
    takeaway: '见垂直立刻写 $\\vec{a}\\cdot\\vec{b}=0$，一秒把几何翻成一元一次方程。',
  },
  {
    id: 'math-q12',
    subjectId: 'math',
    chapterId: 'math-03',
    topic: '向量平行条件',
    difficulty: 2,
    prompt: '已知向量 a = (2, 3)，b = (4, y)，若 a ∥ b（两向量平行），则 y 等于？',
    options: ['5', '6', '-6', '8/3'],
    correctIndex: 1,
    metaphorHint: '向量平行就是成倍数放大或缩小！2 变成 4 乘了 2 倍，那 3 也要乘 2 倍；或者交叉相乘相等！',
    explanation:
      '两向量平行（共线）的坐标充要条件是交叉相乘相等：$x_1y_2-x_2y_1=0$。代入得 $2y=3\\times 4=12$，解得 $y=6$（也可直接看横坐标扩大 $2$ 倍，纵坐标同步扩大 $2$ 倍）。',
    modelTag: '一数母题 · 向量共线平行求参数',
    steps: [
      '第一步：翻译平行条件 $\\vec{a}\\parallel\\vec{b}$ 为 $x_1y_2=x_2y_1$。',
      '第二步：代入坐标得 $2y = 4\\times 3 = 12$。',
      '第三步：解得 $y=6$，代回检验 $\\vec{b}=(4,6)=2\\vec{a}$ 确实平行，选 B。',
    ],
    pitfalls:
      '选项 C 符号错；选项 D 错套了垂直公式 $2\\times 4+3y=0$（还得错了正负）；选项 A 误以为横纵各加 $2$。平行是等比例伸缩而非加减平移。',
    takeaway: '向量平行交叉等（$x_1y_2=x_2y_1$），或直接看坐标同比例缩放。',
  },

  // math-04 三角函数（历史 4 题）
  {
    id: 'math-q13',
    subjectId: 'math',
    chapterId: 'math-04',
    topic: '特殊角三角函数值',
    difficulty: 1,
    prompt: 'sin 30° + cos 60° 的值等于？',
    options: ['1/2', '1', '√3', '√2'],
    correctIndex: 1,
    metaphorHint: 'sin 30° 和 cos 60° 是对双胞胎，俩人都等于一半（1/2）！半个加半个等于几？',
    explanation:
      '由特殊角三角函数值表及互余关系 $\\sin 30^\\circ=\\cos(90^\\circ-30^\\circ)=\\cos 60^\\circ=\\frac{1}{2}$，两者相加得 $\\frac{1}{2}+\\frac{1}{2}=1$。',
    modelTag: '一数母题 · 特殊角与互余三角函数值',
    steps: [
      '第一步：回忆 $30^\\circ,45^\\circ,60^\\circ$ 特殊角值：$\\sin 30^\\circ=\\frac{1}{2}$，$\\cos 60^\\circ=\\frac{1}{2}$。',
      '第二步：直接代入相加：$\\frac{1}{2}+\\frac{1}{2}=1$，选 B。',
    ],
    pitfalls:
      '选项 C 把两个值都错记成了 $\\frac{\\sqrt{3}}{2}$ 导致和为 $\\sqrt{3}$；选项 A 只写了一个函数值；选项 D 错套了 $45^\\circ$ 的 $\\frac{\\sqrt{2}}{2}$。',
    takeaway: '正弦增、余弦减，互余两角正余等：$\\sin 30^\\circ=\\cos 60^\\circ=\\frac{1}{2}$。',
  },
  {
    id: 'math-q14',
    subjectId: 'math',
    chapterId: 'math-04',
    topic: '正弦函数最小正周期',
    difficulty: 1,
    prompt: '函数 f(x) = sin(2x + π/3) 的最小正周期 T 是？',
    options: ['2π', 'π', 'π/2', '4π'],
    correctIndex: 1,
    metaphorHint: '后面加的 π/3 只是左右平移，根本不影响周期！只看 x 前面的系数 ω = 2，用 2π 除以它！',
    explanation:
      '正弦型函数 $y=A\\sin(\\omega x+\\varphi)$ 的最小正周期公式为 $T=\\frac{2\\pi}{|\\omega|}$，初相 $\\varphi=\\frac{\\pi}{3}$ 只决定左右平移不改变周期。本题 $\\omega=2$，故 $T=\\frac{2\\pi}{2}=\\pi$。',
    modelTag: '一数母题 · 三角函数周期公式',
    steps: [
      '第一步：对照标准型 $y=A\\sin(\\omega x+\\varphi)$，识别出 $x$ 的系数 $\\omega=2$。',
      '第二步：代入正弦最小正周期公式 $T=\\frac{2\\pi}{|\\omega|}=\\frac{2\\pi}{2}=\\pi$，选 B。',
    ],
    pitfalls:
      '选项 A 忘记除以 $\\omega=2$；选项 C 错把正弦周期公式记成正切的 $\\frac{\\pi}{|\\omega|}$；选项 D 把除法错算成了乘法 $2\\pi\\times 2$。',
    takeaway: '正余弦周期 $T=\\frac{2\\pi}{|\\omega|}$，正切 $T=\\frac{\\pi}{|\\omega|}$，初相平移不改周期。',
  },
  {
    id: 'math-q15',
    subjectId: 'math',
    chapterId: 'math-04',
    topic: '同角三角函数关系',
    difficulty: 2,
    prompt: '已知 α 是第一象限角，且 sin α = 3/5，则 cos α 等于？',
    options: ['4/5', '-4/5', '2/5', '3/4'],
    correctIndex: 0,
    metaphorHint: 'sin²α + cos²α = 1，又见到老朋友“勾3股4弦5”啦！第一象限全都为正！',
    explanation:
      '利用同角基本关系 $\\sin^2\\alpha+\\cos^2\\alpha=1$ 得 $\\cos^2\\alpha=1-\\frac{9}{25}=\\frac{16}{25}$；再由 $\\alpha$ 为第一象限角知 $\\cos\\alpha>0$，从而 $\\cos\\alpha=\\frac{4}{5}$。',
    modelTag: '一数母题 · 同角知一求二与象限定号',
    steps: [
      '第一步：代入平方关系 $\\cos^2\\alpha=1-\\sin^2\\alpha=1-\\left(\\frac{3}{5}\\right)^2=\\frac{16}{25}$。',
      '第二步：开方得 $\\cos\\alpha=\\pm\\frac{4}{5}$。',
      '第三步：由“$\\alpha$ 在第一象限”确定 $\\cos\\alpha>0$，取正值得 $\\frac{4}{5}$，选 A。',
    ],
    pitfalls:
      '选项 B 选错符号（若改为第二象限角才取 $-\\frac{4}{5}$）；选项 C 忘记平方直接用 $1-\\frac{3}{5}$；选项 D 算成了 $\\tan\\alpha=\\frac{3}{4}$。',
    takeaway: '知正弦求余弦，先用平方和算数值，再凭象限稳稳定正负。',
  },
  {
    id: 'math-q16',
    subjectId: 'math',
    chapterId: 'math-04',
    topic: '正弦定理边角互换',
    difficulty: 2,
    prompt: '在 △ABC 中，已知 a = 2，sin A = 1/2，sin B = √3 / 2，则边 b 等于？',
    options: ['2', '2√3', '√3', '4'],
    correctIndex: 1,
    metaphorHint: '正弦定理就是“边除以对角的正弦都相等”：a / sinA = b / sinB，直接交叉相乘！',
    explanation:
      '由正弦定理 $\\frac{a}{\\sin A}=\\frac{b}{\\sin B}$，代入已知三量 $\\frac{2}{1/2}=\\frac{b}{\\sqrt{3}/2}$，先得外接圆直径 $2R=4$，故 $b=4\\times\\frac{\\sqrt{3}}{2}=2\\sqrt{3}$。',
    modelTag: '一数母题 · 正弦定理知三求一',
    steps: [
      '第一步：写出正弦定理核心等式 $\\frac{a}{\\sin A}=\\frac{b}{\\sin B}$。',
      '第二步：先算比值 $\\frac{a}{\\sin A}=\\frac{2}{1/2}=4$。',
      '第三步：计算 $b=4\\sin B=4\\times\\frac{\\sqrt{3}}{2}=2\\sqrt{3}$，选 B。',
    ],
    pitfalls:
      '选项 C 算 $\\frac{2}{1/2}$ 时误算成 $2\\times\\frac{1}{2}=1$；选项 D 忘记乘 $\\sin B$ 直接答了 $2R=4$；选项 A 漏掉了 $\\sqrt{3}$。',
    takeaway: '看见两角和一对边，立刻请出正弦定理 $\\frac{a}{\\sin A}=\\frac{b}{\\sin B}$。',
  },

  // math-05 圆锥曲线基础（历史 3 题）
  {
    id: 'math-q17',
    subjectId: 'math',
    chapterId: 'math-05',
    topic: '椭圆焦距与 a,b,c 关系',
    difficulty: 2,
    prompt: '椭圆 x²/25 + y²/16 = 1 的半焦距 c 等于？',
    options: ['9', '3', '√41', '5'],
    correctIndex: 1,
    metaphorHint: '椭圆里大哥永远是 a！a² = b² + c²，所以 c² = 大分母 减 小分母！',
    explanation:
      '椭圆标准方程中较大的分母为 $a^2=25$，较小的分母为 $b^2=16$，由椭圆基本关系 $c^2=a^2-b^2=25-16=9$，开方得半焦距 $c=3$。',
    modelTag: '一数母题 · 椭圆基本量 a,b,c 计算',
    steps: [
      '第一步：对比两分母大小，$25>16$，故 $a^2=25$、$b^2=16$（焦点在 $x$ 轴上）。',
      '第二步：用椭圆减法关系 $c^2=a^2-b^2=25-16=9$。',
      '第三步：开方得半焦距 $c=3$（若题问“焦距”则是 $2c=6$），选 B。',
    ],
    pitfalls:
      '选项 A 算出 $c^2=9$ 后忘记开根号；选项 C 把椭圆公式与双曲线搞混，错算成 $\\sqrt{25+16}=\\sqrt{41}$；选项 D 错把长半轴 $a=5$ 当成半焦距 $c$。',
    takeaway: '椭圆老大是 $a$，$c^2=\\text{大分母}-\\text{小分母}$，看清问半焦距还是焦距。',
  },
  {
    id: 'math-q18',
    subjectId: 'math',
    chapterId: 'math-05',
    topic: '双曲线渐近线与离心率',
    difficulty: 2,
    prompt: '双曲线 x²/9 - y²/16 = 1 的离心率 e = c / a 等于？',
    options: ['5/3', '5/4', '3/5', '4/3'],
    correctIndex: 0,
    metaphorHint: '双曲线和椭圆相反：双曲线里 c 才是大哥，c² = a² + b²！算完 c 除以 a 就得离心率！',
    explanation:
      '双曲线中正项下的分母为 $a^2=9\\Rightarrow a=3$，负项下的分母为 $b^2=16$，由 $c^2=a^2+b^2=25\\Rightarrow c=5$，因此离心率 $e=\\frac{c}{a}=\\frac{5}{3}$。',
    modelTag: '一数母题 · 双曲线离心率计算',
    steps: [
      '第一步：锁定双曲线正号项分母得 $a^2=9\\Rightarrow a=3$，负号项分母得 $b^2=16$。',
      '第二步：用双曲线加法关系 $c^2=a^2+b^2=9+16=25\\Rightarrow c=5$。',
      '第三步：代入离心率公式 $e=\\frac{c}{a}=\\frac{5}{3}$，检验 $e>1$ 合理，选 A。',
    ],
    pitfalls:
      '选项 B 误除以 $b=4$ 算成 $\\frac{c}{b}$；选项 C 把分子分母写反（双曲线离心率必大于 $1$，直接排除）；选项 D 错算成了渐近线斜率 $\\frac{b}{a}=\\frac{4}{3}$。',
    takeaway: '双曲线看正项定 $a^2$，$c^2=a^2+b^2$，离心率 $e=\\frac{c}{a}$ 必大于 $1$。',
  },
  {
    id: 'math-q19',
    subjectId: 'math',
    chapterId: 'math-05',
    topic: '抛物线焦点坐标',
    difficulty: 2,
    prompt: '抛物线 y² = 8x 的焦点坐标是？',
    options: ['(4, 0)', '(2, 0)', '(0, 2)', '(8, 0)'],
    correctIndex: 1,
    metaphorHint: '记住抛物线焦点口诀：“一次项系数除以 4”！这里一次项是 8x，焦点就在 x 轴上！',
    explanation:
      '对照标准方程 $y^2=2px$，有 $2p=8\\Rightarrow \\frac{p}{2}=2$；因一次项为 $x$ 且系数为正，故焦点落在 $x$ 轴正半轴，坐标为 $(2,0)$。',
    modelTag: '一数母题 · 抛物线标准型求焦点',
    steps: [
      '第一步：确认为标准形式 $y^2=8x$，识别出一次项为 $8x$（故焦点在 $x$ 轴上）。',
      '第二步：一次项系数除以 $4$ 得焦点非零坐标：$\\frac{p}{2}=\\frac{8}{4}=2$。',
      '第三步：写出焦点坐标 $(2,0)$，选 B。',
    ],
    pitfalls:
      '选项 A 只除以 $2$ 算出了 $p=4$ 而非 $\\frac{p}{2}=2$；选项 C 把焦点放错了轴（那是 $x^2=8y$ 的焦点）；选项 D 直接照抄了系数 $8$。',
    takeaway: '抛物线化标准型后，一次项系数除以 $4$，谁是一次焦点就在谁轴上。',
  },

  // math-06 立体几何基础（历史 3 题）
  {
    id: 'math-q20',
    subjectId: 'math',
    chapterId: 'math-06',
    topic: '球的表面积与体积',
    difficulty: 1,
    prompt: '已知一个球的半径 R = 3，则该球的表面积 S 等于？',
    options: ['12π', '36π', '18π', '27π'],
    correctIndex: 1,
    metaphorHint: '球的表面积刚好等于 4 个大圆的面积：S = 4πR²！代入 R = 3 算一算！',
    explanation:
      '球的表面积公式为 $S=4\\pi R^2$。将半径 $R=3$ 代入得 $S=4\\pi\\times 3^2=4\\pi\\times 9=36\\pi$（注意与球体积公式 $V=\\frac{4}{3}\\pi R^3$ 区分）。',
    modelTag: '一数母题 · 球体表面积公式',
    steps: [
      '第一步：写出球的表面积公式 $S=4\\pi R^2$。',
      '第二步：代入 $R=3$，计算 $4\\pi\\times 3^2=36\\pi$，对应选项 B。',
    ],
    pitfalls:
      '选项 A 忘记平方算成 $4\\pi\\times 3=12\\pi$；选项 C 错套成半球面 $2\\pi R^2$；选项 D 错算成了 $3^3\\pi$。巧记：球体积对 $R$ 求导恰好是球表面积！',
    takeaway: '球表面积 $4\\pi R^2$，球体积 $\\frac{4}{3}\\pi R^3$，体积求导即面积。',
  },
  {
    id: 'math-q21',
    subjectId: 'math',
    chapterId: 'math-06',
    topic: '圆锥体积公式',
    difficulty: 1,
    prompt: '一个圆锥的底面半径为 2，高为 3，则它的体积 V 等于？',
    options: ['12π', '4π', '6π', '2π'],
    correctIndex: 1,
    metaphorHint: '所有带尖顶的“锥体”，体积都等于同底等高柱体的三分之一：V = (1/3)Sh！',
    explanation:
      '圆锥底面积 $S=\\pi r^2=\\pi\\times 2^2=4\\pi$，套用锥体体积公式 $V=\\frac{1}{3}Sh=\\frac{1}{3}\\times 4\\pi\\times 3=4\\pi$。',
    modelTag: '一数母题 · 圆锥体积计算',
    steps: [
      '第一步：先算圆形底面积 $S=\\pi r^2=\\pi\\times 2^2=4\\pi$。',
      '第二步：代入锥体体积公式 $V=\\frac{1}{3}Sh=\\frac{1}{3}\\times 4\\pi\\times 3=4\\pi$，选 B。',
    ],
    pitfalls:
      '选项 A 忘记乘锥体系数 $\\frac{1}{3}$，算成了同底等高圆柱的体积 $12\\pi$；选项 C 错把底面积算成了 $2\\pi r$ 或误乘 $\\frac{1}{2}$；选项 D 漏了半径平方。',
    takeaway: '见“锥”必乘 $\\frac{1}{3}$，底面积用 $\\pi r^2$ 莫和周长 $2\\pi r$ 混淆。',
  },
  {
    id: 'math-q22',
    subjectId: 'math',
    chapterId: 'math-06',
    topic: '线面垂直判定定理',
    difficulty: 2,
    prompt: '要证明直线 l 垂直于平面 α，只需要证明 l 垂直于平面 α 内的？',
    options: ['任意一条直线', '两条平行直线', '两条相交直线', '一条射线'],
    correctIndex: 2,
    metaphorHint: '想象把旗杆立在地上不倒：只靠一条线稳不住，两条平行线也稳不住，必须“两条交叉的线”才能稳稳固定住平面！',
    explanation:
      '线面垂直判定定理明确规定：若一条直线垂直于一个平面内的两条相交直线，则该直线垂直于此平面。这是大题证明线面垂直最核心的依据。',
    modelTag: '一数母题 · 线面垂直判定定理',
    steps: [
      '第一步：回顾定理三要素——直线 $a,b\\subset\\alpha$，$a\\cap b=O$（相交），且 $l\\perp a, l\\perp b$。',
      '第二步：逐项排查，只有“两条相交直线”才能唯一确定平面方向，选 C。',
    ],
    pitfalls:
      '选项 A 的“任意一条”实指“所有直线”（那是线面垂直的定义，操作上无法逐条验证，且常被误解为“随便挑一条”）；选项 B 两条平行线不能锁死直线倾斜方向，如斜旗杆可同时垂直于地面一族平行线。',
    takeaway: '证线面垂直必找平面内两条“相交”直线，少写“相交”大题必扣分。',
  },

  // math-07 数列（历史 3 题）
  {
    id: 'math-q23',
    subjectId: 'math',
    chapterId: 'math-07',
    topic: '等差数列通项公式',
    difficulty: 1,
    prompt: '等差数列 {aₙ} 中，首项 a₁ = 2，公差 d = 3，则第 5 项 a₅ 等于？',
    options: ['11', '14', '17', '15'],
    correctIndex: 1,
    metaphorHint: '从第 1 级台阶走到第 5 级，只需要跨 4 步！每步加 3，一共加 4 个 3！',
    explanation:
      '由等差数列通项公式 $a_n=a_1+(n-1)d$，代入 $a_1=2,d=3,n=5$，得 $a_5=2+(5-1)\\times 3=2+12=14$。',
    modelTag: '一数母题 · 等差数列通项公式',
    steps: [
      '第一步：写出等差通项 $a_n=a_1+(n-1)d$。',
      '第二步：代入 $n=5,a_1=2,d=3$，计算 $a_5=2+4\\times 3=14$，选 B。',
    ],
    pitfalls:
      '选项 C 错把 $n-1$ 算成了 $n$，求成了 $2+5\\times 3=17$（那是 $a_6$）；选项 A 少加了一个公差算出的是 $a_4=11$；选项 D 错把首项与公差互换了。',
    takeaway: '从 $a_m$ 到 $a_n$ 跨 $(n-m)$ 个公差，即 $a_n=a_m+(n-m)d$。',
  },
  {
    id: 'math-q24',
    subjectId: 'math',
    chapterId: 'math-07',
    topic: '等差数列前 n 项和',
    difficulty: 2,
    prompt: '等差数列 {aₙ} 中，已知 a₁ = 1，a₁₀ = 19，则前 10 项的和 S₁₀ 等于？',
    options: ['95', '100', '110', '200'],
    correctIndex: 1,
    metaphorHint: '高斯小学生就会的公式：（首项 + 末项）× 项数 ÷ 2，就像算梯形面积！',
    explanation:
      '已知等差数列首项与末项时，直接套用等差前 $n$ 项和公式 $S_n=\\frac{n(a_1+a_n)}{2}$，得 $S_{10}=\\frac{10\\times(1+19)}{2}=100$。',
    modelTag: '一数母题 · 等差求和首尾配对法',
    steps: [
      '第一步：识别已知条件为首项 $a_1=1$、末项 $a_{10}=19$ 与项数 $n=10$。',
      '第二步：代入公式 $S_{10}=\\frac{10\\times(1+19)}{2}=5\\times 20=100$，选 B。',
    ],
    pitfalls:
      '选项 D 忘记除以 $2$ 算成了 $200$；选项 A 漏掉了首项 $1$ 算成 $19\\times 5=95$；选项 C 错把项数当成了 $11$。',
    takeaway: '等差求和像梯形：首项加末项，乘项数再除二，千万别忘除以二。',
  },
  {
    id: 'math-q25',
    subjectId: 'math',
    chapterId: 'math-07',
    topic: '等比数列通项公式',
    difficulty: 2,
    prompt: '等比数列 {aₙ} 中，首项 a₁ = 3，公比 q = 2，则第 4 项 a₄ 等于？',
    options: ['12', '24', '48', '18'],
    correctIndex: 1,
    metaphorHint: '等比数列每跨一步就乘一次公比 q：3 → 6 → 12 → ？掰手指都能数出来！',
    explanation:
      '由等比数列通项公式 $a_n=a_1 q^{n-1}$，代入 $a_1=3,q=2,n=4$，得 $a_4=3\\times 2^{4-1}=3\\times 8=24$。',
    modelTag: '一数母题 · 等比数列通项公式',
    steps: [
      '第一步：写出等比通项 $a_n=a_1 q^{n-1}$。',
      '第二步：代入 $a_1=3,q=2,n=4$，得 $a_4=3\\times 2^3=3\\times 8=24$，选 B。',
    ],
    pitfalls:
      '选项 C 指数多算了一次，算成了 $3\\times 2^4=48$（这是 $a_5$）；选项 A 少乘了一次公比算出 $a_3=12$；选项 D 错把 $2^3$ 算成了 $2\\times 3=6$。',
    takeaway: '等比通项 $a_n=a_1 q^{n-1}$，指数永远比项数小 $1$。',
  },

  // math-08 函数与导数基础（历史 3 题）
  {
    id: 'math-q26',
    subjectId: 'math',
    chapterId: 'math-08',
    topic: '函数定义域三大铁律',
    difficulty: 1,
    prompt: '函数 f(x) = √(x - 2) 的定义域是？',
    options: ['x > 2', 'x ≥ 2', 'x ≠ 2', 'x ≤ 2'],
    correctIndex: 1,
    metaphorHint: '实数世界里，偶次根号肚子里的东西不能是负数（可以是 0），所以要 ≥ 0！',
    explanation:
      '在实数范围内，偶次根式的被开方数必须非负（大于或等于 $0$）。由 $x-2\\ge 0$ 解得 $x\\ge 2$，即定义域为 $[2,+\\infty)$。',
    modelTag: '一数母题 · 具体函数定义域求解',
    steps: [
      '第一步：检查表达式限制条件——仅含二次根号，要求被开方数非负，即 $x-2\\ge 0$。',
      '第二步：解不等式得 $x\\ge 2$，注意 $x=2$ 时 $f(2)=\\sqrt{0}=0$ 有意义，选 B。',
    ],
    pitfalls:
      '选项 A 错把根号当成了对数或分母中的根号，漏掉了等号（只有 $\\frac{1}{\\sqrt{x-2}}$ 才要求 $x>2$）；选项 C 是分母限制；选项 D 不等号方向写反。',
    takeaway: '分母非零、偶根非负、对数真数严大于零，端点能否取等看清楚。',
  },
  {
    id: 'math-q27',
    subjectId: 'math',
    chapterId: 'math-08',
    topic: '常见函数求导公式',
    difficulty: 2,
    prompt: '函数 f(x) = x³ + 2x 的导函数 f\'(x) 等于？',
    options: ['3x² + 2', 'x² + 2', '3x² + 2x', '3x + 2'],
    correctIndex: 0,
    metaphorHint: '幂函数求导就像把头顶的指数搬下来当系数，自己头顶再减 1！',
    explanation:
      '由幂函数求导公式 $(x^n)\'=nx^{n-1}$ 与和差求导法则，分别求导得 $(x^3)\'=3x^2$、$(2x)\'=2$，相加即得 $f\'(x)=3x^2+2$。',
    modelTag: '一数母题 · 多项式函数基本求导',
    steps: [
      '第一步：对第一项用 $(x^n)\'=nx^{n-1}$：$(x^3)\'=3x^{3-1}=3x^2$。',
      '第二步：对第二项一次函数求导：$(2x)\'=2$。',
      '第三步：两项相加得 $f\'(x)=3x^2+2$，选 A。',
    ],
    pitfalls:
      '选项 B 忘记把原指数 $3$ 拿下来当系数；选项 C 忘记对 $2x$ 求导；选项 D 把 $x^3$ 的指数连减了两次变成 $3x$。',
    takeaway: '幂函数求导“指数落地作系数，头顶次数再减一”，常数导数为零。',
  },
  {
    id: 'math-q28',
    subjectId: 'math',
    chapterId: 'math-08',
    topic: '函数奇偶性判断',
    difficulty: 3,
    prompt: '下列四个函数中，在 R 上既是偶函数又在 (0, +∞) 上单调递增的是？',
    options: ['y = x³', 'y = x²', 'y = -x²', 'y = 2ˣ'],
    correctIndex: 1,
    metaphorHint: '偶函数图像关于 y 轴左右对称（像碗或像山），还要在右边往上爬，那就是开口朝上的碗！',
    explanation:
      '偶函数需满足定义域关于原点对称且 $f(-x)=f(x)$。$y=x^2$ 满足 $(-x)^2=x^2$ 为偶函数，且抛物线开口向上，在 $(0,+\\infty)$ 上单调递增。',
    modelTag: '一数母题 · 基本初等函数奇偶与单调综合',
    steps: [
      '第一步：先用“偶函数”条件筛选——$y=x^3$ 是奇函数，排除 A；$y=2^x$ 非奇非偶，排除 D。',
      '第二步：在剩余偶函数 $y=x^2$ 与 $y=-x^2$ 中检验 $(0,+\\infty)$ 单调性。',
      '第三步：$y=x^2$ 在 $(0,+\\infty)$ 递增，$y=-x^2$ 递减，故锁定 B。',
    ],
    pitfalls:
      '选项 A 虽在 $(0,+\\infty)$ 递增但是奇函数；选项 C 虽是偶函数但在 $(0,+\\infty)$ 递减；选项 D 在 $\\mathbb{R}$ 上递增但既非奇函数也非偶函数。',
    takeaway: '双条件筛选先排奇偶再看单调，两步排除法比逐个推更快更稳。',
  },

  // math-13 概率与统计（历史 2 题）
  {
    id: 'math-q29',
    subjectId: 'math',
    chapterId: 'math-13',
    topic: '古典概型基础',
    difficulty: 1,
    prompt: '抛掷一枚质地均匀的六面骰子一次，朝上一面的点数是偶数的概率为？',
    options: ['1/6', '1/3', '1/2', '2/3'],
    correctIndex: 2,
    metaphorHint: '一共 6 种等可能结果（1~6），数数里面有几个偶数（2, 4, 6），一除就完事！',
    explanation:
      '质地均匀的六面骰子样本空间共有 $6$ 个等可能基本事件 $\\{1,2,3,4,5,6\\}$，点数为偶数的事件包含 $\\{2,4,6\\}$ 共 $3$ 个基本事件，由古典概型公式得 $P=\\frac{3}{6}=\\frac{1}{2}$。',
    modelTag: '一数母题 · 古典概型基本计数',
    steps: [
      '第一步：写出全部等可能样本点 $\\Omega=\\{1,2,3,4,5,6\\}$，总数 $n(\\Omega)=6$。',
      '第二步：列出事件“点数为偶数”的样本点 $A=\\{2,4,6\\}$，个数 $n(A)=3$。',
      '第三步：计算古典概率 $P(A)=\\frac{3}{6}=\\frac{1}{2}$，选 C。',
    ],
    pitfalls:
      '选项 A 算成了单个指定点数的概率；选项 B 漏数了一个偶数；选项 D 多算了一个数。古典概型最关键的前提是确认每个样本点“等可能”。',
    takeaway: '古典概型两步走：列清等可能总数，再数目标事件个数作比。',
  },
  {
    id: 'math-q30',
    subjectId: 'math',
    chapterId: 'math-13',
    topic: '中位数与平均数',
    difficulty: 2,
    prompt: '一组数据 2, 8, 4, 10, 6 的中位数是？',
    options: ['4', '6', '8', '5'],
    correctIndex: 1,
    metaphorHint: '找中位数千万别直接取原数组中间那个！必须先按从小到大排队，再揪出正中间的数！',
    explanation:
      '求中位数必须先将数据按从小到大顺序排列：$2,4,6,8,10$。数据个数 $n=5$ 为奇数，正中间第 $\\frac{5+1}{2}=3$ 个数即为中位数 $6$。',
    modelTag: '一数母题 · 样本中位数计算',
    steps: [
      '第一步：将原始乱序数据按升序重新排队：$2,\\; 4,\\; 6,\\; 8,\\; 10$。',
      '第二步：数清数据个数 $n=5$（奇数），定位第 $\\frac{5+1}{2}=3$ 个位置。',
      '第三步：读出第 $3$ 个数为 $6$，对应选项 B。',
    ],
    pitfalls:
      '选项 A 是没排序直接取原序列正中间的第 $3$ 个数 $4$，这是中位数头号陷阱！若数据个数为偶数（如 $6$ 个），则必须取中间两个数的平均值。',
    takeaway: '求中位数第一步必排序：奇数取正中，偶数取中间两数平均。',
  },

  // ==========================================================================
  // 全 23 讲补全与进阶母题（math-q31 ~ math-q107，0 空壳，每讲 >= 4 题）
  // ==========================================================================

  // math-00 总览·新高考二卷数学零基础及格冲刺指南（4题）
  {
    id: 'math-q31',
    subjectId: 'math',
    chapterId: 'math-00',
    topic: '新高考二卷“8+3+3+5”分值结构',
    difficulty: 1,
    prompt: '2024 年起新高考 II 卷实行“8+3+3+5”新试卷结构（满分 150 分），其中单选、多选、填空、解答四部分的分值依次为？',
    options: [
      '40 分、18 分、15 分、77 分',
      '40 分、20 分、20 分、70 分',
      '60 分、0 分、20 分、70 分',
      '40 分、15 分、15 分、80 分',
    ],
    correctIndex: 0,
    metaphorHint: '单选 8×5=40，多选变成 3×6=18，填空变成 3×5=15，剩下的 77 分全给 5 道大题！',
    explanation:
      '新高考“8+3+3+5”结构中：单选 $8\\times 5=40$ 分，多选 $3\\times 6=18$ 分，填空 $3\\times 5=15$ 分，解答题 $5$ 道分值为 $13+15+15+17+17=77$ 分，总计 $40+18+15+77=150$ 分。',
    modelTag: '一数策略 · 新高考试卷结构与分值分布',
    steps: [
      '第一步：计算选择题总分——单选 $8\\times 5=40$ 分，多选 $3\\times 6=18$ 分。',
      '第二步：计算非选择题总分——填空 $3\\times 5=15$ 分，解答题 $13+15+15+17+17=77$ 分。',
      '第三步：验算总分 $40+18+15+77=150$ 分，锁定选项 A。',
    ],
    pitfalls:
      '选项 B 是 2023 年及以前“8+4+4+6”旧结构（4 道多选×5=20、4 道填空×5=20、6 道大题=70）；选项 C 是更早的老全国卷 12 单选结构；备考必须按最新分值规划时间。',
    takeaway: '新结构单选 $40$、多选 $18$、填空 $15$、大题 $77$，前 $3$ 道大题就占 $43$ 分。',
  },
  {
    id: 'math-q32',
    subjectId: 'math',
    chapterId: 'math-00',
    topic: '多选题部分分得分规则',
    difficulty: 1,
    prompt: '新高考数学多选题每题 6 分。若某道多选题的标准答案共有 3 个选项（如 ACD），某考生只选了其中 2 个正确选项（如 AC）且未选错项，可获得几分？',
    options: ['0 分', '2 分', '4 分', '6 分'],
    correctIndex: 2,
    metaphorHint: '3 个正确选项平分 6 分，每个正确选项值 2 分！只要不混进错的，对几个给几份！',
    explanation:
      '按新高考“6 分多选”评分细则：正确答案有 $3$ 个选项时，每个正确选项赋分 $6\\div 3=2$ 分，选对 $2$ 个且无错选得 $2\\times 2=4$ 分（若正确答案为 $2$ 个选项，选对 $1$ 个得 $3$ 分）。',
    modelTag: '一数策略 · 多选题按比例部分分规则',
    steps: [
      '第一步：确认本题无错选（只要包含任何错误选项即直接 $0$ 分）。',
      '第二步：由于标准答案有 $3$ 个正确选项，每选对 $1$ 个得 $\\frac{6}{3}=2$ 分。',
      '第三步：选对 $2$ 个正确选项，得分 $2\\times 2=4$ 分，选 C。',
    ],
    pitfalls:
      '选项 A 错以为少选也得 $0$ 分；选项 B 沿用了旧卷“只要不全一律给 $2$ 分”的过时规则；考场上对第 $3$ 个选项无把握时，果断留 $2$ 个稳拿 $4$ 分远胜冒险变 $0$ 分。',
    takeaway: '多选 $3$ 对选项每个 $2$ 分，$2$ 对选项每个 $3$ 分，有错全零、宁缺毋滥。',
  },
  {
    id: 'math-q33',
    subjectId: 'math',
    chapterId: 'math-00',
    topic: '递推与特值代换思维',
    difficulty: 1,
    prompt: '已知对任意实数 x，函数 f(x) 满足 f(x + 1) = f(x) + 2，且 f(0) = 1，则 f(3) 等于？',
    options: ['5', '7', '9', '3'],
    correctIndex: 1,
    metaphorHint: '括号里每往前走 1 步，结果就加 2！从 0 走到 3 一共走 3 步，顺着算出来就行！',
    explanation:
      '条件 $f(x+1)=f(x)+2$ 说明自变量每增加 $1$，函数值增加 $2$。依次递推得 $f(1)=3,\\; f(2)=5,\\; f(3)=7$，也可用特值函数 $f(x)=2x+1$ 一秒验证。',
    modelTag: '一数策略 · 逐步递推与特值函数法',
    steps: [
      '第一步：令 $x=0$ 得 $f(1)=f(0)+2=1+2=3$。',
      '第二步：令 $x=1$ 得 $f(2)=f(1)+2=5$；令 $x=2$ 得 $f(3)=f(2)+2=7$。',
      '第三步：特值验算——构造具体一次函数 $f(x)=2x+1$ 满足全部条件，得 $f(3)=7$，选 B。',
    ],
    pitfalls:
      '选项 A 少加了一步算成了 $f(2)=5$；选项 C 多加了一步算成了 $f(4)=9$；选项 D 误把加 $2$ 当成只加一次。遇抽象函数小题先试具体一次/二次函数往往最快。',
    takeaway: '抽象函数不发慌，逐次代入或构造特值函数 $f(x)=2x+1$ 秒检验。',
  },
  {
    id: 'math-q34',
    subjectId: 'math',
    chapterId: 'math-00',
    topic: '90分及格冲刺 ROI 取舍策略',
    difficulty: 1,
    prompt: '对于数学零基础、目标冲刺 90 分以上的考生，在 120 分钟考场上性价比最高的作答与取舍策略是？',
    options: [
      '严格按题号死磕单选第 8 题和多选第 11 题，做不出来绝不跳题',
      '先稳拿单选 1—5、填空 12、多选保底分与解答 15—17 题，压轴题主攻第 1 问',
      '开考先做解答题第 19 题压轴题，再回头做前面选择题',
      '多选题拿不准也要凭直觉选满 3 个选项去博满分',
    ],
    correctIndex: 1,
    metaphorHint: '考试就像在 120 分钟里捡金币：先捡地上成堆的容易分，绝不和最硬的压轴 Boss 死磕！',
    explanation:
      '单选 1—5（25 分）、填空 12（5 分）、多选保底（6—10 分）、解答 15—17（43 分）加上中档选填与 18、19 题第 1 问，总计可触达 100+ 分，果断战略放弃选填压轴和 19 题末问才是冲刺 90+ 的最优解。',
    modelTag: '一数策略 · 90分及格线得分路径规划',
    steps: [
      '第一步：盘点必拿基础盘——单选 1—5 题（25 分）+ 填空 12 题（5 分）+ 解答 15、16、17 题（43 分），合计已达 73 分。',
      '第二步：叠加稳健增分盘——单选 6—7 题、多选 9—10 题保守选、大题 18 与 19 题第 1 问，轻松跨过 90 分及格线。',
      '第三步：果断规避低投入产出比的选填压轴与最后压轴问，选 B。',
    ],
    pitfalls:
      '选项 A 会导致时间崩盘、把后面大题白送分全丢光；选项 C 先攻最难题极易击穿考场心态；选项 D 违背多选题“有错即零”铁律，是典型负期望赌博。',
    takeaway: '先抓前五单选与前三解答的 73 分基本盘，压轴题稳吃第一问就赢了。',
  },

  // math-01 集合（补 1 题 -> 共 5 题）
  {
    id: 'math-q35',
    subjectId: 'math',
    chapterId: 'math-01',
    topic: '一元二次不等式与数轴求交集',
    difficulty: 2,
    prompt: '已知集合 A = {-2, -1, 0, 1, 2}，B = {x | x² - x - 2 < 0}，则 A ∩ B 等于？',
    options: ['{-1, 0, 1}', '{0, 1}', '{0, 1, 2}', '{-1, 0, 1, 2}'],
    correctIndex: 1,
    metaphorHint: '先把 B 的不等式因式分解求出区间，注意严格小于号“<”是空心端点，不能踩到边界 -1 和 2！',
    explanation:
      '将 $B$ 中不等式十字相乘得 $(x-2)(x+1)<0$，解集为开区间 $(-1,2)$；再将离散集合 $A=\\{-2,-1,0,1,2\\}$ 逐个检验，落在 $(-1,2)$ 内的整数只有 $0$ 和 $1$，故 $A\\cap B=\\{0,1\\}$。',
    modelTag: '一数母题 · 二次不等式解集与离散集交集',
    steps: [
      '第一步：化简描述法集合 $B$，因式分解 $x^2-x-2=(x-2)(x+1)<0$。',
      '第二步：按“小于取中间”得 $B=\\{x\\mid -1<x<2\\}$（两根 $-1$ 和 $2$ 均为开端点不含等号）。',
      '第三步：把 $A$ 中元素代入区间检验，满足 $-1<x<2$ 的仅有 $0,1$，故 $A\\cap B=\\{0,1\\}$，选 B。',
    ],
    pitfalls:
      '选项 A、C、D 都踩进了“端点是否取等号”的高频陷阱：本题是严格小于 $0$，代入 $x=-1$ 或 $x=2$ 得 $0<0$ 不成立！零基础也可用“把 $A$ 中 5 个数直接代入不等式验算”秒防错。',
    takeaway: '一元二次不等式“小于夹中间，大于取两边”；离散求交可直接代入验端点。',
  },

  // math-02 复数（补 1 题 -> 共 5 题）
  {
    id: 'math-q36',
    subjectId: 'math',
    chapterId: 'math-02',
    topic: '复数乘法化简与虚部定义',
    difficulty: 2,
    prompt: '若复数 z = (1 + 2i)(2 - i)，则 z 的虚部为？',
    options: ['3', '3i', '4', '-3'],
    correctIndex: 0,
    metaphorHint: '两两展开算出实部和虚部，最后千万盯紧“虚部”两个字——它只是 i 前面的数字，绝对不能把 i 带上！',
    explanation:
      '展开得 $z=1\\cdot 2+1\\cdot(-i)+2i\\cdot 2+2i\\cdot(-i)=2-i+4i-2i^2=2+3i+2=4+3i$。复数 $a+bi$ 的虚部是实数系数 $b$，因此 $z$ 的虚部为 $3$。',
    modelTag: '一数母题 · 复数乘法与虚部陷阱',
    steps: [
      '第一步：多项式展开：$(1+2i)(2-i)=2-i+4i-2i^2$。',
      '第二步：代换 $i^2=-1$，合并实部与虚部：$2-2(-1)+(-1+4)i=4+3i$。',
      '第三步：读取标准型 $4+3i$ 的虚部系数为 $3$（不含 $i$），选 A。',
    ],
    pitfalls:
      '选项 B 带上了 $i$，这是新高考复数第 2 题头号“白丢 5 分”陷阱；选项 C 答成了实部 $4$；选项 D 合并 $-i+4i$ 时符号算反。',
    takeaway: '复数 $a+bi$ 的实部是 $a$、虚部是 $b$，实部虚部全都是实数不带 $i$。',
  },

  // math-03 平面向量（补 1 题 -> 共 5 题）
  {
    id: 'math-q37',
    subjectId: 'math',
    chapterId: 'math-03',
    topic: '模长平方转化法求 |a - b|',
    difficulty: 2,
    prompt: '已知向量 a, b 满足 |a| = 2，|b| = 3，且 a 与 b 的夹角为 60°，则 |a - b| 等于？',
    options: ['√7', '7', '√19', '1'],
    correctIndex: 0,
    metaphorHint: '算不了向量的差有多长，就先把模长平方！展开后和完全平方公式长得一模一样，算完别忘开根号！',
    explanation:
      '先求数量积 $\\vec{a}\\cdot\\vec{b}=|\\vec{a}||\\vec{b}|\\cos 60^\\circ=2\\times 3\\times\\frac{1}{2}=3$，再将模长平方展开得 $|\\vec{a}-\\vec{b}|^2=|\\vec{a}|^2-2\\vec{a}\\cdot\\vec{b}+|\\vec{b}|^2=4-6+9=7$，开方得 $\\sqrt{7}$。',
    modelTag: '一数母题 · 见模平方转化数量积',
    steps: [
      '第一步：先用夹角公式求数量积：$\\vec{a}\\cdot\\vec{b}=2\\times 3\\times\\cos 60^\\circ=6\\times\\frac{1}{2}=3$。',
      '第二步：对目标模长先平方：$|\\vec{a}-\\vec{b}|^2=|\\vec{a}|^2-2\\vec{a}\\cdot\\vec{b}+|\\vec{b}|^2=2^2-2\\times 3+3^2=7$。',
      '第三步：开算术平方根还原得 $|\\vec{a}-\\vec{b}|=\\sqrt{7}$，选 A。',
    ],
    pitfalls:
      '选项 B 算出平方值 $7$ 后忘记开根号；选项 C 把减号错展开成加号，算成了 $|\\vec{a}+\\vec{b}|=\\sqrt{4+6+9}=\\sqrt{19}$；选项 D 误按实数直接算成 $3-2=1$。',
    takeaway: '向量遇模长先平方：$|\\vec{a}\\pm\\vec{b}|^2=|\\vec{a}|^2\\pm 2\\vec{a}\\cdot\\vec{b}+|\\vec{b}|^2$，算完必开方。',
  },

  // math-04 三角函数（补 1 题 -> 共 5 题）
  {
    id: 'math-q38',
    subjectId: 'math',
    chapterId: 'math-04',
    topic: '三角函数图像平移变换',
    difficulty: 2,
    prompt: '将函数 y = sin 2x 的图像向右平移 π/6 个单位长度，得到的函数解析式为？',
    options: [
      'y = sin(2x - π/6)',
      'y = sin(2x - π/3)',
      'y = sin(2x + π/3)',
      'y = sin(2x + π/6)',
    ],
    correctIndex: 1,
    metaphorHint: '“左加右减”只作用在孤零零的 x 身上，x 前面的 2 必须加括号包住！',
    explanation:
      '图像左右平移遵循“左加右减只改自变量 $x$”原则：将 $y=\\sin 2x$ 中的 $x$ 替换为 $x-\\frac{\\pi}{6}$，得 $y=\\sin\\left[2\\left(x-\\frac{\\pi}{6}\\right)\\right]=\\sin\\left(2x-\\frac{\\pi}{3}\\right)$。',
    modelTag: '一数母题 · 三角函数图像左右平移',
    steps: [
      '第一步：明确“向右平移 $\\frac{\\pi}{6}$ 个单位”的操作——把解析式中的 $x$ 整体换成 $\\left(x-\\frac{\\pi}{6}\\right)$。',
      '第二步：代入原函数得 $y=\\sin\\left[2\\left(x-\\frac{\\pi}{6}\\right)\\right]$。',
      '第三步：展开括号得 $y=\\sin\\left(2x-\\frac{\\pi}{3}\\right)$，选 B。',
    ],
    pitfalls:
      '选项 A 是高考最高频错误，错在直接往 $2x$ 后面减 $\\frac{\\pi}{6}$ 而没给 $x$ 加括号；选项 C、D 把“左加右减”记反成了“右加”。',
    takeaway: '图像平移“左加右减只改 $x$”，系数 $\\omega$ 永远站在括号外面乘进来。',
  },

  // math-05 圆锥曲线基础（补 2 题 -> 共 5 题）
  {
    id: 'math-q39',
    subjectId: 'math',
    chapterId: 'math-05',
    topic: '双曲线渐近线方程',
    difficulty: 2,
    prompt: '双曲线 x²/4 - y²/9 = 1 的渐近线方程为？',
    options: ['y = ±(2/3)x', 'y = ±(3/2)x', 'y = ±(4/9)x', 'y = ±(9/4)x'],
    correctIndex: 1,
    metaphorHint: '求双曲线渐近线根本不用背谁除以谁！直接把等号右边的 1 改成 0，解出 y 就 100% 不会反！',
    explanation:
      '双曲线求渐近线的万能通法是令标准方程右边常数 $1$ 变为 $0$：由 $\\frac{x^2}{4}-\\frac{y^2}{9}=0$ 得 $\\frac{y^2}{9}=\\frac{x^2}{4}$，两边开方即得 $y=\\pm\\frac{3}{2}x$。',
    modelTag: '一数母题 · 双曲线渐近线令零速解法',
    steps: [
      '第一步：将双曲线方程右端的 $1$ 直接替换为 $0$，得 $\\frac{x^2}{4}-\\frac{y^2}{9}=0$。',
      '第二步：移项整理得 $y^2=\\frac{9}{4}x^2$。',
      '第三步：两边开方得渐近线方程 $y=\\pm\\frac{3}{2}x$，选 B。',
    ],
    pitfalls:
      '选项 A 把 $a=2,b=3$ 倒过来写成 $\\pm\\frac{a}{b}x$；选项 C、D 忘记把分母 $4,9$ 开根号。用“令右边为 $0$”通法可彻底免疫焦点在 $x$ 轴还是 $y$ 轴的混淆坑。',
    takeaway: '求渐近线把标准方程右端 $1$ 改 $0$ 直接解 $y$，横竖轴通吃零失误。',
  },
  {
    id: 'math-q40',
    subjectId: 'math',
    chapterId: 'math-05',
    topic: '抛物线定义与焦半径公式',
    difficulty: 2,
    prompt: '已知抛物线 y² = 4x 上一点 P 到焦点 F 的距离为 5，则点 P 的横坐标 x₀ 等于？',
    options: ['3', '4', '5', '6'],
    correctIndex: 1,
    metaphorHint: '抛物线有个超好用的定义：点到焦点的距离 = 点到准线的距离！把斜着的线段秒变成水平距离！',
    explanation:
      '对于抛物线 $y^2=4x$，有 $2p=4\\Rightarrow \\frac{p}{2}=1$，准线为 $x=-1$。由抛物线定义知焦半径 $|PF|=x_0+\\frac{p}{2}=x_0+1=5$，解得 $x_0=4$。',
    modelTag: '一数母题 · 抛物线焦半径转准线距离',
    steps: [
      '第一步：由 $y^2=4x=2px$ 得 $2p=4\\Rightarrow \\frac{p}{2}=1$，准线方程为 $x=-1$。',
      '第二步：用抛物线定义转化斜线段——点 $P(x_0,y_0)$ 到焦点距离等于到准线距离，即 $|PF|=x_0-(-1)=x_0+1$。',
      '第三步：令 $x_0+1=5$，解得 $x_0=4$，选 B。',
    ],
    pitfalls:
      '选项 A 错把 $\\frac{p}{2}$ 算成了 $p=2$，列成 $x_0+2=5$；选项 D 把加号写反列成 $x_0-1=5$；选项 C 直接把距离当成了横坐标。',
    takeaway: '见抛物线焦半径 $|PF|$ 立刻转准线距离：开口向右就是 $x_0+\\frac{p}{2}$。',
  },

  // math-06 立体几何基础（补 2 题 -> 共 5 题）
  {
    id: 'math-q41',
    subjectId: 'math',
    chapterId: 'math-06',
    topic: '长方体外接球表面积模型',
    difficulty: 2,
    prompt: '一个长、宽、高分别为 1、2、2 的长方体，其外接球的表面积等于？',
    options: ['9π', '18π', '36π', '9π/2'],
    correctIndex: 0,
    metaphorHint: '长方体的外接球刚好包住它的 8 个顶角，所以球的直径 = 长方体的体对角线！',
    explanation:
      '长方体外接球的直径 $2R$ 等于长方体的体对角线长，故 $(2R)^2=a^2+b^2+c^2=1^2+2^2+2^2=9$。外接球表面积 $S=4\\pi R^2=\\pi(2R)^2=9\\pi$。',
    modelTag: '一数母题 · 长方体与墙角外接球模型',
    steps: [
      '第一步：套用长方体外接球直径公式 $(2R)^2=a^2+b^2+c^2=1^2+2^2+2^2=9$。',
      '第二步：巧妙变形球表面积公式 $S=4\\pi R^2=\\pi(2R)^2$（连 $R$ 都不必开方！）。',
      '第三步：直接代入 $(2R)^2=9$ 得 $S=9\\pi$，选 A。',
    ],
    pitfalls:
      '选项 C 错把体对角线 $3$ 当成了半径 $R$ 而非直径 $2R$，代入 $4\\pi\\times 3^2=36\\pi$，这是外接球最致命错误！记住体对角线是直径 $2R$。',
    takeaway: '长方体或三条两两垂直棱的外接球：直接算 $(2R)^2=a^2+b^2+c^2$，表面积即 $\\pi(2R)^2$。',
  },
  {
    id: 'math-q42',
    subjectId: 'math',
    chapterId: 'math-06',
    topic: '圆锥母线与侧面积',
    difficulty: 2,
    prompt: '已知一个圆锥的底面半径为 3，高为 4，则该圆锥的侧面积等于？',
    options: ['12π', '15π', '24π', '30π'],
    correctIndex: 1,
    metaphorHint: '先用“勾3股4弦5”算出圆锥斜着的母线长 l = 5，再套侧面积公式 πrl！',
    explanation:
      '圆锥底面半径 $r=3$、高 $h=4$，由轴截面直角三角形勾股定理得母线长 $l=\\sqrt{r^2+h^2}=\\sqrt{3^2+4^2}=5$，故侧面积 $S_{\\text{侧}}=\\pi r l=\\pi\\times 3\\times 5=15\\pi$。',
    modelTag: '一数母题 · 圆锥轴截面与侧面积公式',
    steps: [
      '第一步：在由底面半径 $r$、高 $h$ 和母线 $l$ 构成的直角三角形中算母线：$l=\\sqrt{3^2+4^2}=5$。',
      '第二步：套用圆锥侧面积公式 $S_{\\text{侧}}=\\pi r l$（展开扇形面积 $\\frac{1}{2}\\cdot 2\\pi r\\cdot l$）。',
      '第三步：代入 $r=3,l=5$ 得 $S_{\\text{侧}}=15\\pi$，选 B。',
    ],
    pitfalls:
      '选项 A 错把高 $h=4$ 当成母线代入 $\\pi r h=12\\pi$；选项 C 算成了全面积 $15\\pi+9\\pi=24\\pi$（注意审题是“侧面积”还是“表面积”）；选项 D 忘记乘扇形公式里的 $\\frac{1}{2}$ 算成了 $2\\pi r l$。',
    takeaway: '圆锥侧面积 $\\pi r l$ 用的是斜母线 $l=\\sqrt{r^2+h^2}$，表面积才要再加底圆 $\\pi r^2$。',
  },

  // math-07 数列（补 2 题 -> 共 5 题）
  {
    id: 'math-q43',
    subjectId: 'math',
    chapterId: 'math-07',
    topic: '等差数列下标和与奇数项和',
    difficulty: 2,
    prompt: '已知等差数列 {aₙ} 满足 a₂ + a₈ = 10，则该数列的前 9 项和 S₉ 等于？',
    options: ['40', '45', '50', '90'],
    correctIndex: 1,
    metaphorHint: '注意下标！2 + 8 = 10 = 1 + 9 = 5 + 5，中间项 a₅ 一秒就出来，前 9 项和刚好等于 9 个 a₅！',
    explanation:
      '由等差数列下标和性质，$a_2+a_8=a_1+a_9=2a_5=10\\Rightarrow a_5=5$；再由等差奇数项和二级结论 $S_9=\\frac{9(a_1+a_9)}{2}=9a_5=9\\times 5=45$。',
    modelTag: '一数母题 · 等差下标和秒杀前奇数项和',
    steps: [
      '第一步：观察下标和 $2+8=10=1+9=5+5$，直接得 $a_1+a_9=a_2+a_8=10$（或 $2a_5=10\\Rightarrow a_5=5$）。',
      '第二步：代入等差求和公式 $S_9=\\frac{9(a_1+a_9)}{2}=\\frac{9\\times 10}{2}=45$，选 B。',
    ],
    pitfalls:
      '选项 D 忘记除以 $2$ 算成了 $9\\times 10=90$；很多零基础同学会强行设 $a_1,d$ 列方程发现少一个条件就卡死，其实整体替换 $a_1+a_9$ 无需解出 $a_1$ 和 $d$！',
    takeaway: '等差数列遇奇数项求和立刻用 $S_{2k-1}=(2k-1)a_k$，下标和相等直接整体代换。',
  },
  {
    id: 'math-q44',
    subjectId: 'math',
    chapterId: 'math-07',
    topic: '等比中项与正项符号限制',
    difficulty: 2,
    prompt: '已知各项均为正数的等比数列 {aₙ} 中，a₂ · a₄ = 16，则 a₃ 等于？',
    options: ['4', '±4', '8', '2'],
    correctIndex: 0,
    metaphorHint: '等比数列里，下标相加相等则乘积相等：a₂ · a₄ = a₃²！题目说了“各项均为正数”，负号要果断砍掉！',
    explanation:
      '由等比数列下标和性质，因 $2+4=3+3$，有 $a_3^2=a_2 a_4=16$，解得 $a_3=\\pm 4$。又题干明确“各项均为正数”，故舍去负值，得 $a_3=4$。',
    modelTag: '一数母题 · 等比中项与符号约束',
    steps: [
      '第一步：利用等比数列性质 $m+n=2k\\Rightarrow a_m a_n=a_k^2$，写出 $a_3^2=a_2 a_4=16$。',
      '第二步：开平方得 $a_3=\\pm 4$。',
      '第三步：结合题干约束“各项均为正数”，确定 $a_3=4$，选 A。',
    ],
    pitfalls:
      '选项 B 忽略了“各项均为正数”的前提条件（若去掉该条件，因 $a_2 a_4=a_1^2 q^4>0$ 而 $a_3=a_1 q^2$ 可正可负，此时才应选 $\\pm 4$）；选项 C 错把等比中项当成了等差中项 $\\frac{16}{2}=8$。',
    takeaway: '等比中项 $a_k^2=a_m a_n$，开方之后必看两件事：正项限制与奇数项同号。',
  },

  // math-08 函数与导数基础（补 2 题 -> 共 5 题）
  {
    id: 'math-q45',
    subjectId: 'math',
    chapterId: 'math-08',
    topic: '指对幂比较大小 · 找中间值 0 和 1',
    difficulty: 2,
    prompt: '设 a = log₂ 3，b = 2⁻⁰·⁵，c = log₀.₅ 3，则 a, b, c 的大小关系是？',
    options: ['a > b > c', 'a > c > b', 'b > a > c', 'c > b > a'],
    correctIndex: 0,
    metaphorHint: '三个数长得完全不同怎么比？请出两位裁判“0”和“1”！大于 1 的最大，夹在 0 和 1 之间的居中，小于 0 的垫底！',
    explanation:
      '分别与中间量 $0$ 和 $1$ 比较：$a=\\log_2 3>\\log_2 2=1$；$b=2^{-0.5}=\\frac{1}{\\sqrt{2}}\\in(0,1)$；$c=\\log_{0.5} 3<\\log_{0.5} 1=0$。由此立判 $a>1>b>0>c$，即 $a>b>c$。',
    modelTag: '一数母题 · 指对幂比大小中间量法',
    steps: [
      '第一步：判 $a$——底数 $2>1$ 递增，$a=\\log_2 3>\\log_2 2=1$，属于 $(1,+\\infty)$ 区间。',
      '第二步：判 $b$——指数函数值域恒正且 $2^{-0.5}<2^0=1$，故 $0<b<1$。',
      '第三步：判 $c$——底数 $0.5\\in(0,1)$ 递减，$c=\\log_{0.5} 3<\\log_{0.5} 1=0$，故 $a>b>c$，选 A。',
    ],
    pitfalls:
      '选项 B 误以为 $\\log_{0.5} 3$ 是正数，忽视了对数底数在 $(0,1)$ 且真数大于 $1$ 时值为负；选项 C 错把负指数 $2^{-0.5}$ 当成了大于 $1$ 的数或负数。',
    takeaway: '指对幂比大小先卡 $0$ 和 $1$：同区间再单调，底真同大于 $1$ 或同小于 $1$ 对数才为正。',
  },
  {
    id: 'math-q46',
    subjectId: 'math',
    chapterId: 'math-08',
    topic: '奇偶性与周期性联立求函数值',
    difficulty: 3,
    prompt: '已知定义在 R 上的奇函数 f(x) 满足 f(x + 2) = f(x)，且当 x ∈ (0, 1) 时 f(x) = 2ˣ，则 f(3/2) 等于？',
    options: ['√2', '-√2', '2√2', '-1/2'],
    correctIndex: 1,
    metaphorHint: '3/2 不在已知区间 (0, 1) 里！先用周期减 2 搬到 -1/2，再用奇函数翻个号搬到 1/2，就能代入公式了！',
    explanation:
      '由 $f(x+2)=f(x)$ 知函数周期 $T=2$，故 $f\\left(\\frac{3}{2}\\right)=f\\left(\\frac{3}{2}-2\\right)=f\\left(-\\frac{1}{2}\\right)$；又 $f(x)$ 为奇函数，得 $f\\left(-\\frac{1}{2}\\right)=-f\\left(\\frac{1}{2}\\right)=-2^{1/2}=-\\sqrt{2}$。',
    modelTag: '一数母题 · 周期搬家+奇偶变号求值',
    steps: [
      '第一步：识别周期 $T=2$，将自变量 $\\frac{3}{2}$ 减去一个周期：$f\\left(\\frac{3}{2}\\right)=f\\left(\\frac{3}{2}-2\\right)=f\\left(-\\frac{1}{2}\\right)$。',
      '第二步：利用奇函数性质 $f(-x)=-f(x)$ 搬进已知区间 $(0,1)$：$f\\left(-\\frac{1}{2}\\right)=-f\\left(\\frac{1}{2}\\right)$。',
      '第三步：代入解析式 $f(x)=2^x$ 得 $-2^{1/2}=-\\sqrt{2}$，选 B。',
    ],
    pitfalls:
      '选项 A 忘记奇函数要加负号；选项 C 直接把 $\\frac{3}{2}$ 违规代入只在 $(0,1)$ 成立的 $2^x$ 中算出了 $2^{3/2}=2\\sqrt{2}$；选项 D 把 $2^{1/2}$ 错算成了 $\\frac{1}{2}$。',
    takeaway: '求未知区间函数值：先加减周期搬到对称区间，再用奇偶性翻进已知区间。',
  },

  // math-09 多选第9-11题（5题：以单选排查形式专攻新高考多选高频判断陷阱）
  {
    id: 'math-q47',
    subjectId: 'math',
    chapterId: 'math-09',
    topic: '多选高频 · 样本线性变换的平均数与方差',
    difficulty: 2,
    prompt: '一组样本数据 x₁, x₂, …, xₙ 的平均数为 5，方差为 4。若将每个数据变换为 yᵢ = 2xᵢ + 1，则新数据的平均数与方差分别为？',
    options: [
      '平均数为 11，方差为 8',
      '平均数为 11，方差为 16',
      '平均数为 10，方差为 16',
      '平均数为 11，方差为 17',
    ],
    correctIndex: 1,
    metaphorHint: '大家一起乘 2 再加 1，平均分照样乘 2 加 1；但方差看的是“离散程度”，集体加 1 不改胖瘦，乘 2 要平方变成 4 倍！',
    explanation:
      '样本数据作线性变换 $y_i=ax_i+b$ 时，平均数同步变换为 $\\bar{y}=a\\bar{x}+b=2\\times 5+1=11$；方差不受平移常数 $b$ 影响且按系数平方缩放，$s_y^2=a^2 s_x^2=2^2\\times 4=16$。',
    modelTag: '一数多选模型 · 数字特征线性变换公式',
    steps: [
      '第一步：套用平均数线性公式 $\\bar{y}=2\\bar{x}+1=2\\times 5+1=11$。',
      '第二步：套用方差缩放公式 $s_y^2=2^2 s_x^2=4\\times 4=16$（加 $1$ 整体平移不改变方差）。',
      '第三步：核对两项结果均为“平均数 $11$、方差 $16$”，选 B。',
    ],
    pitfalls:
      '选项 A 错把方差当成了标准差只乘 $2$（若问标准差才是 $2\\times 2=4$）；选项 C 平均数漏加 $1$；选项 D 错把平移项 $+1$ 也加到了方差里。这是多选统计第 9 题必考项！',
    takeaway: '数据变 $ax+b$：均值变 $a\\bar{x}+b$，方差变 $a^2 s^2$，标准差变 $|a|s$。',
  },
  {
    id: 'math-q48',
    subjectId: 'math',
    chapterId: 'math-09',
    topic: '多选高频 · 复数运算法则与反例排坑',
    difficulty: 2,
    prompt: '设 z₁, z₂ 为非零复数，在下列四个常见多选判断项中，一定正确的是？',
    options: [
      '若 z₁² + z₂² = 0，则 z₁ = z₂ = 0',
      '|z₁ · z₂| = |z₁| · |z₂|',
      'z₁² = |z₁|²',
      '若 z₁ - z₂ > 0，则 z₁ > z₂',
    ],
    correctIndex: 1,
    metaphorHint: '复数世界里遇到拿不准的命题，立刻请出反例双雄 z₁ = 1 和 z₂ = i 往里一代，假命题瞬间原形毕露！',
    explanation:
      '复数乘积的模等于模的乘积，即 $|z_1 z_2|=|z_1||z_2|$ 恒成立；其余三项把实数性质错搬到了复数域，用 $z_1=1,z_2=i$ 或 $z_1=2+i,z_2=1+i$ 即可全部推翻。',
    modelTag: '一数多选模型 · 复数伪命题反例爆破',
    steps: [
      '第一步：检验 A——取反例 $z_1=1,z_2=i$，有 $1^2+i^2=0$ 但 $z_1,z_2$ 均不为 $0$，A 错。',
      '第二步：检验 C——取 $z_1=i$，左边 $i^2=-1$，右边 $|i|^2=1$，不等，C 错（正确结论是 $z_1\\cdot\\bar{z_1}=|z_1|^2$）。',
      '第三步：检验 D——取 $z_1=2+i,z_2=1+i$，差 $z_1-z_2=1>0$，但虚数不能比较大小，D 错；唯有模长乘法法则 B 恒成立，选 B。',
    ],
    pitfalls:
      '考生最易误选 C（混淆实数 $x^2=|x|^2$ 与复数 $z\\bar{z}=|z|^2$）或 D（忘记“虚数不能比大小”这一公理）。记住多选复数题永远随身带反例 $i$。',
    takeaway: '复数三大正确铁律：$|z_1z_2|=|z_1||z_2|$、$z\\bar{z}=|z|^2$、虚数不可比大小。',
  },
  {
    id: 'math-q49',
    subjectId: 'math',
    chapterId: 'math-09',
    topic: '多选高频 · 函数轴对称条件翻译',
    difficulty: 2,
    prompt: '若定义在 R 上的函数 f(x) 满足对任意 x ∈ R 都有 f(2 - x) = f(x)，则 y = f(x) 的图像一定关于哪条直线对称？',
    options: ['直线 x = 2', '直线 x = 1', '直线 x = -1', 'y 轴（即 x = 0）'],
    correctIndex: 1,
    metaphorHint: '两个函数值相等，括号里的自变量一个是 2 - x，一个是 x，把它俩加起来除以 2 就是正中间的对称轴！',
    explanation:
      '在等式 $f(2-x)=f(x)$ 中，两括号内表达式符号相反且和为定值 $(2-x)+x=2$，故对称轴为两自变量的中点 $x=\\frac{(2-x)+x}{2}=1$。',
    modelTag: '一数多选模型 · 函数对称轴括号求平均法',
    steps: [
      '第一步：观察等式 $f(2-x)=f(x)$ 两侧为同一函数 $f$，且括号内 $x$ 系数互为相反数（$-1$ 与 $+1$），判定为轴对称而非周期。',
      '第二步：套用对称轴万能公式——“括号相加除以 $2$”：$x=\\frac{(2-x)+x}{2}=\\frac{2}{2}=1$。',
      '第三步：特值验算——令 $x=0$ 得 $f(2)=f(0)$，$0$ 与 $2$ 的中点正是 $x=1$，选 B。',
    ],
    pitfalls:
      '选项 A 忘记除以 $2$，直接把式子里的数字 $2$ 当成对称轴，这是多选函数性质题的经典失分坑！同时要与周期条件 $f(x+2)=f(x)$（括号相减为常数 $2$）严格区分。',
    takeaway: '同函数等式：括号内 $x$ 异号看对称（相加除 $2$），同号看周期（相减取绝对值）。',
  },
  {
    id: 'math-q50',
    subjectId: 'math',
    chapterId: 'math-09',
    topic: '多选高频 · 空间点线面位置关系判定',
    difficulty: 2,
    prompt: '已知 m, n 是两条不同的直线，α, β 是两个不同的平面，则下列命题一定正确的是？',
    options: [
      '若 m ∥ α，n ∥ α，则 m ∥ n',
      '若 m ⊥ α，n ⊥ α，则 m ∥ n',
      '若 α ⊥ β，m ⊂ α，则 m ⊥ β',
      '若 m ∥ α，m ∥ β，则 α ∥ β',
    ],
    correctIndex: 1,
    metaphorHint: '判断空间线面命题的绝招是把教室当正方体：两根同时垂直于地面的柱子，一定互相平行！',
    explanation:
      '线面垂直的性质定理明确指出：垂直于同一个平面的两条不同直线一定互相平行（$m\\perp\\alpha,n\\perp\\alpha\\Rightarrow m\\parallel n$）。其余三项均可在正方体中找到反例。',
    modelTag: '一数多选模型 · 正方体反例法判线面关系',
    steps: [
      '第一步：正方体排 A——天花板上的任意两条相交或异面棱都平行于地面 $\\alpha$，但它们不平行，A 错。',
      '第二步：正方体排 C——墙面 $\\alpha\\perp$ 地面 $\\beta$，墙面上水平画一条线 $m\\subset\\alpha$，$m$ 反而平行于地面 $\\beta$（须垂直交线才成立），C 错。',
      '第三步：正方体排 D——相邻两面墙相交于墙角棱，平行于该墙角棱的直线同时平行于两面墙，但两面墙相交，D 错；由线面垂直性质定理锁定 B。',
    ],
    pitfalls:
      '选项 C 漏掉了面面垂直性质定理最核心的“直线 $m$ 必须垂直于两平面的交线”这一条件；选项 A 和 D 把“平行传递性”错套到了线面之间。',
    takeaway: '空间线面判断先画正方体找反例；“双垂同面必平行”是铁打的真命题。',
  },
  {
    id: 'math-q51',
    subjectId: 'math',
    chapterId: 'math-09',
    topic: '多选高频 · 双曲线焦点到渐近线的距离',
    difficulty: 3,
    prompt: '关于双曲线 C: x²/16 - y²/9 = 1，下列说法错误的是？',
    options: [
      '实轴长为 8，焦距为 10',
      '离心率为 5/4',
      '焦点到渐近线的距离为 4',
      '渐近线方程为 y = ±(3/4)x',
    ],
    correctIndex: 2,
    metaphorHint: '记住双曲线最出名的二级结论：焦点到渐近线的距离永远等于虚半轴长 b，垂足到原点等于实半轴长 a！',
    explanation:
      '由标准方程得 $a=4,\\; b=3,\\; c=\\sqrt{16+9}=5$。实轴长 $2a=8$、焦距 $2c=10$、离心率 $e=\\frac{5}{4}$、渐近线 $3x\\pm 4y=0$；焦点 $(5,0)$ 到渐近线距离 $d=\\frac{|3\\times 5|}{\\sqrt{3^2+4^2}}=3=b\\neq 4$，故 C 错误。',
    modelTag: '一数多选模型 · 双曲线焦点到渐近线距离二级结论',
    steps: [
      '第一步：提取基本量 $a^2=16\\Rightarrow a=4$，$b^2=9\\Rightarrow b=3$，$c=\\sqrt{16+9}=5$，立判 A（$2a=8,2c=10$）与 B（$e=\\frac{5}{4}$）正确。',
      '第二步：令 $\\frac{x^2}{16}-\\frac{y^2}{9}=0$ 得渐近线 $y=\\pm\\frac{3}{4}x$，即 $3x\\pm 4y=0$，D 正确。',
      '第三步：计算右焦点 $(5,0)$ 到直线 $3x-4y=0$ 的距离 $d=\\frac{|3\\times 5-0|}{\\sqrt{3^2+4^2}}=\\frac{15}{5}=3=b$，故选项 C 声称距离为 $4$ 错误，选 C。',
    ],
    pitfalls:
      '考生常把焦点到渐近线距离 $b$ 与垂足到原点距离 $a$ 记反，错把 $a=4$ 当成距离；牢记由原点、焦点、垂足组成的直角三角形三边恰为 $(a,b,c)$，斜边是 $c$，对边垂线段是 $b$！',
    takeaway: '双曲线焦点到渐近线距离恒等于 $b$，垂足到中心距离恒等于 $a$。',
  },

  // math-10 填空第12-14题（5题）
  {
    id: 'math-q52',
    subjectId: 'math',
    chapterId: 'math-10',
    topic: '二项式定理求指定项系数',
    difficulty: 2,
    prompt: '在 (x + 2)⁵ 的二项展开式中，含 x³ 项的系数为？',
    options: ['10', '20', '40', '80'],
    correctIndex: 2,
    metaphorHint: '写出二项式通项公式，要凑出 x³ 就要从 5 个括号里选 3 个出 x、剩下 2 个出 2，别忘了 2 也要平方！',
    explanation:
      '二项展开通项为 $T_{r+1}=\\mathrm{C}_5^r x^{5-r}\\cdot 2^r$。令 $x$ 的指数 $5-r=3$ 得 $r=2$，故 $x^3$ 项的系数为 $\\mathrm{C}_5^2\\cdot 2^2=10\\times 4=40$。',
    modelTag: '一数母题 · 二项式通项求指定项系数',
    steps: [
      '第一步：写出 $(x+2)^5$ 的展开通项公式 $T_{r+1}=\\mathrm{C}_5^r x^{5-r}\\cdot 2^r$。',
      '第二步：令 $5-r=3$，解得 $r=2$。',
      '第三步：代入计算系数 $\\mathrm{C}_5^2\\cdot 2^2=\\frac{5\\times 4}{2}\\times 4=10\\times 4=40$，选 C。',
    ],
    pitfalls:
      '选项 A 只算了二项式系数 $\\mathrm{C}_5^2=10$，漏乘了常数项的幂次 $2^2$；选项 B 只乘了一次 $2$ 算成 $20$；选项 D 把 $r=3$ 代错了算出 $x^2$ 项的系数 $\\mathrm{C}_5^3\\cdot 2^3=80$。',
    takeaway: '二项展开先写通项 $T_{r+1}=\\mathrm{C}_n^r a^{n-r}b^r$，“项的系数”必须带齐常数幂次。',
  },
  {
    id: 'math-q53',
    subjectId: 'math',
    chapterId: 'math-10',
    topic: '导数几何意义求切线方程',
    difficulty: 2,
    prompt: '曲线 y = eˣ + 2x 在点 (0, 1) 处的切线方程为？',
    options: ['y = 2x + 1', 'y = 3x + 1', 'y = 3x - 1', 'y = x + 1'],
    correctIndex: 1,
    metaphorHint: '“在某点处”说明这个点就是切点！第一步求导，第二步把 x = 0 代入导数拿斜率，第三步点斜式一气呵成！',
    explanation:
      '先验点 $(0,1)$ 在曲线上（$e^0+0=1$），确认为切点。求导得 $y\'=e^x+2$，代入 $x=0$ 得切线斜率 $k=e^0+2=3$，由点斜式 $y-1=3(x-0)$ 得 $y=3x+1$。',
    modelTag: '一数母题 · 已知切点求切线方程',
    steps: [
      '第一步：确认 $(0,1)$ 是曲线上的切点（$x=0$ 时 $y=e^0+2\\times 0=1$）。',
      '第二步：求导算切点斜率：$y\'=e^x+2$，故 $k=y\'|_{x=0}=e^0+2=1+2=3$。',
      '第三步：代入点斜式 $y-1=3(x-0)$，化为斜截式 $y=3x+1$，选 B。',
    ],
    pitfalls:
      '选项 A 错把 $e^0$ 算成了 $0$ 导致斜率算成 $2$（牢记任何非零数的 $0$ 次方都等于 $1$！）；选项 C 截距符号移错；选项 D 忘记对 $2x$ 求导。',
    takeaway: '求切线先分“在点”还是“过点”；在切点处：求导代横得斜率，点斜展开秒搞定。',
  },
  {
    id: 'math-q54',
    subjectId: 'math',
    chapterId: 'math-10',
    topic: '基本不等式 · “1”的代换求最值',
    difficulty: 2,
    prompt: '已知正实数 x, y 满足 x + y = 1，则 1/x + 4/y 的最小值为？',
    options: ['5', '8', '9', '10'],
    correctIndex: 2,
    metaphorHint: '把要求的式子乘以“1”（也就是乘以 x + y），展开后就会出现一对倒数型好兄弟 y/x 和 4x/y，直接套基本不等式！',
    explanation:
      '利用“$1$ 的代换”技巧，将原式乘以 $(x+y)$ 得 $\\left(\\frac{1}{x}+\\frac{4}{y}\\right)(x+y)=1+4+\\frac{y}{x}+\\frac{4x}{y}\\ge 5+2\\sqrt{\\frac{y}{x}\\cdot\\frac{4x}{y}}=9$，当 $x=\\frac{1}{3},y=\\frac{2}{3}$ 时取等号。',
    modelTag: '一数母题 · 基本不等式“1的代换”模型',
    steps: [
      '第一步：乘以已知定值 $x+y=1$，展开得 $\\left(\\frac{1}{x}+\\frac{4}{y}\\right)(x+y)=5+\\frac{y}{x}+\\frac{4x}{y}$。',
      '第二步：因 $x,y>0$，由基本不等式 $\\frac{y}{x}+\\frac{4x}{y}\\ge 2\\sqrt{\\frac{y}{x}\\cdot\\frac{4x}{y}}=2\\times 2=4$。',
      '第三步：两项相加得最小值 $5+4=9$，检验取等条件 $\\frac{y}{x}=\\frac{4x}{y}\\Rightarrow y=2x\\Rightarrow x=\\frac{1}{3},y=\\frac{2}{3}$ 成立，选 C。',
    ],
    pitfalls:
      '选项 B 是乱套两次不等式（误用 $x=y=\\frac{1}{2}$ 算成 $2+8=10$ 或错套 $4\\sqrt{4}=8$）；此类“定和求倒数和最小值”还可直接用柯西二级结论 $(\\sqrt{1}+\\sqrt{4})^2=9$ 秒验！',
    takeaway: '已知 $x+y=1$ 求 $\\frac{a}{x}+\\frac{b}{y}$ 最小值：通法乘“$1$”，二级结论 $(\\sqrt{a}+\\sqrt{b})^2$ 一秒验。',
  },
  {
    id: 'math-q55',
    subjectId: 'math',
    chapterId: 'math-10',
    topic: '正方体内切球与外接球表面积比',
    difficulty: 2,
    prompt: '已知正方体的棱长为 2，则该正方体的内切球与外接球的表面积之比为？',
    options: ['1 : √3', '1 : 3', '1 : 2', '1 : 6'],
    correctIndex: 1,
    metaphorHint: '内切球直径 = 正方体棱长，外接球直径 = 正方体体对角线！球表面积之比等于半径的平方比！',
    explanation:
      '棱长为 $a=2$ 的正方体，其内切球直径 $2r=a=2\\Rightarrow r=1$，外接球直径 $2R=\\sqrt{3}a=2\\sqrt{3}\\Rightarrow R=\\sqrt{3}$。两球表面积之比等于半径平方比 $r^2:R^2=1:3$。',
    modelTag: '一数母题 · 正方体三球半径比例模型',
    steps: [
      '第一步：求内切球半径——直径等于棱长 $2r=2\\Rightarrow r=1$。',
      '第二步：求外接球半径——直径等于体对角线 $2R=\\sqrt{2^2+2^2+2^2}=2\\sqrt{3}\\Rightarrow R=\\sqrt{3}$。',
      '第三步：求表面积之比 $\\frac{4\\pi r^2}{4\\pi R^2}=\\frac{r^2}{R^2}=\\frac{1^2}{(\\sqrt{3})^2}=1:3$，选 B。',
    ],
    pitfalls:
      '选项 A 错答成了半径之比 $1:\\sqrt{3}$ 而忘记表面积要平方；选项 C 错把面对角线 $\\sqrt{2}a$（这是棱切球直径！）当成了外接球直径。',
    takeaway: '正方体内切、棱切、外接三球半径之比恒为 $1:\\sqrt{2}:\\sqrt{3}$，表面积比即 $1:2:3$。',
  },
  {
    id: 'math-q56',
    subjectId: 'math',
    chapterId: 'math-10',
    topic: '抛物线焦点弦长二级结论',
    difficulty: 3,
    prompt: '过抛物线 y² = 4x 的焦点 F 作倾斜角为 60° 的直线，交抛物线于 A, B 两点，则弦长 |AB| 等于？',
    options: ['8/3', '16/3', '8', '4'],
    correctIndex: 1,
    metaphorHint: '记住抛物线焦点弦的一数王牌二级结论：|AB| = 2p / sin²θ，代入 2p = 4 和 sin 60° = √3/2 三秒出答案！',
    explanation:
      '抛物线 $y^2=4x$ 中 $2p=4$，由焦点弦长二级结论 $|AB|=\\frac{2p}{\\sin^2\\theta}=\\frac{4}{(\\sqrt{3}/2)^2}=\\frac{4}{3/4}=\\frac{16}{3}$（也可联立 $y=\\sqrt{3}(x-1)$ 用 $x_1+x_2+p$ 验证）。',
    modelTag: '一数二级结论 · 抛物线焦点弦长公式',
    steps: [
      '第一步：从 $y^2=4x$ 读取 $2p=4$（即 $p=2$，焦点 $F(1,0)$）。',
      '第二步：直接套用焦点弦倾斜角公式 $|AB|=\\frac{2p}{\\sin^2\\theta}$。',
      '第三步：代入 $\\theta=60^\\circ$、$\\sin 60^\\circ=\\frac{\\sqrt{3}}{2}$，得 $|AB|=\\frac{4}{3/4}=\\frac{16}{3}$，选 B。',
    ],
    pitfalls:
      '选项 A 错把公式分子写成 $p=2$ 而非 $2p=4$；选项 D 算成了垂直于对称轴的最短通径长 $2p=4$。注意该二级结论仅适用于“过焦点”的弦，非焦点弦必须老实联立！',
    takeaway: '抛物线过焦点弦长双杀：$|AB|=x_1+x_2+p=\\frac{2p}{\\sin^2\\theta}$，通径最短等于 $2p$。',
  },

  // math-11 解答题第15题·三角函数与解三角形（5题）
  {
    id: 'math-q57',
    subjectId: 'math',
    chapterId: 'math-11',
    topic: '余弦定理求内角',
    difficulty: 1,
    prompt: '在 △ABC 中，内角 A, B, C 的对边分别为 a, b, c，若满足 b² + c² - a² = bc，则角 A 的大小为？',
    options: ['30°', '60°', '120°', '45°'],
    correctIndex: 1,
    metaphorHint: '看到 b² + c² - a² 这三个老熟人扎堆出现，立刻想到余弦定理 cos A = (b² + c² - a²) / (2bc)！',
    explanation:
      '由余弦定理 $\\cos A=\\frac{b^2+c^2-a^2}{2bc}$，将已知条件 $b^2+c^2-a^2=bc$ 整体代入分子，约去 $bc$ 得 $\\cos A=\\frac{1}{2}$；因 $A\\in(0^\\circ,180^\\circ)$，故 $A=60^\\circ$。',
    modelTag: '一数母题 · 余弦定理整体代换求角',
    steps: [
      '第一步：写出余弦定理求角式 $\\cos A=\\frac{b^2+c^2-a^2}{2bc}$。',
      '第二步：整体代入 $b^2+c^2-a^2=bc$，得 $\\cos A=\\frac{bc}{2bc}=\\frac{1}{2}$。',
      '第三步：由三角形内角范围 $A\\in(0,\\pi)$ 唯一确定 $A=60^\\circ$（即 $\\frac{\\pi}{3}$），选 B。',
    ],
    pitfalls:
      '选项 A 错把 $\\cos A=\\frac{1}{2}$ 当成了 $\\sin A=\\frac{1}{2}$；选项 C 是条件为 $b^2+c^2-a^2=-bc$ 时的结果（$\\cos A=-\\frac{1}{2}$）。解答题里务必写明“因为 $A\\in(0,\\pi)$”再出角度！',
    takeaway: '见三边二次齐次式立刻凑余弦定理，写角度前必声明 $A\\in(0,\\pi)$ 才满步骤分。',
  },
  {
    id: 'math-q58',
    subjectId: 'math',
    chapterId: 'math-11',
    topic: '正弦定理边化角与内角和消元',
    difficulty: 2,
    prompt: '在 △ABC 中，若 a cos B + b cos A = 2c cos C，则角 C 的大小为？',
    options: ['30°', '45°', '60°', '120°'],
    correctIndex: 2,
    metaphorHint: '等式两边都是“边的一次方”齐次式！用正弦定理把 a, b, c 全换成 sin A, sin B, sin C，左边瞬间变成两角和正弦！',
    explanation:
      '等式关于边 $a,b,c$ 齐次，由正弦定理边化角得 $\\sin A\\cos B+\\sin B\\cos A=2\\sin C\\cos C$，左边即 $\\sin(A+B)=\\sin C$；因 $\\sin C>0$，约去得 $\\cos C=\\frac{1}{2}$，故 $C=60^\\circ$。',
    modelTag: '一数母题 · 射影结构边化角求内角',
    steps: [
      '第一步：确认等式各项均为边的一次齐次，利用正弦定理化为 $\\sin A\\cos B+\\sin B\\cos A=2\\sin C\\cos C$。',
      '第二步：逆用两角和正弦公式，左边 $=\\sin(A+B)=\\sin(\\pi-C)=\\sin C$。',
      '第三步：因 $C\\in(0,\\pi)$ 故 $\\sin C>0$，两边约去 $\\sin C$ 得 $1=2\\cos C\\Rightarrow \\cos C=\\frac{1}{2}\\Rightarrow C=60^\\circ$，选 C。',
    ],
    pitfalls:
      '解答题直接约去 $\\sin C$ 而不写“因为 $C\\in(0,\\pi)$，所以 $\\sin C>0$”会被扣过程分；另外本题左边其实正是射影定理 $a\\cos B+b\\cos A=c$，直接约去 $c$ 更快！',
    takeaway: '看到 $a\\cos B+b\\cos A$ 既可边化角得 $\\sin(A+B)=\\sin C$，也可记射影结论它恒等于 $c$。',
  },
  {
    id: 'math-q59',
    subjectId: 'math',
    chapterId: 'math-11',
    topic: '三角形面积公式知面积求边',
    difficulty: 2,
    prompt: '在 △ABC 中，已知角 A = 60°，边 b = 4，且 △ABC 的面积 S = 2√3，则边 c 等于？',
    options: ['1', '2', '3', '4'],
    correctIndex: 1,
    metaphorHint: '三角形面积公式 S = (1/2)bc sin A，已知面积 S、角 A 和边 b，直接代入解一个小学方程就得 c！',
    explanation:
      '套用三角形面积公式 $S=\\frac{1}{2}bc\\sin A$，代入 $S=2\\sqrt{3},\\; b=4,\\; \\sin 60^\\circ=\\frac{\\sqrt{3}}{2}$，得 $\\frac{1}{2}\\times 4\\times c\\times\\frac{\\sqrt{3}}{2}=\\sqrt{3}c=2\\sqrt{3}$，解得 $c=2$。',
    modelTag: '一数母题 · 面积公式反解未知边',
    steps: [
      '第一步：写出含已知角 $A$ 的面积公式 $S=\\frac{1}{2}bc\\sin A$。',
      '第二步：代入数值 $2\\sqrt{3}=\\frac{1}{2}\\times 4\\times c\\times\\frac{\\sqrt{3}}{2}=\\sqrt{3}c$。',
      '第三步：两边同除以 $\\sqrt{3}$ 解得 $c=2$，选 B。',
    ],
    pitfalls:
      '选项 A 忘记面积公式前面的 $\\frac{1}{2}$ 导致算出 $2\\sqrt{3}c=2\\sqrt{3}\\Rightarrow c=1$；选项 D 算错 $\\sin 60^\\circ$ 为 $\\frac{1}{2}$ 导致结果翻倍。',
    takeaway: '解答题第 15 题第 (2) 问几乎必考 $S=\\frac{1}{2}bc\\sin A$，代入前先确认两边夹一角。',
  },
  {
    id: 'math-q60',
    subjectId: 'math',
    chapterId: 'math-11',
    topic: '定角对定边 · 面积最大值（基本不等式）',
    difficulty: 3,
    prompt: '在 △ABC 中，已知 A = 60°，a = 2，则 △ABC 面积的最大值为？',
    options: ['√3', '2√3', '2', '4√3'],
    correctIndex: 0,
    metaphorHint: '看到“已知对边和对角，求面积/周长最大值”，无脑联立余弦定理和基本不等式 b² + c² ≥ 2bc，等边时取最大！',
    explanation:
      '由余弦定理 $4=b^2+c^2-2bc\\cos 60^\\circ=b^2+c^2-bc\\ge 2bc-bc=bc$，得 $bc\\le 4$（当且仅当 $b=c=2$ 取等）；故面积 $S=\\frac{1}{2}bc\\sin 60^\\circ\\le\\frac{1}{2}\\times 4\\times\\frac{\\sqrt{3}}{2}=\\sqrt{3}$。',
    modelTag: '一数压轴母题 · 定角对定边求面积最值',
    steps: [
      '第一步：由余弦定理建立 $b,c$ 关系：$a^2=b^2+c^2-2bc\\cos 60^\\circ\\Rightarrow 4=b^2+c^2-bc$。',
      '第二步：用基本不等式 $b^2+c^2\\ge 2bc$ 放缩得 $4\\ge 2bc-bc=bc$，即 $bc\\le 4$（当且仅当 $b=c=2$ 时取等）。',
      '第三步：代入面积公式 $S=\\frac{1}{2}bc\\sin 60^\\circ=\\frac{\\sqrt{3}}{4}bc\\le\\frac{\\sqrt{3}}{4}\\times 4=\\sqrt{3}$，选 A。',
    ],
    pitfalls:
      '选项 B 面积公式忘乘 $\\frac{1}{2}$；选项 C 错把 $\\sin 60^\\circ$ 当 $1$。记住若题目改问“周长最大值”，则改配 $(b+c)^2-3bc=4$ 配合 $bc\\le\\frac{(b+c)^2}{4}$ 求解！',
    takeaway: '定角对定边求面积或周长最大值：余弦定理配基本不等式，等腰（本题等边）时取最值。',
  },
  {
    id: 'math-q61',
    subjectId: 'math',
    chapterId: 'math-11',
    topic: '辅助角公式化一型求最值与周期',
    difficulty: 2,
    prompt: '将函数 f(x) = √3 sin x + cos x 化为 A sin(x + φ) 形式后，其最大值与最小正周期分别是？',
    options: [
      '最大值 2，周期 π',
      '最大值 2，周期 2π',
      '最大值 √3 + 1，周期 2π',
      '最大值 4，周期 2π',
    ],
    correctIndex: 1,
    metaphorHint: '提出系数平方和开根号 √((√3)² + 1²) = 2，里面就合成了 sin(x + π/6)，x 前系数还是 1 所以周期不变！',
    explanation:
      '提取辅助角系数 $A=\\sqrt{(\\sqrt{3})^2+1^2}=2$，得 $f(x)=2\\left(\\frac{\\sqrt{3}}{2}\\sin x+\\frac{1}{2}\\cos x\\right)=2\\sin\\left(x+\\frac{\\pi}{6}\\right)$，因此最大值为 $2$，最小正周期 $T=\\frac{2\\pi}{1}=2\\pi$。',
    modelTag: '一数母题 · 辅助角公式化一型',
    steps: [
      '第一步：计算合振幅 $A=\\sqrt{(\\sqrt{3})^2+1^2}=\\sqrt{4}=2$。',
      '第二步：提出 $2$ 凑两角和正弦：$f(x)=2\\left(\\sin x\\cos\\frac{\\pi}{6}+\\cos x\\sin\\frac{\\pi}{6}\\right)=2\\sin\\left(x+\\frac{\\pi}{6}\\right)$。',
      '第三步：读出最大值 $A=2$，以及 $\\omega=1\\Rightarrow T=2\\pi$，选 B。',
    ],
    pitfalls:
      '选项 C 犯了“分别取最大值再相加”的经典错（$\\sin x$ 与 $\\cos x$ 无法同时取到 $1$）；选项 D 忘记对 $(\\sqrt{3})^2+1^2=4$ 开根号；选项 A 算错了周期。',
    takeaway: '同角正余弦线性组合必用辅助角公式：$a\\sin x+b\\cos x$ 振幅恒为 $\\sqrt{a^2+b^2}$。',
  },

  // math-12 解答题第16题·立体几何（5题）
  {
    id: 'math-q62',
    subjectId: 'math',
    chapterId: 'math-12',
    topic: '线面平行证明 · 中位线构造模型',
    difficulty: 2,
    prompt: '在四棱锥 P-ABCD 中，底面 ABCD 为平行四边形，E 为棱 PD 的中点。要证明 PB ∥ 平面 AEC，最标准的第一步辅助线作法是？',
    options: [
      '过 P 作底面 ABCD 的垂线',
      '连接 BD 交 AC 于点 O，再连接 OE 构造 △PBD 的中位线',
      '取 PC 中点 F 并连接 EF',
      '直接证明 PB 垂直于 AC',
    ],
    correctIndex: 1,
    metaphorHint: '看见“平行四边形底面”加“棱中点 E”，立刻想到对角线交点 O 也是中点，连 OE 就是天然中位线！',
    explanation:
      '平行四边形对角线互相平分，连接 $BD$ 交 $AC$ 于点 $O$ 后，$O$ 为 $BD$ 中点；又 $E$ 为 $PD$ 中点，故 $OE$ 是 $\\triangle PBD$ 的中位线，满足 $OE\\parallel PB$ 且 $OE\\subset$ 平面 $AEC$、$PB\\not\\subset$ 平面 $AEC$，立证线面平行。',
    modelTag: '一数母题 · 线面平行中位线构造模板',
    steps: [
      '第一步：找已知平面 $AEC$ 内的隐含中点——连接平行四边形对角线 $BD$ 交 $AC$ 于 $O$，则 $O$ 为 $BD$ 中点。',
      '第二步：连接 $OE$，在 $\\triangle PBD$ 中由 $O,E$ 分别为 $BD,PD$ 中点得中位线 $OE\\parallel PB$。',
      '第三步：补齐定理三要素：$OE\\subset$ 平面 $AEC$，$PB\\not\\subset$ 平面 $AEC$，故 $PB\\parallel$ 平面 $AEC$，选 B。',
    ],
    pitfalls:
      '解答题证明线面平行时，哪怕看出了 $OE\\parallel PB$，如果漏写“$OE\\subset$ 平面 $AEC$”和“$PB\\not\\subset$ 平面 $AEC$”这两句形式条件，阅卷通常会扣 $1\\sim 2$ 分！',
    takeaway: '证线面平行第一招找中点连中位线，第二招造平行四边形；写定理必带“面内面外”。',
  },
  {
    id: 'math-q63',
    subjectId: 'math',
    chapterId: 'math-12',
    topic: '空间直角坐标系求平面法向量',
    difficulty: 2,
    prompt: '已知平面 α 内两个不共线的向量 u = (1, 0, -1)，v = (0, 2, 1)，则平面 α 的一个法向量 n 可以是？',
    options: ['(2, 1, 2)', '(2, -1, 2)', '(1, 1, 1)', '(2, -1, -2)'],
    correctIndex: 1,
    metaphorHint: '法向量必须跟平面里两条不共线的向量都垂直！也就是点乘 u 等于 0，点乘 v 也等于 0，代入选项一秒验！',
    explanation:
      '设法向量 $\\vec{n}=(x,y,z)$，由 $\\vec{n}\\cdot\\vec{u}=0$ 和 $\\vec{n}\\cdot\\vec{v}=0$ 列方程组 $x-z=0$ 且 $2y+z=0$。令 $y=-1$ 得 $z=2,x=2$，即 $\\vec{n}=(2,-1,2)$。',
    modelTag: '一数母题 · 建系求平面法向量与验零法',
    steps: [
      '第一步：列法向量垂直方程组：$\\begin{cases} \\vec{n}\\cdot\\vec{u}=x-z=0 \\\\ \\vec{n}\\cdot\\vec{v}=2y+z=0 \\end{cases}$。',
      '第二步：消元赋整数值——由第一式 $x=z$，为避免分数令 $y=-1$，得 $z=2$ 从而 $x=2$，即 $\\vec{n}=(2,-1,2)$。',
      '第三步：代回验零：$(2,-1,2)\\cdot(1,0,-1)=2-2=0$，$(2,-1,2)\\cdot(0,2,1)=-2+2=0$，完全正确，选 B。',
    ],
    pitfalls:
      '选项 A 点乘 $\\vec{v}$ 得 $2+2=4\\neq 0$（移项漏负号）；选项 D 点乘 $\\vec{u}$ 得 $2+2=4\\neq 0$。大题建系算错一步满盘皆输，算完法向量花 $3$ 秒点乘原向量验零是最值钱的习惯！',
    takeaway: '法向量求解“设坐标、列两零、赋好数、代回验”，验算全为零再往下算角。',
  },
  {
    id: 'math-q64',
    subjectId: 'math',
    chapterId: 'math-12',
    topic: '向量法求线面角（牢记正弦公式）',
    difficulty: 2,
    prompt: '已知直线 l 的方向向量为 a = (1, 1, 0)，平面 α 的法向量为 n = (0, 1, 1)，则直线 l 与平面 α 所成角 θ 的大小是？',
    options: ['30°', '45°', '60°', '120°'],
    correctIndex: 0,
    metaphorHint: '注意！方向向量和法向量的夹角与“线面角”是互余的！所以算出来绝对值余弦之后，它其实是 sin θ，不是 cos θ！',
    explanation:
      '直线与平面所成角 $\\theta\\in[0^\\circ,90^\\circ]$ 满足 $\\sin\\theta=|\\cos\\langle\\vec{a},\\vec{n}\\rangle|=\\frac{|\\vec{a}\\cdot\\vec{n}|}{|\\vec{a}||\\vec{n}|}=\\frac{|0+1+0|}{\\sqrt{2}\\cdot\\sqrt{2}}=\\frac{1}{2}$，故 $\\theta=30^\\circ$。',
    modelTag: '一数母题 · 空间向量求线面角',
    steps: [
      '第一步：算点乘与模长：$\\vec{a}\\cdot\\vec{n}=1\\times 0+1\\times 1+0\\times 1=1$，$|\\vec{a}|=\\sqrt{1^2+1^2}=\\sqrt{2}$，$|\\vec{n}|=\\sqrt{1^2+1^2}=\\sqrt{2}$。',
      '第二步：套用线面角正弦公式 $\\sin\\theta=\\frac{|\\vec{a}\\cdot\\vec{n}|}{|\\vec{a}||\\vec{n}|}=\\frac{1}{\\sqrt{2}\\cdot\\sqrt{2}}=\\frac{1}{2}$。',
      '第三步：因线面角 $\\theta\\in[0^\\circ,90^\\circ]$，由 $\\sin\\theta=\\frac{1}{2}$ 得 $\\theta=30^\\circ$，选 A。',
    ],
    pitfalls:
      '选项 C 是立体几何第 16 题最高发车祸：算出 $\\frac{1}{2}$ 后误以为是 $\\cos\\theta=\\frac{1}{2}$ 而错答 $60^\\circ$！选项 D 超出了线面角 $[0^\\circ,90^\\circ]$ 的定义范围。',
    takeaway: '线线角、二面角用 $\\cos$，唯独线面角用 $\\sin\\theta=|\\cos\\langle\\vec{a},\\vec{n}\\rangle|$！',
  },
  {
    id: 'math-q65',
    subjectId: 'math',
    chapterId: 'math-12',
    topic: '向量法求二面角的正弦值',
    difficulty: 2,
    prompt: '已知两个平面的法向量分别为 n₁ = (1, 0, 1) 和 n₂ = (0, 1, 1)，则这两个平面所成二面角的正弦值 sin θ 等于？',
    options: ['1/2', '√2/2', '√3/2', '1'],
    correctIndex: 2,
    metaphorHint: '不管二面角是锐角还是钝角，它的正弦值都一模一样而且非负！先算出 |cos θ|，再用 √(1 - cos²θ) 转成正弦！',
    explanation:
      '先求两法向量夹角余弦的绝对值 $|\\cos\\theta|=\\frac{|\\vec{n_1}\\cdot\\vec{n_2}|}{|\\vec{n_1}||\\vec{n_2}|}=\\frac{1}{\\sqrt{2}\\cdot\\sqrt{2}}=\\frac{1}{2}$，再由 $\\sin\\theta=\\sqrt{1-\\cos^2\\theta}=\\sqrt{1-\\frac{1}{4}}=\\frac{\\sqrt{3}}{2}$。',
    modelTag: '一数母题 · 二面角正弦值无锐钝纠结解法',
    steps: [
      '第一步：算点乘与模长：$\\vec{n_1}\\cdot\\vec{n_2}=0+0+1=1$，$|\\vec{n_1}|=\\sqrt{2}$，$|\\vec{n_2}|=\\sqrt{2}$。',
      '第二步：求二面角余弦绝对值：$|\\cos\\theta|=\\frac{1}{\\sqrt{2}\\cdot\\sqrt{2}}=\\frac{1}{2}$。',
      '第三步：转化为正弦值 $\\sin\\theta=\\sqrt{1-\\left(\\frac{1}{2}\\right)^2}=\\frac{\\sqrt{3}}{2}$，选 C。',
    ],
    pitfalls:
      '选项 A 审题不清，算完 $|\\cos\\theta|=\\frac{1}{2}$ 就直接停笔交卷，忘了题目要的是“正弦值”！近三年新高考第 16 题极爱问二面角正弦值，正因为它不依赖目测锐钝角。',
    takeaway: '求二面角正弦值免判锐钝：算出 $|\\cos\\theta|$ 后一步 $\\sqrt{1-\\cos^2\\theta}$ 稳稳收工。',
  },
  {
    id: 'math-q66',
    subjectId: 'math',
    chapterId: 'math-12',
    topic: '等体积法求点到平面的距离',
    difficulty: 3,
    prompt: '在三棱锥 P-ABC 中，PA ⊥ 平面 ABC，且 PA = AB = AC = 2，∠BAC = 90°，则点 A 到平面 PBC 的距离 h 等于？',
    options: ['2√3/3', '√3/3', '2√2/3', '√6/3'],
    correctIndex: 0,
    metaphorHint: '直接找垂足太难画？换个底面算体积！以 ABC 为底体积超好算，再以等边三角形 PBC 为底反求高 h！',
    explanation:
      '利用等体积法 $V_{A-PBC}=V_{P-ABC}$：以 $\\triangle ABC$ 为底得 $V=\\frac{1}{3}\\times(\\frac{1}{2}\\times 2\\times 2)\\times 2=\\frac{4}{3}$；而 $PB=PC=BC=2\\sqrt{2}$，故 $S_{\\triangle PBC}=\\frac{\\sqrt{3}}{4}(2\\sqrt{2})^2=2\\sqrt{3}$，从而 $h=\\frac{3V}{S_{\\triangle PBC}}=\\frac{4}{2\\sqrt{3}}=\\frac{2\\sqrt{3}}{3}$。',
    modelTag: '一数母题 · 墙角三棱锥等体积法求点面距',
    steps: [
      '第一步：以 $\\triangle ABC$ 为底、$PA$ 为高算体积：$V=\\frac{1}{3}\\times\\left(\\frac{1}{2}\\times 2\\times 2\\right)\\times 2=\\frac{4}{3}$。',
      '第二步：算新底面 $\\triangle PBC$ 的面积——由勾股定理 $PB=PC=BC=\\sqrt{2^2+2^2}=2\\sqrt{2}$，为正三角形，面积 $S=\\frac{\\sqrt{3}}{4}(2\\sqrt{2})^2=2\\sqrt{3}$。',
      '第三步：由 $\\frac{1}{3}S\\cdot h=\\frac{4}{3}$ 得 $2\\sqrt{3}h=4\\Rightarrow h=\\frac{2}{\\sqrt{3}}=\\frac{2\\sqrt{3}}{3}$，选 A。',
    ],
    pitfalls:
      '选项 B 漏乘了分子的 $2$；选项 C、D 把正三角形面积公式 $\\frac{\\sqrt{3}}{4}a^2$ 记错。本题也可用墙角二级结论 $\\frac{1}{h^2}=\\frac{1}{PA^2}+\\frac{1}{AB^2}+\\frac{1}{AC^2}=\\frac{3}{4}$ 三秒验算！',
    takeaway: '求点面距不用硬作垂线：一是等体积换底法，二是墙角倒数平方和秒杀公式。',
  },

  // math-13 解答题第17题·概率统计（补 3 题 -> 共 5 题）
  {
    id: 'math-q67',
    subjectId: 'math',
    chapterId: 'math-13',
    topic: '二项分布的期望与方差',
    difficulty: 1,
    prompt: '某射手每次射击命中靶心的概率均为 0.8，各次射击相互独立。现连续射击 10 次，设命中次数为 X，则期望 E(X) 与方差 D(X) 分别为？',
    options: [
      'E(X) = 8，D(X) = 1.6',
      'E(X) = 8，D(X) = 6.4',
      'E(X) = 2，D(X) = 1.6',
      'E(X) = 8，D(X) = 0.16',
    ],
    correctIndex: 0,
    metaphorHint: '独立重复 10 次、每次成功概率不变，这就是标准的二项分布 X ~ B(10, 0.8)！期望 np，方差 np(1-p)！',
    explanation:
      '命中次数服从二项分布 $X\\sim B(10,0.8)$，直接套用核心公式得数学期望 $E(X)=np=10\\times 0.8=8$，方差 $D(X)=np(1-p)=10\\times 0.8\\times 0.2=1.6$。',
    modelTag: '一数母题 · 二项分布识别与期望方差公式',
    steps: [
      '第一步：识别模型特征——独立重复试验 $n=10$ 次、每次成功概率恒为 $p=0.8$，故 $X\\sim B(10,0.8)$。',
      '第二步：计算期望 $E(X)=np=10\\times 0.8=8$。',
      '第三步：计算方差 $D(X)=np(1-p)=10\\times 0.8\\times(1-0.8)=1.6$，选 A。',
    ],
    pitfalls:
      '选项 B 错把方差公式记成 $np^2=10\\times 0.64=6.4$；选项 C 错把 $1-p=0.2$ 当成了命中概率；选项 D 少乘了试验次数 $n=10$ 只算了 $p(1-p)=0.16$。',
    takeaway: '独立重复定概率必是二项分布 $B(n,p)$，期望 $np$、方差 $np(1-p)$ 直接抄公式。',
  },
  {
    id: 'math-q68',
    subjectId: 'math',
    chapterId: 'math-13',
    topic: '条件概率 · 缩小样本空间法',
    difficulty: 2,
    prompt: '袋中有 3 个红球和 2 个白球（除颜色外完全相同），不放回地依次摸出 2 个球。在“第一次摸出红球”的条件下，“第二次也摸出红球”的概率是？',
    options: ['3/10', '1/2', '3/5', '2/5'],
    correctIndex: 1,
    metaphorHint: '已经明确知道“第一次拿走 1 个红球且不放回”，现在袋子里还剩几个红球、总共几个球？直接一除就是条件概率！',
    explanation:
      '用“缩小样本空间法”最直观：第一次摸出 $1$ 个红球且不放回后，袋中剩余 $2$ 红 $2$ 白共 $4$ 个球，故第二次摸到红球的条件概率为 $P(B\\mid A)=\\frac{2}{4}=\\frac{1}{2}$。',
    modelTag: '一数母题 · 条件概率缩小样本空间法',
    steps: [
      '第一步：设事件 $A$ 为“第一次摸红球”，事件 $B$ 为“第二次摸红球”，求 $P(B\\mid A)$。',
      '第二步：条件 $A$ 已发生且不放回，袋中剩余球数为 $3-1=2$ 红、$2$ 白，共计 $4$ 球。',
      '第三步：在剩余 $4$ 球中摸到红球的概率为 $\\frac{2}{4}=\\frac{1}{2}$（公式验算：$\\frac{P(AB)}{P(A)}=\\frac{(3/5)(2/4)}{3/5}=\\frac{1}{2}$），选 B。',
    ],
    pitfalls:
      '选项 A 算成了积事件概率 $P(AB)=\\frac{3}{5}\\times\\frac{2}{4}=\\frac{3}{10}$（这是“两次都摸红球”而非条件概率）；选项 C 是按有放回算的 $\\frac{3}{5}$；选项 D 分母忘减 $1$ 算成 $\\frac{2}{5}$。',
    takeaway: '求条件概率 $P(B\\mid A)$ 优先缩小样本空间，搞不清再套公式 $\\frac{P(AB)}{P(A)}$。',
  },
  {
    id: 'math-q69',
    subjectId: 'math',
    chapterId: 'math-13',
    topic: '超几何分布 · 不放回抽样组合计数',
    difficulty: 2,
    prompt: '盒中装有 6 件产品，其中 4 件正品、2 件次品。现一次性随机抽取 2 件，则恰抽到 1 件次品的概率为？',
    options: ['4/15', '8/15', '2/5', '7/15'],
    correctIndex: 1,
    metaphorHint: '一次性抽 2 件就是不放回抽样（超几何分布）：分子是“4 正选 1 × 2 次选 1”，分母是“6 件选 2”！',
    explanation:
      '从 $6$ 件产品中任取 $2$ 件共有 $\\mathrm{C}_6^2=15$ 种等可能取法；恰抽到 $1$ 件次品即 $1$ 正 $1$ 次，共有 $\\mathrm{C}_4^1\\mathrm{C}_2^1=4\\times 2=8$ 种取法，故所求概率为 $\\frac{8}{15}$。',
    modelTag: '一数母题 · 超几何分布概率计算',
    steps: [
      '第一步：算样本空间总组合数——从 $6$ 件中任抽 $2$ 件，共有 $\\mathrm{C}_6^2=\\frac{6\\times 5}{2}=15$ 种。',
      '第二步：算目标事件组合数——从 $4$ 正中选 $1$ 件、从 $2$ 次中选 $1$ 件，共有 $\\mathrm{C}_4^1\\cdot\\mathrm{C}_2^1=4\\times 2=8$ 种。',
      '第三步：作商得概率 $P=\\frac{8}{15}$，选 B。',
    ],
    pitfalls:
      '选项 A 分子漏乘了 $\\mathrm{C}_2^1=2$ 错算成 $\\frac{4}{15}$；若误把一次性不放回抽样当成有放回二项分布，则会错算成 $\\mathrm{C}_2^1\\cdot\\frac{2}{3}\\cdot\\frac{1}{3}=\\frac{4}{9}$！',
    takeaway: '一次性抽取若干件必是超几何分布：$P(X=k)=\\frac{\\mathrm{C}_M^k\\mathrm{C}_{N-M}^{n-k}}{\\mathrm{C}_N^n}$。',
  },

  // math-14 解答题第18题·解析几何（5题）
  {
    id: 'math-q70',
    subjectId: 'math',
    chapterId: 'math-14',
    topic: '椭圆标准方程求解（第 1 问必拿分）',
    difficulty: 2,
    prompt: '已知椭圆 C: x²/a² + y²/b² = 1 (a > b > 0) 的离心率 e = 1/2，且过点 (0, √3)，则椭圆 C 的标准方程为？',
    options: [
      'x²/4 + y²/3 = 1',
      'x²/3 + y²/4 = 1',
      'x²/12 + y²/3 = 1',
      'x²/6 + y²/3 = 1',
    ],
    correctIndex: 0,
    metaphorHint: '点 (0, √3) 刚好是椭圆的上顶点，直接送给你 b = √3！再结合 e = c/a = 1/2 和 a² = b² + c² 秒解 a²！',
    explanation:
      '椭圆过上顶点 $(0,\\sqrt{3})$ 直接得 $b=\\sqrt{3}\\Rightarrow b^2=3$；又 $e=\\frac{c}{a}=\\frac{1}{2}\\Rightarrow c=\\frac{a}{2}$，代入 $a^2=b^2+c^2$ 得 $\\frac{3}{4}a^2=3\\Rightarrow a^2=4$，故方程为 $\\frac{x^2}{4}+\\frac{y^2}{3}=1$。',
    modelTag: '一数母题 · 解析几何第1问求椭圆方程',
    steps: [
      '第一步：将点 $(0,\\sqrt{3})$ 代入标准方程，立得 $\\frac{3}{b^2}=1\\Rightarrow b^2=3$。',
      '第二步：用离心率平方二级结论 $e^2=1-\\frac{b^2}{a^2}$，代入 $e=\\frac{1}{2}$ 得 $\\frac{1}{4}=1-\\frac{3}{a^2}$。',
      '第三步：移项解得 $\\frac{3}{a^2}=\\frac{3}{4}\\Rightarrow a^2=4$，写出标准方程 $\\frac{x^2}{4}+\\frac{y^2}{3}=1$，选 A。',
    ],
    pitfalls:
      '选项 B 把 $a^2$ 与 $b^2$ 位置放反（违背题干 $a>b>0$ 焦点在 $x$ 轴）；选项 C 错把离心率当成了 $\\frac{b}{a}=\\frac{1}{2}$ 算出 $a^2=12$。记住解析几何大题第 1 问 5—6 分几乎纯送，必拿！',
    takeaway: '求椭圆方程优先联立 $e^2=1-\\frac{b^2}{a^2}$ 与顶点/过点条件，焦点轴看清再写分母。',
  },
  {
    id: 'math-q71',
    subjectId: 'math',
    chapterId: 'math-14',
    topic: '直线与抛物线联立 · 韦达定理弦长公式',
    difficulty: 2,
    prompt: '直线 y = x - 1 与抛物线 y² = 4x 相交于 A, B 两点，则弦长 |AB| 等于？',
    options: ['4', '4√2', '8', '8√2'],
    correctIndex: 2,
    metaphorHint: '把 y = x - 1 代进 y² = 4x 消掉 y，用韦达定理拿 x₁ + x₂ 和 x₁x₂，再套弦长公式 √(1 + k²) · √((x₁+x₂)² - 4x₁x₂)！',
    explanation:
      '联立 $y=x-1$ 与 $y^2=4x$ 得 $x^2-6x+1=0$，判别式 $\\Delta=32>0$，由韦达定理 $x_1+x_2=6,\\; x_1x_2=1$；代入弦长公式 $|AB|=\\sqrt{1+1^2}\\sqrt{6^2-4\\times 1}=\\sqrt{2}\\cdot\\sqrt{32}=8$。',
    modelTag: '一数母题 · 联立韦达定理求相交弦长',
    steps: [
      '第一步：联立消元——将 $y=x-1$ 代入 $y^2=4x$，展开整理得 $x^2-6x+1=0$（$\\Delta=36-4=32>0$）。',
      '第二步：写韦达定理：$x_1+x_2=6$，$x_1x_2=1$。',
      '第三步：套弦长通式 $|AB|=\\sqrt{1+k^2}\\sqrt{(x_1+x_2)^2-4x_1x_2}=\\sqrt{2}\\cdot\\sqrt{36-4}=\\sqrt{64}=8$，选 C。',
    ],
    pitfalls:
      '选项 B 漏乘了弦长公式最前面的斜率因子 $\\sqrt{1+k^2}=\\sqrt{2}$，只算出了 $|x_1-x_2|=4\\sqrt{2}$！本题直线恰过焦点 $(1,0)$，也可用 $x_1+x_2+p=6+2=8$ 交叉验算。',
    takeaway: '直线截圆锥曲线弦长通式 $|AB|=\\sqrt{1+k^2}\\sqrt{(x_1+x_2)^2-4x_1x_2}$，千万别漏 $\\sqrt{1+k^2}$。',
  },
  {
    id: 'math-q72',
    subjectId: 'math',
    chapterId: 'math-14',
    topic: '点差法 · 椭圆中点弦斜率',
    difficulty: 3,
    prompt: '已知椭圆 x²/16 + y²/4 = 1 的一条弦 AB 的中点为 M(2, 1)，则直线 AB 的斜率 k 等于？',
    options: ['-1/2', '1/2', '-2', '-1/4'],
    correctIndex: 0,
    metaphorHint: '看见“弦的中点 M”，立刻召唤解析几何大杀器——点差法！椭圆里 k_AB · k_OM = -b²/a²，三秒出答案！',
    explanation:
      '由椭圆中点弦点差法二级结论 $k_{AB}\\cdot k_{OM}=-\\frac{b^2}{a^2}$，其中 $a^2=16,\\; b^2=4,\\; k_{OM}=\\frac{1-0}{2-0}=\\frac{1}{2}$，代入得 $k_{AB}\\cdot\\frac{1}{2}=-\\frac{4}{16}=-\\frac{1}{4}$，解得 $k_{AB}=-\\frac{1}{2}$。',
    modelTag: '一数母题 · 点差法秒杀椭圆中点弦',
    steps: [
      '第一步：设 $A(x_1,y_1),B(x_2,y_2)$ 代入椭圆相减得 $\\frac{(x_1-x_2)(x_1+x_2)}{16}+\\frac{(y_1-y_2)(y_1+y_2)}{4}=0$。',
      '第二步：因中点为 $M(2,1)$，有 $x_1+x_2=4$、$y_1+y_2=2$，代入得 $\\frac{4(x_1-x_2)}{16}+\\frac{2(y_1-y_2)}{4}=0$。',
      '第三步：整理得 $\\frac{y_1-y_2}{x_1-x_2}=-\\frac{1}{2}$，即 $k_{AB}=-\\frac{1}{2}$（也可直套 $k_{AB}\\cdot k_{OM}=-\\frac{b^2}{a^2}$），选 A。',
    ],
    pitfalls:
      '选项 B 忘写椭圆点差法里的负号（正号 $\\frac{b^2}{a^2}$ 对应双曲线）；选项 D 直接把 $-\\frac{b^2}{a^2}=-\\frac{1}{4}$ 当成了 $k_{AB}$，忘了还要除以 $k_{OM}=\\frac{1}{2}$。',
    takeaway: '见弦中点请点差：椭圆 $k_{AB}\\cdot k_{OM}=-\\frac{b^2}{a^2}$，双曲线去负号，焦点在 $y$ 轴换 $-\\frac{a^2}{b^2}$。',
  },
  {
    id: 'math-q73',
    subjectId: 'math',
    chapterId: 'math-14',
    topic: '椭圆第一定义与焦点三角形周长',
    difficulty: 1,
    prompt: '已知 F₁, F₂ 是椭圆 x²/9 + y²/5 = 1 的左、右焦点，P 为椭圆上不在 x 轴上的任意一点，则 △PF₁F₂ 的周长等于？',
    options: ['6', '8', '10', '12'],
    correctIndex: 2,
    metaphorHint: '不管点 P 怎么跑，|PF₁| + |PF₂| 永远等于 2a，底边 |F₁F₂| 永远等于 2c，周长就是 2a + 2c！',
    explanation:
      '由椭圆标准方程知 $a^2=9\\Rightarrow a=3$，$b^2=5$，从而 $c=\\sqrt{a^2-b^2}=\\sqrt{9-5}=2$。由椭圆第一定义，$|PF_1|+|PF_2|=2a=6$，焦距 $|F_1F_2|=2c=4$，故周长为 $2a+2c=10$。',
    modelTag: '一数母题 · 椭圆焦点三角形周长定值',
    steps: [
      '第一步：提取基本量 $a^2=9\\Rightarrow a=3$，$c^2=9-5=4\\Rightarrow c=2$。',
      '第二步：由椭圆定义写出三条边长之和：$|PF_1|+|PF_2|+|F_1F_2|=2a+2c$。',
      '第三步：代入计算 $2\\times 3+2\\times 2=6+4=10$，选 C。',
    ],
    pitfalls:
      '选项 A 只算了 $|PF_1|+|PF_2|=2a=6$，漏掉了三角形第三条边焦距 $2c=4$；选项 B 错把 $a+c=5$ 或 $2c$ 算错了。记住凡是过焦点的三角形周长先往 $2a$ 定义上靠！',
    takeaway: '椭圆焦点三角形 $\\triangle PF_1F_2$ 周长恒为定值 $2a+2c$，过一焦点弦构成的三角形周长恒为 $4a$。',
  },
  {
    id: 'math-q74',
    subjectId: 'math',
    chapterId: 'math-14',
    topic: '解析几何防漏斜率设线技巧',
    difficulty: 2,
    prompt: '在解答题第 18 题中，已知直线 l 过定点 (1, 0) 且与抛物线 y² = 4x 相交于两点。为了避免单独讨论“斜率不存在”且简化联立消元，最推荐设直线 l 的方程为？',
    options: ['y = kx + 1', 'x = my + 1', 'y = k(x + 1)', 'x/a + y/b = 1'],
    correctIndex: 1,
    metaphorHint: '常规设 y = k(x - 1) 不仅要分类讨论斜率不存在，代入 y² = 4x 还会平方出分数！反过来设 x = my + 1，一次搞定还不漏竖直线！',
    explanation:
      '设反斜率形式 $x=my+1$：首先它涵盖垂直于 $x$ 轴（斜率不存在，即 $m=0$ 对应 $x=1$）的直线，只需注意不表示水平线 $y=0$（与抛物线仅交于一点天然排除）；其次代入 $y^2=4x$ 直接得 $y^2-4my-4=0$，计算极简。',
    modelTag: '一数大题通法 · 过 x 轴定点反斜率设线法',
    steps: [
      '第一步：确认定点 $(1,0)$ 在 $x$ 轴上，写出反斜率方程 $x=my+1$（当 $y=0$ 时 $x=1$，恒过定点）。',
      '第二步：核验特殊直线——$m=0$ 即竖直线 $x=1$ 已包含在内；而水平线 $y=0$ 与 $y^2=4x$ 仅一个交点，不合题意，故完全无需分类讨论！',
      '第三步：代入抛物线 $y^2=4(my+1)\\Rightarrow y^2-4my-4=0$，首项系数恒为 $1$ 且 $\\Delta=16m^2+16>0$，选 B。',
    ],
    pitfalls:
      '选项 A、C 连过点 $(1,0)$ 的坐标都代错了（代入 $x=1,y=0$ 不成立）；如果硬设 $y=k(x-1)$ 而不讨论 $k$ 不存在，解答题会直接扣 $1\\sim 2$ 分且消元计算量翻倍。',
    takeaway: '直线过 $x$ 轴定点 $(t,0)$ 优先设 $x=my+t$，免讨论竖直线且代入 $y^2=2px$ 一秒消元。',
  },

  // math-15 解答题第19题·导数（5题）
  {
    id: 'math-q75',
    subjectId: 'math',
    chapterId: 'math-15',
    topic: '导数大题第 1 问 · 含对数函数单调区间',
    difficulty: 2,
    prompt: '函数 f(x) = x - ln x 的单调递减区间是？',
    options: ['(-∞, 1)', '(0, 1)', '(1, +∞)', '(0, e)'],
    correctIndex: 1,
    metaphorHint: '导数大题头号铁律：见到 ln x 先写定义域 x > 0！再求导令 f\'(x) < 0，答案一定要截在 (0, +∞) 里面！',
    explanation:
      '先求定义域为 $(0,+\\infty)$。求导得 $f\'(x)=1-\\frac{1}{x}=\\frac{x-1}{x}$；因分母 $x>0$，令 $f\'(x)<0$ 即分子 $x-1<0$，结合定义域解得单调递减区间为 $(0,1)$。',
    modelTag: '一数母题 · 导数求单调区间（定义域优先）',
    steps: [
      '第一步：先写定义域——因含 $\\ln x$，必须满足 $x\\in(0,+\\infty)$。',
      '第二步：求导并通分：$f\'(x)=1-\\frac{1}{x}=\\frac{x-1}{x}$。',
      '第三步：在 $x>0$ 前提下解 $f\'(x)<0\\Leftrightarrow x-1<0\\Leftrightarrow 0<x<1$，故递减区间为 $(0,1)$，选 B。',
    ],
    pitfalls:
      '选项 A 是导数题排名第一的“定义域忘写”惨案：只解了 $x-1<0$ 就直接写 $(-\\infty,1)$；选项 C 是单调递增区间而非递减区间。',
    takeaway: '导数大题第一行必写“函数定义域为……”，求导后先通分再看分子正负。',
  },
  {
    id: 'math-q76',
    subjectId: 'math',
    chapterId: 'math-15',
    topic: '三次函数求极小值（先增后减极大，先减后增极小）',
    difficulty: 2,
    prompt: '函数 f(x) = x³ - 3x + 1 的极小值是？',
    options: ['-1', '1', '3', '-3'],
    correctIndex: 0,
    metaphorHint: '求导解出两个驻点 x = -1 和 x = 1，画出导数正负草图：先减后增的谷底才是极小值点，最后别忘代回原函数 f(x)！',
    explanation:
      '求导得 $f\'(x)=3x^2-3=3(x+1)(x-1)$。令 $f\'(x)=0$ 得 $x=-1$ 或 $x=1$。当 $x\\in(-1,1)$ 时 $f\'(x)<0$ 递减，当 $x\\in(1,+\\infty)$ 时 $f\'(x)>0$ 递增，故在 $x=1$ 处取得极小值 $f(1)=1-3+1=-1$。',
    modelTag: '一数母题 · 三次函数极值点与极值计算',
    steps: [
      '第一步：求导并因式分解：$f\'(x)=3x^2-3=3(x+1)(x-1)$，零点为 $x=-1$ 和 $x=1$。',
      '第二步：判导数符号变化——$(-\\infty,-1)$ 正（增），$(-1,1)$ 负（减），$(1,+\\infty)$ 正（增）。',
      '第三步：“先减后增”在 $x=1$ 处取极小值，代入原函数 $f(1)=1^3-3\\times 1+1=-1$，选 A。',
    ],
    pitfalls:
      '选项 B 答成了极小值点 $x=1$（审题区分“极值点”是横坐标 $x$，“极值”是纵坐标 $f(x)$！）；选项 C 算成了极大值 $f(-1)=(-1)^3-3(-1)+1=3$。',
    takeaway: '极值点是 $x$，极值是 $f(x)$；左负右正为极小，左正右负为极大。',
  },
  {
    id: 'math-q77',
    subjectId: 'math',
    chapterId: 'math-15',
    topic: '乘积求导法则 · 高频压轴母函数 xeˣ',
    difficulty: 2,
    prompt: '函数 f(x) = x eˣ 的导函数 f\'(x) 等于？',
    options: ['eˣ', 'x eˣ', '(x + 1)eˣ', '(x - 1)eˣ'],
    correctIndex: 2,
    metaphorHint: '两个函数相乘求导，记住口诀“前导后不导 + 前不导后导”，绝对不能分别求导直接乘起来！',
    explanation:
      '套用乘积求导法则 $(uv)\'=u\'v+uv\'$，这里 $u=x,\\; v=e^x$，则 $f\'(x)=(x)\'e^x+x(e^x)\'=1\\cdot e^x+x e^x=(x+1)e^x$。',
    modelTag: '一数母题 · 乘积求导与同构核心函数 xeˣ',
    steps: [
      '第一步：明确 $f(x)=x\\cdot e^x$ 是两函数乘积，套用 $(uv)\'=u\'v+uv\'$。',
      '第二步：逐项求导：$(x)\'e^x+x(e^x)\'=1\\cdot e^x+x\\cdot e^x$。',
      '第三步：提取公因式 $e^x$ 化简得 $(x+1)e^x$，选 C。',
    ],
    pitfalls:
      '选项 A 犯了零基础最致命的求导错——误套 $(uv)\'=u\'v\'$ 算成了 $1\\cdot e^x=e^x$；选项 D 错把加号写成了减号（减号属于商式求导）。',
    takeaway: '乘积求导“前导后不动，加前不动后导”；记住 $(xe^x)\'=(x+1)e^x$ 是导数压轴高频构件。',
  },
  {
    id: 'math-q78',
    subjectId: 'math',
    chapterId: 'math-15',
    topic: '恒成立问题 · 分离参数转最值',
    difficulty: 2,
    prompt: '若对任意 x > 0，不等式 a ≤ x + 1/x 恒成立，则实数 a 的取值范围是？',
    options: ['a ≤ 2', 'a ≥ 2', 'a < 2', 'a ≤ 1'],
    correctIndex: 0,
    metaphorHint: '要让 a 永远小于等于右边的所有值，a 只需要比右边的“最矮个子（最小值）”还要矮或者一样高就行！',
    explanation:
      '不等式 $a\\le x+\\frac{1}{x}$ 对 $x>0$ 恒成立等价于 $a\\le\\left(x+\\frac{1}{x}\\right)_{\\min}$。由对勾函数单调性（或求导 $g\'(x)=1-\\frac{1}{x^2}$）知最小值为 $g(1)=2$，故 $a\\le 2$。',
    modelTag: '一数母题 · 恒成立分离参数转最值模型',
    steps: [
      '第一步：参数 $a$ 已独立在左侧，直接转化为最值问题：$a\\le g(x)_{\\min}$，其中 $g(x)=x+\\frac{1}{x}\\,(x>0)$。',
      '第二步：求 $g(x)$ 最小值——求导 $g\'(x)=1-\\frac{1}{x^2}=\\frac{x^2-1}{x^2}$，在 $(0,1)$ 递减、$(1,+\\infty)$ 递增，故 $g(x)_{\\min}=g(1)=1+1=2$。',
      '第三步：得 $a\\le 2$（当 $a=2$ 时 $2\\le x+\\frac{1}{x}$ 依然恒成立，故取等号），选 A。',
    ],
    pitfalls:
      '选项 C 漏掉了等号（当且仅当原题为严格不等式 $a<x+\\frac{1}{x}$ 且最小值能取到时才填 $a<2$）；选项 B 把方向写反了。',
    takeaway: '恒成立转最值：“小于等于恒成立，小于等于最小值；大于等于恒成立，大于等于最大值”。',
  },
  {
    id: 'math-q79',
    subjectId: 'math',
    chapterId: 'math-15',
    topic: '已知单调性求参数范围（含端点等号检验）',
    difficulty: 3,
    prompt: '已知函数 f(x) = ln x - ax，若 f(x) 在 (0, +∞) 上单调递增，则实数 a 的取值范围是？',
    options: ['a < 0', 'a ≤ 0', 'a ≥ 0', 'a ≤ 1'],
    correctIndex: 1,
    metaphorHint: '函数递增等价于导数 f\'(x) ≥ 0 恒成立！分离出 a ≤ 1/x，当 x 跑到正无穷大时 1/x 无限逼近 0，那 a 能不能刚好等于 0？代入验一下！',
    explanation:
      '函数 $f(x)$ 在 $(0,+\\infty)$ 递增等价于 $f\'(x)=\\frac{1}{x}-a\\ge 0$ 对所有 $x>0$ 恒成立，即 $a\\le\\frac{1}{x}$ 恒成立。因 $x>0$ 时 $\\frac{1}{x}\\in(0,+\\infty)$ 下确界为 $0$，且 $a=0$ 时 $f\'(x)=\\frac{1}{x}>0$ 满足题意，故 $a\\le 0$。',
    modelTag: '一数母题 · 已知单调性参变分离与临界验等',
    steps: [
      '第一步：翻译单调递增条件为导数恒非负：$f\'(x)=\\frac{1}{x}-a\\ge 0$ 对任意 $x\\in(0,+\\infty)$ 恒成立。',
      '第二步：分离参数得 $a\\le\\frac{1}{x}$ 对所有 $x>0$ 恒成立。',
      '第三步：求右边范围——当 $x\\to+\\infty$ 时 $\\frac{1}{x}\\to 0^+$，故 $a\\le 0$；单独检验 $a=0$ 时 $f(x)=\\ln x$ 在 $(0,+\\infty)$ 严格递增成立，选 B。',
    ],
    pitfalls:
      '选项 A 是高考最隐蔽的边界扣分坑：看到 $\\frac{1}{x}>0$ 就误以为 $a$ 也只能严格小于 $0$，忘了检验临界值 $a=0$ 时 $0<\\frac{1}{x}$ 照样恒成立！',
    takeaway: '已知单调求参先列 $f\'(x)\\ge 0$（或 $\\le 0$），分离参数后对临界端点必须单独代回检验。',
  },

  // math-16 真题套题训练册·总纲（4题）
  {
    id: 'math-q80',
    subjectId: 'math',
    chapterId: 'math-16',
    topic: '选填提速 · 常数列特值秒杀抽象数列',
    difficulty: 1,
    prompt: '已知等差数列 {aₙ} 满足 a₁ + a₃ + a₅ = 9，则 a₃ 等于？（用“常数列特值法” 3 秒验证）',
    options: ['2', '3', '4', '9'],
    correctIndex: 1,
    metaphorHint: '题目没限定公差 d 不能为 0！直接把所有项都设成一样的常数 c，3c = 9，一秒秒杀！',
    explanation:
      '通法：由等差性质 $a_1+a_5=2a_3$ 得 $3a_3=9\\Rightarrow a_3=3$。考场特值提速法：由于题干对任意满足条件的等差数列结论唯一，取公差 $d=0$ 的常数列 $a_n=3$，立得 $a_3=3$。',
    modelTag: '一数考场技 · 常数列特值法秒杀选填',
    steps: [
      '第一步：判断是否可用特值法——题目只说 $\\{a_n\\}$ 是等差数列，未禁止公差 $d=0$，且答案为定值。',
      '第二步：取特殊等差数列（常数列 $a_1=a_3=a_5=c$），代入 $3c=9$ 得 $c=3$。',
      '第三步：通法交叉复核——$a_1+a_5=2a_3\\Rightarrow 3a_3=9\\Rightarrow a_3=3$，稳选 B。',
    ],
    pitfalls:
      '用特值法时唯一禁忌是违反题干隐藏限制（例如题目若写“公差不为 $0$ 的等差数列”或“各项互不相等”时就不能取常数列，应改取公差 $d=1$ 的具体数列）。',
    takeaway: '选填遇抽象等差/等比且答案为定值，优先试常数列或 $d=1$ 具体数列秒杀与验算。',
  },
  {
    id: 'math-q81',
    subjectId: 'math',
    chapterId: 'math-16',
    topic: '选填提速 · 函数图像识别三步排除法',
    difficulty: 2,
    prompt: '要在选择题中快速识别函数 f(x) = x / (eˣ + e⁻ˣ) 的大致图像，最省时且零失误的排查顺序是？',
    options: [
      '直接求二阶导数精确计算所有凹凸拐点',
      '先判定义域与奇偶性排掉两项，再看特殊点正负与 x → +∞ 极限趋势',
      '连续代入 10 个小数在草稿纸上描点连线',
      '只算出 f(0) = 0 就直接蒙选答案',
    ],
    correctIndex: 1,
    metaphorHint: '认图像题根本不用求导画全图！先看奇偶性干掉一半，再代个 x = 1 看正负，最后看 x 很大时往哪儿跑，三斧子搞定！',
    explanation:
      '对 $f(x)=\\frac{x}{e^x+e^{-x}}$：第一步，$f(-x)=-f(x)$ 为奇函数（关于原点对称，排除偶函数图像）；第二步，$x>0$ 时分子分母均正故图像在 $x$ 轴上方；第三步，$x\\to+\\infty$ 时分母指数增速远快于分子，$f(x)\\to 0^+$，三步唯一锁答案。',
    modelTag: '一数考场技 · 函数图像“奇偶—特值—趋势”三步排除',
    steps: [
      '第一步：看定义域与奇偶性——$x\\in\\mathbb{R}$ 且 $f(-x)=\\frac{-x}{e^{-x}+e^x}=-f(x)$，奇函数关于原点对称。',
      '第二步：代特殊点定符号——取 $x=1$ 得 $f(1)=\\frac{1}{e+e^{-1}}>0$，确认第一象限图像在 $x$ 轴上方。',
      '第三步：看无穷远趋势——指数爆炸远快于一次幂，$x\\to+\\infty$ 时 $f(x)\\to 0^+$，瞬间锁定唯一图像，选 B。',
    ],
    pitfalls:
      '选项 A 求导画凹凸极其耗费考场时间，5 分题可能拖掉 6 分钟；选项 D 只看 $f(0)=0$ 通常 4 个选项全过原点根本排不掉。牢记增速层级：$e^x \\gg x^n \\gg \\ln x$！',
    takeaway: '认图像三板斧：一定定义域奇偶，二代特值看正负，三看无穷增速趋势。',
  },
  {
    id: 'math-q82',
    subjectId: 'math',
    chapterId: 'math-16',
    topic: '解答题踩分点 · 过程分最大化模板',
    difficulty: 1,
    prompt: '在新高考数学解答题阅卷中，若第 16 题（立体几何）第 (2) 问最后一步算术没来得及化简完，下列哪种书写最能稳拿绝大部分过程分？',
    options: [
      '把草稿纸上的涂改演算原封不动乱抄上去',
      '规范证明垂直后建系，清晰写出关键点坐标、向量坐标、法向量方程组与夹角公式',
      '只写一个凭感觉猜出来的最终数值',
      '既然算不完就整问留白节省笔墨',
    ],
    correctIndex: 1,
    metaphorHint: '高考大题是“按踩分点分段给分”的！哪怕最后一步算错，建系、点坐标、法向量、公式每一步都是实打实的真金白银！',
    explanation:
      '新高考解答题严格实行分步采点给分：以立体几何第 (2) 问（约 9 分）为例，证明垂直建系、标出关键点与向量坐标、正确解出法向量、写出线面角/二面角向量公式往往就占 7—8 分，规范分步书写可极大化得分。',
    modelTag: '一数考场技 · 解答题分步踩分书写规范',
    steps: [
      '第一步：先写建系依据（如“由第 (1) 问知 $PA,AB,AD$ 两两垂直，以 $A$ 为原点建系”）。',
      '第二步：另起一行清晰列点坐标与边向量坐标，再规范列出两法向量方程组与结果。',
      '第三步：将夹角公式独立成行写出并代入数值，即便时间不足也能保住 80% 以上过程分，选 B。',
    ],
    pitfalls:
      '选项 C 蒙对答案无过程几乎得 0 分，蒙错更是全军覆没；选项 A 字迹混乱且把公式埋在涂改堆里，极易让高速阅卷老师漏掉踩分点。',
    takeaway: '大题绝不交白卷：核心定理、建系坐标、联立判别式与公式独立成行，步步皆分数。',
  },
  {
    id: 'math-q83',
    subjectId: 'math',
    chapterId: 'math-16',
    topic: '120 分钟考场限时分配红线',
    difficulty: 1,
    prompt: '按新高考数学 120 分钟实战节奏，完成全部 14 道选填题（单选 8 + 多选 3 + 填空 3）最建议控制在多长时间以内，以确保 5 道解答题发挥稳定？',
    options: ['20 分钟以内', '45—55 分钟左右', '90 分钟左右', '110 分钟左右'],
    correctIndex: 1,
    metaphorHint: '14 道选填占 73 分，5 道大题占 77 分，几乎各占半壁江山！选填绝不能超过 55 分钟，必须留足 65 分钟以上写大题！',
    explanation:
      '120 分钟分配中，选填 14 题（73 分）控制在 $45\\sim 55$ 分钟（单选 1—7、多选 9—10、填空 12—13 优先速战，压轴选填卡壳 3 分钟先跳过），为 77 分解答题和复查留出 $65\\sim 75$ 分钟是最稳健的高分节奏。',
    modelTag: '一数考场技 · 120分钟全卷时间切块法',
    steps: [
      '第一步：前 $45\\sim 55$ 分钟主攻选填 14 题，前 5 单选力争 $10$ 分钟内稳准拿下。',
      '第二步：用 $35\\sim 40$ 分钟拿下解答题 15、16、17 题（43 分大头），用 $20\\sim 25$ 分钟攻克 18、19 题第 1 问及能力所及的第 2 问。',
      '第三步：预留 $5\\sim 10$ 分钟核对答题卡填涂与前 5 题送分计算，选 B。',
    ],
    pitfalls:
      '选项 A 过于仓促极易在集合、复数、向量处低级算错；选项 C、D 属于典型“选填恋战症”，导致 15、16、17 题明明会做却只能草草收尾丢掉 30+ 分。',
    takeaway: '选填 $50$ 分钟封顶，单题卡壳超 $3$ 分钟果断做记号跳题，保住前三道大题基本盘。',
  },

  // math-17 错题整理模板（4题：四大高频易错坑深度辨析）
  {
    id: 'math-q84',
    subjectId: 'math',
    chapterId: 'math-17',
    topic: '高频错因① · 集合包含关系漏掉空集 ∅',
    difficulty: 3,
    prompt: '已知集合 A = {x | 1 ≤ x ≤ 3}，B = {x | mx = 1}，若 B ⊆ A，则实数 m 的取值集合是？',
    options: ['[1/3, 1]', '{0} ∪ [1/3, 1]', '[1, 3]', '(0, 1]'],
    correctIndex: 1,
    metaphorHint: '看见“B ⊆ A”且 B 带有参数 m，脑子里立刻拉响红色警报：B 能不能是空集 ∅？！试试 m = 0！',
    explanation:
      '空集是任何集合的子集，必须优先分类讨论 $B=\\varnothing$：当 $m=0$ 时方程 $0\\cdot x=1$ 无解，$B=\\varnothing\\subseteq A$ 成立；当 $m\\neq 0$ 时 $B=\\{\\frac{1}{m}\\}\\subseteq A\\Leftrightarrow 1\\le\\frac{1}{m}\\le 3\\Leftrightarrow \\frac{1}{3}\\le m\\le 1$。综上得 $\\{0\\}\\cup[\\frac{1}{3},1]$。',
    modelTag: '一数避坑 · 集合含参子集必验空集 ∅',
    steps: [
      '第一步：条件翻译——看到 $B\\subseteq A$，第一时间分“$B=\\varnothing$”和“$B\\neq\\varnothing$”两类讨论。',
      '第二步：当 $m=0$ 时，$0\\cdot x=1$ 无解，即 $B=\\varnothing$，满足 $\\varnothing\\subseteq A$，故 $m=0$ 符合题意！',
      '第三步：当 $m\\neq 0$ 时，$B=\\{\\frac{1}{m}\\}$，要使其落在 $[1,3]$ 内需 $1\\le\\frac{1}{m}\\le 3\\Rightarrow \\frac{1}{3}\\le m\\le 1$；合并两类得 $\\{0\\}\\cup[\\frac{1}{3},1]$，选 B。',
    ],
    pitfalls:
      '选项 A 是全国高中生重灾区：顺手把 $mx=1$ 两边直接除以 $m$，默认了 $m\\neq 0$ 而直接漏掉了空集对应的 $m=0$！以后写方程两边同除参数前，先问自己“参数等于 $0$ 行不行”。',
    takeaway: '见 $B\\subseteq A$ 或 $A\\cap B=B$ 含参数，第一行永远先写“①当 $B=\\varnothing$ 时”。',
  },
  {
    id: 'math-q85',
    subjectId: 'math',
    chapterId: 'math-17',
    topic: '高频错因② · 复合对数函数单调性忘先定定义域',
    difficulty: 2,
    prompt: '求函数 f(x) = ln(x² - 2x) 的单调递增区间时，某同学见内层 u = x² - 2x 对称轴为 x = 1，直接答 (1, +∞)。关于他的错因与正确答案，表述正确的是？',
    options: [
      '没错，单调递增区间就是 (1, +∞)',
      '忽略了对数真数大于 0 的定义域限制，正确递增区间是 (2, +∞)',
      '应当取对称轴左侧的 (-∞, 1)',
      '正确单调递增区间是 (0, 2)',
    ],
    correctIndex: 1,
    metaphorHint: '对数函数是挑食宝宝，肚子里的真数必须严格大于 0！在 [0, 2] 之间真数都是负数或 0，函数根本不存在！',
    explanation:
      '求复合对数函数单调区间必须“定义域优先”：由真数 $x^2-2x>0$ 解得定义域为 $(-\\infty,0)\\cup(2,+\\infty)$。外层 $\\ln u$ 单调递增，按“同增异减”，内层 $u=x^2-2x$ 在定义域内的递增区间仅为 $(2,+\\infty)$。',
    modelTag: '一数避坑 · 复合函数单调性定义域优先原则',
    steps: [
      '第一步：先求定义域——令真数 $x^2-2x=x(x-2)>0$，解得 $x<0$ 或 $x>2$。',
      '第二步：用“同增异减”——外层 $y=\\ln u$ 递增，故需内层二次函数 $u=x^2-2x$（对称轴 $x=1$，开口向上）也递增，即 $x>1$。',
      '第三步：与定义域取交集——$(1,+\\infty)\\cap\\big((-\\infty,0)\\cup(2,+\\infty)\\big)=(2,+\\infty)$，选 B。',
    ],
    pitfalls:
      '选项 A 漏算定义域把毫无意义的 $(1,2]$ 强行塞进了单调区间；选项 D 恰好取了真数小于 $0$ 的非法区间。记入错题本警句：一切函数性质题，第一行没写定义域绝不动笔！',
    takeaway: '复合函数“同增异减”必须在定义域内切分，先算真数大于零再谈单调性。',
  },
  {
    id: 'math-q86',
    subjectId: 'math',
    chapterId: 'math-17',
    topic: '高频错因③ · 等比数列求和忘分类讨论 q = 1',
    difficulty: 2,
    prompt: '已知等比数列 {aₙ} 的首项 a₁ = 2，公比为未知参数 q。在求前 n 项和 Sₙ 时，套用公式 Sₙ = a₁(1 - qⁿ)/(1 - q) 之前，必须先单独讨论哪种边界情况？',
    options: [
      'q = 0 的情况',
      'q = 1 的情况（此时 Sₙ = na₁ = 2n）',
      'q = -1 的情况',
      'n = 0 的情况',
    ],
    correctIndex: 1,
    metaphorHint: '盯着求和公式的分母 (1 - q)！一旦 q = 1，分母就变成 0 了，数学大厦直接塌房，所以必须先单独算 q = 1！',
    explanation:
      '等比数列前 $n$ 项和公式为分段形式：当 $q=1$ 时数列为常数列，$S_n=na_1=2n$；仅当 $q\\neq 1$ 时分母 $1-q\\neq 0$，才可使用 $S_n=\\frac{a_1(1-q^n)}{1-q}$。',
    modelTag: '一数避坑 · 等比数列求和公比分类讨论',
    steps: [
      '第一步：审视公式 $S_n=\\frac{a_1(1-q^n)}{1-q}$ 的成立条件——分母 $1-q\\neq 0$，即 $q\\neq 1$。',
      '第二步：当 $q=1$ 时，每一项都等于 $a_1=2$，此时直接得 $S_n=na_1=2n$。',
      '第三步：明确等比数列公比天然满足 $q\\neq 0$（排除 A），项数 $n\\in\\mathbb{N}^*$（排除 D），故必先讨论 $q=1$，选 B。',
    ],
    pitfalls:
      '选项 A 违背等比数列定义（等比数列任意项与公比均不能为 $0$）；选项 C 的 $q=-1$ 可直接套入分式（分母 $1-(-1)=2\\neq 0$）。凡是含参等比求和不讨论 $q=1$，解答题必扣 2 分！',
    takeaway: '等比数列求和遇未知公比 $q$，条件反射先写“①当 $q=1$ 时 $S_n=na_1$；②当 $q\\neq 1$ 时……”。',
  },
  {
    id: 'math-q87',
    subjectId: 'math',
    chapterId: 'math-17',
    topic: '高频错因④ · 法向量夹角与锐二面角符号判定',
    difficulty: 2,
    prompt: '用空间向量法求两个平面的锐二面角时，算得两平面法向量的夹角余弦值为 cos⟨n₁, n₂⟩ = -3/5，则该锐二面角的余弦值应为？',
    options: ['-3/5', '3/5', '4/5', '-4/5'],
    correctIndex: 1,
    metaphorHint: '法向量朝里朝外是咱们自己随便赋正负号选出来的，所以算出的余弦可能带负号！题目要的是“锐二面角”，锐角的余弦必须是正的！',
    explanation:
      '两平面法向量的夹角 $\\langle\\vec{n_1},\\vec{n_2}\\rangle$ 与两平面所成二面角相等或互补，因此 $|\\cos\\theta|=|\\cos\\langle\\vec{n_1},\\vec{n_2}\\rangle|=\\frac{3}{5}$。由于题目明确求“锐二面角”，余弦值必为正，故为 $\\frac{3}{5}$。',
    modelTag: '一数避坑 · 法向量夹角转锐钝二面角符号',
    steps: [
      '第一步：明确关系——两法向量夹角与二面角相等或互补，余弦值绝对值相等，即 $|\\cos\\theta|=\\left|-\\frac{3}{5}\\right|=\\frac{3}{5}$。',
      '第二步：根据“锐二面角 $\\theta\\in(0,\\frac{\\pi}{2})$”判定余弦符号为正。',
      '第三步：确定锐二面角余弦值为 $\\frac{3}{5}$（若问正弦值才是 $\\frac{4}{5}$），选 B。',
    ],
    pitfalls:
      '选项 A 直接照抄了带负号的法向量余弦，忘记结合图形或题干“锐二面角”修正正负号；选项 C 错把余弦当成了正弦值 $\\sqrt{1-(-3/5)^2}=\\frac{4}{5}$。',
    takeaway: '法向量只定绝对值，锐二面角取正余弦、钝二面角取负余弦，切勿照抄法向符号。',
  },

  // math-18 训练卷1（对标2024新高考II卷风格，4题）
  {
    id: 'math-q88',
    subjectId: 'math',
    chapterId: 'math-18',
    topic: '训练卷 1 · 复数模长速算（对标 2024 II 卷）',
    difficulty: 1,
    prompt: '已知复数 z = -1 - i，则 |z| 等于？',
    options: ['0', '1', '√2', '2'],
    correctIndex: 2,
    metaphorHint: '实部是 -1，虚部也是 -1，平方后负号全变正：√((-1)² + (-1)²) = √2！',
    explanation:
      '复数 $z=-1-i$ 的实部 $a=-1$、虚部 $b=-1$，代入复数模长公式 $|z|=\\sqrt{a^2+b^2}=\\sqrt{(-1)^2+(-1)^2}=\\sqrt{1+1}=\\sqrt{2}$。',
    modelTag: '2024新高考II卷母题 · 复数求模送分题',
    steps: [
      '第一步：读出 $z=-1-i$ 的实部 $a=-1$ 与虚部 $b=-1$。',
      '第二步：代入模长公式 $|z|=\\sqrt{(-1)^2+(-1)^2}=\\sqrt{2}$，选 C。',
    ],
    pitfalls:
      '选项 D 算完 $1+1=2$ 忘记开根号；选项 A 错把平方当成直接相加或漏带括号把 $-1^2$ 算成 $-1$。开篇第 1 题力求 10 秒稳准拿 5 分！',
    takeaway: '复数求模负数平方必为正，$|\\pm 1\\pm i|=\\sqrt{2}$ 考场直接秒记。',
  },
  {
    id: 'math-q89',
    subjectId: 'math',
    chapterId: 'math-18',
    topic: '训练卷 1 · 向量垂直与模长平方联立（对标 2024 II 卷）',
    difficulty: 3,
    prompt: '已知向量 a, b 满足 |a| = 1，|a + 2b| = 2，且 (b - 2a) ⊥ b，则 |b| 等于？',
    options: ['1/2', '√2/2', '√3/2', '1'],
    correctIndex: 1,
    metaphorHint: '两把钥匙一起开锁：第一把由垂直点乘等于 0 算出 2a·b = |b|²；第二把把 |a + 2b| = 2 两边平方，把 4a·b 换掉就只剩 |b|² 了！',
    explanation:
      '由 $(\\vec{b}-2\\vec{a})\\perp\\vec{b}$ 得 $\\vec{b}^2-2\\vec{a}\\cdot\\vec{b}=0\\Rightarrow 2\\vec{a}\\cdot\\vec{b}=|\\vec{b}|^2$。再将 $|\\vec{a}+2\\vec{b}|=2$ 两边平方得 $|\\vec{a}|^2+4\\vec{a}\\cdot\\vec{b}+4|\\vec{b}|^2=4$，代入 $|\\vec{a}|=1$ 与 $4\\vec{a}\\cdot\\vec{b}=2|\\vec{b}|^2$ 得 $1+6|\\vec{b}|^2=4\\Rightarrow |\\vec{b}|^2=\\frac{1}{2}\\Rightarrow |\\vec{b}|=\\frac{\\sqrt{2}}{2}$。',
    modelTag: '2024新高考II卷母题 · 向量垂直与模长平方消元',
    steps: [
      '第一步：翻译垂直条件——$(\\vec{b}-2\\vec{a})\\cdot\\vec{b}=0\\Rightarrow |\\vec{b}|^2-2\\vec{a}\\cdot\\vec{b}=0\\Rightarrow 4\\vec{a}\\cdot\\vec{b}=2|\\vec{b}|^2$。',
      '第二步：将 $|\\vec{a}+2\\vec{b}|=2$ 两边平方展开：$|\\vec{a}|^2+4\\vec{a}\\cdot\\vec{b}+4|\\vec{b}|^2=4$。',
      '第三步：整体代入 $|\\vec{a}|=1$ 和 $4\\vec{a}\\cdot\\vec{b}=2|\\vec{b}|^2$，得 $1+2|\\vec{b}|^2+4|\\vec{b}|^2=4\\Rightarrow 6|\\vec{b}|^2=3\\Rightarrow |\\vec{b}|=\\frac{\\sqrt{2}}{2}$，选 B。',
    ],
    pitfalls:
      '选项 A 算出 $|\\vec{b}|^2=\\frac{1}{2}$ 后忘记开根号直接选了 $\\frac{1}{2}$！此外展开 $|\\vec{a}+2\\vec{b}|^2$ 时常有人漏把系数 $2$ 平方成 $4|\\vec{b}|^2$，务必写全完全平方三项。',
    takeaway: '无坐标向量题两件套：遇垂直写点乘为零，遇和差模长立刻两边平方消点乘。',
  },
  {
    id: 'math-q90',
    subjectId: 'math',
    chapterId: 'math-18',
    topic: '训练卷 1 · 等差数列基本量方程组（对标 2024 II 卷）',
    difficulty: 2,
    prompt: '记 Sₙ 为等差数列 {aₙ} 的前 n 项和。若 a₃ + a₄ = 7，3a₂ + a₅ = 5，则 S₁₀ 等于？',
    options: ['85', '90', '95', '100'],
    correctIndex: 2,
    metaphorHint: '下标凑不出对称就用一数最稳的“基本量通法”：把所有项全换成首项 a₁ 和公差 d，解二元一次方程组，再套 S₁₀ 公式！',
    explanation:
      '设公差为 $d$，化基本量得 $2a_1+5d=7$ 与 $4a_1+7d=5$。第一式乘 $2$ 减第二式得 $3d=9\\Rightarrow d=3$，代回得 $a_1=-4$；从而 $S_{10}=10a_1+\\frac{10\\times 9}{2}d=-40+135=95$。',
    modelTag: '2024新高考II卷母题 · 等差基本量消元求前 n 项和',
    steps: [
      '第一步：全化为 $a_1,d$——由 $a_3+a_4=7$ 得 $2a_1+5d=7$；由 $3a_2+a_5=5$ 得 $3(a_1+d)+(a_1+4d)=4a_1+7d=5$。',
      '第二步：消元求解——$(2a_1+5d)\\times 2-(4a_1+7d)=14-5\\Rightarrow 3d=9\\Rightarrow d=3$，代回得 $2a_1+15=7\\Rightarrow a_1=-4$。',
      '第三步：代入求和公式 $S_{10}=10\\times(-4)+\\frac{10\\times 9}{2}\\times 3=-40+135=95$，选 C。',
    ],
    pitfalls:
      '解方程组后最常见失误是 $S_{10}=10a_1+45d$ 里的 $45$ 算成 $50$，或 $a_1=-4$ 漏掉负号。建议解出 $a_1=-4,d=3$ 后顺手代回原题验证 $a_3+a_4=2+5=7$ 再算和！',
    takeaway: '数列凑不出下标性质别硬凑，统一化成 $(a_1,d)$ 列二元方程组永远 100% 稳解。',
  },
  {
    id: 'math-q91',
    subjectId: 'math',
    chapterId: 'math-18',
    topic: '训练卷 1 · 三角和积平方求 sin 2α',
    difficulty: 2,
    prompt: '已知 sin α + cos α = 1/2，则 sin 2α 的值等于？',
    options: ['-3/4', '3/4', '-1/4', '1/2'],
    correctIndex: 0,
    metaphorHint: '看见 sin α + cos α 和 sin 2α 同框，二话不说把已知等式两边同时平方！左边立刻炸出 1 + sin 2α！',
    explanation:
      '将 $\\sin\\alpha+\\cos\\alpha=\\frac{1}{2}$ 两边同时平方得 $\\sin^2\\alpha+2\\sin\\alpha\\cos\\alpha+\\cos^2\\alpha=\\frac{1}{4}$，即 $1+\\sin 2\\alpha=\\frac{1}{4}$，移项解得 $\\sin 2\\alpha=-\\frac{3}{4}$。',
    modelTag: '一数母题 · 正余弦和差平方法求二倍角',
    steps: [
      '第一步：对已知式两边平方：$(\\sin\\alpha+\\cos\\alpha)^2=\\left(\\frac{1}{2}\\right)^2=\\frac{1}{4}$。',
      '第二步：展开左边并利用 $\\sin^2\\alpha+\\cos^2\\alpha=1$ 与 $2\\sin\\alpha\\cos\\alpha=\\sin 2\\alpha$，化为 $1+\\sin 2\\alpha=\\frac{1}{4}$。',
      '第三步：移项得 $\\sin 2\\alpha=\\frac{1}{4}-1=-\\frac{3}{4}$，选 A。',
    ],
    pitfalls:
      '选项 B 移项符号算反成 $1-\\frac{1}{4}=\\frac{3}{4}$；选项 C 忘记右边 $\\frac{1}{2}$ 也要平方，算成了 $\\frac{1}{2}-1$（错得更离谱）。两边平方时等号右侧千万别漏平方！',
    takeaway: '见 $\\sin\\alpha\\pm\\cos\\alpha$ 与 $\\sin 2\\alpha$ 立刻平方：$(\\sin\\alpha\\pm\\cos\\alpha)^2=1\\pm\\sin 2\\alpha$。',
  },

  // math-19 训练卷2（对标2023新高考II卷风格，4题）
  {
    id: 'math-q92',
    subjectId: 'math',
    chapterId: 'math-19',
    topic: '训练卷 2 · 含参集合包含关系与代回验互异（对标 2023 II 卷）',
    difficulty: 2,
    prompt: '设集合 A = {0, -a}，B = {1, a - 2, 2a - 2}，若 A ⊆ B，则实数 a 等于？',
    options: ['2', '1', '2/3', '-1'],
    correctIndex: 1,
    metaphorHint: '0 肯定在 B 里面，所以要么 a - 2 = 0（a = 2），要么 2a - 2 = 0（a = 1）！把这两个候选值逐个代回检验 -a 在不在 B 里！',
    explanation:
      '由 $A\\subseteq B$ 且 $0\\in A$，必有 $0\\in B$，故 $a-2=0$ 或 $2a-2=0$。若 $a=2$，则 $A=\\{0,-2\\},B=\\{1,0,2\\}$，$-2\\notin B$ 舍去；若 $a=1$，则 $A=\\{0,-1\\},B=\\{1,-1,0\\}$ 满足 $A\\subseteq B$，故 $a=1$。',
    modelTag: '2023新高考II卷母题 · 集合含参分类与代回检验',
    steps: [
      '第一步：找确定元素突破口——$0\\in A$ 且 $A\\subseteq B$，必有 $a-2=0$ 或 $2a-2=0$，解出候选值 $a=2$ 或 $a=1$。',
      '第二步：检验 $a=2$——此时 $A=\\{0,-2\\}$，$B=\\{1,0,2\\}$，$-2\\notin B$，不满足 $A\\subseteq B$，舍去。',
      '第三步：检验 $a=1$——此时 $A=\\{0,-1\\}$，$B=\\{1,-1,0\\}$，元素互异且 $A\\subseteq B$ 成立，选 B。',
    ],
    pitfalls:
      '选项 A 是未代回检验就急着选的典型增根坑！零基础做含参选择题还可以直接把 4 个选项逐一代入集合 $A,B$ 肉眼核对，十拿九稳零失误。',
    takeaway: '含参集合求出候选解后，必须代回检验“包含关系”与“元素互异性”双达标。',
  },
  {
    id: 'math-q93',
    subjectId: 'math',
    chapterId: 'math-19',
    topic: '训练卷 2 · 奇偶函数乘积求参数（对标 2023 II 卷）',
    difficulty: 3,
    prompt: '若函数 f(x) = (x + a) · ln((2x - 1) / (2x + 1)) 为偶函数，则实数 a 等于？',
    options: ['-1', '0', '1/2', '1'],
    correctIndex: 1,
    metaphorHint: '先看后面那坨对数函数，把 x 换成 -x 分子分母刚好倒过来，取对数变负号——它是个奇函数！要让乘积变成偶函数，前面 (x + a) 也必须是奇函数！',
    explanation:
      '令 $g(x)=\\ln\\frac{2x-1}{2x+1}$，其定义域 $(-\\infty,-\\frac{1}{2})\\cup(\\frac{1}{2},+\\infty)$ 关于原点对称，且 $g(-x)=\\ln\\frac{-2x-1}{-2x+1}=\\ln\\frac{2x+1}{2x-1}=-g(x)$ 为奇函数。要使 $f(x)=(x+a)g(x)$ 为偶函数，因“奇$\\times$奇$=$偶”，需 $x+a$ 为奇函数，故 $a=0$。',
    modelTag: '2023新高考II卷母题 · 经典对数奇函数与奇偶乘积法',
    steps: [
      '第一步：识别后半部分 $g(x)=\\ln\\frac{2x-1}{2x+1}$ 的奇偶性：$g(-x)=\\ln\\frac{2x+1}{2x-1}=-\\ln\\frac{2x-1}{2x+1}=-g(x)$，为奇函数。',
      '第二步：根据“奇$\\times$奇$=$偶”，要使 $f(x)=(x+a)g(x)$ 为偶函数，则一次函数 $h(x)=x+a$ 必为奇函数。',
      '第三步：由 $h(-x)=-h(x)$ 得 $-x+a=-x-a\\Rightarrow a=0$（也可用特值 $f(1)=f(-1)$ 验证），选 B。',
    ],
    pitfalls:
      '本题若用特值法 $f(1)=f(-1)$ 检验需注意 $x$ 必须落在定义域 $|x|>\\frac{1}{2}$ 内（如取 $x=1$ 得 $(1+a)\\ln\\frac{1}{3}=(-1+a)\\ln 3\\Rightarrow -1-a=-1+a\\Rightarrow a=0$），切忌误代无意义的 $x=0$！',
    takeaway: '熟记高考常客奇函数 $\\ln\\frac{ax-b}{ax+b}$；遇奇偶求参优先拆因式用“奇$\\times$奇$=$偶”或代定义域内特值 $f(1)=\\pm f(-1)$。',
  },
  {
    id: 'math-q94',
    subjectId: 'math',
    chapterId: 'math-19',
    topic: '训练卷 2 · 圆锥侧面展开图与母线长',
    difficulty: 2,
    prompt: '已知圆锥的底面半径为 √2，其侧面展开图是一个半圆，则该圆锥的母线长 l 等于？',
    options: ['√2', '2√2', '4', '2'],
    correctIndex: 1,
    metaphorHint: '把圆锥侧面剪开摊平是一个半圆：半圆的弧长 πl 必须严丝合缝地绕底面圆一圈（2πr），所以 l = 2r！',
    explanation:
      '圆锥侧面展开扇形的半径即为母线长 $l$，半圆弧长为 $\\pi l$；它等于底面圆周长 $2\\pi r$，故 $\\pi l=2\\pi r\\Rightarrow l=2r=2\\sqrt{2}$。',
    modelTag: '一数母题 · 圆锥侧面展开弧长等于底面周长',
    steps: [
      '第一步：写出核心等量关系——侧面展开扇形弧长 $=$ 底面圆周长。',
      '第二步：半圆圆心角为 $\\pi$，弧长为 $\\pi l$；底面周长为 $2\\pi r$，故 $\\pi l=2\\pi r\\Rightarrow l=2r$。',
      '第三步：代入 $r=\\sqrt{2}$ 得母线长 $l=2\\sqrt{2}$，选 B。',
    ],
    pitfalls:
      '选项 A 错把半圆半径直接当成了底面半径；选项 D 把周长公式 $2\\pi r$ 错写成了面积公式 $\\pi r^2$。记住二级结论：侧面展开是半圆的圆锥，其轴截面必是等边三角形（$l=2r$）！',
    takeaway: '圆锥展开万能桥梁：$\\theta\\cdot l=2\\pi r$；展开为半圆时 $l=2r$，轴截面即正三角形。',
  },
  {
    id: 'math-q95',
    subjectId: 'math',
    chapterId: 'math-19',
    topic: '训练卷 2 · 直线截圆弦长（垂径定理几何法）',
    difficulty: 2,
    prompt: '直线 x + y - 2 = 0 与圆 x² + y² = 4 相交于 A, B 两点，则弦长 |AB| 等于？',
    options: ['√2', '2√2', '2', '4'],
    correctIndex: 1,
    metaphorHint: '算直线和圆的弦长千万别傻傻去联立！用几何垂径定理：算圆心到直线距离 d，再算 2√(r² - d²)，三步搞定！',
    explanation:
      '圆 $x^2+y^2=4$ 的圆心为 $(0,0)$、半径 $r=2$。圆心到直线 $x+y-2=0$ 的距离 $d=\\frac{|0+0-2|}{\\sqrt{1^2+1^2}}=\\sqrt{2}$，由垂径定理得弦长 $|AB|=2\\sqrt{r^2-d^2}=2\\sqrt{4-2}=2\\sqrt{2}$。',
    modelTag: '一数母题 · 直线截圆弦长垂径定理法',
    steps: [
      '第一步：读出圆心 $(0,0)$ 与半径 $r=\\sqrt{4}=2$。',
      '第二步：套点到直线距离公式算弦心距：$d=\\frac{|0+0-2|}{\\sqrt{1^2+1^2}}=\\frac{2}{\\sqrt{2}}=\\sqrt{2}$。',
      '第三步：由勾股垂径定理得弦长 $|AB|=2\\sqrt{r^2-d^2}=2\\sqrt{2^2-(\\sqrt{2})^2}=2\\sqrt{2}$，选 B。',
    ],
    pitfalls:
      '选项 A 算出了半弦长 $\\sqrt{r^2-d^2}=\\sqrt{2}$ 后忘记乘以 $2$，这是圆弦长第一大丢分点！选项 D 直接把直径 $2r=4$ 当成了弦长。',
    takeaway: '圆的弦长绝不硬联立：先算弦心距 $d$，再套 $|AB|=2\\sqrt{r^2-d^2}$ 别忘乘 $2$。',
  },

  // math-20 训练卷3（对标2022新高考II卷风格，4题）
  {
    id: 'math-q96',
    subjectId: 'math',
    chapterId: 'math-20',
    topic: '训练卷 3 · 绝对值不等式与集合交集（对标 2022 II 卷）',
    difficulty: 1,
    prompt: '已知集合 A = {-1, 1, 2, 4}，B = {x | |x - 1| ≤ 1}，则 A ∩ B 等于？',
    options: ['{-1, 2}', '{1, 2}', '{1, 4}', '{-1, 4}'],
    correctIndex: 1,
    metaphorHint: '绝对值小于等于 1 就是夹在 -1 和 1 之间：-1 ≤ x - 1 ≤ 1，全部加 1 得 0 ≤ x ≤ 2，去 A 里挑数就行！',
    explanation:
      '由 $|x-1|\\le 1$ 展开得 $-1\\le x-1\\le 1$，三边同加 $1$ 得 $0\\le x\\le 2$，即 $B=[0,2]$。与 $A=\\{-1,1,2,4\\}$ 取交集，落在该闭区间内的元素为 $1$ 和 $2$，故 $A\\cap B=\\{1,2\\}$。',
    modelTag: '2022新高考II卷母题 · 绝对值不等式集合交集',
    steps: [
      '第一步：按“小于夹中间”解绝对值不等式：$|x-1|\\le 1\\Leftrightarrow -1\\le x-1\\le 1$。',
      '第二步：三边同时加 $1$ 得 $0\\le x\\le 2$，故 $B=\\{x\\mid 0\\le x\\le 2\\}$。',
      '第三步：逐一核对 $A$ 中元素，只有 $1,2\\in[0,2]$，得 $A\\cap B=\\{1,2\\}$，选 B。',
    ],
    pitfalls:
      '选项 A 错把 $-1$ 当成了满足条件的元素（代入 $|-1-1|=2>1$ 不成立）；考场上碰到离散集 $A$，直接把 $A$ 中 4 个数挨个代入 $|x-1|\\le 1$ 检验甚至连不等式都不用解！',
    takeaway: '绝对值不等式 $|x-a|\\le r\\Leftrightarrow a-r\\le x\\le a+r$，离散求交直接代入检验最快。',
  },
  {
    id: 'math-q97',
    subjectId: 'math',
    chapterId: 'math-20',
    topic: '训练卷 3 · 排列组合相邻捆绑法',
    difficulty: 2,
    prompt: '将 4 名同学排成一排照相，要求甲、乙两名同学必须相邻，则不同的排法共有多少种？',
    options: ['6 种', '12 种', '18 种', '24 种'],
    correctIndex: 1,
    metaphorHint: '要求必须相邻，立刻用绳子把甲乙捆成 1 个大整体！先排 3 个整体，最后别忘了绳子里面的甲和乙还能左右换位置！',
    explanation:
      '采用“相邻捆绑法”：第一步将甲、乙捆绑视作 $1$ 个整体，与其余 $2$ 人共 $3$ 个元素全排列有 $\\mathrm{A}_3^3=6$ 种；第二步甲、乙内部互换顺序有 $\\mathrm{A}_2^2=2$ 种；由分步乘法计数原理共有 $6\\times 2=12$ 种。',
    modelTag: '一数母题 · 排列组合相邻捆绑法',
    steps: [
      '第一步：把相邻的甲、乙捆绑成 $1$ 个整体，与剩下 $2$ 名同学合计 $3$ 个位置全排列：$\\mathrm{A}_3^3=3\\times 2\\times 1=6$ 种。',
      '第二步：考虑捆绑内部松绑顺序——甲在左乙在右或乙在左甲在右，共 $\\mathrm{A}_2^2=2$ 种。',
      '第三步：分步相乘得总排法 $6\\times 2=12$ 种，选 B。',
    ],
    pitfalls:
      '选项 A 忘记乘上甲乙内部互换的 $\\mathrm{A}_2^2=2$，这是捆绑法最经典漏算；选项 D 是无任何限制的 $4$ 人全排列 $\\mathrm{A}_4^4=24$。若题目改为“甲乙不相邻”，则改用插空法 $\\mathrm{A}_2^2\\cdot\\mathrm{A}_3^2=12$。',
    takeaway: '相邻用捆绑（外排乘内排），不相邻用插空（先排其余再插空）。',
  },
  {
    id: 'math-q98',
    subjectId: 'math',
    chapterId: 'math-20',
    topic: '训练卷 3 · 向量等角与菱形对角线几何秒杀（对标 2022 II 卷）',
    difficulty: 3,
    prompt: '已知向量 a = (3, 4)，b = (1, 0)，c = a + t b，若向量 a 与 c 的夹角等于向量 b 与 c 的夹角，则实数 t 等于？',
    options: ['-6', '-5', '5', '6'],
    correctIndex: 2,
    metaphorHint: 'c 平分 a 和 b 的夹角，几何上就是菱形的对角线！|a| = 5，|b| = 1，把 b 拉长到和 a 一样长（乘 5），相加就是平分线！',
    explanation:
      '通法：由 $\\cos\\langle\\vec{a},\\vec{c}\\rangle=\\cos\\langle\\vec{b},\\vec{c}\\rangle$ 得 $\\frac{\\vec{a}\\cdot\\vec{c}}{|\\vec{a}|}=\\frac{\\vec{b}\\cdot\\vec{c}}{|\\vec{b}|}$。代入 $\\vec{c}=(3+t,4)$、$|\\vec{a}|=5$、$|\\vec{b}|=1$ 得 $\\frac{3(3+t)+16}{5}=3+t$，解得 $25+3t=15+5t\\Rightarrow t=5$。',
    modelTag: '2022新高考II卷母题 · 向量等角坐标通法与菱形秒杀',
    steps: [
      '第一步：坐标通法——写出 $\\vec{c}=(3+t,4)$，并求模长 $|\\vec{a}|=\\sqrt{3^2+4^2}=5$、$|\\vec{b}|=1$。',
      '第二步：利用夹角相等约去 $|\\vec{c}|$：$\\frac{\\vec{a}\\cdot\\vec{c}}{|\\vec{a}|}=\\frac{\\vec{b}\\cdot\\vec{c}}{|\\vec{b}|}\\Rightarrow \\frac{3(3+t)+4\\times 4}{5}=1\\cdot(3+t)+0$。',
      '第三步：化简方程 $25+3t=15+5t\\Rightarrow 2t=10\\Rightarrow t=5$（几何秒杀：$\\vec{a}$ 模为 $5$、$\\vec{b}$ 模为 $1$，凑等长菱形对角线即 $\\vec{a}+5\\vec{b}$），选 C。',
    ],
    pitfalls:
      '选项 B 错把 $t=-5$ 选进去（此时 $\\vec{a}-5\\vec{b}$ 是外角平分线，与 $\\vec{a}$ 成钝角而与 $\\vec{b}$ 成锐角，夹角互补而不相等！）。用几何菱形法记得同向等长相加才平分内夹角。',
    takeaway: '两向量夹角平分线方向即各自单位向量之和 $\\frac{\\vec{a}}{|\\vec{a}|}+\\frac{\\vec{b}}{|\\vec{b}|}$，直接凑等长邻边秒出系数。',
  },
  {
    id: 'math-q99',
    subjectId: 'math',
    chapterId: 'math-20',
    topic: '训练卷 3 · 等比数列整体作商消元',
    difficulty: 3,
    prompt: '已知等比数列 {aₙ} 的前 3 项和为 168，且 a₂ - a₅ = 42，则 a₆ 等于？',
    options: ['14', '12', '6', '3'],
    correctIndex: 3,
    metaphorHint: '别硬展开高次方程！把 a₂ - a₅ 写成 a₁q(1 - q³)，利用立方差公式 1 - q³ = (1 - q)(1 + q + q²) 和前 3 项和一除，瞬间消掉 a₁！',
    explanation:
      '由题意 $a_1(1+q+q^2)=168$，且 $a_2-a_5=a_1 q(1-q^3)=a_1 q(1-q)(1+q+q^2)=42$。两式相除得 $q(1-q)=\\frac{42}{168}=\\frac{1}{4}$，即 $(2q-1)^2=0\\Rightarrow q=\\frac{1}{2}$；代回得 $a_1=96$，故 $a_6=96\\times\\left(\\frac{1}{2}\\right)^5=3$。',
    modelTag: '一数母题 · 等比数列立方差整体作商求公比',
    steps: [
      '第一步：列基本量方程——$a_1(1+q+q^2)=168$，以及 $a_2-a_5=a_1 q(1-q^3)=a_1 q(1-q)(1+q+q^2)=42$。',
      '第二步：两式相除整体消去 $a_1(1+q+q^2)$，得 $q(1-q)=\\frac{42}{168}=\\frac{1}{4}\\Rightarrow 4q^2-4q+1=0\\Rightarrow q=\\frac{1}{2}$。',
      '第三步：代回求首项 $a_1\\left(1+\\frac{1}{2}+\\frac{1}{4}\\right)=168\\Rightarrow \\frac{7}{4}a_1=168\\Rightarrow a_1=96$，从而 $a_6=96\\times\\frac{1}{32}=3$，选 D。',
    ],
    pitfalls:
      '选项 C 算成了 $a_5=96\\times\\frac{1}{16}=6$（指数多算少算的老毛病）；若忘记立方差公式 $1-q^3=(1-q)(1+q+q^2)$，硬解三次方程极易卡壳。',
    takeaway: '等比数列方程组核心技巧是“两式作商消 $a_1$”，熟记 $1-q^3=(1-q)(1+q+q^2)$。',
  },

  // math-21 训练卷4（对标2021新高考II卷风格，4题）
  {
    id: 'math-q100',
    subjectId: 'math',
    chapterId: 'math-21',
    topic: '训练卷 4 · 复数除法与复平面象限（对标 2021 II 卷）',
    difficulty: 2,
    prompt: '复数 z = (2 - i) / (1 - 3i) 在复平面内对应的点位于第几象限？',
    options: ['第一象限', '第二象限', '第三象限', '第四象限'],
    correctIndex: 0,
    metaphorHint: '分母是 1 - 3i，上下同乘它的共轭 1 + 3i！化出实部和虚部的正负号，看坐标 (+, +) 就能定象限！',
    explanation:
      '分子分母同乘 $1+3i$ 化简：$z=\\frac{(2-i)(1+3i)}{(1-3i)(1+3i)}=\\frac{2+6i-i-3i^2}{1^2+3^2}=\\frac{5+5i}{10}=\\frac{1}{2}+\\frac{1}{2}i$。对应点 $\\left(\\frac{1}{2},\\frac{1}{2}\\right)$ 横纵坐标均为正，位于第一象限。',
    modelTag: '2021新高考II卷母题 · 复数除法定位象限',
    steps: [
      '第一步：上下同乘分母共轭复数 $1+3i$：分母为 $1^2+3^2=10$。',
      '第二步：展开分子：$(2-i)(1+3i)=2+6i-i-3i^2=2+5i+3=5+5i$。',
      '第三步：化简得 $z=\\frac{1}{2}+\\frac{1}{2}i$，对应复平面点 $\\left(\\frac{1}{2},\\frac{1}{2}\\right)$，实正虚正，位于第一象限，选 A。',
    ],
    pitfalls:
      '选项 B 错把分子里的 $-3i^2$ 算成了 $-3$，得到 $2-3=-1$ 导致实部为负落入第二象限！记住复数乘法最后一项带 $i^2$ 永远要翻一次符号。',
    takeaway: '复数定位象限：上下乘共轭只盯分子实虚符号（分母 $a^2+b^2$ 恒正不改象限！）。',
  },
  {
    id: 'math-q101',
    subjectId: 'math',
    chapterId: 'math-21',
    topic: '训练卷 4 · 正四棱台体积公式（对标 2021 II 卷）',
    difficulty: 2,
    prompt: '已知正四棱台的上、下底面边长分别为 2 和 4，高为 3，则该正四棱台的体积为？',
    options: ['20', '28', '36', '56'],
    correctIndex: 1,
    metaphorHint: '直接套台体体积万能公式 V = (1/3)(S₁ + √(S₁S₂) + S₂)h！上底面积 4，下底面积 16，几何平均刚好是 8！',
    explanation:
      '正四棱台上下底面均为正方形，面积分别为 $S_1=2^2=4$、$S_2=4^2=16$，几何平均 $\\sqrt{S_1 S_2}=\\sqrt{64}=8$。代入台体体积公式得 $V=\\frac{1}{3}(4+8+16)\\times 3=28$。',
    modelTag: '2021新高考II卷母题 · 台体体积公式速算',
    steps: [
      '第一步：算上下底面积——$S_1=2^2=4$，$S_2=4^2=16$。',
      '第二步：算中间几何平均项 $\\sqrt{S_1 S_2}=\\sqrt{4\\times 16}=8$。',
      '第三步：代入台体体积公式 $V=\\frac{1}{3}(S_1+\\sqrt{S_1 S_2}+S_2)h=\\frac{1}{3}(4+8+16)\\times 3=28$，选 B。',
    ],
    pitfalls:
      '选项 A 漏掉了中间项 $\\sqrt{S_1 S_2}=8$，错算成了 $\\frac{1}{3}(4+16)\\times 3=20$；选项 C 错把底面边长当面积，或者忘了乘 $\\frac{1}{3}$。记住台体公式可退化记忆：当 $S_1=0$ 即锥体 $\\frac{1}{3}S_2 h$，当 $S_1=S_2$ 即柱体 $S_2 h$！',
    takeaway: '台体体积 $V=\\frac{1}{3}(S_1+\\sqrt{S_1 S_2}+S_2)h$，用“$S_1=0$ 变锥、$S_1=S_2$ 变柱”一秒校验公式。',
  },
  {
    id: 'math-q102',
    subjectId: 'math',
    chapterId: 'math-21',
    topic: '训练卷 4 · 充分条件与必要条件（小推大法则）',
    difficulty: 1,
    prompt: '设 x ∈ R，则“x > 2”是“x² > 4”的？',
    options: [
      '充分不必要条件',
      '必要不充分条件',
      '充要条件',
      '既不充分也不必要条件',
    ],
    correctIndex: 0,
    metaphorHint: '把两个条件翻成集合区间：前面是 (2, +∞)，后面是 (-∞, -2) ∪ (2, +∞)！小范围推大范围，所以是充分不必要！',
    explanation:
      '解不等式 $x^2>4$ 得 $x>2$ 或 $x<-2$。设集合 $P=(2,+\\infty)$、$Q=(-\\infty,-2)\\cup(2,+\\infty)$，显然 $P\\subsetneq Q$（小范围真包含于大范围），故“$x>2$”可推出“$x^2>4$”，反之不成立，为充分不必要条件。',
    modelTag: '一数母题 · 充要条件集合“小推大”判定法',
    steps: [
      '第一步：化简两个条件的解集——前条件 $P=\\{x\\mid x>2\\}$，后条件 $Q=\\{x\\mid x>2\\text{ 或 }x<-2\\}$。',
      '第二步：比较集合大小——$P$ 严格小于 $Q$（$P\\subsetneq Q$）。',
      '第三步：套“小推大”铁律：$P\\Rightarrow Q$（充分），$Q\\nRightarrow P$（不必要，如 $x=-3$ 满足 $x^2>4$ 但不满足 $x>2$），选 A。',
    ],
    pitfalls:
      '选项 B 把“谁是条件、谁是结论”读反了；注意审题句式：“$A$ 是 $B$ 的什么条件”永远以 $A$ 为主语（$A\\Rightarrow B$ 叫充分，$B\\Rightarrow A$ 叫必要），千万别和“$A$ 的什么条件是 $B$”混淆！',
    takeaway: '充要条件转集合：小范围推大范围，“前小后大”即充分不必要，“前大后小”即必要不充分。',
  },
  {
    id: 'math-q103',
    subjectId: 'math',
    chapterId: 'math-21',
    topic: '训练卷 4 · 指数与对数化简运算',
    difficulty: 1,
    prompt: '计算 log₂ 8 + 27^(1/3) - lg 100 的值等于？',
    options: ['2', '4', '6', '8'],
    correctIndex: 1,
    metaphorHint: '把三个数拆开分别翻译成初中数：2 的几次方等于 8？27 开三次方是几？10 的几次方等于 100？',
    explanation:
      '分别化简各项：$\\log_2 8=\\log_2 2^3=3$；$27^{1/3}=(3^3)^{1/3}=3$；常用对数 $\\lg 100=\\log_{10} 10^2=2$。因此原式 $=3+3-2=4$。',
    modelTag: '一数母题 · 指对基本运算法则化简',
    steps: [
      '第一步：化第一项——$8=2^3$，故 $\\log_2 8=\\log_2 2^3=3$。',
      '第二步：化第二项——分数指数转根式 $27^{1/3}=\\sqrt[3]{27}=3$。',
      '第三步：化第三项——$\\lg 100=\\log_{10} 10^2=2$，合并得 $3+3-2=4$，选 B。',
    ],
    pitfalls:
      '选项 C 错把减号当成了加号，或把 $\\lg 100$ 算错成 $0$；选项 D 错把 $27^{1/3}$ 算成了 $27\\div 3=9$（分数指数是开方而非除法！）。',
    takeaway: '指数化同底幂、对数用 $\\log_a a^m=m$，牢记 $\\lg$ 是以 $10$ 为底、$\\ln$ 是以 $e$ 为底。',
  },

  // math-22 训练卷5（对标2020新高考II卷与统考热身风格，4题）
  {
    id: 'math-q104',
    subjectId: 'math',
    chapterId: 'math-22',
    topic: '训练卷 5 · 二倍角余弦公式降幂计算',
    difficulty: 1,
    prompt: '已知 cos α = 1/3，则 cos 2α 等于？',
    options: ['-7/9', '7/9', '-1/9', '2/3'],
    correctIndex: 0,
    metaphorHint: '只给了 cos α，那就挑只含 cos α 的二倍角公式：cos 2α = 2cos²α - 1，直接代入一秒搞定！',
    explanation:
      '利用二倍角余弦的纯余弦形式 $\\cos 2\\alpha=2\\cos^2\\alpha-1$，代入 $\\cos\\alpha=\\frac{1}{3}$ 得 $\\cos 2\\alpha=2\\times\\left(\\frac{1}{3}\\right)^2-1=\\frac{2}{9}-1=-\\frac{7}{9}$。',
    modelTag: '一数母题 · 二倍角余弦知一求一',
    steps: [
      '第一步：根据已知量 $\\cos\\alpha$ 选择最直接的二倍角公式 $\\cos 2\\alpha=2\\cos^2\\alpha-1$。',
      '第二步：代入 $\\cos\\alpha=\\frac{1}{3}$，计算 $2\\times\\frac{1}{9}-1=\\frac{2}{9}-\\frac{9}{9}=-\\frac{7}{9}$，选 A。',
    ],
    pitfalls:
      '选项 B 把公式记反成了 $1-2\\cos^2\\alpha$ 导致正负号完全相反（记住 $1-2\\sin^2\\alpha$ 才是正弦版本！）；选项 D 误以为 $\\cos 2\\alpha=2\\cos\\alpha$，这是三角初学者头号大忌。',
    takeaway: '二倍角余弦三兄弟：$\\cos^2\\alpha-\\sin^2\\alpha=2\\cos^2\\alpha-1=1-2\\sin^2\\alpha$，谁已知就用谁。',
  },
  {
    id: 'math-q105',
    subjectId: 'math',
    chapterId: 'math-22',
    topic: '训练卷 5 · 圆外一点切线长直角三角形模型',
    difficulty: 2,
    prompt: '过点 P(3, 4) 作圆 x² + y² = 9 的切线，切点为 A，则切线长 |PA| 等于？',
    options: ['3', '4', '5', '√34'],
    correctIndex: 1,
    metaphorHint: '连结圆心 O 和切点 A，OA 一定垂直于切线 PA！斜边 |OP| = 5，直角边半径 r = 3，勾三股四弦五直接得 4！',
    explanation:
      '圆 $x^2+y^2=9$ 的圆心为 $O(0,0)$、半径 $r=3$，点 $P(3,4)$ 到圆心距离 $|OP|=\\sqrt{3^2+4^2}=5$。由切线性质 $OA\\perp PA$，在 $\\mathrm{Rt}\\triangle OAP$ 中得 $|PA|=\\sqrt{|OP|^2-r^2}=\\sqrt{25-9}=4$。',
    modelTag: '一数母题 · 圆的切线长勾股模型',
    steps: [
      '第一步：提取圆心 $O(0,0)$ 与半径 $r=\\sqrt{9}=3$。',
      '第二步：算圆心到点 $P(3,4)$ 的斜边长 $|OP|=\\sqrt{3^2+4^2}=5$。',
      '第三步：由半径垂直切线得 $|PA|=\\sqrt{|OP|^2-r^2}=\\sqrt{5^2-3^2}=4$，选 B。',
    ],
    pitfalls:
      '选项 C 错把 $|OP|=5$ 当成了切线长；选项 D 把减号写成了加号算成 $\\sqrt{25+9}=\\sqrt{34}$（斜边是 $|OP|$ 而不是 $|PA|$！）。也可用切线长代入结论 $\\sqrt{x_0^2+y_0^2-r^2}=\\sqrt{9+16-9}=4$ 秒算。',
    takeaway: '切线长公式 $|PA|=\\sqrt{|PO|^2-r^2}$，牢记圆心到外点距离 $|PO|$ 永远是斜边。',
  },
  {
    id: 'math-q106',
    subjectId: 'math',
    chapterId: 'math-22',
    topic: '训练卷 5 · 函数零点存在定理卡区间',
    difficulty: 2,
    prompt: '函数 f(x) = 2ˣ + x - 4 的零点所在的区间是？',
    options: ['(-1, 0)', '(0, 1)', '(1, 2)', '(2, 3)'],
    correctIndex: 2,
    metaphorHint: '把每个区间的整数端点代入 f(x)，谁的两端算出来“一正一负”（乘积小于 0），零点就躲在谁里面！',
    explanation:
      '函数 $f(x)=2^x+x-4$ 为连续且在 $\\mathbb{R}$ 上单调递增的函数。依次计算整数点函数值：$f(0)=-3<0$，$f(1)=2+1-4=-1<0$，$f(2)=4+2-4=2>0$。因 $f(1)\\cdot f(2)<0$，由零点存在定理知唯一零点在 $(1,2)$ 内。',
    modelTag: '一数母题 · 零点存在定理端点代值法',
    steps: [
      '第一步：判定单调性与连续性——$2^x$ 与 $x-4$ 均在 $\\mathbb{R}$ 上连续递增，故 $f(x)$ 连续且严格递增（至多 $1$ 个零点）。',
      '第二步：从中间整数点试算：$f(1)=2^1+1-4=-1<0$，$f(2)=2^2+2-4=2>0$。',
      '第三步：由 $f(1)\\cdot f(2)<0$，根据零点存在定理确定零点位于区间 $(1,2)$，选 C。',
    ],
    pitfalls:
      '选项 B 漏算或算错 $f(1)=2^1+1-4=-1$（误把 $2^1$ 算成 $4$）；零点定位题最省时的策略是“二分法试中间点”，先算 $f(1)$ 为负说明零点必在 $1$ 右侧，直接排掉 A、B！',
    takeaway: '找零点区间先判单调连续，再从中间端点代入找“左负右正（异号相乘小于零）”。',
  },
  {
    id: 'math-q107',
    subjectId: 'math',
    chapterId: 'math-22',
    topic: '训练卷 5 · 样本第 p 百分位数计算（新教材必考）',
    difficulty: 2,
    prompt: '有一组按从小到大排列的数据：1, 3, 4, 6, 7, 9, 10, 12（共 8 个数），则这组数据的第 75 百分位数是？',
    options: ['9', '9.5', '10', '8.5'],
    correctIndex: 1,
    metaphorHint: '先算位置指标 i = 8 × 75% = 6！注意 6 是整数——新教材铁律：算出来是整数时，必须取第 6 个数和第 7 个数的平均值！',
    explanation:
      '数据已按升序排列，样本量 $n=8$。计算指标 $i=n\\times 75\\%=8\\times 0.75=6$，因 $i=6$ 为整数，按新教材百分位数定义须取第 $6$ 个数据 $9$ 与第 $7$ 个数据 $10$ 的平均数，即 $\\frac{9+10}{2}=9.5$。',
    modelTag: '一数母题 · 新教材第 p 百分位数整数规则',
    steps: [
      '第一步：确认数据已从小到大排好序，且个数 $n=8$。',
      '第二步：计算位置数 $i=n\\cdot p\\%=8\\times 75\\%=6$。',
      '第三步：因 $i=6$ 是整数，取第 $6$ 项（$9$）和第 $7$ 项（$10$）的均值：$\\frac{9+10}{2}=9.5$，选 B。',
    ],
    pitfalls:
      '选项 A 是新高考统计百分位数头号失分坑：算出 $i=6$ 后直接拿了第 $6$ 个数 $9$ 而忘了“整数取第 $i$ 与第 $i+1$ 项均值”的硬性规定！（只有当 $i$ 是小数如 $6.2$ 时才向上取整直接取第 $7$ 项。）',
    takeaway: '第 $p$ 百分位数两步诀：先排序算 $i=n\\cdot p\\%$，小数进一取该项，整数取它与下项平均！',
  },
];
