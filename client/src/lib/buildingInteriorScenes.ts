/**
 * Walkable Koi-Density Building Interiors Engine for 《东东的小屋》
 *
 * 8 Ultra-Detailed 640×360 (rendered at 2× native 1280×720) Enterable Interiors:
 *   1. `barn`                农场红谷仓内部 (returns to 'farm')
 *   2. `windmill`            农场风车塔内部 (returns to 'farm')
 *   3. `school_interior`     绒谷第一学园 · 教学楼教室 (returns to 'school')
 *   4. `zhaosheng_interior`  昭盛集团大楼 · 晶辉大堂 (returns to 'zhaosheng')
 *   5. `seaside_cafe`        海獭阿浪小馆 · 咖啡馆内部 (returns to 'seaside')
 *   6. `lighthouse_interior` 星穹古灯塔 · 螺旋守夜厅 (returns to 'seaside')
 *   7. `fortress_interior`   雾岭老宅 · 地下安全屋内部 (returns to 'fortress')
 *   8. `ramen_interior`      福瑞夜市 · 蓝熊猫拉面馆内部 (returns to 'market')
 *
 * Strict Rules:
 *   • ZERO canvas blur anywhere — crisp 1px outlines, multi-tone pixel shading,
 *     and layered translucent alpha polygons for silky 60fps across all devices.
 *   • Strictly interior-exclusive bespoke Furry NPCs (10 unique sprites cached at 72×96).
 *   • Zero story spoilers, zero third-party game names.
 */

import type { CharacterConfig, PetConfig } from './character';
import type { ZoneCollisionMap } from './collision';
import type { SkyMode } from '../components/PixelCabinExterior';
import {
  drawHdSceneBackdrop,
  getLoadedHdSceneImage,
  type HdSceneId,
} from './hdSceneBackdrop';
import { drawHdSceneLiveMotion } from './hdSceneLiveMotion';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';
import { drawModularSpriteBottom, drawModularSpriteCentered } from './modularHdSprites';
import type { WorldBgmZone } from './worldBgm';
import { drawWorldPet, hash2d, px, rect, shadeHex } from './pixelRenderer';
import {
  drawInteractiveWorldCharacter,
  type WorldPlayerActionState,
} from './worldInteractions';
import { drawPetSpeechBubble } from './petEmotes';
import { drawPlayerEmote, type ActivePlayerEmote } from './playerEmotes';
import { getTownHoneyCoins, isValidCalendarDateKey, tryAddTownHoneyCoins } from './townEconomy';
import { drawNb3ActionPose, drawNb3Sprite } from './nb3SpriteEngine';
import {
  resolveTavernPatronActionPose,
  type TavernDynamicPatron,
} from './livingNpcSchedule';

export type BuildingInteriorId =
  | 'barn'
  | 'windmill'
  | 'school_interior'
  | 'zhaosheng_interior'
  | 'seaside_cafe'
  | 'lighthouse_interior'
  | 'fortress_interior'
  | 'ramen_interior'
  | 'magic_shop_interior'
  | 'tavern_interior';

export type InteriorSpecialTriggerId =
  | 'school_story'
  | 'zhaosheng_story'
  | 'fortress_story'
  | 'lighthouse_mystery'
  | 'rf_magic_shop';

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
    emoji: '◆',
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
      '干草垛软乎乎的，闻起来有太阳的味道',
      '哞～奶牛阿姨的铃铛好好听呀',
      '小绵羊的毛茸茸耳朵一动一动的',
      '刚挤的温热鲜奶一定超级香甜',
      '母鸡窝里好像藏着暖暖的新鲜鸡蛋',
    ],
    welcomeToast: '走进温暖的农场红谷仓！可以摸摸奶牛小羊、打奶油，或找花牛大婶「奶糖」聊天',
  },
  windmill: {
    id: 'windmill',
    name: '农场风车塔内部',
    shortName: '风车塔',
    returnZoneLabel: '返回牧场农场',
    emoji: '◆',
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
      '头顶的木头大齿轮咔哒咔哒转个不停',
      '窗外风车大叶片呼呼扫过蓝天呢',
      '空气里飘着淡淡的麦香和面粉雾气',
      '风伯爷爷的黄铜护目镜亮晶晶的',
      '石磨转起来好有节奏感呀～',
    ],
    welcomeToast: '踏入农场风车塔！听听巨型木齿轮的节拍，转动石磨磨小麦，或向老獾技师「风伯」讨教机械心得',
  },
  school_interior: {
    id: 'school_interior',
    name: '绒谷第一学园 · 教学楼教室',
    shortName: '学园教室',
    returnZoneLabel: '返回第一学园',
    emoji: '◆',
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
      '白窗帘被微风吹得轻轻飘起来啦',
      '阳光里亮晶晶的粉笔灰像小星星',
      '主人坐进课桌温习的样子超认真',
      '米粒抱着的书堆得比耳朵还高呢',
      '课间去接杯温开水润润喉吧',
    ],
    welcomeToast: '来到明亮的教学楼教室！可以在黑板画简笔画、坐课桌温习，或找猫头鹰学委「周明」与垂耳兔「米粒」聊聊',
  },
  zhaosheng_interior: {
    id: 'zhaosheng_interior',
    name: '昭盛集团大楼 · 晶辉大堂',
    shortName: '晶辉大堂',
    returnZoneLabel: '返回昭盛广场',
    emoji: '◆',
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
      '头顶的水晶大吊灯像洒满星尘一样闪耀',
      '中间那个全息光影徽章一直在缓缓旋转呢',
      '大理石地板亮得都能照出我的小爪子',
      '现磨黑巧美式飘来香醇的烘焙气息',
      '电梯楼层数字一直在叮咚跳动耶',
    ],
    welcomeToast: '步入昭盛集团「晶辉大堂」！轻触全息徽章、在咖啡吧品尝美式，或与前台白猫「林汐」打个招呼',
  },
  seaside_cafe: {
    id: 'seaside_cafe',
    name: '海獭阿浪小馆 · 咖啡馆内部',
    shortName: '海景咖啡馆',
    returnZoneLabel: '返回绒海海滨',
    emoji: '◆',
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
      '窗外碧蓝海浪一波一波闪着碎金',
      '海玻璃风铃叮叮当当的，好治愈',
      '甜点柜里的黄油可颂香得我直流口水',
      '黑胶唱机正放着慵懒的海风爵士乐',
      '珠珠头顶的厨师贝雷帽软萌软萌的',
    ],
    welcomeToast: '欢迎光临海獭阿浪小馆！来吧台细品海盐焦糖拿铁、随黑胶爵士摇摆，或找橘猫学徒「珠珠」聊聊甜点',
  },
  lighthouse_interior: {
    id: 'lighthouse_interior',
    name: '星穹古灯塔 · 螺旋守夜厅',
    shortName: '古灯塔内部',
    returnZoneLabel: '返回绒海海滨',
    emoji: '◆',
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
      '塔顶透镜洒下的金色光束缓缓扫过石墙呢',
      '海图桌上的铜罗盘正发着温暖微光',
      '透过黄铜望远镜能望见雾海远方的星光',
      '老海鸥船长的风暴提灯看起来很有故事',
      '守夜扶手椅暖洋洋的，听着海涛声好安心',
    ],
    welcomeToast: '登上星穹古灯塔守夜厅！翻阅《雾海守夜人航海志》或向老海鸥船长「白帆」打听雾海传说',
  },
  fortress_interior: {
    id: 'fortress_interior',
    name: '雾岭老宅 · 地下安全屋内部',
    shortName: '地下安全屋',
    returnZoneLabel: '返回雾岭老宅',
    emoji: '◆',
    bgHex: '#101714',
    borderClass: 'md:border-emerald-600/75',
    accentHex: '#34d399',
    bgmZone: 'station',
    spawnX: 320,
    spawnY: 300,
    petSpawnX: 288,
    petSpawnY: 306,
    walkFloorMinY: 224,
    petLines: [
      '铸铁火炉噼啪作响，铜壶里咕嘟咕嘟冒着热汤香气',
      '绿色警戒雷达一圈一圈扫过屏幕，好有安全感呀',
      '货架上的黄桃罐头码得整整齐齐，真想尝一口',
      '德牧铁盾大叔戴着无线电耳机看起来超可靠',
      '毛毯长凳暖烘烘的，外面风声再大都不怕',
    ],
    welcomeToast: '步入雾岭老宅地下安全屋！在铁炉旁烤手煮热汤、检查外围雷达，或找德牧安全官「铁盾」聊聊',
  },
  ramen_interior: {
    id: 'ramen_interior',
    name: '福瑞夜市 · 蓝熊猫拉面馆',
    shortName: '拉面馆',
    returnZoneLabel: '返回福瑞夜市',
    emoji: '◆',
    bgHex: '#21100c',
    borderClass: 'md:border-rose-600/75',
    accentHex: '#38bdf8',
    bgmZone: 'market',
    spawnX: 320,
    spawnY: 300,
    petSpawnX: 288,
    petSpawnY: 306,
    walkFloorMinY: 224,
    petLines: [
      '大锅里的豚骨浓汤咕噜咕噜翻滚，香气直钻鼻尖',
      '蓝熊猫「拉面」挂着荧光绿耳机煮面的样子超酷',
      '红纸灯笼轻轻晃悠，把整个拉面馆照得暖融融的',
      '黑糖波霸奶茶摇起来沙沙响，珍珠一定超级Q弹',
      '赤狐厨师阿焰甩面勺的架势也超帅气呢',
    ],
    welcomeToast: '欢迎光临拉面馆！来吧台嗦热腾腾豚骨拉面、摇黑糖波霸奶茶，找蓝熊猫店长「拉面」或阿焰唠唠',
  },
  magic_shop_interior: {
    id: 'magic_shop_interior',
    name: '福瑞夜市 · RF崔铭哲的星弦魔法杂货铺',
    shortName: '星弦魔法铺',
    returnZoneLabel: '返回福瑞夜市',
    emoji: '◆',
    bgHex: '#0b1026',
    borderClass: 'md:border-indigo-500/80',
    accentHex: '#60a5fa',
    bgmZone: 'market',
    spawnX: 320,
    spawnY: 312,
    petSpawnX: 284,
    petSpawnY: 314,
    walkFloorMinY: 228,
    petLines: [
      '货架上的蓝莓星露药水一闪一闪的，闻起来甜甜的',
      '蓝白狼店长 RF崔铭哲 穿着星辰魔法袍好帅气呀',
      '竖琴角落飘出金色音符，听得尾巴都在跟着打拍子',
      '水晶球里好像映出了一大片星空，真神奇',
      '魔法铺的暖黄月牙灯照得人心里暖融融的',
    ],
    welcomeToast: '欢迎光临 RF崔铭哲 的星弦魔法杂货铺！挑选奇趣魔法小玩意，或到吟游角听一首治愈弹唱吧',
  },
  tavern_interior: {
    id: 'tavern_interior',
    name: '福瑞夜市 · 风语酒馆',
    shortName: '风语酒馆',
    returnZoneLabel: '返回福瑞夜市',
    emoji: '◆',
    bgHex: '#18100c',
    borderClass: 'md:border-teal-600/80',
    accentHex: '#2dd4bf',
    bgmZone: 'market',
    spawnX: 320,
    spawnY: 312,
    petSpawnX: 282,
    petSpawnY: 314,
    walkFloorMinY: 228,
    petLines: [
      '壁炉里的桦木柴噼啪作响，整个酒馆都是暖烘烘的麦芽香气',
      '吊灯上的风铃轻轻晃动，听着就让人想点一杯冰镇风薄荷麦芽饮',
      '好多小镇熟面孔晚上都会溜来这儿喝一杯聊天呢，好热闹呀',
      '右边墙上那块委托悬赏板贴得满满当当，说不定能碰见风系龙凌巽',
    ],
    welcomeToast: '欢迎推门走进「风语酒馆」！橡木吧台小酌、壁炉取暖、窗下幸运扭蛋机一发入魂，或查看凌巽的委托板～',
  },
};

export const BUILDING_INTERIOR_NPCS: Readonly<Record<BuildingInteriorId, readonly InteriorNpcDef[]>> = {
  barn: [
    {
      id: 'npc_naitang',
      buildingId: 'barn',
      name: '花牛大婶「奶糖」',
      shortName: '奶糖',
      emoji: '◆',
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
        '旁边木桶刚接满新鲜牛乳，试试搅一搅打发奶油，每天还能赚点牧场零花蜜罐币呢',
        '架子上的小母鸡可勤快了，咯咯哒一叫，就又多了一颗热乎乎的草鸡蛋～',
      ],
    },
  ],
  windmill: [
    {
      id: 'npc_fengbo',
      buildingId: 'windmill',
      name: '老獾技师「风伯」',
      shortName: '风伯',
      emoji: '◆',
      title: '风车塔首席机械匠师',
      x: 468,
      y: 266,
      facing: 'left',
      accent: '#fbbf24',
      dailyGiftCoins: 6,
      greeting: '呵呵呵～听见这木齿咬合的节奏没？每转一圈，都是山谷清风写给小麦的情诗！',
      lines: [
        '这座风车塔的橡木伞齿轮我保养了三十年，涂上蜂蜡之后顺滑得像丝绸一样',
        '来试试推一推中间的青石磨盘！新磨出的金色面粉细得像云雾，做吐司香极了！',
        '从那扇拱形高窗望出去，整片绒谷田野与旋转风帆尽收眼底，烦恼一吹就散',
        '累了就坐面粉袋旁边的橡木长凳歇会儿，听着齿轮滴答声，心一下子就静下来了。',
      ],
    },
  ],
  school_interior: [
    {
      id: 'npc_zhouming',
      buildingId: 'school_interior',
      name: '学委猫头鹰「周明」',
      shortName: '周明',
      emoji: '◆',
      title: '高三(1)班学习委员',
      x: 194,
      y: 254,
      facing: 'right',
      accent: '#38bdf8',
      dailyGiftCoins: 6,
      greeting: '早安同学！今天的黑板值日刚擦得一尘不染，笔记和圆规都已经摆整齐啦！',
      lines: [
        '高三冲刺阶段最重要的是稳住心态——每天扎实弄懂两道压轴大题，就赢过昨天的自己！',
        '前面那张空课桌擦得干干净净，你可以坐下来静心温习，也可以随时重温学园篇章',
        '讲台黑板右侧留了涂鸦角，课间放松时画只小狐狸简笔画，大家看了都会会心一笑',
        '别忘了劳逸结合呀，走廊饮水机里常备着温开水，喝一口再继续加油！',
      ],
    },
    {
      id: 'npc_mili',
      buildingId: 'school_interior',
      name: '图书管理员垂耳兔「米粒」',
      shortName: '米粒',
      emoji: '◆',
      title: '教室图书角小小管理员',
      x: 416,
      y: 256,
      facing: 'left',
      accent: '#fbbf24',
      dailyGiftCoins: 6,
      greeting: '轻轻的～小心脚下！我刚把新借来的几何习题册和课外散文集搬回来整理好啦！',
      lines: [
        '阳光穿过白窗帘照在书页上的时候，连最难的立体几何辅助线都变得温柔起来了呢。',
        '我偷偷在每本借阅卡背面都盖了一枚小小松果印章，希望借书的同学都能好运连连！',
        '听说在课桌上认真自习满十分钟，心情会像刚晒过的棉被一样踏实～',
        '要是口渴了就去靠墙饮水机接杯温水吧，我竖起长耳朵听着沙沙翻书声就觉得超安心！',
      ],
    },
  ],
  zhaosheng_interior: [
    {
      id: 'npc_linxi',
      buildingId: 'zhaosheng_interior',
      name: '前台礼仪白猫「林汐」',
      shortName: '林汐',
      emoji: '◆',
      title: '昭盛集团晶辉大堂首席礼仪',
      x: 414,
      y: 248,
      facing: 'left',
      accent: '#c084fc',
      dailyGiftCoins: 8,
      greeting: '您好，欢迎莅临昭盛集团晶辉大堂，请问需要为您预约来访登记，还是先来一杯手冲美式？',
      lines: [
        '中央的全息集团徽章采用最新浮空光影投影，轻轻触碰底座就会绽放青金星芒哦',
        '左侧丝绒等候区视野极佳，落座稍歇片刻，也能由此直接步入昭盛专属故事章节',
        '右侧行政咖啡吧全天候供应现磨黑巧美式，香气醇厚却不苦涩，推荐您品尝一下',
        '电梯间正在高速运行中，顶层观景廊今天天气晴朗，能俯瞰整片绒海金融港！',
      ],
    },
    {
      id: 'npc_chenrui',
      buildingId: 'zhaosheng_interior',
      name: '大堂安保柴犬「陈锐」',
      shortName: '陈锐',
      emoji: '◆',
      title: '昭盛大厦精锐礼宾安保队长',
      x: 196,
      y: 252,
      facing: 'right',
      accent: '#38bdf8',
      dailyGiftCoins: 6,
      greeting: '敬礼！晶辉大堂安防系统运转一切正常，贵宾请放心在馆内自由参观。',
      lines: [
        '这两台黄铜高速电梯每三秒刷新一次楼层状态，从 1 楼直达 36 层只需十几秒',
        '我们安保队虽说平时表情严肃，但私下都很喜欢大堂右侧现磨咖啡的焦糖香气',
        '头顶的水晶吊灯共有三百六十枚光学切面，每天清晨都会由专人校准光折射角度',
        '若您想在大堂丝绒沙发稍作休息，请随意落座，有任何需要随时招呼我即可！',
      ],
    },
  ],
  seaside_cafe: [
    {
      id: 'npc_zhuzhu',
      buildingId: 'seaside_cafe',
      name: '甜点橘猫学徒「珠珠」',
      shortName: '珠珠',
      emoji: '◆',
      title: '海獭阿浪小馆元气烘焙学徒',
      x: 446,
      y: 254,
      facing: 'left',
      accent: '#22d3ee',
      dailyGiftCoins: 8,
      greeting: '喵呜～欢迎光临海景小馆！刚出炉的黄油可颂还脆得掉渣，海盐焦糖拿铁也拉好花啦！',
      lines: [
        '听见窗边海玻璃风铃的声音了吗？海风一吹，就像整片大海都在轻轻哼歌',
        '快坐上吧台高脚凳尝尝招牌海盐焦糖拿铁吧！细细品味还有每日小馆福利蜜罐币哦',
        '右边木架上的复古黑胶正播着海岸爵士，跟着节拍晃一晃，海鸥都在窗外拍翅膀呢',
        '甜点柜里的浆果挞是我今天亲手刷的蜂蜜果胶，靠近闻一闻，甜滋滋的香气能治愈一切',
      ],
    },
  ],
  lighthouse_interior: [
    {
      id: 'npc_baifan',
      buildingId: 'lighthouse_interior',
      name: '老海鸥船长「白帆」',
      shortName: '白帆',
      emoji: '◆',
      title: '星穹古灯塔老守夜人',
      x: 432,
      y: 266,
      facing: 'left',
      accent: '#fbbf24',
      dailyGiftCoins: 8,
      greeting: '哈哈，年轻的旅人！能爬上螺旋石阶来到守夜厅，看来你也被这束古灯塔的金光吸引啦',
      lines: [
        '每隔六秒，头顶菲涅耳透镜就会扫过整片雾海——三十年来，它替迷途的归舟照亮了无数个夜。',
        '桌面上摊开的那本《雾海守夜人航海志》，记录着一段关于旧航标与海风回声的神秘往事',
        '想看看雾海深处的灯火吗？去左后方那架黄铜望远镜前眺望一眼，偶尔能瞥见星光帆影',
        '要是走累了，就在我的红丝绒守夜扶手椅里歇会儿，提灯暖烘烘的，海涛声是最好的摇篮曲。',
      ],
      specialAction: {
        label: '探索《雾海灯塔 · 守夜人回声》',
        specialId: 'lighthouse_mystery',
      },
    },
  ],
  fortress_interior: [
    {
      id: 'npc_tiedun',
      buildingId: 'fortress_interior',
      name: '德牧安全官「铁盾」',
      shortName: '铁盾',
      emoji: '◆',
      title: '雾岭地下安全屋首席防务官',
      x: 422,
      y: 254,
      facing: 'left',
      accent: '#34d399',
      dailyGiftCoins: 6,
      greeting: '敬礼！厚钢气密门与外围雷达全部绿灯运转，进安全屋就把心放到肚子里吧',
      lines: [
        '右侧货架刚清点过一遍——黄桃罐头、桶装净水和急救箱储备充足，足够安稳过冬！',
        '太阳能蓄电池组今天充到 98%，中控雷达每一圈扫描都干干净净，雾岭外围很平静',
        '右边铸铁火炉上挂着铜壶熬着热蔬菜浓汤，手冷的话快去炉边烤烤手暖和暖和',
        '左边的格子毛毯长凳很结实，坐下来核对一下物资清单，或者随时去雷达台重温雾岭防线故事。',
      ],
      specialAction: {
        label: '进入末世剧情',
        specialId: 'fortress_story',
      },
    },
  ],
  ramen_interior: [
    {
      id: 'npc_ramian',
      buildingId: 'ramen_interior',
      name: '蓝熊猫店长「拉面」',
      shortName: '拉面',
      emoji: '◆',
      title: '异色瞳蓝熊猫 · 拉面馆招牌主理人',
      x: 342,
      y: 254,
      facing: 'right',
      accent: '#38bdf8',
      dailyGiftCoins: 10,
      greeting: '哟！总算来我店里坐坐啦～招牌加蛋加叉烧豚骨拉面管够，今天我请客，拿点零花蜜罐币再去逛夜市',
      lines: [
        '别光盯着我这双左红右绿的异色瞳和黄色护目镜看呀——锅里的拉面再不捞就要坨啦',
        '脖子上这副霓虹绿耳机专门用来听厨房颠勺 BGM 的，一边甩面一边打节拍，汤底都更香了',
        '偷偷告诉你：去魔法穿衣镜里选「蓝熊猫·拉面」，你也能直接变成我满小镇乱逛喔',
        '夜里不管逛副本多累，只要福瑞夜市的灯笼还亮着，拉面馆永远给你留一碗热腾腾的头汤',
      ],
    },
    {
      id: 'npc_ayan',
      buildingId: 'ramen_interior',
      name: '赤狐拉面主厨「阿焰」',
      shortName: '阿焰',
      emoji: '◆',
      title: '拉面奶茶馆元气主厨',
      x: 472,
      y: 256,
      facing: 'left',
      accent: '#fb923c',
      dailyGiftCoins: 8,
      greeting: '欢迎光临！这锅熬足十二小时的招牌豚骨浓汤正沸着呢，快上吧台坐，热面马上出锅',
      lines: [
        '嗦拉面就得趁热！溏心蛋吸满醇厚豚骨汤汁，再来一口，夜市晚风的寒气瞬间全散啦',
        '隔壁奶茶台刚煮好一锅琥珀黑糖波霸珍珠，亲自摇一杯奶茶，香气能飘出半条福瑞夜市',
        '蓝熊猫店长「拉面」每次试汤都要连嗦两大碗，有他把关口味绝对稳稳的',
        '右下角音箱正放着夜市轻音乐，吃饱喝足跟着节拍晃两下，心情准保像冒泡的奶盖一样轻盈',
      ],
    },
  ],
  magic_shop_interior: [
    {
      id: 'npc_rf_cui',
      buildingId: 'magic_shop_interior',
      name: '魔导吟游狼「RF崔铭哲」',
      shortName: 'RF崔铭哲',
      emoji: '◆',
      title: '蓝白金瞳魔导狼 · 星弦魔法杂货铺店主 & 舞台治愈吟游诗人',
      x: 320,
      y: 252,
      facing: 'right',
      accent: '#60a5fa',
      dailyGiftCoins: 10,
      greeting: '欢迎来到星弦魔法杂货铺！聚光灯下正适合拨动星弦，先坐下听我唱一曲治愈吟游曲，再去两边魔药架和魔法书架挑挑奇趣小玩意吧',
      lines: [
        '你看天花板上那盏星辰水晶吊灯，还有绕着书架乱飞的魔法书——它们一听见我的鲁特琴声就会跟着打节拍飞舞',
        '左手边魔药架摆满蓝莓星露、精灵瓶与占卜水晶球，右手边魔法书架藏着星图卷轴和吟游手绘歌集，买完都能现场施放把玩喔',
        '不管刚从地牢肉鸽还是怪谈副本回来，站在中央聚光灯舞台前听我弹完一曲治愈歌，所有疲惫都会跟着星辉散掉',
        '对了！去魔法穿衣镜里选「蓝白狼·RF崔铭哲」，你也能换上我的星辰魔法袍、招牌蓝夹克还有温泉浴巾满世界逛喔',
      ],
      specialAction: {
        label: '打开魔法小玩意铺 & 吟游治愈台',
        specialId: 'rf_magic_shop',
      },
    },
  ],
  tavern_interior: [],
};

export const INTERIOR_PLAYER_CLONE_NPC_ID: Readonly<
  Partial<Record<CharacterConfig['species'], string>>
> = {
  dongdong: 'npc_dongdong',
  cuicuisha: 'npc_cuicuisha',
  mingsu: 'npc_mingsu',
  xiaoyu: 'npc_xiaoyu',
  ramian: 'npc_ramian',
  rf_cui: 'npc_rf_cui',
  lingxun: 'npc_lingxun',
};

export function getInteriorPlayerCloneNpcId(species: CharacterConfig['species']): string | null {
  return Object.prototype.hasOwnProperty.call(INTERIOR_PLAYER_CLONE_NPC_ID, species)
    ? (INTERIOR_PLAYER_CLONE_NPC_ID[species] ?? null)
    : null;
}

const INTERIOR_LABEL_WIDTH_CACHE = new Map<string, number>();
const INTERIOR_LABEL_WIDTH_CACHE_MAX = 512;

function measureInteriorLabelWidth(ctx: CanvasRenderingContext2D, text: string): number {
  const key = `${ctx.font}|${text}`;
  const cached = INTERIOR_LABEL_WIDTH_CACHE.get(key);
  if (cached !== undefined) return cached;
  const width = Math.ceil(ctx.measureText(text).width);
  if (INTERIOR_LABEL_WIDTH_CACHE.size >= INTERIOR_LABEL_WIDTH_CACHE_MAX) {
    const oldestKey = INTERIOR_LABEL_WIDTH_CACHE.keys().next().value;
    if (oldestKey !== undefined) INTERIOR_LABEL_WIDTH_CACHE.delete(oldestKey);
  }
  INTERIOR_LABEL_WIDTH_CACHE.set(key, width);
  return width;
}

export const BUILDING_INTERIOR_COLLISIONS: Readonly<Record<BuildingInteriorId, ZoneCollisionMap>> = {
  barn: {
    bounds: { x: 36, y: 222, w: 568, h: 122 },
    blocked: [
      // Hay bales + seals narrow 18px left / 20px top dead-end traps
      { x: 36, y: 222, w: 108, h: 80 },
      // Milk churn & bucket + seals right/top dead-end traps
      { x: 518, y: 222, w: 86, h: 38 },
    ],
  },
  windmill: {
    bounds: { x: 48, y: 224, w: 544, h: 120 },
    blocked: [
      // Central stone gristmill + flour mound
      { x: 184, y: 224, w: 108, h: 42 },
      // Blueprint desk + seals 12px top trap
      { x: 524, y: 224, w: 68, h: 58 },
      // Wheat sheaves + 2 flour sacks + oak bench + seals 16px left trap
      { x: 48, y: 224, w: 88, h: 78 },
    ],
  },
  school_interior: {
    bounds: { x: 36, y: 222, w: 568, h: 122 },
    blocked: [
      // Front-left desk + chair + satchel
      { x: 82, y: 256, w: 82, h: 52 },
      // Center desk + chair + satchel
      { x: 246, y: 256, w: 84, h: 52 },
      // Water dispenser base edge
      { x: 474, y: 222, w: 36, h: 6 },
      // Sliding exit door frame
      { x: 560, y: 222, w: 44, h: 12 },
    ],
  },
  zhaosheng_interior: {
    bounds: { x: 38, y: 224, w: 564, h: 120 },
    blocked: [
      // Holo pedestal + seals 12px behind-holo trap
      { x: 292, y: 224, w: 56, h: 46 },
      // Velvet sofa + seals 18px left trap
      { x: 38, y: 256, w: 106, h: 48 },
      // Espresso bar + machine + seals top & right traps
      { x: 500, y: 224, w: 102, h: 68 },
    ],
  },
  seaside_cafe: {
    bounds: { x: 38, y: 224, w: 564, h: 120 },
    blocked: [
      // Espresso & pastry counter
      { x: 64, y: 220, w: 302, h: 32 },
      // 3 ocean-view bar stools
      { x: 92, y: 250, w: 104, h: 32 },
      // Vinyl shelf + turntable + seals top & right traps
      { x: 520, y: 224, w: 82, h: 60 },
    ],
  },
  lighthouse_interior: {
    bounds: { x: 52, y: 224, w: 536, h: 120 },
    blocked: [
      // Spiral stair plinth + winged armchair + side lantern table
      { x: 52, y: 224, w: 98, h: 78 },
      // Brass telescope tripod feet
      { x: 190, y: 224, w: 40, h: 6 },
      // Upright oak map-scroll basket + nautical chart table
      { x: 264, y: 224, w: 124, h: 54 },
      // Rolled parchment scrolls right of table
      { x: 388, y: 260, w: 22, h: 16 },
    ],
  },
  fortress_interior: {
    bounds: { x: 38, y: 224, w: 564, h: 120 },
    blocked: [
      // Survival cot/bench + seals 20px left trap
      { x: 38, y: 260, w: 114, h: 46 },
      // Cast-iron woodstove + firewood + hearth + seals top & right traps
      { x: 496, y: 224, w: 106, h: 72 },
    ],
  },
  ramen_interior: {
    bounds: { x: 38, y: 224, w: 564, h: 120 },
    blocked: [
      // Ramen & boba counter
      { x: 64, y: 220, w: 336, h: 32 },
      // 3 crimson counter stools
      { x: 94, y: 250, w: 116, h: 32 },
      // Music & lantern shelf + seals top & right traps
      { x: 516, y: 224, w: 86, h: 60 },
    ],
  },
  magic_shop_interior: {
    bounds: { x: 34, y: 228, w: 572, h: 116 },
    blocked: [
      // Left wall-to-wall potion & magic relic counter
      { x: 34, y: 224, w: 184, h: 42 },
      // Center raised spotlight bard stage (walk right up to front edge y=276!)
      { x: 252, y: 224, w: 136, h: 44 },
      // Right wall-to-wall enchanted grimoire shelves & magic scroll desk
      { x: 424, y: 224, w: 182, h: 42 },
    ],
  },
  tavern_interior: {
    bounds: { x: 34, y: 228, w: 572, h: 116 },
    blocked: [
      // Left stone hearth fireplace apron
      { x: 34, y: 224, w: 96, h: 32 },
      // Long oak tavern bar counter (center-left)
      { x: 152, y: 224, w: 224, h: 28 },
      // Foreground left cozy tavern table
      { x: 108, y: 280, w: 46, h: 28 },
      // Foreground center-right cozy tavern table
      { x: 368, y: 280, w: 46, h: 28 },
      // Right wall bounty board & weapon rack base
      { x: 548, y: 224, w: 58, h: 34 },
      // Vintage Lucky Gachapon Machine standing beneath the moonlit window
      { x: 420, y: 224, w: 36, h: 20 },
    ],
  },
};

export const BUILDING_INTERIOR_HOTSPOTS: Readonly<Record<BuildingInteriorId, readonly InteriorHotspotDef[]>> = {
  barn: [
    {
      id: 'hayBale',
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
      label: '鲜奶桶与奶油搅拌器',
      shortLabel: '挤鲜奶+6蜜罐币',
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
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
      label: '青石小麦磨盘',
      shortLabel: '磨小麦+6蜜罐币',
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
      emoji: '◆',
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
      emoji: '◆',
      label: '老獾技师「风伯」',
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
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
      label: '学委猫头鹰「周明」',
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
      emoji: '◆',
      label: '图书管理员垂耳兔「米粒」',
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
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
      label: '大堂安保柴犬「陈锐」',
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
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
      label: '海景吧台高脚凳',
      shortLabel: '海盐拿铁+8蜜罐币',
      subLabel: '吧台品饮 · 每日×2',
      x: 84,
      y: 234,
      w: 112,
      h: 64,
      tagX: 138,
      tagY: 218,
      walkX: 144,
      walkY: 291,
      accent: '#38bdf8',
      kind: 'prop',
    },
    {
      id: 'pastryCase',
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
      label: '甜点橘猫学徒「珠珠」',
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
      emoji: '◆',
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
      emoji: '◆',
      label: '守夜人丝绒扶手椅',
      shortLabel: '守夜扶手椅',
      subLabel: '落座听海涛声',
      x: 62,
      y: 244,
      w: 82,
      h: 64,
      tagX: 102,
      tagY: 228,
      walkX: 160,
      walkY: 288,
      accent: '#fb7185',
      kind: 'prop',
    },
    {
      id: 'lighthouseTelescope',
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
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
      emoji: '◆',
      label: '走出星穹古灯塔',
      shortLabel: '走出古灯塔',
      subLabel: '返回绒海海滨',
      x: 274,
      y: 316,
      w: 92,
      h: 40,
      tagX: 320,
      tagY: 334,
      walkX: 320,
      walkY: 324,
      accent: '#4ade80',
      kind: 'exit',
    },
  ],
  fortress_interior: [
    {
      id: 'bunkerBench',
      emoji: '◆',
      label: '格子毛毯安全屋长凳',
      shortLabel: '整理物资',
      subLabel: '坐下核对清单',
      x: 56,
      y: 246,
      w: 96,
      h: 60,
      tagX: 104,
      tagY: 230,
      walkX: 166,
      walkY: 286,
      accent: '#f59e0b',
      kind: 'prop',
    },
    {
      id: 'radarMonitor',
      emoji: '◆',
      label: '外围警戒雷达与蓄电墙',
      shortLabel: '警戒雷达',
      subLabel: '巡检 / 末世剧情',
      x: 214,
      y: 80,
      w: 158,
      h: 128,
      tagX: 292,
      tagY: 66,
      walkX: 292,
      walkY: 238,
      accent: '#34d399',
      kind: 'prop',
    },
    {
      id: 'bunkerStove',
      emoji: '◆',
      label: '铸铁火炉与铜壶热汤',
      shortLabel: '煮热汤+8蜜罐币',
      subLabel: '烤手暖身 · 每日×2',
      x: 496,
      y: 204,
      w: 90,
      h: 88,
      tagX: 540,
      tagY: 188,
      walkX: 480,
      walkY: 274,
      accent: '#fb923c',
      kind: 'prop',
    },
    {
      id: 'npc_tiedun',
      emoji: '◆',
      label: '德牧安全官「铁盾」',
      shortLabel: '铁盾',
      subLabel: '聊天 / 每日问候礼',
      x: 398,
      y: 200,
      w: 48,
      h: 60,
      tagX: 422,
      tagY: 186,
      walkX: 384,
      walkY: 260,
      accent: '#34d399',
      kind: 'npc',
      npcId: 'npc_tiedun',
    },
    {
      id: 'exitDoor',
      emoji: '◆',
      label: '走出地下安全屋',
      shortLabel: '走出安全屋',
      subLabel: '返回雾岭老宅',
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
  ramen_interior: [
    {
      id: 'ramenStool',
      emoji: '◆',
      label: '招牌豚骨拉面吧台',
      shortLabel: '豚骨拉面+8蜜罐币',
      subLabel: '吧台嗦面 · 每日×2',
      x: 84,
      y: 232,
      w: 132,
      h: 64,
      tagX: 150,
      tagY: 216,
      walkX: 152,
      walkY: 291,
      accent: '#fb923c',
      kind: 'prop',
    },
    {
      id: 'bobaCounter',
      emoji: '◆',
      label: '黑糖波霸珍珠奶茶台',
      shortLabel: '摇波霸奶茶',
      subLabel: '手摇琥珀珍珠',
      x: 244,
      y: 170,
      w: 72,
      h: 78,
      tagX: 274,
      tagY: 158,
      walkX: 280,
      walkY: 266,
      accent: '#fbbf24',
      kind: 'prop',
    },
    {
      id: 'lanternCorner',
      emoji: '◆',
      label: '夜市暖灯轻音乐角',
      shortLabel: '轻音乐摇摆',
      subLabel: '随节拍惬意晃动',
      x: 514,
      y: 204,
      w: 80,
      h: 84,
      tagX: 554,
      tagY: 188,
      walkX: 492,
      walkY: 274,
      accent: '#f472b6',
      kind: 'prop',
    },
    {
      id: 'npc_ramian',
      emoji: '◆',
      label: '蓝熊猫店长「拉面」',
      shortLabel: '拉面',
      subLabel: '聊天 / 每日请客礼',
      x: 320,
      y: 200,
      w: 48,
      h: 60,
      tagX: 356,
      tagY: 186,
      walkX: 342,
      walkY: 266,
      accent: '#38bdf8',
      kind: 'npc',
      npcId: 'npc_ramian',
    },
    {
      id: 'npc_ayan',
      emoji: '◆',
      label: '赤狐拉面主厨「阿焰」',
      shortLabel: '阿焰',
      subLabel: '聊天 / 每日问候礼',
      x: 448,
      y: 202,
      w: 48,
      h: 60,
      tagX: 472,
      tagY: 188,
      walkX: 432,
      walkY: 264,
      accent: '#fb923c',
      kind: 'npc',
      npcId: 'npc_ayan',
    },
    {
      id: 'exitDoor',
      emoji: '◆',
      label: '走出蓝熊猫拉面馆',
      shortLabel: '走出拉面馆',
      subLabel: '返回福瑞夜市',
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
  magic_shop_interior: [
    {
      id: 'magicCounter',
      emoji: '◆',
      label: '左侧魔药奇物满格货架',
      shortLabel: '逛魔法小物',
      subLabel: '8款魔法奇物选购与施放',
      x: 34,
      y: 162,
      w: 174,
      h: 98,
      tagX: 118,
      tagY: 148,
      walkX: 128,
      walkY: 282,
      accent: '#60a5fa',
      kind: 'prop',
    },
    {
      id: 'fortuneOrb',
      emoji: '◆',
      label: '右侧魔法书架 & 占卜水晶球',
      shortLabel: '水晶球占卜',
      subLabel: '翻阅魔法书 · 测今日好运',
      x: 430,
      y: 162,
      w: 174,
      h: 98,
      tagX: 518,
      tagY: 148,
      walkX: 508,
      walkY: 282,
      accent: '#c084fc',
      kind: 'prop',
    },
    {
      id: 'bardStage',
      emoji: '◆',
      label: '中央聚光灯吟游治愈舞台',
      shortLabel: '吟游治愈+10币',
      subLabel: 'RF崔铭哲聚光灯弹唱治疗',
      x: 244,
      y: 196,
      w: 56,
      h: 76,
      tagX: 266,
      tagY: 178,
      walkX: 280,
      walkY: 284,
      accent: '#34d399',
      kind: 'prop',
    },
    {
      id: 'npc_rf_cui',
      emoji: '◆',
      label: '魔导吟游狼「RF崔铭哲」',
      shortLabel: 'RF崔铭哲',
      subLabel: '舞台弹唱 / 魔法杂货铺',
      x: 304,
      y: 200,
      w: 54,
      h: 66,
      tagX: 356,
      tagY: 172,
      walkX: 348,
      walkY: 290,
      accent: '#60a5fa',
      kind: 'npc',
      npcId: 'npc_rf_cui',
    },
    {
      id: 'exitDoor',
      emoji: '◆',
      label: '走出星弦魔法铺',
      shortLabel: '走出魔法铺',
      subLabel: '返回福瑞夜市',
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
  tavern_interior: [
    {
      id: 'tavernHearth',
      emoji: '◆',
      label: '石砌暖炉壁炉',
      shortLabel: '壁炉烤手',
      subLabel: '噼啪炉火取暖',
      x: 36,
      y: 152,
      w: 96,
      h: 98,
      tagX: 84,
      tagY: 142,
      walkX: 92,
      walkY: 266,
      accent: '#fb923c',
      kind: 'prop',
    },
    {
      id: 'tavernBar',
      emoji: '◆',
      label: '风语橡木吧台',
      shortLabel: '吧台小酌',
      subLabel: '端杯品饮风薄荷麦芽酒',
      x: 154,
      y: 162,
      w: 222,
      h: 90,
      tagX: 264,
      tagY: 150,
      walkX: 224,
      walkY: 264,
      accent: '#f59e0b',
      kind: 'prop',
    },
    {
      id: 'tavernTable',
      emoji: '◆',
      label: '烛光橡木酒桌',
      shortLabel: '酒桌小坐',
      subLabel: '听风铃声歇歇脚',
      x: 356,
      y: 264,
      w: 58,
      h: 50,
      tagX: 378,
      tagY: 244,
      walkX: 344,
      walkY: 298,
      accent: '#fde047',
      kind: 'prop',
    },
    {
      id: 'tavernGacha',
      emoji: '◆',
      label: '酒馆角落 · 幸运扭蛋机',
      shortLabel: '幸运扭蛋机',
      subLabel: '16款限定手办 · 保底返币',
      x: 416,
      y: 156,
      w: 46,
      h: 88,
      tagX: 439,
      tagY: 148,
      walkX: 439,
      walkY: 256,
      accent: '#fbbf24',
      kind: 'prop',
    },
    {
      id: 'tavernBoard',
      emoji: '◆',
      label: '凌巽的冒险者委托悬赏板',
      shortLabel: '委托板 & 行踪',
      subLabel: '接取委托 · 看谁在酒馆',
      x: 496,
      y: 138,
      w: 112,
      h: 114,
      tagX: 552,
      tagY: 128,
      walkX: 506,
      walkY: 266,
      accent: '#2dd4bf',
      kind: 'prop',
    },
    {
      id: 'exitDoor',
      emoji: '◆',
      label: '走出风语酒馆',
      shortLabel: '走出酒馆',
      subLabel: '返回福瑞夜市',
      x: 274,
      y: 316,
      w: 92,
      h: 40,
      tagX: 320,
      tagY: 312,
      walkX: 320,
      walkY: 326,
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
  const safeNpcId = typeof npcId === 'string' ? npcId.trim() : '';
  const safeCoins =
    typeof coins === 'number' && Number.isFinite(coins)
      ? Math.min(100, Math.max(0, Math.floor(coins)))
      : 0;
  if (
    !safeNpcId ||
    safeNpcId === '__proto__' ||
    safeNpcId === 'constructor' ||
    safeNpcId === 'prototype' ||
    safeNpcId in Object.prototype ||
    safeCoins <= 0
  ) {
    return { granted: false, coinsEarned: 0, coinsTotal: getTownHoneyCoins() };
  }

  const today = getTodayStr();
  let activeDate = today;
  const claimed: Record<string, boolean> = Object.create(null);
  let prevRaw: string | null = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      prevRaw = window.localStorage.getItem(INTERIOR_NPC_GIFT_KEY);
      if (prevRaw) {
        const parsed = JSON.parse(prevRaw) as { date?: unknown; claimed?: unknown };
        const parsedDate = typeof parsed?.date === 'string' ? parsed.date : '';
        const isActiveDate =
          isValidCalendarDateKey(parsedDate) && parsedDate >= today;
        if (
          parsed &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          isActiveDate &&
          parsed.claimed &&
          typeof parsed.claimed === 'object' &&
          !Array.isArray(parsed.claimed)
        ) {
          activeDate = parsedDate;
          const src = parsed.claimed as Record<string, unknown>;
          for (const key of Object.keys(src)) {
            if (
              key === '__proto__' ||
              key === 'constructor' ||
              key === 'prototype' ||
              key in Object.prototype
            ) {
              continue;
            }
            if (src[key] === true) {
              claimed[key] = true;
            }
          }
        }
      }
    }
  } catch {
    // start with clean claimed map on parse error
  }

  if (claimed[safeNpcId]) {
    return { granted: false, coinsEarned: 0, coinsTotal: getTownHoneyCoins() };
  }

  claimed[safeNpcId] = true;
  let persisted = false;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        INTERIOR_NPC_GIFT_KEY,
        JSON.stringify({ date: activeDate, claimed })
      );
      persisted = true;
    }
  } catch {
    // ignore storage error
  }

  if (!persisted) {
    return { granted: false, coinsEarned: 0, coinsTotal: getTownHoneyCoins() };
  }

  const credit = tryAddTownHoneyCoins(safeCoins, { skipArcadeMultiplier: true });
  if (!credit.ok) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (prevRaw === null) {
          window.localStorage.removeItem(INTERIOR_NPC_GIFT_KEY);
        } else {
          window.localStorage.setItem(INTERIOR_NPC_GIFT_KEY, prevRaw);
        }
      }
    } catch {
      // ignore storage rollback error
    }
    return { granted: false, coinsEarned: 0, coinsTotal: credit.coins };
  }

  return { granted: true, coinsEarned: credit.appliedDelta, coinsTotal: credit.coins };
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
  try {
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
  } finally {
    ctx.restore();
  }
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
const MAX_INTERIOR_NPC_CACHE = 64;
const interiorNpcCache = new Map<string, HTMLCanvasElement>();

export function disposeBuildingInteriorCaches(): void {
  for (const canvas of interiorNpcCache.values()) {
    canvas.width = 0;
    canvas.height = 0;
  }
  interiorNpcCache.clear();
}

function setCachedInteriorNpc(key: string, canvas: HTMLCanvasElement): void {
  if (interiorNpcCache.has(key)) {
    const prev = interiorNpcCache.get(key);
    interiorNpcCache.delete(key);
    if (prev && prev !== canvas) {
      prev.width = 0;
      prev.height = 0;
    }
  } else if (interiorNpcCache.size >= MAX_INTERIOR_NPC_CACHE) {
    const oldestKey = interiorNpcCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = interiorNpcCache.get(oldestKey);
      interiorNpcCache.delete(oldestKey);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
    }
  }
  interiorNpcCache.set(key, canvas);
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full || '23140e', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function outlineCanvas(src: HTMLCanvasElement, outlineHex = '#23140e'): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  if (w <= 0 || h <= 0) return src;
  const sCtx = src.getContext('2d');
  if (!sCtx) return src;
  let sData: Uint8ClampedArray;
  try {
    sData = sCtx.getImageData(0, 0, w, h).data;
  } catch {
    return src;
  }
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  if (!oCtx) {
    out.width = 0;
    out.height = 0;
    return src;
  }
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

function buildInteriorNpcSprite(npcId: string, wave: boolean, blink: boolean): HTMLCanvasElement | null {
  const key = `${npcId}_${wave ? 'w' : 'i'}_${blink ? 'b' : 'o'}`;
  const cached = interiorNpcCache.get(key);
  if (cached) {
    interiorNpcCache.delete(key);
    interiorNpcCache.set(key, cached);
    return cached;
  }

  if (typeof document === 'undefined') return null;

  const raw = document.createElement('canvas');
  raw.width = NPC_SPRITE_W;
  raw.height = NPC_SPRITE_H;
  const c = raw.getContext('2d');
  if (!c) {
    raw.width = 0;
    raw.height = 0;
    return raw;
  }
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
    // 花牛大婶「奶糖」: Spotted Holstein cow in checkered farm apron & white lace bonnet!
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
    // 老獾技师「风伯」: Badger machinist in leather apron & brass goggles (fallback renderer)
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
    // 学委柴犬「周明」: Neat Shiba Inu in navy school blazer & round glasses!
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
    // 图书管理员垂耳兔「米粒」: Lop-eared bunny librarian in cream cardigan holding stacked textbooks (fallback renderer)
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
    // 前台礼仪白猫「林汐」: Sleek white cat in tailored navy-gold receptionist blazer & silk scarf!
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
    // 大堂安保柴犬「陈锐」: Shiba Inu security officer in sharp dark suit, earpiece & silver badge (fallback renderer)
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
    // 甜点橘猫学徒「珠珠」: Orange tabby pastry apprentice in striped baker's apron & chef beret (fallback renderer)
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
  } else if (npcId === 'npc_tiedun') {
    // 德牧安全官「铁盾」: Sturdy German Shepherd in olive-slate tactical vest & radio headset!
    // Bushy German Shepherd tail (black saddle top + warm tan underside)
    rect(c, cx - 19, 60 + bob, 7, 13, '#1e293b');
    rect(c, cx - 18, 66 + bob, 5, 8, '#d97706');
    drawShoes('#18181b', '#334155', true);
    // Broad tactical olive-slate utility vest over charcoal field shirt!
    fillPixelEllipse(c, cx, 57 + bob, 13, 15, '#334155');
    rect(c, cx - 10, 46 + bob, 20, 24, '#365314'); // olive tactical plate carrier
    rect(c, cx - 9, 47 + bob, 18, 3, '#4d7c0f');
    // Tactical chest pouches & utility straps
    rect(c, cx - 8, 57 + bob, 6, 8, '#3f6212');
    rect(c, cx + 2, 57 + bob, 6, 8, '#3f6212');
    rect(c, cx - 8, 57 + bob, 6, 2, '#65a30d');
    rect(c, cx + 2, 57 + bob, 6, 2, '#65a30d');
    // Gleaming metallic shield badge & emerald radio clip on chest!
    rect(c, cx - 7, 50 + bob, 5, 5, '#cbd5e1');
    rect(c, cx - 6, 51 + bob, 3, 3, '#34d399');
    rect(c, cx + 4, 50 + bob, 4, 5, '#1e293b'); // shoulder radio mic
    px(c, cx + 5, 51 + bob, '#22c55e'); // live green comms LED
    // Sturdy arms with tan shepherd paws
    rect(c, cx - 16, 47 + bob, 5, 16, '#1e293b');
    rect(c, cx - 16, 61 + bob, 5, 4, '#d97706');
    if (wave) {
      rect(c, cx + 11, 36 + bob, 5, 13, '#1e293b');
      rect(c, cx + 12, 32 + bob, 5, 5, '#d97706');
    } else {
      rect(c, cx + 11, 47 + bob, 5, 16, '#1e293b');
      rect(c, cx + 11, 61 + bob, 5, 4, '#d97706');
    }
    // Sturdy German Shepherd head (amber-tan fur with classic dark saddle mask & muzzle!)
    fillPixelEllipse(c, cx + 1, 30 + bob, 12, 11, '#d97706');
    fillPixelEllipse(c, cx, 26 + bob, 10, 6, '#1e293b'); // dark forehead cap
    fillPixelEllipse(c, cx + 3, 36 + bob, 8, 5, '#b45309');
    fillPixelEllipse(c, cx + 4, 35 + bob, 5, 4, '#1e293b'); // classic shepherd dark muzzle
    // Tall erect pointed German Shepherd ears (black outer, warm tan inner!)
    for (let i = 0; i < 11; i++) {
      const ew = 2 + Math.floor(i * 0.55);
      rect(c, cx - 10 + Math.floor(i * 0.15), 11 + bob + i, ew, 1, '#1e293b');
      rect(c, cx + 5 + Math.floor((10 - i) * 0.15), 11 + bob + i, ew, 1, '#1e293b');
      if (i > 3) {
        rect(c, cx - 8 + Math.floor(i * 0.2), 11 + bob + i, Math.max(1, ew - 3), 1, '#f59e0b');
        rect(c, cx + 6 + Math.floor((10 - i) * 0.15), 11 + bob + i, Math.max(1, ew - 3), 1, '#f59e0b');
      }
    }
    // Tactical radio headset band, earcup & boom mic with glowing green LED!
    rect(c, cx - 10, 22 + bob, 22, 2, '#475569');
    rect(c, cx - 11, 26 + bob, 4, 9, '#0f172a');
    rect(c, cx - 10, 27 + bob, 2, 7, '#64748b');
    px(c, cx - 10, 28 + bob, '#34d399'); // glowing headset status LED
    rect(c, cx - 9, 35 + bob, 10, 2, '#334155'); // boom mic arm
    rect(c, cx + 1, 35 + bob, 3, 2, '#0f172a'); // mic foam tip
    rect(c, cx + 5, 34 + bob, 3, 2, '#09090b'); // dark nose
    drawCuteEyes(29 + bob, '#b45309');
  } else if (npcId === 'npc_ayan') {
    // 赤狐拉面老板「阿焰」: Spirited red fox chef in white headband, dark apron & broth ladle!
    // Big fluffy red-orange fox tail with snow-white tip!
    fillPixelEllipse(c, cx - 17, 63 + bob, 8, 9, '#ea580c');
    fillPixelEllipse(c, cx - 20, 58 + bob, 5, 6, '#f8fafc');
    drawShoes('#78350f', '#1e293b');
    // Warm cream-red izakaya chef coat + deep indigo-charcoal ramen apron!
    fillPixelEllipse(c, cx, 59 + bob, 11, 14, '#7f1d1d');
    rect(c, cx - 9, 51 + bob, 18, 22, '#1e293b'); // dark ramen chef apron
    rect(c, cx - 9, 51 + bob, 18, 2, '#f97316'); // flame-orange waist sash
    rect(c, cx - 5, 58 + bob, 10, 8, '#0f172a'); // apron front pocket
    // Tiny golden flame-bowl emblem on apron
    rect(c, cx - 3, 60 + bob, 6, 3, '#facc15');
    px(c, cx, 59 + bob, '#fb923c');
    // Arms (holding gleaming wooden/brass ramen broth ladle!)
    rect(c, cx - 14, 49 + bob, 5, 13, '#991b1b');
    rect(c, cx - 14, 61 + bob, 5, 4, '#fff7ed');
    if (wave) {
      rect(c, cx + 10, 38 + bob, 5, 13, '#991b1b');
      rect(c, cx + 11, 34 + bob, 5, 5, '#fff7ed');
      // Ladle raised triumphantly while waving!
      rect(c, cx + 15, 22 + bob, 2, 16, '#d97706');
      fillPixelEllipse(c, cx + 16, 21 + bob, 4, 3, '#fbbf24');
    } else {
      rect(c, cx + 10, 49 + bob, 5, 13, '#991b1b');
      rect(c, cx + 10, 61 + bob, 5, 4, '#fff7ed');
      // Long wooden-and-brass ramen soup ladle held in paw!
      rect(c, cx + 14, 46 + bob, 2, 20, '#d97706');
      fillPixelEllipse(c, cx + 15, 45 + bob, 4, 3, '#fbbf24');
      rect(c, cx + 13, 44 + bob, 4, 1, '#fef9c3');
    }
    // Spirited crimson-orange red fox head with cream cheeks & fluffy tufts!
    fillPixelEllipse(c, cx + 1, 33 + bob, 12, 11, '#ea580c');
    fillPixelEllipse(c, cx + 1, 38 + bob, 10, 6, '#fff7ed');
    // Tall pointed red fox ears with charcoal tips & cream fluff!
    for (let i = 0; i < 10; i++) {
      const ew = 2 + Math.floor(i * 0.6);
      const earCol = i < 3 ? '#1e293b' : '#ea580c';
      rect(c, cx - 10 + Math.floor(i * 0.2), 14 + bob + i, ew, 1, earCol);
      rect(c, cx + 5 + Math.floor((9 - i) * 0.2), 14 + bob + i, ew, 1, earCol);
      if (i > 4) {
        rect(c, cx - 8 + Math.floor(i * 0.25), 14 + bob + i, Math.max(1, ew - 3), 1, '#fef3c7');
        rect(c, cx + 6 + Math.floor((9 - i) * 0.2), 14 + bob + i, Math.max(1, ew - 3), 1, '#fef3c7');
      }
    }
    // Crisp white twisted chef hachimaki headband with fluttering crimson-tipped tails!
    rect(c, cx - 11, 24 + bob, 24, 4, '#f8fafc');
    rect(c, cx - 10, 25 + bob, 22, 1, '#e2e8f0');
    rect(c, cx - 2, 24 + bob, 5, 4, '#ef4444'); // center crimson flame seal
    px(c, cx, 25 + bob, '#fde047');
    rect(c, cx - 15, 25 + bob, 5, 3, '#f8fafc'); // knotted ribbon tail
    rect(c, cx - 17, 28 + bob, 4, 3, '#e2e8f0');
    rect(c, cx + 1, 37 + bob, 3, 2, '#1e1b2e'); // fox nose
    drawCuteEyes(31 + bob, '#f59e0b');
  } else if (npcId === 'npc_ramian') {
    // 蓝熊猫店长「拉面」: Heterochromia blue panda with yellow goggles, neon-lime headphones & ramen chef apron!
    // Round blue panda puff tail
    fillPixelEllipse(c, cx - 14, 66 + bob, 5, 5, '#1d4ed8');
    drawShoes('#1e293b', '#1d4ed8');
    // Cool sky-blue streetwear hoodie + dark navy ramen shop apron!
    fillPixelEllipse(c, cx, 59 + bob, 13, 15, '#2563eb');
    rect(c, cx - 9, 51 + bob, 18, 22, '#0f172a'); // dark ramen apron
    rect(c, cx - 9, 51 + bob, 18, 2, '#38bdf8'); // cyan apron tie sash
    rect(c, cx - 5, 58 + bob, 10, 8, '#1e293b'); // apron pocket
    // Steaming mini ramen-bowl crest on apron pocket
    rect(c, cx - 3, 61 + bob, 6, 3, '#facc15');
    px(c, cx - 1, 59 + bob, '#f8fafc');
    px(c, cx + 1, 59 + bob, '#f8fafc');
    // Neon-green DJ headphones resting around collar!
    rect(c, cx - 9, 46 + bob, 18, 3, '#22c55e');
    rect(c, cx - 11, 47 + bob, 4, 6, '#4ade80');
    rect(c, cx + 7, 47 + bob, 4, 6, '#4ade80');
    px(c, cx - 10, 49 + bob, '#0f172a');
    px(c, cx + 8, 49 + bob, '#0f172a');
    // Blue panda arms (holding steaming ramen bowl or waving!)
    rect(c, cx - 15, 49 + bob, 5, 13, '#1d4ed8');
    rect(c, cx - 15, 61 + bob, 5, 4, '#3b82f6');
    if (wave) {
      rect(c, cx + 11, 38 + bob, 5, 13, '#1d4ed8');
      rect(c, cx + 12, 34 + bob, 5, 5, '#3b82f6');
    } else {
      rect(c, cx + 11, 49 + bob, 5, 13, '#1d4ed8');
      rect(c, cx + 11, 61 + bob, 5, 4, '#3b82f6');
      // Steaming porcelain ramen bowl + chopsticks in paw
      rect(c, cx + 12, 57 + bob, 10, 5, '#dc2626');
      rect(c, cx + 13, 56 + bob, 8, 2, '#fef08a');
      rect(c, cx + 15, 50 + bob, 1, 7, '#d97706');
      rect(c, cx + 18, 50 + bob, 1, 7, '#d97706');
    }
    // Fluffy white panda head with royal-blue panda ears & eye patches!
    fillPixelEllipse(c, cx + 1, 33 + bob, 13, 12, '#f8fafc');
    fillPixelEllipse(c, cx - 10, 21 + bob, 5, 5, '#1d4ed8');
    fillPixelEllipse(c, cx + 11, 21 + bob, 5, 5, '#1d4ed8');
    fillPixelEllipse(c, cx - 4, 33 + bob, 4, 4, '#2563eb');
    fillPixelEllipse(c, cx + 6, 33 + bob, 4, 4, '#2563eb');
    // Yellow street goggles resting on forehead!
    rect(c, cx - 10, 23 + bob, 22, 3, '#1e293b');
    rect(c, cx - 8, 21 + bob, 7, 5, '#facc15');
    rect(c, cx - 7, 22 + bob, 5, 3, '#38bdf8');
    rect(c, cx + 2, 21 + bob, 7, 5, '#facc15');
    rect(c, cx + 3, 22 + bob, 5, 3, '#38bdf8');
    rect(c, cx, 37 + bob, 3, 2, '#1e293b'); // panda nose
    // Signature heterochromia eyes (left crimson #ef4444, right emerald #22c55e)!
    if (blink) {
      rect(c, cx - 5, 33 + bob, 4, 1, '#1e1b2e');
      rect(c, cx + 5, 33 + bob, 4, 1, '#1e1b2e');
    } else {
      rect(c, cx - 5, 31 + bob, 4, 5, '#ffffff');
      rect(c, cx - 4, 32 + bob, 3, 4, '#ef4444');
      rect(c, cx - 3, 32 + bob, 1, 2, '#0f172a');
      px(c, cx - 4, 32 + bob, '#ffffff');

      rect(c, cx + 5, 31 + bob, 4, 5, '#ffffff');
      rect(c, cx + 6, 32 + bob, 3, 4, '#22c55e');
      rect(c, cx + 7, 32 + bob, 1, 2, '#0f172a');
      px(c, cx + 6, 32 + bob, '#ffffff');
    }
  } else if (npcId === 'npc_rf_cui') {
    // 魔导吟游狼「RF崔铭哲」: Blue-white wolf arcane mage in starlight indigo robe & crystal staff!
    // Fluffy sapphire-and-snow wolf tail
    fillPixelEllipse(c, cx - 17, 63 + bob, 8, 9, '#2563eb');
    fillPixelEllipse(c, cx - 20, 58 + bob, 5, 6, '#f8fafc');
    drawShoes('#1e1b4b', '#1e3a8a', true);
    // Flowing midnight-indigo starlight mage robe + gold astral trim!
    fillPixelEllipse(c, cx, 59 + bob, 13, 16, '#1e1b4b');
    rect(c, cx - 11, 50 + bob, 22, 24, '#1e3a8a');
    rect(c, cx - 4, 49 + bob, 8, 25, '#312e81'); // center astral tabard
    rect(c, cx - 11, 72 + bob, 22, 2, '#facc15'); // golden starlight hem trim
    rect(c, cx - 9, 57 + bob, 18, 2, '#38bdf8'); // sapphire arcane waist sash
    // Twinkling golden star runes stitched on robe
    px(c, cx - 7, 63 + bob, '#fde047');
    px(c, cx + 7, 66 + bob, '#fde047');
    px(c, cx, 53 + bob, '#67e8f9');
    // Astral shoulder mantle
    rect(c, cx - 13, 47 + bob, 26, 5, '#1e1b4b');
    rect(c, cx - 12, 51 + bob, 24, 1, '#facc15');
    // Arms (holding glowing starlight arcane staff!)
    rect(c, cx - 15, 49 + bob, 5, 14, '#1e3a8a');
    rect(c, cx - 15, 62 + bob, 5, 4, '#f8fafc');
    if (wave) {
      rect(c, cx + 11, 38 + bob, 5, 13, '#1e3a8a');
      rect(c, cx + 12, 34 + bob, 5, 5, '#f8fafc');
    } else {
      rect(c, cx + 11, 49 + bob, 5, 14, '#1e3a8a');
      rect(c, cx + 11, 62 + bob, 5, 4, '#f8fafc');
      // Tall carved astral staff topped with glowing cyan-gold star crystal!
      rect(c, cx + 16, 26 + bob, 2, 46, '#92400e');
      rect(c, cx + 14, 22 + bob, 6, 6, '#facc15');
      rect(c, cx + 15, 23 + bob, 4, 4, '#38bdf8');
      px(c, cx + 16, 24 + bob, '#ffffff');
    }
    // Blue-and-white wolf head with sleek snow-white cheeks & muzzle!
    fillPixelEllipse(c, cx + 1, 32 + bob, 12, 11, '#2563eb');
    fillPixelEllipse(c, cx + 1, 37 + bob, 10, 6, '#f8fafc');
    // Tall pointed sapphire-blue wolf ears with crisp white inner tufts
    for (let i = 0; i < 10; i++) {
      const ew = 2 + Math.floor(i * 0.6);
      rect(c, cx - 10 + Math.floor(i * 0.2), 14 + bob + i, ew, 1, '#1d4ed8');
      rect(c, cx + 5 + Math.floor((9 - i) * 0.2), 14 + bob + i, ew, 1, '#1d4ed8');
      if (i > 4) {
        rect(c, cx - 8 + Math.floor(i * 0.25), 14 + bob + i, Math.max(1, ew - 3), 1, '#f8fafc');
        rect(c, cx + 6 + Math.floor((9 - i) * 0.2), 14 + bob + i, Math.max(1, ew - 3), 1, '#f8fafc');
      }
    }
    // Pointed starlight wizard hat brim & gold star band!
    rect(c, cx - 12, 22 + bob, 26, 3, '#1e1b4b');
    rect(c, cx - 8, 17 + bob, 18, 5, '#312e81');
    rect(c, cx - 8, 21 + bob, 18, 1, '#facc15');
    px(c, cx + 1, 19 + bob, '#fde047');
    rect(c, cx + 1, 37 + bob, 3, 2, '#0f172a'); // wolf nose
    drawCuteEyes(31 + bob, '#38bdf8');
  } else {
    // 老海鸥船长「白帆」: Weathered white-and-slate seagull captain in navy peacoat, cap & lantern!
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
  if (finalSprite !== raw) {
    raw.width = 0;
    raw.height = 0;
  }
  setCachedInteriorNpc(key, finalSprite);
  return finalSprite;
}

function drawInteriorNpc(
  ctx: CanvasRenderingContext2D,
  npc: InteriorNpcDef,
  timeMs: number,
  hovered: boolean,
  suppressNameplate = false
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

  const nb3InteriorKey =
    npc.id === 'npc_baifan'
      ? 'mystery_seagull_captain'
      : npc.id === 'npc_ramian'
        ? 'town_ramian_bluepanda'
        : npc.id === 'npc_rf_cui'
          ? 'town_rf_cuimingzhe'
          : `interior_${npc.id}`;
  if (!drawNb3Sprite(ctx, nb3InteriorKey, npc.x, npc.y + 1, {
    facing: npc.facing,
    timeMs,
    drawShadow: false,
  })) {
    const sprite = buildInteriorNpcSprite(npc.id, waveCycle, blinkCycle);
    if (sprite && sprite.width > 0 && sprite.height > 0) {
      const drawW = 36;
      const drawH = 48;
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        if (npc.facing === 'left') {
          ctx.translate(Math.round(npc.x + drawW / 2), Math.round(npc.y - drawH + 3 + breathY));
          ctx.scale(-1, 1);
          ctx.drawImage(sprite, 0, 0, drawW, drawH);
        } else {
          ctx.drawImage(sprite, Math.round(npc.x - drawW / 2), Math.round(npc.y - drawH + 3 + breathY), drawW, drawH);
        }
      } finally {
        ctx.restore();
      }
    }
  }

  if (suppressNameplate) return;

  // Compact floating pixel nameplate right below feet
  const label = npc.shortName;
  ctx.save();
  try {
  ctx.globalAlpha = hovered ? 0.96 : 0.78;
  ctx.font = hovered
    ? 'bold 6.2px "Microsoft YaHei", "PingFang SC", sans-serif'
    : 'bold 5.5px "Microsoft YaHei", "PingFang SC", sans-serif';
  const tw = measureInteriorLabelWidth(ctx, label);
  const pw = tw + 6;
  const ph = 8.5;
  const px0 = Math.round(npc.x - pw / 2);
  const py0 = Math.round(npc.y + 3);
  ctx.fillStyle = 'rgba(15, 14, 28, 0.76)';
  ctx.fillRect(px0, py0, pw, ph);
  const borderCol = hovered ? '#fde047' : npc.accent;
  ctx.fillStyle = borderCol;
  ctx.fillRect(px0, py0, pw, 0.8);
  ctx.fillRect(px0, py0 + ph - 0.8, pw, 0.8);
  ctx.fillRect(px0, py0, 0.8, ph);
  ctx.fillRect(px0 + pw - 0.8, py0, 0.8, ph);
  ctx.fillStyle = '#fef9c3';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px0 + 3, py0 + ph / 2 + 0.4);
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 5. Scene-Specific Koi-Density Architecture & Animated Scenery Renderers
// ============================================================================

function drawProceduralBarnCow(
  ctx: CanvasRenderingContext2D,
  cowX: number,
  cowY: number,
  tSec: number
): void {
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
}

function drawProceduralBarnSheep(
  ctx: CanvasRenderingContext2D,
  sheepX: number,
  sheepY: number,
  tSec: number,
  shadowBaseY = sheepY
): void {
  const earTwitch = Math.sin(tSec * 2.1) > 0.85 ? -2 : 0;
  const sheepTail = Math.sin(tSec * 5.2) * 2;
  // Grounded pixel contact shadow on the straw + two crisp dark-slate legs beneath wool body
  fillPixelEllipse(ctx, sheepX, shadowBaseY + 3, 15, 4, 'rgba(42, 18, 6, 0.40)');
  const legBottomY = Math.max(sheepY + 5, shadowBaseY + 3);
  const legH = Math.max(5, Math.round(legBottomY - (sheepY - 1)));
  rect(ctx, sheepX - 8, sheepY - 1, 3, legH, '#334155');
  rect(ctx, sheepX + 5, sheepY - 1, 3, legH, '#334155');
  rect(ctx, sheepX - 8, sheepY - 1 + legH - 1, 3, 1, '#1e293b');
  rect(ctx, sheepX + 5, sheepY - 1 + legH - 1, 3, 1, '#1e293b');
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
}

function drawProceduralBarnHen(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number
): void {
  fillPixelEllipse(ctx, hx, hy, 10, 7, '#b45309');
  fillPixelEllipse(ctx, hx + 7, hy - 5, 5, 5, '#d97706');
  rect(ctx, hx + 6, hy - 12, 4, 3, '#ef4444'); // red comb!
  rect(ctx, hx + 11, hy - 6, 4, 2, '#facc15'); // beak
  px(ctx, hx + 8, hy - 6, '#0f172a');
}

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
  // Architectural depth: ceiling eaves drop shadow, wall-to-floor crevice AO & corner vignette
  rect(ctx, 0, 48, INTERIOR_W, 4, 'rgba(18, 8, 4, 0.34)');
  rect(ctx, 0, 52, INTERIOR_W, 3, 'rgba(18, 8, 4, 0.16)');
  rect(ctx, 0, 0, 14, 220, 'rgba(18, 8, 4, 0.28)');
  rect(ctx, 14, 0, 10, 220, 'rgba(18, 8, 4, 0.12)');
  rect(ctx, INTERIOR_W - 14, 0, 14, 220, 'rgba(18, 8, 4, 0.28)');
  rect(ctx, INTERIOR_W - 24, 0, 10, 220, 'rgba(18, 8, 4, 0.12)');
  rect(ctx, 0, 215, INTERIOR_W, 5, 'rgba(18, 8, 4, 0.26)');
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
  drawProceduralBarnCow(ctx, cowX, cowY, tSec);

  // --- Animated Fluffy Bouncing Wool Sheep (right stall) ---
  const sheepX = 304;
  const sheepBounce = Math.abs(Math.sin(tSec * 2.8)) * 3.5;
  const sheepY = 186 - sheepBounce;
  drawProceduralBarnSheep(ctx, sheepX, sheepY, tSec);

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
  drawProceduralBarnHen(ctx, hx, hy);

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
  try {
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
    try {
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
    } finally {
      ctx.restore();
    }
  } finally {
    ctx.restore();
  }
  // Window mullions
  rect(ctx, wx + 42, wy, 4, wh, '#451a03');
  rect(ctx, wx, wy + 56, ww, 4, '#451a03');
  if (hoveredId === 'lookoutWindow') {
    drawSoftGlow(ctx, wx + ww / 2, wy + wh / 2, 52, 64, '56,189,248', 0.22, 2);
  }

  // 3. HUGE Continuously Rotating Wooden Bevel Cogwheels + Vertical Oak Driveshaft!
  const drawWoodenCog = (gx: number, gy: number, r: number, teeth: number, rot: number, col: string) => {
    ctx.save();
    try {
      ctx.translate(Math.round(gx), Math.round(gy));
      ctx.rotate(rot);
      // Outer teeth
      for (let i = 0; i < teeth; i++) {
        ctx.save();
        try {
          ctx.rotate((Math.PI * 2 * i) / teeth);
          framedRect(ctx, -4, -r - 7, 8, 9, shadeHex(col, 0.14), '#271409');
        } finally {
          ctx.restore();
        }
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
        try {
          ctx.rotate((Math.PI * s) / 2);
          rect(ctx, -4, -r + 3, 8, (r - 3) * 2, shadeHex(col, 0.1));
        } finally {
          ctx.restore();
        }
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
    } finally {
      ctx.restore();
    }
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
  // Crisp 1px pixel blueprint box & gear sketch (zero strokeRect)
  rect(ctx, 542, 246, 12, 1, '#bae6fd');
  rect(ctx, 542, 257, 12, 1, '#bae6fd');
  rect(ctx, 542, 246, 1, 12, '#bae6fd');
  rect(ctx, 553, 246, 1, 12, '#bae6fd');
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 1;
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
  // Neat upper wooden ceiling cornice trim + subtle cornice drop shadow & corner AO
  rect(ctx, 0, 0, INTERIOR_W, 7, '#78350f');
  rect(ctx, 0, 7, INTERIOR_W, 2, '#b45309');
  rect(ctx, 0, 9, INTERIOR_W, 4, 'rgba(42, 24, 12, 0.24)');
  rect(ctx, 0, 13, INTERIOR_W, 3, 'rgba(42, 24, 12, 0.10)');
  rect(ctx, 0, 9, 10, 211, 'rgba(42, 24, 12, 0.18)');
  rect(ctx, 10, 9, 8, 211, 'rgba(42, 24, 12, 0.08)');
  rect(ctx, INTERIOR_W - 10, 9, 10, 211, 'rgba(42, 24, 12, 0.18)');
  rect(ctx, INTERIOR_W - 18, 9, 8, 211, 'rgba(42, 24, 12, 0.08)');
  rect(ctx, 0, 152, INTERIOR_W, 68, '#b45309');
  for (let x = 0; x < INTERIOR_W; x += 20) {
    rect(ctx, x, 154, 19, 64, x % 40 === 0 ? '#a16207' : '#92400e');
  }
  rect(ctx, 0, 150, INTERIOR_W, 4, '#78350f');
  rect(ctx, 0, 154, INTERIOR_W, 3, 'rgba(38, 18, 6, 0.22)');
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
  try {
  ctx.fillStyle = '#7c2d12';
  ctx.font = 'bold 7px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('学园校训', 246, 54);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 7.5px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText('勤思 · 致远', 246, 64);
  } finally {
    ctx.restore();
  }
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
  try {
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 6.5px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('课程表', 511, 49.5);
  } finally {
    ctx.restore();
  }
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
  try {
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
  drawSchoolChalkFox(ctx, 368, 144, chalkFoxDrawn);
  } finally {
    ctx.restore();
  }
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
  try {
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${goingUp ? '▲' : '▼'}${floors[floorIdx]}`, 94, 113);
  } finally {
    ctx.restore();
  }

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
  try {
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
  } finally {
    ctx.restore();
  }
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
  // 1. Warm sun-bleached driftwood plank walls + ceiling timber cornice drop shadow & corner AO
  rect(ctx, 0, 0, INTERIOR_W, 222, '#7c5534');
  for (let y = 0; y < 222; y += 14) {
    rect(ctx, 0, y, INTERIOR_W, 13, y % 28 === 0 ? '#8a603c' : '#7a5333');
    rect(ctx, 0, y + 13, INTERIOR_W, 1, '#4c321d');
  }
  // Ceiling timber cornice beam + soft eaves drop shadow & left/right corner AO
  rect(ctx, 0, 0, INTERIOR_W, 8, '#4c321d');
  rect(ctx, 0, 6, INTERIOR_W, 2, '#9a6d45');
  rect(ctx, 0, 8, INTERIOR_W, 4, 'rgba(24, 14, 8, 0.30)');
  rect(ctx, 0, 12, INTERIOR_W, 3, 'rgba(24, 14, 8, 0.14)');
  rect(ctx, 0, 8, 12, 214, 'rgba(24, 14, 8, 0.24)');
  rect(ctx, 12, 8, 8, 214, 'rgba(24, 14, 8, 0.10)');
  rect(ctx, INTERIOR_W - 12, 8, 12, 214, 'rgba(24, 14, 8, 0.24)');
  rect(ctx, INTERIOR_W - 20, 8, 8, 214, 'rgba(24, 14, 8, 0.10)');
  rect(ctx, 0, 217, INTERIOR_W, 5, 'rgba(24, 14, 8, 0.24)');

  // 2. Wide Panoramic Arched Sea Window with Rolling Turquoise Waves & Gliding Gulls!
  const wx = 86;
  const wy = 32;
  const ww = 330;
  const wh = 128;
  framedRect(ctx, wx - 6, wy - 6, ww + 12, wh + 12, '#fef3c7', '#451a03');
  ctx.save();
  try {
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
  } finally {
    ctx.restore();
  }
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

  // 3. Handcrafted Wooden & Wrought-Iron Spiral Staircase Wrapping Around a Solid Central Newel Column!
  {
    const colX = 82;
    const stairTopY = 34;
    const stairBotY = 224;

    // Wall-mounted iron gallery landing ring at the top of the spiral stair
    framedRect(ctx, 38, 34, 92, 8, '#475569', '#0f172a');
    rect(ctx, 40, 36, 88, 2, '#94a3b8');

    // Back-half spiral oak steps tucked behind the central column (creating true 3D wrap!)
    const backSteps = [
      { y: 50, x: 40, w: 42 },
      { y: 122, x: 40, w: 42 },
      { y: 194, x: 40, w: 42 },
    ];
    for (const bs of backSteps) {
      rect(ctx, bs.x, bs.y + 9, bs.w, 4, 'rgba(8, 12, 22, 0.38)');
      framedRect(ctx, bs.x, bs.y, bs.w, 9, '#5c2b0e', '#1c0d06');
      rect(ctx, bs.x + 1, bs.y + 1, bs.w - 2, 2, '#92400e');
    }

    // Solid Central Vertical Stone-and-Wrought-Iron Newel Column (y=34..224)
    rect(ctx, colX + 10, stairTopY, 5, stairBotY - stairTopY, 'rgba(8, 12, 22, 0.36)'); // column cast shadow
    framedRect(ctx, colX - 7, stairTopY, 15, stairBotY - stairTopY, '#334155', '#0f172a');
    rect(ctx, colX - 5, stairTopY, 3, stairBotY - stairTopY, '#64748b'); // metallic highlight flute
    rect(ctx, colX - 4, stairTopY, 1, stairBotY - stairTopY, '#cbd5e1'); // specular rim
    rect(ctx, colX + 3, stairTopY, 3, stairBotY - stairTopY, '#1e293b'); // dark shadow side
    // Forged iron collar rings clamping the column at each turn
    for (let cy = 48; cy < 218; cy += 24) {
      framedRect(ctx, colX - 9, cy, 19, 4, '#475569', '#0f172a');
      rect(ctx, colX - 7, cy + 1, 7, 1, '#cbd5e1');
    }
    // Stone & iron plinth base anchoring column to watchroom floor
    framedRect(ctx, colX - 11, stairBotY - 8, 23, 8, '#475569', '#0f172a');
    rect(ctx, colX - 9, stairBotY - 7, 19, 2, '#94a3b8');

    // Curved Front Oak Spiral Steps (sunlit honey-oak treads, dark recessed risers & wall cast shadows!)
    interface StairStepNode {
      x: number;
      y: number;
      w: number;
      railX: number;
      railY: number;
    }
    const frontNodes: StairStepNode[] = [];
    const totalSteps = 10;
    for (let i = 0; i < totalSteps; i++) {
      const sy = 56 + i * 16;
      const phase = i * 0.62;
      const swing = Math.sin(phase); // -1 (left) -> +1 (right) wrapping smoothly around column
      const stepW = Math.round(42 + Math.abs(swing) * 14);
      const sx =
        swing >= 0
          ? Math.round(colX - 4 + swing * 4)
          : Math.round(colX + 4 - stepW + swing * 4);
      const railX = swing >= 0 ? sx + stepW - 3 : sx + 3;
      const railY = sy - 16;
      frontNodes.push({ x: sx, y: sy, w: stepW, railX, railY });

      // Deep cast shadow directly beneath each cantilevered oak tread
      rect(ctx, sx + 2, sy + 10, stepW - 2, 5, 'rgba(8, 12, 22, 0.44)');
      // Wrought-iron diagonal underside support bracket tying step to column
      rect(ctx, Math.min(colX, sx + Math.floor(stepW / 2)), sy + 9, Math.abs(sx + Math.floor(stepW / 2) - colX) + 4, 2, '#1e293b');
      // Dark-outlined oak tread + sunlit top surface + dark recessed riser face
      framedRect(ctx, sx, sy, stepW, 10, '#451a03', '#1a0c04'); // dark riser & outline
      rect(ctx, sx + 1, sy + 1, stepW - 2, 4, '#b45309'); // warm oak top tread
      rect(ctx, sx + 1, sy + 1, stepW - 2, 2, '#d97706'); // sunlit upper bevel
      rect(ctx, sx + 2, sy + 1, Math.max(4, stepW - 8), 1, '#f59e0b'); // crisp tread catchlight
      rect(ctx, sx + 1, sy + 5, stepW - 2, 4, '#5c280e'); // recessed shadowed riser
      // Subtle oak plank grain & iron bolt dots
      rect(ctx, sx + Math.floor(stepW * 0.45), sy + 2, 1, 2, '#78350f');
      px(ctx, sx + 3, sy + 7, '#94a3b8');
      px(ctx, sx + stepW - 4, sy + 7, '#94a3b8');
    }

    // Wrought-Iron Vertical Balusters + Brass Finial Collars rising from every step
    for (let i = 0; i < frontNodes.length; i++) {
      const n = frontNodes[i]!;
      // Baluster outer post + mid-step secondary spindle
      rect(ctx, n.railX - 1, n.railY, 3, 18, '#0f172a');
      rect(ctx, n.railX, n.railY + 1, 1, 16, '#64748b');
      rect(ctx, n.railX - 1, n.railY + 1, 3, 2, '#eab308'); // brass collar
      const midBalX = Math.round((n.railX + colX) / 2);
      rect(ctx, midBalX, n.railY + 6, 2, 11, '#1e293b');
      px(ctx, midBalX, n.railY + 7, '#64748b');
    }

    // Continuous Curving Brass-and-Oak Handrail linking all balusters smoothly up the spiral!
    for (let i = 0; i < frontNodes.length - 1; i++) {
      const a = frontNodes[i]!;
      const b = frontNodes[i + 1]!;
      const segs = 12;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const rx = Math.round(a.railX + (b.railX - a.railX) * u);
        const ry = Math.round(a.railY + (b.railY - a.railY) * u);
        rect(ctx, rx - 2, ry - 1, 5, 5, '#1a0c04'); // dark crisp rail outline
        rect(ctx, rx - 1, ry, 3, 3, '#b45309'); // warm turned oak rail
        rect(ctx, rx - 1, ry, 2, 1, '#fde047'); // gleaming brass-oak top highlight
      }
    }
    // Polished brass newel ball finial at bottom handrail start
    const botNode = frontNodes[frontNodes.length - 1]!;
    fillPixelEllipse(ctx, botNode.railX, botNode.railY, 4, 4, '#78350f');
    fillPixelEllipse(ctx, botNode.railX, botNode.railY, 3, 3, '#f59e0b');
    px(ctx, botNode.railX - 1, botNode.railY - 1, '#fef9c3');
  }

  // 4. Deep Circular Brass Porthole & Brass Telescope Looking Out at Ocean!
  const px0 = 208;
  const py0 = 122;
  fillPixelEllipse(ctx, px0, py0, 34, 34, '#b45309');
  fillPixelEllipse(ctx, px0, py0, 28, 28, '#0f172a');
  ctx.save();
  try {
    ctx.beginPath();
    ctx.arc(px0, py0, 26, 0, Math.PI * 2);
    ctx.clip();
    drawSkyWindowBackdrop(ctx, px0 - 28, py0 - 28, 56, 34, skyMode, tSec);
    rect(ctx, px0 - 28, py0 + 6, 56, 24, skyMode === 'night' ? '#0f172a' : '#0284c7');
    // Sparkling horizon shimmer
    const shimmer = Math.sin(tSec * 3) * 4;
    rect(ctx, px0 - 12 + shimmer, py0 + 12, 18, 2, '#fef08a');
  } finally {
    ctx.restore();
  }
  // Brass rivets around porthole
  for (let r = 0; r < 8; r++) {
    const a = (Math.PI * 2 * r) / 8;
    rect(ctx, px0 + Math.cos(a) * 30 - 1, py0 + Math.sin(a) * 30 - 1, 3, 3, '#fde047');
  }
  // Standing Tapered Multi-Tube Brass Refractor Telescope with Finder Scope & Splayed Wooden Tripod Legs!
  {
    // Floor cast shadow under tripod
    fillPixelEllipse(ctx, 210, 224, 20, 5, 'rgba(10, 12, 20, 0.36)');
    // Splayed turned mahogany tripod legs (left, center-back, right) with brass ferrules & center spreader
    const drawTripodLeg = (x0: number, y0: number, x1: number, y1: number, col: string, hi: string) => {
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const lx = Math.round(x0 + (x1 - x0) * u);
        const ly = Math.round(y0 + (y1 - y0) * u);
        rect(ctx, lx - 2, ly, 4, 3, '#1e0e06');
        rect(ctx, lx - 1, ly, 2, 2, col);
        px(ctx, lx - 1, ly, hi);
      }
      // Brass foot cap tip
      rect(ctx, x1 - 1, y1 - 1, 3, 3, '#eab308');
    };
    drawTripodLeg(210, 184, 210, 220, '#5c2c10', '#78350f'); // rear stabilizing leg
    drawTripodLeg(209, 184, 193, 224, '#78350f', '#b45309'); // left front leg
    drawTripodLeg(211, 184, 227, 224, '#6b3410', '#a16207'); // right front leg
    // Brass tripod center spreader & yoke cradle
    rect(ctx, 198, 206, 24, 2, '#92400e');
    rect(ctx, 207, 205, 6, 4, '#eab308');
    framedRect(ctx, 205, 178, 10, 8, '#b45309', '#271409');
    rect(ctx, 207, 179, 6, 3, '#fde047');

    // Tapered Multi-Tube Brass Refractor Barrel angled smoothly up-right toward the porthole (188,186 -> 230,164)
    const barrelSegs = 22;
    for (let i = 0; i <= barrelSegs; i++) {
      const u = i / barrelSegs; // 0 = eyepiece drawtube (left-low), 1 = objective dew shield (right-high)
      const bx = Math.round(188 + u * 42);
      const by = Math.round(186 - u * 22);
      const thick = u < 0.24 ? 3 : u < 0.78 ? 5 : 7; // 3-stage stepped brass taper!
      const half = Math.floor(thick / 2);
      rect(ctx, bx - 1, by - half - 1, 4, thick + 2, '#241206'); // crisp dark outline
      rect(ctx, bx, by - half, 3, thick, u < 0.24 ? '#b45309' : '#d97706');
      rect(ctx, bx, by - half, 3, Math.max(1, half), '#f59e0b');
      px(ctx, bx, by - half, '#fef08a'); // gleaming top specular ridge
      // Decorative brass flange rings at tube stage junctions
      if (i === 5 || i === 17) {
        rect(ctx, bx - 1, by - half - 2, 3, thick + 4, '#451a03');
        rect(ctx, bx, by - half - 1, 2, thick + 2, '#fde047');
      }
    }
    // Dark rubber eyepiece cup (lower-left) & blue-tinted objective glass lens glint (upper-right)
    framedRect(ctx, 184, 184, 5, 5, '#1e293b', '#090d16');
    rect(ctx, 229, 161, 4, 7, '#0f172a');
    rect(ctx, 230, 162, 2, 5, '#38bdf8');
    px(ctx, 230, 163, '#ffffff');

    // Miniature Parallel Brass Finder Scope mounted on twin brackets above main tube!
    rect(ctx, 203, 171, 2, 5, '#78350f');
    rect(ctx, 217, 164, 2, 5, '#78350f');
    for (let f = 0; f <= 10; f++) {
      const u = f / 10;
      const fx = Math.round(199 + u * 22);
      const fy = Math.round(172 - u * 11);
      rect(ctx, fx - 1, fy - 1, 3, 4, '#241206');
      rect(ctx, fx, fy, 2, 2, '#eab308');
      px(ctx, fx, fy, '#fef9c3');
    }
  }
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
  // Enriched with coastal landmass contours, dotted sea route & pixel compass rose!
  framedRect(ctx, 336, 82, 76, 54, '#78350f', '#0f172a');
  rect(ctx, 339, 85, 70, 48, '#b45309'); // inner gilded frame fillet
  rect(ctx, 340, 86, 68, 46, '#fef3c7');
  rect(ctx, 342, 88, 64, 42, '#f5e4b8');
  // Faint parchment latitude/longitude graticule lines
  rect(ctx, 342, 108, 64, 1, 'rgba(146, 64, 14, 0.16)');
  rect(ctx, 374, 88, 1, 42, 'rgba(146, 64, 14, 0.16)');
  // Coastal landmass contours (upper-left mainland peninsula & right cove isle) with sepia coast outline
  rect(ctx, 342, 88, 22, 12, '#856038');
  rect(ctx, 342, 88, 20, 10, '#c8b282');
  rect(ctx, 342, 98, 13, 6, '#856038');
  rect(ctx, 342, 98, 11, 5, '#c8b282');
  rect(ctx, 345, 91, 9, 4, '#a69666'); // inland ridge contour
  // Eastern rocky lighthouse headland island
  rect(ctx, 386, 93, 18, 14, '#856038');
  rect(ctx, 387, 94, 16, 12, '#c8b282');
  rect(ctx, 391, 106, 12, 6, '#856038');
  rect(ctx, 392, 106, 10, 5, '#c8b282');
  // Subtle sea-depth wave contour ticks
  rect(ctx, 366, 94, 8, 1, '#0284c7');
  rect(ctx, 372, 122, 12, 1, '#0284c7');
  // Dotted nautical sea route curving from western port to eastern lighthouse beacon!
  const routePts: [number, number][] = [
    [354, 104],
    [359, 107],
    [364, 111],
    [369, 112],
    [374, 109],
    [379, 105],
    [384, 101],
    [389, 99],
  ];
  for (const [rx, ry] of routePts) {
    rect(ctx, rx, ry, 2, 2, '#0369a1');
  }
  // Red lighthouse star-beacon mark at route destination
  rect(ctx, 392, 97, 4, 4, '#dc2626');
  px(ctx, 393, 98, '#fef08a');
  // Miniature pixel compass rose in lower-left chart corner (cx=352, cy=120)
  rect(ctx, 348, 119, 9, 3, '#78350f');
  rect(ctx, 351, 116, 3, 9, '#78350f');
  rect(ctx, 352, 115, 1, 11, '#b45309'); // N-S pointer
  rect(ctx, 347, 120, 11, 1, '#b45309'); // E-W pointer
  px(ctx, 352, 115, '#dc2626'); // North red tip!
  px(ctx, 352, 120, '#fef08a'); // brass center pin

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

  // 7. Sculpted Tufted Burgundy-Leather Winged Captain's Armchair & Glowing Storm Lantern on Lower-Left!
  {
    const cx = 96;
    // Soft grounded floor cast shadow under winged armchair & side table
    fillPixelEllipse(ctx, cx, 299, 31, 6, 'rgba(10, 8, 14, 0.42)');
    // Carved dark mahogany cabriole feet
    framedRect(ctx, cx - 23, 290, 6, 9, '#5c280e', '#1c0a04');
    rect(ctx, cx - 22, 291, 2, 7, '#92400e');
    framedRect(ctx, cx + 17, 290, 6, 9, '#5c280e', '#1c0a04');
    rect(ctx, cx + 18, 291, 2, 7, '#92400e');
    // Tall curved winged burgundy-leather backrest with flared upper wing cheeks
    framedRect(ctx, cx - 22, 240, 44, 34, '#6b121c', '#24060a');
    rect(ctx, cx - 20, 238, 40, 4, '#24060a'); // arched crown outline
    rect(ctx, cx - 18, 239, 36, 4, '#881337'); // arched crown leather top
    rect(ctx, cx - 16, 240, 32, 2, '#be123c'); // warm top highlight
    // Left & right flared wingback side cheeks
    framedRect(ctx, cx - 26, 244, 8, 26, '#7f1d1d', '#24060a');
    rect(ctx, cx - 24, 246, 3, 22, '#b91c1c');
    framedRect(ctx, cx + 18, 244, 8, 26, '#7f1d1d', '#24060a');
    rect(ctx, cx + 21, 246, 3, 22, '#520d15');
    // Inner tufted burgundy leather backrest panel + diamond button dimples!
    rect(ctx, cx - 17, 243, 34, 26, '#991b1b');
    rect(ctx, cx - 15, 244, 30, 3, '#dc2626');
    const tuftButtons: [number, number][] = [
      [cx - 9, 250],
      [cx, 250],
      [cx + 9, 250],
      [cx - 5, 258],
      [cx + 5, 258],
    ];
    for (const [tx0, ty0] of tuftButtons) {
      rect(ctx, tx0 - 1, ty0 - 1, 3, 3, '#520d15'); // recessed diamond crease
      px(ctx, tx0, ty0, '#3b0712'); // leather button
      px(ctx, tx0 - 1, ty0 - 1, '#dc2626'); // puff highlight
    }
    // Plump beveled burgundy leather seat cushion + mahogany lower apron rail
    framedRect(ctx, cx - 24, 284, 48, 8, '#5c280e', '#1c0a04');
    rect(ctx, cx - 22, 286, 44, 2, '#92400e');
    framedRect(ctx, cx - 21, 268, 42, 17, '#991b1b', '#24060a');
    rect(ctx, cx - 19, 270, 38, 12, '#b91c1c');
    rect(ctx, cx - 18, 270, 36, 3, '#ef4444'); // warm leather cushion highlight
    rect(ctx, cx - 19, 280, 38, 2, '#6b121c'); // front piping welt shadow
    // Rolled padded armrests curving down left & right with gleaming brass nailhead studs!
    framedRect(ctx, cx - 28, 264, 10, 23, '#7f1d1d', '#24060a');
    rect(ctx, cx - 26, 265, 6, 4, '#dc2626'); // rolled arm top highlight
    rect(ctx, cx - 26, 269, 6, 15, '#991b1b');
    framedRect(ctx, cx + 18, 264, 10, 23, '#7f1d1d', '#24060a');
    rect(ctx, cx + 20, 265, 6, 4, '#dc2626');
    rect(ctx, cx + 20, 269, 6, 15, '#881337');
    // Brass nailhead trim studs along front rolled arm facings & lower apron!
    for (let s = 0; s < 4; s++) {
      px(ctx, cx - 26 + s * 2, 267 + (s % 2), '#fde047');
      px(ctx, cx + 20 + s * 2, 267 + (s % 2), '#fde047');
    }
    for (let sx = cx - 20; sx <= cx + 20; sx += 5) {
      px(ctx, sx, 286, '#fbbf24');
    }
  }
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

function drawFortressInteriorScene(
  ctx: CanvasRenderingContext2D,
  tSec: number,
  skyMode: SkyMode,
  hoveredId: string | null
): void {
  // 1. Reinforced Timber-and-Steel Survival Safe-House Back Wall & Overhead Ducting!
  rect(ctx, 0, 0, INTERIOR_W, 222, '#272c2a');
  // Reinforced dark-olive timber plank paneling between steel structural ribs
  for (let x = 0; x < INTERIOR_W; x += 20) {
    rect(ctx, x, 24, 19, 198, x % 40 === 0 ? '#3f352a' : '#372e24');
    rect(ctx, x + 19, 24, 1, 198, '#201b16');
  }
  // Heavy riveted steel structural I-beam columns
  for (const bx of [8, 118, 206, 382, 476, 610]) {
    framedRect(ctx, bx, 0, 14, 222, '#334155', '#0f172a');
    rect(ctx, bx + 3, 0, 2, 222, '#475569');
    for (let ry = 14; ry < 214; ry += 22) {
      px(ctx, bx + 3, ry, '#94a3b8');
      px(ctx, bx + 10, ry, '#94a3b8');
    }
  }
  // Overhead steel ceiling truss & insulated survival ventilation pipe with brass valves!
  framedRect(ctx, 0, 0, INTERIOR_W, 24, '#1e293b', '#090d16');
  rect(ctx, 0, 20, INTERIOR_W, 3, '#475569');
  // Diagonal steel ceiling braces
  for (let tx = 16; tx < INTERIOR_W - 24; tx += 48) {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx, 4);
    ctx.lineTo(tx + 24, 20);
    ctx.lineTo(tx + 48, 4);
    ctx.stroke();
  }
  // Overhead insulated olive-steel conduit pipe & brass pressure wheel valve
  framedRect(ctx, 18, 32, INTERIOR_W - 36, 9, '#475569', '#0f172a');
  rect(ctx, 20, 34, INTERIOR_W - 40, 2, '#64748b');
  fillPixelEllipse(ctx, 162, 36, 7, 7, '#b91c1c');
  fillPixelEllipse(ctx, 162, 36, 4, 4, '#475569');
  px(ctx, 162, 36, '#fde047');

  // 1b. Armored High Slit-Window with Clipped Sky Backdrop & Steel Security Bars!
  const swX = 246;
  const swY = 46;
  const swW = 94;
  const swH = 26;
  framedRect(ctx, swX - 4, swY - 4, swW + 8, swH + 8, '#334155', '#0f172a');
  drawSkyWindowBackdrop(ctx, swX, swY, swW, swH, skyMode, tSec);
  // Steel bunker slit bars & bolts
  for (let bar = swX + 18; bar < swX + swW; bar += 19) {
    rect(ctx, bar, swY, 3, swH, '#1e293b');
    rect(ctx, bar + 1, swY, 1, swH, '#64748b');
  }
  px(ctx, swX - 2, swY - 2, '#94a3b8');
  px(ctx, swX + swW + 1, swY - 2, '#94a3b8');
  px(ctx, swX - 2, swY + swH + 1, '#94a3b8');
  px(ctx, swX + swW + 1, swY + swH + 1, '#94a3b8');

  // Overhead warm cage-lamp bunker lights (layered soft glow, ZERO blur!)
  for (const lx of [162, 434]) {
    rect(ctx, lx - 1, 24, 2, 24, '#1e293b');
    const pulse = 0.2 + 0.03 * Math.sin(tSec * 3.1 + lx);
    drawSoftGlow(ctx, lx, 56, 36, 26, '253,224,71', pulse, 3);
    framedRect(ctx, lx - 8, 48, 16, 6, '#334155', '#0f172a');
    rect(ctx, lx - 4, 54, 8, 6, '#fef08a');
    rect(ctx, lx - 2, 55, 4, 4, '#ffffff');
  }

  // 2. Thick Insulated Steel Bulkhead Door on Far-Left Back Wall (x=24..112, y=82..220)!
  framedRect(ctx, 24, 82, 88, 138, '#334155', '#0f172a');
  // Yellow-and-black hazard safety border across top threshold
  for (let hx = 28; hx < 104; hx += 12) {
    rect(ctx, hx, 86, 6, 5, '#eab308');
    rect(ctx, hx + 6, 86, 6, 5, '#18181b');
  }
  // Recessed armored steel door slab with welded reinforcements
  framedRect(ctx, 32, 96, 72, 120, '#475569', '#0f172a');
  framedRect(ctx, 38, 104, 60, 44, '#334155', '#1e293b');
  framedRect(ctx, 38, 156, 60, 52, '#334155', '#1e293b');
  // Heavy welded steel hinges on left
  framedRect(ctx, 27, 114, 9, 14, '#64748b', '#0f172a');
  framedRect(ctx, 27, 180, 9, 14, '#64748b', '#0f172a');
  // Submarine-style spoked steel bulkhead locking wheel!
  const whX = 72;
  const whY = 154;
  fillPixelEllipse(ctx, whX, whY, 13, 13, '#1e293b');
  fillPixelEllipse(ctx, whX, whY, 11, 11, '#94a3b8');
  fillPixelEllipse(ctx, whX, whY, 7, 7, '#334155');
  rect(ctx, whX - 11, whY - 1, 22, 3, '#cbd5e1');
  rect(ctx, whX - 1, whY - 11, 3, 22, '#cbd5e1');
  fillPixelEllipse(ctx, whX, whY, 4, 4, '#ef4444'); // red wheel hub
  // Blinking green airlock sealed indicator LED above door!
  const sealBlink = Math.sin(tSec * 2.8) > -0.35;
  framedRect(ctx, 56, 68, 24, 10, '#0f172a', '#475569');
  rect(ctx, 60, 71, 6, 4, sealBlink ? '#22c55e' : '#14532d');
  rect(ctx, 70, 71, 6, 4, '#38bdf8');
  if (sealBlink) {
    drawSoftGlow(ctx, 63, 73, 10, 8, '34,197,94', 0.25, 2);
  }

  // 3. Hanging Wall Flashlight, Tactical Radio Transceiver & Pinned Sector Map (x=136..202)!
  // Pinned weathered ridge map on upper pegboard
  framedRect(ctx, 136, 82, 64, 44, '#78350f', '#271409');
  rect(ctx, 140, 86, 56, 36, '#fef3c7');
  ctx.strokeStyle = '#65a30d';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(144, 114);
  ctx.quadraticCurveTo(160, 96, 174, 106);
  ctx.quadraticCurveTo(184, 112, 192, 94);
  ctx.stroke();
  rect(ctx, 166, 100, 4, 4, '#dc2626'); // safehouse red pin!
  // Wall steel tool rack holding Flashlight + Radio Transceiver!
  framedRect(ctx, 136, 134, 64, 68, '#1e293b', '#090d16');
  // Heavy tactical aluminum flashlight hanging on left hook
  rect(ctx, 149, 140, 4, 6, '#94a3b8'); // lanyard ring
  framedRect(ctx, 146, 146, 10, 26, '#475569', '#0f172a');
  framedRect(ctx, 144, 170, 14, 8, '#64748b', '#0f172a'); // flared bezel
  rect(ctx, 146, 178, 10, 2, '#fef08a'); // reflector lens
  rect(ctx, 149, 154, 4, 4, '#ef4444'); // tactical power switch
  drawSoftGlow(ctx, 151, 184, 10, 8, '254,240,138', 0.16, 2);
  // Rugged tactical radio transceiver on right bracket with telescoping whip antenna!
  rect(ctx, 185, 110, 2, 36, '#cbd5e1'); // tall whip antenna
  px(ctx, 185, 110, '#ef4444');
  framedRect(ctx, 166, 146, 26, 36, '#334155', '#0f172a');
  rect(ctx, 170, 150, 18, 9, '#064e3b'); // backlit LCD display
  rect(ctx, 172, 153, 12, 3, '#34d399'); // frequency bar
  // Speaker grille lines
  for (let sy = 163; sy <= 173; sy += 3) {
    rect(ctx, 170, sy, 18, 1, '#0f172a');
  }
  const txBlink = Math.floor(tSec * 2.2) % 2 === 0;
  rect(ctx, 170, 177, 4, 2, txBlink ? '#22c55e' : '#14532d');
  rect(ctx, 176, 177, 4, 2, '#f59e0b');
  // Coiled black handset cord dangling underneath
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(179, 182);
  ctx.quadraticCurveTo(174, 194, 186, 192);
  ctx.stroke();

  // 4. Glowing Green PERIMETER RADAR & SOLAR BATTERY MONITOR WALL (x=222..378, y=82..208)!
  framedRect(ctx, 222, 82, 156, 126, '#1e293b', '#090d16');
  rect(ctx, 226, 86, 148, 4, '#334155');
  // Desk ledge below screens
  framedRect(ctx, 218, 194, 164, 18, '#334155', '#0f172a');
  rect(ctx, 224, 198, 44, 6, '#0f172a'); // rugged keyboard
  for (let kx = 226; kx < 264; kx += 5) {
    rect(ctx, kx, 200, 3, 2, '#64748b');
  }
  // --- Left Main Screen: LIVE SWEEPING GREEN PERIMETER RADAR ---
  const radCx = 272;
  const radCy = 138;
  const radR = 38;
  framedRect(ctx, 230, 96, 84, 86, '#090d16', '#475569');
  drawSoftGlow(ctx, radCx, radCy, 46, 46, '16,185,129', 0.22, 3);
  fillPixelEllipse(ctx, radCx, radCy, radR, radR, '#022c22');
  // Concentric phosphor-green range rings & crosshair
  ctx.save();
  try {
  ctx.strokeStyle = 'rgba(52,211,153,0.45)';
  ctx.lineWidth = 1;
  for (const rr of [13, 25, 36]) {
    ctx.beginPath();
    ctx.arc(radCx, radCy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(radCx - radR + 2, radCy);
  ctx.lineTo(radCx + radR - 2, radCy);
  ctx.moveTo(radCx, radCy - radR + 2);
  ctx.lineTo(radCx, radCy + radR - 2);
  ctx.stroke();
  // Live rotating radar sweep wedge & crisp bright emerald beam!
  const sweepAng = (tSec * 1.45) % (Math.PI * 2);
  ctx.fillStyle = 'rgba(52,211,153,0.22)';
  ctx.beginPath();
  ctx.moveTo(radCx, radCy);
  ctx.arc(radCx, radCy, radR - 1, sweepAng - 0.58, sweepAng);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(radCx, radCy);
  ctx.lineTo(radCx + Math.cos(sweepAng) * (radR - 2), radCy + Math.sin(sweepAng) * (radR - 2));
  ctx.stroke();
  // 3 subtle radar blips that flash brighter right after sweep passes!
  const blips = [
    { ang: 0.9, dist: 22 },
    { ang: 2.6, dist: 29 },
    { ang: 4.8, dist: 16 },
  ];
  for (const bl of blips) {
    const diff = ((sweepAng - bl.ang) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const fade = Math.max(0.2, 1 - diff / (Math.PI * 1.4));
    const bx = Math.round(radCx + Math.cos(bl.ang) * bl.dist);
    const by = Math.round(radCy + Math.sin(bl.ang) * bl.dist);
    ctx.fillStyle = `rgba(110,231,183,${fade.toFixed(2)})`;
    ctx.fillRect(bx - 1, by - 1, 3, 3);
    if (fade > 0.72) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, by, 1, 1);
    }
  }
  } finally {
    ctx.restore();
  }
  fillPixelEllipse(ctx, radCx, radCy, 2, 2, '#a7f3d0');

  // --- Right Sub-Panel: SOLAR BATTERY MONITOR & BLINKING STATUS LEDs ---
  framedRect(ctx, 320, 96, 52, 54, '#020617', '#475569');
  // Solar sun icon + 4 vertical glowing battery charge cells!
  rect(ctx, 325, 101, 6, 6, '#facc15');
  rect(ctx, 334, 102, 32, 4, '#064e3b');
  rect(ctx, 334, 102, 28, 4, '#34d399');
  for (let c = 0; c < 4; c++) {
    const cx0 = 325 + c * 11;
    rect(ctx, cx0, 112, 8, 22, '#064e3b');
    const level = c < 3 ? 18 : 13 + Math.round(Math.sin(tSec * 2.2) * 3);
    rect(ctx, cx0 + 1, 133 - level, 6, level, c === 3 ? '#facc15' : '#22c55e');
    rect(ctx, cx0 + 1, 133 - level, 6, 2, '#bbf7d0');
  }
  // Tiny live power waveform strip
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let wx = 0; wx < 42; wx += 4) {
    const wy = 143 + Math.round(Math.sin(tSec * 4.5 + wx * 0.4) * 2.5);
    if (wx === 0) ctx.moveTo(325 + wx, wy);
    else ctx.lineTo(325 + wx, wy);
  }
  ctx.stroke();

  // Blinking Status LED Bank below solar monitor!
  framedRect(ctx, 320, 154, 52, 28, '#0f172a', '#475569');
  const ledColors = ['#22c55e', '#34d399', '#38bdf8', '#facc15', '#22c55e', '#fb923c'];
  for (let i = 0; i < 6; i++) {
    const lx = 326 + (i % 3) * 15;
    const ly = 160 + Math.floor(i / 3) * 11;
    const on = Math.sin(tSec * (2.2 + i * 0.7) + i * 1.4) > -0.25;
    rect(ctx, lx, ly, 7, 5, on ? ledColors[i]! : '#1e293b');
    if (on) px(ctx, lx + 1, ly + 1, '#ffffff');
  }
  if (hoveredId === 'radarMonitor') {
    drawSoftGlow(ctx, 298, 144, 86, 56, '52,211,153', 0.25, 2);
  }

  // 5. Heavy Steel Supply Racks Stacked with Labeled Canned Peaches, Water Jugs & First-Aid Kits (x=494..606)!
  framedRect(ctx, 494, 84, 112, 136, '#1e293b', '#090d16');
  // Steel rack uprights & 4 shelves
  rect(ctx, 496, 86, 4, 132, '#475569');
  rect(ctx, 600, 86, 4, 132, '#475569');
  for (const sy of [118, 152, 186, 214]) {
    framedRect(ctx, 494, sy, 112, 5, '#475569', '#0f172a');
  }
  // Shelf 1 (top): Crisp White First-Aid Kits with Red Cross + Emergency Lanterns!
  for (let f = 0; f < 2; f++) {
    const fx = 504 + f * 34;
    framedRect(ctx, fx, 94, 28, 22, '#f8fafc', '#334155');
    rect(ctx, fx + 9, 91, 10, 3, '#64748b'); // handle
    rect(ctx, fx + 12, 99, 4, 12, '#dc2626'); // medical cross
    rect(ctx, fx + 8, 103, 12, 4, '#dc2626');
  }
  // Emergency amber camping lantern on top-right
  framedRect(ctx, 576, 98, 16, 18, '#b45309', '#451a03');
  rect(ctx, 579, 102, 10, 9, '#fde047');

  // Shelf 2: Stacked Rows of Labeled Canned Peaches (golden-peach labels with tiny peach dot)!
  for (let row = 0; row < 2; row++) {
    for (let c = 0; c < 6; c++) {
      const cx0 = 503 + c * 15;
      const cy0 = 136 - row * 12;
      framedRect(ctx, cx0, cy0, 13, 13, '#cbd5e1', '#334155');
      rect(ctx, cx0 + 1, cy0 + 3, 11, 7, '#fb923c'); // peach can label!
      rect(ctx, cx0 + 4, cy0 + 5, 4, 3, '#fde047'); // golden peach emblem
      px(ctx, cx0 + 6, cy0 + 4, '#22c55e'); // tiny peach leaf
    }
  }

  // Shelf 3: Translucent Blue Water Jugs with Handles & Water-Level Shimmer!
  for (let w = 0; w < 3; w++) {
    const wx = 504 + w * 31;
    framedRect(ctx, wx, 159, 24, 26, '#38bdf8', '#0c4a6e');
    rect(ctx, wx + 2, 162, 20, 8, '#bae6fd'); // air space highlight
    rect(ctx, wx + 2, 170, 20, 13, '#0284c7'); // pure drinking water
    rect(ctx, wx + 4, 171, 4, 10, '#7dd3fc'); // glass specular sheen
    rect(ctx, wx + 8, 155, 8, 4, '#f8fafc'); // white screw cap
    rect(ctx, wx + 18, 164, 4, 9, '#0369a1'); // molded jug handle
  }

  // Shelf 4 (bottom): Sealed Ration Crates & Spare Battery Packs
  framedRect(ctx, 504, 194, 44, 19, '#78350f', '#271409');
  rect(ctx, 512, 200, 28, 6, '#facc15');
  framedRect(ctx, 554, 194, 40, 19, '#3f6212', '#1a2e05');
  rect(ctx, 560, 199, 10, 8, '#22c55e');

  // 6. Reinforced Concrete-and-Steel Floor Slabs with Warm Survival Rug!
  rect(ctx, 0, 222, INTERIOR_W, 138, '#475569');
  for (let row = 0; row < 5; row++) {
    const fy = 222 + row * 28;
    for (let col = 0; col < 10; col++) {
      const fx = col * 64;
      const shade = (row + col) % 2 === 0 ? '#525f70' : '#4a5666';
      rect(ctx, fx, fy, 63, 27, shade);
      rect(ctx, fx, fy + 27, 64, 1, '#334155');
      rect(ctx, fx + 63, fy, 1, 28, '#334155');
    }
  }
  // Bolted steel diamond-plate walkway mat leading down center
  framedRect(ctx, 276, 226, 88, 92, '#334155', '#1e293b');
  for (let dy = 234; dy < 312; dy += 12) {
    for (let dx = 286; dx < 358; dx += 14) {
      rect(ctx, dx, dy, 4, 2, '#64748b');
    }
  }
  // Cozy warm olive-and-rust wool survival rug under the lower-left bench
  framedRect(ctx, 48, 254, 114, 56, '#7c2d12', '#271409');
  rect(ctx, 54, 260, 102, 44, '#9a3412');
  rect(ctx, 58, 264, 94, 36, '#b45309');

  // 7. Cozy Survival Cot / Bench with Red-and-Cream Plaid Blanket (Lower-Left, x=58..150)!
  // Sturdy steel-and-oak cot legs & frame
  rect(ctx, 64, 290, 5, 14, '#1e293b');
  rect(ctx, 140, 290, 5, 14, '#1e293b');
  framedRect(ctx, 58, 262, 92, 32, '#78350f', '#271409');
  // Plump canvas pillow on left end
  framedRect(ctx, 63, 266, 22, 18, '#fef3c7', '#78350f');
  rect(ctx, 66, 269, 14, 4, '#ffffff');
  // Folded tartan plaid blanket draped warmly across the bench!
  const plX = 84;
  const plY = 265;
  const plW = 62;
  const plH = 26;
  framedRect(ctx, plX, plY, plW, plH, '#991b1b', '#450a0a');
  for (let py = 0; py < plH - 4; py += 6) {
    rect(ctx, plX + 2, plY + 2 + py, plW - 4, 2, '#f59e0b');
  }
  for (let px0 = 0; px0 < plW - 4; px0 += 8) {
    rect(ctx, plX + 2 + px0, plY + 2, 2, plH - 4, '#fef3c7');
  }
  // Supply checklist clipboard resting neatly on blanket edge
  framedRect(ctx, 126, 272, 14, 16, '#92400e', '#271409');
  rect(ctx, 128, 274, 10, 12, '#fef9c3');
  rect(ctx, 130, 277, 6, 1, '#475569');
  rect(ctx, 130, 280, 6, 1, '#475569');
  rect(ctx, 130, 283, 4, 1, '#16a34a');
  if (hoveredId === 'bunkerBench') {
    drawSoftGlow(ctx, 104, 278, 54, 26, '245,158,11', 0.25, 2);
  }

  // 8. Crackling Cast-Iron Woodstove with Warm Embers & Hanging Copper Kettle (Lower-Right, x=504..582)!
  // Dark iron stove chimney flue pipe rising cleanly to ceiling
  framedRect(ctx, 534, 22, 16, 206, '#1e293b', '#090d16');
  rect(ctx, 537, 24, 3, 202, '#475569');
  rect(ctx, 532, 72, 20, 4, '#64748b'); // pipe collar clamp
  rect(ctx, 532, 166, 20, 4, '#64748b');
  // Stone fireproof hearth slab beneath stove
  framedRect(ctx, 496, 272, 92, 24, '#334155', '#0f172a');
  // Warm hearth ambient glow cast across surrounding floor (ZERO blur!)
  const firePulse = 0.28 + 0.07 * Math.sin(tSec * 6.4);
  drawSoftGlow(ctx, 536, 258, 56, 36, '251,146,60', firePulse, 3);
  drawSoftGlow(ctx, 536, 256, 26, 18, '254,240,138', firePulse * 0.9, 2);
  // Heavy ribbed cast-iron woodstove body
  framedRect(ctx, 508, 228, 52, 52, '#1e293b', '#090d16');
  rect(ctx, 505, 224, 58, 6, '#334155'); // broad cast-iron cooktop
  rect(ctx, 512, 278, 6, 10, '#090d16'); // stout iron feet
  rect(ctx, 550, 278, 6, 10, '#090d16');
  // Glowing hearth grate with live flickering orange-gold flames & embers!
  framedRect(ctx, 516, 242, 36, 24, '#450a0a', '#090d16');
  const flH = 8 + Math.round(Math.sin(tSec * 9.2) * 3);
  rect(ctx, 520, 264 - flH, 28, flH, '#ea580c');
  rect(ctx, 524, 264 - Math.max(4, flH - 2), 20, Math.max(4, flH - 2), '#facc15');
  rect(ctx, 529, 260, 10, 4, '#fef9c3');
  // Cast-iron firebox vertical grate bars
  for (let gx = 522; gx <= 546; gx += 6) {
    rect(ctx, gx, 244, 2, 20, '#0f172a');
  }
  // Wrought-iron stove crane & HANGING COPPER KETTLE simmering hot soup!
  rect(ctx, 552, 198, 3, 28, '#475569');
  rect(ctx, 528, 198, 26, 3, '#475569');
  const ketSway = Math.sin(tSec * 2.1) * 1.2;
  const kx = 532 + ketSway;
  const ky = 212;
  rect(ctx, kx - 1, 200, 2, 8, '#94a3b8'); // hanging chain
  fillPixelEllipse(ctx, kx, ky + 4, 11, 8, '#b45309'); // copper kettle body
  fillPixelEllipse(ctx, kx - 2, ky + 2, 7, 5, '#ea580c');
  fillPixelEllipse(ctx, kx - 4, ky + 1, 3, 2, '#fed7aa'); // copper specular glint!
  rect(ctx, kx - 5, ky - 4, 10, 3, '#d97706'); // kettle lid
  rect(ctx, kx + 9, ky, 5, 3, '#b45309'); // copper spout
  // Continuous rising white soup/kettle steam wisps!
  for (let s = 0; s < 6; s++) {
    const life = (tSec * 0.72 + s * 0.31) % 1;
    const sy = ky - 6 - life * 32;
    const sx = kx + 6 + Math.sin(tSec * 3.4 + s * 1.7 + life * 4) * (2.5 + life * 3);
    const a = Math.sin(life * Math.PI) * 0.65;
    ctx.fillStyle = `rgba(255,251,235,${a.toFixed(2)})`;
    ctx.fillRect(Math.round(sx), Math.round(sy), life > 0.5 ? 3 : 2, 2);
  }
  // Stacked split firewood logs tucked neatly right beside the stove!
  for (let row = 0; row < 3; row++) {
    for (let c = 0; c < 3 - (row === 2 ? 1 : 0); c++) {
      const lx = 564 + c * 8 + (row === 2 ? 4 : 0);
      const ly = 278 - row * 7;
      fillPixelEllipse(ctx, lx, ly, 4, 4, '#78350f');
      fillPixelEllipse(ctx, lx, ly, 2, 2, '#fde68a');
    }
  }
  if (hoveredId === 'bunkerStove') {
    drawSoftGlow(ctx, 540, 246, 52, 34, '251,146,60', 0.28, 2);
  }

  // 9. Rising warm hearth ember sparks & soft bunker dust motes
  for (let i = 0; i < 20; i++) {
    const ex = 490 + ((i * 19 + Math.sin(tSec * 2 + i) * 16) % 104);
    const ey = 266 - ((tSec * (14 + (i % 4) * 4) + i * 23) % 130);
    const a = 0.25 + 0.55 * Math.sin(tSec * 4.2 + i);
    ctx.fillStyle = i % 2 === 0 ? `rgba(251,146,60,${a.toFixed(2)})` : `rgba(254,240,138,${a.toFixed(2)})`;
    ctx.fillRect(Math.round(ex), Math.round(ey), 2, 2);
  }

  // 10. Reinforced steel exit hatch threshold mat
  drawExitThresholdMat(ctx, 278, 320, 84, 32, '#1e293b', '#34d399', tSec, hoveredId === 'exitDoor');
}

function drawRamenInteriorScene(
  ctx: CanvasRenderingContext2D,
  tSec: number,
  skyMode: SkyMode,
  hoveredId: string | null
): void {
  // 1. Warm Bustling Izakaya-Style Cedar & Plaster Back Wall!
  rect(ctx, 0, 0, INTERIOR_W, 222, '#f5e6c8'); // warm cream shikkui plaster upper wall
  // Lower cedar timber wainscoting slats
  rect(ctx, 0, 128, INTERIOR_W, 94, '#78350f');
  for (let x = 0; x < INTERIOR_W; x += 14) {
    rect(ctx, x, 128, 13, 94, x % 28 === 0 ? '#854d0e' : '#78350f');
    rect(ctx, x + 13, 128, 1, 94, '#451a03');
  }
  // Dark mahogany izakaya ceiling & structural crossbeams + cornice drop shadow & corner AO!
  framedRect(ctx, 0, 0, INTERIOR_W, 26, '#3b180c', '#1c0a04');
  rect(ctx, 0, 22, INTERIOR_W, 3, '#78350f');
  rect(ctx, 0, 26, INTERIOR_W, 4, 'rgba(24, 10, 4, 0.30)');
  rect(ctx, 0, 30, INTERIOR_W, 3, 'rgba(24, 10, 4, 0.14)');
  rect(ctx, 0, 26, 20, 196, 'rgba(24, 10, 4, 0.22)');
  rect(ctx, INTERIOR_W - 20, 26, 20, 196, 'rgba(24, 10, 4, 0.22)');
  for (const px0 of [12, 160, 456, 612]) {
    framedRect(ctx, px0, 0, 16, 222, '#451a03', '#1c0a04');
    rect(ctx, px0 + 3, 0, 3, 222, '#78350f');
  }
  framedRect(ctx, 0, 124, INTERIOR_W, 8, '#451a03', '#1c0a04');
  rect(ctx, 0, 132, INTERIOR_W, 4, 'rgba(24, 10, 4, 0.28)');

  // 2. Traditional Shoji Lattice Night-Market Window (Upper-Left, Clipped Sky!)
  const wx = 38;
  const wy = 46;
  const ww = 110;
  const wh = 72;
  framedRect(ctx, wx - 4, wy - 4, ww + 8, wh + 8, '#451a03', '#1c0a04');
  drawSkyWindowBackdrop(ctx, wx, wy, ww, wh, skyMode, tSec);
  // Crisp warm cedar shoji lattice muntin grid!
  for (let gx = wx + 22; gx < wx + ww; gx += 22) {
    rect(ctx, gx, wy, 3, wh, '#5c2d12');
  }
  for (let gy = wy + 24; gy < wy + wh; gy += 24) {
    rect(ctx, wx, gy, ww, 3, '#5c2d12');
  }

  // 3. Wooden Wall Menu Plaques (招牌豚骨拉面 / 黑糖波霸奶茶 / 溏心蛋) on Kitchen Back Wall!
  const plaques: ReadonlyArray<{ x: number; w: number; text: string; stamp: string }> = [
    { x: 184, w: 94, text: '招牌豚骨拉面', stamp: '热' },
    { x: 284, w: 94, text: '黑糖波霸奶茶', stamp: '赞' },
    { x: 384, w: 62, text: '溏心蛋', stamp: '鲜' },
  ];
  for (const pl of plaques) {
    framedRect(ctx, pl.x, 96, pl.w, 26, '#fde68a', '#451a03');
    rect(ctx, pl.x + 2, 98, pl.w - 4, 22, '#fef3c7');
    // Tiny hanging brass nail at top center
    rect(ctx, pl.x + Math.floor(pl.w / 2) - 1, 93, 2, 4, '#78350f');
    ctx.save();
    try {
    ctx.fillStyle = '#291509';
    ctx.font = 'bold 9.5px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pl.text, pl.x + pl.w / 2 - 4, 109);
    // Tiny crimson izakaya seal stamp on right corner
    rect(ctx, pl.x + pl.w - 13, 103, 9, 10, '#dc2626');
    ctx.fillStyle = '#fef9c3';
    ctx.font = 'bold 6.5px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(pl.stamp, pl.x + pl.w - 8.5, 108.5);
    } finally {
      ctx.restore();
    }
  }

  // 4. Framed Lucky Beckoning-Cat Poster (Maneki-Neko) on Back-Right Wall (x=484..552, y=46..118)!
  framedRect(ctx, 484, 46, 68, 72, '#92400e', '#3b180c');
  rect(ctx, 489, 51, 58, 62, '#dc2626'); // lucky crimson poster field
  rect(ctx, 492, 54, 52, 56, '#fef3c7'); // warm gold-bordered inner cream card
  // Subtle golden sunburst rays behind beckoning cat
  drawSoftGlow(ctx, 518, 80, 22, 22, '253,224,71', 0.35, 2);
  // Cute white Maneki-Neko lucky cat with animated waving paw!
  fillPixelEllipse(ctx, 518, 92, 13, 12, '#ffffff'); // plump body
  fillPixelEllipse(ctx, 518, 74, 11, 10, '#ffffff'); // round head
  // Pointed cat ears with pink insides
  rect(ctx, 508, 61, 5, 6, '#ffffff');
  rect(ctx, 509, 63, 3, 3, '#fda4af');
  rect(ctx, 523, 61, 5, 6, '#ffffff');
  rect(ctx, 524, 63, 3, 3, '#fda4af');
  // Red lucky collar & golden bell
  rect(ctx, 509, 82, 18, 3, '#ef4444');
  rect(ctx, 516, 84, 4, 4, '#facc15');
  // Happy curved eyes & whiskers
  rect(ctx, 512, 73, 3, 1, '#1e293b');
  rect(ctx, 521, 73, 3, 1, '#1e293b');
  px(ctx, 518, 76, '#f472b6');
  // Golden oval koban coin held in left paw
  framedRect(ctx, 510, 88, 9, 12, '#facc15', '#b45309');
  // Animated beckoning right paw bobbing gently!
  const pawLift = Math.round(Math.sin(tSec * 3.6) * 3);
  fillPixelEllipse(ctx, 531, 76 - pawLift, 4, 6, '#ffffff');
  px(ctx, 531, 74 - pawLift, '#fda4af');

  // Small wooden sake/tea spice shelf on far-right wall (x=562..606)
  framedRect(ctx, 562, 86, 44, 6, '#78350f', '#3b180c');
  framedRect(ctx, 568, 70, 8, 16, '#f8fafc', '#475569');
  rect(ctx, 569, 75, 6, 4, '#dc2626');
  framedRect(ctx, 580, 72, 9, 14, '#16a34a', '#14532d');
  framedRect(ctx, 593, 74, 8, 12, '#ea580c', '#7c2d12');

  // 5. Hanging Crimson Noren Curtains Draped Across the Kitchen Beam (x=178..454, y=28..76)!
  const hdNorenDrawn = drawModularSpriteBottom(ctx, 'props', 'shop_ramen_noren', 316, 86, 260, 62);
  if (!hdNorenDrawn) {
  rect(ctx, 174, 28, 284, 4, '#d97706'); // bamboo noren rod
  for (let n = 0; n < 5; n++) {
    const nx = 180 + n * 55;
    const sway = Math.round(Math.sin(tSec * 1.55 + n * 0.75) * 1.8);
    framedRect(ctx, nx + sway * 0.4, 32, 50, 40, '#b91c1c', '#450a0a');
    rect(ctx, nx + 2 + sway * 0.4, 34, 46, 3, '#dc2626');
    rect(ctx, nx + 2 + sway * 0.4, 68, 46, 2, '#facc15'); // golden hem accent
    // Gold circular fox-crest / ramen wave emblem on each noren panel!
    const emX = nx + 25 + sway * 0.5;
    fillPixelEllipse(ctx, emX, 52, 9, 9, '#fef08a');
    fillPixelEllipse(ctx, emX, 52, 7, 7, '#b91c1c');
    if (n % 2 === 0) {
      // Tiny golden fox-ear silhouette inside crest
      rect(ctx, emX - 4, 48, 3, 5, '#fef08a');
      rect(ctx, emX + 1, 48, 3, 5, '#fef08a');
      rect(ctx, emX - 3, 52, 6, 3, '#fef08a');
    } else {
      // Tiny golden ramen swirl / wave emblem
      rect(ctx, emX - 4, 50, 8, 2, '#fef08a');
      rect(ctx, emX - 3, 53, 6, 2, '#fde047');
    }
  }
  }

  // 6. Glowing Red & Amber Paper Lanterns (Chochin) Swaying Gently Along Ceiling!
  const lanterns: ReadonlyArray<{ x: number; y: number; isRed: boolean; phase: number }> = [
    { x: 92, y: 50, isRed: true, phase: 0.2 },
    { x: 224, y: 46, isRed: false, phase: 1.4 },
    { x: 404, y: 46, isRed: true, phase: 2.5 },
    { x: 548, y: 48, isRed: false, phase: 3.6 },
  ];
  for (const lt of lanterns) {
    const sw = Math.sin(tSec * 1.35 + lt.phase) * 3.2;
    const lx = lt.x + sw;
    const ly = lt.y;
    ctx.strokeStyle = '#1c0a04';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lt.x, 22);
    ctx.lineTo(lx, ly - 13);
    ctx.stroke();
    // Layered warm amber/coral paper lantern glow (ZERO blur!)
    const glowRgb = lt.isRed ? '251,113,133' : '251,191,36';
    const glowA = 0.26 + 0.05 * Math.sin(tSec * 2.8 + lt.phase);
    drawSoftGlow(ctx, lx, ly, 36, 30, glowRgb, glowA, 3);
    drawSoftGlow(ctx, lx, ly, 16, 16, '254,240,138', 0.28, 2);
    // Paper lantern oval body with traditional horizontal ribs
    const bodyCol = lt.isRed ? '#ef4444' : '#f59e0b';
    const coreCol = lt.isRed ? '#fca5a5' : '#fef08a';
    fillPixelEllipse(ctx, lx, ly, 11, 13, '#450a0a');
    fillPixelEllipse(ctx, lx, ly, 10, 12, bodyCol);
    fillPixelEllipse(ctx, lx, ly, 6, 9, coreCol);
    // Rib lines & black top/bottom caps
    rect(ctx, lx - 9, ly - 5, 18, 1, 'rgba(69,10,10,0.45)');
    rect(ctx, lx - 10, ly, 20, 1, 'rgba(69,10,10,0.45)');
    rect(ctx, lx - 9, ly + 5, 18, 1, 'rgba(69,10,10,0.45)');
    rect(ctx, lx - 6, ly - 14, 12, 3, '#1c0a04');
    rect(ctx, lx - 6, ly + 11, 12, 3, '#1c0a04');
    // Dangling golden-red tassel
    rect(ctx, lx - 1, ly + 14, 2, 7, '#facc15');
    rect(ctx, lx - 2, ly + 20, 4, 3, '#dc2626');
  }

  // 7. Warm Cedar Floor with CHECKERED WARM TATAMI FLOOR TRIM!
  rect(ctx, 0, 222, INTERIOR_W, 138, '#a16207');
  for (let y = 222; y < INTERIOR_H; y += 14) {
    rect(ctx, 0, y, INTERIOR_W, 13, y % 28 === 0 ? '#b47228' : '#a36420');
    rect(ctx, 0, y + 13, INTERIOR_W, 1, '#5c3310');
  }
  // Checkered warm tatami floor border trim framing the cozy dining room!
  const drawTatamiTile = (tx: number, ty: number, tw: number, th: number, alt: boolean) => {
    framedRect(ctx, tx, ty, tw, th, alt ? '#a3b154' : '#d6b46b', '#451a03');
    // Fine woven rush lines
    for (let ly = ty + 3; ly < ty + th - 2; ly += 3) {
      rect(ctx, tx + 2, ly, tw - 4, 1, alt ? '#8d9b44' : '#c29c52');
    }
    // Crimson brocade edge trim
    rect(ctx, tx + 1, ty + 1, tw - 2, 2, '#991b1b');
  };
  // Bottom checkered tatami runner strip flanking the exit mat
  for (let i = 0; i < 20; i++) {
    const tx = i * 32;
    if (tx >= 264 && tx < 368) continue;
    drawTatamiTile(tx, 332, 32, 28, i % 2 === 0);
  }
  // Left & right vertical checkered tatami trim strips
  for (let j = 0; j < 4; j++) {
    drawTatamiTile(0, 222 + j * 28, 32, 28, j % 2 === 0);
    drawTatamiTile(608, 222 + j * 28, 32, 28, j % 2 === 1);
  }

  // 8. Open Kitchen Counter with GIANT BUBBLING TONKOTSU BROTH CAULDRON, Ramen Bowls, Chopsticks & Pastel Boba Cups!
  const hdRamenCounterDrawn = drawModularSpriteBottom(ctx, 'props', 'shop_ramen_counter', 231, 250, 344, 134);
  if (!hdRamenCounterDrawn) {
  framedRect(ctx, 64, 198, 334, 50, '#78350f', '#3b180c');
  // Slatted wooden izakaya counter apron
  for (let cx0 = 70; cx0 < 392; cx0 += 12) {
    rect(ctx, cx0, 208, 9, 36, '#92400e');
    rect(ctx, cx0 + 9, 208, 3, 36, '#451a03');
  }
  // Polished warm hinoki wood counter top
  framedRect(ctx, 60, 194, 342, 10, '#fde68a', '#451a03');
  rect(ctx, 62, 196, 338, 2, '#fef9c3');

  // --- GIANT BUBBLING TONKOTSU BROTH CAULDRON (x=152..216, y=156..198)! ---
  // Warm coal burner glow underneath cauldron
  drawSoftGlow(ctx, 184, 192, 30, 14, '251,146,60', 0.25, 2);
  framedRect(ctx, 152, 166, 64, 30, '#1e293b', '#090d16'); // giant cast-iron cauldron
  rect(ctx, 156, 170, 8, 22, '#334155'); // iron sheen
  rect(ctx, 146, 172, 6, 8, '#475569'); // side iron lug handles
  rect(ctx, 216, 172, 6, 8, '#475569');
  // Rich simmering creamy-gold tonkotsu broth top!
  fillPixelEllipse(ctx, 184, 166, 30, 9, '#0f172a');
  fillPixelEllipse(ctx, 184, 166, 27, 7, '#fef3c7');
  fillPixelEllipse(ctx, 184, 167, 22, 5, '#fde68a');
  // Animated bubbling tonkotsu broth pops!
  for (let b = 0; b < 5; b++) {
    const bp = (tSec * 2.1 + b * 0.43) % 1;
    const bx = 166 + b * 9 + Math.sin(b * 2.1) * 3;
    const by = 166 + Math.cos(b * 1.7) * 2;
    const br = Math.max(1, Math.round(Math.sin(bp * Math.PI) * 3.5));
    fillPixelEllipse(ctx, bx, by, br, Math.max(1, Math.round(br * 0.7)), '#ffffff');
  }
  // Wooden broth ladle resting over cauldron rim
  rect(ctx, 202, 144, 3, 22, '#d97706');
  fillPixelEllipse(ctx, 200, 165, 5, 3, '#b45309');
  }
  // RICH RISING STEAM CURLS curling up from the giant broth cauldron!
  for (let s = 0; s < 12; s++) {
    const life = (tSec * 0.58 + s * 0.19) % 1;
    const sx = 164 + (s % 5) * 10 + Math.sin(tSec * 2.8 + s * 1.4 + life * 5) * (3 + life * 5);
    const sy = 162 - life * 54;
    const alpha = Math.sin(life * Math.PI) * 0.62;
    const sz = life > 0.5 ? 4 : 3;
    ctx.fillStyle = `rgba(255,251,235,${alpha.toFixed(2)})`;
    ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
    ctx.fillStyle = `rgba(255,255,255,${(alpha * 0.7).toFixed(2)})`;
    ctx.fillRect(Math.round(sx + 2), Math.round(sy - 2), 2, 2);
  }

  // Served Steaming Ceramic Ramen Bowls & Bamboo Chopstick Holders on Left Bar!
  const drawRamenBowl = (rx: number, ry: number) => {
    fillPixelEllipse(ctx, rx, ry + 5, 11, 5, '#450a0a');
    fillPixelEllipse(ctx, rx, ry + 3, 12, 6, '#dc2626'); // crimson ceramic bowl
    fillPixelEllipse(ctx, rx, ry, 10, 4, '#fef3c7'); // creamy tonkotsu soup
    rect(ctx, rx - 6, ry - 1, 5, 3, '#fb923c'); // chashu slice
    fillPixelEllipse(ctx, rx + 3, ry - 1, 3, 2, '#facc15'); // ajitama egg!
    px(ctx, rx - 1, ry + 1, '#22c55e'); // green scallions
    px(ctx, rx + 5, ry + 1, '#f472b6'); // pink narutomaki swirl
  };
  drawRamenBowl(92, 190);
  drawRamenBowl(128, 190);
  // Bamboo chopstick holder & chili-oil bottle!
  framedRect(ctx, 224, 182, 12, 13, '#a16207', '#451a03');
  rect(ctx, 226, 172, 2, 11, '#fde68a'); // bamboo chopsticks sticking out!
  rect(ctx, 229, 173, 2, 10, '#fef08a');
  rect(ctx, 232, 171, 2, 12, '#fde68a');
  framedRect(ctx, 240, 184, 8, 11, '#dc2626', '#450a0a'); // rayu chili oil bottle
  rect(ctx, 242, 181, 4, 3, '#f8fafc');

  // --- BOBA TEA STATION: Rows of Pastel Boba Cups, Shaker & Pearls (x=276..392)! ---
  // Stainless boba shaker cup & brown-sugar syrup jar
  framedRect(ctx, 278, 174, 14, 21, '#cbd5e1', '#334155');
  rect(ctx, 280, 176, 4, 16, '#ffffff');
  framedRect(ctx, 296, 178, 13, 17, '#92400e', '#451a03'); // brown sugar pearl jar
  rect(ctx, 298, 187, 9, 6, '#1c1917'); // dark tapioca pearls inside!
  // Rows of colorful pastel boba cups with tapioca pearls & wide straws!
  const bobaCups: ReadonlyArray<{ x: number; fill: string; straw: string }> = [
    { x: 316, fill: '#d8b4fe', straw: '#9333ea' }, // taro lavender
    { x: 334, fill: '#86efac', straw: '#16a34a' }, // matcha green
    { x: 352, fill: '#fbcfe8', straw: '#ec4899' }, // strawberry milk
    { x: 370, fill: '#fde68a', straw: '#d97706' }, // brown-sugar boba!
  ];
  for (const cup of bobaCups) {
    // Wide boba straw angling up
    rect(ctx, cup.x + 6, 168, 3, 10, cup.straw);
    // Clear cup body + pastel milk tea
    framedRect(ctx, cup.x, 176, 14, 19, cup.fill, '#451a03');
    rect(ctx, cup.x - 1, 175, 16, 3, '#ffffff'); // sealed film lid
    // Dark shiny boba pearls resting along the bottom!
    rect(ctx, cup.x + 2, 190, 3, 3, '#1c1917');
    rect(ctx, cup.x + 6, 191, 3, 3, '#1c1917');
    rect(ctx, cup.x + 10, 190, 3, 3, '#1c1917');
    px(ctx, cup.x + 3, 190, '#a8a29e');
  }
  if (hoveredId === 'bobaCounter') {
    drawSoftGlow(ctx, 336, 186, 58, 24, '251,191,36', 0.28, 2);
  }

  // 9. Cozy Wooden Counter Stools with Crimson Cushions (x=108, 152, 196)!
  for (const sx of [108, 152, 196]) {
    rect(ctx, sx - 8, 256, 3, 24, '#451a03');
    rect(ctx, sx + 5, 256, 3, 24, '#451a03');
    rect(ctx, sx - 7, 272, 14, 3, '#78350f');
    framedRect(ctx, sx - 12, 248, 24, 10, '#dc2626', '#450a0a');
    rect(ctx, sx - 9, 250, 18, 2, '#f87171');
  }
  if (hoveredId === 'ramenStool') {
    drawSoftGlow(ctx, 152, 258, 56, 22, '251,146,60', 0.26, 2);
  }

  // 10. Night-Market Music & Lantern Groove Corner (Lower-Right, x=518..592)!
  framedRect(ctx, 518, 232, 72, 50, '#78350f', '#3b180c');
  // Glowing tabletop amber mini-lantern
  drawSoftGlow(ctx, 534, 218, 20, 18, '251,191,36', 0.28, 2);
  framedRect(ctx, 528, 210, 12, 18, '#f59e0b', '#451a03');
  rect(ctx, 530, 213, 8, 11, '#fef08a');
  // Retro izakaya speaker & cassette music box with live animated equalizer!
  framedRect(ctx, 546, 214, 38, 20, '#334155', '#0f172a');
  fillPixelEllipse(ctx, 556, 224, 6, 6, '#0f172a');
  fillPixelEllipse(ctx, 556, 224, 3, 3, '#475569');
  // Animated equalizer bars
  for (let b = 0; b < 4; b++) {
    const bh = 3 + Math.round(Math.abs(Math.sin(tSec * 6.2 + b * 1.3)) * 9);
    rect(ctx, 566 + b * 4, 230 - bh, 3, bh, b % 2 === 0 ? '#fb923c' : '#fde047');
  }
  // Floating ambient musical note rising above speaker
  const mNoteY = 204 - ((tSec * 16) % 28);
  ctx.fillStyle = '#f472b6';
  ctx.fillRect(566 + Math.round(Math.sin(tSec * 3.2) * 4), Math.round(mNoteY), 3, 4);
  if (hoveredId === 'lanternCorner') {
    drawSoftGlow(ctx, 554, 232, 42, 30, '244,114,182', 0.26, 2);
  }

  // 11. Warm floating izakaya lantern motes & golden sparkles
  for (let i = 0; i < 20; i++) {
    const gx = 54 + ((i * 29 + Math.sin(tSec * 1.1 + i) * 14) % 532);
    const gy = 54 + ((i * 23 + tSec * 7) % 190);
    const a = 0.22 + 0.45 * Math.sin(tSec * 2.8 + i * 1.5);
    ctx.fillStyle = i % 2 === 0 ? `rgba(254,240,138,${a.toFixed(2)})` : `rgba(251,146,60,${a.toFixed(2)})`;
    ctx.fillRect(Math.round(gx), Math.round(gy), 2, 2);
  }

  // 12. Crimson-and-gold izakaya entrance threshold mat
  drawExitThresholdMat(ctx, 278, 320, 84, 32, '#991b1b', '#facc15', tSec, hoveredId === 'exitDoor');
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
  /** Live autonomous patrons currently drinking / chatting inside Windwhisper Tavern */
  tavernPatrons?: readonly TavernDynamicPatron[];
  /** Interior NPCs currently away visiting Windwhisper Tavern (strict single-location rule!) */
  absentInteriorNpcs?: ReadonlySet<string>;
  /** Hide the canvas under-foot nameplate for this NPC id while an overhead SVG prompt is active */
  suppressNpcNameplateId?: string | null;
}

function drawMagicShopInteriorScene(
  ctx: CanvasRenderingContext2D,
  tSec: number,
  skyMode: SkyMode,
  hoveredId: string | null
): void {
  const W = INTERIOR_W;
  const H = INTERIOR_H;
  const flk = Math.floor(tSec * 7.5) % 2;

  // =========================================================================
  // 1. OPULENT CELESTIAL ARCHED VAULT WALLS, GILDED CORNICE & REAL SKY ARCH
  // =========================================================================
  rect(ctx, 0, 0, W, 226, '#0e1333');
  // Rich damask royal-indigo vertical wallpaper pattern
  for (let x = 0; x < W; x += 14) {
    rect(ctx, x, 24, 7, 132, '#141c47');
  }
  // Ornate gilded ceiling vault & scalloped golden filigree frieze
  framedRect(ctx, 0, 0, W, 22, '#241008', '#0d0502');
  rect(ctx, 0, 17, W, 3, '#b45309');
  rect(ctx, 0, 19, W, 1, '#fef08a');
  for (let sx = 12; sx < W; sx += 24) {
    rect(ctx, sx, 22, 12, 4, '#3b180c');
    rect(ctx, sx + 4, 24, 4, 3, '#facc15'); // hanging golden scalloped finial
  }
  rect(ctx, 0, 26, W, 5, 'rgba(6, 4, 18, 0.38)');
  // Lower walnut wainscoting & gold molding behind counters
  rect(ctx, 0, 154, W, 72, '#3b180c');
  for (let x = 0; x < W; x += 12) {
    rect(ctx, x, 156, 11, 70, x % 24 === 0 ? '#4d200c' : '#3b180c');
  }
  framedRect(ctx, 0, 150, W, 6, '#92400e', '#1c0a04');
  rect(ctx, 0, 152, W, 2, '#facc15');

  // Center Backdrop behind Spotlight Stage: Gothic Starlight Arched Window + Velvet Theater Drapes!
  const wx = 256;
  const wy = 44;
  const ww = 128;
  const wh = 104;
  // Grand gilded stone & mahogany proscenium arch framing center stage backdrop
  framedRect(ctx, wx - 16, 26, ww + 32, 198, '#2b1309', '#0d0502');
  rect(ctx, wx - 13, 29, ww + 26, 2, '#facc15');
  rect(ctx, wx - 12, 32, ww + 24, 190, '#17133a');
  // Real-time starry night/dusk sky through tall Gothic stained-glass arch
  framedRect(ctx, wx - 4, wy - 4, ww + 8, wh + 8, '#78350f', '#120703');
  drawSkyWindowBackdrop(ctx, wx, wy, ww, wh, skyMode, tSec);
  // Stained-glass jewel corners (sapphire, amethyst, emerald, amber)
  rect(ctx, wx, wy, 22, 18, 'rgba(99, 102, 241, 0.72)');
  rect(ctx, wx + ww - 22, wy, 22, 18, 'rgba(168, 85, 247, 0.72)');
  rect(ctx, wx + 4, wy + 4, 12, 10, 'rgba(250, 204, 21, 0.65)');
  rect(ctx, wx + ww - 16, wy + 4, 12, 10, 'rgba(52, 211, 153, 0.65)');
  // Gothic rose window tracery & mullions
  rect(ctx, wx + 42, wy, 3, wh, '#3b180c');
  rect(ctx, wx + 83, wy, 3, wh, '#3b180c');
  rect(ctx, wx, wy + 34, ww, 3, '#3b180c');
  rect(ctx, wx, wy + 70, ww, 3, '#3b180c');
  fillPixelEllipse(ctx, 320, wy + 18, 12, 12, '#d97706');
  fillPixelEllipse(ctx, 320, wy + 18, 9, 9, '#312e81');
  fillPixelEllipse(ctx, 320, wy + 18, 5, 5, '#fef08a');
  // Plush Royal-Crimson & Deep-Indigo Theater Stage Curtains framing the central arch!
  for (const [cx0, side] of [[wx - 14, -1], [wx + ww - 8, 1]] as const) {
    framedRect(ctx, cx0, 34, 22, 188, '#3b0764', '#140524');
    rect(ctx, cx0 + 4, 36, 4, 184, '#581c87');
    rect(ctx, cx0 + 12, 36, 4, 184, '#6b21a8');
    rect(ctx, cx0 + (side < 0 ? 19 : 1), 36, 2, 184, '#facc15'); // golden brocade trim
    // Golden curtain tie-back sash & tassel
    rect(ctx, cx0 - 1, 126, 24, 5, '#d97706');
    rect(ctx, cx0, 127, 22, 2, '#fef08a');
    rect(ctx, cx0 + (side < 0 ? 17 : 3), 131, 3, 10, '#facc15');
  }
  // Ornate Gilded Stage Archway Sign (`星弦魔法杂货铺 · 吟游舞台`)
  framedRect(ctx, 238, 152, 164, 22, '#1e1b4b', '#facc15');
  rect(ctx, 240, 154, 160, 18, '#312e81');
  rect(ctx, 240, 154, 160, 2, '#fef08a');
  ctx.save();
  try {
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 10.5px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('星弦魔法杂货铺 · 吟游舞台', 320, 163);
  } finally {
    ctx.restore();
  }

  // =========================================================================
  // 2. POLISHED DARK-OAK FLOORBOARDS + CELESTIAL MOSAIC BORDER + VELVET RUNNER
  // =========================================================================
  rect(ctx, 0, 226, W, H - 226, '#2b1810');
  for (let fy = 226; fy < H; fy += 14) {
    rect(ctx, 0, fy, W, 13, fy % 28 === 0 ? '#362015' : '#2e1a11');
    rect(ctx, 0, fy + 13, W, 1, '#1a0e09');
    const shift = ((fy / 14) % 2) * 34;
    for (let fx = shift; fx < W; fx += 68) {
      rect(ctx, fx, fy, 1, 14, '#21120b');
    }
  }
  // Checkered Celestial Star-Tile Floor Border around edges
  const drawStarTile = (tx: number, ty: number, tw: number, th: number, alt: boolean) => {
    framedRect(ctx, tx, ty, tw, th, alt ? '#1e2547' : '#2e256b', '#0d1024');
    rect(ctx, tx + 2, ty + 2, tw - 4, 1, alt ? '#334155' : '#4f46e5');
    if (alt) {
      const cx = tx + Math.floor(tw / 2);
      const cy = ty + Math.floor(th / 2);
      rect(ctx, cx - 2, cy, 5, 1, '#facc15');
      rect(ctx, cx, cy - 2, 1, 5, '#facc15');
    }
  };
  for (let i = 0; i < 20; i++) {
    const tx = i * 32;
    if (tx >= 264 && tx < 368) continue;
    drawStarTile(tx, 332, 32, 28, i % 2 === 0);
  }
  for (let j = 0; j < 4; j++) {
    drawStarTile(0, 226 + j * 28, 26, 28, j % 2 === 0);
    drawStarTile(614, 226 + j * 28, 26, 28, j % 2 === 1);
  }
  // Plush Indigo & Gold Audience Carpet Runner leading from Doorway right up to Center Stage!
  framedRect(ctx, 268, 270, 104, 58, '#1e1b4b', '#090b1a');
  rect(ctx, 272, 272, 96, 54, '#312e81');
  rect(ctx, 274, 272, 2, 54, '#facc15');
  rect(ctx, 364, 272, 2, 54, '#facc15');
  for (let ry = 282; ry <= 316; ry += 16) {
    rect(ctx, 316, ry, 8, 2, '#fde047');
    rect(ctx, 319, ry - 3, 2, 8, '#fde047');
  }

  // =========================================================================
  // 3. LEFT WING (x: 16..226): PACKED FLOOR-TO-CEILING MAGIC POTION & RELIC SHELVES!
  // =========================================================================
  {
    const lx = 18;
    const lw = 206;
    const hdPotionShelf = drawModularSpriteBottom(ctx, 'props', 'shop_magic_shelf_potions', lx + lw / 2, 202, 208, 178);
    if (!hdPotionShelf) {
    // Tall double-bay mahogany apothecary shelving unit (y: 28..198)
    framedRect(ctx, lx - 3, 26, lw + 6, 8, '#78350f', '#120703');
    rect(ctx, lx - 1, 28, lw + 2, 2, '#facc15');
    framedRect(ctx, lx, 32, lw, 166, '#451a03', '#120703');
    rect(ctx, lx + 5, 36, lw - 10, 158, '#170d09');
    // Center vertical mahogany divider column
    framedRect(ctx, lx + 100, 34, 8, 162, '#5c2810', '#1c0a04');
    // Hanging dried lavender, golden starflower & glowing crystal charms under cornice!
    for (let hi = 0; hi < 6; hi++) {
      const hx = lx + 16 + hi * 34;
      if (Math.abs(hx - (lx + 104)) < 10) continue;
      rect(ctx, hx, 36, 2, 5, '#d97706');
      rect(ctx, hx - 3, 41, 8, 9, hi % 2 === 0 ? '#7c3aed' : '#15803d');
      rect(ctx, hx - 2, 42, 6, 6, hi % 2 === 0 ? '#c084fc' : '#4ade80');
      px(ctx, hx, 50, '#fef08a');
    }

    // 4 Densely Packed Shelves of Potions, Geodes, Wizard Hats, Astrolabe & Magic Curios!
    const pPalette = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#60a5fa', '#f472b6', '#2dd4bf', '#facc15'];
    for (let row = 0; row < 4; row++) {
      const sy = 68 + row * 34;
      framedRect(ctx, lx + 5, sy, lw - 10, 5, '#78350f', '#1c0a04');
      rect(ctx, lx + 6, sy + 1, lw - 12, 1, '#b45309');

      if (row === 0) {
        // Row 0: Glowing amethyst/sapphire crystal clusters + wizard hat + brass astrolabe!
        // Amethyst geode cluster
        rect(ctx, lx + 14, sy - 14, 5, 14, '#7c3aed');
        rect(ctx, lx + 19, sy - 19, 6, 19, '#a855f7');
        rect(ctx, lx + 25, sy - 11, 5, 11, '#c084fc');
        px(ctx, lx + 21, sy - 17, '#ffffff');
        // Starry miniature wizard hat on stand
        rect(ctx, lx + 42, sy - 3, 22, 3, '#1e1b4b');
        rect(ctx, lx + 46, sy - 10, 14, 7, '#312e81');
        rect(ctx, lx + 49, sy - 16, 8, 6, '#4338ca');
        rect(ctx, lx + 46, sy - 5, 14, 2, '#facc15');
        // Glowing bottled nebula & golden chalice
        fillPixelEllipse(ctx, lx + 82, sy - 9, 8, 8, '#1e3a8a');
        fillPixelEllipse(ctx, lx + 82, sy - 9, 6, 6, '#38bdf8');
        px(ctx, lx + 80, sy - 11, '#fef08a');
        // Right bay top: Brass astrolabe + glowing dragon-egg lamp + tiny potion trio
        const asX = lx + 128;
        rect(ctx, asX - 8, sy - 3, 16, 3, '#b45309');
        fillPixelEllipse(ctx, asX, sy - 13, 9, 9, '#facc15');
        fillPixelEllipse(ctx, asX, sy - 13, 6, 6, '#170d09');
        rect(ctx, asX - 6, sy - 14, 12, 2, '#fef08a');
        fillPixelEllipse(ctx, lx + 160, sy - 10, 7, 9, '#059669');
        fillPixelEllipse(ctx, lx + 160, sy - 10, 5, 7, '#34d399');
        px(ctx, lx + 158, sy - 13, '#fef9c3');
        for (let k = 0; k < 2; k++) {
          const px0 = lx + 174 + k * 12;
          framedRect(ctx, px0, sy - 13, 9, 13, pPalette[(k + 3) % pPalette.length]!, '#0f172a');
        }
      } else if (row === 1 || row === 2) {
        // Rows 1 & 2: Wall-to-wall colorful glowing apothecary potion bottles of varied shapes!
        for (let col = 0; col < 10; col++) {
          const bx = lx + 10 + col * 19;
          if (bx >= lx + 95 && bx <= lx + 108) continue;
          const pCol = pPalette[(row * 5 + col) % pPalette.length]!;
          const gl = 0.55 + 0.45 * Math.sin(tSec * 3.2 + row * 1.9 + col);
          rect(ctx, bx + 4, sy - 19, 4, 3, '#d97706');
          rect(ctx, bx + 3, sy - 16, 6, 3, '#e2e8f0');
          if ((col + row) % 2 === 0) {
            fillPixelEllipse(ctx, bx + 6, sy - 7, 6, 7, '#0f172a');
            fillPixelEllipse(ctx, bx + 6, sy - 7, 5, 6, pCol);
          } else {
            framedRect(ctx, bx + 1, sy - 13, 10, 13, pCol, '#0f172a');
          }
          rect(ctx, bx + 3, sy - 10, 2, 4, gl > 0.72 ? '#ffffff' : '#e0f2fe');
          rect(ctx, bx + 3, sy - 4, 6, 2, '#fef3c7');
        }
      } else {
        // Row 3: Thick leather grimoires, glowing firefly jar, wax-sealed scrolls & wand box!
        const bCols = ['#1d4ed8', '#7e22ce', '#b91c1c', '#047857', '#b45309', '#312e81', '#0f766e'];
        for (let b = 0; b < 7; b++) {
          const bx = lx + 10 + b * 12;
          const bh = 18 + (b % 3) * 3;
          framedRect(ctx, bx, sy - bh, 10, bh, bCols[b]!, '#0f172a');
          rect(ctx, bx + 1, sy - bh + 4, 8, 2, '#facc15');
        }
        // Firefly lantern jar + velvet wand tray on right half of row 3
        const jx = lx + 116;
        framedRect(ctx, jx, sy - 18, 18, 18, '#0f172a', '#64748b');
        drawSoftGlow(ctx, jx + 9, sy - 9, 14, 14, '96,165,250', 0.36, 2);
        const ffY = Math.round(Math.sin(tSec * 4.4) * 3);
        rect(ctx, jx + 5, sy - 11 + ffY, 3, 3, '#fef08a');
        rect(ctx, jx + 11, sy - 7 - ffY, 2, 2, '#67e8f9');
        for (let sc = 0; sc < 4; sc++) {
          const sx = lx + 140 + sc * 14;
          framedRect(ctx, sx, sy - 15, 11, 15, '#fef3c7', '#78350f');
          rect(ctx, sx + 4, sy - 9, 3, 3, '#dc2626');
        }
      }
    }
    }

    // Left Front Magic Display Counter packed with Balance Scale, Bubbling Mini Cauldron, Candles & Hovering Spellbook!
    framedRect(ctx, 22, 198, 194, 54, '#5c2810', '#120703');
    for (let cx0 = 28; cx0 < 210; cx0 += 16) {
      rect(ctx, cx0, 212, 12, 36, '#78350f');
      rect(ctx, cx0 + 12, 212, 4, 36, '#3b180c');
    }
    framedRect(ctx, 94, 200, 50, 38, '#1e1b4b', '#facc15');
    rect(ctx, 98, 204, 42, 30, '#312e81');
    rect(ctx, 116, 214, 6, 6, '#facc15');
    framedRect(ctx, 18, 194, 202, 9, '#92400e', '#120703');
    rect(ctx, 20, 195, 198, 2, '#facc15');
    // Mini bubbling emerald potion cauldron on left counter edge
    fillPixelEllipse(ctx, 50, 188, 12, 9, '#1e293b');
    rect(ctx, 39, 181, 22, 3, '#475569');
    rect(ctx, 42, 180, 16, 3, '#34d399');
    drawSoftGlow(ctx, 50, 178, 18, 14, '52,211,153', 0.3, 2);
    const bub = Math.round(Math.sin(tSec * 5) * 3);
    rect(ctx, 46, 173 - Math.abs(bub), 3, 3, '#a7f3d0');
    rect(ctx, 53, 175 - Math.abs(Math.round(Math.cos(tSec * 4) * 3)), 2, 2, '#6ee7b7');
    // Brass apothecary scale + flickering triple candelabra on right counter edge
    rect(ctx, 178, 180, 14, 14, '#78350f');
    rect(ctx, 184, 169, 2, 14, '#facc15');
    rect(ctx, 173, 171, 24, 2, '#facc15');
    rect(ctx, 172, 178, 7, 3, '#d97706');
    rect(ctx, 191, 178, 7, 3, '#d97706');
    drawSoftGlow(ctx, 208, 176, 20, 18, '251,191,36', 0.3, 2);
    rect(ctx, 205, 182, 5, 12, '#fef3c7');
    rect(ctx, 206, 176 - flk, 3, 5 + flk, '#f97316');
    // Floating open enchanted catalog book above left counter
    const lBob = Math.round(Math.sin(tSec * 3.0) * 3);
    drawSoftGlow(ctx, 118, 174 + lBob, 28, 18, '96,165,250', hoveredId === 'magicCounter' ? 0.48 : 0.3, 2);
    framedRect(ctx, 102, 170 + lBob, 32, 13, '#1e3a8a', '#0f172a');
    rect(ctx, 104, 167 + lBob, 13, 12, '#fef3c7');
    rect(ctx, 119, 167 + lBob, 13, 12, '#fef3c7');
    rect(ctx, 117, 168 + lBob, 2, 12, '#f59e0b');
    if (hoveredId === 'magicCounter') {
      drawSoftGlow(ctx, 118, 206, 94, 42, '96,165,250', 0.25, 2);
    }
  }

  // =========================================================================
  // 4. RIGHT WING (x: 416..624): PACKED FLOOR-TO-CEILING ENCHANTED GRIMOIRE BOOKSHELVES & DIVINATION DESK!
  // =========================================================================
  {
    const rx = 416;
    const rw = 206;
    const hdBookShelf = drawModularSpriteBottom(ctx, 'props', 'shop_magic_shelf_books', rx + rw / 2, 202, 208, 178);
    if (!hdBookShelf) {
    framedRect(ctx, rx - 3, 26, rw + 6, 8, '#78350f', '#120703');
    rect(ctx, rx - 1, 28, rw + 2, 2, '#facc15');
    framedRect(ctx, rx, 32, rw, 166, '#451a03', '#120703');
    rect(ctx, rx + 5, 36, rw - 10, 158, '#170d09');
    framedRect(ctx, rx + 98, 34, 8, 162, '#5c2810', '#1c0a04');

    // 4 Overflowing Shelves of Gilded Spellbooks, Musical Scores, Glowing Wands, Hourglasses & Globes!
    const tomeCols = ['#1d4ed8', '#6d28d9', '#be123c', '#047857', '#b45309', '#312e81', '#0369a1', '#9333ea', '#0f766e'];
    for (let row = 0; row < 4; row++) {
      const sy = 68 + row * 34;
      framedRect(ctx, rx + 5, sy, rw - 10, 5, '#78350f', '#1c0a04');
      rect(ctx, rx + 6, sy + 1, rw - 12, 1, '#b45309');

      // Left bookshelf bay (rx+10..rx+96): packed colorful spellbooks + tilted tomes
      for (let b = 0; b < 8; b++) {
        const bx = rx + 10 + b * 10;
        const col = tomeCols[(row * 3 + b) % tomeCols.length]!;
        const bh = 18 + ((b + row) % 4) * 3;
        framedRect(ctx, bx, sy - bh, 9, bh, col, '#0f172a');
        rect(ctx, bx + 1, sy - bh + 3, 7, 2, '#facc15');
        if (b % 3 === 0) rect(ctx, bx + 1, sy - 6, 7, 2, '#fef08a');
      }
      // Right bookshelf bay (rx+110..rx+196): mix of books + magical curios on each row!
      if (row === 0) {
        // Antique starry celestial globe + golden hourglass + glowing wand display
        fillPixelEllipse(ctx, rx + 128, sy - 13, 9, 9, '#1e3a8a');
        fillPixelEllipse(ctx, rx + 128, sy - 13, 7, 7, '#3b82f6');
        rect(ctx, rx + 125, sy - 16, 4, 3, '#34d399');
        rect(ctx, rx + 123, sy - 4, 10, 4, '#d97706');
        // Golden hourglass
        rect(ctx, rx + 148, sy - 20, 12, 3, '#facc15');
        rect(ctx, rx + 148, sy - 3, 12, 3, '#facc15');
        rect(ctx, rx + 150, sy - 17, 8, 14, '#e0f2fe');
        rect(ctx, rx + 151, sy - 8, 6, 5, '#fbbf24');
        // Glowing blue crystal wand rack
        rect(ctx, rx + 168, sy - 14, 24, 3, '#92400e');
        rect(ctx, rx + 170, sy - 18, 18, 2, '#38bdf8');
        px(ctx, rx + 188, sy - 18, '#fef08a');
        rect(ctx, rx + 170, sy - 9, 18, 2, '#c084fc');
        px(ctx, rx + 188, sy - 9, '#ffffff');
      } else if (row === 1 || row === 3) {
        for (let b = 0; b < 8; b++) {
          const bx = rx + 110 + b * 10;
          const col = tomeCols[(row * 5 + b + 2) % tomeCols.length]!;
          const bh = 17 + ((b * 2 + row) % 4) * 3;
          framedRect(ctx, bx, sy - bh, 9, bh, col, '#0f172a');
          rect(ctx, bx + 1, sy - bh + 4, 7, 2, '#facc15');
        }
      } else {
        // Row 2 right: stacked horizontal magic tomes + glowing emerald crystal + spare golden lute!
        framedRect(ctx, rx + 112, sy - 8, 30, 8, '#7e22ce', '#0f172a');
        rect(ctx, rx + 114, sy - 5, 26, 2, '#facc15');
        framedRect(ctx, rx + 115, sy - 15, 24, 7, '#1d4ed8', '#0f172a');
        rect(ctx, rx + 117, sy - 12, 20, 2, '#fef08a');
        // Glowing sapphire & emerald crystals
        rect(ctx, rx + 150, sy - 16, 5, 16, '#10b981');
        rect(ctx, rx + 155, sy - 22, 6, 22, '#34d399');
        px(ctx, rx + 157, sy - 20, '#ffffff');
        // Wax-sealed bard songbooks
        for (let sb = 0; sb < 3; sb++) {
          const sx = rx + 168 + sb * 9;
          framedRect(ctx, sx, sy - 19, 8, 19, sb === 1 ? '#be123c' : '#312e81', '#0f172a');
          rect(ctx, sx + 1, sy - 15, 6, 2, '#fde047');
        }
      }
    }
    }

    // Right Front Magic Desk: Swirling Divination Crystal Orb, Tarot Cards, Stacked Grimoires & Spare Lute!
    framedRect(ctx, 424, 198, 194, 54, '#5c2810', '#120703');
    for (let cx0 = 430; cx0 < 612; cx0 += 16) {
      rect(ctx, cx0, 212, 12, 36, '#78350f');
      rect(ctx, cx0 + 12, 212, 4, 36, '#3b180c');
    }
    framedRect(ctx, 492, 200, 52, 38, '#4c1d95', '#facc15');
    rect(ctx, 496, 204, 44, 30, '#5b21b6');
    framedRect(ctx, 420, 194, 202, 9, '#92400e', '#120703');
    rect(ctx, 422, 195, 198, 2, '#facc15');

    // Swirling Moonlight Divination Crystal Orb in center of right desk (`fortuneOrb`)!
    const orbX = 518;
    const orbY = 180;
    rect(ctx, orbX - 11, orbY + 10, 22, 4, '#d97706');
    rect(ctx, orbX - 8, orbY + 8, 16, 2, '#fef08a');
    const orbPulse = 0.68 + 0.32 * Math.sin(tSec * 3.4);
    drawSoftGlow(ctx, orbX, orbY, 32, 28, '192,132,252', (hoveredId === 'fortuneOrb' ? 0.52 : 0.32) * orbPulse, 3);
    fillPixelEllipse(ctx, orbX, orbY, 12, 12, '#312e81');
    fillPixelEllipse(ctx, orbX, orbY, 10, 10, '#7c3aed');
    fillPixelEllipse(ctx, orbX - 1, orbY - 1, 7, 7, '#a78bfa');
    rect(ctx, orbX - 6, orbY - 6, 4, 3, '#ffffff');
    rect(ctx, Math.round(orbX + Math.cos(tSec * 2.5) * 4), Math.round(orbY + Math.sin(tSec * 2.5) * 3), 2, 2, '#fef08a');
    // Fanned tarot cards + stacked spell tomes + flickering candle on right desk
    framedRect(ctx, 476, 184, 8, 10, '#fef3c7', '#451a03');
    rect(ctx, 478, 187, 4, 3, '#3b82f6');
    framedRect(ctx, 486, 185, 8, 10, '#fef3c7', '#451a03');
    rect(ctx, 488, 188, 4, 3, '#facc15');
    framedRect(ctx, 434, 184, 32, 10, '#1e3a8a', '#0f172a');
    rect(ctx, 436, 188, 28, 2, '#facc15');
    framedRect(ctx, 438, 176, 24, 8, '#be123c', '#0f172a');
    // Spare acoustic wooden lute propped neatly at far right of desk
    fillPixelEllipse(ctx, 586, 186, 10, 12, '#78350f');
    fillPixelEllipse(ctx, 586, 186, 8, 10, '#d97706');
    fillPixelEllipse(ctx, 586, 185, 3, 3, '#451a03');
    rect(ctx, 584, 158, 4, 20, '#78350f');
    rect(ctx, 583, 154, 6, 5, '#facc15');
    if (hoveredId === 'fortuneOrb') {
      drawSoftGlow(ctx, 518, 206, 94, 42, '192,132,252', 0.24, 2);
    }
  }

  // =========================================================================
  // 5. CENTER GRAND RAISED SPOTLIGHT BARD STAGE (RF崔铭哲常驻正中央抚琴吟唱!)
  // =========================================================================
  {
    const stX = 248;
    const stW = 144;
    const stY = 220;
    const hdStageDrawn = drawModularSpriteBottom(ctx, 'props', 'shop_magic_stage', 320, stY + 56, 174, 86);
    if (!hdStageDrawn) {
    // Mahogany & Royal-Violet Velvet Raised Concert Dais with Curved Golden Trim & Steps
    framedRect(ctx, stX - 4, stY + 40, stW + 8, 14, '#451a03', '#120703'); // front mahogany step
    rect(ctx, stX - 2, stY + 41, stW + 4, 2, '#b45309');
    framedRect(ctx, stX, stY, stW, 44, '#3b0764', '#0d0502');
    rect(ctx, stX + 4, stY + 3, stW - 8, 36, '#4c1d95');
    // Golden scalloped velvet stage skirt tassels
    rect(ctx, stX + 2, stY + 36, stW - 4, 3, '#facc15');
    for (let tx = stX + 8; tx < stX + stW - 8; tx += 12) {
      rect(ctx, tx, stY + 39, 4, 5, '#d97706');
      rect(ctx, tx + 1, stY + 42, 2, 2, '#fef08a');
    }
    // Glowing Starlight Magic-Circle Floor Seal right beneath RF崔铭哲's feet!
    const pulse = 0.65 + 0.35 * Math.sin(tSec * 2.4);
    drawSoftGlow(ctx, 320, 244, 62, 20, '96,165,250', (hoveredId === 'bardStage' ? 0.36 : 0.24) * pulse, 3);
    fillPixelEllipse(ctx, 320, 244, 48, 14, '#1e1b4b');
    fillPixelEllipse(ctx, 320, 244, 45, 12, '#312e81');
    fillPixelEllipse(ctx, 320, 244, 41, 10, '#1e1b4b');
    rect(ctx, 286, 243, 68, 2, '#fde047');
    rect(ctx, 319, 234, 2, 20, '#fde047');
    // Ornate Wooden Sheet-Music Stand right beside RF崔铭哲 on the stage!
    rect(ctx, 355, 224, 3, 24, '#78350f');
    rect(ctx, 349, 246, 15, 3, '#451a03');
    framedRect(ctx, 344, 210, 25, 15, '#78350f', '#1c0a04');
    rect(ctx, 346, 212, 10, 11, '#fef9c3');
    rect(ctx, 357, 212, 10, 11, '#fef9c3');
    rect(ctx, 348, 215, 6, 1, '#1e3a8a');
    rect(ctx, 348, 219, 6, 1, '#1e3a8a');
    rect(ctx, 359, 215, 6, 1, '#1e3a8a');
    // Brass Stage Footlight Globes glowing warmly along front rim of stage!
    for (const fx of [stX + 16, stX + 46, stX + stW - 46, stX + stW - 16]) {
      drawSoftGlow(ctx, fx, stY + 38, 14, 10, '253,224,71', 0.28, 2);
      rect(ctx, fx - 3, stY + 36, 6, 4, '#b45309');
      rect(ctx, fx - 2, stY + 34, 4, 3, '#fef08a');
      px(ctx, fx, stY + 34, '#ffffff');
    }
    }

    // THREE CRISSCROSSING VOLUMETRIC THEATER SPOTLIGHT CONES BEAMING ONTO CENTER STAGE!
    ctx.save();
    try {
    // Main central warm-gold & sapphire spotlight cone straight down from the chandelier!
    const mainSway = Math.sin(tSec * 0.9) * 8;
    ctx.fillStyle = 'rgba(254, 240, 138, 0.11)';
    ctx.beginPath();
    ctx.moveTo(298, 92);
    ctx.lineTo(342, 92);
    ctx.lineTo(382 + mainSway, 258);
    ctx.lineTo(258 + mainSway, 258);
    ctx.closePath();
    ctx.fill();
    // Left sapphire stage spotlight beam
    ctx.fillStyle = 'rgba(96, 165, 250, 0.085)';
    ctx.beginPath();
    ctx.moveTo(222, 24);
    ctx.lineTo(246, 24);
    ctx.lineTo(364, 256);
    ctx.lineTo(276, 256);
    ctx.closePath();
    ctx.fill();
    // Right emerald healing stage spotlight beam
    ctx.fillStyle = 'rgba(52, 211, 153, 0.085)';
    ctx.beginPath();
    ctx.moveTo(394, 24);
    ctx.lineTo(418, 24);
    ctx.lineTo(364, 256);
    ctx.lineTo(276, 256);
    ctx.closePath();
    ctx.fill();
    } finally {
      ctx.restore();
    }

    // Animated Golden & Emerald Healing Musical Notes rising gracefully from RF's center stage!
    for (let ni = 0; ni < 6; ni++) {
      const phase = (tSec * 0.48 + ni * 0.167) % 1;
      const nx = Math.round(274 + ni * 18 + Math.sin(tSec * 2.2 + ni * 1.1) * 7);
      const ny = Math.round(234 - phase * 96);
      ctx.save();
      try {
      ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.92;
      ctx.fillStyle = ni % 3 === 0 ? '#fde047' : ni % 3 === 1 ? '#34d399' : '#93c5fd';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(ni % 2 === 0 ? '♪' : '♫', nx, ny);
      } finally {
        ctx.restore();
      }
    }
  }

  // =========================================================================
  // 6. GRAND CEILING CRYSTAL & GOLDEN STAR CHANDELIER (超华丽奇幻吊顶灯!)
  // =========================================================================
  {
    const chX = 320;
    const chY = 58;
    // Ornate golden suspension chain & ceiling rose medallion
    framedRect(ctx, chX - 18, 12, 36, 10, '#b45309', '#451a03');
    rect(ctx, chX - 12, 15, 24, 4, '#facc15');
    for (let cy = 22; cy < 42; cy += 4) {
      rect(ctx, chX - 2, cy, 4, 3, cy % 8 === 0 ? '#facc15' : '#d97706');
    }
    // Rich layered golden-sapphire ambient chandelier radiance (ZERO shadowBlur!)
    const chGlow = 0.85 + 0.15 * Math.sin(tSec * 3.1);
    drawSoftGlow(ctx, chX, chY + 6, 98, 52, '253,224,71', 0.22 * chGlow, 3);
    drawSoftGlow(ctx, chX, chY + 12, 54, 36, '96,165,250', 0.24 * chGlow, 3);
    drawSoftGlow(ctx, chX, chY + 8, 28, 22, '255,255,255', 0.26 * chGlow, 2);

    const hdChandelierDrawn = drawModularSpriteCentered(ctx, 'props', 'shop_magic_chandelier', chX, chY + 6, 146, 92);
    if (!hdChandelierDrawn) {
    // Upper brass crown hoop (w=72)
    rect(ctx, chX - 36, chY - 12, 72, 4, '#b45309');
    rect(ctx, chX - 34, chY - 12, 68, 2, '#fef08a');
    // Wide main ornate golden ring (w=128) with curved sweeping brass arms
    rect(ctx, chX - 64, chY + 4, 128, 6, '#92400e');
    rect(ctx, chX - 62, chY + 4, 124, 3, '#facc15');
    rect(ctx, chX - 58, chY + 5, 116, 1, '#fef9c3');
    // Lower crystal-basket tier (w=66)
    rect(ctx, chX - 33, chY + 20, 66, 4, '#b45309');
    rect(ctx, chX - 31, chY + 20, 62, 2, '#facc15');
    // Golden filigree diagonal struts linking tiers
    for (const off of [-48, -22, 22, 48]) {
      rect(ctx, chX + off - 1, chY - 10, 2, 16, '#d97706');
    }
    // 8 Flickering Enchanted Golden Candles perched across both hoops!
    const candleOffsets: ReadonlyArray<[number, number]> = [
      [-60, 4], [-38, 4], [-18, -12], [0, -14], [18, -12], [38, 4], [60, 4],
    ];
    for (let ci = 0; ci < candleOffsets.length; ci++) {
      const [ox, oy] = candleOffsets[ci]!;
      const cx = chX + ox;
      const cy = chY + oy;
      const cf = (flk + ci) % 2;
      rect(ctx, cx - 3, cy - 2, 6, 3, '#d97706'); // brass bobeche saucer
      rect(ctx, cx - 2, cy - 11, 4, 9, '#fef9c3'); // wax pillar
      rect(ctx, cx - 1, cy - 16 - cf, 3, 5 + cf, '#f97316'); // flame outer
      px(ctx, cx, cy - 14, '#ffffff'); // flame bright core
    }
    // Hanging Sparkling Diamond & Sapphire Crystal Prisms beneath rings!
    for (let px0 = -54; px0 <= 54; px0 += 12) {
      const pLen = Math.abs(px0) < 28 ? 14 : 9;
      const sh = Math.sin(tSec * 4.0 + px0) > 0.35;
      rect(ctx, chX + px0, chY + 10, 2, pLen, sh ? '#e0f2fe' : '#60a5fa');
      rect(ctx, chX + px0 - 1, chY + 10 + pLen - 3, 4, 4, sh ? '#ffffff' : '#93c5fd');
    }
    // Central Luminous Starlight Mana Crystal Finial hanging at very bottom!
    fillPixelEllipse(ctx, chX, chY + 32, 8, 11, '#38bdf8');
    fillPixelEllipse(ctx, chX, chY + 32, 5, 8, '#e0f2fe');
    rect(ctx, chX - 1, chY + 26, 2, 12, '#ffffff');
    rect(ctx, chX - 5, chY + 31, 10, 2, '#fef08a');
    }
  }

  // =========================================================================
  // 7. SIX ANIMATED FLYING ENCHANTED SPELLBOOKS FLUTTERING ALL ACROSS THE SHOP!
  // =========================================================================
  const flyingBooks: ReadonlyArray<{
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    spd: number;
    ph: number;
    cover: string;
    glow: string;
  }> = [
    { cx: 148, cy: 102, rx: 44, ry: 18, spd: 0.72, ph: 0.2, cover: '#2563eb', glow: '96,165,250' },
    { cx: 492, cy: 96,  rx: 46, ry: 20, spd: 0.65, ph: 1.8, cover: '#9333ea', glow: '192,132,252' },
    { cx: 238, cy: 62,  rx: 34, ry: 14, spd: 0.85, ph: 3.1, cover: '#dc2626', glow: '251,113,133' },
    { cx: 404, cy: 66,  rx: 36, ry: 15, spd: 0.78, ph: 4.5, cover: '#059669', glow: '52,211,153' },
    { cx: 320, cy: 132, rx: 82, ry: 14, spd: 0.54, ph: 2.4, cover: '#d97706', glow: '253,224,71' },
    { cx: 184, cy: 148, rx: 28, ry: 12, spd: 0.92, ph: 5.3, cover: '#4f46e5', glow: '129,140,248' },
  ];
  for (let bi = 0; bi < flyingBooks.length; bi++) {
    const fb = flyingBooks[bi]!;
    const ang = tSec * fb.spd + fb.ph;
    const bx = Math.round(fb.cx + Math.cos(ang) * fb.rx);
    const by = Math.round(fb.cy + Math.sin(ang * 2) * fb.ry); // graceful figure-8 glide!
    const flap = Math.round(Math.sin(tSec * 6.4 + bi * 1.7) * 3.2);

    // Trailing glittering stardust sparkles behind each flying spellbook
    for (let tr = 1; tr <= 2; tr++) {
      const tx = Math.round(fb.cx + Math.cos(ang - tr * 0.24) * fb.rx);
      const ty = Math.round(fb.cy + Math.sin((ang - tr * 0.24) * 2) * fb.ry);
      rect(ctx, tx, ty, tr === 1 ? 2 : 1, tr === 1 ? 2 : 1, tr === 1 ? '#fef08a' : '#93c5fd');
    }
    drawSoftGlow(ctx, bx, by, 16, 12, fb.glow, 0.26, 2);
    if (drawModularSpriteCentered(ctx, 'props', 'shop_magic_flying_book', bx, by + flap * 0.4, 28, 24)) {
      continue;
    }
    // Spine
    rect(ctx, bx - 1, by - 2, 3, 7, fb.cover);
    rect(ctx, bx, by - 1, 1, 5, '#facc15');
    // Left fluttering wing-page + cover
    rect(ctx, bx - 11, by - 3 - flap, 10, 5, fb.cover);
    rect(ctx, bx - 10, by - 4 - flap, 9, 4, '#fef3c7');
    rect(ctx, bx - 8, by - 2 - flap, 5, 1, '#3b82f6');
    // Right fluttering wing-page + cover
    rect(ctx, bx + 2, by - 3 - flap, 10, 5, fb.cover);
    rect(ctx, bx + 2, by - 4 - flap, 9, 4, '#fef3c7');
    rect(ctx, bx + 4, by - 2 - flap, 5, 1, '#3b82f6');
  }

  // =========================================================================
  // 8. FRONT MOONLIT WELCOME EXIT MAT (`exitDoor`)
  // =========================================================================
  framedRect(ctx, 274, 326, 92, 26, '#1e1b4b', '#090b1a');
  rect(ctx, 278, 330, 84, 18, '#312e81');
  rect(ctx, 278, 330, 84, 2, '#facc15');
  rect(ctx, 278, 346, 84, 2, '#facc15');
  rect(ctx, 316, 336, 8, 6, '#fef08a');
  if (hoveredId === 'exitDoor') {
    drawSoftGlow(ctx, 320, 338, 56, 22, '74,222,128', 0.32, 2);
  }
}

function drawTavernPatron(
  ctx: CanvasRenderingContext2D,
  patron: TavernDynamicPatron,
  timeMs: number,
  hovered: boolean,
  suppressNameplate = false
): void {
  // Ground contact shadow
  ctx.fillStyle = 'rgba(18, 12, 8, 0.34)';
  ctx.fillRect(Math.round(patron.x - 11), Math.round(patron.y - 2), 22, 4);
  ctx.fillRect(Math.round(patron.x - 9), Math.round(patron.y - 3), 18, 6);

  if (hovered) {
    drawSoftGlow(ctx, patron.x, patron.y - 20, 22, 26, '45,212,191', 0.28, 2);
  }

  // Prefer single dedicated semantic action pose (`sit_a` / `hold_item`) with gentle idle breathing if available
  const actionPose = resolveTavernPatronActionPose(patron.pose);
  const drewAction =
    actionPose !== null &&
    drawNb3ActionPose(ctx, patron.nb3SpriteId, actionPose, patron.x, patron.y + 1, {
      facing: patron.facing,
      drawShadow: false,
      timeMs,
    });

  if (!drewAction) {
    drawNb3Sprite(ctx, patron.nb3SpriteId, patron.x, patron.y + 1, {
      facing: patron.facing,
      moving: false,
      timeMs,
      drawShadow: false,
      entityKey: `tavern_${patron.id}`,
    });
  }

  // Tiny frothy pixel beer mug / cider cup floating gently beside drinking patrons who don't already have hold_item action
  if (patron.pose === 'hold_item' && !drewAction) {
    const dir = patron.facing === 'right' ? 1 : -1;
    const mx = Math.round(patron.x + dir * 11);
    const my = Math.round(patron.y - 17 + (Math.floor(timeMs / 460) % 2 === 1 ? -1 : 0));
    rect(ctx, mx - 2, my - 3, 5, 6, '#3b1e0a');
    rect(ctx, mx - 1, my - 2, 3, 4, '#f59e0b');
    rect(ctx, mx - 1, my - 3, 3, 2, '#fef9c3');
  }

  // Compact floating wooden nameplate below feet (suppressed when overhead interaction prompt is active)
  if (!suppressNameplate) {
    const label = patron.shortName;
    ctx.save();
    try {
    ctx.globalAlpha = hovered ? 0.96 : 0.78;
    ctx.font = hovered
      ? 'bold 6.2px "Microsoft YaHei", "PingFang SC", sans-serif'
      : 'bold 5.5px "Microsoft YaHei", "PingFang SC", sans-serif';
    const tw = measureInteriorLabelWidth(ctx, label);
    const pw = tw + 6;
    const ph = 8.5;
    const px0 = Math.round(patron.x - pw / 2);
    const py0 = Math.round(patron.y + 3);
    ctx.fillStyle = 'rgba(18, 13, 10, 0.78)';
    ctx.fillRect(px0, py0, pw, ph);
    const borderCol = hovered ? '#fde047' : patron.accent;
    ctx.fillStyle = borderCol;
    ctx.fillRect(px0, py0, pw, 0.8);
    ctx.fillRect(px0, py0 + ph - 0.8, pw, 0.8);
    ctx.fillRect(px0, py0, 0.8, ph);
    ctx.fillRect(px0 + pw - 0.8, py0, 0.8, ph);
    ctx.fillStyle = '#fef9c3';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, px0 + 3, py0 + ph / 2 + 0.4);
    } finally {
      ctx.restore();
    }
  }
}

function drawTavernInteriorScene(
  ctx: CanvasRenderingContext2D,
  tSec: number,
  skyMode: SkyMode,
  hoveredId: string | null
): void {
  const W = INTERIOR_W;
  const H = INTERIOR_H;
  const wallY = 224;
  const fireTick = Math.floor(tSec * 8);
  const candleFlicker = 0.85 + Math.sin(tSec * 6.2) * 0.12;

  // =========================================================================
  // 1. RICH HALF-TIMBERED TAVERN BACK WALL, STONE WAINSCOTING & OAK BEAMS
  // =========================================================================
  rect(ctx, 0, 0, W, wallY, '#2b1b12');
  // Warm amber plaster panels between heavy oak posts
  rect(ctx, 20, 42, W - 40, wallY - 42, '#4a3122');
  for (let py = 46; py < wallY; py += 14) {
    rect(ctx, 20, py, W - 40, 1, '#3d261a');
  }
  // Stone-and-oak wainscoting along lower wall
  framedRect(ctx, 18, 178, W - 36, 46, '#362116', '#1c0f08');
  for (let wx = 26; wx < W - 26; wx += 22) {
    rect(ctx, wx, 184, 18, 34, '#472c1d');
    rect(ctx, wx + 1, 184, 16, 2, '#6b4226');
  }
  // Vaulted ceiling rafters + vertical oak structural pillars
  rect(ctx, 0, 0, W, 38, '#1f120b');
  for (let rx = 24; rx < W; rx += 84) {
    rect(ctx, rx, 0, 12, 42, '#3b2113');
    rect(ctx, rx + 2, 0, 3, 40, '#5c3317');
  }
  framedRect(ctx, 0, 36, W, 10, '#5c3317', '#1a0e08');
  rect(ctx, 0, 38, W, 2, '#92400e');
  const pillarXs = [14, 138, 382, 484, W - 26];
  for (const px0 of pillarXs) {
    framedRect(ctx, px0, 42, 12, wallY - 42, '#5c3317', '#1c0f08');
    rect(ctx, px0 + 3, 44, 3, wallY - 46, '#7c4724');
  }

  // Hanging Wind-Chime Ribbons swaying under rafters (Windwhisper signature!)
  const chimeXs = [184, 340, 440, 560];
  for (let ci = 0; ci < chimeXs.length; ci++) {
    const cx0 = chimeXs[ci]!;
    const sway = Math.round(Math.sin(tSec * 2.1 + ci * 1.4) * 2);
    rect(ctx, cx0, 46, 1, 8, '#94a3b8');
    rect(ctx, cx0 - 3, 54, 7, 5, '#0d9488');
    rect(ctx, cx0 - 2, 55, 5, 2, '#5eead4');
    rect(ctx, cx0 + sway, 59, 2, 11, ci % 2 === 0 ? '#38bdf8' : '#fde047');
  }

  // =========================================================================
  // 2. WARM OAK PLANK FLOOR & WOVEN EMERALD-GOLD TAPESTRY RUNNER RUG
  // =========================================================================
  rect(ctx, 0, wallY, W, H - wallY, '#5b3922');
  for (let fy = wallY; fy < H; fy += 12) {
    rect(ctx, 0, fy, W, 1, '#3b2213');
    rect(ctx, 0, fy + 1, W, 2, '#6e472b');
    const stagger = ((fy / 12) % 2) * 26;
    for (let fx = stagger; fx < W; fx += 52) {
      rect(ctx, fx, fy, 1, 12, '#3b2213');
      if (hash2d(fx, fy) > 0.72) {
        rect(ctx, fx + 4, fy + 5, 10, 1, '#7c5132');
      }
    }
  }
  // Ornate woven emerald-and-gold wind-emblem tavern carpet
  framedRect(ctx, 188, 256, 264, 62, '#134e4a', '#042f2e');
  rect(ctx, 194, 262, 252, 50, '#0f766e');
  rect(ctx, 198, 266, 244, 42, '#115e59');
  // Gold diamond border weave on rug
  for (let rx = 202; rx < 438; rx += 12) {
    rect(ctx, rx, 263, 4, 2, '#facc15');
    rect(ctx, rx, 309, 4, 2, '#facc15');
  }
  // Center gold wind-compass crest woven into carpet
  rect(ctx, 314, 276, 12, 22, '#0d9488');
  rect(ctx, 309, 281, 22, 12, '#0d9488');
  rect(ctx, 317, 282, 6, 10, '#fde047');
  rect(ctx, 315, 284, 10, 6, '#fde047');

  // =========================================================================
  // 3. LEFT GRAND STONE HEARTH FIREPLACE (`tavernHearth`, x: 30..134)
  // =========================================================================
  const hdTavernHearth = drawModularSpriteBottom(ctx, 'props', 'shop_tavern_hearth', 82, 232, 128, 174);
  if (hdTavernHearth) {
    drawSoftGlow(ctx, 82, 206, 68, 44, '251,146,60', 0.34 * candleFlicker, 3);
    for (let e = 0; e < 3; e++) {
      const ep = ((tSec * 0.9) + e * 0.35) % 1;
      rect(ctx, Math.round(70 + e * 12 + Math.sin(ep * 6) * 3), Math.round(200 - ep * 24), 2, 2, '#fde047');
    }
  } else {
  // Chimney breast rising to ceiling
  framedRect(ctx, 44, 42, 76, 102, '#475569', '#1e293b');
  for (let sy = 50; sy < 140; sy += 12) {
    rect(ctx, 46, sy, 72, 1, '#334155');
    for (let sx = 54 + ((sy / 12) % 2) * 14; sx < 114; sx += 24) {
      rect(ctx, sx, sy, 1, 12, '#334155');
    }
  }
  // Hanging wind-dragon emblem plaque over chimney
  framedRect(ctx, 64, 72, 36, 26, '#0f2933', '#042f2e');
  rect(ctx, 68, 76, 28, 18, '#134e4a');
  rect(ctx, 76, 80, 12, 10, '#38bdf8');
  rect(ctx, 79, 82, 6, 6, '#fef08a');
  // Thick oak mantel shelf topped with flickering candles & glowing wind bottle
  framedRect(ctx, 30, 140, 104, 12, '#78350f', '#1c0f08');
  rect(ctx, 34, 142, 96, 3, '#b45309');
  // Glowing cyan wind-crystal lantern + brass goblet on mantel
  rect(ctx, 42, 126, 10, 14, '#0f172a');
  rect(ctx, 44, 128, 6, 10, '#38bdf8');
  rect(ctx, 46, 130, 2, 6, '#e0f2fe');
  drawSoftGlow(ctx, 47, 133, 18, 16, '56,189,248', 0.25, 2);
  rect(ctx, 108, 128, 8, 12, '#f59e0b');
  rect(ctx, 110, 124, 4, 4, '#fef08a');
  // Stone hearth surround & crackling fire pit
  framedRect(ctx, 34, 152, 96, 76, '#64748b', '#1e293b');
  rect(ctx, 48, 170, 68, 52, '#0f0a08');
  // Crackling animated pixel logs & multi-tone flames
  rect(ctx, 56, 212, 52, 7, '#5c3317');
  rect(ctx, 60, 208, 44, 6, '#78350f');
  drawSoftGlow(ctx, 82, 206, 68, 44, '251,146,60', 0.34 * candleFlicker, 3);
  const f1 = (fireTick % 3) * 2;
  const f2 = ((fireTick + 1) % 3) * 2;
  rect(ctx, 62, 194 - f1, 40, 18 + f1, '#ea580c');
  rect(ctx, 68, 188 - f2, 28, 22 + f2, '#f97316');
  rect(ctx, 74, 192 - f1, 16, 16 + f1, '#facc15');
  rect(ctx, 78, 198, 8, 9, '#fef9c3');
  // Hanging iron stew kettle over fire
  rect(ctx, 81, 170, 2, 14, '#334155');
  framedRect(ctx, 72, 182, 20, 12, '#1e293b', '#09090b');
  rect(ctx, 75, 184, 6, 3, '#64748b');
  // Rising orange fire embers
  for (let e = 0; e < 3; e++) {
    const ep = ((tSec * 0.9) + e * 0.35) % 1;
    rect(ctx, Math.round(70 + e * 12 + Math.sin(ep * 6) * 3), Math.round(200 - ep * 24), 2, 2, '#fde047');
  }
  }
  if (hoveredId === 'tavernHearth') {
    drawSoftGlow(ctx, 82, 194, 58, 48, '251,146,60', 0.3, 2);
  }

  // =========================================================================
  // 4. CENTER-LEFT ORNATE OAK BAR & 3-TIER GLOWING LIQUOR GALLERY (`tavernBar`)
  // =========================================================================
  const hdTavernBar = drawModularSpriteBottom(ctx, 'props', 'shop_tavern_bar', 264, 246, 234, 188);
  if (!hdTavernBar) {
  // Illuminated wooden bottle cabinet recessed into back wall (x: 156..374, y: 66..182)
  framedRect(ctx, 156, 66, 218, 114, '#3b1e0a', '#160b05');
  rect(ctx, 162, 72, 206, 102, '#271409');
  // Warm golden under-shelf cabinet glow
  drawSoftGlow(ctx, 265, 122, 104, 52, '251,191,36', 0.18, 2);
  const bottleColors = ['#f59e0b', '#10b981', '#38bdf8', '#ef4444', '#a855f7', '#fbbf24', '#14b8a6', '#ec4899'];
  for (let shelf = 0; shelf < 3; shelf++) {
    const sy = 102 + shelf * 32;
    rect(ctx, 162, sy, 206, 5, '#78350f');
    rect(ctx, 162, sy, 206, 1, '#b45309');
    for (let bx = 170; bx < 356; bx += 14) {
      const col = bottleColors[(bx + shelf * 3) % bottleColors.length]!;
      const bh = 14 + ((bx + shelf) % 3) * 3;
      rect(ctx, bx, sy - bh, 8, bh, col);
      rect(ctx, bx + 2, sy - bh - 4, 4, 4, col);
      rect(ctx, bx + 2, sy - bh - 6, 4, 2, '#d97706'); // cork
      rect(ctx, bx + 1, sy - bh + 2, 2, bh - 4, '#ffffff'); // glossy specular
    }
  }
  // Ornate carved "风语酒馆" brass bar crest above shelves
  framedRect(ctx, 214, 50, 102, 18, '#0f2933', '#042f2e');
  rect(ctx, 217, 53, 96, 12, '#134e4a');
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 9px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦ 风语佳酿吧台 ✦', 265, 62);
  ctx.textAlign = 'left';

  // Stacked oak ale casks/barrels tucked behind bar right
  framedRect(ctx, 326, 174, 42, 30, '#78350f', '#1c0f08');
  rect(ctx, 334, 174, 3, 30, '#475569');
  rect(ctx, 356, 174, 3, 30, '#475569');
  rect(ctx, 366, 188, 6, 4, '#f59e0b'); // brass tap spout

  // Long Polished Mahogany Tavern Bar Counter (x: 152..376, y: 196..244)
  framedRect(ctx, 152, 202, 224, 42, '#6b3a1e', '#1c0f08');
  for (let px0 = 160; px0 < 368; px0 += 26) {
    framedRect(ctx, px0, 210, 20, 26, '#542c15', '#2a1409');
    rect(ctx, px0 + 2, 212, 16, 2, '#854d0e');
  }
  // Glossy bar countertop + brass foot rail
  framedRect(ctx, 148, 194, 232, 10, '#9a5b2c', '#1c0f08');
  rect(ctx, 152, 196, 224, 3, '#d98a4a');
  rect(ctx, 154, 240, 220, 3, '#f59e0b');
  // Frothy pixel beer steins & wind-mint cocktails sitting along the bar!
  const mugXs = [178, 222, 286, 336];
  for (let mi = 0; mi < mugXs.length; mi++) {
    const mx = mugXs[mi]!;
    rect(ctx, mx, 185, 8, 9, mi % 2 === 0 ? '#f59e0b' : '#2dd4bf');
    rect(ctx, mx, 183, 8, 3, '#fefce8'); // foam head
    rect(ctx, mx + 8, 187, 2, 5, '#78350f'); // handle
  }
  // 4 Wooden bar stools tucked along front of bar
  for (const sx of [186, 224, 256, 292]) {
    rect(ctx, sx - 6, 244, 12, 4, '#9a5b2c');
    rect(ctx, sx - 5, 248, 2, 7, '#5c3317');
    rect(ctx, sx + 3, 248, 2, 7, '#5c3317');
  }
  }
  if (hoveredId === 'tavernBar') {
    drawSoftGlow(ctx, 264, 212, 118, 34, '245,158,11', 0.28, 2);
  }

  // =========================================================================
  // 5. ARCHED LIVE-SKY STAINED-GLASS TAVERN BAY WINDOW (x: 398..478, y: 74..174)
  // =========================================================================
  framedRect(ctx, 398, 74, 80, 98, '#3b1e0a', '#160b05');
  const winBg =
    skyMode === 'night' ? '#0f172a' : skyMode === 'sunset' ? '#c2410c' : '#38bdf8';
  const winLo =
    skyMode === 'night' ? '#1e293b' : skyMode === 'sunset' ? '#fb923c' : '#bae6fd';
  rect(ctx, 404, 80, 68, 86, winBg);
  rect(ctx, 404, 128, 68, 38, winLo);
  if (skyMode === 'night') {
    rect(ctx, 416, 94, 2, 2, '#fef08a');
    rect(ctx, 444, 88, 2, 2, '#e0f2fe');
    rect(ctx, 458, 106, 2, 2, '#fef08a');
    // Glowing market lantern silhouette outside window
    rect(ctx, 424, 136, 8, 10, '#ef4444');
    rect(ctx, 426, 138, 4, 6, '#fde047');
    rect(ctx, 450, 140, 8, 10, '#f59e0b');
    rect(ctx, 452, 142, 4, 6, '#fef9c3');
  } else {
    const cxCloud = Math.round(410 + ((tSec * 4) % 44));
    rect(ctx, cxCloud, 98, 16, 6, '#ffffff');
    rect(ctx, cxCloud + 3, 94, 10, 4, '#ffffff');
  }
  // Stained-glass cyan wind crest & dark mullions
  rect(ctx, 437, 80, 2, 86, '#3b1e0a');
  rect(ctx, 404, 122, 68, 2, '#3b1e0a');
  rect(ctx, 430, 86, 16, 14, '#2dd4bf');
  rect(ctx, 434, 89, 8, 8, '#fef08a');
  // Crimson velvet drapes flanking window
  rect(ctx, 396, 74, 10, 96, '#7f1d1d');
  rect(ctx, 400, 74, 3, 96, '#b91c1c');
  rect(ctx, 470, 74, 10, 96, '#7f1d1d');
  rect(ctx, 474, 74, 3, 96, '#b91c1c');

  // =========================================================================
  // 6. RIGHT GRAND ADVENTURER COMMISSION / BOUNTY BOARD (`tavernBoard`, x: 498..606)
  // =========================================================================
  const hdBountyBoard = drawModularSpriteBottom(ctx, 'props', 'shop_tavern_bounty_board', 552, 212, 126, 146);
  if (!hdBountyBoard) {
  framedRect(ctx, 498, 72, 108, 114, '#5c3317', '#1c0f08');
  rect(ctx, 504, 78, 96, 102, '#854d0e');
  rect(ctx, 506, 80, 92, 98, '#713f12');
  // Carved cyan wind-dragon banner header
  framedRect(ctx, 512, 64, 80, 16, '#0f2933', '#042f2e');
  rect(ctx, 515, 67, 74, 10, '#134e4a');
  ctx.fillStyle = '#5eead4';
  ctx.font = 'bold 8px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('委托悬赏板', 552, 75);
  ctx.textAlign = 'left';
  // 7 Wax-sealed parchment commission posters pinned neatly across the corkboard!
  const notices = [
    { x: 510, y: 86, w: 24, h: 30, seal: '#ef4444', col: '#fef3c7' },
    { x: 538, y: 88, w: 26, h: 32, seal: '#38bdf8', col: '#fffbeb' },
    { x: 568, y: 85, w: 24, h: 28, seal: '#facc15', col: '#fef9c3' },
    { x: 512, y: 122, w: 22, h: 28, seal: '#22c55e', col: '#fde68a' },
    { x: 538, y: 126, w: 28, h: 30, seal: '#a855f7', col: '#fef3c7' },
    { x: 570, y: 120, w: 24, h: 32, seal: '#ef4444', col: '#fffbeb' },
  ];
  for (const n of notices) {
    rect(ctx, n.x, n.y, n.w, n.h, n.col);
    rect(ctx, n.x, n.y + n.h - 1, n.w, 1, '#92400e');
    // Tiny written ink lines + colored wax seal pin
    rect(ctx, n.x + 3, n.y + 8, n.w - 6, 2, '#78350f');
    rect(ctx, n.x + 3, n.y + 13, n.w - 8, 1, '#92400e');
    rect(ctx, n.x + 3, n.y + 17, n.w - 6, 1, '#92400e');
    rect(ctx, n.x + Math.floor(n.w / 2) - 2, n.y + 2, 4, 4, n.seal);
  }
  // Crossed adventurer sword & wind-staff resting on wall rack beneath board (Lingxun weapon-master nod!)
  rect(ctx, 514, 192, 76, 4, '#5c3317');
  rect(ctx, 520, 196, 64, 3, '#cbd5e1'); // broadsword blade
  rect(ctx, 576, 193, 4, 9, '#facc15'); // crossguard
  rect(ctx, 520, 206, 62, 3, '#0d9488'); // wind-mage staff
  rect(ctx, 516, 204, 6, 7, '#38bdf8'); // glowing cyan wind gem
  }
  if (hoveredId === 'tavernBoard') {
    drawSoftGlow(ctx, 552, 134, 64, 62, '45,212,191', 0.3, 2);
  }

  // =========================================================================
  // 7. TWIN GRAND WROUGHT-IRON WHEEL CHANDELIERS (Warm Golden Ambient Cones!)
  // =========================================================================
  const chandXs = [210, 430];
  for (const chX of chandXs) {
    // Hanging iron chains from vaulted rafters
    rect(ctx, chX - 1, 22, 2, 32, '#1e293b');
    rect(ctx, chX - 24, 52, 48, 5, '#334155');
    rect(ctx, chX - 22, 53, 44, 2, '#64748b');
    drawSoftGlow(ctx, chX, 60, 74, 46, '253,224,71', 0.22 * candleFlicker, 3);
    // 5 flickering beeswax candles per wheel
    for (let k = -2; k <= 2; k++) {
      const cx0 = chX + k * 10;
      rect(ctx, cx0 - 1, 44, 3, 8, '#fefce8');
      const fl = (fireTick + Math.abs(k)) % 2;
      rect(ctx, cx0 - 1, 39 - fl, 3, 4 + fl, '#f59e0b');
      px(ctx, cx0, 41, '#ffffff');
    }
  }

  // =========================================================================
  // 8. TWO FOREGROUND CANDLELIT OAK TABLES WITH MUGS & STOOLS (`tavernTable`)
  // =========================================================================
  const tables = [
    { x: 108, y: 278, highlight: false },
    { x: 368, y: 278, highlight: hoveredId === 'tavernTable' },
  ];
  for (const tb of tables) {
    // Shadow
    ctx.fillStyle = 'rgba(18, 12, 8, 0.32)';
    ctx.fillRect(tb.x - 2, tb.y + 24, 50, 6);
    if (drawModularSpriteBottom(ctx, 'props', 'shop_tavern_table', tb.x + 23, tb.y + 30, 58, 54)) {
      drawSoftGlow(ctx, tb.x + 23, tb.y - 4, 24, 16, '253,224,71', 0.25 * candleFlicker, 2);
      if (tb.highlight) {
        drawSoftGlow(ctx, tb.x + 23, tb.y + 8, 38, 24, '253,224,71', 0.3, 2);
      }
      continue;
    }
    // Heavy oak legs
    rect(ctx, tb.x + 6, tb.y + 14, 6, 14, '#451a03');
    rect(ctx, tb.x + 34, tb.y + 14, 6, 14, '#451a03');
    // Polished round-corner oak tabletop
    framedRect(ctx, tb.x, tb.y, 46, 16, '#854d0e', '#1c0f08');
    rect(ctx, tb.x + 2, tb.y + 2, 42, 4, '#b45309');
    // Frothy beer steins + flickering brass tabletop candle
    rect(ctx, tb.x + 8, tb.y - 5, 6, 8, '#f59e0b');
    rect(ctx, tb.x + 8, tb.y - 7, 6, 3, '#fefce8');
    rect(ctx, tb.x + 30, tb.y - 4, 6, 7, '#2dd4bf');
    rect(ctx, tb.x + 30, tb.y - 6, 6, 2, '#fefce8');
    rect(ctx, tb.x + 21, tb.y - 4, 4, 6, '#fefce8');
    rect(ctx, tb.x + 22, tb.y - 7, 2, 3, '#fde047');
    drawSoftGlow(ctx, tb.x + 23, tb.y - 4, 24, 16, '253,224,71', 0.25 * candleFlicker, 2);
    if (tb.highlight) {
      drawSoftGlow(ctx, tb.x + 23, tb.y + 8, 38, 24, '253,224,71', 0.3, 2);
    }
  }

  // =========================================================================
  // 9. WARM WELCOME EXIT MAT (`exitDoor`)
  // =========================================================================
  framedRect(ctx, 274, 326, 92, 26, '#3b1e0a', '#160b05');
  rect(ctx, 278, 330, 84, 18, '#0f766e');
  rect(ctx, 278, 330, 84, 2, '#facc15');
  rect(ctx, 278, 346, 84, 2, '#facc15');
  rect(ctx, 316, 336, 8, 6, '#fef08a');
  if (hoveredId === 'exitDoor') {
    drawSoftGlow(ctx, 320, 338, 56, 22, '74,222,128', 0.32, 2);
  }
}

function drawSchoolChalkFox(
  ctx: CanvasRenderingContext2D,
  fx: number,
  fy: number,
  drawn: boolean
): void {
  ctx.save();
  try {
  ctx.strokeStyle = drawn ? '#fef08a' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = drawn ? 1.4 : 1;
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
  if (drawn) {
    rect(ctx, fx - 5, fy - 3, 2, 2, '#fef08a');
    rect(ctx, fx + 3, fy - 3, 2, 2, '#fef08a');
    px(ctx, fx, fy + 2, '#fda4af');
  }
  } finally {
    ctx.restore();
  }
}

const tavernGachaGlowCache = new WeakMap<CanvasRenderingContext2D, CanvasGradient>();

function getTavernGachaGlowGradient(ctx: CanvasRenderingContext2D): CanvasGradient {
  let grad = tavernGachaGlowCache.get(ctx);
  if (!grad) {
    grad = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
    grad.addColorStop(0, 'rgba(254, 240, 138, 1)');
    grad.addColorStop(0.55, 'rgba(251, 191, 36, 0.42)');
    grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    tavernGachaGlowCache.set(ctx, grad);
  }
  return grad;
}

export function renderBuildingInteriorScene(
  ctx: CanvasRenderingContext2D,
  params: BuildingInteriorRenderParams
): void {
  const {
    buildingId,
    timeMs: rawTimeMs,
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
    tavernPatrons = [],
    absentInteriorNpcs,
    suppressNpcNameplateId = null,
  } = params;
  const timeMs = Number.isFinite(rawTimeMs) ? Math.max(0, rawTimeMs) : 0;

  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;
  const fxTimeMs = isPixelcoreReducedMotion() ? 0 : timeMs;
  const fxTSec = fxTimeMs / 1000;

  // 1. Draw HD remastered backdrop if installed, otherwise bespoke procedural interior architecture
  const hdBuildingDrawn = drawHdSceneBackdrop(
    ctx,
    (`building_${buildingId}`) as HdSceneId,
    INTERIOR_W,
    INTERIOR_H,
    skyMode,
    { isIndoor: true }
  );
  if (hdBuildingDrawn) {
    drawHdSceneLiveMotion(ctx, (`building_${buildingId}`) as HdSceneId, fxTimeMs, skyMode);
    // Restore live animated farm animals cleanly inside the HD Barn stalls & nest boxes
    if (buildingId === 'barn') {
      const cowBob = Math.round(Math.sin(fxTSec * 2.1) * 1);
      const sheepBounce = Math.abs(Math.round(Math.sin(fxTSec * 3.4) * 2));
      const henBob = Math.round(Math.sin(fxTSec * 5.0) * 1);
      const sheepBaseY = 203;
      drawProceduralBarnCow(ctx, 224, 198 + cowBob, fxTSec);
      drawProceduralBarnSheep(ctx, 326, sheepBaseY - sheepBounce, fxTSec, sheepBaseY);
      // Re-stamp foreground HD wooden stall fence rails & 5 vertical posts so cow & sheep stand cleanly behind them
      const barnImg = getLoadedHdSceneImage('building_barn');
      if (barnImg) {
        const sxScale = barnImg.naturalWidth / INTERIOR_W;
        const syScale = barnImg.naturalHeight / INTERIOR_H;
        const indoorGlaze =
          skyMode === 'sunset'
            ? 'rgba(251, 146, 60, 0.09)'
            : skyMode === 'night'
              ? 'rgba(15, 23, 62, 0.14)'
              : null;
        const stampFenceRect = (x: number, y: number, w: number, h: number) => {
          ctx.drawImage(
            barnImg,
            Math.round(x * sxScale),
            Math.round(y * syScale),
            Math.round(w * sxScale),
            Math.round(h * syScale),
            x,
            y,
            w,
            h
          );
          if (indoorGlaze) {
            ctx.fillStyle = indoorGlaze;
            ctx.fillRect(x, y, w, h);
          }
        };
        stampFenceRect(148, 168, 208, 8);
        stampFenceRect(148, 191, 208, 8);
        const fencePostXs = [149, 199, 249, 299, 348] as const;
        for (let i = 0; i < fencePostXs.length; i++) {
          stampFenceRect(fencePostXs[i], 146, 7, 72);
        }
      }
      drawProceduralBarnHen(ctx, 472, 158 + henBob);
    }
    if (buildingId === 'school_interior' && chalkFoxDrawn) {
      drawSchoolChalkFox(ctx, 368, 142, true);
    }
  } else {
    switch (buildingId) {
      case 'barn':
        drawBarnScene(ctx, fxTSec, skyMode, hoveredId);
        break;
      case 'windmill':
        drawWindmillScene(ctx, fxTSec, skyMode, hoveredId);
        break;
      case 'school_interior':
        drawSchoolInteriorScene(ctx, fxTSec, skyMode, hoveredId, chalkFoxDrawn);
        break;
      case 'zhaosheng_interior':
        drawZhaoshengInteriorScene(ctx, fxTSec, skyMode, hoveredId);
        break;
      case 'seaside_cafe':
        drawSeasideCafeScene(ctx, fxTSec, skyMode, hoveredId);
        break;
      case 'lighthouse_interior':
        drawLighthouseInteriorScene(ctx, fxTSec, skyMode, hoveredId);
        break;
      case 'fortress_interior':
        drawFortressInteriorScene(ctx, fxTSec, skyMode, hoveredId);
        break;
      case 'ramen_interior':
        drawRamenInteriorScene(ctx, fxTSec, skyMode, hoveredId);
        break;
      case 'magic_shop_interior':
        drawMagicShopInteriorScene(ctx, fxTSec, skyMode, hoveredId);
        break;
      case 'tavern_interior':
        drawTavernInteriorScene(ctx, fxTSec, skyMode, hoveredId);
        break;
    }
  }

  // 2. Depth-sort player, companion pet, interior-exclusive NPCs, living tavern patrons, and foreground props by foot Y!
  // Strictly honor `absentInteriorNpcs` and player-species deduplication so an NPC NEVER clones the player or duplicates across rooms!
  const playerCloneNpcId = getInteriorPlayerCloneNpcId(character.species);
  const npcs = BUILDING_INTERIOR_NPCS[buildingId].filter(
    (npc) => !absentInteriorNpcs?.has(npc.id) && npc.id !== playerCloneNpcId
  );
  const drawables: Array<{ y: number; draw: () => void }> = [];
  const postActorOverlays: Array<() => void> = [];

  // Windwhisper Tavern Corner: Physical Vintage Lucky Gachapon Machine standing beneath the moonlit window!
  // Depth-sorted at y=242 so players/pets/patrons standing at 228 <= y < 242 properly walk behind the machine.
  if (buildingId === 'tavern_interior') {
    const gx = 439;
    const gBottomY = 242;
    const gHovered = hoveredId === 'tavernGacha';
    const lanternPulse = 0.55 + 0.45 * Math.sin(fxTSec * 3.1);

    drawables.push({
      y: 242,
      draw: () => {
        ctx.save();
        try {
          // Warm grounded oak floor shadow directly under the claw feet
          ctx.fillStyle = 'rgba(18, 9, 4, 0.48)';
          ctx.beginPath();
          ctx.ellipse(gx, gBottomY - 1, 20, 5, 0, 0, Math.PI * 2);
          ctx.fill();

          // Subtle warm golden aura behind the top brass lantern & marquee bulbs (cached unit radial gradient, zero per-frame allocs)
          const glowRadius = gHovered ? 30 : 22;
          ctx.save();
          try {
            ctx.translate(gx, gBottomY - 68);
            ctx.scale(glowRadius, glowRadius);
            ctx.globalAlpha = gHovered ? 0.42 : 0.24 * lanternPulse;
            ctx.fillStyle = getTavernGachaGlowGradient(ctx);
            ctx.beginPath();
            ctx.arc(0, 0, 1, 0, Math.PI * 2);
            ctx.fill();
          } finally {
            ctx.restore();
          }

          // Draw the crisp chroma-keyed HD pixel Gachapon Machine prop (101x240 aspect -> 36x84 fits beneath moon window)
          const gachaDrawn = drawModularSpriteBottom(ctx, 'props', 'prop_tavern_gachapon', gx, gBottomY, 38, 84);
          if (!gachaDrawn) {
            // Crisp pixel fallback while the WebP finishes loading on very first frame
            rect(ctx, gx - 14, gBottomY - 40, 28, 38, '#b91c1c');
            rect(ctx, gx - 12, gBottomY - 68, 24, 28, '#bae6fd');
            rect(ctx, gx - 10, gBottomY - 74, 20, 6, '#f59e0b');
          }

          // Subtle twinkling sparkle on the glass dome so players spot it effortlessly
          if (lanternPulse > 0.72 || gHovered) {
            const spA = gHovered ? 0.92 : (lanternPulse - 0.72) * 2.4;
            const sx = gx - 7;
            const sy = gBottomY - 58;
            ctx.fillStyle = `rgba(255, 253, 224, ${Math.min(0.95, spA).toFixed(2)})`;
            ctx.fillRect(sx - 2, sy, 5, 1);
            ctx.fillRect(sx, sy - 2, 1, 5);
          }
        } finally {
          ctx.restore();
        }
      },
    });
  }

  for (const npc of npcs) {
    drawables.push({
      y: npc.y,
      draw: () =>
        drawInteriorNpc(
          ctx,
          npc,
          fxTimeMs,
          hoveredId === npc.id,
          suppressNpcNameplateId === npc.id
        ),
    });
  }

  if ((buildingId === 'tavern_interior' || buildingId === 'ramen_interior') && tavernPatrons.length > 0) {
    for (const patron of tavernPatrons) {
      drawables.push({
        y: patron.y,
        draw: () =>
          drawTavernPatron(
            ctx,
            patron,
            fxTimeMs,
            hoveredId === patron.id,
            suppressNpcNameplateId === patron.id
          ),
      });
    }
  }

  drawables.push({
    y: petY,
    draw: () => {
      drawWorldPet(ctx, petX, petY, pet, petFacing, petState, timeMs);
      if (petBubbleText) {
        postActorOverlays.push(() =>
          drawPetSpeechBubble(ctx, petX, petY, petBubbleText, timeMs, true)
        );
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
        postActorOverlays.push(() =>
          drawPlayerEmote(ctx, ax, ay, activeEmote, timeMs)
        );
      }
    },
  });

  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) {
    d.draw();
  }
  for (const overlay of postActorOverlays) {
    overlay();
  }
  } finally {
    ctx.restore();
  }
}
