import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { PixelArcadeCartridgeIcon, type PixelArcadeIconId } from './PixelArcadeIcons';
import type { CharacterConfig } from '../lib/character';
import {
  getArcadeCoinMultiplier,
  getTownHoneyCoins,
  setActiveArcadeCoinScope,
} from '../lib/townEconomy';
import {
  ARCADE_META_STORAGE_KEY,
  ARCADE_META_UPDATED_EVENT,
  DAILY_ARCADE_CHALLENGE_REWARD,
  claimDailyArcadeChallenge,
  computeArcadeCareerStats,
  getArcadeHubSummary,
  getArcadeMasteryTier,
  getCanonicalArcadeRosterIds,
  recordArcadeGameLaunch,
} from '../lib/arcadeMeta';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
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
      className="safe-modal-pad fixed inset-0 z-[60] flex items-center justify-center bg-[#090814]/90"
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
    title: `${EDITION.isPureGame ? '福瑞计科' : '东东计科'}·刷题像素擂台`,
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
  if (typeof window === 'undefined') return null;
  try {
    const storage = window.localStorage;
    if (!storage) return null;
    const readJson = (key: string): unknown => {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    };
    const pickNum = (val: unknown, keys: string[]): number => {
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        const rec = val as Record<string, unknown>;
        for (const k of keys) {
          if (!Object.prototype.hasOwnProperty.call(rec, k)) continue;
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
        const rec = readJson('dongdong_dungeon_clear_records_v1');
        return Array.isArray(rec) && rec.length > 0 ? `通关 ${rec.length} 次` : null;
      }
      case 'dorm': {
        const rec = readJson('dongdong_lying_flat_v1');
        const wins = pickNum(rec, ['wins', 'totalWins']);
        const bestWave = pickNum(rec, ['bestWave']);
        return wins > 0 ? `最高 ${wins} 胜` : bestWave > 0 ? `最高第 ${bestWave} 波` : null;
      }
      case 'train': {
        const rec = readJson('dongdong_anomaly_train_v1') as Record<string, unknown> | null;
        const endings = Array.isArray(rec?.unlockedEndings) ? rec.unlockedEndings.length : 0;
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
      case 'gaokao': {
        const rec = readJson('dongdong_gaokao_academy_v1') as Record<string, unknown> | null;
        if (rec && typeof rec === 'object' && !Array.isArray(rec)) {
          const mastered = Array.isArray(rec.masteredQuestionIds)
            ? rec.masteredQuestionIds.length
            : 0;
          const readCh = Array.isArray(rec.readChapterIds) ? rec.readChapterIds.length : 0;
          if (mastered > 0) return `已掌握 ${mastered} 题`;
          if (readCh > 0) return `已读 ${readCh} 讲`;
        }
        return null;
      }
      case 'demidovich': {
        const rec = readJson('dongdong_demidovich_progress_v1') as Record<string, unknown> | null;
        if (rec && typeof rec === 'object' && !Array.isArray(rec)) {
          const records = rec.records;
          if (records && typeof records === 'object' && !Array.isArray(records)) {
            let passed = 0;
            for (const entry of Object.values(records as Record<string, unknown>)) {
              if (
                entry &&
                typeof entry === 'object' &&
                (entry as { passed?: unknown }).passed === true
              ) {
                passed += 1;
              }
            }
            if (passed > 0) return `已通 ${passed}/60`;
          }
        }
        return null;
      }
      case 'leetcode100': {
        const rec = readJson('dongdong_lc100_save_v1') as Record<string, unknown> | null;
        const solved = Array.isArray(rec?.solvedIds) ? rec.solvedIds.length : 0;
        return solved > 0 ? `已 AC ${solved}/100` : null;
      }
      case 'csquiz': {
        const n = pickNum(readJson('dongdong_csquiz_best_v1'), ['bestScore']);
        return n > 0 ? `最高 ${Math.round(n)}` : null;
      }
      case 'monopoly': {
        const rec = readJson('dongdong_monopoly_best_v1');
        const wins = pickNum(rec, ['wins']);
        const worth = pickNum(rec, ['bestNetWorth']);
        return wins > 0 ? `${Math.round(wins)} 胜` : worth > 0 ? `最高 ${Math.round(worth)}` : null;
      }
      case 'liarsBar': {
        const rec = readJson('dongdong_liars_bar_stats_v1');
        const wins = pickNum(rec, ['wins']);
        const bestProfit = pickNum(rec, ['bestProfit']);
        return wins > 0 ? `${Math.round(wins)} 胜` : bestProfit > 0 ? `最高 +${Math.round(bestProfit)}` : null;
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

const ARCADE_WALLET_STORAGE_KEYS = new Set<string>([
  'dongdong_lying_flat_v1',
  'dongdong_town_meta_v1',
  'dongdong_town_honey_coins_v1',
  'furry_town_active_slot_v1',
]);

const ARCADE_RECORD_STORAGE_KEYS = new Set<string>([
  ARCADE_META_STORAGE_KEY,
  'furry_town_active_slot_v1',
  'dongdong_dungeon_clear_records_v1',
  'dongdong_lying_flat_v1',
  'dongdong_anomaly_train_v1',
  'dongdong_skyrunner3d_best_v1',
  'dongdong_rhythm_best_v1',
  'dongdong_breakout_best_v1',
  'dongdong_pinball_best',
  'dongdong_cipher_vault_v1',
  'dongdong_spooky_pacman_best_v1',
  'dongdong_furry2048_best_v1',
  'dongdong_neonsnake_best_v1',
  'dongdong_memory_best_v1',
  'dongdong_galaga_best_v1',
  'dongdong_tetris_best_v1',
  'dongdong_archery_best_v1',
  'dongdong_whack_best_v1',
  'dongdong_racer_best_v1',
  'dongdong_bubble_best_v1',
  'dongdong_gomoku_stats_v1',
  'dongdong_landlord_stats_v1',
  'dongdong_blackjack_best_v1',
  'dongdong_gaokao_academy_v1',
  'dongdong_demidovich_progress_v1',
  'dongdong_lc100_save_v1',
  'dongdong_csquiz_best_v1',
  'dongdong_monopoly_best_v1',
  'dongdong_liars_bar_stats_v1',
  'dongdong_mahjong_best_v1',
  'dongdong_minesweeper_best_v1',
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
  const [masteryFilter, setMasteryFilter] = useState<ArcadeMasteryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [recordRev, setRecordRev] = useState(0);
  const [claimFlash, setClaimFlash] = useState<number | null>(null);
  const [canScrollToolbarLeft, setCanScrollToolbarLeft] = useState(false);
  const [canScrollToolbarRight, setCanScrollToolbarRight] = useState(false);
  const [canScrollRecentLeft, setCanScrollRecentLeft] = useState(false);
  const [canScrollRecentRight, setCanScrollRecentRight] = useState(false);
  const directLaunchRef = useRef(false);
  const backdropDownRef = useRef(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const recentStripRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const activeMiniRef = useRef<ActiveMiniGame>(activeMini);
  activeMiniRef.current = activeMini;
  const searchQueryRef = useRef(searchQuery);
  searchQueryRef.current = searchQuery;

  const availableGameIds = useMemo(
    () => getCanonicalArcadeRosterIds(!EDITION.hasStudyFeatures),
    []
  );
  const availableGames = useMemo(() => {
    const allowed = new Set(availableGameIds);
    return ARCADE_GAMES.filter((g) => allowed.has(g.id));
  }, [availableGameIds]);

  useEffect(() => {
    backdropDownRef.current = false;
    if (!open) {
      setActiveMini(null);
      setClaimFlash(null);
      directLaunchRef.current = false;
      return;
    }
    setCoins(getTownHoneyCoins());
    setRecordRev((v) => v + 1);
    try {
      const pending = sessionStorage.getItem('dongdong_pending_arcade_game');
      if (pending) {
        sessionStorage.removeItem('dongdong_pending_arcade_game');
        if (
          VALID_MINI_GAMES.has(pending as Exclude<ActiveMiniGame, null>) &&
          (EDITION.hasStudyFeatures || !STUDY_GAME_IDS.has(pending))
        ) {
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
    const onMetaUpdated = () => {
      if (activeMiniRef.current !== null) return;
      setRecordRev((v) => v + 1);
    };
    const onCoinsChanged = () => {
      if (activeMiniRef.current !== null) return;
      setCoins(getTownHoneyCoins());
    };
    const onStorage = (ev: StorageEvent) => {
      if (activeMiniRef.current !== null) return;
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (ev.key === null || ARCADE_WALLET_STORAGE_KEYS.has(ev.key)) {
        setCoins(getTownHoneyCoins());
      }
      if (ev.key === null || ARCADE_RECORD_STORAGE_KEYS.has(ev.key)) {
        setRecordRev((v) => v + 1);
      }
    };
    window.addEventListener(ARCADE_META_UPDATED_EVENT, onMetaUpdated);
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ARCADE_META_UPDATED_EVENT, onMetaUpdated);
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener('storage', onStorage);
    };
  }, [open]);

  useEffect(() => {
    const onSaveSlotChanged = () => {
      setActiveMini(null);
      setClaimFlash(null);
      setActiveCat('all');
      setMasteryFilter('all');
      setSearchQuery('');
      directLaunchRef.current = false;
      setCoins(getTownHoneyCoins());
      setRecordRev((v) => v + 1);
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, []);

  useEffect(() => {
    if (!open || activeMini) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (document.activeElement === searchInputRef.current) {
          e.preventDefault();
          e.stopPropagation();
          if (searchQueryRef.current.length > 0) {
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
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, activeMini]);

  useEffect(() => {
    setActiveArcadeCoinScope(Boolean(open && activeMini));
    return () => {
      setActiveArcadeCoinScope(false);
    };
  }, [open, activeMini]);

  useEffect(() => {
    if (claimFlash === null) return;
    const timer = window.setTimeout(() => setClaimFlash(null), 2600);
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

  useEffect(() => {
    if (!open || activeMini) return;
    const el = toolbarRef.current;
    if (!el) return;
    const updateScrollCues = () => {
      const left = el.scrollLeft > 2;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setCanScrollToolbarLeft((prev) => (prev === left ? prev : left));
      setCanScrollToolbarRight((prev) => (prev === right ? prev : right));
    };
    updateScrollCues();
    const rafId = window.requestAnimationFrame(updateScrollCues);
    el.addEventListener('scroll', updateScrollCues, { passive: true });
    window.addEventListener('resize', updateScrollCues);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollCues) : null;
    ro?.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', updateScrollCues);
      window.removeEventListener('resize', updateScrollCues);
      ro?.disconnect();
    };
  }, [open, activeMini, activeCat, masteryFilter, searchQuery]);

  useEffect(() => {
    if (!open || activeMini || recentGames.length === 0) {
      setCanScrollRecentLeft(false);
      setCanScrollRecentRight(false);
      return;
    }
    const el = recentStripRef.current;
    if (!el) return;
    const updateScrollCues = () => {
      const left = el.scrollLeft > 2;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setCanScrollRecentLeft((prev) => (prev === left ? prev : left));
      setCanScrollRecentRight((prev) => (prev === right ? prev : right));
    };
    updateScrollCues();
    const rafId = window.requestAnimationFrame(updateScrollCues);
    el.addEventListener('scroll', updateScrollCues, { passive: true });
    window.addEventListener('resize', updateScrollCues);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollCues) : null;
    ro?.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', updateScrollCues);
      window.removeEventListener('resize', updateScrollCues);
      ro?.disconnect();
    };
  }, [open, activeMini, recentGames.length]);

  const handleCloseMini = useCallback(() => {
    setActiveMini(null);
    setCoins(getTownHoneyCoins());
    setRecordRev((v) => v + 1);
    window.dispatchEvent(new Event('dongdong:achievement-check'));
    if (directLaunchRef.current) {
      directLaunchRef.current = false;
      onCloseRef.current();
    }
  }, []);

  if (!open) return null;

  const arcadeBonusPct = Math.round((getArcadeCoinMultiplier() - 1) * 100);

  const refreshCoins = () => setCoins(getTownHoneyCoins());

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
      setClaimFlash(res.reward);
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

  const categoryAccentBar = (cat: string): string => {
    if (cat === 'puzzle') return 'border-l-[#1e6b52]';
    if (cat === 'board') return 'border-l-[#9a6518]';
    if (cat === 'action') return 'border-l-[#2f5d7c]';
    if (cat === 'music_race') return 'border-l-[#7c3f58]';
    return 'border-l-[#8c4a1d]';
  };

  return (
    <>
      {!activeMini && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="福瑞像素游艺厅"
          data-px-theme="cabin"
          className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#18120c]/75"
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
          <div
            ref={modalRef}
            className="px-modal max-h-[94dvh] w-full max-w-5xl !bg-[#f8f3e8] !text-[#1f1b16]"
          >
            {/* Handcrafted Oak Header */}
            <div className="px-modal-head flex-nowrap gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-5 sm:py-2 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-1.5">
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                <PixelUiIcon name="arcade" size={18} />
                <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base [@media(max-height:540px)]:text-sm">
                  福瑞像素游艺厅
                </h2>
                <span className="hidden shrink-0 text-[11px] font-bold text-[#f6e6c4]/85 tabular-nums sm:inline">
                  · {availableGames.length} 款机台
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {arcadeBonusPct > 0 && (
                  <span
                    title="亲友「脆脆鲨」羁绊、「霓虹游艺拱门」与今日运势签正在为全部游艺厅蜜罐币结算提供加成"
                    className="hidden items-center gap-1 text-[11px] font-bold tabular-nums text-[#fde6a8] md:inline-flex"
                  >
                    结算 +{arcadeBonusPct}%
                  </span>
                )}
                <span className="px-plate hidden sm:inline-flex items-center gap-1 tabular-nums">
                  <PixelUiIcon name="honey" size={13} />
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
                  aria-label="实体游艺厅"
                  className="px-btn !px-2.5 !py-1 text-xs"
                >
                  <PixelUiIcon name="hall" size={13} />
                  <span className="hidden sm:inline">实体游艺厅</span>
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
                    <PixelUiIcon name="gamepad" size={13} />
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

            {/* Warm Editorial Interior */}
            <div className="editorial-surface min-h-0 flex-1 flex flex-col overflow-hidden bg-[#f8f3e8] text-[#1f1b16]">
              {/* Clean Single-Row Career & Daily Featured Summary */}
              <div
                aria-label="街机生涯荣誉条"
                className="shrink-0 flex flex-col gap-2 border-b border-[#dfd6c5] bg-[#f1eadc] px-4 py-2.5 [@media(max-height:540px)]:hidden"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  {/* Left: Career Progress */}
                  <div
                    className="flex min-w-0 items-center gap-3 text-xs"
                    title={
                      favoriteGame
                        ? `最常玩：${favoriteGame.title}（${metaSummary.playedCounts[favoriteGame.id] ?? 0} 局）`
                        : '体验更多机台收集星级勋章'
                    }
                  >
                    <span className="font-semibold text-[#1f1b16] shrink-0">生涯星级</span>
                    <div
                      className="h-1.5 w-24 sm:w-32 shrink-0 bg-[#dfd6c5] overflow-hidden"
                      role="progressbar"
                      aria-valuenow={careerStats.totalStars}
                      aria-valuemin={0}
                      aria-valuemax={careerStats.maxStars}
                      aria-label="街机生涯星级进度"
                    >
                      <div
                        className="h-full bg-[#8c5a14] transition-all duration-300"
                        style={{ width: `${masteryPct}%` }}
                      />
                    </div>
                    <span className="font-semibold tabular-nums text-[#8c5a14] shrink-0">
                      {careerStats.totalStars}/{careerStats.maxStars} ★
                    </span>
                    <span className="hidden md:inline text-[#6b6052] tabular-nums truncate">
                      已玩 {careerStats.playedCount}/{availableGames.length} 款 · 三星 {careerStats.masteredCount} · 共 {careerStats.totalPlays} 局
                    </span>
                  </div>

                  {/* Right: Calm Daily Recommendation */}
                  {featuredGame && (
                    <div className="flex shrink-0 items-center justify-between sm:justify-end gap-2.5 border border-[#d8cebc] bg-[#fffdf8] px-3 py-1.5 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <PixelArcadeCartridgeIcon id={featuredGame.id} size={18} className="shrink-0" />
                        <div className="flex min-w-0 flex-col sm:flex-row sm:items-center sm:gap-2">
                          <span className="text-[10px] leading-tight text-[#786c5c] shrink-0 sm:text-[11px] sm:leading-normal">
                            今日推荐
                          </span>
                          <span className="font-semibold leading-snug text-[#1f1b16] sm:truncate sm:max-w-[180px]">
                            {featuredGame.title}
                          </span>
                        </div>
                      </div>

                      {!dailyState.played ? (
                        <button
                          type="button"
                          onClick={() => handleCardClick(featuredGame.id)}
                          className="shrink-0 bg-[#1e6b52] hover:bg-[#175440] text-[#faf6ee] px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          去玩一局
                        </button>
                      ) : !dailyState.claimed ? (
                        <button
                          type="button"
                          onClick={handleClaimDailyChallenge}
                          className="shrink-0 inline-flex items-center gap-1 bg-[#8c5a14] hover:bg-[#70470e] text-[#faf6ee] px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors cursor-pointer"
                        >
                          <PixelUiIcon name="honey" size={11} />
                          <span>领 +{DAILY_ARCADE_CHALLENGE_REWARD}</span>
                        </button>
                      ) : (
                        <span className="shrink-0 text-[11px] font-semibold text-[#1e6b52] tabular-nums">
                          {claimFlash !== null ? `+${claimFlash} 已入账` : '今日已领'}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Recent Games Inline Links (Only when populated) */}
                {recentGames.length > 0 && (
                  <div className="relative border-t border-[#e3dac9] pt-1.5">
                    {canScrollRecentLeft && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1.5 bottom-0 left-0 z-10 w-6 bg-gradient-to-r from-[#f1eadc] via-[#f1eadc]/85 to-transparent"
                      />
                    )}
                    {canScrollRecentRight && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1.5 right-0 bottom-0 z-10 w-8 bg-gradient-to-l from-[#f1eadc] via-[#f1eadc]/90 to-transparent"
                      />
                    )}
                    <div
                      ref={recentStripRef}
                      className="no-scrollbar touch-pan-x-smooth flex flex-nowrap items-center gap-2 overflow-x-auto pr-6 text-xs"
                    >
                      <span className="shrink-0 text-[11px] text-[#786c5c]">最近游玩</span>
                      {recentGames.map((rg) => {
                        const rgPlays = metaSummary.playedCounts[rg.id] ?? 0;
                        const rgStars = getArcadeMasteryTier(rgPlays).stars;
                        return (
                          <button
                            key={rg.id}
                            type="button"
                            onClick={() => handleCardClick(rg.id)}
                            title={`快速启动：${rg.title}（已玩 ${rgPlays} 次）`}
                            className="inline-flex max-w-[170px] shrink-0 items-center gap-1.5 border border-[#dfd6c5] bg-[#fffdf8] hover:border-[#1e6b52] px-2 py-0.5 text-[11px] font-medium text-[#2a251f] transition-colors cursor-pointer"
                          >
                            <PixelArcadeCartridgeIcon id={rg.id} size={14} />
                            <span className="truncate">{rg.title}</span>
                            {rgStars > 0 && (
                              <span className="shrink-0 text-[10px] text-[#8c5a14]">
                                {'★'.repeat(rgStars)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Unified Single-Row Category + Mastery + Search Toolbar */}
              <div className="relative shrink-0 border-b border-[#dfd6c5] bg-[#f8f3e8]">
                {canScrollToolbarLeft && (
                  <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center bg-gradient-to-r from-[#f8f3e8] via-[#f8f3e8]/90 to-transparent pr-3 pl-0.5">
                    <button
                      type="button"
                      aria-label="向左滚动工具栏"
                      onClick={() => {
                        toolbarRef.current?.scrollBy({ left: -160, behavior: 'smooth' });
                      }}
                      className="pointer-events-auto inline-flex h-6 w-5 cursor-pointer items-center justify-center border border-[#d8cebc] bg-[#fffdf8] text-sm leading-none font-bold text-[#3b2f22] shadow-xs hover:border-[#1e6b52] hover:text-[#175440]"
                    >
                      ‹
                    </button>
                  </div>
                )}
                {canScrollToolbarRight && (
                  <div className="pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center bg-gradient-to-l from-[#f8f3e8] via-[#f8f3e8]/90 to-transparent pr-0.5 pl-3">
                    <button
                      type="button"
                      aria-label="向右滚动工具栏"
                      onClick={() => {
                        toolbarRef.current?.scrollBy({ left: 160, behavior: 'smooth' });
                      }}
                      className="pointer-events-auto inline-flex h-6 w-5 cursor-pointer items-center justify-center border border-[#d8cebc] bg-[#fffdf8] text-sm leading-none font-bold text-[#3b2f22] shadow-xs hover:border-[#1e6b52] hover:text-[#175440]"
                    >
                      ›
                    </button>
                  </div>
                )}
              <div
                ref={toolbarRef}
                className="no-scrollbar flex flex-col gap-1.5 px-2.5 py-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2 sm:px-4 [@media(max-height:540px)]:px-2.5 [@media(max-height:540px)]:py-1"
              >
                <div className="flex flex-wrap items-center gap-1">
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
                        className={`shrink-0 inline-flex items-baseline gap-1 px-1.5 py-0.5 text-[11px] sm:px-2.5 sm:py-1 sm:text-xs transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#e6f2ec] text-[#175440] font-semibold'
                            : 'text-[#5c5346] hover:bg-[#efe8da] hover:text-[#1f1b16] font-medium'
                        }`}
                      >
                        <span>{cat.label}</span>
                        <span className="text-[11px] tabular-nums opacity-75">{count}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex w-full flex-wrap items-center gap-1.5 sm:ml-auto sm:w-auto sm:gap-2">
                  {/* Quiet Mastery Filter */}
                  <div className="inline-flex shrink-0 items-center border border-[#d8cebc] bg-[#fffdf8] text-[11px]">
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
                          className={`px-1.5 py-0.5 sm:px-2 sm:py-1 transition-colors cursor-pointer tabular-nums ${
                            isActive
                              ? 'bg-[#1e6b52] text-[#faf6ee] font-semibold'
                              : 'text-[#5c5346] hover:bg-[#f1eadc] font-medium'
                          }`}
                        >
                          {mf.label} {count}
                        </button>
                      );
                    })}
                  </div>

                  {/* Clean Search Box */}
                  <div className="relative flex min-w-[100px] flex-1 sm:w-44 sm:flex-none items-center">
                    <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[#8a7f6f]" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="搜索机台..."
                      aria-label="搜索街机"
                      className="w-full border border-[#d8cebc] bg-[#fffdf8] py-1 pl-7 pr-6 text-xs text-[#1f1b16] placeholder:text-[#9b907f] focus:border-[#1e6b52] focus:outline-none"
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
                        className="absolute right-1.5 inline-flex h-4 w-4 cursor-pointer items-center justify-center text-[#786c5c] hover:text-[#1f1b16]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setActiveCat('all');
                        setMasteryFilter('all');
                        setSearchQuery('');
                      }}
                      className="shrink-0 text-xs font-medium text-[#1e6b52] hover:underline cursor-pointer"
                    >
                      重置
                    </button>
                  )}
                </div>
              </div>
              </div>

              {/* Clean Handcrafted Cartridge Grid (ZERO Rainbow Gradients) */}
              <div className="min-h-0 flex-1 overflow-y-auto p-4 [@media(max-height:540px)]:p-2.5">
                {visibleGames.length === 0 ? (
                  <div className="mx-auto max-w-md border border-[#dfd6c5] bg-[#fffdf8] py-10 px-6 text-center space-y-3">
                    <div className="text-sm font-semibold text-[#1f1b16]">未找到匹配的机台</div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setActiveCat('all');
                        setMasteryFilter('all');
                        setSearchQuery('');
                      }}
                      className="bg-[#1e6b52] hover:bg-[#175440] text-[#faf6ee] px-4 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      重置筛选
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
                          className={`group flex flex-col justify-between border border-l-[3px] p-3 text-left transition-colors cursor-pointer ${categoryAccentBar(
                            g.category,
                          )} ${
                            isFeatured
                              ? 'border-[#b88635] bg-[#fdf7ea] hover:bg-[#faf0db]'
                              : 'border-[#dfd6c5] bg-[#fffdf8] hover:border-[#b5a78f] hover:bg-[#fcf8ef]'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <PixelArcadeCartridgeIcon id={g.id} size={24} className="shrink-0" />
                                <h3 className="line-clamp-2 text-[13.5px] leading-snug font-bold text-[#1f1b16] group-hover:text-[#1e6b52] transition-colors">
                                  {g.title}
                                </h3>
                              </div>
                              <span className="shrink-0 pt-0.5 text-[11px] font-medium text-[#786c5c]">
                                {isFeatured ? '今日推荐' : g.tag}
                              </span>
                            </div>
                            <p className="mt-1.5 line-clamp-1 text-xs text-[#5c5346] leading-relaxed">
                              {renderPixelCopy(g.desc)}
                            </p>
                          </div>

                          <div
                            data-record-rev={recordRev}
                            className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#ebe3d5] pt-2 text-xs"
                          >
                            <span
                              title={`${mastery.label}${playCount > 0 ? ` · 已玩 ${playCount} 次` : ''}`}
                              className="inline-flex items-center font-mono text-[11px] tracking-tight"
                            >
                              {mastery.stars > 0 && (
                                <span className="text-[#8c5a14]">
                                  {'★'.repeat(mastery.stars)}
                                </span>
                              )}
                              {mastery.stars < 3 && (
                                <span className="text-[#cfc4b0]">
                                  {'☆'.repeat(3 - mastery.stars)}
                                </span>
                              )}
                            </span>

                            {best ? (
                              <span className="text-[11px] font-semibold tabular-nums text-[#8c5a14]">
                                {best}
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-[#1e6b52] group-hover:translate-x-0.5 transition-transform">
                                进入 →
                              </span>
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
