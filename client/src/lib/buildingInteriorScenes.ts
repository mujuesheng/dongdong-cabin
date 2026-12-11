/**
 * 🏠 Walkable Koi-Density Building Interiors Engine for 《东东的小屋》
 *
 * 6 Ultra-Detailed 640×360 (rendered at 2× native 1280×720) Enterable Interiors:
 *   1. `barn`                🌾 农场红谷仓内部 (returns to 'farm')
 *   2. `windmill`            🌬️ 农场风车塔内部 (returns to 'farm')
 *   3. `school_interior`     🏫 绒谷第一学园 · 教学楼教室 (returns to 'school')
 *   4. `zhaosheng_interior`  🏢 昭盛集团大楼 · 晶辉大堂 (returns to 'zhaosheng')
 *   5. `seaside_cafe`        ☕ 海獭阿浪小馆 · 咖啡馆内部 (returns to 'seaside')
 *   6. `lighthouse_interior` 🗼 星穹古灯塔 · 螺旋守夜厅 (returns to 'seaside')
 *
 * Strict Rules:
 *   • ZERO canvas blur anywhere — crisp 1px outlines, multi-tone pixel shading,
 *     and layered translucent alpha polygons for silky 60fps across all devices.
 *   • Strictly interior-exclusive bespoke Furry NPCs (8 unique sprites cached at 72×96).
 *   • Zero story spoilers, zero third-party game names.
 */

import type { CharacterConfig, PetConfig } from './character';
import type { ZoneCollisionMap } from './collision';
import type { SkyMode } from '../components/PixelCabinExterior';
import type { WorldBgmZone } from './worldBgm';
import { drawWorldPet, hash2d, px, rect, shadeHex } from './pixelRenderer';
import {
  drawInteractiveWorldCharacter,
  type WorldPlayerActionState,
} from './worldInteractions';
import { drawPetSpeechBubble } from './petEmotes';
import { drawPlayerEmote, type ActivePlayerEmote } from './playerEmotes';
import { addTownHoneyCoins, getTownHoneyCoins } from './townEconomy';

export type BuildingInteriorId =
  | 'barn'
  | 'windmill'
  | 'school_interior'
  | 'zhaosheng_interior'
  | 'seaside_cafe'
  | 'lighthouse_interior';

export type InteriorSpecialTriggerId =
  | 'school_story'
  | 'zhaosheng_story'
  | 'lighthouse_mystery';

export const INTERIOR_W = 640;
export const INTERIOR_H = 360;

// ============================================================================
// 1. Metadata, Hotspots, Exclusive NPCs & Collision Maps
// ============================================================================

export interface InteriorHotspotDef {
  readonly id: string;
  readonly emoji: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly subLabel: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tagX: number;
  readonly tagY: number;
  readonly walkX: number;
  readonly walkY: number;
  readonly accent: string;
  readonly kind: 'prop' | 'npc' | 'exit';
  readonly npcId?: string;
}

export interface InteriorNpcDef {
  readonly id: string;
  readonly buildingId: BuildingInteriorId;
  readonly name: string;
  readonly shortName: string;
  readonly emoji: string;
  readonly title: string;
  readonly x: number;
  readonly y: number;
  readonly facing: 'left' | 'right';
  readonly accent: string;
  readonly dailyGiftCoins: number;
  readonly greeting: string;
  readonly lines: readonly string[];
  readonly specialAction?: {
    readonly label: string;
    readonly specialId: InteriorSpecialTriggerId;
  };
}

export interface BuildingInteriorMeta {
  readonly id: BuildingInteriorId;
  readonly name: string;
  readonly shortName: string;
  readonly returnZoneLabel: string;
  readonly emoji: string;
  readonly bgHex: string;
  readonly borderClass: string;
  readonly accentHex: string;
  readonly bgmZone: WorldBgmZone;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly petSpawnX: number;
  readonly petSpawnY: number;
  readonly walkFloorMinY: number;
  readonly petLines: readonly string[];
  readonly welcomeToast: string;
}

export const BUILDING_INTERIOR_META: Readonly<Record<BuildingInteriorId, BuildingInteriorMeta>> = {
  barn: {
    id: 'barn',
    name: '农场红谷仓内部',
    shortName: '红谷仓',
    returnZoneLabel: '返回牧场农场',
    emoji: '🌾',
    bgHex: '#22130b',
    borderClass: 'md:border-amber-700/80',
    accentHex: '#f59e0b',
    bgmZone: 'farm',
    spawnX: 320,
    spawnY: 300,
    petSpawnX: 288,
    petSpawnY: 306,
    walkFloorMinY: 224,
    petLines: [
      '干草垛软乎乎的，闻起来有太阳的味道☀️',
      '哞～奶牛阿姨的铃铛好好听呀🐮',
      '小绵羊的毛茸茸耳朵一动一动的🐑',
      '刚挤的温热鲜奶一定超级香甜🥛',
      '母鸡窝里好像藏着暖暖的新鲜鸡蛋🥚',
    ],
    welcomeToast: '🌾 走进温暖的农场红谷仓！可以摸摸奶牛小羊、打奶油，或找花牛大婶「奶糖」聊天🐮',
  },
  windmill: {
    id: 'windmill',
    name: '农场风车塔内部',
    shortName: '风车塔',
    returnZoneLabel: '返回牧场农场',
    emoji: '🌬️',
    bgHex: '#1b1612',
    borderClass: 'md:border-amber-600/75',
    accentHex: '#fbbf24',
    bgmZone: 'farm',
    spawnX: 320,
    spawnY: 300,
    petSpawnX: 288,
    petSpawnY: 306,
    walkFloorMinY: 224,
    petLines: [
      '头顶的木头大齿轮咔哒咔哒转个不停⚙️',
      '窗外风车大叶片呼呼扫过蓝天呢🌬️',
      '空气里飘着淡淡的麦香和面粉雾气🌾',
      '风伯爷爷的黄铜护目镜亮晶晶的🐐',
      '石磨转起来好有节奏感呀～✨',
    ],
    welcomeToast: '🌬️ 踏入农场风车塔！听听巨型木齿轮的节拍，转动石磨磨小麦，或向山羊技师「风伯」讨教机械心得⚙️',
  },
  school_interior: {
    id: 'school_interior',
    name: '绒谷第一学园 · 教学楼教室',
    shortName: '学园教室',
    returnZoneLabel: '返回第一学园',
    emoji: '🏫',
    bgHex: '#161b26',
    borderClass: 'md:border-sky-600/75',
    accentHex: '#38bdf8',
    bgmZone: 'living',
    spawnX: 500,
    spawnY: 282,
    petSpawnX: 468,
    petSpawnY: 290,
    walkFloorMinY: 224,
    petLines: [
      '白窗帘被微风吹得轻轻飘起来啦🌬️',
      '阳光里亮晶晶的粉笔灰像小星星✨',
      '主人坐进课桌温习的样子超认真📖',
      '米粒抱着的书堆得比耳朵还高呢🐹',
      '课间去接杯温开水润润喉吧💧',
    ],
    welcomeToast: '🏫 来到明亮的教学楼教室！可以在黑板画简笔画、坐课桌温习，或找柴犬学委「周明」与仓鼠「米粒」聊聊📚',
  },
  zhaosheng_interior: {
    id: 'zhaosheng_interior',
    name: '昭盛集团大楼 · 晶辉大堂',
    shortName: '晶辉大堂',
    returnZoneLabel: '返回昭盛广场',
    emoji: '🏢',
    bgHex: '#0f1224',
    borderClass: 'md:border-violet-500/75',
    accentHex: '#38bdf8',
    bgmZone: 'market',
    spawnX: 320,
    spawnY: 300,
    petSpawnX: 288,
    petSpawnY: 306,
    walkFloorMinY: 224,
    petLines: [
      '头顶的水晶大吊灯像洒满星尘一样闪耀✨',
      '中间那个全息光影徽章一直在缓缓旋转呢💠',
      '大理石地板亮得都能照出我的小爪子🐾',
      '现磨黑巧美式飘来香醇的烘焙气息☕',
      '电梯楼层数字一直在叮咚跳动耶🛗',
    ],
    welcomeToast: '🏢 步入昭盛集团「晶辉大堂」！轻触全息徽章、在咖啡吧品尝美式，或与前台白猫「林汐」打个招呼✨',
  },
  seaside_cafe: {
    id: 'seaside_cafe',
    name: '海獭阿浪小馆 · 咖啡馆内部',
    shortName: '海景咖啡馆',
    returnZoneLabel: '返回绒海海滨',
    emoji: '☕',
    bgHex: '#13202a',
    borderClass: 'md:border-cyan-500/75',
    accentHex: '#22d3ee',
    bgmZone: 'pond',
    spawnX: 320,
    spawnY: 300,
    petSpawnX: 288,
    petSpawnY: 306,
    walkFloorMinY: 224,
    petLines: [
      '窗外碧蓝海浪一波一波闪着碎金🌊',
      '海玻璃风铃叮叮当当的，好治愈🎐',
      '甜点柜里的黄油可颂香得我直流口水🥐',
      '黑胶唱机正放着慵懒的海风爵士乐🎵',
      '珠珠头顶的厨师贝雷帽软萌软萌的🦭',
    ],
    welcomeToast: '☕ 欢迎光临海獭阿浪小馆！来吧台细品海盐焦糖拿铁、随黑胶爵士摇摆，或找海豹学徒「珠珠」聊聊甜点🥐',
  },
  lighthouse_interior: {
    id: 'lighthouse_interior',
    name: '星穹古灯塔 · 螺旋守夜厅',
    shortName: '古灯塔内部',
    returnZoneLabel: '返回绒海海滨',
    emoji: '🗼',
    bgHex: '#0c1526',
    borderClass: 'md:border-amber-500/75',
    accentHex: '#fbbf24',
    bgmZone: 'hotspring',
    spawnX: 320,
    spawnY: 300,
    petSpawnX: 288,
    petSpawnY: 306,
    walkFloorMinY: 224,
    petLines: [
      '塔顶透镜洒下的金色光束缓缓扫过石墙呢🔦',
      '海图桌上的铜罗盘正发着温暖微光🧭',
      '透过黄铜望远镜能望见雾海远方的星光🔭',
      '老海鸥船长的风暴提灯看起来很有故事🕊️',
      '守夜扶手椅暖洋洋的，听着海涛声好安心🌊',
    ],
    welcomeToast: '🗼 登上星穹古灯塔守夜厅！翻阅《雾海守夜人航海志》或向老海鸥船长「白帆」打听雾海传说🧭',
  },
};

export const BUILDING_INTERIOR_NPCS: Readonly<Record<BuildingInteriorId, readonly InteriorNpcDef[]>> = {
  barn: [
    {
      id: 'npc_naitang',
      buildingId: 'barn',
      name: '花牛大婶「奶糖」',
      shortName: '奶糖',
      emoji: '🐮',
      title: '红谷仓首席牧场管家',
      x: 448,
      y: 266,
      facing: 'left',
      accent: '#f59e0b',
      dailyGiftCoins: 6,
      greeting: '哞哈哈～小客人来啦！刚摇好的晨露鲜奶还冒着热气呢，快进谷仓暖和暖和！',
      lines: [
        '哞～左下角的干草垛今早刚晒透太阳，躺上去软绵绵的，最适合午后打个盹啦！',
        '栏里的黑白花牛和卷毛小羊最爱被人挠下巴，你去摸摸它们，保准乐得直甩尾巴！',
        '旁边木桶刚接满新鲜牛乳，试试搅一搅打发奶油，每天还能赚点牧场零花蜜罐币呢🍯',
        '架子上的小母鸡可勤快了，咯咯哒一叫，就又多了一颗热乎乎的草鸡蛋～',
      ],
    },
  ],
  windmill: [
    {
      id: 'npc_fengbo',
      buildingId: 'windmill',
      name: '山羊老技师「风伯」',
      shortName: '风伯',
      emoji: '🐐',
      title: '风车塔首席机械匠师',
      x: 468,
      y: 266,
      facing: 'left',
      accent: '#fbbf24',
      dailyGiftCoins: 6,
      greeting: '咩呵呵～听见这木齿咬合的节奏没？每转一圈，都是山谷清风写给小麦的情诗！',
      lines: [
        '这座风车塔的橡木伞齿轮我保养了三十年，涂上蜂蜡之后顺滑得像丝绸一样⚙️',
        '来试试推一推中间的青石磨盘！新磨出的金色面粉细得像云雾，做吐司香极了！',
        '从那扇拱形高窗望出去，整片绒谷田野与旋转风帆尽收眼底，烦恼一吹就散🌬️',
        '累了就坐面粉袋旁边的橡木长凳歇会儿，听着齿轮滴答声，心一下子就静下来了。',
      ],
    },
  ],
  school_interior: [
    {
      id: 'npc_zhouming',
      buildingId: 'school_interior',
      name: '学委柴犬「周明」',
      shortName: '周明',
      emoji: '🐕',
      title: '高三(1)班学习委员',
      x: 194,
      y: 254,
      facing: 'right',
      accent: '#38bdf8',
      dailyGiftCoins: 6,
      greeting: '早安同学！今天的黑板值日刚擦得一尘不染，笔记和圆规都已经摆整齐啦！',
      lines: [
        '高三冲刺阶段最重要的是稳住心态——每天扎实弄懂两道压轴大题，就赢过昨天的自己！',
        '前面那张空课桌擦得干干净净，你可以坐下来静心温习，也可以随时重温学园篇章📖',
        '讲台黑板右侧留了涂鸦角，课间放松时画只小狐狸简笔画，大家看了都会会心一笑🦊',
        '别忘了劳逸结合呀，走廊饮水机里常备着温开水，喝一口再继续加油！',
      ],
    },
    {
      id: 'npc_mili',
      buildingId: 'school_interior',
      name: '图书管理员仓鼠「米粒」',
      shortName: '米粒',
      emoji: '🐹',
      title: '教室图书角小小管理员',
      x: 416,
      y: 256,
      facing: 'left',
      accent: '#fbbf24',
      dailyGiftCoins: 6,
      greeting: '吱吱～小心脚下！我刚把新借来的几何习题册和课外散文集搬回来整理好啦📚',
      lines: [
        '阳光穿过白窗帘照在书页上的时候，连最难的立体几何辅助线都变得温柔起来了呢✨',
        '我偷偷在每本借阅卡背面都盖了一枚小小松果印章，希望借书的同学都能好运连连！',
        '听说在课桌上认真自习满十分钟，心情会像刚晒过的棉被一样踏实～',
        '要是口渴了就去靠墙饮水机接杯温水吧，我颊囊里可不敢藏水，只能藏瓜子，嘻嘻🐹',
      ],
    },
  ],
  zhaosheng_interior: [
    {
      id: 'npc_linxi',
      buildingId: 'zhaosheng_interior',
      name: '前台礼仪白猫「林汐」',
      shortName: '林汐',
      emoji: '🐱',
      title: '昭盛集团晶辉大堂首席礼仪',
      x: 414,
      y: 248,
      facing: 'left',
      accent: '#c084fc',
      dailyGiftCoins: 8,
      greeting: '您好，欢迎莅临昭盛集团晶辉大堂✨请问需要为您预约来访登记，还是先来一杯手冲美式？',
      lines: [
        '中央的全息集团徽章采用最新浮空光影投影，轻轻触碰底座就会绽放青金星芒哦💠',
        '左侧丝绒等候区视野极佳，落座稍歇片刻，也能由此直接步入昭盛专属故事章节🎬',
        '右侧行政咖啡吧全天候供应现磨黑巧美式，香气醇厚却不苦涩，推荐您品尝一下☕',
        '电梯间正在高速运行中，顶层观景廊今天天气晴朗，能俯瞰整片绒海金融港！',
      ],
    },
    {
      id: 'npc_chenrui',
      buildingId: 'zhaosheng_interior',
      name: '大堂安保杜宾「陈锐」',
      shortName: '陈锐',
      emoji: '🐕',
      title: '昭盛大厦精锐礼宾安保队长',
      x: 196,
      y: 252,
      facing: 'right',
      accent: '#38bdf8',
      dailyGiftCoins: 6,
      greeting: '敬礼！晶辉大堂安防系统运转一切正常，贵宾请放心在馆内自由参观。',
      lines: [
        '这两台黄铜高速电梯每三秒刷新一次楼层状态，从 1 楼直达 36 层只需十几秒🛗',
        '我们安保队虽说平时表情严肃，但私下都很喜欢大堂右侧现磨咖啡的焦糖香气☕',
        '头顶的水晶吊灯共有三百六十枚光学切面，每天清晨都会由专人校准光折射角度✨',
        '若您想在大堂丝绒沙发稍作休息，请随意落座，有任何需要随时招呼我即可！',
      ],
    },
  ],
  seaside_cafe: [
    {
      id: 'npc_zhuzhu',
      buildingId: 'seaside_cafe',
      name: '甜点海豹学徒「珠珠」',
      shortName: '珠珠',
      emoji: '🦭',
      title: '海獭阿浪小馆元气烘焙学徒',
      x: 446,
      y: 254,
      facing: 'left',
      accent: '#22d3ee',
      dailyGiftCoins: 8,
      greeting: '嗷呜～欢迎光临海景小馆！刚出炉的黄油可颂还脆得掉渣，海盐焦糖拿铁也拉好花啦☕',
      lines: [
        '听见窗边海玻璃风铃的声音了吗？海风一吹，就像整片大海都在轻轻哼歌🎐',
        '快坐上吧台高脚凳尝尝招牌海盐焦糖拿铁吧！细细品味还有每日小馆福利蜜罐币哦🍯',
        '右边木架上的复古黑胶正播着海岸爵士，跟着节拍晃一晃，海鸥都在窗外拍翅膀呢🎵',
        '甜点柜里的浆果挞是我今天亲手刷的蜂蜜果胶，靠近闻一闻，甜滋滋的香气能治愈一切🥐',
      ],
    },
  ],
  lighthouse_interior: [
    {
      id: 'npc_baifan',
      buildingId: 'lighthouse_interior',
      name: '老海鸥船长「白帆」',
      shortName: '白帆',
      emoji: '🕊️',
      title: '星穹古灯塔老守夜人',
      x: 432,
      y: 266,
      facing: 'left',
      accent: '#fbbf24',
      dailyGiftCoins: 8,
      greeting: '哈哈，年轻的旅人！能爬上螺旋石阶来到守夜厅，看来你也被这束古灯塔的金光吸引啦🔦',
      lines: [
        '每隔六秒，头顶菲涅耳透镜就会扫过整片雾海——三十年来，它替迷途的归舟照亮了无数个夜。',
        '桌面上摊开的那本《雾海守夜人航海志》，记录着一段关于旧航标与海风回声的神秘往事🧭',
        '想看看雾海深处的灯火吗？去左后方那架黄铜望远镜前眺望一眼，偶尔能瞥见星光帆影🔭',
        '要是走累了，就在我的红丝绒守夜扶手椅里歇会儿，提灯暖烘烘的，海涛声是最好的摇篮曲。',
      ],
      specialAction: {
        label: '🗼 探索《雾海灯塔 · 守夜人回声》',
        specialId: 'lighthouse_mystery',
      },
    },
  ],
};

export const BUILDING_INTERIOR_COLLISIONS: Readonly<Record<BuildingInteriorId, ZoneCollisionMap>> = {
  barn: {
    bounds: { x: 36, y: 222, w: 568, h: 122 },
    blocked: [
      // Hay bale stack on lower-left (sit spot is right on top/front)
      { x: 54, y: 258, w: 84, h: 48 },
      // Milk churn & bucket station on back-right
      { x: 518, y: 224, w: 68, h: 42 },
    ],
  },
  windmill: {
    bounds: { x: 48, y: 224, w: 544, h: 120 },
    blocked: [
      // Central stone gristmill base
      { x: 184, y: 224, w: 88, h: 44 },
      // Blueprint desk on far right
      { x: 526, y: 236, w: 66, h: 48 },
      // Flour sack bench footprint on lower-left
      { x: 64, y: 266, w: 72, h: 36 },
    ],
  },
  school_interior: {
    bounds: { x: 36, y: 222, w: 568, h: 122 },
    blocked: [
      // Front-left desk row
      { x: 84, y: 266, w: 76, h: 38 },
      // Center student desk (interactive seat)
      { x: 248, y: 268, w: 82, h: 38 },
      // Rear-right lockers & water dispenser edge
      { x: 524, y: 218, w: 46, h: 32 },
    ],
  },
  zhaosheng_interior: {
    bounds: { x: 38, y: 224, w: 564, h: 120 },
    blocked: [
      // Center holographic emblem pedestal
      { x: 288, y: 236, w: 64, h: 36 },
      // Left velvet waiting sofa
      { x: 56, y: 260, w: 86, h: 42 },
      // Right executive espresso bar counter
      { x: 500, y: 246, w: 90, h: 46 },
    ],
  },
  seaside_cafe: {
    bounds: { x: 38, y: 224, w: 564, h: 120 },
    blocked: [
      // Left-center espresso & pastry counter
      { x: 66, y: 218, w: 298, h: 34 },
      // Right vintage vinyl shelf
      { x: 522, y: 240, w: 70, h: 44 },
    ],
  },
  lighthouse_interior: {
    bounds: { x: 52, y: 224, w: 536, h: 120 },
    blocked: [
      // Left keeper velvet armchair & lantern table
      { x: 66, y: 262, w: 74, h: 42 },
      // Right-center antique nautical chart table
      { x: 292, y: 238, w: 94, h: 44 },
    ],
  },
};

export const BUILDING_INTERIOR_HOTSPOTS: Readonly<Record<BuildingInteriorId, readonly InteriorHotspotDef[]>> = {
  barn: [
    {
      id: 'hayBale',
      emoji: '🌾',
      label: '软绵绵干草垛',
      shortLabel: '干草垛',
      subLabel: '坐下小憩',
      x: 52,
      y: 238,
      w: 88,
      h: 72,
      tagX: 96,
      tagY: 222,
      walkX: 152,
      walkY: 288,
      accent: '#facc15',
      kind: 'prop',
    },
    {
      id: 'barnCow',
      emoji: '🐮',
      label: '花牛与卷毛小羊',
      shortLabel: '摸摸牛羊',
      subLabel: '亲密互动',
      x: 158,
      y: 138,
      w: 176,
      h: 88,
      tagX: 246,
      tagY: 124,
      walkX: 246,
      walkY: 236,
      accent: '#fb7185',
      kind: 'prop',
    },
    {
      id: 'milkBucket',
      emoji: '🥛',
      label: '鲜奶桶与奶油搅拌器',
      shortLabel: '挤鲜奶+6🍯',
      subLabel: '每日奖励×2',
      x: 514,
      y: 202,
      w: 76,
      h: 68,
      tagX: 552,
      tagY: 188,
      walkX: 498,
      walkY: 256,
      accent: '#38bdf8',
      kind: 'prop',
    },
    {
      id: 'npc_naitang',
      emoji: '🐮',
      label: '花牛大婶「奶糖」',
      shortLabel: '奶糖',
      subLabel: '聊天 / 每日问候礼',
      x: 424,
      y: 212,
      w: 48,
      h: 60,
      tagX: 448,
      tagY: 198,
      walkX: 404,
      walkY: 268,
      accent: '#f59e0b',
      kind: 'npc',
      npcId: 'npc_naitang',
    },
    {
      id: 'exitDoor',
      emoji: '🚪',
      label: '走出农场红谷仓',
      shortLabel: '走出谷仓',
      subLabel: '返回牧场农场',
      x: 274,
      y: 316,
      w: 92,
      h: 40,
      tagX: 320,
      tagY: 304,
      walkX: 320,
      walkY: 324,
      accent: '#4ade80',
      kind: 'exit',
    },
  ],
  windmill: [
    {
      id: 'millBench',
      emoji: '🪑',
      label: '面粉袋橡木长凳',
      shortLabel: '长凳听音',
      subLabel: '坐下听齿轮滴答',
      x: 58,
      y: 250,
      w: 84,
      h: 58,
      tagX: 100,
      tagY: 234,
      walkX: 152,
      walkY: 286,
      accent: '#fbbf24',
      kind: 'prop',
    },
    {
      id: 'millstone',
      emoji: '⚙️',
      label: '青石小麦磨盘',
      shortLabel: '磨小麦+6🍯',
      subLabel: '转动石磨 · 每日×2',
      x: 180,
      y: 176,
      w: 98,
      h: 94,
      tagX: 228,
      tagY: 162,
      walkX: 228,
      walkY: 278,
      accent: '#f59e0b',
      kind: 'prop',
    },
    {
      id: 'lookoutWindow',
      emoji: '🪟',
      label: '风车观景拱窗',
      shortLabel: '凭窗远眺',
      subLabel: '眺望绒谷田野',
      x: 344,
      y: 78,
      w: 96,
      h: 124,
      tagX: 392,
      tagY: 66,
      walkX: 388,
      walkY: 236,
      accent: '#38bdf8',
      kind: 'prop',
    },
    {
      id: 'npc_fengbo',
      emoji: '🐐',
      label: '山羊老技师「风伯」',
      shortLabel: '风伯',
      subLabel: '聊天 / 每日问候礼',
      x: 444,
      y: 212,
      w: 48,
      h: 60,
      tagX: 468,
      tagY: 198,
      walkX: 426,
      walkY: 268,
      accent: '#fbbf24',
      kind: 'npc',
      npcId: 'npc_fengbo',
    },
    {
      id: 'exitDoor',
      emoji: '🚪',
      label: '走出农场风车塔',
      shortLabel: '走出风车塔',
      subLabel: '返回牧场农场',
      x: 274,
      y: 316,
      w: 92,
      h: 40,
      tagX: 320,
      tagY: 304,
      walkX: 320,
      walkY: 324,
      accent: '#4ade80',
      kind: 'exit',
    },
  ],
  school_interior: [
    {
      id: 'chalkboard',
      emoji: '🖍️',
      label: '墨绿教室黑板',
      shortLabel: '黑板涂鸦',
      subLabel: '画小狐狸简笔画',
      x: 214,
      y: 88,
      w: 198,
      h: 92,
      tagX: 312,
      tagY: 74,
      walkX: 312,
      walkY: 230,
      accent: '#4ade80',
      kind: 'prop',
    },
    {
      id: 'studentDesk',
      emoji: '📖',
      label: '窗边木课桌',
      shortLabel: '课桌温习',
      subLabel: '落座自习 / 学园副本',
      x: 244,
      y: 256,
      w: 90,
      h: 58,
      tagX: 288,
      tagY: 242,
      walkX: 288,
      walkY: 316,
      accent: '#38bdf8',
      kind: 'prop',
    },
    {
      id: 'waterDispenser',
      emoji: '💧',
      label: '教室温水饮水机',
      shortLabel: '接温开水',
      subLabel: '课间润润喉',
      x: 472,
      y: 146,
      w: 44,
      h: 82,
      tagX: 492,
      tagY: 132,
      walkX: 484,
      walkY: 244,
      accent: '#67e8f9',
      kind: 'prop',
    },
    {
      id: 'npc_zhouming',
      emoji: '🐕',
      label: '学委柴犬「周明」',
      shortLabel: '周明',
      subLabel: '聊天 / 每日问候礼',
      x: 170,
      y: 200,
      w: 48,
      h: 60,
      tagX: 194,
      tagY: 186,
      walkX: 232,
      walkY: 254,
      accent: '#38bdf8',
      kind: 'npc',
      npcId: 'npc_zhouming',
    },
    {
      id: 'npc_mili',
      emoji: '🐹',
      label: '图书管理员仓鼠「米粒」',
      shortLabel: '米粒',
      subLabel: '聊天 / 每日问候礼',
      x: 392,
      y: 202,
      w: 48,
      h: 60,
      tagX: 416,
      tagY: 188,
      walkX: 376,
      walkY: 256,
      accent: '#fbbf24',
      kind: 'npc',
      npcId: 'npc_mili',
    },
    {
      id: 'exitDoor',
      emoji: '🚪',
      label: '走出教学楼教室',
      shortLabel: '走出教室',
      subLabel: '返回第一学园',
      x: 556,
      y: 132,
      w: 62,
      h: 118,
      tagX: 586,
      tagY: 118,
      walkX: 546,
      walkY: 258,
      accent: '#4ade80',
      kind: 'exit',
    },
  ],
  zhaosheng_interior: [
    {
      id: 'velvetSofa',
      emoji: '🛋️',
      label: '大堂丝绒沙发',
      shortLabel: '丝绒沙发',
      subLabel: '落座小憩 / 昭盛剧情',
      x: 52,
      y: 244,
      w: 94,
      h: 64,
      tagX: 98,
      tagY: 228,
      walkX: 158,
      walkY: 288,
      accent: '#c084fc',
      kind: 'prop',
    },
    {
      id: 'holoCrest',
      emoji: '💠',
      label: '全息集团徽章台',
      shortLabel: '全息徽章',
      subLabel: '轻触光影共鸣',
      x: 282,
      y: 170,
      w: 76,
      h: 102,
      tagX: 320,
      tagY: 156,
      walkX: 320,
      walkY: 284,
      accent: '#38bdf8',
      kind: 'prop',
    },
    {
      id: 'espressoBar',
      emoji: '☕',
      label: '行政现磨咖啡吧',
      shortLabel: '黑巧美式',
      subLabel: '品尝现磨咖啡',
      x: 496,
      y: 214,
      w: 96,
      h: 82,
      tagX: 544,
      tagY: 198,
      walkX: 480,
      walkY: 274,
      accent: '#fbbf24',
      kind: 'prop',
    },
    {
      id: 'npc_chenrui',
      emoji: '🐕',
      label: '大堂安保杜宾「陈锐」',
      shortLabel: '陈锐',
      subLabel: '聊天 / 每日问候礼',
      x: 172,
      y: 198,
      w: 48,
      h: 60,
      tagX: 196,
      tagY: 184,
      walkX: 234,
      walkY: 256,
      accent: '#38bdf8',
      kind: 'npc',
      npcId: 'npc_chenrui',
    },
    {
      id: 'npc_linxi',
      emoji: '🐱',
      label: '前台礼仪白猫「林汐」',
      shortLabel: '林汐',
      subLabel: '聊天 / 每日问候礼',
      x: 390,
      y: 194,
      w: 48,
      h: 60,
      tagX: 414,
      tagY: 180,
      walkX: 382,
      walkY: 258,
      accent: '#c084fc',
      kind: 'npc',
      npcId: 'npc_linxi',
    },
    {
      id: 'exitDoor',
      emoji: '🚪',
      label: '走出晶辉大堂',
      shortLabel: '走出大堂',
      subLabel: '返回昭盛广场',
      x: 274,
      y: 316,
      w: 92,
      h: 40,
      tagX: 320,
      tagY: 304,
      walkX: 320,
      walkY: 324,
      accent: '#4ade80',
      kind: 'exit',
    },
  ],
  seaside_cafe: [
    {
      id: 'cafeStool',
      emoji: '☕',
      label: '海景吧台高脚凳',
      shortLabel: '海盐拿铁+8🍯',
      subLabel: '吧台品饮 · 每日×2',
      x: 84,
      y: 234,
      w: 112,
      h: 64,
      tagX: 138,
      tagY: 218,
      walkX: 144,
      walkY: 278,
      accent: '#38bdf8',
      kind: 'prop',
    },
    {
      id: 'pastryCase',
      emoji: '🥐',
      label: '玻璃甜点展示柜',
      shortLabel: '黄油可颂',
      subLabel: '闻一闻烘焙香气',
      x: 244,
      y: 190,
      w: 116,
      h: 66,
      tagX: 302,
      tagY: 174,
      walkX: 302,
      walkY: 266,
      accent: '#fbbf24',
      kind: 'prop',
    },
    {
      id: 'cafeVinyl',
      emoji: '🎵',
      label: '复古海风黑胶唱机',
      shortLabel: '海风爵士',
      subLabel: '随旋律摇摆',
      x: 518,
      y: 198,
      w: 76,
      h: 88,
      tagX: 554,
      tagY: 184,
      walkX: 496,
      walkY: 274,
      accent: '#f472b6',
      kind: 'prop',
    },
    {
      id: 'npc_zhuzhu',
      emoji: '🦭',
      label: '甜点海豹学徒「珠珠」',
      shortLabel: '珠珠',
      subLabel: '聊天 / 每日问候礼',
      x: 422,
      y: 200,
      w: 48,
      h: 60,
      tagX: 446,
      tagY: 186,
      walkX: 404,
      walkY: 264,
      accent: '#22d3ee',
      kind: 'npc',
      npcId: 'npc_zhuzhu',
    },
    {
      id: 'exitDoor',
      emoji: '🚪',
      label: '走出海景小馆',
      shortLabel: '走出小馆',
      subLabel: '返回绒海海滨',
      x: 274,
      y: 316,
      w: 92,
      h: 40,
      tagX: 320,
      tagY: 304,
      walkX: 320,
      walkY: 324,
      accent: '#4ade80',
      kind: 'exit',
    },
  ],
  lighthouse_interior: [
    {
      id: 'keeperChair',
      emoji: '🪑',
      label: '守夜人丝绒扶手椅',
      shortLabel: '守夜扶手椅',
      subLabel: '落座听海涛声',
      x: 62,
      y: 244,
      w: 82,
      h: 64,
      tagX: 102,
      tagY: 228,
      walkX: 154,
      walkY: 288,
      accent: '#fb7185',
      kind: 'prop',
    },
    {
      id: 'lighthouseTelescope',
      emoji: '🔭',
      label: '舷窗黄铜望远镜',
      shortLabel: '雾海望远镜',
      subLabel: '眺望雾海航线',
      x: 168,
      y: 142,
      w: 86,
      h: 88,
      tagX: 210,
      tagY: 128,
      walkX: 214,
      walkY: 240,
      accent: '#38bdf8',
      kind: 'prop',
    },
    {
      id: 'nauticalTable',
      emoji: '🧭',
      label: '橡木航海图桌',
      shortLabel: '守夜航海志',
      subLabel: '翻阅 / 雾海灯塔奇闻',
      x: 286,
      y: 212,
      w: 104,
      h: 72,
      tagX: 338,
      tagY: 196,
      walkX: 338,
      walkY: 292,
      accent: '#fbbf24',
      kind: 'prop',
    },
    {
      id: 'npc_baifan',
      emoji: '🕊️',
      label: '老海鸥船长「白帆」',
      shortLabel: '白帆船长',
      subLabel: '聊天 / 雾海灯塔故事',
      x: 408,
      y: 212,
      w: 48,
      h: 60,
      tagX: 432,
      tagY: 198,
      walkX: 472,
      walkY: 270,
      accent: '#fbbf24',
      kind: 'npc',
      npcId: 'npc_baifan',
    },
    {
      id: 'exitDoor',
      emoji: '🚪',
      label: '走出星穹古灯塔',
      shortLabel: '走出古灯塔',
      subLabel: '返回绒海海滨',
      x: 274,
      y: 316,
      w: 92,
      h: 40,
      tagX: 320,
      tagY: 304,
      walkX: 320,
      walkY: 324,
      accent: '#4ade80',
      kind: 'exit',
    },
  ],
};

// ============================================================================
// 2. Daily Interior NPC Greeting Gift Persistence
// ============================================================================

const INTERIOR_NPC_GIFT_KEY = 'dongdong_interior_npc_gift_v1';

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function claimInteriorNpcDailyGift(
  npcId: string,
  coins: number
): { granted: boolean; coinsEarned: number; coinsTotal: number } {
  const today = getTodayStr();
  let claimed: Record<string, boolean> = {};
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(INTERIOR_NPC_GIFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { date?: string; claimed?: Record<string, boolean> };
        if (parsed?.date === today && parsed.claimed && typeof parsed.claimed === 'object') {
          claimed = { ...parsed.claimed };
        }
      }
    }
  } catch {
    claimed = {};
  }

  if (claimed[npcId]) {
    return { granted: false, coinsEarned: 0, coinsTotal: getTownHoneyCoins() };
  }

  claimed[npcId] = true;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        INTERIOR_NPC_GIFT_KEY,
        JSON.stringify({ date: today, claimed })
      );
    }
  } catch {
    // ignore storage error
  }

  const coinsTotal = addTownHoneyCoins(coins);
  return { granted: true, coinsEarned: coins, coinsTotal };
}

// ============================================================================
// 3. Low-Level Pixel Art Drawing Helpers (ZERO canvas blur!)
// ============================================================================

function drawSoftGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rgb: string,
  maxAlpha: number,
  layers = 3
): void {
  for (let i = layers; i >= 1; i--) {
    const f = i / layers;
    const a = (maxAlpha / layers) * (1.28 - f * 0.45);
    ctx.fillStyle = `rgba(${rgb},${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      Math.round(cx),
      Math.round(cy),
      Math.max(1, Math.round(rx * f)),
      Math.max(1, Math.round(ry * f)),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

function fillPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.round(rx);
  const iry = Math.round(ry);
  const ry2 = iry * iry + 0.35;
  for (let dy = -iry; dy <= iry; dy++) {
    const t = 1 - (dy * dy) / ry2;
    if (t <= 0) continue;
    const span = Math.round(irx * Math.sqrt(t));
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 1);
  }
}

function framedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = '#1c120d'
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = outline;
  ctx.fillRect(rx, ry, rw, rh);
  if (rw > 2 && rh > 2) {
    ctx.fillStyle = fill;
    ctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);
    ctx.fillStyle = shadeHex(fill, 0.22);
    ctx.fillRect(rx + 1, ry + 1, rw - 2, 1);
    ctx.fillStyle = shadeHex(fill, -0.22);
    ctx.fillRect(rx + 1, ry + rh - 2, rw - 2, 1);
  }
}

function drawSkyWindowBackdrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  skyMode: SkyMode,
  tSec: number
): void {
  const top =
    skyMode === 'day' ? '#38bdf8' : skyMode === 'sunset' ? '#7c3aed' : '#0b1026';
  const mid =
    skyMode === 'day' ? '#7dd3fc' : skyMode === 'sunset' ? '#f97316' : '#172554';
  const bot =
    skyMode === 'day' ? '#e0f2fe' : skyMode === 'sunset' ? '#fde047' : '#1e3a8a';

  ctx.save();
  ctx.beginPath();
  ctx.rect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  ctx.clip();

  const bandH = Math.ceil(h / 3);
  rect(ctx, x, y, w, bandH, top);
  rect(ctx, x, y + bandH, w, bandH, mid);
  rect(ctx, x, y + bandH * 2, w, h - bandH * 2, bot);

  if (skyMode === 'night') {
    for (let i = 0; i < 16; i++) {
      const sx = x + 4 + Math.floor(hash2d(i * 13, 7) * Math.max(4, w - 8));
      const sy = y + 4 + Math.floor(hash2d(i * 19, 23) * Math.max(4, h * 0.7));
      const tw = 0.45 + 0.55 * Math.sin(tSec * 2.4 + i * 1.7);
      ctx.fillStyle = `rgba(254,249,195,${tw.toFixed(2)})`;
      ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    }
    // Crescent moon
    fillPixelEllipse(ctx, x + w - 16, y + 14, 5, 5, '#fef08a');
    fillPixelEllipse(ctx, x + w - 14, y + 13, 4, 4, top);
  } else {
    // Fluffy drifting cloudlets (clipped cleanly inside window glass!)
    const cloudCol = skyMode === 'sunset' ? '#fed7aa' : '#ffffff';
    for (let i = 0; i < 3; i++) {
      const cx = x + ((i * 38 + Math.floor(tSec * (5 + i * 2))) % Math.max(20, w + 16)) - 8;
      const cy = y + 10 + (i % 2) * 14;
      fillPixelEllipse(ctx, cx, cy, 10, 4, cloudCol);
      fillPixelEllipse(ctx, cx + 6, cy - 1, 7, 3, cloudCol);
    }
  }
  ctx.restore();
}

function drawExitThresholdMat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseCol: string,
  trimCol: string,
  tSec: number,
  hovered: boolean
): void {
  framedRect(ctx, x, y, w, h, baseCol, '#1c120d');
  rect(ctx, x + 3, y + 3, w - 6, h - 6, shadeHex(baseCol, 0.12));
  rect(ctx, x + 4, y + 4, w - 8, 1, trimCol);
  rect(ctx, x + 4, y + h - 5, w - 8, 1, trimCol);
  // Animated gentle down-arrow chevron inviting exit
  const pulse = Math.sin(tSec * 3.4) * 1.5;
  const cx = Math.round(x + w / 2);
  const ay = Math.round(y + h / 2 - 2 + pulse);
  const arrowCol = hovered ? '#fef08a' : trimCol;
  rect(ctx, cx - 6, ay, 12, 2, arrowCol);
  rect(ctx, cx - 4, ay + 2, 8, 2, arrowCol);
  rect(ctx, cx - 2, ay + 4, 4, 2, arrowCol);
  if (hovered) {
    drawSoftGlow(ctx, cx, y + h / 2, w * 0.48, h * 0.52, '253,224,71', 0.25, 2);
  }
}

// ============================================================================
// 4. Bespoke 72×96 Offscreen-Cached Interior-Exclusive Furry NPC Sprites
// ============================================================================

const NPC_SPRITE_W = 72;
const NPC_SPRITE_H = 96;
const interiorNpcCache = new Map<string, HTMLCanvasElement>();

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full || '23140e', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function outlineCanvas(src: HTMLCanvasElement, outlineHex = '#23140e'): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const sCtx = src.getContext('2d')!;
  const sData = sCtx.getImageData(0, 0, w, h).data;
  const [or, og, ob] = hexToRgbTuple(outlineHex);
  const dImg = oCtx.createImageData(w, h);
  const dData = dImg.data;

  const isOpaque = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return (sData[(y * w + x) * 4 + 3] ?? 0) > 128;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (isOpaque(x, y)) {
        dData[i] = sData[i]!;
        dData[i + 1] = sData[i + 1]!;
        dData[i + 2] = sData[i + 2]!;
        dData[i + 3] = sData[i + 3]!;
      } else if (
        isOpaque(x - 1, y) ||
        isOpaque(x + 1, y) ||
        isOpaque(x, y - 1) ||
        isOpaque(x, y + 1)
      ) {
        dData[i] = or;
        dData[i + 1] = og;
        dData[i + 2] = ob;
        dData[i + 3] = 255;
      }
    }
  }
  oCtx.putImageData(dImg, 0, 0);
  return out;
}

function buildInteriorNpcSprite(npcId: string, wave: boolean, blink: boolean): HTMLCanvasElement {
  const key = `${npcId}_${wave ? 'w' : 'i'}_${blink ? 'b' : 'o'}`;
  const cached = interiorNpcCache.get(key);
  if (cached) return cached;

  const raw = document.createElement('canvas');
  raw.width = NPC_SPRITE_W;
  raw.height = NPC_SPRITE_H;
  const c = raw.getContext('2d')!;
  c.imageSmoothingEnabled = false;

  const cx = 36;
  const bob = wave ? -1 : 0;

  // Helper for common sculpted furry base limbs
  const drawShoes = (shoeCol: string, legCol: string, tall = false) => {
    const legTop = tall ? 66 : 69;
    const legH = tall ? 16 : 13;
    rect(c, cx - 8, legTop, 6, legH, shadeHex(legCol, -0.15));
    rect(c, cx + 2, legTop, 6, legH, legCol);
    rect(c, cx - 9, 82, 8, 7, shadeHex(shoeCol, -0.1));
    rect(c, cx + 1, 82, 9, 7, shoeCol);
    rect(c, cx + 2, 83, 4, 2, shadeHex(shoeCol, 0.25));
  };

  const drawCuteEyes = (ey: number, irisCol: string, lx = cx - 4, rx = cx + 6) => {
    if (blink) {
      rect(c, lx - 1, ey + 2, 4, 1, '#1e1b2e');
      rect(c, rx - 1, ey + 2, 4, 1, '#1e1b2e');
    } else {
      rect(c, lx - 1, ey, 4, 5, '#ffffff');
      rect(c, lx, ey + 1, 3, 4, irisCol);
      rect(c, lx + 1, ey + 1, 1, 2, '#0f172a');
      px(c, lx, ey + 1, '#ffffff');

      rect(c, rx - 1, ey, 4, 5, '#ffffff');
      rect(c, rx, ey + 1, 3, 4, irisCol);
      rect(c, rx + 1, ey + 1, 1, 2, '#0f172a');
      px(c, rx, ey + 1, '#ffffff');
    }
  };

  if (npcId === 'npc_naitang') {
    // 🐮 花牛大婶「奶糖」: Spotted Holstein cow in checkered farm apron & white lace bonnet!
    // Tail
    rect(c, cx - 16, 62 + bob, 6, 3, '#f8fafc');
    rect(c, cx - 20, 64 + bob, 5, 5, '#1e293b');
    drawShoes('#78350f', '#f8fafc');
    // Warm cream blouse & red-white checkered farm apron!
    fillPixelEllipse(c, cx, 60 + bob, 13, 15, '#fef3c7');
    for (let r = 0; r < 18; r++) {
      for (let col = -9; col <= 9; col += 2) {
        const isRed = ((Math.floor(r / 3) + Math.floor((col + 10) / 3)) % 2) === 0;
        rect(c, cx + col, 52 + bob + r, 2, 1, isRed ? '#dc2626' : '#fff7ed');
      }
    }
    rect(c, cx - 10, 52 + bob, 20, 2, '#b91c1c');
    // Pocket & milk-bottle charm
    rect(c, cx - 4, 62 + bob, 8, 6, '#ef4444');
    rect(c, cx - 3, 63 + bob, 6, 4, '#fff7ed');
    // Arms
    rect(c, cx - 15, 50 + bob, 5, 13, '#fef3c7');
    rect(c, cx - 15, 62 + bob, 5, 4, '#1e293b'); // hoof hand
    if (wave) {
      rect(c, cx + 11, 40 + bob, 5, 12, '#fef3c7');
      rect(c, cx + 12, 36 + bob, 5, 5, '#1e293b');
    } else {
      rect(c, cx + 11, 50 + bob, 5, 13, '#fef3c7');
      rect(c, cx + 11, 62 + bob, 5, 4, '#1e293b');
    }
    // Cow head + Holstein spots
    fillPixelEllipse(c, cx + 1, 33 + bob, 13, 12, '#f8fafc');
    fillPixelEllipse(c, cx - 7, 29 + bob, 5, 5, '#1e293b');
    fillPixelEllipse(c, cx + 9, 27 + bob, 4, 3, '#1e293b');
    // Curved warm cream horns
    rect(c, cx - 11, 17 + bob, 4, 6, '#fde68a');
    rect(c, cx + 8, 17 + bob, 4, 6, '#fde68a');
    // Perky cow ears
    fillPixelEllipse(c, cx - 13, 27 + bob, 5, 3, '#1e293b');
    fillPixelEllipse(c, cx + 14, 27 + bob, 5, 3, '#f8fafc');
    rect(c, cx + 12, 27 + bob, 4, 2, '#fda4af');
    // White lace farm bonnet!
    fillPixelEllipse(c, cx + 1, 20 + bob, 12, 6, '#ffffff');
    rect(c, cx - 9, 23 + bob, 20, 2, '#ef4444'); // red bonnet ribbon
    // Rosy cow muzzle
    fillPixelEllipse(c, cx + 2, 40 + bob, 9, 5, '#fbcfe8');
    rect(c, cx - 2, 39 + bob, 2, 2, '#be185d');
    rect(c, cx + 5, 39 + bob, 2, 2, '#be185d');
    drawCuteEyes(31 + bob, '#78350f');
  } else if (npcId === 'npc_fengbo') {
    // 🐐 山羊老技师「风伯」: Silver-bearded mountain goat in leather machinist apron & brass goggles!
    drawShoes('#451a03', '#334155');
    // Slate machinist shirt + rich leather apron
    fillPixelEllipse(c, cx, 59 + bob, 11, 14, '#475569');
    rect(c, cx - 8, 50 + bob, 16, 22, '#92400e');
    rect(c, cx - 7, 51 + bob, 14, 2, '#d97706');
    // Brass rivets & steel wrench peeking from pocket
    px(c, cx - 6, 52 + bob, '#fde047');
    px(c, cx + 5, 52 + bob, '#fde047');
    rect(c, cx - 5, 61 + bob, 10, 7, '#78350f');
    rect(c, cx + 1, 56 + bob, 3, 6, '#cbd5e1'); // wrench handle
    rect(c, cx, 55 + bob, 5, 2, '#94a3b8'); // wrench head
    // Arms
    rect(c, cx - 14, 49 + bob, 5, 14, '#475569');
    rect(c, cx - 14, 61 + bob, 5, 4, '#cbd5e1');
    if (wave) {
      rect(c, cx + 10, 39 + bob, 5, 13, '#475569');
      rect(c, cx + 11, 35 + bob, 5, 5, '#e2e8f0');
    } else {
      rect(c, cx + 10, 49 + bob, 5, 14, '#475569');
      rect(c, cx + 10, 61 + bob, 5, 4, '#cbd5e1');
    }
    // Silver mountain goat head
    fillPixelEllipse(c, cx + 1, 33 + bob, 11, 12, '#cbd5e1');
    fillPixelEllipse(c, cx + 2, 30 + bob, 9, 8, '#e2e8f0');
    // Curved ribbed goat horns sweeping back
    rect(c, cx - 9, 13 + bob, 5, 10, '#78716c');
    rect(c, cx - 12, 11 + bob, 5, 4, '#57534e');
    rect(c, cx + 5, 13 + bob, 5, 10, '#78716c');
    rect(c, cx + 8, 11 + bob, 5, 4, '#57534e');
    // Droopy mountain goat ears
    rect(c, cx - 13, 27 + bob, 5, 6, '#94a3b8');
    rect(c, cx + 10, 27 + bob, 5, 6, '#94a3b8');
    // Brass machinist goggles on forehead!
    rect(c, cx - 9, 23 + bob, 20, 3, '#78350f');
    rect(c, cx - 7, 21 + bob, 7, 6, '#b45309');
    rect(c, cx - 6, 22 + bob, 5, 4, '#38bdf8');
    px(c, cx - 5, 22 + bob, '#ffffff');
    rect(c, cx + 2, 21 + bob, 7, 6, '#b45309');
    rect(c, cx + 3, 22 + bob, 5, 4, '#38bdf8');
    px(c, cx + 4, 22 + bob, '#ffffff');
    // Wise flowing silver goatee beard!
    fillPixelEllipse(c, cx + 2, 46 + bob, 6, 6, '#f8fafc');
    rect(c, cx, 49 + bob, 4, 5, '#e2e8f0');
    drawCuteEyes(31 + bob, '#d97706');
  } else if (npcId === 'npc_zhouming') {
    // 🐕 学委柴犬「周明」: Neat Shiba Inu in navy school blazer & round glasses!
    // Curled fluffy shiba tail
    fillPixelEllipse(c, cx - 14, 62 + bob, 6, 6, '#f59e0b');
    fillPixelEllipse(c, cx - 15, 61 + bob, 3, 3, '#fef3c7');
    drawShoes('#1e293b', '#334155');
    // Navy school blazer + white shirt + crimson tie
    fillPixelEllipse(c, cx, 59 + bob, 11, 13, '#1e3a8a');
    rect(c, cx - 3, 48 + bob, 7, 14, '#ffffff');
    rect(c, cx - 1, 50 + bob, 3, 11, '#dc2626'); // red tie
    rect(c, cx + 4, 53 + bob, 4, 4, '#facc15'); // gold school crest
    // Arms (holding neat blue clipboard!)
    rect(c, cx - 13, 49 + bob, 4, 14, '#1e3a8a');
    rect(c, cx - 13, 62 + bob, 4, 3, '#fef3c7');
    if (wave) {
      rect(c, cx + 10, 39 + bob, 4, 12, '#1e3a8a');
      rect(c, cx + 10, 35 + bob, 4, 5, '#fef3c7');
    } else {
      rect(c, cx + 10, 49 + bob, 4, 13, '#1e3a8a');
      // Neat wooden clipboard in paw
      rect(c, cx + 8, 57 + bob, 9, 11, '#92400e');
      rect(c, cx + 9, 58 + bob, 7, 9, '#f8fafc');
      rect(c, cx + 10, 60 + bob, 5, 1, '#94a3b8');
      rect(c, cx + 10, 63 + bob, 4, 1, '#94a3b8');
    }
    // Shiba head & cream cheeks
    fillPixelEllipse(c, cx + 1, 33 + bob, 12, 11, '#ea580c');
    fillPixelEllipse(c, cx + 1, 38 + bob, 10, 6, '#fff7ed');
    // Perky triangle shiba ears
    for (let i = 0; i < 8; i++) {
      rect(c, cx - 10 + Math.floor(i * 0.3), 17 + bob + i, 2 + Math.floor(i * 0.7), 1, '#ea580c');
      rect(c, cx + 4 + Math.floor((7 - i) * 0.3), 17 + bob + i, 2 + Math.floor(i * 0.7), 1, '#ea580c');
    }
    rect(c, cx + 1, 37 + bob, 3, 2, '#1e1b2e'); // nose
    drawCuteEyes(31 + bob, '#78350f');
    // Crisp round silver glasses!
    rect(c, cx - 7, 30 + bob, 7, 1, '#cbd5e1');
    rect(c, cx - 7, 36 + bob, 7, 1, '#cbd5e1');
    rect(c, cx - 7, 30 + bob, 1, 7, '#cbd5e1');
    rect(c, cx - 1, 30 + bob, 1, 7, '#cbd5e1');
    rect(c, cx, 33 + bob, 3, 1, '#cbd5e1');
    rect(c, cx + 3, 30 + bob, 7, 1, '#cbd5e1');
    rect(c, cx + 3, 36 + bob, 7, 1, '#cbd5e1');
    rect(c, cx + 3, 30 + bob, 1, 7, '#cbd5e1');
    rect(c, cx + 9, 30 + bob, 1, 7, '#cbd5e1');
  } else if (npcId === 'npc_mili') {
    // 🐹 图书管理员仓鼠「米粒」: Petite golden hamster in cream cardigan holding stacked textbooks!
    const hBob = bob + 5; // slightly petite & cute!
    drawShoes('#92400e', '#fef3c7');
    // Cozy cream knit cardigan + pleated skirt
    fillPixelEllipse(c, cx, 61 + hBob, 11, 11, '#fef9c3');
    rect(c, cx - 1, 52 + hBob, 2, 16, '#d97706'); // wooden buttons line
    px(c, cx, 55 + hBob, '#92400e');
    px(c, cx, 60 + hBob, '#92400e');
    rect(c, cx - 10, 68 + hBob, 20, 7, '#0ea5e9');
    // Fluffy hamster head with plump rosy cheeks!
    fillPixelEllipse(c, cx, 37 + hBob, 13, 11, '#f59e0b');
    fillPixelEllipse(c, cx, 42 + hBob, 11, 6, '#fffbeb');
    // Cute round hamster ears
    fillPixelEllipse(c, cx - 10, 27 + hBob, 4, 4, '#d97706');
    fillPixelEllipse(c, cx - 10, 27 + hBob, 2, 2, '#fda4af');
    fillPixelEllipse(c, cx + 10, 27 + hBob, 4, 4, '#d97706');
    fillPixelEllipse(c, cx + 10, 27 + hBob, 2, 2, '#fda4af');
    // Rosy cheek puffs
    rect(c, cx - 9, 40 + hBob, 4, 2, '#fb7185');
    rect(c, cx + 6, 40 + hBob, 4, 2, '#fb7185');
    px(c, cx, 40 + hBob, '#be185d');
    drawCuteEyes(35 + hBob, '#1e293b', cx - 5, cx + 5);
    // Stack of colorful textbooks hugged in front!
    const bookOff = wave ? -2 : 0;
    rect(c, cx - 9, 55 + hBob + bookOff, 18, 4, '#ef4444');
    rect(c, cx - 8, 56 + hBob + bookOff, 16, 2, '#fef2f2');
    rect(c, cx - 10, 59 + hBob + bookOff, 20, 4, '#2563eb');
    rect(c, cx - 9, 60 + hBob + bookOff, 18, 2, '#eff6ff');
    rect(c, cx - 8, 63 + hBob + bookOff, 16, 4, '#16a34a');
    // Tiny paws gripping the books
    rect(c, cx - 11, 59 + hBob + bookOff, 4, 4, '#fde68a');
    rect(c, cx + 8, 59 + hBob + bookOff, 4, 4, '#fde68a');
  } else if (npcId === 'npc_linxi') {
    // 🐱 前台礼仪白猫「林汐」: Sleek white cat in tailored navy-gold receptionist blazer & silk scarf!
    // Graceful curved white cat tail
    rect(c, cx - 18, 58 + bob, 4, 12, '#f8fafc');
    rect(c, cx - 21, 54 + bob, 5, 5, '#ffffff');
    drawShoes('#0f172a', '#1e293b');
    // Tailored navy-gold receptionist blazer + pencil skirt
    fillPixelEllipse(c, cx, 59 + bob, 10, 14, '#1e1b4b');
    rect(c, cx - 8, 53 + bob, 16, 1, '#facc15'); // gold trim
    rect(c, cx - 8, 66 + bob, 16, 2, '#facc15'); // gold belt
    // Cyan-gold silk neck scarf
    rect(c, cx - 6, 47 + bob, 12, 4, '#06b6d4');
    rect(c, cx + 3, 50 + bob, 5, 7, '#22d3ee');
    rect(c, cx + 4, 52 + bob, 3, 2, '#fde047'); // golden brooch
    // Arms
    rect(c, cx - 12, 49 + bob, 4, 14, '#1e1b4b');
    rect(c, cx - 12, 62 + bob, 4, 3, '#ffffff');
    if (wave) {
      rect(c, cx + 9, 39 + bob, 4, 12, '#1e1b4b');
      rect(c, cx + 10, 35 + bob, 4, 5, '#ffffff');
    } else {
      rect(c, cx + 9, 49 + bob, 4, 14, '#1e1b4b');
      rect(c, cx + 9, 62 + bob, 4, 3, '#ffffff');
    }
    // Sleek snow-white cat head & tall ears
    fillPixelEllipse(c, cx + 1, 33 + bob, 11, 11, '#f8fafc');
    fillPixelEllipse(c, cx + 1, 31 + bob, 9, 8, '#ffffff');
    for (let i = 0; i < 9; i++) {
      rect(c, cx - 9 + Math.floor(i * 0.25), 16 + bob + i, 2 + Math.floor(i * 0.65), 1, '#f8fafc');
      rect(c, cx + 4 + Math.floor((8 - i) * 0.25), 16 + bob + i, 2 + Math.floor(i * 0.65), 1, '#f8fafc');
      if (i > 3) {
        rect(c, cx - 8 + Math.floor(i * 0.3), 16 + bob + i, 2, 1, '#fbcfe8');
        rect(c, cx + 6, 16 + bob + i, 2, 1, '#fbcfe8');
      }
    }
    px(c, cx + 1, 37 + bob, '#f472b6'); // dainty pink nose
    drawCuteEyes(31 + bob, '#10b981'); // sparkling emerald eyes
  } else if (npcId === 'npc_chenrui') {
    // 🐕 大堂安保杜宾「陈锐」: Tall dark Doberman in sharp black suit, earpiece & silver badge!
    drawShoes('#09090b', '#18181b', true);
    // Broad tailored black security suit + crisp white shirt + slate tie
    fillPixelEllipse(c, cx, 56 + bob, 13, 15, '#18181b');
    rect(c, cx - 4, 44 + bob, 8, 16, '#f8fafc');
    rect(c, cx - 1, 46 + bob, 2, 13, '#334155');
    // Gleaming silver security lapel badge!
    rect(c, cx + 5, 50 + bob, 4, 5, '#e2e8f0');
    px(c, cx + 6, 51 + bob, '#38bdf8');
    // Arms
    rect(c, cx - 16, 46 + bob, 5, 16, '#18181b');
    rect(c, cx - 16, 61 + bob, 5, 4, '#b45309'); // tan paws
    if (wave) {
      rect(c, cx + 11, 36 + bob, 5, 13, '#18181b');
      rect(c, cx + 12, 32 + bob, 5, 5, '#b45309');
    } else {
      rect(c, cx + 11, 46 + bob, 5, 16, '#18181b');
      rect(c, cx + 11, 61 + bob, 5, 4, '#b45309');
    }
    // Sharp athletic Doberman head (black with warm rust-tan markings!)
    fillPixelEllipse(c, cx + 1, 29 + bob, 10, 12, '#1e293b');
    fillPixelEllipse(c, cx + 3, 35 + bob, 8, 5, '#b45309'); // rust-tan muzzle
    rect(c, cx - 4, 26 + bob, 3, 2, '#d97706'); // tan eyebrow pip
    rect(c, cx + 5, 26 + bob, 3, 2, '#d97706');
    // Tall pointed cropped Doberman ears
    for (let i = 0; i < 11; i++) {
      rect(c, cx - 8, 10 + bob + i, 2 + Math.floor(i * 0.4), 1, '#0f172a');
      rect(c, cx + 5, 10 + bob + i, 2 + Math.floor(i * 0.4), 1, '#0f172a');
    }
    // Coiled silver earpiece wire!
    rect(c, cx - 9, 31 + bob, 2, 10, '#94a3b8');
    px(c, cx - 8, 30 + bob, '#38bdf8');
    rect(c, cx + 4, 34 + bob, 3, 2, '#09090b'); // sleek black nose
    drawCuteEyes(29 + bob, '#f59e0b');
  } else if (npcId === 'npc_zhuzhu') {
    // 🦭 甜点海豹学徒「珠珠」: Adorable cream baby seal in striped baker's apron & chef beret!
    // Cute seal flipper tail behind
    fillPixelEllipse(c, cx - 15, 76 + bob, 7, 4, '#e2e8f0');
    drawShoes('#0284c7', '#f1f5f9');
    // Plump cream seal body + blue-white striped baker's apron!
    fillPixelEllipse(c, cx, 59 + bob, 13, 15, '#f8fafc');
    for (let sx = -9; sx <= 9; sx += 4) {
      rect(c, cx + sx, 51 + bob, 2, 21, '#0ea5e9');
    }
    rect(c, cx - 10, 50 + bob, 20, 2, '#0284c7');
    rect(c, cx - 5, 62 + bob, 10, 6, '#e0f2fe');
    // Flipper arms
    fillPixelEllipse(c, cx - 13, 58 + bob, 4, 7, '#f1f5f9');
    if (wave) {
      fillPixelEllipse(c, cx + 14, 46 + bob, 4, 7, '#f1f5f9');
    } else {
      fillPixelEllipse(c, cx + 13, 58 + bob, 4, 7, '#f1f5f9');
      // Mini golden croissant on tray!
      rect(c, cx + 11, 56 + bob, 9, 2, '#cbd5e1');
      fillPixelEllipse(c, cx + 15, 54 + bob, 4, 2, '#f59e0b');
    }
    // Round adorable cream-pearl baby seal head
    fillPixelEllipse(c, cx + 1, 34 + bob, 13, 11, '#f8fafc');
    fillPixelEllipse(c, cx + 1, 31 + bob, 10, 7, '#ffffff');
    // Tilted white chef beret with red ribbon!
    fillPixelEllipse(c, cx - 1, 21 + bob, 12, 5, '#ffffff');
    rect(c, cx - 10, 24 + bob, 20, 2, '#0ea5e9');
    rect(c, cx + 6, 23 + bob, 4, 3, '#f43f5e'); // tiny berry bow
    // Cute whiskers & round nose
    rect(c, cx - 10, 38 + bob, 4, 1, '#94a3b8');
    rect(c, cx + 8, 38 + bob, 4, 1, '#94a3b8');
    rect(c, cx, 36 + bob, 4, 3, '#1e293b');
    rect(c, cx - 7, 38 + bob, 3, 2, '#fda4af');
    rect(c, cx + 6, 38 + bob, 3, 2, '#fda4af');
    drawCuteEyes(32 + bob, '#0f172a');
  } else {
    // 🕊️ 老海鸥船长「白帆」: Weathered white-and-slate seagull captain in navy peacoat, cap & lantern!
    drawShoes('#1e293b', '#334155');
    // Heavy navy-blue captain's peacoat with double-breasted brass buttons!
    fillPixelEllipse(c, cx, 59 + bob, 12, 15, '#1e3a8a');
    rect(c, cx - 10, 48 + bob, 20, 24, '#172554');
    rect(c, cx - 5, 52 + bob, 2, 2, '#facc15');
    rect(c, cx + 3, 52 + bob, 2, 2, '#facc15');
    rect(c, cx - 5, 58 + bob, 2, 2, '#facc15');
    rect(c, cx + 3, 58 + bob, 2, 2, '#facc15');
    rect(c, cx - 5, 64 + bob, 2, 2, '#facc15');
    rect(c, cx + 3, 64 + bob, 2, 2, '#facc15');
    // Warm cream knitted scarf
    rect(c, cx - 8, 46 + bob, 16, 4, '#fef3c7');
    // Feathered slate wing-arms + glowing brass storm lantern!
    rect(c, cx - 15, 49 + bob, 5, 16, '#64748b');
    rect(c, cx - 14, 61 + bob, 4, 5, '#f8fafc');
    if (wave) {
      rect(c, cx + 11, 39 + bob, 5, 13, '#64748b');
      rect(c, cx + 12, 35 + bob, 4, 5, '#ffffff');
    } else {
      rect(c, cx + 11, 49 + bob, 5, 14, '#64748b');
      // Brass storm lantern glowing warm gold!
      rect(c, cx + 12, 62 + bob, 8, 10, '#78350f');
      rect(c, cx + 13, 64 + bob, 6, 6, '#fde047');
      rect(c, cx + 14, 65 + bob, 4, 4, '#ffffff');
      rect(c, cx + 13, 61 + bob, 6, 2, '#d97706');
    }
    // Weathered white-and-slate seagull head
    fillPixelEllipse(c, cx, 33 + bob, 11, 11, '#f8fafc');
    fillPixelEllipse(c, cx - 4, 29 + bob, 6, 5, '#cbd5e1');
    // Golden seagull beak pointing right!
    rect(c, cx + 8, 34 + bob, 9, 4, '#f59e0b');
    rect(c, cx + 10, 34 + bob, 6, 2, '#fde047');
    rect(c, cx + 15, 36 + bob, 3, 2, '#dc2626'); // classic gull red beak spot!
    // Captain's peaked cap with gold anchor badge!
    rect(c, cx - 11, 19 + bob, 22, 6, '#1e3a8a');
    rect(c, cx - 11, 24 + bob, 24, 2, '#0f172a'); // glossy visor
    rect(c, cx - 2, 20 + bob, 5, 4, '#facc15'); // gold anchor crest
    drawCuteEyes(31 + bob, '#0284c7', cx - 3, cx + 4);
  }

  const finalSprite = outlineCanvas(raw, '#23140e');
  interiorNpcCache.set(key, finalSprite);
  return finalSprite;
}

function drawInteriorNpc(
  ctx: CanvasRenderingContext2D,
  npc: InteriorNpcDef,
  timeMs: number,
  hovered: boolean
): void {
  const tSec = timeMs / 1000;
  const waveCycle = Math.sin(tSec * 1.45 + npc.x * 0.03) > 0.62;
  const blinkCycle = (Math.floor(timeMs / 240) + Math.floor(npc.x)) % 23 === 0;
  const breathY = Math.sin(tSec * 2.3 + npc.x * 0.02) * 0.8;

  // Ground contact shadow
  ctx.fillStyle = 'rgba(18, 12, 8, 0.34)';
  ctx.fillRect(Math.round(npc.x - 11), Math.round(npc.y - 2), 22, 4);
  ctx.fillRect(Math.round(npc.x - 9), Math.round(npc.y - 3), 18, 6);

  if (hovered) {
    drawSoftGlow(ctx, npc.x, npc.y - 20, 20, 24, '253,224,71', 0.24, 2);
  }

  const sprite = buildInteriorNpcSprite(npc.id, waveCycle, blinkCycle);
  const drawW = 36;
  const drawH = 48;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (npc.facing === 'left') {
    ctx.translate(Math.round(npc.x + drawW / 2), Math.round(npc.y - drawH + 3 + breathY));
    ctx.scale(-1, 1);
    ctx.drawImage(sprite, 0, 0, drawW, drawH);
  } else {
    ctx.drawImage(sprite, Math.round(npc.x - drawW / 2), Math.round(npc.y - drawH + 3 + breathY), drawW, drawH);
  }
  ctx.restore();

  // Warm floating pixel nameplate right below feet
  const label = `${npc.emoji} ${npc.shortName}`;
  ctx.save();
  ctx.font = 'bold 7.5px "Microsoft YaHei", "PingFang SC", sans-serif';
  const tw = Math.ceil(ctx.measureText(label).width);
  const pw = tw + 8;
  const px0 = Math.round(npc.x - pw / 2);
  const py0 = Math.round(npc.y + 4);
  ctx.fillStyle = 'rgba(15, 14, 28, 0.82)';
  ctx.fillRect(px0, py0, pw, 11);
  ctx.strokeStyle = hovered ? '#fde047' : npc.accent;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(px0 + 0.5, py0 + 0.5, pw - 1, 10);
  ctx.fillStyle = '#fef9c3';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px0 + 4, py0 + 6);
  ctx.restore();
}

// ============================================================================
// 5. Scene-Specific Koi-Density Architecture & Animated Scenery Renderers
// ============================================================================

function drawBarnScene(
  ctx: CanvasRenderingContext2D,
  tSec: number,
  skyMode: SkyMode,
  hoveredId: string | null
): void {
  // 1. Warm timber back wall & peaked barn rafters
  rect(ctx, 0, 0, INTERIOR_W, 220, '#5c2e16');
  for (let x = 0; x < INTERIOR_W; x += 24) {
    rect(ctx, x, 0, 23, 220, x % 48 === 0 ? '#683419' : '#5e2e16');
    rect(ctx, x + 23, 0, 1, 220, '#3b1c0c');
  }
  // Peaked timber ceiling rafters
  for (let i = 0; i < 6; i++) {
    const rx = 50 + i * 108;
    rect(ctx, rx, 0, 12, 220, '#4a220e');
    rect(ctx, rx + 2, 0, 3, 220, '#7c3e1d');
  }
  rect(ctx, 0, 36, INTERIOR_W, 12, '#3d1b0b');
  rect(ctx, 0, 38, INTERIOR_W, 3, '#7c3e1d');
  // Diagonal barn cross-braces
  ctx.strokeStyle = '#4a220e';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, 42);
  ctx.lineTo(140, 0);
  ctx.moveTo(640, 42);
  ctx.lineTo(500, 0);
  ctx.stroke();

  // 1b. Hanging Braided Garlic/Corn Garlands & Lucky Horseshoe Charm on Barn Rafters!
  const drawBarnGarland = (gx0: number, gx1: number, gy: number, phase: number, variant: 'corn' | 'garlic') => {
    const midX = (gx0 + gx1) / 2;
    const sway = Math.sin(tSec * 1.15 + phase) * 1.6;
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(gx0, gy);
    ctx.quadraticCurveTo(midX + sway, gy + 16, gx1, gy);
    ctx.stroke();
    const count = 5;
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count;
      const px0 = gx0 + (gx1 - gx0) * u + sway * Math.sin(u * Math.PI);
      const sag = Math.sin(u * Math.PI) * 9;
      const py0 = gy + sag + 2;
      if (variant === 'corn' ? i % 2 === 0 : i % 2 === 1) {
        // Golden braided corn cob with green husk tuft!
        rect(ctx, px0 - 2, py0, 4, 2, '#65a30d');
        framedRect(ctx, px0 - 3, py0 + 2, 6, 10, '#facc15', '#713f12');
        px(ctx, px0 - 1, py0 + 4, '#fef08a');
        px(ctx, px0 + 1, py0 + 7, '#eab308');
        px(ctx, px0 - 1, py0 + 9, '#fef08a');
      } else {
        // Cream garlic bulb braid with dried herb sprig!
        rect(ctx, px0 - 1, py0, 2, 3, '#d6d3d1');
        fillPixelEllipse(ctx, px0, py0 + 6, 4, 4, '#f5f5f4');
        fillPixelEllipse(ctx, px0 - 1, py0 + 5, 2, 2, '#ffffff');
        px(ctx, px0, py0 + 9, '#a8a29e');
        if (i === 2) {
          // Tiny crimson chili / ribbon accent in center
          rect(ctx, px0 + 3, py0 + 3, 2, 6, '#dc2626');
          px(ctx, px0 + 3, py0 + 2, '#22c55e');
        }
      }
    }
  };
  drawBarnGarland(66, 146, 46, 0.2, 'corn');
  drawBarnGarland(176, 258, 46, 1.3, 'garlic');
  drawBarnGarland(382, 464, 46, 2.1, 'corn');
  drawBarnGarland(500, 582, 46, 3.0, 'garlic');

  // Lucky Iron-and-Brass Horseshoe Charm mounted centered above the loft window!
  const hsX = 318;
  const hsY = 24;
  framedRect(ctx, hsX - 9, hsY - 3, 18, 17, '#3f1d0b', '#220e05');
  // U-shaped lucky horseshoe (opening upward to hold good fortune!)
  rect(ctx, hsX - 6, hsY, 3, 9, '#94a3b8');
  rect(ctx, hsX + 3, hsY, 3, 9, '#94a3b8');
  rect(ctx, hsX - 5, hsY + 8, 10, 3, '#cbd5e1');
  px(ctx, hsX - 5, hsY + 2, '#fde047'); // golden nail studs
  px(ctx, hsX - 5, hsY + 6, '#fde047');
  px(ctx, hsX + 4, hsY + 2, '#fde047');
  px(ctx, hsX + 4, hsY + 6, '#fde047');
  // Tiny red luck ribbon tied at base
  rect(ctx, hsX - 2, hsY + 10, 4, 2, '#ef4444');
  px(ctx, hsX - 3, hsY + 12, '#dc2626');
  px(ctx, hsX + 2, hsY + 12, '#dc2626');

  // 1c. Wooden Wall Pitchfork & Coiled Hemp Rope Mounted on Left Timber Post!
  // Coiled hemp rope hanging on an iron peg at left timber post (x=54..90, y=132..176)
  framedRect(ctx, 56, 128, 10, 5, '#475569', '#0f172a');
  fillPixelEllipse(ctx, 74, 152, 13, 16, '#92400e');
  fillPixelEllipse(ctx, 74, 152, 11, 14, '#d97706');
  fillPixelEllipse(ctx, 74, 152, 8, 10, '#b45309');
  fillPixelEllipse(ctx, 74, 152, 6, 8, '#eab308');
  fillPixelEllipse(ctx, 74, 152, 3, 5, '#5c2e16');
  rect(ctx, 70, 136, 8, 3, '#78350f'); // leather wall strap
  rect(ctx, 79, 165, 3, 12, '#d97706'); // dangling rope end
  rect(ctx, 79, 175, 4, 3, '#fde047'); // frayed tassel tip

  // Wooden hay pitchfork mounted upright on wall pegs (x=108..134, y=106..212)
  framedRect(ctx, 118, 142, 6, 68, '#a16207', '#3b1c0c'); // long oak handle
  rect(ctx, 119, 144, 2, 64, '#d97706');
  rect(ctx, 117, 136, 8, 7, '#64748b'); // iron ferrule collar
  // 3 curved steel pitchfork tines with 1px glints
  rect(ctx, 110, 126, 22, 3, '#94a3b8');
  rect(ctx, 110, 108, 3, 20, '#cbd5e1');
  rect(ctx, 119, 106, 3, 22, '#cbd5e1');
  rect(ctx, 129, 108, 3, 20, '#cbd5e1');
  px(ctx, 111, 109, '#ffffff');
  px(ctx, 120, 107, '#ffffff');
  px(ctx, 130, 109, '#ffffff');
  // Wooden pegs holding handle
  rect(ctx, 114, 154, 14, 3, '#451a03');
  rect(ctx, 114, 192, 14, 3, '#451a03');

  // 2. Upper hay-loft mezzanine window & sunlit shafts!
  const winX = 278;
  const winY = 48;
  framedRect(ctx, winX - 4, winY - 4, 88, 62, '#3b1c0c');
  drawSkyWindowBackdrop(ctx, winX, winY, 80, 54, skyMode, tSec);
  // Barn window mullion cross
  rect(ctx, winX + 38, winY, 4, 54, '#4a220e');
  rect(ctx, winX, winY + 25, 80, 4, '#4a220e');

  // Golden sunlit beams streaming diagonally into barn!
  const beamAlpha = skyMode === 'day' ? 0.14 : skyMode === 'sunset' ? 0.17 : 0.06;
  const beamCol = skyMode === 'night' ? '147,197,253' : skyMode === 'sunset' ? '251,146,60' : '253,224,71';
  ctx.fillStyle = `rgba(${beamCol},${beamAlpha})`;
  ctx.beginPath();
  ctx.moveTo(winX, winY + 54);
  ctx.lineTo(winX + 80, winY + 54);
  ctx.lineTo(winX + 160, 290);
  ctx.lineTo(winX - 45, 290);
  ctx.closePath();
  ctx.fill();

  // 3. Planked barn wood floor with scattered golden straw wisps & wildflower petals!
  rect(ctx, 0, 218, INTERIOR_W, 142, '#8b5a2b');
  for (let y = 218; y < INTERIOR_H; y += 14) {
    rect(ctx, 0, y, INTERIOR_W, 13, y % 28 === 0 ? '#966230' : '#855427');
    rect(ctx, 0, y + 13, INTERIOR_W, 1, '#4f2c12');
  }
  for (let i = 0; i < 64; i++) {
    const sx = 20 + Math.floor(hash2d(i * 7, 13) * 600);
    const sy = 223 + Math.floor(hash2d(i * 11, 29) * 128);
    const len = 4 + (i % 5);
    rect(ctx, sx, sy, len, 1, i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#facc15' : '#eab308');
    if (i % 4 === 0) {
      rect(ctx, sx + 1, sy + 1, Math.max(2, len - 2), 1, '#ca8a04');
    }
  }
  // Scattered colorful meadow wildflower petals carried in with the fresh hay!
  const petalPalette = ['#fffbeb', '#f9a8d4', '#fde047', '#7dd3fc', '#fda4af', '#86efac'];
  for (let i = 0; i < 28; i++) {
    const fx = 28 + Math.floor(hash2d(i * 17, 41) * 584);
    const fy = 226 + Math.floor(hash2d(i * 23, 53) * 118);
    const pCol = petalPalette[i % petalPalette.length]!;
    rect(ctx, fx, fy, 2, 2, pCol);
    if (i % 3 === 0) {
      px(ctx, fx + 2, fy + 1, '#fde047');
      px(ctx, fx - 1, fy + 1, '#4ade80');
    }
  }

  // Woven Braided Straw Floor Mat near the Milk Churn & Butter Barrel!
  fillPixelEllipse(ctx, 544, 256, 48, 17, '#5c2e16');
  fillPixelEllipse(ctx, 544, 255, 46, 16, '#d97706');
  fillPixelEllipse(ctx, 544, 255, 38, 13, '#eab308');
  fillPixelEllipse(ctx, 544, 255, 29, 10, '#b45309');
  fillPixelEllipse(ctx, 544, 255, 21, 7, '#facc15');
  fillPixelEllipse(ctx, 544, 255, 11, 4, '#ca8a04');
  // Tiny stitched weave highlights along the straw mat rings
  for (let a = 0; a < 12; a++) {
    const ang = (Math.PI * 2 * a) / 12;
    px(ctx, 544 + Math.cos(ang) * 34, 255 + Math.sin(ang) * 11, '#fef08a');
  }

  // 4. Wooden livestock stalls with ANIMATED Spotted Dairy Cow & Fluffy Bouncing Wool Sheep!
  // Stall backdrop shadows
  rect(ctx, 148, 128, 206, 92, '#3d1d0c');
  rect(ctx, 152, 132, 198, 84, '#4e2712');

  // --- Animated Chewing Spotted Dairy Cow (left stall) ---
  const cowX = 204;
  const cowY = 178;
  const chewY = Math.sin(tSec * 4.4) * 1.4;
  const earTwitch = Math.sin(tSec * 2.1) > 0.85 ? -2 : 0;
  const tailSwish = Math.sin(tSec * 3.0) * 5;
  // Tail
  rect(ctx, cowX - 30, cowY - 12, 4, 14 + Math.round(tailSwish * 0.4), '#f8fafc');
  rect(ctx, cowX - 31 + Math.round(tailSwish * 0.5), cowY + 2, 5, 5, '#1e293b');
  // Plump cow body
  fillPixelEllipse(ctx, cowX - 8, cowY - 6, 22, 14, '#f8fafc');
  fillPixelEllipse(ctx, cowX - 15, cowY - 10, 8, 7, '#1e293b');
  fillPixelEllipse(ctx, cowX + 2, cowY - 3, 7, 5, '#1e293b');
  // Cow head bobbing & chewing!
  fillPixelEllipse(ctx, cowX + 14, cowY - 14 + chewY, 10, 9, '#f8fafc');
  fillPixelEllipse(ctx, cowX + 10, cowY - 18 + chewY, 4, 4, '#1e293b');
  rect(ctx, cowX + 8, cowY - 26 + chewY, 3, 5, '#fde68a'); // horn
  rect(ctx, cowX + 18, cowY - 26 + chewY, 3, 5, '#fde68a');
  rect(ctx, cowX + 2, cowY - 18 + chewY + earTwitch, 6, 3, '#1e293b');
  rect(ctx, cowX + 21, cowY - 18 + chewY - earTwitch, 6, 3, '#f8fafc');
  // Rosy chewing snout + golden hay sprig!
  fillPixelEllipse(ctx, cowX + 16, cowY - 7 + chewY, 8, 4, '#fbcfe8');
  rect(ctx, cowX + 12, cowY - 14 + chewY, 2, 2, '#0f172a');
  rect(ctx, cowX + 19, cowY - 14 + chewY, 2, 2, '#0f172a');
  rect(ctx, cowX + 22, cowY - 6 + chewY, 6, 1, '#facc15'); // chewing straw!
  // Golden cowbell!
  rect(ctx, cowX + 11, cowY - 1, 6, 6, '#facc15');
  px(ctx, cowX + 14, cowY + 5, '#92400e');

  // --- Animated Fluffy Bouncing Wool Sheep (right stall) ---
  const sheepX = 304;
  const sheepBounce = Math.abs(Math.sin(tSec * 2.8)) * 3.5;
  const sheepY = 186 - sheepBounce;
  const sheepTail = Math.sin(tSec * 5.2) * 2;
  // Bouncy cloud-wool puffs
  fillPixelEllipse(ctx, sheepX - 14 + sheepTail * 0.4, sheepY - 6, 5, 4, '#fef9c3');
  fillPixelEllipse(ctx, sheepX, sheepY - 6, 16, 11, '#f8fafc');
  fillPixelEllipse(ctx, sheepX - 8, sheepY - 11, 8, 7, '#ffffff');
  fillPixelEllipse(ctx, sheepX + 5, sheepY - 12, 8, 6, '#ffffff');
  fillPixelEllipse(ctx, sheepX, sheepY - 2, 13, 6, '#e2e8f0');
  // Sheep face + twitching ears
  fillPixelEllipse(cOr(ctx), sheepX + 13, sheepY - 8, 7, 6, '#334155');
  rect(ctx, sheepX + 8, sheepY - 14, 7, 4, '#ffffff'); // wool tuft on crown!
  rect(ctx, sheepX + 17, sheepY - 11 + earTwitch, 5, 3, '#475569');
  px(ctx, sheepX + 14, sheepY - 9, '#ffffff');
  px(ctx, sheepX + 15, sheepY - 9, '#0f172a');
  rect(ctx, sheepX + 12, sheepY - 5, 2, 1, '#fda4af');

  // Wooden livestock stall rail fence in front of cow & sheep
  for (let px0 = 148; px0 <= 348; px0 += 50) {
    framedRect(ctx, px0, 146, 8, 74, '#92400e');
  }
  framedRect(ctx, 148, 168, 208, 7, '#b45309');
  framedRect(ctx, 148, 192, 208, 7, '#b45309');
  if (hoveredId === 'barnCow') {
    drawSoftGlow(ctx, 252, 182, 84, 34, '251,113,133', 0.22, 2);
  }

  // 5. Egg nesting boxes & ANIMATED Clucking Hen on back-right wall!
  framedRect(ctx, 412, 126, 128, 42, '#78350f');
  for (let i = 0; i < 3; i++) {
    const nx = 418 + i * 40;
    rect(ctx, nx, 132, 34, 30, '#451a03');
    // Straw nest
    fillPixelEllipse(ctx, nx + 17, 157, 14, 5, '#eab308');
    // Warm eggs
    fillPixelEllipse(ctx, nx + 12, 155, 4, 5, '#fffbeb');
    fillPixelEllipse(ctx, nx + 20, 156, 4, 5, '#fef3c7');
  }
  // Clucking red-brown hen perched in middle nest!
  const henBob = Math.sin(tSec * 3.8) * 1.4;
  const hx = 475;
  const hy = 148 + henBob;
  fillPixelEllipse(ctx, hx, hy, 10, 7, '#b45309');
  fillPixelEllipse(ctx, hx + 7, hy - 5, 5, 5, '#d97706');
  rect(ctx, hx + 6, hy - 12, 4, 3, '#ef4444'); // red comb!
  rect(ctx, hx + 11, hy - 6, 4, 2, '#facc15'); // beak
  px(ctx, hx + 8, hy - 6, '#0f172a');

  // 6. Rustic Butter Churn & Fresh Milk Bucket on right floor
  const bx = 524;
  const by = 216;
  // Wooden butter churn barrel
  framedRect(ctx, bx, by, 28, 38, '#a16207');
  rect(ctx, bx + 2, by + 8, 24, 3, '#475569'); // iron hoop
  rect(ctx, bx + 2, by + 26, 24, 3, '#475569');
  rect(ctx, bx + 12, by - 16, 4, 18, '#d97706'); // churn dasher stick!
  // Gleaming metal milk bucket with frothy milk!
  framedRect(ctx, bx + 34, by + 16, 22, 22, '#94a3b8');
  rect(ctx, bx + 36, by + 18, 18, 4, '#ffffff'); // frothy milk rim!
  rect(ctx, bx + 38, by + 22, 4, 12, '#cbd5e1');
  if (hoveredId === 'milkBucket') {
    drawSoftGlow(ctx, bx + 28, by + 20, 38, 26, '56,189,248', 0.28, 2);
  }

  // 7. Stacked Golden Hay Bales on lower-left (sit spot!)
  const drawHayBale = (x: number, y: number, w: number, h: number) => {
    framedRect(ctx, x, y, w, h, '#eab308', '#451a03');
    rect(ctx, x + 2, y + 2, w - 4, 4, '#fde047');
    rect(ctx, x + Math.floor(w * 0.28), y + 1, 2, h - 2, '#92400e'); // twine tie
    rect(ctx, x + Math.floor(w * 0.72), y + 1, 2, h - 2, '#92400e');
    for (let s = 0; s < 8; s++) {
      rect(ctx, x + 4 + ((s * 9) % (w - 8)), y + 6 + ((s * 5) % (h - 10)), 4, 1, '#fef08a');
    }
  };
  drawHayBale(56, 268, 48, 30);
  drawHayBale(98, 272, 44, 28);
  drawHayBale(70, 244, 52, 28);
  if (hoveredId === 'hayBale') {
    drawSoftGlow(ctx, 96, 268, 48, 28, '250,204,21', 0.25, 2);
  }

  // 8. Swaying Hanging Oil Lanterns from Barn Rafters (warm layered glow!)
  const drawHangingLantern = (lx: number, topY: number, phase: number) => {
    const sway = Math.sin(tSec * 1.4 + phase) * 4;
    const bx0 = lx + sway;
    const by0 = topY + 34;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lx, topY);
    ctx.lineTo(bx0, by0 - 8);
    ctx.stroke();
    drawSoftGlow(ctx, bx0, by0, 34, 30, '251,191,36', 0.24, 3);
    framedRect(ctx, bx0 - 5, by0 - 8, 10, 14, '#78350f');
    rect(ctx, bx0 - 3, by0 - 5, 6, 8, '#fde047');
    rect(ctx, bx0 - 1, by0 - 3, 2, 4, '#ffffff');
  };
  drawHangingLantern(154, 44, 0);
  drawHangingLantern(484, 44, 1.9);

  // 9. Floating golden sunlit hay-dust motes & twinkling sparkles!
  for (let i = 0; i < 28; i++) {
    const mx = 140 + ((i * 29 + tSec * (5 + (i % 3))) % 360);
    const my = 76 + ((i * 19 + Math.sin(tSec * 1.2 + i) * 14 + tSec * 3.5) % 210);
    const tw = 0.25 + 0.55 * Math.sin(tSec * 2.4 + i * 1.3);
    const rx = Math.round(mx);
    const ry = Math.round(my);
    if (i % 4 === 0 && tw > 0.52) {
      // Crisp 4-point pixel sparkle glint!
      ctx.fillStyle = `rgba(255,251,235,${tw.toFixed(2)})`;
      ctx.fillRect(rx - 1, ry, 3, 1);
      ctx.fillRect(rx, ry - 1, 1, 3);
    } else {
      ctx.fillStyle = `rgba(254,240,138,${(tw * 0.8).toFixed(2)})`;
      ctx.fillRect(rx, ry, 2, 2);
    }
  }

  // 10. Exit door welcome mat
  drawExitThresholdMat(ctx, 278, 320, 84, 32, '#991b1b', '#fde047', tSec, hoveredId === 'exitDoor');
}

function cOr(ctx: CanvasRenderingContext2D): CanvasRenderingContext2D {
  return ctx;
}

function drawWindmillScene(
  ctx: CanvasRenderingContext2D,
  tSec: number,
  skyMode: SkyMode,
  hoveredId: string | null
): void {
  // 1. Circular curved stone masonry mill wall (shaded darker at left/right edges for cylindrical depth!)
  rect(ctx, 0, 0, INTERIOR_W, 224, '#57534e');
  for (let row = 0; row < 16; row++) {
    const y = row * 14;
    const offset = (row % 2) * 18;
    for (let x = -18; x < INTERIOR_W + 18; x += 36) {
      const distFromCenter = Math.abs(x + 18 - INTERIOR_W / 2) / (INTERIOR_W / 2);
      const shade = -0.32 * distFromCenter * distFromCenter + (hash2d(x, row) - 0.5) * 0.1;
      const stoneCol = shadeHex('#78716c', shade);
      framedRect(ctx, x + offset, y, 35, 13, stoneCol, '#292524');
    }
  }
  // Curved oak tower framing ribs on far left & right
  rect(ctx, 0, 0, 38, 240, '#3f2414');
  rect(ctx, 34, 0, 6, 240, '#78350f');
  rect(ctx, 602, 0, 38, 240, '#3f2414');
  rect(ctx, 600, 0, 6, 240, '#78350f');

  // 2. Tall Arched Scenic Window with SWEEPING WINDMILL BLADES outside!
  const wx = 348;
  const wy = 82;
  const ww = 88;
  const wh = 118;
  framedRect(ctx, wx - 6, wy - 6, ww + 12, wh + 12, '#44403c', '#1c1917');
  ctx.save();
  ctx.beginPath();
  ctx.rect(wx, wy, ww, wh);
  ctx.clip();
  drawSkyWindowBackdrop(ctx, wx, wy, ww, wh, skyMode, tSec);
  // Distant sunlit green meadow hills
  fillPixelEllipse(ctx, wx + 22, wy + wh, 48, 30, skyMode === 'night' ? '#14532d' : '#22c55e');
  fillPixelEllipse(ctx, wx + 72, wy + wh + 4, 52, 28, skyMode === 'night' ? '#166534' : '#4ade80');
  // HUGE rotating wooden windmill sail blades sweeping smoothly past the window!
  const bladeAngle = tSec * 0.55;
  ctx.save();
  ctx.translate(wx + 24, wy + 22);
  ctx.rotate(bladeAngle);
  for (let b = 0; b < 4; b++) {
    ctx.rotate(Math.PI / 2);
    rect(ctx, -3, 0, 6, 132, '#78350f');
    rect(ctx, 3, 18, 18, 108, 'rgba(254, 243, 199, 0.72)');
    for (let g = 24; g < 120; g += 14) {
      rect(ctx, 3, g, 18, 2, '#92400e');
    }
  }
  ctx.restore();
  ctx.restore();
  // Window mullions
  rect(ctx, wx + 42, wy, 4, wh, '#451a03');
  rect(ctx, wx, wy + 56, ww, 4, '#451a03');
  if (hoveredId === 'lookoutWindow') {
    drawSoftGlow(ctx, wx + ww / 2, wy + wh / 2, 52, 64, '56,189,248', 0.22, 2);
  }

  // 3. HUGE Continuously Rotating Wooden Bevel Cogwheels + Vertical Oak Driveshaft!
  const drawWoodenCog = (gx: number, gy: number, r: number, teeth: number, rot: number, col: string) => {
    ctx.save();
    ctx.translate(Math.round(gx), Math.round(gy));
    ctx.rotate(rot);
    // Outer teeth
    for (let i = 0; i < teeth; i++) {
      ctx.save();
      ctx.rotate((Math.PI * 2 * i) / teeth);
      framedRect(ctx, -4, -r - 7, 8, 9, shadeHex(col, 0.14), '#271409');
      ctx.restore();
    }
    // Wheel rim
    ctx.fillStyle = '#271409';
    ctx.beginPath();
    ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f2210';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    // Wooden spokes
    for (let s = 0; s < 4; s++) {
      ctx.save();
      ctx.rotate((Math.PI * s) / 2);
      rect(ctx, -4, -r + 3, 8, (r - 3) * 2, shadeHex(col, 0.1));
      ctx.restore();
    }
    // Brass hub
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Upper horizontal driveshaft beam
  framedRect(ctx, 40, 56, 300, 14, '#78350f');
  // Vertical oak main driveshaft spinning into the millstone!
  framedRect(ctx, 218, 42, 20, 152, '#92400e');
  // Animated rotating wood grain stripe on vertical shaft
  const shaftShift = Math.floor((tSec * 28) % 14);
  rect(ctx, 221 + shaftShift * 0.8, 44, 3, 148, '#b45309');

  drawWoodenCog(126, 66, 34, 12, tSec * 0.85, '#a16207');
  drawWoodenCog(228, 66, 26, 10, -tSec * 1.02, '#b45309');
  drawWoodenCog(166, 134, 22, 8, -tSec * 1.15, '#92400e');

  // 3b. Hanging Vintage Brass Gears, Wooden Caliper Tools & Framed Windmill Schematic on Right Stone Wall!
  // Oak tool-rack plank mounted on right stone wall (x=456..518, y=72..142)
  framedRect(ctx, 456, 76, 64, 10, '#78350f', '#271409');
  // Mounted vintage brass spare gears on wall pegs!
  const drawWallBrassGear = (gx: number, gy: number, r: number, teeth: number) => {
    for (let i = 0; i < teeth; i++) {
      const a = (Math.PI * 2 * i) / teeth;
      rect(ctx, gx + Math.cos(a) * (r + 1) - 1, gy + Math.sin(a) * (r + 1) - 1, 3, 3, '#b45309');
    }
    fillPixelEllipse(ctx, gx, gy, r, r, '#78350f');
    fillPixelEllipse(ctx, gx, gy, r - 1, r - 1, '#d97706');
    fillPixelEllipse(ctx, gx, gy, Math.max(2, r - 4), Math.max(2, r - 4), '#57534e');
    rect(ctx, gx - r + 2, gy - 1, (r - 2) * 2, 2, '#f59e0b');
    rect(ctx, gx - 1, gy - r + 2, 2, (r - 2) * 2, '#f59e0b');
    fillPixelEllipse(ctx, gx, gy, 3, 3, '#fde047');
    px(ctx, gx, gy, '#451a03');
  };
  drawWallBrassGear(474, 104, 11, 8);
  drawWallBrassGear(501, 118, 8, 6);
  // Hanging wooden machinist caliper tool on right peg!
  rect(ctx, 502, 82, 4, 8, '#fde047'); // brass hinge top
  ctx.strokeStyle = '#e7cb9d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(504, 88);
  ctx.quadraticCurveTo(494, 98, 499, 107);
  ctx.moveTo(504, 88);
  ctx.quadraticCurveTo(514, 98, 509, 107);
  ctx.stroke();
  px(ctx, 504, 87, '#78350f'); // hinge rivet
  // Tiny brass oil can sitting on a little wall bracket beside the gears
  framedRect(ctx, 458, 134, 24, 4, '#78350f', '#271409');
  framedRect(ctx, 463, 124, 12, 10, '#f59e0b', '#78350f');
  rect(ctx, 468, 118, 2, 6, '#fde047');

  // Tiny Framed Windmill Schematic above the Blueprint Desk (x=528..590, y=144..198)!
  framedRect(ctx, 528, 144, 62, 54, '#78350f', '#271409');
  rect(ctx, 533, 149, 52, 44, '#1e3a8a'); // classic cyanotype schematic paper!
  rect(ctx, 535, 151, 48, 40, '#1d4ed8');
  // Golden corner tacks
  px(ctx, 535, 151, '#fde047');
  px(ctx, 581, 151, '#fde047');
  px(ctx, 535, 189, '#fde047');
  px(ctx, 581, 189, '#fde047');
  // Miniature windmill elevation line-art inside schematic
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(550, 186);
  ctx.lineTo(554, 164);
  ctx.lineTo(564, 164);
  ctx.lineTo(568, 186);
  ctx.closePath();
  ctx.stroke();
  // Schematic 4-blade sail cross
  ctx.beginPath();
  ctx.moveTo(548, 155);
  ctx.lineTo(570, 175);
  ctx.moveTo(570, 155);
  ctx.lineTo(548, 175);
  ctx.stroke();
  // Tiny dimension dashed marks
  rect(ctx, 574, 162, 6, 1, '#93c5fd');
  rect(ctx, 574, 170, 6, 1, '#93c5fd');
  rect(ctx, 574, 178, 5, 1, '#93c5fd');

  // Warm wall brass sconce lantern beside the schematic casting cozy golden light!
  drawSoftGlow(ctx, 496, 164, 28, 26, '251,191,36', 0.22, 3);
  framedRect(ctx, 491, 158, 10, 13, '#78350f', '#271409');
  rect(ctx, 493, 161, 6, 7, '#fde047');
  rect(ctx, 495, 163, 2, 3, '#ffffff');

  // 3c. Stacked Golden Wheat Sheaves Leaning Against the Stone Walls!
  const drawWheatSheaf = (sx: number, sy: number, tilt: number) => {
    for (let k = -3; k <= 3; k++) {
      const topX = sx + k * 3 + tilt;
      const botX = sx + k * 2 - tilt * 0.5;
      ctx.strokeStyle = k % 2 === 0 ? '#eab308' : '#ca8a04';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(botX, sy);
      ctx.lineTo(topX, sy - 42);
      ctx.stroke();
      // Plump golden wheat ear head at top
      rect(ctx, topX - 2, sy - 46 + Math.abs(k), 4, 9, k % 2 === 0 ? '#fde047' : '#facc15');
      px(ctx, topX - 1, sy - 47 + Math.abs(k), '#fef9c3');
    }
    // Red-brown twine waist tie holding sheaf together!
    framedRect(ctx, sx - 9, sy - 20, 18, 5, '#b91c1c', '#450a0a');
    rect(ctx, sx - 7, sy - 19, 14, 1, '#f87171');
  };
  drawWheatSheaf(64, 224, -4);
  drawWheatSheaf(92, 224, 3);
  drawWheatSheaf(462, 224, -2);

  // 4. Warm stone-and-plank mill floor
  rect(ctx, 0, 220, INTERIOR_W, 140, '#7c5331');
  for (let y = 220; y < INTERIOR_H; y += 14) {
    rect(ctx, 0, y, INTERIOR_W, 13, y % 28 === 0 ? '#875b37' : '#754e2e');
    rect(ctx, 0, y + 13, INTERIOR_W, 1, '#472a15');
  }
  // Light dusted flour halo on planks beside millstone spout
  drawSoftGlow(ctx, 276, 254, 26, 11, '255,251,235', 0.22, 2);

  // 4b. Cozy Checkered Woven Rug Under the Flour Bench!
  const rugX = 48;
  const rugY = 264;
  const rugW = 104;
  const rugH = 48;
  framedRect(ctx, rugX, rugY, rugW, rugH, '#7f1d1d', '#3b150c');
  for (let ry = 0; ry < 4; ry++) {
    for (let rx = 0; rx < 10; rx++) {
      const cx0 = rugX + 4 + rx * 9.6;
      const cy0 = rugY + 4 + ry * 10;
      const isWarm = (rx + ry) % 2 === 0;
      rect(ctx, cx0, cy0, 9.6, 10, isWarm ? '#b91c1c' : '#fef3c7');
      if (isWarm) {
        rect(ctx, cx0 + 1, cy0 + 4, 7.6, 2, '#f59e0b');
      } else {
        rect(ctx, cx0 + 4, cy0 + 1, 2, 8, '#d97706');
      }
    }
  }
  // Woven rug tassels along left & right edges
  for (let ty = rugY + 4; ty < rugY + rugH - 3; ty += 6) {
    rect(ctx, rugX - 4, ty, 4, 2, '#fef3c7');
    rect(ctx, rugX + rugW, ty, 4, 2, '#fef3c7');
  }

  // 5. Spinning Stone Gristmill grinding golden wheat!
  const mx = 228;
  const my = 228;
  // Wooden base housing
  framedRect(ctx, mx - 42, my - 4, 84, 36, '#78350f');
  // Spinning round granite millstone!
  fillPixelEllipse(ctx, mx, my - 8, 38, 13, '#64748b');
  fillPixelEllipse(ctx, mx, my - 11, 36, 11, '#94a3b8');
  const millAng = tSec * 2.2;
  for (let g = 0; g < 6; g++) {
    const a = millAng + (Math.PI * 2 * g) / 6;
    const gx = mx + Math.cos(a) * 24;
    const gy = my - 11 + Math.sin(a) * 7;
    rect(ctx, gx - 2, gy - 1, 4, 2, '#475569');
  }
  // Wooden wheat funnel hopper on top
  framedRect(ctx, mx - 20, my - 40, 40, 22, '#b45309');
  fillPixelEllipse(ctx, mx, my - 40, 18, 5, '#facc15'); // golden wheat grains!
  // Flour spout spilling white flour into wooden trough!
  rect(ctx, mx + 32, my + 2, 16, 8, '#a16207');
  fillPixelEllipse(ctx, mx + 48, my + 24, 14, 7, '#f8fafc');
  fillPixelEllipse(ctx, mx + 48, my + 21, 10, 4, '#ffffff');
  if (hoveredId === 'millstone') {
    drawSoftGlow(ctx, mx, my - 6, 48, 32, '250,204,21', 0.26, 2);
  }

  // 6. Plump Burlap Flour Sacks & Oak Bench on lower-left
  const drawSack = (sx: number, sy: number) => {
    fillPixelEllipse(ctx, sx, sy, 13, 15, '#d6b485');
    fillPixelEllipse(ctx, sx - 3, sy - 3, 7, 9, '#e7cb9d');
    rect(ctx, sx - 6, sy - 16, 12, 4, '#92400e'); // tied neck
    rect(ctx, sx - 8, sy - 20, 16, 5, '#d6b485');
    rect(ctx, sx - 2, sy - 2, 5, 5, '#f59e0b'); // golden wheat emblem
  };
  drawSack(74, 248);
  drawSack(100, 252);
  // Cozy oak bench right beside flour sacks
  framedRect(ctx, 64, 274, 68, 12, '#92400e');
  rect(ctx, 70, 286, 6, 12, '#451a03');
  rect(ctx, 120, 286, 6, 12, '#451a03');
  if (hoveredId === 'millBench') {
    drawSoftGlow(ctx, 98, 280, 42, 20, '251,191,36', 0.24, 2);
  }

  // 7. Wooden Blueprint & Gear-Sketch Table on far right
  framedRect(ctx, 528, 232, 64, 46, '#78350f');
  rect(ctx, 534, 238, 44, 28, '#1d4ed8'); // cyan blueprint paper!
  rect(ctx, 538, 242, 36, 20, '#2563eb');
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 1;
  ctx.strokeRect(542, 246, 12, 12);
  ctx.beginPath();
  ctx.arc(564, 252, 6, 0, Math.PI * 2);
  ctx.stroke();

  // 8. Rising luminous flour-dust motes & twinkling sparkles around millstone & window!
  for (let i = 0; i < 32; i++) {
    const fx = 138 + ((i * 23 + Math.sin(tSec * 0.9 + i) * 20) % 330);
    const fy = 250 - ((tSec * (11 + (i % 4) * 2) + i * 17) % 192);
    const tw = 0.22 + 0.48 * Math.sin(tSec * 2.8 + i * 1.3);
    const rx = Math.round(fx);
    const ry = Math.round(fy);
    if (i % 4 === 0 && tw > 0.46) {
      ctx.fillStyle = `rgba(255,253,240,${tw.toFixed(2)})`;
      ctx.fillRect(rx - 1, ry, 3, 1);
      ctx.fillRect(rx, ry - 1, 1, 3);
    } else {
      ctx.fillStyle = i % 3 === 0 ? `rgba(254,240,138,${(tw * 0.8).toFixed(2)})` : `rgba(255,251,235,${(tw * 0.85).toFixed(2)})`;
      ctx.fillRect(rx, ry, 2, 2);
    }
  }

  // 9. Exit stone threshold mat
  drawExitThresholdMat(ctx, 278, 320, 84, 32, '#57534e', '#fde047', tSec, hoveredId === 'exitDoor');
}

function drawSchoolInteriorScene(
  ctx: CanvasRenderingContext2D,
  tSec: number,
  skyMode: SkyMode,
  hoveredId: string | null,
  chalkFoxDrawn: boolean
): void {
  // 1. Cream upper classroom wall + warm honey-oak lower wainscoting + neat wooden baseboard molding!
  rect(ctx, 0, 0, INTERIOR_W, 152, '#fef3c7');
  // Neat upper wooden ceiling cornice trim
  rect(ctx, 0, 0, INTERIOR_W, 7, '#78350f');
  rect(ctx, 0, 7, INTERIOR_W, 2, '#b45309');
  rect(ctx, 0, 152, INTERIOR_W, 68, '#b45309');
  for (let x = 0; x < INTERIOR_W; x += 20) {
    rect(ctx, x, 154, 19, 64, x % 40 === 0 ? '#a16207' : '#92400e');
  }
  rect(ctx, 0, 150, INTERIOR_W, 4, '#78350f');
  // Neat wooden baseboard molding running along the bottom of the wainscoting!
  rect(ctx, 0, 211, 558, 3, '#d97706');
  rect(ctx, 0, 214, 558, 5, '#78350f');
  rect(ctx, 0, 219, 558, 2, '#451a03');
  rect(ctx, 616, 211, 24, 3, '#d97706');
  rect(ctx, 616, 214, 24, 5, '#78350f');
  rect(ctx, 616, 219, 24, 2, '#451a03');

  // 2. Tall Left Classroom Windows with GENTLY BILLOWING WHITE CURTAINS, Potted Cactus & Watering Bottle!
  const drawClassWindow = (wx: number, sillVariant: 'cactus' | 'watering') => {
    framedRect(ctx, wx - 4, 38, 76, 114, '#78350f');
    drawSkyWindowBackdrop(ctx, wx, 42, 68, 106, skyMode, tSec);
    // Window cross panes
    rect(ctx, wx + 32, 42, 4, 106, '#fef3c7');
    rect(ctx, wx, 92, 68, 4, '#fef3c7');
    // Gently billowing white curtain strips!
    for (let row = 0; row < 104; row += 4) {
      const wave = Math.sin(tSec * 2.2 + row * 0.08 + wx * 0.02) * (row / 28);
      const cw = 14 + Math.max(0, wave * 2.2);
      rect(ctx, wx + wave * 0.6, 42 + row, cw, 4, 'rgba(255,255,255,0.88)');
      rect(ctx, wx + 68 - cw + wave * 0.4, 42 + row, cw, 4, 'rgba(241,245,249,0.84)');
    }
    // Crisp wooden windowsill ledge
    framedRect(ctx, wx - 6, 146, 80, 6, '#92400e', '#451a03');
    if (sillVariant === 'cactus') {
      // Leafy windowsill plant on left
      framedRect(ctx, wx + 12, 137, 13, 10, '#c2410c', '#451a03');
      fillPixelEllipse(ctx, wx + 18, 133, 8, 5, '#16a34a');
      fillPixelEllipse(ctx, wx + 16, 131, 4, 3, '#4ade80');
      // Cute potted ribbed cactus with tiny pink blossom on right!
      framedRect(ctx, wx + 42, 137, 13, 10, '#ea580c', '#451a03');
      rect(ctx, wx + 45, 123, 7, 14, '#15803d');
      rect(ctx, wx + 47, 123, 3, 14, '#22c55e');
      rect(ctx, wx + 41, 128, 4, 4, '#16a34a'); // left cactus arm
      rect(ctx, wx + 52, 126, 4, 5, '#16a34a'); // right cactus arm
      rect(ctx, wx + 47, 120, 3, 3, '#f472b6'); // tiny pink cactus flower!
      px(ctx, wx + 48, 121, '#fef08a');
    } else {
      // Plump bunny-ear potted cactus on left
      framedRect(ctx, wx + 14, 137, 13, 10, '#d97706', '#451a03');
      fillPixelEllipse(ctx, wx + 20, 132, 5, 6, '#16a34a');
      fillPixelEllipse(ctx, wx + 16, 125, 3, 4, '#22c55e');
      fillPixelEllipse(ctx, wx + 24, 125, 3, 4, '#22c55e');
      px(ctx, wx + 19, 130, '#fef08a');
      px(ctx, wx + 22, 133, '#fef08a');
      // Translucent sky-blue misting watering bottle on right sill!
      framedRect(ctx, wx + 44, 131, 11, 16, '#bae6fd', '#0369a1');
      rect(ctx, wx + 45, 138, 9, 8, '#38bdf8'); // water level inside
      rect(ctx, wx + 47, 127, 5, 4, '#f8fafc'); // sprayer neck
      rect(ctx, wx + 45, 125, 9, 3, '#ef4444'); // red mist trigger cap
      px(ctx, wx + 43, 126, '#e2e8f0'); // spray nozzle
    }
  };
  drawClassWindow(24, 'cactus');
  drawClassWindow(116, 'watering');

  // Golden afternoon sunbeams slanted across classroom floor!
  const sunA = skyMode === 'day' ? 0.13 : skyMode === 'sunset' ? 0.17 : 0.05;
  const sunRgb = skyMode === 'night' ? '147,197,253' : skyMode === 'sunset' ? '251,146,60' : '254,240,138';
  ctx.fillStyle = `rgba(${sunRgb},${sunA})`;
  ctx.beginPath();
  ctx.moveTo(24, 152);
  ctx.lineTo(184, 152);
  ctx.lineTo(310, 326);
  ctx.lineTo(96, 326);
  ctx.closePath();
  ctx.fill();

  // 3. Ticking Analog Wall Clock above Dark-Green Chalkboard!
  const clkX = 312;
  const clkY = 56;
  fillPixelEllipse(ctx, clkX, clkY, 17, 17, '#451a03');
  fillPixelEllipse(ctx, clkX, clkY, 14, 14, '#ffffff');
  // Hour ticks
  for (let h = 0; h < 12; h++) {
    const a = (Math.PI * 2 * h) / 12;
    px(ctx, clkX + Math.cos(a) * 11, clkY + Math.sin(a) * 11, '#334155');
  }
  // Live animated clock hands
  const secAng = (tSec * 0.8) % (Math.PI * 2);
  const minAng = (tSec * 0.06) % (Math.PI * 2);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(clkX, clkY);
  ctx.lineTo(clkX + Math.cos(minAng - Math.PI / 2) * 9, clkY + Math.sin(minAng - Math.PI / 2) * 9);
  ctx.stroke();
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(clkX, clkY);
  ctx.lineTo(clkX + Math.cos(secAng - Math.PI / 2) * 11, clkY + Math.sin(secAng - Math.PI / 2) * 11);
  ctx.stroke();

  // 3b. Framed "学园校训" Motto Plaque & Colorful Class Timetable Posters Flanking Chalkboard!
  // Left of wall clock: Framed "学园校训" warm walnut calligraphy banner
  framedRect(ctx, 206, 40, 80, 34, '#78350f', '#3b1c0c');
  rect(ctx, 210, 44, 72, 26, '#fffbeb');
  rect(ctx, 212, 46, 68, 22, '#fef9c3');
  ctx.save();
  ctx.fillStyle = '#7c2d12';
  ctx.font = 'bold 7px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('学园校训', 246, 54);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 7.5px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText('勤思 · 致远', 246, 64);
  ctx.restore();
  rect(ctx, 272, 58, 5, 6, '#dc2626'); // tiny vermilion seal stamp!

  // Right of wall clock: Framed Honors Star Pennant Banner
  framedRect(ctx, 338, 40, 74, 34, '#0369a1', '#1e293b');
  rect(ctx, 342, 44, 66, 26, '#eff6ff');
  rect(ctx, 346, 48, 58, 5, '#38bdf8');
  for (let st = 0; st < 5; st++) {
    rect(ctx, 348 + st * 11, 57, 5, 5, '#facc15');
    px(ctx, 350 + st * 11, 59, '#ffffff');
  }

  // Right wall flanking chalkboard (above lockers & water dispenser): Colorful Class Timetable Poster!
  framedRect(ctx, 424, 36, 44, 68, '#b45309', '#451a03');
  rect(ctx, 428, 40, 36, 60, '#fff7ed');
  rect(ctx, 430, 42, 32, 8, '#f97316'); // header bar
  rect(ctx, 431, 54, 14, 14, '#bfdbfe'); // club sketch note
  rect(ctx, 448, 54, 13, 14, '#fbcfe8'); // pink memo
  rect(ctx, 431, 72, 30, 22, '#dcfce7'); // green notice
  px(ctx, 438, 41, '#ef4444'); // pushpin
  px(ctx, 454, 41, '#3b82f6');

  // Colorful Class Timetable Poster (课程表) above water dispenser
  framedRect(ctx, 476, 36, 70, 88, '#92400e', '#3b1c0c');
  rect(ctx, 480, 40, 62, 80, '#ffffff');
  rect(ctx, 482, 42, 58, 10, '#0ea5e9');
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 6.5px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('课程表', 511, 49.5);
  ctx.restore();
  const subjectColors = ['#fde047', '#f9a8d4', '#86efac', '#93c5fd', '#fdba74', '#d8b4fe'];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      const sc = subjectColors[(row * 3 + col) % subjectColors.length]!;
      rect(ctx, 484 + col * 11, 56 + row * 12, 9, 9, sc);
    }
  }
  px(ctx, 483, 41, '#ef4444'); // corner pins
  px(ctx, 538, 41, '#facc15');

  // 4. Rich Dark-Green Chalkboard with Neat Math Geometry & "高三冲刺 · 全力以赴"
  framedRect(ctx, 214, 86, 198, 92, '#14532d', '#78350f');
  rect(ctx, 218, 90, 190, 84, '#166534');
  // Richer colorful chalk tray, rainbow chalk sticks & chalk dust specks!
  framedRect(ctx, 212, 176, 202, 7, '#92400e');
  rect(ctx, 226, 174, 9, 2, '#ffffff');
  rect(ctx, 239, 174, 10, 2, '#fde047');
  rect(ctx, 253, 174, 10, 2, '#f9a8d4');
  rect(ctx, 267, 174, 9, 2, '#7dd3fc');
  rect(ctx, 280, 174, 9, 2, '#86efac');
  px(ctx, 236, 176, 'rgba(255,255,255,0.65)');
  px(ctx, 264, 176, 'rgba(254,240,138,0.65)');
  px(ctx, 366, 176, 'rgba(255,255,255,0.55)');
  framedRect(ctx, 370, 171, 18, 6, '#78350f', '#271409'); // wooden chalk duster
  rect(ctx, 372, 175, 14, 2, '#e2e8f0'); // felt wipe pad

  // Crisp chalk art (ZERO spoilers!)
  ctx.save();
  ctx.fillStyle = '#fef9c3';
  ctx.font = 'bold 10px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('高三冲刺 · 全力以赴', 312, 108);
  // Neat geometry diagram on left of board
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(234, 156);
  ctx.lineTo(262, 122);
  ctx.lineTo(278, 156);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(312, 142, 14, 0, Math.PI * 2);
  ctx.stroke();
  // Cute little chalk fox sketch on right side (brightens up when drawn!)
  const fx = 368;
  const fy = 144;
  ctx.strokeStyle = chalkFoxDrawn ? '#fef08a' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = chalkFoxDrawn ? 1.4 : 1;
  ctx.beginPath();
  ctx.moveTo(fx - 12, fy - 4);
  ctx.lineTo(fx - 10, fy - 16);
  ctx.lineTo(fx - 2, fy - 8);
  ctx.lineTo(fx + 4, fy - 8);
  ctx.lineTo(fx + 10, fy - 16);
  ctx.lineTo(fx + 12, fy - 4);
  ctx.lineTo(fx, fy + 8);
  ctx.closePath();
  ctx.stroke();
  if (chalkFoxDrawn) {
    rect(ctx, fx - 5, fy - 3, 2, 2, '#fef08a');
    rect(ctx, fx + 3, fy - 3, 2, 2, '#fef08a');
    px(ctx, fx, fy + 2, '#fda4af');
  }
  ctx.restore();
  if (hoveredId === 'chalkboard') {
    drawSoftGlow(ctx, 312, 132, 102, 46, '74,222,128', 0.2, 2);
  }

  // 5. Rear wooden lockers, Water Dispenser & Sliding Classroom Exit Door on right!
  framedRect(ctx, 424, 114, 42, 104, '#b45309');
  for (let i = 0; i < 4; i++) {
    framedRect(ctx, 428, 118 + i * 24, 34, 22, '#d97706');
    rect(ctx, 454, 126 + i * 24, 3, 6, '#fef08a');
  }

  // Blue-and-white classroom water dispenser
  framedRect(ctx, 476, 166, 32, 54, '#f8fafc', '#334155');
  framedRect(ctx, 480, 142, 24, 26, '#bae6fd', '#0284c7'); // clear water jug
  rect(ctx, 482, 152, 20, 14, '#38bdf8');
  rect(ctx, 484, 178, 6, 4, '#ef4444'); // hot tap
  rect(ctx, 494, 178, 6, 4, '#3b82f6'); // cold tap
  if (hoveredId === 'waterDispenser') {
    drawSoftGlow(ctx, 492, 180, 26, 36, '103,232,249', 0.25, 2);
  }

  // Sliding wooden classroom exit door on far right!
  framedRect(ctx, 560, 128, 54, 104, '#92400e', '#3b1c0c');
  framedRect(ctx, 566, 136, 42, 42, '#bae6fd', '#451a03'); // frosted hallway window
  rect(ctx, 568, 186, 4, 14, '#cbd5e1'); // sliding handle
  if (hoveredId === 'exitDoor') {
    drawSoftGlow(ctx, 586, 180, 34, 52, '74,222,128', 0.25, 2);
  }

  // 6. Polished honey-wood strip classroom floor
  rect(ctx, 0, 220, INTERIOR_W, 140, '#c28b4e');
  for (let y = 220; y < INTERIOR_H; y += 12) {
    rect(ctx, 0, y, INTERIOR_W, 11, y % 24 === 0 ? '#ca9456' : '#bd8549');
    rect(ctx, 0, y + 11, INTERIOR_W, 1, '#7c4d24');
  }

  // 7. Tidy wooden student desks & chairs (with open notebook, book stacks & hanging satchels!)
  const drawDesk = (dx: number, dy: number, highlight: boolean, bagCol: string) => {
    // Wooden chair tucked behind
    framedRect(ctx, dx + 22, dy - 10, 32, 16, '#a16207');
    // Desk legs
    rect(ctx, dx + 6, dy + 22, 4, 20, '#475569');
    rect(ctx, dx + 66, dy + 22, 4, 20, '#475569');
    // Hanging student satchel tucked neatly on desk side hook!
    framedRect(ctx, dx + 68, dy + 12, 10, 16, bagCol, '#1e293b');
    rect(ctx, dx + 70, dy + 16, 6, 2, '#fde047');
    // Desk top
    framedRect(ctx, dx, dy, 76, 26, '#d97706', '#451a03');
    rect(ctx, dx + 2, dy + 2, 72, 4, '#f59e0b');
    // Open textbook, tiny pencil & blue pencil case
    framedRect(ctx, dx + 8, dy + 7, 25, 14, '#ffffff', '#334155');
    rect(ctx, dx + 20, dy + 8, 1, 12, '#94a3b8');
    rect(ctx, dx + 10, dy + 10, 8, 1, '#cbd5e1');
    rect(ctx, dx + 23, dy + 10, 8, 1, '#cbd5e1');
    rect(ctx, dx + 10, dy + 14, 7, 1, '#cbd5e1');
    rect(ctx, dx + 35, dy + 18, 9, 2, '#facc15'); // wooden pencil
    px(ctx, dx + 44, dy + 18, '#f472b6'); // pink eraser tip
    rect(ctx, dx + 36, dy + 10, 14, 5, '#38bdf8');
    // Neat colorful textbook stack on right corner of desk!
    framedRect(ctx, dx + 52, dy + 12, 18, 8, '#16a34a', '#14532d');
    rect(ctx, dx + 54, dy + 14, 14, 2, '#f8fafc');
    framedRect(ctx, dx + 53, dy + 7, 17, 7, '#2563eb', '#1e3a8a');
    rect(ctx, dx + 55, dy + 9, 13, 2, '#f8fafc');
    framedRect(ctx, dx + 54, dy + 3, 15, 6, '#dc2626', '#7f1d1d');
    rect(ctx, dx + 56, dy + 5, 11, 1, '#fef9c3');
    if (highlight) {
      drawSoftGlow(ctx, dx + 38, dy + 12, 44, 24, '56,189,248', 0.24, 2);
    }
  };
  drawDesk(84, 266, false, '#2563eb');
  drawDesk(248, 266, hoveredId === 'studentDesk', '#e11d48');

  // 8. Gentle floating sunlit chalk-dust motes & twinkling sunbeam glints!
  for (let i = 0; i < 28; i++) {
    const cx = 44 + ((i * 25 + tSec * (5 + (i % 3))) % 280);
    const cy = 96 + ((i * 19 + Math.sin(tSec * 1.4 + i) * 14) % 210);
    const tw = 0.22 + 0.45 * Math.sin(tSec * 2.2 + i * 1.5);
    const rx = Math.round(cx);
    const ry = Math.round(cy);
    if (i % 5 === 0 && tw > 0.45) {
      ctx.fillStyle = `rgba(254,249,195,${tw.toFixed(2)})`;
      ctx.fillRect(rx - 1, ry, 3, 1);
      ctx.fillRect(rx, ry - 1, 1, 3);
    } else {
      ctx.fillStyle = `rgba(255,255,255,${(tw * 0.85).toFixed(2)})`;
      ctx.fillRect(rx, ry, 2, 2);
    }
  }
}

function drawZhaoshengInteriorScene(
  ctx: CanvasRenderingContext2D,
  tSec: number,
  skyMode: SkyMode,
  hoveredId: string | null
): void {
  // 1. Grand Corporate Atrium Back Wall: Panoramic glass curtain wall + gilded dark marble columns
  rect(ctx, 0, 0, INTERIOR_W, 222, '#0f172a');
  // Panoramic skyline glass window behind center atrium
  drawSkyWindowBackdrop(ctx, 180, 18, 280, 198, skyMode, tSec);
  // Subtle skyline tower silhouettes outside
  const bCol = skyMode === 'night' ? '#1e293b' : skyMode === 'sunset' ? '#4c1d95' : '#64748b';
  rect(ctx, 196, 98, 34, 118, bCol);
  rect(ctx, 242, 74, 42, 142, shadeHex(bCol, -0.1));
  rect(ctx, 356, 86, 38, 130, bCol);
  rect(ctx, 404, 110, 44, 106, shadeHex(bCol, 0.1));
  // Glass curtain mullions
  for (let gx = 180; gx <= 460; gx += 40) {
    rect(ctx, gx, 18, 2, 198, 'rgba(15,23,42,0.55)');
  }
  for (let gy = 58; gy < 216; gy += 44) {
    rect(ctx, 180, gy, 280, 2, 'rgba(15,23,42,0.45)');
  }

  // Left & Right Grand Gilded Marble Pillars
  const drawColumn = (x: number, w: number) => {
    framedRect(ctx, x, 0, w, 222, '#1e293b', '#090d16');
    rect(ctx, x + 3, 0, 4, 222, '#334155');
    rect(ctx, x + w - 4, 0, 2, 222, '#facc15'); // gilded trim strip!
    rect(ctx, x - 2, 212, w + 4, 10, '#ca8a04');
  };
  drawColumn(14, 28);
  drawColumn(146, 26);
  drawColumn(468, 26);
  drawColumn(598, 28);

  // 1b. Framed Abstract Gold-Foil Skyline Artworks Flanking the Glass Atrium!
  const drawGoldFoilArtwork = (ax: number, ay: number, aw: number, ah: number, seed: number) => {
    // Brushed gold outer gallery frame
    framedRect(ctx, ax, ay, aw, ah, '#ca8a04', '#451a03');
    rect(ctx, ax + 3, ay + 3, aw - 6, ah - 6, '#0f172a');
    rect(ctx, ax + 4, ay + 4, aw - 8, ah - 8, '#1e1b4b');
    // Subtle gallery brass picture-light bar above artwork
    rect(ctx, ax + Math.floor(aw * 0.25), ay - 4, Math.floor(aw * 0.5), 3, '#facc15');
    drawSoftGlow(ctx, ax + aw / 2, ay + ah * 0.35, aw * 0.42, ah * 0.35, '253,224,71', 0.14, 2);
    // Abstract gold-foil geometric skyline towers & crescent moon accent!
    const cols = 6;
    const colW = Math.floor((aw - 14) / cols);
    for (let i = 0; i < cols; i++) {
      const h = 10 + Math.floor(hash2d(i + seed, seed * 3) * (ah - 22));
      const tx = ax + 7 + i * colW;
      const ty = ay + ah - 6 - h;
      rect(ctx, tx, ty, colW - 2, h, i % 2 === 0 ? '#eab308' : '#f59e0b');
      rect(ctx, tx, ty, colW - 2, 2, '#fef08a');
      if (i % 3 === 0) {
        rect(ctx, tx + 2, ty + 4, 2, Math.max(2, h - 8), '#38bdf8');
      }
    }
    // Gold geometric horizon line & shimmering foil highlight
    rect(ctx, ax + 6, ay + ah - 8, aw - 12, 1, '#fef08a');
    fillPixelEllipse(ctx, ax + aw - 14, ay + 12, 4, 4, '#fde047');
    fillPixelEllipse(ctx, ax + aw - 12, ay + 11, 3, 3, '#1e1b4b');
  };
  drawGoldFoilArtwork(52, 34, 84, 56, 11);
  drawGoldFoilArtwork(504, 44, 86, 66, 29);

  // 1c. Sleek Twin Brass Floor-Standing Uplight Columns with Warm Vertical Light Beams!
  const drawBrassUplight = (ux: number, baseY: number) => {
    // Tall warm vertical uplight cone shimmering up across marble pillars & glass!
    const beamPulse = 0.13 + 0.04 * Math.sin(tSec * 2.1 + ux * 0.05);
    ctx.fillStyle = `rgba(253,224,71,${beamPulse.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(ux - 6, baseY - 46);
    ctx.lineTo(ux + 6, baseY - 46);
    ctx.lineTo(ux + 24, baseY - 148);
    ctx.lineTo(ux - 24, baseY - 148);
    ctx.closePath();
    ctx.fill();
    drawSoftGlow(ctx, ux, baseY - 48, 18, 12, '254,240,138', 0.28, 3);
    // Fluted brass pedestal & torchère bowl
    framedRect(ctx, ux - 7, baseY - 6, 14, 6, '#b45309', '#451a03');
    framedRect(ctx, ux - 3, baseY - 42, 6, 36, '#d97706', '#451a03');
    rect(ctx, ux - 1, baseY - 40, 2, 32, '#fde047');
    framedRect(ctx, ux - 8, baseY - 48, 16, 7, '#eab308', '#451a03');
    rect(ctx, ux - 6, baseY - 49, 12, 3, '#fef9c3');
  };
  drawBrassUplight(178, 222);
  drawBrassUplight(460, 222);

  // 2. Twin Brass Elevator Doors on Back-Left with LIVE Animated Glowing Floor LED Counter!
  framedRect(ctx, 50, 102, 88, 118, '#334155', '#0f172a');
  // Brass left & right elevator doors
  framedRect(ctx, 56, 118, 36, 100, '#b45309', '#451a03');
  rect(ctx, 73, 118, 2, 100, '#451a03');
  rect(ctx, 60, 122, 6, 92, '#d97706');
  framedRect(ctx, 96, 118, 36, 100, '#b45309', '#451a03');
  rect(ctx, 113, 118, 2, 100, '#451a03');
  rect(ctx, 100, 122, 6, 92, '#d97706');
  // Glowing Floor LED Display cycling 01 -> 08 -> 18 -> 27 -> 36!
  const floors = ['01', '08', '18', '27', '36', '24', '12'];
  const floorIdx = Math.floor(tSec * 0.65) % floors.length;
  const goingUp = floorIdx < 4;
  framedRect(ctx, 74, 104, 40, 12, '#020617', '#facc15');
  ctx.save();
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${goingUp ? '▲' : '▼'}${floors[floorIdx]}`, 94, 113);
  ctx.restore();

  // 3. Sleek Reception Marble Counter (back-right) & Indoor Bamboo Planter!
  framedRect(ctx, 376, 186, 86, 36, '#f8fafc', '#1e293b');
  rect(ctx, 380, 190, 78, 5, '#facc15'); // gilded marble trim
  rect(ctx, 402, 200, 34, 10, '#0f172a');
  rect(ctx, 406, 203, 26, 4, '#38bdf8');
  // Indoor bamboo planter in brass pot on far-right back
  framedRect(ctx, 536, 174, 30, 38, '#b45309', '#451a03');
  for (let b = 0; b < 3; b++) {
    const bx = 543 + b * 7;
    rect(ctx, bx, 122 + b * 6, 3, 52 - b * 6, '#16a34a');
    fillPixelEllipse(ctx, bx + 4, 128 + b * 10, 7, 3, '#4ade80');
    fillPixelEllipse(ctx, bx - 4, 138 + b * 8, 6, 3, '#22c55e');
  }

  // 4. Polished Marble Tile Floor with Subtle Reflections & Plush Geometric Runner Rug!
  rect(ctx, 0, 222, INTERIOR_W, 138, '#e2e8f0');
  for (let row = 0; row < 8; row++) {
    const y = 222 + row * 18;
    for (let col = 0; col < 18; col++) {
      const x = col * 38;
      const isDark = (row + col) % 2 === 0;
      rect(ctx, x, y, 38, 18, isDark ? '#cbd5e1' : '#f1f5f9');
      rect(ctx, x, y + 17, 38, 1, 'rgba(148,163,184,0.35)');
    }
  }
  // Subtle polished marble floor reflections (mirrored atrium mullions, uplights & skylight sheen!)
  const reflectTint = skyMode === 'night' ? '56,189,248' : skyMode === 'sunset' ? '251,146,60' : '186,230,253';
  ctx.fillStyle = `rgba(${reflectTint},0.13)`;
  for (let gx = 192; gx <= 432; gx += 40) {
    ctx.fillRect(gx, 224, 24, 52);
  }
  // Soft vertical golden reflections under twin brass uplight columns & elevators
  drawSoftGlow(ctx, 178, 232, 16, 9, '253,224,71', 0.16, 2);
  drawSoftGlow(ctx, 460, 232, 16, 9, '253,224,71', 0.16, 2);
  drawSoftGlow(ctx, 94, 234, 40, 10, '217,119,6', 0.12, 2);
  // Subtle diagonal marble polish sheen streaks
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(110, 222);
  ctx.lineTo(148, 222);
  ctx.lineTo(86, 356);
  ctx.lineTo(48, 356);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(474, 222);
  ctx.lineTo(504, 222);
  ctx.lineTo(446, 356);
  ctx.lineTo(416, 356);
  ctx.closePath();
  ctx.fill();
  // Subtle polished chandelier floor sheen
  drawSoftGlow(ctx, 320, 268, 120, 34, '253,224,71', 0.14, 3);

  // Brass Stanchion Velvet Ropes Near the Twin Elevators!
  const stanchionXs = [48, 94, 140];
  for (let i = 0; i < stanchionXs.length - 1; i++) {
    const sx0 = stanchionXs[i]!;
    const sx1 = stanchionXs[i + 1]!;
    const mid = (sx0 + sx1) / 2;
    // Crimson velvet catenary rope + subtle highlight
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx0, 214);
    ctx.quadraticCurveTo(mid, 223, sx1, 214);
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx0, 213);
    ctx.quadraticCurveTo(mid, 222, sx1, 213);
    ctx.stroke();
  }
  for (const sx of stanchionXs) {
    rect(ctx, sx - 4, 222, 8, 3, '#78350f'); // brass base plate
    rect(ctx, sx - 3, 221, 6, 2, '#eab308');
    rect(ctx, sx - 1, 210, 3, 12, '#facc15'); // polished post
    fillPixelEllipse(ctx, sx, 209, 3, 3, '#fef08a'); // spherical brass finial
  }

  // Plush Geometric Crimson-and-Gold Lobby Runner Rug Leading from Entrance to Hologram Pedestal!
  const runnerX = 284;
  const runnerY = 258;
  const runnerW = 72;
  const runnerH = 66;
  framedRect(ctx, runnerX, runnerY, runnerW, runnerH, '#7f1d1d', '#3b0712');
  rect(ctx, runnerX + 4, runnerY + 3, runnerW - 8, runnerH - 6, '#991b1b');
  // Double gilded gold trim borders along left & right edges
  rect(ctx, runnerX + 5, runnerY + 4, 2, runnerH - 8, '#facc15');
  rect(ctx, runnerX + runnerW - 7, runnerY + 4, 2, runnerH - 8, '#facc15');
  rect(ctx, runnerX + 9, runnerY + 4, 1, runnerH - 8, '#eab308');
  rect(ctx, runnerX + runnerW - 10, runnerY + 4, 1, runnerH - 8, '#eab308');
  // Geometric Art-Deco crimson & gold diamond medallions down the runner center!
  for (let m = 0; m < 3; m++) {
    const my = runnerY + 13 + m * 20;
    const mcx = runnerX + runnerW / 2;
    ctx.fillStyle = '#ca8a04';
    ctx.beginPath();
    ctx.moveTo(mcx, my - 7);
    ctx.lineTo(mcx + 14, my);
    ctx.lineTo(mcx, my + 7);
    ctx.lineTo(mcx - 14, my);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(mcx, my - 4);
    ctx.lineTo(mcx + 9, my);
    ctx.lineTo(mcx, my + 4);
    ctx.lineTo(mcx - 9, my);
    ctx.closePath();
    ctx.fill();
    rect(ctx, mcx - 2, my - 1, 4, 2, '#fef08a');
  }

  // 5. Rotating Cyan-Gold Holographic Corporate Emblem Pedestal in Center Hall!
  const hx = 320;
  const hy = 250;
  framedRect(ctx, hx - 24, hy - 8, 48, 24, '#1e293b', '#0f172a');
  rect(ctx, hx - 20, hy - 4, 40, 3, '#38bdf8');
  drawSoftGlow(ctx, hx, hy - 34, 34, 34, '56,189,248', 0.25, 3);
  // Floating rotating hologram diamond & orbiting rings!
  const holoBob = Math.sin(tSec * 2.6) * 3;
  const spinW = Math.max(4, Math.abs(Math.cos(tSec * 1.9)) * 18);
  ctx.save();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(hx, hy - 54 + holoBob);
  ctx.lineTo(hx + spinW, hy - 36 + holoBob);
  ctx.lineTo(hx, hy - 18 + holoBob);
  ctx.lineTo(hx - spinW, hy - 36 + holoBob);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = 'rgba(56,189,248,0.28)';
  ctx.fill();
  // Golden inner star core
  rect(ctx, hx - 3, hy - 39 + holoBob, 6, 6, '#fde047');
  px(ctx, hx, hy - 36 + holoBob, '#ffffff');
  // Orbiting cyan-gold ring
  ctx.strokeStyle = 'rgba(253,224,71,0.75)';
  ctx.beginPath();
  ctx.ellipse(hx, hy - 36 + holoBob, 24, 7, Math.sin(tSec) * 0.25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  if (hoveredId === 'holoCrest') {
    drawSoftGlow(ctx, hx, hy - 32, 42, 42, '253,224,71', 0.24, 2);
  }

  // 6. Lush Royal-Violet Velvet Waiting Sofa on Lower-Left
  framedRect(ctx, 56, 258, 86, 42, '#581c87', '#1e1b4b');
  framedRect(ctx, 64, 272, 70, 22, '#7e22ce', '#3b0764');
  rect(ctx, 66, 274, 66, 3, '#a855f7');
  // Golden sofa feet
  rect(ctx, 60, 298, 6, 5, '#facc15');
  rect(ctx, 132, 298, 6, 5, '#facc15');
  if (hoveredId === 'velvetSofa') {
    drawSoftGlow(ctx, 98, 278, 52, 26, '192,132,252', 0.28, 2);
  }

  // 7. Sleek Executive Espresso Bar on Lower-Right!
  framedRect(ctx, 502, 244, 86, 46, '#1e293b', '#090d16');
  rect(ctx, 504, 246, 82, 6, '#f8fafc'); // marble counter top
  // Sleek dark-steel espresso machine + rising steam
  framedRect(ctx, 520, 220, 32, 26, '#334155', '#0f172a');
  rect(ctx, 524, 224, 24, 8, '#0f172a');
  rect(ctx, 528, 227, 4, 2, '#38bdf8');
  rect(ctx, 536, 227, 4, 2, '#22c55e');
  rect(ctx, 532, 238, 8, 6, '#f8fafc'); // espresso cup
  // Rising espresso steam curls
  for (let s = 0; s < 3; s++) {
    const sy = 218 - ((tSec * 16 + s * 9) % 20);
    const sx = 536 + Math.sin(tSec * 3 + s) * 3;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(Math.round(sx), Math.round(sy), 2, 3);
  }
  if (hoveredId === 'espressoBar') {
    drawSoftGlow(ctx, 544, 256, 48, 28, '251,191,36', 0.25, 2);
  }

  // 8. Overhanging Glittering Crystal Chandelier + Gold-Dust Particles!
  const chX = 320;
  const chY = 44;
  rect(ctx, chX - 2, 0, 4, 22, '#ca8a04');
  drawSoftGlow(ctx, chX, chY, 72, 36, '254,240,138', 0.24, 3);
  framedRect(ctx, chX - 54, 22, 108, 6, '#eab308', '#78350f');
  framedRect(ctx, chX - 36, 36, 72, 5, '#facc15', '#78350f');
  for (let i = -5; i <= 5; i++) {
    const cx = chX + i * 10;
    const tw = Math.sin(tSec * 4.2 + i * 1.3) > 0.2 ? '#ffffff' : '#bae6fd';
    rect(ctx, cx - 1, 28, 3, 14 - Math.abs(i), tw);
  }
  // Floating gold-dust sparkles across atrium
  for (let i = 0; i < 22; i++) {
    const gx = 70 + ((i * 27 + Math.sin(tSec + i) * 12) % 500);
    const gy = 50 + ((i * 21 + tSec * 9) % 210);
    const a = 0.25 + 0.45 * Math.sin(tSec * 3.1 + i * 1.4);
    ctx.fillStyle = `rgba(253,224,71,${a.toFixed(2)})`;
    ctx.fillRect(Math.round(gx), Math.round(gy), 2, 2);
  }

  // 9. Exit red-gold carpet threshold
  drawExitThresholdMat(ctx, 274, 320, 92, 32, '#312e81', '#facc15', tSec, hoveredId === 'exitDoor');
}

function drawSeasideCafeScene(
  ctx: CanvasRenderingContext2D,
  tSec: number,
  skyMode: SkyMode,
  hoveredId: string | null
): void {
  // 1. Warm sun-bleached driftwood plank walls
  rect(ctx, 0, 0, INTERIOR_W, 222, '#7c5534');
  for (let y = 0; y < 222; y += 14) {
    rect(ctx, 0, y, INTERIOR_W, 13, y % 28 === 0 ? '#8a603c' : '#7a5333');
    rect(ctx, 0, y + 13, INTERIOR_W, 1, '#4c321d');
  }

  // 2. Wide Panoramic Arched Sea Window with Rolling Turquoise Waves & Gliding Gulls!
  const wx = 86;
  const wy = 32;
  const ww = 330;
  const wh = 128;
  framedRect(ctx, wx - 6, wy - 6, ww + 12, wh + 12, '#fef3c7', '#451a03');
  ctx.save();
  ctx.beginPath();
  ctx.rect(wx, wy, ww, wh);
  ctx.clip();
  drawSkyWindowBackdrop(ctx, wx, wy, ww, 76, skyMode, tSec);
  // Rolling turquoise ocean sea!
  const seaTop = wy + 74;
  const seaCol = skyMode === 'night' ? '#0e7490' : skyMode === 'sunset' ? '#0284c7' : '#06b6d4';
  rect(ctx, wx, seaTop, ww, wh - 74, seaCol);
  for (let wv = 0; wv < 6; wv++) {
    const wy0 = seaTop + 6 + wv * 9;
    const shift = Math.sin(tSec * 2.1 + wv * 1.1) * 12;
    rect(ctx, wx + 12 + shift, wy0, 56, 2, 'rgba(255,255,255,0.6)');
    rect(ctx, wx + 140 - shift, wy0 + 3, 72, 2, 'rgba(186,230,253,0.55)');
    rect(ctx, wx + 250 + shift * 0.6, wy0, 48, 2, 'rgba(255,255,255,0.5)');
  }
  // Gliding coastal gulls outside window!
  for (let g = 0; g < 3; g++) {
    const gx = wx + ((g * 112 + tSec * (16 + g * 4)) % (ww + 30)) - 15;
    const gy = wy + 24 + g * 12 + Math.sin(tSec * 3.5 + g) * 3;
    const flap = Math.sin(tSec * 6 + g * 2) > 0 ? -2 : 1;
    rect(ctx, gx - 4, gy + flap, 4, 1, '#ffffff');
    rect(ctx, gx, gy, 2, 1, '#e2e8f0');
    rect(ctx, gx + 2, gy + flap, 4, 1, '#ffffff');
  }
  ctx.restore();
  // Window wooden mullions
  rect(ctx, wx + 110, wy, 4, wh, '#fef3c7');
  rect(ctx, wx + 220, wy, 4, wh, '#fef3c7');

  // 3. Dangling Swaying Sea-Glass Wind Chimes in the Window Arch!
  const chimeX = 250;
  rect(ctx, chimeX - 18, wy + 2, 36, 4, '#d97706');
  const chimeColors = ['#22d3ee', '#67e8f9', '#fef08a', '#34d399', '#38bdf8'];
  for (let c = 0; c < 5; c++) {
    const sway = Math.sin(tSec * 2.4 + c * 0.6) * 3.2;
    const cx = chimeX - 14 + c * 7 + sway;
    const len = 18 + (c % 3) * 7;
    rect(ctx, chimeX - 14 + c * 7, wy + 6, 1, len, '#e2e8f0');
    rect(ctx, cx - 2, wy + 6 + len, 5, 7, chimeColors[c]);
    px(ctx, cx - 1, wy + 7 + len, '#ffffff');
  }

  // 3b. Cozy Hanging Dried-Herb/Seashell Driftwood Wall Plaque & Framed Ocean Postcard Board (Right Wall)!
  // Left wall coastal life-ring & miniature shelf balance (x=14..70)
  fillPixelEllipse(ctx, 42, 92, 18, 18, '#f8fafc');
  fillPixelEllipse(ctx, 42, 92, 11, 11, '#7c5534');
  rect(ctx, 38, 74, 8, 6, '#dc2626');
  rect(ctx, 38, 104, 8, 6, '#dc2626');
  rect(ctx, 24, 88, 6, 8, '#dc2626');
  rect(ctx, 54, 88, 6, 8, '#dc2626');

  // Hanging Dried-Herb & Seashell Driftwood Wall Plaque (x=436..512, y=44..122)
  const plaqueX = 474;
  ctx.strokeStyle = '#d6b485';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plaqueX, 42);
  ctx.lineTo(plaqueX - 28, 58);
  ctx.moveTo(plaqueX, 42);
  ctx.lineTo(plaqueX + 28, 58);
  ctx.stroke();
  px(ctx, plaqueX, 42, '#451a03'); // wall nail
  // Sun-bleached driftwood cross-branch
  framedRect(ctx, plaqueX - 36, 56, 72, 8, '#d6b485', '#5c3c24');
  rect(ctx, plaqueX - 32, 58, 64, 2, '#fef3c7');
  // Dangling dried herb bundles, scallop shells & starfish swaying in the ocean breeze!
  for (let d = 0; d < 5; d++) {
    const dx0 = plaqueX - 26 + d * 13;
    const sw = Math.sin(tSec * 1.9 + d * 0.9) * 1.8;
    const cordLen = 14 + (d % 2) * 10;
    rect(ctx, dx0, 64, 1, cordLen, '#e7cb9d');
    const tipX = dx0 + sw;
    const tipY = 64 + cordLen;
    if (d % 2 === 0) {
      // Dried lavender & sage herb sprig bundle
      rect(ctx, tipX - 1, tipY, 3, 12, '#4d7c0f');
      rect(ctx, tipX - 3, tipY + 4, 2, 7, '#65a30d');
      rect(ctx, tipX + 2, tipY + 5, 2, 6, '#65a30d');
      rect(ctx, tipX - 2, tipY + 10, 5, 3, d === 2 ? '#c084fc' : '#a855f7');
      rect(ctx, tipX - 2, tipY + 1, 5, 2, '#f59e0b'); // twine tie
    } else {
      // Cream scallop seashell & tiny coral starfish charm!
      fillPixelEllipse(ctx, tipX, tipY + 5, 5, 4, d === 1 ? '#fef3c7' : '#fda4af');
      fillPixelEllipse(ctx, tipX, tipY + 4, 3, 2, d === 1 ? '#ffffff' : '#fb7185');
      px(ctx, tipX, tipY + 10, '#38bdf8'); // tiny sea-glass bead
    }
  }

  // Framed Ocean Postcard Corkboard on Right Timber Wall (x=522..616, y=54..148)!
  framedRect(ctx, 522, 54, 94, 92, '#78350f', '#3b1c0c');
  rect(ctx, 527, 59, 84, 82, '#c28b4e'); // warm cork texture
  // Pinned ocean postcards (5 colorful mini scenes!)
  // 1. Turquoise wave postcard (top-left)
  framedRect(ctx, 532, 64, 34, 24, '#ffffff', '#475569');
  rect(ctx, 534, 66, 30, 10, '#7dd3fc');
  rect(ctx, 534, 76, 30, 10, '#06b6d4');
  rect(ctx, 537, 80, 14, 2, '#ffffff');
  px(ctx, 549, 65, '#ef4444'); // red pushpin
  // 2. Golden sunset lighthouse postcard (top-right)
  framedRect(ctx, 572, 66, 34, 26, '#ffffff', '#475569');
  rect(ctx, 574, 68, 30, 12, '#fb923c');
  rect(ctx, 574, 80, 30, 10, '#0284c7');
  rect(ctx, 592, 72, 5, 12, '#f8fafc');
  rect(ctx, 592, 71, 5, 2, '#ef4444');
  px(ctx, 589, 67, '#facc15');
  // 3. White sailboat card (bottom-left)
  framedRect(ctx, 534, 96, 32, 24, '#fef9c3', '#475569');
  rect(ctx, 536, 98, 28, 12, '#bae6fd');
  rect(ctx, 536, 110, 28, 8, '#0ea5e9');
  rect(ctx, 546, 102, 6, 7, '#ffffff');
  rect(ctx, 544, 109, 12, 3, '#92400e');
  px(ctx, 550, 97, '#38bdf8');
  // 4. Sea-otter cafe stamp note (bottom-right)
  framedRect(ctx, 572, 100, 32, 34, '#fff7ed', '#475569');
  fillPixelEllipse(ctx, 588, 115, 7, 6, '#92400e');
  fillPixelEllipse(ctx, 588, 116, 4, 3, '#fde68a');
  px(ctx, 586, 114, '#0f172a');
  px(ctx, 590, 114, '#0f172a');
  rect(ctx, 578, 125, 20, 2, '#f97316');
  px(ctx, 588, 101, '#22c55e');

  // Warm Hanging Pendant Edison Lamps with Subtle Swinging Glow along Ceiling!
  const lampXs = [130, 320, 510];
  for (let i = 0; i < lampXs.length; i++) {
    const bx = lampXs[i]!;
    const swing = Math.sin(tSec * 1.15 + i * 1.7) * 2.6;
    const lx = bx + swing;
    const ly = 30;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(lx, ly - 8);
    ctx.stroke();
    // Soft warm swinging Edison halo (zero blur!)
    const glowA = 0.22 + 0.04 * Math.sin(tSec * 2.6 + i);
    drawSoftGlow(ctx, lx, ly + 4, 34, 26, '253,224,71', glowA, 3);
    // Flared vintage brass dome shade
    rect(ctx, lx - 4, ly - 10, 8, 4, '#78350f');
    framedRect(ctx, lx - 9, ly - 6, 18, 6, '#b45309', '#451a03');
    rect(ctx, lx - 7, ly - 5, 14, 2, '#f59e0b');
    // Glowing Edison glass bulb & warm tungsten filament
    fillPixelEllipse(ctx, lx, ly + 3, 4, 5, '#fef08a');
    rect(ctx, lx - 1, ly + 1, 2, 4, '#ffffff');
  }

  // 4. Driftwood coastal floor planks + Braided Nautical Rope Rug by the Entrance!
  rect(ctx, 0, 222, INTERIOR_W, 138, '#b08968');
  for (let y = 222; y < INTERIOR_H; y += 14) {
    rect(ctx, 0, y, INTERIOR_W, 13, y % 28 === 0 ? '#b8916f' : '#a98261');
    rect(ctx, 0, y + 13, INTERIOR_W, 1, '#6f4e37');
  }
  // Braided nautical hemp rope rug welcoming guests right inside the entrance!
  fillPixelEllipse(ctx, 320, 312, 84, 28, '#5c3c24');
  fillPixelEllipse(ctx, 320, 311, 81, 26, '#d6b485');
  fillPixelEllipse(ctx, 320, 311, 71, 22, '#0e7490');
  fillPixelEllipse(ctx, 320, 311, 63, 19, '#e7cb9d');
  fillPixelEllipse(ctx, 320, 311, 51, 15, '#c29b68');
  fillPixelEllipse(ctx, 320, 311, 39, 11, '#fef3c7');
  fillPixelEllipse(ctx, 320, 311, 26, 7, '#0284c7');
  // Subtle braided stitch flecks around the nautical rope rings
  for (let a = 0; a < 16; a++) {
    const ang = (Math.PI * 2 * a) / 16;
    px(ctx, 320 + Math.cos(ang) * 76, 311 + Math.sin(ang) * 24, '#fef9c3');
    px(ctx, 320 + Math.cos(ang) * 57, 311 + Math.sin(ang) * 17, '#78350f');
  }

  // 5. Long Driftwood Coffee Bar Counter + Steaming Brass Espresso Machine + Mugs + Menu + Pastry Case!
  framedRect(ctx, 64, 202, 300, 46, '#92400e', '#3b1c0c');
  rect(ctx, 62, 198, 304, 8, '#fef3c7'); // sunlit wooden bar top
  // Gleaming brass espresso machine!
  framedRect(ctx, 96, 166, 46, 34, '#d97706', '#451a03');
  rect(ctx, 102, 170, 34, 10, '#facc15');
  rect(ctx, 106, 184, 8, 12, '#334155');
  rect(ctx, 124, 184, 8, 12, '#334155');
  rect(ctx, 114, 190, 8, 8, '#f8fafc'); // steaming latte mug
  // Richer multi-layered rising espresso steam curls!
  for (let s = 0; s < 8; s++) {
    const life = (tSec * 0.65 + s * 0.27) % 1;
    const baseX = s % 2 === 0 ? 117 : 130;
    const sy = 166 - life * 38;
    const sx = baseX + Math.sin(tSec * 3.1 + s * 1.6 + life * 5) * (3 + life * 4);
    const alpha = Math.sin(life * Math.PI) * 0.62;
    const sz = life > 0.55 ? 3 : 2;
    ctx.fillStyle = `rgba(255,251,235,${alpha.toFixed(2)})`;
    ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
    if (life < 0.7) {
      ctx.fillStyle = `rgba(255,255,255,${(alpha * 0.65).toFixed(2)})`;
      ctx.fillRect(Math.round(sx + 2), Math.round(sy - 2), 2, 2);
    }
  }

  // Stacked Ceramic Coffee Mugs & Caramel Syrup Bottles behind the Counter!
  const drawStackedMug = (mx: number, my: number, col: string) => {
    framedRect(ctx, mx, my, 12, 9, col, '#3b1c0c');
    rect(ctx, mx + 2, my + 2, 3, 5, shadeHex(col, 0.25));
    rect(ctx, mx + 12, my + 2, 3, 5, shadeHex(col, -0.15)); // mug handle
  };
  drawStackedMug(150, 190, '#fef3c7');
  drawStackedMug(150, 181, '#67e8f9');
  drawStackedMug(150, 172, '#fda4af');
  drawStackedMug(168, 190, '#fde68a');
  drawStackedMug(168, 181, '#ffffff');
  // Small amber sea-salt caramel syrup bottle beside mugs
  framedRect(ctx, 184, 184, 7, 15, '#d97706', '#451a03');
  rect(ctx, 186, 179, 3, 5, '#f8fafc'); // pump nozzle

  // Cozy Latte-Art Chalkboard Menu propped behind the Counter (x=196..244, y=156..198)!
  framedRect(ctx, 196, 156, 48, 43, '#78350f', '#3b1c0c');
  rect(ctx, 200, 160, 40, 35, '#1e293b');
  // Crisp chalk latte-art cup & heart foam doodle on left of menu!
  rect(ctx, 204, 170, 11, 8, '#f8fafc');
  rect(ctx, 203, 178, 13, 2, '#cbd5e1');
  px(ctx, 208, 167, '#fda4af'); // tiny rose latte heart
  px(ctx, 210, 167, '#fda4af');
  px(ctx, 209, 168, '#fda4af');
  // Menu chalk headings & price lines
  rect(ctx, 204, 163, 32, 2, '#fde047');
  rect(ctx, 219, 171, 17, 2, '#e2e8f0');
  rect(ctx, 219, 176, 14, 2, '#7dd3fc');
  rect(ctx, 204, 184, 26, 2, '#fef08a');
  rect(ctx, 204, 189, 30, 2, '#f9a8d4');

  // Illuminated Glass Pastry Display Case with Croissants & Berry Tarts!
  framedRect(ctx, 250, 174, 104, 34, '#bae6fd', '#334155');
  rect(ctx, 253, 177, 98, 28, 'rgba(254,249,195,0.35)');
  rect(ctx, 253, 190, 98, 2, '#94a3b8'); // mid glass shelf
  // Croissants (top shelf)
  for (let p = 0; p < 3; p++) {
    fillPixelEllipse(ctx, 268 + p * 28, 185, 8, 4, '#d97706');
    fillPixelEllipse(ctx, 268 + p * 28, 184, 5, 2, '#fbbf24');
  }
  // Strawberry berry tarts (bottom shelf)
  for (let p = 0; p < 3; p++) {
    rect(ctx, 262 + p * 28, 198, 14, 6, '#f59e0b');
    rect(ctx, 264 + p * 28, 196, 10, 3, '#fffbeb');
    rect(ctx, 267 + p * 28, 194, 4, 3, '#f43f5e');
  }
  if (hoveredId === 'pastryCase') {
    drawSoftGlow(ctx, 302, 192, 56, 24, '251,191,36', 0.26, 2);
  }

  // Wooden ocean-view bar stools!
  for (const sx of [106, 144, 182]) {
    rect(ctx, sx - 2, 258, 4, 24, '#451a03');
    rect(ctx, sx - 8, 276, 16, 3, '#78350f');
    framedRect(ctx, sx - 12, 248, 24, 10, '#f59e0b', '#451a03');
  }
  if (hoveredId === 'cafeStool') {
    drawSoftGlow(ctx, 144, 258, 52, 22, '56,189,248', 0.25, 2);
  }

  // 6. Spinning Vintage Vinyl Record Player on Side Shelf (Right)!
  framedRect(ctx, 522, 228, 70, 52, '#78350f', '#3b1c0c');
  framedRect(ctx, 528, 212, 58, 18, '#b45309', '#451a03');
  // Spinning black vinyl disc with rotating specular glint!
  fillPixelEllipse(ctx, 550, 220, 14, 6, '#0f172a');
  const vAng = tSec * 3.8;
  px(ctx, 550 + Math.cos(vAng) * 9, 220 + Math.sin(vAng) * 3, '#94a3b8');
  fillPixelEllipse(ctx, 550, 220, 4, 2, '#f43f5e'); // vinyl red center label!
  // Tonearm
  rect(ctx, 564, 214, 12, 2, '#cbd5e1');
  // Floating ambient jazz note
  const noteY = 200 - ((tSec * 15) % 26);
  ctx.fillStyle = '#f472b6';
  ctx.fillRect(552 + Math.round(Math.sin(tSec * 3) * 4), Math.round(noteY), 3, 4);
  if (hoveredId === 'cafeVinyl') {
    drawSoftGlow(ctx, 554, 228, 42, 30, '244,114,182', 0.26, 2);
  }

  // 7. Exit driftwood mat
  drawExitThresholdMat(ctx, 278, 320, 84, 32, '#0e7490', '#fef08a', tSec, hoveredId === 'exitDoor');
}

function drawLighthouseInteriorScene(
  ctx: CanvasRenderingContext2D,
  tSec: number,
  skyMode: SkyMode,
  hoveredId: string | null
): void {
  // 1. Circular Weathered Stone Masonry Watchroom Wall
  rect(ctx, 0, 0, INTERIOR_W, 224, '#1e293b');
  for (let row = 0; row < 16; row++) {
    const y = row * 14;
    const off = (row % 2) * 18;
    for (let x = -18; x < INTERIOR_W + 18; x += 36) {
      const dist = Math.abs(x + 18 - INTERIOR_W / 2) / (INTERIOR_W / 2);
      const shade = -0.34 * dist * dist + (hash2d(x, row + 5) - 0.5) * 0.08;
      framedRect(ctx, x + off, y, 35, 13, shadeHex('#475569', shade), '#0f172a');
    }
  }
  // Curved stone wall framing edges
  rect(ctx, 0, 0, 40, 240, '#0f172a');
  rect(ctx, 600, 0, 40, 240, '#0f172a');

  // 2. Upper Fresnel Lens Dome & SWEEPING WARM GOLDEN LIGHT RAYS!
  framedRect(ctx, 246, 0, 148, 34, '#334155', '#0f172a');
  rect(ctx, 256, 6, 128, 22, '#fef08a');
  const sweepPhase = Math.sin(tSec * 0.95);
  const beamTargetX = 320 + sweepPhase * 270;
  ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
  ctx.beginPath();
  ctx.moveTo(294, 28);
  ctx.lineTo(346, 28);
  ctx.lineTo(beamTargetX + 86, 338);
  ctx.lineTo(beamTargetX - 86, 338);
  ctx.closePath();
  ctx.fill();
  drawSoftGlow(ctx, 320, 20, 78, 28, '253,224,71', 0.34, 3);

  // 3. Curved Wooden Spiral Staircase Hugging Left Stone Wall!
  for (let step = 0; step < 9; step++) {
    const sx = 42 + Math.round(Math.sin(step * 0.42) * 26);
    const sy = 56 + step * 18;
    framedRect(ctx, sx, sy, 58, 10, '#78350f', '#271409');
    rect(ctx, sx + 52, sy - 14, 3, 16, '#b45309'); // banister rail post
  }

  // 4. Deep Circular Brass Porthole & Brass Telescope Looking Out at Ocean!
  const px0 = 208;
  const py0 = 122;
  fillPixelEllipse(ctx, px0, py0, 34, 34, '#b45309');
  fillPixelEllipse(ctx, px0, py0, 28, 28, '#0f172a');
  ctx.save();
  ctx.beginPath();
  ctx.arc(px0, py0, 26, 0, Math.PI * 2);
  ctx.clip();
  drawSkyWindowBackdrop(ctx, px0 - 28, py0 - 28, 56, 34, skyMode, tSec);
  rect(ctx, px0 - 28, py0 + 6, 56, 24, skyMode === 'night' ? '#0f172a' : '#0284c7');
  // Sparkling horizon shimmer
  const shimmer = Math.sin(tSec * 3) * 4;
  rect(ctx, px0 - 12 + shimmer, py0 + 12, 18, 2, '#fef08a');
  ctx.restore();
  // Brass rivets around porthole
  for (let r = 0; r < 8; r++) {
    const a = (Math.PI * 2 * r) / 8;
    rect(ctx, px0 + Math.cos(a) * 30 - 1, py0 + Math.sin(a) * 30 - 1, 3, 3, '#fde047');
  }
  // Standing brass telescope on tripod aimed at porthole!
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(210, 186);
  ctx.lineTo(196, 224);
  ctx.moveTo(210, 186);
  ctx.lineTo(224, 224);
  ctx.stroke();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(194, 188);
  ctx.lineTo(224, 170);
  ctx.stroke();
  rect(ctx, 222, 166, 5, 7, '#fde047');
  if (hoveredId === 'lighthouseTelescope') {
    drawSoftGlow(ctx, 210, 174, 42, 42, '56,189,248', 0.26, 2);
  }

  // 4b. Mounted Brass Ship's Helm Wheel, Antique Barometer, Hung Coiled Rope & Warm Oil Wall-Sconces!
  // Warm Glowing Oil Wall-Sconces casting soft circular light pools across the weathered stone!
  const drawWallSconce = (sx: number, sy: number, phase: number) => {
    const flicker = 0.26 + 0.05 * Math.sin(tSec * 5.2 + phase);
    drawSoftGlow(ctx, sx, sy, 38, 34, '251,191,36', flicker, 3);
    drawSoftGlow(ctx, sx, sy, 18, 16, '254,240,138', flicker * 0.9, 2);
    // Wrought-iron wall bracket & brass reflector plate
    framedRect(ctx, sx - 5, sy - 6, 10, 18, '#334155', '#0f172a');
    rect(ctx, sx - 3, sy - 4, 6, 10, '#d97706'); // brass backplate
    // Glass oil chimney & animated flickering golden flame
    framedRect(ctx, sx - 4, sy - 10, 8, 12, '#fde68a', '#78350f');
    const flameY = Math.round(Math.sin(tSec * 8 + phase) * 0.8);
    rect(ctx, sx - 2, sy - 7 + flameY, 4, 6, '#facc15');
    rect(ctx, sx - 1, sy - 5 + flameY, 2, 3, '#ffffff');
    rect(ctx, sx - 5, sy + 2, 10, 4, '#92400e'); // brass oil font
  };
  drawWallSconce(294, 118, 0.4);
  drawWallSconce(576, 120, 2.3);

  // Framed Vintage Sea-Tide Chart on central stone wall (x=336..412, y=82..136)
  framedRect(ctx, 336, 82, 76, 54, '#78350f', '#0f172a');
  rect(ctx, 340, 86, 68, 46, '#fef3c7');
  rect(ctx, 342, 88, 64, 42, '#fde68a');
  // Sea contour waves & red star-beacon mark inside chart
  ctx.strokeStyle = '#0369a1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(346, 116);
  ctx.quadraticCurveTo(364, 98, 382, 110);
  ctx.quadraticCurveTo(394, 118, 402, 100);
  ctx.stroke();
  rect(ctx, 388, 97, 4, 4, '#dc2626');
  px(ctx, 389, 98, '#fef08a');

  // Mounted Brass & Mahogany Ship's Helm Wheel on Right Brick Wall (cx=466, cy=114)!
  const hwX = 466;
  const hwY = 114;
  const hwR = 22;
  // 8 turned mahogany spoke handles radiating outward
  for (let sp = 0; sp < 8; sp++) {
    const a = (Math.PI * 2 * sp) / 8 + Math.PI / 8;
    const xEnd = hwX + Math.cos(a) * (hwR + 8);
    const yEnd = hwY + Math.sin(a) * (hwR + 8);
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hwX, hwY);
    ctx.lineTo(xEnd, yEnd);
    ctx.stroke();
    // Brass handle cap tip
    rect(ctx, xEnd - 1.5, yEnd - 1.5, 3, 3, '#facc15');
  }
  // Mahogany outer wheel rim & brass inlay ring
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(hwX, hwY, hwR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(hwX, hwY, hwR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(hwX, hwY, hwR - 2, 0, Math.PI * 2);
  ctx.stroke();
  // Polished brass center hub
  fillPixelEllipse(ctx, hwX, hwY, 7, 7, '#b45309');
  fillPixelEllipse(ctx, hwX, hwY, 5, 5, '#facc15');
  px(ctx, hwX - 1, hwY - 1, '#ffffff');

  // Antique Brass Barometer Mounted Beside Helm (cx=532, cy=102)!
  const barX = 532;
  const barY = 102;
  fillPixelEllipse(ctx, barX, barY, 16, 16, '#78350f');
  fillPixelEllipse(ctx, barX, barY, 14, 14, '#eab308');
  fillPixelEllipse(ctx, barX, barY, 11, 11, '#fffbeb');
  // Dial ticks & gently quivering pressure needle
  for (let tk = 0; tk < 8; tk++) {
    const a = -Math.PI * 0.85 + (Math.PI * 1.7 * tk) / 7;
    px(ctx, barX + Math.cos(a) * 8, barY + Math.sin(a) * 8, '#334155');
  }
  const barAng = -0.75 + Math.sin(tSec * 0.9) * 0.08;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(barX, barY);
  ctx.lineTo(barX + Math.cos(barAng) * 8, barY + Math.sin(barAng) * 8);
  ctx.stroke();
  fillPixelEllipse(ctx, barX, barY, 2, 2, '#b45309');

  // Hung Coiled Nautical Hemp Rope Mounted on Brick Wall Below Barometer (x=514..554, y=144..204)!
  framedRect(ctx, 526, 140, 14, 5, '#475569', '#0f172a'); // heavy iron cleat
  fillPixelEllipse(ctx, 533, 166, 14, 18, '#78350f');
  fillPixelEllipse(ctx, 533, 166, 12, 16, '#d6b485');
  fillPixelEllipse(ctx, 533, 166, 9, 12, '#a16207');
  fillPixelEllipse(ctx, 533, 166, 7, 9, '#e7cb9d');
  fillPixelEllipse(ctx, 533, 166, 4, 6, '#334155');
  rect(ctx, 528, 146, 10, 4, '#92400e'); // binding wrap
  rect(ctx, 539, 182, 4, 16, '#d6b485'); // trailing weighted rope tail
  fillPixelEllipse(ctx, 541, 198, 4, 3, '#a16207'); // sailor's monkey-fist knot!

  // 5. Timber Plank Watchroom Floor with Circular Woven Compass Rug!
  rect(ctx, 0, 222, INTERIOR_W, 138, '#5c3c24');
  for (let y = 222; y < INTERIOR_H; y += 14) {
    rect(ctx, 0, y, INTERIOR_W, 13, y % 28 === 0 ? '#68442a' : '#563720');
    rect(ctx, 0, y + 13, INTERIOR_W, 1, '#311e10');
  }
  fillPixelEllipse(ctx, 320, 286, 98, 36, '#1e3a8a');
  fillPixelEllipse(ctx, 320, 286, 86, 29, '#1d4ed8');
  fillPixelEllipse(ctx, 320, 286, 68, 21, '#1e3a8a');
  // Woven golden compass rose lines on the circular rug!
  ctx.strokeStyle = 'rgba(253,224,71,0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(260, 286);
  ctx.lineTo(380, 286);
  ctx.moveTo(320, 266);
  ctx.lineTo(320, 306);
  ctx.stroke();

  // 5b. Scattered Rolled Parchment Sea-Charts & Wooden Scroll Basket Beside the Nautical Table!
  // Upright oak map-scroll basket tucked just left of the table (x=264..288, y=242..274)
  framedRect(ctx, 266, 250, 22, 24, '#78350f', '#271409');
  rect(ctx, 268, 256, 18, 2, '#b45309');
  rect(ctx, 268, 266, 18, 2, '#b45309');
  // 3 rolled parchment charts sticking up out of basket with ribbon ties!
  framedRect(ctx, 269, 236, 5, 16, '#fef3c7', '#78350f');
  rect(ctx, 269, 243, 5, 2, '#dc2626'); // red ribbon
  framedRect(ctx, 275, 232, 6, 20, '#fde68a', '#78350f');
  rect(ctx, 275, 241, 6, 2, '#0284c7'); // sea-blue ribbon
  framedRect(ctx, 281, 238, 5, 14, '#fffbeb', '#78350f');
  rect(ctx, 281, 244, 5, 2, '#f59e0b');
  // Scattered rolled parchment scrolls resting beside the right leg of the chart table!
  framedRect(ctx, 388, 262, 20, 6, '#fef3c7', '#78350f');
  rect(ctx, 396, 262, 3, 6, '#dc2626'); // crimson tie
  framedRect(ctx, 392, 269, 18, 5, '#fde68a', '#78350f');
  rect(ctx, 399, 269, 3, 5, '#0ea5e9'); // teal tie

  // 6. Antique Oak Nautical Chart Table with GLOWING Brass Compass Rose!
  const tx = 292;
  const ty = 226;
  framedRect(ctx, tx, ty, 94, 48, '#78350f', '#271409');
  // Parchment sea-map spread across table
  framedRect(ctx, tx + 10, ty + 6, 74, 32, '#fef3c7', '#92400e');
  // Chart route dotted line
  for (let d = 0; d < 8; d++) {
    rect(ctx, tx + 18 + d * 7, ty + 20 + Math.round(Math.sin(d) * 5), 3, 2, '#0284c7');
  }
  // Glowing Brass Compass Rose!
  const pulse = 0.25 + 0.15 * Math.sin(tSec * 2.8);
  drawSoftGlow(ctx, tx + 64, ty + 20, 16, 14, '253,224,71', pulse, 2);
  fillPixelEllipse(ctx, tx + 64, ty + 20, 7, 7, '#b45309');
  fillPixelEllipse(ctx, tx + 64, ty + 20, 5, 5, '#fef08a');
  rect(ctx, tx + 63, ty + 15, 2, 10, '#dc2626');
  if (hoveredId === 'nauticalTable') {
    drawSoftGlow(ctx, tx + 47, ty + 24, 54, 28, '251,191,36', 0.28, 2);
  }

  // 7. Cozy Crimson Velvet Keeper's Armchair & Glowing Storm Lantern on Lower-Left!
  framedRect(ctx, 68, 250, 56, 48, '#991b1b', '#450a0a');
  framedRect(ctx, 76, 266, 40, 24, '#dc2626', '#7f1d1d');
  rect(ctx, 78, 268, 36, 3, '#f87171');
  // Side lantern table + glowing storm lantern
  framedRect(ctx, 128, 264, 20, 28, '#78350f');
  drawSoftGlow(ctx, 138, 254, 24, 22, '251,191,36', 0.28, 3);
  framedRect(ctx, 133, 248, 10, 14, '#78350f');
  rect(ctx, 135, 251, 6, 8, '#fde047');
  if (hoveredId === 'keeperChair') {
    drawSoftGlow(ctx, 100, 274, 46, 26, '251,113,133', 0.25, 2);
  }

  // 8. Richer Twinkling Stardust Motes Floating Through the Sweeping Fresnel Beam!
  for (let i = 0; i < 40; i++) {
    const sx = 58 + ((i * 23 + Math.sin(tSec * 0.75 + i) * 20) % 524);
    const sy = 38 + ((i * 19 + tSec * (5 + (i % 3) * 1.5)) % 256);
    const progressY = Math.max(0, Math.min(1, (sy - 28) / 310));
    const beamCenterAtY = 320 + (beamTargetX - 320) * progressY;
    const beamHalfW = 26 + 60 * progressY;
    const inBeam = Math.abs(sx - beamCenterAtY) < beamHalfW;
    const baseTw = 0.25 + 0.55 * Math.sin(tSec * (inBeam ? 4.2 : 2.5) + i * 1.5);
    const a = Math.min(0.95, inBeam ? baseTw + 0.28 : baseTw * 0.8);
    const rx = Math.round(sx);
    const ry = Math.round(sy);
    if (inBeam && baseTw > 0.42) {
      // Bright twinkling 4-point stardust sparkle caught inside the sweeping Fresnel beam!
      ctx.fillStyle = i % 3 === 0 ? `rgba(186,230,253,${a.toFixed(2)})` : `rgba(255,251,235,${a.toFixed(2)})`;
      ctx.fillRect(rx - 2, ry, 5, 1);
      ctx.fillRect(rx, ry - 2, 1, 5);
      ctx.fillStyle = `rgba(254,240,138,${Math.min(1, a + 0.1).toFixed(2)})`;
      ctx.fillRect(rx, ry, 1, 1);
    } else {
      ctx.fillStyle = i % 3 === 0 ? `rgba(125,211,252,${a.toFixed(2)})` : `rgba(254,240,138,${a.toFixed(2)})`;
      ctx.fillRect(rx, ry, 2, 2);
    }
  }

  // 9. Exit heavy oak threshold mat
  drawExitThresholdMat(ctx, 278, 320, 84, 32, '#1e3a8a', '#fde047', tSec, hoveredId === 'exitDoor');
}

// ============================================================================
// 6. Unified Depth-Sorted Scene Render Entry Point
// ============================================================================

export interface BuildingInteriorRenderParams {
  buildingId: BuildingInteriorId;
  timeMs: number;
  skyMode: SkyMode;
  playerX: number;
  playerY: number;
  playerFacing: 'left' | 'right';
  playerMoving: boolean;
  character: CharacterConfig;
  petX: number;
  petY: number;
  petFacing: 'left' | 'right';
  petState: 'idle' | 'walking' | 'sleeping' | 'happy';
  pet: PetConfig;
  petBubbleText: string | null;
  activeEmote: ActivePlayerEmote | null;
  hoveredId: string | null;
  playerAction: WorldPlayerActionState | null;
  chalkFoxDrawn?: boolean;
}

export function renderBuildingInteriorScene(
  ctx: CanvasRenderingContext2D,
  params: BuildingInteriorRenderParams
): void {
  const {
    buildingId,
    timeMs,
    skyMode,
    playerX,
    playerY,
    playerFacing,
    playerMoving,
    character,
    petX,
    petY,
    petFacing,
    petState,
    pet,
    petBubbleText,
    activeEmote,
    hoveredId,
    playerAction,
    chalkFoxDrawn = false,
  } = params;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const tSec = timeMs / 1000;

  // 1. Draw bespoke interior architecture & animated props
  switch (buildingId) {
    case 'barn':
      drawBarnScene(ctx, tSec, skyMode, hoveredId);
      break;
    case 'windmill':
      drawWindmillScene(ctx, tSec, skyMode, hoveredId);
      break;
    case 'school_interior':
      drawSchoolInteriorScene(ctx, tSec, skyMode, hoveredId, chalkFoxDrawn);
      break;
    case 'zhaosheng_interior':
      drawZhaoshengInteriorScene(ctx, tSec, skyMode, hoveredId);
      break;
    case 'seaside_cafe':
      drawSeasideCafeScene(ctx, tSec, skyMode, hoveredId);
      break;
    case 'lighthouse_interior':
      drawLighthouseInteriorScene(ctx, tSec, skyMode, hoveredId);
      break;
  }

  // 2. Depth-sort player, companion pet, and interior-exclusive NPCs by foot Y!
  const npcs = BUILDING_INTERIOR_NPCS[buildingId];
  const drawables: Array<{ y: number; draw: () => void }> = [];

  for (const npc of npcs) {
    drawables.push({
      y: npc.y,
      draw: () => drawInteriorNpc(ctx, npc, timeMs, hoveredId === npc.id),
    });
  }

  drawables.push({
    y: petY,
    draw: () => {
      drawWorldPet(ctx, petX, petY, pet, petFacing, petState, timeMs);
      if (petBubbleText) {
        drawPetSpeechBubble(ctx, petX, petY, petBubbleText, timeMs, true);
      }
    },
  });

  drawables.push({
    y: playerAction ? playerAction.y : playerY,
    draw: () => {
      drawInteractiveWorldCharacter(
        ctx,
        playerX,
        playerY,
        character,
        playerFacing,
        playerMoving,
        timeMs,
        playerAction
      );
      if (activeEmote) {
        const ax = playerAction ? playerAction.x : playerX;
        const ay = playerAction ? playerAction.y : playerY;
        drawPlayerEmote(ctx, ax, ay, activeEmote, timeMs);
      }
    },
  });

  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) {
    d.draw();
  }

  ctx.restore();
}
