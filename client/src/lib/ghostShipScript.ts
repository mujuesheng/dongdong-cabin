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

function sanitizeGhostShipClues(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v === 'string' && VALID_GHOST_SHIP_CLUE_IDS.has(v)) {
      seen.add(v);
    }
  }
  return Array.from(seen);
}

function sanitizeGhostShipTestimonies(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v === 'string' && VALID_GHOST_SHIP_TESTIMONY_IDS.has(v)) {
      seen.add(v);
    }
  }
  return Array.from(seen);
}

function sanitizeGhostShipMinigames(raw: unknown): GhostShipMinigameKey[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<GhostShipMinigameKey>();
  for (const v of raw) {
    if (isValidMinigameKey(v)) {
      seen.add(v);
    }
  }
  return Array.from(seen);
}

function sanitizeGhostShipClearCount(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
}

const hasOwnTrue = (obj: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(obj, key) &&
  (obj as Record<string, unknown>)[key] === true;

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
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ...DEFAULT_GHOST_SHIP_SAVE,
        discoveredClues: [],
        collectedTestimonies: [],
        completedMinigames: [],
      };
    }

    const cleared = hasOwnTrue(parsed, 'cleared');
    const isV2 = parsed.saveVersion === CURRENT_SAVE_VERSION;
    const completedMinigames: GhostShipMinigameKey[] =
      !isV2 && !cleared
        ? []
        : cleared && !isV2
          ? ['ghost_helm_wheel', 'ghost_astrolabe_dial']
          : sanitizeGhostShipMinigames(parsed.completedMinigames);

    // Migrate legacy v1 mid-run saves cleanly so players experience the new 5-Act thriller
    // without skipping the two interactive mini-games, while preserving clear & reward status.
    const discoveredClues = isV2 || cleared ? sanitizeGhostShipClues(parsed.discoveredClues) : [];
    const collectedTestimonies =
      isV2 || cleared ? sanitizeGhostShipTestimonies(parsed.collectedTestimonies) : [];

    // Reconcile paired minigame clues so a completed minigame is never orphaned without its clue.
    if (
      completedMinigames.includes('ghost_helm_wheel') &&
      !discoveredClues.includes('wheel_notch_clue')
    ) {
      discoveredClues.push('wheel_notch_clue');
    }
    if (
      completedMinigames.includes('ghost_astrolabe_dial') &&
      !discoveredClues.includes('star_chart_pin')
    ) {
      discoveredClues.push('star_chart_pin');
    }

    return {
      saveVersion: CURRENT_SAVE_VERSION,
      cleared,
      rewardClaimed: hasOwnTrue(parsed, 'rewardClaimed'),
      discoveredClues,
      collectedTestimonies,
      completedMinigames,
      clearCount: sanitizeGhostShipClearCount(parsed.clearCount),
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

export function trySaveGhostShipSave(next: GhostShipSave): {
  save: GhostShipSave;
  persisted: boolean;
} {
  const src =
    next && typeof next === 'object' && !Array.isArray(next)
      ? next
      : DEFAULT_GHOST_SHIP_SAVE;
  const stamped: GhostShipSave = {
    saveVersion: CURRENT_SAVE_VERSION,
    cleared: hasOwnTrue(src, 'cleared'),
    rewardClaimed: hasOwnTrue(src, 'rewardClaimed'),
    discoveredClues: sanitizeGhostShipClues(src.discoveredClues),
    collectedTestimonies: sanitizeGhostShipTestimonies(src.collectedTestimonies),
    completedMinigames: sanitizeGhostShipMinigames(src.completedMinigames),
    clearCount: sanitizeGhostShipClearCount(src.clearCount),
  };
  try {
    localStorage.setItem(GHOST_SHIP_SAVE_KEY, JSON.stringify(stamped));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:ghost-ship-changed'));
      } catch {
        // Ignore post-write event dispatch errors
      }
    }
    return { save: stamped, persisted: true };
  } catch {
    return { save: stamped, persisted: false };
  }
}

export function saveGhostShipSave(next: GhostShipSave): GhostShipSave {
  return trySaveGhostShipSave(next).save;
}

export function isGhostShipCleared(): boolean {
  return loadGhostShipSave().cleared;
}

export function recordGhostShipClue(clueId: string): GhostShipSave {
  const cur = loadGhostShipSave();
  if (typeof clueId !== 'string' || !VALID_GHOST_SHIP_CLUE_IDS.has(clueId)) return cur;
  if (cur.discoveredClues.includes(clueId)) return cur;
  return saveGhostShipSave({
    ...cur,
    discoveredClues: [...cur.discoveredClues, clueId],
  });
}

export function recordGhostShipTestimony(testimonyId: string): GhostShipSave {
  const cur = loadGhostShipSave();
  if (typeof testimonyId !== 'string' || !VALID_GHOST_SHIP_TESTIMONY_IDS.has(testimonyId)) {
    return cur;
  }
  if (cur.collectedTestimonies.includes(testimonyId)) return cur;
  return saveGhostShipSave({
    ...cur,
    collectedTestimonies: [...cur.collectedTestimonies, testimonyId],
  });
}

const GHOST_SHIP_MINIGAME_PAIRED_CLUES: Readonly<Record<GhostShipMinigameKey, string>> = {
  ghost_helm_wheel: 'wheel_notch_clue',
  ghost_astrolabe_dial: 'star_chart_pin',
};

export function recordGhostShipMinigame(gameId: GhostShipMinigameKey): GhostShipSave {
  const cur = loadGhostShipSave();
  if (!isValidMinigameKey(gameId)) return cur;
  const prev = cur.completedMinigames ?? [];
  if (prev.includes(gameId)) return cur;
  return saveGhostShipSave({
    ...cur,
    completedMinigames: [...prev, gameId],
  });
}

export function recordGhostShipMinigameWithClue(
  minigameId: string,
  clueId?: string,
): GhostShipSave {
  const cur = loadGhostShipSave();
  const validGame = isValidMinigameKey(minigameId) ? minigameId : null;
  const resolvedClue =
    typeof clueId === 'string' && VALID_GHOST_SHIP_CLUE_IDS.has(clueId)
      ? clueId
      : validGame
        ? GHOST_SHIP_MINIGAME_PAIRED_CLUES[validGame]
        : null;
  if (!validGame && !resolvedClue) return cur;

  const prevGames = cur.completedMinigames ?? [];
  const nextGames =
    validGame && !prevGames.includes(validGame) ? [...prevGames, validGame] : prevGames;
  const nextClues =
    resolvedClue && !cur.discoveredClues.includes(resolvedClue)
      ? [...cur.discoveredClues, resolvedClue]
      : cur.discoveredClues;

  if (nextGames === prevGames && nextClues === cur.discoveredClues) {
    return cur;
  }

  return saveGhostShipSave({
    ...cur,
    completedMinigames: nextGames,
    discoveredClues: nextClues,
  });
}

export function recordGhostShipClear(): {
  save: GhostShipSave;
  isFirstClear: boolean;
  persisted: boolean;
} {
  const cur = loadGhostShipSave();
  const wouldBeFirstClear = !cur.rewardClaimed;
  const { save: saved, persisted } = trySaveGhostShipSave({
    ...cur,
    cleared: true,
    rewardClaimed: true,
    discoveredClues: GHOST_SHIP_CLUES.map((c) => c.id),
    completedMinigames: ['ghost_helm_wheel', 'ghost_astrolabe_dial'],
    clearCount: cur.clearCount + 1,
  });
  return {
    save: persisted ? saved : cur,
    isFirstClear: persisted && wouldBeFirstClear,
    persisted,
  };
}

// ============================================================================
// Spoiler-Free Lobby Metadata & Crew Roster (ZERO SPOILERS!)
// ============================================================================

export const GHOST_SHIP_LOBBY_META = {
  title: '星潮幽灵船 · 珍珠罗盘航海录',
  subtitle: '五幕深海悬疑推理剧场 · 双实感航海机关互动',
  premise:
    '三十年前，满载珊瑚群岛镇海重宝「珍珠星盘」的三桅快船「星潮号」，在一场突如其来的剧烈哗变中撞毁于魔鬼暗礁，连同整船海员消失在无尽海雾里。今夜新月涨潮，它的幽蓝残帆悄然抛锚在珊瑚珍珠岛外——那位背负诅咒的虎鲸船长，至今仍死死守在卡死的黄铜舵轮前，等待一名局外人登上五层舱室，查清那夜沉船的真正元凶。',
  tags: ['五幕航海悬疑剧场','双实感机关互动','双反转推理','首通 +200 蜜罐币'],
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
    emoji:'◆',
    title: '破界归位的星潮方向舵',
    tag: 'helm',
    tagLabel:'第三幕 · 冥海现形',
    inscription: '「舵柄暗刻：真正的避礁航向为南偏西 S 24°——掰断死舵之刻，鬼雾结界尽裂，亡潮现形！」',
    summary: '被鬼雾锁死三十年的黄铜大舵轮在你手下挣脱铁锁，撕开鬼雾结界，露出笼罩幽暗冥海的百船幽灵舰队。',
    voyageNote: '「星潮号」认出的归航角正是大副赤尾拼死捍卫的方位——鬼雾背后绝非普通海难，而是真正的亡潮冥海！',
  },
  {
    id: 'torn_logbook_clue',
    index: 2,
    deckId: 'captain_cabin',
    deckLabel: '甲板二 · 船长油灯密室',
    emoji:'◆',
    title: '撕裂的火漆航海日志',
    tag: 'logbook',
    tagLabel:'第二幕 · 伪造航单',
    inscription: '「九月廿四夜批注：航线页火漆曾被热刀撬开重封，N 12° 魔鬼暗礁坐标泛着腥冷血盐潮气。」',
    summary: '书案上摊开的皮面航海日志遭到暴力撕扯，残页边缘留着港口公会双鱼火漆蜡屑与渗血的篡改航向。',
    voyageNote: '无论船长墨潮还是大副赤尾都没有改航线——出港前夜，港口特使故意将整艘船引向魔鬼暗礁祭坛！',
  },
  {
    id: 'coral_bottle_clue',
    index: 3,
    deckId: 'captain_cabin',
    deckLabel: '甲板二 · 船长油灯密室',
    emoji:'◆',
    title: '焦黑的亡潮冥海血契',
    tag: 'bottle',
    tagLabel:'第二幕 · 海契献祭',
    inscription: '「血契残片：明面为三倍沉船保单，底层血盐真文却写着——『献星潮满船生魂予亡潮冥海，换公会商路百年无浪』！」',
    summary: '古董海箱暗格的珊瑚玻璃瓶里，半张烧焦的沉船保单背面赫然浮现以腥红血盐书写的古老冥海献祭契约。',
    voyageNote: '反转一：骗保只是掩人耳目的假账！港口特使真正签下的，是把全船海员献祭给亡潮冥海的真实灵异血契！',
  },
  {
    id: 'star_chart_pin',
    index: 4,
    deckId: 'chart_room',
    deckLabel: '甲板三 · 星图导航观测舱',
    emoji:'◆',
    title: '血蚀归位的南十字星盘',
    tag: 'astrolabe',
    tagLabel:'第四幕 · 血蚀解码',
    inscription: '「血蚀星码：三道金环齐指血月天顶时，底舱水密暗库的血盐封印将应声崩解。」',
    summary: '观测舱巨型黄铜星盘三环归位，穹顶投下赤红血蚀星图，还原了赤尾在灌水底舱中孤身抵挡冥海铁链的时刻。',
    voyageNote: '领航员星羽证实：特使在底舱点亮了冥海引魂阵，赤尾藏好珍珠星核后，用星盘天顶锁死了深渊通道。',
  },
  {
    id: 'pearl_ship_bell',
    index: 5,
    deckId: 'cargo_hold',
    deckLabel: '甲板四 · 底层橡木货舱',
    emoji:'◆',
    title: '血盐反锁的水密门与铜铃',
    tag: 'bell',
    tagLabel:'第四幕 · 以魂押契',
    inscription: '「水密门内壁刻满深深的红狐爪痕与血盐反契——赤尾以己魂独押冥海，挡住百船亡灵铁链！」',
    summary: '水手长铁锚守着珍珠铜铃与变形的水密铁门，门板内侧血淋淋的爪痕与代签反契彻底粉碎了叛徒冤案。',
    voyageNote: '反转二：冥海铁链涌入船舱欲吞噬全员神智时，赤尾从内反锁铁门、咬破虎口代全船签下三十年魂契独自镇潮！',
  },
  {
    id: 'pearl_compass_core',
    index: 6,
    deckId: 'compass_vault',
    deckLabel: '甲板五 · 船底珍珠罗盘祭台',
    emoji:'◆',
    title: '珍珠星核与冥海血契原卷',
    tag: 'pearl_core',
    tagLabel:'第五幕 · 撕契破晓',
    inscription: '「司潮铁证：防水铜匣内封存着亡潮血契原卷、特使双鱼印戒，以及令冥海退潮的珍珠星核。」',
    summary: '透明水下祭台中央，司潮古灵潮音守着珍珠星核与血契原卷——当年背约潜逃的恶徒特使反遭冥海铁链拖入深渊！',
    voyageNote: '海契作废，百船亡灵舰队鸣灯散去。三十年的怨恨与血潮诅咒灰飞烟灭，星潮号迎着珊瑚朝霞破晓启航！',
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
    testimony: '「三十年前舵盘被强行掰偏、船壳撕裂的巨响，我每晚都要重听一遍！可若那片血雾里真藏着亡灵舰队……我究竟错怪了谁？」',
  },
  {
    id: 'testimony_chiwei',
    actorId: 'chiwei',
    name: '赤尾',
    role: '红狐大副',
    deckLabel: '甲板二 · 船长油灯密室',
    species: 'red_fox_mate',
    bio: '生着白尖赤尾、眼神锐利如刀的红狐大副。常年独自守在摇曳的常平油灯下翻检旧海图，对船长的斥责从不辩白半句。',
    testimony: '「骗保只是写给活人看的假账。要是老头子连血盐海契和门外的百艘幽灵船都看不穿，那我这三十年白替他顶债了。」',
  },
  {
    id: 'testimony_xingyu',
    actorId: 'xingyu',
    name: '星羽',
    role: '雪鸮领航员',
    deckLabel: '甲板三 · 星图导航观测舱',
    species: 'snowy_owl_navigator',
    bio: '通体雪羽点缀星斑的沉静雪鸮领航员，终日守在巨型黄铜星盘与穹顶星图之间，似乎记着某段不敢轻易吐露的旧夜记录。',
    testimony: '「撞礁前七分钟，血月照进观测舱，传声管里响起的是铁链拖曳声与赤尾敲出的天顶封印码——他一人挡住了整片亡潮！」',
  },
  {
    id: 'testimony_tiemao',
    actorId: 'tiemao',
    name: '铁锚',
    role: '棕熊水手长',
    deckLabel: '甲板四 · 底层橡木货舱',
    species: 'brown_bear_bosun',
    bio: '身着海魂条纹毛衣的厚实棕熊水手长，默默看守着橡木货舱与那扇三十年来再未开启过的底层水密铁门。',
    testimony: '「赤尾把冥海魂税砍掉九成、自己关进血水底舱扛铁链，临锁门还冲我吼：『让老头子恨我一辈子，总比跟我一块儿给冥海打工强！』」',
  },
  {
    id: 'testimony_chaoyin',
    actorId: 'chaoyin',
    name: '潮音',
    role: '银海豹守护灵',
    deckLabel: '甲板五 · 船底珍珠罗盘祭台',
    species: 'silver_seal_spirit',
    bio: '泛着月光银晕的神秘海豹守护灵，栖息于星潮号水下透明玻璃船底，聆听着深海暗流中沉淀了三十年的回声。',
    testimony: '「冥海有律，背契者必受反噬。那名企图私吞星核的港口特使早被血链拖成了幽灵舰船首像，而血契原卷一直在等真正能撕毁它的人。」',
  },
];

const VALID_GHOST_SHIP_CLUE_IDS: ReadonlySet<string> = new Set(
  GHOST_SHIP_CLUES.map((c) => c.id)
);
const VALID_GHOST_SHIP_TESTIMONY_IDS: ReadonlySet<string> = new Set(
  GHOST_SHIP_CREW_RECORDS.map((c) => c.id)
);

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
        hint:'沉海铁证与珍珠星核已全数汇聚！点击右下角按钮，见证全员和解与「破晓星潮启航」大结局！',
      };
    }
    if (deckId !== 'compass_vault') {
      return {
        act: 5,
        pill: '第 5/5 幕 · 撕契破晓',
        title: '冥海血契原卷与全员破晓启航',
        hint:'血盐水密暗库已洞开！立刻步入「甲板五 · 船底珍珠罗盘祭台」，向司潮古灵揭晓亡潮血契原卷！',
        recommendedDeck: 'compass_vault',
        recommendedCta:'步入船底珍珠祭台 →',
      };
    }
    return {
      act: 5,
      pill: '第 5/5 幕 · 撕契破晓',
      title: '冥海血契原卷与全员破晓启航',
      hint:'轻触中央祭台的「珍珠星核与冥海血契原卷」，当众撕毁三十年亡潮诅咒！',
    };
  }

  // Act 4: Astrolabe Alignment & Cargo Hold Investigation
  if (helmCalibrated) {
    if (!astrolabeAligned && !hasBell) {
      if (deckId === 'quarterdeck' || deckId === 'captain_cabin') {
        return {
          act: 4,
          pill: '第 4/5 幕 · 血蚀星盘与底舱',
          title: '星盘三环归位 · 探寻底舱水密铁门真相',
          hint:'鬼雾结界已破，亡灵舰队现形！前往「甲板三 · 星图观测舱」校准黄铜星盘，并探查「甲板四 · 底层货舱」水密铁门！',
          recommendedDeck: 'chart_room',
          recommendedCta:'前往星图观测舱 →',
        };
      }
      return {
        act: 4,
        pill: '第 4/5 幕 · 血蚀星盘与底舱',
        title: '星盘三环归位 · 探寻底舱水密铁门真相',
        hint:
          deckId === 'chart_room'
            ?'点击「黄铜星盘」手转三道金环归位血蚀天顶，解锁通往船底暗库的暗码！'
            :'查验货舱「水密铁门与铜铃」，向水手长铁锚问出沉船最后三分钟的真相！',
      };
    }
    if (!astrolabeAligned) {
      return {
        act: 4,
        pill: '第 4/5 幕 · 血蚀星盘与底舱',
        title: '星盘三环归位 · 探寻底舱水密铁门真相',
        hint:
          deckId === 'chart_room'
            ?'底舱水密门的真相已浮出水面！立刻点击「黄铜星盘」对齐三道金环，开启船底珍珠祭台！'
            :'底舱水密门的秘密已查明！前往「甲板三 · 星图观测舱」手转黄铜星盘对齐天顶，解锁船底暗库！',
        recommendedDeck: deckId !== 'chart_room' ? 'chart_room' : undefined,
        recommendedCta: deckId !=='chart_room'?'前往观测舱校准星盘 →': undefined,
      };
    }
    return {
      act: 4,
      pill: '第 4/5 幕 · 血蚀星盘与底舱',
      title: '星盘三环归位 · 探寻底舱水密铁门真相',
      hint:
        deckId === 'cargo_hold'
          ?'血蚀星盘三环已对齐！查验货舱「水密铁门与铜铃」，听铁锚讲述沉船最后三分钟的真相！'
          :'血盐暗码已解开！前往「甲板四 · 底层橡木货舱」查验水密隔门与铜铃，开启船底祭台！',
      recommendedDeck: deckId !== 'cargo_hold' ? 'cargo_hold' : undefined,
      recommendedCta: deckId !=='cargo_hold'?'前往底层橡木货舱 →': undefined,
    };
  }

  // Act 3: Turn the Brass Ship Helm to Break the Mist-Loop
  if (act2Done) {
    return {
      act: 3,
      pill: '第 3/5 幕 · 强扳亡潮舵轮',
      title: '手划星潮舵 · 撕裂鬼雾结界',
      hint:
        deckId === 'quarterdeck'
          ?'亡潮血契暗谋已掌握！立刻点击主甲板「锁死的黄铜方向舵」，亲手扳转舵轮撕碎三十年鬼雾！'
          :'血契阴谋浮出水面！返回「甲板一 · 星潮主甲板」手划转动黄铜方向舵，证明 S 24° 才是真航线！',
      recommendedDeck: deckId !== 'quarterdeck' ? 'quarterdeck' : undefined,
      recommendedCta: deckId !=='quarterdeck'?'返回主甲板转动舵轮 →': undefined,
    };
  }

  // Act 2: Captain's Cabin Forgery & Sea-Pact
  if (!inIntro && (visitedCabin || hasLogbook || hasBottle)) {
    if (!hasLogbook) {
      return {
        act: 2,
        pill: '第 2/5 幕 · 密室血蜡',
        title: '船长室密信与暗礁阴谋',
        hint:
          deckId === 'captain_cabin'
            ?'翻查油灯书案上「撕裂的火漆航海日志」，核对魔鬼暗礁航向的笔迹与蜡封！'
            :'前往「甲板二 · 船长油灯密室」查验被撕毁的航海日志与古董海箱，戳穿沉船阴谋！',
        recommendedDeck: deckId !== 'captain_cabin' ? 'captain_cabin' : undefined,
        recommendedCta: deckId !=='captain_cabin'?'前往船长油灯密室 →': undefined,
      };
    }
    return {
      act: 2,
      pill: '第 2/5 幕 · 密室血蜡',
      title: '船长室密信与暗礁阴谋',
      hint:
        deckId === 'captain_cabin'
          ?'伪造火漆已现！打开古董海箱里的「珊瑚火漆瓶信」，揪出蓄意沉船背后的真正黑手！'
          :'返回「甲板二 · 船长油灯密室」开启珊瑚火漆瓶信，查清魔鬼暗礁海难的真正动机！',
      recommendedDeck: deckId !== 'captain_cabin' ? 'captain_cabin' : undefined,
      recommendedCta: deckId !=='captain_cabin'?'返回船长密室查密信 →': undefined,
    };
  }

  // Act 1: Phantom Sails & Cursed Helm Confrontation
  return {
    act: 1,
    pill: '第 1/5 幕 · 幽帆靠岸',
    title: '幽帆靠岸与断舵诅咒',
    hint:'主甲板剑拔弩张！可先查探锁死的黄铜舵轮或询问船长墨潮，随后向右步入「甲板二 · 船长油灯密室」查清真相！',
    recommendedDeck: 'captain_cabin',
    recommendedCta:'步入船长油灯密室 →',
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
    text: '墨潮船长，别再被仇恨蒙眼了！伪造火漆与烧焦保单背面还藏着血盐真文——港口特使把全船当成「亡潮活祭」卖给了冥海！',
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
    text: '什么……三倍保单下面压着「亡潮冥海血契」？！不可能！可若是如此，那夜拼死想把船掰离祭礁的……难道真的是赤尾？！',
    actions: [{ actorId: 'mochao', facing: 'left', pose: 'idle', emote: 'sweat' }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '仿佛血契的真名被当众道破，甲板四周的海雾骤然翻涌出刺骨铁腥，冰封三十年的黄铜方向舵发出濒临崩裂的尖啸！',
    stageCue: 'starlight_sail',
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '整片海域的潮汐在往反方向倒吸！墨潮船长退后——现在由我亲手扳动星潮方向舵，强行撕开这层鬼雾死循环！',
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
    text: '咔嚓——！断舵铁锁轰然崩裂，厚重海雾被长风硬生生劈开，锈蚀铁链从桅杆垂落——星海竟在眼前显露出真正的【亡潮冥海】！',
    actions: [
      { actorId: 'player', moveToX: 274, facing: 'right', hop: true },
      { actorId: 'mochao', moveToX: 406, facing: 'left', pose: 'shock_jump', emote: 'shock', hop: true },
    ],
    stageCue: 'barnacle_chime',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '整艘船猛地侧倾半尺，木门接连撞开——大副赤尾、领航员星羽与水手长铁锚顶着猩红海风冲上甲板，身后铁链哗啦作响！',
    actions: [
      { actorId: 'chiwei', show: true, moveToX: 162, facing: 'right', pose: 'idle', emote: 'shock' },
      { actorId: 'xingyu', show: true, moveToX: 492, facing: 'left', pose: 'idle', emote: 'shock' },
      { actorId: 'tiemao', show: true, moveToX: 554, facing: 'left', pose: 'wave', emote: 'sparkle', hop: true },
    ],
    sfxCue: 'door',
  },
  {
    speakerId: 'tiemao',
    speakerName: '铁锚',
    text: '三百年了，头一回有活人把星潮舵打反还能把冥海暗礁刮出个侧方停车位来——连海底那群泡发了的老海鬼都看懵了！',
    actions: [{ actorId: 'tiemao', moveToX: 530, facing: 'left', pose: 'wave', emote: 'sparkle', hop: true }],
    sfxCue: 'click',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '……铁锚，闭嘴看船舷外！血蚀撕开鬼雾后露出来的根本不是珊瑚岛——是整支飘在冥海里的『无声亡灵舰队』！一百零八艘沉船的死灯全朝咱们亮起来了！',
    actions: [{ actorId: 'xingyu', moveToX: 468, facing: 'left', pose: 'shock_jump', emote: 'shock', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '一百零八艘无帆黑船……舷窗里全是列队站立的溺水船员？！老天，那不是海市蜃楼——这是真正的「亡潮冥海」！',
    actions: [{ actorId: 'mochao', moveToX: 376, facing: 'left', pose: 'idle', emote: 'sweat' }],
    stageCue: 'starlight_sail',
  },
  {
    speakerId: 'chiwei',
    speakerName: '赤尾',
    text: '呵，三十年了，船长你总算发现自己脚底没影子了。公会那份骗保单只是哄活人的假账，真正把咱们钉死在血海里的，是特使签下的『亡潮血契』。',
    actions: [
      { actorId: 'chiwei', moveToX: 186, facing: 'right', emote: 'none' },
    ],
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '……赤尾。你早知道外头围着整支亡灵舰队？可既然如此，那夜撞礁之后你为什么冲进底舱、从里面死死反锁了水密门？！',
    actions: [
      { actorId: 'mochao', facing: 'left', emote: 'heartbreak' },
      { actorId: 'player', facing: 'left' },
    ],
    sfxCue: 'click',
  },
  {
    speakerId: 'tiemao',
    speakerName: '铁锚',
    text: '赤尾你这嘴硬的狐狸精！外头百艘亡灵船都贴脸了还帮老头子瞒着？！活人小哥，趁你鞋底还没长出冥海藤壶，赶紧跟我俩往下查，不然下回阴间海事局年审你得领亡灵水手证！',
    actions: [{ actorId: 'tiemao', facing: 'left', emote: 'anger', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '血月照进了星图观测舱，巨型黄铜星盘的「血蚀锁」松动了！快去「甲板三 · 星图观测舱」校准三环，再去「甲板四 · 底层货舱」看清那扇水密门！',
    actions: [
      { actorId: 'xingyu', pose: 'wave', emote: 'sparkle' },
      { actorId: 'player', facing: 'right', hop: true },
    ],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '鬼雾结界彻底撕开了——外面竟真有百艘亡灵舰队虎视眈眈！立刻去「星图观测舱」校准血蚀星盘，再去「底层货舱」揭开赤尾反锁水密门的真相！',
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
    text: '听见齿轮清脆的咬合声了吗？鬼雾结界撕开后，星盘的青铜卡榫连同血盐霜一起松开了！',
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
    text: '等等，星盘刻度背面是用染血的扳手硬刻出的星码——「外、中、内三环归零，珍珠缺口齐指血蚀天顶」！',
    actions: [{ actorId: 'player', hop: true }],
    sfxCue: 'paper',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '那是撞礁当夜，冥海血链爬进底舱时，赤尾隔着传声管拼死敲给我的封印码！他把珍珠星核推进了船底祭台，死活不肯交给亡潮！',
    actions: [{ actorId: 'xingyu', pose: 'shock_jump', emote: 'heartbreak' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '我明白了！现在就亲手转动三道黄铜金环，令珍珠缺口齐指天顶，彻底解开赤尾压在血蚀星图下的最后秘密！',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
    sfxCue: 'sparkle',
  },
];

export const ASTROLABE_ALIGNED_BEATS: GhostShipStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '铿——！外、中、内三道黄金星环严丝合缝地咬合天顶，穹顶骤然投下一幅猩红与银蓝交织的【血蚀冥海星图】！',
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
    text: '血蚀星图显影了！快看星盘弹出的青铜刻片——那夜根本不是单纯撞礁，是潜伏在底舱的港口特使亲手点亮了『冥海引魂阵』！',
    actions: [{ actorId: 'xingyu', facing: 'left', emote: 'shock' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '什么？！特使一边企图盗走「珍珠星核」，一边在船底召唤亡灵舰队的铁链，想把整艘星潮号活祭给亡潮冥海？！',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '没错！赤尾一个人冲进底舱打翻了引魂灯、夺回珍珠星核锁进祭台——可百艘亡灵船的黑色铁链已经顺着裂缝爬进了货舱！',
    actions: [{ actorId: 'xingyu', facing: 'left', emote: 'heartbreak' }],
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '冥海契约一旦发动，除非有一名高位海员自愿顶契封门，否则全船神智都会沦为无魂溺鬼……赤尾他从里面反锁了铁门！',
    actions: [{ actorId: 'xingyu', facing: 'left', pose: 'idle', emote: 'heartbreak' }],
    sfxCue: 'click',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '他不是逃跑的叛徒，而是孤身一人替全船抗住亡潮冥海的镇海者！现在，血蚀星盘已经解锁了底舱的血盐暗码！',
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
    text: '血蚀星盘的共鸣与珍珠铜铃三声清响同时震彻龙骨——缠绕水密铁门三十年的血盐铁链寸寸崩断，厚重舱门轰然滑开！',
    actions: [{ actorId: 'player', hop: true }],
    stageCue: 'barnacle_chime',
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '亡潮血契、破界舵轮、血蚀星盘、以魂押契的水密铁门……三十年前那场惊悚海难的真相终于全部拼齐！',
    actions: [{ actorId: 'player', hop: true }],
    stageCue: 'barnacle_chime',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '幽蓝磷光与深海暗流顺着弧形玻璃舷梯涌出，「甲板五 · 船底珍珠罗盘祭台」终于向闯入亡潮的活人敞开！',
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '铁锚说司潮古灵「潮音」一直在水下祭台守着珍珠星核与血契原卷——快下去当众撕毁这份黑心海契！',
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
        emoji:'◆',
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
        emoji:'◆',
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
    subtitle: '摇曳常平油灯 · 撕裂火漆日志与古董海箱',
    ambientHint:
      '暖金色的黄铜常平油灯在海风中晃动，红狐大副赤尾正冷眼守在书案与古董海箱旁。查验日志与海箱中的封缄玻璃瓶，追查沉船真相！',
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
        emoji:'◆',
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
        emoji:'◆',
        label: '古董海箱珊瑚密封瓶',
        shortHint: '拔开古董海箱暗格中封着珊瑚软木塞的玻璃瓶，检视烧焦密信',
        clueId: 'coral_bottle_clue',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '瓶子里塞着半张焦黑羊皮纸！正面印着「星潮号三倍船价海难保单」——等等，油灯一照，背面竟渗出猩红血盐字迹！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'lantern_sway',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '这根本不只是骗保！血盐真文赫然写着——「以星潮号满船生魂献祭亡潮冥海，换港口公会商队百年风平浪静，珍珠星核由特使截收」！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'chiwei',
            speakerName: '赤尾',
            text: '背后发凉了吧？海难骗保不过是给活人看的假账，港口特使真正签下的，是一份会引来真亡潮的『冥海血契』！',
            actions: [{ actorId: 'chiwei', moveToX: 416, facing: 'left', pose: 'hold_envelope', emote: 'anger' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来三十年前根本没有大副哗变！你拼死把舵掰向 S 24° 是为了冲出献祭暗礁，这份血契残卷就是你从特使手里夺下来的！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'chiwei',
            speakerName: '赤尾',
            text: '别高兴太早。单凭两张残纸，墨潮那老顽固还是会把一切当成我编的鬼话——除非你回主甲板，亲手扳动那柄被血雾冻死的黄铜舵轮！',
            actions: [{ actorId: 'chiwei', moveToX: 452, facing: 'left', pose: 'idle', emote: 'idea' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '只要亲手把星潮舵扳回 S 24°，鬼雾背后藏着什么都会原形毕露！立刻返回「甲板一 · 星潮主甲板」转动方向舵！',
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
        emoji:'◆',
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
        emoji:'◆',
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
        emoji:'◆',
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
    subtitle: '变形水密铁门 · 荧光蓝藤壶与古旧船钟',
    ambientHint:
      '荧光蓝藤壶映照着变形的底层水密隔舱，棕熊水手长铁锚正守在残破铜铃旁。查清铁门内侧的异常痕迹，拼出沉船最后三分钟的真相！',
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
        emoji:'◆',
        label: '水密铁门与珍珠铜铃',
        shortHint: '勘验变形的水密隔门与悬挂铜铃，探明沉船最后三分钟究竟发生了什么',
        clueId: 'pearl_ship_bell',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '天哪……这扇底层水密铁门不仅是从「里面」用铁棍卡死的，门板内侧还刻着五道渗血红狐爪痕与一行『代签血盐反契』！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'barnacle_chime',
            sfxCue: 'chime',
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '……老船长骂了三十年，说赤尾是抢了罗盘躲进底舱锁门保命的叛徒。哼，放他娘的海带屁！',
            actions: [{ actorId: 'tiemao', moveToX: 382, facing: 'left', pose: 'shock_jump', emote: 'anger', hop: true }],
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '撞礁那夜底舱裂口里涌进来的不只是海水，是亡灵舰队密密麻麻的索魂黑链！赤尾打跑盗宝特使、把珍珠星核推进祭台后，一把把我踹出了铁门——',
            actions: [{ actorId: 'tiemao', facing: 'left', pose: 'idle', emote: 'heartbreak' }],
            stageCue: 'barnacle_chime',
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '他咬破自己爪子，在血水灌顶的铁门内侧改写了冥海血契——以大副一人之魂独押亡潮三十年！硬是替船长和咱们保住了神智，没变成外头那种无魂溺鬼！',
            actions: [{ actorId: 'tiemao', facing: 'left', emote: 'heartbreak', hop: true }],
            sfxCue: 'door',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '他不仅把自己关死在灌水的底舱，还用自己的魂替全船和整座珊瑚岛挡了三十年亡潮铁链……却甘愿背着叛徒的骂名一言不发！',
            actions: [{ actorId: 'player', hop: true }],
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '铛、铛、铛——！我敲响这口珍珠铜铃！只要血蚀星盘三环归位、上层五条铁证齐聚，船底珍珠祭台的血盐封印就会彻底崩开！',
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
        emoji:'◆',
        label: '询问 · 铁锚',
        shortHint: '听棕熊水手长铁锚说出赤尾沉船前隔着铁门喊出的最后一句话',
        testimonyId: 'testimony_tiemao',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '铁锚大哥，既然你亲眼看见赤尾咬破手掌改写血契救了全船，为什么三十年来一直瞒着墨潮船长？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '我当了半辈子水手长，头一回见大副跟冥海讨价还价还敢砍掉九成魂税的！他隔着灌满血水的铁门，逼我发过毒誓——',
            actions: [{ actorId: 'tiemao', facing: 'left', emote: 'heartbreak' }],
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '「把老头子绑稳了！冥海要是来催债，就说大副替全船签了三十年永久分期——让他恨我一辈子，总比背着我的血活在自责里轻松！」',
            actions: [{ actorId: 'tiemao', moveToX: 392, facing: 'left', pose: 'shock_jump', emote: 'heartbreak', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '……嘴上说着最桀骜的玩笑，背地里却替最好的老伙计独自扛了三十年亡潮铁链！',
            actions: [{ actorId: 'player', hop: true }],
          },
          {
            speakerId: 'tiemao',
            speakerName: '铁锚',
            text: '我发誓不向船长开口，可我没发誓不告诉你这闯进冥海的活人小侦探！快打开水密祭台，把那份黑心血契连根撕了！',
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
        emoji:'◆',
        label: '珍珠星核与沉海铁证',
        shortHint: '启封祭台中的珍珠星核与公会特使认罪账册，触发第五幕破晓大结局！',
        clueId: 'pearl_compass_core',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '水密祭台的玻璃罩缓缓升起！里面不仅安放着流光溢彩的「珍珠星核」，旁边还压着一只不断渗出冷雾的防水铜匣！',
            actions: [{ actorId: 'player', moveToX: 256, facing: 'right', hop: true }],
            stageCue: 'compass_reunite',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'chaoyin',
            speakerName: '潮音',
            text: '我是司掌此海契约的古灵潮音。铜匣里封存的正是那夜的「亡潮血契原卷」——上面不仅有港口特使献祭全船的血押，还记着冥海对他降下的反噬裁决！',
            actions: [{ actorId: 'chaoyin', moveToX: 398, facing: 'left', pose: 'hold_envelope', emote: 'sparkle' }],
            stageCue: 'compass_reunite',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '反噬裁决？！匣子里居然还有特使那枚裂成两半的双鱼血印戒，以及赤尾沉入暗库前塞进去的红狐大副徽章！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'chaoyin',
            speakerName: '潮音',
            text: '欺诈缔契者，必遭亡潮反噬。三十年期满之夜，所有真相都已齐备——听，船长与船员们正踏过玻璃舷梯走下来！',
            actions: [{ actorId: 'chaoyin', pose: 'wave', emote: 'sparkle', hop: true }],
            sfxCue: 'door',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '是时候当着整片亡潮冥海的面宣读裁决、洗清赤尾三十年的冤屈，让「星潮号」与百船亡灵一齐迎来破晓了！',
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
        emoji:'◆',
        label: '询问 · 潮音',
        shortHint: '向守在水下玻璃祭台的司潮古灵潮音打听亡潮血契原卷的来历',
        testimonyId: 'testimony_chaoyin',
        beats: [
          {
            speakerId: 'chaoyin',
            speakerName: '潮音',
            text: '欢迎踏入水下珍珠祭台，撕开鬼雾结界的活人旅者。隔着这层玻璃，你能看见珊瑚礁外静静列阵的一百零八艘黑影吗？',
            actions: [{ actorId: 'chaoyin', facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '潮音守护灵，当年赤尾把珍珠星核锁进祭台之后，那名签下亡潮血契的港口特使后来怎么样了？',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
          },
          {
            speakerId: 'chaoyin',
            speakerName: '潮音',
            text: '他自以为骗过了活人与冥海，划着救生艇狞笑逃走——却因篡改祭品、违背海律，被亡潮铁链活生生拖入礁沟，化作了幽灵舰队最前方哭嚎的船首像！',
            actions: [{ actorId: 'chaoyin', moveToX: 412, facing: 'left', emote: 'idea' }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '好个现世报！而这份漂进祭台的血契原卷，正是能让司潮古灵当众宣告血契无效、解放全船的终极铁证！',
            actions: [{ actorId: 'player', hop: true }],
          },
          {
            speakerId: 'chaoyin',
            speakerName: '潮音',
            text: '正是如此。去轻触祭台中央的「珍珠星核与冥海血契原卷」吧，让错失了三十年的真相与和解，撕碎血月迎来破晓。',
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
    text: '珍珠星核泛起温润银辉，透明玻璃船底之外，一百零八艘幽灵舰队的惨白舷灯悄然围拢——星潮号全员齐聚水下珍珠祭台！',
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
    text: '诸位请看这卷「亡潮血契原卷」——三十年前，港口特使以欺诈签契将你们献祭冥海，却在逃命时遭海律反噬，化作了船外幽灵舰队的哭嚎船首像！',
    actions: [{ actorId: 'chaoyin', moveToX: 376, facing: 'left', pose: 'hold_envelope', emote: 'sparkle', hop: true }],
    stageCue: 'compass_reunite',
    sfxCue: 'paper',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '不仅如此，墨潮船长！货舱水密门内侧刻着赤尾咬破爪子签下的血盐反契——他独身扛下亡潮铁链，才把外头百艘亡灵船死死挡在了珊瑚岛外三十年！',
    actions: [
      { actorId: 'player', facing: 'left', hop: true },
      { actorId: 'mochao', pose: 'shock_jump', emote: 'shock', hop: true },
    ],
    sfxCue: 'chime',
  },
  {
    speakerId: 'tiemao',
    speakerName: '铁锚',
    text: '哈……难怪我泡了三十年海底冷水连个老寒腿都没犯，原来咱们早就是阴间编制、不用交阳间医保的真幽灵船员了——可没赤尾顶契，咱们早成无魂溺鬼啦！',
    actions: [{ actorId: 'tiemao', moveToX: 526, facing: 'left', emote: 'heartbreak', hop: true }],
  },
  {
    speakerId: 'xingyu',
    speakerName: '星羽',
    text: '沉船前最后一刻，血链已经缠上了他的脚踝，他却还在传声管里把血蚀星盘的封印码敲给我，还逼我们发誓绝不告诉你真相……',
    actions: [{ actorId: 'xingyu', moveToX: 464, facing: 'left', emote: 'heartbreak' }],
  },
  {
    speakerId: 'chiwei',
    speakerName: '赤尾',
    text: '……喂，铁锚、星羽，谁准你们当着司潮古灵的面抖我的黑历史的？反正三十年分期今天也算还清了，省点眼泪吧。',
    actions: [{ actorId: 'chiwei', facing: 'left', emote: 'sweat' }],
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '铁骨铮铮的虎鲸船长浑身剧震。墨潮缓缓摘下戴了三十年的三角船长帽，一步步走到红狐大副面前——轰然单膝跪地！',
    actions: [
      { actorId: 'mochao', moveToX: 162, facing: 'right', pose: 'kneel_defeat', emote: 'heartbreak' },
      { actorId: 'chiwei', facing: 'left', pose: 'shock_jump', emote: 'shock', hop: true },
    ],
    sfxCue: 'click',
  },
  {
    speakerId: 'mochao',
    speakerName: '墨潮',
    text: '赤尾……我的老伙计……这三十年，你替我、替全船、替珊瑚岛扛着整片亡潮冥海的铁链，我却瞎了眼骂了你三十年叛徒！我欠你一句对不起！',
    actions: [{ actorId: 'mochao', pose: 'kneel_defeat', emote: 'heartbreak' }],
  },
  {
    speakerId: 'chiwei',
    speakerName: '赤尾',
    text: '……笨蛋老头子，亡灵船长给红狐狸下跪，外头那一百零八艘幽灵船可都举着单筒望远镜围观呢。快给我站起来——今天拿珍珠星核盖印，当着冥海的面把这份黑心海契撕个粉碎！',
    actions: [
      { actorId: 'chiwei', moveToX: 194, facing: 'left', pose: 'wave', emote: 'sparkle', hop: true },
      { actorId: 'mochao', pose: 'idle', emote: 'sparkle' },
    ],
    sfxCue: 'chime',
  },
  {
    speakerId: 'chaoyin',
    speakerName: '潮音',
    text: '以司潮古灵之名裁决——港口特使欺诈缔契无效，大副赤尾三十年守潮功德已满！珍珠星核归位，亡潮血契，就此焚毁！',
    actions: [
      { actorId: 'mochao', moveToX: 176, facing: 'right', pose: 'wave', emote: 'sparkle', hop: true },
      { actorId: 'chiwei', facing: 'right', pose: 'idle', emote: 'sparkle' },
      { actorId: 'player', facing: 'right', hop: true },
      { actorId: 'chaoyin', pose: 'wave', emote: 'sparkle', hop: true },
    ],
    stageCue: 'dawn_departure',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '珍珠星核嵌入罗盘的一瞬，暗红血月轰然碎裂！窗外一百零八艘幽灵战舰齐齐熄灭惨白死灯、向星潮号鸣笛致敬后沉入安息，万丈珊瑚朝霞瞬间染金整片碧海！',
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
    text: '血蚀退散，南十字星与破晓晨星重合了！亡潮冥海不再追索星潮号，前方是万里无雾的真正晴空！',
    actions: [{ actorId: 'xingyu', hop: true, emote: 'music' }],
  },
  {
    speakerId: 'tiemao',
    speakerName: '铁锚',
    text: '哈哈哈，痛快！活人小哥，下回要是开船刮花了码头，报我星潮号大名——咱们给你开个百年免贴条的侧方停车证！',
    actions: [{ actorId: 'tiemao', pose: 'wave', emote: 'sparkle', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '血契焚毁，金帆破晓！一路顺风，墨潮船长、赤尾大副与星潮号的各位——珊瑚珍珠岛的灯塔会永远替你们守望这片澄澈星海！',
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
  emoji:'◆',
  badge: '冥海撕契首席侦探',
  title: '金帆破晓大结局 · 血契焚毁，百船安息！',
  subtitle: '《星潮幽灵船 · 珍珠罗盘航海录》五幕灵异悬疑终章 · 双机关全破',
  epilogue: [
    '炽烈的珊瑚晨曦击碎了笼罩魔鬼暗礁三十年的血蚀天幕。随着珍珠星核归位与「亡潮血契原卷」公之于众，港口特使借骗保为幌、实则将整艘星潮号活祭给亡潮冥海的诡谲阴谋彻底败露——而那名背约潜逃的恶徒，早在三十年前便遭海律反噬，化作了幽灵舰队最前方哭嚎的船首像。',
    '背负三十年「叛徒」骂名的红狐大副赤尾终于沉冤昭雪——那夜百艘亡灵舰队的索魂黑链涌入船底时，他孤身击退特使、锁存星核，并在灌水的水密铁门内侧咬破手掌签下血盐反契，以一己之魂替船长、船员与整座珊瑚岛挡住了三十年的亡潮侵蚀。当虎鲸船长墨潮单膝跪地含泪致歉，赤尾笑着拉起老友的那一刻，血契化作星灰散尽。',
    '船外一百零八艘幽灵沉船齐齐熄灭死灯、鸣笛致敬后归于深海安息。幽蓝残帆蜕变为耀眼金帆，星潮号鸣响三声清越的珍珠铜铃，载着重归于好的五位传奇海员驶向万里晴空。',
  ],
};
