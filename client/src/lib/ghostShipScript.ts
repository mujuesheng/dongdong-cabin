/**
 * 《星潮幽灵船 · 珍珠罗盘航海录》
 * Five-Act High-Seas Betrayal & Redemption Thriller Script & Save Persistence
 *
 * Design principles:
 * - Zero SAN meter, zero HP/combat, zero death screens, zero punishing choices.
 * - Gripping 5-Act nautical mystery with 2 tactile interactive mini-games
 *   (`ghost_helm_wheel` & `ghost_astrolabe_dial`), two sharp narrative twists,
 *   and a deeply cathartic coral-sunrise redemption finale.
 * - Strictly spoiler-free lobby premise & crewmate bios.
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

export type GhostShipMinigameKey = 'ghost_helm_wheel' | 'ghost_astrolabe_dial';

export interface GhostShipChapterInfo {
  act: 1 | 2 | 3 | 4 | 5;
  pill: string;
  title: string;
  hint: string;
  recommendedDeck?: GhostShipDeckId;
  recommendedCta?: string;
}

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
  text: string; // Crisp 22..56 Chinese chars for unobstructed floating speech bubbles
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
  /** Core nautical clue ID (1..6) unlocked upon inspection or minigame completion */
  clueId?: string;
  /** Crewmate testimony ID unlocked when speaking to cast member */
  testimonyId?: string;
  /** Optional interactive minigame launched after pre-game dialogue */
  minigameId?: GhostShipMinigameKey;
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
  saveVersion?: number;
  cleared: boolean;
  rewardClaimed: boolean;
  discoveredClues: string[];
  collectedTestimonies: string[];
  completedMinigames?: GhostShipMinigameKey[];
  clearCount: number;
}

// ============================================================================
// Save Persistence (localStorage: dongdong_ghost_ship_v1)
// ============================================================================

const GHOST_SHIP_SAVE_KEY = 'dongdong_ghost_ship_v1';
const CURRENT_SAVE_VERSION = 2;

export const DEFAULT_GHOST_SHIP_SAVE: GhostShipSave = {
  saveVersion: CURRENT_SAVE_VERSION,
  cleared: false,
  rewardClaimed: false,
  discoveredClues: [],
  collectedTestimonies: [],
  completedMinigames: [],
  clearCount: 0,
};

function isValidMinigameKey(v: unknown): v is GhostShipMinigameKey {
  return v === 'ghost_helm_wheel' || v === 'ghost_astrolabe_dial';
}

export function loadGhostShipSave(): GhostShipSave {
  try {
    const raw = localStorage.getItem(GHOST_SHIP_SAVE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_GHOST_SHIP_SAVE,
        discoveredClues: [],
        collectedTestimonies: [],
        completedMinigames: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<GhostShipSave> | null;
    if (!parsed || typeof parsed !== 'object') {
      return {
        ...DEFAULT_GHOST_SHIP_SAVE,
        discoveredClues: [],
        collectedTestimonies: [],
        completedMinigames: [],
      };
    }

    const cleared = Boolean(parsed.cleared);
    const isV2 = parsed.saveVersion === CURRENT_SAVE_VERSION;
    const completedMinigames = Array.isArray(parsed.completedMinigames)
      ? parsed.completedMinigames.filter(isValidMinigameKey)
      : [];

    // Migrate legacy v1 mid-run saves cleanly so players experience the new 5-Act thriller
    // without skipping the two interactive mini-games, while preserving clear & reward status.
    const discoveredClues =
      isV2 || cleared
        ? Array.isArray(parsed.discoveredClues)
          ? parsed.discoveredClues.filter((v): v is string => typeof v === 'string')
          : []
        : [];
    const collectedTestimonies =
      isV2 || cleared
        ? Array.isArray(parsed.collectedTestimonies)
          ? parsed.collectedTestimonies.filter((v): v is string => typeof v === 'string')
          : []
        : [];

    return {
      saveVersion: CURRENT_SAVE_VERSION,
      cleared,
      rewardClaimed: Boolean(parsed.rewardClaimed),
      discoveredClues,
      collectedTestimonies,
      completedMinigames:
        cleared && !isV2
          ? ['ghost_helm_wheel', 'ghost_astrolabe_dial']
          : completedMinigames,
      clearCount: typeof parsed.clearCount === 'number' ? Math.max(0, parsed.clearCount) : 0,
    };
  } catch {
    return {
      ...DEFAULT_GHOST_SHIP_SAVE,
      discoveredClues: [],
      collectedTestimonies: [],
      completedMinigames: [],
    };
  }
}

export function saveGhostShipSave(next: GhostShipSave): GhostShipSave {
  const stamped: GhostShipSave = {
    ...next,
    saveVersion: CURRENT_SAVE_VERSION,
    completedMinigames: next.completedMinigames ?? [],
  };
  try {
    localStorage.setItem(GHOST_SHIP_SAVE_KEY, JSON.stringify(stamped));
    window.dispatchEvent(new Event('dongdong:ghost-ship-changed'));
  } catch {
    // ignore storage errors
  }
  return stamped;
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

export function recordGhostShipMinigame(gameId: GhostShipMinigameKey): GhostShipSave {
  const cur = loadGhostShipSave();
  const prev = cur.completedMinigames ?? [];
  if (prev.includes(gameId)) return cur;
  return saveGhostShipSave({
    ...cur,
    completedMinigames: [...prev, gameId],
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
    completedMinigames: ['ghost_helm_wheel', 'ghost_astrolabe_dial'],
    clearCount: cur.clearCount + 1,
  });
  return { save: next, isFirstClear };
}

// ============================================================================
// Spoiler-Free Lobby Metadata & Crew Roster (ZERO SPOILERS!)
// ============================================================================

export const GHOST_SHIP_LOBBY_META = {
  title: '星潮幽灵船 · 珍珠罗盘航海录',
  subtitle: '五幕深海悬疑推理剧场 · 双实感航海机关互动',
  premise:
    '三十年前，满载珊瑚群岛镇海重宝「珍珠星盘」的三桅快船「星潮号」，在一场突如其来的剧烈哗变中撞毁于魔鬼暗礁，连同整船海员消失在无尽海雾里。今夜新月涨潮，它的幽蓝残帆悄然抛锚在珊瑚珍珠岛外——那位背负诅咒的虎鲸船长，至今仍死死守在卡死的黄铜舵轮前，等待一名局外人登上五层舱室，查清那夜沉船的真正元凶。',
  tags: ['五幕航海悬疑剧场', '双实感机关互动', '双反转推理', '首通 +200 🍯'],
  firstClearReward: 200,
};

export const ACT2_CABIN_CLUE_IDS = ['torn_logbook_clue', 'coral_bottle_clue'] as const;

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
    emoji: '☸️',
    title: '破雾校准的星潮方向舵',
    tag: 'helm',
    tagLabel: '⚓ 第三幕 · 破雾铁证',
    inscription: '「舵柄暗刻：真正的避礁归航角为南偏西 S 24°，绝非航单上的北偏东 N 12°！」',
    summary: '被鬼雾锁死三十年的黄铜大舵轮在你的手下重新咬合，指针冲破迷障，精准锁定南偏西 S 24° 航向。',
    voyageNote: '「星潮号」自身认出的归航角正是大副赤尾当年拼死捍卫的方位——他绝不是毁船的叛徒！',
  },
  {
    id: 'torn_logbook_clue',
    index: 2,
    deckId: 'captain_cabin',
    deckLabel: '甲板二 · 船长油灯密室',
    emoji: '📜',
    title: '撕裂的火漆航海日志',
    tag: 'logbook',
    tagLabel: '📖 第二幕 · 伪造航单',
    inscription: '「九月廿四夜批注：航线页火漆曾被热刀撬开重封，N 12° 魔鬼暗礁坐标墨迹与船长笔迹不符。」',
    summary: '书案上摊开的皮面航海日志遭到暴力撕扯，残页边缘留着港口公会专用的双鱼火漆蜡屑与伪造航向。',
    voyageNote: '无论船长墨潮还是大副赤尾都没有篡改航线——出港前夜，港口文书被人收买动了手脚！',
  },
  {
    id: 'coral_bottle_clue',
    index: 3,
    deckId: 'captain_cabin',
    deckLabel: '甲板二 · 船长油灯密室',
    emoji: '🔮',
    title: '焦黑的海难骗保密约',
    tag: 'bottle',
    tagLabel: '💌 第二幕 · 惊天骗保',
    inscription: '「密信残片：令星潮号夜撞魔鬼暗礁，三倍海难保险金归公会，珍珠星盘由特使暗中截收。」',
    summary: '古董海箱暗格里的珊瑚玻璃瓶中，封存着半张烧焦的高额沉船保单副本与港口公会特使的密令。',
    voyageNote: '反转一：三十年前的海难根本不是叛乱！而是腐败的港口公会特使策划的一场蓄意沉船骗保案！',
  },
  {
    id: 'star_chart_pin',
    index: 4,
    deckId: 'chart_room',
    deckLabel: '甲板三 · 星图导航观测舱',
    emoji: '⭐',
    title: '三环归位的南十字星盘',
    tag: 'astrolabe',
    tagLabel: '🔭 第四幕 · 天顶解码',
    inscription: '「星盘暗码：三道金环齐指正北天顶时，底舱水密暗库的最后一道机械锁将应声开启。」',
    summary: '观测舱巨型黄铜星盘的外、中、内三道金环重归正北天顶，投射出赤尾临沉前敲击传声管留下的加密星位。',
    voyageNote: '领航员星羽证实：赤尾将珍珠星盘锁入水密暗库后，刻意用星盘天顶锁死了追兵的退路。',
  },
  {
    id: 'pearl_ship_bell',
    index: 5,
    deckId: 'cargo_hold',
    deckLabel: '甲板四 · 底层橡木货舱',
    emoji: '🔔',
    title: '内侧反锁的水密门与铜铃',
    tag: 'bell',
    tagLabel: '🔑 第四幕 · 孤身赴死',
    inscription: '「水密门内壁留有深深的红狐爪痕与自内卡死的铁栓——门是从正在灌水的底舱里面锁上的。」',
    summary: '水手长铁锚守着刻有珍珠徽记的铜铃与变形的水密铁门，门闩内侧的划痕彻底推翻了「畏罪潜逃」的冤案。',
    voyageNote: '反转二：赤尾截下偷宝特使后，亲手反锁灌水底舱以浮力拖住沉船，用自己的命换船长乘救生艇脱险！',
  },
  {
    id: 'pearl_compass_core',
    index: 6,
    deckId: 'compass_vault',
    deckLabel: '甲板五 · 船底珍珠罗盘祭台',
    emoji: '🦪',
    title: '珍珠星核与特使认罪账册',
    tag: 'pearl_core',
    tagLabel: '🌅 第五幕 · 沉冤昭雪',
    inscription: '「沉海铁证：防水铜匣内封存着港口特使的贿赂账册、火漆印戒，以及完好无损的珍珠星核。」',
    summary: '透明水下祭台中央，银海豹守护灵潮音三十年来守住的不仅是珍珠星核，更有洗清大副冤屈的终极罪证。',
    voyageNote: '真相大白，三十年的怨恨与诅咒烟消云散。星潮号将在珊瑚晨曦中重振金帆，全员破晓启航！',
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
    bio: '头戴三角船长帽、身披海军呢大衣的铁腕虎鲸船长。三十年来死守卡死的黄铜舵轮，眼中燃烧着未熄的怒火与执念。',
    testimony: '「三十年前舵盘被强行掰偏、船壳撕裂的巨响，我每晚都要重听一遍！没有铁证，休想让我原谅那个叛徒。」',
  },
  {
    id: 'testimony_chiwei',
    actorId: 'chiwei',
    name: '赤尾',
    role: '红狐大副',
    deckLabel: '甲板二 · 船长油灯密室',
    species: 'red_fox_mate',
    bio: '生着白尖赤尾、眼神锐利如刀的红狐大副。常年独自守在摇曳的常平油灯下翻检旧海图，对船长的斥责从不辩白半句。',
    testimony: '「替自己喊冤是最无聊的蠢事。要是老头子连伪造的火漆都看不穿，那这艘幽灵船活该在雾里飘到天荒地老。」',
  },
  {
    id: 'testimony_xingyu',
    actorId: 'xingyu',
    name: '星羽',
    role: '雪鸮领航员',
    deckLabel: '甲板三 · 星图导航观测舱',
    species: 'snowy_owl_navigator',
    bio: '通体雪羽点缀星斑的沉静雪鸮领航员，终日守在巨型黄铜星盘与穹顶星图之间，似乎记着某段不敢轻易吐露的旧夜记录。',
    testimony: '「撞礁前七分钟，传声管里响起的不是叛乱声，而是赤尾用扳手敲出的天顶加密坐标。我只是……太迟才听懂。」',
  },
  {
    id: 'testimony_tiemao',
    actorId: 'tiemao',
    name: '铁锚',
    role: '棕熊水手长',
    deckLabel: '甲板四 · 底层橡木货舱',
    species: 'brown_bear_bosun',
    bio: '身着海魂条纹毛衣的厚实棕熊水手长，默默看守着橡木货舱与那扇三十年来再未开启过的底层水密铁门。',
    testimony: '「赤尾在铁门后面冲我吼的最后一句话是：『别管我，把老头子绑上救生艇！让他恨我一辈子，总比愧疚活下去强！』」',
  },
  {
    id: 'testimony_chaoyin',
    actorId: 'chaoyin',
    name: '潮音',
    role: '银海豹守护灵',
    deckLabel: '甲板五 · 船底珍珠罗盘祭台',
    species: 'silver_seal_spirit',
    bio: '泛着月光银晕的神秘海豹守护灵，栖息于星潮号水下透明玻璃船底，聆听着深海暗流中沉淀了三十年的回声。',
    testimony: '「海水不会说谎。从沉船那夜起，我就把那只沾着罪证的防水铜匣和珍珠星核一起藏进了珊瑚祭台，静候真正能拆穿骗局的人。」',
  },
];

// ============================================================================
// Dynamic 5-Act Chapter Progress Resolver
// ============================================================================

export function resolveGhostShipChapter(params: {
  deckId: GhostShipDeckId;
  sessionClues: string[];
  helmCalibrated: boolean;
  astrolabeAligned: boolean;
  visitedCabin: boolean;
  inIntro: boolean;
}): GhostShipChapterInfo {
  const { deckId, sessionClues, helmCalibrated, astrolabeAligned, visitedCabin, inIntro } = params;
  const hasLogbook = sessionClues.includes('torn_logbook_clue');
  const hasBottle = sessionClues.includes('coral_bottle_clue');
  const hasBell = sessionClues.includes('pearl_ship_bell');
  const hasCore = sessionClues.includes('pearl_compass_core');
  const act2Done = hasLogbook && hasBottle;
  const vaultReady =
    helmCalibrated &&
    astrolabeAligned &&
    UPPER_DECK_CLUE_IDS.every((id) => sessionClues.includes(id));

  // Act 5: Underwater Pearl Vault & Sunrise Finale
  if (vaultReady || deckId === 'compass_vault') {
    if (hasCore) {
      return {
        act: 5,
        pill: '第 5/5 幕 · 珍珠祭台破晓',
        title: '水下珍珠祭台与全员破晓启航',
        hint: '🌅 沉海铁证与珍珠星核已全数汇聚！点击右下角按钮，见证全员和解与「破晓星潮启航」大结局！',
      };
    }
    if (deckId !== 'compass_vault') {
      return {
        act: 5,
        pill: '第 5/5 幕 · 珍珠祭台破晓',
        title: '水下珍珠祭台与全员破晓启航',
        hint: '🔑 水密暗库已洞开！立刻步入「甲板五 · 船底珍珠罗盘祭台」，揭晓公会特使沉海认罪账册！',
        recommendedDeck: 'compass_vault',
        recommendedCta: '🔑 步入船底珍珠祭台 →',
      };
    }
    return {
      act: 5,
      pill: '第 5/5 幕 · 珍珠祭台破晓',
      title: '水下珍珠祭台与全员破晓启航',
      hint: '🦪 轻触中央祭台的「失落的珍珠星核」，当众揭开特使罪证账册，粉碎三十年幽灵船诅咒！',
    };
  }

  // Act 4: Astrolabe Alignment & First Mate's Sacrifice
  if (helmCalibrated) {
    if (!astrolabeAligned && !hasBell) {
      if (deckId === 'quarterdeck' || deckId === 'captain_cabin') {
        return {
          act: 4,
          pill: '第 4/5 幕 · 对齐星盘洗冤',
          title: '星盘三环对齐 · 揭开大副的真正牺牲',
          hint: '⭐ 鬼雾循环已破！前往「甲板三 · 星图观测舱」校准黄铜星盘，并探查「甲板四 · 底层货舱」水密铁门！',
          recommendedDeck: 'chart_room',
          recommendedCta: '⭐ 前往星图观测舱 →',
        };
      }
      return {
        act: 4,
        pill: '第 4/5 幕 · 对齐星盘洗冤',
        title: '星盘三环对齐 · 揭开大副的真正牺牲',
        hint:
          deckId === 'chart_room'
            ? '⭐ 点击「黄铜星盘」手转三道金环归位天顶，解锁赤尾留下的底舱水密暗码！'
            : '🔔 查验货舱「水密隔门与珍珠铜铃」，向水手长铁锚问出沉船最后三分钟的惨烈真相！',
      };
    }
    if (!astrolabeAligned) {
      return {
        act: 4,
        pill: '第 4/5 幕 · 对齐星盘洗冤',
        title: '星盘三环对齐 · 揭开大副的真正牺牲',
        hint:
          deckId === 'chart_room'
            ? '⭐ 货舱惨烈真相已大白！立刻点击「黄铜星盘」对齐三道金环，开启船底珍珠祭台！'
            : '⭐ 赤尾的牺牲真相已揭开！前往「甲板三 · 星图观测舱」手转黄铜星盘对齐天顶，解锁船底暗库！',
        recommendedDeck: deckId !== 'chart_room' ? 'chart_room' : undefined,
        recommendedCta: deckId !== 'chart_room' ? '⭐ 前往观测舱校准星盘 →' : undefined,
      };
    }
    return {
      act: 4,
      pill: '第 4/5 幕 · 对齐星盘洗冤',
      title: '星盘三环对齐 · 揭开大副的真正牺牲',
      hint:
        deckId === 'cargo_hold'
          ? '🔔 星盘三环已对齐！查验货舱「水密门与珍珠铜铃」，听铁锚揭开赤尾反锁底舱的真相！'
          : '🔔 星盘暗码已解开！前往「甲板四 · 底层橡木货舱」查验水密隔门与珍珠铜铃，开启船底祭台！',
      recommendedDeck: deckId !== 'cargo_hold' ? 'cargo_hold' : undefined,
      recommendedCta: deckId !== 'cargo_hold' ? '🔔 前往底层橡木货舱 →' : undefined,
    };
  }

  // Act 3: Turn the Brass Ship Helm to Break the Mist-Loop
  if (act2Done) {
    return {
      act: 3,
      pill: '第 3/5 幕 · 手划星潮舵轮',
      title: '强破鬼雾暗礁航线',
      hint:
        deckId === 'quarterdeck'
          ? '☸️ 骗保真相已掌握！立刻点击主甲板「锁死的黄铜方向舵」，亲手扳转舵轮强破三十年鬼雾！'
          : '☸️ 骗保阴谋浮出水面！返回「甲板一 · 星潮主甲板」手划转动黄铜方向舵，证明 S 24° 才是真航线！',
      recommendedDeck: deckId !== 'quarterdeck' ? 'quarterdeck' : undefined,
      recommendedCta: deckId !== 'quarterdeck' ? '☸️ 返回主甲板转动舵轮 →' : undefined,
    };
  }

  // Act 2: Captain's Cabin Forgery & Insurance Fraud
  if (!inIntro && (visitedCabin || hasLogbook || hasBottle)) {
    if (!hasLogbook) {
      return {
        act: 2,
        pill: '第 2/5 幕 · 骗保疑云',
        title: '船长室密信与骗保阴谋',
        hint:
          deckId === 'captain_cabin'
            ? '📜 翻查油灯书案上「撕裂的火漆航海日志」，核对魔鬼暗礁航向的笔迹与蜡封！'
            : '📜 前往「甲板二 · 船长油灯密室」查验被撕毁的航海日志与古董海箱，戳穿沉船阴谋！',
        recommendedDeck: deckId !== 'captain_cabin' ? 'captain_cabin' : undefined,
        recommendedCta: deckId !== 'captain_cabin' ? '📜 前往船长油灯密室 →' : undefined,
      };
    }
    return {
      act: 2,
      pill: '第 2/5 幕 · 骗保疑云',
      title: '船长室密信与骗保阴谋',
      hint:
        deckId === 'captain_cabin'
          ? '🔮 伪造火漆已现！打开古董海箱里的「珊瑚火漆瓶信」，揪出蓄意沉船的真正黑手！'
          : '🔮 返回「甲板二 · 船长油灯密室」开启珊瑚火漆瓶信，查清魔鬼暗礁海难的真正动机！',
      recommendedDeck: deckId !== 'captain_cabin' ? 'captain_cabin' : undefined,
      recommendedCta: deckId !== 'captain_cabin' ? '🔮 返回船长密室查密信 →' : undefined,
    };
  }

  // Act 1: Phantom Sails & Cursed Helm Confrontation
  return {
    act: 1,
    pill: '第 1/5 幕 · 幽帆靠岸',
    title: '幽帆靠岸与断舵诅咒',
    hint: '⚓ 主甲板剑拔弩张！可先查探锁死的黄铜舵轮或询问船长墨潮，随后向右步入「甲板二 · 船长油灯密室」查清真相！',
    recommendedDeck: 'captain_cabin',
    recommendedCta: '📜 步入船长油灯密室 →',
  };
}

// ============================================================================
// ACT 1 · 幽帆靠岸与断舵诅咒 (Quarterdeck Opening — 10 Sharp Dramatic Beats!)
// ============================================================================

export const GHOST_SHIP_INTRO_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '午夜星潮骤起，一艘张满青蓝残帆的三桅快船冲破海雾，铁锚轰然坠落在珊瑚珍珠岛礁湾之外。',
    actions: [
      { actorId: 'mochao', show: true, moveToX: 436, facing: 'left', pose: 'idle', emote: 'anger' },
      { actorId: 'chiwei', show: true, moveToX: 226, facing: 'right', pose: 'idle', emote: 'none' },
      { actorId: 'player', moveToX: 112, facing: 'right' },
    ],
    stageCue: 'starlight_sail',
    sfxCue: 'door',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '你刚踏上冰冷潮湿的橡木甲板，舵楼前便爆发出一声足以震裂夜雾的暴喝——剑拔弩张的气息扑面而来！',
    stageCue: 'starlight_sail',
    sfxCue: 'chime',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '滚下我的舵楼，赤尾！三十年前你发动哗变、强掰船舵撞上魔鬼暗礁，如今还敢站在这柄断舵前装模作样？！',
    actions: [
      { actorId: 'mochao', moveToX: 394, facing: 'left', pose: 'shock_jump', emote: 'anger', hop: true },
    ],
    stageCue: 'starlight_sail',
    sfxCue: 'click',
  },
  {
    speakerId: 'chiwei',
    speakerName: '赤尾',
    text: '呵……三十年了，墨潮船长，你这双虎鲸眼睛还是只肯盯着自己想信的谎话。舵盘卡死在北偏东 12°，你真以为是我刻的？',
    actions: [
      { actorId: 'chiwei', moveToX: 254, facing: 'right', pose: 'idle', emote: 'none' },
    ],
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '胡说！那夜狂风里全船都听见你在舵盘边嘶吼！紧接着船体撕裂、珍珠星盘失踪，你更是头一个蹿进底舱锁死了铁门！',
    actions: [
      { actorId: 'mochao', moveToX: 368, facing: 'left', emote: 'anger', hop: true },
    ],
    sfxCue: 'click',
  },
  {
    speakerId: 'chiwei',
    speakerName: '赤尾',
    text: '那你倒是问问自己——既然咬定我是图谋罗盘的叛徒，为什么三十年来你连船长室桌案上那本火漆日志都不敢再翻开一页？！',
    actions: [
      { actorId: 'chiwei', moveToX: 274, facing: 'right', pose: 'shock_jump', emote: 'anger', hop: true },
    ],
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '等等！两位先别动手——这艘就是三十年前失踪的「星潮号」？你们之间关于沉船的说法，怎么完全相反？',
    actions: [
      { actorId: 'player', moveToX: 158, facing: 'right', hop: true },
      { actorId: 'chiwei', facing: 'left', pose: 'idle', emote: 'shock' },
      { actorId: 'mochao', facing: 'left', pose: 'idle', emote: 'shock' },
    ],
  },
  {
    speakerId: 'chiwei',
    speakerName: '赤尾',
    text: '哦？居然有活人敢在星潮夜登上诅咒之船。小侦探，与其听老顽固咆哮，不如跟我去右边「船长油灯密室」看点真东西。',
    actions: [
      { actorId: 'chiwei', moveToX: 548, facing: 'right', emote: 'idea' },
    ],
    sfxCue: 'click',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '站住！赤尾，休想糊弄局外人！……喂，珊瑚岛来的旅人，你尽管去船长室查！但没有铁证之前，谁也别想碰这柄舵轮！',
    actions: [
      { actorId: 'chiwei', hide: true },
      { actorId: 'mochao', moveToX: 436, facing: 'left', pose: 'idle', emote: 'anger' },
    ],
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '船长咬定大副叛乱毁船，大副却暗指航海日志另有猫腻……先去右边的「船长油灯密室」查个水落石出！',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
    stageCue: 'starlight_sail',
  },
];

// ============================================================================
// ACT 3 · SHIP HELM MINI-GAME CUTSCENES (Locked, Pre-Game, & 10-Beat Storm Break!)
// ============================================================================

export const HELM_LOCKED_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '黄铜大舵轮被青蓝鬼雾死死冻在「北偏东 N 12°」的位置……等等，舵柄背面竟有刀尖硬刻下的「南偏西 S 24°」！',
    actions: [{ actorId: 'player', facing: 'right' }],
    stageCue: 'starlight_sail',
    sfxCue: 'chime',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '把手拿开！N 12° 是出港前港口公证过的航线，那行 S 24° 就是赤尾那叛徒私自乱改的罪证！',
    actions: [
      { actorId: 'mochao', moveToX: 382, facing: 'left', pose: 'shock_jump', emote: 'anger', hop: true },
    ],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '舵轮纹丝不动，墨潮船长也不肯让我碰舵……我得先去右侧「甲板二 · 船长油灯密室」查清火漆日志与海箱密信！',
    actions: [{ actorId: 'player', facing: 'right' }],
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '哼，去查吧！等你亲眼看清船长室里的残骸，就会明白这艘船为何三十年都走不出魔鬼暗礁的鬼雾！',
    actions: [{ actorId: 'mochao', moveToX: 436, facing: 'left', pose: 'idle', emote: 'none' }],
  },
];

export const HELM_PREGAME_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '墨潮船长，别再被仇恨蒙眼了！船长室里的伪造火漆与焦黑保单都在这儿——N 12° 是港口公会特使为骗取三倍沉船险故意篡改的死路！',
    actions: [
      { actorId: 'player', moveToX: 256, facing: 'right', hop: true },
      { actorId: 'mochao', moveToX: 388, facing: 'left', pose: 'shock_jump', emote: 'shock', hop: true },
    ],
    stageCue: 'starlight_sail',
    sfxCue: 'paper',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '什么……双鱼火漆和三倍海难赔付保单？！不可能！可若是如此，那夜拼死想把船掰离暗礁的……难道真的是赤尾？！',
    actions: [{ actorId: 'mochao', facing: 'left', pose: 'idle', emote: 'sweat' }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '仿佛感应到谎言被戳穿，甲板四周的幽蓝鬼雾骤然狂啸翻涌，冰封三十年的黄铜方向舵发出一声沉闷的铁锈裂响！',
    stageCue: 'starlight_sail',
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '鬼雾想把我们重新拖回撞礁循环！墨潮船长退后——现在由我亲手握住星潮方向舵，强行校准三道破雾航向角！',
    actions: [
      { actorId: 'player', facing: 'right', hop: true },
      { actorId: 'mochao', moveToX: 448, facing: 'left', emote: 'shock' },
    ],
    sfxCue: 'sparkle',
  },
];

export const HELM_STORM_BREAK_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '咔嚓——轰鸣声中，缠绕方向舵三十年的冰冷鬼雾寸寸崩裂！整艘「星潮号」龙骨剧烈一震，青蓝残帆骤然鼓满猎猎长风！',
    actions: [
      { actorId: 'player', moveToX: 274, facing: 'right', hop: true },
      { actorId: 'mochao', moveToX: 406, facing: 'left', pose: 'shock_jump', emote: 'shock', hop: true },
    ],
    stageCue: 'barnacle_chime',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '舵盘……真的听话了？！罗盘刻度自己跳过了魔鬼暗礁，稳稳咬死在南偏西 S 24°——那是赤尾当年嘶吼着让我转向的方位！',
    actions: [{ actorId: 'mochao', moveToX: 376, facing: 'left', pose: 'idle', emote: 'sweat' }],
    stageCue: 'starlight_sail',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '刺耳的锁链崩断声惊动了整艘幽灵船，船舱木门接连撞开——大副赤尾、领航员星羽与水手长铁锚齐齐冲上主甲板！',
    actions: [
      { actorId: 'chiwei', show: true, moveToX: 162, facing: 'right', pose: 'idle', emote: 'shock' },
      { actorId: 'xingyu', show: true, moveToX: 492, facing: 'left', pose: 'idle', emote: 'sparkle' },
      { actorId: 'tiemao', show: true, moveToX: 554, facing: 'left', pose: 'wave', emote: 'sparkle', hop: true },
    ],
    sfxCue: 'door',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '鬼雾时间环裂开了！三十年来第一次，魔鬼暗礁的幻象退出了船艏三海里之外——船长，你终于肯看清这组 S 24° 航向了！',
    actions: [{ actorId: 'xingyu', moveToX: 472, facing: 'left', hop: true, emote: 'sparkle' }],
  },
  {
    speakerId: 'tiemao',
    speakerName: '铁锚',
    text: '好小子！居然真靠双手掰断了死舵的诅咒！墨潮船长，港口特使买通文书骗保的事，这下铁证如山了吧！',
    actions: [{ actorId: 'tiemao', moveToX: 534, facing: 'left', pose: 'wave', emote: 'anger' }],
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '……赤尾。航线不是你改的，是港口公会的奸贼想借暗礁谋财害命。可你告诉我——为什么撞礁前你还要反锁底层水密门？！',
    actions: [
      { actorId: 'mochao', facing: 'left', emote: 'heartbreak' },
      { actorId: 'player', facing: 'left' },
    ],
    sfxCue: 'click',
  },
  {
    speakerId: 'chiwei',
    speakerName: '赤尾',
    text: '呵，船长，你的疑心病倒是比这身海雾还顽固。我说过，我不会替自己求情——想查清我那夜在底舱干了什么，自己往下走。',
    actions: [
      { actorId: 'chiwei', moveToX: 186, facing: 'right', emote: 'none' },
    ],
  },
  {
    speakerId: 'tiemao',
    speakerName: '铁锚',
    text: '赤尾你这嘴硬的家伙！都到这时候了还瞒着船长？！旅人，你千万别被大副的冷脸骗了——他那夜做的事，连我这老粗想起来都想落泪！',
    actions: [{ actorId: 'tiemao', facing: 'left', emote: 'heartbreak', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '舵轮既已解锁，观测舱里的「巨型黄铜星盘」也恢复了联动！旅人，快随我们去「甲板三 · 星图观测舱」与「甲板四 · 底层货舱」吧！',
    actions: [
      { actorId: 'xingyu', pose: 'wave', emote: 'sparkle' },
      { actorId: 'player', facing: 'right', hop: true },
    ],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '水手长和领航员明显知道赤尾隐瞒了三十年的秘密！立刻前往「星图观测舱」校准黄铜星盘，再去「底层橡木货舱」查清那扇水密门！',
    actions: [
      { actorId: 'chiwei', hide: true },
      { actorId: 'xingyu', hide: true },
      { actorId: 'tiemao', hide: true },
      { actorId: 'mochao', moveToX: 436, facing: 'left', pose: 'idle', emote: 'sweat' },
    ],
  },
];

export const HELM_CALIBRATED_REPEAT_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '黄铜方向舵已彻底挣脱鬼雾诅咒，稳稳指向南偏西 S 24° 的真正归航航道！',
    actions: [{ actorId: 'player', facing: 'right' }],
    stageCue: 'starlight_sail',
    sfxCue: 'chime',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '舵轮已经听从了真相……快去星图观测舱与底层货舱吧，我必须弄清楚赤尾那夜在底舱究竟做了什么！',
    actions: [{ actorId: 'mochao', facing: 'left', emote: 'sweat' }],
  },
];

// ============================================================================
// ACT 4 · ASTROLABE MINI-GAME CUTSCENES (Locked, Pre-Game, Post-Game)
// ============================================================================

export const ASTROLABE_LOCKED_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '这具巨型黄铜星盘的三道同心金环被青铜卡榫锁死了，怎么拨都纹丝不动！',
    actions: [{ actorId: 'player', facing: 'right' }],
    stageCue: 'astrolabe_spin',
    sfxCue: 'click',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '咕呼……星盘的主传动轴与主甲板的方向舵机械联动。只要主舵还锁死在伪造的魔鬼暗礁航向上，三环就无法转动。',
    actions: [{ actorId: 'xingyu', moveToX: 416, facing: 'left', emote: 'idea' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '原来如此！我得先在「船长油灯密室」查清骗保铁证，再回「星潮主甲板」亲手转动方向舵破开鬼雾，才能校准这具星盘！',
    actions: [{ actorId: 'player', hop: true }],
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '去吧。当你让「星潮号」重归 S 24° 真航向时，我便替你揭开赤尾沉船前敲在传声管里的最后秘密。',
    actions: [{ actorId: 'xingyu', moveToX: 458, facing: 'left', emote: 'sparkle' }],
  },
];

export const ASTROLABE_PREGAME_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '听见齿轮清脆的咬合声了吗？主舵解锁后，黄铜星盘的青铜卡榫终于松开了！',
    actions: [
      { actorId: 'xingyu', moveToX: 412, facing: 'left', emote: 'sparkle', hop: true },
      { actorId: 'player', moveToX: 254, facing: 'right' },
    ],
    stageCue: 'astrolabe_spin',
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '等等，星盘刻度盘背面刻着一串急促划出的摩斯星码——那是「外、中、内三环归零，珍珠缺口齐指正北天顶」！',
    actions: [{ actorId: 'player', hop: true }],
    sfxCue: 'paper',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '那是撞礁当夜，赤尾在灌水的底舱里隔着传声管拼死敲给我的暗码！他把珍珠星盘推进了水密暗库，只把开锁坐标交给了星盘！',
    actions: [{ actorId: 'xingyu', pose: 'shock_jump', emote: 'heartbreak' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '我明白了！现在就亲手转动三道黄铜金环，令三枚珍珠缺口尽数指向正北天顶，彻底解开大副藏在船底的最后秘密！',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
    sfxCue: 'sparkle',
  },
];

export const ASTROLABE_ALIGNED_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '铿——！外、中、内三道黄金星环严丝合缝地指向正北天顶，穹顶南十字星图骤然投下三束璀璨银蓝光柱！',
    actions: [
      { actorId: 'player', hop: true },
      { actorId: 'xingyu', moveToX: 404, facing: 'left', pose: 'wave', emote: 'sparkle', hop: true },
    ],
    stageCue: 'astrolabe_spin',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '三环归位了！快看星盘中心弹出的青铜暗片——上面记着撞礁前夜底舱搏斗的精确时刻与水密阀编号！',
    actions: [{ actorId: 'xingyu', facing: 'left', emote: 'sparkle' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '原来如此……当晚潜伏在货舱里的公会特使趁乱企图盗走「珍珠星盘」，正是赤尾一个人冲进底舱堵住了他！',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '赤尾打落了特使的火把，把珍珠星盘锁进水下珍珠暗库——可右舷暗礁撕裂了底舱船壳，海水正疯狂倒灌！',
    actions: [{ actorId: 'xingyu', facing: 'left', emote: 'heartbreak' }],
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '若不封死水密铁门，整艘「星潮号」会在六十秒内倾覆……于是他亲手从里面插死了门栓，把活路留给了主甲板上的船长！',
    actions: [{ actorId: 'xingyu', facing: 'left', pose: 'idle', emote: 'heartbreak' }],
    sfxCue: 'click',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '他不是逃进底舱的叛徒，而是用自己的命替全船撑住最后三分钟的孤胆英雄！现在，船底水密暗库的星盘锁已经解开！',
    actions: [{ actorId: 'player', hop: true }],
    sfxCue: 'sparkle',
  },
];

export const ASTROLABE_ALIGNED_REPEAT_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '黄铜星盘的三道金环正闪耀着天顶星辉，与船底珍珠祭台的潮汐完美共振。',
    actions: [{ actorId: 'player', facing: 'right' }],
    stageCue: 'astrolabe_spin',
    sfxCue: 'chime',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '赤尾留下的暗码已经破解，接下来的真相就交给底层货舱与船底珍珠祭台了！',
    actions: [{ actorId: 'xingyu', facing: 'left', emote: 'sparkle' }],
  },
];

// ============================================================================
// Compass Vault Unlock Sequence (Triggered Once All 5 Upper-Deck Clues & 2 Minigames Done!)
// ============================================================================

export const COMPASS_VAULT_UNLOCK_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '星盘天顶共振与珍珠铜铃的清越三响同时回荡在龙骨深处——尘封三十年的底层水密暗门轰然滑开！',
    actions: [{ actorId: 'player', hop: true }],
    stageCue: 'barnacle_chime',
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '骗保密约、破雾舵轮、天顶星盘、内锁水密门……三十年前那夜的每一块拼图都已严丝合缝！',
    actions: [{ actorId: 'player', hop: true }],
    stageCue: 'barnacle_chime',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '海蓝色磷光顺着弧形玻璃舷梯涌出，「甲板五 · 船底珍珠罗盘祭台」终于向局外人敞开大门！',
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '铁锚大哥说银海豹守护灵「潮音」一直在水下祭台守着最后的铁证与珍珠星核——快下去终结这场三十年的冤案！',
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
    subtitle: '幽帆压雾 · 锁死的黄铜方向舵与虎鲸船长墨潮',
    ambientHint:
      '幽蓝星光残帆在夜雾中低鸣，虎鲸船长墨潮正死死守在卡死的黄铜舵轮旁。先查清船长室密信，再回来手划转动方向舵！',
    isDark: true,
    defaultSpawnX: 138,
    cast: [
      {
        id: 'mochao',
        name: '墨潮',
        roleTitle: '虎鲸船长',
        species: 'orca_captain',
        x: 436,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#172554',
      },
      {
        id: 'chiwei',
        name: '赤尾',
        roleTitle: '红狐大副',
        species: 'red_fox_mate',
        x: 226,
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
        x: 506,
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
        id: 'hs_wheel_notch_clue',
        kind: 'clue',
        x: 286,
        y: 204,
        w: 84,
        h: 78,
        emoji: '☸️',
        label: '星潮黄铜方向舵',
        shortHint: '查探被鬼雾锁死的黄铜方向舵，或手划转动舵轮强破暗礁航线',
        clueId: 'wheel_notch_clue',
        minigameId: 'ghost_helm_wheel',
        beats: HELM_PREGAME_BEATS,
      },
      {
        id: 'hs_talk_mochao',
        kind: 'crew',
        x: 436,
        y: 224,
        w: 66,
        h: 78,
        emoji: '💬',
        label: '对质 · 墨潮',
        shortHint: '向虎鲸船长墨潮追问三十年前魔鬼暗礁沉船之夜的经过',
        testimonyId: 'testimony_mochao',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '墨潮船长，你方才指控赤尾发动哗变——可你真亲眼看见他篡改航线了吗？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'mochao',
            speakerName: '墨潮',
            text: '出港前夜我亲自在港口公会盖了章，航线明明标着北偏东 N 12°！可进雾之后，赤尾发了疯似的抢舵往南偏西 S 24° 掰！',
            actions: [{ actorId: 'mochao', moveToX: 404, facing: 'left', emote: 'anger' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '等等……你确定出港时那张 N 12° 航线单，和你平时走的珊瑚岛避礁航道一致吗？',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'click',
          },
          {
            speakerId: 'mochao',
            speakerName: '墨潮',
            text: '……那夜我喝了港口特使敬的暖酒，头昏沉得厉害，随后浪头拍翻了我。醒来时整艘船已经卡死在魔鬼暗礁的幽雾里了！',
            actions: [{ actorId: 'mochao', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '港口特使敬的暖酒、反常的 N 12° 航线、还有被撕毁的日志……真相一定藏在右侧「船长油灯密室」里！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            sfxCue: 'sparkle',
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
    subtitle: '摇曳常平油灯 · 撕裂火漆日志与海难骗保密约',
    ambientHint:
      '暖金色的黄铜常平油灯在海风中晃动，红狐大副赤尾正冷眼守在书案与古董海箱旁。查验日志与珊瑚瓶信，揭开沉船骗局！',
    isDark: true,
    defaultSpawnX: 98,
    cast: [
      {
        id: 'chiwei',
        name: '赤尾',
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
        label: '撕裂的火漆航海日志',
        shortHint: '仔细勘验船长书案上被撕裂的皮面航海日志与火漆封蜡',
        clueId: 'torn_logbook_clue',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '日志的九月廿四航线页被硬生生撕掉了一半……等等！残页边缘的红蜡不是船长印章，而是港口公会的双鱼火漆！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'lantern_sway',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '而且「北偏东 N 12°」这几个数字的蓝黑墨水发浮，底层隐约压着原本擦掉的旧字迹——有人用热刀撬封篡改了航单！',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'chiwei',
            speakerName: '赤尾',
            text: '眼神不错，比甲板上那头老虎鲸亮堂多了。出港当夜我核对潮汐表时就发觉不对——N 12° 根本不是去珊瑚岛，而是直插魔鬼暗礁的绝路！',
            actions: [{ actorId: 'chiwei', moveToX: 422, facing: 'left', emote: 'idea' }],
            stageCue: 'lantern_sway',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '也就是说，既不是墨潮船长、也不是你改的航线！是港口公会收买了文书，故意把「星潮号」引向魔鬼暗礁？',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'chiwei',
            speakerName: '赤尾',
            text: '动动脑子，谁能在一艘满载珍宝的三桅快船沉没时赚得盆满钵满？去打开右边那只古董海箱里的珊瑚玻璃瓶吧。',
            actions: [{ actorId: 'chiwei', facing: 'left', pose: 'wave', emote: 'none' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '伪造火漆日志已收录进手账！马上查验古董海箱里的珊瑚火漆瓶，找出那伙人蓄意沉船的动机！',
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
        label: '珊瑚瓶中的骗保密约',
        shortHint: '拔开古董海箱暗格中封着珊瑚软木塞的玻璃瓶，检视烧焦密信',
        clueId: 'coral_bottle_clue',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '瓶子里塞着半张从炉火里抢救出来的羊皮纸！抬头赫然印着——「星潮号三倍船价海难全损保险单」！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'lantern_sway',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '背面还有港口公会特使的亲笔密令：「趁船长醉酒篡改 N 12° 撞礁，待船沉没后独吞三倍赔付金，并暗中截走珍珠星盘！」',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'chiwei',
            speakerName: '赤尾',
            text: '惊人的真相，对吧？他们先用迷酒放倒了船长，买通港口文书偷换航线，再派特使乔装随船，打算借魔鬼暗礁演一场天衣无缝的海难骗保！',
            actions: [{ actorId: 'chiwei', moveToX: 416, facing: 'left', pose: 'hold_envelope', emote: 'anger' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来三十年前根本没有大副叛乱！你拼死把舵掰向 S 24° 是为了救全船，这份烧焦的保单就是你当年从特使手里夺下来的！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'chiwei',
            speakerName: '赤尾',
            text: '别高兴太早。单凭两张残纸，墨潮那老顽固还是会咬定我伪造证据——除非你能回到主甲板，亲手扳动那柄被鬼雾冻死的黄铜舵轮！',
            actions: [{ actorId: 'chiwei', moveToX: 452, facing: 'left', pose: 'idle', emote: 'idea' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '如果「星潮号」的舵轮亲自响应 S 24° 破雾归航，墨潮船长就无话可说！立刻返回「甲板一 · 星潮主甲板」转动方向舵！',
            actions: [{ actorId: 'player', facing: 'left', hop: true }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_chiwei',
        kind: 'crew',
        x: 472,
        y: 224,
        w: 64,
        h: 78,
        emoji: '💬',
        label: '追问 · 赤尾',
        shortHint: '质询红狐大副赤尾为何三十年来宁可背负骂名也不向船长辩白',
        testimonyId: 'testimony_chiwei',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '赤尾大副，你手里明明握着伪造火漆和保单的线索，为什么三十年来任由墨潮船长骂你叛徒，却从不开口解释？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'chiwei',
            speakerName: '赤尾',
            text: '……解释？一个连自己大副都不信的船长，难道会信一只红狐狸的眼泪？再说，让他怀着恨意站在舵楼上，总比看他彻底垮掉强。',
            actions: [{ actorId: 'chiwei', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '等等——你大衣口袋里滑出来半截生锈的铜钥匙，上面沾满了水密门漆屑和海底盐碱……那夜你进底舱到底发生了什么？',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'click',
          },
          {
            speakerId: 'chiwei',
            speakerName: '赤尾',
            text: '收起你那双过分敏锐的眼睛，小侦探。有些旧账没必要翻得太底朝天——先去把主甲板那柄死舵治好再说吧。',
            actions: [{ actorId: 'chiwei', facing: 'left', pose: 'wave', emote: 'anger' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '（他刚才一瞬间移开了视线……赤尾一定还隐瞒着比骗保更沉重的真相！）',
            actions: [{ actorId: 'player', facing: 'right' }],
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
    subtitle: '穹顶星河图 · 巨型黄铜星盘与南十字天顶暗码',
    ambientHint:
      '巨型黄铜星盘在星光穹顶下静静矗立，雪鸮领航员星羽守在海图桌旁。破雾校准主舵后，便可转动三环星盘解码赤尾的牺牲真相！',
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
        label: '黄铜星盘三环机关',
        shortHint: '转动外、中、内三道黄金星环归位正北天顶，解开水密暗库密码',
        clueId: 'star_chart_pin',
        minigameId: 'ghost_astrolabe_dial',
        beats: ASTROLABE_PREGAME_BEATS,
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
        shortHint: '向雪鸮领航员星羽核实沉船前七分钟的星盘与传声管记录',
        testimonyId: 'testimony_xingyu',
        beats: [
          {
            speakerId: 'xingyu',
            speakerName: '星羽',
            text: '咕呼……所有人都以为赤尾那夜是在舵楼发疯，可我的天文观测日志记下了另一段声音。',
            actions: [{ actorId: 'xingyu', facing: 'left', emote: 'idea' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '另一段声音？撞礁前七分钟，观测舱里到底听见了什么？',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
          },
          {
            speakerId: 'xingyu',
            speakerName: '星羽',
            text: '先是底舱传声管里传来剧烈打斗与火枪哑火的闷响，紧接着赤尾用扳手敲出了三组南十字天顶角度——那是水下暗库的封锁密令！',
            actions: [{ actorId: 'xingyu', moveToX: 416, facing: 'left', emote: 'shock' }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '他在底舱和企图盗宝的公会特使交手了！为了不让特使夺走珍珠星盘，他把罗盘锁进了船底暗库，再把密码传给了你！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'xingyu',
            speakerName: '星羽',
            text: '没错。对齐这具黄铜星盘的三道金环，再下到右边「底层橡木货舱」找铁锚，你就能拼出赤尾最后三分钟的全部真相。',
            actions: [{ actorId: 'xingyu', pose: 'wave', emote: 'sparkle' }],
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
    subtitle: '变形水密铁门 · 红狐爪痕与珍珠徽记铜铃',
    ambientHint:
      '荧光蓝藤壶映照着变形的底层水密隔舱，棕熊水手长铁锚正守在珍珠徽记铜铃旁。查清铁门内侧的秘密，替大副彻底洗冤！',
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
        label: '水密铁门与珍珠铜铃',
        shortHint: '勘验水密隔门内侧的爪痕与珍珠铜铃，揭开大副孤身赴死的真相',
        clueId: 'pearl_ship_bell',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '天哪……这扇底层水密铁门的门闩居然被一根弯折的铁撬棍从**里面**死死卡住！门板内侧还留着五道深深的爪痕！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'barnacle_chime',
            sfxCue: 'chime',
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '……船长骂了三十年，说赤尾是抢了罗盘躲进底舱锁门保命的懦夫。哼，放他娘的狗屁！',
            actions: [{ actorId: 'tiemao', moveToX: 382, facing: 'left', pose: 'shock_jump', emote: 'anger', hop: true }],
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '撞礁那夜底舱右舷裂开两丈宽的大口子，海水像巨兽一样往里灌！赤尾刚刚制服偷星盘的公会特使，一把将我推出门外——',
            actions: [{ actorId: 'tiemao', facing: 'left', pose: 'idle', emote: 'heartbreak' }],
            stageCue: 'barnacle_chime',
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '他亲手把珍珠罗盘推入水密暗库，然后**从正在狂灌海水的底舱里面反锁了铁门**！用整间底舱的浮力拖慢沉船，硬是替昏迷的船长撑出了救生艇下水的三分钟！',
            actions: [{ actorId: 'tiemao', facing: 'left', emote: 'heartbreak', hop: true }],
            sfxCue: 'door',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '他故意把自己关死在灌水的船底，把生机留给了墨潮船长……甚至三十年来都绝口不提，甘愿背着叛徒的污名！',
            actions: [{ actorId: 'player', hop: true }],
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '铛、铛、铛——！我敲响这口珍珠铜铃！只要星盘三环归位、上层五条铁证齐聚，船底珍珠罗盘祭台的大门就会彻底洞开！',
            actions: [{ actorId: 'tiemao', pose: 'wave', emote: 'sparkle' }],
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
        shortHint: '听棕熊水手长铁锚说出赤尾沉船前隔着铁门喊出的最后一句话',
        testimonyId: 'testimony_tiemao',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '铁锚大哥，既然你亲眼看见赤尾反锁铁门救了船长，为什么当年没有当场告诉墨潮船长？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '因为赤尾隔着灌满冰水的铁门，红着眼眶逼我发过毒誓！他喊得嗓子都劈了——',
            actions: [{ actorId: 'tiemao', facing: 'left', emote: 'heartbreak' }],
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '「把老头子绑上救生艇！别告诉他我在里面！要是老子没上来，就让他恨我一辈子——恨一个叛徒，总比背着救命恩人的血活下去轻松！」',
            actions: [{ actorId: 'tiemao', moveToX: 392, facing: 'left', pose: 'shock_jump', emote: 'heartbreak', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '……那是怎样的骄傲与温柔。他宁愿被最好的老伙计咒骂三十年，也不愿船长陷入自责的深渊！',
            actions: [{ actorId: 'player', hop: true }],
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '我发誓不向船长开口，可我没发誓不告诉你这外来的小侦探！快去解开水密暗库，把这三十年的死结彻底劈开吧！',
            actions: [{ actorId: 'tiemao', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'sparkle',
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
    subtitle: '水下透明玻璃船底 · 银海豹潮音与沉海铁证账册',
    ambientHint:
      '弧形透明玻璃船底映出绚丽珊瑚礁群，银海豹守护灵潮音正守在珍珠罗盘祭台旁。轻触中央「珍珠星核」当众揭晓终极铁证！',
    isDark: false,
    lockedUntilFiveClues: true,
    defaultSpawnX: 118,
    cast: [
      {
        id: 'chaoyin',
        name: '潮音',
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
        x: 146,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#172554',
        hiddenInitially: true,
      },
      {
        id: 'chiwei',
        name: '赤尾',
        roleTitle: '红狐大副',
        species: 'red_fox_mate',
        x: 214,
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
        x: 502,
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
        x: 558,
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
        label: '珍珠星核与沉海铁证',
        shortHint: '启封祭台中的珍珠星核与公会特使认罪账册，触发第五幕破晓大结局！',
        clueId: 'pearl_compass_core',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '水密祭台的玻璃罩缓缓升起！里面不仅安放着完好无损的「珍珠星核」，旁边还压着一只刻有双鱼徽记的防水铜匣！',
            actions: [{ actorId: 'player', moveToX: 256, facing: 'right', hop: true }],
            stageCue: 'compass_reunite',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'chaoyin',
            speakerName: '潮音',
            text: '那就是当年被海水冲入暗礁沟壑的港口特使认罪账册——里面写满了他贿赂港口文书、伪造 N 12° 航线与骗保牟利的每一笔签名。',
            actions: [{ actorId: 'chaoyin', moveToX: 398, facing: 'left', pose: 'hold_envelope', emote: 'sparkle' }],
            stageCue: 'compass_reunite',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '账册最后还夹着那夜从特使衣领上扯下的双鱼火漆印戒，以及赤尾亲手塞进暗库的船副徽章！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'chaoyin',
            speakerName: '潮音',
            text: '三十年深海暗流都没能冲毁这份铁证，只为等今天有人将它捧到所有人面前。听——船长和船员们正顺着玻璃舷梯走下来！',
            actions: [{ actorId: 'chaoyin', pose: 'wave', emote: 'sparkle', hop: true }],
            sfxCue: 'door',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '是时候当众宣读沉船真相、彻底洗清赤尾三十年的不白之冤，让「星潮号」迎接真正的破晓了！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'dawn',
          },
        ],
      },
      {
        id: 'hs_talk_chaoyin',
        kind: 'crew',
        x: 438,
        y: 224,
        w: 64,
        h: 78,
        emoji: '💬',
        label: '询问 · 潮音',
        shortHint: '向守在水下玻璃祭台的银海豹守护灵潮音打听沉海账册的来历',
        testimonyId: 'testimony_chaoyin',
        beats: [
          {
            speakerId: 'chaoyin',
            speakerName: '潮音',
            text: '欢迎来到船底珍珠祭台，穿过五重谜雾的旅人。隔着这层透明玻璃，你能看见珊瑚礁下沉睡了三十年的回声吗？',
            actions: [{ actorId: 'chaoyin', facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '潮音守护灵，当年赤尾把珍珠星盘推进暗库之后，那名作恶的港口特使后来怎么样了？',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
          },
          {
            speakerId: 'chaoyin',
            speakerName: '潮音',
            text: '他逃命时被暗礁乱流吞没，怀里的防水贿赂账册与双鱼印戒漂进了这间祭台。我用潮汐结界把它们和珍珠星核一同封存至今。',
            actions: [{ actorId: 'chaoyin', moveToX: 412, facing: 'left', emote: 'idea' }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '所以这份账册，就是能一锤定音粉碎公会骗保案、还赤尾清白的终极物证！',
            actions: [{ actorId: 'player', hop: true }],
          },
          {
            speakerId: 'chaoyin',
            speakerName: '潮音',
            text: '正是如此。去轻触祭台中央的「珍珠星核与沉海铁证」吧，让错失了三十年的真相与拥抱，在晨光中重逢。',
            actions: [{ actorId: 'chaoyin', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'sparkle',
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
// ACT 5 · 水下珍珠祭台与全员破晓启航 (14 Deeply Moving, Cathartic Beats!)
// ============================================================================

export const DAWN_DEPARTURE_FINALE_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '珍珠星核亮起温润银辉，铁靴踏过透明玻璃阶梯的回响接连传来——星潮号全员齐聚水下珍珠祭台！',
    actions: [
      { actorId: 'mochao', show: true, moveToX: 138, facing: 'right', pose: 'idle', emote: 'shock' },
      { actorId: 'chiwei', show: true, moveToX: 214, facing: 'right', pose: 'idle', emote: 'none' },
      { actorId: 'player', moveToX: 286, facing: 'right' },
      { actorId: 'chaoyin', show: true, moveToX: 394, facing: 'left', pose: 'hold_envelope', emote: 'sparkle' },
      { actorId: 'xingyu', show: true, moveToX: 486, facing: 'left', pose: 'idle', emote: 'none' },
      { actorId: 'tiemao', show: true, moveToX: 552, facing: 'left', pose: 'idle', emote: 'none' },
    ],
    stageCue: 'compass_reunite',
    sfxCue: 'door',
  },
  {
    speakerId: 'chaoyin',
    speakerName: '潮音',
    text: '诸位请看——这是从魔鬼暗礁海底打捞出的港口公会特使账册！贿赂文书、篡改 N 12° 航单、谋取三倍海难赔付，字字铁证如山！',
    actions: [{ actorId: 'chaoyin', moveToX: 376, facing: 'left', pose: 'hold_envelope', emote: 'sparkle', hop: true }],
    stageCue: 'compass_reunite',
    sfxCue: 'paper',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '不仅如此，墨潮船长！货舱水密门是从里面用铁棍反锁的，门内满是赤尾留下的爪痕——他当年在底舱抓住了盗宝特使，亲手保住了珍珠星盘！',
    actions: [
      { actorId: 'player', facing: 'left', hop: true },
      { actorId: 'mochao', pose: 'shock_jump', emote: 'shock', hop: true },
    ],
    sfxCue: 'chime',
  },
  {
    speakerId: 'tiemao',
    speakerName: '铁锚',
    text: '老船长，瞒了你三十年我实在憋不住了！赤尾把我推出门外，自己关死在灌水的底舱里，只为拖慢沉船让你坐救生艇活下来！',
    actions: [{ actorId: 'tiemao', moveToX: 526, facing: 'left', emote: 'heartbreak', hop: true }],
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '沉船前最后一分钟，他一边顶着倒灌的海水、一边敲击传声管把星盘天顶密码传给我，还逼我们发誓绝不告诉你真相……',
    actions: [{ actorId: 'xingyu', moveToX: 464, facing: 'left', emote: 'heartbreak' }],
  },
  {
    speakerId: 'chiwei',
    speakerName: '赤尾',
    text: '……喂，铁锚、星羽，谁准你们把陈年旧事抖得一干二净的？船都沉了三十年，说这些早就没意思了。',
    actions: [{ actorId: 'chiwei', facing: 'left', emote: 'sweat' }],
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '一向铁骨铮铮的虎鲸船长浑身剧烈一颤。墨潮摘下戴了三十年的三角船长帽，一步步走到红狐大副面前——轰然单膝跪地！',
    actions: [
      { actorId: 'mochao', moveToX: 162, facing: 'right', pose: 'kneel_defeat', emote: 'heartbreak' },
      { actorId: 'chiwei', facing: 'left', pose: 'shock_jump', emote: 'shock', hop: true },
    ],
    sfxCue: 'click',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '赤尾……我的老伙计……这三十年，是我瞎了眼，亲手把舍命救我的恩人钉在了耻辱柱上。我欠你一句对不起，更欠你整整三十年的信任！',
    actions: [{ actorId: 'mochao', pose: 'kneel_defeat', emote: 'heartbreak' }],
  },
  {
    speakerId: 'chiwei',
    speakerName: '赤尾',
    text: '……笨蛋老头子，虎鲸船长给一只红狐狸下跪，传出去整个珊瑚海域都要笑掉大牙。快给我站起来——舵楼的风帆还等着你掌舵呢！',
    actions: [
      { actorId: 'chiwei', moveToX: 194, facing: 'left', pose: 'wave', emote: 'sparkle', hop: true },
      { actorId: 'mochao', pose: 'idle', emote: 'sparkle' },
    ],
    sfxCue: 'chime',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '好！这一回，我绝不再松开你的手，也绝不再疑你半分！旅人，请与我们一同将珍珠星核归位，击碎这三十年的幽雾诅咒！',
    actions: [
      { actorId: 'mochao', moveToX: 176, facing: 'right', pose: 'wave', emote: 'sparkle', hop: true },
      { actorId: 'chiwei', facing: 'right', pose: 'idle', emote: 'sparkle' },
      { actorId: 'player', facing: 'right', hop: true },
    ],
    stageCue: 'dawn_departure',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '珍珠星核嵌入黄铜罗盘的一瞬，万丈珊瑚朝霞刺穿厚重海雾！透明船底下的珊瑚礁绽出璀璨金辉，星潮号幽蓝残帆尽数化作耀眼金帆！',
    actions: [
      { actorId: 'chaoyin', pose: 'wave', emote: 'sparkle', hop: true },
      { actorId: 'xingyu', pose: 'wave', emote: 'music', hop: true },
      { actorId: 'tiemao', pose: 'wave', emote: 'sparkle', hop: true },
    ],
    stageCue: 'dawn_departure',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '南十字星与破晓晨星重合了！前方航线再无魔鬼暗礁与阴谋鬼雾，星潮号真正自由了！',
    actions: [{ actorId: 'xingyu', hop: true, emote: 'music' }],
  },
  {
    speakerId: 'tiemao',
    speakerName: '铁锚',
    text: '哈哈哈，痛快！等到了新港，老子要拿货舱最好的肉桂暖茶，给船长和大副灌上整整三大桶和解酒！',
    actions: [{ actorId: 'tiemao', pose: 'wave', emote: 'sparkle', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '沉冤昭雪，金帆破晓！一路顺风，墨潮船长、赤尾大副与星潮号的各位——珊瑚珍珠岛的灯塔会永远替你们守望这片碧海晴空！',
    actions: [
      { actorId: 'player', hop: true },
      { actorId: 'mochao', pose: 'wave', emote: 'sparkle' },
      { actorId: 'chiwei', pose: 'wave', emote: 'sparkle' },
      { actorId: 'chaoyin', pose: 'wave', emote: 'sparkle' },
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
  badge: '星潮破雾首席侦探',
  title: '金帆破晓大结局 · 沉冤昭雪，全员启航！',
  subtitle: '《星潮幽灵船 · 珍珠罗盘航海录》五幕悬疑终章 · 双机关全破',
  epilogue: [
    '炽烈的珊瑚晨曦撕裂了笼罩魔鬼暗礁三十年的冰冷鬼雾。随着珍珠星核归位与沉海认罪账册公之于众，港口公会特使蓄意篡改 N 12° 航线、策划沉船骗保并企图劫夺星盘的惊天阴谋彻底败露。',
    '背负三十年「叛徒」骂名的红狐大副赤尾终于沉冤昭雪——原来那夜他孤身搏杀特使、锁存星盘，并从灌水的底舱内部反锁铁门，只为用生命替昏迷的虎鲸船长墨潮争出逃生的时间。当墨潮单膝跪地含泪致歉，赤尾伸手拉起老友的那一刻，锁住整艘船的诅咒彻底灰飞烟灭。',
    '迎着破晓长风，幽蓝残帆蜕变为耀眼金帆。星潮号鸣响三声清越的珍珠铜铃，载着重归于好的五位传奇海员驶向壮阔晴空，也将这枚见证勇气与真相的珍珠罗盘祝福留在了珊瑚珍珠岛。',
  ],
};
