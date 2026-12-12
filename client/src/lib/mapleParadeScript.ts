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

export function loadMapleParadeSave(): MapleParadeSave {
  try {
    const raw = localStorage.getItem(MAPLE_PARADE_SAVE_KEY);
    if (!raw) {
      return { ...DEFAULT_MAPLE_PARADE_SAVE, discoveredRules: [], collectedNotes: [] };
    }
    const parsed = JSON.parse(raw) as Partial<MapleParadeSave> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_MAPLE_PARADE_SAVE, discoveredRules: [], collectedNotes: [] };
    }
    return {
      cleared: Boolean(parsed.cleared),
      rewardClaimed: Boolean(parsed.rewardClaimed),
      discoveredRules: Array.isArray(parsed.discoveredRules)
        ? parsed.discoveredRules.filter((v): v is string => typeof v === 'string')
        : [],
      collectedNotes: Array.isArray(parsed.collectedNotes)
        ? parsed.collectedNotes.filter((v): v is string => typeof v === 'string')
        : [],
      clearCount: typeof parsed.clearCount === 'number' ? Math.max(0, parsed.clearCount) : 0,
    };
  } catch {
    return { ...DEFAULT_MAPLE_PARADE_SAVE, discoveredRules: [], collectedNotes: [] };
  }
}

export function saveMapleParadeSave(next: MapleParadeSave): MapleParadeSave {
  try {
    localStorage.setItem(MAPLE_PARADE_SAVE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event('dongdong:maple-parade-changed'));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function isMapleParadeCleared(): boolean {
  return loadMapleParadeSave().cleared;
}

export function recordMapleParadeRule(ruleId: string): MapleParadeSave {
  const cur = loadMapleParadeSave();
  if (cur.discoveredRules.includes(ruleId)) return cur;
  return saveMapleParadeSave({
    ...cur,
    discoveredRules: [...cur.discoveredRules, ruleId],
  });
}

export function recordMapleParadeNote(noteId: string): MapleParadeSave {
  const cur = loadMapleParadeSave();
  if (cur.collectedNotes.includes(noteId)) return cur;
  return saveMapleParadeSave({
    ...cur,
    collectedNotes: [...cur.collectedNotes, noteId],
  });
}

export function recordMapleParadeClear(): {
  save: MapleParadeSave;
  isFirstClear: boolean;
} {
  const cur = loadMapleParadeSave();
  const isFirstClear = !cur.rewardClaimed;
  const next = saveMapleParadeSave({
    ...cur,
    cleared: true,
    rewardClaimed: true,
    discoveredRules: MAPLE_RULES.map((r) => r.id),
    clearCount: cur.clearCount + 1,
  });
  return { save: next, isFirstClear };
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
    title: '空心伪伞与月下青竹照影笛',
    sceneId: 'bamboo_fox_shrine',
    summary: '识破空心红伞藏匿的白焰灵芯，吹响狐镜五音古调震碎假月光，揭晓百年真相！',
  },
  {
    act: 4,
    pillLabel: '第 4/5 幕 · 朱砂一笔绘归途',
    title: '红月祭坛重绘狐火归途符',
    sceneId: 'moonlit_altar',
    summary: '登顶月见祭坛支援九尾长老九曜，亲执朱砂毛笔一笔绘成归途符，重燃九十九灯。',
  },
  {
    act: 5,
    pillLabel: '第 5/5 幕 · 百灯破界重逢',
    title: '百灯破界与跨越百年的回信',
    sceneId: 'moonlit_altar',
    summary: '赤金真灯照亮鸟居下尘封百年的小狐灯，读出迟到百秋的回信，迎回赤枫黎明。',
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
  tags: ['五幕民俗悬疑推理', '无影伪人心理博弈', '青竹笛 + 朱砂符双交互', '首通 +180 🍯'],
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
    emoji: '🎐',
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
    emoji: '🍵',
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
    emoji: '🏮',
    title: '守则③：九十九灯归人路，第一百灯锁秋魂',
    summary: '说书案旁的百年灯籍记载：一百年前灯会山崩之夜，唯独第一百盏灯从未回到月见祭坛。',
    folkloreNote: '若任由第一百盏无影灯登上祭坛合拢灯阵，整座赤枫山将被永久锁死在无尽秋夜子时。',
  },
  {
    id: 'red_umbrella_rule',
    index: 4,
    numeral: '④',
    sceneId: 'umbrella_workshop',
    sceneLabel: '三境 · 油纸伞画坊',
    emoji: '☂️',
    title: '守则④：空心伪伞藏白焰，真红柿漆破迷雾',
    summary: '画架上一柄朱红纸伞的中心竹骨被掏空，内壁残留着被盗走的「白焰灵芯」灰烬。',
    folkloreNote: '这门掏骨收榫的绝技属于百年前失踪的创坊宗师「枫翁」；墨爪赠你真红伞抵御赤雾。',
  },
  {
    id: 'flute_guide_rule',
    index: 5,
    numeral: '⑤',
    sceneId: 'bamboo_fox_shrine',
    sceneLabel: '四境 · 竹林狐面祠',
    emoji: '🪈',
    title: '守则⑤：狐镜五音破假月，照出百年伞匠魂',
    summary: '吹奏「宫·商·角·徵·羽」七音古调震碎假月光——五位引路人皆有真影，无影者竟是百年伞匠执念！',
    folkloreNote: '枫翁在百年山崩中与幼女失散，盗取白焰灵芯锁住子夜，只为不让女儿的魂灯在天亮后消散。',
  },
  {
    id: 'heart_lantern_rule',
    index: 6,
    numeral: '⑥',
    sceneId: 'moonlit_altar',
    sceneLabel: '五境 · 山顶月见祭坛',
    emoji: '🌕',
    title: '守则⑥：朱砂一笔绘归途，百灯照亮百年信',
    summary: '以朱砂毛笔一笔绘成狐火归途符，重燃九十九盏真灯——照出鸟居下女儿尘封百秋的回信。',
    folkloreNote: '真正的守则从不靠驱逐熄灭执念，而是用满山暖光照亮未完的归途，让等待之人安心迎晓。',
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
    whisper: '「我亲手数了三遍——今晚整整多出一盏无影灯。别轻信任何人，哪怕他们笑着递给你热茶。」',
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
    whisper: '「百年前那一夜我没能留住山崩，但今夜，我们终于能替那位等了百年的父亲递上迟到的回音。」',
  },
];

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
    text: '大错特错！九十九盏开归途，一百盏封死子夜！一旦百灯合拢，全山都会永堕午夜、再无黎明！',
    actions: [{ actorId: 'feiyin', facing: 'left', pose: 'idle', emote: 'anger' }],
    sfxCue: 'paper',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '话音未落，鸟居横梁上的赤铜枫铃竟在无风之夜骤然逆转，发出一连串渗人清响！',
    stageCue: 'chime_rings',
    sfxCue: 'chime',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '无风逆响……糟了！「无影灯魅」已盗走某位引路人的面皮混进山道！快查那只风铃，我们逐一揪出伪装者！',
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
    text: '七音「宫·商·角·徵·羽」穿破赤月浓雾！狐面祠木面齐声共鸣，一道银白月镜轰然照透整片竹林！',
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
    text: '什么？！低头看石板——绯樱、阿狸、墨爪、白羽……我们每一个人在月镜下都有清清楚楚的影子！',
    actions: [{ actorId: 'feiyin', pose: 'shock_jump', emote: 'shock', hop: true }],
    stageCue: 'flute_melody',
  },
  {
    speakerId: 'ali',
    speakerName: '阿狸',
    text: '折扇都快惊掉了！既然五位引路人全无假冒，那盏紧随我们、无影无踪的「第一百盏灯」究竟是谁？！',
    actions: [{ actorId: 'ali', emote: 'sweat' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '别只看地面——抬头看竹林雾心！那柄自己缓缓旋转的空心红伞里，藏着一缕没有影子的白焰！',
    actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
    stageCue: 'mist_umbrella',
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '清越笛音震碎假月幻象！白焰灵芯在空心伞骨中展开，赫然映出一位佝偻却温柔的百岁匠人虚影！',
    stageCue: 'maple_flurry',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'moying',
    speakerName: '墨爪',
    text: '这背影……是百年前创坊的油纸伞大宗师「枫翁」！那枚白焰灵芯，竟是他亲手糊了一百年的引路灯！',
    actions: [{ actorId: 'moying', pose: 'shock_jump', emote: 'heartbreak', hop: true }],
  },
  {
    speakerId: 'qingyu',
    speakerName: '白羽',
    text: '百年前的满月灯会突发山崩，枫翁拼死护住整条山道的归人，却唯独弄丢了提着小狐灯的幼女「枫芽」……',
    actions: [{ actorId: 'qingyu', facing: 'left', emote: 'heartbreak' }],
    stageCue: 'flute_melody',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '原来如此……他盗走第一百盏白焰灵芯并非为了作祟，而是想把赤枫山永冻在秋夜子时，怕天一亮女儿的魂灯就散了！',
    actions: [{ actorId: 'feiyin', emote: 'heartbreak' }],
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '山巅忽传雷鸣般的结界震颤，赤雾翻涌冲向高天！竹林右侧的金色云阶在笛光中轰然贯通「五境 · 山顶月见祭坛」！',
    stageCue: 'moon_parade',
    sfxCue: 'door',
  },
  {
    speakerId: 'qingyu',
    speakerName: '白羽',
    text: '子夜结界即将崩塌，九尾长老九曜正在山顶苦撑！快携真灯登顶，以朱砂重绘归途符解开枫翁的百年心结！',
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
        emoji: '🎐',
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
        emoji: '🦊',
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
        emoji: '🍵',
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
        emoji: '🏮',
        label: '百年灯籍签卷',
        shortHint: '翻阅说书案旁封存百年的赤枫百灯清点旧籍',
        ruleId: 'lantern_count_rule',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '摊开泛黄灯籍，朱笔赫然写着：「九十九灯归人路，第一百灯锁秋魂。百年前灯会山崩，缺灯一盏。」',
            stageCue: 'tea_steam',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来百年前那场山崩，队伍唯独少了一盏未归祭坛的灯！今夜多出的第一百盏，难道是百年前的失踪灯？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '嘿，好敏锐的脑子！百年前那盏丢在山崩里的灯，正是由油纸伞画坊的老东家亲手糊制的……',
            actions: [{ actorId: 'ali', facing: 'left', emote: 'idea' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '柿漆气味、伞坊急铃、还有百年前的旧灯籍——所有矛头全都指向右侧的「三境 · 油纸伞画坊」！',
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
        emoji: '🦝',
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
  // SCENE 3 (ACT 3A): 油纸伞工坊的空心伪伞
  // --------------------------------------------------------------------------
  umbrella_workshop: {
    id: 'umbrella_workshop',
    stageTag: '三境',
    name: '油纸伞画坊',
    fullTitle: '三境 · 油纸伞画坊',
    subtitle: '第 3 幕（上）· 油纸伞工坊的空心伪伞',
    ambientHint:
      '满室悬垂朱红油纸伞，空气弥漫焦竹与柿漆异味。查验画架上那柄透着寒气的「空心伪伞」，与黑猫伞匠墨爪当面质证！',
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
        emoji: '☂️',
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
            text: '指尖轻叩空心竹骨，一撮泛着冷幽幽银光的「白焰灵芯灰」簌簌落下，连周遭烛火都被瞬间压暗！',
            stageCue: 'chime_rings',
            sfxCue: 'chime',
          },
          {
            speakerId: 'moying',
            speakerName: '墨爪',
            text: '这……这绝不是我的手法！能把三寸老竹掏成空心暗匣却丝毫不伤伞面，是百年前创坊宗师「枫翁」的独门绝技！',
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
        emoji: '🐈‍⬛',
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
        x: 468,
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
        emoji: '🪈',
        label: '狐镜青竹笛 · 吹奏照影',
        shortHint: '吹奏「狐镜五音古调」七音旋律，强制无影灯魅现出真影！',
        ruleId: 'flute_guide_rule',
        minigameId: 'maple_bamboo_flute',
        beats: [
          {
            speakerId: 'qingyu',
            speakerName: '白羽',
            text: '来得正好！那缕盗走的「白焰灵芯」就在这片竹雾之中——寻常灯火已照不穿它的幻月伪装！',
            actions: [{ actorId: 'qingyu', moveToX: 416, facing: 'left', emote: 'idea' }],
            stageCue: 'flute_melody',
            sfxCue: 'flute',
          },
          {
            speakerId: 'qingyu',
            speakerName: '白羽',
            text: '唯以这支狐面祠青竹笛，依「宫·商·角·徵·羽」循光吹满七音「狐镜古调」，方能令无影伪装现出真形！',
            actions: [{ actorId: 'qingyu', pose: 'wave', emote: 'music' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '把青竹笛交给我！循着金色流萤吹奏七音古调——无论伪装者是谁，今夜就在这片月色下现身吧！',
            actions: [{ actorId: 'player', facing: 'right', hop: true, emote: 'sparkle' }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_qingyu',
        kind: 'folk',
        x: 468,
        y: 224,
        w: 64,
        h: 74,
        emoji: '🦢',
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
        emoji: '🖌️',
        label: '归途主灯 · 朱砂绘符',
        shortHint: '执朱砂毛笔一笔连缀六枚星点，重绘「狐火归途符」点燃九十九真灯！',
        ruleId: 'heart_lantern_rule',
        minigameId: 'maple_lantern_seal',
        beats: [
          {
            speakerId: 'baili',
            speakerName: '九曜',
            text: '结界裂纹已逼近主灯！枫翁百年执念化作赤雾，强行驱散只会令他与未了心愿一同湮灭！',
            actions: [{ actorId: 'baili', moveToX: 416, facing: 'left', emote: 'sweat' }],
            stageCue: 'maple_flurry',
            sfxCue: 'chime',
          },
          {
            speakerId: 'baili',
            speakerName: '九曜',
            text: '接住这支蘸满狐火朱砂的古笔——在归途主灯灯面上按星点 1→6 一笔绘成「狐火归途符」，以真灯照彻百年旧路！',
            actions: [{ actorId: 'baili', pose: 'wave', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '绝不让这位父亲独自留在冷雾里！我这就落笔绘符，替他把百年前失散的那段路彻底照亮！',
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
        emoji: '🦊',
        label: '对话 · 九曜',
        shortHint: '向竭力支撑子夜结界的九尾长老九曜询问破局之法',
        folkNoteId: 'note_baili',
        beats: [
          {
            speakerId: 'baili',
            speakerName: '九曜',
            text: '唔……九尾灵力已快耗尽。赤月倒悬于顶，若子夜结界碎裂，赤枫古镇将被永远困在深秋寒夜。',
            actions: [{ actorId: 'baili', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '九曜长老撑住！我们在竹林照出了真相——第一百盏无影灯，其实是百年前寻女的伞匠枫翁！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
          },
          {
            speakerId: 'baili',
            speakerName: '九曜',
            text: '原来是你看穿了无影茶盏与空心伪伞……难怪竹林笛音如此澄澈，竟连老夫也险些错怪了那位可怜的父亲。',
            actions: [{ actorId: 'baili', facing: 'left', emote: 'heartbreak' }],
          },
          {
            speakerId: 'baili',
            speakerName: '九曜',
            text: '百年前山崩之夜，我曾见一只小小狐灯平安穿过鸟居。快去中央主灯亲笔绘下「狐火归途符」吧！',
            actions: [{ actorId: 'baili', facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '明白了！只要主灯重燃九十九盏真灯，定能把百年前没送到的回信带到枫翁眼前！',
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
    text: '朱砂最后一笔稳稳落定！狐火归途符化作赤金龙纹冲霄而起，青铜主灯骤然绽放出宛如破晓朝阳的暖光！',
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
    text: '山道九十九盏红灯应声同明！绯樱、阿狸、墨爪与白羽乘着璀璨灯潮齐聚月见祭坛，翻涌的子夜赤雾寸寸消融！',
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
    text: '快看！赤金真灯的光柱并未驱散枫翁的百年残影，反而沿着山道一路向下，直照向最底端的朱红鸟居！',
    actions: [{ actorId: 'baili', pose: 'wave', emote: 'sparkle' }],
    stageCue: 'moon_parade',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '啊——鸟居最下级石阶的青苔深处，竟静静悬着一盏饱经百年风雨、却始终未曾熄灭的迷你小狐灯！',
    actions: [{ actorId: 'feiyin', pose: 'shock_jump', emote: 'shock', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'moying',
    speakerName: '墨爪',
    text: '那是枫翁当年亲手糊给幼女「枫芽」的小狐灯！金光照透灯纸——里面竟压着一封尘封百年的稚嫩回信！',
    actions: [{ actorId: 'moying', facing: 'left', emote: 'heartbreak' }],
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '暖光拂过泛黄宣纸，一道跨越百个深秋的清脆童声，伴着满山风铃与竹笛清音轻轻回荡在月坛上空——',
    stageCue: 'chime_rings',
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '「爹爹，百年前山崩那夜，白鹤哥哥和赤狐姐姐早早接住了我，我提着您做的小狐灯，早就平安走过归途啦。」',
    stageCue: 'flute_melody',
    sfxCue: 'flute',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '「您别再独自守在冷雾里替我留灯啦——快放下第一百盏无影灯，让赤枫山的黎明升起来吧。」',
    stageCue: 'moon_parade',
    sfxCue: 'chime',
  },
  {
    speakerId: 'ali',
    speakerName: '阿狸',
    text: '呼……大伙儿瞧见没？雾心那道百岁伞匠的虚影，朝着小狐灯深深一揖，百年来头一回露出了安详笑颜。',
    actions: [{ actorId: 'ali', pose: 'wave', emote: 'sparkle' }],
  },
  {
    speakerId: 'qingyu',
    speakerName: '白羽',
    text: '第一百盏白焰灵芯悄然熄灭，化作漫天金红流萤汇入九十九盏归途灯——百年心结已解，子夜之锁彻底破除。',
    actions: [{ actorId: 'qingyu', facing: 'left', pose: 'wave', emote: 'music' }],
    stageCue: 'flute_melody',
    sfxCue: 'flute',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '原来「第一百盏无影灯」从来不是作祟恶鬼，而是一位父亲在百年寒雾里，迟迟不忍熄灭的爱与牵挂……',
    actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '抬头看呀！数百盏天灯正越过赤枫山巅，迎着东方初露的晨霞缓缓升空——赤枫古镇的黎明终于如约而至！',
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
    text: '百灯破界，百年重逢。愿这封迟到百秋的灯下回信与漫天灯海，护佑你平安归返灯火可亲的赤枫古镇！',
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
  emoji: '🌕',
  badge: '百灯破界引路人',
  title: '百灯破界 · 跨越百年的灯下回信',
  subtitle: '五幕秋枫奇案圆满终结 · 数百天灯映亮赤枫破晓长空',
  epilogue: [
    '狐火归途符落成的那一刻，九十九盏红灯化作贯通天地的璀璨星河，彻底驱散了笼罩赤枫山百年的子夜赤雾。原本令众人惊疑的「第一百盏无影灯」，竟是百年前山崩中与幼女失散的伞匠宗师枫翁——他用空心红伞藏匿白焰灵芯锁住午夜，只怕天亮之后女儿的魂灯彻底熄灭。',
    '真灯暖光并未驱逐这位痴守百年的父亲，而是温柔照亮了朱红鸟居最底端那盏百年不灭的小狐灯。女儿枫芽迟到百秋的回信随风铃与笛声响彻山谷：「爹爹，我百年前就平安渡过归途啦，别再守在冷雾里，让黎明升起来吧。」',
    '枫翁含笑化萤而去，绯樱、阿狸、墨爪、白羽与九尾长老九曜齐聚月坛，目送数百盏天灯飞向东方初晓的霞光。原来「赤枫百鬼夜行」流传百年的真正守则，从来不是恐惧与驱逐，而是以真心灯火照亮每一段未竟的归途。',
  ],
};
