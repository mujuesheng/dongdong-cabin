/**
 * 《暴风雪山庄 · 雪松古堡密室录》
 * Five-Act Agatha-Christie-Caliber Locked-Room Conspiracy & Counter-Trap Thriller
 *
 * Architecture:
 * - 100% compatible with `snowstormManorRenderer.ts` (`ManorRoomId`, `ManorStageCue`, cast sprite IDs).
 * - Spoiler-free lobby briefing & 5-suspect roster.
 * - 5 dramatic acts (60+ razor-sharp narrative beats) with 3 escalating twists:
 *   Act 1: Snapped Bridge & 23:17 Locked-Room Disappearance (Hall + Dining)
 *   Act 2: Inward-Shattered Pocket Watch, Blackberry Sedative & Hearthstone Draft (Study + Dining)
 *   Act 3: [Mini-game 1: manor_radio_tuner] Intercepting the 104.2 MHz Accomplice Telegram (Attic — TWIST #1)
 *   Act 4: [Mini-game 2: manor_clock_deduction] Unjamming 23:17 Clock & Timeline Expose (Corridor — TWIST #2)
 *   Act 5: 1896 Vaulted Wine Cellar Showdown & Lord Cedar's Ultimate Counter-Trap (Cellar — TWIST #3)
 */

import type {
  StoryActorPose,
  StoryActorSpecies,
  StoryEmoteId,
} from './storyTheaterTypes';

export type ManorRoomId =
  | 'hall'
  | 'corridor'
  | 'study'
  | 'dining'
  | 'attic'
  | 'cellar';

export type ManorStageCue =
  | 'none'
  | 'hearth_warm'
  | 'snow_gust'
  | 'clock_chime'
  | 'secret_draft'
  | 'lantern_sway'
  | 'dawn_burst';

export type ManorSfxCue = 'click' | 'paper' | 'chime' | 'door' | 'sparkle' | 'dawn';

export interface ManorCastDef {
  id: string;
  name: string;
  roleTitle: string;
  species: StoryActorSpecies;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  outfitColor?: string;
  hiddenInitially?: boolean;
}

export interface ManorBeatAction {
  actorId: string; // 'player' or a cast id
  moveToX?: number;
  facing?: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hop?: boolean;
  show?: boolean;
  hide?: boolean;
}

export interface ManorStoryBeat {
  speakerId: string; // 'player' | cast id | 'narrator'
  speakerName: string; // For 'player', UI substitutes character nickname
  text: string; // Concise 18..52 Chinese chars for crisp floating speech bubbles
  actions?: ManorBeatAction[];
  stageCue?: ManorStageCue;
  sfxCue?: ManorSfxCue;
}

export interface ManorHotspotDef {
  id: string;
  kind: 'clue' | 'suspect';
  x: number; // Center X in 640x360 logical coords
  y: number; // Center Y
  w: number;
  h: number;
  emoji: string;
  label: string;
  shortHint: string;
  /** Core clue ID (1..6) unlocked upon inspection */
  clueId?: string;
  /** Suspect testimony ID unlocked when talking to cast member */
  testimonyId?: string;
  /** Interactive tactile mini-game ID launched by this hotspot */
  minigameId?: 'manor_radio_tuner' | 'manor_clock_deduction';
  beats: ManorStoryBeat[];
}

export interface ManorDoorExit {
  side: 'left' | 'right';
  targetRoom: ManorRoomId;
  label: string;
  requiresCellarUnlock?: boolean;
}

export interface ManorRoomDef {
  id: ManorRoomId;
  floorTag: string;
  name: string;
  fullTitle: string;
  subtitle: string;
  ambientHint: string;
  isDark: boolean;
  lockedUntilUpperClues?: boolean;
  defaultSpawnX: number;
  cast: ManorCastDef[];
  hotspots: ManorHotspotDef[];
  exits: ManorDoorExit[];
}

export interface ManorClueRecord {
  id: string;
  index: number; // 1..6
  roomId: ManorRoomId;
  roomLabel: string;
  emoji: string;
  title: string;
  summary: string;
  deductionNote: string;
}

export interface ManorTestimonyRecord {
  id: string;
  actorId: string;
  name: string;
  role: string;
  roomLabel: string;
  species: StoryActorSpecies;
  bio: string; // Strictly spoiler-free!
  testimony: string; // Unlocked when speaking to them in their room
}

export interface ManorActMeta {
  act: 1 | 2 | 3 | 4 | 5;
  badge: string;
  shortTitle: string;
  targetRoom: ManorRoomId;
  cue: string;
}

export interface SnowstormManorSave {
  cleared: boolean;
  rewardClaimed: boolean;
  discoveredClues: string[];
  collectedTestimonies: string[];
  completedMinigames: string[];
  clearCount: number;
}

// ============================================================================
// Save Persistence (localStorage: dongdong_snowstorm_manor_v1)
// ============================================================================

const SNOWSTORM_MANOR_SAVE_KEY = 'dongdong_snowstorm_manor_v1';

export const DEFAULT_SNOWSTORM_MANOR_SAVE: SnowstormManorSave = {
  cleared: false,
  rewardClaimed: false,
  discoveredClues: [],
  collectedTestimonies: [],
  completedMinigames: [],
  clearCount: 0,
};

export function loadSnowstormManorSave(): SnowstormManorSave {
  try {
    const raw = localStorage.getItem(SNOWSTORM_MANOR_SAVE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_SNOWSTORM_MANOR_SAVE,
        discoveredClues: [],
        collectedTestimonies: [],
        completedMinigames: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<SnowstormManorSave> | null;
    if (!parsed || typeof parsed !== 'object') {
      return {
        ...DEFAULT_SNOWSTORM_MANOR_SAVE,
        discoveredClues: [],
        collectedTestimonies: [],
        completedMinigames: [],
      };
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
      completedMinigames: Array.isArray(parsed.completedMinigames)
        ? parsed.completedMinigames.filter((v): v is string => typeof v === 'string')
        : [],
      clearCount: typeof parsed.clearCount === 'number' ? Math.max(0, parsed.clearCount) : 0,
    };
  } catch {
    return {
      ...DEFAULT_SNOWSTORM_MANOR_SAVE,
      discoveredClues: [],
      collectedTestimonies: [],
      completedMinigames: [],
    };
  }
}

export function saveSnowstormManorSave(next: SnowstormManorSave): SnowstormManorSave {
  try {
    localStorage.setItem(SNOWSTORM_MANOR_SAVE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event('dongdong:snowstorm-manor-changed'));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function isSnowstormManorCleared(): boolean {
  return loadSnowstormManorSave().cleared;
}

export function recordSnowstormManorClue(clueId: string): SnowstormManorSave {
  const cur = loadSnowstormManorSave();
  if (cur.discoveredClues.includes(clueId)) return cur;
  return saveSnowstormManorSave({
    ...cur,
    discoveredClues: [...cur.discoveredClues, clueId],
  });
}

export function recordSnowstormManorTestimony(testimonyId: string): SnowstormManorSave {
  const cur = loadSnowstormManorSave();
  if (cur.collectedTestimonies.includes(testimonyId)) return cur;
  return saveSnowstormManorSave({
    ...cur,
    collectedTestimonies: [...cur.collectedTestimonies, testimonyId],
  });
}

export function recordSnowstormManorMinigame(gameId: string): SnowstormManorSave {
  const cur = loadSnowstormManorSave();
  if (cur.completedMinigames.includes(gameId)) return cur;
  return saveSnowstormManorSave({
    ...cur,
    completedMinigames: [...cur.completedMinigames, gameId],
  });
}

export function recordSnowstormManorClear(): {
  save: SnowstormManorSave;
  isFirstClear: boolean;
} {
  const cur = loadSnowstormManorSave();
  const isFirstClear = !cur.rewardClaimed;
  const next = saveSnowstormManorSave({
    ...cur,
    cleared: true,
    rewardClaimed: true,
    discoveredClues: MANOR_CLUES.map((c) => c.id),
    completedMinigames: ['manor_radio_tuner', 'manor_clock_deduction'],
    clearCount: cur.clearCount + 1,
  });
  return { save: next, isFirstClear };
}

// ============================================================================
// Five-Act Chapter Progress Metadata (HUD Capsule & Golden Narrative Cue)
// ============================================================================

export const MANOR_ACTS: Record<1 | 2 | 3 | 4 | 5, ManorActMeta> = {
  1: {
    act: 1,
    badge: '第 1/5 幕 · 23:17密室失踪',
    shortTitle: '23:17密室失踪',
    targetRoom: 'hall',
    cue: '🔥 勘查「壁炉暖厅」烟道刮痕与「烛光宴会厅」黑莓酒渍，摸清五位宾客的动机！',
  },
  2: {
    act: 2,
    badge: '第 2/5 幕 · 怀表与冷风暗道',
    shortTitle: '怀表与冷风暗道',
    targetRoom: 'study',
    cue: '📜 速往「二楼 · 典藏密室书房」检验内碎怀表、黑莓毒酒与壁炉冷风暗道！',
  },
  3: {
    act: 3,
    badge: '第 3/5 幕 · 截获104.2MHz密电',
    shortTitle: '截获104.2MHz密电',
    targetRoom: 'attic',
    cue: '⚡ 登上「三楼 · 电报观星阁楼」接线修复短波电台，调频 104.2 MHz 截获山下密电！',
  },
  4: {
    act: 4,
    badge: '第 4/5 幕 · 拨针拼证指认真凶',
    shortTitle: '拨针拼证指认真凶',
    targetRoom: 'corridor',
    cue: '🕰️ 速返「二楼 · 钟塔回廊」拔出 23:17 落地钟金簪并拼合真相时间线，撕穿密室手法！',
  },
  5: {
    act: 5,
    badge: '第 5/5 幕 · 1896酒窖反杀终局',
    shortTitle: '1896酒窖反杀终局',
    targetRoom: 'cellar',
    cue: '🛢️ 酒窖石闸已轰然开启！直冲「地下 · 橡木酒窖密道」推开 1896 空心橡木桶！',
  },
};

// ============================================================================
// Spoiler-Free Lobby Metadata & Cast Roster (ZERO Spoilers!)
// ============================================================================

export const MANOR_LOBBY_META = {
  title: '暴风雪山庄 · 雪松古堡密室录',
  subtitle: '五幕暴风雪孤堡密室悬疑 · 双实感机关解密推理剧场',
  premise:
    '阿尔卑斯雪松古堡遗嘱签署前夜，一场百年暴风雪骤然折断了通往外界的唯一雪桥。23:17，反锁的二楼书房骤然响起急促求助铜铃——众人撞开内扣门闩，窗台冰封无痕，老柴犬雪松老爷却凭空蒸发。暴雪封山、五客各怀杀机，你能否在黎明前撕破完美密室的层层谎言？',
  tags: ['五幕本格密室悬疑', '短波调频 + 拨针拼证', '三重惊天反转', '首通 +200 🍯'],
  firstClearReward: 200,
};

export const UPPER_CLUE_IDS = [
  'clue_hearth_flue',
  'clue_warm_teacup',
  'clue_study_draft',
  'clue_snipped_wire',
  'clue_frozen_clock',
] as const;

export const MANOR_CLUES: ManorClueRecord[] = [
  {
    id: 'clue_hearth_flue',
    index: 1,
    roomId: 'hall',
    roomLabel: '一楼 · 壁炉暖厅',
    emoji: '🔥',
    title: '烟道配重刮痕与酒窖冷风',
    summary: '暖厅壁炉烟道内壁留有崭新的细铜丝摩擦刮痕，风门半开，正从地底倒灌出浓重的橡木酒窖阴风。',
    deductionNote: '暖厅、二楼书房与地下酒窖共用百年竖井石道——不仅能通行，还能借烟道垂落配重线遥控机关！',
  },
  {
    id: 'clue_warm_teacup',
    index: 2,
    roomId: 'dining',
    roomLabel: '一楼 · 烛光宴会厅',
    emoji: '🍷',
    title: '黑莓毒酒、铜屑与未动清茶',
    summary: '倾倒的黑莓酒渍混着重型黄铜剪碎屑与微苦药粉；主位银杯里的阿尔卑斯山茶却余温尚存、滴水未减。',
    deductionNote: '有人曾在黑莓酒中混入安神镇静剂，并带着沾染酒渍的重型黄铜剪潜往楼上作案！',
  },
  {
    id: 'clue_study_draft',
    index: 3,
    roomId: 'study',
    roomLabel: '二楼 · 典藏密室书房',
    emoji: '⌚',
    title: '内碎星晶怀表与壁炉冷风暗道',
    summary: '雪松老爷的怀表表蒙玻璃全朝内侧崩碎；桌角残酒经白羽证实含镇静剂；暖壁炉石板后涌出刺骨暗流！',
    deductionNote: '绝非外贼破窗！凶手就在室内动手，并利用书房壁炉后的隐蔽石阶将昏迷者转运向地下酒窖！',
  },
  {
    id: 'clue_snipped_wire',
    index: 4,
    roomId: 'attic',
    roomLabel: '三楼 · 电报观星阁楼',
    emoji: '📻',
    title: '104.2MHz 山下同伙截获密电',
    summary: '剪断的电报铜线旁滴落黑莓酒；重新接线并调谐至 104.2 MHz，竟截获山下同伙索要 1896 矿脉专利契约的密电！',
    deductionNote: '密电惊人曝光：23:17 落地钟停摆是一场栽赃黑猫继承人墨菲的假案发时间诡计！',
  },
  {
    id: 'clue_frozen_clock',
    index: 5,
    roomId: 'corridor',
    roomLabel: '二楼 · 钟塔回廊',
    emoji: '🕰️',
    title: '23:17 金簪时间诡计与共谋铁证',
    summary: '拔出卡死齿轮的墨菲鎏金发簪、将分针拨回 00:00 并拼合三段物证时间线，彻底撕穿 22:50 真实案发经过！',
    deductionNote: '真凶正是棕熊古董商琥珀与鸮羽医生白羽：22:50 下药迷晕、烟道活扣反锁、转运酒窖、23:17 卡钟嫁祸！',
  },
  {
    id: 'clue_hollow_cask',
    index: 6,
    roomId: 'cellar',
    roomLabel: '地下 · 橡木酒窖密道',
    emoji: '🛢️',
    title: '1896 空心橡木桶与反杀录音',
    summary: '推开 1896 橡木桶，雪松老爷竟神采奕奕地与灰爵并肩走出——原来老爷早偷换山茶假装昏迷，请君入瓮！',
    deductionNote: '琥珀与白羽的罪行已被雪音的阁楼隐蔽录音铜线全程录下，暴雪初霁，巡山警笛正穿透雪谷而来！',
  },
];

export const MANOR_TESTIMONIES: ManorTestimonyRecord[] = [
  {
    id: 'testimony_graylord',
    actorId: 'graylord',
    name: '灰爵',
    role: '老银狼管家',
    roomLabel: '一楼 · 壁炉暖厅',
    species: 'wolf_officer',
    bio: '侍奉雪松家族三十年的老银狼管家，神色冷峻沉稳，今晚寸步不离地守着古堡门闩与遗嘱印鉴。',
    testimony: '「22:45 我奉命送去热山茶，老爷却独留黑莓酒在案头。今夜断桥封山，古堡里的狐狸尾巴藏不住了。」',
  },
  {
    id: 'testimony_mofei',
    actorId: 'mofei',
    name: '墨菲',
    role: '黑猫女继承人',
    roomLabel: '二楼 · 典藏密室书房',
    species: 'black_panther',
    bio: '锋芒毕露的黑猫女继承人，晚宴前因遗嘱条款与祖父爆发激烈争执，险些当场被剥夺继承资格。',
    testimony: '「我的鎏金发簪傍晚在回廊被顺走了！有人故意拿我吵架当幌子，想把祖父失踪的黑锅扣死在我头上！」',
  },
  {
    id: 'testimony_hupo',
    actorId: 'hupo',
    name: '琥珀',
    role: '棕熊古董商',
    roomLabel: '一楼 · 烛光宴会厅',
    species: 'golden_lion',
    bio: '圆滑老练的棕熊古董商，因一份争议巨大的 1896 阿尔卑斯矿脉专利契约债台高筑，随身携着重型铜剪。',
    testimony: '「矿脉契约只是点小误会！我 22:40 起就在宴会厅擦银器，黑莓酒是我手滑打翻的，绝没去过书房和阁楼！」',
  },
  {
    id: 'testimony_baiyu',
    actorId: 'baiyu',
    name: '白羽',
    role: '鸮羽家庭医生',
    roomLabel: '二楼 · 钟塔回廊',
    species: 'owl_teacher',
    bio: '冷静寡言的鸮羽家庭医生，掌握着雪松老爷的机密病历与各类安神镇静处方，镜片后始终看不透情绪。',
    testimony: '「我的诊箱一直锁着……那瓶水合氯醛镇静剂只是给老爷治失眠的！23:17 铃响前我只在回廊听雪！」',
  },
  {
    id: 'testimony_xueyin',
    actorId: 'xueyin',
    name: '雪音',
    role: '银狐钢琴家',
    roomLabel: '三楼 · 电报观星阁楼',
    species: 'snow_fox',
    bio: '神经紧绷的银狐钢琴家，受邀为遗嘱签署夜演奏夜曲，独自在三楼观星阁楼反复校准琴弦与传声铜线。',
    testimony: '「晚宴前我撞见琥珀与白羽在楼梯暗角低语，23:20 又有个满身黑莓酒味的宽厚身影冲下阁楼！」',
  },
];

// ============================================================================
// ACT 1 OPENING — Snapped Bridge, Venomous Motives & 23:17 Locked-Room Bell (10 Beats!)
// ============================================================================

export const MANOR_INTRO_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '暴风雪咆哮着折断了阿尔卑斯雪谷唯一的吊桥。今夜，正是雪松老爷签署家族遗嘱与矿脉专利的最后期限。',
    actions: [
      { actorId: 'graylord', show: true, moveToX: 416, facing: 'left' },
      { actorId: 'mofei', show: true, moveToX: 256, facing: 'right', emote: 'anger' },
      { actorId: 'hupo', show: true, moveToX: 332, facing: 'left', emote: 'none' },
      { actorId: 'baiyu', show: true, moveToX: 486, facing: 'left', emote: 'none' },
      { actorId: 'xueyin', show: true, moveToX: 548, facing: 'left', emote: 'sweat' },
      { actorId: 'player', moveToX: 162, facing: 'right' },
    ],
    stageCue: 'snow_gust',
    sfxCue: 'door',
  },
  {
    speakerId: 'mofei',
    speakerName: '墨菲',
    text: '哼！祖父晚宴上当众扬言要剥夺我的继承权，现在又躲进书房装神秘，连门都不肯开！',
    actions: [{ actorId: 'mofei', facing: 'right', emote: 'anger', hop: true }],
    stageCue: 'hearth_warm',
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '墨菲小姐消消气嘛。老爷若把 1896 矿脉专利一并封存，着急的可不止你一个——债主们都在山下等着呢。',
    actions: [
      { actorId: 'hupo', facing: 'left', emote: 'sweat' },
      { actorId: 'mofei', facing: 'right' },
    ],
  },
  {
    speakerId: 'baiyu',
    speakerName: '白羽',
    text: '都安静些。老爷的病历显示他近来心律不齐，我已经把安神处方放进他书房，最好别去惊扰他。',
    actions: [{ actorId: 'baiyu', facing: 'left', pose: 'hold_tablet', emote: 'none' }],
  },
  {
    speakerId: 'xueyin',
    speakerName: '雪音',
    text: '可是……吊桥刚断，三楼电报机也突然没了电流声，大家被彻底困死在这座孤堡里了！',
    actions: [{ actorId: 'xueyin', facing: 'left', emote: 'sweat', hop: true }],
    stageCue: 'snow_gust',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '铛——铛——铛！！墙上挂钟刚指向 23:17，二楼典藏书房骤然传来一阵撕裂暴雪的急促求助铜铃！',
    actions: [
      { actorId: 'player', emote: 'shock', hop: true },
      { actorId: 'mofei', emote: 'shock', hop: true },
      { actorId: 'hupo', emote: 'shock' },
      { actorId: 'graylord', emote: 'idea' },
    ],
    stageCue: 'clock_chime',
    sfxCue: 'chime',
  },
  {
    speakerId: 'graylord',
    speakerName: '灰爵',
    text: '那是书房桌案的紧急铜铃！可我三分钟前亲眼见过——书房厚橡木门是从「内部」插死铁闩的！',
    actions: [{ actorId: 'graylord', moveToX: 392, facing: 'left', emote: 'shock' }],
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '众人冲上二楼合力撞断内侧门闩。寒风扑面——高窗冰封未启，地面只剩碎表与倒酒，雪松老爷凭空蒸发！',
    stageCue: 'secret_draft',
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '桥断了、窗冻死了、门闩从里面反扣……也就是说，把老爷变消失的真凶，就在我们五人之中！',
    actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'graylord',
    speakerName: '灰爵',
    text: '请各位暂回原厅勿动现场。侦探阁下，请从一楼壁炉与宴会厅查起，再登二楼书房揭开这出 23:17 密室杀局！',
    actions: [
      { actorId: 'graylord', moveToX: 418, facing: 'left', pose: 'hold_tablet', emote: 'sparkle' },
      { actorId: 'mofei', hide: true },
      { actorId: 'hupo', hide: true },
      { actorId: 'baiyu', hide: true },
      { actorId: 'xueyin', hide: true },
    ],
  },
];

// ============================================================================
// ACT 3 MINI-GAME #1 LEAD-IN & 10-BEAT BOMBSHELL TWIST #1 (104.2MHz Radio)
// ============================================================================

export const RADIO_LEADIN_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '电报机的铜天线果然被人齐根剪断了！而且旁边的黄铜钳口上，赫然沾着一滴新鲜紫红黑莓酒！',
    actions: [{ actorId: 'player', facing: 'right', emote: 'shock', hop: true }],
    stageCue: 'lantern_sway',
    sfxCue: 'chime',
  },
  {
    speakerId: 'xueyin',
    speakerName: '雪音',
    text: '嘘——短波接收机还有余电！刚才 104.2 MHz 频段闪过微弱摩尔斯信号，快把铜线重新接上铜柱！',
    actions: [{ actorId: 'xueyin', moveToX: 412, facing: 'left', emote: 'idea', hop: true }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '好！立刻接通铜线电源、调准 104.2 MHz——看看暴风雪山谷下方，究竟是谁在跟古堡联络！',
    actions: [{ actorId: 'player', emote: 'sparkle' }],
    sfxCue: 'click',
  },
];

export const RADIO_TWIST_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '📻 104.2MHz 短波电台',
    text: '滋滋——哗——真空管陡然亮起琥珀微光，暴雪杂音散去，一道压低嗓音的陌生密电破空传来！',
    actions: [
      { actorId: 'player', facing: 'right', emote: 'idea' },
      { actorId: 'xueyin', moveToX: 404, facing: 'left', emote: 'shock' },
    ],
    stageCue: 'lantern_sway',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'narrator',
    speakerName: '📻 104.2MHz 山下同伙',
    text: '「喂！雪脊下的接应雪橇已就位。回话——古堡 1896 地下酒窖里的矿脉专利契约到手了吗？」',
    stageCue: 'snow_gust',
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '什么？！这不是救援气象台——是守在断桥雪脊下方接应的罪犯同伙！！',
    actions: [{ actorId: 'player', hop: true, emote: 'shock' }],
  },
  {
    speakerId: 'narrator',
    speakerName: '📻 104.2MHz 山下同伙',
    text: '「听清楚：23:17 落地钟的时间诡计，已经把罪名稳稳栽到那只黑猫继承人墨菲头上了吧？」',
    stageCue: 'clock_chime',
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName: '📻 104.2MHz 山下同伙',
    text: '「趁老柴犬药效未退，逼他在 1896 桶室按完指印就立刻放信号弹，别被那群外人坏了事！完毕！」',
    stageCue: 'snow_gust',
  },
  {
    speakerId: 'xueyin',
    speakerName: '雪音',
    text: '天哪……！原来老爷没有凭空消失，而是被下药藏进了地下 1896 酒窖逼签矿脉专利契约！',
    actions: [{ actorId: 'xueyin', emote: 'shock', hop: true }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '而且「23:17 落地钟时间诡计」就是用来嫁祸墨菲、伪造案发时刻的核心机关！',
    actions: [{ actorId: 'player', pose: 'hold_tablet', emote: 'idea' }],
    sfxCue: 'paper',
  },
  {
    speakerId: 'xueyin',
    speakerName: '雪音',
    text: '我想起来了！23:20 我上阁楼调琴时，迎面撞见一个宽厚身影冲下楼梯，满身黑莓酒混着松香油味！',
    actions: [{ actorId: 'xueyin', moveToX: 382, facing: 'left', emote: 'sparkle' }],
  },
  {
    speakerId: 'xueyin',
    speakerName: '雪音',
    text: '对了侦探！我傍晚在阁楼立式钢琴后布了隐蔽传声铜线，直通一楼与酒窖通风口……待会儿准能派上大用场！',
    actions: [{ actorId: 'xueyin', emote: 'music' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '太关键了！我们立刻赶回「二楼 · 钟塔回廊」拆解 23:17 落地钟，当众撕穿真凶的时间诡计！',
    actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
    sfxCue: 'sparkle',
  },
];

// ============================================================================
// ACT 4 MINI-GAME #2 PRELIM, LEAD-IN & 12-BEAT COURTROOM EXPOSE (TWIST #2!)
// ============================================================================

export const CLOCK_PRELIM_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '这台百年落地座钟死死卡停在 23:17，玻璃门缝里竟夹着一枚墨菲的鎏金发簪！',
    actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
    stageCue: 'clock_chime',
    sfxCue: 'chime',
  },
  {
    speakerId: 'baiyu',
    speakerName: '白羽',
    text: '咳……既然钟停在 23:17、发簪又是墨菲小姐的，莫非真是她当时在回廊动了手脚？',
    actions: [{ actorId: 'baiyu', moveToX: 404, facing: 'left', emote: 'sweat' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '别急着下定论！先去「二楼 · 典藏密室书房」勘查现场，再去「三楼 · 电报观星阁楼」截获短波密电，我再回来拆穿这座钟！',
    actions: [{ actorId: 'player', emote: 'sparkle' }],
    sfxCue: 'paper',
  },
];

export const CLOCK_LEADIN_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '所有拼图都齐了！墨菲失窃的鎏金发簪正卡死在 23:17 的钟摆齿轮间——这就是山下密电提到的时间诡计！',
    actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
    stageCue: 'clock_chime',
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '拔出金簪、将分针拨至午夜 00:00，再把三份铁证钉上时间线——我要让真凶当场无所遁形！',
    actions: [{ actorId: 'player', emote: 'sparkle' }],
  },
];

export const CLOCK_CONFRONTATION_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '当——！！午夜零点的钟声震彻回廊，众人闻声齐聚。真相时间线彻底闭合，空气骤然凝结成冰！',
    actions: [
      { actorId: 'player', moveToX: 292, facing: 'right', pose: 'hold_tablet', emote: 'idea' },
      { actorId: 'mofei', show: true, moveToX: 184, facing: 'right', emote: 'anger' },
      { actorId: 'xueyin', show: true, moveToX: 118, facing: 'right', emote: 'none' },
      { actorId: 'baiyu', show: true, moveToX: 404, facing: 'left', emote: 'sweat' },
      { actorId: 'hupo', show: true, moveToX: 486, facing: 'left', emote: 'sweat' },
      { actorId: 'graylord', show: true, moveToX: 556, facing: 'left', emote: 'none' },
    ],
    stageCue: 'clock_chime',
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '各位，23:17 根本不是案发时间！那只是真凶偷走墨菲的鎏金发簪、故意卡死座钟制造的嫁祸障眼法！',
    actions: [
      { actorId: 'player', hop: true, emote: 'sparkle' },
      { actorId: 'mofei', emote: 'shock', hop: true },
    ],
  },
  {
    speakerId: 'mofei',
    speakerName: '墨菲',
    text: '我就知道有人栽赃我！快说，究竟是谁偷了我的发簪、又把祖父从反锁的书房里弄走了？！',
    actions: [{ actorId: 'mofei', moveToX: 204, facing: 'right', emote: 'anger' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '策划整场密室劫持的主谋就是棕熊古董商——琥珀先生！而替你提供镇静剂并打掩护的共犯，是白羽医生！',
    actions: [
      { actorId: 'player', facing: 'right', hop: true, emote: 'idea' },
      { actorId: 'hupo', pose: 'shock_jump', emote: 'shock', hop: true },
      { actorId: 'baiyu', pose: 'shock_jump', emote: 'shock', hop: true },
    ],
    sfxCue: 'chime',
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '荒、荒唐！书房门是从里面插死铁闩的，窗外雪地毫无脚印，你凭什么血口喷人？！',
    actions: [{ actorId: 'hupo', moveToX: 462, facing: 'left', emote: 'anger' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '真正动手的时间是 22:50！你先将白羽诊箱里的水合氯醛镇静剂掺入书房黑莓酒，令雪松老爷当场昏睡！',
    actions: [
      { actorId: 'player', pose: 'hold_envelope', emote: 'idea' },
      { actorId: 'baiyu', emote: 'sweat' },
    ],
    sfxCue: 'paper',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '随后你砸碎怀表伪造搏斗——玻璃全朝内侧崩落就是铁证！再推开书房壁炉后的冷风石门，将老爷转移进地下 1896 酒窖！',
    actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
    stageCue: 'secret_draft',
  },
  {
    speakerId: 'baiyu',
    speakerName: '白羽',
    text: '那……那反锁的内侧铁闩怎么解释？从壁炉暗道离开，总不能隔空插上门闩吧！',
    actions: [{ actorId: 'baiyu', moveToX: 392, facing: 'left', emote: 'sweat' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '一楼壁炉烟道的崭新铜丝刮痕出卖了你们！你用重型铜剪截出细铜线，借烟道配重活扣在暗道内拉落了门闩与求助铃！',
    actions: [
      { actorId: 'player', emote: 'idea' },
      { actorId: 'graylord', emote: 'sparkle' },
    ],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '接着你在 23:17 卡死座钟嫁祸墨菲，23:20 又拿沾着黑莓酒的铜剪上阁楼剪断电报线——可惜我接通了 104.2 MHz！',
    actions: [
      { actorId: 'xueyin', emote: 'sparkle', hop: true },
      { actorId: 'hupo', pose: 'kneel_defeat', emote: 'heartbreak' },
    ],
    stageCue: 'lantern_sway',
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '糟了，山下接应密电被截获了！白羽，别愣着——老爷还在酒窖里，我们抢先一步冲下去逼他盖章！',
    actions: [
      { actorId: 'hupo', pose: 'idle', moveToX: 520, facing: 'right', emote: 'anger', hop: true },
      { actorId: 'baiyu', moveToX: 468, facing: 'right', emote: 'shock' },
    ],
    sfxCue: 'door',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '轰隆——一楼暖厅通往「地下 · 橡木酒窖密道」的石闸应声敞开！快追上琥珀与白羽，直闯 1896 橡木桶室！',
    actions: [
      { actorId: 'hupo', hide: true },
      { actorId: 'mofei', hide: true },
      { actorId: 'xueyin', hide: true },
      { actorId: 'graylord', hide: true },
      { actorId: 'baiyu', moveToX: 442, facing: 'left', emote: 'sweat' },
    ],
    stageCue: 'secret_draft',
    sfxCue: 'door',
  },
];

// ============================================================================
// Legacy alias kept for 100% export compatibility
// ============================================================================

export const CELLAR_UNLOCK_BEATS: ManorStoryBeat[] = CLOCK_CONFRONTATION_BEATS;

// ============================================================================
// 6 Interconnected Walkable Snowstorm Manor Rooms
// ============================================================================

export const MANOR_ROOMS: Record<ManorRoomId, ManorRoomDef> = {
  hall: {
    id: 'hall',
    floorTag: '一楼',
    name: '壁炉暖厅',
    fullTitle: '一楼 · 壁炉暖厅',
    subtitle: '23:18 · 断桥孤堡与烟道阴风',
    ambientHint:
      '暖厅壁炉炭火明灭，老银狼管家灰爵正凝视烟道。向左进烛光宴会厅，向右登二楼钟塔回廊。',
    isDark: false,
    defaultSpawnX: 168,
    cast: [
      {
        id: 'graylord',
        name: '灰爵',
        roleTitle: '老银狼管家',
        species: 'wolf_officer',
        x: 418,
        y: 278,
        facing: 'left',
        pose: 'hold_tablet',
        emote: 'none',
        outfitColor: '#111827',
      },
      {
        id: 'mofei',
        name: '墨菲',
        roleTitle: '黑猫女继承人',
        species: 'black_panther',
        x: 256,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'anger',
        outfitColor: '#6b122b',
        hiddenInitially: true,
      },
      {
        id: 'hupo',
        name: '琥珀',
        roleTitle: '棕熊古董商',
        species: 'golden_lion',
        x: 332,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#78350f',
        hiddenInitially: true,
      },
      {
        id: 'baiyu',
        name: '白羽',
        roleTitle: '鸮羽家庭医生',
        species: 'owl_teacher',
        x: 486,
        y: 278,
        facing: 'left',
        pose: 'hold_tablet',
        emote: 'none',
        outfitColor: '#e2e8f0',
        hiddenInitially: true,
      },
      {
        id: 'xueyin',
        name: '雪音',
        roleTitle: '银狐钢琴家',
        species: 'snow_fox',
        x: 548,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sweat',
        outfitColor: '#1e3a8a',
        hiddenInitially: true,
      },
    ],
    hotspots: [
      {
        id: 'hs_hearth_flue',
        kind: 'clue',
        x: 308,
        y: 204,
        w: 84,
        h: 74,
        emoji: '🔥',
        label: '壁炉烟道刮痕',
        shortHint: '勘查壁炉烟道内壁的新鲜铜丝刮痕与地底冷风',
        clueId: 'clue_hearth_flue',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '壁炉的柴火早在半小时前就被压熄了，可烟道石壁上却刻着一道崭新的细铜丝摩擦痕！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
            stageCue: 'secret_draft',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '而且烟道下方正源源不断吹上阴冷的橡木酒香——这座烟囱居然直通二楼书房与地下酒窖！',
            actions: [{ actorId: 'player', emote: 'shock' }],
          },
          {
            speakerId: 'graylord',
            speakerName: '灰爵',
            text: '好眼力。百年前建堡时，这条暖气竖井贯通三层。若有人借铜丝挂配重，甚至能从烟道拉动二楼门闩。',
            actions: [{ actorId: 'graylord', moveToX: 388, facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '借烟道铜丝遥控内侧门闩？！先去「烛光宴会厅」或「二楼密室书房」搜集物证，拼出完整手法！',
            actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_graylord',
        kind: 'suspect',
        x: 418,
        y: 224,
        w: 62,
        h: 74,
        emoji: '💬',
        label: '盘问 · 灰爵',
        shortHint: '向冷峻的老银狼管家灰爵打听遗嘱与晚宴异常',
        testimonyId: 'testimony_graylord',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '灰爵管家，今晚宾客之间火药味这么重，老爷签署遗嘱前究竟发生了什么？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'graylord',
            speakerName: '灰爵',
            text: '22:45 我最后一次送茶进书房。老爷那时刚斥责完墨菲小姐，又冷笑着收起了 1896 矿脉专利印鉴。',
            actions: [{ actorId: 'graylord', facing: 'left', pose: 'hold_tablet', emote: 'none' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '可您看起来异常镇定，连老爷失踪都没乱半点阵脚，是不是心里早有怀疑对象？',
            actions: [{ actorId: 'player', emote: 'idea' }],
          },
          {
            speakerId: 'graylord',
            speakerName: '灰爵',
            text: '老仆只信铁证。风雪断桥之夜，谁的尾巴沾了酒渍与铜屑，还请侦探亲自揪出来吧。',
            actions: [{ actorId: 'graylord', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'dining', label: '烛光宴会厅' },
      { side: 'right', targetRoom: 'corridor', label: '二楼钟塔回廊' },
    ],
  },

  dining: {
    id: 'dining',
    floorTag: '一楼',
    name: '烛光宴会厅',
    fullTitle: '一楼 · 烛光宴会厅',
    subtitle: '23:20 · 黑莓毒酒渍与黄铜剪屑',
    ambientHint:
      '长桌烛影摇晃，棕熊古董商琥珀正擦拭银器。桌面倾倒的黑莓酒杯与未动银茶杯透着古怪。',
    isDark: false,
    defaultSpawnX: 520,
    cast: [
      {
        id: 'hupo',
        name: '琥珀',
        roleTitle: '棕熊古董商',
        species: 'golden_lion',
        x: 184,
        y: 278,
        facing: 'right',
        pose: 'hold_tray',
        emote: 'none',
        outfitColor: '#78350f',
      },
    ],
    hotspots: [
      {
        id: 'hs_warm_teacup',
        kind: 'clue',
        x: 332,
        y: 204,
        w: 92,
        h: 68,
        emoji: '🍷',
        label: '黑莓酒渍与铜屑',
        shortHint: '查验打翻的黑莓酒杯、黄铜剪屑与主位银茶杯',
        clueId: 'clue_warm_teacup',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '这只倾倒的黑莓酒杯旁，白餐巾不仅渗着暗紫酒渍，还粘着几星细密的黄铜丝碎屑！',
            actions: [{ actorId: 'player', facing: 'left', emote: 'idea', hop: true }],
            stageCue: 'hearth_warm',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '等等……杯底残留着一股刺鼻的苦杏仁药味！有人曾把镇静药粉溶进这壶黑莓酒里！',
            actions: [{ actorId: 'player', emote: 'shock', hop: true }],
          },
          {
            speakerId: 'hupo',
            speakerName: '琥珀',
            text: '咳、咳咳！小侦探别乱闻呀！那是陈年黑莓的果核涩味，铜屑是我随身古董剪蹭下来的！',
            actions: [{ actorId: 'hupo', moveToX: 218, facing: 'right', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '奇怪的是，老爷主位上的高山清茶却依然温热、丝毫未动……难道老爷今晚根本不想碰这壶酒？',
            actions: [{ actorId: 'player', emote: 'idea' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '酒渍、药粉、铜屑——这条线直指二楼书房现场！立刻上「二楼 · 典藏密室书房」核对！',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_hupo',
        kind: 'suspect',
        x: 184,
        y: 224,
        w: 64,
        h: 74,
        emoji: '💬',
        label: '盘问 · 琥珀',
        shortHint: '质询棕熊古董商琥珀关于矿脉专利与不在场证明',
        testimonyId: 'testimony_hupo',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '琥珀先生，听说您为了一份 1896 阿尔卑斯矿脉专利契约，在山下欠下了天文数字的债？',
            actions: [{ actorId: 'player', facing: 'left', emote: 'idea' }],
          },
          {
            speakerId: 'hupo',
            speakerName: '琥珀',
            text: '哎哟，生意人周转一下很正常嘛！我今晚就是来请雪松老爷重新盖章作保的，哪敢动歪心思！',
            actions: [{ actorId: 'hupo', facing: 'right', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '那 22:40 到 23:25 之间，谁能证明您一直待在宴会厅没去过二楼书房和三楼阁楼？',
            actions: [{ actorId: 'player', emote: 'idea' }],
          },
          {
            speakerId: 'hupo',
            speakerName: '琥珀',
            text: '这……大雪吵得人心慌，我一个人擦银器还不行吗？你去问白羽医生，我们晚宴前可聊得好好的！',
            actions: [{ actorId: 'hupo', pose: 'wave', emote: 'sweat' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [{ side: 'right', targetRoom: 'hall', label: '一楼壁炉暖厅' }],
  },

  corridor: {
    id: 'corridor',
    floorTag: '二楼',
    name: '钟塔回廊',
    fullTitle: '二楼 · 钟塔回廊',
    subtitle: '23:17 · 卡停落地钟与冰封窗栓',
    ambientHint:
      '老式落地钟死死定格在 23:17，鸮羽医生白羽正紧盯结霜窗台。向左下一楼暖厅，向右进密室书房。',
    isDark: true,
    defaultSpawnX: 112,
    cast: [
      {
        id: 'baiyu',
        name: '白羽',
        roleTitle: '鸮羽家庭医生',
        species: 'owl_teacher',
        x: 442,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#e2e8f0',
      },
      {
        id: 'hupo',
        name: '琥珀',
        roleTitle: '棕熊古董商',
        species: 'golden_lion',
        x: 492,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sweat',
        outfitColor: '#78350f',
        hiddenInitially: true,
      },
      {
        id: 'mofei',
        name: '墨菲',
        roleTitle: '黑猫女继承人',
        species: 'black_panther',
        x: 184,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'anger',
        outfitColor: '#6b122b',
        hiddenInitially: true,
      },
      {
        id: 'xueyin',
        name: '雪音',
        roleTitle: '银狐钢琴家',
        species: 'snow_fox',
        x: 118,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#1e3a8a',
        hiddenInitially: true,
      },
      {
        id: 'graylord',
        name: '灰爵',
        roleTitle: '老银狼管家',
        species: 'wolf_officer',
        x: 556,
        y: 278,
        facing: 'left',
        pose: 'hold_tablet',
        emote: 'none',
        outfitColor: '#111827',
        hiddenInitially: true,
      },
    ],
    hotspots: [
      {
        id: 'hs_frozen_clock',
        kind: 'clue',
        x: 246,
        y: 196,
        w: 76,
        h: 84,
        emoji: '🕰️',
        label: '23:17 落地钟机关',
        shortHint: '拔出卡死齿轮的鎏金发簪、拨针至 00:00 并拼证指认真凶',
        clueId: 'clue_frozen_clock',
        minigameId: 'manor_clock_deduction',
        beats: CLOCK_LEADIN_BEATS,
      },
      {
        id: 'hs_talk_baiyu',
        kind: 'suspect',
        x: 442,
        y: 224,
        w: 62,
        h: 74,
        emoji: '💬',
        label: '盘问 · 白羽',
        shortHint: '向冷静的鸮羽医生白羽追问病历与镇静剂下落',
        testimonyId: 'testimony_baiyu',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '白羽医生，您掌管着雪松老爷的机密病历——他今晚真的只喝了普通的安神茶吗？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'baiyu',
            speakerName: '白羽',
            text: '我的诊箱一直锁着，水合氯醛镇静剂绝不会外流！你若怀疑有人下药，岂不是在影射我？',
            actions: [{ actorId: 'baiyu', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '我可还没提「水合氯醛」的名字呢，医生……您这么快就自己报出药名了？',
            actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'baiyu',
            speakerName: '白羽',
            text: '唔……职业本能罢了！别在这里胡乱猜忌，窗外积雪平整，根本没人翻窗逃走！',
            actions: [{ actorId: 'baiyu', pose: 'hold_tablet', emote: 'anger' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'hall', label: '一楼壁炉暖厅' },
      { side: 'right', targetRoom: 'study', label: '典藏密室书房' },
    ],
  },

  study: {
    id: 'study',
    floorTag: '二楼',
    name: '典藏密室书房',
    fullTitle: '二楼 · 典藏密室书房',
    subtitle: '23:21 · 内碎怀表、毒酒与冷风暗道',
    ambientHint:
      '书房门闩刚被撞断，黑猫继承人墨菲焦急踱步。查验碎裂怀表与壁炉冷风，向右可登三楼电报阁楼。',
    isDark: false,
    defaultSpawnX: 112,
    cast: [
      {
        id: 'mofei',
        name: '墨菲',
        roleTitle: '黑猫女继承人',
        species: 'black_panther',
        x: 446,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'anger',
        outfitColor: '#6b122b',
      },
      {
        id: 'hupo',
        name: '琥珀',
        roleTitle: '棕熊古董商',
        species: 'golden_lion',
        x: 176,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'anger',
        outfitColor: '#78350f',
        hiddenInitially: true,
      },
      {
        id: 'baiyu',
        name: '白羽',
        roleTitle: '鸮羽家庭医生',
        species: 'owl_teacher',
        x: 534,
        y: 278,
        facing: 'left',
        pose: 'hold_tablet',
        emote: 'sweat',
        outfitColor: '#e2e8f0',
        hiddenInitially: true,
      },
    ],
    hotspots: [
      {
        id: 'hs_study_draft',
        kind: 'clue',
        x: 278,
        y: 204,
        w: 88,
        h: 74,
        emoji: '⌚',
        label: '内碎怀表与冷风壁炉',
        shortHint: '勘查内碎怀表、黑莓毒酒残渍与书房壁炉冷风暗道',
        clueId: 'clue_study_draft',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '看地毯上的怀表碎片——表蒙玻璃全部「朝内侧」塌落！这不是外贼破窗抢劫，是在室内故意砸碎的！',
            actions: [{ actorId: 'player', moveToX: 256, facing: 'right', emote: 'idea', hop: true }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '桌角打翻的黑莓酒里还浮着细小黄铜剪屑，以及微苦的安神镇静药末——白羽医生，麻烦验一下！',
            actions: [
              { actorId: 'baiyu', show: true, moveToX: 516, facing: 'left', emote: 'shock' },
            ],
            sfxCue: 'chime',
          },
          {
            speakerId: 'baiyu',
            speakerName: '白羽',
            text: '这、这气味……确实是轻度水合氯醛镇静剂！喝下半杯就会在十分钟内陷入深度昏睡……',
            actions: [{ actorId: 'baiyu', moveToX: 494, facing: 'left', emote: 'sweat', hop: true }],
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '就在此时，一阵夹杂橡木桶潮气的刺骨寒风从书房暖壁炉石板缝隙猛然卷出，吹灭了半排烛火！',
            stageCue: 'secret_draft',
            sfxCue: 'door',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '壁炉石板后面竟藏着暗道冷风！书房门虽从内反锁，真凶却能顺着暗道把昏迷的老爷带去地下！',
            actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
          },
          {
            speakerId: 'hupo',
            speakerName: '琥珀',
            text: '好啊墨菲！全堡只有你熟悉古堡暗道，晚宴刚被威胁剥夺继承权，23:17 老爷就出事了！',
            actions: [
              { actorId: 'hupo', show: true, moveToX: 186, facing: 'right', emote: 'anger', hop: true },
              { actorId: 'mofei', moveToX: 416, facing: 'left', emote: 'anger' },
            ],
          },
          {
            speakerId: 'mofei',
            speakerName: '墨菲',
            text: '闭嘴琥珀！你为了 1896 矿脉专利契约债台高筑，这酒渍里的黄铜剪屑不正是你工具袋里的东西吗？！',
            actions: [{ actorId: 'mofei', moveToX: 392, facing: 'left', emote: 'anger', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'hupo',
            speakerName: '琥珀',
            text: '少往我身上泼脏水！谁不知道你的鎏金发簪正卡在走廊 23:17 停摆的落地钟里！',
            actions: [{ actorId: 'hupo', emote: 'anger' }],
          },
          {
            speakerId: 'baiyu',
            speakerName: '白羽',
            text: '够了！别在书房大吵大闹……三楼电报线不是断了吗，吵破喉咙山下也听不见！',
            actions: [{ actorId: 'baiyu', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '电报线断了……那正是切断外界求援的关键！我立刻登上「三楼 · 电报观星阁楼」查清断线真相！',
            actions: [
              { actorId: 'player', emote: 'idea', hop: true },
              { actorId: 'hupo', hide: true },
              { actorId: 'baiyu', hide: true },
              { actorId: 'mofei', moveToX: 446, facing: 'left', emote: 'sweat' },
            ],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_mofei',
        kind: 'suspect',
        x: 446,
        y: 224,
        w: 62,
        h: 74,
        emoji: '💬',
        label: '盘问 · 墨菲',
        shortHint: '质询黑猫女继承人墨菲关于遗嘱争吵与失窃发簪',
        testimonyId: 'testimony_mofei',
        beats: [
          {
            speakerId: 'mofei',
            speakerName: '墨菲',
            text: '收起你审犯人的眼神！我确实为遗嘱跟祖父吵得不可开交，但我绝不会向亲爷爷下毒手！',
            actions: [{ actorId: 'mofei', facing: 'left', emote: 'anger' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '可回廊 23:17 座钟里卡着你的鎏金发簪，琥珀又一口咬定你最熟悉壁炉暗道。',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'mofei',
            speakerName: '墨菲',
            text: '那支发簪傍晚在餐厅外就莫名不见了！我当时只顾着生气，压根没留意是谁从背后擦肩拿走的！',
            actions: [{ actorId: 'mofei', emote: 'sweat', hop: true }],
          },
          {
            speakerId: 'mofei',
            speakerName: '墨菲',
            text: '侦探，求你查清三楼电报阁楼和 23:17 座钟！绝不能让那头狡猾的棕熊把黑锅扣死在我身上！',
            actions: [{ actorId: 'mofei', emote: 'sparkle' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'corridor', label: '二楼钟塔回廊' },
      { side: 'right', targetRoom: 'attic', label: '三楼电报阁楼' },
    ],
  },

  attic: {
    id: 'attic',
    floorTag: '三楼',
    name: '电报观星阁楼',
    fullTitle: '三楼 · 电报观星阁楼',
    subtitle: '23:25 · 断线电报机与 104.2MHz 暗频',
    ambientHint:
      '风灯摇曳，银狐钢琴家雪音神色紧张地守在钢琴旁。电报机铜线刚被剪断，钳口还沾着黑莓酒！',
    isDark: true,
    defaultSpawnX: 112,
    cast: [
      {
        id: 'xueyin',
        name: '雪音',
        roleTitle: '银狐钢琴家',
        species: 'snow_fox',
        x: 472,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sweat',
        outfitColor: '#1e3a8a',
      },
    ],
    hotspots: [
      {
        id: 'hs_snipped_wire',
        kind: 'clue',
        x: 282,
        y: 204,
        w: 84,
        h: 74,
        emoji: '📻',
        label: '修复短波电台',
        shortHint: '接通被剪断的铜线并调频 104.2 MHz，截获山下密电',
        clueId: 'clue_snipped_wire',
        minigameId: 'manor_radio_tuner',
        beats: RADIO_LEADIN_BEATS,
      },
      {
        id: 'hs_talk_xueyin',
        kind: 'suspect',
        x: 472,
        y: 224,
        w: 62,
        h: 74,
        emoji: '💬',
        label: '盘问 · 雪音',
        shortHint: '向银狐钢琴家雪音追问阁楼黑影与暗线布置',
        testimonyId: 'testimony_xueyin',
        beats: [
          {
            speakerId: 'xueyin',
            speakerName: '雪音',
            text: '我、我听觉比常人敏锐得多……晚宴前，我在楼梯转角听见琥珀和白羽压低声音提到了「镇静剂量」！',
            actions: [{ actorId: 'xueyin', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '他们果然暗中勾结！那 23:20 你上阁楼时，撞见的是谁？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'xueyin',
            speakerName: '雪音',
            text: '宽厚的肩膀、厚重的粗花呢大衣，还有扑面而来的紫红黑莓酒味——他刚把电报铜线剪断就冲下了楼！',
            actions: [{ actorId: 'xueyin', emote: 'shock', hop: true }],
          },
          {
            speakerId: 'xueyin',
            speakerName: '雪音',
            text: '其实灰爵管家下午就托我把钢琴传声录音铜线引向地下通风井……我一直不敢声张，生怕打草惊蛇！',
            actions: [{ actorId: 'xueyin', emote: 'music' }],
            sfxCue: 'paper',
          },
        ],
      },
    ],
    exits: [{ side: 'left', targetRoom: 'study', label: '二楼密室书房' }],
  },

  cellar: {
    id: 'cellar',
    floorTag: '地下',
    name: '橡木酒窖密道',
    fullTitle: '地下 · 橡木酒窖密道',
    subtitle: '00:15 · 1896 空心橡木桶终局对决',
    ambientHint:
      '暖灯映照着百年橡木酒桶。琥珀与白羽正逼近中央的「1896」空心橡木桶——快推开暗门展开终局对决！',
    isDark: true,
    lockedUntilUpperClues: true,
    defaultSpawnX: 118,
    cast: [
      {
        id: 'lord_cedar',
        name: '雪松老爷',
        roleTitle: '古堡主人',
        species: 'elder_shiba',
        x: 372,
        y: 278,
        facing: 'left',
        pose: 'hold_envelope',
        emote: 'sparkle',
        outfitColor: '#451a03',
        hiddenInitially: true,
      },
      {
        id: 'graylord',
        name: '灰爵',
        roleTitle: '老银狼管家',
        species: 'wolf_officer',
        x: 244,
        y: 278,
        facing: 'right',
        pose: 'hold_tablet',
        emote: 'none',
        outfitColor: '#111827',
        hiddenInitially: true,
      },
      {
        id: 'hupo',
        name: '琥珀',
        roleTitle: '棕熊古董商',
        species: 'golden_lion',
        x: 472,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'anger',
        outfitColor: '#78350f',
        hiddenInitially: true,
      },
      {
        id: 'mofei',
        name: '墨菲',
        roleTitle: '黑猫女继承人',
        species: 'black_panther',
        x: 536,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#6b122b',
        hiddenInitially: true,
      },
      {
        id: 'baiyu',
        name: '白羽',
        roleTitle: '鸮羽家庭医生',
        species: 'owl_teacher',
        x: 178,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'sweat',
        outfitColor: '#e2e8f0',
        hiddenInitially: true,
      },
      {
        id: 'xueyin',
        name: '雪音',
        roleTitle: '银狐钢琴家',
        species: 'snow_fox',
        x: 576,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#1e3a8a',
        hiddenInitially: true,
      },
    ],
    hotspots: [
      {
        id: 'hs_hollow_cask',
        kind: 'clue',
        x: 344,
        y: 204,
        w: 96,
        h: 78,
        emoji: '🛢️',
        label: '推开 1896 橡木桶',
        shortHint: '撞开 1896 空心橡木桶密室，拦截琥珀与白羽的终局阴谋！',
        clueId: 'clue_hollow_cask',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '站住琥珀、白羽！就是这只刻着「1896」的空心橡木桶——休想碰雪松老爷一根汗毛！',
            actions: [
              { actorId: 'player', moveToX: 288, facing: 'right', hop: true, emote: 'anger' },
              { actorId: 'hupo', show: true, moveToX: 468, facing: 'left', emote: 'anger' },
              { actorId: 'baiyu', show: true, moveToX: 186, facing: 'right', emote: 'shock' },
            ],
            stageCue: 'secret_draft',
            sfxCue: 'door',
          },
          {
            speakerId: 'hupo',
            speakerName: '琥珀',
            text: '哼，晚了一步！老柴犬中了水合氯醛还没醒，只要推开 1896 桶室按下指印，矿脉专利就是我的了！',
            actions: [{ actorId: 'hupo', moveToX: 442, facing: 'left', emote: 'anger', hop: true }],
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '咔哒——厚重的 1896 空心橡木桶竟从「内部」被干脆利落地推开！一道沉稳威严的身影缓步踏出！',
            stageCue: 'hearth_warm',
            sfxCue: 'door',
          },
        ],
      },
    ],
    exits: [{ side: 'left', targetRoom: 'hall', label: '返回壁炉暖厅' }],
  },
};

export const MANOR_ROOM_ORDER: ManorRoomId[] = [
  'dining',
  'hall',
  'corridor',
  'study',
  'attic',
  'cellar',
];

// ============================================================================
// ACT 5 CLIMAX — TWIST #3: LORD CEDAR'S ULTIMATE COUNTER-TRAP! (14 Beats!)
// ============================================================================

export const DAWN_DEDUCTION_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷',
    text: '谁说老头子还没醒？琥珀，白羽——你们这出 23:17 密室大戏，演得可真是精彩绝伦啊！',
    actions: [
      { actorId: 'lord_cedar', show: true, moveToX: 368, facing: 'right', pose: 'hold_envelope', emote: 'sparkle', hop: true },
      { actorId: 'graylord', show: true, moveToX: 232, facing: 'right', pose: 'hold_tablet', emote: 'sparkle' },
      { actorId: 'hupo', show: true, moveToX: 468, facing: 'left', pose: 'shock_jump', emote: 'shock', hop: true },
      { actorId: 'baiyu', show: true, moveToX: 168, facing: 'right', pose: 'shock_jump', emote: 'shock', hop: true },
      { actorId: 'mofei', show: true, moveToX: 530, facing: 'left', emote: 'shock' },
      { actorId: 'xueyin', show: true, moveToX: 576, facing: 'left', emote: 'sparkle' },
      { actorId: 'player', moveToX: 296, facing: 'right', emote: 'sparkle' },
    ],
    stageCue: 'hearth_warm',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '不、不可能！！你在书房亲口喝下那杯掺了镇静剂的黑莓酒，我亲眼看着你倒在椅子上的！',
    actions: [{ actorId: 'hupo', emote: 'shock', hop: true }],
  },
  {
    speakerId: 'baiyu',
    speakerName: '白羽',
    text: '那剂量足够让壮年熊睡到天亮……你怎么可能毫发无损、还和灰爵一起躲在 1896 桶室里？！',
    actions: [{ actorId: 'baiyu', emote: 'sweat' }],
  },
  {
    speakerId: 'graylord',
    speakerName: '灰爵',
    text: '因为三周前，我就截获了琥珀私刻雪松家族矿脉印鉴的伪造底模——老爷今晚设的，本就是请君入瓮局！',
    actions: [{ actorId: 'graylord', moveToX: 244, facing: 'right', emote: 'idea', hop: true }],
    sfxCue: 'paper',
  },
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷',
    text: '没错！我早借晚宴装怒试探人心，进了书房便悄悄把毒黑莓酒换成山雪清茶，故意装晕任你搬进暗道！',
    actions: [{ actorId: 'lord_cedar', facing: 'right', emote: 'sparkle' }],
  },
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷',
    text: '若不让你亲自动手、亲自开启这条走私石道、亲口说出山下同伙与 1896 契约，又怎能抓你们个人赃并获？！',
    actions: [{ actorId: 'lord_cedar', moveToX: 390, facing: 'right', hop: true, emote: 'anger' }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'mofei',
    speakerName: '墨菲',
    text: '爷爷！！您晚宴上骂我要剥夺继承权，也是为了诱骗琥珀放松警惕、顺理成章把罪名往我头上栽？！',
    actions: [{ actorId: 'mofei', moveToX: 514, facing: 'left', emote: 'shock', hop: true }],
  },
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷',
    text: '傻丫头，害你受委屈了。不过你的发簪一丢，老狐狸的尾巴就彻底藏不住了！雪音，把铁证放给他们听！',
    actions: [{ actorId: 'lord_cedar', emote: 'sparkle' }],
  },
  {
    speakerId: 'xueyin',
    speakerName: '雪音',
    text: '喀哒——刚才琥珀冲进酒窖承认「下药迷晕、逼按指印」的整段自白，已顺着我的阁楼暗线录进蜡筒啦！',
    actions: [{ actorId: 'xueyin', moveToX: 556, facing: 'left', emote: 'music', hop: true }],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '完、全完了……偷换毒酒、暗线录音、还把 104.2 MHz 密电截了胡……我们从头到尾都在老爷的棋盘里！',
    actions: [
      { actorId: 'hupo', pose: 'kneel_defeat', emote: 'heartbreak' },
      { actorId: 'baiyu', pose: 'kneel_defeat', emote: 'heartbreak' },
    ],
  },
  {
    speakerId: 'baiyu',
    speakerName: '白羽',
    text: '我一时糊涂被琥珀许诺的矿脉分红蒙了心……我们认罪，愿接受巡山警署的裁决……',
    actions: [{ actorId: 'baiyu', emote: 'sweat' }],
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '轰鸣暴雪骤歇，第一缕金色朝霞穿透酒窖高窗！修复后的电报索道外，巡山警笛正由远及近呼啸而来！',
    stageCue: 'dawn_burst',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '内碎怀表、104.2MHz 密电、23:17 金簪时间诡计、1896 酒窖反杀——雪松古堡密室录，完美破案！',
    actions: [{ actorId: 'player', pose: 'wave', emote: 'sparkle', hop: true }],
    stageCue: 'dawn_burst',
  },
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷',
    text: '敬阿尔卑斯山谷最敏锐的名侦探！灰爵，把真正无毒的百年冬酿斟满，咱们迎着黎明干杯！',
    actions: [
      { actorId: 'lord_cedar', pose: 'wave', emote: 'sparkle', hop: true },
      { actorId: 'graylord', pose: 'wave', emote: 'sparkle' },
      { actorId: 'mofei', emote: 'sparkle', hop: true },
      { actorId: 'xueyin', emote: 'music', hop: true },
    ],
    stageCue: 'dawn_burst',
    sfxCue: 'dawn',
  },
];

// ============================================================================
// Ending Summary Copy
// ============================================================================

export const MANOR_ENDING_META = {
  emoji: '🌅',
  badge: '雪谷传奇名侦探',
  title: '雪松古堡密室录 · 完美破案！',
  subtitle: '23:17 时间诡计彻底粉碎 · 1896 矿脉专利完璧归赵',
  epilogue: [
    '阿尔卑斯暴风雪在黎明前彻底散去，金红朝霞洒满银装素裹的雪松古堡。巡山警署沿着抢修通畅的索道抵达，带着雪音录下的铁证蜡筒与 104.2 MHz 截获密电，将琥珀、白羽及其山下接应同伙一网打尽。',
    '壁炉暖厅重新燃起炽烈橡木火光。雪松老爷笑眯眯地把正式签署的家族遗嘱与 1896 矿脉专利印鉴交到红着眼眶的墨菲手中，老银狼管家灰爵则端上了真正清冽甘醇的百年极光冬酿。',
    '雪音在晨光下奏响轻快的冬日凯旋圆舞曲——这场惊心动魄、三重反转的暴风雪孤堡密室反杀案，就此成为整座山谷最脍炙人口的推理传奇。',
  ],
};
