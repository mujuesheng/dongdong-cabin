import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { PixelArcadeCartridgeIcon, type PixelArcadeIconId } from './PixelArcadeIcons';
import type { CharacterConfig } from '../lib/character';
import { getTownHoneyCoins, setActiveArcadeCoinScope } from '../lib/townEconomy';
import { getActiveFriendPerks, loadGameplayLoopState } from '../lib/townGameplayLoop';
import {
  ARCADE_META_UPDATED_EVENT,
  DAILY_ARCADE_CHALLENGE_REWARD,
  claimDailyArcadeChallenge,
  computeArcadeCareerStats,
  getArcadeHubSummary,
  getArcadeMasteryTier,
  recordArcadeGameLaunch,
} from '../lib/arcadeMeta';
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
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      data-px-theme="arcade"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#090814]/90 p-4"
    >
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

type ArcadeCategory = 'all' | 'action' | 'board' | 'puzzle' | 'music_race';

type ArcadeMasteryFilter = 'all' | 'unplayed' | 'mastered';

const ARCADE_CATEGORIES: ReadonlyArray<{ id: ArcadeCategory; label: string; icon: PixelUiIconName }> = [
  { id: 'all', label: '全部', icon: 'arcade' },
  { id: 'action', label: '动作街机', icon: 'sword' },
  { id: 'board', label: '棋牌桌游', icon: 'crown' },
  { id: 'puzzle', label: '益智解谜', icon: 'book' },
  { id: 'music_race', label: '音乐竞速', icon: 'music' },
];

const ARCADE_MASTERY_FILTERS: ReadonlyArray<{
  id: ArcadeMasteryFilter;
  label: string;
  icon: PixelUiIconName;
}> = [
  { id: 'all', label: '全部进度', icon: 'arcade' },
  { id: 'unplayed', label: '待首玩', icon: 'sparkle' },
  { id: 'mastered', label: '三星大师', icon: 'crown' },
];

const STUDY_GAME_IDS: ReadonlySet<string> = new Set(['gaokao', 'csquiz', 'demidovich', 'leetcode100']);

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
    category: 'action',
    title: '福瑞的地牢冒险',
    tag: '大型肉鸽',
    difficulty: '难度：1-1 → 3-5 渐进',
    desc: '5大职业(含学生) · 24生态地图 · 504把武器 · 480种生态怪 · 绒锋试炼跑酷与120首实乐器BGM',
    gradient: 'from-indigo-950/90 to-sky-950/85',
    border: 'border-sky-400/70',
  },
  {
    id: 'dorm',
    category: 'action',
    title: '躺平发育·猛鬼宿舍',
    tag: '塔防/扮演鬼',
    difficulty: '难度：经典 / 无尽 / 猎梦者模式',
    desc: '抢宿舍关门躺平建15种防御建筑，或切换【猎梦者模式】亲自扮演猛鬼用Q/E/R技能破门！',
    gradient: 'from-violet-950/90 to-rose-950/85',
    border: 'border-violet-400/70',
  },
  {
    id: 'train',
    category: 'puzzle',
    title: 'K404 午夜规则怪谈列车',
    tag: '规则怪谈主线',
    difficulty: '难度：6节高精车厢 · 真假规则 · 3重结局',
    desc: '中式微恐规则怪谈（无贴脸吓人）！穿行硬座/餐车/软卧/洗手间/行李车/驾驶舱，通关永久解锁【潮汐灯塔海滨镇】！',
    gradient: 'from-rose-950/95 to-slate-950/95',
    border: 'border-rose-400/80',
  },
  {
    id: 'skyrunner3d',
    category: 'music_race',
    title: '3D 星穹滑翔跑酷',
    tag: 'Three.js 3D',
    difficulty: '难度：5大宇宙生态渐进加速',
    desc: '真实 WebGL 3D 阴影与体素福瑞飞行员！穿行晨曦云海→樱花浮岛→赛博光轨→极光深空',
    gradient: 'from-blue-950/95 to-purple-950/85',
    border: 'border-cyan-300/80',
  },
  {
    id: 'rhythm',
    category: 'music_race',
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
    category: 'music_race',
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
    category: 'music_race',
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
    tag: '6科85讲·613题',
    difficulty: '数·物·化·生·英·语 全6科 · 85张名师速查卡 + 613道四段详解母题',
    desc: '参考一数/黄夫人/一化/一生讲解范式！85讲速查卡与KaTeX公式讲义 + 双栏/专注自由切换 + 每首通新题即时发蜜罐币与章节满星宝箱！',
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
    const maxNestedNum = (val: unknown, keys: string[]): number => {
      if (!val || typeof val !== 'object' || Array.isArray(val)) return 0;
      let best = 0;
      for (const entry of Object.values(val as Record<string, unknown>)) {
        const n = pickNum(entry, keys);
        if (n > best) best = n;
      }
      return best;
    };
    const sumNestedNum = (val: unknown, keys: string[]): number => {
      if (!val || typeof val !== 'object' || Array.isArray(val)) return 0;
      let total = 0;
      for (const entry of Object.values(val as Record<string, unknown>)) {
        total += pickNum(entry, keys);
      }
      return total;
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
        const rec = readJson('dongdong_rhythm_best_v1');
        const n = maxNestedNum(rec, ['score', 'bestScore']) || pickNum(rec, ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'breakout': {
        const n = pickNum(readJson('dongdong_breakout_best_v1'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'pinball': {
        const n = pickNum(readJson('dongdong_pinball_best'), ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'cipher': {
        const rec = readJson('dongdong_cipher_vault_v1') as Record<string, unknown> | null;
        const cleared = Array.isArray(rec?.clearedIds) ? rec.clearedIds.length : 0;
        return cleared > 0 ? `密室 ${cleared}/6` : null;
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
        const rec = readJson('dongdong_neonsnake_best_v1');
        const n = maxNestedNum(rec, ['bestScore', 'score']) || pickNum(rec, ['bestScore', 'score']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'memory': {
        const rec = readJson('dongdong_memory_best_v1') as Record<string, unknown> | null;
        const total = pickNum(rec, ['totalClears']) || sumNestedNum(rec?.records, ['clears']);
        return total > 0 ? `通关 ${Math.round(total)} 次` : null;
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
        const rec = readJson('dongdong_racer_best_v1');
        const n = maxNestedNum(rec, ['bestScore', 'score']) || pickNum(rec, ['bestScore', 'score']);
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
      case 'landlord': {
        const n = pickNum(readJson('dongdong_landlord_stats_v1'), ['wins']);
        return n > 0 ? `${Math.round(n)} 胜` : null;
      }
      case 'blackjack': {
        const n = pickNum(readJson('dongdong_blackjack_best_v1'), ['handsWon']);
        return n > 0 ? `${Math.round(n)} 胜` : null;
      }
      case 'csquiz': {
        const n = pickNum(readJson('dongdong_csquiz_best_v1'), ['bestScore']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'monopoly': {
        const n = pickNum(readJson('dongdong_monopoly_best_v1'), ['wins', 'bestNetWorth']);
        return n > 0 ? `纪录 ${Math.round(n)}` : null;
      }
      case 'mahjong': {
        const rec = readJson('dongdong_mahjong_best_v1');
        const total = sumNestedNum(rec, ['clears']) || pickNum(rec, ['clears']);
        return total > 0 ? `通关 ${Math.round(total)} 次` : null;
      }
      case 'minesweeper': {
        const rec = readJson('dongdong_minesweeper_best_v1') as Record<string, unknown> | null;
        if (rec && typeof rec === 'object' && !Array.isArray(rec)) {
          const diffs = ['easy', 'medium', 'hard', 'nightmare'] as const;
          let cleared = 0;
          let bestSec = Infinity;
          for (const d of diffs) {
            const v = rec[d];
            if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
              cleared += 1;
              if (v < bestSec) bestSec = v;
            }
          }
          if (cleared > 0) {
            return `已通 ${cleared}/4 · ${Math.round(bestSec)}s`;
          }
        }
        const n = pickNum(rec, ['wins', 'clears']);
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
  const [masteryFilter, setMasteryFilter] = useState<ArcadeMasteryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [recordRev, setRecordRev] = useState(0);
  const [claimFlash, setClaimFlash] = useState(false);
  const directLaunchRef = useRef(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const availableGames = useMemo(
    () =>
      EDITION.hasStudyFeatures
        ? ARCADE_GAMES
        : ARCADE_GAMES.filter((g) => !STUDY_GAME_IDS.has(g.id)),
    []
  );
  const availableGameIds = useMemo(() => availableGames.map((g) => g.id), [availableGames]);

  useEffect(() => {
    if (!open) {
      setActiveMini(null);
      setClaimFlash(false);
      directLaunchRef.current = false;
      return;
    }
    setCoins(getTownHoneyCoins());
    setRecordRev((v) => v + 1);
    try {
      const pending = sessionStorage.getItem('dongdong_pending_arcade_game');
      if (pending) {
        sessionStorage.removeItem('dongdong_pending_arcade_game');
        if (VALID_MINI_GAMES.has(pending as Exclude<ActiveMiniGame, null>)) {
          directLaunchRef.current = true;
          recordArcadeGameLaunch(pending, availableGameIds);
          setActiveMini(pending as Exclude<ActiveMiniGame, null>);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [open, availableGameIds]);

  useEffect(() => {
    if (!open) return;
    const onMetaUpdated = () => setRecordRev((v) => v + 1);
    const onCoinsChanged = () => setCoins(getTownHoneyCoins());
    window.addEventListener(ARCADE_META_UPDATED_EVENT, onMetaUpdated);
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    return () => {
      window.removeEventListener(ARCADE_META_UPDATED_EVENT, onMetaUpdated);
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
    };
  }, [open]);

  useEffect(() => {
    if (!open || activeMini) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape' && !e.defaultPrevented) {
        if (document.fullscreenElement) {
          return;
        }
        if (document.activeElement === searchInputRef.current) {
          e.preventDefault();
          e.stopPropagation();
          if (searchQuery.length > 0) {
            setSearchQuery('');
          } else {
            searchInputRef.current?.blur();
          }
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
  }, [open, activeMini, onClose, searchQuery]);

  useEffect(() => {
    setActiveArcadeCoinScope(Boolean(open && activeMini));
    return () => {
      setActiveArcadeCoinScope(false);
    };
  }, [open, activeMini]);

  useEffect(() => {
    if (!claimFlash) return;
    const timer = window.setTimeout(() => setClaimFlash(false), 2600);
    return () => window.clearTimeout(timer);
  }, [claimFlash]);

  const metaSummary = useMemo(
    () => getArcadeHubSummary(availableGameIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [availableGameIds, recordRev, open]
  );

  const careerStats = useMemo(
    () => computeArcadeCareerStats(availableGameIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [availableGameIds, recordRev, open]
  );

  const availableGamesById = useMemo(
    () => new Map(availableGames.map((g) => [g.id as string, g])),
    [availableGames]
  );

  const recentGames = useMemo(
    () =>
      careerStats.recentGameIds
        .map((id) => availableGamesById.get(id))
        .filter((g): g is (typeof ARCADE_GAMES)[number] => Boolean(g)),
    [careerStats.recentGameIds, availableGamesById]
  );

  const favoriteGame = useMemo(
    () =>
      careerStats.favoriteGameId
        ? availableGamesById.get(careerStats.favoriteGameId) ?? null
        : null,
    [careerStats.favoriteGameId, availableGamesById]
  );

  const featuredGame = useMemo(() => {
    const id = metaSummary.dailyChallenge.gameId;
    return availableGames.find((g) => g.id === id) ?? availableGames[0] ?? null;
  }, [availableGames, metaSummary.dailyChallenge.gameId]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const categoryAndSearchGames = useMemo(() => {
    return availableGames.filter((g) => {
      if (activeCat !== 'all' && g.category !== activeCat) return false;
      if (!normalizedQuery) return true;
      return (
        g.title.toLowerCase().includes(normalizedQuery) ||
        g.tag.toLowerCase().includes(normalizedQuery) ||
        g.desc.toLowerCase().includes(normalizedQuery) ||
        g.difficulty.toLowerCase().includes(normalizedQuery) ||
        g.id.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [availableGames, activeCat, normalizedQuery]);

  const masteryFilterCounts = useMemo(() => {
    let unplayed = 0;
    let mastered = 0;
    for (const g of categoryAndSearchGames) {
      const count = metaSummary.playedCounts[g.id] ?? 0;
      if (count === 0) unplayed += 1;
      if (getArcadeMasteryTier(count).stars >= 3) mastered += 1;
    }
    return {
      all: categoryAndSearchGames.length,
      unplayed,
      mastered,
    };
  }, [categoryAndSearchGames, metaSummary.playedCounts]);

  const visibleGames = useMemo(() => {
    if (masteryFilter === 'all') return categoryAndSearchGames;
    return categoryAndSearchGames.filter((g) => {
      const playCount = metaSummary.playedCounts[g.id] ?? 0;
      if (masteryFilter === 'unplayed') return playCount === 0;
      return getArcadeMasteryTier(playCount).stars >= 3;
    });
  }, [categoryAndSearchGames, masteryFilter, metaSummary.playedCounts]);

  if (!open) return null;

  const arcadeBonusPct = (() => {
    const friendMult = getActiveFriendPerks().arcadeCoinMult;
    const archMult = loadGameplayLoopState().builtProjects.includes('arcade_neon_arch') ? 1.15 : 1;
    return Math.round((friendMult * archMult - 1) * 100);
  })();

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
    recordArcadeGameLaunch(id, availableGameIds);
    setRecordRev((v) => v + 1);
    if (id === 'dungeon' || id === 'dorm' || id === 'train') {
      onClose();
      onLaunchZone(id);
      return;
    }
    setActiveMini(id);
  };

  const handleClaimDailyChallenge = () => {
    const res = claimDailyArcadeChallenge(availableGameIds);
    if (res.ok) {
      soundEngine.playCoinPickup();
      soundEngine.playMagicSparkle();
      refreshCoins();
      setRecordRev((v) => v + 1);
      setClaimFlash(true);
      window.dispatchEvent(new Event('dongdong:achievement-check'));
    } else {
      soundEngine.playClick();
    }
  };

  const masteryPct =
    careerStats.maxStars > 0
      ? Math.min(100, Math.round((careerStats.totalStars / careerStats.maxStars) * 100))
      : 0;
  const dailyState = metaSummary.dailyChallenge;
  const hasActiveFilters =
    activeCat !== 'all' || masteryFilter !== 'all' || normalizedQuery.length > 0;

  return (
    <>
      {!activeMini && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="福瑞像素游艺厅"
          data-px-theme="arcade"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090814]/88 p-2.5 sm:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              soundEngine.playClick();
              onClose();
            }
          }}
        >
          <div
            ref={modalRef}
            className="px-modal max-h-[94dvh] w-full max-w-4xl"
          >
            {/* Header (single-line, zero subtitle) */}
            <div className="px-modal-head flex-nowrap px-3.5 py-2 sm:px-5 sm:py-2.5 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <PixelUiIcon name="arcade" size={20} />
                <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base [@media(max-height:540px)]:text-sm">
                  福瑞像素游艺厅
                </h2>
                <span className="px-plate hidden shrink-0 text-[10px] tabular-nums sm:inline-flex sm:text-[11px]">
                  {availableGames.length} 款机台
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {arcadeBonusPct > 0 && (
                  <span
                    title="亲友「脆脆鲨」羁绊与「霓虹游艺拱门」正在为全部游艺厅蜜罐币结算提供加成"
                    className="hidden items-center gap-1 border-2 border-amber-400/80 bg-amber-950/85 px-2 py-0.5 text-[10px] font-black tabular-nums text-amber-200 shadow-[inset_0_1px_0_rgba(254,243,199,0.25)] md:inline-flex"
                  >
                    <PixelUiIcon name="sparkle" size={12} />
                    <span>+{arcadeBonusPct}%</span>
                  </span>
                )}
                <span className="px-plate inline-flex items-center gap-1 tabular-nums text-amber-200">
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
                  className="px-btn !px-2.5 !py-1 text-xs"
                >
                  <PixelUiIcon name="hall" size={14} />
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
                    className="px-btn !px-2.5 !py-1 text-xs"
                  >
                    <PixelUiIcon name="gamepad" size={14} />
                    <span className="hidden sm:inline">名片墙</span>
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

            {/* Compact Arcade Career Honor Strip & Daily Featured Challenge */}
            <div
              aria-label="街机生涯荣誉条"
              className="flex shrink-0 flex-col gap-1.5 border-b-2 border-[var(--px-ink)] bg-[#190d33] px-3.5 py-2 sm:px-4 [@media(max-height:540px)]:py-1.5"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center sm:justify-between">
                {/* Left: 街机生涯荣誉条 */}
                <div
                  className="flex min-w-0 flex-1 items-center gap-2.5"
                  title={
                    favoriteGame
                      ? `街机生涯荣誉 · 最常玩：${favoriteGame.title}（${metaSummary.playedCounts[favoriteGame.id] ?? 0} 局）`
                      : '街机生涯荣誉 · 体验更多机台收集星级勋章'
                  }
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#2b1457] shadow-[inset_0_2px_0_rgba(232,121,249,0.28)]">
                    <PixelUiIcon name="trophy" size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs font-black text-purple-100">
                      <span className="shrink-0">街机生涯荣誉</span>
                      <span className="shrink-0 font-mono tabular-nums text-amber-300">
                        {careerStats.totalStars} / {careerStats.maxStars} ★
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 border border-fuchsia-400/65 bg-fuchsia-950/75 px-1.5 py-0 text-[10px] font-black tabular-nums text-fuchsia-200">
                        <PixelUiIcon name="crown" size={11} />
                        <span>三星大师 {careerStats.masteredCount} 款</span>
                      </span>
                    </div>
                    <div className="mt-1 flex flex-nowrap items-center gap-2 overflow-x-auto whitespace-nowrap">
                      <div
                        className="h-2 w-28 shrink-0 overflow-hidden border-2 border-[var(--px-ink)] bg-[#0c061c] sm:w-36"
                        role="progressbar"
                        aria-valuenow={careerStats.totalStars}
                        aria-valuemin={0}
                        aria-valuemax={careerStats.maxStars}
                        aria-label="街机生涯星级进度"
                      >
                        <div
                          className="h-full bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-amber-300 transition-all duration-300"
                          style={{ width: `${masteryPct}%` }}
                        />
                      </div>
                      <span className="shrink-0 font-mono text-[10px] font-bold tabular-nums text-cyan-200/90">
                        {masteryPct}%
                      </span>
                      <span className="shrink-0 text-[10px] font-bold tabular-nums text-purple-200/75">
                        已体验 {careerStats.playedCount}/{availableGames.length} · 累计 {careerStats.totalPlays} 局
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right: Daily Featured Challenge Card */}
                {featuredGame && (
                  <div className="flex max-w-full shrink-0 flex-nowrap items-center justify-between gap-2 border-2 border-amber-400/75 bg-gradient-to-r from-amber-950/70 via-[#2a134d]/90 to-fuchsia-950/75 px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(253,224,71,0.25)]">
                    <div className="flex min-w-0 items-center gap-2">
                      <PixelArcadeCartridgeIcon id={featuredGame.id} size={22} />
                      <div className="min-w-0">
                        <div className="flex flex-nowrap items-center gap-1.5 whitespace-nowrap text-[10px] font-black tracking-wide text-amber-300">
                          <span className="shrink-0 whitespace-nowrap">✦ 今日推荐挑战</span>
                          {!dailyState.played && (
                            <span className="shrink-0 whitespace-nowrap border border-cyan-300/60 bg-cyan-950/80 px-1 py-0 text-[9px] text-cyan-200">
                              进行中
                            </span>
                          )}
                          {dailyState.played && !dailyState.claimed && (
                            <span className="shrink-0 whitespace-nowrap border border-amber-300 bg-amber-500/25 px-1 py-0 text-[9px] text-amber-200">
                              已完成
                            </span>
                          )}
                          {dailyState.claimed && (
                            <span className="shrink-0 whitespace-nowrap border border-emerald-400/70 bg-emerald-950/85 px-1 py-0 text-[9px] tabular-nums text-emerald-200">
                              {claimFlash ? `+${DAILY_ARCADE_CHALLENGE_REWARD} 已入账` : '已达成'}
                            </span>
                          )}
                        </div>
                        <div className="max-w-[200px] truncate whitespace-nowrap text-xs font-black text-white">
                          {featuredGame.title}
                        </div>
                      </div>
                    </div>

                    {!dailyState.played ? (
                      <button
                        type="button"
                        onClick={() => handleCardClick(featuredGame.id)}
                        className="px-btn px-btn-accent shrink-0 whitespace-nowrap !px-2.5 !py-1 text-[11px]"
                      >
                        <PixelUiIcon name="play" size={12} />
                        <span>立即开玩</span>
                      </button>
                    ) : !dailyState.claimed ? (
                      <button
                        type="button"
                        onClick={handleClaimDailyChallenge}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap border-2 border-[#0a0518] bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 px-2.5 py-1 text-[11px] font-black tabular-nums text-[#261304] shadow-[0_0_12px_rgba(251,191,36,0.55),inset_0_2px_0_#fef3c7,0_2px_0_#0a0518] transition hover:brightness-110 active:translate-y-0.5"
                      >
                        <PixelUiIcon name="honey" size={12} />
                        <span>领取 +{DAILY_ARCADE_CHALLENGE_REWARD} 蜜罐币</span>
                      </button>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border-2 border-emerald-400/75 bg-emerald-950/90 px-2.5 py-1 text-[11px] font-black text-emerald-200">
                        <PixelUiIcon name="check" size={12} />
                        <span>今日已领 ✓</span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Quick-Launch Recent Games Row (only shown when recentGameIds.length > 0) */}
              {recentGames.length > 0 && (
                <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto whitespace-nowrap border-t border-purple-400/20 pt-1.5">
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[10px] font-black tracking-wide text-cyan-200/90">
                    <PixelUiIcon name="clock" size={11} />
                    <span>最近游玩</span>
                  </span>
                  {recentGames.map((rg) => {
                    const rgPlays = metaSummary.playedCounts[rg.id] ?? 0;
                    const rgStars = getArcadeMasteryTier(rgPlays).stars;
                    return (
                      <button
                        key={rg.id}
                        type="button"
                        onClick={() => handleCardClick(rg.id)}
                        title={`快速启动：${rg.title}（已玩 ${rgPlays} 次）`}
                        className="inline-flex max-w-[168px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border border-cyan-400/55 bg-[#23124a]/90 px-2 py-0.5 text-[11px] font-bold text-purple-100 shadow-[inset_0_1px_0_rgba(165,243,252,0.2)] transition hover:-translate-y-0.5 hover:border-cyan-300 hover:bg-[#2f1864] hover:text-white active:translate-y-0"
                      >
                        <PixelArcadeCartridgeIcon id={rg.id} size={15} />
                        <span className="truncate">{rg.title}</span>
                        {rgStars > 0 && (
                          <span className="shrink-0 font-mono text-[10px] tabular-nums text-amber-300">
                            {'★'.repeat(rgStars)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Category Filter Pills, Mastery Filter Pills & Compact Search */}
            <div className="flex shrink-0 flex-col gap-1.5 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-1.5 sm:px-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {ARCADE_CATEGORIES.map((cat) => {
                  const isActive = activeCat === cat.id;
                  const count =
                    cat.id === 'all'
                      ? availableGames.length
                      : availableGames.filter((g) => g.category === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      data-active={isActive ? 'true' : undefined}
                      aria-pressed={isActive}
                      onClick={() => {
                        soundEngine.playClick();
                        setActiveCat(cat.id);
                      }}
                      className={`px-btn shrink-0 !px-2 !py-1 text-[11px] ${isActive ? 'px-btn-accent' : ''}`}
                    >
                      <PixelUiIcon name={cat.icon} size={13} />
                      <span>{cat.label}</span>
                      <span className="border border-[var(--px-ink)] bg-black/35 px-1 font-mono text-[10px] tabular-nums opacity-90">
                        {count}
                      </span>
                    </button>
                  );
                })}

                {/* Compact Search Input */}
                <div className="relative ml-auto flex min-w-[150px] flex-1 items-center sm:w-48 sm:flex-none">
                  <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-purple-300/75" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索街机..."
                    aria-label="搜索街机"
                    className="w-full border-2 border-[var(--px-ink)] bg-[#0b0618] py-1 pl-7 pr-6 text-xs font-bold text-white placeholder:text-purple-300/60 focus:border-cyan-300 focus:outline-none"
                  />
                  {searchQuery.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="清空搜索"
                      className="absolute right-1.5 inline-flex h-4 w-4 cursor-pointer items-center justify-center text-purple-300 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Mastery Status Filter Row */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-1.5">
                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-black tracking-wide text-purple-200/80">
                  <PixelUiIcon name="star" size={11} />
                  <span>进度筛选</span>
                </span>
                {ARCADE_MASTERY_FILTERS.map((mf) => {
                  const isActive = masteryFilter === mf.id;
                  const count = masteryFilterCounts[mf.id];
                  return (
                    <button
                      key={mf.id}
                      type="button"
                      data-active={isActive ? 'true' : undefined}
                      aria-pressed={isActive}
                      onClick={() => {
                        soundEngine.playClick();
                        setMasteryFilter(mf.id);
                      }}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1 border-2 px-2 py-0.5 text-[11px] font-black transition ${
                        isActive
                          ? 'border-amber-300 bg-amber-500/25 text-amber-200 shadow-[inset_0_1px_0_rgba(254,243,199,0.3)]'
                          : 'border-[var(--px-ink)] bg-[#140a2b] text-purple-200/85 hover:border-purple-400/70 hover:text-white'
                      }`}
                    >
                      <PixelUiIcon name={mf.icon} size={11} />
                      <span>{mf.label}</span>
                      <span className="border border-[var(--px-ink)] bg-black/40 px-1 font-mono text-[10px] tabular-nums opacity-90">
                        {count}
                      </span>
                    </button>
                  );
                })}

                <div className="ml-auto flex items-center gap-2 text-[10px] font-bold text-purple-200/75">
                  <span className="font-mono tabular-nums">
                    显示 {visibleGames.length} / {availableGames.length} 款
                  </span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setActiveCat('all');
                        setMasteryFilter('all');
                        setSearchQuery('');
                      }}
                      className="cursor-pointer border border-purple-400/50 bg-[#23124a] px-1.5 py-0.5 text-[10px] font-black text-cyan-200 transition hover:border-cyan-300 hover:text-white"
                    >
                      重置
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Arcade Cabinet Grid */}
            <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-4">
              {visibleGames.length === 0 ? (
                <div className="px-card flex flex-col items-center justify-center gap-2.5 py-10 text-center">
                  <PixelUiIcon name="arcade" size={28} />
                  <div className="text-sm font-black text-purple-100">
                    未找到匹配的像素机台
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setActiveCat('all');
                      setMasteryFilter('all');
                      setSearchQuery('');
                    }}
                    className="px-btn px-btn-accent text-xs"
                  >
                    重置筛选条件
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleGames.map((g) => {
                    const isFeatured = dailyState.gameId === g.id;
                    const playCount = metaSummary.playedCounts[g.id] ?? 0;
                    const mastery = getArcadeMasteryTier(playCount);
                    const best = readArcadeBestChip(g.id);

                    return (
                      <button
                        key={g.id}
                        type="button"
                        title={`${g.title} · ${g.difficulty} — ${g.desc}`}
                        onClick={() => handleCardClick(g.id)}
                        className={`px-card group flex flex-col justify-between bg-gradient-to-br p-3 text-left transition duration-150 hover:-translate-y-0.5 hover:brightness-110 ${g.gradient} ${
                          isFeatured
                            ? '!border-amber-300 shadow-[inset_0_0_0_1px_rgba(253,224,71,0.45),2px_2px_0_0_rgba(10,6,4,0.3)]'
                            : g.border
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-2">
                              <PixelArcadeCartridgeIcon id={g.id} size={26} />
                              <h3 className="truncate text-sm font-black text-white group-hover:text-cyan-200 sm:text-[15px]">
                                {g.title}
                              </h3>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {isFeatured && (
                                <span className="inline-flex items-center gap-0.5 border border-amber-300 bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                                  ✦ 今日挑战
                                </span>
                              )}
                              <span className="px-plate !py-0.5 text-[11px]">
                                {g.tag}
                              </span>
                            </div>
                          </div>
                          <p className="mt-1.5 line-clamp-1 text-xs text-[var(--px-fg)]/85">
                            {renderPixelCopy(g.desc)}
                          </p>
                        </div>
                        <div
                          data-record-rev={recordRev}
                          className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/15 pt-2 text-xs font-black text-amber-300"
                        >
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1">
                              <PixelUiIcon name="play" size={12} />
                              开玩
                            </span>
                            <span
                              title={`${mastery.label}${playCount > 0 ? ` · 已玩 ${playCount} 次` : ''}`}
                              className="inline-flex items-center font-mono text-[11px] tracking-tight"
                            >
                              {mastery.stars > 0 && (
                                <span className="text-amber-300">
                                  {'★'.repeat(mastery.stars)}
                                </span>
                              )}
                              {mastery.stars < 3 && (
                                <span className="text-white/25">
                                  {'☆'.repeat(3 - mastery.stars)}
                                </span>
                              )}
                            </span>
                          </div>
                          {best ? (
                            <span className="inline-flex items-center gap-1 border border-amber-300/60 bg-amber-950/75 px-1.5 py-0.5 font-mono text-xs font-black tabular-nums text-amber-200">
                              <PixelUiIcon name="trophy" size={11} />
                              <span>{best}</span>
                            </span>
                          ) : (
                            <span className="transition-transform group-hover:translate-x-1">→</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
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
