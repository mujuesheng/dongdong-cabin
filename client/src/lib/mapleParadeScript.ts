/**
 * 《赤枫百鬼夜行 · 红灯笼守则录》
 * Pure Story-Driven Furry Autumn Folklore Rule-Mystery Exploration Script & Save Persistence
 *
 * Design principles:
 * - Zero SAN meter, zero HP/combat, zero failure or punishing states.
 * - Atmospheric autumn lantern-lit exploration across 5 interconnected folklore scenes.
 * - Spoiler-free lobby premise & cast intros; 6 folklore lantern rules build smoothly toward
 *   the heartwarming Moonlit Hundred-Lantern Parade Finale.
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
  text: string; // Concise 16..50 Chinese chars for crisp floating speech bubbles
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
  /** Core folklore rule ID (1..6) unlocked upon inspection */
  ruleId?: string;
  /** Character folklore note ID unlocked when speaking to cast member */
  folkNoteId?: string;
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
// Spoiler-Free Lobby Metadata & Folklore Cast Roster
// ============================================================================

export const MAPLE_LOBBY_META = {
  title: '赤枫百鬼夜行 · 红灯笼守则录',
  subtitle: '五处秋枫灯景 · 纯剧情民俗怪谈漫步剧场',
  premise:
    '深秋满月夜，赤枫古镇外的朱红鸟居石阶点亮了绵延百盏红灯笼——山野间的百灯游行如约启幕，却因骤起的秋雾让提灯队伍四散在枫林茶屋、伞坊与竹祠之间。提着一盏暖红纸灯，漫步五处流光溢彩的秋夜古景，收集六条流传百年的「红灯笼守则」，护送走散的秋夜灯队平安登上月见祭坛吧。',
  tags: ['秋枫民俗规则怪谈', '纯剧情漫步探索', '无惩罚无失败', '首通 +180 🍯'],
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
    title: '守则①：风铃响满三声方可回头',
    summary: '鸟居横梁上的赤铜枫铃迎风轻响。若闻身后落叶沙沙，须静候三声清铃落定再转身致意。',
    folkloreNote: '前两声是秋风替山灵拭尘，第三声才是同行伙伴的呼唤；贸然回首易惊散腼腆的枫叶小灵。',
  },
  {
    id: 'amber_tea_rule',
    index: 2,
    numeral: '②',
    sceneId: 'maple_teahouse',
    sceneLabel: '二境 · 枫影古茶屋',
    emoji: '🍵',
    title: '守则②：只饮琥珀焙茶，婉拒无影白盏',
    summary: '铁壶里翻滚的琥珀焙茶带着烟火暖意；而案边映不出灯影的素白小盏，只需微笑轻辞。',
    folkloreNote: '琥珀焙茶能祛散山间秋雾寒气；无影白盏原是敬予山岚过客的露水，莫误饮他人茶礼。',
  },
  {
    id: 'lantern_count_rule',
    index: 3,
    numeral: '③',
    sceneId: 'maple_teahouse',
    sceneLabel: '二境 · 枫影古茶屋',
    emoji: '🏮',
    title: '守则③：切勿在石阶数尽灯笼总数',
    summary: '说书案旁的古灯签载明：秋雾映灯成双成百，行路时只看眼前最暖的一盏，莫逐一细数。',
    folkloreNote: '枫雾折射会让灯火愈数愈多，若执着数清总数，脚步便会在石阶光影里原地打转。',
  },
  {
    id: 'red_umbrella_rule',
    index: 4,
    numeral: '④',
    sceneId: 'umbrella_workshop',
    sceneLabel: '三境 · 油纸伞画坊',
    emoji: '☂️',
    title: '守则④：夜行起雾时须撑朱红纸伞同行',
    summary: '画坊悬满朱红描金油纸伞。薄雾漫过青石板时，共撑一柄朱红纸伞便不会在雾中走散。',
    folkloreNote: '柿漆红伞在月雾里如一朵流动的赤枫，既为旅人指路，也是夜行队伍彼此辨认的温柔信物。',
  },
  {
    id: 'flute_guide_rule',
    index: 5,
    numeral: '⑤',
    sceneId: 'bamboo_fox_shrine',
    sceneLabel: '四境 · 竹林狐面祠',
    emoji: '🪈',
    title: '守则⑤：听见竹笛长音即随红灯归队',
    summary: '月下竹林深处常有悠扬横笛穿雾而来；闻长音时稳步跟随身畔暖红灯火，即可重回大队。',
    folkloreNote: '清越竹笛为山灵引路之音，指引散落各处的提灯小队沿着同一条枫香山径汇合登顶。',
  },
  {
    id: 'heart_lantern_rule',
    index: 6,
    numeral: '⑥',
    sceneId: 'moonlit_altar',
    sceneLabel: '五境 · 山顶月见祭坛',
    emoji: '🌕',
    title: '守则⑥：以真心灯火点亮归途主灯',
    summary: '祭坛青铜灯台迎着金色满月静候点亮；将一路守诺的赤诚暖意注入主灯，百灯夜行便圆满启航。',
    folkloreNote: '六条守则从未意在恐吓旅人，而是古镇与山野相守百年的秋夜礼约——诚心点灯，满山皆归途。',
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
    bio: '守候在朱红鸟居石阶的赤狐巫女，蓬松赤红狐尾尖染着雪白，手持铜铃御币迎接秋夜访客。',
    whisper: '「每逢满月枫红，鸟居风铃总会替远道而来的旅人报信。只要听懂三声清响，就不会迷失在落叶里。」',
  },
  {
    id: 'note_ali',
    actorId: 'ali',
    name: '阿狸',
    role: '狸猫说书人',
    sceneLabel: '二境 · 枫影古茶屋',
    species: 'tanuki_teller',
    speciesLabel: '狸猫',
    bio: '头顶一片红枫叶的狸猫说书人，爱在热气腾腾的铁茶壶边摇着折扇，娓娓道来赤枫古镇的掌故。',
    whisper: '「茶屋最讲究客随主便：热腾腾的琥珀焙茶管够，古灯数不数得清嘛，笑着放下折扇才最自在！」',
  },
  {
    id: 'note_moying',
    actorId: 'moying',
    name: '墨影',
    role: '黑猫灯笼匠',
    sceneLabel: '三境 · 油纸伞画坊',
    species: 'black_cat_artisan',
    speciesLabel: '黑猫',
    bio: '琥珀双眸澄亮的黑猫手艺人，身着炭黑匠人短褂，指尖常沾金粉朱砂，专制油纸伞与红灯笼。',
    whisper: '「每一柄朱红纸伞的伞骨里都熏过枫香，雨雾再浓，只要举起这抹红光，伙伴一眼就能找到你。」',
  },
  {
    id: 'note_qingyu',
    actorId: 'qingyu',
    name: '清羽',
    role: '白鹤笛师',
    sceneLabel: '四境 · 竹林狐面祠',
    species: 'white_crane_flutist',
    speciesLabel: '丹顶白鹤',
    bio: '羽色如雪、额带朱红丹顶的白鹤笛师，身披月青宽袖长衫，常在风吹竹影的狐面祠前吹奏横笛。',
    whisper: '「我的竹笛从不催促行人，只是替晚归的提灯客留一段长音，让风把大家的脚步轻轻牵到一起。」',
  },
  {
    id: 'note_baili',
    actorId: 'baili',
    name: '白璃',
    role: '九尾长老',
    sceneLabel: '五境 · 山顶月见祭坛',
    species: 'nine_tail_elder',
    speciesLabel: '九尾雪狐',
    bio: '立于满月古坛的九尾雪狐长老，九条素白绯尖长尾如云舒展，温和地守护着赤枫百灯的千年之约。',
    whisper: '「守则并非冷冰冰的禁令，而是山野与古镇互相体谅的礼节。有你提灯而来，今夜月色分外温柔。」',
  },
];

// ============================================================================
// Opening Arrival Sequence (Played on Entering Torii Steps)
// ============================================================================

export const MAPLE_INTRO_BEATS: MapleStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '满月升上赤枫山巅，朱红鸟居石阶次第亮起温暖红灯，秋风卷着红枫轻轻掠过石狐灯台。',
    stageCue: 'maple_flurry',
    sfxCue: 'chime',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '呀，是提着赤枫古镇红灯笼的旅人！今夜百灯游行刚起雾，伙伴们在沿途走散了不少呢。',
    actions: [
      { actorId: 'feiyin', facing: 'left', pose: 'wave', emote: 'sparkle' },
      { actorId: 'player', facing: 'right' },
    ],
    stageCue: 'chime_rings',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '别担心，我也带着红灯笼！只要顺着山道收集齐「红灯笼守则」，就能护送大家去月见祭坛吧？',
    actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '正是如此！沿路五处枫景各藏着古老守则，集齐山下五条后，山顶月见祭坛的石阶便会敞开。',
    actions: [{ actorId: 'feiyin', pose: 'idle', emote: 'sparkle' }],
    sfxCue: 'sparkle',
  },
];

// ============================================================================
// Altar Unlock Sequence (Triggered Once All 5 Lower Rules Are Collected!)
// ============================================================================

export const ALTAR_UNLOCK_BEATS: MapleStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '风铃三响、琥珀焙茶、莫数灯总数、朱红纸伞、竹笛长音——山下五条红灯笼守则全部集齐了！',
    actions: [{ actorId: 'player', emote: 'idea', hop: true }],
    stageCue: 'flute_melody',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '竹林深处响起悠远铜铃与清越笛音，薄雾向两侧散开——通往「五境 · 山顶月见祭坛」的石阶大放金光！',
    stageCue: 'maple_flurry',
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '九尾长老白璃一定在山顶月见祭坛等着我们，沿着竹林右侧石阶登顶，点亮归途主灯吧！',
    actions: [{ actorId: 'player', emote: 'sparkle' }],
  },
];

// ============================================================================
// 5 Interconnected Walkable Autumn Folklore Scenes
// ============================================================================

export const MAPLE_SCENES: Record<MapleSceneId, MapleSceneDef> = {
  torii_steps: {
    id: 'torii_steps',
    stageTag: '一境',
    name: '朱红鸟居石阶',
    fullTitle: '一境 · 朱红鸟居石阶',
    subtitle: '秋夜初更 · 满山赤枫与铜铃鸟居',
    ambientHint:
      '漫天红枫飘过朱红鸟居，石狐灯台暖意融融。先查看鸟居风铃或与赤狐巫女绯樱聊聊吧，向右前往枫影古茶屋。',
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
        emote: 'none',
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
        label: '鸟居赤铜风铃',
        shortHint: '仰望朱红鸟居梁下悬垂的赤铜枫叶风铃',
        ruleId: 'wind_chime_rule',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '叮铃——叮铃——叮铃。赤铜枫叶风铃在晚风中连响三声，落叶旋涡温柔地停在石阶两旁。',
            stageCue: 'chime_rings',
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '铃签上朱砂写着：「风铃响满三声方可回头」。原来前两声是秋风拂叶，第三声才是招呼！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'feiyin',
            speakerName: '绯樱',
            text: '真聪明！听完三声再回头微笑，连藏在石狐灯后的小枫灵都会安心给你照路呢。',
            actions: [{ actorId: 'feiyin', moveToX: 392, facing: 'left', emote: 'sparkle' }],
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
        label: '对话 · 绯樱',
        shortHint: '向赤狐巫女绯樱请教秋夜红灯笼守则的由来',
        folkNoteId: 'note_feiyin',
        beats: [
          {
            speakerId: 'feiyin',
            speakerName: '绯樱',
            text: '每年红枫最盛的满月夜，山野伙伴都会提着红灯笼聚成百灯游行，向古镇道一声秋安。',
            actions: [{ actorId: 'feiyin', facing: 'left', pose: 'wave', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来「百鬼夜行」并不是可怕的传说，而是一场温柔热闹的秋夜提灯巡游呀！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'sparkle' }],
          },
          {
            speakerId: 'feiyin',
            speakerName: '绯樱',
            text: '嘻嘻，正是如此！前方枫影古茶屋的阿狸掌柜知道两条老守则，快去喝口热茶听他说书吧。',
            actions: [{ actorId: 'feiyin', pose: 'idle', emote: 'none' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [{ side: 'right', targetScene: 'maple_teahouse', label: '枫影古茶屋' }],
  },

  maple_teahouse: {
    id: 'maple_teahouse',
    stageTag: '二境',
    name: '枫影古茶屋',
    fullTitle: '二境 · 枫影古茶屋',
    subtitle: '秋夜二更 · 铁壶焙茶与障子枫影',
    ambientHint:
      '暖黄障子门映着摇曳枫影，铁壶茶香扑鼻。茶案与说书灯签似乎各藏一条守则，向左回鸟居，向右去油纸伞画坊。',
    defaultSpawnX: 108,
    cast: [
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
        label: '铁壶琥珀焙茶案',
        shortHint: '查看冒着白汽的铸铁茶壶与一旁无影素白茶盏',
        ruleId: 'amber_tea_rule',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '铸铁壶里正煮着金红透亮的琥珀焙茶，可旁边那只素白小盏在灯下竟然没有影子！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
            stageCue: 'tea_steam',
            sfxCue: 'paper',
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '嘿嘿，好眼力！热琥珀焙茶是给旅人驱寒的，那只无影白盏盛的是山露，留给雾灵小客呢！',
            actions: [{ actorId: 'ali', moveToX: 422, facing: 'left', emote: 'sparkle', hop: true }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '记下守则②：「只饮琥珀焙茶，婉拒无影白盏」！既暖了身子，也不失待客礼数。',
            actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
            sfxCue: 'sparkle',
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
        label: '说书古灯签卷',
        shortHint: '翻阅说书案旁记载石阶红灯笼奇事的折卷',
        ruleId: 'lantern_count_rule',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '展开暖灯映照的旧竹签卷，泛黄宣纸上工整写着：「切勿在石阶数尽灯笼总数」。',
            stageCue: 'tea_steam',
            sfxCue: 'paper',
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '啪的一声惊堂木！秋雾里每一滴露水都能映出一盏红灯，真要挨个数呀，数到天亮也走不出石阶！',
            actions: [{ actorId: 'ali', facing: 'left', pose: 'wave', emote: 'music' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来守则③是提醒大家别迷失在倒影里——只需跟着眼前最亮最暖的灯往前走就好！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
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
        label: '对话 · 阿狸',
        shortHint: '听狸猫说书人阿狸讲赤枫茶屋与油纸伞画坊的趣闻',
        folkNoteId: 'note_ali',
        beats: [
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '来来来，喝盏热焙茶歇歇脚！今晚起雾早，不少提灯的小家伙都在我窗影外探头探脑呢。',
            actions: [{ actorId: 'ali', facing: 'left', pose: 'wave', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '阿狸先生头顶这片枫叶一直在晃呢，前面油纸伞画坊那边雾气浓吗？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'sparkle' }],
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '浓着呢！不过黑猫灯笼匠墨影手艺一绝，去他画坊借一柄朱红油纸伞的诀窍，包管雾里不迷路！',
            actions: [{ actorId: 'ali', pose: 'idle', emote: 'idea' }],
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

  umbrella_workshop: {
    id: 'umbrella_workshop',
    stageTag: '三境',
    name: '油纸伞画坊',
    fullTitle: '三境 · 油纸伞画坊',
    subtitle: '秋夜三更 · 悬空朱红纸伞与金墨丹青',
    ambientHint:
      '满屋悬垂着朱红描金的油纸伞，案上墨香犹存。黑猫灯笼匠墨影正在修描伞面，向右可踏入竹林狐面祠。',
    defaultSpawnX: 112,
    cast: [
      {
        id: 'moying',
        name: '墨影',
        roleTitle: '黑猫灯笼匠',
        species: 'black_cat_artisan',
        x: 452,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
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
        label: '描金朱红油纸伞',
        shortHint: '端详画架上刚描完金枫纹样的朱红油纸伞',
        ruleId: 'red_umbrella_rule',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '好精致的朱红纸伞！伞沿垂着一圈金枫流苏，提灯照上去就像一轮暖融融的小红月。',
            actions: [{ actorId: 'player', facing: 'right', emote: 'sparkle' }],
            stageCue: 'mist_umbrella',
            sfxCue: 'paper',
          },
          {
            speakerId: 'moying',
            speakerName: '墨影',
            text: '这是守则④的要诀：「夜行起雾时须撑朱红纸伞同行」。伞面刷了枫香柿漆，雾再白也遮不住红光。',
            actions: [{ actorId: 'moying', moveToX: 404, facing: 'left', emote: 'idea' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来撑起朱红纸伞既能挡露水，又能让走散的同伴一眼望见！我把守则④牢牢记进手账啦！',
            actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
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
        label: '对话 · 墨影',
        shortHint: '与黑猫灯笼匠墨影聊聊制伞工艺与竹林传来的笛声',
        folkNoteId: 'note_moying',
        beats: [
          {
            speakerId: 'moying',
            speakerName: '墨影',
            text: '别看我总冷着一张黑猫脸，给每盏红灯笼糊纸、画枫纹的时候，心里其实暖得很。',
            actions: [{ actorId: 'moying', facing: 'left', emote: 'none' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '墨影师傅的手艺真厉害！刚刚是不是从右边的竹林里飘来一阵很清澈的笛声？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'music' }],
          },
          {
            speakerId: 'moying',
            speakerName: '墨影',
            text: '那是白鹤笛师清羽在竹林狐面祠吹引路曲呢。带上我这柄红伞的祝福，去竹林找他吧！',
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

  bamboo_fox_shrine: {
    id: 'bamboo_fox_shrine',
    stageTag: '四境',
    name: '竹林狐面祠',
    fullTitle: '四境 · 竹林狐面祠',
    subtitle: '秋夜四更 · 月影翠竹与木雕狐面',
    ambientHint:
      '银白月光洒进沙沙作响的翠竹林，木架挂满精致狐面。白鹤笛师清羽正静立吹笛，集齐五条守则即可向右登顶祭坛。',
    defaultSpawnX: 112,
    cast: [
      {
        id: 'qingyu',
        name: '清羽',
        roleTitle: '白鹤笛师',
        species: 'white_crane_flutist',
        x: 454,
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
        label: '狐面架与引路竹笛',
        shortHint: '聆听狐面祠前的清越竹笛长音并细看红穗笛谱',
        ruleId: 'flute_guide_rule',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '一缕清澈悠长的竹笛声穿透竹梢月雾，木架上的笑脸狐面在暖红灯火下轻轻晃动。',
            stageCue: 'flute_melody',
            sfxCue: 'flute',
          },
          {
            speakerId: 'qingyu',
            speakerName: '清羽',
            text: '此乃守则⑤：「听见竹笛长音即随红灯归队」。雾中偶有萤火流光，唯竹笛与红灯同往山顶。',
            actions: [{ actorId: 'qingyu', moveToX: 402, facing: 'left', emote: 'music' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '笛声真的让人心里一下子安静下来！只要跟着这缕长音和暖红灯火，谁都不会掉队！',
            actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_qingyu',
        kind: 'folk',
        x: 454,
        y: 224,
        w: 64,
        h: 74,
        emoji: '🦢',
        label: '对话 · 清羽',
        shortHint: '与丹顶白鹤笛师清羽谈论月夜笛音与山顶祭坛',
        folkNoteId: 'note_qingyu',
        beats: [
          {
            speakerId: 'qingyu',
            speakerName: '清羽',
            text: '竹林夜风微凉，能在此处听完一曲《赤枫归灯》，旅人果然有颗沉静温柔的心。',
            actions: [{ actorId: 'qingyu', facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '清羽前辈的笛声太动听啦！沿着竹林往右走，就能登上山顶月见祭坛见到九尾长老吗？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'qingyu',
            speakerName: '清羽',
            text: '待山下五条红灯笼守则齐备，云阶便会自行亮起。届时我亦会随你吹笛同登月坛。',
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

  moonlit_altar: {
    id: 'moonlit_altar',
    stageTag: '五境',
    name: '山顶月见祭坛',
    fullTitle: '五境 · 山顶月见祭坛',
    subtitle: '满月中天 · 金轮古坛与归途主灯',
    ambientHint:
      '硕大的金色满月悬于山巅，九尾长老白璃静候在青铜古灯台旁。与白璃对话或上前点亮「归途主灯」，迎接百灯大游行！',
    lockedUntilLowerRules: true,
    defaultSpawnX: 124,
    cast: [
      {
        id: 'baili',
        name: '白璃',
        roleTitle: '九尾长老',
        species: 'nine_tail_elder',
        x: 452,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sparkle',
      },
      {
        id: 'feiyin',
        name: '绯樱',
        roleTitle: '赤狐巫女',
        species: 'red_fox_miko',
        x: 158,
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
        name: '墨影',
        roleTitle: '黑猫灯笼匠',
        species: 'black_cat_artisan',
        x: 526,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sparkle',
        hiddenInitially: true,
      },
      {
        id: 'qingyu',
        name: '清羽',
        roleTitle: '白鹤笛师',
        species: 'white_crane_flutist',
        x: 576,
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
        emoji: '🌕',
        label: '青铜古坛归途主灯',
        shortHint: '以手中红灯与一路诚心，点亮山顶祭坛的归途主灯',
        ruleId: 'heart_lantern_rule',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '这就是山顶的青铜古灯台！我举起手中的红灯笼，把一路收齐的五条守则心意轻轻递过去……',
            actions: [{ actorId: 'player', moveToX: 276, facing: 'right', emote: 'sparkle', hop: true }],
            stageCue: 'moon_parade',
            sfxCue: 'chime',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '轰然一声温柔暖响！归途主灯燃起耀眼金红灯火，守则⑥「以真心灯火点亮归途主灯」圆满应验！',
            stageCue: 'moon_parade',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'baili',
            speakerName: '白璃',
            text: '善哉，远道而来的提灯旅人。主灯已明，山间走散的红灯队伍全都看见归途之光了！',
            actions: [{ actorId: 'baili', moveToX: 396, facing: 'left', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'parade',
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
        label: '对话 · 白璃',
        shortHint: '向月见祭坛的九尾长老白璃致意并聆听最终守则',
        folkNoteId: 'note_baili',
        beats: [
          {
            speakerId: 'baili',
            speakerName: '白璃',
            text: '欢迎登上月见祭坛。你一路遵守风铃、焙茶、莫数灯、红伞与竹笛之礼，山野皆感你的善意。',
            actions: [{ actorId: 'baili', facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '白璃长老的九条白尾在月光下好温柔！原来六条红灯笼守则，都是彼此照顾的温暖约定呀。',
            actions: [{ actorId: 'player', facing: 'right', emote: 'sparkle' }],
          },
          {
            speakerId: 'baili',
            speakerName: '白璃',
            text: '正是如此。去点亮中央的青铜归途主灯吧，让今夜的「月见百灯大游行」为赤枫古镇照亮整片秋空！',
            actions: [{ actorId: 'baili', pose: 'wave', emote: 'sparkle' }],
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
// Heartwarming Moonlit Hundred-Lantern Parade Finale (6/6 Rules Complete!)
// ============================================================================

export const MOONLIT_PARADE_FINALE_BEATS: MapleStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '金色满月倾泻清辉，山道上百盏红灯如星河汇流——绯樱、阿狸、墨影与清羽提灯踏歌齐聚月坛！',
    actions: [
      { actorId: 'baili', show: true, moveToX: 392, facing: 'left', emote: 'sparkle' },
      { actorId: 'feiyin', show: true, moveToX: 152, facing: 'right', emote: 'sparkle', hop: true },
      { actorId: 'ali', show: true, moveToX: 214, facing: 'right', emote: 'sparkle' },
      { actorId: 'moying', show: true, moveToX: 506, facing: 'left', emote: 'sparkle' },
      { actorId: 'qingyu', show: true, moveToX: 568, facing: 'left', emote: 'music' },
      { actorId: 'player', moveToX: 286, facing: 'right', emote: 'sparkle' },
    ],
    stageCue: 'moon_parade',
    sfxCue: 'parade',
  },
  {
    speakerId: 'feiyin',
    speakerName: '绯樱',
    text: '太好啦！鸟居风铃连响三声之后，走散在枫林里的小灯灵全都乖乖跟着暖光爬上山啦！',
    actions: [{ actorId: 'feiyin', pose: 'wave', hop: true, emote: 'sparkle' }],
    stageCue: 'moon_parade',
  },
  {
    speakerId: 'ali',
    speakerName: '阿狸',
    text: '哈哈，我也背了一大壶热腾腾的琥珀焙茶上山！今晚不说怪谈，只赏满月、喝好茶！',
    actions: [{ actorId: 'ali', pose: 'wave', hop: true, emote: 'sparkle' }],
  },
  {
    speakerId: 'moying',
    speakerName: '墨影',
    text: '我新糊的百盏红灯笼与朱红纸伞全派上用场了……哼，算你们今夜没白费我的手艺。',
    actions: [{ actorId: 'moying', facing: 'left', emote: 'sparkle' }],
  },
  {
    speakerId: 'qingyu',
    speakerName: '清羽',
    text: '竹笛长音既起，红灯百盏齐升。请随这一曲秋夜清音，共赏赤枫山一年一度的百灯长河吧。',
    actions: [{ actorId: 'qingyu', facing: 'left', pose: 'wave', emote: 'music' }],
    sfxCue: 'flute',
  },
  {
    speakerId: 'baili',
    speakerName: '白璃',
    text: '六条守则已成佳话，九尾拂月赠君清安。愿这盏红灯笼的暖光，伴你回到灯火可亲的赤枫古镇！',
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
  badge: '赤枫百灯引路人',
  title: '月见百灯大游行 · 圆满归途！',
  subtitle: '六条红灯笼守则齐备 · 百盏天灯映亮满月赤枫山',
  epilogue: [
    '归途主灯燃起的那一刻，赤枫山谷的秋雾化作漫天金红萤光。数百盏红灯笼自朱红鸟居蜿蜒而上，与夜空中缓缓升起的孔明灯连成一条温暖璀璨的秋夜星河。',
    '绯樱摇响三声清脆铜铃，阿狸捧出滚烫香醇的琥珀焙茶，墨影为每位旅人撑起描金朱红纸伞，清羽在银白月色下吹起悠扬横笛，九尾长老白璃微笑颔首，为赤枫古镇许下岁岁平安的秋夜祈愿。',
    '原来流传百年的「赤枫百鬼夜行」，从来不是令人畏惧的传说，而是一场山灵与旅人彼此守诺、以真心灯火相迎的温柔盛典。',
  ],
};
