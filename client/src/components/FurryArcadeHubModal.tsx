import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { PixelArcadeCartridgeIcon, type PixelArcadeIconId } from './PixelArcadeIcons';
import type { CharacterConfig } from '../lib/character';
import { getTownHoneyCoins, setActiveArcadeCoinScope } from '../lib/townEconomy';
import { getActiveFriendPerks, loadGameplayLoopState } from '../lib/townGameplayLoop';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
const FurryLiarsBarModal = lazy(() =>
  import('./FurryLiarsBarModal').then((m) => ({ default: m.FurryLiarsBarModal })),
);
const SpookyPacManModal = lazy(() =>
  import('./SpookyPacManModal').then((m) => ({ default: m.SpookyPacManModal })),
);
const FurryLandlordModal = lazy(() =>
  import('./FurryLandlordModal').then((m) => ({ default: m.FurryLandlordModal })),
);
const FurryMinesweeperModal = lazy(() =>
  import('./FurryMinesweeperModal').then((m) => ({ default: m.FurryMinesweeperModal })),
);
const FurryRhythmModal = lazy(() =>
  import('./FurryRhythmModal').then((m) => ({ default: m.FurryRhythmModal })),
);
const FurryGomokuModal = lazy(() =>
  import('./FurryGomokuModal').then((m) => ({ default: m.FurryGomokuModal })),
);
const FurryNeonBreakoutModal = lazy(() =>
  import('./FurryNeonBreakoutModal').then((m) => ({ default: m.FurryNeonBreakoutModal })),
);
const Furry2048Modal = lazy(() =>
  import('./Furry2048Modal').then((m) => ({ default: m.Furry2048Modal })),
);
const FurryNeonSnakeModal = lazy(() =>
  import('./FurryNeonSnakeModal').then((m) => ({ default: m.FurryNeonSnakeModal })),
);
const FurryMemoryMatchModal = lazy(() =>
  import('./FurryMemoryMatchModal').then((m) => ({ default: m.FurryMemoryMatchModal })),
);
const FurrySpaceInvadersModal = lazy(() =>
  import('./FurrySpaceInvadersModal').then((m) => ({ default: m.FurrySpaceInvadersModal })),
);
const FurryTetrisModal = lazy(() =>
  import('./FurryTetrisModal').then((m) => ({ default: m.FurryTetrisModal })),
);
const FurryArcheryModal = lazy(() =>
  import('./FurryArcheryModal').then((m) => ({ default: m.FurryArcheryModal })),
);
const FurryMonopolyModal = lazy(() =>
  import('./FurryMonopolyModal').then((m) => ({ default: m.FurryMonopolyModal })),
);
const FurryWhackMoleModal = lazy(() =>
  import('./FurryWhackMoleModal').then((m) => ({ default: m.FurryWhackMoleModal })),
);
const FurryMahjongMatchModal = lazy(() =>
  import('./FurryMahjongMatchModal').then((m) => ({ default: m.FurryMahjongMatchModal })),
);
const FurryPixelRacerModal = lazy(() =>
  import('./FurryPixelRacerModal').then((m) => ({ default: m.FurryPixelRacerModal })),
);
const FurryCSQuizModal = lazy(() =>
  import('./FurryCSQuizModal').then((m) => ({ default: m.FurryCSQuizModal })),
);
const FurryBlackjackModal = lazy(() =>
  import('./FurryBlackjackModal').then((m) => ({ default: m.FurryBlackjackModal })),
);
const FurryBubbleShooterModal = lazy(() =>
  import('./FurryBubbleShooterModal').then((m) => ({ default: m.FurryBubbleShooterModal })),
);
const FurryPinballModal = lazy(() =>
  import('./FurryPinballModal').then((m) => ({ default: m.FurryPinballModal })),
);
const FurryCipherVaultModal = lazy(() =>
  import('./FurryCipherVaultModal').then((m) => ({ default: m.FurryCipherVaultModal })),
);

function ArcadeMiniLoadingFallback({ label = '正在启动像素街机卡带...' }: { label?: string }) {
  return (
    <div data-px-theme="arcade" className="fixed inset-0 z-[60] flex items-center justify-center bg-[#090814]/90 p-4">
      <div className="px-modal items-center gap-3 px-7 py-5 text-center">
        <div className="flex items-center gap-2 animate-pulse">
          <PixelUiIcon name="arcade" size={24} />
          <PixelUiIcon name="paw" size={24} />
          <PixelUiIcon name="sparkle" size={24} />
        </div>
        <div className="text-sm font-black tracking-wide text-cyan-200">{label}</div>
        <div className="px-bar h-2.5 w-40">
          <div className="px-bar-fill w-1/2 animate-pulse bg-gradient-to-r from-cyan-400 via-sky-400 to-fuchsia-400" />
        </div>
      </div>
    </div>
  );
}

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

const ARCADE_CATEGORIES: ReadonlyArray<{ id: ArcadeCategory; label: string; icon: PixelUiIconName }> = [
  { id: 'all', label: EDITION.hasStudyFeatures ? '全部 29' : '全部 25', icon: 'arcade' },
  { id: 'flagship', label: '大型/3D/竞速', icon: 'cube3d' },
  { id: 'action', label: '动作/射击/音游', icon: 'sword' },
  { id: 'board', label: '棋牌/桌游/大富翁', icon: 'crown' },
  { id: 'puzzle', label: EDITION.isPureGame ? '益智/解密/消消' : '益智/刷题/消消', icon: 'book' },
];

function renderPixelCopy(text: string) {
  if (!text.includes('{honey}')) return text;
  const parts = text.split('{honey}');
  return parts.map((part, idx) => (
    <span key={idx}>
      {part}
      {idx < parts.length - 1 && (
        <PixelUiIcon name="honey" size={12} className="-mt-0.5 ml-0.5" />
      )}
    </span>
  ));
}

const ARCADE_GAMES: Array<{
  id: PixelArcadeIconId;
  category: Exclude<ArcadeCategory, 'all'>;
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
    title: 'K404 午夜规则怪谈列车',
    tag: '规则怪谈主线',
    difficulty: '难度：6节高精车厢 · 真假规则 · 3重结局',
    desc: '中式微恐规则怪谈（无贴脸吓人）！穿行硬座/餐车/软卧/洗手间/行李车/驾驶舱，通关永久解锁【潮汐灯塔海滨镇】！',
    gradient: 'from-rose-950/95 to-slate-950/95',
    border: 'border-rose-400/80',
  },
  {
    id: 'skyrunner3d',
    category: 'flagship',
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
    title: '霓虹像素俄罗斯方块',
    tag: '经典消除',
    difficulty: '难度：Lv.1 休闲 → Lv.15 狂飙',
    desc: '现代 7-Bag + SRS 踢墙 + Hold 暂存 + 幽灵落点！四行连消触发星穹爆破 +8{honey}',
    gradient: 'from-violet-950/95 to-fuchsia-950/90',
    border: 'border-violet-300/80',
  },
  {
    id: 'archery',
    category: 'action',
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
    title: '福瑞大富翁·小镇环游',
    tag: '棋盘策略',
    difficulty: '难度：轻松12轮 → 经典16轮 → 大亨20轮',
    desc: `20格${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}环游棋盘！与赤狐/柯基抢购地标升3星收租，触发16种命运机会卡`,
    gradient: 'from-yellow-950/90 to-amber-950/90',
    border: 'border-yellow-300/80',
  },
  {
    id: 'whack',
    category: 'action',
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
    title: '福瑞幸运 21 点茶馆',
    tag: '狐狸荷官',
    difficulty: '场次：免费练习 / 10 / 25 / 50 {honey}',
    desc: '6副牌茶馆牌局！要牌/停牌/双倍下注，自然黑杰克 2.5× 爆奖与狐狸阿东趣味互动',
    gradient: 'from-emerald-950/95 to-green-950/90',
    border: 'border-emerald-300/80',
  },
  {
    id: 'bubble',
    category: 'puzzle',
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

function readArcadeBestChip(id: PixelArcadeIconId): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const readJson = (key: string): unknown => {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    };
    const pickNum = (val: unknown, keys: string[]): number => {
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      if (val && typeof val === 'object') {
        const rec = val as Record<string, unknown>;
        for (const k of keys) {
          const v = rec[k];
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
        }
      }
      return 0;
    };
    switch (id) {
      case 'dungeon': {
        const rec = readJson('dongdong_dungeon_clears_v1');
        return Array.isArray(rec) && rec.length > 0 ? `通关 ${rec.length} 次` : null;
      }
      case 'dorm': {
        const wins = pickNum(readJson('dongdong_lying_flat_v1'), ['wins', 'totalWins', 'bestWave']);
        return wins > 0 ? `最高 ${wins} 胜` : null;
      }
      case 'train': {
        const rec = readJson('dongdong_anomaly_train_v1') as Record<string, unknown> | null;
        const endings = Array.isArray(rec?.endings) ? rec.endings.length : 0;
        return endings > 0 ? `结局 ${endings}/3` : null;
      }
      case 'skyrunner3d': {
        const n = pickNum(readJson('dongdong_skyrunner3d_best_v1'), ['bestScore', 'bestDistance', 'score']);
        return n > 0 ? `最佳 ${Math.round(n)}` : null;
      }
      case 'rhythm': {
        const n = pickNum(readJson('dongdong_rhythm_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'breakout': {
        const n = pickNum(readJson('dongdong_breakout_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'pacman': {
        const n = pickNum(readJson('dongdong_spooky_pacman_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'furry2048': {
        const n = pickNum(readJson('dongdong_furry2048_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'neonsnake': {
        const n = pickNum(readJson('dongdong_neonsnake_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'galaga': {
        const n = pickNum(readJson('dongdong_galaga_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'tetris': {
        const n = pickNum(readJson('dongdong_tetris_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'archery': {
        const n = pickNum(readJson('dongdong_archery_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'whack': {
        const n = pickNum(readJson('dongdong_whack_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'racer': {
        const n = pickNum(readJson('dongdong_racer_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'bubble': {
        const n = pickNum(readJson('dongdong_bubble_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'gomoku': {
        const n = pickNum(readJson('dongdong_gomoku_stats_v1'), ['wins', 'totalWins']);
        return n > 0 ? `${n} 胜` : null;
      }
      case 'monopoly': {
        const n = pickNum(readJson('dongdong_monopoly_best_v1'), ['wins', 'bestNetWorth']);
        return n > 0 ? `纪录 ${Math.round(n)}` : null;
      }
      case 'mahjong': {
        const n = pickNum(readJson('dongdong_mahjong_best_v1'), ['clears', 'bestScore']);
        return n > 0 ? `纪录 ${Math.round(n)}` : null;
      }
      case 'minesweeper': {
        const n = pickNum(readJson('dongdong_minesweeper_best_v1'), ['wins', 'clears']);
        return n > 0 ? `通关 ${n} 次` : null;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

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
  const [recordRev, setRecordRev] = useState(0);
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

  useEffect(() => {
    setActiveArcadeCoinScope(Boolean(open && activeMini));
    return () => {
      setActiveArcadeCoinScope(false);
    };
  }, [open, activeMini]);

  if (!open) return null;

  const arcadeBonusPct = (() => {
    const friendMult = getActiveFriendPerks().arcadeCoinMult;
    const archMult = loadGameplayLoopState().builtProjects.includes('arcade_neon_arch') ? 1.15 : 1;
    return Math.round((friendMult * archMult - 1) * 100);
  })();

  const STUDY_GAME_IDS = new Set(['gaokao', 'csquiz', 'demidovich', 'leetcode100']);
  const availableGames = EDITION.hasStudyFeatures
    ? ARCADE_GAMES
    : ARCADE_GAMES.filter((g) => !STUDY_GAME_IDS.has(g.id));
  const visibleGames =
    activeCat === 'all' ? availableGames : availableGames.filter((g) => g.category === activeCat);

  const refreshCoins = () => setCoins(getTownHoneyCoins());

  const handleCloseMini = () => {
    setActiveMini(null);
    refreshCoins();
    setRecordRev((v) => v + 1);
    window.dispatchEvent(new Event('dongdong:achievement-check'));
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
          data-px-theme="arcade"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090814]/88 p-2.5 sm:p-4"
          onClick={onClose}
        >
          <div
            className="px-modal max-h-[94dvh] w-full max-w-4xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-modal-head flex-wrap px-4 py-2.5 sm:px-5 sm:py-3 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5">
              <div className="flex items-center gap-2">
                <PixelUiIcon name="arcade" size={20} />
                <h2 className="text-base font-black tracking-wide text-[var(--px-head-fg)] sm:text-lg [@media(max-height:540px)]:text-sm">
                  福瑞像素游艺厅
                </h2>
                <span className="px-plate text-[10px] sm:text-[11px]">
                  {availableGames.length} 款机台
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {arcadeBonusPct > 0 && (
                  <span
                    title="亲友「脆脆鲨」羁绊与「霓虹游艺拱门」正在为全部游艺厅蜜罐币结算提供加成"
                    className="inline-flex items-center gap-1 border-2 border-amber-400/80 bg-amber-950/85 px-2 py-0.5 text-[10px] font-black text-amber-200 shadow-[inset_0_1px_0_rgba(254,243,199,0.25)] sm:text-[11px]"
                  >
                    <PixelUiIcon name="sparkle" size={12} />
                    <span>蜜罐币 +{arcadeBonusPct}%</span>
                  </span>
                )}
                <span className="px-plate inline-flex items-center gap-1 text-amber-200">
                  <PixelUiIcon name="honey" size={14} />
                  <span>{coins}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playDoorOpen();
                    onClose();
                    onLaunchZone('arcade');
                  }}
                  title="传送至可漫游的实体像素游艺厅房间，点击微缩游戏机台游玩"
                  className="px-btn"
                >
                  <PixelUiIcon name="hall" size={15} />
                  <span>实体游艺厅</span>
                </button>
                {onOpenGameCards && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onClose();
                      onOpenGameCards();
                    }}
                    className="px-btn"
                  >
                    <PixelUiIcon name="gamepad" size={15} />
                    <span>名片墙</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onClose();
                  }}
                  title="关闭游艺厅目录 (ESC)"
                  aria-label="关闭游艺厅"
                  className="px-close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-2">
              {ARCADE_CATEGORIES.map((cat) => {
                const isActive = activeCat === cat.id;
                const count =
                  cat.id === 'all'
                    ? availableGames.length
                    : availableGames.filter((g) => g.category === cat.id).length;
                const displayLabel =
                  cat.id === 'all'
                    ? `全部 ${availableGames.length}`
                    : cat.label;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-active={isActive ? 'true' : undefined}
                    onClick={() => {
                      soundEngine.playClick();
                      setActiveCat(cat.id);
                    }}
                    className={`px-btn shrink-0 ${isActive ? 'px-btn-accent' : ''}`}
                  >
                    <PixelUiIcon name={cat.icon} size={15} />
                    <span>{displayLabel}</span>
                    {cat.id !== 'all' && (
                      <span className="border border-[var(--px-ink)] bg-black/35 px-1 text-[10px] opacity-90">{count}</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Arcade Cabinet Grid */}
            <div className="grid grid-cols-1 gap-2.5 overflow-y-auto p-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleGames.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  title={`${g.title} · ${g.difficulty} — ${g.desc}`}
                  onClick={() => handleCardClick(g.id)}
                  className={`px-card group flex flex-col justify-between bg-gradient-to-br p-3 text-left transition duration-150 hover:-translate-y-0.5 hover:brightness-110 ${g.gradient} ${g.border}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <PixelArcadeCartridgeIcon id={g.id} size={28} />
                        <h3 className="truncate text-sm font-black text-white group-hover:text-cyan-200 sm:text-[15px]">
                          {g.title}
                        </h3>
                      </div>
                      <span className="px-plate shrink-0 !py-0.5 text-xs">
                        {g.tag}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-1 text-xs text-[var(--px-fg)]/85">
                      {renderPixelCopy(g.desc)}
                    </p>
                  </div>
                  <div
                    data-record-rev={recordRev}
                    className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/15 pt-2 text-xs font-black text-amber-300"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="play" size={12} />
                      开玩
                    </span>
                    {(() => {
                      const best = readArcadeBestChip(g.id);
                      return best ? (
                        <span className="inline-flex items-center gap-1 border border-amber-300/60 bg-amber-950/75 px-1.5 py-0.5 font-mono text-xs font-black text-amber-200">
                          <PixelUiIcon name="trophy" size={11} />
                          <span>{best}</span>
                        </span>
                      ) : (
                        <span className="transition-transform group-hover:translate-x-1">→</span>
                      );
                    })()}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeMini && (
        <Suspense
          fallback={
            <ArcadeMiniLoadingFallback
              label={
                activeMini === 'skyrunner3d'
                  ? '加载 3D 星穹滑翔跑酷中...'
                  : activeMini === 'demidovich'
                    ? '加载吉米多维奇数学分析自习室中...'
                    : activeMini === 'leetcode100'
                      ? '加载力扣热题 100 在线判题工坊中...'
                      : activeMini === 'gaokao'
                        ? '加载高考六科学院中...'
                        : '正在插入像素街机卡带...'
              }
            />
          }
        >
          {activeMini === 'liarsBar' && (
            <FurryLiarsBarModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'pacman' && (
            <SpookyPacManModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'landlord' && (
            <FurryLandlordModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'minesweeper' && (
            <FurryMinesweeperModal open onClose={handleCloseMini} />
          )}
          {activeMini === 'skyrunner3d' && (
            <FurrySkyRunner3DModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'rhythm' && (
            <FurryRhythmModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'gomoku' && (
            <FurryGomokuModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'breakout' && (
            <FurryNeonBreakoutModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'furry2048' && (
            <Furry2048Modal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'neonsnake' && (
            <FurryNeonSnakeModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'memory' && (
            <FurryMemoryMatchModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'galaga' && (
            <FurrySpaceInvadersModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'tetris' && (
            <FurryTetrisModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'archery' && (
            <FurryArcheryModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'monopoly' && (
            <FurryMonopolyModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'whack' && (
            <FurryWhackMoleModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'mahjong' && (
            <FurryMahjongMatchModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'racer' && (
            <FurryPixelRacerModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'csquiz' && (
            <FurryCSQuizModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'demidovich' && (
            <FurryDemidovichModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'leetcode100' && (
            <FurryLeetCode100Modal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'gaokao' && (
            <FurryGaokaoAcademyModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'blackjack' && (
            <FurryBlackjackModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'bubble' && (
            <FurryBubbleShooterModal open character={character} onClose={handleCloseMini} />
          )}
          {activeMini === 'pinball' && (
            <FurryPinballModal open onClose={handleCloseMini} />
          )}
          {activeMini === 'cipher' && (
            <FurryCipherVaultModal open onClose={handleCloseMini} />
          )}
        </Suspense>
      )}
    </>
  );
}
