/**
 * 《百年蜜酵失窃案 · 风车蜜坊谷》 (`honey_mill`)
 * Sunlit, Heartwarming Ace-Attorney-Style Cozy Deduction Mystery (ZERO Jumpscare!)
 *
 * Explores the legendary origin of Furry Town's currency 「蜜罐币」 across 5 exploreable
 * sunlit Windmill Honey Valley rooms, 6 clues, 4 charming testimonies, 2 bespoke
 * interactive minigames (`honey_recipe_brew` & `honey_court_objection`), and 2 cozy
 * comedic detour endings (`honey_wrong_baker` & `honey_sour_batch`).
 */

import type { CharacterSpecies } from './character';
import type {
  StoryActorPose,
  StoryActorSpecies,
  StoryEmoteId,
} from './storyTheaterTypes';

export type HoneyMillRoomId =
  | 'windmill_plaza'
  | 'brew_house'
  | 'oak_cellar'
  | 'ledger_loft'
  | 'creek_pavilion';

export type HoneyMillStageCue =
  | 'none'
  | 'sunbeam'
  | 'windmill_breeze'
  | 'aroma_swirl'
  | 'objection_flash'
  | 'harvest_toast';

export type HoneyMillSfxCue = 'click' | 'paper' | 'chime' | 'door' | 'sparkle' | 'toast';

export type HoneyMillMinigameId = 'honey_recipe_brew' | 'honey_court_objection';

export type HoneyMillDetourId = 'honey_wrong_baker' | 'honey_sour_batch';

export interface HoneyMillCastDef {
  id: string;
  name: string;
  roleTitle: string;
  species: StoryActorSpecies;
  /** Authentic Furry Town sprite species for `drawWorldCharacter` */
  spriteSpecies: CharacterSpecies;
  furColor: string;
  skinColor: string;
  outfitColor: string;
  pantsColor: string;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hiddenInitially?: boolean;
}

export interface HoneyMillBeatAction {
  actorId: string; // 'player' or a cast id
  moveToX?: number;
  facing?: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hop?: boolean;
  show?: boolean;
  hide?: boolean;
}

export interface HoneyMillStoryBeat {
  speakerId: string; // 'player' | cast id | 'narrator'
  speakerName: string;
  text: string; // Crisp 18–52 Chinese chars for clean bubbles & VN deck
  actions?: HoneyMillBeatAction[];
  stageCue?: HoneyMillStageCue;
  sfxCue?: HoneyMillSfxCue;
}

export interface HoneyMillHotspotDef {
  id: string;
  kind: 'clue' | 'suspect' | 'minigame';
  x: number; // Center X in 640x360 logical coords
  y: number; // Center Y
  w: number;
  h: number;
  label: string;
  shortHint: string;
  /** Highlighted vividly in 蜜香寻迹 mode */
  aromaGlow?: boolean;
  clueId?: string;
  testimonyId?: string;
  minigameId?: HoneyMillMinigameId;
  beats: HoneyMillStoryBeat[];
}

export interface HoneyMillDoorExit {
  side: 'left' | 'right';
  targetRoom: HoneyMillRoomId;
  label: string;
}

export interface HoneyMillRoomDef {
  id: HoneyMillRoomId;
  zoneTag: string;
  name: string;
  fullTitle: string;
  subtitle: string;
  aromaNote: string;
  defaultSpawnX: number;
  cast: HoneyMillCastDef[];
  hotspots: HoneyMillHotspotDef[];
  exits: HoneyMillDoorExit[];
}

export interface HoneyMillClueRecord {
  id: string;
  index: number; // 1..6
  roomId: HoneyMillRoomId;
  roomLabel: string;
  title: string;
  summary: string;
  deductionNote: string;
  courtTag: string;
}

export interface HoneyMillTestimonyRecord {
  id: string;
  actorId: string;
  name: string;
  role: string;
  roomLabel: string;
  species: StoryActorSpecies;
  bio: string;
  testimony: string;
}

export interface HoneyMillActMeta {
  act: 1 | 2 | 3 | 4;
  badge: string;
  shortTitle: string;
  targetRoom: HoneyMillRoomId;
  cue: string;
}

export interface HoneyMillDetourMeta {
  id: HoneyMillDetourId;
  code: string;
  title: string;
  subtitle: string;
  epitaph: string;
  hint: string;
  retryLabel: string;
}

export interface HoneyMillCourtRound {
  round: 1 | 2 | 3;
  witnessId: string;
  witnessName: string;
  witnessRole: string;
  statementTitle: string;
  statement: string;
  contradictionHint: string;
  correctClueId: string;
  /** Presenting a wrong clue in this round can trigger this comedic detour */
  detourOnWrongId: HoneyMillDetourId;
  objectionLine: string;
  rebuttalLine: string;
  confessionLine: string;
}

export interface HoneyMillSave {
  cleared: boolean;
  rewardClaimed: boolean;
  discoveredClues: string[];
  collectedTestimonies: string[];
  completedMinigames: string[];
  discoveredDetours: HoneyMillDetourId[];
  clearCount: number;
}

// ============================================================================
// Persistent Save Storage (localStorage: dongdong_honey_mill_v1)
// ============================================================================

export const STORAGE_KEY = 'dongdong_honey_mill_v1';

export const DEFAULT_HONEY_MILL_SAVE: HoneyMillSave = {
  cleared: false,
  rewardClaimed: false,
  discoveredClues: [],
  collectedTestimonies: [],
  completedMinigames: [],
  discoveredDetours: [],
  clearCount: 0,
};

export const HONEY_MILL_ROOM_ORDER: readonly HoneyMillRoomId[] = [
  'windmill_plaza',
  'brew_house',
  'oak_cellar',
  'ledger_loft',
  'creek_pavilion',
] as const;

export const HONEY_MILL_LOBBY_META = {
  title: '百年蜜酵失窃案 · 风车蜜坊谷',
  subtitle: '阳光治愈向逆转推理剧场 · 揭秘福瑞小镇「蜜罐币」百年源起',
  premise:
    '黄金丰收节前夕，维系福瑞小镇「蜜罐币」铸币礼的百年黄金花蜜酵母液，竟然在阳光明媚的风车蜜坊谷离奇失踪！没有鬼怪惊吓，只有转动的风车、香甜的蜂蜜与四位各怀小秘密的可爱伙伴。开启「蜜香寻迹」，还原三花蜜酵配比，在风车法庭喊出那句响亮的「异议！」吧！',
  tags: ['零惊吓治愈推理', '蜜香寻迹视图', '配比酿造 + 风车法庭', '首通 +160 蜜罐币'],
  firstClearReward: 160,
};

export const HONEY_MILL_CLUES: readonly HoneyMillClueRecord[] = [
  {
    id: 'clue_pollen_trail',
    index: 1,
    roomId: 'windmill_plaza',
    roomLabel: '风车花田广场',
    title: '金粉木屐印与槐花落瓣',
    summary: '广场青石板上留有一串泛着槐花甜香的金色黏脚印，纹路是轻巧的木屐横纹，一路穿过工坊后廊拐向溪畔！',
    deductionNote: '烘焙师林越穿的是沾满白面粉的圆头布靴，并非木屐——真正抱走陶瓮的另有其人，而且方向直指溪水！',
    courtTag: '木屐金粉脚印',
  },
  {
    id: 'clue_copper_thermometer',
    index: 2,
    roomId: 'brew_house',
    roomLabel: '铜锅熬蜜工坊',
    title: '42°C 铜锅温标与焦急字条',
    summary: '铜锅锁扣完好无撬痕，侧壁温度计却飙到了 42°C！锅盖内侧贴着大熊师傅手写便签：「暗火回升，母液过热会变酸！」',
    deductionNote: '百年母液并非被人贪嘴偷喝，而是凌晨炉温失控暴涨，若不紧急降温就会彻底酸化报废！',
    courtTag: '42°C 炉温字条',
  },
  {
    id: 'clue_cellar_cold_jar',
    index: 3,
    roomId: 'oak_cellar',
    roomLabel: '橡木蜜窖',
    title: '石槽圆湿印与小橘猫金匙',
    summary: '蜜窖最阴凉的泉水石槽留着大口陶罐的圆形湿印，槽边遗落了阿橘的黄金品鉴匙，还勾着几根蓝白围裙绒毛。',
    deductionNote: '阿橘凌晨曾偷偷尝过母液，发现发烫泛酸后立刻摇人抢救——那抹蓝白围裙绒毛正属于拉面掌柜！',
    courtTag: '品鉴金匙与蓝白绒毛',
  },
  {
    id: 'clue_century_ledger',
    index: 4,
    roomId: 'ledger_loft',
    roomLabel: '阁楼账本室',
    title: '《蜜罐币百年源起手账》',
    summary: '账本首卷写明：福瑞小镇「蜜罐币」以三花黄金蜜酵（槐花 4 · 樱花 3 · 橘子 3，恒温 36°C）作信用担保，超 40°C 须两小时内浸入活溪保活！',
    deductionNote: '既解释了百年蜜酵为何是蜜罐币的灵魂，也给出了复原试样的黄金配比：槐花 4 份、樱花 3 份、橘子 3 份、36°C！',
    courtTag: '4:3:3 · 36°C 秘方手账',
  },
  {
    id: 'clue_creek_cooling_pot',
    index: 5,
    roomId: 'creek_pavilion',
    roomLabel: '溪畔品蜜亭',
    title: '活溪沁冷陶瓮与柑橘封蜡',
    summary: '清凉溪水竹篮里稳稳浸着一只柑橘蜡密封陶瓮，贴条写着「活水急救降温中·切勿提前开盖」，瓮口飘出醇厚百年花蜜香！',
    deductionNote: '拉面掌柜用自家拉面馆的冰泉柑橘蜡瓮紧急封存百年母液，浸在活溪里救回了全镇丰收节！',
    courtTag: '柑橘蜡活溪降温瓮',
  },
  {
    id: 'clue_golden_seal',
    index: 6,
    roomId: 'brew_house',
    roomLabel: '铜锅熬蜜工坊',
    title: '36°C 复原金蜜香谱试样',
    summary: '严格按 4:3:3 三花配比与 36°C 恒温调校出的黄金蜜酵试样，折光清亮如液态阳光，与溪畔陶瓮的百年母香完美同频！',
    deductionNote: '不仅能证明百年母液安然无恙，还能直接作为丰收节庆典的新一代引酵，让蜜罐币的甘甜延续下一个百年！',
    courtTag: '同源复原金蜜试样',
  },
];

export const HONEY_MILL_TESTIMONIES: readonly HoneyMillTestimonyRecord[] = [
  {
    id: 'testimony_daxiong',
    actorId: 'daxiong',
    name: '大熊师傅',
    role: '老熊蜜坊主',
    roomLabel: '风车花田广场',
    species: 'golden_lion',
    bio: '风车蜜坊第三代老熊传人，嗓门洪亮心肠软，一生守着象征福瑞小镇信用的百年蜜酵母液。',
    testimony: '「天刚蒙蒙亮我上山采晨露，回来一看主铜锅竟然空了！丰收节午时就要用母液启封新一批蜜罐币呀！」',
  },
  {
    id: 'testimony_lin_yue',
    actorId: 'lin_yue',
    name: '林越',
    role: '柴犬烘焙师',
    roomLabel: '铜锅熬蜜工坊',
    species: 'shiba_hero',
    bio: '热情爽朗的柴犬烘焙大师，正为丰收节赶制三层风车蜜糖蛋糕，围裙上总沾着雪白面粉。',
    testimony: '「冤枉啊！我凌晨只是进工坊借半勺槐花蜜，顺便爬上阁楼翻了会儿旧账本，绝对没碰过主铜锅的百年母液！」',
  },
  {
    id: 'testimony_aju',
    actorId: 'aju',
    name: '阿橘',
    role: '小橘猫品鉴师',
    roomLabel: '橡木蜜窖',
    species: 'fold_cat',
    bio: '嗅觉冠绝小镇的小橘猫品鉴师，随身别着一枚黄金品鉴匙，能一口尝出十里内每一朵花的香气。',
    testimony: '「喵呜……我只是闻到一股奇怪的焦糖过热味才溜进蜜窖查看，绝对不是我把母液喝光啦！」',
  },
  {
    id: 'testimony_ramian',
    actorId: 'ramian',
    name: '拉面',
    role: '蓝熊猫拉面掌柜',
    roomLabel: '溪畔品蜜亭',
    species: 'elder_shiba',
    bio: '福瑞小镇人气爆棚的蓝熊猫拉面掌柜，今晨特意拎着秘制柑橘汤瓮来风车谷采购秋收头茬花蜜。',
    testimony: '「哎呀呀，别忙着审问大家嘛——溪水这么冰凉，我只是借风车溪冰镇一罐秘制柑橘拉面高汤而已，嘿嘿！」',
  },
];

export const HONEY_MILL_DETOURS: Readonly<Record<HoneyMillDetourId, HoneyMillDetourMeta>> = {
  honey_wrong_baker: {
    id: 'honey_wrong_baker',
    code: '乌龙结局 · H-01',
    title: '错把面粉当花粉',
    subtitle: '风车广场变身毛茸茸雪人派对！',
    epitaph:
      '你信心满满地指着林越鞋边的白色粉末大喊「抓到啦」！委屈的柴犬烘焙师一抖围裙，呼啦啦漫天高筋面粉随风车劲风席卷广场——侦探、老熊和拉面瞬间全变成了雪白毛绒雪人，阿橘还打了个超响的喷嚏！',
    hint: '小贴士：仔细比对证物细节——广场上的脚印是「木屐纹」，而且铜锅温度计正指着 42°C 呢！',
    retryLabel: '拍拍面粉 · 重新指证',
  },
  honey_sour_batch: {
    id: 'honey_sour_batch',
    code: '乌龙结局 · H-02',
    title: '提前开盖变果醋',
    subtitle: '整座风车谷飘起了糖醋排骨香！',
    epitaph:
      '还没调准 36°C 黄金温区（或没找对降温真相）就急着掀盖，锅里滚烫的花蜜「噗呲——」冒起一串欢快金泡，瞬间发酵成了一大缸酸甜爽口的百花果醋！拉面掌柜眼睛一亮：「这醋配豚骨拉面好像也不错？」',
    hint: '小贴士：记得翻看阁楼《百年手账》——黄金配比是「槐花 4 · 樱花 3 · 橘子 3」，温度稳稳控制在 36°C 左右！',
    retryLabel: '重新稳住火候 · 再试一次',
  },
};

export const HONEY_MILL_ACTS: Readonly<Record<1 | 2 | 3 | 4, HoneyMillActMeta>> = {
  1: {
    act: 1,
    badge: '第 1/4 幕 · 蜜香寻迹初探',
    shortTitle: '蜜香寻迹初探',
    targetRoom: 'windmill_plaza',
    cue: '开启「蜜香寻迹」查验广场金粉木屐印，并探访铜锅熬蜜工坊与橡木蜜窖！',
  },
  2: {
    act: 2,
    badge: '第 2/4 幕 · 阁楼手账与活溪陶瓮',
    shortTitle: '手账与活溪陶瓮',
    targetRoom: 'ledger_loft',
    cue: '前往「阁楼账本室」查明蜜罐币百年秘方，再去「溪畔品蜜亭」寻找降温陶瓮！',
  },
  3: {
    act: 3,
    badge: '第 3/4 幕 · 百年蜜酵配比还原',
    shortTitle: '配比还原台',
    targetRoom: 'brew_house',
    cue: '返回「铜锅熬蜜工坊」操作「百年蜜酵配比还原台」，按 4:3:3 与 36°C 复原金蜜香谱！',
  },
  4: {
    act: 4,
    badge: '第 4/4 幕 · 风车法庭异议指证',
    shortTitle: '风车法庭指证',
    targetRoom: 'windmill_plaza',
    cue: '全员齐聚「风车花田广场」！开启「风车法庭·异议指证」三回合还原暖心真相！',
  },
};

export const HONEY_MILL_COURT_ROUNDS: readonly HoneyMillCourtRound[] = [
  {
    round: 1,
    witnessId: 'lin_yue',
    witnessName: '林越',
    witnessRole: '柴犬烘焙师',
    statementTitle: '第一轮证言 · 关于广场脚印与铜锅失窃',
    statement:
      '「大熊师傅别急！广场上那串闪闪发光的甜脚印，该不会是我沾了蜜糖面粉不小心踩出来的吧？要是害母液不见了我愿赔十个风车蛋糕！」',
    contradictionHint: '林越太老实差点自己背锅啦！快拿出能证明广场脚印不是他的烘焙靴、且指向溪畔的证物！',
    correctClueId: 'clue_pollen_trail',
    detourOnWrongId: 'honey_wrong_baker',
    objectionLine: '异议！林越别急着背黑锅——广场上的金色脚印根本不是你的圆头烘焙靴！',
    rebuttalLine: '请看这枚「金粉木屐印」！纹路是清晰的木屐横纹，沾的是槐花蜜露而非面粉，一路拐向溪畔凉亭！',
    confessionLine: '汪？！真的不是我踩的！对了，我凌晨爬去阁楼翻手账，就是帮阿橘查「母液过热怎么办」来着！',
  },
  {
    round: 2,
    witnessId: 'aju',
    witnessName: '阿橘',
    witnessRole: '小橘猫品鉴师',
    statementTitle: '第二轮证言 · 关于凌晨为何潜入工坊与蜜窖',
    statement:
      '「喵呜……好吧我坦白，我确实偷偷进过工坊和蜜窖，但我真没偷喝母液！只是觉得铜锅盖子有点烫手而已，没什么大事吧？」',
    contradictionHint: '真的只是「有点烫手」吗？拿出证明炉温飙升、母液濒临变酸危机的铁证！',
    correctClueId: 'clue_copper_thermometer',
    detourOnWrongId: 'honey_wrong_baker',
    objectionLine: '异议！阿橘，你不是因为贪吃才进工坊——你是第一个发现百年母液险些报废的功臣！',
    rebuttalLine: '铜锅侧壁的「42°C 温标与焦急字条」写得明明白白：暗火回升超 40°C，母液两小时内就会酸化！',
    confessionLine: '喵哈哈被看穿啦！我尝出蜜香发紧，急得满窖找冰槽，刚好撞见来买头茬蜜的拉面掌柜！',
  },
  {
    round: 3,
    witnessId: 'ramian',
    witnessName: '拉面',
    witnessRole: '蓝熊猫拉面掌柜',
    statementTitle: '第三轮证言 · 关于溪畔竹篮里的「秘制高汤瓮」',
    statement:
      '「咳咳！既然都查到这儿了，我承认大清早抱着大陶罐溜出蜜窖的就是我！不过溪水里那罐真的是我带来的柑橘豚骨高汤，绝对不能随便掀盖哦！」',
    contradictionHint: '拉面掌柜嘴硬心软，想悄悄把功劳藏起来！出示在溪畔发现的陶瓮铁证，揭晓暖心真相！',
    correctClueId: 'clue_creek_cooling_pot',
    detourOnWrongId: 'honey_sour_batch',
    objectionLine: '异议！拉面掌柜，哪有豚骨高汤会散发出百年三花黄金蜜酵的醇香呀！',
    rebuttalLine: '竹篮里的「柑橘蜡活溪降温瓮」写着「活水急救降温中」——你把百年母液封进自家冰泉陶瓮救活了它！',
    confessionLine: '嘿嘿，瞒不过大侦探！按手账说的两小时内必须活水降温，我急着抱去溪边才忘留字条，顺便还留了柑橘蜡防串味呢！',
  },
];

export const HONEY_MILL_ENDING_META = {
  title: '百年蜜酵归位 · 黄金丰收节开锣！',
  badge: '暖心真结局 · 蜜罐币的由来',
  subtitle: '不是失窃，而是一场清晨四方接力的温暖守护！',
  epilogue: [
    '午时钟声敲响，风车巨翼迎着暖阳欢快旋转，拉面掌柜从清凉溪水里抱出完好如初的百年黄金花蜜酵母液。',
    '大熊师傅热泪盈眶地将复原的 36°C 三花新蜜与百年母液缓缓合酿——璀璨的琥珀蜜光瞬间照亮整座风车蜜坊谷！',
    '原来，福瑞小镇「蜜罐币」之所以百年来始终熠熠生辉，从来不只是因为金澄澄的花蜜，更是因为每一只毛茸茸伙伴在危机来临时不言放弃的默契与守望。',
  ],
};

// ============================================================================
// Validation Sets & Strict Prototype-Safe Save Persistence
// ============================================================================

const VALID_CLUE_IDS: ReadonlySet<string> = new Set(HONEY_MILL_CLUES.map((c) => c.id));
const VALID_TESTIMONY_IDS: ReadonlySet<string> = new Set(HONEY_MILL_TESTIMONIES.map((t) => t.id));
const VALID_MINIGAME_IDS: ReadonlySet<string> = new Set<HoneyMillMinigameId>([
  'honey_recipe_brew',
  'honey_court_objection',
]);
const VALID_DETOUR_IDS: ReadonlySet<string> = new Set<HoneyMillDetourId>([
  'honey_wrong_baker',
  'honey_sour_batch',
]);

function isUnsafeKey(key: string): boolean {
  return key === '__proto__' || key === 'constructor' || key === 'prototype';
}

function sanitizeStringSet<T extends string>(raw: unknown, allowed: ReadonlySet<string>): T[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<T>();
  for (const item of raw) {
    if (typeof item === 'string' && !isUnsafeKey(item) && allowed.has(item)) {
      seen.add(item as T);
    }
  }
  return Array.from(seen);
}

function sanitizeClearCount(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
}

function cloneDefaultSave(): HoneyMillSave {
  return {
    cleared: false,
    rewardClaimed: false,
    discoveredClues: [],
    collectedTestimonies: [],
    completedMinigames: [],
    discoveredDetours: [],
    clearCount: 0,
  };
}

export function loadHoneyMillSave(): HoneyMillSave {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return cloneDefaultSave();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultSave();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return cloneDefaultSave();
    }
    const proto = Object.getPrototypeOf(parsed);
    if (proto !== Object.prototype && proto !== null) {
      return cloneDefaultSave();
    }
    const rec = parsed as Record<string, unknown>;
    const own = (k: string): unknown =>
      Object.prototype.hasOwnProperty.call(rec, k) ? rec[k] : undefined;
    return {
      cleared: own('cleared') === true,
      rewardClaimed: own('rewardClaimed') === true,
      discoveredClues: sanitizeStringSet<string>(own('discoveredClues'), VALID_CLUE_IDS),
      collectedTestimonies: sanitizeStringSet<string>(
        own('collectedTestimonies'),
        VALID_TESTIMONY_IDS
      ),
      completedMinigames: sanitizeStringSet<string>(own('completedMinigames'), VALID_MINIGAME_IDS),
      discoveredDetours: sanitizeStringSet<HoneyMillDetourId>(
        own('discoveredDetours'),
        VALID_DETOUR_IDS
      ),
      clearCount: sanitizeClearCount(own('clearCount')),
    };
  } catch {
    return cloneDefaultSave();
  }
}

export function trySaveHoneyMillSave(next: HoneyMillSave): {
  save: HoneyMillSave;
  persisted: boolean;
} {
  const sanitized: HoneyMillSave = {
    cleared: next.cleared === true,
    rewardClaimed: next.rewardClaimed === true,
    discoveredClues: sanitizeStringSet<string>(next.discoveredClues, VALID_CLUE_IDS),
    collectedTestimonies: sanitizeStringSet<string>(
      next.collectedTestimonies,
      VALID_TESTIMONY_IDS
    ),
    completedMinigames: sanitizeStringSet<string>(next.completedMinigames, VALID_MINIGAME_IDS),
    discoveredDetours: sanitizeStringSet<HoneyMillDetourId>(
      next.discoveredDetours,
      VALID_DETOUR_IDS
    ),
    clearCount: sanitizeClearCount(next.clearCount),
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { save: sanitized, persisted: false };
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    try {
      window.dispatchEvent(new Event('dongdong:honey-mill-changed'));
    } catch {
      // Ignore post-write event dispatch errors
    }
    return { save: sanitized, persisted: true };
  } catch {
    return { save: sanitized, persisted: false };
  }
}

export function saveHoneyMillSave(next: HoneyMillSave): HoneyMillSave {
  return trySaveHoneyMillSave(next).save;
}

export function isHoneyMillCleared(): boolean {
  return loadHoneyMillSave().cleared;
}

export function recordHoneyMillClue(clueId: string): HoneyMillSave {
  const cur = loadHoneyMillSave();
  if (typeof clueId !== 'string' || !VALID_CLUE_IDS.has(clueId)) return cur;
  if (cur.discoveredClues.includes(clueId)) return cur;
  return saveHoneyMillSave({
    ...cur,
    discoveredClues: [...cur.discoveredClues, clueId],
  });
}

export function recordHoneyMillTestimony(testimonyId: string): HoneyMillSave {
  const cur = loadHoneyMillSave();
  if (typeof testimonyId !== 'string' || !VALID_TESTIMONY_IDS.has(testimonyId)) return cur;
  if (cur.collectedTestimonies.includes(testimonyId)) return cur;
  return saveHoneyMillSave({
    ...cur,
    collectedTestimonies: [...cur.collectedTestimonies, testimonyId],
  });
}

export function recordHoneyMillMinigame(gameId: HoneyMillMinigameId): HoneyMillSave {
  const cur = loadHoneyMillSave();
  if (!VALID_MINIGAME_IDS.has(gameId)) return cur;
  if (cur.completedMinigames.includes(gameId)) return cur;
  return saveHoneyMillSave({
    ...cur,
    completedMinigames: [...cur.completedMinigames, gameId],
  });
}

export function recordHoneyMillDetour(detourId: HoneyMillDetourId): HoneyMillSave {
  const cur = loadHoneyMillSave();
  if (!VALID_DETOUR_IDS.has(detourId)) return cur;
  if (cur.discoveredDetours.includes(detourId)) return cur;
  return saveHoneyMillSave({
    ...cur,
    discoveredDetours: [...cur.discoveredDetours, detourId],
  });
}

/**
 * STRICT persist-before-reward clear recorder.
 * Callers MUST ONLY grant Town Honey Coins when `persisted && isFirstClear`!
 */
export function recordHoneyMillClear(): {
  save: HoneyMillSave;
  persisted: boolean;
  isFirstClear: boolean;
} {
  const cur = loadHoneyMillSave();
  const wouldBeFirstClear = !cur.rewardClaimed;
  const { save: saved, persisted } = trySaveHoneyMillSave({
    ...cur,
    cleared: true,
    rewardClaimed: true,
    discoveredClues: Array.from(
      new Set([...cur.discoveredClues, ...HONEY_MILL_CLUES.map((c) => c.id)])
    ),
    completedMinigames: Array.from(
      new Set<string>([...cur.completedMinigames, 'honey_recipe_brew', 'honey_court_objection'])
    ),
    clearCount: cur.clearCount + 1,
  });
  return {
    save: persisted ? saved : cur,
    persisted,
    isFirstClear: persisted && wouldBeFirstClear,
  };
}

// ============================================================================
// Story Beats (45+ Warm, Witty & Crisp Narrative Beats, 18–52 Chars Each)
// ============================================================================

export const HONEY_INTRO_BEATS: readonly HoneyMillStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '暖阳洒满风车蜜坊谷，巨型木风车迎着花海轻旋——明天就是福瑞小镇一年一度的黄金丰收节！',
    actions: [
      { actorId: 'daxiong', show: true, moveToX: 406, facing: 'left', emote: 'sweat' },
      { actorId: 'player', moveToX: 196, facing: 'right' },
    ],
    stageCue: 'windmill_breeze',
    sfxCue: 'chime',
  },
  {
    speakerId: 'daxiong',
    speakerName: '大熊师傅',
    text: '哎呀大侦探你可算来了！大事不妙——熬蜜工坊里供着百年的「黄金花蜜酵母液」，今早竟然不翼而飞啦！',
    actions: [{ actorId: 'daxiong', hop: true, emote: 'shock' }],
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '大熊师傅先别急！那坛百年蜜酵不是福瑞小镇铸造纪念「蜜罐币」的灵魂母液吗？',
    actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
  },
  {
    speakerId: 'daxiong',
    speakerName: '大熊师傅',
    text: '正是呀！午时庆典就要启封新一批蜜罐币，可铜锅里空荡荡的，只剩满地奇怪的金色小脚印！',
    actions: [{ actorId: 'daxiong', emote: 'sweat' }],
    stageCue: 'sunbeam',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '风车谷里都是熟面孔，肯定藏着什么暖心隐情！我切换「蜜香寻迹」顺着花蜜气味，一步步查明真相！',
    actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
    stageCue: 'aroma_swirl',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'daxiong',
    speakerName: '大熊师傅',
    text: '拜托你啦！先查查广场石板上的金色脚印，再去工坊、橡木蜜窖、阁楼账本室和溪畔亭问问大伙儿吧！',
    actions: [{ actorId: 'daxiong', pose: 'wave', emote: 'sparkle' }],
  },
];

export const BREW_LEADIN_BEATS: readonly HoneyMillStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '阁楼《百年手账》的秘方我已经记牢了——现在就在这台「百年蜜酵配比还原台」试酿一份同源金蜜！',
    actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
    stageCue: 'aroma_swirl',
    sfxCue: 'chime',
  },
  {
    speakerId: 'lin_yue',
    speakerName: '林越',
    text: '哇！只要按 4 份槐花蜜、3 份樱花蜜、3 份橘子蜜，再稳稳控在 36°C，就能还原百年前的阳光蜜香！',
    actions: [{ actorId: 'lin_yue', facing: 'left', emote: 'sparkle', hop: true }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '注意可别把炉温烧太高，不然开盖变成酸果醋就闹笑话啦——开始调配黄金花蜜吧！',
    actions: [{ actorId: 'player', emote: 'sparkle' }],
    sfxCue: 'click',
  },
];

export const BREW_SUCCESS_BEATS: readonly HoneyMillStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '叮——！！铜锅掀开一角，如液态阳光般的金澄花蜜泛起细密珍珠光泽，甘甜香气瞬间飘满风车谷！',
    actions: [
      { actorId: 'player', hop: true, emote: 'sparkle' },
      { actorId: 'lin_yue', hop: true, emote: 'sparkle' },
    ],
    stageCue: 'sunbeam',
    sfxCue: 'toast',
  },
  {
    speakerId: 'lin_yue',
    speakerName: '林越',
    text: '太厉害了！！这股槐花带樱香、尾调清橘的滋味，跟我昨天闻到的百年母液一模一样！',
    actions: [{ actorId: 'lin_yue', pose: 'wave', emote: 'sparkle' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '所有证物与同源试样都齐了！我们回「风车花田广场」敲响风车木槌，召开暖心「风车法庭」揭晓真相！',
    actions: [{ actorId: 'player', emote: 'idea', hop: true }],
    sfxCue: 'sparkle',
  },
];

export const COURT_LEADIN_BEATS: readonly HoneyMillStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '阳光微风拂过风车广场，大熊师傅、林越、阿橘与拉面掌柜围坐花坛旁——风车谷史上最温馨的法庭开庭！',
    actions: [
      { actorId: 'daxiong', show: true, moveToX: 432, facing: 'left', emote: 'idea' },
      { actorId: 'player', moveToX: 210, facing: 'right', emote: 'sparkle' },
    ],
    stageCue: 'objection_flash',
    sfxCue: 'chime',
  },
  {
    speakerId: 'daxiong',
    speakerName: '大熊师傅',
    text: '大侦探，大伙儿都凑齐啦！你说百年蜜酵压根不是被偷走的，快把你的精彩推理讲给咱们听听！',
    actions: [{ actorId: 'daxiong', hop: true, emote: 'sparkle' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '好！接下来三位伙伴各自藏着善意的小误会——听清证言、出示关键证物，喊出那句响亮的「异议！」吧！',
    actions: [{ actorId: 'player', hop: true, emote: 'idea' }],
    sfxCue: 'click',
  },
];

export const HONEY_FINALE_BEATS: readonly HoneyMillStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '三声清脆的「异议成立！」响彻山谷，误会云开雾散！拉面掌柜笑眯眯地从溪畔抱回冰凉完好的柑橘蜡陶瓮。',
    actions: [
      { actorId: 'daxiong', show: true, moveToX: 430, facing: 'left', emote: 'sparkle', hop: true },
      { actorId: 'player', moveToX: 218, facing: 'right', emote: 'sparkle', hop: true },
    ],
    stageCue: 'harvest_toast',
    sfxCue: 'toast',
  },
  {
    speakerId: 'daxiong',
    speakerName: '大熊师傅',
    text: '哈哈哈哈！原来不是失窃，是阿橘先闻出过热、林越急查古方、拉面抱去活溪降温——大伙儿联手救了百年母液！',
    actions: [{ actorId: 'daxiong', hop: true, emote: 'sparkle' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '再加上刚刚按 4:3:3 和 36°C 复原的新蜜引酵，今年丰收节的纪念「蜜罐币」一定会格外香甜闪亮！',
    actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
    stageCue: 'sunbeam',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'daxiong',
    speakerName: '大熊师傅',
    text: '百年前先辈们用最守信的黄金花蜜铸下第一枚蜜罐币，今天你们用真心守住了它——全谷举杯，黄金丰收节开锣！',
    actions: [{ actorId: 'daxiong', pose: 'wave', emote: 'music', hop: true }],
    stageCue: 'harvest_toast',
    sfxCue: 'toast',
  },
];

// ============================================================================
// 5 Sunlit Windmill Honey Valley Rooms
// ============================================================================

export const HONEY_MILL_ROOMS: Readonly<Record<HoneyMillRoomId, HoneyMillRoomDef>> = {
  windmill_plaza: {
    id: 'windmill_plaza',
    zoneTag: '南坡 · 风车广场',
    name: '风车广场',
    fullTitle: '风车花田广场',
    subtitle: '旋转木风车与阳光槐花海，丰收节的欢笑起点',
    aromaNote: '青石板上有淡金色木屐黏印，甜香一路绕往东侧工坊与溪畔！',
    defaultSpawnX: 196,
    cast: [
      {
        id: 'daxiong',
        name: '大熊师傅',
        roleTitle: '老熊蜜坊主',
        species: 'golden_lion',
        spriteSpecies: 'bear',
        furColor: '#92542b',
        skinColor: '#f5d6b0',
        outfitColor: '#b45309',
        pantsColor: '#451a03',
        x: 418,
        y: 282,
        facing: 'left',
        emote: 'sweat',
      },
    ],
    hotspots: [
      {
        id: 'hs_pollen_trail',
        kind: 'clue',
        x: 282,
        y: 256,
        w: 110,
        h: 48,
        label: '金色木屐脚印',
        shortHint: '青石板上沾着槐花瓣与金色黏印',
        aromaGlow: true,
        clueId: 'clue_pollen_trail',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '蹲下来细看——青石板上果然有一串金澄澄的蜜糖脚印，旁边还粘着两片新鲜白槐花瓣！',
            actions: [{ actorId: 'player', emote: 'idea', hop: true }],
            stageCue: 'aroma_swirl',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '咦？鞋底印着两道清晰的「木屐横齿」，跟烘焙师林越的圆头布靴完全不一样，方向还一路拐去了溪畔！',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'daxiong',
            speakerName: '大熊师傅',
            text: '木屐横纹？镇上爱穿轻便木屐还常往溪边溜达的……快去前面工坊和蜜窖再找找线索吧！',
            actions: [{ actorId: 'daxiong', facing: 'left', emote: 'idea' }],
          },
        ],
      },
      {
        id: 'hs_talk_daxiong',
        kind: 'suspect',
        x: 418,
        y: 244,
        w: 58,
        h: 78,
        label: '询问·大熊师傅',
        shortHint: '老熊蜜坊主正焦急地搓着熊掌',
        testimonyId: 'testimony_daxiong',
        beats: [
          {
            speakerId: 'daxiong',
            speakerName: '大熊师傅',
            text: '天刚蒙蒙亮我上山采晨露，回来一看主铜锅竟然空了！可屋门锁得好好的，连窗户都没坏！',
            actions: [{ actorId: 'daxiong', facing: 'left', emote: 'sweat', hop: true }],
          },
          {
            speakerId: 'daxiong',
            speakerName: '大熊师傅',
            text: '那坛百年母液是祖辈留下来的「蜜罐币」信物呀……不过我总觉得，咱们镇上绝没有坏心肠的小偷！',
            actions: [{ actorId: 'daxiong', emote: 'idea' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '放心吧大熊师傅！我已经记下证言，这就去右侧「铜锅熬蜜工坊」勘查现场！',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
          },
        ],
      },
      {
        id: 'hs_court_gavel',
        kind: 'minigame',
        x: 132,
        y: 236,
        w: 84,
        h: 64,
        label: '风车法庭·异议指证',
        shortHint: '集齐线索与复原蜜酵后开启暖心三回合指证！',
        aromaGlow: true,
        minigameId: 'honey_court_objection',
        beats: [],
      },
    ],
    exits: [{ side: 'right', targetRoom: 'brew_house', label: '熬蜜工坊' }],
  },

  brew_house: {
    id: 'brew_house',
    zoneTag: '中庭 · 铜锅工坊',
    name: '熬蜜工坊',
    fullTitle: '铜锅熬蜜工坊',
    subtitle: '暖金铜锅与三花蜜罐阵，空气里满是烤面包与花蜜香',
    aromaNote: '主铜锅侧壁仍泛着暖热焦香，一串小爪印通向东侧橡木蜜窖！',
    defaultSpawnX: 124,
    cast: [
      {
        id: 'lin_yue',
        name: '林越',
        roleTitle: '柴犬烘焙师',
        species: 'shiba_hero',
        spriteSpecies: 'shiba',
        furColor: '#d98a3c',
        skinColor: '#fff3d6',
        outfitColor: '#f8fafc',
        pantsColor: '#78350f',
        x: 470,
        y: 282,
        facing: 'left',
        emote: 'sweat',
      },
    ],
    hotspots: [
      {
        id: 'hs_copper_thermometer',
        kind: 'clue',
        x: 234,
        y: 222,
        w: 112,
        h: 82,
        label: '主铜锅与温度计',
        shortHint: '铜锅锁扣完好，侧壁温标却泛红',
        aromaGlow: true,
        clueId: 'clue_copper_thermometer',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '主铜锅外沿干干净净、毫无撬动痕迹——可侧面的黄铜温度计竟然死死指在「42°C」红区！',
            actions: [{ actorId: 'player', emote: 'shock', hop: true }],
            stageCue: 'aroma_swirl',
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '咦？锅盖内侧还贴着一张大熊师傅的便签：「糟了！铜炉暗火回升，母液过热会变酸！」',
            actions: [{ actorId: 'player', emote: 'idea' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'lin_yue',
            speakerName: '林越',
            text: '哇！怪不得凌晨我进来借槐花蜜时，整间工坊热得像刚出炉的奶油面包房！',
            actions: [{ actorId: 'lin_yue', facing: 'left', emote: 'shock', hop: true }],
          },
        ],
      },
      {
        id: 'hs_recipe_brew_station',
        kind: 'minigame',
        x: 364,
        y: 228,
        w: 96,
        h: 74,
        label: '百年蜜酵配比还原台',
        shortHint: '调校三花配比与恒温刻度，复原百年金蜜香谱！',
        aromaGlow: true,
        minigameId: 'honey_recipe_brew',
        beats: [],
      },
      {
        id: 'hs_talk_lin_yue',
        kind: 'suspect',
        x: 470,
        y: 244,
        w: 58,
        h: 78,
        label: '询问·林越',
        shortHint: '围裙沾满雪白面粉的柴犬烘焙师',
        testimonyId: 'testimony_lin_yue',
        beats: [
          {
            speakerId: 'lin_yue',
            speakerName: '林越',
            text: '冤枉呀大侦探！我只是凌晨进来借半勺槐花蜜做丰收节大蛋糕，鞋子沾的都是雪白高筋面粉！',
            actions: [{ actorId: 'lin_yue', facing: 'left', emote: 'sweat', hop: true }],
          },
          {
            speakerId: 'lin_yue',
            speakerName: '林越',
            text: '不过我刚才听阿橘喊了一嗓子「太烫啦」，就顺手跑上「阁楼账本室」翻了翻百年古方……',
            actions: [{ actorId: 'lin_yue', emote: 'idea' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来阁楼账本室里藏着古方秘密！先去东侧「橡木蜜窖」找阿橘聊聊，再上阁楼一探究竟！',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'windmill_plaza', label: '风车广场' },
      { side: 'right', targetRoom: 'oak_cellar', label: '橡木蜜窖' },
    ],
  },

  oak_cellar: {
    id: 'oak_cellar',
    zoneTag: '阴凉层 · 橡木蜜窖',
    name: '橡木蜜窖',
    fullTitle: '橡木蜜窖',
    subtitle: '琥珀橡木桶与山泉冷石槽，提灯洒下温润金晕',
    aromaNote: '冷泉石槽边残留一缕蓝白绒毛与清甜柑橘花蜜香！',
    defaultSpawnX: 120,
    cast: [
      {
        id: 'aju',
        name: '阿橘',
        roleTitle: '小橘猫品鉴师',
        species: 'fold_cat',
        spriteSpecies: 'cat',
        furColor: '#f59e0b',
        skinColor: '#fff7ed',
        outfitColor: '#0f766e',
        pantsColor: '#134e4a',
        x: 452,
        y: 282,
        facing: 'left',
        emote: 'sweat',
      },
    ],
    hotspots: [
      {
        id: 'hs_cellar_cold_jar',
        kind: 'clue',
        x: 274,
        y: 234,
        w: 112,
        h: 68,
        label: '泉水石槽与金匙',
        shortHint: '湿润石槽边闪着一抹金色与蓝白绒毛',
        aromaGlow: true,
        clueId: 'clue_cellar_cold_jar',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '这口泉水冷槽里留着一只大口陶罐的圆形湿印，槽边还掉着阿橘专属的「黄金品鉴匙」！',
            actions: [{ actorId: 'player', emote: 'idea', hop: true }],
            stageCue: 'aroma_swirl',
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '等一下——石槽木栓上还勾着几根「蓝白围裙绒毛」，闻起来竟带着一股清爽的柑橘拉面香气！',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'aju',
            speakerName: '阿橘',
            text: '喵呜……被、被你发现了！可那个人说暂时替我保密，别把大熊师傅吓坏来着！',
            actions: [{ actorId: 'aju', facing: 'left', emote: 'shock', hop: true }],
          },
        ],
      },
      {
        id: 'hs_talk_aju',
        kind: 'suspect',
        x: 452,
        y: 244,
        w: 58,
        h: 78,
        label: '询问·阿橘',
        shortHint: '耳朵微抖的小橘猫金牌品鉴师',
        testimonyId: 'testimony_aju',
        beats: [
          {
            speakerId: 'aju',
            speakerName: '阿橘',
            text: '喵！我发誓我绝没有偷喝百年母液！只是凌晨闻到焦糖味太浓，才偷偷用金匙抿了半滴确认……',
            actions: [{ actorId: 'aju', facing: 'left', emote: 'sweat', hop: true }],
          },
          {
            speakerId: 'aju',
            speakerName: '阿橘',
            text: '蜜窖的石槽不够凉，后来有位热心的蓝白毛绒大厨路过，二话不说拎出自家大陶罐帮了大忙！',
            actions: [{ actorId: 'aju', emote: 'idea' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '越来越有眉目啦！先去东侧「阁楼账本室」查清百年秘方，再直奔「溪畔品蜜亭」！',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'brew_house', label: '熬蜜工坊' },
      { side: 'right', targetRoom: 'ledger_loft', label: '阁楼账本室' },
    ],
  },

  ledger_loft: {
    id: 'ledger_loft',
    zoneTag: '二楼 · 阳光阁楼',
    name: '阁楼账本室',
    fullTitle: '阁楼账本室',
    subtitle: '斜洒阳光的木梁阁楼，珍藏着百年蜜罐币铸币账册',
    aromaNote: '书案羊皮账本上还粘着林越刚才匆忙翻页留下的点点白面粉！',
    defaultSpawnX: 140,
    cast: [],
    hotspots: [
      {
        id: 'hs_century_ledger',
        kind: 'clue',
        x: 326,
        y: 224,
        w: 132,
        h: 74,
        label: '《百年蜜罐币手账》',
        shortHint: '摊开在书案上的泛黄羊皮古方与金蜜币模',
        aromaGlow: true,
        clueId: 'clue_century_ledger',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '案头摊着《福瑞小镇蜜罐币源起手账》！原来百年前先辈们是用最纯净的三花蜜酵作担保铸下「蜜罐币」！',
            actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
            stageCue: 'sunbeam',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '快记下这一行黄金秘方——「槐花蜜 4 份 · 樱花蜜 3 份 · 橘子蜜 3 份，恒温 36°C 静酿成金」！',
            actions: [{ actorId: 'player', emote: 'idea', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '页脚还有红笔紧急注记：「若母液超 40°C，须两小时内封蜡浸入冰凉活溪保活，切忌提前开盖！」',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
            stageCue: 'aroma_swirl',
            sfxCue: 'sparkle',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'oak_cellar', label: '橡木蜜窖' },
      { side: 'right', targetRoom: 'creek_pavilion', label: '溪畔品蜜亭' },
    ],
  },

  creek_pavilion: {
    id: 'creek_pavilion',
    zoneTag: '溪谷 · 水畔凉亭',
    name: '溪畔品蜜亭',
    fullTitle: '溪畔品蜜亭',
    subtitle: '清澈流溪与水车花影，蓝熊猫掌柜正悠闲扇风',
    aromaNote: '溪水竹篮里升腾着绝无仅有的百年三花金蜜复合清香！',
    defaultSpawnX: 122,
    cast: [
      {
        id: 'ramian',
        name: '拉面',
        roleTitle: '蓝熊猫拉面掌柜',
        species: 'elder_shiba',
        spriteSpecies: 'ramian',
        furColor: '#38bdf8',
        skinColor: '#f0f9ff',
        outfitColor: '#991b1b',
        pantsColor: '#1e293b',
        x: 454,
        y: 282,
        facing: 'left',
        emote: 'music',
      },
    ],
    hotspots: [
      {
        id: 'hs_creek_cooling_pot',
        kind: 'clue',
        x: 278,
        y: 248,
        w: 112,
        h: 64,
        label: '活溪竹篮与密封陶瓮',
        shortHint: '清凉溪水里浸着一只柑橘封蜡的大陶瓮',
        aromaGlow: true,
        clueId: 'clue_creek_cooling_pot',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '找到了！！浅溪竹篮里浸着一只用柑橘蜡严密封口的大陶瓮，瓮身还贴着「活水急救降温中·切勿提前开盖」！',
            actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
            stageCue: 'aroma_swirl',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'ramian',
            speakerName: '拉面',
            text: '哎呀呀大侦探鼻子真灵！嘘——再冰镇一会儿温度就稳回 36°C 啦，这可是我用拉面馆最冷的山泉蜡瓮护着的！',
            actions: [{ actorId: 'ramian', facing: 'left', emote: 'sweat', hop: true }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '难怪木屐脚印和柑橘香气全指向这里！等我回工坊调出同源复原蜜酵，就在风车广场把真相风风光光说清楚！',
            actions: [{ actorId: 'player', emote: 'idea' }],
            sfxCue: 'paper',
          },
        ],
      },
      {
        id: 'hs_talk_ramian',
        kind: 'suspect',
        x: 454,
        y: 244,
        w: 58,
        h: 78,
        label: '询问·拉面掌柜',
        shortHint: '脚踩木屐的蓝熊猫拉面掌柜正乐呵呵吹风',
        testimonyId: 'testimony_ramian',
        beats: [
          {
            speakerId: 'ramian',
            speakerName: '拉面',
            text: '嘿嘿，欢迎光临溪畔避暑茶座！我今早特意穿着轻便木屐来买秋收头茬槐花蜜，准备做限定「蜜糖叉烧拉面」呢！',
            actions: [{ actorId: 'ramian', facing: 'left', emote: 'music', hop: true }],
          },
          {
            speakerId: 'ramian',
            speakerName: '拉面',
            text: '至于溪里那只陶瓮嘛……反正午时之前肯定完好无损还给大熊师傅，到时候请你吃双倍溏心蛋拉面！',
            actions: [{ actorId: 'ramian', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '拉面掌柜藏不住笑啦！回「铜锅熬蜜工坊」完成「百年蜜酵配比还原台」，真相就彻底齐活！',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
          },
        ],
      },
    ],
    exits: [{ side: 'left', targetRoom: 'ledger_loft', label: '阁楼账本室' }],
  },
};

export const HONEY_MILL_COURT_REQUIRED_CLUES = [
  'clue_pollen_trail',
  'clue_copper_thermometer',
  'clue_creek_cooling_pot',
] as const;

export function hasAllHoneyMillCourtClues(clues: readonly string[]): boolean {
  return HONEY_MILL_COURT_REQUIRED_CLUES.every((id) => clues.includes(id));
}

export function computeHoneyMillAct(
  clues: readonly string[],
  completedMinigames: readonly string[]
): 1 | 2 | 3 | 4 {
  const brewDone =
    completedMinigames.includes('honey_recipe_brew') || clues.includes('clue_golden_seal');
  if (brewDone && hasAllHoneyMillCourtClues(clues)) return 4;
  if (brewDone) {
    if (!clues.includes('clue_pollen_trail')) return 1;
    if (!clues.includes('clue_copper_thermometer')) return 3;
    return 2;
  }
  const hasLedger = clues.includes('clue_century_ledger');
  const hasCreek = clues.includes('clue_creek_cooling_pot');
  if (hasLedger && hasCreek) return 3;
  const hasEarly =
    clues.includes('clue_pollen_trail') ||
    clues.includes('clue_copper_thermometer') ||
    clues.includes('clue_cellar_cold_jar');
  if (hasEarly) return 2;
  return 1;
}

export function resolveHoneyMillTargetRoom(
  clues: readonly string[],
  completedMinigames: readonly string[]
): HoneyMillRoomId {
  const brewDone =
    completedMinigames.includes('honey_recipe_brew') || clues.includes('clue_golden_seal');
  if (brewDone && hasAllHoneyMillCourtClues(clues)) return 'windmill_plaza';
  if (brewDone) {
    if (!clues.includes('clue_pollen_trail')) return 'windmill_plaza';
    if (!clues.includes('clue_copper_thermometer')) return 'brew_house';
    if (!clues.includes('clue_creek_cooling_pot')) return 'creek_pavilion';
  }
  const act = computeHoneyMillAct(clues, completedMinigames);
  if (act === 2 && clues.includes('clue_century_ledger') && !clues.includes('clue_creek_cooling_pot')) {
    return 'creek_pavilion';
  }
  return HONEY_MILL_ACTS[act].targetRoom;
}
