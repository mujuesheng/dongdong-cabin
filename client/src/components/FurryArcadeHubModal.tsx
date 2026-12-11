import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Gamepad2, Sparkles, X } from 'lucide-react';
import type { CharacterConfig } from '../lib/character';
import { getTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { FurryLiarsBarModal } from './FurryLiarsBarModal';
import { SpookyPacManModal } from './SpookyPacManModal';
import { FurryLandlordModal } from './FurryLandlordModal';
import { FurryMinesweeperModal } from './FurryMinesweeperModal';
import { FurryRhythmModal } from './FurryRhythmModal';
import { FurryGomokuModal } from './FurryGomokuModal';
import { FurryNeonBreakoutModal } from './FurryNeonBreakoutModal';
import { Furry2048Modal } from './Furry2048Modal';
import { FurryNeonSnakeModal } from './FurryNeonSnakeModal';
import { FurryMemoryMatchModal } from './FurryMemoryMatchModal';
import { FurrySpaceInvadersModal } from './FurrySpaceInvadersModal';
import { FurryTetrisModal } from './FurryTetrisModal';
import { FurryArcheryModal } from './FurryArcheryModal';
import { FurryMonopolyModal } from './FurryMonopolyModal';
import { FurryWhackMoleModal } from './FurryWhackMoleModal';
import { FurryMahjongMatchModal } from './FurryMahjongMatchModal';
import { FurryPixelRacerModal } from './FurryPixelRacerModal';
import { FurryCSQuizModal } from './FurryCSQuizModal';
import { FurryBlackjackModal } from './FurryBlackjackModal';
import { FurryBubbleShooterModal } from './FurryBubbleShooterModal';
import { FurryPinballModal } from './FurryPinballModal';
import { FurryCipherVaultModal } from './FurryCipherVaultModal';

const FurrySkyRunner3DModal = lazy(() =>
  import('./FurrySkyRunner3DModal').then((m) => ({ default: m.FurrySkyRunner3DModal })),
);
const FurryDemidovichModal = lazy(() =>
  import('./FurryDemidovichModal').then((m) => ({ default: m.FurryDemidovichModal })),
);
const FurryLeetCode100Modal = lazy(() =>
  import('./FurryLeetCode100Modal').then((m) => ({ default: m.FurryLeetCode100Modal })),
);
const FurryGaokaoAcademyModal = lazy(() =>
  import('./FurryGaokaoAcademyModal').then((m) => ({ default: m.FurryGaokaoAcademyModal })),
);

interface FurryArcadeHubModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
  onLaunchZone: (zone: 'dungeon' | 'dorm' | 'arcade' | 'train') => void;
  onOpenGameCards?: () => void;
}

type ActiveMiniGame = null | 'liarsBar' | 'pacman' | 'landlord' | 'minesweeper' | 'skyrunner3d' | 'rhythm' | 'gomoku' | 'breakout' | 'furry2048' | 'neonsnake' | 'memory' | 'galaga' | 'tetris' | 'archery' | 'monopoly' | 'whack' | 'mahjong' | 'racer' | 'csquiz' | 'demidovich' | 'leetcode100' | 'gaokao' | 'blackjack' | 'bubble' | 'pinball' | 'cipher';

type ArcadeCategory = 'all' | 'flagship' | 'action' | 'board' | 'puzzle';

const ARCADE_CATEGORIES: ReadonlyArray<{ id: ArcadeCategory; label: string; emoji: string }> = [
  { id: 'all', label: '全部 29', emoji: '🕹️' },
  { id: 'flagship', label: '大型/3D/竞速', emoji: '🌌' },
  { id: 'action', label: '动作/射击/音游', emoji: '⚡' },
  { id: 'board', label: '棋牌/桌游/大富翁', emoji: '🃏' },
  { id: 'puzzle', label: '益智/刷题/消消', emoji: '🧩' },
];

const ARCADE_GAMES: Array<{
  id: 'dungeon' | 'dorm' | 'train' | 'skyrunner3d' | 'racer' | 'rhythm' | 'breakout' | 'gomoku' | 'furry2048' | 'neonsnake' | 'memory' | 'galaga' | 'tetris' | 'archery' | 'monopoly' | 'whack' | 'mahjong' | 'csquiz' | 'demidovich' | 'leetcode100' | 'gaokao' | 'blackjack' | 'bubble' | 'pinball' | 'cipher' | 'liarsBar' | 'landlord' | 'pacman' | 'minesweeper';
  category: Exclude<ArcadeCategory, 'all'>;
  emoji: string;
  title: string;
  tag: string;
  difficulty: string;
  desc: string;
  gradient: string;
  border: string;
}> = [
  {
    id: 'dungeon',
    category: 'flagship',
    emoji: '🐾',
    title: '福瑞的地牢冒险',
    tag: '大型肉鸽',
    difficulty: '难度：1-1 → 3-5 渐进',
    desc: '5大职业(含学生) · 24生态地图 · 504把武器 · 480种生态怪 · 绒锋试炼跑酷与120首实乐器BGM',
    gradient: 'from-indigo-950/90 to-sky-950/85',
    border: 'border-sky-400/70',
  },
  {
    id: 'dorm',
    category: 'flagship',
    emoji: '🌙',
    title: '躺平发育·猛鬼宿舍',
    tag: '塔防/扮演鬼',
    difficulty: '难度：经典 / 无尽 / 猎梦者模式',
    desc: '抢宿舍关门躺平建11种炮台电塔，或切换【猎梦者模式】亲自扮演猛鬼用Q/E/R技能破门！',
    gradient: 'from-violet-950/90 to-rose-950/85',
    border: 'border-violet-400/70',
  },
  {
    id: 'train',
    category: 'flagship',
    emoji: '🚂',
    title: 'K404 午夜规则怪谈列车',
    tag: '规则怪谈主线',
    difficulty: '难度：6节高精车厢 · 真假规则 · 3重结局',
    desc: '中式微恐规则怪谈（无贴脸吓人）！穿行硬座/餐车/软卧/洗手间/行李车/驾驶舱，通关永久解锁【🌊 潮汐灯塔海滨镇】！',
    gradient: 'from-rose-950/95 to-slate-950/95',
    border: 'border-rose-400/80',
  },
  {
    id: 'skyrunner3d',
    category: 'flagship',
    emoji: '🌌',
    title: '3D 星穹滑翔跑酷',
    tag: 'Three.js 3D',
    difficulty: '难度：5大宇宙生态渐进加速',
    desc: '真实 WebGL 3D 阴影与体素福瑞飞行员！穿行晨曦云海→樱花浮岛→赛博光轨→极光深空',
    gradient: 'from-blue-950/95 to-purple-950/85',
    border: 'border-cyan-300/80',
  },
  {
    id: 'rhythm',
    category: 'action',
    emoji: '🎵',
    title: '福瑞像素节奏大师',
    tag: '4键音游',
    difficulty: '难度：樱花漫步 → 夜市爵士 → 星穹终曲',
    desc: 'D/F/J/K 四轨实声合成音游！专属像素福瑞随节拍热舞，15连击触发彩虹 Fever 双倍狂热',
    gradient: 'from-pink-950/90 to-indigo-950/90',
    border: 'border-pink-400/75',
  },
  {
    id: 'breakout',
    category: 'action',
    emoji: '🧱',
    title: '霓虹像素打砖块',
    tag: '街机爽游',
    difficulty: '难度：5大关卡 + 机甲Boss墙 + 无尽',
    desc: '三球分裂/穿透火球/双激光炮/磁力接板6大道具！pixelfx像素爆破与Boss护盾阵对决',
    gradient: 'from-fuchsia-950/90 to-cyan-950/90',
    border: 'border-fuchsia-300/75',
  },
  {
    id: 'pinball',
    category: 'action',
    emoji: '⚡',
    title: '福瑞霓虹像素弹珠台',
    tag: '物理弹珠',
    difficulty: '难度：3大主题台面 + 3球狂欢 Multiball',
    desc: '4倍子步高精度弹珠物理！狐狸/猫咪/柯基星光撞柱、F·U·R倍率滑道、4星靶解锁3球星穹狂热',
    gradient: 'from-cyan-950/95 to-fuchsia-950/90',
    border: 'border-cyan-400/80',
  },
  {
    id: 'cipher',
    category: 'puzzle',
    emoji: '🔐',
    title: '福瑞星穹机关密室',
    tag: '6室硬核解谜',
    difficulty: '难度：★点灯 → ★★★激光折射 → ★★★★★传送棱镜',
    desc: '6大原创可解机关密室！樱花点灯/柯基密码锁/晶镜激光光路/山泉引流/耦合齿轮/双色棱镜',
    gradient: 'from-amber-950/95 to-indigo-950/95',
    border: 'border-amber-400/80',
  },
  {
    id: 'liarsBar',
    category: 'board',
    emoji: '🦊',
    title: '福瑞骗子酒馆',
    tag: '心理博弈',
    difficulty: '难度：新手桌 → 老千 → 赌王厅',
    desc: '20张骗子牌组(A/K/Q/王牌)，虚张声势扣牌与抓谎对决，6膛奶油派安全轮盘心跳体验',
    gradient: 'from-amber-950/90 to-orange-950/85',
    border: 'border-amber-400/70',
  },
  {
    id: 'landlord',
    category: 'board',
    emoji: '🃏',
    title: '福瑞欢乐斗地主',
    tag: '经典牌局',
    difficulty: '难度：茶馆 → 精英 → 雀神擂台',
    desc: '完整54张全牌型(顺子/连对/飞机/炸弹/王炸翻倍) + 智能提示与高智商福瑞牌友AI',
    gradient: 'from-emerald-950/90 to-teal-950/85',
    border: 'border-emerald-400/70',
  },
  {
    id: 'pacman',
    category: 'action',
    emoji: '👻',
    title: '光追恐怖吃豆人',
    tag: '2D光追',
    difficulty: '难度：5阶迷宫递进 + 无尽',
    desc: '192射线实时2D手电筒动态投影阴影！穿梭暗影走廊收集星光能量球反杀鬼魂连击',
    gradient: 'from-slate-950/95 to-fuchsia-950/85',
    border: 'border-fuchsia-400/70',
  },
  {
    id: 'minesweeper',
    category: 'puzzle',
    emoji: '💣',
    title: '福瑞像素扫雷',
    tag: '益智解谜',
    difficulty: '难度：萌新 → 森林 → 专家 → 噩梦',
    desc: '首击必开安全岛 + 连锁水波展开 + 双击快开与雷达探测，挑战极速通关纪录赢蜜罐币',
    gradient: 'from-cyan-950/90 to-slate-900/90',
    border: 'border-cyan-400/70',
  },
  {
    id: 'gomoku',
    category: 'board',
    emoji: '♟️',
    title: '福瑞星辰五子棋',
    tag: '棋圣AI',
    difficulty: '难度：柴犬学徒 → 银狐 → 玄猫棋圣',
    desc: '15×15 暖木星穹棋盘 + Alpha-Beta 极速棋圣AI！支持先手切换、悔棋与智能棋圣提示',
    gradient: 'from-amber-950/90 to-stone-900/90',
    border: 'border-amber-300/75',
  },
  {
    id: 'furry2048',
    category: 'puzzle',
    emoji: '🦊',
    title: '福瑞萌宠 2048',
    tag: '进化合成',
    difficulty: '难度：仓鼠 → 柯基 → 九尾狐(2048) → 无尽',
    desc: '11阶萌宠进化合成图鉴 + 顺滑滑动动画 + 3次悔棋与里程碑蜜罐币赏金！',
    gradient: 'from-orange-950/90 to-amber-950/90',
    border: 'border-orange-300/75',
  },
  {
    id: 'neonsnake',
    category: 'action',
    emoji: '🐍',
    title: '霓虹星穹贪吃蛇',
    tag: '传送狂飙',
    difficulty: '难度：绒草牧场 → 传送门 → 赛博迷宫 → 星穹狂飙',
    desc: '60帧丝滑插值福瑞星龙蛇！虫洞传送门、金蜜罐爆发与加速双倍连击，pixelfx爆裂特效',
    gradient: 'from-emerald-950/90 to-cyan-950/90',
    border: 'border-emerald-300/75',
  },
  {
    id: 'memory',
    category: 'puzzle',
    emoji: '🃏',
    title: '福瑞记忆翻牌大挑战',
    tag: '3D翻牌',
    difficulty: '难度：4×3 → 4×4 → 6×4 → 6×6 深渊',
    desc: '18套小镇萌宠主题3D立体翻牌！连击倍率、星级评价与1.5秒星光透视技能',
    gradient: 'from-rose-950/90 to-purple-950/90',
    border: 'border-rose-300/75',
  },
  {
    id: 'galaga',
    category: 'action',
    emoji: '🛸',
    title: '星穹像素弹幕防御战',
    tag: '弹幕射击',
    difficulty: '难度：5大舰队波次 + 暗影母舰 Boss',
    desc: '定制福瑞战机出击！三向散射/贯通脉冲/浮游僚机 + 星穹清屏炸弹，红圈弹幕清晰走位',
    gradient: 'from-indigo-950/95 to-cyan-950/90',
    border: 'border-sky-300/80',
  },
  {
    id: 'tetris',
    category: 'puzzle',
    emoji: '🧩',
    title: '霓虹像素俄罗斯方块',
    tag: '经典消除',
    difficulty: '难度：Lv.1 休闲 → Lv.15 狂飙',
    desc: '现代 7-Bag + SRS 踢墙 + Hold 暂存 + 幽灵落点！四行连消触发星穹爆破 +8🍯',
    gradient: 'from-violet-950/95 to-fuchsia-950/90',
    border: 'border-violet-300/80',
  },
  {
    id: 'archery',
    category: 'action',
    emoji: '🏹',
    title: '福瑞像素箭术大赛',
    tag: '物理弹道',
    difficulty: '难度：5轮风力递增 · 移动靶 & 气球',
    desc: '蓄力拉弓预瞄抛物线！应对真实重力与风向，射穿金蜜罐/十环连击赢黄金神射手勋章',
    gradient: 'from-lime-950/90 to-emerald-950/90',
    border: 'border-lime-300/75',
  },
  {
    id: 'monopoly',
    category: 'board',
    emoji: '🎲',
    title: '福瑞大富翁·小镇环游',
    tag: '棋盘策略',
    difficulty: '难度：轻松12轮 → 经典16轮 → 大亨20轮',
    desc: '20格东东小镇环游棋盘！与赤狐/柯基抢购地标升3星收租，触发16种命运机会卡',
    gradient: 'from-yellow-950/90 to-amber-950/90',
    border: 'border-yellow-300/80',
  },
  {
    id: 'whack',
    category: 'action',
    emoji: '🔨',
    title: '福瑞像素疾风打地鼠',
    tag: '反应狂潮',
    difficulty: '难度：悠闲草地 → 夜市嘉年华 → 极速狂潮',
    desc: '鼠键(QWE/ASD/ZXC/1-9)疾风连敲！暴打彩虹史莱姆王、抓金狐、避开炸弹哥布林',
    gradient: 'from-green-950/90 to-lime-950/90',
    border: 'border-emerald-300/80',
  },
  {
    id: 'mahjong',
    category: 'puzzle',
    emoji: '🀄',
    title: '福瑞麻将连连看',
    tag: '立体消消',
    difficulty: '难度：樱花40张 → 夜市64张 → 皇宫88张',
    desc: '经典上海多层立体玉质麻将 + 6款福瑞花牌！100%可解发牌 + 智能提示与免费洗牌',
    gradient: 'from-teal-950/90 to-emerald-950/90',
    border: 'border-teal-300/80',
  },
  {
    id: 'racer',
    category: 'flagship',
    emoji: '🏎️',
    title: '霓虹星穹像素赛车',
    tag: 'OutRun伪3D',
    difficulty: '难度：日落海滨 → 樱花山谷 → 赛博高架',
    desc: '经典 OutRun 伪 3D 透视弯道竞速！定制福瑞赛车手氮气喷射、吃蜜罐超车连击冲线',
    gradient: 'from-rose-950/95 to-indigo-950/90',
    border: 'border-amber-300/85',
  },
  {
    id: 'gaokao',
    category: 'puzzle',
    emoji: '🎓',
    title: '高考六科 · 零基础学院',
    tag: '6科85讲·趣味刷题',
    difficulty: '数·物·化·生·英·语 全6科 · 85讲大白话 + 180题RPG打怪',
    desc: '专为零基础打造！大白话讲义边学边刷 + 6大科目小怪血条RPG + 30/60/90天提分方案 + 5分钟闪电战 + 错题急救本！',
    gradient: 'from-emerald-950/95 via-teal-950/90 to-sky-950/95',
    border: 'border-emerald-300/85',
  },
  {
    id: 'csquiz',
    category: 'puzzle',
    emoji: '🧠',
    title: '东东计科·刷题像素擂台',
    tag: '100道期末真题',
    difficulty: '10大科目：OS / 计网 / C++ / 数逻 / 离散 / 高数线代等',
    desc: '100道精选计科与数理硬核真题 + 柯基教官逐题精析 + 50/50排除 + 无时限刷题赢奖学金！',
    gradient: 'from-blue-950/95 to-teal-950/90',
    border: 'border-sky-300/85',
  },
  {
    id: 'demidovich',
    category: 'puzzle',
    emoji: '📐',
    title: '吉米多维奇 · LaTeX刷题',
    tag: '数学分析·AI评阅',
    difficulty: '全8章60道经典名题 · ★1 基础 → ★5 费曼大师',
    desc: '实时 KaTeX 排版 + 24键快捷公式键盘 + 本地12点符号数值等价校验 / 大模型 AI 深度批改！',
    gradient: 'from-amber-950/95 via-indigo-950/90 to-slate-950/95',
    border: 'border-amber-300/85',
  },
  {
    id: 'leetcode100',
    category: 'puzzle',
    emoji: '💻',
    title: '力扣热题 100 · 在线刷题',
    tag: '算法·在线判题',
    difficulty: '全15大算法专题 100 题 · 简单 / 中等 / 困难',
    desc: '独立 Web Worker 沙箱自动判题 + 300+ 用例 + JS/C++/Python 三语言官方题解与 AI 代码点评，首通赢蜜罐币！',
    gradient: 'from-cyan-950/95 via-slate-950/90 to-indigo-950/95',
    border: 'border-cyan-300/85',
  },
  {
    id: 'blackjack',
    category: 'board',
    emoji: '🃏',
    title: '福瑞幸运 21 点茶馆',
    tag: '狐狸荷官',
    difficulty: '场次：免费练习 / 10 / 25 / 50 🍯',
    desc: '6副牌茶馆牌局！要牌/停牌/双倍下注，自然黑杰克 2.5× 爆奖与狐狸阿东趣味互动',
    gradient: 'from-emerald-950/95 to-green-950/90',
    border: 'border-emerald-300/80',
  },
  {
    id: 'bubble',
    category: 'puzzle',
    emoji: '🫧',
    title: '福瑞星光泡泡龙',
    tag: '折射连消',
    difficulty: '关卡：樱花 → 蜂巢 → 晶塔 → 城堡 + 无尽',
    desc: '六边形星光泡泡弹射！墙壁折射预瞄虚线、换球策略与整片悬空泡泡连锁坠落爆破',
    gradient: 'from-sky-950/95 to-pink-950/90',
    border: 'border-pink-300/80',
  },
];

const VALID_MINI_GAMES = new Set<Exclude<ActiveMiniGame, null>>([
  'liarsBar',
  'pacman',
  'landlord',
  'minesweeper',
  'skyrunner3d',
  'rhythm',
  'gomoku',
  'breakout',
  'furry2048',
  'neonsnake',
  'memory',
  'galaga',
  'tetris',
  'archery',
  'monopoly',
  'whack',
  'mahjong',
  'racer',
  'csquiz',
  'demidovich',
  'leetcode100',
  'gaokao',
  'blackjack',
  'bubble',
  'pinball',
  'cipher',
]);

export function FurryArcadeHubModal({
  open,
  character,
  onClose,
  onLaunchZone,
  onOpenGameCards,
}: FurryArcadeHubModalProps) {
  const [activeMini, setActiveMini] = useState<ActiveMiniGame>(null);
  const [activeCat, setActiveCat] = useState<ArcadeCategory>('all');
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const directLaunchRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setActiveMini(null);
      directLaunchRef.current = false;
      return;
    }
    setCoins(getTownHoneyCoins());
    try {
      const pending = sessionStorage.getItem('dongdong_pending_arcade_game');
      if (pending) {
        sessionStorage.removeItem('dongdong_pending_arcade_game');
        if (VALID_MINI_GAMES.has(pending as Exclude<ActiveMiniGame, null>)) {
          directLaunchRef.current = true;
          setActiveMini(pending as Exclude<ActiveMiniGame, null>);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [open]);

  useEffect(() => {
    if (!open || activeMini) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, activeMini, onClose]);

  if (!open) return null;

  const visibleGames =
    activeCat === 'all' ? ARCADE_GAMES : ARCADE_GAMES.filter((g) => g.category === activeCat);

  const refreshCoins = () => setCoins(getTownHoneyCoins());

  const handleCloseMini = () => {
    setActiveMini(null);
    refreshCoins();
    if (directLaunchRef.current) {
      directLaunchRef.current = false;
      onClose();
    }
  };

  const handleCardClick = (id: (typeof ARCADE_GAMES)[number]['id']) => {
    soundEngine.playDoorOpen();
    if (id === 'dungeon' || id === 'dorm' || id === 'train') {
      onClose();
      onLaunchZone(id);
      return;
    }
    setActiveMini(id);
  };

  return (
    <>
      {!activeMini && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs"
          onClick={onClose}
        >
          <div
            className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-violet-400/80 bg-[#0d1021] text-slate-100 shadow-[0_0_50px_rgba(139,92,246,0.4)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-500/40 bg-gradient-to-r from-[#1a103b] via-[#131838] to-[#1e1238] px-4 py-2.5 sm:px-5 sm:py-3.5 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5">
              <div className="flex items-center gap-2.5">
                <Gamepad2 className="h-5 w-5 text-fuchsia-300 [@media(max-height:540px)]:h-4 [@media(max-height:540px)]:w-4" />
                <div>
                  <h2 className="text-base font-black tracking-wide text-white sm:text-lg [@media(max-height:540px)]:text-sm">
                    🕹️ 东东福瑞像素游艺厅
                  </h2>
                  <p className="text-[11px] font-semibold text-violet-200/80 [@media(max-height:540px)]:hidden">
                    全站 29 款完整内置游戏（含 K404 午夜规则怪谈列车 / 高考六科零基础学院 / 力扣热题100 / 吉米多维奇 / Three.js 3D）· 共享 🍯
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-amber-400/60 bg-amber-950/70 px-3 py-1 text-xs font-black text-amber-200">
                  🍯 {coins} 蜜罐币
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playDoorOpen();
                    onClose();
                    onLaunchZone('arcade');
                  }}
                  title="传送至可漫游的实体像素游艺厅房间，点击微缩游戏机台游玩"
                  className="rounded-lg border border-fuchsia-400/70 bg-fuchsia-950/75 px-3 py-1 text-xs font-black text-fuchsia-200 hover:bg-fuchsia-900"
                >
                  🏛️ 进入实体游艺厅
                </button>
                {onOpenGameCards && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onClose();
                      onOpenGameCards();
                    }}
                    className="rounded-lg border border-sky-400/60 bg-sky-950/70 px-3 py-1 text-xs font-black text-sky-200 hover:bg-sky-900"
                  >
                    🎮 东东游戏名片墙
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onClose();
                  }}
                  title="关闭游艺厅目录并返回当前场景 (ESC)"
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/65 bg-amber-950/80 px-2.5 py-1 text-xs font-black text-amber-100 hover:border-amber-300 hover:bg-amber-900/90"
                >
                  <X className="h-4 w-4" />
                  <span>关闭</span>
                </button>
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-violet-500/30 bg-[#12142b] px-4 py-2">
              {ARCADE_CATEGORIES.map((cat) => {
                const isActive = activeCat === cat.id;
                const count =
                  cat.id === 'all'
                    ? ARCADE_GAMES.length
                    : ARCADE_GAMES.filter((g) => g.category === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setActiveCat(cat.id);
                    }}
                    className={`shrink-0 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-black transition ${
                      isActive
                        ? 'border-amber-300 bg-amber-400/20 text-amber-200 shadow-xs'
                        : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-violet-400/60 hover:text-white'
                    }`}
                  >
                    <span>{cat.emoji}</span>
                    <span>{cat.label}</span>
                    {cat.id !== 'all' && (
                      <span className="rounded bg-white/10 px-1 text-[10px] text-slate-300">{count}</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* 20-Game Arcade Grid */}
            <div className="grid grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleGames.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleCardClick(g.id)}
                  className={`group flex flex-col justify-between rounded-xl border-2 bg-gradient-to-br p-4 text-left transition duration-150 hover:-translate-y-0.5 hover:shadow-xl ${g.gradient} ${g.border}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-3xl leading-none">{g.emoji}</span>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-black text-amber-200">
                        {g.tag}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-base font-black text-white group-hover:text-amber-200">
                      {g.title}
                    </h3>
                    <div className="mt-0.5 text-[10px] font-bold text-sky-300/90">{g.difficulty}</div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">{g.desc}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] font-black text-amber-300">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="h-3 w-3" />
                      立即开玩
                    </span>
                    <span className="transition-transform group-hover:translate-x-1">▶</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeMini === 'liarsBar' && (
        <FurryLiarsBarModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'pacman' && (
        <SpookyPacManModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'landlord' && (
        <FurryLandlordModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'minesweeper' && (
        <FurryMinesweeperModal
          open
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'skyrunner3d' && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1022]/85 p-4 backdrop-blur-xs">
              <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-cyan-300/80 bg-[#12142b] px-7 py-5 text-center shadow-[0_0_40px_rgba(34,211,238,0.25)]">
                <div className="flex items-center gap-2 text-2xl animate-pulse">
                  <span>🌌</span>
                  <span>🐾</span>
                  <span>✨</span>
                </div>
                <div className="text-sm font-black tracking-wide text-cyan-200">
                  加载 3D 星穹滑翔跑酷中...
                </div>
                <div className="h-2 w-40 overflow-hidden rounded-full border border-cyan-400/40 bg-slate-900">
                  <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-fuchsia-400" />
                </div>
              </div>
            </div>
          }
        >
          <FurrySkyRunner3DModal
            open
            character={character}
            onClose={handleCloseMini}
          />
        </Suspense>
      )}
      {activeMini === 'rhythm' && (
        <FurryRhythmModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'gomoku' && (
        <FurryGomokuModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'breakout' && (
        <FurryNeonBreakoutModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'furry2048' && (
        <Furry2048Modal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'neonsnake' && (
        <FurryNeonSnakeModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'memory' && (
        <FurryMemoryMatchModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'galaga' && (
        <FurrySpaceInvadersModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'tetris' && (
        <FurryTetrisModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'archery' && (
        <FurryArcheryModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'monopoly' && (
        <FurryMonopolyModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'whack' && (
        <FurryWhackMoleModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'mahjong' && (
        <FurryMahjongMatchModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'racer' && (
        <FurryPixelRacerModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'csquiz' && (
        <FurryCSQuizModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'demidovich' && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0b1022]/85 p-4 backdrop-blur-xs">
              <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-amber-300/80 bg-[#12142b] px-7 py-5 text-center shadow-2xl">
                <div className="flex items-center gap-2 text-2xl animate-pulse">
                  <span>📐</span>
                  <span>∫</span>
                  <span>✨</span>
                </div>
                <div className="text-sm font-black tracking-wide text-amber-200">
                  加载吉米多维奇数学分析 LaTeX 自习室中...
                </div>
              </div>
            </div>
          }
        >
          <FurryDemidovichModal
            open
            character={character}
            onClose={handleCloseMini}
          />
        </Suspense>
      )}
      {activeMini === 'leetcode100' && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0b1022]/85 p-4 backdrop-blur-xs">
              <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-cyan-300/80 bg-[#0d1224] px-7 py-5 text-center shadow-2xl">
                <div className="flex items-center gap-2 text-2xl animate-pulse">
                  <span>💻</span>
                  <span>⚡</span>
                  <span>✨</span>
                </div>
                <div className="text-sm font-black tracking-wide text-cyan-200">
                  加载力扣热题 100 在线判题工坊中...
                </div>
              </div>
            </div>
          }
        >
          <FurryLeetCode100Modal
            open
            character={character}
            onClose={handleCloseMini}
          />
        </Suspense>
      )}
      {activeMini === 'gaokao' && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0b1022]/85 p-4 backdrop-blur-xs">
              <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-emerald-300/80 bg-[#0d1628] px-7 py-5 text-center shadow-2xl">
                <div className="flex items-center gap-2 text-2xl animate-pulse">
                  <span>🎓</span>
                  <span>📖</span>
                  <span>✨</span>
                </div>
                <div className="text-sm font-black tracking-wide text-emerald-200">
                  加载高考突击·六科零基础趣味通关学院中...
                </div>
              </div>
            </div>
          }
        >
          <FurryGaokaoAcademyModal
            open
            character={character}
            onClose={handleCloseMini}
          />
        </Suspense>
      )}
      {activeMini === 'blackjack' && (
        <FurryBlackjackModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'bubble' && (
        <FurryBubbleShooterModal
          open
          character={character}
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'pinball' && (
        <FurryPinballModal
          open
          onClose={handleCloseMini}
        />
      )}
      {activeMini === 'cipher' && (
        <FurryCipherVaultModal
          open
          onClose={handleCloseMini}
        />
      )}
    </>
  );
}
