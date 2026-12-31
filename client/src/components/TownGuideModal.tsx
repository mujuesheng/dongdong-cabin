import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { soundEngine } from '../lib/sound';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { loadTreasureHuntState, TREASURE_CLUES, TREASURE_REWARD_COINS } from '../lib/townTreasureHunt';
import { TOWN_ACHIEVEMENTS } from '../lib/townAchievements';
import { PASSPORT_TITLES } from '../lib/townPassport';
import { EDITION } from '../lib/editionConfig';
import { PET_SPECIES_OPTIONS, SPECIES_OPTIONS } from '../lib/character';
import { WORLD_ZONES, type WorldZone } from '../lib/world';
import { getWorldZoneLockInfo, MAIN_STORY_CHANGED_EVENT } from '../lib/mainStoryScript';
import {
  GAMEPLAY_LOOP_CHANGED_EVENT,
  getActiveDailyFortuneBlessing,
} from '../lib/townGameplayLoop';
import {
  TOWN_RARITY_META,
  getDailyFishingForecast,
} from '../lib/townEconomy';
import {
  ARCADE_META_UPDATED_EVENT,
  DAILY_ARCADE_CHALLENGE_REWARD,
  getArcadeHubSummary,
  getCanonicalArcadeRosterIds,
} from '../lib/arcadeMeta';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

const GUIDE_ARCADE_TITLES: Readonly<Record<string, string>> = {
  dungeon: '福瑞的地牢冒险',
  dorm: '躺平发育·猛鬼宿舍',
  train: 'K404 午夜规则怪谈列车',
  skyrunner3d: '3D 星穹滑翔跑酷',
  rhythm: '福瑞像素节奏大师',
  breakout: '霓虹像素打砖块',
  pinball: '福瑞霓虹像素弹珠台',
  cipher: '福瑞星穹机关密室',
  liarsBar: '福瑞骗子酒馆',
  landlord: '福瑞欢乐斗地主',
  pacman: '光追恐怖吃豆人',
  minesweeper: '福瑞像素扫雷',
  gomoku: '福瑞星辰五子棋',
  furry2048: '福瑞萌宠 2048',
  neonsnake: '霓虹星穹贪吃蛇',
  memory: '福瑞记忆翻牌大挑战',
  galaga: '星穹像素弹幕防御战',
  tetris: '霓虹像素俄罗斯方块',
  archery: '福瑞像素箭术大赛',
  monopoly: '福瑞大富翁·小镇环游',
  whack: '福瑞像素疾风打地鼠',
  mahjong: '福瑞麻将连连看',
  racer: '霓虹星穹像素赛车',
  gaokao: '高考六科·零基础学院',
  csquiz: '东东计科·刷题像素擂台',
  demidovich: '吉米多维奇·LaTeX刷题',
  leetcode100: '力扣热题 100',
  blackjack: '福瑞幸运 21 点茶馆',
  bubble: '福瑞星光泡泡龙',
};

function getGuideArcadeRosterIds(): readonly string[] {
  return getCanonicalArcadeRosterIds(!EDITION.hasStudyFeatures);
}

const GUIDE_ARCADE_COUNT = getGuideArcadeRosterIds().length;

function cleanGuideHighlight(raw: string): string {
  return raw
    .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const ZONE_PIXEL_ICON: Record<WorldZone, PixelUiIconName> = {
  pond: 'rain',
  farm: 'sun',
  yard: 'door',
  station: 'compass',
  seaside: 'rain',
  hotspring: 'spring',
  market: 'firework',
  living: 'decor',
  loft: 'gamepad',
  sunroom: 'star',
  arcade: 'arcade',
  dungeon: 'dungeon',
  dorm: 'skull',
  train: 'compass',
  school: 'books',
  zhaosheng: 'hall',
  fortress: 'shield',
  barn: 'paw',
  windmill: 'settings',
  school_interior: 'book',
  zhaosheng_interior: 'crown',
  seaside_cafe: 'honey',
  lighthouse_interior: 'star',
  lighthouse_mystery: 'sparkle',
  aurora: 'winter',
  snowstorm_manor: 'winter',
  maple_town: 'autumn',
  maple_parade: 'firework',
  zoo_plaza: 'paw',
  midnight_zoo: 'warning',
  coral_island: 'summer',
  ghost_ship: 'compass',
  fortress_interior: 'shield',
  ramen_interior: 'honey',
  magic_shop_interior: 'wand',
  tavern_interior: 'hall',
  cloud_observatory: 'star',
  amber_museum: 'warning',
  midnight_cinema: 'sparkle',
  honey_mill: 'honey',
};

function getGuideZoneDesc(zone: (typeof WORLD_ZONES)[number]): string {
  if (!EDITION.isPureGame) return zone.desc;
  if (zone.id === 'yard') return '福瑞小镇木屋正门与信箱';
  if (zone.id === 'living') return '百变家具主题、图鉴书架与神秘宝箱';
  if (zone.id === 'arcade') {
    return '可漫步实体像素游艺厅：多台微缩街机、赛车座舱、弹珠台、酒馆牌桌与桌游雅座，点击即玩全部内置游戏！';
  }
  return zone.desc;
}

export type TownGuideModalKey =
  | 'arcade'
  | 'trophy'
  | 'passport'
  | 'treasure'
  | 'fortune'
  | 'pet'
  | 'aquarium'
  | 'kitchen'
  | 'dailynews'
  | 'photo'
  | 'musicbox'
  | 'jukebox'
  | 'guestbook'
  | '3dview';

export interface TownGuideModalProps {
  open: boolean;
  onClose: () => void;
  onJumpZone?: (zone: WorldZone) => void;
  onOpenModal?: (modal: TownGuideModalKey) => void;
}

type GuideTabId = 'zones' | 'features' | 'controls' | 'secrets';
type ZoneFilter = 'all' | 'outdoor' | 'indoor' | 'underground';

interface ZoneHighlightMeta {
  badge: string;
  tagline: string;
  highlights: readonly string[];
  accentBorder: string;
  accentBg: string;
  accentText: string;
}

const ZONE_HIGHLIGHTS: Record<WorldZone, ZoneHighlightMeta> = {
  pond: {
    badge: '户外景区',
    tagline: '波光粼粼的栈桥垂钓与漂流瓶奇遇',
    highlights: ['节奏垂钓收集鱼种', '打捞随机漂流瓶', '渔获入驻活体水族箱'],
    accentBorder: 'border-sky-700/40',
    accentBg: 'bg-sky-100/80',
    accentText: 'text-sky-900',
  },
  farm: {
    badge: '户外景区',
    tagline: '金黄麦浪、木质风车与悠闲田园种植',
    highlights: ['播种浇水收获作物', '农场小鸡互动', '食材直通像素厨房'],
    accentBorder: 'border-emerald-700/40',
    accentBg: 'bg-emerald-100/80',
    accentText: 'text-emerald-900',
  },
  yard: {
    badge: '户外景区',
    tagline: EDITION.isPureGame
      ? '福瑞小屋的正门广场、烟花秀、巡游NPC与拍立得取景地'
      : '东东小屋的正门广场、烟花秀、巡游NPC与拍立得取景地',
    highlights: [
      '推门进入温馨木屋',
      EDITION.isPureGame ? '互动烟花秀 & 福瑞小镇日报' : '互动烟花秀 & 东东小镇日报',
      '四季切换 & 拍立得',
    ],
    accentBorder: 'border-amber-700/40',
    accentBg: 'bg-amber-100/80',
    accentText: 'text-amber-900',
  },
  station: {
    badge: '铁道枢纽',
    tagline: '迷雾森林车站 · K404 午夜怪谈列车发车站与跨地区专列站台',
    highlights: ['登上 K404 午夜规则怪谈列车', '通关后永久解锁潮汐海滨专列', '复古自动贩卖机与星穹线索'],
    accentBorder: 'border-teal-700/40',
    accentBg: 'bg-teal-100/80',
    accentText: 'text-teal-900',
  },
  seaside: {
    badge: '铁道新域',
    tagline: '通关 K404 列车后永久解锁的阳光海港、赶海沙滩与星穹灯塔',
    highlights: ['金色沙滩潮汐赶海（12种海宝图鉴）', '栈桥深海垂钓（10种海洋生物）', '登塔观星许愿 & 海獭阿浪小馆'],
    accentBorder: 'border-cyan-700/45',
    accentBg: 'bg-cyan-100/85',
    accentText: 'text-cyan-950',
  },
  hotspring: {
    badge: '户外景区',
    tagline: '竹林飘樱露天汤池、山顶观星与樱花茶亭品茗',
    highlights: ['露天温泉泡汤回血', '山顶观星台仰望星河', '樱花茶亭品抹茶 & 石灯铭文'],
    accentBorder: 'border-rose-700/40',
    accentBg: 'bg-rose-100/80',
    accentText: 'text-rose-900',
  },
  market: {
    badge: '户外景区',
    tagline: '灯火通明的福瑞夜市：拉面馆、风语酒馆（含扭蛋机）、RF魔导屋与实体电玩城',
    highlights: [
      '拉面馆 & 海獭奶茶小馆',
      '风语酒馆（凌巽委托板 + 16款扭蛋机）',
      `实体像素电玩城（${GUIDE_ARCADE_COUNT}款内置游戏）`,
    ],
    accentBorder: 'border-orange-700/40',
    accentBg: 'bg-orange-100/80',
    accentText: 'text-orange-900',
  },
  living: {
    badge: '小屋室内',
    tagline: '6大风格自由混搭的百变客厅、厨房与神秘木箱',
    highlights: [
      '6套主题 · 8槽位随机混搭',
      '12道像素料理厨房',
      EDITION.hasStudyFeatures ? '神秘木箱与笔记书架' : '神秘木箱与图鉴书架',
    ],
    accentBorder: 'border-amber-800/45',
    accentBg: 'bg-amber-100/90',
    accentText: 'text-amber-950',
  },
  loft: {
    badge: '小屋室内',
    tagline: EDITION.hasStudyFeatures
      ? '私藏游戏机名片墙、复古街机与天窗观星阁'
      : '复古像素街机、黑胶点唱机与天窗观星阁',
    highlights: EDITION.hasStudyFeatures
      ? ['主机名片墙 & 游戏档案', '阁楼街机与点唱机', '阁楼望远镜夜观星空']
      : ['复古像素街机随手开玩', '黑胶点唱机自由换曲', '阁楼望远镜夜观星空'],
    accentBorder: 'border-indigo-700/40',
    accentBg: 'bg-indigo-100/80',
    accentText: 'text-indigo-900',
  },
  sunroom: {
    badge: '安全乡展馆',
    tagline: EDITION.isPureGame
      ? '穹顶黄铜天文望远镜与全镇成就、海洋标本、怪谈档案展厅'
      : '穹顶黄铜天文望远镜与东东全站成就、海洋标本、怪谈档案展厅',
    highlights: ['穹顶望远镜观星许愿 & 旋转星象仪', '传奇兵器奖杯与贝壳鱼获玻璃展柜', 'K404 怪谈档案柜与星夜茶座'],
    accentBorder: 'border-indigo-700/45',
    accentBg: 'bg-indigo-100/85',
    accentText: 'text-indigo-950',
  },
  arcade: {
    badge: '小屋室内',
    tagline: EDITION.hasStudyFeatures
      ? `可漫步实体像素游艺厅：微缩街机、赛车座舱、牌桌与刷题桌，直达 ${GUIDE_ARCADE_COUNT} 款内置游戏`
      : `可漫步实体像素游艺厅：微缩街机、赛车座舱、弹珠台与桌游牌桌，直达 ${GUIDE_ARCADE_COUNT} 款内置游戏`,
    highlights: EDITION.hasStudyFeatures
      ? [`多台微缩可互动机台直达 ${GUIDE_ARCADE_COUNT} 款游戏`, 'OutRun赛车舱 / 弹珠台 / 3D跑酷舱', '吉米多维奇 / 力扣100 / 计科抢答台']
      : [`多台微缩可互动机台直达 ${GUIDE_ARCADE_COUNT} 款游戏`, 'OutRun赛车舱 / 弹珠台 / 3D跑酷舱', '棋牌茶馆 / 街机经典 / 节奏音游'],
    accentBorder: 'border-fuchsia-700/45',
    accentBg: 'bg-fuchsia-100/85',
    accentText: 'text-fuchsia-950',
  },
  dungeon: {
    badge: '地下冒险',
    tagline: '五大职业横向动作肉鸽地牢、召唤流与深渊首领战',
    highlights: ['5大职业 · 3大层随机房', '10上限召唤大军 & 神器', '下劈弹刀 & 隐藏裂纹密墙'],
    accentBorder: 'border-purple-700/45',
    accentBg: 'bg-purple-100/85',
    accentText: 'text-purple-950',
  },
  dorm: {
    badge: '诡异副本',
    tagline: '阁楼 404 号门背后的反向塔防生存副本：关门躺平抵御猎梦者',
    highlights: ['抢床关门躺平赚金币', '升床升门建炮台游戏机', '抵御或化身暗影猎梦者'],
    accentBorder: 'border-[#786c5c]/45',
    accentBg: 'bg-[#ede6d8]',
    accentText: 'text-[#2a251f]',
  },
  train: {
    badge: '支线怪谈',
    tagline: '中式规则怪谈 6 节可漫步车厢副本：真假守则推理与破晓制动',
    highlights: ['交叉比对官方守则与前任红字批注', 'SAN 理智污染 + 闭眼/屏息躲藏', '通关解锁超炫酷 404 星穹专列与豪华观景车厢'],
    accentBorder: 'border-rose-800/50',
    accentBg: 'bg-rose-100/85',
    accentText: 'text-rose-950',
  },
  school: {
    badge: '剧情副本',
    tagline: '绒谷第一学园 · 《重启高三》剧情副本',
    highlights: ['化身银耳雪狐「苏晴」，重返高考前十四天追查离奇谜团', '亲手走位探索 + 角色悬浮气泡演出 + 毒舌副本系统吐槽', '收集13种花式死亡图鉴 · 通关赢 +120 蜜罐币与专属荣誉匾'],
    accentBorder: 'border-sky-700/50',
    accentBg: 'bg-sky-100/85',
    accentText: 'text-sky-950',
  },
  zhaosheng: {
    badge: '剧情副本',
    tagline: '昭盛绒光集团大楼 · 《真假千金》剧情副本',
    highlights: ['化身阔别二十年归来的曜石黑豹「沈昭宁」，直面豪门暗流', '亲手走位搜证 + 步步为营的商战抉择与惊艳反转', '收集14种花式死亡图鉴 · 通关赢 +150 蜜罐币与专属荣誉金印'],
    accentBorder: 'border-violet-700/50',
    accentBg: 'bg-violet-100/85',
    accentText: 'text-violet-950',
  },
  fortress: {
    badge: '剧情副本',
    tagline: '雾岭三层老宅堡垒 · 《末世重生》剧情副本',
    highlights: ['化身重返灾前72小时的柴犬「林越」，联手林爷爷守卫家园', '争分夺秒筹备物资与防线，在丧尸危机中走出绝境', '收集14种花式死亡图鉴 · 通关赢 +150 蜜罐币与专属钢铁盾'],
    accentBorder: 'border-teal-700/50',
    accentBg: 'bg-teal-100/85',
    accentText: 'text-teal-950',
  },
  barn: {
    badge: '可进建筑',
    tagline: '农场红谷仓内部 · 挤鲜奶与草垛小憩',
    highlights: ['拜访室内专属 NPC 花牛大婶「奶糖」领每日欢迎赏金', '挤鲜奶/打奶油互动 + 摸摸奶牛小绵羊', '坐在软绵绵干草垛上歇脚听谷仓风声'],
    accentBorder: 'border-rose-700/50',
    accentBg: 'bg-rose-100/85',
    accentText: 'text-rose-950',
  },
  windmill: {
    badge: '可进建筑',
    tagline: '农场风车塔内部 · 旋转木齿轮与石磨',
    highlights: [
      '拜访老獾技师「风伯」了解风车传动机械',
      '转动石磨磨小麦触发金灿灿麦粉粒子',
      EDITION.isPureGame ? '凭窗远眺福瑞绒谷田野风光' : '凭窗远眺东东绒谷田野风光',
    ],
    accentBorder: 'border-amber-700/50',
    accentBg: 'bg-amber-100/85',
    accentText: 'text-amber-950',
  },
  school_interior: {
    badge: '可进建筑',
    tagline: '绒谷第一学园 · 阳光高三教室内部',
    highlights: ['拜访学委猫头鹰「周明」与图书管理员垂耳兔「米粒」', '落座阳光课桌、黑板画小狐狸简笔画、走廊喝温水', '教室内可直接重温《重启高三》剧情副本'],
    accentBorder: 'border-sky-700/50',
    accentBg: 'bg-sky-100/85',
    accentText: 'text-sky-950',
  },
  zhaosheng_interior: {
    badge: '可进建筑',
    tagline: '昭盛集团大楼 · 晶辉大堂内部',
    highlights: ['拜访前台礼仪白猫「林汐」与大堂安保柴犬「陈锐」', '落座丝绒沙发、品尝现磨美式、轻触全息徽章', '大堂内可直接开启《真假千金》剧情副本'],
    accentBorder: 'border-indigo-700/50',
    accentBg: 'bg-indigo-100/85',
    accentText: 'text-indigo-950',
  },
  seaside_cafe: {
    badge: '可进建筑',
    tagline: '海獭阿浪小馆 · 漂流木海景咖啡馆内部',
    highlights: ['拜访甜点橘猫学徒「珠珠」与现烤黄油可颂柜', '坐吧台品海盐焦糖拿铁（每日领赏金）', '伴着复古爵士黑胶原地摇摆起舞'],
    accentBorder: 'border-orange-700/50',
    accentBg: 'bg-orange-100/85',
    accentText: 'text-orange-950',
  },
  lighthouse_interior: {
    badge: '可进建筑',
    tagline: '星穹古灯塔 · 螺旋守夜厅',
    highlights: ['拜访老海鸥船长「白帆」与古航海图桌', '透过黄铜望远镜眺望雾海航线', '由此开启全新《雾海灯塔 · 守夜人回声》纯剧情推理副本'],
    accentBorder: 'border-cyan-700/50',
    accentBg: 'bg-cyan-100/85',
    accentText: 'text-cyan-950',
  },
  lighthouse_mystery: {
    badge: '纯剧情推理',
    tagline: '《雾海灯塔 · 守夜人回声》4 层古灯塔探秘',
    highlights: ['自由攀登 4 层灯塔搜集 5 件关键航海线索', '悬浮气泡福瑞角色剧场演绎，双禁忌死局收录与无损回溯', '通关点亮星穹菲涅尔棱镜并赢得 +160 蜜罐币'],
    accentBorder: 'border-blue-700/50',
    accentBg: 'bg-blue-100/85',
    accentText: 'text-blue-950',
  },
  aurora: {
    badge: '北方雪镇',
    tagline: '极光雪松镇 · 极光飘带与冬日童话雪镇',
    highlights: ['拜访雪狐霜糖、北极熊冰岩与企鹅滑冰教练圆滚滚', '热可可木屋品热饮、冰湖畔长椅赏极光、敲雪松钟楼', '踏上雪岭通往经典《暴风雪山庄》古堡密室副本'],
    accentBorder: 'border-cyan-600/50',
    accentBg: 'bg-cyan-50/90',
    accentText: 'text-cyan-950',
  },
  snowstorm_manor: {
    badge: '经典推理',
    tagline: '《暴风雪山庄 · 雪松古堡密室录》6 房搜证剧场',
    highlights: ['暴风雪封锁的 6 间古堡密室自由漫步探索与搜证', '访谈 5 位福瑞宾客记录侦探手账，含禁忌死局收录与即时回溯', '揭开极光星晶怀表真相，赢雪庄名侦探勋章与 +200 蜜罐币'],
    accentBorder: 'border-violet-700/50',
    accentBg: 'bg-violet-100/85',
    accentText: 'text-violet-950',
  },
  maple_town: {
    badge: '东方秋镇',
    tagline: '赤枫古镇 · 红叶锦鲤拱桥与升空天灯',
    highlights: ['拜访赤狐巫女绯樱、柴犬团子丸与浣熊油纸君', '团子丸鲷鱼烧抹茶摊暖心小坐、古社挂祈愿绘马', '穿过夜行鸟居直通《赤枫百鬼夜行》规则怪谈副本'],
    accentBorder: 'border-red-700/50',
    accentBg: 'bg-red-50/90',
    accentText: 'text-red-950',
  },
  maple_parade: {
    badge: '规则怪谈',
    tagline: '《赤枫百鬼夜行 · 红灯笼守则录》5 景民俗探秘',
    highlights: ['漫步 5 处灯火秋巷搜集 6 条红灯笼守则线索', '悬浮气泡福瑞民俗剧场，双禁忌死局收录与无损回溯', '点亮月见主灯护送百灯归队，赢 +180 蜜罐币'],
    accentBorder: 'border-rose-700/50',
    accentBg: 'bg-rose-100/85',
    accentText: 'text-rose-950',
  },
  midnight_zoo: {
    badge: '规则怪谈',
    tagline: '《404 午夜动物园 · 守则怪谈漫游》5 区月夜搜证',
    highlights: ['自由探索 5 大月光展区，辨析真假《园区游客守则》', '探访神秘幽蓝鲸鱼水族馆与白狮广场，访谈 5 位职员', '揭开 00:04 封园与天幕放映真相，赢 +200 蜜罐币'],
    accentBorder: 'border-indigo-700/50',
    accentBg: 'bg-indigo-100/85',
    accentText: 'text-indigo-950',
  },
  coral_island: {
    badge: '热带群岛',
    tagline: '珊瑚珍珠岛 · 荧光蓝海夜潮与热带椰林',
    highlights: ['拜访鹦鹉调饮师彩羽、海龟船匠青壳与海豚泡泡', '彩羽椰汁吧小坐喝冰椰汁、巨型珍珠贝壳祈愿', '登上栈桥幽灵帆船开启《星潮幽灵船》航海推理副本'],
    accentBorder: 'border-teal-600/50',
    accentBg: 'bg-teal-50/90',
    accentText: 'text-teal-950',
  },
  ghost_ship: {
    badge: '航海推理',
    tagline: '《星潮幽灵船 · 珍珠罗盘航海录》5 层古帆船探秘',
    highlights: ['自由穿梭 5 层古帆船舱室搜集 6 件星潮航海证物', '与虎鲸船长墨潮、红狐大副赤尾等 5 位船员互动演绎', '重聚珍珠星核扬帆起航，赢 +200 蜜罐币'],
    accentBorder: 'border-cyan-700/50',
    accentBg: 'bg-cyan-100/85',
    accentText: 'text-cyan-950',
  },
  fortress_interior: {
    badge: '可进建筑',
    tagline: '雾岭老宅 · 地下安全屋内部',
    highlights: ['拜访德牧安全官「铁盾」查看外围警戒雷达', '铸铁炉烤手煮热汤（每日领赏金）', '安全屋内可直接开启《末世重生》剧情副本'],
    accentBorder: 'border-emerald-700/50',
    accentBg: 'bg-emerald-100/85',
    accentText: 'text-emerald-950',
  },
  ramen_interior: {
    badge: '可进建筑',
    tagline: '福瑞夜市 · 蓝熊猫拉面馆内部',
    highlights: ['拜访蓝熊猫店长「拉面」与赤狐主厨「阿焰」领每日欢迎礼', '吧台嗦热腾腾豚骨拉面（每日赏金）+ 现摇波霸奶茶', '暖红灯笼角落伴随夜市轻音乐随节拍摇摆'],
    accentBorder: 'border-amber-700/50',
    accentBg: 'bg-amber-100/85',
    accentText: 'text-amber-950',
  },
  magic_shop_interior: {
    badge: '可进建筑',
    tagline: '福瑞夜市 · RF崔铭哲的星弦魔法杂货铺',
    highlights: ['拜访蓝白金瞳魔导狼「RF崔铭哲」领每日魔法问候礼', '8 款奇趣魔法小玩意随心选购与现场施放把玩', '吟游诗人竖琴弹唱治愈曲，释放治愈星辉并领每日赏金'],
    accentBorder: 'border-indigo-700/50',
    accentBg: 'bg-indigo-100/85',
    accentText: 'text-indigo-950',
  },
  tavern_interior: {
    badge: '可进建筑',
    tagline: '福瑞夜市 · 风语酒馆（活态 NPC 聚集地 & 凌巽委托板）',
    highlights: ['偶遇风系龙「凌巽(0x)」：有时在吧台小酌、有时在委托板挑单、有时外出看风景', '全镇 NPC 活态作息：白天多在户外闲逛，傍晚与夜晚会陆续来酒馆喝酒聊天', '冒险者委托悬赏板接取凌巽专属委托赚蜜罐币，吧台端杯小酌+壁炉烤手'],
    accentBorder: 'border-amber-700/55',
    accentBg: 'bg-amber-100/85',
    accentText: 'text-amber-950',
  },
  zoo_plaza: {
    badge: '地标广场',
    tagline: '404 午夜动物园 · 宏伟正门广场',
    highlights: ['宏伟哥特铁艺大门、双石狮雕像与霓虹招牌', '远眺右翼幽蓝蓝鲸玻璃穹顶馆与右侧复古售票亭', '穿过中央铁门即可踏入《404 午夜动物园》规则怪谈副本'],
    accentBorder: 'border-sky-700/50',
    accentBg: 'bg-sky-100/85',
    accentText: 'text-sky-950',
  },
  cloud_observatory: {
    badge: '新奇境副本',
    tagline: '《停摆的云钟天文馆》5 厅高空蒸汽星象解谜',
    highlights: ['一键切换「白昼云海 / 星夜观测」双界天象拨盘发现隐藏线索', '挑战「铜钟星盘齿轮锁」与「星轨棱镜折射」两大机关', '重启停摆于 04:04 的云端天文钟，首次通关赢 +160 蜜罐币'],
    accentBorder: 'border-sky-700/55',
    accentBg: 'bg-sky-100/85',
    accentText: 'text-sky-950',
  },
  amber_museum: {
    badge: '新奇境副本',
    tagline: '《第 0 号展厅：琥珀回声》地下晶窟规则怪谈',
    highlights: ['操控「暖光手电 / 紫晶 UV 验真光」双模光锥扫描化石展柜', '破解「琥珀声纹调谐仪」与「夜班守则伪展品验真台」机关', '查明第 0 号封存展厅真相，首次通关赢 +160 蜜罐币'],
    accentBorder: 'border-amber-700/55',
    accentBg: 'bg-amber-100/85',
    accentText: 'text-amber-950',
  },
  midnight_cinema: {
    badge: '新奇境副本',
    tagline: '《午夜加映：胶片第 13 排》三银幕穿越推理',
    highlights: ['实时切换「黑白默片 / 霓虹街机 / 童话绘本」三大电影现实滤镜', '通关「35mm 胶片剪辑拼帧台」与「三色棱镜同步放映机」', '解救银幕内的放映员，首次通关赢 +160 蜜罐币'],
    accentBorder: 'border-rose-700/55',
    accentBg: 'bg-rose-100/85',
    accentText: 'text-rose-950',
  },
  honey_mill: {
    badge: '新奇境副本',
    tagline: '《百年蜜酵失窃案 · 风车蜜坊谷》治愈系法庭推理',
    highlights: ['零跳吓温暖阳光风车谷，开启「蜜香寻迹」追踪花粉与蜜渍脚印', '体验「百年蜜酵配比还原台」与「风车法庭·异议指证」三回合对质', '探秘小镇「蜜罐币」百年起源，首次通关赢 +160 蜜罐币'],
    accentBorder: 'border-yellow-700/55',
    accentBg: 'bg-yellow-100/85',
    accentText: 'text-yellow-950',
  },
};

interface FeatureCardDef {
  id: string;
  icon: PixelUiIconName;
  title: string;
  category: string;
  desc: string;
  badgeText: string;
  modal?: TownGuideModalKey;
  zone?: WorldZone;
  actionHint?: string;
}

const FEATURE_CARDS: readonly FeatureCardDef[] = [
  {
    id: 'seasons',
    icon: 'spring',
    title: '四季气候切换与联动',
    category: '动态气候',
    desc: '支持春夏秋冬四季气候切换（与拍立得印章、场景植被粒子联动），随心漫步春樱、夏萤、秋枫与冬雪像素小镇！',
    badgeText: '四季联动',
    zone: 'yard',
    actionHint: '户外右下角切换',
  },
  {
    id: 'dailynews',
    icon: 'news',
    title: EDITION.isPureGame ? '福瑞小镇日报' : '东东小镇日报',
    category: '每日精选',
    desc: EDITION.hasStudyFeatures
      ? '东东小镇日报每日推送今日主打街机、100 道计科期末真题（10 大科目）复习精选、每日打卡清单与小镇彩蛋！'
      : '福瑞小镇日报每日推送今日主打街机、小镇探险速报、每日打卡清单与小镇彩蛋！',
    badgeText: '今日精选',
    modal: 'dailynews',
    actionHint: '户外右下角日报',
  },
  {
    id: '3dview',
    icon: 'cube3d',
    title: '3D 扭蛋手办展柜',
    category: '3D 视界',
    desc: '近距离 360° 旋转鉴赏角色与 16 款福瑞收藏扭蛋手办，支持光照与底座展示。',
    badgeText: '16 款手办',
    modal: '3dview',
  },
  {
    id: 'arcade',
    icon: 'arcade',
    title: `${GUIDE_ARCADE_COUNT} 款全品类像素电玩城`,
    category: '街机娱乐',
    desc: EDITION.hasStudyFeatures
      ? `集结 6 室机关密室解谜、100 道计科期末真题（10 大科目）、福瑞霓虹像素弹珠台、星光泡泡龙、21点茶馆、OutRun 像素赛车、3D 星穹滑翔跑酷、躺平发育·猛鬼宿舍、福瑞的地牢冒险等 ${GUIDE_ARCADE_COUNT} 款内置游戏！`
      : `集结 6 室机关密室解谜、福瑞霓虹像素弹珠台、星光泡泡龙、21点茶馆、OutRun 像素赛车、3D 星穹滑翔跑酷、躺平发育·猛鬼宿舍、福瑞的地牢冒险等 ${GUIDE_ARCADE_COUNT} 款内置游戏！`,
    badgeText: `${GUIDE_ARCADE_COUNT} 款内置游戏`,
    modal: 'arcade',
  },
  {
    id: 'aquarium',
    icon: 'sparkle',
    title: '生态活体水族箱',
    category: '休闲收集',
    desc: '把绒溪鱼塘钓上来的珍稀鱼种放进玻璃生态缸，实时游动、吐泡与投喂互动。',
    badgeText: '活体生态',
    modal: 'aquarium',
  },
  {
    id: 'kitchen',
    icon: 'honey',
    title: '12道像素料理厨房',
    category: '生活烹饪',
    desc: '花费蜜罐币即可下厨；携农场鲜菜/鱼塘鲜货可免食材费并拓宽完美判定区',
    badgeText: '12 道食谱',
    modal: 'kitchen',
    actionHint: '一楼客厅内开启',
  },
  {
    id: 'musicbox',
    icon: 'musicbox',
    title: '像素八音盒作曲台',
    category: '音乐创作',
    desc: '多音轨步进音序器，自由点选音符编曲、试听和弦并保存专属于你的 8-bit 旋律。',
    badgeText: '自由编曲',
    modal: 'musicbox',
  },
  {
    id: 'jukebox',
    icon: 'jukebox',
    title: '小屋点唱机电台',
    category: '音乐氛围',
    desc: '一键切换轻松治愈的 Chiptune 像素旋律，内置 4 档氛围白噪音混音（窗外细雨 / 暖炉噼啪 / 溪风微浪 / 冬夜风铃）与独立氛围音量条自由混音！',
    badgeText: 'BGM · 4 档白噪音',
    modal: 'jukebox',
  },
  {
    id: 'polaroid',
    icon: 'camera',
    title: '拍立得相机与相册',
    category: '影像留念',
    desc: '在任意户外或室内景点点击顶部相机按钮，随时定格角色像素表情与萌宠联动瞬间，冲洗复古拍立得相片并收藏进相册墙，自动加盖四季气候联动印章。',
    badgeText: '四季印章联动',
    modal: 'photo',
    actionHint: '任意场景顶部相机',
  },
  {
    id: 'pet',
    icon: 'pet',
    title: `${SPECIES_OPTIONS.length} 种福瑞物种 & ${PET_SPECIES_OPTIONS.length} 种萌宠工坊`,
    category: '形象与萌宠',
    desc: `支持 ${SPECIES_OPTIONS.length} 种福瑞物种与 7 套专属时装自由切换，内置角色工坊 256×256 像素头像导出 + 盲盒造型，搭配 ${PET_SPECIES_OPTIONS.length} 种像素萌宠（${PET_SPECIES_OPTIONS.map((p) => p.label).join('/')}），喂食梳毛陪玩升至 Lv.10！`,
    badgeText: '头像导出 · 盲盒',
    modal: 'pet',
  },
  {
    id: 'fortune',
    icon: 'fortune',
    title: '每日幸运大转盘',
    category: '每日福利',
    desc: '每天转动一次绒谷幸运转盘，抽取今日运势签文，赢取蜜罐币与惊喜好运加持。',
    badgeText: '每日一抽',
    modal: 'fortune',
  },
  {
    id: 'trophy',
    icon: 'trophy',
    title: `${TOWN_ACHIEVEMENTS.length} 项${EDITION.isPureGame ? '全镇' : '全站'}成就殿堂`,
    category: '荣誉收藏',
    desc: EDITION.hasStudyFeatures
      ? `横跨漫游、垂钓、种植、${GUIDE_ARCADE_COUNT} 款街机、地牢、羁绊、刷题与互动NPC的 ${TOWN_ACHIEVEMENTS.length} 项${EDITION.isPureGame ? '全镇' : '全站'}成就勋章，达成即可领取蜜罐币！`
      : `横跨漫游、垂钓、种植、${GUIDE_ARCADE_COUNT} 款街机、地牢、羁绊与互动NPC的 ${TOWN_ACHIEVEMENTS.length} 项${EDITION.isPureGame ? '全镇' : '全站'}成就勋章，达成即可领取蜜罐币！`,
    badgeText: `${TOWN_ACHIEVEMENTS.length} 项${EDITION.isPureGame ? '全镇' : '全站'}成就`,
    modal: 'trophy',
  },
  {
    id: 'passport',
    icon: 'passport',
    title: '冒险者护照 & JSON 存档备份舱',
    category: '档案与备份',
    desc: `实时生成六维雷达图与人物萌宠像素合照，自由佩戴 ${PASSPORT_TITLES.length} 款荣耀称号；右上角直达${EDITION.isPureGame ? '全镇' : '全站'} JSON 存档备份舱，一键导出/导入${EDITION.isPureGame ? '全镇' : '全站'}进度！`,
    badgeText: '六维雷达 · 存档舱',
    modal: 'passport',
  },
  {
    id: 'guestbook',
    icon: 'mail',
    title: '访客明信片留言墙',
    category: '互动留念',
    desc: EDITION.isPureGame
      ? '挑选喜欢的明信片邮票样式，写下一段温暖的串门留言，永久贴在福瑞小屋的留言墙上。'
      : '挑选喜欢的明信片邮票样式，写下一段温暖的串门留言，永久贴在东东小屋的留言墙上。',
    badgeText: '手绘明信片',
    modal: 'guestbook',
  },
  {
    id: 'treasure',
    icon: 'treasure',
    title: '星穹四地联动藏宝图',
    category: '解谜挑战',
    desc: '追踪散落四处的星象线索，转动符文转盘破解机关，开启 +120 蜜罐币大秘宝！',
    badgeText: '+120 蜜罐币',
    modal: 'treasure',
  },
];

type ControlKeySpec = string | { label: string; icon: PixelUiIconName };

interface ControlRow {
  keys: readonly ControlKeySpec[];
  action: string;
  tip?: string;
}

const OVERWORLD_CONTROLS: readonly ControlRow[] = [
  { keys: ['W', 'A', 'S', 'D'], action: '移动走动', tip: '亦支持方向键或直接点击地面寻路' },
  { keys: ['E'], action: '交互触发', tip: '靠近家具、NPC、招牌或宝箱时按下' },
  { keys: ['M'], action: '世界地图', tip: '随时呼出 6 大地区全域地图与一键传送' },
  { keys: ['J'], action: '护照与主线手账', tip: '一键查看 36 幕主线进度、成就与亲友羁绊' },
  { keys: ['F1', '/', 'F2'], action: '系统设置', tip: '快速调节 BGM/音效音量、显示与存档选项' },
  { keys: ['F11'], action: '全屏切换', tip: '桌面客户端支持一键切换无边框全屏游玩' },
  {
    keys: ['1', '–', '5', '或', { label: '表情', icon: 'emote' }],
    action: '角色像素表情动作',
    tip: '触发角色像素表情动作（打招呼 / 比心 / 哼歌 / 闪耀 / 摸鱼），身旁萌宠会同步联动欢呼，拍立得相机可直接定格！',
  },
  {
    keys: [{ label: '点唱机', icon: 'jukebox' }],
    action: '4 档氛围白噪音混音',
    tip: '窗外细雨 / 暖炉噼啪 / 溪风微浪 / 冬夜风铃，独立氛围音量条自由混音！',
  },
  {
    keys: [
      { label: '装修工坊', icon: 'decor' },
      { label: '随机混搭', icon: 'sparkle' },
    ],
    action: '主题一键灵感混搭',
    tip: '6 套家具主题 4 色色卡与 8 槽位一键灵感混搭！',
  },
  { keys: ['点击宠物'], action: '摸头撸宠', tip: '触发爱心飘浮与萌宠亲密回应' },
  { keys: ['点击天空'], action: '切换天气', tip: '自由循环 晴朗午后 / 温柔黄昏 / 星空雨夜' },
  { keys: ['ESC'], action: '关闭面板', tip: '快速退出当前弹窗回到漫游画面' },
];

const DUNGEON_CONTROLS: readonly ControlRow[] = [
  { keys: ['A', 'D'], action: '左右移动', tip: '灵活走位躲避地牢陷阱与弹幕' },
  { keys: ['空格'], action: '跳跃 / 二段跳', tip: '空中可再跳一次跨越深渊平台' },
  { keys: ['S', '+', '空格'], action: '下穿平台', tip: '站在薄木板/单向平台上快速下落' },
  { keys: ['鼠标瞄准', '左键'], action: '方向攻击', tip: '随指针方向挥砍、射击或施放法术' },
  { keys: ['空中 S', '+', '左键'], action: '下劈弹刀', tip: '劈中怪物或尖刺可借力弹起，绒锋试炼神技！' },
  {
    keys: ['Shift / K'],
    action: '冲刺闪避',
    tip: '高速无敌位移穿行并规避敌人伤害（右键默认为灵魂冲击波，可在键位设置中切换方案）',
  },
  { keys: ['右键', '或', 'U'], action: '灵魂冲击波', tip: '消耗灵魂向光标方向发射强力穿透法术波' },
  { keys: ['M'], action: '地牢地图', tip: '一键查看已探索房间与首领方位' },
];

const DORM_CONTROLS: readonly ControlRow[] = [
  { keys: ['W', 'A', 'S', 'D'], action: '走廊疾跑', tip: '开局倒计时内速找空宿舍进门' },
  { keys: ['空格'], action: '抢床躺平', tip: '靠近床铺秒速躺平关门，自动产出金币' },
  { keys: ['鼠标点击'], action: '建造升级', tip: '点击床、铁门或空地建造炮台与游戏机' },
  { keys: ['Q', 'E', 'R'], action: '猎梦者技能', tip: '猎梦者模式/技能槽施放强力专属技能' },
];

const GUIDE_TABS: {
  id: GuideTabId;
  icon: PixelUiIconName;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'zones', icon: 'map', label: '全镇地区 & 直达', shortLabel: '全镇地区' },
  { id: 'features', icon: 'sparkle', label: '特色玩法大全', shortLabel: '特色玩法' },
  { id: 'controls', icon: 'keyboard', label: '操作与隐藏技巧', shortLabel: '操作技巧' },
  { id: 'secrets', icon: 'treasure', label: '彩蛋与解谜线索', shortLabel: '彩蛋线索' },
];

function KbdChip({ label }: { label: ControlKeySpec }) {
  if (typeof label === 'string') {
    if (label === '+' || label === '–' || label === '或') {
      return <span className="px-0.5 text-[11px] font-semibold text-[#786c5c]">{label}</span>;
    }
    return (
      <kbd className="inline-flex min-w-[26px] items-center justify-center border border-[#cbbda6] bg-[#fffdf8] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1f1b16] shadow-[0_1px_0_#cbbda6]">
        {label}
      </kbd>
    );
  }
  return (
    <kbd className="inline-flex min-w-[26px] items-center justify-center gap-1 border border-[#cbbda6] bg-[#fffdf8] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1f1b16] shadow-[0_1px_0_#cbbda6]">
      <PixelUiIcon name={label.icon} size={12} />
      <span>{label.label}</span>
    </kbd>
  );
}

export function TownGuideModal({
  open,
  onClose,
  onJumpZone,
  onOpenModal,
}: TownGuideModalProps) {
  const [activeTab, setActiveTab] = useState<GuideTabId>('zones');
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('all');
  const [liveRev, setLiveRev] = useState(0);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      return;
    }
    backdropDownRef.current = false;
    setLiveRev((v) => v + 1);
    const bumpLive = () => setLiveRev((v) => v + 1);
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key !== null &&
        ev.key !== 'dongdong_treasure_hunt_v1' &&
        ev.key !== 'dongdong_daily_fortune_v1' &&
        ev.key !== 'dongdong_town_meta_v1' &&
        ev.key !== 'dongdong_lying_flat_v1' &&
        ev.key !== 'dongdong_town_honey_coins_v1' &&
        ev.key !== 'dongdong_arcade_meta_v1' &&
        ev.key !== 'dongdong_claimed_ach_v1' &&
        ev.key !== 'dongdong_equipped_title_v1' &&
        ev.key !== 'dongdong_seaside_unlocked_v1' &&
        ev.key !== 'furry_town_gameplay_loop_v1' &&
        ev.key !== 'furry_town_main_story_v1' &&
        ev.key !== 'furry_town_active_slot_v1'
      ) {
        return;
      }
      bumpLive();
    };
    const handleSaveSlotChanged = () => {
      backdropDownRef.current = false;
      bumpLive();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, bumpLive);
    window.addEventListener(ARCADE_META_UPDATED_EVENT, bumpLive);
    window.addEventListener(MAIN_STORY_CHANGED_EVENT, bumpLive);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, bumpLive);
      window.removeEventListener(ARCADE_META_UPDATED_EVENT, bumpLive);
      window.removeEventListener(MAIN_STORY_CHANGED_EVENT, bumpLive);
    };
  }, [open]);

  // Fullscreen-first Escape dismissal (only when topmost visible dialog)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.defaultPrevented) return;
      if (e.key !== 'Escape') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.repeat) return;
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
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const treasureState = useMemo(() => {
    if (!open) return { foundClues: [] as string[], solved: false };
    void liveRev;
    return loadTreasureHuntState();
  }, [open, liveRev]);

  const liveBuffSnapshot = useMemo(() => {
    if (!open) return null;
    void liveRev;
    const fortuneBlessing = getActiveDailyFortuneBlessing();
    const fishingForecast = getDailyFishingForecast();
    const arcadeSummary = getArcadeHubSummary(getGuideArcadeRosterIds());
    const featuredGameId = arcadeSummary.dailyChallenge.gameId;
    const featuredGameTitle = GUIDE_ARCADE_TITLES[featuredGameId] ?? '今日精选机台';
    return {
      fortuneBlessing,
      fishingForecast,
      arcadeSummary,
      featuredGameTitle,
    };
  }, [open, liveRev]);

  const groupedZones = useMemo(() => {
    const outdoor = WORLD_ZONES.filter((z) => z.group === 'outdoor');
    const indoor = WORLD_ZONES.filter((z) => z.group === 'indoor');
    const underground = WORLD_ZONES.filter((z) => z.group === 'underground');
    return { outdoor, indoor, underground };
  }, []);

  if (!open) return null;

  const handleClose = () => {
    soundEngine.playClick();
    onClose();
  };

  const handleJump = (zone: WorldZone) => {
    const lockInfo = getWorldZoneLockInfo(zone);
    if (!lockInfo.unlocked) {
      soundEngine.playClick();
      return;
    }
    soundEngine.playDoorOpen();
    onJumpZone?.(zone);
    onClose();
  };

  const handleOpenFeature = (card: FeatureCardDef) => {
    if (card.modal) {
      soundEngine.playClick();
      onOpenModal?.(card.modal);
      onClose();
      return;
    }
    if (card.zone) {
      handleJump(card.zone);
    }
  };

  const renderZoneSection = (
    title: string,
    badgeIcon: PixelUiIconName,
    zones: typeof WORLD_ZONES
  ) => (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-1.5">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center border border-[#d8cebc] bg-[#f1eadc]">
            <PixelUiIcon name={badgeIcon} size={13} />
          </span>
          <h3 className="text-sm font-bold tracking-wide text-[#1f1b16]">
            {title}
          </h3>
          <span className="text-[11px] font-medium text-[#786c5c] tabular-nums">
            · {zones.length} 处
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:[[data-px-fullscreen=true]_&]:grid-cols-3 2xl:[[data-px-fullscreen=true]_&]:grid-cols-4 [[data-px-fullscreen=true]_&]:gap-3">
        {zones.map((zone) => {
          const meta = ZONE_HIGHLIGHTS[zone.id];
          const lockInfo = getWorldZoneLockInfo(zone.id);
          const isLocked = !lockInfo.unlocked;
          return (
            <div
              key={zone.id}
              title={isLocked ? `${lockInfo.lockReason} · ${getGuideZoneDesc(zone)}` : getGuideZoneDesc(zone)}
              className={`group relative flex flex-col justify-between border p-3 transition-colors ${
                isLocked
                  ? 'border-[#e3dac9] bg-[#f4efe4] opacity-85'
                  : 'border-[#dfd6c5] bg-[#fffdf8] hover:border-[#b5a78f] hover:bg-[#fcf8ef]'
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 items-start gap-2.5">
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border ${
                      isLocked
                        ? 'border-[#d8cebc] bg-[#ebe3d3]'
                        : 'border-[#d8cebc] bg-[#f1eadc]'
                    }`}
                  >
                    <PixelUiIcon name={isLocked ? 'lock' : ZONE_PIXEL_ICON[zone.id]} size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="truncate text-[13.5px] font-bold text-[#1f1b16]">
                        {zone.name}
                      </h4>
                      <span className="shrink-0 text-[11px] font-medium text-[#786c5c]">
                        {meta.badge}
                      </span>
                      {isLocked && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 bg-[#fbeeee] px-1.5 py-0.5 text-[11px] font-semibold text-[#b83b3b]">
                          <PixelUiIcon name="lock" size={10} />
                          <span>未解锁</span>
                        </span>
                      )}
                    </div>
                    <p
                      className={
                        isLocked
                          ? 'mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#786c5c]'
                          : 'mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#5c5346]'
                      }
                    >
                      {isLocked ? lockInfo.lockReason : meta.tagline}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleJump(zone.id)}
                  disabled={!onJumpZone || isLocked}
                  title={isLocked ? lockInfo.lockReason : `前往 ${zone.name}`}
                  className={`inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    isLocked
                      ? 'border border-[#d8cebc] bg-[#efe8da] text-[#5c5346]'
                      : 'cursor-pointer bg-[#1e6b52] text-[#faf6ee] hover:bg-[#175440]'
                  }`}
                >
                  {isLocked && <PixelUiIcon name="lock" size={11} />}
                  <span>{isLocked ? '未解锁' : '前往'}</span>
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[#ebe3d5] pt-2 text-[11px] text-[#5c5346]">
                {meta.highlights.slice(0, 3).map((hl, idx) => (
                  <span key={hl} className="inline-flex items-center gap-1.5">
                    {idx > 0 && <span className="text-[#cbbda6]" aria-hidden="true">·</span>}
                    <span>{cleanGuideHighlight(hl)}</span>
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#18120c]/75"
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
          handleClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇·漫游百科指南与全镇快捷导航' : '东东小镇·漫游百科指南与全站快捷导航'}
    >
      <div
        ref={modalRef}
        className="px-modal flex h-[min(94dvh,740px)] max-h-full [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full w-full max-w-4xl flex-col !bg-[#f8f3e8] !text-[#1f1b16]"
      >
        {/* Handcrafted Warm Oak Header */}
        <div className="px-modal-head flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3.5 py-2 sm:px-5 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-2">
            <PixelUiIcon name="guide" size={18} />
            <h2 className="truncate whitespace-nowrap text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              {EDITION.isPureGame ? '福瑞小镇' : '东东小镇'} · 漫游指南
            </h2>
            <span className="hidden shrink-0 text-[11px] font-bold text-[#f6e6c4]/85 tabular-nums sm:inline">
              · {WORLD_ZONES.length} 处漫游地点
            </span>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="px-close shrink-0 text-xs font-black"
            aria-label="关闭漫游百科指南"
          >
            ×
          </button>
        </div>

        {/* Warm Editorial Handbook Interior */}
        <div className="editorial-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f8f3e8] text-[#1f1b16]">
          {/* Clean Pixel Navigation Tabs */}
          <nav
            className="grid shrink-0 grid-cols-4 gap-1 border-b border-[#dfd6c5] bg-[#f1eadc] px-2 py-1.5 sm:flex sm:items-center sm:gap-2 sm:px-5 sm:py-2 [@media(max-height:480px)]:py-1"
            role="tablist"
            aria-label="百科指南栏目切换"
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.altKey || e.ctrlKey || e.metaKey) return;
              const currentIdx = GUIDE_TABS.findIndex((t) => t.id === activeTab);
              let nextIdx = -1;
              if (e.key === 'ArrowRight') {
                nextIdx = (currentIdx + 1) % GUIDE_TABS.length;
              } else if (e.key === 'ArrowLeft') {
                nextIdx = (currentIdx - 1 + GUIDE_TABS.length) % GUIDE_TABS.length;
              } else if (e.key === 'Home') {
                nextIdx = 0;
              } else if (e.key === 'End') {
                nextIdx = GUIDE_TABS.length - 1;
              }
              if (nextIdx >= 0) {
                e.preventDefault();
                soundEngine.playClick();
                setActiveTab(GUIDE_TABS[nextIdx].id);
                const target = tabButtonRefs.current[nextIdx];
                target?.focus();
                target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }
            }}
          >
            {GUIDE_TABS.map((tab, idx) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`guide-tab-${tab.id}`}
                  ref={(el) => {
                    tabButtonRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={active ? `guide-panel-${tab.id}` : undefined}
                  tabIndex={active ? 0 : -1}
                  data-active={active ? 'true' : 'false'}
                  onClick={(e) => {
                    soundEngine.playClick();
                    setActiveTab(tab.id);
                    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                  }}
                  className="px-tab justify-center !px-1 !py-1.5 text-[11px] sm:shrink-0 sm:!px-3 sm:text-xs"
                >
                  <span className="hidden shrink-0 sm:inline-flex">
                    <PixelUiIcon name={tab.icon} size={13} />
                  </span>
                  <span className="truncate md:hidden">{tab.shortLabel}</span>
                  <span className="hidden truncate md:inline">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Scrollable Editorial Paper Body */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-5">
            {/* Live Daily Buff Strip: Fortune Micro-Blessing + Fishing Tide + Arcade Challenge */}
            {liveBuffSnapshot && (
              <section
                aria-label="今日实时加成与热点"
                className="mb-4 border border-[#dfd6c5] bg-[#f1eadc] p-3 [[data-px-fullscreen=true]_&]:mb-5 [[data-px-fullscreen=true]_&]:p-3.5"
              >
                <div className="mb-2 flex flex-nowrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <PixelUiIcon name="sparkle" size={13} />
                    <h3 className="truncate text-xs font-bold tracking-wide text-[#1f1b16]">
                      今日实时加成与热点
                    </h3>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-medium text-[#786c5c] tabular-nums">
                    {liveBuffSnapshot.fishingForecast.dateStr}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 [[data-px-fullscreen=true]_&]:gap-3">
                  {/* 1. Daily Fortune Micro-Blessing */}
                  <button
                    type="button"
                    disabled={!onOpenModal}
                    onClick={() => {
                      if (!onOpenModal) return;
                      soundEngine.playClick();
                      onOpenModal('fortune');
                      onClose();
                    }}
                    title={
                      liveBuffSnapshot.fortuneBlessing
                        ? `${liveBuffSnapshot.fortuneBlessing.name}：${liveBuffSnapshot.fortuneBlessing.effectDesc}`
                        : '前往每日签筒抽取今日运势签，激活全天微加成祝福'
                    }
                    className="flex min-w-0 cursor-pointer items-center justify-between gap-2 border border-[#dfd6c5] border-l-[3px] border-l-[#8c5a14] bg-[#fffdf8] px-2.5 py-2 text-left transition-colors hover:border-[#b5a78f] hover:bg-[#fcf8ef] disabled:cursor-default disabled:hover:border-[#dfd6c5] disabled:hover:bg-[#fffdf8]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#e3dac9] bg-[#f9f1de]">
                        <PixelUiIcon name="fortune" size={14} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-nowrap items-center gap-1.5 overflow-hidden">
                          <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-[#786c5c]">
                            今日签运
                          </span>
                          {liveBuffSnapshot.fortuneBlessing ? (
                            <span className="shrink-0 whitespace-nowrap bg-[#e6f2ec] px-1.5 py-0.5 text-[11px] font-semibold text-[#175440]">
                              生效中
                            </span>
                          ) : (
                            <span className="shrink-0 whitespace-nowrap bg-[#f9f1de] px-1.5 py-0.5 text-[11px] font-semibold text-[#8c5a14]">
                              待抽取
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 line-clamp-2 leading-snug text-xs font-bold text-[#1f1b16]">
                          {liveBuffSnapshot.fortuneBlessing
                            ? `${liveBuffSnapshot.fortuneBlessing.name} · ${liveBuffSnapshot.fortuneBlessing.shortLabel}`
                            : '每日签筒待抽取'}
                        </div>
                      </div>
                    </div>
                    {onOpenModal && (
                      <PixelUiIcon name="play" size={11} className="shrink-0 opacity-60" />
                    )}
                  </button>

                  {/* 2. Daily Fishing Tide Forecast */}
                  <button
                    type="button"
                    disabled={!onJumpZone}
                    onClick={() => handleJump('pond')}
                    title={`${liveBuffSnapshot.fishingForecast.title}：${liveBuffSnapshot.fishingForecast.description}`}
                    className="flex min-w-0 cursor-pointer items-center justify-between gap-2 border border-[#dfd6c5] border-l-[3px] border-l-[#2f5d7c] bg-[#fffdf8] px-2.5 py-2 text-left transition-colors hover:border-[#b5a78f] hover:bg-[#fcf8ef] disabled:cursor-default disabled:hover:border-[#dfd6c5] disabled:hover:bg-[#fffdf8]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#d6e2eb] bg-[#eaf1f6]">
                        <PixelUiIcon name="rain" size={14} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-nowrap items-center gap-1.5 overflow-hidden">
                          <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-[#2f5d7c]">
                            今日鱼汛
                          </span>
                          <span className="shrink-0 whitespace-nowrap bg-[#eaf1f6] px-1.5 py-0.5 text-[11px] font-semibold text-[#2f5d7c]">
                            {TOWN_RARITY_META[liveBuffSnapshot.fishingForecast.featuredSpecies.rarity].label}UP
                          </span>
                        </div>
                        <div className="mt-0.5 line-clamp-2 leading-snug text-xs font-bold text-[#1f1b16]">
                          {liveBuffSnapshot.fishingForecast.title} · {liveBuffSnapshot.fishingForecast.featuredSpecies.name}
                        </div>
                      </div>
                    </div>
                    {onJumpZone && (
                      <PixelUiIcon name="play" size={11} className="shrink-0 opacity-60" />
                    )}
                  </button>

                  {/* 3. Today's Arcade Featured Challenge */}
                  <button
                    type="button"
                    disabled={!onOpenModal}
                    onClick={() => {
                      if (!onOpenModal) return;
                      soundEngine.playClick();
                      onOpenModal('arcade');
                      onClose();
                    }}
                    title={`今日主打街机挑战：游玩「${liveBuffSnapshot.featuredGameTitle}」可领 +${DAILY_ARCADE_CHALLENGE_REWARD} 蜜罐币`}
                    className="flex min-w-0 cursor-pointer items-center justify-between gap-2 border border-[#dfd6c5] border-l-[3px] border-l-[#1e6b52] bg-[#fffdf8] px-2.5 py-2 text-left transition-colors hover:border-[#b5a78f] hover:bg-[#fcf8ef] disabled:cursor-default disabled:hover:border-[#dfd6c5] disabled:hover:bg-[#fffdf8]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#cde0d7] bg-[#e6f2ec]">
                        <PixelUiIcon name="arcade" size={14} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-nowrap items-center gap-1.5 overflow-hidden">
                          <span className="shrink-0 whitespace-nowrap text-[11px] font-medium text-[#1e6b52]">
                            游艺挑战
                          </span>
                          {liveBuffSnapshot.arcadeSummary.dailyChallenge.claimed ? (
                            <span className="shrink-0 whitespace-nowrap bg-[#e6f2ec] px-1.5 py-0.5 text-[11px] font-semibold text-[#175440]">
                              已领奖
                            </span>
                          ) : liveBuffSnapshot.arcadeSummary.dailyChallenge.played ? (
                            <span className="shrink-0 whitespace-nowrap bg-[#f9f1de] px-1.5 py-0.5 text-[11px] font-semibold text-[#8c5a14] tabular-nums">
                              可领 +{DAILY_ARCADE_CHALLENGE_REWARD}
                            </span>
                          ) : (
                            <span className="shrink-0 whitespace-nowrap bg-[#f1eadc] px-1.5 py-0.5 text-[11px] font-semibold text-[#5c5346] tabular-nums">
                              +{DAILY_ARCADE_CHALLENGE_REWARD}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 line-clamp-2 leading-snug text-xs font-bold text-[#1f1b16]">
                          {liveBuffSnapshot.featuredGameTitle}
                        </div>
                      </div>
                    </div>
                    {onOpenModal && (
                      <PixelUiIcon name="play" size={11} className="shrink-0 opacity-60" />
                    )}
                  </button>
                </div>
              </section>
            )}

            {/* TAB 1: All Zones Overview & One-Click Teleport */}
            {activeTab === 'zones' && (
              <div
                role="tabpanel"
                id="guide-panel-zones"
                aria-labelledby="guide-tab-zones"
                className="space-y-5"
              >
                {/* Quiet Segmented Zone Filter */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    className="inline-flex flex-wrap items-center border border-[#d8cebc] bg-[#fffdf8]"
                    role="group"
                    aria-label="按区域类型筛选"
                  >
                    {(
                      [
                        { id: 'all', icon: 'map' as PixelUiIconName, label: `全部 ${WORLD_ZONES.length}` },
                        { id: 'outdoor', icon: 'spring' as PixelUiIconName, label: `户外 ${groupedZones.outdoor.length}` },
                        { id: 'indoor', icon: 'door' as PixelUiIconName, label: `室内 ${groupedZones.indoor.length}` },
                        { id: 'underground', icon: 'dungeon' as PixelUiIconName, label: `地下与副本 ${groupedZones.underground.length}` },
                      ] as const
                    ).map((item) => {
                      const selected = zoneFilter === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-active={selected ? 'true' : undefined}
                          aria-pressed={selected}
                          onClick={() => {
                            soundEngine.playClick();
                            setZoneFilter(item.id);
                          }}
                          className={`inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs transition-colors tabular-nums ${
                            selected
                              ? 'bg-[#1e6b52] font-semibold text-[#faf6ee]'
                              : 'font-medium text-[#5c5346] hover:bg-[#f1eadc] hover:text-[#1f1b16]'
                          }`}
                        >
                          <PixelUiIcon name={item.icon} size={13} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(zoneFilter === 'all' || zoneFilter === 'outdoor') &&
                  renderZoneSection(
                    '户外风光 · 主题景区与城镇',
                    'spring',
                    groupedZones.outdoor
                  )}

                {(zoneFilter === 'all' || zoneFilter === 'indoor') &&
                  renderZoneSection(
                    '温馨木屋 · 室内与可进建筑',
                    'door',
                    groupedZones.indoor
                  )}

                {(zoneFilter === 'all' || zoneFilter === 'underground') &&
                  renderZoneSection(
                    '地下秘境 · 深度玩法与剧情副本',
                    'dungeon',
                    groupedZones.underground
                  )}
              </div>
            )}

            {/* TAB 2: Signature Features Directory */}
            {activeTab === 'features' && (
              <div
                role="tabpanel"
                id="guide-panel-features"
                aria-labelledby="guide-tab-features"
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:[[data-px-fullscreen=true]_&]:grid-cols-4 [[data-px-fullscreen=true]_&]:gap-3"
              >
                {FEATURE_CARDS.map((card) => {
                  const zoneLock = !card.modal && card.zone ? getWorldZoneLockInfo(card.zone) : null;
                  const isZoneLocked = Boolean(zoneLock && !zoneLock.unlocked);
                  const canAction = card.modal ? Boolean(onOpenModal) : Boolean(onJumpZone) && !isZoneLocked;
                  return (
                    <div
                      key={card.id}
                      className="flex flex-col justify-between gap-2.5 border border-[#dfd6c5] bg-[#fffdf8] p-3.5 transition-colors hover:border-[#b5a78f] hover:bg-[#fcf8ef]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-[#d8cebc] bg-[#f1eadc]">
                              <PixelUiIcon name={isZoneLocked ? 'lock' : card.icon} size={15} />
                            </span>
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-[#786c5c]">
                                {card.category} · {card.badgeText}
                              </div>
                              <h3 className="mt-0.5 truncate text-[13.5px] font-bold text-[#1f1b16]">
                                {card.title}
                              </h3>
                            </div>
                          </div>
                        </div>

                        <p
                          title={card.desc}
                          className="mt-2 text-xs leading-relaxed text-[#5c5346]"
                        >
                          {card.desc}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-[#ebe3d5] pt-2">
                        <span className="truncate text-[11px] text-[#786c5c]">
                          {card.actionHint ?? '快捷直达'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenFeature(card)}
                          disabled={!canAction}
                          title={isZoneLocked ? zoneLock?.lockReason : undefined}
                          className={`inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                            isZoneLocked
                              ? 'border border-[#d8cebc] bg-[#efe8da] text-[#5c5346]'
                              : 'cursor-pointer bg-[#1e6b52] text-[#faf6ee] hover:bg-[#175440]'
                          }`}
                        >
                          {isZoneLocked && <PixelUiIcon name="lock" size={11} />}
                          <span>{isZoneLocked ? '未解锁' : '打开'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 3: Controls & Hidden Tips */}
            {activeTab === 'controls' && (
              <div
                role="tabpanel"
                id="guide-panel-controls"
                aria-labelledby="guide-tab-controls"
                className="space-y-4"
              >
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                  {/* Overworld / Cabin */}
                  <div className="border border-[#dfd6c5] bg-[#fffdf8] p-3.5">
                    <div className="flex items-center gap-2.5 border-b border-[#dfd6c5] pb-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#d8cebc] bg-[#f1eadc]">
                        <PixelUiIcon name="door" size={15} />
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-[#1f1b16]">大世界与小屋漫游</h3>
                        <p className="text-[11px] font-medium text-[#786c5c]">Overworld &amp; Cabin</p>
                      </div>
                    </div>
                    <ul className="mt-1 divide-y divide-[#ebe3d5]">
                      {OVERWORLD_CONTROLS.map((row) => (
                        <li key={row.action} className="py-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                              {row.keys.map((k, idx) => (
                                <KbdChip key={`${row.action}-${idx}`} label={k} />
                              ))}
                            </div>
                            <span className="text-xs font-semibold text-[#1f1b16]">{row.action}</span>
                          </div>
                          {row.tip && (
                            <p className="mt-1 text-[11px] leading-relaxed text-[#5c5346]">{row.tip}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Roguelike Dungeon */}
                  <div className="border border-[#dfd6c5] bg-[#fffdf8] p-3.5">
                    <div className="flex items-center gap-2.5 border-b border-[#dfd6c5] pb-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#d8cebc] bg-[#f9f1de]">
                        <PixelUiIcon name="sword" size={15} />
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-[#1f1b16]">福瑞的地牢冒险</h3>
                        <p className="text-[11px] font-medium text-[#786c5c]">Roguelike Dungeon</p>
                      </div>
                    </div>
                    <ul className="mt-1 divide-y divide-[#ebe3d5]">
                      {DUNGEON_CONTROLS.map((row) => (
                        <li key={row.action} className="py-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                              {row.keys.map((k, idx) => (
                                <KbdChip key={`${row.action}-${idx}`} label={k} />
                              ))}
                            </div>
                            <span className="text-xs font-semibold text-[#1f1b16]">{row.action}</span>
                          </div>
                          {row.tip && (
                            <p className="mt-1 text-[11px] leading-relaxed text-[#5c5346]">{row.tip}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Lying Flat Dormitory */}
                  <div className="border border-[#dfd6c5] bg-[#fffdf8] p-3.5">
                    <div className="flex items-center gap-2.5 border-b border-[#dfd6c5] pb-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#d8cebc] bg-[#f1eadc]">
                        <PixelUiIcon name="skull" size={15} />
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-[#1f1b16]">躺平发育·猛鬼宿舍</h3>
                        <p className="text-[11px] font-medium text-[#786c5c]">Midnight Dormitory</p>
                      </div>
                    </div>
                    <ul className="mt-1 divide-y divide-[#ebe3d5]">
                      {DORM_CONTROLS.map((row) => (
                        <li key={row.action} className="py-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                              {row.keys.map((k, idx) => (
                                <KbdChip key={`${row.action}-${idx}`} label={k} />
                              ))}
                            </div>
                            <span className="text-xs font-semibold text-[#1f1b16]">{row.action}</span>
                          </div>
                          {row.tip && (
                            <p className="mt-1 text-[11px] leading-relaxed text-[#5c5346]">{row.tip}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Collapsible Pro Tips Drawer */}
                <details className="border border-[#dfd6c5] bg-[#fffdf8]">
                  <summary className="flex cursor-pointer list-none items-center justify-between bg-[#f1eadc] px-4 py-2.5 text-xs font-bold text-[#1f1b16] sm:text-[13px]">
                    <span className="inline-flex items-center gap-1.5">
                      <PixelUiIcon name="sparkle" size={14} />
                      <span>实用小技巧（点击展开）</span>
                    </span>
                    <span className="text-[#786c5c]">▾</span>
                  </summary>
                  <div className="grid grid-cols-1 gap-2.5 border-t border-[#dfd6c5] p-3.5 text-xs leading-relaxed text-[#5c5346] sm:grid-cols-2 lg:[[data-px-fullscreen=true]_&]:grid-cols-4">
                    <div className="border border-[#ebe3d5] bg-[#f8f3e8] p-2.5">
                      <strong className="font-bold text-[#1f1b16]">客厅装修：</strong>
                      6 套主题可单件混搭，也可一键随机灵感。
                    </div>
                    <div className="border border-[#ebe3d5] bg-[#f8f3e8] p-2.5">
                      <strong className="font-bold text-[#1f1b16]">蜜罐币通用：</strong>
                      转盘、成就、巡游 NPC、钓鱼与悬赏全镇互通。
                    </div>
                    <div className="border border-[#ebe3d5] bg-[#f8f3e8] p-2.5">
                      <strong className="font-bold text-[#1f1b16]">存档备份：</strong>
                      按{' '}
                      <kbd className="border border-[#cbbda6] bg-[#fffdf8] px-1 font-mono text-[11px] font-semibold text-[#1f1b16]">
                        Ctrl+K
                      </kbd>{' '}
                      或进手账随时导出 JSON 备份。
                    </div>
                    <div className="border border-[#ebe3d5] bg-[#f8f3e8] p-2.5">
                      <strong className="font-bold text-[#1f1b16]">热点高亮：</strong>
                      找不着交互点时，按顶部「显示标签」一键高亮全场。
                    </div>
                  </div>
                </details>
              </div>
            )}

            {/* TAB 4: Secrets & Easter Eggs (Crisp Spoiler-Free Cards) */}
            {activeTab === 'secrets' && (
              <div
                role="tabpanel"
                id="guide-panel-secrets"
                aria-labelledby="guide-tab-secrets"
                className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:[[data-px-fullscreen=true]_&]:grid-cols-3"
              >
                <article className="flex flex-col justify-between gap-3 border border-[#dfd6c5] border-l-[3px] border-l-[#8c5a14] bg-[#fffdf8] p-3.5">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#1f1b16]">
                      <PixelUiIcon name="chest" size={15} />
                      <span>一楼客厅 · 神秘木箱</span>
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5c5346]">
                      3 位密码藏在客厅「壁炉」「宠物」「布告栏」的对话里，与一年天数有关。
                    </p>
                  </div>
                  <div className="flex justify-end border-t border-[#ebe3d5] pt-2">
                    <button
                      type="button"
                      onClick={() => handleJump('living')}
                      disabled={!onJumpZone}
                      className="cursor-pointer bg-[#1e6b52] px-3 py-1 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      去客厅探秘
                    </button>
                  </div>
                </article>

                <article className="flex flex-col justify-between gap-3 border border-[#dfd6c5] border-l-[3px] border-l-[#8c5a14] bg-[#fffdf8] p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#1f1b16]">
                        <PixelUiIcon name="star" size={15} />
                        <span>星穹秘宝 · 四地寻宝</span>
                      </h3>
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          treasureState.solved ? 'text-[#1e6b52]' : 'text-[#8c5a14]'
                        }`}
                      >
                        {treasureState.solved ? '已解开' : `${treasureState.foundClues.length}/${TREASURE_CLUES.length}`}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5c5346]">
                      集齐温泉、车站、夜市、展馆 4 处铭文拨动星盘，赢 +{TREASURE_REWARD_COINS} 蜜罐币。
                    </p>
                  </div>
                  <div className="flex justify-end border-t border-[#ebe3d5] pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onOpenModal?.('treasure');
                        onClose();
                      }}
                      disabled={!onOpenModal}
                      className="cursor-pointer bg-[#1e6b52] px-3 py-1 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      打开藏宝图
                    </button>
                  </div>
                </article>

                <article className="flex flex-col justify-between gap-3 border border-[#dfd6c5] border-l-[3px] border-l-[#2f5d7c] bg-[#fffdf8] p-3.5">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#1f1b16]">
                      <PixelUiIcon name="dungeon" size={15} />
                      <span>地牢深处 · 裂纹密墙</span>
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5c5346]">
                      留意石壁边角渗出星芒的裂纹墙砖，连续挥砍可击破暗门发现隐藏宝库。
                    </p>
                  </div>
                  <div className="flex justify-end border-t border-[#ebe3d5] pt-2">
                    <button
                      type="button"
                      onClick={() => handleJump('dungeon')}
                      disabled={!onJumpZone}
                      className="cursor-pointer bg-[#1e6b52] px-3 py-1 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      下地牢寻宝
                    </button>
                  </div>
                </article>

                <article className="flex flex-col justify-between gap-3 border border-[#dfd6c5] border-l-[3px] border-l-[#1e6b52] bg-[#fffdf8] p-3.5">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#1f1b16]">
                      <PixelUiIcon name="paw" size={15} />
                      <span>夜空烟花 &amp; 巡游 NPC</span>
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5c5346]">
                      户外夜空可随时燃放烟花；偶遇狐狸管家阿东与柴犬警卫旺财按 E 互动领赠礼。
                    </p>
                  </div>
                  <div className="flex justify-end border-t border-[#ebe3d5] pt-2">
                    <button
                      type="button"
                      onClick={() => handleJump('yard')}
                      disabled={!onJumpZone}
                      className="cursor-pointer bg-[#1e6b52] px-3 py-1 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      去户外逛逛
                    </button>
                  </div>
                </article>

                <article className="flex flex-col justify-between gap-3 border border-[#dfd6c5] border-l-[3px] border-l-[#1e6b52] bg-[#fffdf8] p-3.5">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#1f1b16]">
                      <PixelUiIcon name="save" size={15} />
                      <span>{EDITION.isPureGame ? '全镇' : '全站'}存档备份舱</span>
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5c5346]">
                      随时在手账中一键导出/导入{EDITION.isPureGame ? '全镇' : '全站'} JSON 存档，跨设备也不丢进度。
                    </p>
                  </div>
                  <div className="flex justify-end border-t border-[#ebe3d5] pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onOpenModal?.('passport');
                        onClose();
                      }}
                      disabled={!onOpenModal}
                      className="cursor-pointer bg-[#1e6b52] px-3 py-1 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      打开手账
                    </button>
                  </div>
                </article>

                {EDITION.hasStudyFeatures && (
                  <article className="flex flex-col justify-between gap-3 border border-[#dfd6c5] border-l-[3px] border-l-[#2f5d7c] bg-[#fffdf8] p-3.5">
                    <div>
                      <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#1f1b16]">
                        <PixelUiIcon name="book" size={15} />
                        <span>公开资料与学习笔记</span>
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#5c5346]">
                        收录 174 份公开资料、39 篇笔记与 100 道计科真题，随时免费查阅。
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 border-t border-[#ebe3d5] pt-2">
                      <Link
                        to="/resources"
                        onClick={() => {
                          soundEngine.playDoorOpen();
                          onClose();
                        }}
                        className="flex-1 bg-[#1e6b52] px-3 py-1 text-center text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                      >
                        资料库
                      </Link>
                      <Link
                        to="/notes"
                        onClick={() => {
                          soundEngine.playDoorOpen();
                          onClose();
                        }}
                        className="flex-1 border border-[#d8cebc] bg-[#fffdf8] px-3 py-1 text-center text-xs font-medium text-[#2a251f] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                      >
                        学习笔记
                      </Link>
                    </div>
                  </article>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
