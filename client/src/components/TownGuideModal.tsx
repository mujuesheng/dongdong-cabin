import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { soundEngine } from '../lib/sound';
import { loadTreasureHuntState, TREASURE_CLUES, TREASURE_REWARD_COINS } from '../lib/townTreasureHunt';
import { EDITION } from '../lib/editionConfig';
import { WORLD_ZONES, type WorldZone } from '../lib/world';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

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
    tagline: '竹林飘樱露天汤池、山顶观星与篝火夜话',
    highlights: ['露天温泉泡汤回血', '山顶观星台仰望星河', '篝火烤棉花糖 & 石灯铭文'],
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
      EDITION.hasStudyFeatures ? '实体像素电玩城（29款内置游戏）' : '实体像素电玩城（25款内置游戏）',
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
    tagline: '私藏游戏机名片墙、复古街机与天窗观星阁',
    highlights: ['主机名片墙 & 游戏档案', '阁楼街机与点唱机', '阁楼望远镜夜观星空'],
    accentBorder: 'border-indigo-700/40',
    accentBg: 'bg-indigo-100/80',
    accentText: 'text-indigo-900',
  },
  sunroom: {
    badge: '安全乡展馆',
    tagline: EDITION.isPureGame
      ? '穹顶黄铜天文望远镜与全站成就、海洋标本、怪谈档案展厅'
      : '穹顶黄铜天文望远镜与东东全站成就、海洋标本、怪谈档案展厅',
    highlights: ['穹顶望远镜观星许愿 & 旋转星象仪', '传奇兵器奖杯与贝壳鱼获玻璃展柜', 'K404 怪谈档案柜与星夜茶座'],
    accentBorder: 'border-indigo-700/45',
    accentBg: 'bg-indigo-100/85',
    accentText: 'text-indigo-950',
  },
  arcade: {
    badge: '小屋室内',
    tagline: EDITION.hasStudyFeatures
      ? '可漫步实体像素游艺厅：16台微缩街机、赛车座舱、牌桌与刷题桌'
      : '可漫步实体像素游艺厅：微缩街机、赛车座舱、弹珠台与桌游牌桌',
    highlights: EDITION.hasStudyFeatures
      ? ['18台微缩可互动机台直达29款游戏', 'OutRun赛车舱 / 弹珠台 / 3D跑酷舱', '吉米多维奇 / 力扣100 / 计科抢答台']
      : ['多台微缩可互动机台直达25款游戏', 'OutRun赛车舱 / 弹珠台 / 3D跑酷舱', '棋牌茶馆 / 街机经典 / 节奏音游'],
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
    accentBorder: 'border-slate-700/45',
    accentBg: 'bg-slate-200/85',
    accentText: 'text-slate-900',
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
    highlights: ['化身重返灾前72小时的德牧「林越」，联手林爷爷守卫家园', '争分夺秒筹备物资与防线，在丧尸危机中走出绝境', '收集14种花式死亡图鉴 · 通关赢 +150 蜜罐币与专属钢铁盾'],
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
      '拜访山羊老技师「风伯」了解风车传动机械',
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
    highlights: ['拜访学委柴犬「周明」与图书管理员仓鼠「米粒」', '落座阳光课桌、黑板画小狐狸简笔画、走廊喝温水', '教室内可直接重温《重启高三》剧情副本'],
    accentBorder: 'border-sky-700/50',
    accentBg: 'bg-sky-100/85',
    accentText: 'text-sky-950',
  },
  zhaosheng_interior: {
    badge: '可进建筑',
    tagline: '昭盛集团大楼 · 晶辉大堂内部',
    highlights: ['拜访前台礼仪白猫「林汐」与安保杜宾「陈锐」', '落座丝绒沙发、品尝现磨美式、轻触全息徽章', '大堂内可直接开启《真假千金》剧情副本'],
    accentBorder: 'border-indigo-700/50',
    accentBg: 'bg-indigo-100/85',
    accentText: 'text-indigo-950',
  },
  seaside_cafe: {
    badge: '可进建筑',
    tagline: '海獭阿浪小馆 ·  driftwood 海景咖啡馆内部',
    highlights: ['拜访甜点海豹学徒「珠珠」与现烤黄油可颂柜', '坐吧台品海盐焦糖拿铁（每日领赏金）', '伴着复古爵士黑胶原地摇摆起舞'],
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
    highlights: ['自由攀登 4 层灯塔搜集 5 件关键航海线索', '悬浮气泡福瑞角色剧场演绎，无死亡惩罚轻松推理', '通关点亮星穹菲涅尔棱镜并赢得 +160 蜜罐币'],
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
    highlights: ['暴风雪封锁的 6 间古堡密室自由漫步探索与搜证', '访谈 5 位福瑞宾客记录侦探手账，零惩罚纯剧情推理', '揭开极光星晶怀表真相，赢雪庄名侦探勋章与 +200 蜜罐币'],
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
    highlights: ['漫步 5 处灯火秋巷搜集 6 条红灯笼守则线索', '悬浮气泡福瑞民俗剧场，零死亡惩罚轻松沉浸推理', '点亮月见主灯护送百灯归队，赢 +180 蜜罐币'],
    accentBorder: 'border-rose-700/50',
    accentBg: 'bg-rose-100/85',
    accentText: 'text-rose-950',
  },
  midnight_zoo: {
    badge: '规则怪谈',
    tagline: '《404 午夜动物园 · 守则怪谈漫游》5 区月夜搜证',
    highlights: ['自由探索 5 大月光展区，辨析真假《园区游客守则》', '探访神秘幽蓝鲸鱼水族馆与白狮广场，访谈 5 位职员', '揭开午夜试映真相，赢 +200 蜜罐币'],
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
    highlights: ['自由穿梭 5 层古帆船舱室搜集 6 件星潮航海证物', '与虎鲸船长墨潮、红狐大副赤帆等 5 位船员互动演绎', '重聚珍珠星核扬帆起航，赢 +200 蜜罐币'],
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
    tagline: '福瑞夜市 · 狐狸拉面奶茶馆内部',
    highlights: ['拜访赤狐拉面老板「阿焰」领每日欢迎礼', '吧台嗦热腾腾豚骨拉面（每日赏金）+ 现摇波霸奶茶', '暖红灯笼角落伴随夜市轻音乐随节拍摇摆'],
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
    highlights: ['宏伟哥特铁艺大门、双石狮雕像与霓虹招牌', '远眺右翼幽蓝蓝鲸玻璃穹顶馆与左侧午夜售票亭', '穿过中央铁门即可踏入《404 午夜动物园》规则怪谈副本'],
    accentBorder: 'border-sky-700/50',
    accentBg: 'bg-sky-100/85',
    accentText: 'text-sky-950',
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
    zone: 'yard',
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
    title: EDITION.hasStudyFeatures ? '29 款全品类像素电玩城' : '25 款全品类像素电玩城',
    category: '街机娱乐',
    desc: EDITION.hasStudyFeatures
      ? '集结 6 室机关密室解谜、100 道计科期末真题（10 大科目）、福瑞霓虹像素弹珠台、星光泡泡龙、21点茶馆、OutRun 像素赛车、3D 星穹滑翔跑酷、躺平发育·猛鬼宿舍、福瑞的地牢冒险等 29 款内置游戏！'
      : '集结 6 室机关密室解谜、福瑞霓虹像素弹珠台、星光泡泡龙、21点茶馆、OutRun 像素赛车、3D 星穹滑翔跑酷、躺平发育·猛鬼宿舍、福瑞的地牢冒险等 25 款内置游戏！',
    badgeText: EDITION.hasStudyFeatures ? '29 款内置游戏' : '25 款内置游戏',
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
    id: 'greenhouse',
    icon: 'spring',
    title: '12色杂交温室花房',
    category: '园艺养成',
    desc: '在阳光花房播种浇水，通过跨色相邻杂交培育 12 种珍稀像素花卉，点亮花艺图鉴。',
    badgeText: '12 种花卉',
    zone: 'sunroom',
    actionHint: '阳光花房内开启',
  },
  {
    id: 'kitchen',
    icon: 'honey',
    title: '12道像素料理厨房',
    category: '生活烹饪',
    desc: '消耗农场作物与鱼塘鲜货下厨掌勺，解锁 12 道热气腾腾的绒谷风味像素料理！',
    badgeText: '12 道食谱',
    zone: 'living',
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
    zone: 'yard',
    actionHint: '任意场景顶部相机',
  },
  {
    id: 'pet',
    icon: 'pet',
    title: '9 种福瑞物种 & 8 种萌宠工坊',
    category: '形象与萌宠',
    desc: '支持 9 种福瑞物种自由捏脸换装，内置角色工坊 256×256 像素头像导出 + 盲盒造型，搭配 8 种像素萌宠（小猫/柴犬/小兔/狐狸/小鸭/小龙/熊猫/企鹅），喂食梳毛陪玩升至 Lv.10！',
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
    title: '45 项全球成就殿堂',
    category: '荣誉收藏',
    desc: EDITION.hasStudyFeatures
      ? '横跨漫游、垂钓、种植、29 款街机、地牢、羁绊、刷题与互动NPC的 53 项全球成就勋章，达成即可领取蜜罐币！'
      : '横跨漫游、垂钓、种植、25 款街机、地牢、羁绊与互动NPC的 53 项全球成就勋章，达成即可领取蜜罐币！',
    badgeText: '45 项全球成就',
    modal: 'trophy',
  },
  {
    id: 'passport',
    icon: 'passport',
    title: '冒险者护照 & JSON 存档备份舱',
    category: '档案与备份',
    desc: '实时生成六维雷达图与人物萌宠像素合照，自由佩戴 12 款荣耀称号；右上角直达全站 JSON 存档备份舱，一键导出/导入全站进度！',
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
  { keys: ['右键'], action: '冲刺闪避', tip: '高速位移穿行并规避敌人伤害' },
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
  { id: 'zones', icon: 'map', label: '11大地区 & 直达', shortLabel: '11大地区' },
  { id: 'features', icon: 'sparkle', label: '特色玩法大全', shortLabel: '特色玩法' },
  { id: 'controls', icon: 'keyboard', label: '操作与隐藏技巧', shortLabel: '操作技巧' },
  { id: 'secrets', icon: 'treasure', label: '彩蛋与解谜线索', shortLabel: '彩蛋线索' },
];

function KbdChip({ label }: { label: ControlKeySpec }) {
  if (typeof label === 'string') {
    if (label === '+' || label === '–' || label === '或') {
      return <span className="px-0.5 text-[11px] font-black text-[#754a26]">{label}</span>;
    }
    return (
      <kbd className="inline-flex min-w-[26px] items-center justify-center border-2 border-[var(--px-ink)] bg-[#fffaf0] px-2 py-0.5 font-mono text-[11px] font-black text-[#3b210e] shadow-[0_2px_0_0_var(--px-ink)]">
        {label}
      </kbd>
    );
  }
  return (
    <kbd className="inline-flex min-w-[26px] items-center justify-center gap-1 border-2 border-[var(--px-ink)] bg-[#fffaf0] px-2 py-0.5 font-mono text-[11px] font-black text-[#3b210e] shadow-[0_2px_0_0_var(--px-ink)]">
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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const treasureState = useMemo(() => {
    if (!open) return { foundClues: [] as string[], solved: false };
    return loadTreasureHuntState();
  }, [open]);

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
    subtitle: string,
    badgeIcon: PixelUiIconName,
    zones: typeof WORLD_ZONES
  ) => (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#c89454]/65 pb-1.5">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fde68a]">
            <PixelUiIcon name={badgeIcon} size={14} />
          </span>
          <h3 className="text-sm font-black tracking-wide text-[#3b210e] sm:text-base">
            {title}
          </h3>
          <span className="px-plate !py-0.5 text-[10px]">
            {zones.length} 处
          </span>
        </div>
        <span className="text-[11px] font-semibold text-[#754a26]">{subtitle}</span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {zones.map((zone) => {
          const meta = ZONE_HIGHLIGHTS[zone.id];
          return (
            <div
              key={zone.id}
              className="px-card group relative flex flex-col justify-between p-3.5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fef3c7] shadow-[2px_2px_0_var(--px-ink)]">
                      <PixelUiIcon name={ZONE_PIXEL_ICON[zone.id]} size={20} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-black text-[#3b210e]">{zone.name}</h4>
                        <span
                          className={`border px-1.5 py-0.5 text-[10px] font-extrabold ${meta.accentBorder} ${meta.accentBg} ${meta.accentText}`}
                        >
                          {meta.badge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#754a26]">
                        {meta.tagline}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleJump(zone.id)}
                    disabled={!onJumpZone}
                    className="px-btn px-btn-accent shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
                    title={`立即传送至 ${zone.name}`}
                  >
                    <PixelUiIcon name="compass" size={13} />
                    <span>前往</span>
                  </button>
                </div>

                <p className="mt-2 text-xs leading-relaxed font-medium text-[#5c3518]">
                  {getGuideZoneDesc(zone)}
                </p>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#c89454]/45 pt-2">
                {meta.highlights.map((hl) => (
                  <span
                    key={hl}
                    className="inline-flex items-center gap-1 border border-[#b88246]/65 bg-[#f6e6c4] px-2 py-0.5 text-[11px] font-bold text-[#4a2810]"
                  >
                    <PixelUiIcon name="sparkle" size={10} className="shrink-0 opacity-85" />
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 sm:p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇·漫游百科指南与全站快捷导航' : '东东小镇·漫游百科指南与全站快捷导航'}
    >
      <div
        className="px-modal max-h-[92vh] w-full max-w-4xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Warm Oak Modal Header */}
        <div className="px-modal-head flex-wrap gap-2 px-4 py-2.5 sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <PixelUiIcon name="guide" size={18} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-black text-[var(--px-head-fg)] sm:text-lg">
                  {EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}·漫游百科指南与全站快捷导航
                </h2>
                <span className="px-plate hidden items-center gap-1 !py-0.5 text-[10px] md:inline-flex">
                  <PixelUiIcon name="books" size={11} />
                  <span>
                    {WORLD_ZONES.length} 大区域 · {EDITION.hasStudyFeatures ? 29 : 25} 款游戏 · 53 项成就 · {FEATURE_CARDS.length} 大玩法
                  </span>
                </span>
              </div>
              <p className="truncate text-[11px] font-semibold text-[#f6e0b3]/90">
                一键传送小镇每个角落、秒开全站特色互动，还能速查操作按键与无剧透解谜线索～
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="px-close text-xs font-black"
            aria-label="关闭漫游百科指南"
          >
            ×
          </button>
        </div>

        {/* 4 Crisp Warm-Oak Tab Buttons */}
        <nav
          className="grid shrink-0 grid-cols-2 gap-1.5 border-b-2 border-[#b88246] bg-[#ebd1a1] px-3 py-2 sm:grid-cols-4 sm:px-5"
          role="tablist"
          aria-label="百科指南栏目切换"
        >
          {GUIDE_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active ? 'true' : 'false'}
                onClick={() => {
                  soundEngine.playClick();
                  setActiveTab(tab.id);
                }}
                className={`px-btn justify-center !min-h-[30px] text-xs ${
                  active ? 'px-btn-accent' : ''
                }`}
              >
                <PixelUiIcon name={tab.icon} size={14} />
                <span className="truncate md:hidden">{tab.shortLabel}</span>
                <span className="hidden truncate md:inline">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Scrollable Parchment Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          {/* TAB 1: 11 Zones Overview & One-Click Teleport */}
          {activeTab === 'zones' && (
            <div className="space-y-5">
              {/* Filter & Quick Stats Bar */}
              <div className="px-card flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs font-black text-[#3b210e]">
                  <PixelUiIcon name="compass" size={15} />
                  <span>11 大特色区域一键直达 · 点击任意卡片右侧按钮即可秒速传送</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', icon: 'map' as PixelUiIconName, label: '全部 11 处' },
                      { id: 'outdoor', icon: 'spring' as PixelUiIconName, label: '户外 6' },
                      { id: 'indoor', icon: 'door' as PixelUiIconName, label: '室内 3' },
                      { id: 'underground', icon: 'dungeon' as PixelUiIconName, label: '地下 2' },
                    ] as const
                  ).map((item) => {
                    const selected = zoneFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-active={selected ? 'true' : undefined}
                        onClick={() => {
                          soundEngine.playClick();
                          setZoneFilter(item.id);
                        }}
                        className={`px-btn !min-h-[26px] !px-2 text-[11px] ${
                          selected ? 'px-btn-accent' : ''
                        }`}
                      >
                        <PixelUiIcon name={item.icon} size={12} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(zoneFilter === 'all' || zoneFilter === 'outdoor') &&
                renderZoneSection(
                  '户外风光 · 6 大主题景区',
                  '从西到东横向连通，支持无缝散步漫游',
                  'spring',
                  groupedZones.outdoor
                )}

              {(zoneFilter === 'all' || zoneFilter === 'indoor') &&
                renderZoneSection(
                  '温馨木屋 · 3 大室内空间',
                  '客厅装修混搭、阁楼电玩与玻璃花房',
                  'door',
                  groupedZones.indoor
                )}

              {(zoneFilter === 'all' || zoneFilter === 'underground') &&
                renderZoneSection(
                  '地下秘境 · 2 大深度玩法副本',
                  '独立全屏高燃动作肉鸽与午夜反向塔防',
                  'dungeon',
                  groupedZones.underground
                )}
            </div>
          )}

          {/* TAB 2: Signature Features Directory */}
          {activeTab === 'features' && (
            <div className="space-y-4">
              <div className="px-card flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs font-black text-[#3b210e]">
                  <PixelUiIcon name="sparkle" size={15} />
                  <span>全站特色互动玩法总览 · 点击「打开」即可直接进入体验！</span>
                </div>
                <span className="px-plate text-[11px]">
                  共收录 {FEATURE_CARDS.length} 大核心体验
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {FEATURE_CARDS.map((card) => {
                  const canAction = card.modal ? Boolean(onOpenModal) : Boolean(onJumpZone);
                  return (
                    <div
                      key={card.id}
                      className="px-card flex flex-col justify-between p-3.5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fef3c7] shadow-[2px_2px_0_var(--px-ink)]">
                              <PixelUiIcon name={card.icon} size={18} />
                            </span>
                            <div className="min-w-0">
                              <span className="inline-block border border-[#b88246] bg-[#f6e6c4] px-1.5 py-0.5 text-[10px] font-black text-[#754a26]">
                                {card.category}
                              </span>
                              <h3 className="mt-0.5 text-sm leading-tight font-black text-[#3b210e]">
                                {card.title}
                              </h3>
                            </div>
                          </div>
                        </div>

                        <p className="mt-2.5 text-xs leading-relaxed font-medium text-[#5c3518]">
                          {card.desc}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#c89454]/45 pt-2.5">
                        <span className="inline-flex items-center border border-[#b88246]/60 bg-[#f6e6c4] px-2 py-0.5 text-[10px] font-black text-[#5c3518]">
                          {card.actionHint ?? card.badgeText}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleOpenFeature(card)}
                          disabled={!canAction}
                          className="px-btn px-btn-accent shrink-0 !min-h-[26px] !px-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <PixelUiIcon name="play" size={12} />
                          <span>打开</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: Controls & Hidden Tips */}
          {activeTab === 'controls' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* Overworld / Cabin */}
                <div className="px-card p-4">
                  <div className="flex items-center gap-2 border-b-2 border-[#c89454]/55 pb-2.5">
                    <span className="flex h-8 w-8 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fef3c7]">
                      <PixelUiIcon name="door" size={16} />
                    </span>
                    <div>
                      <h3 className="text-sm font-black text-[#3b210e]">大世界与小屋漫游</h3>
                      <p className="text-[11px] font-semibold text-[#754a26]">Overworld &amp; Cabin</p>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-2.5">
                    {OVERWORLD_CONTROLS.map((row) => (
                      <li
                        key={row.action}
                        className="border-2 border-[#c89454]/65 bg-[#f6e6c4]/75 px-2.5 py-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1">
                            {row.keys.map((k, idx) => (
                              <KbdChip key={`${row.action}-${idx}`} label={k} />
                            ))}
                          </div>
                          <span className="text-xs font-black text-[#3b210e]">{row.action}</span>
                        </div>
                        {row.tip && (
                          <p className="mt-1 text-[11px] font-medium text-[#754a26]">{row.tip}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Roguelike Dungeon */}
                <div className="px-card p-4">
                  <div className="flex items-center gap-2 border-b-2 border-[#c89454]/55 pb-2.5">
                    <span className="flex h-8 w-8 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fde68a]">
                      <PixelUiIcon name="sword" size={16} />
                    </span>
                    <div>
                      <h3 className="text-sm font-black text-[#3b210e]">福瑞的地牢冒险</h3>
                      <p className="text-[11px] font-semibold text-[#754a26]">Roguelike Dungeon</p>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {DUNGEON_CONTROLS.map((row) => (
                      <li
                        key={row.action}
                        className="border-2 border-[#c89454]/65 bg-[#f6e6c4]/75 px-2.5 py-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1">
                            {row.keys.map((k, idx) => (
                              <KbdChip key={`${row.action}-${idx}`} label={k} />
                            ))}
                          </div>
                          <span className="text-xs font-black text-[#3b210e]">{row.action}</span>
                        </div>
                        {row.tip && (
                          <p className="mt-1 text-[11px] font-medium text-[#754a26]">{row.tip}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Lying Flat Dormitory */}
                <div className="px-card p-4">
                  <div className="flex items-center gap-2 border-b-2 border-[#c89454]/55 pb-2.5">
                    <span className="flex h-8 w-8 items-center justify-center border-2 border-[var(--px-ink)] bg-[#f6d99a]">
                      <PixelUiIcon name="skull" size={16} />
                    </span>
                    <div>
                      <h3 className="text-sm font-black text-[#3b210e]">躺平发育·猛鬼宿舍</h3>
                      <p className="text-[11px] font-semibold text-[#754a26]">Midnight Dormitory</p>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-2.5">
                    {DORM_CONTROLS.map((row) => (
                      <li
                        key={row.action}
                        className="border-2 border-[#c89454]/65 bg-[#f6e6c4]/75 px-2.5 py-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1">
                            {row.keys.map((k, idx) => (
                              <KbdChip key={`${row.action}-${idx}`} label={k} />
                            ))}
                          </div>
                          <span className="text-xs font-black text-[#3b210e]">{row.action}</span>
                        </div>
                        {row.tip && (
                          <p className="mt-1 text-[11px] font-medium text-[#754a26]">{row.tip}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Hidden Pro Tips Strip */}
              <div className="px-card p-4">
                <h4 className="flex items-center gap-1.5 text-xs font-black tracking-wide text-[#3b210e] sm:text-sm">
                  <PixelUiIcon name="sparkle" size={15} />
                  <span>老岛民私藏的 4 条实用隐藏技巧</span>
                </h4>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 text-xs text-[#593318] sm:grid-cols-2">
                  <div className="border-2 border-[#c89454]/60 bg-[#f6e6c4]/70 p-2.5">
                    <strong className="inline-flex items-center gap-1 font-black text-[#3b210e]">
                      <PixelUiIcon name="decor" size={13} />
                      <span>装修工坊 &amp; 随机混搭：</span>
                    </strong>
                    一楼客厅支持原木、糖果、宇宙、魔法、樱花、赛博 6 套家具主题 4 色色卡，既可单件混搭墙面、床铺与壁炉，也能 8 槽位一键「随机混搭」激发灵感！
                  </div>
                  <div className="border-2 border-[#c89454]/60 bg-[#f6e6c4]/70 p-2.5">
                    <strong className="inline-flex items-center gap-1 font-black text-[#3b210e]">
                      <PixelUiIcon name="honey" size={13} />
                      <span>蜜罐币全镇通用：</span>
                    </strong>
                    每日转盘、53 项全球成就、巡游小镇 NPC（阿东 / 旺财 / 亲友团）赠礼、钓鱼农场与风语酒馆委托板都能赚取蜜罐币，可在风语酒馆扭蛋或装扮养成中畅快消费。
                  </div>
                  <div className="border-2 border-[#c89454]/60 bg-[#f6e6c4]/70 p-2.5">
                    <strong className="inline-flex items-center gap-1 font-black text-[#3b210e]">
                      <PixelUiIcon name="backup" size={13} />
                      <span>全站 JSON 存档备份舱：</span>
                    </strong>
                    点击冒险者护照右上角「存档备份舱」或按 <kbd className="border border-[var(--px-ink)] bg-[#fffaf0] px-1 font-mono text-[10px] font-black">Ctrl+K</kbd> 呼出命令面板，即可一键导出/导入全站 {EDITION.hasStudyFeatures ? 29 : 25} 款游戏与 53 项成就存档！
                  </div>
                  <div className="border-2 border-[#c89454]/60 bg-[#f6e6c4]/70 p-2.5">
                    <strong className="inline-flex items-center gap-1 font-black text-[#3b210e]">
                      <PixelUiIcon name="keyboard" size={13} />
                      <span>自定义地牢键位 &amp; 热点标签：</span>
                    </strong>
                    找不到可交互物品？点击右上角「显示标签」即可点亮全场热点泡泡；地牢内还支持自定义跳跃、冲刺与技能键位。
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Secrets, Easter Eggs & Study Resources */}
          {activeTab === 'secrets' && (
            <div className="space-y-4">
              <div className="px-card flex items-center gap-2 px-3.5 py-2.5 text-xs font-bold text-[#3b210e]">
                <PixelUiIcon name="compass" size={15} className="shrink-0" />
                <span>
                  本页所有解谜提示均已做<strong className="font-black text-[#7c2d12]">「无剧透防透底」</strong>处理，只给方向与灵感，把亲手揭晓惊喜的快乐留给你！
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {/* Chapter 1: Living Room Mystery Chest */}
                <article className="px-card flex flex-col justify-between p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-plate !py-0.5 text-[10px]">
                        <PixelUiIcon name="lock" size={11} />
                        <span>第一章 · 客厅解谜</span>
                      </span>
                      <span className="text-[11px] font-black text-[#754a26]">3 位密码锁</span>
                    </div>
                    <h3 className="mt-2 flex items-center gap-1.5 text-base font-black text-[#3b210e]">
                      <PixelUiIcon name="chest" size={16} />
                      <span>一楼客厅 · 角落神秘木箱</span>
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed font-medium text-[#5c3518]">
                      走进一楼客厅时，留意角落里那只带数字转轮的古老木箱。别急着瞎猜——三位密码的线索就悄悄藏在客厅的
                      <strong className="font-black text-[#3b210e]">「壁炉」</strong>、
                      <strong className="font-black text-[#3b210e]">「小宠物」</strong>与
                      <strong className="font-black text-[#3b210e]">「布告栏」</strong>对话中！
                    </p>
                    <div className="mt-2.5 border-2 border-dashed border-[#b88246] bg-[#f6e6c4] px-3 py-2 text-[11px] font-bold text-[#5c3518]">
                      灵感提示：把三处发现拼在一起，会组成一个象征「一年中每一天都欢迎你来串门」的温暖数字（提示：与日历天数 365 有关哦～）。
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-end border-t border-[#c89454]/45 pt-2.5">
                    <button
                      type="button"
                      onClick={() => handleJump('living')}
                      disabled={!onJumpZone}
                      className="px-btn px-btn-accent disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <PixelUiIcon name="compass" size={13} />
                      <span>前往一楼客厅探秘</span>
                    </button>
                  </div>
                </article>

                {/* Chapter 2: Starlight Treasure Hunt */}
                <article className="px-card flex flex-col justify-between p-4">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-plate !py-0.5 text-[10px]">
                        <PixelUiIcon name="compass" size={11} />
                        <span>第二章 · 四地联动寻宝</span>
                      </span>
                      <span className="border-2 border-[var(--px-ink)] bg-[#fde68a] px-2 py-0.5 text-[10px] font-black text-[#3b210e]">
                        {treasureState.solved
                          ? '已解开星穹秘宝'
                          : `已发现 ${treasureState.foundClues.length}/${TREASURE_CLUES.length} · +${TREASURE_REWARD_COINS} 蜜罐币`}
                      </span>
                    </div>
                    <h3 className="mt-2 flex items-center gap-1.5 text-base font-black text-[#3b210e]">
                      <PixelUiIcon name="star" size={16} />
                      <span>星穹秘宝 · 四地星象藏宝图</span>
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed font-medium text-[#5c3518]">
                      四块刻有古老星象的铭文散落在小镇的四个不同景点！按顺序集齐四处线索并拨动星象转盘，即可唤醒秘宝赢取
                      <strong className="font-black text-[#92400e]"> +{TREASURE_REWARD_COINS} 蜜罐币</strong>：
                    </p>
                    <ul className="mt-2 space-y-1 text-[11px] font-bold text-[#5c3518]">
                      <li>① 樱花温泉 — 留意露天石灯笼底座的古老刻痕</li>
                      <li>② 森林车站 — 候车摇铃或查看站台旧时刻表附近</li>
                      <li>③ 福瑞夜市 — 逛逛狐狸拉面摊，竹签里藏着灯谜</li>
                      <li>④ 阳光花房 — 浇花品茶时留意玻璃房内的星光棱镜</li>
                    </ul>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#c89454]/45 pt-2.5">
                    <div className="flex flex-wrap gap-1">
                      {(['hotspring', 'station', 'market', 'sunroom'] as const).map((zId, idx) => {
                        const z = WORLD_ZONES.find((item) => item.id === zId);
                        if (!z) return null;
                        return (
                          <button
                            key={zId}
                            type="button"
                            onClick={() => handleJump(zId)}
                            disabled={!onJumpZone}
                            className="px-btn !min-h-[24px] !px-2 text-[10px] disabled:opacity-50"
                          >
                            {idx + 1}. {z.name}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onOpenModal?.('treasure');
                        onClose();
                      }}
                      disabled={!onOpenModal}
                      className="px-btn px-btn-accent disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <PixelUiIcon name="treasure" size={13} />
                      <span>打开藏宝图</span>
                    </button>
                  </div>
                </article>

                {/* Dungeon Cracked Secret Walls */}
                <article className="px-card flex flex-col justify-between p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-plate !py-0.5 text-[10px]">
                        <PixelUiIcon name="sword" size={11} />
                        <span>肉鸽地牢彩蛋</span>
                      </span>
                      <span className="text-[11px] font-black text-[#754a26]">可破坏暗墙</span>
                    </div>
                    <h3 className="mt-2 flex items-center gap-1.5 text-base font-black text-[#3b210e]">
                      <PixelUiIcon name="dungeon" size={16} />
                      <span>地牢深处 · 裂纹隐藏密墙</span>
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed font-medium text-[#5c3518]">
                      在「福瑞的地牢冒险」探索三大层随机房间时，千万别只顾着往前冲！仔细观察石壁边角——若发现墙砖出现
                      <strong className="font-black text-[#3b210e]">细微裂纹、微弱星芒渗出或可疑断层</strong>，试着用普攻或下劈连续挥砍几下！
                    </p>
                    <div className="mt-2.5 border-2 border-dashed border-[#b88246] bg-[#f6e6c4] px-3 py-2 text-[11px] font-bold text-[#5c3518]">
                      击碎裂纹密墙后，往往能开辟出隐藏宝库、神秘祝福圣坛或额外神器宝箱，大幅提升通关胜率！
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-end border-t border-[#c89454]/45 pt-2.5">
                    <button
                      type="button"
                      onClick={() => handleJump('dungeon')}
                      disabled={!onJumpZone}
                      className="px-btn px-btn-accent disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <PixelUiIcon name="sword" size={13} />
                      <span>立即下地牢寻宝</span>
                    </button>
                  </div>
                </article>

                {/* Overworld Fireworks & Wandering Town NPCs */}
                <article className="px-card flex flex-col justify-between p-4">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-plate !py-0.5 text-[10px]">
                        <PixelUiIcon name="firework" size={11} />
                        <span>户外彩蛋 · 惊喜互动</span>
                      </span>
                      <span className="text-[11px] font-black text-[#754a26]">大世界专属</span>
                    </div>
                    <h3 className="mt-2 flex items-center gap-1.5 text-base font-black text-[#3b210e]">
                      <PixelUiIcon name="paw" size={16} />
                      <span>大世界互动烟花秀 &amp; 巡游小镇 NPC</span>
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed font-medium text-[#5c3518]">
                      在户外 6 大景区漫步时，不仅可以随时触发绚丽的
                      <strong className="font-black text-[#3b210e]">「大世界互动烟花秀」</strong>
                      点亮像素夜空，还会偶遇自由巡游的常驻小镇 NPC——
                      <strong className="font-black text-[#3b210e]">「狐狸店主阿东」</strong>与
                      <strong className="font-black text-[#3b210e]">「柯基教官旺财」</strong>！
                    </p>
                    <div className="mt-2.5 border-2 border-dashed border-[#b88246] bg-[#f6e6c4] px-3 py-2 text-[11px] font-bold text-[#5c3518]">
                      靠近巡游 NPC 按 E 或点击互动，可解锁趣味对话、街机/地牢秘籍情报与惊喜蜜罐币赠礼，还能点亮专属互动成就！
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-end border-t border-[#c89454]/45 pt-2.5">
                    <button
                      type="button"
                      onClick={() => handleJump('yard')}
                      disabled={!onJumpZone}
                      className="px-btn px-btn-accent disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <PixelUiIcon name="firework" size={13} />
                      <span>前往户外放烟花 &amp; 偶遇 NPC</span>
                    </button>
                  </div>
                </article>

                {/* Save Backup Capsule & Character Customization */}
                <article className="px-card flex flex-col justify-between p-4">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-plate !py-0.5 text-[10px]">
                        <PixelUiIcon name="backup" size={11} />
                        <span>跨端守护 · 自由定制</span>
                      </span>
                      <span className="text-[11px] font-black text-[#754a26]">一键导出 / 导入</span>
                    </div>
                    <h3 className="mt-2 flex items-center gap-1.5 text-base font-black text-[#3b210e]">
                      <PixelUiIcon name="save" size={16} />
                      <span>全站 JSON 存档备份舱 &amp; 9 物种/8 宠物工坊</span>
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed font-medium text-[#5c3518]">
                      你的 <strong className="font-black text-[#3b210e]">9 种福瑞物种 + 8 种宠物</strong> 形象（支持
                      <strong className="font-black text-[#3b210e]">角色工坊 256×256 像素头像导出 + 盲盒造型</strong>）、
                      <strong className="font-black text-[#3b210e]">{EDITION.hasStudyFeatures ? 29 : 25} 款内置游戏</strong>战绩（含
                      <strong className="font-black text-[#3b210e]"> 6 室机关密室解谜</strong>）与
                      <strong className="font-black text-[#3b210e]">53 项全球成就</strong>进度均可一键打包！打开
                      <strong className="font-black text-[#3b210e]">「全站 JSON 存档备份舱」</strong>
                      即可导出 JSON 存档或随时导入还原，换浏览器也不丢进度。
                    </p>
                  </div>

                  <div className="mt-3.5 flex items-center justify-end border-t border-[#c89454]/45 pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onOpenModal?.('passport');
                        onClose();
                      }}
                      disabled={!onOpenModal}
                      className="px-btn px-btn-accent disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <PixelUiIcon name="backup" size={13} />
                      <span>打开护照与存档备份舱</span>
                    </button>
                  </div>
                </article>

                {/* Study Resources & Notes Archive (hidden in pure-game Steam/mobile builds) */}
                {EDITION.hasStudyFeatures && (
                <article className="px-card flex flex-col justify-between p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-plate !py-0.5 text-[10px]">
                        <PixelUiIcon name="books" size={11} />
                        <span>站长干货宝库</span>
                      </span>
                      <span className="text-[11px] font-black text-[#754a26]">免费公开直达</span>
                    </div>
                    <h3 className="mt-2 flex items-center gap-1.5 text-base font-black text-[#3b210e]">
                      <PixelUiIcon name="book" size={16} />
                      <span>174 份公开资料（22 分类）+ 39 篇笔记</span>
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed font-medium text-[#5c3518]">
                      在温馨像素小镇的背后，这里也是东东用心整理的个人知识库！收录了覆盖大三 / 大二 / 大一的
                      <strong className="font-black text-[#3b210e]"> 174 份公开资料（22 分类）</strong>与
                      <strong className="font-black text-[#3b210e]"> 39 篇学习笔记</strong>，并配备
                      <strong className="font-black text-[#3b210e]"> 100 道计科期末真题 + Markdown 深度阅读器</strong>（涵盖 10 大科目），随时一键跳转查阅下载～
                    </p>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[#c89454]/45 pt-2.5">
                    <Link
                      to="/resources"
                      onClick={() => {
                        soundEngine.playDoorOpen();
                        onClose();
                      }}
                      className="px-btn px-btn-accent flex-1"
                    >
                      <PixelUiIcon name="books" size={13} />
                      <span>174 份公开资料</span>
                    </Link>
                    <Link
                      to="/notes"
                      onClick={() => {
                        soundEngine.playDoorOpen();
                        onClose();
                      }}
                      className="px-btn flex-1"
                    >
                      <PixelUiIcon name="notes" size={13} />
                      <span>39 篇学习笔记</span>
                    </Link>
                    <Link
                      to="/games"
                      onClick={() => {
                        soundEngine.playDoorOpen();
                        onClose();
                      }}
                      className="px-btn"
                      title="东东的游戏记录"
                    >
                      <PixelUiIcon name="gamepad" size={13} />
                      <span>游戏墙</span>
                    </Link>
                  </div>
                </article>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Warm-Oak Footer */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-2.5 text-xs text-[var(--px-muted)] sm:px-5">
          <div className="flex items-center gap-2 font-bold">
            <PixelUiIcon name="guide" size={14} />
            <span>
              按 <kbd className="border-2 border-[var(--px-ink)] bg-[#fffaf0] px-1.5 py-0.5 font-mono text-[10px] font-black text-[var(--px-fg)]">ESC</kbd> 或点击空白遮罩可随时收起手册
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="px-btn px-btn-accent px-3.5 text-xs"
          >
            <PixelUiIcon name="check" size={13} />
            <span>收起指南</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
