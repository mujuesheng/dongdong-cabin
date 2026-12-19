import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WORLD_ZONES, type WorldZone } from '../lib/world';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export type CommandActionId =
  | 'arcade'
  | 'trophy'
  | 'passport'
  | 'treasure'
  | 'fortune'
  | 'quests'
  | 'pet'
  | 'aquarium'
  | 'flower'
  | 'kitchen'
  | 'musicbox'
  | 'jukebox'
  | 'guestbook'
  | 'guide'
  | 'photo'
  | 'mural'
  | 'backup'
  | 'dailynews'
  | 'pomodoro'
  | 'csquiz'
  | '3dview'
  | 'studio'
  | 'decorator'
  | 'map'
  | 'route_resources'
  | 'route_notes'
  | 'route_games'
  | 'route_admin';

export interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  onJumpZone: (zone: WorldZone) => void;
  onExecuteAction: (actionId: CommandActionId) => void;
}

type CommandCategory = '地区传送' | '特色玩法' | '学习与资料' | '系统工具';

interface BaseCommandEntry {
  id: string;
  title: string;
  subtitle: string;
  category: CommandCategory;
  keywords: string;
  badge?: string;
}

type CommandEntry =
  | (BaseCommandEntry & { kind: 'zone'; zone: WorldZone })
  | (BaseCommandEntry & { kind: 'action'; actionId: CommandActionId });

const CATEGORY_ORDER: readonly CommandCategory[] = EDITION.hasStudyFeatures
  ? ['地区传送', '特色玩法', '学习与资料', '系统工具']
  : ['地区传送', '特色玩法', '系统工具'];

const CATEGORY_STYLE: Record<
  CommandCategory,
  { badge: string; icon: PixelUiIconName }
> = {
  地区传送: {
    badge: 'border-[#166534] bg-[#dcfce7] text-[#14532d]',
    icon: 'map',
  },
  特色玩法: {
    badge: 'border-[#92400e] bg-[#fef3c7] text-[#78350f]',
    icon: 'arcade',
  },
  学习与资料: {
    badge: 'border-[#075985] bg-[#e0f2fe] text-[#0c4a6e]',
    icon: 'books',
  },
  系统工具: {
    badge: 'border-[#5b21b6] bg-[#ede9fe] text-[#4c1d95]',
    icon: 'settings',
  },
};

const ZONE_EXTRA_KEYWORDS: Record<WorldZone, { badge: string; keywords: string }> = {
  pond: {
    badge: '户外',
    keywords: 'pond fish fishing bottle 鱼 钓鱼 垂钓 鱼塘 漂流瓶 绒谷 栈桥 水边 户外',
  },
  farm: {
    badge: '户外',
    keywords: 'farm crop vegetable chicken windmill 农场 种菜 浇水 作物 蔬菜 风车 小鸡 田园 种植 户外',
  },
  yard: {
    badge: '户外',
    keywords: 'yard cabin home house mailbox 小屋 庭院 院子 正门 信箱 回家 主页 户外',
  },
  station: {
    badge: '户外',
    keywords: 'station train railway vending soda 车站 火车 列车 森林 站台 贩卖机 汽水 户外',
  },
  hotspring: {
    badge: '户外',
    keywords: 'hotspring onsen sakura stargaze bonfire 温泉 樱花 泡澡 竹林 观星台 篝火 棉花糖 花 户外',
  },
  market: {
    badge: '户外',
    keywords: 'market night gacha ramen milktea arcade 夜市 福瑞 扭蛋 扭蛋机 手办 街机 拉面 奶茶 集市 户外',
  },
  zoo_plaza: {
    badge: '户外',
    keywords: 'zoo 404 gate plaza lion whale 动物园 正门 广场 石狮 蓝鲸 怪谈 户外',
  },
  living: {
    badge: '室内',
    keywords: 'living room indoor cabin fireplace sofa 客厅 一楼 室内 家具 书架 壁炉 宝箱 装修',
  },
  loft: {
    badge: '室内',
    keywords: 'loft upstairs console telescope arcade 阁楼 二楼 室内 游戏机 名片墙 望远镜 观星 街机',
  },
  sunroom: {
    badge: '室内',
    keywords: 'sunroom observatory gallery telescope trophy specimen 观星 展馆 星穹 望远镜 展览 标本 奖杯 档案 室内',
  },
  arcade: {
    badge: '室内',
    keywords: EDITION.hasStudyFeatures
      ? 'arcade hall cabinet pinball racer leetcode demidovich 游艺厅 街机厅 像素游艺厅 电玩城 赛车 弹珠 牌桌 桌游 力扣 室内'
      : 'arcade hall cabinet pinball racer 游艺厅 街机厅 像素游艺厅 电玩城 赛车 弹珠 牌桌 桌游 室内',
  },
  seaside: {
    badge: '海滨',
    keywords: 'seaside beach lighthouse pier fishing shell crab 海滨 灯塔 潮汐 赶海 贝壳 深海 垂钓 海獭 专列 户外',
  },
  train: {
    badge: '怪谈',
    keywords: 'train k404 anomaly rule horror midnight 火车 列车 怪谈 规则 午夜 车厢 副本 理智 车站',
  },
  dungeon: {
    badge: '地下',
    keywords: 'dungeon roguelike boss hollow adventure 地牢 肉鸽 冒险 刷怪 召唤 绒锋试炼 职业 地下城 战斗',
  },
  dorm: {
    badge: '地下',
    keywords: 'dorm lyingflat tower defense ghost 躺平 躺平发育 猛鬼宿舍 宿舍 塔防 猎梦者 炮台 生存 地下',
  },
  school: {
    badge: '副本',
    keywords: 'school gaokao academy suqing 绒谷第一学园 学园 学校 重启高三 高考 副本 剧情 穿书 苏晴 剧场 枫影',
  },
  zhaosheng: {
    badge: '副本',
    keywords: 'zhaosheng tower ceo 昭盛 昭盛集团 集团大楼 真假千金 沈昭宁 金融港 副本 剧情 穿书 豪门',
  },
  fortress: {
    badge: '副本',
    keywords: 'fortress moshi zombie 雾岭 老宅 堡垒 末世 末世重生 林越 爷爷 囤货 丧尸 副本 剧情',
  },
  barn: {
    badge: '建筑',
    keywords: 'barn farm cow sheep milk hay 谷仓 红谷仓 农场 奶牛 奶糖 挤奶 干草垛 室内',
  },
  windmill: {
    badge: '建筑',
    keywords: 'windmill farm gear flour mill 风车塔 风车 农场 齿轮 石磨 面粉 风伯 室内',
  },
  school_interior: {
    badge: '建筑',
    keywords: 'school classroom desk chalk 教学楼 教室 学园 黑板 课桌 周明 米粒 室内',
  },
  zhaosheng_interior: {
    badge: '建筑',
    keywords: 'zhaosheng lobby tower sofa espresso 晶辉大堂 昭盛 大楼 大堂 沙发 咖啡 林汐 陈锐 室内',
  },
  seaside_cafe: {
    badge: '建筑',
    keywords: 'seaside cafe coffee latte vinyl 海獭小馆 咖啡馆 拿铁 黑胶 珠珠 海滨 室内',
  },
  lighthouse_interior: {
    badge: '建筑',
    keywords: 'lighthouse tower telescope 白帆 古灯塔 灯塔 望远镜 航海志 海滨 室内',
  },
  lighthouse_mystery: {
    badge: '推理',
    keywords: 'lighthouse mystery foghorn 雾海灯塔 守夜人回声 剧情副本 推理 探索',
  },
  aurora: {
    badge: '雪镇',
    keywords: 'aurora pine snow cocoa lake bell 极光雪松镇 极光 雪镇 热可可 冰湖 钟楼 霜糖 冰岩 圆滚滚',
  },
  snowstorm_manor: {
    badge: '推理',
    keywords: 'snowstorm manor mystery blizzard 暴风雪山庄 雪松古堡 密室 推理 剧情副本 灰爵 墨绯',
  },
  maple_town: {
    badge: '秋镇',
    keywords: 'maple autumn shrine torii lantern taiyaki 赤枫古镇 红枫 鸟居 锦鲤桥 天灯 鲷鱼烧 绯樱 团子丸 油纸君',
  },
  maple_parade: {
    badge: '怪谈',
    keywords: 'maple parade lantern yokai rules 赤枫百鬼夜行 红灯笼守则 规则怪谈 剧情副本 白璃 绯樱',
  },
  midnight_zoo: {
    badge: '怪谈',
    keywords: 'zoo rules 404 whale lion aquarium 午夜动物园 404动物园 动物园规则怪谈 鲸鱼水族馆 剧情副本',
  },
  coral_island: {
    badge: '群岛',
    keywords: 'coral island tropical pearl coconut dolphin 珊瑚珍珠岛 珊瑚群岛 热带 海岛 椰汁 珍珠 彩羽 青壳 泡泡',
  },
  ghost_ship: {
    badge: '航海',
    keywords: 'ghost ship pirate compass orca 星潮幽灵船 幽灵船 珍珠罗盘 航海 副本 剧情 墨潮',
  },
  fortress_interior: {
    badge: '建筑',
    keywords: 'fortress bunker safe house radar stove 安全屋 堡垒 地下 雷达 铁炉 铁盾 室内',
  },
  ramen_interior: {
    badge: '建筑',
    keywords: 'ramen boba noodle izakaya fox chef 拉面馆 狐狸拉面 奶茶 豚骨 波霸 阿焰 夜市 室内',
  },
  magic_shop_interior: {
    badge: '魔法铺',
    keywords: 'magic shop bard heal wolf wizard rf cui mingzhe 魔法商店 魔法杂货铺 星弦 吟游诗人 治疗 唱歌 崔铭哲 蓝白狼 夜市 室内',
  },
  tavern_interior: {
    badge: '酒馆',
    keywords: 'tavern bar pub drink bounty board lingxun 0x dragon wind 风语酒馆 酒馆 喝酒 委托板 悬赏 凌巽 凌小龙 风系龙 夜市 室内',
  },
};

const ZONE_ENTRIES: CommandEntry[] = WORLD_ZONES.map((z) => ({
  id: `zone:${z.id}`,
  kind: 'zone',
  zone: z.id,
  title: z.name,
  subtitle: z.desc,
  category: '地区传送',
  badge: ZONE_EXTRA_KEYWORDS[z.id].badge,
  keywords: `${z.id} ${z.name} ${z.desc} ${z.group} ${ZONE_EXTRA_KEYWORDS[z.id].keywords}`,
}));

function resolveCommandIcon(entry: CommandEntry): PixelUiIconName {
  if (entry.kind === 'zone') {
    switch (entry.zone) {
      case 'dungeon': return 'dungeon';
      case 'dorm': return 'skull';
      case 'train':
      case 'station': return 'compass';
      case 'arcade': return 'arcade';
      case 'farm':
      case 'barn':
      case 'windmill': return 'autumn';
      case 'pond':
      case 'seaside':
      case 'coral_island':
      case 'ghost_ship': return 'rain';
      case 'hotspring': return 'sunset';
      case 'aurora':
      case 'snowstorm_manor': return 'winter';
      case 'maple_town':
      case 'maple_parade': return 'autumn';
      case 'market':
      case 'ramen_interior':
      case 'tavern_interior': return 'honey';
      case 'magic_shop_interior': return 'wand';
      case 'sunroom': return 'star';
      case 'living':
      case 'loft':
      case 'yard': return 'door';
      default: return 'map';
    }
  }
  switch (entry.actionId) {
    case 'dailynews': return 'news';
    case 'arcade': return 'arcade';
    case '3dview': return 'cube3d';
    case 'aquarium': return 'rain';
    case 'flower': return 'spring';
    case 'kitchen': return 'honey';
    case 'pet': return 'paw';
    case 'musicbox': return 'musicbox';
    case 'jukebox': return 'jukebox';
    case 'fortune': return 'fortune';
    case 'quests': return 'notes';
    case 'treasure': return 'treasure';
    case 'trophy': return 'trophy';
    case 'passport': return 'passport';
    case 'guestbook': return 'mail';
    case 'guide': return 'guide';
    case 'photo': return 'camera';
    case 'mural': return 'decor';
    case 'backup': return 'backup';
    case 'pomodoro': return 'clock';
    case 'csquiz': return 'book';
    case 'studio': return 'dressup';
    case 'decorator': return 'decor';
    case 'map': return 'map';
    case 'route_resources': return 'books';
    case 'route_notes': return 'notes';
    case 'route_games': return 'gamepad';
    case 'route_admin': return 'admin';
    default: return 'sparkle';
  }
}

const ACTION_ENTRIES: CommandEntry[] = [
  // 特色玩法 (15)
  {
    id: 'action:dailynews',
    kind: 'action',
    actionId: 'dailynews',
    title: EDITION.isPureGame ? '福瑞小镇日报 · 今日精选' : '东东小镇日报 · 今日精选',
    subtitle: EDITION.hasStudyFeatures
      ? '查看今日主打游戏推荐、计科复习精选、每日打卡清单与小镇彩蛋'
      : '查看今日主打游戏推荐、探险进度速报、每日打卡清单与小镇彩蛋',
    category: '特色玩法',
    badge: '日报',
    keywords: 'daily news newspaper gazette 日报 报纸 今日 推荐 打卡 精选 资讯',
  },
  {
    id: 'action:arcade',
    kind: 'action',
    actionId: 'arcade',
    title: '福瑞像素电玩厅',
    subtitle: EDITION.hasStudyFeatures
      ? '29 款内置街机：6 室机关密室解谜、100 道计科刷题、物理弹珠台、泡泡龙、21点、像素赛车、大富翁、3D跑酷等'
      : '25 款内置街机：6 室机关密室解谜、物理弹珠台、泡泡龙、21点、像素赛车、大富翁、斗地主、3D跑酷等',
    category: '特色玩法',
    badge: EDITION.hasStudyFeatures ? '29 款' : '25 款',
    keywords: EDITION.hasStudyFeatures
      ? 'arcade game hub cipher vault pinball bubble blackjack csquiz racer monopoly landlord tetris snake breakout 2048 minesweeper gomoku mahjong archery rhythm invaders pacman 3d runner 电玩 电玩厅 街机 小游戏 密室 机关 解谜 激光 弹珠 弹珠台 泡泡龙 21点 刷题 赛车 大富翁 斗地主 骗子酒馆 麻将 俄罗斯方块 贪吃蛇 打砖块 扫雷 五子棋 射箭 音游 吃豆人 打地鼠 3D 跑酷 记忆翻牌'
      : 'arcade game hub cipher vault pinball bubble blackjack racer monopoly landlord tetris snake breakout 2048 minesweeper gomoku mahjong archery rhythm invaders pacman 3d runner 电玩 电玩厅 街机 小游戏 密室 机关 解谜 激光 弹珠 弹珠台 泡泡龙 21点 赛车 大富翁 斗地主 骗子酒馆 麻将 俄罗斯方块 贪吃蛇 打砖块 扫雷 五子棋 射箭 音游 吃豆人 打地鼠 3D 跑酷 记忆翻牌',
  },
  {
    id: 'action:3dview',
    kind: 'action',
    actionId: '3dview',
    title: '3D 手办与扭蛋展柜',
    subtitle: '360° 立体检视像素角色与 16 款限定收藏扭蛋手办',
    category: '特色玩法',
    badge: '3D',
    keywords: '3d 3dview viewer gacha figurine avatar 3D 展柜 手办 扭蛋 扭蛋机 模型 收藏 检视 人物 角色',
  },
  {
    id: 'action:aquarium',
    kind: 'action',
    actionId: 'aquarium',
    title: '活体像素水族箱',
    subtitle: '观赏绒溪鱼塘钓获的珍稀鱼群、投喂互动与水草造景',
    category: '特色玩法',
    keywords: 'aquarium fish tank feed 鱼 鱼缸 水族箱 养鱼 钓鱼 观赏鱼 鱼群 投喂 海洋',
  },
  {
    id: 'action:flower',
    kind: 'action',
    actionId: 'flower',
    title: '阳光杂交花圃',
    subtitle: '12 色像素花卉杂交育种、浇水施肥与稀有花图鉴',
    category: '特色玩法',
    keywords: 'flower garden hybrid botany rose 花 花圃 花房 种花 杂交 育种 浇花 植物 图鉴 园艺',
  },
  {
    id: 'action:kitchen',
    kind: 'action',
    actionId: 'kitchen',
    title: '像素料理厨房',
    subtitle: '用农场作物与渔获烹饪 12 道绒谷美味像素料理',
    category: '特色玩法',
    keywords: 'kitchen cook food recipe dish 厨房 料理 做饭 烹饪 美食 菜谱 食材 餐厅 食物',
  },
  {
    id: 'action:pet',
    kind: 'action',
    actionId: 'pet',
    title: '电子宠物小屋',
    subtitle: '抚摸喂食互动、提升亲密度并照料随行像素萌宠',
    category: '特色玩法',
    keywords: 'pet cat dog fox care interact 宠物 萌宠 养宠 喂食 撸猫 小狗 狐狸 亲密度 互动',
  },
  {
    id: 'action:musicbox',
    kind: 'action',
    actionId: 'musicbox',
    title: '像素八音盒作曲台',
    subtitle: '8×16 音格自由编曲，实时合成清脆 8-bit 芯片旋律',
    category: '特色玩法',
    keywords: 'musicbox synth compose 8bit piano melody 八音盒 音乐盒 编曲 作曲 钢琴 音符 旋律 合成器',
  },
  {
    id: 'action:jukebox',
    kind: 'action',
    actionId: 'jukebox',
    title: '小镇立体点唱机',
    subtitle: '自由切换全镇场景专属 BGM 曲目与独立音量混音',
    category: '特色玩法',
    keywords: 'jukebox bgm radio audio music sound 点唱机 音乐 歌曲 歌单 播放 背景音乐 音量 音响',
  },
  {
    id: 'action:fortune',
    kind: 'action',
    actionId: 'fortune',
    title: '每日神社抽签',
    subtitle: '每日一签测吉凶运势，领取幸运金币与今日运程签文',
    category: '特色玩法',
    keywords: 'fortune draw luck daily shrine 抽签 运势 神社 每日 签文 祈福 幸运 占卜 吉凶',
  },
  {
    id: 'action:quests',
    kind: 'action',
    actionId: 'quests',
    title: '小镇每日委托',
    subtitle: '完成探索、垂钓与小游戏日常任务，领取丰厚金币奖励',
    category: '特色玩法',
    keywords: 'quests daily tasks mission reward 委托 任务 每日任务 日常 悬赏 金币 打卡 目标',
  },
  {
    id: 'action:treasure',
    kind: 'action',
    actionId: 'treasure',
    title: '星穹寻宝奇遇',
    subtitle: '集齐散落全镇的星穹线索，解锁隐藏星辰宝藏奖励',
    category: '特色玩法',
    keywords: 'treasure hunt secret clue chest 寻宝 宝藏 宝箱 密卷 线索 彩蛋 隐藏 星穹',
  },
  {
    id: 'action:trophy',
    kind: 'action',
    actionId: 'trophy',
    title: '小镇成就荣誉殿堂',
    subtitle: `查看 53 项全球成就（探索、垂钓、地牢、羁绊与 ${EDITION.hasStudyFeatures ? 29 : 25} 款街机）并一键领奖`,
    category: '特色玩法',
    badge: '53 项',
    keywords: 'trophy achievement badge hall reward 45 成就 奖杯 荣誉 勋章 殿堂 解锁 奖励 收集',
  },
  {
    id: 'action:passport',
    kind: 'action',
    actionId: 'passport',
    title: EDITION.isPureGame ? '福瑞小镇居民护照' : '东东小镇居民护照',
    subtitle: '佩戴专属居民称号、收藏区域印章与冒险履历档案卡',
    category: '特色玩法',
    keywords: 'passport profile title stamp card 护照 居民 称号 印章 名片 档案 履历 身份',
  },
  {
    id: 'action:guestbook',
    kind: 'action',
    actionId: 'guestbook',
    title: '像素涂鸦留言板',
    subtitle: '写下访客祝福、盖下像素印章并浏览小镇留言墙',
    category: '特色玩法',
    keywords: 'guestbook message comment wall sign 留言 留言板 祝福 签名 涂鸦 访客 留言墙',
  },

  // 学习与资料 (6)
  {
    id: 'action:csquiz',
    kind: 'action',
    actionId: 'csquiz',
    title: 'CS 计科期末 / 408 百题刷题挑战',
    subtitle: '100 道计科期末真题 · 10 大科目（OS/计网/计组/数据结构/C++/数字逻辑/离散/高数/线代/概率）',
    category: '学习与资料',
    badge: '100题·10科',
    keywords:
      'csquiz quiz cs 408 exam study algorithm os network 100题 C++ 数字逻辑 离散数学 高数 线代 概率 10大科目 刷题 题库 计算机 考研 期末 大三 大二 大一 算法 数据结构 操作系统 计网 计组 选择题 测验 复习',
  },
  {
    id: 'action:pomodoro',
    kind: 'action',
    actionId: 'pomodoro',
    title: '星穹番茄专注钟',
    subtitle: '25/5 番茄学习计时器，搭配氛围白噪音开启高效自习',
    category: '学习与资料',
    badge: '专注',
    keywords: 'pomodoro timer focus study clock 自习 番茄 番茄钟 专注 计时 学习 倒计时 效率 大三',
  },
  {
    id: 'action:route_resources',
    kind: 'action',
    actionId: 'route_resources',
    title: '书架资料库',
    subtitle: '前往 /resources · 公开课程资料与 PDF 下载，涵盖大一至大三',
    category: '学习与资料',
    badge: '/resources',
    keywords: 'route resources files pdf docs download course 分类 资料 资料库 书架 课件 下载 大三 大二 大一 复习 文档 学习 网盘',
  },
  {
    id: 'action:route_notes',
    kind: 'action',
    actionId: 'route_notes',
    title: '个人学习笔记',
    subtitle: '前往 /notes · 学习笔记 · Markdown 深度阅读器、知识整理与全文搜索',
    category: '学习与资料',
    badge: '/notes',
    keywords: 'route notes markdown blog article wiki reader 阅读器 笔记 博客 文章 记录 总结 大三 大二 大一 知识点 学习 文档',
  },
  {
    id: 'action:route_games',
    kind: 'action',
    actionId: 'route_games',
    title: '游戏机档案馆',
    subtitle: '前往 /games · 个人游玩清单、通关游戏名片墙与评分记录',
    category: '学习与资料',
    badge: '/games',
    keywords: 'route games library collection switch steam ps5 游戏 游戏机 档案 收藏 评测 通关 名片墙 清单',
  },
  {
    id: 'action:route_admin',
    kind: 'action',
    actionId: 'route_admin',
    title: '站点管理后台',
    subtitle: '前往 /admin · 站长登录、笔记资料发布与站点全局设置',
    category: '学习与资料',
    badge: '/admin',
    keywords: 'route admin dashboard manage login settings 后台 管理 登录 设置 配置 上传 站长',
  },

  // 系统工具 (5)
  {
    id: 'action:map',
    kind: 'action',
    actionId: 'map',
    title: '星穹全镇交互地图',
    subtitle: '俯瞰 11 大户外 / 室内 / 地下区域分布并一键瞬移',
    category: '系统工具',
    keywords: 'map world teleport navigation 地图 全景 传送 导航 世界地图 位置 区域',
  },
  {
    id: 'action:studio',
    kind: 'action',
    actionId: 'studio',
    title: '角色与宠物捏脸工坊',
    subtitle: '自由定制角色与伙伴宠物，支持 256×256 像素头像导出 PNG 与随机盲盒造型',
    category: '系统工具',
    keywords: 'studio character avatar dressup skin 头像 导出 PNG 盲盒 256 捏脸 换装 角色 外观 衣服 造型 工坊 皮肤 穿搭',
  },
  {
    id: 'action:decorator',
    kind: 'action',
    actionId: 'decorator',
    title: '百变小屋装修工坊',
    subtitle: '原木 / 糖果 / 宇宙 / 魔法 / 樱花 / 赛博 6 套主题家具随心混搭',
    category: '系统工具',
    keywords: 'decorator furniture theme room design 装修 装饰 家具 主题 室内 布置 赛博 樱花 糖果 魔法 宇宙 原木',
  },
  {
    id: 'action:photo',
    kind: 'action',
    actionId: 'photo',
    title: '像素拍立得相馆',
    subtitle: '定格小镇此刻风景，套用复古拍立得相框与四季气候联动印章保存留念',
    category: '系统工具',
    keywords: 'photo camera polaroid screenshot picture season 拍照 拍立得 相馆 截图 相机 相框 照片 留念 四季 印章',
  },
  {
    id: 'action:backup',
    kind: 'action',
    actionId: 'backup',
    title: '全站存档备份与迁移舱',
    subtitle: `一键导出 / 恢复全站角色、53 项成就、蜜罐币、挂画与 ${EDITION.hasStudyFeatures ? 29 : 25} 款游戏存档 JSON`,
    category: '系统工具',
    keywords: 'save backup export import json restore 备份 存档 导出 导入 恢复 迁移 数据',
  },
  {
    id: 'action:mural',
    kind: 'action',
    actionId: 'mural',
    title: '像素画板与客厅挂画工坊',
    subtitle: '手绘 16×16 像素艺术作品，直接装裱挂到一楼客厅墙上或导出 PNG',
    category: '特色玩法',
    keywords: 'mural paint draw pixel art canvas 画板 绘画 涂鸦 挂画 像素画 壁画 艺术',
  },
  {
    id: 'action:guide',
    kind: 'action',
    actionId: 'guide',
    title: EDITION.isPureGame ? '福瑞小镇百科指南' : '东东小镇百科指南',
    subtitle: '全镇区域导览、快捷键操作说明与隐藏彩蛋速查手册',
    category: '系统工具',
    keywords: 'guide help manual wiki tutorial shortcut 指南 攻略 帮助 百科 教程 说明书 操作 快捷键',
  },
];

const STUDY_ONLY_ACTIONS: ReadonlySet<CommandActionId> = new Set([
  'csquiz',
  'pomodoro',
  'route_resources',
  'route_notes',
  'route_games',
  'route_admin',
]);

const ALL_ENTRIES: CommandEntry[] = [...ZONE_ENTRIES, ...ACTION_ENTRIES].filter((entry) => {
  if (entry.kind !== 'action' || !entry.actionId) return true;
  if (!EDITION.hasStudyFeatures && STUDY_ONLY_ACTIONS.has(entry.actionId)) return false;
  if (!EDITION.hasAdminFeatures && entry.actionId === 'route_admin') return false;
  return true;
});

const QUICK_HINTS = EDITION.hasStudyFeatures
  ? (['3D', '鱼', '花', '厨房', '番茄', '刷题', '地牢', '躺平', '扭蛋', '大三'] as const)
  : (['地牢', '温泉', '夜市', '3D', '鱼', '花', '厨房', '躺平', '扭蛋', '拍立得'] as const);

/**
 * Lightweight fuzzy subsequence scorer for instant Chinese & English lookup.
 * Returns 0 when not matched, higher score when matched closer to start / tighter span.
 */
function subsequenceScore(haystack: string, needle: string): number {
  let hi = 0;
  let firstIdx = -1;
  let lastIdx = -1;
  let consecutive = 0;
  let maxConsecutive = 0;

  for (let ni = 0; ni < needle.length; ni++) {
    const ch = needle[ni];
    const found = haystack.indexOf(ch, hi);
    if (found === -1) return 0;
    if (firstIdx === -1) firstIdx = found;
    if (found === hi && ni > 0) {
      consecutive += 1;
      if (consecutive > maxConsecutive) maxConsecutive = consecutive;
    } else {
      consecutive = 0;
    }
    lastIdx = found;
    hi = found + 1;
  }

  const span = Math.max(1, lastIdx - firstIdx + 1);
  const density = needle.length / span;
  return 18 + Math.round(density * 18) + Math.min(10, maxConsecutive * 3);
}

function scoreEntry(entry: CommandEntry, tokens: string[]): number {
  const title = entry.title.toLowerCase();
  const subtitle = entry.subtitle.toLowerCase();
  const keywords = entry.keywords.toLowerCase();
  const category = entry.category.toLowerCase();

  let total = 0;

  for (const token of tokens) {
    let best = 0;

    if (title === token) {
      best = 140;
    } else if (title.startsWith(token)) {
      best = 115;
    } else if (title.includes(token)) {
      best = 95;
    } else if (keywords.includes(token)) {
      // Bonus when token matches a keyword prefix (start of string or after space)
      const kwIdx = keywords.indexOf(token);
      const isWordStart = kwIdx === 0 || keywords[kwIdx - 1] === ' ';
      best = isWordStart ? 82 : 68;
    } else if (subtitle.includes(token)) {
      best = 58;
    } else if (category.includes(token)) {
      best = 48;
    } else {
      const titleFuzzy = subsequenceScore(title, token);
      const kwFuzzy = subsequenceScore(keywords, token);
      best = Math.max(titleFuzzy, kwFuzzy > 0 ? kwFuzzy - 4 : 0);
    }

    if (best <= 0) return 0;
    total += best;
  }

  return total;
}

export function CommandPaletteModal({
  open,
  onClose,
  onJumpZone,
  onExecuteAction,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CommandCategory>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Reset state & autofocus input whenever the palette opens
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCategoryFilter('all');
    setSelectedIndex(0);

    const timer = window.setTimeout(() => {
      setQuery('');
      inputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const filteredEntries = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const base =
      categoryFilter === 'all'
        ? ALL_ENTRIES
        : ALL_ENTRIES.filter((entry) => entry.category === categoryFilter);

    if (!trimmed) {
      return base;
    }

    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const scored: { entry: CommandEntry; score: number; order: number }[] = [];

    for (let i = 0; i < base.length; i++) {
      const entry = base[i];
      const score = scoreEntry(entry, tokens);
      if (score > 0) {
        scored.push({ entry, score, order: i });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.order - b.order);
    return scored.map((item) => item.entry);
  }, [query, categoryFilter]);

  const showGrouped = query.trim() === '' && categoryFilter === 'all';

  const { groupedSections, visualEntries } = useMemo(() => {
    if (!showGrouped) {
      return {
        groupedSections: null,
        visualEntries: filteredEntries,
      };
    }
    const sections: { category: CommandCategory; items: { entry: CommandEntry; flatIndex: number }[] }[] = [];
    const ordered: CommandEntry[] = [];
    let flatIndex = 0;
    for (const cat of CATEGORY_ORDER) {
      const catItems: { entry: CommandEntry; flatIndex: number }[] = [];
      for (const entry of filteredEntries) {
        if (entry.category === cat) {
          catItems.push({ entry, flatIndex });
          ordered.push(entry);
          flatIndex += 1;
        }
      }
      if (catItems.length > 0) {
        sections.push({ category: cat, items: catItems });
      }
    }
    return {
      groupedSections: sections,
      visualEntries: ordered,
    };
  }, [showGrouped, filteredEntries]);

  // Keep itemRefs array trimmed to current visual list length
  itemRefs.current.length = visualEntries.length;

  // Clamp selected index when result list shrinks
  useEffect(() => {
    if (visualEntries.length === 0) {
      setSelectedIndex(0);
    } else if (selectedIndex >= visualEntries.length) {
      setSelectedIndex(0);
    }
  }, [visualEntries.length, selectedIndex]);

  // Keep selected item scrolled into view
  useEffect(() => {
    if (!open) return;
    const node = itemRefs.current[selectedIndex];
    if (node) {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [open, selectedIndex, visualEntries]);

  const executeEntry = useCallback(
    (entry: CommandEntry) => {
      if (entry.kind === 'zone') {
        soundEngine.playDoorOpen();
        onJumpZone(entry.zone);
      } else {
        if (entry.actionId.startsWith('route_')) {
          soundEngine.playDoorOpen();
        } else {
          soundEngine.playClick();
        }
        onExecuteAction(entry.actionId);
      }
      onClose();
    },
    [onJumpZone, onExecuteAction, onClose]
  );

  // Keyboard navigation while modal is open (↑/↓/Enter/Esc; Ctrl+K bubbles cleanly to host toggle)
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onClose();
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        if (visualEntries.length > 0) {
          setSelectedIndex((prev) => (prev + 1) % visualEntries.length);
        }
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        if (visualEntries.length > 0) {
          setSelectedIndex((prev) => (prev - 1 + visualEntries.length) % visualEntries.length);
        }
        return;
      }

      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        const current = visualEntries[selectedIndex];
        if (current) {
          executeEntry(current);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, visualEntries, selectedIndex, executeEntry, onClose]);

  if (!open) return null;

  const renderEntryButton = (entry: CommandEntry, index: number) => {
    const isSelected = index === selectedIndex;
    const catStyle = CATEGORY_STYLE[entry.category];

    return (
      <button
        key={entry.id}
        ref={(el) => {
          itemRefs.current[index] = el;
        }}
        type="button"
        role="option"
        aria-selected={isSelected}
        onMouseEnter={() => setSelectedIndex(index)}
        onClick={() => executeEntry(entry)}
        className={`group flex w-full cursor-pointer items-center gap-3 border-2 px-3 py-2 text-left transition-colors ${
          isSelected
            ? 'border-[var(--px-ink)] bg-[#fae094] text-[#2a170b] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#d49b38,2px_2px_0_0_var(--px-ink)]'
            : 'border-transparent bg-transparent text-[var(--px-fg)] hover:border-[var(--px-card-border)] hover:bg-[var(--px-card-bg)]'
        }`}
      >
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center border-2 ${
            isSelected
              ? 'border-[var(--px-ink)] bg-[#fff6e0]'
              : 'border-[var(--px-card-border)] bg-[var(--px-card-bg)]'
          }`}
        >
          <PixelUiIcon name={resolveCommandIcon(entry)} size={18} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-black text-[var(--px-fg)]">
              {entry.title}
            </span>
            {entry.badge && (
              <span className="px-badge shrink-0 font-mono text-[10px]">
                {entry.badge}
              </span>
            )}
          </div>
          <p
            className={`truncate text-xs font-medium ${
              isSelected ? 'text-[#593318]' : 'text-[var(--px-muted)]'
            }`}
          >
            {entry.subtitle}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`hidden border-2 px-1.5 py-0.5 text-[10px] font-black sm:inline-flex ${catStyle.badge}`}
          >
            {entry.category}
          </span>
          {isSelected && (
            <span className="px-plate text-[10px]">
              <PixelUiIcon name="play" size={10} />
              <span>直达</span>
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <div
      data-px-theme="cabin"
      role="dialog"
      aria-modal="true"
      aria-label="快捷传送"
      onClick={() => {
        soundEngine.playClick();
        onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-3 pt-6 sm:pt-9"
    >
      <div
        data-no-fullscreen="true"
        onClick={(e) => e.stopPropagation()}
        className="px-modal max-h-[min(88dvh,540px)] w-full max-w-xl"
      >
        {/* Pixel RPG Ribbon Header */}
        <div className="px-modal-head px-4 py-2.5">
          <div className="flex items-center gap-2">
            <PixelUiIcon name="compass" size={18} />
            <h2 className="text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              快捷传送与指令台
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-plate text-[11px]">
              {filteredEntries.length} / {ALL_ENTRIES.length}
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="关闭指令栏"
              className="px-close text-sm font-black"
            >
              ×
            </button>
          </div>
        </div>

        {/* Search Input + Category Filter Tabs */}
        <div className="shrink-0 space-y-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-2.5">
          <div className="relative flex items-center">
            <PixelUiIcon
              name="compass"
              size={15}
              className="pointer-events-none absolute left-3"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedIndex(0);
              }}
              placeholder={
                EDITION.hasStudyFeatures
                  ? '搜索地区、玩法、资料… 如 3D / 鱼 / 花 / 厨房 / 番茄 / 刷题 / 地牢 / 扭蛋'
                  : '搜索地区、玩法、设施… 如 地牢 / 温泉 / 夜市 / 3D / 鱼 / 花 / 厨房 / 扭蛋'
              }
              autoComplete="off"
              spellCheck={false}
              className="w-full border-2 border-[var(--px-ink)] bg-[var(--px-card-bg)] py-2 pr-9 pl-9 text-sm font-bold text-[var(--px-fg)] placeholder-[var(--px-muted)]/75 outline-none focus:bg-[#fffdf6]"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSelectedIndex(0);
                  inputRef.current?.focus();
                }}
                aria-label="清空搜索"
                className="px-btn absolute right-1.5 min-h-[22px] px-1.5 py-0 text-xs"
              >
                ×
              </button>
            )}
          </div>

          {/* Category filter tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-active={categoryFilter === 'all' ? 'true' : undefined}
              onClick={() => {
                soundEngine.playClick();
                setCategoryFilter('all');
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
              className="px-tab px-2.5 py-1 text-[11px]"
            >
              <PixelUiIcon name="menu" size={12} />
              <span>全部 ({ALL_ENTRIES.length})</span>
            </button>
            {CATEGORY_ORDER.map((cat) => {
              const active = categoryFilter === cat;
              const style = CATEGORY_STYLE[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  data-active={active ? 'true' : undefined}
                  onClick={() => {
                    soundEngine.playClick();
                    setCategoryFilter(cat);
                    setSelectedIndex(0);
                    inputRef.current?.focus();
                  }}
                  className="px-tab px-2.5 py-1 text-[11px]"
                >
                  <PixelUiIcon name={style.icon} size={12} />
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable command list */}
        <div
          role="listbox"
          aria-label="快捷指令列表"
          className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5 text-[var(--px-fg)]"
        >
          {visualEntries.length === 0 ? (
            <div className="px-card flex flex-col items-center justify-center px-4 py-8 text-center">
              <PixelUiIcon name="compass" size={26} className="mb-2" />
              <div className="text-sm font-black text-[var(--px-fg)]">
                星穹雷达暂未找到「{query}」
              </div>
              <p className="mt-1 text-xs font-semibold text-[var(--px-muted)]">
                试试切换分类或点击下方热门关键词直达：
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {QUICK_HINTS.map((hint) => (
                  <button
                    key={hint}
                    type="button"
                    onClick={() => {
                      setCategoryFilter('all');
                      setQuery(hint);
                      setSelectedIndex(0);
                      inputRef.current?.focus();
                    }}
                    className="px-btn text-xs"
                  >
                    {hint}
                  </button>
                ))}
              </div>
            </div>
          ) : groupedSections ? (
            <div className="space-y-3">
              {groupedSections.map((section) => (
                <div key={section.category}>
                  <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] font-black tracking-wider text-[var(--px-muted)]">
                    <PixelUiIcon
                      name={CATEGORY_STYLE[section.category].icon}
                      size={13}
                    />
                    <span>{section.category}</span>
                    <span className="px-badge font-mono text-[10px]">
                      {section.items.length}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {section.items.map(({ entry, flatIndex }) =>
                      renderEntryButton(entry, flatIndex)
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-1">
              {visualEntries.map((entry, idx) => renderEntryButton(entry, idx))}
            </div>
          )}
        </div>

        {/* Compact keyboard hint footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-2 text-[11px] font-bold text-[var(--px-fg)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <kbd className="px-badge font-mono text-[10px]">↑↓</kbd>
            <span>选择</span>
            <span className="text-[var(--px-muted)]">·</span>
            <kbd className="px-badge font-mono text-[10px]">Enter</kbd>
            <span>直达</span>
            <span className="text-[var(--px-muted)]">·</span>
            <kbd className="px-badge font-mono text-[10px]">Esc</kbd>
            <span>关闭</span>
            <span className="text-[var(--px-muted)]">·</span>
            <kbd className="px-badge font-mono text-[10px]">Ctrl+K</kbd>
            <span>随时唤起</span>
          </div>
          <span className="px-plate font-mono text-[10px]">
            {filteredEntries.length} / {ALL_ENTRIES.length} 项
          </span>
        </div>
      </div>
    </div>
  );
}
