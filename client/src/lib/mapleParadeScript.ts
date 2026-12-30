/**
 * 《赤枫百鬼夜行 · 红灯笼守则录》
 * 5-Act High-IQ Folklore Impostor Mystery & Century-Old Sacrifice Drama
 *
 * Design principles:
 * - Zero spoilers in lobby premise & cast intros.
 * - High-stakes 5-act mystery arc (77+ dramatic beats) across 5 interconnected autumn folklore scenes.
 * - Integrates 2 tactile interactive mini-games (`maple_bamboo_flute` & `maple_lantern_seal`).
 * - 100% compatible with `mapleParadeRenderer.ts` and existing save persistence.
 */

import type { StoryActorPose, StoryEmoteId } from './storyTheaterTypes';

export type MapleSceneId =
  | 'torii_steps'
  | 'maple_teahouse'
  | 'umbrella_workshop'
  | 'bamboo_fox_shrine'
  | 'moonlit_altar';

export type FolkloreSpeciesId =
  | 'red_fox_miko'
  | 'tanuki_teller'
  | 'black_cat_artisan'
  | 'white_crane_flutist'
  | 'nine_tail_elder';

export type MapleStageCue =
  | 'none'
  | 'maple_flurry'
  | 'chime_rings'
  | 'tea_steam'
  | 'mist_umbrella'
  | 'flute_melody'
  | 'moon_parade';

export type MapleSfxCue = 'click' | 'paper' | 'chime' | 'door' | 'sparkle' | 'flute' | 'parade';

export type MapleMinigameId = 'maple_bamboo_flute' | 'maple_lantern_seal';

export interface MapleCastDef {
  id: string;
  name: string;
  roleTitle: string;
  species: FolkloreSpeciesId;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hiddenInitially?: boolean;
}

export interface MapleBeatAction {
  actorId: string; // 'player' or a cast id
  moveToX?: number;
  facing?: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hop?: boolean;
  show?: boolean;
  hide?: boolean;
}

export interface MapleStoryBeat {
  speakerId: string; // 'player' | cast id | 'narrator'
  speakerName: string; // For 'player', UI substitutes character nickname
  text: string; // Crisp 18..54 Chinese chars for clean floating speech bubbles
  actions?: MapleBeatAction[];
  stageCue?: MapleStageCue;
  sfxCue?: MapleSfxCue;
}

export interface MapleHotspotDef {
  id: string;
  kind: 'rule' | 'folk';
  x: number; // Center X in 640x360 logical coords
  y: number; // Center Y
  w: number;
  h: number;
  emoji: string;
  label: string;
  shortHint: string;
  /** Core folklore clue/rule ID (1..6) unlocked upon inspection or minigame completion */
  ruleId?: string;
  /** Character folklore dossier ID unlocked when speaking to cast member */
  folkNoteId?: string;
  /** Optional tactile interactive mini-game launched right after this hotspot's setup beats */
  minigameId?: MapleMinigameId;
  beats: MapleStoryBeat[];
}

export interface MapleDoorExit {
  side: 'left' | 'right';
  targetScene: MapleSceneId;
  label: string;
  requiresLowerRules?: boolean;
}

export interface MapleSceneDef {
  id: MapleSceneId;
  stageTag: string;
  name: string;
  fullTitle: string;
  subtitle: string;
  ambientHint: string;
  lockedUntilLowerRules?: boolean;
  defaultSpawnX: number;
  cast: MapleCastDef[];
  hotspots: MapleHotspotDef[];
  exits: MapleDoorExit[];
}

export interface MapleRuleRecord {
  id: string;
  index: number; // 1..6
  numeral: string; // ①..⑥
  sceneId: MapleSceneId;
  sceneLabel: string;
  emoji: string;
  title: string;
  summary: string;
  folkloreNote: string;
}

export interface MapleFolkNoteRecord {
  id: string;
  actorId: string;
  name: string;
  role: string;
  sceneLabel: string;
  species: FolkloreSpeciesId;
  speciesLabel: string;
  bio: string; // Strictly spoiler-free!
  whisper: string; // Unlocked when speaking to them in their scene
}

export interface MapleChapterMeta {
  act: number; // 1..5
  pillLabel: string;
  title: string;
  sceneId: MapleSceneId;
  summary: string;
}

export interface MapleParadeSave {
  cleared: boolean;
  rewardClaimed: boolean;
  discoveredRules: string[];
  collectedNotes: string[];
  clearCount: number;
}

// ============================================================================
// Save Persistence (localStorage: dongdong_maple_parade_v1)
// ============================================================================

const MAPLE_PARADE_SAVE_KEY = 'dongdong_maple_parade_v1';

export const DEFAULT_MAPLE_PARADE_SAVE: MapleParadeSave = {
  cleared: false,
  rewardClaimed: false,
  discoveredRules: [],
  collectedNotes: [],
  clearCount: 0,
};

function sanitizeMapleRules(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v === 'string' && VALID_MAPLE_RULE_IDS.has(v)) {
      seen.add(v);
    }
  }
  return Array.from(seen);
}

function sanitizeMapleNotes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v === 'string' && VALID_MAPLE_NOTE_IDS.has(v)) {
      seen.add(v);
    }
  }
  return Array.from(seen);
}

function sanitizeMapleClearCount(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
}

const hasOwnTrue = (obj: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(obj, key) &&
  (obj as Record<string, unknown>)[key] === true;

export function loadMapleParadeSave(): MapleParadeSave {
  try {
    const raw = localStorage.getItem(MAPLE_PARADE_SAVE_KEY);
    if (!raw) {
      return { ...DEFAULT_MAPLE_PARADE_SAVE, discoveredRules: [], collectedNotes: [] };
    }
    const parsed = JSON.parse(raw) as Partial<MapleParadeSave> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_MAPLE_PARADE_SAVE, discoveredRules: [], collectedNotes: [] };
    }
    return {
      cleared: hasOwnTrue(parsed, 'cleared'),
      rewardClaimed: hasOwnTrue(parsed, 'rewardClaimed'),
      discoveredRules: sanitizeMapleRules(parsed.discoveredRules),
      collectedNotes: sanitizeMapleNotes(parsed.collectedNotes),
      clearCount: sanitizeMapleClearCount(parsed.clearCount),
    };
  } catch {
    return { ...DEFAULT_MAPLE_PARADE_SAVE, discoveredRules: [], collectedNotes: [] };
  }
}

export function trySaveMapleParadeSave(next: MapleParadeSave): {
  save: MapleParadeSave;
  persisted: boolean;
} {
  const src =
    next && typeof next === 'object' && !Array.isArray(next)
      ? next
      : DEFAULT_MAPLE_PARADE_SAVE;
  const sanitized: MapleParadeSave = {
    cleared: hasOwnTrue(src, 'cleared'),
    rewardClaimed: hasOwnTrue(src, 'rewardClaimed'),
    discoveredRules: sanitizeMapleRules(src.discoveredRules),
    collectedNotes: sanitizeMapleNotes(src.collectedNotes),
    clearCount: sanitizeMapleClearCount(src.clearCount),
  };
  try {
    localStorage.setItem(MAPLE_PARADE_SAVE_KEY, JSON.stringify(sanitized));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:maple-parade-changed'));
      } catch {
        // Ignore post-write event dispatch errors
      }
    }
    return { save: sanitized, persisted: true };
  } catch {
    return { save: sanitized, persisted: false };
  }
}

export function saveMapleParadeSave(next: MapleParadeSave): MapleParadeSave {
  return trySaveMapleParadeSave(next).save;
}

export function isMapleParadeCleared(): boolean {
  return loadMapleParadeSave().cleared;
}

export function recordMapleParadeRule(ruleId: string): MapleParadeSave {
  const cur = loadMapleParadeSave();
  if (typeof ruleId !== 'string' || !VALID_MAPLE_RULE_IDS.has(ruleId)) return cur;
  if (cur.discoveredRules.includes(ruleId)) return cur;
  return saveMapleParadeSave({
    ...cur,
    discoveredRules: [...cur.discoveredRules, ruleId],
  });
}

export function recordMapleParadeNote(noteId: string): MapleParadeSave {
  const cur = loadMapleParadeSave();
  if (typeof noteId !== 'string' || !VALID_MAPLE_NOTE_IDS.has(noteId)) return cur;
  if (cur.collectedNotes.includes(noteId)) return cur;
  return saveMapleParadeSave({
    ...cur,
    collectedNotes: [...cur.collectedNotes, noteId],
  });
}

export function recordMapleParadeClear(): {
  save: MapleParadeSave;
  isFirstClear: boolean;
  persisted: boolean;
} {
  const cur = loadMapleParadeSave();
  const wouldBeFirstClear = !cur.rewardClaimed;
  const { save: saved, persisted } = trySaveMapleParadeSave({
    ...cur,
    cleared: true,
    rewardClaimed: true,
    discoveredRules: MAPLE_RULES.map((r) => r.id),
    clearCount: cur.clearCount + 1,
  });
  return {
    save: persisted ? saved : cur,
    isFirstClear: persisted && wouldBeFirstClear,
    persisted,
  };
}

// ============================================================================
// 5-Act Chapter Definitions (Drives Top Chapter Pill & Golden Objective Banner)
// ============================================================================

export const MAPLE_CHAPTERS: MapleChapterMeta[] = [
  {
    act: 1,
    pillLabel: '第 1/5 幕 · 百盏无影灯',
    title: '红月鸟居与第一百盏无影灯',
    sceneId: 'torii_steps',
    summary: '九十九盏开归途，一百盏封子夜。赤铜风铃无风逆响，查明混入山道的无影异象。',
  },
  {
    act: 2,
    pillLabel: '第 2/5 幕 · 无影茶盏试探',
    title: '枫影茶屋的「无影茶盏」交锋',
    sceneId: 'maple_teahouse',
    summary: '榻榻米上惊现无影白盏，阿狸与绯樱针锋相对；远处伞坊铜铃骤响，线索直指柿漆。',
  },
  {
    act: 3,
    pillLabel: '第 3/5 幕 · 青竹笛照影破局',
    title: '油纸伞坊异香与竹林照影破局',
    sceneId: 'bamboo_fox_shrine',
    summary: '循柿漆异味探查油纸伞画坊，深入竹林狐社吹响狐镜五音震碎血月假象——揭晓第一百盏无影灯的惊悚真身！',
  },
  {
    act: 4,
    pillLabel: '第 4/5 幕 · 逢魔血枫绘归途',
    title: '血月祭坛重绘归途主灯',
    sceneId: 'moonlit_altar',
    summary: '踏入逢魔血枫山巅支援九尾长老九曜，亲执朱砂笔重绘归途主灯，收回失落本影！',
  },
  {
    act: 5,
    pillLabel: '第 5/5 幕 · 影归破晓百灯明',
    title: '破咒破晓与尘封百年的回音',
    sceneId: 'moonlit_altar',
    summary: '失落本影归位、赤枫古咒彻底瓦解，读出尘封百秋的护命回音，迎回赤枫古镇的破晓晨光。',
  },
];

// ============================================================================
// Spoiler-Free Lobby Metadata & Folklore Cast Roster
// ============================================================================

export const MAPLE_LOBBY_META = {
  title: '赤枫百鬼夜行 · 红灯笼守则录',
  subtitle: '五幕秋枫民俗悬疑推理剧场 · 无影灯魅与百年赤枫之谜',
  premise:
    '百年一遇的赤月满秋夜，九十九盏红灯笼沿赤枫山道次第升起，引渡山野流萤与失散归客。可今夜，赤狐巫女绯樱在朱红鸟居下竟清点出整整一百盏——队伍里悄然混入了「第一百盏无影灯」，而与你并肩同行的五位民俗引路人之中，有人在满月之下根本没有影子……提灯踏入五重秋枫古境，在茶盏、红伞与青竹笛音间辨伪照影，亲手揭开百灯守则背后暗藏的惊天秘密。',
  tags: ['五幕民俗悬疑推理','无影伪人心理博弈','青竹笛 + 朱砂符双交互','首通 +180 蜜罐币'],
  firstClearReward: 180,
};

export const LOWER_RULE_IDS = [
  'wind_chime_rule',
  'amber_tea_rule',
  'lantern_count_rule',
  'red_umbrella_rule',
  'flute_guide_rule',
] as const;

export const MAPLE_RULES: MapleRuleRecord[] = [
  {
    id: 'wind_chime_rule',
    index: 1,
    numeral: '①',
    sceneId: 'torii_steps',
    sceneLabel: '一境 · 朱红鸟居石阶',
    emoji:'◆',
    title: '守则①：风铃逆响三声，必有无影随行',
    summary: '无风之夜，鸟居赤铜枫铃竟反方向连响三声——铃绳上残留着冷雾与陈年柿漆炭味。',
    folkloreNote: '九十九盏开归途，一百盏封子夜。铃音逆转即意味着「无影灯魅」已盗面入队。',
  },
  {
    id: 'amber_tea_rule',
    index: 2,
    numeral: '②',
    sceneId: 'maple_teahouse',
    sceneLabel: '二境 · 枫影古茶屋',
    emoji:'◆',
    title: '守则②：琥珀盏映真影，无影白盏照伪客',
    summary: '茶屋灯下，热焙茶盏投下分明暗影，身旁的素白瓷盏却在榻榻米上投不出半寸影子。',
    folkloreNote: '阿狸故意布下「无影白盏」试探来客；方才落座之人袖口沾着湿冷柿漆，绝非寻常山灵。',
  },
  {
    id: 'lantern_count_rule',
    index: 3,
    numeral: '③',
    sceneId: 'maple_teahouse',
    sceneLabel: '二境 · 枫影古茶屋',
    emoji:'◆',
    title: '守则③：九十九盏镇魂锚，第一百灯开逢魔',
    summary: '说书案旁的百年灯籍记载：九十九盏红灯并非赏秋花灯，而是死死钉住赤枫古咒的「镇魂锚灯」。',
    folkloreNote: '一旦第一百盏无影灯入列倒转灯阵，表里世界便会撕裂，全山拖入永夜逢魔血枫界！',
  },
  {
    id: 'red_umbrella_rule',
    index: 4,
    numeral: '④',
    sceneId: 'umbrella_workshop',
    sceneLabel: '三境 · 油纸伞画坊',
    emoji:'◆',
    title: '守则④：空心伪伞藏魂芯，竹骨暗印熟人纹',
    summary: '画架上一柄朱红纸伞的中心竹骨被掏空，内壁残留「白焰魂芯」灰烬——封蜡掌纹竟与你分毫不差！',
    folkloreNote: '这门掏骨封魂的绝技出自百年前宗师枫翁；墨爪赠你真红伞抵御正在蔓延的逢魔赤雾。',
  },
  {
    id: 'flute_guide_rule',
    index: 5,
    numeral: '⑤',
    sceneId: 'bamboo_fox_shrine',
    sceneLabel: '四境 · 竹林狐面祠',
    emoji:'◆',
    title: '守则⑤：五音照影皆有影，无影之灯竟是我',
    summary: '狐镜五音震碎血月假象——五位引路人皆有真影，唯有你脚下空无一物！第一百盏灯正是你遗忘的本影！',
    folkloreNote: '多年前你误闯逢魔鸟居，古镇众灵以第一百盏灯替你剥离封印本影、镇住血枫古咒；今夜它脱锚来寻主！',
  },
  {
    id: 'heart_lantern_rule',
    index: 6,
    numeral: '⑥',
    sceneId: 'moonlit_altar',
    sceneLabel: '五境 · 山顶月见祭坛',
    emoji:'◆',
    title: '守则⑥：朱砂重锚九十九，本影归身破血月',
    summary: '以朱砂毛笔一笔绘成狐火归途符，重锁九十九盏镇魂锚灯——失落本影携护命残符归身，粉碎赤枫古咒！',
    folkloreNote: '原来你的影子替你独自在里世界扛了无数个秋夜，唯有亲手接回它，血月才会真正放行黎明。',
  },
];

export const MAPLE_FOLK_NOTES: MapleFolkNoteRecord[] = [
  {
    id: 'note_feiyin',
    actorId: 'feiyin',
    name: '绯樱',
    role: '赤狐巫女',
    sceneLabel: '一境 · 朱红鸟居石阶',
    species: 'red_fox_miko',
    speciesLabel: '赤狐',
    bio: '镇守朱红鸟居石阶的赤狐巫女，赤红长尾尖染雪白，手持铜铃御币清点每一盏登山红灯。',
    whisper: '「我亲手数了三遍——今晚真多出一盏无影灯！前天还有游客把鸟居镇魔咒符撕下来当枫糖大福八折券，气得我狐尾都要炸毛了！」',
  },
  {
    id: 'note_ali',
    actorId: 'ali',
    name: '阿狸',
    role: '狸猫说书人',
    sceneLabel: '二境 · 枫影古茶屋',
    species: 'tanuki_teller',
    speciesLabel: '狸猫',
    bio: '头顶红枫叶、手摇折扇的狸猫说书人，通晓赤枫古镇百年掌故，言辞机锋暗藏玄机。',
    whisper: '「故事里最难缠的从来不是妖魔，而是不肯翻页的人。茶盏映不出影子的那位，声音像极了叹息。」',
  },
  {
    id: 'note_moying',
    actorId: 'moying',
    name: '墨爪',
    role: '黑猫伞匠',
    sceneLabel: '三境 · 油纸伞画坊',
    species: 'black_cat_artisan',
    speciesLabel: '黑猫',
    bio: '琥珀双眸锐利的黑猫手艺人，执掌百年油纸伞画坊，指尖常染金粉与枫香柿漆。',
    whisper: '「祖师爷留下的最后半截焦竹骨至今还挂在梁上……我绝不容许任何人玷污这门护路的手艺！」',
  },
  {
    id: 'note_qingyu',
    actorId: 'qingyu',
    name: '白羽',
    role: '白鹤笛师',
    sceneLabel: '四境 · 竹林狐面祠',
    species: 'white_crane_flutist',
    speciesLabel: '丹顶白鹤',
    bio: '羽色如雪、额带丹顶的白鹤笛师，栖身月下竹林狐面祠，唯凭一管青竹横笛辨真伪、引归途。',
    whisper: '「眼目可被秋雾所欺，唯五音清响直透人心。若想照破无影伪装，便与我共奏狐镜古调吧。」',
  },
  {
    id: 'note_baili',
    actorId: 'baili',
    name: '九曜',
    role: '九尾长老',
    sceneLabel: '五境 · 山顶月见祭坛',
    species: 'nine_tail_elder',
    speciesLabel: '九尾雪狐',
    bio: '坐镇山顶月见祭坛的九尾雪狐长老，九条素白绯尖长尾如星云舒展，独掌百年百灯结界。',
    whisper: '「九十九盏镇魂锚灯锁着赤枫古咒，今晚撕破现世的不是外魔，而是你当年遗留在山里的本影……快随我去重锚归途吧。」',
  },
];

const VALID_MAPLE_RULE_IDS: ReadonlySet<string> = new Set(
  MAPLE_RULES.map((r) => r.id)
);
const VALID_MAPLE_NOTE_IDS: ReadonlySet<string> = new Set(
  MAPLE_FOLK_NOTES.map((n) => n.id)
);

// ============================================================================
// ACT 1 OPENING — 红月鸟居与第一百盏无影灯 (6 Intense Beats)
// ============================================================================

export const MAPLE_INTRO_BEATS: MapleStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '百年一遇的赤月升上赤枫山巅，朱红鸟居石阶次第亮起血琥珀般的灯火，枯枫却诡异地逆风倒卷！',
    stageCue: 'maple_flurry',
    sfxCue: 'chime',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '站住！提灯的旅人，别再往石阶上迈半步——我刚数完三遍，今夜的红灯笼竟有整整一百盏！',
    actions: [
      { actorId: 'feiyin', moveToX: 374, facing: 'left', pose: 'shock_jump', emote: 'shock', hop: true },
      { actorId: 'player', facing: 'right' },
    ],
    stageCue: 'maple_flurry',
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '一百盏？传说不是「百鬼夜行」吗，多亮起一盏红灯笼难道不是吉兆？',
    actions: [{ actorId: 'player', facing: 'right', emote: 'sweat' }],
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '大错特错！百年山规铁律写得明明白白：赤枫夜行只准亮起九十九盏引路红灯，一旦多出一盏无影灯，整座山道都会坠入异变！',
    actions: [{ actorId: 'feiyin', facing: 'left', pose: 'idle', emote: 'anger' }],
    sfxCue: 'paper',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '昨天还有举着自拍杆的现代游客，把鸟居镇魔咒符当成「枫糖大福满减券」撕走扫码——真当百鬼夜行是美食夜市啊！',
    actions: [{ actorId: 'feiyin', facing: 'left', pose: 'idle', emote: 'sweat' }],
    sfxCue: 'click',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '话音刚落，鸟居横梁上的赤铜枫铃竟在无风之夜骤然逆转三响，你脚下的石阶影子猛地抽搐了一下！',
    stageCue: 'chime_rings',
    sfxCue: 'chime',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '无风逆响……糟了！山道结界已经松动，「第一百盏无影灯」溜进队伍了！快查那只风铃，绝不能让异象撕开天幕！',
    actions: [
      { actorId: 'feiyin', facing: 'left', emote: 'sweat' },
      { actorId: 'player', facing: 'right', emote: 'idea', hop: true },
    ],
    stageCue: 'chime_rings',
  },
];

// ============================================================================
// ACT 3 CLIMAX TWIST — 青竹笛五音破假月 · 百年伞匠枫翁真相 (10 Jaw-Dropping Beats!)
// Triggered Immediately After Completing Mini-Game ① `maple_bamboo_flute`!
// ============================================================================

export const ALTAR_UNLOCK_BEATS: MapleStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '七音「宫·商·角·徵·羽」刺破血雾！狐面祠木面齐声哀鸣，一道银白照影月镜轰然贯透整片竹林！',
    actions: [
      { actorId: 'feiyin', show: true, moveToX: 138, facing: 'right', emote: 'shock', hop: true },
      { actorId: 'ali', show: true, moveToX: 202, facing: 'right', emote: 'shock' },
      { actorId: 'moying', show: true, moveToX: 392, facing: 'left', emote: 'shock' },
      { actorId: 'qingyu', show: true, moveToX: 468, facing: 'left', emote: 'music' },
      { actorId: 'player', moveToX: 294, facing: 'right', emote: 'idea' },
    ],
    stageCue: 'flute_melody',
    sfxCue: 'flute',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '搞什么鬼？！低头看石板——绯樱、阿狸、墨爪、白羽，我们四个在狐镜月光下全都拖着黑漆漆的真影子！',
    actions: [{ actorId: 'feiyin', pose: 'shock_jump', emote: 'shock', hop: true }],
    stageCue: 'flute_melody',
  },
  {
    speakerId: 'ali',
    speakerName: '阿狸',
    text: '哎哟喂！刚才还笑现代游客把镇魔咒符当枫糖大福优惠券呢……慢着！大伙儿把脖子转过来，看中间那位旅人脚下！',
    actions: [{ actorId: 'ali', facing: 'right', emote: 'shock', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '……怎么可能？！月镜亮得像白昼，可我脚下的青石板上——竟然连半寸影子都没有？！',
    actions: [{ actorId: 'player', facing: 'left', pose: 'shock_jump', emote: 'shock', hop: true }],
    stageCue: 'mist_umbrella',
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '轰隆——竹海苍穹骤然撕开血色裂隙！无数朱砂咒符倒悬升空，空心红伞中的白焰魂芯竟化作与你一模一样的黑影轮廓！',
    stageCue: 'maple_flurry',
    sfxCue: 'door',
  },
  {
    speakerId: 'moying',
    speakerName: '墨爪',
    text: '难怪伞骨暗匣里的封蜡掌纹和你分毫不差！九十九盏红灯本是钉死血枫古咒的「镇魂锚灯」——',
    actions: [{ actorId: 'moying', pose: 'shock_jump', emote: 'shock', hop: true }],
  },
  {
    speakerId: 'qingyu',
    speakerName: '白羽',
    text: '而那第 100 盏无影灯根本不是外来妖魅，正是你多年前误闯逢魔赤枫夜时，被剥离封存在灯里的「失落本影」！',
    actions: [{ actorId: 'qingyu', facing: 'left', emote: 'heartbreak' }],
    stageCue: 'flute_melody',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '疯了疯了！这下真是逢魔血枫里世界当场开张——当年老伞匠枫翁替你把本影封进第 100 盏灯，替你挡下血枫噬魂咒！',
    actions: [{ actorId: 'feiyin', emote: 'sweat' }],
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '血月倒悬、古咒咆哮！你的失落本影提着惨白魂芯直扑山巅，竹林右侧的黄金云阶在血雾中强行破界贯通「五境 · 山顶月见祭坛」！',
    stageCue: 'moon_parade',
    sfxCue: 'door',
  },
  {
    speakerId: 'qingyu',
    speakerName: '白羽',
    text: '九十九盏镇魂锚灯即将集体失灵！快趁九曜长老尚在死撑，登顶执朱砂笔重绘归途符——把你自己的影子亲手接回来！',
    actions: [
      { actorId: 'qingyu', pose: 'wave', emote: 'sparkle' },
      { actorId: 'player', emote: 'sparkle', hop: true },
    ],
    sfxCue: 'sparkle',
  },
];

// ============================================================================
// 5 Interconnected Walkable Autumn Folklore Scenes
// ============================================================================

export const MAPLE_SCENES: Record<MapleSceneId, MapleSceneDef> = {
  // --------------------------------------------------------------------------
  // SCENE 1 (ACT 1): 红月鸟居与第一百盏无影灯
  // --------------------------------------------------------------------------
  torii_steps: {
    id: 'torii_steps',
    stageTag: '一境',
    name: '朱红鸟居石阶',
    fullTitle: '一境 · 朱红鸟居石阶',
    subtitle: '第 1 幕 · 红月鸟居与第一百盏无影灯',
    ambientHint:
      '赤月当空，百灯异象初现。先查验无风逆响的「鸟居赤铜风铃」或向绯樱追问引路人名单，再向右前往枫影古茶屋。',
    defaultSpawnX: 142,
    cast: [
      {
        id: 'feiyin',
        name: '绯樱',
        roleTitle: '赤狐巫女',
        species: 'red_fox_miko',
        x: 428,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sweat',
      },
    ],
    hotspots: [
      {
        id: 'hs_wind_chime',
        kind: 'rule',
        x: 292,
        y: 194,
        w: 84,
        h: 82,
        emoji:'◆',
        label: '逆响赤铜风铃',
        shortHint: '查验无风逆转的赤铜枫铃与第一百盏灯绳上的奇异痕迹',
        ruleId: 'wind_chime_rule',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '叮——叮——叮。赤铜枫铃违反风向倒悬三响，垂落的朱砂铃签渗出森冷寒雾。',
            stageCue: 'chime_rings',
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '铃签背面刻着古训：「风铃逆响三声，必有无影随行」。等等——灯绳末端沾着暗红湿泥？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'feiyin',
            speakerName: '绯樱',
            text: '凑近闻闻……这不是山泥，是混着焦竹灰的陈年「枫香柿漆」！刚才有东西借着熟人的样子从鸟居上山了！',
            actions: [{ actorId: 'feiyin', moveToX: 384, facing: 'left', emote: 'shock' }],
            stageCue: 'maple_flurry',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '九十九盏红灯都好端端挂在石阶两侧，唯独那第一百盏无影灯已经顺着枫道溜进了茶屋方向！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'feiyin',
            speakerName: '绯樱',
            text: '我先暗中盯着山道出口，你快去「二境 · 枫影古茶屋」试探狸猫说书人阿狸——记住，留神月下影子！',
            actions: [{ actorId: 'feiyin', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_feiyin',
        kind: 'folk',
        x: 428,
        y: 224,
        w: 64,
        h: 74,
        emoji:'◆',
        label: '追问 · 绯樱',
        shortHint: '向赤狐巫女绯樱核实五位引路人身份与百灯禁律',
        folkNoteId: 'note_feiyin',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '绯樱巫女，今夜负责引路的民俗伙伴一共有几位？你怀疑谁被「无影灯魅」顶替了？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'feiyin',
            speakerName: '绯樱',
            text: '算上我共五人：茶屋的阿狸、伞坊的墨爪、竹林的白羽，以及坐镇山顶祭坛的九尾长老九曜。',
            actions: [{ actorId: 'feiyin', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'feiyin',
            speakerName: '绯樱',
            text: '赤月之夜唯有活物与正统山灵才会在灯下留影。那东西能仿声仿面，却唯独画不出自己的影子！',
            actions: [{ actorId: 'feiyin', facing: 'left', emote: 'anger' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '明白了——看影子、辨气味、查灯籍！我们立刻赶往枫影古茶屋，不让第一百盏灯合拢子夜！',
            actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [{ side: 'right', targetScene: 'maple_teahouse', label: '枫影古茶屋' }],
  },

  // --------------------------------------------------------------------------
  // SCENE 2 (ACT 2): 枫影茶屋的"无影茶盏"交锋
  // --------------------------------------------------------------------------
  maple_teahouse: {
    id: 'maple_teahouse',
    stageTag: '二境',
    name: '枫影古茶屋',
    fullTitle: '二境 · 枫影古茶屋',
    subtitle: '第 2 幕 · 枫影茶屋的「无影茶盏」交锋',
    ambientHint:
      '暖黄障子门映着晃动枫影，铁壶焙茶正沸。细查「无影茶盏茶案」与「百年灯籍签卷」，听阿狸与绯樱的心理博弈！',
    defaultSpawnX: 108,
    cast: [
      {
        id: 'feiyin',
        name: '绯樱',
        roleTitle: '赤狐巫女',
        species: 'red_fox_miko',
        x: 152,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        hiddenInitially: true,
      },
      {
        id: 'ali',
        name: '阿狸',
        roleTitle: '狸猫说书人',
        species: 'tanuki_teller',
        x: 472,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
      },
    ],
    hotspots: [
      {
        id: 'hs_amber_tea',
        kind: 'rule',
        x: 224,
        y: 206,
        w: 84,
        h: 72,
        emoji:'◆',
        label: '无影白盏茶案',
        shortHint: '查验铸铁茶壶旁的两只瓷盏——其中一只竟然毫无影子！',
        ruleId: 'amber_tea_rule',
        beats: [
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '来客请坐！喝杯热琥珀焙茶，听我讲个奇闻：从前有位伞匠，竟想用一盏灯留住整个永不结束的深秋……',
            actions: [{ actorId: 'ali', moveToX: 418, facing: 'left', pose: 'wave', emote: 'music' }],
            stageCue: 'tea_steam',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '等等！阿狸先生，灯火正照在茶案上——琥珀茶盏影子分明，可旁边那只白瓷盏在榻榻米上竟毫无影子！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'shock', hop: true }],
            stageCue: 'tea_steam',
            sfxCue: 'chime',
          },
          {
            speakerId: 'feiyin',
            speakerName: '绯樱',
            text: '抓个正着！阿狸，好一只无影白盏！快说，刚才从鸟居溜进茶屋的「无影灯魅」，是不是被你放走了？！',
            actions: [
              { actorId: 'feiyin', show: true, moveToX: 146, facing: 'right', pose: 'shock_jump', emote: 'anger', hop: true },
              { actorId: 'ali', facing: 'left', emote: 'sweat' },
            ],
            sfxCue: 'door',
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '啪！折扇一合，巫女大人别乱咬人——这无影白盏是我故意摆下的「照影局」，专试过路客的真假！',
            actions: [{ actorId: 'ali', facing: 'left', pose: 'idle', emote: 'idea' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '半刻前确有熟客讨茶，落座时杯底无影、袖口却滴下浓重柿漆味……我刚要叫破，那人已转身隐进秋雾！',
            actions: [{ actorId: 'ali', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '骤然间，右侧山道传来一声急促刺耳的铜铃巨响——正是黑猫伞匠「墨爪」油纸伞画坊的警铃！',
            actions: [
              { actorId: 'feiyin', facing: 'right', emote: 'shock' },
              { actorId: 'player', facing: 'right', emote: 'shock', hop: true },
            ],
            stageCue: 'chime_rings',
            sfxCue: 'chime',
          },
        ],
      },
      {
        id: 'hs_lantern_count',
        kind: 'rule',
        x: 348,
        y: 196,
        w: 82,
        h: 76,
        emoji:'◆',
        label: '百年灯籍签卷',
        shortHint: '翻阅说书案旁封存百年的赤枫百灯清点旧籍',
        ruleId: 'lantern_count_rule',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '摊开泛黄灯籍，朱笔赫然写着：「九十九盏镇魂锚，死锁赤枫古咒；若添第一百无影灯，表里倒悬、逢魔降世。」',
            stageCue: 'tea_steam',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来漫山红灯笼根本不是普通的秋祭花灯，而是镇压古老血枫诅咒的「镇魂锚灯」？！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'shock', hop: true }],
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '哈哈，可不是嘛！山下现代游客还以为这是什么限时国风打卡灯会，排着队问我镇魔符能不能换免费枫糖大福呢！',
            actions: [{ actorId: 'ali', facing: 'left', emote: 'idea' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '柿漆气味、伞坊急铃、还有松动的镇魂锚籍——所有矛头全都指向右侧的「三境 · 油纸伞画坊」！',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_ali',
        kind: 'folk',
        x: 472,
        y: 224,
        w: 64,
        h: 74,
        emoji:'◆',
        label: '盘问 · 阿狸',
        shortHint: '向狸猫说书人阿狸追问刚才那位无影来客的细节',
        folkNoteId: 'note_ali',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '阿狸先生，既然你看穿了那位无影来客，为什么刚才不直接拦住他？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '唉……我本想拍案拦人，却听见他对着冷茶轻声哼了半句古镇哄娃儿的摇篮曲，满声都是散不开的悲伤。',
            actions: [{ actorId: 'ali', facing: 'left', emote: 'heartbreak' }],
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '那声音绝不像嗜血妖魔。可无论执念多深，若叫他把第一百盏灯送上山顶，全镇今夜便再也见不到太阳。',
            actions: [{ actorId: 'ali', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '去油纸伞画坊找墨爪吧！她嘴硬心直，最见不得有人动她的红伞，定能查出那人藏匿灵芯的机关！',
            actions: [{ actorId: 'ali', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetScene: 'torii_steps', label: '朱红鸟居石阶' },
      { side: 'right', targetScene: 'umbrella_workshop', label: '油纸伞画坊' },
    ],
  },

  // --------------------------------------------------------------------------
  // SCENE 3 (ACT 3A): 油纸伞画坊 · 焦竹柿漆异象
  // --------------------------------------------------------------------------
  umbrella_workshop: {
    id: 'umbrella_workshop',
    stageTag: '三境',
    name: '油纸伞画坊',
    fullTitle: '三境 · 油纸伞画坊',
    subtitle: '第 3 幕（上）· 焦竹柿漆与油纸伞工坊',
    ambientHint:
      '满室悬垂朱红油纸伞，空气弥漫焦竹与柿漆异味。查验画架上那柄透着寒气的反常朱红油纸伞，与黑猫伞匠墨爪当面质证！',
    defaultSpawnX: 112,
    cast: [
      {
        id: 'feiyin',
        name: '绯樱',
        roleTitle: '赤狐巫女',
        species: 'red_fox_miko',
        x: 162,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        hiddenInitially: true,
      },
      {
        id: 'moying',
        name: '墨爪',
        roleTitle: '黑猫伞匠',
        species: 'black_cat_artisan',
        x: 452,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'anger',
      },
    ],
    hotspots: [
      {
        id: 'hs_red_umbrella',
        kind: 'rule',
        x: 276,
        y: 198,
        w: 90,
        h: 78,
        emoji:'◆',
        label: '空心朱红伪伞',
        shortHint: '拆检画架上伞骨异响的朱红油纸伞，揪出暗藏的灵芯物证！',
        ruleId: 'red_umbrella_rule',
        beats: [
          {
            speakerId: 'moying',
            speakerName: '墨爪',
            text: '哼！全山哪柄夜行红伞不刷枫香柿漆？凭阿狸两句风凉话就闯进我画坊兴师问罪，未免太瞧不起匠人了！',
            actions: [
              { actorId: 'moying', moveToX: 404, facing: 'left', emote: 'anger' },
              { actorId: 'feiyin', show: true, moveToX: 158, facing: 'right', emote: 'sweat' },
            ],
            stageCue: 'mist_umbrella',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '墨爪师傅先别动怒！你看画架中央这柄红伞——对着烛光一照，它的主伞骨竟然被人从里头整根掏空了！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
            stageCue: 'mist_umbrella',
            sfxCue: 'paper',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '指尖轻叩空心竹骨，一撮冷幽幽的「白焰魂芯灰」簌簌落下——竹骨内壁的暗红封蜡上，竟印着一枚与你掌纹完全重合的指印！',
            stageCue: 'chime_rings',
            sfxCue: 'chime',
          },
          {
            speakerId: 'moying',
            speakerName: '墨爪',
            text: '怪事！能把老竹掏成封魂暗匣的是百年前宗师枫翁……可这枚滚烫的暗红封蜡掌纹，怎么看着活像你的手？！',
            actions: [{ actorId: 'moying', pose: 'shock_jump', emote: 'shock', hop: true }],
          },
          {
            speakerId: 'feiyin',
            speakerName: '绯樱',
            text: '难怪鸟居风铃没拦住它！那东西竟借空心伪伞藏匿偷来的「白焰灵芯」，刚刚撞响警铃往竹林逃去了！',
            actions: [{ actorId: 'feiyin', facing: 'right', emote: 'shock' }],
          },
          {
            speakerId: 'moying',
            speakerName: '墨爪',
            text: '拿着这柄我亲手刷过真枫漆的红伞挡住赤雾！速去右侧「竹林狐面祠」找白羽——唯有他的青竹笛能照破伪影！',
            actions: [
              { actorId: 'moying', pose: 'wave', emote: 'sparkle' },
              { actorId: 'player', hop: true, emote: 'sparkle' },
            ],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_moying',
        kind: 'folk',
        x: 452,
        y: 224,
        w: 64,
        h: 74,
        emoji:'◆',
        label: '询问 · 墨爪',
        shortHint: '向黑猫伞匠墨爪打听创坊宗师「枫翁」的百年旧事',
        folkNoteId: 'note_moying',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '墨爪师傅，你刚刚提到的创坊宗师「枫翁」，和百年前那场灯会山崩有什么渊源？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'moying',
            speakerName: '墨爪',
            text: '老辈手记里写着，枫翁生平最宠小女儿「枫芽」，每年秋夜都会替她糊一盏只有掌心大的红纸小狐灯。',
            actions: [{ actorId: 'moying', facing: 'left', emote: 'heartbreak' }],
          },
          {
            speakerId: 'moying',
            speakerName: '墨爪',
            text: '百年前山崩那夜，他冲进落石堆救下了十几个旅人，自己却连同最后半截焦竹骨消失在雾里……',
            actions: [{ actorId: 'moying', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'moying',
            speakerName: '墨爪',
            text: '快去竹林狐面祠吧！真红伞已在你手里，别让那缕白焰灵芯抢先冲上山顶祭坛！',
            actions: [{ actorId: 'moying', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetScene: 'maple_teahouse', label: '枫影古茶屋' },
      { side: 'right', targetScene: 'bamboo_fox_shrine', label: '竹林狐面祠' },
    ],
  },

  // --------------------------------------------------------------------------
  // SCENE 4 (ACT 3B): 竹林狐面祠 + 小游戏① 青竹笛五音循光吹奏
  // --------------------------------------------------------------------------
  bamboo_fox_shrine: {
    id: 'bamboo_fox_shrine',
    stageTag: '四境',
    name: '竹林狐面祠',
    fullTitle: '四境 · 竹林狐面祠',
    subtitle: '第 3 幕（下）· 青竹笛照影破伪装',
    ambientHint:
      '银白月雾在翠竹间诡异凝滞，木雕狐面齐齐转向山巅。点击「狐镜青竹笛」吹奏五音古调，当众震碎假月光、照出无影真身！',
    defaultSpawnX: 112,
    cast: [
      {
        id: 'feiyin',
        name: '绯樱',
        roleTitle: '赤狐巫女',
        species: 'red_fox_miko',
        x: 138,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        hiddenInitially: true,
      },
      {
        id: 'ali',
        name: '阿狸',
        roleTitle: '狸猫说书人',
        species: 'tanuki_teller',
        x: 202,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        hiddenInitially: true,
      },
      {
        id: 'moying',
        name: '墨爪',
        roleTitle: '黑猫伞匠',
        species: 'black_cat_artisan',
        x: 392,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        hiddenInitially: true,
      },
      {
        id: 'qingyu',
        name: '白羽',
        roleTitle: '白鹤笛师',
        species: 'white_crane_flutist',
        x: 384,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'music',
      },
    ],
    hotspots: [
      {
        id: 'hs_flute_guide',
        kind: 'rule',
        x: 280,
        y: 198,
        w: 88,
        h: 78,
        emoji:'◆',
        label: '狐镜青竹笛 · 吹奏照影',
        shortHint: '吹奏「狐镜五音古调」七音旋律，强制无影灯魅现出真影！',
        ruleId: 'flute_guide_rule',
        minigameId: 'maple_bamboo_flute',
        beats: [
          {
            speakerId: 'qingyu',
            speakerName: '白羽',
            text: '来得正好！那缕盗走的「白焰魂芯」就在这片血雾竹林里——若不立刻照影，天幕下一息就会被里世界撕穿！',
            actions: [{ actorId: 'qingyu', moveToX: 416, facing: 'left', emote: 'idea' }],
            stageCue: 'flute_melody',
            sfxCue: 'flute',
          },
          {
            speakerId: 'feiyin',
            speakerName: '绯樱',
            text: '趁天还没彻底裂开我先吐槽一句：刚才山下居然还有人拍血月发朋友圈，问祠堂黄符能不能抵扣枫糖麻薯买一送一！',
            actions: [{ actorId: 'feiyin', show: true, moveToX: 158, facing: 'right', emote: 'sweat' }],
            sfxCue: 'click',
          },
          {
            speakerId: 'qingyu',
            speakerName: '白羽',
            text: '咳……言归正传。唯以这支青竹笛循光吹满七音「狐镜古调」，方能在血月彻底降临前照出无影真身！',
            actions: [{ actorId: 'qingyu', pose: 'wave', emote: 'music' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '把青竹笛交给我！无论第 100 盏灯背后藏着什么诅咒，今夜就在这片竹林月镜下彻底现形吧！',
            actions: [{ actorId: 'player', facing: 'right', hop: true, emote: 'sparkle' }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_qingyu',
        kind: 'folk',
        x: 384,
        y: 224,
        w: 64,
        h: 74,
        emoji:'◆',
        label: '对话 · 白羽',
        shortHint: '听丹顶白鹤笛师白羽道破「狐镜五音」与百年竹祠渊源',
        folkNoteId: 'note_qingyu',
        beats: [
          {
            speakerId: 'qingyu',
            speakerName: '白羽',
            text: '方才红雾掠过竹梢时，所有木雕狐面皆垂首轻颤——那不是戾气，而是积攒了一百个秋天的哀求。',
            actions: [{ actorId: 'qingyu', facing: 'left', emote: 'heartbreak' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '白羽前辈，你似乎早就听出了雾中人的来历？为何还要借助狐镜古调照破他的真身？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'qingyu',
            speakerName: '白羽',
            text: '若不震碎他编织的假月光，众人只会将他视作灯魅诛杀；唯有现出真影，才能开启云阶登顶解开死结。',
            actions: [{ actorId: 'qingyu', facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'qingyu',
            speakerName: '白羽',
            text: '请上前执起祠前的青竹笛吧——待七音清响落定，真相与通往山顶祭坛的云阶皆会大白于天下。',
            actions: [{ actorId: 'qingyu', pose: 'wave', emote: 'music' }],
            sfxCue: 'flute',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetScene: 'umbrella_workshop', label: '油纸伞画坊' },
      {
        side: 'right',
        targetScene: 'moonlit_altar',
        label: '山顶月见祭坛',
        requiresLowerRules: true,
      },
    ],
  },

  // --------------------------------------------------------------------------
  // SCENE 5 (ACT 4 & ACT 5): 红月祭坛重绘归途 + 小游戏② 朱砂毛笔一笔绘归途符
  // --------------------------------------------------------------------------
  moonlit_altar: {
    id: 'moonlit_altar',
    stageTag: '五境',
    name: '山顶月见祭坛',
    fullTitle: '五境 · 山顶月见祭坛',
    subtitle: '第 4—5 幕 · 朱砂绘归途与百灯破界',
    ambientHint:
      '赤雾翻涌冲击月坛，九尾长老九曜正竭力稳住子夜结界！上前点击「青铜古坛归途主灯」，以朱砂毛笔一笔绘成狐火归途符！',
    lockedUntilLowerRules: true,
    defaultSpawnX: 124,
    cast: [
      {
        id: 'baili',
        name: '九曜',
        roleTitle: '九尾长老',
        species: 'nine_tail_elder',
        x: 452,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sweat',
      },
      {
        id: 'feiyin',
        name: '绯樱',
        roleTitle: '赤狐巫女',
        species: 'red_fox_miko',
        x: 152,
        y: 278,
        facing: 'right',
        pose: 'wave',
        emote: 'sparkle',
        hiddenInitially: true,
      },
      {
        id: 'ali',
        name: '阿狸',
        roleTitle: '狸猫说书人',
        species: 'tanuki_teller',
        x: 214,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'sparkle',
        hiddenInitially: true,
      },
      {
        id: 'moying',
        name: '墨爪',
        roleTitle: '黑猫伞匠',
        species: 'black_cat_artisan',
        x: 508,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sparkle',
        hiddenInitially: true,
      },
      {
        id: 'qingyu',
        name: '白羽',
        roleTitle: '白鹤笛师',
        species: 'white_crane_flutist',
        x: 572,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'music',
        hiddenInitially: true,
      },
    ],
    hotspots: [
      {
        id: 'hs_heart_lantern',
        kind: 'rule',
        x: 320,
        y: 196,
        w: 96,
        h: 82,
        emoji:'◆',
        label: '归途主灯 · 朱砂绘符',
        shortHint: '执朱砂毛笔一笔连缀六枚星点，重绘「狐火归途符」点燃九十九真灯！',
        ruleId: 'heart_lantern_rule',
        minigameId: 'maple_lantern_seal',
        beats: [
          {
            speakerId: 'baili',
            speakerName: '九曜',
            text: '逢魔血枫里世界已全面压境！九十九盏镇魂锚灯濒临熄灭，而你那失落的「第 100 盏本影灯」正死死顶着古咒核心！',
            actions: [{ actorId: 'baili', moveToX: 416, facing: 'left', emote: 'sweat' }],
            stageCue: 'maple_flurry',
            sfxCue: 'chime',
          },
          {
            speakerId: 'baili',
            speakerName: '九曜',
            text: '快接住狐火朱砂古笔！沿主灯星点 1→6 一笔绘成「狐火归途符」——重钉九十九锚灯，把替你扛咒多年的本影召回身畔！',
            actions: [{ actorId: 'baili', pose: 'wave', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '难怪它一直跟着我却从未伤人……绝不让我的影子独自留在血月里世界！我这就一笔绘符，破咒归位！',
            actions: [{ actorId: 'player', moveToX: 274, facing: 'right', hop: true, emote: 'sparkle' }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_baili',
        kind: 'folk',
        x: 452,
        y: 224,
        w: 66,
        h: 76,
        emoji:'◆',
        label: '对话 · 九曜',
        shortHint: '向竭力支撑子夜结界的九尾长老九曜询问破局之法',
        folkNoteId: 'note_baili',
        beats: [
          {
            speakerId: 'baili',
            speakerName: '九曜',
            text: '唔……血月倒悬，老夫九尾灵力已快耗尽。现代游客总把镇魔黄符当枫糖麻薯打折券，却不知这九十九盏灯镇着灭山古咒！',
            actions: [{ actorId: 'baili', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '九曜长老撑住！我们在竹林狐镜下全照明白了——第一百盏无影灯不是外魔，而是我当年遗落在山里的本影！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
          },
          {
            speakerId: 'baili',
            speakerName: '九曜',
            text: '你终于想起来了……那年逢魔赤月降临，你误入鸟居险被血枫古咒吞噬，是老伞匠枫翁亲手剥下你的影子封入百灯替你挡劫。',
            actions: [{ actorId: 'baili', facing: 'left', emote: 'heartbreak' }],
          },
          {
            speakerId: 'baili',
            speakerName: '九曜',
            text: '今夜古咒反扑，你的影子拼死逃出暗匣来寻主，只因唯有本尊亲手绘成「狐火归途符」，才能重新锁死九十九盏镇魂锚！',
            actions: [{ actorId: 'baili', facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来是它在里世界替我守了这么多年！我这就上前执笔绘符，把镇魂阵与我的影子一起接回光明里！',
            actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
            sfxCue: 'chime',
          },
        ],
      },
    ],
    exits: [{ side: 'left', targetScene: 'bamboo_fox_shrine', label: '返回竹林狐面祠' }],
  },
};

export const MAPLE_SCENE_ORDER: MapleSceneId[] = [
  'torii_steps',
  'maple_teahouse',
  'umbrella_workshop',
  'bamboo_fox_shrine',
  'moonlit_altar',
];

// ============================================================================
// ACT 5 CLIMAX FINALE — 百灯破界与跨越百年的回信 (13 Tear-Jerking Beats!)
// Triggered Immediately After Completing Mini-Game ② `maple_lantern_seal`!
// ============================================================================

export const MOONLIT_PARADE_FINALE_BEATS: MapleStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '朱砂最后一笔轰然落定！狐火归途符化作赤金龙纹贯入血月苍穹，整座逢魔里世界的咒符瞬间齐鸣震颤！',
    actions: [
      { actorId: 'baili', show: true, moveToX: 404, facing: 'left', emote: 'sparkle' },
      { actorId: 'player', moveToX: 282, facing: 'right', emote: 'sparkle', hop: true },
    ],
    stageCue: 'moon_parade',
    sfxCue: 'parade',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '漫山九十九盏镇魂锚灯应声炽燃！绯樱、阿狸、墨爪与白羽乘着赤金灯浪齐聚月坛，肆虐百年的血枫古咒被一寸寸压回深渊！',
    actions: [
      { actorId: 'feiyin', show: true, moveToX: 148, facing: 'right', emote: 'sparkle', hop: true },
      { actorId: 'ali', show: true, moveToX: 212, facing: 'right', emote: 'sparkle' },
      { actorId: 'moying', show: true, moveToX: 498, facing: 'left', emote: 'sparkle' },
      { actorId: 'qingyu', show: true, moveToX: 566, facing: 'left', emote: 'music' },
    ],
    stageCue: 'moon_parade',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'baili',
    speakerName: '九曜',
    text: '快看主灯正下方！那盏漂浮的第 100 盏惨白无影灯裂开了——从中步出的，正是与你轮廓分毫不差的「失落本影」！',
    actions: [{ actorId: 'baili', pose: 'wave', emote: 'sparkle' }],
    stageCue: 'moon_parade',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '天呐——你的影子怀里还死死攥着半张焦黑残符，那是当年老伞匠枫翁连同百年小狐灯一并缝进灯芯的护命符！',
    actions: [{ actorId: 'feiyin', pose: 'shock_jump', emote: 'shock', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'moying',
    speakerName: '墨爪',
    text: '原来如此……这些年它在逢魔血枫里世界独自拉扯着古咒，只为了替表世界的你守住平平安安的每一天！',
    actions: [{ actorId: 'moying', facing: 'left', emote: 'heartbreak' }],
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '焦黑残符在暖光中舒展，一道跨越漫长秋夜的熟悉回音，伴着满山赤铜风铃与青竹笛声轻轻拂过耳畔——',
    stageCue: 'chime_rings',
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '「别怕，古咒已被九十九盏镇魂锚灯重新钉死。我替你把那场血月噩梦扛完啦——现在，把影子还给你。」',
    stageCue: 'flute_melody',
    sfxCue: 'flute',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '原来第 100 盏无影灯从来不是索命恶鬼，而是我自己遗忘在血枫暗夜里的影子……欢迎回家。',
    actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
    stageCue: 'moon_parade',
    sfxCue: 'chime',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '呼——总算把血月给按回去了！明早我就去鸟居挂一块十米霓虹告示牌：『镇魔黄符！撕走不换枫糖大福，违者百鬼敲门』！',
    actions: [{ actorId: 'feiyin', pose: 'wave', emote: 'sweat', hop: true }],
    sfxCue: 'click',
  },
  {
    speakerId: 'ali',
    speakerName: '阿狸',
    text: '哈哈哈哈！那我茶屋顺手印一批真·枫糖大福联名优惠券——省得明年游客又把咱们的镇魂锚阵拆成自助餐！',
    actions: [{ actorId: 'ali', pose: 'wave', emote: 'sparkle' }],
  },
  {
    speakerId: 'qingyu',
    speakerName: '白羽',
    text: '看脚下——第一百盏白焰魂芯悄然化作漫天金萤，融回你的足底！失落本影归位，逢魔血月彻底崩解，表世界重归清明！',
    actions: [{ actorId: 'qingyu', facing: 'left', pose: 'wave', emote: 'music' }],
    stageCue: 'flute_melody',
    sfxCue: 'flute',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '抬头看呀！满天浮空咒符全化作温暖红枫，九十九盏镇魂真灯与数百天灯齐飞破晓长空——赤枫古镇天亮啦！',
    actions: [
      { actorId: 'feiyin', pose: 'wave', hop: true, emote: 'sparkle' },
      { actorId: 'moying', emote: 'sparkle' },
    ],
    stageCue: 'moon_parade',
    sfxCue: 'parade',
  },
  {
    speakerId: 'baili',
    speakerName: '九曜',
    text: '百灯重锚，本影归身！愿这片亲手夺回的破晓晨光与漫天灯海，护佑你与你的影子再不分离，平安归返赤枫古镇！',
    actions: [
      { actorId: 'baili', pose: 'wave', emote: 'sparkle', hop: true },
      { actorId: 'player', pose: 'wave', emote: 'sparkle', hop: true },
      { actorId: 'feiyin', emote: 'sparkle' },
      { actorId: 'ali', emote: 'sparkle' },
      { actorId: 'moying', emote: 'sparkle' },
      { actorId: 'qingyu', emote: 'music' },
    ],
    stageCue: 'moon_parade',
    sfxCue: 'parade',
  },
];

// ============================================================================
// Ending Summary Copy
// ============================================================================

export const MAPLE_ENDING_META = {
  emoji:'◆',
  badge: '百灯破界引路人',
  title: '影归破晓 · 九十九锚镇赤枫',
  subtitle: '五幕灵异奇案圆满破局 · 逢魔血月散尽，数百天灯映亮破晓长空',
  epilogue: [
    '狐火归途符落成的那一刻，漫山九十九盏「镇魂锚灯」化作贯通天地的赤金星河，将席卷赤枫山的古老血枫诅咒重新压回深渊。原本令众人惊惶的「第 100 盏无影灯」，竟是你多年前误入逢魔夜时被老伞匠枫翁剥离封存、替你独自扛下血枫噬魂咒的「失落本影」。',
    '在血月里世界濒临崩塌的最后一息，失落本影携着焦黑护命残符缓缓步出灯阵，与你足下重新合而为一。浮空咒符瞬间化作温柔飘落的红枫叶，血月裂解消散，赤枫古镇时隔漫长子夜再度迎来澄澈的破晓晨霞。',
    '绯樱一边擦冷汗一边发誓明天就在鸟居立起「镇魔符概不兑换枫糖大福」的醒目大牌，阿狸、墨爪、白羽与九尾长老九曜则齐聚月坛相视大笑。你低头望向晨光下清清楚楚贴在脚边的完整影子，提灯踏上了归返赤枫古镇的温暖归途。',
  ],
};
