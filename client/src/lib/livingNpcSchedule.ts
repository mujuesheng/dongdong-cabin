// ============================================================================
// 《东东的小屋》 Organic Living-World NPC Schedule & Tavern Patron Engine
// ============================================================================
// Gives townfolk & 凌巽 (Lingxun / 0x) genuine, non-rigid autonomous lives:
//   • Driven by sky phase (`day` | `dusk` | `night`) + organic per-visit salt +
//     smooth 55-second mood drift (NOT stiff clockwork timetables!)
//   • Daytime: most residents wander outdoors enjoying ponds, farms, springs &
//     streets, while 1–2 easygoing locals might still pop into Windwhisper Tavern.
//   • Dusk & Night: townfolk organically gather inside Windwhisper Tavern to
//     drink honey cider, chat at oak tables, or warm up by the hearth — and
//     automatically vacate their outdoor spot so ZERO duplicate clones appear!
//   • 凌巽 (Lingxun) organically moves between:
//       1. `tavern_bar`   — sipping wind-mint ale at Windwhisper Tavern's oak bar
//       2. `tavern_board` — browsing commissions at the Tavern Bounty Board
//       3. `market`       — strolling the Night Market looking for good food
//       4. `pond` / `farm` / `hotspring` — enjoying outdoor scenery in the wilds!
// ============================================================================

import type { TownNpcId, TownNpcZone } from './townNpcs';
import type { Nb3ActionPose } from './nb3SpriteEngine';

export type LivingSkyMode = 'day' | 'sunset' | 'night';

export type LingxunLocation =
  | 'tavern_bar'
  | 'tavern_board'
  | 'market'
  | 'pond'
  | 'farm'
  | 'hotspring';

export type CuiCuiShaCabinRoom = 'living' | 'loft' | 'sunroom';

export type CuiCuiShaLocation =
  | 'cabin_living'
  | 'cabin_loft'
  | 'cabin_sunroom'
  | 'yard'
  | 'pond'
  | 'farm'
  | 'station'
  | 'hotspring'
  | 'market'
  | 'tavern_bar';

export type XiaoYuLocation =
  | 'aurora_town'
  | 'yard'
  | 'pond'
  | 'farm'
  | 'station'
  | 'hotspring'
  | 'market'
  | 'tavern_bar';

export type MingSuLocation =
  | 'ramen_shop'
  | 'yard'
  | 'pond'
  | 'farm'
  | 'station'
  | 'hotspring'
  | 'market';

export interface TavernDynamicPatron {
  id: string;
  /** Optional outdoor TownNpcId that vacates outdoors while drinking here */
  outdoorNpcId?: TownNpcId;
  /** Optional interior NPC id (`npc_ramian`, `npc_rf_cui`, etc.) that vacates its home shop while visiting here */
  interiorNpcId?: string;
  nb3SpriteId: string;
  name: string;
  shortName: string;
  emoji: string;
  title: string;
  accent: string;
  x: number;
  y: number;
  facing: 'left' | 'right';
  /** Visual pose inside tavern/shop (`sit_a` seated, `sit_b` seated eating/drinking, `hold_item` holding cup, `idle` standing) */
  pose: 'sit_a' | 'sit_b' | 'hold_item' | 'idle';
  activityLabel: string;
  drinkName: string;
  greeting: string;
  lines: readonly string[];
  dailyGiftCoins: number;
}

export interface LivingWorldSnapshot {
  /** Epoch index (drifts organically every ~55s) */
  epoch: number;
  /** Where 凌巽 (Lingxun) currently is right now */
  lingxunLocation: LingxunLocation;
  /** Human-readable status text for Lingxun's current activity */
  lingxunStatusLabel: string;
  /** Where 脆脆鲨 (CuiCuiSha — Dongdong's partner living in Dongdong's Cabin!) currently is right now */
  cuicuishaLocation: CuiCuiShaLocation;
  /** Human-readable status text for CuiCuiSha's current activity */
  cuicuishaStatusLabel: string;
  /** Where 东东 (Dongdong — inseparable from CuiCuiSha: wherever CuiCuiSha is, Dongdong is right beside him!) is right now */
  dongdongLocation: CuiCuiShaLocation;
  /** Human-readable status text for Dongdong's current activity */
  dongdongStatusLabel: string;
  /** Where 萧羽 (XiaoYu — frost-wing traveler roaming Aurora Snow Town & Dongdong's Town!) currently is */
  xiaoyuLocation: XiaoYuLocation;
  /** Human-readable status text for XiaoYu's current travel stop */
  xiaoyuStatusLabel: string;
  /** Where 溟溯 (MingSu — cloud-pattern wolf who loves strolling Dongdong's Town & eating at the Ramen Shop!) is */
  mingsuLocation: MingSuLocation;
  /** Human-readable status text for MingSu's current activity */
  mingsuStatusLabel: string;
  /** Outdoor town NPCs currently visiting Windwhisper Tavern (hide outdoors to prevent clones!) */
  npcsInTavern: ReadonlySet<TownNpcId>;
  /** Interior shop NPCs currently visiting Windwhisper Tavern (hide inside their shop/window to prevent clones!) */
  absentInteriorNpcs: ReadonlySet<string>;
  /** Full list of dynamic patrons currently inside Windwhisper Tavern (including Lingxun when inside) */
  tavernPatrons: readonly TavernDynamicPatron[];
  /** Full list of dynamic diners currently eating inside the Night Market Ramen Shop (e.g., 溟溯!) */
  ramenPatrons: readonly TavernDynamicPatron[];
}

// Per-session random salt so every visit feels genuinely alive and unpredictable!
const SESSION_SALT = Math.floor(Math.random() * 100000);
let manualShuffleBump = 0;

export function bumpLivingWorldMood(): void {
  manualShuffleBump += 1;
}

function hash01(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967296;
}

// Tavern seating / standing anchor spots (verified inside tavern_interior walkable/bar zones)
const TAVERN_SEATS = [
  { x: 186, y: 248, facing: 'right' as const, pose: 'hold_item' as const, area: '吧台左座' },
  { x: 256, y: 248, facing: 'left' as const, pose: 'hold_item' as const, area: '吧台右座' },
  { x: 158, y: 298, facing: 'right' as const, pose: 'sit_a' as const, area: '壁炉圆桌' },
  { x: 356, y: 298, facing: 'left' as const, pose: 'sit_a' as const, area: '中央橡木桌' },
  { x: 468, y: 274, facing: 'left' as const, pose: 'hold_item' as const, area: '窗边小酌席' },
] as const;

interface PatronCandidate {
  id: string;
  outdoorNpcId?: TownNpcId;
  interiorNpcId?: string;
  nb3SpriteId: string;
  name: string;
  shortName: string;
  emoji: string;
  title: string;
  accent: string;
  drinkName: string;
  dayWeight: number;
  duskWeight: number;
  nightWeight: number;
  dailyGiftCoins: number;
  greeting: string;
  lines: readonly string[];
}

const TAVERN_PATRON_POOL: readonly PatronCandidate[] = [
  {
    id: 'patron_bear_master',
    outdoorNpcId: 'bear_scrub_master',
    nb3SpriteId: 'town_bear_scrub_master',
    name: '大熊师傅',
    shortName: '大熊师傅',
    emoji: '🐻',
    title: '樱花温泉搓澡师傅 · 酒馆麦芽汽水常客',
    accent: '#d97706',
    drinkName: '冰镇蜂蜜麦芽啤',
    dayWeight: 0.14,
    duskWeight: 0.58,
    nightWeight: 0.86,
    dailyGiftCoins: 8,
    greeting: '哈哈！白天给客人们搓完澡浑身冒热气，晚上必须来风语酒馆灌一大杯冰蜂蜜麦芽酒才够劲🍺',
    lines: [
      '凌小龙调的这杯风薄荷蜂蜜麦芽，冰冰凉凉带点青柠香，比温泉冰牛奶还解乏！',
      '刚才听小龙聊他又在折腾什么好玩的小程序，咱虽然看不懂代码，但听着就觉得特厉害🐻',
      '等我喝完这杯就回温泉看汤池温度，你也坐下歇会儿别老紧绷着～',
    ],
  },
  {
    id: 'patron_fox_adong',
    outdoorNpcId: 'fox_shopkeeper',
    nb3SpriteId: 'town_fox_shopkeeper',
    name: '阿东店长',
    shortName: '阿东',
    emoji: '🦊',
    title: '小屋杂货店长 · 夜市微醺情报通',
    accent: '#fb923c',
    drinkName: '柑橘风铃果酒',
    dayWeight: 0.16,
    duskWeight: 0.52,
    nightWeight: 0.78,
    dailyGiftCoins: 8,
    greeting: '哟，你也来风语酒馆啦！忙完小屋杂货进货，我就爱溜来这儿喝杯柑橘果酒听听小曲儿🦊🍷',
    lines: [
      '风语酒馆晚上最热闹了，大熊师傅、老河狸还有雪豹凌霜经常不约而同凑一块儿聊天！',
      '听说凌巽平时看着随性，其实单刷委托效率高得离谱——法师只是挂名，真动起手来啥武器都能耍得虎虎生风⚔️',
      '酒馆右墙那块悬赏委托板每天都有新单子，顺手接一单就能赚蜜罐币喔！',
    ],
  },
  {
    id: 'patron_snowleopard',
    outdoorNpcId: 'snowleopard_gamer',
    nb3SpriteId: 'town_snowleopard_gamer',
    name: '电玩少年·零度',
    shortName: '零度',
    emoji: '🐆',
    title: '夜市霓虹电玩高手 · 风语酒馆夜猫子',
    accent: '#38bdf8',
    drinkName: '蓝莓气旋特调',
    dayWeight: 0.22,
    duskWeight: 0.62,
    nightWeight: 0.88,
    dailyGiftCoins: 8,
    greeting: '刚好撞见～刚打完一局地牢速通，来风语酒馆点杯蓝莓气旋冰饮顺便找 0x 聊聊游戏攻略🐆🍸',
    lines: [
      '凌巽打游戏手感超稳，偶尔还会自己写点奇思妙想的小工具，计算机系大佬就是不一样！',
      '白天我多半在夜市外面溜达，天黑之后这间酒馆的暖光和壁炉才是我的快乐老家✨',
      '这杯蓝莓气旋加了薄荷碎冰，喝一口感觉连操作反应速度都能快 0.1 秒！',
    ],
  },
  {
    id: 'patron_beaver',
    outdoorNpcId: 'beaver_angler',
    nb3SpriteId: 'town_beaver_angler',
    name: '木叔',
    shortName: '木叔',
    emoji: '🦫',
    title: '绒溪老钓客 · 橡木桌讲故事常客',
    accent: '#b45309',
    drinkName: '暖心姜汁苹果酒',
    dayWeight: 0.12,
    duskWeight: 0.54,
    nightWeight: 0.74,
    dailyGiftCoins: 8,
    greeting: '收竿啦收竿啦！水边入夜风凉，来风语酒馆烤着壁炉喝口热姜汁苹果酒，别提多舒坦了🦫🍺',
    lines: [
      '白天在绒溪鱼塘那头偶尔能碰见凌小龙吹风看水景，年轻人懂生活、不吵不闹的，我很喜欢。',
      '这酒馆的橡木吧台和悬梁雕花可都是实打实的好木料，坐在这儿听杯盏叮当声真治愈。',
    ],
  },
  {
    id: 'patron_otter',
    outdoorNpcId: 'otter_painter',
    nb3SpriteId: 'town_otter_painter',
    name: '墨点画师',
    shortName: '墨点',
    emoji: '🦦',
    title: '水彩速写水獭 · 夜间灵感采集者',
    accent: '#0ea5e9',
    drinkName: '青柠风铃苏打',
    dayWeight: 0.18,
    duskWeight: 0.48,
    nightWeight: 0.66,
    dailyGiftCoins: 8,
    greeting: '嘘～我正在速写风语酒馆吊灯洒在酒杯上的暖金色高光呢，顺便蹭杯冰青柠苏打🦦🎨',
    lines: [
      '白天去河边画风景，晚上来酒馆画来来往往的微醺旅人——活生生的小镇最适合写生了！',
      '凌巽那头蓝金挑染的龙鬃在酒馆壁炉火光下特别出片，我偷偷在速写本里画了好几页✨',
    ],
  },
  {
    id: 'patron_ramian',
    interiorNpcId: 'npc_ramian',
    nb3SpriteId: 'town_ramian_bluepanda',
    name: '蓝熊猫·拉面',
    shortName: '拉面',
    emoji: '🍜',
    title: '隔壁拉面馆主理人 · 串门蹭喝好友',
    accent: '#38bdf8',
    drinkName: '冰爽柚子气泡饮',
    dayWeight: 0.1,
    duskWeight: 0.36,
    nightWeight: 0.58,
    dailyGiftCoins: 10,
    greeting: '嘿！我趁汤锅小火慢炖的空档把摊位交给阿焰，溜过来找室友凌巽碰一杯～🍜🍻',
    lines: [
      '凌巽放假最爱到处探店找好吃的，每次他回来都能给我安利一堆新奇汤底灵感！',
      '等我喝完这杯柚子气泡饮就回隔壁拉面馆继续颠勺，待会儿来嗦碗热乎夜宵面呀⚡',
    ],
  },
  {
    id: 'patron_rf_cui',
    interiorNpcId: 'npc_rf_cui',
    nb3SpriteId: 'town_rf_cuimingzhe',
    name: '魔导吟游狼·RF崔铭哲',
    shortName: 'RF崔铭哲',
    emoji: '🔮',
    title: '星弦魔法铺主理人 · 偶来小酌的吟游诗人',
    accent: '#60a5fa',
    drinkName: '蓝莓星露热红酒',
    dayWeight: 0.08,
    duskWeight: 0.28,
    nightWeight: 0.48,
    dailyGiftCoins: 10,
    greeting: '刚好魔法铺今晚歇一会儿琴弦，过来风语酒馆点杯蓝莓星露热饮，顺便听听大家聊冒险趣事🔮🍷',
    lines: [
      '风语酒馆的壁炉声和吊灯风铃特别治愈，待会儿回魔法铺聚光灯舞台还能写进新歌里🎵',
      '能和凌巽、拉面还有小镇的大家在酒馆偶遇小酌，这就是活生生的福瑞小镇最棒的时刻✨',
    ],
  },
];

export const XIAOYU_PROFILE = {
  id: 'npc_xiaoyu',
  nb3SpriteId: 'town_xiaoyu',
  name: '霜翼旅者·萧羽',
  shortName: '萧羽',
  emoji: '🪽',
  title: '极光雪镇 & 东东小镇漫游旅客',
  accent: '#7dd3fc',
  dailyGiftCoins: 10,
  auroraGreeting:
    '你好呀～极光雪镇的冰风吹在羽毛上特别清爽。我正沿着雪松湖边慢慢散步看极光呢，你也来这儿躲避喧嚣、喝杯热可可吗？🪽❄️',
  outdoorGreeting:
    '嗨～又在东东的小镇偶遇啦！我平时就在极光雪镇和东东小镇之间随心逛逛，这边烟火气暖烘烘的，和雪镇的静谧刚好互补✨🪽',
  tavernGreeting:
    '旅途中最舒服的事，就是在风语酒馆歇歇翅膀、点一杯冰薄荷温热可可～你也刚逛完夜市进来坐坐吗？🪽☕',
  lines: [
    '我叫萧羽，是一只四处游历的霜翼旅客～没有固定落脚点，喜欢在极光雪镇看翡翠极光，也常飞来东东的小镇晒太阳逛市集🪽❄️',
    '背后这对冰蓝渐变的羽毛翅膀最喜欢微凉的晚风，不过东东小镇的樱花温泉和暖黄灯笼也让我舍不得离开呢～',
    '在魔法穿衣镜里切换成「霜翼幻兽·萧羽」，就能换上我的 7 套霜蓝羽翼装束（连帽卫衣、丹宁工装、星霜披风、格纹衬衫、雪花毛衣、星轨战甲和霜翼泳裤）一起去探险哦！',
    '旅途不必赶路，在极光雪镇听风雪、在绒溪鱼塘看水波、在夜市尝一口热腾腾的拉面，每一处都是好风景✨',
  ],
} as const;

export const MINGSU_PROFILE = {
  id: 'npc_mingsu',
  nb3SpriteId: 'town_mingsu',
  name: '流云狼·溟溯',
  shortName: '溟溯',
  emoji: '🐺',
  title: '红M帽流云狼 · 小镇漫步家 & 拉面馆头号常客',
  accent: '#facc15',
  dailyGiftCoins: 12,
  ramenGreeting:
    '哟，你也来拉面馆啦！我刚点了一碗加叉烧溏心蛋的招牌豚骨拉面，顺便再来杯波霸奶茶——热呼呼嗦一口简直太香了！🐺🍜',
  outdoorGreeting:
    '嗨！我刚在小镇里慢悠悠晃荡吹风呢～走累了准备一会儿再去夜市拉面馆嗦一碗热汤面，要不要一块儿？🐺✨',
  lines: [
    '喊我溟溯就好！平时最喜欢在东东的小镇四处闲逛看风景，逛饿了就直奔福瑞夜市的拉面馆加餐🍜🐺',
    '拉面馆的招牌豚骨浓汤配上黑糖波霸珍珠奶茶，是我每次来夜市的必点套餐，店长拉面和主厨阿焰手艺一绝！🧋✨',
    '头上这顶红色 M 字遮阳帽几乎是我出门标配——只有去樱花温泉换泳装泡汤时才会摘下来，露出额头正中的金白流云弯月纹🌙',
    '在穿衣镜里选「流云狼·溟溯」，我的灰蓝樱花羽织、米杏冲锋金铃夹克、墨青流云魔导羽织、赛博战衣和温泉泳装等 7 套衣服全都能试穿哦！',
    '有空多来拉面馆或者小镇路上偶遇我呀，今天心情超好，请你一起沾沾金白流云的好运气✨🐺',
  ],
} as const;

export const DONGDONG_PROFILE = {
  id: 'npc_dongdong',
  nb3SpriteId: 'town_dongdong',
  name: '橙色小狐狸·东东',
  shortName: '东东',
  emoji: '🦊',
  title: '东东的小屋主人 · 与脆脆鲨形影不离',
  accent: '#f59e0b',
  dailyGiftCoins: 15,
  livingGreeting:
    '欢迎来做客呀！我正跟脆脆鲨在客厅一起窝着听歌呢～额头上的四分休止符和耳边蓝音符今天也在跟着节奏闪哦！🦊🎵',
  loftGreeting:
    '嘿嘿，脆脆鲨在阁楼逛，我就寸步不离跟在旁边！要不要一起看书、打游戏或者去楼下听黑胶唱片？🎵✨',
  sunroomGreeting:
    '和脆脆鲨在星穹观星展馆晒太阳超治愈～他去哪我就去哪，一步都不落下！🦊💙',
  outdoorGreeting:
    '哈哈，在小镇里遇到我们俩啦！只要看到脆脆鲨，转头就能在旁边找到我——我们一直都是形影不离的搭档！🦊🎵',
  tavernGreeting:
    '陪脆脆鲨来风语酒馆小坐一会儿～他点海盐星蓝气泡饮，我点橙香音符苏打，坐一块儿聊聊天最舒服啦！🍊🎵',
  lines: [
    '我是这间小屋的主人东东！额头上的黑色四分休止符和耳朵上的蓝色十六分音符耳饰就是我的专属标志🦊🎵',
    '不管脆脆鲨是在小屋客厅、二楼阁楼、星穹展馆，还是去鱼塘、樱花温泉、夜市或风语酒馆，我都会乖乖跟在他身边形影不离～💙🧡',
    '穿衣镜里选「橙色小狐狸·东东」就可以亲自操控我，米杏连帽卫衣、暖橙格纹、音符背带裤、星月乐谱斗篷、赛博音律战衣等 7 套皮肤全都能换！',
    '要是你自己切成了「东东」来玩，我就把舞台完完全全交给你，让你自己去跟脆脆鲨贴贴（绝对不出现两个东东分身哦✨）',
    '听完歌、泡完温泉、刷完地牢，随时回东东的小屋歇歇脚，这里永远亮着暖灯等你！🏡🧡',
  ],
} as const;

export const CUICUISHA_PROFILE = {
  id: 'npc_cuicuisha',
  nb3SpriteId: 'town_cuicuisha',
  name: '深蓝狐狸·脆脆鲨',
  shortName: '脆脆鲨',
  emoji: '🦈',
  title: '东东的专属对象 · 东东小屋常驻居民',
  accent: '#38bdf8',
  dailyGiftCoins: 15,
  livingGreeting:
    '东东回来啦！我刚在客厅帮你把抱枕拍松软了，还留了温热的海盐牛奶～要不要一起窝沙发休息一会儿，或者带我出门逛逛小镇？🦈💙',
  loftGreeting:
    '嘿嘿，我在二楼阁楼翻你收藏的小玩意呢～右耳的小蓝铃铛一晃就叮当响，过来贴贴嘛东东！✨🦈',
  sunroomGreeting:
    '星穹观星展馆的采光真舒服呀！我正晒着太阳看窗外云朵发呆呢，待会儿要不要一起去海边或者温泉散散步？🌊💙',
  outdoorGreeting:
    '哇，在小镇里也能刚好偶遇东东！我刚从家里溜达出来透透气，耳边护目镜和小铃铛都在发光呢～要不要一起走一段？🦈✨',
  tavernGreeting:
    '东东！我溜来风语酒馆点了一杯海盐星蓝气泡特调，听大家聊天超热闹～喝完这杯就跟你一起回我们的小屋！🥤💙',
  lines: [
    '住在东东的小屋每天都超安心～没事就在一楼客厅、二楼阁楼和星穹观星展馆来回串门，顺便等你回家贴贴🏠💙',
    '你看我左耳挂的反光护目镜、右耳的蓝白麻花绳和小蓝铃铛，还有鼻梁上的小创可贴，今天状态是不是满分呀～🦈✨',
    '只要你切到穿衣镜里的「深蓝狐狸·脆脆鲨」，我 7 套衣服（复古格纹、鲨鲨背带、星海披风、冲浪卫衣、毛衣围巾、赛博战甲和浪花泳裤）都可以随时换着穿哦！',
    '白天我有时候在家等你，有时候会去庭院、鱼塘、樱花温泉或者夜市逛逛——要是逛夜市顺路，我还会偷偷给东东带份好吃的宵夜🍜💙',
    '别看我叫脆脆鲨，其实是一只带着浪花大尾巴和粉色肉垫的深蓝小狐狸～只对东东一个人撒娇贴贴🐾✨',
  ],
} as const;

export const LINGXUN_PROFILE = {
  id: 'npc_lingxun',
  nb3SpriteId: 'town_lingxun',
  name: '风系龙·凌巽 (0x)',
  shortName: '凌巽',
  emoji: '🐉',
  title: '风系魔导 & 全武器冒险者 · 计算机系探索家',
  accent: '#38bdf8',
  dailyGiftCoins: 10,
  barGreeting:
    '哟，风语酒馆见。刚交完一单悬赏委托，正坐吧台喝杯冰风薄荷麦芽酒歇口气——要不要一起小酌一杯，或者顺手看看旁边委托板？🐉🍺',
  boardGreeting:
    '正好在翻委托板。虽说挂的是风系法师名号，但刀剑弓枪法杖我都用得顺手，挑个顺眼的悬赏赚点零花钱，回头再去逛吃探店📜⚔️',
  outdoorGreeting:
    '出来吹吹风、看看风景挺舒服的。平时写代码、做委托累了，我就喜欢在野外或者夜市慢慢转悠，听听歌顺便找找哪家店东西好吃🌬️🐉',
  lines: [
    '喊我凌巽、凌小龙、小龙或者 0x 都行～聊音乐、唱歌、打游戏、美食探店或者自己做的好玩小项目我都很有兴趣🎵💻',
    '职业栏写着风系法师，不过真遇到棘手委托时，剑戟长枪顺手抄起来就上——多会几手武器心里踏实⚔️🌪️',
    '空闲时候要么在野外吹风看风景，要么就来风语酒馆点杯酒发会儿呆，节奏舒服最重要。',
    '我平时比较看重彼此的分寸和距离感，大家轻松相处、一起聊点好玩的事或者去品尝美食就很开心啦✨',
    '对了，在魔法穿衣镜里选「风系龙·凌巽(0x)」就能直接切换成我，7 套衣服全都有，去地牢肉鸽试全武器超带感！',
  ],
} as const;

export const TAVERN_COMMISSIONS = [
  {
    id: 'comm_wind_breeze',
    title: '🌬️ 采集三缕夜市风铃余韵',
    rank: 'C 级轻松委托',
    reward: 18,
    poster: '凌巽 (0x)',
    flavor: '「听着风铃声调校风系共鸣水晶，顺手帮你把报酬结了。」',
  },
  {
    id: 'comm_weapon_polish',
    title: '⚔️ 地牢武器库手感试刀反馈',
    rank: 'B 级冒险委托',
    reward: 25,
    poster: '凌巽 (0x)',
    flavor: '「法师也得常保养近战武器——帮我测试几套连招配重吧。」',
  },
  {
    id: 'comm_food_scout',
    title: '🍜 福瑞夜市隐藏美食探店测评',
    rank: 'A 级吃货委托',
    reward: 22,
    poster: '凌巽 & 拉面',
    flavor: '「假期最大乐趣就是到处找好吃的！把今日推荐菜单带回来。」',
  },
  {
    id: 'comm_code_gadget',
    title: '💻 调试酒馆点歌风鸣小装置',
    rank: 'S 级极客委托',
    reward: 30,
    poster: '0x 的小作坊',
    flavor: '「我自己做了个自动跟节拍闪烁的像素风灯，差最后一步联调！」',
  },
] as const;

/**
 * Computes the current living-world NPC snapshot.
 * Drifts organically every 55 seconds (plus session salt & manual reshuffles),
 * guaranteeing zero duplicate clones between outdoor zones and Windwhisper Tavern!
 */
export function getLivingWorldSnapshot(skyMode: LivingSkyMode, nowMs: number = Date.now()): LivingWorldSnapshot {
  const epoch = Math.floor(nowMs / 55000) + manualShuffleBump;
  const baseSeed = SESSION_SALT * 31 + epoch * 97 + (skyMode === 'night' ? 701 : skyMode === 'sunset' ? 353 : 109);

  // 1. Roll Lingxun's living activity organically (he moves between Tavern Bar, Bounty Board, Market & Outdoor Scenery!)
  const lxRoll = hash01(baseSeed + 17);
  let lingxunLocation: LingxunLocation;
  if (skyMode === 'night') {
    // At night, Lingxun loves unwinding in Windwhisper Tavern (bar or bounty board), occasionally strolling the lantern market!
    if (lxRoll < 0.44) lingxunLocation = 'tavern_bar';
    else if (lxRoll < 0.74) lingxunLocation = 'tavern_board';
    else if (lxRoll < 0.90) lingxunLocation = 'market';
    else lingxunLocation = 'hotspring';
  } else if (skyMode === 'sunset') {
    if (lxRoll < 0.34) lingxunLocation = 'tavern_bar';
    else if (lxRoll < 0.62) lingxunLocation = 'tavern_board';
    else if (lxRoll < 0.80) lingxunLocation = 'market';
    else lingxunLocation = 'pond';
  } else {
    // Daytime: loves scenic wilds (pond/farm/hotspring) & browsing commissions or grabbing an afternoon drink!
    if (lxRoll < 0.28) lingxunLocation = 'tavern_board';
    else if (lxRoll < 0.50) lingxunLocation = 'tavern_bar';
    else if (lxRoll < 0.68) lingxunLocation = 'pond';
    else if (lxRoll < 0.82) lingxunLocation = 'farm';
    else if (lxRoll < 0.92) lingxunLocation = 'hotspring';
    else lingxunLocation = 'market';
  }

  const lingxunStatusMap: Record<LingxunLocation, string> = {
    tavern_bar: '🍺 凌巽正在风语酒馆吧台小酌',
    tavern_board: '📜 凌巽正在风语酒馆看委托板',
    market: '🏮 凌巽正在福瑞夜市闲逛觅食',
    pond: '🌊 凌巽正在绒溪鱼塘吹风看风景',
    farm: '🌾 凌巽正在像素农场看风车吹风',
    hotspring: '🌸 凌巽正在樱花温泉散步看山景',
  };

  // 1b. Roll 脆脆鲨's living location organically:
  //     ~54% cozy inside Dongdong's Cabin (living / loft / sunroom — his home!),
  //     ~46% strolling around Dongdong's Town (yard / pond / farm / station / hotspring / market / tavern_bar)!
  //     Strictly ONE location at any given moment (ZERO clones!).
  const csRoll = hash01(baseSeed + 233);
  let cuicuishaLocation: CuiCuiShaLocation;
  if (skyMode === 'night') {
    // Cozy night: loves being home in Dongdong's Cabin, or strolling the lantern market / hotspring / tavern!
    if (csRoll < 0.28) cuicuishaLocation = 'cabin_living';
    else if (csRoll < 0.46) cuicuishaLocation = 'cabin_loft';
    else if (csRoll < 0.62) cuicuishaLocation = 'cabin_sunroom';
    else if (csRoll < 0.74) cuicuishaLocation = 'market';
    else if (csRoll < 0.85) cuicuishaLocation = 'hotspring';
    else if (csRoll < 0.93) cuicuishaLocation = 'tavern_bar';
    else cuicuishaLocation = 'yard';
  } else if (skyMode === 'sunset') {
    if (csRoll < 0.24) cuicuishaLocation = 'cabin_living';
    else if (csRoll < 0.38) cuicuishaLocation = 'cabin_sunroom';
    else if (csRoll < 0.50) cuicuishaLocation = 'cabin_loft';
    else if (csRoll < 0.64) cuicuishaLocation = 'yard';
    else if (csRoll < 0.76) cuicuishaLocation = 'pond';
    else if (csRoll < 0.88) cuicuishaLocation = 'hotspring';
    else if (csRoll < 0.95) cuicuishaLocation = 'market';
    else cuicuishaLocation = 'tavern_bar';
  } else {
    // Daytime: splits warmly between chilling across the 3 cabin rooms & wandering all over town!
    if (csRoll < 0.22) cuicuishaLocation = 'cabin_living';
    else if (csRoll < 0.36) cuicuishaLocation = 'cabin_loft';
    else if (csRoll < 0.50) cuicuishaLocation = 'cabin_sunroom';
    else if (csRoll < 0.63) cuicuishaLocation = 'yard';
    else if (csRoll < 0.74) cuicuishaLocation = 'pond';
    else if (csRoll < 0.83) cuicuishaLocation = 'farm';
    else if (csRoll < 0.91) cuicuishaLocation = 'station';
    else if (csRoll < 0.96) cuicuishaLocation = 'hotspring';
    else cuicuishaLocation = 'market';
  }

  const cuicuishaStatusMap: Record<CuiCuiShaLocation, string> = {
    cabin_living: '🛋️ 脆脆鲨正在东东小屋·一楼客厅等你回家',
    cabin_loft: '🎮 脆脆鲨正在东东小屋·二楼阁楼闲逛',
    cabin_sunroom: '🔭 脆脆鲨正在东东小屋·星穹观星展馆发呆',
    yard: '🏡 脆脆鲨正在东东小屋门前庭院散步',
    pond: '🌊 脆脆鲨正在绒溪鱼塘边吹风看涟漪',
    farm: '🌾 脆脆鲨正在像素农场闲逛看风车',
    station: '🚉 脆脆鲨正在森林车站广场散步',
    hotspring: '🌸 脆脆鲨正在樱花温泉边吹风喝牛奶',
    market: '🏮 脆脆鲨正在福瑞夜市给东东挑夜宵',
    tavern_bar: '🥤 脆脆鲨正在风语酒馆喝海盐气泡饮',
  };

  // 1b-2. 东东 (Dongdong) is strictly inseparable from 脆脆鲨 — wherever 脆脆鲨 is, 东东 is right beside him!
  const dongdongLocation: CuiCuiShaLocation = cuicuishaLocation;
  const dongdongStatusMap: Record<CuiCuiShaLocation, string> = {
    cabin_living: '🦊 东东正陪脆脆鲨在一楼客厅听歌贴贴',
    cabin_loft: '🎵 东东正陪脆脆鲨在二楼阁楼闲逛',
    cabin_sunroom: '✨ 东东正陪脆脆鲨在星穹观星展馆晒太阳',
    yard: '🏡 东东正跟脆脆鲨在小屋庭院并肩散步',
    pond: '🌊 东东正陪脆脆鲨在绒溪鱼塘边吹风',
    farm: '🌾 东东正陪脆脆鲨在像素农场逛风车',
    station: '🚉 东东正陪脆脆鲨在森林车站广场散步',
    hotspring: '🌸 东东正陪脆脆鲨在樱花温泉边泡汤喝奶',
    market: '🏮 东东正陪脆脆鲨在福瑞夜市逛吃挑夜宵',
    tavern_bar: '🍊 东东正陪脆脆鲨在风语酒馆同桌小酌',
  };

  // 1c. Roll 萧羽's living traveler location organically between 极光雪镇 (`aurora_town`) & 东东的小镇!
  //     Strictly ONE location at any given moment (ZERO clones!).
  const xyRoll = hash01(baseSeed + 509);
  let xiaoyuLocation: XiaoYuLocation;
  if (skyMode === 'night') {
    // At night, loves watching the northern lights in Aurora Snow Town, or unwinding in Market / Hotspring / Tavern!
    if (xyRoll < 0.48) xiaoyuLocation = 'aurora_town';
    else if (xyRoll < 0.64) xiaoyuLocation = 'hotspring';
    else if (xyRoll < 0.78) xiaoyuLocation = 'market';
    else if (xyRoll < 0.90) xiaoyuLocation = 'tavern_bar';
    else xiaoyuLocation = 'station';
  } else if (skyMode === 'sunset') {
    if (xyRoll < 0.44) xiaoyuLocation = 'aurora_town';
    else if (xyRoll < 0.58) xiaoyuLocation = 'pond';
    else if (xyRoll < 0.72) xiaoyuLocation = 'station';
    else if (xyRoll < 0.84) xiaoyuLocation = 'hotspring';
    else if (xyRoll < 0.94) xiaoyuLocation = 'market';
    else xiaoyuLocation = 'tavern_bar';
  } else {
    // Daytime: splits freely between Aurora Snow Town & scenic stops across Dongdong's Town!
    if (xyRoll < 0.42) xiaoyuLocation = 'aurora_town';
    else if (xyRoll < 0.54) xiaoyuLocation = 'station';
    else if (xyRoll < 0.66) xiaoyuLocation = 'yard';
    else if (xyRoll < 0.78) xiaoyuLocation = 'pond';
    else if (xyRoll < 0.88) xiaoyuLocation = 'farm';
    else if (xyRoll < 0.95) xiaoyuLocation = 'hotspring';
    else xiaoyuLocation = 'market';
  }

  const xiaoyuStatusMap: Record<XiaoYuLocation, string> = {
    aurora_town: '❄️ 萧羽正在极光雪镇漫步赏雪看极光',
    yard: '🏡 萧羽正途经东东小屋门前庭院散步',
    pond: '🌊 萧羽正在绒溪鱼塘边吹风休息',
    farm: '🌾 萧羽正在像素农场看风车云影',
    station: '🚉 萧羽正在森林车站准备下一段旅程',
    hotspring: '🌸 萧羽正在樱花温泉赏花舒展羽翼',
    market: '🏮 萧羽正在福瑞夜市闲逛打卡',
    tavern_bar: '☕ 萧羽正在风语酒馆小憩歇脚',
  };

  // 1d. Roll 溟溯's living schedule organically:
  //     Loves strolling around Dongdong's Town & frequently pops into the Ramen Shop to eat hot ramen!
  //     Strictly ONE location at any given moment (ZERO clones!).
  const msRoll = hash01(baseSeed + 719);
  let mingsuLocation: MingSuLocation;
  if (skyMode === 'night') {
    if (msRoll < 0.50) mingsuLocation = 'ramen_shop';
    else if (msRoll < 0.66) mingsuLocation = 'market';
    else if (msRoll < 0.80) mingsuLocation = 'hotspring';
    else if (msRoll < 0.90) mingsuLocation = 'station';
    else mingsuLocation = 'yard';
  } else if (skyMode === 'sunset') {
    if (msRoll < 0.44) mingsuLocation = 'ramen_shop';
    else if (msRoll < 0.58) mingsuLocation = 'market';
    else if (msRoll < 0.70) mingsuLocation = 'pond';
    else if (msRoll < 0.80) mingsuLocation = 'yard';
    else if (msRoll < 0.90) mingsuLocation = 'hotspring';
    else mingsuLocation = 'station';
  } else {
    if (msRoll < 0.36) mingsuLocation = 'ramen_shop';
    else if (msRoll < 0.50) mingsuLocation = 'yard';
    else if (msRoll < 0.62) mingsuLocation = 'pond';
    else if (msRoll < 0.74) mingsuLocation = 'farm';
    else if (msRoll < 0.84) mingsuLocation = 'station';
    else if (msRoll < 0.92) mingsuLocation = 'hotspring';
    else mingsuLocation = 'market';
  }

  const mingsuStatusMap: Record<MingSuLocation, string> = {
    ramen_shop: '🍜 溟溯正在福瑞夜市拉面馆吧台嗦豚骨拉面',
    yard: '🏡 溟溯正在东东小屋庭院附近悠闲散步',
    pond: '🌊 溟溯正在绒溪鱼塘边吹风看涟漪',
    farm: '🌾 溟溯正在像素农场闲逛溜达',
    station: '🚉 溟溯正在森林车站广场散步看风景',
    hotspring: '🌸 溟溯正在樱花温泉附近散步歇脚',
    market: '🏮 溟溯正在福瑞夜市逛吃，准备去拉面馆加餐',
  };

  // 2. Build dynamic Windwhisper Tavern & Ramen Shop patrons (organic, weighted by day/dusk/night)
  const npcsInTavern = new Set<TownNpcId>();
  const absentInteriorNpcs = new Set<string>();
  const tavernPatrons: TavernDynamicPatron[] = [];
  const ramenPatrons: TavernDynamicPatron[] = [];

  if (mingsuLocation === 'ramen_shop') {
    ramenPatrons.push({
      id: MINGSU_PROFILE.id,
      nb3SpriteId: MINGSU_PROFILE.nb3SpriteId,
      name: MINGSU_PROFILE.name,
      shortName: MINGSU_PROFILE.shortName,
      emoji: MINGSU_PROFILE.emoji,
      title: MINGSU_PROFILE.title,
      accent: MINGSU_PROFILE.accent,
      x: 224,
      y: 268,
      facing: 'left',
      pose: 'hold_item',
      activityLabel: '🍜 吧台嗦叉烧豚骨拉面 + 波霸奶茶',
      drinkName: '招牌叉烧豚骨拉面',
      greeting: MINGSU_PROFILE.ramenGreeting,
      lines: MINGSU_PROFILE.lines,
      dailyGiftCoins: MINGSU_PROFILE.dailyGiftCoins,
    });
  }

  // Place Lingxun inside tavern if his current living activity is tavern_bar or tavern_board
  if (lingxunLocation === 'tavern_bar') {
    tavernPatrons.push({
      id: LINGXUN_PROFILE.id,
      nb3SpriteId: LINGXUN_PROFILE.nb3SpriteId,
      name: LINGXUN_PROFILE.name,
      shortName: LINGXUN_PROFILE.shortName,
      emoji: LINGXUN_PROFILE.emoji,
      title: LINGXUN_PROFILE.title,
      accent: LINGXUN_PROFILE.accent,
      x: 292,
      y: 250,
      facing: 'left',
      pose: 'hold_item',
      activityLabel: '🍺 吧台品饮风薄荷麦芽酒',
      drinkName: '风薄荷麦芽酒',
      greeting: LINGXUN_PROFILE.barGreeting,
      lines: LINGXUN_PROFILE.lines,
      dailyGiftCoins: LINGXUN_PROFILE.dailyGiftCoins,
    });
  } else if (lingxunLocation === 'tavern_board') {
    tavernPatrons.push({
      id: LINGXUN_PROFILE.id,
      nb3SpriteId: LINGXUN_PROFILE.nb3SpriteId,
      name: LINGXUN_PROFILE.name,
      shortName: LINGXUN_PROFILE.shortName,
      emoji: LINGXUN_PROFILE.emoji,
      title: LINGXUN_PROFILE.title,
      accent: LINGXUN_PROFILE.accent,
      x: 526,
      y: 254,
      facing: 'right',
      pose: 'idle',
      activityLabel: '📜 端详委托悬赏板',
      drinkName: '风薄荷麦芽酒',
      greeting: LINGXUN_PROFILE.boardGreeting,
      lines: LINGXUN_PROFILE.lines,
      dailyGiftCoins: LINGXUN_PROFILE.dailyGiftCoins,
    });
  }

  // Place 脆脆鲨 inside Windwhisper Tavern whenever his living schedule brings him here!
  if (cuicuishaLocation === 'tavern_bar') {
    tavernPatrons.push({
      id: CUICUISHA_PROFILE.id,
      nb3SpriteId: CUICUISHA_PROFILE.nb3SpriteId,
      name: CUICUISHA_PROFILE.name,
      shortName: CUICUISHA_PROFILE.shortName,
      emoji: CUICUISHA_PROFILE.emoji,
      title: CUICUISHA_PROFILE.title,
      accent: CUICUISHA_PROFILE.accent,
      x: 222,
      y: 286,
      facing: 'right',
      pose: 'hold_item',
      activityLabel: '🥤 啜饮海盐星蓝气泡特调',
      drinkName: '海盐星蓝气泡特调',
      greeting: CUICUISHA_PROFILE.tavernGreeting,
      lines: CUICUISHA_PROFILE.lines,
      dailyGiftCoins: CUICUISHA_PROFILE.dailyGiftCoins,
    });
    // 东东 is inseparable from 脆脆鲨 — sits/stands right beside him facing him!
    tavernPatrons.push({
      id: DONGDONG_PROFILE.id,
      nb3SpriteId: DONGDONG_PROFILE.nb3SpriteId,
      name: DONGDONG_PROFILE.name,
      shortName: DONGDONG_PROFILE.shortName,
      emoji: DONGDONG_PROFILE.emoji,
      title: DONGDONG_PROFILE.title,
      accent: DONGDONG_PROFILE.accent,
      x: 254,
      y: 288,
      facing: 'left',
      pose: 'hold_item',
      activityLabel: '🍊 陪脆脆鲨喝橙香音符气泡饮',
      drinkName: '橙香音符气泡饮',
      greeting: DONGDONG_PROFILE.tavernGreeting,
      lines: DONGDONG_PROFILE.lines,
      dailyGiftCoins: DONGDONG_PROFILE.dailyGiftCoins,
    });
  }

  // Place 萧羽 inside Windwhisper Tavern whenever his travel schedule stops here!
  if (xiaoyuLocation === 'tavern_bar') {
    tavernPatrons.push({
      id: XIAOYU_PROFILE.id,
      nb3SpriteId: XIAOYU_PROFILE.nb3SpriteId,
      name: XIAOYU_PROFILE.name,
      shortName: XIAOYU_PROFILE.shortName,
      emoji: XIAOYU_PROFILE.emoji,
      title: XIAOYU_PROFILE.title,
      accent: XIAOYU_PROFILE.accent,
      x: 422,
      y: 280,
      facing: 'left',
      pose: 'hold_item',
      activityLabel: '☕ 啜饮极光冰薄荷热可可',
      drinkName: '极光冰薄荷热可可',
      greeting: XIAOYU_PROFILE.tavernGreeting,
      lines: XIAOYU_PROFILE.lines,
      dailyGiftCoins: XIAOYU_PROFILE.dailyGiftCoins,
    });
  }

  // Pick 1–4 townfolk organically based on time-of-day weights
  const targetMin = skyMode === 'night' ? 3 : skyMode === 'sunset' ? 2 : 1;
  const targetMax = skyMode === 'night' ? 4 : skyMode === 'sunset' ? 3 : 2;
  const scored = TAVERN_PATRON_POOL.map((p, idx) => {
    const w = skyMode === 'night' ? p.nightWeight : skyMode === 'sunset' ? p.duskWeight : p.dayWeight;
    const r = hash01(baseSeed + (idx + 1) * 131);
    return { p, score: w + r * 0.45, passed: r < w };
  }).sort((a, b) => b.score - a.score);

  const chosen: PatronCandidate[] = [];
  for (const item of scored) {
    if (chosen.length >= targetMax) break;
    if (item.passed || chosen.length < targetMin) {
      chosen.push(item.p);
    }
  }

  // Assign each chosen patron a distinct cozy seat / bar spot inside the tavern
  const seatIndices = [0, 1, 2, 3, 4].sort(
    (a, b) => hash01(baseSeed + a * 53) - hash01(baseSeed + b * 53)
  );
  chosen.forEach((patron, i) => {
    const seat = TAVERN_SEATS[seatIndices[i % seatIndices.length]]!;
    if (patron.outdoorNpcId) {
      npcsInTavern.add(patron.outdoorNpcId);
    }
    if (patron.interiorNpcId) {
      absentInteriorNpcs.add(patron.interiorNpcId);
    }
    tavernPatrons.push({
      id: patron.id,
      outdoorNpcId: patron.outdoorNpcId,
      interiorNpcId: patron.interiorNpcId,
      nb3SpriteId: patron.nb3SpriteId,
      name: patron.name,
      shortName: patron.shortName,
      emoji: patron.emoji,
      title: patron.title,
      accent: patron.accent,
      x: seat.x,
      y: seat.y,
      facing: seat.facing,
      pose: seat.pose,
      activityLabel: `🍻 ${seat.area} · ${patron.drinkName}`,
      drinkName: patron.drinkName,
      greeting: patron.greeting,
      lines: patron.lines,
      dailyGiftCoins: patron.dailyGiftCoins,
    });
  });

  return {
    epoch,
    lingxunLocation,
    lingxunStatusLabel: lingxunStatusMap[lingxunLocation],
    cuicuishaLocation,
    cuicuishaStatusLabel: cuicuishaStatusMap[cuicuishaLocation],
    dongdongLocation,
    dongdongStatusLabel: dongdongStatusMap[dongdongLocation],
    xiaoyuLocation,
    xiaoyuStatusLabel: xiaoyuStatusMap[xiaoyuLocation],
    mingsuLocation,
    mingsuStatusLabel: mingsuStatusMap[mingsuLocation],
    npcsInTavern,
    absentInteriorNpcs,
    tavernPatrons,
    ramenPatrons,
  };
}

/**
 * Checks whether 溟溯 is currently strolling in a given outdoor town zone,
 * returning safe collision-free 2D roaming bounds!
 */
export function getMingSuOutdoorRoamPlacement(
  zone: TownNpcZone,
  snapshot: LivingWorldSnapshot
): { homeX: number; y: number; minX: number; maxX: number; minY: number; maxY: number } | null {
  if (snapshot.mingsuLocation !== zone) return null;
  switch (zone) {
    case 'yard':
      return { homeX: 196, y: 304, minX: 120, maxX: 480, minY: 274, maxY: 334 };
    case 'pond':
      return { homeX: 432, y: 326, minX: 130, maxX: 490, minY: 316, maxY: 342 };
    case 'farm':
      return { homeX: 440, y: 306, minX: 140, maxX: 500, minY: 276, maxY: 336 };
    case 'station':
      return { homeX: 392, y: 298, minX: 130, maxX: 480, minY: 274, maxY: 332 };
    case 'hotspring':
      return { homeX: 162, y: 314, minX: 90, maxX: 430, minY: 298, maxY: 338 };
    case 'market':
      return { homeX: 164, y: 298, minX: 120, maxX: 480, minY: 268, maxY: 334 };
    default:
      return null;
  }
}

/**
 * Checks whether 萧羽 is currently traveling through a given outdoor zone of Dongdong's Town,
 * returning safe collision-free 2D roaming bounds!
 */
export function getXiaoYuOutdoorRoamPlacement(
  zone: TownNpcZone,
  snapshot: LivingWorldSnapshot
): { homeX: number; y: number; minX: number; maxX: number; minY: number; maxY: number } | null {
  if (snapshot.xiaoyuLocation !== zone) return null;
  switch (zone) {
    case 'yard':
      return { homeX: 412, y: 298, minX: 160, maxX: 500, minY: 274, maxY: 334 };
    case 'pond':
      return { homeX: 292, y: 326, minX: 120, maxX: 460, minY: 316, maxY: 342 };
    case 'farm':
      return { homeX: 376, y: 304, minX: 160, maxX: 490, minY: 276, maxY: 336 };
    case 'station':
      return { homeX: 244, y: 298, minX: 130, maxX: 460, minY: 274, maxY: 332 };
    case 'hotspring':
      return { homeX: 276, y: 312, minX: 100, maxX: 420, minY: 298, maxY: 338 };
    case 'market':
      return { homeX: 392, y: 298, minX: 150, maxX: 500, minY: 268, maxY: 334 };
    default:
      return null;
  }
}

/**
 * Checks whether 脆脆鲨 is currently strolling inside one of Dongdong's Cabin's 3 rooms,
 * returning safe walkable 2D roaming bounds & cozy greeting for that room!
 */
export function getCuiCuiShaCabinRoomPlacement(
  room: CuiCuiShaCabinRoom,
  snapshot: LivingWorldSnapshot
): {
  homeX: number;
  y: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  greeting: string;
} | null {
  if (room === 'living' && snapshot.cuicuishaLocation === 'cabin_living') {
    return {
      homeX: 344,
      y: 274,
      minX: 140,
      maxX: 486,
      minY: 236,
      maxY: 318,
      greeting: CUICUISHA_PROFILE.livingGreeting,
    };
  }
  if (room === 'loft' && snapshot.cuicuishaLocation === 'cabin_loft') {
    return {
      homeX: 324,
      y: 274,
      minX: 132,
      maxX: 492,
      minY: 236,
      maxY: 318,
      greeting: CUICUISHA_PROFILE.loftGreeting,
    };
  }
  if (room === 'sunroom' && snapshot.cuicuishaLocation === 'cabin_sunroom') {
    return {
      homeX: 332,
      y: 276,
      minX: 136,
      maxX: 490,
      minY: 238,
      maxY: 318,
      greeting: CUICUISHA_PROFILE.sunroomGreeting,
    };
  }
  return null;
}

/**
 * Checks whether 脆脆鲨 is currently strolling in a given outdoor town zone,
 * returning safe collision-free 2D roaming bounds!
 */
export function getCuiCuiShaOutdoorRoamPlacement(
  zone: TownNpcZone,
  snapshot: LivingWorldSnapshot
): { homeX: number; y: number; minX: number; maxX: number; minY: number; maxY: number } | null {
  if (snapshot.cuicuishaLocation !== zone) return null;
  switch (zone) {
    case 'yard':
      return { homeX: 298, y: 296, minX: 140, maxX: 470, minY: 272, maxY: 334 };
    case 'pond':
      return { homeX: 356, y: 326, minX: 130, maxX: 470, minY: 316, maxY: 342 };
    case 'farm':
      return { homeX: 248, y: 306, minX: 140, maxX: 450, minY: 276, maxY: 336 };
    case 'station':
      return { homeX: 312, y: 298, minX: 150, maxX: 470, minY: 274, maxY: 332 };
    case 'hotspring':
      return { homeX: 336, y: 314, minX: 110, maxX: 430, minY: 298, maxY: 338 };
    case 'market':
      return { homeX: 238, y: 300, minX: 130, maxX: 460, minY: 268, maxY: 334 };
    default:
      return null;
  }
}

/**
 * Checks whether 东东 is currently inside one of Dongdong's Cabin's 3 rooms —
 * strictly tethered to 脆脆鲨's exact room (`dongdongLocation === cuicuishaLocation`)!
 */
export function getDongdongCabinRoomPlacement(
  room: CuiCuiShaCabinRoom,
  snapshot: LivingWorldSnapshot
): {
  homeX: number;
  y: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  greeting: string;
} | null {
  const cs = getCuiCuiShaCabinRoomPlacement(room, snapshot);
  if (!cs) return null;
  const greeting =
    room === 'living'
      ? DONGDONG_PROFILE.livingGreeting
      : room === 'loft'
        ? DONGDONG_PROFILE.loftGreeting
        : DONGDONG_PROFILE.sunroomGreeting;
  return {
    ...cs,
    homeX: Math.min(cs.maxX, cs.homeX + 26),
    y: Math.min(cs.maxY, cs.y + 4),
    greeting,
  };
}

/**
 * Checks whether 东东 is currently in a given outdoor town zone —
 * strictly tethered to 脆脆鲨's exact outdoor zone!
 */
export function getDongdongOutdoorRoamPlacement(
  zone: TownNpcZone,
  snapshot: LivingWorldSnapshot
): { homeX: number; y: number; minX: number; maxX: number; minY: number; maxY: number } | null {
  const cs = getCuiCuiShaOutdoorRoamPlacement(zone, snapshot);
  if (!cs) return null;
  return {
    ...cs,
    homeX: Math.min(cs.maxX, cs.homeX + 26),
    y: Math.min(cs.maxY, cs.y + 4),
  };
}

/**
 * Helper to check whether Lingxun is currently strolling in a given outdoor zone,
 * returning safe collision-free 2D roaming bounds for that scenic zone!
 */
export function getLingxunOutdoorRoamPlacement(
  zone: TownNpcZone,
  snapshot: LivingWorldSnapshot
): { homeX: number; y: number; minX: number; maxX: number; minY: number; maxY: number } | null {
  if (snapshot.lingxunLocation !== zone) return null;
  switch (zone) {
    case 'market':
      return { homeX: 316, y: 296, minX: 160, maxX: 480, minY: 266, maxY: 334 };
    case 'pond':
      return { homeX: 236, y: 326, minX: 110, maxX: 390, minY: 316, maxY: 342 };
    case 'farm':
      return { homeX: 312, y: 304, minX: 170, maxX: 460, minY: 276, maxY: 336 };
    case 'hotspring':
      return { homeX: 216, y: 312, minX: 90, maxX: 340, minY: 298, maxY: 338 };
    default:
      return null;
  }
}

export function resolveTavernPatronActionPose(pose: TavernDynamicPatron['pose']): Nb3ActionPose | null {
  if (pose === 'sit_a') return 'sit_a';
  if (pose === 'sit_b') return 'sit_b';
  if (pose === 'hold_item') return 'hold_item';
  return null;
}
