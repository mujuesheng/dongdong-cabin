/**
 * Interactive Wandering Town NPCs Engine (`640×360` world coordinates matching
 * `OUTDOOR_COLLISIONS` and `drawWorldCharacter`).
 *
 * Strictly 12 Zone-Exclusive Koi-Density 72×96 pixel-art Furry NPCs (2 per zone
 * across 6 outdoor zones; ZERO NPCs appear in more than one zone).
 *
 * Zero `ctx.shadowBlur` anywhere — sprites are pre-baked with crisp 1px dark
 * pixel outlines (`#21130d`) and cached offscreen for silky 60fps performance.
 */

import {
  findNearestWalkable,
  hasLineOfSight,
  isPositionWalkable,
  moveWithCollision,
  OUTDOOR_COLLISIONS,
  type ZoneCollisionMap,
} from './collision';
import type { CharacterSpecies } from './character';
import {
  getActiveStoryGroundSpotForZone,
  type ActiveStoryGroundSpot,
} from './mainStoryScript';
import { getActiveStoryCutscene } from './storyArcs/cutsceneStaging';
import {
  drawNb3ActionPose,
  drawNb3Sprite,
  hasReady8fAction,
  preloadNb3Sprites,
  preloadNb3Pose,
  type Nb3ActionPose,
} from './nb3SpriteEngine';
import { EDITION } from './editionConfig';
import { FRIEND_KEEPSAKES } from './friendBonding';
import {
  CUICUISHA_PROFILE,
  DONGDONG_PROFILE,
  getCuiCuiShaOutdoorRoamPlacement,
  getDongdongOutdoorRoamPlacement,
  getLingxunOutdoorRoamPlacement,
  getLivingDialogueContext,
  getLivingWorldSnapshot,
  getMingSuOutdoorRoamPlacement,
  getXiaoYuOutdoorRoamPlacement,
  LINGXUN_PROFILE,
  MINGSU_PROFILE,
  XIAOYU_PROFILE,
  type LivingDialogueContext,
  type LivingSkyMode,
} from './livingNpcSchedule';

const CABIN_BRAND = EDITION.isPureGame ? '绒谷小屋' : '东东的小屋';
const TOWN_BRAND = EDITION.isPureGame ? '福瑞小镇' : '东东小镇';
const ARCADE_GAME_COUNT = EDITION.hasStudyFeatures ? 29 : 25;

export type TownNpcId =
  // yard (小屋庭院)
  | 'fox_shopkeeper'
  | 'calico_gardener'
  // pond (绒溪鱼塘)
  | 'beaver_angler'
  | 'otter_painter'
  // farm (像素农场)
  | 'corgi_farmer'
  | 'collie_herder'
  // station (森林车站)
  | 'corgi_instructor'
  | 'bunny_newsie'
  // hotspring (樱花温泉)
  | 'bear_scrub_master'
  | 'redfox_okami'
  // market (福瑞夜市)
  | 'raccoon_gacha'
  | 'snowleopard_gamer'
  // living world autonomous traveler (凌巽 — organically roams outdoor scenic zones & Windwhisper Tavern!)
  | 'lingxun'
  // living world partner resident (脆脆鲨 — lives in Dongdong's Cabin 3 rooms & roams all over Dongdong's Town!)
  | 'cuicuisha'
  // living world inseparable companion (东东 — wherever 脆脆鲨 is, 东东 is right beside him!)
  | 'dongdong'
  // living world frost-wing traveler (萧羽 — roams Aurora Snow Town & Dongdong's Town!)
  | 'xiaoyu'
  // living world ramen-loving cloud wolf (溟溯 — roams Dongdong's Town & frequently dines at the Ramen Shop!)
  | 'mingsu';

export type TownNpcZone =
  | 'pond'
  | 'farm'
  | 'yard'
  | 'station'
  | 'hotspring'
  | 'market';

export type TownNpcActionKey =
  | 'arcade'
  | 'dungeon'
  | 'map'
  | 'fireworks'
  | 'guide'
  | 'study';

export interface TownNpcRuntime {
  id: TownNpcId;
  name: string;
  emoji: string;
  title: string;
  zone: TownNpcZone;
  x: number;
  y: number;
  facing: 'left' | 'right';
  walkPhase: number;
  homeX: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  targetX: number;
  targetY: number;
  speed: number;
  curSpeed: number;
  dir: 1 | -1;
  pauseTimer: number;
  stuckTime: number;
  greeting: string;
  /** Optional living-world true 8-frame idle behavior performed while pausing at a waypoint */
  idlePose?: Nb3ActionPose | null;
  /** Optional brief reactive true 8-frame emote (e.g. cheer_joy when player greets this NPC!) */
  reactPose?: Nb3ActionPose | null;
  reactUntilMs?: number;
  /** Anti-chatter Schmitt-trigger follow state for tethered companions (e.g. 东东 -> 脆脆鲨) */
  followActive?: boolean;
  followSide?: -1 | 1;
}

export const NAMED_8F_NPC_SPECIES: Readonly<Partial<Record<TownNpcId, CharacterSpecies>>> = {
  dongdong: 'dongdong',
  cuicuisha: 'cuicuisha',
  mingsu: 'mingsu',
  xiaoyu: 'xiaoyu',
  lingxun: 'lingxun',
};

function townSpriteId(npc: TownNpcRuntime): string {
  const species = NAMED_8F_NPC_SPECIES[npc.id];
  return species && npc.zone === 'hotspring' ? `player_${species}_none` : `town_${npc.id}`;
}

function pickLivingPausePose(npc: TownNpcRuntime): Nb3ActionPose | null {
  if (!NAMED_8F_NPC_SPECIES[npc.id]) return null;
  const r = Math.random();
  if (npc.zone === 'hotspring') {
    if (r < 0.48) return 'hold_item'; // Sipping warm milk/tea in swimwear!
    if (r < 0.85) return 'sit_a'; // Relaxing seated by the steaming spring!
    return null;
  }
  if (npc.zone === 'market') {
    if (r < 0.30) return 'hold_item';
    if (r < 0.56) return 'dance_b';
    if (r < 0.68) return 'cheer_joy';
    return null;
  }
  if (npc.zone === 'station') {
    if (r < 0.35) return 'hold_item';
    if (r < 0.58) return 'sit_a';
    return null;
  }
  // yard, pond, farm
  if (r < 0.24) return 'crouch_interact';
  if (r < 0.48) return 'hold_item';
  if (r < 0.64) return 'sit_a';
  return null;
}

/** Triggers a brief joyful physical reaction (true 8-frame animation) when the player greets this NPC. */
export function triggerTownNpcReaction(
  npc: TownNpcRuntime,
  pose: Nb3ActionPose = 'cheer_joy',
  durationMs = 2400
): void {
  if (!NAMED_8F_NPC_SPECIES[npc.id]) return;
  preloadNb3Pose(townSpriteId(npc), pose);
  npc.reactPose = pose;
  npc.reactUntilMs = performance.now() + durationMs;
  npc.pauseTimer = Math.max(npc.pauseTimer, durationMs / 1000 + 0.4);
}

export interface TownNpcDialogue {
  speaker: string;
  emoji: string;
  text: string;
  actionLabel?: string;
  actionKey?: TownNpcActionKey;
  dailyGiftCoins?: number;
  dailyGiftPrevDate?: string | null;
}

const DAILY_GIFT_STORAGE_KEY = 'dongdong_npc_gift_v1';
const DAILY_GIFT_AMOUNT = 10;

interface ZonePlacement {
  id: TownNpcId;
  homeX: number;
  y: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  initialDir: 1 | -1;
}

/**
 * Strictly zone-exclusive placements (2 unique NPCs per zone, 12 total).
 * Every 2D roaming box `[minX..maxX] × [minY..maxY]` has been verified
 * collision-free against `OUTDOOR_COLLISIONS` in `collision.ts` (640×360 world).
 */
const ZONE_PLACEMENTS: Record<TownNpcZone, readonly ZonePlacement[]> = {
  // 1. 小屋庭院 (bounds x:10..630 y:236..348; blocked cabin y<=248, mailbox y<=272)
  yard: [
    {
      id: 'fox_shopkeeper',
      homeX: 478,
      y: 294,
      minX: 360,
      maxX: 570,
      minY: 276,
      maxY: 336,
      initialDir: -1,
    },
    {
      id: 'calico_gardener',
      homeX: 152,
      y: 292,
      minX: 96,
      maxX: 186,
      minY: 276,
      maxY: 306,
      initialDir: -1,
    },
  ],
  // 2. 绒溪鱼塘 (bounds x:10..630 y:214..348; pier override x:344..502 y:248..272; east shore x>=500; south bank y>=315)
  pond: [
    {
      id: 'beaver_angler',
      homeX: 514,
      y: 268,
      minX: 500,
      maxX: 562,
      minY: 254,
      maxY: 294,
      initialDir: -1,
    },
    {
      id: 'otter_painter',
      homeX: 256,
      y: 328,
      minX: 110,
      maxX: 420,
      minY: 318,
      maxY: 342,
      initialDir: 1,
    },
  ],
  // 3. 像素农场 (bounds x:10..630 y:236..348; blocked barn/windmill y<=246, crop bed y<=272)
  farm: [
    {
      id: 'corgi_farmer',
      homeX: 152,
      y: 288,
      minX: 96,
      maxX: 184,
      minY: 276,
      maxY: 304,
      initialDir: 1,
    },
    {
      id: 'collie_herder',
      homeX: 396,
      y: 296,
      minX: 280,
      maxX: 448,
      minY: 276,
      maxY: 312,
      initialDir: -1,
    },
  ],
  // 4. 森林车站 (bounds x:10..630 y:254..348; blocked tracks y<=254, vending machine y<=258)
  station: [
    {
      id: 'corgi_instructor',
      homeX: 162,
      y: 294,
      minX: 112,
      maxX: 220,
      minY: 272,
      maxY: 328,
      initialDir: 1,
    },
    {
      id: 'bunny_newsie',
      homeX: 486,
      y: 312,
      minX: 380,
      maxX: 584,
      minY: 272,
      maxY: 338,
      initialDir: -1,
    },
  ],
  // 5. 樱花温泉 (bounds x:10..630 y:236..348; hinoki deck override x:344..400 y:242..298; south path y>=295)
  hotspring: [
    {
      id: 'bear_scrub_master',
      homeX: 374,
      y: 286,
      minX: 350,
      maxX: 396,
      minY: 256,
      maxY: 296,
      initialDir: -1,
    },
    {
      id: 'redfox_okami',
      homeX: 472,
      y: 318,
      minX: 360,
      maxX: 576,
      minY: 298,
      maxY: 338,
      initialDir: -1,
    },
  ],
  // 6. 福瑞夜市 (bounds x:10..630 y:240..348; blocked stalls y<=240)
  market: [
    {
      id: 'raccoon_gacha',
      homeX: 176,
      y: 288,
      minX: 72,
      maxX: 310,
      minY: 262,
      maxY: 334,
      initialDir: 1,
    },
    {
      id: 'snowleopard_gamer',
      homeX: 384,
      y: 314,
      minX: 310,
      maxX: 432,
      minY: 314,
      maxY: 336,
      initialDir: -1,
    },
  ],
};

interface NpcProfile {
  name: string;
  shortName: string;
  emoji: string;
  title: string;
  speed: number;
  greeting: string;
  shadowHalfW: number;
  headWorldH: number;
  blinkCycleMs: number;
  blinkOffsetMs: number;
  bobPhaseOffset: number;
}

const NPC_PROFILES: Record<TownNpcId, NpcProfile> = {
  // yard
  fox_shopkeeper: {
    name: '狐狸管家·阿东',
    shortName: '阿东',
    emoji: '◆',
    title: '小屋庭院总管',
    speed: 22,
    greeting: '哟～欢迎回到小屋庭院！今天的信件和茶点都替你打理好啦～',
    shadowHalfW: 10,
    headWorldH: 43,
    blinkCycleMs: 3600,
    blinkOffsetMs: 0,
    bobPhaseOffset: 0,
  },
  calico_gardener: {
    name: '三花猫园丁·阿橘',
    shortName: '阿橘',
    emoji: '◆',
    title: '樱花庭院花艺师',
    speed: 19,
    greeting: '喵呜～刚给樱花树松完土！阳光晒得暖洋洋的，要不要来花坛边歇会儿？',
    shadowHalfW: 10,
    headWorldH: 42,
    blinkCycleMs: 3850,
    blinkOffsetMs: 1450,
    bobPhaseOffset: 2.1,
  },
  // pond
  beaver_angler: {
    name: '河狸钓翁·老木',
    shortName: '老木',
    emoji: '◆',
    title: '绒溪资深垂钓翁',
    speed: 15,
    greeting: '咯吱咯吱～这木栈道是我亲手修的！今天水色清亮，大锦鲤正活跃着呢！',
    shadowHalfW: 11,
    headWorldH: 41,
    blinkCycleMs: 4050,
    blinkOffsetMs: 400,
    bobPhaseOffset: 0.7,
  },
  otter_painter: {
    name: '水獭画师·团子',
    shortName: '团子',
    emoji: '◆',
    title: '绒溪写生插画师',
    speed: 20,
    greeting: '呀！正好把涟漪和樱花倒影调进颜料里啦～你也来鱼塘边找灵感吗？',
    shadowHalfW: 10,
    headWorldH: 40,
    blinkCycleMs: 3700,
    blinkOffsetMs: 1900,
    bobPhaseOffset: 2.8,
  },
  // farm
  corgi_farmer: {
    name: '柯基农夫·麦兜',
    shortName: '麦兜',
    emoji: '◆',
    title: '像素农场丰收队长',
    speed: 21,
    greeting: '汪！新翻的田垄散发着泥土香，红谷仓和风车塔今天也敞开大门迎客啦！',
    shadowHalfW: 11,
    headWorldH: 39,
    blinkCycleMs: 3750,
    blinkOffsetMs: 650,
    bobPhaseOffset: 1.1,
  },
  collie_herder: {
    name: '牧羊犬小工·麦穗',
    shortName: '麦穗',
    emoji: '◆',
    title: '风车农场巡田小工',
    speed: 25,
    greeting: '嗨！风车叶片转得正欢呢～刚把金黄谷物装袋完毕，进谷仓或风车塔逛逛吧！',
    shadowHalfW: 10,
    headWorldH: 43,
    blinkCycleMs: 3550,
    blinkOffsetMs: 2100,
    bobPhaseOffset: 3.3,
  },
  // station
  corgi_instructor: {
    name: '柴犬站台警卫·旺财',
    shortName: '旺财',
    emoji: '◆',
    title: '森林车站巡逻教官',
    speed: 26,
    greeting: '立正！森林车站全线畅通！冒险者随时准备出发迎接新挑战！',
    shadowHalfW: 11,
    headWorldH: 39,
    blinkCycleMs: 3900,
    blinkOffsetMs: 1700,
    bobPhaseOffset: 1.8,
  },
  bunny_newsie: {
    name: '垂耳兔报童·雪球',
    shortName: '雪球',
    emoji: '◆',
    title: '小镇晨报特派报童',
    speed: 23,
    greeting: `号外！号外！${TOWN_BRAND}今日新鲜头条出炉，站台头班车马上进站啦！`,
    shadowHalfW: 10,
    headWorldH: 41,
    blinkCycleMs: 3500,
    blinkOffsetMs: 300,
    bobPhaseOffset: 3.9,
  },
  // hotspring
  bear_scrub_master: {
    name: '壮熊搓澡师·大熊师傅',
    shortName: '大熊师傅',
    emoji: '◆',
    title: '樱花温泉金牌搓澡大师',
    speed: 14,
    greeting: '哈哈！欢迎来樱花温泉！刚泡暖和了吧？要不要让师傅给你搓个背松松筋骨？',
    shadowHalfW: 13,
    headWorldH: 43,
    blinkCycleMs: 4100,
    blinkOffsetMs: 900,
    bobPhaseOffset: 3.4,
  },
  redfox_okami: {
    name: '温泉女将·红叶',
    shortName: '红叶',
    emoji: '◆',
    title: '樱花汤屋和风女将',
    speed: 17,
    greeting: '欢迎光临樱花汤屋～泉温正好四十二度，冰镇鲜奶也已备妥，请慢慢享用。',
    shadowHalfW: 10,
    headWorldH: 43,
    blinkCycleMs: 3950,
    blinkOffsetMs: 2450,
    bobPhaseOffset: 1.3,
  },
  // market
  raccoon_gacha: {
    name: '扭蛋店长·叮当',
    shortName: '叮当',
    emoji: '◆',
    title: '风语酒馆扭蛋掌柜',
    speed: 21,
    greeting: '咔哒咔哒～扭蛋机已经搬进风语酒馆暖烘烘的角落啦！进门喝杯蜂蜜酒顺手转一颗金蛋吧！',
    shadowHalfW: 10,
    headWorldH: 41,
    blinkCycleMs: 3650,
    blinkOffsetMs: 1100,
    bobPhaseOffset: 0.4,
  },
  snowleopard_gamer: {
    name: '电玩少年·零度',
    shortName: '零度',
    emoji: '◆',
    title: '夜市霓虹电玩高手',
    speed: 24,
    greeting: '哟，节奏感不错嘛～霓虹灯亮起来了，要不要去街机厅比一局手速？',
    shadowHalfW: 10,
    headWorldH: 43,
    blinkCycleMs: 3800,
    blinkOffsetMs: 2650,
    bobPhaseOffset: 2.6,
  },
  lingxun: {
    name: LINGXUN_PROFILE.name,
    shortName: LINGXUN_PROFILE.shortName,
    emoji: LINGXUN_PROFILE.emoji,
    title: LINGXUN_PROFILE.title,
    speed: 21,
    greeting: LINGXUN_PROFILE.outdoorGreeting,
    shadowHalfW: 10,
    headWorldH: 44,
    blinkCycleMs: 3700,
    blinkOffsetMs: 1420,
    bobPhaseOffset: 1.9,
  },
  cuicuisha: {
    name: CUICUISHA_PROFILE.name,
    shortName: CUICUISHA_PROFILE.shortName,
    emoji: CUICUISHA_PROFILE.emoji,
    title: CUICUISHA_PROFILE.title,
    speed: 22,
    greeting: CUICUISHA_PROFILE.outdoorGreeting,
    shadowHalfW: 10,
    headWorldH: 44,
    blinkCycleMs: 3650,
    blinkOffsetMs: 920,
    bobPhaseOffset: 2.3,
  },
  dongdong: {
    name: DONGDONG_PROFILE.name,
    shortName: DONGDONG_PROFILE.shortName,
    emoji: DONGDONG_PROFILE.emoji,
    title: DONGDONG_PROFILE.title,
    speed: 24,
    greeting: DONGDONG_PROFILE.outdoorGreeting,
    shadowHalfW: 10,
    headWorldH: 44,
    blinkCycleMs: 3500,
    blinkOffsetMs: 410,
    bobPhaseOffset: 1.7,
  },
  xiaoyu: {
    name: XIAOYU_PROFILE.name,
    shortName: XIAOYU_PROFILE.shortName,
    emoji: XIAOYU_PROFILE.emoji,
    title: XIAOYU_PROFILE.title,
    speed: 20,
    greeting: XIAOYU_PROFILE.outdoorGreeting,
    shadowHalfW: 11,
    headWorldH: 44,
    blinkCycleMs: 3900,
    blinkOffsetMs: 1680,
    bobPhaseOffset: 1.5,
  },
  mingsu: {
    name: MINGSU_PROFILE.name,
    shortName: MINGSU_PROFILE.shortName,
    emoji: MINGSU_PROFILE.emoji,
    title: MINGSU_PROFILE.title,
    speed: 21,
    greeting: MINGSU_PROFILE.outdoorGreeting,
    shadowHalfW: 10,
    headWorldH: 44,
    blinkCycleMs: 3600,
    blinkOffsetMs: 760,
    bobPhaseOffset: 2.1,
  },
};

// Track per-NPC dialogue cycle index across clicks
const dialogueCursor: Record<TownNpcId, number> = {
  fox_shopkeeper: 0,
  calico_gardener: 0,
  beaver_angler: 0,
  otter_painter: 0,
  corgi_farmer: 0,
  collie_herder: 0,
  corgi_instructor: 0,
  bunny_newsie: 0,
  bear_scrub_master: 0,
  redfox_okami: 0,
  raccoon_gacha: 0,
  snowleopard_gamer: 0,
  lingxun: 0,
  cuicuisha: 0,
  dongdong: 0,
  xiaoyu: 0,
  mingsu: 0,
};

if (typeof window !== 'undefined') {
  window.addEventListener('furrytown:save-slot-changed', () => {
    for (const npcId of Object.keys(dialogueCursor) as TownNpcId[]) {
      dialogueCursor[npcId] = 0;
    }
  });
}

function hasBuiltProject(
  builtProjects: ReadonlySet<string> | readonly string[] | undefined,
  id: string
): boolean {
  if (!builtProjects) return false;
  if (Array.isArray(builtProjects)) return builtProjects.includes(id);
  return (builtProjects as ReadonlySet<string>).has(id);
}

function resolveNpcZoneCollision(
  zone: TownNpcZone,
  collisionMap?: ZoneCollisionMap,
  builtProjects?: ReadonlySet<string> | readonly string[]
): ZoneCollisionMap {
  if (collisionMap) return collisionMap;
  if (zone === 'hotspring' && hasBuiltProject(builtProjects, 'sakura_gazebo')) {
    return {
      ...OUTDOOR_COLLISIONS.hotspring,
      blocked: [
        ...OUTDOOR_COLLISIONS.hotspring.blocked,
        { x: 498, y: 236, w: 104, h: 38 },
      ],
    };
  }
  if (zone === 'yard') {
    const hasFountain = hasBuiltProject(builtProjects, 'golden_fountain');
    const hasMonument = hasBuiltProject(builtProjects, 'furry_golden_monument');
    if (hasFountain || hasMonument) {
      return {
        ...OUTDOOR_COLLISIONS.yard,
        blocked: [
          ...OUTDOOR_COLLISIONS.yard.blocked,
          ...(hasFountain ? [{ x: 96, y: 260, w: 52, h: 20 }] : []),
          ...(hasMonument ? [{ x: 548, y: 262, w: 28, h: 18 }] : []),
        ],
      };
    }
  }
  return OUTDOOR_COLLISIONS[zone];
}

/**
 * Spawns the living wandering NPCs currently outdoors in a given zone.
 * Automatically filters out residents who are currently visiting Windwhisper Tavern
 * (zero duplicate clones!) and spawns Lingxun, CuiCuiSha (+ inseparable Dongdong!), XiaoYu, and MingSu!
 */
export function createZoneNpcs(
  zone: TownNpcZone,
  skyMode: LivingSkyMode = 'day',
  options?: {
    hideDongdong?: boolean;
    hideMingsu?: boolean;
    playerSpecies?: CharacterSpecies;
    builtProjects?: ReadonlySet<string> | readonly string[];
    collisionMap?: ZoneCollisionMap;
  }
): TownNpcRuntime[] {
  const snapshot = getLivingWorldSnapshot(skyMode);
  const liveCtx = snapshot.dialogueContext ?? getLivingDialogueContext(skyMode);
  const colMap = resolveNpcZoneCollision(zone, options?.collisionMap, options?.builtProjects);

  // Prevent spawning a twin of the player when controlling any named living friend!
  const playerSpecies = options?.playerSpecies;
  const dedupeNamedSpecies = new Set<CharacterSpecies>([
    'dongdong',
    'mingsu',
    'lingxun',
    'cuicuisha',
    'xiaoyu',
    'rf_cui',
    'ramian',
  ]);
  const isPlayerClone = (npcId: string): boolean => {
    if (npcId === 'dongdong' && options?.hideDongdong) return true;
    if (npcId === 'mingsu' && options?.hideMingsu) return true;
    if (!playerSpecies || !dedupeNamedSpecies.has(playerSpecies)) return false;
    return npcId === playerSpecies;
  };

  const MIN_NPC_SPAWN_SEP = 28;
  const placedSpawns: Array<{ x: number; y: number }> = [];
  const isClearOfPlaced = (cx: number, cy: number): boolean =>
    placedSpawns.every((p) => Math.hypot(cx - p.x, cy - p.y) >= MIN_NPC_SPAWN_SEP);

  const resolveSafeSpawn = (
    homeX: number,
    homeY: number,
    minX: number,
    maxX: number
  ): { x: number; y: number } => {
    const base = isPositionWalkable(homeX, homeY, colMap)
      ? { x: homeX, y: homeY }
      : findNearestWalkable(homeX, homeY, colMap, 64) ?? {
          x: Math.max(minX, Math.min(maxX, homeX)),
          y: homeY,
        };

    if (isClearOfPlaced(base.x, base.y)) {
      placedSpawns.push(base);
      return base;
    }

    let bestInBounds: { x: number; y: number } | null = null;
    let bestAny: { x: number; y: number } | null = null;
    let bestDist = -1;
    let farthestFallback: { x: number; y: number } = base;

    const offsets: readonly [number, number][] = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [0.866, 0.5], [-0.866, 0.5], [0.866, -0.5], [-0.866, -0.5],
      [0.5, 0.866], [-0.5, 0.866], [0.5, -0.866], [-0.5, -0.866],
    ];
    for (const radius of [16, 28, 36, 48, 60]) {
      for (const [dx, dy] of offsets) {
        const tx = Math.round(base.x + dx * radius);
        const ty = Math.round(base.y + dy * radius);
        if (!isPositionWalkable(tx, ty, colMap)) continue;
        const minDist = placedSpawns.reduce(
          (acc, p) => Math.min(acc, Math.hypot(tx - p.x, ty - p.y)),
          Infinity
        );
        if (minDist > bestDist) {
          bestDist = minDist;
          farthestFallback = { x: tx, y: ty };
        }
        if (minDist >= MIN_NPC_SPAWN_SEP) {
          if (tx >= minX && tx <= maxX) {
            bestInBounds = { x: tx, y: ty };
            break;
          }
          if (!bestAny) bestAny = { x: tx, y: ty };
        }
      }
      if (bestInBounds) break;
    }

    const chosen = bestInBounds ?? bestAny ?? farthestFallback;
    placedSpawns.push(chosen);
    return chosen;
  };

  const rawPlacements = Object.prototype.hasOwnProperty.call(ZONE_PLACEMENTS, zone)
    ? ZONE_PLACEMENTS[zone]
    : [];
  const placements = rawPlacements.filter(
    (p) => !snapshot.npcsInTavern.has(p.id) && !isPlayerClone(p.id)
  );

  const list: TownNpcRuntime[] = placements.map((p, idx) => {
    const profile = NPC_PROFILES[p.id];
    const safe = resolveSafeSpawn(p.homeX, p.y, p.minX, p.maxX);

    return {
      id: p.id,
      name: profile.name,
      emoji: profile.emoji,
      title: profile.title,
      zone,
      x: safe.x,
      y: safe.y,
      facing: p.initialDir < 0 ? 'left' : 'right',
      walkPhase: 0,
      homeX: safe.x,
      minX: p.minX,
      maxX: p.maxX,
      minY: p.minY,
      maxY: p.maxY,
      targetX: safe.x,
      targetY: safe.y,
      speed: profile.speed,
      curSpeed: profile.speed,
      dir: p.initialDir,
      pauseTimer: 0.6 + idx * 0.75,
      stuckTime: 0,
      greeting: resolveDynamicOutdoorGreeting(p.id, profile.greeting, liveCtx),
    };
  });

  if (!isPlayerClone('lingxun')) {
    const lxSpot = getLingxunOutdoorRoamPlacement(zone, snapshot);
    if (lxSpot) {
      const profile = NPC_PROFILES.lingxun;
      const safe = resolveSafeSpawn(lxSpot.homeX, lxSpot.y, lxSpot.minX, lxSpot.maxX);
      list.push({
        id: 'lingxun',
        name: profile.name,
        emoji: profile.emoji,
        title: profile.title,
        zone,
        x: safe.x,
        y: safe.y,
        facing: 'right',
        walkPhase: 0,
        homeX: safe.x,
        minX: lxSpot.minX,
        maxX: lxSpot.maxX,
        minY: lxSpot.minY,
        maxY: lxSpot.maxY,
        targetX: safe.x,
        targetY: safe.y,
        speed: profile.speed,
        curSpeed: profile.speed,
        dir: 1,
        pauseTimer: 0.9,
        stuckTime: 0,
        greeting: resolveDynamicOutdoorGreeting('lingxun', profile.greeting, liveCtx),
      });
    }
  }

  const yardStoryTargets =
    zone === 'yard'
      ? (getActiveStoryGroundSpotForZone('yard')?.node.targetNpcIds ?? [])
      : [];
  const forceYardDongdong = yardStoryTargets.includes('dongdong');
  const forceYardCuiCuiSha = forceYardDongdong && yardStoryTargets.includes('cuicuisha');
  const YARD_CUICUISHA_SPOT = { homeX: 244, y: 286, minX: 170, maxX: 430, minY: 274, maxY: 306 };
  const YARD_DONGDONG_SPOT = { homeX: 280, y: 290, minX: 170, maxX: 430, minY: 274, maxY: 306 };

  const scheduledCsSpot = getCuiCuiShaOutdoorRoamPlacement(zone, snapshot);
  const csSpot = scheduledCsSpot ?? (forceYardCuiCuiSha ? YARD_CUICUISHA_SPOT : null);
  if (csSpot) {
    if (!isPlayerClone('cuicuisha')) {
      const profile = NPC_PROFILES.cuicuisha;
      const safe = resolveSafeSpawn(csSpot.homeX, csSpot.y, csSpot.minX, csSpot.maxX);
      list.push({
        id: 'cuicuisha',
        name: profile.name,
        emoji: profile.emoji,
        title: profile.title,
        zone,
        x: safe.x,
        y: safe.y,
        facing: 'right',
        walkPhase: 0,
        homeX: safe.x,
        minX: csSpot.minX,
        maxX: csSpot.maxX,
        minY: csSpot.minY,
        maxY: csSpot.maxY,
        targetX: safe.x,
        targetY: safe.y,
        speed: profile.speed,
        curSpeed: profile.speed,
        dir: 1,
        pauseTimer: 0.7,
        stuckTime: 0,
        greeting: resolveDynamicOutdoorGreeting('cuicuisha', profile.greeting, liveCtx),
      });
    }
  }

  // 东东 is strictly inseparable from 脆脆鲨 (auto-hidden if player is currently playing as 东东!),
  // and force-spawns in Yard whenever an active Yard main-story node targets him (e.g. q01_1 / q06_5).
  if (!isPlayerClone('dongdong')) {
    const ddSpot =
      (scheduledCsSpot ? getDongdongOutdoorRoamPlacement(zone, snapshot) : null) ??
      (forceYardDongdong ? YARD_DONGDONG_SPOT : null);
    if (ddSpot) {
      const ddProfile = NPC_PROFILES.dongdong;
      const safeDd = resolveSafeSpawn(ddSpot.homeX, ddSpot.y, ddSpot.minX, ddSpot.maxX);
      list.push({
        id: 'dongdong',
        name: ddProfile.name,
        emoji: ddProfile.emoji,
        title: ddProfile.title,
        zone,
        x: safeDd.x,
        y: safeDd.y,
        facing: 'left',
        walkPhase: 0,
        homeX: safeDd.x,
        minX: ddSpot.minX,
        maxX: ddSpot.maxX,
        minY: ddSpot.minY,
        maxY: ddSpot.maxY,
        targetX: safeDd.x,
        targetY: safeDd.y,
        speed: ddProfile.speed,
        curSpeed: ddProfile.speed,
        dir: -1,
        pauseTimer: 0.5,
        stuckTime: 0,
        greeting: resolveDynamicOutdoorGreeting('dongdong', ddProfile.greeting, liveCtx),
      });
    }
  }

  if (!isPlayerClone('xiaoyu')) {
    const xySpot = getXiaoYuOutdoorRoamPlacement(zone, snapshot);
    if (xySpot) {
      const profile = NPC_PROFILES.xiaoyu;
      const safe = resolveSafeSpawn(xySpot.homeX, xySpot.y, xySpot.minX, xySpot.maxX);
      list.push({
        id: 'xiaoyu',
        name: profile.name,
        emoji: profile.emoji,
        title: profile.title,
        zone,
        x: safe.x,
        y: safe.y,
        facing: 'left',
        walkPhase: 0,
        homeX: safe.x,
        minX: xySpot.minX,
        maxX: xySpot.maxX,
        minY: xySpot.minY,
        maxY: xySpot.maxY,
        targetX: safe.x,
        targetY: safe.y,
        speed: profile.speed,
        curSpeed: profile.speed,
        dir: -1,
        pauseTimer: 1.0,
        stuckTime: 0,
        greeting: resolveDynamicOutdoorGreeting('xiaoyu', profile.greeting, liveCtx),
      });
    }
  }

  if (!isPlayerClone('mingsu')) {
    const msSpot = getMingSuOutdoorRoamPlacement(zone, snapshot);
    if (msSpot) {
      const profile = NPC_PROFILES.mingsu;
      const safe = resolveSafeSpawn(msSpot.homeX, msSpot.y, msSpot.minX, msSpot.maxX);
      list.push({
        id: 'mingsu',
        name: profile.name,
        emoji: profile.emoji,
        title: profile.title,
        zone,
        x: safe.x,
        y: safe.y,
        facing: 'right',
        walkPhase: 0,
        homeX: safe.x,
        minX: msSpot.minX,
        maxX: msSpot.maxX,
        minY: msSpot.minY,
        maxY: msSpot.maxY,
        targetX: safe.x,
        targetY: safe.y,
        speed: profile.speed,
        curSpeed: profile.speed,
        dir: 1,
        pauseTimer: 0.9,
        stuckTime: 0,
        greeting: resolveDynamicOutdoorGreeting('mingsu', profile.greeting, liveCtx),
      });
    }
  }

  // Option A: pin the active Main Story quest-giver NPC cleanly at the golden [!] trigger spot on spawn
  const initialStorySpot = getActiveStoryGroundSpotForZone(zone);
  if (initialStorySpot) {
    const pinnedIds = resolvePinnedQuestNpcIds(list, initialStorySpot.node.targetNpcIds);
    pinnedIds.forEach((pid, idx) => {
      const target = list.find((n) => n.id === pid);
      if (!target) return;
      const pt = resolvePinnedQuestNpcPoint(
        zone,
        initialStorySpot.x,
        initialStorySpot.y,
        idx,
        undefined,
        colMap,
      );
      target.x = pt.x;
      target.y = pt.y;
      target.targetX = pt.x;
      target.targetY = pt.y;
      target.walkPhase = 0;
      target.idlePose = null;
      target.pauseTimer = 0.6;
    });
  }

  preloadNb3Sprites(list.filter((npc) => NAMED_8F_NPC_SPECIES[npc.id]).map(townSpriteId));
  return list;
}

function resolveWalkableStagePoint(
  zone: TownNpcZone,
  rawX: number,
  rawY: number,
  collisionMap?: ZoneCollisionMap,
): { x: number; y: number } {
  const colMap = collisionMap ?? OUTDOOR_COLLISIONS[zone];
  const cx = Math.max(24, Math.min(616, rawX));
  const cy = Math.max(200, Math.min(344, rawY));
  if (isPositionWalkable(cx, cy, colMap)) return { x: cx, y: cy };
  return findNearestWalkable(cx, cy, colMap, 64) ?? { x: cx, y: cy };
}

/**
 * Resolves a consistent stage position for pinned quest-giver NPCs.
 * Keeps the 2nd duo member cleanly at `-38px` (preventing any overlap or snap jump when
 * dialogue opens) while gently nudging away if that spot would land within 20px of the player.
 */
function resolvePinnedQuestNpcPoint(
  zone: TownNpcZone,
  anchorX: number,
  anchorY: number,
  slotIdx: number,
  playerPos?: { readonly x: number; readonly y: number },
  collisionMap?: ZoneCollisionMap,
): { x: number; y: number } {
  if (slotIdx === 0) {
    return resolveWalkableStagePoint(zone, anchorX, anchorY, collisionMap);
  }
  const baseY = anchorY + 2;
  const primary = resolveWalkableStagePoint(zone, anchorX - 38, baseY, collisionMap);
  if (!playerPos || Math.hypot(primary.x - playerPos.x, primary.y - playerPos.y) >= 20) {
    return primary;
  }
  const candidates = [
    resolveWalkableStagePoint(zone, anchorX + 38, baseY, collisionMap),
    resolveWalkableStagePoint(zone, anchorX - 54, baseY, collisionMap),
    resolveWalkableStagePoint(zone, anchorX + 54, baseY, collisionMap),
    resolveWalkableStagePoint(zone, anchorX - 38, baseY + 18, collisionMap),
  ];
  let best = primary;
  let bestDist = Math.hypot(primary.x - playerPos.x, primary.y - playerPos.y);
  for (const cand of candidates) {
    const d = Math.hypot(cand.x - playerPos.x, cand.y - playerPos.y);
    if (d >= 20) return cand;
    if (d > bestDist) {
      bestDist = d;
      best = cand;
    }
  }
  return best;
}

function resolvePinnedQuestNpcIds(
  npcs: readonly TownNpcRuntime[],
  targetNpcIds: readonly string[],
): TownNpcId[] {
  if (targetNpcIds.length === 0 || npcs.length === 0) return [];
  const lowerTargets = targetNpcIds.map((id) => id.toLowerCase());
  let primary: TownNpcRuntime | undefined;
  for (const tid of lowerTargets) {
    primary = npcs.find((n) => n.id.toLowerCase() === tid);
    if (primary) break;
  }
  if (!primary) return [];
  const result: TownNpcId[] = [primary.id];
  // Keep inseparable duo 东东 & 脆脆鲨 neatly side-by-side if both participate in the same act
  if (primary.id === 'dongdong' && lowerTargets.includes('cuicuisha')) {
    if (npcs.some((n) => n.id === 'cuicuisha')) result.push('cuicuisha');
  } else if (primary.id === 'cuicuisha' && lowerTargets.includes('dongdong')) {
    if (npcs.some((n) => n.id === 'dongdong')) result.push('dongdong');
  }
  return result;
}

/**
 * Picks a natural, collision-verified random 2D destination inside the NPC's
 * roaming area so residents stroll organically in all directions instead of
 * pacing robotically on a 1D rail!
 */
function pickOrganicRoamTarget(npc: TownNpcRuntime, collisionMap?: ZoneCollisionMap): void {
  const colMap = collisionMap ?? OUTDOOR_COLLISIONS[npc.zone];
  const spanX = Math.max(12, npc.maxX - npc.minX);
  const spanY = Math.max(6, npc.maxY - npc.minY);
  let bestX = npc.x;
  let bestY = npc.y;
  let bestDist = 0;

  for (let attempt = 0; attempt < 14; attempt++) {
    const rx = npc.minX + Math.random() * spanX;
    const ry = npc.minY + Math.random() * spanY;
    if (!isPositionWalkable(rx, ry, colMap)) continue;
    if (!hasLineOfSight(npc.x, npc.y, rx, ry, colMap, 6)) continue;
    const d = Math.hypot(rx - npc.x, ry - npc.y);
    if (d >= 26 && d <= 150) {
      npc.targetX = rx;
      npc.targetY = ry;
      npc.curSpeed = npc.speed * (0.85 + Math.random() * 0.30);
      npc.stuckTime = 0;
      return;
    }
    if (d > bestDist) {
      bestDist = d;
      bestX = rx;
      bestY = ry;
    }
  }

  npc.targetX = bestX;
  npc.targetY = bestY;
  npc.curSpeed = npc.speed * (0.85 + Math.random() * 0.25);
  npc.stuckTime = 0;
}

export interface UpdateZoneNpcsOptions {
  readonly zone?: TownNpcZone;
  readonly playerPos?: { readonly x: number; readonly y: number };
  readonly storySpot?: ActiveStoryGroundSpot | null;
  readonly builtProjects?: ReadonlySet<string> | readonly string[];
  readonly collisionMap?: ZoneCollisionMap;
}

/**
 * Advances organic 2D area-wandering with friendly pauses, occasional glance
 * turns, slight natural pace variation, and full collision-safe movement!
 *
 * Cutscene Staging & Option-A Quest-Giver Pinning:
 * - While a Main Story or Side Quest cutscene bubble is open: ALL NPCs pause
 *   roaming (`walkPhase = 0`, calm breathing idle) and the trigger NPC(s) stand
 *   firmly at the trigger spot facing the player.
 * - Before triggering an active Main Story act in this zone: the primary
 *   quest-giver NPC waits calmly at the golden [!] trigger spot instead of
 *   wandering away across the map.
 */
export function updateZoneNpcs(
  npcs: TownNpcRuntime[],
  dtSec: number,
  options?: UpdateZoneNpcsOptions,
): void {
  const dt = Math.max(0, Math.min(0.1, Number.isFinite(dtSec) ? dtSec : 0.016));
  if (dt <= 0) return;

  const cutscene = getActiveStoryCutscene();
  if (cutscene.active) {
    const activeZone = options?.zone ?? npcs[0]?.zone;
    const shouldStageHere = !cutscene.zone || cutscene.zone === activeZone;
    const stagedIds = shouldStageHere
      ? resolvePinnedQuestNpcIds(npcs, cutscene.targetNpcIds)
      : [];
    const playerPos = options?.playerPos;

    for (const npc of npcs) {
      npc.walkPhase = 0;
      npc.idlePose = null;
      npc.stuckTime = 0;
      npc.pauseTimer = Math.max(npc.pauseTimer, 0.45);
      const stageIdx = stagedIds.indexOf(npc.id);
      if (stageIdx >= 0) {
        const stageColMap = resolveNpcZoneCollision(
          npc.zone,
          options?.collisionMap,
          options?.builtProjects,
        );
        const pt = resolvePinnedQuestNpcPoint(
          npc.zone,
          cutscene.triggerX,
          cutscene.triggerY,
          stageIdx,
          playerPos,
          stageColMap,
        );
        npc.x = pt.x;
        npc.y = pt.y;
        npc.targetX = pt.x;
        npc.targetY = pt.y;
        if (playerPos && Math.abs(playerPos.x - npc.x) > 3) {
          npc.facing = playerPos.x < npc.x ? 'left' : 'right';
          npc.dir = npc.facing === 'left' ? -1 : 1;
        }
      }
    }
    return;
  }

  const activeZone = options?.zone ?? npcs[0]?.zone;
  const activeStorySpot =
    options?.storySpot !== undefined
      ? options.storySpot
      : activeZone
        ? getActiveStoryGroundSpotForZone(activeZone)
        : null;
  const pinnedQuestIds = activeStorySpot
    ? resolvePinnedQuestNpcIds(npcs, activeStorySpot.node.targetNpcIds)
    : [];
  const cuicuishaLeader = npcs.find((n) => n.id === 'cuicuisha') ?? null;

  for (const npc of npcs) {
    const colMap = resolveNpcZoneCollision(
      npc.zone,
      options?.collisionMap,
      options?.builtProjects,
    );

    // If a newly built landmark now occupies the NPC's tile, nudge them smoothly to the nearest walkable spot
    if (!isPositionWalkable(npc.x, npc.y, colMap)) {
      const safe = findNearestWalkable(npc.x, npc.y, colMap, 48);
      if (safe) {
        npc.x = safe.x;
        npc.y = safe.y;
      }
    }

    // Option A: Quest-giver NPC waits calmly at the golden [!] trigger spot ready to talk
    const pinIdx = pinnedQuestIds.indexOf(npc.id);
    if (activeStorySpot && pinIdx >= 0) {
      const pt = resolvePinnedQuestNpcPoint(
        npc.zone,
        activeStorySpot.x,
        activeStorySpot.y,
        pinIdx,
        options?.playerPos,
        colMap,
      );
      npc.x = pt.x;
      npc.y = pt.y;
      npc.targetX = pt.x;
      npc.targetY = pt.y;
      npc.walkPhase = 0;
      npc.idlePose = null;
      npc.stuckTime = 0;
      npc.pauseTimer = 0.5;
      if (
        options?.playerPos &&
        Math.hypot(options.playerPos.x - npc.x, options.playerPos.y - npc.y) <= 150 &&
        Math.abs(options.playerPos.x - npc.x) > 4
      ) {
        npc.facing = options.playerPos.x < npc.x ? 'left' : 'right';
        npc.dir = npc.facing === 'left' ? -1 : 1;
      }
      continue;
    }

    // Tethered inseparable companion steering: 东东 always stays warmly beside 脆脆鲨
    // with Schmitt-trigger hysteresis, proportional speed matching, and side-lock (ZERO chattering!).
    if (npc.id === 'dongdong' && cuicuishaLeader) {
      const leaderMoving = cuicuishaLeader.pauseTimer <= 0 && cuicuishaLeader.curSpeed > 4;

      // Keep trailing side locked while leader is paused/glancing so casual head-turns never teleport target 48px!
      if (npc.followSide === undefined) {
        npc.followSide = npc.x <= cuicuishaLeader.x ? -1 : 1;
      }
      if (leaderMoving) {
        npc.followSide = cuicuishaLeader.facing === 'right' ? -1 : 1;
      }

      const sideOffset = npc.followSide * 36;
      let desiredX = Math.max(npc.minX, Math.min(npc.maxX, cuicuishaLeader.x + sideOffset));
      let desiredY = Math.max(npc.minY, Math.min(npc.maxY, cuicuishaLeader.y + 3));
      if (!isPositionWalkable(desiredX, desiredY, colMap)) {
        const altSide: -1 | 1 = npc.followSide === -1 ? 1 : -1;
        const altX = Math.max(npc.minX, Math.min(npc.maxX, cuicuishaLeader.x + altSide * 36));
        if (isPositionWalkable(altX, desiredY, colMap)) {
          npc.followSide = altSide;
          desiredX = altX;
        } else {
          desiredX = cuicuishaLeader.x;
          desiredY = cuicuishaLeader.y;
        }
      }
      npc.targetX = desiredX;
      npc.targetY = desiredY;

      const dx = desiredX - npc.x;
      const dy = desiredY - npc.y;
      const dist = Math.hypot(dx, dy);
      const leaderDist = Math.hypot(cuicuishaLeader.x - npc.x, cuicuishaLeader.y - npc.y);

      // Schmitt-trigger hysteresis: start walking at >14px (or >52px from leader); stop only when settled <=5.5px & <=44px
      let following = Boolean(npc.followActive);
      if (!following) {
        if (dist > 14 || leaderDist > 52) {
          following = true;
        }
      } else {
        if (!leaderMoving && dist <= 5.5 && leaderDist <= 44) {
          following = false;
        } else if (leaderMoving && dist <= 2.0 && leaderDist <= 38) {
          // Stay in smooth walk cadence matched to leader speed rather than snapping to idle!
          following = true;
        }
      }
      npc.followActive = following;

      if (following) {
        npc.pauseTimer = 0;
        npc.idlePose = null;
        // Proportional speed matching eliminates overshoot chattering against CuiCuiSha's 22 px/s stroll
        const leaderSpeed = Math.max(12, cuicuishaLeader.curSpeed || cuicuishaLeader.speed);
        let desiredSpeed: number;
        if (leaderDist > 66) {
          desiredSpeed = 36;
        } else if (leaderMoving) {
          desiredSpeed = Math.max(leaderSpeed * 0.55, Math.min(30, leaderSpeed + (dist - 8) * 1.1));
        } else {
          desiredSpeed = Math.max(10, Math.min(npc.speed, dist * 2.2));
        }
        npc.curSpeed += (desiredSpeed - npc.curSpeed) * Math.min(1, dt * 8);
        const stepLen = Math.min(dist, npc.curSpeed * dt);
        const vx = dist > 0.05 ? (dx / dist) * stepLen : 0;
        const vy = dist > 0.05 ? (dy / dist) * stepLen : 0;
        const moved = moveWithCollision(npc.x, npc.y, vx, vy, colMap);
        const nx = Math.max(npc.minX, Math.min(npc.maxX, moved.x));
        const ny = Math.max(npc.minY, Math.min(npc.maxY, moved.y));
        const actualDist = Math.hypot(nx - npc.x, ny - npc.y);
        if (actualDist >= 0.03 || leaderMoving) {
          npc.stuckTime = 0;
          // Deadzone-guarded facing prevents bang-bang left/right twitching near obstacles
          if (leaderMoving && dist < 16) {
            npc.facing = cuicuishaLeader.facing;
            npc.dir = npc.facing === 'left' ? -1 : 1;
          } else if (Math.abs(dx) > 4.5 && Math.abs(nx - npc.x) > 0.12) {
            npc.dir = nx >= npc.x ? 1 : -1;
            npc.facing = npc.dir < 0 ? 'left' : 'right';
          }
          npc.x = nx;
          npc.y = ny;
          npc.walkPhase = (npc.walkPhase + dt * 6.4) % 4;
        } else {
          npc.stuckTime += dt;
          if (npc.stuckTime > 0.35) {
            npc.followActive = false;
            npc.curSpeed = 0;
            npc.walkPhase = 0;
            npc.pauseTimer = 0.4;
          }
        }
      } else {
        npc.curSpeed = 0;
        npc.walkPhase = 0;
        npc.pauseTimer = 0.35;
        // Mirror CuiCuiSha's cozy living-world pause activity right beside him!
        npc.idlePose = cuicuishaLeader.pauseTimer > 0 ? (cuicuishaLeader.idlePose ?? null) : null;
        if (Math.abs(cuicuishaLeader.x - npc.x) > 8) {
          npc.facing = cuicuishaLeader.x < npc.x ? 'left' : 'right';
          npc.dir = npc.facing === 'left' ? -1 : 1;
        }
      }
      continue;
    }

    if (npc.pauseTimer > 0) {
      const prevPause = npc.pauseTimer;
      npc.pauseTimer = Math.max(0, npc.pauseTimer - dt);
      npc.walkPhase = 0;
      // Occasional casual glance left/right while pausing so standing NPCs feel alive
      if (prevPause > 0.7 && npc.pauseTimer <= 0.7 && Math.random() < 0.32) {
        npc.facing = npc.facing === 'left' ? 'right' : 'left';
      }
      if (npc.pauseTimer <= 0) {
        npc.idlePose = null;
        pickOrganicRoamTarget(npc, colMap);
      }
      continue;
    }

    const dx = npc.targetX - npc.x;
    const dy = npc.targetY - npc.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      npc.walkPhase = 0;
      const rolledPose = pickLivingPausePose(npc);
      if (rolledPose) preloadNb3Pose(townSpriteId(npc), rolledPose);
      npc.idlePose = rolledPose;
      npc.pauseTimer = rolledPose ? 2.4 + Math.random() * 2.8 : 1.3 + Math.random() * 2.2;
      continue;
    }

    const stepLen = Math.min(dist, npc.curSpeed * dt);
    const vx = (dx / dist) * stepLen;
    const vy = (dy / dist) * stepLen;
    const moved = moveWithCollision(npc.x, npc.y, vx, vy, colMap);

    // Clamp cleanly inside assigned 2D area
    const nx = Math.max(npc.minX, Math.min(npc.maxX, moved.x));
    const ny = Math.max(npc.minY, Math.min(npc.maxY, moved.y));
    const actualDist = Math.hypot(nx - npc.x, ny - npc.y);

    if (actualDist < 0.08) {
      npc.stuckTime += dt;
      if (npc.stuckTime > 0.32) {
        npc.walkPhase = 0;
        npc.stuckTime = 0;
        npc.pauseTimer = 1.1 + Math.random() * 1.8;
      }
    } else {
      npc.stuckTime = 0;
      if (Math.abs(nx - npc.x) > 0.04) {
        npc.dir = nx >= npc.x ? 1 : -1;
        npc.facing = npc.dir < 0 ? 'left' : 'right';
      }
      npc.x = nx;
      npc.y = ny;
      npc.walkPhase = (npc.walkPhase + dt * 6.4) % 4;
    }
  }
}

// =========================================================================
// HI-RES 72×96 PIXEL-ART NPC SPRITE GENERATOR & CACHE (ZERO shadowBlur)
// 1:1 native pixel density on 1280×720, matching hiResCharacterSprites.ts!
// =========================================================================

const NPC_SPRITE_W = 72;
const NPC_SPRITE_H = 96;
const NPC_WORLD_W = 36;
const NPC_WORLD_H = 48;
const NPC_OUTLINE = '#21130d';

const MAX_NPC_SPRITE_CACHE = 128;
const npcSpriteCache = new Map<string, HTMLCanvasElement>();

function getCachedNpcSprite(key: string): HTMLCanvasElement | undefined {
  const cached = npcSpriteCache.get(key);
  if (cached) {
    npcSpriteCache.delete(key);
    npcSpriteCache.set(key, cached);
  }
  return cached;
}

function setCachedNpcSprite(key: string, canvas: HTMLCanvasElement): void {
  if (canvas.width <= 0 || canvas.height <= 0) return;
  if (npcSpriteCache.has(key)) {
    const prev = npcSpriteCache.get(key);
    npcSpriteCache.delete(key);
    if (prev && prev !== canvas) {
      prev.width = 0;
      prev.height = 0;
    }
  } else if (npcSpriteCache.size >= MAX_NPC_SPRITE_CACHE) {
    const oldestKey = npcSpriteCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = npcSpriteCache.get(oldestKey);
      npcSpriteCache.delete(oldestKey);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
    }
  }
  npcSpriteCache.set(key, canvas);
}

interface ColorRamp {
  hi2: string;
  hi: string;
  base: string;
  sh: string;
  sh2: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((ch) => ch + ch).join('') : clean;
  const n = parseInt(full || '21130d', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${cl(r).toString(16).padStart(2, '0')}${cl(g).toString(16).padStart(2, '0')}${cl(b).toString(16).padStart(2, '0')}`;
}

/**
 * 5-tone hue-shifted pixel-art color ramp: warm sunlit highlights, cool deep shadows.
 */
function makeRamp(hex: string): ColorRamp {
  const [r, g, b] = hexToRgb(hex);
  const lift = (f: number, warm: number) =>
    rgbToHex(
      r + (255 - r) * f + warm,
      g + (255 - g) * f + warm * 0.4,
      b + (255 - b) * (f * 0.88)
    );
  const drop = (f: number, cool: number) =>
    rgbToHex(
      r * (1 - f) - cool * 0.5,
      g * (1 - f) - cool * 0.2,
      b * (1 - f) + cool * 0.7
    );
  return {
    hi2: lift(0.42, 6),
    hi: lift(0.22, 4),
    base: hex,
    sh: drop(0.22, 7),
    sh2: drop(0.42, 11),
  };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function hline(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  color: string
): void {
  const ix1 = Math.round(Math.min(x1, x2));
  const ix2 = Math.round(Math.max(x1, x2));
  ctx.fillStyle = color;
  ctx.fillRect(ix1, Math.round(y), ix2 - ix1 + 1, 1);
}

function fillEllipse(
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

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  const off = Math.floor(thickness / 2);
  ctx.fillStyle = color;
  for (let i = 0; i < 120; i++) {
    ctx.fillRect(ix0 - off, iy0 - off, thickness, thickness);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function fillSculptedShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yTop: number,
  yBot: number,
  halfWidthFn: (t: number) => number,
  ramp: ColorRamp,
  options?: { highlightRows?: number; shadowRows?: number; rimLeftHi?: boolean }
): void {
  const h = Math.max(1, yBot - yTop);
  const hiRows = options?.highlightRows ?? 3;
  const shRows = options?.shadowRows ?? 3;
  const rimLeftHi = options?.rimLeftHi ?? true;

  for (let y = yTop; y <= yBot; y++) {
    const t = (y - yTop) / h;
    const hw = Math.round(halfWidthFn(t));
    if (hw <= 0) continue;
    const lx = cx - hw;
    const rx = cx + hw - 1;
    hline(ctx, lx, rx, y, ramp.base);
    if (y - yTop < hiRows && hw >= 3) {
      const inset = y === yTop ? 1 : 2;
      hline(ctx, lx + inset, rx - inset - 1, y, y === yTop ? ramp.hi2 : ramp.hi);
    }
    if (rimLeftHi && hw >= 4 && t > 0.12 && t < 0.78) {
      px(ctx, lx + 1, y, ramp.hi);
    }
    if (hw >= 4 && t > 0.14) {
      px(ctx, rx, y, ramp.sh);
      if (hw >= 7 && t > 0.28) px(ctx, rx - 1, y, ramp.sh);
    }
    if (yBot - y < shRows && hw >= 2) {
      const col = y === yBot ? ramp.sh2 : ramp.sh;
      hline(ctx, lx + 1, rx - 1, y, col);
    }
  }
}

function applyPixelOutline(src: HTMLCanvasElement, outlineHex = NPC_OUTLINE): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const out = document.createElement('canvas');
  if (w <= 0 || h <= 0) {
    out.width = 0;
    out.height = 0;
    return out;
  }
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  const sCtx = src.getContext('2d');
  if (!oCtx || !sCtx) {
    out.width = 0;
    out.height = 0;
    return out;
  }
  let sData: Uint8ClampedArray;
  try {
    sData = sCtx.getImageData(0, 0, w, h).data;
  } catch {
    out.width = 0;
    out.height = 0;
    return out;
  }
  const [or, og, ob] = hexToRgb(outlineHex);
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

type NpcPose = 'walk0' | 'walk1' | 'walk2' | 'walk3' | 'idle0' | 'idle1';

function createRawSpriteCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const raw = document.createElement('canvas');
  raw.width = NPC_SPRITE_W;
  raw.height = NPC_SPRITE_H;
  const c = raw.getContext('2d');
  if (!c) {
    raw.width = 0;
    raw.height = 0;
    return [raw, null];
  }
  c.imageSmoothingEnabled = false;
  return [raw, c];
}

// =========================================================================
// 1. YARD — FOX BUTLER ("◆ 狐狸管家·阿东")
// Red fox in emerald apron, mail pouch with letter, crimson neckerchief
// =========================================================================
function buildFoxShopkeeperSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `fox72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 37;
  const isWave = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailSway = pose === 'walk1' || pose === 'idle1' ? -2 : pose === 'walk3' ? 2 : 0;
  const backLegY = pose === 'walk1' ? -3 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -3 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  const fur = makeRamp('#ea580c');
  const cream = makeRamp('#fff7ed');
  const linen = makeRamp('#f8ecd4');
  const apron = makeRamp('#15803d');
  const scarf = makeRamp('#dc2626');
  const pants = makeRamp('#334155');
  const boot = makeRamp('#6e3514');
  const stocking = makeRamp('#27272a');

  // 1. Lush fox plume tail
  const ty = 64 + bobY + tailSway;
  fillEllipse(c, cx - 9, 68 + bobY, 6, 5, fur.sh);
  fillEllipse(c, cx - 16, 67 + bobY + Math.round(tailSway * 0.5), 11, 7, fur.base);
  fillEllipse(c, cx - 21, ty - 2, 10, 8, fur.base);
  fillEllipse(c, cx - 19, ty - 6, 8, 4, fur.hi);
  rect(c, cx - 22, ty - 8, 6, 2, fur.hi2);
  fillEllipse(c, cx - 17, 71 + bobY + Math.round(tailSway * 0.5), 9, 3, fur.sh);
  rect(c, cx - 22, 72 + bobY + Math.round(tailSway * 0.5), 8, 2, fur.sh2);
  rect(c, cx - 14, ty, 4, 2, fur.hi);
  rect(c, cx - 23, ty + 2, 5, 2, fur.sh);
  fillEllipse(c, cx - 27, ty - 6, 5, 6, cream.base);
  fillEllipse(c, cx - 28, ty - 9, 3, 3, '#ffffff');
  rect(c, cx - 23, ty - 9, 3, 2, cream.base);
  rect(c, cx - 22, ty - 5, 3, 2, cream.base);
  rect(c, cx - 24, ty - 2, 3, 2, cream.sh);
  rect(c, cx - 31, ty - 12, 3, 3, '#ffffff');
  px(c, cx - 31, ty - 13, '#ffffff');

  // 2. Legs & polished leather boots
  const drawFoxLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 69 + dy;
    const bootTop = 81 + dy;
    rect(c, lx, legTop, 6, 13, isFront ? pants.base : pants.sh);
    rect(c, lx + 1, legTop, 2, 12, isFront ? pants.hi : pants.base);
    rect(c, lx + 5, legTop, 1, 12, pants.sh2);
    hline(c, lx, lx + 5, bootTop - 1, pants.sh2);

    const bx = lx - 1;
    rect(c, bx, bootTop, 8, 8, boot.base);
    rect(c, bx + 7, bootTop + 3, 3, 5, boot.base);
    rect(c, bx, bootTop, 8, 2, boot.sh);
    hline(c, bx + 1, bx + 6, bootTop, boot.hi);
    rect(c, bx + 2, bootTop + 2, 4, 2, boot.hi);
    rect(c, bx + 6, bootTop + 4, 3, 2, '#d97706');
    px(c, bx + 7, bootTop + 4, '#fbbf24');
    rect(c, bx + 1, bootTop + 2, 2, 2, '#facc15');
    rect(c, bx, bootTop + 7, 10, 2, '#2a1206');
    px(c, bx + 4, bootTop + 7, '#451a03');
  };
  drawFoxLeg(cx - 7 + backLegX, backLegY, false);
  drawFoxLeg(cx + 1 + frontLegX, frontLegY, true);

  // 3. Torso: cream linen shirt + emerald apron + mail pouch with letter
  const torsoTop = 47 + bobY;
  const torsoBot = 70 + bobY;
  rect(c, cx - 3, torsoTop - 4, 6, 5, fur.base);
  rect(c, cx - 2, torsoTop - 4, 4, 2, fur.sh);
  rect(c, cx - 1, torsoTop - 2, 3, 3, cream.base);

  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 9.2 - t * 0.9, linen, {
    highlightRows: 2,
    shadowRows: 2,
    rimLeftHi: true,
  });
  rect(c, cx + 1, torsoTop + 2, 1, 7, linen.sh);

  // Emerald apron
  rect(c, cx - 11, torsoTop + 14, 3, 4, apron.sh);
  rect(c, cx - 12, torsoTop + 17, 2, 4, apron.base);
  rect(c, cx - 6, torsoTop, 2, 6, apron.base);
  rect(c, cx - 6, torsoTop, 1, 5, apron.hi);
  rect(c, cx + 5, torsoTop, 2, 6, apron.base);
  rect(c, cx + 5, torsoTop, 1, 5, apron.hi);
  rect(c, cx - 6, torsoTop + 4, 13, 11, apron.base);
  hline(c, cx - 6, cx + 6, torsoTop + 4, apron.hi);
  rect(c, cx - 5, torsoTop + 5, 2, 9, apron.hi);
  rect(c, cx + 5, torsoTop + 5, 2, 10, apron.sh);
  px(c, cx - 5, torsoTop + 5, '#fde047');
  px(c, cx + 5, torsoTop + 5, '#fde047');

  // Brass butler nameplate pin
  rect(c, cx + 1, torsoTop + 7, 5, 3, '#b45309');
  rect(c, cx + 2, torsoTop + 7, 3, 2, '#facc15');
  px(c, cx + 2, torsoTop + 7, '#fef9c3');

  // Apron waist sash & lower skirt
  rect(c, cx - 8, torsoTop + 14, 17, 2, apron.sh2);
  hline(c, cx - 8, cx + 8, torsoTop + 14, apron.hi);
  fillSculptedShape(c, cx, torsoTop + 15, torsoTop + 26, (t) => 8.5 + t * 1.4, apron, {
    highlightRows: 1,
    shadowRows: 2,
    rimLeftHi: true,
  });
  rect(c, cx - 4, torsoTop + 16, 1, 9, apron.sh);
  rect(c, cx + 5, torsoTop + 16, 1, 9, apron.sh);
  hline(c, cx - 8, cx + 8, torsoTop + 24, apron.hi);

  // Leather mail pouch slung at hip + sealed white letter peeking out!
  const pX = cx - 4;
  const pY = torsoTop + 16;
  drawPixelLine(c, cx - 7, torsoTop + 2, pX + 5, pY, 1, '#92400e'); // Mail satchel strap
  // White wax-sealed envelope peeking out of mail pouch
  rect(c, pX + 2, pY - 4, 7, 5, '#ffffff');
  hline(c, pX + 2, pX + 8, pY - 4, '#e2e8f0');
  px(c, pX + 5, pY - 2, '#dc2626'); // Crimson wax seal!
  // Pencil beside letter
  drawPixelLine(c, pX + 1, pY + 1, pX - 1, pY - 4, 1, '#facc15');
  px(c, pX - 2, pY - 5, '#fda4af');
  // Mail pouch leather pocket body
  rect(c, pX, pY, 10, 7, '#78350f');
  rect(c, pX + 1, pY + 1, 8, 5, '#b45309');
  hline(c, pX, pX + 9, pY, '#d97706');
  rect(c, pX + 4, pY + 2, 2, 2, '#facc15'); // Brass mail-pouch clasp

  // 4. Crimson neckerchief
  const ny = torsoTop - 1;
  const scarfFlutter = tailSway < 0 ? -1 : 0;
  rect(c, cx - 12, ny + 3 + scarfFlutter, 5, 4, scarf.base);
  rect(c, cx - 14, ny + 5 + scarfFlutter, 4, 4, scarf.sh);
  rect(c, cx - 11, ny + 3 + scarfFlutter, 3, 1, scarf.hi);
  px(c, cx - 13, ny + 8 + scarfFlutter, '#fde047');
  rect(c, cx - 8, ny, 16, 4, scarf.base);
  hline(c, cx - 7, cx + 6, ny, scarf.hi);
  hline(c, cx - 7, cx + 7, ny + 3, scarf.sh);
  rect(c, cx + 1, ny + 2, 5, 4, scarf.sh);
  rect(c, cx + 2, ny + 2, 3, 3, scarf.hi);
  rect(c, cx + 2, ny + 5, 4, 3, scarf.base);
  rect(c, cx + 3, ny + 7, 2, 2, scarf.sh);

  // 5. Arms
  const lArmX = cx - 11;
  const lArmY = torsoTop + 2 - Math.round(armSwing * 0.5);
  rect(c, lArmX, lArmY, 4, 8, linen.base);
  rect(c, lArmX, lArmY, 2, 7, linen.hi);
  rect(c, lArmX + 3, lArmY + 1, 1, 7, linen.sh);
  rect(c, lArmX - 1, lArmY + 7, 5, 2, linen.hi2);
  hline(c, lArmX - 1, lArmX + 3, lArmY + 8, linen.sh);
  rect(c, lArmX, lArmY + 9, 4, 6, stocking.base);
  rect(c, lArmX + 1, lArmY + 9, 1, 5, stocking.hi);
  rect(c, lArmX, lArmY + 14, 4, 3, stocking.sh2);
  px(c, lArmX + 2, lArmY + 16, '#52525b');

  if (isWave) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 14, torsoTop - 1, 4, linen.base);
    drawPixelLine(c, cx + 9, torsoTop + 3, cx + 13, torsoTop - 2, 2, linen.hi);
    rect(c, cx + 13, torsoTop - 3, 3, 4, linen.hi2);
    drawPixelLine(c, cx + 15, torsoTop - 2, cx + 18, torsoTop - 8, 4, stocking.base);
    drawPixelLine(c, cx + 15, torsoTop - 3, cx + 17, torsoTop - 8, 1, stocking.hi);
    fillEllipse(c, cx + 19, torsoTop - 10, 3, 3, stocking.base);
    rect(c, cx + 18, torsoTop - 11, 2, 2, '#52525b');
    px(c, cx + 18, torsoTop - 13, '#71717a');
    px(c, cx + 20, torsoTop - 12, '#71717a');
  } else {
    const rArmX = cx + 8;
    const rArmY = torsoTop + 2 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 4, 8, linen.base);
    rect(c, rArmX, rArmY, 2, 7, linen.hi);
    rect(c, rArmX + 3, rArmY + 1, 1, 7, linen.sh);
    rect(c, rArmX, rArmY + 7, 5, 2, linen.hi2);
    hline(c, rArmX, rArmX + 4, rArmY + 8, linen.sh);
    rect(c, rArmX + 1, rArmY + 9, 4, 6, stocking.base);
    rect(c, rArmX + 1, rArmY + 9, 1, 5, stocking.hi);
    rect(c, rArmX + 1, rArmY + 14, 4, 3, stocking.sh2);
    px(c, rArmX + 3, rArmY + 16, '#52525b');
  }

  // 6. Fox ears
  const headTop = 22 + bobY;
  const headBot = 44 + bobY;
  const headCx = cx + 1;

  for (let row = 0; row < 17; row++) {
    const y = headTop - 15 + row;
    const w = Math.max(2, Math.round(2 + (row / 16) * 10));
    const x = headCx - 14 + Math.round((row / 16) * 3) - Math.floor(w * 0.15);
    const col = row < 5 ? '#1e293b' : row < 7 ? fur.sh2 : fur.base;
    rect(c, x, y, w, 1, col);
    if (row >= 5 && row < 15) px(c, x, y, fur.hi);
    if (row >= 6 && w >= 5) {
      rect(c, x + 3, y, Math.max(2, w - 4), 1, row > 11 ? '#ffffff' : cream.base);
    }
  }
  rect(c, headCx - 9, headTop - 3, 3, 2, '#ffffff');

  for (let row = 0; row < 16; row++) {
    const y = headTop - 14 + row;
    const w = Math.max(2, Math.round(2 + (row / 15) * 9));
    const x = headCx + 3 + Math.round((1 - row / 15) * 4);
    const col = row < 4 ? '#1e293b' : row < 6 ? fur.sh2 : fur.base;
    rect(c, x, y, w, 1, col);
    if (row >= 5 && row < 14) px(c, x + w - 1, y, fur.sh);
    if (row >= 6 && w >= 5) {
      rect(c, x + 1, y, Math.max(2, w - 4), 1, row > 10 ? '#ffffff' : cream.base);
    }
  }
  rect(c, headCx + 5, headTop - 2, 2, 2, '#ffffff');

  // 7. V-shaped fox head & pointed muzzle
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.28) return 13 * (0.58 + (t / 0.28) * 0.3);
      if (t < 0.62) return 13 * (0.88 + ((t - 0.28) / 0.34) * 0.16);
      const u = (t - 0.62) / 0.38;
      return 13 * (1.04 * (1 - u * 0.68));
    },
    fur,
    { highlightRows: 3, shadowRows: 2, rimLeftHi: true }
  );
  rect(c, headCx - 4, headTop - 2, 7, 3, fur.hi);
  rect(c, headCx - 2, headTop - 3, 3, 2, fur.hi2);

  // Fluffy cheek tufts
  rect(c, headCx - 16, headTop + 10, 6, 3, fur.base);
  rect(c, headCx - 18, headTop + 11, 4, 2, fur.hi);
  rect(c, headCx - 17, headTop + 13, 10, 4, cream.base);
  rect(c, headCx - 19, headTop + 14, 5, 2, '#ffffff');
  rect(c, headCx - 15, headTop + 17, 9, 3, cream.base);
  rect(c, headCx - 13, headTop + 19, 8, 2, cream.sh);

  fillSculptedShape(
    c,
    headCx + 1,
    headTop + 14,
    headBot,
    (t) => Math.max(3, 12.5 * (1 - t * 0.65)),
    cream,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );

  const snoutY = headTop + 12;
  rect(c, headCx + 7, snoutY, 9, 3, fur.base);
  hline(c, headCx + 8, headCx + 14, snoutY, fur.hi);
  rect(c, headCx + 14, snoutY + 1, 4, 2, fur.base);
  rect(c, headCx + 6, snoutY + 3, 12, 4, cream.base);
  hline(c, headCx + 8, headCx + 17, snoutY + 3, '#ffffff');
  rect(c, headCx + 15, snoutY + 3, 4, 3, cream.base);
  rect(c, headCx + 7, snoutY + 7, 9, 2, cream.sh);
  rect(c, headCx + 16, snoutY + 1, 4, 3, '#1c1917');
  rect(c, headCx + 17, snoutY + 4, 2, 1, '#1c1917');
  px(c, headCx + 17, snoutY + 1, '#78716c');
  hline(c, headCx + 9, headCx + 15, snoutY + 6, '#7c2d12');
  px(c, headCx + 8, snoutY + 5, '#7c2d12');
  px(c, headCx + 16, snoutY + 5, '#7c2d12');

  // 8. Eyes
  const eyeY = headTop + 9;
  if (blink) {
    hline(c, headCx - 5, headCx - 1, eyeY + 2, NPC_OUTLINE);
    px(c, headCx - 6, eyeY + 3, NPC_OUTLINE);
    px(c, headCx, eyeY + 3, NPC_OUTLINE);
    hline(c, headCx + 5, headCx + 8, eyeY + 2, NPC_OUTLINE);
    px(c, headCx + 4, eyeY + 3, NPC_OUTLINE);
    px(c, headCx + 9, eyeY + 3, NPC_OUTLINE);
  } else {
    rect(c, headCx - 5, eyeY, 4, 5, '#1c120c');
    hline(c, headCx - 6, headCx - 1, eyeY, '#1c120c');
    rect(c, headCx - 4, eyeY + 3, 3, 2, '#d97706');
    rect(c, headCx - 3, eyeY + 4, 2, 1, '#fbbf24');
    rect(c, headCx - 5, eyeY + 1, 2, 2, '#ffffff');
    px(c, headCx - 2, eyeY + 3, '#fef3c7');

    rect(c, headCx + 5, eyeY, 3, 5, '#1c120c');
    hline(c, headCx + 5, headCx + 8, eyeY, '#1c120c');
    rect(c, headCx + 5, eyeY + 3, 3, 2, '#d97706');
    rect(c, headCx + 6, eyeY + 4, 2, 1, '#fbbf24');
    rect(c, headCx + 5, eyeY + 1, 2, 2, '#ffffff');
  }
  hline(c, headCx - 5, headCx - 2, eyeY - 2, fur.sh2);
  hline(c, headCx + 5, headCx + 7, eyeY - 2, fur.sh2);
  rect(c, headCx - 8, eyeY + 5, 3, 2, '#fda4af');
  rect(c, headCx + 7, eyeY + 5, 2, 2, '#fda4af');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

// =========================================================================
// 2. YARD — CALICO GARDENER ("◆ 三花猫园丁·阿橘")
// Warm orange-and-cream calico cat with straw sunhat, denim overalls & flower sprig
// =========================================================================
function buildCalicoGardenerSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `calico72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 36;
  const isHoldFlower = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailSway = pose === 'walk1' || pose === 'idle1' ? -2 : pose === 'walk3' ? 2 : 0;
  const backLegY = pose === 'walk1' ? -2 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -2 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  const cream = makeRamp('#fef3c7'); // Warm creamy calico coat
  const ginger = makeRamp('#f97316'); // Bright ginger-orange tabby patches
  const cocoa = makeRamp('#44261a'); // Espresso calico spot patches
  const straw = makeRamp('#eab308'); // Woven straw sunhat
  const denim = makeRamp('#3b82f6'); // Garden denim overalls
  const tee = makeRamp('#fffbeb'); // Soft cream gardening tee
  const boot = makeRamp('#15803d'); // Mossy-green garden rain boots

  // 1. Graceful upright curved tricolor cat tail (S-curve rising behind back!)
  const ty = 64 + bobY + tailSway;
  drawPixelLine(c, cx - 8, 69 + bobY, cx - 17, ty, 5, cream.base);
  drawPixelLine(c, cx - 17, ty, cx - 22, ty - 11, 4, ginger.base);
  drawPixelLine(c, cx - 22, ty - 11, cx - 18, ty - 17, 4, cocoa.base);
  // Crisp highlight along tail curve & bright ginger stripe ring
  rect(c, cx - 16, ty - 4, 3, 3, ginger.hi);
  rect(c, cx - 23, ty - 12, 2, 3, ginger.hi2);
  rect(c, cx - 19, ty - 18, 3, 2, '#ffffff'); // Cute creamy tail tip

  // 2. Denim pant cuffs & mossy-green rubber garden boots
  const drawCatLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 71 + dy;
    const bootTop = 80 + dy;
    rect(c, lx, legTop, 6, 10, isFront ? denim.base : denim.sh);
    rect(c, lx + 1, legTop, 2, 9, isFront ? denim.hi : denim.base);
    // Rolled denim cuff
    rect(c, lx - 1, bootTop - 2, 8, 2, '#93c5fd');
    hline(c, lx - 1, lx + 6, bootTop - 1, denim.sh);
    // Moss-green rubber gardening boot with yellow top trim
    const bx = lx - 1;
    rect(c, bx, bootTop, 8, 9, boot.base);
    rect(c, bx + 7, bootTop + 4, 3, 5, boot.base);
    hline(c, bx, bx + 7, bootTop, '#fde047'); // Sunny yellow boot collar trim
    rect(c, bx + 1, bootTop + 2, 3, 5, boot.hi);
    px(c, bx + 8, bootTop + 5, boot.hi2);
    rect(c, bx, bootTop + 8, 10, 1, '#14532d'); // Sole ends at y=89
  };
  drawCatLeg(cx - 7 + backLegX, backLegY, false);
  drawCatLeg(cx + 2 + frontLegX, frontLegY, true);

  // 3. Torso: cream gardening tee + indigo denim overalls + flower sprig in pocket!
  const torsoTop = 48 + bobY;
  const torsoBot = 72 + bobY;
  // Soft cream cat neck
  rect(c, cx - 3, torsoTop - 3, 6, 4, cream.base);
  // Cream gardening tee underneath
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 9.8 + Math.sin(t * Math.PI) * 1.0, tee, {
    highlightRows: 2,
    shadowRows: 2,
    rimLeftHi: true,
  });
  // Green leafy neckband ribbon
  rect(c, cx - 6, torsoTop, 12, 2, '#16a34a');
  px(c, cx + 2, torsoTop + 1, '#bbf7d0');

  // Denim overall straps & chest bib
  rect(c, cx - 7, torsoTop + 1, 3, 7, denim.base);
  rect(c, cx - 7, torsoTop + 1, 1, 6, denim.hi);
  rect(c, cx + 5, torsoTop + 1, 3, 7, denim.base);
  rect(c, cx + 5, torsoTop + 1, 1, 6, denim.hi);

  fillSculptedShape(
    c,
    cx,
    torsoTop + 6,
    torsoBot,
    (t) => 9.2 + t * 1.4,
    denim,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: true }
  );
  // Brass overall strap buttons
  rect(c, cx - 6, torsoTop + 7, 2, 2, '#facc15');
  rect(c, cx + 5, torsoTop + 7, 2, 2, '#facc15');
  // Gold denim topstitching waist seam
  hline(c, cx - 9, cx + 9, torsoTop + 15, '#93c5fd');

  // Front overall bib pocket with tiny garden trowel & blooming sakura sprig!
  rect(c, cx - 4, torsoTop + 10, 9, 6, denim.sh);
  rect(c, cx - 3, torsoTop + 11, 7, 4, denim.base);
  hline(c, cx - 4, cx + 4, torsoTop + 10, denim.hi2);
  // Tiny blooming pink flower sprig peeking from pocket!
  drawPixelLine(c, cx - 1, torsoTop + 10, cx - 2, torsoTop + 6, 1, '#22c55e');
  rect(c, cx - 3, torsoTop + 4, 3, 3, '#f472b6');
  px(c, cx - 2, torsoTop + 5, '#fef08a');
  // Tiny metallic garden trowel handle peeking on right of pocket
  rect(c, cx + 2, torsoTop + 7, 2, 3, '#b45309');
  px(c, cx + 2, torsoTop + 6, '#e2e8f0');

  // 4. Arms & calico mittens/paws
  const lArmX = cx - 13;
  const lArmY = torsoTop + 2 - Math.round(armSwing * 0.5);
  rect(c, lArmX, lArmY, 4, 7, tee.base);
  rect(c, lArmX, lArmY, 2, 6, '#ffffff');
  // Ginger-and-cream calico forearm & cute round cat paw
  rect(c, lArmX, lArmY + 7, 4, 6, ginger.base);
  rect(c, lArmX + 1, lArmY + 7, 2, 4, ginger.hi);
  fillEllipse(c, lArmX + 2, lArmY + 14, 3, 3, '#ffffff');

  if (isHoldFlower) {
    // Cheerfully raises a lush blooming sakura/daisy flower sprig!
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop - 1, 4, tee.base);
    drawPixelLine(c, cx + 15, torsoTop - 1, cx + 18, torsoTop - 7, 4, cream.base);
    rect(c, cx + 15, torsoTop - 5, 3, 3, ginger.base); // Calico wrist spot
    fillEllipse(c, cx + 19, torsoTop - 8, 3, 3, '#ffffff');
    // Stem + leafy sprig + bright 5-petal sakura blossom!
    drawPixelLine(c, cx + 19, torsoTop - 10, cx + 22, torsoTop - 19, 1, '#16a34a');
    rect(c, cx + 17, torsoTop - 14, 3, 2, '#22c55e');
    rect(c, cx + 21, torsoTop - 15, 3, 2, '#4ade80');
    rect(c, cx + 20, torsoTop - 22, 5, 5, '#f9a8d4');
    px(c, cx + 22, torsoTop - 23, '#fbcfe8');
    px(c, cx + 22, torsoTop - 20, '#fde047'); // Golden flower center
    px(c, cx + 20, torsoTop - 20, '#f472b6');
    px(c, cx + 24, torsoTop - 20, '#f472b6');
  } else {
    const rArmX = cx + 9;
    const rArmY = torsoTop + 2 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 4, 7, tee.base);
    rect(c, rArmX, rArmY, 2, 6, '#ffffff');
    rect(c, rArmX + 1, rArmY + 7, 4, 6, cream.base);
    rect(c, rArmX + 2, rArmY + 8, 3, 3, cocoa.base); // Calico arm patch
    fillEllipse(c, rArmX + 3, rArmY + 14, 3, 3, '#ffffff');
  }

  // 5. Rounded tricolor calico cat head (with distinct ginger & espresso calico patches!)
  const headTop = 24 + bobY;
  const headBot = 47 + bobY;
  const headCx = cx + 1;

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      // Soft adorable rounded feline head with fluffy side cheeks
      const dome = Math.sin(t * Math.PI);
      return 14.2 * (0.58 + dome * 0.45);
    },
    cream,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Calico patch 1: warm ginger-orange patch over left ear/temple/cheek + tabby stripes!
  fillEllipse(c, headCx - 8, headTop + 6, 7, 6, ginger.base);
  rect(c, headCx - 13, headTop + 5, 4, 2, ginger.hi);
  hline(c, headCx - 12, headCx - 8, headTop + 8, ginger.sh2); // Tabby cheek stripe!
  hline(c, headCx - 13, headCx - 9, headTop + 11, ginger.sh);
  // Calico patch 2: dark espresso patch on right forehead/temple!
  fillEllipse(c, headCx + 8, headTop + 5, 5, 5, cocoa.base);
  rect(c, headCx + 6, headTop + 3, 3, 2, cocoa.hi);

  // Fluffy feline side cheek tufts & tiny whiskers
  rect(c, headCx - 16, headTop + 12, 3, 3, ginger.base);
  rect(c, headCx - 15, headTop + 15, 3, 2, cream.base);
  hline(c, headCx - 17, headCx - 14, headTop + 14, '#78350f'); // Left whisker
  hline(c, headCx + 14, headCx + 17, headTop + 14, '#78350f'); // Right whisker
  hline(c, headCx + 14, headCx + 16, headTop + 16, '#78350f');

  // Sweet snowy cat muzzle, tiny pink triangle nose & `:3` cat smile!
  const snoutY = headTop + 13;
  fillEllipse(c, headCx + 5, snoutY + 3, 7, 4, '#ffffff');
  rect(c, headCx + 7, snoutY, 3, 2, '#fb7185'); // Cute pink cat nose
  px(c, headCx + 8, snoutY + 2, '#f43f5e');
  // Iconic `:3` happy cat mouth
  px(c, headCx + 6, snoutY + 4, '#5c2d0c');
  px(c, headCx + 7, snoutY + 3, '#5c2d0c');
  px(c, headCx + 8, snoutY + 4, '#5c2d0c');
  px(c, headCx + 9, snoutY + 3, '#5c2d0c');
  px(c, headCx + 10, snoutY + 4, '#5c2d0c');

  // Bright emerald-green expressive feline eyes
  const eyeY = headTop + 10;
  if (blink) {
    hline(c, headCx - 5, headCx - 1, eyeY + 2, NPC_OUTLINE);
    px(c, headCx - 6, eyeY + 3, NPC_OUTLINE);
    hline(c, headCx + 5, headCx + 8, eyeY + 2, NPC_OUTLINE);
    px(c, headCx + 9, eyeY + 3, NPC_OUTLINE);
  } else {
    rect(c, headCx - 5, eyeY, 4, 5, '#14532d');
    rect(c, headCx - 4, eyeY + 2, 3, 3, '#22c55e');
    rect(c, headCx - 4, eyeY + 3, 2, 2, '#86efac');
    rect(c, headCx - 5, eyeY + 1, 2, 2, '#ffffff');

    rect(c, headCx + 5, eyeY, 3, 5, '#14532d');
    rect(c, headCx + 5, eyeY + 2, 3, 3, '#22c55e');
    rect(c, headCx + 6, eyeY + 3, 2, 2, '#86efac');
    rect(c, headCx + 5, eyeY + 1, 2, 2, '#ffffff');
  }
  rect(c, headCx - 9, eyeY + 5, 3, 2, '#fda4af');
  rect(c, headCx + 9, eyeY + 5, 2, 2, '#fda4af');

  // 6. Wide woven golden STRAW SUNHAT (`草帽`) with perky calico ears poking through & daisy!
  const hatY = headTop - 5;
  // Wide sunlit brim shading the brow
  fillEllipse(c, headCx, hatY + 7, 19, 4, straw.base);
  hline(c, headCx - 17, headCx + 16, hatY + 5, straw.hi2);
  hline(c, headCx - 18, headCx + 17, hatY + 8, straw.sh);
  // Woven straw criss-cross texture pixels on brim
  for (let wx = -14; wx <= 14; wx += 4) {
    px(c, headCx + wx, hatY + 6, straw.sh);
    px(c, headCx + wx + 2, hatY + 7, straw.hi);
  }
  // Rounded woven sunhat dome crown
  fillSculptedShape(
    c,
    headCx,
    hatY - 4,
    hatY + 5,
    (t) => 11.5 * (0.65 + Math.sin(t * Math.PI * 0.65) * 0.4),
    straw,
    { highlightRows: 2, shadowRows: 1, rimLeftHi: true }
  );
  // Crimson ribbon band around hat crown + cute white-and-yellow daisy tucked on side!
  rect(c, headCx - 11, hatY + 3, 22, 2, '#dc2626');
  hline(c, headCx - 10, headCx + 8, hatY + 3, '#f87171');
  rect(c, headCx + 6, hatY, 5, 5, '#ffffff');
  px(c, headCx + 8, hatY + 2, '#facc15'); // Daisy center
  rect(c, headCx + 11, hatY + 2, 2, 2, '#22c55e'); // Tiny leaf

  // Perky triangular cat ears poking adorably out of the straw sunhat!
  // Left ginger cat ear
  for (let r = 0; r < 9; r++) {
    const w = Math.max(2, Math.round(2 + (r / 8) * 6));
    rect(c, headCx - 13 + Math.round(r * 0.2), hatY - 6 + r, w, 1, r < 2 ? ginger.hi : ginger.base);
    if (r >= 3 && w >= 5) rect(c, headCx - 11 + Math.round(r * 0.2), hatY - 6 + r, w - 3, 1, '#fda4af');
  }
  // Right dark-espresso calico cat ear
  for (let r = 0; r < 9; r++) {
    const w = Math.max(2, Math.round(2 + (r / 8) * 6));
    rect(c, headCx + 6 - Math.round(r * 0.15), hatY - 6 + r, w, 1, r < 2 ? cocoa.hi : cocoa.base);
    if (r >= 3 && w >= 5) rect(c, headCx + 7 - Math.round(r * 0.15), hatY - 6 + r, w - 3, 1, '#fda4af');
  }

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

// =========================================================================
// 3. POND — BEAVER ANGLER ("◆ 河狸钓翁·老木")
// Sturdy brown beaver with reed fishing hat, khaki multi-pocket vest & flat checkered tail
// =========================================================================
function buildBeaverAnglerSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `beaver72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 37;
  const isCast = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailBob = pose === 'walk1' ? -1 : pose === 'walk3' ? 1 : 0;
  const backLegY = pose === 'walk1' ? -2 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -2 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  const fur = makeRamp('#78350f'); // Rich chestnut-umber beaver fur
  const cheek = makeRamp('#d6a87c'); // Warm tan beaver cheeks & muzzle
  const vest = makeRamp('#a89262'); // Khaki multi-pocket fishing vest
  const shirt = makeRamp('#b91c1c'); // Cozy red flannel under-shirt
  const reed = makeRamp('#ca8a04'); // Woven reed fishing hat
  const tailCol = makeRamp('#3f322c'); // Flat dark leather-checkered beaver paddle tail
  const boot = makeRamp('#365314'); // Waterproof olive-green angler wading boots

  // 1. SIGNATURE FLAT CHECKERED BEAVER PADDLE TAIL (thick & unmistakably beaver!)
  const ty = 74 + bobY + tailBob;
  fillEllipse(c, cx - 18, ty, 13, 6, tailCol.base);
  fillEllipse(c, cx - 19, ty - 2, 11, 3, tailCol.hi);
  fillEllipse(c, cx - 18, ty + 3, 11, 2, tailCol.sh2);
  // Crisp checkered scale cross-hatch pattern across the flat paddle tail!
  for (let dx = -28; dx <= -9; dx += 4) {
    px(c, cx + dx, ty - 2, tailCol.sh2);
    px(c, cx + dx + 2, ty, tailCol.sh2);
    px(c, cx + dx, ty + 2, tailCol.sh2);
    px(c, cx + dx + 1, ty - 1, tailCol.hi2);
    px(c, cx + dx + 3, ty + 1, tailCol.hi);
  }

  // 2. Sturdy short beaver legs & waterproof wading boots
  const drawBeaverLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 73 + dy;
    const bootTop = 80 + dy;
    rect(c, lx, legTop, 8, 8, isFront ? '#4b5563' : '#374151');
    rect(c, lx + 1, legTop, 3, 7, '#6b7280');
    const bx = lx - 1;
    rect(c, bx, bootTop, 9, 9, boot.base);
    rect(c, bx + 8, bootTop + 4, 3, 5, boot.base);
    hline(c, bx, bx + 8, bootTop, boot.hi2);
    rect(c, bx + 1, bootTop + 2, 3, 5, boot.hi);
    rect(c, bx, bootTop + 8, 11, 1, '#1a2e05');
  };
  drawBeaverLeg(cx - 9 + backLegX, backLegY, false);
  drawBeaverLeg(cx + 2 + frontLegX, frontLegY, true);

  // 3. Stout torso: red flannel shirt + khaki multi-pocket angler vest!
  const torsoTop = 47 + bobY;
  const torsoBot = 74 + bobY;
  // Red plaid flannel base
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 12.6 + Math.sin(t * Math.PI) * 2.0,
    shirt,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Flannel plaid lines across chest V-neck
  hline(c, cx - 5, cx + 6, torsoTop + 3, '#7f1d1d');
  hline(c, cx - 4, cx + 5, torsoTop + 7, '#7f1d1d');
  rect(c, cx + 1, torsoTop + 1, 1, 9, '#fef2f2');

  // Khaki multi-pocket fishing vest wrapping over flannel!
  fillSculptedShape(
    c,
    cx,
    torsoTop + 2,
    torsoBot - 1,
    (t) => 13.0 + Math.sin(t * Math.PI) * 2.0,
    vest,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Open front V-neck revealing red flannel & center brass zipper
  rect(c, cx - 1, torsoTop + 2, 5, 7, shirt.base);
  hline(c, cx - 1, cx + 3, torsoTop + 4, '#7f1d1d');
  rect(c, cx + 1, torsoTop + 9, 2, 14, vest.sh2); // Zipper track
  for (let zy = torsoTop + 10; zy < torsoTop + 22; zy += 3) {
    px(c, cx + 1, zy, '#fde047'); // Zipper teeth
  }

  // FOUR detailed angler vest pockets + red-and-white fishing bobber + metal D-ring!
  // Upper-left tackle pocket
  rect(c, cx - 10, torsoTop + 6, 7, 5, vest.sh);
  rect(c, cx - 9, torsoTop + 7, 5, 3, vest.base);
  hline(c, cx - 10, cx - 4, torsoTop + 6, vest.hi2);
  px(c, cx - 7, torsoTop + 8, '#78350f');
  // Upper-right lure pocket with shiny red-white fishing bobber dangling!
  rect(c, cx + 5, torsoTop + 6, 7, 5, vest.sh);
  rect(c, cx + 6, torsoTop + 7, 5, 3, vest.base);
  hline(c, cx + 5, cx + 11, torsoTop + 6, vest.hi2);
  rect(c, cx + 8, torsoTop + 11, 3, 2, '#ef4444'); // Red bobber top
  rect(c, cx + 8, torsoTop + 13, 3, 2, '#ffffff'); // White bobber bottom
  // Lower-left & lower-right cargo gear pockets
  rect(c, cx - 11, torsoTop + 14, 8, 7, vest.sh);
  rect(c, cx - 10, torsoTop + 15, 6, 5, vest.base);
  hline(c, cx - 11, cx - 4, torsoTop + 14, vest.hi2);
  rect(c, cx + 4, torsoTop + 14, 8, 7, vest.sh);
  rect(c, cx + 5, torsoTop + 15, 6, 5, vest.base);
  hline(c, cx + 4, cx + 11, torsoTop + 14, vest.hi2);

  // 4. Sturdy flannel sleeves & beaver paws (+ bamboo fishing rod in idle1!)
  const lArmX = cx - 16;
  const lArmY = torsoTop + 3 - Math.round(armSwing * 0.5);
  rect(c, lArmX, lArmY, 5, 10, shirt.base);
  rect(c, lArmX, lArmY, 2, 9, shirt.hi);
  hline(c, lArmX, lArmX + 4, lArmY + 4, '#7f1d1d');
  rect(c, lArmX, lArmY + 10, 5, 5, fur.base);
  fillEllipse(c, lArmX + 2, lArmY + 15, 3, 3, fur.sh);

  if (isCast) {
    // Raises a crisp bamboo fishing pole with bobber!
    drawPixelLine(c, cx + 11, torsoTop + 5, cx + 17, torsoTop, 5, shirt.base);
    drawPixelLine(c, cx + 17, torsoTop, cx + 19, torsoTop - 5, 4, fur.base);
    fillEllipse(c, cx + 19, torsoTop - 6, 3, 3, fur.sh);
    // Bamboo rod extending up-right + dangling line & bobber!
    drawPixelLine(c, cx + 19, torsoTop - 7, cx + 29, torsoTop - 25, 2, '#d97706');
    px(c, cx + 22, torsoTop - 13, '#fef08a'); // Bamboo joint
    px(c, cx + 26, torsoTop - 20, '#fef08a');
    drawPixelLine(c, cx + 29, torsoTop - 24, cx + 29, torsoTop - 10, 1, '#e0f2fe'); // Line
    rect(c, cx + 28, torsoTop - 10, 3, 2, '#ef4444');
    rect(c, cx + 28, torsoTop - 8, 3, 2, '#ffffff');
  } else {
    const rArmX = cx + 11;
    const rArmY = torsoTop + 3 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 5, 10, shirt.base);
    rect(c, rArmX, rArmY, 2, 9, shirt.hi);
    hline(c, rArmX, rArmX + 4, rArmY + 4, '#7f1d1d');
    rect(c, rArmX + 1, rArmY + 10, 5, 5, fur.base);
    fillEllipse(c, rArmX + 3, rArmY + 15, 3, 3, fur.sh);
  }

  // 5. Rounded beaver head, small ears, chubby tan cheeks & ICONIC BUCK TEETH!
  const headTop = 24 + bobY;
  const headBot = 47 + bobY;
  const headCx = cx + 1;

  // Small rounded beaver ears
  fillEllipse(c, headCx - 12, headTop + 6, 4, 4, fur.base);
  fillEllipse(c, headCx - 11, headTop + 6, 2, 2, cheek.base);
  fillEllipse(c, headCx + 10, headTop + 6, 4, 4, fur.base);
  fillEllipse(c, headCx + 10, headTop + 6, 2, 2, cheek.base);

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      // Wide jovial chubby-cheeked beaver head
      if (t < 0.35) return 14.5 * (0.64 + (t / 0.35) * 0.3);
      return 14.5 * (0.94 + Math.sin(((t - 0.35) / 0.65) * Math.PI * 0.85) * 0.14);
    },
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Chubby warm-tan beaver snout & twin rounded whisker pads
  const snoutY = headTop + 12;
  fillEllipse(c, headCx + 7, snoutY + 4, 8, 5, cheek.base);
  fillEllipse(c, headCx + 8, snoutY + 2, 6, 3, cheek.hi2);
  // Broad glossy dark-brown beaver nose
  rect(c, headCx + 10, snoutY - 1, 6, 4, '#1c120c');
  rect(c, headCx + 11, snoutY - 1, 3, 1, '#78523d');
  // ICONIC PAIR OF CUTE IVORY BEAVER BUCK TEETH!
  rect(c, headCx + 8, snoutY + 6, 5, 4, '#ffffff');
  rect(c, headCx + 8, snoutY + 9, 5, 1, '#fde68a');
  rect(c, headCx + 10, snoutY + 6, 1, 4, '#92400e'); // Crisp center divider between the two teeth!
  hline(c, headCx + 6, headCx + 14, snoutY + 5, '#451a03'); // Upper lip line

  // Warm squinting/friendly angler eyes & bushy brows
  const eyeY = headTop + 9;
  rect(c, headCx - 6, eyeY - 2, 5, 2, fur.sh2);
  rect(c, headCx + 5, eyeY - 2, 4, 2, fur.sh2);
  if (blink) {
    hline(c, headCx - 5, headCx - 1, eyeY + 2, NPC_OUTLINE);
    hline(c, headCx + 5, headCx + 8, eyeY + 2, NPC_OUTLINE);
  } else {
    rect(c, headCx - 5, eyeY, 4, 4, '#1c120c');
    rect(c, headCx - 4, eyeY + 2, 3, 2, '#92400e');
    rect(c, headCx - 5, eyeY, 2, 2, '#ffffff');
    rect(c, headCx + 5, eyeY, 3, 4, '#1c120c');
    rect(c, headCx + 5, eyeY + 2, 3, 2, '#92400e');
    rect(c, headCx + 5, eyeY, 2, 2, '#ffffff');
  }
  rect(c, headCx - 9, eyeY + 5, 3, 2, '#fda4af');

  // 6. WOVEN REED FISHING HAT (`芦苇斗笠渔夫帽`) with colorful fly-fishing lures tucked in!
  const hatY = headTop - 6;
  // Wide woven reed brim
  fillEllipse(c, headCx, hatY + 9, 20, 4, reed.base);
  hline(c, headCx - 18, headCx + 17, hatY + 7, reed.hi2);
  hline(c, headCx - 19, headCx + 18, hatY + 10, reed.sh2);
  // Conical-domed woven reed crown
  fillSculptedShape(
    c,
    headCx,
    hatY - 2,
    hatY + 7,
    (t) => 4 + t * 11,
    reed,
    { highlightRows: 2, shadowRows: 1, rimLeftHi: true }
  );
  // Dark forest-green hatband + bright turquoise/red fishing feather lure!
  rect(c, headCx - 11, hatY + 5, 22, 2, '#14532d');
  rect(c, headCx + 7, hatY + 3, 3, 3, '#ef4444'); // Red fly lure
  rect(c, headCx + 10, hatY + 1, 2, 3, '#38bdf8'); // Sky-blue feather tuft

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

// =========================================================================
// 4. POND — OTTER PAINTER ("◆ 水獭画师·团子")
// Cute river otter with wine-red beret, paint-splashed cream smock & wooden paintbrush
// =========================================================================
function buildOtterPainterSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `otter72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 37;
  const isPaint = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailSway = pose === 'walk1' || pose === 'idle1' ? -2 : pose === 'walk3' ? 2 : 0;
  const backLegY = pose === 'walk1' ? -2 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -2 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  const fur = makeRamp('#85583f'); // Warm sleek cocoa-taupe river otter fur
  const cream = makeRamp('#f5e6d3'); // Soft pale beige otter face & throat
  const smock = makeRamp('#fef9ef'); // Cream artist smock
  const beret = makeRamp('#9f1239'); // Wine-red artist beret
  const scarf = makeRamp('#0ea5e9'); // Artistic cerulean neck ribbon
  const pants = makeRamp('#57534e'); // Warm charcoal corduroy pants
  const shoe = makeRamp('#7c2d12'); // Cozy chestnut studio loafers

  // 1. Sleek thick tapered river-otter tail sweeping cleanly out behind!
  const ty = 72 + bobY + tailSway;
  drawPixelLine(c, cx - 7, 70 + bobY, cx - 18, ty + 2, 7, fur.base);
  drawPixelLine(c, cx - 18, ty + 2, cx - 28, ty - 2, 4, fur.base);
  drawPixelLine(c, cx - 28, ty - 2, cx - 32, ty - 4, 2, fur.sh);
  // Sleek otter tail dorsal highlight & shadow
  drawPixelLine(c, cx - 10, 68 + bobY, cx - 25, ty - 2, 2, fur.hi);
  drawPixelLine(c, cx - 11, 73 + bobY, cx - 24, ty + 3, 2, fur.sh2);

  // 2. Corduroy trousers & studio loafers
  const drawOtterLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 73 + dy;
    const shoeTop = 82 + dy;
    rect(c, lx, legTop, 6, 10, isFront ? pants.base : pants.sh);
    rect(c, lx + 1, legTop, 2, 9, isFront ? pants.hi : pants.base);
    const bx = lx - 1;
    rect(c, bx, shoeTop, 8, 7, shoe.base);
    rect(c, bx + 7, shoeTop + 3, 3, 4, shoe.base);
    rect(c, bx + 2, shoeTop + 1, 4, 2, shoe.hi);
    rect(c, bx, shoeTop + 6, 10, 1, '#29150c');
  };
  drawOtterLeg(cx - 7 + backLegX, backLegY, false);
  drawOtterLeg(cx + 2 + frontLegX, frontLegY, true);

  // 3. Paint-splashed cream artist smock (`画师罩衫`)!
  const torsoTop = 48 + bobY;
  const torsoBot = 75 + bobY;
  // Soft beige otter throat
  rect(c, cx - 4, torsoTop - 3, 8, 5, cream.base);
  // Flared comfortable artist smock tunic
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 9.8 + t * 2.8,
    smock,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Soft vertical smock pleats
  rect(c, cx - 5, torsoTop + 5, 1, 18, smock.sh);
  rect(c, cx + 4, torsoTop + 5, 1, 18, smock.sh);
  // Colorful artist PAINT SPLATTERS across the cream smock!
  rect(c, cx - 7, torsoTop + 11, 3, 2, '#38bdf8'); // Sky-blue paint splash
  px(c, cx - 4, torsoTop + 12, '#0284c7');
  rect(c, cx + 3, torsoTop + 16, 3, 3, '#f472b6'); // Sakura-pink paint splash
  px(c, cx + 6, torsoTop + 17, '#db2777');
  rect(c, cx - 3, torsoTop + 19, 3, 2, '#facc15'); // Sunflower-yellow paint splash
  px(c, cx - 8, torsoTop + 21, '#4ade80'); // Meadow-green paint dab
  // Wide front smock pocket with extra pastel crayons peeking out
  rect(c, cx - 5, torsoTop + 13, 10, 6, smock.sh);
  rect(c, cx - 4, torsoTop + 14, 8, 4, '#ffffff');
  hline(c, cx - 5, cx + 4, torsoTop + 13, '#d6d3d1');
  rect(c, cx - 3, torsoTop + 10, 2, 3, '#ef4444'); // Red crayon
  rect(c, cx, torsoTop + 10, 2, 3, '#3b82f6'); // Blue crayon

  // Cerulean artist bow ribbon at collar
  rect(c, cx - 6, torsoTop, 12, 3, scarf.base);
  hline(c, cx - 5, cx + 5, torsoTop, scarf.hi);
  rect(c, cx + 1, torsoTop + 2, 4, 4, scarf.hi);
  rect(c, cx + 2, torsoTop + 5, 3, 2, scarf.sh);

  // 4. Arms: left paw holds a wooden artist palette, right paw holds WOODEN PAINTBRUSH!
  const lArmX = cx - 13;
  const lArmY = torsoTop + 3 - Math.round(armSwing * 0.5);
  rect(c, lArmX, lArmY, 4, 9, smock.base);
  rect(c, lArmX, lArmY, 2, 8, '#ffffff');
  rect(c, lArmX, lArmY + 9, 4, 5, fur.base);
  // Cute little wooden thumb-palette in left paw with primary paint dots!
  fillEllipse(c, lArmX - 2, lArmY + 14, 5, 4, '#b45309');
  fillEllipse(c, lArmX - 2, lArmY + 13, 4, 3, '#d97706');
  px(c, lArmX - 4, lArmY + 12, '#ef4444');
  px(c, lArmX - 1, lArmY + 12, '#facc15');
  px(c, lArmX - 3, lArmY + 15, '#38bdf8');
  px(c, lArmX, lArmY + 14, '#f472b6');

  // Right arm holding WOODEN PAINTBRUSH dipped in bright cyan/sakura paint!
  if (isPaint) {
    drawPixelLine(c, cx + 9, torsoTop + 5, cx + 15, torsoTop, 4, smock.base);
    drawPixelLine(c, cx + 15, torsoTop, cx + 18, torsoTop - 5, 4, fur.base);
    fillEllipse(c, cx + 19, torsoTop - 6, 3, 3, fur.sh);
    // Wooden paintbrush angled upward sketching in mid-air!
    drawPixelLine(c, cx + 17, torsoTop - 2, cx + 24, torsoTop - 16, 2, '#92400e');
    px(c, cx + 23, torsoTop - 15, '#cbd5e1'); // Silver ferrule
    rect(c, cx + 23, torsoTop - 19, 3, 3, '#38bdf8'); // Bright cyan paint tip!
    px(c, cx + 25, torsoTop - 20, '#bae6fd');
  } else {
    const rArmX = cx + 9;
    const rArmY = torsoTop + 3 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 4, 9, smock.base);
    rect(c, rArmX, rArmY, 2, 8, '#ffffff');
    rect(c, rArmX + 1, rArmY + 9, 4, 5, fur.base);
    // Wooden paintbrush carried ready at side!
    drawPixelLine(c, rArmX + 3, rArmY + 12, rArmX + 9, rArmY + 5, 2, '#92400e');
    px(c, rArmX + 8, rArmY + 6, '#cbd5e1');
    rect(c, rArmX + 8, rArmY + 2, 3, 3, '#f472b6'); // Sakura-pink paint on brush tip
  }

  // 5. Adorable rounded river-otter head, low-set small ears & creamy mask
  const headTop = 26 + bobY;
  const headBot = 47 + bobY;
  const headCx = cx + 1;

  // Low-set small rounded otter ears (distinctly otter, NOT cat or fox!)
  fillEllipse(c, headCx - 13, headTop + 8, 3, 3, fur.base);
  px(c, headCx - 12, headTop + 8, cream.sh);
  fillEllipse(c, headCx + 12, headTop + 8, 3, 3, fur.base);
  px(c, headCx + 11, headTop + 8, cream.sh);

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      // Sleek softly oval river-otter dome
      const dome = Math.sin(t * Math.PI);
      return 13.8 * (0.62 + dome * 0.42);
    },
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Soft pale-beige river otter face & cheek mask
  fillSculptedShape(
    c,
    headCx + 2,
    headTop + 9,
    headBot,
    (t) => Math.max(5, 11.8 * (1 - t * 0.35)),
    cream,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );

  // Broad diamond charcoal-brown otter nose + cute smile & whiskers!
  const snoutY = headTop + 12;
  rect(c, headCx + 8, snoutY, 5, 3, '#29150c');
  rect(c, headCx + 9, snoutY + 3, 3, 1, '#29150c');
  rect(c, headCx + 9, snoutY, 2, 1, '#78523d');
  hline(c, headCx + 6, headCx + 12, snoutY + 5, '#5c2d0c');
  px(c, headCx + 5, snoutY + 4, '#5c2d0c');
  px(c, headCx + 13, snoutY + 4, '#5c2d0c');
  // Delicate river-otter whiskers
  hline(c, headCx - 15, headCx - 12, snoutY + 3, '#d6c4b0');
  hline(c, headCx + 14, headCx + 17, snoutY + 3, '#d6c4b0');

  // Bright dark sparkling otter eyes
  const eyeY = headTop + 8;
  if (blink) {
    hline(c, headCx - 5, headCx - 1, eyeY + 2, NPC_OUTLINE);
    hline(c, headCx + 5, headCx + 8, eyeY + 2, NPC_OUTLINE);
  } else {
    rect(c, headCx - 5, eyeY, 4, 4, '#1c120c');
    rect(c, headCx - 4, eyeY + 2, 3, 2, '#92400e');
    rect(c, headCx - 5, eyeY, 2, 2, '#ffffff');
    rect(c, headCx + 5, eyeY, 3, 4, '#1c120c');
    rect(c, headCx + 5, eyeY + 2, 3, 2, '#92400e');
    rect(c, headCx + 5, eyeY, 2, 2, '#ffffff');
  }
  rect(c, headCx - 8, eyeY + 5, 3, 2, '#fda4af');
  rect(c, headCx + 8, eyeY + 5, 2, 2, '#fda4af');

  // 6. JAUNTY TILTED WINE-RED ARTIST BERET (`酒红贝雷帽`)!
  const beretY = headTop - 5;
  // Tilted plush beret puff leaning stylishly left!
  fillEllipse(c, headCx - 3, beretY + 4, 15, 6, beret.base);
  fillEllipse(c, headCx - 5, beretY + 2, 12, 4, beret.hi);
  hline(c, headCx - 12, headCx + 2, beretY, beret.hi2);
  // Crisp beret fold rim hugging brow
  rect(c, headCx - 12, beretY + 8, 22, 2, beret.sh2);
  // Little beret top stem nub
  rect(c, headCx - 4, beretY - 4, 3, 3, beret.sh2);
  px(c, headCx - 3, beretY - 4, beret.base);

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

// =========================================================================
// 5. FARM — CORGI FARMER ("◆ 柯基农夫·麦兜")
// Plush golden corgi with blue denim farm overalls, red plaid kerchief & straw hat
// =========================================================================
function buildCorgiFarmerSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `corgi_farm72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 36;
  const isHarvest = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailWag = pose === 'walk1' || pose === 'idle1' ? -3 : pose === 'walk3' ? 2 : 0;
  const backLegY = pose === 'walk1' ? -2 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -2 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  const fur = makeRamp('#f59e0b'); // Plush golden-honey corgi coat
  const white = makeRamp('#fffbf5'); // Snowy corgi blaze, muzzle & chest
  const denim = makeRamp('#2563eb'); // Blue denim farm overalls
  const plaid = makeRamp('#dc2626'); // Red plaid farm shirt & kerchief
  const straw = makeRamp('#facc15'); // Sun-bleached golden farm straw hat
  const boot = makeRamp('#6e3b17'); // Sturdy brown leather farm boots

  // 1. Plump wiggling white-tipped corgi nub tail
  const nubY = 70 + bobY + tailWag;
  fillEllipse(c, cx - 15, nubY, 5, 5, fur.base);
  fillEllipse(c, cx - 17, nubY - 2, 4, 2, fur.hi);
  fillEllipse(c, cx - 19, nubY - 1, 3, 3, '#ffffff');

  // 2. Short sturdy denim legs & muddy farm boots
  const drawFarmLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 75 + dy;
    const bootTop = 81 + dy;
    rect(c, lx, legTop, 8, 6, isFront ? denim.base : denim.sh);
    rect(c, lx + 1, legTop, 3, 5, isFront ? denim.hi : denim.base);
    // White corgi fur peek above boot
    rect(c, lx + 1, bootTop - 1, 6, 2, '#ffffff');
    const bx = lx - 1;
    rect(c, bx, bootTop, 9, 8, boot.base);
    rect(c, bx + 8, bootTop + 3, 3, 5, boot.base);
    rect(c, bx + 2, bootTop + 2, 4, 2, boot.hi);
    hline(c, bx + 1, bx + 7, bootTop, '#a16207');
    rect(c, bx, bootTop + 7, 11, 2, '#29150c');
  };
  drawFarmLeg(cx - 10 + backLegX, backLegY, false);
  drawFarmLeg(cx + 2 + frontLegX, frontLegY, true);

  // 3. Plump stout torso: red plaid flannel + blue denim farm overalls!
  const torsoTop = 52 + bobY;
  const torsoBot = 76 + bobY;
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 12.6 + Math.sin(t * Math.PI) * 2.0,
    plaid,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Crisp plaid check weave lines on flannel shirt
  for (let py = torsoTop + 3; py <= torsoTop + 9; py += 3) {
    hline(c, cx - 11, cx + 11, py, '#7f1d1d');
  }
  rect(c, cx - 8, torsoTop + 1, 1, 10, '#fee2e2');
  rect(c, cx + 7, torsoTop + 1, 1, 10, '#fee2e2');

  // Blue denim farm overalls wrapping over flannel
  rect(c, cx - 8, torsoTop + 1, 3, 7, denim.base);
  rect(c, cx - 8, torsoTop + 1, 1, 6, denim.hi);
  rect(c, cx + 6, torsoTop + 1, 3, 7, denim.base);
  rect(c, cx + 6, torsoTop + 1, 1, 6, denim.hi);

  fillSculptedShape(
    c,
    cx,
    torsoTop + 6,
    torsoBot,
    (t) => 12.2 + Math.sin(t * Math.PI) * 1.6,
    denim,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: true }
  );
  // Shiny brass overall clasps
  rect(c, cx - 7, torsoTop + 7, 2, 2, '#facc15');
  rect(c, cx + 6, torsoTop + 7, 2, 2, '#facc15');
  // Gold stitched waist band & front bib pocket with wheat stalk peeking out!
  hline(c, cx - 12, cx + 12, torsoTop + 15, '#93c5fd');
  rect(c, cx - 5, torsoTop + 9, 10, 6, denim.sh);
  rect(c, cx - 4, torsoTop + 10, 8, 4, denim.base);
  hline(c, cx - 5, cx + 4, torsoTop + 9, denim.hi2);
  // Golden wheat ear peeking out of bib pocket
  drawPixelLine(c, cx + 1, torsoTop + 9, cx + 3, torsoTop + 5, 1, '#facc15');
  px(c, cx + 4, torsoTop + 4, '#fef08a');
  px(c, cx + 2, torsoTop + 5, '#eab308');

  // Red plaid farm kerchief knotted at collar!
  rect(c, cx - 8, torsoTop, 16, 3, plaid.base);
  hline(c, cx - 7, cx + 6, torsoTop, plaid.hi);
  rect(c, cx + 1, torsoTop + 2, 6, 4, plaid.base);
  px(c, cx + 3, torsoTop + 3, '#fef2f2'); // Plaid knot highlight
  rect(c, cx + 2, torsoTop + 5, 4, 2, plaid.sh);

  // 4. Sturdy flannel sleeves & snowy corgi paws (+ fresh harvest carrot in idle1!)
  const lArmX = cx - 17;
  const lArmY = torsoTop + 3 - Math.round(armSwing * 0.5);
  rect(c, lArmX, lArmY, 5, 9, plaid.base);
  rect(c, lArmX, lArmY, 2, 8, plaid.hi);
  hline(c, lArmX, lArmX + 4, lArmY + 4, '#7f1d1d');
  rect(c, lArmX, lArmY + 9, 5, 3, fur.base);
  fillEllipse(c, lArmX + 2, lArmY + 13, 3, 3, '#ffffff');

  if (isHarvest) {
    // Proudly holds up a fresh plump orange pixel carrot!
    drawPixelLine(c, cx + 11, torsoTop + 5, cx + 17, torsoTop - 1, 5, plaid.base);
    drawPixelLine(c, cx + 17, torsoTop - 1, cx + 19, torsoTop - 6, 4, fur.base);
    fillEllipse(c, cx + 19, torsoTop - 7, 3, 3, '#ffffff');
    // Plump orange harvest carrot with leafy green top!
    drawPixelLine(c, cx + 19, torsoTop - 7, cx + 23, torsoTop - 14, 4, '#f97316');
    drawPixelLine(c, cx + 18, torsoTop - 5, cx + 20, torsoTop - 8, 2, '#ea580c');
    px(c, cx + 21, torsoTop - 11, '#fdba74');
    // Leafy green carrot tops!
    rect(c, cx + 22, torsoTop - 18, 3, 4, '#16a34a');
    rect(c, cx + 24, torsoTop - 19, 3, 3, '#4ade80');
    rect(c, cx + 20, torsoTop - 17, 2, 3, '#22c55e');
  } else {
    const rArmX = cx + 11;
    const rArmY = torsoTop + 3 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 5, 9, plaid.base);
    rect(c, rArmX, rArmY, 2, 8, plaid.hi);
    hline(c, rArmX, rArmX + 4, rArmY + 4, '#7f1d1d');
    rect(c, rArmX + 1, rArmY + 9, 4, 3, fur.base);
    fillEllipse(c, rArmX + 3, rArmY + 13, 3, 3, '#ffffff');
  }

  // 5. Big rounded corgi ears, wide golden corgi head, white blaze & maro dots
  const headTop = 29 + bobY;
  const headBot = 52 + bobY;
  const headCx = cx + 1;

  // Big round-tipped corgi ears poking outward below the farm straw hat brim!
  for (let row = 0; row < 15; row++) {
    const y = headTop - 9 + row;
    const t = row / 14;
    const w = Math.round(4 + Math.sin(Math.pow(t, 0.65) * Math.PI * 0.8) * 6.5);
    const lx = headCx - 21 + Math.round(t * 5);
    rect(c, lx, y, w, 1, row < 3 ? fur.hi : fur.base);
    if (row >= 3 && row <= 12 && w >= 6) rect(c, lx + 2, y, w - 4, 1, '#fda4af');
    const rx = headCx + 10 + Math.round((1 - t) * 3);
    rect(c, rx, y, Math.max(4, w - 1), 1, row < 3 ? fur.hi : fur.base);
    if (row >= 3 && row <= 12 && w >= 6) rect(c, rx + 1, y, w - 4, 1, '#fda4af');
  }

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.3) return 15.2 * (0.65 + (t / 0.3) * 0.28);
      if (t < 0.68) return 15.2 * (0.93 + ((t - 0.3) / 0.38) * 0.11);
      return 15.2 * (1.04 * (1 - ((t - 0.68) / 0.32) * 0.42));
    },
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // White corgi forehead blaze & broad snowy muzzle
  rect(c, headCx + 1, headTop + 3, 4, 10, '#ffffff');
  fillSculptedShape(
    c,
    headCx + 2,
    headTop + 12,
    headBot,
    (t) => Math.max(5, 13.2 * (1 - t * 0.36)),
    white,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );
  const snoutY = headTop + 12;
  rect(c, headCx + 10, snoutY, 9, 8, '#ffffff');
  rect(c, headCx + 11, snoutY + 7, 7, 2, white.sh);
  rect(c, headCx + 15, snoutY, 4, 4, '#1c1917');
  rect(c, headCx + 16, snoutY, 2, 1, '#71717a');
  hline(c, headCx + 9, headCx + 16, snoutY + 6, '#573014');
  px(c, headCx + 8, snoutY + 5, '#573014');
  // Happy farming grin with tiny wheat straw in corner of mouth!
  drawPixelLine(c, headCx + 14, snoutY + 6, headCx + 21, snoutY + 3, 1, '#fde047');

  // Maro brow dots + sparkling eyes
  const eyeY = headTop + 9;
  rect(c, headCx - 5, eyeY - 3, 3, 2, '#fff7ed');
  rect(c, headCx + 6, eyeY - 3, 3, 2, '#fff7ed');
  if (blink) {
    hline(c, headCx - 6, headCx - 2, eyeY + 2, NPC_OUTLINE);
    hline(c, headCx + 6, headCx + 9, eyeY + 2, NPC_OUTLINE);
  } else {
    rect(c, headCx - 6, eyeY, 4, 5, '#1c1410');
    rect(c, headCx - 5, eyeY + 3, 3, 2, '#92400e');
    rect(c, headCx - 6, eyeY + 1, 2, 2, '#ffffff');
    rect(c, headCx + 6, eyeY, 3, 5, '#1c1410');
    rect(c, headCx + 6, eyeY + 3, 3, 2, '#92400e');
    rect(c, headCx + 6, eyeY + 1, 2, 2, '#ffffff');
  }
  rect(c, headCx - 9, eyeY + 5, 3, 2, '#fda4af');
  rect(c, headCx + 8, eyeY + 5, 2, 2, '#fda4af');

  // 6. CLASSIC WIDE FARMER STRAW HAT (`农夫草帽`) with crimson band!
  const hatY = headTop - 7;
  fillEllipse(c, headCx, hatY + 8, 19, 4, straw.base);
  hline(c, headCx - 17, headCx + 16, hatY + 6, straw.hi2);
  hline(c, headCx - 18, headCx + 17, hatY + 9, straw.sh);
  fillSculptedShape(
    c,
    headCx,
    hatY - 1,
    hatY + 6,
    (t) => 10.8 + t * 1.4,
    straw,
    { highlightRows: 2, shadowRows: 1, rimLeftHi: true }
  );
  rect(c, headCx - 11, hatY + 4, 22, 2, '#dc2626'); // Crimson farmer hat ribbon
  // Golden wheat stalk tucked jauntily into hatband!
  drawPixelLine(c, headCx - 9, hatY + 4, headCx - 16, hatY - 2, 1, '#facc15');
  rect(c, headCx - 17, hatY - 3, 3, 2, '#fef08a');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

// =========================================================================
// 6. FARM — BORDER COLLIE HERDER ("◆ 牧羊犬小工·麦穗")
// Sleek black-and-white border collie with crimson bandana, leather grain satchel & cheerful grin
// =========================================================================
function buildCollieHerderSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `collie72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 37;
  const isWave = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailSway = pose === 'walk1' || pose === 'idle1' ? -2 : pose === 'walk3' ? 2 : 0;
  const backLegY = pose === 'walk1' ? -3 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -3 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  const blackFur = makeRamp('#27272a'); // Sleek glossy border-collie jet coat
  const whiteFur = makeRamp('#f8fafc'); // Snowy white collie blaze, chest & tail tip
  const shirt = makeRamp('#f5ead6'); // Rugged cream farmhand linen shirt
  const bandana = makeRamp('#dc2626'); // Bright crimson ranch bandana
  const leather = makeRamp('#92400e'); // Weathered leather grain satchel
  const pants = makeRamp('#574434'); // Earthy ranch work trousers
  const boot = makeRamp('#451a03'); // Laced ranch boots

  // 1. Lush sweeping black-and-white plumed border collie tail!
  const ty = 65 + bobY + tailSway;
  fillEllipse(c, cx - 14, 68 + bobY, 10, 6, blackFur.base);
  fillEllipse(c, cx - 20, ty - 1, 9, 6, blackFur.base);
  fillEllipse(c, cx - 18, ty - 4, 7, 3, blackFur.hi);
  // Crisp snowy-white feathered tail tip!
  fillEllipse(c, cx - 27, ty - 4, 5, 5, whiteFur.base);
  fillEllipse(c, cx - 29, ty - 6, 3, 3, '#ffffff');
  rect(c, cx - 23, ty - 4, 3, 2, '#ffffff');

  // 2. Agile ranch legs & laced farm boots
  const drawCollieLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 69 + dy;
    const bootTop = 81 + dy;
    rect(c, lx, legTop, 6, 13, isFront ? pants.base : pants.sh);
    rect(c, lx + 1, legTop, 2, 12, isFront ? pants.hi : pants.base);
    const bx = lx - 1;
    rect(c, bx, bootTop, 8, 8, boot.base);
    rect(c, bx + 7, bootTop + 3, 3, 5, boot.base);
    rect(c, bx + 2, bootTop + 2, 4, 2, boot.hi);
    hline(c, bx + 5, bx + 7, bootTop + 3, '#fde68a'); // Boot lace
    rect(c, bx, bootTop + 7, 10, 2, '#1c1008');
  };
  drawCollieLeg(cx - 7 + backLegX, backLegY, false);
  drawCollieLeg(cx + 1 + frontLegX, frontLegY, true);

  // 3. Athletic torso: cream linen work shirt + snowy chest ruff + leather grain satchel!
  const torsoTop = 47 + bobY;
  const torsoBot = 70 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 9.8 - t * 0.6, shirt, {
    highlightRows: 2,
    shadowRows: 2,
    rimLeftHi: true,
  });
  // Fluffy snowy-white collie chest ruff peeking at open collar
  fillEllipse(c, cx + 2, torsoTop + 3, 5, 4, '#ffffff');
  // Dark leather work belt
  rect(c, cx - 9, torsoTop + 17, 19, 3, '#451a03');
  rect(c, cx + 1, torsoTop + 17, 4, 3, '#facc15'); // Brass buckle

  // CROSS-BODY LEATHER GRAIN SATCHEL (`皮质谷物挎包`) with golden wheat ears peeking out!
  drawPixelLine(c, cx - 7, torsoTop + 1, cx + 8, torsoTop + 17, 2, leather.base);
  drawPixelLine(c, cx - 7, torsoTop, cx + 7, torsoTop + 16, 1, leather.hi);
  // Plump grain satchel resting on forward-right hip
  rect(c, cx + 4, torsoTop + 14, 10, 9, leather.sh);
  rect(c, cx + 5, torsoTop + 15, 8, 7, leather.base);
  rect(c, cx + 4, torsoTop + 14, 10, 4, leather.hi); // Satchel flap
  rect(c, cx + 8, torsoTop + 17, 2, 2, '#facc15'); // Brass latch
  // Golden wheat stalks peeking out of grain satchel!
  drawPixelLine(c, cx + 6, torsoTop + 14, cx + 4, torsoTop + 9, 1, '#facc15');
  drawPixelLine(c, cx + 11, torsoTop + 14, cx + 13, torsoTop + 9, 1, '#eab308');
  px(c, cx + 4, torsoTop + 8, '#fef08a');
  px(c, cx + 13, torsoTop + 8, '#fef08a');

  // Bright CRIMSON BANDANA (`赤红领巾`) tied jauntily at neck!
  const ny = torsoTop - 1;
  rect(c, cx - 12, ny + 3, 5, 3, bandana.sh);
  rect(c, cx - 8, ny, 16, 4, bandana.base);
  hline(c, cx - 7, cx + 6, ny, bandana.hi);
  // Crisp front triangular bandana bib with white western stitch dots
  rect(c, cx - 2, ny + 3, 9, 4, bandana.base);
  rect(c, cx, ny + 7, 5, 3, bandana.sh);
  px(c, cx + 2, ny + 10, bandana.sh2);
  px(c, cx + 1, ny + 5, '#fef2f2');
  px(c, cx + 4, ny + 5, '#fef2f2');

  // 4. Rolled-sleeve arms & black-and-white collie paws
  const lArmX = cx - 12;
  const lArmY = torsoTop + 2 - Math.round(armSwing * 0.5);
  rect(c, lArmX, lArmY, 4, 8, shirt.base);
  rect(c, lArmX, lArmY, 2, 7, '#ffffff');
  rect(c, lArmX, lArmY + 8, 4, 5, blackFur.base);
  fillEllipse(c, lArmX + 2, lArmY + 14, 3, 3, '#ffffff'); // Classic white collie sock paw!

  if (isWave) {
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop - 1, 4, shirt.base);
    drawPixelLine(c, cx + 15, torsoTop - 1, cx + 18, torsoTop - 8, 4, blackFur.base);
    fillEllipse(c, cx + 19, torsoTop - 10, 3, 3, '#ffffff');
    px(c, cx + 20, torsoTop - 12, '#ffffff');
  } else {
    const rArmX = cx + 8;
    const rArmY = torsoTop + 2 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 4, 8, shirt.base);
    rect(c, rArmX, rArmY, 2, 7, '#ffffff');
    rect(c, rArmX + 1, rArmY + 8, 4, 5, blackFur.base);
    fillEllipse(c, rArmX + 3, rArmY + 14, 3, 3, '#ffffff');
  }

  // 5. Semi-tipped Border Collie ears (iconic bent-tip black collie ears!)
  const headTop = 22 + bobY;
  const headBot = 45 + bobY;
  const headCx = cx + 1;

  // Back left collie ear (tall base with adorable semi-folded flop tip!)
  for (let row = 0; row < 12; row++) {
    const y = headTop - 10 + row;
    const w = Math.max(3, Math.round(4 + (row / 11) * 6));
    rect(c, headCx - 15 + Math.round(row * 0.25), y, w, 1, blackFur.base);
    if (row >= 5 && w >= 6) rect(c, headCx - 12 + Math.round(row * 0.25), y, w - 4, 1, '#fda4af');
  }
  rect(c, headCx - 18, headTop - 9, 5, 4, blackFur.hi); // Flopped ear tip!
  // Front right collie ear (perky with cute bent tip!)
  for (let row = 0; row < 12; row++) {
    const y = headTop - 10 + row;
    const w = Math.max(3, Math.round(4 + (row / 11) * 5));
    rect(c, headCx + 5, y, w, 1, blackFur.base);
    if (row >= 5 && w >= 6) rect(c, headCx + 6, y, w - 4, 1, '#fda4af');
  }
  rect(c, headCx + 9, headTop - 9, 4, 4, blackFur.hi);

  // 6. Sleek black-and-white Border Collie head, white forehead blaze & CHEERFUL GRIN!
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.3) return 13.5 * (0.62 + (t / 0.3) * 0.3);
      if (t < 0.65) return 13.5 * (0.92 + ((t - 0.3) / 0.35) * 0.12);
      return 13.5 * (1.04 * (1 - ((t - 0.65) / 0.35) * 0.56));
    },
    blackFur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Iconic crisp snowy-white Border Collie forehead blaze & white lower cheek/muzzle!
  rect(c, headCx + 1, headTop, 4, 13, '#ffffff');
  rect(c, headCx + 2, headTop - 1, 2, 2, '#ffffff');
  fillSculptedShape(
    c,
    headCx + 2,
    headTop + 13,
    headBot,
    (t) => Math.max(4, 12.2 * (1 - t * 0.55)),
    whiteFur,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );
  // Elongated friendly collie muzzle projecting right
  const snoutY = headTop + 12;
  rect(c, headCx + 8, snoutY + 1, 11, 6, '#ffffff');
  rect(c, headCx + 9, snoutY + 7, 9, 2, whiteFur.sh);
  // Glossy black canine nose
  rect(c, headCx + 16, snoutY, 4, 3, '#09090b');
  rect(c, headCx + 17, snoutY + 3, 2, 1, '#09090b');
  px(c, headCx + 17, snoutY, '#71717a');
  // Cheerful energetic Border Collie open grin & pink tongue!
  hline(c, headCx + 9, headCx + 16, snoutY + 5, '#3f2212');
  rect(c, headCx + 11, snoutY + 6, 4, 3, '#fb7185');
  px(c, headCx + 12, snoutY + 6, '#fda4af');
  px(c, headCx + 8, snoutY + 4, '#3f2212');

  // Bright amber-gold collie eyes shining against the sleek black eye mask!
  const eyeY = headTop + 8;
  if (blink) {
    hline(c, headCx - 5, headCx - 1, eyeY + 2, '#f8fafc');
    hline(c, headCx + 6, headCx + 9, eyeY + 2, '#f8fafc');
  } else {
    rect(c, headCx - 5, eyeY, 4, 5, '#09090b');
    rect(c, headCx - 4, eyeY + 3, 3, 2, '#f59e0b'); // Luminous amber collie eye!
    rect(c, headCx - 5, eyeY + 1, 2, 2, '#ffffff');

    rect(c, headCx + 6, eyeY, 3, 5, '#09090b');
    rect(c, headCx + 6, eyeY + 3, 3, 2, '#f59e0b');
    rect(c, headCx + 6, eyeY + 1, 2, 2, '#ffffff');
  }
  rect(c, headCx - 8, eyeY + 5, 3, 2, '#fda4af');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

// =========================================================================
// 7. STATION — SHIBA/CORGI STATION GUARD ("◆ 柴犬站台警卫·旺财")
// Crisp navy officer cap, navy station-patrol jacket, gold epaulettes & whistle lanyard
// =========================================================================
function buildCorgiInstructorSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `corgi_station72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 36;
  const isSalute = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailWag = pose === 'walk1' || pose === 'idle1' ? -3 : pose === 'walk3' ? 2 : 0;
  const backLegY = pose === 'walk1' ? -2 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -2 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  const fur = makeRamp('#f59e0b'); // Golden shiba/corgi coat
  const white = makeRamp('#fffbf5'); // Plush snowy-white blaze & chest ruff
  const jacket = makeRamp('#1e3a8a'); // Crisp navy station-guard uniform jacket
  const cap = makeRamp('#172554'); // Deep navy peaked station officer cap
  const pants = makeRamp('#1e293b'); // Crisp slate-navy uniform trousers
  const belt = makeRamp('#92400e'); // Polished tan leather duty belt
  const boot = makeRamp('#3b2210'); // Sturdy polished patrol boots

  // 1. Curled fluffy shiba/corgi tail wagging behind hip
  const nubY = 67 + bobY + tailWag;
  fillEllipse(c, cx - 16, nubY, 6, 5, fur.base);
  fillEllipse(c, cx - 17, nubY - 2, 4, 3, fur.hi);
  fillEllipse(c, cx - 19, nubY - 2, 3, 3, '#ffffff');
  rect(c, cx - 19, nubY + 3, 6, 2, fur.sh);

  // 2. Sturdy legs & laced station patrol boots
  const drawGuardLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 75 + dy;
    const bootTop = 81 + dy;
    rect(c, lx, legTop, 8, 6, isFront ? pants.base : pants.sh);
    rect(c, lx + 1, legTop, 3, 5, isFront ? pants.hi : pants.base);
    rect(c, lx + 1, bootTop - 1, 6, 2, '#ffffff');
    const bx = lx - 1;
    rect(c, bx, bootTop, 9, 8, boot.base);
    rect(c, bx + 8, bootTop + 3, 3, 5, boot.base);
    rect(c, bx, bootTop, 9, 2, boot.sh);
    hline(c, bx + 1, bx + 7, bootTop, boot.hi);
    rect(c, bx + 2, bootTop + 2, 4, 2, boot.hi);
    hline(c, bx + 5, bx + 7, bootTop + 2, '#fde68a');
    hline(c, bx + 6, bx + 8, bootTop + 4, '#fde68a');
    rect(c, bx, bootTop + 7, 11, 2, '#0f172a');
  };
  drawGuardLeg(cx - 10 + backLegX, backLegY, false);
  drawGuardLeg(cx + 2 + frontLegX, frontLegY, true);

  // 3. Broad torso: tailored NAVY station-patrol jacket, snowy ruff, silver whistle & gold epaulettes!
  const torsoTop = 52 + bobY;
  const torsoBot = 76 + bobY;
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 13 + Math.sin(t * Math.PI) * 2.2,
    jacket,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  rect(c, cx - 2, torsoTop + 2, 2, 16, jacket.sh2);
  // Left breast patrol pocket + silver railway badge!
  rect(c, cx - 10, torsoTop + 6, 7, 6, jacket.sh);
  rect(c, cx - 9, torsoTop + 7, 5, 4, jacket.base);
  hline(c, cx - 10, cx - 4, torsoTop + 6, jacket.hi);
  rect(c, cx - 8, torsoTop + 8, 3, 2, '#facc15');

  // Gleaming brass uniform buttons
  for (const by of [torsoTop + 5, torsoTop + 9, torsoTop + 13]) {
    rect(c, cx - 3, by, 2, 2, '#facc15');
    px(c, cx - 3, by, '#fef9c3');
  }

  // Snowy chest ruff billowing at collar
  fillSculptedShape(
    c,
    cx + 6,
    torsoTop,
    torsoTop + 15,
    (t) => (t < 0.3 ? 7 + t * 5 : Math.max(2, 8.5 * (1 - ((t - 0.3) / 0.7) * 0.72))),
    white,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: false }
  );
  rect(c, cx + 1, torsoTop + 3, 3, 3, '#ffffff');
  rect(c, cx + 10, torsoTop + 4, 4, 4, '#ffffff');
  drawPixelLine(c, cx - 1, torsoTop + 1, cx + 1, torsoTop + 13, 2, jacket.hi);
  drawPixelLine(c, cx + 11, torsoTop + 1, cx + 12, torsoTop + 9, 2, jacket.sh);

  // Silver station whistle on lanyard resting prominently on chest ruff!
  drawPixelLine(c, cx + 2, torsoTop + 1, cx + 6, torsoTop + 7, 1, '#94a3b8');
  drawPixelLine(c, cx + 9, torsoTop + 1, cx + 7, torsoTop + 7, 1, '#cbd5e1');
  rect(c, cx + 5, torsoTop + 7, 4, 4, '#94a3b8');
  rect(c, cx + 5, torsoTop + 7, 3, 3, '#e2e8f0');
  rect(c, cx + 6, torsoTop + 7, 2, 1, '#ffffff');
  rect(c, cx + 9, torsoTop + 8, 3, 2, '#cbd5e1');
  px(c, cx + 7, torsoTop + 9, '#334155');

  // Golden shoulder epaulettes
  rect(c, cx - 14, torsoTop, 7, 3, '#d97706');
  hline(c, cx - 13, cx - 8, torsoTop, '#fde047');
  rect(c, cx + 8, torsoTop, 7, 3, '#d97706');
  hline(c, cx + 9, cx + 14, torsoTop, '#fde047');

  // Tan utility belt with brass buckle
  const beltY = torsoTop + 16;
  rect(c, cx - 14, beltY, 28, 4, belt.base);
  hline(c, cx - 13, cx + 13, beltY, belt.hi);
  hline(c, cx - 13, cx + 13, beltY + 3, belt.sh2);
  rect(c, cx - 12, beltY, 6, 6, belt.sh);
  rect(c, cx - 11, beltY + 1, 4, 4, belt.hi);
  px(c, cx - 9, beltY + 3, '#fde047');
  rect(c, cx + 1, beltY - 1, 6, 6, '#b45309');
  rect(c, cx + 2, beltY, 4, 4, '#facc15');
  rect(c, cx + 3, beltY + 1, 2, 2, belt.sh2);
  hline(c, cx + 2, cx + 5, beltY, '#fef9c3');

  // 4. Arms & crisp station-guard salute in idle1!
  const lArmX = cx - 17;
  const lArmY = torsoTop + 3 - Math.round(armSwing * 0.5);
  rect(c, lArmX, lArmY, 5, 11, jacket.base);
  rect(c, lArmX, lArmY, 2, 10, jacket.hi);
  rect(c, lArmX + 4, lArmY + 1, 1, 10, jacket.sh);
  hline(c, lArmX, lArmX + 4, lArmY + 9, '#fde047');
  fillEllipse(c, lArmX + 2, lArmY + 13, 3, 3, '#ffffff');
  rect(c, lArmX, lArmY + 14, 4, 2, white.sh);

  if (isSalute) {
    drawPixelLine(c, cx + 12, torsoTop + 5, cx + 18, torsoTop - 1, 5, jacket.base);
    drawPixelLine(c, cx + 12, torsoTop + 4, cx + 17, torsoTop - 2, 2, jacket.hi);
    drawPixelLine(c, cx + 18, torsoTop - 2, cx + 16, torsoTop - 12, 5, jacket.base);
    drawPixelLine(c, cx + 17, torsoTop - 3, cx + 15, torsoTop - 11, 2, jacket.hi);
    hline(c, cx + 14, cx + 18, torsoTop - 10, '#fde047');
    rect(c, cx + 12, torsoTop - 15, 6, 4, '#ffffff');
    hline(c, cx + 12, cx + 17, torsoTop - 12, white.sh);
  } else {
    const rArmX = cx + 11;
    const rArmY = torsoTop + 3 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 5, 11, jacket.base);
    rect(c, rArmX, rArmY, 2, 10, jacket.hi);
    rect(c, rArmX + 4, rArmY + 1, 1, 10, jacket.sh);
    hline(c, rArmX, rArmX + 4, rArmY + 9, '#fde047');
    fillEllipse(c, rArmX + 3, rArmY + 13, 3, 3, '#ffffff');
    rect(c, rArmX + 1, rArmY + 14, 4, 2, white.sh);
  }

  // 5. Perky shiba/corgi ears & wide charming head
  const headTop = 29 + bobY;
  const headBot = 52 + bobY;
  const headCx = cx + 1;

  for (let row = 0; row < 18; row++) {
    const y = headTop - 14 + row;
    const t = row / 17;
    const w = Math.round(5 + Math.sin(Math.pow(t, 0.65) * Math.PI * 0.78) * 7.5);
    const x = headCx - 20 + Math.round(t * 5);
    rect(c, x, y, w, 1, row < 3 ? fur.hi : fur.base);
    if (row >= 3 && row <= 15 && w >= 6) {
      rect(c, x + 3, y, Math.max(3, w - 5), 1, row < 8 ? '#fda4af' : '#fecdd3');
    }
  }
  for (let row = 0; row < 17; row++) {
    const y = headTop - 13 + row;
    const t = row / 16;
    const w = Math.round(4 + Math.sin(Math.pow(t, 0.65) * Math.PI * 0.78) * 6.5);
    const x = headCx + 8 + Math.round((1 - t) * 3);
    rect(c, x, y, w, 1, row < 3 ? fur.hi : fur.base);
    if (row >= 3 && row <= 14 && w >= 6) {
      rect(c, x + 1, y, Math.max(2, w - 4), 1, row < 8 ? '#fda4af' : '#fecdd3');
    }
  }

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.3) return 15.5 * (0.64 + (t / 0.3) * 0.28);
      if (t < 0.68) return 15.5 * (0.92 + ((t - 0.3) / 0.38) * 0.12);
      return 15.5 * (1.04 * (1 - ((t - 0.68) / 0.32) * 0.42));
    },
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  rect(c, headCx - 17, headTop + 10, 3, 5, fur.base);
  rect(c, headCx + 1, headTop + 2, 4, 11, '#ffffff');

  fillSculptedShape(
    c,
    headCx + 2,
    headTop + 12,
    headBot,
    (t) => Math.max(5, 13.5 * (1 - t * 0.36)),
    white,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );
  const snoutY = headTop + 12;
  rect(c, headCx + 10, snoutY, 9, 8, '#ffffff');
  rect(c, headCx + 11, snoutY + 7, 7, 2, white.sh);
  rect(c, headCx + 15, snoutY, 4, 4, '#1c1917');
  rect(c, headCx + 16, snoutY, 2, 1, '#71717a');
  hline(c, headCx + 9, headCx + 16, snoutY + 6, '#573014');
  if (isSalute) {
    rect(c, headCx + 11, snoutY + 7, 4, 3, '#fb7185');
    rect(c, headCx + 12, snoutY + 7, 2, 1, '#fda4af');
  }

  const eyeY = headTop + 9;
  rect(c, headCx - 5, eyeY - 3, 3, 2, '#fff7ed');
  rect(c, headCx + 6, eyeY - 3, 3, 2, '#fff7ed');
  if (blink) {
    hline(c, headCx - 6, headCx - 2, eyeY + 2, NPC_OUTLINE);
    hline(c, headCx + 6, headCx + 9, eyeY + 2, NPC_OUTLINE);
  } else {
    rect(c, headCx - 6, eyeY, 4, 5, '#1c1410');
    rect(c, headCx - 5, eyeY + 3, 3, 2, '#78350f');
    rect(c, headCx - 6, eyeY + 1, 2, 2, '#ffffff');
    rect(c, headCx + 6, eyeY, 3, 5, '#1c1410');
    rect(c, headCx + 6, eyeY + 3, 3, 2, '#78350f');
    rect(c, headCx + 6, eyeY + 1, 2, 2, '#ffffff');
  }
  rect(c, headCx - 9, eyeY + 5, 3, 2, '#fda4af');
  rect(c, headCx + 8, eyeY + 5, 2, 2, '#fda4af');

  // 6. CRISP NAVY PEAKED STATION OFFICER CAP, GOLD STAR BADGE & GLOSSY VISOR!
  const capTop = headTop - 10;
  fillSculptedShape(
    c,
    headCx,
    capTop,
    capTop + 9,
    (t) => (t < 0.35 ? 11.5 + t * 5.5 : 13.4 - ((t - 0.35) / 0.65) * 2.2),
    cap,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  rect(c, headCx - 11, capTop + 9, 22, 3, '#0f172a');
  hline(c, headCx - 11, headCx + 10, capTop + 9, '#facc15');
  hline(c, headCx - 9, headCx + 6, capTop + 9, '#fef08a');
  // Gold station emblem star
  rect(c, headCx + 3, capTop + 3, 3, 3, '#facc15');
  px(c, headCx + 4, capTop + 2, '#fde047');
  px(c, headCx + 2, capTop + 4, '#fde047');
  px(c, headCx + 6, capTop + 4, '#fde047');
  px(c, headCx + 4, capTop + 4, '#ffffff');
  // Glossy black peaked visor
  rect(c, headCx + 1, capTop + 11, 15, 2, '#0f172a');
  rect(c, headCx + 4, capTop + 13, 14, 2, '#0f172a');
  hline(c, headCx + 5, headCx + 11, capTop + 12, '#475569');
  hline(c, headCx + 7, headCx + 10, capTop + 12, '#94a3b8');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

// =========================================================================
// 8. STATION — LOP-EARED BUNNY NEWSIE ("◆ 垂耳兔报童·雪球")
// Snowy lop-eared rabbit in tweed newsboy cap, suspenders & canvas newspaper bag
// =========================================================================
function buildBunnyNewsieSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `bunny72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 36;
  const isHawk = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const backLegY = pose === 'walk1' ? -3 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -3 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  const fur = makeRamp('#f8fafc'); // Snowy plush rabbit coat
  const tweed = makeRamp('#78553a'); // Warm brown tweed newsboy cap & knickers
  const shirt = makeRamp('#fef9ef'); // Crisp cream newsie button-up shirt
  const canvasBag = makeRamp('#d6b98c'); // Canvas newspaper satchel
  const bow = makeRamp('#dc2626'); // Bright crimson bow tie
  const shoe = makeRamp('#451a03'); // Vintage oxford newsie shoes

  // 1. Plump snowy cotton-ball bunny puff tail behind hip!
  fillEllipse(c, cx - 12, 70 + bobY, 5, 5, '#ffffff');
  fillEllipse(c, cx - 13, 69 + bobY, 3, 3, '#ffffff');
  rect(c, cx - 15, 73 + bobY, 6, 2, fur.sh);

  // 2. Vintage tweed trousers, white socks & brown oxford shoes
  const drawBunnyLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 71 + dy;
    const sockTop = 79 + dy;
    const shoeTop = 83 + dy;
    rect(c, lx, legTop, 6, 9, isFront ? tweed.base : tweed.sh);
    rect(c, lx + 1, legTop, 2, 8, isFront ? tweed.hi : tweed.base);
    rect(c, lx + 1, sockTop, 4, 4, '#ffffff'); // Classic knee socks
    const bx = lx - 1;
    rect(c, bx, shoeTop, 8, 6, shoe.base);
    rect(c, bx + 7, shoeTop + 2, 3, 4, shoe.base);
    rect(c, bx + 2, shoeTop + 1, 4, 2, shoe.hi);
    rect(c, bx, shoeTop + 5, 10, 1, '#1c0f06');
  };
  drawBunnyLeg(cx - 7 + backLegX, backLegY, false);
  drawBunnyLeg(cx + 2 + frontLegX, frontLegY, true);

  // 3. Torso: cream newsie shirt, red bow tie, leather SUSPENDERS & CANVAS NEWSPAPER BAG!
  const torsoTop = 49 + bobY;
  const torsoBot = 72 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 9.5 + t * 0.6, shirt, {
    highlightRows: 2,
    shadowRows: 2,
    rimLeftHi: true,
  });
  // Vintage brown tweed trousers waist
  rect(c, cx - 10, torsoTop + 14, 20, 9, tweed.base);
  hline(c, cx - 9, cx + 9, torsoTop + 14, tweed.hi);
  rect(c, cx - 9, torsoTop + 21, 18, 2, tweed.sh);

  // Twin vertical leather SUSPENDERS (`背带`) with gleaming brass clips!
  rect(c, cx - 6, torsoTop + 1, 2, 14, '#7c2d12');
  rect(c, cx - 6, torsoTop + 1, 1, 13, '#b45309');
  rect(c, cx + 4, torsoTop + 1, 2, 14, '#7c2d12');
  rect(c, cx + 4, torsoTop + 1, 1, 13, '#b45309');
  rect(c, cx - 6, torsoTop + 14, 2, 2, '#facc15');
  rect(c, cx + 4, torsoTop + 14, 2, 2, '#facc15');

  // Bright crimson newsie bow tie at collar!
  rect(c, cx - 4, torsoTop + 1, 3, 3, bow.base);
  rect(c, cx + 1, torsoTop + 1, 3, 3, bow.base);
  rect(c, cx - 1, torsoTop + 1, 2, 3, bow.hi);
  px(c, cx - 3, torsoTop + 1, bow.hi2);

  // Slung CANVAS NEWSPAPER BAG (`帆布报童袋`) stuffed with rolled newspapers!
  drawPixelLine(c, cx - 8, torsoTop + 2, cx + 7, torsoTop + 15, 2, canvasBag.sh);
  // Rolled crisp white pixel newspapers peeking out of bag!
  rect(c, cx + 4, torsoTop + 10, 4, 6, '#ffffff');
  hline(c, cx + 5, cx + 7, torsoTop + 11, '#64748b'); // Newspaper headline ink lines
  hline(c, cx + 5, cx + 7, torsoTop + 13, '#94a3b8');
  rect(c, cx + 9, torsoTop + 11, 4, 5, '#f1f5f9');
  hline(c, cx + 10, cx + 12, torsoTop + 12, '#64748b');
  // Canvas satchel body
  rect(c, cx + 3, torsoTop + 14, 11, 9, canvasBag.sh);
  rect(c, cx + 4, torsoTop + 15, 9, 7, canvasBag.base);
  hline(c, cx + 3, cx + 13, torsoTop + 14, canvasBag.hi2);
  rect(c, cx + 7, torsoTop + 18, 3, 2, '#78350f');

  // 4. Arms & snowy bunny paws (+ raising rolled "EXTRA!" newspaper in idle1!)
  const lArmX = cx - 12;
  const lArmY = torsoTop + 2 - Math.round(armSwing * 0.5);
  rect(c, lArmX, lArmY, 4, 8, shirt.base);
  rect(c, lArmX, lArmY, 2, 7, '#ffffff');
  rect(c, lArmX, lArmY + 8, 4, 5, '#ffffff');
  fillEllipse(c, lArmX + 2, lArmY + 13, 3, 3, '#ffffff');

  if (isHawk) {
    // Enthusiastically raises a rolled morning newspaper ("号外！号外！")!
    drawPixelLine(c, cx + 8, torsoTop + 4, cx + 14, torsoTop - 1, 4, shirt.base);
    drawPixelLine(c, cx + 14, torsoTop - 1, cx + 17, torsoTop - 7, 4, '#ffffff');
    fillEllipse(c, cx + 18, torsoTop - 8, 3, 3, '#ffffff');
    // Rolled white newspaper with crisp black ink lines & red ribbon tie!
    drawPixelLine(c, cx + 16, torsoTop - 6, cx + 24, torsoTop - 16, 4, '#ffffff');
    drawPixelLine(c, cx + 17, torsoTop - 8, cx + 23, torsoTop - 15, 1, '#64748b');
    rect(c, cx + 19, torsoTop - 11, 3, 2, '#dc2626'); // Red paper tie
  } else {
    const rArmX = cx + 8;
    const rArmY = torsoTop + 2 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 4, 8, shirt.base);
    rect(c, rArmX, rArmY, 2, 7, '#ffffff');
    rect(c, rArmX + 1, rArmY + 8, 4, 5, '#ffffff');
    fillEllipse(c, rArmX + 3, rArmY + 13, 3, 3, '#ffffff');
  }

  // 5. Snowy round bunny head + SIGNATURE LONG DROOPING LOP EARS (`垂耳`)!
  const headTop = 26 + bobY;
  const headBot = 48 + bobY;
  const headCx = cx + 1;

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      const dome = Math.sin(t * Math.PI);
      return 13.5 * (0.6 + dome * 0.43);
    },
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );

  // Cute pink Y-shaped bunny nose, rosy cheeks & sparkling warm-amber eyes
  const snoutY = headTop + 13;
  rect(c, headCx + 8, snoutY, 3, 2, '#fb7185');
  px(c, headCx + 9, snoutY + 2, '#f43f5e');
  px(c, headCx + 8, snoutY + 4, '#7c2d12');
  px(c, headCx + 9, snoutY + 3, '#7c2d12');
  px(c, headCx + 10, snoutY + 4, '#7c2d12');
  if (isHawk) {
    rect(c, headCx + 8, snoutY + 4, 4, 3, '#fb7185'); // Excited calling mouth!
  }

  const eyeY = headTop + 9;
  if (blink) {
    hline(c, headCx - 4, headCx, eyeY + 2, NPC_OUTLINE);
    hline(c, headCx + 6, headCx + 9, eyeY + 2, NPC_OUTLINE);
  } else {
    rect(c, headCx - 4, eyeY, 4, 5, '#29150c');
    rect(c, headCx - 3, eyeY + 3, 3, 2, '#d97706');
    rect(c, headCx - 4, eyeY + 1, 2, 2, '#ffffff');
    rect(c, headCx + 6, eyeY, 3, 5, '#29150c');
    rect(c, headCx + 6, eyeY + 3, 3, 2, '#d97706');
    rect(c, headCx + 6, eyeY + 1, 2, 2, '#ffffff');
  }
  rect(c, headCx - 7, eyeY + 5, 3, 2, '#fda4af');
  rect(c, headCx + 8, eyeY + 5, 2, 2, '#fda4af');

  // SIGNATURE LONG FLOPPY LOP-BUNNY EARS hanging gracefully past cheeks to shoulders!
  // Left (near-side) plush drooping lop ear with soft blush-pink inner-ear edge
  fillSculptedShape(
    c,
    headCx - 13,
    headTop + 4,
    headTop + 26,
    (t) => 3.5 + Math.sin(t * Math.PI * 0.85) * 2.4,
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  rect(c, headCx - 12, headTop + 10, 2, 12, '#fecdd3'); // Soft blush inner ear peek
  // Right (far-side) drooping lop ear tucked behind forward cheek
  fillSculptedShape(
    c,
    headCx + 14,
    headTop + 5,
    headTop + 22,
    (t) => 2.5 + Math.sin(t * Math.PI * 0.85) * 1.8,
    fur,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );
  rect(c, headCx + 13, headTop + 10, 1, 8, '#fecdd3');

  // 6. VINTAGE BROWN TWEED NEWSBOY FLAT CAP (`粗花呢报童帽`)!
  const capY = headTop - 7;
  fillEllipse(c, headCx - 1, capY + 6, 15, 6, tweed.base);
  fillEllipse(c, headCx - 2, capY + 4, 12, 3, tweed.hi);
  // Tweed herringbone speckles
  for (let tx = -10; tx <= 8; tx += 4) {
    px(c, headCx + tx, capY + 5, tweed.hi2);
    px(c, headCx + tx + 2, capY + 7, tweed.sh2);
  }
  // Top cap button
  rect(c, headCx - 1, capY - 1, 3, 2, tweed.sh2);
  // Crisp short tweed peak visor pointing right
  rect(c, headCx + 3, capY + 10, 13, 2, tweed.sh2);
  rect(c, headCx + 6, capY + 11, 11, 2, '#451a03');
  hline(c, headCx + 6, headCx + 14, capY + 10, tweed.hi);

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

// =========================================================================
// 9. HOTSPRING — BEAR SCRUB MASTER ("◆ 壮熊搓澡师·大熊师傅")
// Broad-shouldered brown bear in spa headband, mini head towel, white wrap towel & scrub mitt
// =========================================================================
function buildBearScrubMasterSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `bear72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 36;
  const isFlexScrub = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const backLegY = pose === 'walk1' ? -2 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -2 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  const fur = makeRamp('#7c3f1d');
  const tan = makeRamp('#e9c297');
  const towel = makeRamp('#f1f5f9');
  const stripe = makeRamp('#2563eb');
  const mitt = makeRamp('#f472b6');
  const wood = makeRamp('#b45309');

  // 1. Round bear pom tail
  fillEllipse(c, cx - 16, 67 + bobY, 4, 4, fur.sh);
  fillEllipse(c, cx - 17, 66 + bobY, 3, 2, fur.base);
  px(c, cx - 18, 65 + bobY, fur.hi);

  // 2. Sturdy bear legs & hinoki wooden geta sandals
  const drawBearLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 73 + dy;
    const footY = 82 + dy;
    rect(c, lx, legTop, 8, 10, isFront ? fur.base : fur.sh);
    rect(c, lx + 1, legTop, 3, 9, isFront ? fur.hi : fur.base);
    rect(c, lx + 7, legTop, 1, 9, fur.sh2);

    const bx = lx - 1;
    rect(c, bx, footY, 10, 4, fur.base);
    rect(c, bx + 2, footY, 6, 2, fur.hi);
    px(c, bx + 9, footY + 1, tan.base);
    drawPixelLine(c, bx + 3, footY + 2, bx + 8, footY, 2, stripe.base);
    rect(c, bx - 1, footY + 4, 12, 2, wood.base);
    hline(c, bx - 1, bx + 9, footY + 4, wood.hi2);
    rect(c, bx + 1, footY + 6, 3, 2, '#5c2d0c');
    rect(c, bx + 7, footY + 6, 3, 2, '#5c2d0c');
  };
  drawBearLeg(cx - 10 + backLegX, backLegY, false);
  drawBearLeg(cx + 2 + frontLegX, frontLegY, true);

  // 3. Broad-shouldered muscular bear torso
  const torsoTop = 40 + bobY;
  const waistY = 59 + bobY;
  rect(c, cx - 9, torsoTop - 3, 18, 5, fur.base);
  hline(c, cx - 8, cx + 7, torsoTop - 3, fur.hi);
  rect(c, cx - 6, torsoTop - 3, 12, 2, fur.sh2);

  fillSculptedShape(
    c,
    cx,
    torsoTop,
    waistY + 4,
    (t) => 16.5 - t * 2.0 + Math.sin(t * Math.PI) * 1.2,
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  fillEllipse(c, cx - 6, torsoTop + 8, 6, 4, fur.hi);
  hline(c, cx - 10, cx - 3, torsoTop + 5, fur.hi2);
  hline(c, cx - 11, cx - 2, torsoTop + 12, fur.sh2);
  fillEllipse(c, cx + 6, torsoTop + 8, 6, 4, fur.base);
  hline(c, cx + 3, cx + 9, torsoTop + 5, fur.hi);
  hline(c, cx + 2, cx + 11, torsoTop + 12, fur.sh2);
  rect(c, cx, torsoTop + 6, 1, 7, fur.sh);

  // Creamy-tan fuzzy chest tuft
  fillSculptedShape(
    c,
    cx + 1,
    torsoTop + 3,
    torsoTop + 15,
    (t) => (t < 0.35 ? 5.5 + t * 5 : Math.max(2, 7.2 * (1 - ((t - 0.35) / 0.65) * 0.72))),
    tan,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: false }
  );
  rect(c, cx - 3, torsoTop + 4, 2, 3, tan.hi2);
  rect(c, cx + 3, torsoTop + 5, 3, 2, tan.hi);

  // 4. White wrapped bath towel with cobalt onsen stripes
  const towelTop = waistY;
  const towelBot = 76 + bobY;
  fillSculptedShape(c, cx, towelTop, towelBot, (t) => 14.8 + t * 1.0, towel, {
    highlightRows: 2,
    shadowRows: 2,
    rimLeftHi: true,
  });
  rect(c, cx - 15, towelTop, 30, 3, '#ffffff');
  hline(c, cx - 14, cx + 14, towelTop + 3, '#cbd5e1');
  rect(c, cx - 15, towelTop + 5, 30, 2, stripe.base);
  hline(c, cx - 13, cx + 8, towelTop + 5, stripe.hi);
  rect(c, cx - 16, towelBot - 4, 32, 2, stripe.base);
  hline(c, cx - 14, cx + 9, towelBot - 4, stripe.hi);
  drawPixelLine(c, cx - 11, towelTop + 4, cx - 4, towelBot - 2, 1, '#cbd5e1');
  rect(c, cx + 5, towelTop + 3, 2, towelBot - towelTop - 3, '#cbd5e1');
  rect(c, cx + 4, towelTop - 1, 6, 5, '#ffffff');
  rect(c, cx + 6, towelTop + 1, 3, 1, stripe.base);

  // 5. Shoulder hand towel
  rect(c, cx - 16, torsoTop - 1, 8, 17, '#ffffff');
  rect(c, cx - 9, torsoTop, 2, 16, '#cbd5e1');
  rect(c, cx - 16, torsoTop + 12, 8, 2, stripe.base);

  // 6. Muscular bear arms + bath scrub mitt
  const lArmX = cx - 22;
  const lArmY = torsoTop + 3 - Math.round(armSwing * 0.5);
  fillEllipse(c, lArmX + 4, lArmY + 3, 4, 4, fur.base);
  rect(c, lArmX, lArmY + 4, 7, 13, fur.base);
  rect(c, lArmX + 1, lArmY + 4, 2, 11, fur.hi);
  fillEllipse(c, lArmX + 3, lArmY + 18, 4, 3, fur.sh);

  if (isFlexScrub) {
    fillEllipse(c, cx + 16, torsoTop + 6, 4, 4, fur.base);
    drawPixelLine(c, cx + 15, torsoTop + 7, cx + 21, torsoTop + 4, 6, fur.base);
    drawPixelLine(c, cx + 21, torsoTop + 4, cx + 20, torsoTop - 5, 5, fur.base);
    rect(c, cx + 17, torsoTop - 6, 7, 2, '#ffffff');
    rect(c, cx + 16, torsoTop - 13, 8, 7, mitt.base);
    rect(c, cx + 17, torsoTop - 14, 6, 2, mitt.hi);
    rect(c, cx + 15, torsoTop - 10, 2, 3, mitt.base);
    px(c, cx + 18, torsoTop - 12, '#fbcfe8');
    px(c, cx + 21, torsoTop - 10, '#db2777');
    rect(c, cx + 24, torsoTop - 16, 3, 3, '#bae6fd');
    px(c, cx + 24, torsoTop - 16, '#ffffff');
  } else {
    const rArmX = cx + 14;
    const rArmY = torsoTop + 3 + Math.round(armSwing * 0.5);
    fillEllipse(c, rArmX + 2, rArmY + 3, 4, 4, fur.base);
    rect(c, rArmX, rArmY + 4, 7, 10, fur.base);
    rect(c, rArmX + 1, rArmY + 4, 2, 9, fur.hi);
    rect(c, rArmX, rArmY + 13, 7, 2, '#ffffff');
    rect(c, rArmX, rArmY + 15, 8, 7, mitt.base);
    rect(c, rArmX + 1, rArmY + 15, 6, 2, mitt.hi);
    rect(c, rArmX + 7, rArmY + 17, 2, 3, mitt.base);
    px(c, rArmX + 2, rArmY + 16, '#fbcfe8');
    px(c, rArmX + 5, rArmY + 18, '#db2777');
  }

  // 7. Round bear ears, jovial head, twisted SPA HEADBAND & folded mini head towel!
  const headTop = 17 + bobY;
  const headBot = 40 + bobY;
  const headCx = cx + 1;

  fillEllipse(c, headCx - 13, headTop + 3, 5, 5, fur.base);
  fillEllipse(c, headCx - 12, headTop + 4, 3, 3, tan.base);
  fillEllipse(c, headCx + 11, headTop + 3, 5, 5, fur.base);
  fillEllipse(c, headCx + 11, headTop + 4, 3, 3, tan.base);

  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => 15.5 * (0.56 + Math.sin(t * Math.PI) * 0.46),
    fur,
    { highlightRows: 3, shadowRows: 3, rimLeftHi: true }
  );
  rect(c, headCx - 17, headTop + 12, 3, 5, fur.base);

  const snoutY = headTop + 10;
  fillEllipse(c, headCx + 9, snoutY + 5, 8, 6, tan.base);
  fillEllipse(c, headCx + 10, snoutY + 3, 6, 3, tan.hi2);
  rect(c, headCx + 12, snoutY + 1, 6, 4, '#29150c');
  rect(c, headCx + 13, snoutY + 1, 3, 1, '#78523d');
  if (isFlexScrub) {
    hline(c, headCx + 7, headCx + 15, snoutY + 7, '#451a03');
    rect(c, headCx + 9, snoutY + 8, 5, 3, '#fb7185');
    hline(c, headCx + 9, headCx + 13, snoutY + 8, '#ffffff');
  } else {
    hline(c, headCx + 8, headCx + 15, snoutY + 7, '#451a03');
    px(c, headCx + 7, snoutY + 6, '#451a03');
    px(c, headCx + 16, snoutY + 6, '#451a03');
  }

  const eyeY = headTop + 8;
  rect(c, headCx - 6, eyeY - 3, 5, 2, fur.sh2);
  rect(c, headCx + 5, eyeY - 3, 4, 2, fur.sh2);
  if (blink || isFlexScrub) {
    hline(c, headCx - 6, headCx - 2, eyeY + 1, '#1c120c');
    hline(c, headCx + 5, headCx + 8, eyeY + 1, '#1c120c');
  } else {
    rect(c, headCx - 6, eyeY, 4, 4, '#1c120c');
    rect(c, headCx - 5, eyeY + 2, 3, 2, '#78350f');
    rect(c, headCx - 6, eyeY, 2, 2, '#ffffff');
    rect(c, headCx + 5, eyeY, 3, 4, '#1c120c');
    rect(c, headCx + 5, eyeY + 2, 3, 2, '#78350f');
    rect(c, headCx + 5, eyeY, 2, 2, '#ffffff');
  }
  rect(c, headCx - 9, eyeY + 5, 4, 2, '#fb7185');
  rect(c, headCx + 7, eyeY + 5, 3, 2, '#fb7185');

  // Twisted white-and-cobalt Japanese SPA HEADBAND (`温泉鉢巻`) across brow!
  rect(c, headCx - 13, headTop + 2, 26, 3, '#ffffff');
  hline(c, headCx - 12, headCx + 11, headTop + 4, '#cbd5e1');
  for (let hx = -10; hx <= 8; hx += 5) {
    rect(c, headCx + hx, headTop + 2, 2, 3, stripe.base);
  }
  // Trailing spa headband knot tails on back-left!
  rect(c, headCx - 17, headTop + 2, 4, 3, '#ffffff');
  rect(c, headCx - 19, headTop + 4, 3, 3, stripe.base);

  // Cute folded mini onsen towel balanced atop head!
  const htY = headTop - 6;
  rect(c, headCx - 7, htY + 1, 14, 6, '#ffffff');
  hline(c, headCx - 6, headCx + 5, htY, '#ffffff');
  hline(c, headCx - 7, headCx + 6, htY + 3, '#cbd5e1');
  rect(c, headCx + 3, htY + 1, 2, 2, stripe.base);
  rect(c, headCx + 3, htY + 4, 2, 2, stripe.sh);

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

// =========================================================================
// 10. HOTSPRING — RED FOX OKAMI ("◆ 温泉女将·红叶")
// Graceful crimson-kimono fox hostess with gold obi sash, sakura hairpin & folding fan
// =========================================================================
function buildRedfoxOkamiSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `okami72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 37;
  const isFan = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailSway = pose === 'walk1' || pose === 'idle1' ? -2 : pose === 'walk3' ? 2 : 0;
  const backLegY = pose === 'walk1' ? -2 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -2 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -1 : pose === 'walk3' ? 1 : 0;
  const frontLegX = pose === 'walk3' ? -1 : pose === 'walk1' ? 1 : 0;

  const fur = makeRamp('#dc4a1c'); // Autumn-maple russet red-fox fur
  const cream = makeRamp('#fff7ed'); // Snowy cream cheeks & tail tip
  const kimono = makeRamp('#be123c'); // Graceful crimson Japanese kimono
  const obi = makeRamp('#eab308'); // Gleaming gold brocade obi sash
  const sakura = makeRamp('#f9a8d4'); // Sakura hairpin & kimono blossom accents

  // 1. Lush graceful autumn-fox plume tail sweeping behind kimono!
  const ty = 66 + bobY + tailSway;
  fillEllipse(c, cx - 15, 69 + bobY, 10, 6, fur.base);
  fillEllipse(c, cx - 22, ty - 1, 10, 7, fur.base);
  fillEllipse(c, cx - 20, ty - 5, 7, 3, fur.hi);
  fillEllipse(c, cx - 28, ty - 5, 5, 6, cream.base);
  fillEllipse(c, cx - 30, ty - 8, 3, 3, '#ffffff');
  rect(c, cx - 24, ty - 7, 3, 2, cream.base);
  rect(c, cx - 24, ty - 3, 3, 2, cream.sh);

  // 2. White tabi socks & crimson-strapped zori sandals peeking beneath kimono hem!
  const drawZoriFoot = (lx: number, dy: number) => {
    const footY = 82 + dy;
    rect(c, lx, footY, 6, 4, '#ffffff'); // White tabi sock
    rect(c, lx + 1, footY + 3, 4, 1, '#e2e8f0');
    rect(c, lx - 1, footY + 4, 9, 3, '#d6b98c'); // Woven straw zori sole
    hline(c, lx - 1, lx + 7, footY + 6, '#78350f');
    rect(c, lx + 3, footY + 2, 3, 2, '#be123c'); // Crimson hanao strap
  };
  drawZoriFoot(cx - 6 + backLegX, backLegY);
  drawZoriFoot(cx + 2 + frontLegX, frontLegY);

  // 3. Flowing CRIMSON KIMONO (`绯红和服`) with gold brocade OBI SASH (`金织腰带`)!
  const torsoTop = 46 + bobY;
  const hemBot = 83 + bobY;
  // Slender fox throat
  rect(c, cx - 3, torsoTop - 3, 6, 4, cream.base);

  // Ornate gold obi bow (`太鼓结`) peeking behind back on left!
  rect(c, cx - 15, torsoTop + 10, 7, 9, obi.sh);
  rect(c, cx - 14, torsoTop + 11, 5, 7, obi.base);
  hline(c, cx - 14, cx - 10, torsoTop + 11, obi.hi2);
  rect(c, cx - 13, torsoTop + 18, 4, 4, obi.sh2);

  // Flowing full-length crimson kimono silhouette
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    hemBot,
    (t) => 8.6 + t * 2.8,
    kimono,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Crisp snowy-white overlapping Y-shaped kimono under-collar (`白半襟`)!
  drawPixelLine(c, cx - 5, torsoTop, cx + 2, torsoTop + 10, 2, '#ffffff');
  drawPixelLine(c, cx + 6, torsoTop, cx + 1, torsoTop + 9, 2, '#f8fafc');
  // Delicate pink sakura blossom petals embroidered on lower kimono skirt!
  rect(c, cx - 6, torsoTop + 23, 3, 3, sakura.base);
  px(c, cx - 5, torsoTop + 24, '#fef08a');
  rect(c, cx + 3, torsoTop + 28, 3, 3, sakura.hi);
  px(c, cx + 4, torsoTop + 29, '#fef08a');
  rect(c, cx - 2, torsoTop + 32, 2, 2, '#fbcfe8');
  // Gold embroidered bottom kimono hem border
  hline(c, cx - 10, cx + 10, hemBot - 2, '#facc15');
  hline(c, cx - 10, cx + 10, hemBot - 1, kimono.sh2);

  // WIDE GLEAMING GOLD BROCADE OBI SASH (`金织腰带`) around waist!
  const obiY = torsoTop + 11;
  rect(c, cx - 10, obiY, 20, 8, obi.base);
  hline(c, cx - 9, cx + 8, obiY, obi.hi2);
  hline(c, cx - 9, cx + 9, obiY + 7, obi.sh2);
  // Brocade diamond highlights along obi
  for (let ox = -6; ox <= 6; ox += 4) {
    px(c, cx + ox, obiY + 2, '#fef9c3');
    px(c, cx + ox + 2, obiY + 5, obi.sh);
  }
  // Crimson-and-gold knotted obijime cord centered on obi!
  hline(c, cx - 10, cx + 9, obiY + 4, '#9f1239');
  rect(c, cx, obiY + 3, 4, 3, '#fde047');
  px(c, cx + 1, obiY + 4, '#ffffff');

  // 4. Graceful draped kimono furisode sleeves (+ folding sakura fan in idle1!)
  // Left draped sleeve
  rect(c, cx - 13, torsoTop + 2, 5, 16, kimono.base);
  rect(c, cx - 13, torsoTop + 2, 2, 14, kimono.hi);
  hline(c, cx - 13, cx - 9, torsoTop + 17, '#facc15'); // Gold sleeve hem
  rect(c, cx - 11, torsoTop + 14, 3, 3, cream.base); // Dainty paw tucked gracefully

  if (isFan) {
    // Gracefully raises an open GOLD-AND-SAKURA FOLDING FAN (`和风折扇`)!
    drawPixelLine(c, cx + 8, torsoTop + 5, cx + 14, torsoTop + 1, 5, kimono.base);
    rect(c, cx + 10, torsoTop + 4, 5, 7, kimono.sh); // Hanging sleeve drape
    fillEllipse(c, cx + 15, torsoTop, 2, 2, cream.base);
    // Open semicircular Japanese gold-and-sakura fan!
    fillEllipse(c, cx + 19, torsoTop - 6, 7, 5, '#fef08a');
    fillEllipse(c, cx + 19, torsoTop - 7, 6, 3, '#f9a8d4');
    rect(c, cx + 15, torsoTop - 5, 8, 3, '#facc15');
    drawPixelLine(c, cx + 15, torsoTop - 1, cx + 19, torsoTop - 8, 1, '#92400e'); // Fan ribs
    drawPixelLine(c, cx + 15, torsoTop - 1, cx + 24, torsoTop - 6, 1, '#92400e');
    px(c, cx + 20, torsoTop - 8, '#be123c'); // Crimson sakura accent on fan
  } else {
    rect(c, cx + 8, torsoTop + 2, 5, 15, kimono.base);
    rect(c, cx + 8, torsoTop + 2, 2, 13, kimono.hi);
    hline(c, cx + 8, cx + 12, torsoTop + 16, '#facc15');
    rect(c, cx + 10, torsoTop + 13, 3, 3, cream.base);
  }

  // 5. Tall elegant fox ears + BLOOMING SAKURA HAIRPIN (`樱花发簪`) with dangling pearl tassel!
  const headTop = 21 + bobY;
  const headBot = 44 + bobY;
  const headCx = cx + 1;

  for (let row = 0; row < 16; row++) {
    const y = headTop - 14 + row;
    const w = Math.max(2, Math.round(2 + (row / 15) * 9));
    const lx = headCx - 13 + Math.round((row / 15) * 3);
    rect(c, lx, y, w, 1, row < 4 ? '#1e293b' : fur.base);
    if (row >= 6 && w >= 5) rect(c, lx + 2, y, w - 4, 1, '#ffffff');
    const rx = headCx + 4 + Math.round((1 - row / 15) * 3);
    rect(c, rx, y, Math.max(2, w - 1), 1, row < 4 ? '#1e293b' : fur.base);
    if (row >= 6 && w >= 5) rect(c, rx + 1, y, w - 4, 1, '#ffffff');
  }

  // Graceful V-shaped vixen head
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.3) return 12.6 * (0.58 + (t / 0.3) * 0.32);
      if (t < 0.62) return 12.6 * (0.9 + ((t - 0.3) / 0.32) * 0.14);
      return 12.6 * (1.04 * (1 - ((t - 0.62) / 0.38) * 0.7));
    },
    fur,
    { highlightRows: 3, shadowRows: 2, rimLeftHi: true }
  );
  // Soft snowy cheeks & slender smiling vixen muzzle
  rect(c, headCx - 16, headTop + 12, 8, 4, cream.base);
  rect(c, headCx - 17, headTop + 13, 4, 2, '#ffffff');
  fillSculptedShape(
    c,
    headCx + 1,
    headTop + 14,
    headBot,
    (t) => Math.max(3, 11.8 * (1 - t * 0.65)),
    cream,
    { highlightRows: 1, shadowRows: 2, rimLeftHi: false }
  );
  const snoutY = headTop + 12;
  rect(c, headCx + 7, snoutY, 9, 3, fur.base);
  rect(c, headCx + 6, snoutY + 3, 12, 4, '#ffffff');
  rect(c, headCx + 16, snoutY + 1, 3, 3, '#1c1917');
  px(c, headCx + 16, snoutY + 1, '#78716c');
  // Warm serene hostess smile with subtle crimson lip tint
  hline(c, headCx + 9, headCx + 14, snoutY + 6, '#9f1239');
  px(c, headCx + 8, snoutY + 5, '#9f1239');
  px(c, headCx + 15, snoutY + 5, '#9f1239');

  // Serene expressive golden-amber eyes with graceful lashes
  const eyeY = headTop + 9;
  if (blink || isFan) {
    // Graceful smiling crescent eyes (`◡ ◡`) when fanning!
    hline(c, headCx - 5, headCx - 1, eyeY + 2, NPC_OUTLINE);
    px(c, headCx - 6, eyeY + 1, NPC_OUTLINE);
    hline(c, headCx + 5, headCx + 8, eyeY + 2, NPC_OUTLINE);
    px(c, headCx + 9, eyeY + 1, NPC_OUTLINE);
  } else {
    rect(c, headCx - 5, eyeY, 4, 5, '#1c120c');
    hline(c, headCx - 7, headCx - 1, eyeY, '#1c120c'); // Winged eyelash!
    rect(c, headCx - 4, eyeY + 3, 3, 2, '#f59e0b');
    rect(c, headCx - 5, eyeY + 1, 2, 2, '#ffffff');
    rect(c, headCx + 5, eyeY, 3, 5, '#1c120c');
    hline(c, headCx + 5, headCx + 9, eyeY, '#1c120c');
    rect(c, headCx + 5, eyeY + 3, 3, 2, '#f59e0b');
    rect(c, headCx + 5, eyeY + 1, 2, 2, '#ffffff');
  }
  rect(c, headCx - 8, eyeY + 5, 3, 2, '#fda4af');
  rect(c, headCx + 7, eyeY + 5, 2, 2, '#fda4af');

  // BLOOMING PINK SAKURA HAIRPIN (`樱花发簪`) with dangling gold/pearl kanzashi tassel!
  const pinX = headCx - 9;
  const pinY = headTop + 1;
  drawPixelLine(c, pinX - 4, pinY - 3, pinX + 4, pinY + 3, 1, '#facc15'); // Gold pin shaft
  rect(c, pinX - 2, pinY - 2, 5, 5, '#f472b6'); // Sakura blossom
  px(c, pinX, pinY - 3, '#fbcfe8');
  px(c, pinX - 3, pinY, '#fbcfe8');
  px(c, pinX, pinY, '#fef08a'); // Golden pollen center
  // Dangling sakura kanzashi tassel beside ear!
  px(c, pinX - 4, pinY + 3, '#ffffff');
  px(c, pinX - 5, pinY + 5, '#f9a8d4');
  px(c, pinX - 5, pinY + 7, '#facc15');

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

// =========================================================================
// 11. MARKET — RACCOON GACHA KEEPER ("◆ 扭蛋店长·叮当")
// Masked raccoon with ringed tail in purple-gold starry vest holding a golden capsule
// =========================================================================
function buildRaccoonGachaSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `raccoon72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 37;
  const isTossCapsule = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailSway = pose === 'walk1' || pose === 'idle1' ? -2 : pose === 'walk3' ? 2 : 0;
  const backLegY = pose === 'walk1' ? -2 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -2 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  const fur = makeRamp('#78716c'); // Plush silver-taupe raccoon coat
  const dark = makeRamp('#27272a'); // Bandit mask & tail rings
  const vest = makeRamp('#6d28d9'); // Royal-purple starry showman vest
  const shirt = makeRamp('#ffffff'); // Crisp white market shirt
  const pants = makeRamp('#312e81'); // Deep indigo trousers
  const boot = makeRamp('#4c1d95'); // Purple-gold trimmed market boots

  // 1. SIGNATURE BUSHY RINGED RACCOON TAIL (`环纹浣熊尾`)!
  const ty = 65 + bobY + tailSway;
  fillEllipse(c, cx - 15, 68 + bobY, 10, 6, fur.base);
  fillEllipse(c, cx - 22, ty - 2, 10, 7, fur.base);
  fillEllipse(c, cx - 26, ty - 6, 7, 6, dark.base); // Dark tail tip!
  // Crisp alternating charcoal-black raccoon tail rings!
  rect(c, cx - 15, ty - 2, 3, 10, dark.base);
  rect(c, cx - 21, ty - 7, 3, 11, dark.base);
  rect(c, cx - 27, ty - 10, 3, 9, dark.sh2);
  // Silvery highlights between the rings
  rect(c, cx - 18, ty - 5, 3, 3, fur.hi2);
  rect(c, cx - 24, ty - 8, 3, 3, fur.hi2);

  // 2. Indigo trousers & gold-buckled market boots
  const drawRaccoonLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 71 + dy;
    const bootTop = 81 + dy;
    rect(c, lx, legTop, 6, 11, isFront ? pants.base : pants.sh);
    rect(c, lx + 1, legTop, 2, 10, isFront ? pants.hi : pants.base);
    const bx = lx - 1;
    rect(c, bx, bootTop, 8, 8, boot.base);
    rect(c, bx + 7, bootTop + 3, 3, 5, boot.base);
    hline(c, bx, bx + 7, bootTop, '#facc15'); // Gold boot cuff trim!
    rect(c, bx + 2, bootTop + 2, 4, 2, boot.hi);
    rect(c, bx, bootTop + 7, 10, 2, '#1e1b4b');
  };
  drawRaccoonLeg(cx - 7 + backLegX, backLegY, false);
  drawRaccoonLeg(cx + 2 + frontLegX, frontLegY, true);

  // 3. Torso: white shirt + PURPLE-GOLD STARRY VEST (`紫金星空马甲`) + gold bowtie!
  const torsoTop = 48 + bobY;
  const torsoBot = 72 + bobY;
  fillSculptedShape(c, cx, torsoTop, torsoBot, (t) => 10.2 + Math.sin(t * Math.PI) * 1.0, vest, {
    highlightRows: 2,
    shadowRows: 2,
    rimLeftHi: true,
  });
  // White shirt V-neck peeking at top
  rect(c, cx - 3, torsoTop, 7, 6, '#ffffff');
  // Gold embroidered vest trim along lapels & bottom hem
  drawPixelLine(c, cx - 4, torsoTop, cx + 1, torsoTop + 7, 1, '#facc15');
  drawPixelLine(c, cx + 4, torsoTop, cx + 1, torsoTop + 7, 1, '#facc15');
  hline(c, cx - 9, cx + 9, torsoBot - 1, '#facc15');
  // Twinkling gold pixel stars woven into the royal-purple vest!
  px(c, cx - 6, torsoTop + 8, '#fde047');
  px(c, cx - 7, torsoTop + 15, '#fef08a');
  px(c, cx + 6, torsoTop + 11, '#fde047');
  px(c, cx + 5, torsoTop + 18, '#fef08a');
  px(c, cx - 2, torsoTop + 19, '#facc15');
  // Gold vest buttons down center
  rect(c, cx, torsoTop + 9, 2, 2, '#facc15');
  rect(c, cx, torsoTop + 14, 2, 2, '#facc15');
  // Gleaming golden showman bowtie!
  rect(c, cx - 4, torsoTop + 1, 3, 3, '#facc15');
  rect(c, cx + 2, torsoTop + 1, 3, 3, '#facc15');
  rect(c, cx - 1, torsoTop + 1, 3, 3, '#fef08a');

  // 4. Arms + GLEAMING GOLDEN GACHA CAPSULE (`金色扭蛋`) held in right paw!
  const lArmX = cx - 13;
  const lArmY = torsoTop + 2 - Math.round(armSwing * 0.5);
  rect(c, lArmX, lArmY, 4, 8, shirt.base);
  rect(c, lArmX, lArmY + 8, 4, 5, dark.base); // Dark raccoon paws
  fillEllipse(c, lArmX + 2, lArmY + 13, 3, 3, dark.sh);

  if (isTossCapsule) {
    // Proudly presents a sparkling GOLDEN GACHA CAPSULE raised high!
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop - 1, 4, shirt.base);
    drawPixelLine(c, cx + 15, torsoTop - 1, cx + 18, torsoTop - 6, 4, dark.base);
    // Gleaming two-tone golden & pearl gacha capsule!
    fillEllipse(c, cx + 20, torsoTop - 11, 5, 5, '#eab308');
    fillEllipse(c, cx + 20, torsoTop - 13, 4, 3, '#fef08a');
    rect(c, cx + 16, torsoTop - 10, 9, 4, '#ffffff'); // Lower pearl half
    hline(c, cx + 15, cx + 24, torsoTop - 11, '#b45309'); // Capsule equator seam
    px(c, cx + 18, torsoTop - 14, '#ffffff'); // Specular shine!
    // Little pixel sparkles around the golden capsule!
    px(c, cx + 26, torsoTop - 16, '#fef08a');
    px(c, cx + 14, torsoTop - 17, '#facc15');
  } else {
    const rArmX = cx + 9;
    const rArmY = torsoTop + 2 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 4, 8, shirt.base);
    rect(c, rArmX + 1, rArmY + 8, 4, 4, dark.base);
    // Golden gacha capsule cradled in right paw even while strolling!
    fillEllipse(c, rArmX + 6, rArmY + 11, 4, 4, '#eab308');
    rect(c, rArmX + 3, rArmY + 12, 7, 3, '#ffffff');
    hline(c, rArmX + 2, rArmX + 9, rArmY + 11, '#b45309');
    px(c, rArmX + 4, rArmY + 9, '#ffffff');
  }

  // 5. Rounded raccoon ears, fluffy silver-grey head & ICONIC DARK BANDIT MASK!
  const headTop = 24 + bobY;
  const headBot = 47 + bobY;
  const headCx = cx + 1;

  // Rounded dark-backed, white-rimmed raccoon ears!
  fillEllipse(c, headCx - 12, headTop + 1, 5, 5, dark.base);
  fillEllipse(c, headCx - 12, headTop + 1, 3, 3, '#f1f5f9');
  fillEllipse(c, headCx + 10, headTop + 1, 5, 5, dark.base);
  fillEllipse(c, headCx + 10, headTop + 1, 3, 3, '#f1f5f9');

  // Wide fluffy raccoon head (cheek-flared diamond shape!)
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.35) return 14.2 * (0.62 + (t / 0.35) * 0.32);
      if (t < 0.65) return 14.2 * (0.94 + ((t - 0.35) / 0.3) * 0.14);
      return 14.2 * (1.08 * (1 - ((t - 0.65) / 0.35) * 0.58));
    },
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Crisp snowy-white cheek flares & brow arcs framing the bandit mask!
  rect(c, headCx - 16, headTop + 11, 7, 5, '#f8fafc');
  rect(c, headCx - 7, headTop + 5, 16, 2, '#f8fafc');

  // ICONIC CHARCOAL-BLACK RACCOON BANDIT EYE MASK!
  fillEllipse(c, headCx - 4, headTop + 10, 6, 4, dark.sh2);
  fillEllipse(c, headCx + 7, headTop + 10, 5, 4, dark.sh2);
  rect(c, headCx - 2, headTop + 8, 7, 4, dark.base);

  // Cute pointed white-and-silver raccoon snout with glossy black button nose & sly grin!
  const snoutY = headTop + 13;
  fillEllipse(c, headCx + 7, snoutY + 3, 7, 4, '#f8fafc');
  rect(c, headCx + 13, snoutY, 4, 3, '#09090b');
  px(c, headCx + 14, snoutY, '#71717a');
  hline(c, headCx + 7, headCx + 13, snoutY + 5, '#3f3f46');
  px(c, headCx + 6, snoutY + 4, '#3f3f46');
  px(c, headCx + 14, snoutY + 4, '#3f3f46');

  // Bright sparkling amber-gold eyes popping crisply inside the dark raccoon mask!
  const eyeY = headTop + 8;
  if (blink) {
    hline(c, headCx - 6, headCx - 2, eyeY + 2, '#fef08a');
    hline(c, headCx + 5, headCx + 8, eyeY + 2, '#fef08a');
  } else {
    rect(c, headCx - 6, eyeY, 4, 5, '#09090b');
    rect(c, headCx - 5, eyeY + 2, 3, 3, '#facc15');
    rect(c, headCx - 6, eyeY + 1, 2, 2, '#ffffff');
    rect(c, headCx + 5, eyeY, 3, 5, '#09090b');
    rect(c, headCx + 5, eyeY + 2, 3, 3, '#facc15');
    rect(c, headCx + 5, eyeY + 1, 2, 2, '#ffffff');
  }

  // Jaunty miniature purple-and-gold starry showman top-hat clip tilted on brow!
  rect(c, headCx - 5, headTop - 5, 11, 6, vest.base);
  hline(c, headCx - 4, headCx + 4, headTop - 5, vest.hi2);
  rect(c, headCx - 7, headTop, 15, 2, vest.sh2);
  hline(c, headCx - 5, headCx + 5, headTop - 1, '#facc15'); // Gold hatband
  px(c, headCx, headTop - 3, '#fef08a'); // Tiny star emblem

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

// =========================================================================
// 12. MARKET — SNOW LEOPARD GAMER ("◆ 电玩少年·零度")
// Pale-silver spotted snow leopard with cyan neon headphones & cyber hoodie
// =========================================================================
function buildSnowleopardGamerSprite(pose: NpcPose, blink: boolean): HTMLCanvasElement {
  const key = `leopard72_${pose}_${blink ? 'b' : 'o'}`;
  const cached = getCachedNpcSprite(key);
  if (cached) return cached;

  const [raw, c] = createRawSpriteCanvas();
  if (!c) return raw;
  const cx = 37;
  const isPlay = pose === 'idle1';
  const bobY = pose === 'walk1' || pose === 'walk3' ? -2 : 0;
  const tailSway = pose === 'walk1' || pose === 'idle1' ? -2 : pose === 'walk3' ? 2 : 0;
  const backLegY = pose === 'walk1' ? -3 : pose === 'walk3' ? 1 : 0;
  const frontLegY = pose === 'walk3' ? -3 : pose === 'walk1' ? 1 : 0;
  const backLegX = pose === 'walk1' ? -2 : pose === 'walk3' ? 2 : 0;
  const frontLegX = pose === 'walk3' ? -2 : pose === 'walk1' ? 2 : 0;
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk3' ? -2 : 0;

  const fur = makeRamp('#e2e8f0'); // Cool pale-silver snow leopard coat
  const spot = '#475569'; // Charcoal snow-leopard rosette spots
  const hoodie = makeRamp('#1e293b'); // Sleek dark-slate cyber streetwear hoodie
  const neon = '#22d3ee'; // Electric cyan neon trim (zero shadowBlur!)
  const neonHi = '#a5f3fc';
  const pants = makeRamp('#334155'); // Techwear cargo joggers
  const sneaker = makeRamp('#f8fafc'); // Chunky white-and-cyan cyber sneakers

  // 1. EXTRA-LONG ULTRA-FLUFFY SPOTTED SNOW LEOPARD TAIL curling stylishly behind!
  const ty = 64 + bobY + tailSway;
  drawPixelLine(c, cx - 8, 69 + bobY, cx - 22, ty + 4, 7, fur.base);
  drawPixelLine(c, cx - 22, ty + 4, cx - 30, ty - 7, 7, fur.base);
  fillEllipse(c, cx - 29, ty - 11, 5, 5, '#ffffff'); // Plush snowy tail puff tip
  // Cool charcoal snow-leopard rosette spots along the long fluffy tail!
  rect(c, cx - 16, ty + 3, 3, 2, spot);
  rect(c, cx - 23, ty + 2, 3, 3, spot);
  rect(c, cx - 28, ty - 3, 3, 2, spot);
  rect(c, cx - 30, ty - 9, 2, 2, spot);
  rect(c, cx - 20, ty + 1, 2, 2, '#ffffff');

  // 2. Techwear cargo joggers & chunky cyan-trimmed cyber sneakers
  const drawGamerLeg = (lx: number, dy: number, isFront: boolean) => {
    const legTop = 70 + dy;
    const shoeTop = 81 + dy;
    rect(c, lx, legTop, 6, 12, isFront ? pants.base : pants.sh);
    rect(c, lx + 1, legTop, 2, 11, isFront ? pants.hi : pants.base);
    rect(c, lx + 4, legTop + 3, 2, 4, neon); // Cyan techwear side-stripe!
    // Chunky white & cyan neon streetwear sneakers
    const bx = lx - 1;
    rect(c, bx, shoeTop, 8, 8, sneaker.base);
    rect(c, bx + 7, shoeTop + 3, 4, 5, sneaker.base);
    hline(c, bx, bx + 10, shoeTop + 6, neon); // Glowing cyan sole accent!
    hline(c, bx, bx + 10, shoeTop + 7, '#0f172a');
    rect(c, bx + 2, shoeTop + 2, 4, 2, '#0284c7');
  };
  drawGamerLeg(cx - 7 + backLegX, backLegY, false);
  drawGamerLeg(cx + 1 + frontLegX, frontLegY, true);

  // 3. Sleek dark-slate CYBER STREETWEAR HOODIE (`赛博连帽卫衣`) with cyan neon seams!
  const torsoTop = 47 + bobY;
  const torsoBot = 71 + bobY;
  fillSculptedShape(
    c,
    cx,
    torsoTop,
    torsoBot,
    (t) => 10.6 + Math.sin(t * Math.PI) * 1.0,
    hoodie,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Draped cyber hood collar framing neck
  rect(c, cx - 9, torsoTop - 1, 18, 4, hoodie.hi);
  hline(c, cx - 8, cx + 7, torsoTop - 1, neon);
  // Glowing cyan hoodie drawstrings!
  rect(c, cx - 2, torsoTop + 3, 1, 7, neonHi);
  rect(c, cx + 3, torsoTop + 3, 1, 7, neonHi);
  // Crisp cyan pixel-gamepad emblem on hoodie chest!
  rect(c, cx - 4, torsoTop + 9, 9, 5, '#0f172a');
  hline(c, cx - 4, cx + 4, torsoTop + 9, neon);
  px(c, cx - 2, torsoTop + 11, neonHi); // D-pad pixel
  px(c, cx + 2, torsoTop + 11, '#f472b6'); // Pink arcade button pixel
  px(c, cx + 3, torsoTop + 12, neonHi); // Cyan arcade button pixel
  // Front kangaroo hoodie pocket with cyan piping
  rect(c, cx - 7, torsoTop + 16, 15, 6, hoodie.sh);
  hline(c, cx - 7, cx + 7, torsoTop + 16, neon);
  hline(c, cx - 9, cx + 9, torsoBot - 1, hoodie.sh2);

  // 4. Cyber hoodie sleeves, fingerless gamer gloves & retro pixel handheld in idle1!
  const lArmX = cx - 14;
  const lArmY = torsoTop + 2 - Math.round(armSwing * 0.5);
  rect(c, lArmX, lArmY, 5, 11, hoodie.base);
  rect(c, lArmX, lArmY, 2, 10, hoodie.hi);
  rect(c, lArmX, lArmY + 2, 1, 8, neon); // Cyan sleeve neon stripe!
  rect(c, lArmX, lArmY + 11, 4, 3, '#0f172a'); // Fingerless gamer glove
  fillEllipse(c, lArmX + 2, lArmY + 14, 3, 2, fur.base);

  if (isPlay) {
    // Raises a glowing retro pixel handheld console ("GG!")!
    drawPixelLine(c, cx + 9, torsoTop + 4, cx + 15, torsoTop, 5, hoodie.base);
    drawPixelLine(c, cx + 15, torsoTop, cx + 18, torsoTop - 5, 4, hoodie.hi);
    fillEllipse(c, cx + 18, torsoTop - 6, 3, 3, fur.base);
    // Retro pixel handheld console with glowing cyan screen!
    rect(c, cx + 17, torsoTop - 15, 9, 10, '#334155');
    rect(c, cx + 18, torsoTop - 14, 7, 5, neon); // Glowing cyan game screen
    rect(c, cx + 19, torsoTop - 13, 5, 3, neonHi);
    px(c, cx + 21, torsoTop - 12, '#0284c7');
    px(c, cx + 19, torsoTop - 7, '#f8fafc'); // D-pad
    px(c, cx + 23, torsoTop - 7, '#f472b6'); // Action button
    px(c, cx + 24, torsoTop - 8, '#facc15');
  } else {
    const rArmX = cx + 9;
    const rArmY = torsoTop + 2 + Math.round(armSwing * 0.5);
    rect(c, rArmX, rArmY, 5, 11, hoodie.base);
    rect(c, rArmX, rArmY, 2, 10, hoodie.hi);
    rect(c, rArmX + 4, rArmY + 2, 1, 8, neon);
    rect(c, rArmX + 1, rArmY + 11, 4, 3, '#0f172a');
    fillEllipse(c, rArmX + 3, rArmY + 14, 3, 2, fur.base);
  }

  // 5. Rounded snow leopard ears, pale-silver spotted head & CYAN NEON HEADPHONES!
  const headTop = 23 + bobY;
  const headBot = 46 + bobY;
  const headCx = cx + 1;

  // Rounded small pale-silver snow-leopard ears with dark outer rims!
  fillEllipse(c, headCx - 11, headTop, 4, 4, fur.base);
  rect(c, headCx - 14, headTop - 3, 4, 2, spot);
  fillEllipse(c, headCx - 11, headTop + 1, 2, 2, '#fecdd3');
  fillEllipse(c, headCx + 10, headTop, 4, 4, fur.base);
  rect(c, headCx + 9, headTop - 3, 4, 2, spot);
  fillEllipse(c, headCx + 10, headTop + 1, 2, 2, '#fecdd3');

  // Sleek athletic snow-leopard feline head
  fillSculptedShape(
    c,
    headCx,
    headTop,
    headBot,
    (t) => {
      if (t < 0.32) return 13.6 * (0.62 + (t / 0.32) * 0.3);
      if (t < 0.68) return 13.6 * (0.92 + ((t - 0.32) / 0.36) * 0.12);
      return 13.6 * (1.04 * (1 - ((t - 0.68) / 0.32) * 0.52));
    },
    fur,
    { highlightRows: 2, shadowRows: 2, rimLeftHi: true }
  );
  // Subtle charcoal snow-leopard spots on forehead & cheeks!
  rect(c, headCx - 5, headTop + 3, 2, 2, spot);
  rect(c, headCx + 3, headTop + 2, 2, 2, spot);
  px(c, headCx, headTop + 5, spot);
  rect(c, headCx - 10, headTop + 14, 2, 2, spot);
  px(c, headCx - 8, headTop + 17, spot);
  // Stylish swept frost-white feline hair fringe
  rect(c, headCx - 4, headTop - 2, 9, 4, '#ffffff');
  px(c, headCx + 4, headTop + 1, neon); // Tiny cyan cyber hair clip!

  // Snow-leopard muzzle, dark feline nose & cool confident smirk!
  const snoutY = headTop + 13;
  fillEllipse(c, headCx + 7, snoutY + 3, 7, 4, '#ffffff');
  rect(c, headCx + 11, snoutY, 4, 2, '#334155');
  px(c, headCx + 12, snoutY + 2, '#1e293b');
  hline(c, headCx + 7, headCx + 13, snoutY + 5, '#334155');
  px(c, headCx + 14, snoutY + 4, '#334155'); // Cool confident half-smirk!

  // Vivid ice-cyan snow-leopard eyes!
  const eyeY = headTop + 9;
  if (blink) {
    hline(c, headCx - 5, headCx - 1, eyeY + 2, NPC_OUTLINE);
    hline(c, headCx + 5, headCx + 8, eyeY + 2, NPC_OUTLINE);
  } else {
    rect(c, headCx - 5, eyeY, 4, 5, '#0f172a');
    rect(c, headCx - 4, eyeY + 2, 3, 3, neon);
    rect(c, headCx - 4, eyeY + 3, 2, 2, neonHi);
    rect(c, headCx - 5, eyeY + 1, 2, 2, '#ffffff');
    rect(c, headCx + 5, eyeY, 3, 5, '#0f172a');
    rect(c, headCx + 5, eyeY + 2, 3, 3, neon);
    rect(c, headCx + 6, eyeY + 3, 2, 2, neonHi);
    rect(c, headCx + 5, eyeY + 1, 2, 2, '#ffffff');
  }

  // 6. SLEEK GLOWING CYAN NEON OVER-EAR HEADPHONES (`青色霓虹耳机`)!
  // Arching dark headband over crown with cyan LED strip
  hline(c, headCx - 12, headCx + 11, headTop - 4, '#0f172a');
  hline(c, headCx - 10, headCx + 9, headTop - 5, '#1e293b');
  hline(c, headCx - 8, headCx + 7, headTop - 5, neon);
  // Left (near-side) chunky over-ear headphone cup with crisp cyan LED ring!
  rect(c, headCx - 17, headTop + 6, 6, 10, '#0f172a');
  rect(c, headCx - 16, headTop + 7, 4, 8, '#1e293b');
  rect(c, headCx - 15, headTop + 8, 2, 6, neon);
  px(c, headCx - 15, headTop + 9, neonHi);
  drawPixelLine(c, headCx - 14, headTop + 6, headCx - 12, headTop - 3, 2, '#0f172a');
  // Right (far-side) headphone cup edge peeking cleanly
  rect(c, headCx + 12, headTop + 7, 4, 8, '#0f172a');
  rect(c, headCx + 14, headTop + 8, 2, 6, neon);

  const outlined = applyPixelOutline(raw, NPC_OUTLINE);
  raw.width = 0;
  raw.height = 0;
  setCachedNpcSprite(key, outlined);
  return outlined;
}

function getNpcSprite(id: TownNpcId, pose: NpcPose, blink: boolean): HTMLCanvasElement {
  switch (id) {
    case 'fox_shopkeeper':
      return buildFoxShopkeeperSprite(pose, blink);
    case 'calico_gardener':
      return buildCalicoGardenerSprite(pose, blink);
    case 'beaver_angler':
      return buildBeaverAnglerSprite(pose, blink);
    case 'otter_painter':
      return buildOtterPainterSprite(pose, blink);
    case 'corgi_farmer':
      return buildCorgiFarmerSprite(pose, blink);
    case 'collie_herder':
      return buildCollieHerderSprite(pose, blink);
    case 'corgi_instructor':
      return buildCorgiInstructorSprite(pose, blink);
    case 'bunny_newsie':
      return buildBunnyNewsieSprite(pose, blink);
    case 'bear_scrub_master':
      return buildBearScrubMasterSprite(pose, blink);
    case 'redfox_okami':
      return buildRedfoxOkamiSprite(pose, blink);
    case 'raccoon_gacha':
      return buildRaccoonGachaSprite(pose, blink);
    case 'snowleopard_gamer':
    case 'lingxun':
    case 'cuicuisha':
    case 'dongdong':
    case 'xiaoyu':
    case 'mingsu':
      return buildSnowleopardGamerSprite(pose, blink);
  }
}

const NPC_NAMEPLATE_WIDTH_CACHE = new Map<string, number>();
const NPC_NAMEPLATE_WIDTH_CACHE_MAX = 512;

function measureTownNpcLabelWidth(ctx: CanvasRenderingContext2D, label: string): number {
  const key = `${ctx.font}|${label}`;
  const cached = NPC_NAMEPLATE_WIDTH_CACHE.get(key);
  if (cached !== undefined) return cached;
  const width = Math.ceil(ctx.measureText(label).width);
  if (NPC_NAMEPLATE_WIDTH_CACHE.size >= NPC_NAMEPLATE_WIDTH_CACHE_MAX) {
    const oldestKey = NPC_NAMEPLATE_WIDTH_CACHE.keys().next().value;
    if (oldestKey !== undefined) NPC_NAMEPLATE_WIDTH_CACHE.delete(oldestKey);
  }
  NPC_NAMEPLATE_WIDTH_CACHE.set(key, width);
  return width;
}

/**
 * Draws a wandering Town NPC at feet-centered `(npc.x, npc.y)` in `640×360`
 * world coordinates (matching `drawWorldCharacter`), rendering native `72×96`
 * sprites into the exact `36×48` world footprint (1:1 density on `1280×720`),
 * plus a crisp floating nameplate tag clamped strictly inside `[38, 602]`.
 * Strictly ZERO `ctx.shadowBlur`.
 */
export function drawTownNpc(
  ctx: CanvasRenderingContext2D,
  npc: TownNpcRuntime,
  timeMs: number,
  isHovered = false
): void {
  if (ctx.canvas.width <= 0 || ctx.canvas.height <= 0) return;
  const profile = NPC_PROFILES[npc.id];
  const isPaused = npc.pauseTimer > 0;
  const drawX = Math.round(npc.x);
  const drawY = Math.round(npc.y);

  // 1. Crisp pixel ground contact shadow
  const shadowHalfW = profile.shadowHalfW;
  ctx.fillStyle = 'rgba(20, 12, 8, 0.30)';
  ctx.fillRect(drawX - shadowHalfW, drawY - 2, shadowHalfW * 2, 4);
  ctx.fillRect(drawX - shadowHalfW + 2, drawY - 3, (shadowHalfW - 2) * 2, 6);

  // 2. Crisp pixel hover selection brackets under feet (zero shadowBlur!)
  if (isHovered) {
    const pulse = Math.floor(timeMs / 240) % 2;
    ctx.fillStyle = pulse === 0 ? '#fde047' : '#f59e0b';
    const rx = shadowHalfW + 3;
    ctx.fillRect(drawX - rx, drawY - 3, 4, 1);
    ctx.fillRect(drawX + rx - 4, drawY - 3, 4, 1);
    ctx.fillRect(drawX - rx, drawY + 2, 4, 1);
    ctx.fillRect(drawX + rx - 4, drawY + 2, 4, 1);
    ctx.fillRect(drawX - rx - 1, drawY - 2, 1, 4);
    ctx.fillRect(drawX + rx, drawY - 2, 1, 4);
  }

  // 3. Prefer NB3 studio_64 true-pixel sprite & true 8-frame living behaviors!
  // In Hot Spring (`hotspring`), all 7 named protagonists automatically switch to `none` swimwear!
  const activeSpriteId = townSpriteId(npc);
  const isReacting = Boolean(npc.reactPose && npc.reactUntilMs && timeMs < npc.reactUntilMs);
  const livePose: Nb3ActionPose | null = isReacting
    ? (npc.reactPose ?? null)
    : isPaused
      ? (npc.idlePose ?? null)
      : null;

  let drewNb3 = false;
  if (livePose && hasReady8fAction(activeSpriteId, livePose)) {
    if (livePose === 'sit_a' || livePose === 'hold_item') {
      // Subtle grounded wooden pixel stool/cushion under seated or tea-drinking NPC
      ctx.fillStyle = '#3b1e0a';
      ctx.fillRect(drawX - 9, drawY - 11, 18, 3);
      ctx.fillStyle = '#9a6338';
      ctx.fillRect(drawX - 8, drawY - 10, 16, 2);
      ctx.fillStyle = '#5c341d';
      ctx.fillRect(drawX - 7, drawY - 8, 2, 7);
      ctx.fillRect(drawX + 5, drawY - 8, 2, 7);
    }
    drewNb3 = drawNb3ActionPose(ctx, activeSpriteId, livePose, npc.x, npc.y, {
      facing: npc.facing,
      scale: 1.0,
      drawShadow: false,
      timeMs,
    });
  }

  if (!drewNb3) {
    drewNb3 = drawNb3Sprite(ctx, activeSpriteId, npc.x, npc.y, {
      facing: npc.facing,
      moving: !isPaused,
      timeMs,
      scale: 1.0,
      drawShadow: false,
      isHovered: false,
      entityKey: `town_${npc.id}`,
    });
  }

  if (!drewNb3) {
    let pose: NpcPose;
    if (isPaused) {
      pose = Math.floor(timeMs / 560) % 2 === 0 ? 'idle0' : 'idle1';
    } else {
      const step = Math.floor(npc.walkPhase) % 4;
      pose =
        step === 0
          ? 'walk0'
          : step === 1
            ? 'walk1'
            : step === 2
              ? 'walk2'
              : 'walk3';
    }
    // Gentle staggered natural eye blink (~every 3.5-4.1s for 160ms, never synchronized)
    const blink =
      (timeMs + profile.blinkOffsetMs) % profile.blinkCycleMs > profile.blinkCycleMs - 160;
    const sprite = getNpcSprite(npc.id, pose, blink);
    if (sprite && sprite.width > 0 && sprite.height > 0) {
      const gentleIdleBounce = isPaused && Math.floor(timeMs / 560) % 2 === 1 ? -1 : 0;
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        if (npc.facing === 'left') {
          ctx.translate(
            Math.round(drawX + NPC_WORLD_W / 2),
            Math.round(drawY - NPC_WORLD_H + 3 + gentleIdleBounce)
          );
          ctx.scale(-1, 1);
          ctx.drawImage(sprite, 0, 0, NPC_WORLD_W, NPC_WORLD_H);
        } else {
          ctx.drawImage(
            sprite,
            Math.round(drawX - NPC_WORLD_W / 2),
            Math.round(drawY - NPC_WORLD_H + 3 + gentleIdleBounce),
            NPC_WORLD_W,
            NPC_WORLD_H
          );
        }
      } finally {
        ctx.restore();
      }
    }
  }

  // 4. Compact, non-obstructive wood/parchment nameplate badge (clamped inside [38, 602])
  ctx.save();
  try {
    ctx.globalAlpha = isHovered ? 0.96 : 0.78;
    const label = isHovered
      ? `${profile.shortName}`
      : profile.shortName;
    ctx.font = isHovered
      ? 'bold 6.4px "Microsoft YaHei", "PingFang SC", sans-serif'
      : 'bold 5.6px "Microsoft YaHei", "PingFang SC", sans-serif';

    const textW = measureTownNpcLabelWidth(ctx, label);
    const padX = isHovered ? 4 : 3;
    const boxW = Math.max(isHovered ? 38 : 26, textW + padX * 2);
    const boxH = isHovered ? 11 : 9;
    const bob = isHovered ? Math.round(Math.sin(timeMs / 320 + profile.bobPhaseOffset) * 0.8) : 0;
    const bx = Math.max(38, Math.min(602 - boxW, Math.round(drawX - boxW / 2)));
    const by = Math.max(6, Math.round(drawY - profile.headWorldH - (isHovered ? 13 : 10) + bob));

    // Crisp 1px pixel drop shadow (zero shadowBlur)
    ctx.fillStyle = 'rgba(30, 15, 6, 0.28)';
    ctx.fillRect(bx + 1, by + 1, boxW, boxH);

    // Outer pixel wood / warm-gold border
    ctx.fillStyle = isHovered ? '#b45309' : '#593318';
    ctx.fillRect(bx, by, boxW, boxH);

    // Warm parchment fill
    ctx.fillStyle = isHovered ? '#fef9c3' : '#fffbeb';
    ctx.fillRect(bx + 1, by + 1, boxW - 2, boxH - 2);

    // Tiny pointer pixel only when hovered
    if (isHovered) {
      const tailX = Math.max(bx + 4, Math.min(bx + boxW - 5, drawX));
      ctx.fillStyle = '#b45309';
      ctx.fillRect(tailX - 1, by + boxH, 3, 1.5);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(tailX, by + boxH - 1, 1, 1.5);
    }

    // Tag text
    ctx.fillStyle = isHovered ? '#78350f' : '#451a03';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + boxW / 2, by + boxH / 2 + 0.4);
  } finally {
    ctx.restore();
  }
}

// =========================================================================
// CONTEXTUAL DIALOGUE ENGINE (12 BESPOKE ZONE-EXCLUSIVE POOLS)
// + ONCE-DAILY +10 HONEY COIN GREETING GIFT
// =========================================================================

function getLocalCalendarDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidCalendarDateKey(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const maxYear = new Date().getFullYear() + 1;
  if (y < 2000 || y > maxYear || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

function tryClaimDailyNpcGift(): { coins: number; prevDate: string | null } | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const today = getLocalCalendarDateKey();
    const lastClaimed = window.localStorage.getItem(DAILY_GIFT_STORAGE_KEY);
    if (
      isValidCalendarDateKey(lastClaimed) &&
      lastClaimed >= today
    ) {
      return undefined;
    }
    window.localStorage.setItem(DAILY_GIFT_STORAGE_KEY, today);
    return { coins: DAILY_GIFT_AMOUNT, prevDate: lastClaimed };
  } catch {
    return undefined;
  }
}

export function revertDailyNpcGift(prevDate: string | null = null): void {
  if (typeof window === 'undefined') return;
  try {
    if (prevDate === null) {
      window.localStorage.removeItem(DAILY_GIFT_STORAGE_KEY);
    } else {
      window.localStorage.setItem(DAILY_GIFT_STORAGE_KEY, prevDate);
    }
  } catch {
    // Ignore storage cleanup errors.
  }
}

interface DialogueTemplate {
  text: string;
  actionLabel?: string;
  actionKey?: TownNpcActionKey;
}

function resolveDynamicOutdoorGreeting(
  id: TownNpcId,
  fallback: string,
  ctx: LivingDialogueContext
): string {
  const { weather, timePhase, season } = ctx;
  switch (id) {
    case 'fox_shopkeeper':
      if (weather === 'rain') return '下雨啦，我刚把信箱盖扣严实，回廊里给你温了壶热红茶，快进屋抖抖水汽～';
      if (weather === 'snow') return '庭院落雪喽！刚清扫完门前台阶，进小屋暖暖手脚再出门吧～';
      if (timePhase === 'sunset') return '夕阳把庭院木廊染成琥珀色啦，这会儿最适合坐长椅吹风收信～';
      if (timePhase === 'late_night') return '夜深露重，院灯我一直替你亮着呢，逛完早点回屋歇息呀。';
      return fallback;
    case 'calico_gardener':
      if (weather === 'rain') return '喵呜～绵绵细雨最省水壶啦！刚给娇嫩的花苗搭好小遮雨棚～';
      if (weather === 'snow') return '下雪啦喵！别担心，花根我都盖好干草保暖了，雪停开春准保抽新芽～';
      if (timePhase === 'dawn') return '早安喵～清晨露水还挂在花瓣上呢，这时候松土泥巴香得很！';
      return fallback;
    case 'beaver_angler':
      if (weather === 'rain') return '咯吱咯吱～气压一降鱼群就爱靠岸找食！老木披上蓑衣照样守栈道！';
      if (weather === 'snow') return '雪落绒溪鱼沉底，耐得住性子才钓得出冬日肥锦鲤，小友来陪老木坐会儿？';
      if (timePhase === 'sunset') return '夕阳贴在水面上像洒了一层碎金，正是鱼儿傍晚开口的好钟点！';
      return fallback;
    case 'otter_painter':
      if (weather === 'rain') return '雨点在水面上敲出一圈圈银环，水彩湿画法今天直接免费开外挂啦！';
      if (weather === 'snow') return '白雪映着墨绿溪水，色温冷得超高级！我刚调出最绝的冰灰蓝颜料～';
      if (timePhase === 'sunset') return '抓紧黄金一小时！这抹粉橘晚霞过十分钟就会溜走，我笔都要画冒烟啦！';
      return fallback;
    case 'corgi_farmer':
      if (weather === 'rain') return '汪！老天爷亲自帮忙浇地，今天省了麦兜两大桶水！顺便钻红谷仓避避雨吧！';
      if (weather === 'snow') return '瑞雪兆丰年汪！麦田盖上白棉被，明年的萝卜准保个个水灵脆甜！';
      if (timePhase === 'dawn') return '早起巡田精神爽汪！晨雾还没散，风车塔就已经咯吱转起来啦！';
      return fallback;
    case 'collie_herder':
      if (weather === 'snow') return '在雪地里绕着风车慢跑爪印一串串的超解压！要不要一起活动活动身子？';
      if (timePhase === 'sunset') return '晚风顺着麦浪吹过来，连风车叶片转得都比中午轻快三分！';
      return fallback;
    case 'corgi_instructor':
      if (weather === 'rain' || weather === 'snow') return '恶劣天气站台巡逻更不能松懈！道岔信号灯全部正常，冒险者放心通行！';
      if (timePhase === 'late_night') return '深夜执勤中！站台铁轨安静得很，遇到任何异常班次记得第一时间保持冷静！';
      return fallback;
    case 'bunny_newsie':
      if (weather === 'rain') return '油纸伞护着头版晨报！下雨天八卦和奇闻传得反而更快，快来看看今日特刊！';
      if (timePhase === 'dawn') return `头班车配头版早报！油墨还带着热乎气呢，${TOWN_BRAND}第一手消息都在这儿！`;
      return fallback;
    case 'bear_scrub_master':
      if (weather === 'snow') return '哈哈！下雪天泡露天雪见温泉才是人间头等大事！头顶飘雪身子滚烫，快下池子！';
      if (weather === 'rain') return '听着竹林雨声泡热汤，水汽蒸腾得像仙境一样，今天搓背力道我给你调温柔点！';
      return fallback;
    case 'redfox_okami':
      if (weather === 'snow') return '初雪落入竹石汤池，正是难得的「雪见风吕」雅景，温好的清甜鲜奶已为您备妥。';
      if (weather === 'rain') return '细雨敲打竹篱，汤屋热气愈发氤氲，此刻入池最能涤去一身倦意。';
      if (season === 'autumn') return '红枫叶偶落汤面，秋风微凉而泉水正暖，欢迎慢慢小憩。';
      return fallback;
    case 'raccoon_gacha':
      if (weather === 'rain') return '咔哒咔哒～雨天进风语酒馆躲雨的人多，连我的扭蛋机出金率都跟着水涨船高喔！';
      if (weather === 'snow') return '下雪天手冷？进酒馆暖暖爪子顺手转颗幸运金蛋，保证欧气暖到心坎里！';
      return fallback;
    case 'snowleopard_gamer':
      if (weather === 'snow') return '落雪天雪豹自带主场加成！反应速度感觉快了两帧，电玩城随时等你来踢馆～';
      if (weather === 'rain') return '外面下雨正好零负罪感宅电玩城连刷三小时！今晚准备冲哪台机子的榜一？';
      if (timePhase === 'late_night') return '深夜霓虹街最出片，电玩城机器屏幕亮得像灯塔一样，夜猫子集合！';
      return fallback;
    case 'lingxun':
      if (weather === 'rain') return '起雨了，风里湿度一下子提上来了。稍微吹会儿雨风我就去风语酒馆躲着，别淋感冒了';
      if (weather === 'snow') return '下雪天空气清冽得很，龙翼沾点碎雪倒挺提神。逛完这圈去酒馆喝杯热的吧';
      if (timePhase === 'sunset') return '黄昏的风最舒服，不燥不冷。刚收尾一个小念头出来转转，晚霞挺耐看的';
      if (timePhase === 'late_night') return '这么晚还在外头逛？夜深人静的时候思路确实清楚，不过歇会儿也挺重要';
      return fallback;
    case 'cuicuisha':
      if (weather === 'rain') return '东东！下小雨啦，护目镜上都沾着小水珠呢～咱们逛完这小段就快跑回暖呼呼的小屋吧！';
      if (weather === 'snow') return '下雪啦！看我鼻尖接住一片雪花——手有点凉，东东借我揣一下兜嘛！';
      if (timePhase === 'sunset') return '傍晚的光把影子拉得好长呀，牵着东东慢慢逛小镇感觉像在电影画面里一样～';
      return fallback;
    case 'dongdong':
      if (weather === 'rain') return '细雨沙沙的像黑胶唱片底噪一样温柔～我和脆脆鲨刚打算回小屋泡热茶听歌呢！';
      if (weather === 'snow') return '下雪天出门必须跟脆脆鲨挨得更紧才暖和！雪踩起来咯吱咯吱像节拍器呢～';
      if (timePhase === 'sunset') return '落日余晖洒在小镇屋顶上超有感觉！脑子里已经浮出一段适合黄昏散步的吉他和弦啦～';
      return fallback;
    case 'xiaoyu':
      if (weather === 'snow') return `飘雪的时候${TOWN_BRAND}和极光雪镇像是连成了一片～冰风拂过羽翼，说不出的惬意`;
      if (weather === 'rain') return `细雨打湿羽毛飞起来会重一些，刚好放慢脚步在地面多逛逛${TOWN_BRAND}的街景`;
      if (timePhase === 'sunset') return '趁夕阳还没沉进山脊，在小镇上空盘旋了一圈才落下来，晚风暖得很温柔';
      return fallback;
    case 'mingsu':
      if (weather === 'snow') return '外面飘雪正冷呢，红 M 帽檐都结霜了——走，现在去拉面馆嗦碗滚烫豚骨面绝对封神！';
      if (weather === 'rain') return '下雨天逛街全靠一碗热汤拉面吊着魂！再走两步我就拐回夜市吧台找拉面开锅啦！';
      if (timePhase === 'sunset') return '太阳一偏西，我这胃就自动导航去夜市拉面馆了，要不要一起顺路过去？';
      return fallback;
  }
}

/**
 * Builds a witty, character-faithful line tailored to the current weather,
 * season, or finer time-of-day (`dawn`, `sunset`, `late_night`).
 */
function buildAmbientLivingLine(
  id: TownNpcId,
  ctx: LivingDialogueContext
): DialogueTemplate | null {
  const { weather, season, timePhase } = ctx;
  switch (id) {
    case 'fox_shopkeeper':
      if (weather === 'rain') {
        return EDITION.hasStudyFeatures
          ? {
              text: '一到雨天我就得满院子巡查信箱和木檐，生怕外域寄来的明信片受潮。趁屋里暖和，翻翻书架上的笔记顺便喝口热茶最稳妥～',
              actionLabel: '翻阅技术笔记 & CS 问答',
              actionKey: 'study',
            }
          : {
              text: '一到雨天我就得满院子巡查信箱和木檐，生怕外域寄来的明信片受潮。趁屋里暖和，窝在客厅沙发泡口热茶翻翻小镇指南最稳妥～',
              actionLabel: '查看小镇游玩指南',
              actionKey: 'guide',
            };
      }
      if (weather === 'snow') {
        return {
          text: '初雪落满庭院青石板，看着清净，扫起来可费了我半小时！想看更壮观的雪景与翡翠极光的话，直接展开地图去极光雪镇吧！',
          actionLabel: '打开小镇全景地图',
          actionKey: 'map',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '黄昏是庭院最出片的钟点——暖橘霞光铺满草坪，大熊师傅和木叔这会儿多半正往风语酒馆挪步呢。要不要先放一轮暮色礼花？',
          actionLabel: '燃放黄昏像素烟花',
          actionKey: 'fireworks',
        };
      }
      if (timePhase === 'dawn') {
        return {
          text: '早安！趁清晨凉爽把庭院信件理顺了，今天小镇各个角落都精神饱满。打算先去农场收菜，还是直接去鱼塘碰碰手气？',
          actionLabel: '打开小镇全景地图',
          actionKey: 'map',
        };
      }
      if (timePhase === 'late_night') {
        return {
          text: '夜深啦，连树梢的风声都慢了半拍。这个点儿还清醒的除了咱俩，大概就剩风语酒馆里的凌巽和电玩城里的零度咯！',
          actionLabel: '燃放深夜星空烟花',
          actionKey: 'fireworks',
        };
      }
      if (season === 'autumn') {
        return {
          text: '秋风一起，扫完门前落叶回头又铺了一层红枫，干脆留着当天然地毯啦！赤枫古镇这会儿怕是整条街都燃成暖金色咯～',
          actionLabel: '打开地图看赤枫古镇',
          actionKey: 'map',
        };
      }
      if (season === 'summer') {
        return {
          text: '仲夏午后蝉鸣震天，树荫底下摆张藤椅摇蒲扇最巴适～等入夜萤火虫飞起来，庭院就彻底变成避暑胜地啦！',
          actionLabel: '查看小镇游玩指南',
          actionKey: 'guide',
        };
      }
      return null;

    case 'calico_gardener':
      if (weather === 'rain') {
        return {
          text: '喵呜～这场细雨下得恰到好处，泥土吸饱水气，连花瓣都被洗得透亮！平时浇水还得挑桶，今天总算能偷会儿懒听雨发呆喵～',
          actionLabel: '查看庭院互动小贴士',
          actionKey: 'guide',
        };
      }
      if (weather === 'snow') {
        return {
          text: '下雪天草帽顶上积了一小撮白雪，抖一抖凉丝丝的喵！花坛里埋了防寒干草，等来年春风一吹，满院樱花会开得更盛！',
          actionLabel: '打开地图去温泉暖暖身',
          actionKey: 'map',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '夕阳斜斜照在花茎上，每片叶子边缘都镶了金边喵～这会儿给花坛松土最不晒，心情也跟着软绵绵的！',
          actionLabel: '点亮黄昏樱花烟花',
          actionKey: 'fireworks',
        };
      }
      if (timePhase === 'dawn') {
        return {
          text: '早起的猫儿有露水花看喵！清晨叶片上的水珠一晃就折射出小彩虹，趁空气清甜赶紧在庭院伸个懒腰吧！',
          actionLabel: '查看庭院互动小贴士',
          actionKey: 'guide',
        };
      }
      if (season === 'autumn') {
        return {
          text: '秋天把落叶堆在树根边发酵，来年就是最肥沃的腐殖土喵～自然界的循环讲究得很，急不得也偷懒不得！',
        };
      }
      if (season === 'summer') {
        return {
          text: '夏天太阳毒，给花浇水得赶早晚，不然水珠当放大镜会把叶子晒蔫的喵——这可是园艺老手才知道的窍门！',
        };
      }
      return null;

    case 'beaver_angler':
      if (weather === 'rain') {
        return {
          text: '老钓翁的经验你记好咯：落雨前气压微降，水里溶氧变化，大锦鲤和鲈鱼反而爱贴近浅水觅食！披件蓑衣甩两竿，保准比大晴天咬钩勤！',
          actionLabel: '查看锦鲤垂钓指南',
          actionKey: 'guide',
        };
      }
      if (weather === 'snow') {
        return {
          text: '冬雪天池水冷冽清透，杂鱼不闹窝，敢咬钩的往往是沉在深水里的大家伙！手冻僵了别硬扛，收竿去樱花温泉泡透再战！',
          actionLabel: '打开地图去樱花温泉',
          actionKey: 'map',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '夕阳沉水这半小时，水面浮虫最多，鱼儿接二连三打水花！老木刚眯着眼盯稳浮标，你要不要也在旁边支根竿？',
          actionLabel: '查看锦鲤垂钓指南',
          actionKey: 'guide',
        };
      }
      if (timePhase === 'dawn') {
        return {
          text: '晨雾贴着绒溪水面还没散尽，这叫「早口黄金期」！水里静悄悄的，浮标轻轻一点就得屏住呼吸！',
        };
      }
      if (timePhase === 'late_night') {
        return {
          text: '后半夜水边静得能听见鱼尾拍水声。夜钓最容易撞见磷光闪闪的月光水母和深渊星鳗——胆大心细就甩一竿试试！',
          actionLabel: '查看锦鲤垂钓指南',
          actionKey: 'guide',
        };
      }
      if (season === 'autumn') {
        return {
          text: '秋高气爽鱼贴膘！红枫飘在水面上别老当成浮标拉竿，哈哈，老木上周自己都看花眼空抽了两回！',
        };
      }
      return null;

    case 'otter_painter':
      if (weather === 'rain') {
        return {
          text: '下雨天画水彩最考验水分控制啦——空气一潮，颜料在纸上自己晕出朦胧雨雾感，反倒画出了晴天绝对调不出来的诗意！',
          actionLabel: '翻阅小镇风景指南',
          actionKey: 'guide',
        };
      }
      if (weather === 'snow') {
        return {
          text: '雪天的绒溪鱼塘像一幅淡墨青绿山水！只需留白宣纸底色，再在锦鲤背脊点一笔朱红，整张画瞬间就活起来啦！',
          actionLabel: '打开世界地图去写生',
          actionKey: 'map',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '晚霞把池塘染成紫罗兰混蜜桃橘，这就是画师梦寐以求的「黄金时刻」呀！再帮我添一轮像素烟花，构图直接封神！',
          actionLabel: '为黄昏写生放烟花',
          actionKey: 'fireworks',
        };
      }
      if (timePhase === 'dawn') {
        return {
          text: '清晨的薄雾自带柔焦滤镜，岸边柳树和木栈道层次分明得不得了！早起架画板果然从不亏待人～',
        };
      }
      if (season === 'summer') {
        return {
          text: '夏天的日光白亮刺眼，阴影却偏冷钴蓝——这高饱和度画起来特别爽快，傍晚还能顺手画一页流萤夜景！',
        };
      }
      return null;

    case 'corgi_farmer':
      if (weather === 'rain') {
        return {
          text: '汪！下雨天泥土松软，萝卜缨子喝饱水蹭蹭往上蹿！麦兜今天不用扛水桶浇地，正好躲红谷仓里把农具擦得锃亮！',
          actionLabel: '查看农场与谷仓指南',
          actionKey: 'guide',
        };
      }
      if (weather === 'snow') {
        return EDITION.hasStudyFeatures
          ? {
              text: '下雪不耽误农闲盘账汪！雪盖住冬麦能保暖又能冻跑地里虫子，咱们进红谷仓烘着干草香，顺便刷几道题充充电呗！',
              actionLabel: '刷题充电赚蜜罐币',
              actionKey: 'study',
            }
          : {
              text: '下雪不耽误农闲盘账汪！雪盖住冬麦能保暖又能冻跑地里虫子，咱们进红谷仓烘着干草香，再去夜市电玩城赢点蜜罐币呗！',
              actionLabel: '去电玩城赢蜜罐币',
              actionKey: 'arcade',
            };
      }
      if (timePhase === 'sunset') {
        return {
          text: '夕阳照着风车叶片慢慢转，金黄麦穗晃成一片海——每天干完农活看到这画面，麦兜觉得再累都值了汪！',
          actionLabel: '燃放黄昏丰收烟花',
          actionKey: 'fireworks',
        };
      }
      if (timePhase === 'dawn') {
        return {
          text: '早起的农夫先抢头茬露水菜汪！趁太阳还没晒热，把田垄松一遍土，下午就能舒舒服服躺草垛晒太阳啦！',
        };
      }
      if (season === 'autumn') {
        return {
          text: '秋天是农场的巅峰时刻汪！谷仓堆得满满当当，连风里都是烤红薯和熟麦子的香味，晚上必须去夜市犒劳自己！',
          actionLabel: '打开小镇地图传送',
          actionKey: 'map',
        };
      }
      return null;

    case 'collie_herder':
      if (weather === 'rain') {
        return {
          text: '雨天田埂有点滑，跑起来得注意刹住爪子！不过雨一停空气里全是青草和泥土味，冲刺三圈绝对神清气爽！',
          actionLabel: '出发挑战像素地牢',
          actionKey: 'dungeon',
        };
      }
      if (weather === 'snow') {
        return {
          text: '雪地阻力大，跑一圈抵平时两圈体能训练！风车塔里避风又暖和，跑完热身进去听木齿轮咔哒响最解压啦！',
          actionLabel: '打开小镇游玩指南',
          actionKey: 'guide',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '黄昏清点完最后一袋谷物收工！晚风凉飕飕的，待会儿去夜市电玩城拉上零度搓两局街机放松一下正好！',
          actionLabel: '前往像素电玩城',
          actionKey: 'arcade',
        };
      }
      if (timePhase === 'late_night') {
        return {
          text: '农场入夜后安静得只能听见风车慢悠悠的木轴声，顺便抬头看看银河——明天又是精力满满的一天！',
        };
      }
      return null;

    case 'corgi_instructor':
      if (weather === 'rain') {
        return {
          text: '雨天铁轨湿滑，站台进站制动距离变长，本教官必须盯着每一盏信号灯！冒险者出门也别忘了检查装备耐久！',
          actionLabel: '出发挑战像素地牢',
          actionKey: 'dungeon',
        };
      }
      if (weather === 'snow') {
        return {
          text: '雪夜执勤最考验意志力！道岔防冻装置运转正常，通往极光雪镇的专线也一路绿灯，随时可以乘车出发！',
          actionLabel: '打开世界地图传送',
          actionKey: 'map',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '黄昏晚高峰班次密集，站台秩序井然！等天色完全黑下来，森林车站可就得打起十二分精神防范异常班次喽！',
          actionLabel: '打开世界地图传送',
          actionKey: 'map',
        };
      }
      if (timePhase === 'late_night') {
        return {
          text: '午夜钟声敲过，站台广播偶有电流杂音……保持警觉！要是敢踏上那趟绿皮夜车，务必逐字读清每一条乘车守则！',
          actionLabel: '发射站台信号烟花',
          actionKey: 'fireworks',
        };
      }
      if (timePhase === 'dawn') {
        return {
          text: '晨光破晓，首班列车准点鸣笛！熬过长夜的站台最让人踏实，今天也去像素地牢或外域大展身手吧！',
          actionLabel: '出发挑战像素地牢',
          actionKey: 'dungeon',
        };
      }
      return null;

    case 'bunny_newsie':
      if (weather === 'rain') {
        return {
          text: '细雨版号外！为了防止油墨洇花，雪球特地给每份《小镇晨报》裹了防潮油纸——雨天躲在风语酒馆里看报喝热饮最配啦！',
          actionLabel: '翻阅小镇游玩指南',
          actionKey: 'guide',
        };
      }
      if (weather === 'snow') {
        return {
          text: '雪季特刊新鲜出炉！大熊师傅力推「雪见温泉」，极光雪镇也迎来今年最亮的翡翠极光潮，头版照片美得像明信片！',
          actionLabel: '打开地图直达各景点',
          actionKey: 'map',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '晚报截稿倒计时！夕阳下的森林车站人来人往，刚才又抓拍到萧羽收起霜蓝羽翼路过站台的神仙镜头！',
          actionLabel: '翻阅小镇游玩指南',
          actionKey: 'guide',
        };
      }
      if (timePhase === 'dawn') {
        return EDITION.hasStudyFeatures
          ? {
              text: '清晨头版还带着印刷机余温呢！刚送走早班列车，今天小镇风平浪静、适合出门收集新图鉴和刷两道 CS 问答！',
              actionLabel: '打开技术笔记 & 问答',
              actionKey: 'study',
            }
          : {
              text: '清晨头版还带着印刷机余温呢！刚送走早班列车，今天小镇风平浪静、最适合出门收集新图鉴和逛遍各大景区啦！',
              actionLabel: '翻阅小镇游玩指南',
              actionKey: 'guide',
            };
      }
      if (timePhase === 'late_night') {
        return {
          text: '深夜暗访笔记中……这么晚还守在站台，难道你也在等传说中的午夜神秘专列？记得回头把第一手见闻授权给我发头条哦！',
        };
      }
      return null;

    case 'bear_scrub_master':
      if (weather === 'snow') {
        return {
          text: '哈哈！一年四季大熊师傅最盼的就是下雪！雪花飘在发梢瞬间化开，脖子底下泡在四十二度滚烫泉水里，这「雪见温泉」神仙都不换！',
          actionLabel: '查看温泉与小镇指南',
          actionKey: 'guide',
        };
      }
      if (weather === 'rain') {
        return {
          text: '雨点敲着竹叶沙沙响，热泉白雾漫得老高，这会儿泡汤最祛湿气！别傻站在雨里淋着，赶紧下池子暖透！',
          actionLabel: '查看温泉与小镇指南',
          actionKey: 'guide',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '傍晚跑完一圈小镇回来泡汤的人最多！师傅这双熊掌刚活动开，泡完汤顺手搓个背，晚上再去风语酒馆碰杯冰麦芽！',
          actionLabel: '打开世界地图',
          actionKey: 'map',
        };
      }
      if (timePhase === 'dawn') {
        return {
          text: '早起泡个「朝汤」最提神！晨风凉爽，池面刚换过头茬清亮活泉，泡完浑身血脉通畅，下地牢都不带喘气的！',
          actionLabel: '精神满满挑战像素地牢',
          actionKey: 'dungeon',
        };
      }
      if (season === 'autumn') {
        return {
          text: '秋风一吹肩颈最容易发紧，红枫飘进汤池里泡「枫叶汤」正好！来，躺平让大熊师傅给你把紧绷的筋结全揉散！',
        };
      }
      return null;

    case 'redfox_okami':
      if (weather === 'snow') {
        return {
          text: '初雪轻落竹梢，白雪映着四十二度碧泉，正是樱花汤屋一年中最负盛名的「雪见风吕」。泡毕再饮一杯温热蜜乳，通体舒泰。',
          actionLabel: '查看温泉与小镇指南',
          actionKey: 'guide',
        };
      }
      if (weather === 'rain') {
        return {
          text: '雨落竹篱，泉声与雨声相和，格外静心。此时池畔游人不多，最宜独享一池氤氲水汽，涤去连日奔波的倦意。',
          actionLabel: '查看温泉与小镇指南',
          actionKey: 'guide',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '薄暮时分，汤屋竹灯渐次点亮，水面映着茜色霞光，宛如一幅浮世绘。此刻放一轮樱花像素礼花，更添几分风雅。',
          actionLabel: '绽放黄昏樱花烟花',
          actionKey: 'fireworks',
        };
      }
      if (timePhase === 'late_night') {
        return {
          text: '夜阑人静，泉汽袅袅直上星穹。若尚未有睡意，不妨在观星木台略坐片刻，听夜风穿过竹林。',
          actionLabel: '绽放温泉樱花烟花',
          actionKey: 'fireworks',
        };
      }
      if (season === 'autumn') {
        return {
          text: '秋深枫红，偶有几片丹叶随风飘落池面，随波轻旋。此番「红叶汤」景致难得，请务必多留片刻。',
        };
      }
      return null;

    case 'raccoon_gacha':
      if (weather === 'rain') {
        return {
          text: '咔哒咔哒～雨天进风语酒馆躲雨的街坊挤满吧台，扭蛋机也被人气烘得热乎乎的！老顾客都说「雨落添财气」，不来试抽一颗？',
          actionLabel: '去电玩城赢蜜罐币',
          actionKey: 'arcade',
        };
      }
      if (weather === 'snow') {
        return {
          text: '外头雪花飘，屋里扭蛋摇！下雪天手气最清凉、不急躁，保底进度条看着都顺眼三分，快去风语酒馆角落试试欧气！',
          actionLabel: '去电玩城赢蜜罐币',
          actionKey: 'arcade',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '夕阳一收尾，夜市灯笼全亮起来的瞬间最有仪式感！趁晚高峰还没挤爆，先去电玩城赢两把蜜罐币备好弹药！',
          actionLabel: '打开像素电玩城',
          actionKey: 'arcade',
        };
      }
      if (timePhase === 'late_night') {
        return {
          text: '深夜玄学时间到！传说零点前后在风语酒馆转扭蛋，金蛋滚出来的叮当声格外清脆——信不信由你，反正叮当从不拦财神！',
          actionLabel: '燃放夜市欧气烟花',
          actionKey: 'fireworks',
        };
      }
      return null;

    case 'snowleopard_gamer':
      if (weather === 'snow') {
        return {
          text: '落雪天就是雪豹的天然版本加强！空气清冷不手汗，摇杆和按键回弹都跟指尖贴合得严丝合缝——来电玩城拼一局音游或赛车？',
          actionLabel: '启动像素电玩城',
          actionKey: 'arcade',
        };
      }
      if (weather === 'rain') {
        return {
          text: `窗外下雨、屋里霓虹，简直是复古赛博街机厅的顶配氛围！这种天气根本不需要出门理由，刷穿 ${ARCADE_GAME_COUNT} 款小游戏就完事了！`,
          actionLabel: '启动像素电玩城',
          actionKey: 'arcade',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '天刚擦黑，电玩城门口的青紫霓虹灯管嗡一声亮起来——我的每日速通黄金档正式开场！来热个手不？',
          actionLabel: '进入电玩城热热身',
          actionKey: 'arcade',
        };
      }
      if (timePhase === 'late_night') {
        return {
          text: '后半夜没外人围观，最适合静下心来冲高难无伤纪录！刷累了顺道去风语酒馆找 0x 唠两句代码和地牢配装～',
          actionLabel: '速通挑战像素地牢',
          actionKey: 'dungeon',
        };
      }
      return null;

    case 'lingxun':
      if (weather === 'rain') {
        return EDITION.hasStudyFeatures
          ? {
              text: '下雨前风向会微微打旋，龙族对气压变化挺敏感的。稍微感受一下雨气就准备撤去风语酒馆坐着——顺便，这种天气写代码很少被打扰',
              actionLabel: '翻阅笔记 & 刷 CS 题',
              actionKey: 'study',
            }
          : {
              text: '下雨前风向会微微打旋，龙族对气压变化挺敏感的。稍微感受一下雨气就准备撤去风语酒馆坐着——顺便翻翻委托板看看有没有好玩的单子',
              actionLabel: '打开世界地图逛逛',
              actionKey: 'map',
            };
      }
      if (weather === 'snow') {
        return {
          text: '雪天走路脚底咯吱响，整座小镇一下子安静了下来。我挺喜欢这种清冷不喧闹的氛围，走完这圈大概就去酒馆烤壁炉喝一杯',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '傍晚的橘红色云层映在蓝金鬃毛上挺少见的。白天该忙的事都收尾了，待会儿顺路逛逛夜市，看看哪家摊子今晚出新菜',
          actionLabel: '打开世界地图逛吃',
          actionKey: 'map',
        };
      }
      if (timePhase === 'dawn') {
        return {
          text: '早。难得这个点出来吹晨风，路上几乎没人，脑子反倒比熬夜时更清醒——趁手感好去地牢试两套武器连招也不错',
          actionLabel: '去地牢切磋全武器',
          actionKey: 'dungeon',
        };
      }
      if (timePhase === 'late_night') {
        return {
          text: '深夜的小镇只剩风铃和虫鸣，距离感刚刚好。不用赶委托也不必寒暄，听着耳机里的歌慢慢走回去挺自在的',
        };
      }
      if (season === 'autumn') {
        return {
          text: '秋风干爽利落，最合风系龙的胃口。踩着红枫叶逛一圈再回风语酒馆看委托板，这假期节奏我给满分',
        };
      }
      return null;

    case 'cuicuisha':
      if (weather === 'rain') {
        return {
          text: `小雨滴敲在护目镜镜片上像在弹钢琴一样～不过大尾巴要是淋湿了吹干好麻烦，咱们逛完这儿就快回${CABIN_BRAND}贴贴避雨吧！`,
          actionLabel: '看看小镇地图去约会',
          actionKey: 'map',
        };
      }
      if (weather === 'snow') {
        return {
          text: '雪花落在深蓝毛发上白白的一小片超显眼！东东你看，我的右耳小蓝铃铛都被冻得叮当声更脆了，快牵手暖一暖～',
          actionLabel: '一起放场冬雪烟花',
          actionKey: 'fireworks',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '黄昏时候的天空粉粉橘橘的，照得海盐蓝瞳孔都变温柔啦！趁晚霞还没谢幕，跟东东并肩多走一小段吧～',
          actionLabel: '一起放场黄昏烟花',
          actionKey: 'fireworks',
        };
      }
      if (timePhase === 'late_night') {
        return {
          text: '这么晚还陪我出来吹风，东东超宠的～逛完这一圈就乖乖回家窝沙发喝热牛奶，不许偷偷熬夜哦！',
        };
      }
      return null;

    case 'dongdong':
      if (weather === 'rain') {
        return {
          text: '雨点落在青石板上的节奏刚好是舒缓的 Lo-Fi 拍子！陪脆脆鲨走完这段就回小屋播黑胶唱片，要不要也顺路放场雨夜烟花？',
          actionLabel: '一起放场浪漫烟花',
          actionKey: 'fireworks',
        };
      }
      if (weather === 'snow') {
        return {
          text: `下雪天和脆脆鲨并肩踩出一排并排脚印超幸福！逛冷了就直接回${CABIN_BRAND}，客厅暖灯和热茶随时准备着！`,
          actionLabel: '看看小镇地图去逛逛',
          actionKey: 'map',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '夕阳余晖洒在蓝色十六分音符耳饰上亮晶晶的！黄昏的小镇像一张温柔的民谣专辑封面，跟脆脆鲨怎么逛都不腻～',
          actionLabel: '一起放场黄昏烟花',
          actionKey: 'fireworks',
        };
      }
      if (timePhase === 'dawn') {
        return {
          text: '早安呀！趁清晨微风跟脆脆鲨出来散散步、顺便给小屋通风换气，新的一天也要元气满满地按自己的节拍走！',
        };
      }
      return null;

    case 'xiaoyu':
      if (weather === 'snow') {
        return {
          text: '落雪天让我觉得自己仿佛还没离开极光雪镇～碎雪掠过霜蓝羽翼完全不觉得冷，反而让飞行气流变得格外轻盈呢',
          actionLabel: '打开大地图去极光雪镇',
          actionKey: 'map',
        };
      }
      if (weather === 'rain') {
        return {
          text: `雨丝打在羽尖会增加一点重量，正好趁着细雨收拢翅膀，用双脚慢慢丈量${TOWN_BRAND}的石板路与烟火气`,
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: `黄昏云海映成金红时，从高空滑翔落进${TOWN_BRAND}是最美的风景。过会儿等星辰升起，说不定还会偶遇极光余晖呢`,
          actionLabel: '打开大地图去极光雪镇',
          actionKey: 'map',
        };
      }
      if (timePhase === 'late_night') {
        return {
          text: '深夜的晚风清冽安宁，远处的灯火像散落在地面的星群。这样的夜色里，不必急着奔赴下一站',
        };
      }
      if (season === 'summer') {
        return {
          text: `夏夜的萤火虫像微缩版的绿色极光，在${TOWN_BRAND}的林间一明一灭，每次路过都忍不住停下来多看一会儿`,
        };
      }
      return null;

    case 'mingsu':
      if (weather === 'snow') {
        return {
          text: '下雪天出门全凭一股执念——走得越冷，推开夜市拉面馆帘子那瞬间扑面而来的豚骨汤香气就越像天堂！走，开嗦！',
          actionLabel: '打开地图去福瑞夜市',
          actionKey: 'map',
        };
      }
      if (weather === 'rain') {
        return {
          text: '下雨天红 M 帽檐正好挡雨丝！不过鞋底沾了水气总觉得缺点热乎劲，待会儿直接拐去拉面馆加份炙烤叉烧回回血！',
          actionLabel: '打开地图去福瑞夜市',
          actionKey: 'map',
        };
      }
      if (timePhase === 'sunset') {
        return {
          text: '夕阳一落山，夜市灯笼点起来，拉面馆头锅浓汤也刚好熬出乳白胶质——这就是一天里最让人幸福的黄金半小时！',
          actionLabel: '打开地图去福瑞夜市',
          actionKey: 'map',
        };
      }
      if (timePhase === 'dawn') {
        return {
          text: '早呀！趁着清晨清风绕小镇散步消消昨晚的夜宵面，走完一圈刚好又能无缝衔接早午拉面，完美闭环！',
        };
      }
      if (timePhase === 'late_night') {
        return {
          text: '半夜肚子咕咕叫的时候别硬扛，夜市拉面馆和风语酒馆都还亮着暖灯呢——深夜的一碗热汤面能治愈 99% 的烦恼！',
          actionLabel: '打开地图去福瑞夜市',
          actionKey: 'map',
        };
      }
      return null;
  }
}

/**
 * Builds an achievement-reactive dialogue line when the player has cleared
 * major mysteries, conquered the roguelike dungeon, landed rare/legendary fish,
 * or earned notable town milestones.
 */
function buildAchievementReactiveLine(
  id: TownNpcId,
  ctx: LivingDialogueContext
): DialogueTemplate | null {
  const ach = ctx.achievements;
  switch (id) {
    case 'fox_shopkeeper':
      if (ach.k404Cleared) {
        return {
          text: '★ 听说你把那趟让人毛骨悚然的「K404 午夜专列」给彻底破局啦！这几天连庭院夜风里听到的火车汽笛声都安稳了不少，阿东打心底佩服你！',
          actionLabel: '打开小镇全景地图',
          actionKey: 'map',
        };
      }
      if (ach.ghostShipCleared) {
        return {
          text: `★ 珊瑚环礁岛的幽灵船传说居然真让你查了个水落石出！商船寄来庭院的信件里全都在夸咱们${TOWN_BRAND}出了位了不得的探案大师呢～`,
          actionLabel: '打开小镇全景地图',
          actionKey: 'map',
        };
      }
      if (ach.lighthouseCleared) {
        return {
          text: '★ 潮汐海滨的老灯塔重燃光芒啦！来往信使都在传是你修通了灯塔钟表与棱镜谜局，庭院茶点今天任你续杯！',
        };
      }
      return null;

    case 'calico_gardener':
      if (ach.farmHarvests >= 5) {
        return {
          text: `★ 听说你在像素农场已经丰收 ${ach.farmHarvests} 次啦喵！难怪看你手指间带着阳光和泥土的气息，跟花草特别有缘分呢～`,
        };
      }
      if (ach.lighthouseCleared) {
        return {
          text: '★ 海滨灯塔重新亮起来之后，从海边吹过来的风都暖洋洋的，连庭院里的花朵都多开了两茬喵！',
        };
      }
      return null;

    case 'beaver_angler':
      if (ach.hasLegendaryFish) {
        return {
          text: `★ 哎哟喂！居然真有人在绒溪拽上了「${ach.legendaryFishName ?? '传说级鱼获'}」！！老木守了这么多年木栈道，今天总算见着青出于蓝的真钓神喽！`,
          actionLabel: '查看锦鲤垂钓指南',
          actionKey: 'guide',
        };
      }
      if (ach.hasEpicFish || ach.rareFishSpeciesCount >= 3) {
        return {
          text: `★ 听说你鱼篓里已经集齐 ${ach.rareFishSpeciesCount} 种稀有以上的靓鱼啦？那份看漂沉得住气的稳劲，老木给你竖双大拇指！`,
          actionLabel: '查看锦鲤垂钓指南',
          actionKey: 'guide',
        };
      }
      if (ach.ghostShipCleared) {
        return {
          text: '★ 珊瑚岛那艘幽灵船安息之后，顺流游进绒溪的鱼群都变踏实了！你这回可替全镇钓客办了件大好事！',
        };
      }
      return null;

    case 'otter_painter':
      if (ach.lighthouseCleared) {
        return {
          text: '★ 海滨灯塔重燃的那束金光穿过海雾太绝啦！听说全靠你解开谜团，我正打算画一整套《灯塔拂晓》明信片送你留念！',
          actionLabel: '打开世界地图',
          actionKey: 'map',
        };
      }
      if (ach.hasLegendaryFish) {
        return {
          text: `★ 你钓到的「${ach.legendaryFishName ?? '传说大鱼'}」尾鳍泛着星尘光泽，我光听老木形容就手痒得不行——快让我去星穹展馆画几张速写吧！`,
        };
      }
      if (ach.discoveredStarsCount >= 3) {
        return {
          text: `★ 听说星穹观星展馆已经点亮 ${ach.discoveredStarsCount} 座星座啦！每次画夜空水彩我都会偷偷参考你的星图配色呢～`,
        };
      }
      return null;

    case 'corgi_farmer':
      if (ach.farmHarvests >= 5) {
        return {
          text: `★ 累计丰收 ${ach.farmHarvests} 次啦汪！这把好手艺放全镇都是响当当的金牌庄稼汉，麦兜愿称你为像素农场荣誉队长！`,
          actionLabel: '燃放农场丰收烟花',
          actionKey: 'fireworks',
        };
      }
      if (ach.hasLegendaryFish) {
        return {
          text: `★ 连鱼塘老木都在农场逢人就夸你钓上了「${ach.legendaryFishName ?? '传说大鱼'}」汪！田种得好鱼也钓得神，全能冒险家非你莫属！`,
        };
      }
      return null;

    case 'collie_herder':
      if (ach.dungeonClears > 0) {
        return {
          text: `★ 像素地牢通关 ${ach.dungeonClears} 次啦！这身手和耐力比我绕风车跑十圈还夸张，下次热身赛我可要卯足劲追着你跑咯！`,
          actionLabel: '再战像素地牢',
          actionKey: 'dungeon',
        };
      }
      if (ach.farmHarvests >= 5) {
        return {
          text: '★ 农场谷仓最近堆得冒尖，全靠你勤快照料田垄！风车叶片转起来都在替咱们欢呼呢！',
        };
      }
      return null;

    case 'corgi_instructor':
      if (ach.k404Cleared) {
        return {
          text: '★ 敬礼！！全站台向你致敬！你竟然单枪匹马通关了「K404 午夜规则怪谈列车」并稳住了午夜线秩序——站台警卫勋章必须颁给你！',
          actionLabel: '发射站台胜利烟花',
          actionKey: 'fireworks',
        };
      }
      if (ach.dungeonHasBindingClear) {
        return {
          text: '★ 报告！检测到硬核强者——你居然开启自限束缚打穿了像素地牢！这份纪律与操作精度，教官直接给你满分 S+ 评级！',
          actionLabel: '再赴像素地牢试炼',
          actionKey: 'dungeon',
        };
      }
      if (ach.dungeonClears > 0) {
        return {
          text: `★ 干得漂亮！已有 ${ach.dungeonClears} 次像素地牢完整通关记录在案！走位利落、心态稳健，森林车站为你感到骄傲！`,
          actionLabel: '出发挑战像素地牢',
          actionKey: 'dungeon',
        };
      }
      return null;

    case 'bunny_newsie':
      if (ach.k404Cleared) {
        return {
          text: '★ 特大号外！！《K404 午夜专列真相大白》一刊出就卖断货啦！全镇都在打听这位冷静拆穿所有异常守则的神秘主角就是你！',
          actionLabel: '翻阅小镇游玩指南',
          actionKey: 'guide',
        };
      }
      if (ach.lighthouseCleared) {
        return {
          text: '★ 头版专栏刚发出去：《潮汐海滨古灯塔重燃之夜》！雪球在报道末尾偷偷给你留了个「小镇首席侦探」的称号哦～',
          actionLabel: '打开地图直达各景点',
          actionKey: 'map',
        };
      }
      if (ach.dungeonClears > 0) {
        return {
          text: `★ 捷报速递！像素地牢通关榜刷新至 ${ach.dungeonClears} 胜！雪球已经把你的英勇战绩排进明日《小镇晨报》头版副栏啦！`,
        };
      }
      return null;

    case 'bear_scrub_master':
      if (ach.dungeonClears > 0) {
        return {
          text: `★ 哈哈！听说你把像素地牢打通 ${ach.dungeonClears} 趟啦？难怪看你步伐沉稳、肩背全是实战练出来的硬肌肉——快躺下让大熊师傅免费加钟松松骨！`,
          actionLabel: '再战像素地牢',
          actionKey: 'dungeon',
        };
      }
      if (ach.hotSpringSoaks >= 3) {
        return {
          text: `★ 算算你都来樱花温泉泡满 ${ach.hotSpringSoaks} 回咯，绝对是懂享福的汤池常客！今天泡完汤记得多喝两口冰鲜奶！`,
          actionLabel: '查看温泉与小镇指南',
          actionKey: 'guide',
        };
      }
      return null;

    case 'redfox_okami':
      if (ach.lighthouseCleared) {
        return {
          text: '★ 近日从潮汐海滨远道而来的汤客，皆在传颂古灯塔重燃金光之佳话。原来解开那桩陈年谜案的贵客正是您，今日请务必多饮一盏清茶。',
          actionLabel: '打开小镇全景地图',
          actionKey: 'map',
        };
      }
      if (ach.hotSpringSoaks >= 3) {
        return {
          text: `★ 您已光临樱花汤屋 ${ach.hotSpringSoaks} 次，早是汤屋最挂念的知己常客。竹石池畔随时为您留着清静一隅。`,
        };
      }
      return null;

    case 'raccoon_gacha':
      if (ach.hasLegendaryFish) {
        return {
          text: `★ 等等等等！你钓上「${ach.legendaryFishName ?? '传说大鱼'}」的那股逆天欧气是不是从我扭蛋机借走的？趁热打铁快去风语酒馆转颗金蛋，保准单抽出奇迹！`,
          actionLabel: '去电玩城赢蜜罐币',
          actionKey: 'arcade',
        };
      }
      if (ach.gachaSpins >= 5) {
        return {
          text: `★ 累计开蛋 ${ach.gachaSpins} 次的尊贵 VIP 驾到！叮当早就记住你摇把手的节奏了，今天金蛋盒里藏着的好货都在冲你眨眼呢！`,
          actionLabel: '打开像素电玩城',
          actionKey: 'arcade',
        };
      }
      return null;

    case 'snowleopard_gamer':
      if (ach.dungeonHasBindingClear) {
        return {
          text: '★ 等等，挂着自限束缚都能把像素地牢通关？！零度正式宣布把「夜市操作天花板」称号分你一半，这手速不去街机厅屠榜太浪费了！',
          actionLabel: '启动像素电玩城',
          actionKey: 'arcade',
        };
      }
      if (ach.k404Cleared) {
        return {
          text: '★ 你真把 K404 午夜规则列车打穿了？那种满车厢找细节、一错就心跳飙升的节奏，比恐怖速通游戏还顶，佩服佩服！',
          actionLabel: '进入电玩城热热身',
          actionKey: 'arcade',
        };
      }
      if (ach.dungeonClears > 0) {
        return {
          text: `★ 地牢通关 ${ach.dungeonClears} 次达成！走位和闪避帧掐得这么准，来电玩城挑战弹珠台和音游 S 级肯定也是一遍过！`,
          actionLabel: '启动像素电玩城',
          actionKey: 'arcade',
        };
      }
      return null;

    case 'lingxun':
      if (ach.dungeonHasBindingClear) {
        return {
          text: '★ 听说你顶着束缚把像素地牢打穿了？够狠。我平时挑武器都讲究容错和手感，你这水准真该找天切磋下全武器连招',
          actionLabel: '去地牢切磋全武器',
          actionKey: 'dungeon',
        };
      }
      if (ach.k404Cleared) {
        return EDITION.hasStudyFeatures
          ? {
              text: '★ K404 午夜列车那套怪谈规则居然被你完整拆解了。面对互相冲突的约束还能冷静推导出唯一正解——写起复杂系统肯定也是一把好手',
              actionLabel: '翻阅笔记 & 刷 CS 题',
              actionKey: 'study',
            }
          : {
              text: '★ K404 午夜列车那套怪谈规则居然被你完整拆解了。面对互相冲突的约束还能冷静推导出唯一正解——这种判断力放到深渊地牢里也绝对是一把好手',
              actionLabel: '去地牢切磋全武器',
              actionKey: 'dungeon',
            };
      }
      if (ach.lighthouseCleared) {
        return {
          text: '★ 海滨灯塔重新亮灯那天，连风向都清透了些。能把陈年机械和线索严丝合缝拼回原貌，这推理功底挺让人服气的',
        };
      }
      if (ach.dungeonClears > 0) {
        return {
          text: `★ 地牢已经顺利通关 ${ach.dungeonClears} 回了吧？实战手感起来了，哪天在风语酒馆碰上顺便聊聊你最顺手的那把武器`,
          actionLabel: '去地牢切磋全武器',
          actionKey: 'dungeon',
        };
      }
      return null;

    case 'cuicuisha':
      if (ach.k404Cleared) {
        return {
          text: '★ 东东居然把 K404 午夜列车都平平安安闯过来啦！我之前听说那趟车怪吓人的，回来没事真是太好了——先奖励一个大大的贴贴！',
          actionLabel: '一起放场庆祝烟花',
          actionKey: 'fireworks',
        };
      }
      if (ach.hasLegendaryFish) {
        return {
          text: `★ 哇！！你钓到的「${ach.legendaryFishName ?? '传说大鱼'}」超级闪亮，摆在星穹观星展馆里像会游动的小银河一样，我都看呆啦！`,
        };
      }
      if (ach.dungeonClears > 0) {
        return {
          text: `★ 通关像素地牢 ${ach.dungeonClears} 次的超级冒险家回小镇啦！打完架累不累呀？回小屋我给你准备双倍海盐牛奶！`,
        };
      }
      return null;

    case 'dongdong':
      if (ach.k404Cleared || ach.lighthouseCleared) {
        return {
          text: `★ 无论是午夜专列还是古老灯塔，小镇的奇闻秘境全都被你温柔地解开了呢！等会儿回${CABIN_BRAND}，我放一张最欢快的黑胶为你庆功！`,
          actionLabel: '一起放场庆功烟花',
          actionKey: 'fireworks',
        };
      }
      if (ach.dungeonClears > 0) {
        return {
          text: `★ 地牢通关 ${ach.dungeonClears} 次啦！节奏感拉满，简直像把每一次闪避都踩在重拍上一样帅气，回来随时到小屋听歌歇脚！`,
          actionLabel: '一起放场浪漫烟花',
          actionKey: 'fireworks',
        };
      }
      return null;

    case 'xiaoyu':
      if (ach.snowstormCleared) {
        return {
          text: '★ 暴风雪山庄的旧案竟然真被你拨云见日了……极光雪镇的旅人们都在感念你的勇气，下次飞回雪镇我请你喝最醇的热可可',
          actionLabel: '打开大地图去极光雪镇',
          actionKey: 'map',
        };
      }
      if (ach.lighthouseCleared) {
        return {
          text: '★ 前几晚顺着海风滑翔时，远远就望见潮汐海滨的灯塔重新射出金色光柱——原来是你替夜航者点亮了归途呀，谢谢你',
          actionLabel: '打开大地图去看看',
          actionKey: 'map',
        };
      }
      if (ach.k404Cleared) {
        return {
          text: '★ 连穿行在松林夜雾里的 K404 列车都拦不住你。能看穿迷雾、守住本心的旅人，无论去到哪片天空都会被风温柔以待',
        };
      }
      return null;

    case 'mingsu':
      if (ach.dungeonClears > 0) {
        return {
          text: `★ 听说你把像素地牢打穿 ${ach.dungeonClears} 次啦！硬核冒险完最耗元气，走走走，立刻去夜市拉面馆嗦碗加蛋招牌豚骨拉面补满能量！`,
          actionLabel: '打开地图去福瑞夜市',
          actionKey: 'map',
        };
      }
      if (ach.k404Cleared) {
        return {
          text: '★ 连 K404 午夜怪谈列车都能毫发无伤走下来，心态稳得一批！这种大场面结束后必须用一碗滚烫拉面配黑糖波霸压压惊！',
          actionLabel: '打开地图去福瑞夜市',
          actionKey: 'map',
        };
      }
      if (ach.hasLegendaryFish) {
        return {
          text: `★ 刚路过鱼塘听老木喊你钓上了「${ach.legendaryFishName ?? '传说大鱼'}」？运气爆棚啊兄弟！今天沾沾你的欧气，说不定去拉面馆还能蹭到拉面新研发的隐藏浇头！`,
        };
      }
      return null;
  }
}

/**
 * Builds Round 31–43 live milestone reactive dialogue lines (Crown Giant fish,
 * Lv.5 Friend Keepsakes, Daily Fortune Micro-Blessings, 100% Outer-Town
 * exploration, and S+ / S Abyss Dungeon clear medals) for outdoor NPCs.
 */
function buildMilestoneReactiveLines(
  id: TownNpcId,
  ctx: LivingDialogueContext
): DialogueTemplate[] {
  const ach = ctx.achievements;
  const out: DialogueTemplate[] = [];
  const primaryOuterZone = ach.outerExploreCompletedLabels[0] ?? '外域城镇';

  switch (id) {
    case 'fox_shopkeeper':
      if (ach.unlockedKeepsakeCount > 0) {
        out.push({
          text: `★ 听说你已经集齐了 ${ach.unlockedKeepsakeCount} 位亲友亲手相赠的 Lv.5 金色羁绊信物！能在小镇攒下这份沉甸甸的真心，阿东打心底替你高兴～`,
          actionLabel: '查看小镇游玩指南',
          actionKey: 'guide',
        });
      }
      if (ach.activeFortuneBlessingName) {
        out.push({
          text: `★ 今日签文带来的是「${ach.activeFortuneBlessingName}」（${ach.activeFortuneBlessingShortLabel ?? '吉运加持'}）呀！趁着这股顺风好手气，今天逛小镇准保收获满满！`,
          actionLabel: '打开小镇全景地图',
          actionKey: 'map',
        });
      }
      break;

    case 'calico_gardener':
      if (ach.activeFortuneBlessingId === 'farm_star') {
        out.push({
          text: `★ 今天求到了「${ach.activeFortuneBlessingName}」喵！连花坛边飘过的风都带着星露甜味，快去像素农场收获作物拿额外收益吧喵～`,
          actionLabel: '打开地图去农场逛逛',
          actionKey: 'map',
        });
      }
      if (ach.unlockedKeepsakeCount >= 2) {
        out.push({
          text: `★ 你身上揣着 ${ach.unlockedKeepsakeCount} 枚亲友送的 Lv.5 金色信物呢喵～就像精心照料的花园终于迎来满园盛放一样暖心！`,
        });
      }
      break;

    case 'beaver_angler':
      if (ach.hasCrownGiantFish) {
        out.push({
          text: `★ 哎哟喂！！你竟然从水里拉出了 ${ach.crownGiantFishTotalCount} 条带金冠的皇冠巨物（点亮 ${ach.crownGiantFishSpeciesCount} 种鱼王金冠）！老木守了一辈子木栈道，今天服得心服口服！`,
          actionLabel: '查看锦鲤垂钓指南',
          actionKey: 'guide',
        });
      }
      if (ach.activeFortuneBlessingId === 'fishing_tide') {
        out.push({
          text: `★ 今日签文正应了「${ach.activeFortuneBlessingName}」！池水波纹透着吉兆，稀有大鱼就贴在栈道下面转悠呢，赶紧甩竿莫错良机！`,
          actionLabel: '查看锦鲤垂钓指南',
          actionKey: 'guide',
        });
      }
      break;

    case 'otter_painter':
      if (ach.hasCrownGiantFish) {
        out.push({
          text: `★ 你钓起来的皇冠巨物鱼王也太耀眼啦！那圈金色皇冠配水波高光简直绝美，我正打算拿它当压轴模特画一整幅水彩长卷！`,
        });
      }
      if (ach.outerExploreCompletedCount > 0) {
        out.push({
          text: `★ 听说你已经把「${primaryOuterZone}」等 ${ach.outerExploreCompletedCount} 处外域全部 100% 踏查完啦？回头一定给我指指哪儿的构图最出片，我想去实地写生！`,
          actionLabel: '打开世界地图',
          actionKey: 'map',
        });
      }
      break;

    case 'corgi_farmer':
      if (ach.activeFortuneBlessingId === 'farm_star') {
        out.push({
          text: `★ 汪！！今日「${ach.activeFortuneBlessingName}」生效中（${ach.activeFortuneBlessingShortLabel ?? '农场收益加成'}）！田垄里每一棵萝卜和金麦都亮晶晶的，快趁吉运收割一波汪！`,
          actionLabel: '燃放农场丰收烟花',
          actionKey: 'fireworks',
        });
      }
      break;

    case 'collie_herder':
      if (ach.hasDungeonSPlusClear || ach.hasDungeonSClear) {
        out.push({
          text: `★ 深渊地牢拿下 ${ach.dungeonBestGrade} 级勋章啦！这冲刺爆发力和体能简直破表，下次绕风车塔拉练我可要拼尽全力才追得上你！`,
          actionLabel: '再战像素地牢',
          actionKey: 'dungeon',
        });
      }
      break;

    case 'corgi_instructor':
      if (ach.hasDungeonSPlusClear) {
        out.push({
          text: `★ 最高敬礼！！深渊地牢「S+ · 传奇无双」勋章记录在案（${ach.dungeonBestGradeReason ?? '无双登顶'}）！这份战术素养与极限执行力，全站台为你起立鼓掌！`,
          actionLabel: '再赴像素地牢试炼',
          actionKey: 'dungeon',
        });
      } else if (ach.hasDungeonSClear) {
        out.push({
          text: '★ 报告！深渊地牢 S 级精锐勋章已录入荣誉档案！节奏果断、防线稳固，随时欢迎再赴秘境刷新极限纪录！',
          actionLabel: '出发挑战像素地牢',
          actionKey: 'dungeon',
        });
      }
      break;

    case 'bunny_newsie':
      if (ach.outerExploreCompletedCount > 0) {
        out.push({
          text: `★ 独家头条！！《全境巡礼达人诞生：「${primaryOuterZone}」等 ${ach.outerExploreCompletedCount} 处外域达成 100% 完整探索》已经排上明日《小镇晨报》头版大图啦！`,
          actionLabel: '打开地图直达各景点',
          actionKey: 'map',
        });
      }
      if (ach.hasDungeonSPlusClear) {
        out.push({
          text: '★ 紧急加印特刊！！深渊地牢惊现「S+ · 传奇无双」巅峰勋章！雪球把你的通关战报印成了金边典藏号外，全镇都在抢购呢！',
          actionLabel: '翻阅小镇游玩指南',
          actionKey: 'guide',
        });
      }
      break;

    case 'bear_scrub_master':
      if (ach.hasDungeonSPlusClear || ach.hasDungeonSClear) {
        out.push({
          text: `★ 哈哈！拿了深渊地牢 ${ach.dungeonBestGrade} 级勋章的狠角色来泡汤啦？连斩三层强敌肩背肯定酸胀，快下池子泡透，大熊师傅免费给你加套金牌推拿！`,
          actionLabel: '再战像素地牢',
          actionKey: 'dungeon',
        });
      }
      break;

    case 'redfox_okami':
      if (ach.unlockedKeepsakeCount > 0) {
        out.push({
          text: `★ 观阁下随身携带的 ${ach.unlockedKeepsakeCount} 枚亲友金色羁绊信物，光华温润、情谊笃厚。愿这池四十二度的樱花暖泉，亦能长伴您与挚友岁岁安康。`,
        });
      }
      break;

    case 'raccoon_gacha':
      if (ach.activeFortuneBlessingName) {
        out.push({
          text: `★ 咔哒咔哒～听说你今天启了「${ach.activeFortuneBlessingName}」的吉运签？趁欧气正旺，快进风语酒馆转颗幸运金蛋，没准直接响起金光大奖！`,
          actionLabel: '去电玩城赢蜜罐币',
          actionKey: 'arcade',
        });
      }
      break;

    case 'snowleopard_gamer':
      if (ach.hasDungeonSPlusClear) {
        out.push({
          text: '★ 等等，深渊地牢「S+ · 传奇无双」勋章？！大佬这手速和闪避帧控制力简直降维打击，快来电玩城帮我测试下哪台街机能扛住你的连击！',
          actionLabel: '启动像素电玩城',
          actionKey: 'arcade',
        });
      } else if (ach.hasDungeonSClear) {
        out.push({
          text: '★ 深渊地牢 S 级勋章到手了？这反应速度放街机厅也是稳居榜一的水准，来电玩城搓两局音游或赛车庆祝下吧！',
          actionLabel: '启动像素电玩城',
          actionKey: 'arcade',
        });
      }
      if (ach.activeFortuneBlessingId === 'arcade_luck') {
        out.push({
          text: `★ 今日签文居然开出了「${ach.activeFortuneBlessingName}」（${ach.activeFortuneBlessingShortLabel ?? '游艺奖励加成'}）！这不直接冲进像素电玩城把蜜罐币刷爆都对不起老天爷！`,
          actionLabel: '进入电玩城热热身',
          actionKey: 'arcade',
        });
      }
      break;

    case 'dongdong':
      if (ach.unlockedKeepsakeIds.includes('dongdong')) {
        out.push({
          text: `★ 看见你随身珍藏着我送的「${FRIEND_KEEPSAKES.dongdong.name}」，耳朵上的蓝色音符都忍不住跟着节拍亮起来啦！今晚回小屋，咱们一起把 B 面黑胶从头听到尾吧～`,
          actionLabel: '一起放场浪漫烟花',
          actionKey: 'fireworks',
        });
      }
      if (ach.activeFortuneBlessingName) {
        out.push({
          text: `★ 今天求到了「${ach.activeFortuneBlessingName}」（${ach.activeFortuneBlessingShortLabel ?? '今日吉运'}）的好运签呀！顺着这份明朗节拍逛小镇，我和脆脆鲨全程陪着你～`,
          actionLabel: '看看小镇地图去逛逛',
          actionKey: 'map',
        });
      }
      if (ach.outerExploreCompletedCount > 0) {
        out.push({
          text: `★ 你竟然把「${primaryOuterZone}」在内共 ${ach.outerExploreCompletedCount} 处外域都探索到 100% 啦！每一段旅途都像一首珍藏曲目，回头我要全记进小屋的旋律手账里！`,
          actionLabel: '看看小镇地图去逛逛',
          actionKey: 'map',
        });
      }
      break;

    case 'cuicuisha':
      if (ach.hasCrownGiantFish) {
        out.push({
          text: `★ 哇啊啊！！听说你钓上来了 ${ach.crownGiantFishTotalCount} 条金光闪闪的皇冠巨物鱼获！大尾巴比我的浪花尾巴还拉风，待会儿必须回星穹观星展馆贴着玻璃看个够！`,
          actionLabel: '一起放场庆祝烟花',
          actionKey: 'fireworks',
        });
      }
      if (ach.unlockedKeepsakeIds.includes('cuicuisha')) {
        out.push({
          text: `★ 嘿嘿，我的小蓝铃铛一听就认出你带着「${FRIEND_KEEPSAKES.cuicuisha.name}」啦！以后不管去哪座外域还是游艺厅，头号冒险搭档位置我都替你锁死咯～`,
          actionLabel: '看看小镇地图去约会',
          actionKey: 'map',
        });
      }
      if (ach.activeFortuneBlessingId === 'arcade_luck') {
        out.push({
          text: `★ 今天签文是「${ach.activeFortuneBlessingName}」耶！游艺厅蜜罐币额外加码，快跟我一起去街机厅把榜单全刷满吧！`,
          actionLabel: '前往像素电玩城',
          actionKey: 'arcade',
        });
      }
      break;

    case 'mingsu':
      if (ach.outerExploreCompletedCount > 0) {
        out.push({
          text: `★ 可以啊兄弟！连「${primaryOuterZone}」在内足足 ${ach.outerExploreCompletedCount} 处外域全被你 100% 踩点摸清了？走走走，巡完这么大一圈必须回夜市拉面馆嗦碗双倍叉烧豚骨面犒劳自己！`,
          actionLabel: '打开地图去福瑞夜市',
          actionKey: 'map',
        });
      }
      if (ach.unlockedKeepsakeIds.includes('mingsu')) {
        out.push({
          text: `★ 哟，那枚「${FRIEND_KEEPSAKES.mingsu.name}」还稳稳带着呢？行，凭这枚老票夹，往后夜市拉面馆和外域风口都有我替你兜底！`,
          actionLabel: '打开地图去福瑞夜市',
          actionKey: 'map',
        });
      }
      if (ach.hasDungeonSPlusClear || ach.hasDungeonSClear) {
        out.push({
          text: `★ 深渊地牢斩获 ${ach.dungeonBestGrade} 级勋章？够狠！打完这种硬仗不赶紧补一碗滚烫拉面配黑糖波霸怎么行，我先去吧台替你占座！`,
          actionLabel: '打开地图去福瑞夜市',
          actionKey: 'map',
        });
      }
      break;

    case 'xiaoyu':
      if (ach.hasDungeonSPlusClear) {
        out.push({
          text: '★ 听风声传扬，你在深渊地牢摘得了「S+ · 传奇无双」勋章……能在那样险峻的秘境里沉着走到终点，真的令人由衷钦佩',
          actionLabel: '打开大地图去极光雪镇',
          actionKey: 'map',
        });
      } else if (ach.hasDungeonSClear) {
        out.push({
          text: '★ 恭喜你赢得深渊地牢 S 级勋章！身法轻盈得如同掠过雪松林的风，有空一定要在极光雪镇与我分享那场试炼的见闻',
          actionLabel: '打开大地图去极光雪镇',
          actionKey: 'map',
        });
      }
      if (ach.outerExploreCompletedZones.includes('aurora')) {
        out.push({
          text: '★ 你已经将极光雪镇的每一处角落都 100% 踏遍了呢……谢谢你和我一样温柔地记住了雪松湖与翡翠极光的每一道光影',
          actionLabel: '打开大地图去极光雪镇',
          actionKey: 'map',
        });
      } else if (ach.outerExploreCompletedCount > 0) {
        out.push({
          text: `★ 听说你已将「${primaryOuterZone}」等 ${ach.outerExploreCompletedCount} 处外域 100% 走遍了呢。与懂风景的旅伴同行，整片云海都显得更开阔了`,
          actionLabel: '打开大地图去看看',
          actionKey: 'map',
        });
      }
      if (ach.unlockedKeepsakeIds.includes('xiaoyu')) {
        out.push({
          text: `★ 见你还妥帖收着「${FRIEND_KEEPSAKES.xiaoyu.name}」，连吹过羽翼的风都柔和了三分——有这抹归航微光在，我们总会在灯火下重逢的`,
        });
      }
      break;

    case 'lingxun':
      if (ach.hasDungeonSPlusClear) {
        out.push({
          text: `★ 刚收到风声，你在深渊地牢打出了「S+ · 传奇无双」勋章（${ach.dungeonBestGradeReason ?? '无双破局'}）？漂亮。这种走位精度和节奏感，改天真该切磋一下全武器速通`,
          actionLabel: '去地牢切磋全武器',
          actionKey: 'dungeon',
        });
      } else if (ach.hasDungeonSClear) {
        out.push({
          text: '★ 深渊地牢 S 级勋章拿到了？出招利落、容错把控得挺稳，下次在风语酒馆碰上请你喝杯风薄荷麦芽庆祝',
          actionLabel: '去地牢切磋全武器',
          actionKey: 'dungeon',
        });
      }
      if (ach.unlockedKeepsakeIds.includes('lingxun')) {
        out.push({
          text: `★ 「${FRIEND_KEEPSAKES.lingxun.name}」的清脆铃声隔老远就能辨出来。老友之间不必多客套，路上遇着棘手事招呼一声就行`,
        });
      }
      if (ach.hasCrownGiantFish) {
        out.push({
          text: `★ 连 ${ach.crownGiantFishTotalCount} 条皇冠巨物都被你钓上来了？看来你的直觉不只在地牢管用，甩竿也稳得很`,
        });
      }
      break;
  }

  return out;
}

function getNpcDialoguePool(
  id: TownNpcId,
  skyMode: 'day' | 'sunset' | 'night',
  ctx?: LivingDialogueContext
): DialogueTemplate[] {
  const basePool = getBaseNpcDialoguePool(id, skyMode);
  const sanitize = (list: DialogueTemplate[]) =>
    EDITION.hasStudyFeatures ? list : list.filter((item) => item.actionKey !== 'study');
  if (!ctx) return sanitize(basePool);

  const milestoneLines = buildMilestoneReactiveLines(id, ctx);
  const achievementLine = buildAchievementReactiveLine(id, ctx);
  const ambientLine = buildAmbientLivingLine(id, ctx);
  const prefix: DialogueTemplate[] = [...milestoneLines];
  if (achievementLine) prefix.push(achievementLine);
  if (ambientLine) prefix.push(ambientLine);
  if (prefix.length === 0) return sanitize(basePool);
  return sanitize([...prefix, ...basePool]);
}

function getBaseNpcDialoguePool(
  id: TownNpcId,
  skyMode: 'day' | 'sunset' | 'night'
): DialogueTemplate[] {
  switch (id) {
    // 1. YARD — 狐狸管家·阿东
    case 'fox_shopkeeper': {
      const skyTip: DialogueTemplate =
        skyMode === 'night'
          ? {
              text: '庭院的星夜风好温柔呀！刚瞧见东东和脆脆鲨手牵手散步回来，要不要顺手点亮几朵樱花与星环像素烟花助兴？',
              actionLabel: '燃放庭院星空烟花',
              actionKey: 'fireworks',
            }
          : {
              text: '悄悄告诉你：切到黄昏或星空夜晚点击天空，就能亲手绽放 5 种图案的像素烟花！现在也可以先放一轮庆祝礼花试试看～',
              actionLabel: '立刻放一轮像素烟花',
              actionKey: 'fireworks',
            };
      const base: DialogueTemplate[] = [
        {
          text: `欢迎回到${CABIN_BRAND}庭院！推开门就能逛客厅、二楼阁楼和星穹观星展馆，展开世界地图还能直达海滨、极光雪镇、赤枫古镇和珊瑚环礁岛呢～`,
          actionLabel: '打开小镇全景地图',
          actionKey: 'map',
        },
        skyTip,
        EDITION.hasStudyFeatures
          ? {
              text: '宅在屋里也能收获满满！翻翻小屋书架的编程技术笔记，再去实体电玩城刷几轮 CS 问答与力扣题，一边充电一边把蜜罐币装满口袋吧～',
              actionLabel: '翻阅技术笔记 & CS 问答',
              actionKey: 'study',
            }
          : {
              text: `宅在小镇也能收获满满！去福瑞夜市的实体像素电玩城畅玩 ${ARCADE_GAME_COUNT} 款复古小游戏，一边刷新高分纪录一边把蜜罐币装满口袋吧～`,
              actionLabel: '前往像素电玩城',
              actionKey: 'arcade',
            },
        {
          text: '傍晚记得去福瑞夜市的「风语酒馆」坐坐！不少街坊白天在户外闲逛，天黑就会聚到酒馆里小酌聊天，连风系龙凌巽也常在那儿看委托板呢！',
          actionLabel: '查看小镇游玩指南',
          actionKey: 'guide',
        },
      ];
      return skyMode === 'night' ? [skyTip, base[0]!, base[2]!, base[3]!] : base;
    }

    // 2. YARD — 三花猫园丁·阿橘
    case 'calico_gardener':
      return [
        {
          text: '喵呜～悄悄分享庭院小秘密：春夏秋冬四季的花草和树叶都会随季节换装哦！走近树下轻轻摇一摇还能落下浪漫花瓣雨，逛累了就坐木长椅晒晒太阳～',
          actionLabel: '查看庭院互动小贴士',
          actionKey: 'guide',
        },
        {
          text: '刚才东东和脆脆鲨还蹲在花坛边研究花苗呢，俩人真是形影不离喵！听说农场那边的红谷仓和风车塔也超热闹，打开地图一眨眼就能过去！',
          actionLabel: '打开地图去农场逛逛',
          actionKey: 'map',
        },
        {
          text:
            skyMode === 'night'
              ? '夜晚坐在庭院长椅上看花瓣映着烟花光，简直像童话绘本一样喵！要不要一起放一轮樱花像素烟花？'
              : '傍晚的暖阳洒在草帽上最舒服啦～就算白天也能放一轮彩色像素礼花，给庭院花朵加点好心情喵！',
          actionLabel: '点亮庭院樱花烟花',
          actionKey: 'fireworks',
        },
        EDITION.hasStudyFeatures
          ? {
              text: '阿东说书架里藏着好多厉害的技术笔记和问答挑战，园艺和写代码一样，都要耐心浇水才能开出漂亮的花朵喵～',
              actionLabel: '去翻翻笔记充充电',
              actionKey: 'study',
            }
          : {
              text: '阿东说小镇各个角落藏着好多有趣的小彩蛋和图鉴收集，园艺和冒险一样，都要用心观察才能发现最美的惊喜喵～',
              actionLabel: '查看小镇游玩指南',
              actionKey: 'guide',
            },
      ];

    // 3. POND — 河狸钓翁·老木
    case 'beaver_angler':
      return [
        {
          text: '咯吱咯吱～欢迎踏上我亲手修的木栈道！钓锦鲤讲究沉住气：浮标刚点水别急着提竿，等鱼线猛地一沉再收竿，稀有黄金锦鲤十拿九稳！',
          actionLabel: '查看锦鲤垂钓指南',
          actionKey: 'guide',
        },
        {
          text: '绒溪鱼塘四季水色各不相同，有时连风系龙凌巽和旅人萧羽都会来栈道边吹风看水波～钓到的稀罕鱼获既能卖蜜罐币，还能摆进星穹观星展馆的玻璃展柜呢！',
          actionLabel: '打开小镇地图看各区',
          actionKey: 'map',
        },
        {
          text:
            skyMode === 'night'
              ? '夜钓最惬意的事，就是看水面同时倒映出银河和像素烟花！老木请你放一轮湖面烟花，待会儿收竿再去风语酒馆喝杯热蜂蜜酒！'
              : '在池塘边守着浮标发发呆最解压啦～想热闹一下的话，也可以在湖面上空放几朵像素礼花庆祝丰收！',
          actionLabel: '绽放绒溪湖面烟花',
          actionKey: 'fireworks',
        },
        {
          text: '年轻时我也爱往像素地牢里钻，现在老骨头只爱甩竿听水声喽！你要是手痒想活动筋骨，随时可以去地牢里历练一番！',
          actionLabel: '出发挑战像素地牢',
          actionKey: 'dungeon',
        },
      ];

    // 4. POND — 水獭画师·团子
    case 'otter_painter':
      return [
        {
          text: '看我围裙上沾满的颜料～刚才正对着池塘调色呢！不同季节的柳树和落叶映在锦鲤尾鳍上的那抹光晕，怎么画都看不够呀！',
          actionLabel: '翻阅小镇风景指南',
          actionKey: 'guide',
        },
        {
          text:
            skyMode === 'night'
              ? '星空倒映在绒溪水面上的瞬间太梦幻啦！帮我在夜空放一轮烟花当速写模特吧，我要把光晕全都画进画册里！'
              : '如果把天色切到黄昏或夜晚，池塘会变成一整面粉紫与星蓝色的调色盘～现在放一轮像素烟花也超适合写生！',
          actionLabel: '为写生放一轮烟花',
          actionKey: 'fireworks',
        },
        {
          text: '听说打开世界地图就能一键穿梭极光雪镇、潮汐海滨、赤枫古镇和珊瑚环礁岛！刚才还遇到从雪镇飞来散步的萧羽，他的霜蓝羽翼画进水彩一定超绝！',
          actionLabel: '打开世界地图',
          actionKey: 'map',
        },
        EDITION.hasStudyFeatures
          ? {
              text: '画画和学编程一样都要勤做笔记呀～回小屋翻翻技术专栏、顺手刷几道 CS 趣味问答，灵感说来就来！',
              actionLabel: '翻阅技术笔记找灵感',
              actionKey: 'study',
            }
          : {
              text: '画画累了就喜欢去夜市电玩城换换脑子～霓虹光影和复古像素配色每次都能给我带来全新的水彩灵感！',
              actionLabel: '去像素电玩城找灵感',
              actionKey: 'arcade',
            },
      ];

    // 5. FARM — 柯基农夫·麦兜
    case 'corgi_farmer':
      return [
        {
          text: '汪！像素农场的「红谷仓」和「风车塔」随时敞开大门欢迎参观！走近大门就能进去看干草堆、农具架和咔哒转动的观景木齿轮哦！',
          actionLabel: '查看农场与谷仓指南',
          actionKey: 'guide',
        },
        {
          text: '田垄里的萝卜和小麦长势喜人！记得勤浇水、按时收获，卖掉丰收作物攒够蜜罐币，晚上就能去夜市风语酒馆请大家喝一杯、顺手转颗幸运扭蛋汪！',
          actionLabel: '打开小镇地图传送',
          actionKey: 'map',
        },
        {
          text:
            skyMode === 'night'
              ? '丰收的夜晚最适合在麦田边放一场庆祝烟花啦！金黄麦浪配上满天像素礼花，麦兜尾巴都要摇成小风扇喽！'
              : '干完农活抹把汗，给大伙儿放一轮丰收礼花提提神吧！顺便别忘了钻进红谷仓和风车塔里面探险一番汪！',
          actionLabel: '燃放农场丰收烟花',
          actionKey: 'fireworks',
        },
        EDITION.hasStudyFeatures
          ? {
              text: '种田讲究科学轮作，写代码讲究扎实基础！农闲时去刷两轮 CS 知识问答和算法题，智慧与体魄双丰收汪！',
              actionLabel: '刷题充电赚蜜罐币',
              actionKey: 'study',
            }
          : {
              text: '种田讲究科学轮作，逛街机厅讲究手感节奏！农闲时去电玩城搓两把小游戏，轻松赚满蜜罐币汪！',
              actionLabel: '去电玩城赢蜜罐币',
              actionKey: 'arcade',
            },
      ];

    // 6. FARM — 牧羊犬小工·麦穗
    case 'collie_herder':
      return [
        {
          text: '嗨！顺着我身后的小路走，就能推门进入「风车塔」和「红谷仓」啦！风车塔里还能听到木齿轮咔哒咔哒转动的声音，超治愈！',
          actionLabel: '打开小镇游玩指南',
          actionKey: 'guide',
        },
        {
          text: '每天绕着农田和风车快跑三圈，是我保持充沛精力的秘诀！如果你也热身完毕了，像素地牢里的试炼正等着身手敏捷的冒险者呢！',
          actionLabel: '出发挑战像素地牢',
          actionKey: 'dungeon',
        },
        {
          text: '背上这袋刚晒好的金黄麦穗，连微风都带着烘焙面包的香气～逛完农场想换换风景的话，打开世界地图就能直飞极光雪镇、潮汐海滨和赤枫古镇哦！',
          actionLabel: '打开世界地图出发',
          actionKey: 'map',
        },
        {
          text: `干完农活别忘了劳逸结合！夜市那边的实体像素电玩城里足足有 ${ARCADE_GAME_COUNT} 款内置小游戏，打完再去拉面馆跟拉面店长和溟溯一起嗦碗热面超满足！`,
          actionLabel: '前往像素电玩城',
          actionKey: 'arcade',
        },
      ];

    // 7. STATION — 柴犬站台警卫·旺财
    case 'corgi_instructor': {
      const skyTip: DialogueTemplate =
        skyMode === 'night'
          ? {
              text: '森林车站夜间巡逻完毕！晚上偶遇神秘的 404 午夜列车别慌张，先朝站台夜空发射一组信号烟花壮壮胆，五种像素礼花轮番绽放超提神！',
              actionLabel: '发射站台信号烟花',
              actionKey: 'fireworks',
            }
          : {
              text: '虽然天还亮着，但站台警卫特批演习礼花！点一下就能朝天空放出一组彩色像素烟花，切到夜晚看更是绝美！',
              actionLabel: '发射庆祝烟花秀',
              actionKey: 'fireworks',
            };
      const lines: DialogueTemplate[] = [
        {
          text: '立正！森林车站全线畅通！打开世界地图就能一键直达四大外域城镇（海滨、极光雪镇、赤枫古镇、珊瑚环礁岛）与小镇六大户外景区，省腿又拉风！',
          actionLabel: '打开世界地图传送',
          actionKey: 'map',
        },
        {
          text: '冒险者注意：像素地牢里不仅有热血刺激的「首领连战」，墙面带裂纹的地方还藏着「隐藏暗墙秘室」——现在近战、法术、弓箭全职业都能轰开暗墙，顺手砸碎雕像和油灯还有惊喜！',
          actionLabel: '出发挑战像素地牢',
          actionKey: 'dungeon',
        },
        EDITION.hasStudyFeatures
          ? {
              text: '身手和头脑同样重要！闲暇时刷几道「CS 知识问答」或者复习技术笔记，既长本事又赚蜜罐币，教官给你打满分！',
              actionLabel: '技术笔记 & CS 问答',
              actionKey: 'study',
            }
          : {
              text: '身手和反应力同样重要！闲暇时去夜市电玩城练练手速，或者翻翻小镇指南规划下一站行程，教官给你打满分！',
              actionLabel: '前往像素电玩城',
              actionKey: 'arcade',
            },
        skyTip,
      ];
      return skyMode === 'night' ? [skyTip, lines[0]!, lines[1]!, lines[2]!] : lines;
    }

    // 8. STATION — 垂耳兔报童·雪球
    case 'bunny_newsie':
      return [
        {
          text: `号外！号外！${TOWN_BRAND}头版头条：福瑞夜市全新「风语酒馆」盛大开业，风系龙凌巽常驻看委托板，流云狼溟溯还被拍到连续三天在拉面馆嗦面！`,
          actionLabel: '打开地图直达各景点',
          actionKey: 'map',
        },
        {
          text: `刚印好还热乎的《小镇晨报》特刊！上面汇总了 ${ARCADE_GAME_COUNT} 款内置游戏、风语酒馆委托板、二楼 404 门守夜塔防和全部隐藏彩蛋位置，快翻翻指南吧！`,
          actionLabel: '翻阅小镇游玩指南',
          actionKey: 'guide',
        },
        EDITION.hasStudyFeatures
          ? {
              text: '头班列车靠站间隙，最适合看看技术专栏、挑战几道 CS 知识问答！刚才还看见戴霜蓝羽翼的萧羽乘极光专列回来逛街呢～',
              actionLabel: '打开技术笔记 & 问答',
              actionKey: 'study',
            }
          : {
              text: '头班列车靠站间隙，最适合打开大地图挑个风景绝佳的外域去打卡！刚才还看见戴霜蓝羽翼的萧羽乘极光专列回来逛街呢～',
              actionLabel: '打开世界地图出发',
              actionKey: 'map',
            },
        {
          text:
            skyMode === 'night'
              ? '晚报速递！听说今晚森林车站上空会有绝美像素烟花秀，雪球已经把相机和笔记本都准备好啦！'
              : '快讯播报！在站台抬头放一轮像素烟花，连路过的小火车都会鸣笛回应呢，要不要立刻试试看？',
          actionLabel: '绽放站台头条烟花',
          actionKey: 'fireworks',
        },
      ];

    // 9. HOTSPRING — 壮熊搓澡师·大熊师傅
    case 'bear_scrub_master':
      return [
        {
          text:
            skyMode === 'night'
              ? '哈哈！星空下的樱花温泉最解乏啦！刚泡软身子吧？来木台边坐会儿，大熊师傅用独门搓澡巾给你松松肩颈——顺便点点夜空还能看烟花秀呢！'
              : '哈哈，小友欢迎光临樱花温泉！走累了就先下池子泡透，再让大熊师傅给你来套「招牌樱花搓澡＋熊掌肩颈推拿」，保准搓完浑身轻飘飘！',
          actionLabel: skyMode === 'night' ? '在温泉夜空放一轮烟花' : '查看温泉与小镇指南',
          actionKey: skyMode === 'night' ? 'fireworks' : 'guide',
        },
        {
          text: '听大熊师傅一句劝：竹林汤池四季都有不同风味——春赏樱、夏听蝉、秋看枫、冬观雪！直接点竹石汤池就能下水泡汤，四十二度暖泉把疲惫全泡化掉～',
          actionLabel: '打开小镇游玩指南',
          actionKey: 'guide',
        },
        {
          text: '别看师傅整天系着浴巾守在汤池边，这身结实熊掌可是天天帮冒险者搓背练出来的！下像素地牢前先泡个汤活络筋骨，走位稳如泰山！',
          actionLabel: '精神满满挑战像素地牢',
          actionKey: 'dungeon',
        },
        {
          text: '刚才好像看见溟溯摘了红 M 遮阳帽过来泡汤呢，哈哈！搓完澡吹着晚风看星星才叫享受，想逛全镇其他街区打开世界地图就能出发！',
          actionLabel: '打开世界地图',
          actionKey: 'map',
        },
      ];

    // 10. HOTSPRING — 温泉女将·红叶
    case 'redfox_okami':
      return [
        {
          text: '欢迎光临樱花汤屋～竹石汤池今日泉水清润暖融，池畔新修的竹篱灯笼与观星木台景致极佳，泡完汤别忘了喝一杯冰镇蜂蜜鲜奶哦。',
          actionLabel: '查看温泉与小镇指南',
          actionKey: 'guide',
        },
        {
          text:
            skyMode === 'night'
              ? '夜樱飘落进汤池的景致最是动人～若能在夜空中绽放几朵樱花像素烟花，映在温泉水汽里，便是今晚最难忘的一幕呢。'
              : '待到日暮微凉、竹篱暖灯亮起时，汤屋别有一番和风雅韵～此刻先放一轮樱花像素礼花，也十分赏心悦目呢。',
          actionLabel: '绽放温泉樱花烟花',
          actionKey: 'fireworks',
        },
        EDITION.hasStudyFeatures
          ? {
              text: '泡完温泉神清气爽，正适合静心阅读几篇技术笔记，再轻松答上几道 CS 知识问答，正是雅致又充实的假日节奏。',
              actionLabel: '静心阅读技术笔记',
              actionKey: 'study',
            }
          : {
              text: '泡完温泉神清气爽，正适合翻阅小镇手账指南规划下一处风景，再去夜市品茶小憩，正是雅致又充实的假日节奏。',
              actionLabel: '查看小镇游玩指南',
              actionKey: 'guide',
            },
        {
          text: `若想饱览${TOWN_BRAND}的四季风物，展开全景世界地图即可随时启程——无论是绒溪鱼塘、潮汐海滨、极光雪镇还是赤枫古镇都近在咫尺。`,
          actionLabel: '打开小镇全景地图',
          actionKey: 'map',
        },
      ];

    // 11. MARKET — 扭蛋店长·叮当
    case 'raccoon_gacha':
      return [
        {
          text: '咔哒咔哒～原夜市街口的扭蛋摊已经升级成华丽的「风语酒馆」，我的幸运扭蛋机就摆在酒馆暖呼呼的角落里！进门喝杯风薄荷酒顺手转颗金蛋吧！',
          actionLabel: '去电玩城赢蜜罐币',
          actionKey: 'arcade',
        },
        {
          text: '夜市霓虹亮起来就是我们的主场！左边是拉面店长的豚骨拉面馆（溟溯几乎天天来报到！），中间是风语酒馆和 RF 的星穹魔导屋，逛一整晚都不腻！',
          actionLabel: '打开像素电玩城',
          actionKey: 'arcade',
        },
        {
          text:
            skyMode === 'night'
              ? '福瑞夜市的夜空怎能少了烟花压轴！点我立刻在灯笼街上空放一场星光烟花秀，连风语酒馆里的金蛋都会跟着闪闪发光哦！'
              : '别看现在天色还早，扭蛋掌柜照样能给你放一轮庆典烟花拉满好运气！进风语酒馆转金蛋前放一发，手气直接飙升！',
          actionLabel: '燃放夜市欧气烟花',
          actionKey: 'fireworks',
        },
        {
          text: '想一次逛遍整个像素世界？打开全景地图就能自由穿梭四大外域主题城镇与神秘异闻副本！',
          actionLabel: '打开世界地图',
          actionKey: 'map',
        },
      ];

    // 12. MARKET — 电玩少年·零度
    case 'snowleopard_gamer':
      return [
        {
          text: `哟，节奏卡得很准嘛～福瑞夜市的实体像素电玩城今晚火力全开，${ARCADE_GAME_COUNT} 款复古小游戏（弹珠台、泡泡龙、OutRun 赛车、3D 跑酷、音游全都有）免投币畅玩，敢不敢来刷新我的纪录？`,
          actionLabel: '启动像素电玩城',
          actionKey: 'arcade',
        },
        {
          text: '打完一局高强度街机，去隔壁「风语酒馆」找凌巽唠唠委托板，或者到拉面馆蹭一碗热汤面瞬间回满状态！对了，阁楼 404 门里还有超硬核的守夜塔防彩蛋哦！',
          actionLabel: '进入电玩城热热身',
          actionKey: 'arcade',
        },
        {
          text: '操作够丝滑的话，像素地牢的「首领连战」绝对合你胃口！提前练好土狼跳、闪避节奏和隐藏暗墙，速通成绩直接起飞！',
          actionLabel: '速通挑战像素地牢',
          actionKey: 'dungeon',
        },
        skyMode === 'night'
          ? {
              text: '赛博霓虹配夜空烟花才是终极浪漫！来一轮冰蓝与霓虹色的像素烟花秀，把整条夜市街照亮吧！',
              actionLabel: '发射赛博霓虹烟花',
              actionKey: 'fireworks',
            }
          : EDITION.hasStudyFeatures
            ? {
                text: '技术宅也要多充电！电玩城里就有力扣 100、吉米多维奇和 CS 问答机台，既涨实力又拿蜜罐币，回头再来开黑！',
                actionLabel: '去刷几道 CS 问答',
                actionKey: 'study',
              }
            : {
                text: `白天也是练手速的黄金档！电玩城里足足有 ${ARCADE_GAME_COUNT} 款街机台随时待命，既练微操又赢蜜罐币，回头再来开黑！`,
                actionLabel: '启动像素电玩城',
                actionKey: 'arcade',
              },
      ];
    // 13. LIVING TRAVELER — 风系龙·凌巽 (0x)
    case 'lingxun':
      return [
        {
          text:
            skyMode === 'night'
              ? '晚上出来吹吹晚风很舒服，待会儿可能回夜市的风语酒馆点杯酒顺便刷刷委托板。你今晚打算去哪转转？'
              : '平时做委托攒点零花钱，空闲就爱来野外吹风看风景。我挂的是风系法师，其实刀剑弓枪全都顺手——去地牢试试全武器手感超带感',
          actionLabel: '去地牢切磋全武器',
          actionKey: 'dungeon',
        },
        EDITION.hasStudyFeatures
          ? {
              text: '本体是计算机系在读，平时爱听听音乐、唱唱歌、打打游戏，也喜欢自己捣鼓点有意思的小玩意。对了，有空刷两道 CS 题手感挺不错',
              actionLabel: '翻阅笔记 & 刷 CS 题',
              actionKey: 'study',
            }
          : {
              text: '平时爱听听音乐、唱唱歌、打打游戏，也喜欢自己捣鼓点有意思的小玩意。有空去电玩城切磋两把或者找家小店探探味挺不错',
              actionLabel: '前往像素电玩城',
              actionKey: 'arcade',
            },
        {
          text: '有假期我最爱到处跑着探店品尝美食～保持舒服的距离感、轻松聊点好玩的或者去风语酒馆小酌一杯就很自在啦',
        },
      ];
    // 14. LIVING PARTNER RESIDENT — 深蓝狐狸·脆脆鲨
    case 'cuicuisha':
      return [
        {
          text:
            skyMode === 'night'
              ? `东东！我刚逛完小镇吹晚风，正准备回咱们${CABIN_BRAND}呢～今晚想先在夜市挑点夜宵，还是直接回家窝沙发？`
              : `哇，居然在小镇里刚好撞见东东！平时我大多在${CABIN_BRAND}几个房间里晃悠等你，偶尔也会出来逛逛鱼塘、温泉和夜市`,
          actionLabel: '看看小镇地图去约会',
          actionKey: 'map',
        },
        {
          text: '左耳挂护目镜、右耳挂蓝白麻花绳和小蓝铃铛，还有会发光的星空蓝瞳孔——在穿衣镜里选「深蓝狐狸·脆脆鲨」就能换上我全部 7 套衣服啦！',
        },
        {
          text: '累了的话随时回我们的小屋歇一歇吧，客厅、二楼阁楼和星穹观星展馆我都帮东东打理得暖暖的～贴贴！',
          actionLabel: '一起放场浪漫烟花',
          actionKey: 'fireworks',
        },
      ];
    // 15. LIVING INSEPARABLE COMPANION — 橙色小狐狸·东东
    case 'dongdong':
      return [
        {
          text:
            skyMode === 'night'
              ? '晚上好呀！我正陪脆脆鲨在小镇里散步吹晚风呢～只要脆脆鲨在哪，我就在哪，一步都不离开！'
              : '嗨！我是这间小屋的主人东东～额头上的四分休止符和蓝色十六分音符耳饰是不是很显眼？今天也和脆脆鲨形影不离地出来逛小镇啦！',
          actionLabel: '看看小镇地图去逛逛',
          actionKey: 'map',
        },
        {
          text: '在穿衣镜里选「橙色小狐狸·东东」就可以换上我的全部 7 套服装：米杏连帽卫衣、暖橙格纹、音符牛仔背带、星月乐谱斗篷、赛博音律战衣和温泉泳装！',
        },
        {
          text: `等会儿逛累了，我就和脆脆鲨一起回${CABIN_BRAND}听歌泡茶～要不要顺便放一场烟花庆祝一下？`,
          actionLabel: '一起放场浪漫烟花',
          actionKey: 'fireworks',
        },
      ];
    // 16. LIVING FROST-WING TRAVELER — 霜翼旅者·萧羽
    case 'xiaoyu':
      return [
        {
          text:
            skyMode === 'night'
              ? `晚上的${TOWN_BRAND}灯火暖洋洋的，真治愈～再过一会儿我可能会飞回极光雪镇看今晚的翡翠极光，有空一起来雪镇散步呀`
              : `嗨！我是来这边四处逛逛的旅客萧羽～平时不是在极光雪镇吹雪风，就是在${TOWN_BRAND}看水波、逛集市，两边风景我都超喜欢`,
          actionLabel: '打开大地图去极光雪镇',
          actionKey: 'map',
        },
        {
          text: '旅途中遇到有趣的地方就会多停几天～对了，在穿衣镜里选「霜翼幻兽·萧羽」就能换上我全部 7 套霜蓝羽翼装束一起冒险哦！',
        },
        {
          text: '有时候走累了，我会去森林车站吹吹风，或者去樱花温泉、风语酒馆歇歇翅膀，咱们下一站说不定还会偶遇呢',
        },
      ];
    // 17. LIVING RAMEN-LOVING WOLF — 流云狼·溟溯
    case 'mingsu':
      return [
        {
          text:
            skyMode === 'night'
              ? '晚上逛小镇吹风最舒服了～我刚溜达完准备再去福瑞夜市拉面馆嗦一碗加叉烧溏心蛋的豚骨面，你要不要一起去？'
              : `嗨！我是溟溯～平时超爱在${TOWN_BRAND}四处闲逛，逛饿了就直奔拉面馆喝热汤嗦面，说不定待会儿就能在吧台撞见我！`,
          actionLabel: '打开地图去福瑞夜市',
          actionKey: 'map',
        },
        {
          text: '红 M 遮阳帽可是我的日常标志，只有泡樱花温泉换泳装时才会摘掉，露出额头的金白流云弯月纹——穿衣镜里 7 套衣服全都能换着玩哦！',
        },
        {
          text: '拉面馆的豚骨浓汤配黑糖波霸奶茶真的吃不腻！店长拉面和主厨阿焰的手艺我必须给满分！',
        },
      ];
  }
}

/**
 * Returns the next charming contextual dialogue line for an NPC, cycling smoothly
 * through achievement-reactive chatter, weather/season/time-of-day observations,
 * and lore & gameplay tips. Grants a once-per-calendar-day `+10 蜜罐币` greeting gift
 * tracked via `localStorage` key `dongdong_npc_gift_v1`.
 */
export function getNpcDialogue(
  npc: TownNpcRuntime,
  skyMode: 'day' | 'sunset' | 'night'
): TownNpcDialogue {
  const liveCtx = getLivingDialogueContext(skyMode);
  const pool = getNpcDialoguePool(npc.id, skyMode, liveCtx);
  const idx = dialogueCursor[npc.id] % pool.length;
  dialogueCursor[npc.id] = (idx + 1) % pool.length;
  const chosen = pool[idx]!;

  const dailyGift = tryClaimDailyNpcGift();
  const dailyGiftCoins = dailyGift?.coins;
  const giftSuffix = dailyGiftCoins
    ? npc.id === 'bear_scrub_master' || npc.id === 'redfox_okami'
      ? `（温泉元气问候奖励：+${dailyGiftCoins} 蜜罐币已送达！）`
      : `（每日初次问候奖励：+${dailyGiftCoins} 蜜罐币已送达！）`
    : '';

  return {
    speaker: `${npc.name} · ${npc.title}`,
    emoji: npc.emoji,
    text: `${chosen.text}${giftSuffix}`,
    actionLabel: chosen.actionLabel,
    actionKey: chosen.actionKey,
    ...(dailyGift !== undefined
      ? { dailyGiftCoins: dailyGift.coins, dailyGiftPrevDate: dailyGift.prevDate }
      : {}),
  };
}
