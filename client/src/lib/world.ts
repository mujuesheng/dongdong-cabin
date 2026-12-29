import { EDITION } from './editionConfig';

export type WorldZone =
  | 'pond'
  | 'farm'
  | 'yard'
  | 'station'
  | 'hotspring'
  | 'market'
  | 'living'
  | 'loft'
  | 'sunroom'
  | 'arcade'
  | 'dungeon'
  | 'dorm'
  | 'train'
  | 'seaside'
  | 'school'
  | 'zhaosheng'
  | 'fortress'
  | 'barn'
  | 'windmill'
  | 'school_interior'
  | 'zhaosheng_interior'
  | 'seaside_cafe'
  | 'lighthouse_interior'
  | 'lighthouse_mystery'
  | 'aurora'
  | 'snowstorm_manor'
  | 'maple_town'
  | 'maple_parade'
  | 'zoo_plaza'
  | 'midnight_zoo'
  | 'coral_island'
  | 'ghost_ship'
  | 'fortress_interior'
  | 'ramen_interior'
  | 'magic_shop_interior'
  | 'tavern_interior'
  | 'cloud_observatory'
  | 'amber_museum'
  | 'midnight_cinema'
  | 'honey_mill';

export type FurnitureStyleId = 'stardew' | 'candy' | 'space' | 'magic' | 'sakura' | 'cyber';

export interface RoomDecorConfig {
  wallFloor: FurnitureStyleId;
  bed: FurnitureStyleId;
  rug: FurnitureStyleId;
  bookshelf: FurnitureStyleId;
  curtains: FurnitureStyleId;
  lamp: FurnitureStyleId;
  desk: FurnitureStyleId;
  fireplace: FurnitureStyleId;
}

const DECOR_STORAGE_KEY = 'dongdong_cabin_decor_v2';

export const THEME_SETS: {
  id: FurnitureStyleId;
  name: string;
  shortName: string;
  emoji: string;
  desc: string;
  previewColors: [string, string, string];
}[] = [
  {
    id: 'stardew',
    name: '森林原木屋',
    shortName: '原木',
    emoji: '◆',
    desc: '经典橡木家具、石砖壁炉、药水书架与针织地毯',
    previewColors: ['#f3dfc0', '#c98e5b', '#78716c'],
  },
  {
    id: 'candy',
    name: '甜心糖果屋',
    shortName: '糖果',
    emoji: '◆',
    desc: '奶油糖霜墙、夹心饼干床、棒棒糖灯、甜甜圈地毯与糖果拐杖窗',
    previewColors: ['#ffd6e8', '#fb7185', '#fef08a'],
  },
  {
    id: 'space',
    name: '宇宙空间站',
    shortName: '宇宙',
    emoji: '◆',
    desc: '星云舷窗、悬浮休眠舱床、全息星图地毯、磁浮月灯与曲速反应炉',
    previewColors: ['#0f172a', '#22d3ee', '#a855f7'],
  },
  {
    id: 'magic',
    name: '秘境魔法塔',
    shortName: '魔法',
    emoji: '◆',
    desc: '古堡符文石墙、丝绒帷幔四柱床、发光魔法阵、浮空水晶与炼金炉',
    previewColors: ['#2e1a47', '#eab308', '#34d399'],
  },
  {
    id: 'sakura',
    name: '和风樱花茶室',
    shortName: '樱花',
    emoji: '◆',
    desc: '障子樱影拉门、编织榻榻米、樱花锦被床、吊挂和纸灯笼、朱漆书法案、盆景卷轴架与禅意石炉',
    previewColors: ['#f7ecd8', '#f472b6', '#9bb56c'],
  },
  {
    id: 'cyber',
    name: '赛博霓虹电竞房',
    shortName: '赛博',
    emoji: '◆',
    desc: '碳钢电路光墙、霓虹网格地板、RGB 电竞睡眠舱、全息赛博天际线、三联屏光污染桌与等离子暖炉',
    previewColors: ['#0b0e18', '#00f5ff', '#ff2a85'],
  },
];

export function makeThemeDecor(style: FurnitureStyleId): RoomDecorConfig {
  return {
    wallFloor: style,
    bed: style,
    rug: style,
    bookshelf: style,
    curtains: style,
    lamp: style,
    desk: style,
    fireplace: style,
  };
}

const VALID_FURNITURE_STYLES: FurnitureStyleId[] = [
  'stardew',
  'candy',
  'space',
  'magic',
  'sakura',
  'cyber',
];

const ROOM_DECOR_KEYS: readonly (keyof RoomDecorConfig)[] = [
  'wallFloor',
  'bed',
  'rug',
  'bookshelf',
  'curtains',
  'lamp',
  'desk',
  'fireplace',
];

/**
 * Returns the FurnitureStyleId ONLY when all 8 RoomDecorConfig slots match
 * the exact same theme set; otherwise returns null (mix-and-match).
 */
export function getCompleteFurnitureSet(decor: RoomDecorConfig): FurnitureStyleId | null {
  const first = decor.wallFloor;
  if (!VALID_FURNITURE_STYLES.includes(first)) return null;
  for (const key of ROOM_DECOR_KEYS) {
    if (decor[key] !== first) return null;
  }
  return first;
}

export type CozyRoomPresetId =
  | 'warm-vinyl-cabin'
  | 'aurora-starry-study'
  | 'sakura-teahouse';

export interface CozyRoomPreset {
  id: CozyRoomPresetId;
  name: string;
  subtitle: string;
  badge: string;
  swatch4: [string, string, string, string];
  decor: RoomDecorConfig;
}

export const COZY_ROOM_PRESETS: readonly CozyRoomPreset[] = [
  {
    id: 'warm-vinyl-cabin',
    name: '暖木黑胶小屋',
    subtitle: '橡木壁炉·黑胶书架·暖纸灯笼',
    badge: '原木6+樱灯2',
    swatch4: ['#f3dfc0', '#c98e5b', '#7c4d2b', '#f472b6'],
    decor: {
      wallFloor: 'stardew',
      bed: 'stardew',
      rug: 'stardew',
      bookshelf: 'stardew',
      curtains: 'stardew',
      fireplace: 'stardew',
      desk: 'sakura',
      lamp: 'sakura',
    },
  },
  {
    id: 'aurora-starry-study',
    name: '极光星穹书房',
    subtitle: '星云舷窗·全息星图·古堡典籍',
    badge: '魔法4+星舰4',
    swatch4: ['#2e1a47', '#0f172a', '#22d3ee', '#eab308'],
    decor: {
      wallFloor: 'magic',
      bed: 'magic',
      bookshelf: 'magic',
      fireplace: 'magic',
      curtains: 'space',
      rug: 'space',
      lamp: 'space',
      desk: 'space',
    },
  },
  {
    id: 'sakura-teahouse',
    name: '樱花和风茶室',
    subtitle: '障子榻榻米·禅意石炉·东瀛茶禅',
    badge: '8/8 专属曲',
    swatch4: ['#f7ecd8', '#f472b6', '#9bb56c', '#dc2626'],
    decor: makeThemeDecor('sakura'),
  },
];

export function cloneRoomDecor(decor: RoomDecorConfig): RoomDecorConfig {
  return {
    wallFloor: decor.wallFloor,
    bed: decor.bed,
    rug: decor.rug,
    bookshelf: decor.bookshelf,
    curtains: decor.curtains,
    lamp: decor.lamp,
    desk: decor.desk,
    fireplace: decor.fireplace,
  };
}

export function isRoomDecorEqual(a: RoomDecorConfig, b: RoomDecorConfig): boolean {
  return ROOM_DECOR_KEYS.every((key) => a[key] === b[key]);
}

export function findMatchingCozyPreset(decor: RoomDecorConfig): CozyRoomPreset | null {
  return COZY_ROOM_PRESETS.find((preset) => isRoomDecorEqual(decor, preset.decor)) ?? null;
}

export function applyCozyRoomPreset(
  current: RoomDecorConfig,
  preset: CozyRoomPreset,
  unlockedStyles?: ReadonlySet<FurnitureStyleId>
): {
  next: RoomDecorConfig;
  appliedCount: number;
  lockedCount: number;
  totalCount: number;
} {
  const next = cloneRoomDecor(current);
  let appliedCount = 0;
  let lockedCount = 0;

  for (const key of ROOM_DECOR_KEYS) {
    const targetStyle = preset.decor[key];
    const isValid = VALID_FURNITURE_STYLES.includes(targetStyle);
    const isUnlocked = !unlockedStyles || unlockedStyles.has(targetStyle);
    if (isValid && isUnlocked) {
      next[key] = targetStyle;
      appliedCount += 1;
    } else {
      lockedCount += 1;
    }
  }

  return {
    next,
    appliedCount,
    lockedCount,
    totalCount: ROOM_DECOR_KEYS.length,
  };
}

function sanitizeRoomDecor(raw: unknown): RoomDecorConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return makeThemeDecor('stardew');
  }
  const record = raw as Record<string, unknown>;
  const rawWallFloor = Object.prototype.hasOwnProperty.call(record, 'wallFloor')
    ? record.wallFloor
    : undefined;
  const fallbackWallFloor: FurnitureStyleId =
    typeof rawWallFloor === 'string' &&
    VALID_FURNITURE_STYLES.includes(rawWallFloor as FurnitureStyleId)
      ? (rawWallFloor as FurnitureStyleId)
      : 'stardew';
  const sanitized = makeThemeDecor(fallbackWallFloor);
  for (const key of ROOM_DECOR_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) continue;
    const val = record[key];
    if (typeof val === 'string' && VALID_FURNITURE_STYLES.includes(val as FurnitureStyleId)) {
      sanitized[key] = val as FurnitureStyleId;
    }
  }
  return sanitized;
}

export function loadRoomDecor(): RoomDecorConfig {
  try {
    const raw = localStorage.getItem(DECOR_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      return sanitizeRoomDecor(parsed);
    }
  } catch {
    // ignore
  }
  return makeThemeDecor('stardew');
}

export function saveRoomDecor(decor: RoomDecorConfig) {
  try {
    const sanitized = sanitizeRoomDecor(decor);
    localStorage.setItem(DECOR_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore
  }
}

export const WORLD_ZONES: {
  id: WorldZone;
  name: string;
  emoji: string;
  group: 'outdoor' | 'indoor' | 'underground';
  desc: string;
}[] = [
  { id: 'pond', name: '绒溪鱼塘', emoji: '', group: 'outdoor', desc: '木栈桥垂钓、捞漂流瓶' },
  { id: 'farm', name: '像素农场', emoji: '', group: 'outdoor', desc: '种菜浇水、风车与小鸡' },
  {
    id: 'yard',
    name: '小屋庭院',
    emoji: '',
    group: 'outdoor',
    desc: EDITION.isPureGame ? '福瑞小镇温馨木屋正门与信箱' : '东东的小木屋正门与信箱',
  },
  { id: 'station', name: '森林车站', emoji: '', group: 'outdoor', desc: 'K404 午夜怪谈列车发车站与跨地区观光专列站台' },
  { id: 'seaside', name: '潮汐灯塔海滨镇', emoji: '', group: 'outdoor', desc: '通关 K404 列车后从森林车站专列直达：金色沙滩赶海拾贝、灯塔栈桥深海垂钓、观星灯塔与海獭小馆！' },
  { id: 'hotspring', name: '樱花温泉', emoji: '', group: 'outdoor', desc: '露天竹林温泉泡澡、山顶观星台与樱花茶亭品茗' },
  { id: 'market', name: '福瑞夜市', emoji: '', group: 'outdoor', desc: '蓝熊猫拉面馆、凌巽风语酒馆与RF崔铭哲星弦魔法杂货铺' },
  {
    id: 'living',
    name: '一楼客厅',
    emoji: '',
    group: 'indoor',
    desc: EDITION.isPureGame ? '百变家具主题、暖炉、留声机与宝箱' : '百变家具主题、书架、笔记与宝箱',
  },
  {
    id: 'loft',
    name: '二楼阁楼',
    emoji: '',
    group: 'indoor',
    desc: EDITION.hasStudyFeatures
      ? '游戏机名片墙、像素街机、观星望远镜'
      : '复古像素街机、点唱机与观星望远镜',
  },
  { id: 'sunroom', name: '星穹观星展馆', emoji: '', group: 'indoor', desc: '黄铜天文望远镜、传奇奖杯展柜、水族标本柜与抹茶观星茶座' },
  {
    id: 'arcade',
    name: '像素游艺厅',
    emoji: '',
    group: 'indoor',
    desc: EDITION.isPureGame
      ? '可漫步实体像素游艺厅：15台微缩街机、赛车座舱、弹珠台、酒馆牌桌与桌游雅座，点击即玩全部内置游戏！'
      : '可漫步实体像素游艺厅：18台微缩街机、赛车座舱、弹珠台、酒馆牌桌、桌游雅座与刷题黑板桌，点击即玩全部内置游戏！',
  },
  { id: 'dungeon', name: '福瑞的地牢冒险', emoji: '', group: 'underground', desc: '5大职业随机肉鸽地牢：宝箱开神器、10上限召唤大军、绒锋跑酷试炼与深渊 Boss 战！' },
  { id: 'dorm', name: '躺平发育·猛鬼宿舍', emoji: '', group: 'underground', desc: '反向塔防生存游戏：抢宿舍关门躺平赚金币，升床升门建炮台游戏机，抵御暗影猎梦者！' },
  { id: 'train', name: 'K404 午夜怪谈列车', emoji: '', group: 'underground', desc: '纯剧情探索与怪谈演绎：6 节可漫步规则车厢、悬浮对话与线索笔记，通关解锁 404 星穹专列皮肤与专属观景车厢！' },
  { id: 'school', name: '绒谷第一学园', emoji: '', group: 'outdoor', desc: '漫步校园广场与可进入教学楼，与银耳雪狐「苏晴」开启《重启高三》剧情副本' },
  { id: 'zhaosheng', name: '昭盛绒光集团大楼', emoji: '', group: 'outdoor', desc: '星光喷泉广场与可进入晶辉大堂，拜访黑豹少女「沈昭宁」开启《真假千金》剧情副本' },
  { id: 'fortress', name: '雾岭三层老宅堡垒', emoji: '', group: 'outdoor', desc: '老宅广场，拜访德牧「林越」与林爷爷，开启《末世重生》剧情副本' },
  { id: 'barn', name: '农场红谷仓内部', emoji: '', group: 'indoor', desc: '干草垛小坐、挤鲜奶、逗奶牛与绵羊，拜访花牛大婶「奶糖」' },
  { id: 'windmill', name: '农场风车塔内部', emoji: '', group: 'indoor', desc: '巨型旋转木齿轮、转动石磨磨小麦，拜访山羊老技师「风伯」' },
  { id: 'school_interior', name: '绒谷学园教学楼', emoji: '', group: 'indoor', desc: '阳光高三教室、飘动白窗帘、黑板涂鸦，拜访周明与米粒' },
  { id: 'zhaosheng_interior', name: '昭盛晶辉大堂', emoji: '', group: 'indoor', desc: '水晶吊灯、全息集团徽章、丝绒沙发与咖啡吧，拜访林汐与陈锐' },
  { id: 'seaside_cafe', name: '海獭阿浪小馆内部', emoji: '', group: 'indoor', desc: '海景吧台品海盐拿铁、黑胶摇摆，拜访甜点海豹学徒「珠珠」' },
  { id: 'lighthouse_interior', name: '星穹古灯塔内部', emoji: '', group: 'indoor', desc: '旋转菲涅尔光束与航海图桌，拜访老海鸥船长「白帆」探索《雾海灯塔》' },
  { id: 'lighthouse_mystery', name: '雾海灯塔·守夜人回声', emoji: '', group: 'underground', desc: '纯剧情探索推理副本：攀登 4 层古灯塔搜集线索，点亮星穹棱镜引航午夜邮轮！' },
  { id: 'aurora', name: '极光雪松镇', emoji: '', group: 'outdoor', desc: '全新北方雪境小镇：极光飘带、热可可木屋、星光冰湖、祈愿钟楼与暴风雪山庄入口！' },
  { id: 'snowstorm_manor', name: '暴风雪山庄·雪松古堡密室录', emoji: '', group: 'underground', desc: '经典暴风雪山庄纯剧情推理副本：6 间风雪古堡自由搜证、5 位福瑞宾客演绎与黎明真相揭秘！' },
  { id: 'maple_town', name: '赤枫古镇', emoji: '', group: 'outdoor', desc: '东方秋日红枫古镇：锦鲤拱桥、升空天灯、鲷鱼烧抹茶摊、古社绘马架与百鬼夜行鸟居门！' },
  { id: 'maple_parade', name: '赤枫百鬼夜行·红灯笼守则录', emoji: '', group: 'underground', desc: '经典红灯笼规则怪谈纯剧情副本：5 处灯火古巷探索、6 条红灯笼守则与月见百灯大游行！' },
  { id: 'zoo_plaza', name: '404 星海动物园广场', emoji: '', group: 'outdoor', desc: '404 星海动物园正门石狮广场、复古售票亭、园区告示牌与蓝鲸穹顶馆外景' },
  { id: 'midnight_zoo', name: '404 午夜动物园·守则怪谈漫游', emoji: '', group: 'underground', desc: '经典动物园规则怪谈纯剧情副本：5 大月光展区自由探索、辨析真假游客守则与鲸鱼水族馆真相！' },
  { id: 'coral_island', name: '珊瑚珍珠岛', emoji: '', group: 'outdoor', desc: '热带珊瑚群岛：荧光蓝海夜潮、摇曳椰林、彩羽椰汁吧、珍珠贝壳拱门与星潮幽灵帆船栈桥！' },
  { id: 'ghost_ship', name: '星潮幽灵船·珍珠罗盘航海录', emoji: '', group: 'underground', desc: '航海探秘纯剧情副本：漫步 5 层月夜古帆船舱室搜集线索，重聚珍珠星核扬帆起航！' },
  { id: 'fortress_interior', name: '雾岭老宅·地下安全屋', emoji: '', group: 'indoor', desc: '实时警戒雷达屏、铁炉烤手煮热汤、满架应急物资，拜访德牧安全官「铁盾」' },
  { id: 'ramen_interior', name: '夜市·蓝熊猫拉面馆', emoji: '', group: 'indoor', desc: '沸腾豚骨汤锅、吧台嗦拉面、现摇波霸奶茶，拜访蓝熊猫店长「拉面」与赤狐主厨「阿焰」' },
  { id: 'magic_shop_interior', name: '夜市·RF崔铭哲星弦魔法铺', emoji: '', group: 'indoor', desc: '蓝白金瞳魔导狼「RF崔铭哲」经营的奇趣魔法杂货铺：选购魔法小玩意，聆听吟游诗人治愈弹唱！' },
  { id: 'tavern_interior', name: '夜市·风语酒馆', emoji: '', group: 'indoor', desc: '风系龙「凌巽(0x)」常驻小酌的华丽奇幻酒馆：橡木吧台品酒、冒险者委托悬赏板，夜晚全镇 NPC 还会自由来喝酒聊天！' },
  { id: 'cloud_observatory', name: '停摆的云钟天文馆', emoji: '', group: 'underground', desc: '高空蒸汽星象推理副本：切换白昼云海与星夜观测双界、校准铜钟齿轮与星轨棱镜，重启停摆于 04:04 的云端天文钟！' },
  { id: 'amber_museum', name: '第0号展厅·琥珀回声', emoji: '', group: 'underground', desc: '地下晶窟化石规则怪谈副本：手持暖光/紫晶UV双模手电筒，调谐琥珀声纹并对照夜班守则揪出伪装展品！' },
  { id: 'midnight_cinema', name: '午夜加映·胶片第13排', emoji: '', group: 'underground', desc: '复古影院三银幕穿越推理副本：在黑白默片、霓虹街机与童话绘本三大胶片滤镜间实时切换，拼回第13排失落胶片！' },
  { id: 'honey_mill', name: '百年蜜酵失窃案·风车蜜坊谷', emoji: '', group: 'underground', desc: '治愈零跳吓轻推理副本：开启蜜香寻迹漫游阳光风车谷、复原百年蜜酵配比并在风车法庭「异议！」指证暖心真相！' },
];
