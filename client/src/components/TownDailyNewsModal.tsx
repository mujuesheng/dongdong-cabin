import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Calendar,
  Check,
  Compass,
  Dice5,
  FileText,
  Gamepad2,
  GraduationCap,
  Newspaper,
  Play,
  RotateCcw,
  ScrollText,
  Sparkles,
  Timer,
  Trophy,
  X,
} from 'lucide-react';
import { soundEngine } from '../lib/sound';
import {
  getAchievementSummary,
  type AchievementSummary,
} from '../lib/townAchievements';
import {
  FISH_SPECIES,
  GACHA_ITEMS,
  STAR_CONSTELLATIONS,
  getTownHoneyCoins,
  loadTownMeta,
} from '../lib/townEconomy';
import {
  computePassportProfile,
  type PassportProfile,
} from '../lib/townPassport';
import {
  loadDailyQuestBoard,
  type DailyQuestBoardState,
} from '../lib/townQuests';

// ---------------------------------------------------------------------------
// 1. Public Props & Types
// ---------------------------------------------------------------------------

export type TownNewsJumpZone =
  | 'pond'
  | 'farm'
  | 'yard'
  | 'station'
  | 'hotspring'
  | 'market'
  | 'living'
  | 'loft'
  | 'sunroom'
  | 'dungeon'
  | 'dorm';

export interface TownDailyNewsModalProps {
  open: boolean;
  onClose: () => void;
  stats?: { noteCount: number; resourceCount: number; gameCount?: number };
  onOpenArcade?: () => void;
  onOpenQuests?: () => void;
  onOpenFortune?: () => void;
  onOpenCSQuiz?: () => void;
  onOpenPomodoro?: () => void;
  onOpenTrophyHall?: () => void;
  onJumpZone?: (zone: TownNewsJumpZone) => void;
}

interface FeaturedArcadeGame {
  readonly id: string;
  readonly emoji: string;
  readonly title: string;
  readonly genre: string;
  readonly difficulty: string;
  readonly desc: string;
  readonly tip: string;
  readonly accentBg: string;
  readonly accentBorder: string;
  readonly accentText: string;
  readonly directZone?: 'dungeon' | 'dorm';
  readonly isCSQuiz?: boolean;
}

interface DailyCSReviewTip {
  readonly id: string;
  readonly subject: string;
  readonly emoji: string;
  readonly headline: string;
  readonly summary: string;
  readonly formula: string;
  readonly pitfall: string;
  readonly badgeBg: string;
  readonly badgeText: string;
  readonly badgeBorder: string;
}

interface TownSecretEntry {
  readonly id: string;
  readonly emoji: string;
  readonly title: string;
  readonly tag: string;
  readonly body: string;
  readonly hint: string;
  readonly jumpZone?: TownNewsJumpZone;
  readonly jumpLabel?: string;
}

interface LiveFortuneSnapshot {
  checkedInToday: boolean;
  spunWheelToday: boolean;
  streakDays: number;
  todayLotTitle: string | null;
  todayLotTierLabel: string | null;
}

interface LiveNewspaperSnapshot {
  todayKey: string;
  honeyCoins: number;
  questBoard: DailyQuestBoardState;
  achSummary: AchievementSummary;
  passport: PassportProfile;
  npcGiftClaimedToday: boolean;
  sunroomTeaClaimedToday: boolean;
  fortune: LiveFortuneSnapshot;
  fishSpeciesUnlocked: number;
  gachaUniqueUnlocked: number;
  starsDiscovered: number;
}

// ---------------------------------------------------------------------------
// 2. Date Helpers, Deterministic Hash & Issue Number
// ---------------------------------------------------------------------------

const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;
const DAILY_FORTUNE_STORAGE_KEY = 'dongdong_daily_fortune_v1';
const DAILY_NPC_GIFT_STORAGE_KEY = 'dongdong_npc_gift_v1';
const SUNROOM_TEA_STORAGE_KEY = 'dongdong_sunroom_tea_v1';

function getLocalTodayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatChineseDateWithWeekday(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const weekday = WEEKDAY_ZH[now.getDay()] ?? '';
  return `${y}年${m}月${d}日 · ${weekday}`;
}

/**
 * Computes a monotonically increasing newspaper issue number from a stable
 * founding date of Dongdong Town (2024-09-01).
 */
function computeIssueNumber(now: Date = new Date()): number {
  const foundingUtc = Date.UTC(2024, 8, 1);
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((todayUtc - foundingUtc) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

/**
 * Deterministic 32-bit FNV-1a hash from any string seed.
 */
function hashString(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function getTimeOfDayWeatherTip(now: Date = new Date()): {
  emoji: string;
  period: string;
  weather: string;
  suggestion: string;
  zone: TownNewsJumpZone;
  zoneLabel: string;
} {
  const hour = now.getHours();
  if (hour >= 5 && hour < 11) {
    return {
      emoji: '🌤️',
      period: '晨露微风',
      weather: '小镇晴朗 · 麦穗带露',
      suggestion: '趁着清晨好时光去像素农场浇水收菜，或找神龛抽今日第一签！',
      zone: 'farm',
      zoneLabel: '去像素农场',
    };
  }
  if (hour >= 11 && hour < 17) {
    return {
      emoji: '☀️',
      period: '暖阳午后',
      weather: '玻璃花房阳光满分',
      suggestion: '适合在阳光花房品一杯抹茶下午茶 (+8🍯)，顺手刷两轮计科真题。',
      zone: 'sunroom',
      zoneLabel: '去阳光花房',
    };
  }
  if (hour >= 17 && hour < 20) {
    return {
      emoji: '🌇',
      period: '橘光黄昏',
      weather: '湖面晚霞 · 晚风温柔',
      suggestion: '黄昏湖畔最出片！去绒溪鱼塘甩竿钓锦鲤，或用像素相机定格晚霞。',
      zone: 'pond',
      zoneLabel: '去绒溪鱼塘',
    };
  }
  return {
    emoji: '🌌',
    period: '星河夜色',
    weather: '夜市灯明 · 宜放烟花',
    suggestion: '切到星空夜晚轻点庭院夜空燃放像素烟花，或去樱花温泉泡汤观星！',
    zone: 'hotspring',
    zoneLabel: '去樱花温泉',
  };
}

// ---------------------------------------------------------------------------
// 3. Curated 25 Built-In Arcade Games Catalog
// ---------------------------------------------------------------------------

const FEATURED_ARCADE_GAMES: readonly FeaturedArcadeGame[] = [
  {
    id: 'dungeon',
    emoji: '🐾',
    title: '福瑞的地牢冒险',
    genre: '大型肉鸽',
    difficulty: '1-1 → 3-5 生态闯关',
    desc: '5 大职业（含学生）、24 生态地图、504 把武器与 480 种生态怪，含绒锋试炼跑酷与 120 首实乐器 BGM。',
    tip: '前期优先收集移速与吸血类遗物，善用翻滚无敌帧贴墙规避 Boss 弹幕！',
    accentBg: 'bg-sky-100/90',
    accentBorder: 'border-sky-700/40',
    accentText: 'text-sky-900',
    directZone: 'dungeon',
  },
  {
    id: 'dorm',
    emoji: '🌙',
    title: '躺平发育·猛鬼宿舍',
    genre: '塔防 / 扮演鬼',
    difficulty: '经典 / 无尽 / 猎梦者模式',
    desc: '抢宿舍关门躺平建 11 种炮台与电塔，或切换【猎梦者模式】亲自扮演猛鬼释放 Q/E/R 技能破门！',
    tip: '前两波先升床铺与铁门再补双炮台，蜜罐商店的永久开局金币升级性价比最高。',
    accentBg: 'bg-violet-100/90',
    accentBorder: 'border-violet-700/40',
    accentText: 'text-violet-900',
    directZone: 'dorm',
  },
  {
    id: 'skyrunner3d',
    emoji: '🌌',
    title: '3D 星穹滑翔跑酷',
    genre: 'Three.js 3D',
    difficulty: '5 大宇宙生态渐进加速',
    desc: '真实 WebGL 3D 阴影与体素福瑞飞行员！穿行晨曦云海、樱花浮岛、赛博光轨与极光深空。',
    tip: '尽量保持在中间轨道观察前方障碍物，看到金蜜罐弧线再果断变道吃满连击！',
    accentBg: 'bg-cyan-100/90',
    accentBorder: 'border-cyan-700/40',
    accentText: 'text-cyan-900',
  },
  {
    id: 'rhythm',
    emoji: '🎵',
    title: '福瑞像素节奏大师',
    genre: '4 键音游',
    difficulty: '樱花漫步 → 夜市爵士 → 星穹终曲',
    desc: 'D / F / J / K 四轨实声合成音游，专属像素福瑞随节拍热舞，15 连击触发彩虹 Fever 双倍狂热！',
    tip: '目光盯紧判定线上方三分之一处读谱，守住 15 连击进入 Fever 得分翻倍最快。',
    accentBg: 'bg-pink-100/90',
    accentBorder: 'border-pink-700/40',
    accentText: 'text-pink-900',
  },
  {
    id: 'breakout',
    emoji: '🧱',
    title: '霓虹像素打砖块',
    genre: '街机爽游',
    difficulty: '5 大关卡 + 机甲 Boss 墙 + 无尽',
    desc: '三球分裂、穿透火球、双激光炮、磁力接板 6 大道具齐飞，与机甲 Boss 护盾阵硬核对决！',
    tip: '先把球打穿顶部侧缝让小球在砖块上方反复弹射，清场效率直接拉满！',
    accentBg: 'bg-fuchsia-100/90',
    accentBorder: 'border-fuchsia-700/40',
    accentText: 'text-fuchsia-900',
  },
  {
    id: 'pinball',
    emoji: '⚡',
    title: '福瑞霓虹像素弹珠台',
    genre: '物理弹珠',
    difficulty: '3 大主题台面 + 3 球狂欢 Multiball',
    desc: '4 倍子步高精度物理引擎！狐狸、猫咪、柯基星光撞柱，点亮 F·U·R 滑道与 4 星靶触发 3 球狂热。',
    tip: '球速过快时按住挡板先“停球蓄势”，再瞄准左侧星光靶与斜坡倍率道精准击发！',
    accentBg: 'bg-cyan-100/90',
    accentBorder: 'border-cyan-700/40',
    accentText: 'text-cyan-900',
  },
  {
    id: 'cipher',
    emoji: '🔐',
    title: '福瑞星穹机关密室',
    genre: '6 室硬核解谜',
    difficulty: '★ 点灯 → ★★★ 激光折射 → ★★★★★ 棱镜',
    desc: '6 大原创可解机关密室：樱花点灯、柯基密码锁、晶镜激光光路、山泉引流、耦合齿轮与双色棱镜。',
    tip: '激光折射与引流关卡先从终点目标倒推路径，能一眼排除 80% 无效旋转！',
    accentBg: 'bg-amber-100/90',
    accentBorder: 'border-amber-700/40',
    accentText: 'text-amber-900',
  },
  {
    id: 'liarsBar',
    emoji: '🦊',
    title: '福瑞骗子酒馆',
    genre: '心理博弈',
    difficulty: '新手桌 → 老千 → 赌王厅',
    desc: '20 张骗子牌组 (A/K/Q/王牌)，虚张声势扣牌与抓谎对决，6 膛奶油派安全轮盘心跳拉满！',
    tip: '第一轮尽量出真牌立住“老实人”人设，等对手放松警惕再单张偷鸡出奇制胜。',
    accentBg: 'bg-orange-100/90',
    accentBorder: 'border-orange-700/40',
    accentText: 'text-orange-900',
  },
  {
    id: 'landlord',
    emoji: '🃏',
    title: '福瑞欢乐斗地主',
    genre: '经典牌局',
    difficulty: '茶馆 → 精英 → 雀神擂台',
    desc: '完整 54 张全牌型（顺子 / 连对 / 飞机 / 炸弹 / 王炸翻倍），配智能提示与高智商福瑞牌友 AI。',
    tip: '记清场上已出的大小王与 2 的张数，手握关键炸弹时留到压制农民最后两张！',
    accentBg: 'bg-emerald-100/90',
    accentBorder: 'border-emerald-700/40',
    accentText: 'text-emerald-900',
  },
  {
    id: 'pacman',
    emoji: '👻',
    title: '光追恐怖吃豆人',
    genre: '2D 光追',
    difficulty: '5 阶迷宫递进 + 无尽',
    desc: '192 射线实时 2D 手电筒动态投影阴影！穿梭暗影走廊收集星光能量球，反杀鬼魂打出高额连击。',
    tip: '提前规划拐角光束方向，留一颗能量球在路口诱敌深入再一网打尽反杀连击！',
    accentBg: 'bg-purple-100/90',
    accentBorder: 'border-purple-700/40',
    accentText: 'text-purple-900',
  },
  {
    id: 'minesweeper',
    emoji: '💣',
    title: '福瑞像素扫雷',
    genre: '益智解谜',
    difficulty: '萌新 → 森林 → 专家 → 噩梦',
    desc: '首击必开安全岛 + 连锁水波展开 + 双击快开与雷达探测，挑战极速通关纪录赢蜜罐币！',
    tip: '遇到经典“1-2-1”边缘阵型时，两个 1 外侧必有雷、中间安全；善用双击快开冲速度榜！',
    accentBg: 'bg-sky-100/90',
    accentBorder: 'border-sky-700/40',
    accentText: 'text-sky-900',
  },
  {
    id: 'gomoku',
    emoji: '♟️',
    title: '福瑞星辰五子棋',
    genre: '棋圣 AI',
    difficulty: '柴犬学徒 → 银狐 → 玄猫棋圣',
    desc: '15×15 暖木星穹棋盘 + Alpha-Beta 极速棋圣 AI，支持先手切换、悔棋与智能棋圣提示。',
    tip: '落子尽量围绕天元构建“双活三”与“冲四活三”交叉点，别只顾防守丢失先手节奏！',
    accentBg: 'bg-amber-100/90',
    accentBorder: 'border-amber-700/40',
    accentText: 'text-amber-900',
  },
  {
    id: 'furry2048',
    emoji: '🦊',
    title: '福瑞萌宠 2048',
    genre: '进化合成',
    difficulty: '仓鼠 → 柯基 → 九尾狐 (2048) → 无尽',
    desc: '11 阶萌宠进化合成图鉴 + 顺滑滑动动画 + 3 次悔棋与里程碑蜜罐币赏金！',
    tip: '始终把最大数字锁死在右下角并保持底行降序蛇形排列，非万不得已绝不向上滑！',
    accentBg: 'bg-orange-100/90',
    accentBorder: 'border-orange-700/40',
    accentText: 'text-orange-900',
  },
  {
    id: 'neonsnake',
    emoji: '🐍',
    title: '霓虹星穹贪吃蛇',
    genre: '传送狂飙',
    difficulty: '绒草牧场 → 传送门 → 赛博迷宫 → 星穹狂飙',
    desc: '60 帧丝滑插值福瑞星龙蛇！虫洞传送门、金蜜罐爆发与加速双倍连击，特效炫酷流畅。',
    tip: '蛇身变长后尽量沿外圈做大回环留出逃生通道，穿越虫洞前先看清出口方向！',
    accentBg: 'bg-emerald-100/90',
    accentBorder: 'border-emerald-700/40',
    accentText: 'text-emerald-900',
  },
  {
    id: 'memory',
    emoji: '🃏',
    title: '福瑞记忆翻牌大挑战',
    genre: '3D 翻牌',
    difficulty: '4×3 → 4×4 → 6×4 → 6×6 深渊',
    desc: '18 套小镇萌宠主题 3D 立体翻牌！连击倍率、星级评价与 1.5 秒星光透视技能。',
    tip: '按行分区记忆成对位置，把“星光透视”留在剩余 6~8 对时一口气连消拿满星！',
    accentBg: 'bg-rose-100/90',
    accentBorder: 'border-rose-700/40',
    accentText: 'text-rose-900',
  },
  {
    id: 'galaga',
    emoji: '🛸',
    title: '星穹像素弹幕防御战',
    genre: '弹幕射击',
    difficulty: '5 大舰队波次 + 暗影母舰 Boss',
    desc: '定制福瑞战机出击！三向散射 / 贯通脉冲 / 浮游僚机 + 星穹清屏炸弹，红圈弹幕清晰走位。',
    tip: '优先拾取浮游僚机与三向散射强化火力，被扇形弹幕封位时果断交清屏炸弹保命！',
    accentBg: 'bg-indigo-100/90',
    accentBorder: 'border-indigo-700/40',
    accentText: 'text-indigo-900',
  },
  {
    id: 'tetris',
    emoji: '🧩',
    title: '霓虹像素俄罗斯方块',
    genre: '经典消除',
    difficulty: 'Lv.1 休闲 → Lv.15 狂飙',
    desc: '现代 7-Bag 随机池 + SRS 踢墙 + Hold 暂存 + 幽灵落点！四行连消触发星穹爆破 +8🍯。',
    tip: '右侧留出一列做“直条井”，手里 Hold 住一根长条 I 块随时连打两次 Tetris 四消！',
    accentBg: 'bg-violet-100/90',
    accentBorder: 'border-violet-700/40',
    accentText: 'text-violet-900',
  },
  {
    id: 'archery',
    emoji: '🏹',
    title: '福瑞像素箭术大赛',
    genre: '物理弹道',
    difficulty: '5 轮风力递增 · 移动靶 & 气球',
    desc: '蓄力拉弓预瞄抛物线！应对真实重力与风向，射穿金蜜罐与十环连击赢黄金神射手勋章。',
    tip: '逆风时适当多抬高 1~2 格仰角并拉满弓弦，遇到移动靶可提前预判半个靶位放箭！',
    accentBg: 'bg-lime-100/90',
    accentBorder: 'border-lime-700/40',
    accentText: 'text-lime-900',
  },
  {
    id: 'monopoly',
    emoji: '🎲',
    title: '福瑞大富翁·小镇环游',
    genre: '棋盘策略',
    difficulty: '轻松 12 轮 → 经典 16 轮 → 大亨 20 轮',
    desc: '20 格东东小镇环游棋盘！与赤狐、柯基抢购地标升 3 星收租，触发 16 种命运机会卡。',
    tip: '开局前 3 圈见到空地尽量全收，优先把租金回报率高的夜市与温泉地标升到 3 星！',
    accentBg: 'bg-yellow-100/90',
    accentBorder: 'border-yellow-700/40',
    accentText: 'text-yellow-900',
  },
  {
    id: 'whack',
    emoji: '🔨',
    title: '福瑞像素疾风打地鼠',
    genre: '反应狂潮',
    difficulty: '悠闲草地 → 夜市嘉年华 → 极速狂潮',
    desc: '鼠键 (QWE / ASD / ZXC / 1-9) 疾风连敲！暴打彩虹史莱姆王、抓金狐、避开炸弹哥布林。',
    tip: '键盘左手放 QWE/ASD/ZXC 九宫格敲击速度比鼠标更快，但见红光炸弹记得收手保连击！',
    accentBg: 'bg-green-100/90',
    accentBorder: 'border-green-700/40',
    accentText: 'text-green-900',
  },
  {
    id: 'mahjong',
    emoji: '🀄',
    title: '福瑞麻将连连看',
    genre: '立体消消',
    difficulty: '樱花 40 张 → 夜市 64 张 → 皇宫 88 张',
    desc: '经典上海多层立体玉质麻将 + 6 款福瑞花牌！100% 可解发牌 + 智能提示与免费洗牌。',
    tip: '优先消除高层堆叠与左右两翼最外侧的牌，尽快把长横排中间压住的牌解放出来！',
    accentBg: 'bg-teal-100/90',
    accentBorder: 'border-teal-700/40',
    accentText: 'text-teal-900',
  },
  {
    id: 'racer',
    emoji: '🏎️',
    title: '霓虹星穹像素赛车',
    genre: 'OutRun 伪 3D',
    difficulty: '日落海滨 → 樱花山谷 → 赛博高架',
    desc: '经典 OutRun 伪 3D 透视弯道竞速！定制福瑞赛车手氮气喷射、吃蜜罐超车连击冲线。',
    tip: '入急弯前轻微点刹贴内线，出弯拉直车身瞬间开启氮气喷射可以一口气连超三台车！',
    accentBg: 'bg-rose-100/90',
    accentBorder: 'border-rose-700/40',
    accentText: 'text-rose-900',
  },
  {
    id: 'csquiz',
    emoji: '🧠',
    title: '东东计科·刷题像素擂台',
    genre: '100 道期末真题',
    difficulty: 'OS / 计网 / C++ / 数逻 / 离散 / 高数线代等',
    desc: '100 道精选计科与数理硬核真题 + 柯基教官逐题精析 + 50/50 排除 + 无时限刷题赢奖学金！',
    tip: '开启“无时限复习模式”精读柯基教官的每一条解析，连胜高分还能直接赢取蜜罐币奖学金！',
    accentBg: 'bg-blue-100/90',
    accentBorder: 'border-blue-700/40',
    accentText: 'text-blue-900',
    isCSQuiz: true,
  },
  {
    id: 'blackjack',
    emoji: '🃏',
    title: '福瑞幸运 21 点茶馆',
    genre: '狐狸荷官',
    difficulty: '免费练习 / 10 / 25 / 50 🍯',
    desc: '6 副牌茶馆牌局！要牌、停牌、双倍下注，自然黑杰克 2.5× 爆奖与狐狸阿东趣味互动。',
    tip: '手牌 11 点时面对庄家弱牌 (4~6) 勇敢双倍下注；手握硬 17 点及以上稳健停牌最稳妥！',
    accentBg: 'bg-emerald-100/90',
    accentBorder: 'border-emerald-700/40',
    accentText: 'text-emerald-900',
  },
  {
    id: 'bubble',
    emoji: '🫧',
    title: '福瑞星光泡泡龙',
    genre: '折射连消',
    difficulty: '樱花 → 蜂巢 → 晶塔 → 城堡 + 无尽',
    desc: '六边形星光泡泡弹射！墙壁折射预瞄虚线、换球策略与整片悬空泡泡连锁坠落爆破。',
    tip: '别只盯着最底下一排打——利用墙壁反弹切掉上方“承重锚点”，能让整片悬空泡泡瞬间坠落拿巨分！',
    accentBg: 'bg-sky-100/90',
    accentBorder: 'border-sky-700/40',
    accentText: 'text-sky-900',
  },
] as const;

// ---------------------------------------------------------------------------
// 4. Daily Rotating CS Review Tips (7 Core Subjects)
// ---------------------------------------------------------------------------

const DAILY_CS_REVIEW_TIPS: readonly DailyCSReviewTip[] = [
  {
    id: 'os',
    subject: '操作系统 OS',
    emoji: '⚙️',
    headline: '死锁四大必要条件与银行家算法安全序列',
    summary: '互斥、占有并等待、不可剥夺、循环等待四者缺一不可；破坏任意一项即可预防死锁。',
    formula: 'Need[i] = Max[i] - Allocation[i]，寻找满足 Need[i] ≤ Work 的进程逐步回收资源',
    pitfall: '避坑：安全状态一定不死锁，但不安全状态只是“可能”死锁，并非已经死锁！',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-900',
    badgeBorder: 'border-sky-700/35',
  },
  {
    id: 'network',
    subject: '计算机网络',
    emoji: '🌐',
    headline: 'TCP 拥塞控制四阶段与慢开始门限变化',
    summary: '慢开始指数增长至 ssthresh 后转拥塞避免线性 +1；超时直接 cwnd=1，3 次冗余 ACK 走快恢复。',
    formula: '超时：ssthresh = cwnd/2, cwnd = 1 ｜ 快重传：ssthresh = cwnd/2, cwnd = ssthresh',
    pitfall: '避坑：区分流量控制（接收窗口 rwnd，端到端）与拥塞控制（拥塞窗口 cwnd，全局网络）！',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-900',
    badgeBorder: 'border-emerald-700/35',
  },
  {
    id: 'cpp',
    subject: 'C++ 面向对象',
    emoji: '💻',
    headline: '多态虚析构函数与深拷贝“三/五法则”',
    summary: '通过基类指针 delete 派生类对象时，基类析构函数必须声明为 virtual，否则派生类资源泄漏。',
    formula: '动态绑定三要素：继承 + virtual 函数 + 基类指针/引用调用；析构顺序与构造严格相反',
    pitfall: '避坑：构造函数不能是虚函数（对象尚未构造完毕，vptr 还未就绪），且尽量避免在构造中调虚函数！',
    badgeBg: 'bg-indigo-100',
    badgeText: 'text-indigo-900',
    badgeBorder: 'border-indigo-700/35',
  },
  {
    id: 'ds',
    subject: '数据结构与算法',
    emoji: '🌳',
    headline: '主定理、常见排序稳定性与最短路适用范围',
    summary: '归并/插入/冒泡/基数稳定；快排/堆排/希尔/选择不稳定。负权边不能用 Dijkstra，需用 Bellman-Ford / SPFA。',
    formula: 'Dijkstra + 最小堆：O((V+E)logV) ｜ 快速排序平均 O(nlogn)，有序最坏 O(n²)',
    pitfall: '避坑：AVL 树插入最多旋转 1 次（单旋或双旋），而删除可能需要沿路径向上回溯多次旋转！',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-900',
    badgeBorder: 'border-amber-700/35',
  },
  {
    id: 'dlogic',
    subject: '数字逻辑',
    emoji: '🔌',
    headline: '卡诺图化简“画圈三原则”与时序逻辑状态方程',
    summary: '画圈个数必须为 2^k，圈越少、单圈越大越简；无关项 (×) 可按需当 0 或 1 扩大包围圈。',
    formula: 'JK 触发器特征方程：Q* = J·Q̄ + K̄·Q ｜ 格雷码相邻编码仅 1 位变化可消冒险',
    pitfall: '避坑：卡诺图左右边界与上下边界是循环相邻的，四角 4 个 1 也可以合并成一个大圈！',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-900',
    badgeBorder: 'border-orange-700/35',
  },
  {
    id: 'discrete',
    subject: '离散数学',
    emoji: '🔗',
    headline: '等价关系划分、偏序哈斯图与欧拉/哈密顿图判据',
    summary: '等价关系满足自反、对称、传递；偏序关系满足自反、反对称、传递。无向连通图有欧拉回路 ⇔ 全为偶度顶点。',
    formula: '握手定理：∑deg(v) = 2|E| ｜ 平面连通图欧拉公式：V - E + F = 2',
    pitfall: '避坑：极小元可以有多个，最小元最多只有一个；欧拉通路允许恰好 0 个或 2 个奇度顶点！',
    badgeBg: 'bg-purple-100',
    badgeText: 'text-purple-900',
    badgeBorder: 'border-purple-700/35',
  },
  {
    id: 'math',
    subject: '高数与线性代数',
    emoji: '📐',
    headline: '特征值性质、矩阵相似对角化与泰勒常用展开',
    summary: '实对称矩阵必可正交相似对角化，不同特征值对应的特征向量两两正交。',
    formula: '∑λᵢ = tr(A)，∏λᵢ = |A| ｜ 若 A 可逆，A⁻¹ 特征值为 1/λ，A* 特征值为 |A|/λ',
    pitfall: '避坑：洛必达法则使用前必须检查是否满足 0/0 或 ∞/∞ 型，且求导后极限不存在不代表原极限不存在！',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-900',
    badgeBorder: 'border-rose-700/35',
  },
] as const;

// ---------------------------------------------------------------------------
// 5. Town Hidden Secrets & Lore Column (5 Curated Entries)
// ---------------------------------------------------------------------------

const TOWN_SECRET_ENTRIES: readonly TownSecretEntry[] = [
  {
    id: 'night_fireworks',
    emoji: '🎆',
    title: '星夜像素烟花秀',
    tag: '氛围彩蛋',
    body: '将户外天色切换至「黄昏」或「星空夜晚」后，直接轻点天空任意位置，就能亲手燃放樱花、爱心、星芒、赛博霓虹等 5 种像素烟花图案！',
    hint: '小贴士：连续点击多处夜空还能叠加齐放，配着像素照相馆拍照超级出片。',
    jumpZone: 'yard',
    jumpLabel: '去庭院看夜空',
  },
  {
    id: 'patrolling_npcs',
    emoji: '🦊',
    title: '巡游居民：狐狸掌柜与柯基教官',
    tag: '每日见面礼',
    body: '狐狸掌柜阿东与柯基教官每天都会在庭院、夜市、森林站台、温泉与鱼塘间悠闲巡游。点击他们不仅能听见随场景变化的趣闻，每日首次问候还会送上 +10 🍯 蜜罐币！',
    hint: '小贴士：不同区域与时段触发的对话与快捷推荐按钮都会不一样哦。',
    jumpZone: 'market',
    jumpLabel: '去夜市偶遇',
  },
  {
    id: 'attic_404_door',
    emoji: '🚪',
    title: '阁楼 404 幽灵奇异门',
    tag: '神秘彩蛋',
    body: '推开小屋二楼阁楼角落那扇若隐若现的「404 奇异门」，仿佛踏入程序员午夜调试时的像素异空间——小心门缝里探出的神秘注视与意想不到的彩蛋页面！',
    hint: '小贴士：胆子大的冒险者不妨在夜深人静时去二楼阁楼亲自敲门一探究竟。',
    jumpZone: 'loft',
    jumpLabel: '去二楼阁楼',
  },
  {
    id: 'floating_sky_island',
    emoji: '🏝️',
    title: '3D 浮空星穹像素岛',
    tag: 'WebGL 奇观',
    body: '除了 2D 横版福瑞小镇，打开世界地图或站台导览还能一键升空进入 Three.js 打造的「3D 浮空像素岛」——360° 自由旋转俯瞰木屋、瀑布、风车与漂浮云海！',
    hint: '小贴士：在快捷命令面板 (Ctrl+K) 中输入「3D」也可秒速开启浮空岛视角。',
    jumpZone: 'station',
    jumpLabel: '去森林站台',
  },
  {
    id: 'json_save_vault',
    emoji: '💾',
    title: '全站 JSON 存档保险箱',
    tag: '护航神器',
    body: '蜜罐币、农场作物、鱼类图鉴、扭蛋收藏、地牢遗物、每日运势与全站成就全部安全保存在浏览器本地，更支持在「存档备份」中一键导出 / 导入 JSON 快照！',
    hint: '小贴士：换设备或清理浏览器缓存前导出一份 JSON，小镇记忆永不丢失。',
    jumpZone: 'living',
    jumpLabel: '回温馨客厅',
  },
] as const;

// ---------------------------------------------------------------------------
// 6. Live localStorage Readers
// ---------------------------------------------------------------------------

function readDailyNpcGiftClaimed(todayKey: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(DAILY_NPC_GIFT_STORAGE_KEY);
    if (!raw) return false;
    if (raw.trim() === todayKey) return true;
    const parsed = JSON.parse(raw) as { date?: unknown } | null;
    return Boolean(parsed && typeof parsed === 'object' && parsed.date === todayKey);
  } catch {
    return false;
  }
}

function readSunroomTeaClaimed(todayKey: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(SUNROOM_TEA_STORAGE_KEY);
    if (!raw) return false;
    if (raw.trim() === todayKey) return true;
    const parsed = JSON.parse(raw) as { date?: unknown } | null;
    return Boolean(parsed && typeof parsed === 'object' && parsed.date === todayKey);
  } catch {
    return false;
  }
}

function readLiveFortuneSnapshot(todayKey: string): LiveFortuneSnapshot {
  const fallback: LiveFortuneSnapshot = {
    checkedInToday: false,
    spunWheelToday: false,
    streakDays: 0,
    todayLotTitle: null,
    todayLotTierLabel: null,
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(DAILY_FORTUNE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as {
      lastFreeDate?: unknown;
      lastFreeSpinDate?: unknown;
      streakDays?: unknown;
      todayLot?: { title?: unknown; tierLabel?: unknown } | null;
    } | null;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const checkedInToday = parsed.lastFreeDate === todayKey;
    const spunWheelToday = parsed.lastFreeSpinDate === todayKey;
    const streakDays =
      typeof parsed.streakDays === 'number' && Number.isFinite(parsed.streakDays)
        ? Math.max(0, Math.floor(parsed.streakDays))
        : 0;

    const todayLotTitle =
      checkedInToday &&
      parsed.todayLot &&
      typeof parsed.todayLot.title === 'string'
        ? parsed.todayLot.title
        : null;
    const todayLotTierLabel =
      checkedInToday &&
      parsed.todayLot &&
      typeof parsed.todayLot.tierLabel === 'string'
        ? parsed.todayLot.tierLabel
        : null;

    return {
      checkedInToday,
      spunWheelToday,
      streakDays,
      todayLotTitle,
      todayLotTierLabel,
    };
  } catch {
    return fallback;
  }
}

function readLiveNewspaperSnapshot(): LiveNewspaperSnapshot {
  const now = new Date();
  const todayKey = getLocalTodayKey(now);
  const meta = loadTownMeta();
  const honeyCoins = getTownHoneyCoins();
  const questBoard = loadDailyQuestBoard(now);
  const achSummary = getAchievementSummary();
  const passport = computePassportProfile();
  const npcGiftClaimedToday = readDailyNpcGiftClaimed(todayKey);
  const sunroomTeaClaimedToday = readSunroomTeaClaimed(todayKey);
  const fortune = readLiveFortuneSnapshot(todayKey);

  const fishSpeciesUnlocked = Object.values(meta.caughtFish).filter(
    (count) => count > 0
  ).length;
  const gachaUniqueUnlocked = Object.values(meta.gachaOwned).filter(
    (count) => count > 0
  ).length;
  const starsDiscovered = meta.discoveredStars.length;

  return {
    todayKey,
    honeyCoins,
    questBoard,
    achSummary,
    passport,
    npcGiftClaimedToday,
    sunroomTeaClaimedToday,
    fortune,
    fishSpeciesUnlocked,
    gachaUniqueUnlocked,
    starsDiscovered,
  };
}

// ---------------------------------------------------------------------------
// 7. Crisp Pixel SVG Masthead Emblem (shapeRendering="crispEdges", zero blur)
// ---------------------------------------------------------------------------

function GazettePixelEmblem() {
  return (
    <svg
      viewBox="0 0 18 18"
      width={40}
      height={40}
      shapeRendering="crispEdges"
      className="shrink-0"
      aria-hidden="true"
    >
      {/* Newspaper folded sheet */}
      <rect x="2" y="2" width="13" height="14" fill="#4a2c16" />
      <rect x="3" y="3" width="11" height="12" fill="#fdf6e3" />
      {/* Folded right page edge */}
      <rect x="15" y="4" width="1" height="12" fill="#4a2c16" />
      <rect x="14" y="4" width="1" height="11" fill="#e5cfa5" />
      {/* Vintage red masthead stripe */}
      <rect x="4" y="4" width="9" height="2" fill="#b43d25" />
      {/* Headline bars */}
      <rect x="4" y="7" width="5" height="4" fill="#d97706" />
      <rect x="5" y="8" width="3" height="2" fill="#fef08a" />
      <rect x="10" y="7" width="3" height="1" fill="#5c3a21" />
      <rect x="10" y="9" width="3" height="1" fill="#7c5436" />
      <rect x="10" y="11" width="3" height="1" fill="#7c5436" />
      {/* Bottom text lines */}
      <rect x="4" y="12" width="5" height="1" fill="#5c3a21" />
      <rect x="4" y="13" width="9" height="1" fill="#8b6240" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// 8. Main Component: TownDailyNewsModal
// ---------------------------------------------------------------------------

export function TownDailyNewsModal({
  open,
  onClose,
  stats,
  onOpenArcade,
  onOpenQuests,
  onOpenFortune,
  onOpenCSQuiz,
  onOpenPomodoro,
  onOpenTrophyHall,
  onJumpZone,
}: TownDailyNewsModalProps) {
  const [snapshot, setSnapshot] = useState<LiveNewspaperSnapshot>(() =>
    readLiveNewspaperSnapshot()
  );

  // Deterministic daily indices
  const dailyGameIndex = useMemo(
    () =>
      hashString(`dongdong_news_game_${snapshot.todayKey}`) %
      FEATURED_ARCADE_GAMES.length,
    [snapshot.todayKey]
  );

  const dailyStudyIndex = useMemo(
    () =>
      hashString(`dongdong_news_cs_${snapshot.todayKey}`) %
      DAILY_CS_REVIEW_TIPS.length,
    [snapshot.todayKey]
  );

  const dailySecretIndex = useMemo(
    () =>
      hashString(`dongdong_news_secret_${snapshot.todayKey}`) %
      TOWN_SECRET_ENTRIES.length,
    [snapshot.todayKey]
  );

  const [gameOffset, setGameOffset] = useState<number>(0);
  const [studyOffset, setStudyOffset] = useState<number>(0);
  const [secretOffset, setSecretOffset] = useState<number>(0);

  const refreshLive = useCallback(() => {
    setSnapshot(readLiveNewspaperSnapshot());
  }, []);

  // Sync live progress when modal opens or localStorage/window updates
  useEffect(() => {
    if (!open) return;
    refreshLive();
    setGameOffset(0);
    setStudyOffset(0);
    setSecretOffset(0);

    const onSync = () => refreshLive();
    window.addEventListener('storage', onSync);
    window.addEventListener('focus', onSync);
    return () => {
      window.removeEventListener('storage', onSync);
      window.removeEventListener('focus', onSync);
    };
  }, [open, refreshLive]);

  // Escape key closes modal cleanly
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const now = useMemo(() => new Date(), [open]);
  const formattedDate = useMemo(() => formatChineseDateWithWeekday(now), [now]);
  const issueNumber = useMemo(() => computeIssueNumber(now), [now]);
  const weatherTip = useMemo(() => getTimeOfDayWeatherTip(now), [now]);

  const currentGameIndex =
    (dailyGameIndex + gameOffset) % FEATURED_ARCADE_GAMES.length;
  const featuredGame = FEATURED_ARCADE_GAMES[currentGameIndex]!;
  const isTodaysGamePick = gameOffset === 0;

  const currentStudyIndex =
    (dailyStudyIndex + studyOffset) % DAILY_CS_REVIEW_TIPS.length;
  const currentCSReview = DAILY_CS_REVIEW_TIPS[currentStudyIndex]!;

  const currentSecretIndex =
    (dailySecretIndex + secretOffset) % TOWN_SECRET_ENTRIES.length;
  const currentSecret = TOWN_SECRET_ENTRIES[currentSecretIndex]!;

  const handleShuffleGame = () => {
    soundEngine.playClick();
    // Pick a fresh offset that avoids repeating the exact current game
    setGameOffset((prev) => {
      const step = 1 + Math.floor(Math.random() * (FEATURED_ARCADE_GAMES.length - 1));
      return (prev + step) % FEATURED_ARCADE_GAMES.length;
    });
  };

  const handleResetTodayGame = () => {
    soundEngine.playClick();
    setGameOffset(0);
  };

  const handleNextStudyTip = () => {
    soundEngine.playClick();
    setStudyOffset((prev) => (prev + 1) % DAILY_CS_REVIEW_TIPS.length);
  };

  const handleSelectSecret = (idx: number) => {
    soundEngine.playClick();
    const diff =
      (idx - dailySecretIndex + TOWN_SECRET_ENTRIES.length) %
      TOWN_SECRET_ENTRIES.length;
    setSecretOffset(diff);
  };

  const handleActionAndClose = (fn?: () => void) => {
    soundEngine.playClick();
    onClose();
    fn?.();
  };

  const handleJumpAndClose = (zone: TownNewsJumpZone) => {
    soundEngine.playClick();
    onClose();
    onJumpZone?.(zone);
  };

  if (!open) return null;

  const resourceCount = stats?.resourceCount ?? 174;
  const noteCount = stats?.noteCount ?? 39;
  const gameCount = stats?.gameCount ?? FEATURED_ARCADE_GAMES.length;

  const { questBoard, achSummary, passport, fortune } = snapshot;
  const allBountiesDone =
    questBoard.grandChestClaimed || questBoard.allQuestsClaimed;

  // Daily 4-step routine completion count
  const dailyDoneCount =
    (fortune.checkedInToday ? 1 : 0) +
    (allBountiesDone ? 1 : 0) +
    (snapshot.npcGiftClaimedToday ? 1 : 0) +
    (snapshot.sunroomTeaClaimedToday ? 1 : 0);
  const dailyTotalCount = 4;
  const dailyPct = Math.round((dailyDoneCount / dailyTotalCount) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="东东小镇日报 · 今日精选"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      {/* Vintage Stardew Newsprint & Espresso-Wood Outer Frame */}
      <div
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden border-[5px] border-[#593318]"
        style={{
          backgroundColor: '#f6ecd7',
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(120, 79, 41, 0.03) 0px, rgba(120, 79, 41, 0.03) 1px, transparent 1px, transparent 6px)',
          boxShadow:
            '0 26px 68px rgba(0, 0, 0, 0.72), inset 0 0 0 2px rgba(254, 243, 199, 0.75)',
        }}
      >
        {/* Decorative Vintage Brass Corner Pins */}
        <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#a16207] border border-[#451a03]/65 z-20" />
        <span className="pointer-events-none absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#a16207] border border-[#451a03]/65 z-20" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#a16207] border border-[#451a03]/65 z-20" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#a16207] border border-[#451a03]/65 z-20" />

        {/* ==================== 1. VINTAGE PIXEL MASTHEAD ==================== */}
        <div
          className="relative shrink-0 px-4 sm:px-6 pt-3.5 pb-3 border-b-[3px] border-[#593318]"
          style={{
            background:
              'linear-gradient(180deg, #efe0be 0%, #f6ecd7 68%, #ede0c4 100%)',
          }}
        >
          {/* Top Dateline Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-dashed border-[#8d6741]/60 text-[11px] sm:text-xs font-bold text-[#6b4423]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#4a2c16] text-[#fef3c7] tracking-wider font-mono text-[10px] sm:text-[11px]">
                NO.{String(issueNumber).padStart(4, '0')}
              </span>
              <span className="inline-flex items-center gap-1 text-[#5a3519]">
                <Calendar className="w-3.5 h-3.5 text-[#a16207]" />
                {formattedDate}
              </span>
              <span className="hidden md:inline text-[#a07b53]">|</span>
              <span className="hidden md:inline text-[#784f2b]">
                {weatherTip.emoji} {weatherTip.period} · {weatherTip.weather}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fef3c7] border border-[#c0893e] text-[#78350f] text-[11px] font-black">
                🍯 {snapshot.honeyCoins} 蜜罐币
              </span>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onClose();
                }}
                aria-label="关闭东东小镇日报"
                className="w-7 h-7 rounded-lg flex items-center justify-center bg-[#593318] hover:bg-[#724220] text-[#fef3c7] border border-[#3a1d0c] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Newspaper Masthead Title */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-1.5 rounded-xl bg-[#fdf8eb] border-2 border-[#6b4222] shadow-sm">
                <GazettePixelEmblem />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-black tracking-wide text-[#3b210e] leading-tight">
                    📰 东东小镇日报 · 今日精选
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#b43d25] text-[#fffbeb] text-[10px] font-black tracking-widest uppercase">
                    DONGDONG GAZETTE
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs font-semibold text-[#7a5230] mt-0.5">
                  晨间精选电玩头条 · 计科期末每日一记 · 小镇打卡实况与风物志
                </p>
              </div>
            </div>

            {/* Citizen Live Passport Pill */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-black"
                style={{
                  backgroundColor: passport.equippedTitle.bg,
                  color: passport.equippedTitle.color,
                  borderColor: `${passport.equippedTitle.color}45`,
                }}
              >
                <span>{passport.equippedTitle.emoji}</span>
                <span>{passport.equippedTitle.name}</span>
              </span>

              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-black"
                style={{
                  backgroundColor: passport.rankMeta.crestBg,
                  color: passport.rankMeta.crestColor,
                  borderColor: passport.rankMeta.crestBorder,
                }}
              >
                <Award className="w-3.5 h-3.5" />
                <span>
                  {passport.rank}级 · {passport.totalScore}/{passport.maxScore}
                </span>
              </span>

              <button
                type="button"
                onClick={() => handleActionAndClose(onOpenTrophyHall)}
                disabled={!onOpenTrophyHall}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#c0893e] bg-[#fffbeb] hover:bg-[#fef3c7] text-[#78350f] text-[11px] font-black transition-colors cursor-pointer disabled:opacity-70 disabled:cursor-default"
              >
                <Trophy className="w-3.5 h-3.5 text-[#d97706]" />
                <span>
                  成就 {achSummary.unlocked}/{achSummary.total}
                </span>
                {achSummary.unclaimedReady > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[#dc2626] text-white text-[10px] font-black">
                    +{achSummary.unclaimedReady}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Classic Double-Rule Ink Divider */}
          <div className="mt-2.5 border-t-2 border-[#4a2c16]" />
          <div className="mt-0.5 border-t border-[#7c5436]/75" />
        </div>

        {/* ==================== SCROLLABLE NEWSPAPER COLUMNS ==================== */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {/* TOP ROW: Featured Arcade Game (Left) + Study Column (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* ---------- 2. TODAY'S FEATURED ARCADE GAME SPOTLIGHT ---------- */}
            <section className="lg:col-span-7 flex flex-col rounded-xl border-2 border-[#6b4222] bg-[#fcf6e7] p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b-2 border-[#8c6139]/40">
                <div className="flex items-center gap-2">
                  <Gamepad2 className="w-4 h-4 text-[#b43d25]" />
                  <h3 className="text-sm sm:text-base font-black text-[#3b210e]">
                    🕹️ 今日主打电玩推荐
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-[#4a2c16] text-[#fef08a] text-[10px] font-black">
                    内置 {gameCount} 款
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {!isTodaysGamePick && (
                    <button
                      type="button"
                      onClick={handleResetTodayGame}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#a1784e] bg-[#f3e5c8] hover:bg-[#e9d5ae] text-[#5c3618] text-[11px] font-bold transition-colors cursor-pointer"
                      title="回到今日头条推荐"
                    >
                      <RotateCcw className="w-3 h-3" />
                      今日头条
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleShuffleGame}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border-2 border-[#8c5a2b] bg-[#fef3c7] hover:bg-[#fde68a] text-[#5c3010] text-[11px] font-black transition-colors cursor-pointer"
                  >
                    <Dice5 className="w-3.5 h-3.5 text-[#b45309]" />
                    🎲 换一款推荐
                  </button>
                </div>
              </div>

              {/* Game Feature Card */}
              <div className="flex-1 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3.5">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-[#593318] bg-gradient-to-br from-[#fef3c7] via-[#fde68a] to-[#f59e0b]/40 flex flex-col items-center justify-center shrink-0">
                    <span className="text-3xl sm:text-4xl leading-none">
                      {featuredGame.emoji}
                    </span>
                    <span className="mt-1 text-[9px] font-black text-[#78350f] font-mono">
                      #{String(currentGameIndex + 1).padStart(2, '0')}/25
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-black ${
                          isTodaysGamePick
                            ? 'bg-[#b43d25] text-[#fffbeb] border-[#7f1d1d]'
                            : 'bg-[#e7d6b5] text-[#5c3a21] border-[#a88255]'
                        }`}
                      >
                        {isTodaysGamePick ? '★ 今日头版主打' : '🎲 试阅推荐'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-black ${featuredGame.accentBg} ${featuredGame.accentBorder} ${featuredGame.accentText}`}
                      >
                        {featuredGame.genre}
                      </span>
                    </div>

                    <h4 className="text-lg sm:text-xl font-black text-[#2e1809] leading-snug">
                      {featuredGame.title}
                    </h4>
                    <p className="text-[11px] font-bold text-[#8a5d34] mt-0.5">
                      模式与梯度：{featuredGame.difficulty}
                    </p>
                    <p className="text-xs sm:text-[13px] leading-relaxed text-[#4f3119] mt-1.5">
                      {featuredGame.desc}
                    </p>
                  </div>
                </div>

                {/* Quick Play Tip Box */}
                <div className="rounded-lg border border-dashed border-[#b07d44] bg-[#f7ead0] px-3 py-2 text-xs text-[#593518]">
                  <span className="font-black text-[#9a3412]">
                    💡 小报攻略秘籍：
                  </span>
                  <span className="font-medium">{featuredGame.tip}</span>
                </div>

                {/* Primary & Secondary CTAs */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleActionAndClose(onOpenArcade)}
                    className="flex-1 min-w-[190px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border-2 border-[#78350f] bg-gradient-to-b from-[#f59e0b] to-[#d97706] hover:from-[#fbbf24] hover:to-[#d97706] text-[#2e1404] font-black text-xs sm:text-sm shadow-sm transition-all active:translate-y-0.5 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    立即前往游艺厅开玩 ▶
                  </button>

                  {featuredGame.directZone && onJumpZone && (
                    <button
                      type="button"
                      onClick={() => handleJumpAndClose(featuredGame.directZone!)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border-2 border-[#593318] bg-[#efe1c1] hover:bg-[#e5d0a4] text-[#3b210e] font-black text-xs transition-colors cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      直达入口
                    </button>
                  )}

                  {featuredGame.isCSQuiz && onOpenCSQuiz && (
                    <button
                      type="button"
                      onClick={() => handleActionAndClose(onOpenCSQuiz)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border-2 border-[#1d4ed8] bg-[#dbeafe] hover:bg-[#bfdbfe] text-[#1e3a8a] font-black text-xs transition-colors cursor-pointer"
                    >
                      🧠 直达刷题擂台
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* ---------- 3. TODAY'S STUDY & KNOWLEDGE BASE COLUMN ---------- */}
            <section className="lg:col-span-5 flex flex-col rounded-xl border-2 border-[#6b4222] bg-[#fcf6e7] p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b-2 border-[#8c6139]/40">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#1d4ed8]" />
                  <h3 className="text-sm sm:text-base font-black text-[#3b210e]">
                    📚 今日计科学习精选
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleNextStudyTip}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#a1784e] bg-[#f3e5c8] hover:bg-[#e9d5ae] text-[#5c3618] text-[11px] font-bold transition-colors cursor-pointer"
                >
                  📖 换条考点 ({currentStudyIndex + 1}/{DAILY_CS_REVIEW_TIPS.length})
                </button>
              </div>

              {/* Live Knowledge Base Metrics */}
              <div className="grid grid-cols-3 gap-2 mb-3">
                <div className="rounded-lg border border-[#c7a574] bg-[#f5e7ca] px-2 py-1.5 text-center">
                  <div className="text-base sm:text-lg font-black text-[#7c2d12] tabular-nums leading-tight">
                    {resourceCount}
                  </div>
                  <div className="text-[10px] font-bold text-[#6e4926]">
                    份公开资料
                  </div>
                </div>
                <div className="rounded-lg border border-[#c7a574] bg-[#f5e7ca] px-2 py-1.5 text-center">
                  <div className="text-base sm:text-lg font-black text-[#1e3a8a] tabular-nums leading-tight">
                    {noteCount}
                  </div>
                  <div className="text-[10px] font-bold text-[#6e4926]">
                    篇学习笔记
                  </div>
                </div>
                <div className="rounded-lg border border-[#c7a574] bg-[#f5e7ca] px-2 py-1.5 text-center">
                  <div className="text-base sm:text-lg font-black text-[#14532d] tabular-nums leading-tight">
                    100
                  </div>
                  <div className="text-[10px] font-bold text-[#6e4926]">
                    道期末真题
                  </div>
                </div>
              </div>

              {/* Rotating Daily CS Review Card */}
              <div className="flex-1 rounded-xl border border-[#bda074] bg-[#fffaf0] p-3 space-y-1.5 mb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-black ${currentCSReview.badgeBg} ${currentCSReview.badgeText} ${currentCSReview.badgeBorder}`}
                  >
                    {currentCSReview.emoji} {currentCSReview.subject}
                  </span>
                  <span className="text-[10px] font-bold text-[#9a7247]">
                    每日核心速记
                  </span>
                </div>
                <h4 className="text-xs sm:text-sm font-black text-[#2e1809]">
                  {currentCSReview.headline}
                </h4>
                <p className="text-[11px] sm:text-xs leading-relaxed text-[#4f3119]">
                  {currentCSReview.summary}
                </p>
                <div className="rounded bg-[#f4e8ce] border border-[#d6bc90] px-2 py-1 text-[11px] font-mono font-bold text-[#522e12] break-words">
                  {currentCSReview.formula}
                </div>
                <p className="text-[11px] font-bold text-[#9a3412]">
                  {currentCSReview.pitfall}
                </p>
              </div>

              {/* 4 Direct Study Action Buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleActionAndClose(onOpenCSQuiz)}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border-2 border-[#1e40af] bg-[#dbeafe] hover:bg-[#bfdbfe] text-[#1e3a8a] font-black text-[11px] sm:text-xs transition-colors cursor-pointer"
                >
                  <span>🧠</span>
                  <span>100题刷题擂台</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleActionAndClose(onOpenPomodoro)}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border-2 border-[#be123c] bg-[#ffe4e6] hover:bg-[#fecdd3] text-[#881337] font-black text-[11px] sm:text-xs transition-colors cursor-pointer"
                >
                  <Timer className="w-3.5 h-3.5" />
                  <span>🍅 番茄自习室</span>
                </button>
                <Link
                  to="/resources"
                  onClick={() => {
                    soundEngine.playClick();
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border-2 border-[#6b4222] bg-[#f5e7ca] hover:bg-[#ead4a7] text-[#3b210e] font-black text-[11px] sm:text-xs transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#92400e]" />
                  <span>📚 逛书架资料库</span>
                </Link>
                <Link
                  to="/notes"
                  onClick={() => {
                    soundEngine.playClick();
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border-2 border-[#166534] bg-[#dcfce7] hover:bg-[#bbf7d0] text-[#14532d] font-black text-[11px] sm:text-xs transition-colors"
                >
                  <FileText className="w-3.5 h-3.5 text-[#15803d]" />
                  <span>📝 读学习笔记</span>
                </Link>
              </div>
            </section>
          </div>

          {/* ---------- 4. LIVE DAILY CHECKLIST & TOWN PROGRESS ---------- */}
          <section className="rounded-xl border-2 border-[#6b4222] bg-[#fcf6e7] p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b-2 border-[#8c6139]/40">
              <div className="flex items-center gap-2">
                <ScrollText className="w-4 h-4 text-[#15803d]" />
                <h3 className="text-sm sm:text-base font-black text-[#3b210e]">
                  📋 今日小镇打卡清单
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-black border ${
                    dailyDoneCount === dailyTotalCount
                      ? 'bg-[#dcfce7] text-[#14532d] border-[#16a34a]'
                      : 'bg-[#fef3c7] text-[#78350f] border-[#d97706]'
                  }`}
                >
                  今日完成 {dailyDoneCount}/{dailyTotalCount} ({dailyPct}%)
                </span>
              </div>

              {/* Compact Town Codex Live Summary */}
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#6e4926]">
                <span>
                  🐟 鱼鉴 {snapshot.fishSpeciesUnlocked}/{FISH_SPECIES.length}
                </span>
                <span className="text-[#bfa077]">·</span>
                <span>
                  🎁 扭蛋 {snapshot.gachaUniqueUnlocked}/{GACHA_ITEMS.length}
                </span>
                <span className="text-[#bfa077]">·</span>
                <span>
                  ⭐ 星座 {snapshot.starsDiscovered}/{STAR_CONSTELLATIONS.length}
                </span>
                <span className="text-[#bfa077]">·</span>
                <span>
                  {passport.petBondEmoji} 萌宠 Lv.{passport.petLevel}
                </span>
              </div>
            </div>

            {/* Daily Routine Progress Bar */}
            <div className="w-full h-2.5 rounded-full bg-[#e8d9b8] border border-[#b99664] overflow-hidden mb-3.5">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(4, dailyPct)}%`,
                  background:
                    dailyDoneCount === dailyTotalCount
                      ? 'linear-gradient(90deg, #16a34a 0%, #22c55e 100%)'
                      : 'linear-gradient(90deg, #d97706 0%, #f59e0b 100%)',
                }}
              />
            </div>

            {/* Checklist Items Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {/* Item 1: Daily Fortune Shrine */}
              <div
                className={`flex items-center justify-between gap-3 rounded-xl border-2 p-3 transition-colors ${
                  fortune.checkedInToday
                    ? 'border-[#16a34a]/55 bg-[#f0fdf4]'
                    : 'border-[#c8a675] bg-[#fffaf0]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                      fortune.checkedInToday
                        ? 'bg-[#16a34a] border-[#15803d] text-white'
                        : 'bg-[#fef3c7] border-[#d97706] text-[#92400e]'
                    }`}
                  >
                    {fortune.checkedInToday ? (
                      <Check className="w-4 h-4 stroke-[3]" />
                    ) : (
                      <span className="text-xs font-black">🎋</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-black text-[#2e1809]">
                        每日神龛求签 & 幸运转盘
                      </span>
                      {fortune.streakDays > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#fef3c7] border border-[#d97706]/50 text-[#92400e] text-[10px] font-black">
                          连签 {fortune.streakDays} 天
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-medium text-[#6e4926] mt-0.5 truncate">
                      {fortune.checkedInToday
                        ? `今日已抽「${fortune.todayLotTitle ?? '吉祥签'}」${
                            fortune.spunWheelToday ? ' · 转盘已领' : ' · 免费转盘可抽'
                          }`
                        : '每日免费抽签领 +20🍯 起，还有免费幸运转盘！'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleActionAndClose(onOpenFortune)}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-black border transition-colors cursor-pointer ${
                    fortune.checkedInToday && fortune.spunWheelToday
                      ? 'bg-[#dcfce7] hover:bg-[#bbf7d0] text-[#14532d] border-[#16a34a]/50'
                      : 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#2e1404] border-[#92400e]'
                  }`}
                >
                  {fortune.checkedInToday && fortune.spunWheelToday
                    ? '查看签文'
                    : '前往求签 ▶'}
                </button>
              </div>

              {/* Item 2: Daily Guild Bounties (4 quests) */}
              <div
                className={`flex items-center justify-between gap-3 rounded-xl border-2 p-3 transition-colors ${
                  allBountiesDone
                    ? 'border-[#16a34a]/55 bg-[#f0fdf4]'
                    : 'border-[#c8a675] bg-[#fffaf0]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                      allBountiesDone
                        ? 'bg-[#16a34a] border-[#15803d] text-white'
                        : 'bg-[#fef3c7] border-[#d97706] text-[#92400e]'
                    }`}
                  >
                    {allBountiesDone ? (
                      <Check className="w-4 h-4 stroke-[3]" />
                    ) : (
                      <span className="text-xs font-black">📜</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-black text-[#2e1809]">
                        公会每日悬赏 ({questBoard.claimedCount}/{questBoard.quests.length})
                      </span>
                      {questBoard.readyToClaimCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#dc2626] text-white text-[10px] font-black">
                          {questBoard.readyToClaimCount} 项待领
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 mt-1">
                      {questBoard.quests.map((q) => (
                        <span
                          key={q.id}
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                            q.claimed
                              ? 'bg-[#dcfce7] text-[#14532d] border-[#86efac]'
                              : q.completed
                                ? 'bg-[#fef08a] text-[#78350f] border-[#eab308]'
                                : 'bg-[#f4e8ce] text-[#6e4926] border-[#d6bc90]'
                          }`}
                        >
                          <span>{q.def.emoji}</span>
                          <span>{q.def.jumpLabel}</span>
                          {q.claimed && <span>✓</span>}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleActionAndClose(onOpenQuests)}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-black border transition-colors cursor-pointer ${
                    allBountiesDone && !questBoard.grandChestClaimable
                      ? 'bg-[#dcfce7] hover:bg-[#bbf7d0] text-[#14532d] border-[#16a34a]/50'
                      : 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#2e1404] border-[#92400e]'
                  }`}
                >
                  {questBoard.readyToClaimCount > 0 ? '去领赏金 ▶' : '打开悬赏 ▶'}
                </button>
              </div>

              {/* Item 3: Patrol NPC Daily Greeting Gift */}
              <div
                className={`flex items-center justify-between gap-3 rounded-xl border-2 p-3 transition-colors ${
                  snapshot.npcGiftClaimedToday
                    ? 'border-[#16a34a]/55 bg-[#f0fdf4]'
                    : 'border-[#c8a675] bg-[#fffaf0]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                      snapshot.npcGiftClaimedToday
                        ? 'bg-[#16a34a] border-[#15803d] text-white'
                        : 'bg-[#ffedd5] border-[#ea580c] text-[#9a3412]'
                    }`}
                  >
                    {snapshot.npcGiftClaimedToday ? (
                      <Check className="w-4 h-4 stroke-[3]" />
                    ) : (
                      <span className="text-xs font-black">🦊</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-[#2e1809]">
                      巡游 NPC 每日见面礼 (+10 🍯)
                    </div>
                    <p className="text-[11px] font-medium text-[#6e4926] mt-0.5">
                      {snapshot.npcGiftClaimedToday
                        ? '今日已和狐狸掌柜 / 柯基教官打招呼并领取见面礼！'
                        : '在户外点击巡游中的狐狸掌柜或柯基教官即可领取！'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleJumpAndClose('yard')}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-black border transition-colors cursor-pointer ${
                    snapshot.npcGiftClaimedToday
                      ? 'bg-[#dcfce7] hover:bg-[#bbf7d0] text-[#14532d] border-[#16a34a]/50'
                      : 'bg-[#efe1c1] hover:bg-[#e5d0a4] text-[#3b210e] border-[#6b4222]'
                  }`}
                >
                  {snapshot.npcGiftClaimedToday ? '已领取 ✓' : '去庭院寻访 ▶'}
                </button>
              </div>

              {/* Item 4: Sunroom Matcha Afternoon Tea */}
              <div
                className={`flex items-center justify-between gap-3 rounded-xl border-2 p-3 transition-colors ${
                  snapshot.sunroomTeaClaimedToday
                    ? 'border-[#16a34a]/55 bg-[#f0fdf4]'
                    : 'border-[#c8a675] bg-[#fffaf0]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                      snapshot.sunroomTeaClaimedToday
                        ? 'bg-[#16a34a] border-[#15803d] text-white'
                        : 'bg-[#ecfccb] border-[#65a30d] text-[#365314]'
                    }`}
                  >
                    {snapshot.sunroomTeaClaimedToday ? (
                      <Check className="w-4 h-4 stroke-[3]" />
                    ) : (
                      <span className="text-xs font-black">🍵</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-[#2e1809]">
                      阳光花房抹茶下午茶 (+8 🍯)
                    </div>
                    <p className="text-[11px] font-medium text-[#6e4926] mt-0.5">
                      {snapshot.sunroomTeaClaimedToday
                        ? '今日已在阳光花房悠闲享用完暖心抹茶下午茶啦！'
                        : '前往室内阳光花房点击茶桌休憩，顺便照料杂交花卉！'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleJumpAndClose('sunroom')}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-black border transition-colors cursor-pointer ${
                    snapshot.sunroomTeaClaimedToday
                      ? 'bg-[#dcfce7] hover:bg-[#bbf7d0] text-[#14532d] border-[#16a34a]/50'
                      : 'bg-[#efe1c1] hover:bg-[#e5d0a4] text-[#3b210e] border-[#6b4222]'
                  }`}
                >
                  {snapshot.sunroomTeaClaimedToday ? '已享用 ✓' : '去阳光花房 ▶'}
                </button>
              </div>
            </div>

            {/* Global Achievements Trophy Banner */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#c7a574] bg-[#f4e7ca] px-3.5 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <Trophy className="w-4 h-4 text-[#b45309] shrink-0" />
                <div className="text-xs text-[#4a2c16]">
                  <span className="font-black">全站小镇荣誉成就：</span>
                  已解锁{' '}
                  <strong className="text-[#92400e] tabular-nums">
                    {achSummary.unlocked} / {achSummary.total}
                  </strong>{' '}
                  项
                  {achSummary.unclaimedReady > 0 ? (
                    <span className="ml-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fef08a] border border-[#ca8a04] text-[#78350f] font-black text-[11px]">
                      ✨ {achSummary.unclaimedReady} 项成就可领 (+{achSummary.unclaimedCoins} 🍯)
                    </span>
                  ) : (
                    <span className="ml-1.5 text-[#6e4926]">
                      （已领奖 {achSummary.claimed} 项）
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleActionAndClose(onOpenTrophyHall)}
                className="shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-[#8c5a2b] bg-[#fffbeb] hover:bg-[#fef3c7] text-[#5c3010] text-[11px] font-black transition-colors cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5 text-[#d97706]" />
                前往荣誉殿堂 ▶
              </button>
            </div>
          </section>

          {/* ---------- 5. TOWN HIDDEN SECRETS & WEATHER TIP ---------- */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Hidden Secrets Rotating Column */}
            <div className="lg:col-span-8 rounded-xl border-2 border-[#6b4222] bg-[#fcf6e7] p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 border-b-2 border-[#8c6139]/40">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#9333ea]" />
                  <h3 className="text-sm sm:text-base font-black text-[#3b210e]">
                    ✨ 小镇风物志与隐藏彩蛋
                  </h3>
                </div>
                <div className="flex items-center gap-1">
                  {TOWN_SECRET_ENTRIES.map((entry, idx) => {
                    const active = idx === currentSecretIndex;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => handleSelectSecret(idx)}
                        title={entry.title}
                        className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#4a2c16] text-[#fef08a] border-[#2e1809] scale-105'
                            : 'bg-[#f2e4c7] hover:bg-[#e6d1a8] border-[#b79464]'
                        }`}
                      >
                        {entry.emoji}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg leading-none">{currentSecret.emoji}</span>
                    <h4 className="text-sm sm:text-base font-black text-[#2e1809]">
                      {currentSecret.title}
                    </h4>
                    <span className="px-2 py-0.5 rounded bg-[#f3e8ff] border border-[#9333ea]/35 text-[#6b21a8] text-[10px] font-black">
                      {currentSecret.tag}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] leading-relaxed text-[#4f3119]">
                    {currentSecret.body}
                  </p>
                  <p className="text-[11px] font-bold text-[#8a5d34]">
                    {currentSecret.hint}
                  </p>
                </div>

                {currentSecret.jumpZone && onJumpZone && (
                  <button
                    type="button"
                    onClick={() => handleJumpAndClose(currentSecret.jumpZone!)}
                    className="shrink-0 self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 border-[#6b4222] bg-[#f4e5c3] hover:bg-[#ebd3a0] text-[#3b210e] text-xs font-black transition-colors cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5 text-[#92400e]" />
                    {currentSecret.jumpLabel ?? '前往探索'}
                  </button>
                )}
              </div>
            </div>

            {/* Live Weather & Time-of-Day Tip Card */}
            <div className="lg:col-span-4 rounded-xl border-2 border-[#6b4222] bg-gradient-to-b from-[#f8edd5] to-[#efe0be] p-4 shadow-sm flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 pb-2 mb-2 border-b border-dashed border-[#9e7648]">
                  <Newspaper className="w-4 h-4 text-[#92400e]" />
                  <h3 className="text-xs sm:text-sm font-black text-[#3b210e]">
                    🌤️ 此刻小镇气象台
                  </h3>
                </div>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <span className="text-2xl leading-none">{weatherTip.emoji}</span>
                  <div>
                    <div className="text-xs sm:text-sm font-black text-[#2e1809]">
                      {weatherTip.period}
                    </div>
                    <div className="text-[11px] font-bold text-[#7a5230]">
                      {weatherTip.weather}
                    </div>
                  </div>
                </div>
                <p className="text-[11px] sm:text-xs leading-relaxed text-[#4f3119]">
                  {weatherTip.suggestion}
                </p>
              </div>

              {onJumpZone && (
                <button
                  type="button"
                  onClick={() => handleJumpAndClose(weatherTip.zone)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border-2 border-[#6b4222] bg-[#fffaf0] hover:bg-[#fef3c7] text-[#3b210e] text-xs font-black transition-colors cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-[#b45309]" />
                  {weatherTip.zoneLabel} ▶
                </button>
              )}
            </div>
          </section>
        </div>

        {/* ==================== VINTAGE NEWSPAPER FOOTER ==================== */}
        <div className="shrink-0 px-4 sm:px-6 py-2.5 border-t-2 border-[#6b4222] bg-[#ede0c2] flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#6e4926]">
          <span>
            📰 东东小镇报社编印 · 每日零点自动换版 · 按{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-[#fcf6e7] border border-[#a1784e] font-mono text-[10px] text-[#3b210e]">
              ESC
            </kbd>{' '}
            合上报纸
          </span>
          <span className="text-[#8a5d34]">
            愿你在东东小镇学得开心、玩得尽兴 ✨
          </span>
        </div>
      </div>
    </div>
  );
}
