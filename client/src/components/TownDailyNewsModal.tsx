import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { soundEngine } from '../lib/sound';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import {
  getAchievementSummary,
  type AchievementSummary,
} from '../lib/townAchievements';
import {
  FISH_SPECIES,
  GACHA_ITEMS,
  STAR_CONSTELLATIONS,
  getCanonicalUniqueFishCount,
  getCanonicalUniqueGachaCount,
  getDailyFishingForecast,
  getTownHoneyCoins,
  loadTownMeta,
  type DailyFishingForecast,
} from '../lib/townEconomy';
import {
  computePassportProfile,
  type PassportProfile,
} from '../lib/townPassport';
import {
  loadDailyQuestBoard,
  type DailyQuestBoardState,
} from '../lib/townQuests';
import { EDITION } from '../lib/editionConfig';
import { loadOrCreateCharacter, type CharacterConfig } from '../lib/character';
import {
  FRIEND_BOND_CHANGED_EVENT,
  FRIEND_BOND_IDS,
  FRIEND_KEEPSAKES,
  getUnlockedFriendKeepsakeIds,
  type FriendBondId,
} from '../lib/friendBonding';
import {
  GAMEPLAY_LOOP_CHANGED_EVENT,
  getDynamicTownHeadlines,
  getFreshCropStock,
} from '../lib/townGameplayLoop';
import { MAIN_STORY_CHANGED_EVENT } from '../lib/mainStoryScript';
import {
  ARCADE_META_UPDATED_EVENT,
  DAILY_ARCADE_CHALLENGE_REWARD,
  getArcadeHubSummary,
  getCanonicalArcadeRosterIds,
  type ArcadeHubSummary,
} from '../lib/arcadeMeta';
import {
  computeDungeonRunGrade,
  formatRunDuration,
  loadDungeonClearRecords,
  type DungeonRunGrade,
  type DungeonRunGradeTier,
} from '../lib/dungeonClearRecords';
import { PixelArcadeCartridgeIcon, type PixelArcadeIconId } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

function resolveDynamicHeadlineIcon(tag: string): PixelUiIconName {
  if (tag.includes('众神')) return 'crown';
  if (tag.includes('地牢')) return 'sword';
  if (tag.includes('建设')) return 'firework';
  if (tag.includes('羁绊')) return 'heart';
  if (tag.includes('美食')) return 'honey';
  return 'sparkle';
}

const FEATURED_ARCADE_ICON_IDS: ReadonlySet<string> = new Set<PixelArcadeIconId>([
  'dungeon', 'dorm', 'train', 'skyrunner3d', 'rhythm', 'breakout', 'pinball',
  'cipher', 'liarsBar', 'landlord', 'pacman', 'minesweeper', 'gomoku', 'furry2048',
  'neonsnake', 'memory', 'galaga', 'tetris', 'archery', 'monopoly', 'whack',
  'mahjong', 'racer', 'gaokao', 'csquiz', 'demidovich', 'leetcode100', 'blackjack', 'bubble',
]);

function resolveFeaturedArcadeIconId(id: string): PixelArcadeIconId {
  return FEATURED_ARCADE_ICON_IDS.has(id) ? (id as PixelArcadeIconId) : 'dungeon';
}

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
  character?: CharacterConfig;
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
  readonly icon: PixelUiIconName;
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
  fishingForecast: DailyFishingForecast;
  crownFishTotal: number;
  crownFishSpecies: number;
  arcadeSummary: ArcadeHubSummary;
  dungeonClearCount: number;
  dungeonBestGrade: DungeonRunGrade | null;
  dungeonBestTimeLabel: string | null;
  keepsakeIds: FriendBondId[];
  freshCropStock: number;
}

const ARCADE_EXTRA_TITLES: Readonly<Record<string, string>> = {
  train: 'K404 午夜规则怪谈列车',
  gaokao: '高考六科·零基础学院',
  demidovich: '吉米多维奇·LaTeX刷题',
  leetcode100: '力扣热题 100',
};

const DUNGEON_GRADE_RANK: Readonly<Record<DungeonRunGradeTier, number>> = {
  'S+': 4,
  S: 3,
  A: 2,
  B: 1,
};

// ---------------------------------------------------------------------------
// 2. Date Helpers, Deterministic Hash & Issue Number
// ---------------------------------------------------------------------------

const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;
const DAILY_FORTUNE_STORAGE_KEY = 'dongdong_daily_fortune_v1';
const DAILY_NPC_GIFT_STORAGE_KEY = 'dongdong_npc_gift_v1';
const INTERIOR_NPC_GIFT_STORAGE_KEY = 'dongdong_interior_npc_gift_v1';
const SUNROOM_TEA_STORAGE_KEY = 'dongdong_sunroom_tea_v1';
const DAILY_ACTIVITY_REWARDS_STORAGE_KEY = 'dongdong_daily_activity_rewards_v1';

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
  icon: PixelUiIconName;
  period: string;
  weather: string;
  suggestion: string;
  zone: TownNewsJumpZone;
  zoneLabel: string;
} {
  const hour = now.getHours();
  if (hour >= 5 && hour < 11) {
    return {
      icon: 'sun',
      period: '晨露微风',
      weather: '小镇晴朗 · 麦穗带露',
      suggestion: '趁着清晨好时光去像素农场浇水收菜，或找神龛抽今日第一签！',
      zone: 'farm',
      zoneLabel: '去像素农场',
    };
  }
  if (hour >= 11 && hour < 17) {
    return {
      icon: 'sun',
      period: '暖阳午后',
      weather: '星穹展馆阳光满分',
      suggestion: EDITION.hasStudyFeatures
        ? '适合在星穹观星展馆品一杯抹茶下午茶 (+8 蜜罐币)，顺手刷两轮计科真题。'
        : '适合在星穹观星展馆品一杯抹茶下午茶 (+8 蜜罐币)，再找小镇亲友送礼聊天。',
      zone: 'sunroom',
      zoneLabel: '去观星展馆',
    };
  }
  if (hour >= 17 && hour < 20) {
    return {
      icon: 'sunset',
      period: '橘光黄昏',
      weather: '湖面晚霞 · 晚风温柔',
      suggestion: '黄昏湖畔最出片！去绒溪鱼塘甩竿钓锦鲤，或用像素相机定格晚霞。',
      zone: 'pond',
      zoneLabel: '去绒溪鱼塘',
    };
  }
  return {
    icon: 'star',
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
    title: '躺平发育·猛鬼宿舍',
    genre: '塔防 / 扮演鬼',
    difficulty: '经典 / 无尽 / 猎梦者模式',
    desc: '抢宿舍关门躺平建 15 种防御建筑，或切换【猎梦者模式】亲自扮演猛鬼释放 Q/E/R 技能破门！',
    tip: '前两波先升床铺与铁门再补双炮台，蜜罐商店的永久开局金币升级性价比最高。',
    accentBg: 'bg-violet-100/90',
    accentBorder: 'border-violet-700/40',
    accentText: 'text-violet-900',
    directZone: 'dorm',
  },
  {
    id: 'train',
    title: 'K404 午夜规则怪谈列车',
    genre: '规则怪谈',
    difficulty: '6 节可漫步车厢 · 真假守则推理',
    desc: '登上迷雾森林车站的 K404 次午夜列车，穿行 6 节诡异车厢，交叉比对官方守则与前任红字批注，在理智值崩塌前拉响破晓制动！',
    tip: '遇到异常乘客或查票广播时切记先翻看乘务守则，善用闭眼与屏息躲避巡检并稳住 SAN 理智值！',
    accentBg: 'bg-amber-100/90',
    accentBorder: 'border-amber-700/40',
    accentText: 'text-amber-900',
  },
  {
    id: 'skyrunner3d',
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
    title: '福瑞星穹机关密室',
    genre: '6 室硬核解谜',
    difficulty: '1星 点灯 → 3星 激光折射 → 5星 棱镜',
    desc: '6 大原创可解机关密室：樱花点灯、柯基密码锁、晶镜激光光路、山泉引流、耦合齿轮与双色棱镜。',
    tip: '激光折射与引流关卡先从终点目标倒推路径，能一眼排除 80% 无效旋转！',
    accentBg: 'bg-amber-100/90',
    accentBorder: 'border-amber-700/40',
    accentText: 'text-amber-900',
  },
  {
    id: 'liarsBar',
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
    title: '霓虹像素俄罗斯方块',
    genre: '经典消除',
    difficulty: 'Lv.1 休闲 → Lv.15 狂飙',
    desc: '现代 7-Bag 随机池 + SRS 踢墙 + Hold 暂存 + 幽灵落点！四行连消触发星穹爆破 +8 蜜罐币。',
    tip: '右侧留出一列做“直条井”，手里 Hold 住一根长条 I 块随时连打两次 Tetris 四消！',
    accentBg: 'bg-violet-100/90',
    accentBorder: 'border-violet-700/40',
    accentText: 'text-violet-900',
  },
  {
    id: 'archery',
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
    title: '福瑞大富翁·小镇环游',
    genre: '棋盘策略',
    difficulty: '轻松 12 轮 → 经典 16 轮 → 大亨 20 轮',
    desc: EDITION.isPureGame
      ? '20 格福瑞小镇环游棋盘！与赤狐、柯基抢购地标升 3 星收租，触发 16 种命运机会卡。'
      : '20 格东东小镇环游棋盘！与赤狐、柯基抢购地标升 3 星收租，触发 16 种命运机会卡。',
    tip: '开局前 3 圈见到空地尽量全收，优先把租金回报率高的夜市与温泉地标升到 3 星！',
    accentBg: 'bg-yellow-100/90',
    accentBorder: 'border-yellow-700/40',
    accentText: 'text-yellow-900',
  },
  {
    id: 'whack',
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
    id: 'gaokao',
    title: '高考六科·零基础学院',
    genre: '6 科 85 讲 · 613 题',
    difficulty: '数·物·化·生·英·语 全 6 科母题精析',
    desc: '参考一数/黄夫人/一化/一生讲解范式！85 张名师速查卡、KaTeX 公式讲义与 613 道四段详解母题，首通即赢蜜罐币与章节满星宝箱！',
    tip: '先浏览每章名师速查卡抓核心母题模型，再切分栏或专注模式刷题，连续首通可触发满星宝箱！',
    accentBg: 'bg-emerald-100/90',
    accentBorder: 'border-emerald-700/40',
    accentText: 'text-emerald-900',
  },
  {
    id: 'csquiz',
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
    id: 'demidovich',
    title: '吉米多维奇·LaTeX刷题',
    genre: '数学分析 · AI 评阅',
    difficulty: '全 8 章 60 道经典名题 · ★1 → ★5',
    desc: '实时 KaTeX 公式排版 + 24 键快捷公式键盘 + 本地 12 点符号数值等价校验 / 大模型 AI 深度批改！',
    tip: '不定积分别忘写常数 + C，善用快捷公式键盘输入分数、积分与极限符号效率翻倍！',
    accentBg: 'bg-amber-100/90',
    accentBorder: 'border-amber-700/40',
    accentText: 'text-amber-900',
  },
  {
    id: 'leetcode100',
    title: '力扣热题 100·在线刷题',
    genre: '算法 · 在线判题',
    difficulty: '全 15 大算法专题 100 题 · 简单 / 中等 / 困难',
    desc: '独立 Web Worker 沙箱自动判题 + 300+ 测试用例 + JS/C++/Python 三语言官方题解与 AI 代码点评，首通 AC 即赢蜜罐币！',
    tip: '先用暴力法跑通样例验证题意边界，再优化时间复杂度到 O(n) 或 O(n log n) 冲刺一次 AC！',
    accentBg: 'bg-cyan-100/90',
    accentBorder: 'border-cyan-700/40',
    accentText: 'text-cyan-900',
  },
  {
    id: 'blackjack',
    title: '福瑞幸运 21 点茶馆',
    genre: '狐狸荷官',
    difficulty: '免费练习 / 10 / 25 / 50 蜜罐币',
    desc: '6 副牌茶馆牌局！要牌、停牌、双倍下注，自然黑杰克 2.5× 爆奖与狐狸阿东趣味互动。',
    tip: '手牌 11 点时面对庄家弱牌 (4~6) 勇敢双倍下注；手握硬 17 点及以上稳健停牌最稳妥！',
    accentBg: 'bg-emerald-100/90',
    accentBorder: 'border-emerald-700/40',
    accentText: 'text-emerald-900',
  },
  {
    id: 'bubble',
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
    icon: 'firework',
    title: '星夜像素烟花秀',
    tag: '氛围彩蛋',
    body: '将户外天色切换至「黄昏」或「星空夜晚」后，直接轻点天空任意位置，就能亲手燃放樱花、爱心、星芒、赛博霓虹等 5 种像素烟花图案！',
    hint: '小贴士：连续点击多处夜空还能叠加齐放，配着像素照相馆拍照超级出片。',
    jumpZone: 'yard',
    jumpLabel: '去庭院看夜空',
  },
  {
    id: 'patrolling_npcs',
    icon: 'paw',
    title: '六大户外区域：十二位常驻居民巡游',
    tag: '每日见面礼',
    body: '小镇六大户外区域（庭院、夜市、森林站台、温泉、鱼塘与农场）常驻着 12 位各具性格的巡游居民与亲友。点击他们不仅能听见随场景与时段变化的趣闻，每日首次问候还会送上 +10 蜜罐币！',
    hint: '小贴士：不同区域与时段触发的对话与快捷推荐按钮都会不一样哦。',
    jumpZone: 'yard',
    jumpLabel: '去庭院偶遇',
  },
  {
    id: 'attic_404_door',
    icon: 'door',
    title: '阁楼 404 号门 · 躺平发育猛鬼宿舍',
    tag: '诡异副本',
    body: '推开小屋二楼阁楼角落那扇「404 号宿舍门」，即可直通反向塔防生存副本《躺平发育·猛鬼宿舍》——抢床关门躺平赚金币、升床升门建炮台，或亲自化身猎梦者破门出击！',
    hint: '小贴士：前两波优先升级床铺与铁门再补防御炮台，蜜罐商店里的开局金币升级性价比最高。',
    jumpZone: 'loft',
    jumpLabel: '去二楼阁楼',
  },
  {
    id: 'json_save_vault',
    icon: 'backup',
    title: EDITION.isPureGame ? '全镇 JSON 存档保险箱' : '全站 JSON 存档保险箱',
    tag: '护航神器',
    body: EDITION.isPureGame
      ? '蜜罐币、农场作物、鱼类图鉴、扭蛋收藏、地牢遗物、每日运势与全镇成就全部安全保存在本地存档空间，更支持在「存档备份」中一键导出 / 导入 JSON 快照！'
      : '蜜罐币、农场作物、鱼类图鉴、扭蛋收藏、地牢遗物、每日运势与全站成就全部安全保存在浏览器本地，更支持在「存档备份」中一键导出 / 导入 JSON 快照！',
    hint: EDITION.isPureGame
      ? '小贴士：更换本地设备或重装游戏前导出一份 JSON，小镇记忆永不丢失。'
      : '小贴士：换设备或清理浏览器缓存前导出一份 JSON，小镇记忆永不丢失。',
    jumpZone: 'living',
    jumpLabel: '回温馨客厅',
  },
] as const;

// ---------------------------------------------------------------------------
// 6. Live localStorage Readers
// ---------------------------------------------------------------------------

function isDateAtOrAfter(raw: unknown, todayKey: string): boolean {
  if (typeof raw !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const currentYear = new Date().getFullYear();
  if (y < 2000 || y > currentYear + 1 || m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    return false;
  }
  return raw >= todayKey;
}

function readDailyNpcGiftClaimed(todayKey: string): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const raw = window.localStorage.getItem(DAILY_NPC_GIFT_STORAGE_KEY);
    if (raw) {
      if (isDateAtOrAfter(raw.trim(), todayKey)) return true;
      const parsed = JSON.parse(raw) as { date?: unknown } | null;
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        isDateAtOrAfter(parsed.date, todayKey)
      ) {
        return true;
      }
    }
  } catch {
    // ignore malformed outdoor NPC gift entry and continue checking interior NPC gifts
  }
  try {
    const interiorRaw = window.localStorage.getItem(INTERIOR_NPC_GIFT_STORAGE_KEY);
    if (interiorRaw) {
      const parsed = JSON.parse(interiorRaw) as {
        date?: unknown;
        claimed?: Record<string, unknown>;
      } | null;
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        isDateAtOrAfter(parsed.date, todayKey) &&
        parsed.claimed &&
        typeof parsed.claimed === 'object' &&
        !Array.isArray(parsed.claimed)
      ) {
        const hasClaimedInteriorNpc = Object.keys(parsed.claimed).some(
          (key) =>
            key !== '__proto__' &&
            key !== 'constructor' &&
            key !== 'prototype' &&
            parsed.claimed?.[key] === true
        );
        if (hasClaimedInteriorNpc) return true;
      }
    }
  } catch {
    // ignore malformed interior NPC gift entry
  }
  return false;
}

function readSunroomTeaClaimed(todayKey: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(SUNROOM_TEA_STORAGE_KEY);
    if (raw) {
      if (isDateAtOrAfter(raw.trim(), todayKey)) return true;
      try {
        const parsed = JSON.parse(raw) as { date?: unknown } | null;
        if (
          parsed &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          isDateAtOrAfter(parsed.date, todayKey)
        ) {
          return true;
        }
      } catch {
        // ignore malformed legacy key and check daily activity rewards below
      }
    }
    const actRaw = window.localStorage.getItem(DAILY_ACTIVITY_REWARDS_STORAGE_KEY);
    if (actRaw) {
      const parsed = JSON.parse(actRaw) as {
        date?: unknown;
        counts?: Record<string, unknown>;
      } | null;
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        isDateAtOrAfter(parsed.date, todayKey) &&
        parsed.counts &&
        typeof parsed.counts === 'object' &&
        !Array.isArray(parsed.counts) &&
        Object.prototype.hasOwnProperty.call(parsed.counts, 'sunroom_tea') &&
        Number(parsed.counts.sunroom_tea) > 0
      ) {
        return true;
      }
    }
    return false;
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
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;

    const checkedInToday = isDateAtOrAfter(parsed.lastFreeDate, todayKey);
    const spunWheelToday = isDateAtOrAfter(parsed.lastFreeSpinDate, todayKey);
    const rawStreak =
      typeof parsed.streakDays === 'number' && Number.isFinite(parsed.streakDays)
        ? Math.max(0, Math.floor(parsed.streakDays))
        : 0;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = getLocalTodayKey(yesterday);
    const isStreakActive =
      checkedInToday ||
      parsed.lastFreeDate === yesterdayKey ||
      (typeof parsed.lastFreeDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastFreeDate) &&
        parsed.lastFreeDate > todayKey);
    const streakDays = checkedInToday
      ? Math.max(1, rawStreak)
      : isStreakActive
        ? rawStreak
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

function getActiveArcadeRosterIds(): readonly string[] {
  return getCanonicalArcadeRosterIds(!EDITION.hasStudyFeatures);
}

function resolveArcadeGameTitle(gameId: string): string {
  const fromCatalog = FEATURED_ARCADE_GAMES.find((g) => g.id === gameId);
  if (fromCatalog) return fromCatalog.title;
  return ARCADE_EXTRA_TITLES[gameId] ?? '今日精选机台';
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

  const fishSpeciesUnlocked = getCanonicalUniqueFishCount(meta);
  const gachaUniqueUnlocked = getCanonicalUniqueGachaCount(meta);
  const starsDiscovered = meta.discoveredStars.length;

  const fishingForecast = getDailyFishingForecast(todayKey);
  const crownValues = Object.values(meta.fishCrownCounts ?? {}).filter((c) => c > 0);
  const crownFishTotal = crownValues.reduce((sum, c) => sum + c, 0);
  const crownFishSpecies = crownValues.length;

  const arcadeSummary = getArcadeHubSummary(getActiveArcadeRosterIds(), todayKey);

  const clearRecords = loadDungeonClearRecords();
  let dungeonBestGrade: DungeonRunGrade | null = null;
  let bestGradeRank = -1;
  let bestElapsedMs = Number.POSITIVE_INFINITY;
  for (const rec of clearRecords) {
    const graded = computeDungeonRunGrade(rec);
    const rank = DUNGEON_GRADE_RANK[graded.grade] ?? 0;
    const elapsed =
      typeof rec.elapsedMs === 'number' && Number.isFinite(rec.elapsedMs) && rec.elapsedMs > 0
        ? rec.elapsedMs
        : Number.POSITIVE_INFINITY;
    if (rank > bestGradeRank || (rank === bestGradeRank && elapsed < bestElapsedMs)) {
      bestGradeRank = rank;
      bestElapsedMs = elapsed;
      dungeonBestGrade = graded;
    }
  }
  const dungeonBestTimeLabel = Number.isFinite(bestElapsedMs)
    ? formatRunDuration(bestElapsedMs)
    : null;

  const keepsakeIds = getUnlockedFriendKeepsakeIds();
  const freshCropStock = getFreshCropStock();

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
    fishingForecast,
    crownFishTotal,
    crownFishSpecies,
    arcadeSummary,
    dungeonClearCount: clearRecords.length,
    dungeonBestGrade,
    dungeonBestTimeLabel,
    keepsakeIds,
    freshCropStock,
  };
}

// ---------------------------------------------------------------------------
// 7. Crisp Pixel SVG Masthead Emblem (shapeRendering="crispEdges", zero blur)
// ---------------------------------------------------------------------------
// 8. Main Component: TownDailyNewsModal
// ---------------------------------------------------------------------------

export function TownDailyNewsModal({
  open,
  onClose,
  character,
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
  const [headlineTick, setHeadlineTick] = useState(0);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const shuffleGameBtnRef = useRef<HTMLButtonElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const activeFeaturedPool = useMemo(() => {
    const allowedIds = new Set(
      getCanonicalArcadeRosterIds(EDITION.isPureGame || !EDITION.hasStudyFeatures)
    );
    return EDITION.isPureGame || !EDITION.hasStudyFeatures
      ? FEATURED_ARCADE_GAMES.filter((g) => !g.isCSQuiz && allowedIds.has(g.id))
      : FEATURED_ARCADE_GAMES;
  }, []);

  // Deterministic daily indices
  const dailyGameIndex = useMemo(
    () =>
      hashString(`dongdong_news_game_${snapshot.todayKey}`) %
      activeFeaturedPool.length,
    [snapshot.todayKey, activeFeaturedPool.length]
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
    setHeadlineTick((t) => t + 1);
  }, []);

  // Sync live progress when modal opens or localStorage/window updates
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      return;
    }
    backdropDownRef.current = false;
    refreshLive();
    setGameOffset(0);
    setStudyOffset(0);
    setSecretOffset(0);

    const onSync = () => refreshLive();
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key !== null &&
        ((!ev.key.startsWith('dongdong_') && !ev.key.startsWith('furry_town_')) ||
          ev.key === 'furry_town_settings_v1' ||
          ev.key === 'dongdong_audio_prefs_v1' ||
          ev.key === 'dongdong_world_bgm_v1' ||
          ev.key === 'dongdong_jukebox_mode_v1' ||
          ev.key === 'dongdong_gacha_lighting_v1' ||
          ev.key === 'dongdong_demidovich_ai_cfg_v1')
      ) {
        return;
      }
      refreshLive();
    };
    const onSaveSlotChanged = () => {
      backdropDownRef.current = false;
      refreshLive();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onSync);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onSync);
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, onSync);
    window.addEventListener(ARCADE_META_UPDATED_EVENT, onSync);
    window.addEventListener(MAIN_STORY_CHANGED_EVENT, onSync);
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    window.addEventListener('dongdong:coins-changed', onSync);
    window.addEventListener('dongdong:pet-bond-changed', onSync);
    window.addEventListener('dongdong:photo-album-changed', onSync);
    window.addEventListener('dongdong:equipped-title-changed', onSync);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onSync);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onSync);
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, onSync);
      window.removeEventListener(ARCADE_META_UPDATED_EVENT, onSync);
      window.removeEventListener(MAIN_STORY_CHANGED_EVENT, onSync);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
      window.removeEventListener('dongdong:coins-changed', onSync);
      window.removeEventListener('dongdong:pet-bond-changed', onSync);
      window.removeEventListener('dongdong:photo-album-changed', onSync);
      window.removeEventListener('dongdong:equipped-title-changed', onSync);
    };
  }, [open, refreshLive]);

  // Escape exits fullscreen first, then closes modal cleanly (only when topmost visible dialog)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.defaultPrevented || e.repeat) return;
      if (e.key !== 'Escape') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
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
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  const now = useMemo(() => new Date(), [open, snapshot.todayKey, headlineTick]);
  const formattedDate = useMemo(() => formatChineseDateWithWeekday(now), [now]);
  const issueNumber = useMemo(() => computeIssueNumber(now), [now]);
  const weatherTip = useMemo(() => getTimeOfDayWeatherTip(now), [now]);
  const liveHeadlines = useMemo(() => {
    void headlineTick;
    const playerName =
      character?.nickname?.trim() || loadOrCreateCharacter().nickname;
    return getDynamicTownHeadlines(playerName).slice(0, 2);
  }, [character?.nickname, headlineTick, open]);

  const currentGameIndex =
    (dailyGameIndex + gameOffset) % activeFeaturedPool.length;
  const featuredGame = activeFeaturedPool[currentGameIndex]!;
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
      const step = 1 + Math.floor(Math.random() * Math.max(1, activeFeaturedPool.length - 1));
      return (prev + step) % activeFeaturedPool.length;
    });
  };

  const handleResetTodayGame = () => {
    soundEngine.playClick();
    setGameOffset(0);
    window.requestAnimationFrame(() => {
      const modalEl = modalRef.current;
      const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
      if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) return;
      const active = document.activeElement;
      const dropped =
        !active ||
        active === document.body ||
        active === document.documentElement ||
        !active.isConnected ||
        (active instanceof HTMLButtonElement && active.disabled);
      if (!dropped) return;
      const target = shuffleGameBtnRef.current;
      if (target && target.isConnected) target.focus({ preventScroll: true });
    });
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
  const gameCount = snapshot.arcadeSummary.totalGames;

  const {
    questBoard,
    achSummary,
    passport,
    fortune,
    fishingForecast,
    arcadeSummary,
    dungeonBestGrade,
    keepsakeIds,
  } = snapshot;
  const allBountiesDone =
    questBoard.grandChestClaimed || questBoard.allQuestsClaimed;

  const dailyArcadeTitle = resolveArcadeGameTitle(arcadeSummary.dailyChallenge.gameId);
  const latestKeepsakeName =
    keepsakeIds.length > 0
      ? FRIEND_KEEPSAKES[keepsakeIds[keepsakeIds.length - 1]!]?.name ?? null
      : null;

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
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇日报 · 今日精选' : '东东小镇日报 · 今日精选'}
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      {/* Handcrafted Warm-Oak Outer Frame + Warm Cream Broadsheet Gazette */}
      <div
        ref={modalRef}
        className="px-modal !animate-none !opacity-100 flex max-h-[94dvh] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full w-full max-w-5xl flex-col !bg-[#F8F3E8] !text-[#1f1b16]"
        style={{ backgroundColor: '#F8F3E8', opacity: 1, animation: 'none' }}
      >
        {/* ==================== 1. HANDCRAFTED WARM-OAK PIXEL TOP BAR ==================== */}
        <div className="px-modal-head flex-nowrap items-center justify-between gap-2 px-3.5 py-2 sm:px-5 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-2">
            <PixelUiIcon name="news" size={18} />
            <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              {EDITION.isPureGame ? '福瑞小镇日报' : '东东小镇日报'}
            </h2>
            <span className="hidden shrink-0 font-mono text-[11px] font-bold text-[#f6e6c4]/85 tabular-nums sm:inline">
              NO.{String(issueNumber).padStart(4, '0')} · {formattedDate}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="px-plate hidden items-center gap-1 !py-0.5 text-xs tabular-nums sm:inline-flex">
              <PixelUiIcon name="honey" size={12} />
              <span>{snapshot.honeyCoins}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label={EDITION.isPureGame ? '关闭福瑞小镇日报' : '关闭东东小镇日报'}
              className="px-close"
            >
              <X className="h-4 w-4 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* ==================== 2. WARM CREAM BROADSHEET GAZETTE INTERIOR ==================== */}
        <div className="editorial-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f8f3e8] text-[#1f1b16]">
          {/* Restrained Newspaper Dateline & Masthead Folio Bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-double border-[#cbbda6] bg-[#f1eadc] px-4 py-2 sm:px-5 [@media(max-height:480px)]:py-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5c5346]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1f1b16]">
                <PixelUiIcon name={weatherTip.icon} size={13} />
                <span>{weatherTip.period}</span>
              </span>
              <span className="text-[#cbbda6]" aria-hidden="true">|</span>
              <span className="truncate">{weatherTip.weather}</span>
              <span className="hidden text-[#cbbda6] sm:inline" aria-hidden="true">|</span>
              <span className="hidden shrink-0 font-semibold text-[#8c5a14] sm:inline">
                {passport.equippedTitle.name}
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleActionAndClose(onOpenTrophyHall)}
              disabled={!onOpenTrophyHall}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52] disabled:cursor-default disabled:opacity-65"
            >
              <PixelUiIcon name="trophy" size={13} />
              <span className="tabular-nums">
                成就 {achSummary.unlocked}/{achSummary.total}
              </span>
              {achSummary.unclaimedReady > 0 && (
                <span className="bg-[#b83b3b] px-1.5 py-0.5 text-[11px] font-semibold text-[#faf6ee] tabular-nums">
                  +{achSummary.unclaimedReady}
                </span>
              )}
            </button>
          </div>

          {/* Scrollable Broadsheet Columns */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
            <div className="mx-auto w-full max-w-6xl space-y-4">
              {/* FRONT-PAGE LEAD HEADLINES (Broadsheet Double-Rule Banner) */}
              {liveHeadlines.length > 0 && (
                <section
                  aria-label="小镇头条"
                  className="border-y-2 border-[#1f1b16]/75 bg-[#fffdf8] px-4 py-3"
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[#dfd6c5] pb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="bg-[#b83b3b] px-2 py-0.5 text-[11px] font-bold tracking-widest text-[#faf6ee]">
                        头版要闻
                      </span>
                      <span className="text-xs font-medium text-[#786c5c]">
                        {EDITION.isPureGame ? '福瑞小镇编辑部发稿' : '东东小镇编辑部发稿'}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] font-medium text-[#786c5c] tabular-nums">
                      第 {String(issueNumber).padStart(4, '0')} 期
                    </span>
                  </div>

                  <div
                    className={`grid grid-cols-1 gap-3 ${
                      liveHeadlines.length > 1
                        ? 'md:grid-cols-2 md:divide-x md:divide-[#dfd6c5]'
                        : ''
                    }`}
                  >
                    {liveHeadlines.map((item, idx) => (
                      <article
                        key={`${item.tag}-${idx}`}
                        className={`flex items-start gap-3 ${
                          idx > 0 ? 'border-t border-[#dfd6c5] pt-3 md:border-t-0 md:pt-0 md:pl-4' : ''
                        }`}
                      >
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border border-[#d8cebc] bg-[#f8f3e8]">
                          <PixelUiIcon
                            name={resolveDynamicHeadlineIcon(item.tag)}
                            size={16}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-[11px] font-bold tracking-wide text-[#b83b3b]">
                              [{item.tag}]
                            </span>
                            <h3 className="text-balance text-sm leading-snug font-bold text-[#1f1b16]">
                              {item.title}
                            </h3>
                          </div>
                          <p className="mt-1 text-pretty text-xs leading-relaxed text-[#5c5346]">
                            {item.body}
                          </p>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {/* TOWN DISPATCH STRIP: 4-Column Gazette Briefs */}
              <section className="border border-[#dfd6c5] bg-[#fffdf8]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] bg-[#f1eadc] px-4 py-2">
                  <div className="flex items-center gap-2">
                    <PixelUiIcon name="compass" size={14} />
                    <h3 className="text-[13px] font-bold tracking-wide text-[#1f1b16]">
                      今日小镇简讯
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-[#786c5c]">
                    鱼汛 · 游艺 · 深渊 · 羁绊与农产
                  </span>
                </div>

                <div className="grid grid-cols-1 divide-y divide-[#ebe3d5] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x lg:divide-[#ebe3d5]">
                  {/* Dispatch 1: Daily Fishing Tide Forecast + Crown Giant Fish */}
                  <button
                    type="button"
                    onClick={() => handleJumpAndClose('pond')}
                    disabled={!onJumpZone}
                    className="group flex min-w-0 cursor-pointer flex-col justify-between gap-2 p-3.5 text-left transition-colors hover:bg-[#fcf8ef] sm:border-b sm:border-r sm:border-[#ebe3d5] lg:border-b-0 lg:border-r-0 disabled:cursor-default"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2f5d7c]">
                        <PixelUiIcon name="spring" size={12} />
                        <span>今日鱼汛</span>
                      </span>
                      <span className="bg-[#eaf1f6] px-1.5 py-0.5 text-[11px] font-semibold text-[#2f5d7c]">
                        {fishingForecast.title}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold text-[#1f1b16] group-hover:text-[#1e6b52]">
                        {fishingForecast.featuredSpecies.name}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#5c5346] tabular-nums">
                        <span className="inline-flex items-center gap-0.5 font-medium text-[#8c5a14]">
                          <PixelUiIcon name="crown" size={11} />
                          <span>皇冠 {snapshot.crownFishTotal} 条</span>
                        </span>
                        <span className="text-[#cbbda6]">·</span>
                        <span>稀有 +{Math.round(fishingForecast.rareBiteBoost * 100)}%</span>
                      </div>
                    </div>
                  </button>

                  {/* Dispatch 2: Live Arcade Mastery & Today's Featured Challenge */}
                  <button
                    type="button"
                    onClick={() => handleActionAndClose(onOpenArcade)}
                    disabled={!onOpenArcade}
                    className="group flex min-w-0 cursor-pointer flex-col justify-between gap-2 p-3.5 text-left transition-colors hover:bg-[#fcf8ef] sm:border-b sm:border-[#ebe3d5] lg:border-b-0 disabled:cursor-default"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1e6b52]">
                        <PixelUiIcon name="arcade" size={12} />
                        <span>游艺厅速报</span>
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#8c5a14] tabular-nums">
                        ★ {arcadeSummary.totalStars}/{arcadeSummary.maxStars}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold text-[#1f1b16] group-hover:text-[#1e6b52]">
                        {dailyArcadeTitle}
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1 text-[11px] text-[#5c5346]">
                        <span className="tabular-nums">
                          已玩 {arcadeSummary.playedGames}/{arcadeSummary.totalGames} 款
                        </span>
                        <span
                          className={`font-semibold ${
                            arcadeSummary.dailyChallenge.claimed
                              ? 'text-[#1e6b52]'
                              : arcadeSummary.dailyChallenge.played
                                ? 'text-[#8c5a14]'
                                : 'text-[#786c5c]'
                          }`}
                        >
                          {arcadeSummary.dailyChallenge.claimed
                            ? '已领奖'
                            : arcadeSummary.dailyChallenge.played
                              ? `待领 +${DAILY_ARCADE_CHALLENGE_REWARD}`
                              : '待挑战'}
                        </span>
                      </div>
                    </div>
                  </button>

                  {/* Dispatch 3: Abyss Dungeon Record & Highest Medal */}
                  <button
                    type="button"
                    onClick={() => handleJumpAndClose('dungeon')}
                    disabled={!onJumpZone}
                    className="group flex min-w-0 cursor-pointer flex-col justify-between gap-2 p-3.5 text-left transition-colors hover:bg-[#fcf8ef] sm:border-r sm:border-[#ebe3d5] lg:border-r-0 disabled:cursor-default"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#b83b3b]">
                        <PixelUiIcon name="sword" size={12} />
                        <span>深渊战报</span>
                      </span>
                      <span
                        className={`px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                          dungeonBestGrade
                            ? 'bg-[#2a221b] text-[#f6d98a]'
                            : 'bg-[#f1eadc] text-[#5c5346]'
                        }`}
                      >
                        {dungeonBestGrade ? `最高 ${dungeonBestGrade.grade}` : '待首通'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold text-[#1f1b16] group-hover:text-[#1e6b52]">
                        {dungeonBestGrade
                          ? dungeonBestGrade.label
                          : '三层秘境等待勇者登顶'}
                      </div>
                      <div className="mt-1 truncate text-[11px] text-[#5c5346] tabular-nums">
                        {snapshot.dungeonClearCount > 0
                          ? `通关 ${snapshot.dungeonClearCount} 次${
                              snapshot.dungeonBestTimeLabel
                                ? ` · 最佳 ${snapshot.dungeonBestTimeLabel}`
                                : ''
                            }`
                          : '前往地牢赢取 S+/S/A/B 勋章'}
                      </div>
                    </div>
                  </button>

                  {/* Dispatch 4: 7-Friend Lv.5 Keepsakes & Fresh Crop Stock */}
                  <button
                    type="button"
                    onClick={() => handleJumpAndClose('farm')}
                    disabled={!onJumpZone}
                    className="group flex min-w-0 cursor-pointer flex-col justify-between gap-2 p-3.5 text-left transition-colors hover:bg-[#fcf8ef] disabled:cursor-default"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1e6b52]">
                        <PixelUiIcon name="heart" size={12} />
                        <span>信物与农产</span>
                      </span>
                      <span className="bg-[#e6f2ec] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#175440] tabular-nums">
                        信物 {keepsakeIds.length}/{FRIEND_BOND_IDS.length}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold text-[#1f1b16] group-hover:text-[#1e6b52]">
                        {latestKeepsakeName
                          ? `已藏「${latestKeepsakeName}」等`
                          : '7 位亲友 Lv.5 信物待收集'}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#5c5346]">
                        <PixelUiIcon name="honey" size={11} />
                        <span className="tabular-nums">鲜菜 {snapshot.freshCropStock} 份</span>
                        <span className="text-[#cbbda6]">·</span>
                        <span className="truncate">厨房可烹便当</span>
                      </div>
                    </div>
                  </button>
                </div>
              </section>

              {/* MAIN BROADSHEET FOLD: Featured Arcade Game (Left) + Study / Adventure Column (Right) */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* ---------- TODAY'S FEATURED ARCADE GAME SPOTLIGHT ---------- */}
                <section className="flex flex-col border border-[#dfd6c5] bg-[#fffdf8] p-4 lg:col-span-7">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-double border-[#cbbda6] pb-2">
                    <div className="flex items-center gap-2">
                      <PixelUiIcon name="arcade" size={16} />
                      <h3 className="text-sm font-bold text-[#1f1b16] sm:text-base">
                        今日主打电玩推荐
                      </h3>
                      <span className="text-[11px] font-medium text-[#786c5c] tabular-nums">
                        · 共 {gameCount} 款
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!isTodaysGamePick && (
                        <button
                          type="button"
                          onClick={handleResetTodayGame}
                          className="inline-flex cursor-pointer items-center gap-1 border border-[#d8cebc] bg-[#f8f3e8] px-2.5 py-1 text-[11px] font-medium text-[#5c5346] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                          title="回到今日头条推荐"
                        >
                          <PixelUiIcon name="clock" size={11} />
                          <span>回到头版</span>
                        </button>
                      )}
                      <button
                        ref={shuffleGameBtnRef}
                        type="button"
                        onClick={handleShuffleGame}
                        className="inline-flex cursor-pointer items-center gap-1 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1 text-[11px] font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                      >
                        <PixelUiIcon name="sparkle" size={12} />
                        <span>换一款</span>
                      </button>
                    </div>
                  </div>

                  {/* Game Feature Article */}
                  <div className="flex flex-1 flex-col justify-between gap-3.5">
                    <div className="flex items-start gap-4">
                      <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center border border-[#1f1b16] bg-[#231d17] sm:h-20 sm:w-20">
                        <PixelArcadeCartridgeIcon
                          id={resolveFeaturedArcadeIconId(featuredGame.id)}
                          size={30}
                          className="!h-11 !w-11"
                        />
                        <span className="mt-1 font-mono text-[11px] font-semibold text-[#f3dfb0] tabular-nums">
                          #{String(currentGameIndex + 1).padStart(2, '0')}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold ${
                              isTodaysGamePick
                                ? 'bg-[#b83b3b] text-[#faf6ee]'
                                : 'bg-[#f1eadc] text-[#5c5346]'
                            }`}
                          >
                            {isTodaysGamePick ? '今日头版主打' : '试阅推荐'}
                          </span>
                          <span className="text-xs font-semibold text-[#8c5a14]">
                            {featuredGame.genre}
                          </span>
                          <span className="hidden text-[11px] text-[#786c5c] sm:inline">
                            · {featuredGame.difficulty}
                          </span>
                        </div>

                        <h4 className="text-lg leading-snug font-bold text-[#1f1b16] sm:text-xl">
                          {featuredGame.title}
                        </h4>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-[#4a4238]">
                          {featuredGame.desc}
                        </p>
                      </div>
                    </div>

                    {/* Editorial Pull-Quote Tip */}
                    <p className="border-l-2 border-[#8c5a14] bg-[#f8f3e8] px-3 py-2 text-xs leading-relaxed text-[#4a4238]">
                      <span className="font-bold text-[#8c5a14]">编辑攻略：</span>
                      {featuredGame.tip}
                    </p>

                    {/* Primary & Secondary CTAs */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleActionAndClose(onOpenArcade)}
                        className="inline-flex min-w-[180px] flex-1 cursor-pointer items-center justify-center gap-1.5 bg-[#1e6b52] px-4 py-2 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440] sm:text-[13px]"
                      >
                        <PixelUiIcon name="play" size={14} />
                        <span>前往游艺厅开玩</span>
                      </button>

                      {featuredGame.directZone && onJumpZone && (
                        <button
                          type="button"
                          onClick={() => handleJumpAndClose(featuredGame.directZone!)}
                          className="inline-flex cursor-pointer items-center gap-1.5 border border-[#d8cebc] bg-[#fffdf8] px-3.5 py-2 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                        >
                          <PixelUiIcon name="compass" size={13} />
                          <span>直达入口</span>
                        </button>
                      )}

                      {!EDITION.isPureGame && featuredGame.isCSQuiz && onOpenCSQuiz && (
                        <button
                          type="button"
                          onClick={() => handleActionAndClose(onOpenCSQuiz)}
                          className="inline-flex cursor-pointer items-center gap-1.5 border border-[#d8cebc] bg-[#fffdf8] px-3.5 py-2 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                        >
                          <PixelUiIcon name="book" size={13} />
                          <span>直达刷题擂台</span>
                        </button>
                      )}
                    </div>
                  </div>
                </section>

                {/* ---------- TODAY'S STUDY OR PURE-GAME ADVENTURE DIGEST COLUMN ---------- */}
                {EDITION.hasStudyFeatures ? (
                  <section className="flex flex-col border border-[#dfd6c5] bg-[#fffdf8] p-4 lg:col-span-5">
                    <div className="mb-3 flex items-center justify-between gap-2 border-b-2 border-double border-[#cbbda6] pb-2">
                      <div className="flex items-center gap-2">
                        <PixelUiIcon name="books" size={16} />
                        <h3 className="text-sm font-bold text-[#1f1b16] sm:text-base">
                          今日计科学习专栏
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={handleNextStudyTip}
                        className="inline-flex cursor-pointer items-center gap-1 border border-[#d8cebc] bg-[#fffdf8] px-2 py-1 text-[11px] font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52] tabular-nums"
                      >
                        <PixelUiIcon name="book" size={11} />
                        <span>
                          换考点 ({currentStudyIndex + 1}/{DAILY_CS_REVIEW_TIPS.length})
                        </span>
                      </button>
                    </div>

                    {/* Clean Broadsheet Ledger Metrics */}
                    <div className="mb-3 grid grid-cols-3 divide-x divide-[#dfd6c5] border-y border-[#dfd6c5] bg-[#f8f3e8] py-2 text-center">
                      <div className="px-2">
                        <div className="text-base leading-tight font-bold text-[#8c5a14] tabular-nums">
                          {resourceCount}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-[#786c5c]">
                          公开资料
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="text-base leading-tight font-bold text-[#2f5d7c] tabular-nums">
                          {noteCount}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-[#786c5c]">
                          学习笔记
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="text-base leading-tight font-bold text-[#1e6b52] tabular-nums">
                          100
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-[#786c5c]">
                          期末真题
                        </div>
                      </div>
                    </div>

                    {/* Rotating Daily CS Review Brief */}
                    <div className="mb-3.5 flex-1 space-y-2 border border-[#e3dac9] bg-[#f8f3e8] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1 bg-[#e6f2ec] px-2 py-0.5 text-[11px] font-semibold text-[#175440]">
                          <PixelUiIcon name="book" size={11} />
                          <span>{currentCSReview.subject}</span>
                        </span>
                        <span className="text-[11px] font-medium text-[#786c5c]">
                          每日核心速记
                        </span>
                      </div>
                      <h4 className="text-[13.5px] font-bold text-[#1f1b16]">
                        {currentCSReview.headline}
                      </h4>
                      <p className="text-xs leading-relaxed text-[#4a4238]">
                        {currentCSReview.summary}
                      </p>
                      <div className="break-words border-l-2 border-[#1e6b52] bg-[#fffdf8] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[#1f1b16]">
                        {currentCSReview.formula}
                      </div>
                      <p className="text-xs font-medium text-[#b83b3b]">
                        {currentCSReview.pitfall}
                      </p>
                    </div>

                    {/* 4 Direct Study Actions */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleActionAndClose(onOpenCSQuiz)}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 bg-[#1e6b52] px-2.5 py-1.5 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                      >
                        <PixelUiIcon name="book" size={13} />
                        <span>100题刷题擂台</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleActionAndClose(onOpenPomodoro)}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                      >
                        <PixelUiIcon name="clock" size={13} />
                        <span>番茄自习室</span>
                      </button>
                      <Link
                        to="/resources"
                        onClick={() => {
                          soundEngine.playClick();
                          onClose();
                        }}
                        className="inline-flex items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                      >
                        <PixelUiIcon name="books" size={13} />
                        <span>逛书架资料库</span>
                      </Link>
                      <Link
                        to="/notes"
                        onClick={() => {
                          soundEngine.playClick();
                          onClose();
                        }}
                        className="inline-flex items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                      >
                        <PixelUiIcon name="notes" size={13} />
                        <span>读学习笔记</span>
                      </Link>
                    </div>
                  </section>
                ) : (
                  <section className="flex flex-col border border-[#dfd6c5] bg-[#fffdf8] p-4 lg:col-span-5">
                    <div className="mb-3 flex items-center justify-between gap-2 border-b-2 border-double border-[#cbbda6] pb-2">
                      <div className="flex items-center gap-2">
                        <PixelUiIcon name="trophy" size={16} />
                        <h3 className="text-sm font-bold text-[#1f1b16] sm:text-base">
                          福瑞小镇探险速报
                        </h3>
                      </div>
                      <span className="text-[11px] font-medium text-[#786c5c]">
                        {EDITION.isSteam
                          ? 'Steam 纯净游戏版'
                          : EDITION.isPureGame
                            ? '纯净游戏版'
                            : EDITION.versionLabel}
                      </span>
                    </div>

                    {/* Clean Adventure Collection Metrics */}
                    <div className="mb-3 grid grid-cols-3 divide-x divide-[#dfd6c5] border-y border-[#dfd6c5] bg-[#f8f3e8] py-2 text-center">
                      <div className="px-2">
                        <div className="text-base leading-tight font-bold text-[#8c5a14] tabular-nums">
                          {achSummary.unlocked}/{achSummary.total}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-[#786c5c]">
                          已解锁成就
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="text-base leading-tight font-bold text-[#2f5d7c] tabular-nums">
                          {snapshot.fishSpeciesUnlocked}/{FISH_SPECIES.length}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-[#786c5c]">
                          鱼类图鉴
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="text-base leading-tight font-bold text-[#1e6b52] tabular-nums">
                          {snapshot.gachaUniqueUnlocked}/{GACHA_ITEMS.length}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-[#786c5c]">
                          扭蛋手办
                        </div>
                      </div>
                    </div>

                    <div className="mb-3.5 flex-1 border border-[#e3dac9] bg-[#f8f3e8] px-3 py-2.5 text-xs leading-relaxed font-medium text-[#4a4238] tabular-nums">
                      星穹星座 {snapshot.starsDiscovered}/{STAR_CONSTELLATIONS.length} · 冒险段位 {passport.rank} 级 · 萌宠 Lv.{passport.petLevel}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleActionAndClose(onOpenTrophyHall)}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 bg-[#1e6b52] px-2.5 py-1.5 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                      >
                        <PixelUiIcon name="trophy" size={13} />
                        <span>{EDITION.isPureGame ? '全镇成就殿堂' : '全站成就殿堂'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleActionAndClose(onOpenQuests)}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                      >
                        <PixelUiIcon name="notes" size={13} />
                        <span>每日悬赏板</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleActionAndClose(onOpenFortune)}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                      >
                        <PixelUiIcon name="fortune" size={13} />
                        <span>每日幸运转盘</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleActionAndClose(onOpenArcade)}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                      >
                        <PixelUiIcon name="arcade" size={13} />
                        <span>福瑞游艺厅</span>
                      </button>
                    </div>
                  </section>
                )}
              </div>

              {/* ---------- 4. LIVE DAILY CHECKLIST & TOWN PROGRESS ---------- */}
              <section className="border border-[#dfd6c5] bg-[#fffdf8] p-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-2">
                  <div className="flex items-center gap-2">
                    <PixelUiIcon name="notes" size={15} />
                    <h3 className="text-sm font-bold text-[#1f1b16] sm:text-base">
                      今日打卡清单
                    </h3>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="h-1.5 w-24 overflow-hidden bg-[#dfd6c5] sm:w-32">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${Math.max(4, dailyPct)}%`,
                          backgroundColor:
                            dailyDoneCount === dailyTotalCount ? '#1e6b52' : '#8c5a14',
                        }}
                      />
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#5c5346] tabular-nums">
                      {dailyDoneCount}/{dailyTotalCount} ({dailyPct}%)
                    </span>
                  </div>
                </div>

                {/* Checklist Items Grid */}
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {/* Item 1: Daily Fortune Shrine */}
                  <div
                    className={`flex items-center justify-between gap-3 border p-3 transition-colors ${
                      fortune.checkedInToday
                        ? 'border-[#b7d6c8] bg-[#f2f8f5]'
                        : 'border-[#dfd6c5] bg-[#fcfaf4]'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <div
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border ${
                          fortune.checkedInToday
                            ? 'border-[#1e6b52] bg-[#e6f2ec]'
                            : 'border-[#d8cebc] bg-[#f1eadc]'
                        }`}
                      >
                        <PixelUiIcon
                          name={fortune.checkedInToday ? 'check' : 'fortune'}
                          size={14}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13px] font-bold text-[#1f1b16]">
                            每日神龛求签 &amp; 幸运转盘
                          </span>
                          {fortune.streakDays > 0 && (
                            <span className="bg-[#f9f1de] px-1.5 py-0.5 text-[11px] font-semibold text-[#8c5a14] tabular-nums">
                              连签 {fortune.streakDays} 天
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[#5c5346]">
                          {fortune.checkedInToday
                            ? `已抽「${fortune.todayLotTitle ?? '吉祥签'}」`
                            : '免费抽签 +20 蜜罐币起'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleActionAndClose(onOpenFortune)}
                      className={`shrink-0 cursor-pointer px-2.5 py-1 text-xs font-semibold transition-colors ${
                        fortune.checkedInToday && fortune.spunWheelToday
                          ? 'border border-[#d8cebc] bg-[#fffdf8] text-[#5c5346] hover:border-[#1e6b52] hover:text-[#1e6b52]'
                          : 'bg-[#1e6b52] text-[#faf6ee] hover:bg-[#175440]'
                      }`}
                    >
                      {fortune.checkedInToday && fortune.spunWheelToday
                        ? '查看签文'
                        : '前往求签'}
                    </button>
                  </div>

                  {/* Item 2: Daily Guild Bounties (4 quests) */}
                  <div
                    className={`flex items-center justify-between gap-3 border p-3 transition-colors ${
                      allBountiesDone
                        ? 'border-[#b7d6c8] bg-[#f2f8f5]'
                        : 'border-[#dfd6c5] bg-[#fcfaf4]'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <div
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border ${
                          allBountiesDone
                            ? 'border-[#1e6b52] bg-[#e6f2ec]'
                            : 'border-[#d8cebc] bg-[#f1eadc]'
                        }`}
                      >
                        <PixelUiIcon
                          name={allBountiesDone ? 'check' : 'notes'}
                          size={14}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13px] font-bold text-[#1f1b16] tabular-nums">
                            公会每日悬赏 ({questBoard.claimedCount}/{questBoard.quests.length})
                          </span>
                          {questBoard.readyToClaimCount > 0 && (
                            <span className="bg-[#b83b3b] px-1.5 py-0.5 text-[11px] font-semibold text-[#faf6ee] tabular-nums">
                              {questBoard.readyToClaimCount} 项待领
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {questBoard.quests.map((q) => (
                            <span
                              key={q.id}
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-medium ${
                                q.claimed
                                  ? 'bg-[#e6f2ec] text-[#175440]'
                                  : q.completed
                                    ? 'bg-[#f9f1de] text-[#8c5a14]'
                                    : 'bg-[#f1eadc] text-[#5c5346]'
                              }`}
                            >
                              <PixelUiIcon name={q.claimed ? 'check' : 'star'} size={10} />
                              <span>{q.def.jumpLabel}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleActionAndClose(onOpenQuests)}
                      className={`shrink-0 cursor-pointer px-2.5 py-1 text-xs font-semibold transition-colors ${
                        allBountiesDone && !questBoard.grandChestClaimable
                          ? 'border border-[#d8cebc] bg-[#fffdf8] text-[#5c5346] hover:border-[#1e6b52] hover:text-[#1e6b52]'
                          : 'bg-[#1e6b52] text-[#faf6ee] hover:bg-[#175440]'
                      }`}
                    >
                      {questBoard.readyToClaimCount > 0 ? '去领赏金' : '打开悬赏'}
                    </button>
                  </div>

                  {/* Item 3: Patrol NPC Daily Greeting Gift */}
                  <div
                    className={`flex items-center justify-between gap-3 border p-3 transition-colors ${
                      snapshot.npcGiftClaimedToday
                        ? 'border-[#b7d6c8] bg-[#f2f8f5]'
                        : 'border-[#dfd6c5] bg-[#fcfaf4]'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <div
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border ${
                          snapshot.npcGiftClaimedToday
                            ? 'border-[#1e6b52] bg-[#e6f2ec]'
                            : 'border-[#d8cebc] bg-[#f1eadc]'
                        }`}
                      >
                        <PixelUiIcon
                          name={snapshot.npcGiftClaimedToday ? 'check' : 'paw'}
                          size={14}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[#1f1b16]">
                          巡游 NPC 每日见面礼 (+10 蜜罐币)
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[#5c5346]">
                          {snapshot.npcGiftClaimedToday
                            ? '今日见面礼已领'
                            : '户外点击巡游 NPC 领取'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJumpAndClose('yard')}
                      className={`shrink-0 cursor-pointer px-2.5 py-1 text-xs font-semibold transition-colors ${
                        snapshot.npcGiftClaimedToday
                          ? 'border border-[#d8cebc] bg-[#fffdf8] text-[#5c5346] hover:border-[#1e6b52] hover:text-[#1e6b52]'
                          : 'bg-[#1e6b52] text-[#faf6ee] hover:bg-[#175440]'
                      }`}
                    >
                      {snapshot.npcGiftClaimedToday ? '已领取' : '去庭院寻访'}
                    </button>
                  </div>

                  {/* Item 4: Sunroom Matcha Afternoon Tea */}
                  <div
                    className={`flex items-center justify-between gap-3 border p-3 transition-colors ${
                      snapshot.sunroomTeaClaimedToday
                        ? 'border-[#b7d6c8] bg-[#f2f8f5]'
                        : 'border-[#dfd6c5] bg-[#fcfaf4]'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <div
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border ${
                          snapshot.sunroomTeaClaimedToday
                            ? 'border-[#1e6b52] bg-[#e6f2ec]'
                            : 'border-[#d8cebc] bg-[#f1eadc]'
                        }`}
                      >
                        <PixelUiIcon
                          name={snapshot.sunroomTeaClaimedToday ? 'check' : 'spring'}
                          size={14}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[#1f1b16]">
                          星穹展馆抹茶下午茶 (+8 蜜罐币)
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[#5c5346]">
                          {snapshot.sunroomTeaClaimedToday
                            ? '今日下午茶已享用 · 可在茶座继续赏星'
                            : '前往星穹观星展馆茶座品茶'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJumpAndClose('sunroom')}
                      className={`shrink-0 cursor-pointer px-2.5 py-1 text-xs font-semibold transition-colors ${
                        snapshot.sunroomTeaClaimedToday
                          ? 'border border-[#d8cebc] bg-[#fffdf8] text-[#5c5346] hover:border-[#1e6b52] hover:text-[#1e6b52]'
                          : 'bg-[#1e6b52] text-[#faf6ee] hover:bg-[#175440]'
                      }`}
                    >
                      {snapshot.sunroomTeaClaimedToday ? '已享用' : '去观星展馆'}
                    </button>
                  </div>
                </div>
              </section>

              {/* ---------- 5. TOWN HIDDEN SECRETS (Broadsheet Back-Page Column) ---------- */}
              <section className="border border-[#dfd6c5] bg-[#fffdf8] p-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-2">
                  <div className="flex items-center gap-2">
                    <PixelUiIcon name="sparkle" size={15} />
                    <h3 className="text-sm font-bold text-[#1f1b16] sm:text-base">
                      小镇彩蛋风物志
                    </h3>
                  </div>
                  <div
                    role="tablist"
                    aria-label="小镇彩蛋风物志条目切换"
                    onKeyDown={(e) => {
                      if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
                      if (e.altKey || e.ctrlKey || e.metaKey) return;
                      const count = TOWN_SECRET_ENTRIES.length;
                      if (count === 0) return;
                      const tabs = Array.from(
                        e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
                      );
                      const focusedIdx = tabs.findIndex((btn) => btn === document.activeElement);
                      const curIdx = focusedIdx >= 0 ? focusedIdx : currentSecretIndex;
                      let nextIdx: number | null = null;
                      if (e.key === 'ArrowRight') {
                        nextIdx = (curIdx + 1) % count;
                      } else if (e.key === 'ArrowLeft') {
                        nextIdx = (curIdx - 1 + count) % count;
                      } else if (e.key === 'Home') {
                        nextIdx = 0;
                      } else if (e.key === 'End') {
                        nextIdx = count - 1;
                      }
                      if (nextIdx === null) return;
                      e.preventDefault();
                      e.stopPropagation();
                      handleSelectSecret(nextIdx);
                      tabs[nextIdx]?.focus({ preventScroll: true });
                    }}
                    className="inline-flex flex-wrap items-center gap-1"
                  >
                    {TOWN_SECRET_ENTRIES.map((entry, idx) => {
                      const active = idx === currentSecretIndex;
                      return (
                        <button
                          key={entry.id}
                          id={`news-secret-tab-${entry.id}`}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          aria-controls="news-secret-panel"
                          aria-label={entry.title}
                          tabIndex={active ? 0 : -1}
                          data-active={active ? 'true' : undefined}
                          onClick={() => handleSelectSecret(idx)}
                          title={entry.title}
                          className={`px-tab !px-2 !py-1 transition-colors ${
                            active
                              ? '!bg-[#1e6b52] !bg-none !text-[#faf6ee]'
                              : '!bg-[#f8f3e8] !bg-none !text-[#5c5346] hover:!bg-[#efe8da]'
                          }`}
                        >
                          <PixelUiIcon name={entry.icon} size={13} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  id="news-secret-panel"
                  role="tabpanel"
                  aria-labelledby={`news-secret-tab-${currentSecret.id}`}
                  className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <PixelUiIcon name={currentSecret.icon} size={15} />
                      <h4 className="text-[14px] font-bold text-[#1f1b16]">
                        {currentSecret.title}
                      </h4>
                      <span className="bg-[#f1eadc] px-2 py-0.5 text-[11px] font-semibold text-[#8c5a14]">
                        {currentSecret.tag}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#4a4238]">
                      {currentSecret.body}
                    </p>
                    <p className="text-[11px] text-[#786c5c]">{currentSecret.hint}</p>
                  </div>

                  {currentSecret.jumpZone && onJumpZone && (
                    <button
                      type="button"
                      onClick={() => handleJumpAndClose(currentSecret.jumpZone!)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start border border-[#d8cebc] bg-[#fffdf8] px-3 py-1.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52] sm:self-center"
                    >
                      <PixelUiIcon name="compass" size={13} />
                      <span>{currentSecret.jumpLabel ?? '前往探索'}</span>
                    </button>
                  )}
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
