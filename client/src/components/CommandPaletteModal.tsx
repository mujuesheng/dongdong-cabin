import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WORLD_ZONES, type WorldZone } from '../lib/world';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
import { TOWN_ACHIEVEMENTS } from '../lib/townAchievements';
import {
  MAIN_STORY_CHANGED_EVENT,
  getWorldZoneLockInfo,
  loadMainStoryState,
} from '../lib/mainStoryScript';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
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
  | 'kitchen'
  | 'musicbox'
  | 'jukebox'
  | 'guestbook'
  | 'guide'
  | 'photo'
  | 'mural'
  | 'backup'
  | 'settings'
  | 'pause'
  | 'keybinds'
  | 'dailynews'
  | 'pomodoro'
  | 'csquiz'
  | 'gaokao'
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
  onJumpZone: (zone: WorldZone) => boolean | void;
  onExecuteAction: (actionId: CommandActionId) => boolean | void;
  onReturnToTitle?: () => void;
}

type CommandCategory = '地区传送' | '特色玩法' | '学习与资料' | '系统工具';

interface BaseCommandEntry {
  id: string;
  title: string;
  subtitle: string;
  category: CommandCategory;
  keywords: string;
  primaryAliases?: readonly string[];
  badge?: string;
}

type CommandEntry =
  | (BaseCommandEntry & { kind: 'zone'; zone: WorldZone })
  | (BaseCommandEntry & { kind: 'action'; actionId: CommandActionId })
  | (BaseCommandEntry & { kind: 'return_title' });

const RETURN_TO_TITLE_ENTRY: CommandEntry = {
  id: 'action:return_title',
  kind: 'return_title',
  title: '返回标题界面',
  subtitle: '保存当前进度并返回小镇主标题封面（可切换存档槽位或重新开始）',
  category: '系统工具',
  badge: '主标题',
  primaryAliases: ['标题', '主标题', '标题界面', '返回标题', 'title', 'home'],
  keywords: 'title screen main menu return back exit biaoti zhucaidan fanhuibiaoti 返回 标题 标题界面 主菜单 封面 存档 退出',
};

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
    keywords: 'pond fish fishing bottle diaoyu yutang rongxi chuidiao piaoliuping tujian 鱼 钓鱼 垂钓 鱼塘 漂流瓶 图鉴 绒谷 栈桥 水边 户外',
  },
  farm: {
    badge: '户外',
    keywords: 'farm crop vegetable chicken windmill nongchang zhongcai zhongtian fengche zuowu jiaoshui 农场 种菜 浇水 作物 蔬菜 风车 小鸡 田园 种植 园艺 植物 户外',
  },
  yard: {
    badge: '户外',
    keywords: 'yard cabin home house mailbox tingyuan yuanzi xiaowu huijia zhengmen xinxiang 小屋 庭院 院子 正门 信箱 回家 主页 户外',
  },
  station: {
    badge: '户外',
    keywords: 'station railway vending soda chezhan huochezhan zhantai senlinzhan 车站 森林 站台 贩卖机 汽水 户外',
  },
  hotspring: {
    badge: '户外',
    keywords: 'hotspring onsen sakura stargaze tea matcha lantern wenquan yinghua guanxing chating mocha shideng paotang tangquan 温泉 泡汤 汤泉 樱花 泡澡 竹林 观星台 樱花茶亭 抹茶 石灯 户外',
  },
  market: {
    badge: '户外',
    keywords: 'market night gacha ramen milktea arcade tavern magic shop yeshi niudan niudanji lamian naicha jishi furui jiuguan mofapu 夜市 福瑞 扭蛋 扭蛋机 手办 街机 拉面 奶茶 集市 酒馆 魔法铺 户外',
  },
  zoo_plaza: {
    badge: '户外',
    keywords: 'zoo 404 gate plaza lion whale dongwuyuan guangchang 动物园 正门 广场 石狮 蓝鲸 怪谈 户外',
  },
  living: {
    badge: '室内',
    keywords: 'living room indoor cabin fireplace sofa keting shinei yilou shujia bilu zhuangxiu chufang 客厅 一楼 室内 家具 书架 壁炉 宝箱 装修 厨房',
  },
  loft: {
    badge: '室内',
    keywords: EDITION.hasStudyFeatures
      ? 'loft upstairs console telescope arcade gelou erlou youxiji wangyuanjing dianchangji 阁楼 二楼 室内 游戏机 名片墙 望远镜 观星 街机 点唱机'
      : 'loft upstairs telescope arcade jukebox gelou erlou wangyuanjing dianchangji 阁楼 二楼 室内 望远镜 观星 街机 点唱机',
  },
  sunroom: {
    badge: '室内',
    keywords: 'sunroom observatory gallery telescope trophy specimen tea zhanguan guanxing xingqiong biaoben chazuo dangan 观星 展馆 星穹 望远镜 展览 标本 奖杯 档案 茶座 下午茶 室内',
  },
  arcade: {
    badge: '室内',
    keywords: EDITION.hasStudyFeatures
      ? 'arcade hall cabinet pinball racer gaokao leetcode demidovich youyiting jiejiting dianwancheng dianwan saiche danzhu jimidoweiqi likou 游艺厅 街机厅 像素游艺厅 电玩城 赛车 弹珠 牌桌 桌游 高考 吉米多维奇 力扣 室内'
      : 'arcade hall cabinet pinball racer youyiting jiejiting dianwancheng dianwan saiche danzhu 游艺厅 街机厅 像素游艺厅 电玩城 赛车 弹珠 牌桌 桌游 室内',
  },
  seaside: {
    badge: '海滨',
    keywords: 'seaside beach lighthouse pier fishing shell crab haibin dengta ganhai chaoxi beike diaoyu shatan 海滨 灯塔 潮汐 赶海 贝壳 深海 垂钓 钓鱼 海獭 专列 户外',
  },
  train: {
    badge: '怪谈',
    keywords: 'train k404 anomaly rule horror midnight guaitan lieche wuye guize chexiang 火车 列车 怪谈 规则 午夜 车厢 副本 理智 车站',
  },
  dungeon: {
    badge: '地下',
    keywords: 'dungeon roguelike boss hollow adventure parkour training bossrush relic dilao maoxian dixiacheng shuaguai zhongshen wujinta paoku bachang chelunzhan yiwu 地牢 肉鸽 冒险 刷怪 召唤 绒锋试炼 跑酷 靶场 车轮战 遗物 boss 众神殿堂 神居 无尽塔 职业 地下城 战斗',
  },
  dorm: {
    badge: '地下',
    keywords: 'dorm lyingflat tower defense ghost tangping menggui sushe tafang liemengzhe lingye qinshi fangxian 躺平 躺平发育 猛鬼宿舍 宿舍 寝室 灵夜 防线 塔防 猎梦者 炮台 生存 地下',
  },
  school: {
    badge: '副本',
    keywords: 'school gaokao academy suqing xueyuan xuexiao gaosan chongqigaosan 绒谷第一学园 学园 学校 重启高三 高考 副本 剧情 穿书 苏晴 剧场 枫影',
  },
  zhaosheng: {
    badge: '副本',
    keywords: 'zhaosheng tower ceo qianjin zhenjiaqianjin shenzhaoning dalou 昭盛 昭盛集团 集团大楼 真假千金 沈昭宁 金融港 副本 剧情 穿书 豪门',
  },
  fortress: {
    badge: '副本',
    keywords: 'fortress moshi zombie moshichongsheng baolei sangshi laozhai wuling 雾岭 老宅 堡垒 末世 末世重生 林越 爷爷 囤货 丧尸 副本 剧情',
  },
  barn: {
    badge: '建筑',
    keywords: 'barn farm cow sheep milk hay gucang honggucang nainiu jinai 谷仓 红谷仓 农场 奶牛 奶糖 挤奶 干草垛 室内',
  },
  windmill: {
    badge: '建筑',
    keywords: 'windmill farm gear flour mill fengcheta fengche shimo 风车塔 风车 农场 齿轮 石磨 面粉 风伯 室内',
  },
  school_interior: {
    badge: '建筑',
    keywords: 'school classroom desk chalk jiaoshi jiaoxuelou heiban 教学楼 教室 学园 黑板 课桌 周明 米粒 室内',
  },
  zhaosheng_interior: {
    badge: '建筑',
    keywords: 'zhaosheng lobby tower sofa espresso datang jinghui kafei 晶辉大堂 昭盛 大楼 大堂 沙发 咖啡 林汐 陈锐 室内',
  },
  seaside_cafe: {
    badge: '建筑',
    keywords: 'seaside cafe coffee latte vinyl kafeiguan haitaxiaoguan natie 海獭小馆 咖啡馆 拿铁 黑胶 珠珠 海滨 室内',
  },
  lighthouse_interior: {
    badge: '建筑',
    keywords: 'lighthouse tower telescope gudengta dengta shouyeting 白帆 古灯塔 灯塔 望远镜 航海志 海滨 室内',
  },
  lighthouse_mystery: {
    badge: '推理',
    keywords: 'lighthouse mystery foghorn wuhaidengta tuili shouyeren 雾海灯塔 守夜人回声 剧情副本 推理 探索',
  },
  aurora: {
    badge: '雪镇',
    keywords: 'aurora pine snow cocoa lake bell jiguang xuezhen xuesongzhen rekeke 极光雪松镇 极光 雪镇 热可可 冰湖 钟楼 霜糖 冰岩 圆滚滚',
  },
  snowstorm_manor: {
    badge: '推理',
    keywords: 'snowstorm manor mystery blizzard baofengxue shanzhuang mishi tuili 暴风雪山庄 雪松古堡 密室 推理 剧情副本 灰爵 墨绯',
  },
  maple_town: {
    badge: '秋镇',
    keywords: 'maple autumn shrine torii lantern taiyaki chifeng guzhen hongye niaoju tiandeng 赤枫古镇 红枫 鸟居 锦鲤桥 天灯 鲷鱼烧 绯樱 团子丸 油纸君',
  },
  maple_parade: {
    badge: '怪谈',
    keywords: 'maple parade lantern yokai rules baigui baiguiyexing hongdenglong guaitan 赤枫百鬼夜行 红灯笼守则 规则怪谈 剧情副本 白璃 绯樱',
  },
  midnight_zoo: {
    badge: '怪谈',
    keywords: 'zoo rules 404 whale lion aquarium wuyedongwuyuan dongwuyuan guaitan 午夜动物园 404动物园 动物园规则怪谈 鲸鱼水族馆 剧情副本',
  },
  coral_island: {
    badge: '群岛',
    keywords: 'coral island tropical pearl coconut dolphin shanhu zhenzhudao haidao yezizhi 珊瑚珍珠岛 珊瑚群岛 热带 海岛 椰汁 珍珠 彩羽 青壳 泡泡',
  },
  ghost_ship: {
    badge: '航海',
    keywords: 'ghost ship pirate compass orca youlingchuan hanghai luopan 星潮幽灵船 幽灵船 珍珠罗盘 航海 副本 剧情 墨潮',
  },
  fortress_interior: {
    badge: '建筑',
    keywords: 'fortress bunker safe house radar stove anquanwu dixia 安全屋 堡垒 地下 雷达 铁炉 铁盾 室内',
  },
  ramen_interior: {
    badge: '建筑',
    keywords: 'ramen boba noodle izakaya panda chef lamianguan lanxiongmao naicha 拉面馆 蓝熊猫拉面馆 蓝熊猫 奶茶 豚骨 波霸 阿焰 夜市 室内',
  },
  magic_shop_interior: {
    badge: '魔法铺',
    keywords: 'magic shop bard heal wolf wizard rf cui mingzhe mofashangdian mofapu cuimingzhe zhiliao 魔法商店 魔法杂货铺 星弦 吟游诗人 治疗 唱歌 崔铭哲 蓝白狼 夜市 室内',
  },
  tavern_interior: {
    badge: '酒馆',
    keywords: 'tavern bar pub drink bounty board lingxun 0x dragon wind gacha niudan niudanji jiuguan fengyujiuguan weituoban xuanshang 风语酒馆 酒馆 喝酒 委托板 悬赏 凌巽 凌小龙 风系龙 扭蛋 扭蛋机 夜市 室内',
  },
  cloud_observatory: {
    badge: '星象副本',
    keywords: 'cloud observatory clock steam star dial prism yunzong tianwenguan xingxiang fuben 停摆的云钟天文馆 云钟 天文馆 蒸汽 齿轮 星象 昼夜拨盘 新副本 推理',
  },
  amber_museum: {
    badge: '怪谈副本',
    keywords: 'amber museum vault zero fossil crystal uv flashlight rules hupo bowuguan guaitan 第0号展厅 琥珀回声 化石 博物馆 晶窟 手电筒 紫晶 规则怪谈 新副本 推理',
  },
  midnight_cinema: {
    badge: '影院副本',
    keywords: 'midnight cinema film reel seat 13 filter arcade storybook wuyedianying dianyingyuan jiaopian 午夜加映 胶片第13排 电影院 黑白默片 街机 绘本 三滤镜 新副本 推理',
  },
  honey_mill: {
    badge: '治愈推理',
    keywords: 'honey mill windmill valley cozy court objection brew fengche mifanggu mijiao 百年蜜酵失窃案 风车蜜坊谷 蜜罐币 治愈 异议 法庭 轻推理 新副本',
  },
};

const ZONE_PRIMARY_ALIASES: Partial<Record<WorldZone, readonly string[]>> = {
  arcade: ['游艺厅', '像素游艺厅', '街机厅', '电玩城', 'youyiting', 'jiejiting'],
  dorm: ['猛鬼', '猛鬼宿舍', '躺平', '躺平发育', '灵夜', '寝室', '防线', 'menggui', 'tangping'],
  hotspring: ['温泉', '泡汤', '汤泉', 'wenquan', 'paotang', 'tangquan'],
  magic_shop_interior: ['魔法铺', '魔法商店', '星弦魔法铺', 'mofapu'],
  tavern_interior: ['酒馆', '风语酒馆', '扭蛋', '扭蛋机', 'gacha', 'jiuguan', 'niudan', 'niudanji'],
  train: ['k404', '404', 'train', '列车', '火车', '午夜列车', '怪谈列车', 'k404列车', 'lieche', 'huoche'],
  cloud_observatory: ['天文馆', '云钟', '云钟天文馆', 'tianwenguan', 'yunzhong'],
  amber_museum: ['博物馆', '琥珀', '第0号展厅', '琥珀回声', 'hupo', 'bowuguan'],
  midnight_cinema: ['影院', '电影院', '胶片', '第13排', '午夜加映', 'dianyingyuan', 'jiaopian'],
  honey_mill: ['风车', '蜜坊', '蜜坊谷', '百年蜜酵', '风车蜜坊谷', 'mifanggu'],
};

const ZONE_ENTRIES: CommandEntry[] = WORLD_ZONES.map((z) => {
  const subtitle =
    z.id === 'yard'
      ? EDITION.isPureGame
        ? '温暖小木屋正门与信箱'
        : '东东的小木屋正门与信箱'
      : z.id === 'loft'
        ? EDITION.hasStudyFeatures
          ? '游戏机名片墙、像素街机、观星望远镜'
          : '复古像素街机、点唱机与观星望远镜'
        : z.id === 'station'
          ? '森林木屋站台、猫头鹰售票窗与观光专列发车站'
          : z.desc;
  return {
    id: `zone:${z.id}`,
    kind: 'zone',
    zone: z.id,
    title: z.name,
    subtitle,
    category: '地区传送',
    badge: ZONE_EXTRA_KEYWORDS[z.id].badge,
    keywords: `${z.id} ${z.name} ${subtitle} ${z.group} ${ZONE_EXTRA_KEYWORDS[z.id].keywords}`,
    ...(ZONE_PRIMARY_ALIASES[z.id] ? { primaryAliases: ZONE_PRIMARY_ALIASES[z.id] } : {}),
  };
});

function resolveCommandIcon(entry: CommandEntry): PixelUiIconName {
  if (entry.kind === 'return_title') {
    return 'door';
  }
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
      case 'sunroom':
      case 'cloud_observatory': return 'star';
      case 'amber_museum': return 'warning';
      case 'midnight_cinema': return 'sparkle';
      case 'honey_mill': return 'honey';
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
    case 'settings': return 'settings';
    case 'pause': return 'settings';
    case 'keybinds': return 'keyboard';
    case 'pomodoro': return 'clock';
    case 'csquiz': return 'book';
    case 'gaokao': return 'books';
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
  // 特色玩法 (14)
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
    primaryAliases: ['日报', '新闻', '头条', '鱼汛', 'ribao', 'xinwen', 'toutiao', 'yuxun'],
    keywords: 'daily news newspaper gazette headline fishing forecast zaobao ribao baozhi jinri daka xinwen toutiao yuxun 日报 早报 报纸 新闻 头条 鱼汛 今日 推荐 打卡 精选 资讯',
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
    primaryAliases: [
      '街机',
      '电玩',
      '电玩厅',
      '街机厅',
      '游艺厅',
      '小游戏',
      'arcade',
      'jieji',
      'dianwan',
      'dianwanting',
    ],
    keywords: EDITION.hasStudyFeatures
      ? 'arcade game hub cipher vault pinball bubble blackjack gaokao csquiz demidovich leetcode100 racer monopoly landlord tetris snake breakout 2048 minesweeper gomoku mahjong archery rhythm invaders pacman 3d runner youyiting dianwan dianwanting jieji xiaoyouxi jimidoweiqi likou 电玩 电玩厅 游艺厅 街机 小游戏 密室 机关 解谜 激光 弹珠 弹珠台 泡泡龙 21点 刷题 高考 吉米多维奇 力扣 赛车 大富翁 斗地主 骗子酒馆 麻将 俄罗斯方块 贪吃蛇 打砖块 扫雷 五子棋 射箭 音游 吃豆人 打地鼠 3D 跑酷 记忆翻牌'
      : 'arcade game hub cipher vault pinball bubble blackjack racer monopoly landlord tetris snake breakout 2048 minesweeper gomoku mahjong archery rhythm invaders pacman 3d runner youyiting dianwan dianwanting jieji xiaoyouxi 电玩 电玩厅 游艺厅 街机 小游戏 密室 机关 解谜 激光 弹珠 弹珠台 泡泡龙 21点 赛车 大富翁 斗地主 骗子酒馆 麻将 俄罗斯方块 贪吃蛇 打砖块 扫雷 五子棋 射箭 音游 吃豆人 打地鼠 3D 跑酷 记忆翻牌',
  },
  {
    id: 'action:3dview',
    kind: 'action',
    actionId: '3dview',
    title: '3D 手办与扭蛋展柜',
    subtitle: '360° 立体检视像素角色与 16 款限定收藏扭蛋手办',
    category: '特色玩法',
    badge: '3D',
    keywords: '3d 3dview viewer gacha figurine avatar shouban niudan zhangui moxing shoucang tujian 3D 展柜 手办 扭蛋 扭蛋机 模型 收藏 图鉴 检视 人物 角色',
  },
  {
    id: 'action:aquarium',
    kind: 'action',
    actionId: 'aquarium',
    title: '活体像素水族箱',
    subtitle: '观赏绒溪鱼塘钓获的珍稀鱼群、投喂互动与水草造景',
    category: '特色玩法',
    keywords: 'aquarium fish tank feed shuizuxiang shuizuguan tujian yugang yangyu diaoyu guanshangyu 鱼 鱼缸 水族箱 水族馆 图鉴 养鱼 钓鱼 观赏鱼 鱼群 投喂 海洋',
  },
  {
    id: 'action:kitchen',
    kind: 'action',
    actionId: 'kitchen',
    title: '像素料理厨房',
    subtitle: '用农场作物与渔获烹饪 12 道绒谷美味像素料理',
    category: '特色玩法',
    primaryAliases: ['厨房', '料理', '做菜', '下厨', '食谱', '做饭', 'chufang', 'zuocai', 'xiachu', 'shipu'],
    keywords: 'kitchen cook food recipe dish bento chufang liaoli zuofan zuocai xiachu pengren meishi caipu shipu biandang 厨房 料理 做饭 做菜 下厨 烹饪 美食 菜谱 食谱 便当 铜锅 灶台 食材 餐厅 食物',
  },
  {
    id: 'action:pet',
    kind: 'action',
    actionId: 'pet',
    title: '电子宠物小屋',
    subtitle: '抚摸喂食互动、提升亲密度并照料随行像素萌宠',
    category: '特色玩法',
    keywords: 'pet cat dog fox care interact chongwu mengchong yangchong lumao weishi 宠物 萌宠 养宠 喂食 撸猫 小狗 狐狸 亲密度 互动',
  },
  {
    id: 'action:musicbox',
    kind: 'action',
    actionId: 'musicbox',
    title: '像素八音盒作曲台',
    subtitle: '8×16 音格自由编曲，实时合成清脆 8-bit 芯片旋律',
    category: '特色玩法',
    keywords: 'musicbox synth compose 8bit piano melody bayinhe yinyuehe bianqu zuoqu gangqin 八音盒 音乐盒 编曲 作曲 钢琴 音符 旋律 合成器',
  },
  {
    id: 'action:jukebox',
    kind: 'action',
    actionId: 'jukebox',
    title: '小镇立体点唱机',
    subtitle: '自由切换全镇场景专属 BGM 曲目与独立音量混音',
    category: '特色玩法',
    primaryAliases: ['点唱机', '黑胶', '电台', '唱片', '环境音', '雨声', '白噪音', 'jukebox', 'heijiao', 'diantai', 'yusheng'],
    keywords: 'jukebox bgm radio vinyl record ambient rain audio music sound dianchangji heijiao diantai changpian huanjingyin yusheng yinyue gequ yinliang yinxiao baizaoyin 点唱机 黑胶 电台 唱片 环境音 雨声 音乐 歌曲 歌单 播放 背景音乐 音量 音效 白噪音 音响',
  },
  {
    id: 'action:fortune',
    kind: 'action',
    actionId: 'fortune',
    title: '每日神社抽签',
    subtitle: '每日一签测吉凶运势，领取幸运蜜罐币与今日运程签文',
    category: '特色玩法',
    primaryAliases: ['抽签', '签筒', '大转盘', '抽奖', '上上签', 'fortune', 'chouqian', 'dazhuanpan', 'choujiang'],
    keywords: 'fortune draw luck daily shrine wheel jackpot qiantong chouqian yunshi shenshe zhuanpan dazhuanpan choujiang shangshangqian xingyun qifu yushenqian qiandao 签筒 抽签 御神签 签到 祝福 运势 神社 每日 签文 祈福 幸运 占卜 吉凶 转盘 大转盘 抽奖 上上签',
  },
  {
    id: 'action:quests',
    kind: 'action',
    actionId: 'quests',
    title: '小镇每日委托',
    subtitle: '完成探索、垂钓与小游戏日常任务，领取丰厚蜜罐币奖励',
    category: '特色玩法',
    keywords: 'quests daily tasks mission reward weituo renwu meirirenwu richang xuanshang miguanbi 委托 任务 每日任务 日常 悬赏 蜜罐币 金币 打卡 目标',
  },
  {
    id: 'action:treasure',
    kind: 'action',
    actionId: 'treasure',
    title: '星穹寻宝奇遇',
    subtitle: '集齐散落全镇的星穹线索，解锁隐藏星辰宝藏奖励',
    category: '特色玩法',
    keywords: 'treasure hunt secret clue chest xunbao baozang baoxiang cangbaotu xiansuo xingqiong 寻宝 宝藏 宝箱 藏宝图 密卷 线索 彩蛋 隐藏 星穹',
  },
  {
    id: 'action:trophy',
    kind: 'action',
    actionId: 'trophy',
    title: '小镇成就荣誉殿堂',
    subtitle: `查看 ${TOWN_ACHIEVEMENTS.length} 项全球成就（探索、垂钓、地牢、羁绊与 ${EDITION.hasStudyFeatures ? 29 : 25} 款街机）并一键领奖`,
    category: '特色玩法',
    badge: `${TOWN_ACHIEVEMENTS.length} 项`,
    keywords: `trophy achievement badge hall reward ${TOWN_ACHIEVEMENTS.length} chengjiu jiangbei rongyu xunzhang diantang tujian 成就 奖杯 荣誉 勋章 殿堂 图鉴 解锁 奖励 收集`,
  },
  {
    id: 'action:passport',
    kind: 'action',
    actionId: 'passport',
    title: EDITION.isPureGame ? '福瑞小镇居民护照' : '东东小镇居民护照',
    subtitle: '佩戴专属居民称号、收藏区域印章与冒险履历档案卡',
    category: '特色玩法',
    primaryAliases: ['护照', '手账', '好感', '送礼', '六维', '羁绊', 'passport', 'huzhao', 'haogan', 'songli', 'liuwei'],
    keywords: 'passport profile title stamp card affinity gift radar huzhao jumin chenghao shouzhang dangan yinzhang qinyou jiban haogan songli liuwei fanrong zhuxian xinwu jianshe 护照 手账 居民 称号 印章 亲友 羁绊 好感 送礼 六维 信物 繁荣 建设 主线 名片 档案 履历 身份',
  },
  {
    id: 'action:guestbook',
    kind: 'action',
    actionId: 'guestbook',
    title: '像素涂鸦留言板',
    subtitle: '写下访客祝福、盖下像素印章并浏览小镇留言墙',
    category: '特色玩法',
    keywords: 'guestbook message comment wall sign liuyan liuyanban liuyanqiang mingxinpian zhufu 留言 留言板 明信片 祝福 签名 涂鸦 访客 留言墙',
  },

  // 学习与资料 (7)
  {
    id: 'action:gaokao',
    kind: 'action',
    actionId: 'gaokao',
    title: '高考六科 · 零基础刷题学院',
    subtitle: '数·物·化·生·英·语 6 科 85 讲速查卡 + 613 道母题精析（一数 / 黄夫人 / 一化 / 一生范式）',
    category: '学习与资料',
    badge: '6科·613题',
    primaryAliases: ['高考', '高考六科', '刷题', '题库', '一数', 'gaokao', 'yishu', 'shuati'],
    keywords:
      'gaokao highschool study quiz exam math physics chemistry biology english chinese yishu huangfuren yihua yisheng demidovich leetcode jimidoweiqi likou shuati tiku 高考 六科 刷题 题库 一数 黄夫人 一化 一生 数学 物理 化学 生物 英语 语文 母题 速查卡 吉米多维奇 力扣',
  },
  {
    id: 'action:csquiz',
    kind: 'action',
    actionId: 'csquiz',
    title: 'CS 计科期末 / 408 百题刷题挑战',
    subtitle: '100 道计科期末真题 · 10 大科目（OS/计网/计组/数据结构/C++/数字逻辑/离散/高数/线代/概率）',
    category: '学习与资料',
    badge: '100题·10科',
    keywords:
      'csquiz quiz cs 408 exam study algorithm os network shuati jike tiku qimo kaoyan suanfa 100题 C++ 数字逻辑 离散数学 高数 线代 概率 10大科目 刷题 题库 计算机 考研 期末 大三 大二 大一 算法 数据结构 操作系统 计网 计组 选择题 测验 复习',
  },
  {
    id: 'action:pomodoro',
    kind: 'action',
    actionId: 'pomodoro',
    title: '星穹番茄专注钟',
    subtitle: '25/5 番茄学习计时器，搭配氛围白噪音开启高效自习',
    category: '学习与资料',
    badge: '专注',
    keywords: 'pomodoro timer focus study clock fanqie fanqiezhong zhuanzhu zixi jishi 自习 番茄 番茄钟 专注 计时 学习 倒计时 效率 大三',
  },
  {
    id: 'action:route_resources',
    kind: 'action',
    actionId: 'route_resources',
    title: '书架资料库',
    subtitle: '前往 /resources · 公开课程资料与 PDF 下载，涵盖大一至大三',
    category: '学习与资料',
    badge: '/resources',
    keywords: 'route resources files pdf docs download course ziliao ziliaoku shujia kejian xiazai 分类 资料 资料库 书架 课件 下载 大三 大二 大一 复习 文档 学习 网盘',
  },
  {
    id: 'action:route_notes',
    kind: 'action',
    actionId: 'route_notes',
    title: '个人学习笔记',
    subtitle: '前往 /notes · 学习笔记 · Markdown 深度阅读器、知识整理与全文搜索',
    category: '学习与资料',
    badge: '/notes',
    keywords: 'route notes markdown blog article wiki reader biji boke wenzhang yuedu 阅读器 笔记 博客 文章 记录 总结 大三 大二 大一 知识点 学习 文档',
  },
  {
    id: 'action:route_games',
    kind: 'action',
    actionId: 'route_games',
    title: '游戏机档案馆',
    subtitle: '前往 /games · 个人游玩清单、通关游戏名片墙与评分记录',
    category: '学习与资料',
    badge: '/games',
    keywords: 'route games library collection switch steam ps5 youxiji youxidangan shoucang mingpianqiang 游戏 游戏机 档案 收藏 评测 通关 名片墙 清单',
  },
  {
    id: 'action:route_admin',
    kind: 'action',
    actionId: 'route_admin',
    title: '站点管理后台',
    subtitle: '前往 /admin · 站长登录、笔记资料发布与站点全局设置',
    category: '学习与资料',
    badge: '/admin',
    keywords: 'route admin dashboard manage login settings houtai guanli shezhi denglu 后台 管理 登录 设置 配置 上传 站长',
  },

  // 系统工具 (5)
  {
    id: 'action:map',
    kind: 'action',
    actionId: 'map',
    title: '星穹全镇交互地图',
    subtitle: `俯瞰全镇 ${WORLD_ZONES.length} 处户外 / 室内 / 副本区域分布并一键瞬移`,
    category: '系统工具',
    keywords: 'map world teleport navigation ditu shijieditu chuansong daohang quanjing 地图 全景 传送 导航 世界地图 位置 区域',
  },
  {
    id: 'action:studio',
    kind: 'action',
    actionId: 'studio',
    title: '魔法穿衣镜 · 角色与萌宠工坊',
    subtitle: '自由定制角色与伙伴宠物，支持 256×256 像素头像导出 PNG 与随机盲盒造型',
    category: '系统工具',
    primaryAliases: ['穿衣镜', 'chuanyijing', '试衣间', '衣柜', '宠物工坊', '换装'],
    keywords: 'studio character avatar dressup skin chuanyijing shiyijian yigui chongwugongfang huanzhuang touxiang gongfang manghe juese chuanda 穿衣镜 试衣间 衣柜 宠物工坊 头像 导出 PNG 盲盒 256 换装 角色 外观 衣服 造型 工坊 皮肤 穿搭',
  },
  {
    id: 'action:decorator',
    kind: 'action',
    actionId: 'decorator',
    title: '百变小屋装修工坊',
    subtitle: '原木 / 糖果 / 宇宙 / 魔法 / 樱花 / 赛博 6 套主题家具随心混搭',
    category: '系统工具',
    keywords: 'decorator furniture theme room design zhuanghuang zhuangxiu zhuangshi jiaju zhuti buzhi 装潢 装修 装饰 家具 主题 室内 布置 赛博 樱花 糖果 魔法 宇宙 原木',
  },
  {
    id: 'action:photo',
    kind: 'action',
    actionId: 'photo',
    title: '像素拍立得相馆',
    subtitle: '定格小镇此刻风景，套用复古拍立得相框与四季气候联动印章保存留念',
    category: '系统工具',
    primaryAliases: [
      '拍照',
      '拍立得',
      '相馆',
      '摄影',
      '摄影棚',
      '照相',
      '照相馆',
      '相册',
      '合影',
      '摆拍',
      '暗房',
      'photo',
      'camera',
      'sheying',
      'sheyingpeng',
      'zhaoxiang',
      'zhaoxiangguan',
      'xiangce',
      'heying',
      'baipai',
      'anfang',
    ],
    keywords: 'photo camera polaroid screenshot picture studio album darkroom pose season paizhao pailide xiangguan xiangji jietu zhaopian sheying sheyingpeng zhaoxiang zhaoxiangguan xiangce heying baipai anfang 拍照 拍立得 相馆 摄影 摄影棚 照相 照相馆 相册 合影 摆拍 暗房 截图 相机 相框 照片 留念 四季 印章',
  },
  {
    id: 'action:settings',
    kind: 'action',
    actionId: 'settings',
    title: '系统设置',
    subtitle: '调节 BGM / 音效音量、实时天色、画面显示与帧率偏好设置（快捷键 F1 / F2）',
    category: '系统工具',
    badge: 'F1/F2',
    primaryAliases: ['系统设置', '设置', '游戏设置', '偏好设置', 'settings', 'shezhi', 'xitongshezhi'],
    keywords: 'settings config options preferences volume audio display fps xitongshezhi shezhi youxishezhi yinliang xianshi 设置 系统设置 游戏设置 音量 显示 帧率 偏好 配置 选项',
  },
  {
    id: 'action:pause',
    kind: 'action',
    actionId: 'pause',
    title: '游戏暂停菜单',
    subtitle: '打开游戏暂停菜单，随时继续冒险、管理存档、调节设置或返回标题（快捷键 Esc）',
    category: '系统工具',
    badge: 'Esc',
    primaryAliases: ['暂停', '暂停菜单', '游戏暂停', '游戏暂停菜单', 'pause', 'zanting', 'esc'],
    keywords: 'pause menu esc game resume save settings title zanting zantingcaidan youxizanting 暂停 暂停菜单 游戏暂停 游戏暂停菜单 继续 菜单 存档 设置 标题',
  },
  {
    id: 'action:keybinds',
    kind: 'action',
    actionId: 'keybinds',
    title: '键位设置',
    subtitle: '自定义地牢动作键位与一键切换 WASD / 方向键 / 右键冲刺预设方案',
    category: '系统工具',
    badge: '改键',
    primaryAliases: ['键位设置', '键位', '改键', '按键设置', '键位绑定', 'keybinds', 'jianwei', 'gaijian'],
    keywords: 'keybinds keybind controls hotkeys remap keyboard mouse jianwei jianweishezhi gaijian anjian kuaijiejian 键位 键位设置 键位绑定 改键 按键 快捷键 操作 预设 冲刺',
  },
  {
    id: 'action:backup',
    kind: 'action',
    actionId: 'backup',
    title: `${EDITION.isPureGame ? '全镇' : '全站'}存档备份与迁移舱`,
    subtitle: `一键导出 / 恢复${EDITION.isPureGame ? '全镇' : '全站'}角色、${TOWN_ACHIEVEMENTS.length} 项成就、蜜罐币、挂画与 ${EDITION.hasStudyFeatures ? 29 : 25} 款游戏存档 JSON`,
    category: '系统工具',
    primaryAliases: ['存档', '备份', '云存档', '同步码', '存档槽', 'backup', 'cundang', 'yuncundang', 'tongbuma', 'cundangcao'],
    keywords: 'save backup cloud sync code slot export import json restore cundang beifen yuncundang tongbuma cundangcao daochu daoru qianyi 备份 存档 云存档 同步码 存档槽 导出 导入 恢复 迁移 数据',
  },
  {
    id: 'action:mural',
    kind: 'action',
    actionId: 'mural',
    title: '像素画板与客厅挂画工坊',
    subtitle: '手绘 16×16 像素艺术作品，直接装裱挂到一楼客厅墙上或导出 PNG',
    category: '特色玩法',
    keywords: 'mural paint draw pixel art canvas huashi huaban huihua guahua tuya xiangsuhua 画室 画板 绘画 涂鸦 挂画 像素画 壁画 艺术',
  },
  {
    id: 'action:guide',
    kind: 'action',
    actionId: 'guide',
    title: EDITION.isPureGame ? '福瑞小镇百科指南' : '东东小镇百科指南',
    subtitle: '全镇区域导览、快捷键操作说明与隐藏彩蛋速查手册',
    category: '系统工具',
    keywords: 'guide help manual wiki tutorial shortcut zhinan gonglue baike bangzhu kuaijiejian caozuo 指南 攻略 帮助 百科 教程 说明书 操作 快捷键',
  },
];

const STUDY_ONLY_ACTIONS: ReadonlySet<CommandActionId> = new Set([
  'gaokao',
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

const ALL_ENTRIES_BY_ID: ReadonlyMap<string, CommandEntry> = new Map(
  ALL_ENTRIES.map((entry) => [entry.id, entry])
);

const RECENT_COMMANDS_STORAGE_KEY = 'dongdong_cmd_recent_v1';
const MAX_RECENT_COMMANDS = 4;

function loadRecentCommandIds(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(RECENT_COMMANDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const valid: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && !seen.has(item) && ALL_ENTRIES_BY_ID.has(item)) {
        seen.add(item);
        valid.push(item);
        if (valid.length >= MAX_RECENT_COMMANDS) break;
      }
    }
    return valid;
  } catch {
    return [];
  }
}

function recordRecentCommandId(id: string): string[] {
  const prev = loadRecentCommandIds();
  const next = [id, ...prev.filter((existing) => existing !== id)].slice(0, MAX_RECENT_COMMANDS);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(RECENT_COMMANDS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota or private-browsing errors
  }
  return next;
}

function clearRecentCommandIds(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(RECENT_COMMANDS_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

interface CommandRenderSection {
  key: string;
  label: string;
  icon: PixelUiIconName;
  isRecent?: boolean;
  items: { entry: CommandEntry; flatIndex: number }[];
}

const QUICK_HINTS = EDITION.hasStudyFeatures
  ? (['diaoyu', 'chufang', 'qiantong', 'dilao', '3D', '番茄', '刷题', '躺平', '扭蛋', '大三'] as const)
  : (['diaoyu', 'chufang', 'qiantong', 'dilao', 'youyiting', '温泉', '夜市', '3D', '扭蛋', '拍立得'] as const);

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
  const aliases = entry.primaryAliases?.map((a) => a.toLowerCase()) ?? [];

  let total = 0;

  for (const token of tokens) {
    let best = 0;

    if (title === token) {
      best = 140;
    } else if (aliases.includes(token)) {
      best = 130;
    } else if (title.startsWith(token)) {
      best = 115;
    } else if (aliases.some((alias) => alias.startsWith(token))) {
      best = 110;
    } else if (title.includes(token)) {
      best = 95;
    } else if (keywords.includes(token)) {
      // Bonus when token matches a standalone keyword or keyword prefix
      const kwIdx = keywords.indexOf(token);
      const isWordStart = kwIdx === 0 || keywords[kwIdx - 1] === ' ';
      const endIdx = kwIdx + token.length;
      const isWordEnd = endIdx === keywords.length || keywords[endIdx] === ' ';
      best = isWordStart && isWordEnd ? 88 : isWordStart ? 82 : 68;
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
  onReturnToTitle,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CommandCategory>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentCommandIds());
  const [liveRevision, setLiveRevision] = useState(0);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const categoryTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const backdropDownRef = useRef(false);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const skipRestoreFocusRef = useRef(false);

  const hasReturnToTitle = Boolean(onReturnToTitle);

  const availableEntries = useMemo<CommandEntry[]>(
    () => (hasReturnToTitle ? [...ALL_ENTRIES, RETURN_TO_TITLE_ENTRY] : ALL_ENTRIES),
    [hasReturnToTitle]
  );

  const availableEntriesById = useMemo<ReadonlyMap<string, CommandEntry>>(
    () => new Map(availableEntries.map((entry) => [entry.id, entry])),
    [availableEntries]
  );

  // Refresh story unlock state whenever the palette opens or slot/story changes live
  const storyState = useMemo(() => {
    void open;
    void liveRevision;
    return loadMainStoryState();
  }, [open, liveRevision]);

  useEffect(() => {
    if (!open) return;
    const handleLiveRefresh = () => {
      setLiveRevision((rev) => rev + 1);
      setRecentIds(loadRecentCommandIds());
    };
    const handleSaveSlotChanged = () => {
      backdropDownRef.current = false;
      setQuery('');
      setCategoryFilter('all');
      setSelectedIndex(0);
      handleLiveRefresh();
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener(MAIN_STORY_CHANGED_EVENT, handleLiveRefresh);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener(MAIN_STORY_CHANGED_EVENT, handleLiveRefresh);
    };
  }, [open]);

  // Reset state, capture previous opener focus, refresh recent history & autofocus input whenever the palette opens
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      return;
    }
    backdropDownRef.current = false;

    dialogRef.current?.removeAttribute('data-no-focus-restore');
    const activeEl = document.activeElement;
    prevFocusRef.current =
      activeEl instanceof HTMLElement &&
      activeEl !== document.body &&
      activeEl !== document.documentElement &&
      !dialogRef.current?.contains(activeEl)
        ? activeEl
        : null;
    skipRestoreFocusRef.current = false;

    setQuery('');
    setCategoryFilter('all');
    setSelectedIndex(0);
    setRecentIds(loadRecentCommandIds());

    inputRef.current?.focus({ preventScroll: true });
    const timer = window.setTimeout(() => {
      if (
        inputRef.current &&
        document.activeElement !== inputRef.current &&
        !dialogRef.current?.contains(document.activeElement)
      ) {
        inputRef.current.focus({ preventScroll: true });
      }
    }, 20);
    return () => {
      window.clearTimeout(timer);
      const prev = prevFocusRef.current;
      prevFocusRef.current = null;
      if (!skipRestoreFocusRef.current && prev && prev.isConnected) {
        try {
          prev.focus({ preventScroll: true });
        } catch {
          // ignore focus errors on restricted elements
        }
      }
    };
  }, [open]);

  const filteredEntries = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const base =
      categoryFilter === 'all'
        ? availableEntries
        : availableEntries.filter((entry) => entry.category === categoryFilter);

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
  }, [query, categoryFilter, availableEntries]);

  const isQueryEmpty = query.trim() === '';

  const { groupedSections, visualEntries } = useMemo(() => {
    if (!isQueryEmpty) {
      return {
        groupedSections: null as CommandRenderSection[] | null,
        visualEntries: filteredEntries,
      };
    }

    const recentEntries = recentIds
      .map((id) => availableEntriesById.get(id))
      .filter(
        (entry): entry is CommandEntry =>
          entry !== undefined && (categoryFilter === 'all' || entry.category === categoryFilter)
      );

    const sections: CommandRenderSection[] = [];
    const ordered: CommandEntry[] = [];
    let flatIndex = 0;

    if (recentEntries.length > 0) {
      const recentItems = recentEntries.map((entry) => {
        ordered.push(entry);
        const idx = flatIndex;
        flatIndex += 1;
        return { entry, flatIndex: idx };
      });
      sections.push({
        key: 'recent',
        label: '最近使用',
        icon: 'clock',
        isRecent: true,
        items: recentItems,
      });
    }

    if (categoryFilter === 'all') {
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
          sections.push({
            key: `cat:${cat}`,
            label: cat,
            icon: CATEGORY_STYLE[cat].icon,
            items: catItems,
          });
        }
      }
    } else if (filteredEntries.length > 0) {
      const catItems = filteredEntries.map((entry) => {
        ordered.push(entry);
        const idx = flatIndex;
        flatIndex += 1;
        return { entry, flatIndex: idx };
      });
      sections.push({
        key: `cat:${categoryFilter}`,
        label: categoryFilter,
        icon: CATEGORY_STYLE[categoryFilter].icon,
        items: catItems,
      });
    }

    return {
      groupedSections: sections.length > 0 ? sections : null,
      visualEntries: ordered,
    };
  }, [isQueryEmpty, categoryFilter, filteredEntries, recentIds, availableEntriesById]);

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

  const suppressUnderlyingFocusLeak = useCallback((prev: HTMLElement | null) => {
    if (document.activeElement instanceof HTMLElement) {
      try {
        document.activeElement.blur();
      } catch {
        // ignore
      }
    }
    if (!prev) return;

    const matchesPrev = (target: EventTarget | null) =>
      target instanceof Node && (target === prev || prev.contains(target));

    const blockSyntheticClick = (ev: MouseEvent) => {
      if (ev.detail === 0 && matchesPrev(ev.target)) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
      }
    };

    const blockStrayEnterKey = (ev: KeyboardEvent) => {
      if ((ev.key === 'Enter' || ev.key === ' ') && matchesPrev(ev.target)) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
      }
    };

    window.addEventListener('click', blockSyntheticClick, true);
    window.addEventListener('keydown', blockStrayEnterKey, true);
    window.addEventListener('keypress', blockStrayEnterKey, true);
    window.addEventListener('keyup', blockStrayEnterKey, true);

    const blurIfBounced = () => {
      if (document.activeElement === prev) {
        try {
          prev.blur();
        } catch {
          // ignore
        }
      }
    };
    queueMicrotask(blurIfBounced);
    const rafId = window.requestAnimationFrame(blurIfBounced);

    window.setTimeout(() => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('click', blockSyntheticClick, true);
      window.removeEventListener('keydown', blockStrayEnterKey, true);
      window.removeEventListener('keypress', blockStrayEnterKey, true);
      window.removeEventListener('keyup', blockStrayEnterKey, true);
    }, 180);
  }, []);

  const executeEntry = useCallback(
    (entry: CommandEntry) => {
      // Never restore focus back to an old HUD button right as a new destination/modal is launching
      skipRestoreFocusRef.current = true;
      dialogRef.current?.setAttribute('data-no-focus-restore', 'true');
      const prevOpener = prevFocusRef.current;
      prevFocusRef.current = null;
      suppressUnderlyingFocusLeak(prevOpener);

      if (entry.kind === 'return_title') {
        soundEngine.playClick();
        onClose();
        onReturnToTitle?.();
        return;
      }
      if (entry.kind === 'zone') {
        const lockInfo = getWorldZoneLockInfo(entry.zone, storyState);
        if (!lockInfo.unlocked) {
          soundEngine.playClick();
          onJumpZone(entry.zone);
          onClose();
          return;
        }
        const res = onJumpZone(entry.zone);
        if (res === false) {
          soundEngine.playHurt();
          onClose();
          return;
        }
        setRecentIds(recordRecentCommandId(entry.id));
        soundEngine.playDoorOpen();
      } else {
        const res = onExecuteAction(entry.actionId);
        if (res === false) {
          soundEngine.playHurt();
          onClose();
          return;
        }
        setRecentIds(recordRecentCommandId(entry.id));
        if (entry.actionId.startsWith('route_')) {
          soundEngine.playDoorOpen();
        } else {
          soundEngine.playClick();
        }
      }
      onClose();
    },
    [onJumpZone, onExecuteAction, onReturnToTitle, onClose, storyState, suppressUnderlyingFocusLeak]
  );

  // Keyboard navigation while modal is open (↑/↓/Enter/Esc; Ctrl+K bubbles cleanly to host toggle)
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(dialogRef.current)) return;

      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.repeat) return;
        if (e.isTrusted && typeof document !== 'undefined' && document.fullscreenElement) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        onClose();
        return;
      }

      if (e.key === 'ArrowDown') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (visualEntries.length > 0) {
          const next = (selectedIndex + 1) % visualEntries.length;
          setSelectedIndex(next);
          if (document.activeElement?.closest('[role="listbox"]')) {
            itemRefs.current[next]?.focus({ preventScroll: true });
          }
        }
        return;
      }

      if (e.key === 'ArrowUp') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (visualEntries.length > 0) {
          const next = (selectedIndex - 1 + visualEntries.length) % visualEntries.length;
          setSelectedIndex(next);
          if (document.activeElement?.closest('[role="listbox"]')) {
            itemRefs.current[next]?.focus({ preventScroll: true });
          }
        }
        return;
      }

      if (e.key === 'Enter' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.repeat) return;
        const target = e.target as HTMLElement | null;
        const insideDialog = Boolean(target && dialogRef.current?.contains(target));
        if (insideDialog && target?.closest('button:not([role="option"])')) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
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

  const renderEntryButton = (
    entry: CommandEntry,
    index: number,
    keyPrefix = 'list',
    isRecentRow = false
  ) => {
    const isSelected = index === selectedIndex;
    const catStyle = CATEGORY_STYLE[entry.category];
    const zoneLockInfo = entry.kind === 'zone' ? getWorldZoneLockInfo(entry.zone, storyState) : null;
    const isLocked = Boolean(zoneLockInfo && !zoneLockInfo.unlocked);

    return (
      <button
        key={`${keyPrefix}:${entry.id}`}
        ref={(el) => {
          itemRefs.current[index] = el;
        }}
        type="button"
        role="option"
        aria-selected={isSelected}
        title={isLocked ? zoneLockInfo?.lockReason || '推进主线剧情解锁该区域' : undefined}
        onMouseEnter={() => setSelectedIndex(index)}
        onFocus={() => setSelectedIndex(index)}
        onClick={() => executeEntry(entry)}
        className={`group flex w-full cursor-pointer items-center gap-1.5 border-2 px-2.5 py-1.5 text-left transition-colors sm:gap-2.5 sm:px-3.5 ${
          isSelected
            ? 'border-[var(--px-ink)] bg-[#fae094] text-[#2a170b] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#d49b38,2px_2px_0_0_var(--px-ink)]'
            : 'border-transparent bg-transparent text-[var(--px-fg)] hover:border-[var(--px-card-border)] hover:bg-[var(--px-card-bg)]'
        } ${isLocked ? 'opacity-80' : ''}`}
      >
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center border-2 ${
            isSelected
              ? 'border-[var(--px-ink)] bg-[#fff6e0]'
              : 'border-[var(--px-card-border)] bg-[var(--px-card-bg)]'
          }`}
        >
          <PixelUiIcon name={isLocked ? 'lock' : resolveCommandIcon(entry)} size={17} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <span className="truncate text-sm font-black text-[var(--px-fg)]">
              {entry.title}
            </span>
            {isRecentRow && (
              <span className="hidden shrink-0 border border-[#b45309] bg-[#fef3c7] px-1 text-[10px] font-black text-[#92400e] sm:inline-flex">
                最近
              </span>
            )}
            {entry.badge && (
              <span className="px-badge shrink-0 font-mono text-[10px] max-sm:px-1 max-sm:py-0 max-sm:text-[10px]">
                {entry.badge}
              </span>
            )}
          </div>
          <p
            className={`truncate text-xs font-medium ${
              isSelected ? 'text-[#593318]' : 'text-[var(--px-muted)]'
            }`}
          >
            {isLocked && zoneLockInfo?.lockReason
              ? `${zoneLockInfo.lockReason} · ${entry.subtitle}`
              : entry.subtitle}
          </p>
        </div>

        <div
          className={`${
            isLocked ? 'flex' : 'hidden sm:flex'
          } shrink-0 items-center gap-1.5 sm:gap-2`}
        >
          <span
            className={`hidden border-2 px-1.5 py-0.5 text-[10px] font-black sm:inline-flex ${catStyle.badge}`}
          >
            {entry.category}
          </span>
          {isLocked ? (
            <span className="inline-flex shrink-0 items-center gap-1 border-2 border-[#475569] bg-[#334155] px-1.5 py-0.5 text-[10px] font-black text-[#f1f5f9] max-sm:px-1 max-sm:text-[10px]">
              <PixelUiIcon name="lock" size={10} />
              <span>未解锁</span>
            </span>
          ) : (
            isSelected && (
              <span className="px-plate hidden text-[10px] sm:inline-flex">
                <PixelUiIcon name="play" size={10} />
                <span>直达</span>
              </span>
            )
          )}
        </div>
      </button>
    );
  };

  return (
    <div
      ref={dialogRef}
      data-px-theme="cabin"
      data-back-dismiss-modal="true"
      role="dialog"
      aria-modal="true"
      aria-label="快捷传送"
      onMouseDown={(e) => {
        backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (shouldClose && e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
      className="safe-modal-pad fixed inset-0 z-[80] flex items-start justify-center bg-black/60 pt-[max(1.25rem,var(--safe-top))] sm:pt-[max(1.75rem,var(--safe-top))] [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))]"
    >
      <div
        data-no-fullscreen="true"
        onClick={(e) => e.stopPropagation()}
        className="px-modal max-h-[min(100%,88dvh,540px)] [@media(max-height:480px)]:max-h-full w-full max-w-xl"
      >
        {/* Pixel RPG Ribbon Header */}
        <div className="px-modal-head flex shrink-0 flex-nowrap items-center justify-between gap-2 px-4 py-2 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-2">
            <PixelUiIcon name="compass" size={18} />
            <h2 className="truncate whitespace-nowrap text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              快捷传送与指令台
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="px-plate text-[11px]">
              {filteredEntries.length} / {availableEntries.length}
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
        <div className="shrink-0 space-y-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-2.5 [@media(max-height:480px)]:space-y-1 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1.5">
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
              aria-label="搜索快捷传送"
              placeholder={
                EDITION.hasStudyFeatures
                  ? '搜地点、游戏、刷题（支持拼音）'
                  : '搜地点、游戏、功能（支持拼音）'
              }
              autoComplete="off"
              spellCheck={false}
              className={`w-full border-2 border-[var(--px-ink)] bg-[var(--px-card-bg)] py-2 [@media(max-height:480px)]:py-1 ${
                query ? 'pr-9' : 'pr-3'
              } pl-9 text-xs font-bold text-[var(--px-fg)] placeholder-[var(--px-muted)] outline-none focus:bg-[#fffdf6] sm:text-sm`}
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
          <div
            role="tablist"
            aria-label="快捷指令分类筛选"
            onKeyDown={(e) => {
              if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.altKey || e.ctrlKey || e.metaKey) return;
              const filterValues: readonly ('all' | CommandCategory)[] = [
                'all',
                ...CATEGORY_ORDER,
              ];
              const focusedIdx = categoryTabRefs.current.findIndex((btn) => btn === e.target);
              const curIdx =
                focusedIdx >= 0 ? focusedIdx : filterValues.findIndex((v) => v === categoryFilter);
              if (curIdx < 0) return;
              let nextIdx: number | null = null;
              if (e.key === 'ArrowRight') {
                nextIdx = (curIdx + 1) % filterValues.length;
              } else if (e.key === 'ArrowLeft') {
                nextIdx = (curIdx - 1 + filterValues.length) % filterValues.length;
              } else if (e.key === 'Home') {
                nextIdx = 0;
              } else if (e.key === 'End') {
                nextIdx = filterValues.length - 1;
              }
              if (nextIdx === null) return;
              e.preventDefault();
              e.stopPropagation();
              const nextVal = filterValues[nextIdx];
              if (!nextVal) return;
              soundEngine.playClick();
              setCategoryFilter(nextVal);
              setSelectedIndex(0);
              categoryTabRefs.current[nextIdx]?.focus({ preventScroll: true });
            }}
            className="flex flex-wrap items-center gap-1.5 [@media(max-height:480px)]:gap-1"
          >
            <button
              ref={(el) => {
                categoryTabRefs.current[0] = el;
              }}
              type="button"
              role="tab"
              aria-selected={categoryFilter === 'all'}
              aria-controls="command-palette-listbox"
              tabIndex={categoryFilter === 'all' ? 0 : -1}
              data-active={categoryFilter === 'all' ? 'true' : undefined}
              onClick={() => {
                soundEngine.playClick();
                setCategoryFilter('all');
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
              className="px-tab px-2.5 py-1 text-[11px] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5"
            >
              <PixelUiIcon name="menu" size={12} />
              <span>全部 ({availableEntries.length})</span>
            </button>
            {CATEGORY_ORDER.map((cat, idx) => {
              const active = categoryFilter === cat;
              const style = CATEGORY_STYLE[cat];
              return (
                <button
                  key={cat}
                  ref={(el) => {
                    categoryTabRefs.current[idx + 1] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls="command-palette-listbox"
                  tabIndex={active ? 0 : -1}
                  data-active={active ? 'true' : undefined}
                  onClick={() => {
                    soundEngine.playClick();
                    setCategoryFilter(cat);
                    setSelectedIndex(0);
                    inputRef.current?.focus();
                  }}
                  className="px-tab px-2.5 py-1 text-[11px] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5"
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
          id="command-palette-listbox"
          role="listbox"
          aria-label="快捷指令列表"
          className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1.5 text-[var(--px-fg)]"
        >
          {visualEntries.length === 0 ? (
            <div className="px-card flex flex-col items-center justify-center px-4 py-8 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-2 text-center">
              <PixelUiIcon
                name="compass"
                size={26}
                className="mb-2 [@media(max-height:480px)]:mb-1 [@media(max-height:480px)]:!h-4 [@media(max-height:480px)]:!w-4"
              />
              <div className="text-sm font-black text-[var(--px-fg)] [@media(max-height:480px)]:text-xs">
                星穹雷达暂未找到「{query}」
              </div>
              <p className="mt-1 text-xs font-semibold text-[var(--px-muted)] [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:text-[11px]">
                试试切换分类或点击下方热门关键词直达：
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5 [@media(max-height:480px)]:mt-1.5 [@media(max-height:480px)]:gap-1">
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
                    className="px-btn text-xs [@media(max-height:480px)]:!min-h-[22px] [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:text-[11px]"
                  >
                    {hint}
                  </button>
                ))}
              </div>
            </div>
          ) : groupedSections ? (
            <div className="space-y-3">
              {groupedSections.map((section) => (
                <div key={section.key}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 px-1 text-[11px] font-black tracking-wider text-[var(--px-muted)]">
                    <div className="flex items-center gap-1.5">
                      <PixelUiIcon name={section.icon} size={13} />
                      <span>{section.label}</span>
                      <span className="px-badge font-mono text-[10px]">
                        {section.items.length}
                      </span>
                    </div>
                    {section.isRecent && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          clearRecentCommandIds();
                          setRecentIds([]);
                          setSelectedIndex(0);
                          inputRef.current?.focus();
                        }}
                        className="cursor-pointer border border-transparent px-1.5 py-0.5 text-[10px] font-bold text-[var(--px-muted)] hover:border-[var(--px-card-border)] hover:bg-[var(--px-card-bg)] hover:text-[var(--px-fg)]"
                      >
                        清空记录
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    {section.items.map(({ entry, flatIndex }) =>
                      renderEntryButton(
                        entry,
                        flatIndex,
                        section.isRecent ? 'recent' : 'cat',
                        Boolean(section.isRecent)
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-1">
              {visualEntries.map((entry, idx) => renderEntryButton(entry, idx, 'search', false))}
            </div>
          )}
        </div>

        {/* Compact keyboard / touch hint footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-2 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 text-[11px] font-bold text-[var(--px-fg)]">
          <div className="hidden flex-wrap items-center gap-1.5 md:flex [@media(pointer:coarse)]:hidden">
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
          <span className="text-[11px] font-bold text-[var(--px-muted)] md:hidden [@media(pointer:coarse)]:inline">
            点按条目直达 · 分类切换筛选
          </span>
          <span className="px-plate font-mono text-[10px]">
            {filteredEntries.length} / {availableEntries.length} 项
          </span>
        </div>
      </div>
    </div>
  );
}
