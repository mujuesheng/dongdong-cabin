/**
 * 《星潮幽灵船 · 珍珠罗盘航海录》
 * Pure Story-Driven Furry Nautical Mystery Exploration Script & Save Persistence
 *
 * Design principles:
 * - Zero SAN meter, zero HP/combat, zero death screens, zero punishing choices.
 * - Atmospheric, heartwarming moonlit galleon exploration across 5 interconnected decks.
 * - Strictly spoiler-free lobby premise & crewmate bios; all 6 nautical clues build
 *   toward the touching Sunrise Star-Tide Departure Finale.
 */

import type { StoryActorPose, StoryEmoteId } from './storyTheaterTypes';

export type GhostShipDeckId =
  | 'quarterdeck'
  | 'captain_cabin'
  | 'chart_room'
  | 'cargo_hold'
  | 'compass_vault';

export type GhostShipActorSpecies =
  | 'orca_captain'
  | 'red_fox_mate'
  | 'snowy_owl_navigator'
  | 'brown_bear_bosun'
  | 'silver_seal_spirit';

export type GhostShipStageCue =
  | 'none'
  | 'starlight_sail'
  | 'lantern_sway'
  | 'astrolabe_spin'
  | 'barnacle_chime'
  | 'compass_reunite'
  | 'dawn_departure';

export type GhostShipSfxCue = 'click' | 'paper' | 'chime' | 'door' | 'sparkle' | 'dawn';

export type GhostShipClueTag = 'helm' | 'logbook' | 'bottle' | 'astrolabe' | 'bell' | 'pearl_core';

export interface GhostShipCastDef {
  id: string;
  name: string;
  roleTitle: string;
  species: GhostShipActorSpecies;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  outfitColor?: string;
  hiddenInitially?: boolean;
}

export interface GhostShipBeatAction {
  actorId: string; // 'player' or a cast id
  moveToX?: number;
  facing?: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hop?: boolean;
  show?: boolean;
  hide?: boolean;
}

export interface GhostShipStoryBeat {
  speakerId: string; // 'player' | cast id | 'narrator'
  speakerName: string; // For 'player', UI substitutes character nickname
  text: string; // Concise 16..54 Chinese chars for crisp floating speech bubbles
  actions?: GhostShipBeatAction[];
  stageCue?: GhostShipStageCue;
  sfxCue?: GhostShipSfxCue;
}

export interface GhostShipHotspotDef {
  id: string;
  kind: 'clue' | 'crew';
  x: number; // Center X in 640x360 logical coords
  y: number; // Center Y
  w: number;
  h: number;
  emoji: string;
  label: string;
  shortHint: string;
  /** Core nautical clue ID (1..6) unlocked upon inspection */
  clueId?: string;
  /** Crewmate log entry ID unlocked when talking to cast member */
  testimonyId?: string;
  beats: GhostShipStoryBeat[];
}

export interface GhostShipHatchExit {
  side: 'left' | 'right';
  targetDeck: GhostShipDeckId;
  label: string;
  requiresVaultUnlock?: boolean;
}

export interface GhostShipDeckDef {
  id: GhostShipDeckId;
  deckTag: string;
  name: string;
  fullTitle: string;
  subtitle: string;
  ambientHint: string;
  isDark: boolean;
  lockedUntilFiveClues?: boolean;
  defaultSpawnX: number;
  cast: GhostShipCastDef[];
  hotspots: GhostShipHotspotDef[];
  exits: GhostShipHatchExit[];
}

export interface GhostShipClueRecord {
  id: string;
  index: number; // 1..6
  deckId: GhostShipDeckId;
  deckLabel: string;
  emoji: string;
  title: string;
  tag: GhostShipClueTag;
  tagLabel: string;
  inscription: string;
  summary: string;
  voyageNote: string;
}

export interface GhostShipCrewRecord {
  id: string;
  actorId: string;
  name: string;
  role: string;
  deckLabel: string;
  species: GhostShipActorSpecies;
  bio: string; // Strictly spoiler-free!
  testimony: string; // Unlocked when speaking to them on their deck
}

export interface GhostShipSave {
  cleared: boolean;
  rewardClaimed: boolean;
  discoveredClues: string[];
  collectedTestimonies: string[];
  clearCount: number;
}

// ============================================================================
// Save Persistence (localStorage: dongdong_ghost_ship_v1)
// ============================================================================

const GHOST_SHIP_SAVE_KEY = 'dongdong_ghost_ship_v1';

export const DEFAULT_GHOST_SHIP_SAVE: GhostShipSave = {
  cleared: false,
  rewardClaimed: false,
  discoveredClues: [],
  collectedTestimonies: [],
  clearCount: 0,
};

export function loadGhostShipSave(): GhostShipSave {
  try {
    const raw = localStorage.getItem(GHOST_SHIP_SAVE_KEY);
    if (!raw) {
      return { ...DEFAULT_GHOST_SHIP_SAVE, discoveredClues: [], collectedTestimonies: [] };
    }
    const parsed = JSON.parse(raw) as Partial<GhostShipSave> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_GHOST_SHIP_SAVE, discoveredClues: [], collectedTestimonies: [] };
    }
    return {
      cleared: Boolean(parsed.cleared),
      rewardClaimed: Boolean(parsed.rewardClaimed),
      discoveredClues: Array.isArray(parsed.discoveredClues)
        ? parsed.discoveredClues.filter((v): v is string => typeof v === 'string')
        : [],
      collectedTestimonies: Array.isArray(parsed.collectedTestimonies)
        ? parsed.collectedTestimonies.filter((v): v is string => typeof v === 'string')
        : [],
      clearCount: typeof parsed.clearCount === 'number' ? Math.max(0, parsed.clearCount) : 0,
    };
  } catch {
    return { ...DEFAULT_GHOST_SHIP_SAVE, discoveredClues: [], collectedTestimonies: [] };
  }
}

export function saveGhostShipSave(next: GhostShipSave): GhostShipSave {
  try {
    localStorage.setItem(GHOST_SHIP_SAVE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event('dongdong:ghost-ship-changed'));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function isGhostShipCleared(): boolean {
  return loadGhostShipSave().cleared;
}

export function recordGhostShipClue(clueId: string): GhostShipSave {
  const cur = loadGhostShipSave();
  if (cur.discoveredClues.includes(clueId)) return cur;
  return saveGhostShipSave({
    ...cur,
    discoveredClues: [...cur.discoveredClues, clueId],
  });
}

export function recordGhostShipTestimony(testimonyId: string): GhostShipSave {
  const cur = loadGhostShipSave();
  if (cur.collectedTestimonies.includes(testimonyId)) return cur;
  return saveGhostShipSave({
    ...cur,
    collectedTestimonies: [...cur.collectedTestimonies, testimonyId],
  });
}

export function recordGhostShipClear(): {
  save: GhostShipSave;
  isFirstClear: boolean;
} {
  const cur = loadGhostShipSave();
  const isFirstClear = !cur.rewardClaimed;
  const next = saveGhostShipSave({
    ...cur,
    cleared: true,
    rewardClaimed: true,
    discoveredClues: GHOST_SHIP_CLUES.map((c) => c.id),
    clearCount: cur.clearCount + 1,
  });
  return { save: next, isFirstClear };
}

// ============================================================================
// Spoiler-Free Lobby Metadata & Crew Roster
// ============================================================================

export const GHOST_SHIP_LOBBY_META = {
  title: '星潮幽灵船 · 珍珠罗盘航海录',
  subtitle: '五座月光甲板与船舱 · 纯剧情航海寻谜剧场',
  premise:
    '每逢珊瑚珍珠岛涨起新月星潮，一艘张满青蓝星光风帆的古老三桅帆船「星潮号」便会悄然泊在礁湾之外。船身没有炮声与风暴，只有一柄早已停转的黄铜舵盘，以及仍在各自舱室值守的五位毛绒海员。踏上五层月光甲板，随手翻阅旧航海日志与漂流瓶信，把六条航海线索收录进《珍珠航海手账》，倾听星潮号停泊至今的秘密。',
  tags: ['海岛幽灵船物语', '纯剧情轻松漫游', '无战斗无惊吓', '首通 +200 🍯'],
  firstClearReward: 200,
};

export const UPPER_DECK_CLUE_IDS = [
  'wheel_notch_clue',
  'torn_logbook_clue',
  'coral_bottle_clue',
  'star_chart_pin',
  'pearl_ship_bell',
] as const;

export const GHOST_SHIP_CLUES: GhostShipClueRecord[] = [
  {
    id: 'wheel_notch_clue',
    index: 1,
    deckId: 'quarterdeck',
    deckLabel: '甲板一 · 星潮主甲板 · 舵楼',
    emoji: '🧭',
    title: '停转的黄铜舵盘刻痕',
    tag: 'helm',
    tagLabel: '⚓ 舵楼刻痕',
    inscription: '「舵柄刻字：方位南偏东 24°——星核未合之前，船舵只为珊瑚灯塔守航。」',
    summary: '主甲板舵楼的黄铜大舵盘被柔和的星光丝缠绕，指针稳稳停在望向珊瑚珍珠岛海湾的角度。',
    voyageNote: '舵盘并非坏掉，而是刻意锁在朝向礁湾灯塔的方位，仿佛船长一直在等某件珍贵之物归位。',
  },
  {
    id: 'torn_logbook_clue',
    index: 2,
    deckId: 'captain_cabin',
    deckLabel: '甲板二 · 船长油灯密室',
    emoji: '📜',
    title: '撕去半页的星潮航行日记',
    tag: 'logbook',
    tagLabel: '📖 航海日志',
    inscription: '「九月廿四夜：浓雾遮星，本船护送的『珍珠星核』与罗盘分离，遂暂泊珊瑚湾护航。」',
    summary: '油灯书案上摊着一本海盐微卷的皮面航行日志，后半页被仔细撕下夹进了某个秘密舱门。',
    voyageNote: '原来星潮号当年是一艘护送海岛灯塔信物的星潮邮船，并非传闻中凶险的幽灵海盗船！',
  },
  {
    id: 'coral_bottle_clue',
    index: 3,
    deckId: 'captain_cabin',
    deckLabel: '甲板二 · 船长油灯密室',
    emoji: '🔮',
    title: '褪色的珊瑚玻璃瓶信',
    tag: 'bottle',
    tagLabel: '💌 礁湾漂流信',
    inscription: '「致星潮号诸君：多亏你们青帆引路，三艘迷雾渔船平安返港，珊瑚岛永远为你们留灯。」',
    summary: '古董海箱里珍藏着一只珊瑚软木塞玻璃瓶，泛黄信纸上还留着海岛守塔人画的小小珍珠灯塔。',
    voyageNote: '船员们珍藏这封信至今——大副赤帆念念不忘的并非金银财宝，而是海岛居民写来的感谢信！',
  },
  {
    id: 'star_chart_pin',
    index: 4,
    deckId: 'chart_room',
    deckLabel: '甲板三 · 星图导航观测舱',
    emoji: '⭐',
    title: '错位的南十字星图钉',
    tag: 'astrolabe',
    tagLabel: '🔭 星穹坐标',
    inscription: '「星盘批注：将南十字银钉偏转 12°，即可避开暗礁，与船底珍珠祭台的潮汐共振。」',
    summary: '巨型黄铜星盘与穹顶星图上，一枚闪着月光的银色南十字星图钉被轻轻挪出了标准航线。',
    voyageNote: '雪鸮领航员星羽不是算错了星位，而是亲手把整艘船停在既安全又能照亮珊瑚礁湾的位置。',
  },
  {
    id: 'pearl_ship_bell',
    index: 5,
    deckId: 'cargo_hold',
    deckLabel: '甲板四 · 底层橡木货舱',
    emoji: '🔔',
    title: '刻着珍珠徽记的铜铃',
    tag: 'bell',
    tagLabel: '🔑 祭台鸣钟',
    inscription: '「铃壁铭文：轻敲三声星潮清音，货舱暗门自开，下通船底珍珠罗盘祭台。」',
    summary: '橡木香料桶与荧光藤壶之间挂着一只澄亮铜铃，铃身浮雕着珍珠与浪花交织的船徽。',
    voyageNote: '五条上层航海线索全部汇合！敲响珍珠铜铃，就能开启通往「船底珍珠罗盘祭台」的星光舷梯！',
  },
  {
    id: 'pearl_compass_core',
    index: 6,
    deckId: 'compass_vault',
    deckLabel: '甲板五 · 船底珍珠罗盘祭台',
    emoji: '🦪',
    title: '失落的珍珠星核',
    tag: 'pearl_core',
    tagLabel: '🌅 星潮罗盘核心',
    inscription: '「星核共鸣：当来自珊瑚珍珠岛的温暖旅人轻触罗盘，星潮之誓圆满，帆船重迎破晓长风。」',
    summary: '水下玻璃船底映着绚丽夜光珊瑚礁，沉睡在罗盘祭台中央的珍珠星核正等待重新点亮。',
    voyageNote: '六条线索圆满合一！珍珠星核与黄铜罗盘重新合璧，星潮号终于能带着海岛的祝福在晨曦中扬帆！',
  },
];

export const GHOST_SHIP_CREW_RECORDS: GhostShipCrewRecord[] = [
  {
    id: 'testimony_mochao',
    actorId: 'mochao',
    name: '墨潮',
    role: '虎鲸船长',
    deckLabel: '甲板一 · 星潮主甲板 · 舵楼',
    species: 'orca_captain',
    bio: '头戴三角船长帽、身披海军呢大衣的沉稳虎鲸船长，黑白分明的身影总伴着浪涛声伫立在舵轮旁。',
    testimony: '「欢迎登船，小水手。别看帆面泛着幽蓝星光，星潮号从不吓唬客人，只载着一段还没讲完的旧约。」',
  },
  {
    id: 'testimony_chifan',
    actorId: 'chifan',
    name: '赤帆',
    role: '红狐大副',
    deckLabel: '甲板二 · 船长油灯密室',
    species: 'red_fox_mate',
    bio: '生着蓬松白尖红尾的机敏红狐大副，守在轻轻摇晃的黄铜常平油灯下整理海箱与羊皮纸卷。',
    testimony: '「别碰洒墨水瓶就好！其实当年被撕掉半页的航海日记，全是因为我想替船长藏住那封让人眼眶发热的瓶中信。」',
  },
  {
    id: 'testimony_xingyu',
    actorId: 'xingyu',
    name: '星羽',
    role: '雪鸮领航员',
    deckLabel: '甲板三 · 星图导航观测舱',
    species: 'snowy_owl_navigator',
    bio: '通体雪羽点缀星斑的静谧雪鸮领航员，偏爱在穹顶星图与黄铜星盘之间用鹅毛笔记录潮汐角度。',
    testimony: '「每一颗挪动过的银星钉都在替渔船指路。只要星核重新醒来，南十字就会带我们驶向清晨的海平线。」',
  },
  {
    id: 'testimony_tiemao',
    actorId: 'tiemao',
    name: '铁锚',
    role: '棕熊水手长',
    deckLabel: '甲板四 · 底层橡木货舱',
    species: 'brown_bear_bosun',
    bio: '穿着海魂条纹毛衣的厚道棕熊水手长，照看着成排肉桂香料桶与船壳边发光的蓝色荧光藤壶。',
    testimony: '「哈哈，货舱里装的不是财宝，全是给珊瑚岛准备的暖茶香料！把那只珍珠铜铃擦亮，船底祭台就会醒过来！」',
  },
  {
    id: 'testimony_xiyue',
    actorId: 'xiyue',
    name: '汐月',
    role: '银海豹守护灵',
    deckLabel: '甲板五 · 船底珍珠罗盘祭台',
    species: 'silver_seal_spirit',
    bio: '泛着月光银晕的温柔海豹守护灵，静静陪伴在透明玻璃船底的珊瑚礁影与珍珠罗盘祭台之间。',
    testimony: '「你终于顺着潮声来到船底啦……来自珊瑚珍珠岛的旅人，愿不愿意和我一起唤醒沉睡的珍珠星核？」',
  },
];

// ============================================================================
// Opening Sequence (Played on Boarding the Quarterdeck)
// ============================================================================

export const GHOST_SHIP_INTRO_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '新月潮汐托起细碎星光，一艘高悬青蓝幽帆的三桅帆船悄然停靠在珊瑚珍珠岛的月色礁湾旁。',
    stageCue: 'starlight_sail',
    sfxCue: 'chime',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '吱呀——踏板稳着呢。欢迎登上「星潮号」，远道而来的珊瑚岛小旅人，海风今晚格外温柔。',
    actions: [
      { actorId: 'mochao', facing: 'left', pose: 'wave', emote: 'sparkle' },
      { actorId: 'player', facing: 'right' },
    ],
    stageCue: 'starlight_sail',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '哇，风帆像银河一样发着青蓝微光！可这柄黄铜舵盘好像一动不动，大家都在等待什么吗？',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '别担心，这里没有危险与风浪。请随心走遍五座舱室，集齐六条航海线索，你便会读懂整艘船的心愿。',
    actions: [{ actorId: 'mochao', pose: 'idle', emote: 'music' }],
    sfxCue: 'sparkle',
  },
];

// ============================================================================
// Compass Vault Unlock Sequence (Triggered Once All 5 Upper-Deck Clues Found!)
// ============================================================================

export const COMPASS_VAULT_UNLOCK_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '五条航海线索全连成一线了！舵盘刻痕、航行日记、珊瑚瓶信、南十字星钉，还有这只珍珠铜铃！',
    actions: [{ actorId: 'player', hop: true }],
    stageCue: 'barnacle_chime',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '清越的三声铜铃回荡在橡木船肋间——货舱深处亮起海蓝色潮光，「甲板五 · 船底珍珠罗盘祭台」悄然开启！',
    stageCue: 'barnacle_chime',
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '下面就是能看见海底珊瑚礁的透明船底祭台吧！快去寻找失落的珍珠星核，见见守护灵汐月！',
    actions: [{ actorId: 'player', hop: true }],
  },
];

// ============================================================================
// 5 Interconnected Moonlit Galleon Decks & Cabins
// ============================================================================

export const GHOST_SHIP_DECKS: Record<GhostShipDeckId, GhostShipDeckDef> = {
  quarterdeck: {
    id: 'quarterdeck',
    deckTag: '甲板一',
    name: '星潮主甲板 · 舵楼',
    fullTitle: '甲板一 · 星潮主甲板 · 舵楼',
    subtitle: '月涌星帆 · 停转的黄铜舵盘与虎鲸船长墨潮',
    ambientHint:
      '青蓝星光风帆在夜风中鼓荡，虎鲸船长墨潮正立在舵楼旁。先检查「停转的黄铜舵盘刻痕」，再向右进入船长密室。',
    isDark: true,
    defaultSpawnX: 138,
    cast: [
      {
        id: 'mochao',
        name: '墨潮',
        roleTitle: '虎鲸船长',
        species: 'orca_captain',
        x: 428,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#172554',
      },
    ],
    hotspots: [
      {
        id: 'hs_wheel_notch_clue',
        kind: 'clue',
        x: 286,
        y: 204,
        w: 84,
        h: 78,
        emoji: '🧭',
        label: '停转的黄铜舵盘刻痕',
        shortHint: '俯身查看被星光微丝缠绕的黄铜船舵与方位刻痕',
        clueId: 'wheel_notch_clue',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '黄铜舵柄上刻着一行清秀的字：「南偏东 24°——星核未合之前，船舵只为珊瑚灯塔守航。」',
            actions: [{ actorId: 'player', facing: 'right' }],
            stageCue: 'starlight_sail',
            sfxCue: 'chime',
          },
          {
            speakerId: 'mochao',
            speakerName: '墨潮',
            text: '眼光真敏锐。南偏东 24° 正对着珊瑚珍珠岛的旧灯塔，我们停在这里，可不是迷了路。',
            actions: [{ actorId: 'mochao', moveToX: 392, facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来星潮号一直面向海岛守望呀！我先把这条舵盘刻痕记进「珍珠航海手账」！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_mochao',
        kind: 'crew',
        x: 428,
        y: 224,
        w: 66,
        h: 78,
        emoji: '💬',
        label: '询问 · 墨潮',
        shortHint: '和虎鲸船长墨潮聊聊星潮号的过往航程',
        testimonyId: 'testimony_mochao',
        beats: [
          {
            speakerId: 'mochao',
            speakerName: '墨潮',
            text: '哈哈哈，见了半透明的星光帆船竟一点也不发怵，真不愧是珊瑚珍珠岛来的勇敢访客！',
            actions: [{ actorId: 'mochao', facing: 'left', emote: 'music' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '墨潮船长，岛上老人们总说星潮号只在月夜出现，你们为什么一直没再起锚远航呢？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'mochao',
            speakerName: '墨潮',
            text: '因为罗盘少了一枚星核呀。去右边密室找赤帆大副吧，我当年写下的航行日记还在他桌上呢。',
            actions: [{ actorId: 'mochao', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [{ side: 'right', targetDeck: 'captain_cabin', label: '船长油灯密室' }],
  },

  captain_cabin: {
    id: 'captain_cabin',
    deckTag: '甲板二',
    name: '船长油灯密室',
    fullTitle: '甲板二 · 船长油灯密室',
    subtitle: '摇曳常平油灯 · 残缺航海日志与珊瑚玻璃瓶信',
    ambientHint:
      '暖金色的黄铜常平油灯随海浪轻轻晃动，红狐大副赤帆正守在书案与古董海箱之间。这里藏着两条航海线索！',
    isDark: true,
    defaultSpawnX: 98,
    cast: [
      {
        id: 'chifan',
        name: '赤帆',
        roleTitle: '红狐大副',
        species: 'red_fox_mate',
        x: 472,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#7f1d1d',
      },
    ],
    hotspots: [
      {
        id: 'hs_torn_logbook_clue',
        kind: 'clue',
        x: 206,
        y: 204,
        w: 82,
        h: 72,
        emoji: '📜',
        label: '撕去半页的星潮航行日记',
        shortHint: '翻阅船长书案上被撕去半页的旧皮面航行日记',
        clueId: 'torn_logbook_clue',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '日记写着：「九月廿四夜浓雾遮星，本船护送的『珍珠星核』与罗盘分离，遂暂泊珊瑚湾为渔船引航。」',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'lantern_sway',
            sfxCue: 'paper',
          },
          {
            speakerId: 'chifan',
            speakerName: '赤帆',
            text: '咳咳，那半页缺口是我以前怕大家太想念海岛才折起来收好的……如今看来，正该给你读一读。',
            actions: [{ actorId: 'chifan', moveToX: 434, facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来星潮号当年是为珊瑚岛护送灯塔星核的星潮邮船！日记里的故事好温柔！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_coral_bottle_clue',
        kind: 'clue',
        x: 344,
        y: 230,
        w: 76,
        h: 64,
        emoji: '🔮',
        label: '褪色的珊瑚玻璃瓶信',
        shortHint: '打开古董海箱里泛着微光的珊瑚软木塞玻璃瓶信',
        clueId: 'coral_bottle_clue',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '海箱里没有金银珠宝，只有一只珊瑚玻璃瓶！信里写着：「多亏青帆引路，三艘迷雾渔船平安返港！」',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'lantern_sway',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'chifan',
            speakerName: '赤帆',
            text: '落款还画了珊瑚珍珠岛的小灯塔呢！对我和船长来说，这封感谢信比一船宝石还要珍贵百倍。',
            actions: [{ actorId: 'chifan', moveToX: 416, facing: 'left', emote: 'sparkle', hop: true }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '怪不得大家一直珍藏着它！信纸末尾还写着「海岛永远为星潮号留着一盏潮灯」呢！',
            actions: [{ actorId: 'player' }],
            sfxCue: 'chime',
          },
        ],
      },
      {
        id: 'hs_talk_chifan',
        kind: 'crew',
        x: 472,
        y: 224,
        w: 64,
        h: 78,
        emoji: '💬',
        label: '询问 · 赤帆',
        shortHint: '和红狐大副赤帆聊聊油灯密室与星潮号的旧事',
        testimonyId: 'testimony_chifan',
        beats: [
          {
            speakerId: 'chifan',
            speakerName: '赤帆',
            text: '哎呀，小客人快请坐！常平油灯就算风浪再大也不会歪斜，就像我们船长对约定的执着一样。',
            actions: [{ actorId: 'chifan', facing: 'left', pose: 'wave', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '赤帆大副，您尾巴尖的白毛在油灯下好亮！接下来我该去哪间舱室寻找罗盘的线索呀？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'chifan',
            speakerName: '赤帆',
            text: '嘿嘿，多谢夸奖！往右走就是星羽的「星图导航观测舱」，他把整片南天星河都画在穹顶上了！',
            actions: [{ actorId: 'chifan', emote: 'music' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetDeck: 'quarterdeck', label: '星潮主甲板' },
      { side: 'right', targetDeck: 'chart_room', label: '星图导航观测舱' },
    ],
  },

  chart_room: {
    id: 'chart_room',
    deckTag: '甲板三',
    name: '星图导航观测舱',
    fullTitle: '甲板三 · 星图导航观测舱',
    subtitle: '穹顶星河图 · 巨型黄铜星盘与错位南十字星钉',
    ambientHint:
      '巨型黄铜星盘在星光穹顶下缓缓旋转，雪鸮领航员星羽正凝望海图桌。仔细看看那枚错位的南十字星图钉吧！',
    isDark: true,
    defaultSpawnX: 102,
    cast: [
      {
        id: 'xingyu',
        name: '星羽',
        roleTitle: '雪鸮领航员',
        species: 'snowy_owl_navigator',
        x: 458,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#1e3a8a',
      },
    ],
    hotspots: [
      {
        id: 'hs_star_chart_pin',
        kind: 'clue',
        x: 288,
        y: 204,
        w: 88,
        h: 78,
        emoji: '⭐',
        label: '错位的南十字星图钉',
        shortHint: '检查海图桌上微微偏移的银色南十字星图钉与星盘批注',
        clueId: 'star_chart_pin',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '黄铜星盘旁的南十字银钉偏转了 12°！批注写着：「偏转此处可避开暗礁，与船底祭台潮汐共振。」',
            actions: [{ actorId: 'player', facing: 'right' }],
            stageCue: 'astrolabe_spin',
            sfxCue: 'chime',
          },
          {
            speakerId: 'xingyu',
            speakerName: '星羽',
            text: '咕呼……被你看穿了。我并非标错了星轨，而是刻意把星潮号稳在最安全又能守护礁湾的锚点。',
            actions: [{ actorId: 'xingyu', moveToX: 414, facing: 'left', emote: 'sparkle', hop: true }],
            stageCue: 'astrolabe_spin',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '星羽领航员原来一直用星图悄悄守护着珊瑚岛的航道！这条星盘坐标太关键啦！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_xingyu',
        kind: 'crew',
        x: 458,
        y: 224,
        w: 64,
        h: 78,
        emoji: '💬',
        label: '询问 · 星羽',
        shortHint: '向雪鸮领航员星羽打听星盘秘密与下层货舱',
        testimonyId: 'testimony_xingyu',
        beats: [
          {
            speakerId: 'xingyu',
            speakerName: '星羽',
            text: '安静些听，星盘齿轮转动的声响，和珊瑚礁底潮汐拍岸的节拍其实完全一致呢。',
            actions: [{ actorId: 'xingyu', facing: 'left', emote: 'music' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '星羽先生，批注里提到的「船底珍珠罗盘祭台」，入口是不是就在下面的货舱里呀？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'xingyu',
            speakerName: '星羽',
            text: '正是如此。往右沿着橡木舱梯下去，棕熊水手长铁锚守着开启祭台的那只珍珠铜铃。',
            actions: [{ actorId: 'xingyu', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetDeck: 'captain_cabin', label: '船长油灯密室' },
      { side: 'right', targetDeck: 'cargo_hold', label: '底层橡木货舱' },
    ],
  },

  cargo_hold: {
    id: 'cargo_hold',
    deckTag: '甲板四',
    name: '底层橡木货舱',
    fullTitle: '甲板四 · 底层橡木货舱',
    subtitle: '肉桂香料桶 · 荧光蓝藤壶与珍珠徽记铜铃',
    ambientHint:
      '暖香的肉桂木桶与闪着海蓝荧光的藤壶点亮了橡木船肋，棕熊水手长铁锚正擦拭着那只刻着珍珠徽记的铜铃！',
    isDark: true,
    defaultSpawnX: 102,
    cast: [
      {
        id: 'tiemao',
        name: '铁锚',
        roleTitle: '棕熊水手长',
        species: 'brown_bear_bosun',
        x: 426,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#1e3a5f',
      },
    ],
    hotspots: [
      {
        id: 'hs_pearl_ship_bell',
        kind: 'clue',
        x: 274,
        y: 204,
        w: 86,
        h: 78,
        emoji: '🔔',
        label: '刻着珍珠徽记的铜铃',
        shortHint: '轻触悬在橡木梁下的珍珠徽记铜铃，聆听星潮共鸣',
        clueId: 'pearl_ship_bell',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '铜铃上浮雕着珍珠与星潮徽记！铭文写着：「轻敲三声星潮清音，船底珍珠罗盘祭台自开。」',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'barnacle_chime',
            sfxCue: 'chime',
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '铛、铛、铛——听这清亮的海潮回音！船壳上的蓝荧光藤壶都在跟着铃声一闪一闪呢！',
            actions: [{ actorId: 'tiemao', moveToX: 386, facing: 'left', pose: 'wave', emote: 'sparkle', hop: true }],
            stageCue: 'barnacle_chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '好澄澈的铃声！等集齐上层五条线索，右侧通往「船底珍珠罗盘祭台」的舱门就会完全敞开！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_tiemao',
        kind: 'crew',
        x: 426,
        y: 224,
        w: 66,
        h: 78,
        emoji: '💬',
        label: '询问 · 铁锚',
        shortHint: '和厚道的棕熊水手长铁锚聊聊货舱里的香料与荧光藤壶',
        testimonyId: 'testimony_tiemao',
        beats: [
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '哈哈，闻到淡淡的肉桂与海盐蜂蜜香了吗？这些橡木桶里全是我们当年备好送给珊瑚岛的暖茶香料！',
            actions: [{ actorId: 'tiemao', facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '铁锚大哥，船壁上发着蓝光的藤壶居然这么漂亮，简直像海底的星星一样！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '那是沾了珍珠星核灵气的星潮藤壶呀！推开右边舱门下去，银海豹汐月一直在船底祭台等你呢！',
            actions: [{ actorId: 'tiemao', pose: 'wave', emote: 'music' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetDeck: 'chart_room', label: '星图导航观测舱' },
      {
        side: 'right',
        targetDeck: 'compass_vault',
        label: '船底珍珠罗盘祭台',
        requiresVaultUnlock: true,
      },
    ],
  },

  compass_vault: {
    id: 'compass_vault',
    deckTag: '甲板五',
    name: '船底珍珠罗盘祭台',
    fullTitle: '甲板五 · 船底珍珠罗盘祭台',
    subtitle: '水下透明玻璃船底 · 夜光珊瑚礁与失落的珍珠星核',
    ambientHint:
      '弧形透明玻璃船底映出绚丽珊瑚礁群，银海豹守护灵汐月守在罗盘祭台旁。轻触「失落的珍珠星核」迎接破晓吧！',
    isDark: false,
    lockedUntilFiveClues: true,
    defaultSpawnX: 118,
    cast: [
      {
        id: 'xiyue',
        name: '汐月',
        roleTitle: '银海豹守护灵',
        species: 'silver_seal_spirit',
        x: 438,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sparkle',
        outfitColor: '#38bdf8',
      },
      {
        id: 'mochao',
        name: '墨潮',
        roleTitle: '虎鲸船长',
        species: 'orca_captain',
        x: 152,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#172554',
        hiddenInitially: true,
      },
      {
        id: 'chifan',
        name: '赤帆',
        roleTitle: '红狐大副',
        species: 'red_fox_mate',
        x: 212,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#7f1d1d',
        hiddenInitially: true,
      },
      {
        id: 'xingyu',
        name: '星羽',
        roleTitle: '雪鸮领航员',
        species: 'snowy_owl_navigator',
        x: 498,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#1e3a8a',
        hiddenInitially: true,
      },
      {
        id: 'tiemao',
        name: '铁锚',
        roleTitle: '棕熊水手长',
        species: 'brown_bear_bosun',
        x: 556,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#1e3a5f',
        hiddenInitially: true,
      },
    ],
    hotspots: [
      {
        id: 'hs_pearl_compass_core',
        kind: 'clue',
        x: 318,
        y: 204,
        w: 94,
        h: 78,
        emoji: '🦪',
        label: '失落的珍珠星核',
        shortHint: '将珍珠星核放回黄铜罗盘祭台，唤醒星潮号破晓大结局！',
        clueId: 'pearl_compass_core',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '这枚莹润发光的珍珠星核，正好严丝合缝地嵌进罗盘中央！黄铜指针重新转动起来了！',
            actions: [{ actorId: 'player', moveToX: 256, facing: 'right', hop: true }],
            stageCue: 'compass_reunite',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'xiyue',
            speakerName: '汐月',
            text: '谢谢你，温柔的珊瑚岛旅人！你带来的不是外力，而是海岛居民至今记得星潮号的真心共鸣。',
            actions: [{ actorId: 'xiyue', moveToX: 400, facing: 'left', hop: true, emote: 'sparkle' }],
            stageCue: 'compass_reunite',
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '玻璃船底外的海水变亮了！珊瑚礁映着金色晨光，连星光风帆都染上了温暖的朝霞色！',
            actions: [{ actorId: 'player', hop: true }],
          },
          {
            speakerId: 'xiyue',
            speakerName: '汐月',
            text: '船长和大家正顺着舷梯赶来呢！让我们在破晓星潮中，共同见证星潮号重新扬帆的时刻吧！',
            actions: [{ actorId: 'xiyue', pose: 'wave', emote: 'music' }],
            sfxCue: 'dawn',
          },
        ],
      },
      {
        id: 'hs_talk_xiyue',
        kind: 'crew',
        x: 438,
        y: 224,
        w: 64,
        h: 78,
        emoji: '💬',
        label: '询问 · 汐月',
        shortHint: '和透明船底前的银海豹守护灵汐月轻轻交谈',
        testimonyId: 'testimony_xiyue',
        beats: [
          {
            speakerId: 'xiyue',
            speakerName: '汐月',
            text: '欢迎来到船底祭台……看玻璃外面游过的小丑鱼和发光珊瑚，是不是像把星空搬进了海底？',
            actions: [{ actorId: 'xiyue', facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '太梦幻了！汐月，你这些年一直独自在这里守护着珍珠星核，一定很期盼重逢吧？',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
          },
          {
            speakerId: 'xiyue',
            speakerName: '汐月',
            text: '只要海岛的灯塔还亮着，等待就不孤单。快去轻触中央祭台的「失落的珍珠星核」吧！',
            actions: [{ actorId: 'xiyue', pose: 'wave', emote: 'music' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [{ side: 'left', targetDeck: 'cargo_hold', label: '返回橡木货舱' }],
  },
};

export const GHOST_SHIP_DECK_ORDER: GhostShipDeckId[] = [
  'quarterdeck',
  'captain_cabin',
  'chart_room',
  'cargo_hold',
  'compass_vault',
];

// ============================================================================
// Heartwarming Sunrise Star-Tide Departure Finale (Triggered at 6/6 Clues!)
// ============================================================================

export const DAWN_DEPARTURE_FINALE_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '珍珠罗盘绽放出灿烂的金蓝星辉，破晓朝霞穿透玻璃船底洒满祭台，五位星潮船员齐聚在你身旁。',
    actions: [
      { actorId: 'mochao', show: true, moveToX: 144, facing: 'right', emote: 'sparkle' },
      { actorId: 'chifan', show: true, moveToX: 204, facing: 'right', emote: 'sparkle' },
      { actorId: 'player', moveToX: 282, facing: 'right' },
      { actorId: 'xiyue', show: true, moveToX: 394, facing: 'left', emote: 'sparkle' },
      { actorId: 'xingyu', show: true, moveToX: 484, facing: 'left', emote: 'music' },
      { actorId: 'tiemao', show: true, moveToX: 550, facing: 'left', emote: 'sparkle' },
    ],
    stageCue: 'dawn_departure',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '满帆起锚的感觉终于回来了！当年我们为了护送渔船与星核留在珊瑚湾，如今终于圆满了守望之约！',
    actions: [{ actorId: 'mochao', facing: 'right', pose: 'wave', emote: 'sparkle' }],
    stageCue: 'dawn_departure',
  },
  {
    speakerId: 'chifan',
    speakerName: '赤帆',
    text: '航行日记终于可以续写新的一页啦——我把珊瑚岛那封玻璃瓶信和你的名字，全都工整地抄在首页！',
    actions: [{ actorId: 'chifan', hop: true, emote: 'sparkle' }],
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '南十字星已与晨星重合，前方海域风平浪静。星潮号不再被困于迷雾，而是能自由往返星海的传奇邮船！',
    actions: [{ actorId: 'xingyu', hop: true, emote: 'music' }],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'tiemao',
    speakerName: '铁锚',
    text: '哈哈哈，货舱里的肉桂暖茶香料我都留了一份送上珊瑚岛码头！下次月圆海祭，我们准时回来喝茶！',
    actions: [{ actorId: 'tiemao', pose: 'wave', emote: 'sparkle' }],
  },
  {
    speakerId: 'xiyue',
    speakerName: '汐月',
    text: '这枚珍珠星潮罗盘的微光会一直伴你左右。每当潮汐涨起，你抬头就能看见我们挂着晴空彩旗归来！',
    actions: [{ actorId: 'xiyue', pose: 'wave', emote: 'sparkle', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '一路顺风，墨潮船长和星潮号的各位！珊瑚珍珠岛的灯塔会永远为你们亮着，我们星潮之夜再会！',
    actions: [
      { actorId: 'player', hop: true },
      { actorId: 'mochao', pose: 'wave', emote: 'sparkle' },
      { actorId: 'chifan', pose: 'wave', emote: 'sparkle' },
      { actorId: 'xingyu', pose: 'wave', emote: 'sparkle' },
      { actorId: 'tiemao', pose: 'wave', emote: 'sparkle' },
    ],
    stageCue: 'dawn_departure',
    sfxCue: 'dawn',
  },
];

// ============================================================================
// Ending Celebration Summary Copy
// ============================================================================

export const GHOST_SHIP_ENDING_META = {
  emoji: '🌅',
  badge: '珍珠罗盘荣誉航海家',
  title: '破晓星潮起航大结局 · 圆满归航！',
  subtitle: '《星潮幽灵船 · 珍珠罗盘航海录》全线索合璧 · 星帆迎晨风启程',
  epilogue: [
    '晨曦跃出珊瑚珍珠岛的海平线，星潮号透明船底下的珊瑚礁被镀上一层温暖金辉。随着失落的珍珠星核重新嵌入罗盘祭台，停转已久的黄铜舵盘发出一声悠长清越的鸣响。',
    '原来令人心生敬畏的「星潮幽灵船」，曾是一艘在浓雾夜里为海岛渔船引路、守护灯塔星核的温柔星潮邮船。虎鲸船长墨潮、红狐大副赤帆、雪鸮领航员星羽、棕熊水手长铁锚与银海豹守护灵汐月，一直在等待来自海岛的温暖回响。',
    '当破晓长风鼓起缀满星辉的白帆，星潮号鸣响三声欢快的珍珠铜铃，带着珊瑚岛的祝福再度驶向蔚蓝星海——并约定在每一个星潮满月之夜，归来与你共饮一杯肉桂海盐暖茶。',
  ],
};
