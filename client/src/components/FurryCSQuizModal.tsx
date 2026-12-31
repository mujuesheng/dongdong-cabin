import { type ReactNode, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  GraduationCap,
  HelpCircle,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { type CharacterConfig } from '../lib/character';
import { EDITION } from '../lib/editionConfig';
import { soundEngine } from '../lib/sound';
import {
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

const FurryDemidovichModal = lazy(() =>
  import('./FurryDemidovichModal').then((m) => ({ default: m.FurryDemidovichModal })),
);
const FurryLeetCode100Modal = lazy(() =>
  import('./FurryLeetCode100Modal').then((m) => ({ default: m.FurryLeetCode100Modal })),
);
const FurryGaokaoAcademyModal = lazy(() =>
  import('./FurryGaokaoAcademyModal').then((m) => ({ default: m.FurryGaokaoAcademyModal })),
);

export interface FurryCSQuizModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

type CoreSubjectId =
  | 'os'
  | 'net'
  | 'ds'
  | 'db'
  | 'ml'
  | 'java'
  | 'cpp'
  | 'logic'
  | 'discrete'
  | 'math';
type QuizSubjectId = CoreSubjectId | 'all';
type ScreenPhase = 'lobby' | 'playing' | 'result';

interface SubjectMeta {
  readonly id: CoreSubjectId;
  readonly name: string;
  readonly shortName: string;
  readonly icon: PixelUiIconName;
  readonly topics: string;
  readonly accentBorder: string;
  readonly accentBg: string;
  readonly accentText: string;
  readonly barColor: string;
}

interface QuizQuestion {
  readonly id: string;
  readonly subject: CoreSubjectId;
  readonly topic: string;
  readonly prompt: string;
  readonly options: readonly [string, string, string, string];
  readonly correctIndex: 0 | 1 | 2 | 3;
  readonly explanation: string;
}

interface PreparedQuestion {
  readonly id: string;
  readonly subject: CoreSubjectId;
  readonly topic: string;
  readonly prompt: string;
  readonly options: readonly [string, string, string, string];
  readonly correctIndex: 0 | 1 | 2 | 3;
  readonly explanation: string;
}

interface AnswerRecord {
  readonly question: PreparedQuestion;
  readonly selectedIndex: number | null; // null means timed out
  readonly isCorrect: boolean;
  readonly earnedPoints: number;
  readonly multiplierUsed: number;
  readonly timedOut: boolean;
}

interface SubjectMasterySave {
  answered: number;
  correct: number;
  bestScore: number;
  bestAccuracy: number;
}

interface CSQuizBestSave {
  totalAnswered: number;
  totalCorrect: number;
  bestScore: number;
  bestStreak: number;
  matchesPlayed: number;
  rewardedDate: string;
  rewardedRunsToday: number;
  subjectMastery: Record<CoreSubjectId, SubjectMasterySave>;
}

interface GradeInfo {
  readonly icon: PixelUiIconName;
  readonly badge: string;
  readonly title: string;
  readonly subtext: string;
  readonly borderClass: string;
  readonly bgClass: string;
  readonly textClass: string;
  readonly gradeBonus: number;
}

const STORAGE_KEY = 'dongdong_csquiz_best_v1';
const DAILY_REWARDED_RUN_CAP = 6;
const QUESTIONS_PER_MATCH = 10;
const QUESTION_TIME_LIMIT_SEC = 20;
const INITIAL_FIFTY_FIFTY_CHARGES = 2;
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function renderInlineCodeText(text: string): ReactNode {
  if (!text.includes('`')) return text;
  const parts = text.split(/`([^`]+)`/g);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <code
        key={idx}
        className="rounded bg-amber-950/15 px-1 py-0.5 font-mono text-[0.92em] break-words"
      >
        {part}
      </code>
    ) : (
      part
    ),
  );
}

const SUBJECTS: readonly SubjectMeta[] = [
  {
    id: 'os',
    name: '操作系统',
    shortName: 'OS',
    icon: 'keyboard',
    topics: '进程线程 · 死锁 · 银行家 · 虚拟内存 · PV · inode',
    accentBorder: 'border-[#b9cad6]',
    accentBg: 'bg-[#edf3f7]',
    accentText: 'text-[#244963]',
    barColor: 'bg-[#2f5d7c]',
  },
  {
    id: 'net',
    name: '计算机网络',
    shortName: '计网',
    icon: 'compass',
    topics: 'TCP握手挥手 · 拥塞控制 · OSPF/BGP · HTTP · CIDR',
    accentBorder: 'border-[#b3d0d1]',
    accentBg: 'bg-[#eaf3f3]',
    accentText: 'text-[#1e5255]',
    barColor: 'bg-[#26676b]',
  },
  {
    id: 'ds',
    name: '数据结构与算法',
    shortName: '数构',
    icon: 'spring',
    topics: '红黑/AVL/B+树 · 排序 · Dijkstra · KMP · 哈夫曼',
    accentBorder: 'border-[#b6d5c8]',
    accentBg: 'bg-[#e6f2ec]',
    accentText: 'text-[#175440]',
    barColor: 'bg-[#1e6b52]',
  },
  {
    id: 'db',
    name: '数据库系统',
    shortName: '数据库',
    icon: 'chest',
    topics: 'ACID · MVCC · 聚簇索引 · 范式 · 2PL · WAL日志',
    accentBorder: 'border-[#dfc89e]',
    accentBg: 'bg-[#f6ebd4]',
    accentText: 'text-[#6e450d]',
    barColor: 'bg-[#8c5a14]',
  },
  {
    id: 'ml',
    name: '机器学习与计组',
    shortName: 'ML/计组',
    icon: 'sparkle',
    topics: 'L1/L2 · ROC-AUC · SVM · 反向传播 · 流水线 · MESI',
    accentBorder: 'border-[#c8c0d9]',
    accentBg: 'bg-[#f0edf6]',
    accentText: 'text-[#463861]',
    barColor: 'bg-[#5a4a78]',
  },
  {
    id: 'java',
    name: 'Java与软件工程',
    shortName: 'Java/软工',
    icon: 'wand',
    topics: 'JVM/GC · HashMap · volatile · Spring · 设计模式',
    accentBorder: 'border-[#debdb4]',
    accentBg: 'bg-[#f7ece9]',
    accentText: 'text-[#753221]',
    barColor: 'bg-[#96432e]',
  },
  {
    id: 'cpp',
    name: 'C++ 与面向对象',
    shortName: 'C++/OOP',
    icon: 'settings',
    topics: '虚析构 · 深拷贝 · const指针 · vector/map · 虚表 · RAII · move',
    accentBorder: 'border-[#bcc6d1]',
    accentBg: 'bg-[#edf0f4]',
    accentText: 'text-[#2d3d52]',
    barColor: 'bg-[#3e526b]',
  },
  {
    id: 'logic',
    name: '数字逻辑与计组',
    shortName: '数电/计组',
    icon: 'arcade',
    topics: '补码溢出 · 卡诺图 · JK触发器 · Moore/Mealy · Verilog · Cache · IEEE 754',
    accentBorder: 'border-[#dec3b0]',
    accentBg: 'bg-[#f6ede6]',
    accentText: 'text-[#6e3814]',
    barColor: 'bg-[#8c4a1d]',
  },
  {
    id: 'discrete',
    name: '离散数学',
    shortName: '离散数学',
    icon: 'cube3d',
    topics: '命题谓词 · 等价划分 · 哈斯图 · 欧拉/平面图 · Warshall · 拉格朗日定理',
    accentBorder: 'border-[#b8d1c4]',
    accentBg: 'bg-[#eaf2ee]',
    accentText: 'text-[#274d3b]',
    barColor: 'bg-[#36664f]',
  },
  {
    id: 'math',
    name: '高数与线代概率',
    shortName: '高数/线代/概率',
    icon: 'books',
    topics: '等价无穷小 · 泰勒 · 格林公式 · 级数 · 特征值/正定 · 贝叶斯 · 期望方差',
    accentBorder: 'border-[#d6bcc6]',
    accentBg: 'bg-[#f5ebf0]',
    accentText: 'text-[#5f2f43]',
    barColor: 'bg-[#7c3f58]',
  },
] as const;

const SUBJECT_LEFT_STRIPE: Record<CoreSubjectId, string> = {
  os: 'border-l-[#2f5d7c]',
  net: 'border-l-[#26676b]',
  ds: 'border-l-[#1e6b52]',
  db: 'border-l-[#8c5a14]',
  ml: 'border-l-[#5a4a78]',
  java: 'border-l-[#96432e]',
  cpp: 'border-l-[#3e526b]',
  logic: 'border-l-[#8c4a1d]',
  discrete: 'border-l-[#36664f]',
  math: 'border-l-[#7c3f58]',
};

const SUBJECT_MAP: Readonly<Record<CoreSubjectId, SubjectMeta>> = {
  os: SUBJECTS[0],
  net: SUBJECTS[1],
  ds: SUBJECTS[2],
  db: SUBJECTS[3],
  ml: SUBJECTS[4],
  java: SUBJECTS[5],
  cpp: SUBJECTS[6],
  logic: SUBJECTS[7],
  discrete: SUBJECTS[8],
  math: SUBJECTS[9],
};

// ---------------------------------------------------------------------------
// 100 Curated Undergraduate CS & Math Exam Questions (10 per Core Subject)
// ---------------------------------------------------------------------------

const QUESTION_BANK: readonly QuizQuestion[] = [
  // ==================== 1. 操作系统 (OS) - 10 Qs ====================
  {
    id: 'os-1',
    subject: 'os',
    topic: '进程与线程',
    prompt: '在现代操作系统中，关于进程与线程的本质区别，下列说法最准确的是？',
    options: [
      '进程是资源分配的基本单位，线程是CPU调度的基本单位',
      '同一进程内的多个线程各自拥有独立的虚拟地址空间和文件描述符表',
      '线程切换必须刷新整个页表基址寄存器（CR3），因此比进程切换更慢',
      '进程间只能通过共享内存通信，而线程间不能直接共享堆区变量',
    ],
    correctIndex: 0,
    explanation:
      '进程拥有独立地址空间与资源，是资源分配单位；同一进程的线程共享堆、代码段与打开文件，仅独享栈和寄存器上下文，是调度的基本单位。',
  },
  {
    id: 'os-2',
    subject: 'os',
    topic: '死锁四个必要条件',
    prompt: '产生系统死锁必须同时满足四个必要条件，以下哪一项不属于死锁的四个必要条件？',
    options: [
      '互斥条件（资源一次只能被一个进程占有）',
      '不可剥夺条件（已获资源在未使用完前不能被强行夺走）',
      '循环等待条件（存在进程资源的环形等待链）',
      '抢占式调度条件（高优先级进程可随时打断低优先级进程）',
    ],
    correctIndex: 3,
    explanation:
      '死锁四条件为“互斥、请求与保持、不可剥夺、循环等待”。抢占式CPU调度并不会构成死锁的必要条件，反而是不可剥夺资源才会诱发死锁。',
  },
  {
    id: 'os-3',
    subject: 'os',
    topic: '银行家算法',
    prompt: '银行家算法在操作系统资源管理中的核心定位与判断依据是什么？',
    options: [
      '属于“死锁预防”，通过按序申请资源破坏循环等待条件',
      '属于“死锁避免”，在试探性分配后检查系统是否仍存在安全序列',
      '属于“死锁检测”，定期扫描资源分配图并强制终止循环链上的进程',
      '属于“死锁恢复”，当系统进入不安全状态时立刻必然发生死锁并回滚',
    ],
    correctIndex: 1,
    explanation:
      '银行家算法是经典的死锁避免算法：每次分配前先试探分配，只有能找到至少一条“安全序列”使所有进程顺利完成才真正分配；不安全状态只是可能死锁而非必然已死锁。',
  },
  {
    id: 'os-4',
    subject: 'os',
    topic: 'Belady异常与页面置换',
    prompt: '在虚拟内存的请求分页管理中，哪种页面置换算法可能出现 Belady 异常（分配物理页框增多，缺页次数反而上升）？',
    options: [
      'FIFO（先进先出置换算法）',
      'LRU（最近最久未使用算法）',
      'OPT（最佳置换算法）',
      '所有基于栈式结构（Stack Algorithm）的页面置换算法',
    ],
    correctIndex: 0,
    explanation:
      'FIFO 不满足包含性（栈式算法性质），物理块增加时驻留集未必包含原有页面，因而会出现 Belady 异常；LRU 和 OPT 均为栈式算法，绝不会发生 Belady 异常。',
  },
  {
    id: 'os-5',
    subject: 'os',
    topic: 'LRU页面置换',
    prompt: '某进程拥有 3 个初始为空的物理页框，页面访问序列为 1, 2, 3, 4, 1, 2, 5，采用 LRU 置换算法共发生多少次缺页？',
    options: ['5 次', '6 次', '7 次', '4 次'],
    correctIndex: 2,
    explanation:
      '逐步模拟：1(缺)[1]、2(缺)[1,2]、3(缺)[1,2,3]、4(缺,汰1)[2,3,4]、1(缺,汰2)[3,4,1]、2(缺,汰3)[4,1,2]、5(缺,汰4)[1,2,5]，7次访问全部缺页。',
  },
  {
    id: 'os-6',
    subject: 'os',
    topic: 'PV操作与信号量',
    prompt: '使用记录型信号量 S 实现进程同步时，若当前信号量的值 S = -3，其准确物理含义是？',
    options: [
      '系统中仍有 3 个可用资源可供立刻分配',
      '当前共有 3 个进程因等待该信号量而处于阻塞队列中',
      '系统发生了严重越界错误，需要立即重置信号量为 0',
      '已有 3 个进程同时进入了该信号量保护的临界区',
    ],
    correctIndex: 1,
    explanation:
      '记录型信号量中，S > 0 表示剩余可用资源数；S < 0 时，其绝对值 |S| 表示正在该信号量等待队列上阻塞挂起的进程个数。',
  },
  {
    id: 'os-7',
    subject: 'os',
    topic: 'CPU调度算法',
    prompt: '关于常见 CPU 进程调度算法的特点，下列描述正确的一项是？',
    options: [
      '先来先服务（FCFS）对短作业极其友好，绝不会出现护航效应',
      '短作业优先（SJF）在非抢占批处理中平均等待时间最优，但可能导致长作业饥饿',
      '时间片轮转（RR）的时间片设得越大，交互式系统的响应速度越快',
      '多级反馈队列（MLFQ）无法兼顾短作业快速响应与长作业避免饿死',
    ],
    correctIndex: 1,
    explanation:
      'SJF 可数学证明平均等待时间最短，但若源源不断有短作业到来会让长作业长期得不到调度（饥饿）；RR 时间片过大则会退化为 FCFS，降低响应速度。',
  },
  {
    id: 'os-8',
    subject: 'os',
    topic: 'inode文件系统',
    prompt: '在 Unix/Linux 的 inode 文件系统中，硬链接（Hard Link）与软链接（符号链接）的关键区别是？',
    options: [
      '硬链接与原文件共享同一个 inode 号，删除原文件名后只要链接计数 > 0 数据仍在',
      '硬链接可以跨不同文件系统分区建立，而软链接只能在同一分区内使用',
      '软链接与原文件共享同一个 inode 号，因此删除原文件后软链接依然有效',
      'Linux 文件的文件名直接保存在自身的 inode 结构体内部字段中',
    ],
    correctIndex: 0,
    explanation:
      '目录项仅存放“文件名 → inode号”映射；硬链接新增目录项指向同一 inode（不可跨分区），软链接则有独立 inode 存放目标路径字符串，原文件删除后会变为悬空链接。',
  },
  {
    id: 'os-9',
    subject: 'os',
    topic: '多级页表与TLB',
    prompt: '某系统采用二级页表并配有快表（TLB）。当某次逻辑地址访问在 TLB 中未命中、但该页已在主存中时，完成本次数据读写总共需要访问主存几次？',
    options: ['1 次', '2 次', '3 次', '4 次'],
    correctIndex: 2,
    explanation:
      'TLB 未命中时，需先访存查一级页表（1次）、再访存查二级页表得到物理页框号（2次），最后访问物理内存读写目标数据（3次），同时将映射填入 TLB。',
  },
  {
    id: 'os-10',
    subject: 'os',
    topic: '临界区同步准则',
    prompt: '设计互斥访问临界区的同步机制需遵循四项准则，其中“当进程无法进入临界区时应主动释放处理器，避免忙等待”对应哪条准则？',
    options: ['空闲让进', '忙则等待', '有限等待', '让权等待'],
    correctIndex: 3,
    explanation:
      '“让权等待”要求进程不能进入临界区时应立即放弃 CPU（进入阻塞态），防止自旋空转浪费处理器时间；Peterson 算法满足前三条但未满足让权等待。',
  },

  // ==================== 2. 计算机网络 (NET) - 10 Qs ====================
  {
    id: 'net-1',
    subject: 'net',
    topic: 'TCP三次握手',
    prompt: 'TCP 建立连接采用“三次握手”而非“两次握手”，最核心的设计原因是？',
    options: [
      '防止网络中滞留的已失效连接请求报文段突然到达服务端，导致单方面建立无效连接浪费资源',
      '因为 IP 协议本身只支持三次分段传输，否则数据包会被路由器丢弃',
      '为了让客户端和服务端协商 HTTPS 的 TLS 对称加密会话密钥',
      '两次握手无法携带源端口号与目的端口号信息',
    ],
    correctIndex: 0,
    explanation:
      '若只有两次握手，旧的滞留 SYN 到达后服务端立刻进入 ESTABLISHED 分配资源并苦等数据；第三次握手由客户端确认同步号，既验证双方收发能力又挡住了失效历史请求。',
  },
  {
    id: 'net-2',
    subject: 'net',
    topic: 'TCP四次挥手与TIME_WAIT',
    prompt: 'TCP 主动关闭连接的一方在发送最后一个 ACK 后，为何要进入 TIME_WAIT 状态并等待 2MSL？',
    options: [
      '等待操作系统将网卡缓冲区中的 DNS 缓存条目全部清空',
      '确保最后一个 ACK 可靠到达对端（若丢失可重传），并让本连接残留报文在网络中自然消逝',
      '让被动关闭方有时间发送三次握手以重新建立新连接',
      '等待 TCP 拥塞窗口 cwnd 从慢启动阈值线性回落至 1 MSS',
    ],
    correctIndex: 1,
    explanation:
      '等待 2MSL（两倍最大报文段生存时间）有两个作用：一是若最后 ACK 丢失，被动方重发 FIN 时主动方仍能补发 ACK；二是防止旧连接的迷途报文干扰后续同四元组的新连接。',
  },
  {
    id: 'net-3',
    subject: 'net',
    topic: 'TCP慢启动与拥塞避免',
    prompt: 'TCP 拥塞控制中，设初始拥塞窗口 cwnd = 1 MSS、慢启动阈值 ssthresh = 16 MSS。若无丢包发生，经过 4 个 RTT 后 cwnd 为多少？',
    options: ['5 MSS', '8 MSS', '16 MSS', '32 MSS'],
    correctIndex: 2,
    explanation:
      '慢启动阶段每经过 1 个 RTT，cwnd 翻倍（指数增长）：RTT0=1 → RTT1=2 → RTT2=4 → RTT3=8 → RTT4=16 MSS，恰好到达 ssthresh，第 5 个 RTT 起转为线性加 1。',
  },
  {
    id: 'net-4',
    subject: 'net',
    topic: '快重传与快恢复',
    prompt: '在 TCP Reno 拥塞控制中，当发送方连续收到 3 个对同一序号的重复 ACK 时，会立刻执行什么操作？',
    options: [
      '将 ssthresh 设为当前 cwnd 的一半，并把 cwnd 直接重置为 1 重新慢启动',
      '立即重传丢失报文段，将 ssthresh 设为当前 cwnd 一半，并将 cwnd 设为新 ssthresh 进入拥塞避免',
      '忽略重复 ACK，一直等到重传计时器 RTO 超时后再重发整个窗口数据',
      '主动发送 RST 报文断开连接并通知应用层重连',
    ],
    correctIndex: 1,
    explanation:
      '收到 3 个冗余 ACK 说明网络仍有报文能到达对端，拥塞并不像超时那样严重：触发快重传 + 快恢复（ssthresh = cwnd/2，cwnd = ssthresh），避免退回 1 导致吞吐断崖下跌。',
  },
  {
    id: 'net-5',
    subject: 'net',
    topic: 'OSPF vs BGP',
    prompt: '关于互联网核心路由协议 OSPF 与 BGP 的对比，下列哪项陈述完全正确？',
    options: [
      'OSPF 是内部网关协议（链路状态算法），BGP 是自治系统间的外部网关协议（路径向量算法）',
      'OSPF 基于 TCP 179 端口传输路由表，而 BGP 直接封装在 IP 数据报中',
      'OSPF 与 BGP 都使用 Bellman-Ford 距离向量算法，并限制最大跳数为 15 跳',
      'BGP 仅负责计算自治系统（AS）内部最短物理路径，不考虑路由策略',
    ],
    correctIndex: 0,
    explanation:
      'OSPF 属 IGP，基于链路状态与 Dijkstra 算法，直接封装于 IP（协议号 89）；BGP 属 EGP，运行在 AS 之间，使用路径向量协议并通过 TCP 179 端口交换路由策略。',
  },
  {
    id: 'net-6',
    subject: 'net',
    topic: 'ARP与DNS协议',
    prompt: '主机在局域网内首次访问另一台同网段主机时，ARP 协议请求报文与响应报文的发送方式分别是？',
    options: [
      '请求用单播，响应也用单播',
      '请求用局域网广播，响应使用单播直接发回请求方',
      '请求用单播，响应用广播通知全网刷新转发表',
      '请求和响应都必须经过默认网关路由器转发',
    ],
    correctIndex: 1,
    explanation:
      'ARP 用于由 IP 解析 MAC 地址：由于发送方不知道目标 MAC，必须发广播帧询问“谁有这个 IP？”；目标主机收到后已知请求方 MAC，直接用单播回复自己的 MAC。',
  },
  {
    id: 'net-7',
    subject: 'net',
    topic: 'HTTP状态码',
    prompt: 'Web 开发与计网考试中，以下关于 HTTP 常见状态码语义的配对，哪一组完全准确？',
    options: [
      '301 临时重定向；304 服务器内部错误；403 未认证需要登录',
      '301 永久重定向；304 协商缓存命中未修改；401 未认证；403 已认证但无访问权限',
      '302 永久重定向；401 资源不存在；502 请求参数格式错误',
      '204 请求成功并返回完整 HTML；304 网关超时；504 禁止访问',
    ],
    correctIndex: 1,
    explanation:
      '301 为永久重定向（302 临时），304 表示 Not Modified（客户端可复用本地缓存），401 Unauthorized 强调缺少身份认证，403 Forbidden 表示服务端理解身份但拒绝授权。',
  },
  {
    id: 'net-8',
    subject: 'net',
    topic: 'CIDR子网划分',
    prompt: '某公司获得 CIDR 地址块 192.168.10.0/26，该子网的子网掩码和最多可分配给主机的有效 IP 数量分别是？',
    options: [
      '255.255.255.128，126 个',
      '255.255.255.192，62 个',
      '255.255.255.192，64 个',
      '255.255.255.224，30 个',
    ],
    correctIndex: 1,
    explanation:
      '前缀 /26 表示前 26 位为网络号，末字节前 2 位为 1（11000000 = 192），故掩码为 255.255.255.192；主机位 32-26=6 位，除去全 0 网络地址和全 1 广播地址，可用数为 2⁶ - 2 = 62。',
  },
  {
    id: 'net-9',
    subject: 'net',
    topic: 'CSMA/CD协议',
    prompt: '传统共享式以太网采用 CSMA/CD 协议，规定最小帧长为 64 字节（512 bit），其根本目的是？',
    options: [
      '确保帧头能完整装下 IPv6 的 128 位源与目的地址',
      '保证发送站在帧发送完毕之前，能够检测到往返传播时延（争用期 2τ）内可能发生的碰撞',
      '让交换机能够将每个以太网帧恰好切分为 8 个 TCP 报文段',
      '避免帧长过短时被 DNS 服务器误判为心跳包',
    ],
    correctIndex: 1,
    explanation:
      'CSMA/CD 要求“边发送边检测碰撞”，只有当帧的发送时延 ≥ 2τ（争用期），发送方才能在发完前收到最远端传回的碰撞信号；10Mbps 以太网争用期 51.2μs 对应 512 bit = 64 B。',
  },
  {
    id: 'net-10',
    subject: 'net',
    topic: 'TCP流量控制',
    prompt: 'TCP 的“流量控制（Flow Control）”与“拥塞控制（Congestion Control）”有何区别？',
    options: [
      '流量控制由接收方通过首部接收窗口 rwnd 控制发送速率；拥塞控制是全局感知网络负载调节 cwnd',
      '流量控制只工作在数据链路层，拥塞控制只工作在应用层',
      '流量控制决定最大发送窗口为 max(rwnd, cwnd)',
      'UDP 也内置了基于滑动窗口的端到端流量控制机制',
    ],
    correctIndex: 0,
    explanation:
      '流量控制是端到端防止接收方缓冲区溢出（看 rwnd），拥塞控制是防止整个网络过载（看 cwnd），实际发送窗口取 min(rwnd, cwnd)。',
  },

  // ==================== 3. 数据结构与算法 (DS) - 10 Qs ====================
  {
    id: 'ds-1',
    subject: 'ds',
    topic: '红黑树性质',
    prompt: '关于红黑树（Red-Black Tree）的平衡性质与性能，以下说法正确的是？',
    options: [
      '红黑树保证任意节点的左右子树高度差绝对值不超过 1',
      '从根到任意叶节点（NIL）的最长路径不会超过最短路径的 2 倍，查询/插入/删除最坏均为 O(log n)',
      '红黑树允许两个红色节点相邻，但根节点必须是红色',
      '红黑树插入后经常需要沿根一路向上旋转 O(log n) 次，比 AVL 树旋转更频繁',
    ],
    correctIndex: 1,
    explanation:
      '红黑树要求根黑、红不相邻、各路径黑高相同，因而最长（红黑交替）≤ 2×最短（全黑），保证 O(log n) 操作且插入最多 2 次旋转、删除最多 3 次旋转，旋转次数远少于严格平衡的 AVL 树。',
  },
  {
    id: 'ds-2',
    subject: 'ds',
    topic: 'AVL树平衡旋转',
    prompt: '向一棵 AVL 树插入新节点后，若最小不平衡子树的根节点的“左孩子的右子树（LR 型）”偏高导致失衡，应如何调整？',
    options: [
      '直接对最小不平衡子树根节点做一次右旋（LL 旋转）',
      '直接对最小不平衡子树根节点做一次左旋（RR 旋转）',
      '先对其左孩子左旋，再对根节点右旋（先左后右双旋）',
      '先对根节点右旋，再对其右孩子左旋（先右后左双旋）',
    ],
    correctIndex: 2,
    explanation:
      '记忆口诀：LL 单右旋、RR 单左旋、LR 先左后右双旋、RL 先右后左双旋。LR 型先左旋左孩子把折线拉直为 LL，再对根右旋恢复平衡。',
  },
  {
    id: 'ds-3',
    subject: 'ds',
    topic: 'B+树与B树对比',
    prompt: '数据库索引普遍采用 B+ 树而非普通 B 树，下面哪一项不是 B+ 树相较于 B 树的显著优势？',
    options: [
      '非叶节点不存具体记录数据，单页可容纳更多索引键，树高更矮、磁盘 I/O 更少',
      '所有叶节点按键值顺序用指针串联，范围查询与全表扫描只需顺链表遍历',
      '每次查询都必须落到叶节点，查询路径长度稳定一致',
      '单点查找命中根节点附近的热点键时，B+ 树无需走到叶节点即可立刻返回数据',
    ],
    correctIndex: 3,
    explanation:
      'B 树在内部节点也存数据，命中高层节点可提前返回；B+ 树所有数据记录都只存在叶节点，所以必须走到底层叶节点，但换来了更低的树高和极高效的区间范围扫描。',
  },
  {
    id: 'ds-4',
    subject: 'ds',
    topic: '排序算法稳定性',
    prompt: '下列四组排序算法中，全部属于“稳定排序”的一组是？',
    options: [
      '归并排序、直接插入排序、冒泡排序、基数排序',
      '快速排序、归并排序、冒泡排序、插入排序',
      '堆排序、希尔排序、归并排序、计数排序',
      '简单选择排序、快速排序、堆排序、希尔排序',
    ],
    correctIndex: 0,
    explanation:
      '经典口诀“快些选堆（快排、希尔、简单选择、堆排）不稳定”，而冒泡、插入、归并、基数、计数排序均能保持相等关键字元素的原始相对顺序。',
  },
  {
    id: 'ds-5',
    subject: 'ds',
    topic: '快速排序复杂度',
    prompt: '关于快速排序（QuickSort）的时间与空间复杂度，以下哪项描述最准确？',
    options: [
      '最坏时间复杂度为 O(n log n)，因此适合对最坏延迟极其敏感的实时系统',
      '当输入序列已基本有序且固定选首元素作基准时退化为 O(n²)，随机选枢轴或三数取中可有效避免',
      '快速排序不需要任何递归栈空间，最坏空间复杂度恒为 O(1)',
      '无论基准怎么选，快速排序每一趟划分都能把数组严格平分为两半',
    ],
    correctIndex: 1,
    explanation:
      '快排平均 O(n log n)、栈空间平均 O(log n)；但若数组已有序且固定选端点数作 pivot，划分极度失衡，时间退化为 O(n²)、递归栈深达 O(n)。',
  },
  {
    id: 'ds-6',
    subject: 'ds',
    topic: '堆排序建堆与复杂度',
    prompt: '对含 n 个元素的无序数组采用自底向上（Floyd 算法）原地建立大根堆，其建堆阶段与完整堆排序的时间复杂度分别是？',
    options: [
      '建堆 O(n log n)，堆排序 O(n²)',
      '建堆 O(n)，堆排序 O(n log n)',
      '建堆 O(log n)，堆排序 O(n log n)',
      '建堆 O(n)，堆排序 O(n)',
    ],
    correctIndex: 1,
    explanation:
      '自底向上建堆时，绝大多数节点都在底层、下滤高度极小，级数求和收敛为严紧的 O(n)；随后执行 n-1 次取堆顶与下滤调整，总时间复杂度最坏与平均均为 O(n log n)。',
  },
  {
    id: 'ds-7',
    subject: 'ds',
    topic: 'Dijkstra vs Bellman-Ford',
    prompt: '求单源最短路径时，关于 Dijkstra 算法与 Bellman-Ford 算法的适用条件，正确的是？',
    options: [
      'Dijkstra 算法基于贪心策略，要求图中所有边权均非负；Bellman-Ford 可处理负权边并检测负权环',
      'Dijkstra 算法可以正确处理负权边，只是不能有负权环',
      'Bellman-Ford 算法时间复杂度为 O((V+E) log V)，比优先队列版 Dijkstra 更快',
      '两种算法都只能用于无向图，无法用于有向加权图',
    ],
    correctIndex: 0,
    explanation:
      'Dijkstra 一旦某顶点出队确定最短路便不再松弛，若有负权边会破坏贪心最优子结构；Bellman-Ford 对所有边松弛 V-1 轮（复杂度 O(VE)），第 V 轮若还能松弛则存在负权环。',
  },
  {
    id: 'ds-8',
    subject: 'ds',
    topic: 'KMP算法',
    prompt: '在长度为 n 的主串中查找长度为 m 的模式串时，KMP 算法之所以能做到 O(n + m) 的核心原因是？',
    options: [
      '先对主串和模式串做快速排序后再二分查找',
      '失配时主串指针不回溯，仅根据模式串预处理出的 next 数组（最长相等前后缀）右移模式串',
      '将模式串拆分为单个字符存入红黑树并发比对',
      '每次失配都将主串指针直接向后跳 m 个字符',
    ],
    correctIndex: 1,
    explanation:
      'KMP 预先计算模式串各位置的公共前后缀信息（next/prefix 表），匹配失败时利用已匹配前缀直接跳转模式串指针，主串指针只进不退，时间复杂度线性 O(n + m)。',
  },
  {
    id: 'ds-9',
    subject: 'ds',
    topic: '哈夫曼编码',
    prompt: '用 n 个不同字符及其出现频次构造哈夫曼树（Huffman Tree）用于无损压缩编码，以下性质必然成立的是？',
    options: [
      '该哈夫曼树中度为 1 的节点个数等于 n - 1',
      '所有字符都位于叶节点，属于最优前缀编码，且整棵树总节点数为 2n - 1',
      '出现频次越高的字符在树中深度越深、编码比特位越长',
      '对于同一组权值，构造出的哈夫曼树形态和每个字符的 0/1 编码一定全球唯一',
    ],
    correctIndex: 1,
    explanation:
      '哈夫曼树只有度为 0 和度为 2 的节点（n₀ = n，n₂ = n-1，总数 2n-1）；高频字符离根更近编码更短；左右子树交换会产生不同编码方案但带权路径长度 WPL 唯一最优。',
  },
  {
    id: 'ds-10',
    subject: 'ds',
    topic: '哈希冲突处理',
    prompt: '关于哈希表（散列表）处理冲突的“开放定址法（线性探测）”与“拉链法（链地址法）”，下列说法正确的是？',
    options: [
      '线性探测容易产生同义词与非同义词混杂的“堆积（一次聚集）”现象，且不能直接物理置空删除元素',
      '拉链法的装填因子 α 绝对不能大于 1，否则会立刻溢出崩溃',
      '线性探测删除元素时只需将该槽位清空即可，不影响后续查找探测链',
      '拉链法比线性探测具备更好的 CPU 缓存空间局部性',
    ],
    correctIndex: 0,
    explanation:
      '线性探测易引发聚集，且删除必须做“墓碑逻辑删除”否则会截断查找链；拉链法把冲突元素挂在链表上，支持 α > 1 且删除简单，但链表指针跳跃对缓存不如数组友好。',
  },

  // ==================== 4. 数据库系统 (DB) - 10 Qs ====================
  {
    id: 'db-1',
    subject: 'db',
    topic: '事务ACID与日志',
    prompt: '在关系型数据库（如 MySQL InnoDB）中，事务 ACID 四大特性与底层实现机制的对应关系正确的是？',
    options: [
      '原子性靠 Redo 日志保证，持久性靠 Undo 日志保证',
      '原子性靠 Undo 日志实现回滚，持久性靠 Redo 日志（WAL）保证，隔离性靠锁与 MVCC 实现',
      '隔离性仅靠 B+ 树索引即可自动保证，无需任何锁机制',
      '一致性只靠数据库引擎自动保障，与应用层业务逻辑约束无关',
    ],
    correctIndex: 1,
    explanation:
      'InnoDB 中 Undo Log 记录逻辑逆操作用于回滚（保障原子性）和构建 MVCC 历史版本；Redo Log 顺序写盘用于崩溃恢复重做（保障持久性）；锁 + MVCC 实现隔离性。',
  },
  {
    id: 'db-2',
    subject: 'db',
    topic: 'MySQL默认隔离级别与MVCC',
    prompt: 'MySQL InnoDB 存储引擎的默认事务隔离级别是什么？它如何处理快照读与当前读的幻读问题？',
    options: [
      '读已提交（Read Committed），完全依赖表级排他锁防止幻读',
      '可重复读（Repeatable Read），快照读依靠 MVCC ReadView，当前读依靠临键锁（Next-Key Lock）防止幻读',
      '读未提交（Read Uncommitted），通过双写缓冲区消除脏读',
      '可串行化（Serializable），所有 SELECT 语句默认不加任何锁',
    ],
    correctIndex: 1,
    explanation:
      'InnoDB 默认是 Repeatable Read：普通 SELECT 在事务首次查询时生成 ReadView 实现可重复快照读；SELECT ... FOR UPDATE 等当前读则用行锁 + 间隙锁（Next-Key Lock）阻断幻影行插入。',
  },
  {
    id: 'db-3',
    subject: 'db',
    topic: '并发事务异常',
    prompt: '事务 T1 先执行范围查询得到 5 条订单记录，随后事务 T2 插入 1 条符合条件的新订单并提交，T1 再次执行同一范围查询发现变成了 6 条。这属于哪种并发异常？',
    options: ['脏读（Dirty Read）', '不可重复读（Non-Repeatable Read）', '幻读（Phantom Read）', '丢失更新（Lost Update）'],
    correctIndex: 2,
    explanation:
      '脏读指读到未提交数据；不可重复读侧重同一行数据被 UPDATE 修改导致值变化；幻读侧重同条件范围查询因他人 INSERT/DELETE 导致结果集行数增减。',
  },
  {
    id: 'db-4',
    subject: 'db',
    topic: 'B+树聚簇索引与回表',
    prompt: '在 InnoDB 表中，若对非主键列 `email` 建立普通二级索引并执行 `SELECT * FROM users WHERE email = "a@b.com"`，为什么通常会发生“回表”？',
    options: [
      '因为二级索引底层采用哈希表，不支持等值查询',
      '因为二级索引叶节点只存索引列与主键值，需再拿主键去聚簇索引树中检索完整行记录',
      '因为 InnoDB 每次查询二级索引前都必须先全表扫描一遍主表',
      '因为 `email` 是字符串类型，无法放进 B+ 树叶节点',
    ],
    correctIndex: 1,
    explanation:
      'InnoDB 主键树即聚簇索引（叶节点存整行数据），二级索引叶节点只存 `(二级索引键, 主键ID)`。若查询字段未全部被二级索引覆盖，就要根据主键再查一次聚簇索引即“回表”。',
  },
  {
    id: 'db-5',
    subject: 'db',
    topic: '关系范式 2NF/3NF',
    prompt: '在关系数据库规范化理论中，从第二范式（2NF）提升到第三范式（3NF）的核心目标是消除什么？',
    options: [
      '消除属性中的多值复合列（非原子属性）',
      '消除非主属性对候选码的“部分函数依赖”',
      '消除非主属性对候选码的“传递函数依赖”',
      '消除所有外键约束以提升连接查询速度',
    ],
    correctIndex: 2,
    explanation:
      '1NF 要求属性不可再分；2NF 消除非主属性对组合码的部分函数依赖；3NF 进一步消除非主属性对码的传递函数依赖（即不能出现 码 → A → B 且 A 非码）。',
  },
  {
    id: 'db-6',
    subject: 'db',
    topic: 'BCNF范式',
    prompt: '以下关于 BCNF（Boyce-Codd 范式）的定义，最精准的一项是？',
    options: [
      '关系模式满足 3NF 就一定自动满足 BCNF',
      '关系模式中每一个非平凡函数依赖 X → Y 的决定因素 X 都必须包含候选码（即超码）',
      '关系表中最多只能有 3 个属性列且不能存在复合主键',
      '将关系模式无损分解为 BCNF 时，一定能同时保持所有原有函数依赖',
    ],
    correctIndex: 1,
    explanation:
      'BCNF 要求所有非平凡依赖的左侧都是超码，比 3NF 更严格（消除了主属性对码的部分与传递依赖）；注意 BCNF 分解一定可做到无损连接，但不一定总能保持全部函数依赖。',
  },
  {
    id: 'db-7',
    subject: 'db',
    topic: '两阶段封锁协议 2PL',
    prompt: '关于数据库并发控制中的两阶段封锁协议（2PL，Two-Phase Locking），下列说法正确的是？',
    options: [
      '事务分为只加锁的增长阶段和只释放锁的缩减阶段，遵守 2PL 的调度一定是冲突可串行化的，但仍可能发生死锁',
      '只要遵守基础 2PL，就既能保证可串行化又能彻底杜绝死锁和级联回滚',
      '2PL 要求事务在释放第一个锁之后，只要有需要仍可以继续申请新的排他锁',
      '2PL 只能在单核单线程数据库中使用',
    ],
    correctIndex: 0,
    explanation:
      '基础 2PL 是冲突可串行化的充分条件，但两个事务可能互相等待对方持有的锁导致死锁；要避免级联回滚需升级为严格 2PL（Strict 2PL，直到事务提交/中止才释放排他锁）。',
  },
  {
    id: 'db-8',
    subject: 'db',
    topic: 'WAL预写日志',
    prompt: '数据库普遍采用 WAL（Write-Ahead Logging，预写日志）技术，其核心约束与性能优势是？',
    options: [
      '必须先把脏数据页刷入磁盘，再把日志写入内存缓冲区',
      '修改内存数据页落盘之前必须先将对应日志顺序持久化到磁盘，把随机写转化为高效的顺序写并支持崩溃恢复',
      'WAL 只有在执行 SELECT 只读查询时才需要记录日志',
      '开启 WAL 后数据库不再需要 Buffer Pool 内存缓冲池',
    ],
    correctIndex: 1,
    explanation:
      'WAL 规定“日志先行”：事务提交时只需将 Redo 日志顺序追加刷盘（速度极快），脏页可在后台异步批量刷盘，即使突然断电也能靠日志重做恢复已提交修改。',
  },
  {
    id: 'db-9',
    subject: 'db',
    topic: '联合索引最左前缀',
    prompt: '某表建立了联合 B+ 树索引 `idx_abc (a, b, c)`。执行以下哪条 SQL 查询时，通常无法有效利用该联合索引的有序性进行检索？',
    options: [
      'WHERE a = 10 AND b = 20 AND c = 30',
      'WHERE a = 10 AND b > 20',
      'WHERE b = 20 AND c = 30（缺失最左列 a）',
      'WHERE a = 10 ORDER BY b',
    ],
    correctIndex: 2,
    explanation:
      '联合索引按 `(a, b, c)` 字典序排列：全局按 `a` 有序，仅在 `a` 相同时 `b` 才有序。跳过最左列 `a` 直接查 `b` 和 `c` 违背最左前缀原则，无法利用 B+ 树二分定位。',
  },
  {
    id: 'db-10',
    subject: 'db',
    topic: 'SQL逻辑执行顺序',
    prompt: '在标准 SQL 查询中，关于 `WHERE` 与 `HAVING` 子句的执行时机与职责区别，正确的是？',
    options: [
      'WHERE 在 GROUP BY 分组之后执行，专门用于过滤聚合函数如 COUNT(*)',
      'WHERE 在 GROUP BY 之前过滤原始行记录（不能用聚合函数），HAVING 在 GROUP BY 之后过滤分组结果',
      'HAVING 永远在 FROM 之后第一步执行，用来替代 JOIN 条件',
      'WHERE 和 HAVING 语义完全相同，只是关键字拼写习惯不同',
    ],
    correctIndex: 1,
    explanation:
      'SQL 逻辑执行顺序为 `FROM/JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT`。因此先用 WHERE 筛掉无关行，分组后再用 HAVING 筛聚合值。',
  },

  // ==================== 5. 机器学习与计组 (ML & COA) - 10 Qs ====================
  {
    id: 'ml-1',
    subject: 'ml',
    topic: '过拟合与L1/L2正则化',
    prompt: '在线性模型或神经网络训练中，关于 L1 正则化（Lasso）与 L2 正则化（Ridge）的典型效果，表述准确的是？',
    options: [
      'L1 正则化容易使部分权重恰好变为 0，产生稀疏解便于特征选择；L2 正则化使权重平滑衰减但通常不为 0',
      'L2 正则化在坐标轴顶点处不可导，因此比 L1 更容易得到全零稀疏特征权重',
      '增大正则化系数 λ 会让模型复杂度大幅上升，从而加剧过拟合',
      '正则化项只能用于分类任务，不能用于回归任务的损失函数',
    ],
    correctIndex: 0,
    explanation:
      'L1 约束域是菱形，等高线极易相交在坐标轴顶点上导致某些维度权重严格为 0（特征选择）；L2 约束域是圆形，对大权重惩罚更重，使各权重整体缩小且更稳定。',
  },
  {
    id: 'ml-2',
    subject: 'ml',
    topic: '精确率与召回率',
    prompt: '在癌症早期筛查二分类任务中，我们最不希望漏诊真正患病的患者（即要极力减少假反例 FN），此时应重点优先拉高哪个指标？',
    options: [
      '精确率 Precision = TP / (TP + FP)',
      '召回率 Recall = TP / (TP + FN)',
      '假正率 FPR = FP / (FP + TN)',
      '训练集的均方误差 MSE',
    ],
    correctIndex: 1,
    explanation:
      'Recall（召回率/查全率）衡量所有真实正例中被成功检出的比例，漏诊对应 FN，减少 FN 即可提升召回率；垃圾邮件拦截怕误杀正常邮件则更关注精确率 Precision。',
  },
  {
    id: 'ml-3',
    subject: 'ml',
    topic: 'ROC曲线与AUC',
    prompt: '关于二分类评估工具 ROC 曲线与 AUC 值，下列哪项说法是正确的？',
    options: [
      'ROC 曲线横轴为召回率 TPR，纵轴为精确率 Precision',
      'AUC = 0.5 对应随机猜测水平，且 ROC-AUC 对正负样本类别不平衡具有较强鲁棒性',
      'AUC 越接近 0 表示分类器性能越完美，没有任何分类误差',
      'ROC 曲线只能在固定分类阈值 0.5 时画出一个孤立点',
    ],
    correctIndex: 1,
    explanation:
      'ROC 曲线遍历所有阈值，横轴为 FPR、纵轴为 TPR；AUC 表示随机抽取一个正样本和一个负样本时，模型给正样本打分更高的概率，0.5 为随机猜测，越接近 1 越好。',
  },
  {
    id: 'ml-4',
    subject: 'ml',
    topic: 'SVM间隔与核技巧',
    prompt: '支持向量机（SVM）中使用“核技巧（Kernel Trick）”解决线性不可分问题的精妙之处在于？',
    options: [
      '把所有训练样本直接降维到一维直线上再计算均值',
      '无需显式构造高维映射坐标，直接在原空间用核函数计算高维特征内积，避免维数灾难',
      '通过随机丢弃 50% 的训练样本来强行让数据变得线性可分',
      '核函数保证所有训练样本都成为支持向量参与决策边界计算',
    ],
    correctIndex: 1,
    explanation:
      'SVM 求解对偶问题仅依赖样本内积；核函数 K(x, z) = ⟨φ(x), φ(z)⟩ 直接算出隐式高维空间的内积，既实现非线性边界又避免显式高维爆炸，且超平面仅由少数支持向量决定。',
  },
  {
    id: 'ml-5',
    subject: 'ml',
    topic: '反向传播与梯度消失',
    prompt: '深层神经网络若全部采用 Sigmoid 激活函数，反向传播时极易发生“梯度消失”，最直接的数学原因是？',
    options: [
      'Sigmoid 函数的值域为 (-∞, +∞)，导致前向传播数值无限膨胀',
      'Sigmoid 导数最大值仅为 0.25，深层链式法则连乘后梯度呈指数级衰减趋近于 0',
      'Sigmoid 函数处处不可导，根本无法使用梯度下降法',
      'Sigmoid 会强制把所有输入特征映射为负数',
    ],
    correctIndex: 1,
    explanation:
      'Sigmoid(x) 的导数 σ(x)(1-σ(x)) 最大不过 0.25，饱和区更接近 0；反向传播每过一层就乘一个小于 1 的数，底层参数几乎得不到更新。ReLU、残差连接和 BN 能有效缓解此问题。',
  },
  {
    id: 'ml-6',
    subject: 'ml',
    topic: 'K-Means聚类',
    prompt: '关于经典无监督聚类算法 K-Means 的特性，下列哪一项描述准确？',
    options: [
      'K-Means 能够自动推断出最优簇数量 K，不需要人工预设',
      '对初始质心选择和异常离群点较敏感，易收敛到局部最优，更适合球形/凸形簇分布',
      'K-Means 必须依赖带标签的训练数据才能迭代更新簇中心',
      '对于同心圆或月牙形等非凸流形数据，K-Means 的聚类效果优于 DBSCAN',
    ],
    correctIndex: 1,
    explanation:
      'K-Means 需事先指定 K 值，迭代做“按欧氏距离分配簇 + 求均值更新质心”，目标非凸故依赖初始点（可用 K-Means++ 改善），且均值易被离群点拉偏。',
  },
  {
    id: 'ml-7',
    subject: 'ml',
    topic: '集成学习：偏差与方差',
    prompt: '在机器学习集成学习方法中，Bagging（如随机森林）与 Boosting（如 GBDT/AdaBoost）在“偏差-方差权衡”上的主要侧重点分别是？',
    options: [
      'Bagging 并行训练多棵深树取平均主要降低方差；Boosting 串行拟合残差主要降低偏差',
      'Bagging 只能降低偏差不能降方差；Boosting 只能降方差不能降偏差',
      '随机森林每一棵决策树都必须使用全部样本和全部特征以增强相关性',
      'Boosting 算法中后一轮基学习器完全不关心前一轮的预测错误',
    ],
    correctIndex: 0,
    explanation:
      'Bagging 通过自助采样（Bootstrap）与特征随机采样并行训练弱相关高方差基模型并投票/均值，显著压低方差；Boosting 串行聚焦先前错分样本或残差，逐步压低偏差。',
  },
  {
    id: 'ml-8',
    subject: 'ml',
    topic: 'CPU五级流水线冒险',
    prompt: '经典 RISC 五级流水线（IF-ID-EX-MEM-WB）中，若下条指令马上要用到上条 ALU 算术指令刚算出的寄存器结果，最常用的硬件化解手段是？',
    options: [
      '把所有寄存器改为慢速机械硬盘存储',
      '采用数据转发/旁路技术（Forwarding），直接把 EX/MEM 级计算结果前递给下条指令的 ALU 输入端',
      '关闭指令流水线，退回单周期串行处理器执行',
      '增加 L3 Cache 容量即可彻底消除该数据相关',
    ],
    correctIndex: 1,
    explanation:
      '这属于 RAW（写后读）数据冒险。通过 Forwarding 旁路电路，无需苦等前一条指令走到 WB 写回寄存器，直接把结果送入下一条指令的 EX 阶段即可避免流水线停顿（Load-Use 冒险仍需停顿 1 拍）。',
  },
  {
    id: 'ml-9',
    subject: 'ml',
    topic: 'Cache地址映射方式',
    prompt: '在计算机组成原理的 Cache 存储系统中，对比直接映射、全相联映射与组相联映射，以下结论正确的是？',
    options: [
      '直接映射块冲突率最低，但硬件比较器电路最复杂昂贵',
      '全相联映射允许主存块放入任意 Cache 行（冲突率最低），组相联映射则是折中方案兼顾命中率与硬件成本',
      '直接映射不需要在 Cache 行中保存任何 Tag 标记位',
      '提高 Cache 组相联路数一定能缩短单次 Cache 命中时的电路访问延迟',
    ],
    correctIndex: 1,
    explanation:
      '直接映射位置固定，比较器只需 1 个但易“抖动冲突”；全相联任意放但需并行比对所有行 Tag 开销巨大；现代 CPU 普遍采用 4/8/16 路组相联做黄金折中。',
  },
  {
    id: 'ml-10',
    subject: 'ml',
    topic: '多核Cache一致性MESI',
    prompt: '多核处理器中广泛使用 MESI 协议维持各核私有 Cache 一致性。其中 M、E、S、I 四个状态字母分别代表？',
    options: [
      'Master / Empty / Sync / Idle',
      'Modified（已修改）/ Exclusive（独占）/ Shared（共享）/ Invalid（无效）',
      'Memory / Execute / Store / Interrupt',
      'Multi / Entry / Stack / Index',
    ],
    correctIndex: 1,
    explanation:
      'MESI 利用总线嗅探（Snooping）维护缓存行四态：M 为本核独占且已修改脏数据；E 为本核独占且与主存一致；S 为多核共享干净副本；I 表示该缓存行已失效须重新加载。',
  },

  // ==================== 6. Java与软件工程 (JAVA/SE) - 10 Qs ====================
  {
    id: 'java-1',
    subject: 'java',
    topic: 'JVM运行时数据区',
    prompt: '在 JVM（Java 虚拟机）内存模型中，下列哪一组内存区域属于“每个线程私有”，而不是所有线程共享的？',
    options: [
      'Java 堆（Heap）与元空间（Metaspace）',
      '程序计数器（PC Register）、Java 虚拟机栈、本地方法栈',
      'Java 堆、字符串常量池、方法区',
      '程序计数器、Java 堆、直接内存（Direct Memory）',
    ],
    correctIndex: 1,
    explanation:
      '线程私有区随线程生灭，包括程序计数器（唯一不会 OOM 的区域）、虚拟机栈和本地方法栈；堆与方法区/元空间则由进程内所有线程共享，是 GC 的主战场。',
  },
  {
    id: 'java-2',
    subject: 'java',
    topic: 'JVM分代垃圾回收',
    prompt: 'JVM 分代垃圾回收机制中，为什么新生代（Eden + Survivor）普遍采用“复制算法”，而老年代常用“标记-清除”或“标记-整理”算法？',
    options: [
      '新生代绝大多数对象“朝生夕死”存活率极低，复制少量存活对象开销极小且无碎片；老年代存活率高且缺乏额外担保空间',
      '复制算法完全不需要额外的内存空间，因此最适合容量巨大的老年代',
      '标记-整理算法不需要移动存活对象，所以速度比新生代复制算法更快',
      '老年代的对象永远不会被垃圾回收器回收',
    ],
    correctIndex: 0,
    explanation:
      '弱分代假说表明新生代约 98% 对象很快消亡，按 8:1:1 划分 Eden 与两块 Survivor 做复制算法高效且无内存碎片；老年代对象存活率高，若用复制算法需浪费一半空间且复制成本过大。',
  },
  {
    id: 'java-3',
    subject: 'java',
    topic: 'JDK 8 HashMap底层结构',
    prompt: '在 JDK 8 的 `HashMap` 实现中，哈希桶内的链表在满足什么条件时会转化为红黑树（树化）？',
    options: [
      '链表长度达到 4 时立即转化为红黑树',
      '链表长度超过 8（插入第 9 个节点时）且底层哈希桶数组容量 ≥ 64 时树化（否则优先执行数组扩容）',
      '只要插入总元素个数超过 16 就把所有桶全部转为红黑树',
      'JDK 8 的 HashMap 底层只用红黑树，彻底移除了数组和链表',
    ],
    correctIndex: 1,
    explanation:
      'JDK 8 HashMap 树化有两个门槛：单桶链表长度超过 8（`TREEIFY_THRESHOLD = 8`，即插入第 9 个节点、遍历计数 `binCount >= 7` 时触发 `treeifyBin`）且底层哈希桶数组容量 ≥ 64（若容量 < 64 则优先执行数组扩容 resize 分散哈希冲突）；当节点数降到 ≤ 6 时退化回链表，避免频繁转换抖动。',
  },
  {
    id: 'java-4',
    subject: 'java',
    topic: 'synchronized与volatile',
    prompt: '在 Java 多线程并发编程中，对比关键字 `volatile` 与 `synchronized`，下列说法完全准确的是？',
    options: [
      '给 int 变量加上 volatile 后，多线程执行 `count++` 就绝对是线程安全的',
      'volatile 保证内存可见性与禁止指令重排，但不保证复合操作原子性；synchronized 可同时保证原子性、可见性与有序性',
      'volatile 会导致线程阻塞挂起和操作系统内核态切换，开销远高于 synchronized',
      'synchronized 只能修饰静态方法，不能修饰代码块',
    ],
    correctIndex: 1,
    explanation:
      '`count++` 包含“读-改-写”三步，volatile 只保证每次读到最新值并插入内存屏障防重排，无法保证三步原子执行；需要原子性应使用 synchronized 或 AtomicInteger。',
  },
  {
    id: 'java-5',
    subject: 'java',
    topic: 'CAS与ABA问题',
    prompt: 'Java 并发包（JUC）大量采用 CAS（Compare-And-Swap）乐观锁机制，关于其经典“ABA 问题”及解法，正确的是？',
    options: [
      'ABA 指线程被阻塞超过 3 次自动死亡，必须用 synchronized 替代解决',
      'ABA 指变量从 A 改为 B 又改回 A，CAS 误判未变动；可通过 `AtomicStampedReference` 附带版本号/时间戳解决',
      '只要把变量声明为 final 就可以在运行时用 CAS 反复修改并避免 ABA',
      'ABA 问题只会在单线程程序中出现，多线程下不会发生',
    ],
    correctIndex: 1,
    explanation:
      'CAS 只比对当前值是否等于期望值，若期间经历了 A → B → A 变化可能引发链表节点错乱；引入递增版本号（AtomicStampedReference）比对“值 + 版本号”即可根治。',
  },
  {
    id: 'java-6',
    subject: 'java',
    topic: 'Spring IoC与AOP',
    prompt: '关于 Spring 框架的两大核心基石 IoC（控制反转）与 AOP（面向切面编程），以下描述正确的是？',
    options: [
      'IoC 将对象的创建与依赖注入交由容器统一管理以解耦；AOP 基于动态代理（JDK/CGLIB）实现日志、事务等横切逻辑复用',
      'Spring AOP 通过在编译期强行改写 JDK 标准库字节码来运行，不支持运行时动态代理',
      '使用 Spring IoC 后，所有 Bean 默认都是每次获取都新建一个多例（Prototype）实例',
      'AOP 只能用于数据库连接池，不能用于权限校验或耗时监控',
    ],
    correctIndex: 0,
    explanation:
      'IoC/DI 反转了对象依赖获取控制权（Bean 默认单例 Singleton）；Spring AOP 在运行时通过 JDK 动态代理（接口）或 CGLIB（子类继承）编织切面，优雅解耦事务、鉴权和日志。',
  },
  {
    id: 'java-7',
    subject: 'java',
    topic: 'Spring三级缓存循环依赖',
    prompt: 'Spring 容器利用“三级缓存”机制巧妙化解了部分 Bean 的循环依赖问题，但它仍然无法解决哪种循环依赖？',
    options: [
      '单例 Bean 之间的 Setter 方法循环依赖',
      '单例 Bean 之间的 `@Autowired` 字段注入循环依赖',
      '两个 Bean 互相通过“构造器注入”形成的循环依赖（未加 `@Lazy`）',
      '带有 AOP 切面代理的单例 Bean 之间的字段循环依赖',
    ],
    correctIndex: 2,
    explanation:
      '三级缓存需要在对象“实例化（调完构造器）之后、属性填充之前”把早期工厂放入缓存暴露出去；若双方都卡在构造器注入阶段，连半成品对象都造不出来，因此会抛出循环依赖异常。',
  },
  {
    id: 'java-8',
    subject: 'java',
    topic: '设计模式：DCL单例',
    prompt: '在 Java 中编写线程安全的“双重检查锁定（DCL）单例模式”时，为何必须给静态实例字段加上 `volatile` 修饰？',
    options: [
      '为了让多个线程可以同时创建出多个不同的单例副本',
      '防止 `new Singleton()` 的指令重排序导致其他线程拿到“已分配地址但尚未完成初始化”的半成品对象',
      '因为不加 volatile 时 Java 编译器会禁止在方法中使用 synchronized 关键字',
      '为了让该单例对象能够被垃圾回收器在每次方法调用后立刻回收',
    ],
    correctIndex: 1,
    explanation:
      '`instance = new Singleton()` 分三步：分配内存、初始化对象、将引用指向内存。若第 2、3 步重排，另一线程外层判空为非 null 便直接拿走未初始化完的半成品对象，加 volatile 可禁止重排。',
  },
  {
    id: 'java-9',
    subject: 'java',
    topic: '面向对象SOLID原则',
    prompt: '软件工程 SOLID 设计原则中，核心思想为“软件实体应当对扩展开放，对修改关闭”的是哪一条原则？',
    options: [
      '单一职责原则（SRP）',
      '开闭原则（OCP）',
      '迪米特法则（LoD）',
      '接口隔离原则（ISP）',
    ],
    correctIndex: 1,
    explanation:
      '开闭原则（Open-Closed Principle）是面向对象设计的灵魂：需求演进时优先通过抽象、多态与组合新增扩展模块，尽量避免直接改动已稳定通过测试的既有核心代码。',
  },
  {
    id: 'java-10',
    subject: 'java',
    topic: '测试金字塔与敏捷开发',
    prompt: '在现代软件工程的“测试金字塔（Test Pyramid）”模型中，自底向上（数量从多到少、执行速度从快到慢）的正确层级排序是？',
    options: [
      '端到端 UI 测试 → 集成测试 → 单元测试',
      '单元测试 → 集成测试 → 端到端（E2E / UI）测试',
      '压力性能测试 → 探索性手工测试 → 单元测试',
      '集成测试 → 单元测试 → 代码静态扫描',
    ],
    correctIndex: 1,
    explanation:
      '测试金字塔主张底层铺设大量快速、隔离、低成本的单元测试，中层辅以适量集成测试验证模块协作，顶层保留少量关键路径 E2E/UI 测试以控制维护成本。',
  },

  // ==================== 7. C++ 与面向对象 (CPP/OOP) - 10 Qs ====================
  {
    id: 'cpp-1',
    subject: 'cpp',
    topic: '虚析构函数',
    prompt: '在 C++ 继承体系中，当通过基类指针释放动态分配的派生类对象（如 Base* p = new Derived(); delete p;）时，为何通常需要将基类析构函数声明为 virtual？',
    options: [
      '确保 delete 基类指针时先调用派生类析构函数再调用基类析构函数，防止派生类资源泄漏',
      '只有声明为 virtual 的析构函数才能在派生类中被重载出带参数的析构版本',
      '如果不声明为 virtual，C++ 编译器会直接报错禁止派生类继承该基类',
      '虚析构函数可以自动跳过基类析构过程，从而加快对象销毁速度',
    ],
    correctIndex: 0,
    explanation:
      '若基类析构函数非虚，delete 基类指针属于未定义行为（通常仅执行基类析构），导致派生类独有成员资源无法释放；将其设为 virtual 后，析构按“先派生类、后基类”顺序完整执行。',
  },
  {
    id: 'cpp-2',
    subject: 'cpp',
    topic: '三/五法则与深拷贝',
    prompt: '某 C++ 类内部通过裸指针管理堆内存（如 char* buf），若未自定义拷贝构造函数与拷贝赋值运算符而使用编译器默认生成的版本，执行对象拷贝后析构极易引发什么严重问题？',
    options: [
      '对象占用栈空间翻倍，导致编译阶段链接失败',
      '默认浅拷贝仅复制指针地址，两对象共享同一块堆内存，析构时发生重复释放（Double Free）崩溃',
      '默认拷贝构造函数会自动把裸指针转为 std::unique_ptr 导致无法编译',
      '默认浅拷贝会深层复制整个堆区数组，但忘记复制类中的 int 成员变量',
    ],
    correctIndex: 1,
    explanation:
      '依据 C++ 三/五法则（Rule of Three/Five），管理动态资源的类必须自定义深拷贝、析构与移动语义；默认的浅拷贝只拷贝指针值，两个对象析构时会对同一地址重复 delete 引发未定义崩溃。',
  },
  {
    id: 'cpp-3',
    subject: 'cpp',
    topic: 'const 指针辨析',
    prompt: '关于 C++ 中指针与 const 结合的两种常见声明 const int *p 与 int * const q，以下辨析完全准确的是？',
    options: [
      'const int *p 表示指针本身不能修改指向；int * const q 表示不能通过 q 修改所指整数的值',
      'const int *p 指向常量整数（不能通过 *p 改值，但 p 可改指向）；int * const q 是常量指针（q 不可改指向，但可改 *q）',
      '两者完全等价，都既不能改变指针指向，也不能修改所指向内存中的整数值',
      'int * const q 无需在定义时初始化，后续随时可以赋给它新的变量地址',
    ],
    correctIndex: 1,
    explanation:
      '巧记口诀“左定值、右定向”（以 * 为界）：const 在 * 左侧修饰所指数据，*p 只读而 p 可变；const 在 * 右侧修饰指针本身，q 必须初始化且不可改指向，但 *q 可写。',
  },
  {
    id: 'cpp-4',
    subject: 'cpp',
    topic: 'std::vector 扩容与迭代器失效',
    prompt: '关于 C++ STL 容器 std::vector 的尾部插入 push_back() 性能与迭代器失效规则，下列说法正确的是？',
    options: [
      '每次 push_back() 都严格 O(1) 且永远不会重新分配底层内存',
      '按几何倍数（如 1.5x 或 2x）扩容使 push_back() 均摊复杂度为 O(1)，但触发重新分配时原有全部迭代器、指针和引用均会失效',
      'push_back() 触发扩容时只会让末尾元素的迭代器失效，指向首元素的迭代器依然安全有效',
      'std::vector 底层采用分段链表实现，不支持 O(1) 随机下标访问',
    ],
    correctIndex: 1,
    explanation:
      'vector 底层为连续数组，容量不足时按倍增策略申请新内存并迁移元素，均摊时间复杂度为 O(1)；但一旦扩容搬移内存，旧内存被释放，所有指向原空间的迭代器与引用全部失效（可提前 reserve 规避）。',
  },
  {
    id: 'cpp-5',
    subject: 'cpp',
    topic: 'std::map vs std::unordered_map',
    prompt: '在 C++ STL 关联容器中，对比 std::map 与 std::unordered_map 的底层数据结构及查找复杂度，最准确的是？',
    options: [
      'std::map 底层通常为红黑树，按键有序且查找稳定 O(log n)；std::unordered_map 底层为哈希表，平均 O(1) 但最坏退化为 O(n)',
      'std::map 底层为哈希表，支持 O(1) 查找；std::unordered_map 底层为 AVL 树，按键升序遍历',
      '两者底层都使用 B+ 树，唯一区别是 unordered_map 允许键重复',
      'std::unordered_map 要求键类型必须重载 < 运算符，而 std::map 要求键提供 std::hash 特化',
    ],
    correctIndex: 0,
    explanation:
      'std::map 基于自平衡二叉搜索树（红黑树），中序遍历按键有序且最坏 O(log n)；std::unordered_map 基于桶链哈希表，平均 O(1) 但极端哈希冲突下退化至 O(n)，且不保证元素顺序。',
  },
  {
    id: 'cpp-6',
    subject: 'cpp',
    topic: '多态与虚函数表 vtable',
    prompt: '关于 C++ 运行时多态（动态绑定）的常见底层实现机制——虚函数表（vtable）与虚表指针（vptr），以下描述正确的是？',
    options: [
      '同一个类的每个对象实例都各自复制一份完整的虚函数表副本存放在栈区',
      '每个包含虚函数的类共享一张虚函数表（存虚函数地址），该类的每个对象隐含一个 vptr 指向所属类的 vtable 实现动态派发',
      '静态成员函数、构造函数和普通内联友元函数都可以声明为 virtual 并放入 vtable',
      '通过值传递把派生类对象赋给基类对象（对象切片）后，依然能通过 vptr 调用派生类重写的方法',
    ],
    correctIndex: 1,
    explanation:
      '虚函数表按“类”共享一份，每个多态对象头部（通常）嵌入一个 vptr 指向本类的 vtable；通过基类指针/引用调用虚函数时，运行时查 vptr→vtable 定位真实派生类实现。对象切片会截断为基类类型。',
  },
  {
    id: 'cpp-7',
    subject: 'cpp',
    topic: '构造函数初始化列表',
    prompt: '在 C++ 类的构造函数设计中，以下哪类成员变量“必须”通过构造函数的成员初始化列表进行初始化，而不能留到构造函数体内赋值？',
    options: [
      '普通的 int 或 double 基本类型成员变量',
      'const 常量成员、引用（&）成员，以及没有默认构造函数的类类型成员',
      '类中的 static 静态成员变量',
      'std::string 或 std::vector 等带默认构造函数的标准库成员',
    ],
    correctIndex: 1,
    explanation:
      '进入构造函数体之前所有成员已完成构造，因此 const 成员（不可再赋值）、引用成员（必须绑定初值）及无默认构造的类成员只能在初始化列表中直接构造；且实际初始化顺序取决于类内声明顺序而非列表书写顺序。',
  },
  {
    id: 'cpp-8',
    subject: 'cpp',
    topic: 'static 静态成员函数',
    prompt: '关于 C++ 类的 static 静态成员函数，以下哪一条语法与语义规则是完全正确的？',
    options: [
      '静态成员函数隐含 this 指针，因此可以直接读写任意非静态成员变量',
      '静态成员函数属于整个类而非某个具体对象，没有 this 指针，不能直接访问非静态成员，也不可声明为 const 或 virtual',
      '静态成员函数只能通过已创建的对象实例调用，不能通过“类名::函数名()”调用',
      '静态成员函数内部不能访问本类的 private 静态成员变量',
    ],
    correctIndex: 1,
    explanation:
      'static 成员函数不绑定具体对象实例，因此没有隐含 this 指针，无法直接访问非静态成员，也不能加 const/virtual 修饰；但它属于类作用域，可直接通过 类名::方法() 调用并访问私有静态成员。',
  },
  {
    id: 'cpp-9',
    subject: 'cpp',
    topic: 'RAII 与异常栈展开',
    prompt: 'C++ 工程中普遍推崇 RAII（资源获取即初始化）惯用法（如 std::unique_ptr、std::lock_guard），其在异常发生时的最大优势是什么？',
    options: [
      'RAII 可以完全禁止程序抛出任何 C++ 异常',
      '当异常触发栈展开（Stack Unwinding）离开作用域时，局部 RAII 对象的析构函数会被自动调用，从而可靠释放内存、文件句柄或互斥锁',
      'RAII 依赖后台垃圾回收线程定期扫描堆内存来释放锁和文件描述符',
      'RAII 要求把所有对象都用 new 分配在堆上才能自动触发析构',
    ],
    correctIndex: 1,
    explanation:
      'RAII 将资源生命周期绑定到栈对象的构造与析构上：无论函数正常 return 还是因 throw 触发栈展开退出作用域，编译器都会自动逆序析构局部对象，彻底杜绝忘关文件、忘解锁或内存泄漏。',
  },
  {
    id: 'cpp-10',
    subject: 'cpp',
    topic: 'std::move 与右值引用',
    prompt: '关于 C++11 引入的右值引用（T&&）与 std::move()，以下理解最精准的一项是？',
    options: [
      'std::move(x) 会在运行时立刻把 x 的所有字节物理搬移到新内存并清空原对象',
      'std::move(x) 本质上只是将左值无条件强转为右值引用（static_cast<T&&>），使后续能匹配移动构造/移动赋值以“窃取”资源避免深拷贝',
      '对 const 对象调用 std::move() 后，一定能直接调用其移动构造函数把内部堆指针偷走',
      '移动语义只适用于 int、double 等内置基础类型，对 std::vector 无效',
    ],
    correctIndex: 1,
    explanation:
      'std::move 本身不搬运任何数据，它仅执行编译期类型转换，把对象标记为可被“掏空”的亡值（xvalue），真正的资源指针接管发生在移动构造/移动赋值中；注意对 const 对象 move 会退化为拷贝。',
  },

  // ==================== 8. 数字逻辑与计组 (LOGIC/COA) - 10 Qs ====================
  {
    id: 'logic-1',
    subject: 'logic',
    topic: '补码加减法溢出判定',
    prompt: '在定点数补码加法运算中（如 8 位有符号整数），以下哪一种硬件判别条件能准确检测运算是否发生“溢出（Overflow）”？',
    options: [
      '只要最高有效位（符号位）向更高位产生进位 Cout = 1，就一定发生了补码溢出',
      '符号位产生的进位 Cout 与最高数值位向符号位的进位 Cin 不相等（即 Cout ⊕ Cin = 1），或双符号位（变形补码）结果为 01 / 10',
      '两个异号数相加（正数加负数）时必然发生溢出',
      '只要运算结果为 0，就说明发生了负溢出',
    ],
    correctIndex: 1,
    explanation:
      '补码异号相加永不溢出，仅同号相加结果变号才溢出。硬件实现最简洁的判据是“符号位进位与最高数值位进位异或为 1（Cout ⊕ Cin = 1）”，变形补码双符号位为 01（正溢）或 10（负溢）与之等价。',
  },
  {
    id: 'logic-2',
    subject: 'logic',
    topic: '卡诺图化简与无关项',
    prompt: '使用卡诺图（Karnaugh Map）化简逻辑函数为最简与或式（SOP）时，关于“圈组规则”与“无关项（Don\'t Care，记作 ×/d）”的使用原则，正确的是？',
    options: [
      '每个包围圈内包含的方格数可以是任意偶数（如 2、4、6、8），圈越小越好',
      '每个包围圈须包含 2^k 个逻辑相邻方格，应优先圈出实质蕴含项；无关项 × 既可当作 1 助扩圈以化简，也可当作 0 不必强行圈入',
      '所有标记为 × 的无关项都必须被至少一个包围圈覆盖，否则化简结果错误',
      '卡诺图最左侧一列与最右侧一列在格雷码顺序上不相邻，不能跨边成圈',
    ],
    correctIndex: 1,
    explanation:
      '卡诺图利用格雷码循环相邻性，圈大小必为 2^k 且越大消去变量越多；无关项（如 BCD 码的 1010~1111）是送分神器——能帮 1 凑出更大圈就当 1，帮不上忙就当 0 忽略。',
  },
  {
    id: 'logic-3',
    subject: 'logic',
    topic: '德摩根定律与与非门完备性',
    prompt: '根据数字逻辑中的德摩根定律（De Morgan\'s Law）与功能完备集理论，下列结论完全正确的是？',
    options: [
      '(A + B)′ = A′ + B′，且仅靠与门（AND）就能搭出任意组合逻辑电路',
      '(A · B)′ = A′ + B′ 且 (A + B)′ = A′ · B′；单靠与非门（NAND）或单靠或非门（NOR）均可构成功能完备集',
      '异或门（XOR）单独一种门电路即可实现任意逻辑函数',
      '与非门（NAND）输入端全部短接后等价于缓冲器而非非门',
    ],
    correctIndex: 1,
    explanation:
      '德摩根定律口诀“断长非、变符号”：(AB)′=A′+B′、(A+B)′=A′B′。与非门（NAND）和或非门（NOR）均是通用逻辑门：NAND 两脚短接得 NOT，再配合自身与德摩根即可构造 AND/OR 任意逻辑。',
  },
  {
    id: 'logic-4',
    subject: 'logic',
    topic: 'D触发器与JK触发器特性方程',
    prompt: '在同步时序逻辑电路中，D 触发器与 JK 触发器的次态特性方程（Q*）分别是？',
    options: [
      'D 触发器 Q* = D′；JK 触发器 Q* = J + KQ',
      'D 触发器 Q* = D；JK 触发器 Q* = JQ′ + K′Q（当 J=K=1 时输出翻转）',
      'D 触发器 Q* = D ⊕ Q；JK 触发器当 J=K=1 时处于禁止/不确定状态',
      'D 触发器 Q* = DQ；JK 触发器 Q* = J′Q + KQ′',
    ],
    correctIndex: 1,
    explanation:
      'D 触发器在时钟有效沿直接锁存输入 Q*=D；JK 触发器改进了 SR 触发器的约束条件，特性方程 Q*=JQ′+K′Q：00保持、01置0、10置1、11翻转（T 触发器功能），不存在非法输入。',
  },
  {
    id: 'logic-5',
    subject: 'logic',
    topic: 'Moore型与Mealy型状态机',
    prompt: '在有限状态机（FSM）设计中，摩尔型（Moore）状态机与米利型（Mealy）状态机的本质差异在于输出信号取决于什么？',
    options: [
      'Moore 型输出仅取决于当前状态；Mealy 型输出同时取决于当前状态和当前输入',
      'Moore 型输出仅取决于当前输入；Mealy 型输出仅取决于时钟频率',
      'Moore 型不需要触发器存储状态；Mealy 型不需要组合逻辑电路',
      '实现同一序列检测器时，Moore 型需要的状态数总是严格少于 Mealy 型',
    ],
    correctIndex: 0,
    explanation:
      'Moore 型输出只与现态有关，抗毛刺能力强但通常比 Mealy 多状态且输出晚一拍；Mealy 型输出由“现态 + 现输入”共同决定，响应更快、状态更少，但输入抖动会直接透传到输出。',
  },
  {
    id: 'logic-6',
    subject: 'logic',
    topic: 'Verilog 阻塞与非阻塞赋值',
    prompt: '使用 Verilog HDL 编写可综合数字电路时，关于阻塞赋值（=）与非阻塞赋值（<=）的黄金编码规范是？',
    options: [
      '组合逻辑 always @(*) 块中推荐使用阻塞赋值（=），时序逻辑 always @(posedge clk) 块中推荐使用非阻塞赋值（<=）',
      '组合逻辑和时序逻辑都必须混用 = 和 <= 才能通过综合工具检查',
      '时序逻辑移位寄存器使用阻塞赋值（=）最不容易产生仿真与综合不一致',
      '非阻塞赋值（<=）会阻塞后续语句立刻串行求值，因此只能用于测试激励 initial 块',
    ],
    correctIndex: 0,
    explanation:
      'Verilog 经典准则：组合逻辑用阻塞赋值 = 顺序表达信号传递；同步时序逻辑用非阻塞赋值 <=，在时钟沿先统一计算所有右值再并行更新寄存器，避免移位寄存器等电路出现仿真竞争冒险。',
  },
  {
    id: 'logic-7',
    subject: 'logic',
    topic: 'Cache 地址划分计算',
    prompt: '某 32 位字节编址计算机配备容量 32 KB 的 4 路组相联 Cache，每个 Cache 块（行）大小为 64 字节。主存地址划分为 [Tag | Index | Offset] 三段，其位数依次为？',
    options: [
      'Tag = 19 位，Index = 7 位，Offset = 6 位',
      'Tag = 17 位，Index = 9 位，Offset = 6 位',
      'Tag = 20 位，Index = 6 位，Offset = 6 位',
      'Tag = 18 位，Index = 8 位，Offset = 6 位',
    ],
    correctIndex: 0,
    explanation:
      '块大小 64B = 2⁶ → 块内偏移 Offset = 6 位；总行数 = 32KB / 64B = 512 行；4 路组相联共 512 / 4 = 128 = 2⁷ 组 → 组索引 Index = 7 位；剩余标记位 Tag = 32 - 7 - 6 = 19 位。',
  },
  {
    id: 'logic-8',
    subject: 'logic',
    topic: '流水线控制冒险与Load-Use停顿',
    prompt: '在经典 5 级 RISC 流水线中，以下关于“控制冒险（分支指令）”与“Load-Use 数据冒险”的处理结论正确的是？',
    options: [
      '只要硬件加入了数据转发（Forwarding），lw 指令紧跟使用该加载结果的 add 指令就完全不需要任何停顿气泡',
      '即便开启完整数据转发，Load-Use 冒险仍需插入至少 1 个时钟周期气泡（Stall）；控制冒险则常靠分支预测与延迟槽缓解',
      '控制冒险是指两条指令同时争夺同一个寄存器写端口导致的冲突',
      '分支预测失败时无需冲刷（Flush）已错误预取的指令，让它们写回寄存器即可',
    ],
    correctIndex: 1,
    explanation:
      'lw 指令要到 MEM 阶段结束才从内存拿到数据，紧随其后的算术指令在 EX 阶段就要用，因此即使有 Forwarding 也必须停顿 1 拍（Load-Use 冒险）；分支引发控制冒险，需借助动态分支预测（预测错则 Flush 冲刷流水线）。',
  },
  {
    id: 'logic-9',
    subject: 'logic',
    topic: 'IEEE 754 单精度浮点数',
    prompt: '按 IEEE 754 标准，32 位单精度浮点数（float）的位分布为“1 位符号 + 8 位移码阶码（偏置值 127）+ 23 位尾数”。十进制数 -6.5 的十六进制 IEEE 754 编码为？',
    options: ['0xC0D00000', '0x40D00000', '0xC0B00000', '0xC1D00000'],
    correctIndex: 0,
    explanation:
      '负号 S=1；6.5=(110.1)₂=1.101×2²；阶码 E=2+127=129=(10000001)₂；隐含最高位 1 后尾数 M=10100…0。拼接 32 位为 1100 0000 1101 0000 …，即十六进制 0xC0D00000。',
  },
  {
    id: 'logic-10',
    subject: 'logic',
    topic: '超前进位加法器与布斯乘法',
    prompt: '在算术逻辑单元（ALU）硬件加速设计中，关于超前进位加法器（CLA）与布斯（Booth）乘法算法的核心思想，正确的是？',
    options: [
      'CLA 串行等待低位逐级进位，延迟与位宽 n 成正比 O(n)；Booth 算法只能算无符号正整数乘法',
      'CLA 利用进位生成 Gᵢ=AᵢBᵢ 与传播 Pᵢ=Aᵢ⊕Bᵢ 并行提前算出各级进位；Booth 算法通过检测乘数相邻两位实现有符号补码统一乘法',
      'CLA 完全不需要任何与门或或门，仅用移位寄存器实现加法',
      'Booth 算法要求先把负补码全部转成原码再相乘，最后再手工修正符号位',
    ],
    correctIndex: 1,
    explanation:
      '超前进位加法器（CLA）通过展开递推式 Cᵢ₊₁ = Gᵢ + PᵢCᵢ 打破行波进位瓶颈，大幅压缩门延迟；Booth 算法依据乘数相邻位跳变执行加/减被乘数并算术右移，无需符号转换即可直接完成补码乘法。',
  },

  // ==================== 9. 离散数学 (DISCRETE) - 10 Qs ====================
  {
    id: 'discrete-1',
    subject: 'discrete',
    topic: '命题逻辑等值式与逆否命题',
    prompt: '在命题逻辑中，蕴含式 P → Q（“若 P 则 Q”）与以下哪一组命题公式逻辑等价？',
    options: [
      '¬P ∧ Q 与 Q → P',
      '¬P ∨ Q 与逆否命题 ¬Q → ¬P',
      'P ∧ ¬Q 与否命题 ¬P → ¬Q',
      'P ⇔ Q 与 ¬P ∨ ¬Q',
    ],
    correctIndex: 1,
    explanation:
      '蕴含等值式 P → Q ⇔ ¬P ∨ Q（只有前真后假时为假）；同时原命题与逆否命题 ¬Q → ¬P 恒等值，而逆命题 Q → P 与否命题 ¬P → ¬Q 并不等价于原命题。',
  },
  {
    id: 'discrete-2',
    subject: 'discrete',
    topic: '谓词逻辑量词否定',
    prompt: '设论域为全体大学生，P(x) 表示“x 选修了离散数学”，Q(x) 表示“x 拿到了满绩”。命题“并非所有选修离散数学的同学都拿到了满绩”，即 ¬(∀x (P(x) → Q(x)))，其逻辑等值式是？',
    options: [
      '∀x (P(x) → ¬Q(x))',
      '∃x (P(x) ∧ ¬Q(x))',
      '∃x (¬P(x) ∨ ¬Q(x))',
      '∃x (¬P(x) ∧ Q(x))',
    ],
    correctIndex: 1,
    explanation:
      '先由量词否定律 ¬∀x A(x) ⇔ ∃x ¬A(x)，再对蕴含式取反 ¬(P→Q) ⇔ ¬(¬P∨Q) ⇔ P ∧ ¬Q，故结果为 ∃x (P(x) ∧ ¬Q(x))，即“存在选修离散数学却未拿满绩的同学”。',
  },
  {
    id: 'discrete-3',
    subject: 'discrete',
    topic: '等价关系与集合划分',
    prompt: '关于非空集合 A 上的二元关系 R 成为“等价关系”的充要条件及其与集合划分（Partition）的关系，表述正确的是？',
    options: [
      'R 需满足自反性、反对称性和传递性，且其等价类彼此可有部分交集',
      'R 需满足自反性、对称性和传递性；A 上所有等价关系与 A 的所有划分之间存在一一对应关系',
      'R 只需满足对称性与传递性即可自动推出自反性',
      '等价关系一定同时也是偏序关系（除非 A 为空集）',
    ],
    correctIndex: 1,
    explanation:
      '等价关系三要素为自反、对称、传递（注意对称+传递不能推自反，孤立点会破坏自反）；等价类两两不交且并集为全集 A，商集 A/R 恰好构成 A 的一个划分，二者一一对应。',
  },
  {
    id: 'discrete-4',
    subject: 'discrete',
    topic: '偏序集与哈斯图',
    prompt: '设偏序集 ⟨A, |⟩ 中集合 A = {2, 3, 4, 6, 12}，“|”表示整除关系。在其哈斯图（Hasse Diagram）中，该偏序集的极小元与最大元分别是？',
    options: [
      '极小元为 {2, 3}；最大元为 12',
      '极小元为 {2}；最大元为 12',
      '极小元为 {2, 3}；没有最大元，极大元为 {6, 12}',
      '最小元为 2；极大元为 {4, 6, 12}',
    ],
    correctIndex: 0,
    explanation:
      '在 {2,3,4,6,12} 中，没有任何元素真整除 2 或 3，故极小元为 2 和 3（且因二者互不整除，不存在最小元）；而所有元素都能整除 12，因此 12 是唯一极大元同时也是最大元。',
  },
  {
    id: 'discrete-5',
    subject: 'discrete',
    topic: '双射函数与鸽巢原理',
    prompt: '某计算机学院有 400 名新生，根据鸽巢原理（抽屉原理），下列哪项论断必然成立（按一年最多 366 天计算）？',
    options: [
      '至少有 3 名新生在同一天过生日',
      '至少有 2 名新生在同一天过生日，且至少有 34 名新生在同一个自然月出生',
      '每 12 名新生中一定恰好各有 1 人出生在 1~12 月',
      '若两个有限集之间存在单射但非满射，则它们可以建立双射',
    ],
    correctIndex: 1,
    explanation:
      '广义鸽巢原理：将 N 件物品放入 k 个抽屉，至少有一个抽屉包含 ⌈N/k⌉ 件物品。故生日 ⌈400/366⌉ = 2 人，出生月份 ⌈400/12⌉ = 34 人（12×33=396<400，必有一月 ≥34 人）。',
  },
  {
    id: 'discrete-6',
    subject: 'discrete',
    topic: '欧拉回路与哈密顿回路',
    prompt: '关于连通无向图中的“欧拉回路（每条边恰好经过一次）”与“哈密顿回路（每个顶点恰好经过一次）”，以下判定结论正确的是？',
    options: [
      '连通无向图存在欧拉回路的充要条件是所有顶点的度数均为偶数；哈密顿回路目前尚无简单的充要度数判据（判定属 NP 完全问题）',
      '连通无向图只要所有顶点度数为偶数，就一定同时存在哈密顿回路',
      '若无向连通图有恰好 4 个奇度顶点，则存在欧拉通路（欧拉迹）',
      '欧拉回路经过每个顶点恰好一次，哈密顿回路经过每条边恰好一次',
    ],
    correctIndex: 0,
    explanation:
      '欧拉看“边”：连通无向图有欧拉回路 ⇔ 全为偶度点（有欧拉通路 ⇔ 奇度点为 0 或 2 个）；哈密顿看“点”：判定是否存在哈密顿回路是经典 NP 完全问题，仅狄拉克/奥尔定理给出充分条件。',
  },
  {
    id: 'discrete-7',
    subject: 'discrete',
    topic: '平面图欧拉公式与库拉托夫斯基定理',
    prompt: '设 G 为连通简单平面图，有 V 个顶点、E 条边、F 个面（含外部无限面）。关于平面图欧拉公式及非平面图判定，以下正确的是？',
    options: [
      '满足 V - E + F = 2；K₅（5阶完全图）和 K₃,₃（完全二分图）均不是平面图',
      '满足 V + E - F = 2；K₅ 是平面图但 K₃,₃ 不是平面图',
      '任何顶点数 V ≥ 3 的简单平面图最多有 3V - 3 条边',
      'K₄（4阶完全图）因为包含三角形所以不是平面图',
    ],
    correctIndex: 0,
    explanation:
      '连通平面图恒满足欧拉公式 V - E + F = 2，由此可推得简单平面图边数上界 E ≤ 3V - 6（V≥3）。库拉托夫斯基定理指出：图是平面图 ⇔ 不含与 K₅ 或 K₃,₃ 同胚的子图。',
  },
  {
    id: 'discrete-8',
    subject: 'discrete',
    topic: 'Warshall算法求传递闭包',
    prompt: '在离散数学中，给定含 n 个元素的集合及其关系矩阵 M（0-1 布尔矩阵），采用 Warshall 算法计算关系的传递闭包 t(R)，其核心操作与时间复杂度是？',
    options: [
      '通过三层循环枚举中间节点 k，按 M[i][j] = M[i][j] ∨ (M[i][k] ∧ M[k][j]) 原地更新，时间复杂度 O(n³)',
      '计算矩阵幂 M + M² + … + Mⁿ，时间复杂度比 Warshall 更优且为 O(n²)',
      '只需检查主对角线元素全部置 1，时间复杂度 O(n)',
      'Warshall 算法只能用于对称关系，不能用于有向图的传递闭包',
    ],
    correctIndex: 0,
    explanation:
      'Warshall 算法利用动态规划思想依次允许顶点 1..n 作为路径中间点，通过三层循环逻辑或/与更新布尔矩阵，仅需 O(n³) 即可求得传递闭包（比逐次求矩阵幂的 O(n⁴) 高效得多）。',
  },
  {
    id: 'discrete-9',
    subject: 'discrete',
    topic: '群论与拉格朗日定理',
    prompt: '设 ⟨G, *⟩ 是一个阶（元素个数）为 12 的有限群，H 是 G 的一个子群。依据群论中的拉格朗日定理（Lagrange\'s Theorem），|H| 不可能是以下哪个值？',
    options: ['3', '4', '5', '6'],
    correctIndex: 2,
    explanation:
      '拉格朗日定理指出：有限群 G 的任意子群 H 的阶 |H| 必整除群的阶 |G|（且群中任意元素的阶也整除 |G|）。12 的正因数有 1, 2, 3, 4, 6, 12，因此不可能存在 5 阶子群。',
  },
  {
    id: 'discrete-10',
    subject: 'discrete',
    topic: '树与生成树的性质',
    prompt: '关于含 n 个顶点（n ≥ 1）的无向连通图 G 及其生成树（Spanning Tree），以下论断必然成立的是？',
    options: [
      'G 的任意一棵生成树恰好包含 n 条边，且恰有 1 个简单回路',
      'G 的任意一棵生成树恰好包含 n - 1 条边，任意加一条边必产生唯一简单回路，任意删一条边必不再连通',
      '一个连通无向图只要有圈，就一定不存在生成树',
      '一棵含 n 个顶点的树中，所有顶点的度数之和等于 n - 1',
    ],
    correctIndex: 1,
    explanation:
      '树的等价定义：连通无环 ⇔ 连通且有 n-1 条边 ⇔ 无环且有 n-1 条边（由握手定理，度数总和为 2(n-1)）。删任意边即断开、加任意边必成唯一圈，这是最小生成树（Kruskal/Prim）的理论基石。',
  },

  // ==================== 10. 高数与线代概率 (MATH) - 10 Qs ====================
  {
    id: 'math-1',
    subject: 'math',
    topic: '等价无穷小与重要极限',
    prompt: '在高等数学极限计算中，当 x → 0 时，利用等价无穷小代换求极限 lim(x→0) [ (1 - cos x) / (x · ln(1 + 2x)) ] 的值为？',
    options: ['1/2', '1/4', '1', '0'],
    correctIndex: 1,
    explanation:
      '当 x → 0 时，1 - cos x ~ x²/2 且 ln(1 + 2x) ~ 2x。因分子分母均为乘除因子可直接代换：原式 = lim (x²/2) / (x · 2x) = 1/4（注意加减项中不可随意代换，需防阶数抵消）。',
  },
  {
    id: 'math-2',
    subject: 'math',
    topic: '麦克劳林泰勒展开',
    prompt: '关于常见初等函数在 x = 0 处的麦克劳林（Maclaurin）幂级数展开，以下哪一项的前三项完全正确？',
    options: [
      'sin x = x - x³/3! + x⁵/5! - …；e^x = 1 + x + x²/2! + …',
      'sin x = 1 - x²/2! + x⁴/4! - …；e^x = 1 - x + x²/2! - …',
      'cos x = x - x³/3 + x⁵/5 - …；ln(1 + x) = x + x²/2 + x³/3 + …',
      'e^x = x + x²/2! + x³/3! + …；sin x = x + x³/3! + x⁵/5! + …',
    ],
    correctIndex: 0,
    explanation:
      'sin x 是奇函数故只含奇次幂且正负交替：x - x³/3! + x⁵/5! - …；cos x 是偶函数：1 - x²/2! + x⁴/4! - …；e^x = Σ(xⁿ/n!) = 1 + x + x²/2! + …，考研与期末求高阶导和极限必背！',
  },
  {
    id: 'math-3',
    subject: 'math',
    topic: '格林公式',
    prompt: '设平面闭区域 D 由分段光滑的封闭曲线 L 围成（L 取正向：沿边界行走时区域 D 始终在左手侧），P(x, y)、Q(x, y) 在 D 上有一阶连续偏导数，则格林公式（Green\'s Theorem）把曲线积分与二重积分联系为？',
    options: [
      '∮_L (P dx + Q dy) = ∬_D (∂P/∂x + ∂Q/∂y) dxdy',
      '∮_L (P dx + Q dy) = ∬_D (∂Q/∂x - ∂P/∂y) dxdy',
      '∮_L (P dx + Q dy) = ∬_D (∂P/∂y - ∂Q/∂x) dxdy',
      '∮_L (P dx + Q dy) = ∬_D (∂Q/∂y - ∂P/∂x) dxdy',
    ],
    correctIndex: 1,
    explanation:
      '格林公式 ∮_L (Pdx + Qdy) = ∬_D (∂Q/∂x - ∂P/∂y) dxdy 建立了平面第二类闭曲线积分与二重积分的桥梁。检验技巧：令 P=0, Q=x，则 ∮ xdy = ∬ 1 dxdy = 面积，正负号绝不会背反！',
  },
  {
    id: 'math-4',
    subject: 'math',
    topic: 'p级数与莱布尼茨交错级数',
    prompt: '关于常数项无穷级数敛散性的判别，以下四项结论中完全正确的一项是？',
    options: [
      '调和级数 Σ(1/n) 因通项 lim(1/n)=0 所以收敛',
      'p-级数 Σ(1/n^p) 当 p > 1 时收敛、p ≤ 1 时发散；交错调和级数 Σ((-1)^(n-1)/n) 由莱布尼茨判别法可知条件收敛',
      '交错调和级数 Σ((-1)^(n-1)/n) 不仅收敛，而且属于绝对收敛',
      '只要正项级数满足通项极限为 0，该级数就一定收敛',
    ],
    correctIndex: 1,
    explanation:
      '通项趋于 0 只是级数收敛的必要非充分条件（反例正是发散的调和级数 Σ1/n）。p-级数 p > 1 收敛；交错级数若 |aₙ| 单调递减趋于 0 则由莱布尼茨判别法收敛，加绝对值发散故为条件收敛。',
  },
  {
    id: 'math-5',
    subject: 'math',
    topic: '线性方程组解的秩判据',
    prompt: '设非齐次线性方程组 Ax = b 中系数矩阵 A 为 m×n 矩阵，增广矩阵为 (A|b)。该方程组存在“无穷多解”的充要条件是？',
    options: [
      'r(A) < r(A|b)',
      'r(A) = r(A|b) = n',
      'r(A) = r(A|b) < n',
      'r(A) = m 且 m > n',
    ],
    correctIndex: 2,
    explanation:
      '线性方程组解的判定定理：r(A) < r(A|b) 无解；r(A) = r(A|b) = n（未知数个数）有唯一解；r(A) = r(A|b) < n 时存在 n - r(A) 个自由未知量，故有无穷多解。',
  },
  {
    id: 'math-6',
    subject: 'math',
    topic: '特征值与迹/行列式',
    prompt: '已知 3 阶方阵 A 的三个特征值为 λ₁ = 2、λ₂ = -1、λ₃ = 3，则矩阵 A 的迹 tr(A) 与行列式 |A| 分别是？',
    options: [
      'tr(A) = 4，|A| = -6',
      'tr(A) = -6，|A| = 4',
      'tr(A) = 6，|A| = -6',
      'tr(A) = 4，|A| = 6',
    ],
    correctIndex: 0,
    explanation:
      '线性代数高频定理：方阵的迹（主对角线元素之和）等于全部特征值之和，即 tr(A) = 2 + (-1) + 3 = 4；方阵的行列式等于全部特征值之积，即 |A| = 2 × (-1) × 3 = -6。',
  },
  {
    id: 'math-7',
    subject: 'math',
    topic: '实对称矩阵正交对角化',
    prompt: '关于 n 阶实对称矩阵（Aᵀ = A）的特征值与对角化性质，以下哪一项陈述完全正确？',
    options: [
      '实对称矩阵可能存在虚数特征值，且不一定能相似对角化',
      '实对称矩阵的特征值全为实数，不同特征值对应的特征向量必相互正交，且一定存在正交矩阵 Q 使 QᵀAQ = Λ',
      '实对称矩阵只有当所有特征值互不相同时才可对角化',
      '实对称矩阵的逆矩阵一般不再是对称矩阵',
    ],
    correctIndex: 1,
    explanation:
      '实对称矩阵性质极其优良：特征值必为实数、不同特征值的特征向量天然正交，即使有重特征值其几何重数也等于代数重数，施密特正交化后必存在正交矩阵 Q 使 QᵀAQ = Λ。',
  },
  {
    id: 'math-8',
    subject: 'math',
    topic: '正定矩阵判别准则',
    prompt: '设 A 为 n 阶实对称矩阵，以下哪一组条件不是“A 为正定矩阵”的充要条件？',
    options: [
      'A 的全部特征值均严格大于 0',
      'A 的各阶顺序主子式（Leading Principal Minors）全部严格大于 0（西尔维斯特准则）',
      '存在可逆实矩阵 C 使得 A = CᵀC',
      'A 的行列式 |A| > 0 且主对角线元素全部大于 0',
    ],
    correctIndex: 3,
    explanation:
      '正定实对称矩阵充要条件包括：特征值全正、各阶顺序主子式全正、合同于单位阵（A=CᵀC）。仅满足 |A|>0 且对角元全正并不充分（例如 3 阶阵有 2 个负特征值与 1 个正特征值时行列式仍可为正）。',
  },
  {
    id: 'math-9',
    subject: 'math',
    topic: '贝叶斯公式',
    prompt: '某疾病在人群中的患病率为 1%（P(D)=0.01）。某检测试剂对患者的检出率（真阳性）为 99%，对健康人的误报率（假阳性）为 1%。若某人检测呈阳性，按贝叶斯公式计算其实际患病的概率为？',
    options: ['99%', '50%', '1%', '90%'],
    correctIndex: 1,
    explanation:
      '由贝叶斯公式与全概率公式：P(D|+) = [0.01×0.99] / [0.01×0.99 + 0.99×0.01] = 0.0099 / 0.0198 = 50%。这就是经典的“基率谬误”：当疾病本身很罕见时，大量健康人的 1% 误报足以和真阳性平分秋色！',
  },
  {
    id: 'math-10',
    subject: 'math',
    topic: '常见分布期望方差与方差性质',
    prompt: '设随机变量 X 服从泊松分布 X ~ P(λ)（参数 λ = 4），若定义新随机变量 Y = 3X - 5，则数学期望 E(Y) 与方差 Var(Y) 分别为？',
    options: [
      'E(Y) = 7，Var(Y) = 36',
      'E(Y) = 7，Var(Y) = 12',
      'E(Y) = 12，Var(Y) = 31',
      'E(Y) = 7，Var(Y) = 7',
    ],
    correctIndex: 0,
    explanation:
      '泊松分布 X ~ P(λ) 满足 E(X) = Var(X) = λ = 4（二项分布 B(n,p) 为 np 与 np(1-p)）。由线性性质 E(aX+b) = aE(X)+b = 3×4-5 = 7；方差性质 Var(aX+b) = a²Var(X) = 3²×4 = 36（常数平移不改变离散程度）。',
  },
];

// ---------------------------------------------------------------------------
// Storage & Scoring Helpers
// ---------------------------------------------------------------------------

function createEmptyMastery(): Record<CoreSubjectId, SubjectMasterySave> {
  return {
    os: { answered: 0, correct: 0, bestScore: 0, bestAccuracy: 0 },
    net: { answered: 0, correct: 0, bestScore: 0, bestAccuracy: 0 },
    ds: { answered: 0, correct: 0, bestScore: 0, bestAccuracy: 0 },
    db: { answered: 0, correct: 0, bestScore: 0, bestAccuracy: 0 },
    ml: { answered: 0, correct: 0, bestScore: 0, bestAccuracy: 0 },
    java: { answered: 0, correct: 0, bestScore: 0, bestAccuracy: 0 },
    cpp: { answered: 0, correct: 0, bestScore: 0, bestAccuracy: 0 },
    logic: { answered: 0, correct: 0, bestScore: 0, bestAccuracy: 0 },
    discrete: { answered: 0, correct: 0, bestScore: 0, bestAccuracy: 0 },
    math: { answered: 0, correct: 0, bestScore: 0, bestAccuracy: 0 },
  };
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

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

function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createDefaultSave(): CSQuizBestSave {
  return {
    totalAnswered: 0,
    totalCorrect: 0,
    bestScore: 0,
    bestStreak: 0,
    matchesPlayed: 0,
    rewardedDate: getLocalDateKey(),
    rewardedRunsToday: 0,
    subjectMastery: createEmptyMastery(),
  };
}

function toSafeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function loadQuizSave(): CSQuizBestSave {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return createDefaultSave();
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<CSQuizBestSave> | null;
    if (!parsed || typeof parsed !== 'object') return createDefaultSave();

    const baseMastery = createEmptyMastery();
    const rawMastery = parsed.subjectMastery as Partial<Record<CoreSubjectId, Partial<SubjectMasterySave>>> | undefined;
    if (rawMastery && typeof rawMastery === 'object') {
      for (const s of SUBJECTS) {
        const entry = rawMastery[s.id];
        if (entry && typeof entry === 'object') {
          const answered = toSafeInt(entry.answered, 0);
          baseMastery[s.id] = {
            answered,
            correct: Math.min(answered, toSafeInt(entry.correct, 0)),
            bestScore: toSafeInt(entry.bestScore, 0),
            bestAccuracy: Math.min(100, toSafeInt(entry.bestAccuracy, 0)),
          };
        }
      }
    }

    const todayKey = getLocalDateKey();
    const storedDate = sanitizeDateKey(parsed.rewardedDate);
    const keepDaily = isSameOrFutureDate(storedDate, todayKey);
    const totalAnswered = toSafeInt(parsed.totalAnswered, 0);

    return {
      totalAnswered,
      totalCorrect: Math.min(totalAnswered, toSafeInt(parsed.totalCorrect, 0)),
      bestScore: toSafeInt(parsed.bestScore, 0),
      bestStreak: toSafeInt(parsed.bestStreak, 0),
      matchesPlayed: toSafeInt(parsed.matchesPlayed, 0),
      rewardedDate: maxDateKey(storedDate, todayKey),
      rewardedRunsToday: keepDaily ? toSafeInt(parsed.rewardedRunsToday, 0) : 0,
      subjectMastery: baseMastery,
    };
  } catch {
    return createDefaultSave();
  }
}

function saveQuizSave(data: CSQuizBestSave): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function prepareQuestion(q: QuizQuestion): PreparedQuestion {
  const indexed = q.options.map((text, idx) => ({
    text,
    isCorrect: idx === q.correctIndex,
  }));
  const shuffled = shuffleArray(indexed);
  const newCorrectIdx = shuffled.findIndex((item) => item.isCorrect) as 0 | 1 | 2 | 3;
  return {
    id: q.id,
    subject: q.subject,
    topic: q.topic,
    prompt: q.prompt,
    options: [shuffled[0].text, shuffled[1].text, shuffled[2].text, shuffled[3].text],
    correctIndex: newCorrectIdx,
    explanation: q.explanation,
  };
}

function buildMatchQuestions(subject: QuizSubjectId): PreparedQuestion[] {
  if (subject !== 'all') {
    const pool = QUESTION_BANK.filter((q) => q.subject === subject);
    return shuffleArray(pool).slice(0, QUESTIONS_PER_MATCH).map(prepareQuestion);
  }
  // Balanced cross-subject draw: pick 1 guaranteed from each of the 10 subjects (10 × 1 = 10 questions)
  const guaranteed: QuizQuestion[] = [];
  const usedIds = new Set<string>();
  for (const s of SUBJECTS) {
    const subPool = shuffleArray(QUESTION_BANK.filter((q) => q.subject === s.id));
    if (subPool[0]) {
      guaranteed.push(subPool[0]);
      usedIds.add(subPool[0].id);
    }
  }
  const restPool = shuffleArray(QUESTION_BANK.filter((q) => !usedIds.has(q.id)));
  const remainingNeeded = Math.max(0, QUESTIONS_PER_MATCH - guaranteed.length);
  const selected = shuffleArray([...guaranteed, ...restPool.slice(0, remainingNeeded)]).slice(
    0,
    QUESTIONS_PER_MATCH
  );
  return selected.map(prepareQuestion);
}

function getComboMultiplier(streak: number): number {
  if (streak <= 1) return 1.0;
  if (streak === 2) return 1.25;
  if (streak === 3) return 1.5;
  if (streak === 4) return 1.75;
  if (streak === 5) return 2.0;
  if (streak === 6) return 2.25;
  return 2.5;
}

function getGradeInfo(accuracyPct: number): GradeInfo {
  if (accuracyPct >= 90) {
    return {
      icon: 'crown',
      badge: 'S 级 · 优秀',
      title: '计科满绩水准',
      subtext: '柯基教官评价：核心考点掌握十分扎实，本套试卷轻松过关。',
      borderClass: 'border-[#d4b886]',
      bgClass: 'bg-[#fdf7ea]',
      textClass: 'text-[#6e450d]',
      gradeBonus: 8,
    };
  }
  if (accuracyPct >= 75) {
    return {
      icon: 'star',
      badge: 'A 级 · 良好',
      title: '基础扎实，稳步精进',
      subtext: '核心知识点掌握牢固，补齐下方细节即可冲刺 S 级。',
      borderClass: 'border-[#b8d8c8]',
      bgClass: 'bg-[#eef6f2]',
      textClass: 'text-[#175440]',
      gradeBonus: 5,
    };
  }
  if (accuracyPct >= 55) {
    return {
      icon: 'book',
      badge: 'B 级 · 进阶',
      title: '框架成型，继续巩固',
      subtext: '知识主线已经建立，复盘下方错题精析后提升会很快。',
      borderClass: 'border-[#b9cad6]',
      bgClass: 'bg-[#edf3f7]',
      textClass: 'text-[#244963]',
      gradeBonus: 2,
    };
  }
  return {
    icon: 'paw',
    badge: 'C 级 · 夯实',
    title: '先把易错点逐个吃透',
    subtext: '刷题的意义在于提前暴露盲区，可开启无时限模式再复习一轮。',
    borderClass: 'border-[#dfb8b8]',
    bgClass: 'bg-[#fbf1f0]',
    textClass: 'text-[#8f2d2d]',
    gradeBonus: 0,
  };
}

interface CSBossMeta {
  readonly icon: PixelUiIconName;
  readonly name: string;
  readonly title: string;
  readonly taunt: string;
  readonly defeatLine: string;
}

const CS_SUBJECT_BOSSES: Record<QuizSubjectId, CSBossMeta> = {
  all: {
    icon: 'crown',
    name: '计科期末大魔王',
    title: '十科全栈终极守关者',
    taunt: '十门专业课综合抽测，看看你能连对几题。',
    defeatLine: '十科防线已全部攻克，满绩宝箱已解锁。',
  },
  os: {
    icon: 'skull',
    name: '死锁八爪鱼内核王',
    title: 'OS 进程调度守关者',
    taunt: '四个死锁条件齐发，准备进入临界区。',
    defeatLine: '信号量 P/V 顺利解锁，内核防线已通关。',
  },
  net: {
    icon: 'bow',
    name: 'TCP 拥塞风暴蛛',
    title: '计网协议栈守关者',
    taunt: '三次握手与拥塞控制来袭，注意每个状态细节。',
    defeatLine: '数据包零丢包直达终点，网络畅通无阻。',
  },
  ds: {
    icon: 'shield',
    name: '红黑平衡古树魔',
    title: '数据结构守关者',
    taunt: '左右旋转与复杂度分析，考验你的基本功。',
    defeatLine: 'O(log n) 精准破局，平衡树考验顺利通过。',
  },
  db: {
    icon: 'hall',
    name: 'B+ 树事务魔像',
    title: '数据库 ACID 守关者',
    taunt: '脏读、不可重复读与幻读，隔离级别全考验。',
    defeatLine: 'MVCC 与锁机制掌握到位，事务考验通过。',
  },
  ml: {
    icon: 'dungeon',
    name: '过拟合梯度巨兽',
    title: '机器学习守关者',
    taunt: '训练集 100%，测试集崩盘，如何应对泛化挑战？',
    defeatLine: '正则化与优化策略清晰，模型顺利收敛。',
  },
  java: {
    icon: 'sword',
    name: 'JVM 垃圾回收巨龙',
    title: 'Java 并发虚拟机守关者',
    taunt: 'GC 停顿与双亲委派机制来袭，稳住节奏。',
    defeatLine: '并发锁与内存模型全部理清，顺利通关。',
  },
  cpp: {
    icon: 'warning',
    name: '野指针虚表蛇妖',
    title: 'C++ 底层内存守关者',
    taunt: '悬垂指针、虚函数表与资源管理，步步留神。',
    defeatLine: 'RAII 与对象生命周期掌握清晰，零泄漏通关。',
  },
  logic: {
    icon: 'clock',
    name: '竞争冒险时钟魔',
    title: '数字逻辑守关者',
    taunt: '卡诺图化简陷阱与时序触发器双重考验。',
    defeatLine: '最简逻辑与时序分析稳妥无误，顺利通关。',
  },
  discrete: {
    icon: 'cube3d',
    name: '欧拉哈密顿星图蛛',
    title: '离散数学守关者',
    taunt: '等价关系、偏序格与图论结构，逐一拆解。',
    defeatLine: '数理逻辑推演严密，离散星图已点亮。',
  },
  math: {
    icon: 'wand',
    name: '泰勒特征值魔导士',
    title: '高数线代守关者',
    taunt: '奇异矩阵与微积分定理联合压境，保持冷静。',
    defeatLine: '微积分与特征分解游刃有余，顺利通关。',
  },
};

function computeScholarshipCoins(correctCount: number, maxStreak: number, accuracyPct: number): number {
  if (correctCount <= 0) return 0;
  const grade = getGradeInfo(accuracyPct);
  const raw = 15 + correctCount * 5 + Math.min(12, maxStreak * 2) + grade.gradeBonus;
  return Math.max(15, Math.min(85, raw));
}

function getCorgiReaction(
  isCorrect: boolean,
  timedOut: boolean,
  streak: number
): { icon: PixelUiIconName; headline: string } {
  if (timedOut) {
    return { icon: 'clock', headline: '柯基教官：作答超时，先看下方精析记住考点。' };
  }
  if (!isCorrect) {
    return { icon: 'notes', headline: '柯基教官：差一点，记下这个易错点下次稳拿分。' };
  }
  if (streak >= 5) {
    return { icon: 'firework', headline: `柯基教官：已连续答对 ${streak} 题，状态极佳。` };
  }
  if (streak >= 3) {
    return { icon: 'sparkle', headline: `柯基教官：回答准确，已达 ${streak} 连对，倍率提升。` };
  }
  return { icon: 'trophy', headline: '柯基教官：回答正确，思路清晰。' };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function FurryCSQuizModal({ open, character, onClose }: FurryCSQuizModalProps) {
  const [phase, setPhase] = useState<ScreenPhase>('lobby');
  const [selectedSubject, setSelectedSubject] = useState<QuizSubjectId>('all');
  const [lobbyFilter, setLobbyFilter] = useState<QuizSubjectId>('all');
  const [untimedMode, setUntimedMode] = useState<boolean>(false);
  const [demidovichOpen, setDemidovichOpen] = useState<boolean>(false);
  const [leetcodeOpen, setLeetcodeOpen] = useState<boolean>(false);
  const [gaokaoOpen, setGaokaoOpen] = useState<boolean>(false);

  const [saveData, setSaveData] = useState<CSQuizBestSave>(() => loadQuizSave());
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());

  // Active match state
  const [questions, setQuestions] = useState<PreparedQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [maxStreak, setMaxStreak] = useState<number>(0);
  const [fiftyFiftyLeft, setFiftyFiftyLeft] = useState<number>(INITIAL_FIFTY_FIFTY_CHARGES);
  const [eliminatedIndices, setEliminatedIndices] = useState<number[]>([]);
  const [timeLeftMs, setTimeLeftMs] = useState<number>(QUESTION_TIME_LIMIT_SEC * 1000);
  const [records, setRecords] = useState<AnswerRecord[]>([]);
  const [currentAnswer, setCurrentAnswer] = useState<AnswerRecord | null>(null);

  // Result & RPG Boss state
  const [bossHp, setBossHp] = useState<number>(100);
  const [lastBossHit, setLastBossHit] = useState<{ dmg: number; crit: boolean; coins: number } | null>(null);
  const [liveCoinsEarned, setLiveCoinsEarned] = useState<number>(0);
  const [bossBonusCoins, setBossBonusCoins] = useState<number>(0);
  const [earnedCoins, setEarnedCoins] = useState<number>(0);
  const [matchRewardCapped, setMatchRewardCapped] = useState<boolean>(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [isNewBestScore, setIsNewBestScore] = useState<boolean>(false);
  const [sessionAnswered, setSessionAnswered] = useState<number>(0);
  const [sessionCorrect, setSessionCorrect] = useState<number>(0);
  const matchRewardGrantedRef = useRef<boolean>(false);
  const questionAnsweredRef = useRef<boolean>(false);
  const matchRewardEligibleRef = useRef<boolean>(true);
  const runSlotConsumedRef = useRef<boolean>(false);
  const liveCoinsEarnedRef = useRef<number>(0);
  const bossHpRef = useRef<number>(100);
  const deadlineRef = useRef<number>(0);
  const pausedAtRef = useRef<number | null>(null);
  const timeLeftMsRef = useRef<number>(timeLeftMs);
  timeLeftMsRef.current = timeLeftMs;
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  const currentQuestion = questions[currentIndex] ?? null;

  // Refresh saved wallet & stats whenever modal opens; reset child studio modals on close
  useEffect(() => {
    if (!open) {
      setDemidovichOpen(false);
      setLeetcodeOpen(false);
      setGaokaoOpen(false);
      return;
    }
    questionAnsweredRef.current = false;
    setSaveData(loadQuizSave());
    setHoneyCoins(getTownHoneyCoins());
    setLobbyFilter('all');
    setPhase('lobby');
    setStorageError(null);
    setSessionAnswered(0);
    setSessionCorrect(0);
    const onCoinsChanged = () => setHoneyCoins(getTownHoneyCoins());
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key === null ||
        ev.key === STORAGE_KEY ||
        ev.key === 'furry_town_active_slot_v1'
      ) {
        setSaveData(loadQuizSave());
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
      matchRewardGrantedRef.current = false;
      questionAnsweredRef.current = false;
      pausedAtRef.current = null;
      matchRewardEligibleRef.current = true;
      runSlotConsumedRef.current = false;
      liveCoinsEarnedRef.current = 0;
      bossHpRef.current = 100;
      setSaveData(loadQuizSave());
      setHoneyCoins(getTownHoneyCoins());
      setLobbyFilter('all');
      setPhase('lobby');
      setQuestions([]);
      setCurrentIndex(0);
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setFiftyFiftyLeft(INITIAL_FIFTY_FIFTY_CHARGES);
      setEliminatedIndices([]);
      setTimeLeftMs(QUESTION_TIME_LIMIT_SEC * 1000);
      setRecords([]);
      setCurrentAnswer(null);
      setBossHp(100);
      setLastBossHit(null);
      setLiveCoinsEarned(0);
      setBossBonusCoins(0);
      setEarnedCoins(0);
      setMatchRewardCapped(false);
      setStorageError(null);
      setIsNewBestScore(false);
      setSessionAnswered(0);
      setSessionCorrect(0);
    };
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
      window.removeEventListener('storage', onStorage);
    };
  }, [open]);

  const startMatch = useCallback((subject: QuizSubjectId) => {
    soundEngine.playDoorOpen();
    const deck = buildMatchQuestions(subject);
    const curSave = loadQuizSave();
    const todayKey = getLocalDateKey();
    const runsToday = isSameOrFutureDate(curSave.rewardedDate, todayKey)
      ? curSave.rewardedRunsToday
      : 0;
    const eligibleForReward = runsToday < DAILY_REWARDED_RUN_CAP;
    matchRewardGrantedRef.current = false;
    questionAnsweredRef.current = false;
    pausedAtRef.current = null;
    matchRewardEligibleRef.current = eligibleForReward;
    runSlotConsumedRef.current = false;
    liveCoinsEarnedRef.current = 0;
    bossHpRef.current = 100;
    setSaveData(curSave);
    setSelectedSubject(subject);
    setQuestions(deck);
    setCurrentIndex(0);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setFiftyFiftyLeft(INITIAL_FIFTY_FIFTY_CHARGES);
    setEliminatedIndices([]);
    setTimeLeftMs(QUESTION_TIME_LIMIT_SEC * 1000);
    setRecords([]);
    setCurrentAnswer(null);
    setBossHp(100);
    setLastBossHit(null);
    setLiveCoinsEarned(0);
    setBossBonusCoins(0);
    setEarnedCoins(0);
    setMatchRewardCapped(!eligibleForReward);
    setStorageError(null);
    setIsNewBestScore(false);
    setPhase('playing');
  }, []);

  const finalizeMatch = useCallback(
    (finalRecords: AnswerRecord[], finalScore: number, finalMaxStreak: number) => {
      if (matchRewardGrantedRef.current) return;
      matchRewardGrantedRef.current = true;

      const total = finalRecords.length || QUESTIONS_PER_MATCH;
      const correctCount = finalRecords.filter((r) => r.isCorrect).length;
      const accuracyPct = Math.round((correctCount / total) * 100);
      const bossSlain = bossHpRef.current <= 0;

      const prev = loadQuizSave();
      const todayKey = getLocalDateKey();
      const runsToday = isSameOrFutureDate(prev.rewardedDate, todayKey)
        ? prev.rewardedRunsToday
        : 0;
      const underCap =
        matchRewardEligibleRef.current &&
        (runSlotConsumedRef.current || runsToday < DAILY_REWARDED_RUN_CAP);
      const canGrantReward = underCap && correctCount > 0;

      const instantAlreadyPaid = liveCoinsEarnedRef.current;
      let chestBonus = 0;
      if (canGrantReward) {
        const baseScholarship = computeScholarshipCoins(correctCount, finalMaxStreak, accuracyPct);
        // Grant end-of-match chest bonus: remaining scholarship + Boss Defeat bonus (+20 if slain)
        chestBonus = Math.max(0, baseScholarship - instantAlreadyPaid) + (bossSlain ? 20 : 0);
      }

      const beatBest = finalScore > prev.bestScore;

      const nextMastery: Record<CoreSubjectId, SubjectMasterySave> = {
        os: { ...prev.subjectMastery.os },
        net: { ...prev.subjectMastery.net },
        ds: { ...prev.subjectMastery.ds },
        db: { ...prev.subjectMastery.db },
        ml: { ...prev.subjectMastery.ml },
        java: { ...prev.subjectMastery.java },
        cpp: { ...prev.subjectMastery.cpp },
        logic: { ...prev.subjectMastery.logic },
        discrete: { ...prev.subjectMastery.discrete },
        math: { ...prev.subjectMastery.math },
      };

      // Update per-question mastery counts across all subjects encountered
      for (const rec of finalRecords) {
        const sub = rec.question.subject;
        nextMastery[sub].answered += 1;
        if (rec.isCorrect) nextMastery[sub].correct += 1;
      }

      // If single-subject match, also update subject bestScore & bestAccuracy
      if (selectedSubject !== 'all') {
        const entry = nextMastery[selectedSubject];
        if (finalScore > entry.bestScore) entry.bestScore = finalScore;
        if (accuracyPct > entry.bestAccuracy) entry.bestAccuracy = accuracyPct;
      }

      const nextSave: CSQuizBestSave = {
        totalAnswered: prev.totalAnswered + total,
        totalCorrect: prev.totalCorrect + correctCount,
        bestScore: Math.max(prev.bestScore, finalScore),
        bestStreak: Math.max(prev.bestStreak, finalMaxStreak),
        matchesPlayed: prev.matchesPlayed + 1,
        rewardedDate: maxDateKey(prev.rewardedDate, todayKey),
        rewardedRunsToday:
          canGrantReward && !runSlotConsumedRef.current ? runsToday + 1 : runsToday,
        subjectMastery: nextMastery,
      };
      // Persist match state BEFORE awarding coins to prevent double-claim on reload/crash
      let paidChestBonus = 0;
      let persistedOk = false;
      if (!saveQuizSave(nextSave)) {
        setSaveData(prev);
        setHoneyCoins(getTownHoneyCoins());
        setStorageError(
          chestBonus > 0
            ? '本地存档写入失败，本轮结算进度与蜜罐币未发放，请检查浏览器存储空间'
            : '本地存档写入失败，本轮成绩记录未能保存，请检查浏览器存储空间'
        );
      } else {
        setSaveData(nextSave);
        if (chestBonus > 0) {
          const credit = tryAddTownHoneyCoins(chestBonus, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            saveQuizSave(prev);
            setSaveData(prev);
            setHoneyCoins(credit.coins);
            setStorageError('全镇钱包写入失败，本轮结算进度与宝箱奖励已回滚，请检查浏览器存储空间');
          } else {
            paidChestBonus = credit.appliedDelta;
            setHoneyCoins(credit.coins);
            setStorageError(null);
            persistedOk = true;
          }
        } else {
          setHoneyCoins(getTownHoneyCoins());
          setStorageError(null);
          persistedOk = true;
        }
      }
      if (persistedOk && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        try {
          window.dispatchEvent(new Event('dongdong:achievement-check'));
        } catch {
          // Ignore event dispatch errors in restricted environments
        }
      }
      setBossBonusCoins(paidChestBonus);
      setEarnedCoins(instantAlreadyPaid + paidChestBonus);
      setMatchRewardCapped(!underCap);
      setIsNewBestScore(persistedOk && beatBest);
      setPhase('result');

      if (!persistedOk) {
        soundEngine.playHurt();
      } else if (accuracyPct >= 75) {
        soundEngine.playSecretUnlock();
        koiRef.current?.victoryShower(0.5, 0.72, 34);
      } else {
        soundEngine.playHeal();
      }
    },
    [selectedSubject]
  );

  const submitAnswer = useCallback(
    (chosenIndex: number | null, timedOut = false) => {
      if (!currentQuestion || currentAnswer !== null || questionAnsweredRef.current) return;
      if (chosenIndex !== null && eliminatedIndices.includes(chosenIndex)) return;
      questionAnsweredRef.current = true;

      const isCorrect = !timedOut && chosenIndex === currentQuestion.correctIndex;
      const nextStreak = isCorrect ? streak + 1 : 0;
      const nextMaxStreak = Math.max(maxStreak, nextStreak);
      const mult = getComboMultiplier(nextStreak);

      let points = 0;
      if (isCorrect) {
        const speedBonus = untimedMode
          ? 20
          : Math.round((Math.max(0, timeLeftMsRef.current) / (QUESTION_TIME_LIMIT_SEC * 1000)) * 40);
        points = Math.round((100 + speedBonus) * mult);
        const isCrit = nextStreak >= 3;
        const dmg = isCrit ? 20 : 12;
        const nextHp = Math.max(0, bossHpRef.current - dmg);
        bossHpRef.current = nextHp;
        setBossHp(nextHp);

        // Instant per-question Honey Coin drop directly into town wallet (when daily rewarded cap not reached)
        let instantDrop = matchRewardEligibleRef.current ? 4 + (isCrit ? 2 : 0) : 0;
        let paidInstantDrop = 0;
        let slotConsumedThisAnswer = false;
        let prevSaveBeforeSlot: CSQuizBestSave | null = null;
        if (instantDrop > 0 && !runSlotConsumedRef.current) {
          const curSave = loadQuizSave();
          const todayKey = getLocalDateKey();
          const runsToday = isSameOrFutureDate(curSave.rewardedDate, todayKey)
            ? curSave.rewardedRunsToday
            : 0;
          if (runsToday >= DAILY_REWARDED_RUN_CAP) {
            matchRewardEligibleRef.current = false;
            setMatchRewardCapped(true);
            instantDrop = 0;
          } else {
            const consumedSave: CSQuizBestSave = {
              ...curSave,
              rewardedDate: maxDateKey(curSave.rewardedDate, todayKey),
              rewardedRunsToday: runsToday + 1,
            };
            if (!saveQuizSave(consumedSave)) {
              instantDrop = 0;
              setStorageError('本地存档写入失败，本题蜜罐币奖励未发放，请检查浏览器存储空间');
            } else {
              prevSaveBeforeSlot = curSave;
              slotConsumedThisAnswer = true;
              runSlotConsumedRef.current = true;
              setSaveData(consumedSave);
            }
          }
        }
        if (instantDrop > 0) {
          const credit = tryAddTownHoneyCoins(instantDrop, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            if (slotConsumedThisAnswer && prevSaveBeforeSlot) {
              saveQuizSave(prevSaveBeforeSlot);
              runSlotConsumedRef.current = false;
              setSaveData(prevSaveBeforeSlot);
            }
            setHoneyCoins(credit.coins);
            setStorageError('全镇钱包写入失败，本题蜜罐币未入账，请检查浏览器存储空间');
          } else {
            paidInstantDrop = credit.appliedDelta;
            liveCoinsEarnedRef.current += paidInstantDrop;
            setLiveCoinsEarned(liveCoinsEarnedRef.current);
            setHoneyCoins(credit.coins);
            setStorageError(null);
          }
        }
        setLastBossHit({ dmg, crit: isCrit, coins: paidInstantDrop });

        if (isCrit) {
          soundEngine.playSecretUnlock();
          koiRef.current?.electricHit(0.5, 0.28, '#f59e0b', 10);
        } else {
          soundEngine.playHeal();
        }
        koiRef.current?.burst(0.5, 0.45, '#34d399', {
          count: isCrit ? 20 : 14,
          kind: isCrit ? 'goldCoin' : 'starGlint',
          withPaw: true,
        });
      } else {
        setLastBossHit({ dmg: 0, crit: false, coins: 0 });
        soundEngine.playHurt();
      }

      const rec: AnswerRecord = {
        question: currentQuestion,
        selectedIndex: chosenIndex,
        isCorrect,
        earnedPoints: points,
        multiplierUsed: isCorrect ? mult : 1.0,
        timedOut,
      };

      setCurrentAnswer(rec);
      setScore((prev) => prev + points);
      setStreak(nextStreak);
      setMaxStreak(nextMaxStreak);
      setRecords((prev) => [...prev, rec]);
      setSessionAnswered((prev) => prev + 1);
      if (isCorrect) setSessionCorrect((prev) => prev + 1);
    },
    [currentQuestion, currentAnswer, eliminatedIndices, streak, maxStreak, untimedMode]
  );

  const handleNextQuestion = useCallback(() => {
    if (currentAnswer === null || !questionAnsweredRef.current) return;
    questionAnsweredRef.current = false;
    pausedAtRef.current = null;
    soundEngine.playClick();
    if (currentIndex + 1 >= questions.length) {
      finalizeMatch(records, score, maxStreak);
      return;
    }
    setCurrentIndex(currentIndex + 1);
    setCurrentAnswer(null);
    setEliminatedIndices([]);
    setTimeLeftMs(QUESTION_TIME_LIMIT_SEC * 1000);
  }, [currentAnswer, currentIndex, questions.length, finalizeMatch, records, score, maxStreak]);

  const handleUseFiftyFifty = useCallback(() => {
    if (
      phase !== 'playing' ||
      !currentQuestion ||
      currentAnswer !== null ||
      fiftyFiftyLeft <= 0 ||
      eliminatedIndices.length > 0
    ) {
      return;
    }
    const wrongIndices = [0, 1, 2, 3].filter((idx) => idx !== currentQuestion.correctIndex);
    const toEliminate = shuffleArray(wrongIndices).slice(0, 2);
    soundEngine.playJump();
    koiRef.current?.electricHit(0.5, 0.5, '#38bdf8', 7);
    setEliminatedIndices(toEliminate);
    setFiftyFiftyLeft((prev) => Math.max(0, prev - 1));
  }, [phase, currentQuestion, currentAnswer, fiftyFiftyLeft, eliminatedIndices.length]);

  // Countdown timer effect with pause/resume time-compensation on visibilitychange, window blur, and dialog occlusion
  useEffect(() => {
    if (!open || phase !== 'playing' || untimedMode || currentAnswer !== null || !currentQuestion) {
      pausedAtRef.current = null;
      return;
    }
    deadlineRef.current = getMonoNow() + timeLeftMsRef.current;

    let windowBlurred = typeof document !== 'undefined' ? !document.hasFocus() : false;

    const isTimerBlocked = (): boolean => {
      if (typeof document === 'undefined') return false;
      if (document.hidden || windowBlurred || !document.hasFocus()) return true;
      const ownDialog =
        modalRef.current?.closest<HTMLElement>('[role="dialog"]') ?? modalRef.current;
      return ownDialog ? !isElementTopmostDialog(ownDialog) : false;
    };

    const syncPauseState = () => {
      if (isTimerBlocked()) {
        if (pausedAtRef.current === null) {
          pausedAtRef.current = getMonoNow();
        }
      } else if (pausedAtRef.current !== null) {
        const pausedDur = Math.max(0, getMonoNow() - pausedAtRef.current);
        pausedAtRef.current = null;
        if (pausedDur > 0) {
          deadlineRef.current += pausedDur;
        }
      }
    };

    pausedAtRef.current = isTimerBlocked() ? getMonoNow() : null;

    const onVisibilityChange = () => syncPauseState();
    const onWindowBlur = () => {
      windowBlurred = true;
      syncPauseState();
    };
    const onWindowFocus = () => {
      windowBlurred = false;
      syncPauseState();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    const unsubDialogs = subscribeVisibleDialogs(syncPauseState);

    const tickMs = 100;
    const timer = window.setInterval(() => {
      syncPauseState();
      if (pausedAtRef.current !== null || isTimerBlocked()) {
        return;
      }
      const remaining = Math.max(0, deadlineRef.current - getMonoNow());
      setTimeLeftMs(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
      }
    }, tickMs);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      unsubDialogs();
      if (pausedAtRef.current !== null) {
        const pausedDur = Math.max(0, getMonoNow() - pausedAtRef.current);
        pausedAtRef.current = null;
        if (pausedDur > 0) {
          deadlineRef.current += pausedDur;
        }
      }
    };
  }, [open, phase, untimedMode, currentAnswer, currentQuestion]);

  // Trigger timeout when timer hits 0
  useEffect(() => {
    if (!open || phase !== 'playing' || untimedMode || currentAnswer !== null || !currentQuestion) {
      return;
    }
    if (timeLeftMs <= 0) {
      submitAnswer(null, true);
    }
  }, [open, phase, untimedMode, currentAnswer, currentQuestion, timeLeftMs, submitAnswer]);

  const keyDownStateRef = useRef({
    submitAnswer,
    handleNextQuestion,
    onClose,
    phase,
    currentAnswer,
    eliminatedIndices,
  });
  keyDownStateRef.current = {
    submitAnswer,
    handleNextQuestion,
    onClose,
    phase,
    currentAnswer,
    eliminatedIndices,
  };

  // Keyboard shortcuts: Fullscreen-first Esc to close, 1/2/3/4 or A/B/C/D, Enter/Space for next
  useEffect(() => {
    if (!open || demidovichOpen || leetcodeOpen || gaokaoOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const ownDialog =
        modalRef.current?.closest<HTMLElement>('[role="dialog"]') ?? modalRef.current;
      if (!isElementTopmostDialog(ownDialog)) return;

      const {
        submitAnswer: latestSubmitAnswer,
        handleNextQuestion: latestHandleNextQuestion,
        onClose: latestOnClose,
        phase: latestPhase,
        currentAnswer: latestCurrentAnswer,
        eliminatedIndices: latestEliminatedIndices,
      } = keyDownStateRef.current;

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
        return;
      }

      if (inInput || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

      if (latestPhase !== 'playing') return;

      if (latestCurrentAnswer === null) {
        const keyLower = e.key.toLowerCase();
        let optIdx: number | null = null;
        if (keyLower === '1' || keyLower === 'a') optIdx = 0;
        else if (keyLower === '2' || keyLower === 'b') optIdx = 1;
        else if (keyLower === '3' || keyLower === 'c') optIdx = 2;
        else if (keyLower === '4' || keyLower === 'd') optIdx = 3;

        if (optIdx !== null) {
          e.preventDefault();
          if (!latestEliminatedIndices.includes(optIdx)) {
            latestSubmitAnswer(optIdx, false);
          }
          return;
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (target?.closest('button, a[href], summary, [role="button"], [role="tab"]')) return;
        e.preventDefault();
        latestHandleNextQuestion();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, demidovichOpen, leetcodeOpen, gaokaoOpen]);

  const overallAccuracy = useMemo(() => {
    if (saveData.totalAnswered === 0) return 0;
    return Math.round((saveData.totalCorrect / saveData.totalAnswered) * 100);
  }, [saveData.totalAnswered, saveData.totalCorrect]);

  const resultStats = useMemo(() => {
    const total = records.length || QUESTIONS_PER_MATCH;
    const correct = records.filter((r) => r.isCorrect).length;
    const accuracy = Math.round((correct / total) * 100);
    const missed = records.filter((r) => !r.isCorrect);
    const grade = getGradeInfo(accuracy);
    return { total, correct, accuracy, missed, grade };
  }, [records]);

  if (!open) return null;

  const activeSubjectIcon: PixelUiIconName =
    selectedSubject === 'all' ? 'gamepad' : SUBJECT_MAP[selectedSubject].icon;
  const activeSubjectLabel =
    selectedSubject === 'all' ? '全科综合挑战' : SUBJECT_MAP[selectedSubject].name;

  const timePct = Math.max(0, Math.min(100, (timeLeftMs / (QUESTION_TIME_LIMIT_SEC * 1000)) * 100));
  const timeSecDisplay = Math.ceil(timeLeftMs / 1000);
  const timerBarColor =
    timePct > 50 ? 'bg-[#1e6b52]' : timePct > 25 ? 'bg-[#8c5a14]' : 'bg-[#b83b3b]';
  const currentMultiplier = getComboMultiplier(streak);
  const nextMultiplierPreview = getComboMultiplier(streak + 1);
  const activeBoss = CS_SUBJECT_BOSSES[selectedSubject];
  const bossSlain = bossHp <= 0;
  const sessionAccuracyPct =
    sessionAnswered > 0 ? Math.round((sessionCorrect / sessionAnswered) * 100) : 0;

  const todayRewardedRuns = isSameOrFutureDate(saveData.rewardedDate, getLocalDateKey())
    ? saveData.rewardedRunsToday
    : 0;
  const remainingRewardRuns = Math.max(0, DAILY_REWARDED_RUN_CAP - todayRewardedRuns);

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#18120c]/75 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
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
        @keyframes csQuizPopIn {
          0% { transform: translateY(4px); opacity: 0; }
          100% { transform: translateY(0); opacity: 1; }
        }
        .csquiz-pop-in {
          animation: csQuizPopIn 180ms ease-out;
        }
        @media (prefers-reduced-motion: reduce) {
          .csquiz-pop-in { animation: none !important; }
        }
      `}</style>

      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={EDITION.isPureGame ? '福瑞计科·刷题擂台' : '东东计科·福瑞刷题擂台'}
        className="px-modal relative h-[min(95dvh,780px)] max-h-full w-full max-w-5xl !bg-[#f8f3e8] !text-[#1f1b16] [@media(max-height:480px)]:h-full"
      >
        <KoiParticleOverlay ref={koiRef} />

        {/* Handcrafted Oak Header */}
        <div className="px-modal-head flex shrink-0 flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-4 [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:gap-1">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <PixelUiIcon name="arcade" size={18} />
            <h2 className="min-w-0 truncate text-xs sm:text-sm font-black tracking-wide text-[var(--px-head-fg)]">
              {EDITION.isPureGame ? '福瑞计科' : '东东计科'} · 福瑞刷题擂台
            </h2>
            <span className="hidden sm:inline-flex shrink-0 items-center text-[11px] font-bold text-[#f6e6c4]/90">
              · {EDITION.isPureGame && character.nickname === '东东' ? '福瑞旅人' : character.nickname}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span
              className="hidden md:inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-bold text-[#f6e6c4]/90 tabular-nums"
              title={`本次打开擂台累计作答 ${sessionAnswered} 题，答对 ${sessionCorrect} 题（正确率 ${sessionAccuracyPct}%）`}
            >
              本次正确 {sessionCorrect}/{sessionAnswered} · {sessionAccuracyPct}%
            </span>

            <span className="px-plate shrink-0 whitespace-nowrap text-[11px] tabular-nums">
              <PixelUiIcon name="honey" size={13} />
              <span>{honeyCoins}</span>
            </span>

            {phase !== 'lobby' && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  questionAnsweredRef.current = false;
                  setPhase('lobby');
                }}
                aria-label="返回选科大厅"
                title="返回选科大厅"
                className="px-btn shrink-0 whitespace-nowrap max-sm:!px-1.5 sm:!px-2.5 !py-1 text-xs"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">选科大厅</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="关闭刷题擂台"
              className="px-close shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Warm Editorial Paper Workspace */}
        <div className="editorial-surface min-h-0 flex-1 flex flex-col overflow-hidden bg-[#f8f3e8] text-[#1f1b16]">
          {/* ======================== LOBBY SCREEN ======================== */}
          {phase === 'lobby' && (
            <>
              {/* Clean Single-Row Career Stats + Mode Toggle Strip */}
              <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#dfd6c5] bg-[#f1eadc] px-4 py-2.5 [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:items-center [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs tabular-nums [@media(max-height:480px)]:gap-x-2.5 [@media(max-height:480px)]:gap-y-0.5 [@media(max-height:480px)]:text-[11px]">
                  <span className="text-[#5c5346]">
                    累计刷题{' '}
                    <strong className="font-semibold text-[#1f1b16]">{saveData.totalAnswered}</strong>
                  </span>
                  <span className="text-[#5c5346]">
                    总正确率{' '}
                    <strong className="font-semibold text-[#1e6b52]">{overallAccuracy}%</strong>
                  </span>
                  <span className="text-[#5c5346]">
                    历史最高分{' '}
                    <strong className="font-semibold text-[#8c5a14]">{saveData.bestScore}</strong>
                  </span>
                  <span className="text-[#5c5346]">
                    最长连对{' '}
                    <strong className="font-semibold text-[#8c4a1d]">{saveData.bestStreak}</strong>
                  </span>
                </div>

                <button
                  type="button"
                  aria-pressed={untimedMode}
                  onClick={() => {
                    soundEngine.playClick();
                    setUntimedMode((v) => !v);
                  }}
                  className={`shrink-0 inline-flex items-center justify-center gap-1.5 border px-3 py-1.5 text-xs transition-colors cursor-pointer [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px] ${
                    untimedMode
                      ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440] font-semibold'
                      : 'border-[#d8cebc] bg-[#fffdf8] text-[#2a251f] hover:border-[#1e6b52] font-medium'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-3" />
                  <span>
                    {untimedMode ? '无时限刷题：已开启' : '20 秒计时模式（切换无时限）'}
                  </span>
                </button>
              </div>

              {/* Scrollable Lobby Content */}
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 space-y-5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-2 [@media(max-height:480px)]:space-y-2.5 lg:[[data-px-fullscreen=true]_&]:px-6 lg:[[data-px-fullscreen=true]_&]:py-5 csquiz-pop-in">
                {/* Featured All-Subjects Comprehensive Challenge */}
                <button
                  type="button"
                  onClick={() => startMatch('all')}
                  className="group w-full text-left border border-[#d4b886] border-l-[3px] border-l-[#8c5a14] bg-[#fdf7ea] hover:bg-[#faf0db] px-4 py-3.5 transition-colors cursor-pointer"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="mt-0.5 shrink-0">
                        <PixelUiIcon name="gamepad" size={22} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2.5 flex-wrap">
                          <span className="text-[15px] font-bold text-[#1f1b16] group-hover:text-[#1e6b52] transition-colors">
                            全科综合挑战
                          </span>
                          <span className="text-xs font-medium text-[#6e450d]">
                            10 科各抽 1 题 · 共 100 题库
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1e6b52] tabular-nums">
                            <PixelUiIcon name="honey" size={12} />
                            <span>
                              {remainingRewardRuns > 0
                                ? `今日奖学金剩余 ${remainingRewardRuns}/${DAILY_REWARDED_RUN_CAP} 局`
                                : '今日奖学金已领满 · 自由练习不限次'}
                            </span>
                          </span>
                        </div>
                        <p className="text-xs text-[#5c5346] mt-1 leading-relaxed">
                          覆盖操作系统、计网、数据结构、数据库、机器学习/计组、Java、C++、数字逻辑、离散数学与高数线代概率，全面检验综合掌握度。
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 inline-flex items-center gap-1.5 bg-[#1e6b52] group-hover:bg-[#175440] text-[#faf6ee] px-4 py-2 text-xs font-semibold transition-colors self-start sm:self-center">
                      <Zap className="h-3.5 w-3.5" />
                      <span>立刻开考 →</span>
                    </span>
                  </div>
                </button>

                {/* Triple Study Studio Callouts: Gaokao 6-Subject + Demidovich + LeetCode Hot 100 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setGaokaoOpen(true);
                    }}
                    className="group flex flex-col justify-between text-left border border-[#dfd6c5] border-l-[3px] border-l-[#1e6b52] bg-[#fffdf8] hover:border-[#b5a78f] hover:bg-[#fcf8ef] px-3.5 py-3 transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <PixelUiIcon name="books" size={18} className="shrink-0" />
                          <span className="text-[13.5px] font-bold leading-snug text-[#1f1b16] group-hover:text-[#1e6b52] transition-colors">
                            高考六科零基础学院
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#1e6b52] tabular-nums">
                          6科85讲·613题
                        </span>
                      </div>
                      <p className="text-xs text-[#5c5346] mt-1.5 leading-relaxed">
                        名师速查卡、KaTeX 公式讲义与 613 题四段详解，支持双栏专注切换，首通新题即时发放蜜罐币。
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[#ebe3d5] pt-2 text-xs">
                      <span className="text-[11px] text-[#786c5c]">100% 离线 · 零基础友好</span>
                      <span className="font-semibold text-[#1e6b52] group-hover:translate-x-0.5 transition-transform">
                        进入学院 →
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setDemidovichOpen(true);
                    }}
                    className="group flex flex-col justify-between text-left border border-[#dfd6c5] border-l-[3px] border-l-[#8c5a14] bg-[#fffdf8] hover:border-[#b5a78f] hover:bg-[#fcf8ef] px-3.5 py-3 transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <PixelUiIcon name="wand" size={18} className="shrink-0" />
                          <span className="text-[13.5px] font-bold leading-snug text-[#1f1b16] group-hover:text-[#8c5a14] transition-colors">
                            吉米多维奇 · LaTeX 数分
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#8c5a14] tabular-nums">
                          8章 60 名题
                        </span>
                      </div>
                      <p className="text-xs text-[#5c5346] mt-1.5 leading-relaxed">
                        KaTeX 实时排版与 12 点符号数值等价检验，支持接入 DeepSeek / OpenAI / Gemini 深度批改。
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[#ebe3d5] pt-2 text-xs">
                      <span className="text-[11px] text-[#786c5c]">数学分析 · AI 评阅</span>
                      <span className="font-semibold text-[#8c5a14] group-hover:translate-x-0.5 transition-transform">
                        进入自习室 →
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setLeetcodeOpen(true);
                    }}
                    className="group flex flex-col justify-between text-left border border-[#dfd6c5] border-l-[3px] border-l-[#2f5d7c] bg-[#fffdf8] hover:border-[#b5a78f] hover:bg-[#fcf8ef] px-3.5 py-3 transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <PixelUiIcon name="keyboard" size={18} className="shrink-0" />
                          <span className="text-[13.5px] font-bold leading-snug text-[#1f1b16] group-hover:text-[#2f5d7c] transition-colors">
                            力扣热题 100 · 在线判题
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#2f5d7c] tabular-nums">
                          15 专题 100 题
                        </span>
                      </div>
                      <p className="text-xs text-[#5c5346] mt-1.5 leading-relaxed">
                        浏览器独立 Web Worker 沙箱实时判题（300+ 用例），附 JS/C++/Python 三语言题解与 AI 点评。
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[#ebe3d5] pt-2 text-xs">
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#786c5c] tabular-nums">
                        <span>首通 +12/+22/+36</span>
                        <PixelUiIcon name="honey" size={11} />
                      </span>
                      <span className="font-semibold text-[#2f5d7c] group-hover:translate-x-0.5 transition-transform">
                        进入工坊 →
                      </span>
                    </div>
                  </button>
                </div>

                {/* 10 Core Subjects Section */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
                    <h3 className="text-[13.5px] font-bold text-[#1f1b16] flex items-center gap-1.5">
                      <GraduationCap className="h-4 w-4 text-[#1e6b52]" />
                      <span>专项学科擂台</span>
                      <span className="text-xs font-normal text-[#786c5c]">
                        · 10 门高校计科与数理核心课（共 100 题）
                      </span>
                    </h3>
                    <span className="text-xs text-[#786c5c] hidden sm:inline">
                      1-4 / A-D 答题 · Enter 下一题 · 2 次 50/50 排错
                    </span>
                  </div>

                  {/* Clean Editorial Subject Filter Strip */}
                  <div className="flex flex-wrap items-center gap-1 border-b border-[#dfd6c5] pb-2 mb-3">
                    <button
                      type="button"
                      aria-pressed={lobbyFilter === 'all'}
                      onClick={() => {
                        soundEngine.playClick();
                        setLobbyFilter('all');
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                        lobbyFilter === 'all'
                          ? 'bg-[#e6f2ec] text-[#175440] font-semibold'
                          : 'text-[#5c5346] hover:bg-[#efe8da] hover:text-[#1f1b16] font-medium'
                      }`}
                    >
                      <span>全部 10 科</span>
                      <span className="text-[11px] tabular-nums opacity-75">100</span>
                    </button>
                    {SUBJECTS.map((sub) => {
                      const active = lobbyFilter === sub.id;
                      return (
                        <button
                          key={`pill-${sub.id}`}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            soundEngine.playClick();
                            setLobbyFilter((prev) => (prev === sub.id ? 'all' : sub.id));
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                            active
                              ? `${sub.accentBg} ${sub.accentText} font-semibold`
                              : 'text-[#5c5346] hover:bg-[#efe8da] hover:text-[#1f1b16] font-medium'
                          }`}
                        >
                          <PixelUiIcon name={sub.icon} size={12} />
                          <span>{sub.shortName}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Subject Cards Grid */}
                  <div
                    className={`grid gap-2.5 ${
                      lobbyFilter === 'all'
                        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:xl:grid-cols-5'
                        : 'grid-cols-1'
                    }`}
                  >
                    {(lobbyFilter === 'all'
                      ? SUBJECTS
                      : SUBJECTS.filter((sub) => sub.id === lobbyFilter)
                    ).map((sub) => {
                      const m = saveData.subjectMastery[sub.id];
                      const masteryPct = m.answered > 0 ? Math.round((m.correct / m.answered) * 100) : 0;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => startMatch(sub.id)}
                          className={`group flex flex-col justify-between text-left border border-[#dfd6c5] border-l-[3px] ${SUBJECT_LEFT_STRIPE[sub.id]} bg-[#fffdf8] hover:border-[#b5a78f] hover:bg-[#fcf8ef] p-3 transition-colors cursor-pointer`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <PixelUiIcon name={sub.icon} size={16} />
                                <span className="text-[13.5px] font-bold text-[#1f1b16] group-hover:text-[#1e6b52] transition-colors truncate">
                                  {sub.name}
                                </span>
                              </div>
                              <span className="shrink-0 text-[11px] font-medium text-[#786c5c] tabular-nums">
                                10 题
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#5c5346] line-clamp-2">
                              {sub.topics}
                            </p>
                          </div>

                          <div className="mt-2.5 pt-2 border-t border-[#ebe3d5]">
                            <div className="flex items-center justify-between text-[11px] mb-1.5 tabular-nums">
                              <span className="text-[#786c5c]">
                                熟练度 {m.answered > 0 ? `${m.correct}/${m.answered} (${masteryPct}%)` : '待挑战'}
                              </span>
                              <span className={`font-semibold ${sub.accentText}`}>
                                {m.bestAccuracy > 0 ? `最高 ${m.bestAccuracy}%` : '开始刷题 →'}
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-[#e5ddd0] overflow-hidden">
                              <div
                                className={`h-full transition-all duration-300 ${sub.barColor}`}
                                style={{ width: `${masteryPct}%` }}
                              />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Corgi Instructor Editorial Note */}
                <div className="flex items-start gap-2.5 border-l-[3px] border-[#b59c72] bg-[#f1eadc] px-3.5 py-2.5 text-xs text-[#4a4237]">
                  <div className="mt-0.5 shrink-0">
                    <PixelUiIcon name="pet" size={16} />
                  </div>
                  <p className="leading-relaxed">
                    <strong className="font-semibold text-[#1f1b16]">柯基教官提示：</strong>
                    连续答对可叠加 <strong className="font-semibold text-[#8c4a1d]">×1.0 至 ×2.5</strong> 分数倍率；每局提供{' '}
                    <strong className="font-semibold text-[#1e6b52]">2 次 50/50 排错</strong>，答完即看考点精析，完赛可领{' '}
                    <strong className="font-semibold text-[#8c5a14]">+15 ~ +85 蜜罐币</strong> 奖学金。
                  </p>
                </div>
              </div>
            </>
          )}

          {/* ======================== PLAYING ARENA ======================== */}
          {phase === 'playing' && currentQuestion && (
            <>
              {/* Clean Single-Row Arena Status Strip */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] bg-[#f1eadc] px-4 py-2 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-0.5">
                <div className="flex items-center gap-2.5 flex-wrap [@media(max-height:480px)]:gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1f1b16] [@media(max-height:480px)]:text-[11px]">
                    <PixelUiIcon name={activeSubjectIcon} size={14} />
                    <span>{activeSubjectLabel}</span>
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-[#5c5346] [@media(max-height:480px)]:text-[11px]">
                    第 <strong className="text-[#1f1b16]">{currentIndex + 1}</strong> / {questions.length} 题
                  </span>

                  {/* Mini Progress Dots */}
                  <div className="hidden md:flex items-center gap-1 ml-0.5">
                    {questions.map((q, idx) => {
                      const rec = records[idx];
                      let dotClass = 'bg-[#d8cebc]';
                      if (rec) {
                        dotClass = rec.isCorrect ? 'bg-[#1e6b52]' : 'bg-[#b83b3b]';
                      } else if (idx === currentIndex) {
                        dotClass = 'bg-[#8c5a14]';
                      }
                      return (
                        <span
                          key={q.id}
                          className={`h-2 w-2 rounded-full px-keep-circle transition-colors ${dotClass}`}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap tabular-nums text-xs [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:text-[11px]">
                  {/* Score */}
                  <span className="inline-flex items-center gap-1 font-semibold text-[#1f1b16]">
                    <Trophy className="h-3.5 w-3.5 text-[#8c5a14]" />
                    <span>{score}</span>
                  </span>

                  {/* Live Earned Coins */}
                  <span
                    className="inline-flex items-center gap-1 font-semibold text-[#8c5a14]"
                    title={
                      matchRewardCapped
                        ? `今日 ${DAILY_REWARDED_RUN_CAP} 局奖学金已领满，本局为自由练习模式（不限次刷题，计入熟练度与战绩）`
                        : '每答对一题立刻入账全镇钱包，击败期末守关者还能再领额外宝箱'
                    }
                  >
                    <PixelUiIcon name="honey" size={13} />
                    <span>{matchRewardCapped ? '自由练习' : `+${liveCoinsEarned}`}</span>
                  </span>

                  {/* Combo Multiplier */}
                  <span
                    className={`inline-flex items-center gap-1 border px-2 py-0.5 font-semibold [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0 ${
                      streak >= 2
                        ? 'border-[#d4b886] bg-[#fdf7ea] text-[#8c5a14]'
                        : 'border-[#dfd6c5] bg-[#fffdf8] text-[#5c5346]'
                    }`}
                  >
                    <Flame className={`h-3.5 w-3.5 ${streak >= 2 ? 'text-[#8c4a1d]' : 'text-[#8a7f6f]'}`} />
                    <span>×{currentMultiplier.toFixed(currentMultiplier % 1 === 0 ? 1 : 2)}</span>
                    {streak > 0 && <span className="text-[11px] text-[#8c4a1d]">({streak}连)</span>}
                  </span>

                  {/* 50/50 Lifeline Button */}
                  <button
                    type="button"
                    disabled={
                      fiftyFiftyLeft <= 0 || currentAnswer !== null || eliminatedIndices.length > 0
                    }
                    onClick={handleUseFiftyFifty}
                    className={`inline-flex items-center gap-1 border px-2.5 py-0.5 font-medium transition-colors [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0 ${
                      fiftyFiftyLeft > 0 && currentAnswer === null && eliminatedIndices.length === 0
                        ? 'border-[#d8cebc] bg-[#fffdf8] text-[#1f1b16] hover:border-[#1e6b52] hover:text-[#1e6b52] cursor-pointer'
                        : 'border-[#e5ddd0] bg-[#f4eee2] text-[#a39887] cursor-not-allowed'
                    }`}
                    title="排除两个错误选项（每局 2 次）"
                  >
                    <PixelUiIcon name="guide" size={12} />
                    <span>50/50 ({fiftyFiftyLeft})</span>
                  </button>

                  {/* Relaxed Untimed Toggle */}
                  <button
                    type="button"
                    aria-pressed={untimedMode}
                    onClick={() => {
                      soundEngine.playClick();
                      setUntimedMode((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0 ${
                      untimedMode
                        ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440] font-semibold'
                        : 'border-[#d8cebc] bg-[#fffdf8] text-[#5c5346] hover:border-[#1e6b52]'
                    }`}
                    title="切换刷题无时限模式"
                  >
                    <Clock className="h-3 w-3" />
                    <span>{untimedMode ? '无时限' : '20s'}</span>
                  </button>
                </div>
              </div>

              {/* Scrollable Playing Workbook Area */}
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 [@media(max-height:480px)]:!px-3 [@media(max-height:480px)]:!py-1 lg:[[data-px-fullscreen=true]_&]:px-8">
                <div className="mx-auto max-w-4xl space-y-4 [@media(max-height:480px)]:space-y-1 csquiz-pop-in">
                  {/* Compact Boss Progress & Companion Strip */}
                  <div className="border border-[#dfd6c5] bg-[#fffdf8] px-3.5 py-2.5 space-y-1.5 [@media(max-height:480px)]:flex [@media(max-height:480px)]:items-center [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:space-y-0 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs [@media(max-height:480px)]:contents">
                      <div className="flex items-center gap-2 min-w-0 [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:order-1">
                        <PixelUiIcon name={bossSlain ? 'trophy' : activeBoss.icon} size={16} />
                        <span className="font-bold text-[#1f1b16] truncate">{activeBoss.name}</span>
                        <span
                          className={`text-[11px] [@media(max-height:480px)]:hidden ${
                            bossSlain ? 'font-semibold text-[#1e6b52]' : 'text-[#786c5c]'
                          }`}
                        >
                          · {bossSlain ? '已击败 · 宝箱解锁 +20 蜜罐币' : activeBoss.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs font-semibold tabular-nums [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:order-3">
                        {lastBossHit && currentAnswer && (
                          <span
                            className={`px-2 py-0.5 text-[11px] border ${
                              lastBossHit.dmg > 0
                                ? lastBossHit.crit
                                  ? 'border-[#d4b886] bg-[#fdf7ea] text-[#6e450d]'
                                  : 'border-[#b8d8c8] bg-[#e6f2ec] text-[#175440]'
                                : 'border-[#dfb8b8] bg-[#fbeceb] text-[#8f2d2d]'
                            }`}
                          >
                            {lastBossHit.dmg > 0
                              ? `${lastBossHit.crit ? '暴击' : '命中'} -${lastBossHit.dmg} HP${lastBossHit.coins > 0 ? ` · +${lastBossHit.coins} 币` : ''}`
                              : '未命中 · 看解析下题反击'}
                          </span>
                        )}
                        <span className={bossSlain ? 'text-[#1e6b52]' : 'text-[#b83b3b]'}>
                          HP {bossHp} / 100
                        </span>
                      </div>
                    </div>

                    <div className="h-1.5 w-full bg-[#e5ddd0] overflow-hidden [@media(max-height:480px)]:order-2 [@media(max-height:480px)]:min-w-[44px] [@media(max-height:480px)]:flex-1 [@media(max-height:480px)]:h-1">
                      <div
                        className={`h-full transition-all duration-300 ${
                          bossSlain
                            ? 'bg-[#1e6b52]'
                            : bossHp > 50
                              ? 'bg-[#b83b3b]'
                              : 'bg-[#8c5a14]'
                        }`}
                        style={{ width: `${bossHp}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-[#5c5346] [@media(max-height:480px)]:hidden">
                      {(() => {
                        const companionText = bossSlain
                          ? activeBoss.defeatLine
                          : streak >= 3
                            ? `已达 ${streak} 连击，每题暴击 -20 HP 并即时获得 +6 蜜罐币。`
                            : currentAnswer && !currentAnswer.isCorrect
                              ? '先看下方考点精析理清思路，下一题继续。'
                              : activeBoss.taunt;
                        return (
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <PixelUiIcon name="pet" size={13} />
                            <strong className="font-semibold text-[#1f1b16] shrink-0">陪学小福瑞：</strong>
                            <span className="truncate" title={companionText}>
                              {companionText}
                            </span>
                          </span>
                        );
                      })()}
                      <span className="shrink-0 hidden sm:inline-flex items-center gap-1 text-[11px] text-[#8c5a14] tabular-nums">
                        <span>答对 +4 · 3连 +6</span>
                        <PixelUiIcon name="honey" size={11} />
                      </span>
                    </div>
                  </div>

                  {storageError && (
                    <div
                      role="alert"
                      className="flex items-center justify-between gap-2 border border-[#dfb8b8] bg-[#fbeceb] px-3 py-2 text-xs font-medium text-[#8f2d2d]"
                    >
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

                  {/* Countdown Progress / Quiet Untimed Indicator */}
                  {untimedMode ? (
                    <div className="flex items-center justify-between border-b border-[#dfd6c5] pb-2 text-xs text-[#5c5346]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#175440]">
                        <Clock className="h-3.5 w-3.5" />
                        <span>无时限练习模式 · 从容思考，吃透每个计科考点</span>
                      </span>
                      <span className="tabular-nums text-[#786c5c]">
                        答对预计倍率 ×{nextMultiplierPreview.toFixed(nextMultiplierPreview % 1 === 0 ? 1 : 2)}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-1 [@media(max-height:480px)]:flex [@media(max-height:480px)]:items-center [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:space-y-0">
                      <div className="flex items-center justify-between text-xs [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:text-[11px]">
                        <span className="font-medium text-[#5c5346] flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-[#8c5a14]" />
                          <span>剩余思考时间</span>
                        </span>
                        <span
                          className={`font-semibold tabular-nums ${
                            timeSecDisplay <= 5 ? 'text-[#b83b3b]' : 'text-[#1f1b16]'
                          }`}
                        >
                          {currentAnswer ? '已作答' : `${timeSecDisplay}s`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[#e5ddd0] overflow-hidden [@media(max-height:480px)]:flex-1">
                        <div
                          className={`h-full transition-all duration-100 ${timerBarColor}`}
                          style={{ width: `${timePct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Question Prompt Sheet */}
                  <div className="border border-[#dfd6c5] bg-[#fffdf8] p-4 sm:p-5 [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-1">
                    <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap [@media(max-height:480px)]:mb-0.5 [@media(max-height:480px)]:gap-1">
                      <div className="flex items-center gap-2 flex-wrap text-xs [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:text-[10.5px]">
                        <span
                          className={`inline-flex items-center gap-1 border px-2 py-0.5 font-semibold [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0 ${SUBJECT_MAP[currentQuestion.subject].accentBorder} ${SUBJECT_MAP[currentQuestion.subject].accentBg} ${SUBJECT_MAP[currentQuestion.subject].accentText}`}
                        >
                          <PixelUiIcon name={SUBJECT_MAP[currentQuestion.subject].icon} size={12} />
                          <span>{SUBJECT_MAP[currentQuestion.subject].name}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#5c5346]">
                          <HelpCircle className="h-3.5 w-3.5 text-[#8c5a14] [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-3" />
                          <span>考点：{currentQuestion.topic}</span>
                        </span>
                      </div>
                      <span className="text-xs text-[#786c5c] hidden sm:inline">
                        按 1-4 或 A-D 快速作答
                      </span>
                    </div>

                    <h3 className="text-[15px] sm:text-base font-semibold leading-[1.75] text-[#1f1b16] [@media(max-height:480px)]:!text-[12px] [@media(max-height:480px)]:!leading-tight">
                      {renderInlineCodeText(currentQuestion.prompt)}
                    </h3>
                  </div>

                  {/* 4 Clean Tactile Paper Options */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 [@media(max-height:480px)_and_(min-width:520px)]:grid-cols-2 [@media(max-height:480px)]:gap-1 lg:[[data-px-fullscreen=true]_&]:gap-3">
                    {currentQuestion.options.map((optText, idx) => {
                      const isEliminated = eliminatedIndices.includes(idx);
                      const isCorrectOpt = idx === currentQuestion.correctIndex;
                      const isSelected = currentAnswer?.selectedIndex === idx;
                      const revealed = currentAnswer !== null;

                      let cardClass =
                        'border-[#d8cebc] bg-[#fffdf8] hover:border-[#1e6b52] hover:bg-[#f3f8f5] text-[#1f1b16] cursor-pointer';
                      let keycapClass = 'border-[#cfc4b0] bg-[#f4eee2] text-[#4a4237]';

                      if (isEliminated && !revealed) {
                        cardClass =
                          'border-[#e5ddd0] bg-[#f3ede2] text-[#a39887] line-through opacity-55 cursor-not-allowed';
                        keycapClass = 'border-[#dfd6c5] bg-[#ece5d8] text-[#a39887]';
                      } else if (revealed) {
                        if (isCorrectOpt) {
                          cardClass =
                            'border-[#1e6b52] bg-[#e6f2ec] text-[#175440] cursor-default';
                          keycapClass = 'border-[#1e6b52] bg-[#1e6b52] text-[#faf6ee]';
                        } else if (isSelected && !isCorrectOpt) {
                          cardClass =
                            'border-[#b83b3b] bg-[#fbeceb] text-[#8f2d2d] cursor-default';
                          keycapClass = 'border-[#b83b3b] bg-[#b83b3b] text-[#faf6ee]';
                        } else {
                          cardClass =
                            'border-[#e5ddd0] bg-[#f6f1e7] text-[#8a7f6f] cursor-default';
                          keycapClass = 'border-[#dfd6c5] bg-[#efe8da] text-[#9b907f]';
                        }
                      }

                      return (
                        <button
                          key={`${currentQuestion.id}-opt-${idx}`}
                          type="button"
                          disabled={revealed || isEliminated}
                          onClick={() => submitAnswer(idx, false)}
                          className={`flex min-w-0 items-start gap-3 text-left border px-3.5 py-3 transition-colors [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 ${cardClass}`}
                        >
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border text-xs font-semibold [@media(max-height:480px)]:h-5 [@media(max-height:480px)]:w-5 [@media(max-height:480px)]:text-[11px] ${keycapClass}`}
                          >
                            {OPTION_LETTERS[idx]}
                          </span>
                          <span className="flex-1 min-w-0 break-words text-[13.5px] sm:text-sm font-medium leading-relaxed [@media(max-height:480px)]:!text-[11px] [@media(max-height:480px)]:!leading-tight">
                            {renderInlineCodeText(optText)}
                          </span>
                          {revealed && isCorrectOpt && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1e6b52] mt-0.5" />
                          )}
                          {revealed && isSelected && !isCorrectOpt && (
                            <XCircle className="h-4 w-4 shrink-0 text-[#b83b3b] mt-0.5" />
                          )}
                          {!revealed && isEliminated && (
                            <span className="shrink-0 text-[11px] font-medium text-[#a39887] mt-0.5">
                              已排除
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Sticky Compact Post-Answer Explanation & Next-Question Footer */}
              {currentAnswer && (() => {
                const reaction = getCorgiReaction(
                  currentAnswer.isCorrect,
                  currentAnswer.timedOut,
                  streak
                );
                return (
                  <div
                    className={`shrink-0 border-t-2 px-4 py-2.5 sm:px-6 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 csquiz-pop-in ${
                      currentAnswer.isCorrect
                        ? 'border-[#1e6b52] bg-[#eef6f2]'
                        : 'border-[#b83b3b] bg-[#fbf1f0]'
                    }`}
                  >
                    <div className="mx-auto max-w-4xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:items-center [@media(max-height:480px)]:gap-2">
                      <div className="space-y-1 flex-1 min-w-0 [@media(max-height:480px)]:space-y-0.5">
                        <div className="flex items-center gap-2.5 flex-wrap [@media(max-height:480px)]:gap-1.5">
                          <span className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-bold text-[#1f1b16] [@media(max-height:480px)]:text-[11px]">
                            <PixelUiIcon name={reaction.icon} size={14} />
                            <span>{reaction.headline}</span>
                          </span>
                          {currentAnswer.isCorrect ? (
                            <span className="text-xs font-semibold tabular-nums text-[#175440] [@media(max-height:480px)]:text-[11px]">
                              +{currentAnswer.earnedPoints} 分（×
                              {currentAnswer.multiplierUsed.toFixed(
                                currentAnswer.multiplierUsed % 1 === 0 ? 1 : 2
                              )}
                              ）
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-[#8f2d2d] [@media(max-height:480px)]:text-[11px]">
                              正确答案：{OPTION_LETTERS[currentQuestion.correctIndex]}
                            </span>
                          )}
                        </div>
                        <p className="max-h-16 [@media(max-height:480px)]:max-h-9 [@media(max-height:480px)]:text-[11px] [@media(max-height:480px)]:leading-snug overflow-y-auto text-xs leading-relaxed text-[#2a251f]">
                          <strong className="font-semibold text-[#1f1b16] mr-1">
                            考点精析：
                          </strong>
                          {renderInlineCodeText(currentQuestion.explanation)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleNextQuestion}
                        className="shrink-0 inline-flex items-center gap-2 bg-[#1e6b52] hover:bg-[#175440] text-[#faf6ee] px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer self-end sm:self-center [@media(max-height:480px)]:self-center [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1.5"
                      >
                        <span>
                          {currentIndex + 1 >= questions.length ? '查看本轮成绩单' : '下一题 →'}
                        </span>
                        <span className="hidden sm:inline text-[11px] font-normal opacity-80">
                          Enter
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </>
          )}

          {/* ======================== SCHOLAR REPORT SCREEN ======================== */}
          {phase === 'result' && (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              <div className="mx-auto max-w-4xl space-y-5 csquiz-pop-in">
                {/* Editorial Grade & Scholarship Summary Sheet */}
                <div
                  className={`border p-5 ${resultStats.grade.borderClass} ${resultStats.grade.bgClass}`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1.5 border bg-[#fffdf8] px-2.5 py-0.5 text-xs font-bold ${resultStats.grade.borderClass} ${resultStats.grade.textClass}`}
                        >
                          <PixelUiIcon name={resultStats.grade.icon} size={14} />
                          <span>{resultStats.grade.badge}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#5c5346]">
                          <PixelUiIcon name={activeSubjectIcon} size={13} />
                          <span>{activeSubjectLabel}</span>
                        </span>
                        {isNewBestScore && (
                          <span className="inline-flex items-center gap-1 bg-[#8c5a14] text-[#faf6ee] px-2 py-0.5 text-[11px] font-semibold">
                            <Sparkles className="h-3 w-3" /> 新纪录
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg sm:text-xl font-bold text-[#1f1b16]">
                        {resultStats.grade.title}
                      </h3>
                      <p className="text-xs text-[#5c5346] leading-relaxed">
                        {resultStats.grade.subtext}
                      </p>
                    </div>

                    {/* Scholarship Summary Panel */}
                    <div className="shrink-0 flex flex-col items-start md:items-end gap-1 border border-[#d4b886] bg-[#fffdf8] px-4 py-3 tabular-nums">
                      <div className="text-xs font-medium text-[#6e450d] flex items-center gap-1">
                        <Award className="h-3.5 w-3.5 text-[#8c5a14]" />
                        <span>本轮蜜罐币总入账</span>
                      </div>
                      <div className="inline-flex items-center gap-1.5 text-xl font-bold text-[#8c5a14]">
                        <span>+{earnedCoins}</span>
                        <PixelUiIcon name="honey" size={18} />
                      </div>
                      <div className="text-[11px] text-[#5c5346]">
                        {matchRewardCapped
                          ? `今日 ${DAILY_REWARDED_RUN_CAP} 局奖学金已领满 · 自由练习不限次`
                          : resultStats.correct === 0
                            ? '本轮 0 题答对不发放奖学金 · 复盘错题再战'
                            : `答题掉落 +${liveCoinsEarned} · 结算${bossSlain ? '含守关宝箱' : '奖学金'} +${bossBonusCoins} 蜜罐币`}
                      </div>
                      <div className="text-[11px] text-[#786c5c]">
                        当前钱包余额：{honeyCoins} 蜜罐币
                      </div>
                    </div>
                  </div>

                  {storageError && (
                    <div
                      role="alert"
                      className="mt-3 flex items-center justify-between gap-2 border border-[#dfb8b8] bg-[#fbeceb] px-3 py-2 text-xs font-medium text-[#8f2d2d]"
                    >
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

                  {/* 4 Key Metrics (Open Typographic Columns, Zero Nested Boxes) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-3.5 border-t border-[#dfd6c5] tabular-nums">
                    <div>
                      <div className="text-[11px] text-[#786c5c]">本轮总分</div>
                      <div className="text-lg font-bold text-[#8c5a14] mt-0.5">{score}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#786c5c]">正确率</div>
                      <div className="text-lg font-bold text-[#1e6b52] mt-0.5">
                        {resultStats.accuracy}%{' '}
                        <span className="text-xs font-medium text-[#786c5c]">
                          ({resultStats.correct}/{resultStats.total})
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#786c5c]">最高连对</div>
                      <div className="text-lg font-bold text-[#8c4a1d] mt-0.5">{maxStreak}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#786c5c]">刷题模式</div>
                      <div className="text-sm font-semibold text-[#1f1b16] mt-1.5">
                        {untimedMode ? '无时限练习' : '20 秒计时'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Answer Track & Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dfd6c5] pb-3.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-medium text-[#786c5c]">答题轨迹：</span>
                    {records.map((rec, idx) => (
                      <span
                        key={`${rec.question.id}-${idx}`}
                        className={`inline-flex h-6 w-6 items-center justify-center border text-[11px] font-semibold tabular-nums ${
                          rec.isCorrect
                            ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                            : 'border-[#b83b3b] bg-[#fbeceb] text-[#8f2d2d]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startMatch(selectedSubject)}
                      className="inline-flex items-center gap-1.5 bg-[#1e6b52] hover:bg-[#175440] text-[#faf6ee] px-4 py-2 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>再来一局</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setPhase('lobby');
                      }}
                      className="inline-flex items-center gap-1.5 border border-[#cfc4b0] bg-[#fffdf8] hover:border-[#1e6b52] text-[#2a251f] px-4 py-2 text-xs font-medium transition-colors cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>换个科目</span>
                    </button>
                  </div>
                </div>

                {/* Missed Questions Review Notebook */}
                {resultStats.missed.length === 0 ? (
                  <div className="border border-[#b8d8c8] bg-[#eef6f2] p-5 text-center space-y-2">
                    <div className="flex items-center justify-center gap-2.5">
                      <PixelUiIcon name="trophy" size={22} />
                      <PixelUiIcon name="pet" size={24} />
                    </div>
                    <div className="text-[15px] font-bold text-[#175440]">
                      本轮 10/10 全对通关
                    </div>
                    <p className="text-xs text-[#274d3b]">
                      柯基教官：本轮涉及的考点已全部掌握，可继续挑战其他计科课程或全科综合。
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[13.5px] font-bold tabular-nums text-[#1f1b16] flex items-center gap-1.5">
                        <PixelUiIcon name="notes" size={14} />
                        <span>错题精析复盘（共 {resultStats.missed.length} 题）</span>
                      </h4>
                      <span className="text-xs text-[#786c5c]">考前复盘一遍，真题稳拿分</span>
                    </div>

                    <div className="space-y-2.5">
                      {resultStats.missed.map((rec, idx) => {
                        const sub = SUBJECT_MAP[rec.question.subject];
                        return (
                          <div
                            key={`missed-${rec.question.id}-${idx}`}
                            className="border border-[#dfd6c5] bg-[#fffdf8] p-4 space-y-2"
                          >
                            <div className="flex items-center gap-2 flex-wrap text-xs">
                              <span
                                className={`inline-flex items-center gap-1 border px-2 py-0.5 font-semibold ${sub.accentBorder} ${sub.accentBg} ${sub.accentText}`}
                              >
                                <PixelUiIcon name={sub.icon} size={11} />
                                <span>{sub.name}</span>
                              </span>
                              <span className="text-[#786c5c]">
                                考点：{rec.question.topic}
                              </span>
                            </div>
                            <p className="text-[13.5px] font-semibold text-[#1f1b16] leading-relaxed">
                              {renderInlineCodeText(rec.question.prompt)}
                            </p>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-5 text-xs">
                              <span className="text-[#b83b3b]">
                                你的选择：
                                {rec.timedOut || rec.selectedIndex === null
                                  ? '超时未作答'
                                  : (
                                      <>
                                        {OPTION_LETTERS[rec.selectedIndex]}.{' '}
                                        {renderInlineCodeText(rec.question.options[rec.selectedIndex])}
                                      </>
                                    )}
                              </span>
                              <span className="text-[#1e6b52] font-semibold">
                                正确答案：{OPTION_LETTERS[rec.question.correctIndex]}.{' '}
                                {renderInlineCodeText(rec.question.options[rec.question.correctIndex])}
                              </span>
                            </div>
                            <p className="border-l-2 border-[#b59c72] bg-[#f4eee2] px-3 py-2 text-xs leading-relaxed text-[#3a3126]">
                              <strong className="font-semibold text-[#1f1b16] mr-1">
                                精析：
                              </strong>
                              {renderInlineCodeText(rec.question.explanation)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {demidovichOpen && (
        <Suspense fallback={null}>
          <FurryDemidovichModal
            open={demidovichOpen}
            character={character}
            onClose={() => {
              setDemidovichOpen(false);
              setHoneyCoins(getTownHoneyCoins());
            }}
          />
        </Suspense>
      )}
      {leetcodeOpen && (
        <Suspense fallback={null}>
          <FurryLeetCode100Modal
            open={leetcodeOpen}
            character={character}
            onClose={() => {
              setLeetcodeOpen(false);
              setHoneyCoins(getTownHoneyCoins());
            }}
          />
        </Suspense>
      )}
      {gaokaoOpen && (
        <Suspense fallback={null}>
          <FurryGaokaoAcademyModal
            open={gaokaoOpen}
            character={character}
            onClose={() => {
              setGaokaoOpen(false);
              setHoneyCoins(getTownHoneyCoins());
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
