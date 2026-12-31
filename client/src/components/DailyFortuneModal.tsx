import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { EDITION } from '../lib/editionConfig';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { soundEngine } from '../lib/sound';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import {
  activateDailyFortuneBlessing,
  GAMEPLAY_LOOP_CHANGED_EVENT,
  getActiveDailyFortuneBlessing,
  type DailyFortuneBlessingDef,
  type DailyFortuneBlessingId,
} from '../lib/townGameplayLoop';
import {
  drawPixelfxEffect,
  type PixelfxEffectEntity,
} from '../lib/pixelfxKineticVfx';

// ---------------------------------------------------------------------------
// 1. Types & Constants
// ---------------------------------------------------------------------------

export interface DailyFortuneModalProps {
  open: boolean;
  onClose: () => void;
}

export type FortuneTier = 'supreme' | 'great' | 'good' | 'cozy';

export interface FortuneSlip {
  readonly id: string;
  readonly number: string;
  readonly tier: FortuneTier;
  readonly tierLabel: string;
  readonly title: string;
  readonly yi: string;
  readonly ji: string;
  readonly luckyColor: {
    readonly name: string;
    readonly hex: string;
  };
  readonly message: string;
}

interface DailyFortuneStorageState {
  lastFreeDate: string | null;
  lastFreeSpinDate: string | null;
  extraSpinsDate: string | null;
  extraSpinsUsed: number;
  streakDays: number;
  todayLot: FortuneSlip | null;
  totalSpins: number;
  pendingWheelCoins?: number;
  pendingWheelLabel?: string;
}

interface WheelWedge {
  readonly id: string;
  readonly shortLabel: string;
  readonly fullLabel: string;
  readonly coins: number;
  readonly weight: number;
  readonly bgColor: string;
  readonly rimColor: string;
  readonly textColor: string;
  readonly isJackpot?: boolean;
}

interface PixelConfetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  isStar: boolean;
}

interface PendingSpin {
  startAngle: number;
  targetAngle: number;
  startTime: number;
  durationMs: number;
  winner: WheelWedge;
  winnerIndex: number;
}

export const DAILY_FORTUNE_STORAGE_KEY = 'dongdong_daily_fortune_v1';
const BASE_CHECKIN_REWARD = 20;
const STREAK_BONUS_PER_DAY = 5;
const MAX_STREAK_BONUS_DAYS = 5;
const EXTRA_SPIN_COST = 24;
const MAX_EXTRA_SPINS_PER_DAY = 3;
const WHEEL_SIZE = 300;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const WHEEL_OUTER_RADIUS = 126;
const WHEEL_INNER_RADIUS = 114;
const TWO_PI = Math.PI * 2;

const TIER_STYLES: Readonly<
  Record<
    FortuneTier,
    {
      icon: PixelUiIconName;
      cleanLabel: string;
      badgeBg: string;
      badgeText: string;
      badgeBorder: string;
      cardBorder: string;
      headerBg: string;
      accent: string;
    }
  >
> = {
  supreme: {
    icon: 'crown',
    cleanLabel: '欧皇上上签',
    badgeBg: '#fef08a',
    badgeText: '#78350f',
    badgeBorder: '#2a170b',
    cardBorder: '#2a170b',
    headerBg: '#b45309',
    accent: '#b45309',
  },
  great: {
    icon: 'sparkle',
    cleanLabel: '福瑞大吉',
    badgeBg: '#fecdd3',
    badgeText: '#881337',
    badgeBorder: '#2a170b',
    cardBorder: '#2a170b',
    headerBg: '#be123c',
    accent: '#be123c',
  },
  good: {
    icon: 'spring',
    cleanLabel: '顺心小吉',
    badgeBg: '#bbf7d0',
    badgeText: '#14532d',
    badgeBorder: '#2a170b',
    cardBorder: '#2a170b',
    headerBg: '#15803d',
    accent: '#15803d',
  },
  cozy: {
    icon: 'paw',
    cleanLabel: '萌爪中吉',
    badgeBg: '#bae6fd',
    badgeText: '#0c4a6e',
    badgeBorder: '#2a170b',
    cardBorder: '#2a170b',
    headerBg: '#0369a1',
    accent: '#0369a1',
  },
};

const BLESSING_ICON_MAP: Readonly<Record<DailyFortuneBlessingId, PixelUiIconName>> = {
  farm_star: 'spring',
  fishing_tide: 'compass',
  kitchen_hearth: 'firework',
  arcade_luck: 'arcade',
};

// ---------------------------------------------------------------------------
// 2. 20 Curated Cozy Chinese Programmer / Student / Furry Fortune Slips
// ---------------------------------------------------------------------------

const FORTUNE_SLIPS: readonly FortuneSlip[] = [
  // 欧皇上上签 (4)
  {
    id: 'supreme_01',
    number: '第一签',
    tier: 'supreme',
    tierLabel: '欧皇上上签',
    title: EDITION.isPureGame ? '地牢一发爆神装' : '一次编译零报错',
    yi: EDITION.isPureGame
      ? '宜去空洞地牢刷宝箱、宜去樱花温泉泡汤'
      : '宜刷一道动态规划、宜去樱花温泉泡汤',
    ji: EDITION.isPureGame
      ? '忌忘带药水硬闯深层、忌在骗子酒馆硬刚'
      : '忌通宵改Bug不备份、忌在骗子酒馆硬刚',
    luckyColor: { name: '蜜糖琥珀金', hex: '#f59e0b' },
    message: EDITION.isPureGame
      ? '今天你的手感像满级绒谷灵泉一样在线，下地牢与钓传说鱼都会顺到像开了加速Buff！'
      : '今天你的灵感像满级绒谷灵泉一样涌出，写代码与复习都会顺到像开了加速Buff！',
  },
  {
    id: 'supreme_02',
    number: '第二签',
    tier: 'supreme',
    tierLabel: '欧皇上上签',
    title: '锦鲤跃出像素湖',
    yi: '宜去湖边甩两竿、宜去风语酒馆转扭蛋试手气',
    ji: EDITION.isPureGame
      ? '忌自我内耗、忌钓到大鱼前松手断线'
      : '忌自我内耗、忌把未保存的文档随手关掉',
    luckyColor: { name: '星穹灿金色', hex: '#eab308' },
    message: '隐藏款与传说鱼都在悄悄向你招手，今天敢于迈出的那一步会有意外惊喜哦！',
  },
  {
    id: 'supreme_03',
    number: '第三签',
    tier: 'supreme',
    tierLabel: '欧皇上上签',
    title: EDITION.isPureGame ? '福狐衔来金星徽' : '福狐衔来满分卷',
    yi: EDITION.isPureGame
      ? '宜挑战最难的秘境委托、宜奖励自己一杯热奶茶'
      : '宜攻克最难的实验/大作业、宜奖励自己一杯热奶茶',
    ji: EDITION.isPureGame
      ? '忌饿着肚子出门探险、忌错过夜市限定美食'
      : '忌拖延到死线前十分钟、忌空腹熬夜肝代码',
    luckyColor: { name: '晚霞绯红', hex: '#ef4444' },
    message: EDITION.isPureGame
      ? '福瑞小镇的福瑞小狐狸为你盖上欧皇印章：再棘手的冒险都会迎刃而解，安心往前冲吧！'
      : '东东小屋的福瑞小狐狸为你盖上欧皇印章：难题终会迎刃而解，安心往前冲吧！',
  },
  {
    id: 'supreme_04',
    number: '第四签',
    tier: 'supreme',
    tierLabel: '欧皇上上签',
    title: '双倍幸运星降临',
    yi: EDITION.isPureGame
      ? '宜在厨房烤一盘金焦糖派、宜给农场金南瓜浇浇水'
      : '宜分享一个酷炫作品、宜给农场金南瓜浇浇水',
    ji: EDITION.isPureGame
      ? '忌在烘焙火候最旺时走神、忌忘记伸懒腰喝温水'
      : '忌在生产环境盲改配置、忌忘记伸懒腰喝温水',
    luckyColor: { name: '极光紫晶', hex: '#8b5cf6' },
    message: EDITION.isPureGame
      ? '你积累的每一次用心探索都在今天连成星河，保持松弛感就是最好的好运催化剂！'
      : '你积累的每一次认真思考都在今天连成星河，保持松弛感就是最好的好运催化剂！',
  },

  // 福瑞大吉 (6)
  {
    id: 'great_01',
    number: '第五签',
    tier: 'great',
    tierLabel: '福瑞大吉',
    title: '柴犬叼来好消息',
    yi: EDITION.isPureGame
      ? '宜给萌宠梳毛喂零食、宜和朋友来局像素五子棋'
      : '宜整理笔记做复盘、宜和朋友来局像素五子棋',
    ji: EDITION.isPureGame
      ? '忌顾着钓鱼忘了吃午饭、忌在同一关硬磕两小时不歇'
      : '忌边吃泡面边敲键盘、忌对一道题死磕两小时不歇',
    luckyColor: { name: '柴柴烤吐司', hex: '#d97706' },
    message: EDITION.isPureGame
      ? '摇着卷尾巴的小柴犬告诉你：放轻松去享受旅途，今天每走一小步都很值得鼓掌！'
      : '摇着卷尾巴的小柴犬告诉你：先完成再完美，今天每走一小步都很值得鼓掌！',
  },
  {
    id: 'great_02',
    number: '第六签',
    tier: 'great',
    tierLabel: '福瑞大吉',
    title: '樱花汤泉暖意浓',
    yi: EDITION.isPureGame
      ? '宜听八音盒慢逛小镇、宜去露天温泉看一场星云'
      : '宜听轻音乐写文档、宜去露天温泉看一场星云',
    ji: EDITION.isPureGame
      ? '忌深夜贪玩忘记早睡、忌把宝贝战利品塞错背包'
      : '忌熬夜刷短视频到两点、忌给变量乱起名字 a1/a2',
    luckyColor: { name: '汤泉樱花粉', hex: '#f472b6' },
    message: '疲惫时记得把自己泡进温柔的时光里，慢下来不是落后，是在偷偷蓄满大招能量！',
  },
  {
    id: 'great_03',
    number: '第七签',
    tier: 'great',
    tierLabel: '福瑞大吉',
    title: '柯基踏雪寻新芽',
    yi: EDITION.isPureGame
      ? '宜先清一轮小镇日常委托、宜去空洞地牢刷两把金币'
      : '宜拆解大任务成小清单、宜去空洞地牢刷两把金币',
    ji: EDITION.isPureGame
      ? '忌一口气同时接十个悬赏、忌没检查背包就冲进深层'
      : '忌一口气同时开十个分支、忌在没写注释前就重构',
    luckyColor: { name: '春芽嫩绿', hex: '#22c55e' },
    message: '短腿小柯基也能翻过整座山坡，只要按自己的节奏踏踏实实往前跑就好啦！',
  },
  {
    id: 'great_04',
    number: '第八签',
    tier: 'great',
    tierLabel: '福瑞大吉',
    title: '夜宵拉面加溏心',
    yi: EDITION.isPureGame
      ? '宜去拉面摊点碗招牌叉烧面、宜早早收获农场熟透的作物'
      : '宜和同好交流新想法、宜早早提交一份清爽的Commit',
    ji: EDITION.isPureGame
      ? '忌还没看清风向就盲目出竿、忌在酒馆立太夸张的Flag'
      : '忌忘了 git pull 就强推、忌在群里立太夸张的Flag',
    luckyColor: { name: '暖灯橘红', hex: '#f97316' },
    message: '生活就像夜市那碗热气腾腾的豚骨拉面，认真对待当下，就会尝到满满的幸福感！',
  },
  {
    id: 'great_05',
    number: '第九签',
    tier: 'great',
    tierLabel: '福瑞大吉',
    title: '猫咪踩奶出奇迹',
    yi: EDITION.isPureGame
      ? '宜重新布置小屋家具混搭、宜在小屋听黑胶唱片发会儿呆'
      : '宜优化一段旧代码、宜在小屋听黑胶唱片发会儿呆',
    ji: EDITION.isPureGame
      ? '忌看都不看就乱喝神秘药水、忌把蜂蜜汽水当水喝一整天'
      : '忌盲目照搬看不懂的脚本、忌把咖啡当水喝一整天',
    luckyColor: { name: '奶油杏色', hex: '#fbbf24' },
    message: EDITION.isPureGame
      ? '呼噜呼噜的小猫正趴在你的毛毯旁守护你，今天卡关的地方很快就会灵光乍现！'
      : '呼噜呼噜的小猫正趴在你的键盘旁守护你，今天卡壳的地方很快就会灵光乍现！',
  },
  {
    id: 'great_06',
    number: '第十签',
    tier: 'great',
    tierLabel: '福瑞大吉',
    title: '银狼踏月见星光',
    yi: EDITION.isPureGame
      ? '宜静心钻研一道三星新菜谱、宜把小屋家具与花园收拾整齐'
      : '宜静心学一个新框架、宜把桌面与书桌收拾得干干净净',
    ji: EDITION.isPureGame
      ? '忌被旁人节奏带乱心神、忌地牢探险漏开角落隐藏宝箱'
      : '忌被旁人进度带乱节奏、忌跳过边界条件测试用例',
    luckyColor: { name: '霜月湛蓝', hex: '#38bdf8' },
    message: EDITION.isPureGame
      ? '静水深流，独行亦从容。你默默积攒的冒险经验，终会在关键时刻闪耀全场！'
      : '静水深流，独行亦从容。你默默打磨的真本事，终会在关键时刻闪耀全场！',
  },

  // 顺心小吉 (5)
  {
    id: 'good_01',
    number: '第十一签',
    tier: 'good',
    tierLabel: '顺心小吉',
    title: '微风拂过草莓田',
    yi: '宜收割成熟作物种新苗、宜给未来的自己写条便签',
    ji: '忌急于求成一口吃成胖子、忌忘记保存游戏存档',
    luckyColor: { name: '森林抹茶绿', hex: '#10b981' },
    message: '风和日丽的一天，没有惊涛骇浪反而是最舒服的节奏，安安心心收获日常小确幸吧！',
  },
  {
    id: 'good_02',
    number: '第十二签',
    tier: 'good',
    tierLabel: '顺心小吉',
    title: '像素火车准点发',
    yi: EDITION.isPureGame
      ? '宜乘森林小火车漫游海岸、宜傍晚出门散步吹吹晚风'
      : '宜按计划推进课业/项目、宜傍晚出门散步吹吹晚风',
    ji: EDITION.isPureGame
      ? '忌临出发前才临时改路线、忌在困意来袭时硬撑'
      : '忌临时推翻已经跑通的方案、忌在困意来袭时硬撑',
    luckyColor: { name: '青瓷薄荷', hex: '#14b8a6' },
    message: `呜呜——${EDITION.isPureGame ? '福瑞森林号' : '东东森林号'}准时发车！按部就班的每一天，都在稳稳把你载向理想的下一站。`,
  },
  {
    id: 'good_03',
    number: '第十三签',
    tier: 'good',
    tierLabel: '顺心小吉',
    title: '清茶半盏解千愁',
    yi: EDITION.isPureGame
      ? '宜在茶馆慢品半盏花茶、宜去像素电玩厅放松五分钟'
      : '宜读十页好书或技术博客、宜去像素电玩厅放松五分钟',
    ji: EDITION.isPureGame
      ? '忌心情烦躁时乱花蜜罐币、忌久坐超过两小时不动'
      : '忌在心情烦躁时冲动删代码、忌久坐超过两小时不动',
    luckyColor: { name: '竹影青翠', hex: '#65a30d' },
    message: EDITION.isPureGame
      ? '遇到卡关别着急上火，先喝口热茶深呼吸，回头再试一次说不定就丝滑通关啦！'
      : '遇到小报错别着急上火，先喝口水深呼吸，回头再看一眼说不定只是少了个分号！',
  },
  {
    id: 'good_04',
    number: '第十四签',
    tier: 'good',
    tierLabel: '顺心小吉',
    title: '向日葵面向暖阳',
    yi: EDITION.isPureGame
      ? '宜和镇上伙伴聊聊近况、宜夸夸认真生活的自己'
      : '宜主动请教不懂的问题、宜夸夸认真努力的自己',
    ji: EDITION.isPureGame
      ? '忌把所有烦恼自己扛、忌把轻松小事想得过度复杂'
      : '忌把所有压力自己扛、忌把简单逻辑写得过度复杂',
    luckyColor: { name: '向日葵明黄', hex: '#facc15' },
    message: '像农场里的向日葵一样面向阳光吧，善意与好运总会向乐观的小家伙悄悄靠近！',
  },
  {
    id: 'good_05',
    number: '第十五签',
    tier: 'good',
    tierLabel: '顺心小吉',
    title: '萤火点亮石板路',
    yi: '宜睡前翻看成就殿堂进度、宜提前准备明天的日程',
    ji: '忌反复纠结已经过去的小失误、忌睡前喝冰美式',
    luckyColor: { name: '萤火浅青', hex: '#34d399' },
    message: '微小的光汇聚起来也能照亮整条归途，今晚也请好好休息，明天继续元气满满！',
  },

  // 萌爪中吉 (5)
  {
    id: 'cozy_01',
    number: '第十六签',
    tier: 'cozy',
    tierLabel: '萌爪中吉',
    title: '毛绒软垫护膝暖',
    yi: EDITION.isPureGame
      ? '宜给探险背包整理分类、宜来一局躺平发育守住铁门'
      : '宜给电脑清理一下缓存、宜来一局躺平发育守住铁门',
    ji: EDITION.isPureGame
      ? '忌没看清Boss招式就硬冲、忌忘记添衣着凉'
      : '忌不看报错日志就乱改代码、忌忘记添衣着凉',
    luckyColor: { name: '云朵天蓝', hex: '#60a5fa' },
    message: '软乎乎的小肉垫为你挡住今日小烦恼，稳扎稳打就是最可靠的通关秘籍！',
  },
  {
    id: 'cozy_02',
    number: '第十七签',
    tier: 'cozy',
    tierLabel: '萌爪中吉',
    title: '团子小兔藏糖果',
    yi: EDITION.isPureGame
      ? '宜去厨房做份草莓糖霜点心、宜吃颗甜滋滋的糖'
      : '宜把复杂任务拆成三个迷你目标、宜吃颗甜滋滋的糖',
    ji: EDITION.isPureGame
      ? '忌盲目和别人比进度、忌出门探险前忘记给火把续油'
      : '忌盲目跟风内卷、忌在低电量时忘记插充电器',
    luckyColor: { name: '紫藤淡韵', hex: '#a78bfa' },
    message: EDITION.isPureGame
      ? '小兔子偷偷在口袋里给你塞了一颗能量糖：偶尔放空发会儿呆，也是冒险的一部分呀！'
      : '小兔子偷偷在口袋里给你塞了一颗能量糖：偶尔摸鱼充会儿电，也是努力的一部分呀！',
  },
  {
    id: 'cozy_03',
    number: '第十八签',
    tier: 'cozy',
    tierLabel: '萌爪中吉',
    title: '蜜罐熊熊慢摇扇',
    yi: EDITION.isPureGame
      ? '宜顺手备份小镇存档、宜逛逛福瑞小镇的各个角落'
      : '宜备份重要学习资料、宜逛逛东东小屋的各个角落',
    ji: EDITION.isPureGame
      ? '忌钓鱼时三心二意走神、忌饿着肚子下地牢探险'
      : '忌三心二意频繁切窗口、忌饿着肚子写算法题',
    luckyColor: { name: '焦糖奶茶', hex: '#b45309' },
    message: '别催自己跑得太急，熊熊说慢慢熬出来的蜂蜜才最香甜，你已经做得很棒啦！',
  },
  {
    id: 'cozy_04',
    number: '第十九签',
    tier: 'cozy',
    tierLabel: '萌爪中吉',
    title: '雨打屋檐听白噪',
    yi: EDITION.isPureGame
      ? '宜戴上耳机听雨声配乐、宜在湖畔小屋里煮壶暖手花茶'
      : '宜戴上耳机专注番茄钟、宜把灵感草图先随手记下来',
    ji: EDITION.isPureGame
      ? '忌对完美通关过度执着、忌忽略身体发出的困倦信号'
      : '忌对完美主义过度执着、忌忽略身体发出的困倦信号',
    luckyColor: { name: '雨雾靛蓝', hex: '#6366f1' },
    message: '窗外不论晴雨，小屋里的暖黄台灯永远为你亮着，安心做你喜欢的事就很好！',
  },
  {
    id: 'cozy_05',
    number: '第二十签',
    tier: 'cozy',
    tierLabel: '萌爪中吉',
    title: '小鸭浮水悠然行',
    yi: EDITION.isPureGame
      ? '宜回顾本周收集的图鉴徽章、宜去广场和伙伴打个招呼'
      : '宜回顾本周完成的小成就、宜给好友发个可爱表情包',
    ji: EDITION.isPureGame
      ? '忌深夜胡思乱想、忌把想做的冒险一直留到最后一天'
      : '忌深夜胡思乱想、忌把未测试的改动留在最后一天',
    luckyColor: { name: '湖水蔚蓝', hex: '#0ea5e9' },
    message: '水面看似悠闲自在，水下小脚蹼正稳稳划动——你的每一份默默坚持终有回响！',
  },
] as const;

// ---------------------------------------------------------------------------
// 3. 8 Stardew-Wood / Gem Lucky Wheel Wedges (Expected Value ≈ 21.6 coins)
// ---------------------------------------------------------------------------

const WHEEL_WEDGES: readonly WheelWedge[] = [
  {
    id: 'w_15',
    shortLabel: '+15',
    fullLabel: '+15 蜜罐币',
    coins: 15,
    weight: 19,
    bgColor: '#f59e0b',
    rimColor: '#fde68a',
    textColor: '#451a03',
  },
  {
    id: 'w_25',
    shortLabel: '+25',
    fullLabel: '+25 翡翠赏金',
    coins: 25,
    weight: 12,
    bgColor: '#10b981',
    rimColor: '#a7f3d0',
    textColor: '#022c22',
  },
  {
    id: 'w_10',
    shortLabel: '+10',
    fullLabel: '+10 暖木小奖',
    coins: 10,
    weight: 19,
    bgColor: '#c27849',
    rimColor: '#fed7aa',
    textColor: '#2a1205',
  },
  {
    id: 'w_40',
    shortLabel: '+40',
    fullLabel: '+40 蓝宝石礼',
    coins: 40,
    weight: 7,
    bgColor: '#2563eb',
    rimColor: '#bfdbfe',
    textColor: '#eff6ff',
  },
  {
    id: 'w_20',
    shortLabel: '+20',
    fullLabel: '+20 樱花蜜糖',
    coins: 20,
    weight: 15,
    bgColor: '#be123c',
    rimColor: '#fecdd3',
    textColor: '#fff1f2',
  },
  {
    id: 'w_60',
    shortLabel: '+60',
    fullLabel: '+60 紫晶大礼!',
    coins: 60,
    weight: 5,
    bgColor: '#7c3aed',
    rimColor: '#ddd6fe',
    textColor: '#faf5ff',
  },
  {
    id: 'w_12',
    shortLabel: '+12',
    fullLabel: '+12 青苔幸运',
    coins: 12,
    weight: 20,
    bgColor: '#65a30d',
    rimColor: '#d9f99d',
    textColor: '#1a2e05',
  },
  {
    id: 'w_88',
    shortLabel: '+88',
    fullLabel: '+88 皇冠大奖!',
    coins: 88,
    weight: 3,
    bgColor: '#b91c1c',
    rimColor: '#fde047',
    textColor: '#fef08a',
    isJackpot: true,
  },
] as const;

const SLICE_ARC = TWO_PI / WHEEL_WEDGES.length;

const CONFETTI_COLORS = [
  '#fde047',
  '#f59e0b',
  '#f43f5e',
  '#38bdf8',
  '#34d399',
  '#c084fc',
  '#ffffff',
];

// ---------------------------------------------------------------------------
// 4. Local Date & Storage Helpers
// ---------------------------------------------------------------------------

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayDateStr(): string {
  return formatLocalDate(new Date());
}

function getYesterdayDateStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return formatLocalDate(d);
}

function isValidCalendarDateKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const maxYear = new Date().getFullYear() + 1;
  if (y < 2000 || y > maxYear || m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const probe = new Date(y, m - 1, d);
  return (
    probe.getFullYear() === y &&
    probe.getMonth() === m - 1 &&
    probe.getDate() === d
  );
}

function isDateAtOrAfter(stored: string | null | undefined, today: string): boolean {
  return isValidCalendarDateKey(stored) && isValidCalendarDateKey(today) && stored >= today;
}

function normalizeAngle(rad: number): number {
  const mod = rad % TWO_PI;
  return mod < 0 ? mod + TWO_PI : mod;
}

function findSlipById(id: unknown): FortuneSlip | null {
  if (typeof id !== 'string') return null;
  return FORTUNE_SLIPS.find((s) => s.id === id) ?? null;
}

function sanitizeStoredSlip(value: unknown): FortuneSlip | null {
  if (!value || typeof value !== 'object') return null;
  const obj = value as Record<string, unknown>;
  const matched = findSlipById(obj.id);
  if (matched) return matched;
  return null;
}

function loadDailyFortuneState(): DailyFortuneStorageState {
  const fallback: DailyFortuneStorageState = {
    lastFreeDate: null,
    lastFreeSpinDate: null,
    extraSpinsDate: null,
    extraSpinsUsed: 0,
    streakDays: 0,
    todayLot: null,
    totalSpins: 0,
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(DAILY_FORTUNE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const obj = parsed as Record<string, unknown>;
    const lastFreeDate = isValidCalendarDateKey(obj.lastFreeDate)
      ? obj.lastFreeDate
      : null;
    const lastFreeSpinDate = isValidCalendarDateKey(obj.lastFreeSpinDate)
      ? obj.lastFreeSpinDate
      : null;
    const extraSpinsDate = isValidCalendarDateKey(obj.extraSpinsDate)
      ? obj.extraSpinsDate
      : null;
    const extraSpinsUsed =
      typeof obj.extraSpinsUsed === 'number' && Number.isFinite(obj.extraSpinsUsed)
        ? Math.max(0, Math.floor(obj.extraSpinsUsed))
        : 0;
    const streakDays =
      typeof obj.streakDays === 'number' && Number.isFinite(obj.streakDays)
        ? Math.max(0, Math.floor(obj.streakDays))
        : 0;
    const totalSpins =
      typeof obj.totalSpins === 'number' && Number.isFinite(obj.totalSpins)
        ? Math.max(0, Math.floor(obj.totalSpins))
        : 0;
    const todayLot = sanitizeStoredSlip(obj.todayLot);
    const pendingWheelCoins =
      typeof obj.pendingWheelCoins === 'number' &&
      Number.isFinite(obj.pendingWheelCoins) &&
      obj.pendingWheelCoins > 0
        ? Math.floor(obj.pendingWheelCoins)
        : undefined;
    const pendingWheelLabel =
      pendingWheelCoins !== undefined &&
      typeof obj.pendingWheelLabel === 'string' &&
      obj.pendingWheelLabel.trim().length > 0
        ? obj.pendingWheelLabel.trim()
        : undefined;
    return {
      lastFreeDate,
      lastFreeSpinDate,
      extraSpinsDate,
      extraSpinsUsed,
      streakDays,
      todayLot,
      totalSpins,
      ...(pendingWheelCoins !== undefined ? { pendingWheelCoins } : {}),
      ...(pendingWheelLabel !== undefined ? { pendingWheelLabel } : {}),
    };
  } catch {
    return fallback;
  }
}

function saveDailyFortuneState(state: DailyFortuneStorageState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(DAILY_FORTUNE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    // Ignore storage quota or private-browsing errors cleanly
    return false;
  }
}

interface PendingWheelRecoveryResult {
  settled: boolean;
  coinsAwarded: number;
  label: string;
  coinsTotal: number;
  state: DailyFortuneStorageState;
}

/**
 * Auto-settles any uncollected lucky wheel payout persisted in `dongdong_daily_fortune_v1`
 * (e.g. after a hard crash, tab kill, quota retry, or switching back to a save slot).
 * Persists the cleared state BEFORE crediting the wallet and rolls back if wallet write fails,
 * preventing infinite coin duplication on storage quota errors.
 */
function settleStoredPendingWheelReward(): PendingWheelRecoveryResult | null {
  const latest = loadDailyFortuneState();
  const pendingCoins = latest.pendingWheelCoins ?? 0;
  if (pendingCoins <= 0) return null;

  const label = latest.pendingWheelLabel ?? `+${pendingCoins} 蜜罐币`;
  const nextState: DailyFortuneStorageState = {
    lastFreeDate: latest.lastFreeDate,
    lastFreeSpinDate: latest.lastFreeSpinDate,
    extraSpinsDate: latest.extraSpinsDate,
    extraSpinsUsed: latest.extraSpinsUsed,
    streakDays: latest.streakDays,
    todayLot: latest.todayLot,
    totalSpins: latest.totalSpins + 1,
    pendingWheelCoins: 0,
  };
  if (!saveDailyFortuneState(nextState)) {
    return {
      settled: false,
      coinsAwarded: 0,
      label,
      coinsTotal: getTownHoneyCoins(),
      state: latest,
    };
  }
  const creditRes = tryAddTownHoneyCoins(pendingCoins, {
    skipArcadeMultiplier: true,
  });
  if (!creditRes.ok) {
    saveDailyFortuneState(latest);
    return {
      settled: false,
      coinsAwarded: 0,
      label,
      coinsTotal: creditRes.coins,
      state: latest,
    };
  }

  return {
    settled: true,
    coinsAwarded: creditRes.appliedDelta,
    label,
    coinsTotal: creditRes.coins,
    state: nextState,
  };
}

/**
 * Returns `true` when either today's free daily fortune draw OR today's free
 * daily lucky wheel spin has not been used yet, so the HUD can display a
 * subtle golden sparkle indicator.
 */
export function hasDailyFortuneAvailable(): boolean {
  const today = getTodayDateStr();
  const state = loadDailyFortuneState();
  return (
    !isDateAtOrAfter(state.lastFreeDate, today) ||
    !isDateAtOrAfter(state.lastFreeSpinDate, today)
  );
}

function spendTownHoneyCoinsLocal(
  cost: number
): { ok: boolean; reason?: 'insufficient_coins' | 'save_failed'; coinsLeft: number } {
  if (!Number.isFinite(cost) || cost < 0) {
    return { ok: false, reason: 'insufficient_coins', coinsLeft: getTownHoneyCoins() };
  }
  const safeCost = Math.max(0, Math.floor(cost));
  const current = getTownHoneyCoins();
  if (current < safeCost) {
    return { ok: false, reason: 'insufficient_coins', coinsLeft: current };
  }
  if (safeCost === 0) {
    return { ok: true, coinsLeft: current };
  }
  const spendRes = tryAddTownHoneyCoins(-safeCost);
  if (!spendRes.ok) {
    return { ok: false, reason: 'save_failed', coinsLeft: spendRes.coins };
  }
  return { ok: true, coinsLeft: spendRes.coins };
}

function pickWeightedWedge(): { wedge: WheelWedge; index: number } {
  const totalWeight = WHEEL_WEDGES.reduce((sum, w) => sum + w.weight, 0);
  let r = Math.random() * totalWeight;
  for (let i = 0; i < WHEEL_WEDGES.length; i++) {
    r -= WHEEL_WEDGES[i].weight;
    if (r <= 0) {
      return { wedge: WHEEL_WEDGES[i], index: i };
    }
  }
  return { wedge: WHEEL_WEDGES[0], index: 0 };
}

function pickRandomFortuneSlip(): FortuneSlip {
  // Gently weighted so supreme slips feel exciting (~16%) while every slip is reachable
  const roll = Math.random();
  let pool: readonly FortuneSlip[];
  if (roll < 0.16) {
    pool = FORTUNE_SLIPS.filter((s) => s.tier === 'supreme');
  } else if (roll < 0.48) {
    pool = FORTUNE_SLIPS.filter((s) => s.tier === 'great');
  } else if (roll < 0.74) {
    pool = FORTUNE_SLIPS.filter((s) => s.tier === 'good');
  } else {
    pool = FORTUNE_SLIPS.filter((s) => s.tier === 'cozy');
  }
  const target = pool.length > 0 ? pool : FORTUNE_SLIPS;
  return target[Math.floor(Math.random() * target.length)];
}

// ---------------------------------------------------------------------------
// 5. Crisp Pixel Bamboo Cylinder SVG (Left Panel)
// ---------------------------------------------------------------------------

function PixelBambooCylinder({
  isShaking,
  hasDrawnToday,
  poppedStickColor,
}: {
  isShaking: boolean;
  hasDrawnToday: boolean;
  poppedStickColor: string;
}) {
  return (
    <div className="relative flex items-center justify-center select-none">
      <svg
        width="148"
        height="156"
        viewBox="0 0 148 156"
        className={`pixel-art overflow-visible [@media(max-height:480px)]:h-[82px] [@media(max-height:480px)]:w-[78px] ${
          isShaking ? 'fortune-bamboo-shake' : ''
        }`}
        aria-hidden="true"
      >
        {/* Soft Warm Ground Oval */}
        <ellipse cx="74" cy="144" rx="44" ry="8" fill="#593318" opacity="0.28" />

        {/* Peeking Fortune Sticks inside Cylinder */}
        <g>
          <rect
            x="49"
            y="24"
            width="7"
            height="46"
            rx="1"
            fill="#f6d38b"
            stroke="#593318"
            strokeWidth="2"
            transform="rotate(-11 52 54)"
          />
          <rect
            x="50"
            y="25"
            width="5"
            height="9"
            fill="#dc2626"
            transform="rotate(-11 52 54)"
          />

          <rect
            x="61"
            y="18"
            width="7"
            height="50"
            rx="1"
            fill="#fde68a"
            stroke="#593318"
            strokeWidth="2"
            transform="rotate(-4 64 54)"
          />
          <rect
            x="62"
            y="19"
            width="5"
            height="9"
            fill="#ef4444"
            transform="rotate(-4 64 54)"
          />

          {/* Highlighted Popped-Out Fortune Stick */}
          <g
            style={{
              transform: hasDrawnToday
                ? 'translateY(-12px)'
                : isShaking
                  ? 'translateY(-6px)'
                  : 'translateY(0px)',
              transition: 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <rect
              x="71"
              y="12"
              width="8"
              height="56"
              rx="1"
              fill="#fef08a"
              stroke="#593318"
              strokeWidth="2"
            />
            <rect x="72" y="13" width="6" height="10" fill={poppedStickColor} />
            <rect x="74" y="27" width="2" height="14" fill="#92400e" />
          </g>

          <rect
            x="82"
            y="20"
            width="7"
            height="48"
            rx="1"
            fill="#f6d38b"
            stroke="#593318"
            strokeWidth="2"
            transform="rotate(5 85 54)"
          />
          <rect
            x="83"
            y="21"
            width="5"
            height="9"
            fill="#dc2626"
            transform="rotate(5 85 54)"
          />

          <rect
            x="92"
            y="26"
            width="7"
            height="44"
            rx="1"
            fill="#eab664"
            stroke="#593318"
            strokeWidth="2"
            transform="rotate(12 95 54)"
          />
          <rect
            x="93"
            y="27"
            width="5"
            height="9"
            fill="#ef4444"
            transform="rotate(12 95 54)"
          />
        </g>

        {/* Cylinder Top Rim Back & Interior Opening */}
        <ellipse
          cx="74"
          cy="56"
          rx="34"
          ry="10"
          fill="#3d1f0e"
          stroke="#593318"
          strokeWidth="3"
        />

        {/* Bamboo Cylinder Body */}
        <path
          d="M40 56 L44 134 C44 140 104 140 104 134 L108 56 Z"
          fill="#c48a47"
          stroke="#593318"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Bamboo Highlight & Shadow Vertical Strips */}
        <path d="M46 60 L49 132 L57 134 L55 60 Z" fill="#e5b36d" />
        <path d="M90 60 L88 134 L98 132 L101 60 Z" fill="#9c622a" />

        {/* Bamboo Segment Rings */}
        <path
          d="M41 78 Q74 86 107 78"
          fill="none"
          stroke="#593318"
          strokeWidth="3"
        />
        <path
          d="M42 81 Q74 89 106 81"
          fill="none"
          stroke="#f3cf8e"
          strokeWidth="2"
        />
        <path
          d="M43 118 Q74 126 105 118"
          fill="none"
          stroke="#593318"
          strokeWidth="3"
        />

        {/* Cylinder Front Rim Lip */}
        <path
          d="M40 56 Q74 67 108 56"
          fill="none"
          stroke="#f6d38b"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M40 56 Q74 67 108 56"
          fill="none"
          stroke="#593318"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Festive Crimson Fortune Plaque */}
        <rect
          x="59"
          y="85"
          width="30"
          height="30"
          rx="4"
          fill="#b91c1c"
          stroke="#fde047"
          strokeWidth="2.5"
        />
        <text
          x="74"
          y="106"
          textAnchor="middle"
          fontSize="18"
          fontWeight="900"
          fill="#fef08a"
        >
          签
        </text>

        {/* Lucky Red Ribbon & Gold Tassel */}
        <rect
          x="41"
          y="69"
          width="66"
          height="7"
          rx="2"
          fill="#dc2626"
          stroke="#593318"
          strokeWidth="2"
        />
        <circle
          cx="104"
          cy="73"
          r="5"
          fill="#fde047"
          stroke="#593318"
          strokeWidth="2"
        />
        <rect
          x="102"
          y="78"
          width="4"
          height="16"
          rx="1"
          fill="#ef4444"
          stroke="#593318"
          strokeWidth="1.5"
        />
        <rect x="101" y="92" width="6" height="6" rx="1" fill="#fde047" />

        {/* Cute Pixel Sparkles */}
        <g fill="#fde047">
          <rect x="24" y="34" width="4" height="4" />
          <rect x="22" y="36" width="8" height="2" />
          <rect x="25" y="31" width="2" height="10" />

          <rect x="120" y="26" width="4" height="4" />
          <rect x="118" y="28" width="8" height="2" />
          <rect x="121" y="23" width="2" height="10" />
        </g>
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Zero-Blur Crisp Canvas Wheel Renderer
// ---------------------------------------------------------------------------

function drawPixelStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  const s = Math.max(2, Math.round(size));
  ctx.fillStyle = '#3d2210';
  ctx.fillRect(sx - s, sy - 1, s * 2 + 2, 4);
  ctx.fillRect(sx - 1, sy - s, 4, s * 2 + 2);
  ctx.fillStyle = color;
  ctx.fillRect(sx - s + 1, sy, s * 2, 2);
  ctx.fillRect(sx, sy - s + 1, 2, s * 2);
}

function renderLuckyWheelCanvas(
  ctx: CanvasRenderingContext2D,
  wheelAngle: number,
  flapperAngle: number,
  highlightWedgeIdx: number | null,
  now: number,
  confetti: readonly PixelConfetti[],
  vfxList: readonly PixelfxEffectEntity[]
) {
  ctx.clearRect(0, 0, WHEEL_SIZE, WHEEL_SIZE);
  ctx.imageSmoothingEnabled = false;

  const cx = WHEEL_CENTER;
  const cy = WHEEL_CENTER + 4;

  // 1. Ground pedestal shadow (crisp flat ellipse, no blur)
  ctx.fillStyle = 'rgba(40, 20, 8, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + WHEEL_OUTER_RADIUS + 8, 74, 9, 0, 0, TWO_PI);
  ctx.fill();

  // 2. Wooden Stand Base behind lower rim
  ctx.fillStyle = '#4a2511';
  ctx.fillRect(cx - 46, cy + WHEEL_OUTER_RADIUS - 12, 92, 18);
  ctx.fillStyle = '#783f1d';
  ctx.fillRect(cx - 42, cy + WHEEL_OUTER_RADIUS - 10, 84, 12);
  ctx.fillStyle = '#d99b26';
  ctx.fillRect(cx - 34, cy + WHEEL_OUTER_RADIUS - 6, 68, 4);

  // 3. Outer Dark Mahogany & Golden Brass Wheel Frame
  ctx.beginPath();
  ctx.arc(cx, cy, WHEEL_OUTER_RADIUS + 4, 0, TWO_PI);
  ctx.fillStyle = '#3d1c0a';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, WHEEL_OUTER_RADIUS, 0, TWO_PI);
  ctx.fillStyle = '#7c441e';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, WHEEL_OUTER_RADIUS - 4, 0, TWO_PI);
  ctx.strokeStyle = '#d99b26';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 4. 8 Colored Stardew-Wood / Gem Wedges
  const reducedMotion = isPixelcoreReducedMotion();
  for (let i = 0; i < WHEEL_WEDGES.length; i++) {
    const wedge = WHEEL_WEDGES[i];
    const a0 = wheelAngle + i * SLICE_ARC;
    const a1 = a0 + SLICE_ARC;
    const mid = (a0 + a1) / 2;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, WHEEL_INNER_RADIUS, a0, a1);
    ctx.closePath();
    ctx.fillStyle = wedge.bgColor;
    ctx.fill();

    // Inner decorative accent arc near outer edge of wedge
    ctx.beginPath();
    ctx.arc(cx, cy, WHEEL_INNER_RADIUS - 6, a0 + 0.04, a1 - 0.04);
    ctx.strokeStyle = wedge.rimColor;
    ctx.lineWidth = wedge.isJackpot ? 5 : 3;
    ctx.stroke();

    // Crisp celebration overlay on winning wedge (steady tint under reduced motion)
    if (
      highlightWedgeIdx === i &&
      (reducedMotion || Math.floor(now / 150) % 2 === 0)
    ) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, WHEEL_INNER_RADIUS, a0, a1);
      ctx.closePath();
      ctx.fillStyle = reducedMotion
        ? 'rgba(254, 249, 195, 0.28)'
        : 'rgba(254, 249, 195, 0.34)';
      ctx.fill();
    }

    // Crisp wooden spoke divider
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(
      cx + Math.cos(a0) * WHEEL_INNER_RADIUS,
      cy + Math.sin(a0) * WHEEL_INNER_RADIUS
    );
    ctx.strokeStyle = '#3d1c0a';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Wedge prize label rotated neatly along radial midline (always upright)
    const normMid = ((mid % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const flipLabel = normMid > Math.PI / 2 && normMid < (Math.PI * 3) / 2;
    const labelX = flipLabel
      ? -(WHEEL_INNER_RADIUS - 25)
      : WHEEL_INNER_RADIUS - 25;
    const isLightText =
      wedge.textColor === '#eff6ff' ||
      wedge.textColor === '#fff1f2' ||
      wedge.textColor === '#faf5ff';

    ctx.save();
    try {
      ctx.translate(cx, cy);
      ctx.rotate(flipLabel ? mid + Math.PI : mid);
      ctx.textAlign = flipLabel ? 'left' : 'right';
      ctx.textBaseline = 'middle';
      ctx.font = wedge.isJackpot
        ? '900 13px "Inter", "Microsoft YaHei", sans-serif'
        : '800 13px "Inter", "Microsoft YaHei", sans-serif';

      // Crisp 1px offset shadow behind text for high readability (zero shadowBlur)
      ctx.fillStyle = wedge.isJackpot
        ? '#450a0a'
        : isLightText
        ? 'rgba(15,23,42,0.48)'
        : 'rgba(255,255,255,0.28)';
      ctx.fillText(wedge.shortLabel, labelX + 1, 1);

      ctx.fillStyle = wedge.textColor;
      ctx.fillText(wedge.shortLabel, labelX, 0);

      // Crisp pixel icon centered on (ix, 0) so flipped left-half wedges stay upright
      const ix = flipLabel ? -(WHEEL_INNER_RADIUS - 18) : WHEEL_INNER_RADIUS - 18;
      const iy = -4;
      if (wedge.isJackpot) {
        const cx0 = flipLabel ? ix - 5 : ix - 4;
        ctx.fillStyle = '#2a170b';
        ctx.fillRect(cx0, iy, 9, 8);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(cx0 + 1, iy + 3, 7, 4);
        ctx.fillRect(cx0 + 1, iy + 1, 1, 2);
        ctx.fillRect(cx0 + 4, iy + 1, 1, 2);
        ctx.fillRect(cx0 + 7, iy + 1, 1, 2);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(cx0 + 4, iy + 4, 1, 2);
      } else {
        const cx0 = ix - 4;
        ctx.fillStyle = '#2a170b';
        ctx.fillRect(cx0 + 1, iy, 6, 8);
        ctx.fillRect(cx0, iy + 1, 8, 6);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(cx0 + 1, iy + 1, 6, 6);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(cx0 + 2, iy + 2, 3, 2);
      }

      // Subtle pixel gem/dot closer to center hub (mirrored onto same radial band)
      const pipX = flipLabel ? -39 : 34;
      ctx.fillStyle = wedge.rimColor;
      ctx.fillRect(pipX, -2, 5, 4);
    } finally {
      ctx.restore();
    }
  }

  // Inner wood border around wedges
  ctx.beginPath();
  ctx.arc(cx, cy, WHEEL_INNER_RADIUS, 0, TWO_PI);
  ctx.strokeStyle = '#3d1c0a';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 5. 16 Brass Studs around the Outer Wooden Rim (rotate with wheel!)
  const studCount = 16;
  const studRadius = (WHEEL_OUTER_RADIUS + WHEEL_INNER_RADIUS) / 2;
  for (let s = 0; s < studCount; s++) {
    const a = wheelAngle + (s / studCount) * TWO_PI;
    const sx = cx + Math.cos(a) * studRadius;
    const sy = cy + Math.sin(a) * studRadius;

    ctx.beginPath();
    ctx.arc(sx, sy, 4.2, 0, TWO_PI);
    ctx.fillStyle = '#3d1c0a';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, TWO_PI);
    ctx.fillStyle = s % 2 === 0 ? '#fde047' : '#f59e0b';
    ctx.fill();

    // Crisp pixel specular dot
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(sx - 1.5), Math.round(sy - 1.5), 2, 2);
  }

  // 6. Center Stardew Brass & Wood Hub Cap
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, TWO_PI);
  ctx.fillStyle = '#3d1c0a';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 21, 0, TWO_PI);
  ctx.fillStyle = '#d99b26';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, TWO_PI);
  ctx.fillStyle = '#593318';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, TWO_PI);
  ctx.fillStyle = '#fde047';
  ctx.fill();

  // Center Pixel Star Emblem (zero OS glyphs)
  drawPixelStar(ctx, cx, cy, 5, '#92400e');

  // 7. Top Wooden Pointer Flapper (ticks dynamically when studs pass!)
  const pivotX = cx;
  const pivotY = 14;

  // Wooden mounting bracket at 12 o'clock
  ctx.fillStyle = '#3d1c0a';
  ctx.fillRect(pivotX - 16, 2, 32, 16);
  ctx.fillStyle = '#7c441e';
  ctx.fillRect(pivotX - 14, 4, 28, 12);
  ctx.fillStyle = '#d99b26';
  ctx.fillRect(pivotX - 12, 6, 24, 3);

  ctx.save();
  try {
    ctx.translate(pivotX, pivotY);
    ctx.rotate(flapperAngle);

    // Pointer triangular wooden & crimson tongue
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(10, -2);
    ctx.lineTo(4, 24);
    ctx.lineTo(0, 31);
    ctx.lineTo(-4, 24);
    ctx.closePath();
    ctx.fillStyle = '#3d1c0a';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(7, 0);
    ctx.lineTo(2.5, 22);
    ctx.lineTo(0, 27);
    ctx.lineTo(-2.5, 22);
    ctx.closePath();
    ctx.fillStyle = '#dc2626';
    ctx.fill();

    // Golden center stripe on pointer
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-1.5, 4, 3, 15);

    // Brass pivot rivet
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, TWO_PI);
    ctx.fillStyle = '#3d1c0a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, TWO_PI);
    ctx.fillStyle = '#fde047';
    ctx.fill();
  } finally {
    ctx.restore();
  }

  // 8. Crisp Pixelfx Kinetic Bursts (zero blur)
  for (let i = 0; i < vfxList.length; i++) {
    drawPixelfxEffect(ctx, vfxList[i], now);
  }

  // 9. Crisp Pixel Confetti Squares & Stars
  for (let i = 0; i < confetti.length; i++) {
    const p = confetti[i];
    if (p.life <= 0) continue;
    if (p.isStar) {
      drawPixelStar(ctx, p.x, p.y, p.size, p.color);
    } else {
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      ctx.fillStyle = '#3d1c0a';
      ctx.fillRect(px - 1, py - 1, p.size + 2, p.size + 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(px, py, p.size, p.size);
    }
  }
}

// ---------------------------------------------------------------------------
// 7. Main Modal Component
// ---------------------------------------------------------------------------

export function DailyFortuneModal({ open, onClose }: DailyFortuneModalProps) {
  const [fortuneState, setFortuneState] = useState<DailyFortuneStorageState>(() =>
    loadDailyFortuneState()
  );
  const [activeBlessing, setActiveBlessing] = useState<DailyFortuneBlessingDef | null>(() =>
    getActiveDailyFortuneBlessing()
  );
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [isShaking, setIsShaking] = useState(false);
  const [checkInRewardFlash, setCheckInRewardFlash] = useState<{
    base: number;
    bonus: number;
    total: number;
  } | null>(null);

  const [isSpinning, setIsSpinning] = useState(false);
  const [lastWheelWin, setLastWheelWin] = useState<{
    wedge: WheelWedge;
    wasFree: boolean;
  } | null>(null);
  const [wheelNotice, setWheelNotice] = useState<string | null>(null);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const spinBtnRef = useRef<HTMLButtonElement | null>(null);
  const openRef = useRef<boolean>(open);
  openRef.current = open;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const backdropDownRef = useRef<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const focusRecoveryRafRef = useRef<number | null>(null);
  const isShakingRef = useRef<boolean>(false);
  const rattleTimersRef = useRef<number[]>([]);
  const noticeTimerRef = useRef<number | null>(null);

  const wheelAngleRef = useRef<number>(0);
  const flapperAngleRef = useRef<number>(0);
  const lastTickWedgeRef = useRef<number>(-1);
  const lastTickSoundAtRef = useRef<number>(0);
  const highlightWedgeRef = useRef<number | null>(null);
  const highlightUntilRef = useRef<number>(0);
  const pendingSpinRef = useRef<PendingSpin | null>(null);
  const pendingSpinWasFreeRef = useRef<boolean>(false);
  const confettiRef = useRef<PixelConfetti[]>([]);
  const vfxRef = useRef<PixelfxEffectEntity[]>([]);
  const lastFrameTimeRef = useRef<number>(0);
  const hiddenAtRef = useRef<number>(0);
  const wakeLoopRef = useRef<(() => void) | null>(null);

  const todayStr = getTodayDateStr();
  const hasDrawnToday = isDateAtOrAfter(fortuneState.lastFreeDate, todayStr);
  const hasFreeSpinToday = !isDateAtOrAfter(fortuneState.lastFreeSpinDate, todayStr);

  const effectiveStreakPreview = useMemo(() => {
    if (isDateAtOrAfter(fortuneState.lastFreeDate, todayStr)) {
      return Math.max(1, fortuneState.streakDays);
    }
    if (fortuneState.lastFreeDate === getYesterdayDateStr()) {
      return fortuneState.streakDays;
    }
    return 0;
  }, [fortuneState.lastFreeDate, fortuneState.streakDays, todayStr]);

  const showNotice = useCallback((msg: string) => {
    setWheelNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setWheelNotice(null);
      noticeTimerRef.current = null;
    }, 2600);
  }, []);

  const spawnCelebrationBurst = useCallback((isBigWin: boolean, isJackpot: boolean) => {
    if (isPixelcoreReducedMotion()) return;
    const count = isJackpot ? 56 : isBigWin ? 40 : 28;
    const spawned: PixelConfetti[] = [];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * TWO_PI;
      const spd = (isJackpot ? 115 : 85) + Math.random() * 140;
      spawned.push({
        x: WHEEL_CENTER + (Math.random() - 0.5) * 18,
        y: WHEEL_CENTER + (Math.random() - 0.5) * 18,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: i % 3 === 0 ? 4 : 3,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: 0.9 + Math.random() * 0.65,
        maxLife: 1.55,
        isStar: i % 4 === 0,
      });
    }
    confettiRef.current = [...confettiRef.current, ...spawned];

    const newVfx: PixelfxEffectEntity[] = [
      {
        kind: 'magicNova',
        x: WHEEL_CENTER,
        y: WHEEL_CENTER + 4,
        angle: 0,
        colorOuter: isJackpot ? '#ef4444' : '#f59e0b',
        colorCore: '#fef08a',
        scale: isJackpot ? 1.75 : isBigWin ? 1.45 : 1.15,
        life: 0.62,
        maxLife: 0.62,
        seed: Math.random(),
      },
    ];
    if (isJackpot || isBigWin) {
      newVfx.push({
        kind: 'critImpact',
        x: WHEEL_CENTER,
        y: 36,
        angle: Math.PI / 4,
        colorOuter: '#f59e0b',
        colorCore: '#fef08a',
        scale: isJackpot ? 1.5 : 1.15,
        life: 0.48,
        maxLife: 0.48,
        seed: Math.random(),
      });
    }
    vfxRef.current = [...vfxRef.current, ...newVfx];
  }, []);

  const settlePendingSpin = useCallback(
    (playAudioAndFx: boolean) => {
      const spin = pendingSpinRef.current;
      if (!spin) return;
      pendingSpinRef.current = null;
      hiddenAtRef.current = 0;
      wheelAngleRef.current = normalizeAngle(spin.targetAngle);

      const latest = loadDailyFortuneState();
      const pendingCoins = latest.pendingWheelCoins ?? 0;
      let updatedCoins = getTownHoneyCoins();
      let nextState: DailyFortuneStorageState = latest;
      let creditFailed = false;

      if (pendingCoins > 0) {
        const candidateNextState: DailyFortuneStorageState = {
          lastFreeDate: latest.lastFreeDate,
          lastFreeSpinDate: latest.lastFreeSpinDate,
          extraSpinsDate: latest.extraSpinsDate,
          extraSpinsUsed: latest.extraSpinsUsed,
          streakDays: latest.streakDays,
          todayLot: latest.todayLot,
          totalSpins: latest.totalSpins + 1,
          pendingWheelCoins: 0,
        };
        if (!saveDailyFortuneState(candidateNextState)) {
          creditFailed = true;
        } else {
          const creditRes = tryAddTownHoneyCoins(pendingCoins, {
            skipArcadeMultiplier: true,
          });
          if (!creditRes.ok) {
            saveDailyFortuneState(latest);
            creditFailed = true;
            updatedCoins = creditRes.coins;
          } else {
            updatedCoins = creditRes.coins;
            nextState = candidateNextState;
          }
        }
      }

      if (playAudioAndFx) {
        setFortuneState(nextState);
        setHoneyCoins(updatedCoins);
        setIsSpinning(false);
        if (creditFailed) {
          soundEngine.playHurt();
          showNotice(
            `钱包存储空间不足，本次中奖（${spin.winner.fullLabel}）已安全暂存，清理空间后将自动补发！`
          );
          return;
        }
        setLastWheelWin({
          wedge: spin.winner,
          wasFree: pendingSpinWasFreeRef.current,
        });
        highlightWedgeRef.current = spin.winnerIndex;
        highlightUntilRef.current = performance.now() + 2600;

        const isJackpot = Boolean(spin.winner.isJackpot);
        const isBigWin = spin.winner.coins >= 40;
        spawnCelebrationBurst(isBigWin, isJackpot);

        if (isJackpot || isBigWin) {
          soundEngine.playSecretUnlock();
        } else {
          soundEngine.playHeal();
        }
      }
    },
    [showNotice, spawnCelebrationBurst]
  );

  const clearAllTimers = useCallback(() => {
    isShakingRef.current = false;
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (focusRecoveryRafRef.current !== null) {
      window.cancelAnimationFrame(focusRecoveryRafRef.current);
      focusRecoveryRafRef.current = null;
    }
    if (rattleTimersRef.current.length > 0) {
      for (const id of rattleTimersRef.current) {
        window.clearTimeout(id);
      }
      rattleTimersRef.current = [];
    }
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
  }, []);

  // Auto-settle any crash-interrupted pending wheel payout on initial mount when closed
  useEffect(() => {
    if (open || pendingSpinRef.current) return;
    const recovery = settleStoredPendingWheelReward();
    if (recovery?.settled) {
      setFortuneState(recovery.state);
      setHoneyCoins(recovery.coinsTotal);
    }
    // Only run once on mount; open transitions are handled by the `open` effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync live state whenever modal opens; clear transient timers/state on close
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      clearAllTimers();
      setIsShaking(false);
      setWheelNotice(null);
      return;
    }
    backdropDownRef.current = false;
    const recovery = !pendingSpinRef.current ? settleStoredPendingWheelReward() : null;
    const latest = recovery ? recovery.state : loadDailyFortuneState();
    const today = getTodayDateStr();
    setFortuneState(latest);
    setHoneyCoins(recovery ? recovery.coinsTotal : getTownHoneyCoins());
    let blessing = getActiveDailyFortuneBlessing(today);
    if (!blessing && isDateAtOrAfter(latest.lastFreeDate, today) && latest.todayLot) {
      blessing = activateDailyFortuneBlessing(
        latest.todayLot.tier,
        latest.lastFreeDate ?? today
      );
    }
    setActiveBlessing(blessing);
    setCheckInRewardFlash(null);
    if (recovery?.settled) {
      showNotice(`已自动补发上次未结算转盘奖励：${recovery.label}（+${recovery.coinsAwarded} 蜜罐币）！`);
    } else if (recovery && !recovery.settled) {
      showNotice(`上次转盘奖励（${recovery.label}）暂存待入账，请清理存储空间后重试。`);
    } else {
      setWheelNotice(null);
    }
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key === null ||
        ev.key === DAILY_FORTUNE_STORAGE_KEY ||
        ev.key === 'furry_town_active_slot_v1'
      ) {
        setFortuneState(loadDailyFortuneState());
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
      if (
        ev.key === null ||
        ev.key === DAILY_FORTUNE_STORAGE_KEY ||
        ev.key === 'furry_town_gameplay_loop_v1' ||
        ev.key === 'furry_town_active_slot_v1'
      ) {
        setActiveBlessing(getActiveDailyFortuneBlessing());
      }
    };
    const onCoinsChanged = () => {
      setHoneyCoins(getTownHoneyCoins());
    };
    const onLoopChanged = () => {
      setActiveBlessing(getActiveDailyFortuneBlessing());
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onLoopChanged);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onLoopChanged);
      clearAllTimers();
    };
  }, [open, clearAllTimers, showNotice]);

  // Reload daily fortune state cleanly when switching or resetting save slots
  useEffect(() => {
    const onSaveSlotChanged = () => {
      backdropDownRef.current = false;
      isShakingRef.current = false;
      clearAllTimers();
      // Discard in-memory animation handle without crediting the outgoing slot's spin
      // into the incoming slot; the outgoing slot's snapshot already preserved
      // `pendingWheelCoins` and will auto-settle safely when returning to that slot.
      pendingSpinRef.current = null;
      hiddenAtRef.current = 0;
      confettiRef.current = [];
      vfxRef.current = [];
      highlightWedgeRef.current = null;
      highlightUntilRef.current = 0;
      setIsShaking(false);
      setIsSpinning(false);
      setCheckInRewardFlash(null);
      setLastWheelWin(null);
      setWheelNotice(null);
      const recovery = settleStoredPendingWheelReward();
      const latest = recovery ? recovery.state : loadDailyFortuneState();
      const today = getTodayDateStr();
      setFortuneState(latest);
      setHoneyCoins(recovery ? recovery.coinsTotal : getTownHoneyCoins());
      setActiveBlessing(getActiveDailyFortuneBlessing(today));
      wakeLoopRef.current?.();
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [clearAllTimers]);

  // Fullscreen-first ESC key dismissal (only when topmost visible dialog)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.repeat) return;
        if (!isElementTopmostDialog(modalRef.current)) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        const modalEl = modalRef.current;
        if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalEl.removeAttribute('data-px-fullscreen');
          const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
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
  }, [open]);

  // Canvas requestAnimationFrame loop (active only while open & animating; pauses on hidden/occluded and stops when settled)
  useEffect(() => {
    if (!open) {
      wakeLoopRef.current = null;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (pendingSpinRef.current) {
        settlePendingSpin(false);
      }
      setIsSpinning(false);
      confettiRef.current = [];
      vfxRef.current = [];
      highlightWedgeRef.current = null;
      highlightUntilRef.current = 0;
      return;
    }

    const isOccluded = () =>
      isElementOccludedByBlockingDialog(modalRef.current);

    let disposed = false;
    let inTick = false;
    let pausedByOcclusion = isOccluded();
    const isPaused = () =>
      (typeof document !== 'undefined' && document.hidden) || pausedByOcclusion;
    let wasPaused = isPaused();
    if (wasPaused) {
      hiddenAtRef.current = performance.now();
    }

    const loop = (now: number) => {
      rafRef.current = null;
      if (disposed || isPaused()) {
        return;
      }
      inTick = true;
      try {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTimeRef.current) / 1000));
        lastFrameTimeRef.current = now;

        // Update active spin physics (cubic ease-out)
        const spin = pendingSpinRef.current;
        if (spin) {
          const elapsed = now - spin.startTime;
          const progress = Math.min(1, Math.max(0, elapsed / spin.durationMs));
          const eased = 1 - Math.pow(1 - progress, 3);
          const currentAngle =
            spin.startAngle + (spin.targetAngle - spin.startAngle) * eased;
          wheelAngleRef.current = currentAngle;

          // Detect wedge boundary passing top pointer (-PI / 2) for rhythmic flapper tick
          const rel = normalizeAngle(-Math.PI / 2 - currentAngle);
          const currentWedge = Math.floor(rel / SLICE_ARC) % WHEEL_WEDGES.length;
          if (currentWedge !== lastTickWedgeRef.current) {
            lastTickWedgeRef.current = currentWedge;
            flapperAngleRef.current = -0.44;
            if (now - lastTickSoundAtRef.current >= 32) {
              lastTickSoundAtRef.current = now;
              soundEngine.playLampSwitch(currentWedge % 2 === 0);
            }
          }

          if (progress >= 1) {
            settlePendingSpin(true);
          }
        }

        // Spring-return flapper toward 0
        if (Math.abs(flapperAngleRef.current) > 0.004) {
          flapperAngleRef.current *= Math.pow(0.0008, dt);
        } else {
          flapperAngleRef.current = 0;
        }

        const reducedMotion = isPixelcoreReducedMotion();

        // Update confetti particles (skipped under reduced motion)
        if (reducedMotion) {
          if (confettiRef.current.length > 0) confettiRef.current = [];
          if (vfxRef.current.length > 0) vfxRef.current = [];
        } else {
          if (confettiRef.current.length > 0) {
            const alive: PixelConfetti[] = [];
            for (let i = 0; i < confettiRef.current.length; i++) {
              const p = confettiRef.current[i];
              p.life -= dt;
              if (p.life <= 0) continue;
              p.vy += 260 * dt;
              p.vx *= Math.pow(0.42, dt);
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              alive.push(p);
            }
            confettiRef.current = alive;
          }

          // Update Pixelfx kinetic bursts
          if (vfxRef.current.length > 0) {
            const aliveVfx: PixelfxEffectEntity[] = [];
            for (let i = 0; i < vfxRef.current.length; i++) {
              const fx = vfxRef.current[i];
              fx.life -= dt;
              if (fx.life > 0) aliveVfx.push(fx);
            }
            vfxRef.current = aliveVfx;
          }
        }

        const activeHighlight =
          highlightWedgeRef.current !== null && now < highlightUntilRef.current
            ? highlightWedgeRef.current
            : null;
        if (activeHighlight === null && highlightWedgeRef.current !== null) {
          highlightWedgeRef.current = null;
          highlightUntilRef.current = 0;
        }

        const canvas = canvasRef.current;
        if (canvas && canvas.width > 0 && canvas.height > 0) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            renderLuckyWheelCanvas(
              ctx,
              wheelAngleRef.current,
              flapperAngleRef.current,
              activeHighlight,
              now,
              confettiRef.current,
              vfxRef.current
            );
          }
        }

        const hasActiveMotion =
          Boolean(pendingSpinRef.current) ||
          Math.abs(flapperAngleRef.current) > 0.004 ||
          confettiRef.current.length > 0 ||
          vfxRef.current.length > 0 ||
          activeHighlight !== null;

        if (!disposed && !isPaused() && hasActiveMotion && rafRef.current === null) {
          rafRef.current = window.requestAnimationFrame(loop);
        }
      } finally {
        inTick = false;
      }
    };

    const startLoop = () => {
      if (disposed || inTick || rafRef.current !== null) return;
      if (isPaused()) return;
      lastFrameTimeRef.current = performance.now();
      rafRef.current = window.requestAnimationFrame(loop);
    };

    const stopLoop = () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const syncPauseState = () => {
      const nextPaused = isPaused();
      if (nextPaused === wasPaused) return;
      wasPaused = nextPaused;
      if (nextPaused) {
        hiddenAtRef.current = performance.now();
        stopLoop();
      } else {
        if (hiddenAtRef.current > 0) {
          const pausedDelta = Math.max(0, performance.now() - hiddenAtRef.current);
          if (pendingSpinRef.current) {
            pendingSpinRef.current.startTime += pausedDelta;
          }
          if (highlightUntilRef.current > 0) {
            highlightUntilRef.current += pausedDelta;
          }
          hiddenAtRef.current = 0;
        }
        startLoop();
      }
    };

    const onVisibilityChange = () => {
      syncPauseState();
    };

    const onVisibleDialogsChange = () => {
      pausedByOcclusion = isOccluded();
      syncPauseState();
    };

    wakeLoopRef.current = startLoop;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    const unsubDialogs = subscribeVisibleDialogs(onVisibleDialogsChange);
    startLoop();

    return () => {
      disposed = true;
      wakeLoopRef.current = null;
      hiddenAtRef.current = 0;
      stopLoop();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      unsubDialogs();
      if (pendingSpinRef.current) {
        settlePendingSpin(false);
      }
    };
  }, [open, settlePendingSpin]);

  // Settle any in-flight wheel spin if the page is reloaded or closed mid-spin
  useEffect(() => {
    if (!open) return;
    const handlePageExit = () => {
      if (pendingSpinRef.current) {
        settlePendingSpin(false);
      }
    };
    window.addEventListener('beforeunload', handlePageExit);
    window.addEventListener('pagehide', handlePageExit);
    return () => {
      window.removeEventListener('beforeunload', handlePageExit);
      window.removeEventListener('pagehide', handlePageExit);
    };
  }, [open, settlePendingSpin]);

  // Cleanup timers and RAF on unmount
  useEffect(() => {
    return () => {
      clearAllTimers();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [clearAllTimers]);

  // Draw Today's Free Fortune Slip
  const handleDrawDailyFortune = useCallback(() => {
    if (isShakingRef.current || isShaking || hasDrawnToday) return;
    isShakingRef.current = true;
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (focusRecoveryRafRef.current !== null) {
      window.cancelAnimationFrame(focusRecoveryRafRef.current);
      focusRecoveryRafRef.current = null;
    }
    for (const id of rattleTimersRef.current) {
      window.clearTimeout(id);
    }
    rattleTimersRef.current = [];

    setIsShaking(true);
    soundEngine.playSlash();

    const canPlayFortuneSfx = () =>
      openRef.current &&
      (typeof document === 'undefined' || !document.hidden) &&
      !isElementOccludedByBlockingDialog(modalRef.current);

    // Subtle secondary rattle ticks mid-shake (muted if tab is hidden or modal occluded)
    const t1 = window.setTimeout(() => {
      if (!canPlayFortuneSfx()) return;
      soundEngine.playLampSwitch(true);
    }, 210);
    const t2 = window.setTimeout(() => {
      if (!canPlayFortuneSfx()) return;
      soundEngine.playLampSwitch(false);
    }, 420);
    rattleTimersRef.current = [t1, t2];

    shakeTimerRef.current = window.setTimeout(() => {
      rattleTimersRef.current = [];
      const today = getTodayDateStr();
      const yesterday = getYesterdayDateStr();
      const current = loadDailyFortuneState();
      if (isDateAtOrAfter(current.lastFreeDate, today)) {
        setFortuneState(current);
        isShakingRef.current = false;
        setIsShaking(false);
        shakeTimerRef.current = null;
        return;
      }

      const nextStreak =
        current.lastFreeDate === yesterday
          ? current.streakDays + 1
          : current.lastFreeDate === today
            ? Math.max(1, current.streakDays)
            : 1;

      const slip = pickRandomFortuneSlip();
      const streakBonus =
        STREAK_BONUS_PER_DAY * Math.min(nextStreak, MAX_STREAK_BONUS_DAYS);
      const totalReward = BASE_CHECKIN_REWARD + streakBonus;

      const nextState: DailyFortuneStorageState = {
        ...current,
        lastFreeDate: today,
        streakDays: nextStreak,
        todayLot: slip,
      };
      const persisted = saveDailyFortuneState(nextState);
      if (!persisted) {
        if (canPlayFortuneSfx()) soundEngine.playHurt();
        showNotice('本地存档写入失败（空间已满或无痕受限），本次签到未保存，请清理空间后重试。');
        isShakingRef.current = false;
        setIsShaking(false);
        shakeTimerRef.current = null;
        return;
      }
      const credit = tryAddTownHoneyCoins(totalReward, {
        skipArcadeMultiplier: true,
      });
      if (!credit.ok) {
        saveDailyFortuneState(current);
        setHoneyCoins(credit.coins);
        if (canPlayFortuneSfx()) soundEngine.playHurt();
        showNotice('钱包存档写入失败（空间已满或无痕受限），已回滚本次签到，请清理存储空间后重试。');
        isShakingRef.current = false;
        setIsShaking(false);
        shakeTimerRef.current = null;
        return;
      }
      const blessing = activateDailyFortuneBlessing(slip.tier, today);

      setFortuneState(nextState);
      setActiveBlessing(blessing);
      setHoneyCoins(credit.coins);
      setCheckInRewardFlash({
        base: BASE_CHECKIN_REWARD,
        bonus: streakBonus,
        total: credit.appliedDelta,
      });
      isShakingRef.current = false;
      setIsShaking(false);
      if (canPlayFortuneSfx()) soundEngine.playSecretUnlock();
      shakeTimerRef.current = null;
      if (focusRecoveryRafRef.current !== null) {
        window.cancelAnimationFrame(focusRecoveryRafRef.current);
      }
      focusRecoveryRafRef.current = window.requestAnimationFrame(() => {
        focusRecoveryRafRef.current = null;
        if (!openRef.current) return;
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
        const target =
          (spinBtnRef.current && !spinBtnRef.current.disabled ? spinBtnRef.current : null) ??
          modalEl?.querySelector<HTMLButtonElement>('.px-close') ??
          modalEl;
        if (target && target.isConnected) target.focus({ preventScroll: true });
      });
    }, 680);
  }, [hasDrawnToday, isShaking, showNotice]);

  // Spin the Lucky Wheel (Free once daily, then 24 honey coins per extra spin, max 3 extra spins/day)
  const handleSpinWheel = useCallback(() => {
    if (isSpinning || pendingSpinRef.current) return;

    const today = getTodayDateStr();
    let current = loadDailyFortuneState();
    if (current.pendingWheelCoins && current.pendingWheelCoins > 0) {
      const recovery = settleStoredPendingWheelReward();
      if (recovery && !recovery.settled) {
        soundEngine.playHurt();
        showNotice(
          `上次转盘奖励（${recovery.label}）尚未入账，请先清理存储空间后重试。`
        );
        return;
      }
      if (recovery?.settled) {
        setFortuneState(recovery.state);
        setHoneyCoins(recovery.coinsTotal);
        current = recovery.state;
      }
    }

    const isFree = !isDateAtOrAfter(current.lastFreeSpinDate, today);
    const { wedge, index } = pickWeightedWedge();

    if (isFree) {
      const nextState: DailyFortuneStorageState = {
        ...current,
        lastFreeSpinDate: today,
        pendingWheelCoins: wedge.coins,
        pendingWheelLabel: wedge.fullLabel,
      };
      if (!saveDailyFortuneState(nextState)) {
        soundEngine.playHurt();
        showNotice('本地存档写入失败（空间已满或无痕受限），暂时无法启动幸运转盘。');
        return;
      }
      setFortuneState(nextState);
    } else {
      const usedToday = isDateAtOrAfter(current.extraSpinsDate, today)
        ? current.extraSpinsUsed
        : 0;
      if (usedToday >= MAX_EXTRA_SPINS_PER_DAY) {
        soundEngine.playHurt();
        showNotice(`今日付费加转已达上限 (${MAX_EXTRA_SPINS_PER_DAY}/${MAX_EXTRA_SPINS_PER_DAY})，明日 00:00 刷新！`);
        return;
      }
      const currentCoins = getTownHoneyCoins();
      if (currentCoins < EXTRA_SPIN_COST) {
        soundEngine.playHurt();
        showNotice(`蜜罐币不足！需要 ${EXTRA_SPIN_COST} 枚（当前 ${currentCoins} 枚）`);
        return;
      }
      const nextExtraSpinsDate =
        current.extraSpinsDate && isDateAtOrAfter(current.extraSpinsDate, today)
          ? current.extraSpinsDate
          : today;
      const nextState: DailyFortuneStorageState = {
        ...current,
        extraSpinsDate: nextExtraSpinsDate,
        extraSpinsUsed: usedToday + 1,
        pendingWheelCoins: wedge.coins,
        pendingWheelLabel: wedge.fullLabel,
      };
      if (!saveDailyFortuneState(nextState)) {
        soundEngine.playHurt();
        showNotice('本地存档写入失败（空间已满或无痕受限），未扣除蜜罐币，请清理空间后重试。');
        return;
      }
      const spendRes = spendTownHoneyCoinsLocal(EXTRA_SPIN_COST);
      if (!spendRes.ok) {
        saveDailyFortuneState(current);
        soundEngine.playHurt();
        showNotice(
          spendRes.reason === 'save_failed'
            ? '钱包存档写入失败（空间已满或无痕受限），已回滚本次加转，请清理空间后重试。'
            : `蜜罐币不足！需要 ${EXTRA_SPIN_COST} 枚（当前 ${spendRes.coinsLeft} 枚）`
        );
        return;
      }
      setFortuneState(nextState);
      setHoneyCoins(spendRes.coinsLeft);
    }

    soundEngine.playClick();
    const startAngle = normalizeAngle(wheelAngleRef.current);
    // Small natural offset within ±30% of slice so pointer stops authentically inside winning wedge
    const jitter = (Math.random() - 0.5) * SLICE_ARC * 0.6;
    const desiredMod = normalizeAngle(-Math.PI / 2 - (index + 0.5) * SLICE_ARC + jitter);
    const delta = normalizeAngle(desiredMod - startAngle);
    const extraTurns = 5 + Math.floor(Math.random() * 2);
    const targetAngle = startAngle + extraTurns * TWO_PI + delta;

    pendingSpinWasFreeRef.current = isFree;
    highlightWedgeRef.current = null;
    lastTickWedgeRef.current = -1;
    pendingSpinRef.current = {
      startAngle,
      targetAngle,
      startTime: performance.now(),
      durationMs: 3600 + Math.floor(Math.random() * 450),
      winner: wedge,
      winnerIndex: index,
    };
    setIsSpinning(true);
    setWheelNotice(null);
    wakeLoopRef.current?.();
  }, [isSpinning, showNotice]);

  if (!open) return null;

  const activeSlip = hasDrawnToday ? fortuneState.todayLot : null;
  const activeTierStyle = activeSlip ? TIER_STYLES[activeSlip.tier] : null;
  const extraSpinsUsedToday = isDateAtOrAfter(fortuneState.extraSpinsDate, todayStr)
    ? fortuneState.extraSpinsUsed
    : 0;
  const extraSpinsRemainingToday = Math.max(
    0,
    MAX_EXTRA_SPINS_PER_DAY - extraSpinsUsedToday
  );
  const canExtraSpinToday = extraSpinsRemainingToday > 0;
  const canAffordExtraSpin = honeyCoins >= EXTRA_SPIN_COST;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label={`${EDITION.isPureGame ? '福瑞小镇' : '东东小屋'} · 每日像素签筒与幸运大转盘`}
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
      <style>{`
        @keyframes fortuneBambooShake {
          0%, 100% { transform: rotate(0deg) translate(0, 0); }
          15% { transform: rotate(-10deg) translate(-3px, -2px); }
          30% { transform: rotate(10deg) translate(3px, -3px); }
          45% { transform: rotate(-8deg) translate(-2px, 1px); }
          60% { transform: rotate(8deg) translate(2px, -2px); }
          75% { transform: rotate(-5deg) translate(-1px, 0); }
          90% { transform: rotate(4deg) translate(1px, -1px); }
        }
        .fortune-bamboo-shake {
          transform-origin: bottom center;
          animation: fortuneBambooShake 0.34s ease-in-out infinite;
        }
        @keyframes fortuneBlessingGleam {
          0% { transform: translateX(-140%) skewX(-20deg); }
          35%, 100% { transform: translateX(260%) skewX(-20deg); }
        }
        .fortune-blessing-sheen {
          animation: fortuneBlessingGleam 4.2s steps(12) infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .fortune-bamboo-shake {
            animation: none !important;
          }
          .fortune-blessing-sheen {
            animation: none;
            display: none;
          }
        }
      `}</style>

      {/* Handcrafted 16-Bit Warm-Oak Shrine & Carnival Window (Fullscreenable .px-modal) */}
      <div ref={modalRef} tabIndex={-1} className="px-modal max-h-full w-full max-w-4xl outline-none">
        {/* ==================== Single-Line Header ==================== */}
        <div className="px-modal-head flex-nowrap gap-2 px-3 py-1.5 sm:px-4 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822]">
              <PixelUiIcon name="fortune" size={16} />
            </div>
            <h2 className="truncate text-sm font-black tracking-wide sm:text-[15px]">
              每日签筒与幸运转盘
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Streak Plaque */}
            <div className="px-plate hidden py-0.5 text-xs sm:inline-flex">
              <PixelUiIcon name="firework" size={13} />
              <span>连签 {effectiveStreakPreview} 天</span>
            </div>

            {/* Unified Honey Coin Wallet */}
            <div className="px-plate py-0.5 text-xs">
              <PixelUiIcon name="honey" size={14} />
              <span className="tabular-nums">{honeyCoins}</span>
            </div>

            {/* Chunky Crimson Close Button */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="关闭每日签筒与幸运转盘"
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ==================== Two-Column Cozy Content ==================== */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-[#f6e6c4] p-2 text-[#3b210e] sm:p-2.5 [@media(max-height:480px)]:p-1.5 [@media(min-height:560px)]:[[data-px-fullscreen=true]_&]:p-4">
          <div className="grid grid-cols-1 items-stretch gap-2 sm:grid-cols-2 sm:gap-2.5 [@media(max-height:480px)]:gap-1.5 [[data-px-fullscreen=true]_&]:mx-auto [[data-px-fullscreen=true]_&]:h-full [[data-px-fullscreen=true]_&]:w-full [[data-px-fullscreen=true]_&]:max-w-6xl [@media(min-height:560px)]:[[data-px-fullscreen=true]_&]:gap-4">
            {/* ---------- LEFT PANEL: Daily Pixel Fortune Slip ---------- */}
            <section className="px-card flex min-w-0 flex-col justify-between gap-1.5 p-2 sm:p-2.5 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:p-1.5 [@media(min-height:560px)]:[[data-px-fullscreen=true]_&]:p-3.5">
              <div>
                <div className="flex items-center justify-between gap-2 border-b-2 border-[#ba8447] pb-1.5 [@media(max-height:480px)]:pb-1">
                  <div className="flex items-center gap-1.5">
                    <PixelUiIcon name="fortune" size={16} />
                    <h3 className="text-sm font-black text-[#2a170b]">
                      每日福瑞像素签筒
                    </h3>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 border-2 border-[#2a170b] px-2 py-0.5 text-[11px] font-black ${
                      hasDrawnToday
                        ? 'bg-[#dcfce7] text-[#166534]'
                        : 'bg-[#fae094] text-[#381e0c]'
                    }`}
                  >
                    <PixelUiIcon name={hasDrawnToday ? 'check' : 'chest'} size={12} />
                    <span>{hasDrawnToday ? '今日已签到' : '免费 1 次'}</span>
                  </span>
                </div>

                {/* 5-Day Streak Bonus Bar */}
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-2 border-[#2a170b] bg-[#f6e6c4] px-2 py-1 [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#593318]">
                    <span>签到奖励：+20</span>
                    <PixelUiIcon name="honey" size={12} />
                    <span>+ 连签加成</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((day) => {
                      const lit = effectiveStreakPreview >= day;
                      return (
                        <span
                          key={day}
                          title={`连续第 ${day} 天：额外 +${day * STREAK_BONUS_PER_DAY} 蜜罐币`}
                          className={`flex h-5 w-5 items-center justify-center border-2 border-[#2a170b] text-[10px] font-black ${
                            lit
                              ? 'bg-[#e7a93b] text-[#2a170b]'
                              : 'bg-[#e9ce9c] text-[#754a26]'
                          }`}
                        >
                          {day}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Cylinder or Revealed Fortune Slip */}
                {!activeSlip ? (
                  <div className="mt-2 flex flex-col items-center justify-center border-2 border-dashed border-[#6b3d1e] bg-[#f6e6c4] px-3 py-3 [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1.5 [@media(min-height:560px)]:[[data-px-fullscreen=true]_&]:py-6">
                    <PixelBambooCylinder
                      isShaking={isShaking}
                      hasDrawnToday={false}
                      poppedStickColor="#dc2626"
                    />
                    <p className="mt-2 text-center text-xs font-black text-[#3b210e] sm:text-sm [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:text-xs">
                      {isShaking ? '竹签跳动中…' : '轻摇竹签筒，抽取今日灵签'}
                    </p>
                    <div className="mt-1.5 inline-flex items-start gap-1 border border-[#ba8447] bg-[#fff8e1] px-2 py-0.5 text-left text-[10px] font-bold text-[#78350f] [@media(max-height:480px)]:hidden">
                      <PixelUiIcon name="sparkle" size={11} className="mt-0.5 shrink-0" />
                      <span>
                        抽签即激活今日小镇实质运势加持<span className="whitespace-nowrap">（农场·垂钓·厨房·游艺）</span>
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-1.5 space-y-1.5">
                    {/* Compact Top Cylinder + Slip Title */}
                    <div className="flex items-center gap-2 border-2 border-[#2a170b] bg-[#f6e6c4] px-2 py-1">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden">
                        <div className="origin-center scale-[0.33]">
                          <PixelBambooCylinder
                            isShaking={false}
                            hasDrawnToday={true}
                            poppedStickColor={activeSlip.luckyColor.hex}
                          />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="inline-flex items-center gap-1 border-2 px-1.5 py-0.5 text-[10px] font-black"
                            style={{
                              backgroundColor: activeTierStyle?.badgeBg,
                              color: activeTierStyle?.badgeText,
                              borderColor: activeTierStyle?.badgeBorder,
                            }}
                          >
                            {activeTierStyle && (
                              <PixelUiIcon name={activeTierStyle.icon} size={11} />
                            )}
                            <span>{activeTierStyle?.cleanLabel ?? activeSlip.tierLabel}</span>
                          </span>
                          <span className="text-[11px] font-bold text-[#754a26]">
                            {activeSlip.number} · {todayStr}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-sm font-black text-[#2a170b] sm:text-[15px]">
                          「{activeSlip.title}」
                        </div>
                      </div>
                    </div>

                    {/* Fortune Parchment Slip Details */}
                    <div className="overflow-hidden border-2 border-[#2a170b] bg-[#fffdf5]">
                      <div
                        className="flex items-center justify-between border-b-2 border-[#2a170b] px-2.5 py-1 text-[11px] font-black text-[#fffbeb]"
                        style={{
                          backgroundColor: activeTierStyle?.headerBg ?? '#6b3d1e',
                        }}
                      >
                        <span className="inline-flex items-center gap-1">
                          <PixelUiIcon name="notes" size={12} />
                          <span>今日像素运势详签</span>
                        </span>
                        <span className="inline-flex items-center gap-1 border border-[#2a170b] bg-black/25 px-1.5 py-0.5 text-[10px]">
                          <span
                            className="inline-block h-2 w-2 border border-white/80"
                            style={{ backgroundColor: activeSlip.luckyColor.hex }}
                          />
                          <span>幸运色：{activeSlip.luckyColor.name}</span>
                        </span>
                      </div>

                      <div className="space-y-1 p-1.5 text-[11px]">
                        {/* 宜 */}
                        <div className="flex items-start gap-1.5 border border-[#2a170b] bg-[#ecfdf5] px-1.5 py-0.5">
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border border-[#2a170b] bg-[#16a34a] text-[10px] font-black text-white">
                            宜
                          </span>
                          <p
                            title={activeSlip.yi}
                            className="min-w-0 flex-1 break-words font-bold leading-snug text-[#14532d]"
                          >
                            {activeSlip.yi}
                          </p>
                        </div>

                        {/* 忌 */}
                        <div className="flex items-start gap-1.5 border border-[#2a170b] bg-[#fff1f2] px-1.5 py-0.5">
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border border-[#2a170b] bg-[#dc2626] text-[10px] font-black text-white">
                            忌
                          </span>
                          <p
                            title={activeSlip.ji}
                            className="min-w-0 flex-1 break-words font-bold leading-snug text-[#881337]"
                          >
                            {activeSlip.ji}
                          </p>
                        </div>

                        {/* 今日暖心寄语 */}
                        <div className="border border-[#2a170b] bg-[#fef9c3] px-2 py-1">
                          <div className="inline-flex items-center gap-1 text-[10px] font-black text-[#92400e]">
                            <PixelUiIcon name="mail" size={11} />
                            <span>今日暖心寄语</span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 font-semibold leading-snug text-[#3b210e]">
                            {activeSlip.message}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Gleaming Active Town Micro-Blessing Plaque */}
                    {activeBlessing && (
                      <div
                        className="relative overflow-hidden border-2 border-[#2a170b] bg-gradient-to-r from-[#fff8dc] via-[#fef0b8] to-[#fff5cf] px-2 py-1.5 shadow-[inset_0_2px_0_#ffffff,inset_0_-2px_0_#d9a54c]"
                        style={{
                          borderLeftWidth: '5px',
                          borderLeftColor: activeBlessing.accent,
                        }}
                      >
                        {/* Subtle stepped pixel gleam sweep */}
                        <span
                          aria-hidden="true"
                          className="fortune-blessing-sheen pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/55 to-transparent"
                        />

                        <div className="relative flex flex-wrap items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-wide text-[#78350f]">
                            <PixelUiIcon name="sparkle" size={12} />
                            <span>今日运势实质加持 · 已生效</span>
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-0.5 border border-[#2a170b]/70 bg-[#462410] px-1.5 py-0.5 text-[10px] font-bold text-[#fde59c]">
                            <PixelUiIcon name="clock" size={10} />
                            <span>今日 24:00 前有效</span>
                          </span>
                        </div>

                        <div className="relative mt-1 flex items-start gap-2">
                          <div
                            className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#2a170b] shadow-[inset_0_2px_0_rgba(255,255,255,0.4)]"
                            style={{ backgroundColor: activeBlessing.accent }}
                          >
                            <PixelUiIcon
                              name={BLESSING_ICON_MAP[activeBlessing.id]}
                              size={15}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-black text-[#2a170b]">
                                ◆ {activeBlessing.name}
                              </span>
                              <span
                                className="inline-flex items-center border border-[#2a170b] px-1.5 py-0.5 text-[10px] font-black text-white"
                                style={{ backgroundColor: activeBlessing.accent }}
                              >
                                ★ {activeBlessing.shortLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 break-words text-[10px] font-bold leading-snug text-[#593318]" title={activeBlessing.effectDesc}>
                              {activeBlessing.effectDesc}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {checkInRewardFlash && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="flex flex-wrap items-center justify-between gap-1 border-2 border-[#2a170b] bg-[#fae094] px-2.5 py-1 text-[11px] font-black text-[#381e0c]"
                      >
                        <span className="inline-flex items-center gap-1">
                          <PixelUiIcon name="sparkle" size={12} />
                          <span>签到奖励已入账！</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span>
                            +{checkInRewardFlash.base} 基础 + {checkInRewardFlash.bonus} 连签 ={' '}
                          </span>
                          <span className="text-[#b91c1c]">+{checkInRewardFlash.total}</span>
                          <PixelUiIcon name="honey" size={12} />
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Draw Action Footer */}
              <div className="pt-1 [@media(max-height:480px)]:pt-0.5">
                {!hasDrawnToday ? (
                  <button
                    type="button"
                    disabled={isShaking}
                    onClick={handleDrawDailyFortune}
                    className="px-btn px-btn-accent w-full py-2 px-4 text-sm disabled:opacity-65 [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:py-1.5 [@media(max-height:480px)]:text-xs"
                  >
                    <PixelUiIcon name="sparkle" size={15} />
                    <span>
                      {isShaking
                        ? '抽签中…'
                        : `免费抽签（+${
                            BASE_CHECKIN_REWARD +
                            STREAK_BONUS_PER_DAY *
                              Math.min(effectiveStreakPreview + 1, MAX_STREAK_BONUS_DAYS)
                          } 蜜罐币）`}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="flex w-full cursor-not-allowed items-center justify-center gap-1.5 border-2 border-[#2a170b] bg-[#e9ce9c] px-3 py-1.5 text-center text-xs font-black text-[#593318]"
                  >
                    <PixelUiIcon name="clock" size={13} />
                    <span>今日已签 · 明日 00:00 刷新</span>
                  </button>
                )}
              </div>
            </section>

            {/* ---------- RIGHT PANEL: Pixel Lucky Wheel ---------- */}
            <section className="px-card flex min-w-0 flex-col justify-between gap-1.5 p-2 sm:p-2.5 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:p-1.5 [@media(min-height:560px)]:[[data-px-fullscreen=true]_&]:p-3.5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5 border-b-2 border-[#ba8447] pb-1.5 [@media(max-height:480px)]:pb-1">
                  <div className="flex shrink-0 items-center gap-1.5">
                    <PixelUiIcon name="star" size={16} />
                    <h3 className="text-sm font-black text-[#2a170b]">
                      像素幸运大转盘
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 border-2 border-[#2a170b] px-2 py-0.5 text-[11px] font-black ${
                        hasFreeSpinToday
                          ? 'bg-[#dcfce7] text-[#166534]'
                          : 'bg-[#fae094] text-[#381e0c]'
                      }`}
                    >
                      <PixelUiIcon
                        name={hasFreeSpinToday ? 'chest' : 'honey'}
                        size={12}
                      />
                      <span>
                        {hasFreeSpinToday
                          ? '今日免费 1 转'
                          : `加转余 ${extraSpinsRemainingToday}/${MAX_EXTRA_SPINS_PER_DAY}`}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Crisp 300×300 Zero-Blur Canvas Wheel */}
                <div className="mt-2 flex flex-col items-center justify-center [@media(max-height:480px)]:mt-1 [@media(min-height:560px)]:[[data-px-fullscreen=true]_&]:mt-4">
                  <div className="relative max-w-full border-[3px] border-[#2a170b] bg-[#462410] p-1 shadow-[inset_0_0_0_2px_#b87c47,3px_3px_0_0_rgba(10,6,4,0.45)]">
                    <canvas
                      ref={canvasRef}
                      width={WHEEL_SIZE}
                      height={WHEEL_SIZE}
                      className="pixel-art block aspect-square h-[196px] w-[196px] max-w-full md:h-[228px] md:w-[228px] [@media(max-height:480px)]:!h-[138px] [@media(max-height:480px)]:!w-[138px] [@media(min-height:560px)]:[[data-px-fullscreen=true]_&]:!h-[296px] [@media(min-height:560px)]:[[data-px-fullscreen=true]_&]:!w-[296px]"
                    />
                  </div>
                </div>

                {/* Result Banner / Friendly Info */}
                <div className="mt-2 flex min-h-[32px] items-center justify-center [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:min-h-[24px]">
                  {wheelNotice ? (
                    <div
                      role="alert"
                      className="flex w-full items-center justify-center gap-1.5 border-2 border-[#2a170b] bg-[#ffe4e6] px-3 py-1 text-center text-xs font-black text-[#991b1b] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px]"
                    >
                      <PixelUiIcon name="warning" size={14} />
                      <span>{wheelNotice}</span>
                    </div>
                  ) : lastWheelWin ? (
                    <div
                      role="status"
                      aria-live="polite"
                      className={`flex w-full items-center justify-center gap-1.5 border-2 border-[#2a170b] px-3 py-1 text-center text-xs font-black [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px] ${
                        lastWheelWin.wedge.isJackpot
                          ? 'bg-[#fae094] text-[#991b1b]'
                          : 'bg-[#dcfce7] text-[#14532d]'
                      }`}
                    >
                      <PixelUiIcon
                        name={lastWheelWin.wedge.isJackpot ? 'crown' : 'star'}
                        size={14}
                      />
                      <span>
                        {lastWheelWin.wasFree ? '每日免费转盘命中：' : '幸运加转命中：'}
                        +{lastWheelWin.wedge.coins} 蜜罐币
                        {lastWheelWin.wedge.isJackpot ? '（皇冠大奖！）' : '！'}
                      </span>
                      <PixelUiIcon name="honey" size={13} />
                    </div>
                  ) : (
                    <div className="flex w-full items-center justify-center gap-1 border-2 border-[#2a170b] bg-[#f6e6c4] px-3 py-1 text-center text-xs font-bold text-[#593318] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px]">
                      <span>最高</span>
                      <span className="inline-flex items-center gap-0.5 font-black text-[#b91c1c]">
                        <PixelUiIcon name="crown" size={12} />
                        <span>+88</span>
                        <PixelUiIcon name="honey" size={12} />
                      </span>
                      <span>· 每日首转免费</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Spin Button */}
              <div className="pt-1 [@media(max-height:480px)]:pt-0.5">
                <button
                  ref={spinBtnRef}
                  type="button"
                  disabled={
                    isSpinning ||
                    (!hasFreeSpinToday && (!canExtraSpinToday || !canAffordExtraSpin))
                  }
                  onClick={handleSpinWheel}
                  className={`px-btn w-full py-2 px-4 text-sm disabled:cursor-not-allowed disabled:opacity-55 [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:py-1.5 [@media(max-height:480px)]:text-xs ${
                    hasFreeSpinToday ? '' : 'px-btn-accent'
                  }`}
                  style={
                    hasFreeSpinToday
                      ? ({
                          '--px-btn-bg': '#3bb873',
                          '--px-btn-bg2': '#248f55',
                          '--px-btn-hi': '#8cf0b2',
                          '--px-btn-lo': '#145732',
                          '--px-btn-fg': '#f3fff8',
                        } as React.CSSProperties)
                      : undefined
                  }
                >
                  <PixelUiIcon
                    name="fortune"
                    size={15}
                    className={isSpinning ? 'animate-spin motion-reduce:animate-none' : ''}
                  />
                  <span>
                    {isSpinning
                      ? '转盘旋转中…'
                      : hasFreeSpinToday
                        ? '免费转动转盘'
                        : !canExtraSpinToday
                          ? `今日加转已用完 (0/${MAX_EXTRA_SPINS_PER_DAY})`
                          : canAffordExtraSpin
                            ? `${EXTRA_SPIN_COST} 蜜罐币再转一次 (${extraSpinsRemainingToday}/${MAX_EXTRA_SPINS_PER_DAY})`
                            : `蜜罐币不足（需 ${EXTRA_SPIN_COST}）`}
                  </span>
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
